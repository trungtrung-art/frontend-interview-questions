// Repro react-18: hydration mismatch do giờ "cập nhật lúc" và khối chỉ render khi có window.
// Server render bằng react-dom/server (renderToString) trong lúc không có window,
// rồi hydrateRoot trên DOM của jsdom. Múi giờ "của runtime" được giả lập tất định:
// phía server là UTC, phía trình duyệt là Asia/Ho_Chi_Minh (truyền vào Intl.DateTimeFormat).
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
// Chạy hai lần: bản development (tiến trình chính) và bản production (tiến trình con, NODE_ENV=production).
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const LA_TIEN_TRINH_CON = process.argv.includes('--con');
const CHE_DO = process.env.NODE_ENV === 'production' ? 'production' : 'development';

const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>');
const browserWindow = dom.window;
globalThis.window = browserWindow;
globalThis.document = browserWindow.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { hydrateRoot } = await import('react-dom/client');
const { renderToString } = await import('react-dom/server');
const { browser } = await import('react-dom');
const { Suspense, use, useSyncExternalStore, createElement: h } = React;
// Bản production không có act: chạy hàm rồi nhường event loop nhiều lượt cho React xong việc (biên rộng).
const act = CHE_DO === 'development' ? React.act : async (fn) => {
  await fn();
  for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 5));
};

// ---- Môi trường giả lập ----
const UPDATED_AT = Date.UTC(2026, 11, 7, 7, 5); // 07:05 UTC = 14:05 giờ Việt Nam
const runtime = { tz: 'UTC' }; // múi giờ mặc định của runtime đang render
const fmt = (tz) =>
  new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(UPDATED_AT);
const GIO_SERVER = fmt('UTC');
const GIO_CLIENT = fmt('Asia/Ho_Chi_Minh');

let soLanRenderGio = 0;

// ---- Các mảnh UI ----
// Giờ theo múi giờ của runtime (giống toLocaleTimeString() không truyền timeZone).
function GioTheoRuntime() {
  soLanRenderGio++;
  return h('p', { id: 'gio' }, 'Cập nhật lúc ', fmt(runtime.tz));
}
function GioSuppress() {
  soLanRenderGio++;
  return h('p', { id: 'gio', suppressHydrationWarning: true }, 'Cập nhật lúc ', fmt(runtime.tz));
}
const subscribeNoop = () => () => {};
function GioHaiLuot() {
  soLanRenderGio++;
  // Lượt hydrate dùng getServerSnapshot (false) nên khớp HTML server, rồi React render lại với getSnapshot (true).
  const daHydrate = useSyncExternalStore(subscribeNoop, () => true, () => false);
  return h('p', { id: 'gio' }, 'Cập nhật lúc ', daHydrate ? fmt(runtime.tz) : fmt('UTC') + ' UTC');
}
function GioMuiCoDinh() {
  soLanRenderGio++;
  // Múi giờ ghi rõ, server và client cho cùng chuỗi.
  return h('p', { id: 'gio' }, 'Cập nhật lúc ', fmt('Asia/Ho_Chi_Minh'), ' (giờ Việt Nam)');
}

function WidgetTypeofWindow() {
  return typeof window !== 'undefined' ? h('aside', { id: 'widget' }, 'Chế độ tối') : null;
}
function WidgetBrowser() {
  use(browser('Widget đọc matchMedia của trình duyệt.'));
  return h('aside', { id: 'widget' }, 'Chế độ tối');
}
const sus = (child) => h(Suspense, { fallback: h('p', { id: 'cho' }, 'Đang tải…') }, child);

function Khung({ gio, widget, suppressHeader = false, suppressCha = false }) {
  return h(
    'div',
    { id: 'app' },
    h('header', suppressHeader ? { suppressHydrationWarning: true } : null, h('h1', null, 'Bảng điều khiển'), gio),
    h('main', { id: 'main' }, h('ul', null, h('li', null, 'Đơn 1'), h('li', null, 'Đơn 2'))),
    h('section', suppressCha ? { id: 'vung-widget', suppressHydrationWarning: true } : { id: 'vung-widget' }, widget),
  );
}

const BIEN_THE = {
  'ngay-tho': () => h(Khung, { gio: h(GioTheoRuntime), widget: h(WidgetTypeofWindow) }),
  'bao-suspense': () => h(Khung, { gio: sus(h(GioTheoRuntime)), widget: sus(h(WidgetTypeofWindow)) }),
  suppress: () => h(Khung, { gio: h(GioSuppress), widget: sus(h(WidgetBrowser)) }),
  'suppress-o-header': () => h(Khung, { gio: h(GioTheoRuntime), widget: sus(h(WidgetBrowser)), suppressHeader: true }),
  'suppress-cha-widget': () => h(Khung, { gio: h(GioMuiCoDinh), widget: h(WidgetTypeofWindow), suppressCha: true }),
  'hai-luot': () => h(Khung, { gio: h(GioHaiLuot), widget: sus(h(WidgetBrowser)) }),
  'mui-gio-co-dinh': () => h(Khung, { gio: h(GioMuiCoDinh), widget: sus(h(WidgetBrowser)) }),
};

function renderServer(el) {
  runtime.tz = 'UTC';
  delete globalThis.window;
  try {
    return renderToString(el);
  } finally {
    globalThis.window = browserWindow;
    runtime.tz = 'Asia/Ho_Chi_Minh';
  }
}

async function chay(ten, { chenExtension = false } = {}) {
  const html = renderServer(BIEN_THE[ten]());
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.appendChild(container);
  if (chenExtension) {
    // Extension chèn một phần tử vào giữa cây React trước khi JS chạy.
    const banner = document.createElement('div');
    banner.className = 'extension-banner';
    container.querySelector('#main').prepend(banner);
  }
  const mainTruoc = container.querySelector('#main');
  const htmlServerCoWidget = html.includes('id="widget"');
  const htmlServerCoFallback = html.includes('Đang tải…');
  const recoverable = [];
  const stacks = [];
  const consoleErr = [];
  const goc = console.error;
  console.error = (...a) => consoleErr.push(a.map(String).join(' '));
  soLanRenderGio = 0;
  let root;
  try {
    await act(async () => {
      root = hydrateRoot(container, BIEN_THE[ten](), {
        onRecoverableError: (e, info) => {
          recoverable.push(String(e && e.message));
          stacks.push(String((info && info.componentStack) || ''));
        },
      });
    });
  } finally {
    console.error = goc;
  }
  const kq = {
    ten,
    recoverable: recoverable.length,
    thongDiep: recoverable[0] ? recoverable[0].split('\n')[0].slice(0, 90) : '',
    consoleError: consoleErr.length,
    giuNodeMain: container.querySelector('#main') === mainTruoc,
    gio: container.querySelector('#gio') ? container.querySelector('#gio').textContent : null,
    coWidget: !!container.querySelector('#widget'),
    htmlServerCoWidget,
    htmlServerCoFallback,
    renderGio: soLanRenderGio,
    conBanner: !!container.querySelector('.extension-banner'),
    stack: stacks[0] ? stacks[0].trim().split('\n').map((d) => d.trim().replace(/^at /, '').replace(/ \(.*\)$/, '')).join(' < ') : '',
  };
  await act(async () => root.unmount());
  container.remove();
  return kq;
}

// Hydrate cả document: extension chèn thẻ vào cuối <body> (ngoài phần React render).
async function chayDocument() {
  function Doc() {
    return h('html', null, h('head', null, h('title', null, 'Bảng điều khiển')), h('body', null, h('div', { id: 'app' }, h('main', { id: 'main' }, 'Đơn 1'))));
  }
  const html = renderServer(h(Doc));
  const d = new JSDOM('<!doctype html>' + html).window.document;
  const ext = d.createElement('div');
  ext.id = 'grammar-ext';
  d.body.appendChild(ext);
  const docCu = globalThis.document;
  globalThis.document = d;
  const mainTruoc = d.getElementById('main');
  const recoverable = [];
  const consoleErr = [];
  const goc = console.error;
  console.error = (...a) => consoleErr.push(a.map(String).join(' '));
  let root;
  try {
    await act(async () => {
      root = hydrateRoot(d, h(Doc), { onRecoverableError: (e) => recoverable.push(String(e && e.message)) });
    });
  } finally {
    console.error = goc;
  }
  const kq = {
    ten: 'extension-o-body',
    recoverable: recoverable.length,
    consoleError: consoleErr.length,
    giuNodeMain: d.getElementById('main') === mainTruoc,
    conTheExtension: !!d.getElementById('grammar-ext'),
  };
  await act(async () => root.unmount());
  globalThis.document = docCu;
  return kq;
}

// Theme: script nội tuyến trong <head> đổi class của <html> trước khi React hydrate cả document.
// jsdom không chạy script nên giả lập bằng cách gán className trước hydrateRoot.
async function chayTheme(suppress) {
  function Doc() {
    return h(
      'html',
      suppress ? { className: 'light', suppressHydrationWarning: true } : { className: 'light' },
      h('head', null, h('title', null, 'Bảng điều khiển')),
      h('body', null, h('main', { id: 'main' }, 'Đơn 1')),
    );
  }
  const html = renderServer(h(Doc));
  const d = new JSDOM('<!doctype html>' + html).window.document;
  d.documentElement.className = 'dark';
  const docCu = globalThis.document;
  globalThis.document = d;
  const recoverable = [];
  const consoleErr = [];
  const goc = console.error;
  console.error = (...a) => consoleErr.push(a.map(String).join(' '));
  let root;
  try {
    await act(async () => {
      root = hydrateRoot(d, h(Doc), { onRecoverableError: (e) => recoverable.push(String(e && e.message)) });
    });
  } finally {
    console.error = goc;
  }
  const kq = {
    ten: suppress ? 'theme-suppress-html' : 'theme-khong-suppress',
    recoverable: recoverable.length,
    consoleError: consoleErr.length,
    canhBaoThuocTinh: consoleErr.some((m) => m.includes("attributes of the server rendered HTML didn't match")),
    classHtml: d.documentElement.className,
  };
  await act(async () => root.unmount());
  globalThis.document = docCu;
  return kq;
}

const ketQua = {};
for (const ten of Object.keys(BIEN_THE)) ketQua[ten] = await chay(ten);
ketQua['extension-trong-root'] = await chay('mui-gio-co-dinh', { chenExtension: true });
ketQua['extension-trong-root'].ten = 'extension-trong-root';
ketQua['extension-o-body'] = await chayDocument();
ketQua['theme-khong-suppress'] = await chayTheme(false);
ketQua['theme-suppress-html'] = await chayTheme(true);

if (LA_TIEN_TRINH_CON) {
  console.log('KQ:' + JSON.stringify({ ketQua, GIO_SERVER, GIO_CLIENT }));
  process.exit(0);
}

// ---- Tiến trình chính (development): chạy thêm bản production ở tiến trình con ----
const con = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--con'], {
  env: { ...process.env, NODE_ENV: 'production' },
  encoding: 'utf8',
  timeout: 50_000,
});
const dongKq = (con.stdout || '').split('\n').find((d) => d.startsWith('KQ:'));
const loi = [];
let prod = null;
if (con.status !== 0 || !dongKq) {
  loi.push(`tiến trình production lỗi (mã ${con.status}): ${(con.stderr || '').slice(0, 300)}`);
} else {
  prod = JSON.parse(dongKq.slice(3));
}

const yn = (b) => (b ? 'có' : 'không');
function inDong(che, k) {
  if (k.ten === 'extension-o-body') {
    console.log(`[${che}] ${k.ten}: recoverable ${k.recoverable}; giữ node <main>: ${yn(k.giuNodeMain)}; thẻ extension còn: ${yn(k.conTheExtension)}`);
    return;
  }
  if (k.ten.startsWith('theme-')) {
    console.log(`[${che}] ${k.ten}: recoverable ${k.recoverable}; console.error ${k.consoleError} (cảnh báo thuộc tính lệch: ${yn(k.canhBaoThuocTinh)}); class của <html> sau hydrate: "${k.classHtml}"`);
    return;
  }
  console.log(
    `[${che}] ${k.ten}: recoverable ${k.recoverable}${k.thongDiep ? ` ("${k.thongDiep}…")` : ''}; giữ node <main>: ${yn(k.giuNodeMain)}; ` +
      `chữ giờ sau hydrate: "${k.gio}"; HTML server có widget: ${yn(k.htmlServerCoWidget)}, có fallback: ${yn(k.htmlServerCoFallback)}; ` +
      `widget sau hydrate: ${yn(k.coWidget)}; số lần render khối giờ: ${k.renderGio}` +
      (k.ten === 'extension-trong-root' ? `; phần tử extension còn: ${yn(k.conBanner)}` : '') +
      (k.ten === 'ngay-tho' ? `; componentStack: ${k.stack}` : ''),
  );
}

function kiem(che, ds, gioServer, gioClient) {
  const bao = (dk, msg) => {
    if (!dk) loi.push(`${che}: ${msg}`);
  };
  bao(gioServer === '07:05' && gioClient === '14:05', `giờ giả lập phải là 07:05 (UTC) và 14:05 (Asia/Ho_Chi_Minh), thấy ${gioServer} và ${gioClient}`);
  const daoDau = che === 'development' ? 'Hydration failed' : 'Minified React error #418';
  const a = ds['ngay-tho'];
  bao(a.recoverable === 1, `ngay-tho: phải có 1 recoverable error, thấy ${a.recoverable}`);
  bao(a.thongDiep.startsWith(daoDau), `ngay-tho: thông điệp phải bắt đầu bằng "${daoDau}", thấy "${a.thongDiep}"`);
  bao(!a.giuNodeMain, 'ngay-tho: không có Suspense thì cả root phải bị dựng lại (node <main> bị thay)');
  bao(a.stack.startsWith('p < GioTheoRuntime'), `ngay-tho: componentStack trong errorInfo phải chỉ tới GioTheoRuntime, thấy "${a.stack}"`);
  bao(a.gio.includes(gioClient) && a.coWidget && !a.htmlServerCoWidget, 'ngay-tho: sau khi dựng lại phải hiện giờ client và widget');
  const b = ds['bao-suspense'];
  bao(b.recoverable === 2, `bao-suspense: phải có 2 recoverable error (mỗi boundary một), thấy ${b.recoverable}`);
  bao(b.giuNodeMain, 'bao-suspense: node <main> ngoài boundary phải được giữ');
  const c = ds['suppress'];
  bao(c.recoverable === 0, `suppress: không được có recoverable error, thấy ${c.recoverable}`);
  bao(c.gio.includes(gioServer) && !c.gio.includes(gioClient), `suppress: chữ giờ phải giữ nguyên bản server ${gioServer}, thấy "${c.gio}"`);
  const d = ds['suppress-o-header'];
  bao(d.recoverable === 1 && !d.giuNodeMain, 'suppress-o-header: suppress ở <header> không che được <p> con, phải còn lỗi và dựng lại root');
  const e = ds['suppress-cha-widget'];
  bao(e.recoverable === 1, `suppress-cha-widget: suppress ở phần tử cha không che được phần tử con thừa, phải có 1 lỗi, thấy ${e.recoverable}`);
  const f = ds['hai-luot'];
  bao(f.recoverable === 0 && f.giuNodeMain, 'hai-luot: không được lỗi và phải giữ node <main>');
  bao(f.gio.includes(gioClient), `hai-luot: sau hydrate phải hiện giờ client ${gioClient}, thấy "${f.gio}"`);
  bao(f.renderGio === 2, `hai-luot: khối giờ phải render 2 lần, thấy ${f.renderGio}`);
  const g = ds['mui-gio-co-dinh'];
  bao(g.recoverable === 0 && g.renderGio === 1, `mui-gio-co-dinh: phải 0 lỗi và render khối giờ 1 lần, thấy ${g.recoverable} lỗi, ${g.renderGio} lần`);
  bao(g.htmlServerCoFallback && !g.htmlServerCoWidget && g.coWidget, 'mui-gio-co-dinh: HTML server phải có fallback, widget chỉ hiện sau hydrate (use(browser()))');
  const x = ds['extension-trong-root'];
  bao(x.recoverable === 1 && !x.giuNodeMain && !x.conBanner, 'extension-trong-root: phần tử lạ trong root phải gây lỗi, dựng lại root và mất phần tử đó');
  const y = ds['extension-o-body'];
  bao(y.recoverable === 0 && y.giuNodeMain && y.conTheExtension, 'extension-o-body: thẻ lạ ở cuối <body> phải được bỏ qua, không lỗi');
  const t1 = ds['theme-khong-suppress'];
  const t2 = ds['theme-suppress-html'];
  bao(t1.recoverable === 0 && t1.classHtml === 'dark', `theme-khong-suppress: thuộc tính lệch không dựng lại cây và không vá class do script đặt, thấy ${t1.recoverable} lỗi, class "${t1.classHtml}"`);
  bao(t1.canhBaoThuocTinh === (che === 'development'), `theme-khong-suppress: cảnh báo thuộc tính lệch chỉ có ở development, thấy ${t1.canhBaoThuocTinh}`);
  bao(t2.recoverable === 0 && t2.consoleError === 0 && t2.classHtml === 'dark', `theme-suppress-html: suppressHydrationWarning trên <html> phải hết cảnh báo và giữ class "dark", thấy ${t2.recoverable} lỗi, ${t2.consoleError} console.error, class "${t2.classHtml}"`);
}

for (const k of Object.values(ketQua)) inDong('development', k);
kiem('development', ketQua, GIO_SERVER, GIO_CLIENT);
if (prod) {
  for (const k of Object.values(prod.ketQua)) inDong('production', k);
  kiem('production', prod.ketQua, prod.GIO_SERVER, prod.GIO_CLIENT);
}

if (loi.length) {
  for (const l of loi) console.log('✗ ' + l);
  process.exit(1);
}
console.log(
  '✓ Repro react-18 đạt kỳ vọng ở cả development và production: giờ theo múi giờ runtime và nhánh typeof window làm dựng lại cả root; ' +
    'suppressHydrationWarning chỉ che một cấp và giữ nguyên chữ sai của server; render hai lượt, múi giờ ghi rõ và use(browser()) hydrate không lỗi; ' +
    'componentStack trong onRecoverableError chỉ ra component lệch; class theme do script đặt trên <html> được giữ.',
);
