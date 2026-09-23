#!/usr/bin/env node
/**
 * Sinh trang ôn luyện docs/index.html từ các file markdown trong repo.
 *
 *   node build.mjs
 *
 * Nguồn dữ liệu (sửa ở đây, không sửa trực tiếp docs/index.html):
 *   - ly-thuyet/01-giao-an-4-ngay-phong-van-frontend.md   133 câu có đáp án
 *   - PLAYBOOK.md                                         lộ trình và khung trả lời
 *   - 09-algorithms.md                                    bảng tra cứu thuật toán
 *   - 01..08-*.md                                         câu trắc nghiệm
 *
 * Kết quả là một file HTML tự chứa: mở bằng cách bấm đúp, không cần server,
 * không cần mạng. Thư viện marked và highlight.js nhúng sẵn từ tools/vendor/.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const read = (...p) => readFileSync(join(ROOT, ...p), 'utf8');

/* --- các file trắc nghiệm và tên chủ đề hiển thị --- */
const QUIZ_FILES = [
  ['01-javascript-questions.md',          'JavaScript',    '01'],
  ['02-reactjs-questions.md',             'ReactJS',       '02'],
  ['03-performance-optimization.md',      'Performance',   '03'],
  ['04-problem-solving-system-design.md', 'System Design', '04'],
  ['06-typescript-questions.md',          'TypeScript',    '06'],
  ['07-html-css-advanced.md',             'HTML/CSS',      '07'],
  ['08-testing-best-practices.md',        'Testing',       '08'],
];
// 05-behavioral-experience.md không có mặt ở đây: đó là câu hỏi mở,
// không có lựa chọn A-D nên không dựng thành trắc nghiệm được.

/** Liệt kê heading, bỏ qua mọi thứ nằm trong khối code. */
const headings = lines => {
  const out = [];
  let fence = false;
  lines.forEach((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) { fence = !fence; return; }
    if (fence) return;
    const m = /^(#{1,3})\s+(.*)$/.exec(l);
    if (m) out.push({ i, lv: m[1].length, t: m[2].trim() });
  });
  return out;
};

/**
 * Bố cục file trắc nghiệm: toàn bộ câu hỏi ở đầu, gom theo "# PHẦN n: ...",
 * rồi tới "# ĐÁP ÁN CHI TIẾT" chứa mọi đáp án dạng "### Câu n: Đáp án X".
 */
const parseQuiz = (md, topic, key) => {
  const lines = md.split('\n');
  const H = headings(lines);
  const sp = H.find(h => h.lv === 1 && /ĐÁP\s*ÁN/i.test(h.t));
  const splitAt = sp ? sp.i : lines.length;
  const endOf = h => {
    const nx = H.find(x => x.i > h.i && x.lv <= h.lv);
    return nx ? nx.i : lines.length;
  };

  const answers = new Map();
  H.filter(h => h.lv === 3 && h.i > splitAt).forEach(h => {
    const m = /^Câu\s+(\d+)\s*:\s*Đáp\s*[Áá]n\s*\**\s*([A-D])\b/i.exec(h.t);
    if (!m) return;
    const stop = H.find(x => x.i > h.i && x.lv <= 3);
    answers.set(+m[1], {
      k: m[2].toUpperCase(),
      expl: lines.slice(h.i + 1, stop ? stop.i : lines.length).join('\n').trim(),
    });
  });

  const groups = H.filter(h => h.lv === 1 && /^PHẦN/i.test(h.t));

  return H
    .filter(h => h.lv === 2 && h.i < splitAt && /^Câu\s+\d+\s*:/.test(h.t))
    .map(h => {
      const n = +/^Câu\s+(\d+)/.exec(h.t)[1];
      const body = lines.slice(h.i + 1, endOf(h));

      // dòng mở mỗi lựa chọn, bỏ qua vùng code
      const marks = [];
      let fence = false;
      body.forEach((l, i) => {
        if (/^\s*(```|~~~)/.test(l)) { fence = !fence; return; }
        if (fence) return;
        const o = /^\s*-\s*([A-D])\)\s*(.*)$/.exec(l);
        if (o) marks.push({ i, k: o[1], head: o[2].trim() });
      });

      // một lựa chọn có thể trải nhiều dòng (kèm code block)
      const opts = marks.map((m, j) => {
        const to = j + 1 < marks.length ? marks[j + 1].i : body.length;
        const rest = body.slice(m.i + 1, to).join('\n').replace(/\n*-{3,}\s*$/, '').trim();
        return { k: m.k, t: `${m.head}${rest ? `\n${rest}` : ''}`.trim() };
      });

      const g = groups.filter(x => x.i < h.i).pop();
      const a = answers.get(n);
      return {
        id: `${key}-${n}`,
        topic,
        group: g ? g.t.replace(/^PHẦN\s*\d+:\s*/i, '') : '',
        title: h.t.replace(/^Câu\s+\d+\s*:\s*/, '').trim(),
        prompt: body.slice(0, marks.length ? marks[0].i : body.length).join('\n').trim(),
        opts,
        ans: a ? a.k : null,
        expl: a ? a.expl : '',
      };
    });
};

/* --- gom dữ liệu trắc nghiệm --- */
const quiz = [];
const skipped = [];
for (const [file, topic, key] of QUIZ_FILES) {
  for (const q of parseQuiz(read(file), topic, key)) {
    const usable = q.ans && q.opts.length === 4 && q.prompt && q.expl
      && q.opts.every(o => o.t) && q.opts.some(o => o.k === q.ans);
    if (usable) quiz.push(q);
    else skipped.push({ file, id: q.id, why: q.ans ? 'lựa chọn không đủ' : 'thiếu đáp án' });
  }
}

/* --- câu hỏi chế độ hỏng --- */
const CDH_SECTIONS = [
  'Tình huống', 'Câu hỏi', 'Thực sự đang xảy ra gì', 'Cách chứng minh',
  'Cách sửa', 'Vì sao cách sửa hiển nhiên lại sai', 'Đánh đổi',
  'Câu đào sâu', 'Nối với',
];

const parseCdhFile = (text, file) => {
  const out = [];
  let fileTitle = '';
  let cur = null;
  let head = null;
  let fence = false;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; if (cur && head) cur.sections[head].push(line); continue; }
    if (!fence) {
      const t = /^#\s+(.+)$/.exec(line);
      if (t && !cur) { fileTitle = t[1].trim(); continue; }
      const q = /^##\s+(CDH-\d{2}-\d{2}):\s*(.+)$/.exec(line);
      if (q) {
        cur = { id: q[1], title: q[2].trim(), file, fileTitle, sections: {} };
        for (const s of CDH_SECTIONS) cur.sections[s] = [];
        head = null;
        out.push(cur);
        continue;
      }
      const h = /^###\s+(.+)$/.exec(line);
      if (h && cur) { head = CDH_SECTIONS.includes(h[1].trim()) ? h[1].trim() : null; continue; }
    }
    if (cur && head) cur.sections[head].push(line);
  }
  return out.map(q => ({
    ...q,
    sections: Object.fromEntries(Object.entries(q.sections).map(([k, v]) => [k, v.join('\n').trim()])),
  }));
};

const cdhDir = join(ROOT, 'che-do-hong');
const cdh = existsSync(cdhDir)
  ? readdirSync(cdhDir)
      .filter(f => /^\d{2}-.+\.md$/.test(f))
      .sort()
      .flatMap(f => parseCdhFile(read('che-do-hong', f), f))
  : [];

/* --- nhúng vào template --- */

/*
 * Bên trong một phần tử <script>, bộ phân tích HTML coi `<!--` là tín hiệu vào
 * trạng thái "script data escaped", rồi `<script` đưa tiếp vào "script data
 * double escaped" — ở đó `</script>` KHÔNG còn đóng thẻ. Nội dung nhúng của
 * trang này có đủ cả ba chuỗi (code ví dụ dạy về defer, async và XSS), nên
 * phải làm chúng vô hại trước khi ghi ra file, nếu không trình duyệt sẽ đổ
 * phần còn lại của trang ra màn hình dưới dạng văn bản.
 * tools/check-script-safety.mjs canh chuyện này.
 */

// Dữ liệu JSON: '<' chỉ có thể nằm trong chuỗi (ký tự cấu trúc của JSON là
// {}[],: và số), nên thay sạch bằng \u003C là an toàn và giữ nguyên giá trị.
const jsonSafe = s => s.replace(/</g, '\\u003C');
const jsString = s => jsonSafe(JSON.stringify(s));

// Mã thư viện là JavaScript thật, còn phép so sánh a < b nên không thay sạch
// được. Chỉ vô hiệu hoá đúng ba chuỗi trên; \x3C là '<' trong cả chuỗi lẫn regex.
const jsCode = s => s.replace(/<(?=script|\/script|!--)/gi, '\\x3C');

let html = read('tools', 'app.template.html');

// Template mang sẵn một banner cảnh báo cho người lỡ mở thẳng nó bằng
// trình duyệt. Trang thật thì không cần, nên cắt bỏ ở đây.
const BANNER = /\n?<!-- CHI-CO-TRONG-TEMPLATE:BAT-DAU[\s\S]*?CHI-CO-TRONG-TEMPLATE:KET-THUC -->\n?/;
if (!BANNER.test(html)) throw new Error('Template thiếu banner cảnh báo — xem tools/app.template.html');
html = html.replace(BANNER, '\n');
const slots = {
  __LIB_MARKED__: jsCode(read('tools', 'vendor', 'marked.umd.min.js')),
  __LIB_HLJS__: jsCode(read('tools', 'vendor', 'highlight.min.js')),
  __MD_GIAOAN__: jsString(read('ly-thuyet', '01-giao-an-4-ngay-phong-van-frontend.md')),
  __MD_PLAYBOOK__: jsString(read('PLAYBOOK.md')),
  __MD_ALGO__: jsString(read('09-algorithms.md')),
  __QUIZ_DATA__: jsonSafe(JSON.stringify(quiz)),
  __CDH_DATA__: jsonSafe(JSON.stringify(cdh)),
};
for (const [slot, value] of Object.entries(slots)) {
  if (!html.includes(slot)) throw new Error(`Template thiếu chỗ cắm ${slot}`);
  html = html.replace(slot, () => value);
}
// chỉ soi đúng tên chỗ cắm của mình: mã thư viện đã minify có thể
// chứa định danh dạng __FOO__ hoàn toàn hợp lệ
const left = Object.keys(slots).filter(s => html.includes(s));
if (left.length) throw new Error(`Còn chỗ cắm chưa thay: ${left.join(', ')}`);

// Chặn ngay tại đây: một chuỗi lọt lưới là trình duyệt đóng thẻ <script> sai
// chỗ và đổ nửa file ra màn hình thành chữ. Thà build hỏng còn hơn xuất file hỏng.
for (const [i, block] of [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].entries()) {
  const hit = /<\/script|<script|<!--/i.exec(block[1]);
  if (hit) {
    const around = block[1].slice(Math.max(0, hit.index - 50), hit.index + 40).replace(/\n/g, '\\n');
    throw new Error(`Khối script ${i + 1} còn chuỗi đóng thẻ sớm tại vị trí ${hit.index}: …${around}…`);
  }
}

mkdirSync(join(ROOT, 'docs'), { recursive: true });
writeFileSync(join(ROOT, 'docs', 'index.html'), html);

/* --- báo cáo --- */
const giaoAnCount = (read('ly-thuyet', '01-giao-an-4-ngay-phong-van-frontend.md')
  .match(/^## Câu (?!X:)/gm) || []).length;
const byTopic = quiz.reduce((m, q) => ((m[q.topic] = (m[q.topic] || 0) + 1), m), {});

console.log(`docs/index.html  ${(html.length / 1024 / 1024).toFixed(2)} MB`);
console.log(`  giáo án        ${giaoAnCount} câu`);
console.log(`  trắc nghiệm    ${quiz.length} câu  (${Object.entries(byTopic).map(([t, n]) => `${t} ${n}`).join(', ')})`);
console.log(`  chế độ hỏng    ${cdh.length} câu`);
if (skipped.length) {
  const byFile = skipped.reduce((m, { file, id }) => ({ ...m, [file]: [...(m[file] ?? []), id] }), {});
  console.log(`  bỏ qua         ${skipped.length} câu:`);
  for (const [f, ids] of Object.entries(byFile)) console.log(`    ${f}  ${ids.join(', ')}`);
}
