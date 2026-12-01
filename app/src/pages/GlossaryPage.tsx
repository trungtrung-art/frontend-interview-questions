import { Eye } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GradeButtons } from '../components/GradeButtons';
import { toHash } from '../lib/router';
import { hangDoiOn } from '../lib/status';
import type { Diem } from '../lib/types';
import { useStudyKeys } from '../lib/use-study-keys';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ProgressBar } from '../ui/ProgressBar';

/** Liên kết chế độ dạng viên thuốc. Không đổi nền khi hover để chữ trắng của tab đang chọn luôn đủ tương phản. */
const LOP_TAB =
  'rounded-full border border-vien bg-be-mat px-4 py-1.5 text-sm font-semibold text-chu no-underline hover:underline aria-[current=page]:border-thuong-hieu aria-[current=page]:bg-thuong-hieu aria-[current=page]:text-tren-thuong-hieu';

function TermList() {
  const { glossary, questionById } = useContent();
  const { lang, tr } = useI18n();
  if (glossary.length === 0) return <p>{tr('tuVung.rong')}</p>;
  return (
    <dl className="space-y-3">
      {glossary.map((g) => {
        const dung = g.cauHoi.flatMap((id) => {
          const q = questionById.get(id);
          return q ? [q] : [];
        });
        return (
          <Card key={g.term} className="p-4 md:p-5">
            <dt className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <strong lang="en" className="text-lg font-extrabold">
                {g.term}
              </strong>
              {g.dayDu && (
                <span lang="en" className="text-chu-phu">
                  — {g.dayDu}
                </span>
              )}
              <span className="font-mono text-sm text-chu-phu">{g.phatAm}</span>
            </dt>
            <dd lang="vi" className="mt-2">
              {g.vi}
            </dd>
            <dd lang="en" className="text-chu-phu">
              {g.en}
            </dd>
            {g.viDu && (
              <dd lang="en" className="mt-1 text-sm text-chu-phu italic">
                {g.viDu}
              </dd>
            )}
            {dung.length > 0 && (
              <dd className="mt-2 text-sm">
                {tr('tuVung.dungTrong')}:{' '}
                {dung.map((q, i) => (
                  <span key={q.id}>
                    {i > 0 && ', '}
                    <a
                      className="lien-ket"
                      href={toHash({ name: 'cau', id: q.id })}
                      dangerouslySetInnerHTML={{ __html: q[lang].tieuDe }}
                    />
                  </span>
                ))}
              </dd>
            )}
          </Card>
        );
      })}
    </dl>
  );
}

function Flashcards() {
  const { glossary, termByName } = useContent();
  const { theTuVung, homNay, chamThe } = useProgress();
  const { tr } = useI18n();
  const [hangDoi] = useState(() =>
    hangDoiOn(
      glossary.map((g) => g.term),
      theTuVung,
      homNay,
    ),
  );
  const [viTri, setViTri] = useState(0);
  const [lat, setLat] = useState(false);
  const g = termByName.get(hangDoi[viTri] ?? '');
  const backRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const vuaCham = useRef(false);

  // Lật thẻ: nút Lật biến mất nên chuyển focus sang mặt sau.
  useEffect(() => {
    if (lat) backRef.current?.focus();
  }, [lat]);
  // Chấm xong: focus về nút Lật của thẻ kế, hoặc vùng status khi hết thẻ.
  useEffect(() => {
    if (!vuaCham.current) return;
    vuaCham.current = false;
    (flipRef.current ?? statusRef.current)?.focus();
  }, [viTri]);

  const reveal = useCallback(() => setLat(true), []);
  const grade = useCallback(
    (diem: Diem) => {
      if (!g) return;
      void chamThe(g.term, diem);
      vuaCham.current = true;
      setLat(false);
      setViTri((i) => i + 1);
    },
    [g, chamThe],
  );
  useStudyKeys({
    revealed: lat,
    onReveal: reveal,
    onGrade: grade,
    enabled: g !== undefined,
  });

  if (glossary.length === 0) return <p>{tr('tuVung.rong')}</p>;
  // Vùng status luôn là con đầu tiên của Card ở cả hai nhánh, để React giữ đúng phần tử đó khi hết thẻ.
  // Còn thẻ thì chỉ trình đọc màn hình nghe "Còn N thẻ" (mắt đã thấy "Thẻ i / n"); hết thẻ thì hiện bình thường.
  const status = (
    <p role="status" ref={statusRef} tabIndex={-1} className={g ? 'sr-only' : 'text-sm font-semibold text-chu-phu'}>
      {g ? tr('tuVung.conLai', { n: hangDoi.length - viTri }) : tr('tuVung.het')}
    </p>
  );
  if (!g) return <Card className="max-w-xl p-6">{status}</Card>;
  return (
    <Card className="max-w-xl p-6 md:p-8">
      {status}
      <p className="text-sm font-semibold text-chu-phu">{tr('tuVung.theThu', { i: viTri + 1, n: hangDoi.length })}</p>
      <ProgressBar className="mt-2" value={viTri} max={hangDoi.length} />
      <p className="my-8 text-center text-4xl font-extrabold" lang="en">
        {g.term}
      </p>
      {lat ? (
        <>
          <div className="card-back space-y-2 text-center" ref={backRef} tabIndex={-1}>
            {g.dayDu && (
              <p lang="en" className="text-lg font-semibold">
                {g.dayDu}
              </p>
            )}
            <p className="font-mono text-chu-phu">{g.phatAm}</p>
            <p lang="vi">{g.vi}</p>
            <p lang="en" className="text-chu-phu">
              {g.en}
            </p>
            {g.viDu && (
              <p lang="en" className="text-sm text-chu-phu italic">
                {g.viDu}
              </p>
            )}
          </div>
          <div className="mt-6">
            <GradeButtons onGrade={grade} cu={theTuVung[g.term]} />
          </div>
        </>
      ) : (
        <p className="text-center">
          <Button bienThe="primary" co="lg" aria-keyshortcuts="Space" onClick={reveal} ref={flipRef}>
            <Eye aria-hidden="true" className="size-5" />
            {tr('tuVung.latThe')}
          </Button>
        </p>
      )}
    </Card>
  );
}

/** Route #/tu-vung (danh sách) và #/tu-vung?the=1 (flashcard). */
export function GlossaryPage({ flashcard }: { flashcard: boolean }) {
  const { tr } = useI18n();
  return (
    <section className="space-y-5">
      <h1>{tr('tuVung.tieuDe')}</h1>
      <nav className="flex gap-2" aria-label={tr('tuVung.cheDo')}>
        <a
          className={LOP_TAB}
          href={toHash({ name: 'tu-vung', flashcard: false })}
          aria-current={flashcard ? undefined : 'page'}
        >
          {tr('tuVung.danhSach')}
        </a>
        <a
          className={LOP_TAB}
          href={toHash({ name: 'tu-vung', flashcard: true })}
          aria-current={flashcard ? 'page' : undefined}
        >
          {tr('tuVung.flashcard')}
        </a>
      </nav>
      {flashcard ? <Flashcards /> : <TermList />}
    </section>
  );
}
