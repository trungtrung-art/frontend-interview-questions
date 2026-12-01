import { BookA, CalendarCheck, GraduationCap, Languages, Menu, Search, Settings } from 'lucide-react';
import { useRef, useState, type Ref } from 'react';
import { navigate, toHash, useRoute } from '../lib/router';
import { demHomNay } from '../lib/status';
import { usePhimTim } from '../lib/use-phim-tim';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { Kbd } from '../ui/Kbd';

const LINK_NAV =
  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-chu no-underline transition-colors duration-150 hover:bg-be-mat-2 hover:underline aria-[current=page]:bg-thuong-hieu-nhat aria-[current=page]:text-thuong-hieu focus-visible:transition-none';

/** Spec D1 mục 6.1: tên app, ô tìm lớn (phím /), Hôm nay · N, Từ vựng, Cài đặt, VI/EN, ô cho D2. */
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
  const { questions } = useContent();
  const { doiCaiDat, tienDo, homNay, caiDat } = useProgress();
  const { lang, tr } = useI18n();
  const [q, setQ] = useState('');
  const oTim = useRef<HTMLInputElement>(null);
  usePhimTim(oTim);
  const khac = lang === 'vi' ? 'en' : 'vi';
  // Cùng con số với thẻ hero trang Hôm nay: câu mới + câu ôn lại.
  const dem = demHomNay(questions, tienDo, homNay);
  const soHomNay = dem.moi + dem.onLai;

  return (
    <header className="sticky top-0 z-30 border-b border-vien/40 bg-be-mat">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2.5 md:gap-3">
        <button
          ref={menuRef}
          type="button"
          aria-expanded={menuOpen}
          aria-controls="thanh-ben"
          onClick={onToggleMenu}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-vien bg-be-mat px-3 py-1.5 text-sm font-semibold text-chu md:hidden"
        >
          <Menu aria-hidden="true" className="size-4" />
          {tr('nav.menu')}
        </button>
        <a href={toHash({ name: 'hom-nay' })} className="flex items-center gap-2 font-extrabold text-chu no-underline hover:underline">
          <span className="grid size-8 place-items-center rounded-xl bg-thuong-hieu text-tren-thuong-hieu">
            <GraduationCap aria-hidden="true" className="size-5" />
          </span>
          <span className="max-lg:sr-only">{tr('app.ten')}</span>
        </a>
        <form
          role="search"
          aria-label={tr('tim.nhanh')}
          className="order-last flex w-full items-center gap-2 md:order-none md:w-auto md:flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            navigate({ name: 'tim', q, dapAn: false });
          }}
        >
          <label htmlFor="topbar-q" className="sr-only">
            {tr('tim.nhanh')}
          </label>
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-chu-phu"
            />
            <input
              ref={oTim}
              id="topbar-q"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-keyshortcuts={caiDat.phimTat ? '/' : undefined}
              className="w-full rounded-full border border-vien bg-be-mat py-2 pr-10 pl-9 text-sm text-chu"
            />
            {caiDat.phimTat && (
              <Kbd aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2">
                /
              </Kbd>
            )}
          </div>
          <Button type="submit" bienThe="primary" co="sm">
            {tr('tim.nut')}
          </Button>
        </form>
        <nav aria-label={tr('nav.chinh')} className="flex items-center gap-1">
          <a
            href={toHash({ name: 'hom-nay' })}
            aria-current={route.name === 'hom-nay' ? 'page' : undefined}
            aria-describedby="dem-hom-nay"
            className={LINK_NAV}
          >
            <CalendarCheck aria-hidden="true" className="size-4" />
            <span>{tr('nav.homNay')}</span>
            <Badge aria-hidden="true">{soHomNay}</Badge>
          </a>
          <span id="dem-hom-nay" hidden>
            {tr('homNay.tongViec', { n: soHomNay })}
          </span>
          <a
            href={toHash({ name: 'tu-vung', flashcard: false })}
            aria-current={route.name === 'tu-vung' ? 'page' : undefined}
            className={LINK_NAV}
          >
            <BookA aria-hidden="true" className="size-4" />
            <span className="max-sm:sr-only">{tr('nav.tuVung')}</span>
          </a>
          <a
            href={toHash({ name: 'cai-dat' })}
            aria-current={route.name === 'cai-dat' ? 'page' : undefined}
            className={LINK_NAV}
          >
            <Settings aria-hidden="true" className="size-4" />
            <span className="max-sm:sr-only">{tr('nav.caiDat')}</span>
          </a>
        </nav>
        {/* D2 (game hóa) gắn nội dung vào đây. Rỗng thì không chiếm chỗ. */}
        <div data-slot="gamification" data-vi-tri="thanh-tren" className="empty:hidden" />
        {/*
          Chỉ ngôn ngữ đích nằm trong nút: chữ nhìn thấy phải nằm trong tên nút (WCAG 2.5.3).
          Nút là MỘT phần tử cố định, chỉ đổi chữ và tên, nên đổi ngôn ngữ xong focus vẫn ở nút (WCAG 2.4.3).
          `order-*` giữ VI bên trái, EN bên phải.
        */}
        <div className="inline-flex items-center gap-1 rounded-full border border-vien bg-be-mat-2 p-0.5 text-xs font-extrabold">
          <Languages aria-hidden="true" className="ml-1.5 size-4 text-chu-phu" />
          <span
            aria-hidden="true"
            className={cn(
              'rounded-full bg-thuong-hieu px-2 py-1 text-tren-thuong-hieu',
              lang === 'vi' ? 'order-1' : 'order-2',
            )}
          >
            {lang.toUpperCase()}
          </span>
          <button
            type="button"
            aria-label={`${tr('nav.doiNgonNgu')} ${khac.toUpperCase()}`}
            onClick={() => void doiCaiDat({ ngonNgu: khac })}
            className={cn(
              'min-h-6 min-w-6 cursor-pointer rounded-full px-2 py-1 text-chu-phu hover:text-chu',
              khac === 'vi' ? 'order-1' : 'order-2',
            )}
          >
            {khac.toUpperCase()}
          </button>
        </div>
      </div>
    </header>
  );
}
