import { readFileSync } from 'node:fs';
import type { OnTapNoiDungOut, OnTapOut, QuestionOut } from '../../shared/content-types';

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

/** Các trang ôn của bộ dữ liệu đang được kiểm, kèm số sơ đồ trong mỗi trang. */
export function e2eOnTap(): { mang: string; soSoDo: number }[] {
  const doc = (f: string) => readFileSync(new URL(`../../${DU_LIEU}/${f}`, import.meta.url), 'utf8');
  return (JSON.parse(doc('on-tap.json')) as OnTapOut[]).map(({ mang }) => {
    const { html } = JSON.parse(doc(`on-tap/${mang}.json`)) as OnTapNoiDungOut;
    return { mang, soSoDo: html.match(/<pre class="mermaid">/g)?.length ?? 0 };
  });
}

/** Số sơ đồ mermaid trong một ngôn ngữ của câu. */
export function soSoDo(q: QuestionOut, lang: 'vi' | 'en'): number {
  return q[lang].sections.reduce((n, s) => n + (s.html.match(/<pre class="mermaid">/g)?.length ?? 0), 0);
}
