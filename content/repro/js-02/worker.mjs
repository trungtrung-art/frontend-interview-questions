// Worker dùng chung cho các thí nghiệm của run.mjs. Chế độ chọn qua workerData.mode.
import { parentPort, workerData } from 'node:worker_threads';

// "Parse" một dòng CSV giả: tách cột và cộng độ dài. Đủ tốn CPU, không phụ thuộc thời gian.
function parseRow(i) {
  const line = `${i},user${i},${i * 7 % 1000},note-${i % 97}`;
  const cols = line.split(',');
  return cols[0].length + cols[1].length + cols[2].length + cols[3].length;
}

const { mode } = workerData;

if (mode === 'message-cancel') {
  // Vòng lặp đồng bộ trong worker: message 'cancel' chỉ được xử lý khi vòng lặp kết thúc.
  const total = workerData.total;
  let processed = 0;
  let cancelSeenAt = -1;
  parentPort.on('message', (msg) => {
    if (msg.type === 'cancel') {
      cancelSeenAt = processed;
      parentPort.postMessage({ type: 'cancel-seen', cancelSeenAt, total });
    }
  });
  parentPort.postMessage({ type: 'started' });
  // Đợi main gửi 'cancel' trước khi bắt đầu vòng lặp: nhận 'go' rồi mới chạy.
  parentPort.once('message', function onGo(msg) {
    if (msg.type !== 'go') return;
    let sum = 0;
    for (let i = 0; i < total; i++) {
      sum += parseRow(i);
      processed++;
    }
    parentPort.postMessage({ type: 'loop-done', processed, sum });
  });
}

if (mode === 'shared-flag') {
  // Vòng lặp đồng bộ, kiểm cờ trong SharedArrayBuffer mỗi 1000 dòng.
  const flag = new Int32Array(workerData.sab);
  const cap = workerData.cap;
  let processed = 0;
  let sum = 0;
  parentPort.postMessage({ type: 'started' });
  while (processed < cap) {
    sum += parseRow(processed);
    processed++;
    if (processed % 1000 === 0 && Atomics.load(flag, 0) === 1) break;
  }
  parentPort.postMessage({ type: 'stopped', processed, cap, sum });
}

if (mode === 'infinite') {
  // Không kiểm gì cả: chỉ terminate() mới dừng được.
  parentPort.postMessage({ type: 'started' });
  let sum = 0;
  for (let i = 0; ; i++) sum += parseRow(i % 1e6);
}

if (mode === 'echo-size') {
  parentPort.on('message', (buf) => {
    parentPort.postMessage({ type: 'size', byteLength: buf.byteLength });
  });
  parentPort.postMessage({ type: 'started' });
}
