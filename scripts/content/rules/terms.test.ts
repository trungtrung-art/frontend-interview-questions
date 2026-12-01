import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from '../test-helpers';
import { findTerms, termsRule } from './terms';

describe('findTerms', () => {
  it('tìm thuật ngữ ngoài code, bỏ qua trong code', () => {
    expect(findTerms('Có [[INP]] và `[[ABC]]`.').map((t) => t.term)).toEqual(['INP']);
  });
});

describe('termsRule', () => {
  it('fixture hợp lệ không có lỗi', () => {
    expect(termsRule(parsed(), ctx())).toEqual([]);
  });

  it('thuật ngữ chưa định nghĩa, báo đúng dòng', () => {
    const errors = termsRule(parsed(validMd().replace('Chỉ số [[INP]]', 'Chỉ số [[LCP]]')), ctx());
    expect(errors).toEqual([
      {
        file: 'cau-hoi/hieu-nang/mau-01.md',
        line: 13,
        rule: 'thuat-ngu',
        message: 'Thuật ngữ [[LCP]] chưa có trong tu-vung.yaml',
      },
    ]);
  });

  it('tên thuộc tính của Object.prototype không coi là đã định nghĩa', () => {
    const errors = termsRule(parsed(validMd().replace('Chỉ số [[INP]]', 'Chỉ số [[constructor]]')), ctx());
    expect(errors.map((e) => e.message)).toEqual(['Thuật ngữ [[constructor]] chưa có trong tu-vung.yaml']);
  });
});
