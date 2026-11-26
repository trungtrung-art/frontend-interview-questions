import type { Rule, ValidationError } from '../types';

export const relatedRule: Rule = (q, ctx) => {
  const list = q.frontmatter['lien-quan'];
  if (!Array.isArray(list)) return [];
  const errors: ValidationError[] = [];
  for (const x of list) {
    if (x === q.frontmatter.id) {
      errors.push({ file: q.file, line: 1, rule: 'lien-quan', message: 'lien-quan không được trỏ về chính câu này' });
    } else if (typeof x !== 'string' || !ctx.allIds.has(x)) {
      errors.push({
        file: q.file,
        line: 1,
        rule: 'lien-quan',
        message: `lien-quan trỏ tới "${String(x)}" nhưng không có câu nào mang id này`,
      });
    }
  }
  return errors;
};
