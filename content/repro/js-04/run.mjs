// Repro js-04: một regex kiểm tra input và một lần JSON.parse lớn chặn event loop của server Node.
// Phần 1: regex có lượng từ lồng nhau, thời gian chạy tăng theo hàm mũ khi input KHÔNG khớp.
//         Bản viết lại không lồng lượng từ cho cùng kết quả trên các ca thử và chạy tuyến tính.
// Phần 2: server HTTP thật trên 127.0.0.1, chạy trong một thread riêng (có event loop riêng) để
//         client đo được từ bên ngoài. Request "độc" chạy regex trên event loop của server làm
//         request /health gửi ngay sau đó phải chờ; monitorEventLoopDelay của server ghi được độ trễ.
//         Chạy cùng regex trong worker_threads có hạn giờ + terminate() thì /health vẫn nhanh.
// Phần 3: JSON.parse một chuỗi JSON khoảng 18 MB cũng chặn event loop trong suốt thời gian parse.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát mã 0, sai thì in "✗ …" và thoát mã 1.
// Mọi ngưỡng đều là tỉ lệ có biên rộng, không phụ thuộc tốc độ máy.
import http from 'node:http';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { monitorEventLoopDelay } from 'node:perf_hooks';

// "Tên hiển thị: các từ chữ-số, cách nhau tối đa một dấu cách". Lượng từ lồng nhau: (…+…)*
const VULNERABLE = /^([a-zA-Z0-9]+\s?)*$/;
// Cùng ý nhưng không lồng lượng từ: mỗi nhóm sau bắt buộc bắt đầu bằng một khoảng trắng.
const SAFE = /^(?:[a-zA-Z0-9]+(?:\s[a-zA-Z0-9]+)*\s?)?$/;

const evil = (n) => 'a'.repeat(n) + '!'; // gần khớp, hỏng ở ký tự cuối
const EVIL_N = 27; // trên máy viết repro: khoảng 0,7 s cho một lần test()
const WORKER_TIMEOUT_MS = 100;

const time = (fn) => {
  const t = performance.now();
  fn();
  return performance.now() - t;
};
// Lấy trung vị 3 lần đo để bớt nhiễu
const median3 = (fn) => [time(fn), time(fn), time(fn)].sort((a, b) => a - b)[1];

if (!isMainThread && workerData?.role === 'server') {
  // ---------- Server: chạy trong thread riêng, có event loop riêng ----------
  const h = monitorEventLoopDelay({ resolution: 10 });
  // Làm nóng regex trong thread này để thời gian chặn tương đương lần đo ở main thread
  // (lần chạy đầu của một regex trong thread mới chậm hơn nhiều trên máy viết repro).
  for (let i = 0; i < 3; i++) VULNERABLE.test(evil(16));

  const validateInWorker = (input) => {
    // Mỗi lần một worker mới cho gọn repro. Production thì dùng pool (xem README).
    const worker = new Worker(
      `const { parentPort, workerData } = require('node:worker_threads');
       parentPort.postMessage(new RegExp(workerData.src).test(workerData.input));`,
      { eval: true, workerData: { src: VULNERABLE.source, input } },
    );
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        worker.terminate(); // dừng mọi JavaScript trong worker, kể cả regex đang chạy
        resolve('timeout');
      }, WORKER_TIMEOUT_MS);
      worker.once('message', (ok) => {
        clearTimeout(timer);
        worker.terminate();
        resolve(ok ? 'valid' : 'invalid');
      });
    });
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/health') return res.end('ok');
    if (url.pathname === '/stats/start') {
      h.reset();
      h.enable();
      return res.end('ok');
    }
    if (url.pathname === '/stats') {
      h.disable();
      return res.end(String(h.max / 1e6));
    }
    const name = url.searchParams.get('name') ?? '';
    if (url.searchParams.get('mode') === 'worker') {
      const r = await validateInWorker(name);
      res.statusCode = r === 'valid' ? 200 : 422;
      res.end(r);
    } else {
      const ok = VULNERABLE.test(name); // chạy ngay trên event loop của server
      res.statusCode = ok ? 200 : 422;
      res.end(ok ? 'valid' : 'invalid');
    }
  });
  server.listen(0, '127.0.0.1', () => parentPort.postMessage(server.address().port));
  parentPort.on('message', (m) => {
    if (m === 'close') server.close(() => process.exit(0));
  });
} else {
  const failures = [];
  const check = (ok, msg) => {
    if (!ok) failures.push(msg);
  };

  // ---------- Phần 1: tăng theo hàm mũ ----------
  const cases = ['alice', 'alice bob', 'alice bob ', 'a  b', ' a', 'a!', 'Nguyen Van A', ''];
  for (const c of cases) {
    check(
      VULNERABLE.test(c) === SAFE.test(c),
      `Hai regex cho kết quả khác nhau với ${JSON.stringify(c)}: ${VULNERABLE.test(c)} vs ${SAFE.test(c)}`,
    );
  }
  VULNERABLE.test(evil(16)); // làm nóng
  const t20 = median3(() => VULNERABLE.test(evil(20)));
  const t24 = median3(() => VULNERABLE.test(evil(24)));
  const tSafeEvil = median3(() => SAFE.test(evil(EVIL_N)));
  const tSafeLong = median3(() => SAFE.test(evil(200_000)));
  console.log(
    `[regex] lồng lượng từ: n=20 mất ${t20.toFixed(1)} ms, n=24 mất ${t24.toFixed(1)} ms (x${(t24 / t20).toFixed(1)} khi thêm 4 ký tự)`,
  );
  console.log(
    `[regex] bản viết lại: n=${EVIL_N} mất ${tSafeEvil.toFixed(2)} ms, n=200000 mất ${tSafeLong.toFixed(2)} ms`,
  );
  // Mỗi ký tự thêm vào nhân đôi số cách chia chuỗi, +4 ký tự ~ x16. Ngưỡng để x4 cho biên rộng.
  check(t24 >= 4 * t20, `Regex lồng lượng từ không tăng theo hàm mũ: n=24 chỉ gấp ${(t24 / t20).toFixed(1)} lần n=20`);
  check(
    tSafeLong < t24,
    `Bản viết lại với input 200000 ký tự (${tSafeLong.toFixed(1)} ms) không nhanh hơn bản lồng với 25 ký tự`,
  );

  const blockMs = median3(() => VULNERABLE.test(evil(EVIL_N)));
  console.log(`[regex] một lần test() với n=${EVIL_N} trên main thread: ${blockMs.toFixed(0)} ms`);
  check(blockMs >= 50, `Regex với n=${EVIL_N} chỉ mất ${blockMs.toFixed(0)} ms, không đủ để thấy event loop bị chặn`);

  // ---------- Phần 2: server HTTP trong thread riêng ----------
  const serverThread = new Worker(new URL(import.meta.url), { workerData: { role: 'server' } });
  const port = await new Promise((r) => serverThread.once('message', r));
  // Mỗi request một kết nối mới (agent: false), không dùng lại socket keep-alive.
  const get = (path) =>
    new Promise((resolve, reject) => {
      http
        .get({ host: '127.0.0.1', port, path, agent: false }, (res) => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (c) => (body += c));
          res.on('end', () => resolve({ status: res.statusCode, body }));
        })
        .on('error', reject);
    });

  const scenario = async (mode) => {
    await get('/stats/start');
    // Chờ vài nhịp lấy mẫu để histogram có mốc ban đầu trước khi server bị chặn
    await new Promise((r) => setTimeout(r, 50));
    const tStart = performance.now();
    const slow = get(`/validate?mode=${mode}&name=${evil(EVIL_N)}`).then((r) => ({
      ...r,
      ms: performance.now() - tStart,
    }));
    await new Promise((r) => setTimeout(r, 30)); // để request độc tới server trước
    const t0 = performance.now();
    await get('/health');
    const healthMs = performance.now() - t0;
    const s = await slow;
    const maxDelayMs = Number((await get('/stats')).body);
    console.log(
      `[server, regex trên ${mode === 'worker' ? 'worker' : 'event loop'}] /validate trả ${s.status} ${s.body} sau ${s.ms.toFixed(0)} ms; /health chờ ${healthMs.toFixed(0)} ms; event loop delay max của server ${maxDelayMs.toFixed(0)} ms`,
    );
    return { ...s, healthMs, maxDelayMs };
  };

  const main = await scenario('main');
  const off = await scenario('worker');
  serverThread.postMessage('close');
  await new Promise((r) => serverThread.once('exit', r));

  check(main.status === 422, `Chế độ event loop phải trả 422, nhận ${main.status}`);
  check(main.healthMs >= 0.5 * blockMs, `/health không bị chặn khi regex chạy trên event loop (${main.healthMs.toFixed(0)} ms)`);
  check(main.maxDelayMs >= 0.5 * blockMs, `monitorEventLoopDelay không thấy độ trễ lớn (${main.maxDelayMs.toFixed(0)} ms)`);
  check(
    off.body === 'timeout' && off.status === 422,
    `Chế độ worker phải hết giờ và trả 422 timeout, nhận ${off.status} ${off.body}`,
  );
  check(
    off.healthMs < 0.25 * main.healthMs,
    `/health ở chế độ worker (${off.healthMs.toFixed(0)} ms) không nhanh hơn rõ rệt so với chế độ event loop (${main.healthMs.toFixed(0)} ms)`,
  );
  check(
    off.maxDelayMs < 0.25 * main.maxDelayMs,
    `Event loop delay ở chế độ worker (${off.maxDelayMs.toFixed(0)} ms) không thấp hơn rõ rệt`,
  );
  check(off.ms < 0.5 * blockMs + 200, `Chế độ worker không trả lời sớm nhờ hạn giờ (${off.ms.toFixed(0)} ms)`);

  // ---------- Phần 3: JSON.parse lớn ----------
  const big = JSON.stringify(
    Array.from({ length: 300_000 }, (_, i) => ({ id: i, name: `item${i}`, tags: ['a', 'b'], v: i * 1.5 })),
  );
  const h = monitorEventLoopDelay({ resolution: 10 });
  h.enable();
  await new Promise((r) => setTimeout(r, 30));
  let parseMs = 0;
  await new Promise((r) =>
    setTimeout(() => {
      parseMs = time(() => JSON.parse(big));
      r();
    }, 0),
  );
  await new Promise((r) => setTimeout(r, 30));
  h.disable();
  const jsonDelay = h.max / 1e6;
  console.log(
    `[json] JSON.parse ${(big.length / 1e6).toFixed(1)} MB mất ${parseMs.toFixed(0)} ms; event loop delay max ${jsonDelay.toFixed(0)} ms`,
  );
  check(parseMs >= 20, `JSON.parse quá nhanh (${parseMs.toFixed(0)} ms) để thấy chặn`);
  check(jsonDelay >= 0.5 * parseMs, `monitorEventLoopDelay không ghi được lần chặn của JSON.parse (${jsonDelay.toFixed(0)} ms)`);

  // ---------- Phần 4: chi phí tạo lại worker ----------
  // Worker đã terminate thì không dùng lại được; pool phải tạo worker mới. Đo thời gian từ
  // new Worker() tới khi nhận message đầu tiên (worker sẵn sàng chạy việc), lấy trung vị 7 lần.
  const spawnOnce = () =>
    new Promise((resolve) => {
      const t = performance.now();
      const w = new Worker(`require('node:worker_threads').parentPort.postMessage('ready');`, { eval: true });
      w.once('message', () => {
        const ms = performance.now() - t;
        w.terminate().then(() => resolve(ms));
      });
    });
  const spawns = [];
  for (let i = 0; i < 7; i++) spawns.push(await spawnOnce());
  spawns.sort((a, b) => a - b);
  const spawnMs = spawns[3];
  const reuseMs = median3(() => SAFE.test('Nguyen Van A'));
  console.log(
    `[worker] tạo một worker mới tới khi nhận message đầu: trung vị ${spawnMs.toFixed(1)} ms (7 lần); một lần SAFE.test() trên tên thường: ${reuseMs.toFixed(3)} ms`,
  );
  check(spawnMs > 100 * reuseMs, `Tạo worker (${spawnMs.toFixed(1)} ms) không đắt hơn rõ rệt so với chạy regex đã sửa`);

  if (failures.length) {
    for (const f of failures) console.error(`✗ ${f}`);
    process.exit(1);
  }
  console.log(
    '✓ Repro js-04 đạt kỳ vọng: regex lồng lượng từ và JSON.parse lớn chặn event loop; đưa regex sang worker có hạn giờ thì /health không phải chờ',
  );
}
