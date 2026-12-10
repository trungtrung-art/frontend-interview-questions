// Kiểm tự động trang index.html bằng Chromium của Playwright (tùy chọn, `npm run repro` KHÔNG chạy file này).
// Cách chạy từ thư mục gốc dự án: node content/repro/react-27/do-tu-dong.mjs
// Cần Chromium của Playwright (npx playwright install chromium). Không cần mạng.
// Chỉ dùng bàn phím (focus nút mở rồi nhấn Enter) để trình duyệt ghi đúng phần tử đã mở dialog.
// Đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
import { chromium } from '@playwright/test';

const url = new URL('./index.html', import.meta.url).href;
const browser = await chromium.launch();
const loi = [];
const kiem = (dieuKien, moTa) => {
  console.log(`${dieuKien ? '✓' : '✗'} ${moTa}`);
  if (!dieuKien) loi.push(moTa);
};

try {
  const page = await browser.newPage();
  await page.goto(url);
  console.log(`Chromium ${browser.version()}`);
  const focus = () => page.evaluate(() => {
    const el = document.activeElement;
    return el ? (el.id ? '#' + el.id : el.tagName) : 'null';
  });
  const moBangBanPhim = async (id) => {
    await page.focus(id);
    await page.keyboard.press('Enter');
  };
  const nhanTab = async (soLan, shift = false) => {
    const chuoi = [];
    for (let i = 0; i < soLan; i++) {
      await page.keyboard.press(shift ? 'Shift+Tab' : 'Tab');
      chuoi.push(await focus());
    }
    return chuoi;
  };

  // A. Modal div
  await moBangBanPhim('#mo-div');
  kiem((await focus()) === '#div-ok', `A: mở modal div, focus vào #div-ok (thấy ${await focus()})`);
  const tabA = await nhanTab(3);
  console.log(`  A: Tab 3 lần -> ${tabA.join(' -> ')}`);
  kiem(!tabA.slice(1).every((id) => id.startsWith('#div-')), 'A: Tab đưa focus ra nội dung phía sau modal div');
  await page.focus('#div-dong');
  await page.keyboard.press('Enter');
  // Phần tử đang giữ focus bị ẩn: Chromium chỉnh lại focus ở lần cập nhật hiển thị kế tiếp, nên chờ hai khung hình rồi mới đọc.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  kiem((await focus()) === 'BODY', `A: đóng modal div, focus rơi về BODY thay vì #mo-div (thấy ${await focus()})`);

  // B. Dialog gốc
  await moBangBanPhim('#mo-goc');
  kiem((await focus()) === '#goc-ok', `B: showModal() đưa focus vào phần tử focus được đầu tiên #goc-ok (thấy ${await focus()})`);
  const tabB = await nhanTab(8);
  console.log(`  B: Tab 8 lần -> ${tabB.join(' -> ')}`);
  const raNgoai = tabB.filter((id) => !id.startsWith('#goc-') && id !== 'BODY');
  kiem(raNgoai.length === 0, 'B: Tab không bao giờ tới phần tử phía sau dialog');
  const tabBNguoc = await nhanTab(4, true);
  console.log(`  B: Shift+Tab 4 lần -> ${tabBNguoc.join(' -> ')}`);
  kiem(tabBNguoc.filter((id) => !id.startsWith('#goc-') && id !== 'BODY').length === 0, 'B: Shift+Tab không tới phần tử phía sau dialog');
  await page.focus('#goc-ok');
  const trongDialog = await page.evaluate(() => {
    document.getElementById('bg-truoc').focus();
    return {
      active: document.activeElement.id,
      modal: document.getElementById('goc').matches(':modal'),
    };
  });
  kiem(trongDialog.active === 'goc-ok' && trongDialog.modal, `B: gọi .focus() vào nút phía sau không có tác dụng vì nó inert (focus vẫn ở #${trongDialog.active}, :modal = ${trongDialog.modal})`);
  await page.keyboard.press('Escape');
  const sauEsc = await page.evaluate(() => ({ open: document.getElementById('goc').open, active: document.activeElement.id }));
  kiem(!sauEsc.open && sauEsc.active === 'mo-goc', `B: Esc đóng dialog và trả focus về #mo-goc (open = ${sauEsc.open}, focus #${sauEsc.active})`);
  await moBangBanPhim('#mo-goc');
  await page.focus('#goc-dong');
  await page.keyboard.press('Enter');
  kiem((await focus()) === '#mo-goc', `B: close() trả focus về #mo-goc (thấy ${await focus()})`);

  // C. Gỡ khỏi DOM khi đang mở
  await moBangBanPhim('#mo-go');
  kiem((await focus()) === '#go-ok', `C: mở, focus vào #go-ok (thấy ${await focus()})`);
  await page.focus('#go-dong');
  await page.keyboard.press('Enter');
  kiem((await focus()) === 'BODY', `C: gỡ dialog khỏi DOM khi còn mở rồi mới close(), focus rơi về BODY (thấy ${await focus()})`);

  // D. close() rồi mới gỡ
  await moBangBanPhim('#mo-dong-go');
  await page.focus('#donggo-dong');
  await page.keyboard.press('Enter');
  kiem((await focus()) === '#mo-dong-go', `D: close() khi còn trong DOM rồi mới gỡ, focus về #mo-dong-go (thấy ${await focus()})`);

  // E. Hiệu ứng khi đóng: close() trả focus ngay, dialog vẫn hiện trong lúc hiệu ứng chạy.
  await moBangBanPhim('#mo-hieu-ung');
  await page.waitForTimeout(800);
  await page.focus('#hu-dong');
  await page.keyboard.press('Enter');
  const ngaySauDong = await page.evaluate(() => {
    const d = document.getElementById('hu');
    return { open: d.open, active: document.activeElement.id, display: getComputedStyle(d).display, opacity: Number(getComputedStyle(d).opacity) };
  });
  kiem(!ngaySauDong.open && ngaySauDong.active === 'mo-hieu-ung', `E: ngay sau close(), open = ${ngaySauDong.open} và focus đã về #${ngaySauDong.active}`);
  kiem(ngaySauDong.display !== 'none' && ngaySauDong.opacity > 0, `E: dialog vẫn hiển thị trong lúc mờ dần (display = ${ngaySauDong.display}, opacity = ${ngaySauDong.opacity.toFixed(2)})`);
  await page.waitForTimeout(1500);
  const sauHieuUng = await page.evaluate(() => getComputedStyle(document.getElementById('hu')).display);
  kiem(sauHieuUng === 'none', `E: hiệu ứng xong thì dialog ẩn hẳn (display = ${sauHieuUng})`);

  // F, G. Bấm lớp phủ (góc trên trái, ngoài hộp dialog).
  await page.evaluate(() => { window.suKien = []; });
  await moBangBanPhim('#mo-mac-dinh');
  await page.mouse.click(5, 5);
  const g = await page.evaluate(() => ({ open: document.getElementById('md').open, suKien: window.suKien.join(', ') }));
  kiem(g.open && g.suKien === 'md:click:md', `G: dialog mặc định không đóng khi bấm lớp phủ, sự kiện click có đích là chính dialog (open = ${g.open}, sự kiện: ${g.suKien})`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.suKien = []; });
  await moBangBanPhim('#mo-closedby');
  await page.mouse.click(5, 5);
  await page.waitForTimeout(200); // sự kiện close được xếp hàng như một task, chờ nó bắn
  const f = await page.evaluate(() => ({ open: document.getElementById('cb').open, active: document.activeElement.id, suKien: window.suKien.join(', ') }));
  kiem(!f.open && f.suKien.includes('cb:close') && f.active === 'mo-closedby', `F: closedby="any" đóng khi bấm lớp phủ, bắn close và trả focus (open = ${f.open}, sự kiện: ${f.suKien}, focus #${f.active})`);

  // H. Cây trợ năng của Chromium: nút phía sau có còn với công nghệ hỗ trợ không.
  const cdp = await page.context().newCDPSession(page);
  const nutSauTrongCay = async () => {
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    return nodes.some((n) => !n.ignored && n.name?.value === 'Nút phía sau (trước)');
  };
  await moBangBanPhim('#mo-div');
  kiem(await nutSauTrongCay(), 'H: modal div đang mở, nút phía sau vẫn có trong cây trợ năng');
  await page.focus('#div-dong');
  await page.keyboard.press('Enter');
  await moBangBanPhim('#mo-goc');
  kiem(!(await nutSauTrongCay()), 'H: showModal() đang mở, nút phía sau không còn trong cây trợ năng');
  await page.keyboard.press('Escape');
} finally {
  await browser.close();
}

if (loi.length) {
  console.log(`✗ ${loi.length} kiểm tra không đạt`);
  process.exitCode = 1;
} else {
  console.log('✓ Trang index.html đạt kỳ vọng trên Chromium');
}
