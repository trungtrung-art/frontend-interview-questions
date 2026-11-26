import { EV_REF_RE } from '../markers';
import { lineAt, maskCode } from '../prose';
import type { Rule, ValidationError } from '../types';

const NUM_UNIT = /\d+(?:[.,]\d+)?\s?(?:milliseconds?|mili giây|seconds?|giây|phút|minutes?|percent|phần trăm|KiB|MiB|GiB|KB|MB|GB|req\/s|fps|ms|s|%)(?![\p{L}\p{N}])/giu;
const BOUNDARY = /[.!?](?=\s)|\n/g;

/** Khoảng [đầu, cuối) của câu chứa đoạn [from, to). */
export function sentenceBounds(text: string, from: number, to: number): [number, number] {
  let start = 0;
  for (const m of text.matchAll(BOUNDARY)) {
    const i = m.index!;
    const end = i + m[0].length;
    if (end <= from) start = end;
    else if (i >= to) return [start, i];
  }
  return [start, text.length];
}

export const numbersRule: Rule = (q) => {
  const errors: ValidationError[] = [];
  for (const lang of ['vi', 'en'] as const) {
    const b = q.blocks[lang];
    if (!b) continue;
    const text = maskCode(b.content);
    for (const m of text.matchAll(NUM_UNIT)) {
      const i = m.index!;
      const lineStart = text.lastIndexOf('\n', i) + 1;
      if (/^#{1,6}[ \t]/.test(text.slice(lineStart, lineStart + 7))) continue;
      const [s, e] = sentenceBounds(text, i, i + m[0].length);
      if (new RegExp(EV_REF_RE.source).test(text.slice(s, e))) continue;
      errors.push({
        file: q.file,
        line: lineAt(b.content, i, b.startLine),
        rule: 'so-lieu',
        message: `Con số "${m[0]}" cần nhãn bằng chứng {eN} trong cùng câu (đặt trước dấu chấm)`,
      });
    }
  }
  return errors;
};
