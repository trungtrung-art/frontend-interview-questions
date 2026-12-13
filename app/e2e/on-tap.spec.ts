import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

// Trang ôn của fixture: app/e2e/fixtures/content/on-tap/hieu-nang.md và backend.md.

test('điểm vào: thanh bên → danh sách trang ôn → trang của mảng; trang mảng có nút "Mở trang ôn"', async ({ page }) => {
  await page.goto('/#/');
  await page.getByRole('navigation', { name: 'Các mảng' }).getByRole('link', { name: /Trang ôn/ }).click();
  await expect(page).toHaveURL(/#\/on-tap$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Trang ôn' })).toBeFocused();
  await page.getByRole('link', { name: 'Ôn nhanh: Hiệu năng' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ôn nhanh: Hiệu năng' })).toBeVisible();
  await expect(page).toHaveTitle('Ôn nhanh: Hiệu năng · Ôn phỏng vấn Senior Frontend');

  await page.goto('/#/mang/hieu-nang');
  await page.getByRole('link', { name: 'Mở trang ôn' }).click();
  await expect(page).toHaveURL(/#\/on-tap\/hieu-nang$/);
  await page.goto('/#/mang/ai-features');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mở trang ôn' })).toHaveCount(0);
});

test('desktop: mục lục dính bên phải; bấm mục lục cuộn tới đúng mục mà không phá router', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.goto('/#/on-tap/hieu-nang');
  const toc = page.getByRole('navigation', { name: 'Mục lục' });
  // <details> mục lục cho màn hình hẹp bị ẩn: chỉ còn một nav nhìn thấy.
  await expect(toc).toHaveCount(1);
  await expect(page.locator('details')).toBeHidden();
  await expect(page.locator('.mermaid-svg > svg')).toHaveCount(1);

  await toc.getByRole('link', { name: '2. Đo trước khi sửa' }).click();
  await expect(page).toHaveURL(/#\/on-tap\/hieu-nang\?muc=2-do-truoc-khi-sua$/);
  const h2 = page.getByRole('heading', { level: 2, name: '2. Đo trước khi sửa' });
  await expect(h2).toBeFocused();
  await expect(h2).toBeInViewport();
  // Heading không bị thanh trên che.
  const top = await h2.evaluate((el) => el.getBoundingClientRect().top);
  const day = await page.getByRole('banner').evaluate((el) => el.getBoundingClientRect().bottom);
  expect(top).toBeGreaterThanOrEqual(day);

  // Mục lục vẫn dính khi đã cuộn; mục đang đọc được đánh dấu và mở các ### của nó.
  await expect(toc).toBeInViewport();
  await expect(toc.getByRole('link', { name: '2. Đo trước khi sửa' })).toHaveAttribute('aria-current', 'location');
  await expect(toc.getByRole('link', { name: 'Cốt lõi' })).toHaveCount(2);

  // Back quay về đầu trang ôn (hash cũ), vẫn đúng trang.
  await page.goBack();
  await expect(page).toHaveURL(/#\/on-tap\/hieu-nang$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Ôn nhanh: Hiệu năng' })).toBeVisible();
});

test('link trong bài: #mục, trang ôn khác, câu hỏi', async ({ page }) => {
  await page.goto('/#/on-tap/hieu-nang');
  const bai = page.locator('.on-tap');
  await bai.getByRole('link', { name: 'mục INP' }).click();
  await expect(page).toHaveURL(/\?muc=1-inp-va-long-task$/);
  await expect(page.getByRole('heading', { level: 2, name: '1. INP và long task' })).toBeInViewport();

  await bai.getByRole('link', { name: 'câu fx-01' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Gõ vào ô tìm kiếm thấy khựng' })).toBeVisible();

  await page.goto('/#/on-tap/backend');
  await page.locator('.on-tap').getByRole('link', { name: 'mục đo của trang Hiệu năng' }).click();
  await expect(page).toHaveURL(/#\/on-tap\/hieu-nang\?muc=2-do-truoc-khi-sua$/);
  // Mở trang khác tại một mục: trang tự cuộn tới mục và đưa focus vào đó (không về h1).
  const h2 = page.getByRole('heading', { level: 2, name: '2. Đo trước khi sửa' });
  await expect(h2).toBeFocused();
  await expect(h2).toBeInViewport();
});

test('mở thẳng URL có ?muc= (sau khi tải lại trang) vẫn tới đúng mục, kể cả khi sơ đồ phía trên vẽ xong sau', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto('/#/on-tap/hieu-nang?muc=cot-loi-2');
  await expect(page.locator('.mermaid-svg > svg')).toHaveCount(1);
  await expect(page.locator('#cot-loi-2')).toBeInViewport();
});

test('mobile: mục lục thu gọn, mở ra chọn mục thì tự đóng; bảng cuộn ngang trong khung, trang không tràn', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/#/on-tap/hieu-nang');
  const tomTat = page.locator('details > summary');
  await expect(tomTat).toBeVisible();
  const toc = page.getByRole('navigation', { name: 'Mục lục' });
  await expect(toc).toBeHidden();
  await tomTat.click();
  await expect(toc).toBeVisible();
  await toc.getByRole('link', { name: '2. Đo trước khi sửa' }).click();
  await expect(toc).toBeHidden();
  const h2 = page.getByRole('heading', { level: 2, name: '2. Đo trước khi sửa' });
  await expect(h2).toBeInViewport();
  // Thanh trên cao hai hàng trên mobile vẫn không che heading.
  const top = await h2.evaluate((el) => el.getBoundingClientRect().top);
  const day = await page.getByRole('banner').evaluate((el) => el.getBoundingClientRect().bottom);
  expect(top).toBeGreaterThanOrEqual(day);

  const khung = page.getByRole('region', { name: 'Bảng, cuộn ngang để xem hết' });
  await expect(khung).toHaveAttribute('tabindex', '0');
  const kt = await khung.evaluate((el) => ({ cuon: el.scrollWidth, rong: el.clientWidth }));
  expect(kt.cuon).toBeGreaterThan(kt.rong);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('desktop rộng: bảng vừa khung thì không thành vùng cuộn (không thêm điểm dừng Tab thừa)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto('/#/on-tap/hieu-nang');
  await expect(page.locator('.bang-cuon')).toBeVisible();
  await expect(page.locator('.bang-cuon')).not.toHaveAttribute('tabindex');
});

test('sơ đồ vẽ theo theme, đổi sáng → tối thì vẽ lại', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/#/on-tap/hieu-nang');
  await expect(page.locator('.mermaid-svg[data-toi="false"] > svg')).toHaveCount(1);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('.mermaid-svg[data-toi="true"] > svg')).toHaveCount(1);
  await expect(page.locator('.mermaid-error')).toHaveCount(0);
});

test('tiếng Anh: nhãn tiếng Anh và dòng báo chỉ có bản tiếng Việt', async ({ page }) => {
  await page.goto('/#/on-tap/hieu-nang');
  await expect(page.getByRole('note')).toHaveCount(0);
  await page.getByRole('button', { name: /EN$/ }).click();
  await expect(page.getByRole('note')).toHaveText('This page is only available in Vietnamese for now.');
  await expect(page.getByRole('navigation', { name: 'Contents' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveAttribute('lang', 'vi');
});

test('tìm kiếm: kết quả mục trang ôn dẫn tới đúng mục', async ({ page }) => {
  await page.goto('/#/tim?q=profile');
  await page.getByRole('link', { name: /Đo trước khi sửa\s*:\s*Cốt lõi/ }).click();
  await expect(page).toHaveURL(/#\/on-tap\/hieu-nang\?muc=cot-loi-1$/);
  await expect(page.locator('#cot-loi-1')).toBeFocused();
  await expect(page.locator('#cot-loi-1')).toBeInViewport();
});

test('bản một file (file://): trang ôn nạp và vẽ sơ đồ', async ({ page }) => {
  const dir = fileURLToPath(new URL('../../dist-fixture-offline/', import.meta.url));
  await page.goto(`${pathToFileURL(`${dir}index.html`).href}#/on-tap/hieu-nang?muc=2-do-truoc-khi-sua`);
  await expect(page.getByRole('heading', { level: 1, name: 'Ôn nhanh: Hiệu năng' })).toBeVisible();
  await expect(page.locator('.mermaid-svg > svg')).toHaveCount(1);
  await expect(page.locator('[id="2-do-truoc-khi-sua"]')).toBeFocused();
});
