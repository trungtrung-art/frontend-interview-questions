import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from '../test-helpers';
import { frontmatterRule } from './frontmatter';

describe('frontmatterRule', () => {
  it('fixture hợp lệ không có lỗi', () => {
    expect(frontmatterRule(parsed(), ctx())).toEqual([]);
  });

  it('tang sai giá trị', () => {
    const errors = frontmatterRule(parsed(validMd().replace('tang: sau', 'tang: rat-sau')), ctx());
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ rule: 'frontmatter', line: 1 });
    expect(errors[0].message).toContain('tang');
  });

  it('id phải trùng tên file', () => {
    const errors = frontmatterRule(parsed(validMd().replace('id: mau-01', 'id: mau-99')), ctx());
    expect(errors.map((e) => e.message).join()).toContain('trùng tên file');
  });

  it('mang phải có trong mang.yaml và trùng thư mục chứa file', () => {
    const errors = frontmatterRule(parsed(validMd().replace('mang: hieu-nang', 'mang: khong-co')), ctx());
    const text = errors.map((e) => e.message).join('\n');
    expect(text).toContain('mang.yaml');
    expect(text).toContain('cau-hoi/khong-co/');
  });

  it('thiếu cap-nhat', () => {
    const errors = frontmatterRule(parsed(validMd().replace('cap-nhat: 2026-11-26\n', '')), ctx());
    expect(errors[0].message).toContain('cap-nhat');
  });
});
