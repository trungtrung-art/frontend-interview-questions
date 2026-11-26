import { Marked } from 'marked';
import type { LoaiBangChung, RenderedLang, RenderedSection } from '../../shared/content-types';
import { EV_REF_RE, TERM_RE } from './markers';
import { mapProse } from './prose';
import type { Evidence } from './schemas';
import { findHeadings, SECTION_KEYS } from './sections';
import type { Lang } from './types';

const EV_ICON: Record<LoaiBangChung, string> = { chay: '🧪', nguon: '📖', 'chua-kiem': '💭' };
const EV_LABEL: Record<Lang, Record<LoaiBangChung, string>> = {
  vi: { chay: 'đã chạy', nguon: 'có nguồn', 'chua-kiem': 'chưa kiểm' },
  en: { chay: 'reproduced', nguon: 'sourced', 'chua-kiem': 'unverified' },
};

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const marked = new Marked({
  renderer: {
    code({ text, lang }) {
      if (lang === 'mermaid') return `<pre class="mermaid">${escapeHtml(text)}</pre>\n`;
      return false;
    },
  },
});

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
      tieuDe: h.text,
      html: marked.parse(inlineMarkers(body, lang, evidence), { async: false }) as string,
    };
  });
  return { tieuDe: h1?.text ?? '', sections };
}
