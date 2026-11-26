import { lineAt, maskCode } from '../prose';
import type { Rule, ValidationError } from '../types';

const TAG = /<\/?[A-Za-z][A-Za-z0-9-]*(?=[\s>/])/g;

export const rawHtmlRule: Rule = (q) => {
  const errors: ValidationError[] = [];
  for (const lang of ['vi', 'en'] as const) {
    const b = q.blocks[lang];
    if (!b) continue;
    for (const m of maskCode(b.content).matchAll(TAG)) {
      errors.push({
        file: q.file,
        line: lineAt(b.content, m.index!, b.startLine),
        rule: 'html-tho',
        message: `Thẻ HTML "${m[0]}" trong văn xuôi sẽ thành phần tử thật — hãy đặt trong backtick, vd. \`<input>\``,
      });
    }
  }
  return errors;
};
