import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import { listQuestionFiles } from '../content/build';
import { EV_REF_RE } from '../content/markers';
import { parseQuestion } from '../content/parse-question';
import { maskCode } from '../content/prose';
import { sentenceBounds } from '../content/rules/numbers';
import { chuanHoaNguon, docTrangDaTai } from './tai-nguon';

/**
 * Đối chiếu báo cáo kiểm sự thật và phiếu chấm với chính file câu, và tính phán quyết đạt/trượt (spec D2 mục 6–7).
 * Đây là nơi DUY NHẤT định nghĩa ngưỡng đạt. Kịch bản Workflow không đọc được file, nên nó giao cho một agent
 * chạy `npm run d2 -- doi-chieu <id> --vong <n>` và dùng dòng JSON in ra làm nguồn duy nhất để quyết đạt, trượt
 * hay làm lại. Hai vai kiểm tự kiểm bằng `--vai kiem|cham`: chỉ đọc và chỉ in phần của vai mình.
 */

type Vai = 'kiem' | 'cham';

interface KiemJson {
  id: string;
  vong: number;
  bangChungDaKiem: { id: string; loai: string; trich: string }[];
  /** `bangChung`: một `eN` (chuỗi, `""` nếu không có; dạng báo cáo cũ) hoặc mảng `eN` (một khẳng định phủ nhiều bằng chứng của cùng đoạn). */
  khangDinh: { stt: number; ngonNgu: string; trichBai: string; bangChung: string | string[]; doiUng: number; ketQua: string; trichNguon: string }[];
  phienBan: unknown[];
}
interface ChamJson {
  id: string;
  vong: number;
  tieuChi: { so: number; diem: number; canCu: string[]; diemYeu: { trich: string }[] }[];
  hoiDon: { traLoiDuoc: boolean; doanTraLoi: string }[];
  coDo: { loai: string; trichBai: string }[];
  tongDiem: number;
}

/** Độ dài tối thiểu của một mảnh trích (trích bị ghép bằng `…` thì tính từng mảnh), trừ khi mảnh bằng nguyên một câu. */
const DOAN_TOI_THIEU = 20;

const chuanHoa = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim();
/** Tách trích thành các mảnh nối bằng `…`. */
const tachManh = (trich: string) =>
  chuanHoa(trich)
    .split(/\s*(?:…|\.\.\.)\s*/)
    .filter(Boolean);

/**
 * `trich` có nguyên văn trong `bai` không: chỉ bỏ qua khác biệt khoảng trắng. Tối đa 2 đoạn ghép bằng `…`
 * (dấu `…` ở đầu hoặc cuối không tính là ghép); mỗi đoạn ≥ 20 ký tự, trừ khi đoạn bằng nguyên một câu của bài.
 */
export function coTrongBai(trich: string, bai: string): boolean {
  const b = chuanHoa(bai);
  // Cả trích (kể cả khi chính câu trong bài có dấu …) có nguyên văn trong bài thì hợp lệ.
  const ca = chuanHoa(trich);
  if (ca && b.includes(ca) && (ca.length >= DOAN_TOI_THIEU || cauCuaBai(bai).has(boDauDong(ca)))) return true;
  const doan = tachManh(trich);
  if (doan.length === 0 || doan.length > 2) return false;
  return doan.every((d) => b.includes(d) && (d.length >= DOAN_TOI_THIEU || cauCuaBai(bai).has(boDauDong(d))));
}

let cacheCau: { bai: string; cau: Set<string> } | undefined;
/** Mọi câu (đã bỏ ký hiệu đầu dòng) của khối vi và en, tách đúng như quy tắc con số. */
function cauCuaBai(bai: string): Set<string> {
  if (cacheCau?.bai === bai) return cacheCau.cau;
  const { question } = parseQuestion('cau.md', bai);
  const cau = new Set<string>();
  for (const ngonNgu of ['vi', 'en'] as const) {
    const b = question.blocks[ngonNgu];
    if (!b) continue;
    const text = maskCode(b.content);
    for (let pos = 0; pos < text.length; ) {
      const [s, e] = sentenceBounds(text, pos, pos + 1);
      const het = /[.!?]/.test(text[e] ?? '') ? e + 1 : e;
      const c = boDauDong(chuanHoa(b.content.slice(s, het)));
      if (c) cau.add(c);
      pos = Math.max(e + 1, pos + 1);
    }
  }
  cacheCau = { bai, cau };
  return cau;
}

/** Bỏ ký hiệu đầu dòng (gạch đầu dòng, số thứ tự, tiêu đề, trích dẫn) để so câu với trích. */
const boDauDong = (s: string) => s.replace(/^(?:[-*+]|\d+\.|#{1,6}|>)\s+/, '');

export type LoaiDoan = 'van' | 'muc-ds' | 'bang' | 'trich-dan' | 'tieu-de';
export interface Doan {
  ngonNgu: 'vi' | 'en';
  loai: LoaiDoan;
  /** Tiêu đề `##` gần nhất phía trên (không có thì `""`). */
  muc: string;
  /** Dòng đầu của đoạn trong file. */
  dong: number;
  /** Văn bản gốc của đoạn (kể cả inline code), đã gộp khoảng trắng. */
  van: string;
  /** Các `eN` khác nhau xuất hiện ngoài code trong đoạn, theo thứ tự gặp. */
  ids: string[];
}

const RE_TIEU_DE = /^#{1,6}\s/;
const RE_MUC_DS = /^\s*(?:[-*+]|\d+[.)])\s+/;
const RE_BANG = /^\s*\|/;
const RE_KE_BANG = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const RE_TRICH_DAN = /^\s*>/;

/**
 * Tách khối vi và en thành "đoạn": khối văn xuôi giữa hai dòng trống, một mục danh sách (kể cả dòng nối),
 * một hàng bảng (bỏ hàng kẻ), một blockquote liền, một dòng tiêu đề. Code và mermaid bị che bằng `maskCode`
 * nên thành dòng trống, không thuộc đoạn nào; `{eN}` trong inline code không tính.
 */
export function doanVan(bai: string): Doan[] {
  const { question } = parseQuestion('cau.md', bai);
  const out: Doan[] = [];
  for (const ngonNgu of ['vi', 'en'] as const) {
    const b = question.blocks[ngonNgu];
    if (!b) continue;
    const goc = b.content.split('\n');
    const che = maskCode(b.content).split('\n');
    let muc = '';
    let dang: { loai: LoaiDoan; tu: number; den: number } | undefined;
    const xong = () => {
      if (!dang) return;
      const dongChe = che.slice(dang.tu, dang.den + 1).join('\n');
      const ids = [...new Set([...dongChe.matchAll(new RegExp(EV_REF_RE.source, 'g'))].map((m) => m[1]))];
      out.push({ ngonNgu, loai: dang.loai, muc, dong: b.startLine + dang.tu, van: chuanHoa(goc.slice(dang.tu, dang.den + 1).join('\n')), ids });
      dang = undefined;
    };
    const moi = (loai: LoaiDoan, i: number) => {
      xong();
      dang = { loai, tu: i, den: i };
    };
    che.forEach((dong, i) => {
      if (!dong.trim()) return xong();
      if (RE_TIEU_DE.test(dong)) {
        xong();
        if (/^##\s/.test(dong)) muc = chuanHoa(goc[i].replace(/^##\s+/, ''));
        moi('tieu-de', i);
        return xong();
      }
      if (RE_BANG.test(dong)) {
        xong();
        if (RE_KE_BANG.test(dong)) return;
        moi('bang', i);
        return xong();
      }
      if (RE_TRICH_DAN.test(dong)) {
        if (dang?.loai === 'trich-dan') dang.den = i;
        else moi('trich-dan', i);
        return;
      }
      if (RE_MUC_DS.test(dong)) return moi('muc-ds', i);
      if (!dang || dang.loai === 'trich-dan') return moi('van', i);
      dang.den = i;
    });
    xong();
  }
  return out;
}

/** `trich` (hoặc mọi mảnh nối bằng `…` của nó) nằm trong văn bản đoạn `van`. */
function trongDoan(trich: string, van: string): boolean {
  const ca = chuanHoa(trich);
  if (ca && van.includes(ca)) return true;
  const manh = tachManh(trich);
  return manh.length > 0 && manh.every((m) => van.includes(m));
}

/** Danh sách `eN` của một khẳng định, chấp nhận cả dạng chuỗi cũ. */
const dsBangChung = (k: { bangChung: string | string[] }): string[] =>
  (Array.isArray(k.bangChung) ? k.bangChung : [k.bangChung]).map((x) => x.trim()).filter(Boolean);

const rutGon = (s: string) => (s.length > 60 ? `${s.slice(0, 60)}…` : s);

function bangChungCuaBai(bai: string): Map<string, string> | string {
  const { question } = parseQuestion('cau.md', bai);
  const block = question.blocks['bang-chung'];
  if (!block) return 'không đọc được khối :::bang-chung của bài';
  try {
    const data: unknown = parseYaml(block.content);
    if (!Array.isArray(data)) return 'không đọc được khối :::bang-chung của bài (không phải danh sách)';
    const m = new Map<string, string>();
    for (const x of data as { id?: unknown; loai?: unknown }[]) if (typeof x?.id === 'string') m.set(x.id, String(x.loai));
    return m;
  } catch (e) {
    return `không đọc được khối :::bang-chung của bài: ${(e as Error).message}`;
  }
}

export function doiChieuKiem(bai: string, kiem: Pick<KiemJson, 'bangChungDaKiem' | 'khangDinh'>): string[] {
  const bc = bangChungCuaBai(bai);
  if (typeof bc === 'string') return [bc];
  const loi: string[] = [];
  const daKiem = new Map(kiem.bangChungDaKiem.map((x) => [x.id, x]));
  for (const id of bc.keys()) if (!daKiem.has(id)) loi.push(`bangChungDaKiem thiếu ${id}`);
  for (const id of daKiem.keys()) if (!bc.has(id)) loi.push(`bangChungDaKiem có ${id} nhưng bài không có`);
  for (const [id, x] of daKiem) {
    if (bc.has(id) && bc.get(id) !== x.loai) loi.push(`bangChungDaKiem: ${id} ghi loai "${x.loai}" nhưng bài ghi "${bc.get(id)}"`);
    if (bc.get(id) === 'nguon' && chuanHoa(x.trich).length < DOAN_TOI_THIEU) loi.push(`bangChungDaKiem: ${id} (nguon) cần trich nguyên văn ≥ ${DOAN_TOI_THIEU} ký tự từ nguồn`);
  }
  const theoStt = new Map(kiem.khangDinh.map((k) => [k.stt, k]));
  for (const k of kiem.khangDinh) {
    if (!coTrongBai(k.trichBai, bai)) loi.push(`khangDinh ${k.stt}: trichBai không có nguyên văn trong bài`);
    const ds = dsBangChung(k);
    for (const e of ds) if (!bc.has(e)) loi.push(`khangDinh ${k.stt}: bangChung "${e}" không có trong bài`);
    if (ds.length > 1) {
      const thieu = ds.filter((e) => !k.trichBai.includes(`{${e}}`));
      if (thieu.length) loi.push(`khangDinh ${k.stt}: gắn nhiều bằng chứng (${ds.join(', ')}) nhưng trichBai thiếu ${thieu.map((e) => `{${e}}`).join(', ')}`);
    }
    if (k.doiUng !== 0) {
      const d = theoStt.get(k.doiUng);
      if (!d) loi.push(`khangDinh ${k.stt}: doiUng ${k.doiUng} không có khẳng định nào mang stt đó`);
      else if (d.ngonNgu === k.ngonNgu) loi.push(`khangDinh ${k.stt}: doiUng ${k.doiUng} trỏ tới khẳng định cùng ngôn ngữ (${k.ngonNgu})`);
    }
  }
  // Phủ theo đoạn: mỗi cặp (đoạn, eN) cần một khẳng định cùng ngôn ngữ, trích hợp lệ nằm trong đoạn, ghi eN đó
  // trong bangChung. Khẳng định gắn nhiều eN chỉ tính cho các eN mà trích của nó chứa `{eN}`.
  const hopLe = kiem.khangDinh
    .filter((k) => coTrongBai(k.trichBai, bai))
    .map((k) => {
      const ds = dsBangChung(k);
      return { k, ds: ds.length > 1 ? ds.filter((e) => k.trichBai.includes(`{${e}}`)) : ds };
    });
  for (const d of doanVan(bai)) {
    const thieu = d.ids.filter((e) => !hopLe.some(({ k, ds }) => k.ngonNgu === d.ngonNgu && ds.includes(e) && trongDoan(k.trichBai, d.van)));
    if (thieu.length) loi.push(`đoạn có bằng chứng thiếu khẳng định cho ${thieu.join(', ')} (${d.ngonNgu}, mục "${d.muc}", dòng ${d.dong}): "${rutGon(d.van)}"`);
  }
  return loi;
}

export function doiChieuCham(bai: string, cham: Pick<ChamJson, 'tieuChi' | 'hoiDon' | 'coDo'>): string[] {
  const loi: string[] = [];
  const kiem = (trich: string, noi: string) => {
    if (!coTrongBai(trich, bai)) loi.push(`${noi} không có nguyên văn trong bài: "${trich}"`);
  };
  for (const t of cham.tieuChi) {
    t.canCu.forEach((x, i) => kiem(x, `tieuChi ${t.so} canCu[${i}]`));
    t.diemYeu.forEach((x, i) => kiem(x.trich, `tieuChi ${t.so} diemYeu[${i}]`));
  }
  cham.hoiDon.forEach((h, i) => {
    if (h.traLoiDuoc) kiem(h.doanTraLoi, `hoiDon ${i + 1} doanTraLoi`);
  });
  cham.coDo.forEach((c, i) => kiem(c.trichBai, `coDo ${i + 1} trichBai`));
  return loi;
}

const SCHEMA_DIR = new URL('../../docs/superpowers/d2/', import.meta.url);
const zodTu = (ten: string) => z.fromJSONSchema(JSON.parse(readFileSync(new URL(ten, SCHEMA_DIR), 'utf8')) as Parameters<typeof z.fromJSONSchema>[0]);
let schemas: { kiem: z.ZodType; cham: z.ZodType } | undefined;
const schema = () => (schemas ??= { kiem: zodTu('schema-kiem.json'), cham: zodTu('schema-cham.json') });

/** Kết quả in ra của `npm run d2 -- doi-chieu <id>`: nguồn duy nhất của phán quyết đạt/trượt cho kịch bản lô. */
export interface PhanQuyet {
  /** Báo cáo kiểm hợp lệ và đạt: không khẳng định nào khác DAT, không lỗi phiên bản. */
  kiemDat: boolean;
  /** Phiếu chấm hợp lệ và đạt: tổng ≥ 20/24, không tiêu chí nào dưới 3, không cờ đỏ (spec D2 mục 7). */
  chamDat: boolean;
  /** Lỗi khiến báo cáo/phiếu không hợp lệ (phải làm lại), tách theo vai. Trượt ngưỡng không phải lỗi. */
  loi: { kiem: string[]; cham: string[] };
  tomTatKiem: string;
  tomTatCham: string;
  tongDiem: number;
  diem: number[];
  coDo: string[];
}

/** Câu và vòng đang đối chiếu; có thì báo cáo mang id/vong khác là không hợp lệ. */
export interface MongDoi {
  id?: string;
  vong?: number;
  /** eN → văn bản trang đã tải bằng `tai-nguon` (đã chuẩn hóa). Có thì `trichNguon` của khẳng định DAT phải có trên trang. */
  trang?: Map<string, string>;
}

const loiSchema = (ten: string, r: { error: z.ZodError }) =>
  r.error.issues.slice(0, 10).map((i) => `${ten}: sai schema-${ten}.json ở ${i.path.join('.') || '(gốc)'}: ${i.message}`);

function loiMongDoi(x: { id: string; vong: number }, md: MongDoi): string[] {
  const loi: string[] = [];
  if (md.id !== undefined && x.id !== md.id) loi.push(`sai câu: id "${x.id}" nhưng đang đối chiếu "${md.id}"`);
  if (md.vong !== undefined && x.vong !== md.vong) loi.push(`báo cáo cũ: vong ${x.vong} nhưng đang ở vòng ${md.vong}`);
  return loi;
}

function phanQuyetKiem(bai: string, raw: unknown, md: MongDoi): { dat: boolean; loi: string[]; tomTat: string } {
  if (raw === undefined) return { dat: false, loi: ['chưa có báo cáo kiểm sự thật'], tomTat: '' };
  const r = schema().kiem.safeParse(raw);
  if (!r.success) return { dat: false, loi: loiSchema('kiem', r), tomTat: '' };
  const k = r.data as KiemJson;
  const loi = [...loiMongDoi(k, md), ...doiChieuKiem(bai, k)];
  const loai = new Map(k.bangChungDaKiem.map((x) => [x.id, x.loai]));
  for (const x of k.khangDinh) {
    const e = dsBangChung(x).find((id) => loai.get(id) === 'nguon' || loai.get(id) === 'chay');
    if (x.ketQua === 'DAT' && e && !x.trichNguon.trim()) {
      loi.push(`khangDinh ${x.stt}: DAT với bằng chứng ${loai.get(e)} ${e} nhưng trichNguon rỗng`);
    }
  }
  const trang = md.trang ?? new Map<string, string>();
  for (const x of k.khangDinh) {
    if (x.ketQua !== 'DAT' || !x.trichNguon.trim()) continue;
    const ds = dsBangChung(x);
    const daTai = ds.filter((e) => loai.get(e) === 'nguon' && trang.has(e));
    if (!daTai.length) continue;
    const manh = tachManh(x.trichNguon).map(chuanHoaNguon);
    const trangChuan = daTai.map((e) => chuanHoaNguon(trang.get(e)!));
    // Mỗi trang đã tải phải chứa ít nhất một mảnh trích; nếu mọi bằng chứng (trừ chua-kiem) đều là trang đã tải
    // thì mọi mảnh phải có trên một trong các trang đó (một eN: mọi mảnh có trên trang, như trước).
    const conLai = ds.filter((e) => !daTai.includes(e) && loai.get(e) !== 'chua-kiem');
    const sai =
      trangChuan.some((t) => !manh.some((m) => t.includes(m))) || (conLai.length === 0 && manh.some((m) => !trangChuan.some((t) => t.includes(m))));
    if (sai) loi.push(`khangDinh ${x.stt}: trích nguồn không có trên trang đã tải (${daTai.join(', ')}): "${x.trichNguon}"`);
  }
  const bc = bangChungCuaBai(bai);
  const khongKiem = typeof bc === 'string' ? [] : [...bc].filter(([e, l]) => l === 'nguon' && !trang.has(e)).map(([e]) => e);
  const dem: Record<string, number> = {};
  for (const x of k.khangDinh) dem[x.ketQua] = (dem[x.ketQua] ?? 0) + 1;
  const dat = loi.length === 0 && k.khangDinh.every((x) => x.ketQua === 'DAT') && k.phienBan.length === 0;
  const tomTat = `${k.khangDinh.length} khẳng định ${JSON.stringify(dem)}, ${k.phienBan.length} lỗi phiên bản${khongKiem.length ? ` · không kiểm được tự động: ${khongKiem.join(', ')}` : ''}`;
  return { dat, loi, tomTat };
}

function phanQuyetCham(bai: string, raw: unknown, md: MongDoi) {
  const rong = { tong: 0, diem: [] as number[], coDo: [] as string[] };
  if (raw === undefined) return { dat: false, loi: ['chưa có phiếu chấm'], tomTat: '', ...rong };
  const r = schema().cham.safeParse(raw);
  if (!r.success) return { dat: false, loi: loiSchema('cham', r), tomTat: '', ...rong };
  const c = r.data as ChamJson;
  const loi = [...loiMongDoi(c, md), ...doiChieuCham(bai, c)];
  const theoSo = [...c.tieuChi].sort((a, b) => a.so - b.so);
  if (theoSo.map((t) => t.so).join(',') !== '1,2,3,4,5,6') loi.push('tieuChi phải có đủ số 1–6, mỗi số một lần');
  const diem = theoSo.map((t) => t.diem);
  const tong = diem.reduce((a, b) => a + b, 0);
  if (c.tongDiem !== tong) loi.push(`tongDiem ghi ${c.tongDiem} nhưng tổng 6 tiêu chí là ${tong}`);
  const n = c.hoiDon.filter((h) => h.traLoiDuoc).length;
  const d5 = c.tieuChi.find((t) => t.so === 5)?.diem ?? 0;
  const khop = n === 3 ? d5 === 4 : n === 2 ? d5 <= 3 : d5 <= 2;
  if (!khop) loi.push(`tiêu chí 5 được ${d5} điểm nhưng trả lời được ${n}/3 câu hỏi dồn (3/3 → 4; 2/3 → tối đa 3; 1/3 hoặc 0/3 → tối đa 2)`);
  const coDo = c.coDo.map((x) => x.loai);
  // Ngưỡng spec D2 mục 7: tổng ≥ 20/24, không tiêu chí nào dưới 3; cộng: không cờ đỏ.
  const dat = loi.length === 0 && tong >= 20 && Math.min(...diem) >= 3 && coDo.length === 0;
  const tomTat = `${tong}/24 [${diem.join(' ')}]${coDo.length ? ` cờ đỏ: ${coDo.join(', ')}` : ''}`;
  return { dat, loi, tomTat, tong, diem, coDo };
}

/** Phán quyết từ nội dung bài và hai báo cáo đã đọc (undefined: chưa có). Không ném với dữ liệu sai. */
export function phanQuyet(bai: string, kiem: unknown, cham: unknown, md: MongDoi = {}): PhanQuyet {
  const k = phanQuyetKiem(bai, kiem, md);
  const c = phanQuyetCham(bai, cham, md);
  return {
    kiemDat: k.dat,
    chamDat: c.dat,
    loi: { kiem: k.loi, cham: c.loi },
    tomTatKiem: k.tomTat,
    tomTatCham: c.tomTat,
    tongDiem: c.tong,
    diem: c.diem,
    coDo: c.coDo,
  };
}

function docBai(contentDir: string, id: string): string {
  const file = listQuestionFiles(contentDir).find((f) => f.endsWith(`/${id}.md`));
  if (!file) throw new Error(`Không thấy file câu ${id} trong ${join(contentDir, 'cau-hoi')}`);
  return readFileSync(join(contentDir, file), 'utf8');
}

/** Đọc `.nhap/<vai>-<id>.json`: trả dữ liệu, hoặc lỗi (chưa ghi, JSON hỏng). */
function docBaoCao(contentDir: string, id: string, vai: Vai): { data?: unknown; loi?: string } {
  const ten = `${vai}-${id}.json`;
  const p = join(contentDir, '.nhap', ten);
  if (!existsSync(p)) return { loi: `chưa ghi .nhap/${ten}` };
  try {
    return { data: JSON.parse(readFileSync(p, 'utf8')) as unknown };
  } catch (e) {
    return { loi: `${ten} không phải JSON hợp lệ: ${(e as Error).message}` };
  }
}

/** Bản cho kịch bản lô: đọc file câu và cả hai báo cáo trên đĩa rồi tính phán quyết. */
export function doiChieu(contentDir: string, id: string, vong?: number): PhanQuyet {
  const bai = docBai(contentDir, id);
  const k = docBaoCao(contentDir, id, 'kiem');
  const c = docBaoCao(contentDir, id, 'cham');
  const pq = phanQuyet(bai, k.data, c.data, { id, vong, trang: docTrangDaTai(contentDir, id) });
  if (k.loi) Object.assign(pq, { kiemDat: false, loi: { ...pq.loi, kiem: [k.loi] } });
  if (c.loi) Object.assign(pq, { chamDat: false, loi: { ...pq.loi, cham: [c.loi] } });
  return pq;
}

export type KetQuaVai =
  | { vai: 'kiem'; dat: boolean; loi: string[]; tomTat: string }
  | { vai: 'cham'; dat: boolean; loi: string[]; tomTat: string; tongDiem: number; diem: number[]; coDo: string[] };

/** Bản cho từng vai tự kiểm: chỉ đọc file của vai đó, chỉ trả phần của vai đó (không lộ báo cáo vai kia). */
export function doiChieuVai(contentDir: string, id: string, vai: Vai, vong?: number): KetQuaVai {
  const bai = docBai(contentDir, id);
  const bc = docBaoCao(contentDir, id, vai);
  const md = { id, vong, trang: vai === 'kiem' ? docTrangDaTai(contentDir, id) : undefined };
  if (vai === 'kiem') {
    const k = bc.loi ? { dat: false, loi: [bc.loi], tomTat: '' } : phanQuyetKiem(bai, bc.data, md);
    return { vai, dat: k.dat, loi: k.loi, tomTat: k.tomTat };
  }
  const c = bc.loi ? { dat: false, loi: [bc.loi], tomTat: '', tong: 0, diem: [], coDo: [] } : phanQuyetCham(bai, bc.data, md);
  return { vai, dat: c.dat, loi: c.loi, tomTat: c.tomTat, tongDiem: c.tong, diem: c.diem, coDo: c.coDo };
}

/** `doi-chieu <id> [--vai kiem|cham] [--vong 0|1|2]`. */
export function parseDoiChieuArgs(argv: string[]): { id: string; vai?: Vai; vong?: number } {
  const out: { id: string; vai?: Vai; vong?: number } = { id: '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--vai') {
      const v = argv[++i];
      if (v !== 'kiem' && v !== 'cham') throw new Error('--vai phải là kiem hoặc cham');
      out.vai = v;
    } else if (a === '--vong') {
      const v = argv[++i];
      if (v === undefined || !/^[0-2]$/.test(v)) throw new Error('--vong phải là 0, 1 hoặc 2');
      out.vong = Number(v);
    } else if (a.startsWith('--')) {
      throw new Error(`Tham số không hợp lệ: ${a}`);
    } else if (out.id) {
      throw new Error(`Thừa tham số: ${a}`);
    } else {
      out.id = a;
    }
  }
  if (!out.id) throw new Error('Thiếu id câu');
  return out;
}
