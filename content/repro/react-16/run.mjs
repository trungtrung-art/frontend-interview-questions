// Repro react-16: network waterfall cha con trên trang dashboard.
// Dựng một "mạng giả" có đồng hồ ảo: mỗi request có độ trễ cố định (ms ảo), repro tự cho
// response về theo thứ tự thời điểm xong. Thời gian là ảo nên kết quả tất định, không phụ thuộc máy.
// So sánh các cách tải dữ liệu, rồi so hai cách đặt Suspense boundary.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useEffect, useState, createElement: h, Suspense, use } = React;

// Độ trễ giả định của từng API (ms ảo). Chỉ dùng để dựng kịch bản.
const LATENCY = { config: 400, sales: 300, traffic: 500, orders: 800 };
const WIDGETS = ['sales', 'traffic', 'orders'];

// ---------- Mạng giả có đồng hồ ảo ----------
// fail: tên các request sẽ bị reject (giả lập API trả lỗi) khi tới thời điểm xong.
function createNetwork({ fail = [] } = {}) {
  const requests = [];
  let now = 0;
  // tag: nhãn dữ liệu (ví dụ id dashboard); không có thì giá trị là `${name}-data`.
  function request(name, tag) {
    return new Promise((resolve, reject) => {
      requests.push({
        name,
        start: now,
        end: now + LATENCY[name],
        done: false,
        resolve: fail.includes(name)
          ? () => reject(new Error(`${name} lỗi 500`))
          : () => resolve({ name, value: tag ? `${name}-${tag}` : `${name}-data` }),
      });
    });
  }
  // Cho request xong sớm nhất "về", đẩy đồng hồ tới thời điểm đó. Trả false nếu không còn request.
  async function step() {
    const pending = requests.filter((r) => !r.done).sort((a, b) => a.end - b.end);
    if (pending.length === 0) return false;
    const next = pending[0];
    now = next.end;
    next.done = true;
    try {
      await act(async () => next.resolve());
    } catch (e) {
      // act ném lại lỗi render không có Error Boundary nào bắt; ghi lại để kiểm.
      actErrors.push(e);
    }
    return true;
  }
  const actErrors = [];
  return { requests, request, step, actErrors, get now() { return now; } };
}

function text(container) {
  return container.textContent;
}

// Chữ người dùng thấy: bỏ phần React đang ẩn (display: none) khi boundary hiện lại fallback.
function visibleText(node) {
  if (node.nodeType === 3) return node.textContent;
  if (node.style && node.style.display === 'none') return '';
  return [...node.childNodes].map(visibleText).join('');
}

function allWidgetsShown(container) {
  return WIDGETS.every((w) => text(container).includes(`${w}-data`));
}

// Chạy mạng tới khi đủ ba widget hiện ra; trả về thời điểm ảo lúc đó.
async function runUntilDone(net, container) {
  for (let i = 0; i < 50; i++) {
    if (allWidgetsShown(container)) return net.now;
    const moved = await net.step();
    if (!moved) break;
  }
  return allWidgetsShown(container) ? net.now : Infinity;
}

function summarize(variant, net, doneAt) {
  const starts = Object.fromEntries(net.requests.map((r) => [r.name, r.start]));
  return { variant, doneAt, starts, count: net.requests.length };
}

// ---------- Biến thể 1: fetch trong useEffect, cha xong mới render con ----------
async function effectWaterfall() {
  const net = createNetwork();
  function Widget({ name }) {
    const [data, setData] = useState(null);
    useEffect(() => {
      let ignore = false;
      net.request(name).then((d) => { if (!ignore) setData(d.value); });
      return () => { ignore = true; };
    }, [name]);
    return h('section', null, data ?? `Đang tải ${name}…`);
  }
  function Dashboard() {
    const [config, setConfig] = useState(null);
    useEffect(() => {
      let ignore = false;
      net.request('config').then((d) => { if (!ignore) setConfig(d.value); });
      return () => { ignore = true; };
    }, []);
    if (!config) return h('p', null, 'Đang tải dashboard…');
    return h('main', null, WIDGETS.map((w) => h(Widget, { key: w, name: w })));
  }
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(h(Dashboard)));
  const doneAt = await runUntilDone(net, container);
  await act(async () => root.unmount());
  return summarize('effect-cha-con', net, doneAt);
}

// ---------- Biến thể 2: đưa yêu cầu dữ liệu lên cha, gửi song song ----------
async function hoistedParallel() {
  const net = createNetwork();
  function Widget({ data }) {
    return h('section', null, data);
  }
  function Dashboard() {
    const [all, setAll] = useState(null);
    useEffect(() => {
      let ignore = false;
      Promise.all(['config', ...WIDGETS].map((n) => net.request(n))).then((list) => {
        if (!ignore) setAll(Object.fromEntries(list.map((d) => [d.name, d.value])));
      });
      return () => { ignore = true; };
    }, []);
    if (!all) return h('p', null, 'Đang tải dashboard…');
    return h('main', null, WIDGETS.map((w) => h(Widget, { key: w, data: all[w] })));
  }
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(h(Dashboard)));
  const doneAt = await runUntilDone(net, container);
  await act(async () => root.unmount());
  return summarize('nang-len-cha-song-song', net, doneAt);
}

// ---------- Cache promise cho use() ----------
function createCache(net) {
  const cache = new Map();
  return function get(name) {
    if (!cache.has(name)) cache.set(name, net.request(name).then((d) => d.value));
    return cache.get(name);
  };
}

// ---------- Biến thể 3 (bẫy): use() + Suspense nhưng promise tạo lúc con render ----------
async function useFetchInChild() {
  const net = createNetwork();
  const get = createCache(net);
  function Widget({ name }) {
    const data = use(get(name)); // tạo promise lúc render: con chưa render thì chưa gửi
    return h('section', null, data);
  }
  function Dashboard() {
    use(get('config'));
    return h('main', null, WIDGETS.map((w) => h(Widget, { key: w, name: w })));
  }
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () =>
    root.render(h(Suspense, { fallback: h('p', null, 'Đang tải dashboard…') }, h(Dashboard))),
  );
  const doneAt = await runUntilDone(net, container);
  await act(async () => root.unmount());
  return summarize('use-tao-promise-trong-con', net, doneAt);
}

// ---------- Biến thể 4: preload trước khi render, con đọc bằng use() ----------
async function preloadThenUse() {
  const net = createNetwork();
  const get = createCache(net);
  function Widget({ name }) {
    return h('section', null, use(get(name)));
  }
  function Dashboard() {
    use(get('config'));
    return h('main', null, WIDGETS.map((w) => h(Widget, { key: w, name: w })));
  }
  // Như route loader hay event handler: bắt đầu mọi request trước khi render.
  ['config', ...WIDGETS].forEach((n) => get(n));
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () =>
    root.render(h(Suspense, { fallback: h('p', null, 'Đang tải dashboard…') }, h(Dashboard))),
  );
  const doneAt = await runUntilDone(net, container);
  await act(async () => root.unmount());
  return summarize('preload-roi-use', net, doneAt);
}

// ---------- Hai cách đặt Suspense boundary (dữ liệu đã preload) ----------
// Ghi lại thời điểm ảo mỗi widget xuất hiện trên DOM.
// Error Boundary tối thiểu (React chưa có cách viết Error Boundary bằng function component).
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    return this.state.error ? h('p', null, `Lỗi ${this.props.name}`) : this.props.children;
  }
}

// layout:
// - mot-boundary: một Suspense bọc cả ba widget, nằm dưới Dashboard đang đọc config.
// - moi-widget-mot-boundary: mỗi widget một Suspense, vẫn nằm dưới Dashboard đang đọc config.
// - tach-khoi-config: config chỉ được đọc trong Header có boundary riêng; boundary của widget
//   là anh em của Header, không nằm dưới component nào đang chờ config.
// - phu-thuoc-that: như tach-khoi-config, nhưng traffic thật sự cần config. Không có Server
//   Components: request độc lập vẫn bắt đầu lúc 0, chỉ request traffic được nối ngay sau config.
// - phu-thuoc-orders: như phu-thuoc-that, nhưng ô phụ thuộc là orders (widget chậm nhất).
// - loi-khong-error-boundary / loi-co-error-boundary: như tach-khoi-config, API orders trả lỗi.
async function boundaries(layout) {
  const failing = layout.startsWith('loi-');
  const net = createNetwork({ fail: failing ? ['orders'] : [] });
  const get = createCache(net);
  if (layout === 'phu-thuoc-that' || layout === 'phu-thuoc-orders') {
    const dependent = layout === 'phu-thuoc-that' ? 'traffic' : 'orders';
    // Nối chuỗi ngay khi config về, không chờ render: config.then(() => request phụ thuộc).
    const cache = new Map();
    const base = get;
    const chained = (name) => {
      if (name !== dependent) return base(name);
      if (!cache.has(name)) {
        cache.set(name, base('config').then(() => net.request(dependent)).then((d) => d.value));
      }
      return cache.get(name);
    };
    ['config', ...WIDGETS].forEach((n) => chained(n));
    return renderLayout(layout, net, chained, false);
  }
  ['config', ...WIDGETS].forEach((n) => get(n));
  return renderLayout(layout, net, get, layout === 'loi-co-error-boundary');
}

async function renderLayout(layout, net, get, withErrorBoundary) {
  function Widget({ name }) {
    return h('section', null, use(get(name)));
  }
  const fallback = (label) => h('p', null, `Đang tải ${label}…`);
  const widgetSlot = (w) => {
    const s = h(Suspense, { key: w, fallback: fallback(w) }, h(Widget, { name: w }));
    return withErrorBoundary ? h(ErrorBoundary, { key: w, name: w }, s) : s;
  };
  function Dashboard() {
    use(get('config'));
    if (layout === 'mot-boundary') {
      return h(Suspense, { fallback: fallback('widget') },
        WIDGETS.map((w) => h(Widget, { key: w, name: w })));
    }
    return h('main', null, WIDGETS.map(widgetSlot));
  }
  function Header() {
    use(get('config'));
    return h('header', null, 'config-ok');
  }
  function SplitDashboard() {
    return h('main', null,
      h(Suspense, { fallback: fallback('config') }, h(Header)),
      WIDGETS.map(widgetSlot));
  }
  const container = document.createElement('div');
  const errors = { caught: 0, uncaught: 0 };
  const root = createRoot(container, {
    onCaughtError: () => { errors.caught++; },
    onUncaughtError: () => { errors.uncaught++; },
  });
  const tree = ['mot-boundary', 'moi-widget-mot-boundary'].includes(layout)
    ? h(Suspense, { fallback: fallback('dashboard') }, h(Dashboard))
    : h(SplitDashboard);
  await act(async () => root.render(tree));
  const shownAt = {};
  const record = () => {
    for (const w of WIDGETS) {
      if (shownAt[w] === undefined && text(container).includes(`${w}-data`)) shownAt[w] = net.now;
    }
  };
  record();
  for (let i = 0; i < 20; i++) {
    const moved = await net.step();
    if (!moved) break;
    // Lưu ý: trình duyệt thật còn gom các lần hiện nội dung (tối đa một lần mỗi 300 ms).
    // Đồng hồ ảo ở đây không mô phỏng việc gom đó, xem README.
    record();
  }
  const finalText = text(container);
  const starts = Object.fromEntries(net.requests.map((r) => [r.name, r.start]));
  await act(async () => root.unmount());
  // Trong môi trường act, lỗi không ai bắt được act ném lại thay vì gọi onUncaughtError.
  errors.uncaught += net.actErrors.length;
  return { layout, shownAt, finalText, errors, starts };
}

// ---------- Chuyển dashboard A -> B khi promise preload được cache ----------
// keyBy 'ten': cache theo tên widget. keyBy 'id': cache theo id dashboard + tên widget.
// Preload (như loader chạy lại khi param của route đổi) rồi render; chuyển sang B lúc 300 ms ảo,
// khi traffic và orders của A còn đang chạy.
async function switchDashboard(keyBy) {
  const net = createNetwork();
  const cache = new Map();
  const get = (id, name) => {
    const key = keyBy === 'id' ? `${id}:${name}` : name;
    if (!cache.has(key)) cache.set(key, net.request(name, id).then((d) => d.value));
    return cache.get(key);
  };
  const preload = (id) => WIDGETS.forEach((w) => get(id, w));
  function Widget({ id, name }) {
    return h('section', null, use(get(id, name)));
  }
  function Dashboard({ id }) {
    return h('main', null, WIDGETS.map((w) =>
      h(Suspense, { key: w, fallback: h('p', null, `Đang tải ${w}…`) }, h(Widget, { id, name: w }))));
  }
  const container = document.createElement('div');
  const root = createRoot(container);
  preload('A');
  await act(async () => root.render(h(Dashboard, { id: 'A' })));
  await net.step(); // sales của A về lúc 300
  const switchAt = net.now;
  const requestsBefore = net.requests.length;
  preload('B');
  await act(async () => root.render(h(Dashboard, { id: 'B' })));
  let sawAAfterSwitch = false;
  for (let i = 0; i < 20; i++) {
    if (/-A/.test(visibleText(container))) sawAAfterSwitch = true;
    const moved = await net.step();
    if (!moved) break;
  }
  if (/-A/.test(visibleText(container))) sawAAfterSwitch = true;
  const finalText = visibleText(container);
  const newRequests = net.requests.length - requestsBefore;
  // Response của A về sau thời điểm chuyển (response muộn).
  const lateA = net.requests.filter((r, i) => i < requestsBefore && r.name !== 'config' && r.end > switchAt)
    .map((r) => `${r.name}@${r.end}`).join(', ');
  await act(async () => root.unmount());
  return { keyBy, switchAt, finalText, newRequests, sawAAfterSwitch, lateA };
}

// ---------- Chạy và tự kiểm ----------
const results = [
  await effectWaterfall(),
  await hoistedParallel(),
  await useFetchInChild(),
  await preloadThenUse(),
];
for (const r of results) {
  const starts = Object.entries(r.starts).map(([n, t]) => `${n}@${t}`).join(', ');
  console.log(`[${r.variant}] đủ 3 widget lúc ${r.doneAt} ms ảo; request bắt đầu: ${starts}; số request: ${r.count}`);
}
const one = await boundaries('mot-boundary');
const many = await boundaries('moi-widget-mot-boundary');
const split = await boundaries('tach-khoi-config');
const dep = await boundaries('phu-thuoc-that');
const depOrders = await boundaries('phu-thuoc-orders');
for (const b of [one, many, split, dep, depOrders]) {
  const shown = WIDGETS.map((w) => `${w}@${b.shownAt[w]}`).join(', ');
  const extra = b.layout.startsWith('phu-thuoc')
    ? `; request bắt đầu: ${Object.entries(b.starts).map(([n, t]) => `${n}@${t}`).join(', ')}`
    : '';
  console.log(`[${b.layout}] widget hiện lúc (ms ảo): ${shown}${extra}`);
}
const swName = await switchDashboard('ten');
const swId = await switchDashboard('id');
for (const s of [swName, swId]) {
  console.log(`[chuyen-dashboard-cache-theo-${s.keyBy}] chuyển A -> B lúc ${s.switchAt} ms ảo; ` +
    `response A về muộn lúc: ${s.lateA}; request mới sau khi chuyển: ${s.newRequests}; DOM cuối: "${s.finalText}"; còn thấy dữ liệu A sau khi chuyển: ${s.sawAAfterSwitch}`);
}
const errNo = await boundaries('loi-khong-error-boundary');
const errYes = await boundaries('loi-co-error-boundary');
for (const b of [errNo, errYes]) {
  console.log(`[${b.layout}] orders reject lúc 800 ms ảo; DOM cuối: "${b.finalText}"; ` +
    `lỗi được Error Boundary bắt: ${b.errors.caught}, lỗi không ai bắt: ${b.errors.uncaught}`);
}

let failed = false;
function expect(cond, msg) {
  if (!cond) {
    failed = true;
    console.log(`✗ ${msg}`);
  }
}
const [waterfall, hoisted, useChild, preload] = results;
const crit = LATENCY.config + Math.max(...WIDGETS.map((w) => LATENCY[w])); // 400 + 800
const par = Math.max(...Object.values(LATENCY)); // 800

expect(waterfall.doneAt === crit, `effect-cha-con phải xong lúc ${crit}, thấy ${waterfall.doneAt}`);
expect(WIDGETS.every((w) => waterfall.starts[w] === LATENCY.config),
  'effect-cha-con: request của widget phải bắt đầu đúng lúc config về (400)');
expect(hoisted.doneAt === par, `nang-len-cha-song-song phải xong lúc ${par}, thấy ${hoisted.doneAt}`);
expect(Object.values(hoisted.starts).every((t) => t === 0), 'nang-len-cha-song-song: mọi request phải bắt đầu lúc 0');
expect(useChild.doneAt >= crit, `use-tao-promise-trong-con vẫn phải là waterfall (>= ${crit}), thấy ${useChild.doneAt}`);
expect(WIDGETS.every((w) => useChild.starts[w] >= LATENCY.config),
  'use-tao-promise-trong-con: request của widget không được bắt đầu trước khi config về');
expect(preload.doneAt === par, `preload-roi-use phải xong lúc ${par}, thấy ${preload.doneAt}`);
expect(Object.values(preload.starts).every((t) => t === 0), 'preload-roi-use: mọi request phải bắt đầu lúc 0');
expect(results.every((r) => r.count === 4), 'mỗi biến thể phải gửi đúng 4 request');

// Một boundary: ba widget hiện cùng lúc, khi widget chậm nhất xong.
expect(WIDGETS.every((w) => one.shownAt[w] === LATENCY.orders),
  `mot-boundary: mọi widget phải hiện cùng lúc ${LATENCY.orders}, thấy ${JSON.stringify(one.shownAt)}`);
// Mỗi widget một boundary: widget hiện lần lượt, nhưng không sớm hơn config.
expect(many.shownAt.sales === LATENCY.config && many.shownAt.traffic === LATENCY.traffic
  && many.shownAt.orders === LATENCY.orders,
  `moi-widget-mot-boundary: phải hiện sales@400, traffic@500, orders@800, thấy ${JSON.stringify(many.shownAt)}`);

// Boundary tách khỏi nhánh chờ config: mỗi widget hiện đúng lúc dữ liệu của nó về.
expect(WIDGETS.every((w) => split.shownAt[w] === LATENCY[w]),
  `tach-khoi-config: phải hiện sales@300, traffic@500, orders@800, thấy ${JSON.stringify(split.shownAt)}`);
// Phụ thuộc thật không có RSC: chỉ request phụ thuộc chờ config; xong lúc max(độc lập chậm nhất, config + phụ thuộc).
const depDone = Math.max(LATENCY.sales, LATENCY.orders, LATENCY.config + LATENCY.traffic); // 900
expect(dep.starts.sales === 0 && dep.starts.orders === 0 && dep.starts.config === 0
  && dep.starts.traffic === LATENCY.config,
  `phu-thuoc-that: sales, orders, config phải bắt đầu lúc 0 và traffic lúc 400, thấy ${JSON.stringify(dep.starts)}`);
expect(dep.shownAt.sales === 300 && dep.shownAt.orders === 800 && dep.shownAt.traffic === depDone,
  `phu-thuoc-that: phải hiện sales@300, orders@800, traffic@${depDone}, thấy ${JSON.stringify(dep.shownAt)}`);
// Ô phụ thuộc là orders: ô độc lập vẫn hiện đúng lúc dữ liệu về, orders hiện lúc config + orders.
const depOrdersDone = LATENCY.config + LATENCY.orders; // 1200
expect(depOrders.starts.sales === 0 && depOrders.starts.traffic === 0 && depOrders.starts.config === 0
  && depOrders.starts.orders === LATENCY.config,
  `phu-thuoc-orders: sales, traffic, config phải bắt đầu lúc 0 và orders lúc 400, thấy ${JSON.stringify(depOrders.starts)}`);
expect(depOrders.shownAt.sales === 300 && depOrders.shownAt.traffic === 500 && depOrders.shownAt.orders === depOrdersDone,
  `phu-thuoc-orders: phải hiện sales@300, traffic@500, orders@${depOrdersDone}, thấy ${JSON.stringify(depOrders.shownAt)}`);
// Chuyển dashboard: cache theo tên đọc lại promise của A; cache theo id gửi request mới cho B và không hiện dữ liệu A.
expect(swName.newRequests === 0 && swName.finalText === 'sales-Atraffic-Aorders-A',
  `chuyen-dashboard-cache-theo-ten: phải 0 request mới và vẫn hiện dữ liệu A, thấy ${swName.newRequests} request, "${swName.finalText}"`);
expect(swId.lateA === 'traffic@500, orders@800', `chuyen-dashboard-cache-theo-id: response A phải về muộn lúc traffic@500, orders@800, thấy ${swId.lateA}`);
expect(swId.newRequests === 3 && swId.finalText === 'sales-Btraffic-Borders-B' && !swId.sawAAfterSwitch,
  `chuyen-dashboard-cache-theo-id: phải 3 request mới, chỉ hiện dữ liệu B, thấy ${swId.newRequests} request, "${swId.finalText}", thấy A: ${swId.sawAAfterSwitch}`);
// Lỗi: Suspense không bắt lỗi. Không có Error Boundary thì React gỡ cả cây; có thì chỉ ô lỗi thay bằng fallback lỗi.
expect(errNo.finalText === '' && errNo.errors.uncaught === 1,
  `loi-khong-error-boundary: cả cây phải bị gỡ (DOM rỗng, 1 lỗi không ai bắt), thấy "${errNo.finalText}" ${JSON.stringify(errNo.errors)}`);
expect(errYes.finalText.includes('sales-data') && errYes.finalText.includes('traffic-data')
  && errYes.finalText.includes('Lỗi orders') && errYes.errors.caught === 1 && errYes.errors.uncaught === 0,
  `loi-co-error-boundary: sales, traffic phải còn và orders hiện "Lỗi orders", thấy "${errYes.finalText}" ${JSON.stringify(errYes.errors)}`);

if (failed) process.exit(1);
console.log(
  '✓ Repro react-16 đạt kỳ vọng: fetch trong effect cha con tạo waterfall (config + widget chậm nhất); ' +
  'đưa lên cha hoặc preload thì chỉ còn request chậm nhất; use() với promise tạo trong con vẫn là waterfall; ' +
  'một boundary hiện cùng lúc, mỗi widget một boundary hiện lần lượt; boundary tách khỏi nhánh chờ config thì ' +
  'widget hiện đúng lúc dữ liệu về; phụ thuộc thật chỉ nối request phụ thuộc sau config; ' +
  'promise preload phải cache theo id dashboard, cache theo tên widget hiện dữ liệu dashboard cũ; ' +
  'widget lỗi gỡ cả cây nếu thiếu Error Boundary, có Error Boundary thì chỉ ô đó lỗi',
);
