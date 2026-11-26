import { toHash } from '../lib/router';
import { chuaHoc, denHan, tienDoTheoMang } from '../lib/status';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';

/** Route #/: số câu đến hạn, tiến độ theo mảng, nút "Bắt đầu ôn". */
export function TodayPage() {
  const { areas, areaById, questions } = useContent();
  const { tienDo, homNay } = useProgress();
  const { lang, tr } = useI18n();
  const ids = questions.map((q) => q.id);
  const due = denHan(ids, tienDo, homNay);
  const moi = chuaHoc(ids, tienDo);
  const rows = tienDoTheoMang(areas, questions, tienDo, homNay);

  return (
    <section>
      <h1>{tr('homNay.tieuDe')}</h1>
      {questions.length === 0 ? (
        <p>{tr('homNay.rong')}</p>
      ) : (
        <>
          <p className="big">{tr('homNay.denHan', { n: due.length })}</p>
          {due.length > 0 ? (
            <p>
              <a className="button primary" href={toHash({ name: 'cau', id: due[0] })}>
                {tr('homNay.batDau')}
              </a>
            </p>
          ) : (
            <p>{tr('homNay.xong')}</p>
          )}
          {moi.length > 0 && (
            <p>
              {tr('homNay.cauMoi', { n: moi.length })}
              {' · '}
              <a href={toHash({ name: 'cau', id: moi[0] })}>{tr('homNay.hocMoi')}</a>
            </p>
          )}
        </>
      )}

      {questions.length > 0 && (
        <>
          <h2>{tr('homNay.trongMang')}</h2>
          <ul className="area-progress">
            {rows.map((r) => {
              const ten = areaById.get(r.mang)![lang];
              return (
                <li key={r.mang}>
                  <a href={toHash({ name: 'mang', mang: r.mang })}>{ten}</a>
                  <progress max={Math.max(1, r.tong)} value={r.daHoc} aria-label={ten} />
                  <span>{tr('mang.daHoc', { a: r.daHoc, b: r.tong })}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
