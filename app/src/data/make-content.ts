import type { AreaOut, GlossaryOut, QuestionOut } from '../../../shared/content-types';
import { createSearch, type SearchFn } from '../lib/search';

/** Đúng hình dạng 4 file JSON trong generated/data (và ContentBundle của kế hoạch A). */
export interface RawContent {
  areas: AreaOut[];
  questions: QuestionOut[];
  glossary: GlossaryOut[];
  /** Nội dung search-index.json (chuỗi JSON). */
  searchIndex: string;
}

export interface ContentData {
  areas: AreaOut[];
  questions: QuestionOut[];
  glossary: GlossaryOut[];
  areaById: Map<string, AreaOut>;
  questionById: Map<string, QuestionOut>;
  termByName: Map<string, GlossaryOut>;
  search: SearchFn;
}

export function makeContent(raw: RawContent): ContentData {
  return {
    areas: raw.areas,
    questions: raw.questions,
    glossary: raw.glossary,
    areaById: new Map(raw.areas.map((a) => [a.id, a])),
    questionById: new Map(raw.questions.map((q) => [q.id, q])),
    termByName: new Map(raw.glossary.map((g) => [g.term, g])),
    search: createSearch(raw.searchIndex),
  };
}
