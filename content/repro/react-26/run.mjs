// Repro react-26: thông báo kết quả tìm kiếm bất đồng bộ và chuyển route phía client cho công nghệ hỗ trợ.
// Render component thật bằng React 19 trên DOM của jsdom. jsdom KHÔNG có trình đọc màn hình, nên repro này
// chỉ kiểm các sự thật về DOM mà trình đọc màn hình dựa vào:
//   Phần A (live region): khi kết quả về, chữ được ghi vào một vùng live ĐÃ CÓ SẴN trong DOM từ trước,
//          hay vùng live bị chèn mới cùng lúc với nội dung (MDN: chỉ thay đổi trong vùng đã có mới thường được đọc).
//          Ba biến thể: thay-the (spinner <-> role=status bằng toán tử ba ngôi), ca-danh-sach (aria-live trên cả
//          danh sách kết quả), luon-co (role=status luôn render, chỉ đổi chữ).
//   Phần B (đổi route): focus nằm ở đâu và document.title là gì sau khi chuyển trang phía client.
//          Hai biến thể: mac-dinh (không quản lý focus, không title) và quan-ly (<title> của React 19,
//          h1 tabIndex=-1 được focus trong effect khi route đổi, bỏ qua lần mount đầu).
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1. Không cần mạng, tất định.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.MutationObserver = dom.window.MutationObserver;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useState, useEffect, useRef, createElement: h } = React;

const failures = [];
const expect = (cond, msg) => {
  if (!cond) failures.push(msg);
};

// ---------- Tiện ích nhận diện live region ----------
const LIVE_ROLES = new Set(['status', 'alert', 'log']);
function isLive(el) {
  if (!el || el.nodeType !== 1) return false;
  const live = el.getAttribute('aria-live');
  return LIVE_ROLES.has(el.getAttribute('role')) || live === 'polite' || live === 'assertive';
}
function liveAncestor(node) {
  let el = node && node.nodeType === 1 ? node : node?.parentNode;
  while (el && el.nodeType === 1) {
    if (isLive(el)) return el;
    el = el.parentNode;
  }
  return null;
}
function liveRegionsIn(root) {
  return [...root.querySelectorAll('[role], [aria-live]')].filter(isLive);
}

// ---------- Phần A: trang tìm kiếm ----------
const ALL = Array.from({ length: 50 }, (_, i) => `Bài viết số ${i + 1} về react`);

function makeSearch(variant, api) {
  return function Search() {
    const [query, setQuery] = useState('');
    const [loading, setLoading] = useState(false);
    const [results, setResults] = useState(null);

    useEffect(() => {
      if (!query) return;
      let ignore = false;
      setLoading(true);
      api.fetch(query).then((r) => {
        if (ignore) return;
        setResults(r);
        setLoading(false);
      });
      return () => {
        ignore = true;
      };
    }, [query]);
    api.setQuery = setQuery;

    const summary = results ? `${results.length} kết quả cho “${query}”` : '';
    const list = h(
      'ul',
      variant === 'ca-danh-sach' ? { 'aria-live': 'polite', id: 'list' } : { id: 'list' },
      (results ?? []).map((r) => h('li', { key: r }, r)),
    );

    let statusArea;
    if (variant === 'thay-the') {
      // Mẫu hay gặp: đang tải thì hiện spinner, xong thì hiện dòng tóm tắt có role=status.
      statusArea = loading
        ? h('p', { className: 'spinner' }, 'Đang tìm…')
        : results
          ? h('p', { role: 'status' }, summary)
          : null;
    } else if (variant === 'luon-co') {
      // Vùng role=status luôn có trong DOM từ lần render đầu, chỉ đổi chữ bên trong.
      statusArea = h('p', { role: 'status', id: 'status' }, loading ? 'Đang tìm…' : summary);
    } else {
      statusArea = loading ? h('p', null, 'Đang tìm…') : null;
    }
    return h('section', null, h('input', { 'aria-label': 'Tìm kiếm' }), statusArea, list);
  };
}

async function runSearch(variant) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const pending = [];
  const api = {
    fetch: () =>
      new Promise((resolve) => {
        pending.push(resolve);
      }),
  };
  const root = createRoot(container);
  await act(async () => root.render(h(makeSearch(variant, api))));

  const out = { searches: [] };
  for (const q of ['react', 'hook']) {
    // Vùng live đang có trong DOM ngay TRƯỚC khi kết quả về (sau khi đã bấm tìm và đang tải).
    await act(async () => api.setQuery(q));
    const liveBefore = new Set(liveRegionsIn(container));

    const records = [];
    const mo = new MutationObserver((rs) => records.push(...rs));
    mo.observe(container, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['role', 'aria-live'],
    });
    const n = q === 'react' ? 20 : 3;
    await act(async () => pending.shift()(ALL.slice(0, n)));
    records.push(...mo.takeRecords());
    mo.disconnect();

    // insideExisting: số thay đổi nằm trong một vùng live đã có từ trước.
    // newRegions: vùng live được THIẾT LẬP trong cùng lượt cập nhật với nội dung, bằng cách chèn node mới
    // hoặc thêm role/aria-live vào node đang có (React tái dùng node cùng loại ở cùng vị trí).
    let insideExisting = 0;
    const newRegions = new Set();
    let reusedNode = false;
    for (const r of records) {
      if (r.type === 'attributes') {
        if (isLive(r.target) && !liveBefore.has(r.target)) {
          newRegions.add(r.target);
          reusedNode = true;
        }
        continue;
      }
      const owner = liveAncestor(r.target);
      if (owner && liveBefore.has(owner)) insideExisting++;
      for (const added of r.addedNodes ?? []) {
        if (added.nodeType !== 1) continue;
        for (const el of [added, ...liveRegionsIn(added)]) {
          if (isLive(el) && !liveBefore.has(el)) newRegions.add(el);
        }
      }
    }
    const insertedWithContent = [...newRegions].filter((el) => el.textContent.trim()).length;
    const regionsAfter = liveRegionsIn(container);
    const region = regionsAfter[0] ?? null;
    out.searches.push({
      q,
      liveBeforeCount: liveBefore.size,
      sameNode: region ? liveBefore.has(region) : false,
      insideExisting,
      insertedWithContent,
      reusedNode,
      regionText: region ? region.textContent : '',
      regionItems: region ? region.querySelectorAll('li').length : 0,
    });
  }
  await act(async () => root.unmount());
  container.remove();
  return out;
}

// ---------- Phần B: chuyển route phía client ----------
const PAGES = {
  home: { title: 'Trang chủ' },
  search: { title: 'Tìm kiếm' },
  post1: { title: 'Bài viết số 1' },
};

function makeApp(variant) {
  function Heading({ route }) {
    const ref = useRef(null);
    const first = useRef(true);
    useEffect(() => {
      if (variant !== 'quan-ly') return;
      // Không cướp focus ở lần tải trang đầu, chỉ chuyển focus khi route thật sự đổi.
      if (first.current) {
        first.current = false;
        return;
      }
      ref.current.focus();
    }, [route]);
    const props = variant === 'quan-ly' ? { ref, tabIndex: -1 } : {};
    return h('h1', props, PAGES[route].title);
  }

  return function App() {
    const [route, setRoute] = useState('home');
    const link = (to, label, id) =>
      h(
        'a',
        {
          href: `/${to}`,
          id,
          onClick: (e) => {
            e.preventDefault();
            setRoute(to);
          },
        },
        label,
      );
    return h(
      'div',
      null,
      variant === 'quan-ly' ? h('title', null, `${PAGES[route].title} – Shop`) : null,
      h('nav', null, link('home', 'Trang chủ', 'nav-home'), link('search', 'Tìm kiếm', 'nav-search')),
      h(
        'main',
        null,
        h(Heading, { route }),
        route === 'search' ? h('ul', null, h('li', null, link('post1', 'Mở bài viết số 1', 'open-post1'))) : null,
      ),
    );
  };
}

function describeFocus() {
  const el = document.activeElement;
  if (!el || el === document.body) return 'body';
  return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} “${el.textContent}”`;
}

async function runRoute(variant) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(h(makeApp(variant))));
  const out = { afterLoad: describeFocus(), titleLoad: document.title };

  // Người dùng bàn phím: focus vào link trên nav rồi kích hoạt nó.
  const navSearch = container.querySelector('#nav-search');
  navSearch.focus();
  await act(async () => navSearch.click());
  out.afterNav = describeFocus();
  out.titleNav = document.title;

  // Link nằm trong nội dung trang: sau khi chuyển trang, chính link đó bị gỡ khỏi DOM.
  const open = container.querySelector('#open-post1');
  open.focus();
  await act(async () => open.click());
  out.afterContent = describeFocus();
  out.titleContent = document.title;
  out.linkStillInDom = container.contains(open);

  await act(async () => root.unmount());
  container.remove();
  return out;
}

// ---------- Chạy và kiểm ----------
const search = {};
for (const v of ['thay-the', 'ca-danh-sach', 'luon-co']) search[v] = await runSearch(v);

for (const [v, r] of Object.entries(search)) {
  for (const s of r.searches) {
    console.log(
      `[A ${v}] tìm “${s.q}”: vùng live có sẵn trước khi kết quả về = ${s.liveBeforeCount}, ` +
        `cùng một node sau khi về = ${s.sameNode}, thay đổi bên trong vùng có sẵn = ${s.insideExisting}, ` +
        `vùng live mới thiết lập cùng lượt với nội dung = ${s.insertedWithContent}` +
        (s.reusedNode ? ' (React tái dùng node <p>, chỉ thêm role=status)' : '') +
        ', ' +
        `chữ trong vùng = ${s.regionText.length} ký tự, số <li> trong vùng = ${s.regionItems}`,
    );
  }
}

for (const s of search['thay-the'].searches) {
  expect(s.liveBeforeCount === 0, `thay-the (${s.q}): lúc đang tải phải không có vùng live nào, thấy ${s.liveBeforeCount}`);
  expect(s.insideExisting === 0, `thay-the (${s.q}): không được có thay đổi trong vùng live có sẵn, thấy ${s.insideExisting}`);
  expect(s.insertedWithContent >= 1, `thay-the (${s.q}): vùng role=status phải được thiết lập cùng lượt với nội dung, thấy ${s.insertedWithContent}`);
}
for (const s of search['ca-danh-sach'].searches) {
  expect(s.sameNode && s.insideExisting >= 1, `ca-danh-sach (${s.q}): danh sách aria-live phải có sẵn và đổi bên trong`);
  const n = s.q === 'react' ? 20 : 3;
  expect(s.regionItems === n, `ca-danh-sach (${s.q}): vùng live phải chứa cả ${n} <li>, thấy ${s.regionItems}`);
}
for (const s of search['luon-co'].searches) {
  expect(s.liveBeforeCount === 1 && s.sameNode, `luon-co (${s.q}): role=status phải là cùng một node có sẵn từ trước`);
  expect(s.insideExisting >= 1, `luon-co (${s.q}): phải có thay đổi bên trong vùng có sẵn, thấy ${s.insideExisting}`);
  expect(s.insertedWithContent === 0, `luon-co (${s.q}): không được thiết lập vùng live mới, thấy ${s.insertedWithContent}`);
  expect(s.regionItems === 0, `luon-co (${s.q}): vùng status không được chứa danh sách, thấy ${s.regionItems} <li>`);
  const n = s.q === 'react' ? 20 : 3;
  expect(s.regionText === `${n} kết quả cho “${s.q}”`, `luon-co (${s.q}): chữ trong vùng sai: “${s.regionText}”`);
}

const route = {};
for (const v of ['mac-dinh', 'quan-ly']) route[v] = await runRoute(v);
for (const [v, r] of Object.entries(route)) {
  console.log(
    `[B ${v}] tải trang: focus = ${r.afterLoad}, title = “${r.titleLoad}” | ` +
      `bấm link nav: focus = ${r.afterNav}, title = “${r.titleNav}” | ` +
      `bấm link trong nội dung: focus = ${r.afterContent}, title = “${r.titleContent}”, link còn trong DOM = ${r.linkStillInDom}`,
  );
}

const md = route['mac-dinh'];
expect(md.afterLoad === 'body', `mac-dinh: lúc tải trang focus phải ở body, thấy ${md.afterLoad}`);
expect(md.afterNav === 'a#nav-search “Tìm kiếm”', `mac-dinh: focus phải kẹt lại ở link nav, thấy ${md.afterNav}`);
expect(md.titleNav === '', `mac-dinh: title không được đổi, thấy “${md.titleNav}”`);
expect(!md.linkStillInDom && md.afterContent === 'body', `mac-dinh: link bị gỡ thì focus phải rơi về body, thấy ${md.afterContent}`);

const ql = route['quan-ly'];
expect(ql.afterLoad === 'body', `quan-ly: lần tải đầu không được cướp focus, thấy ${ql.afterLoad}`);
expect(ql.afterNav === 'h1 “Tìm kiếm”', `quan-ly: sau khi bấm link nav focus phải ở h1 “Tìm kiếm”, thấy ${ql.afterNav}`);
expect(ql.titleNav === 'Tìm kiếm – Shop', `quan-ly: title phải là “Tìm kiếm – Shop”, thấy “${ql.titleNav}”`);
expect(ql.afterContent === 'h1 “Bài viết số 1”', `quan-ly: focus phải ở h1 “Bài viết số 1”, thấy ${ql.afterContent}`);
expect(ql.titleContent === 'Bài viết số 1 – Shop', `quan-ly: title phải là “Bài viết số 1 – Shop”, thấy “${ql.titleContent}”`);
expect(document.head.querySelectorAll('title').length === 0, 'quan-ly: unmount xong phải gỡ <title> khỏi head');

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-26 đạt kỳ vọng: spinner thay chỗ role=status làm vùng live được thiết lập cùng lượt với nội dung; ' +
    'aria-live trên cả danh sách đẩy toàn bộ kết quả vào vùng thông báo; role=status luôn có chỉ đổi chữ; ' +
    'không quản lý focus thì focus kẹt ở link hoặc rơi về body, có quản lý thì focus vào h1 và title đổi theo trang',
);
