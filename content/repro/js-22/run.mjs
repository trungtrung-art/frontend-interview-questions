// Repro js-22: barrel file, side effect, CommonJS và trường "sideEffects" ảnh hưởng tree shaking thế nào.
// Dùng đúng Vite của repo (Vite 8, bundler bên dưới là Rolldown) để build các thư viện giả lập
// sinh ra trong một thư mục tạm, rồi đọc bundle như một bundle analyzer: module nào còn trong
// chunk và chiếm bao nhiêu byte. Không cần mạng. Tự kiểm tra: đúng kỳ vọng thì thoát 0.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { build } from 'vite';

const viteVersion = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.resolve('vite'))), '..', '..', 'package.json'), 'utf8'),
).version;

const root = mkdtempSync(join(tmpdir(), 'repro-js22-'));
const loi = [];
const kiem = (dk, moTa) => { if (!dk) loi.push(moTa); };

function ghi(p, noiDung) {
  const f = join(root, p);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, noiDung);
}

// Bảng màu "nặng" để thấy rõ kích thước module chart trong bundle.
const bangMau = Array.from({ length: 150 }, (_, i) => `'#${(i * 99991).toString(16).padStart(6, '0').slice(0, 6)}'`).join(', ');

/** Thư viện ESM có barrel file: index.js re-export mọi thứ và import một polyfill. */
function thuVienEsm(ten, { sideEffects, pure = false } = {}) {
  const pkg = { name: ten, version: '1.0.0', type: 'module', main: 'index.js' };
  if (sideEffects !== undefined) pkg.sideEffects = sideEffects;
  ghi(`node_modules/${ten}/package.json`, JSON.stringify(pkg));
  ghi(`node_modules/${ten}/index.js`,
    `import './polyfill.js';\nexport * from './format.js';\nexport * from './chart.js';\nexport * from './date.js';\n`);
  // Polyfill: gắn phương thức lên prototype dùng chung, không export gì.
  ghi(`node_modules/${ten}/polyfill.js`,
    `if (!Number.prototype.toMoney) {\n  Number.prototype.toMoney = function () { return this.toFixed(2) + ' đ'; };\n}\n`);
  // format.js dựa ngầm vào polyfill (phụ thuộc ẩn).
  ghi(`node_modules/${ten}/format.js`,
    `export function formatMoney(n) { return 'MARK_FORMAT ' + n.toMoney(); }\n`);
  // chart.js có lệnh gọi hàm ở top-level: bundler không chứng minh được là thuần.
  ghi(`node_modules/${ten}/chart.js`,
    `const palette = ${pure ? '/* @__PURE__ */ ' : ''}buildPalette();\n` +
    `function buildPalette() {\n  const base = ['MARK_CHART', ${bangMau}];\n  const out = [];\n  for (const c of base) out.push(c.toUpperCase());\n  return out;\n}\n` +
    `export function drawChart(data) { return data.map((d, i) => palette[i % palette.length]); }\n`);
  // date.js chỉ khai báo hàm: không có side effect ở top-level.
  ghi(`node_modules/${ten}/date.js`,
    `export function formatDate(d) { return 'MARK_DATE ' + d.toISOString(); }\n`);
}

thuVienEsm('util-a');                                      // không khai báo sideEffects
thuVienEsm('util-pure', { pure: true });                   // như util-a, thêm /* @__PURE__ */
thuVienEsm('util-sef', { sideEffects: false });            // khai báo sideEffects: false
thuVienEsm('util-arr1', { sideEffects: ['./polyfill.js'] });              // chỉ liệt kê polyfill
thuVienEsm('util-arr2', { sideEffects: ['./index.js', './polyfill.js'] }); // liệt kê cả barrel import polyfill

// Thư viện CommonJS, hai kiểu viết.
ghi('node_modules/util-cjs-obj/package.json', JSON.stringify({ name: 'util-cjs-obj', version: '1.0.0', main: 'index.js' }));
ghi('node_modules/util-cjs-obj/index.js',
  `function formatMoney(n) { return 'MARK_FORMAT ' + n; }\nfunction drawChart() { return 'MARK_CHART'; }\n` +
  `function formatDate(d) { return 'MARK_DATE ' + d; }\nmodule.exports = { formatMoney, drawChart, formatDate };\n`);
ghi('node_modules/util-cjs-exp/package.json', JSON.stringify({ name: 'util-cjs-exp', version: '1.0.0', main: 'index.js' }));
ghi('node_modules/util-cjs-exp/index.js',
  `exports.formatMoney = function (n) { return 'MARK_FORMAT ' + n; };\nexports.drawChart = function () { return 'MARK_CHART'; };\n` +
  `exports.formatDate = function (d) { return 'MARK_DATE ' + d; };\n`);

// Thư viện có CSS, khai báo sideEffects: false.
ghi('node_modules/ui-css/package.json', JSON.stringify({ name: 'ui-css', version: '1.0.0', type: 'module', main: 'index.js', sideEffects: false }));
ghi('node_modules/ui-css/index.js', `export function Button() { return 'MARK_BUTTON'; }\n`);
ghi('node_modules/ui-css/theme.css', `.btn { color: rebeccapurple; }\n`);

// Các entry của app: chỉ dùng formatMoney.
const entries = {
  'barrel': `import { formatMoney } from 'util-a';\nconsole.log(formatMoney(1));\n`,
  'pure': `import { formatMoney } from 'util-pure';\nconsole.log(formatMoney(1));\n`,
  'sideeffects-false': `import { formatMoney } from 'util-sef';\nconsole.log(formatMoney(1));\n`,
  'sideeffects-mang-thieu': `import { formatMoney } from 'util-arr1';\nconsole.log(formatMoney(1));\n`,
  'sideeffects-mang': `import { formatMoney } from 'util-arr2';\nconsole.log(formatMoney(1));\n`,
  'deep-import': `import { formatMoney } from 'util-a/format.js';\nconsole.log(formatMoney(1));\n`,
  'cjs-object': `import { formatMoney } from 'util-cjs-obj';\nconsole.log(formatMoney(1));\n`,
  'cjs-exports': `import { formatMoney } from 'util-cjs-exp';\nconsole.log(formatMoney(1));\n`,
  'cjs-require': `const { formatMoney } = require('util-cjs-exp');\nconsole.log(formatMoney(1));\n`,
  'namespace-tinh': `import * as U from 'util-pure';\nconsole.log(U.formatMoney(1));\n`,
  'namespace-dong': `import * as U from 'util-pure';\nconst ten = globalThis.TEN_HAM ?? 'formatMoney';\nconsole.log(U[ten](1));\n`,
  'css': `import 'ui-css/theme.css';\nimport { Button } from 'ui-css';\nconsole.log(Button());\n`,
};
for (const [ten, code] of Object.entries(entries)) ghi(`${ten}.js`, code);

const MARKS = { polyfill: 'toMoney = function', format: 'MARK_FORMAT', chart: 'MARK_CHART', date: 'MARK_DATE' };

async function dong(ten) {
  const out = await build({
    root,
    configFile: false,
    logLevel: 'silent',
    build: { write: false, minify: false, rollupOptions: { input: join(root, `${ten}.js`) } },
  });
  const outputs = (Array.isArray(out) ? out : [out]).flatMap((o) => o.output);
  const chunk = outputs.find((o) => o.type === 'chunk');
  const css = outputs.filter((o) => o.type === 'asset' && o.fileName.endsWith('.css'));
  // Thay cho bundle analyzer: dò dấu hiệu riêng của từng module trong code đầu ra
  // để biết module nào thật sự còn trong chunk, và đo kích thước chunk theo byte.
  const co = Object.fromEntries(Object.entries(MARKS).map(([k, m]) => [k, chunk.code.includes(m)]));
  return { code: chunk.code, bytes: Buffer.byteLength(chunk.code), co, css };
}

function chay(code) {
  const logs = [];
  try {
    runInNewContext(code, { console: { log: (...a) => logs.push(a.join(' ')) }, globalThis: {} });
    return { ok: true, out: logs.join('\n') };
  } catch (e) {
    return { ok: false, out: `${e.constructor.name}: ${e.message}` };
  }
}

const tom = (r) => Object.entries(r.co).filter(([, v]) => v).map(([k]) => k).join(', ') || '(không có)';
const kq = {};
try {
  for (const ten of Object.keys(entries)) kq[ten] = await dong(ten);
} finally {
  rmSync(root, { recursive: true, force: true });
}

// 1. Barrel, không khai báo sideEffects.
{
  const r = kq['barrel'];
  const run = chay(r.code);
  console.log(`[barrel, không sideEffects] ${r.bytes} byte; có: ${tom(r)}; lệnh gọi buildPalette() còn ở top-level: ${/^buildPalette\(\);$/m.test(r.code)}; chạy: ${run.out}`);
  kiem(/^buildPalette\(\);$/m.test(r.code), 'barrel: kỳ vọng lệnh gọi buildPalette() ở top-level được giữ dù palette không dùng');
  kiem(r.co.format && r.co.polyfill && r.co.chart && !r.co.date, 'barrel: kỳ vọng giữ format, polyfill, chart và bỏ date');
  kiem(run.ok && run.out === 'MARK_FORMAT 1.00 đ', 'barrel: bundle phải chạy ra "MARK_FORMAT 1.00 đ"');
}
// 2. Thêm /* @__PURE__ */.
{
  const r = kq['pure'];
  console.log(`[barrel + /* @__PURE__ */] ${r.bytes} byte; có: ${tom(r)}`);
  kiem(r.co.format && r.co.polyfill && !r.co.chart && !r.co.date, 'pure: kỳ vọng bỏ chart, vẫn giữ polyfill');
  kiem(r.bytes < kq['barrel'].bytes, 'pure: bundle phải nhỏ hơn bản barrel');
}
// 3. sideEffects: false → polyfill bị bỏ, bundle hỏng lúc chạy.
{
  const r = kq['sideeffects-false'];
  const run = chay(r.code);
  console.log(`[sideEffects: false] ${r.bytes} byte; có: ${tom(r)}; chạy: ${run.out}`);
  kiem(r.co.format && !r.co.polyfill && !r.co.chart && !r.co.date, 'sideEffects false: kỳ vọng chỉ còn format');
  kiem(!run.ok && /TypeError/.test(run.out) && /toMoney/.test(run.out), 'sideEffects false: bundle phải ném TypeError vì mất polyfill');
}
// 4. sideEffects là mảng. Chỉ liệt kê polyfill thì chưa đủ: barrel index.js (nơi import polyfill)
//    bị coi là không có side effect nên lệnh import './polyfill.js' của nó không được giữ.
{
  const t = kq['sideeffects-mang-thieu'];
  const runT = chay(t.code);
  console.log(`[sideEffects: ["./polyfill.js"]] ${t.bytes} byte; có: ${tom(t)}; chạy: ${runT.out}`);
  kiem(!t.co.polyfill && !runT.ok && /TypeError/.test(runT.out), 'sideEffects chỉ polyfill: kỳ vọng vẫn mất polyfill và ném TypeError');
  const r = kq['sideeffects-mang'];
  const run = chay(r.code);
  console.log(`[sideEffects: ["./index.js", "./polyfill.js"]] ${r.bytes} byte; có: ${tom(r)}; chạy: ${run.out}`);
  kiem(r.co.format && r.co.polyfill && !r.co.chart && !r.co.date, 'sideEffects mảng: kỳ vọng giữ polyfill, bỏ chart và date');
  kiem(run.ok && run.out === 'MARK_FORMAT 1.00 đ', 'sideEffects mảng: bundle phải chạy đúng');
  kiem(r.bytes < kq['barrel'].bytes, 'sideEffects mảng: bundle phải nhỏ hơn bản barrel');
}
// 5. Import sâu, bỏ qua barrel.
{
  const r = kq['deep-import'];
  const run = chay(r.code);
  console.log(`[import sâu util-a/format.js] ${r.bytes} byte; có: ${tom(r)}; chạy: ${run.out}`);
  kiem(r.co.format && !r.co.polyfill && !r.co.chart, 'deep import: kỳ vọng chỉ format, không polyfill');
  kiem(!run.ok && /TypeError/.test(run.out), 'deep import: bundle phải ném TypeError vì không đi qua polyfill');
}
// 6. CommonJS.
{
  const o = kq['cjs-object'], e = kq['cjs-exports'], q = kq['cjs-require'];
  console.log(`[CommonJS module.exports = {…}] ${o.bytes} byte; có: ${tom(o)}`);
  console.log(`[CommonJS exports.x = …, import] ${e.bytes} byte; có: ${tom(e)}`);
  console.log(`[CommonJS exports.x = …, require()] ${q.bytes} byte; có: ${tom(q)}`);
  kiem(o.co.format && o.co.chart && o.co.date, 'cjs object: kỳ vọng giữ cả ba hàm');
  kiem(e.co.format && !e.co.chart && !e.co.date, 'cjs exports.x + import: kỳ vọng Rolldown bỏ được hàm không dùng');
  kiem(q.co.format && q.co.chart && q.co.date, 'cjs require(): kỳ vọng giữ cả ba hàm');
}
// 7. Namespace import.
{
  const t = kq['namespace-tinh'], d = kq['namespace-dong'];
  console.log(`[import * as U, U.formatMoney] ${t.bytes} byte; có: ${tom(t)}`);
  console.log(`[import * as U, U[ten]] ${d.bytes} byte; có: ${tom(d)}`);
  kiem(t.co.format && !t.co.chart && !t.co.date, 'namespace tĩnh: kỳ vọng chỉ format');
  kiem(d.co.format && d.co.chart && d.co.date, 'namespace động: kỳ vọng giữ mọi export');
}
// 8. CSS khi sideEffects: false.
{
  const r = kq['css'];
  console.log(`[CSS, sideEffects: false] file CSS phát ra: ${r.css.length}; nội dung: ${r.css.map((c) => String(c.source).trim()).join(' ')}`);
  kiem(r.css.length === 1 && String(r.css[0].source).includes('.btn'), 'css: kỳ vọng Vite vẫn phát ra file CSS');
}

console.log(`(Vite ${viteVersion}, Node ${process.version})`);
if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log('✓ Repro js-22 đạt kỳ vọng: side effect ở top-level và polyfill giữ module lại; /* @__PURE__ */ và sideEffects dạng mảng (liệt kê cả barrel lẫn polyfill) bỏ được chart; sideEffects: false, mảng chỉ có polyfill và import sâu đều làm mất polyfill nên bundle ném TypeError; CommonJS dạng module.exports = {…} và require() giữ cả thư viện; truy cập namespace bằng khóa động giữ mọi export');
