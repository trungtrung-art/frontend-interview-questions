// Repro react-15: bấm "trang kế tiếp" thì cả bảng bị thay bằng fallback của Suspense.
// Render component thật bằng React 19 trên DOM của jsdom. Dữ liệu từng trang là promise do repro
// tự resolve (không mạng, không phụ thuộc thời gian máy), được cache theo số trang như react.dev
// hướng dẫn cho use(). So sánh sáu cách chuyển trang trong lúc trang 2 còn đang tải.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const {
  act,
  use,
  useState,
  useTransition,
  useDeferredValue,
  useLayoutEffect,
  Suspense,
  createElement: h,
} = React;

// ---------- "API" giả: mỗi trang là một promise, repro tự quyết khi nào nó về ----------
function createApi() {
  const cache = new Map(); // cache theo số trang: cùng trang thì cùng một promise
  const pending = new Map();
  function getPage(page) {
    if (!cache.has(page)) {
      let resolve;
      const promise = new Promise((r) => {
        resolve = r;
      });
      pending.set(page, () => resolve([1, 2, 3].map((i) => `Đơn ${(page - 1) * 3 + i}`)));
      cache.set(page, promise);
    }
    return cache.get(page);
  }
  return {
    getPage,
    respond: (page) => pending.get(page)(),
    requested: () => [...cache.keys()],
  };
}

// Một thao tác bất đồng bộ không liên quan tới dữ liệu (ví dụ lưu bộ lọc), repro tự resolve.
function createSaveFilter() {
  let done;
  return {
    run: () =>
      new Promise((r) => {
        done = r;
      }),
    finish: () => done(),
  };
}

function Rows({ page, api, log }) {
  const rows = use(api.getPage(page));
  // Layout Effect đo bảng (ví dụ giữ vị trí cuộn). Ghi lại khi nó bị dọn.
  useLayoutEffect(() => {
    log.push(`mount layout ${page}`);
    return () => log.push(`cleanup layout ${page}`);
  }, [page]);
  return h(
    'table',
    { id: 'bang' },
    h('tbody', null, rows.map((r) => h('tr', { key: r }, h('td', null, r)))),
  );
}

const fallback = h('p', { id: 'fallback' }, 'Đang tải…');

function makeApp(variant, api, ctl, log) {
  return function App() {
    const [page, setPage] = useState(1);
    const [isPending, startTransition] = useTransition();
    const deferredPage = useDeferredValue(page);

    ctl.goUrgent = (next) => setPage(next);
    ctl.go = (next) => {
      if (variant === 'cap-nhat-khan') {
        setPage(next); // cập nhật khẩn: không có transition
      } else if (variant === 'transition' || variant === 'transition + key') {
        startTransition(() => {
          setPage(next);
        });
      } else if (variant === 'transition + await') {
        startTransition(async () => {
          await ctl.saveFilter.run();
          setPage(next); // sau await: không còn được đánh dấu là Transition
        });
      } else if (variant === 'transition + await + boc-lai') {
        startTransition(async () => {
          await ctl.saveFilter.run();
          startTransition(() => {
            setPage(next); // bọc lại bằng startTransition như react.dev hướng dẫn
          });
        });
      } else if (variant === 'useDeferredValue') {
        setPage(next); // page đổi ngay, bảng đọc deferredPage
      }
    };

    const shownPage = variant === 'useDeferredValue' ? deferredPage : page;
    const isStale = variant === 'useDeferredValue' && page !== deferredPage;
    const boundaryProps = variant === 'transition + key' ? { key: page, fallback } : { fallback };

    return h(
      'div',
      null,
      h('p', { id: 'chi-bao' }, isPending || isStale ? 'đang tải trang mới' : ''),
      h('p', { id: 'so-trang' }, `Trang ${page}`),
      h(Suspense, boundaryProps, h(Rows, { page: shownPage, api, log })),
    );
  };
}

function snapshot(container) {
  const table = container.querySelector('#bang');
  // Khi phải ẩn nội dung đã hiện, React không gỡ DOM mà đặt display: none.
  const tableVisible = !!table && table.style.display !== 'none';
  return {
    fallback: !!container.querySelector('#fallback'),
    tableVisible,
    rows: tableVisible ? [...table.querySelectorAll('td')].map((td) => td.textContent).join(', ') : '',
    indicator: container.querySelector('#chi-bao').textContent,
    pageLabel: container.querySelector('#so-trang').textContent,
  };
}

async function runVariant(variant) {
  const api = createApi();
  const ctl = { saveFilter: createSaveFilter() };
  const log = [];
  const App = makeApp(variant, api, ctl, log);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => root.render(h(App)));
  await act(async () => api.respond(1));
  const before = snapshot(container);

  await act(async () => ctl.go(2));
  if (variant.includes('await')) await act(async () => ctl.saveFilter.finish());
  const during = snapshot(container); // trang 2 chưa về
  const logDuring = [...log];

  await act(async () => api.respond(2));
  const after = snapshot(container);

  // Quay lại trang 1 bằng cập nhật khẩn: promise trang 1 đã resolve và còn trong cache.
  await act(async () => ctl.goUrgent(1));
  const back = snapshot(container);

  await act(async () => root.unmount());
  container.remove();
  return { variant, before, during, after, back, cleanedLayout: logDuring.includes('cleanup layout 1') };
}

const variants = [
  'cap-nhat-khan',
  'transition',
  'transition + key',
  'transition + await',
  'transition + await + boc-lai',
  'useDeferredValue',
];
const results = {};
for (const v of variants) {
  const r = await runVariant(v);
  results[v] = r;
  console.log(
    `[${v}] trong lúc tải trang 2: fallback=${r.during.fallback}, bảng còn hiện=${r.during.tableVisible}` +
      ` (${r.during.rows || '—'}), nhãn "${r.during.pageLabel}", chỉ báo="${r.during.indicator}", layout Effect của trang 1 bị dọn=${r.cleanedLayout}` +
      ` | sau khi về: ${r.after.rows} | quay lại trang 1 (khẩn, đã cache): fallback=${r.back.fallback}`,
  );
}

// ---------- Bấm liên tiếp: trang 2 rồi trang 3, trang 3 về trước, trang 2 về sau ----------
async function runRapid() {
  const api = createApi();
  const ctl = { saveFilter: createSaveFilter() };
  const App = makeApp('transition', api, ctl, []);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(h(App)));
  await act(async () => api.respond(1));
  await act(async () => ctl.go(2));
  await act(async () => ctl.go(3));
  const bothPending = snapshot(container);
  await act(async () => api.respond(3));
  const after3 = snapshot(container);
  await act(async () => api.respond(2));
  const after2 = snapshot(container);
  const requested = api.requested();
  await act(async () => root.unmount());
  container.remove();
  return { bothPending, after3, after2, requested };
}
const rapid = await runRapid();
console.log(
  `[transition, bấm liên tiếp 2 rồi 3] khi cả hai chưa về: ${rapid.bothPending.rows}, nhãn "${rapid.bothPending.pageLabel}", fallback=${rapid.bothPending.fallback}` +
    ` | trang 3 về: ${rapid.after3.rows} | trang 2 về sau: ${rapid.after2.rows} | trang đã yêu cầu: ${rapid.requested.join(', ')}`,
);

// ---------- Tự kiểm tra ----------
const failures = [];
function expect(cond, msg) {
  if (!cond) failures.push(msg);
}
const OLD = 'Đơn 1, Đơn 2, Đơn 3';
const NEW = 'Đơn 4, Đơn 5, Đơn 6';
const fallbackCases = ['cap-nhat-khan', 'transition + key', 'transition + await'];
const keepCases = ['transition', 'transition + await + boc-lai', 'useDeferredValue'];

for (const v of variants) {
  const r = results[v];
  expect(r.before.rows === OLD && !r.before.fallback, `${v}: trước khi bấm phải hiện trang 1`);
  expect(r.after.rows === NEW && !r.after.fallback, `${v}: sau khi trang 2 về phải hiện trang 2, thấy "${r.after.rows}"`);
  // Promise đã resolve trong cache: dù cập nhật khẩn, use() đọc được ngay, không hiện fallback.
  expect(r.back.rows === OLD && !r.back.fallback, `${v}: quay lại trang 1 đã cache không được hiện fallback, thấy fallback=${r.back.fallback}`);
}
for (const v of fallbackCases) {
  const r = results[v];
  expect(r.during.fallback && !r.during.tableVisible, `${v} phải thay bảng bằng fallback trong lúc tải`);
}
// Cập nhật khẩn ẩn nội dung đã hiện và dọn layout Effect của nó.
expect(results['cap-nhat-khan'].cleanedLayout, 'cap-nhat-khan phải dọn layout Effect của trang 1 khi ẩn bảng');
for (const v of keepCases) {
  const r = results[v];
  expect(!r.during.fallback && r.during.tableVisible && r.during.rows === OLD, `${v} phải giữ bảng trang 1 trong lúc tải, thấy fallback=${r.during.fallback}`);
  expect(r.during.indicator === 'đang tải trang mới', `${v} phải có chỉ báo đang tải, thấy "${r.during.indicator}"`);
  expect(!r.cleanedLayout, `${v} không được dọn layout Effect của trang 1 trong lúc tải`);
}

// Transition: nhãn số trang cũng giữ giá trị cũ; useDeferredValue: nhãn đổi ngay.
expect(results['transition'].during.pageLabel === 'Trang 1', `transition: nhãn phải còn "Trang 1", thấy "${results['transition'].during.pageLabel}"`);
expect(results['useDeferredValue'].during.pageLabel === 'Trang 2', `useDeferredValue: nhãn phải đổi ngay thành "Trang 2", thấy "${results['useDeferredValue'].during.pageLabel}"`);
// Bấm liên tiếp: không fallback, trang 3 hiện khi về, trang 2 về sau không ghi đè.
expect(!rapid.bothPending.fallback && rapid.bothPending.rows === OLD, 'bấm liên tiếp: khi chưa có trang nào về phải giữ trang 1, không fallback');
expect(rapid.after3.rows === 'Đơn 7, Đơn 8, Đơn 9', `bấm liên tiếp: trang 3 về phải hiện trang 3, thấy "${rapid.after3.rows}"`);
expect(rapid.after2.rows === 'Đơn 7, Đơn 8, Đơn 9', `bấm liên tiếp: trang 2 về sau không được ghi đè, thấy "${rapid.after2.rows}"`);
expect(rapid.requested.join(',') === '1,2,3', `bấm liên tiếp: phải đã yêu cầu trang 1, 2, 3, thấy ${rapid.requested.join(',')}`);

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-15 đạt kỳ vọng: cập nhật khẩn, key đổi theo trang và setState sau await đều thay bảng bằng fallback; startTransition (bọc lại sau await) và useDeferredValue giữ bảng cũ kèm chỉ báo đang tải; quay lại trang đã cache thì không có fallback; bấm liên tiếp thì trang về sau cùng không ghi đè',
);
