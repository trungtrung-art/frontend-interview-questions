import { useState } from 'react';
import type { Tang } from '../../../shared/content-types';
import { toHash, useRoute } from '../lib/router';
import { TANG_LIST, tienDoTheoMang } from '../lib/status';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';

/** Spec 6.2: liệt kê các mảng kèm tiến độ, có bộ lọc tầng. Màn hình hẹp: ẩn, mở bằng nút Menu. */
export function Sidebar({ open, onNavigate }: { open: boolean; onNavigate?: () => void }) {
  const { areas, questions, questionById } = useContent();
  const route = useRoute();
  const mangHienTai =
    route.name === 'mang' ? route.mang : route.name === 'cau' ? questionById.get(route.id)?.mang : undefined;
  const { tienDo, homNay } = useProgress();
  const { lang, tr } = useI18n();
  const [tang, setTang] = useState<Tang | undefined>(undefined);
  const rows = new Map(tienDoTheoMang(areas, questions, tienDo, homNay).map((r) => [r.mang, r]));

  return (
    <nav id="thanh-ben" className="sidebar" data-open={open} aria-label={tr('nav.mang')}
      onClick={(e) => {
        // Bấm liên kết (kể cả tới đúng trang hiện tại, không có hashchange) thì đóng menu.
        if (e.target instanceof Element && e.target.closest('a')) onNavigate?.();
      }}
    >
      <p>
        <label htmlFor="sidebar-tang">{tr('mang.locTang')}</label>{' '}
        <select id="sidebar-tang" value={tang ?? ''} onChange={(e) => setTang(TANG_LIST.find((x) => x === e.target.value))}>
          <option value="">{tr('mang.tatCa')}</option>
          {TANG_LIST.map((x) => (
            <option key={x} value={x}>
              {tr(`tang.${x}` as const)}
            </option>
          ))}
        </select>
      </p>
      <ul>
        {areas
          .filter((a) => !tang || a.tang === tang)
          .map((a) => {
            const r = rows.get(a.id);
            return (
              <li key={a.id}>
                <a href={toHash({ name: 'mang', mang: a.id, tang })} aria-current={a.id === mangHienTai ? 'page' : undefined}>
                  {a[lang]}
                </a>
                <span className="muted">{tr('mang.daHoc', { a: r?.daHoc ?? 0, b: r?.tong ?? 0 })}</span>
              </li>
            );
          })}
      </ul>
    </nav>
  );
}
