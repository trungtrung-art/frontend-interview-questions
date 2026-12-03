import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { kiemBanDo, loadBanDo, type CauDaCo } from './ban-do';
import { loadCatalog } from './catalog';
import { generate, type ContentBundle } from './generate';
import { parseQuestion } from './parse-question';
import type { ParsedQuestion, RuleContext, ValidationError } from './types';
import { validateQuestions } from './validate';

export interface BuildResult {
  ok: boolean;
  errors: ValidationError[];
  bundle?: ContentBundle;
  /** Số mục trong content/ban-do/*.yaml. Bản đồ chỉ được kiểm, không đi vào JSON của app. */
  soMucBanDo: number;
}

export function formatError(e: ValidationError): string {
  return `${e.file}${e.line ? `:${e.line}` : ''} [${e.rule}] ${e.message}`;
}

/** Mọi file câu hỏi dạng `cau-hoi/<mang>/<id>.md` (posix, tương đối so với content/), đã sắp xếp. */
export function listQuestionFiles(contentDir: string): string[] {
  const qDir = join(contentDir, 'cau-hoi');
  if (!existsSync(qDir)) return [];
  return (readdirSync(qDir, { recursive: true }) as string[])
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => `cau-hoi/${f}`);
}

/** id → mảng và file của các câu đã parse. Bỏ câu có id/mang không phải chuỗi; id trùng thì giữ câu đầu. */
export function cauDaCoTu(questions: ParsedQuestion[]): CauDaCo {
  const out: CauDaCo = new Map();
  for (const q of questions) {
    const { id, mang } = q.frontmatter;
    if (typeof id === 'string' && typeof mang === 'string' && !out.has(id)) out.set(id, { mang, file: q.file });
  }
  return out;
}

/** Đọc + kiểm tra content/; nếu hợp lệ và có outDir thì ghi JSON vào outDir. */
export function buildContent(contentDir: string, outDir?: string): BuildResult {
  const { areas, glossary, errors } = loadCatalog(contentDir);

  const questions: ParsedQuestion[] = [];
  for (const f of listQuestionFiles(contentDir)) {
    const { question, errors: parseErrors } = parseQuestion(f, readFileSync(join(contentDir, f), 'utf8'));
    errors.push(...parseErrors);
    if (parseErrors.length === 0) questions.push(question);
  }

  const banDo = loadBanDo(contentDir, areas);
  errors.push(...banDo.errors, ...kiemBanDo(banDo, cauDaCoTu(questions)));
  const soMucBanDo = banDo.ids.size;

  const ctx: RuleContext = {
    contentDir,
    areas,
    glossary,
    allIds: new Set(questions.map((q) => q.frontmatter.id).filter((x): x is string => typeof x === 'string')),
  };
  errors.push(...validateQuestions(questions, ctx));
  if (errors.length) return { ok: false, errors, soMucBanDo };

  const bundle = generate(questions, ctx);
  if (outDir) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'areas.json'), JSON.stringify(bundle.areas));
    writeFileSync(join(outDir, 'questions.json'), JSON.stringify(bundle.questions));
    writeFileSync(join(outDir, 'glossary.json'), JSON.stringify(bundle.glossary));
    writeFileSync(join(outDir, 'search-index.json'), bundle.searchIndex);
  }
  return { ok: true, errors: [], bundle, soMucBanDo };
}
