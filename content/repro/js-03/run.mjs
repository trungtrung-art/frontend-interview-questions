// Repro js-03: xử lý hàng đợi nội bộ bằng process.nextTick làm đói I/O (health check không được trả lời).
// Một server HTTP thật trên 127.0.0.1 có route /health trả lời ngay. Trong cùng process, một hàng đợi
// N phần tử được xử lý theo từng cách "nhường lượt" khác nhau. Ngay trước khi bắt đầu hàng đợi, client
// gửi một request /health trên kết nối keep-alive đã mở sẵn. Repro ghi lại: lúc server xử lý /health thì
// hàng đợi đã xong bao nhiêu phần tử, và độ trễ event loop lớn nhất mà monitorEventLoopDelay đo được.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in "✗ ..." và thoát 1.
import http from 'node:http';
import net from 'node:net';
import fsp from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';

const N = 40_000; // số phần tử trong hàng đợi
const WORK = 2_000; // vòng lặp tính toán nhỏ cho mỗi phần tử
const BATCH = 200; // kích thước lô cho cách "setImmediate theo lô"

let sink = 0;
function processItem(i) {
  // Việc nhỏ, đồng bộ, giống xử lý một phần tử của hàng đợi.
  let x = i;
  for (let k = 0; k < WORK; k++) x = (x * 31 + k) % 1_000_003;
  sink ^= x;
}

// Các cách đi qua hàng đợi. Mỗi hàm nhận onDone và một biến đếm dùng chung.
const strategies = {
  'process.nextTick đệ quy': (state, onDone) => {
    const step = () => {
      if (state.processed >= N) return onDone();
      processItem(state.processed++);
      process.nextTick(step);
    };
    step();
  },
  'queueMicrotask đệ quy': (state, onDone) => {
    const step = () => {
      if (state.processed >= N) return onDone();
      processItem(state.processed++);
      queueMicrotask(step);
    };
    step();
  },
  'async/await mỗi phần tử': (state, onDone) => {
    (async () => {
      while (state.processed < N) {
        processItem(state.processed++);
        await null; // chỉ nhường cho microtask, không nhường cho I/O
      }
      onDone();
    })();
  },
  'await I/O thật mỗi phần tử': (state, onDone) => {
    (async () => {
      while (state.processed < N) {
        processItem(state.processed++);
        // Một I/O thật (stat file qua thread pool của libuv): Promise chỉ resolve khi callback I/O
        // chạy ở phase poll, nên mỗi phần tử event loop đều đi qua poll một lần.
        await fsp.stat(process.execPath);
      }
      onDone();
    })();
  },
  'setImmediate mỗi phần tử': (state, onDone) => {
    const step = () => {
      if (state.processed >= N) return onDone();
      processItem(state.processed++);
      setImmediate(step);
    };
    step();
  },
  'setImmediate theo lô': (state, onDone) => {
    const step = () => {
      const end = Math.min(state.processed + BATCH, N);
      const b0 = performance.now(); // đo thời gian một lô để chọn kích thước lô
      while (state.processed < end) processItem(state.processed++);
      state.batchMs.push(performance.now() - b0);
      if (state.processed >= N) return onDone();
      setImmediate(step);
    };
    step();
  },
};

const state = { processed: 0, processedAtHealth: null, batchMs: [] };

const server = http.createServer((req, res) => {
  if (state.processedAtHealth === null && req.headers['x-probe'] === '1') {
    state.processedAtHealth = state.processed;
  }
  res.writeHead(200, { 'content-type': 'text/plain', 'content-length': '2' });
  res.end('ok');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();

// Kết nối keep-alive mở sẵn, gửi request thô để biết chắc lúc nào byte được ghi.
const client = net.connect(port, '127.0.0.1');
await new Promise((r) => client.once('connect', r));
let pendingResponse = null;
let buf = '';
client.setEncoding('utf8');
client.on('data', (chunk) => {
  buf += chunk;
  if (buf.endsWith('ok') && pendingResponse) {
    buf = '';
    const r = pendingResponse;
    pendingResponse = null;
    r();
  }
});
const sendHealth = (probe) =>
  new Promise((resolve) => {
    pendingResponse = resolve;
    client.write(`GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\nx-probe: ${probe ? 1 : 0}\r\n\r\n`);
  });

await sendHealth(false); // khởi động: kết nối đã được server chấp nhận và trả lời

async function run(name, strategy) {
  state.processed = 0;
  state.processedAtHealth = null;
  state.batchMs = [];
  const h = monitorEventLoopDelay({ resolution: 10 });
  h.enable();
  // Để histogram lấy vài mẫu lúc nhàn rỗi trước khi chạy.
  await new Promise((r) => setTimeout(r, 50));

  const t0 = performance.now();
  let queueMs = null;
  let healthMs = null;
  // Gửi /health rồi bắt đầu hàng đợi ngay trong cùng một lượt đồng bộ: byte của request đã được ghi
  // xuống socket trước khi bất kỳ callback nào của hàng đợi được xếp lịch.
  const healthDone = sendHealth(true).then(() => {
    healthMs = performance.now() - t0;
  });
  const queueDone = new Promise((resolve) =>
    strategy(state, () => {
      queueMs = performance.now() - t0;
      resolve();
    }),
  );
  await Promise.all([queueDone, healthDone]);
  await new Promise((r) => setTimeout(r, 30)); // để timer của histogram lấy thêm mẫu
  h.disable();
  return {
    name,
    processedAtHealth: state.processedAtHealth,
    healthMs,
    queueMs,
    maxDelayMs: h.max / 1e6,
    p99DelayMs: h.percentile(99) / 1e6,
    batchMs: [...state.batchMs],
  };
}

const results = [];
for (const [name, strategy] of Object.entries(strategies)) {
  results.push(await run(name, strategy));
}
client.destroy();
server.close();

// Nhánh phụ 1: nối M bước bằng setTimeout(next, 0) so với setImmediate(next), không có việc gì khác,
// để đo mỗi bước phải chờ bao lâu chỉ vì cách nhường lượt.
const M = 200;
function chain(schedule) {
  return new Promise((resolve) => {
    let i = 0;
    const t0 = performance.now();
    const step = () => {
      if (++i >= M) return resolve((performance.now() - t0) / M);
      schedule(step);
    };
    schedule(step);
  });
}
const perStepTimeoutMs = await chain((f) => setTimeout(f, 0));
const perStepImmediateMs = await chain((f) => setImmediate(f));

// Nhánh phụ 2: nextTick đệ quy bên trong một worker. Worker xếp một I/O (stat file) rồi chạy hàng đợi;
// ghi lại callback I/O chạy khi hàng đợi đã xong bao nhiêu phần tử. Trong lúc đó luồng chính đo độ trễ
// event loop của chính nó.
const workerCode = `
  const { parentPort } = require('node:worker_threads');
  const fs = require('node:fs');
  const N = ${N}, WORK = ${WORK};
  let processed = 0, processedAtIo = null, sink = 0;
  function processItem(i) { let x = i; for (let k = 0; k < WORK; k++) x = (x * 31 + k) % 1000003; sink ^= x; }
  parentPort.once('message', () => {
    fs.stat(process.execPath, () => { processedAtIo = processed; report(); });
    const t0 = performance.now();
    let queueMs = null;
    const step = () => {
      if (processed >= N) { queueMs = performance.now() - t0; return report(); }
      processItem(processed++);
      process.nextTick(step);
    };
    function report() { if (processedAtIo !== null && queueMs !== null) parentPort.postMessage({ processedAtIo, queueMs }); }
    step();
  });
`;
const worker = new Worker(workerCode, { eval: true });
await new Promise((r) => worker.once('online', r));
const hMain = monitorEventLoopDelay({ resolution: 10 });
hMain.enable();
await new Promise((r) => setTimeout(r, 50));
const workerResult = await new Promise((resolve) => {
  worker.once('message', resolve);
  worker.postMessage('start');
});
await new Promise((r) => setTimeout(r, 30));
hMain.disable();
await worker.terminate();
const mainDelayDuringWorkerMs = hMain.max / 1e6;

const errors = [];
for (const r of results) {
  console.log(
    `[${r.name}] /health được xử lý khi hàng đợi đã xong ${r.processedAtHealth}/${N} phần tử; ` +
      `client nhận trả lời sau ${r.healthMs.toFixed(1)} ms; hàng đợi xong sau ${r.queueMs.toFixed(1)} ms; ` +
      `độ trễ event loop lớn nhất ${r.maxDelayMs.toFixed(1)} ms, p99 ${r.p99DelayMs.toFixed(1)} ms` +
      (r.batchMs.length
        ? `; một lô ${BATCH} phần tử chạy trung bình ${(r.batchMs.reduce((a, b) => a + b, 0) / r.batchMs.length).toFixed(2)} ms, lâu nhất ${Math.max(...r.batchMs).toFixed(2)} ms`
        : ''),
  );
}
console.log(
  `[setTimeout(next, 0) so với setImmediate(next)] nối ${M} bước không có việc gì: ` +
    `setTimeout trung bình ${perStepTimeoutMs.toFixed(2)} ms mỗi bước, setImmediate ${perStepImmediateMs.toFixed(4)} ms mỗi bước`,
);
console.log(
  `[process.nextTick đệ quy trong worker] callback I/O của worker chạy khi hàng đợi đã xong ${workerResult.processedAtIo}/${N} phần tử; ` +
    `hàng đợi trong worker xong sau ${workerResult.queueMs.toFixed(1)} ms; ` +
    `độ trễ event loop lớn nhất của luồng chính trong lúc đó ${mainDelayDuringWorkerMs.toFixed(1)} ms`,
);

if (!(perStepTimeoutMs >= 0.8)) {
  errors.push(`setTimeout(next, 0): kỳ vọng mỗi bước chờ cỡ ít nhất 1 ms, thực tế ${perStepTimeoutMs.toFixed(3)} ms`);
}
if (!(perStepImmediateMs * 5 < perStepTimeoutMs)) {
  errors.push(
    `kỳ vọng setImmediate nhanh hơn setTimeout(next, 0) nhiều lần mỗi bước (${perStepImmediateMs.toFixed(4)} ms so với ${perStepTimeoutMs.toFixed(3)} ms)`,
  );
}
if (workerResult.processedAtIo !== N) {
  errors.push(`worker: kỳ vọng callback I/O chỉ chạy sau khi xong cả ${N} phần tử, thực tế ${workerResult.processedAtIo}`);
}
if (!(mainDelayDuringWorkerMs < workerResult.queueMs * 0.5)) {
  errors.push(
    `worker: kỳ vọng luồng chính không bị giữ (độ trễ lớn nhất ${mainDelayDuringWorkerMs.toFixed(1)} ms < nửa thời gian hàng đợi trong worker ${workerResult.queueMs.toFixed(1)} ms)`,
  );
}

const byName = Object.fromEntries(results.map((r) => [r.name, r]));
for (const name of ['process.nextTick đệ quy', 'queueMicrotask đệ quy', 'async/await mỗi phần tử']) {
  const r = byName[name];
  if (r.processedAtHealth !== N) {
    errors.push(`${name}: kỳ vọng /health chỉ được xử lý sau khi xong cả ${N} phần tử, thực tế ${r.processedAtHealth}`);
  }
  if (r.maxDelayMs < r.queueMs * 0.5) {
    errors.push(
      `${name}: kỳ vọng độ trễ event loop lớn nhất (${r.maxDelayMs.toFixed(1)} ms) >= nửa thời gian hàng đợi (${r.queueMs.toFixed(1)} ms)`,
    );
  }
}
for (const name of ['setImmediate mỗi phần tử', 'setImmediate theo lô', 'await I/O thật mỗi phần tử']) {
  const r = byName[name];
  if (!(r.processedAtHealth < N / 2)) {
    errors.push(`${name}: kỳ vọng /health được xử lý khi hàng đợi chưa xong một nửa, thực tế ${r.processedAtHealth}/${N}`);
  }
  if (!(r.maxDelayMs < r.queueMs * 0.5)) {
    errors.push(
      `${name}: kỳ vọng độ trễ event loop lớn nhất (${r.maxDelayMs.toFixed(1)} ms) < nửa thời gian hàng đợi (${r.queueMs.toFixed(1)} ms)`,
    );
  }
}
const nt = byName['process.nextTick đệ quy'];
if (nt.queueMs < 100) {
  errors.push(`hàng đợi nextTick chạy quá nhanh (${nt.queueMs.toFixed(1)} ms) để đo có ý nghĩa; tăng N hoặc WORK`);
}

if (errors.length) {
  for (const e of errors) console.log(`✗ ${e}`);
  process.exit(1);
}
console.log(
  '✓ Repro js-03 đạt kỳ vọng: nextTick, queueMicrotask và await giá trị sẵn có đều chặn /health tới khi hết hàng đợi; setImmediate và await I/O thật thì không; setTimeout(next, 0) chậm hơn setImmediate mỗi bước; nextTick đệ quy trong worker chỉ làm đói I/O của worker',
);
