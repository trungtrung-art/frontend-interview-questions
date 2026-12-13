// Cách 1: chỉ có một bản thật bằng CommonJS.
(globalThis.__js21NhatKy ??= []).push('wrapper:cjs');

class LoiThuVien extends Error {
  constructor(message) {
    super(message);
    this.name = 'LoiThuVien';
  }
}

const store = { duLieu: new Map(), banDungFile: 'cjs' };

function lamViecLoi() {
  throw new LoiThuVien('cấu hình sai');
}

module.exports = { LoiThuVien, store, lamViecLoi };
