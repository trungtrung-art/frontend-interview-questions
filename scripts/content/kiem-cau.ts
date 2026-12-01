import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { loadBanDo } from './ban-do';
import { listQuestionFiles } from './build';
import { loadCatalog } from './catalog';
import { kiemMermaid } from './kiem-mermaid';
import { parseQuestion } from './parse-question';
import { docTuVungNhap, RULE_NHAP, truongKhac } from './tu-vung-nhap';
import type { Glossary, RuleContext, ValidationError } from './types';
import { validateQuestions } from './validate';

export interface KiemCauInput {
  /** Đường dẫn tuyệt đối tới content/. */
  contentDir: string;
  /** Đường dẫn tuyệt đối tới file câu, phải nằm trong content/cau-hoi/<mang>/. */
  file: string;
  /** Đường dẫn tuyệt đối tới các file thuật ngữ nháp; thuật ngữ trong đó coi như đã có trong tu-vung.yaml. */
  nhap: string[];
}

/** Đường dẫn posix của `abs` so với content/ (ví dụ `cau-hoi/react/react-07.md`, `.nhap/tu-vung-react-07.yaml`). */
function rel(contentDir: string, abs: string): string {
  return relative(contentDir, abs).replace(/\\/g, '/');
}

/**
 * Chạy đủ các quy tắc của `npm run content` (spec nền mục 5) cho MỘT câu, cộng parse thử sơ đồ Mermaid.
 * Khác build ở hai điểm: thuật ngữ nháp được coi như đã có; `lien-quan` chấp nhận cả id trong bản đồ.
 * Chỉ đọc, không ghi file nào.
 */
export async function kiemCau({ contentDir, file, nhap }: KiemCauInput): Promise<ValidationError[]> {
  const target = rel(contentDir, resolve(file));
  if (!/^cau-hoi\/[^/]+\/[^/]+\.md$/.test(target)) {
    return [{ file: target, rule: 'kiem-cau', message: 'File câu phải nằm ở content/cau-hoi/<mang>/<id>.md' }];
  }
  if (!existsSync(resolve(file))) return [{ file: target, rule: 'kiem-cau', message: 'Không tìm thấy file câu' }];

  const { areas, glossary: goc, errors } = loadCatalog(contentDir);

  const glossary: Glossary = { ...goc };
  for (const f of nhap) {
    const label = rel(contentDir, resolve(f));
    if (!existsSync(resolve(f))) {
      errors.push({ file: label, rule: RULE_NHAP, message: 'Không tìm thấy file thuật ngữ nháp' });
      continue;
    }
    const r = docTuVungNhap(readFileSync(resolve(f), 'utf8'), label);
    errors.push(...r.errors);
    for (const m of r.muc) {
      const daCo = goc[m.term];
      const khac = daCo ? truongKhac(daCo, m.entry) : [];
      if (khac.length) {
        errors.push({
          file: label,
          line: m.line,
          rule: RULE_NHAP,
          message: `Thuật ngữ "${m.term}" đã có trong tu-vung.yaml với ${khac.join(', ')} khác; dùng bản có sẵn (xóa khỏi file nháp) hoặc đặt tên khác`,
        });
      }
      glossary[m.term] = m.entry;
    }
  }

  const idKhac = new Map<string, string>();
  for (const f of listQuestionFiles(contentDir)) {
    if (f === target) continue;
    const id = parseQuestion(f, readFileSync(resolve(contentDir, f), 'utf8')).question.frontmatter.id;
    if (typeof id === 'string' && !idKhac.has(id)) idKhac.set(id, f);
  }
  const banDo = loadBanDo(contentDir, areas);

  const { question, errors: parseErrors } = parseQuestion(target, readFileSync(resolve(file), 'utf8'));
  errors.push(...parseErrors);
  if (parseErrors.length) return errors;

  const id = question.frontmatter.id;
  if (typeof id === 'string' && idKhac.has(id)) {
    errors.push({ file: target, line: 1, rule: 'id-trung', message: `id "${id}" đã dùng ở ${idKhac.get(id)}` });
  }

  const ctx: RuleContext = { contentDir, areas, glossary, allIds: new Set([...idKhac.keys(), ...banDo.ids]) };
  errors.push(...validateQuestions([question], ctx));
  errors.push(...(await kiemMermaid(question)));
  return errors;
}
