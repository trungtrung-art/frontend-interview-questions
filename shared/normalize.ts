/** Bỏ dấu tiếng Việt: "Hiệu năng" → "Hieu nang". */
export function boDau(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/** Chuẩn hoá một từ khoá tìm kiếm: bỏ dấu + chữ thường. */
export function chuanHoaTuKhoa(s: string): string {
  return boDau(s).toLowerCase();
}
