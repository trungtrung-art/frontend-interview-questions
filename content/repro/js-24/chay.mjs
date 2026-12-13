// Tiến trình con: mô phỏng một tab mới. Import lần lượt các route được truyền vào
// (như người dùng vào route đầu tiên rồi chuyển sang route kế tiếp trong cùng SPA),
// rồi in kết quả dạng JSON. Mỗi lần chạy là một module map mới, giống tải lại trang.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const ketQua = [];
for (const duongDan of process.argv.slice(2)) {
  try {
    const mod = await import(pathToFileURL(resolve(duongDan)).href);
    ketQua.push({ route: duongDan, ok: true, trang: mod.trang });
  } catch (err) {
    // Dòng stack đầu tiên trỏ tới file .mjs: module đang chạy thân lúc lỗi bị ném.
    const dong = String(err?.stack ?? '').split('\n').find((d) => d.includes('.mjs')) ?? '';
    const noiNem = (dong.match(/([\w.-]+\.mjs):\d+/) ?? [])[1] ?? null;
    ketQua.push({ route: duongDan, ok: false, loai: err?.name, message: err?.message, noiNem });
  }
}
console.log(JSON.stringify({ ketQua, thuTuDanhGia: globalThis.thuTuDanhGia ?? [] }));
