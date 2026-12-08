// Repro react-13: cập nhật khẩn cấp và transition trên React 19 + jsdom (concurrent root thật, không dùng act).
// Phần A: chuyển sang tab nặng bằng setState thường và bằng startTransition, rồi bấm tab khác khi tab nặng đang render.
// Phần B: ô tìm kiếm lọc danh sách nặng, so 5 cách viết (đồng bộ, bọc setText trong transition,
//         useDeferredValue không memo, useDeferredValue + memo, hai state với transition + memo).
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
// Không cần mạng. Mỗi phần tử nặng tự "đốt" 1 ms CPU; các kiểm tra chỉ dựa trên thứ tự commit và số lần render,
// biên thời gian rộng (phím cách nhau 30 ms, một lượt render đủ danh sách tốn khoảng 250 ms).
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = false; // dùng scheduler thật của React, không để act xả hết việc

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { createElement: h, memo, startTransition, useDeferredValue, useLayoutEffect, useState, useTransition } = React;

const N = 250; // số phần tử nặng
const COST_MS = 1; // mỗi phần tử tốn ngần này CPU khi render
const KEY_GAP_MS = 30; // khoảng cách giữa hai lần gõ phím / hai cú bấm

const spin = (ms) => {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    /* đốt CPU giả lập component nặng */
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Chờ tới khi không còn render nào trong `quietMs` (React đã xong việc nền).
async function waitIdle(log, quietMs = 200, maxMs = 20_000) {
  const start = performance.now();
  let last = -1;
  let since = performance.now();
  while (performance.now() - start < maxMs) {
    if (log.slowRenders !== last) {
      last = log.slowRenders;
      since = performance.now();
    } else if (performance.now() - since >= quietMs) return;
    await sleep(20);
  }
  throw new Error('React không xong việc sau ' + maxMs + ' ms');
}

const failures = [];
const expect = (cond, msg) => {
  if (!cond) failures.push(msg);
};

// ---------------------------------------------------------------- Phần A: tab nặng
async function runTabs(mode) {
  const log = { slowRenders: 0, commits: [] };

  function SlowPost({ i }) {
    log.slowRenders++;
    spin(COST_MS);
    return h('li', null, 'Bài ' + i);
  }
  function PostsTab() {
    const items = [];
    for (let i = 0; i < N; i++) items.push(h(SlowPost, { key: i, i }));
    return h('ul', null, items);
  }
  function CommitProbe({ tab, isPending }) {
    useLayoutEffect(() => {
      log.commits.push({ tab, isPending });
    });
    return null;
  }
  function App() {
    const [tab, setTab] = useState('about');
    const [isPending, startTransition] = useTransition();
    const select = (next) => {
      if (mode === 'tab-transition') startTransition(() => setTab(next));
      else setTab(next);
    };
    return h(
      'div',
      null,
      h('button', { id: 'posts', onClick: () => select('posts') }, 'Posts'),
      h('button', { id: 'contact', onClick: () => select('contact') }, 'Contact'),
      h(CommitProbe, { tab, isPending }),
      tab === 'posts' ? h(PostsTab) : h('p', null, tab),
    );
  }

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  root.render(h(App));
  await waitIdle(log, 100);

  const click = (id) =>
    container.querySelector('#' + id).dispatchEvent(new window.MouseEvent('click', { bubbles: true }));

  const clickedAt = performance.now();
  click('posts');
  // Cú bấm thứ hai được xếp sau 30 ms. Nếu luồng chính bị chặn, nó chỉ chạy được khi render tab nặng xong.
  const atSecondClick = await new Promise((resolve) => {
    setTimeout(() => {
      const snap = {
        postsCommitted: log.commits.some((c) => c.tab === 'posts'),
        slowRendersSoFar: log.slowRenders,
        // Chỉ để tham khảo, không dùng để kiểm (phụ thuộc tốc độ máy): cú bấm thứ hai chạy trễ bao lâu so với lịch.
        lateByMs: Math.round(performance.now() - clickedAt - KEY_GAP_MS),
      };
      click('contact');
      resolve(snap);
    }, KEY_GAP_MS);
  });
  await waitIdle(log);

  const res = {
    mode,
    atSecondClick,
    commitTabs: log.commits.map((c) => c.tab + (c.isPending ? '(pending)' : '')),
    slowRenders: log.slowRenders,
    finalText: container.textContent.replace(/PostsContact/, ''),
  };
  root.unmount();
  container.remove();
  return res;
}

// ---------------------------------------------------------------- Phần B: ô tìm kiếm + danh sách nặng
const setNativeValue = (input, value) => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, value);
};

async function runSearch(variant) {
  const log = { slowRenders: 0, renderedWith: [], listCommits: [] };

  function SlowItem({ text, i }) {
    log.slowRenders++;
    log.renderedWith.push(text);
    spin(COST_MS);
    return h('li', null, text + ' #' + i);
  }
  function SlowList({ text }) {
    useLayoutEffect(() => {
      log.listCommits.push(text);
    });
    const items = [];
    for (let i = 0; i < N; i++) items.push(h(SlowItem, { key: i, text, i }));
    return h('ul', null, items);
  }
  const MemoList = memo(SlowList);

  function Search() {
    const [text, setText] = useState('');
    const [query, setQuery] = useState('');
    // Hook chỉ gọi ở biến thể cần nó (variant cố định suốt vòng đời component nên thứ tự hook không đổi).
    // input-transition dùng startTransition cấp module (không có isPending) để không thêm lượt render khẩn cấp nào.
    const usesDeferred = variant === 'deferred-khong-memo' || variant === 'deferred-memo';
    const deferred = usesDeferred ? useDeferredValue(text) : text;
    const startQueryTransition = variant === 'hai-state' ? useTransition()[1] : startTransition;

    const onChange = (e) => {
      const v = e.target.value;
      if (variant === 'input-transition') {
        startTransition(() => setText(v)); // cách sai: state điều khiển input nằm trong transition
      } else if (variant === 'hai-state') {
        setText(v); // khẩn cấp: ô input
        startQueryTransition(() => setQuery(v)); // không khẩn cấp: danh sách
      } else {
        setText(v);
      }
    };

    let listText = text;
    let List = SlowList;
    if (variant === 'deferred-khong-memo') listText = deferred;
    if (variant === 'deferred-memo') {
      listText = deferred;
      List = MemoList;
    }
    if (variant === 'hai-state') {
      listText = query;
      List = MemoList;
    }
    return h('div', null, h('input', { id: 'q', value: text, onChange }), h(List, { text: listText }));
  }

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  root.render(h(Search));
  await waitIdle(log, 100);
  log.listCommits.length = 0; // bỏ commit lúc mount
  const input = container.querySelector('#q');

  const keys = [];
  for (const ch of 'abc') {
    await sleep(KEY_GAP_MS);
    const typed = input.value + ch; // người dùng gõ thêm một ký tự vào chữ đang thấy trên ô
    const rendersBefore = log.slowRenders;
    const staleBefore = log.renderedWith.length;
    setNativeValue(input, typed);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    // Ngay sau khi sự kiện xử lý xong (React đã xả phần khẩn cấp và trả lại giá trị cho input có kiểm soát).
    keys.push({
      typed,
      domAfter: input.value,
      itemRendersInsideEvent: log.slowRenders - rendersBefore,
      staleItemRendersInsideEvent: log.renderedWith.slice(staleBefore).filter((t) => t !== typed).length,
      listCommittedInsideEvent: log.listCommits.includes(typed),
    });
  }
  await waitIdle(log);

  const res = {
    variant,
    keys,
    finalInput: input.value,
    listCommits: [...log.listCommits],
    slowRenders: log.slowRenders - N, // trừ lượt mount
  };
  root.unmount();
  container.remove();
  return res;
}

// ---------------------------------------------------------------- Chạy và kiểm tra
const fmtTab = (r) =>
  `[${r.mode}] lúc bấm Contact (sau ${KEY_GAP_MS} ms): Posts đã commit = ${r.atSecondClick.postsCommitted}, ` +
  `SlowPost đã render ${r.atSecondClick.slowRendersSoFar}/${N}, cú bấm chạy trễ khoảng ${r.atSecondClick.lateByMs} ms (tham khảo); commit: [${r.commitTabs.join(', ')}]; ` +
  `tổng SlowPost render: ${r.slowRenders}; màn hình cuối: "${r.finalText}"`;

const syncTab = await runTabs('tab-dong-bo');
console.log(fmtTab(syncTab));
expect(syncTab.atSecondClick.postsCommitted, 'tab-dong-bo: cú bấm Contact phải chỉ chạy được sau khi Posts commit');
expect(syncTab.atSecondClick.slowRendersSoFar === N, `tab-dong-bo: lúc bấm Contact phải đã render đủ ${N} SlowPost`);
expect(syncTab.commitTabs.includes('posts'), 'tab-dong-bo: Posts phải được commit dù người dùng đã bấm sang Contact');
expect(syncTab.finalText === 'contact', 'tab-dong-bo: màn hình cuối phải là contact');

const transTab = await runTabs('tab-transition');
console.log(fmtTab(transTab));
expect(!transTab.atSecondClick.postsCommitted, 'tab-transition: lúc bấm Contact, Posts phải chưa commit');
expect(
  transTab.atSecondClick.slowRendersSoFar > 0 && transTab.atSecondClick.slowRendersSoFar < N,
  `tab-transition: lúc bấm Contact, render Posts phải đang dở (0 < x < ${N}), thấy ${transTab.atSecondClick.slowRendersSoFar}`,
);
expect(
  !transTab.commitTabs.some((t) => t.startsWith('posts')),
  'tab-transition: Posts phải không bao giờ được commit (render bị bỏ)',
);
expect(transTab.commitTabs.includes('about(pending)'), 'tab-transition: phải có commit khẩn cấp hiện isPending = true');
expect(transTab.slowRenders < N, `tab-transition: tổng SlowPost render phải < ${N}, thấy ${transTab.slowRenders}`);
expect(transTab.finalText === 'contact', 'tab-transition: màn hình cuối phải là contact');

const fmtSearch = (r) =>
  `[${r.variant}] ` +
  r.keys
    .map(
      (k) =>
        `gõ "${k.typed}" → ô hiện "${k.domAfter}", ${k.itemRendersInsideEvent} SlowItem render ngay trong sự kiện` +
        ` (${k.staleItemRendersInsideEvent} với chữ cũ)${k.listCommittedInsideEvent ? ', danh sách commit ngay' : ''}`,
    )
    .join('; ') +
  `; ô cuối: "${r.finalInput}"; danh sách commit: [${r.listCommits.map((t) => `"${t}"`).join(', ')}]; tổng SlowItem render: ${r.slowRenders}`;

const results = {};
for (const v of ['dong-bo', 'input-transition', 'deferred-khong-memo', 'deferred-memo', 'hai-state']) {
  results[v] = await runSearch(v);
  console.log(fmtSearch(results[v]));
}

{
  const r = results['dong-bo'];
  expect(r.keys.every((k) => k.domAfter === k.typed), 'dong-bo: ô input phải hiện đúng chữ vừa gõ');
  expect(
    r.keys.every((k) => k.itemRendersInsideEvent === N && k.listCommittedInsideEvent),
    `dong-bo: mỗi phím phải render đủ ${N} SlowItem và commit danh sách ngay trong sự kiện (chặn luồng chính)`,
  );
  expect(r.finalInput === 'abc', `dong-bo: ô cuối phải là "abc", thấy "${r.finalInput}"`);
}
{
  const r = results['input-transition'];
  expect(r.keys[0].domAfter === '', `input-transition: ngay sau phím đầu, ô phải bị trả về "", thấy "${r.keys[0].domAfter}"`);
  expect(r.finalInput !== 'abc', 'input-transition: phải mất ký tự (ô cuối khác "abc")');
}
{
  const r = results['deferred-khong-memo'];
  expect(r.keys.every((k) => k.domAfter === k.typed), 'deferred-khong-memo: ô input phải hiện đúng chữ vừa gõ');
  expect(
    r.keys.every((k) => k.staleItemRendersInsideEvent === N),
    `deferred-khong-memo: mỗi phím phải render lại đủ ${N} SlowItem với chữ cũ ngay trong sự kiện`,
  );
  expect(r.finalInput === 'abc' && r.listCommits.at(-1) === 'abc', 'deferred-khong-memo: cuối cùng ô và danh sách là "abc"');
}
for (const v of ['deferred-memo', 'hai-state']) {
  const r = results[v];
  expect(r.keys.every((k) => k.domAfter === k.typed), `${v}: ô input phải hiện đúng chữ vừa gõ`);
  expect(
    r.keys.every((k) => k.itemRendersInsideEvent === 0 && !k.listCommittedInsideEvent),
    `${v}: không SlowItem nào được render trong sự kiện gõ phím`,
  );
  expect(r.finalInput === 'abc' && r.listCommits.at(-1) === 'abc', `${v}: cuối cùng ô và danh sách là "abc"`);
  expect(r.listCommits.length < 3, `${v}: các lượt render dở cho "a", "ab" phải bị bỏ (ít hơn 3 commit), thấy ${r.listCommits.length}`);
  // Việc bị bỏ dở vẫn là CPU đã tốn: số lần gọi SlowItem sau khi gõ phải nhiều hơn 250 dòng của màn hình cuối.
  expect(r.slowRenders > N, `${v}: phải gọi SlowItem nhiều hơn ${N} lần (có lượt render nền bị bỏ), thấy ${r.slowRenders}`);
}

if (failures.length) {
  for (const f of failures) console.log('✗ ' + f);
  process.exit(1);
}
console.log(
  '✓ Repro react-13 đạt kỳ vọng: transition cho tab nặng bị ngắt được, setState của input trong transition làm mất ký tự, ' +
    'useDeferredValue chỉ hết chặn khi danh sách được memo.',
);
process.exit(0);
