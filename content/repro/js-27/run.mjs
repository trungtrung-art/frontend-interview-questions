// Repro js-27: bật strict dần dần khi nâng TypeScript.
// Chạy: cd content/repro/js-27 && node run.mjs
// Dùng TypeScript (gói `typescript` có sẵn trong repo) qua compiler API, project ảo trong bộ nhớ.
import ts from 'typescript';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

let failed = false;
function check(cond, msg) {
  if (cond) console.log(`✓ ${msg}`);
  else {
    console.log(`✗ ${msg}`);
    failed = true;
  }
}

// ---- Project ảo -------------------------------------------------------------
const BASE_FILES = {
  '/p/src/legacy/format.ts': `
export function initials(name: string | null): string {
  return name.split(' ').map((p) => p[0]).join('');
}
`,
  '/p/src/checkout/cart.ts': `
import { initials } from '../legacy/format';
export interface Item { sku: string; qty: number; coupon?: string }
export interface User { id: string; name: string }

export function couponCode(item: Item): string {
  return item.coupon.toUpperCase();
}
export function userName(users: User[], id: string): string {
  return users.find((u) => u.id === id).name;
}
export function badge(u) {
  return initials(u.name);
}
export function total(items: Item[], prices: Record<string, number>): number {
  let sum = 0;
  for (let i = 0; i < items.length; i++) {
    sum += prices[items[i].sku] * items[i].qty;
  }
  return sum;
}
export function totalForOf(items: Item[], prices: Record<string, number>): number {
  let sum = 0;
  for (const it of items) {
    const p = prices[it.sku];
    if (p === undefined) throw new Error('missing price ' + it.sku);
    sum += p * it.qty;
  }
  return sum;
}
`,
};

function compile(files, options, rootNames = Object.keys(files)) {
  const opts = { noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, types: [], ...options };
  const host = ts.createCompilerHost(opts);
  const origGet = host.getSourceFile.bind(host);
  host.getSourceFile = (name, lang, ...rest) =>
    name in files ? ts.createSourceFile(name, files[name], lang, true) : origGet(name, lang, ...rest);
  host.fileExists = (name) => name in files || ts.sys.fileExists(name);
  host.readFile = (name) => (name in files ? files[name] : ts.sys.readFile(name));
  host.directoryExists = (dir) =>
    Object.keys(files).some((f) => f.startsWith(dir.replace(/\/?$/, '/'))) || ts.sys.directoryExists(dir);
  const program = ts.createProgram(rootNames, opts, host);
  const diags = ts.getPreEmitDiagnostics(program).filter((d) => d.file && d.file.fileName.startsWith('/p/'));
  return diags.map((d) => {
    const { line } = d.file.getLineAndCharacterOfPosition(d.start);
    const text = ts.flattenDiagnosticMessageText(d.messageText, '\n');
    return { file: d.file.fileName.replace('/p/', ''), line: line + 1, code: d.code, text };
  });
}
const show = (diags) => diags.forEach((d) => console.log(`    ${d.file}:${d.line} TS${d.code} ${d.text}`));
// Mã lỗi liên quan null/undefined khi bật strictNullChecks hoặc noUncheckedIndexedAccess.
const NULL_CODES = new Set([2531, 2532, 2533, 18047, 18048, 18049]);

console.log(`TypeScript ${ts.version}, Node ${process.version}`);

// ---- 0. Họ cờ strict ---------------------------------------------------------
const family = (ts.optionDeclarations || []).filter((o) => o.strictFlag).map((o) => o.name);
console.log(`\n[0] Các cờ thuộc họ strict (${family.length}): ${family.join(', ')}`);
check(family.includes('strictNullChecks') && family.includes('noImplicitAny'), 'strict bao gồm strictNullChecks và noImplicitAny');
check(!family.includes('noUncheckedIndexedAccess'), 'noUncheckedIndexedAccess KHÔNG nằm trong strict, phải bật riêng');

// ---- 1. strict tắt tường minh ------------------------------------------------
const off = compile(BASE_FILES, { strict: false });
console.log(`\n[1] strict: false -> ${off.length} lỗi`);
check(off.length === 0, 'Giữ "strict": false tường minh: code cũ biên dịch sạch như trước');

// ---- 2. strict bật ----------------------------------------------------------
const on = compile(BASE_FILES, { strict: true });
const nullErrs = on.filter((d) => NULL_CODES.has(d.code));
console.log(`\n[2] strict: true -> ${on.length} lỗi, trong đó ${nullErrs.length} lỗi null/undefined`);
show(on);
check(on.some((d) => d.code === 18047 && d.file === 'src/legacy/format.ts'), "TS18047: 'name' is possibly 'null' ở legacy/format.ts");
check(on.some((d) => d.code === 18048 && /coupon/.test(d.text)), "TS18048: 'item.coupon' is possibly 'undefined'");
check(on.some((d) => d.code === 7006), 'TS7006 (noImplicitAny): tham số u ngầm định any');
check(nullErrs.length > on.length / 2, 'Đa số lỗi là null/undefined');

// ---- 3. bật strict nhưng tạm tắt riêng strictNullChecks ----------------------
const noSnc = compile(BASE_FILES, { strict: true, strictNullChecks: false });
console.log(`\n[3] strict: true + strictNullChecks: false -> ${noSnc.length} lỗi`);
show(noSnc);
check(noSnc.length === on.length - nullErrs.length && noSnc.every((d) => !NULL_CODES.has(d.code)), 'Tắt riêng strictNullChecks thì chỉ còn lỗi không liên quan null');

// ---- 4. noUncheckedIndexedAccess --------------------------------------------
const nuia = compile(BASE_FILES, { strict: true, noUncheckedIndexedAccess: true });
const extra = nuia.filter((d) => !on.some((o) => o.file === d.file && o.line === d.line && o.code === d.code));
console.log(`\n[4] strict + noUncheckedIndexedAccess -> ${nuia.length} lỗi, thêm ${extra.length} lỗi mới`);
show(extra);
const totalStart = BASE_FILES['/p/src/checkout/cart.ts'].split('\n').findIndex((l) => l.includes('function total(')) + 1;
const forOfStart = BASE_FILES['/p/src/checkout/cart.ts'].split('\n').findIndex((l) => l.includes('function totalForOf(')) + 1;
check(extra.length > 0 && extra.every((d) => d.line > totalStart && d.line < forOfStart), 'Lỗi mới đều nằm trong vòng for có kiểm biên (items[i], prices[...])');
check(!nuia.some((d) => d.line > forOfStart), 'Bản for...of có kiểm undefined: không lỗi');
check(extra.length === 3 && extra.every((d) => d.code === 2532), 'items[i] (2 chỗ) và prices[...] bị coi là có thể undefined dù i < items.length: 3 lỗi TS2532');

// ---- 5. Khoanh theo thư mục: include chỉ checkout, lỗi của legacy vẫn hiện ----
const onlyCheckout = compile(BASE_FILES, { strict: true }, ['/p/src/checkout/cart.ts']);
console.log(`\n[5] tsconfig.strict.json chỉ include src/checkout -> ${onlyCheckout.length} lỗi`);
check(onlyCheckout.some((d) => d.file === 'src/legacy/format.ts'), 'File legacy được import vẫn vào program và vẫn báo lỗi strict');

// ---- 6. Ratchet: baseline đếm lỗi theo file, CI chặn lỗi mới ----------------
const countByFile = (diags) => diags.reduce((m, d) => ((m[d.file] = (m[d.file] || 0) + 1), m), {});
const baseline = countByFile(on);
console.log(`\n[6] Baseline: ${JSON.stringify(baseline)}`);
function ratchet(current, base) {
  const worse = Object.entries(current).filter(([f, n]) => n > (base[f] || 0));
  return { ok: worse.length === 0, worse };
}
// PR mới thêm một chỗ đọc thuộc tính có thể undefined.
const prBad = { ...BASE_FILES };
prBad['/p/src/checkout/cart.ts'] += `
export function firstCoupon(items: Item[]): string {
  return items[0].coupon.trim();
}
`;
const rBad = ratchet(countByFile(compile(prBad, { strict: true })), baseline);
console.log(`    PR thêm lỗi -> ok=${rBad.ok} ${JSON.stringify(rBad.worse)}`);
check(!rBad.ok, 'Ratchet chặn PR làm tăng số lỗi strict của một file');
// PR sửa một lỗi.
const prFix = { ...BASE_FILES };
prFix['/p/src/checkout/cart.ts'] = prFix['/p/src/checkout/cart.ts'].replace('item.coupon.toUpperCase()', "(item.coupon ?? '').toUpperCase()");
const curFix = countByFile(compile(prFix, { strict: true }));
const rFix = ratchet(curFix, baseline);
console.log(`    PR sửa lỗi -> ok=${rFix.ok}, cart.ts ${baseline['src/checkout/cart.ts']} -> ${curFix['src/checkout/cart.ts']}`);
check(rFix.ok && curFix['src/checkout/cart.ts'] < baseline['src/checkout/cart.ts'], 'PR giảm lỗi được cho qua, baseline siết xuống');

// ---- 7. Bẫy: rải dấu ! cho tsc xanh, runtime vẫn nổ ---------------------------
const bangSrc = `
export function userName(users: { id: string; name: string }[], id: string): string {
  return users.find((u) => u.id === id)!.name;
}
`;
const bangDiags = compile({ '/p/src/bang.ts': bangSrc }, { strict: true });
console.log(`\n[7] users.find(...)!.name với strict -> ${bangDiags.length} lỗi`);
check(bangDiags.length === 0, 'Dấu ! làm tsc im lặng');
const js = ts.transpileModule(bangSrc, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
check(!js.includes('!.name') && js.includes('.find((u) => u.id === id).name'), 'JS sinh ra đã xóa dấu !, không có kiểm tra nào lúc chạy');
const mod = { exports: {} };
new Function('module', 'exports', js)(mod, mod.exports);
let err;
try {
  mod.exports.userName([{ id: 'a', name: 'An' }], 'b');
} catch (e) {
  err = e;
}
console.log(`    Gọi với id không tồn tại -> ${err && err.constructor.name}: ${err && err.message}`);
check(err instanceof TypeError, 'Runtime vẫn ném TypeError khi không tìm thấy user');

// ---- 8. Gom lỗi null theo mã và theo thư mục ----------------------------------
// Thêm một file có lỗi trên biểu thức không có tên (kết quả lời gọi): tsc báo TS2531 thay vì TS18047.
const withMatch = {
  ...BASE_FILES,
  '/p/src/legacy/parse.ts': `
export function firstNumber(text: string): string {
  return text.match(/\\d+/)[0];
}
`,
};
const grouped = compile(withMatch, { strict: true }).filter((d) => NULL_CODES.has(d.code));
const byCode = grouped.reduce((m, d) => ((m[d.code] = (m[d.code] || 0) + 1), m), {});
const byDir = grouped.reduce((m, d) => {
  const dir = d.file.split('/').slice(0, -1).join('/');
  m[dir] = (m[dir] || 0) + 1;
  return m;
}, {});
console.log(`\n[8] Lỗi null gom theo mã: ${JSON.stringify(byCode)}`);
console.log(`    Gom theo thư mục: ${JSON.stringify(byDir)}`);
show(grouped.filter((d) => d.code === 2531));
check([18047, 18048, 2531, 2532].every((c) => byCode[c] > 0), 'Lỗi null rơi vào 4 mã 18047, 18048, 2531, 2532');
check(grouped.some((d) => d.code === 2531 && d.file === 'src/legacy/parse.ts' && /possibly 'null'/.test(d.text)), "TS2531 Object is possibly 'null' trên text.match(...)");
check(byDir['src/checkout'] === 2 && byDir['src/legacy'] === 2, 'Gom theo thư mục: src/checkout 2, src/legacy 2');

// ---- 9. Baseline đếm số bỏ lọt "sửa một, thêm một"; baseline theo dấu vân tay thì không ----
// Dấu vân tay = file + mã lỗi + nội dung thông báo, không có số dòng.
const fingerprints = (diags) =>
  diags.reduce((m, d) => {
    const k = `${d.file}|TS${d.code}|${d.text}`;
    m[k] = (m[k] || 0) + 1;
    return m;
  }, {});
function ratchetFp(current, base) {
  const added = Object.entries(current).filter(([k, n]) => n > (base[k] || 0)).map(([k]) => k);
  return { ok: added.length === 0, added };
}
const fpBase = fingerprints(on);
// PR sửa lỗi item.coupon nhưng thêm lỗi mới items[0].coupon trong cùng file.
const prSwap = { ...prFix };
prSwap['/p/src/checkout/cart.ts'] += `
export function firstCoupon(items: Item[]): string {
  return items[0].coupon.trim();
}
`;
const swapDiags = compile(prSwap, { strict: true });
const rSwapCount = ratchet(countByFile(swapDiags), baseline);
const rSwapFp = ratchetFp(fingerprints(swapDiags), fpBase);
console.log(`\n[9] PR sửa một lỗi, thêm một lỗi cùng file -> cart.ts ${baseline['src/checkout/cart.ts']} -> ${countByFile(swapDiags)['src/checkout/cart.ts']}`);
console.log(`    Baseline đếm số: ok=${rSwapCount.ok}`);
console.log(`    Baseline dấu vân tay: ok=${rSwapFp.ok} ${JSON.stringify(rSwapFp.added)}`);
check(rSwapCount.ok, 'Baseline đếm số theo file bỏ lọt: số lỗi không đổi nên CI cho qua');
check(!rSwapFp.ok && rSwapFp.added.some((k) => k.startsWith('src/checkout/cart.ts|TS2532|')), 'Baseline dấu vân tay (file + mã + thông báo) bắt được lỗi mới');
// PR chỉ thêm dòng ở đầu file: số dòng của mọi lỗi dịch xuống.
const prShift = { ...BASE_FILES };
prShift['/p/src/checkout/cart.ts'] = '// ghi chú mới\n// thêm một dòng nữa\n' + prShift['/p/src/checkout/cart.ts'];
const shiftDiags = compile(prShift, { strict: true });
const rShiftFp = ratchetFp(fingerprints(shiftDiags), fpBase);
const shifted = shiftDiags.some((d) => !on.some((o) => o.file === d.file && o.line === d.line && o.code === d.code));
console.log(`    PR chỉ thêm 2 dòng đầu cart.ts -> số dòng lỗi đổi: ${shifted}, baseline dấu vân tay ok=${rShiftFp.ok}`);
check(shifted && rShiftFp.ok, 'Dòng lỗi dịch đi nhưng dấu vân tay không chứa số dòng nên baseline không vỡ');

// ---- 10. Bật noUncheckedIndexedAccess cho riêng một vùng: lượt tsc thêm, lọc theo đường dẫn ----
// Cờ áp cho cả program, nên "bật cho vùng thanh toán" = chạy thêm một lượt có cờ bật, chỉ giữ lỗi
// của file dưới src/checkout/, rồi áp cùng cơ chế baseline dấu vân tay cho lượt đó.
const withList = {
  ...BASE_FILES,
  '/p/src/legacy/list.ts': `
export function firstName(names: string[]): string {
  return names[0].trim();
}
`,
};
const AREA = 'src/checkout/';
const nuiaArea = (files) => compile(files, { strict: true, noUncheckedIndexedAccess: true }).filter((d) => d.file.startsWith(AREA));
const nuiaAll = compile(withList, { strict: true, noUncheckedIndexedAccess: true });
const areaBase = fingerprints(nuiaArea(withList));
console.log(`\n[10] Lượt noUncheckedIndexedAccess: toàn program ${nuiaAll.length} lỗi, lọc ${AREA} -> ${nuiaArea(withList).length} lỗi`);
check(nuiaAll.some((d) => d.file === 'src/legacy/list.ts') && !Object.keys(areaBase).some((k) => k.startsWith('src/legacy/')), 'Cờ báo lỗi cả ở legacy, lọc theo đường dẫn chỉ giữ lỗi vùng checkout');
// PR thêm truy cập mảng theo chỉ số trong checkout: lượt strict thường không thấy, lượt có cờ (đã lọc) chặn.
const prIdx = { ...withList };
prIdx['/p/src/checkout/cart.ts'] += `
export function firstSku(items: Item[]): string {
  return items[0].sku;
}
`;
const rIdxStrict = ratchetFp(fingerprints(compile(prIdx, { strict: true })), fingerprints(compile(withList, { strict: true })));
const rIdxArea = ratchetFp(fingerprints(nuiaArea(prIdx)), areaBase);
console.log(`    PR thêm items[0].sku ở checkout -> lượt strict ok=${rIdxStrict.ok}, lượt cờ lọc checkout ok=${rIdxArea.ok}`);
check(rIdxStrict.ok && !rIdxArea.ok, 'Lỗi chỉ có khi bật cờ: lượt strict cho qua, lượt có cờ lọc theo vùng chặn');
// PR thêm truy cập theo chỉ số ở legacy: ngoài vùng nên lượt đã lọc không chặn.
const prLegacy = { ...withList };
prLegacy['/p/src/legacy/list.ts'] += `
export function secondName(names: string[]): string {
  return names[1].trim();
}
`;
const rLegacyArea = ratchetFp(fingerprints(nuiaArea(prLegacy)), areaBase);
console.log(`    PR thêm names[1] ở legacy -> lượt cờ lọc checkout ok=${rLegacyArea.ok}`);
check(rLegacyArea.ok, 'Lỗi ngoài vùng không làm lượt đã lọc vỡ');

// ---- 11. Script baseline không cần compiler API: đọc đầu ra `tsc --noEmit --pretty false` ----
const require = createRequire(import.meta.url);
const tscBin = require.resolve('typescript/bin/tsc');
const tmp = mkdtempSync(join(tmpdir(), 'js27-'));
try {
  for (const [name, src] of Object.entries(BASE_FILES)) {
    const p = join(tmp, name.replace('/p/', ''));
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, src);
  }
  writeFileSync(
    join(tmp, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', types: [] }, include: ['src'] }),
  );
  const out = spawnSync(process.execPath, [tscBin, '--noEmit', '--pretty', 'false', '-p', 'tsconfig.json'], { cwd: tmp, encoding: 'utf8' });
  const lines = out.stdout.split(/\r?\n/).filter(Boolean);
  const RE = /^(.+)\((\d+),(\d+)\): error TS(\d+): (.*)$/;
  const parsed = lines.map((l) => l.match(RE)).filter(Boolean).map((m) => ({ file: m[1].replace(/\\/g, '/'), line: Number(m[2]), code: Number(m[4]), text: m[5] }));
  console.log(`\n[11] tsc --noEmit --pretty false (CLI) -> ${parsed.length} dòng lỗi, ví dụ:`);
  console.log(`    ${lines[0]}`);
  check(parsed.length === lines.length && parsed.length === on.length, 'Mỗi dòng đầu ra có dạng file(dòng,cột): error TSxxxx: thông báo');
  const a = JSON.stringify(Object.entries(fingerprints(parsed)).sort());
  const b = JSON.stringify(Object.entries(fingerprints(on)).sort());
  check(a === b, 'Dấu vân tay đọc từ đầu ra CLI trùng với dấu vân tay đọc qua compiler API');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

// ---- 12. Codemod rải ! và @ts-ignore lách được ratchet; baseline thứ hai đếm chỗ tắt lỗi thì chặn ----
// Đếm theo file: số node NonNullExpression (dấu ! hậu tố) + số directive // @ts-ignore, // @ts-expect-error.
function suppressions(files) {
  const m = {};
  for (const [name, src] of Object.entries(files)) {
    const sf = ts.createSourceFile(name, src, ts.ScriptTarget.ES2022, true);
    let n = 0;
    const walk = (node) => {
      if (node.kind === ts.SyntaxKind.NonNullExpression) n++;
      ts.forEachChild(node, walk);
    };
    walk(sf);
    n += (src.match(/\/\/\s*@ts-(ignore|expect-error)/g) || []).length;
    if (n) m[name.replace('/p/', '')] = n;
  }
  return m;
}
const prCodemod = { ...BASE_FILES };
prCodemod['/p/src/checkout/cart.ts'] = prCodemod['/p/src/checkout/cart.ts']
  .replace('item.coupon.toUpperCase()', 'item.coupon!.toUpperCase()')
  .replace('users.find((u) => u.id === id).name', 'users.find((u) => u.id === id)!.name');
prCodemod['/p/src/legacy/format.ts'] = prCodemod['/p/src/legacy/format.ts'].replace(
  "  return name.split(' ')",
  "  // @ts-ignore\n  return name.split(' ')",
);
const codemodDiags = compile(prCodemod, { strict: true });
const rCodemodFp = ratchetFp(fingerprints(codemodDiags), fpBase);
const supBase = suppressions(BASE_FILES);
const supCodemod = suppressions(prCodemod);
const rSup = ratchet(supCodemod, supBase);
console.log(`\n[12] PR codemod rải ! và @ts-ignore -> lỗi strict ${on.length} -> ${codemodDiags.length}, baseline dấu vân tay ok=${rCodemodFp.ok}`);
console.log(`    Baseline chỗ tắt lỗi: trước ${JSON.stringify(supBase)}, PR ${JSON.stringify(supCodemod)} -> ok=${rSup.ok}`);
check(codemodDiags.length < on.length && rCodemodFp.ok, 'Ratchet lỗi chỉ đi xuống nên cho qua PR rải ! và @ts-ignore, còn siết baseline');
check(!rSup.ok, 'Baseline thứ hai đếm ! và @ts-ignore/@ts-expect-error theo file chặn được PR đó');
const rSupFix = ratchet(suppressions(prFix), supBase);
check(rSupFix.ok, "PR sửa thật bằng ?? '' không làm tăng số chỗ tắt lỗi nên vẫn qua");

if (failed) {
  console.log('\n✗ Có kỳ vọng không đạt');
  process.exit(1);
}
console.log('\n✓ Mọi kỳ vọng đều đạt');
