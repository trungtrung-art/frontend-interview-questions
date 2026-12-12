// Repro js-19: hai origin trên máy mình để thấy lỗi nào tới được window.
// Chạy tay: cd content/repro/js-19 && node server.mjs   rồi mở URL được in ra.
// Origin "app" (trang chính) và origin "cdn" là cùng 127.0.0.1 nhưng khác cổng, nên khác origin.
// Không cần mạng, không cần gói ngoài.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Ghi lại header Sec-Fetch-Mode của từng request tới CDN, để thấy script tải ở chế độ cors hay no-cors.
export const nhatKyCdn = [];
// Ghi lại request tới server app (ngoài trang chính) và mã trạng thái trả về.
export const nhatKyApp = [];

// Script do "CDN" phục vụ. ?loai=nem-dong-bo : ném lỗi đồng bộ khi chạy.
//                          ?loai=reject     : gọi một hàm async ném lỗi mà không ai bắt.
// ?cors=1 thì gửi kèm Access-Control-Allow-Origin.
function noiDungScriptCdn(loai) {
  if (loai === 'nem-dong-bo') {
    return `window.__cdnDaChay = (window.__cdnDaChay || 0) + 1;
function veBieuDo(duLieu) { return duLieu.diem.length; }
veBieuDo({});
`;
  }
  return `window.__cdnDaChay = (window.__cdnDaChay || 0) + 1;
async function taiCauHinh() { throw new Error('cdn: tai cau hinh that bai'); }
taiCauHinh();
`;
}

export async function khoiDong() {
  const cdn = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    nhatKyCdn.push({ path: u.pathname + u.search, secFetchMode: req.headers['sec-fetch-mode'] ?? '(không có)', origin: req.headers.origin ?? '(không có)' });
    // /bieu-do.js: giống một CDN cấu hình "chỉ trả Access-Control-Allow-Origin khi request có Origin"
    // và cho cache 10 phút. ?vary=1 thì kèm Vary: Origin. Dùng để thấy cache trả lại bản response no-cors.
    if (u.pathname === '/bieu-do.js') {
      res.setHeader('content-type', 'text/javascript; charset=utf-8');
      res.setHeader('cache-control', 'public, max-age=600');
      if (req.headers.origin) res.setHeader('access-control-allow-origin', '*');
      if (u.searchParams.get('vary') === '1') res.setHeader('vary', 'Origin');
      res.end('window.__bieuDoDaChay = (window.__bieuDoDaChay || 0) + 1;\n');
      return;
    }
    if (u.pathname !== '/lib.js') {
      res.statusCode = 404;
      res.end('not found');
      return;
    }
    res.setHeader('content-type', 'text/javascript; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    if (u.searchParams.get('cors') === '1') res.setHeader('access-control-allow-origin', '*');
    res.end(noiDungScriptCdn(u.searchParams.get('loai')));
  });

  const app = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/' || u.pathname === '/index.html') {
      res.setHeader('content-type', 'text/html; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
      res.end(await readFile(new URL('./index.html', import.meta.url)));
      return;
    }
    // Mọi đường dẫn khác (kể cả /chunk-cu.js mà kịch bản 14 import) trả 404, giống chunk cũ đã bị xóa sau deploy.
    nhatKyApp.push({ path: u.pathname + u.search, status: 404 });
    res.statusCode = 404;
    res.end('not found');
  });

  await new Promise((r) => cdn.listen(0, '127.0.0.1', r));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  const cdnOrigin = `http://127.0.0.1:${cdn.address().port}`;
  const appOrigin = `http://127.0.0.1:${app.address().port}`;
  return {
    url: `${appOrigin}/?cdn=${encodeURIComponent(cdnOrigin)}`,
    appOrigin,
    cdnOrigin,
    dong: () => Promise.all([new Promise((r) => cdn.close(r)), new Promise((r) => app.close(r))]),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const s = await khoiDong();
  console.log(`Trang app:  ${s.url}`);
  console.log(`Origin CDN: ${s.cdnOrigin}  (khác cổng nên khác origin)`);
  console.log('Mở URL trên bằng trình duyệt, kết quả hiện trên trang và trong Console. Ctrl+C để dừng.');
}
