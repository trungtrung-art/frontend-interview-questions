import { TriangleAlert } from 'lucide-react';
import { toHash } from '../lib/router';
import { useI18n } from '../state/use-i18n';

/** Spec 6.5: hiện cố định khi IndexedDB không dùng được. Giữ role="alert". */
export function StorageBanner() {
  const { tr } = useI18n();
  return (
    <div
      role="alert"
      className="flex items-center justify-center gap-2 bg-canh-bao-nhat px-4 py-2 text-sm font-semibold text-canh-bao"
    >
      <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
      <span>
        {tr('luuTru.canhBao')} ·{' '}
        <a href={toHash({ name: 'cai-dat' })} className="underline underline-offset-2">
          {tr('nav.caiDat')}
        </a>
      </span>
    </div>
  );
}
