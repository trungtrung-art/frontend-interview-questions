import { useState, type Ref } from 'react';
import { navigate, toHash, useRoute } from '../lib/router';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';

/** Spec 6.2: tìm kiếm, Hôm nay, Từ vựng, VI/EN, cài đặt. */
export function TopBar({
  menuOpen,
  onToggleMenu,
  menuRef,
}: {
  menuOpen: boolean;
  onToggleMenu: () => void;
  menuRef?: Ref<HTMLButtonElement>;
}) {
  const route = useRoute();
  const { doiCaiDat } = useProgress();
  const { lang, tr } = useI18n();
  const [q, setQ] = useState('');
  const khac = lang === 'vi' ? 'en' : 'vi';

  return (
    <header className="topbar">
      <button ref={menuRef} type="button" className="menu-btn" aria-expanded={menuOpen} aria-controls="thanh-ben" onClick={onToggleMenu}>
        {tr('nav.menu')}
      </button>
      <a className="brand" href={toHash({ name: 'hom-nay' })}>
        {tr('app.ten')}
      </a>
      <form
        role="search"
        aria-label={tr('tim.nhanh')}
        className="topbar-search"
        onSubmit={(e) => {
          e.preventDefault();
          navigate({ name: 'tim', q, dapAn: false });
        }}
      >
        <label htmlFor="topbar-q" className="sr-only">
          {tr('tim.nhanh')}
        </label>
        <input id="topbar-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="submit">{tr('tim.nut')}</button>
      </form>
      <nav aria-label={tr('nav.chinh')} className="topnav">
        <a href={toHash({ name: 'hom-nay' })} aria-current={route.name === 'hom-nay' ? 'page' : undefined}>
          {tr('nav.homNay')}
        </a>
        <a href={toHash({ name: 'tu-vung', flashcard: false })} aria-current={route.name === 'tu-vung' ? 'page' : undefined}>
          {tr('nav.tuVung')}
        </a>
        <a href={toHash({ name: 'cai-dat' })} aria-current={route.name === 'cai-dat' ? 'page' : undefined}>
          {tr('nav.caiDat')}
        </a>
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
