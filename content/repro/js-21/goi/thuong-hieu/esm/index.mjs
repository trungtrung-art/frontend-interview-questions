// Cách 3: vẫn phát hành hai bản đầy đủ, nhưng giảm thiệt hại.
// - instanceof dựa vào "thương hiệu" Symbol.for (registry dùng chung toàn runtime) qua Symbol.hasInstance.
// - store đặt trên globalThis dưới khóa Symbol.for, nên hai bản dùng chung một store.
(globalThis.__js21NhatKy ??= []).push('thuong-hieu:esm');

const THUONG_HIEU = Symbol.for('thu-vien-thuong-hieu.LoiThuVien');
const KHOA_STORE = Symbol.for('thu-vien-thuong-hieu.store');

export class LoiThuVien extends Error {
  constructor(message) {
    super(message);
    this.name = 'LoiThuVien';
    this[THUONG_HIEU] = true;
  }
  static [Symbol.hasInstance](x) {
    return x != null && x[THUONG_HIEU] === true;
  }
}

export const store = (globalThis[KHOA_STORE] ??= { duLieu: new Map(), banDungFile: 'esm' });

export function lamViecLoi() {
  throw new LoiThuVien('cấu hình sai');
}
