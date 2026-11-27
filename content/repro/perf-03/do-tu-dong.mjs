// Đo tự động trang index.html bằng Chromium của Playwright (tùy chọn, CI KHÔNG chạy file này).
// Cách chạy từ thư mục gốc dự án: node content/repro/perf-03/do-tu-dong.mjs
// Gõ "rea" vào từng ô (mỗi phím cách nhau 300 ms), ở hai mức CPU: bình thường và chậm 4 lần,
// rồi in "tương tác chậm nhất" mà chính trang đo bằng Event Timing API.
import { chromium } from '@playwright/test';

const url = new URL('./index.html', import.meta.url).href;
const browser = await chromium.launch();
try {
  for (const rate of [1, 4]) {
    const page = await browser.newPage();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    await page.goto(url);
    for (const id of ['a', 'b']) {
      await page.click(`#${id}`);
      await page.keyboard.type('rea', { delay: 300 });
      await page.waitForTimeout(500);
    }
    const a = await page.textContent('#a-max');
    const b = await page.textContent('#b-max');
    console.log(`CPU chậm ${rate} lần: ô A = ${a} ms, ô B = ${b} ms`);
    await page.close();
  }
} finally {
  await browser.close();
}
