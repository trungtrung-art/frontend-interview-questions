/** Ngày lịch theo giờ địa phương, dạng YYYY-MM-DD. */
export function ngayDiaPhuong(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Cộng n ngày lịch. Dùng giữa trưa để tránh lệch khi đổi giờ mùa hè. */
export function congNgay(ngay: string, n: number): string {
  const [y, m, d] = ngay.split('-').map(Number);
  return ngayDiaPhuong(new Date(y, m - 1, d + n, 12));
}
