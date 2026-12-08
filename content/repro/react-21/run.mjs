// Repro react-21: một Context ôm user, theme và giỏ hàng làm component không liên quan render lại.
// Render component thật bằng React 19 trên DOM của jsdom, đếm số lần mỗi component consumer render
// sau hai thao tác: đổi route (state của gốc đổi, dữ liệu trong context không đổi) và thêm món vào giỏ.
// Bốn biến thể:
//   inline     : một context, value là object viết inline  -> đổi tham chiếu mỗi lần gốc render
//   memo-value : một context, value bọc useMemo + useCallback
//   split      : tách UserContext, ThemeContext, CartContext, CartActionsContext
//   store      : store ngoài + useSyncExternalStore, mỗi component chỉ lấy đúng lát dữ liệu cần
// Mọi consumer đều bọc memo và không nhận prop, nên nếu chúng render lại thì lý do duy nhất là context/store.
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
  useMemo,
  useCallback,
  useSyncExternalStore,
  memo,
  createElement: h,
} = React;

const CONSUMERS = ['UserMenu', 'ThemeSwitch', 'CartBadge', 'AddButton'];

function makeCounter() {
  return { UserMenu: 0, ThemeSwitch: 0, CartBadge: 0, AddButton: 0, Page: 0 };
}

// Layout nhận route, render Page (phụ thuộc route thật) và bốn consumer bọc memo, không prop.
function makeLayout(count, consumers) {
  const Page = ({ route }) => {
    count.Page++;
    return h('main', null, `trang ${route}`);
  };
  return memo(function Layout({ route }) {
    return h(
      'div',
      null,
      h(Page, { route }),
      h(consumers.UserMenu),
      h(consumers.ThemeSwitch),
      h(consumers.CartBadge),
      h(consumers.AddButton),
    );
  });
}

// ---------- Biến thể dùng một context duy nhất ----------
function buildSingleContext(variant, count, api) {
  const AppContext = createContext(null);
  const consumers = {
    UserMenu: memo(function UserMenu() {
      count.UserMenu++;
      const { user } = useContext(AppContext);
      return h('span', null, user.name);
    }),
    ThemeSwitch: memo(function ThemeSwitch() {
      count.ThemeSwitch++;
      const { theme } = useContext(AppContext);
      return h('span', null, theme);
    }),
    CartBadge: memo(function CartBadge() {
      count.CartBadge++;
      const { cart } = useContext(AppContext);
      return h('span', { id: 'badge' }, String(cart.length));
    }),
    AddButton: memo(function AddButton() {
      count.AddButton++;
      const { addToCart } = useContext(AppContext);
      api.add = () => addToCart('sku-1');
      return h('button', null, 'Thêm');
    }),
  };
  const Layout = makeLayout(count, consumers);

  return function Root() {
    const [route, setRoute] = useState(1);
    const [user] = useState({ name: 'An' });
    const [theme] = useState('light');
    const [cart, setCart] = useState([]);
    api.navigate = () => setRoute((r) => r + 1);

    let value;
    if (variant === 'inline') {
      // Object và function mới sau MỖI lần Root render, kể cả khi chỉ route đổi.
      value = { user, theme, cart, addToCart: (sku) => setCart((c) => [...c, sku]) };
    } else {
      const addToCart = useCallback((sku) => setCart((c) => [...c, sku]), []);
      value = useMemo(() => ({ user, theme, cart, addToCart }), [user, theme, cart, addToCart]);
    }
    return h(AppContext, { value }, h(Layout, { route }));
  };
}

// ---------- Biến thể tách context theo thứ dữ liệu ----------
function buildSplitContext(count, api) {
  const UserContext = createContext(null);
  const ThemeContext = createContext(null);
  const CartContext = createContext(null);
  const CartActionsContext = createContext(null);
  const consumers = {
    UserMenu: memo(function UserMenu() {
      count.UserMenu++;
      const user = useContext(UserContext);
      return h('span', null, user.name);
    }),
    ThemeSwitch: memo(function ThemeSwitch() {
      count.ThemeSwitch++;
      const theme = useContext(ThemeContext);
      return h('span', null, theme);
    }),
    CartBadge: memo(function CartBadge() {
      count.CartBadge++;
      const cart = useContext(CartContext);
      return h('span', { id: 'badge' }, String(cart.length));
    }),
    AddButton: memo(function AddButton() {
      count.AddButton++;
      const { addToCart } = useContext(CartActionsContext);
      api.add = () => addToCart('sku-1');
      return h('button', null, 'Thêm');
    }),
  };
  const Layout = makeLayout(count, consumers);

  return function Root() {
    const [route, setRoute] = useState(1);
    const [user] = useState({ name: 'An' });
    const [theme] = useState('light');
    const [cart, setCart] = useState([]);
    api.navigate = () => setRoute((r) => r + 1);
    // Context hành động chỉ chứa hàm ổn định: updater function nên không phụ thuộc cart.
    const actions = useMemo(() => ({ addToCart: (sku) => setCart((c) => [...c, sku]) }), []);
    return h(
      UserContext,
      { value: user },
      h(
        ThemeContext,
        { value: theme },
        h(CartActionsContext, { value: actions }, h(CartContext, { value: cart }, h(Layout, { route }))),
      ),
    );
  };
}

// ---------- Biến thể store ngoài + useSyncExternalStore ----------
function createStore(initial) {
  let state = initial;
  const listeners = new Set();
  return {
    getState: () => state,
    setState(updater) {
      state = { ...state, ...updater(state) };
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function buildStore(count, api) {
  const store = createStore({ user: { name: 'An' }, theme: 'light', cart: [] });
  const addToCart = (sku) => store.setState((s) => ({ cart: [...s.cart, sku] }));
  // getSnapshot trả về đúng lát dữ liệu; lát không đổi thì tham chiếu không đổi nên React bỏ qua.
  const useSlice = (pick) => useSyncExternalStore(store.subscribe, () => pick(store.getState()));
  const consumers = {
    UserMenu: memo(function UserMenu() {
      count.UserMenu++;
      const user = useSlice((s) => s.user);
      return h('span', null, user.name);
    }),
    ThemeSwitch: memo(function ThemeSwitch() {
      count.ThemeSwitch++;
      const theme = useSlice((s) => s.theme);
      return h('span', null, theme);
    }),
    CartBadge: memo(function CartBadge() {
      count.CartBadge++;
      const cartLength = useSlice((s) => s.cart.length);
      return h('span', { id: 'badge' }, String(cartLength));
    }),
    AddButton: memo(function AddButton() {
      count.AddButton++;
      // Chỉ cần hành động, không đăng ký nghe store.
      api.add = () => addToCart('sku-1');
      return h('button', null, 'Thêm');
    }),
  };
  const Layout = makeLayout(count, consumers);

  return function Root() {
    const [route, setRoute] = useState(1);
    api.navigate = () => setRoute((r) => r + 1);
    return h(Layout, { route });
  };
}

async function scenario(variant) {
  const count = makeCounter();
  const api = {};
  const Root =
    variant === 'split'
      ? buildSplitContext(count, api)
      : variant === 'store'
        ? buildStore(count, api)
        : buildSingleContext(variant, count, api);

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(h(Root)));

  const snapshot = () => ({ ...count });
  const diff = (before) => Object.fromEntries(Object.keys(count).map((k) => [k, count[k] - before[k]]));

  let before = snapshot();
  await act(async () => api.navigate());
  const afterRoute = diff(before);

  before = snapshot();
  await act(async () => api.add());
  const afterAdd = diff(before);
  const badge = container.querySelector('#badge').textContent;

  await act(async () => root.unmount());
  container.remove();
  return { afterRoute, afterAdd, badge };
}

const fmt = (d) => CONSUMERS.map((k) => `${k} ${d[k]}`).join(', ') + ` | Page ${d.Page}`;
const sum = (d) => CONSUMERS.reduce((n, k) => n + d[k], 0);

const failures = [];
function expect(cond, msg) {
  if (!cond) failures.push(msg);
}

const results = {};
for (const variant of ['inline', 'memo-value', 'split', 'store']) {
  const r = await scenario(variant);
  results[variant] = r;
  console.log(`[${variant}] đổi route   -> ${fmt(r.afterRoute)} (consumer render: ${sum(r.afterRoute)}/4)`);
  console.log(`[${variant}] thêm vào giỏ -> ${fmt(r.afterAdd)} (consumer render: ${sum(r.afterAdd)}/4); badge = ${r.badge}`);
}

// Kỳ vọng chung: Page render đúng 1 lần khi đổi route, 0 lần khi thêm vào giỏ; badge cập nhật thành 1.
for (const [variant, r] of Object.entries(results)) {
  expect(r.afterRoute.Page === 1, `${variant}: Page phải render 1 lần khi đổi route, thấy ${r.afterRoute.Page}`);
  expect(r.afterAdd.Page === 0, `${variant}: Page không được render khi thêm vào giỏ, thấy ${r.afterAdd.Page}`);
  expect(r.badge === '1', `${variant}: badge phải hiện 1 sau khi thêm, thấy ${r.badge}`);
}

// inline: memo không chặn được context; value mới mỗi lần Root render nên cả 4 consumer render ở cả hai thao tác.
expect(sum(results.inline.afterRoute) === 4, `inline: đổi route phải làm 4 consumer render, thấy ${sum(results.inline.afterRoute)}`);
expect(sum(results.inline.afterAdd) === 4, `inline: thêm vào giỏ phải làm 4 consumer render, thấy ${sum(results.inline.afterAdd)}`);

// memo-value: đổi route không còn render consumer, nhưng thêm vào giỏ vẫn render cả 4 (value thật sự đổi).
expect(sum(results['memo-value'].afterRoute) === 0, `memo-value: đổi route phải làm 0 consumer render, thấy ${sum(results['memo-value'].afterRoute)}`);
expect(sum(results['memo-value'].afterAdd) === 4, `memo-value: thêm vào giỏ vẫn phải làm 4 consumer render, thấy ${sum(results['memo-value'].afterAdd)}`);

// split và store: đổi route 0, thêm vào giỏ chỉ CartBadge render.
for (const variant of ['split', 'store']) {
  const r = results[variant];
  expect(sum(r.afterRoute) === 0, `${variant}: đổi route phải làm 0 consumer render, thấy ${sum(r.afterRoute)}`);
  expect(
    r.afterAdd.CartBadge === 1 && sum(r.afterAdd) === 1,
    `${variant}: thêm vào giỏ chỉ được render CartBadge (1/4), thấy ${fmt(r.afterAdd)}`,
  );
}

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-21 đạt kỳ vọng: value inline làm mọi consumer render lại dù đã memo; useMemo value chỉ cứu trường hợp gốc render mà dữ liệu không đổi; tách context hoặc store ngoài có chọn lát dữ liệu thì thêm vào giỏ chỉ render CartBadge',
);
