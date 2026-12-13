import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { PageErrorBoundary } from './components/PageErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { StorageBanner } from './components/StorageBanner';
import { TopBar } from './components/TopBar';
import type { ContentData } from './data/make-content';
import { toHash, useRoute, type Route } from './lib/router';
import { ContentProvider, useContent } from './state/content';
import { ProgressProvider, useProgress } from './state/progress';
import { useI18n } from './state/use-i18n';
import type { ProgressStore } from './storage/store';

const TodayPage = lazy(() => import('./pages/TodayPage').then((m) => ({ default: m.TodayPage })));
const AreaPage = lazy(() => import('./pages/AreaPage').then((m) => ({ default: m.AreaPage })));
const QuestionPage = lazy(() => import('./pages/QuestionPage').then((m) => ({ default: m.QuestionPage })));
const GlossaryPage = lazy(() => import('./pages/GlossaryPage').then((m) => ({ default: m.GlossaryPage })));
const SearchPage = lazy(() => import('./pages/SearchPage').then((m) => ({ default: m.SearchPage })));
const OnTapListPage = lazy(() => import('./pages/OnTapListPage').then((m) => ({ default: m.OnTapListPage })));
const OnTapPage = lazy(() => import('./pages/OnTapPage').then((m) => ({ default: m.OnTapPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

function NotFound() {
  const { tr } = useI18n();
  return (
    <section className="space-y-4">
      <h1>{tr('chung.khongThay')}</h1>
      <p>
        <a className="lien-ket" href={toHash({ name: 'hom-nay' })}>
          {tr('chung.veHomNay')}
        </a>
      </p>
    </section>
  );
}

function Page({ route }: { route: Route }) {
  switch (route.name) {
    case 'hom-nay':
      return <TodayPage />;
    case 'mang':
      return <AreaPage route={route} />;
    case 'cau':
      return <QuestionPage key={route.id} id={route.id} />;
    case 'on-tap-ds':
      return <OnTapListPage />;
    case 'on-tap':
      return <OnTapPage mang={route.mang} muc={route.muc} />;
    case 'tu-vung':
      return <GlossaryPage key={String(route.flashcard)} flashcard={route.flashcard} />;
    case 'tim':
      return <SearchPage q={route.q} dapAn={route.dapAn} />;
    case 'cai-dat':
      return <SettingsPage />;
    case 'khong-thay':
      return <NotFound />;
  }
}

function textOf(html: string): string {
  return new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
}

/** Trang nào thì focus chuyển lại: đổi bộ lọc, ô tìm hay mục trong trang ôn (cùng trang) không tính. */
function pageKey(r: Route): string {
  return r.name === 'mang'
    ? `mang:${r.mang}`
    : r.name === 'cau'
      ? `cau:${r.id}`
      : r.name === 'on-tap'
        ? `on-tap:${r.mang}`
        : r.name;
}

function Shell() {
  const route = useRoute();
  const { areaById, questionById, onTapByMang } = useContent();
  const { lang } = useI18n();
  const { persistent } = useProgress();
  const { tr } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const truocRef = useRef<string | null>(null);
  const key = pageKey(route);
  const routeRef = useRef(route);
  routeRef.current = route;

  useEffect(() => setMenuOpen(false), [route]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMenuOpen(false);
      menuRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const tenTrang =
    route.name === 'hom-nay'
      ? tr('homNay.tieuDe')
      : route.name === 'mang'
        ? (areaById.get(route.mang)?.[lang] ?? tr('mang.khongThay'))
        : route.name === 'cau'
          ? questionById.has(route.id)
            ? textOf(questionById.get(route.id)![lang].tieuDe)
            : tr('cau.khongThay')
          : route.name === 'on-tap-ds'
            ? tr('onTap.tieuDe')
            : route.name === 'on-tap'
              ? onTapByMang.has(route.mang)
                ? textOf(onTapByMang.get(route.mang)!.tieuDe)
                : tr('onTap.khongThay')
              : route.name === 'tu-vung'
                ? tr('tuVung.tieuDe')
                : route.name === 'tim'
                  ? tr('tim.tieuDe')
                  : route.name === 'cai-dat'
                    ? tr('caiDat.tieuDe')
                    : tr('chung.khongThay');
  useEffect(() => {
    document.title = `${tenTrang} · ${tr('app.ten')}`;
  }, [tenTrang, tr]);

  // Đổi trang (không phải lần tải đầu): chuyển focus sang h1. Trang lazy có thể chưa render xong nên chờ h1 xuất hiện.
  useEffect(() => {
    const truoc = truocRef.current;
    truocRef.current = key;
    const main = mainRef.current;
    if (truoc === null || truoc === key || !main) return;
    // Mở trang ôn tại một mục: trang tự cuộn và đưa focus tới mục đó.
    const r = routeRef.current;
    if (r.name === 'on-tap' && r.muc) return;
    const thu = () => {
      const h1 = main.querySelector('h1');
      if (!h1) return false;
      h1.tabIndex = -1;
      h1.focus();
      return true;
    };
    if (thu()) return;
    const mo = new MutationObserver(() => {
      if (thu()) mo.disconnect();
    });
    mo.observe(main, { childList: true, subtree: true });
    const hetGio = setTimeout(() => {
      mo.disconnect();
      main.focus();
    }, 1500);
    return () => {
      mo.disconnect();
      clearTimeout(hetGio);
    };
  }, [key]);

  return (
    <>
      {/* Hash routing dùng hết phần #, nên "bỏ qua tới nội dung" là nút chuyển focus thay vì link #id. */}
      <button
        type="button"
        onClick={() => mainRef.current?.focus()}
        className="absolute -top-16 left-2 z-60 cursor-pointer rounded-full bg-thuong-hieu px-4 py-2 font-semibold text-tren-thuong-hieu focus:top-2"
      >
        {tr('nav.boQua')}
      </button>
      {!persistent && <StorageBanner />}
      <TopBar menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((o) => !o)} menuRef={menuRef} />
      {menuOpen && (
        <div aria-hidden="true" className="fixed inset-0 z-40 bg-chu/40 md:hidden" onClick={() => setMenuOpen(false)} />
      )}
      <div className="mx-auto grid max-w-7xl md:grid-cols-[17rem_minmax(0,1fr)]">
        <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />
        <main ref={mainRef} tabIndex={-1} className="min-w-0 px-4 pt-6 pb-28 focus:outline-none md:px-8">
          {/* Trang ôn rộng hơn để có cột mục lục bên phải; chính bài đọc vẫn giới hạn bề rộng dòng. */}
          <div className={route.name === 'on-tap' ? 'mx-auto max-w-6xl' : 'mx-auto max-w-3xl'}>
            <PageErrorBoundary key={key}>
              <Suspense fallback={<p role="status">{tr('chung.dangTai')}</p>}>
                <Page route={route} />
              </Suspense>
            </PageErrorBoundary>
          </div>
        </main>
      </div>
    </>
  );
}

export function App({ content, store, now }: { content: ContentData; store: ProgressStore; now?: () => Date }) {
  return (
    <ContentProvider content={content}>
      <ProgressProvider store={store} now={now}>
        <Shell />
      </ProgressProvider>
    </ContentProvider>
  );
}
