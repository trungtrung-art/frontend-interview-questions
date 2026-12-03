import { TERM_RE } from '../markers';
import { lineAt, maskCode } from '../prose';
import type { Rule, ValidationError } from '../types';

export function findTerms(md: string): { term: string; index: number }[] {
  return [...maskCode(md).matchAll(TERM_RE)].map((m) => ({ term: m[1], index: m.index! }));
}

export const termsRule: Rule = (q, ctx) => {
  const errors: ValidationError[] = [];
  for (const lang of ['vi', 'en'] as const) {
    const b = q.blocks[lang];
    if (!b) continue;
    for (const t of findTerms(b.content)) {
      if (!Object.hasOwn(ctx.glossary, t.term)) {
        errors.push({
          file: q.file,
          line: lineAt(b.content, t.index, b.startLine),
          rule: 'thuat-ngu',
          message: `Thuật ngữ [[${t.term}]] chưa có trong tu-vung.yaml`,
        });
      }
    }
  }
  return errors;
};
