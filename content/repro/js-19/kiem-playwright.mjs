// Repro js-19, bản tự kiểm: mở index.html trong Chromium headless qua Playwright và kiểm từng kịch bản.
// Chạy: cd content/repro/js-19 && node kiem-playwright.mjs
// Cần trình duyệt của Playwright (npx playwright install chromium). Không cần mạng ngoài: hai server nghe trên 127.0.0.1.
// Đúng kỳ vọng thì thoát 0, sai thì in "✗ …" và thoát 1.
// File không tên run.mjs nên `npm run repro` không chạy nó (CI chạy repro trước khi cài trình duyệt).
import { chromium } from 'playwright';
import { khoiDong, nhatKyCdn, nhatKyApp } from './server.mjs';

const loi = [];
const kiem = (dk, moTa) => { if (!dk) loi.push(moTa); };

const s = await khoiDong();
const browser = await chromium.launch();
let ketQua;
try {
  const page = await browser.newPage();
  await page.goto(s.url);
  await page.waitForFunction(() => Array.isArray(window.__ketQua), null, { timeout: 30_000 });
  ketQua = await page.evaluate(() => window.__ketQua);
  console.log(`Chromium ${browser.version()}, Node ${process.version}`);
} finally {
  await browser.close();
  await s.dong();
}

const kb = Object.fromEntries(ketQua.map((k) => [k.ten, k]));
const loiWindow = (k) => k.loiBubble.filter((e) => e.target === 'window');
const tomTat = (k) => {
  const w = loiWindow(k);
  const e = w[0];
  const phanLoi = e ? `error: "${e.message}", filename=${e.filename ? 'có' : '""'}, lineno=${e.lineno}, event.error=${e.coError ? 'có' : 'null'}` : 'error: không có';
  const phanRej = k.unhandled.length ? `unhandledrejection: "${k.unhandled[0].reason}"` : 'unhandledrejection: không có';
  return `${phanLoi}; ${phanRej}`;
};

// 1
{
  const k = kb['dong-bo-setTimeout'];
  const w = loiWindow(k);
  kiem(w.length === 1 && w[0].coStack && /length/.test(w[0].message), '1: lỗi đồng bộ trong setTimeout phải tới listener error kèm message và stack');
  kiem(k.unhandled.length === 0, '1: không được có unhandledrejection');
  console.log(`[1 lỗi đồng bộ trong setTimeout] ${tomTat(k)}`);
}
// 2
{
  const k = kb['async-khong-await'];
  kiem(loiWindow(k).length === 0, '2: hàm async ném lỗi không được làm phát sự kiện error');
  kiem(k.unhandled.length === 1 && k.unhandled[0].reason === 'luu don hang that bai' && k.unhandled[0].coStack, '2: phải có đúng 1 unhandledrejection có reason là Error kèm stack');
  console.log(`[2 async không await] ${tomTat(k)}`);
}
// 3
{
  const k = kb['try-catch-khong-await'];
  kiem(k.catchDaChay === false, '3: catch không được chạy khi không await');
  kiem(k.unhandled.length === 1, '3: lỗi phải thoát ra thành unhandledrejection');
  console.log(`[3 try/catch không await] catch chạy = ${k.catchDaChay}; ${tomTat(k)}`);
}
// 4
{
  const k = kb['try-catch-co-await'];
  kiem(k.catchDaChay === true && k.unhandled.length === 0 && loiWindow(k).length === 0, '4: có await thì catch bắt được và không có sự kiện toàn cục');
  console.log(`[4 try/catch có await] catch chạy = ${k.catchDaChay}; ${tomTat(k)}`);
}
// 5
{
  const k = kb['gan-handler-muon'];
  kiem(k.unhandled.length === 1 && k.handledMuon.length === 1, '5: gắn handler muộn phải có 1 unhandledrejection rồi 1 rejectionhandled');
  console.log(`[5 gắn handler muộn 100 ms] unhandledrejection = ${k.unhandled.length}, rejectionhandled = ${k.handledMuon.length}`);
}
// 6
{
  const k = kb['reportError'];
  const w = loiWindow(k);
  kiem(w.length === 1 && w[0].coError && w[0].coStack, '6: reportError phải đưa lỗi (kèm event.error) tới listener error');
  console.log(`[6 reportError sau khi đã catch] ${tomTat(k)}`);
}
// 7
{
  const k = kb['cdn-khong-crossorigin-nem'];
  const w = loiWindow(k);
  kiem(k.cdnDaChayThem === 1, '7: script CDN không có crossorigin vẫn phải chạy');
  kiem(w.length === 1 && w[0].message === 'Script error.' && w[0].filename === '' && w[0].lineno === 0 && w[0].colno === 0 && !w[0].coError,
    '7: lỗi từ script khác origin không có CORS phải bị ẩn thành "Script error.", filename rỗng, lineno 0, error null');
  console.log(`[7 CDN, không crossorigin, ném lỗi] script chạy = ${k.cdnDaChayThem === 1}; ${tomTat(k)}`);
}
// 8
{
  const k = kb['cdn-crossorigin-cors-nem'];
  const w = loiWindow(k);
  kiem(k.cdnDaChayThem === 1, '8: script CDN có crossorigin + header CORS phải chạy');
  kiem(w.length === 1 && w[0].message !== 'Script error.' && /length/.test(w[0].message) && w[0].filename.includes('/lib.js') && w[0].lineno > 0 && w[0].coStack,
    '8: có crossorigin + Access-Control-Allow-Origin thì phải thấy message, filename, lineno và stack thật');
  console.log(`[8 CDN, crossorigin + header CORS, ném lỗi] script chạy = ${k.cdnDaChayThem === 1}; ${tomTat(k)}`);
}
// 9
{
  const k = kb['cdn-crossorigin-thieu-header'];
  kiem(k.suKienScript === 'error' && k.cdnDaChayThem === 0, '9: có crossorigin mà thiếu header thì script không được chạy, phần tử script nhận sự kiện error');
  kiem(loiWindow(k).length === 0, '9: không có ErrorEvent nào ở window vì code không hề chạy');
  kiem(k.loiCapture.some((e) => e.target === 'SCRIPT'), '9: listener capture ở window phải thấy sự kiện error của phần tử SCRIPT');
  console.log(`[9 CDN, crossorigin nhưng thiếu header] sự kiện của thẻ script = ${k.suKienScript}, script chạy = ${k.cdnDaChayThem === 1}; ${tomTat(k)}`);
}
// 10
{
  const k = kb['cdn-khong-crossorigin-reject'];
  kiem(k.cdnDaChayThem === 1 && k.unhandled.length === 0, '10: promise reject trong script khác origin không CORS không được phát unhandledrejection');
  console.log(`[10 CDN, không crossorigin, reject không ai bắt] script chạy = ${k.cdnDaChayThem === 1}; ${tomTat(k)}`);
}
// 11
{
  const k = kb['cdn-crossorigin-cors-reject'];
  kiem(k.cdnDaChayThem === 1 && k.unhandled.length === 1 && k.unhandled[0].reason === 'cdn: tai cau hinh that bai', '11: có crossorigin + CORS thì unhandledrejection phải phát kèm reason');
  console.log(`[11 CDN, crossorigin + header CORS, reject không ai bắt] script chạy = ${k.cdnDaChayThem === 1}; ${tomTat(k)}`);
}
// 12
{
  const k = kb['anh-404'];
  kiem(k.suKienAnh === 'error', '12: ảnh 404 phải nhận sự kiện error');
  kiem(k.loiBubble.length === 0, '12: listener error thường (bubble) ở window không được thấy lỗi tải ảnh');
  kiem(k.loiCapture.length === 1 && k.loiCapture[0].target === 'IMG', '12: listener error capture ở window phải thấy lỗi tải ảnh với target IMG');
  console.log(`[12 ảnh 404] listener bubble ở window thấy ${k.loiBubble.length}, listener capture thấy ${k.loiCapture.length} (target ${k.loiCapture[0]?.target})`);
}
// Header Sec-Fetch-Mode server CDN nhận được
{
  const lib = nhatKyCdn.filter((r) => r.path.startsWith('/lib.js'));
  const theoKieu = (coAttr) => [...new Set(lib.filter((r) => (r.origin !== '(không có)') === coAttr).map((r) => r.secFetchMode))];
  const modeKhongOrigin = theoKieu(false);
  const modeCoOrigin = theoKieu(true);
  kiem(lib.length === 5, '13: server CDN phải nhận đúng 5 request lib.js');
  kiem(modeKhongOrigin.length === 1 && modeKhongOrigin[0] === 'no-cors', '13: script không có crossorigin phải tải với Sec-Fetch-Mode: no-cors và không có header Origin');
  kiem(modeCoOrigin.length === 1 && modeCoOrigin[0] === 'cors', '13: script có crossorigin phải tải với Sec-Fetch-Mode: cors và có header Origin');
  console.log(`[13 server CDN] request không có Origin: Sec-Fetch-Mode = ${modeKhongOrigin.join(',')}; request có Origin: Sec-Fetch-Mode = ${modeCoOrigin.join(',')}`);
}

// 14
{
  const k = kb['import-chunk-404'];
  kiem(k.loiBubble.length === 0 && k.loiCapture.length === 0, '14: import() chunk 404 không được làm phát sự kiện error nào, kể cả ở pha capture');
  kiem(k.unhandled.length === 1 && k.unhandled[0].ten === 'TypeError', '14: import() chunk 404 không ai bắt phải phát đúng 1 unhandledrejection với reason là TypeError');
  const yeuCauChunk = nhatKyApp.filter((r) => r.path.startsWith('/chunk-cu.js'));
  kiem(yeuCauChunk.length === 1 && yeuCauChunk[0].status === 404, '14: server app phải nhận đúng 1 request chunk-cu.js và trả 404');
  console.log(`[14 import() chunk 404] listener error bubble thấy ${k.loiBubble.length}, capture thấy ${k.loiCapture.length}; unhandledrejection: ${k.unhandled[0]?.ten}: "${k.unhandled[0]?.reason}"`);
}
// 15, 16
{
  const k15 = kb['cache-khong-vary'];
  const k16 = kb['cache-co-vary'];
  const req = (vary) => nhatKyCdn.filter((r) => r.path === `/bieu-do.js?vary=${vary}`);
  kiem(k15.lan1 === 'load' && k15.lan2 === 'error', '15: không có Vary: Origin thì lần tải thứ hai (crossorigin) phải bị chặn');
  kiem(req(0).length === 1, '15: không có Vary: Origin thì lần hai lấy từ cache, server chỉ nhận 1 request');
  kiem(k16.lan1 === 'load' && k16.lan2 === 'load', '16: có Vary: Origin thì cả hai lần tải đều chạy');
  kiem(req(1).length === 2 && req(1)[1].origin !== '(không có)', '16: có Vary: Origin thì lần hai phải đi tới server, kèm header Origin');
  console.log(`[15 cache, không Vary] lần 1 no-cors = ${k15.lan1}, lần 2 crossorigin = ${k15.lan2}, server nhận ${req(0).length} request`);
  console.log(`[16 cache, có Vary: Origin] lần 1 no-cors = ${k16.lan1}, lần 2 crossorigin = ${k16.lan2}, server nhận ${req(1).length} request`);
}

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log('✓ Repro js-19 đạt kỳ vọng: lỗi async chỉ tới unhandledrejection, lỗi script khác origin bị ẩn cho tới khi có crossorigin + CORS');
