import { congNgay, ngayDiaPhuong } from './dates';
import type { Diem, TheOn } from './types';

const KHOANG_CHAC_TOI_THIEU = 7;
const KHOANG_TOI_DA = 60;

function khoangMoi(cu: TheOn | undefined, diem: Diem): number {
  if (diem === 1) return 1;
  if (diem === 2) return 3;
  return Math.min(KHOANG_TOI_DA, Math.max(KHOANG_CHAC_TOI_THIEU, (cu?.khoangNgay ?? 0) * 2));
}

/**
 * Spec 6.3. Hàm thuần: không đọc đồng hồ, không ghi kho.
 * Chưa → 1 ngày; Tạm → 3 ngày; Chắc → khoảng trước × 2, trong [7, 60].
 */
export function lenLich(trangThaiCu: TheOn | undefined, diem: Diem, homNay: Date): TheOn {
  const khoangNgay = khoangMoi(trangThaiCu, diem);
  return {
    ...trangThaiCu,
    soLanOn: (trangThaiCu?.soLanOn ?? 0) + 1,
    diemGanNhat: diem,
    khoangNgay,
    hanOn: congNgay(ngayDiaPhuong(homNay), khoangNgay),
    lichSu: [...(trangThaiCu?.lichSu ?? []), { thoiDiem: homNay.toISOString(), diem }],
  };
}
