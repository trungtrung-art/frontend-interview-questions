// Repro js-14: Map cache cấp module của server render, key là URL đầy đủ (kèm query string).
// Phần 1: query string thay đổi theo từng request (utm_*, id chiến dịch…) làm cache không bao giờ
//         trúng, mỗi request thêm một entry mới; heapUsed sau GC tăng theo số URL khác nhau.
// Phần 2: chụp heap snapshot bằng v8.writeHeapSnapshot() rồi đọc file: đếm chuỗi HTML đã render
//         còn sống trong heap và lần ngược retainer tới Map. Đồng thời cho thấy lời gọi là đồng bộ:
//         một setTimeout(0) hẹn trước đó chỉ chạy được sau khi snapshot xong.
// Phần 3: chuẩn hóa key (chỉ giữ tham số ảnh hưởng nội dung, sắp xếp) và LRU có giới hạn: kích
//         thước cache có trần.
// Phần 4: bẫy "thêm TTL": TTL chỉ kiểm khi đọc, key không bao giờ được đọc lại thì entry hết hạn
//         vẫn nằm trong Map.
// Phần 5: rò rỉ dữ liệu giữa các request: cache HTML đã cá nhân hóa theo URL làm user B thấy
//         tên của user A.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát mã 0, sai thì in "✗ …" và thoát mã 1.
// Không phụ thuộc thời gian máy: TTL dùng đồng hồ giả; ngưỡng bộ nhớ có biên rộng.
import v8 from 'node:v8';
import vm from 'node:vm';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc');

const fails = [];
const check = (ok, msg) => {
  if (!ok) fails.push(msg);
};
const MB = 1024 * 1024;
const fmt = (b) => (b / MB).toFixed(1);
const heapAfterGc = () => {
  gc();
  gc();
  return process.memoryUsage().heapUsed;
};

// ---------- "Server render" giả lập ----------
const MARKER = '<!doctype html><!--ssr-page-->';
const PATHS = Array.from({ length: 30 }, (_, i) => `/san-pham/${i}`);
// Mỗi trang render ra khoảng 4 KB HTML. Chuỗi được dựng mới mỗi lần (giống render thật):
// đi qua Buffer để được một chuỗi phẳng riêng, không phải chuỗi ghép dùng chung phần 'x'.
const render = (url, user = 'khách') =>
  Buffer.from(`${MARKER}<p>Xin chào ${user}</p><main data-url="${url}">${'x'.repeat(4000)}</main>`).toString();
// URL như ngoài thực tế: cùng một trang nhưng query khác nhau theo chiến dịch, theo click.
const urlFor = (i) => `${PATHS[i % PATHS.length]}?page=1&utm_source=mail&utm_id=${i}`;
const N = 3000;

// ---------- Phần 1: Map không giới hạn, key là URL đầy đủ ----------
const naiveCache = new Map(); // cấp module: sống suốt đời process
let naiveHits = 0;
const handleNaive = (url) => {
  const hit = naiveCache.get(url);
  if (hit !== undefined) {
    naiveHits++;
    return hit;
  }
  const html = render(url);
  naiveCache.set(url, html);
  return html;
};

const h0 = heapAfterGc();
for (let i = 0; i < N; i++) handleNaive(urlFor(i));
const h1 = heapAfterGc();
const naiveGrowth = h1 - h0;
console.log(
  `[1. Map theo URL đầy đủ] ${N} request trên ${PATHS.length} trang: cache.size=${naiveCache.size}, ` +
    `trúng ${naiveHits} lần, heapUsed sau GC tăng ${fmt(naiveGrowth)} MB`,
);
check(naiveCache.size === N, `✗ Map lẽ ra có ${N} entry, thấy ${naiveCache.size}`);
check(naiveHits === 0, `✗ Query khác nhau lẽ ra không trúng lần nào, thấy ${naiveHits}`);
// 3000 × ~4 KB ≈ 12 MB; đòi ít nhất 8 MB cho biên rộng
check(naiveGrowth > 8 * MB, `✗ heapUsed lẽ ra tăng hơn 8 MB, chỉ tăng ${fmt(naiveGrowth)} MB`);

// ---------- Phần 2: heap snapshot ----------
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repro-js-14-'));

// Đọc file .heapsnapshot: đếm chuỗi có MARKER và tìm retainer của một chuỗi như vậy.
const analyze = (file) => {
  const snap = JSON.parse(fs.readFileSync(file, 'utf8'));
  const meta = snap.snapshot.meta;
  const nf = meta.node_fields;
  const NF = nf.length;
  const ef = meta.edge_fields;
  const EF = ef.length;
  const nodeTypes = meta.node_types[0];
  const edgeTypes = meta.edge_types[0];
  const iType = nf.indexOf('type');
  const iName = nf.indexOf('name');
  const iEdgeCount = nf.indexOf('edge_count');
  const iSelf = nf.indexOf('self_size');
  const eType = ef.indexOf('type');
  const eName = ef.indexOf('name_or_index');
  const eTo = ef.indexOf('to_node');
  const { nodes, edges, strings } = snap;
  const nodeCount = nodes.length / NF;
  const typeOf = (n) => nodeTypes[nodes[n * NF + iType]];
  const nameOf = (n) => strings[nodes[n * NF + iName]];

  // Dựng danh sách cạnh ngược (ai trỏ tới ai) để lần retainer
  const retainers = new Map();
  let e = 0;
  for (let n = 0; n < nodeCount; n++) {
    const count = nodes[n * NF + iEdgeCount];
    for (let k = 0; k < count; k++, e += EF) {
      const to = edges[e + eTo] / NF;
      const et = edgeTypes[edges[e + eType]];
      if (et === 'weak') continue;
      const label = et === 'element' || et === 'hidden' ? edges[e + eName] : strings[edges[e + eName]];
      if (!retainers.has(to)) retainers.set(to, []);
      retainers.get(to).push({ from: n, edgeType: et, label });
    }
  }

  let pages = 0;
  let pageBytes = 0;
  const samples = [];
  for (let n = 0; n < nodeCount; n++) {
    const t = typeOf(n);
    if ((t === 'string' || t === 'concatenated string') && nameOf(n).startsWith(MARKER)) {
      pages++;
      pageBytes += nodes[n * NF + iSelf];
      if (samples.length < 20) samples.push(n);
    }
  }

  // Lần ngược từ một trang HTML lên tới khi gặp node tên "Map" (tối đa 4 bước, BFS).
  // Thử vài chuỗi: một chuỗi có thể chỉ đang bị biến tạm trên stack giữ.
  let path_ = null;
  for (const sample of samples) {
    if (path_) break;
    const queue = [[sample]];
    const seen = new Set([sample]);
    while (queue.length && !path_) {
      const chain = queue.shift();
      const head = chain[chain.length - 1];
      if (chain.length > 1 && typeOf(head) === 'object' && nameOf(head) === 'Map') {
        path_ = chain;
        break;
      }
      if (chain.length > 4) continue;
      for (const r of retainers.get(head) ?? []) {
        if (seen.has(r.from)) continue;
        seen.add(r.from);
        queue.push([...chain, r.from]);
      }
    }
  }
  const describe = (n) => `${typeOf(n)} ${JSON.stringify(nameOf(n).slice(0, 24))}`;
  // Ai giữ chính cái Map đó? Với biến cấp module, cạnh "context" mang tên biến.
  const mapNode = path_ ? path_[path_.length - 1] : -1;
  const mapHolders = mapNode < 0 ? [] : (retainers.get(mapNode) ?? []).map((r) => `${r.edgeType} "${r.label}" của ${describe(r.from)}`);
  return {
    mapHolders,
    nodeCount,
    pages,
    pageBytes,
    retainerPath: path_ ? path_.map(describe).join(' ← ') : null,
    foundMap: !!path_,
  };
};

// Cho thấy writeHeapSnapshot là lời gọi đồng bộ: setTimeout(0) hẹn trước chỉ chạy sau khi nó xong.
const snapshotBlocking = () =>
  new Promise((resolve) => {
    let timerRanAt = -1;
    setTimeout(() => {
      timerRanAt = performance.now();
    }, 0);
    const t0 = performance.now();
    const file = v8.writeHeapSnapshot(path.join(dir, `naive-${process.pid}.heapsnapshot`));
    const t1 = performance.now();
    setTimeout(() => resolve({ file, ms: t1 - t0, timerAfterSnapshot: timerRanAt >= t1, timerRanAt, t1 }), 5);
  });

const heapBeforeSnap = heapAfterGc();
const snapA = await snapshotBlocking();
const sizeA = fs.statSync(snapA.file).size;
const resA = analyze(snapA.file);
console.log(
  `[2. heap snapshot] writeHeapSnapshot mất ${snapA.ms.toFixed(0)} ms (đồng bộ: setTimeout(0) hẹn trước chỉ chạy sau khi xong = ${snapA.timerAfterSnapshot}); ` +
    `heapUsed ${fmt(heapBeforeSnap)} MB, file ${fmt(sizeA)} MB, ${resA.nodeCount} node`,
);
console.log(`   chuỗi HTML đã render còn trong heap: ${resA.pages} (self size ${fmt(resA.pageBytes)} MB)`);
console.log(`   retainer của một trang: ${resA.retainerPath}`);
console.log(`   Map đó được giữ bởi: ${resA.mapHolders.join('; ')}`);
check(snapA.timerAfterSnapshot, '✗ setTimeout(0) lẽ ra chỉ chạy sau khi writeHeapSnapshot trả về');
check(resA.pages >= N, `✗ Snapshot lẽ ra có ít nhất ${N} chuỗi HTML, thấy ${resA.pages}`);
check(resA.foundMap, '✗ Không lần ra được Map giữ chuỗi HTML trong snapshot');
check(
  resA.mapHolders.some((h) => h.includes('"naiveCache"')),
  '✗ Lẽ ra thấy Map được giữ qua biến cấp module tên naiveCache',
);

// Bỏ cache cũ để đo các phương án sửa từ cùng mốc
naiveCache.clear();

// ---------- Phần 3: chuẩn hóa key + LRU có giới hạn ----------
// Chỉ giữ tham số thật sự đổi nội dung trang, sắp xếp để thứ tự tham số không tạo key mới.
const CONTENT_PARAMS = new Set(['page', 'sort']);
const normalizeKey = (url) => {
  const u = new URL(url, 'http://ssr.local');
  const kept = new URLSearchParams();
  for (const [k, v] of u.searchParams) if (CONTENT_PARAMS.has(k)) kept.append(k, v);
  kept.sort();
  const q = kept.toString();
  return q ? `${u.pathname}?${q}` : u.pathname;
};

// LRU tối giản dựa trên thứ tự chèn của Map: get() đưa key về cuối, set() đẩy key cũ nhất ra.
class Lru {
  constructor(max) {
    this.max = max;
    this.map = new Map();
    this.evictions = 0;
  }
  get(k) {
    if (!this.map.has(k)) return undefined;
    const v = this.map.get(k);
    this.map.delete(k);
    this.map.set(k, v);
    return v;
  }
  set(k, v) {
    this.map.delete(k);
    this.map.set(k, v);
    if (this.map.size > this.max) {
      this.map.delete(this.map.keys().next().value); // key cũ nhất theo thứ tự chèn
      this.evictions++;
    }
  }
  get size() {
    return this.map.size;
  }
}

check(
  normalizeKey('/a?utm_id=1&sort=gia&page=2') === normalizeKey('/a?page=2&sort=gia&utm_id=9'),
  '✗ normalizeKey lẽ ra bỏ utm_* và không phụ thuộc thứ tự tham số',
);

// 3a. Key đã chuẩn hóa, Map vẫn không giới hạn
const normCache = new Map();
let normHits = 0;
for (let i = 0; i < N; i++) {
  const key = normalizeKey(urlFor(i));
  if (normCache.has(key)) normHits++;
  else normCache.set(key, render(key));
}
console.log(`[3a. key chuẩn hóa] cache.size=${normCache.size}, trúng ${normHits}/${N}`);
check(normCache.size === PATHS.length, `✗ Key chuẩn hóa lẽ ra còn ${PATHS.length} entry, thấy ${normCache.size}`);

// 3b. LRU max 200, cố tình dùng key không chuẩn hóa (giả lập kẻ gửi query ngẫu nhiên)
const LRU_MAX = 200;
const lru = new Lru(LRU_MAX);
const h2 = heapAfterGc();
for (let i = 0; i < N; i++) {
  const url = urlFor(i);
  if (lru.get(url) === undefined) lru.set(url, render(url));
}
const lruGrowth = heapAfterGc() - h2;
console.log(
  `[3b. LRU max ${LRU_MAX}, key không chuẩn hóa] cache.size=${lru.size}, loại ${lru.evictions} entry, heapUsed sau GC tăng ${fmt(lruGrowth)} MB`,
);
check(lru.size === LRU_MAX, `✗ LRU lẽ ra giữ đúng ${LRU_MAX} entry, thấy ${lru.size}`);
check(lruGrowth < naiveGrowth / 4, `✗ LRU lẽ ra tăng heap dưới 1/4 so với Map không giới hạn`);
// LRU giữ cái vừa dùng: đọc lại key cũ nhất còn trong cache rồi chèn 1 key mới, key đó phải còn
const oldest = lru.map.keys().next().value;
lru.get(oldest);
lru.set('/moi', render('/moi'));
check(lru.map.has(oldest), '✗ LRU lẽ ra giữ key vừa được đọc lại');

const snapB = v8.writeHeapSnapshot(path.join(dir, `lru-${process.pid}.heapsnapshot`));
const resB = analyze(snapB);
console.log(`   heap snapshot sau khi sửa: còn ${resB.pages} chuỗi HTML (Map cũ đã clear, LRU giữ ${lru.size}, cache chuẩn hóa giữ ${normCache.size})`);
check(
  resB.pages <= LRU_MAX + 1 + PATHS.length + 5,
  `✗ Sau khi sửa lẽ ra còn khoảng ${LRU_MAX + 1 + PATHS.length} chuỗi HTML, thấy ${resB.pages}`,
);

// ---------- Phần 4: bẫy TTL không có giới hạn kích thước ----------
let fakeNow = 0; // đồng hồ giả, không phụ thuộc thời gian máy
const TTL = 60_000;
const ttlCache = new Map();
const ttlGet = (k) => {
  const e = ttlCache.get(k);
  if (!e) return undefined;
  if (fakeNow - e.at > TTL) {
    ttlCache.delete(k); // chỉ xóa khi có người đọc đúng key này
    return undefined;
  }
  return e.v;
};
for (let i = 0; i < N; i++) {
  const url = urlFor(i);
  if (ttlGet(url) === undefined) ttlCache.set(url, { v: render(url), at: fakeNow });
}
fakeNow += 10 * TTL; // 10 lần TTL trôi qua, mọi entry đã hết hạn
let expiredStillHeld = 0;
for (const e of ttlCache.values()) if (fakeNow - e.at > TTL) expiredStillHeld++;
console.log(
  `[4. bẫy TTL không giới hạn] sau 10×TTL: cache.size=${ttlCache.size}, trong đó ${expiredStillHeld} entry đã hết hạn vẫn bị Map giữ`,
);
check(expiredStillHeld === N, `✗ Lẽ ra cả ${N} entry hết hạn vẫn nằm trong Map, thấy ${expiredStillHeld}`);
// Đọc lại đúng một key thì chỉ key đó bị dọn
ttlGet(urlFor(0));
check(ttlCache.size === N - 1, '✗ Đọc lại một key hết hạn lẽ ra chỉ xóa đúng key đó');
ttlCache.clear();

// ---------- Phần 5: rò rỉ dữ liệu giữa các request ----------
const leakyCache = new Map();
const handlePersonal = (url, cookieUser) => {
  if (leakyCache.has(url)) return leakyCache.get(url);
  const html = render(url, cookieUser); // HTML có tên người dùng lấy từ cookie
  leakyCache.set(url, html);
  return html;
};
const forA = handlePersonal('/tai-khoan', 'An');
const forB = handlePersonal('/tai-khoan', 'Bình');
const leaked = forB.includes('Xin chào An');
// Sửa: chỉ cache phần công khai, phần cá nhân ghép theo từng request
const publicCache = new Map();
const handleSafe = (url, cookieUser) => {
  let shell = publicCache.get(url);
  if (shell === undefined) {
    shell = render(url, '{{user}}');
    publicCache.set(url, shell);
  }
  return shell.replace('{{user}}', cookieUser);
};
const safeA = handleSafe('/tai-khoan', 'An');
const safeB = handleSafe('/tai-khoan', 'Bình');
console.log(
  `[5. rò rỉ giữa request] cache theo URL: user Bình nhận "${forB.match(/Xin chào [^<]+/)[0]}"; ` +
    `chỉ cache phần công khai: user Bình nhận "${safeB.match(/Xin chào [^<]+/)[0]}"`,
);
check(forA.includes('Xin chào An'), '✗ Request đầu lẽ ra thấy tên của chính nó');
check(leaked, '✗ Lẽ ra user Bình nhận HTML có tên An (rò rỉ giữa request)');
check(safeA.includes('Xin chào An') && safeB.includes('Xin chào Bình'), '✗ Bản sửa lẽ ra trả đúng tên cho từng user');

fs.rmSync(dir, { recursive: true, force: true });

if (fails.length) {
  for (const f of fails) console.log(f);
  process.exit(1);
}
console.log(
  '✓ Repro js-14 đạt kỳ vọng: Map theo URL đầy đủ phình theo số query khác nhau, heap snapshot lần ra Map giữ HTML; ' +
    'key chuẩn hóa và LRU có trần, TTL đơn thuần thì không; cache HTML cá nhân hóa làm rò dữ liệu giữa user',
);
