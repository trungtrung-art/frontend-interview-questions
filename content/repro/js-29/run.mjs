// Repro js-29: hàm generic tạo state machine suy luận kiểu từ chính trạng thái ban đầu gõ sai.
// Đo bằng TypeScript compiler API của repo: mã lỗi và kiểu suy ra của từng cách viết chữ ký
// (ngây thơ, không ràng buộc, as const, đối số kiểu tường minh, NoInfer, tham số kiểu thứ hai,
// NoInfer bọc mọi vị trí, const type parameter với ràng buộc readonly / mutable / biến ngoài),
// JS và .d.ts sinh ra, và hậu quả lúc chạy khi trạng thái ban đầu không nằm trong danh sách.
// Chạy: cd content/repro/js-29 && node run.mjs  (thoát 0 nếu đúng kỳ vọng, 1 nếu sai)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const THU_MUC = path.dirname(fileURLToPath(import.meta.url));

const loi = [];
const kiem = (dk, lyDo) => {
  if (!dk) loi.push(lyDo);
};
const coMa = (ds, m) => ds.some((d) => d.code === m);
const ma = (ds) => `[${ds.map((d) => d.code).join(', ')}]`;

console.log(`Node ${process.version}, TypeScript ${ts.version}`);

const OPTIONS = {
  strict: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ['lib.es2022.d.ts'],
  skipLibCheck: true,
  types: [],
};

// Kiểm kiểu một đoạn mã ảo (không ghi file). Trả về chẩn đoán, kiểu của biến `probe` (nếu có)
// và các file sinh ra (JS, .d.ts) giữ trong bộ nhớ.
function bienDich(maNguon, them = {}) {
  const ten = path.join(THU_MUC, '__ao__.ts').replace(/\\/g, '/');
  const options = { ...OPTIONS, ...them };
  const host = ts.createCompilerHost(options);
  const goc = host.getSourceFile.bind(host);
  host.getSourceFile = (f, lang, ...rest) =>
    f.replace(/\\/g, '/') === ten ? ts.createSourceFile(f, maNguon, lang, true) : goc(f, lang, ...rest);
  const goc2 = host.fileExists.bind(host);
  host.fileExists = (f) => f.replace(/\\/g, '/') === ten || goc2(f);
  const goc3 = host.readFile.bind(host);
  host.readFile = (f) => (f.replace(/\\/g, '/') === ten ? maNguon : goc3(f));
  const sinhRa = {};
  host.writeFile = (f, text) => {
    sinhRa[path.extname(f.replace(/\.d\.ts$/, '.dts'))] = text;
  };
  const program = ts.createProgram([ten], options, host);
  const chanDoan = ts
    .getPreEmitDiagnostics(program)
    .filter((d) => d.file && d.file.fileName.replace(/\\/g, '/') === ten);
  const checker = program.getTypeChecker();
  const sf = program.getSourceFile(ten);
  let kieuProbe = null;
  const duyet = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(sf) === 'probe') {
      kieuProbe = checker.typeToString(
        checker.getTypeAtLocation(node.name),
        undefined,
        ts.TypeFormatFlags.NoTruncation,
      );
    }
    ts.forEachChild(node, duyet);
  };
  duyet(sf);
  if (them.emit) program.emit();
  return { chanDoan, kieuProbe, sinhRa };
}

const thongDiep = (d) => ts.flattenDiagnosticMessageText(d.messageText, ' ');

const MACHINE = `
export interface Machine<S> {
  current: S;
  send(to: S): void;
}
`;
const DUNG = `states: ['idle', 'loading', 'success', 'error'], initial: 'idle'`;
const SAI = `states: ['idle', 'loading', 'success', 'error'], initial: 'idel'`;
const UNION4 = `"idle" | "loading" | "success" | "error"`;

// ---------- A. Chữ ký ngây thơ ----------
console.log('--- A. Chữ ký ngây thơ: S suy ra từ cả states lẫn initial ---');
const NGAY_THO = `${MACHINE}
export declare function createMachine<S extends string>(cfg: { states: S[]; initial: S }): Machine<S>;
`;
const a1 = bienDich(`${NGAY_THO}const m = createMachine({ ${SAI} });\nexport const probe = m.current;\nm.send('idel');`);
console.log(`[A1] <S extends string>, initial: 'idel': chẩn đoán = ${ma(a1.chanDoan)}; S = ${a1.kieuProbe}; m.send('idel') cũng qua`);
kiem(a1.chanDoan.length === 0, 'A1: chữ ký ngây thơ phải không báo lỗi khi initial gõ sai');
kiem(a1.kieuProbe === `${UNION4} | "idel"`, `A1: S phải là union 4 trạng thái cộng "idel", nhận ${a1.kieuProbe}`);

const a2 = bienDich(`${MACHINE}
export declare function createMachine<S>(cfg: { states: S[]; initial: S }): Machine<S>;
const m = createMachine({ ${SAI} });\nexport const probe = m.current;\nm.send('bat-ky-chuoi-nao');`);
console.log(`[A2] <S> không ràng buộc: chẩn đoán = ${ma(a2.chanDoan)}; S = ${a2.kieuProbe}; send nhận chuỗi bất kỳ`);
kiem(a2.chanDoan.length === 0 && a2.kieuProbe === 'string', `A2: không ràng buộc thì S phải là string, nhận ${a2.kieuProbe}`);

const a3 = bienDich(`${NGAY_THO}const m = createMachine({ states: ['idle', 'loading', 'success', 'error'] as const, initial: 'idel' });
export const probe = m.current;`);
const a3b = bienDich(`${MACHINE}
export declare function createMachine<S extends string>(cfg: { states: readonly S[]; initial: S }): Machine<S>;
const m = createMachine({ states: ['idle', 'loading', 'success', 'error'] as const, initial: 'idel' });\nexport const probe = m.current;`);
console.log(`[A3] thêm as const vào states, tham số S[]: chẩn đoán = ${ma(a3.chanDoan)}, S = ${a3.kieuProbe}; đổi tham số thành readonly S[]: chẩn đoán = ${ma(a3b.chanDoan)}, S = ${a3b.kieuProbe}`);
kiem(a3.chanDoan.length === 0 && a3.kieuProbe === `${UNION4} | "idel"`, `A3: as const vào states vẫn phải nhận 'idel', S = ${a3.kieuProbe}`);
kiem(a3b.chanDoan.length === 0 && a3b.kieuProbe === `${UNION4} | "idel"`, `A3: as const + readonly S[] vẫn phải nhận 'idel', S = ${a3b.kieuProbe}`);

const a4 = bienDich(`${NGAY_THO}type St = 'idle' | 'loading' | 'success' | 'error';\nconst m = createMachine<St>({ ${SAI} });`);
console.log(`[A4] đối số kiểu tường minh createMachine<St>(…): chẩn đoán = ${ma(a4.chanDoan)}`);
kiem(coMa(a4.chanDoan, 2322), 'A4: đối số kiểu tường minh phải báo 2322 cho initial gõ sai');

// ---------- B. NoInfer và tham số kiểu thứ hai ----------
console.log('--- B. Chặn initial khỏi việc suy luận ---');
const NOINFER = `${MACHINE}
export declare function createMachine<S extends string>(cfg: { states: readonly S[]; initial: NoInfer<S> }): Machine<S>;
`;
const b1 = bienDich(`${NOINFER}const m = createMachine({ ${SAI} });`);
const b1ok = bienDich(`${NOINFER}const m = createMachine({ ${DUNG} });\nexport const probe = m.current;`);
console.log(`[B1] states: readonly S[], initial: NoInfer<S>, initial 'idel': chẩn đoán = ${ma(b1.chanDoan)}; thông điệp: ${b1.chanDoan[0] ? thongDiep(b1.chanDoan[0]) : '(không có)'}`);
console.log(`[B1] cùng chữ ký, initial 'idle': chẩn đoán = ${ma(b1ok.chanDoan)}; S = ${b1ok.kieuProbe}`);
kiem(coMa(b1.chanDoan, 2322) && b1.chanDoan.length === 1, 'B1: NoInfer phải báo đúng một lỗi 2322 cho initial gõ sai');
kiem(b1.chanDoan[0] && thongDiep(b1.chanDoan[0]).includes('"idel"') && thongDiep(b1.chanDoan[0]).includes(UNION4), 'B1: thông điệp phải nêu "idel" và union 4 trạng thái');
kiem(b1ok.chanDoan.length === 0 && b1ok.kieuProbe === UNION4, `B1: lời gọi đúng phải không lỗi và S = union 4 trạng thái, nhận ${b1ok.kieuProbe}`);

const b2 = bienDich(`${MACHINE}
export declare function createMachine<S extends string, I extends S>(cfg: { states: S[]; initial: I }): Machine<S>;
const m = createMachine({ ${SAI} });`);
console.log(`[B2] tham số thứ hai <S, I extends S>: chẩn đoán = ${ma(b2.chanDoan)}`);
kiem(coMa(b2.chanDoan, 2322), 'B2: I extends S phải báo 2322 cho initial gõ sai');

const b3 = bienDich(`${MACHINE}
export declare function createMachine<S extends string>(cfg: { states: NoInfer<S>[]; initial: NoInfer<S> }): Machine<S>;
const m = createMachine({ ${SAI} });\nexport const probe = m.current;`);
console.log(`[B3] NoInfer bọc cả states lẫn initial: chẩn đoán = ${ma(b3.chanDoan)}; S = ${b3.kieuProbe} (rơi về ràng buộc)`);
kiem(b3.chanDoan.length === 0 && b3.kieuProbe === 'string', `B3: không còn vị trí suy luận thì S phải rơi về ràng buộc string, nhận ${b3.kieuProbe}`);

// transitions: khóa và đích chuyển cũng không được là nơi suy luận
const TRANS_NGAY_THO = `${MACHINE}
export declare function createMachine<S extends string>(cfg: { states: readonly S[]; initial: NoInfer<S>; transitions: Partial<Record<S, S[]>> }): Machine<S>;
`;
const TRANS_NOINFER = `${MACHINE}
export declare function createMachine<S extends string>(cfg: { states: readonly S[]; initial: NoInfer<S>; transitions: NoInfer<Partial<Record<S, S[]>>> }): Machine<S>;
`;
const GOI_TRANS = `const m = createMachine({ ${DUNG}, transitions: { idle: ['loading'], loading: ['sucess', 'error'] } });\nexport const probe = m.current;`;
const b4 = bienDich(`${TRANS_NGAY_THO}${GOI_TRANS}`);
const b4n = bienDich(`${TRANS_NOINFER}${GOI_TRANS}`);
console.log(`[B4] transitions đích gõ sai 'sucess': không NoInfer chẩn đoán = ${ma(b4.chanDoan)}, S = ${b4.kieuProbe}; bọc NoInfer chẩn đoán = ${ma(b4n.chanDoan)}`);
kiem(b4.chanDoan.length === 0 && b4.kieuProbe.includes('"sucess"'), `B4: transitions không NoInfer phải nhận 'sucess' vào S, nhận ${b4.kieuProbe}`);
kiem(coMa(b4n.chanDoan, 2820) && b4n.chanDoan.length === 1, 'B4: transitions bọc NoInfer phải báo 2820 (không gán được, kèm gợi ý tên đúng) cho đích gõ sai');
const b5 = bienDich(`${TRANS_NOINFER}const m = createMachine({ ${DUNG}, transitions: { idle: ['loading'], lodaing: ['success'] } });`);
console.log(`[B5] transitions bọc NoInfer, khóa gõ sai 'lodaing': chẩn đoán = ${ma(b5.chanDoan)}`);
kiem(coMa(b5.chanDoan, 2561), 'B5: khóa gõ sai trong transitions phải báo 2561 (thuộc tính thừa, kèm gợi ý tên đúng)');

// ---------- C. const type parameter ----------
console.log('--- C. Generic trên cả mảng: const type parameter ---');
const ds = (rangBuoc, coConst) => `${MACHINE}
export declare function createMachine<${coConst ? 'const ' : ''}T extends ${rangBuoc}>(cfg: { states: T; initial: NoInfer<T[number]> }): Machine<T[number]> & { states: T };
`;
const c1 = bienDich(`${ds('readonly string[]', false)}const m = createMachine({ ${SAI} });\nexport const probe = m.states;`);
const c2 = bienDich(`${ds('readonly string[]', true)}const m = createMachine({ ${SAI} });`);
const c2ok = bienDich(`${ds('readonly string[]', true)}const m = createMachine({ ${DUNG} });\nexport const probe = m.states;`);
const c3 = bienDich(`${ds('string[]', true)}const m = createMachine({ ${SAI} });\nexport const probe = m.states;`);
const c4 = bienDich(`${ds('readonly string[]', true)}const arr = ['idle', 'loading', 'success', 'error'];\nconst m = createMachine({ states: arr, initial: 'idel' });\nexport const probe = m.states;`);
console.log(`[C1] <T extends readonly string[]> không const, initial 'idel': chẩn đoán = ${ma(c1.chanDoan)}; T = ${c1.kieuProbe}`);
console.log(`[C2] <const T extends readonly string[]>, initial 'idel': chẩn đoán = ${ma(c2.chanDoan)}; lời gọi đúng: T = ${c2ok.kieuProbe}`);
console.log(`[C3] <const T extends string[]> (ràng buộc mutable), initial 'idel': chẩn đoán = ${ma(c3.chanDoan)}; T = ${c3.kieuProbe} (tuple mutable, không rơi về string[])`);
console.log(`[C4] <const T extends readonly string[]> nhưng states là biến khai báo ngoài lời gọi: chẩn đoán = ${ma(c4.chanDoan)}; T = ${c4.kieuProbe}`);
kiem(c1.chanDoan.length === 0 && c1.kieuProbe === 'string[]', `C1: không const thì T phải là string[] và không lỗi, nhận ${c1.kieuProbe}`);
kiem(coMa(c2.chanDoan, 2322), 'C2: const + readonly phải báo 2322 cho initial gõ sai');
kiem(c2ok.chanDoan.length === 0 && c2ok.kieuProbe === 'readonly ["idle", "loading", "success", "error"]', `C2: T phải là tuple readonly, nhận ${c2ok.kieuProbe}`);
kiem(coMa(c3.chanDoan, 2322) && c3.kieuProbe === '["idle", "loading", "success", "error"]', `C3: const + ràng buộc mutable phải suy ra tuple mutable và báo 2322, nhận ${c3.kieuProbe}`);
kiem(c4.chanDoan.length === 0 && c4.kieuProbe === 'string[]', `C4: biến ngoài lời gọi thì const không có tác dụng, nhận ${c4.kieuProbe}`);

// ---------- D. JS và .d.ts sinh ra ----------
console.log('--- D. JS và .d.ts sinh ra ---');
const d1 = bienDich(
  `export interface Machine<S> { current: S }
export function createMachine<S extends string>(cfg: { states: readonly S[]; initial: NoInfer<S> }): Machine<S> {
  return { current: cfg.initial };
}`,
  { declaration: true, emit: true },
);
const js = d1.sinhRa['.js'] ?? '';
const dts = d1.sinhRa['.dts'] ?? '';
console.log(`[D1] JS sinh ra:\n${js.trim()}`);
console.log(`[D2] .d.ts sinh ra:\n${dts.trim()}`);
kiem(d1.chanDoan.length === 0, `D: mã nguồn phải không lỗi, nhận ${ma(d1.chanDoan)}`);
kiem(js && !js.includes('NoInfer') && !js.includes('readonly'), 'D1: JS sinh ra phải không còn NoInfer hay readonly');
kiem(dts.includes('createMachine<S extends string>') && dts.includes('readonly S[]') && dts.includes('NoInfer<S>'), 'D2: .d.ts phải giữ <S extends string>, readonly S[] và NoInfer<S>');
// Biến thể const type parameter: JS sinh ra cũng không còn const T hay NoInfer.
const d3 = bienDich(
  `export function createMachine<const T extends readonly string[]>(cfg: { states: T; initial: NoInfer<T[number]> }): { states: T; current: T[number] } {
  return { states: cfg.states, current: cfg.initial };
}`,
  { emit: true },
);
const js3 = d3.sinhRa['.js'] ?? '';
console.log(`[D3] <const T extends readonly string[]> + NoInfer<T[number]>, JS sinh ra:\n${js3.trim()}`);
kiem(d3.chanDoan.length === 0, `D3: mã nguồn phải không lỗi, nhận ${ma(d3.chanDoan)}`);
kiem(js3 && !js3.includes('NoInfer') && !js3.includes('const T') && !js3.includes('<'), 'D3: JS sinh ra phải không còn const T, NoInfer hay tham số kiểu');

// ---------- H. Test kiểu bằng @ts-expect-error ----------
console.log('--- H. @ts-expect-error nuốt mọi lỗi trên dòng kế tiếp ---');
const NOINFER_H = `${MACHINE}
export declare function createMachine<S extends string>(cfg: { states: readonly S[]; initial: NoInfer<S> }): Machine<S>;
`;
// H1: dòng test gõ sai tên thuộc tính (inital) thay vì sai giá trị: lỗi khác 2322 nhưng chỉ thị vẫn nuốt.
const h1Tran = bienDich(`${NOINFER_H}createMachine({ states: ['idle', 'loading', 'success', 'error'], inital: 'idle' });`);
const h1 = bienDich(`${NOINFER_H}// @ts-expect-error\ncreateMachine({ states: ['idle', 'loading', 'success', 'error'], inital: 'idle' });`);
console.log(`[H1] dòng gõ sai tên thuộc tính inital: không chỉ thị chẩn đoán = ${ma(h1Tran.chanDoan)}; có // @ts-expect-error chẩn đoán = ${ma(h1.chanDoan)} (test xanh dù không phải lỗi 2322)`);
kiem(h1Tran.chanDoan.length > 0 && !coMa(h1Tran.chanDoan, 2322), `H1: dòng gõ sai tên thuộc tính phải lỗi khác 2322, nhận ${ma(h1Tran.chanDoan)}`);
kiem(h1.chanDoan.length === 0, `H1: @ts-expect-error phải nuốt lỗi khác mã, nhận ${ma(h1.chanDoan)}`);
// H2: dòng không lỗi thì chỉ thị bị báo thừa (2578).
const h2 = bienDich(`${NOINFER_H}// @ts-expect-error\ncreateMachine({ ${DUNG} });`);
console.log(`[H2] // @ts-expect-error trên lời gọi đúng: chẩn đoán = ${ma(h2.chanDoan)}; thông điệp: ${h2.chanDoan[0] ? thongDiep(h2.chanDoan[0]) : '(không có)'}`);
kiem(coMa(h2.chanDoan, 2578), `H2: chỉ thị thừa phải báo 2578, nhận ${ma(h2.chanDoan)}`);
// H3: ghim đúng mã lỗi bằng compiler API: biên dịch dòng test không có chỉ thị, đòi đúng [2322].
const ghimMa = (r, maMongDoi) => r.chanDoan.length === maMongDoi.length && r.chanDoan.every((d, i) => d.code === maMongDoi[i]);
const h3Dung = bienDich(`${NOINFER_H}createMachine({ ${SAI} });`);
console.log(`[H3] ghim mã bằng compiler API, đòi đúng [2322]: dòng 'idel' ${ma(h3Dung.chanDoan)} -> ${ghimMa(h3Dung, [2322]) ? 'qua' : 'trượt'}; dòng inital ${ma(h1Tran.chanDoan)} -> ${ghimMa(h1Tran, [2322]) ? 'qua' : 'trượt'}`);
kiem(ghimMa(h3Dung, [2322]) && !ghimMa(h1Tran, [2322]), 'H3: kiểm mã lỗi phải qua với initial sai giá trị và trượt với lỗi tên thuộc tính');

// ---------- F. states khai báo ở biến ngoài lời gọi, với chữ ký khuyến nghị ----------
console.log('--- F. states ở biến ngoài lời gọi ---');
const KN = (initialKieu) => `${MACHINE}
export declare function createMachine<S extends string>(cfg: { states: readonly S[]; initial: ${initialKieu} }): Machine<S>;
`;
const KN_S = KN('NoInfer<S>');
const KN_MUT = `${MACHINE}
export declare function createMachine<S extends string>(cfg: { states: S[]; initial: NoInfer<S> }): Machine<S>;
`;
const KN_CHAN = KN('NoInfer<string extends S ? never : S>');
const BIEN = `const arr = ['idle', 'loading', 'success', 'error'];\n`;
const BIEN_CONST = `const arr = ['idle', 'loading', 'success', 'error'] as const;\n`;
const f1 = bienDich(`${KN_S}${BIEN}const m = createMachine({ states: arr, initial: 'idel' });\nexport const probe = m.current;`);
const f2 = bienDich(`${KN_MUT}${BIEN_CONST}const m = createMachine({ states: arr, initial: 'idle' });`);
const f3 = bienDich(`${KN_S}${BIEN_CONST}const m = createMachine({ states: arr, initial: 'idel' });`);
const f3ok = bienDich(`${KN_S}${BIEN_CONST}const m = createMachine({ states: arr, initial: 'idle' });\nexport const probe = m.current;`);
console.log(`[F1] readonly S[] + NoInfer, biến không as const, initial 'idel': chẩn đoán = ${ma(f1.chanDoan)}; S = ${f1.kieuProbe}`);
console.log(`[F2] tham số S[] (mutable) + NoInfer, biến as const, initial 'idle': chẩn đoán = ${ma(f2.chanDoan)}`);
console.log(`[F3] readonly S[] + NoInfer, biến as const, initial 'idel': chẩn đoán = ${ma(f3.chanDoan)}; initial 'idle': chẩn đoán = ${ma(f3ok.chanDoan)}, S = ${f3ok.kieuProbe}`);
kiem(f1.chanDoan.length === 0 && f1.kieuProbe === 'string', `F1: biến không as const thì S phải là string và 'idel' lọt, nhận ${ma(f1.chanDoan)} ${f1.kieuProbe}`);
kiem(coMa(f2.chanDoan, 4104), `F2: tham số S[] phải từ chối biến as const bằng 4104, nhận ${ma(f2.chanDoan)}`);
kiem(coMa(f3.chanDoan, 2322) && f3ok.chanDoan.length === 0 && f3ok.kieuProbe === UNION4, `F3: readonly S[] + biến as const phải báo 2322 cho 'idel' và S = union 4 trạng thái, nhận ${ma(f3.chanDoan)} ${f3ok.kieuProbe}`);
// Chặn trường hợp S rộng thành string: initial thành never nên nơi gọi truyền mảng string[] bị báo lỗi.
const f4 = bienDich(`${KN_CHAN}${BIEN}const m = createMachine({ states: arr, initial: 'idle' });`);
const f4ok = bienDich(`${KN_CHAN}const m1 = createMachine({ ${DUNG} });\n${BIEN_CONST}const m2 = createMachine({ states: arr, initial: 'idle' });\nexport const probe = m2.current;`);
const f4sai = bienDich(`${KN_CHAN}const m = createMachine({ ${SAI} });`);
console.log(`[F4] initial: NoInfer<string extends S ? never : S>, biến không as const: chẩn đoán = ${ma(f4.chanDoan)}; thông điệp: ${f4.chanDoan[0] ? thongDiep(f4.chanDoan[0]) : '(không có)'}`);
console.log(`[F4] cùng chữ ký, lời gọi inline đúng và biến as const đúng: chẩn đoán = ${ma(f4ok.chanDoan)}, S = ${f4ok.kieuProbe}; inline 'idel': chẩn đoán = ${ma(f4sai.chanDoan)}`);
kiem(coMa(f4.chanDoan, 2322), `F4: chữ ký chặn string phải báo 2322 khi states là string[], nhận ${ma(f4.chanDoan)}`);
kiem(f4ok.chanDoan.length === 0 && f4ok.kieuProbe === UNION4, `F4: lời gọi đúng phải không lỗi, nhận ${ma(f4ok.chanDoan)} ${f4ok.kieuProbe}`);
kiem(coMa(f4sai.chanDoan, 2322), `F4: initial 'idel' vẫn phải báo 2322, nhận ${ma(f4sai.chanDoan)}`);

// ---------- G. Đo phạm vi ảnh hưởng trước khi phát hành ----------
console.log('--- G. Đếm lỗi mới trên các nơi gọi hiện có ---');
const NOI_GOI = `const a = createMachine({ ${DUNG} });
const b = createMachine({ ${SAI} });
${BIEN}const c = createMachine({ states: arr, initial: 'idel' });
`;
const gCu = bienDich(`${NGAY_THO}${NOI_GOI}`);
const gMoi = bienDich(`${KN_S}${NOI_GOI}`);
const gChan = bienDich(`${KN_CHAN}${NOI_GOI}`);
const dong = (r) => r.chanDoan.map((d) => d.file.getLineAndCharacterOfPosition(d.start).line + 1);
console.log(`[G1] 3 nơi gọi (inline đúng, inline 'idel', biến không as const + 'idel'): chữ ký cũ ${gCu.chanDoan.length} lỗi; readonly S[] + NoInfer<S> ${gMoi.chanDoan.length} lỗi ${ma(gMoi.chanDoan)}; thêm chặn string ${gChan.chanDoan.length} lỗi ${ma(gChan.chanDoan)}`);
kiem(gCu.chanDoan.length === 0, `G1: chữ ký cũ phải không lỗi nào, nhận ${ma(gCu.chanDoan)}`);
kiem(gMoi.chanDoan.length === 1 && coMa(gMoi.chanDoan, 2322), `G1: chữ ký NoInfer phải chỉ báo 1 lỗi (nơi gọi inline), nhận ${ma(gMoi.chanDoan)}`);
kiem(gChan.chanDoan.length === 2 && new Set(dong(gChan)).size === 2, `G1: chữ ký chặn string phải báo 2 lỗi ở 2 dòng, nhận ${ma(gChan.chanDoan)}`);

// ---------- I. Callback có tham số kiểu S (vị trí phản biến) ----------
console.log('--- I. Callback onEnter: (s: S) => void ---');
const CB = (kieuThamSo) => `${MACHINE}
export declare function createMachine<S extends string>(cfg: { states: readonly S[]; initial: NoInfer<S>; onEnter: (s: ${kieuThamSo}) => void }): Machine<S>;
`;
const i1 = bienDich(`${CB('S')}const m = createMachine({ ${DUNG}, onEnter: (s: string) => {} });\nexport const probe = m.current;`);
const i1sai = bienDich(`${CB('S')}const m = createMachine({ ${SAI}, onEnter: (s: string) => {} });`);
const i2 = bienDich(`${CB('S')}const m = createMachine({ ${DUNG}, onEnter: (s: 'idle') => {} });\nexport const probe = m.current;`);
const i3 = bienDich(`${CB('NoInfer<S>')}const m = createMachine({ ${DUNG}, onEnter: (s: 'idle') => {} });\nexport const probe = m.current;`);
console.log(`[I1] onEnter: (s: string) => …, initial 'idle': chẩn đoán = ${ma(i1.chanDoan)}; S = ${i1.kieuProbe}; initial 'idel': ${ma(i1sai.chanDoan)}`);
console.log(`[I2] onEnter: (s: 'idle') => …: chẩn đoán = ${ma(i2.chanDoan)}; S = ${i2.kieuProbe}; lỗi đầu: ${i2.chanDoan[0] ? thongDiep(i2.chanDoan[0]) : '-'}`);
console.log(`[I3] tham số callback bọc NoInfer<S>, onEnter: (s: 'idle') => …: chẩn đoán = ${ma(i3.chanDoan)}; S = ${i3.kieuProbe}`);
kiem(i1.chanDoan.length === 0 && i1.kieuProbe === UNION4, `I1: callback (s: string) không được làm rộng S, nhận ${ma(i1.chanDoan)} S = ${i1.kieuProbe}`);
kiem(coMa(i1sai.chanDoan, 2322), `I1: 'idel' vẫn phải báo 2322 khi có callback, nhận ${ma(i1sai.chanDoan)}`);
kiem(i2.kieuProbe === '"idle"' && i2.chanDoan.length === 3 && i2.chanDoan.every((d) => d.code === 2322), `I2: callback (s: 'idle') phải kéo S về "idle" và báo 3 lỗi 2322 ở states, nhận ${ma(i2.chanDoan)} S = ${i2.kieuProbe}`);
kiem(i3.kieuProbe === UNION4 && i3.chanDoan.length === 1 && coMa(i3.chanDoan, 2322), `I3: bọc NoInfer thì S giữ union 4 và lỗi 2322 ở callback, nhận ${ma(i3.chanDoan)} S = ${i3.kieuProbe}`);

// ---------- E. Hậu quả lúc chạy ----------
console.log('--- E. Chạy thật: initial không nằm trong states ---');
// Bản JS mà chữ ký ngây thơ ở A1 cho qua.
function createMachineJs(cfg) {
  let current = cfg.initial;
  return {
    get current() {
      return current;
    },
    send(to) {
      const allowed = cfg.transitions[current];
      if (!allowed.includes(to)) throw new Error(`không chuyển được ${current} -> ${to}`);
      current = to;
    },
  };
}
const transitions = { idle: ['loading'], loading: ['success', 'error'], success: [], error: ['idle'] };
const mJs = createMachineJs({ states: ['idle', 'loading', 'success', 'error'], initial: 'idel', transitions });
let loiChay = null;
try {
  mJs.send('loading');
} catch (e) {
  loiChay = e;
}
console.log(`[E1] states.includes(current) = ${['idle', 'loading', 'success', 'error'].includes(mJs.current)}; send('loading'): ${loiChay ? `${loiChay.name}: ${loiChay.message}` : 'không lỗi'}`);
kiem(loiChay instanceof TypeError, 'E1: send từ trạng thái không tồn tại phải ném TypeError');

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log(
  `✓ Repro js-29 đạt kỳ vọng (Node ${process.version}, TypeScript ${ts.version}): chữ ký ngây thơ suy S từ cả initial gõ sai nên không báo lỗi; ` +
    `as const không cứu được; NoInfer, tham số I extends S hay đối số kiểu tường minh đều báo 2322; NoInfer ở mọi vị trí làm S rơi về string; ` +
    `const type parameter suy ra tuple (readonly hay mutable theo ràng buộc) chỉ khi mảng viết ngay trong lời gọi; NoInfer bị xóa khỏi JS nhưng giữ trong .d.ts; ` +
    `initial sai làm send ném TypeError lúc chạy; states ở biến không as const làm S = string, tham số S[] từ chối biến as const (4104), readonly S[] thì nhận; ` +
    `chặn string extends S làm nơi gọi đó hiện lỗi khi đếm bằng tsc`,
);
