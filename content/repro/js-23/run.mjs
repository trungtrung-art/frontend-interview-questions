// Repro js-23: tab cũ sau deploy gọi import() tới chunk đã bị xóa.
// 1. Build cùng một app nhỏ bằng Vite hai lần (v1, v2); v2 chỉ sửa module được tải động.
// 2. Chạy server tĩnh trên 127.0.0.1 đóng vai hosting, đổi qua lại giữa các kiểu deploy.
// 3. "Trình duyệt" giả lập: tải index.html, import() file entry thật mà Vite sinh ra (qua hook trong hooks.mjs),
//    rồi gọi hàm mở trang báo cáo, tức import() chunk lazy. Vite bọc import() đó bằng helper phát vite:preloadError.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in "✗ …" và thoát 1.
import { build } from 'vite';
import { register } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { taoXuLyLoiChunk, xuLyNgayTho } from './chan-vong-reload.mjs';

register('./hooks.mjs', import.meta.url);

const GIOI_HAN_RELOAD = 10; // quá số lần này coi như vòng reload vô hạn
const loi = [];
const kiem = (dk, thongBao) => {
  if (!dk) loi.push(thongBao);
};

// ---------- 1. Build v1 và v2 ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'repro-js23-'));
const src = path.join(tmp, 'src');
fs.mkdirSync(src);
fs.writeFileSync(
  path.join(src, 'index.html'),
  '<!doctype html><html><body><script type="module" src="./main.js"></script></body></html>\n',
);
fs.writeFileSync(
  path.join(src, 'main.js'),
  "window.moBaoCao = async () => (await import('./bao-cao.js')).ve();\n",
);

async function buildPhienBan(ten) {
  fs.writeFileSync(path.join(src, 'bao-cao.js'), `export function ve() { return '${ten}'; }\n`);
  const outDir = path.join(tmp, ten);
  await build({
    root: src,
    configFile: false,
    logLevel: 'silent',
    build: { outDir, emptyOutDir: true, modulePreload: { polyfill: false } },
  });
  const assets = fs.readdirSync(path.join(outDir, 'assets'));
  return {
    ten,
    dir: outDir,
    assets,
    chunk: assets.find((f) => f.startsWith('bao-cao-')),
    entry: assets.find((f) => f.startsWith('index-')),
  };
}

const v1 = await buildPhienBan('v1');
const v2 = await buildPhienBan('v2');
const entryV1 = fs.readFileSync(path.join(v1.dir, 'assets', v1.entry), 'utf8');

console.log(`[build] v1: ${v1.entry}, ${v1.chunk}`);
console.log(`[build] v2: ${v2.entry}, ${v2.chunk}`);
kiem(v1.chunk && v2.chunk && v1.chunk !== v2.chunk, 'tên chunk bao-cao phải đổi giữa v1 và v2 (content hash)');
kiem(v1.entry !== v2.entry, 'tên file entry phải đổi vì nó chứa tên chunk mới');
kiem(entryV1.includes(v1.chunk), 'entry v1 phải chứa sẵn tên chunk v1');
kiem(!v2.assets.includes(v1.chunk), 'bản build v2 không được có chunk v1');
kiem(entryV1.includes('vite:preloadError'), 'entry do Vite sinh phải có mã phát sự kiện vite:preloadError');

// ---------- 2. Server đóng vai hosting ----------
// cauHinh.html: bản index.html được trả về; cauHinh.assets: các bản build còn giữ thư mục assets.
// cauHinh.entryTrongCache: file entry trình duyệt vẫn lấy được từ HTTP cache của nó dù server đã xóa
// (asset có hash thường được cache rất lâu); để đơn giản, server trả hộ file này thay cho cache.
const cauHinh = { html: v1, assets: [v1], entryTrongCache: null };
let soLan404 = 0;
const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (p === '/' || p === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(fs.readFileSync(path.join(cauHinh.html.dir, 'index.html')));
    return;
  }
  if (p.startsWith('/assets/')) {
    const ten = p.slice('/assets/'.length);
    const banBuild =
      cauHinh.assets.find((b) => b.assets.includes(ten)) ?? (cauHinh.entryTrongCache === ten ? cauHinh.html : null);
    if (banBuild) {
      res.writeHead(200, { 'content-type': 'text/javascript' });
      res.end(fs.readFileSync(path.join(banBuild.dir, 'assets', ten)));
      return;
    }
  }
  soLan404++;
  res.writeHead(404);
  res.end('not found');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const goc = `http://127.0.0.1:${server.address().port}`;

// ---------- 3. Trình duyệt giả lập ----------
let soLanTaiTrang = 0;
async function taiTrang(taoXuLy) {
  soLanTaiTrang++;
  const html = await (await fetch(`${goc}/`)).text();
  const entry = html.match(/src="([^"]+)"/)[1];
  const win = new EventTarget();
  win.canReload = false;
  win.suKien = [];
  globalThis.window = win;
  const xuLy = taoXuLy(() => {
    win.canReload = true;
  });
  win.addEventListener('vite:preloadError', (e) => {
    win.suKien.push({ payload: e.payload, ketQua: xuLy(e) });
  });
  await import(`${goc}${entry}?tai=${soLanTaiTrang}`);
  return { win, entry };
}

// Mở tab (đang ở bản html hiện tại), rồi đổi deploy, rồi người dùng bấm vào trang báo cáo.
// Sau mỗi reload, app khởi động lại ở đúng route báo cáo nên lại import() chunk đó.
async function chayKichBan({ truocDeploy, sauDeploy, taoXuLy }) {
  Object.assign(cauHinh, truocDeploy);
  let trang = await taiTrang(taoXuLy);
  Object.assign(cauHinh, sauDeploy);
  let soReload = 0;
  const suKien = [];
  for (;;) {
    let ketQua = null;
    let loiNem = null;
    try {
      ketQua = await trang.win.moBaoCao();
    } catch (e) {
      loiNem = e;
    }
    suKien.push(...trang.win.suKien);
    if (trang.win.canReload && soReload < GIOI_HAN_RELOAD) {
      soReload++;
      trang = await taiTrang(taoXuLy);
      continue;
    }
    return { ketQua, loiNem, soReload, suKien, vongVoHan: trang.win.canReload };
  }
}

function taoSessionStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}
function taoDongHo() {
  let t = 1_000_000;
  return () => (t += 1000); // mỗi lần đọc giờ trôi 1 giây
}
const coChanVong = () => {
  const storage = taoSessionStorage(); // một tab: storage giữ qua các lần reload
  const now = taoDongHo();
  return (reload) => taoXuLyLoiChunk({ storage, now, reload });
};

const TRUOC = { html: v1, assets: [v1], entryTrongCache: null };
const XOA_ASSET_CU = { html: v2, assets: [v2], entryTrongCache: null };
const GIU_ASSET_CU = { html: v2, assets: [v1, v2], entryTrongCache: null };
// index.html thiếu Cache-Control: no-cache nên trình duyệt hoặc CDN vẫn trả bản v1; entry v1 lấy từ HTTP cache;
// chunk báo cáo v1 chưa từng được tải nên phải xin server, mà server đã xóa.
const HTML_BI_CACHE = { html: v1, assets: [v2], entryTrongCache: v1.entry };

// A. Hosting xóa asset cũ, HTML không bị cache, handler có chặn vòng.
{
  const tao = coChanVong();
  const truoc404 = soLan404;
  const r = await chayKichBan({ truocDeploy: TRUOC, sauDeploy: XOA_ASSET_CU, taoXuLy: tao });
  console.log(
    `[A xóa asset cũ, có chặn vòng] reload ${r.soReload} lần, kết quả "${r.ketQua}", 404: ${soLan404 - truoc404}, lỗi trong payload: ${r.suKien[0]?.payload?.name}`,
  );
  kiem(r.suKien.length >= 1 && r.suKien[0].payload instanceof TypeError, 'A: tab cũ phải nhận vite:preloadError với payload là TypeError');
  kiem(soLan404 - truoc404 === 1, 'A: phải có đúng một request 404 tới chunk cũ');
  kiem(r.soReload === 1 && r.ketQua === 'v2', 'A: reload một lần rồi chạy được bản v2');
}

// B. Hosting giữ asset cũ: tab cũ tải được chunk cũ, không lỗi, không reload.
{
  const r = await chayKichBan({ truocDeploy: TRUOC, sauDeploy: GIU_ASSET_CU, taoXuLy: coChanVong() });
  console.log(`[B giữ asset cũ] reload ${r.soReload} lần, kết quả "${r.ketQua}", số sự kiện lỗi: ${r.suKien.length}`);
  kiem(r.suKien.length === 0 && r.soReload === 0 && r.ketQua === 'v1', 'B: tab cũ phải chạy tiếp bản v1 mà không lỗi');
}

// C. HTML bị cache, handler ngây thơ: reload mãi.
{
  const r = await chayKichBan({ truocDeploy: TRUOC, sauDeploy: HTML_BI_CACHE, taoXuLy: (reload) => xuLyNgayTho(reload) });
  console.log(`[C HTML bị cache, reload ngây thơ] reload ${r.soReload} lần, vẫn còn đòi reload: ${r.vongVoHan}`);
  kiem(r.soReload === GIOI_HAN_RELOAD && r.vongVoHan, `C: handler ngây thơ phải reload tới giới hạn ${GIOI_HAN_RELOAD} lần (vòng vô hạn)`);
}

// D. HTML bị cache, handler có chặn vòng: reload một lần rồi để lỗi gốc đi tiếp.
{
  const r = await chayKichBan({ truocDeploy: TRUOC, sauDeploy: HTML_BI_CACHE, taoXuLy: coChanVong() });
  const cuoi = r.suKien.at(-1);
  console.log(
    `[D HTML bị cache, có chặn vòng] reload ${r.soReload} lần, lỗi cuối tới tay app: ${r.loiNem?.name}, cùng object với payload: ${r.loiNem === cuoi?.payload}`,
  );
  kiem(r.soReload === 1 && !r.vongVoHan, 'D: chỉ được reload đúng một lần');
  kiem(cuoi?.ketQua === 'de-loi-di-tiep' && r.loiNem instanceof TypeError && r.loiNem === cuoi.payload, 'D: lần lỗi thứ hai phải tới tay app, đúng là lỗi gốc trong payload');
}

server.closeAllConnections();
server.close();
fs.rmSync(tmp, { recursive: true, force: true });

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log('✓ Repro js-23 đạt kỳ vọng: chunk cũ bị xóa làm import() của tab cũ lỗi, reload có chặn vòng dừng sau một lần, reload ngây thơ lặp mãi khi HTML bị cache');
