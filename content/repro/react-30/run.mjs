// Repro react-30: lỗi nào Error Boundary bắt được, lỗi nào lọt, và cách đưa chúng về giám sát.
// Render component thật bằng React 19 (react-dom/client) trên DOM của jsdom, dùng act.
// Mỗi kịch bản tạo một root mới với onCaughtError và onUncaughtError của createRoot,
// đếm số lần mỗi callback được gọi và đọc DOM sau thao tác:
//   A. Không có boundary nào: biểu đồ ném lỗi khi render -> cả trang trắng, onUncaughtError chạy.
//   B. Boundary theo widget: biểu đồ ném lỗi -> chỉ biểu đồ hiện fallback, bảng và sidebar còn,
//      onCaughtError nhận componentStack có tên component ném lỗi.
//   C. Lỗi trong onClick: boundary không bắt, hai callback của root không chạy, chỉ window "error" thấy.
//   D. Lỗi trong callback setTimeout: giống C, boundary và hai callback không thấy.
//   E. try/catch trong onClick, set state lỗi rồi ném lại khi render: boundary bắt, onCaughtError chạy.
//   F. startTransition (từ useTransition) với hàm async bị reject: boundary bắt.
//   G. Phục hồi: đổi key của boundary (đổi route) và nút thử lại (reset state của boundary).
//   H. Chính fallback ném lỗi: lỗi lan lên boundary cha; không có boundary cha thì cả cây bị gỡ.
//   I. Cùng một lỗi gọi cả onCaughtError của root lẫn componentDidCatch, mỗi cái 1 lần, onCaughtError trước;
//      ở bản development lỗi đã bị boundary bắt không tới window "error" (React 19 không ném lại).
//   J. Root không truyền callback: lỗi caught mặc định ra console.error, lỗi uncaught mặc định tới window "error".
//   K. Lỗi ném trong useEffect / useLayoutEffect: boundary bắt; setTimeout đặt trong effect thì không.
//   L. componentStack ở bản production (file con prod-stack.mjs): mang tên hàm, kèm file:dòng:cột.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1. Không cần mạng, tất định.
import { JSDOM, VirtualConsole } from 'jsdom';

// VirtualConsole rỗng: jsdom không in lỗi "Uncaught" ra terminal, ta tự đếm qua sự kiện "error" của window.
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  virtualConsole: new VirtualConsole(),
});
const win = dom.window;
globalThis.window = win;
globalThis.document = win.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { flushSync } = await import('react-dom');
const { act, Component, useState, useTransition, createElement: h } = React;

// React dev in lỗi đã bắt ra console.error; tắt để output gọn, không ảnh hưởng hành vi.
console.error = () => {};
console.warn = () => {};

const failures = [];
function check(cond, msg) {
  if (!cond) failures.push(msg);
}

// Lỗi lọt tới window (event handler, setTimeout) được đếm ở đây.
let windowErrors = [];
win.addEventListener('error', (ev) => {
  windowErrors.push(ev.error?.message ?? ev.message);
  ev.preventDefault();
});

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return h(
        'div',
        { 'data-fallback': this.props.name },
        `Lỗi ở ${this.props.name}`,
        h('button', { 'data-retry': this.props.name, onClick: () => this.setState({ error: null }) }, 'Thử lại'),
      );
    }
    return this.props.children;
  }
}

function makeRoot() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const log = { caught: [], uncaught: [] };
  const root = createRoot(container, {
    onCaughtError: (error, info) => log.caught.push({ message: error.message, stack: info.componentStack }),
    onUncaughtError: (error, info) => log.uncaught.push({ message: error.message, stack: info.componentStack }),
  });
  return { container, root, log };
}

async function click(container, selector) {
  const el = container.querySelector(selector);
  if (!el) throw new Error(`không tìm thấy ${selector}`);
  await act(async () => {
    el.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  });
}

const Table = () => h('table', { 'data-w': 'table' });
const Sidebar = () => h('nav', { 'data-w': 'sidebar' });
function Chart({ broken }) {
  if (broken) throw new Error('chart: dữ liệu null');
  return h('svg', { 'data-w': 'chart' });
}

function Dashboard({ withBoundaries, broken }) {
  const wrap = (name, el) => (withBoundaries ? h(ErrorBoundary, { name }, el) : el);
  return h(
    'div',
    null,
    wrap('sidebar', h(Sidebar)),
    wrap('table', h(Table)),
    wrap('chart', h(Chart, { broken })),
  );
}

const widgets = (c) => ['table', 'sidebar', 'chart'].filter((w) => c.querySelector(`[data-w="${w}"]`));

// ---------- A. Không có boundary ----------
{
  const { container, root, log } = makeRoot();
  await act(async () => root.render(h(Dashboard, { withBoundaries: false, broken: false })));
  const before = widgets(container).length;
  // act ném lại lỗi không ai bắt thay vì gọi onUncaughtError, nên kịch bản này render như ngoài test:
  // tắt môi trường act, render đồng bộ bằng flushSync.
  windowErrors = [];
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    flushSync(() => root.render(h(Dashboard, { withBoundaries: false, broken: true })));
  } catch {}
  await new Promise((r) => setTimeout(r, 20));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const after = container.innerHTML.length;
  console.log(
    `[A] không boundary    -> widget trước: ${before}, HTML sau lỗi: ${after} ký tự | caught ${log.caught.length}, uncaught ${log.uncaught.length}; window error: ${windowErrors.length}`,
  );
  check(windowErrors.length === 0, `A: đã truyền onUncaughtError thì lỗi không còn tới window, thấy ${windowErrors.length}`);
  check(before === 3, `A: trước lỗi phải có 3 widget, thấy ${before}`);
  check(after === 0, `A: lỗi không ai bắt phải gỡ cả trang (HTML rỗng), thấy ${after} ký tự`);
  check(log.uncaught.length === 1 && log.caught.length === 0, `A: phải là 1 uncaught, 0 caught; thấy uncaught ${log.uncaught.length}, caught ${log.caught.length}`);
  root.unmount();
}

// ---------- B. Boundary theo widget ----------
{
  const { container, root, log } = makeRoot();
  await act(async () => root.render(h(Dashboard, { withBoundaries: true, broken: true })));
  const alive = widgets(container);
  const fb = container.querySelector('[data-fallback="chart"]');
  const stack = log.caught[0]?.stack ?? '';
  const hasChart = /\bChart\b/.test(stack);
  const hasDashboard = /\bDashboard\b/.test(stack);
  console.log(
    `[B] boundary widget   -> còn: ${alive.join(', ')}; fallback chart: ${fb ? 'có' : 'không'} | caught ${log.caught.length}, uncaught ${log.uncaught.length}; componentStack có Chart: ${hasChart}, có Dashboard: ${hasDashboard}`,
  );
  check(alive.join() === 'table,sidebar', `B: bảng và sidebar phải còn, thấy [${alive}]`);
  check(fb !== null, 'B: phải hiện fallback của chart');
  check(log.caught.length === 1 && log.uncaught.length === 0, `B: phải là 1 caught, 0 uncaught; thấy caught ${log.caught.length}, uncaught ${log.uncaught.length}`);
  check(hasChart && hasDashboard, 'B: componentStack phải chứa Chart và Dashboard');
  root.unmount();
}

// ---------- C. Lỗi trong onClick ----------
function SaveButtonThrows() {
  return h('button', {
    'data-save': '1',
    onClick: () => {
      throw new Error('save: 500');
    },
  }, 'Lưu');
}
{
  const { container, root, log } = makeRoot();
  windowErrors = [];
  await act(async () => root.render(h(ErrorBoundary, { name: 'form' }, h(SaveButtonThrows))));
  await click(container, '[data-save]');
  const fb = container.querySelector('[data-fallback]');
  console.log(
    `[C] lỗi onClick       -> fallback: ${fb ? 'có' : 'không'} | caught ${log.caught.length}, uncaught ${log.uncaught.length}; window error: ${windowErrors.length}`,
  );
  check(fb === null, 'C: boundary không được bắt lỗi của event handler');
  check(log.caught.length === 0 && log.uncaught.length === 0, `C: onCaughtError/onUncaughtError không được chạy; thấy caught ${log.caught.length}, uncaught ${log.uncaught.length}`);
  check(windowErrors.length === 1 && windowErrors[0] === 'save: 500', `C: lỗi phải tới window "error" đúng 1 lần, thấy ${JSON.stringify(windowErrors)}`);
  root.unmount();
}

// ---------- D. Lỗi trong callback setTimeout ----------
function PollerThrows() {
  return h('button', {
    'data-poll': '1',
    onClick: () => {
      win.setTimeout(() => {
        throw new Error('poll: timeout');
      }, 0);
    },
  }, 'Làm mới');
}
{
  const { container, root, log } = makeRoot();
  windowErrors = [];
  await act(async () => root.render(h(ErrorBoundary, { name: 'poll' }, h(PollerThrows))));
  await click(container, '[data-poll]');
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  const fb = container.querySelector('[data-fallback]');
  console.log(
    `[D] lỗi setTimeout    -> fallback: ${fb ? 'có' : 'không'} | caught ${log.caught.length}, uncaught ${log.uncaught.length}; window error: ${windowErrors.length}`,
  );
  check(fb === null, 'D: boundary không được bắt lỗi trong setTimeout');
  check(log.caught.length === 0 && log.uncaught.length === 0, `D: hai callback của root không được chạy; thấy caught ${log.caught.length}, uncaught ${log.uncaught.length}`);
  check(windowErrors.length === 1 && windowErrors[0] === 'poll: timeout', `D: lỗi phải tới window "error" đúng 1 lần, thấy ${JSON.stringify(windowErrors)}`);
  root.unmount();
}

// ---------- E. try/catch, set state rồi ném lại trong render ----------
function SaveButtonRethrow() {
  const [error, setError] = useState(null);
  if (error) throw error; // ném trong render nên boundary bắt được
  return h('button', {
    'data-save': '1',
    onClick: () => {
      try {
        throw new Error('save: 500');
      } catch (e) {
        setError(e);
      }
    },
  }, 'Lưu');
}
{
  const { container, root, log } = makeRoot();
  windowErrors = [];
  await act(async () => root.render(h(ErrorBoundary, { name: 'form' }, h(SaveButtonRethrow))));
  await click(container, '[data-save]');
  const fb = container.querySelector('[data-fallback="form"]');
  const hasComp = /\bSaveButtonRethrow\b/.test(log.caught[0]?.stack ?? '');
  console.log(
    `[E] set state + ném   -> fallback: ${fb ? 'có' : 'không'} | caught ${log.caught.length}, uncaught ${log.uncaught.length}; window error: ${windowErrors.length}; componentStack có SaveButtonRethrow: ${hasComp}`,
  );
  check(fb !== null, 'E: boundary phải bắt lỗi được ném lại trong render');
  check(log.caught.length === 1 && log.caught[0].message === 'save: 500', `E: onCaughtError phải nhận đúng lỗi "save: 500", thấy ${JSON.stringify(log.caught.map((x) => x.message))}`);
  check(windowErrors.length === 0, `E: không được còn lỗi lọt ra window, thấy ${windowErrors.length}`);
  root.unmount();
}

// ---------- F. startTransition với hàm async bị reject ----------
function SaveButtonTransition() {
  const [pending, startTransition] = useTransition();
  return h('button', {
    'data-save': '1',
    disabled: pending,
    onClick: () => {
      startTransition(async () => {
        await Promise.resolve();
        throw new Error('save: 503');
      });
    },
  }, 'Lưu');
}
{
  const { container, root, log } = makeRoot();
  windowErrors = [];
  await act(async () => root.render(h(ErrorBoundary, { name: 'form' }, h(SaveButtonTransition))));
  await click(container, '[data-save]');
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  const fb = container.querySelector('[data-fallback="form"]');
  console.log(
    `[F] startTransition   -> fallback: ${fb ? 'có' : 'không'} | caught ${log.caught.length}, uncaught ${log.uncaught.length}; window error: ${windowErrors.length}`,
  );
  check(fb !== null, 'F: boundary phải bắt lỗi của hàm truyền vào startTransition');
  check(log.caught.length === 1 && log.caught[0].message === 'save: 503', `F: onCaughtError phải nhận "save: 503", thấy ${JSON.stringify(log.caught.map((x) => x.message))}`);
  root.unmount();
}

// ---------- G. Phục hồi: đổi key khi đổi route, và nút thử lại ----------
// Biểu đồ lỗi với dữ liệu của route "/a", bình thường ở route "/b".
const badRoutes = new Set(['/a']);
function RouteChart({ route }) {
  if (badRoutes.has(route)) throw new Error(`chart: dữ liệu ${route} hỏng`);
  return h('svg', { 'data-w': 'chart' });
}
function Page({ route, keyed }) {
  return h(ErrorBoundary, { name: 'chart', key: keyed ? route : undefined }, h(RouteChart, { route }));
}
for (const keyed of [false, true]) {
  const { container, root } = makeRoot();
  await act(async () => root.render(h(Page, { route: '/a', keyed })));
  const failed = container.querySelector('[data-fallback]') !== null;
  await act(async () => root.render(h(Page, { route: '/b', keyed })));
  const recovered = container.querySelector('[data-w="chart"]') !== null;
  console.log(
    `[G] đổi route, key=${keyed ? 'route' : 'không'} -> /a lỗi: ${failed}; sang /b hiện lại chart: ${recovered}`,
  );
  check(failed, `G(key=${keyed}): route /a phải hiện fallback`);
  if (keyed) check(recovered, 'G: đổi key của boundary theo route phải render lại chart ở /b');
  else check(!recovered, 'G: không đổi key thì boundary vẫn kẹt ở fallback dù route đã đổi');
  root.unmount();
}
{
  // Nút thử lại: lần đầu lỗi (dữ liệu hỏng), sửa dữ liệu rồi bấm "Thử lại" thì render lại được.
  const { container, root } = makeRoot();
  badRoutes.add('/c');
  await act(async () => root.render(h(Page, { route: '/c', keyed: true })));
  const failed = container.querySelector('[data-fallback]') !== null;
  badRoutes.delete('/c'); // giả lập lần thử sau dữ liệu đã đúng
  await click(container, '[data-retry]');
  const recovered = container.querySelector('[data-w="chart"]') !== null;
  console.log(`[G] nút thử lại       -> lần đầu lỗi: ${failed}; sau khi bấm Thử lại hiện chart: ${recovered}`);
  check(failed && recovered, 'G: reset state của boundary bằng nút Thử lại phải render lại được');
  root.unmount();
}

// ---------- H. Chính fallback ném lỗi ----------
// Boundary có fallback hỏng (đọc thuộc tính của dữ liệu null để hiện thông báo).
class BrokenFallbackBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      const data = null;
      return h('div', null, data.title); // ném TypeError khi render fallback
    }
    return this.props.children;
  }
}
for (const withParent of [true, false]) {
  const { container, root, log } = makeRoot();
  const inner = h(BrokenFallbackBoundary, null, h(Chart, { broken: true }));
  const tree = withParent ? h(ErrorBoundary, { name: 'route' }, inner) : inner;
  if (withParent) {
    await act(async () => root.render(tree));
  } else {
    globalThis.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      flushSync(() => root.render(tree));
    } catch {}
    await new Promise((r) => setTimeout(r, 20));
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  }
  const routeFb = container.querySelector('[data-fallback="route"]') !== null;
  const html = container.innerHTML.length;
  console.log(
    `[H] fallback ném lỗi, boundary cha=${withParent ? 'có' : 'không'} -> fallback route: ${routeFb}; HTML: ${html} ký tự | caught ${log.caught.length}, uncaught ${log.uncaught.length}`,
  );
  if (withParent) {
    check(routeFb, 'H: fallback hỏng thì lỗi phải lan lên boundary cha và boundary cha hiện fallback');
    check(log.caught.length >= 1 && log.uncaught.length === 0, `H: lỗi phải được boundary cha bắt (caught ≥ 1, uncaught 0), thấy caught ${log.caught.length}, uncaught ${log.uncaught.length}`);
  } else {
    check(html === 0, `H: không có boundary cha thì cả cây bị gỡ, thấy ${html} ký tự`);
    check(log.uncaught.length >= 1, `H: không có boundary cha thì onUncaughtError phải chạy, thấy ${log.uncaught.length}`);
  }
  root.unmount();
}

// ---------- I. componentDidCatch và onCaughtError cùng nhận một lỗi ----------
// Nếu gửi giám sát ở cả hai chỗ thì cùng một lỗi bị gửi hai lần. Kiểm thêm thứ tự gọi:
// onCaughtError của root chạy trước componentDidCatch, nên boundary không thể gắn ngữ cảnh
// lên đối tượng lỗi để root gửi kèm.
const order = [];
class TaggingBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    order.push('componentDidCatch');
    error.widget = this.props.name; // thử gắn ngữ cảnh widget lên chính đối tượng lỗi
  }
  render() {
    return this.state.error ? h('div', { 'data-fallback': this.props.name }) : this.props.children;
  }
}
{
  const container = document.createElement('div');
  document.body.appendChild(container);
  const seen = [];
  const root = createRoot(container, {
    onCaughtError: (error) => {
      order.push('onCaughtError');
      seen.push(error.widget ?? 'chưa có');
    },
  });
  windowErrors = [];
  await act(async () => root.render(h(TaggingBoundary, { name: 'chart' }, h(Chart, { broken: true }))));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  const cdc = order.filter((x) => x === 'componentDidCatch').length;
  const occ = order.filter((x) => x === 'onCaughtError').length;
  console.log(`[I] cùng một lỗi      -> componentDidCatch ${cdc} lần, onCaughtError ${occ} lần; thứ tự: ${order.join(' -> ')}; onCaughtError thấy widget: ${seen.join(',')}; window error (bản ${process.env.NODE_ENV === 'production' ? 'production' : 'development'}): ${windowErrors.length}`);
  check(cdc === 1 && occ === 1, `I: mỗi callback phải chạy đúng 1 lần cho cùng một lỗi; thấy componentDidCatch ${cdc}, onCaughtError ${occ}`);
  check(order[0] === 'onCaughtError' && seen[0] === 'chưa có', `I: onCaughtError phải chạy trước componentDidCatch nên chưa thấy ngữ cảnh widget; thấy ${order.join(',')}, widget ${seen[0]}`);
  check(windowErrors.length === 0, `I: React 19 không ném lại lỗi đã bị boundary bắt, nên ở bản development window "error" phải 0 lần; thấy ${windowErrors.length}`);
  root.unmount();
}

// ---------- J. Hành vi mặc định khi KHÔNG truyền onCaughtError / onUncaughtError ----------
// Lỗi caught mặc định đi console.error; lỗi uncaught mặc định đi reportError, tức tới sự kiện "error" của window.
{
  const errorsLogged = [];
  console.error = (...args) => errorsLogged.push(args.find((x) => x instanceof Error));
  // J1: boundary bắt lỗi, root không có onCaughtError.
  const c1 = document.createElement('div');
  document.body.appendChild(c1);
  const r1 = createRoot(c1);
  windowErrors = [];
  await act(async () => r1.render(h(ErrorBoundary, { name: 'chart' }, h(Chart, { broken: true }))));
  const caughtToConsole = errorsLogged.filter((e) => e?.message === 'chart: dữ liệu null').length;
  const caughtToWindow = windowErrors.length;
  r1.unmount();
  // J2: không boundary, root không có onUncaughtError.
  const c2 = document.createElement('div');
  document.body.appendChild(c2);
  const r2 = createRoot(c2);
  windowErrors = [];
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    flushSync(() => r2.render(h(Chart, { broken: true })));
  } catch {}
  await new Promise((r) => setTimeout(r, 20));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const uncaughtToWindow = windowErrors.filter((m) => m === 'chart: dữ liệu null').length;
  r2.unmount();
  console.error = () => {};
  console.log(
    `[J] mặc định của root -> lỗi caught: console.error ${caughtToConsole}, window error ${caughtToWindow} | lỗi uncaught: window error ${uncaughtToWindow}`,
  );
  check(caughtToConsole === 1 && caughtToWindow === 0, `J: lỗi caught mặc định phải ghi console.error 1 lần và không tới window; thấy console ${caughtToConsole}, window ${caughtToWindow}`);
  check(uncaughtToWindow === 1, `J: lỗi uncaught mặc định phải tới window "error" 1 lần (reportError), thấy ${uncaughtToWindow}`);
}

// ---------- K. Lỗi trong useEffect / useLayoutEffect, và setTimeout đặt trong effect ----------
function ChartEffectThrows() {
  React.useEffect(() => {
    throw new Error('chart: khởi tạo thư viện vẽ lỗi');
  }, []);
  return h('svg', { 'data-w': 'chart' });
}
function ChartLayoutEffectThrows() {
  React.useLayoutEffect(() => {
    throw new Error('chart: đo kích thước lỗi');
  }, []);
  return h('svg', { 'data-w': 'chart' });
}
function ChartTimeoutInEffect() {
  React.useEffect(() => {
    const id = win.setTimeout(() => {
      throw new Error('chart: lỗi trong setTimeout của effect');
    }, 0);
    return () => win.clearTimeout(id);
  }, []);
  return h('svg', { 'data-w': 'chart' });
}
for (const [label, Comp] of [
  ['useEffect', ChartEffectThrows],
  ['useLayoutEffect', ChartLayoutEffectThrows],
  ['setTimeout trong effect', ChartTimeoutInEffect],
]) {
  const { container, root, log } = makeRoot();
  windowErrors = [];
  await act(async () => root.render(h(ErrorBoundary, { name: 'chart' }, h(Comp))));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  const fb = container.querySelector('[data-fallback="chart"]') !== null;
  console.log(
    `[K] lỗi ${label.padEnd(23)} -> fallback: ${fb ? 'có' : 'không'} | caught ${log.caught.length}, uncaught ${log.uncaught.length}; window error: ${windowErrors.length}`,
  );
  if (label === 'setTimeout trong effect') {
    check(!fb && log.caught.length === 0 && windowErrors.length === 1, `K: setTimeout đặt trong effect không được vào boundary, chỉ tới window; thấy fallback ${fb}, caught ${log.caught.length}, window ${windowErrors.length}`);
  } else {
    check(fb && log.caught.length === 1 && log.uncaught.length === 0, `K: lỗi ném trong ${label} phải được boundary bắt (fallback, caught 1); thấy fallback ${fb}, caught ${log.caught.length}, uncaught ${log.uncaught.length}`);
  }
  root.unmount();
}

// ---------- L. componentStack ở bản production: tên lấy từ tên hàm ----------
// Chạy file con prod-stack.mjs với NODE_ENV=production (bản react-dom production).
// Component tên "a" (như sau khi minify) có gán displayName = 'Chart'.
{
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const child = fileURLToPath(new URL('./prod-stack.mjs', import.meta.url));
  const res = spawnSync(process.execPath, [child], {
    env: { ...process.env, NODE_ENV: 'production' },
    encoding: 'utf8',
    timeout: 30000,
  });
  let out = null;
  try {
    out = JSON.parse(res.stdout.trim().split('\n').pop());
  } catch {}
  if (!out) {
    failures.push(`L: không đọc được kết quả của prod-stack.mjs (mã thoát ${res.status}): ${res.stderr}`);
  } else {
    console.log(
      `[L] production stack  -> NODE_ENV: ${out.env}; dòng đầu có tên "a": ${out.hasA}; có "Chart" (displayName): ${out.hasChart}; dòng có file:dòng:cột: ${out.hasLocation}`,
    );
    check(out.env === 'production', 'L: file con phải chạy bản production');
    check(out.hasA && !out.hasChart, 'L: componentStack ở production phải mang tên hàm "a", không lấy displayName "Chart"');
    check(out.hasLocation, 'L: mỗi dòng componentStack phải kèm vị trí file:dòng:cột để tra source map');
  }
}

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-30 đạt kỳ vọng: không boundary thì cả trang trắng (onUncaughtError); boundary theo widget giữ phần còn lại (onCaughtError kèm componentStack); lỗi onClick và setTimeout không vào boundary nào, chỉ tới window; set state rồi ném lại trong render, hoặc startTransition, đưa lỗi vào boundary; đổi key hoặc nút thử lại phục hồi boundary; fallback hỏng thì lỗi lan lên boundary cha; cùng một lỗi gọi cả onCaughtError lẫn componentDidCatch, onCaughtError trước, không tới window; mặc định lỗi caught ra console.error, lỗi uncaught tới window; lỗi trong useEffect/useLayoutEffect vào boundary, setTimeout trong effect thì không; componentStack production mang tên hàm kèm file:dòng:cột',
);
process.exit(0);
