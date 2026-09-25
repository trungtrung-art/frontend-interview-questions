/**
 * Bắt hai lỗi làm vỡ trang đã dựng: thẻ <script> bị đóng sớm, và lỗi cú pháp JS.
 *
 * Trong một phần tử <script>, chuỗi `<!--` đưa bộ phân tích HTML vào trạng thái
 * "script data escaped", rồi `<script` đưa tiếp vào "script data double escaped".
 * Ở trạng thái đó `</script>` KHÔNG đóng thẻ nữa, nên phần còn lại của file bị
 * đổ ra màn hình dưới dạng văn bản.
 *
 * Nội dung nhúng của trang này có cả ba chuỗi (code ví dụ dạy về defer, async,
 * XSS), nên tất cả phải được thoát trước khi ghi vào file.
 *
 * Phép kiểm cú pháp có mặt ở đây vì đã có lần một dấu xuống dòng lọt vào giữa
 * một chuỗi JS làm cả trang xuất bản không chạy, mà mọi phép kiểm lúc đó đều
 * báo đạt — chúng chỉ đọc file nguồn markdown chứ không đọc thứ được ghi ra.
 * Trang này không nạp script ngoài nên ba khối nhúng chạy được là trang chạy được.
 *
 *   node tools/check-script-safety.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
const DANGEROUS = /<\/script|<script|<!--/gi;

const blocks = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
let bad = 0;
let hong = 0;
const tmp = mkdtempSync(join(tmpdir(), 'check-script-'));

blocks.forEach((m, i) => {
  // cú pháp: ghi ra file rồi để chính Node phán, đừng tự đoán bằng regex
  const f = join(tmp, `khoi-${i + 1}.js`);
  writeFileSync(f, m[1]);
  let loiCuPhap = null;
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) {
    loiCuPhap = String(e.stderr).split('\n').find(l => /SyntaxError|Error:/.test(l))?.trim()
      ?? 'không parse được';
    hong++;
    console.log(`  LỖI  khối script ${i + 1}: ${loiCuPhap}`);
  }

  const hits = [...m[1].matchAll(DANGEROUS)];
  if (!hits.length) {
    if (!loiCuPhap) console.log(`  ok    khối script ${i + 1} (${m[1].length.toLocaleString()} ký tự)`);
    return;
  }
  bad += hits.length;
  console.log(`  LỖI  khối script ${i + 1}: ${hits.length} chuỗi nguy hiểm`);
  for (const h of hits.slice(0, 4)) {
    const around = m[1].slice(Math.max(0, h.index - 40), h.index + 30).replace(/\n/g, '\\n');
    console.log(`          …${around}…`);
  }
});

rmSync(tmp, { recursive: true, force: true });

console.log(`\n${blocks.length} khối script, ${bad} chuỗi nguy hiểm, ${hong} lỗi cú pháp`);
process.exit(bad || hong ? 1 : 0);
