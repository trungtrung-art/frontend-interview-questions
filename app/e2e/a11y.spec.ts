import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PAGES = [
  '/#/',
  '/#/mang/hieu-nang',
  '/#/cau/fx-01',
  '/#/tu-vung',
  '/#/tim?q=kafka',
  '/#/cai-dat',
  '/#/on-tap',
  '/#/on-tap/hieu-nang',
];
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

test('axe: chế độ flashcard, trước và sau khi lật thẻ', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/tu-vung?the=1');
  await expect(page.locator('main h1')).toBeVisible();
  expect(await viPham(page)).toEqual([]);
  await page.getByRole('button', { name: 'Lật thẻ' }).click();
  await expect(page.getByRole('button', { name: 'Chắc', exact: true })).toBeVisible();
  expect(await viPham(page)).toEqual([]);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`axe (${scheme}): menu đang mở trên màn hình 360px`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/#/');
    await expect(page.locator('main h1')).toBeVisible();
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('navigation', { name: 'Các mảng' })).toBeVisible();
    expect(await viPham(page)).toEqual([]);
  });

  test(`axe (${scheme}): trang ôn trên màn hình 360px, mục lục đang mở, bảng cuộn ngang`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/#/on-tap/hieu-nang');
    await expect(page.locator('main h1')).toBeVisible();
    await page.locator('details > summary').click();
    await expect(page.getByRole('navigation', { name: 'Mục lục' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Bảng, cuộn ngang để xem hết' })).toBeAttached();
    await expect(page.locator('.mermaid-svg > svg')).toHaveCount(1);
    // SVG do mermaid sinh ra có màu theo theme của mermaid, không thuộc CSS của app.
    expect(await viPham(page, '.mermaid-svg')).toEqual([]);
  });

  test(`axe (${scheme}): trang ôn ở desktop, đã cuộn tới một mục (mục lục bên đang đánh dấu)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 800 });
    await page.goto('/#/on-tap/hieu-nang?muc=2-do-truoc-khi-sua');
    await expect(page.locator('aside nav a[aria-current="location"]')).toBeVisible();
    await expect(page.locator('.mermaid-svg > svg')).toHaveCount(1);
    expect(await viPham(page, '.mermaid-svg')).toEqual([]);
  });

  test(`axe (${scheme}): băng cảnh báo khi IndexedDB không dùng được`, async ({ page }) => {
    await page.addInitScript(() => {
      IDBFactory.prototype.open = () => {
        throw new DOMException('IndexedDB bị chặn trong test', 'SecurityError');
      };
    });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.goto('/#/');
    await expect(page.getByRole('alert')).toContainText('Tiến độ sẽ không được lưu');
    expect(await viPham(page)).toEqual([]);
  });
}

test('axe (dark): câu đã hiện đáp án, tooltip và popover bằng chứng đang mở', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.goto('/#/cau/fx-01');
  await page.getByRole('button', { name: 'Hiện đáp án' }).click();
  await expect(page.locator('.mermaid-svg > svg')).toHaveCount(1);
  await page.getByRole('button', { name: 'đã chạy (e1)' }).first().click();
  await page.locator('abbr.term').first().focus();
  // SVG do mermaid sinh ra có màu theo theme của mermaid, không thuộc CSS của app.
  expect(await viPham(page, '.mermaid-svg')).toEqual([]);
});

// data-theme đặt qua trang Cài đặt (lưu vào IndexedDB), NGƯỢC với prefers-color-scheme của trình duyệt,
// để kiểm cả selector :root[data-theme='toi'] và :root:not([data-theme='sang']) của tokens.css.
for (const [scheme, giaoDien, giaTri] of [
  ['light', 'Tối', 'toi'],
  ['dark', 'Sáng', 'sang'],
] as const) {
  test(`axe (data-theme=${giaTri}, hệ thống ${scheme}): ${PAGES.length} trang`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.goto('/#/cai-dat');
    await page.getByRole('radio', { name: giaoDien }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', giaTri);
    for (const url of PAGES) {
      // Tải lại hẳn trang (không chỉ đổi hash) để data-theme được đọc lại từ IndexedDB.
      await page.goto('about:blank');
      await page.goto(url);
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', giaTri);
      expect(await viPham(page), url).toEqual([]);
    }
  });
}
