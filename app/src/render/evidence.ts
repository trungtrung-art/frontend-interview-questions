import type { EvidenceOut } from '../../../shared/content-types';
import { EV_ICON, EV_LABEL } from '../../../shared/evidence-labels';
import type { Lang } from '../lib/types';

export interface EvidenceText {
  repro: string;
  nguon: string;
}

let seq = 0;

/** Biến mọi <button class="ev" data-ev> thành nút mở/đóng chi tiết bằng chứng. Trả về hàm dọn dẹp. */
export function attachEvidence(
  root: HTMLElement,
  items: readonly EvidenceOut[],
  lang: Lang,
  text: EvidenceText,
): () => void {
  const cleanups: (() => void)[] = [];
  for (const btn of root.querySelectorAll<HTMLButtonElement>('button.ev[data-ev]')) {
    const ev = items.find((e) => e.id === btn.dataset.ev);
    if (!ev) continue;

    const pop = document.createElement('span');
    pop.id = `ev-pop-${++seq}`;
    pop.className = 'ev-pop';
    pop.setAttribute('role', 'note');
    pop.hidden = true;
    const title = document.createElement('strong');
    title.textContent = `${EV_ICON[ev.loai]} ${EV_LABEL[lang][ev.loai]} (${ev.id})`;
    pop.append(title);
    if (ev.url) {
      const a = document.createElement('a');
      a.href = ev.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = `${text.nguon}: ${ev.url}`;
      pop.append(a);
    }
    if (ev.repro) {
      const code = document.createElement('code');
      code.textContent = `${text.repro}: content/${ev.repro}`;
      pop.append(code);
    }
    if (ev.ghiChu) {
      const note = document.createElement('span');
      note.textContent = ev.ghiChu;
      pop.append(note);
    }
    btn.after(pop);
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', pop.id);

    const setOpen = (open: boolean) => {
      pop.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    };
    const onClick = () => setOpen(pop.hidden);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pop.hidden) {
        setOpen(false);
        btn.focus();
      }
    };
    btn.addEventListener('click', onClick);
    btn.addEventListener('keydown', onKey);
    pop.addEventListener('keydown', onKey);

    cleanups.push(() => {
      btn.removeEventListener('click', onClick);
      btn.removeEventListener('keydown', onKey);
      pop.removeEventListener('keydown', onKey);
      btn.removeAttribute('aria-expanded');
      btn.removeAttribute('aria-controls');
      pop.remove();
    });
  }
  return () => {
    for (const c of cleanups) c();
  };
}
