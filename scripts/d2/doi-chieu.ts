import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import { listQuestionFiles } from '../content/build';
import { parseQuestion } from '../content/parse-question';

/**
 * Đối chiếu báo cáo kiểm sự thật và phiếu chấm với chính file câu, và tính phán quyết đạt/trượt (spec D2 mục 6–7).
 * Đây là nơi DUY NHẤT định nghĩa ngưỡng đạt. Kịch bản Workflow không đọc được file, nên nó giao cho một agent
 * chạy `npm run d2 -- doi-chieu <id>` và dùng JSON in ra làm nguồn duy nhất để quyết đạt, trượt hay làm lại.
 */

interface KiemJson {
  bangChungDaKiem: { id: string; loai: string }[];
  khangDinh: { stt: number; trichBai: string; bangChung: string; ketQua: string; trichNguon: string }[];
  phienBan: unknown[];
}
interface ChamJson {
  tieuChi: { so: number; diem: number; canCu: string[]; diemYeu: { trich: string }[] }[];
  hoiDon: { traLoiDuoc: boolean; doanTraLoi: string }[];
  coDo: { loai: string; trichBai: string }[];
  tongDiem: number;
}

const chuanHoa = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

/** `trich` có nguyên văn trong `bai` không: chỉ bỏ qua khác biệt khoảng trắng; đoạn nối bằng `…` thì xét từng đoạn. */
export function coTrongBai(trich: string, bai: string): boolean {
  const b = chuanHoa(bai);
  const doan = chuanHoa(trich)
    .split(/\s*(?:…|\.\.\.)\s*/)
    .filter(Boolean);
  return doan.length > 0 && doan.every((d) => b.includes(d));
}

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

export function doiChieuKiem(bai: string, kiem: KiemJson): string[] {
  const bc = bangChungCuaBai(bai);
  if (typeof bc === 'string') return [bc];
  const loi: string[] = [];
  const daKiem = new Map(kiem.bangChungDaKiem.map((x) => [x.id, x.loai]));
  for (const id of bc.keys()) if (!daKiem.has(id)) loi.push(`bangChungDaKiem thiếu ${id}`);
  for (const id of daKiem.keys()) if (!bc.has(id)) loi.push(`bangChungDaKiem có ${id} nhưng bài không có`);
  for (const [id, loai] of daKiem) if (bc.has(id) && bc.get(id) !== loai) loi.push(`bangChungDaKiem: ${id} ghi loai "${loai}" nhưng bài ghi "${bc.get(id)}"`);
  for (const k of kiem.khangDinh) {
    if (!coTrongBai(k.trichBai, bai)) loi.push(`khangDinh ${k.stt}: trichBai không có nguyên văn trong bài`);
    if (k.bangChung && !bc.has(k.bangChung)) loi.push(`khangDinh ${k.stt}: bangChung "${k.bangChung}" không có trong bài`);
  }
  return loi;
}

export function doiChieuCham(bai: string, cham: ChamJson): string[] {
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

const loiSchema = (ten: string, r: { error: z.ZodError }) =>
  r.error.issues.slice(0, 10).map((i) => `${ten}: sai schema-${ten}.json ở ${i.path.join('.') || '(gốc)'}: ${i.message}`);

function phanQuyetKiem(bai: string, raw: unknown): { dat: boolean; loi: string[]; tomTat: string } {
  if (raw === undefined) return { dat: false, loi: ['chưa có báo cáo kiểm sự thật'], tomTat: '' };
  const r = schema().kiem.safeParse(raw);
  if (!r.success) return { dat: false, loi: loiSchema('kiem', r), tomTat: '' };
  const k = r.data as KiemJson;
  const loi = doiChieuKiem(bai, k);
  const loai = new Map(k.bangChungDaKiem.map((x) => [x.id, x.loai]));
  for (const x of k.khangDinh) {
    if (x.ketQua === 'DAT' && loai.get(x.bangChung) === 'nguon' && !x.trichNguon.trim()) {
      loi.push(`khangDinh ${x.stt}: DAT với bằng chứng nguồn ${x.bangChung} nhưng trichNguon rỗng`);
    }
  }
  const dem: Record<string, number> = {};
  for (const x of k.khangDinh) dem[x.ketQua] = (dem[x.ketQua] ?? 0) + 1;
  const dat = loi.length === 0 && k.khangDinh.every((x) => x.ketQua === 'DAT') && k.phienBan.length === 0;
  return { dat, loi, tomTat: `${k.khangDinh.length} khẳng định ${JSON.stringify(dem)}, ${k.phienBan.length} lỗi phiên bản` };
}

function phanQuyetCham(bai: string, raw: unknown) {
  const rong = { tong: 0, diem: [] as number[], coDo: [] as string[] };
  if (raw === undefined) return { dat: false, loi: ['chưa có phiếu chấm'], tomTat: '', ...rong };
  const r = schema().cham.safeParse(raw);
  if (!r.success) return { dat: false, loi: loiSchema('cham', r), tomTat: '', ...rong };
  const c = r.data as ChamJson;
  const loi = doiChieuCham(bai, c);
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
export function phanQuyet(bai: string, kiem: unknown, cham: unknown): PhanQuyet {
  const k = phanQuyetKiem(bai, kiem);
  const c = phanQuyetCham(bai, cham);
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

/** Đọc file câu `<id>` và `.nhap/kiem-<id>.json`, `.nhap/cham-<id>.json` trên đĩa rồi tính phán quyết. */
export function doiChieu(contentDir: string, id: string): PhanQuyet {
  const file = listQuestionFiles(contentDir).find((f) => f.endsWith(`/${id}.md`));
  if (!file) throw new Error(`Không thấy file câu ${id} trong ${join(contentDir, 'cau-hoi')}`);
  const bai = readFileSync(join(contentDir, file), 'utf8');
  const loiDoc: { kiem: string[]; cham: string[] } = { kiem: [], cham: [] };
  const doc = (vai: 'kiem' | 'cham'): unknown => {
    const ten = `${vai}-${id}.json`;
    const p = join(contentDir, '.nhap', ten);
    if (!existsSync(p)) {
      loiDoc[vai].push(`chưa ghi .nhap/${ten}`);
      return null;
    }
    try {
      return JSON.parse(readFileSync(p, 'utf8')) as unknown;
    } catch (e) {
      loiDoc[vai].push(`${ten} không phải JSON hợp lệ: ${(e as Error).message}`);
      return null;
    }
  };
  const kiem = doc('kiem');
  const cham = doc('cham');
  const pq = phanQuyet(bai, kiem ?? undefined, cham ?? undefined);
  for (const vai of ['kiem', 'cham'] as const) {
    if (loiDoc[vai].length) {
      pq.loi[vai] = loiDoc[vai];
      if (vai === 'kiem') pq.kiemDat = false;
      else pq.chamDat = false;
    }
  }
  return pq;
}
