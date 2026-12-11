// Repro js-10: timeout bằng Promise.race so với AbortSignal.timeout + AbortSignal.any.
// Chạy: cd content/repro/js-10 && node run.mjs   (Node 22 trở lên, không cần mạng)
// Tự kiểm tra: đúng kỳ vọng thì thoát 0, sai thì in "✗ …" và thoát 1.
import http from 'node:http';
import { getEventListeners } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';

const loi = [];
function kiem(dieuKien, moTa) {
  if (!dieuKien) loi.push(moTa);
}

// ---------- Server giả lập ----------
// /slow?id=…&ms=… : làm việc ms mili giây rồi trả JSON. Nghe 'close' của response:
//                    nếu writableEnded còn false thì client đã bỏ đi, server hủy phần việc.
// /fast?id=…      : trả ngay.
// /flaky?id=…     : luôn trả 503 (để client thử lại).
const trangThai = new Map(); // id -> { xong, huy, soRequest }
function st(id) {
  if (!trangThai.has(id)) trangThai.set(id, { xong: false, huy: false, soRequest: 0 });
  return trangThai.get(id);
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const id = u.searchParams.get('id');
  const s = st(id);
  s.soRequest++;
  if (u.pathname === '/fast') {
    s.xong = true;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ id }));
    return;
  }
  if (u.pathname === '/flaky') {
    res.statusCode = 503;
    res.end('busy');
    return;
  }
  const ms = Number(u.searchParams.get('ms'));
  const viec = setTimeout(() => {
    s.xong = true;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ id }));
  }, ms);
  res.on('close', () => {
    if (!res.writableEnded) {
      clearTimeout(viec);
      s.huy = true;
    }
  });
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

async function cho(dieuKien, toiDaMs) {
  const batDau = performance.now();
  while (!dieuKien() && performance.now() - batDau < toiDaMs) await sleep(5);
  return dieuKien();
}

// ---------- Cách cũ: Promise.race với setTimeout ----------
const doDac = { bodyVeMuon: 0, timerChayMuon: 0 };
function loadRace(path, ms) {
  let daXong = false;
  const req = fetch(base + path)
    .then((r) => r.json())
    .then((v) => {
      if (daXong) doDac.bodyVeMuon++;
      return v;
    });
  const hetGio = new Promise((_, reject) =>
    setTimeout(() => {
      if (daXong) doDac.timerChayMuon++;
      reject(new Error('timeout'));
    }, ms),
  );
  return Promise.race([req, hetGio]).finally(() => {
    daXong = true;
  });
}

// ---------- Cách mới: một signal gộp đi xuyên các tầng ----------
async function load(path, { signal, timeoutMs }) {
  const timeout = AbortSignal.timeout(timeoutMs);
  const gop = AbortSignal.any([signal, timeout]);
  try {
    const res = await fetch(base + path, { signal: gop });
    return await res.json();
  } catch (err) {
    throw phanLoai(err, gop);
  }
}

// Phân loại theo lý do hủy của signal gộp, không theo err.name.
function phanLoai(err, gop) {
  if (gop.aborted) {
    const loai = gop.reason?.name === 'TimeoutError' ? 'timeout' : 'nguoi-dung';
    return Object.assign(new Error(loai, { cause: err }), { loai, tenLoiGoc: err?.name });
  }
  return Object.assign(new Error('loi-khac', { cause: err }), { loai: 'loi-khac', tenLoiGoc: err?.name });
}

// Tầng service có thử lại và chờ backoff. Mọi tầng nhận cùng một signal.
async function loadRetry(path, { signal, timeoutMs, backoffMs }) {
  const gop = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
  try {
    for (let lan = 0; lan < 3; lan++) {
      const res = await fetch(base + path, { signal: gop });
      if (res.ok) return await res.json();
      await res.arrayBuffer();
      await sleep(backoffMs, undefined, { signal: gop }); // backoff cũng hủy được
    }
    throw new Error('het-lan-thu');
  } catch (err) {
    throw phanLoai(err, gop);
  }
}

const ketQua = [];

// 1. Promise.race hết giờ: request vẫn chạy tới cùng.
{
  const t0 = performance.now();
  let loiRace = null;
  try {
    await loadRace('/slow?id=race-cham&ms=300', 50);
  } catch (e) {
    loiRace = e;
  }
  const tRace = performance.now() - t0;
  await cho(() => doDac.bodyVeMuon > 0, 1000);
  const s = st('race-cham');
  ketQua.push(
    `[Promise.race, hết giờ] race reject sau ${tRace.toFixed(0)} ms với "${loiRace?.message}"; server: xong=${s.xong}, hủy=${s.huy}; body vẫn về sau khi race đã xong: ${doDac.bodyVeMuon} lần`,
  );
  kiem(loiRace?.message === 'timeout', 'Promise.race phải reject với lỗi timeout tự tạo');
  kiem(s.xong && !s.huy, 'Với Promise.race, server phải chạy hết việc (không bị hủy)');
  kiem(doDac.bodyVeMuon === 1, 'Với Promise.race, fetch vẫn tải xong body sau khi race đã reject');
}

// 2. Promise.race thắng nhanh: timer không được xóa, callback vẫn chạy về sau.
{
  await loadRace('/fast?id=race-nhanh', 150);
  const truoc = doDac.timerChayMuon;
  await cho(() => doDac.timerChayMuon > truoc, 1000);
  ketQua.push(
    `[Promise.race, request thắng] timer 150 ms vẫn chạy callback sau khi race đã resolve: ${doDac.timerChayMuon - truoc} lần`,
  );
  kiem(doDac.timerChayMuon - truoc === 1, 'Timer của Promise.race phải vẫn chạy sau khi request đã thắng');
}

// 3. AbortSignal.timeout gộp bằng AbortSignal.any: hết giờ thì request bị hủy tới server.
{
  const user = new AbortController();
  let e = null;
  const t0 = performance.now();
  try {
    await load('/slow?id=sig-timeout&ms=300', { signal: user.signal, timeoutMs: 50 });
  } catch (err) {
    e = err;
  }
  const t = performance.now() - t0;
  await cho(() => st('sig-timeout').huy, 500);
  const s = st('sig-timeout');
  ketQua.push(
    `[signal gộp, hết giờ] reject sau ${t.toFixed(0)} ms, err.name gốc = ${e?.tenLoiGoc}, phân loại = ${e?.loai}; server: xong=${s.xong}, hủy=${s.huy}`,
  );
  kiem(e?.tenLoiGoc === 'TimeoutError', 'fetch phải reject với TimeoutError khi AbortSignal.timeout hết giờ');
  kiem(e?.loai === 'timeout', 'Phải phân loại là timeout');
  kiem(s.huy && !s.xong, 'Server phải thấy close sớm và hủy phần việc');
}

// 4. Người dùng hủy trước khi hết giờ: AbortError, phân loại khác.
{
  const user = new AbortController();
  setTimeout(() => user.abort(), 30);
  let e = null;
  try {
    await load('/slow?id=sig-user&ms=300', { signal: user.signal, timeoutMs: 1000 });
  } catch (err) {
    e = err;
  }
  await cho(() => st('sig-user').huy, 500);
  const s = st('sig-user');
  ketQua.push(
    `[signal gộp, người dùng hủy] err.name gốc = ${e?.tenLoiGoc}, phân loại = ${e?.loai}; server: xong=${s.xong}, hủy=${s.huy}`,
  );
  kiem(e?.tenLoiGoc === 'AbortError', 'fetch phải reject với AbortError khi người dùng hủy');
  kiem(e?.loai === 'nguoi-dung', 'Phải phân loại là người dùng hủy');
  kiem(s.huy && !s.xong, 'Server phải hủy phần việc khi người dùng hủy');
}

// 5. Hết giờ giữa lúc chờ backoff: timers/promises ném AbortError dù lý do là TimeoutError.
{
  const user = new AbortController();
  let e = null;
  const t0 = performance.now();
  try {
    await loadRetry('/flaky?id=retry', { signal: user.signal, timeoutMs: 100, backoffMs: 1000 });
  } catch (err) {
    e = err;
  }
  const t = performance.now() - t0;
  const s = st('retry');
  ketQua.push(
    `[hết giờ khi đang backoff] reject sau ${t.toFixed(0)} ms, err.name gốc = ${e?.tenLoiGoc}, cause của lỗi gốc = ${e?.cause?.cause?.name}, phân loại theo signal.reason = ${e?.loai}; server nhận ${s.soRequest} request`,
  );
  kiem(e?.tenLoiGoc === 'AbortError', 'timers/promises phải ném lỗi tên AbortError dù lý do hủy là timeout');
  kiem(e?.cause?.cause?.name === 'TimeoutError', 'cause của AbortError từ timers/promises phải là TimeoutError');
  kiem(e?.loai === 'timeout', 'Phân loại theo signal.reason phải ra timeout');
  kiem(s.soRequest === 1, 'Không được gửi lần thử lại nào sau khi đã hết giờ');
  kiem(t < 800, `Backoff 1000 ms phải bị cắt ngang ngay khi hết giờ (đo được ${t.toFixed(0)} ms)`);
}

// 6. Listener trên signal sống lâu: thêm mà không gỡ thì tích lại.
{
  const N = 20;
  const trangLeak = new AbortController();
  for (let i = 0; i < N; i++) {
    const c = new AbortController();
    trangLeak.signal.addEventListener('abort', () => c.abort(trangLeak.signal.reason));
    await fetch(`${base}/fast?id=leak-${i}`, { signal: c.signal }).then((r) => r.json());
  }
  const soLeak = getEventListeners(trangLeak.signal, 'abort').length;

  const trangGo = new AbortController();
  for (let i = 0; i < N; i++) {
    const c = new AbortController();
    const onAbort = () => c.abort(trangGo.signal.reason);
    trangGo.signal.addEventListener('abort', onAbort);
    try {
      await fetch(`${base}/fast?id=go-${i}`, { signal: c.signal }).then((r) => r.json());
    } finally {
      trangGo.signal.removeEventListener('abort', onAbort);
    }
  }
  const soGo = getEventListeners(trangGo.signal, 'abort').length;

  const trangAny = new AbortController();
  for (let i = 0; i < N; i++) {
    await load(`/fast?id=any-${i}`, { signal: trangAny.signal, timeoutMs: 5000 });
  }
  const soAny = getEventListeners(trangAny.signal, 'abort').length;

  ketQua.push(
    `[signal sống lâu, ${N} lần gọi] listener 'abort' còn lại: thêm mà không gỡ = ${soLeak}, gỡ trong finally = ${soGo}, dùng AbortSignal.any = ${soAny}`,
  );
  kiem(soLeak === N, `Thêm listener mà không gỡ phải để lại ${N} listener (thấy ${soLeak})`);
  kiem(soGo === 0, `Gỡ trong finally phải còn 0 listener (thấy ${soGo})`);
  kiem(soAny === 0, `AbortSignal.any không được gắn listener lên signal nguồn (thấy ${soAny})`);
}

// 7. Timer giữ event loop: setTimeout của Promise.race hiện trong process.getActiveResourcesInfo().
{
  const dem = () => process.getActiveResourcesInfo().filter((x) => x === 'Timeout').length;
  const truoc = dem();
  let h;
  await Promise.race([
    Promise.resolve('ok'),
    new Promise((_, reject) => {
      h = setTimeout(() => reject(new Error('timeout')), 5000);
    }),
  ]);
  const sauRace = dem() - truoc;
  clearTimeout(h);
  const sauClear = dem() - truoc;
  const sig = AbortSignal.timeout(5000);
  sig.addEventListener('abort', () => {});
  const sauSignal = dem() - truoc;
  ketQua.push(
    `[event loop] số 'Timeout' tăng thêm trong getActiveResourcesInfo(): sau Promise.race đã xong = ${sauRace}, sau clearTimeout = ${sauClear}, sau AbortSignal.timeout có listener = ${sauSignal}`,
  );
  kiem(sauRace === 1, `Timer của Promise.race chưa xóa phải hiện là 'Timeout' (thấy ${sauRace})`);
  kiem(sauClear === 0, `Sau clearTimeout không còn 'Timeout' thừa (thấy ${sauClear})`);
  kiem(sauSignal === 0, `AbortSignal.timeout không được hiện là 'Timeout' giữ event loop (thấy ${sauSignal})`);
}

// 8. Timeout từng lần thử kết hợp hạn tổng: timeout của một lần thì thử lại, hạn tổng thì bỏ cuộc.
async function loadTheoLan(path, { signal, tongMs, moiLanMs, soLan }) {
  const tong = AbortSignal.any([signal, AbortSignal.timeout(tongMs)]);
  for (let lan = 0; lan < soLan; lan++) {
    const lanNay = AbortSignal.any([tong, AbortSignal.timeout(moiLanMs)]);
    try {
      const res = await fetch(base + path, { signal: lanNay });
      return await res.json();
    } catch (err) {
      if (tong.aborted) throw phanLoai(err, tong); // hạn tổng hoặc người dùng: bỏ cuộc
      if (!lanNay.aborted) throw phanLoai(err, lanNay); // lỗi khác: không phải hủy
      // Chỉ lần thử này hết giờ: thử lại.
    }
  }
  throw Object.assign(new Error('het-lan-thu'), { loai: 'het-lan-thu' });
}
{
  const user = new AbortController();
  let eA = null;
  try {
    await loadTheoLan('/slow?id=lan-a&ms=1000', { signal: user.signal, tongMs: 5000, moiLanMs: 80, soLan: 3 });
  } catch (err) {
    eA = err;
  }
  await cho(() => st('lan-a').huy, 500);
  let eB = null;
  try {
    await loadTheoLan('/slow?id=lan-b&ms=1000', { signal: user.signal, tongMs: 300, moiLanMs: 200, soLan: 3 });
  } catch (err) {
    eB = err;
  }
  await cho(() => st('lan-b').huy, 500);
  const a = st('lan-a');
  const b = st('lan-b');
  ketQua.push(
    `[timeout từng lần + hạn tổng] mỗi lần 80 ms, tổng 5000 ms: phân loại = ${eA?.loai}, server nhận ${a.soRequest} request; mỗi lần 200 ms, tổng 300 ms: phân loại = ${eB?.loai}, server nhận ${b.soRequest} request`,
  );
  kiem(eA?.loai === 'het-lan-thu' && a.soRequest === 3, 'Timeout từng lần phải dẫn tới thử lại đủ 3 lần rồi hết lượt');
  kiem(eB?.loai === 'timeout' && b.soRequest === 2, 'Hạn tổng phải cắt ngang lần thử thứ 2 và được phân loại là timeout tổng');
}

server.close();
server.closeAllConnections?.();

for (const dong of ketQua) console.log(dong);
if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log('✓ Repro js-10 đạt kỳ vọng: Promise.race không hủy gì, signal gộp hủy tới server và phân biệt được hết giờ với người dùng hủy');
process.exit(0);
