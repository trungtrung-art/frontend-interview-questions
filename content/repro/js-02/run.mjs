// Repro js-02: vì sao parse CSV lớn trên main thread làm nút Hủy "chết",
// và các cách chia nhỏ / chuyển sang worker / hủy / truyền dữ liệu thực sự hoạt động thế nào.
// Tự kiểm tra: đúng kỳ vọng thì thoát 0, sai thì in "✗ …" và thoát 1.
import { Worker } from 'node:worker_threads';

const WORKER_URL = new URL('./worker.mjs', import.meta.url);
const TOTAL = 300_000; // số dòng CSV giả
const CHUNK = 5_000;   // số dòng mỗi lát

const loi = [];
function kiem(dieuKien, moTa) {
  if (!dieuKien) loi.push(moTa);
}

function parseRow(i) {
  const line = `${i},user${i},${i * 7 % 1000},note-${i % 97}`;
  const cols = line.split(',');
  return cols[0].length + cols[1].length + cols[2].length + cols[3].length;
}

// "Bấm Hủy" được mô phỏng bằng một task setTimeout(0) đăng ký TRƯỚC khi parse bắt đầu.
async function thiNghiemMainThread(ten, nhuong) {
  const state = { processed: 0, cancelled: false, cancelSeenAt: -1, progressCalls: 0 };
  setTimeout(() => {
    state.cancelled = true;
    state.cancelSeenAt = state.processed;
  }, 0);

  async function parseAll() {
    for (let i = 0; i < TOTAL; i++) {
      if (state.cancelled) return 'huy';
      parseRow(i);
      state.processed++;
      if (nhuong && state.processed % CHUNK === 0) {
        state.progressCalls++;
        await nhuong();
      }
    }
    return 'xong';
  }

  const ketQua = await parseAll();
  // chờ thêm một task để chắc timer "Hủy" đã chạy trong mọi trường hợp
  await new Promise((r) => setTimeout(r, 0));
  console.log(`[${ten}] kết quả=${ketQua}, đã xử lý ${state.processed}/${TOTAL} dòng, nút Hủy chạy khi đã xử lý ${state.cancelSeenAt} dòng`);
  return { ketQua, ...state };
}

function choMessage(worker, type) {
  return new Promise((resolve, reject) => {
    const onMsg = (m) => {
      if (m.type === type) {
        worker.off('message', onMsg);
        resolve(m);
      }
    };
    worker.on('message', onMsg);
    worker.once('error', reject);
  });
}

async function main() {
  // 1. Bọc trong async function: vẫn một task liền, Hủy chỉ chạy sau khi parse xong.
  const a = await thiNghiemMainThread('async, không nhường', null);
  kiem(a.ketQua === 'xong' && a.cancelSeenAt === TOTAL,
    `async function không nhường lượt: kỳ vọng Hủy chỉ chạy sau ${TOTAL} dòng, thấy ${a.cancelSeenAt}`);

  // 2. "Nhường" bằng await Promise.resolve(): chỉ là microtask, task Hủy vẫn phải chờ.
  const b = await thiNghiemMainThread('nhường bằng microtask', () => Promise.resolve());
  kiem(b.ketQua === 'xong' && b.cancelSeenAt === TOTAL,
    `nhường bằng microtask: kỳ vọng Hủy vẫn chỉ chạy sau ${TOTAL} dòng, thấy ${b.cancelSeenAt}`);

  // 3. Nhường bằng một task mới (setTimeout 0, vai trò như scheduler.yield() trong trình duyệt).
  const c = await thiNghiemMainThread('nhường bằng task mới', () => new Promise((r) => setTimeout(r, 0)));
  kiem(c.ketQua === 'huy' && c.cancelSeenAt === CHUNK && c.processed === CHUNK,
    `nhường bằng task: kỳ vọng Hủy chạy sau lát đầu (${CHUNK} dòng) và dừng ngay, thấy Hủy ở ${c.cancelSeenAt}, đã xử lý ${c.processed}`);

  // 4. Worker có vòng lặp đồng bộ: message 'cancel' cũng phải chờ vòng lặp xong.
  {
    const w = new Worker(WORKER_URL, { workerData: { mode: 'message-cancel', total: TOTAL } });
    await choMessage(w, 'started');
    const seen = choMessage(w, 'cancel-seen');
    w.postMessage({ type: 'go' });
    w.postMessage({ type: 'cancel' });
    const m = await seen;
    console.log(`[worker, hủy bằng message] worker đọc được 'cancel' khi đã xử lý ${m.cancelSeenAt}/${m.total} dòng`);
    kiem(m.cancelSeenAt === TOTAL,
      `worker hủy bằng message: kỳ vọng 'cancel' chỉ được đọc sau ${TOTAL} dòng, thấy ${m.cancelSeenAt}`);
    await w.terminate();
  }

  // 5. Worker kiểm cờ SharedArrayBuffer: main thread vẫn chạy timer trong lúc worker bận, và cờ dừng được vòng lặp.
  {
    const sab = new SharedArrayBuffer(4);
    const flag = new Int32Array(sab);
    const CAP = 2_000_000_000; // gần như vô hạn, chỉ cờ mới dừng sớm
    const w = new Worker(WORKER_URL, { workerData: { mode: 'shared-flag', sab, cap: CAP } });
    await choMessage(w, 'started');
    const stopped = choMessage(w, 'stopped');
    let mainTimerRan = false;
    setTimeout(() => {
      mainTimerRan = true;
      Atomics.store(flag, 0, 1);
    }, 20);
    const guard = setTimeout(() => {
      console.log('✗ worker không dừng sau 30 giây');
      process.exit(1);
    }, 30_000);
    const m = await stopped;
    clearTimeout(guard);
    console.log(`[worker, cờ SharedArrayBuffer] timer của main đã chạy: ${mainTimerRan}; worker dừng sau ${m.processed} dòng (trần ${m.cap})`);
    kiem(mainTimerRan && m.processed < m.cap,
      `worker + cờ chia sẻ: kỳ vọng main vẫn chạy timer và worker dừng trước trần, thấy timer=${mainTimerRan}, processed=${m.processed}`);
    await w.terminate();
  }

  // 6. terminate(): dừng được cả vòng lặp vô hạn không kiểm gì.
  {
    const w = new Worker(WORKER_URL, { workerData: { mode: 'infinite' } });
    await choMessage(w, 'started');
    const exited = new Promise((r) => w.once('exit', r));
    const guard = setTimeout(() => {
      console.log('✗ terminate() không dừng được worker sau 10 giây');
      process.exit(1);
    }, 10_000);
    await w.terminate();
    const code = await exited;
    clearTimeout(guard);
    console.log(`[worker, terminate()] worker vòng lặp vô hạn đã thoát, exit code ${code}`);
    kiem(typeof code === 'number', 'terminate(): kỳ vọng có sự kiện exit');
  }

  // 7. postMessage: sao chép (structured clone) và chuyển (transfer).
  {
    const SIZE = 8 * 1024 * 1024;
    const w = new Worker(WORKER_URL, { workerData: { mode: 'echo-size' } });
    await choMessage(w, 'started');

    const copyBuf = new ArrayBuffer(SIZE);
    let p = choMessage(w, 'size');
    w.postMessage(copyBuf);
    const copied = await p;

    const moveBuf = new ArrayBuffer(SIZE);
    p = choMessage(w, 'size');
    w.postMessage(moveBuf, [moveBuf]);
    const moved = await p;

    console.log(`[postMessage sao chép] worker nhận ${copied.byteLength} byte, bên gửi còn ${copyBuf.byteLength} byte`);
    console.log(`[postMessage transfer] worker nhận ${moved.byteLength} byte, bên gửi còn ${moveBuf.byteLength} byte`);
    kiem(copied.byteLength === SIZE && copyBuf.byteLength === SIZE,
      'sao chép: kỳ vọng hai bên đều có đủ buffer');
    kiem(moved.byteLength === SIZE && moveBuf.byteLength === 0,
      `transfer: kỳ vọng bên gửi còn 0 byte, thấy ${moveBuf.byteLength}`);
    await w.terminate();
  }

  // 8. Hàm không qua được structured clone.
  {
    let tenLoi = '';
    try {
      structuredClone({ onProgress: () => {} });
    } catch (e) {
      tenLoi = e.name;
    }
    console.log(`[structuredClone với hàm] lỗi: ${tenLoi}`);
    kiem(tenLoi === 'DataCloneError', `kỳ vọng DataCloneError, thấy "${tenLoi}"`);
  }

  // 9. Khối byte cắt ngang ký tự UTF-8 nhiều byte: giải mã từng khối riêng thì hỏng,
  //    TextDecoder với { stream: true } giữ byte dở sang khối sau.
  {
    const goc = 'Hà Nội,1\n';
    const bytes = new TextEncoder().encode(goc);
    const cat = 2; // 'H' là 1 byte, 'à' là 2 byte: cắt sau byte thứ 2 là cắt đôi 'à'
    const k1 = bytes.slice(0, cat);
    const k2 = bytes.slice(cat);
    const rieng = new TextDecoder().decode(k1) + new TextDecoder().decode(k2);
    const dec = new TextDecoder();
    const noi = dec.decode(k1, { stream: true }) + dec.decode(k2, { stream: true }) + dec.decode();
    const coKyTuThay = rieng.includes(String.fromCharCode(0xfffd));
    console.log(`[UTF-8 cắt giữa khối] giải mã riêng từng khối có U+FFFD: ${coKyTuThay}; stream: true khớp chuỗi gốc: ${noi === goc}`);
    kiem(coKyTuThay && rieng !== goc, 'giải mã riêng từng khối: kỳ vọng ra ký tự thay thế U+FFFD');
    kiem(noi === goc, 'TextDecoder stream: true: kỳ vọng khớp chuỗi gốc');
  }

  if (loi.length) {
    for (const l of loi) console.log(`✗ ${l}`);
    process.exit(1);
  }
  console.log('✓ Repro js-02 đạt kỳ vọng: chỉ nhường bằng task mới, hoặc chuyển sang worker kèm cờ chia sẻ hay terminate(), mới cho nút Hủy chạy giữa chừng; transfer làm bên gửi mất buffer');
}

main().catch((e) => {
  console.log(`✗ lỗi không mong đợi: ${e.stack || e}`);
  process.exit(1);
});
