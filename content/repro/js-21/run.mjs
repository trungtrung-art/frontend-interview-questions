// Repro js-21: dual package hazard. Một gói phát hành cả ESM lẫn CommonJS qua điều kiện "import"/"require",
// ứng dụng import gói còn một dependency require gói: hai bản cùng chạy, instanceof sai, store khởi tạo hai lần.
// So với ba cách đóng gói: wrapper ESM bọc CommonJS, "module-sync" cho require(esm), và hai bản có thương hiệu Symbol.for.
// Không cần mạng, không cài gói: các gói giả nằm trong goi/ và được nạp theo tên bằng self-reference.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in "✗ ..." và thoát 1.
import { spawnSync } from 'node:child_process';
import { dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const loi = [];
const kiem = (dieuKien, moTa) => {
  if (!dieuKien) loi.push(moTa);
};
const in_ = (nhan, noiDung) => console.log(`[${nhan}] ${noiDung}`);

const goc = dirname(fileURLToPath(import.meta.url));
const tuongDoi = (p) => relative(goc, p.startsWith('file:') ? fileURLToPath(p) : p).split(sep).join('/');
const nhatKy = (tien) => (globalThis.__js21NhatKy ?? []).filter((x) => x.startsWith(`${tien}:`));

// Mô phỏng: ứng dụng (ESM) import gói, một plugin (CommonJS) require gói, plugin ném lỗi của thư viện,
// ứng dụng bắt lỗi và kiểm instanceof bằng class nó import được.
async function thu(tenThuMuc) {
  const noi = await import(`./goi/${tenThuMuc}/noi.mjs`);
  const app = await noi.quaImport();
  const plugin = noi.quaRequire();
  let loiBat;
  try {
    plugin.lamViecLoi();
  } catch (e) {
    loiBat = e;
  }
  plugin.store.duLieu.set('nguoiDung', 'an');
  return {
    cungClass: app.LoiThuVien === plugin.LoiThuVien,
    laInstance: loiBat instanceof app.LoiThuVien,
    tenLoi: loiBat?.name,
    cungStore: app.store === plugin.store,
    appThayDuLieu: app.store.duLieu.get('nguoiDung') === 'an',
    soLanDanhGia: nhatKy(tenThuMuc).length,
    nhatKy: nhatKy(tenThuMuc),
    fileImport: tuongDoi(noi.fileQuaImport()),
    fileRequire: tuongDoi(noi.fileQuaRequire()),
    app,
    plugin,
  };
}

const [major, minor] = process.versions.node.split('.').map(Number);
in_('môi trường', `Node ${process.versions.node}; process.features.require_module: ${process.features.require_module}`);
kiem(
  process.features.require_module === true,
  `Node ${process.versions.node} không có require(esm) bật sẵn (cần v20.19+, v22.12+ hoặc mới hơn)`,
);

// ---------- 1. Gói hai bản: "import" → esm/index.mjs, "require" → cjs/index.cjs ----------
const a = await thu('hai-ban');
in_(
  'hai bản',
  `import nạp ${a.fileImport}, require nạp ${a.fileRequire}; số lần đánh giá: ${a.soLanDanhGia} (${a.nhatKy.join(', ')})`,
);
in_(
  'hai bản',
  `cùng class: ${a.cungClass}; lỗi từ plugin instanceof LoiThuVien của app: ${a.laInstance}; err.name: ${a.tenLoi}; cùng store: ${a.cungStore}; app thấy dữ liệu plugin ghi: ${a.appThayDuLieu}`,
);
const cungGoi = dirname(dirname(a.fileImport)) === dirname(dirname(a.fileRequire));
in_('hai bản', `hai file thuộc cùng một thư mục gói (một package.json, một phiên bản): ${cungGoi}`);
kiem(a.fileImport === 'goi/hai-ban/esm/index.mjs', `hai bản: import phải nạp esm/index.mjs, thấy ${a.fileImport}`);
kiem(a.fileRequire === 'goi/hai-ban/cjs/index.cjs', `hai bản: require phải nạp cjs/index.cjs, thấy ${a.fileRequire}`);
kiem(a.soLanDanhGia === 2, `hai bản: phải đánh giá 2 lần, thấy ${a.soLanDanhGia}`);
kiem(!a.cungClass && !a.laInstance, 'hai bản: class phải khác nhau và instanceof phải là false');
kiem(a.tenLoi === 'LoiThuVien', 'hai bản: err.name vẫn phải là LoiThuVien');
kiem(!a.cungStore && !a.appThayDuLieu, 'hai bản: hai store phải tách rời');
kiem(cungGoi, 'hai bản: hai file phải thuộc cùng thư mục gói');
// Khoanh vùng ai nạp bản CommonJS: new Error().stack ghi lúc cjs/index.cjs được đánh giá.
const stackCjs = String(globalThis.__js21StackCjs ?? '');
const stackCoPlugin = stackCjs.includes('plugin-log.cjs');
in_('hai bản', `stack lúc đánh giá cjs/index.cjs có chỉ ra plugin-log.cjs (chỗ gọi require): ${stackCoPlugin}`);
kiem(stackCoPlugin, 'hai bản: stack lúc đánh giá cjs/index.cjs phải chứa plugin-log.cjs');

// ---------- 2. Wrapper ESM bọc CommonJS ----------
const b = await thu('wrapper');
in_(
  'wrapper ESM',
  `import nạp ${b.fileImport}, require nạp ${b.fileRequire}; số lần đánh giá: ${b.soLanDanhGia} (${b.nhatKy.join(', ')}); cùng class: ${b.cungClass}; instanceof: ${b.laInstance}; cùng store: ${b.cungStore}`,
);
kiem(b.fileImport !== b.fileRequire, 'wrapper: import và require vẫn trỏ hai file khác nhau');
kiem(b.soLanDanhGia === 1, `wrapper: bản CommonJS chỉ được đánh giá 1 lần, thấy ${b.soLanDanhGia}`);
kiem(b.cungClass && b.laInstance && b.cungStore && b.appThayDuLieu, 'wrapper: phải cùng class, instanceof true, cùng store');

// ---------- 3. "module-sync" → một file ESM cho cả import lẫn require (require(esm)) ----------
const c = await thu('module-sync');
const laNamespace = Object.prototype.toString.call(c.plugin) === '[object Module]';
in_(
  'module-sync',
  `import nạp ${c.fileImport}, require nạp ${c.fileRequire}; số lần đánh giá: ${c.soLanDanhGia} (${c.nhatKy.join(', ')}); require trả về namespace object: ${laNamespace}; cùng namespace với import: ${c.app === c.plugin}; cùng class: ${c.cungClass}; instanceof: ${c.laInstance}; cùng store: ${c.cungStore}`,
);
kiem(
  c.fileImport === 'goi/module-sync/index.mjs' && c.fileRequire === 'goi/module-sync/index.mjs',
  `module-sync: cả hai phải nạp index.mjs, thấy ${c.fileImport} và ${c.fileRequire}`,
);
kiem(c.soLanDanhGia === 1 && c.nhatKy[0] === 'module-sync:esm', 'module-sync: chỉ bản ESM được đánh giá, đúng 1 lần');
kiem(laNamespace, 'module-sync: require(esm) phải trả về module namespace object');
kiem(c.cungClass && c.laInstance && c.cungStore && c.appThayDuLieu, 'module-sync: phải cùng class, instanceof true, cùng store');

// ---------- 3b. Cùng gói module-sync khi tắt require(esm) (mô phỏng Node chưa có require(esm)) ----------
const con = spawnSync(process.execPath, ['--no-experimental-require-module', 'kiem-tat-require-esm.mjs'], {
  cwd: goc,
  encoding: 'utf8',
  timeout: 30000,
});
let e = null;
try {
  e = JSON.parse(con.stdout.trim().split('\n').pop());
} catch {
  kiem(false, `tắt require(esm): tiến trình con không in JSON (mã thoát ${con.status}): ${con.stderr}`);
}
if (e) {
  in_(
    'tắt require(esm)',
    `process.features.require_module: ${e.requireModule}; import nạp ${e.fileImport}, require nạp ${e.fileRequire}; số lần đánh giá: ${e.nhatKy.length} (${e.nhatKy.join(', ')}); cùng class: ${e.cungClass}; instanceof: ${e.laInstance}; cùng store: ${e.cungStore}`,
  );
  kiem(e.requireModule === false, 'tắt require(esm): process.features.require_module phải là false');
  kiem(
    e.fileImport === 'goi/module-sync/index.cjs' && e.fileRequire === 'goi/module-sync/index.cjs',
    `tắt require(esm): cả hai phải rơi vào "default" (index.cjs), thấy ${e.fileImport} và ${e.fileRequire}`,
  );
  kiem(e.nhatKy.length === 1 && e.nhatKy[0] === 'module-sync:cjs', 'tắt require(esm): chỉ bản CommonJS được đánh giá, đúng 1 lần');
  kiem(e.cungClass && e.laInstance && e.cungStore, 'tắt require(esm): phải cùng class, instanceof true, cùng store');
}

// ---------- 4. Hai bản đầy đủ nhưng có thương hiệu Symbol.for ----------
const d = await thu('thuong-hieu');
in_(
  'thương hiệu',
  `số lần đánh giá: ${d.soLanDanhGia} (${d.nhatKy.join(', ')}); cùng class: ${d.cungClass}; instanceof qua Symbol.hasInstance: ${d.laInstance}; cùng store qua globalThis[Symbol.for]: ${d.cungStore}`,
);
const loiThuong = new Error('lỗi thường');
const nhamLan = loiThuong instanceof d.app.LoiThuVien;
in_('thương hiệu', `Error thường bị nhận nhầm là LoiThuVien: ${nhamLan}`);
kiem(d.soLanDanhGia === 2, `thương hiệu: vẫn đánh giá 2 lần (hai bản mã), thấy ${d.soLanDanhGia}`);
kiem(!d.cungClass, 'thương hiệu: vẫn là hai class khác nhau');
kiem(d.laInstance && d.cungStore && d.appThayDuLieu, 'thương hiệu: instanceof phải true và store phải dùng chung');
kiem(!nhamLan, 'thương hiệu: Error thường không được nhận là LoiThuVien');

// ---------- 5. Giới hạn của require(esm): top-level await ----------
const tla = await import('./goi/co-tla/noi.mjs');
let maLoi;
try {
  tla.quaRequire();
} catch (e) {
  maLoi = e.code;
}
const nsTla = await tla.quaImport();
in_('top-level await', `require gói có top-level await: ${maLoi}; import() vẫn nạp được: ${nsTla.cauHinh?.sanSang === true}`);
kiem(maLoi === 'ERR_REQUIRE_ASYNC_MODULE', `top-level await: require phải ném ERR_REQUIRE_ASYNC_MODULE, thấy ${maLoi}`);
kiem(nsTla.cauHinh?.sanSang === true, 'top-level await: import() phải nạp được');

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log(
  `✓ Repro js-21 đạt kỳ vọng (Node ${major}.${minor}): gói hai bản bị đánh giá 2 lần, instanceof false, store tách rời dù cùng một thư mục gói; wrapper ESM và module-sync chỉ đánh giá 1 lần và dùng chung class, store; thương hiệu Symbol.for sửa được instanceof và store nhưng vẫn nạp hai bản mã; require gói có top-level await ném ERR_REQUIRE_ASYNC_MODULE`,
);
