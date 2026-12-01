import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { danhDau, danhDauNode, tuKhoa } from './danh-dau';

describe('tuKhoa', () => {
  it('bỏ dấu, chữ thường, bỏ từ 1 ký tự, không trùng', () => {
    expect(tuKhoa('  Hủy  a giữa HỦY ')).toEqual(['huy', 'giua']);
  });
});

describe('danhDau', () => {
  it('không phân biệt dấu và hoa thường, giữ nguyên chữ gốc', () => {
    expect(danhDau('Hủy giữa chừng luồng chat', 'huy GIUA')).toBe('<mark>Hủy</mark> <mark>giữa</mark> chừng luồng chat');
  });

  it('khớp tiền tố, khớp nhiều lần', () => {
    expect(danhDau('Kafka và kafka', 'kaf')).toBe('<mark>Kaf</mark>ka và <mark>kaf</mark>ka');
  });

  it('đ khớp d', () => {
    expect(danhDau('Đơn giản', 'don')).toBe('<mark>Đơn</mark> giản');
  });

  it('giữ thẻ có sẵn, chỉ tô trong text node', () => {
    expect(danhDau('Dùng <code>useMemo</code> sai', 'usememo')).toBe('Dùng <code><mark>useMemo</mark></code> sai');
  });

  it('gộp các đoạn chồng nhau', () => {
    expect(danhDau('debounce', 'deb bounce')).toBe('<mark>debounce</mark>');
  });

  it('ký tự đặc biệt vẫn được escape', () => {
    expect(danhDau('a &lt; b kafka', 'kafka')).toBe('a &lt; b <mark>kafka</mark>');
  });

  it('từ khóa rỗng hoặc chỉ 1 ký tự thì không đổi', () => {
    expect(danhDau('Kafka', '')).toBe('Kafka');
    expect(danhDau('Kafka', 'k')).toBe('Kafka');
  });
});

describe('danhDauNode', () => {
  it('dựng bằng React node: giữ thẻ, tô trong text node, chữ gõ vào không thành HTML', () => {
    const { container } = render(<p>{danhDauNode('Dùng <code>useMemo</code> sai', 'usememo <b>')}</p>);
    expect(container.innerHTML).toBe('<p>Dùng <code><mark>useMemo</mark></code> sai</p>');
  });

  it('từ khóa rỗng thì giữ nguyên HTML', () => {
    const { container } = render(<p>{danhDauNode('a &lt; <em>b</em>', '')}</p>);
    expect(container.innerHTML).toBe('<p>a &lt; <em>b</em></p>');
  });
});
