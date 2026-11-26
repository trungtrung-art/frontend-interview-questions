import { expect, test } from '@playwright/test';

test('xuất sao lưu rồi nhập (ghi đè) vào một trình duyệt trống', async ({ page, browser }) => {
  await page.goto('/#/cau/fx-03');
  await page.getByRole('button', { name: 'Hiện đáp án' }).click();
  await page.getByRole('button', { name: 'Tạm', exact: true }).click();
  await expect(page.getByText(/Ôn lại vào/)).toBeVisible();

  await page.goto('/#/cai-dat');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất file sao lưu' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^on-tap-\d{4}-\d{2}-\d{2}\.json$/);
  const file = await download.path();

  const ctx2 = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const page2 = await ctx2.newPage();
  await page2.goto('/#/cau/fx-03');
  await expect(page2.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page2.getByText(/Đã ôn/)).toHaveCount(0);

  await page2.goto('/#/cai-dat');
  await page2.getByLabel('File sao lưu').setInputFiles(file);
  await page2.getByLabel('Ghi đè toàn bộ').check();
  await page2.getByRole('button', { name: 'Nhập', exact: true }).click();
  await expect(page2.getByRole('status')).toHaveText('Đã nhập sao lưu.');

  await page2.goto('/#/cau/fx-03');
  await expect(page2.getByText(/Đã ôn 1 lần/)).toBeVisible();
  await ctx2.close();
});

test('file sao lưu hỏng bị từ chối, dữ liệu cũ còn nguyên', async ({ page }) => {
  await page.goto('/#/cau/fx-01');
  await page.getByRole('button', { name: 'Hiện đáp án' }).click();
  await page.getByRole('button', { name: 'Chưa', exact: true }).click();
  await expect(page.getByText(/Ôn lại vào/)).toBeVisible();

  await page.goto('/#/cai-dat');
  await page.getByLabel('File sao lưu').setInputFiles({
    name: 'hong.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"phienBan":1}'),
  });
  await page.getByRole('button', { name: 'Nhập', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Không nhập được: cấu trúc không hợp lệ');

  await page.goto('/#/cau/fx-01');
  await expect(page.getByText(/Đã ôn 1 lần/)).toBeVisible();
});
