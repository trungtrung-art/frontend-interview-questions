import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadCatalog } from './catalog';
import { generate, type ContentBundle } from './generate';
import { parseQuestion } from './parse-question';
import type { ParsedQuestion, RuleContext, ValidationError } from './types';
import { validateQuestions } from './validate';

export interface BuildResult {
  ok: boolean;
  errors: ValidationError[];
  bundle?: ContentBundle;
}

export function formatError(e: ValidationError): string {
  return `${e.file}${e.line ? `:${e.line}` : ''} [${e.rule}] ${e.message}`;
}

/** Đọc + kiểm tra content/; nếu hợp lệ và có outDir thì ghi JSON vào outDir. */
export function buildContent(contentDir: string, outDir?: string): BuildResult {
  const { areas, glossary, errors } = loadCatalog(contentDir);

  const qDir = join(contentDir, 'cau-hoi');
  const files = existsSync(qDir)
    ? (readdirSync(qDir, { recursive: true }) as string[])
        .map((f) => f.replace(/\\/g, '/'))
        .filter((f) => f.endsWith('.md'))
        .sort()
    : [];

  const questions: ParsedQuestion[] = [];
  for (const f of files) {
    const { question, errors: parseErrors } = parseQuestion(`cau-hoi/${f}`, readFileSync(join(qDir, f), 'utf8'));
    errors.push(...parseErrors);
    if (parseErrors.length === 0) questions.push(question);
  }

  const ctx: RuleContext = {
    contentDir,
    areas,
    glossary,
    allIds: new Set(questions.map((q) => q.frontmatter.id).filter((x): x is string => typeof x === 'string')),
  };
  errors.push(...validateQuestions(questions, ctx));
  if (errors.length) return { ok: false, errors };

  const bundle = generate(questions, ctx);
  if (outDir) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'areas.json'), JSON.stringify(bundle.areas));
    writeFileSync(join(outDir, 'questions.json'), JSON.stringify(bundle.questions));
    writeFileSync(join(outDir, 'glossary.json'), JSON.stringify(bundle.glossary));
    writeFileSync(join(outDir, 'search-index.json'), bundle.searchIndex);
  }
  return { ok: true, errors: [], bundle };
}
