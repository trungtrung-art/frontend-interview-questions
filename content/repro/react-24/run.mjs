// Repro react-24: bấm Gửi hai lần ở form thanh toán.
// Phần A: nút disabled bằng state tự quản lý, khóa sau một await (mã hóa thẻ) thì hai lần bấm tạo hai đơn;
//         khóa ngay đầu handler thì lần bấm thứ hai bị chặn.
// Phần B: useActionState xếp hàng các lần dispatch chứ không bỏ bớt: nút không bị khóa thì vẫn tạo hai đơn, lần lượt từng request.
// Phần C: useFormStatus trong component con của form khóa được nút; gọi useFormStatus ngay trong component render form thì pending luôn false.
// Phần D: reducerAction nhận state của lần trước, nên tự bỏ qua lần gửi thừa khi đơn đã tạo xong.
// Phần E: server có Idempotency-Key: client hết thời gian chờ và gửi lại cùng khóa thì server trả lại đơn cũ, không tạo đơn mới.
// Chạy trên React 19 + jsdom, dùng act của React. Mọi "request" là promise do repro tự resolve,
// nên kết quả không phụ thuộc thời gian máy và không cần mạng.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
// React tạo FormData từ phần tử form của jsdom, nên dùng FormData của jsdom thay cho FormData có sẵn của Node.
globalThis.FormData = dom.window.FormData;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { useFormStatus } = await import('react-dom');
const { act, useState, useActionState, createElement: h } = React;

const fails = [];
const expect = (cond, msg) => {
  if (!cond) fails.push(msg);
};

// Promise điều khiển bằng tay.
function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// Server giả lập: mỗi request tạo đơn là một promise chờ repro resolve.
function makeServer() {
  const s = {
    orders: [],
    pending: [],
    inFlight: 0,
    maxInFlight: 0,
    placeOrder(payload) {
      s.inFlight++;
      s.maxInFlight = Math.max(s.maxInFlight, s.inFlight);
      const d = deferred();
      s.pending.push(d);
      return d.promise.then(() => {
        s.inFlight--;
        const order = { id: `DH-${s.orders.length + 1}`, ...payload };
        s.orders.push(order);
        return order;
      });
    },
    // Cho mọi request đang chờ hoàn tất, lặp tới khi không còn request mới (hàng đợi của useActionState gửi tiếp).
    async drain() {
      for (let i = 0; i < 20 && s.pending.length > 0; i++) {
        const batch = s.pending.splice(0);
        await act(async () => {
          for (const d of batch) d.resolve();
        });
      }
    },
  };
  return s;
}

async function mount(el) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(el));
  return {
    container,
    button: () => container.querySelector('button'),
    form: () => container.querySelector('form'),
    unmount: () => act(async () => root.unmount()),
  };
}

// Mỗi lần bấm là một act riêng: React render xong và chạy hết microtask như giữa hai task của trình duyệt.
async function clickTwice(ui) {
  await act(async () => ui.button().click());
  const disabledAfterFirst = ui.button().disabled;
  await act(async () => ui.button().click());
  return disabledAfterFirst;
}

// ---------- Phần A: state tự quản lý ----------
async function partA(lockFirst) {
  const server = makeServer();
  const tokens = [];
  function tokenizeCard() {
    const d = deferred();
    tokens.push(d);
    return d.promise;
  }
  function Checkout() {
    const [submitting, setSubmitting] = useState(false);
    async function handleSubmit(e) {
      e.preventDefault();
      if (submitting) return;
      if (lockFirst) setSubmitting(true);
      const token = await tokenizeCard();
      if (!lockFirst) setSubmitting(true);
      try {
        await server.placeOrder({ token });
      } finally {
        setSubmitting(false);
      }
    }
    return h('form', { onSubmit: handleSubmit }, h('button', { type: 'submit', disabled: submitting }, 'Gửi'));
  }
  const ui = await mount(h(Checkout));
  const disabledAfterFirst = await clickTwice(ui);
  await act(async () => tokens.forEach((d, i) => d.resolve(`tok-${i + 1}`)));
  await server.drain();
  await ui.unmount();
  return { disabledAfterFirst, tokenCalls: tokens.length, orders: server.orders.length };
}

// ---------- Phần B, C, D: Actions ----------
// mode: 'khong-khoa' (nút không disabled), 'form-status-con' (SubmitButton con dùng useFormStatus),
//       'form-status-cung-cap' (useFormStatus gọi trong component render form), 'reducer-chan' (reducer tự bỏ lần thừa).
async function partActions(mode, trigger = 'click') {
  const server = makeServer();
  let reducerCalls = 0;

  async function submitOrder(prev, formData) {
    reducerCalls++;
    if (mode === 'reducer-chan' && prev.orderId) return prev; // đơn đã tạo xong ở lần trước: bỏ qua
    const order = await server.placeOrder({ item: formData.get('item') });
    return { orderId: order.id };
  }

  function SubmitButton() {
    const { pending } = useFormStatus();
    return h('button', { type: 'submit', disabled: pending }, pending ? 'Đang gửi…' : 'Gửi');
  }

  let statusSeenInSameComponent = [];
  function Checkout() {
    const [state, formAction, isPending] = useActionState(submitOrder, { orderId: null });
    const sameLevel = useFormStatus(); // chỉ dùng ở mode 'form-status-cung-cap'
    statusSeenInSameComponent.push(sameLevel.pending);
    let button;
    if (mode === 'form-status-con') button = h(SubmitButton);
    else if (mode === 'form-status-cung-cap')
      button = h('button', { type: 'submit', disabled: sameLevel.pending }, 'Gửi');
    else button = h('button', { type: 'submit' }, 'Gửi');
    return h(
      'form',
      { action: formAction },
      h('input', { type: 'hidden', name: 'item', value: 've-concert' }),
      button,
      h('output', null, `${isPending ? 'pending' : 'idle'}|${state.orderId ?? '-'}`),
    );
  }

  const ui = await mount(h(Checkout));
  let disabledAfterFirst;
  let inFlightAfterTwo;
  if (trigger === 'click') {
    disabledAfterFirst = await clickTwice(ui);
  } else {
    // requestSubmit(): như nhấn Enter hai lần hoặc code gọi submit, không đi qua nút.
    await act(async () => ui.form().requestSubmit());
    disabledAfterFirst = ui.button().disabled;
    await act(async () => ui.form().requestSubmit());
  }
  inFlightAfterTwo = server.inFlight;
  const outputWhilePending = ui.container.querySelector('output').textContent;
  await server.drain();
  const outputFinal = ui.container.querySelector('output').textContent;
  await ui.unmount();
  return {
    disabledAfterFirst,
    inFlightAfterTwo,
    reducerCalls,
    maxInFlight: server.maxInFlight,
    orders: server.orders.length,
    outputWhilePending,
    outputFinal,
    sameLevelEverPending: statusSeenInSameComponent.some(Boolean),
  };
}

// ---------- Phần E: Idempotency-Key ở server ----------
function makeIdempotentServer() {
  const s = { orders: [], byKey: new Map(), log: [] };
  // Trả về { status, order }. Request chưa xong mà đến lần gửi lại cùng khóa thì 409 (xung đột).
  s.handle = async (key, payload, gate) => {
    if (key && s.byKey.has(key)) {
      const rec = s.byKey.get(key);
      if (rec.state === 'processing') {
        s.log.push(`${key}:409`);
        return { status: 409 };
      }
      s.log.push(`${key}:replay`);
      return { status: 201, order: rec.order, replayed: true };
    }
    const rec = { state: 'processing', order: null };
    if (key) s.byKey.set(key, rec);
    await gate; // server đang ghi đơn
    const order = { id: `DH-${s.orders.length + 1}`, ...payload };
    s.orders.push(order);
    rec.state = 'done';
    rec.order = order;
    s.log.push(`${key ?? 'khong-khoa'}:201`);
    return { status: 201, order };
  };
  return s;
}

async function partE(useKey) {
  const server = makeIdempotentServer();
  const key = useKey ? 'k-7f3a' : null; // thực tế: crypto.randomUUID() tạo một lần cho mỗi lần thanh toán
  const gate1 = deferred();
  // Lần gửi 1: server nhận và đang xử lý, client hết thời gian chờ nên coi như lỗi mạng.
  const first = server.handle(key, { item: 've-concert' }, gate1.promise);
  // Gửi lại khi request đầu chưa xong.
  const concurrent = await server.handle(key, { item: 've-concert' }, Promise.resolve());
  gate1.resolve();
  await first;
  // Gửi lại lần nữa sau khi request đầu đã xong (người dùng bấm "Thử lại").
  const retry = await server.handle(key, { item: 've-concert' }, Promise.resolve());
  return { orders: server.orders.length, concurrent: concurrent.status, retry, log: server.log };
}

// ---------- Chạy và kiểm ----------
const aLate = await partA(false);
console.log(
  `[A khoa-sau-await] bấm 2 lần: nút disabled sau lần 1=${aLate.disabledAfterFirst}; gọi mã hóa thẻ ${aLate.tokenCalls} lần; server tạo ${aLate.orders} đơn`,
);
expect(aLate.disabledAfterFirst === false, 'A khoa-sau-await: nút phải chưa bị khóa khi đang chờ mã hóa thẻ');
expect(aLate.orders === 2, `A khoa-sau-await: phải tạo 2 đơn (thấy ${aLate.orders})`);

const aFirst = await partA(true);
console.log(
  `[A khoa-ngay] bấm 2 lần: nút disabled sau lần 1=${aFirst.disabledAfterFirst}; gọi mã hóa thẻ ${aFirst.tokenCalls} lần; server tạo ${aFirst.orders} đơn`,
);
expect(aFirst.disabledAfterFirst === true, 'A khoa-ngay: nút phải bị khóa ngay sau lần bấm đầu');
expect(aFirst.orders === 1, `A khoa-ngay: phải tạo 1 đơn (thấy ${aFirst.orders})`);

const b = await partActions('khong-khoa');
console.log(
  `[B use-action-state, nút không khóa] bấm 2 lần: reducer chạy ${b.reducerCalls} lần; request cùng lúc tối đa ${b.maxInFlight}; lúc đang chờ: ${b.outputWhilePending}; server tạo ${b.orders} đơn; cuối: ${b.outputFinal}`,
);
expect(b.reducerCalls === 2, `B: reducer phải chạy 2 lần (thấy ${b.reducerCalls})`);
expect(b.maxInFlight === 1, `B: hàng đợi phải chạy tuần tự, tối đa 1 request (thấy ${b.maxInFlight})`);
expect(b.inFlightAfterTwo === 1, `B: sau 2 lần bấm chỉ 1 request đang bay, lần 2 đang xếp hàng (thấy ${b.inFlightAfterTwo})`);
expect(b.orders === 2, `B: xếp hàng không bỏ bớt, phải tạo 2 đơn (thấy ${b.orders})`);
expect(b.outputWhilePending.startsWith('pending'), 'B: isPending phải là true khi đang gửi');

const c1 = await partActions('form-status-con');
console.log(
  `[C useFormStatus trong component con] bấm 2 lần: nút disabled sau lần 1=${c1.disabledAfterFirst}; reducer chạy ${c1.reducerCalls} lần; server tạo ${c1.orders} đơn`,
);
expect(c1.disabledAfterFirst === true, 'C con: nút phải bị khóa (pending) ngay sau lần bấm đầu');
expect(c1.orders === 1, `C con: phải tạo 1 đơn (thấy ${c1.orders})`);

const c2 = await partActions('form-status-cung-cap');
console.log(
  `[C useFormStatus cùng component với form] bấm 2 lần: pending từng là true=${c2.sameLevelEverPending}; nút disabled sau lần 1=${c2.disabledAfterFirst}; server tạo ${c2.orders} đơn`,
);
expect(c2.sameLevelEverPending === false, 'C cùng cấp: useFormStatus gọi trong component render form phải luôn pending=false');
expect(c2.orders === 2, `C cùng cấp: nút không bị khóa nên phải tạo 2 đơn (thấy ${c2.orders})`);

const d0 = await partActions('form-status-con', 'requestSubmit');
console.log(
  `[D requestSubmit 2 lần, không chặn trong reducer] nút disabled sau lần 1=${d0.disabledAfterFirst}; reducer chạy ${d0.reducerCalls} lần; server tạo ${d0.orders} đơn`,
);
expect(d0.orders === 2, `D không chặn: submit không qua nút nên khóa nút không đủ, phải tạo 2 đơn (thấy ${d0.orders})`);

const d1 = await partActions('reducer-chan', 'requestSubmit');
console.log(
  `[D requestSubmit 2 lần, reducer bỏ lần thừa] reducer chạy ${d1.reducerCalls} lần; server tạo ${d1.orders} đơn; cuối: ${d1.outputFinal}`,
);
expect(d1.reducerCalls === 2, `D chặn: reducer vẫn được gọi 2 lần (thấy ${d1.reducerCalls})`);
expect(d1.orders === 1, `D chặn: reducer nhận state lần trước nên chỉ tạo 1 đơn (thấy ${d1.orders})`);
expect(d1.outputFinal === 'idle|DH-1', `D chặn: state cuối phải là DH-1 (thấy ${d1.outputFinal})`);

const e0 = await partE(false);
console.log(`[E không Idempotency-Key] gửi 3 lần (1 gốc + 2 lần gửi lại): server tạo ${e0.orders} đơn; log ${e0.log.join(', ')}`);
expect(e0.orders === 3, `E không khóa: phải tạo 3 đơn (thấy ${e0.orders})`);

const e1 = await partE(true);
console.log(
  `[E có Idempotency-Key] gửi 3 lần cùng khóa: server tạo ${e1.orders} đơn; gửi lại khi đang xử lý → ${e1.concurrent}; gửi lại sau khi xong → ${e1.retry.status} ${e1.retry.order?.id} (replay=${e1.retry.replayed})`,
);
expect(e1.orders === 1, `E có khóa: phải tạo 1 đơn (thấy ${e1.orders})`);
expect(e1.concurrent === 409, `E có khóa: gửi lại khi request gốc chưa xong phải nhận 409 (thấy ${e1.concurrent})`);
expect(e1.retry.replayed === true && e1.retry.order?.id === 'DH-1', 'E có khóa: gửi lại sau khi xong phải nhận lại đơn DH-1');

if (fails.length > 0) {
  for (const f of fails) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-24 đạt kỳ vọng: khóa sau await thì tạo 2 đơn; useActionState xếp hàng chứ không bỏ bớt; useFormStatus chỉ khóa được nút khi gọi trong component con của form; reducer dựa vào state trước để bỏ lần thừa; Idempotency-Key làm server chỉ tạo 1 đơn.',
);
process.exit(0);
