// Repro js-06: class field theo chuẩn dùng ngữ nghĩa define, không gọi setter của lớp cha;
// useDefineForClassFields của TypeScript đổi hành vi runtime khi đổi target.
// Chạy: cd content/repro/js-06 && node run.mjs  (thoát 0 nếu đúng kỳ vọng, 1 nếu sai)
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');

const loi = [];
const kiem = (dk, lyDo) => {
  if (!dk) loi.push(lyDo);
};

// ---------- A. JavaScript thuần trong Node: field của lớp con không gọi setter của lớp cha ----------
console.log(`--- A. Class field chạy thẳng trong Node ${process.version} (không qua TypeScript) ---`);
{
  class Field {
    _v = 0;
    soLanSet = 0;
    get value() {
      return this._v;
    }
    set value(v) {
      this.soLanSet++;
      this._v = Math.max(0, v); // setter kiểm tra: giá âm bị kẹp về 0
    }
  }
  class PriceField extends Field {
    value = -5; // khai báo lại bằng class field
  }
  const p = new PriceField();
  const moTa = Object.getOwnPropertyDescriptor(p, 'value');
  const laDataRieng = Object.hasOwn(p, 'value') && 'value' in moTa && !('set' in moTa);
  console.log(`[A1] field "value = -5" ở lớp con: setter chạy ${p.soLanSet} lần, p.value = ${p.value}, "value" là data property riêng trên instance = ${laDataRieng}`);
  kiem(p.soLanSet === 0, 'A1: field của lớp con không được gọi setter của lớp cha');
  kiem(p.value === -5, 'A1: giá trị phải là -5 vì không qua setter kẹp giá');
  kiem(laDataRieng, 'A1: field phải tạo data property riêng trên instance, che accessor trên prototype');

  p.value = -9; // gán sau khi tạo cũng không còn tới setter
  console.log(`[A2] gán p.value = -9 sau khi tạo: setter chạy ${p.soLanSet} lần, p.value = ${p.value}`);
  kiem(p.soLanSet === 0 && p.value === -9, 'A2: sau khi bị che, mọi lần gán sau cũng bỏ qua setter');

  class PriceFieldGanTrongConstructor extends Field {
    constructor() {
      super();
      this.value = -5; // gán, không phải define
    }
  }
  const q = new PriceFieldGanTrongConstructor();
  console.log(`[A3] gán "this.value = -5" trong constructor: setter chạy ${q.soLanSet} lần, q.value = ${q.value}, có "value" riêng = ${Object.hasOwn(q, 'value')}`);
  kiem(q.soLanSet === 1 && q.value === 0 && !Object.hasOwn(q, 'value'), 'A3: gán trong constructor phải đi qua setter');

  class AnimalHouse {
    constructor(a) {
      this.resident = a;
    }
  }
  class DogHouse extends AnimalHouse {
    resident; // khai báo lại không có initializer
  }
  const h = new DogHouse({ ten: 'Mực' });
  console.log(`[A4] lớp con khai báo lại "resident;" không initializer: h.resident = ${h.resident}`);
  kiem(h.resident === undefined, 'A4: field không initializer phải ghi đè giá trị lớp cha đã gán bằng undefined');

  // Accessor do thư viện cài lên prototype lúc chạy (kiểu reactive property)
  function reactive(C, ten) {
    Object.defineProperty(C.prototype, ten, {
      get() {
        return this['_' + ten];
      },
      set(v) {
        this['_' + ten] = v;
        this.requestUpdate();
      },
      configurable: true,
    });
  }
  class Model {
    soLanUpdate = 0;
    requestUpdate() {
      this.soLanUpdate++;
    }
  }
  reactive(Model, 'value');
  class PriceModel extends Model {
    value = 0;
  }
  const m = new PriceModel();
  m.value = 10;
  m.value = 20;
  console.log(`[A5] accessor cài lên prototype lúc chạy, lớp con có field "value = 0", gán 2 lần: requestUpdate chạy ${m.soLanUpdate} lần`);
  kiem(m.soLanUpdate === 0, 'A5: field che accessor cài lúc chạy nên requestUpdate không bao giờ chạy');
}

// ---------- B. Cùng một file TypeScript, đổi target / useDefineForClassFields ----------
console.log('--- B. Cùng mã TypeScript, biên dịch với các cấu hình khác nhau rồi chạy ---');
const NGUON_TS = `
class Field {
  _v = 0;
  soLanSet = 0;
  get value(): number { return this._v; }
  set value(v: number) { this.soLanSet++; this._v = Math.max(0, v); }
}
class PriceField extends Field {
  value = -5;
}
interface Animal { ten: string }
interface Dog extends Animal { sua(): string }
class AnimalHouse {
  resident: Animal;
  constructor(a: Animal) { this.resident = a; }
}
class DogHouse extends AnimalHouse {
  resident: Dog;
  constructor(d: Dog) { super(d); }
}
class DogHouseBang extends AnimalHouse {
  resident!: Dog;
  constructor(d: Dog) { super(d); }
}
class DogHouseDeclare extends AnimalHouse {
  declare resident: Dog;
  constructor(d: Dog) { super(d); }
}
const p = new PriceField();
const cho = { ten: 'Mực', sua: () => 'gâu' };
ketQua = {
  soLanSet: p.soLanSet,
  value: p.value,
  resident: new DogHouse(cho).resident,
  residentBang: new DogHouseBang(cho).resident,
  residentDeclare: new DogHouseDeclare(cho).resident,
};
`;

function bienDichVaChay(compilerOptions) {
  const { outputText } = ts.transpileModule(NGUON_TS, {
    compilerOptions: { module: ts.ModuleKind.None, ...compilerOptions },
    reportDiagnostics: false,
  });
  const ctx = { ketQua: null };
  vm.runInNewContext(outputText, ctx);
  return { js: outputText, ...ctx.ketQua };
}

const cauHinh = [
  { ten: 'target ES2017, không đặt useDefineForClassFields', opt: { target: ts.ScriptTarget.ES2017 }, kyVongDefine: false },
  { ten: 'target ES2022, không đặt useDefineForClassFields', opt: { target: ts.ScriptTarget.ES2022 }, kyVongDefine: true },
  { ten: 'target ES2022, useDefineForClassFields: false', opt: { target: ts.ScriptTarget.ES2022, useDefineForClassFields: false }, kyVongDefine: false },
  { ten: 'target ES2017, useDefineForClassFields: true', opt: { target: ts.ScriptTarget.ES2017, useDefineForClassFields: true }, kyVongDefine: true },
];
for (const [i, c] of cauHinh.entries()) {
  const r = bienDichVaChay(c.opt);
  const nhan = `B${i + 1}`;
  const dongPrice = r.js.split('\n').find((d) => /value = -5|"value"/.test(d))?.trim();
  console.log(`[${nhan}] ${c.ten} (TypeScript ${ts.version}):`);
  console.log(`      JS sinh ra cho field "value": ${dongPrice}`);
  console.log(`      setter chạy ${r.soLanSet} lần, value = ${r.value}, DogHouse.resident = ${r.resident ? r.resident.ten : r.resident}, DogHouseBang.resident = ${r.residentBang ? r.residentBang.ten : r.residentBang}, DogHouseDeclare.resident = ${r.residentDeclare ? r.residentDeclare.ten : r.residentDeclare}`);
  if (c.kyVongDefine) {
    kiem(r.soLanSet === 0 && r.value === -5, `${nhan}: với ngữ nghĩa define, setter của lớp cha không được chạy`);
    kiem(r.resident === undefined, `${nhan}: với ngữ nghĩa define, "resident: Dog" phải ghi đè thành undefined`);
    kiem(r.residentBang === undefined, `${nhan}: với ngữ nghĩa define, "resident!: Dog" vẫn sinh field và ghi đè thành undefined`);
  } else {
    kiem(r.soLanSet === 1 && r.value === 0, `${nhan}: với ngữ nghĩa gán, setter của lớp cha phải chạy và kẹp giá về 0`);
    kiem(r.resident && r.resident.ten === 'Mực', `${nhan}: với ngữ nghĩa gán, "resident: Dog" không initializer không sinh code nên giữ giá trị`);
    kiem(r.residentBang && r.residentBang.ten === 'Mực', `${nhan}: với ngữ nghĩa gán, "resident!: Dog" không sinh code nên giữ giá trị`);
  }
  kiem(r.residentDeclare && r.residentDeclare.ten === 'Mực', `${nhan}: "declare resident" không được sinh code, phải giữ giá trị lớp cha gán`);
}

// ---------- C. Kiểm kiểu: khi nào TypeScript báo lỗi 2610, khi nào im lặng ----------
console.log('--- C. Kiểm kiểu bằng TypeScript ---');
function chanDoan(code) {
  const options = { target: ts.ScriptTarget.ES2022, strict: true, noEmit: true, types: [] };
  const host = ts.createCompilerHost(options);
  const goc = host.getSourceFile.bind(host);
  host.getSourceFile = (ten, lang, ...rest) =>
    ten === 'main.ts' ? ts.createSourceFile(ten, code, lang) : goc(ten, lang, ...rest);
  const goc2 = host.fileExists.bind(host);
  host.fileExists = (ten) => ten === 'main.ts' || goc2(ten);
  const program = ts.createProgram(['main.ts'], options, host);
  // chỉ lấy chẩn đoán của chính file main.ts
  return ts.getPreEmitDiagnostics(program).filter((d) => d.file?.fileName === 'main.ts').map((d) => d.code);
}
{
  const thayAccessor = chanDoan(`
class Field {
  private _v = 0;
  get value(): number { return this._v; }
  set value(v: number) { this._v = Math.max(0, v); }
}
class PriceField extends Field { value = -5; }
export {};
`);
  console.log(`[C1] accessor khai báo trong class cha, lớp con khai báo field: mã lỗi = [${thayAccessor.join(', ')}]`);
  kiem(thayAccessor.includes(2610), 'C1: TypeScript phải báo lỗi 2610 khi field ghi đè accessor thấy được trong kiểu');

  const accessorLapLuc = chanDoan(`
// Thư viện cài getter/setter lên prototype lúc chạy (kiểu reactive property), kiểu chỉ thấy một property
function reactive(C: { prototype: object }, ten: string) {
  Object.defineProperty(C.prototype, ten, {
    get(this: any) { return this['_' + ten]; },
    set(this: any, v: unknown) { this['_' + ten] = v; this.requestUpdate(); },
  });
}
class Model {
  value!: number;
  requestUpdate(): void {}
}
reactive(Model, 'value');
class PriceModel extends Model { value = 0; }
export {};
`);
  console.log(`[C2] accessor cài lúc chạy, kiểu chỉ thấy property, lớp con khai báo field: mã lỗi = [${accessorLapLuc.join(', ')}]`);
  kiem(accessorLapLuc.length === 0, 'C2: TypeScript không thể thấy accessor cài lúc chạy nên không báo lỗi');
}

// ---------- D. tsc --showConfig in ra giá trị useDefineForClassFields suy ra từ target ----------
console.log('--- D. tsc --showConfig ---');
{
  const tsc = require.resolve('typescript/lib/tsc.js');
  const thuMuc = fs.mkdtempSync(path.join(os.tmpdir(), 'js06-'));
  try {
    fs.writeFileSync(path.join(thuMuc, 'a.ts'), 'export {};\n');
    for (const target of ['ES2017', 'ES2022']) {
      fs.writeFileSync(
        path.join(thuMuc, 'tsconfig.json'),
        JSON.stringify({ compilerOptions: { target }, files: ['a.ts'] }),
      );
      const r = spawnSync(process.execPath, [tsc, '--showConfig'], { cwd: thuMuc, encoding: 'utf8' });
      const cfg = JSON.parse(r.stdout);
      const udf = cfg.compilerOptions.useDefineForClassFields;
      console.log(`[D] target ${target}: useDefineForClassFields trong cấu hình cuối = ${udf === undefined ? '(không có, tức mặc định false)' : udf}`);
      // không có trong cấu hình cuối nghĩa là tắt (mặc định false)
      kiem((udf === true) === (target === 'ES2022'), `D: với target ${target}, --showConfig phải cho useDefineForClassFields ${target === 'ES2022' ? '= true' : 'không bật'}`);
    }
  } finally {
    fs.rmSync(thuMuc, { recursive: true, force: true });
  }
}

// ---------- E. Test chạy qua mọi lớp con: Object.hasOwn không đủ, cần kiểm hành vi và giá trị ----------
console.log('--- E. Test qua mọi lớp con (giả lập "import * as models" từ một barrel) ---');
{
  function reactive(C, ten) {
    Object.defineProperty(C.prototype, ten, {
      get() {
        return this['_' + ten];
      },
      set(v) {
        this['_' + ten] = v;
        this.soLanUpdate = (this.soLanUpdate ?? 0) + 1; // requestUpdate
      },
      configurable: true,
    });
  }
  class Model {}
  reactive(Model, 'value');
  class AnimalHouse extends Model {
    constructor(a) {
      super();
      this.resident = a;
    }
  }
  // Ngữ nghĩa define (class field JavaScript chuẩn), đúng như JS sinh ra khi target ES2022
  class PriceModel extends Model {
    value = 0; // hỏng: che accessor
  }
  class PriceModelDaSua extends Model {
    constructor() {
      super();
      this.value = 0; // đã sửa: gán sau super()
    }
  }
  class DogHouse extends AnimalHouse {
    resident; // hỏng: "resident: Dog" sinh field không initializer
  }
  class DogHouseDaSua extends AnimalHouse {} // đã sửa: "declare resident: Dog" không sinh code
  class CatHouse extends AnimalHouse {} // lớp con mới, chưa có fixture

  // models = kết quả của import * as models from './models/index.ts'
  const models = { Model, AnimalHouse, PriceModel, PriceModelDaSua, DogHouse, DogHouseDaSua, CatHouse, HANG_SO: 42 };
  const lopCon = Object.values(models).filter((v) => typeof v === 'function' && v.prototype instanceof Model);
  console.log(`[E1] lớp con tìm được bằng "prototype instanceof Model": ${lopCon.map((c) => c.name).join(', ')}`);
  kiem(lopCon.length === 6 && !lopCon.includes(Model), 'E1: phải tìm đủ 6 lớp con, không gồm Model và hằng số');

  const cho = { ten: 'Mực' };
  // fixture: cách tạo instance (kể cả constructor cần tham số) và giá trị lớp cha phải giữ
  const fixture = {
    AnimalHouse: { tao: () => new AnimalHouse(cho), giu: { resident: cho } },
    PriceModel: { tao: () => new PriceModel(), giu: {} },
    PriceModelDaSua: { tao: () => new PriceModelDaSua(), giu: {} },
    DogHouse: { tao: () => new DogHouse(cho), giu: { resident: cho } },
    DogHouseDaSua: { tao: () => new DogHouseDaSua(cho), giu: { resident: cho } },
  };
  const hong = {};
  const ghi = (ten, lyDo) => (hong[ten] ??= []).push(lyDo);
  for (const C of lopCon) {
    const f = fixture[C.name];
    if (!f) {
      ghi(C.name, 'thiếu fixture');
      continue;
    }
    const inst = f.tao();
    // 1. hành vi: gán value phải đi tới setter của Model (bắt field và accessor che setter)
    const truoc = inst.soLanUpdate ?? 0;
    inst.value = 1;
    if ((inst.soLanUpdate ?? 0) !== truoc + 1) ghi(C.name, 'gán value không gọi requestUpdate');
    // 2. giá trị lớp cha gán phải còn (bắt field khai báo lại ghi đè thành undefined)
    for (const [k, v] of Object.entries(f.giu)) if (inst[k] !== v) ghi(C.name, `${k} bị đổi thành ${inst[k]}`);
  }
  console.log(`[E2] lớp con trượt test: ${JSON.stringify(hong)}`);
  kiem(
    JSON.stringify(hong) ===
      JSON.stringify({ PriceModel: ['gán value không gọi requestUpdate'], DogHouse: ['resident bị đổi thành undefined'], CatHouse: ['thiếu fixture'] }),
    'E2: test phải bắt đúng PriceModel (che setter), DogHouse (resident = undefined) và CatHouse (thiếu fixture)',
  );
  const hasOwnHong = Object.hasOwn(new DogHouse(cho), 'resident');
  const hasOwnDaSua = Object.hasOwn(new DogHouseDaSua(cho), 'resident');
  console.log(`[E3] Object.hasOwn(instance, 'resident'): DogHouse (hỏng) = ${hasOwnHong}, DogHouseDaSua = ${hasOwnDaSua}`);
  kiem(hasOwnHong && hasOwnDaSua, 'E3: resident là thuộc tính riêng ở cả bản hỏng và bản đã sửa, nên Object.hasOwn không phân biệt được');
}

// ---------- F. Từ khóa accessor ở lớp con khi reactive() chỉ cài accessor trên Model ----------
console.log('--- F. "accessor value = 0" ở lớp con (biên dịch bằng TypeScript rồi chạy) ---');
{
  const NGUON_ACCESSOR = `
function reactive(C: any, ten: string) {
  Object.defineProperty(C.prototype, ten, {
    get(this: any) { return this['_' + ten]; },
    set(this: any, v: any) { this['_' + ten] = v; this.soLanUpdate = (this.soLanUpdate ?? 0) + 1; },
    configurable: true,
  });
}
class Model { declare value: number; soLanUpdate = 0; }
reactive(Model, 'value');
class PriceModel extends Model {
  accessor value = 0;
}
const m = new PriceModel();
m.value = 10;
m.value = 20;
ketQua = {
  soLanUpdate: m.soLanUpdate,
  value: m.value,
  hasOwn: Object.hasOwn(m, 'value'),
  accessorTrenLopCon: typeof Object.getOwnPropertyDescriptor(PriceModel.prototype, 'value')?.set === 'function',
};
`;
  for (const target of ['ES2022', 'ES2017']) {
    const { outputText } = ts.transpileModule(NGUON_ACCESSOR, {
      compilerOptions: { module: ts.ModuleKind.None, target: ts.ScriptTarget[target] },
      reportDiagnostics: false,
    });
    const ctx = { ketQua: null };
    vm.runInNewContext(outputText, ctx);
    const r = ctx.ketQua;
    console.log(`[F] target ${target}: requestUpdate chạy ${r.soLanUpdate} lần, value = ${r.value}, Object.hasOwn(m, 'value') = ${r.hasOwn}, PriceModel.prototype có setter "value" riêng = ${r.accessorTrenLopCon}`);
    kiem(r.soLanUpdate === 0 && r.value === 20, `F ${target}: accessor ở lớp con phải che setter của Model, requestUpdate chạy 0 lần`);
    kiem(!r.hasOwn && r.accessorTrenLopCon, `F ${target}: accessor nằm trên PriceModel.prototype, không phải thuộc tính riêng, nên Object.hasOwn không bắt được`);
  }
}

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log(
  '✓ Repro js-06 đạt kỳ vọng: field của lớp con tạo data property riêng và không gọi setter của lớp cha; field không initializer ghi đè thành undefined; với TypeScript, target ES2022 bật ngữ nghĩa define mặc định và đổi hành vi runtime của cùng một file; dấu ! không ngăn sinh field còn declare và gán trong constructor thì giữ hành vi cũ; lỗi 2610 chỉ bắt được accessor thấy trong kiểu; test hành vi và giá trị qua mọi lớp con bắt được cả hai kiểu hỏng còn Object.hasOwn thì không; accessor ở lớp con vẫn che setter cài trên Model',
);
