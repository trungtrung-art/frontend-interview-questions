import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { EV_REF_RE } from '../markers';
import { lineAt, maskCode } from '../prose';
import { findHeadings } from '../sections';
import { EvidenceSchema, formatIssues, type Evidence } from '../schemas';
import type { ParsedQuestion, Rule, ValidationError } from '../types';

const RULE = 'bang-chung';
const README_SECTIONS = ['Mục đích', 'Lệnh chạy', 'Kết quả kỳ vọng'];

export function parseEvidence(q: ParsedQuestion): { items: Evidence[]; errors: ValidationError[] } {
  const items: Evidence[] = [];
  const errors: ValidationError[] = [];
  const b = q.blocks['bang-chung'];
  if (!b) return { items, errors: [{ file: q.file, rule: RULE, message: 'Thiếu khối :::bang-chung' }] };

  let data: unknown;
  try {
    data = parseYaml(b.content) ?? [];
  } catch (e) {
    errors.push({ file: q.file, line: b.startLine, rule: RULE, message: `Khối bang-chung không phải YAML hợp lệ: ${(e as Error).message}` });
    return { items, errors };
  }
  if (!Array.isArray(data)) {
    errors.push({ file: q.file, line: b.startLine, rule: RULE, message: 'Khối bang-chung phải là một danh sách' });
    return { items, errors };
  }

  data.forEach((item, i) => {
    const r = EvidenceSchema.safeParse(item);
    if (!r.success) {
      errors.push({ file: q.file, line: b.startLine, rule: RULE, message: `Bằng chứng thứ ${i + 1}: ${formatIssues(r.error)}` });
    } else if (items.some((x) => x.id === r.data.id)) {
      errors.push({ file: q.file, line: b.startLine, rule: RULE, message: `Bằng chứng ${r.data.id} bị trùng id` });
    } else {
      items.push(r.data);
    }
  });
  return { items, errors };
}

export function findEvidenceRefs(md: string): { id: string; index: number }[] {
  return [...maskCode(md).matchAll(EV_REF_RE)].map((m) => ({ id: m[1], index: m.index! }));
}

export const evidenceRule: Rule = (q, ctx) => {
  const { items, errors } = parseEvidence(q);
  const known = new Set(items.map((e) => e.id));
  const used = new Set<string>();

  for (const lang of ['vi', 'en'] as const) {
    const b = q.blocks[lang];
    if (!b) continue;
    for (const ref of findEvidenceRefs(b.content)) {
      used.add(ref.id);
      if (!known.has(ref.id)) {
        errors.push({
          file: q.file,
          line: lineAt(b.content, ref.index, b.startLine),
          rule: RULE,
          message: `{${ref.id}} không có trong khối bang-chung`,
        });
      }
    }
  }

  for (const ev of items) {
    if (!used.has(ev.id)) {
      errors.push({ file: q.file, rule: RULE, message: `Bằng chứng ${ev.id} không được dùng ở đâu` });
    }
    if (ev.loai === 'chay' && ev.repro) {
      const shown = `${ev.repro.replace(/\/?$/, '/')}README.md`;
      const readme = join(ctx.contentDir, ev.repro, 'README.md');
      if (!existsSync(readme)) {
        errors.push({ file: q.file, rule: RULE, message: `Bằng chứng ${ev.id}: không tìm thấy ${shown}` });
      } else {
        const text = readFileSync(readme, 'utf8');
        const headings = findHeadings(text);
        for (const s of README_SECTIONS.filter((s) => !headings.some((h) => h.level === 2 && h.text === s))) {
          errors.push({ file: q.file, rule: RULE, message: `Bằng chứng ${ev.id}: ${shown} thiếu mục ## ${s}` });
        }
      }
    }
  }
  return errors;
};
