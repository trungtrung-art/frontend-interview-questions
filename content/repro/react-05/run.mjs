// Repro react-05: memo để tối ưu khác memo để che lỗi logic.
// Ba nhóm kịch bản, render component thật bằng React 19 trên DOM của jsdom:
//   A. Effect dựa vào useMemo để giữ tham chiếu: bỏ memo thì effect chạy lại sau mỗi render.
//   B. Code vi phạm Rules of React (mutate mảng, object tự đổi ruột) "chạy được" khi KHÔNG có memo
//      và gãy khi CÓ memo — memo thủ công ở đây đứng thay cho memo tự động của React Compiler
//      (gói babel-plugin-react-compiler không có trong package.json của repo nên không chạy Compiler thật).
//   C. memo đúng nghĩa tối ưu: đếm số lần render của component con.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1. Không cần mạng, tất định.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useEffect, useMemo, useCallback, useReducer, useState, memo, createElement: h } = React;

async function mount(element) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  return {
    container,
    rerender: (el) => act(async () => root.render(el)),
    unmount: async () => {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

// ---------- A. Effect phụ thuộc object options ----------
// Kết nối giả: đếm số lần connect/disconnect.
function makeChat(variant, log) {
  return function ChatRoom({ roomId, draft }) {
    // draft là state không liên quan tới kết nối (người dùng gõ tin nhắn) — đổi draft gây re-render.
    let options;
    if (variant === 'co-useMemo') {
      options = useMemo(() => ({ serverUrl: 'wss://chat.example', roomId }), [roomId]);
    } else if (variant === 'bo-useMemo') {
      options = { serverUrl: 'wss://chat.example', roomId };
    }
    useEffect(() => {
      if (variant === 'sua-goc') {
        // Sửa gốc: tạo object bên trong effect, dependency là giá trị nguyên thủy.
        const opts = { serverUrl: 'wss://chat.example', roomId };
        log.connects.push(opts.roomId);
        return () => log.disconnects++;
      }
      log.connects.push(options.roomId);
      return () => log.disconnects++;
    }, variant === 'sua-goc' ? [roomId] : [options]);
    return h('p', null, `${roomId}: ${draft}`);
  };
}

async function scenarioEffect(variant) {
  const log = { connects: [], disconnects: 0 };
  const ChatRoom = makeChat(variant, log);
  const app = await mount(h(ChatRoom, { roomId: 'general', draft: '' }));
  // Người dùng gõ 5 ký tự: 5 lần re-render, roomId không đổi.
  for (const draft of ['x', 'xi', 'xin', 'xin ', 'xin c']) {
    await app.rerender(h(ChatRoom, { roomId: 'general', draft }));
  }
  const connectsWhileTyping = log.connects.length;
  // Đổi phòng: lúc này kết nối lại là ĐÚNG.
  await app.rerender(h(ChatRoom, { roomId: 'travel', draft: '' }));
  const result = { variant, connectsWhileTyping, connectsTotal: log.connects.length, lastRoom: log.connects.at(-1) };
  await app.unmount();
  return result;
}

// ---------- B1. Mutate mảng rồi ép re-render ----------
// Cha giữ mảng trong ref, push trực tiếp rồi forceUpdate. Không có memo thì con re-render theo cha
// và tình cờ đọc được mảng đã bị mutate; có memo thì prop `items` vẫn là tham chiếu cũ nên con bị bỏ qua.
function makeMutateApp(variant) {
  const ListPlain = ({ items }) => h('ul', null, items.map((t) => h('li', { key: t }, t)));
  const List = variant === 'mutate + khong-memo' ? ListPlain : memo(ListPlain);
  let addItem;
  function TodoApp() {
    const [, force] = useReducer((x) => x + 1, 0);
    const [items, setItems] = useState(() => ['a', 'b', 'c']);
    addItem = (t) => {
      if (variant === 'bat-bien + memo') {
        setItems((prev) => [...prev, t]); // mảng mới: tham chiếu đổi
      } else {
        items.push(t); // ❌ mutate state
        force(); // ép cha render lại
      }
    };
    return h('div', null, h('span', null, `tổng ${items.length}`), h(List, { items }));
  }
  return { TodoApp, add: (t) => addItem(t) };
}

async function scenarioMutate(variant) {
  const { TodoApp, add } = makeMutateApp(variant);
  const app = await mount(h(TodoApp));
  await act(async () => add('d'));
  const liCount = app.container.querySelectorAll('li').length;
  const header = app.container.querySelector('span').textContent;
  await app.unmount();
  return { variant, liCount, header };
}

// ---------- B2. Object tự đổi ruột (interior mutability) ----------
// Giống kiểu `watch` của một thư viện form: cùng một tham chiếu `store` nhưng giá trị bên trong đổi.
function createStore() {
  const listeners = new Set();
  let name = 'An';
  const store = {
    get: () => name,
    set: (v) => {
      name = v;
      listeners.forEach((l) => l());
    },
    subscribe: (l) => (listeners.add(l), () => listeners.delete(l)),
  };
  return store;
}

async function scenarioInterior(variant) {
  const store = createStore();
  function Greeting() {
    const [, force] = useReducer((x) => x + 1, 0);
    useEffect(() => store.subscribe(force), []);
    const name = variant === 'store + useMemo' ? useMemo(() => store.get(), [store]) : store.get();
    return h('p', null, `Xin chào ${name}`);
  }
  const app = await mount(h(Greeting));
  await act(async () => store.set('Bình'));
  const text = app.container.textContent;
  await app.unmount();
  return { variant, text };
}

// ---------- C. memo để tối ưu: đếm render của con ----------
async function scenarioRenders(variant) {
  const counter = { child: 0 };
  const RowPlain = ({ onSelect, label }) => {
    counter.child++;
    return h('button', { onClick: onSelect }, label);
  };
  const Row = variant === 'khong-memo' ? RowPlain : memo(RowPlain);
  function Parent({ tick }) {
    const select = useCallback(() => {}, []);
    const onSelect = variant === 'memo + arrow-inline' ? () => select() : select;
    return h('div', null, h('span', null, String(tick)), h(Row, { onSelect, label: 'Hàng 1' }));
  }
  const app = await mount(h(Parent, { tick: 0 }));
  for (let tick = 1; tick <= 5; tick++) await app.rerender(h(Parent, { tick }));
  await app.unmount();
  return { variant, childRenders: counter.child };
}

const failures = [];
const expect = (cond, msg) => {
  if (!cond) failures.push(msg);
};

// A
const aMemo = await scenarioEffect('co-useMemo');
const aNoMemo = await scenarioEffect('bo-useMemo');
const aFix = await scenarioEffect('sua-goc');
for (const r of [aMemo, aNoMemo, aFix]) {
  console.log(
    `[A ${r.variant}] connect khi gõ 5 ký tự (gồm lần mount): ${r.connectsWhileTyping}; ` +
      `sau khi đổi phòng: ${r.connectsTotal}; phòng cuối: ${r.lastRoom}`,
  );
}
expect(aMemo.connectsWhileTyping === 1, `A co-useMemo: phải connect 1 lần khi gõ, thấy ${aMemo.connectsWhileTyping}`);
expect(aNoMemo.connectsWhileTyping === 6, `A bo-useMemo: phải connect 6 lần (mount + 5 lần gõ), thấy ${aNoMemo.connectsWhileTyping}`);
expect(aFix.connectsWhileTyping === 1, `A sua-goc: phải connect 1 lần khi gõ, thấy ${aFix.connectsWhileTyping}`);
expect(aFix.connectsTotal === 2 && aFix.lastRoom === 'travel', `A sua-goc: đổi phòng phải kết nối lại đúng 1 lần tới travel`);
expect(aMemo.connectsTotal === 2, `A co-useMemo: đổi phòng phải kết nối lại, tổng 2, thấy ${aMemo.connectsTotal}`);

// B1
const bPlain = await scenarioMutate('mutate + khong-memo');
const bMemo = await scenarioMutate('mutate + memo');
const bImm = await scenarioMutate('bat-bien + memo');
for (const r of [bPlain, bMemo, bImm]) {
  console.log(`[B1 ${r.variant}] cha hiện "${r.header}"; danh sách con có ${r.liCount} mục`);
}
expect(bPlain.liCount === 4, `B1 mutate + khong-memo: con phải tình cờ hiện 4 mục, thấy ${bPlain.liCount}`);
expect(bMemo.liCount === 3 && bMemo.header === 'tổng 4', `B1 mutate + memo: cha hiện "tổng 4" nhưng con kẹt ở 3 mục, thấy "${bMemo.header}" / ${bMemo.liCount}`);
expect(bImm.liCount === 4, `B1 bat-bien + memo: con phải hiện 4 mục, thấy ${bImm.liCount}`);

// B2
const iPlain = await scenarioInterior('store khong-memo');
const iMemo = await scenarioInterior('store + useMemo');
for (const r of [iPlain, iMemo]) console.log(`[B2 ${r.variant}] hiển thị "${r.text}"`);
expect(iPlain.text === 'Xin chào Bình', `B2 store khong-memo: phải hiện "Xin chào Bình", thấy "${iPlain.text}"`);
expect(iMemo.text === 'Xin chào An', `B2 store + useMemo: UI phải kẹt ở "Xin chào An", thấy "${iMemo.text}"`);

// C
const cPlain = await scenarioRenders('khong-memo');
const cMemo = await scenarioRenders('memo + useCallback');
const cArrow = await scenarioRenders('memo + arrow-inline');
for (const r of [cPlain, cMemo, cArrow]) console.log(`[C ${r.variant}] Row render ${r.childRenders} lần qua 6 lần render của cha`);
expect(cPlain.childRenders === 6, `C khong-memo: Row phải render 6 lần, thấy ${cPlain.childRenders}`);
expect(cMemo.childRenders === 1, `C memo + useCallback: Row phải render 1 lần, thấy ${cMemo.childRenders}`);
expect(cArrow.childRenders === 6, `C memo + arrow-inline: arrow function mới mỗi lần render làm memo vô dụng, Row phải render 6 lần, thấy ${cArrow.childRenders}`);

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-05 đạt kỳ vọng: bỏ useMemo thì effect phụ thuộc object chạy lại mỗi render, sửa gốc thì không cần memo; mutate state và object tự đổi ruột chạy được khi không memo nhưng kẹt UI khi có memo; memo chỉ giảm render khi mọi prop giữ tham chiếu',
);
