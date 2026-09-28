#!/usr/bin/env node
/**
 * Kiểm cấu trúc và chất lượng tối thiểu của các câu trong che-do-hong/.
 *   node tools/check-che-do-hong.mjs
 * Đặt CDH_DIR để kiểm một thư mục khác (dùng khi test chính script này).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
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
 * Trần mềm, đúng khoảng spec nêu. CẢNH BÁO chứ không phải lỗi, và đây là chủ ý.
 *
 * Ở mảng 2, một brief đặt trần cứng 8.500 rồi ép bốn câu vừa nó; lượt cắt chữ ấy
 * lấy mất nội dung thật ở mười một chỗ và tốn hai vòng sửa để trả lại. Spec nói
 * khoảng ký tự là ngưỡng chặn độn chữ chứ không phải giới hạn cứng, nên một phép
 * kiểm làm hỏng build ở đây sẽ dựng lại đúng cái bẫy vừa gỡ.
 *
 * Việc của dòng cảnh báo là nêu câu vượt khoảng ra để người đọc tự phán: hỏi nó
 * có chỗ nào độn chữ không, đừng hỏi cắt sao cho vừa số.
 *
 * Nới từ 9.500 lên 10.500 sau đợt 4. Lý do không phải "câu cứ dài dần thì cứ nới":
 * một lượt review đo mật độ nội dung (ký tự chia cho số bước chứng minh + số bẫy +
 * số câu đào sâu) qua cả bốn mảng và thấy mảng 4 dài nhất theo ký tự nhưng TIẾT
 * KIỆM NHẤT theo mật độ, còn mục "Tình huống" của nó ngắn đi 10% trong khi mang
 * thêm 40% con số. Phần dài ra là bảng số đo, không phải văn xuôi.
 *
 * Mật độ ấy đã được cân nhắc để thay hẳn phép đếm ký tự ở đây, và bị loại: nó phụ
 * thuộc vào việc dò đúng quy ước trình bày của từng mảng, nên một mảng đánh số
 * bước theo kiểu khác sẽ bị kêu vì định dạng chứ không vì độn chữ. Đếm ký tự thì
 * thô nhưng bền. Mật độ in ra ở `--stats` làm thông tin cho người phán, không làm
 * cổng chặn.
 */
const MAX_CHARS = 10500;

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
const warnings = [];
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
    else if (chars > MAX_CHARS) warnings.push(`${where}: ${chars.toLocaleString()} ký tự, vượt khoảng `
      + `${MAX_CHARS.toLocaleString()} — đọc lại xem có chỗ nào độn chữ không (không chặn build)`);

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

/**
 * Liên kết "Câu N" sang giáo án.
 *
 * Kiểm được bằng máy chỉ có chuyện số ấy có tồn tại không. Chuyện nó có đúng chủ
 * đề không thì không — và đó mới là lỗi đã xảy ra thật: CDH-03-07 nói về
 * `sendBeacon` mà trỏ sang Câu 41 (useRef vs useState) và Câu 42 (useTransition).
 * Cả hai số đều tồn tại nên mọi phép kiểm sự tồn tại đều cho qua.
 *
 * Nên ngoài phép kiểm tồn tại, `--links` in kèm tiêu đề THẬT của câu được trỏ
 * tới. Người review liếc một lượt là thấy ngay chỗ lệch chủ đề, không phải mở
 * file giáo án tra từng số.
 */
const GIAO_AN = join(ROOT, 'ly-thuyet');
const tieuDeGiaoAn = new Map();
if (existsSync(GIAO_AN)) {
  for (const f of readdirSync(GIAO_AN).filter(f => /\.md$/i.test(f))) {
    const txt = readFileSync(join(GIAO_AN, f), 'utf8');
    for (const m of txt.matchAll(/^#{2,3}\s+Câu\s+(\d+)\s*:\s*(.+)$/gm))
      if (!tieuDeGiaoAn.has(m[1])) tieuDeGiaoAn.set(m[1], m[2].trim());
  }
}

const lienKetCau = [];
for (const [id, q] of all) {
  const noiVoiLines = q.sections.get('Nối với');
  if (!noiVoiLines) continue;
  for (const m of noiVoiLines.join('\n').matchAll(/Câu\s+(\d+)/g)) {
    if (tieuDeGiaoAn.size && !tieuDeGiaoAn.has(m[1]))
      errors.push(`${q.file} ${id}: "Nối với" trỏ tới Câu ${m[1]} không có trong giáo án`);
    else if (!lienKetCau.some(l => l.id === id && l.so === m[1]))   // một câu nhắc tên hai lần vẫn là một liên kết
      lienKetCau.push({ id, so: m[1], tieuDe: tieuDeGiaoAn.get(m[1]) ?? '(không đọc được giáo án)' });
  }
}

/**
 * Gấp dòng hỏng: một dòng văn xuôi ngắn bất thường mà dòng ngay sau vẫn là phần
 * tiếp của cùng đoạn. Dấu hiệu của việc chèn chữ vào giữa đoạn rồi quên gấp lại
 * cả đoạn — đã xảy ra ba lần trong một vòng sửa của mảng 2, và phép kiểm "dòng
 * quá 100 ký tự" mù hoàn toàn với nó vì các dòng này *ngắn*.
 *
 * Chỉ báo khi ghép được từ đầu tiên của dòng sau mà vẫn không quá 100 ký tự —
 * tức là chỗ ngắt đó không do giới hạn độ rộng nào cả.
 */
const NGAT = /^(\s*$|#{1,6}\s|\s*([-*+]|\d+[.)])\s|\s*>|\s*\||\s*<|\s*(```|~~~))/;
const GACH_DUOI = /^\s*(=+|-+)\s*$/;          // gạch dưới của tiêu đề kiểu setext
const IN_DAM_TRON = /^\s*\*\*[^*]+\*\*[:：]?\s*$/;  // dòng chỉ có một nhãn in đậm
for (const file of files) {
  const lines = readFileSync(join(DIR, file), 'utf8').split('\n');
  let fence = false;
  for (let i = 0; i < lines.length - 1; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) { fence = !fence; continue; }
    if (fence) continue;
    const cur = lines[i], next = lines[i + 1];
    if (NGAT.test(cur) || NGAT.test(next)) continue;
    if (GACH_DUOI.test(cur) || GACH_DUOI.test(next)) continue;   // gạch ngang / tiêu đề setext
    if (IN_DAM_TRON.test(cur)) continue;      // nhãn đứng riêng, xuống dòng là cố ý
    if (/ {2}$/.test(cur)) continue;                 // xuống dòng cứng của markdown
    // Ngưỡng 45 tách được hai loại: ba chỗ hỏng thật của mảng 2 dài 13, 16 và 23
    // ký tự — phần đuôi câu bị bỏ rơi khi chèn chữ vào giữa đoạn. Còn gấp dòng có
    // chủ ý thì dài hơn hẳn và phải giữ nguyên: 01-react-render:1057 (53) tách lời
    // gọi `setContent(...)` ra dòng riêng, 02-bo-nho:339 (69) xếp addEventListener
    // thẳng hàng với removeEventListener, 02-bo-nho:462 (61) đưa "**không**" lên
    // đầu dòng. Ngưỡng ở giữa hai cụm, cách mỗi bên hơn 20 ký tự.
    if (cur.length >= 45) continue;
    const tuDau = next.trim().split(/\s+/)[0] ?? '';
    if (cur.length + 1 + tuDau.length <= 100)
      errors.push(`${file}:${i + 1}: gấp dòng hỏng — dòng chỉ ${cur.length} ký tự `
        + `nhưng ghép thêm "${tuDau}" vẫn chưa tới 100; gấp lại cả đoạn`);
  }
}

console.log(`${files.length} file · ${all.size} câu`);
if (warnings.length) {
  console.log(`\n${warnings.length} cảnh báo:`);
  for (const w of warnings) console.log(`  ${w}`);
}
if (errors.length) {
  console.log(`\n${errors.length} lỗi:`);
  for (const e of errors) console.log(`  ${e}`);
  process.exit(1);
}
console.log('Tất cả đạt yêu cầu.');

// --stats: báo cáo số ký tự mỗi câu, đo đúng như phép kiểm MIN_CHARS ở trên
// (q.body, không tính dòng heading "## CDH-NN-NN:"), cộng min/max toàn bộ.
// Không đổi hành vi khi thiếu cờ này.
if (process.argv.includes('--links')) {
  console.log(`\n${lienKetCau.length} liên kết sang giáo án — đọc tiêu đề xem có đúng chủ đề không:`);
  for (const { id, so, tieuDe } of lienKetCau)
    console.log(`  ${id} → Câu ${so}: ${tieuDe.length > 72 ? tieuDe.slice(0, 72) + '…' : tieuDe}`);
}

if (process.argv.includes('--stats')) {
  /**
   * Tách độ dài theo loại: văn xuôi · mã trong fence · dòng bảng.
   *
   * Thay cho phép đo "mật độ" từng có ở đây (ký tự chia số đơn vị nội dung). Phép
   * đo ấy đã bị gỡ vì nó nói dối hai đường: mẫu dò cái bẫy trả 0 cho 7/9 câu mảng 4
   * và 11/11 câu mảng 3 (các mảng viết bẫy thành `**Chữ đậm.**` chứ không đánh số),
   * còn những dòng bị gấp xuống đầu dòng bắt đầu bằng số — `6.` cắt từ "6.241" —
   * thì bị đếm thành một đơn vị. Hai lỗi ấy dựng ra hai cụm giả và suýt dẫn tới
   * kết luận sai rằng một nửa mảng 4 bị độn chữ.
   *
   * Phép tách này chỉ dựa vào fence và ký tự `|` đầu dòng, hai thứ dò chắc chắn.
   * Nó không phán câu nào độn chữ — nó chỉ ra phần dài nằm ở đâu, để người đọc tự
   * phán. Một câu dài vì bảng số đo khác hẳn một câu dài vì văn xuôi.
   */
  const tach = q => {
    let van = 0, ma = 0, bang = 0, fence = false;
    for (const l of q.body) {
      if (/^\s*(```|~~~)/.test(l)) { fence = !fence; ma += l.length + 1; continue; }
      if (fence) ma += l.length + 1;
      else if (/^\s*\|/.test(l)) bang += l.length + 1;
      else van += l.length + 1;
    }
    return { van, ma, bang };
  };

  console.log('\nSố ký tự mỗi câu — tổng · văn xuôi · mã · bảng:');
  let min = Infinity, max = -Infinity;
  for (const [id, q] of all) {
    const chars = q.body.join('\n').length;
    const t = tach(q);
    console.log(`  ${id}: ${String(chars.toLocaleString()).padStart(6)}`
      + `  ${String(t.van.toLocaleString()).padStart(6)}`
      + `  ${String(t.ma.toLocaleString()).padStart(5)}`
      + `  ${String(t.bang.toLocaleString()).padStart(5)}`);
    min = Math.min(min, chars);
    max = Math.max(max, chars);
  }
  console.log(`\nMin–max: ${min.toLocaleString()}–${max.toLocaleString()}`);
}
