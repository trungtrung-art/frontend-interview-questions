import { describe, expect, it } from 'vitest';
import { fixtureContent } from '../test/fixture';

const ids = (q: string, dapAn: boolean) => fixtureContent().search(q, dapAn).map((h) => h.id);

describe('search', () => {
  it('mặc định chỉ tìm trong đề bài: từ chỉ có trong đáp án thì không ra', () => {
    expect(ids('debounce', false)).toEqual([]);
  });

  it('dapAn = true thì tìm cả trong đáp án', () => {
    expect(ids('debounce', true)).toEqual(['fx-01']);
  });

  it('tìm trong tiêu đề và tình huống của cả hai ngôn ngữ', () => {
    expect(ids('janky', false)).toEqual(['fx-01']);
    expect(ids('kafka', false)).toEqual(['fx-03']);
  });

  it('gõ không dấu vẫn ra câu có dấu', () => {
    expect(ids('huy giua chung', false)[0]).toBe('fx-02');
  });

  it('chuỗi rỗng hoặc chỉ có khoảng trắng thì không có kết quả', () => {
    expect(ids('   ', true)).toEqual([]);
  });
});
