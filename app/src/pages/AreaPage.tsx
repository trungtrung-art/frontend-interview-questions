import { ArrowRight, BookOpenText } from 'lucide-react';
import type { Tang } from '../../../shared/content-types';
import { navigate, toHash, type Route } from '../lib/router';
import { TANG_LIST, TRANG_THAI_LIST, trangThai, type TrangThai } from '../lib/status';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { AreaIcon } from '../ui/AreaIcon';
import { ButtonLink } from '../ui/Button';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { cn } from '../ui/cn';
import { LOP_NHOM, MAU_TRANG_THAI } from '../ui/mang-giao-dien';
import { PillGroup } from '../ui/PillGroup';

/** Route #/mang/:mang?tang=&trangThai= — danh sách câu của một mảng, bộ lọc nằm trên URL. */
export function AreaPage({ route }: { route: Extract<Route, { name: 'mang' }> }) {
  const { areaById, questions, onTapByMang } = useContent();
  const { tienDo, homNay } = useProgress();
  const { lang, tr } = useI18n();
  const area = areaById.get(route.mang);

  if (!area) {
    return (
      <section className="space-y-4">
        <h1>{tr('mang.khongThay')}</h1>
        <p>
          <a className="lien-ket" href={toHash({ name: 'hom-nay' })}>
            {tr('chung.veHomNay')}
          </a>
        </p>
      </section>
    );
  }

  const list = questions
    .filter((q) => q.mang === area.id)
    .map((q) => ({ q, st: trangThai(tienDo[q.id], homNay) }))
    .filter(({ q, st }) => (!route.tang || q.tang === route.tang) && (!route.trangThai || st === route.trangThai));

  const setFilter = (patch: { tang?: Tang; trangThai?: TrangThai }) =>
    navigate({ ...route, ...patch }, { replace: true });

  return (
    <section className="space-y-5">
      <h1 className="flex items-center gap-3">
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', LOP_NHOM[area.nhom].chip)}>
          <AreaIcon mang={area.id} className="size-6" />
        </span>
        {area[lang]}
      </h1>
      {onTapByMang.has(area.id) && (
        <Card className="flex flex-wrap items-center gap-x-4 gap-y-3 border-l-4 border-l-thuong-hieu p-4">
          <BookOpenText aria-hidden="true" className="size-6 shrink-0 text-thuong-hieu" />
          <div className="min-w-0 flex-1">
            <p className="font-extrabold">{tr('onTap.tieuDe')}</p>
            <p className="text-sm text-chu-phu">{tr('onTap.theMang')}</p>
          </div>
          <ButtonLink bienThe="primary" href={toHash({ name: 'on-tap', mang: area.id })}>
            {tr('onTap.mo')}
            <ArrowRight aria-hidden="true" className="size-4" />
          </ButtonLink>
        </Card>
      )}
      <Card className="flex flex-wrap gap-x-8 gap-y-4 p-4">
        <PillGroup<Tang | ''>
          legend={tr('mang.locTang')}
          name="loc-tang"
          value={route.tang ?? ''}
          onChange={(v) => setFilter({ tang: v || undefined })}
          options={[
            { value: '', label: tr('mang.tatCa') },
            ...TANG_LIST.map((x) => ({ value: x, label: tr(`tang.${x}` as const) })),
          ]}
        />
        <PillGroup<TrangThai | ''>
          legend={tr('mang.locTrangThai')}
          name="loc-trang-thai"
          value={route.trangThai ?? ''}
          onChange={(v) => setFilter({ trangThai: v || undefined })}
          options={[
            { value: '', label: tr('mang.tatCa') },
            ...TRANG_THAI_LIST.map((x) => ({ value: x, label: tr(`trangThai.${x}` as const) })),
          ]}
        />
      </Card>

      {list.length === 0 ? (
        <p>{tr('mang.khongCoCau')}</p>
      ) : (
        <ul className="space-y-2">
          {list.map(({ q, st }) => (
            <Card as="li" key={q.id} nhom={area.nhom} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <a
                className="min-w-0 flex-1 font-semibold text-chu no-underline hover:text-thuong-hieu hover:underline"
                href={toHash({ name: 'cau', id: q.id })}
                dangerouslySetInnerHTML={{ __html: q[lang].tieuDe }}
              />
              <Chip mau="thuong-hieu">{tr(`tang.${q.tang}` as const)}</Chip>
              <Chip mau={MAU_TRANG_THAI[st]}>{tr(`trangThai.${st}` as const)}</Chip>
            </Card>
          ))}
        </ul>
      )}
    </section>
  );
}
