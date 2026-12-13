// Repro js-26: cờ boolean rời cho phép trạng thái bất khả; discriminated union theo `status` loại bỏ chúng,
// kiểm tra exhaustive bằng `never` chỉ ra mọi chỗ sót khi thêm trạng thái mới, nhưng không giúp được
// nhánh `default` và dữ liệu server chưa validate.
// Chạy: cd content/repro/js-26 && node run.mjs  (thoát 0 nếu đúng kỳ vọng, 1 nếu sai)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import * as z from 'zod';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const THU_MUC = path.dirname(fileURLToPath(import.meta.url));

const loi = [];
const kiem = (dk, lyDo) => {
  if (!dk) loi.push(lyDo);
};

const zodVersion = JSON.parse(fs.readFileSync(require.resolve('zod/package.json'), 'utf8')).version;
console.log(`Node ${process.version}, TypeScript ${ts.version}, Zod ${zodVersion}`);

// Kiểm kiểu một đoạn mã ảo (strict) bằng TypeScript của repo; trả về danh sách { code, line } chỉ của file ảo.
function chanDoan(maNguon) {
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
    .map((d) => {
      const { line } = d.file.getLineAndCharacterOfPosition(d.start);
      const dong = maNguon.split('\n')[line];
      const ham = (dong.match(/@ham:(\w+)/) || [])[1] || '';
      return { code: d.code, ham, msg: ts.flattenDiagnosticMessageText(d.messageText, ' ') };
    });
}
const ma = (ds) => `[${ds.map((d) => d.code).join(', ')}]`;

// ---------- A. Mô hình cũ: bốn cờ boolean rời ----------
console.log('--- A. Mô hình cũ: isLoading, isError, isSubmitting, isSuccess rời nhau ---');
const KIEU_CU = `
type Order = { id: string; total: number };
type LegacyState = {
  isLoading: boolean; isError: boolean; isSubmitting: boolean; isSuccess: boolean;
  data?: Order; error?: string;
};`;
const a1 = chanDoan(`${KIEU_CU}
export const s: LegacyState = { isLoading: true, isError: true, isSubmitting: true, isSuccess: true, error: 'x' };
export const ten = (st: LegacyState) => st.data?.id;`);
console.log(`[A1] gán cả bốn cờ = true cho LegacyState: chẩn đoán = ${ma(a1)}`);
kiem(a1.length === 0, 'A1: kiểu cờ rời phải cho phép mọi tổ hợp, tsc không báo gì');

const CO = ['isLoading', 'isError', 'isSubmitting', 'isSuccess'];
let toHop = 0;
let hopLe = 0;
for (let m = 0; m < 1 << CO.length; m++) {
  toHop++;
  const soCoBat = CO.filter((_, i) => m & (1 << i)).length;
  if (soCoBat <= 1) hopLe++; // idle (không cờ nào) hoặc đúng một cờ
}
console.log(`[A2] số tổ hợp cờ biểu diễn được = ${toHop}; tổ hợp có nghĩa nghiệp vụ (tối đa một cờ bật) = ${hopLe}; bất khả = ${toHop - hopLe}`);
kiem(toHop === 16 && hopLe === 5, 'A2: 4 cờ phải cho 16 tổ hợp, 5 hợp lệ');

// Reducer cũ: nhánh lỗi quên tắt isLoading (đúng kiểu lỗi react.dev mô tả với isSending/isSent).
function reducerCu(s, a) {
  switch (a.type) {
    case 'fetch':
      return { ...s, isLoading: true, isError: false };
    case 'fetchOk':
      return { ...s, isLoading: false, data: a.data };
    case 'fetchFail':
      return { ...s, isError: true, error: a.error }; // quên isLoading: false
    default:
      return s;
  }
}
const hienThiCu = (s) => [s.isLoading && 'spinner', s.isError && 'lỗi', s.isSuccess && 'xong'].filter(Boolean);
const lichSu = [];
let sCu = { isLoading: false, isError: false, isSubmitting: false, isSuccess: false };
for (const a of [{ type: 'fetch' }, { type: 'fetchFail', error: 'Hết hàng' }]) {
  sCu = reducerCu(sCu, a);
  lichSu.push(sCu);
}
const viPham = lichSu.filter((s) => CO.filter((c) => s[c]).length > 1).length;
console.log(`[A3] fetch rồi fetchFail với reducer quên tắt isLoading: UI hiện = [${hienThiCu(sCu)}]; bất biến "tối đa một cờ" bị vi phạm ${viPham} lần`);
kiem(hienThiCu(sCu).join() === 'spinner,lỗi', 'A3: UI cũ phải hiện cả spinner lẫn lỗi');
kiem(viPham === 1, 'A3: bộ đếm bất biến phải bắt được đúng 1 trạng thái bất khả');

// ---------- B. Mô hình mới: discriminated union theo status ----------
console.log('--- B. Mô hình mới: discriminated union theo trường status ---');
const KIEU_MOI = `
type Order = { id: string; total: number };
// Đơn đang hiển thị đi theo nhánh: submitting mang data (đơn đang gửi), error tách theo phase:
// lỗi tải (chưa có đơn) và lỗi đặt hàng (vẫn còn đơn để hiển thị và thử lại).
type OrderState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'submitting'; data: Order }
  | { status: 'success'; data: Order }
  | { status: 'error'; phase: 'load'; error: string }
  | { status: 'error'; phase: 'submit'; error: string; data: Order };`;
const b1 = chanDoan(`${KIEU_MOI}
export const s: OrderState = { status: 'loading', error: 'x' };`);
const b2 = chanDoan(`${KIEU_MOI}
export const id = (s: OrderState) => s.data.id;`);
const b3 = chanDoan(`${KIEU_MOI}
export const id = (s: OrderState) => (s.status === 'success' ? s.data.id : null);`);
console.log(`[B1] { status: 'loading', error: 'x' }: chẩn đoán = ${ma(b1)}`);
console.log(`[B2] đọc s.data khi chưa thu hẹp: chẩn đoán = ${ma(b2)}`);
console.log(`[B3] đọc s.data sau if (s.status === 'success'): chẩn đoán = ${ma(b3)}`);
kiem(b1.length === 1 && b1[0].code === 2353, 'B1: thuộc tính error trong nhánh loading phải báo 2353');
kiem(b2.length === 1 && b2[0].code === 2339, 'B2: đọc data khi chưa thu hẹp phải báo 2339');
kiem(b3.length === 0, 'B3: sau khi so status, data phải đọc được');

// Màn hình vẫn hiện đơn khi đang gửi và khi đặt hàng lỗi; lỗi tải thì không có đơn để đọc.
const b5 = chanDoan(`${KIEU_MOI}
export const id = (s: OrderState) => (s.status === 'submitting' ? s.data.id : null);`);
const b6 = chanDoan(`${KIEU_MOI}
export const id = (s: OrderState) => (s.status === 'error' ? s.data.id : null);`);
const b7 = chanDoan(`${KIEU_MOI}
export const id = (s: OrderState) => (s.status === 'error' && s.phase === 'submit' ? s.data.id : null);`);
const b8 = chanDoan(`${KIEU_MOI}
export const s: OrderState = { status: 'error', phase: 'load', error: 'x', data: { id: 'A1', total: 1 } };`);
console.log(`[B5] đọc s.data khi status === 'submitting': chẩn đoán = ${ma(b5)}`);
console.log(`[B6] đọc s.data khi chỉ biết status === 'error': chẩn đoán = ${ma(b6)}`);
console.log(`[B7] đọc s.data khi status === 'error' && phase === 'submit': chẩn đoán = ${ma(b7)}`);
console.log(`[B8] gán data cho lỗi tải { status: 'error', phase: 'load', data }: chẩn đoán = ${ma(b8)}`);
kiem(b5.length === 0, 'B5: nhánh submitting phải mang data');
kiem(b6.length === 1 && b6[0].code === 2339, 'B6: error chưa phân biệt phase thì data phải báo 2339');
kiem(b7.length === 0, 'B7: lỗi đặt hàng phải còn data');
kiem(b8.length === 1 && b8[0].code === 2353, 'B8: lỗi tải không được mang data (2353)');

const DON = { id: 'A1', total: 1 };
const CAC_TRANG_THAI = [
  { status: 'idle' },
  { status: 'loading' },
  { status: 'submitting', data: DON },
  { status: 'success', data: DON },
  { status: 'error', phase: 'load', error: 'Mất mạng' },
  { status: 'error', phase: 'submit', error: 'Hết hàng', data: DON },
];
const soStatus = new Set(CAC_TRANG_THAI.map((s) => s.status)).size;
const hienThiMoi = (s) => ({ loading: ['spinner'], submitting: ['spinner'], error: ['lỗi'], success: ['xong'] })[s.status] ?? [];
const toiDaMot = CAC_TRANG_THAI.every((s) => hienThiMoi(s).length <= 1);
console.log(`[B4] ${soStatus} giá trị status (${CAC_TRANG_THAI.length} nhánh của union); mỗi nhánh hiện tối đa một thứ trong spinner/lỗi/xong = ${toiDaMot}`);
kiem(toiDaMot && soStatus === 5, 'B4: union chỉ có 5 giá trị status, không nhánh nào hiện hai thứ');

// ---------- C. Thêm trạng thái 'cancelled': exhaustive check chỉ ra chỗ sót ----------
console.log("--- C. Thêm { status: 'cancelled' }: trình biên dịch chỉ ra chỗ nào ---");
const CAC_HAM = `
export function assertNever(x: never): never {
  throw new Error('Trạng thái chưa xử lý: ' + JSON.stringify(x));
}
export function nhan(s: OrderState): string {
  switch (s.status) {
    case 'idle': return 'Chưa đặt';
    case 'loading': return 'Đang tải';
    case 'submitting': return 'Đang gửi';
    case 'success': return 'Đã đặt ' + s.data.id;
    case 'error': return 'Lỗi: ' + s.error;
    default: { const _x: never = s; return _x; } // @ham:nhan
  }
}
export function choSua(s: OrderState): boolean {
  switch (s.status) {
    case 'idle': case 'error': return true;
    case 'loading': case 'submitting': case 'success': return false;
    default: return assertNever(s); // @ham:choSua
  }
}
export function mauNut(s: OrderState): string {
  switch (s.status) {
    case 'error': return 'red';
    case 'success': return 'green';
    default: return 'gray';
  }
}
export function icon(s: OrderState): string { // @ham:icon
  switch (s.status) {
    case 'idle': return '○';
    case 'loading': case 'submitting': return '…';
    case 'success': return '✓';
    case 'error': return '✗';
  }
}
export const NHAN_NGAN: Record<OrderState['status'], string> = { // @ham:NHAN_NGAN
  idle: 'mới', loading: 'tải', submitting: 'gửi', success: 'xong', error: 'lỗi',
};`;
const c1 = chanDoan(`${KIEU_MOI}${CAC_HAM}`);
console.log(`[C1] năm trạng thái, đủ case: chẩn đoán = ${ma(c1)}`);
kiem(c1.length === 0, 'C1: khi đủ case, không được có lỗi nào');

const KIEU_MOI_HUY = KIEU_MOI.replace(
  "| { status: 'error'; phase: 'submit'; error: string; data: Order };",
  "| { status: 'error'; phase: 'submit'; error: string; data: Order }\n  | { status: 'cancelled'; reason: string };",
);
kiem(KIEU_MOI_HUY !== KIEU_MOI, 'C: phải chèn được nhánh cancelled vào union');
const c2 = chanDoan(`${KIEU_MOI_HUY}${CAC_HAM}`);
const theoHam = Object.fromEntries(['nhan', 'choSua', 'icon', 'NHAN_NGAN', 'mauNut'].map((h) => [h, c2.filter((d) => d.ham === h).map((d) => d.code)]));
console.log(`[C2] thêm cancelled vào union, không sửa hàm nào: tổng ${c2.length} lỗi`);
for (const [h, codes] of Object.entries(theoHam)) console.log(`     ${h.padEnd(10)} → [${codes.join(', ')}]`);
const msgNever = (c2.find((d) => d.ham === 'nhan') || {}).msg || '';
console.log(`     thông điệp ở nhan: ${msgNever}`);
kiem(theoHam.nhan.join() === '2322', 'C2: const _x: never phải báo 2322');
kiem(theoHam.choSua.join() === '2345', 'C2: assertNever(s) phải báo 2345');
kiem(theoHam.icon.join() === '2366', 'C2: hàm có kiểu trả về string, switch không default phải báo 2366');
kiem(theoHam.NHAN_NGAN.join() === '2741', 'C2: Record<status, string> thiếu khóa phải báo 2741');
kiem(theoHam.mauNut.length === 0, 'C2: hàm có default trả giá trị mặc định phải KHÔNG báo gì (default nuốt trạng thái mới)');
kiem(/cancelled/.test(msgNever) && /never/.test(msgNever), 'C2: thông điệp phải nêu nhánh cancelled không gán được cho never');
kiem(c2.length === 4, 'C2: tổng phải đúng 4 lỗi');

// Màn hình khách hàng: vẫn muốn tsc chỉ chỗ sót nhưng không muốn ném lúc chạy.
// Hàm nhận tham số kiểu never, ghi log rồi để nhánh default trả giá trị trung tính.
const HAM_KHACH = `
export const nhatKy: string[] = [];
export function baoTrangThaiLa(x: never): void {
  nhatKy.push('Trạng thái chưa xử lý: ' + JSON.stringify(x)); // thật: gửi về công cụ giám sát lỗi
}
export function nhanKhach(s: OrderState): string {
  switch (s.status) {
    case 'idle': return 'Chưa đặt';
    case 'loading': return 'Đang tải';
    case 'submitting': return 'Đang gửi';
    case 'success': return 'Đã đặt';
    case 'error': return 'Có lỗi';
    default: baoTrangThaiLa(s); return 'Đang cập nhật trạng thái'; // @ham:nhanKhach
  }
}`;
const c3a = chanDoan(`${KIEU_MOI}${HAM_KHACH}`);
const c3b = chanDoan(`${KIEU_MOI_HUY}${HAM_KHACH}`);
console.log(`[C3] default gọi baoTrangThaiLa(s: never) rồi trả giá trị trung tính: đủ case = ${ma(c3a)}; thêm cancelled = ${ma(c3b)} tại ${c3b.map((d) => d.ham).join()}`);
kiem(c3a.length === 0, 'C3: đủ case thì hàm log-không-ném không được báo lỗi');
kiem(c3b.length === 1 && c3b[0].code === 2345 && c3b[0].ham === 'nhanKhach', 'C3: thêm cancelled thì baoTrangThaiLa(s) phải báo 2345');

// ---------- D. Dữ liệu server chưa validate: never không có mặt lúc chạy ----------
console.log('--- D. Server trả status mới khi frontend chưa cập nhật ---');
const js = ts.transpileModule(`${KIEU_MOI}${CAC_HAM}`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const mod = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const tuServer = JSON.parse('{"status":"cancelled","reason":"Khách hủy"}'); // trong code thật: (await res.json()) as OrderState
const d1 = mod.nhan(tuServer);
let d2;
try {
  mod.choSua(tuServer);
  d2 = 'không ném';
} catch (e) {
  d2 = `${e.constructor.name}: ${e.message}`;
}
const d3 = mod.mauNut(tuServer);
console.log(`[D1] nhan() với const _x: never: không ném, trả về chính object ${JSON.stringify(d1)} dù kiểu khai báo là string; ghép vào chuỗi thành "${'Trạng thái: ' + d1}"`);
console.log(`[D2] choSua() với assertNever ném lỗi: ${d2}`);
console.log(`[D3] mauNut() với default: trả về ${JSON.stringify(d3)} (coi đơn đã hủy như đơn bình thường)`);
kiem(d1 === tuServer, 'D1: const _x: never; return _x trả lại chính object, không ném');
kiem(d2.startsWith('Error: Trạng thái chưa xử lý'), 'D2: assertNever phải ném Error');
kiem(d3 === 'gray', 'D3: default phải trả gray');

const jsKhach = ts.transpileModule(`${KIEU_MOI}${HAM_KHACH}`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const modKhach = await import('data:text/javascript;base64,' + Buffer.from(jsKhach).toString('base64'));
let d5;
try {
  d5 = modKhach.nhanKhach(tuServer);
} catch (e) {
  d5 = `ném ${e.message}`;
}
console.log(`[D5] nhanKhach() với baoTrangThaiLa: trả về ${JSON.stringify(d5)}, nhật ký = ${modKhach.nhatKy.length} dòng: ${modKhach.nhatKy[0]}`);
kiem(d5 === 'Đang cập nhật trạng thái', 'D5: hàm log-không-ném phải trả giá trị trung tính');
kiem(modKhach.nhatKy.length === 1 && /cancelled/.test(modKhach.nhatKy[0]), 'D5: phải ghi đúng 1 dòng log nêu cancelled');

const DonSchema = z.object({ id: z.string(), total: z.number() });
const LoiSchema = z.discriminatedUnion('phase', [
  z.object({ status: z.literal('error'), phase: z.literal('load'), error: z.string() }),
  z.object({ status: z.literal('error'), phase: z.literal('submit'), error: z.string(), data: DonSchema }),
]);
const OrderSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('idle') }),
  z.object({ status: z.literal('loading') }),
  z.object({ status: z.literal('submitting'), data: DonSchema }),
  z.object({ status: z.literal('success'), data: DonSchema }),
  LoiSchema, // discriminated union lồng nhau, theo zod.dev/api
]);
const d4b = OrderSchema.safeParse({ status: 'error', phase: 'submit', error: 'Hết hàng', data: DON });
console.log(`[D4b] schema lồng nhận lỗi đặt hàng còn đơn: success = ${d4b.success}`);
kiem(d4b.success, 'D4b: schema lồng phải nhận nhánh error/submit');
const d4 = OrderSchema.safeParse(tuServer);
const issue = d4.success ? null : d4.error.issues[0];
console.log(`[D4] z.discriminatedUnion('status').safeParse: success = ${d4.success}, issue = ${issue && issue.code}, path = ${issue && JSON.stringify(issue.path)}`);
kiem(!d4.success && issue && issue.path.join() === 'status', 'D4: schema phải từ chối status lạ tại path ["status"]');

// ---------- E. Chuyển dần: selector cũ suy ra từ status, không lưu song song ----------
console.log('--- E. Chuyển dần: selector cũ suy ra từ status ---');
const selectorCu = {
  isLoading: (s) => s.status === 'loading',
  isSubmitting: (s) => s.status === 'submitting',
  isSuccess: (s) => s.status === 'success',
  isError: (s) => s.status === 'error',
  data: (s) => ('data' in s ? s.data : undefined),
  error: (s) => (s.status === 'error' ? s.error : undefined),
};
const e1 = CAC_TRANG_THAI.every((s) => CO.filter((c) => selectorCu[c](s)).length <= 1);
console.log(`[E1] selector cũ suy ra từ status: với cả ${soStatus} trạng thái (${CAC_TRANG_THAI.length} nhánh), tối đa một cờ true = ${e1}`);
kiem(e1, 'E1: cờ suy ra từ status không thể mâu thuẫn');

// Hai nguồn sự thật: lưu cả status lẫn cờ cũ, màn hình mới chỉ cập nhật status.
let hai = { status: 'loading', isLoading: true, isError: false };
hai = { ...hai, status: 'error', error: 'Hết hàng' }; // code mới quên cập nhật cờ cũ
const e2 = hai.isLoading && hai.status === 'error';
console.log(`[E2] lưu song song status và cờ cũ, code mới chỉ đổi status: status = ${hai.status}, isLoading lưu = ${hai.isLoading}, selector suy ra = ${selectorCu.isLoading(hai)} → lệch = ${e2}`);
kiem(e2 && selectorCu.isLoading(hai) === false, 'E2: lưu song song phải lệch, selector suy ra thì không');

// Selector tương thích cho data/error phẳng mà code cũ đọc: có làm sống lại tổ hợp mâu thuẫn không?
const KHOA_CU = [...CO, 'data', 'error'];
const viewCu = (s) => Object.fromEntries(KHOA_CU.map((k) => [k, selectorCu[k](s)]));
const cacView = CAC_TRANG_THAI.map(viewCu);
const khoaView = (v) => KHOA_CU.map((k) => (CO.includes(k) ? (v[k] ? 1 : 0) : v[k] === undefined ? '-' : 'có')).join('');
const soViewKhac = new Set(cacView.map(khoaView)).size;
const soBieuDienCu = 2 ** CO.length * 2 * 2; // 4 cờ × (data có/không) × (error có/không)
const khongLoadingKemLoi = cacView.every((v) => !(v.isLoading && v.error !== undefined));
const loiKhiVaChiKhiIsError = cacView.every((v) => (v.error !== undefined) === v.isError);
const coCaHai = CAC_TRANG_THAI.filter((s) => selectorCu.data(s) !== undefined && selectorCu.error(s) !== undefined);
const coCaHaiMoTa = coCaHai.map((s) => `${s.status}/${s.phase}`).join(',');
console.log(`[E3] selector tương thích data/error: ${CAC_TRANG_THAI.length} nhánh → ${soViewKhac} bộ giá trị cũ khác nhau (kiểu cũ biểu diễn được ${soBieuDienCu}); isLoading kèm error = ${!khongLoadingKemLoi}; error có ⇔ isError = ${loiKhiVaChiKhiIsError}; bộ có cả data lẫn error = [${coCaHaiMoTa}]`);
kiem(
  soViewKhac === CAC_TRANG_THAI.length && soBieuDienCu === 64 && khongLoadingKemLoi && loiKhiVaChiKhiIsError && coCaHaiMoTa === 'error/submit',
  'E3: selector tương thích phải cho đúng 6 bộ, không có isLoading kèm error, error ⇔ isError, chỉ lỗi đặt hàng có cả data lẫn error',
);
const sNay = CAC_TRANG_THAI[3];
const e4 = Object.is(selectorCu.data(sNay), selectorCu.data(sNay)) && selectorCu.data(sNay) === sNay.data;
console.log(`[E4] gọi selectData hai lần trên cùng state: cùng tham chiếu = ${e4}`);
kiem(e4, 'E4: selectData phải trả đúng tham chiếu s.data, không tạo object mới');

// ---------- F. Response cũ về muộn: union không chặn race ----------
console.log('--- F. Thử lại: response lỗi của request cũ về sau response thành công của request mới ---');
// Request giả, tất định: tự hoàn tất khi gọi xong(); hủy qua AbortSignal thì reject với signal.reason.
function taoRequest(ketQua, signal) {
  let xong;
  const p = new Promise((resolve, reject) => {
    xong = () => (ketQua.ok ? resolve(ketQua.data) : reject(new Error(ketQua.error)));
    signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  return { p, xong };
}
const lap = () => new Promise((r) => setImmediate(r));
const reducerMoi = (s, a) => {
  switch (a.type) {
    case 'ok': return { status: 'success', data: a.data };
    case 'fail': return { status: 'error', phase: 'load', error: a.error };
    default: return s;
  }
};

async function chay(cheDo) {
  let s = { status: 'loading' };
  let reqHienTai = 0;
  let ctrl = null;
  const gui = (ketQua) => {
    const id = ++reqHienTai;
    if (cheDo === 'abort') { ctrl?.abort(); ctrl = new AbortController(); }
    const r = taoRequest(ketQua, cheDo === 'abort' ? ctrl.signal : undefined);
    r.p.then(
      (data) => { if (cheDo === 'id' && id !== reqHienTai) return; s = reducerMoi(s, { type: 'ok', data }); },
      (e) => {
        if (cheDo === 'id' && id !== reqHienTai) return;
        if (cheDo === 'abort' && e.name === 'AbortError') return;
        s = reducerMoi(s, { type: 'fail', error: e.message });
      },
    ).catch(() => {});
    return r;
  };
  const cu = gui({ ok: false, error: 'Timeout' }); // request 1, chậm
  const moi = gui({ ok: true, data: DON }); // người dùng bấm thử lại
  moi.xong(); await lap(); // request 2 về trước
  cu.xong(); await lap(); // request 1 về sau
  return s.status;
}
const f1 = await chay('khong');
const f2 = await chay('id');
const f3 = await chay('abort');
const lyDoHuy = (() => { const c = new AbortController(); c.abort(); return c.signal.reason; })();
console.log(`[F1] không chặn: status cuối = ${f1} (response cũ ghi đè)`);
console.log(`[F2] so requestId, bỏ response không khớp request hiện tại: status cuối = ${f2}`);
console.log(`[F3] AbortController hủy request cũ, bỏ qua AbortError: status cuối = ${f3}; abort() không truyền lý do → ${lyDoHuy.constructor.name} ${lyDoHuy.name}`);
kiem(f1 === 'error', 'F1: không chặn thì response cũ về muộn phải ghi đè thành error');
kiem(f2 === 'success', 'F2: so requestId thì phải giữ success');
kiem(f3 === 'success', 'F3: abort request cũ và bỏ qua AbortError thì phải giữ success');
kiem(lyDoHuy.name === 'AbortError', 'F3: lý do mặc định của abort() phải là AbortError');

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log('✓ Repro js-26 đạt kỳ vọng: cờ rời cho phép trạng thái bất khả, union theo status loại bỏ chúng, never chỉ ra chỗ sót trừ nhánh default và dữ liệu chưa validate, union không chặn response cũ về muộn.');
