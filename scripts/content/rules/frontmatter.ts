import { basename, dirname } from 'node:path/posix';
import { formatIssues, FrontmatterSchema } from '../schemas';
import type { Rule, ValidationError } from '../types';

export const frontmatterRule: Rule = (q, ctx) => {
  const errors: ValidationError[] = [];
  const err = (message: string) => errors.push({ file: q.file, line: 1, rule: 'frontmatter', message });

  const r = FrontmatterSchema.safeParse(q.frontmatter);
  if (!r.success) {
    err(formatIssues(r.error));
    return errors;
  }
  const fm = r.data;

  const name = basename(q.file, '.md');
  if (fm.id !== name) err(`id "${fm.id}" phải trùng tên file "${name}"`);

  if (!ctx.areas.some((a) => a.id === fm.mang)) err(`mang "${fm.mang}" không có trong mang.yaml`);

  if (basename(dirname(q.file)) !== fm.mang) err(`file phải nằm trong thư mục cau-hoi/${fm.mang}/`);

  return errors;
};
