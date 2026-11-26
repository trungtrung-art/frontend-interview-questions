import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { StorageBanner } from './components/StorageBanner';
import { TopBar } from './components/TopBar';
import type { ContentData } from './data/make-content';
import { toHash, useRoute, type Route } from './lib/router';
import { ContentProvider } from './state/content';
import { ProgressProvider, useProgress } from './state/progress';
import { useI18n } from './state/use-i18n';
import type { ProgressStore } from './storage/store';

const TodayPage = lazy(() => import('./pages/TodayPage').then((m) => ({ default: m.TodayPage })));
const AreaPage = lazy(() => import('./pages/AreaPage').then((m) => ({ default: m.AreaPage })));
const QuestionPage = lazy(() => import('./pages/QuestionPage').then((m) => ({ default: m.QuestionPage })));
const GlossaryPage = lazy(() => import('./pages/GlossaryPage').then((m) => ({ default: m.GlossaryPage })));
const SearchPage = lazy(() => import('./pages/SearchPage').then((m) => ({ default: m.SearchPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

function NotFound() {
  const { tr } = useI18n();
  return (
    <section>
      <h1>{tr('chung.khongThay')}</h1>
      <p>
        <a href={toHash({ name: 'hom-nay' })}>{tr('chung.veHomNay')}</a>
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

function Shell() {
  const route = useRoute();
  const { persistent } = useProgress();
  const { tr } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => setMenuOpen(false), [route]);

  return (
    <>
      {/* Hash routing dùng hết phần #, nên "bỏ qua tới nội dung" là nút chuyển focus thay vì link #id. */}
      <button type="button" className="skip" onClick={() => mainRef.current?.focus()}>
        {tr('nav.boQua')}
      </button>
      {!persistent && <StorageBanner />}
      <TopBar menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((o) => !o)} />
      <div className="layout">
        <Sidebar open={menuOpen} />
        <main ref={mainRef} tabIndex={-1}>
          <Suspense fallback={<p role="status">{tr('chung.dangTai')}</p>}>
            <Page route={route} />
          </Suspense>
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
