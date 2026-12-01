import { Play } from 'lucide-react';
import { toHash } from '../lib/router';
import { chuaHoc, demHomNay, denHan, tienDoTheoMang } from '../lib/status';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { AreaIcon } from '../ui/AreaIcon';
import { ButtonLink } from '../ui/Button';
import { Card } from '../ui/Card';
import { cn } from '../ui/cn';
import { LOP_NHOM } from '../ui/mang-giao-dien';
import { ProgressBar } from '../ui/ProgressBar';

/** Route #/: thẻ hero (tổng việc hôm nay, mới · ôn lại, Bắt đầu ôn), ô cho D2, lưới tiến độ theo mảng. */
export function TodayPage() {
  const { areas, areaById, questions } = useContent();
  const { tienDo, homNay } = useProgress();
  const { lang, tr } = useI18n();
  const ids = questions.map((q) => q.id);
  const dem = demHomNay(questions, tienDo, homNay);
  const tong = dem.moi + dem.onLai;
  // Ưu tiên câu đến hạn sớm nhất; không có thì câu mới đầu tiên.
  const cauDau = tong > 0 ? (denHan(ids, tienDo, homNay)[0] ?? chuaHoc(ids, tienDo)[0]) : undefined;
  const rows = tienDoTheoMang(areas, questions, tienDo, homNay);

  return (
    <section className="space-y-6">
      <h1>{tr('homNay.tieuDe')}</h1>
      {questions.length === 0 ? (
        <p>{tr('homNay.rong')}</p>
      ) : (
        <div className="rounded-2xl bg-linear-to-br from-thuong-hieu to-nhom-ai-dam p-6 text-tren-thuong-hieu shadow-noi md:p-8">
          <p className="text-3xl font-extrabold md:text-4xl">{tr('homNay.tongViec', { n: tong })}</p>
          <p className="mt-1 font-semibold">{tr('homNay.moiOnLai', { moi: dem.moi, onLai: dem.onLai })}</p>
          {cauDau ? (
            <p className="mt-5">
              <ButtonLink bienThe="tren-mau" co="lg" href={toHash({ name: 'cau', id: cauDau })}>
                <Play aria-hidden="true" className="size-5" />
                {tr('homNay.batDau')}
              </ButtonLink>
            </p>
          ) : (
            <p className="mt-5">{tr('homNay.xong')}</p>
          )}
        </div>
      )}

      {/* D2 (game hóa) gắn nội dung vào đây. Rỗng thì không chiếm chỗ. */}
      <div data-slot="gamification" data-vi-tri="hom-nay" className="empty:hidden" />

      {questions.length > 0 && (
        <>
          <h2>{tr('homNay.trongMang')}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {rows.map((r) => {
              const a = areaById.get(r.mang)!;
              const ten = a[lang];
              return (
                <Card as="li" key={r.mang} nhom={a.nhom} className="p-4">
                  <div className="flex items-center gap-3">
                    <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', LOP_NHOM[a.nhom].chip)}>
                      <AreaIcon mang={a.id} className="size-5" />
                    </span>
                    <a
                      className="min-w-0 flex-1 font-extrabold text-chu no-underline hover:text-thuong-hieu hover:underline"
                      href={toHash({ name: 'mang', mang: r.mang })}
                    >
                      {ten}
                    </a>
                  </div>
                  <ProgressBar className="mt-3" value={r.daHoc} max={r.tong} nhom={a.nhom} label={ten} />
                  <p className="mt-1 text-sm text-chu-phu">{tr('mang.daHoc', { a: r.daHoc, b: r.tong })}</p>
                </Card>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
