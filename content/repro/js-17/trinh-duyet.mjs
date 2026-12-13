// Repro js-17, phần trình duyệt (tùy chọn, `npm run repro` KHÔNG chạy file này vì cần Chromium của Playwright).
// Cách chạy từ thư mục gốc dự án: node content/repro/js-17/trinh-duyet.mjs
// Dựng hai origin trên 127.0.0.1 (hai cổng khác nhau) rồi mở trang bằng Chromium headless để kiểm:
//   1. Không có COOP/COEP: crossOriginIsolated = false, không gọi được measureUserAgentSpecificMemory.
//   2. COOP same-origin + COEP require-corp: crossOriginIsolated = true, API trả về { bytes, breakdown };
//      ảnh khác origin không có header CORP bị chặn, ảnh có CORP cross-origin thì tải được.
//   3. COOP same-origin + COEP credentialless: vẫn isolated, ảnh khác origin không có CORP tải được.
//   4. Trang có COOP same-origin mở popup khác origin: popup thấy window.opener = null.
//   5. Chỉ có Document-Isolation-Policy isolate-and-credentialless (không COOP/COEP): trang vẫn isolated,
//      gọi được API, và popup khác origin vẫn giữ window.opener.
// Đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
import http from 'node:http';
import { chromium } from '@playwright/test';

const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

function nghe(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

// Origin B: ảnh và trang popup.
const serverB = http.createServer((req, res) => {
  if (req.url === '/anh-khong-corp.png') {
    res.writeHead(200, { 'Content-Type': 'image/png' });
    return res.end(PNG_1x1);
  }
  if (req.url === '/anh-co-corp.png') {
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cross-Origin-Resource-Policy': 'cross-origin' });
    return res.end(PNG_1x1);
  }
  if (req.url === '/popup') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end('<!doctype html><title>popup</title><p>popup khác origin</p>');
  }
  res.writeHead(404);
  res.end();
});
const congB = await nghe(serverB);
const originB = `http://127.0.0.1:${congB}`;

function trang() {
  return `<!doctype html><meta charset="utf-8"><title>js-17</title>
<img id="khong" src="${originB}/anh-khong-corp.png">
<img id="co" src="${originB}/anh-co-corp.png">
<script>
const taiAnh = (id) => new Promise((r) => {
  const img = document.getElementById(id);
  if (img.complete) return r(img.naturalWidth > 0);
  img.onload = () => r(true);
  img.onerror = () => r(false);
});
window.ketQua = (async () => {
  const kq = {
    crossOriginIsolated: window.crossOriginIsolated,
    coApi: typeof performance.measureUserAgentSpecificMemory === 'function',
    anhKhongCorp: await taiAnh('khong'),
    anhCoCorp: await taiAnh('co'),
  };
  if (kq.coApi) {
    try {
      const r = await performance.measureUserAgentSpecificMemory();
      kq.bytes = r.bytes;
      kq.coBreakdown = Array.isArray(r.breakdown);
    } catch (e) {
      kq.loiApi = e.name;
    }
  }
  return kq;
})();
</script>`;
}

// Origin A: trang chính với ba cấu hình header.
const HEADER = {
  '/khong-co-header': {},
  '/require-corp': { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' },
  '/credentialless': { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' },
  '/dip': { 'Document-Isolation-Policy': 'isolate-and-credentialless' },
};
const serverA = http.createServer((req, res) => {
  const h = HEADER[req.url];
  if (!h) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...h });
  res.end(trang());
});
const congA = await nghe(serverA);
const originA = `http://127.0.0.1:${congA}`;

const loi = [];
const kiem = (dk, msg) => {
  if (!dk) loi.push(msg);
};

// Cờ này bỏ thời gian chờ GC (mặc định tới 20 giây) để API trả kết quả ngay, chỉ dùng khi thử ở máy.
const ARGS = ['--enable-blink-features=ForceEagerMeasureMemory'];

// Quan sát phụ (không kiểm): bản chromium_headless_shell mặc định của Playwright có crossOriginIsolated = true
// nhưng lời gọi API vẫn ném SecurityError. Đây là lý do code đo phải luôn bọc try/catch.
{
  const shell = await chromium.launch({ args: ARGS });
  const p = await shell.newPage();
  await p.goto(`${originA}/require-corp`);
  const kq = await p.evaluate(() => window.ketQua);
  console.log(`[quan sát phụ, headless shell] crossOriginIsolated=${kq.crossOriginIsolated}, bytes=${kq.bytes}, lỗi=${kq.loiApi}`);
  await shell.close();
}

// Kiểm chính dùng Chromium đầy đủ ở chế độ headless mới (channel 'chromium').
const browser = await chromium.launch({ channel: 'chromium', args: ARGS });
try {
  const ketQua = {};
  for (const duong of Object.keys(HEADER)) {
    const page = await browser.newPage();
    await page.goto(originA + duong);
    ketQua[duong] = await page.evaluate(() => window.ketQua);
    console.log(`[${duong}] ${JSON.stringify(ketQua[duong])}`);
    await page.close();
  }
  const a = ketQua['/khong-co-header'];
  kiem(a.crossOriginIsolated === false, '✗ Không có header mà crossOriginIsolated không phải false');
  kiem(a.coApi === false && a.bytes === undefined, '✗ Không có header mà vẫn gọi được measureUserAgentSpecificMemory');
  kiem(a.anhKhongCorp === true, '✗ Không có COEP mà ảnh khác origin không tải được');

  const b = ketQua['/require-corp'];
  kiem(b.crossOriginIsolated === true, '✗ COOP same-origin + COEP require-corp mà chưa cross-origin isolated');
  kiem(typeof b.bytes === 'number' && b.bytes > 0 && b.coBreakdown, '✗ Đã isolated mà API không trả bytes và breakdown');
  kiem(b.anhKhongCorp === false, '✗ COEP require-corp mà ảnh khác origin không có CORP vẫn tải được');
  kiem(b.anhCoCorp === true, '✗ Ảnh có CORP cross-origin phải tải được dưới require-corp');

  const c = ketQua['/credentialless'];
  kiem(c.crossOriginIsolated === true, '✗ COOP same-origin + COEP credentialless mà chưa cross-origin isolated');
  kiem(c.anhKhongCorp === true, '✗ COEP credentialless mà ảnh khác origin không có CORP không tải được');

  // Popup khác origin mở từ trang có COOP same-origin.
  const page = await browser.newPage();
  await page.goto(originA + '/require-corp');
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.evaluate((u) => {
      window.open(u);
    }, `${originB}/popup`),
  ]);
  await popup.waitForLoadState();
  const openerNull = await popup.evaluate(() => window.opener === null);
  console.log(`[popup khác origin mở từ trang COOP same-origin] window.opener === null: ${openerNull}`);
  kiem(openerNull === true, '✗ Popup khác origin vẫn giữ được window.opener dưới COOP same-origin');

  const d = ketQua['/dip'];
  kiem(d.crossOriginIsolated === true, '✗ Document-Isolation-Policy mà chưa cross-origin isolated');
  kiem(typeof d.bytes === 'number' && d.bytes > 0, '✗ Document-Isolation-Policy mà API không trả bytes');
  const pageDip = await browser.newPage();
  await pageDip.goto(originA + '/dip');
  const [popupDip] = await Promise.all([
    pageDip.waitForEvent('popup'),
    pageDip.evaluate((u) => {
      window.open(u);
    }, `${originB}/popup`),
  ]);
  await popupDip.waitForLoadState();
  const openerDip = await popupDip.evaluate(() => window.opener !== null);
  console.log(`[popup khác origin mở từ trang chỉ có Document-Isolation-Policy] window.opener !== null: ${openerDip}`);
  kiem(openerDip === true, '✗ Trang chỉ có Document-Isolation-Policy mà popup khác origin mất window.opener');
  console.log(`Chromium ${browser.version()}`);
} finally {
  await browser.close();
  serverA.close();
  serverB.close();
}

if (loi.length) {
  for (const l of loi) console.log(l);
  process.exit(1);
}
console.log('✓ Phần trình duyệt của repro js-17 đạt kỳ vọng');
