import type { Tang } from '../../../shared/content-types';
import { navigate, toHash, type Route } from '../lib/router';
import { TANG_LIST, TRANG_THAI_LIST, trangThai, type TrangThai } from '../lib/status';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';

/** Route #/mang/:mang?tang=&trangThai= — danh sách câu của một mảng, bộ lọc nằm trên URL. */
export function AreaPage({ route }: { route: Extract<Route, { name: 'mang' }> }) {
  const { areaById, questions } = useContent();
  const { tienDo, homNay } = useProgress();
  const { lang, tr } = useI18n();
  const area = areaById.get(route.mang);

  if (!area) {
    return (
      <section>
        <h1>{tr('mang.khongThay')}</h1>
        <p>
          <a href={toHash({ name: 'hom-nay' })}>{tr('chung.veHomNay')}</a>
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
    <section>
      <h1>{area[lang]}</h1>
      <div className="filters">
        <p>
          <label htmlFor="loc-tang">{tr('mang.locTang')}</label>{' '}
          <select
            id="loc-tang"
            value={route.tang ?? ''}
            onChange={(e) => setFilter({ tang: TANG_LIST.find((x) => x === e.target.value) })}
          >
            <option value="">{tr('mang.tatCa')}</option>
            {TANG_LIST.map((x) => (
              <option key={x} value={x}>
                {tr(`tang.${x}` as const)}
              </option>
            ))}
          </select>
        </p>
        <p>
          <label htmlFor="loc-trang-thai">{tr('mang.locTrangThai')}</label>{' '}
          <select
            id="loc-trang-thai"
            value={route.trangThai ?? ''}
            onChange={(e) => setFilter({ trangThai: TRANG_THAI_LIST.find((x) => x === e.target.value) })}
          >
            <option value="">{tr('mang.tatCa')}</option>
            {TRANG_THAI_LIST.map((x) => (
              <option key={x} value={x}>
                {tr(`trangThai.${x}` as const)}
              </option>
            ))}
          </select>
        </p>
      </div>

      {list.length === 0 ? (
        <p>{tr('mang.khongCoCau')}</p>
      ) : (
        <ul className="q-list">
          {list.map(({ q, st }) => (
            <li key={q.id}>
              <a href={toHash({ name: 'cau', id: q.id })} dangerouslySetInnerHTML={{ __html: q[lang].tieuDe }} />{' '}
              <span className="badge">{tr(`tang.${q.tang}` as const)}</span>{' '}
              <span className="status">{tr(`trangThai.${st}` as const)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
