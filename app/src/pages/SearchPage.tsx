import { useEffect, useMemo, useState } from 'react';
import { navigate, toHash } from '../lib/router';
import { useContent } from '../state/content';
import { useI18n } from '../state/use-i18n';

/** Route #/tim?q=&dapAn=1 (spec 6.1). */
export function SearchPage({ q, dapAn }: { q: string; dapAn: boolean }) {
  const { search, questionById, areaById } = useContent();
  const { lang, tr } = useI18n();
  const [text, setText] = useState(q);
  // URL đổi từ nơi khác (ô tìm ở thanh trên, nút Back) → đồng bộ ô nhập
  useEffect(() => setText(q), [q]);

  const hits = useMemo(
    () =>
      search(text, dapAn).flatMap((h) => {
        const x = questionById.get(h.id);
        return x ? [x] : [];
      }),
    [search, text, dapAn, questionById],
  );
  const go = (next: { q: string; dapAn: boolean }) => navigate({ name: 'tim', ...next }, { replace: true });

  return (
    <section>
      <h1>{tr('tim.tieuDe')}</h1>
      <form role="search" aria-label={tr('tim.nhan')} onSubmit={(e) => e.preventDefault()}>
        <p>
          <label htmlFor="tim-q">{tr('tim.nhan')}</label>{' '}
          <input
            id="tim-q"
            type="search"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              go({ q: e.target.value, dapAn });
            }}
          />
        </p>
        <p>
          <label className="check">
            <input type="checkbox" checked={dapAn} onChange={(e) => go({ q: text, dapAn: e.target.checked })} />
            {tr('tim.dapAn')}
          </label>
        </p>
      </form>

      {!text.trim() ? (
        <p>{tr('tim.goiY')}</p>
      ) : hits.length === 0 ? (
        <p role="status">{tr('tim.khongCo')}</p>
      ) : (
        <>
          <p role="status">{tr('tim.ketQua', { n: hits.length })}</p>
          <ul className="q-list">
            {hits.map((x) => (
              <li key={x.id}>
                <a href={toHash({ name: 'cau', id: x.id })} dangerouslySetInnerHTML={{ __html: x[lang].tieuDe }} />{' '}
                <span className="muted">{areaById.get(x.mang)?.[lang]}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
