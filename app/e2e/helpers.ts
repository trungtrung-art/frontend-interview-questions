import { readFileSync } from 'node:fs';
import type { QuestionOut } from '../../shared/content-types';

/**
 * Thư mục dữ liệu mà E2E đọc. Mặc định là bản fixture (do `npm run content:fixture` sinh);
 * playwright.noi-dung.config.ts đặt E2E_DU_LIEU=generated/data để kiểm nội dung thật.
 */
const DU_LIEU = process.env.E2E_DU_LIEU ?? 'generated/fixture-data';

/** questions.json của bộ dữ liệu đang được kiểm. */
export function e2eQuestions(): QuestionOut[] {
  const url = new URL(`../../${DU_LIEU}/questions.json`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8')) as QuestionOut[];
}

/** Số sơ đồ mermaid trong một ngôn ngữ của câu. */
export function soSoDo(q: QuestionOut, lang: 'vi' | 'en'): number {
  return q[lang].sections.reduce((n, s) => n + (s.html.match(/<pre class="mermaid">/g)?.length ?? 0), 0);
}
