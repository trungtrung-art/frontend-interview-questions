import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PAGES = ['/#/', '/#/mang/hieu-nang', '/#/cau/fx-01', '/#/tu-vung', '/#/tim?q=kafka', '/#/cai-dat'];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function viPham(page: Page, exclude?: string): Promise<string[]> {
  let builder = new AxeBuilder({ page }).withTags(TAGS);
  if (exclude) builder = builder.exclude(exclude);
  const r = await builder.analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const url of PAGES) {
    test(`axe (${scheme}) ${url}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto(url);
      await expect(page.locator('main h1')).toBeVisible();
      expect(await viPham(page)).toEqual([]);
    });
  }
}

test('axe: câu đã hiện đáp án, tooltip và popover bằng chứng đang mở', async ({ page }) => {
  await page.goto('/#/cau/fx-01');
  await page.getByRole('button', { name: 'Hiện đáp án' }).click();
  await expect(page.locator('.mermaid-svg > svg')).toHaveCount(1);
  await page.getByRole('button', { name: 'đã chạy (e1)' }).first().click();
  await page.locator('abbr.term').first().focus();
  // SVG do mermaid sinh ra có màu theo theme của mermaid, không thuộc CSS của app.
  expect(await viPham(page, '.mermaid-svg')).toEqual([]);
});
