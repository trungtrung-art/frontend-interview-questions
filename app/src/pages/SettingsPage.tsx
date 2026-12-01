import { Download, FileUp, Upload } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { apDungSaoLuu, docSaoLuu, docText, taoSaoLuu, type CheDoNhap, type KetQuaDoc } from '../lib/backup';
import { ngayDiaPhuong } from '../lib/dates';
import type { GiaoDien, Lang } from '../lib/types';
import { useProgress } from '../state/progress';
import { useI18n, type Translate } from '../state/use-i18n';
import { Button, lopNut } from '../ui/Button';
import { Card } from '../ui/Card';
import { PillGroup } from '../ui/PillGroup';
import { Switch } from '../ui/Switch';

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
  const id = useId();
  const nhanFileId = `${id}-nhan-file`;
  const tenFileId = `${id}-ten-file`;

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
    <section className="space-y-6">
      <h1>{tr('caiDat.tieuDe')}</h1>
      <Card className="flex flex-col gap-6 p-5 md:p-6">
        <PillGroup<Lang>
          legend={tr('caiDat.ngonNgu')}
          name="ngon-ngu"
          value={caiDat.ngonNgu}
          onChange={(v) => void doiCaiDat({ ngonNgu: v })}
          options={NGON_NGU.map((n) => ({ value: n.value, label: n.label, lang: n.value }))}
        />
        <PillGroup<GiaoDien>
          legend={tr('caiDat.giaoDien')}
          name="giao-dien"
          value={caiDat.giaoDien}
          onChange={(v) => void doiCaiDat({ giaoDien: v })}
          options={GIAO_DIEN.map((g) => ({ value: g, label: tr(`giaoDien.${g}` as const) }))}
        />
        <Switch
          label={tr('caiDat.phimTat')}
          checked={caiDat.phimTat}
          onChange={(v) => void doiCaiDat({ phimTat: v })}
        />
      </Card>

      <Card as="section" aria-labelledby="muc-sao-luu" className="space-y-5 p-5 md:p-6">
        <h2 id="muc-sao-luu">{tr('saoLuu.tieuDe')}</h2>
        <p>
          <Button onClick={xuat}>
            <Download aria-hidden="true" className="size-4" />
            {tr('saoLuu.xuat')}
          </Button>
        </p>
        <form onSubmit={(e) => void nhap(e)} className="flex flex-col gap-5">
          <p>
            {/* Ô file thật ẩn bằng mắt (vẫn focus được, vẫn trong label nên bấm nút giả là mở hộp chọn file). */}
            <label className="flex flex-col gap-1.5">
              <span id={nhanFileId} className="font-semibold">
                {tr('saoLuu.chonFile')}
              </span>
              <span className="flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  accept="application/json,.json"
                  aria-labelledby={nhanFileId}
                  aria-describedby={tenFileId}
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    setThongBao(null);
                  }}
                  className="peer sr-only"
                />
                <span
                  className={lopNut(
                    'secondary',
                    'sm',
                    'peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-thuong-hieu peer-focus-visible:transition-none',
                  )}
                >
                  <FileUp aria-hidden="true" className="size-4" />
                  {tr('saoLuu.nutChonFile')}
                </span>
                <span id={tenFileId} className="min-w-0 text-sm break-all text-chu-phu">
                  {file?.name ?? tr('saoLuu.chuaCoFile')}
                </span>
              </span>
            </label>
          </p>
          <PillGroup<CheDoNhap>
            legend={tr('saoLuu.cheDo')}
            name="che-do"
            value={cheDo}
            onChange={setCheDo}
            options={CHE_DO.map((c) => ({ value: c, label: tr(c === 'gop' ? 'saoLuu.gop' : 'saoLuu.ghiDe') }))}
          />
          <p>
            <Button type="submit" bienThe="primary">
              <Upload aria-hidden="true" className="size-4" />
              {tr('saoLuu.nhap')}
            </Button>
          </p>
        </form>
        {thongBao && (
          <p role={thongBao.loi ? 'alert' : 'status'} className={thongBao.loi ? 'font-semibold text-loi' : 'font-semibold text-on'}>
            {thongBao.text}
          </p>
        )}
      </Card>
    </section>
  );
}
