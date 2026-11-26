export type Lang = 'vi' | 'en';

/** Điểm tự chấm: 1 = Chưa, 2 = Tạm, 3 = Chắc. */
export type Diem = 1 | 2 | 3;

export interface LanOn {
  /** ISO 8601 UTC, ví dụ 2026-11-26T02:00:00.000Z. */
  thoiDiem: string;
  diem: Diem;
}

/** Trạng thái ôn của một câu (kho tien-do) hoặc một thuật ngữ (kho the-tu-vung). */
export interface TheOn {
  soLanOn: number;
  diemGanNhat: Diem;
  khoangNgay: number;
  /** Ngày đến hạn, YYYY-MM-DD theo giờ địa phương. */
  hanOn: string;
  lichSu: LanOn[];
  /** maBam của câu ở lần ôn gần nhất. Thẻ từ vựng không dùng trường này. */
  maBamDaOn?: string;
}

export type GiaoDien = 'he-thong' | 'sang' | 'toi';

export interface CaiDat {
  ngonNgu: Lang;
  giaoDien: GiaoDien;
}

export const CAI_DAT_MAC_DINH: CaiDat = { ngonNgu: 'vi', giaoDien: 'he-thong' };

/** Toàn bộ dữ liệu người dùng: ba kho của spec mục 6.4. */
export interface Snapshot {
  tienDo: Record<string, TheOn>;
  theTuVung: Record<string, TheOn>;
  caiDat: CaiDat;
}
