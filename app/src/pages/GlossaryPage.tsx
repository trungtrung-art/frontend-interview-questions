import { useCallback, useEffect, useRef, useState } from "react";
import { GradeButtons } from "../components/GradeButtons";
import { toHash } from "../lib/router";
import { hangDoiOn } from "../lib/status";
import type { Diem } from "../lib/types";
import { useStudyKeys } from "../lib/use-study-keys";
import { useContent } from "../state/content";
import { useProgress } from "../state/progress";
import { useI18n } from "../state/use-i18n";

function TermList() {
  const { glossary, questionById } = useContent();
  const { lang, tr } = useI18n();
  if (glossary.length === 0) return <p>{tr("tuVung.rong")}</p>;
  return (
    <dl className="terms">
      {glossary.map((g) => {
        const dung = g.cauHoi.flatMap((id) => {
          const q = questionById.get(id);
          return q ? [q] : [];
        });
        return (
          <div key={g.term}>
            <dt>
              <strong lang="en">{g.term}</strong>
              {g.dayDu && <span lang="en"> — {g.dayDu}</span>}{" "}
              <span className="tip-am">{g.phatAm}</span>
            </dt>
            <dd lang="vi">{g.vi}</dd>
            <dd lang="en">{g.en}</dd>
            {g.viDu && (
              <dd lang="en">
                <em>{g.viDu}</em>
              </dd>
            )}
            {dung.length > 0 && (
              <dd>
                {tr("tuVung.dungTrong")}:{" "}
                {dung.map((q, i) => (
                  <span key={q.id}>
                    {i > 0 && ", "}
                    <a
                      href={toHash({ name: "cau", id: q.id })}
                      dangerouslySetInnerHTML={{ __html: q[lang].tieuDe }}
                    />
                  </span>
                ))}
              </dd>
            )}
          </div>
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
  const g = termByName.get(hangDoi[viTri] ?? "");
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

  if (glossary.length === 0) return <p>{tr("tuVung.rong")}</p>;
  const status = (
    <p role="status" ref={statusRef} tabIndex={-1} className="muted">
      {g
        ? tr("tuVung.conLai", { n: hangDoi.length - viTri })
        : tr("tuVung.het")}
    </p>
  );
  if (!g) return <div className="card">{status}</div>;
  return (
    <div className="card">
      {status}
      <p className="card-front" lang="en">
        {g.term}
      </p>
      {lat ? (
        <>
          <div className="card-back" ref={backRef} tabIndex={-1}>
            {g.dayDu && <p lang="en">{g.dayDu}</p>}
            <p className="tip-am">{g.phatAm}</p>
            <p lang="vi">{g.vi}</p>
            <p lang="en">{g.en}</p>
            {g.viDu && (
              <p lang="en">
                <em>{g.viDu}</em>
              </p>
            )}
          </div>
          <GradeButtons onGrade={grade} cu={theTuVung[g.term]} />
        </>
      ) : (
        <p>
          <button
            type="button"
            className="primary"
            aria-keyshortcuts="Space"
            onClick={reveal}
            ref={flipRef}
          >
            {tr("tuVung.latThe")}
          </button>
        </p>
      )}
    </div>
  );
}

/** Route #/tu-vung (danh sách) và #/tu-vung?the=1 (flashcard). */
export function GlossaryPage({ flashcard }: { flashcard: boolean }) {
  const { tr } = useI18n();
  return (
    <section>
      <h1>{tr("tuVung.tieuDe")}</h1>
      <nav className="tabs" aria-label={tr("tuVung.cheDo")}>
        <a
          href={toHash({ name: "tu-vung", flashcard: false })}
          aria-current={flashcard ? undefined : "page"}
        >
          {tr("tuVung.danhSach")}
        </a>
        <a
          href={toHash({ name: "tu-vung", flashcard: true })}
          aria-current={flashcard ? "page" : undefined}
        >
          {tr("tuVung.flashcard")}
        </a>
      </nav>
      {flashcard ? <Flashcards /> : <TermList />}
    </section>
  );
}
