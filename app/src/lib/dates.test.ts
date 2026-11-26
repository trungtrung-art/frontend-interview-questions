import { describe, expect, it } from 'vitest';
import { congNgay, ngayDiaPhuong } from './dates';

describe('ngayDiaPhuong', () => {
  it('lấy ngày theo giờ địa phương, kể cả sát nửa đêm', () => {
    expect(ngayDiaPhuong(new Date(2026, 10, 26, 0, 0))).toBe('2026-11-26');
    expect(ngayDiaPhuong(new Date(2026, 10, 26, 23, 59))).toBe('2026-11-26');
  });
});

describe('congNgay', () => {
  it('qua tháng, qua năm, năm nhuận', () => {
    expect(congNgay('2026-11-26', 7)).toBe('2026-12-03');
    expect(congNgay('2026-12-30', 3)).toBe('2027-01-02');
    expect(congNgay('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('cộng 60 ngày', () => {
    expect(congNgay('2026-11-26', 60)).toBe('2027-01-25');
  });
});
