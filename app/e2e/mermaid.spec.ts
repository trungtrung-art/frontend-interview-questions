import { expect, test } from '@playwright/test';
import { fixtureQuestions, soSoDo } from './helpers';

for (const q of fixtureQuestions()) {
  for (const lang of ['vi', 'en'] as const) {
    const n = soSoDo(q, lang);
    test(`mermaid ${q.id} (${lang}): ${n} sơ đồ vẽ được, không lỗi cú pháp`, async ({ page }) => {
      await page.goto(`/#/cau/${q.id}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      if (lang === 'en') await page.getByRole('button', { name: /EN$/ }).click();
      await page.getByRole('button', { name: lang === 'vi' ? 'Hiện đáp án' : 'Show answer' }).click();

      // Chờ mọi khối được xử lý (thành SVG hoặc thành hộp lỗi), rồi mới kết luận
      await expect(page.locator('.mermaid-svg > svg, .mermaid-error')).toHaveCount(n);
      await expect(page.locator('.mermaid-error')).toHaveCount(0);
      await expect(page.locator('pre.mermaid')).toHaveCount(0);
    });
  }
}
