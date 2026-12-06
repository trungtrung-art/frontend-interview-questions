// Repro react-08: tách phần phản ứng (roomId) khỏi phần chỉ cần đọc giá trị mới nhất (theme)
// bằng useEffectEvent, so với các cách sửa hay gặp.
// Dựng một "kết nối chat giả" mà repro tự quyết lúc nào sự kiện "connected" xảy ra,
// đếm số lần connect/disconnect và ghi lại theme được gửi kèm log analytics.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
// Không cần mạng, không phụ thuộc thời gian máy: mọi sự kiện do repro chủ động phát.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useEffect, useCallback, useEffectEvent, createElement: h } = React;

const failures = [];
function check(cond, msg) {
  if (!cond) failures.push(msg);
}

// ---------- Kết nối chat giả ----------
// Mỗi lần connect() được ghi lại; repro tự gọi fireConnected() để báo "đã kết nối".
function createServer() {
  const connections = [];
  const analytics = [];
  function createConnection(roomId) {
    const conn = { roomId, connected: false, closed: false, handler: null };
    conn.connect = () => connections.push(conn);
    conn.on = (event, cb) => {
      if (event === 'connected') conn.handler = cb;
    };
    conn.disconnect = () => {
      conn.closed = true;
    };
    conn.fireConnected = () => {
      if (conn.closed || conn.connected) return;
      conn.connected = true;
      conn.handler?.();
    };
    return conn;
  }
  const stats = () => ({
    connects: connections.length,
    disconnects: connections.filter((c) => c.closed).length,
  });
  const lastOpen = () => connections.filter((c) => !c.closed).at(-1);
  return { connections, analytics, createConnection, stats, lastOpen };
}

// ---------- Các cách viết effect ----------
function makeChatRoom(variant, server) {
  const { createConnection, analytics } = server;
  return function ChatRoom({ roomId, theme }) {
    // Effect Event: đọc theme mới nhất, không làm effect chạy lại.
    const onConnectedEvent = useEffectEvent(() => {
      analytics.push({ roomId, theme });
    });
    // Bẫy useCallback: hàm đổi mỗi khi theme đổi.
    const onConnectedCallback = useCallback(() => {
      analytics.push({ roomId, theme });
    }, [roomId, theme]);

    let deps;
    let effect;
    if (variant === 'theo-deps') {
      // Khai đủ dependency: đúng, nhưng đổi theme là kết nối lại.
      effect = () => {
        const c = createConnection(roomId);
        c.on('connected', () => analytics.push({ roomId, theme }));
        c.connect();
        return () => c.disconnect();
      };
      deps = [roomId, theme];
    } else if (variant === 'tat-lint') {
      // Bẫy: tắt exhaustive-deps, chỉ để [roomId]. Callback giữ theme của lần render đã kết nối.
      effect = () => {
        const c = createConnection(roomId);
        c.on('connected', () => analytics.push({ roomId, theme }));
        c.connect();
        return () => c.disconnect();
      };
      deps = [roomId]; // eslint-disable-next-line react-hooks/exhaustive-deps (mô phỏng)
    } else if (variant === 'use-callback') {
      // Bẫy: bọc useCallback rồi đưa hàm vào dependency.
      effect = () => {
        const c = createConnection(roomId);
        c.on('connected', onConnectedCallback);
        c.connect();
        return () => c.disconnect();
      };
      deps = [roomId, onConnectedCallback];
    } else if (variant === 'effect-event') {
      // Cách đúng: theme chỉ được đọc trong Effect Event, dependency chỉ còn roomId.
      effect = () => {
        const c = createConnection(roomId);
        c.on('connected', () => onConnectedEvent());
        c.connect();
        return () => c.disconnect();
      };
      deps = [roomId];
    } else if (variant === 'event-trong-deps') {
      // Sai: đưa Effect Event vào dependency. Identity của nó đổi mỗi lần render.
      effect = () => {
        const c = createConnection(roomId);
        c.on('connected', () => onConnectedEvent());
        c.connect();
        return () => c.disconnect();
      };
      deps = [roomId, onConnectedEvent];
    }
    useEffect(effect, deps);
    return h('p', null, `${roomId}/${theme}`);
  };
}

async function renderSeq(variant, steps) {
  const server = createServer();
  const ChatRoom = makeChatRoom(variant, server);
  const container = document.createElement('div');
  const root = createRoot(container);
  for (const step of steps) {
    if (step.fire) {
      await act(async () => server.lastOpen()?.fireConnected());
    } else {
      await act(async () => root.render(h(ChatRoom, step)));
    }
  }
  await act(async () => root.unmount());
  return server;
}

// Kịch bản 1: kết nối xong, rồi đổi theme 3 lần (dark, light, dark).
const toggles = [
  { roomId: 'general', theme: 'light' },
  { fire: true },
  { roomId: 'general', theme: 'dark' },
  { roomId: 'general', theme: 'light' },
  { roomId: 'general', theme: 'dark' },
];
const k1 = {};
for (const v of ['theo-deps', 'use-callback', 'effect-event']) {
  const s = await renderSeq(v, toggles);
  k1[v] = { ...s.stats(), logs: s.analytics.length };
}
console.log('Kịch bản 1: kết nối phòng general, rồi đổi theme 3 lần');
for (const [v, r] of Object.entries(k1)) {
  console.log(`  ${v.padEnd(14)} connect=${r.connects} (gồm cả lần unmount cuối: disconnect=${r.disconnects})`);
}
check(k1['theo-deps'].connects === 4, `theo-deps: kỳ vọng 4 lần connect, thấy ${k1['theo-deps'].connects}`);
check(k1['use-callback'].connects === 4, `use-callback: kỳ vọng 4 lần connect, thấy ${k1['use-callback'].connects}`);
check(k1['effect-event'].connects === 1, `effect-event: kỳ vọng 1 lần connect, thấy ${k1['effect-event'].connects}`);

// Kịch bản 2: đổi theme TRƯỚC khi sự kiện connected tới, rồi mới phát connected.
const lateConnect = [
  { roomId: 'general', theme: 'light' },
  { roomId: 'general', theme: 'dark' },
  { fire: true },
];
const k2 = {};
for (const v of ['tat-lint', 'effect-event']) {
  const s = await renderSeq(v, lateConnect);
  k2[v] = { ...s.stats(), theme: s.analytics.at(-1)?.theme };
}
console.log('Kịch bản 2: đổi theme light → dark trong lúc đang kết nối, rồi connected tới');
for (const [v, r] of Object.entries(k2)) {
  console.log(`  ${v.padEnd(14)} connect=${r.connects} theme gửi analytics=${r.theme}`);
}
check(k2['tat-lint'].connects === 1, `tat-lint: kỳ vọng 1 lần connect, thấy ${k2['tat-lint'].connects}`);
check(k2['tat-lint'].theme === 'light', `tat-lint: kỳ vọng gửi theme cũ "light", thấy ${k2['tat-lint'].theme}`);
check(k2['effect-event'].connects === 1, `effect-event: kỳ vọng 1 lần connect, thấy ${k2['effect-event'].connects}`);
check(k2['effect-event'].theme === 'dark', `effect-event: kỳ vọng gửi theme mới nhất "dark", thấy ${k2['effect-event'].theme}`);

// Kịch bản 3: đổi roomId vẫn phải kết nối lại (roomId vẫn là dependency phản ứng).
{
  const s = await renderSeq('effect-event', [
    { roomId: 'general', theme: 'dark' },
    { fire: true },
    { roomId: 'travel', theme: 'dark' },
    { fire: true },
  ]);
  const r = s.stats();
  const rooms = s.connections.map((c) => c.roomId).join(',');
  console.log(`Kịch bản 3: effect-event, đổi phòng general → travel: connect=${r.connects} (${rooms}), log cuối=${JSON.stringify(s.analytics.at(-1))}`);
  check(r.connects === 2 && rooms === 'general,travel', `effect-event: đổi phòng phải kết nối lại, thấy connect=${r.connects} (${rooms})`);
  check(s.analytics.at(-1)?.roomId === 'travel', 'effect-event: log cuối phải thuộc phòng travel');
}

// Kịch bản 4: đưa Effect Event vào dependency. Re-render không đổi gì vẫn kết nối lại.
{
  const s = await renderSeq('event-trong-deps', [
    { roomId: 'general', theme: 'light' },
    { roomId: 'general', theme: 'light' },
    { roomId: 'general', theme: 'light' },
  ]);
  const r = s.stats();
  console.log(`Kịch bản 4: event-trong-deps, render lại 2 lần với cùng props: connect=${r.connects}`);
  check(r.connects === 3, `event-trong-deps: kỳ vọng 3 lần connect (mỗi render một lần), thấy ${r.connects}`);
}

// Kịch bản 5: identity của Effect Event không ổn định giữa các lần render.
{
  const seen = [];
  function Probe({ n }) {
    const ev = useEffectEvent(() => n);
    seen.push(ev);
    useEffect(() => {}, []);
    return null;
  }
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(h(Probe, { n: 1 })));
  await act(async () => root.render(h(Probe, { n: 1 })));
  await act(async () => root.unmount());
  const same = seen.length >= 2 && seen.at(-1) === seen.at(-2);
  console.log(`Kịch bản 5: identity của Effect Event giữa hai lần render giống nhau? ${same}`);
  check(seen.length >= 2 && !same, 'Effect Event: kỳ vọng identity khác nhau giữa hai lần render');
}

// Kịch bản 6: gọi Effect Event trong lúc render thì React ném lỗi.
{
  let caught = null;
  function BadRender() {
    const onLog = useEffectEvent(() => 'x');
    onLog();
    return null;
  }
  const root = createRoot(document.createElement('div'), {
    onUncaughtError: (err) => {
      caught = err;
    },
  });
  const origError = console.error;
  console.error = () => {};
  try {
    await act(async () => root.render(h(BadRender)));
  } catch (e) {
    caught = caught ?? e;
  }
  console.error = origError;
  await act(async () => root.unmount());
  const msg = caught?.message ?? '(không có lỗi)';
  console.log(`Kịch bản 6: gọi Effect Event lúc render → lỗi: "${msg}"`);
  check(/can't be called during rendering/.test(msg), `gọi Effect Event lúc render: kỳ vọng lỗi "can't be called during rendering", thấy "${msg}"`);
}

// Kịch bản 7: logic bất đồng bộ. Đọc roomId bên trong Effect Event cho giá trị MỚI NHẤT,
// còn tham số truyền vào giữ giá trị của lần effect đã chạy.
{
  const timers = [];
  const visits = [];
  function Page({ roomId }) {
    const onVisit = useEffectEvent((visitedRoom) => {
      visits.push({ visitedRoom, latestRoom: roomId });
    });
    useEffect(() => {
      timers.push(() => onVisit(roomId)); // như setTimeout không có cleanup
    }, [roomId]);
    return null;
  }
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(h(Page, { roomId: 'general' })));
  await act(async () => root.render(h(Page, { roomId: 'travel' })));
  await act(async () => timers[0]());
  await act(async () => root.unmount());
  const v = visits[0];
  console.log(`Kịch bản 7: timer của phòng general chạy sau khi đã sang travel → tham số=${v?.visitedRoom}, đọc bên trong=${v?.latestRoom}`);
  check(v?.visitedRoom === 'general', `tham số phải giữ "general", thấy ${v?.visitedRoom}`);
  check(v?.latestRoom === 'travel', `đọc trong Effect Event phải là "travel", thấy ${v?.latestRoom}`);
}

console.log(`React ${React.version}, Node ${process.version}`);
if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log('✓ Mọi kỳ vọng đều đúng');
