// Repro react-14: hàm async trong startTransition.
// Phần A: set state sau await không phải Transition, nên bảng đã hiện bị thay bằng fallback của Suspense.
// Phần B: hai lần bấm lọc liên tiếp, phản hồi về ngược thứ tự, bảng hiện kết quả của lần bấm cũ.
// Phần C: ba lần bấm "+1" ghi số lượng lên server, chạy song song thì lệch thứ tự; useActionState xếp hàng.
// Chạy trên React 19 + jsdom, dùng act của React. Mọi "request" là promise do repro tự resolve theo thứ tự định sẵn,
// nên kết quả không phụ thuộc thời gian máy và không cần mạng.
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
  useRef,
  useState,
  useTransition,
  useActionState,
  startTransition,
  Suspense,
  Component,
  createElement: h,
} = React;

// React in lỗi do Error Boundary bắt ra console.error; repro tự đếm lỗi nên tắt bớt cho output gọn.
const origError = console.error;
console.error = (...args) => {
  const s = String(args[0] ?? '');
  if (s.includes('AbortError') || s.includes('The above error occurred') || s.includes('Đã hủy request')) return;
  origError(...args);
};

const fails = [];
const expect = (cond, msg) => {
  if (!cond) fails.push(msg);
};

// Promise điều khiển bằng tay. resolve() gắn status/value để use() đọc được ngay khi đã xong.
function deferred(label) {
  let resolve, reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  promise.catch(() => {});
  return {
    label,
    promise,
    done: false,
    resolve(v) {
      this.done = true;
      promise.status = 'fulfilled';
      promise.value = v;
      resolve(v);
    },
    reject(e) {
      this.done = true;
      reject(e);
    },
  };
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) return h('p', { id: 'loi' }, `Lỗi: ${this.state.error.name}`);
    return this.props.children;
  }
}

const text = (id) => document.getElementById(id)?.textContent ?? null;
// Khi Suspense hiện lại fallback, React giữ DOM cũ nhưng ẩn bằng display: none, nên phải xét cả chuyện đang ẩn.
const visibleText = (id) => {
  const el = document.getElementById(id);
  if (!el || el.style.display === 'none') return null;
  return el.textContent;
};

// ---------------- Phần A và B: bộ lọc đơn hàng ----------------

const ORDERS = {
  'tat-ca': [{ id: 'A1', customerId: 'c-cu' }],
  'dang-giao': [{ id: 'D1', customerId: 'c-giao' }],
  'da-huy': [{ id: 'H1', customerId: 'c-huy' }],
};

function makeFilterHarness(variant) {
  const log = { fetches: [], aborted: 0, ignored: 0 };
  const customers = new Map(); // customerId -> deferred
  const getCustomer = (id) => {
    if (!customers.has(id)) customers.set(id, deferred(`khach ${id}`));
    return customers.get(id);
  };
  getCustomer('c-cu').resolve('Khách cũ'); // bảng ban đầu đã hiện
  const api = {};

  function fetchOrders(filter, signal) {
    const d = deferred(`orders ${filter}`);
    log.fetches.push(d);
    if (signal) {
      signal.addEventListener('abort', () => {
        log.aborted++;
        d.reject(new DOMException('Đã hủy request', 'AbortError'));
      });
    }
    return d.promise.then(() => ORDERS[filter]);
  }

  function OrderRow({ order }) {
    const name = use(getCustomer(order.customerId).promise);
    return h('li', null, `${order.id}: ${name}`);
  }

  function OrderTable({ orders }) {
    return h('ul', { id: 'bang' }, orders.map((o) => h(OrderRow, { key: o.id, order: o })));
  }

  function OrdersPage() {
    const [isPending, startT] = useTransition();
    const [filter, setFilter] = useState('tat-ca');
    const [result, setResult] = useState({ filter: 'tat-ca', orders: ORDERS['tat-ca'] });
    const latestId = useRef(0);
    const abortRef = useRef(null);

    api.select = (f) => {
      setFilter(f); // cập nhật khẩn: nút lọc đổi ngay
      startT(async () => {
        if (variant === 'khong-boc' || variant === 'boc-lai') {
          const orders = await fetchOrders(f);
          if (variant === 'khong-boc') {
            setResult({ filter: f, orders }); // sau await: không còn là Transition
          } else {
            startT(() => setResult({ filter: f, orders })); // bọc lại sau await
          }
          return;
        }
        // 'bo-ket-qua-cu': hủy request cũ, chỉ nhận kết quả của lần bấm mới nhất
        const id = ++latestId.current;
        abortRef.current?.abort();
        const ctl = new AbortController();
        abortRef.current = ctl;
        let orders;
        try {
          orders = await fetchOrders(f, ctl.signal);
        } catch (e) {
          if (e.name === 'AbortError') return; // request bị hủy là chuyện bình thường
          throw e;
        }
        if (id !== latestId.current) {
          log.ignored++;
          return;
        }
        startT(() => setResult({ filter: f, orders }));
      });
    };

    return h(
      'div',
      null,
      h('p', { id: 'loc' }, filter),
      h('p', { id: 'cho' }, isPending ? 'pending' : 'idle'),
      h('p', { id: 'ket-qua' }, result.filter),
      h(Suspense, { fallback: h('p', { id: 'fallback' }, 'Đang tải bảng…') }, h(OrderTable, { orders: result.orders })),
    );
  }

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const snap = () => ({
    loc: text('loc'),
    cho: text('cho'),
    ketQua: text('ket-qua'),
    bang: visibleText('bang'),
    fallback: text('fallback') !== null,
    loi: text('loi'),
  });
  const mount = () => act(async () => root.render(h(ErrorBoundary, null, h(OrdersPage))));
  const unmount = async () => {
    await act(async () => root.unmount());
    container.remove();
  };
  return { api, log, getCustomer, snap, mount, unmount };
}

// Phần A: một lần bấm "Đang giao". Danh sách về trước, tên khách (đọc bằng use) về sau.
async function partA(variant) {
  const t = makeFilterHarness(variant);
  await t.mount();
  const truoc = t.snap();
  await act(async () => t.api.select('dang-giao'));
  await act(async () => t.log.fetches[0].resolve());
  const giua = t.snap(); // danh sách mới đã về, hàng mới đang suspend vì chờ tên khách
  await act(async () => t.getCustomer('c-giao').resolve('Khách đang giao'));
  const sau = t.snap();
  await t.unmount();
  return { truoc, giua, sau };
}

// Phần B: bấm "Đang giao" rồi "Đã hủy"; phản hồi của "Đã hủy" về trước, "Đang giao" về sau.
async function partB(variant) {
  const t = makeFilterHarness(variant);
  t.getCustomer('c-giao').resolve('Khách đang giao');
  t.getCustomer('c-huy').resolve('Khách đã hủy');
  await t.mount();
  await act(async () => t.api.select('dang-giao'));
  await act(async () => t.api.select('da-huy'));
  const [reqGiao, reqHuy] = t.log.fetches;
  await act(async () => reqHuy.resolve());
  const sauHuy = t.snap();
  await act(async () => {
    if (!reqGiao.done) reqGiao.resolve();
  });
  const cuoi = t.snap();
  const res = { sauHuy, cuoi, aborted: t.log.aborted, ignored: t.log.ignored };
  await t.unmount();
  return res;
}

// ---------------- Phần C: ghi số lượng lên server ----------------

function makeCartHarness(variant) {
  const log = { requests: [], maxInFlight: 0, server: 1 };
  const inFlight = () => log.requests.filter((r) => !r.d.done).length;
  // Server áp dụng giá trị theo thứ tự request được xử lý xong (thứ tự repro resolve).
  function saveQty(q) {
    const d = deferred(`save ${q}`);
    log.requests.push({ q, d });
    log.maxInFlight = Math.max(log.maxInFlight, inFlight());
    return d.promise.then(() => {
      log.server = q;
      return q;
    });
  }
  const api = {};

  function CartParallel() {
    const [, startT] = useTransition();
    const [qty, setQty] = useState(1);
    const clientQty = useRef(1);
    api.plus = () => {
      const next = ++clientQty.current;
      startT(async () => {
        const saved = await saveQty(next);
        startT(() => setQty(saved));
      });
    };
    return h('p', { id: 'so-luong' }, String(qty));
  }

  function CartQueued() {
    const [qty, dispatch] = useActionState(async (prev, delta) => {
      return await saveQty(prev + delta);
    }, 1);
    api.plus = () => startTransition(() => dispatch(1));
    return h('p', { id: 'so-luong' }, String(qty));
  }

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const mount = () => act(async () => root.render(h(variant === 'song-song' ? CartParallel : CartQueued)));
  const unmount = async () => {
    await act(async () => root.unmount());
    container.remove();
  };
  return { api, log, mount, unmount };
}

async function partC(variant) {
  const t = makeCartHarness(variant);
  await t.mount();
  for (let i = 0; i < 3; i++) await act(async () => t.api.plus());
  if (variant === 'song-song') {
    // Ba request cùng bay; server xử lý xong theo thứ tự 3, 4, rồi 2 (request đầu chậm nhất).
    const order = [1, 2, 0];
    for (const i of order) await act(async () => t.log.requests[i].d.resolve());
  } else {
    // Mỗi lúc chỉ có một request; resolve request đang chờ cho tới khi hết hàng đợi.
    for (let guard = 0; guard < 10; guard++) {
      const r = t.log.requests.find((x) => !x.d.done);
      if (!r) break;
      await act(async () => r.d.resolve());
    }
  }
  const res = {
    hienThi: text('so-luong'),
    server: t.log.server,
    gui: t.log.requests.map((r) => r.q),
    maxInFlight: t.log.maxInFlight,
  };
  await t.unmount();
  return res;
}

// ---------------- Chạy và kiểm ----------------

const fmt = (s) =>
  `lọc=${s.loc}, isPending=${s.cho}, kết quả của=${s.ketQua}, bảng=${s.bang ?? '(không có)'}, fallback=${s.fallback ? 'có' : 'không'}${s.loi ? `, ${s.loi}` : ''}`;

for (const v of ['khong-boc', 'boc-lai']) {
  const r = await partA(v);
  console.log(`[A ${v}] danh sách mới đã về, hàng mới đang chờ tên khách: ${fmt(r.giua)}`);
  console.log(`[A ${v}] tên khách đã về: ${fmt(r.sau)}`);
  expect(r.truoc.bang === 'A1: Khách cũ', `A ${v}: bảng ban đầu phải là "A1: Khách cũ", thấy ${r.truoc.bang}`);
  expect(r.sau.bang === 'D1: Khách đang giao' && r.sau.cho === 'idle', `A ${v}: cuối cùng phải hiện bảng Đang giao và hết pending, thấy ${fmt(r.sau)}`);
  if (v === 'khong-boc') {
    expect(r.giua.fallback && r.giua.bang === null, `A khong-boc: set state sau await (không bọc) phải làm bảng đã hiện bị thay bằng fallback, thấy ${fmt(r.giua)}`);
  } else {
    expect(!r.giua.fallback && r.giua.bang === 'A1: Khách cũ', `A boc-lai: bọc startTransition sau await phải giữ bảng cũ, không hiện fallback, thấy ${fmt(r.giua)}`);
    expect(r.giua.cho === 'pending', `A boc-lai: trong lúc chờ phải có isPending, thấy ${r.giua.cho}`);
  }
}

const b = {};
for (const v of ['boc-lai', 'bo-ket-qua-cu']) {
  const r = await partB(v);
  b[v] = r;
  console.log(`[B ${v}] sau khi phản hồi "da-huy" về: ${fmt(r.sauHuy)}`);
  console.log(`[B ${v}] cuối cùng: ${fmt(r.cuoi)}; request bị hủy: ${r.aborted}; kết quả bị bỏ qua: ${r.ignored}`);
}
expect(b['boc-lai'].cuoi.loc === 'da-huy' && b['boc-lai'].cuoi.ketQua === 'dang-giao', `B boc-lai: nút lọc phải là da-huy mà bảng lại là kết quả dang-giao (lệch thứ tự), thấy ${fmt(b['boc-lai'].cuoi)}`);
expect(b['boc-lai'].cuoi.bang === 'D1: Khách đang giao', `B boc-lai: bảng cuối phải là D1 (của lần bấm cũ), thấy ${b['boc-lai'].cuoi.bang}`);
expect(b['bo-ket-qua-cu'].cuoi.loc === 'da-huy' && b['bo-ket-qua-cu'].cuoi.ketQua === 'da-huy' && b['bo-ket-qua-cu'].cuoi.bang === 'H1: Khách đã hủy', `B bo-ket-qua-cu: bảng phải khớp nút lọc da-huy, thấy ${fmt(b['bo-ket-qua-cu'].cuoi)}`);
expect(b['bo-ket-qua-cu'].aborted === 1, `B bo-ket-qua-cu: phải hủy đúng 1 request cũ, thấy ${b['bo-ket-qua-cu'].aborted}`);
expect(b['bo-ket-qua-cu'].cuoi.loi === null && b['bo-ket-qua-cu'].cuoi.cho === 'idle', `B bo-ket-qua-cu: không được có lỗi và phải hết pending, thấy ${fmt(b['bo-ket-qua-cu'].cuoi)}`);
expect(b['boc-lai'].sauHuy.ketQua === 'tat-ca' && b['boc-lai'].sauHuy.cho === 'pending', `B boc-lai: khi request cũ còn bay, kết quả da-huy chưa được commit (các Transition đang chạy bị gộp), thấy ${fmt(b['boc-lai'].sauHuy)}`);
expect(b['bo-ket-qua-cu'].sauHuy.ketQua === 'da-huy', `B bo-ket-qua-cu: hủy request cũ thì kết quả da-huy phải hiện ngay khi về, thấy ${fmt(b['bo-ket-qua-cu'].sauHuy)}`);

const c = {};
for (const v of ['song-song', 'use-action-state']) {
  const r = await partC(v);
  c[v] = r;
  console.log(`[C ${v}] 3 lần bấm +1 từ 1: giá trị gửi lên ${JSON.stringify(r.gui)}; tối đa ${r.maxInFlight} request cùng lúc; màn hình hiện ${r.hienThi}; server lưu ${r.server}`);
}
expect(c['song-song'].maxInFlight === 3, `C song-song: phải có 3 request cùng bay, thấy ${c['song-song'].maxInFlight}`);
expect(c['song-song'].hienThi === '2' && c['song-song'].server === 2, `C song-song: phản hồi lệch thứ tự phải để màn hình và server ở 2 thay vì 4, thấy màn hình ${c['song-song'].hienThi}, server ${c['song-song'].server}`);
expect(c['use-action-state'].maxInFlight === 1, `C use-action-state: mỗi lúc chỉ được 1 request, thấy ${c['use-action-state'].maxInFlight}`);
expect(JSON.stringify(c['use-action-state'].gui) === '[2,3,4]', `C use-action-state: phải gửi lần lượt [2,3,4], thấy ${JSON.stringify(c['use-action-state'].gui)}`);
expect(c['use-action-state'].hienThi === '4' && c['use-action-state'].server === 4, `C use-action-state: màn hình và server phải là 4, thấy ${c['use-action-state'].hienThi}, ${c['use-action-state'].server}`);

if (fails.length) {
  for (const f of fails) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-14 đạt kỳ vọng: set state sau await không bọc làm bảng bị thay bằng fallback; bọc lại thì giữ bảng cũ nhưng vẫn lệch thứ tự; hủy request cũ và bỏ kết quả cũ thì bảng khớp nút lọc; useActionState xếp hàng nên màn hình và server đều là 4.',
);
process.exit(0);
