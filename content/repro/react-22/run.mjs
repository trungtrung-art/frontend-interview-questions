// Repro react-22: store tự viết, đọc qua useEffect + useState so với useSyncExternalStore.
// Render component thật bằng React 19 trên DOM của jsdom. Năm phần:
//   A. getSnapshot trả object mới mỗi lần gọi  -> cảnh báo "should be cached" và lỗi vòng lặp vô hạn
//   B. store bất biến, getSnapshot trả thẳng state hoặc một giá trị nguyên thủy -> render đúng số lần
//   C. store khả biến: trả thẳng dữ liệu sửa tại chỗ thì không render lại; cache snapshot theo phiên bản thì đúng
//   D. render đồng thời (startTransition), store đổi giữa lúc React nhường luồng:
//      cách useEffect + useState commit giao diện lệch (tearing) và giữ giá trị cũ mãi,
//      useSyncExternalStore commit giao diện nhất quán
//   E. render ở server: thiếu getServerSnapshot thì lỗi, có thì dùng giá trị của nó
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1. Không cần mạng.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { renderToString } = await import('react-dom/server');
const {
  act,
  startTransition,
  useState,
  useEffect,
  useLayoutEffect,
  useSyncExternalStore,
  createElement: h,
} = React;

const failures = [];
const expect = (ok, msg) => {
  if (!ok) failures.push(msg);
};

// Store tự viết, kiểu bất biến: set thay cả object state.
function createStore(initial) {
  let state = initial;
  const listeners = new Set();
  return {
    getState: () => state,
    setState: (next) => {
      state = next;
      listeners.forEach((l) => l());
    },
    // Báo cho listener mà không đổi dữ liệu (ví dụ một trường khác của store đổi).
    notify: () => listeners.forEach((l) => l()),
    subscribe: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

// Bắt console.error trong một đoạn code để đọc cảnh báo của React.
async function captureErrors(fn) {
  const logs = [];
  const orig = console.error;
  console.error = (...args) => logs.push(args.map(String).join(' '));
  try {
    await fn();
  } finally {
    console.error = orig;
  }
  return logs;
}

// ---------- A. getSnapshot trả object mới mỗi lần ----------
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
{
  const store = createStore({ count: 0, user: 'an' });
  let renders = 0;
  // 🔴 Hàm khai báo ngoài component nên identity ổn định (giống bọc useCallback),
  // nhưng mỗi lần gọi vẫn trả object mới dù store không đổi.
  const getSnapshotBad = () => ({ count: store.getState().count });
  function Counter() {
    renders++;
    const snap = useSyncExternalStore(store.subscribe, getSnapshotBad);
    return h('span', null, String(snap.count));
  }
  let thrown = '';
  const container = document.createElement('div');
  const root = createRoot(container);
  const logs = await captureErrors(async () => {
    try {
      await act(async () => root.render(h(Counter)));
    } catch (e) {
      thrown = e.message;
    }
  });
  const warned = logs.some((l) => l.includes('The result of getSnapshot should be cached'));
  console.log(`[A] getSnapshot trả object mới -> cảnh báo cache: ${warned ? 'có' : 'không'}; lỗi: "${thrown.slice(0, 33)}…"; số lần render trước khi React dừng: ${renders}`);
  expect(warned, 'A: phải thấy cảnh báo "The result of getSnapshot should be cached"');
  expect(thrown.startsWith('Maximum update depth exceeded'), `A: phải ném lỗi "Maximum update depth exceeded", thấy "${thrown}"`);
  expect(renders > 10, `A: phải render lặp nhiều lần, thấy ${renders}`);
  root.unmount();
}

// ---------- B. Store bất biến, getSnapshot trả thẳng state hoặc giá trị nguyên thủy ----------
{
  const store = createStore({ count: 0, user: 'an' });
  const renders = { Whole: 0, CountOnly: 0 };
  function Whole() {
    renders.Whole++;
    const state = useSyncExternalStore(store.subscribe, store.getState); // trả thẳng object bất biến
    return h('span', null, `${state.user}:${state.count}`);
  }
  function CountOnly() {
    renders.CountOnly++;
    const count = useSyncExternalStore(store.subscribe, () => store.getState().count); // lát nguyên thủy
    return h('span', null, String(count));
  }
  const container = document.createElement('div');
  const root = createRoot(container);
  const logs = await captureErrors(async () => {
    await act(async () => root.render(h('div', null, h(Whole), h(CountOnly))));
  });
  const afterMount = { ...renders };
  await act(async () => store.notify()); // báo nhưng không đổi gì
  const afterNotify = { ...renders };
  await act(async () => store.setState({ ...store.getState(), user: 'binh' })); // chỉ đổi user
  const afterUser = { ...renders };
  await act(async () => store.setState({ ...store.getState(), count: 1 })); // đổi count
  const afterCount = { ...renders };
  const d = (a, b) => `Whole +${b.Whole - a.Whole}, CountOnly +${b.CountOnly - a.CountOnly}`;
  console.log(`[B] mount: Whole ${afterMount.Whole}, CountOnly ${afterMount.CountOnly}; báo không đổi: ${d(afterMount, afterNotify)}; đổi user: ${d(afterNotify, afterUser)}; đổi count: ${d(afterUser, afterCount)}; DOM "${container.textContent}"`);
  expect(logs.length === 0, `B: không được có cảnh báo, thấy ${logs.length}`);
  expect(afterMount.Whole === 1 && afterMount.CountOnly === 1, 'B: mỗi component render 1 lần khi mount');
  expect(afterNotify.Whole === 1 && afterNotify.CountOnly === 1, 'B: báo mà snapshot không đổi thì không render lại');
  expect(afterUser.Whole === 2 && afterUser.CountOnly === 1, 'B: đổi user chỉ làm Whole render lại');
  expect(afterCount.Whole === 3 && afterCount.CountOnly === 2, 'B: đổi count làm cả hai render lại');
  expect(container.textContent === 'binh:11', `B: DOM phải là "binh:11", thấy "${container.textContent}"`);
  await act(async () => root.unmount());
}

// ---------- C. Store khả biến, getSnapshot cache theo phiên bản ----------
{
  // Store sửa tại chỗ (push vào mảng), có số phiên bản tăng mỗi lần sửa.
  const items = [];
  let version = 0;
  const listeners = new Set();
  const mutable = {
    add: (x) => {
      items.push(x);
      version++;
      listeners.forEach((l) => l());
    },
    subscribe: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
  // C1. 🔴 getSnapshot trả thẳng mảng bị sửa tại chỗ: tham chiếu không đổi nên React không render lại.
  let rendersInPlace = 0;
  function ListInPlace() {
    rendersInPlace++;
    const list = useSyncExternalStore(mutable.subscribe, () => items);
    return h('span', null, list.join(','));
  }
  const c1 = document.createElement('div');
  const r1 = createRoot(c1);
  await act(async () => r1.render(h(ListInPlace)));
  await act(async () => mutable.add('x'));
  const domInPlace = c1.textContent;
  console.log(`[C] trả thẳng mảng sửa tại chỗ -> render: ${rendersInPlace} (1 mount, thêm 'x' không render lại); DOM "${domInPlace}" trong khi store có ${items.length} phần tử`);
  expect(rendersInPlace === 1, `C: trả mảng sửa tại chỗ thì không render lại, thấy ${rendersInPlace} lần render`);
  expect(domInPlace === '', `C: DOM phải còn rỗng (cũ), thấy "${domInPlace}"`);
  await act(async () => r1.unmount());
  items.length = 0;
  version++;

  // C2. ✅ cache snapshot bất biến theo phiên bản.
  let cached = { version: -1, snapshot: null };
  function getSnapshot() {
    if (cached.version !== version) {
      cached = { version, snapshot: Object.freeze([...items]) }; // snapshot bất biến mới khi dữ liệu đổi
    }
    return cached.snapshot; // chưa đổi thì trả lại đúng snapshot cũ
  }
  let renders = 0;
  function List() {
    renders++;
    const list = useSyncExternalStore(mutable.subscribe, getSnapshot);
    return h('span', null, list.join(','));
  }
  const container = document.createElement('div');
  const root = createRoot(container);
  const logs = await captureErrors(async () => {
    await act(async () => root.render(h(List)));
    await act(async () => mutable.add('a'));
    await act(async () => mutable.add('b'));
  });
  console.log(`[C] store khả biến + cache theo phiên bản -> cảnh báo: ${logs.length}; render: ${renders} (1 mount + 2 lần thêm); DOM "${container.textContent}"`);
  expect(logs.length === 0, `C: không được có cảnh báo, thấy ${logs.join(' | ')}`);
  expect(renders === 3, `C: phải render 3 lần, thấy ${renders}`);
  expect(container.textContent === 'a,b', `C: DOM phải là "a,b", thấy "${container.textContent}"`);
  await act(async () => root.unmount());
}

// ---------- D. Tearing khi render đồng thời ----------
// Không dùng act: trong act React render đồng bộ, không nhường luồng. Ở đây render thật bằng Scheduler.
globalThis.IS_REACT_ACT_ENVIRONMENT = false;
const spin = (ms) => {
  const t = performance.now();
  while (performance.now() - t < ms);
};
async function tearing(mode) {
  const store = createStore({ price: 100 });
  const commits = [];
  let scheduled = false;
  function usePrice() {
    if (mode === 'effect') {
      // Cách cũ: chép store vào state, đăng ký nghe trong effect.
      const [price, setPrice] = useState(() => store.getState().price);
      useEffect(() => store.subscribe(() => setPrice(store.getState().price)), []);
      return price;
    }
    return useSyncExternalStore(store.subscribe, () => store.getState().price);
  }
  function Row() {
    const price = usePrice();
    if (!scheduled) {
      // Store đổi ở task kế tiếp, tức là đúng lúc React nhường luồng giữa chừng render.
      scheduled = true;
      setImmediate(() => store.setState({ price: 120 }));
    }
    spin(8); // mỗi dòng render chậm, đủ để React nhường luồng giữa các dòng
    return h('li', null, String(price));
  }
  const container = document.createElement('div');
  function Table() {
    useLayoutEffect(() => {
      commits.push([...container.querySelectorAll('li')].map((li) => li.textContent));
    });
    return h('ul', null, Array.from({ length: 12 }, (_, i) => h(Row, { key: i })));
  }
  const root = createRoot(container);
  startTransition(() => root.render(h(Table)));
  await new Promise((r) => setTimeout(r, 1500)); // đợi render, commit và effect xong; biên rộng
  const final = [...container.querySelectorAll('li')].map((li) => li.textContent);
  root.unmount();
  return { first: commits[0] ?? [], final, store: store.getState().price };
}
const fmt = (arr) => [...new Set(arr)].map((v) => `${arr.filter((x) => x === v).length} dòng ${v}`).join(', ');
{
  const eff = await tearing('effect');
  console.log(`[D] useEffect + useState: commit đầu hiện giá ${fmt(eff.first)}; sau khi effect chạy vẫn hiện ${fmt(eff.final)}; store = ${eff.store}`);
  expect(new Set(eff.first).size > 1, `D: cách useEffect phải commit giao diện lệch (hai giá trị), thấy ${fmt(eff.first)}`);
  expect(eff.final.includes('100'), 'D: cách useEffect phải còn dòng giữ giá cũ 100 vì store đổi trước khi effect đăng ký');
  const uses = await tearing('uses');
  console.log(`[D] useSyncExternalStore: commit đầu hiện giá ${fmt(uses.first)}; cuối cùng ${fmt(uses.final)}; store = ${uses.store}`);
  expect(uses.first.length === 12 && uses.first.every((p) => p === '120'), `D: useSyncExternalStore phải commit cả 12 dòng giá 120, thấy ${fmt(uses.first)}`);
  expect(uses.final.every((p) => p === '120'), 'D: useSyncExternalStore cuối cùng phải là 120 hết');
}

// ---------- E. Render ở server ----------
{
  const subscribe = () => () => {};
  const NoServer = () => h('b', null, String(useSyncExternalStore(subscribe, () => 'client')));
  const WithServer = () => h('b', null, String(useSyncExternalStore(subscribe, () => 'client', () => 'server')));
  let err = '';
  try {
    renderToString(h(NoServer));
  } catch (e) {
    err = e.message;
  }
  const html = renderToString(h(WithServer));
  console.log(`[E] renderToString thiếu getServerSnapshot -> lỗi "${err}"; có getServerSnapshot -> ${html}`);
  expect(err.startsWith('Missing getServerSnapshot'), `E: thiếu getServerSnapshot phải lỗi, thấy "${err}"`);
  expect(html === '<b>server</b>', `E: phải render giá trị của getServerSnapshot, thấy ${html}`);
}

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-22 đạt kỳ vọng: getSnapshot trả object mới gây vòng lặp vô hạn; snapshot bất biến hoặc cache theo phiên bản thì render đúng; useEffect + useState commit giao diện lệch khi render đồng thời còn useSyncExternalStore thì không; thiếu getServerSnapshot thì render ở server lỗi',
);
process.exit(0);
