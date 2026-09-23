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
 *
 * `file` và `errors` chỉ dùng để: (a) báo lỗi khối code chưa đóng khi kết
 * thúc file — nếu không, mọi thứ sau dấu ``` mở cuối cùng lặng lẽ biến mất
 * khỏi cả script này lẫn build.mjs; (b) báo lỗi khi gặp một heading "###"
 * không thuộc 9 mục hợp lệ — nếu không, build.mjs âm thầm bỏ mọi dòng sau đó
 * cho tới heading hợp lệ tiếp theo.
 */
const parseFile = (text, file, errors) => {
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
        if (!SECTIONS.includes(name)) {
          errors.push(`${file} ${cur.id}: mục "###" lạ — "${name}" không thuộc 9 mục hợp lệ`);
          curSection = null;
        } else {
          cur.heads.push(name);
          curSection = [];
          cur.sections.set(name, curSection);
        }
        // Không `continue`: dòng heading này vẫn rơi xuống push vào `body` như
        // hành vi gốc (giữ nguyên cách tính MIN_CHARS), chỉ khác là `curSection`
        // đã trỏ sang mục mới nên không còn bị tính lẫn vào mục trước đó.
      }
    }
    cur?.body.push(line);
    curSection?.push(line);
  }
  if (fence) errors.push(`${file}: khối code (\`\`\`/~~~) chưa đóng — mọi nội dung sau đó bị bỏ qua`);
  return out;
};

const errors = [];
const all = new Map();

const mdFiles = readdirSync(DIR).filter(f => /\.md$/i.test(f));
const files = mdFiles.filter(f => /^\d{2}-.+\.md$/.test(f)).sort();
if (!files.length) errors.push(`${DIR}: không có file nào dạng NN-ten.md`);

const rejected = mdFiles.filter(f => f !== 'README.md' && !/^\d{2}-.+\.md$/.test(f));
for (const f of rejected) errors.push(`${f}: tên file không khớp mẫu NN-ten.md nên bị bỏ qua hoàn toàn — đổi tên file`);

for (const file of files) {
  const fileNum = basename(file).slice(0, 2);
  for (const q of parseFile(readFileSync(join(DIR, file), 'utf8'), file, errors)) {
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

// --stats: báo cáo số ký tự mỗi câu, đo đúng như phép kiểm MIN_CHARS ở trên
// (q.body, không tính dòng heading "## CDH-NN-NN:"), cộng min/max toàn bộ.
// Không đổi hành vi khi thiếu cờ này.
if (process.argv.includes('--stats')) {
  console.log('\nSố ký tự mỗi câu:');
  let min = Infinity, max = -Infinity;
  for (const [id, q] of all) {
    const chars = q.body.join('\n').length;
    console.log(`  ${id}: ${chars.toLocaleString()}`);
    min = Math.min(min, chars);
    max = Math.max(max, chars);
  }
  console.log(`\nMin–max: ${min.toLocaleString()}–${max.toLocaleString()}`);
}
