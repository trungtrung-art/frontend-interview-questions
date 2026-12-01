import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { danhDauNode, tuKhoa } from './danh-dau';

/** HTML sau khi React dựng kết quả của danhDauNode. */
function html(s: string, q: string): string {
  return render(<p>{danhDauNode(s, q)}</p>).container.firstElementChild!.innerHTML;
}

describe('tuKhoa', () => {
  it('bỏ dấu, chữ thường, bỏ từ 1 ký tự, không trùng', () => {
    expect(tuKhoa('  Hủy  a giữa HỦY ')).toEqual(['huy', 'giua']);
  });
});

describe('danhDauNode', () => {
  it('không phân biệt dấu và hoa thường, giữ nguyên chữ gốc', () => {
    expect(html('Hủy giữa chừng luồng chat', 'huy GIUA')).toBe('<mark>Hủy</mark> <mark>giữa</mark> chừng luồng chat');
  });

  it('khớp tiền tố, khớp nhiều lần', () => {
    expect(html('Kafka và kafka', 'kaf')).toBe('<mark>Kaf</mark>ka và <mark>kaf</mark>ka');
  });

  it('đ khớp d', () => {
    expect(html('Đơn giản', 'don')).toBe('<mark>Đơn</mark> giản');
  });

  it('giữ thẻ có sẵn, chỉ tô trong text node', () => {
    expect(html('Dùng <code>useMemo</code> sai', 'usememo')).toBe('Dùng <code><mark>useMemo</mark></code> sai');
  });

  it('gộp các đoạn chồng nhau', () => {
    expect(html('debounce', 'deb bounce')).toBe('<mark>debounce</mark>');
  });

  it('ký tự đặc biệt vẫn được escape', () => {
    expect(html('a &lt; b kafka', 'kafka')).toBe('a &lt; b <mark>kafka</mark>');
  });

  it('từ khóa rỗng hoặc chỉ 1 ký tự thì không đổi', () => {
    expect(html('Kafka', '')).toBe('Kafka');
    expect(html('Kafka', 'k')).toBe('Kafka');
    expect(html('a &lt; <em>b</em>', '')).toBe('a &lt; <em>b</em>');
  });

  it('chữ gõ vào không thành HTML', () => {
    expect(html('Dùng <code>useMemo</code> sai', 'usememo <b>')).toBe('Dùng <code><mark>useMemo</mark></code> sai');
  });

  it('chỉ giữ thẻ cho phép và thuộc tính class, lang', () => {
    expect(html('<span class="x" lang="en" title="t" onclick="y">ab</span>', '')).toBe('<span class="x" lang="en">ab</span>');
    expect(html('<a href="javascript:x">kafka</a> <style>p{}</style>ok', 'kafka')).toBe('<mark>kafka</mark> ok');
    expect(html('<script>kafka()</script>ok', 'kafka')).toBe('ok');
  });

  it('chuỗi NFD: dấu tổ hợp sau điểm kết thúc nằm trong <mark>', () => {
    const { container } = render(<p>{danhDauNode('Hủy'.normalize('NFD'), 'hu')}</p>);
    expect(container.querySelector('mark')!.textContent).toBe('Hu\u0309');
  });
});
