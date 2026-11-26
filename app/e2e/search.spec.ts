import { expect, test } from '@playwright/test';

test('mặc định chỉ tìm trong đề bài; bật "Tìm cả trong đáp án" thì URL có dapAn=1', async ({ page }) => {
  await page.goto('/#/tim?q=debounce');
  await expect(page.getByText('Không có kết quả')).toBeVisible();

  // Checkbox được điều khiển bởi URL nên dùng click(), không dùng check()
  await page.getByRole('checkbox', { name: 'Tìm cả trong đáp án' }).click();
  await expect(page).toHaveURL(/#\/tim\?q=debounce&dapAn=1$/);
  await expect(page.getByRole('link', { name: 'Gõ vào ô tìm kiếm thấy khựng' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Tìm cả trong đáp án' })).toBeChecked();
  await expect(page.getByRole('link', { name: 'Gõ vào ô tìm kiếm thấy khựng' })).toBeVisible();
});

test('ô tìm trên thanh trên cùng, gõ không dấu', async ({ page }) => {
  await page.goto('/#/');
  const box = page.getByRole('banner').getByRole('searchbox');
  await box.fill('huy giua chung');
  await box.press('Enter');
  await expect(page).toHaveURL(/#\/tim\?q=huy\+giua\+chung$/);
  await expect(page.getByRole('main').getByRole('listitem').first().getByRole('link')).toHaveText(
    'Hủy giữa chừng luồng chat AI đang stream',
  );
});
