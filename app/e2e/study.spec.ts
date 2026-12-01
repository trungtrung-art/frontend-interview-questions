import { expect, test } from '@playwright/test';

test('mở câu → hiện đáp án → chấm → tải lại vẫn còn tiến độ', async ({ page }) => {
  await page.goto('/#/cau/fx-01');
  await expect(page.getByRole('heading', { level: 1, name: 'Gõ vào ô tìm kiếm thấy khựng' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cách xử lý' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Hiện đáp án' }).click();
  await expect(page.getByRole('heading', { name: 'Cách xử lý' })).toBeVisible();
  await page.getByRole('button', { name: 'Chắc', exact: true }).click();
  await expect(page.getByText(/Ôn lại vào \d{4}-\d{2}-\d{2}/)).toBeVisible();

  await page.reload();
  await expect(page.getByText(/Đã ôn 1 lần · hạn ôn \d{4}-\d{2}-\d{2}/)).toBeVisible();

  await page.goto('/#/');
  await expect(page.getByText(/2 câu mới · 0 câu ôn lại/)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('chỉ dùng bàn phím: Space hiện đáp án, phím 2 chấm Tạm', async ({ page }) => {
  await page.goto('/#/cau/fx-02');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByRole('heading', { name: 'Cách xử lý' })).toBeVisible();
  await page.keyboard.press('2');
  await expect(page.getByText(/Ôn lại vào/)).toBeVisible();
});
