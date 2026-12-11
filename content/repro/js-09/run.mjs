// Repro js-09: trang tổng quan gọi 20 API cùng lúc.
// So sánh Promise.all với Promise.allSettled, đo số request đồng thời server thấy khi có và không có
// giới hạn đồng thời, hủy khi người dùng rời trang, và timeout từng request bằng AbortSignal.any + AbortSignal.timeout.
// Server HTTP thật trên 127.0.0.1, client dùng fetch có sẵn của Node.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát mã 0, sai thì in "✗ …" và thoát mã 1.
import http from 'node:http';

const N = 20; // số API của trang tổng quan
const LIMIT = 4; // giới hạn số request chạy cùng lúc
const DELAY_MS = 100; // mỗi API "thường" trả lời sau 100 ms
const TIMEOUT_MS = 300; // timeout của từng request
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Server giả lập backend ----------
// mode 'delay': trả lời sau DELAY_MS. mode 'gate': giữ response tới khi repro gọi release().
// Đường dẫn /fail trả 500 ngay. Đường dẫn /hang không bao giờ trả lời.
function startServer(mode) {
  const s = { received: 0, inFlight: 0, maxInFlight: 0, completed: 0, closedEarly: 0, held: [] };
  const server = http.createServer((req, res) => {
    s.received++;
    s.inFlight++;
    s.maxInFlight = Math.max(s.maxInFlight, s.inFlight);
    let timer = null;
    res.on('close', () => {
      s.inFlight--;
      if (timer) clearTimeout(timer);
      // writableEnded = false: server chưa gọi res.end() mà kết nối đã đóng, tức client đã hủy.
      if (!res.writableEnded) s.closedEarly++;
    });
    const finish = () => {
      if (res.destroyed) return;
      s.completed++;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ path: req.url }));
    };
    if (req.url === '/fail') {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end('{"error":"boom"}');
      return;
    }
    if (req.url === '/hang') return;
    if (mode === 'gate') s.held.push(finish);
    else timer = setTimeout(finish, DELAY_MS);
  });
  s.release = () => {
    for (const f of s.held.splice(0)) f();
  };
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      s.port = server.address().port;
      s.stop = () => {
        server.closeAllConnections();
        server.close();
      };
      resolve(s);
    });
  });
}

async function waitFor(cond, what, ms = 5000) {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) {
      console.log(`✗ hết giờ khi chờ: ${what}`);
      process.exit(1);
    }
    await sleep(5);
  }
}

async function getJSON(port, path, signal) {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} ở ${path}`);
  return res.json();
}

// ---------- Hàng đợi giới hạn đồng thời tự viết (cùng ý tưởng với p-limit) ----------
function createLimiter(limit) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= limit || queue.length === 0) return;
    const job = queue.shift();
    // Việc còn trong hàng đợi mà trang đã hủy thì không chạy nữa. Với fetch thì đây là lớp phòng thủ thêm:
    // fetch nhận một signal đã hủy cũng reject ngay. Nhưng task có thể làm việc khác trước khi gọi fetch.
    if (job.signal?.aborted) {
      job.reject(job.signal.reason);
      next();
      return;
    }
    active++;
    Promise.resolve()
      .then(job.task)
      .then(job.resolve, job.reject)
      .finally(() => {
        active--;
        next();
      });
  };
  return (task, signal) =>
    new Promise((resolve, reject) => {
      queue.push({ task, resolve, reject, signal });
      next();
    });
}

const paths = (failAt) => Array.from({ length: N }, (_, i) => (i === failAt ? '/fail' : `/api/${i}`));
const errors = [];
const check = (ok, msg) => {
  if (!ok) errors.push(msg);
};

// ---------- 1. Promise.all: một API phụ lỗi là cả trang lỗi, các request khác vẫn chạy ----------
{
  const s = await startServer('gate');
  let rejectedWith = null;
  const all = Promise.all(paths(7).map((p) => getJSON(s.port, p))).catch((e) => {
    rejectedWith = e;
  });
  await all;
  const completedAtReject = s.completed;
  await waitFor(() => s.received === N, 'server nhận đủ 20 request');
  s.release();
  await waitFor(() => s.completed === N - 1, '19 request còn lại chạy xong');
  await sleep(50);
  console.log(
    `[Promise.all] reject với "${rejectedWith?.message}"; lúc reject server mới xong ${completedAtReject} request; ` +
      `sau đó server vẫn chạy xong ${s.completed}/${N - 1} request còn lại, bị cắt sớm: ${s.closedEarly}`,
  );
  check(rejectedWith?.message === 'HTTP 500 ở /fail', 'Promise.all phải reject với lỗi của /fail');
  check(completedAtReject === 0, `lúc Promise.all reject chưa request nào xong, thấy ${completedAtReject}`);
  check(s.completed === N - 1 && s.closedEarly === 0, 'reject sớm không được hủy 19 request còn lại');
  s.stop();
}

// ---------- 2. Promise.allSettled: hiển thị một phần ----------
{
  const s = await startServer('delay');
  const results = await Promise.allSettled(paths(7).map((p) => getJSON(s.port, p)));
  const ok = results.filter((r) => r.status === 'fulfilled').length;
  const failed = results.filter((r) => r.status === 'rejected').map((r) => r.reason.message);
  console.log(`[Promise.allSettled] ${ok} khối hiển thị được, ${failed.length} khối lỗi: ${JSON.stringify(failed)}`);
  check(ok === N - 1 && failed.length === 1, `allSettled phải cho 19 fulfilled + 1 rejected, thấy ${ok} + ${failed.length}`);
  s.stop();
}

// ---------- 3. Số request đồng thời server thấy: không giới hạn và giới hạn LIMIT ----------
let unlimitedMs = 0;
let limitedMs = 0;
{
  const s = await startServer('delay');
  const t0 = performance.now();
  await Promise.all(paths(-1).map((p) => getJSON(s.port, p)));
  unlimitedMs = performance.now() - t0;
  console.log(`[không giới hạn] server thấy tối đa ${s.maxInFlight} request cùng lúc; tổng ${unlimitedMs.toFixed(0)} ms`);
  check(s.maxInFlight > LIMIT, `không giới hạn thì server phải thấy hơn ${LIMIT} request cùng lúc, thấy ${s.maxInFlight}`);
  s.stop();
}
{
  const s = await startServer('delay');
  const limit = createLimiter(LIMIT);
  const t0 = performance.now();
  await Promise.all(paths(-1).map((p) => limit(() => getJSON(s.port, p))));
  limitedMs = performance.now() - t0;
  console.log(`[giới hạn ${LIMIT}] server thấy tối đa ${s.maxInFlight} request cùng lúc; tổng ${limitedMs.toFixed(0)} ms`);
  check(s.maxInFlight <= LIMIT, `giới hạn ${LIMIT} mà server thấy ${s.maxInFlight} request cùng lúc`);
  // 20 request, mỗi đợt tối đa 4, mỗi request ít nhất 100 ms: tổng không thể dưới 5 x 100 ms.
  check(limitedMs >= (N / LIMIT) * DELAY_MS, `giới hạn ${LIMIT} phải mất ít nhất ${(N / LIMIT) * DELAY_MS} ms, thấy ${limitedMs.toFixed(0)}`);
  s.stop();
}

// ---------- 4. Người dùng rời trang: abort() ----------
{
  // 4a. Không giới hạn: cả 20 request đã tới backend trước khi kịp hủy.
  const s = await startServer('gate');
  const page = new AbortController();
  const settled = Promise.allSettled(paths(-1).map((p) => getJSON(s.port, p, page.signal)));
  await waitFor(() => s.received === N, 'server nhận đủ 20 request');
  page.abort();
  const results = await settled;
  await waitFor(() => s.closedEarly === N, 'server thấy 20 kết nối bị cắt');
  const abortErrors = results.filter((r) => r.status === 'rejected' && r.reason.name === 'AbortError').length;
  console.log(`[rời trang, không giới hạn] backend đã nhận ${s.received} request; ${abortErrors} AbortError; server thấy ${s.closedEarly} kết nối bị cắt`);
  check(s.received === N && abortErrors === N, 'không giới hạn: 20 request tới backend, 20 AbortError');
  s.stop();
}
{
  // 4b. Giới hạn LIMIT: request còn trong hàng đợi không bao giờ được gửi.
  const s = await startServer('gate');
  const page = new AbortController();
  const limit = createLimiter(LIMIT);
  const settled = Promise.allSettled(paths(-1).map((p) => limit(() => getJSON(s.port, p, page.signal), page.signal)));
  await waitFor(() => s.received >= LIMIT, `server nhận ${LIMIT} request đầu`);
  await sleep(100); // chắc chắn không có request thứ LIMIT+1 nào chen vào khi chưa có slot trống
  const receivedBeforeAbort = s.received;
  page.abort();
  const results = await settled;
  await sleep(100);
  const abortErrors = results.filter((r) => r.status === 'rejected' && r.reason.name === 'AbortError').length;
  console.log(
    `[rời trang, giới hạn ${LIMIT}] backend chỉ nhận ${s.received} request (trước khi hủy: ${receivedBeforeAbort}); ` +
      `${N - s.received} request trong hàng đợi không được gửi; ${abortErrors} AbortError`,
  );
  check(s.received === LIMIT, `giới hạn ${LIMIT}: backend chỉ được nhận ${LIMIT} request, thấy ${s.received}`);
  check(abortErrors === N, `giới hạn ${LIMIT}: cả 20 lời gọi phải reject AbortError, thấy ${abortErrors}`);
  s.stop();
}

// ---------- 5. Timeout từng request + hủy cả trang: AbortSignal.any ----------
{
  const s = await startServer('delay');
  const page = new AbortController();
  const list = ['/api/0', '/api/1', '/hang', '/api/3'];
  const results = await Promise.allSettled(
    list.map((p) => getJSON(s.port, p, AbortSignal.any([page.signal, AbortSignal.timeout(TIMEOUT_MS)]))),
  );
  const names = results.map((r) => (r.status === 'fulfilled' ? 'ok' : r.reason.name));
  console.log(`[timeout ${TIMEOUT_MS} ms] kết quả: ${JSON.stringify(names)}; signal của trang bị hủy: ${page.signal.aborted}`);
  check(
    JSON.stringify(names) === JSON.stringify(['ok', 'ok', 'TimeoutError', 'ok']),
    `API treo phải reject TimeoutError, các API khác ok; thấy ${JSON.stringify(names)}`,
  );
  check(page.signal.aborted === false, 'timeout của một request không được hủy signal của trang');

  // Rời trang khi request treo còn chạy: lần này lý do là AbortError, không phải TimeoutError.
  const p = getJSON(s.port, '/hang', AbortSignal.any([page.signal, AbortSignal.timeout(TIMEOUT_MS)])).catch((e) => e.name);
  await sleep(50);
  page.abort();
  const name = await p;
  console.log(`[rời trang trước timeout] lỗi: ${name}`);
  check(name === 'AbortError', `rời trang trước timeout phải là AbortError, thấy ${name}`);
  s.stop();
}

// ---------- 6. React StrictMode ở dev: mount, cleanup, mount lại ----------
// Mô phỏng effect chạy hai lần. Cleanup của lần đầu gọi abort().
{
  const s = await startServer('delay');
  const list = ['/api/0', '/api/1', '/api/2'];
  const runEffect = (getController) => {
    const ctrl = getController();
    const done = Promise.allSettled(list.map((p) => getJSON(s.port, p, ctrl.signal)));
    return { cleanup: () => ctrl.abort(), done };
  };

  // 6a. Controller tạo MỘT lần ngoài effect: sau cleanup đầu tiên nó đã aborted, lần mount thứ hai hỏng.
  const shared = new AbortController();
  const first = runEffect(() => shared);
  first.cleanup(); // StrictMode: cleanup ngay sau mount đầu
  await first.done;
  await sleep(50); // để request nào của lần mount đầu (nếu có) kịp tới server trước khi đếm
  const receivedBefore = s.received;
  const second = await runEffect(() => shared).done;
  await sleep(50);
  const secondNames = second.map((r) => (r.status === 'fulfilled' ? 'ok' : r.reason.name));
  const sentBySecond = s.received - receivedBefore;
  console.log(
    `[StrictMode, controller tạo một lần] lần mount thứ hai: ${JSON.stringify(secondNames)}; ` +
      `backend nhận thêm ${sentBySecond} request; lý do của abort() không truyền lý do: ${shared.signal.reason?.name}`,
  );
  check(secondNames.every((n) => n === 'AbortError'), `controller dùng lại: lần mount thứ hai phải toàn AbortError, thấy ${JSON.stringify(secondNames)}`);
  check(sentBySecond === 0, `controller dùng lại: lần mount thứ hai không được gửi request nào, thấy ${sentBySecond}`);
  check(shared.signal.reason?.name === 'AbortError', 'abort() không truyền lý do phải cho lý do là AbortError');

  // 6b. Controller tạo MỚI trong mỗi lần chạy effect: lần mount thứ hai chạy bình thường.
  const a = runEffect(() => new AbortController());
  a.cleanup();
  await a.done;
  const b = await runEffect(() => new AbortController()).done;
  const bNames = b.map((r) => (r.status === 'fulfilled' ? 'ok' : r.reason.name));
  console.log(`[StrictMode, controller tạo trong effect] lần mount thứ hai: ${JSON.stringify(bNames)}`);
  check(bNames.every((n) => n === 'ok'), `controller mới mỗi lần: lần mount thứ hai phải ok, thấy ${JSON.stringify(bNames)}`);
  s.stop();
}

// ---------- 7. Thứ tự vào hàng đợi: API bắt buộc vào trước hay sau ----------
// Đúng như code mẫu của bài: gọi nhóm bắt buộc trước, rồi khối phụ, không await nhóm bắt buộc xong mới gọi khối phụ.
// Đo "thời gian tới khi nhóm bắt buộc xong" bằng số request server đã xong lúc nhóm bắt buộc resolve (tất định),
// kèm thời gian để tham khảo.
const REQUIRED = ['/me', '/kpi'];
const WIDGETS = Array.from({ length: N - REQUIRED.length }, (_, i) => `/widget/${i}`);
async function loadRequiredTime(requiredFirst) {
  const s = await startServer('delay');
  const limit = createLimiter(LIMIT);
  const call = (p) => limit(() => getJSON(s.port, p));
  const t0 = performance.now();
  let required;
  let widgets;
  if (requiredFirst) {
    required = Promise.all(REQUIRED.map(call));
    widgets = Promise.allSettled(WIDGETS.map(call));
  } else {
    widgets = Promise.allSettled(WIDGETS.map(call));
    required = Promise.all(REQUIRED.map(call));
  }
  await required;
  const ms = performance.now() - t0;
  const completedAtRequired = s.completed;
  await widgets;
  const totalMs = performance.now() - t0;
  s.stop();
  return { ms, completedAtRequired, totalMs };
}
{
  const first = await loadRequiredTime(true);
  const last = await loadRequiredTime(false);
  console.log(
    `[giới hạn ${LIMIT}, bắt buộc vào trước] nhóm bắt buộc xong sau ${first.ms.toFixed(0)} ms, lúc đó server mới xong ${first.completedAtRequired} request; ` +
      `tổng ${first.totalMs.toFixed(0)} ms`,
  );
  console.log(
    `[giới hạn ${LIMIT}, bắt buộc vào sau] nhóm bắt buộc xong sau ${last.ms.toFixed(0)} ms, lúc đó server đã xong ${last.completedAtRequired} request; ` +
      `tổng ${last.totalMs.toFixed(0)} ms`,
  );
  // Vào trước: hai API bắt buộc nằm trong đợt đầu, xong khi server mới xong tối đa LIMIT request.
  check(first.completedAtRequired <= LIMIT, `bắt buộc vào trước phải xong trong đợt đầu, server đã xong ${first.completedAtRequired}`);
  // Vào sau: hai API bắt buộc ở cuối hàng đợi, chỉ bắt đầu khi đã có ít nhất N - LIMIT - 1 request khác xong.
  check(last.completedAtRequired >= N - LIMIT - 1, `bắt buộc vào sau phải chờ gần hết hàng đợi, server mới xong ${last.completedAtRequired}`);
  // Đợt đầu tối đa LIMIT request x 100 ms, còn vào sau thì phải chờ ít nhất 4 đợt.
  check(last.ms >= (N / LIMIT - 1) * DELAY_MS, `bắt buộc vào sau phải mất ít nhất ${(N / LIMIT - 1) * DELAY_MS} ms, thấy ${last.ms.toFixed(0)}`);
  check(first.ms < last.ms, 'bắt buộc vào trước phải xong sớm hơn bắt buộc vào sau');
  // Tổng thời gian hết 20 API thì vẫn ít nhất 5 đợt dù thứ tự nào.
  check(first.totalMs >= (N / LIMIT) * DELAY_MS, `tổng vẫn phải ít nhất ${(N / LIMIT) * DELAY_MS} ms, thấy ${first.totalMs.toFixed(0)}`);
}

// ---------- 7b. Một API bắt buộc lỗi: catch rồi page.abort() phần còn lại ----------
{
  const s = await startServer('gate');
  const page = new AbortController();
  const limit = createLimiter(LIMIT);
  const call = (p) => limit(() => getJSON(s.port, p, page.signal), page.signal);
  const required = Promise.all(['/fail', '/kpi'].map(call));
  const widgets = Promise.allSettled(WIDGETS.map(call));
  let err = null;
  try {
    await required;
  } catch (e) {
    err = e;
    page.abort();
  }
  const w = await widgets;
  await sleep(100);
  s.release();
  const widgetAbort = w.filter((r) => r.status === 'rejected' && r.reason.name === 'AbortError').length;
  console.log(
    `[bắt buộc lỗi → page.abort()] lỗi: "${err?.message}"; backend chỉ nhận ${s.received}/${N} request; ` +
      `${widgetAbort}/${WIDGETS.length} khối phụ reject AbortError`,
  );
  check(err?.message === 'HTTP 500 ở /fail', 'nhóm bắt buộc phải reject với lỗi của /fail');
  check(s.received <= LIMIT + 1, `sau page.abort() backend chỉ được nhận tối đa ${LIMIT + 1} request, thấy ${s.received}`);
  check(widgetAbort === WIDGETS.length, `mọi khối phụ phải reject AbortError, thấy ${widgetAbort}`);
  s.stop();
}

// ---------- 7c. Rời trang khi nhóm bắt buộc còn chạy: catch không được hiện màn hình lỗi ----------
{
  const s = await startServer('gate');
  const page = new AbortController();
  const limit = createLimiter(LIMIT);
  const call = (p) => limit(() => getJSON(s.port, p, page.signal), page.signal);
  const load = async () => {
    const required = Promise.all(REQUIRED.map(call));
    const widgets = Promise.allSettled(WIDGETS.map(call));
    try {
      await required;
      return 'hiển thị';
    } catch (err) {
      if (err.name === 'AbortError') return 'bỏ qua'; // người dùng đã rời trang
      page.abort();
      return 'màn hình lỗi';
    } finally {
      await widgets;
    }
  };
  const outcome = load();
  await waitFor(() => s.received === LIMIT, `server nhận ${LIMIT} request đầu`);
  page.abort(); // cleanup của effect khi rời trang
  const result = await outcome;
  s.release();
  console.log(`[rời trang khi /me đang chạy] catch trả về: ${result}`);
  check(result === 'bỏ qua', `rời trang thì catch phải bỏ qua AbortError, không hiện màn hình lỗi; thấy ${result}`);
  s.stop();
}

// ---------- 8. Timeout tạo ở đâu: trong hàm truyền cho limit hay lúc xếp hàng ----------
// Giới hạn 1, 6 request, mỗi request 100 ms, timeout 350 ms. Request thứ 4, 5, 6 phải xếp hàng 300, 400, 500 ms
// nên xong sớm nhất ở mốc 400, 500, 600 ms, đều quá 350 ms.
{
  const s = await startServer('delay');
  const T = 350;
  const list = Array.from({ length: 6 }, (_, i) => `/api/${i}`);
  const run = async (inside) => {
    const limit = createLimiter(1);
    const results = await Promise.allSettled(
      list.map((p) => {
        if (inside) return limit(() => getJSON(s.port, p, AbortSignal.timeout(T)));
        const sig = AbortSignal.timeout(T); // tạo lúc xếp hàng: đồng hồ chạy cả khi còn trong hàng đợi
        return limit(() => getJSON(s.port, p, sig));
      }),
    );
    return results.map((r) => (r.status === 'fulfilled' ? 'ok' : r.reason.name));
  };
  const outside = await run(false);
  const inside = await run(true);
  console.log(`[timeout tạo lúc xếp hàng] ${JSON.stringify(outside)}`);
  console.log(`[timeout tạo trong hàm của limit] ${JSON.stringify(inside)}`);
  check(outside[0] === 'ok' && outside[1] === 'ok' && outside.slice(3).every((n) => n === 'TimeoutError'),
    `timeout tạo lúc xếp hàng: hai request đầu ok, ba request cuối phải TimeoutError oan, thấy ${JSON.stringify(outside)}`);
  check(inside.every((n) => n === 'ok'), `timeout tạo trong hàm của limit: cả 6 phải ok, thấy ${JSON.stringify(inside)}`);
  s.stop();
}

if (errors.length) {
  for (const e of errors) console.log(`✗ ${e}`);
  process.exit(1);
}
console.log(
  '✓ Repro js-09 đạt kỳ vọng: Promise.all reject sớm mà không hủy request nào; allSettled hiển thị được 19/20; ' +
    `giới hạn ${LIMIT} giữ backend ở tối đa ${LIMIT} request cùng lúc; hủy khi rời trang chặn được request còn trong hàng đợi; ` +
    'TimeoutError và AbortError phân biệt được; StrictMode cần controller mới mỗi lần chạy effect; ' +
    'API bắt buộc vào hàng đợi trước thì xong ngay đợt đầu; lỗi bắt buộc + page.abort() chặn khối phụ; rời trang thì catch bỏ qua AbortError; timeout phải tạo trong hàm của limit',
);
