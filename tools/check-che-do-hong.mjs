#!/usr/bin/env node
/**
 * Kiểm cấu trúc và chất lượng tối thiểu của các câu trong che-do-hong/.
 *   node tools/check-che-do-hong.mjs
 * Đặt CDH_DIR để kiểm một thư mục khác (dùng khi test chính script này).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.env.CDH_DIR ?? join(ROOT, 'che-do-hong');

const SECTIONS = [
  'Tình huống', 'Câu hỏi', 'Thực sự đang xảy ra gì', 'Cách chứng minh',
  'Cách sửa', 'Vì sao cách sửa hiển nhiên lại sai', 'Đánh đổi',
  'Câu đào sâu', 'Nối với',
];
const MIN_CHARS = 2500;

/**
 * Tách một file thành danh sách câu, bỏ qua heading nằm trong khối code.
 * Mỗi câu còn có `sections`: Map tên mục → mảng dòng thuộc mục đó (fence-aware,
 * cùng cách xác định ranh giới với `heads`), để hai phép kiểm bên dưới đọc từ
 * đó thay vì tự cắt lại bằng regex trên văn bản đã gộp phẳng.
 */
const parseFile = (text) => {
  const lines = text.split('\n');
  const out = [];
  let cur = null;
  let curSection = null;
  let fence = false;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) {
      fence = !fence;
      cur?.body.push(line);
      curSection?.push(line);
      continue;
    }
    if (!fence) {
      const q = /^##\s+(CDH-\d{2}-\d{2}):\s*(.+)$/.exec(line);
      if (q) {
        cur = { id: q[1], title: q[2].trim(), body: [], heads: [], sections: new Map() };
        out.push(cur);
        curSection = null;
        continue;
      }
      const h = /^###\s+(.+)$/.exec(line);
      if (h && cur) {
        const name = h[1].trim();
        cur.heads.push(name);
        curSection = [];
        cur.sections.set(name, curSection);
        // Không `continue`: dòng heading này vẫn rơi xuống push vào `body` như
        // hành vi gốc (giữ nguyên cách tính MIN_CHARS), chỉ khác là `curSection`
        // đã trỏ sang mục mới nên không còn bị tính lẫn vào mục trước đó.
      }
    }
    cur?.body.push(line);
    curSection?.push(line);
  }
  return out;
};

const errors = [];
const all = new Map();

const files = readdirSync(DIR).filter(f => /^\d{2}-.+\.md$/.test(f)).sort();
if (!files.length) errors.push(`${DIR}: không có file nào dạng NN-ten.md`);

for (const file of files) {
  const fileNum = basename(file).slice(0, 2);
  for (const q of parseFile(readFileSync(join(DIR, file), 'utf8'))) {
    const where = `${file} ${q.id}`;
    if (all.has(q.id)) errors.push(`${where}: định danh trùng với ${all.get(q.id).file}`);
    else all.set(q.id, { ...q, file });

    if (q.id.slice(4, 6) !== fileNum) errors.push(`${where}: số file trong định danh không khớp tên file`);

    // đủ 9 mục, đúng thứ tự
    const missing = SECTIONS.filter(s => !q.heads.includes(s));
    if (missing.length) errors.push(`${where}: thiếu mục — ${missing.join(', ')}`);
    else {
      const order = SECTIONS.map(s => q.heads.indexOf(s));
      if (order.some((v, i) => i > 0 && v < order[i - 1])) errors.push(`${where}: 9 mục không đúng thứ tự`);
    }

    const chars = q.body.join('\n').length;
    if (chars < MIN_CHARS) errors.push(`${where}: chỉ ${chars.toLocaleString()} ký tự, tối thiểu ${MIN_CHARS.toLocaleString()}`);

    // mục "Câu đào sâu" phải có ít nhất 2 gạch đầu dòng
    const deepLines = q.sections.get('Câu đào sâu');
    const bullets = deepLines ? (deepLines.join('\n').match(/^\s*[-*]\s+\S/gm) ?? []).length : 0;
    if (bullets < 2) errors.push(`${where}: mục "Câu đào sâu" chỉ có ${bullets} ý, cần ít nhất 2`);
  }
}

// link trong mục "Nối với" phải trỏ tới định danh có thật
for (const [id, q] of all) {
  const noiVoiLines = q.sections.get('Nối với');
  if (!noiVoiLines) continue;
  for (const m of noiVoiLines.join('\n').matchAll(/CDH-\d{2}-\d{2}/g)) {
    if (!all.has(m[0])) errors.push(`${q.file} ${id}: "Nối với" trỏ tới ${m[0]} không tồn tại`);
  }
}

console.log(`${files.length} file · ${all.size} câu`);
if (errors.length) {
  console.log(`\n${errors.length} lỗi:`);
  for (const e of errors) console.log(`  ${e}`);
  process.exit(1);
}
console.log('Tất cả đạt yêu cầu.');
