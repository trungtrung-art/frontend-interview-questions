import { toHash } from '../lib/router';
import { useContent } from '../state/content';
import { useI18n } from '../state/use-i18n';
import { AreaIcon } from '../ui/AreaIcon';
import { Card } from '../ui/Card';
import { cn } from '../ui/cn';
import { LOP_NHOM } from '../ui/mang-giao-dien';

/** Route #/on-tap — các mảng đã có trang ôn, theo thứ tự mảng. */
export function OnTapListPage() {
  const { onTap, areaById } = useContent();
  const { lang, tr } = useI18n();

  return (
    <section className="space-y-5">
      <h1>{tr('onTap.tieuDe')}</h1>
      <p className="text-chu-phu">{tr('onTap.moTa')}</p>
      {lang !== 'vi' && (
        <p role="note" className="text-sm text-chu-phu">
          {tr('onTap.chiTiengViet')}
        </p>
      )}
      {onTap.length === 0 ? (
        <p>{tr('onTap.rong')}</p>
      ) : (
        <ul className="space-y-3">
          {onTap.map((t) => {
            const a = areaById.get(t.mang);
            const soMuc = t.mucLuc.filter((m) => m.cap === 2).length;
            return (
              <Card as="li" key={t.mang} nhom={a?.nhom} className="flex items-center gap-4 px-4 py-4">
                {a && (
                  <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', LOP_NHOM[a.nhom].chip)}>
                    <AreaIcon mang={a.id} className="size-6" />
                  </span>
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <a
                    lang="vi"
                    href={toHash({ name: 'on-tap', mang: t.mang })}
                    className="block font-semibold text-chu no-underline hover:text-thuong-hieu hover:underline"
                    dangerouslySetInnerHTML={{ __html: t.tieuDe }}
                  />
                  <p className="text-sm text-chu-phu">
                    {a ? `${a[lang]} · ` : ''}
                    {tr('onTap.soMuc', { n: soMuc })}
                  </p>
                </div>
              </Card>
            );
          })}
        </ul>
      )}
    </section>
  );
}
