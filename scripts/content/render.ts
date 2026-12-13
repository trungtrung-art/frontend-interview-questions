import { Marked } from 'marked';
import { EV_ICON, EV_LABEL } from '../../shared/evidence-labels';
import type { RenderedLang, RenderedSection } from '../../shared/content-types';
import { EV_REF_RE, TERM_RE } from './markers';
import { mapProse } from './prose';
import type { Evidence } from './schemas';
import { findHeadings, SECTION_KEYS } from './sections';
import type { Lang } from './types';

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Khối ```mermaid thành <pre class="mermaid"> để app vẽ; khối khác dùng renderer mặc định. Trang ôn dùng chung. */
export function renderCode({ text, lang }: { text: string; lang?: string }): string | false {
  if (lang === 'mermaid') return `<pre class="mermaid">${escapeHtml(text)}</pre>\n`;
  return false;
}

const marked = new Marked({ renderer: { code: renderCode } });

function inlineMarkers(md: string, lang: Lang, evidence: Evidence[]): string {
  return mapProse(md, (prose) =>
    prose
      .replace(TERM_RE, (_all, term: string) => {
        const t = escapeHtml(term);
        return `<abbr class="term" data-term="${t}">${t}</abbr>`;
      })
      .replace(EV_REF_RE, (all, id: string) => {
        const ev = evidence.find((e) => e.id === id);
        if (!ev) return all;
        return (
          `<button type="button" class="ev" data-ev="${id}" data-loai="${ev.loai}" ` +
          `aria-label="${EV_LABEL[lang][ev.loai]} (${id})">${EV_ICON[ev.loai]}</button>`
        );
      }),
  );
}

export function renderBlock(md: string, lang: Lang, evidence: Evidence[]): RenderedLang {
  const hs = findHeadings(md);
  const h1 = hs.find((h) => h.level === 1);
  const h2 = hs.filter((h) => h.level === 2);
  const sections: RenderedSection[] = h2.map((h, i) => {
    const end = i + 1 < h2.length ? h2[i + 1].index : md.length;
    const body = md.slice(h.end, end).trim();
    return {
      key: SECTION_KEYS[i],
      tieuDe: marked.parseInline(h.text, { async: false }) as string,
      html: marked.parse(inlineMarkers(body, lang, evidence), { async: false }) as string,
    };
  });
  return { tieuDe: h1 ? (marked.parseInline(h1.text, { async: false }) as string) : '', sections };
}
