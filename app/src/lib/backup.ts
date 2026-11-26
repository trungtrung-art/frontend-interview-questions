import { z } from 'zod';
import type { Snapshot, TheOn } from './types';

export const PHIEN_BAN = 1;

const DiemSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);

const TheOnSchema = z.object({
  soLanOn: z.number().int().min(0),
  diemGanNhat: DiemSchema,
  khoangNgay: z.number().int().min(1),
  hanOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  lichSu: z.array(z.object({ thoiDiem: z.iso.datetime(), diem: DiemSchema })),
  maBamDaOn: z.string().optional(),
});

const SaoLuuSchema = z.object({
  phienBan: z.literal(PHIEN_BAN),
  xuatLuc: z.iso.datetime(),
  tienDo: z.record(z.string(), TheOnSchema),
  theTuVung: z.record(z.string(), TheOnSchema),
  caiDat: z.object({ ngonNgu: z.enum(['vi', 'en']), giaoDien: z.enum(['he-thong', 'sang', 'toi']), phimTat: z.boolean().default(true) }).optional(),
});

export type SaoLuu = z.infer<typeof SaoLuuSchema>;
export type LoiSaoLuu = 'json' | 'phien-ban' | 'cau-truc';
export type KetQuaDoc = { ok: true; saoLuu: SaoLuu } | { ok: false; loi: LoiSaoLuu; chiTiet?: string };
export type CheDoNhap = 'gop' | 'ghi-de';

export function taoSaoLuu(s: Snapshot, now: Date): SaoLuu {
  return { phienBan: PHIEN_BAN, xuatLuc: now.toISOString(), tienDo: s.tienDo, theTuVung: s.theTuVung, caiDat: s.caiDat };
}

/** Kiểm tra cấu trúc. Hàm thuần: không chạm vào kho. */
export function docSaoLuu(text: string): KetQuaDoc {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, loi: 'json' };
  }
  if (typeof data === 'object' && data !== null && 'phienBan' in data && data.phienBan !== PHIEN_BAN) {
    return { ok: false, loi: 'phien-ban', chiTiet: `phienBan ${String(data.phienBan)}` };
  }
  const r = SaoLuuSchema.safeParse(data);
  if (!r.success) {
    const paths = r.error.issues.slice(0, 3).map((i) => i.path.join('.') || '(gốc)');
    return { ok: false, loi: 'cau-truc', chiTiet: paths.join(', ') };
  }
  return { ok: true, saoLuu: r.data };
}

function lanOnCuoi(t: TheOn): number {
  const last = t.lichSu.at(-1);
  return last ? Date.parse(last.thoiDiem) : Number.NEGATIVE_INFINITY;
}

function gopKho(hienTai: Record<string, TheOn>, nhap: Record<string, TheOn>): Record<string, TheOn> {
  const out = { ...hienTai };
  for (const [k, v] of Object.entries(nhap)) {
    if (!out[k] || lanOnCuoi(v) > lanOnCuoi(out[k])) out[k] = v;
  }
  return out;
}

export function apDungSaoLuu(hienTai: Snapshot, s: SaoLuu, cheDo: CheDoNhap): Snapshot {
  if (cheDo === 'ghi-de') {
    return { tienDo: s.tienDo, theTuVung: s.theTuVung, caiDat: s.caiDat ?? hienTai.caiDat };
  }
  return {
    tienDo: gopKho(hienTai.tienDo, s.tienDo),
    theTuVung: gopKho(hienTai.theTuVung, s.theTuVung),
    caiDat: hienTai.caiDat,
  };
}

/** Đọc file người dùng chọn thành chuỗi (FileReader: chạy được cả trên trình duyệt cũ và jsdom). */
export function docText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(blob);
  });
}
