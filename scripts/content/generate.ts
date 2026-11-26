import { createHash } from 'node:crypto';
import MiniSearch from 'minisearch';
import { laDeBai, type AreaOut, type GlossaryOut, type QuestionOut, type RenderedLang } from '../../shared/content-types';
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

export function byCodePoint(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function htmlToText(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Văn bản của phần đề bài (deBai = true) hoặc phần đáp án (deBai = false), bỏ sơ đồ. */
function sectionText(l: RenderedLang, deBai: boolean): string {
  return htmlToText(
    l.sections
      .filter((s) => laDeBai(s.key) === deBai)
      .map((s) => s.html.replace(/<pre class="mermaid">[\s\S]*?<\/pre>/g, ' '))
      .join(' '),
  );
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
    .sort((a, b) => byCodePoint(a.id, b.id));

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
    .sort((a, b) => byCodePoint(a.term, b.term));

  const mini = new MiniSearch<SearchDoc>(SEARCH_OPTIONS);
  mini.addAll(
    questions.map((q) => ({
      id: q.id,
      mang: q.mang,
      tieuDeVi: htmlToText(q.vi.tieuDe),
      tieuDeEn: htmlToText(q.en.tieuDe),
      deBaiVi: sectionText(q.vi, true),
      deBaiEn: sectionText(q.en, true),
      tags: q.tags.join(' '),
      dapAnVi: sectionText(q.vi, false),
      dapAnEn: sectionText(q.en, false),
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
