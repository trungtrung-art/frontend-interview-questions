import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContent, formatError } from '../../../scripts/content/build';
import { makeContent, type ContentData } from '../data/make-content';

// Không dùng `new URL('…', import.meta.url)` ở đây: trong project jsdom, Vite đổi cú pháp đó thành đường dẫn asset (http://localhost:3000/…).
export const FIXTURE_CONTENT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../e2e/fixtures/content');

let cached: ContentData | undefined;

/**
 * ContentData dựng từ app/e2e/fixtures/content: 3 câu fx-01..03, thuật ngữ INP và SSE,
 * trang ôn hieu-nang và backend (on-tap/).
 */
export function fixtureContent(): ContentData {
  if (!cached) {
    const r = buildContent(FIXTURE_CONTENT_DIR, undefined, { onTapDir: join(FIXTURE_CONTENT_DIR, 'on-tap') });
    if (!r.ok || !r.bundle) throw new Error(`Fixture lỗi:\n${r.errors.map(formatError).join('\n')}`);
    cached = makeContent(r.bundle);
  }
  return cached;
}
