import { describe, expect, it } from 'vitest';
import { lineAt, mapProse, maskCode, splitCode } from './prose';

const md = 'a `x` b\n```js\nconst y = 1\n```\nc';

describe('splitCode', () => {
  it('tách inline code và fenced code khỏi văn xuôi', () => {
    expect(splitCode(md).map((s) => [s.text, s.isCode])).toEqual([
      ['a ', false],
      ['`x`', true],
      [' b\n', false],
      ['```js\nconst y = 1\n```', true],
      ['\nc', false],
    ]);
  });
});

describe('mapProse', () => {
  it('chỉ biến đổi văn xuôi', () => {
    expect(mapProse(md, (s) => s.toUpperCase())).toBe('A `x` B\n```js\nconst y = 1\n```\nC');
  });
});

describe('maskCode', () => {
  it('thay code bằng khoảng trắng, giữ nguyên độ dài và xuống dòng', () => {
    const masked = maskCode(md);
    expect(masked.length).toBe(md.length);
    expect(masked).not.toContain('const');
    expect(masked.startsWith('a     b\n')).toBe(true);
    expect(masked.split('\n').length).toBe(md.split('\n').length);
  });
});

describe('lineAt', () => {
  it('đổi vị trí ký tự thành số dòng, tính từ dòng bắt đầu', () => {
    expect(lineAt('a\nb\nc', 4, 10)).toBe(12);
    expect(lineAt('a\nb\nc', 0, 10)).toBe(10);
  });
});
