import MiniSearch from 'minisearch';
import { FIELDS_DE_BAI, FIELDS_TAT_CA, SEARCH_OPTIONS, type SearchDoc } from '../../../shared/search-options';

export interface SearchHit {
  id: string;
  score: number;
}

/** dapAn = false: chỉ tìm trong đề bài (mặc định của #/tim). dapAn = true: tìm mọi mục. */
export type SearchFn = (q: string, dapAn: boolean) => SearchHit[];

export function createSearch(indexJson: string): SearchFn {
  const mini = MiniSearch.loadJSON<SearchDoc>(indexJson, SEARCH_OPTIONS);
  return (q, dapAn) => {
    if (!q.trim()) return [];
    return mini
      .search(q, { fields: [...(dapAn ? FIELDS_TAT_CA : FIELDS_DE_BAI)] })
      .map((r) => ({ id: String(r.id), score: r.score }));
  };
}
