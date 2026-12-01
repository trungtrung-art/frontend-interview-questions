import { describe, expect, it } from 'vitest';
import { docKhoiToken, doSangTuongDoi, tiLeTuongPhan } from './tuong-phan';

describe('doSangTuongDoi', () => {
  it('trắng là 1, đen là 0', () => {
    expect(doSangTuongDoi('#ffffff')).toBeCloseTo(1, 10);
    expect(doSangTuongDoi('#000000')).toBe(0);
  });

  it('không nhận màu không phải #rrggbb', () => {
    expect(() => doSangTuongDoi('#fff')).toThrow('Màu không hợp lệ: #fff');
    expect(() => doSangTuongDoi('red')).toThrow();
  });
});

describe('tiLeTuongPhan', () => {
  it('trắng/đen là 21:1, cùng màu là 1:1', () => {
    expect(tiLeTuongPhan('#ffffff', '#000000')).toBeCloseTo(21, 10);
    expect(tiLeTuongPhan('#6d28d9', '#6d28d9')).toBeCloseTo(1, 10);
  });

  it('#777777 trên trắng ≈ 4.48:1 (ví dụ kinh điển: chưa đạt 4.5)', () => {
    expect(tiLeTuongPhan('#777777', '#ffffff')).toBeCloseTo(4.478, 3);
  });

  it('không phụ thuộc thứ tự', () => {
    expect(tiLeTuongPhan('#1e1b4b', '#f5f3ff')).toBe(tiLeTuongPhan('#f5f3ff', '#1e1b4b'));
  });
});

describe('docKhoiToken', () => {
  const CSS = `
@theme static {
  --color-*: initial;
  --color-nen: #F5F3FF;
  --radius-sm: 0.375rem;
}
:root[data-theme='toi'] {
  color-scheme: dark;
  --color-nen: #13111c;
}`;

  it('chỉ lấy biến --color-* có giá trị hex 6 chữ số trong đúng khối, đổi về chữ thường', () => {
    expect(docKhoiToken(CSS, '@theme static {')).toEqual({ nen: '#f5f3ff' });
    expect(docKhoiToken(CSS, ":root[data-theme='toi'] {")).toEqual({ nen: '#13111c' });
  });

  it('bỏ qua biến nằm trong chú thích', () => {
    const css = '@theme static {\n  /* --color-an: #111111; */\n  --color-hien: #222222;\n}';
    expect(docKhoiToken(css, '@theme static {')).toEqual({ hien: '#222222' });
  });

  it('không thấy khối thì ném lỗi có tên khối', () => {
    expect(() => docKhoiToken(CSS, ':root.khong-co {')).toThrow('Không thấy khối ":root.khong-co {"');
  });
});
