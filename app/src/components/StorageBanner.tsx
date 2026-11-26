import { toHash } from '../lib/router';
import { useI18n } from '../state/use-i18n';

/** Spec 6.5: hiện cố định khi IndexedDB không dùng được. */
export function StorageBanner() {
  const { tr } = useI18n();
  return (
    <div className="banner" role="alert">
      {tr('luuTru.canhBao')} · <a href={toHash({ name: 'cai-dat' })}>{tr('nav.caiDat')}</a>
    </div>
  );
}
