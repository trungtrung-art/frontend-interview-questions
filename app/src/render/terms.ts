import type { GlossaryOut } from '../../../shared/content-types';
import type { Lang } from '../lib/types';

let seq = 0;

/**
 * Gắn tooltip cho mọi <abbr class="term" data-term> (spec 6.2): rê chuột hoặc focus thì hiện
 * tên đầy đủ, nghĩa và phiên âm. Trả về hàm dọn dẹp.
 */
export function attachTerms(root: HTMLElement, terms: ReadonlyMap<string, GlossaryOut>, lang: Lang): () => void {
  const cleanups: (() => void)[] = [];
  for (const abbr of root.querySelectorAll<HTMLElement>('abbr.term[data-term]')) {
    const g = terms.get(abbr.dataset.term ?? '');
    if (!g) continue;

    const tip = document.createElement('span');
    tip.id = `term-tip-${++seq}`;
    tip.className = 'tip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    const head = document.createElement('strong');
    head.textContent = g.dayDu ? `${g.term} — ${g.dayDu}` : g.term;
    const nghia = document.createElement('span');
    nghia.textContent = lang === 'vi' ? g.vi : g.en;
    const am = document.createElement('span');
    am.className = 'tip-am';
    am.textContent = g.phatAm;
    tip.append(head, nghia, am);
    abbr.after(tip);
    abbr.tabIndex = 0;
    abbr.setAttribute('aria-describedby', tip.id);

    const show = () => {
      tip.hidden = false;
    };
    const hide = () => {
      tip.hidden = true;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    abbr.addEventListener('mouseenter', show);
    abbr.addEventListener('mouseleave', hide);
    abbr.addEventListener('focus', show);
    abbr.addEventListener('blur', hide);
    abbr.addEventListener('keydown', onKey);

    cleanups.push(() => {
      abbr.removeEventListener('mouseenter', show);
      abbr.removeEventListener('mouseleave', hide);
      abbr.removeEventListener('focus', show);
      abbr.removeEventListener('blur', hide);
      abbr.removeEventListener('keydown', onKey);
      abbr.removeAttribute('aria-describedby');
      abbr.removeAttribute('tabindex');
      tip.remove();
    });
  }
  return () => {
    for (const c of cleanups) c();
  };
}
