import { BookOpenText, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { QuestionOut } from '../../../shared/content-types';
import type { MucOnTapDayDu } from '../data/make-content';
import { danhDauNode } from '../lib/danh-dau';
import { navigate, toHash } from '../lib/router';
import { trangThai } from '../lib/status';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { AreaIcon } from '../ui/AreaIcon';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { MAU_TRANG_THAI } from '../ui/mang-giao-dien';
import { Switch } from '../ui/Switch';

type KetQua = { id: string; cau: QuestionOut } | { id: string; muc: MucOnTapDayDu };

/** Route #/tim?q=&dapAn=1 (spec 6.1). */
export function SearchPage({ q, dapAn }: { q: string; dapAn: boolean }) {
  const { search, questionById, areaById, mucOnTapByIdTim } = useContent();
  const { tienDo, homNay } = useProgress();
  const { lang, tr } = useI18n();
  const [text, setText] = useState(q);
  // URL đổi từ nơi khác (ô tìm ở thanh trên, nút Back) → đồng bộ ô nhập
  useEffect(() => setText(q), [q]);

  // Kết quả là câu hỏi hoặc một mục của trang ôn, giữ thứ tự điểm của MiniSearch.
  const hits = useMemo(
    () =>
      search(text, dapAn).flatMap<KetQua>((h) => {
        const cau = questionById.get(h.id);
        if (cau) return [{ id: h.id, cau }];
        const muc = mucOnTapByIdTim.get(h.id);
        return muc ? [{ id: h.id, muc }] : [];
      }),
    [search, text, dapAn, questionById, mucOnTapByIdTim],
  );
  const go = (next: { q: string; dapAn: boolean }) => navigate({ name: 'tim', ...next }, { replace: true });

  return (
    <section className="space-y-5">
      <h1>{tr('tim.tieuDe')}</h1>
      <form role="search" aria-label={tr('tim.nhan')} onSubmit={(e) => e.preventDefault()} className="space-y-4">
        <div>
          <label htmlFor="tim-q" className="mb-1.5 block font-semibold">
            {tr('tim.nhan')}
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-chu-phu"
            />
            <input
              id="tim-q"
              type="search"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                go({ q: e.target.value, dapAn });
              }}
              className="w-full rounded-2xl border-2 border-vien bg-be-mat py-3 pr-4 pl-12 text-lg text-chu shadow-the focus-visible:border-thuong-hieu"
            />
          </div>
        </div>
        <Switch
          label={tr('tim.dapAn')}
          moTa={tr('tim.dapAnGhiChu')}
          checked={dapAn}
          onChange={(v) => go({ q: text, dapAn: v })}
        />
      </form>

      {!text.trim() ? (
        <p className="text-chu-phu">{tr('tim.goiY')}</p>
      ) : hits.length === 0 ? (
        <p role="status">{tr('tim.khongCo')}</p>
      ) : (
        <>
          <p role="status" className="font-semibold">
            {tr('tim.ketQua', { n: hits.length })}
          </p>
          <ul className="space-y-3">
            {hits.map((h) => {
              if (!('cau' in h)) {
                const { mang, muc, cha } = h.muc;
                const a = areaById.get(mang);
                return (
                  <Card as="li" key={h.id} nhom={a?.nhom} className="space-y-2 px-4 py-3">
                    <a
                      lang="vi"
                      className="block font-semibold text-chu no-underline hover:text-thuong-hieu hover:underline"
                      href={toHash({ name: 'on-tap', mang, muc: muc.id })}
                    >
                      {cha && (
                        <span className="text-chu-phu">
                          {danhDauNode(cha.tieuDe, text)}
                          <span aria-hidden="true"> › </span>
                          <span className="sr-only">: </span>
                        </span>
                      )}
                      {danhDauNode(muc.tieuDe, text)}
                    </a>
                    <div className="flex flex-wrap gap-2">
                      <Chip mau="thuong-hieu">
                        <BookOpenText aria-hidden="true" className="size-3.5" />
                        {tr('onTap.nhan')}
                      </Chip>
                      {a && (
                        <Chip mau={a.nhom}>
                          <AreaIcon mang={a.id} className="size-3.5" />
                          {a[lang]}
                        </Chip>
                      )}
                    </div>
                  </Card>
                );
              }
              const x = h.cau;
              const a = areaById.get(x.mang);
              const st = trangThai(tienDo[x.id], homNay);
              return (
                <Card as="li" key={x.id} nhom={a?.nhom} className="space-y-2 px-4 py-3">
                  <a
                    className="block font-semibold text-chu no-underline hover:text-thuong-hieu hover:underline"
                    href={toHash({ name: 'cau', id: x.id })}
                  >
                    {danhDauNode(x[lang].tieuDe, text)}
                  </a>
                  <div className="flex flex-wrap gap-2">
                    {a && (
                      <Chip mau={a.nhom}>
                        <AreaIcon mang={a.id} className="size-3.5" />
                        {a[lang]}
                      </Chip>
                    )}
                    <Chip mau="thuong-hieu">{tr(`tang.${x.tang}` as const)}</Chip>
                    <Chip mau={MAU_TRANG_THAI[st]}>{tr(`trangThai.${st}` as const)}</Chip>
                  </div>
                </Card>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
