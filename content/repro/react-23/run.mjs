// Repro react-23: fetch trong effect rồi chép vào store toàn cục, so với một lớp cache server state tối giản.
// Render component thật bằng React 19 trên DOM của jsdom, server giả trong bộ nhớ đếm số request.
// Màn hình gồm: ProductList (danh sách), ProductDetail (chi tiết sản phẩm 1) và ProductMini
// (một widget khác cũng hiển thị sản phẩm 1). Hai biến thể:
//   effect-store : mỗi component fetch trong useEffect rồi chép vào store toàn cục theo lát riêng
//                  (store.list, store.detail). Sửa tên thì chỉ cập nhật lát detail.
//   query-cache  : cache tự viết theo key, có khử trùng request đang bay, staleTime, hiện dữ liệu
//                  cũ trong lúc làm mới nền (stale-while-revalidate), và invalidate theo tiền tố key.
// Kịch bản: mở trang -> sửa tên sản phẩm 1 -> rời trang -> quay lại (trong staleTime)
//           -> người khác sửa ở server -> quay lại sau khi hết staleTime.
// Đồng hồ là biến do repro điều khiển, không đọc giờ máy. Server giả trả lời bằng microtask.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1. Không cần mạng, tất định.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useEffect, useState, useSyncExternalStore, createElement: h } = React;

// ---------- Server giả ----------
function makeServer() {
  const db = new Map([
    [1, { id: 1, name: 'Áo khoác' }],
    [2, { id: 2, name: 'Giày chạy' }],
  ]);
  const calls = { list: 0, item: 0, update: 0 };
  const reply = (v) => Promise.resolve().then(() => structuredClone(v));
  return {
    calls,
    getList() {
      calls.list++;
      return reply([...db.values()]);
    },
    getItem(id) {
      calls.item++;
      return reply(db.get(id));
    },
    updateItem(id, patch) {
      calls.update++;
      db.set(id, { ...db.get(id), ...patch });
      return reply(db.get(id));
    },
    // Thay đổi từ người dùng khác, không đi qua giao diện đang xem.
    editFromElsewhere(id, patch) {
      db.set(id, { ...db.get(id), ...patch });
    },
  };
}

// ---------- Biến thể 1: fetch trong effect, chép vào store toàn cục ----------
function buildEffectStore(server) {
  let state = { list: [], detail: null };
  const listeners = new Set();
  const store = {
    get: () => state,
    set(patch) {
      state = { ...state, ...patch };
      listeners.forEach((l) => l());
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
  const useStore = (pick) => useSyncExternalStore(store.subscribe, () => pick(store.get()));

  function ProductList({ log }) {
    const [loading, setLoading] = useState(true);
    const list = useStore((s) => s.list);
    useEffect(() => {
      server.getList().then((data) => {
        store.set({ list: data });
        setLoading(false);
      });
    }, []);
    const text = loading ? 'Đang tải' : list.map((p) => p.name).join(', ');
    log.push(text);
    return h('ul', null, text);
  }

  function useItem(id) {
    const [loading, setLoading] = useState(true);
    const detail = useStore((s) => s.detail);
    useEffect(() => {
      server.getItem(id).then((data) => {
        store.set({ detail: data });
        setLoading(false);
      });
    }, [id]);
    return loading ? null : detail;
  }

  function ProductDetail() {
    const item = useItem(1);
    return h('h1', { id: 'detail' }, item ? item.name : 'Đang tải');
  }
  function ProductMini() {
    const item = useItem(1);
    return h('span', { id: 'mini' }, item ? item.name : 'Đang tải');
  }

  async function rename(id, name) {
    const updated = await server.updateItem(id, { name });
    // Cách hay gặp: chỉ cập nhật lát dữ liệu của màn hình vừa sửa.
    store.set({ detail: updated });
  }

  return { ProductList, ProductDetail, ProductMini, rename };
}

// ---------- Biến thể 2: lớp cache server state tối giản ----------
function createQueryCache(clock, staleTime) {
  const entries = new Map();
  function ensure(key, fn) {
    const k = JSON.stringify(key);
    let e = entries.get(k);
    if (!e) {
      e = { key, fn, data: undefined, updatedAt: -Infinity, invalid: false, promise: null, version: 0, listeners: new Set() };
      entries.set(k, e);
    }
    e.fn = fn;
    return e;
  }
  function notify(e) {
    e.version++;
    e.listeners.forEach((l) => l());
  }
  function fetchEntry(e) {
    if (e.promise) return e.promise; // khử trùng: request cùng key đang bay thì dùng lại
    e.promise = e.fn().then((data) => {
      e.data = data;
      e.updatedAt = clock.now;
      e.invalid = false;
      e.promise = null;
      notify(e);
    });
    return e.promise;
  }
  const isStale = (e) => e.data === undefined || e.invalid || clock.now - e.updatedAt >= staleTime;
  function subscribe(e, l) {
    e.listeners.add(l);
    return () => e.listeners.delete(l);
  }
  // Invalidate theo tiền tố key: đánh dấu stale, query đang có người xem thì tải lại nền.
  function invalidate(prefix) {
    const jobs = [];
    for (const e of entries.values()) {
      if (prefix.every((part, i) => e.key[i] === part)) {
        e.invalid = true;
        if (e.listeners.size > 0) jobs.push(fetchEntry(e));
      }
    }
    return Promise.all(jobs);
  }
  return { ensure, fetchEntry, isStale, subscribe, invalidate };
}

function buildQueryCache(server, clock, staleTime) {
  const cache = createQueryCache(clock, staleTime);
  function useQuery(key, fn) {
    const e = cache.ensure(key, fn);
    useSyncExternalStore(
      (l) => cache.subscribe(e, l),
      () => e.version,
    );
    useEffect(() => {
      if (cache.isStale(e)) cache.fetchEntry(e);
    }, [e]);
    return e.data;
  }

  function ProductList({ log }) {
    const list = useQuery(['products', 'list'], () => server.getList());
    const text = list ? list.map((p) => p.name).join(', ') : 'Đang tải';
    log.push(text);
    return h('ul', null, text);
  }
  function ProductDetail() {
    const item = useQuery(['products', 'detail', 1], () => server.getItem(1));
    return h('h1', { id: 'detail' }, item ? item.name : 'Đang tải');
  }
  function ProductMini() {
    const item = useQuery(['products', 'detail', 1], () => server.getItem(1));
    return h('span', { id: 'mini' }, item ? item.name : 'Đang tải');
  }

  async function rename(id, name) {
    await server.updateItem(id, { name });
    // Sau mutation: invalidate mọi query có tiền tố ['products'] (cả danh sách lẫn chi tiết).
    await cache.invalidate(['products']);
  }

  return { ProductList, ProductDetail, ProductMini, rename };
}

// ---------- Chạy kịch bản ----------
async function runScenario(variant) {
  const server = makeServer();
  const clock = { now: 0 };
  const STALE_TIME = 30_000; // đơn vị ảo, chỉ so với clock.now
  const v = variant === 'effect-store' ? buildEffectStore(server) : buildQueryCache(server, clock, STALE_TIME);
  const log = [];
  let setPage;
  function App() {
    const [page, _setPage] = useState('products');
    setPage = _setPage;
    if (page !== 'products') return h('p', null, 'Trang khác');
    return h('div', null, h(v.ProductList, { log }), h(v.ProductDetail), h(v.ProductMini));
  }

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const listText = () => container.querySelector('ul')?.textContent;
  const text = (id) => container.querySelector(`#${id}`)?.textContent;
  const r = {};

  // 1. Mở trang.
  await act(async () => root.render(h(App)));
  r.mount = { list: server.calls.list, item: server.calls.item };

  // 2. Sửa tên sản phẩm 1.
  await act(async () => v.rename(1, 'Áo khoác mới'));
  r.afterEdit = { list: listText(), detail: text('detail'), mini: text('mini'), calls: { ...server.calls } };

  // 3. Rời trang rồi quay lại sau 10 000 đơn vị ảo (vẫn trong staleTime).
  await act(async () => setPage('other'));
  clock.now += 10_000;
  let mark = log.length;
  const before3 = { ...server.calls };
  await act(async () => setPage('products'));
  r.back1 = {
    firstRender: log[mark],
    newList: server.calls.list - before3.list,
    newItem: server.calls.item - before3.item,
  };

  // 4. Người khác đổi tên sản phẩm 2 ở server, rời trang, quay lại sau khi hết staleTime.
  server.editFromElsewhere(2, { name: 'Giày chạy bản 2' });
  await act(async () => setPage('other'));
  clock.now += 60_000;
  mark = log.length;
  const before4 = { ...server.calls };
  await act(async () => setPage('products'));
  r.back2 = {
    firstRender: log[mark],
    finalList: listText(),
    newList: server.calls.list - before4.list,
    newItem: server.calls.item - before4.item,
  };

  await act(async () => root.unmount());
  container.remove();
  return r;
}

const failures = [];
const check = (cond, msg) => {
  if (!cond) failures.push(msg);
};

// Mở trang trong <StrictMode> (bản React development, như lúc chạy dev): StrictMode chạy lại effect thêm một lần.
async function runStrictMount(variant) {
  const server = makeServer();
  const clock = { now: 0 };
  const v = variant === 'effect-store' ? buildEffectStore(server) : buildQueryCache(server, clock, 30_000);
  const log = [];
  function App() {
    return h('div', null, h(v.ProductList, { log }), h(v.ProductDetail), h(v.ProductMini));
  }
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(h(React.StrictMode, null, h(App))));
  const r = { list: server.calls.list, item: server.calls.item };
  await act(async () => root.unmount());
  container.remove();
  return r;
}

const A = await runScenario('effect-store');
const B = await runScenario('query-cache');
const SA = await runStrictMount('effect-store');
const SB = await runStrictMount('query-cache');

for (const [name, r] of [
  ['effect-store', A],
  ['query-cache', B],
]) {
  console.log(`[${name}] mở trang      -> request danh sách ${r.mount.list}, request chi tiết ${r.mount.item}`);
  console.log(
    `[${name}] sau khi sửa   -> danh sách "${r.afterEdit.list}" | chi tiết "${r.afterEdit.detail}" | mini "${r.afterEdit.mini}" | tổng request danh sách ${r.afterEdit.calls.list}, chi tiết ${r.afterEdit.calls.item}`,
  );
  console.log(
    `[${name}] quay lại (còn trong staleTime) -> lần render đầu "${r.back1.firstRender}", request mới: danh sách ${r.back1.newList}, chi tiết ${r.back1.newItem}`,
  );
  console.log(
    `[${name}] quay lại (hết staleTime)       -> lần render đầu "${r.back2.firstRender}", sau cùng "${r.back2.finalList}", request mới: danh sách ${r.back2.newList}, chi tiết ${r.back2.newItem}`,
  );
}

console.log(`[effect-store] mở trang trong StrictMode -> request danh sách ${SA.list}, request chi tiết ${SA.item}`);
console.log(`[query-cache] mở trang trong StrictMode -> request danh sách ${SB.list}, request chi tiết ${SB.item}`);

// StrictMode (dev): effect chạy thêm một lần
check(
  SA.list === 2 && SA.item === 4,
  `effect-store trong StrictMode: effect chạy thêm một lần nên phải gửi gấp đôi (2 danh sách, 4 chi tiết), thấy ${SA.list} và ${SA.item}`,
);
check(
  SB.list === 1 && SB.item === 1,
  `query-cache trong StrictMode: khử trùng request đang bay nên vẫn chỉ 1 danh sách, 1 chi tiết, thấy ${SB.list} và ${SB.item}`,
);

// effect-store
check(A.mount.list === 1, `effect-store: mở trang phải gửi 1 request danh sách, thấy ${A.mount.list}`);
check(A.mount.item === 2, `effect-store: hai component cùng đọc sản phẩm 1 phải gửi 2 request (không khử trùng), thấy ${A.mount.item}`);
check(A.afterEdit.detail === 'Áo khoác mới', `effect-store: chi tiết phải hiện tên mới, thấy "${A.afterEdit.detail}"`);
check(
  A.afterEdit.list.startsWith('Áo khoác,'),
  `effect-store: danh sách phải còn tên cũ (hai màn hình lệch nhau), thấy "${A.afterEdit.list}"`,
);
check(A.back1.firstRender === 'Đang tải', `effect-store: quay lại phải hiện "Đang tải", thấy "${A.back1.firstRender}"`);
check(
  A.back1.newList === 1 && A.back1.newItem === 2,
  `effect-store: quay lại phải tải lại từ đầu (1 danh sách, 2 chi tiết), thấy ${A.back1.newList} và ${A.back1.newItem}`,
);

// query-cache
check(B.mount.list === 1, `query-cache: mở trang phải gửi 1 request danh sách, thấy ${B.mount.list}`);
check(B.mount.item === 1, `query-cache: hai component cùng key phải dùng chung 1 request, thấy ${B.mount.item}`);
check(
  B.afterEdit.list.startsWith('Áo khoác mới,') && B.afterEdit.detail === 'Áo khoác mới' && B.afterEdit.mini === 'Áo khoác mới',
  `query-cache: sau invalidate, mọi màn hình phải hiện tên mới, thấy "${B.afterEdit.list}" / "${B.afterEdit.detail}" / "${B.afterEdit.mini}"`,
);
check(
  B.afterEdit.calls.list === 2 && B.afterEdit.calls.item === 2,
  `query-cache: invalidate phải tải lại đúng 1 lần mỗi key đang được xem (tổng 2 và 2), thấy ${B.afterEdit.calls.list} và ${B.afterEdit.calls.item}`,
);
check(
  B.back1.firstRender !== 'Đang tải' && B.back1.newList === 0 && B.back1.newItem === 0,
  `query-cache: quay lại trong staleTime phải hiện ngay dữ liệu cache và không gửi request, thấy "${B.back1.firstRender}", ${B.back1.newList}, ${B.back1.newItem}`,
);
check(
  B.back2.firstRender === 'Áo khoác mới, Giày chạy',
  `query-cache: hết staleTime vẫn phải hiện ngay dữ liệu cũ trong cache, thấy "${B.back2.firstRender}"`,
);
check(
  B.back2.newList === 1 && B.back2.newItem === 1 && B.back2.finalList === 'Áo khoác mới, Giày chạy bản 2',
  `query-cache: hết staleTime phải làm mới nền mỗi key 1 request và hiện dữ liệu mới, thấy ${B.back2.newList}, ${B.back2.newItem}, "${B.back2.finalList}"`,
);

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-23 đạt kỳ vọng: fetch trong effect rồi chép vào store không khử trùng, quay lại phải tải lại từ đầu và hai màn hình lệch nhau sau khi sửa; cache theo key khử trùng request, hiện ngay dữ liệu cache khi quay lại, làm mới nền khi hết staleTime và invalidate theo tiền tố làm mọi màn hình khớp; trong StrictMode effect-store gửi gấp đôi còn query-cache vẫn 1 request mỗi key',
);
