// Repro react-11: chuỗi useEffect tính state dẫn xuất (tạm tính → giảm giá → tổng → nút thanh toán)
// làm màn hình commit với giá trị cũ, render thừa, và gửi một số tiền "lai" sai cho widget thanh toán.
// So 5 cách viết trên React 19 + jsdom, dùng act của React.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
// Không cần mạng, không phụ thuộc thời gian máy.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useEffect, useLayoutEffect, useMemo, useState, createElement: h, Profiler } = React;

// Luật giá của đề bài.
const PRICE = 200_000; // đơn giá một sản phẩm (đồng)
const DISCOUNT_FROM = 500_000; // tạm tính từ mức này được giảm 10%
const MIN_ORDER = 300_000; // tổng dưới mức này thì không cho thanh toán

const subtotalOf = (items) => items.reduce((s, it) => s + it.price * it.qty, 0);
const discountOf = (subtotal) => (subtotal >= DISCOUNT_FROM ? subtotal / 10 : 0);
const truth = (items) => {
  const subtotal = subtotalOf(items);
  const discount = discountOf(subtotal);
  const total = subtotal - discount;
  return { subtotal, discount, total, canCheckout: total >= MIN_ORDER };
};

const VARIANTS = [
  'chuoi-effect', // 4 useEffect nối nhau, mỗi effect set state để kích hoạt effect sau
  'gop-mot-effect', // gom cả chuỗi vào một useEffect set 4 state
  'chuoi-layout-effect', // chuỗi như trên nhưng đổi sang useLayoutEffect để "hết nháy"
  'tinh-trong-render', // tính thẳng trong lúc render, không state dẫn xuất
  'use-memo', // như trên nhưng bọc phép tính trong useMemo
];

function makeHarness(variant) {
  const log = {
    commits: [], // mỗi commit của CartSummary: { qtyHienThi, total, canCheckout, domTotal, dung }
    widget: [], // mọi số tiền gửi sang widget thanh toán (hệ thống bên ngoài)
    toasts: [], // mọi lần hiện thông báo "được giảm 10%"
    listRenders: 0, // số lần gọi hàm ItemList (cây con nặng, không memo)
    profiler: [], // phase của Profiler bao quanh Cart, mỗi phần tử là một commit
  };
  const api = {};
  const Effect = variant === 'chuoi-layout-effect' ? useLayoutEffect : useEffect;

  function ItemList({ items }) {
    log.listRenders++;
    return h('ul', null, items.map((it) => h('li', { key: it.id }, `${it.id} x ${it.qty}`)));
  }

  // Widget thanh toán bên ngoài React (ví dụ iframe cổng thanh toán): đồng bộ số tiền là việc đúng của effect.
  function PaymentWidget({ amount }) {
    useEffect(() => {
      log.widget.push(amount);
    }, [amount]);
    return null;
  }

  function CartSummary({ items, total, canCheckout }) {
    useLayoutEffect(() => {
      const t = truth(items);
      log.commits.push({
        qtyHienThi: items[0].qty,
        total,
        canCheckout,
        domTotal: document.getElementById('total').textContent,
        dung: total === t.total && canCheckout === t.canCheckout,
      });
    });
    return h(
      'div',
      null,
      h('output', { id: 'total' }, String(total)),
      h('button', { id: 'pay', disabled: !canCheckout }, 'Thanh toán'),
    );
  }

  function notify(msg) {
    log.toasts.push(msg);
  }

  function Cart() {
    const [items, setItems] = useState([{ id: 'ao', price: PRICE, qty: 1 }]);
    let subtotal, discount, total, canCheckout;

    if (variant === 'chuoi-effect' || variant === 'chuoi-layout-effect') {
      const [s, setS] = useState(subtotalOf(items));
      const [d, setD] = useState(discountOf(subtotalOf(items)));
      const [t, setT] = useState(truth(items).total);
      const [c, setC] = useState(truth(items).canCheckout);
      Effect(() => setS(subtotalOf(items)), [items]);
      Effect(() => setD(discountOf(s)), [s]);
      Effect(() => setT(s - d), [s, d]);
      Effect(() => setC(t >= MIN_ORDER), [t]);
      // Thông báo đặt trong effect theo discount: chạy cả khi giỏ được khôi phục, không chỉ khi người dùng bấm.
      Effect(() => {
        if (d > 0) notify('Đơn đủ điều kiện giảm 10%');
      }, [d]);
      [subtotal, discount, total, canCheckout] = [s, d, t, c];
    } else if (variant === 'gop-mot-effect') {
      const [derived, setDerived] = useState(() => truth(items));
      useEffect(() => {
        setDerived(truth(items));
      }, [items]);
      useEffect(() => {
        if (derived.discount > 0) notify('Đơn đủ điều kiện giảm 10%');
      }, [derived.discount]);
      ({ subtotal, discount, total, canCheckout } = derived);
    } else {
      const t = variant === 'use-memo' ? useMemo(() => truth(items), [items]) : truth(items);
      ({ subtotal, discount, total, canCheckout } = t);
    }

    const handlers = variant === 'tinh-trong-render' || variant === 'use-memo';
    // Thao tác của người dùng: đổi số lượng. Ở cách đúng, thông báo nằm trong event handler.
    api.setQty = (qty) => {
      const next = items.map((it) => ({ ...it, qty }));
      if (handlers && discountOf(subtotalOf(items)) === 0 && discountOf(subtotalOf(next)) > 0) {
        notify('Đơn đủ điều kiện giảm 10%');
      }
      setItems(next);
    };
    // Không phải thao tác người dùng: khôi phục giỏ đã lưu (ví dụ từ localStorage khi mở lại tab).
    api.restore = (saved) => setItems(saved);

    void subtotal;
    void discount;
    return h(
      Profiler,
      { id: 'cart', onRender: (_id, phase) => log.profiler.push(phase) },
      h(ItemList, { items }),
      h(CartSummary, { items, total, canCheckout }),
      h(PaymentWidget, { amount: total }),
    );
  }
  return { Cart, log, api };
}

async function run(variant) {
  const { Cart, log, api } = makeHarness(variant);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(h(Cart)));

  // Bước 1: người dùng đổi số lượng 1 → 3 (tạm tính 200 000 → 600 000, vượt ngưỡng giảm giá).
  const snap = () => ({
    commits: log.commits.length,
    widget: log.widget.length,
    toasts: log.toasts.length,
    list: log.listRenders,
    prof: log.profiler.length,
  });
  const s0 = snap();
  await act(async () => api.setQty(3));
  const s1 = snap();
  const doiSoLuong = {
    commits: log.commits.slice(s0.commits),
    widget: log.widget.slice(s0.widget),
    toasts: log.toasts.length - s0.toasts,
    listRenders: log.listRenders - s0.list,
    profiler: log.profiler.slice(s0.prof),
  };

  // Bước 2: khôi phục giỏ đã lưu về 1 sản phẩm, rồi lại khôi phục giỏ 3 sản phẩm (không phải thao tác người dùng).
  await act(async () => api.restore([{ id: 'ao', price: PRICE, qty: 1 }]));
  const s2 = snap();
  await act(async () => api.restore([{ id: 'ao', price: PRICE, qty: 3 }]));
  const khoiPhuc = { toasts: log.toasts.length - s2.toasts };
  void s1;

  const finalTotal = document.getElementById('total')?.textContent;
  const finalDisabled = container.querySelector('#pay').disabled;
  await act(async () => root.unmount());
  container.remove();
  return { variant, doiSoLuong, khoiPhuc, finalTotal, finalDisabled };
}

const results = {};
for (const v of VARIANTS) results[v] = await run(v);

const expectedTotal = truth([{ id: 'ao', price: PRICE, qty: 3 }]).total; // 540 000

for (const v of VARIANTS) {
  const r = results[v];
  const d = r.doiSoLuong;
  const stale = d.commits.filter((c) => !c.dung).length;
  console.log(
    `[${v}] commit khi đổi số lượng: ${d.commits.length} (sai: ${stale}); ` +
      `tổng qua các commit: [${d.commits.map((c) => c.total).join(', ')}]; ` +
      `nút thanh toán qua các commit: [${d.commits.map((c) => (c.canCheckout ? 'bật' : 'tắt')).join(', ')}]; ` +
      `Profiler: [${d.profiler.join(', ')}]; ItemList render: ${d.listRenders}; ` +
      `widget nhận: [${d.widget.join(', ')}]; thông báo khi bấm: ${d.toasts}; ` +
      `thông báo khi khôi phục giỏ: ${r.khoiPhuc.toasts}; tổng cuối: ${r.finalTotal}; nút cuối: ${r.finalDisabled ? 'tắt' : 'bật'}`,
  );
}

const fails = [];
const check = (cond, msg) => {
  if (!cond) fails.push(msg);
};

for (const v of VARIANTS) {
  const r = results[v];
  check(r.finalTotal === String(expectedTotal), `${v}: tổng cuối phải là ${expectedTotal}, thấy ${r.finalTotal}`);
  check(r.finalDisabled === false, `${v}: cuối cùng nút thanh toán phải bật`);
}

{
  const d = results['chuoi-effect'].doiSoLuong;
  const stale = d.commits.filter((c) => !c.dung).length;
  check(d.commits.length === 4, `chuoi-effect: phải có 4 commit khi đổi số lượng, thấy ${d.commits.length}`);
  check(stale === 3, `chuoi-effect: phải có 3 commit hiển thị tổng hoặc nút sai, thấy ${stale}`);
  check(d.commits[0].qtyHienThi === 3 && d.commits[0].total === 200_000, 'chuoi-effect: commit đầu phải hiện số lượng 3 với tổng cũ 200000');
  check(d.commits.some((c) => c.total === 600_000), 'chuoi-effect: phải có commit hiện tổng lai 600000 (tạm tính mới trừ giảm giá cũ)');
  check(
    JSON.stringify(d.widget) === JSON.stringify([600_000, 540_000]),
    `chuoi-effect: widget phải nhận [600000, 540000], thấy ${JSON.stringify(d.widget)}`,
  );
  check(d.listRenders === 4, `chuoi-effect: ItemList phải render 4 lần, thấy ${d.listRenders}`);
  check(results['chuoi-effect'].khoiPhuc.toasts === 1, 'chuoi-effect: khôi phục giỏ phải bắn thông báo 1 lần (thông báo thừa)');
}
{
  const d = results['gop-mot-effect'].doiSoLuong;
  const stale = d.commits.filter((c) => !c.dung).length;
  check(d.commits.length === 2 && stale === 1, `gop-mot-effect: phải có 2 commit, 1 sai; thấy ${d.commits.length} commit, ${stale} sai`);
  check(JSON.stringify(d.widget) === JSON.stringify([540_000]), `gop-mot-effect: widget phải nhận [540000], thấy ${JSON.stringify(d.widget)}`);
  check(results['gop-mot-effect'].khoiPhuc.toasts === 1, 'gop-mot-effect: khôi phục giỏ vẫn bắn thông báo thừa 1 lần');
}
{
  const d = results['chuoi-layout-effect'].doiSoLuong;
  const stale = d.commits.filter((c) => !c.dung).length;
  check(d.commits.length === 4 && stale === 3, `chuoi-layout-effect: phải vẫn có 4 commit, 3 sai; thấy ${d.commits.length}, ${stale}`);
  check(d.commits[0].domTotal === '200000', 'chuoi-layout-effect: DOM ở commit đầu vẫn phải chứa tổng cũ 200000');
  check(d.profiler.slice(1).every((p) => p === 'nested-update'), `chuoi-layout-effect: các commit sau phải là nested-update, thấy ${d.profiler}`);
  check(
    JSON.stringify(d.widget) === JSON.stringify([600_000, 540_000]),
    `chuoi-layout-effect: widget vẫn phải nhận số lai, thấy ${JSON.stringify(d.widget)}`,
  );
}
for (const v of ['tinh-trong-render', 'use-memo']) {
  const d = results[v].doiSoLuong;
  const stale = d.commits.filter((c) => !c.dung).length;
  check(d.commits.length === 1 && stale === 0, `${v}: phải có 1 commit, 0 sai; thấy ${d.commits.length}, ${stale}`);
  check(JSON.stringify(d.widget) === JSON.stringify([540_000]), `${v}: widget phải nhận đúng [540000], thấy ${JSON.stringify(d.widget)}`);
  check(d.listRenders === 1, `${v}: ItemList phải render 1 lần, thấy ${d.listRenders}`);
  check(d.toasts === 1, `${v}: bấm đổi số lượng phải hiện thông báo 1 lần, thấy ${d.toasts}`);
  check(results[v].khoiPhuc.toasts === 0, `${v}: khôi phục giỏ không được bắn thông báo, thấy ${results[v].khoiPhuc.toasts}`);
}

if (fails.length) {
  for (const f of fails) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-11 đạt kỳ vọng: chuỗi effect tốn 4 commit (3 sai) và gửi số lai 600000 cho widget; ' +
    'tính trong render chỉ 1 commit đúng và widget nhận đúng 540000.',
);
