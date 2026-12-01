import { ChevronRight, Eye } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { laDeBai, type EvidenceOut } from '../../../shared/content-types';
import { EV_LABEL } from '../../../shared/evidence-labels';
import { GradeButtons } from '../components/GradeButtons';
import { RichHtml } from '../components/RichHtml';
import { toHash } from '../lib/router';
import { hangDoiOn } from '../lib/status';
import type { Diem, TheOn } from '../lib/types';
import { useStudyKeys } from '../lib/use-study-keys';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { AreaIcon } from '../ui/AreaIcon';
import { Button } from '../ui/Button';
import { Callout } from '../ui/Callout';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { cn } from '../ui/cn';
import { EvidenceTag } from '../ui/EvidenceTag';
import { ICON_MUC } from '../ui/icon-muc';

function EvidenceList({ items }: { items: readonly EvidenceOut[] }) {
  const { lang, tr } = useI18n();
  return (
    <section aria-labelledby="muc-bang-chung" className="mt-10">
      <h2 id="muc-bang-chung">{tr('cau.bangChung')}</h2>
      <ul className="mt-3 space-y-2">
        {items.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-be-mat-2 px-3 py-2 text-sm">
            <EvidenceTag loai={e.loai}>
              {e.id} · {EV_LABEL[lang][e.loai]}
            </EvidenceTag>
            {e.url && (
              <a className="lien-ket break-all" href={e.url} target="_blank" rel="noopener noreferrer">
                {e.url}
              </a>
            )}
            {e.repro && <code className="font-mono text-xs">content/{e.repro}</code>}
            {e.ghiChu && <span className="text-chu-phu">{e.ghiChu}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Route #/cau/:id. App đặt key = id nên đổi câu là trạng thái ẩn/hiện được làm mới. */
export function QuestionPage({ id }: { id: string }) {
  const { questions, questionById, areaById } = useContent();
  const { tienDo, homNay, chamCau } = useProgress();
  const { lang, tr } = useI18n();
  const [revealed, setRevealed] = useState(false);
  const [ketQua, setKetQua] = useState<TheOn | null>(null);
  const daCham = useRef(false);
  const q = questionById.get(id);

  const reveal = useCallback(() => setRevealed(true), []);
  const grade = useCallback(
    (diem: Diem) => {
      if (!q || daCham.current) return;
      daCham.current = true;
      void chamCau(q.id, diem, q.maBam).then(setKetQua);
    },
    [q, chamCau],
  );
  useStudyKeys({
    revealed,
    onReveal: reveal,
    onGrade: grade,
    enabled: q !== undefined && ketQua === null,
  });

  // Nút "Hiện đáp án" biến mất khi hiện đáp án, nên chuyển focus sang mục đầu tiên vừa hiện.
  const dauMucMoi = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (revealed) dauMucMoi.current?.focus();
  }, [revealed]);
  // Nút chấm biến mất sau khi chấm, nên chuyển focus sang vùng kết quả.
  const vungKetQua = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (ketQua) vungKetQua.current?.focus();
  }, [ketQua]);

  if (!q) {
    return (
      <section className="space-y-4">
        <h1>{tr('cau.khongThay')}</h1>
        <p>
          <a className="lien-ket" href={toHash({ name: 'hom-nay' })}>
            {tr('chung.veHomNay')}
          </a>
        </p>
      </section>
    );
  }

  const the = tienDo[q.id];
  const daCapNhat = the?.maBamDaOn !== undefined && the.maBamDaOn !== q.maBam;
  const nd = q[lang];
  const area = areaById.get(q.mang);
  const sections = nd.sections.filter((s) => revealed || laDeBai(s.key));
  const keyMucMoi = sections.find((s) => !laDeBai(s.key))?.key;
  const tiepTheo = ketQua
    ? hangDoiOn(
        questions.map((x) => x.id),
        tienDo,
        homNay,
      ).find((x) => x !== q.id)
    : undefined;
  const lienQuan = q.lienQuan.flatMap((rid) => {
    const r = questionById.get(rid);
    return r ? [r] : [];
  });

  return (
    <Card as="article" className="px-4 py-6 md:px-8 md:py-8">
      <header className="space-y-3">
        <p className="flex flex-wrap items-center gap-2">
          {area && (
            <Chip mau={area.nhom}>
              <AreaIcon mang={area.id} className="size-3.5" />
              {area[lang]}
            </Chip>
          )}
          <Chip mau="thuong-hieu">{tr(`tang.${q.tang}` as const)}</Chip>
          {q.tags.map((tag) => (
            <Chip key={tag} mau="xam">
              #{tag}
            </Chip>
          ))}
          {daCapNhat && <Chip mau="chua">{tr('cau.daCapNhat')}</Chip>}
        </p>
        <h1 className="text-2xl leading-tight font-extrabold md:text-3xl" dangerouslySetInnerHTML={{ __html: nd.tieuDe }} />
        {the && <p className="text-sm text-chu-phu">{tr('cau.daOn', { n: the.soLanOn, han: the.hanOn })}</p>}
      </header>

      {sections.map((s) => {
        const Icon = ICON_MUC[s.key];
        const laBay = s.key === 'bay';
        const noiDung = (
          <>
            <div className="mb-3 flex items-center gap-2">
              <Icon aria-hidden="true" className={cn('size-5 shrink-0', laBay ? 'text-diem-chua-dam' : 'text-thuong-hieu')} />
              <h2
                id={`muc-${s.key}`}
                ref={s.key === keyMucMoi ? dauMucMoi : undefined}
                tabIndex={s.key === keyMucMoi ? -1 : undefined}
                className={laBay ? 'text-diem-chua-dam' : undefined}
                dangerouslySetInnerHTML={{ __html: s.tieuDe }}
              />
            </div>
            <RichHtml html={s.html} evidence={q.bangChung} />
          </>
        );
        return s.key === 'bay' || s.key === 'tra-loi-mau' ? (
          <Callout key={s.key} as="section" bienThe={s.key} aria-labelledby={`muc-${s.key}`} className="mt-8">
            {noiDung}
          </Callout>
        ) : (
          <section key={s.key} aria-labelledby={`muc-${s.key}`} className="mt-8">
            {noiDung}
          </section>
        );
      })}

      {!revealed && (
        <p className="mt-8">
          <Button bienThe="primary" co="lg" aria-keyshortcuts="Space" onClick={reveal}>
            <Eye aria-hidden="true" className="size-5" />
            {tr('cau.hienDapAn')}
          </Button>
        </p>
      )}
      {revealed && ketQua === null && <GradeButtons onGrade={grade} cu={the} sticky className="-mx-4 px-4 md:-mx-8 md:px-8" />}
      <p role="status" ref={vungKetQua} tabIndex={-1} className="mt-4 font-semibold">
        {ketQua && (
          <>
            {tr('cau.onLaiVao', { han: ketQua.hanOn })}
            {tiepTheo && (
              <>
                {' · '}
                <a className="lien-ket inline-flex items-center gap-1" href={toHash({ name: 'cau', id: tiepTheo })}>
                  {tr('cau.tiepTheo')}
                  <ChevronRight aria-hidden="true" className="size-4" />
                </a>
              </>
            )}
          </>
        )}
      </p>
      <p className="mt-2 text-sm text-chu-phu">{tr('cau.phimTat')}</p>

      {revealed && <EvidenceList items={q.bangChung} />}
      {lienQuan.length > 0 && (
        <nav aria-labelledby="muc-lien-quan" className="mt-10">
          <h2 id="muc-lien-quan">{tr('cau.lienQuan')}</h2>
          <ul className="mt-3 space-y-2">
            {lienQuan.map((r) => (
              <li key={r.id}>
                <a
                  href={toHash({ name: 'cau', id: r.id })}
                  className="flex items-center gap-2 rounded-xl border border-vien/40 px-3 py-2 font-semibold text-chu no-underline hover:bg-be-mat-2 hover:underline"
                >
                  <AreaIcon mang={r.mang} className="size-4 shrink-0 text-thuong-hieu" />
                  <span dangerouslySetInnerHTML={{ __html: r[lang].tieuDe }} />
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </Card>
  );
}
