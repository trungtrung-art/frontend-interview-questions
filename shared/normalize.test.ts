import { describe, expect, it } from 'vitest';
import { boDau, chuanHoaTuKhoa } from './normalize';

describe('boDau', () => {
  it('bỏ dấu thanh và dấu mũ', () => {
    expect(boDau('Hiệu năng ổn định')).toBe('Hieu nang on dinh');
  });
  it('đổi đ/Đ thành d/D (NFD không tách được đ)', () => {
    expect(boDau('Đo độ trễ')).toBe('Do do tre');
  });
});

describe('chuanHoaTuKhoa', () => {
  it('bỏ dấu và chuyển chữ thường', () => {
    expect(chuanHoaTuKhoa('Đánh Đổi')).toBe('danh doi');
  });
});
