// Bản CommonJS của cách 3 (xem esm/index.mjs).
(globalThis.__js21NhatKy ??= []).push('thuong-hieu:cjs');

const THUONG_HIEU = Symbol.for('thu-vien-thuong-hieu.LoiThuVien');
const KHOA_STORE = Symbol.for('thu-vien-thuong-hieu.store');

class LoiThuVien extends Error {
  constructor(message) {
    super(message);
    this.name = 'LoiThuVien';
    this[THUONG_HIEU] = true;
  }
  static [Symbol.hasInstance](x) {
    return x != null && x[THUONG_HIEU] === true;
  }
}

const store = (globalThis[KHOA_STORE] ??= { duLieu: new Map(), banDungFile: 'cjs' });

function lamViecLoi() {
  throw new LoiThuVien('cấu hình sai');
}

module.exports = { LoiThuVien, store, lamViecLoi };
