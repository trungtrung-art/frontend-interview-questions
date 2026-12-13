// Repro js-28: chú thích kiểu, `as` và `satisfies` (kèm `as const`) trên một file cấu hình feature flag.
// Đo bằng TypeScript compiler API của repo: mã lỗi mỗi cách khai báo bắt được, kiểu suy ra còn literal hay không,
// JS sinh ra, số kiểu và thời gian kiểm của cấu hình 300 mục, và cấu hình đến từ server lúc chạy.
// Chạy: cd content/repro/js-28 && node run.mjs  (thoát 0 nếu đúng kỳ vọng, 1 nếu sai)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import * as z from 'zod';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const THU_MUC = path.dirname(fileURLToPath(import.meta.url));

const loi = [];
const kiem = (dk, lyDo) => {
  if (!dk) loi.push(lyDo);
};
const coMa = (ds, ma) => ds.some((d) => d.code === ma);
const ma = (ds) => `[${ds.map((d) => d.code).join(', ')}]`;

const zodVersion = JSON.parse(fs.readFileSync(require.resolve('zod/package.json'), 'utf8')).version;
console.log(`Node ${process.version}, TypeScript ${ts.version}, Zod ${zodVersion}`);

// Kiểm kiểu một đoạn mã ảo (không ghi file), trả về chẩn đoán và program để đo.
function bienDich(maNguon, them = {}) {
  const ten = path.join(THU_MUC, '__ao__.ts').replace(/\\/g, '/');
  const options = {
    strict: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2022.d.ts'],
    noEmit: true,
    skipLibCheck: true,
    types: [],
    ...them,
  };
  const host = ts.createCompilerHost(options);
  const goc = host.getSourceFile.bind(host);
  host.getSourceFile = (f, lang, ...rest) =>
    f.replace(/\\/g, '/') === ten ? ts.createSourceFile(f, maNguon, lang) : goc(f, lang, ...rest);
  const goc2 = host.fileExists.bind(host);
  host.fileExists = (f) => f.replace(/\\/g, '/') === ten || goc2(f);
  const goc3 = host.readFile.bind(host);
  host.readFile = (f) => (f.replace(/\\/g, '/') === ten ? maNguon : goc3(f));
  const program = ts.createProgram([ten], options, host);
  const t0 = performance.now();
  const chanDoan = ts
    .getPreEmitDiagnostics(program)
    .filter((d) => d.file && d.file.fileName.replace(/\\/g, '/') === ten);
  const ms = performance.now() - t0;
  return { chanDoan, program, ms };
}
const cd = (maNguon, them) => bienDich(maNguon, them).chanDoan;

const KIEU = `
type FlagConfig = {
  owner: string;
  rollout: number;
  killSwitch: boolean;
  expires?: string;
};
type FlagName = 'checkout_v2' | 'search_ai';
`;
// Chỉ FlagConfig, để FlagName được suy ra bằng keyof typeof FLAGS (mục G, H).
const KIEU_CFG = KIEU.replace("type FlagName = 'checkout_v2' | 'search_ai';", '');
const MUC = `
  checkout_v2: { owner: 'team-payments', rollout: 50, killSwitch: false },
  search_ai: { owner: 'team-search', rollout: 10, killSwitch: true },
`;
// Cùng hai mục nhưng search_ai thiếu owner.
const THIEU = `{
  checkout_v2: { owner: 'team-payments', rollout: 50, killSwitch: false },
  search_ai: { rollout: 10, killSwitch: true },
}`;

// ---------- A. Chú thích kiểu Record<string, FlagConfig> ----------
console.log('--- A. Chú thích kiểu: const FLAGS: Record<string, FlagConfig> ---');
const A = `${KIEU}
export const FLAGS: Record<string, FlagConfig> = {${MUC}};
`;
const a1 = cd(`${A}export const r = FLAGS.chekout_v2.rollout;`);
const a1b = cd(`${A}export const r = FLAGS.chekout_v2.rollout;`, { noUncheckedIndexedAccess: true });
const a1c = cd(`${A}export const r = FLAGS.checkout_v2.rollout;`, { noUncheckedIndexedAccess: true });
console.log(`[A1] gõ sai tên flag FLAGS.chekout_v2: chẩn đoán = ${ma(a1)}; bật noUncheckedIndexedAccess: ${ma(a1b)}; cùng cờ, tên ĐÚNG FLAGS.checkout_v2: ${ma(a1c)}`);
kiem(a1.length === 0, 'A1: Record<string, …> phải không báo lỗi khi gõ sai tên flag');
kiem(coMa(a1b, 18048) && a1b.length === 1, 'A1: noUncheckedIndexedAccess phải báo 18048 (có thể undefined) với tên sai');
kiem(coMa(a1c, 18048), 'A1: noUncheckedIndexedAccess phải báo 18048 cả với tên đúng');

const a2 = cd(`${A}type Key = keyof typeof FLAGS;\nexport const n: Key = 'khong-co-flag-nay';`);
console.log(`[A2] keyof typeof FLAGS nhận chuỗi bất kỳ: chẩn đoán = ${ma(a2)}`);
kiem(a2.length === 0, 'A2: keyof typeof FLAGS phải là string, nhận mọi chuỗi');

const a3 = cd(`${A}export const r: 50 = FLAGS.checkout_v2.rollout;`);
console.log(`[A3] gán FLAGS.checkout_v2.rollout vào kiểu literal 50: chẩn đoán = ${ma(a3)} (đã thành number)`);
kiem(coMa(a3, 2322), 'A3: chú thích kiểu phải làm rollout thành number (2322)');

const a4 = cd(`${KIEU}\nexport const FLAGS: Record<string, FlagConfig> = ${THIEU};`);
console.log(`[A4] chú thích kiểu, search_ai thiếu owner: chẩn đoán = ${ma(a4)} (bắt được)`);
kiem(coMa(a4, 2741), 'A4: chú thích kiểu phải bắt thiếu trường (2741)');

// ---------- B. Ép kiểu bằng as ----------
console.log('--- B. Ép kiểu bằng as, search_ai thiếu owner ---');
const b1 = cd(`${KIEU}\nexport const FLAGS = ${THIEU} as const as Record<FlagName, FlagConfig>;`);
const b2 = cd(`${KIEU}\nexport const FLAGS = ${THIEU} as Record<FlagName, FlagConfig>;`);
const b3 = cd(`${KIEU}\nexport const FLAGS = {\n  search_ai: { rollout: 10, killSwitch: true } as FlagConfig,\n};`);
const b4 = cd(`${KIEU}\nexport const FLAGS = ${THIEU} as Record<string, FlagConfig>;`);
console.log(`[B1] as const as Record<FlagName, FlagConfig>: chẩn đoán = ${ma(b1)}`);
console.log(`[B2] as Record<FlagName, FlagConfig>: chẩn đoán = ${ma(b2)}`);
console.log(`[B3] từng mục ép as FlagConfig: chẩn đoán = ${ma(b3)}`);
console.log(`[B4] as Record<string, FlagConfig> (không có khóa cụ thể): chẩn đoán = ${ma(b4)} (lần này as lại báo 2352)`);
kiem(b1.length === 0, 'B1: as const as Record<FlagName, …> phải che lỗi thiếu trường');
kiem(b2.length === 0, 'B2: as Record<FlagName, …> phải che lỗi thiếu trường');
kiem(b3.length === 0, 'B3: as FlagConfig trên từng mục phải che lỗi thiếu trường');
kiem(coMa(b4, 2352), 'B4: as sang Record<string, …> phải báo 2352 vì hai kiểu không đủ chồng lấn');
const b5 = cd(`${KIEU}\nexport const FLAGS = {\n  search_ai: { owner: 'x', rollout: '10', killSwitch: true } as FlagConfig,\n};`);
console.log(`[B5] as FlagConfig với rollout là chuỗi '10': chẩn đoán = ${ma(b5)} (sai kiểu trường thì as vẫn báo)`);
kiem(coMa(b5, 2352), 'B5: as giữa hai kiểu không đủ chồng lấn phải báo 2352');

// ---------- C. satisfies kèm as const ----------
console.log('--- C. { … } as const satisfies Record<string, FlagConfig> ---');
const C = `${KIEU}
export const FLAGS = {${MUC}} as const satisfies Record<string, FlagConfig>;
type Key = keyof typeof FLAGS;
`;
const c0 = cd(`${C}export const r: 50 = FLAGS.checkout_v2.rollout;\nexport const o: 'team-search' = FLAGS.search_ai.owner;\nexport const n: Key = 'search_ai';`);
console.log(`[C0] rollout giữ literal 50, owner giữ 'team-search', keyof nhận 'search_ai': chẩn đoán = ${ma(c0)}`);
kiem(c0.length === 0, 'C0: satisfies + as const phải giữ literal và hợp lệ');

const c1 = cd(`${C}export const r = FLAGS.chekout_v2.rollout;`);
const c2 = cd(`${C}export const n: Key = 'khong-co-flag-nay';`);
console.log(`[C1] gõ sai tên flag FLAGS.chekout_v2: chẩn đoán = ${ma(c1)}; Key = 'khong-co-flag-nay': ${ma(c2)}`);
kiem(c1.length === 1 && (coMa(c1, 2551) || coMa(c1, 2339)), 'C1: gõ sai tên flag phải báo lỗi');
kiem(coMa(c2, 2322), 'C1: keyof typeof FLAGS phải là union literal, chuỗi lạ báo 2322');

const c3 = cd(`${KIEU}\nexport const FLAGS = ${THIEU} as const satisfies Record<string, FlagConfig>;`);
console.log(`[C3] satisfies, search_ai thiếu owner: chẩn đoán = ${ma(c3)}`);
kiem(coMa(c3, 2741), 'C3: satisfies phải bắt thiếu trường (2741)');

const c4 = cd(`${KIEU}\nexport const FLAGS = {\n  search_ai: { owner: 'x', rollout: 10, killSwitch: true, rollot: 10 },\n} as const satisfies Record<string, FlagConfig>;`);
console.log(`[C4] satisfies, mục có thêm trường gõ sai rollot: chẩn đoán = ${ma(c4)} (kiểm thuộc tính thừa)`);
kiem(coMa(c4, 2353) || coMa(c4, 2561), 'C4: satisfies phải kiểm thuộc tính thừa (2353/2561)');

const c6 = cd(`${KIEU}\nexport const FLAGS = {${MUC}} satisfies Record<string, FlagConfig>;\nexport const r: 50 = FLAGS.checkout_v2.rollout;`);
console.log(`[C6] satisfies KHÔNG kèm as const, gán rollout vào literal 50: chẩn đoán = ${ma(c6)} (rollout là number)`);
kiem(coMa(c6, 2322), 'C6: thiếu as const thì rollout bị làm rộng thành number');

// Đổi tên flag: ba nơi còn dùng tên cũ.
const DUNG = `\nexport const a = FLAGS.checkout_v2.rollout;\nexport const b = FLAGS.checkout_v2.owner;\nexport const c = FLAGS['checkout_v2'].killSwitch;`;
const MUC_DOI_TEN = MUC.replace('checkout_v2:', 'checkout_v3:');
const r1 = cd(`${KIEU}\nexport const FLAGS: Record<string, FlagConfig> = {${MUC_DOI_TEN}};${DUNG}`);
const r2 = cd(`${KIEU}\nexport const FLAGS = {${MUC_DOI_TEN}} as const satisfies Record<string, FlagConfig>;${DUNG}`);
console.log(`[C7] đổi tên checkout_v2 thành checkout_v3, 3 nơi còn dùng tên cũ: Record<string> báo ${r1.length} lỗi, satisfies báo ${r2.length} lỗi ${ma(r2)}`);
kiem(r1.length === 0, 'C7: Record<string> phải im lặng khi đổi tên flag');
kiem(r2.length === 3, 'C7: satisfies phải báo đúng 3 lỗi ở 3 nơi dùng tên cũ');

const c8 = cd(`${KIEU}\nexport const FLAGS = {${MUC}  chekout_v3: { owner: 'x', rollout: 0, killSwitch: false },\n} as const satisfies Record<FlagName, FlagConfig>;`);
const c9 = cd(`${KIEU}\nexport const FLAGS = {\n  checkout_v2: { owner: 'x', rollout: 0, killSwitch: false },\n} as const satisfies Record<FlagName, FlagConfig>;`);
console.log(`[C8] satisfies Record<FlagName, …>: thêm khóa ngoài union: ${ma(c8)}; thiếu khóa search_ai: ${ma(c9)}`);
kiem(coMa(c8, 2353) || coMa(c8, 2561), 'C8: khóa ngoài union phải báo lỗi');
kiem(coMa(c9, 1360), 'C8: thiếu khóa của union phải báo 1360');

// Test kiểu bằng @ts-expect-error: dòng phải lỗi mà không lỗi thì tsc báo 2578.
const TEST_KIEU = `\n// @ts-expect-error gõ sai tên flag phải lỗi\nexport const t1 = FLAGS.chekout_v2;`;
const g1 = cd(`${KIEU}\nexport const FLAGS: Record<string, FlagConfig> = {${MUC}};${TEST_KIEU}`);
const g2 = cd(`${KIEU}\nexport const FLAGS = {${MUC}} as const satisfies Record<string, FlagConfig>;${TEST_KIEU}`);
console.log(`[C9] test kiểu "// @ts-expect-error" trên FLAGS.chekout_v2: với Record<string> ${ma(g1)}; với as const satisfies ${ma(g2)}`);
kiem(coMa(g1, 2578), 'C9: Record<string> phải làm @ts-expect-error thừa (2578)');
kiem(g2.length === 0, 'C9: as const satisfies phải làm test kiểu qua');

// ---------- D. JS sinh ra ----------
console.log('--- D. JS sinh ra ---');
const ra = ts.transpileModule(`${KIEU}\nexport const FLAGS = {\n  search_ai: { owner: 'x', rollout: 10, killSwitch: true },\n} as const satisfies Record<string, FlagConfig>;\n`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
console.log(`[D1] JS sinh ra:\n${ra.trim()}`);
kiem(!/satisfies|as const|FlagConfig/.test(ra), 'D1: satisfies, as const và kiểu phải bị xóa hẳn khỏi JS');
kiem(!/Object\.freeze/.test(ra), 'D1: as const không sinh Object.freeze');
// Object.freeze tự gọi lúc chạy (module ESM chạy ở strict mode): chỉ đóng băng tầng ngoài cùng.
const DONG_BANG = Object.freeze({ checkout_v2: { owner: 'team-payments', rollout: 50, killSwitch: false } });
let loiNgoai = null;
try {
  DONG_BANG.search_ai = { owner: 'x', rollout: 1, killSwitch: false };
} catch (e) {
  loiNgoai = e;
}
let loiLong = null;
try {
  DONG_BANG.checkout_v2.rollout = 99;
} catch (e) {
  loiLong = e;
}
console.log(`[D2] Object.freeze(FLAGS): thêm khóa ở tầng ngoài: ${loiNgoai ? `${loiNgoai.name}` : 'ghi được'}; ghi FLAGS.checkout_v2.rollout = 99: ${loiLong ? loiLong.name : `ghi được, rollout = ${DONG_BANG.checkout_v2.rollout}`}`);
kiem(loiNgoai instanceof TypeError, 'D2: thêm khóa vào object đã freeze phải ném TypeError ở strict mode');
kiem(loiLong === null && DONG_BANG.checkout_v2.rollout === 99, 'D2: object lồng bên trong không bị freeze, ghi được');

// ---------- E. Cấu hình 300 mục: số kiểu và thời gian kiểm ----------
console.log('--- E. Cấu hình 300 mục ---');
const N = 300;
let lon = '';
for (let i = 0; i < N; i++) {
  lon += `  flag_${i}: { owner: 'team-${i % 12}', rollout: ${i % 101}, killSwitch: ${i % 2 === 0}, expires: '2027-0${(i % 9) + 1}-01' },\n`;
}
const DUNG_LON = Array.from({ length: 50 }, (_, i) => `export const u${i} = FLAGS.flag_${i * 5}.rollout;`).join('\n');
function doLon(khaiBao) {
  const ketQua = [];
  for (let lan = 0; lan < 3; lan++) {
    const { chanDoan, program, ms } = bienDich(`${KIEU}\n${khaiBao.replace('{{MUC}}', lon)}\n${DUNG_LON}\n`);
    ketQua.push({ loi: chanDoan.length, types: program.getTypeCount(), inst: program.getInstantiationCount(), ms });
  }
  return { ...ketQua[0], ms: Math.min(...ketQua.map((k) => k.ms)) };
}
const eA = doLon('export const FLAGS: Record<string, FlagConfig> = {\n{{MUC}}};');
const eS = doLon('export const FLAGS = {\n{{MUC}}} satisfies Record<string, FlagConfig>;');
const eC = doLon('export const FLAGS = {\n{{MUC}}} as const satisfies Record<string, FlagConfig>;');
const fmt = (e) => `lỗi ${e.loi}, Types ${e.types}, Instantiations ${e.inst}, kiểm ${e.ms.toFixed(0)} ms (nhanh nhất 3 lần, chỉ tham khảo)`;
console.log(`[E1] chú thích Record<string>:  ${fmt(eA)}`);
console.log(`[E2] satisfies không as const: ${fmt(eS)}`);
console.log(`[E3] as const satisfies:       ${fmt(eC)}`);
kiem(eA.loi === 0 && eC.loi === 0 && eS.loi === 0, 'E: cả ba cấu hình 300 mục phải hợp lệ');
kiem(eC.types > eA.types, 'E: as const satisfies phải tạo nhiều kiểu hơn chú thích Record<string>');
kiem(eS.types > eA.types, 'E: satisfies phải tạo nhiều kiểu hơn chú thích Record<string>');

// Kích thước file .d.ts sinh ra cho FLAGS (kiểu suy ra được ghi nguyên vào khai báo).
function dts(khaiBao, dau = KIEU) {
  const { program } = bienDich(`${dau}\n${khaiBao.replace('{{MUC}}', lon)}\n`, { noEmit: false, declaration: true, emitDeclarationOnly: true });
  let out = '';
  program.emit(undefined, (ten, text) => {
    if (ten.endsWith('.d.ts')) out = text;
  });
  return out;
}
const dA = dts('export const FLAGS: Record<string, FlagConfig> = {\n{{MUC}}};');
const dC = dts('export const FLAGS = {\n{{MUC}}} as const satisfies Record<string, FlagConfig>;');
const dongFlagsA = dA.split('\n').filter((d) => d.includes('flag_')).length;
const dongFlagsC = dC.split('\n').filter((d) => d.includes('flag_')).length;
console.log(`[E4] .d.ts sinh ra: chú thích Record<string> ${Buffer.byteLength(dA)} byte, ${dongFlagsA} dòng nhắc tới flag_; as const satisfies ${Buffer.byteLength(dC)} byte, ${dongFlagsC} dòng nhắc tới flag_`);
kiem(dongFlagsA === 0, 'E4: .d.ts của bản chú thích kiểu không được liệt kê từng flag');
kiem(dongFlagsC === N, 'E4: .d.ts của bản as const satisfies phải liệt kê đủ 300 flag');
kiem(Buffer.byteLength(dC) > 20 * Buffer.byteLength(dA), 'E4: .d.ts của bản as const satisfies phải lớn hơn nhiều lần');
// FLAGS không export nhưng vẫn export type FlagName = keyof typeof FLAGS: .d.ts vẫn phải chép kiểu của FLAGS.
const dN = dts('const FLAGS = {\n{{MUC}}} as const satisfies Record<string, FlagConfig>;\nexport type FlagName = keyof typeof FLAGS;\nexport const isOn = (name: FlagName): boolean => FLAGS[name].rollout > 0;', KIEU_CFG);
// FLAGS không export, API chỉ dùng kiểu có tên: isOn(name: string): boolean.
const dK = dts('const FLAGS = {\n{{MUC}}} as const satisfies Record<string, FlagConfig>;\nexport const isOn = (name: string): boolean => Object.hasOwn(FLAGS, name) && FLAGS[name as keyof typeof FLAGS].rollout > 0;', KIEU_CFG);
const dongFlagsN = dN.split('\n').filter((d) => d.includes('flag_')).length;
const dongFlagsK = dK.split('\n').filter((d) => d.includes('flag_')).length;
console.log(`[E7] FLAGS nội bộ, vẫn export type FlagName = keyof typeof FLAGS: .d.ts ${Buffer.byteLength(dN)} byte, ${dongFlagsN} dòng nhắc tới flag_, có "declare const FLAGS": ${dN.includes('declare const FLAGS')}`);
console.log(`[E8] FLAGS nội bộ, chỉ export isOn(name: string): boolean: .d.ts ${Buffer.byteLength(dK)} byte, ${dongFlagsK} dòng nhắc tới flag_`);
kiem(dongFlagsN === N && dN.includes('declare const FLAGS'), 'E7: giữ FLAGS nội bộ mà vẫn export keyof typeof FLAGS thì .d.ts vẫn chép đủ 300 flag');
kiem(dongFlagsK === 0 && Buffer.byteLength(dK) < 1000, 'E8: API chỉ dùng kiểu có tên thì .d.ts không liệt kê flag');

// tsc --extendedDiagnostics thật trên file tạm (ngoài repo, xóa sau khi chạy).
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'js28-'));
try {
  const tsc = path.join(path.dirname(require.resolve('typescript/package.json')), 'bin', 'tsc');
  const chayTsc = (nhan, ten, khaiBao) => {
    const file = path.join(tam, ten);
    fs.writeFileSync(file, `${KIEU}\n${khaiBao.replace('{{MUC}}', lon)}\n${DUNG_LON}\n`);
    const kq = spawnSync(process.execPath, [tsc, '--extendedDiagnostics', '--noEmit', '--strict', '--skipLibCheck', '--lib', 'es2022', file], { encoding: 'utf8' });
    const dong = kq.stdout.split(/\r?\n/).filter((d) => /^(Types|Instantiations|Memory used|Check time):/.test(d));
    console.log(`[${nhan}] tsc --extendedDiagnostics, ${ten} (mã thoát ${kq.status}):\n  ${dong.join('\n  ')}`);
    if (kq.status !== 0) console.log(kq.stdout.slice(0, 800));
    kiem(kq.status === 0, `${nhan}: tsc phải thoát 0`);
    kiem(dong.some((d) => d.startsWith('Types:')) && dong.some((d) => d.startsWith('Check time:')), `${nhan}: --extendedDiagnostics phải in Types và Check time`);
    const giay = Number((dong.find((d) => d.startsWith('Check time:')) || '').replace(/[^\d.]/g, ''));
    kiem(giay < 1, `${nhan}: Check time của cấu hình 300 mục phải dưới 1 s (biên rộng), đo được ${giay}s`);
  };
  chayTsc('E5', 'flags-satisfies.ts', 'export const FLAGS = {\n{{MUC}}} as const satisfies Record<string, FlagConfig>;');
  chayTsc('E6', 'flags-chu-thich.ts', 'export const FLAGS: Record<string, FlagConfig> = {\n{{MUC}}};');
} finally {
  fs.rmSync(tam, { recursive: true, force: true });
}

// ---------- F. Cấu hình đến từ server ----------
console.log('--- F. Cấu hình lấy từ server lúc chạy ---');
const f1 = cd(`${KIEU}\ndeclare const text: string;\nexport const cfg = JSON.parse(text) as Record<string, FlagConfig>;\nexport const o = cfg.search_ai.owner.toUpperCase();`);
console.log(`[F1] JSON.parse(text) as Record<string, FlagConfig>: chẩn đoán = ${ma(f1)}`);
kiem(f1.length === 0, 'F1: as trên JSON.parse phải không báo gì');
// Chạy thật lỗi gõ sai tên flag mà bản Record<string> cho qua (A1).
const FLAGS_JS = { checkout_v2: { owner: 'team-payments', rollout: 50, killSwitch: false } };
let loiTen = null;
try {
  FLAGS_JS['chekout_v2'].rollout;
} catch (e) {
  loiTen = e;
}
console.log(`[F0] chạy FLAGS.chekout_v2.rollout: ${loiTen ? `${loiTen.name}: ${loiTen.message}` : 'không lỗi'}`);
kiem(loiTen instanceof TypeError, 'F0: đọc thuộc tính của flag không tồn tại phải ném TypeError');

const tuServer = '{"search_ai":{"rollout":10,"killSwitch":true}}';
let loiChay = null;
try {
  const cfg = JSON.parse(tuServer);
  cfg.search_ai.owner.toUpperCase();
} catch (e) {
  loiChay = e;
}
console.log(`[F2] chạy với JSON thiếu owner: ${loiChay ? `${loiChay.name}: ${loiChay.message}` : 'không lỗi'}`);
kiem(loiChay instanceof TypeError, 'F2: đọc owner thiếu phải ném TypeError lúc chạy');

const FlagSchema = z.object({
  owner: z.string(),
  rollout: z.number().min(0).max(100),
  killSwitch: z.boolean(),
  expires: z.string().optional(),
});
const FlagsSchema = z.record(z.string(), FlagSchema);
const kq = FlagsSchema.safeParse(JSON.parse(tuServer));
const issue = kq.success ? null : kq.error.issues[0];
console.log(`[F3] Zod safeParse cùng JSON: success = ${kq.success}; issue đầu: path = ${issue && JSON.stringify(issue.path)}, code = ${issue && issue.code}`);
kiem(!kq.success, 'F3: schema phải từ chối JSON thiếu owner');
kiem(issue && JSON.stringify(issue.path) === '["search_ai","owner"]', 'F3: issue phải chỉ đúng search_ai.owner');

const f4 = cd(`import * as z from 'zod';\n${KIEU}\nconst FlagSchema = z.object({ owner: z.string(), rollout: z.number(), killSwitch: z.boolean(), expires: z.string().optional() });\ntype FromSchema = z.infer<typeof FlagSchema>;\ndeclare const s: FromSchema;\ndeclare const f: FlagConfig;\nexport const x: FlagConfig = s;\nexport const y: FromSchema = f;`);
console.log(`[F4] kiểu z.infer từ schema và FlagConfig gán qua lại được: chẩn đoán = ${ma(f4)}`);
kiem(f4.length === 0, 'F4: z.infer phải khớp FlagConfig hai chiều');

// ---------- G. Tên flag là chuỗi lấy từ dữ liệu lúc chạy ----------
console.log('--- G. Đọc flag bằng chuỗi động: FLAGS[name] với name: string ---');
const G = `${KIEU_CFG}
export const FLAGS = {${MUC}} as const satisfies Record<string, FlagConfig>;
export type FlagName = keyof typeof FLAGS;
declare const name: string;
`;
const g1d = cd(`${G}export const r = FLAGS[name].rollout;`);
const g2d = cd(`${G}export const r = name in FLAGS ? FLAGS[name].rollout : 0;`);
const g3d = cd(`${G}export function isFlagName(s: string): s is FlagName {\n  return Object.hasOwn(FLAGS, s);\n}\nexport const r = isFlagName(name) ? FLAGS[name].rollout : 0;`);
const g4d = cd(`${G}export const r = FLAGS[name as FlagName].rollout;`);
console.log(`[G1] FLAGS[name] với name: string: chẩn đoán = ${ma(g1d)}`);
console.log(`[G2] name in FLAGS ? FLAGS[name] : …: chẩn đoán = ${ma(g2d)} (in không thu hẹp name)`);
console.log(`[G3] hàm isFlagName(s): s is FlagName dùng Object.hasOwn: chẩn đoán = ${ma(g3d)}`);
console.log(`[G4] FLAGS[name as FlagName]: chẩn đoán = ${ma(g4d)} (ép kiểu, không kiểm gì)`);
kiem(coMa(g1d, 7053), 'G1: index bằng string phải báo 7053');
kiem(coMa(g2d, 7053), 'G2: name in FLAGS không thu hẹp name, vẫn báo 7053');
kiem(g3d.length === 0, 'G3: hàm kiểm kiểu trả về s is FlagName phải cho index hợp lệ');
kiem(g4d.length === 0, 'G4: as FlagName phải im lặng');
// Lúc chạy: in đi theo chuỗi prototype, Object.hasOwn thì không; đổi tên flag thì chuỗi tên cũ từ dữ liệu không còn khớp.
const isFlagNameJs = (obj, s) => Object.hasOwn(obj, s);
const coToString = 'toString' in FLAGS_JS;
const hasOwnToString = isFlagNameJs(FLAGS_JS, 'toString');
const DOI_TEN_JS = { checkout_v3: FLAGS_JS.checkout_v2 };
const tenCu = isFlagNameJs(DOI_TEN_JS, 'checkout_v2');
console.log(`[G5] chạy: 'toString' in FLAGS = ${coToString}; Object.hasOwn(FLAGS, 'toString') = ${hasOwnToString}; sau khi đổi tên thành checkout_v3, Object.hasOwn(FLAGS, 'checkout_v2') = ${tenCu}`);
kiem(coToString === true, "G5: 'toString' in object thường phải là true (đi theo chuỗi prototype)");
kiem(hasOwnToString === false, 'G5: Object.hasOwn không tính thuộc tính kế thừa');
kiem(tenCu === false, 'G5: tên cũ đến từ dữ liệu không còn khớp sau khi đổi tên, chỉ lộ ra lúc chạy');

// ---------- H. isolatedDeclarations ----------
console.log('--- H. Bật isolatedDeclarations (cùng declaration) ---');
const ISO = { isolatedDeclarations: true, declaration: true, noEmit: false, emitDeclarationOnly: true };
const H_FLAGS = `{${MUC}}`;
const h1 = cd(`${KIEU_CFG}\nexport const FLAGS = ${H_FLAGS} as const satisfies Record<string, FlagConfig>;\nexport type FlagName = keyof typeof FLAGS;\nexport const isOn = (name: FlagName) => FLAGS[name].rollout > 0;`, ISO);
const h2 = cd(`${KIEU_CFG}\nexport const FLAGS = ${H_FLAGS} as const satisfies Record<string, FlagConfig>;\nexport type FlagName = keyof typeof FLAGS;\nexport const isOn = (name: FlagName): boolean => FLAGS[name].rollout > 0;`, ISO);
const h3 = cd(`${KIEU_CFG}\nconst FLAGS = ${H_FLAGS} as const satisfies Record<string, FlagConfig>;\nexport type FlagName = keyof typeof FLAGS;\nexport const isOn = (name: FlagName): boolean => FLAGS[name].rollout > 0;`, ISO);
const TACH = (muc) => `${KIEU_CFG}\nexport const FLAGS = ${muc} as const;\nFLAGS satisfies Record<string, FlagConfig>;\nexport type FlagName = keyof typeof FLAGS;\nexport const isOn = (name: FlagName): boolean => FLAGS[name].rollout > 0;`;
const h4 = cd(TACH(H_FLAGS), ISO);
const h5 = cd(TACH(`{\n  search_ai: { rollout: 10, killSwitch: true },\n}`), ISO);
const h6 = cd(TACH(`{\n  search_ai: { owner: 'x', rollout: 10, killSwitch: true, rollot: 10 },\n}`), ISO);
const h7 = cd(`${KIEU_CFG}\nexport const FLAGS: Record<string, FlagConfig> = ${H_FLAGS};\nexport const isOn = (name: string): boolean => (FLAGS[name]?.rollout ?? 0) > 0;`, ISO);
console.log(`[H1] export const FLAGS = { … } as const satisfies …, isOn không khai kiểu trả về: ${ma(h1)}`);
console.log(`[H2] như H1 nhưng isOn(): boolean: ${ma(h2)}`);
console.log(`[H3] FLAGS không export, vẫn export type FlagName = keyof typeof FLAGS: ${ma(h3)}`);
console.log(`[H4] tách: export const FLAGS = { … } as const; rồi câu lệnh FLAGS satisfies Record<string, FlagConfig>: ${ma(h4)}`);
console.log(`[H5] cách tách, search_ai thiếu owner: ${ma(h5)}; [H6] cách tách, trường thừa rollot: ${ma(h6)} (mất kiểm thuộc tính thừa)`);
console.log(`[H7] chú thích Record<string, FlagConfig> và isOn(name: string): boolean: ${ma(h7)}`);
kiem(coMa(h1, 9010) && coMa(h1, 9007), 'H1: isolatedDeclarations phải báo 9010 (biến) và 9007 (hàm)');
kiem(coMa(h2, 9010) && !coMa(h2, 9007), 'H2: khai kiểu trả về thì hết 9007, còn 9010');
kiem(coMa(h3, 9010), 'H3: FlagName tham chiếu typeof FLAGS nên FLAGS vẫn phải emit, báo 9010');
kiem(h4.length === 0, 'H4: tách as const và câu lệnh satisfies phải qua isolatedDeclarations');
kiem(coMa(h5, 1360), 'H5: câu lệnh satisfies riêng vẫn bắt thiếu trường (1360)');
kiem(h6.length === 0, 'H6: câu lệnh satisfies riêng không còn kiểm thuộc tính thừa');
kiem(h7.length === 0, 'H7: chú thích kiểu qua isolatedDeclarations');

// ---------- I. Editor: language service (cùng API tsserver dùng) trên cấu hình 300 mục ----------
console.log('--- I. Language service: hover và gợi ý trên cấu hình 300 mục ---');
function dichVuNgonNgu(maNguon) {
  const ten = path.join(THU_MUC, '__ls__.ts').replace(/\\/g, '/');
  const opts = { strict: true, target: ts.ScriptTarget.ES2022, lib: ['lib.es2022.d.ts'], types: [], skipLibCheck: true };
  const host = {
    getScriptFileNames: () => [ten],
    getScriptVersion: () => '1',
    getScriptSnapshot: (f) => {
      if (f.replace(/\\/g, '/') === ten) return ts.ScriptSnapshot.fromString(maNguon);
      return ts.sys.fileExists(f) ? ts.ScriptSnapshot.fromString(ts.sys.readFile(f)) : undefined;
    },
    getCurrentDirectory: () => THU_MUC,
    getCompilationSettings: () => opts,
    getDefaultLibFileName: (o) => ts.getDefaultLibFilePath(o),
    fileExists: (f) => f.replace(/\\/g, '/') === ten || ts.sys.fileExists(f),
    readFile: (f) => (f.replace(/\\/g, '/') === ten ? maNguon : ts.sys.readFile(f)),
  };
  return { svc: ts.createLanguageService(host, ts.createDocumentRegistry()), ten };
}
const hover = (svc, ten, src, moc, maxLen) =>
  ts.displayPartsToString(svc.getQuickInfoAtPosition(ten, src.indexOf(moc) + 1, maxLen).displayParts);
const DUOI_LS = `\nexport const isOn = (name: FlagName): boolean => FLAGS[name].rollout > 0;\nexport const x = FLAGS.flag_1;\n`;
const srcA = `${KIEU_CFG}\nexport type FlagName = string;\nexport const FLAGS: Record<string, FlagConfig> = {\n${lon}};${DUOI_LS}`;
const srcC = `${KIEU_CFG}\nexport const FLAGS = {\n${lon}} as const satisfies Record<string, FlagConfig>;\nexport type FlagName = keyof typeof FLAGS;${DUOI_LS}`;
const lsA = dichVuNgonNgu(srcA);
const lsC = dichVuNgonNgu(srcC);
const hA = hover(lsA.svc, lsA.ten, srcA, 'FLAGS.flag_1');
const hC = hover(lsC.svc, lsC.ten, srcC, 'FLAGS.flag_1');
const hCDai = hover(lsC.svc, lsC.ten, srcC, 'FLAGS.flag_1', 1_000_000);
const hTen = hover(lsC.svc, lsC.ten, srcC, 'FlagName =');
const hIsOn = hover(lsC.svc, lsC.ten, srcC, 'isOn =');
const conMore = (s) => (s.match(/\.\.\. (\d+) more \.\.\./) || [])[1];
console.log(`[I1] hover FLAGS, chú thích Record<string>: ${hA.length} ký tự: ${JSON.stringify(hA)}`);
console.log(`[I2] hover FLAGS, as const satisfies: ${hC.length} ký tự, bị cắt "... ${conMore(hC)} more ..."; truyền maximumLength = 1000000: ${hCDai.length} ký tự, vẫn "... ${conMore(hCDai)} more ..."`);
console.log(`[I3] hover FlagName: ${hTen.length} ký tự, bị cắt "... ${conMore(hTen)} more ..."; hover isOn: ${JSON.stringify(hIsOn)}`);
const vtGoiY = (src) => src.indexOf('FLAGS.flag_1') + 'FLAGS.'.length;
const tGoiY = (ls, src) => {
  const t0 = performance.now();
  const kq = ls.svc.getCompletionsAtPosition(ls.ten, vtGoiY(src), {});
  return { soMuc: kq ? kq.entries.filter((e) => e.name.startsWith('flag_')).length : 0, ms: performance.now() - t0 };
};
const gA = tGoiY(lsA, srcA);
const gC = tGoiY(lsC, srcC);
console.log(`[I4] gợi ý sau "FLAGS.": chú thích Record<string> ${gA.soMuc} tên flag; as const satisfies ${gC.soMuc} tên flag (${gC.ms.toFixed(0)} ms, chỉ tham khảo)`);
kiem(!/more/.test(hA) && hA.includes('Record<string, FlagConfig>'), 'I1: hover bản chú thích kiểu phải là tên kiểu gọn');
kiem(conMore(hC) !== undefined && conMore(hCDai) !== undefined, 'I2: hover FLAGS của bản as const satisfies phải bị cắt "... N more ...", kể cả khi tăng maximumLength');
kiem(conMore(hTen) !== undefined, 'I3: hover FlagName (union 300 literal) phải bị cắt');
kiem(hIsOn.includes('(name: FlagName) => boolean'), 'I3: hover isOn phải hiện tên kiểu FlagName, không bung union');
kiem(gA.soMuc === 0 && gC.soMuc === N, 'I4: chỉ bản as const satisfies gợi ý đủ 300 tên flag');

// ---------- J. Ràng buộc giá trị: tầng kiểu không kiểm, schema chạy trong test thì kiểm ----------
console.log('--- J. Ràng buộc giá trị (rollout 0–100, expires dạng YYYY-MM-DD) ---');
const MUC_SAI_GIA_TRI = `{\n  checkout_v2: { owner: 'team-payments', rollout: 150, killSwitch: false },\n  search_ai: { owner: 'team-search', rollout: 10, killSwitch: true, expires: 'tomorrow' },\n}`;
const j1 = cd(`${KIEU}\nexport const FLAGS = ${MUC_SAI_GIA_TRI} as const satisfies Record<string, FlagConfig>;`);
console.log(`[J1] as const satisfies với rollout: 150 và expires: 'tomorrow': chẩn đoán = ${ma(j1)}`);
kiem(j1.length === 0, 'J1: tầng kiểu không bắt rollout: 150 hay expires sai định dạng');
const FlagSchemaChat = z.object({
  owner: z.string(),
  rollout: z.int().min(0).max(100),
  killSwitch: z.boolean(),
  expires: z.iso.date().optional(),
});
const FLAGS_SAI = {
  checkout_v2: { owner: 'team-payments', rollout: 150, killSwitch: false },
  search_ai: { owner: 'team-search', rollout: 10, killSwitch: true, expires: 'tomorrow' },
};
const j2 = z.record(z.string(), FlagSchemaChat).safeParse(FLAGS_SAI);
const j2Issues = j2.success ? [] : j2.error.issues.map((i) => `${JSON.stringify(i.path)} ${i.code}`);
console.log(`[J2] schema Zod (rollout z.int().min(0).max(100), expires z.iso.date()) chạy trên chính FLAGS: success = ${j2.success}; issues = ${j2Issues.join('; ')}`);
kiem(!j2.success && j2Issues.some((s) => s.startsWith('["checkout_v2","rollout"]')) && j2Issues.some((s) => s.startsWith('["search_ai","expires"]')), 'J2: schema phải báo rollout ngoài 0–100 và expires sai định dạng');
const j3 = z.record(z.string(), FlagSchemaChat).safeParse({ checkout_v2: { owner: 'x', rollout: 50, killSwitch: false, expires: '2027-01-01' } });
console.log(`[J3] cùng schema, rollout 50 và expires '2027-01-01': success = ${j3.success}`);
kiem(j3.success, 'J3: giá trị hợp lệ phải qua schema');

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log(`✓ Repro js-28 đạt kỳ vọng (Node ${process.version}, TypeScript ${ts.version}): chú thích Record<string> bắt thiếu trường nhưng không bắt sai tên flag và mất literal; as che lỗi thiếu trường khi kiểu đích có khóa cụ thể; as const satisfies bắt thiếu trường, trường thừa, sai tên flag, báo 3 lỗi khi đổi tên và giữ literal; satisfies bị xóa khỏi JS; cấu hình 300 mục với satisfies tạo nhiều kiểu hơn; cấu hình từ server chỉ bắt được bằng schema lúc chạy; Object.freeze chỉ đóng băng tầng ngoài; chuỗi tên flag động cần hàm kiểm kiểu dùng Object.hasOwn; isolatedDeclarations báo 9010 với as const satisfies`);
