// Bản CommonJS của thư viện, build song song với esm/index.mjs (cùng mã nguồn, hai định dạng).
(globalThis.__js21NhatKy ??= []).push('hai-ban:cjs');
// Khoanh vùng "ai nạp bản CommonJS": stack lúc file này được đánh giá chỉ ra chỗ gọi require().
globalThis.__js21StackCjs = new Error('ai nạp cjs/index.cjs').stack;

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
