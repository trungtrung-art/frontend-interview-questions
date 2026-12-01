import { expect, test } from '@playwright/test';

test('phím / đưa focus vào ô tìm nhanh; khi đã ở trong ô thì / là ký tự', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.locator('main h1')).toBeVisible();
  const oTim = page.getByRole('banner').getByRole('searchbox');
  await page.keyboard.press('/');
  await expect(oTim).toBeFocused();
  await expect(oTim).toHaveValue('');
  await oTim.press('/');
  await expect(oTim).toHaveValue('/');
});

test('màn hình hẹp: thanh bên là ngăn kéo; Escape đóng và trả focus về nút Menu', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/#/');
  const nav = page.getByRole('navigation', { name: 'Các mảng' });
  await expect(nav).toBeHidden();
  const menu = page.getByRole('button', { name: 'Menu' });
  await menu.click();
  await expect(nav).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(nav).toBeHidden();
  await expect(menu).toBeFocused();
});

test('hệ thống đổi sáng → tối khi đang xem câu: sơ đồ được vẽ lại theo màu mới', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/#/cau/fx-01');
  await page.getByRole('button', { name: 'Hiện đáp án' }).click();
  await expect(page.locator('.mermaid-svg[data-toi="false"] > svg')).toHaveCount(1);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('.mermaid-svg[data-toi="true"] > svg')).toHaveCount(1);
  await expect(page.locator('.mermaid-svg[data-toi="false"]')).toHaveCount(0);
  await expect(page.locator('.mermaid-error')).toHaveCount(0);
});

test('thanh chấm điểm dính đáy màn hình khi cuộn lên đầu câu', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 560 });
  await page.goto('/#/cau/fx-01');
  await page.getByRole('button', { name: 'Hiện đáp án' }).click();
  const cham = page.getByRole('group', { name: 'Tự chấm' });
  await expect(cham).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(cham).toBeInViewport();
  expect(await cham.evaluate((el) => getComputedStyle(el).position)).toBe('sticky');

  // Cuộn tới cuối: thanh về chỗ tự nhiên trong luồng, nằm trên mục Bằng chứng và không che nó.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const bangChung = page.locator('#muc-bang-chung');
  await expect(bangChung).toBeInViewport();
  await expect(async () => {
    const thanh = await cham.boundingBox();
    const muc = await bangChung.boundingBox();
    expect(thanh && muc).toBeTruthy();
    expect(thanh!.y + thanh!.height).toBeLessThanOrEqual(muc!.y);
  }).toPass();
});
