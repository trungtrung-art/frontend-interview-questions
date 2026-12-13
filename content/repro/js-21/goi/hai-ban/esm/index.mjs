// Bản ESM của thư viện, build song song với cjs/index.cjs (cùng mã nguồn, hai định dạng).
(globalThis.__js21NhatKy ??= []).push('hai-ban:esm');

export class LoiThuVien extends Error {
  constructor(message) {
    super(message);
    this.name = 'LoiThuVien';
  }
}

// Store singleton: mỗi lần module được đánh giá là một store mới.
export const store = { duLieu: new Map(), banDungFile: 'esm' };

export function lamViecLoi() {
  throw new LoiThuVien('cấu hình sai');
}
