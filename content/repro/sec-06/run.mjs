// Repro sec-06: kiểm tham số returnTo bằng so chuỗi thô và bằng URL parser.
// Chạy: cd content/repro/sec-06 && node run.mjs
const APP_ORIGIN = 'https://app.example.com';

// Cách 1 (bẫy): chỉ nhận đường dẫn bắt đầu bằng "/".
function checkStartsWithSlash(raw) {
  return raw.startsWith('/') ? raw : '/';
}

// Cách 2 (bẫy): nhận đường dẫn "/" hoặc URL tuyệt đối bắt đầu bằng origin của app.
function checkStartsWithOrigin(raw) {
  return raw.startsWith('/') || raw.startsWith(APP_ORIGIN) ? raw : '/';
}

// Cách 3 (bẫy tinh vi): parse đúng, so origin đúng, nhưng sau đó ghép lại pathname + search + hash.
function parseThenPath(raw) {
  try {
    const url = new URL(raw, APP_ORIGIN);
    if (url.origin !== APP_ORIGIN) return '/';
    return url.pathname + url.search + url.hash;
  } catch {
    return '/';
  }
}

// Cách 4: parse, so origin, rồi redirect bằng chính URL tuyệt đối đã kiểm (url.href).
function safeReturnTo(raw) {
  try {
    const url = new URL(raw, APP_ORIGIN);
    if (url.origin !== APP_ORIGIN) return APP_ORIGIN + '/';
    return url.href;
  } catch {
    return APP_ORIGIN + '/';
  }
}

// Trình duyệt sẽ đi tới đâu nếu nhận đúng chuỗi trả về làm Location
// (Location tương đối được giải theo URL hiện tại, ở đây là /login).
function whereBrowserGoes(returned) {
  try {
    const u = new URL(returned, APP_ORIGIN + '/login');
    return u.protocol === 'javascript:' ? 'javascript: (chạy script)' : u.origin;
  } catch {
    return 'lỗi parse';
  }
}

const payloads = [
  '/orders?id=1',
  '//evil.com',
  '/\\evil.com',
  '\t//evil.com',
  'https://app.example.com.evil.com/',
  'https://app.example.com@evil.com/',
  'javascript:alert(1)',
  'https://evil.com',
  '/%2F%2Fevil.com',
  '/.//evil.com',
  'https://app.example.com//evil.com',
];

const checkers = {
  'startsWith("/")': checkStartsWithSlash,
  'startsWith(origin)': checkStartsWithOrigin,
  'parse rồi ghép pathname': parseThenPath,
  'parse rồi dùng url.href': safeReturnTo,
};

const thoat = {}; // tên cách kiểm -> các payload đưa người dùng ra khỏi app
for (const [ten, fn] of Object.entries(checkers)) {
  thoat[ten] = [];
  for (const p of payloads) {
    const out = fn(p);
    const dich = whereBrowserGoes(out);
    if (dich !== APP_ORIGIN) thoat[ten].push(p);
    console.log(`[${ten}] ${JSON.stringify(p)} -> trả về ${JSON.stringify(out)} -> trình duyệt tới ${dich}`);
  }
}

for (const [ten, ds] of Object.entries(thoat)) {
  console.log(`[tom-tat] ${ten}: ${ds.length}/${payloads.length} payload đưa ra ngoài app${ds.length ? ': ' + ds.map((x) => JSON.stringify(x)).join(', ') : ''}`);
}

const ky_vong = {
  'startsWith("/")': ['//evil.com', '/\\evil.com'],
  'startsWith(origin)': ['//evil.com', '/\\evil.com', 'https://app.example.com.evil.com/', 'https://app.example.com@evil.com/'],
  'parse rồi ghép pathname': ['/.//evil.com', 'https://app.example.com//evil.com'],
  'parse rồi dùng url.href': [],
};
const loi = [];
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
for (const [ten, kv] of Object.entries(ky_vong)) {
  if (!eq(thoat[ten], kv)) loi.push(`${ten}: phải để lọt đúng [${kv.map((x) => JSON.stringify(x)).join(', ')}], thấy [${thoat[ten].map((x) => JSON.stringify(x)).join(', ')}]`);
}
if (safeReturnTo('/orders?id=1') !== 'https://app.example.com/orders?id=1') loi.push('url.href phải giữ /orders?id=1 trong app');
if (safeReturnTo('/.//evil.com') !== 'https://app.example.com//evil.com') loi.push('url.href của /.//evil.com phải là https://app.example.com//evil.com (vẫn trong app)');

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log('✓ Repro sec-06 đạt kỳ vọng: startsWith("/") để lọt 2 payload, startsWith(origin) để lọt 4; parse và so origin đúng nhưng ghép lại pathname vẫn để lọt 2 payload có đường dẫn bắt đầu bằng //; redirect bằng url.href đã kiểm thì không lọt payload nào');
