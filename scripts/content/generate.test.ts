import MiniSearch from 'minisearch';
import { describe, expect, it } from 'vitest';
import { FIELDS_DE_BAI, FIELDS_TAT_CA, SEARCH_OPTIONS } from '../../shared/search-options';
import { byCodePoint, generate } from './generate';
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

  it('sắp xếp ổn định theo code point, bất kể thứ tự vào', () => {
    const two = parsed(
      parsed().raw.replace('id: mau-01', 'id: mau-02').replace('lien-quan: [mau-02]', 'lien-quan: [mau-01]'),
      'cau-hoi/hieu-nang/mau-02.md',
    );
    const out = generate([two, parsed()], ctx());
    expect(out.questions.map((q) => q.id)).toEqual(['mau-01', 'mau-02']);
    expect(out.glossary[0].cauHoi).toEqual(['mau-01', 'mau-02']);
    expect(['b', 'a', 'B'].sort(byCodePoint)).toEqual(['B', 'a', 'b']);
  });

  it('chỉ mục không chứa thực thể HTML hay nội dung sơ đồ', () => {
    const mini = MiniSearch.loadJSON(bundle.searchIndex, SEARCH_OPTIONS);
    expect(mini.search('gt')).toEqual([]);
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

  it('tách trường đề bài và đáp án: mặc định của app không lộ đáp án', () => {
    const mini = MiniSearch.loadJSON(bundle.searchIndex, SEARCH_OPTIONS);
    const deBai = { fields: [...FIELDS_DE_BAI] };
    const tatCa = { fields: [...FIELDS_TAT_CA] };
    // "useMemo" chỉ có trong mục Bẫy (phần đáp án)
    expect(mini.search('usememo', deBai)).toEqual([]);
    expect(mini.search('usememo', tatCa).map((r) => r.id)).toEqual(['mau-01']);
    // "Bạn làm gì?" nằm trong mục Câu hỏi, "Sample title" là tiêu đề tiếng Anh
    expect(mini.search('ban lam gi', deBai).map((r) => r.id)).toEqual(['mau-01']);
    expect(mini.search('sample', deBai).map((r) => r.id)).toEqual(['mau-01']);
  });
});
