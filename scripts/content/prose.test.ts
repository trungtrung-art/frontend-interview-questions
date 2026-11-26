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

describe('splitCode: các kiểu fence', () => {
  const cases: [string, string, string][] = [
    ['fence thụt lề trong list', '- bước 1\n  ```js\n  const t = 300 // ms\n  ```\nsau', 'const t'],
    ['fence 4 backtick chứa ```', 'a\n````md\n```js\nconst z = 1\n```\n````\nb', 'const z'],
    ['fence ~~~', 'a\n~~~\nconst w = 2\n~~~\nb', 'const w'],
    ['fence chưa đóng', 'a\n```js\nconst u = 3\nvẫn là code', 'const u'],
  ];
  for (const [name, text, code] of cases) {
    it(name, () => {
      const segs = splitCode(text);
      expect(segs.some((s) => s.isCode && s.text.includes(code))).toBe(true);
      expect(segs.filter((s) => !s.isCode).some((s) => s.text.includes(code))).toBe(false);
      const masked = maskCode(text);
      expect(masked).not.toContain(code);
      expect(masked.length).toBe(text.length);
    });
  }
});
