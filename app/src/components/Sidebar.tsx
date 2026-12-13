import { BookOpenText } from 'lucide-react';
import { useState } from 'react';
import type { Nhom, Tang } from '../../../shared/content-types';
import { toHash, useRoute } from '../lib/router';
import { TANG_LIST, tienDoTheoMang } from '../lib/status';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { AreaIcon } from '../ui/AreaIcon';
import { cn } from '../ui/cn';
import { LOP_NHOM } from '../ui/mang-giao-dien';
import { PillGroup } from '../ui/PillGroup';
import { ProgressBar } from '../ui/ProgressBar';

const NHOM_LIST: readonly Nhom[] = ['loi-frontend', 'ngoai-frontend', 'ai-senior'];

/**
 * Spec D1 mục 6.1: 3 nhóm có chấm màu; mỗi mảng có icon, số câu đã học, thanh tiến độ mỏng;
 * mảng đang xem nổi lên thành thẻ. Màn hình hẹp: ngăn kéo từ trái, mở bằng nút Menu.
 */
export function Sidebar({ open, onNavigate }: { open: boolean; onNavigate?: () => void }) {
  const { areas, questions, questionById, onTap } = useContent();
  const route = useRoute();
  const mangHienTai =
    route.name === 'mang' ? route.mang : route.name === 'cau' ? questionById.get(route.id)?.mang : undefined;
  const { tienDo, homNay } = useProgress();
  const { lang, tr } = useI18n();
  const [tang, setTang] = useState<Tang | ''>('');
  const rows = new Map(tienDoTheoMang(areas, questions, tienDo, homNay).map((r) => [r.mang, r]));
  const loc = areas.filter((a) => !tang || a.tang === tang);

  return (
    <nav
      id="thanh-ben"
      data-open={open}
      aria-label={tr('nav.mang')}
      onClick={(e) => {
        // Bấm liên kết (kể cả tới đúng trang hiện tại, không có hashchange) thì đóng menu.
        if (e.target instanceof Element && e.target.closest('a')) onNavigate?.();
      }}
      className={cn(
        'overflow-y-auto bg-be-mat px-3 py-4',
        'max-md:invisible max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:w-[min(20rem,85vw)] max-md:-translate-x-full max-md:shadow-noi max-md:transition-[translate,visibility] max-md:duration-200',
        'max-md:data-[open=true]:visible max-md:data-[open=true]:translate-x-0',
        'md:sticky md:top-16 md:max-h-[calc(100dvh-4rem)] md:self-start md:border-r md:border-vien/40',
      )}
    >
      <a
        href={toHash({ name: 'on-tap-ds' })}
        aria-current={route.name === 'on-tap-ds' ? 'page' : undefined}
        className={cn(
          'mb-4 flex items-center gap-2 rounded-xl px-2 py-2 text-sm font-semibold text-chu no-underline hover:text-thuong-hieu hover:underline',
          (route.name === 'on-tap-ds' || route.name === 'on-tap') && 'bg-thuong-hieu-nhat shadow-the',
        )}
      >
        <BookOpenText aria-hidden="true" className="size-4 shrink-0 text-thuong-hieu" />
        <span className="flex-1">{tr('nav.onTap')}</span>
        <span className="text-xs text-chu-phu">{onTap.length}</span>
      </a>
      <PillGroup<Tang | ''>
        legend={tr('mang.locTang')}
        name="sidebar-tang"
        value={tang}
        onChange={setTang}
        options={[
          { value: '', label: tr('mang.tatCa') },
          ...TANG_LIST.map((x) => ({ value: x, label: tr(`tang.${x}` as const) })),
        ]}
        className="mb-5 px-1"
      />
      {NHOM_LIST.map((nhom) => {
        const ds = loc.filter((a) => a.nhom === nhom);
        if (ds.length === 0) return null;
        return (
          <div key={nhom} className="mb-5">
            <p
              id={`nhom-${nhom}`}
              className="mb-1.5 flex items-center gap-2 px-2 text-xs font-extrabold tracking-wide text-chu-phu uppercase"
            >
              <span aria-hidden="true" className={cn('size-2 rounded-full', LOP_NHOM[nhom].cham)} />
              {tr(`nhom.${nhom}` as const)}
            </p>
            <ul aria-labelledby={`nhom-${nhom}`} className="space-y-1">
              {ds.map((a) => {
                const r = rows.get(a.id);
                const hienTai = a.id === mangHienTai;
                return (
                  <li key={a.id} className={cn('rounded-xl px-2 py-1.5', hienTai && 'bg-thuong-hieu-nhat shadow-the')}>
                    <div className="flex items-center gap-2">
                      <AreaIcon mang={a.id} className={cn('size-4 shrink-0', LOP_NHOM[a.nhom].icon)} />
                      <a
                        href={toHash({ name: 'mang', mang: a.id, tang: tang || undefined })}
                        aria-current={hienTai ? 'page' : undefined}
                        className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold text-chu no-underline hover:text-thuong-hieu hover:underline"
                      >
                        {a[lang]}
                      </a>
                      <span className="shrink-0 text-xs text-chu-phu">
                        {tr('mang.daHoc', { a: r?.daHoc ?? 0, b: r?.tong ?? 0 })}
                      </span>
                    </div>
                    <ProgressBar value={r?.daHoc ?? 0} max={r?.tong ?? 0} nhom={a.nhom} className="mt-1.5" />
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
