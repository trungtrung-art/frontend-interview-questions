// Repro ai-01: hủy giữa chừng một luồng stream kiểu SSE.
// Chạy hai server giả lập "sinh token": một server nghe sự kiện 'close' của response và dừng,
// một server bỏ qua sự kiện đó. Client giống nhau: fetch + AbortController, hủy sau ABORT_AFTER chunk.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát mã 0, sai thì in lý do và thoát mã 1.
import http from 'node:http';

const CHUNK_MS = 20; // server sinh một chunk mỗi 20 ms
const MAX_CHUNKS = 200; // nếu không bị hủy, luồng dài 200 chunk (khoảng 4 giây)
const ABORT_AFTER = 5; // client hủy sau khi nhận 5 chunk
const STOP_BOUND_MS = 500; // server đúng phải thấy kết nối đóng trong vòng 500 ms sau khi hủy
const OBSERVE_MS = 400; // thời gian quan sát tiếp sau khi hủy

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer(listenForClose) {
  const state = { produced: 0, closedAt: null, timers: new Set() };
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
    const timer = setInterval(() => {
      if (state.produced >= MAX_CHUNKS) {
        clearInterval(timer);
        res.end();
        return;
      }
      state.produced++;
      res.write(`data: token-${state.produced}\n\n`);
    }, CHUNK_MS);
    state.timers.add(timer);
    if (listenForClose) {
      // 'close' của response: response đã xong HOẶC kết nối bị cắt sớm.
      // writableEnded = false nghĩa là server chưa gọi res.end(), tức client đã bỏ đi.
      res.on('close', () => {
        if (!res.writableEnded) {
          clearInterval(timer);
          state.closedAt = Date.now();
        }
      });
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, state, port: server.address().port }));
  });
}

async function streamThenAbort(port) {
  const controller = new AbortController();
  const res = await fetch(`http://127.0.0.1:${port}/chat`, { signal: controller.signal });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let abortedAt = null;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      received += (decoder.decode(value, { stream: true }).match(/^data: /gm) ?? []).length;
      if (received >= ABORT_AFTER && abortedAt === null) {
        abortedAt = Date.now();
        controller.abort();
      }
    }
  } catch (e) {
    if (e.name !== 'AbortError') throw e;
  }
  return { received, abortedAt };
}

async function scenario(listenForClose) {
  const { server, state, port } = await startServer(listenForClose);
  const { received, abortedAt } = await streamThenAbort(port);
  const producedAtAbort = state.produced;
  await sleep(OBSERVE_MS);
  const producedAfter = state.produced;
  for (const t of state.timers) clearInterval(t);
  server.closeAllConnections();
  server.close();
  return { received, abortedAt, producedAtAbort, producedAfter, closedAt: state.closedAt };
}

const errors = [];

const good = await scenario(true);
console.log(
  `[server nghe 'close'] client nhận ${good.received} chunk rồi hủy; server đã sinh ${good.producedAtAbort} chunk lúc hủy, ` +
    `${good.producedAfter} chunk sau ${OBSERVE_MS} ms; thấy kết nối đóng sau ` +
    `${good.closedAt === null ? 'không bao giờ' : `${good.closedAt - good.abortedAt} ms`}`,
);
if (good.closedAt === null) errors.push("server nghe 'close' nhưng không thấy kết nối đóng");
else if (good.closedAt - good.abortedAt > STOP_BOUND_MS)
  errors.push(`server thấy kết nối đóng quá muộn: ${good.closedAt - good.abortedAt} ms > ${STOP_BOUND_MS} ms`);
if (good.producedAfter - good.producedAtAbort > 2)
  errors.push(`server nghe 'close' vẫn sinh thêm ${good.producedAfter - good.producedAtAbort} chunk sau khi client hủy`);

const bad = await scenario(false);
console.log(
  `[server bỏ qua 'close'] client nhận ${bad.received} chunk rồi hủy; server đã sinh ${bad.producedAtAbort} chunk lúc hủy, ` +
    `${bad.producedAfter} chunk sau ${OBSERVE_MS} ms`,
);
if (bad.producedAfter - bad.producedAtAbort < 10)
  errors.push(`server bỏ qua 'close' lẽ ra phải tiếp tục sinh chunk, nhưng chỉ sinh thêm ${bad.producedAfter - bad.producedAtAbort}`);

if (errors.length) {
  console.error(`✗ Repro ai-01 KHÔNG đạt kỳ vọng:\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
console.log('✓ Repro ai-01 đạt kỳ vọng: chỉ server nghe sự kiện close mới ngừng sinh token sau khi client hủy');
process.exit(0);
