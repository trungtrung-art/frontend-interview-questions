import { readFileSync } from 'node:fs';
import type { QuestionOut } from '../../shared/content-types';

/** questions.json của bản fixture (do `npm run content:fixture` sinh). */
export function fixtureQuestions(): QuestionOut[] {
  const url = new URL('../../generated/fixture-data/questions.json', import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8')) as QuestionOut[];
}

/** Số sơ đồ mermaid trong một ngôn ngữ của câu. */
export function soSoDo(q: QuestionOut, lang: 'vi' | 'en'): number {
  return q[lang].sections.reduce((n, s) => n + (s.html.match(/<pre class="mermaid">/g)?.length ?? 0), 0);
}
