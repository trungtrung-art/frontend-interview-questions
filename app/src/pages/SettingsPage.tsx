import { useState, type FormEvent } from 'react';
import { apDungSaoLuu, docSaoLuu, docText, taoSaoLuu, type CheDoNhap, type KetQuaDoc } from '../lib/backup';
import { ngayDiaPhuong } from '../lib/dates';
import type { GiaoDien, Lang } from '../lib/types';
import { useProgress } from '../state/progress';
import { useI18n, type Translate } from '../state/use-i18n';

const NGON_NGU: readonly { value: Lang; label: string }[] = [
  { value: 'vi', label: 'Tiếng Việt' },
  { value: 'en', label: 'English' },
];
const GIAO_DIEN: readonly GiaoDien[] = ['he-thong', 'sang', 'toi'];
const CHE_DO: readonly CheDoNhap[] = ['gop', 'ghi-de'];

function moTaLoi(kq: Extract<KetQuaDoc, { ok: false }>, tr: Translate): string {
  const loai = tr(`saoLuu.loi.${kq.loi}` as const);
  return kq.chiTiet ? `${loai} (${kq.chiTiet})` : loai;
}

/** Route #/cai-dat. */
export function SettingsPage() {
  const { caiDat, doiCaiDat, snapshot, thayToanBo, now } = useProgress();
  const { tr } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [cheDo, setCheDo] = useState<CheDoNhap>('gop');
  const [thongBao, setThongBao] = useState<{ loi: boolean; text: string } | null>(null);

  const xuat = () => {
    const luc = now();
    const blob = new Blob([JSON.stringify(taoSaoLuu(snapshot(), luc), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `on-tap-${ngayDiaPhuong(luc)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const nhap = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) {
      setThongBao({ loi: true, text: tr('saoLuu.chuaChon') });
      return;
    }
    try {
      // Kiểm tra trước, chỉ ghi kho khi file hợp lệ (spec 6.5)
      const kq = docSaoLuu(await docText(file));
      if (!kq.ok) {
        setThongBao({ loi: true, text: tr('saoLuu.loi', { lyDo: moTaLoi(kq, tr) }) });
        return;
      }
      await thayToanBo(apDungSaoLuu(snapshot(), kq.saoLuu, cheDo));
      setThongBao({ loi: false, text: tr('saoLuu.daNhap') });
    } catch {
      setThongBao({ loi: true, text: tr('saoLuu.loi.doc') });
    }
  };

  return (
    <section>
      <h1>{tr('caiDat.tieuDe')}</h1>
      <fieldset>
        <legend>{tr('caiDat.ngonNgu')}</legend>
        {NGON_NGU.map((n) => (
          <label key={n.value} className="check">
            <input
              type="radio"
              name="ngon-ngu"
              value={n.value}
              checked={caiDat.ngonNgu === n.value}
              onChange={() => void doiCaiDat({ ngonNgu: n.value })}
            />
            <span lang={n.value}>{n.label}</span>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>{tr('caiDat.giaoDien')}</legend>
        {GIAO_DIEN.map((g) => (
          <label key={g} className="check">
            <input
              type="radio"
              name="giao-dien"
              value={g}
              checked={caiDat.giaoDien === g}
              onChange={() => void doiCaiDat({ giaoDien: g })}
            />
            {tr(`giaoDien.${g}` as const)}
          </label>
        ))}
      </fieldset>

      <p>
        <label className="check">
          <input type="checkbox" checked={caiDat.phimTat} onChange={(e) => void doiCaiDat({ phimTat: e.target.checked })} />
          {tr('caiDat.phimTat')}
        </label>
      </p>

      <h2>{tr('saoLuu.tieuDe')}</h2>
      <p>
        <button type="button" onClick={xuat}>
          {tr('saoLuu.xuat')}
        </button>
      </p>
      <form onSubmit={(e) => void nhap(e)}>
        <p>
          <label>
            {tr('saoLuu.chonFile')}{' '}
            <input type="file" accept="application/json,.json" onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setThongBao(null);
              }} />
          </label>
        </p>
        <fieldset>
          <legend>{tr('saoLuu.cheDo')}</legend>
          {CHE_DO.map((c) => (
            <label key={c} className="check">
              <input type="radio" name="che-do" value={c} checked={cheDo === c} onChange={() => setCheDo(c)} />
              {tr(c === 'gop' ? 'saoLuu.gop' : 'saoLuu.ghiDe')}
            </label>
          ))}
        </fieldset>
        <p>
          <button type="submit">{tr('saoLuu.nhap')}</button>
        </p>
      </form>
      {thongBao && (
        <p role={thongBao.loi ? 'alert' : 'status'} className={thongBao.loi ? 'msg-bad' : 'msg-ok'}>
          {thongBao.text}
        </p>
      )}
    </section>
  );
}
