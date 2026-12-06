// Repro react-01: chọn key cho danh sách kéo-thả khi dữ liệu nhập từ CSV không có id.
// Render component thật bằng React 19 trên DOM của jsdom. Mỗi dòng có hai loại state:
//   - checkbox "xong": state React trong dòng (useState),
//   - ô ghi chú: <input> không kiểm soát (uncontrolled), giá trị nằm trong DOM.
// Mỗi dòng được bọc trong <Profiler> để đếm số lần mount (phase === "mount"), đúng cách đo trong bài.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
// Không cần mạng, không phụ thuộc thời gian máy.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useState, createElement: h, Profiler } = React;

// Gom cảnh báo của React (ví dụ key trùng) thay vì in ra màn hình.
const reactWarnings = [];
const originalError = console.error;
console.error = (...args) => {
  reactWarnings.push(args.map(String).join(' '));
};

const failures = [];
function expect(cond, message) {
  if (!cond) failures.push(message);
}

// ---------- Dữ liệu nhập từ CSV: không có id ----------
const CSV = 'Gọi khách A\nGửi báo giá\nHọp nhóm\nViết biên bản';
function parseCsv(text) {
  return text.split('\n').map((title) => ({ title }));
}

// Cách đúng: gán id MỘT LẦN lúc nhập dữ liệu (bộ đếm hoặc crypto.randomUUID), không sinh trong render.
let nextId = 1;
function withIds(rows) {
  return rows.map((row) => ({ ...row, id: `r${nextId++}` }));
}

// Băm nội dung đơn giản (đủ để minh họa: cùng nội dung thì cùng key).
function hashKey(item) {
  let hash = 0;
  for (const ch of item.title) hash = (hash * 31 + ch.codePointAt(0)) | 0;
  return `h${hash}`;
}

const KEY_STRATEGIES = {
  index: (item, index) => index,
  random: () => Math.random(),
  hash: (item) => hashKey(item),
  id: (item) => item.id,
};

// ---------- Dòng giữ state cục bộ ----------
function LocalRow({ item }) {
  const [done, setDone] = useState(false);
  return h(
    'li',
    null,
    h('input', { type: 'checkbox', className: 'done', checked: done, onChange: () => setDone((d) => !d) }),
    h('span', null, item.title),
    h('input', { className: 'note', defaultValue: '' }),
  );
}

// ---------- Dòng không giữ state: state nâng lên store theo id ----------
function StoreRow({ item, store, onToggle, onNote }) {
  const entry = store[item.id] ?? { done: false, note: '' };
  return h(
    'li',
    null,
    h('input', { type: 'checkbox', className: 'done', checked: entry.done, onChange: () => onToggle(item.id) }),
    h('span', null, item.title),
    h('input', { className: 'note', value: entry.note, onChange: (e) => onNote(item.id, e.target.value) }),
  );
}

// ---------- Danh sách (có thể ảo hóa: chỉ render items[start .. start+size)) ----------
function makeApp({ keyOf, useStore, log }) {
  const onRender = (id, phase) => {
    if (phase === 'mount') log.mounts++;
  };
  let api;
  function App({ initialItems, size }) {
    const [items, setItems] = useState(initialItems);
    const [start, setStart] = useState(0);
    const [tick, setTick] = useState(0); // render lại cha mà không đổi dữ liệu
    const [store, setStore] = useState({});
    api = { setItems, setStart, setTick };
    const end = size ? start + size : items.length;
    const rows = [];
    for (let i = start; i < Math.min(end, items.length); i++) {
      const item = items[i];
      const row = useStore
        ? h(StoreRow, {
            item,
            store,
            onToggle: (id) => setStore((s) => ({ ...s, [id]: { ...(s[id] ?? { note: '' }), done: !s[id]?.done } })),
            onNote: (id, note) => setStore((s) => ({ ...s, [id]: { ...(s[id] ?? { done: false }), note } })),
          })
        : h(LocalRow, { item });
      rows.push(h(Profiler, { id: 'row', key: keyOf(item, i), onRender }, row));
    }
    return h('ul', { 'data-tick': tick }, rows);
  }
  return { App, getApi: () => api };
}

async function mount(options, initialItems, size) {
  const log = { mounts: 0 };
  const { App, getApi } = makeApp({ ...options, log });
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(h(App, { initialItems, size }));
  });
  return { log, api: getApi(), container, root };
}

function rowByTitle(container, title) {
  return [...container.querySelectorAll('li')].find((li) => li.querySelector('span').textContent === title);
}

function readRow(container, title) {
  const li = rowByTitle(container, title);
  if (!li) return null;
  return { done: li.querySelector('.done').checked, note: li.querySelector('.note').value };
}

const NOTE = 'gọi lại lúc 15h';

// Người dùng tích "xong" và gõ dở ghi chú ở dòng "Gửi báo giá".
async function userEdits(container, title, { controlled }) {
  const li = rowByTitle(container, title);
  await act(async () => {
    li.querySelector('.done').click();
  });
  const note = li.querySelector('.note');
  if (controlled) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    await act(async () => {
      setter.call(note, NOTE);
      note.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
  } else {
    note.value = NOTE; // ô không kiểm soát: giá trị chỉ nằm trong DOM
  }
}

// Kéo-thả: đưa phần tử ở vị trí `from` lên vị trí `to`.
function move(items, from, to) {
  const next = items.slice();
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
}

const lines = [];
const TARGET = 'Gửi báo giá';

// ---------- Kịch bản 1: kéo "Gửi báo giá" lên đầu, với từng cách chọn key ----------
for (const strategy of ['index', 'random', 'id']) {
  const items = withIds(parseCsv(CSV));
  const { log, api, container, root } = await mount({ keyOf: KEY_STRATEGIES[strategy] }, items);
  await userEdits(container, TARGET, { controlled: false });
  const mountsBefore = log.mounts;
  await act(async () => {
    api.setItems((xs) => move(xs, 1, 0));
  });
  const reorderMounts = log.mounts - mountsBefore;
  const target = readRow(container, TARGET);
  const wrongRow = readRow(container, 'Gọi khách A'); // dòng giờ nằm ở vị trí 1
  const m2 = log.mounts;
  await act(async () => {
    api.setTick((t) => t + 1);
  });
  const rerenderMounts = log.mounts - m2;
  lines.push(
    `[key=${strategy}] sau kéo-thả: "${TARGET}" xong=${target.done} ghi chú="${target.note}"; "Gọi khách A" xong=${wrongRow.done} ghi chú="${wrongRow.note}"; mount lại khi kéo-thả: ${reorderMounts}/4; mount lại khi cha render lại: ${rerenderMounts}/4`,
  );
  if (strategy === 'index') {
    expect(!target.done && target.note === '', 'key=index: state lẽ ra phải bị bỏ lại ở vị trí cũ, nhưng vẫn đi theo dòng');
    expect(wrongRow.done && wrongRow.note === NOTE, 'key=index: dòng "Gọi khách A" lẽ ra phải nhận nhầm state của vị trí 1');
    expect(reorderMounts === 0, `key=index: kéo-thả không mount lại dòng nào, thấy ${reorderMounts}`);
  }
  if (strategy === 'random') {
    expect(!target.done && target.note === '' && !wrongRow.done && wrongRow.note === '', 'key=random: mọi state lẽ ra phải mất');
    expect(reorderMounts === 4, `key=random: kéo-thả phải mount lại 4/4 dòng, thấy ${reorderMounts}`);
    expect(rerenderMounts === 4, `key=random: cha render lại phải mount lại 4/4 dòng, thấy ${rerenderMounts}`);
  }
  if (strategy === 'id') {
    expect(target.done && target.note === NOTE, 'key=id: state phải đi theo dòng "Gửi báo giá"');
    expect(!wrongRow.done && wrongRow.note === '', 'key=id: dòng "Gọi khách A" không được nhận state');
    expect(reorderMounts === 0 && rerenderMounts === 0, `key=id: không được mount lại dòng nào, thấy ${reorderMounts} và ${rerenderMounts}`);
  }
  await act(async () => root.unmount());
}

// ---------- Kịch bản 2: key=random làm mất focus của ô đang gõ ----------
{
  const items = withIds(parseCsv(CSV));
  const { api, container, root } = await mount({ keyOf: KEY_STRATEGIES.random }, items);
  rowByTitle(container, TARGET).querySelector('.note').focus();
  const focusedBefore = document.activeElement.className;
  await act(async () => {
    api.setTick((t) => t + 1);
  });
  const focusedAfter = document.activeElement.tagName;
  lines.push(`[key=random] đang gõ ở ô ghi chú (focus: .${focusedBefore}), cha render lại: focus về ${focusedAfter}`);
  expect(focusedBefore === 'note' && focusedAfter === 'BODY', `key=random: focus lẽ ra phải rơi về BODY, thấy ${focusedAfter}`);
  await act(async () => root.unmount());
}

// ---------- Kịch bản 3: băm nội dung ----------
{
  // 3a. CSV có hai dòng trùng nội dung: hai key trùng nhau.
  const dupItems = withIds(parseCsv('Gửi báo giá\nGửi báo giá\nHọp nhóm'));
  reactWarnings.length = 0;
  const { root } = await mount({ keyOf: KEY_STRATEGIES.hash }, dupItems);
  const dupWarning = reactWarnings.find((w) => w.includes('same key'));
  lines.push(`[key=hash] CSV có hai dòng "Gửi báo giá": cảnh báo của React: ${dupWarning ? '"Encountered two children with the same key…"' : 'không có'}`);
  expect(Boolean(dupWarning), 'key=hash: hai dòng trùng nội dung lẽ ra phải sinh cảnh báo key trùng');
  await act(async () => root.unmount());

  // 3b. Sửa nội dung một dòng: key đổi, dòng bị mount lại, mất ghi chú đang gõ.
  const items = withIds(parseCsv(CSV));
  const { log, api, container, root: root2 } = await mount({ keyOf: KEY_STRATEGIES.hash }, items);
  await userEdits(container, TARGET, { controlled: false });
  const m = log.mounts;
  await act(async () => {
    api.setItems((xs) => xs.map((x) => (x.title === TARGET ? { ...x, title: 'Gửi báo giá v2' } : x)));
  });
  const renamed = readRow(container, 'Gửi báo giá v2');
  lines.push(`[key=hash] sửa tên dòng thành "Gửi báo giá v2": mount lại ${log.mounts - m} dòng; xong=${renamed.done} ghi chú="${renamed.note}"`);
  expect(log.mounts - m === 1 && !renamed.done && renamed.note === '', 'key=hash: sửa nội dung lẽ ra phải mount lại đúng 1 dòng và mất state của nó');
  await act(async () => root2.unmount());

  // Đối chứng: key=id, sửa tên thì không mount lại.
  const items2 = withIds(parseCsv(CSV));
  const { log: log3, api: api3, container: c3, root: root3 } = await mount({ keyOf: KEY_STRATEGIES.id }, items2);
  await userEdits(c3, TARGET, { controlled: false });
  const m3 = log3.mounts;
  await act(async () => {
    api3.setItems((xs) => xs.map((x) => (x.title === TARGET ? { ...x, title: 'Gửi báo giá v2' } : x)));
  });
  const renamed3 = readRow(c3, 'Gửi báo giá v2');
  lines.push(`[key=id] sửa tên dòng thành "Gửi báo giá v2": mount lại ${log3.mounts - m3} dòng; xong=${renamed3.done} ghi chú="${renamed3.note}"`);
  expect(log3.mounts - m3 === 0 && renamed3.done && renamed3.note === NOTE, 'key=id: sửa nội dung không được mount lại dòng');
  await act(async () => root3.unmount());
}

// ---------- Kịch bản 4: ảo hóa, cửa sổ 2 dòng ----------
// Mỗi lần chỉ render items[start .. start+2). Người dùng sửa dòng "Gửi báo giá" (vị trí 1),
// cuộn xuống để dòng đó ra khỏi khung nhìn, rồi cuộn lại.
for (const variant of [
  { name: 'ao-hoa + key=id + state trong dòng', keyOf: KEY_STRATEGIES.id, useStore: false },
  { name: 'ao-hoa + key=id + store theo id', keyOf: KEY_STRATEGIES.id, useStore: true },
]) {
  const items = withIds(parseCsv(CSV));
  const { log, api, container, root } = await mount({ keyOf: variant.keyOf, useStore: variant.useStore }, items, 2);
  const domRows = container.querySelectorAll('li').length;
  await userEdits(container, TARGET, { controlled: variant.useStore });
  await act(async () => api.setStart(2)); // cuộn xuống: "Gửi báo giá" bị gỡ khỏi cây
  const goneWhileScrolled = !rowByTitle(container, TARGET);
  const m = log.mounts;
  await act(async () => api.setStart(0)); // cuộn lại
  const backMounts = log.mounts - m;
  const target = readRow(container, TARGET);
  lines.push(
    `[${variant.name}] số <li> trong DOM: ${domRows}/4; cuộn đi rồi cuộn lại: mount lại ${backMounts} dòng; "${TARGET}" xong=${target.done} ghi chú="${target.note}"`,
  );
  expect(domRows === 2 && goneWhileScrolled, `${variant.name}: cửa sổ ảo hóa phải chỉ có 2 dòng và gỡ dòng đã cuộn qua`);
  expect(backMounts === 2, `${variant.name}: cuộn lại phải mount lại 2 dòng, thấy ${backMounts}`);
  if (!variant.useStore) {
    expect(!target.done && target.note === '', `${variant.name}: state trong dòng lẽ ra phải mất khi dòng bị gỡ`);
  } else {
    expect(target.done && target.note === NOTE, `${variant.name}: state trong store phải còn sau khi cuộn lại`);
  }
  await act(async () => root.unmount());
}

// ---------- Kịch bản 5: ảo hóa với key mặc định là index (như getItemKey mặc định) ----------
{
  const items = withIds(parseCsv(CSV));
  const { api, container, root } = await mount({ keyOf: KEY_STRATEGIES.index, useStore: false }, items, 2);
  await userEdits(container, TARGET, { controlled: false });
  await act(async () => api.setItems((xs) => move(xs, 1, 0)));
  const target = readRow(container, TARGET);
  const wrongRow = readRow(container, 'Gọi khách A');
  lines.push(`[ao-hoa + key=index] sau kéo-thả: "${TARGET}" xong=${target.done} ghi chú="${target.note}"; "Gọi khách A" xong=${wrongRow.done} ghi chú="${wrongRow.note}"`);
  expect(!target.done && wrongRow.done && wrongRow.note === NOTE, 'ao-hoa + key=index: state lẽ ra phải nằm nhầm dòng như danh sách thường');
  await act(async () => root.unmount());
}

// ---------- Kịch bản 6: cái giá của store ở cha, đếm số dòng render lại khi gõ MỘT phím ----------
// Store theo id ở cha, ô ghi chú là controlled. Biến thể A: dòng thường, nhận cả store và callback mới mỗi lần.
// Biến thể B: dòng bọc memo, chỉ nhận entry của chính nó và callback ổn định (useCallback).
{
  const { memo, useCallback } = React;
  for (const variant of ['không memo', 'memo + props ổn định']) {
    const renders = {};
    const count = (title) => {
      renders[title] = (renders[title] ?? 0) + 1;
    };
    function PlainRow({ item, store, onNote }) {
      count(item.title);
      const entry = store[item.id] ?? { note: '' };
      return h('li', null, h('span', null, item.title), h('input', { className: 'note', value: entry.note, onChange: (e) => onNote(item.id, e.target.value) }));
    }
    const MemoRow = memo(function MemoRow({ item, entry, onNote }) {
      count(item.title);
      return h('li', null, h('span', null, item.title), h('input', { className: 'note', value: entry?.note ?? '', onChange: (e) => onNote(item.id, e.target.value) }));
    });
    const items = withIds(parseCsv(CSV));
    function App() {
      const [store, setStore] = useState({});
      const onNote = useCallback((id, note) => setStore((s) => ({ ...s, [id]: { note } })), []);
      return h(
        'ul',
        null,
        items.map((item) =>
          variant === 'không memo'
            ? h(PlainRow, { key: item.id, item, store, onNote: (id, note) => setStore((s) => ({ ...s, [id]: { note } })) })
            : h(MemoRow, { key: item.id, item, entry: store[item.id], onNote }),
        ),
      );
    }
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(h(App)));
    for (const k of Object.keys(renders)) delete renders[k];
    const note = rowByTitle(container, TARGET).querySelector('.note');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    await act(async () => {
      setter.call(note, 'g');
      note.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
    const rendered = Object.keys(renders).length;
    const value = rowByTitle(container, TARGET).querySelector('.note').value;
    lines.push(`[store theo id, ${variant}] gõ 1 phím ở "${TARGET}": số dòng render lại ${rendered}/4; giá trị ô="${value}"`);
    expect(value === 'g', `${variant}: ô ghi chú phải nhận phím vừa gõ`);
    if (variant === 'không memo') {
      expect(rendered === 4, `store không memo: gõ 1 phím lẽ ra render lại 4/4 dòng, thấy ${rendered}`);
    } else {
      expect(rendered === 1 && renders[TARGET] === 1, `store + memo: gõ 1 phím lẽ ra chỉ render lại 1/4 dòng, thấy ${rendered}`);
    }
    await act(async () => root.unmount());
  }
}

console.error = originalError;
for (const line of lines) console.log(line);

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-01 đạt kỳ vọng: key=index để state ở lại theo vị trí nên nằm nhầm dòng sau kéo-thả; key=Math.random() mount lại mọi dòng ở mỗi lần render và mất focus; băm nội dung trùng key khi hai dòng giống nhau và mount lại khi sửa nội dung; id gán lúc nhập giữ đúng state; khi ảo hóa, dòng ra khỏi khung nhìn bị gỡ nên state phải nâng lên store theo id; store ở cha làm mỗi phím gõ render lại mọi dòng, memo kèm props ổn định còn 1 dòng',
);
