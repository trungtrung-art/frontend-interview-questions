// Repro react-28: test bám chi tiết cài đặt vỡ khi refactor, test theo hành vi thì không; và cảnh báo act.
// Render component thật bằng React 19 + React Testing Library + user-event trên DOM của jsdom.
//
// Phần A (độ bền của test):
//   v1 : component dùng custom hook hooks.useUsers (fetch trong effect), class CSS user-list/user-item
//   v2 : refactor không đổi hành vi: bỏ custom hook, fetch trong handler submit + useReducer, đổi class
//   v3 : giống v1 nhưng hook có lỗi: gửi ?name= thay vì ?q= (máy chủ bỏ qua, trả về mọi người dùng)
//   T1 "mock hook" : thay hooks.useUsers bằng stub, đếm .user-item bằng querySelectorAll
//   T2 "hành vi"   : stub ở tầng request (fetch), gõ và bấm bằng user-event, truy vấn theo role và label
//   Kỳ vọng: T1 đạt v1, vỡ v2 (âm tính giả), vẫn đạt v3 (dương tính giả). T2 đạt v1, v2 và bắt được lỗi v3.
//
// Phần B (act):
//   B1 : RTL tự đặt IS_REACT_ACT_ENVIRONMENT = true khi được import
//   B2 : dispatchEvent thô ngoài act -> React in "not wrapped in act"; fireEvent của RTL thì không
//   B3 : test kết thúc khi fetch chưa xong, fetch xong sau đó -> cảnh báo act
//   B4 : cùng luồng nhưng await findAllByRole -> không cảnh báo
//
// Tự kiểm tra: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1. Không cần mạng, tất định.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
for (const key of [
  'window', 'document', 'Node', 'Element', 'HTMLElement', 'HTMLInputElement', 'HTMLButtonElement',
  'HTMLFormElement', 'Event', 'MouseEvent', 'KeyboardEvent', 'InputEvent', 'FocusEvent', 'PointerEvent',
  'MutationObserver', 'getComputedStyle', 'DocumentFragment', 'NodeFilter', 'DataTransfer', 'FileList',
]) {
  if (dom.window[key] !== undefined) {
    Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true });
  }
}
// Không tự đặt IS_REACT_ACT_ENVIRONMENT: phần B1 kiểm tra RTL đặt sẵn.
// Giả lập test runner có biến toàn cục beforeAll/afterAll/afterEach (như Jest, hay Vitest với globals: true).
// RTL chỉ đăng ký hook khi các hàm này có sẵn lúc import.
const runnerHooks = { beforeAll: [], afterAll: [], afterEach: [] };
for (const name of Object.keys(runnerHooks)) {
  globalThis[name] = (fn) => runnerHooks[name].push(fn);
}

// Gom console.error để đếm cảnh báo act, không in ra.
const errors = [];
const realError = console.error;
console.error = (...args) => {
  const [fmt, ...rest] = args.map(String);
  errors.push(rest.reduce((acc, a) => acc.replace('%s', a), fmt));
};
const actWarnings = () => errors.filter((e) => e.includes('not wrapped in act')).length;

const React = await import('react');
const RTL = await import('@testing-library/react');
const { default: userEvent } = await import('@testing-library/user-event');
const { useState, useEffect, useReducer, createElement: h } = React;
const { render, screen, cleanup, fireEvent } = RTL;
const envBeforeRunner = globalThis.IS_REACT_ACT_ENVIRONMENT;
const hookCounts = Object.fromEntries(Object.entries(runnerHooks).map(([k, v]) => [k, v.length]));
for (const fn of runnerHooks.beforeAll) fn(); // runner chạy beforeAll trước test đầu tiên

const failures = [];
function check(cond, msg) {
  if (!cond) failures.push(msg);
}
const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() {
  for (let i = 0; i < 5; i++) await tick();
}

// ---------- "Máy chủ" ở tầng request ----------
const USERS = [
  { id: 1, name: 'An Nguyễn' },
  { id: 2, name: 'Bình Trần' },
  { id: 3, name: 'Lan Anh' },
];
const requests = [];
function installServer({ deferred = null } = {}) {
  requests.length = 0;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input), 'http://localhost');
    requests.push(url.pathname + url.search);
    if (deferred) await deferred.promise;
    const q = url.searchParams.get('q');
    const data = q == null ? USERS : USERS.filter((u) => u.name.toLowerCase().includes(q.toLowerCase()));
    return new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
  };
}
function blockNetwork() {
  globalThis.fetch = async () => {
    throw new Error('mạng bị chặn trong test này');
  };
}
function makeDeferred() {
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
}

// ---------- Ba phiên bản component ----------
function makeV1({ paramName = 'q' } = {}) {
  function useUsers(query) {
    const [state, setState] = useState({ users: [], loading: false });
    useEffect(() => {
      if (query == null) return;
      let cancelled = false;
      setState((s) => ({ ...s, loading: true }));
      fetch(`/api/users?${paramName}=${encodeURIComponent(query)}`)
        .then((r) => r.json())
        .then((users) => {
          if (!cancelled) setState({ users, loading: false });
        });
      return () => {
        cancelled = true;
      };
    }, [query]);
    return state;
  }
  const hooks = { useUsers };
  function UserSearch() {
    const [text, setText] = useState('');
    const [query, setQuery] = useState(null);
    const { users, loading } = hooks.useUsers(query);
    return h(
      'div',
      null,
      h(
        'form',
        { onSubmit: (e) => { e.preventDefault(); setQuery(text); } },
        h('label', null, 'Tên người dùng', h('input', { value: text, onChange: (e) => setText(e.target.value) })),
        h('button', { type: 'submit' }, 'Tìm'),
      ),
      loading ? h('p', { role: 'status' }, 'Đang tải…') : null,
      h('ul', { className: 'user-list', 'aria-label': 'Kết quả' },
        users.map((u) => h('li', { key: u.id, className: 'user-item' }, u.name))),
    );
  }
  return { UserSearch, hooks };
}

function makeV2() {
  function reducer(state, action) {
    switch (action.type) {
      case 'start': return { ...state, loading: true };
      case 'done': return { users: action.users, loading: false };
      default: return state;
    }
  }
  function UserSearch() {
    const [text, setText] = useState('');
    const [state, dispatch] = useReducer(reducer, { users: [], loading: false });
    async function onSubmit(e) {
      e.preventDefault();
      dispatch({ type: 'start' });
      const res = await fetch(`/api/users?q=${encodeURIComponent(text)}`);
      dispatch({ type: 'done', users: await res.json() });
    }
    return h(
      'div',
      null,
      h(
        'form',
        { onSubmit },
        h('label', null, 'Tên người dùng', h('input', { value: text, onChange: (e) => setText(e.target.value) })),
        h('button', { type: 'submit' }, 'Tìm'),
      ),
      state.loading ? h('p', { role: 'status' }, 'Đang tải…') : null,
      h('ul', { className: 'results', 'aria-label': 'Kết quả' },
        state.users.map((u) => h('li', { key: u.id, className: 'row' }, u.name))),
    );
  }
  return { UserSearch, hooks: {} };
}

const VERSIONS = {
  v1: () => makeV1(),
  v2: () => makeV2(),
  v3: () => makeV1({ paramName: 'name' }),
};

// ---------- T1: mock hook + đếm class CSS ----------
async function testMockHook(build) {
  const { UserSearch, hooks } = build();
  blockNetwork();
  // Tương đương jest.mock('./useUsers'): chỉ ăn khi component còn gọi đúng hook này.
  hooks.useUsers = () => ({ users: [{ id: 1, name: 'An Nguyễn' }], loading: false });
  const { container } = render(h(UserSearch));
  const ok = container.querySelectorAll('.user-item').length === 1;
  cleanup();
  return ok;
}

// ---------- T2: stub tầng request + truy vấn theo role/label ----------
async function testBehavior(build) {
  const { UserSearch } = build();
  installServer();
  const user = userEvent.setup({ document });
  render(h(UserSearch));
  await user.type(screen.getByLabelText('Tên người dùng'), 'an');
  await user.click(screen.getByRole('button', { name: 'Tìm' }));
  let names = [];
  try {
    const list = await screen.findByRole('list', { name: 'Kết quả' });
    await RTL.waitFor(() => {
      if (list.querySelectorAll('li').length === 0) throw new Error('chưa có kết quả');
    });
    names = screen.getAllByRole('listitem').map((li) => li.textContent);
  } catch {
    names = [];
  }
  cleanup();
  return names.join(', ') === 'An Nguyễn, Lan Anh';
}

console.log('--- Phần A: test vỡ khi refactor ---');
const table = {};
for (const [name, build] of Object.entries(VERSIONS)) {
  const t1 = await testMockHook(build);
  const t2 = await testBehavior(build);
  table[name] = { t1, t2 };
  console.log(`[${name}] T1 mock hook + class CSS: ${t1 ? 'đạt' : 'VỠ'} | T2 hành vi (role, label, stub request): ${t2 ? 'đạt' : 'VỠ'}`);
}
check(table.v1.t1 && table.v1.t2, 'v1: cả T1 và T2 phải đạt');
check(!table.v2.t1, 'v2 (refactor không đổi hành vi): T1 phải vỡ (âm tính giả)');
check(table.v2.t2, 'v2: T2 phải vẫn đạt sau refactor');
check(table.v3.t1, 'v3 (có lỗi gửi sai tham số): T1 phải vẫn đạt (dương tính giả)');
check(!table.v3.t2, 'v3: T2 phải bắt được lỗi');

console.log('--- Phần B: act ---');
// B1
const envSet = globalThis.IS_REACT_ACT_ENVIRONMENT === true;
console.log(
  `[B1] RTL đăng ký hook của runner: beforeAll ${hookCounts.beforeAll}, afterAll ${hookCounts.afterAll}, afterEach ${hookCounts.afterEach}` +
    ` | IS_REACT_ACT_ENVIRONMENT trước beforeAll = ${envBeforeRunner}, sau beforeAll = ${globalThis.IS_REACT_ACT_ENVIRONMENT}`,
);
check(envBeforeRunner !== true, 'B1: trước khi runner chạy beforeAll, IS_REACT_ACT_ENVIRONMENT chưa được đặt');
check(hookCounts.beforeAll >= 1 && hookCounts.afterEach >= 1, 'B1: RTL phải đăng ký beforeAll và afterEach (cleanup) khi runner có biến toàn cục');
check(envSet, 'B1: beforeAll của RTL phải đặt IS_REACT_ACT_ENVIRONMENT = true');

// B2: dispatchEvent thô so với fireEvent của RTL
function Counter() {
  const [n, setN] = useState(0);
  return h('button', { onClick: () => setN((x) => x + 1) }, `Đã bấm ${n}`);
}
{
  errors.length = 0;
  render(h(Counter));
  const btn = screen.getByRole('button');
  btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  const rawText = btn.textContent;
  await settle();
  const rawWarn = actWarnings();
  cleanup();

  errors.length = 0;
  render(h(Counter));
  const btn2 = screen.getByRole('button');
  fireEvent.click(btn2);
  const rtlText = btn2.textContent;
  await settle();
  const rtlWarn = actWarnings();
  cleanup();
  console.log(`[B2] dispatchEvent thô: ngay sau click thấy "${rawText}", cảnh báo act = ${rawWarn}`);
  console.log(`[B2] fireEvent của RTL: ngay sau click thấy "${rtlText}", cảnh báo act = ${rtlWarn}`);
  check(rawWarn >= 1, 'B2: dispatchEvent ngoài act phải sinh cảnh báo act');
  check(rtlWarn === 0, 'B2: fireEvent của RTL không được sinh cảnh báo act');
  check(rtlText === 'Đã bấm 1', 'B2: sau fireEvent của RTL, DOM phải cập nhật ngay');
}

// B3: test kết thúc trước khi fetch xong
{
  errors.length = 0;
  const { UserSearch } = makeV1();
  const deferred = makeDeferred();
  installServer({ deferred });
  const user = userEvent.setup({ document });
  render(h(UserSearch));
  await user.type(screen.getByLabelText('Tên người dùng'), 'an');
  await user.click(screen.getByRole('button', { name: 'Tìm' }));
  const sawLoading = screen.queryByRole('status') !== null;
  // "Test" kết thúc ở đây. Sau đó mạng mới trả về.
  deferred.resolve();
  await settle();
  const w = actWarnings();
  const sample = errors.find((e) => e.includes('not wrapped in act')) ?? '';
  console.log(`[B3] test dừng ở "Đang tải…" (${sawLoading}), fetch xong sau đó: cảnh báo act = ${w}`);
  if (sample) console.log(`     ${sample.split('\n')[0].replace('%s', 'UserSearch')}`);
  check(sawLoading, 'B3: phải thấy trạng thái đang tải');
  check(w >= 1, 'B3: cập nhật sau khi test kết thúc phải sinh cảnh báo act');
  cleanup();
}

// B4: cùng luồng nhưng chờ kết quả bằng findAllByRole
{
  errors.length = 0;
  const { UserSearch } = makeV1();
  const deferred = makeDeferred();
  installServer({ deferred });
  const user = userEvent.setup({ document });
  render(h(UserSearch));
  await user.type(screen.getByLabelText('Tên người dùng'), 'an');
  await user.click(screen.getByRole('button', { name: 'Tìm' }));
  setTimeout(() => deferred.resolve(), 20);
  const items = await screen.findAllByRole('listitem');
  await settle();
  const w = actWarnings();
  console.log(`[B4] await findAllByRole: thấy ${items.length} mục, cảnh báo act = ${w}`);
  check(items.length === 2, 'B4: phải thấy 2 kết quả');
  check(w === 0, 'B4: chờ bằng findAllByRole không được sinh cảnh báo act');
  cleanup();
}

console.error = realError;
if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-28 đạt kỳ vọng: test mock hook và đếm class vỡ khi refactor không đổi hành vi và bỏ lọt lỗi gửi sai tham số; test theo role, label với stub ở tầng request đứng vững qua refactor và bắt được lỗi; RTL tự bọc act, cảnh báo act xuất hiện khi cập nhật xảy ra sau lúc test đã dừng chờ',
);
process.exit(0);
