// Repro react-29: prop drilling, composition qua children, Context và compound component.
// Render component thật bằng React 19 trên DOM của jsdom, dùng act, rồi đếm số lần mỗi tầng render.
// Phần 1 so ba cách đưa `user` xuống tầng thứ năm (Avatar):
//   drilling    : Page -> Sidebar -> Panel -> Profile -> Avatar, mỗi tầng nhận và chuyển tiếp prop user
//   composition : App tạo <Avatar user={user} /> rồi truyền qua children của các tầng bố cục
//   context     : UserProvider giữ state, nhận children; Avatar đọc useContext(UserContext)
// Hai thao tác: đổi user (state ở chủ sở hữu dữ liệu đổi) và Sidebar tự đổi state riêng (thu gọn).
// Phần 2: Avatar dùng context render ngoài provider thì nhận defaultValue (null).
// Phần 3: compound component Tabs làm bằng Children.map + cloneElement so với làm bằng context,
//         khi người dùng bọc Tab trong component của riêng họ.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1. Không cần mạng, tất định.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const {
  act,
  createContext,
  useContext,
  useState,
  Children,
  cloneElement,
  createElement: h,
} = React;

const LAYERS = ['Page', 'Sidebar', 'Panel', 'Profile', 'Avatar'];
const loi = [];
function kiem(dieuKien, thongBao) {
  if (!dieuKien) loi.push(thongBao);
}

function makeCounter() {
  return Object.fromEntries(LAYERS.map((k) => [k, 0]));
}
function reset(count) {
  for (const k of LAYERS) count[k] = 0;
}
function fmt(count) {
  return LAYERS.map((k) => `${k} ${count[k]}`).join(', ');
}

// ---------- Biến thể 1: prop drilling ----------
function buildDrilling(count, api) {
  function Avatar({ user }) {
    count.Avatar++;
    return h('span', { id: 'avatar' }, user.name);
  }
  function Profile({ user }) {
    count.Profile++;
    return h('div', null, h(Avatar, { user }));
  }
  function Panel({ user }) {
    count.Panel++;
    return h('section', null, h(Profile, { user }));
  }
  function Sidebar({ user }) {
    count.Sidebar++;
    const [open, setOpen] = useState(true);
    api.toggle = () => setOpen((o) => !o);
    return h('aside', { 'data-open': String(open) }, h(Panel, { user }));
  }
  function Page({ user }) {
    count.Page++;
    return h('main', null, h(Sidebar, { user }));
  }
  return function App() {
    const [user, setUser] = useState({ name: 'An' });
    api.setUser = setUser;
    return h(Page, { user });
  };
}

// ---------- Biến thể 2: composition, JSX đi qua children ----------
function buildComposition(count, api) {
  function Avatar({ user }) {
    count.Avatar++;
    return h('span', { id: 'avatar' }, user.name);
  }
  function Profile({ children }) {
    count.Profile++;
    return h('div', null, children);
  }
  function Panel({ children }) {
    count.Panel++;
    return h('section', null, children);
  }
  function Sidebar({ children }) {
    count.Sidebar++;
    const [open, setOpen] = useState(true);
    api.toggle = () => setOpen((o) => !o);
    return h('aside', { 'data-open': String(open) }, children);
  }
  function Page({ children }) {
    count.Page++;
    return h('main', null, children);
  }
  return function App() {
    const [user, setUser] = useState({ name: 'An' });
    api.setUser = setUser;
    return h(Page, null, h(Sidebar, null, h(Panel, null, h(Profile, null, h(Avatar, { user })))));
  };
}

// ---------- Biến thể 3: context, provider giữ state và nhận children ----------
function buildContext(count, api) {
  const UserContext = createContext(null);
  function UserProvider({ children }) {
    const [user, setUser] = useState({ name: 'An' });
    api.setUser = setUser;
    return h(UserContext, { value: user }, children);
  }
  function Avatar() {
    count.Avatar++;
    const user = useContext(UserContext);
    return h('span', { id: 'avatar' }, user.name);
  }
  function Profile() {
    count.Profile++;
    return h('div', null, h(Avatar));
  }
  function Panel() {
    count.Panel++;
    return h('section', null, h(Profile));
  }
  function Sidebar() {
    count.Sidebar++;
    const [open, setOpen] = useState(true);
    api.toggle = () => setOpen((o) => !o);
    return h('aside', { 'data-open': String(open) }, h(Panel));
  }
  function Page() {
    count.Page++;
    return h('main', null, h(Sidebar));
  }
  return function App() {
    return h(UserProvider, null, h(Page));
  };
}

// ---------- Biến thể 4: context nhưng component giữ state tự tạo cây (không nhận children) ----------
// Cùng các tầng như biến thể 3, chỉ khác: App giữ state user rồi tự tạo <Page /> bên trong provider.
// Khi user đổi, App render lại và tạo element Page mới, nên cả 5 tầng render lại dù chỉ Avatar đọc context.
function buildContextTuTaoCay(count, api) {
  const UserContext = createContext(null);
  function Avatar() {
    count.Avatar++;
    const user = useContext(UserContext);
    return h('span', { id: 'avatar' }, user.name);
  }
  function Profile() {
    count.Profile++;
    return h('div', null, h(Avatar));
  }
  function Panel() {
    count.Panel++;
    return h('section', null, h(Profile));
  }
  function Sidebar() {
    count.Sidebar++;
    const [open, setOpen] = useState(true);
    api.toggle = () => setOpen((o) => !o);
    return h('aside', { 'data-open': String(open) }, h(Panel));
  }
  function Page() {
    count.Page++;
    return h('main', null, h(Sidebar));
  }
  return function App() {
    const [user, setUser] = useState({ name: 'An' });
    api.setUser = setUser;
    return h(UserContext, { value: user }, h(Page));
  };
}

async function chay(ten, build) {
  const count = makeCounter();
  const api = {};
  const App = build(count, api);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(h(App)));
  const ketQua = {};

  reset(count);
  await act(async () => api.setUser({ name: 'Bình' }));
  ketQua.doiUser = { ...count };
  const ten1 = container.querySelector('#avatar').textContent;
  console.log(`[${ten}] đổi user        -> ${fmt(count)}; avatar = ${ten1}`);
  kiem(ten1 === 'Bình', `${ten}: avatar phải hiện "Bình" sau khi đổi user, thấy "${ten1}"`);

  reset(count);
  await act(async () => api.toggle());
  ketQua.toggle = { ...count };
  console.log(`[${ten}] Sidebar thu gọn -> ${fmt(count)}`);

  await act(async () => root.unmount());
  container.remove();
  return ketQua;
}

const tong = (c) => LAYERS.reduce((s, k) => s + c[k], 0);

// ---------- Phần 1 ----------
const drilling = await chay('drilling', buildDrilling);
kiem(tong(drilling.doiUser) === 5, `drilling: đổi user phải làm cả 5 tầng render, thấy ${tong(drilling.doiUser)}`);
kiem(
  tong(drilling.toggle) === 4 && drilling.toggle.Avatar === 1,
  `drilling: Sidebar thu gọn phải làm Sidebar, Panel, Profile, Avatar render (4), thấy ${fmt(drilling.toggle)}`,
);

const composition = await chay('composition', buildComposition);
kiem(
  tong(composition.doiUser) === 5,
  `composition: đổi user vẫn làm cả 5 tầng render vì App tạo mọi element, thấy ${tong(composition.doiUser)}`,
);
kiem(
  tong(composition.toggle) === 1 && composition.toggle.Sidebar === 1,
  `composition: Sidebar thu gọn chỉ được render Sidebar (children giữ nguyên), thấy ${fmt(composition.toggle)}`,
);

const context = await chay('context', buildContext);
kiem(
  tong(context.doiUser) === 1 && context.doiUser.Avatar === 1,
  `context: đổi user chỉ được render Avatar, thấy ${fmt(context.doiUser)}`,
);
kiem(
  tong(context.toggle) === 4 && context.toggle.Avatar === 1,
  `context: Sidebar thu gọn làm Sidebar, Panel, Profile, Avatar render (4), thấy ${fmt(context.toggle)}`,
);

const contextTuTao = await chay('context tự tạo cây', buildContextTuTaoCay);
kiem(
  tong(contextTuTao.doiUser) === 5,
  `context tự tạo cây: đổi user phải làm cả 5 tầng render vì App tạo lại Page, thấy ${fmt(contextTuTao.doiUser)}`,
);

// ---------- Phần 2: dùng context ngoài provider ----------
{
  const UserContext = createContext(null);
  let nhanDuoc = 'chưa đọc';
  function AvatarKhongProvider() {
    nhanDuoc = useContext(UserContext);
    return h('span', null, nhanDuoc === null ? '(không có user)' : nhanDuoc.name);
  }
  function useUser() {
    const user = useContext(UserContext);
    if (user === null) throw new Error('useUser phải nằm trong <UserProvider>');
    return user;
  }
  function AvatarCoKiem() {
    const user = useUser();
    return h('span', null, user.name);
  }
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(h(AvatarKhongProvider)));
  console.log(`[ngoài provider] useContext trả về: ${JSON.stringify(nhanDuoc)}`);
  kiem(nhanDuoc === null, `ngoài provider: useContext phải trả về defaultValue null, thấy ${JSON.stringify(nhanDuoc)}`);
  await act(async () => root.unmount());

  // act ném lại lỗi render không có Error Boundary nào bắt, nên bắt bằng try/catch quanh act.
  let loiBat = null;
  const root2 = createRoot(document.createElement('div'));
  try {
    await act(async () => root2.render(h(AvatarCoKiem)));
  } catch (err) {
    loiBat = err;
  }
  console.log(`[ngoài provider] hook useUser có kiểm: ${loiBat ? loiBat.message : 'không ném lỗi'}`);
  kiem(
    loiBat && loiBat.message === 'useUser phải nằm trong <UserProvider>',
    'ngoài provider: useUser có kiểm phải ném lỗi rõ ràng',
  );
  await act(async () => root2.unmount());
}

// ---------- Phần 3: compound component Tabs ----------
async function demTabChon(TabsImpl, TabImpl) {
  // Người dùng bọc Tab trong component riêng để thêm icon: IconTab không biết gì về prop được bơm vào.
  function IconTab({ id, label }) {
    return h(TabImpl, { id, label: `★ ${label}` });
  }
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () =>
    root.render(
      h(
        TabsImpl,
        { defaultId: 'b' },
        h(TabImpl, { id: 'a', label: 'Tổng quan' }),
        h(IconTab, { id: 'b', label: 'Hóa đơn' }),
      ),
    ),
  );
  const chon = [...container.querySelectorAll('[role="tab"][aria-selected="true"]')].map((n) => n.textContent);
  await act(async () => root.unmount());
  return { chon };
}

// Cách 1: Tabs bơm prop vào con trực tiếp bằng Children.map + cloneElement.
function TabsClone({ defaultId, children }) {
  const [active, setActive] = useState(defaultId);
  return h(
    'div',
    { role: 'tablist' },
    Children.map(children, (child) =>
      cloneElement(child, { selected: child.props.id === active, onSelect: () => setActive(child.props.id) }),
    ),
  );
}
function TabClone({ label, selected, onSelect }) {
  return h('button', { role: 'tab', 'aria-selected': String(Boolean(selected)), onClick: onSelect }, label);
}

// Cách 2: Tabs cung cấp state qua context, Tab tự đọc.
const TabsContext = createContext(null);
function TabsCtx({ defaultId, children }) {
  const [active, setActive] = useState(defaultId);
  return h(TabsContext, { value: { active, setActive } }, h('div', { role: 'tablist' }, children));
}
function TabCtx({ id, label }) {
  const { active, setActive } = useContext(TabsContext);
  return h('button', { role: 'tab', 'aria-selected': String(active === id), onClick: () => setActive(id) }, label);
}

const clone = await demTabChon(TabsClone, TabClone);
console.log(`[tabs cloneElement] tab đang chọn (mặc định b): ${JSON.stringify(clone.chon)}`);
kiem(
  clone.chon.length === 0,
  `tabs cloneElement: tab bọc trong IconTab mất prop selected nên không tab nào được chọn, thấy ${JSON.stringify(clone.chon)}`,
);
const ctx = await demTabChon(TabsCtx, TabCtx);
console.log(`[tabs context]      tab đang chọn (mặc định b): ${JSON.stringify(ctx.chon)}`);
kiem(
  ctx.chon.length === 1 && ctx.chon[0] === '★ Hóa đơn',
  `tabs context: tab "★ Hóa đơn" phải được chọn, thấy ${JSON.stringify(ctx.chon)}`,
);

if (loi.length > 0) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-29 đạt kỳ vọng: drilling và composition đều render lại 5/5 tầng khi chủ dữ liệu đổi user; ' +
    'composition giữ nguyên children khi Sidebar tự đổi state (1 tầng); context có provider nhận children chỉ render Avatar (1/5), còn provider tự tạo cây thì 5/5; ' +
    'ngoài provider useContext trả về defaultValue null; Tabs bằng cloneElement hỏng khi Tab bị bọc, Tabs bằng context vẫn đúng',
);
