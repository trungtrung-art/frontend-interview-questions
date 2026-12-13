// Bản dự phòng cho Node không hiểu điều kiện "module-sync": khi đó cả import lẫn require
// đều rơi vào "default", nên vẫn chỉ một bản được nạp.
(globalThis.__js21NhatKy ??= []).push('module-sync:cjs');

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
