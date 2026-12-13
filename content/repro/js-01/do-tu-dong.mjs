// Đo tự động trang index.html bằng Chromium của Playwright (tùy chọn, CI KHÔNG chạy file này).
// Cách chạy từ thư mục gốc dự án: node content/repro/js-01/do-tu-dong.mjs
// Bấm lần lượt ba nút A, B, C rồi đọc bảng kết quả mà chính trang đo.
// Kiểm: A có 0 khung hình trong lúc xử lý và task dài nhất gần bằng cả thời gian xử lý;
// trong trace của A, sự kiện RunMicrotasks dài nhất phủ gần hết thời gian xử lý (chuỗi microtask chạy liền);
// B có ít nhất 5 khung hình, C ít nhất 3, và cả B lẫn C không có long task (từ 50 ms trở lên).
// Không đạt thì in "✗ …" và thoát mã 1.
import { chromium } from '@playwright/test';

const url = new URL('./index.html', import.meta.url).href;
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(url);
  const kq = {};
  let microtaskDaiNhat = 0;
  for (const id of ['a', 'b', 'c']) {
    // Ghi trace cho cách A để thấy dấu vết riêng của chuỗi microtask bên trong task dài.
    if (id === 'a') {
      await browser.startTracing(page, { categories: ['devtools.timeline', 'v8.execute', 'toplevel'] });
    }
    await page.click(`#${id}`);
    await page.waitForSelector(`tr[data-cach="${id}"]`, { timeout: 60_000 });
    if (id === 'a') {
      const suKien = JSON.parse((await browser.stopTracing()).toString()).traceEvents;
      for (const e of suKien) {
        if (e.name === 'RunMicrotasks' && e.dur) microtaskDaiNhat = Math.max(microtaskDaiNhat, Math.round(e.dur / 1000));
      }
    }
    const hang = page.locator(`tr[data-cach="${id}"]`);
    kq[id] = {
      ten: await hang.locator('td').first().textContent(),
      ms: Number(await hang.locator('.ms').textContent()),
      khung: Number(await hang.locator('.khung').textContent()),
      lt: Number(await hang.locator('.lt').textContent()),
    };
    const r = kq[id];
    console.log(`[${r.ten}] xử lý ${r.ms} ms, ${r.khung} khung hình trong lúc xử lý, task dài nhất ${r.lt} ms`);
    if (id === 'a') console.log(`[${r.ten}] trace: sự kiện RunMicrotasks dài nhất ${microtaskDaiNhat} ms`);
  }
  const loi = [];
  if (kq.a.khung !== 0) loi.push(`A có ${kq.a.khung} khung hình, kỳ vọng 0`);
  if (kq.a.lt < kq.a.ms * 0.9) loi.push(`task dài nhất của A (${kq.a.lt} ms) không phủ gần hết thời gian xử lý (${kq.a.ms} ms)`);
  if (microtaskDaiNhat < kq.a.ms * 0.9) loi.push(`RunMicrotasks dài nhất của A (${microtaskDaiNhat} ms) không phủ gần hết thời gian xử lý (${kq.a.ms} ms)`);
  if (kq.b.khung < 5) loi.push(`B chỉ có ${kq.b.khung} khung hình, kỳ vọng ít nhất 5`);
  if (kq.c.khung < 3) loi.push(`C chỉ có ${kq.c.khung} khung hình, kỳ vọng ít nhất 3`);
  for (const id of ['b', 'c']) {
    if (kq[id].lt >= 50) loi.push(`${id.toUpperCase()} vẫn có long task ${kq[id].lt} ms, kỳ vọng không có task nào từ 50 ms trở lên`);
  }
  if (loi.length > 0) {
    for (const l of loi) console.log(`✗ ${l}`);
    process.exitCode = 1;
  } else {
    console.log('✓ Đạt: chuỗi .then() chạy thành một task liền, không khung hình nào được vẽ; chia lô và nhường bằng task mới thì có khung hình');
  }
} finally {
  await browser.close();
}
