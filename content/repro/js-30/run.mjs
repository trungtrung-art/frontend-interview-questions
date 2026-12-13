// Repro js-30: API client sinh kiểu response từ map route làm typecheck chậm dần khi thêm route.
// Đo bằng TypeScript compiler API của repo, dùng bộ đếm tất định (Instantiations, Types,
// Assignability cache size, chính là các dòng `tsc --extendedDiagnostics` in ra), không dựa vào giờ máy.
//   A. Thiết kế "union + Extract" so với "bảng tra interface" khi số route tăng 50 -> 100 -> 200.
//   B. Khoanh vùng: phần nào của kiểu tốn công (Extract trên union, hay phân tích tham số path).
//   C. Intersection so với interface khi gán vào kiểu đích.
//   D. Conditional type viết inline so với đặt tên alias (biến thể của ví dụ Naming Complex Types trong wiki).
//   E. skipLibCheck khi kiểu nằm trong file .d.ts sinh ra.
//   F. CLI: tsc --extendedDiagnostics in đúng các con số trên, --generateTrace tạo trace.json và types.json,
//      sự kiện check trong trace dồn vào file chứa chỗ gọi (số sự kiện phụ thuộc giờ máy vì trace chỉ ghi sự kiện đủ lâu).
//   G. Không sửa được generator: dựng bảng tra từ union bằng key remapping, để nguyên alias hay gói vào interface.
//   H. Phía editor: số instantiation của completion và chẩn đoán trong language service ngay sau một lần gõ.
// Chạy: cd content/repro/js-30 && node run.mjs  (thoát 0 nếu đúng kỳ vọng, 1 nếu sai)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const TSC = require.resolve('typescript/lib/tsc.js');
const THU_MUC = path.dirname(fileURLToPath(import.meta.url));

const loi = [];
const kiem = (dk, lyDo) => {
  if (!dk) loi.push(lyDo);
};

console.log(`Node ${process.version}, TypeScript ${ts.version}`);

const OPTIONS = {
  strict: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  lib: ['lib.es2022.d.ts'],
  types: [],
  noEmit: true,
};

const chuan = (f) => f.replace(/\\/g, '/');

// Kiểm kiểu một project ảo (không ghi file). `files`: { 'ten.ts': nguon }.
// Trả về chẩn đoán, bộ đếm của Program và kiểu của các biến có tên trong `bien`.
function kiemKieu(files, them = {}, bien = []) {
  const options = { ...OPTIONS, ...them };
  const ao = new Map(Object.entries(files).map(([k, v]) => [chuan(path.join(THU_MUC, '__ao__', k)), v]));
  const host = ts.createCompilerHost(options);
  const goc = host.getSourceFile.bind(host);
  host.getSourceFile = (f, lang, ...r) =>
    ao.has(chuan(f)) ? ts.createSourceFile(f, ao.get(chuan(f)), lang, true) : goc(f, lang, ...r);
  const goc2 = host.fileExists.bind(host);
  host.fileExists = (f) => ao.has(chuan(f)) || goc2(f);
  const goc3 = host.readFile.bind(host);
  host.readFile = (f) => (ao.has(chuan(f)) ? ao.get(chuan(f)) : goc3(f));
  const t0 = performance.now();
  const program = ts.createProgram([...ao.keys()], options, host);
  const chanDoan = ts.getPreEmitDiagnostics(program).filter((d) => d.file && ao.has(chuan(d.file.fileName)));
  const ms = performance.now() - t0;
  const kieu = {};
  if (bien.length) {
    const checker = program.getTypeChecker();
    for (const sf of program.getSourceFiles()) {
      if (!ao.has(chuan(sf.fileName))) continue;
      const duyet = (node) => {
        if (ts.isVariableDeclaration(node) && bien.includes(node.name.getText(sf))) {
          kieu[node.name.getText(sf)] = checker.typeToString(
            checker.getTypeAtLocation(node.name),
            undefined,
            ts.TypeFormatFlags.NoTruncation,
          );
        }
        ts.forEachChild(node, duyet);
      };
      duyet(sf);
    }
  }
  return {
    ma: chanDoan.map((d) => d.code),
    inst: program.getInstantiationCount(),
    types: program.getTypeCount(),
    assignable: program.getRelationCacheSizes().assignable,
    ms,
    kieu,
  };
}

// ---------- Mã nguồn sinh ra ----------
const META = `interface Meta { requestId: string; tookMs: number }\n`;
const PARAMS = `type ParamNames<P> = P extends \`\${string}:\${infer Name}/\${infer Rest}\` ? Name | ParamNames<\`/\${Rest}\`> : P extends \`\${string}:\${infer Name}\` ? Name : never;
type Params<P> = { [K in ParamNames<P>]: string };
`;
const duongDan = (i) => `/r${i}/:id/items/:itemId`;

// Thiết kế 1: mỗi route là một phần tử của union, lời gọi tìm route bằng Extract.
function unionRoutes(n) {
  let s = META + 'type Routes =\n';
  for (let i = 0; i < n; i++) s += `  | { method: 'GET'; path: '${duongDan(i)}'; res: { id: string; v${i}: number } }\n`;
  return s + ';\n';
}
const KHAI_BAO_UNION = `type RouteOf<M, P> = Extract<Routes, { method: M; path: P }>;
type ResponseOf<M, P> = RouteOf<M, P> extends { res: infer R } ? R & Meta : never;
declare const api: {
  request<M extends Routes['method'], P extends Extract<Routes, { method: M }>['path']>(m: M, p: P, params: Params<P>): Promise<ResponseOf<M, P>>;
};
`;
const kieuUnion = (n) => unionRoutes(n) + PARAMS + KHAI_BAO_UNION;

// Thiết kế 2: cùng dữ liệu, generator sinh thẳng bảng tra interface theo method rồi path.
function kieuBang(n) {
  let s = META + 'interface GetRoutes {\n';
  for (let i = 0; i < n; i++) s += `  '${duongDan(i)}': { res: { id: string; v${i}: number } };\n`;
  s += '}\ninterface RouteTable { GET: GetRoutes }\n';
  return (
    s +
    PARAMS +
    `declare const api: {
  request<M extends keyof RouteTable, P extends keyof RouteTable[M] & string>(m: M, p: P, params: Params<P>): Promise<RouteTable[M][P] extends { res: infer R } ? R & Meta : never>;
};
`
  );
}
function loiGoi(n) {
  let s = '';
  for (let i = 0; i < n; i++) s += `export const c${i} = api.request('GET', '${duongDan(i)}', { id: '1', itemId: '2' });\n`;
  return s;
}

// ---------- A. Tăng trưởng theo số route ----------
console.log('--- A. Bộ đếm khi số route tăng (mỗi route một chỗ gọi) ---');
const CO = [50, 100, 200];
const A = { union: {}, bang: {} };
for (const n of CO) {
  A.union[n] = kiemKieu({ 'client.ts': kieuUnion(n) + loiGoi(n) }, {}, ['c0']);
  A.bang[n] = kiemKieu({ 'client.ts': kieuBang(n) + loiGoi(n) }, {}, ['c0']);
  const u = A.union[n];
  const b = A.bang[n];
  console.log(
    `[A] ${n} route: union+Extract Instantiations = ${u.inst}, Assignability = ${u.assignable}, Types = ${u.types} | bảng tra Instantiations = ${b.inst}, Assignability = ${b.assignable}, Types = ${b.types}`,
  );
  kiem(u.ma.length === 0 && b.ma.length === 0, `A ${n}: không được có lỗi kiểu, union ${u.ma}, bảng ${b.ma}`);
}
const tang = (o, a, b) => (o[b].inst - o[a].inst) / (b - a);
const uTang1 = tang(A.union, 50, 100);
const uTang2 = tang(A.union, 100, 200);
const bTang1 = tang(A.bang, 50, 100);
const bTang2 = tang(A.bang, 100, 200);
console.log(
  `[A] Instantiations thêm cho mỗi route: union+Extract ${uTang1.toFixed(0)} (50->100) rồi ${uTang2.toFixed(0)} (100->200); bảng tra ${bTang1.toFixed(0)} rồi ${bTang2.toFixed(0)}`,
);
console.log(
  `[A] Tỉ lệ khi gấp đôi route 100->200: union+Extract Instantiations x${(A.union[200].inst / A.union[100].inst).toFixed(2)}, Assignability x${(A.union[200].assignable / A.union[100].assignable).toFixed(2)}; bảng tra Instantiations x${(A.bang[200].inst / A.bang[100].inst).toFixed(2)}`,
);
console.log(`[A] 200 route: union+Extract gấp ${(A.union[200].inst / A.bang[200].inst).toFixed(1)} lần bảng tra về Instantiations`);
console.log(`[A] Kiểu của c0: union+Extract = ${A.union[50].kieu.c0} | bảng tra = ${A.bang[50].kieu.c0}`);
kiem(uTang2 > 1.5 * uTang1, `A: chi phí thêm mỗi route của union+Extract phải tăng dần (bậc hai), được ${uTang1} rồi ${uTang2}`);
kiem(A.union[200].inst / A.union[100].inst > 3, 'A: gấp đôi route phải làm Instantiations của union+Extract tăng hơn 3 lần');
kiem(A.union[200].assignable / A.union[100].assignable > 3, 'A: gấp đôi route phải làm Assignability của union+Extract tăng hơn 3 lần');
kiem(Math.abs(bTang2 - bTang1) <= 0.1 * bTang1, `A: chi phí thêm mỗi route của bảng tra phải gần như không đổi (tuyến tính), được ${bTang1} và ${bTang2}`);
kiem(A.union[200].inst > 20 * A.bang[200].inst, 'A: ở 200 route union+Extract phải tốn Instantiations hơn 20 lần bảng tra');
kiem(
  A.union[50].kieu.c0 === A.bang[50].kieu.c0 && /v0: number/.test(A.union[50].kieu.c0 ?? ''),
  `A: hai thiết kế phải cho cùng kiểu response, được ${A.union[50].kieu.c0} và ${A.bang[50].kieu.c0}`,
);

// Độ chính xác giữ nguyên: gọi thiếu tham số path và gọi route không tồn tại đều bị bắt.
const SAI = `export const thieu = api.request('GET', '${duongDan(0)}', { id: '1' });
export const khongCo = api.request('GET', '/khong-co/:id', { id: '1' });
`;
const saiU = kiemKieu({ 'client.ts': kieuUnion(20) + SAI });
const saiB = kiemKieu({ 'client.ts': kieuBang(20) + SAI });
console.log(`[A] Gọi thiếu itemId và gọi route không tồn tại: union+Extract chẩn đoán = [${saiU.ma}] | bảng tra chẩn đoán = [${saiB.ma}]`);
kiem(saiU.ma.length === 2 && saiB.ma.length === 2, 'A: cả hai thiết kế phải báo đúng 2 lỗi cho 2 lời gọi sai');

// ---------- B. Khoanh vùng ----------
console.log('--- B. Khoanh vùng: bỏ từng phần của kiểu ---');
const chiExtract = (n) =>
  unionRoutes(n) +
  KHAI_BAO_UNION.replace('params: Params<P>', 'params: Record<string, string>') +
  loiGoi(n);
const B = kiemKieu({ 'client.ts': chiExtract(200) });
console.log(
  `[B] 200 route, chỉ giữ Extract trên union (bỏ phân tích tham số path): Instantiations = ${B.inst} (${((100 * B.inst) / A.union[200].inst).toFixed(0)}% của bản đầy đủ)`,
);
console.log(`[B] 200 route, giữ phân tích tham số path nhưng tra bảng (thiết kế 2): Instantiations = ${A.bang[200].inst}`);
kiem(B.ma.length === 0, `B: không được có lỗi, được ${B.ma}`);
kiem(B.inst > 0.85 * A.union[200].inst, 'B: Extract trên union phải chiếm hơn 85% Instantiations của bản đầy đủ');

// ---------- C. Intersection so với interface ----------
console.log('--- C. Gán vào kiểu đích: intersection so với interface ---');
function gan(n, dungInterface) {
  let s = 'interface A { a: string }\ninterface B { b: number }\ninterface C { c: boolean }\n';
  s += dungInterface ? 'interface Target extends A, B, C { d: string }\n' : 'type Target = A & B & C & { d: string };\n';
  for (let i = 0; i < n; i++)
    s += `declare const v${i}: { a: string; b: number; c: boolean; d: string; x${i}: number };\nexport const t${i}: Target = v${i};\n`;
  return s;
}
const C = {};
for (const loai of ['intersection', 'interface']) {
  const r100 = kiemKieu({ 'gan.ts': gan(100, loai === 'interface') });
  const r200 = kiemKieu({ 'gan.ts': gan(200, loai === 'interface') });
  C[loai] = (r200.assignable - r100.assignable) / 100;
  console.log(`[C] ${loai}: mỗi phép gán thêm ${C[loai]} quan hệ vào Assignability cache (100 phép gán ${r100.assignable}, 200 phép gán ${r200.assignable})`);
  kiem(r100.ma.length === 0 && r200.ma.length === 0, `C ${loai}: không được có lỗi`);
}
kiem(C.intersection === 5 && C.interface === 1, `C: intersection 4 thành phần phải tốn 5 quan hệ mỗi phép gán, interface 1, được ${C.intersection} và ${C.interface}`);

// ---------- D. Inline so với alias có tên ----------
// Biến thể của ví dụ Naming Complex Types trong wiki, không phải bản nguyên văn (wiki dùng TypeA<T>, ProcessTypeA<U, T>
// mà không định nghĩa). Như ví dụ wiki, conditional type phụ thuộc cả U và T; có 200 lời gọi foo và 200 phép gán
// SomeType<'k…'> vào SomeType<string> (wiki nói so hai instance của SomeType cũng phải so lại kiểu trả về của foo).
console.log('--- D. Conditional type inline so với alias có tên (biến thể của ví dụ wiki) ---');
const COND = `U extends { kind: 'a'; t: T } ? { a: U; t: T } : U extends { kind: 'b'; t: T } ? { b: U; t: T } : U extends { kind: 'c'; t: T } ? { c: U; t: T } : U`;
function wiki(n, coTen) {
  let s = coTen
    ? `type FooResult<U, T> = ${COND};\ninterface SomeType<T> { foo<U>(x: U): FooResult<U, T> }\n`
    : `interface SomeType<T> { foo<U>(x: U): ${COND} }\n`;
  for (let i = 0; i < n; i++)
    s += `declare const a${i}: SomeType<'k${i}'>;\nexport const b${i}: SomeType<string> = a${i};\nexport const f${i} = a${i}.foo({ kind: 'b' as const, t: 'k${i}' as const });\n`;
  return s;
}
const Dinl = kiemKieu({ 'wiki.ts': wiki(200, false) });
const Dten = kiemKieu({ 'wiki.ts': wiki(200, true) });
console.log(
  `[D] 200 lời gọi foo và 200 phép gán giữa hai instance SomeType: inline Instantiations = ${Dinl.inst}, Assignability = ${Dinl.assignable}; alias có tên Instantiations = ${Dten.inst} (+${((100 * Dten.inst) / Dinl.inst - 100).toFixed(0)}%), Assignability = ${Dten.assignable}`,
);
kiem(Dinl.ma.length === 0 && Dten.ma.length === 0, `D: không được có lỗi, được ${Dinl.ma} và ${Dten.ma}`);
kiem(Dten.inst >= Dinl.inst, 'D: với biến thể này đặt tên alias không được làm giảm Instantiations');

// ---------- E. skipLibCheck ----------
console.log('--- E. Kiểu nằm trong client.d.ts sinh ra, chỗ gọi nằm trong app.ts ---');
const E = {};
for (const skip of [false, true]) {
  const coGoi = kiemKieu({ 'client.d.ts': kieuUnion(100), 'app.ts': loiGoi(100) }, { skipLibCheck: skip });
  const khongGoi = kiemKieu({ 'client.d.ts': kieuUnion(100), 'app.ts': 'export {};\n' }, { skipLibCheck: skip });
  E[skip] = coGoi;
  console.log(`[E] skipLibCheck ${skip}: có 100 chỗ gọi Instantiations = ${coGoi.inst}; không chỗ gọi Instantiations = ${khongGoi.inst}`);
  kiem(coGoi.ma.length === 0, `E: không được có lỗi, được ${coGoi.ma}`);
  if (skip) kiem(khongGoi.inst === 0, 'E: skipLibCheck true và không chỗ gọi thì không có Instantiations nào');
}
const giam = 1 - E.true.inst / E.false.inst;
console.log(`[E] skipLibCheck chỉ giảm ${(100 * giam).toFixed(1)}% Instantiations khi có chỗ gọi`);
kiem(giam < 0.05, 'E: skipLibCheck phải giảm dưới 5% vì chi phí nằm ở chỗ gọi trong file .ts');

// ---------- F. CLI ----------
console.log('--- F. tsc --extendedDiagnostics và --generateTrace trên thư mục tạm ---');
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'repro-js-30-'));
try {
  fs.writeFileSync(path.join(tam, 'client.ts'), kieuUnion(100) + loiGoi(100));
  fs.writeFileSync(
    path.join(tam, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: { strict: true, target: 'ES2022', module: 'ESNext', lib: ['ES2022'], types: [], noEmit: true },
      files: ['client.ts'],
    }),
  );
  const chay = spawnSync(process.execPath, [TSC, '-p', tam, '--extendedDiagnostics'], { encoding: 'utf8' });
  const doc = (nhan) => Number((chay.stdout.match(new RegExp(`^${nhan}:\\s+(\\d+)`, 'm')) ?? [])[1]);
  const cli = { inst: doc('Instantiations'), types: doc('Types'), assignable: doc('Assignability cache size') };
  const dongCheck = (chay.stdout.match(/^Check time:.*$/m) ?? ['(không thấy)'])[0];
  console.log(`[F] --extendedDiagnostics: Instantiations = ${cli.inst}, Types = ${cli.types}, Assignability cache size = ${cli.assignable}; ${dongCheck.replace(/\s+/g, ' ')} (giờ máy, chỉ để tham khảo)`);
  kiem(chay.status === 0, `F: tsc phải thoát 0, được ${chay.status}: ${chay.stderr}`);
  kiem(
    cli.inst === A.union[100].inst && cli.types === A.union[100].types && cli.assignable === A.union[100].assignable,
    `F: số CLI phải trùng số đo qua API (${A.union[100].inst}, ${A.union[100].types}, ${A.union[100].assignable})`,
  );
  // Trace: tách kiểu (client.ts, 200 route) và chỗ gọi (app.ts) để xem điểm nóng nằm ở file nào.
  const tam2 = path.join(tam, 'tach');
  fs.mkdirSync(tam2);
  fs.writeFileSync(path.join(tam2, 'client.ts'), kieuUnion(200).replace('declare const api', 'export declare const api'));
  fs.writeFileSync(path.join(tam2, 'app.ts'), `import { api } from './client';\n` + loiGoi(200));
  fs.writeFileSync(
    path.join(tam2, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'bundler',
        lib: ['ES2022'],
        types: [],
        noEmit: true,
      },
      files: ['client.ts', 'app.ts'],
    }),
  );
  const thuMucTrace = path.join(tam2, 'trace');
  const chay2 = spawnSync(process.execPath, [TSC, '-p', tam2, '--generateTrace', thuMucTrace], { encoding: 'utf8' });
  const tep = fs.existsSync(thuMucTrace) ? fs.readdirSync(thuMucTrace).sort() : [];
  let suKienCheck = [];
  if (tep.includes('trace.json')) {
    suKienCheck = JSON.parse(fs.readFileSync(path.join(thuMucTrace, 'trace.json'), 'utf8'))
      .filter((e) => e.cat === 'check' && e.ph === 'X' && e.args?.path)
      .sort((a, b) => b.dur - a.dur);
  }
  const demFile = (ten) => suKienCheck.filter((e) => e.args.path.endsWith(ten)).length;
  const top5 = suKienCheck.slice(0, 5).map((e) => `${e.name}@${path.basename(e.args.path)}`);
  console.log(
    `[F] --generateTrace tạo: ${tep.join(', ')}; sự kiện nhóm check: app.ts ${demFile('app.ts')}, client.ts ${demFile('client.ts')}; 5 sự kiện lâu nhất: ${top5.join(', ')}`,
  );
  console.log(`[F] tsc --generateTrace thoát ${chay2.status}${chay2.status ? ': ' + chay2.stdout + chay2.stderr : ''}`);
  kiem(chay2.status === 0 && tep.includes('trace.json') && tep.includes('types.json'), 'F: --generateTrace phải tạo trace.json và types.json');
  kiem(
    demFile('app.ts') >= 10 && demFile('app.ts') >= 10 * demFile('client.ts'),
    'F: sự kiện check trong trace phải dồn vào app.ts (chỗ gọi), ít nhất 10 lần số sự kiện ở client.ts (nơi định nghĩa kiểu)',
  );
} finally {
  fs.rmSync(tam, { recursive: true, force: true });
}

// ---------- G. Không sửa được generator: dựng bảng tra một lần từ union bằng key remapping ----------
console.log('--- G. Chỉ có union Routes: dựng bảng tra từ union bằng mapped type với key remapping (as) ---');
const TAI_REMAP = `declare const api: {
  request<M extends keyof RouteTable, P extends keyof RouteTable[M] & string>(m: M, p: P, params: Params<P>): Promise<RouteTable[M][P] extends { res: infer R } ? R & Meta : never>;
};
`;
const REMAP = {
  alias: `type ByPath = { [R in Routes as R['path']]: R };\ninterface RouteTable { GET: ByPath }\n`,
  interface: `type ByPath = { [R in Routes as R['path']]: R };\ninterface GetRoutes extends ByPath {}\ninterface RouteTable { GET: GetRoutes }\n`,
};
const G = {};
for (const [ten, dinhNghia] of Object.entries(REMAP)) {
  const kieu = (n) => unionRoutes(n) + PARAMS + dinhNghia + TAI_REMAP;
  const r = {};
  for (const n of CO) r[n] = kiemKieu({ 'client.ts': kieu(n) + loiGoi(n) }, {}, ['c0']);
  const t1 = tang(r, 50, 100);
  const t2 = tang(r, 100, 200);
  const sai = kiemKieu({ 'client.ts': kieu(20) + SAI });
  G[ten] = { r, t1, t2 };
  console.log(
    `[G] ${ten === 'alias' ? 'mapped type để nguyên là alias' : 'mapped type gói vào interface extends'}: Instantiations 50/100/200 route = ${r[50].inst}/${r[100].inst}/${r[200].inst}, thêm mỗi route ${t1.toFixed(0)} rồi ${t2.toFixed(0)}; kiểu c0 = ${r[50].kieu.c0}; lời gọi sai = [${sai.ma}]`,
  );
  kiem(CO.every((n) => r[n].ma.length === 0), `G ${ten}: lời gọi đúng không được có lỗi`);
  kiem(r[50].kieu.c0 === A.bang[50].kieu.c0, `G ${ten}: kiểu c0 phải giống bảng tra, được ${r[50].kieu.c0}`);
  kiem(sai.ma.length === 2, `G ${ten}: phải báo đúng 2 lỗi cho 2 lời gọi sai, được ${sai.ma}`);
}
console.log(`[G] 200 route: gói vào interface ${G.interface.r[200].inst} so với bảng tra do generator sinh ${A.bang[200].inst} Instantiations`);
kiem(G.alias.t2 > 1.5 * G.alias.t1, 'G: mapped type để nguyên là alias vẫn phải tăng bậc hai');
kiem(Math.abs(G.interface.t2 - G.interface.t1) <= 0.1 * G.interface.t1, 'G: mapped type gói vào interface phải tăng tuyến tính');
kiem(G.interface.r[200].inst < 2 * A.bang[200].inst, 'G: ở 200 route bản gói interface phải tốn chưa tới 2 lần bảng tra do generator sinh');

// ---------- H. Phía editor: language service ngay sau một lần gõ ----------
// Sau mỗi lần sửa, editor hỏi language service. Đo số instantiation của yêu cầu completion tại đối số path
// của một lời gọi đang gõ dở, rồi của yêu cầu chẩn đoán ngữ nghĩa cho cả file, ngay sau lần sửa đó.
console.log('--- H. Language service: completion và chẩn đoán ngay sau một lần gõ (200 route, 200 chỗ gọi) ---');
function editor(kieu, n) {
  const ten = chuan(path.join(THU_MUC, '__ao__', 'app.ts'));
  let noiDung = kieu + loiGoi(n);
  let phienBan = 0;
  const host = {
    getScriptFileNames: () => [ten],
    getScriptVersion: (f) => (chuan(f) === ten ? String(phienBan) : '0'),
    getScriptSnapshot: (f) => {
      if (chuan(f) === ten) return ts.ScriptSnapshot.fromString(noiDung);
      return ts.sys.fileExists(f) ? ts.ScriptSnapshot.fromString(ts.sys.readFile(f)) : undefined;
    },
    getCurrentDirectory: () => path.join(THU_MUC, '__ao__'),
    getCompilationSettings: () => OPTIONS,
    getDefaultLibFileName: (o) => ts.getDefaultLibFilePath(o),
    fileExists: (f) => chuan(f) === ten || ts.sys.fileExists(f),
    readFile: (f) => (chuan(f) === ten ? noiDung : ts.sys.readFile(f)),
  };
  const ls = ts.createLanguageService(host, ts.createDocumentRegistry());
  ls.getSemanticDiagnostics(ten);
  noiDung += `export const moi = api.request('GET', '`;
  phienBan++;
  const goiY = ls.getCompletionsAtPosition(ten, noiDung.length, {});
  const completion = ls.getProgram().getInstantiationCount();
  ls.getSemanticDiagnostics(ten);
  const chanDoan = ls.getProgram().getInstantiationCount();
  ls.dispose();
  return { soGoiY: goiY?.entries.length ?? 0, completion, chanDoan };
}
const Hu = editor(kieuUnion(200), 200);
const Hb = editor(kieuBang(200), 200);
console.log(
  `[H] union+Extract: ${Hu.soGoiY} gợi ý, completion ${Hu.completion} Instantiations, chẩn đoán cả file sau đó ${Hu.chanDoan} | bảng tra: ${Hb.soGoiY} gợi ý, completion ${Hb.completion}, chẩn đoán ${Hb.chanDoan}`,
);
kiem(Hu.soGoiY === 200 && Hb.soGoiY === 200, 'H: cả hai thiết kế phải gợi ý đủ 200 path');
kiem(Hu.completion > 20 * Hb.completion, 'H: completion của union+Extract phải tốn hơn 20 lần bảng tra');
kiem(Hu.chanDoan > 20 * Hb.chanDoan, 'H: chẩn đoán sau lần gõ của union+Extract phải tốn hơn 20 lần bảng tra');

// ---------- Giờ máy, chỉ để tham khảo ----------
console.log(
  `[Giờ máy] 200 route: union+Extract ${A.union[200].ms.toFixed(0)} ms, bảng tra ${A.bang[200].ms.toFixed(0)} ms (gồm cả tạo Program và đọc lib, không dùng để kết luận)`,
);

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log(
  `✓ Repro js-30 đạt kỳ vọng (Node ${process.version}, TypeScript ${ts.version}): union+Extract tăng bậc hai theo số route còn bảng tra tăng tuyến tính với cùng kiểu response và cùng lỗi bắt được; Extract trên union chiếm phần lớn chi phí; intersection tốn 5 quan hệ mỗi phép gán so với 1 của interface; đặt tên alias không làm giảm Instantiations ở biến thể ví dụ wiki; bảng tra dựng từ union bằng key remapping chỉ tuyến tính khi gói vào interface; completion và chẩn đoán trong language service cũng tốn hơn 20 lần với union+Extract; skipLibCheck gần như không giúp vì chi phí nằm ở chỗ gọi; số của tsc --extendedDiagnostics trùng số đo qua API; trace của --generateTrace dồn sự kiện check vào file chứa chỗ gọi`,
);
