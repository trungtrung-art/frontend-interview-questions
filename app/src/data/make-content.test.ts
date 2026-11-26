import MiniSearch from 'minisearch';
import { describe, expect, it } from 'vitest';
import { SEARCH_OPTIONS } from '../../../shared/search-options';
import { fixtureContent } from '../test/fixture';
import { makeContent } from './make-content';

describe('makeContent', () => {
  it('giữ thứ tự dữ liệu và tạo Map tra cứu', () => {
    const c = fixtureContent();
    expect(c.questions.map((q) => q.id)).toEqual(['fx-01', 'fx-02', 'fx-03']);
    expect(c.questionById.get('fx-02')?.mang).toBe('ai-features');
    expect(c.areaById.get('backend')?.en).toBe('Backend for frontend developers');
    expect(c.termByName.get('SSE')?.dayDu).toBe('Server-Sent Events');
  });

  it('nội dung rỗng (repo hiện tại) vẫn tạo được', () => {
    const c = makeContent({ areas: [], questions: [], glossary: [], searchIndex: JSON.stringify(new MiniSearch(SEARCH_OPTIONS)) });
    expect(c.search('abc', true)).toEqual([]);
    expect(c.questionById.size).toBe(0);
  });
});
