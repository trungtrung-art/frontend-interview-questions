import MiniSearch from 'minisearch';
import { describe, expect, it } from 'vitest';
import { SEARCH_OPTIONS } from '../../shared/search-options';
import { generate } from './generate';
import { ctx, parsed } from './test-helpers';

describe('generate', () => {
  const bundle = generate([parsed()], ctx());

  it('sinh câu hỏi với id, mã băm và hai ngôn ngữ', () => {
    const q = bundle.questions[0];
    expect(q).toMatchObject({ id: 'mau-01', mang: 'hieu-nang', tang: 'sau', tags: ['inp'], lienQuan: ['mau-02'], capNhat: '2026-11-26' });
    expect(q.maBam).toMatch(/^[0-9a-f]{12}$/);
    expect(q.vi.tieuDe).toBe('Tiêu đề mẫu');
    expect(q.en.tieuDe).toBe('Sample title');
    expect(q.bangChung).toEqual([{ id: 'e1', loai: 'nguon', url: 'https://web.dev/articles/inp' }]);
  });

  it('mã băm đổi khi nội dung đổi', () => {
    const other = generate([parsed(parsed().raw.replace('Đo trước.', 'Đo kỹ.'))], ctx());
    expect(other.questions[0].maBam).not.toBe(bundle.questions[0].maBam);
  });

  it('từ vựng kèm danh sách câu dùng nó', () => {
    expect(bundle.glossary).toEqual([
      {
        term: 'INP',
        dayDu: 'Interaction to Next Paint',
        vi: 'Độ trễ tương tác',
        en: 'Interaction latency',
        phatAm: '/aɪ ɛn ˈpiː/',
        cauHoi: ['mau-01'],
      },
    ]);
  });

  it('danh mục mảng đổi sang camelCase', () => {
    expect(bundle.areas[0]).toEqual({ id: 'hieu-nang', vi: 'Hiệu năng', en: 'Performance', nhom: 'loi-frontend', tang: 'sau', thuTu: 5 });
  });

  it('chỉ mục tìm kiếm nạp lại được và tìm không dấu', () => {
    const mini = MiniSearch.loadJSON(bundle.searchIndex, SEARCH_OPTIONS);
    expect(mini.search('tieu de mau').map((r) => r.id)).toEqual(['mau-01']);
    expect(mini.search('measure').map((r) => r.id)).toEqual(['mau-01']);
  });
});
