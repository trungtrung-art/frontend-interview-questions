import { describe, expect, it } from 'vitest';
import { DICT, t, type TKey } from './i18n';

const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('t', () => {
  it('thay biến theo ngôn ngữ', () => {
    expect(t('vi', 'tim.ketQua', { n: 3 })).toBe('3 kết quả');
    expect(t('en', 'tim.ketQua', { n: 3 })).toBe('3 results');
    expect(t('vi', 'cau.daOn', { n: 2, han: '2026-11-29' })).toBe('Đã ôn 2 lần · hạn ôn 2026-11-29');
  });

  it('biến không được truyền thì giữ nguyên', () => {
    expect(t('vi', 'cau.onLaiVao')).toBe('Ôn lại vào {han}');
  });

  it('hai ngôn ngữ có cùng bộ khóa, cùng biến, không chuỗi rỗng', () => {
    expect(Object.keys(DICT.en).sort()).toEqual(Object.keys(DICT.vi).sort());
    for (const k of Object.keys(DICT.vi) as TKey[]) {
      expect(vars(DICT.en[k]), k).toEqual(vars(DICT.vi[k]));
      expect(DICT.en[k].trim(), k).not.toBe('');
    }
  });
});
