import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from './test-helpers';
import { evidenceRule } from './rules/evidence';
import { frontmatterRule } from './rules/frontmatter';
import { numbersRule } from './rules/numbers';
import { rawHtmlRule } from './rules/raw-html';
import { relatedRule } from './rules/related';
import { sectionsRule } from './rules/sections';
import { termsRule } from './rules/terms';
import { RULES, validateQuestions } from './validate';

describe('validateQuestions', () => {
  it('RULES gồm đủ bảy quy tắc', () => {
    for (const r of [frontmatterRule, sectionsRule, termsRule, evidenceRule, relatedRule, numbersRule, rawHtmlRule]) {
      expect(RULES).toContain(r);
    }
  });

  it('fixture hợp lệ không có lỗi', () => {
    expect(validateQuestions([parsed()], ctx())).toEqual([]);
  });

  it('gom lỗi của mọi quy tắc', () => {
    const md = validMd().replace('tang: sau', 'tang: x').replace('là 480ms {e1}.', 'là 480ms.');
    const rules = validateQuestions([parsed(md)], ctx()).map((e) => e.rule);
    expect(rules).toContain('frontmatter');
    expect(rules).toContain('so-lieu');
  });

  it('báo id trùng giữa hai file', () => {
    const a = parsed(validMd(), 'cau-hoi/hieu-nang/mau-01.md');
    const b = parsed(validMd(), 'cau-hoi/react/mau-01.md');
    const dup = validateQuestions([a, b], ctx()).filter((e) => e.rule === 'id-trung');
    expect(dup).toEqual([
      {
        file: 'cau-hoi/react/mau-01.md',
        line: 1,
        rule: 'id-trung',
        message: 'id "mau-01" đã dùng ở cau-hoi/hieu-nang/mau-01.md',
      },
    ]);
  });
});
