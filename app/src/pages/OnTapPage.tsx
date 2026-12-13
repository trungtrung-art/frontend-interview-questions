import { ListTree } from 'lucide-react';
import { use, useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import type { MucOnTap, OnTapOut } from '../../../shared/content-types';
import { RichHtml } from '../components/RichHtml';
import { navigate, parseHash, toHash } from '../lib/router';
import { useContent } from '../state/content';
import { useI18n } from '../state/use-i18n';
import { cn } from '../ui/cn';

const KHONG_BANG_CHUNG = [] as const;

/** Mục ## chứa mục `id` (chính nó nếu là ##). */
function mucCha(mucLuc: readonly MucOnTap[], id: string | undefined): string | undefined {
  let cha: string | undefined;
  for (const m of mucLuc) {
    if (m.cap === 2) cha = m.id;
    if (m.id === id) return cha;
  }
  return undefined;
}

/** Heading cuối cùng đã cuộn qua mép trên (dưới thanh trên): mục đang đọc. */
function mucDangDoc(root: HTMLElement): string | undefined {
  let id: string | undefined;
  for (const h of root.querySelectorAll<HTMLElement>('h2[id], h3[id]')) {
    if (h.getBoundingClientRect().top > 120) break;
    id = h.id;
  }
  return id;
}

/** Khung bảng cuộn ngang: chỉ khi thật sự tràn mới thành vùng có tên và nhận focus (để cuộn bằng bàn phím). */
function ganBangCuon(root: HTMLElement, nhan: string): void {
  for (const el of root.querySelectorAll<HTMLElement>('.bang-cuon')) {
    if (el.scrollWidth > el.clientWidth + 1) {
      el.tabIndex = 0;
      el.setAttribute('role', 'region');
      el.setAttribute('aria-label', nhan);
    } else {
      el.removeAttribute('tabindex');
      el.removeAttribute('role');
      el.removeAttribute('aria-label');
    }
  }
}

function MucLuc({ trang, dangDoc }: { trang: OnTapOut; dangDoc?: string }) {
  const cha = mucCha(trang.mucLuc, dangDoc);
  const h2 = trang.mucLuc.filter((m) => m.cap === 2);
  const link = (m: MucOnTap, nho: boolean) => (
    <a
      href={toHash({ name: 'on-tap', mang: trang.mang, muc: m.id })}
      aria-current={m.id === dangDoc ? 'location' : undefined}
      className={cn(
        'block rounded-lg px-2 py-1 text-chu no-underline hover:bg-be-mat-2 hover:underline',
        'aria-[current=location]:bg-thuong-hieu-nhat aria-[current=location]:font-bold aria-[current=location]:text-thuong-hieu',
        nho ? 'text-sm' : 'text-sm font-semibold',
      )}
      dangerouslySetInnerHTML={{ __html: m.tieuDe }}
    />
  );
  return (
    <ol lang="vi" className="space-y-0.5">
      {h2.map((m) => {
        // Chỉ mở ### của mục đang đọc để mục lục không dài quá.
        const sau = m.id === cha ? trang.mucLuc.slice(trang.mucLuc.indexOf(m) + 1) : [];
        const het = sau.findIndex((x) => x.cap === 2);
        const h3 = het === -1 ? sau : sau.slice(0, het);
        return (
          <li key={m.id}>
            {link(m, false)}
            {h3.length > 0 && (
              <ol className="mt-0.5 mb-1 ml-3 space-y-0.5 border-l border-vien/40 pl-2">
                {h3.map((x) => (
                  <li key={x.id}>{link(x, true)}</li>
                ))}
              </ol>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function NoiDung({ trang, html, muc }: { trang: OnTapOut; html: string; muc?: string }) {
  const { areaById } = useContent();
  const { lang, tr } = useI18n();
  const area = areaById.get(trang.mang);
  const rootRef = useRef<HTMLElement>(null);
  const [dangDoc, setDangDoc] = useState(muc);
  const [moMucLuc, setMoMucLuc] = useState(false);

  const cuonToi = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.tabIndex = -1;
    el.scrollIntoView?.({ block: 'start' });
    // Đưa focus tới mục để trình đọc màn hình và phím Tab tiếp tục từ đó.
    el.focus({ preventScroll: true });
    setDangDoc(id);
  }, []);

  // Route có ?muc= (link trong bài, mục lục, kết quả tìm kiếm, mở thẳng URL): cuộn tới mục.
  useEffect(() => {
    if (muc) cuonToi(muc);
  }, [muc, cuonToi]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let khung = 0;
    const capNhat = () => {
      khung = 0;
      const id = mucDangDoc(root);
      if (id) setDangDoc(id);
    };
    const onScroll = () => {
      if (!khung) khung = requestAnimationFrame(capNhat);
    };
    const onResize = () => ganBangCuon(root, tr('onTap.cuonNgang'));
    onResize();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(khung);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [html, tr]);

  // Link tới mục trong cùng trang: tự xử lý để bấm lại đúng mục đang ở trên URL vẫn cuộn tới đó.
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target instanceof Element ? e.target.closest('a') : null;
    const href = a?.getAttribute('href');
    if (!href?.startsWith('#/on-tap/')) return;
    const r = parseHash(href);
    if (r.name !== 'on-tap' || r.mang !== trang.mang || !r.muc) return;
    e.preventDefault();
    setMoMucLuc(false);
    if (window.location.hash === href) cuonToi(r.muc);
    else navigate(r);
  };

  return (
    <article ref={rootRef} onClick={onClick} className="space-y-6">
      <header className="space-y-2">
        {area && (
          <p className="text-sm">
            <a className="lien-ket" href={toHash({ name: 'mang', mang: area.id })}>
              {area[lang]}
            </a>
            <span aria-hidden="true" className="text-chu-phu">
              {' '}
              /{' '}
            </span>
            <span className="text-chu-phu">{tr('onTap.nhan')}</span>
          </p>
        )}
        <h1 lang="vi" dangerouslySetInnerHTML={{ __html: trang.tieuDe }} />
        {lang !== 'vi' && (
          <p role="note" className="text-sm text-chu-phu">
            {tr('onTap.chiTiengViet')}
          </p>
        )}
      </header>

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_15rem] xl:gap-10">
        <div className="min-w-0">
          <details
            open={moMucLuc}
            onToggle={(e) => setMoMucLuc(e.currentTarget.open)}
            className="mb-6 rounded-2xl border border-vien/40 bg-be-mat shadow-the xl:hidden"
          >
            <summary className="flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-3 font-semibold">
              <ListTree aria-hidden="true" className="size-4 text-thuong-hieu" />
              {tr('onTap.mucLuc')}
            </summary>
            <nav aria-label={tr('onTap.mucLuc')} className="max-h-[60vh] overflow-y-auto px-2 pb-3">
              <MucLuc trang={trang} dangDoc={dangDoc} />
            </nav>
          </details>
          <div lang="vi">
            <RichHtml html={html} evidence={KHONG_BANG_CHUNG} className="on-tap" />
          </div>
        </div>
        <aside className="hidden xl:block">
          <nav aria-labelledby="muc-luc-ben" className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto pb-4">
            <p id="muc-luc-ben" className="mb-2 px-2 text-xs font-extrabold tracking-wide text-chu-phu uppercase">
              {tr('onTap.mucLuc')}
            </p>
            <MucLuc trang={trang} dangDoc={dangDoc} />
          </nav>
        </aside>
      </div>
    </article>
  );
}

function KhongThay() {
  const { tr } = useI18n();
  return (
    <section className="space-y-4">
      <h1>{tr('onTap.khongThay')}</h1>
      <p>
        <a className="lien-ket" href={toHash({ name: 'on-tap-ds' })}>
          {tr('onTap.tieuDe')}
        </a>
      </p>
    </section>
  );
}

function CoTrang({ trang, muc }: { trang: OnTapOut; muc?: string }) {
  const { taiOnTap } = useContent();
  // taiOnTap trả cùng một promise cho cùng mảng nên use() không treo lại sau lần đầu.
  const html = use(taiOnTap(trang.mang));
  return html === undefined ? <KhongThay /> : <NoiDung trang={trang} html={html} muc={muc} />;
}

/** Route #/on-tap/:mang?muc= — trang đọc dài của một mảng, có mục lục. */
export function OnTapPage({ mang, muc }: { mang: string; muc?: string }) {
  const trang = useContent().onTapByMang.get(mang);
  return trang ? <CoTrang trang={trang} muc={muc} /> : <KhongThay />;
}
