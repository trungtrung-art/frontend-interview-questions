// Repro js-07: polyfill tự viết trên Array.prototype va chạm với method chuẩn cùng tên.
// Mỗi "trình duyệt" là một realm riêng tạo bằng node:vm (có bộ built-in riêng).
// - Realm "cũ": xóa Array.prototype.toSorted và findLast để giả lập engine trước ES2023.
// - Realm "mới": giữ nguyên method chuẩn.
// Chạy: cd content/repro/js-07 && node run.mjs  (thoát 0 khi đúng kỳ vọng, 1 khi sai)
import vm from 'node:vm';

let loi = 0;
function kiem(dieuKien, thongBao) {
  if (!dieuKien) {
    loi++;
    console.log(`✗ ${thongBao}`);
  }
}

// File polyfill cũ của codebase (viết từ trước khi có chuẩn).
const POLYFILL_CU = `
// (1) Có kiểm tra tồn tại, nhưng ngữ nghĩa khác chuẩn: sắp xếp TẠI CHỖ và trả về chính mảng.
if (!Array.prototype.toSorted) {
  Array.prototype.toSorted = function (cmp) { return this.sort(cmp); };
}
// (2) Ghi đè vô điều kiện, trả về null khi không tìm thấy.
Array.prototype.findLast = function (pred) {
  for (var i = this.length - 1; i >= 0; i--) if (pred(this[i])) return this[i];
  return null;
};
// (3) Lớp danh sách tự viết chép mọi method "tiện ích" của Array.prototype bằng for...in.
function RowList(rows) { this.rows = rows; }
for (var k in Array.prototype) {
  RowList.prototype[k] = (function (name) {
    return function () { return Array.prototype[name].apply(this.rows, arguments); };
  })(k);
}
`;

// Code của hai màn hình dựa vào hành vi của bản tự viết.
const MAN_HINH = `
var ketQua = {};
// Màn hình A: gọi toSorted rồi render chính mảng cũ (dựa vào việc sắp xếp tại chỗ).
var rows = [{ d: 3 }, { d: 1 }, { d: 2 }];
rows.toSorted(function (a, b) { return a.d - b.d; });
ketQua.manHinhA = rows.map(function (r) { return r.d; }).join(',');
// Màn hình B: dùng findLast qua RowList.
try {
  var r = new RowList([{ d: 1 }, { d: 5 }, { d: 2 }]).findLast(function (x) { return x.d > 3; });
  ketQua.manHinhB = 'tìm được d=' + r.d;
} catch (e) {
  ketQua.manHinhB = e.constructor.name + ': ' + e.message;
}
ketQua.keysProto = Object.keys(Array.prototype);
var dFind = Object.getOwnPropertyDescriptor(Array.prototype, 'findLast');
ketQua.findLastEnumerable = dFind.enumerable;
ketQua.toSortedNative = Function.prototype.toString.call(Array.prototype.toSorted).indexOf('[native code]') !== -1;
ketQua.findLastNative = Function.prototype.toString.call(Array.prototype.findLast).indexOf('[native code]') !== -1;
var forIn = [];
for (var key in [10, 20]) forIn.push(key);
ketQua.forIn = forIn.join(',');
JSON.stringify(ketQua);
`;

function taoRealm(loai) {
  const ctx = vm.createContext({});
  if (loai === 'cu') {
    vm.runInContext('delete Array.prototype.toSorted; delete Array.prototype.findLast;', ctx);
  }
  return ctx;
}

function chay(loai, ...nguon) {
  const ctx = taoRealm(loai);
  let kq;
  for (const s of nguon) kq = vm.runInContext(s, ctx);
  return { ctx, kq: JSON.parse(kq) };
}

// ---------- A. Cùng code, hai realm, hai kết quả ----------
console.log('--- A. Cùng polyfill cũ, cùng code màn hình, chạy trên realm cũ và realm mới ---');
const cu = chay('cu', POLYFILL_CU, MAN_HINH).kq;
const moi = chay('moi', POLYFILL_CU, MAN_HINH).kq;
console.log(`[A1] màn hình A (thứ tự render): realm cũ = ${cu.manHinhA}, realm mới = ${moi.manHinhA}`);
console.log(`[A2] màn hình B: realm cũ = "${cu.manHinhB}", realm mới = "${moi.manHinhB}"`);
kiem(cu.manHinhA === '1,2,3', 'A1: realm cũ phải sắp xếp tại chỗ thành 1,2,3');
kiem(moi.manHinhA === '3,1,2', 'A1: realm mới phải giữ nguyên 3,1,2 vì toSorted chuẩn không sửa mảng gốc');
kiem(cu.manHinhB === 'tìm được d=5', 'A2: realm cũ phải tìm được d=5 qua RowList');
kiem(/^TypeError/.test(moi.manHinhB), 'A2: realm mới phải ném TypeError vì RowList không chép được findLast');

// ---------- B. Vì sao: enumerable ----------
console.log('--- B. Thuộc tính enumerable của Array.prototype ---');
console.log(`[B1] Object.keys(Array.prototype): realm cũ = [${cu.keysProto}], realm mới = [${moi.keysProto}]`);
console.log(`[B2] findLast sau khi gán đè: enumerable ở realm cũ = ${cu.findLastEnumerable}, ở realm mới = ${moi.findLastEnumerable}`);
console.log(`[B3] for...in trên [10, 20]: realm cũ = ${cu.forIn}, realm mới = ${moi.forIn}`);
kiem(cu.keysProto.join(',') === 'toSorted,findLast', 'B1: realm cũ phải có hai thuộc tính enumerable do gán tạo ra');
kiem(moi.keysProto.length === 0, 'B1: realm mới không được có thuộc tính enumerable nào');
kiem(cu.findLastEnumerable === true, 'B2: gán tạo thuộc tính mới thì enumerable = true');
kiem(moi.findLastEnumerable === false, 'B2: gán đè thuộc tính non-enumerable có sẵn thì vẫn non-enumerable');
kiem(cu.forIn === '0,1,toSorted,findLast', 'B3: for...in ở realm cũ phải lộ hai method tự viết');
kiem(moi.forIn === '0,1', 'B3: for...in ở realm mới chỉ có chỉ số');

// ---------- C. Nhận diện bản đang chạy ----------
console.log('--- C. Nhận diện bản native hay bản tự viết ---');
console.log(`[C1] realm mới: toSorted là native = ${moi.toSortedNative}, findLast là native = ${moi.findLastNative}`);
kiem(moi.toSortedNative === true, 'C1: toSorted ở realm mới phải là native (polyfill có guard đã bỏ qua)');
kiem(moi.findLastNative === false, 'C1: findLast ở realm mới phải là bản tự viết (đã bị ghi đè)');

// Kiểm kê: so với một realm sạch (chưa chạy code nào của app).
const KIEM_KE = `
(function (sach) {
  var tenSach = Object.getOwnPropertyNames(sach);
  var hienTai = Object.getOwnPropertyNames(Array.prototype);
  var themMoi = [], deNative = [];
  hienTai.forEach(function (ten) {
    var v = Object.getOwnPropertyDescriptor(Array.prototype, ten).value;
    if (tenSach.indexOf(ten) === -1) themMoi.push(ten);
    else if (typeof v === 'function' && Function.prototype.toString.call(v).indexOf('[native code]') === -1) deNative.push(ten);
  });
  return JSON.stringify({ themMoi: themMoi, deNative: deNative });
})
`;
const sach = vm.runInContext('Array.prototype', vm.createContext({}));
function kiemKe(loai) {
  const ctx = taoRealm(loai);
  vm.runInContext(POLYFILL_CU, ctx);
  return JSON.parse(vm.runInContext(KIEM_KE, ctx)(sach));
}
const kkMoi = kiemKe('moi');
console.log(`[C2] kiểm kê lúc chạy ở realm mới so với realm sạch: thêm mới = [${kkMoi.themMoi}], đè lên native = [${kkMoi.deNative}]`);
kiem(kkMoi.themMoi.length === 0 && kkMoi.deNative.join(',') === 'findLast',
  'C2: kiểm kê lúc chạy ở realm mới chỉ thấy findLast, không thấy toSorted');
// Kiểm kê tĩnh: tên được gán vào Array.prototype trong mã nguồn, giao với tên đã có trong chuẩn.
const tenGan = [...POLYFILL_CU.matchAll(/Array\.prototype\.(\w+)\s*=/g)].map((m) => m[1]);
const tenSach = new Set(vm.runInContext('Object.getOwnPropertyNames(Array.prototype)', vm.createContext({})));
const vaCham = [...new Set(tenGan)].filter((t) => tenSach.has(t));
console.log(`[C3] kiểm kê tĩnh mã nguồn: tên gán vào Array.prototype trùng tên chuẩn = [${vaCham}]`);
kiem(vaCham.join(',') === 'toSorted,findLast', 'C3: kiểm kê tĩnh phải bắt cả toSorted lẫn findLast');

// ---------- D. Bẫy: bỏ guard để bản tự viết luôn thắng ----------
console.log('--- D. Bẫy: ép bản tự viết đè lên native ở mọi trình duyệt ---');
const POLYFILL_DE = `Array.prototype.toSorted = function (cmp) { return this.sort(cmp); };`;
// Thư viện bên thứ ba viết theo chuẩn: toSorted không được đụng vào mảng của người gọi.
const THU_VIEN = `
function top2(list) { return list.toSorted(function (a, b) { return b - a; }).slice(0, 2); }
var goc = [5, 9, 1, 7];
var top = top2(goc);
JSON.stringify({ top: top.join(','), goc: goc.join(','), enumerable: Object.getOwnPropertyDescriptor(Array.prototype, 'toSorted').enumerable });
`;
const deMoi = JSON.parse(vm.runInContext(POLYFILL_DE + THU_VIEN, taoRealm('moi')));
const chuanMoi = JSON.parse(vm.runInContext(THU_VIEN, taoRealm('moi')));
console.log(`[D1] thư viện gọi toSorted theo chuẩn: native → mảng gốc = ${chuanMoi.goc}; bản tự viết đè lên → mảng gốc = ${deMoi.goc}`);
console.log(`[D2] toSorted sau khi gán đè ở realm mới: enumerable = ${deMoi.enumerable}`);
kiem(chuanMoi.goc === '5,9,1,7', 'D1: với native, mảng gốc của người gọi phải giữ nguyên');
kiem(deMoi.goc === '9,7,5,1', 'D1: với bản tự viết đè lên, mảng gốc của người gọi bị sắp xếp lại');
kiem(deMoi.enumerable === false, 'D2: gán đè native vẫn giữ non-enumerable');

// ---------- E. Cách sửa: hàm tiện ích thuần + polyfill đúng chuẩn ----------
console.log('--- E. Sau khi sửa: hàm tiện ích thuần, polyfill đúng chuẩn và non-enumerable ---');
const POLYFILL_DUNG = `
if (!Array.prototype.toSorted) {
  Object.defineProperty(Array.prototype, 'toSorted', {
    // Array.from thay vì slice: slice đi qua Symbol.species, còn toSorted chuẩn luôn tạo Array thường.
    value: function toSorted(cmp) { return Array.from(this).sort(cmp); },
    writable: true, configurable: true, enumerable: false
  });
}
`;
const HAM_TIEN_ICH = `
function timCuoi(list, pred) {
  for (var i = list.length - 1; i >= 0; i--) if (pred(list[i])) return list[i];
  return null;
}
function RowList(rows) { this.rows = rows; }
RowList.prototype.timCuoi = function (pred) { return timCuoi(this.rows, pred); };
`;
const MAN_HINH_SUA = `
var ketQua = {};
var rows = [{ d: 3 }, { d: 1 }, { d: 2 }];
rows.sort(function (a, b) { return a.d - b.d; }); // cần sắp xếp tại chỗ thì gọi thẳng sort
ketQua.manHinhA = rows.map(function (r) { return r.d; }).join(',');
var sapXep = [3, 1, 2].toSorted(function (a, b) { return a - b; });
ketQua.toSorted = sapXep.join(',');
var r = new RowList([{ d: 1 }, { d: 5 }, { d: 2 }]).timCuoi(function (x) { return x.d > 3; });
ketQua.manHinhB = 'tìm được d=' + r.d;
ketQua.khongThay = String(timCuoi([1, 2], function (x) { return x > 9; }));
ketQua.keysProto = Object.keys(Array.prototype);
JSON.stringify(ketQua);
`;
const suaCu = chay('cu', POLYFILL_DUNG, HAM_TIEN_ICH, MAN_HINH_SUA).kq;
const suaMoi = chay('moi', POLYFILL_DUNG, HAM_TIEN_ICH, MAN_HINH_SUA).kq;
console.log(`[E1] realm cũ = ${JSON.stringify(suaCu)}`);
console.log(`[E1] realm mới = ${JSON.stringify(suaMoi)}`);
kiem(JSON.stringify(suaCu) === JSON.stringify(suaMoi), 'E1: sau khi sửa, hai realm phải cho cùng kết quả');
kiem(suaMoi.manHinhA === '1,2,3' && suaMoi.manHinhB === 'tìm được d=5' && suaMoi.khongThay === 'null',
  'E1: màn hình A, B và giá trị null khi không tìm thấy phải giữ đúng hành vi cũ');
kiem(suaCu.keysProto.length === 0 && suaMoi.keysProto.length === 0, 'E1: Object.keys(Array.prototype) phải rỗng ở cả hai realm');
// Kiểm kê so với realm sạch sau khi sửa. Ở realm cũ, polyfill đúng chuẩn không phải [native code]
// nên bị xếp vào "đè lên native"; test kiểm kê phải trừ danh sách trắng các polyfill đúng chuẩn.
const DANH_SACH_TRANG = ['toSorted'];
function kiemKeSauSua(loai) {
  const ctx = taoRealm(loai);
  for (const s of [POLYFILL_DUNG, HAM_TIEN_ICH]) vm.runInContext(s, ctx);
  const kk = JSON.parse(vm.runInContext(KIEM_KE, ctx)(sach));
  const conLai = [...kk.themMoi, ...kk.deNative].filter((t) => !DANH_SACH_TRANG.includes(t));
  return { ...kk, conLai };
}
const kkSuaCu = kiemKeSauSua('cu');
const kkSuaMoi = kiemKeSauSua('moi');
console.log(`[E2] kiểm kê sau khi sửa: realm cũ = ${JSON.stringify(kkSuaCu)}, realm mới = ${JSON.stringify(kkSuaMoi)}, danh sách trắng = [${DANH_SACH_TRANG}]`);
kiem(kkSuaMoi.themMoi.length === 0 && kkSuaMoi.deNative.length === 0, 'E2: realm mới sau khi sửa, kiểm kê phải rỗng hoàn toàn');
kiem(kkSuaCu.themMoi.length === 0 && kkSuaCu.deNative.join(',') === 'toSorted',
  'E2: realm cũ sau khi sửa, kiểm kê chỉ còn polyfill đúng chuẩn toSorted');
kiem(kkSuaCu.conLai.length === 0 && kkSuaMoi.conLai.length === 0, 'E2: trừ danh sách trắng thì kiểm kê rỗng ở cả hai realm');

// ---------- F. Phương án class RowList extends Array ----------
console.log('--- F. Phương án class RowList extends Array: toSorted trả Array thường, filter trả RowList ---');
const LOP_CON = `
class RowList extends Array {
  timCuoi(pred) {
    for (let i = this.length - 1; i >= 0; i--) if (pred(this[i])) return this[i];
    return null;
  }
}
const list = RowList.from([3, 1, 2]);
const daSap = list.toSorted((a, b) => a - b);
const loc = list.filter((x) => x > 1);
JSON.stringify({
  toSortedLaRowList: daSap instanceof RowList,
  toSortedLaMang: Array.isArray(daSap),
  toSortedCoTimCuoi: typeof daSap.timCuoi,
  filterLaRowList: loc instanceof RowList,
  filterCoTimCuoi: typeof loc.timCuoi,
  goc: list.join(','),
  daSap: daSap.join(','),
  keysProto: Object.keys(Array.prototype)
});
`;
const lopMoi = JSON.parse(vm.runInContext(LOP_CON, taoRealm('moi')));
const lopCu = chay('cu', POLYFILL_DUNG, LOP_CON).kq;
console.log(`[F1] realm mới (native) = ${JSON.stringify(lopMoi)}`);
console.log(`[F1] realm cũ (polyfill đúng chuẩn) = ${JSON.stringify(lopCu)}`);
kiem(lopMoi.toSortedLaRowList === false && lopMoi.toSortedLaMang === true && lopMoi.toSortedCoTimCuoi === 'undefined',
  'F1: toSorted trên subclass phải trả Array thường, không có method của RowList');
kiem(lopMoi.filterLaRowList === true && lopMoi.filterCoTimCuoi === 'function',
  'F1: filter trên subclass phải trả RowList (qua Symbol.species)');
kiem(lopMoi.goc === '3,1,2' && lopMoi.daSap === '1,2,3', 'F1: toSorted không sửa mảng gốc');
kiem(lopMoi.keysProto.length === 0, 'F1: extends Array không thêm gì vào Array.prototype');
kiem(JSON.stringify(lopCu) === JSON.stringify(lopMoi), 'F1: polyfill đúng chuẩn phải cho cùng kết quả với native trên subclass');

if (loi > 0) {
  console.log(`✗ Repro js-07 có ${loi} kiểm tra sai`);
  process.exit(1);
}
console.log('✓ Repro js-07 đạt kỳ vọng: cùng polyfill cũ cho kết quả khác nhau giữa realm cũ và realm mới (toSorted có guard nhường cho native khác ngữ nghĩa; findLast gán đè vẫn non-enumerable nên for...in không chép được); bỏ guard thì làm hỏng code viết theo chuẩn; hàm tiện ích thuần cộng polyfill đúng chuẩn cho cùng kết quả ở cả hai realm; class extends Array: toSorted trả Array thường, filter trả RowList');
