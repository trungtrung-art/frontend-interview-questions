// Repro js-25: `as` không kiểm tra gì lúc chạy; validate response bằng schema (Zod 4) bắt được trường
// đổi thành null, kèm cái giá về kích thước bundle và thời gian parse.
// Chạy: cd content/repro/js-25 && node run.mjs  (thoát 0 nếu đúng kỳ vọng, 1 nếu sai)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import * as z from 'zod';
import * as zm from 'zod/mini';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const THU_MUC = path.dirname(fileURLToPath(import.meta.url));

const loi = [];
const kiem = (dk, lyDo) => {
  if (!dk) loi.push(lyDo);
};

const zodVersion = JSON.parse(fs.readFileSync(require.resolve('zod/package.json'), 'utf8')).version;
console.log(`Node ${process.version}, TypeScript ${ts.version}, Zod ${zodVersion}`);

// ---------- A. Kiểm kiểu bằng TypeScript: `as` qua mặt trình biên dịch ----------
console.log('--- A. TypeScript: as và type predicate không sinh kiểm tra runtime ---');

const KIEU = `
type Customer = { name: string; email: string };
type Order = { id: number; status: 'paid' | 'shipped'; total: number; customer: Customer };
`;

// Kiểm kiểu một đoạn mã ảo, đặt trong thư mục repro để resolve được gói zod của repo.
function chanDoan(maNguon) {
  const ten = path.join(THU_MUC, '__ao__.ts').replace(/\\/g, '/');
  const options = {
    strict: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
    noEmit: true,
    skipLibCheck: true,
    types: [],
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
  return ts
    .getPreEmitDiagnostics(program)
    .filter((d) => d.file && d.file.fileName.replace(/\\/g, '/') === ten)
    .map((d) => d.code);
}

const MA_AS = `${KIEU}
export async function load(res: Response) {
  const orders = (await res.json()) as Order[];
  return orders.map((o) => o.customer.name.toUpperCase());
}`;
const a1 = chanDoan(MA_AS);
console.log(`[A1] (await res.json()) as Order[] rồi đọc o.customer.name: chẩn đoán = [${a1}]`);
kiem(a1.length === 0, 'A1: tsc phải không báo lỗi gì với as Order[]');

const MA_KHONG_AS = `${KIEU}
export async function load(res: Response) {
  const orders: Order[] = await res.json();
  return orders.map((o) => o.customer.name);
}`;
const a2 = chanDoan(MA_KHONG_AS);
const libDom = fs.readFileSync(path.join(path.dirname(require.resolve('typescript')), 'lib.dom.d.ts'), 'utf8');
const jsonAny = /json\(\): Promise<any>;/.test(libDom);
console.log(`[A2] lib.dom.d.ts khai báo Body.json(): Promise<any> = ${jsonAny}; gán thẳng vào Order[] không cần as: chẩn đoán = [${a2}]`);
kiem(jsonAny, 'A2: lib.dom.d.ts phải khai báo json(): Promise<any>');
kiem(a2.length === 0, 'A2: any từ res.json() phải gán được vào Order[] mà không lỗi');

const a3a = chanDoan(`${KIEU}\nexport const o = "abc" as Order;`);
const a3b = chanDoan(`${KIEU}\nexport const o = "abc" as unknown as Order;`);
console.log(`[A3] "abc" as Order: chẩn đoán = [${a3a}]; "abc" as unknown as Order: chẩn đoán = [${a3b}]`);
kiem(a3a.includes(2352), 'A3: as giữa hai kiểu không đủ chồng lấn phải báo 2352');
kiem(a3b.length === 0, 'A3: ép qua unknown phải không còn lỗi');

const ra = ts.transpileModule(
  `${KIEU}\nexport async function load(res: Response) {\n  const orders = (await res.json()) as Order[];\n  return orders;\n}\n`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } },
).outputText;
const dongAs = ra.split('\n').find((d) => d.includes('res.json()')).trim();
console.log(`[A4] JS sinh ra cho dòng có as: ${dongAs}`);
kiem(dongAs === 'const orders = (await res.json());', 'A4: as phải bị xóa hẳn, không sinh kiểm tra nào');
kiem(!ra.includes('Order'), 'A4: JS sinh ra không được còn dấu vết kiểu Order');

const MA_PREDICATE = `${KIEU}
export function isOrder(x: unknown): x is Order {
  return typeof x === 'object' && x !== null && 'id' in x;
}`;
const a5 = chanDoan(MA_PREDICATE);
console.log(`[A5] type predicate chỉ kiểm 'id' in x mà khai x is Order: chẩn đoán = [${a5}]`);
kiem(a5.length === 0, 'A5: tsc không kiểm thân hàm có khớp predicate hay không');

const a6a = chanDoan(`
type Customer = { name: string; email: string };
type Order = { id: number; customer: Customer | null };
export const ten = (o: Order) => o.customer.name;`);
const a6b = chanDoan(`
import * as z from 'zod';
const Order = z.object({ id: z.number(), customer: z.object({ name: z.string() }).nullable() });
type Order = z.infer<typeof Order>;
export const ten = (o: Order) => o.customer.name;`);
const a6c = chanDoan(`
import * as z from 'zod';
const Order = z.object({ id: z.number(), customer: z.object({ name: z.string() }).nullable() });
type Order = z.infer<typeof Order>;
export const ten = (o: Order) => o.customer?.name ?? 'Khách vãng lai';`);
console.log(`[A6] customer: Customer | null rồi đọc o.customer.name: [${a6a}]; kiểu z.infer từ schema .nullable(): [${a6b}]; xử lý null bằng ?. và ??: [${a6c}]`);
kiem(a6a.includes(18047), 'A6: kiểu có | null phải báo 18047 khi đọc thẳng');
kiem(a6b.includes(18047), 'A6: kiểu suy từ schema .nullable() phải báo 18047');
kiem(a6c.length === 0, 'A6: xử lý null rồi thì hết lỗi');

// ---------- B. Chạy thật: response có một đơn customer = null ----------
console.log('--- B. Runtime: dữ liệu thật không khớp kiểu ---');
const SO_DON = 5000;
const VI_TRI_NULL = 4321;
function taoDon(i) {
  return {
    id: i,
    status: i % 2 ? 'paid' : 'shipped',
    total: 100000 + i,
    createdAt: '2026-12-01T10:00:00.000Z',
    customer: i === VI_TRI_NULL ? null : { name: `Khách ${i}`, email: `k${i}@vi.du` },
    items: [1, 2, 3].map((n) => ({ sku: `SKU-${i}-${n}`, qty: n, price: 10000 * n })),
    shippingAddress: { line1: `${i} Lê Lợi`, city: 'Huế', zip: '530000' },
    notes: `ghi chú ${i}`,
  };
}
const payload = Array.from({ length: SO_DON }, (_, i) => taoDon(i));
const body = JSON.stringify(payload);
const data = await new Response(body).json(); // như fetch(): trả về giá trị bất kỳ

let thongBaoLoi = '';
try {
  data.map((o) => o.customer.name.toUpperCase());
} catch (e) {
  thongBaoLoi = `${e.constructor.name}: ${e.message}`;
}
console.log(`[B1] map qua ${SO_DON} đơn, đơn ${VI_TRI_NULL} có customer = null: ${thongBaoLoi}`);
kiem(/^TypeError: .*null.*name/.test(thongBaoLoi), 'B1: phải crash TypeError khi đọc name của null');

const isOrder = (x) => typeof x === 'object' && x !== null && 'id' in x; // y như A5 sau khi xóa kiểu
const quaPredicate = data.filter(isOrder).length;
let loiSauPredicate = '';
try {
  data.filter(isOrder).map((o) => o.customer.name);
} catch (e) {
  loiSauPredicate = e.constructor.name;
}
console.log(`[B2] predicate tự viết cho qua ${quaPredicate}/${SO_DON} đơn, dùng xong vẫn: ${loiSauPredicate}`);
kiem(quaPredicate === SO_DON && loiSauPredicate === 'TypeError', 'B2: predicate nói dối cho qua cả đơn hỏng');

// ---------- C. Validate bằng schema ----------
console.log('--- C. Zod 4: bắt lỗi ở biên, kèm đường dẫn ---');
const Customer = z.object({ name: z.string(), email: z.string() });
const Item = z.object({ sku: z.string(), qty: z.number(), price: z.number() });
const OrderDay = z.object({
  id: z.number(),
  status: z.enum(['paid', 'shipped']),
  total: z.number(),
  createdAt: z.string(),
  customer: Customer,
  items: z.array(Item),
  shippingAddress: z.object({ line1: z.string(), city: z.string(), zip: z.string() }),
  notes: z.string(),
});
const DsDay = z.array(OrderDay);

const r1 = DsDay.safeParse(data);
const issue = r1.success ? null : r1.error.issues[0];
console.log(`[C1] safeParse: success = ${r1.success}, số issue = ${r1.success ? 0 : r1.error.issues.length}, issue đầu: code = ${issue?.code}, path = ${JSON.stringify(issue?.path)}, expected = ${issue?.expected}`);
kiem(!r1.success && r1.error.issues.length === 1, 'C1: phải có đúng 1 issue');
kiem(issue?.code === 'invalid_type' && JSON.stringify(issue?.path) === JSON.stringify([VI_TRI_NULL, 'customer']), 'C1: issue phải chỉ đúng [4321, "customer"]');

let laZodError = false;
try {
  DsDay.parse(data);
} catch (e) {
  laZodError = e instanceof z.ZodError;
}
console.log(`[C2] parse() ném ZodError = ${laZodError}`);
kiem(laZodError, 'C2: parse phải ném ZodError');

const dataHopLe = data.map((o) => (o.customer === null ? { ...o, customer: { name: 'x', email: 'y' } } : o));
const ketQua = DsDay.parse(dataHopLe);
const laBanSao = ketQua !== dataHopLe && ketQua[0] !== dataHopLe[0] && ketQua[0].customer !== dataHopLe[0].customer;
console.log(`[C3] dữ liệu hợp lệ: kết quả là bản sao sâu (mảng, phần tử, object con đều khác tham chiếu) = ${laBanSao}`);
kiem(laBanSao, 'C3: parse phải trả về bản sao sâu');

const OrderDungToi = z.object({
  id: z.number(),
  status: z.enum(['paid', 'shipped']),
  total: z.number(),
  customer: z.object({ name: z.string() }).nullable(),
});
const r4 = z.array(OrderDungToi).parse(data);
const r4Loose = z.array(z.looseObject(OrderDungToi.shape)).parse(data);
console.log(`[C4] schema chỉ gồm trường dùng tới (.nullable() cho customer): qua = true, đơn ${VI_TRI_NULL}.customer = ${r4[VI_TRI_NULL].customer}; trường không khai báo bị bỏ: notes = ${r4[0].notes}, customer.email = ${r4[0].customer.email}; z.looseObject giữ lại: notes = "${r4Loose[0].notes}"`);
kiem(r4[VI_TRI_NULL].customer === null, 'C4: schema nullable phải cho qua null');
kiem(r4[0].notes === undefined && r4[0].customer.email === undefined, 'C4: z.object phải bỏ trường không khai báo');
kiem(r4Loose[0].notes === 'ghi chú 0', 'C4: looseObject phải giữ trường lạ');

const DsMini = zm.array(
  zm.object({
    id: zm.number(),
    status: zm.enum(['paid', 'shipped']),
    total: zm.number(),
    createdAt: zm.string(),
    customer: zm.object({ name: zm.string(), email: zm.string() }),
    items: zm.array(zm.object({ sku: zm.string(), qty: zm.number(), price: zm.number() })),
    shippingAddress: zm.object({ line1: zm.string(), city: zm.string(), zip: zm.string() }),
    notes: zm.string(),
  }),
);
const r5 = DsMini.safeParse(data);
console.log(`[C5] zod/mini cùng schema: success = ${r5.success}, path = ${JSON.stringify(r5.success ? null : r5.error.issues[0].path)}`);
kiem(!r5.success && JSON.stringify(r5.error.issues[0].path) === JSON.stringify([VI_TRI_NULL, 'customer']), 'C5: zod/mini phải bắt cùng lỗi, cùng path');

const DsCompile = z.compile(DsDay);
const r6 = DsCompile.safeParse(data);
const r6ok = DsCompile.safeParse(dataHopLe);
console.log(`[C6] z.compile: dữ liệu hỏng success = ${r6.success}, path = ${JSON.stringify(r6.success ? null : r6.error.issues[0].path)}; dữ liệu hợp lệ success = ${r6ok.success}; validate() trả boolean = ${DsCompile.validate(data)}`);
kiem(!r6.success && JSON.stringify(r6.error.issues[0].path) === JSON.stringify([VI_TRI_NULL, 'customer']), 'C6: bản compile phải báo lỗi giống bản thường');
kiem(r6ok.success && DsCompile.validate(data) === false, 'C6: bản compile cho qua dữ liệu hợp lệ, validate() trả false với dữ liệu hỏng');

// ---------- D. Kích thước bundle: zod so với zod/mini ----------
console.log('--- D. Kích thước bundle (vite build, minify, gzip) ---');
const ENTRY = {
  zod: `import * as z from 'zod';
const S = z.array(z.object({ id: z.number(), status: z.enum(['paid','shipped']), total: z.number(), customer: z.object({ name: z.string() }).nullable() }));
export const kiemDon = (x) => S.safeParse(x);`,
  'zod/mini': `import * as z from 'zod/mini';
const S = z.array(z.object({ id: z.number(), status: z.enum(['paid','shipped']), total: z.number(), customer: z.nullable(z.object({ name: z.string() })) }));
export const kiemDon = (x) => S.safeParse(x);`,
};
const kichThuoc = {};
const { build } = await import('vite');
for (const [ten, ma] of Object.entries(ENTRY)) {
  // Entry ảo trong bộ nhớ, không ghi file; import 'zod' được resolve như thể từ thư mục repro.
  const ID = 'entry-ao.js';
  const out = await build({
    configFile: false,
    logLevel: 'silent',
    root: THU_MUC,
    plugins: [
      {
        name: 'entry-ao',
        enforce: 'pre',
        resolveId(src, importer) {
          if (src === ID || src.replace(/\\/g, '/').endsWith('/' + ID)) return '\0' + ID;
          if (importer === '\0' + ID) return this.resolve(src, path.join(THU_MUC, 'run.mjs'), { skipSelf: true });
          return null;
        },
        load(id) {
          return id === '\0' + ID ? ma : null;
        },
      },
    ],
    build: {
      write: false,
      minify: true,
      lib: { entry: ID, formats: ['es'], fileName: 'out' },
    },
  });
  const outputs = (Array.isArray(out) ? out : [out]).flatMap((o) => o.output);
  const code = outputs.filter((o) => o.type === 'chunk').map((o) => o.code).join('\n');
  kichThuoc[ten] = { min: Buffer.byteLength(code), gzip: zlib.gzipSync(code).length };
}
const kb = (n) => (n / 1024).toFixed(2);
for (const [ten, k] of Object.entries(kichThuoc)) {
  console.log(`[D] ${ten}: minify ${kb(k.min)} KiB, gzip ${kb(k.gzip)} KiB`);
}
kiem(kichThuoc.zod && kichThuoc['zod/mini'], 'D: phải build được cả hai entry');
kiem(kichThuoc['zod/mini']?.gzip < kichThuoc.zod?.gzip, 'D: zod/mini phải nhỏ hơn zod sau gzip');

// ---------- E. Thời gian parse 5.000 đơn (in ra để tự đo, chỉ kiểm biên rất rộng) ----------
console.log(`--- E. Thời gian trên ${SO_DON} đơn (${kb(Buffer.byteLength(body))} KiB JSON), trung vị 7 lần ---`);
function do_(ten, fn) {
  fn(); // khởi động
  const lan = [];
  for (let i = 0; i < 7; i++) {
    const t0 = performance.now();
    fn();
    lan.push(performance.now() - t0);
  }
  lan.sort((a, b) => a - b);
  const tv = lan[3];
  console.log(`[E] ${ten.padEnd(46)} ${tv.toFixed(2)} ms`);
  return tv;
}
const tJson = do_('JSON.parse', () => JSON.parse(body));
const tDay = do_('zod, schema đầy đủ, safeParse', () => DsDay.safeParse(dataHopLe));
const tMini = do_('zod/mini, schema đầy đủ, safeParse', () => DsMini.safeParse(dataHopLe));
const tDungToi = do_('zod, chỉ trường dùng tới, safeParse', () => z.array(OrderDungToi).safeParse(dataHopLe));
const tCompile = do_('z.compile, schema đầy đủ, safeParse', () => DsCompile.safeParse(dataHopLe));
const tValidate = do_('z.compile, schema đầy đủ, validate (boolean)', () => DsCompile.validate(dataHopLe));
const tJitless = do_('zod, schema đầy đủ, safeParse jitless', () => DsDay.safeParse(dataHopLe, { jitless: true }));
for (const t of [tJson, tDay, tMini, tDungToi, tCompile, tValidate, tJitless]) {
  kiem(t >= 0 && t < 30000, 'E: mỗi phép đo phải xong dưới 30 giây');
}
// Chênh lệch đo được khoảng 10 lần; chỉ kiểm thứ tự với biên rộng (gấp 2) để không phụ thuộc tốc độ máy.
kiem(tJitless > 2 * tDay, 'E: zod thường (có đường nhanh new Function) phải nhanh hơn rõ so với jitless');
kiem(tMini > 2 * tDay, 'E: zod/mini (không có đường nhanh JIT cho object) phải chậm hơn rõ so với zod thường');

// ---------- F. Môi trường chặn new Function (như CSP thiếu 'unsafe-eval') ----------
console.log('--- F. node --disallow-code-generation-from-strings (new Function bị chặn) ---');
const con = spawnSync(process.execPath, ['--disallow-code-generation-from-strings', path.join(THU_MUC, 'khong-eval.mjs')], {
  cwd: THU_MUC,
  encoding: 'utf8',
  timeout: 50000,
});
let kqCon = null;
try {
  kqCon = JSON.parse(con.stdout.trim().split('\n').pop());
} catch {
  console.log(con.stderr);
}
if (kqCon) {
  console.log(`[F] new Function bị chặn = ${kqCon.chanNewFunction}; zod safeParse ${kqCon.msSafeParse.toFixed(2)} ms; z.compile safeParse ${kqCon.msCompileSafeParse.toFixed(2)} ms; z.compile vẫn cho kết quả đúng (lùi về parser thường) = ${kqCon.compileVanDung}`);
}
kiem(kqCon?.chanNewFunction === true, 'F: tiến trình con phải chặn new Function');
kiem(kqCon?.compileVanDung === true, 'F: z.compile phải lùi về parser thường và vẫn báo đúng lỗi');

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log('✓ Repro js-25 đạt kỳ vọng: as và type predicate không kiểm gì lúc chạy, schema bắt đúng chỗ hỏng, zod/mini nhỏ hơn zod.');
