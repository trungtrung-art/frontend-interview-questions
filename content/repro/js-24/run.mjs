// Repro js-24: ReferenceError "Cannot access 'User' before initialization" chỉ xảy ra khi vào từ một route,
// vì hai module import lẫn nhau qua barrel index.mjs và thứ tự đánh giá phụ thuộc vào entry.
// Mỗi kịch bản chạy trong một tiến trình Node mới (giống mở tab mới), không cần mạng, tất định.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in "✗ ..." và thoát 1.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const goc = dirname(fileURLToPath(import.meta.url));
const loi = [];
const kiem = (dieuKien, moTa) => {
  if (!dieuKien) loi.push(moTa);
};
const in_ = (nhan, noiDung) => console.log(`[${nhan}] ${noiDung}`);

// Chạy chay.mjs trong tiến trình con với danh sách route, trả về { ketQua, thuTuDanhGia }.
function moTab(...routes) {
  const r = spawnSync(process.execPath, [join(goc, 'chay.mjs'), ...routes], {
    cwd: goc,
    encoding: 'utf8',
    timeout: 30_000,
  });
  if (r.status !== 0) {
    loi.push(`tiến trình con lỗi (mã ${r.status}) với ${routes.join(', ')}: ${r.stderr}`);
    return { ketQua: routes.map((route) => ({ route, ok: false })), thuTuDanhGia: [] };
  }
  return JSON.parse(r.stdout.trim().split('\n').pop());
}
const tomTat = (k) => (k.ok ? `OK "${k.trang}"` : `${k.loai}: ${k.message}${k.noiNem ? ` (ném ở ${k.noiNem})` : ''}`);

// ---------- 1. Vào thẳng /danh-sach (qua barrel): chạy được ----------
{
  const { ketQua: [k], thuTuDanhGia } = moTab('app-loi/routes/danh-sach.mjs');
  in_('tab mới, vào /danh-sach', `${tomTat(k)}; thứ tự thân module chạy: ${thuTuDanhGia.join(' → ')}`);
  kiem(k.ok, 'vào thẳng /danh-sach phải chạy được');
  kiem(thuTuDanhGia.join(',') === 'user.mjs,admin.mjs,index.mjs', `thứ tự đánh giá khi vào /danh-sach phải là user, admin, index (thấy ${thuTuDanhGia})`);
}

// ---------- 2. Vào thẳng /ho-so (import thẳng user.mjs): ReferenceError ----------
{
  const { ketQua: [k], thuTuDanhGia } = moTab('app-loi/routes/ho-so.mjs');
  in_('tab mới, vào /ho-so', `${tomTat(k)}; thứ tự thân module chạy: ${thuTuDanhGia.join(' → ')}`);
  kiem(!k.ok && k.loai === 'ReferenceError', 'vào thẳng /ho-so phải ném ReferenceError');
  kiem(/Cannot access 'User' before initialization/.test(k.message ?? ''), `message phải là "Cannot access 'User' before initialization" (thấy ${k.message})`);
  kiem(k.noiNem === 'admin.mjs', `lỗi phải được ném trong admin.mjs, không phải user.mjs (thấy ${k.noiNem})`);
  kiem(thuTuDanhGia.join(',') === 'admin.mjs', `khi vào /ho-so chỉ thân admin.mjs kịp chạy, user.mjs chưa chạy (thấy ${thuTuDanhGia})`);
}

// ---------- 3. Cùng một tab: vào /danh-sach rồi chuyển sang /ho-so: chạy được ----------
{
  const { ketQua } = moTab('app-loi/routes/danh-sach.mjs', 'app-loi/routes/ho-so.mjs');
  in_('cùng tab, /danh-sach rồi /ho-so', ketQua.map(tomTat).join(' | '));
  kiem(ketQua.every((k) => k.ok), 'đi từ /danh-sach sang /ho-so trong cùng tab phải chạy được (module đã đánh giá xong)');
}

// ---------- 4. Cùng một tab: vào /ho-so (lỗi) rồi chuyển sang /danh-sach: lỗi được giữ lại ----------
{
  const { ketQua } = moTab('app-loi/routes/ho-so.mjs', 'app-loi/routes/danh-sach.mjs');
  in_('cùng tab, /ho-so rồi /danh-sach', ketQua.map(tomTat).join(' | '));
  kiem(ketQua.every((k) => !k.ok && k.loai === 'ReferenceError'), 'sau khi /ho-so lỗi, /danh-sach trong cùng tab cũng phải ném lại cùng ReferenceError');
}

// ---------- 5. Bẫy 1: đổi thứ tự import trong route ----------
{
  const { ketQua: [vaa] } = moTab('app-loi/routes/ho-so-doi-thu-tu.mjs');
  const { ketQua: [test] } = moTab('app-loi/routes/kiem-thu-user.mjs');
  in_('bẫy: thêm import barrel lên trước trong /ho-so', tomTat(vaa));
  in_('bẫy: file test import thẳng user.mjs', tomTat(test));
  kiem(vaa.ok, 'route đã "vá" bằng thứ tự import phải chạy được');
  kiem(!test.ok && test.loai === 'ReferenceError', 'entry khác (file test) import thẳng user.mjs vẫn phải ném ReferenceError');
}

// ---------- 6. Bẫy 2: đổi export class thành export var ----------
{
  const { ketQua: [k] } = moTab('app-var/routes/ho-so.mjs');
  in_('bẫy: export var User', tomTat(k));
  kiem(!k.ok && k.loai === 'TypeError', 'đổi sang var phải chỉ đổi lỗi thành TypeError (User là undefined lúc extends)');
  kiem(/Class extends value undefined/.test(k.message ?? ''), `message phải là "Class extends value undefined…" (thấy ${k.message})`);
}

// ---------- 7. Sửa: đảo hướng phụ thuộc, bỏ cạnh user → admin ----------
{
  const entry = ['app-sua/routes/ho-so.mjs', 'app-sua/routes/danh-sach.mjs', 'app-sua/routes/kiem-thu-user.mjs'];
  const ngan = (p) => p.split('/').pop().replace('.mjs', '');
  // a) Mỗi entry mở trong một tiến trình mới riêng (giống mở thẳng URL trong tab mới).
  for (const e of entry) {
    const { ketQua: [k] } = moTab(e);
    in_(`sửa: tab mới, chỉ ${ngan(e)}`, tomTat(k));
    kiem(k.ok, `sau khi phá vòng, mở riêng ${e} trong tab mới phải chạy được`);
    if (e.endsWith('danh-sach.mjs')) kiem(k.ok && k.trang.includes('An (admin)'), 'Admin vẫn phải được mô tả là admin sau khi đảo hướng');
  }
  // b) Cả 6 hoán vị thứ tự của ba entry trong cùng một tab.
  const hoanVi = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => hoanVi([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])));
  const cacThuTu = hoanVi(entry);
  let soThuTuOk = 0;
  for (const thuTu of cacThuTu) {
    const { ketQua } = moTab(...thuTu);
    if (ketQua.every((k) => k.ok)) soThuTuOk++;
    else loi.push(`sau khi phá vòng, thứ tự ${thuTu.map(ngan).join(' → ')} trong cùng tab phải chạy được`);
  }
  in_('sửa: cùng tab, cả 6 thứ tự của ho-so, danh-sach, kiem-thu-user', `${soThuTuOk}/${cacThuTu.length} thứ tự chạy được`);
  kiem(cacThuTu.length === 6, 'phải thử đủ 6 hoán vị');
}

// ---------- 8. Sửa: import động ----------
{
  const { ketQua: [k] } = moTab('app-dong/routes/ho-so.mjs');
  in_('sửa: import() trong laAdmin', tomTat(k));
  kiem(k.ok && k.trang.endsWith('laAdmin=false'), 'vào thẳng /ho-so với import động phải chạy được');
}

// ---------- 9. Phát hiện vòng tĩnh (giống madge --circular, import/no-cycle) ----------
// Chỉ đếm import/export ... from tĩnh; import() không phải cạnh phụ thuộc.
function timVong(thuMucApp) {
  const tep = [];
  const duyet = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) duyet(p);
      else if (p.endsWith('.mjs')) tep.push(p);
    }
  };
  duyet(thuMucApp);
  const canh = new Map();
  for (const p of tep) {
    const ma = readFileSync(p, 'utf8').replace(/\/\/.*$/gm, '');
    const den = [...ma.matchAll(/^\s*(?:import|export)\s[^;]*?from\s*['"](\.[^'"]+)['"]/gm)].map((m) => resolve(dirname(p), m[1]));
    canh.set(p, den);
  }
  const ten = (p) => relative(thuMucApp, p).replaceAll('\\', '/');
  const vong = new Set();
  const dfs = (batDau, hienTai, duong) => {
    for (const ke of canh.get(hienTai) ?? []) {
      if (ke === batDau) {
        vong.add([...duong, ke].map(ten).join(' → '));
      } else if (!duong.includes(ke) && ten(ke) > ten(batDau)) {
        dfs(batDau, ke, [...duong, ke]);
      }
    }
  };
  for (const p of tep) dfs(p, p, [p]);
  return [...vong];
}
{
  const vLoi = timVong(join(goc, 'app-loi'));
  const vSua = timVong(join(goc, 'app-sua'));
  const vDong = timVong(join(goc, 'app-dong'));
  in_('tìm vòng app-loi', vLoi.join(' ; ') || 'không có');
  in_('tìm vòng app-sua', vSua.join(' ; ') || 'không có');
  in_('tìm vòng app-dong', vDong.join(' ; ') || 'không có');
  kiem(vLoi.includes('models/admin.mjs → models/index.mjs → models/admin.mjs'), 'phải tìm thấy vòng admin ↔ index trong app-loi');
  kiem(vLoi.includes('models/index.mjs → models/user.mjs → models/index.mjs'), 'phải tìm thấy vòng index ↔ user trong app-loi');
  kiem(vSua.length === 0, 'app-sua không được còn vòng tĩnh');
  kiem(vDong.length === 0, 'app-dong không được còn vòng tĩnh (import() không tính là cạnh)');
}

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log(
  '✓ Repro js-24 đạt kỳ vọng: vào thẳng /ho-so ném ReferenceError trong admin.mjs vì user.mjs chưa chạy; vào /danh-sach trước thì chạy; lỗi được giữ cho route khác trong cùng tab; đổi thứ tự import chỉ vá một entry; export var đổi thành TypeError; đảo hướng phụ thuộc và import() phá được vòng',
);
