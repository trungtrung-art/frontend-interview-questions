// Repro js-12: closure sống lâu giữ biến mà chỉ closure "anh em" dùng tới,
// vì các closure tạo trong cùng một phạm vi dùng chung một Context của V8.
// Chạy: cd content/repro/js-12 && node run.mjs  (thoát 0 khi đúng kỳ vọng, 1 khi sai)
//
// Cách đo:
// - WeakRef trỏ tới "mảng lớn". Sau một vòng macrotask (WeakRef chỉ được giữ chắc tới hết job hiện tại)
//   gọi gc() toàn phần rồi xem deref() còn trả về đối tượng hay không.
// - v8.writeHeapSnapshot(): đọc retainer của mảng lớn để thấy chuỗi
//   closure onTick --context--> system / Context --duLieu--> MangLon.
import v8 from 'node:v8';
import vm from 'node:vm';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setImmediate as choVongSau } from 'node:timers/promises';

v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc');

let loi = 0;
function kiem(dieuKien, thongBao) {
  if (!dieuKien) {
    loi++;
    console.log(`✗ ${thongBao}`);
  }
}

// Đối tượng "dữ liệu lớn" có tên class riêng để tìm trong heap snapshot.
class MangLon {
  constructor(n) {
    this.giaTri = new Float64Array(n); // 8 byte mỗi phần tử
    this.giaTri.fill(1);
  }
}
const KICH_THUOC = 1_000_000; // khoảng 8 MB mỗi mảng

// "Bus" sống lâu: nơi đăng ký callback, tồn tại suốt vòng đời ứng dụng.
const bus = new Set();
function dangKy(cb) {
  bus.add(cb);
  return () => bus.delete(cb);
}
let soTick = 0;

// ---------- Các biến thể của cùng một hàm khởi tạo widget ----------

// A0: dùng mảng lớn trực tiếp trong thân hàm, không closure nào đọc nó.
function a0_khongClosureNaoDoc() {
  const duLieu = new MangLon(KICH_THUOC);
  let tong = 0;
  for (let i = 0; i < duLieu.giaTri.length; i++) tong += duLieu.giaTri[i];
  dangKy(function onTick() { soTick++; });
  return { ref: new WeakRef(duLieu), tong };
}

// A1: một closure ngắn hạn (tinhTong) đọc mảng lớn; closure sống lâu (onTick) KHÔNG đọc nó.
function a1_closureAnhEm() {
  const duLieu = new MangLon(KICH_THUOC);
  const tinhTong = () => duLieu.giaTri.reduce((s, x) => s + x, 0);
  const tong = tinhTong(); // dùng xong, tinhTong không được giữ ở đâu
  dangKy(function onTick() { soTick++; });
  return { ref: new WeakRef(duLieu), tong };
}

// B1 (sửa): gán null sau khi dùng xong.
function b1_ganNull() {
  let duLieu = new MangLon(KICH_THUOC);
  const tinhTong = () => duLieu.giaTri.reduce((s, x) => s + x, 0);
  const tong = tinhTong();
  const ref = new WeakRef(duLieu);
  duLieu = null;
  dangKy(function onTick() { soTick++; });
  return { ref, tong };
}

// B2 (sửa): tách phạm vi. Callback sống lâu được tạo trong một hàm không chứa mảng lớn.
function taoOnTick() {
  return function onTick() { soTick++; };
}
function tinhTongMang(duLieu) {
  return duLieu.giaTri.reduce((s, x) => s + x, 0);
}
function b2_tachPhamVi() {
  const duLieu = new MangLon(KICH_THUOC);
  const tong = (() => tinhTongMang(duLieu))(); // closure ngắn hạn vẫn có, nhưng onTick không ở chung phạm vi
  dangKy(taoOnTick());
  return { ref: new WeakRef(duLieu), tong };
}

// B3: giữ nguyên A1 nhưng hủy đăng ký callback sống lâu.
function b3_huyDangKy() {
  const kq = a1_closureAnhEm();
  // callback vừa đăng ký là phần tử cuối của bus
  const cuoi = [...bus].at(-1);
  bus.delete(cuoi);
  return kq;
}

// C1 (bẫy): đổi arrow thành function khai báo rồi .bind — vẫn tạo trong cùng phạm vi.
function c1_bind() {
  const duLieu = new MangLon(KICH_THUOC);
  const tinhTong = () => duLieu.giaTri.reduce((s, x) => s + x, 0);
  const tong = tinhTong();
  function tick(buoc) { soTick += buoc; }
  dangKy(tick.bind(null, 1));
  return { ref: new WeakRef(duLieu), tong };
}

// C2 (bẫy): bọc callback trong một khối { } hoặc một hàm lồng bên trong cùng hàm.
function c2_hamLong() {
  const duLieu = new MangLon(KICH_THUOC);
  const tinhTong = () => duLieu.giaTri.reduce((s, x) => s + x, 0);
  const tong = tinhTong();
  function taoCallback() {
    const buoc = 1;
    return function onTick() { soTick += buoc; };
  }
  dangKy(taoCallback());
  return { ref: new WeakRef(duLieu), tong };
}

async function conSong(ref) {
  await choVongSau(); // hết job hiện tại thì WeakRef mới thôi giữ chắc đối tượng
  gc();
  await choVongSau();
  gc();
  return ref.deref() !== undefined;
}

async function chayBienThe(ten, ham) {
  bus.clear();
  const { ref, tong } = ham();
  kiem(tong === KICH_THUOC, `${ten}: tổng phải bằng ${KICH_THUOC}`);
  const song = await conSong(ref);
  bus.clear();
  return song;
}

// ---------- Đọc heap snapshot ----------
function docSnapshot() {
  // writeHeapSnapshot ghi đồng bộ ra file tạm, đọc lại rồi xóa.
  const tep = v8.writeHeapSnapshot(path.join(os.tmpdir(), `js-12-${process.pid}.heapsnapshot`));
  try {
    return JSON.parse(fs.readFileSync(tep, 'utf8'));
  } finally {
    fs.rmSync(tep, { force: true });
  }
}

function phanTichSnapshot(snap) {
  const meta = snap.snapshot.meta;
  const nf = meta.node_fields.length;
  const ef = meta.edge_fields.length;
  const nodeTypes = meta.node_types[0];
  const edgeTypes = meta.edge_types[0];
  const iType = meta.node_fields.indexOf('type');
  const iName = meta.node_fields.indexOf('name');
  const iEdgeCount = meta.node_fields.indexOf('edge_count');
  const iEType = meta.edge_fields.indexOf('type');
  const iEName = meta.edge_fields.indexOf('name_or_index');
  const iETo = meta.edge_fields.indexOf('to_node');
  const { nodes, edges, strings } = snap;

  // Lập danh sách retainer (ngược chiều cạnh).
  const retainers = new Map();
  let e = 0;
  for (let n = 0; n < nodes.length; n += nf) {
    const cnt = nodes[n + iEdgeCount];
    for (let k = 0; k < cnt; k++, e += ef) {
      const to = edges[e + iETo];
      const et = edgeTypes[edges[e + iEType]];
      if (et === 'weak') continue;
      const nameOrIdx = edges[e + iEName];
      const tenCanh = et === 'element' || et === 'hidden' ? String(nameOrIdx) : strings[nameOrIdx];
      if (!retainers.has(to)) retainers.set(to, []);
      retainers.get(to).push({ from: n, tenCanh, kieuCanh: et });
    }
  }
  const moTa = (n) => ({ kieu: nodeTypes[nodes[n + iType]], ten: strings[nodes[n + iName]] });

  const mangLon = [];
  for (let n = 0; n < nodes.length; n += nf) {
    const d = moTa(n);
    if (d.kieu === 'object' && d.ten === 'MangLon') mangLon.push(n);
  }
  const chuoi = mangLon.map((n) => {
    const r1 = (retainers.get(n) || []).map((r) => ({ ...r, ...moTa(r.from) }));
    const ctx = r1.find((r) => r.ten === 'system / Context');
    let r2 = [];
    if (ctx) r2 = (retainers.get(ctx.from) || []).map((r) => ({ ...r, ...moTa(r.from) }));
    return { r1, ctx, r2 };
  });
  return chuoi;
}

// ---------- Chạy ----------
console.log(`Node ${process.version}, V8 ${process.versions.v8}`);

console.log('--- A. Closure sống lâu và closure anh em ---');
const a0 = await chayBienThe('A0', a0_khongClosureNaoDoc);
console.log(`[A0] không closure nào đọc duLieu, onTick vẫn đăng ký: mảng lớn còn sống sau gc = ${a0}`);
kiem(a0 === false, 'A0: không closure nào đọc duLieu thì mảng phải được thu gom');

const a1 = await chayBienThe('A1', a1_closureAnhEm);
console.log(`[A1] tinhTong (đã xong) đọc duLieu, onTick (sống lâu) không đọc: mảng lớn còn sống sau gc = ${a1}`);
kiem(a1 === true, 'A1: closure anh em đọc duLieu thì onTick sống lâu phải giữ mảng qua Context chung');

// A2: 20 widget, đếm số mảng lớn còn sống.
bus.clear();
const refs = [];
for (let i = 0; i < 20; i++) refs.push(a1_closureAnhEm().ref);
await choVongSau();
gc();
await choVongSau();
gc();
const conLai = refs.filter((r) => r.deref() !== undefined).length;
console.log(`[A2] tạo 20 widget kiểu A1 và giữ 20 onTick: số mảng lớn còn sống = ${conLai}/20`);
kiem(conLai === 20, 'A2: cả 20 mảng phải còn sống khi 20 onTick còn đăng ký');
bus.clear();
await choVongSau();
gc();
await choVongSau();
gc();
const sauKhiXoa = refs.filter((r) => r.deref() !== undefined).length;
console.log(`[A2] sau khi xóa hết callback khỏi bus: số mảng lớn còn sống = ${sauKhiXoa}/20`);
kiem(sauKhiXoa === 0, 'A2: xóa callback thì cả 20 mảng phải được thu gom');

console.log('--- A3. Heap snapshot: chuỗi retainer của MangLon ---');
bus.clear();
const giuLai = a1_closureAnhEm(); // giữ một widget kiểu A1 để chụp
await choVongSau();
gc();
const chuoi = phanTichSnapshot(docSnapshot());
const c0 = chuoi[0];
kiem(chuoi.length === 1, `A3: snapshot phải có đúng 1 MangLon còn sống (thấy ${chuoi.length})`);
if (c0) {
  console.log(`[A3] retainer của MangLon: ${c0.r1.map((r) => `${r.ten} --${r.tenCanh}-->`).join(', ')}`);
  console.log(`[A3] retainer của Context đó: ${c0.r2.map((r) => `${r.kieu}:${r.ten} --${r.tenCanh}-->`).join(', ')}`);
  kiem(c0.ctx && c0.ctx.tenCanh === 'duLieu', 'A3: MangLon phải bị giữ bởi system / Context qua cạnh tên duLieu');
  kiem(
    c0.r2.some((r) => r.kieu === 'closure' && r.ten === 'onTick' && r.tenCanh === 'context'),
    'A3: Context phải bị giữ bởi closure onTick qua cạnh context',
  );
  kiem(
    !c0.r2.some((r) => r.ten === 'tinhTong'),
    'A3: tinhTong đã chết nên không được xuất hiện trong retainer',
  );
}
bus.clear();
void giuLai;

console.log('--- B. Cách sửa ---');
const b1 = await chayBienThe('B1', b1_ganNull);
console.log(`[B1] gán duLieu = null sau khi dùng: mảng lớn còn sống sau gc = ${b1}`);
kiem(b1 === false, 'B1: gán null thì mảng phải được thu gom');
const b2 = await chayBienThe('B2', b2_tachPhamVi);
console.log(`[B2] tạo onTick trong hàm không chứa duLieu: mảng lớn còn sống sau gc = ${b2}`);
kiem(b2 === false, 'B2: tách phạm vi thì mảng phải được thu gom');
const b3 = await chayBienThe('B3', b3_huyDangKy);
console.log(`[B3] giữ code A1 nhưng hủy đăng ký onTick: mảng lớn còn sống sau gc = ${b3}`);
kiem(b3 === false, 'B3: hủy đăng ký thì mảng phải được thu gom');

console.log('--- C. Bẫy: đổi hình thức callback nhưng vẫn tạo trong cùng phạm vi ---');
const c1 = await chayBienThe('C1', c1_bind);
console.log(`[C1] function khai báo + .bind trong cùng hàm: mảng lớn còn sống sau gc = ${c1}`);
kiem(c1 === true, 'C1: .bind không cắt được Context chung, mảng phải còn sống');
const c2 = await chayBienThe('C2', c2_hamLong);
console.log(`[C2] onTick tạo trong hàm lồng bên trong cùng hàm: mảng lớn còn sống sau gc = ${c2}`);
kiem(c2 === true, 'C2: Context của hàm lồng trỏ lên Context cha, mảng phải còn sống');

if (loi > 0) {
  console.log(`✗ Repro js-12 không đạt kỳ vọng (${loi} lỗi)`);
  process.exit(1);
}
console.log(
  '✓ Repro js-12 đạt kỳ vọng: closure sống lâu giữ mảng lớn qua Context chung khi một closure anh em đọc mảng đó; ' +
    'gán null, tách phạm vi hoặc hủy đăng ký thì mảng được thu gom; .bind hay hàm lồng trong cùng phạm vi không cứu được',
);
