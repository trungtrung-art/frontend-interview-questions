import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { kiemBanDo, loadBanDo, type CauDaCo } from './ban-do';
import { loadCatalog } from './catalog';
import { generate, type ContentBundle } from './generate';
import { buildOnTap } from './on-tap';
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

export interface BuildOptions {
  /** Thư mục chứa on-tap/<mang>.md. Không truyền thì không có trang ôn. */
  onTapDir?: string;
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

/** Đọc + kiểm tra content/ (và trang ôn nếu có); nếu hợp lệ và có outDir thì ghi JSON vào outDir. */
export function buildContent(contentDir: string, outDir?: string, opts: BuildOptions = {}): BuildResult {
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
  const onTap = opts.onTapDir ? buildOnTap(opts.onTapDir, areas, ctx.allIds) : { trang: [], errors: [] };
  errors.push(...onTap.errors);
  if (errors.length) return { ok: false, errors, soMucBanDo };

  const bundle = generate(questions, ctx, onTap.trang);
  if (outDir) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'areas.json'), JSON.stringify(bundle.areas));
    writeFileSync(join(outDir, 'questions.json'), JSON.stringify(bundle.questions));
    writeFileSync(join(outDir, 'glossary.json'), JSON.stringify(bundle.glossary));
    writeFileSync(join(outDir, 'search-index.json'), bundle.searchIndex);
    // Chỉ mục nhỏ đi cùng bundle chính; HTML từng trang tách file để app nạp lười.
    writeFileSync(join(outDir, 'on-tap.json'), JSON.stringify(bundle.onTap));
    const onTapOut = join(outDir, 'on-tap');
    rmSync(onTapOut, { recursive: true, force: true });
    mkdirSync(onTapOut);
    for (const [mang, html] of Object.entries(bundle.onTapHtml)) {
      writeFileSync(join(onTapOut, `${mang}.json`), JSON.stringify({ mang, html }));
    }
  }
  return { ok: true, errors: [], bundle, soMucBanDo };
}
