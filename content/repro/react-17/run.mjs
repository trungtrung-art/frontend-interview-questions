// Repro react-17: promise cho use() được tạo ở đâu thì đúng.
// Render component thật bằng React 19 (react-dom/client) trên DOM của jsdom, dùng act.
// Mạng giả có đồng hồ ảo: mỗi request có độ trễ cố định (ms ảo), repro cho request xong sớm nhất
// "về" trước và đẩy đồng hồ tới thời điểm đó. Thời gian ảo nên kết quả tất định.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, createElement: h, Suspense, use, lazy, useState, startTransition } = React;

// Độ trễ giả định (ms ảo): chunk JS của trang chi tiết, API sản phẩm, API đánh giá.
const LATENCY = { code: 400, product: 300, reviews: 500 };


// ---------- Mạng giả có đồng hồ ảo ----------
function createNetwork(server) {
  const requests = [];
  let now = 0;
  function request(name, value) {
    return new Promise((resolve) => {
      requests.push({
        name,
        start: now,
        end: now + LATENCY[name],
        done: false,
        // Giá trị đọc tại thời điểm response "về", để mô phỏng dữ liệu đổi trên server.
        resolve: () => resolve(value !== undefined ? value : server ? server[name] : `${name}-data`),
      });
    });
  }
  async function step() {
    const pending = requests.filter((r) => !r.done).sort((a, b) => a.end - b.end);
    if (pending.length === 0) return false;
    const next = pending[0];
    now = next.end;
    next.done = true;
    await act(async () => next.resolve());
    return true;
  }
  return { requests, request, step, get now() { return now; } };
}

const text = (c) => c.textContent;

async function mount(element) {
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(element));
  return { container, root };
}

// Chạy mạng tới khi điều kiện đúng hoặc hết số bước; trả thời điểm ảo lúc đúng, hoặc Infinity.
async function runUntil(net, cond, maxSteps = 30) {
  for (let i = 0; i < maxSteps; i++) {
    if (cond()) return net.now;
    const moved = await net.step();
    if (!moved) break;
  }
  return cond() ? net.now : Infinity;
}

// ---------- 1. Bẫy: use(fetch(...)) tạo promise ngay trong render ----------
// mode 'memo': bọc bằng useMemo(..., []) ngay trong component suspend (cách sửa hiển nhiên mà sai).
async function promiseInRender(mode) {
  const net = createNetwork();
  function Product() {
    const p = mode === 'memo'
      ? React.useMemo(() => net.request('product'), []) // 🔴 component chưa mount nên memo bị bỏ
      : net.request('product'); // 🔴 promise mới ở mỗi lần render
    const data = use(p);
    return h('h1', null, data);
  }
  const { container, root } = await mount(
    h(Suspense, { fallback: h('p', null, 'fallback') }, h(Product)),
  );
  // Cho mạng chạy 10 bước: mỗi lần response về, React render lại từ đầu và tạo request mới.
  const doneAt = await runUntil(net, () => text(container).includes('product-data'), 10);
  const stillFallback = text(container) === 'fallback';
  await act(async () => root.unmount());
  return { variant: mode === 'memo' ? 'usememo-trong-component' : 'promise-trong-render', doneAt, requests: net.requests.length, stillFallback };
}

// ---------- Cache promise theo key, như thư viện cache tối giản ----------
function createCache(net) {
  const map = new Map();
  return {
    get(key) {
      if (!map.has(key)) map.set(key, net.request(key));
      return map.get(key);
    },
    invalidate(key) {
      map.delete(key);
    },
  };
}

// ---------- 2. Cache ở module: cùng key thì cùng promise ----------
async function cachedPromise() {
  const net = createNetwork();
  const cache = createCache(net);
  function Product() {
    return h('h1', null, use(cache.get('product')));
  }
  const { container, root } = await mount(
    h(Suspense, { fallback: h('p', null, 'fallback') }, h(Product)),
  );
  const doneAt = await runUntil(net, () => text(container).includes('product-data'));
  await act(async () => root.unmount());
  return { variant: 'cache-theo-key', doneAt, requests: net.requests.length };
}

// ---------- 3. Code-splitting: promise tạo trong component lười tải so với ở loader ----------
// Trang chi tiết là một chunk JS riêng (React.lazy). Biến thể "trong-component" chỉ tạo promise
// khi component đã tải xong code và render; biến thể "loader" tạo promise lúc điều hướng,
// song song với việc tải code, rồi truyền promise xuống qua props.
async function codeSplit(mode) {
  const net = createNetwork();
  const cache = createCache(net);
  function ProductPage({ productPromise }) {
    const p = productPromise ?? cache.get('product');
    return h('h1', null, use(p));
  }
  const LazyPage = lazy(() => net.request('code', { default: ProductPage }));
  let productPromise;
  if (mode === 'loader') {
    // Như loader của router: chạy lúc điều hướng, trước khi render component của route.
    productPromise = cache.get('product');
  }
  const { container, root } = await mount(
    h(Suspense, { fallback: h('p', null, 'fallback') }, h(LazyPage, { productPromise })),
  );
  const doneAt = await runUntil(net, () => text(container).includes('product-data'));
  const starts = Object.fromEntries(net.requests.map((r) => [r.name, r.start]));
  await act(async () => root.unmount());
  return { variant: mode === 'loader' ? 'loader-song-song-code' : 'tao-trong-component-lazy', doneAt, starts };
}

// ---------- 4. Hai use() trong một component, promise tạo lười ----------
async function twoUses(mode) {
  const net = createNetwork();
  const cache = createCache(net);
  if (mode === 'preload') {
    cache.get('product');
    cache.get('reviews');
  }
  function Page() {
    const product = use(cache.get('product'));
    const reviews = use(cache.get('reviews')); // chỉ chạy tới đây khi product đã có
    return h('main', null, `${product} | ${reviews}`);
  }
  const { container, root } = await mount(
    h(Suspense, { fallback: h('p', null, 'fallback') }, h(Page)),
  );
  const doneAt = await runUntil(net, () => text(container).includes('reviews-data'));
  const starts = Object.fromEntries(net.requests.map((r) => [r.name, r.start]));
  await act(async () => root.unmount());
  return { variant: mode === 'preload' ? 'hai-use-preload' : 'hai-use-tao-luoi', doneAt, starts };
}

// ---------- 5. Dữ liệu đổi trên server: ai làm mất hiệu lực promise cũ ----------
async function invalidation(useTransitionForRefresh) {
  const server = { product: 'giá 100' };
  const net = createNetwork(server);
  const cache = createCache(net);
  let setTick;
  let setPromise;
  function Product({ promise }) {
    return h('h1', null, use(promise));
  }
  function App() {
    const [, tick] = useState(0);
    const [promise, setP] = useState(() => cache.get('product'));
    setTick = tick;
    setPromise = setP;
    return h(Suspense, { fallback: h('p', null, 'fallback') }, h(Product, { promise }));
  }
  const { container, root } = await mount(h(App));
  await runUntil(net, () => text(container).includes('giá 100'));

  // Dữ liệu đổi trên server (ví dụ admin sửa giá). Render lại thường vẫn đọc promise cũ trong cache.
  server.product = 'giá 120';
  await act(async () => setTick((n) => n + 1));
  const afterRerender = text(container);
  // Đọc lại qua cache.get cũng vẫn là promise cũ đã resolve với giá cũ.
  const cachedAgain = await cache.get('product');

  // Làm mất hiệu lực: xóa entry, tạo promise mới, đưa vào state.
  cache.invalidate('product');
  const update = () => setPromise(cache.get('product'));
  await act(async () => {
    if (useTransitionForRefresh) startTransition(update);
    else update();
  });
  const whilePending = text(container);
  // Nội dung cũ còn trong DOM nhưng bị React ẩn (display: none) khi fallback hiện ra?
  const oldHidden = container.querySelector('h1')?.style.display === 'none';
  const doneAt = await runUntil(net, () => text(container).includes('giá 120'));
  await act(async () => root.unmount());
  return {
    variant: useTransitionForRefresh ? 'invalidate-trong-transition' : 'invalidate-khong-transition',
    afterRerender,
    cachedAgain,
    whilePending,
    oldHidden,
    final: doneAt !== Infinity ? 'giá 120' : '(chưa hiện)',
    requests: net.requests.length,
  };
}

// ---------- Chạy ----------
const inRender = await promiseInRender();
const inMemo = await promiseInRender('memo');
const cached = await cachedPromise();
const lazyInComp = await codeSplit('component');
const loader = await codeSplit('loader');
const twoLazy = await twoUses('lazy');
const twoPre = await twoUses('preload');
const invT = await invalidation(true);
const invNoT = await invalidation(false);

const fmtStarts = (s) => Object.entries(s).map(([n, t]) => `${n}@${t}`).join(', ');
for (const r of [inRender, inMemo]) {
  console.log(`[${r.variant}] sau 10 lần response về: số request ${r.requests}, vẫn chỉ thấy fallback: ${r.stillFallback}`);
}
console.log(`[${cached.variant}] hiện lúc ${cached.doneAt} ms ảo, số request ${cached.requests}`);
console.log(`[${lazyInComp.variant}] hiện lúc ${lazyInComp.doneAt} ms ảo; bắt đầu: ${fmtStarts(lazyInComp.starts)}`);
console.log(`[${loader.variant}] hiện lúc ${loader.doneAt} ms ảo; bắt đầu: ${fmtStarts(loader.starts)}`);
console.log(`[${twoLazy.variant}] đủ dữ liệu lúc ${twoLazy.doneAt} ms ảo; bắt đầu: ${fmtStarts(twoLazy.starts)}`);
console.log(`[${twoPre.variant}] đủ dữ liệu lúc ${twoPre.doneAt} ms ảo; bắt đầu: ${fmtStarts(twoPre.starts)}`);
for (const r of [invT, invNoT]) {
  console.log(`[${r.variant}] render lại sau khi server đổi giá: "${r.afterRerender}"; cache.get trả: "${r.cachedAgain}"; trong lúc chờ promise mới: "${r.whilePending}" (nội dung cũ bị ẩn: ${r.oldHidden}); cuối cùng: "${r.final}"; số request ${r.requests}`);
}

let failed = false;
function expect(cond, msg) {
  if (!cond) {
    failed = true;
    console.log(`✗ ${msg}`);
  }
}

for (const r of [inRender, inMemo]) {
  expect(r.doneAt === Infinity && r.stillFallback,
    `${r.variant}: nội dung không được hiện, phải kẹt ở fallback`);
  expect(r.requests >= 10,
    `${r.variant}: mỗi lần response về phải tạo request mới (>= 10), thấy ${r.requests}`);
}
expect(cached.doneAt === LATENCY.product && cached.requests === 1,
  `cache-theo-key: phải hiện lúc ${LATENCY.product} với 1 request, thấy ${cached.doneAt} và ${cached.requests}`);
expect(lazyInComp.starts.product === LATENCY.code && lazyInComp.doneAt === LATENCY.code + LATENCY.product,
  `tao-trong-component-lazy: request sản phẩm phải chờ code (${LATENCY.code}) và xong lúc ${LATENCY.code + LATENCY.product}, thấy ${JSON.stringify(lazyInComp)}`);
expect(loader.starts.product === 0 && loader.starts.code === 0
  && loader.doneAt === Math.max(LATENCY.code, LATENCY.product),
  `loader-song-song-code: code và dữ liệu phải bắt đầu lúc 0, xong lúc ${Math.max(LATENCY.code, LATENCY.product)}, thấy ${JSON.stringify(loader)}`);
expect(twoLazy.starts.reviews === LATENCY.product && twoLazy.doneAt === LATENCY.product + LATENCY.reviews,
  `hai-use-tao-luoi: reviews phải bắt đầu khi product về (${LATENCY.product}) và xong lúc ${LATENCY.product + LATENCY.reviews}, thấy ${JSON.stringify(twoLazy)}`);
expect(twoPre.starts.reviews === 0 && twoPre.doneAt === Math.max(LATENCY.product, LATENCY.reviews),
  `hai-use-preload: phải song song và xong lúc ${Math.max(LATENCY.product, LATENCY.reviews)}, thấy ${JSON.stringify(twoPre)}`);
for (const r of [invT, invNoT]) {
  expect(r.afterRerender === 'giá 100' && r.cachedAgain === 'giá 100',
    `${r.variant}: không invalidate thì render lại vẫn phải thấy giá cũ, thấy "${r.afterRerender}"`);
  expect(r.final === 'giá 120' && r.requests === 2,
    `${r.variant}: invalidate rồi phải thấy giá mới với đúng 2 request, thấy "${r.final}", ${r.requests}`);
}
expect(invT.whilePending === 'giá 100' && !invT.oldHidden,
  `invalidate-trong-transition: trong lúc chờ phải giữ nội dung cũ, thấy "${invT.whilePending}"`);
expect(invNoT.whilePending.includes('fallback') && invNoT.oldHidden,
  `invalidate-khong-transition: trong lúc chờ phải hiện fallback và ẩn nội dung cũ, thấy "${invNoT.whilePending}"`);

if (failed) process.exit(1);
console.log(
  '✓ Repro react-17 đạt kỳ vọng: promise tạo trong render (kể cả bọc useMemo) kẹt ở fallback và gửi request liên tục; ' +
  'cache theo key chỉ gửi 1 request; loader chạy song song với tải code; hai use() tạo lười thì nối đuôi; ' +
  'cache không tự biết dữ liệu đổi, phải invalidate, và invalidate trong transition thì giữ nội dung cũ',
);
