import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

const DIR = fileURLToPath(new URL('../../dist-fixture-offline/', import.meta.url));

test('bản một file: chỉ có index.html, chạy qua file://, vẽ sơ đồ, lưu được tiến độ', async ({ page }) => {
  expect(readdirSync(DIR)).toEqual(['index.html']);
  const loi: string[] = [];
  page.on('pageerror', (e) => loi.push(e.message));

  await page.goto(`${pathToFileURL(`${DIR}index.html`).href}#/cau/fx-02`);
  await expect(page.getByRole('heading', { level: 1, name: 'Hủy giữa chừng luồng chat AI đang stream' })).toBeVisible();
  await page.getByRole('button', { name: 'Hiện đáp án' }).click();
  await expect(page.locator('.mermaid-svg > svg')).toHaveCount(2);
  await page.getByRole('button', { name: 'Chắc', exact: true }).click();
  await expect(page.getByText(/Ôn lại vào/)).toBeVisible();

  await page.reload();
  await expect(page.getByText(/Đã ôn 1 lần/)).toBeVisible();
  expect(loi).toEqual([]);
});

test('bản một file: 6 font woff2 nhúng sẵn, font được dùng, không có request ra ngoài', async ({ page }) => {
  const html = readFileSync(`${DIR}index.html`, 'utf8');
  expect(html.match(/data:font\/woff2;base64,/g)).toHaveLength(6);
  expect(html).not.toMatch(/url\([^)]*\.woff2?\)/);

  const ngoai: string[] = [];
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:')) ngoai.push(u);
  });
  await page.goto(`${pathToFileURL(`${DIR}index.html`).href}#/`);
  await expect(page.getByRole('heading', { level: 1, name: 'Hôm nay' })).toBeVisible();
  const daTai = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts]
      .filter((f) => f.family.replace(/["']/g, '') === 'Be Vietnam Pro' && f.status === 'loaded')
      .map((f) => f.weight);
  });
  expect(daTai.length).toBeGreaterThan(0);
  expect(ngoai).toEqual([]);
});
