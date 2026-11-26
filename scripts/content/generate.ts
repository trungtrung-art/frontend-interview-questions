import { createHash } from 'node:crypto';
import MiniSearch from 'minisearch';
import type { AreaOut, GlossaryOut, QuestionOut, RenderedLang } from '../../shared/content-types';
import { SEARCH_OPTIONS, type SearchDoc } from '../../shared/search-options';
import { renderBlock } from './render';
import { parseEvidence } from './rules/evidence';
import { findTerms } from './rules/terms';
import { FrontmatterSchema } from './schemas';
import type { ParsedQuestion, RuleContext } from './types';

export interface ContentBundle {
  areas: AreaOut[];
  questions: QuestionOut[];
  glossary: GlossaryOut[];
  /** JSON của MiniSearch, nạp lại bằng MiniSearch.loadJSON(searchIndex, SEARCH_OPTIONS). */
  searchIndex: string;
}

function plainText(l: RenderedLang): string {
  return l.sections
    .map((s) => s.html.replace(/<[^>]+>/g, ' '))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Chỉ gọi sau khi validateQuestions() không trả lỗi nào. */
export function generate(parsedQuestions: ParsedQuestion[], ctx: RuleContext): ContentBundle {
  const questions: QuestionOut[] = parsedQuestions
    .map((q) => {
      const fm = FrontmatterSchema.parse(q.frontmatter);
      const ev = parseEvidence(q).items;
      return {
        id: fm.id,
        mang: fm.mang,
        tang: fm.tang,
        tags: fm.tags,
        lienQuan: fm['lien-quan'],
        capNhat: fm['cap-nhat'],
        maBam: createHash('sha256').update(q.raw).digest('hex').slice(0, 12),
        vi: renderBlock(q.blocks.vi!.content, 'vi', ev),
        en: renderBlock(q.blocks.en!.content, 'en', ev),
        bangChung: ev.map((e) => ({
          id: e.id,
          loai: e.loai,
          ...(e.repro && { repro: e.repro }),
          ...(e.url && { url: e.url }),
          ...(e['ghi-chu'] && { ghiChu: e['ghi-chu'] }),
        })),
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));

  const usage = new Map<string, Set<string>>();
  for (const q of parsedQuestions) {
    const id = String(q.frontmatter.id);
    for (const lang of ['vi', 'en'] as const) {
      for (const { term } of findTerms(q.blocks[lang]!.content)) {
        if (!usage.has(term)) usage.set(term, new Set());
        usage.get(term)!.add(id);
      }
    }
  }
  const glossary: GlossaryOut[] = Object.entries(ctx.glossary)
    .map(([term, g]) => ({
      term,
      ...(g['day-du'] && { dayDu: g['day-du'] }),
      vi: g.vi,
      en: g.en,
      phatAm: g['phat-am'],
      ...(g['vi-du'] && { viDu: g['vi-du'] }),
      cauHoi: [...(usage.get(term) ?? [])].sort(),
    }))
    .sort((a, b) => a.term.localeCompare(b.term));

  const mini = new MiniSearch<SearchDoc>(SEARCH_OPTIONS);
  mini.addAll(
    questions.map((q) => ({
      id: q.id,
      mang: q.mang,
      tieuDeVi: q.vi.tieuDe,
      noiDungVi: plainText(q.vi),
      tieuDeEn: q.en.tieuDe,
      noiDungEn: plainText(q.en),
      tags: q.tags.join(' '),
    })),
  );

  const areas: AreaOut[] = ctx.areas.map((a) => ({
    id: a.id,
    vi: a.vi,
    en: a.en,
    nhom: a.nhom,
    tang: a.tang,
    thuTu: a['thu-tu'],
  }));

  return { areas, questions, glossary, searchIndex: JSON.stringify(mini) };
}
