// Repro react-04: memo vẫn render lại khi cha truyền object style và hàm onSelect viết inline.
// Render component thật bằng React 19 trên DOM của jsdom. Cha có ô tìm kiếm, mỗi lần gõ là một
// lần cha cập nhật state. Repro đếm số lần ProductList và các dòng render lại, và ghi prop nào
// đổi tham chiếu (so bằng Object.is, giống phép so mặc định của memo).
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
// Không cần mạng, không đo thời gian: chỉ đếm số lần render, nên kết quả tất định.
import { JSDOM } from 'jsdom';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, memo, useState, useMemo, useCallback, useContext, useRef, useLayoutEffect, createContext, createElement: h } = React;

const SO_DONG = 300;
const SO_LAN_GO = 3;
const ITEMS = Array.from({ length: SO_DONG }, (_, i) => ({ id: i + 1, name: `Sản phẩm ${i + 1}` }));
const STYLE_CO_DINH = { padding: 8 };

const loi = [];
function kiem(dieuKien, thongBao) {
  if (!dieuKien) loi.push(thongBao);
}

// ---------- Bộ đếm ----------
function taoBoDem() {
  return { list: 0, rows: 0, doiProp: [], prev: null, querySeen: [] };
}

// Ghi prop nào đổi tham chiếu so với lần render trước (giống mục "Props changed" của DevTools).
function ghiDoiProp(dem, props) {
  if (dem.prev) {
    const keys = Object.keys(props).filter((k) => !Object.is(props[k], dem.prev[k]));
    dem.doiProp.push(keys.sort().join(','));
  }
  dem.prev = props;
}

function Row({ item, onSelect, dem }) {
  dem.rows++;
  return h('li', null, h('button', { 'data-id': item.id, onClick: () => onSelect(item.id) }, item.name));
}

function ListBody(props, dem) {
  dem.list++;
  ghiDoiProp(dem, props);
  const { items, style, onSelect } = props;
  return h(
    'ul',
    { style },
    items.map((item) => h(Row, { key: item.id, item, onSelect, dem })),
  );
}

// ---------- Hàm dựng kịch bản ----------
async function chay(ten, Page, dem, sauKhiGo) {
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  const ctl = {};
  await act(async () => root.render(h(Page, { ctl })));
  const listSauMount = dem.list;
  for (const ch of 'abc'.slice(0, SO_LAN_GO)) {
    await act(async () => ctl.go(ch));
  }
  if (sauKhiGo) await sauKhiGo(container, ctl);
  await act(async () => root.unmount());
  container.remove();
  const renderLai = dem.list - listSauMount;
  const doi = [...new Set(dem.doiProp)].filter(Boolean).join(' | ') || '(không)';
  console.log(
    `[${ten}] component con render khi mount: ${listSauMount}, render lại sau ${SO_LAN_GO} lần gõ: ${renderLai}; ` +
      `tổng lượt render dòng: ${dem.rows}; prop đổi tham chiếu: ${doi}`,
  );
  return { renderLai, rows: dem.rows, doi };
}

function dungGo(setQuery) {
  // Gõ thêm một ký tự vào ô tìm kiếm: cha cập nhật state.
  return (ch) => setQuery((q) => q + ch);
}

// 1) memo + style và onSelect inline (đúng đề bài).
const demInline = taoBoDem();
const ListInline = memo((p) => ListBody(p, demInline));
function PageInline({ ctl }) {
  const [query, setQuery] = useState('');
  const [, setSelected] = useState(null);
  ctl.go = dungGo(setQuery);
  return h(
    'div',
    null,
    h('input', { value: query, readOnly: true }),
    h(ListInline, { items: ITEMS, style: { padding: 8 }, onSelect: (id) => setSelected(id) }),
  );
}

// 2) Chỉ bọc onSelect bằng useCallback, style vẫn inline.
const demChiCb = taoBoDem();
const ListChiCb = memo((p) => ListBody(p, demChiCb));
function PageChiCb({ ctl }) {
  const [query, setQuery] = useState('');
  const [, setSelected] = useState(null);
  ctl.go = dungGo(setQuery);
  const onSelect = useCallback((id) => setSelected(id), []);
  return h('div', null, h('input', { value: query, readOnly: true }), h(ListChiCb, { items: ITEMS, style: { padding: 8 }, onSelect }));
}

// 3) memo + useMemo cho style + useCallback cho onSelect.
const demDu = taoBoDem();
const ListDu = memo((p) => ListBody(p, demDu));
function PageDu({ ctl }) {
  const [query, setQuery] = useState('');
  const [, setSelected] = useState(null);
  ctl.go = dungGo(setQuery);
  const style = useMemo(() => ({ padding: 8 }), []);
  const onSelect = useCallback((id) => setSelected(id), []);
  return h('div', null, h('input', { value: query, readOnly: true }), h(ListDu, { items: ITEMS, style, onSelect }));
}

// 4) Bẫy: arePropsEqual tự viết bỏ qua hàm. Không render lại, nhưng onSelect đọc query cũ.
const demBoHam = taoBoDem();
const ListBoHam = memo(
  (p) => ListBody(p, demBoHam),
  (prev, next) => prev.items === next.items && prev.style === next.style, // bỏ qua onSelect
);
function PageBoHam({ ctl }) {
  const [query, setQuery] = useState('');
  ctl.go = dungGo(setQuery);
  return h(
    'div',
    null,
    h('input', { value: query, readOnly: true }),
    h(ListBoHam, {
      items: ITEMS,
      style: STYLE_CO_DINH,
      // onSelect gửi analytics kèm từ khóa đang tìm.
      onSelect: (id) => demBoHam.querySeen.push({ id, query }),
    }),
  );
}

// 4b) Cùng onSelect inline đọc query nhưng dùng phép so mặc định: dòng bấm thấy query mới.
const demSoMacDinh = taoBoDem();
const ListSoMacDinh = memo((p) => ListBody(p, demSoMacDinh));
function PageSoMacDinh({ ctl }) {
  const [query, setQuery] = useState('');
  ctl.go = dungGo(setQuery);
  return h(
    'div',
    null,
    h('input', { value: query, readOnly: true }),
    h(ListSoMacDinh, { items: ITEMS, style: STYLE_CO_DINH, onSelect: (id) => demSoMacDinh.querySeen.push({ id, query }) }),
  );
}

// 4c) useCallback đúng dependency [query]: không đọc state cũ, nhưng query đổi mỗi lần gõ nên hàm vẫn mới.
const demCbQuery = taoBoDem();
const ListCbQuery = memo((p) => ListBody(p, demCbQuery));
function PageCbQuery({ ctl }) {
  const [query, setQuery] = useState('');
  ctl.go = dungGo(setQuery);
  const onSelect = useCallback((id) => demCbQuery.querySeen.push({ id, query }), [query]);
  return h('div', null, h('input', { value: query, readOnly: true }), h(ListCbQuery, { items: ITEMS, style: STYLE_CO_DINH, onSelect }));
}

// 4d) Ref giữ query mới nhất, cập nhật sau commit (không ghi ref trong render); onSelect ổn định.
const demRef = taoBoDem();
const ListRef = memo((p) => ListBody(p, demRef));
function PageRef({ ctl }) {
  const [query, setQuery] = useState('');
  ctl.go = dungGo(setQuery);
  const queryRef = useRef(query);
  useLayoutEffect(() => {
    queryRef.current = query;
  }, [query]);
  const onSelect = useCallback((id) => demRef.querySeen.push({ id, query: queryRef.current }), []);
  return h('div', null, h('input', { value: query, readOnly: true }), h(ListRef, { items: ITEMS, style: STYLE_CO_DINH, onSelect }));
}

async function bamDong5(container) {
  const btn = container.querySelector('button[data-id="5"]');
  await act(async () => btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
}

// 5) Tách state xuống: ô tìm kiếm giữ query của riêng nó, ProductList không có memo, props vẫn inline.
const demTach = taoBoDem();
function ListThuong(p) {
  return ListBody(p, demTach);
}
function SearchBox({ ctl }) {
  const [query, setQuery] = useState('');
  ctl.go = dungGo(setQuery);
  return h('input', { value: query, readOnly: true });
}
function PageTach({ ctl }) {
  const [, setSelected] = useState(null);
  return h('div', null, h(SearchBox, { ctl }), h(ListThuong, { items: ITEMS, style: { padding: 8 }, onSelect: (id) => setSelected(id) }));
}

// 5b) Tách state xuống + analytics: cha sở hữu một ref, truyền xuống SearchBox. SearchBox ghi từ khóa
// vào ref ngay trong event handler (được phép theo useRef), rồi mới setState của riêng nó.
// onSelect ở cha đọc ref lúc bấm. Cha không render lại khi gõ, ProductList không có memo.
const demTachRef = taoBoDem();
let chaTachRefRender = 0;
function ListThuongRef(p) {
  return ListBody(p, demTachRef);
}
function SearchBoxRef({ ctl, draftRef }) {
  const [query, setQuery] = useState('');
  // Mô phỏng onChange: đây là event handler, không phải lúc render.
  ctl.go = (ch) => {
    const next = draftRef.current + ch;
    draftRef.current = next;
    setQuery(next);
  };
  return h('input', { value: query, readOnly: true });
}
function PageTachRef({ ctl }) {
  chaTachRefRender++;
  const draftRef = useRef('');
  return h(
    'div',
    null,
    h(SearchBoxRef, { ctl, draftRef }),
    h(ListThuongRef, {
      items: ITEMS,
      style: { padding: 8 },
      // onSelect gửi analytics kèm từ khóa đọc từ ref lúc bấm.
      onSelect: (id) => demTachRef.querySeen.push({ id, query: draftRef.current }),
    }),
  );
}

// 6) memo nhận children là JSX: mỗi lần cha render tạo phần tử JSX mới.
const demChildren = taoBoDem();
const Card = memo(function Card(props) {
  demChildren.list++;
  ghiDoiProp(demChildren, props);
  return h('section', null, props.children);
});
function PageChildren({ ctl }) {
  const [query, setQuery] = useState('');
  ctl.go = dungGo(setQuery);
  return h('div', null, h('input', { value: query, readOnly: true }), h(Card, null, h('span', null, 'Bộ lọc')));
}

// 7) memo với props ổn định nhưng đọc context: context đổi thì vẫn render lại.
const demContext = taoBoDem();
const ThemeContext = createContext('sang');
const ListContext = memo(function ListContext(props) {
  useContext(ThemeContext);
  return ListBody(props, demContext);
});
function PageContext({ ctl }) {
  const [theme, setTheme] = useState('sang');
  ctl.go = () => setTheme((t) => (t === 'sang' ? 'toi' : 'sang'));
  const onSelect = useCallback(() => {}, []);
  return h(ThemeContext.Provider, { value: theme }, h(ListContext, { items: ITEMS, style: STYLE_CO_DINH, onSelect }));
}

// 9) Bấm chọn để tô sáng dòng: cha giữ selectedId. So hai cách truyền xuống dòng (ProductRow bọc memo):
//    9a) truyền selectedId cho mọi dòng: selectedId đổi thì prop của cả 300 dòng đổi.
//    9b) truyền isSelected (boolean): chỉ dòng vừa bỏ chọn và dòng vừa chọn có prop đổi.
function taoKichBanChon(kieu) {
  const dem = { rows: 0 };
  const RowChon = memo(function RowChon({ item, onSelect, selectedId, isSelected }) {
    dem.rows++;
    const chon = kieu === 'selectedId' ? selectedId === item.id : isSelected;
    return h('li', { 'data-selected': String(chon) }, h('button', { 'data-id': item.id, onClick: () => onSelect(item.id) }, item.name));
  });
  function ListChon({ items, selectedId, onSelect }) {
    return h(
      'ul',
      null,
      items.map((item) =>
        kieu === 'selectedId'
          ? h(RowChon, { key: item.id, item, onSelect, selectedId })
          : h(RowChon, { key: item.id, item, onSelect, isSelected: item.id === selectedId }),
      ),
    );
  }
  function PageChon() {
    const [selectedId, setSelectedId] = useState(null);
    const onSelect = useCallback((id) => setSelectedId(id), []);
    return h(ListChon, { items: ITEMS, selectedId, onSelect });
  }
  return { dem, PageChon };
}

async function chayChon(kieu) {
  const { dem, PageChon } = taoKichBanChon(kieu);
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  await act(async () => root.render(h(PageChon)));
  const sauBam = [];
  for (const id of [5, 7]) {
    const truoc = dem.rows;
    const btn = container.querySelector(`button[data-id="${id}"]`);
    await act(async () => btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
    sauBam.push(dem.rows - truoc);
  }
  const daChon = [...container.querySelectorAll('li[data-selected="true"]')].map((li) => li.textContent).join(',');
  await act(async () => root.unmount());
  container.remove();
  console.log(
    `[tô sáng dòng, truyền ${kieu}] bấm dòng 5 rồi dòng 7: số lượt render dòng sau mỗi lần bấm: ${sauBam.join(', ')}; dòng đang tô sáng: ${daChon}`,
  );
  return { sauBam, daChon };
}

// ---------- Chạy ----------
const r1 = await chay('memo + props inline', PageInline, demInline);
kiem(r1.renderLai === SO_LAN_GO, `memo + props inline phải render lại ${SO_LAN_GO} lần, thấy ${r1.renderLai}`);
kiem(r1.rows === SO_DONG * (SO_LAN_GO + 1), `memo + props inline phải render ${SO_DONG * (SO_LAN_GO + 1)} lượt dòng, thấy ${r1.rows}`);
kiem(r1.doi === 'onSelect,style', `memo + props inline: prop đổi phải là "onSelect,style", thấy "${r1.doi}"`);

const r2 = await chay('memo + chỉ useCallback', PageChiCb, demChiCb);
kiem(r2.renderLai === SO_LAN_GO, `chỉ useCallback vẫn phải render lại ${SO_LAN_GO} lần (style còn inline), thấy ${r2.renderLai}`);
kiem(r2.doi === 'style', `chỉ useCallback: prop đổi phải chỉ còn "style", thấy "${r2.doi}"`);

const r3 = await chay('memo + useMemo + useCallback', PageDu, demDu);
kiem(r3.renderLai === 0, `memo + useMemo + useCallback phải không render lại, thấy ${r3.renderLai}`);
kiem(r3.rows === SO_DONG, `memo + useMemo + useCallback phải chỉ render ${SO_DONG} lượt dòng khi mount, thấy ${r3.rows}`);

const r4 = await chay('arePropsEqual bỏ qua hàm', PageBoHam, demBoHam, bamDong5);
const seen4 = demBoHam.querySeen[0];
console.log(`[arePropsEqual bỏ qua hàm] bấm dòng 5 sau khi gõ "abc": onSelect thấy query = "${seen4?.query}"`);
kiem(r4.renderLai === 0, `arePropsEqual bỏ qua hàm phải không render lại, thấy ${r4.renderLai}`);
kiem(seen4 && seen4.query === '', `arePropsEqual bỏ qua hàm: onSelect phải thấy query cũ "", thấy "${seen4?.query}"`);

const r4b = await chay('memo so mặc định, onSelect đọc query', PageSoMacDinh, demSoMacDinh, bamDong5);
const seen4b = demSoMacDinh.querySeen[0];
console.log(`[memo so mặc định, onSelect đọc query] bấm dòng 5 sau khi gõ "abc": onSelect thấy query = "${seen4b?.query}"`);
kiem(r4b.renderLai === SO_LAN_GO, `memo so mặc định phải render lại ${SO_LAN_GO} lần, thấy ${r4b.renderLai}`);
kiem(seen4b && seen4b.query === 'abc', `memo so mặc định: onSelect phải thấy query "abc", thấy "${seen4b?.query}"`);

const r4c = await chay('useCallback phụ thuộc [query]', PageCbQuery, demCbQuery, bamDong5);
const seen4c = demCbQuery.querySeen[0];
console.log(`[useCallback phụ thuộc [query]] bấm dòng 5 sau khi gõ "abc": onSelect thấy query = "${seen4c?.query}"`);
kiem(r4c.renderLai === SO_LAN_GO, `useCallback phụ thuộc [query] vẫn phải render lại ${SO_LAN_GO} lần, thấy ${r4c.renderLai}`);
kiem(seen4c && seen4c.query === 'abc', `useCallback phụ thuộc [query]: onSelect phải thấy "abc", thấy "${seen4c?.query}"`);

const r4d = await chay('ref giữ query mới nhất', PageRef, demRef, bamDong5);
const seen4d = demRef.querySeen[0];
console.log(`[ref giữ query mới nhất] bấm dòng 5 sau khi gõ "abc": onSelect thấy query = "${seen4d?.query}"`);
kiem(r4d.renderLai === 0, `ref giữ query mới nhất phải không render lại, thấy ${r4d.renderLai}`);
kiem(seen4d && seen4d.query === 'abc', `ref giữ query mới nhất: onSelect phải thấy "abc", thấy "${seen4d?.query}"`);

const r5 = await chay('tách state xuống, không memo', PageTach, demTach);
kiem(r5.renderLai === 0, `tách state xuống phải không render lại ProductList, thấy ${r5.renderLai}`);

const r5b = await chay('tách state xuống + ref do cha sở hữu', PageTachRef, demTachRef, bamDong5);
const seen5b = demTachRef.querySeen[0];
console.log(
  `[tách state xuống + ref do cha sở hữu] bấm dòng 5 sau khi gõ "abc": onSelect thấy query = "${seen5b?.query}"; ` +
    `CatalogPage render tổng cộng: ${chaTachRefRender} lần`,
);
kiem(r5b.renderLai === 0, `tách state xuống + ref: ProductList phải không render lại, thấy ${r5b.renderLai}`);
kiem(chaTachRefRender === 1, `tách state xuống + ref: cha chỉ được render 1 lần (mount), thấy ${chaTachRefRender}`);
kiem(seen5b && seen5b.query === 'abc', `tách state xuống + ref: onSelect phải thấy "abc", thấy "${seen5b?.query}"`);

const r6 = await chay('memo + children JSX', PageChildren, demChildren);
kiem(r6.renderLai === SO_LAN_GO, `memo + children JSX phải render lại ${SO_LAN_GO} lần, thấy ${r6.renderLai}`);
kiem(r6.doi === 'children', `memo + children JSX: prop đổi phải là "children", thấy "${r6.doi}"`);

const r7 = await chay('memo + context đổi', PageContext, demContext);
kiem(r7.renderLai === SO_LAN_GO, `memo + context đổi phải render lại ${SO_LAN_GO} lần, thấy ${r7.renderLai}`);
kiem(r7.doi === '(không)', `memo + context đổi: không prop nào được đổi, thấy "${r7.doi}"`);

const r9a = await chayChon('selectedId');
kiem(r9a.sauBam.join(',') === `${SO_DONG},${SO_DONG}`, `truyền selectedId: mỗi lần bấm phải render lại ${SO_DONG} dòng, thấy ${r9a.sauBam.join(', ')}`);
kiem(r9a.daChon === 'Sản phẩm 7', `truyền selectedId: dòng tô sáng phải là "Sản phẩm 7", thấy "${r9a.daChon}"`);
const r9b = await chayChon('isSelected');
kiem(r9b.sauBam.join(',') === '1,2', `truyền isSelected: lần bấm đầu phải render 1 dòng, lần sau 2 dòng, thấy ${r9b.sauBam.join(', ')}`);
kiem(r9b.daChon === 'Sản phẩm 7', `truyền isSelected: dòng tô sáng phải là "Sản phẩm 7", thấy "${r9b.daChon}"`);

// 8) <Profiler> onRender ở ba bản build: chạy tiến trình con để mỗi bản nạp riêng.
const phu = fileURLToPath(new URL('./profiler-build.mjs', import.meta.url));
function chayBuild(mod, env) {
  const r = spawnSync(process.execPath, [phu, mod], {
    env: { ...process.env, NODE_ENV: env },
    encoding: 'utf8',
    timeout: 30000,
  });
  if (r.status !== 0) {
    loi.push(`tiến trình con ${mod} (${env}) thoát ${r.status}: ${r.stderr}`);
    return null;
  }
  const out = JSON.parse(r.stdout.trim().split('\n').pop());
  console.log(`[Profiler ${env}, ${mod}] onRender được gọi ${out.onRenderCalls} lần sau 2 commit; số dòng đã render: ${out.rendered}`);
  return out;
}
const bDev = chayBuild('react-dom/client', 'development');
const bProd = chayBuild('react-dom/client', 'production');
const bProf = chayBuild('react-dom/profiling', 'production');
kiem(bDev && bDev.onRenderCalls === 2, `Profiler ở development phải gọi onRender 2 lần, thấy ${bDev?.onRenderCalls}`);
kiem(bProd && bProd.onRenderCalls === 0 && bProd.rendered === 3, `Profiler ở production (react-dom/client) phải không gọi onRender mà vẫn render, thấy ${bProd?.onRenderCalls} lần, ${bProd?.rendered} dòng`);
kiem(bProf && bProf.onRenderCalls === 2, `Profiler ở production (react-dom/profiling) phải gọi onRender 2 lần, thấy ${bProf?.onRenderCalls}`);

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log(
  `✓ Repro react-04 đạt kỳ vọng: object/hàm inline làm memo vô dụng; một prop luôn mới là đủ; useMemo + useCallback hoặc tách state xuống thì ProductList không render lại, tách state xuống kèm ref do cha sở hữu vẫn gửi đúng từ khóa; ` +
    `arePropsEqual bỏ qua hàm làm onSelect đọc state cũ; useCallback phụ thuộc [query] vẫn render lại, ref giữ giá trị mới nhất thì không; children JSX và context vẫn làm memo render lại; onRender của Profiler tắt ở production, bật ở react-dom/profiling`,
);
