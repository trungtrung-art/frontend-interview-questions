// Repro js-13: widget tạo lại mỗi lần đổi route mà dọn dẹp không đủ.
// Chạy: node run.mjs (thư mục hiện tại là content/repro/js-13). Tự kiểm tra, sai thì in ✗ và thoát 1.
import { getEventListeners } from 'node:events';
import http from 'node:http';
import v8 from 'node:v8';
import vm from 'node:vm';

// Bộ đếm interval chạy được cả trên trình duyệt: bọc setInterval/clearInterval trước khi tạo widget.
// Repro đối chiếu nó với process.getActiveResourcesInfo() (chỉ có trên Node) ở mọi kịch bản.
const activeIntervals = new Set();
const realSetInterval = globalThis.setInterval;
const realClearInterval = globalThis.clearInterval;
globalThis.setInterval = (...args) => {
  const id = realSetInterval(...args);
  activeIntervals.add(id);
  return id;
};
globalThis.clearInterval = (id) => {
  activeIntervals.delete(id);
  realClearInterval(id);
};

v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc');

const ROUTES = 20; // số lần đổi route, mỗi lần tạo một widget mới
const PAYLOAD = 1024 * 1024; // mỗi "phần tử DOM" giữ 1 MiB để mô phỏng một cây DOM lớn

// "window" giả: EventTarget thật của Node, có addEventListener với tùy chọn signal.
let win;
// Socket giả. Tập `open` đóng vai trình duyệt: WebSocket đang mở và có listener "message"
// thì không bị GC (WebSockets Standard, mục Garbage collection), nên socket giữ được closure.
class FakeSocket extends EventTarget {
  static open = new Set();
  constructor() {
    super();
    this.readyState = 1;
    FakeSocket.open.add(this);
  }
  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    FakeSocket.open.delete(this);
    // Như trình duyệt, sự kiện close đến sau, không bắn ngay trong lời gọi close().
    setImmediate(() => this.dispatchEvent(new Event('close')));
  }
}

function makeElement(i) {
  return { id: `widget-${i}`, payload: new ArrayBuffer(PAYLOAD), scrollY: 0, width: 0, last: null };
}

// 1. Không có hàm hủy: chỉ bỏ tham chiếu tới widget khi đổi route.
function createLeaky(i) {
  const el = makeElement(i);
  win.addEventListener('scroll', () => { el.scrollY += 1; });
  win.addEventListener('resize', () => { el.width += 1; });
  const timer = setInterval(() => { el.last = Date.now(); }, 3_600_000);
  const socket = new FakeSocket();
  socket.addEventListener('message', (e) => { el.last = e.data; });
  return { el, timer, socket, destroy() {} };
}

// 2. Bẫy: có destroy(), nhưng gỡ listener bằng một hàm bind() mới nên không khớp listener đã đăng ký.
class TrapWidget {
  constructor(i) {
    this.el = makeElement(i);
    win.addEventListener('scroll', this.onScroll.bind(this));
    win.addEventListener('resize', this.onResize.bind(this));
    this.timer = setInterval(() => { this.el.last = Date.now(); }, 3_600_000);
    this.socket = new FakeSocket();
    this.socket.addEventListener('message', (e) => { this.el.last = e.data; });
  }
  onScroll() { this.el.scrollY += 1; }
  onResize() { this.el.width += 1; }
  destroy() {
    win.removeEventListener('scroll', this.onScroll.bind(this)); // hàm mới, không gỡ được gì
    win.removeEventListener('resize', this.onResize.bind(this));
    clearInterval(this.timer);
    this.socket.close();
  }
}
const createTrap = (i) => new TrapWidget(i);

// 3. Sửa: một AbortController cho mỗi instance, mọi tài nguyên gắn vào signal của nó.
// hookTimer = false: quên nối clearInterval vào sự kiện abort (kịch bản 3b).
function createFixed(i, controller = new AbortController(), hookTimer = true) {
  const { signal } = controller;
  const el = makeElement(i);
  win.addEventListener('scroll', () => { el.scrollY += 1; }, { signal });
  win.addEventListener('resize', () => { el.width += 1; }, { signal });
  const timer = setInterval(() => { el.last = Date.now(); }, 3_600_000);
  const socket = new FakeSocket();
  socket.addEventListener('message', (e) => { el.last = e.data; }, { signal });
  // abort() chỉ tự gỡ listener; timer và socket phải được nối vào sự kiện abort.
  signal.addEventListener('abort', () => {
    if (hookTimer) clearInterval(timer);
    socket.close();
  }, { once: true });
  return { el, timer, socket, destroy: () => controller.abort() };
}

const countTimers = () => process.getActiveResourcesInfo().filter((r) => r === 'Timeout').length;
const tick = () => new Promise((r) => setImmediate(r));

async function scenario(name, create) {
  win = new EventTarget();
  FakeSocket.open.clear();
  const timersBefore = countTimers();
  const wrappedBefore = activeIntervals.size;
  const refs = [];
  let current = null;
  for (let i = 0; i < ROUTES; i++) {
    current?.destroy(); // router gọi hủy widget cũ (nếu có hàm hủy) trước khi tạo widget mới
    current = create(i);
    refs.push(new WeakRef(current.el));
  }
  const live = current;
  current = null;
  // WeakRef giữ đích tới hết job hiện tại, nên nhường vòng lặp rồi mới GC.
  for (let k = 0; k < 3; k++) { await tick(); gc(); }
  const old = refs.slice(0, -1);
  const result = {
    name,
    scroll: getEventListeners(win, 'scroll').length,
    resize: getEventListeners(win, 'resize').length,
    timers: countTimers() - timersBefore,
    wrappedTimers: activeIntervals.size - wrappedBefore,
    sockets: FakeSocket.open.size,
    collected: old.filter((r) => r.deref() === undefined).length,
    oldTotal: old.length,
  };
  // Dọn hết để process thoát được, rồi trả kết quả.
  live.destroy();
  return { result };
}

const failures = [];
const expect = (cond, msg) => { if (!cond) failures.push(msg); };
const wrapperMismatch = [];
const checkWrapper = (r) => { if (r.wrappedTimers !== r.timers) wrapperMismatch.push(`${r.name}: bọc=${r.wrappedTimers}, Node=${r.timers}`); };
const fmt = (r) =>
  `[${r.name}] listener scroll=${r.scroll}, resize=${r.resize}; interval còn chạy=${r.timers}; socket còn mở=${r.sockets}; widget cũ được GC thu hồi ${r.collected}/${r.oldTotal}`;

// Kịch bản 1: không có hàm hủy.
const leakyTimers = [];
{
  const { result: r } = await scenario('không hủy', (i) => {
    const w = createLeaky(i);
    leakyTimers.push(w.timer);
    return w;
  });
  console.log(fmt(r));
  checkWrapper(r);
  expect(r.scroll === ROUTES && r.resize === ROUTES, `không hủy: kỳ vọng ${ROUTES} listener mỗi loại, thấy ${r.scroll}/${r.resize}`);
  expect(r.timers === ROUTES, `không hủy: kỳ vọng ${ROUTES} interval, thấy ${r.timers}`);
  expect(r.sockets === ROUTES, `không hủy: kỳ vọng ${ROUTES} socket mở, thấy ${r.sockets}`);
  expect(r.collected === 0, `không hủy: kỳ vọng 0 widget cũ được thu hồi, thấy ${r.collected}`);
  leakyTimers.forEach(clearInterval);
  FakeSocket.open.clear();
}

// Kịch bản 2: destroy() gỡ listener bằng bind() mới.
{
  const { result: r } = await scenario('destroy với bind()', createTrap);
  console.log(fmt(r));
  checkWrapper(r);
  expect(r.scroll === ROUTES && r.resize === ROUTES, `bind(): kỳ vọng listener vẫn còn ${ROUTES} mỗi loại, thấy ${r.scroll}/${r.resize}`);
  expect(r.timers === 1, `bind(): kỳ vọng chỉ 1 interval (của widget hiện tại), thấy ${r.timers}`);
  expect(r.sockets === 1, `bind(): kỳ vọng chỉ 1 socket mở, thấy ${r.sockets}`);
  expect(r.collected === 0, `bind(): kỳ vọng 0 widget cũ được thu hồi vì listener còn giữ closure, thấy ${r.collected}`);
}

// Kịch bản 3: một AbortController cho mỗi instance.
{
  const { result: r } = await scenario('AbortController mỗi instance', (i) => createFixed(i));
  console.log(fmt(r));
  checkWrapper(r);
  expect(r.scroll === 1 && r.resize === 1, `AbortController: kỳ vọng 1 listener mỗi loại, thấy ${r.scroll}/${r.resize}`);
  expect(r.timers === 1, `AbortController: kỳ vọng 1 interval, thấy ${r.timers}`);
  expect(r.sockets === 1, `AbortController: kỳ vọng 1 socket mở, thấy ${r.sockets}`);
  expect(r.collected === ROUTES - 1, `AbortController: kỳ vọng ${ROUTES - 1} widget cũ được thu hồi, thấy ${r.collected}`);
}

// Kịch bản 3b: có AbortController nhưng quên nối clearInterval vào sự kiện abort.
{
  const timers = [];
  const { result: r } = await scenario('AbortController, quên clearInterval', (i) => {
    const w = createFixed(i, new AbortController(), false);
    timers.push(w.timer);
    return w;
  });
  console.log(fmt(r));
  checkWrapper(r);
  expect(r.scroll === 1 && r.resize === 1, `quên clearInterval: listener vẫn phải gỡ hết còn 1 mỗi loại, thấy ${r.scroll}/${r.resize}`);
  expect(r.timers === ROUTES, `quên clearInterval: kỳ vọng ${ROUTES} interval còn chạy, thấy ${r.timers}`);
  expect(r.collected === 0, `quên clearInterval: kỳ vọng 0 widget cũ được thu hồi vì callback của interval giữ closure, thấy ${r.collected}`);
  timers.forEach(clearInterval);
}

// Kịch bản 4: dùng chung một controller cấp module cho mọi instance.
{
  win = new EventTarget();
  const shared = new AbortController();
  const w1 = createFixed(1, shared);
  const afterFirst = getEventListeners(win, 'scroll').length;
  w1.destroy(); // đổi route lần đầu: signal chung bị hủy vĩnh viễn
  const w2 = createFixed(2, shared);
  const afterSecond = getEventListeners(win, 'scroll').length;
  win.dispatchEvent(new Event('scroll'));
  console.log(`[controller dùng chung] widget 1: ${afterFirst} listener scroll; sau khi hủy và tạo widget 2: ${afterSecond} listener, widget 2 nhận ${w2.el.scrollY} sự kiện scroll; signal.aborted=${shared.signal.aborted}`);
  expect(afterFirst === 1, `controller chung: widget 1 phải có 1 listener, thấy ${afterFirst}`);
  expect(afterSecond === 0 && w2.el.scrollY === 0, `controller chung: kỳ vọng widget 2 không đăng ký được listener nào, thấy ${afterSecond} listener và ${w2.el.scrollY} sự kiện`);
  clearInterval(w2.timer); // signal đã hủy từ trước nên listener abort không bao giờ chạy
  w2.socket.close();
}

// Bộ đếm bọc setInterval/clearInterval phải khớp số đếm của Node ở cả 4 kịch bản trên.
console.log(`[bọc setInterval/clearInterval] khớp process.getActiveResourcesInfo ở ${4 - wrapperMismatch.length}/4 kịch bản`);
expect(wrapperMismatch.length === 0, `bộ đếm bọc lệch số đếm của Node: ${wrapperMismatch.join('; ')}`);

// Kịch bản 5: refresh() bất đồng bộ đang chờ fetch thì destroy() được gọi.
// Server HTTP cục bộ (127.0.0.1, không ra mạng) giữ response cho tới khi repro thả ra, nên thứ tự là tất định:
// request tới server, rồi destroy(), rồi response mới được gửi.
{
  let arrived = null;
  const pending = [];
  const server = http.createServer((req, res) => { pending.push(res); arrived?.(); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/price`;
  const release = () => { for (const res of pending.splice(0)) res.end('42'); };

  // mode: 'none' (fetch không signal), 'signal' (fetch có signal), 'check' (không signal nhưng kiểm signal.aborted sau await),
  // 'any' (signal gộp AbortSignal.any([route, widget]), route bị hủy).
  async function inFlight(mode) {
    const route = new AbortController();
    const controller = new AbortController();
    const signal = mode === 'any' ? AbortSignal.any([route.signal, controller.signal]) : controller.signal;
    const el = makeElement(0);
    let error = null;
    const got = new Promise((r) => { arrived = r; });
    const refresh = (async () => {
      try {
        const res = await fetch(url, mode === 'signal' || mode === 'any' ? { signal } : {});
        const text = await res.text();
        if (mode !== 'none' && signal.aborted) return;
        el.last = text;
      } catch (err) {
        error = err.name;
      }
    })();
    await got; // request đã tới server, response đang bị giữ
    if (mode === 'any') route.abort(); else controller.abort(); // destroy()
    release();
    await refresh;
    return { written: el.last, error };
  }

  const none = await inFlight('none');
  const withSignal = await inFlight('signal');
  const check = await inFlight('check');
  const any = await inFlight('any');
  server.closeAllConnections();
  server.close();
  const show = (r) => (r.written === null ? `không ghi${r.error ? ` (${r.error})` : ''}` : `ghi "${r.written}" vào widget cũ`);
  console.log(`[fetch đang chờ khi destroy()] không signal: ${show(none)}; fetch có signal: ${show(withSignal)}; kiểm signal.aborted sau await: ${show(check)}; AbortSignal.any khi route hủy: ${show(any)}`);
  expect(none.written === '42', `fetch không signal: kỳ vọng response vẫn ghi vào widget cũ, thấy ${none.written}`);
  expect(withSignal.written === null && withSignal.error === 'AbortError', `fetch có signal: kỳ vọng AbortError và không ghi, thấy ${withSignal.error}/${withSignal.written}`);
  expect(check.written === null && check.error === null, `kiểm signal.aborted: kỳ vọng không ghi và không lỗi, thấy ${check.error}/${check.written}`);
  expect(any.written === null && any.error === 'AbortError', `AbortSignal.any: kỳ vọng AbortError khi route hủy, thấy ${any.error}/${any.written}`);
}

// Kịch bản 6: socket có handler close tự kết nối lại. destroy() gọi socket.close() thì có mở lại socket mồ côi không?
// mode: 'none' (handler close không signal), 'signal' (handler close đăng ký với { signal }),
// 'check' (không signal nhưng handler kiểm signal.aborted).
{
  async function reconnecting(mode) {
    FakeSocket.open.clear();
    const controller = new AbortController();
    const { signal } = controller;
    let socket = null;
    let reconnects = 0;
    const connect = () => {
      socket = new FakeSocket();
      socket.addEventListener('close', () => {
        if (mode === 'check' && signal.aborted) return;
        reconnects += 1;
        connect();
      }, mode === 'signal' ? { signal } : {});
    };
    connect();
    signal.addEventListener('abort', () => socket.close(), { once: true });
    controller.abort(); // destroy()
    for (let k = 0; k < 3; k++) await tick();
    const result = { open: FakeSocket.open.size, reconnects };
    FakeSocket.open.clear(); // không gọi close() để socket mồ côi không tự kết nối lại tiếp
    return result;
  }
  const none = await reconnecting('none');
  const withSignal = await reconnecting('signal');
  const check = await reconnecting('check');
  const show = (r) => `${r.open} socket mở, ${r.reconnects} lần kết nối lại`;
  console.log(`[socket tự kết nối lại khi close] handler không signal: ${show(none)}; handler có signal: ${show(withSignal)}; handler kiểm signal.aborted: ${show(check)}`);
  expect(none.open === 1 && none.reconnects === 1, `handler không signal: kỳ vọng 1 socket mồ côi, thấy ${show(none)}`);
  expect(withSignal.open === 0 && withSignal.reconnects === 0, `handler có signal: kỳ vọng 0 socket mở, thấy ${show(withSignal)}`);
  expect(check.open === 0 && check.reconnects === 0, `handler kiểm signal.aborted: kỳ vọng 0 socket mở, thấy ${show(check)}`);
}

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log('✓ Repro js-13 đạt kỳ vọng: chỉ một AbortController riêng cho mỗi instance, nối thêm clearInterval và socket.close vào sự kiện abort, mới gỡ hết tài nguyên và để GC thu hồi widget cũ');
