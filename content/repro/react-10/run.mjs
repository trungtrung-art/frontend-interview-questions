// Repro react-10: effect khi mount làm ba việc (mở kết nối, gửi analytics, trừ điểm thưởng).
// So sánh ba cách viết: gộp cả ba vào một effect không cleanup, thêm ref cờ "đã chạy",
// và thiết kế phân loại (kết nối có cleanup, analytics để effect, trừ điểm ở event handler kèm idempotency key).
// Mỗi cách chạy qua: mount trong StrictMode (dev), rời trang rồi bấm Back (unmount rồi mount lại),
// và <Activity> ẩn rồi hiện. Tự kiểm tra kết quả: đúng thì thoát 0, sai thì in ✗ và thoát 1.
// Không cần mạng, không phụ thuộc thời gian máy: kết nối, analytics và server đều là đồ giả đếm số lần gọi.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useEffect, useRef, useState, createElement: h, StrictMode, Activity } = React;

// ---------- Đồ giả ----------
function createWorld() {
  const stats = { connects: 0, disconnects: 0, open: 0, pageViews: 0, redeemRequests: 0, pointsDeducted: 0 };
  // Kết nối WebSocket giả: đếm số kết nối đang mở.
  function createConnection(orderId) {
    let isOpen = false;
    return {
      connect() {
        isOpen = true;
        stats.connects++;
        stats.open++;
      },
      disconnect() {
        if (!isOpen) return;
        isOpen = false;
        stats.disconnects++;
        stats.open--;
      },
      orderId,
    };
  }
  function trackPageView() {
    stats.pageViews++;
  }
  // Server giả. Có idempotency key thì key đã thấy không trừ điểm lần nữa; không có key thì lần nào cũng trừ.
  const seenKeys = new Set();
  function redeemPoints({ orderId, idempotencyKey }) {
    stats.redeemRequests++;
    if (idempotencyKey) {
      if (seenKeys.has(idempotencyKey)) return { orderId, duplicate: true };
      seenKeys.add(idempotencyKey);
    }
    stats.pointsDeducted++;
    return { orderId, duplicate: false };
  }
  return { stats, createConnection, trackPageView, redeemPoints };
}

// ---------- Ba cách viết ----------
function makePage(variant, world) {
  return function OrderConfirmation({ orderId }) {
    const didRun = useRef(false);

    // Cách 1: gộp cả ba việc vào một effect, không cleanup.
    useEffect(() => {
      if (variant !== 'gop-trong-effect') return;
      world.createConnection(orderId).connect();
      world.trackPageView();
      world.redeemPoints({ orderId });
    }, [orderId]);

    // Cách 2: như cách 1 nhưng có ref cờ "đã chạy" để chặn lần chạy thứ hai.
    useEffect(() => {
      if (variant !== 'ref-co') return;
      if (didRun.current) return;
      didRun.current = true;
      world.createConnection(orderId).connect();
      world.trackPageView();
      world.redeemPoints({ orderId });
    }, [orderId]);

    // Cách 3: phân loại. Kết nối có cleanup đối xứng.
    useEffect(() => {
      if (variant !== 'thiet-ke-dung') return;
      const connection = world.createConnection(orderId);
      connection.connect();
      return () => connection.disconnect();
    }, [orderId]);
    // Analytics: lý do gửi là màn hình được hiển thị, nên vẫn ở effect (dev thấy trùng, production thì không).
    useEffect(() => {
      if (variant !== 'thiet-ke-dung') return;
      world.trackPageView();
    }, [orderId]);
    // Trừ điểm: do người dùng bấm, nên ở event handler; key gắn với đơn để server chống trùng.
    function handleRedeem() {
      world.redeemPoints({ orderId, idempotencyKey: `redeem-points:${orderId}` });
    }

    return variant === 'thiet-ke-dung'
      ? h('button', { id: 'redeem', onClick: handleRedeem }, 'Dùng điểm')
      : h('p', null, `Đơn ${orderId}`);
  };
}

const snap = (s) => ({ ...s });

async function scenario(variant, { strict }) {
  const world = createWorld();
  const Page = makePage(variant, world);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const wrap = (el) => (strict ? h(StrictMode, null, el) : el);
  const page = (mode = 'visible') => wrap(h(Activity, { mode }, h(Page, { orderId: 'A1' })));
  const click = async () => {
    const btn = container.querySelector('#redeem');
    if (btn) await act(async () => btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
  };

  await act(async () => root.render(page()));
  const afterMount = snap(world.stats);
  // Người dùng bấm "Dùng điểm" hai lần liên tiếp (chỉ cách 3 có nút).
  await click();
  await click();
  const afterClicks = snap(world.stats);
  // <Activity> ẩn rồi hiện lại: React dọn effect khi ẩn và tạo lại effect khi hiện, kể cả ở production.
  await act(async () => root.render(page('hidden')));
  const whileHidden = snap(world.stats);
  await act(async () => root.render(page('visible')));
  const afterActivity = snap(world.stats);
  // Rời trang (unmount), rồi bấm Back (mount component mới).
  await act(async () => root.render(wrap(h('p', null, 'Trang khác'))));
  const afterLeave = snap(world.stats);
  await act(async () => root.render(page()));
  const afterBack = snap(world.stats);

  await act(async () => root.unmount());
  container.remove();
  return { variant, strict, afterMount, afterClicks, whileHidden, afterActivity, afterLeave, afterBack };
}

const fmt = (s) =>
  `kết nối mở ${s.open} (connect ${s.connects}, disconnect ${s.disconnects}), page view ${s.pageViews}, ` +
  `request trừ điểm ${s.redeemRequests}, điểm bị trừ ${s.pointsDeducted} lần`;

const results = [];
for (const variant of ['gop-trong-effect', 'ref-co', 'thiet-ke-dung']) {
  for (const strict of [true, false]) results.push(await scenario(variant, { strict }));
}
for (const r of results) {
  console.log(`[${r.variant}${r.strict ? ' + StrictMode' : ''}]`);
  console.log(`  sau mount:          ${fmt(r.afterMount)}`);
  console.log(`  sau 2 lần bấm:      ${fmt(r.afterClicks)}`);
  console.log(`  Activity đang ẩn:   ${fmt(r.whileHidden)}`);
  console.log(`  Activity hiện lại:  ${fmt(r.afterActivity)}`);
  console.log(`  sau khi rời trang:  ${fmt(r.afterLeave)}`);
  console.log(`  sau khi bấm Back:   ${fmt(r.afterBack)}`);
}

// ---------- Message trễ từ kết nối cũ khi orderId đổi ----------
// Kết nối giả làm như đặc tả WebSocket: đã close() thì message đến sau bị bỏ (ready state không còn OPEN).
// Nhưng handler của message nhận trước khi close() còn đang chờ tải chi tiết đơn (async), và setState khi xong.
function createStatusWorld() {
  const stats = { delivered: 0, dropped: 0 };
  const sockets = [];
  const pendingDetails = [];
  function connectOrderStatus(orderId, onMessage) {
    const s = { orderId, open: true, onMessage };
    sockets.push(s);
    return {
      close() {
        s.open = false;
      },
    };
  }
  function serverPush(orderId, status) {
    for (const s of sockets.filter((x) => x.orderId === orderId)) {
      if (!s.open) {
        stats.dropped++;
        continue;
      }
      stats.delivered++;
      s.onMessage({ orderId, status });
    }
  }
  function fetchOrderDetail(orderId, status) {
    return new Promise((resolve) => pendingDetails.push(() => resolve(`${orderId}: ${status}`)));
  }
  function resolveAllDetails() {
    while (pendingDetails.length) pendingDetails.shift()();
  }
  return { stats, connectOrderStatus, serverPush, fetchOrderDetail, resolveAllDetails };
}

function makeStatusPage(variant, world) {
  return function OrderStatus({ orderId }) {
    const [status, setStatus] = useState('');
    useEffect(() => {
      let active = true;
      setStatus(`${orderId}: đang chờ`);
      const socket = world.connectOrderStatus(orderId, async (msg) => {
        const text = await world.fetchOrderDetail(msg.orderId, msg.status);
        if (variant === 'co-active' && !active) return; // effect đã dọn: bỏ kết quả của đơn cũ
        setStatus(text);
      });
      return () => {
        active = false;
        socket.close();
      };
    }, [orderId]);
    return h('p', { id: 'status' }, status);
  };
}

async function staleScenario(variant) {
  const world = createStatusWorld();
  const Page = makeStatusPage(variant, world);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const text = () => container.querySelector('#status').textContent;
  await act(async () => root.render(h(Page, { orderId: 'A1' })));
  // Server đẩy trạng thái của A1; handler bắt đầu tải chi tiết đơn (chưa xong).
  await act(async () => world.serverPush('A1', 'đã giao'));
  // Người dùng chuyển sang đơn B2: cleanup đóng kết nối A1.
  await act(async () => root.render(h(Page, { orderId: 'B2' })));
  const afterSwitch = text();
  // Message của A1 đến sau khi đóng: bị bỏ.
  await act(async () => world.serverPush('A1', 'đã hủy'));
  // Lần tải chi tiết của message A1 cũ xong.
  await act(async () => world.resolveAllDetails());
  const afterLate = text();
  await act(async () => root.unmount());
  container.remove();
  return { variant, afterSwitch, afterLate, ...world.stats };
}

const staleResults = [];
for (const variant of ['khong-active', 'co-active']) staleResults.push(await staleScenario(variant));
for (const r of staleResults) {
  console.log(`[message trễ: ${r.variant}]`);
  console.log(`  sau khi chuyển sang B2: "${r.afterSwitch}"`);
  console.log(`  message nhận trước khi đóng ${r.delivered}, message bị bỏ sau khi đóng ${r.dropped}`);
  console.log(`  sau khi lần tải chi tiết của A1 xong: "${r.afterLate}"`);
}

const failures = [];
const expect = (cond, msg) => {
  if (!cond) failures.push(msg);
};
const get = (variant, strict) => results.find((r) => r.variant === variant && r.strict === strict);

// Cách 1 ở dev: cả ba việc chạy hai lần, kết nối thứ nhất không bao giờ đóng.
const naiveDev = get('gop-trong-effect', true);
expect(naiveDev.afterMount.connects === 2 && naiveDev.afterMount.open === 2, `gop-trong-effect + StrictMode: phải có 2 kết nối mở sau mount, thấy ${naiveDev.afterMount.open}`);
expect(naiveDev.afterMount.pageViews === 2, `gop-trong-effect + StrictMode: phải có 2 page view, thấy ${naiveDev.afterMount.pageViews}`);
expect(naiveDev.afterMount.pointsDeducted === 2, `gop-trong-effect + StrictMode: điểm phải bị trừ 2 lần, thấy ${naiveDev.afterMount.pointsDeducted}`);
// Cách 1 ở production (không StrictMode): mount chỉ một lần, nhưng Activity hiện lại và Back đều trừ điểm thêm.
const naiveProd = get('gop-trong-effect', false);
expect(naiveProd.afterMount.pointsDeducted === 1, `gop-trong-effect: mount không StrictMode phải trừ 1 lần, thấy ${naiveProd.afterMount.pointsDeducted}`);
expect(naiveProd.afterActivity.pointsDeducted === 2, `gop-trong-effect: Activity hiện lại phải trừ thêm 1 lần (tổng 2), thấy ${naiveProd.afterActivity.pointsDeducted}`);
expect(naiveProd.afterBack.pointsDeducted === 3, `gop-trong-effect: bấm Back phải trừ thêm 1 lần (tổng 3), thấy ${naiveProd.afterBack.pointsDeducted}`);
expect(naiveProd.afterLeave.open === 2, `gop-trong-effect: rời trang mà kết nối vẫn mở (2), thấy ${naiveProd.afterLeave.open}`);

// Cách 2: ref cờ làm dev trông như chạy một lần, nhưng rời trang không đóng kết nối và Back trừ điểm lần nữa.
const refDev = get('ref-co', true);
expect(refDev.afterMount.connects === 1 && refDev.afterMount.pointsDeducted === 1 && refDev.afterMount.pageViews === 1, 'ref-co + StrictMode: sau mount phải trông như chạy đúng một lần');
expect(refDev.whileHidden.open === 1, `ref-co + StrictMode: Activity ẩn mà kết nối vẫn mở (1), thấy ${refDev.whileHidden.open}`);
expect(refDev.afterLeave.open === 1, `ref-co + StrictMode: rời trang mà kết nối vẫn mở (1), thấy ${refDev.afterLeave.open}`);
expect(refDev.afterBack.open === 2 && refDev.afterBack.pointsDeducted === 2, `ref-co + StrictMode: bấm Back phải mở kết nối thứ 2 và trừ điểm lần 2, thấy mở ${refDev.afterBack.open}, trừ ${refDev.afterBack.pointsDeducted}`);
const refProd = get('ref-co', false);
expect(refProd.afterBack.pointsDeducted === 2 && refProd.afterBack.open === 2, `ref-co: production cũng trừ điểm lần 2 khi bấm Back, thấy trừ ${refProd.afterBack.pointsDeducted}`);

// Cách 3: kết nối đối xứng, analytics trùng chỉ ở dev, trừ điểm chỉ khi bấm và server chống trùng.
const goodDev = get('thiet-ke-dung', true);
expect(goodDev.afterMount.connects === 2 && goodDev.afterMount.disconnects === 1 && goodDev.afterMount.open === 1, `thiet-ke-dung + StrictMode: phải connect 2, disconnect 1, mở 1, thấy ${fmt(goodDev.afterMount)}`);
expect(goodDev.afterMount.pageViews === 2, `thiet-ke-dung + StrictMode: page view trùng ở dev (2), thấy ${goodDev.afterMount.pageViews}`);
expect(goodDev.afterMount.redeemRequests === 0, 'thiet-ke-dung: mount không được gọi API trừ điểm');
expect(goodDev.afterClicks.redeemRequests === 2 && goodDev.afterClicks.pointsDeducted === 1, `thiet-ke-dung: bấm 2 lần gửi 2 request nhưng chỉ trừ 1 lần, thấy ${fmt(goodDev.afterClicks)}`);
expect(goodDev.whileHidden.open === 0 && goodDev.afterActivity.open === 1, `thiet-ke-dung: Activity ẩn đóng kết nối, hiện lại mở lại, thấy ẩn ${goodDev.whileHidden.open}, hiện ${goodDev.afterActivity.open}`);
expect(goodDev.afterLeave.open === 0, `thiet-ke-dung: rời trang phải đóng hết kết nối, thấy ${goodDev.afterLeave.open}`);
expect(goodDev.afterBack.open === 1 && goodDev.afterBack.pointsDeducted === 1, `thiet-ke-dung: bấm Back mở 1 kết nối và không trừ điểm thêm, thấy ${fmt(goodDev.afterBack)}`);
const goodProd = get('thiet-ke-dung', false);
expect(goodProd.afterMount.connects === 1 && goodProd.afterMount.pageViews === 1, `thiet-ke-dung: không StrictMode thì 1 kết nối, 1 page view, thấy ${fmt(goodProd.afterMount)}`);
expect(goodProd.afterBack.pageViews === 3, `thiet-ke-dung: Activity hiện lại và Back mỗi lần thêm 1 page view (tổng 3), thấy ${goodProd.afterBack.pageViews}`);
expect(goodProd.afterBack.pointsDeducted === 1, `thiet-ke-dung: điểm chỉ bị trừ 1 lần, thấy ${goodProd.afterBack.pointsDeducted}`);

// Message trễ: đóng kết nối bỏ được message đến sau, nhưng không chặn được việc async đang chạy dở.
const staleNo = staleResults.find((r) => r.variant === 'khong-active');
const staleYes = staleResults.find((r) => r.variant === 'co-active');
for (const r of staleResults) {
  expect(r.afterSwitch === 'B2: đang chờ', `message trễ ${r.variant}: sau khi chuyển phải hiện "B2: đang chờ", thấy "${r.afterSwitch}"`);
  expect(r.delivered === 1 && r.dropped === 1, `message trễ ${r.variant}: phải nhận 1 message trước khi đóng và bỏ 1 message sau khi đóng, thấy ${r.delivered}/${r.dropped}`);
}
expect(staleNo.afterLate === 'A1: đã giao', `message trễ khong-active: trạng thái của A1 phải ghi đè màn hình B2, thấy "${staleNo.afterLate}"`);
expect(staleYes.afterLate === 'B2: đang chờ', `message trễ co-active: màn hình B2 phải giữ trạng thái của B2, thấy "${staleYes.afterLate}"`);

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-10 đạt kỳ vọng: gộp trong effect thì trừ điểm lại mỗi lần effect chạy lại (StrictMode, Activity, Back); ref cờ chỉ che lần chạy thứ hai ở dev, vẫn rò kết nối và trừ điểm khi Back; thiết kế phân loại giữ đúng một kết nối và chỉ trừ điểm một lần; cờ active trong effect chặn kết quả trễ của đơn cũ ghi đè đơn mới',
);
