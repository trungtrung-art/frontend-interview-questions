// Repro react-20: Server Function là một endpoint công khai.
// Phần A: mô hình một endpoint Server Function bằng node:http (chỉ nghe trên 127.0.0.1, không cần mạng ngoài).
//   Trang quản trị chỉ hiện nút Xóa cho admin, nhưng request POST gửi thẳng tới endpoint không đi qua giao diện.
//   So ba biến thể của cùng hàm xóa bài: không kiểm gì, chỉ kiểm đăng nhập, và kiểm đủ (validate + xác thực + phân quyền).
// Phần B: đối chiếu phiên bản react-server-dom-* với bốn advisory: hai bài trên react.dev (2025-12-03 và
//   2025-12-11, cập nhật 2026-01-26) và hai advisory trên GitHub (GHSA-wx67-qw84-cm4g 2026-07-24,
//   GHSA-xqc2-xf4c-x3h3 2026-11-10), tính tới hai mốc ngày; gồm cả lockfile có bản sao lồng nhau.
// Đây là MÔ HÌNH theo tài liệu, không phải code của React hay một framework: repo không có gói react-server-dom-*.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
import http from 'node:http';
import { z } from 'zod';

const fails = [];
const expect = (cond, msg) => {
  if (!cond) fails.push(msg);
};

// ---------- Phần A: mô hình endpoint ----------

const SESSIONS = {
  'tok-admin': { id: 'u-admin', role: 'admin' },
  'tok-an': { id: 'u-an', role: 'user' },
  'tok-binh': { id: 'u-binh', role: 'user' },
};

let posts;
function resetDb() {
  posts = new Map([
    ['p1', { id: 'p1', authorId: 'u-an', title: 'Bài của An' }],
    ['p2', { id: 'p2', authorId: 'u-binh', title: 'Bài của Bình' }],
    ['p3', { id: 'p3', authorId: 'u-an', title: 'Bài thứ hai của An' }],
  ]);
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Biến thể 1: "chỉ gọi từ nút ở trang quản trị nên không cần kiểm".
async function xoaBaiKhongKiem(_session, postId) {
  posts.delete(postId);
  return { ok: true };
}

// Biến thể 2: chỉ kiểm đã đăng nhập (xác thực), không kiểm quyền trên đúng tài nguyên.
async function xoaBaiChiXacThuc(session, postId) {
  if (!session) throw new HttpError(401, 'Chưa đăng nhập');
  posts.delete(postId);
  return { ok: true };
}

// Biến thể 3: validate đối số, xác thực, rồi phân quyền trên đúng bài viết.
const PostIdSchema = z.string().regex(/^p\d{1,12}$/);
async function xoaBaiDayDu(session, rawPostId) {
  const parsed = PostIdSchema.safeParse(rawPostId);
  if (!parsed.success) throw new HttpError(400, 'Đối số không hợp lệ');
  if (!session) throw new HttpError(401, 'Chưa đăng nhập');
  const post = posts.get(parsed.data);
  if (!post) throw new HttpError(404, 'Không có bài');
  if (session.role !== 'admin' && post.authorId !== session.id) throw new HttpError(403, 'Không có quyền');
  posts.delete(post.id);
  return { ok: true };
}

const ACTIONS = {
  'act-xoa-khong-kiem': xoaBaiKhongKiem,
  'act-xoa-chi-xac-thuc': xoaBaiChiXacThuc,
  'act-xoa-day-du': xoaBaiDayDu,
};

// Trang quản trị: chỉ admin thấy nút. Đây là kiểm tra ở tầng giao diện.
function renderTrangQuanTri(session) {
  const nut = session?.role === 'admin' ? '<button data-action="act-xoa-khong-kiem">Xóa</button>' : '';
  return `<main><h1>Quản trị</h1>${nut}</main>`;
}

function readSession(req) {
  const m = /(?:^|;\s*)sid=([^;]+)/.exec(req.headers.cookie ?? '');
  return m ? SESSIONS[m[1]] ?? null : null;
}

const server = http.createServer(async (req, res) => {
  const session = readSession(req);
  if (req.method === 'GET' && req.url === '/admin') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(renderTrangQuanTri(session));
    return;
  }
  if (req.method !== 'POST') {
    res.writeHead(405).end();
    return;
  }
  let body = '';
  for await (const chunk of req) body += chunk;
  const fn = ACTIONS[req.headers['x-action-id']];
  if (!fn) {
    res.writeHead(404).end();
    return;
  }
  try {
    const args = JSON.parse(body);
    const result = await fn(session, ...args);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(result));
  } catch (e) {
    res.writeHead(e.status ?? 500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: e.message }));
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

// Kẻ gọi không dùng giao diện: tự gửi POST với id của action và đối số tùy ý.
async function goi(actionId, token, args) {
  const headers = { 'x-action-id': actionId, 'content-type': 'application/json' };
  if (token) headers.cookie = `sid=${token}`;
  const r = await fetch(base, { method: 'POST', headers, body: JSON.stringify(args) });
  return r.status;
}

const ketQuaA = [];
try {
  // 0. Giao diện: An (user thường) không thấy nút Xóa.
  const htmlAn = await (await fetch(`${base}/admin`, { headers: { cookie: 'sid=tok-an' } })).text();
  const htmlAdmin = await (await fetch(`${base}/admin`, { headers: { cookie: 'sid=tok-admin' } })).text();
  expect(!htmlAn.includes('<button'), 'Trang quản trị của user thường không được có nút Xóa');
  expect(htmlAdmin.includes('<button'), 'Trang quản trị của admin phải có nút Xóa');
  ketQuaA.push(`giao diện: user thường thấy nút Xóa = ${htmlAn.includes('<button')}, admin thấy = ${htmlAdmin.includes('<button')}`);

  // 1. Không kiểm gì: người chưa đăng nhập gửi POST thẳng vẫn xóa được bài.
  resetDb();
  let s = await goi('act-xoa-khong-kiem', null, ['p2']);
  expect(s === 200 && !posts.has('p2'), 'Biến thể không kiểm: người lạ phải xóa được p2 (status 200)');
  ketQuaA.push(`không kiểm, người lạ xóa p2: status ${s}, p2 còn = ${posts.has('p2')}`);

  // 2. Chỉ xác thực: người lạ bị chặn, nhưng Bình xóa được bài của An (IDOR).
  resetDb();
  s = await goi('act-xoa-chi-xac-thuc', null, ['p1']);
  expect(s === 401 && posts.has('p1'), 'Biến thể chỉ xác thực: người lạ phải nhận 401');
  ketQuaA.push(`chỉ xác thực, người lạ xóa p1: status ${s}, p1 còn = ${posts.has('p1')}`);
  s = await goi('act-xoa-chi-xac-thuc', 'tok-binh', ['p1']);
  expect(s === 200 && !posts.has('p1'), 'Biến thể chỉ xác thực: Bình phải xóa được bài của An (IDOR)');
  ketQuaA.push(`chỉ xác thực, Bình xóa bài của An: status ${s}, p1 còn = ${posts.has('p1')}`);

  // 3. Kiểm đủ.
  resetDb();
  const caseDayDu = [
    ['người lạ xóa p1', null, ['p1'], 401, 'p1', true],
    ['Bình xóa bài của An', 'tok-binh', ['p1'], 403, 'p1', true],
    ['đối số là object {"$ne":null}', 'tok-admin', [{ $ne: null }], 400, 'p1', true],
    ['đối số là chuỗi 10000 ký tự', 'tok-admin', ['p'.padEnd(10000, '1')], 400, 'p1', true],
    ['An xóa bài của chính mình', 'tok-an', ['p1'], 200, 'p1', false],
    ['admin xóa bài của Bình', 'tok-admin', ['p2'], 200, 'p2', false],
  ];
  for (const [ten, token, args, want, postId, conLai] of caseDayDu) {
    s = await goi('act-xoa-day-du', token, args);
    expect(s === want, `Biến thể kiểm đủ, ${ten}: cần status ${want}, nhận ${s}`);
    expect(posts.has(postId) === conLai, `Biến thể kiểm đủ, ${ten}: ${postId} còn phải là ${conLai}`);
    ketQuaA.push(`kiểm đủ, ${ten}: status ${s}, ${postId} còn = ${posts.has(postId)}`);
  }
} finally {
  server.close();
}

// ---------- Phần B: đối chiếu phiên bản ----------
// Bốn advisory, chép từ nguồn (đã mở):
// - react.dev 2025-12-03 (CVE-2025-55182): lỗi ở 19.0, 19.1.0, 19.1.1, 19.2.0; bản vá 19.0.1, 19.1.2, 19.2.1.
// - react.dev 2025-12-11, cập nhật 2026-01-26 (DoS, lộ mã nguồn): danh sách lỗi 19.0.0–19.0.3, 19.1.0–19.1.3,
//   19.2.0–19.2.3; 19.0.3, 19.1.4, 19.2.3 là bản vá chưa đủ; "Versions 19.0.4, 19.1.5, 19.2.4 are safe."
// - GHSA-wx67-qw84-cm4g, 2026-07-24 (CVE-2026-44907, DoS): lỗi tới 19.0.7, 19.1.8, 19.2.7; bản vá 19.0.8, 19.1.9, 19.2.8.
// - GHSA-xqc2-xf4c-x3h3, 2026-11-10 (CVE-2026-126187, RCE): lỗi 19.0.0–19.0.8, 19.1.0–19.1.9, 19.2.0–19.2.8 và 19.3.0;
//   bản vá 19.0.9, 19.1.10, 19.2.9, 19.3.1.
// Mỗi advisory ghi bản an toàn đầu tiên của từng dòng; bản thấp hơn trong dòng đó là bị ảnh hưởng.
const GOI_BI_ANH_HUONG = ['react-server-dom-webpack', 'react-server-dom-parcel', 'react-server-dom-turbopack'];
const ADVISORY = [
  { ngay: '2025-12-03', ten: 'CVE-2025-55182', anToanTu: { '19.0': 1, '19.1': 2, '19.2': 1 } },
  { ngay: '2026-01-26', ten: 'DoS + lộ mã nguồn (bản cập nhật)', anToanTu: { '19.0': 4, '19.1': 5, '19.2': 4 } },
  { ngay: '2026-07-24', ten: 'GHSA-wx67-qw84-cm4g', anToanTu: { '19.0': 8, '19.1': 9, '19.2': 8 } },
  { ngay: '2026-11-10', ten: 'GHSA-xqc2-xf4c-x3h3', anToanTu: { '19.0': 9, '19.1': 10, '19.2': 9, '19.3': 1 } },
];

// Đánh giá một phiên bản theo các advisory đã công bố tới ngày denNgay (so chuỗi YYYY-MM-DD).
function danhGia(version, denNgay) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!m) return 'can-kiem-tay';
  const dong = `${m[1]}.${m[2]}`;
  const patch = Number(m[3]);
  const daCo = ADVISORY.filter((a) => a.ngay <= denNgay);
  if (daCo.some((a) => dong in a.anToanTu && patch < a.anToanTu[dong])) return 'bi-anh-huong';
  const moiNhat = daCo.at(-1);
  if (moiNhat && dong in moiNhat.anToanTu) return 'da-va';
  return 'can-kiem-tay'; // dòng chưa có trong advisory nào: đọc advisory mới nhất, đừng tự suy ra
}

const HOM_NAY = '2026-12-07';
const THANG_1 = '2026-01-26';
const bangPhienBan = [
  // [phiên bản, tính tới ngày, kỳ vọng]
  ['19.2.1', THANG_1, 'bi-anh-huong'], // bản vá RCE ngày 2025-12-03 nhưng vẫn dính đợt DoS
  ['19.2.4', THANG_1, 'da-va'], // bản an toàn theo bài cập nhật 2026-01-26
  ['19.3.0', THANG_1, 'can-kiem-tay'],
  ['19.2.1', HOM_NAY, 'bi-anh-huong'],
  ['19.2.3', HOM_NAY, 'bi-anh-huong'],
  ['19.2.4', HOM_NAY, 'bi-anh-huong'], // từng an toàn, nay nằm trong advisory 2026-07-24 và 2026-11-10
  ['19.1.5', HOM_NAY, 'bi-anh-huong'],
  ['19.2.8', HOM_NAY, 'bi-anh-huong'], // bản vá DoS tháng 7 nhưng dính RCE tháng 11
  ['19.3.0', HOM_NAY, 'bi-anh-huong'],
  ['19.0.9', HOM_NAY, 'da-va'],
  ['19.1.10', HOM_NAY, 'da-va'],
  ['19.2.9', HOM_NAY, 'da-va'],
  ['19.3.1', HOM_NAY, 'da-va'],
  ['19.4.0', HOM_NAY, 'can-kiem-tay'],
];
const ketQuaB = [];
for (const [v, ngay, want] of bangPhienBan) {
  const got = danhGia(v, ngay);
  expect(got === want, `Phiên bản ${v} tính tới ${ngay}: cần ${want}, nhận ${got}`);
  ketQuaB.push(`${v} (tới ${ngay}) -> ${got}`);
}

// Lockfile mẫu dạng package-lock v3: bản sao ở gốc đã nâng, nhưng một gói khác kéo theo bản sao lồng nhau cũ.
const lockMau = {
  lockfileVersion: 3,
  packages: {
    '': { dependencies: { 'react-server-dom-webpack': '^19.2.9', 'plugin-rsc-cu': '1.0.0' } },
    'node_modules/react-server-dom-webpack': { version: '19.2.9' },
    'node_modules/plugin-rsc-cu': { version: '1.0.0' },
    'node_modules/plugin-rsc-cu/node_modules/react-server-dom-webpack': { version: '19.2.1' },
  },
};
function quetLock(lock) {
  const out = [];
  for (const [path, info] of Object.entries(lock.packages)) {
    const ten = path.split('node_modules/').pop();
    if (GOI_BI_ANH_HUONG.includes(ten)) out.push({ path, version: info.version, danhGia: danhGia(info.version, HOM_NAY) });
  }
  return out;
}
const tim = quetLock(lockMau);
expect(tim.length === 2, `Lockfile mẫu phải có 2 bản react-server-dom-webpack, thấy ${tim.length}`);
const banGoc = tim.find((x) => x.path === 'node_modules/react-server-dom-webpack');
const banLongNhau = tim.find((x) => x.path.includes('plugin-rsc-cu/node_modules'));
expect(banGoc?.danhGia === 'da-va', 'Bản sao ở gốc 19.2.9 phải được đánh giá là đã vá');
expect(banLongNhau?.danhGia === 'bi-anh-huong', 'Bản sao lồng nhau 19.2.1 phải bị đánh giá là bị ảnh hưởng');
for (const x of tim) ketQuaB.push(`lockfile ${x.path}@${x.version} -> ${x.danhGia}`);

console.log('Phần A (mô hình endpoint):');
for (const l of ketQuaA) console.log('  ' + l);
console.log('Phần B (phiên bản):');
for (const l of ketQuaB) console.log('  ' + l);

if (fails.length) {
  for (const f of fails) console.log('✗ ' + f);
  process.exit(1);
}
console.log('✓ Repro react-20 đạt kỳ vọng: nút ẩn không chặn được POST gửi thẳng, chỉ xác thực vẫn để lọt IDOR, kiểm đủ chặn đúng; 19.2.4 an toàn theo advisory tới 2026-01-26 nhưng bị ảnh hưởng tại 2026-12-07, bản vá hiện hành 19.2.9; bản lồng 19.2.1 trong lockfile bị bắt.');
