// Repro react-09: race condition khi fetch trong useEffect theo productId.
// Dựng một "mạng giả" mà repro tự quyết thứ tự response về, rồi cho người dùng chuyển
// nhanh từ sản phẩm 1 sang sản phẩm 2 và để response của 2 về TRƯỚC response của 1.
// So sánh bốn cách viết effect. Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
// Không cần mạng, không phụ thuộc thời gian máy: mọi response do repro chủ động resolve.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useEffect, useState, createElement: h, StrictMode } = React;

// ---------- Mạng giả ----------
// Mỗi request được ghi lại; repro tự gọi respond(i) để response thứ i "về".
function createNetwork() {
  const requests = [];
  function fetchProduct(id, { signal } = {}) {
    return new Promise((resolve, reject) => {
      const req = { id, signal, settled: false, aborted: false };
      req.respond = () => {
        if (req.settled) return;
        req.settled = true;
        resolve({ id, name: `Sản phẩm ${id}` });
      };
      signal?.addEventListener('abort', () => {
        if (req.settled) return;
        req.settled = true;
        req.aborted = true;
        // fetch thật reject với AbortError khi signal bị abort.
        reject(signal.reason);
      });
      requests.push(req);
    });
  }
  return { requests, fetchProduct };
}

// ---------- Bốn cách viết effect ----------
function makePage(variant, fetchProduct, log) {
  return function ProductPage({ productId }) {
    const [product, setProduct] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
      if (variant === 'ngay-tho') {
        // Không cleanup: response nào về sau cùng thì thắng.
        fetchProduct(productId).then((p) => setProduct(p));
        return;
      }
      if (variant === 'so-trong-closure') {
        // Bẫy: so id của response với productId trong closure.
        // productId này là của lần render đã gửi request, nên luôn khớp.
        fetchProduct(productId).then((p) => {
          if (p.id === productId) setProduct(p);
        });
        return;
      }
      if (variant === 'co-ignore') {
        let ignore = false;
        fetchProduct(productId).then((p) => {
          if (!ignore) setProduct(p);
        });
        return () => {
          ignore = true;
        };
      }
      if (variant === 'abort') {
        const controller = new AbortController();
        fetchProduct(productId, { signal: controller.signal })
          .then((p) => setProduct(p))
          .catch((e) => {
            if (e.name === 'AbortError') {
              log.abortErrors++;
              return; // người dùng đã chuyển trang, không phải lỗi
            }
            setError(e);
          });
        return () => controller.abort();
      }
    }, [productId]);

    if (error) return h('p', null, `Lỗi: ${error.message}`);
    return h('p', null, product ? product.name : 'Đang tải…');
  };
}

async function scenario(variant, { strict = false } = {}) {
  const net = createNetwork();
  const log = { abortErrors: 0 };
  const Page = makePage(variant, net.fetchProduct, log);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const wrap = (el) => (strict ? h(StrictMode, null, el) : el);

  await act(async () => root.render(wrap(h(Page, { productId: 1 }))));
  const requestsOnMount = net.requests.length;
  // Người dùng bấm sang sản phẩm 2 trước khi sản phẩm 1 kịp về.
  await act(async () => root.render(wrap(h(Page, { productId: 2 }))));

  const last = (id) => net.requests.filter((r) => r.id === id).at(-1);
  // Response của sản phẩm 2 về trước, của sản phẩm 1 về sau.
  await act(async () => last(2).respond());
  await act(async () => last(1).respond());

  const text = container.textContent;
  const result = {
    variant,
    strict,
    text,
    requestsOnMount,
    totalRequests: net.requests.length,
    req1Aborted: last(1).aborted,
    abortErrors: log.abortErrors,
  };
  await act(async () => root.unmount());
  container.remove();
  return result;
}

// ---------- Bước phụ không nhận signal ----------
// fetch của sản phẩm 1 đã về TRƯỚC khi người dùng chuyển trang, nhưng sau fetch còn một bước
// bất đồng bộ (ví dụ biến đổi dữ liệu) không nhận signal. abort() lúc này không còn gì để reject.
function createSlowStep() {
  const steps = [];
  function transform(p) {
    return new Promise((resolve) => {
      steps.push({ id: p.id, done: () => resolve({ ...p }) });
    });
  }
  return { steps, transform };
}

async function scenarioSlowStep(checkAborted) {
  const net = createNetwork();
  const slow = createSlowStep();
  const log = { abortErrors: 0 };
  function ProductPage({ productId }) {
    const [product, setProduct] = useState(null);
    useEffect(() => {
      const controller = new AbortController();
      (async () => {
        try {
          const raw = await net.fetchProduct(productId, { signal: controller.signal });
          const data = await slow.transform(raw); // bước này KHÔNG nhận signal
          if (checkAborted && controller.signal.aborted) return;
          setProduct(data);
        } catch (e) {
          if (e.name === 'AbortError') log.abortErrors++;
        }
      })();
      return () => controller.abort();
    }, [productId]);
    return h('p', null, product ? product.name : 'Đang tải…');
  }
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(h(ProductPage, { productId: 1 })));
  // fetch của sản phẩm 1 về, bước biến đổi của nó đang chạy dở.
  await act(async () => net.requests[0].respond());
  // Người dùng chuyển sang sản phẩm 2: cleanup gọi abort() cho lần chạy của sản phẩm 1.
  await act(async () => root.render(h(ProductPage, { productId: 2 })));
  await act(async () => net.requests.find((r) => r.id === 2).respond());
  await act(async () => slow.steps.find((s) => s.id === 2).done());
  // Bước biến đổi của sản phẩm 1 xong sau cùng.
  await act(async () => slow.steps.find((s) => s.id === 1).done());
  const result = {
    variant: checkAborted ? 'abort + buoc-phu + kiem-aborted' : 'abort + buoc-phu',
    text: container.textContent,
    req1Aborted: net.requests[0].aborted,
    abortErrors: log.abortErrors,
  };
  await act(async () => root.unmount());
  container.remove();
  return result;
}

// ---------- use() + Suspense (React 19) ----------
// Promise được cache theo productId ở mức module như react.dev hướng dẫn; component đọc
// promise của lần render hiện tại bằng use(). Mạng giả không nhận signal ở đây.
async function scenarioUse() {
  const net = createNetwork();
  const cache = new Map();
  const getProduct = (id) => {
    if (!cache.has(id)) cache.set(id, net.fetchProduct(id));
    return cache.get(id);
  };
  function Detail({ productId }) {
    const p = React.use(getProduct(productId));
    return h('p', null, p.name);
  }
  const page = (productId) =>
    h(React.Suspense, { fallback: h('p', null, 'Đang tải…') }, h(Detail, { productId }));
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(page(1)));
  await act(async () => root.render(page(2)));
  const last = (id) => net.requests.filter((r) => r.id === id).at(-1);
  await act(async () => last(2).respond());
  await act(async () => last(1).respond());
  const result = {
    variant: 'use + Suspense',
    text: container.textContent,
    req1Aborted: last(1).aborted,
    req1Settled: last(1).settled,
    totalRequests: net.requests.length,
  };
  await act(async () => root.unmount());
  container.remove();
  return result;
}

const failures = [];
const expect = (cond, msg) => {
  if (!cond) failures.push(msg);
};

const naive = await scenario('ngay-tho');
const closure = await scenario('so-trong-closure');
const ignore = await scenario('co-ignore');
const abort = await scenario('abort');
const abortStrict = await scenario('abort', { strict: true });

for (const r of [naive, closure, ignore, abort, abortStrict]) {
  console.log(
    `[${r.variant}${r.strict ? ' + StrictMode' : ''}] hiển thị "${r.text}"; ` +
      `request khi mount: ${r.requestsOnMount}, tổng request: ${r.totalRequests}; ` +
      `request của sản phẩm 1 bị abort: ${r.req1Aborted}; AbortError đã nuốt: ${r.abortErrors}`,
  );
}

// Lỗi: đang xem sản phẩm 2 nhưng màn hình hiện sản phẩm 1.
expect(naive.text === 'Sản phẩm 1', `ngay-tho phải hiện dữ liệu cũ "Sản phẩm 1", thấy "${naive.text}"`);
expect(closure.text === 'Sản phẩm 1', `so-trong-closure phải vẫn hiện "Sản phẩm 1" (bẫy), thấy "${closure.text}"`);
// Cờ ignore: hiển thị đúng, nhưng request cũ vẫn chạy tới cùng (không bị hủy).
expect(ignore.text === 'Sản phẩm 2', `co-ignore phải hiện "Sản phẩm 2", thấy "${ignore.text}"`);
expect(ignore.req1Aborted === false, 'co-ignore không được hủy request của sản phẩm 1');
// AbortController: hiển thị đúng và request cũ bị hủy, AbortError không thành lỗi trên UI.
expect(abort.text === 'Sản phẩm 2', `abort phải hiện "Sản phẩm 2", thấy "${abort.text}"`);
expect(abort.req1Aborted === true, 'abort phải hủy request của sản phẩm 1');
expect(abort.abortErrors === 1, `abort phải nuốt đúng 1 AbortError, thấy ${abort.abortErrors}`);
expect(abort.totalRequests === 2, `không StrictMode thì phải có 2 request, thấy ${abort.totalRequests}`);
// StrictMode ở dev: mount thêm một vòng setup + cleanup nên gửi 2 request khi mount,
// request đầu bị abort ngay; kết quả hiển thị vẫn đúng.
expect(abortStrict.requestsOnMount === 2, `StrictMode phải gửi 2 request khi mount, thấy ${abortStrict.requestsOnMount}`);
expect(abortStrict.abortErrors === 2, `StrictMode phải nuốt 2 AbortError, thấy ${abortStrict.abortErrors}`);
expect(abortStrict.text === 'Sản phẩm 2', `abort + StrictMode phải hiện "Sản phẩm 2", thấy "${abortStrict.text}"`);

const slowNoCheck = await scenarioSlowStep(false);
const slowCheck = await scenarioSlowStep(true);
const viaUse = await scenarioUse();
for (const r of [slowNoCheck, slowCheck]) {
  console.log(
    `[${r.variant}] hiển thị "${r.text}"; request của sản phẩm 1 bị abort: ${r.req1Aborted}; AbortError đã nuốt: ${r.abortErrors}`,
  );
}
console.log(
  `[${viaUse.variant}] hiển thị "${viaUse.text}"; tổng request: ${viaUse.totalRequests}; ` +
    `request của sản phẩm 1 bị abort: ${viaUse.req1Aborted}, chạy tới khi có response: ${viaUse.req1Settled}`,
);
// fetch đã xong trước khi abort, nên abort() không reject được gì; bước phụ không nhận signal
// vẫn chạy xong và ghi đè state nếu không kiểm signal.aborted.
expect(slowNoCheck.text === 'Sản phẩm 1', `abort + buoc-phu phải hiện dữ liệu cũ "Sản phẩm 1", thấy "${slowNoCheck.text}"`);
expect(slowNoCheck.req1Aborted === false && slowNoCheck.abortErrors === 0, 'abort + buoc-phu: fetch 1 đã xong nên không có AbortError');
expect(slowCheck.text === 'Sản phẩm 2', `abort + buoc-phu + kiem-aborted phải hiện "Sản phẩm 2", thấy "${slowCheck.text}"`);
// use(): hiển thị theo promise của lần render hiện tại, nhưng request cũ không bị hủy.
expect(viaUse.text === 'Sản phẩm 2', `use + Suspense phải hiện "Sản phẩm 2", thấy "${viaUse.text}"`);
expect(viaUse.req1Aborted === false && viaUse.req1Settled === true, 'use + Suspense không hủy request của sản phẩm 1');
expect(viaUse.totalRequests === 2, `use + Suspense phải có 2 request, thấy ${viaUse.totalRequests}`);

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-09 đạt kỳ vọng: không cleanup thì response về sau ghi đè; cờ ignore sửa hiển thị nhưng không hủy request; AbortController sửa cả hai; bước phụ không nhận signal cần kiểm signal.aborted; use() hiện đúng nhưng không hủy request',
);
