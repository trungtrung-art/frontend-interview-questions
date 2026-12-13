// Repro react-07: effect kết nối WebSocket có dependency là object options tạo trong thân component.
// Dùng React 19 thật (react-dom/client) trên DOM của jsdom và một "server WebSocket giả" đếm số lần
// kết nối, ngắt kết nối và ghi lại phòng đang nối. So sánh các cách viết effect:
//   object-trong-than   : options tạo trong thân component, deps [options]
//   tat-lint            : như trên nhưng tắt exhaustive-deps, deps []
//   object-trong-effect : tạo options bên trong effect, deps [roomId] (serverUrl là hằng ngoài component)
//   use-memo            : useMemo cho options, deps [options]
//   primitive-tu-props  : cha truyền object mới mỗi lần render, con tách giá trị nguyên thủy
//   effect-event        : phần không phản ứng (isMuted) đọc qua useEffectEvent
//   effect-event-trong-deps : bẫy, đưa hàm từ useEffectEvent vào deps
//   ref-moi-nhat        : mẫu cho dự án chưa có useEffectEvent: gán isMuted vào ref trong effect, handler đọc ref
// Riêng phần race (chạy sau): một tin của phòng cũ tới kết nối cũ SAU khi cleanup đã chạy
// (mô phỏng thư viện vẫn gọi listener cho tin đang trên đường), so cleanup chỉ disconnect với cleanup có cờ ignore.
// Ngoài ra ghi mảng deps ở mỗi lần render để so Object.is từng dependency giữa hai lần render liên tiếp
// (đúng cách tài liệu useEffect gợi ý: log deps rồi so Object.is(temp1[0], temp2[0])).
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
// Không cần mạng, không phụ thuộc thời gian máy.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useEffect, useState, useMemo, useRef, useEffectEvent, createElement: h } = React;

// ---------- Server WebSocket giả ----------
function createServer() {
  const s = { connects: 0, disconnects: 0, open: new Set(), log: [], sounds: [], depsLog: [] };
  s.createConnection = ({ serverUrl, roomId }) => {
    const conn = {
      roomId,
      handler: null,
      connect() {
        s.connects++;
        s.open.add(conn);
        s.log.push(`connect ${serverUrl}/${roomId}`);
      },
      disconnect() {
        s.disconnects++;
        s.open.delete(conn);
        s.log.push(`disconnect ${roomId}`);
      },
      on(_event, fn) {
        conn.handler = fn;
      },
    };
    return conn;
  };
  // Server đẩy một tin vào mọi kết nối đang mở.
  s.push = (text) => {
    for (const c of s.open) c.handler?.({ roomId: c.roomId, text });
  };
  s.openRooms = () => [...s.open].map((c) => c.roomId);
  return s;
}

const SERVER_URL = 'wss://chat.example';

// ---------- Các cách viết ChatRoom ----------
function makeChatRoom(variant, server) {
  return function ChatRoom({ roomId, isMuted, options: optionsProp }) {
    const [draft, setDraft] = useState('');
    ChatRoom.setDraft = setDraft;

    if (variant === 'object-trong-than') {
      const options = { serverUrl: SERVER_URL, roomId };
      server.depsLog.push([options]);
      useEffect(() => {
        const conn = server.createConnection(options);
        conn.connect();
        return () => conn.disconnect();
      }, [options]);
    }

    if (variant === 'tat-lint') {
      const options = { serverUrl: SERVER_URL, roomId };
      useEffect(() => {
        const conn = server.createConnection(options);
        conn.on('message', (m) => {
          if (!isMuted) server.sounds.push(m.text);
        });
        conn.connect();
        return () => conn.disconnect();
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
    }

    if (variant === 'object-trong-effect') {
      server.depsLog.push([roomId]);
      useEffect(() => {
        const options = { serverUrl: SERVER_URL, roomId };
        const conn = server.createConnection(options);
        conn.connect();
        return () => conn.disconnect();
      }, [roomId]);
    }

    if (variant === 'use-memo') {
      const options = useMemo(() => ({ serverUrl: SERVER_URL, roomId }), [roomId]);
      useEffect(() => {
        const conn = server.createConnection(options);
        conn.connect();
        return () => conn.disconnect();
      }, [options]);
    }

    if (variant === 'primitive-tu-props') {
      const { serverUrl, roomId: room } = optionsProp;
      useEffect(() => {
        const conn = server.createConnection({ serverUrl, roomId: room });
        conn.connect();
        return () => conn.disconnect();
      }, [serverUrl, room]);
    }

    if (variant === 'effect-event' || variant === 'effect-event-trong-deps') {
      const onMessage = useEffectEvent((m) => {
        if (!isMuted) server.sounds.push(m.text);
      });
      const deps = variant === 'effect-event' ? [roomId] : [roomId, onMessage];
      useEffect(() => {
        const conn = server.createConnection({ serverUrl: SERVER_URL, roomId });
        conn.on('message', (m) => onMessage(m));
        conn.connect();
        return () => conn.disconnect();
      }, deps);
    }

    if (variant === 'ref-moi-nhat') {
      const isMutedRef = useRef(isMuted);
      useEffect(() => {
        isMutedRef.current = isMuted; // ghi ref trong effect, không ghi trong lúc render
      });
      useEffect(() => {
        const conn = server.createConnection({ serverUrl: SERVER_URL, roomId });
        conn.on('message', (m) => {
          if (!isMutedRef.current) server.sounds.push(m.text);
        });
        conn.connect();
        return () => conn.disconnect();
      }, [roomId]);
    }

    return h('p', null, `${roomId} | ${draft}`);
  };
}

// ---------- Race khi đổi phòng: tin của phòng cũ tới sau cleanup ----------
// conn.deliverLate gọi listener của kết nối dù kết nối đã disconnect, mô phỏng tin đang trên đường.
function makeRaceRoom(variant, server) {
  return function RaceRoom({ roomId }) {
    const [messages, setMessages] = useState([]);
    useEffect(() => {
      let ignore = false;
      const conn = server.createConnection({ serverUrl: SERVER_URL, roomId });
      conn.on('message', (m) => {
        if (variant === 'race-co-ignore' && ignore) return;
        setMessages((list) => [...list, `${m.roomId}:${m.text}`]);
      });
      conn.connect();
      server.all.push(conn);
      return () => {
        ignore = true;
        conn.disconnect();
      };
    }, [roomId]);
    return h('p', null, `${roomId} | ${messages.join(',')}`);
  };
}

async function runRace(variant) {
  const server = createServer();
  server.all = [];
  const RaceRoom = makeRaceRoom(variant, server);
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(h(RaceRoom, { roomId: 'general' })));
  await act(async () => root.render(h(RaceRoom, { roomId: 'travel' })));
  const oldConn = server.all.find((c) => c.roomId === 'general');
  // Tin "cu" của phòng general tới kết nối cũ sau khi cleanup đã chạy.
  await act(async () => oldConn.handler?.({ roomId: 'general', text: 'cu' }));
  await act(async () => server.push('moi'));
  const text = container.textContent;
  await act(async () => root.unmount());
  return { variant, text, openRooms: server.openRooms() };
}

// Cha cho biến thể primitive-tu-props: tạo object options mới ở mỗi lần render.
function makeParent(ChatRoom) {
  return function Parent({ roomId, tick }) {
    return h(ChatRoom, { roomId, isMuted: false, options: { serverUrl: SERVER_URL, roomId }, tick });
  };
}

// ---------- Kịch bản ----------
// 1) mount phòng "general"  2) gõ 3 ký tự (3 lần re-render không liên quan tới kết nối)
// 3) bật isMuted, server đẩy tin "a"  4) đổi sang phòng "travel", server đẩy tin "b"
async function run(variant) {
  const server = createServer();
  const ChatRoom = makeChatRoom(variant, server);
  const container = document.createElement('div');
  const root = createRoot(container);
  const isParent = variant === 'primitive-tu-props';
  const Parent = isParent ? makeParent(ChatRoom) : null;
  const render = (props) =>
    isParent ? h(Parent, props) : h(ChatRoom, { isMuted: false, ...props });

  let props = { roomId: 'general', isMuted: false, tick: 0 };
  await act(async () => root.render(render(props)));
  const afterMount = server.connects;

  for (const ch of ['x', 'y', 'z']) {
    if (isParent) {
      props = { ...props, tick: props.tick + 1 }; // cha re-render, con nhận object options mới
      await act(async () => root.render(render(props)));
    } else {
      await act(async () => ChatRoom.setDraft((d) => d + ch));
    }
  }
  const afterTyping = server.connects;
  // So Object.is dependency đầu tiên giữa mỗi lần re-render do gõ phím và lần render ngay trước.
  const depsSame = server.depsLog.slice(1, 4).map((d, i) => Object.is(d[0], server.depsLog[i][0]));

  props = { ...props, isMuted: true };
  await act(async () => root.render(render(props)));
  const afterMute = server.connects;
  await act(async () => server.push('a'));

  props = { ...props, roomId: 'travel' };
  await act(async () => root.render(render(props)));
  const roomsAfterSwitch = server.openRooms();
  const text = container.textContent;

  await act(async () => root.unmount());
  return {
    variant,
    afterMount,
    afterTyping,
    afterMute,
    totalConnects: server.connects,
    disconnects: server.disconnects,
    roomsAfterSwitch,
    openAfterUnmount: server.open.size,
    sounds: [...server.sounds],
    text,
    depsSame,
  };
}

const results = {};
for (const v of [
  'object-trong-than',
  'tat-lint',
  'object-trong-effect',
  'use-memo',
  'primitive-tu-props',
  'effect-event',
  'effect-event-trong-deps',
  'ref-moi-nhat',
]) {
  const r = await run(v);
  results[v] = r;
  console.log(
    `[${v}] kết nối sau mount: ${r.afterMount}, sau 3 lần re-render: ${r.afterTyping}, sau bật mute: ${r.afterMute}, ` +
      `tổng kết nối: ${r.totalConnects}; phòng đang nối sau khi UI đổi sang "travel": [${r.roomsAfterSwitch.join(', ')}]; ` +
      `màn hình: "${r.text}"; âm thanh đã phát khi đã mute: [${r.sounds.join(', ')}]; kết nối còn mở sau unmount: ${r.openAfterUnmount}`,
  );
}

console.log(
  `[do-dependency] Object.is(dependency lần render trước, lần sau) qua 3 lần gõ: ` +
    `options tạo trong thân component: [${results['object-trong-than'].depsSame.join(', ')}]; ` +
    `roomId (object tạo trong effect): [${results['object-trong-effect'].depsSame.join(', ')}]`,
);

const race = {};
for (const v of ['race-chi-disconnect', 'race-co-ignore']) {
  race[v] = await runRace(v);
  console.log(`[${v}] tin của general tới kết nối cũ sau khi đổi sang travel; màn hình: "${race[v].text}"`);
}

// ---------- Tự kiểm tra ----------
const errors = [];
function expect(cond, msg) {
  if (!cond) errors.push(msg);
}

const a = results['object-trong-than'];
expect(a.afterMount === 1, `object-trong-than: mount phải có 1 kết nối, thấy ${a.afterMount}`);
expect(a.afterTyping === 4, `object-trong-than: 3 lần re-render phải thành 4 kết nối (nối lại mỗi lần), thấy ${a.afterTyping}`);
expect(a.roomsAfterSwitch.join() === 'travel', `object-trong-than: phải nối phòng travel, thấy ${a.roomsAfterSwitch}`);

expect(a.depsSame.join() === 'false,false,false', `object-trong-than: options phải là object khác ở mỗi lần gõ (Object.is false), thấy [${a.depsSame}]`);
expect(results['object-trong-effect'].depsSame.join() === 'true,true,true', `object-trong-effect: roomId phải giữ nguyên qua các lần gõ (Object.is true), thấy [${results['object-trong-effect'].depsSame}]`);

const b = results['tat-lint'];
expect(b.afterTyping === 1 && b.afterMute === 1, `tat-lint: không được nối lại khi re-render, thấy ${b.afterTyping}/${b.afterMute}`);
expect(b.totalConnects === 1, `tat-lint: chỉ có 1 kết nối suốt kịch bản, thấy ${b.totalConnects}`);
expect(b.roomsAfterSwitch.join() === 'general', `tat-lint: UI là travel nhưng kết nối phải còn kẹt ở general, thấy ${b.roomsAfterSwitch}`);
expect(b.text.startsWith('travel'), `tat-lint: màn hình phải hiện travel, thấy "${b.text}"`);
expect(b.sounds.join() === 'a', `tat-lint: handler đọc isMuted cũ nên vẫn phát âm thanh cho tin "a", thấy [${b.sounds}]`);

for (const v of ['object-trong-effect', 'use-memo', 'primitive-tu-props', 'effect-event', 'ref-moi-nhat']) {
  const r = results[v];
  expect(r.afterTyping === 1 && r.afterMute === 1, `${v}: re-render hoặc bật mute không được nối lại, thấy ${r.afterTyping}/${r.afterMute}`);
  expect(r.totalConnects === 2 && r.disconnects === 2, `${v}: phải có đúng 2 kết nối (general, travel) và 2 lần ngắt, thấy ${r.totalConnects}/${r.disconnects}`);
  expect(r.roomsAfterSwitch.join() === 'travel', `${v}: phải nối phòng travel, thấy ${r.roomsAfterSwitch}`);
}

const e = results['effect-event'];
expect(e.sounds.length === 0, `effect-event: đã mute thì không được phát âm thanh, thấy [${e.sounds}]`);

const f = results['effect-event-trong-deps'];
expect(f.afterTyping === 4, `effect-event-trong-deps: hàm từ useEffectEvent đổi danh tính mỗi lần render nên phải nối lại mỗi lần (4), thấy ${f.afterTyping}`);

const g = results['ref-moi-nhat'];
expect(g.sounds.length === 0, `ref-moi-nhat: handler đọc ref đã cập nhật nên đã mute thì không phát âm thanh, thấy [${g.sounds}]`);

const r1 = race['race-chi-disconnect'];
expect(r1.text === 'travel | general:cu,travel:moi', `race-chi-disconnect: tin cũ của general phải lọt vào UI phòng travel, thấy "${r1.text}"`);
const r2 = race['race-co-ignore'];
expect(r2.text === 'travel | travel:moi', `race-co-ignore: cờ ignore phải chặn tin cũ của general, thấy "${r2.text}"`);
for (const r of Object.values(race)) {
  expect(r.openRooms.length === 0, `${r.variant}: sau unmount không được còn kết nối mở, thấy ${r.openRooms}`);
}

for (const r of Object.values(results)) {
  expect(r.openAfterUnmount === 0, `${r.variant}: sau unmount không được còn kết nối mở, thấy ${r.openAfterUnmount}`);
}

if (errors.length) {
  for (const m of errors) console.log(`✗ ${m}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-07 đạt kỳ vọng: object tạo trong thân component làm effect nối lại sau mỗi re-render; ' +
    'tắt lint với [] hết nối lại nhưng kẹt ở phòng cũ và đọc isMuted cũ; tạo object trong effect, useMemo, ' +
    'tách giá trị nguyên thủy hay useEffectEvent đều chỉ nối lại khi đổi phòng; đưa Effect Event vào deps thì nối lại mỗi lần render',
);
