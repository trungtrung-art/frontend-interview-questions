// Repro js-08: race condition ở ô gợi ý tìm kiếm.
// Một server HTTP thật trên 127.0.0.1 giữ response của từng từ khóa cho tới khi repro "thả" nó,
// nên repro tự quyết thứ tự response về (không phụ thuộc tốc độ máy).
// Kịch bản chung: gõ "a", server nhận request "a"; gõ thêm thành "ab", server nhận request "ab";
// response "ab" về trước, response "a" về sau (giống từ khóa ngắn khớp nhiều dòng nên chậm hơn).
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát mã 0, sai thì in lý do và thoát mã 1.
import http from 'node:http';

const DEBOUNCE_MS = 200; // khoảng chờ của debounce
const BURST_GAP_MS = 10; // gõ nhanh: các phím cách nhau 10 ms
const WAIT_LIMIT_MS = 3000; // chờ một sự kiện tối đa 3 giây rồi coi là lỗi

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function deferred() {
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
}

// Chờ tới khi điều kiện đúng, kiểm mỗi 5 ms.
async function waitFor(cond, what) {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > WAIT_LIMIT_MS) throw new Error(`hết giờ chờ: ${what}`);
    await sleep(5);
  }
}

// ---------- Server ----------
function startServer() {
  const s = {
    received: [], // các từ khóa server đã nhận, theo thứ tự
    gates: new Map(), // từ khóa -> deferred: repro resolve để "thả" response
    closedEarly: new Set(), // từ khóa mà kết nối bị cắt trước khi response xong
    workDone: [], // từ khóa mà handler đã chạy hết phần việc (truy vấn giả lập xong)
    handlerDone: new Map(), // từ khóa -> deferred, resolve khi handler kết thúc
  };
  const server = http.createServer(async (req, res) => {
    const q = new URL(req.url, 'http://x').searchParams.get('q');
    const gate = deferred();
    const done = deferred();
    s.gates.set(q, gate);
    s.handlerDone.set(q, done);
    s.received.push(q);
    res.on('close', () => {
      if (!res.writableEnded) s.closedEarly.add(q);
    });
    await gate.promise; // giả lập truy vấn chậm. Handler này KHÔNG nghe 'close' để dừng sớm.
    s.workDone.push(q);
    if (!res.destroyed) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ query: q, items: [`${q}-1`, `${q}-2`] }));
    }
    done.resolve();
  });
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve({ server, s, base: `http://127.0.0.1:${server.address().port}` })),
  );
}

// ---------- Client: các cách xử lý ô gợi ý ----------
// ui.inputValue: chữ trong ô. ui.shownQuery: danh sách đang hiển thị là kết quả của từ khóa nào.
function makeClient(base, strategy, hooks = {}) {
  const ui = { inputValue: '', shownQuery: null, errorsShown: [], abortErrors: 0, staleErrorsIgnored: 0 };
  const pending = [];
  let seq = 0;
  let controller = null;
  let timer = null;

  const show = (data) => {
    ui.shownQuery = data.query;
  };

  function search(q) {
    if (strategy === 'naive') {
      return fetch(`${base}/search?q=${q}`).then((r) => r.json()).then(show);
    }
    if (strategy === 'seq') {
      const id = ++seq;
      return fetch(`${base}/search?q=${q}`)
        .then((r) => r.json())
        .then(async (data) => {
          if (hooks.enrich) await hooks.enrich(q); // bước async phụ
          if (id !== seq) return; // không phải request mới nhất: bỏ kết quả
          show(data);
        })
        .catch((e) => {
          if (hooks.guardCatch && id !== seq) {
            ui.staleErrorsIgnored++;
            return; // lỗi thật nhưng của request đã bị thay thế
          }
          ui.errorsShown.push(e.name);
        });
    }
    if (strategy === 'abort' || strategy === 'abort-no-check') {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      return (async () => {
        try {
          const res = await fetch(`${base}/search?q=${q}`, { signal });
          const data = await res.json();
          if (hooks.enrich) await hooks.enrich(q); // bước async không nhận signal
          if (strategy === 'abort') signal.throwIfAborted(); // chốt chặn sau mọi await
          show(data);
        } catch (e) {
          if (e.name === 'AbortError') {
            ui.abortErrors++;
            return; // do chính mình hủy, không phải lỗi mạng
          }
          if (hooks.guardCatch && signal.aborted) {
            ui.staleErrorsIgnored++;
            return; // lỗi thật nhưng của request đã bị thay thế
          }
          ui.errorsShown.push(e.name);
        }
      })();
    }
    throw new Error(`strategy lạ: ${strategy}`);
  }

  function onInput(value) {
    ui.inputValue = value;
    if (strategy === 'debounce') {
      clearTimeout(timer);
      timer = setTimeout(() => {
        pending.push(fetch(`${base}/search?q=${value}`).then((r) => r.json()).then(show));
      }, DEBOUNCE_MS);
      return;
    }
    pending.push(search(value));
  }

  return { ui, onInput, settle: () => Promise.allSettled(pending) };
}

// Kịch bản chung: "a" rồi "ab", response "ab" về trước, "a" về sau.
async function raceScenario(strategy, hooks) {
  const { server, s, base } = await startServer();
  const client = makeClient(base, strategy, hooks);
  client.onInput('a');
  await waitFor(() => s.received.includes('a'), `server nhận "a" (${strategy})`);
  client.onInput('ab');
  await waitFor(() => s.received.includes('ab'), `server nhận "ab" (${strategy})`);
  if (strategy === 'abort') await waitFor(() => s.closedEarly.has('a'), `server thấy request "a" bị cắt (${strategy})`);
  s.gates.get('ab').resolve(); // response mới về trước
  await s.handlerDone.get('ab').promise;
  await sleep(30);
  s.gates.get('a').resolve(); // response cũ về sau
  await s.handlerDone.get('a').promise;
  await client.settle();
  await sleep(30);
  server.closeAllConnections();
  server.close();
  return { ui: client.ui, s };
}

// Kịch bản abort-no-check / abort: "a" về trước, đọc JSON xong, đang chờ một bước async không nhận signal
// thì người dùng gõ "ab". abort() lúc này không còn gì để reject.
// opts.failOld: bước phụ của "a" ném một lỗi thật (TypeError) khi được thả, sau khi "a" đã bị "ab" thay thế.
// opts.guardCatch: catch kiểm request đã bị thay thế (signal.aborted hoặc số thứ tự) trước khi hiện lỗi.
async function lateStepScenario(strategy, opts = {}) {
  const { server, s, base } = await startServer();
  const enrichGates = new Map();
  const enrichCalled = new Set();
  const hooks = {
    guardCatch: !!opts.guardCatch,
    enrich: (q) => {
      enrichCalled.add(q);
      let resolve;
      let reject;
      const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
      });
      enrichGates.set(q, { resolve, reject });
      return promise;
    },
  };
  const client = makeClient(base, strategy, hooks);
  client.onInput('a');
  await waitFor(() => s.received.includes('a'), 'server nhận "a"');
  s.gates.get('a').resolve();
  await waitFor(() => enrichCalled.has('a'), 'client tới bước enrich của "a"');
  client.onInput('ab');
  await waitFor(() => s.received.includes('ab'), 'server nhận "ab"');
  s.gates.get('ab').resolve();
  await waitFor(() => enrichCalled.has('ab'), 'client tới bước enrich của "ab"');
  enrichGates.get('ab').resolve(); // bước phụ của "ab" xong trước
  await sleep(30);
  if (opts.failOld) enrichGates.get('a').reject(new TypeError('formatResults hỏng dữ liệu')); // lỗi thật, về sau
  else enrichGates.get('a').resolve(); // bước phụ của "a" xong sau
  await client.settle();
  server.closeAllConnections();
  server.close();
  return { ui: client.ui };
}

// Debounce khi gõ nhanh: "a", "ab", "abc" cách nhau 10 ms, chỉ một request được gửi.
async function debounceBurst() {
  const { server, s, base } = await startServer();
  const client = makeClient(base, 'debounce');
  for (const v of ['a', 'ab', 'abc']) {
    client.onInput(v);
    await sleep(BURST_GAP_MS);
  }
  await waitFor(() => s.received.length >= 1, 'server nhận request sau debounce');
  await sleep(DEBOUNCE_MS * 2); // chờ thêm để chắc không có request nào nữa
  for (const g of s.gates.values()) g.resolve();
  await client.settle();
  server.closeAllConnections();
  server.close();
  return { received: [...s.received] };
}

const errors = [];
const check = (ok, msg) => {
  if (!ok) errors.push(msg);
};
const line = (name, ui, extra = '') =>
  console.log(`[${name}] ô nhập "${ui.inputValue}", danh sách hiển thị kết quả của "${ui.shownQuery}"${extra}`);

// 1. Không xử lý gì
const naive = await raceScenario('naive');
line('không xử lý', naive.ui);
check(naive.ui.shownQuery === 'a', `không xử lý: kỳ vọng hiển thị kết quả cũ "a", thấy "${naive.ui.shownQuery}"`);

// 2. Debounce
const burst = await debounceBurst();
console.log(`[debounce, gõ nhanh] gõ a, ab, abc cách nhau ${BURST_GAP_MS} ms: server nhận ${JSON.stringify(burst.received)}`);
check(
  burst.received.length === 1 && burst.received[0] === 'abc',
  `debounce gõ nhanh: kỳ vọng chỉ 1 request "abc", thấy ${JSON.stringify(burst.received)}`,
);
const deb = await raceScenario('debounce');
line('debounce, ngừng gõ lâu hơn khoảng chờ', deb.ui, `; server nhận ${JSON.stringify(deb.s.received)}`);
check(deb.s.received.length === 2, `debounce: kỳ vọng 2 request khi người dùng ngừng gõ giữa chừng, thấy ${deb.s.received.length}`);
check(deb.ui.shownQuery === 'a', `debounce: kỳ vọng vẫn hiển thị kết quả cũ "a", thấy "${deb.ui.shownQuery}"`);

// 3. Đánh số request
const seq = await raceScenario('seq');
line(
  'đánh số request',
  seq.ui,
  `; server chạy hết việc cho ${JSON.stringify(seq.s.workDone)}, kết nối bị cắt sớm: ${JSON.stringify([...seq.s.closedEarly])}`,
);
check(seq.ui.shownQuery === 'ab', `đánh số: kỳ vọng hiển thị "ab", thấy "${seq.ui.shownQuery}"`);
check(!seq.s.closedEarly.has('a'), 'đánh số: request "a" lẽ ra không bị hủy');
check(seq.s.workDone.includes('a'), 'đánh số: server lẽ ra vẫn chạy hết việc cho "a"');

// 4. AbortController
const ab = await raceScenario('abort');
line(
  'AbortController',
  ab.ui,
  `; AbortError đã nuốt: ${ab.ui.abortErrors}; lỗi hiện cho người dùng: ${ab.ui.errorsShown.length}; ` +
    `server thấy kết nối "a" bị cắt: ${ab.s.closedEarly.has('a')}; server vẫn chạy hết việc cho ${JSON.stringify(ab.s.workDone)}`,
);
check(ab.ui.shownQuery === 'ab', `abort: kỳ vọng hiển thị "ab", thấy "${ab.ui.shownQuery}"`);
check(ab.ui.abortErrors === 1, `abort: kỳ vọng đúng 1 AbortError (request "a"), thấy ${ab.ui.abortErrors}`);
check(ab.ui.errorsShown.length === 0, `abort: không lỗi nào được hiện, thấy ${JSON.stringify(ab.ui.errorsShown)}`);
check(ab.s.closedEarly.has('a'), 'abort: server lẽ ra thấy kết nối của "a" bị cắt (close khi writableEnded = false)');
check(ab.s.workDone.includes('a'), 'abort: handler không nghe close lẽ ra vẫn chạy hết việc cho "a"');

// 5. Abort nhưng có một bước await không nhận signal sau fetch
const noCheck = await lateStepScenario('abort-no-check');
line('abort, không kiểm signal sau bước await phụ', noCheck.ui, `; AbortError: ${noCheck.ui.abortErrors}`);
check(noCheck.ui.shownQuery === 'a', `abort-no-check: kỳ vọng hiển thị kết quả cũ "a", thấy "${noCheck.ui.shownQuery}"`);
check(noCheck.ui.abortErrors === 0, `abort-no-check: kỳ vọng không có AbortError nào, thấy ${noCheck.ui.abortErrors}`);
const withCheck = await lateStepScenario('abort');
line('abort, có signal.throwIfAborted() sau bước await phụ', withCheck.ui, `; AbortError: ${withCheck.ui.abortErrors}`);
check(withCheck.ui.shownQuery === 'ab', `abort + throwIfAborted: kỳ vọng hiển thị "ab", thấy "${withCheck.ui.shownQuery}"`);

// 6. Bước phụ của request đã bị thay thế ném lỗi thật (không phải AbortError)
for (const strategy of ['abort', 'seq']) {
  const label = strategy === 'abort' ? 'abort + throwIfAborted' : 'đánh số request';
  const guardName = strategy === 'abort' ? 'signal.aborted' : 'số thứ tự';
  const noGuard = await lateStepScenario(strategy, { failOld: true });
  line(
    `${label}, bước phụ của "a" ném TypeError sau khi bị thay thế, catch không kiểm ${guardName}`,
    noGuard.ui,
    `; lỗi hiện cho người dùng: ${JSON.stringify(noGuard.ui.errorsShown)}`,
  );
  check(noGuard.ui.shownQuery === 'ab', `${label} failOld: kỳ vọng hiển thị "ab", thấy "${noGuard.ui.shownQuery}"`);
  check(
    noGuard.ui.errorsShown.length === 1 && noGuard.ui.errorsShown[0] === 'TypeError',
    `${label} failOld không kiểm: kỳ vọng 1 lỗi TypeError lỗi thời hiện cho người dùng, thấy ${JSON.stringify(noGuard.ui.errorsShown)}`,
  );
  const guarded = await lateStepScenario(strategy, { failOld: true, guardCatch: true });
  line(
    `${label}, bước phụ của "a" ném TypeError sau khi bị thay thế, catch kiểm ${guardName} trước khi hiện lỗi`,
    guarded.ui,
    `; lỗi hiện cho người dùng: ${JSON.stringify(guarded.ui.errorsShown)}; lỗi lỗi thời đã bỏ qua: ${guarded.ui.staleErrorsIgnored}`,
  );
  check(guarded.ui.shownQuery === 'ab', `${label} guard: kỳ vọng hiển thị "ab", thấy "${guarded.ui.shownQuery}"`);
  check(guarded.ui.errorsShown.length === 0, `${label} guard: kỳ vọng 0 lỗi hiện, thấy ${JSON.stringify(guarded.ui.errorsShown)}`);
  check(guarded.ui.staleErrorsIgnored === 1, `${label} guard: kỳ vọng bỏ qua đúng 1 lỗi lỗi thời, thấy ${guarded.ui.staleErrorsIgnored}`);
}

if (errors.length) {
  console.error(`✗ Repro js-08 KHÔNG đạt kỳ vọng:\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
console.log(
  '✓ Repro js-08 đạt kỳ vọng: không xử lý và debounce đều hiện kết quả cũ; đánh số và AbortController hiện đúng; ' +
    'server vẫn chạy hết việc của request đã bị hủy; lỗi thật của request đã bị thay thế chỉ bị chặn khi catch kiểm lại',
);
process.exit(0);
