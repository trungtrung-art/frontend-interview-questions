// Cách 2: bản ESM là bản chính. Node có require(esm) chọn file này cho cả import lẫn require.
(globalThis.__js21NhatKy ??= []).push('module-sync:esm');

export class LoiThuVien extends Error {
  constructor(message) {
    super(message);
    this.name = 'LoiThuVien';
  }
}

export const store = { duLieu: new Map(), banDungFile: 'esm' };

export function lamViecLoi() {
  throw new LoiThuVien('cấu hình sai');
}
