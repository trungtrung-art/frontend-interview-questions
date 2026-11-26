import { useCallback, useEffect, useRef, useState } from "react";
import { laDeBai, type EvidenceOut } from "../../../shared/content-types";
import { EV_ICON, EV_LABEL } from "../../../shared/evidence-labels";
import { GradeButtons } from "../components/GradeButtons";
import { RichHtml } from "../components/RichHtml";
import { toHash } from "../lib/router";
import { hangDoiOn } from "../lib/status";
import type { Diem, TheOn } from "../lib/types";
import { useStudyKeys } from "../lib/use-study-keys";
import { useContent } from "../state/content";
import { useProgress } from "../state/progress";
import { useI18n } from "../state/use-i18n";

function EvidenceList({ items }: { items: readonly EvidenceOut[] }) {
  const { lang, tr } = useI18n();
  return (
    <section aria-labelledby="muc-bang-chung">
      <h2 id="muc-bang-chung">{tr("cau.bangChung")}</h2>
      <ul className="evidence">
        {items.map((e) => (
          <li key={e.id}>
            <span aria-hidden="true">{EV_ICON[e.loai]}</span> {e.id} ·{" "}
            {EV_LABEL[lang][e.loai]}
            {e.url && (
              <>
                {" · "}
                <a href={e.url} target="_blank" rel="noopener noreferrer">
                  {e.url}
                </a>
              </>
            )}
            {e.repro && (
              <>
                {" · "}
                <code>content/{e.repro}</code>
              </>
            )}
            {e.ghiChu && <> · {e.ghiChu}</>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Route #/cau/:id. App đặt key = id nên đổi câu là trạng thái ẩn/hiện được làm mới. */
export function QuestionPage({ id }: { id: string }) {
  const { questions, questionById } = useContent();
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
      <section>
        <h1>{tr("cau.khongThay")}</h1>
        <p>
          <a href={toHash({ name: "hom-nay" })}>{tr("chung.veHomNay")}</a>
        </p>
      </section>
    );
  }

  const the = tienDo[q.id];
  const daCapNhat = the?.maBamDaOn !== undefined && the.maBamDaOn !== q.maBam;
  const nd = q[lang];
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
    <article className="question">
      <header>
        <h1 dangerouslySetInnerHTML={{ __html: nd.tieuDe }} />
        <p className="meta">
          <span className="badge">{tr(`tang.${q.tang}` as const)}</span>
          {q.tags.map((tag) => (
            <span key={tag} className="tag">
              #{tag}
            </span>
          ))}
          {daCapNhat && (
            <span className="badge updated">{tr("cau.daCapNhat")}</span>
          )}
        </p>
        {the && (
          <p className="meta">
            {tr("cau.daOn", { n: the.soLanOn, han: the.hanOn })}
          </p>
        )}
      </header>

      {sections.map((s) => (
        <section key={s.key} aria-labelledby={`muc-${s.key}`}>
          <h2
            id={`muc-${s.key}`}
            ref={s.key === keyMucMoi ? dauMucMoi : undefined}
            tabIndex={s.key === keyMucMoi ? -1 : undefined}
            dangerouslySetInnerHTML={{ __html: s.tieuDe }}
          />
          <RichHtml html={s.html} evidence={q.bangChung} />
        </section>
      ))}

      {!revealed && (
        <p>
          <button
            type="button"
            className="primary"
            aria-keyshortcuts="Space"
            onClick={reveal}
          >
            {tr("cau.hienDapAn")}
          </button>
        </p>
      )}
      {revealed && ketQua === null && <GradeButtons onGrade={grade} />}
      <p role="status" ref={vungKetQua} tabIndex={-1}>
        {ketQua && (
          <>
            {tr("cau.onLaiVao", { han: ketQua.hanOn })}
            {tiepTheo && (
              <>
                {" · "}
                <a href={toHash({ name: "cau", id: tiepTheo })}>
                  {tr("cau.tiepTheo")}
                </a>
              </>
            )}
          </>
        )}
      </p>
      <p className="muted">{tr("cau.phimTat")}</p>

      {revealed && <EvidenceList items={q.bangChung} />}
      {lienQuan.length > 0 && (
        <nav aria-labelledby="muc-lien-quan">
          <h2 id="muc-lien-quan">{tr("cau.lienQuan")}</h2>
          <ul>
            {lienQuan.map((r) => (
              <li key={r.id}>
                <a
                  href={toHash({ name: "cau", id: r.id })}
                  dangerouslySetInnerHTML={{ __html: r[lang].tieuDe }}
                />
              </li>
            ))}
          </ul>
        </nav>
      )}
    </article>
  );
}
