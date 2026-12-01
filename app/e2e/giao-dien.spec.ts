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
