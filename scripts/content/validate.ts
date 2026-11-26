import { evidenceRule } from './rules/evidence';
import { frontmatterRule } from './rules/frontmatter';
import { numbersRule } from './rules/numbers';
import { rawHtmlRule } from './rules/raw-html';
import { relatedRule } from './rules/related';
import { sectionsRule } from './rules/sections';
import { termsRule } from './rules/terms';
import type { ParsedQuestion, Rule, RuleContext, ValidationError } from './types';

export const RULES: Rule[] = [frontmatterRule, sectionsRule, termsRule, evidenceRule, relatedRule, numbersRule, rawHtmlRule];

export function validateQuestions(questions: ParsedQuestion[], ctx: RuleContext): ValidationError[] {
  const errors: ValidationError[] = [];
  const seen = new Map<string, string>();
  for (const q of questions) {
    const id = q.frontmatter.id;
    if (typeof id === 'string') {
      const prev = seen.get(id);
      if (prev) errors.push({ file: q.file, line: 1, rule: 'id-trung', message: `id "${id}" đã dùng ở ${prev}` });
      else seen.set(id, q.file);
    }
    for (const rule of RULES) errors.push(...rule(q, ctx));
  }
  return errors;
}
