import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { listQuestionFiles } from '../content/build';
import { parseQuestion } from '../content/parse-question';

/**
 * Đối chiếu báo cáo kiểm sự thật và phiếu chấm với chính file câu (spec D2 mục 6–7).
 * Kịch bản Workflow không đọc được file, nên nó giao cho một agent chạy `npm run d2 -- doi-chieu <id>`
 * và dùng kết quả để quyết báo cáo có hợp lệ không.
 */

interface KiemJson {
  bangChungDaKiem: { id: string; loai: string }[];
  khangDinh: { stt: number; trichBai: string; bangChung: string }[];
}
interface ChamJson {
  tieuChi: { so: number; canCu: string[]; diemYeu: { trich: string }[] }[];
  hoiDon: { traLoiDuoc: boolean; doanTraLoi: string }[];
  coDo: { trichBai: string }[];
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

/** Đọc file câu `<id>` và `.nhap/kiem-<id>.json`, `.nhap/cham-<id>.json`; file nào chưa có thì phần đó là null. */
export function doiChieu(contentDir: string, id: string): { kiem: string[] | null; cham: string[] | null } {
  const file = listQuestionFiles(contentDir).find((f) => f.endsWith(`/${id}.md`));
  if (!file) throw new Error(`Không thấy file câu ${id} trong ${join(contentDir, 'cau-hoi')}`);
  const bai = readFileSync(join(contentDir, file), 'utf8');
  const doc = <T>(ten: string, fn: (bai: string, x: T) => string[]): string[] | null => {
    const p = join(contentDir, '.nhap', ten);
    if (!existsSync(p)) return null;
    let data: T;
    try {
      data = JSON.parse(readFileSync(p, 'utf8')) as T;
    } catch (e) {
      return [`${ten} không phải JSON hợp lệ: ${(e as Error).message}`];
    }
    try {
      return fn(bai, data);
    } catch (e) {
      return [`${ten} sai cấu trúc: ${(e as Error).message}`];
    }
  };
  return { kiem: doc<KiemJson>(`kiem-${id}.json`, doiChieuKiem), cham: doc<ChamJson>(`cham-${id}.json`, doiChieuCham) };
}
