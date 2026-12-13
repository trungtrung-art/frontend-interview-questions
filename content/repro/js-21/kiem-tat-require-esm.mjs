// Chạy trong tiến trình con với cờ tắt require(esm) (--no-experimental-require-module, tên mới --no-require-module),
// mô phỏng Node chưa có require(esm). Nạp gói module-sync bằng cả import lẫn require rồi in kết quả dạng JSON.
import { dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const goc = dirname(fileURLToPath(import.meta.url));
const tuongDoi = (p) => relative(goc, p.startsWith('file:') ? fileURLToPath(p) : p).split(sep).join('/');

const noi = await import('./goi/module-sync/noi.mjs');
const app = await noi.quaImport();
const plugin = noi.quaRequire();
let loiBat;
try {
  plugin.lamViecLoi();
} catch (e) {
  loiBat = e;
}
const nhatKy = (globalThis.__js21NhatKy ?? []).filter((x) => x.startsWith('module-sync:'));
console.log(
  JSON.stringify({
    requireModule: process.features.require_module,
    fileImport: tuongDoi(noi.fileQuaImport()),
    fileRequire: tuongDoi(noi.fileQuaRequire()),
    nhatKy,
    cungClass: app.LoiThuVien === plugin.LoiThuVien,
    laInstance: loiBat instanceof app.LoiThuVien,
    cungStore: app.store === plugin.store,
  }),
);
