/**
 * Kiểm mọi khối mã ts/tsx/js trong các file markdown của che-do-hong/.
 *
 *   node tools/check-ma-nguon.mjs                 kiểm cả che-do-hong/
 *   node tools/check-ma-nguon.mjs <file.md> ...   kiểm file chỉ định
 *
 * Hai tầng:
 *   1. @babel/parser (từ node_modules của cortex) — bắt lỗi cú pháp ở mọi khối.
 *   2. tsc --strict (từ node_modules của cosap/backend) — bắt lỗi kiểu ở khối ts/tsx.
 *
 * Về danh sách bỏ qua của tsc: khối mã trong tài liệu là trích đoạn, nên mọi thứ
 * đến từ bên ngoài trích đoạn (React, hook, hàm của dự án, kiểu của dự án) tất
 * yếu không phân giải được. Chỉ bỏ qua đúng nhóm "không tìm thấy tên/module/
 * namespace" — mọi chẩn đoán khác đều được báo. Danh sách này in ra ở cuối để
 * người đọc kiểm lại chứ không giấu.
 */
import { readFileSync, mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename, dirname } from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
import { execFileSync } from 'node:child_process';

// Hai công cụ này không nằm trong repo. Dò vài chỗ quen rồi chịu thua có thông báo,
// chứ đừng đổ vỡ — người khác clone repo về sẽ không có đúng những đường dẫn này.
const DO = {
  babel: ['/Users/trungtran/Data-Skylab/FE/cortex/frontend/node_modules/@babel/parser',
          join(ROOT, 'node_modules/@babel/parser')],
  tsc: ['/Users/trungtran/Data-Skylab/FE/cosap/backend/node_modules/.bin/tsc',
        join(ROOT, 'node_modules/.bin/tsc')],
};
const tim = ds => ds.find(d => existsSync(d));
const BABEL = tim(DO.babel);
const TSC = tim(DO.tsc);

if (!BABEL) {
  console.log('Không tìm thấy @babel/parser — bỏ qua toàn bộ phép kiểm mã.');
  console.log('Đã dò: ' + DO.babel.join(' · '));
  process.exit(0);
}
const { parse } = await import(BABEL + '/lib/index.js');

// TS2304 không tìm thấy tên · TS2307 không tìm thấy module · TS2503 không tìm thấy
// namespace · TS2552 tên gần giống · TS7026 và TS2792 JSX/react-jsx-runtime không
// phân giải được vì bộ kiểm không cài React · TS2582 `test`/`expect` của bộ chạy
// test và TS2580 `process` của Node, cùng loại "tên đến từ ngoài trích đoạn"
const BO_QUA = new Set(['TS2304', 'TS2307', 'TS2503', 'TS2552', 'TS7026', 'TS2792', 'TS2582', 'TS2580']);

/**
 * Nhóm "kiểu ngầm định any" xuống mức CẢNH BÁO, không phải lỗi.
 *
 * Khối mã trong tài liệu là trích đoạn: tham số của một callback thường lấy kiểu
 * từ prop hoặc từ chữ ký ở đoạn mã không được trích. Đòi mọi trích đoạn tự đứng
 * được dưới --strict sẽ ép người viết rắc chú thích kiểu vào mã dạy học chỉ để
 * làm vừa lòng bộ kiểm. Mảng 1 và 2 viết theo lối trích đoạn nên sinh khoảng 70
 * mục nhóm này; mảng 3 chú thích kiểu đầy đủ nên sạch. Cả hai lối đều đọc được,
 * nên đây là cảnh báo để người viết tự phán, không phải thứ chặn build.
 *
 * Lỗi thật thì vẫn là lỗi: lệch kiểu, sai số lượng đối số, khai trùng, cú pháp.
 */
const NGAM_ANY = new Set(['TS7005', 'TS7006', 'TS7031', 'TS7034', 'TS18004']);

const NGON_NGU = { ts: 'ts', tsx: 'tsx', js: 'js', javascript: 'js', typescript: 'ts' };

function bocKhoi(vanBan, ten) {
  const dong = vanBan.split('\n');
  const ra = [];
  let dang = null, cau = '(ngoài câu)', muc = '(ngoài mục)';
  for (let i = 0; i < dong.length; i++) {
    const m = /^\s*```(\w*)\s*$/.exec(dong[i]);
    if (!m) {
      if (dang) { dang.than.push(dong[i]); continue; }
      const q = /^##\s+(CDH-\d{2}-\d{2}):/.exec(dong[i]);
      if (q) { cau = q[1]; muc = '(ngoài mục)'; continue; }
      const h = /^###\s+(.+)$/.exec(dong[i]);
      if (h) muc = h[1].trim();
      continue;
    }
    if (!dang) dang = { ngonNgu: NGON_NGU[m[1].toLowerCase()] ?? m[1], dongBatDau: i + 1,
                        than: [], cau, muc };
    else { ra.push({ ...dang, ma: dang.than.join('\n') }); dang = null; }
  }
  if (dang) ra.push({ loiFence: true, ten, dongBatDau: dang.dongBatDau });
  return ra;
}

const loi = [];
const canhBao = [];
const khoiTS = [];
let soManh = 0;
/**
 * Khối nào có tên/module/namespace không phân giải được thì tsc coi thứ đó là lỗi
 * và NGỪNG kiểm mọi thứ phụ thuộc vào nó. Vì ta bỏ qua nhóm chẩn đoán ấy, khối
 * kiểu đó có thể đi qua toàn bộ phép kiểm mà thực chất chẳng được kiểm gì —
 * đã dựng lại: một khối `sw.ts` cùng hình dạng với ba lỗi cố ý vẫn báo "đạt".
 * Không bỏ được nhóm chẩn đoán đó (trích đoạn tất yếu thiếu ngữ cảnh), nên ít
 * nhất phải nói ra khối nào đang ở trạng thái ấy.
 */
const kiemRong = new Map();
let soKhoi = 0, soParse = 0;

const DAU_VAO = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync(join(ROOT, 'che-do-hong'))
      .filter(f => /^\d{2}-.+\.md$/.test(f)).sort()
      .map(f => join(ROOT, 'che-do-hong', f));

for (const duongDan of DAU_VAO) {
  const vanBan = readFileSync(duongDan, 'utf8');
  const ten = basename(duongDan);
  for (const k of bocKhoi(vanBan, ten)) {
    soKhoi++;
    if (k.loiFence) { loi.push(`${ten}:${k.dongBatDau}: khối code chưa đóng`); continue; }
    if (!['ts', 'tsx', 'js'].includes(k.ngonNgu)) continue;
    soParse++;
    const plugins = k.ngonNgu === 'js' ? ['jsx'] : ['typescript', 'jsx'];
    const tuyChon = {
      sourceType: 'module', allowAwaitOutsideFunction: true,
      allowReturnOutsideFunction: true, allowSuperOutsideMethod: true,
      errorRecovery: false, plugins,
    };
    /**
     * Một số khối là MẢNH mã có chủ ý, không phải chương trình: một thuộc tính
     * object để chèn vào lời gọi `fetch`, một biểu thức, vài dòng thân hàm. Chúng
     * đọc được và đúng chỗ trong bài, nên đòi chúng tự đứng được như một module là
     * đòi quá mức. Thử bọc theo hai cách thường gặp trước khi kết luận là lỗi.
     */
    // Bỏ chú thích mở đầu trước khi thử bọc: một mảnh object literal thường có vài
    // dòng `//` dẫn nhập, và `({ // chú thích \n {...} })` thì không parse được.
    const boChuThichDau = ma => ma.replace(/^(?:\s*\/\/[^\n]*\n)+/, '');
    const cachBoc = [
      ma => ma,                                    // chương trình đầy đủ
      ma => `({\n${boChuThichDau(ma)}\n})`,        // mảnh object literal
      ma => `async function __manh() {\n${ma}\n}`,  // mảnh thân hàm
      ma => `const __manh = <>\n${ma}\n</>;`,       // mảnh JSX: nhiều phần tử kề nhau
    ];
    let dat = 0, loiDau = null;
    for (let i = 0; i < cachBoc.length; i++) {
      try { parse(cachBoc[i](k.ma), tuyChon); dat = i + 1; break; }
      catch (e) { loiDau ??= e; }
    }
    if (!dat) {
      loi.push(`${ten}:${k.dongBatDau} [${k.ngonNgu}] cú pháp: ${loiDau.message}`);
      continue;
    }
    // Mảnh mã (cần bọc mới parse được) thì không đem đi tsc: nó vốn không phải file
    // độc lập, type-check nó như file sẽ báo lỗi về chính chỗ nó bị cắt ra.
    if (dat > 1) { soManh++; continue; }
    if (k.ngonNgu !== 'js') khoiTS.push({ ten, ...k });
  }
}

// ---- tầng 2: tsc --strict ----
let raTsc = '';
if (khoiTS.length) {
  const thu = mkdtempSync(join(tmpdir(), 'kiem-ma-'));
  mkdirSync(join(thu, 'khoi'), { recursive: true });
  const banDo = new Map();
  khoiTS.forEach((k, i) => {
    const tenFile = `khoi/k${String(i).padStart(3, '0')}.${k.ngonNgu}`;
    banDo.set(`k${String(i).padStart(3, '0')}.${k.ngonNgu}`, k);
    /**
     * `export {}` ép từng khối thành module riêng: không có nó, các khối không có
     * import/export dùng chung scope toàn cục và đụng tên nhau.
     *
     * CHỖ MÙ, CÓ CHỦ Ý: vì mọi khối đều thành module, phép kiểm này không bao giờ
     * thấy được lớp lỗi "trích đoạn chạy tốt ở file module nhưng hỏng khi dán vào
     * file script". Lớp ấy có thật — CDH-03-06 đã dính: một `declare const self`
     * ở phạm vi script ra TS2451 + TS2339, ở phạm vi module thì sạch, và vị trí
     * dòng khai không liên quan gì.
     *
     * Không bịt, vì bỏ `export {}` là đổi một chỗ mù hẹp lấy báo động sai ở gần
     * như mọi câu. Muốn phủ thì phải kiểm mỗi khối hai lần rồi phân loại chênh
     * lệch — đắt hơn nhiều so với thứ nó bắt được.
     */
    writeFileSync(join(thu, tenFile), k.ma + '\nexport {};\n');
  });
  try {
    execFileSync(TSC, ['--strict', '--noEmit', '--noResolve', '--skipLibCheck',
      '--jsx', 'react-jsx', '--target', 'es2022', '--module', 'esnext',
      '--lib', 'es2022,dom', '--pretty', 'false', ...[...banDo.keys()].map(f => join(thu, 'khoi', f))],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) { raTsc = (e.stdout ?? '') + (e.stderr ?? ''); }

  for (const dong of raTsc.split('\n')) {
    const m = /^(.*?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(dong.trim());
    if (!m) continue;
    const k = banDo.get(basename(m[1]));
    if (BO_QUA.has(m[4])) { if (k) (kiemRong.get(k) ?? kiemRong.set(k, new Set()).get(k)).add(m[4]); continue; }
    const dong2 = `${k?.ten ?? m[1]}:${(k?.dongBatDau ?? 0) + +m[2]} [tsc ${m[4]}] ${m[5]}`;
    (NGAM_ANY.has(m[4]) ? canhBao : loi).push(dong2);
  }
  rmSync(thu, { recursive: true, force: true });
}

// ---- tầng 3: ghép các khối ts/tsx của CÙNG một mục trong CÙNG một câu ----
//
// Người đọc ghép các khối trong một mục lại với nhau — "Cách sửa" là chỗ họ chép
// nguyên cả loạt. Kiểm từng khối rời thì mọi tham chiếu chéo giữa các khối rơi
// vào TS2304 và bị bỏ qua, nên một khối khai `(phan: unknown[])` và khối sau gọi
// nó bằng `readonly PhanKhoa[]` vẫn lọt. Tầng này bắt đúng lớp đó.
const nhom = new Map();
for (const k of khoiTS) {
  const khoa = `${k.ten}|${k.cau}|${k.muc}`;
  (nhom.get(khoa) ?? nhom.set(khoa, []).get(khoa)).push(k);
}
const nhomGhep = [...nhom].filter(([, ds]) => ds.length > 1);
if (nhomGhep.length) {
  const thu2 = mkdtempSync(join(tmpdir(), 'kiem-ghep-'));
  mkdirSync(join(thu2, 'ghep'), { recursive: true });
  const banDo2 = new Map();
  nhomGhep.forEach(([khoa, ds], i) => {
    const duoi = ds.some(k => k.ngonNgu === 'tsx') ? 'tsx' : 'ts';
    const ten = `g${String(i).padStart(3, '0')}.${duoi}`;
    // giữ số dòng tra ngược được: mỗi khối một dải dòng, phân cách bằng một dòng trống
    banDo2.set(ten, { khoa, ds });
    writeFileSync(join(thu2, 'ghep', ten), ds.map(k => k.ma).join('\n\n') + '\nexport {};\n');
  });
  let raGhep = '';
  try {
    execFileSync(TSC, ['--strict', '--noEmit', '--noResolve', '--skipLibCheck',
      '--jsx', 'react-jsx', '--target', 'es2022', '--module', 'esnext',
      '--lib', 'es2022,dom', '--pretty', 'false',
      ...[...banDo2.keys()].map(f => join(thu2, 'ghep', f))],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) { raGhep = (e.stdout ?? '') + (e.stderr ?? ''); }
  for (const dong of raGhep.split('\n')) {
    const m = /^(.*?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(dong.trim());
    if (!m) continue;
    if (BO_QUA.has(m[4])) continue;
    const g = banDo2.get(basename(m[1]));
    const nhan = g ? `${g.ds[0].ten} ${g.khoa.split('|')[1]} · mục "${g.khoa.split('|')[2]}"` : m[1];
    (NGAM_ANY.has(m[4]) ? canhBao : loi).push(`${nhan} [ghép khối · tsc ${m[4]}] ${m[5]}`);
  }
  rmSync(thu2, { recursive: true, force: true });
}

/**
 * Hàm phụ khai trong mục "Cách sửa" mà không có chỗ gọi nào trong chính mục ấy.
 *
 * Vì sao cảnh báo: `tsc` chỉ kiểm được chữ ký của một hàm khi có chỗ gọi nó. Một
 * predicate khai `(dau: Headers)` rồi không ai gọi thì chỗ khai và chỗ dùng thật
 * lệch ngữ nghĩa mà không lệch kiểu — đúng lớp lỗi mà hai tầng trên mù. Thêm một
 * dòng gọi thật vào trích đoạn là vừa chữa được chỗ mù, vừa cho người đọc thấy
 * hàm ấy cắm vào đâu.
 *
 * Chỉ soi mục "Cách sửa" (chỗ người đọc chép nguyên) và chỉ soi khai báo KHÔNG
 * export — hàm export là API công khai, không có lý do gì phải tự gọi trong cùng
 * trích đoạn.
 */
for (const [khoa, ds] of nhom) {
  const [tenFile, cau, muc] = khoa.split('|');
  if (muc !== 'Cách sửa') continue;
  const ma = ds.map(k => k.ma).join('\n');
  const ten = new Set();
  for (const m of ma.matchAll(/^(?!export\b)(?:const|let|var)\s+(\w+)\s*(?::[^=\n]+)?=\s*(?:async\s*)?\(/gm)) ten.add(m[1]);
  for (const m of ma.matchAll(/^(?!export\b)(?:async\s+)?function\s+(\w+)/gm)) ten.add(m[1]);
  // Bỏ chính dòng khai báo trước khi dò chỗ gọi. Không bỏ thì `function f(` tự
  // khớp phép dò của nó và tầng này không bao giờ kêu — đã dựng lại để xác nhận.
  const maKhongKhai = ma
    .replace(/^(?:export\s+)?(?:async\s+)?function\s+(\w+)/gm, 'function __khai')
    .replace(/^(?:export\s+)?(?:const|let|var)\s+(\w+)(\s*:[^=\n]+)?\s*=/gm, 'const __khai =');
  for (const t of ten)
    if (!new RegExp(`\\b${t}\\s*[(<]`).test(maKhongKhai))
      canhBao.push(`${tenFile} ${cau} · mục "Cách sửa": \`${t}\` khai rồi nhưng không có chỗ gọi `
        + `trong cùng mục — tsc không kiểm được chữ ký của nó, thêm một dòng gọi thật`);
}

console.log(`${soKhoi} khối code · ${soParse} khối ts/tsx/js đã parse · ${khoiTS.length} khối qua tsc --strict`
  + (soManh ? ` · ${soManh} mảnh mã (không phải file độc lập, chỉ kiểm cú pháp)` : ''));
console.log(`${nhomGhep.length} mục có nhiều hơn một khối ts/tsx, đã type-check bản ghép của từng mục`);
console.log(`bỏ qua của tsc: ${[...BO_QUA].join(', ')} (tên/module/namespace ngoài trích đoạn)`);
// Liệt kê từng khối thì vô dụng: gần như khối nào cũng nhắc tới một tên ngoài
// trích đoạn, nên danh sách ra 89/93 và không chỉ ra được việc gì để làm. Một dòng
// nói đúng quy mô là đủ để người viết biết phép kiểm này che tới đâu.
if (kiemRong.size)
  console.log(`${kiemRong.size}/${khoiTS.length} khối nhắc tên ngoài trích đoạn: tsc dừng kiểm `
    + `nhánh phụ thuộc vào tên đó, nên phần được kiểm hẹp hơn vẻ ngoài. Không bỏ được vì `
    + `trích đoạn tất yếu thiếu ngữ cảnh — đọc tay vẫn là lớp bảo vệ cuối.`);
console.log(`hạ xuống cảnh báo: ${[...NGAM_ANY].join(', ')} (kiểu ngầm any — trích đoạn thiếu ngữ cảnh kiểu)`);
if (!TSC) console.log('Không tìm thấy tsc — chỉ chạy được tầng parse cú pháp.');
if (canhBao.length) {
  console.log(`\n${canhBao.length} cảnh báo:`);
  for (const c of canhBao) console.log('  ' + c);
}
if (loi.length) {
  console.log(`\n${loi.length} lỗi:`);
  for (const l of loi) console.log('  ' + l);
  process.exit(1);
}
console.log('Mọi khối mã đạt yêu cầu.');
