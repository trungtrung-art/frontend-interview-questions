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
 * Dùng `vm.Script` chứ KHÔNG dùng `node --check`: `node --check` phân tích theo
 * kiểu CommonJS nên cho `return` ở cấp cao nhất đi qua, trong khi trình duyệt ném
 * SyntaxError ngay. `vm.Script` phân tích đúng như một <script> cổ điển.
 *
 *   node tools/check-script-safety.mjs
 */
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
const DANGEROUS = /<\/script|<script|<!--/gi;

// Chỉ khối JS mới đem đi phân tích. Trình duyệt bỏ qua nội dung của khối mang
// type lạ (application/json, text/template…) nên bắt lỗi cú pháp ở đó là báo oan.
const LA_JS = type => !type
  || /^(text\/javascript|application\/javascript|module|text\/ecmascript|application\/ecmascript)$/i
    .test(type.trim());

const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].map(m => ({
  attrs: m[1],
  src: m[2],
  type: /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(m[1])?.[1] ?? '',
}));

let bad = 0;
let hong = 0;

blocks.forEach(({ src, type }, i) => {
  const ten = `khối script ${i + 1}`;
  const co = `${src.length.toLocaleString()} ký tự`;

  let loiCuPhap = null;
  if (!LA_JS(type)) {
    console.log(`  bỏ   ${ten} (type="${type}", không phải JS)`);
  } else {
    try {
      new Script(src, { filename: `${ten}.js` });
    } catch (e) {
      loiCuPhap = e.message;
      hong++;
      console.log(`  LỖI  ${ten}: ${loiCuPhap}`);
    }
  }

  const hits = [...src.matchAll(DANGEROUS)];
  if (!hits.length) {
    if (!loiCuPhap && LA_JS(type)) console.log(`  ok    ${ten} (${co})`);
    return;
  }
  bad += hits.length;
  console.log(`  LỖI  ${ten}: ${hits.length} chuỗi nguy hiểm`);
  for (const h of hits.slice(0, 4)) {
    const around = src.slice(Math.max(0, h.index - 40), h.index + 30).replace(/\n/g, '\\n');
    console.log(`          …${around}…`);
  }
});

console.log(`\n${blocks.length} khối script, ${bad} chuỗi nguy hiểm, ${hong} lỗi cú pháp`);
process.exit(bad || hong ? 1 : 0);
