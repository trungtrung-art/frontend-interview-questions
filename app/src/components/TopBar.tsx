import { useState } from 'react';
import { navigate, toHash } from '../lib/router';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';

/** Spec 6.2: tìm kiếm, Hôm nay, Từ vựng, VI/EN, cài đặt. */
export function TopBar({ menuOpen, onToggleMenu }: { menuOpen: boolean; onToggleMenu: () => void }) {
  const { doiCaiDat } = useProgress();
  const { lang, tr } = useI18n();
  const [q, setQ] = useState('');
  const khac = lang === 'vi' ? 'en' : 'vi';

  return (
    <header className="topbar">
      <button type="button" className="menu-btn" aria-expanded={menuOpen} aria-controls="thanh-ben" onClick={onToggleMenu}>
        {tr('nav.menu')}
      </button>
      <a className="brand" href={toHash({ name: 'hom-nay' })}>
        {tr('app.ten')}
      </a>
      <form
        role="search"
        className="topbar-search"
        onSubmit={(e) => {
          e.preventDefault();
          navigate({ name: 'tim', q, dapAn: false });
        }}
      >
        <label htmlFor="topbar-q" className="sr-only">
          {tr('tim.nhan')}
        </label>
        <input id="topbar-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="submit">{tr('tim.nut')}</button>
      </form>
      <nav aria-label={tr('nav.chinh')} className="topnav">
        <a href={toHash({ name: 'hom-nay' })}>{tr('nav.homNay')}</a>
        <a href={toHash({ name: 'tu-vung', flashcard: false })}>{tr('nav.tuVung')}</a>
        <a href={toHash({ name: 'cai-dat' })}>{tr('nav.caiDat')}</a>
      </nav>
      <button
        type="button"
        aria-label={`${tr('nav.doiNgonNgu')} ${khac.toUpperCase()}`}
        onClick={() => void doiCaiDat({ ngonNgu: khac })}
      >
        {khac.toUpperCase()}
      </button>
    </header>
  );
}
