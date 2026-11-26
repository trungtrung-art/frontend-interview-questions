import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from '../test-helpers';
import { relatedRule } from './related';

describe('relatedRule', () => {
  it('fixture hợp lệ không có lỗi (mau-02 có tồn tại)', () => {
    expect(relatedRule(parsed(), ctx())).toEqual([]);
  });

  it('trỏ tới id không tồn tại', () => {
    const errors = relatedRule(parsed(), ctx({ allIds: new Set(['mau-01']) }));
    expect(errors).toEqual([
      {
        file: 'cau-hoi/hieu-nang/mau-01.md',
        line: 1,
        rule: 'lien-quan',
        message: 'lien-quan trỏ tới "mau-02" nhưng không có câu nào mang id này',
      },
    ]);
  });

  it('không được trỏ về chính nó', () => {
    const errors = relatedRule(parsed(validMd().replace('lien-quan: [mau-02]', 'lien-quan: [mau-01]')), ctx());
    expect(errors[0].message).toBe('lien-quan không được trỏ về chính câu này');
  });
});
