// Repro react-12: debounce hay useDeferredValue cho ô lọc một danh sách lớn?
// So hai cách trên React 19 + jsdom, chạy bằng Scheduler thật của React (không dùng act),
// vì act xả hết công việc một mạch nên không thấy được việc nhường luồng và bị ngắt.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
// Không cần mạng. Các ngưỡng thời gian để biên rộng (xem README).
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
// Không chạy trong act: để Scheduler của React tự chia việc như trong trình duyệt.
globalThis.IS_REACT_ACT_ENVIRONMENT = false;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { createElement: h, memo, useDeferredValue, useEffect, useLayoutEffect, useRef, useState } = React;

const now = () => performance.now();
const busy = (ms) => {
  const end = now() + ms;
  while (now() < end) {
    // giả lập một dòng render tốn CPU (máy chậm)
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond, label, timeoutMs = 15_000) {
  const start = now();
  while (!cond()) {
    if (now() - start > timeoutMs) throw new Error(`hết thời gian chờ: ${label}`);
    await sleep(2);
  }
}

const DEBOUNCE_MS = 300; // độ trễ cố định của debounce trong đề bài

// Mỗi cách viết: ô nhập luôn cập nhật ngay, danh sách nhận giá trị "chậm" (deferred hoặc debounced).
function makeHarness({ mode, rows, msPerRow, fetchOn }) {
  const log = {
    events: [], // dòng thời gian: { kind, text, t }
    rowRenders: {}, // text -> số lần render một dòng
    fetches: [], // các query đã gửi "request" (giả lập, không có mạng)
    probe: null, // độ trễ của một phím gõ chen vào giữa lúc danh sách đang render
  };
  const api = {};
  let injectAt = null; // { text, rowIndex, next }: khi render dòng rowIndex của text thì "gõ" thêm phím next

  const Row = ({ text, i }) => {
    log.rowRenders[text] = (log.rowRenders[text] ?? 0) + 1;
    if (injectAt && injectAt.text === text && i === injectAt.rowIndex) {
      const { next, via = 'event' } = injectAt;
      injectAt = null;
      const t0 = now();
      // Phím gõ tiếp theo đến trong lúc danh sách đang render: nó chỉ được xử lý khi luồng chính rảnh.
      // via 'event': gõ qua sự kiện DOM; via 'timer': setState gọi thẳng từ callback của timer (không có sự kiện).
      setTimeout(() => {
        log.probe = now() - t0;
        log.events.push({ kind: 'phim', text: next, t: now() });
        if (via === 'event') api.type(next);
        else api.setQuery(next);
      }, 0);
    }
    busy(msPerRow);
    return h('li', null, `${text}-${i}`);
  };

  const SlowList = memo(function SlowList({ text }) {
    log.events.push({ kind: 'list-bat-dau-render', text, t: now() });
    useLayoutEffect(() => {
      log.events.push({ kind: 'list-commit', text, t: now() });
    }, [text]);
    useEffect(() => {
      if (fetchOn === 'list' && text) log.fetches.push(text);
    }, [text]);
    const items = [];
    for (let i = 0; i < rows; i++) items.push(h(Row, { key: i, text, i }));
    return h('ul', null, items);
  });

  function Input({ value, onChange }) {
    useLayoutEffect(() => {
      log.events.push({ kind: 'input-commit', text: value, t: now() });
    }, [value]);
    return h('input', { value, onChange: (e) => onChange(e.target.value) });
  }

  function App() {
    const [query, setQuery] = useState('');
    const deferredQuery = useDeferredValue(query);
    const [debounced, setDebounced] = useState('');
    const timer = useRef(null);
    api.setQuery = (q) => {
      setQuery(q);
      if (mode === 'debounce' || mode === 'both') {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          log.events.push({ kind: 'debounce-ban', text: q, t: now() });
          setDebounced(q);
        }, DEBOUNCE_MS);
      }
    };
    useEffect(() => {
      if (fetchOn === 'debounced' && debounced) log.fetches.push(debounced);
    }, [debounced]);
    // mode 'none': danh sách render thẳng từ query (mốc so sánh, chưa tối ưu gì).
    const listText = mode === 'debounce' ? debounced : mode === 'none' ? query : deferredQuery;
    return h('div', null, h(Input, { value: query, onChange: api.setQuery }), h(SlowList, { text: listText }));
  }

  // Gõ phím thật qua DOM: đổi value rồi phát sự kiện 'input', để React xử lý như một sự kiện gõ phím
  // (sự kiện rời rạc, ưu tiên cao) chứ không phải setState gọi từ timer.
  api.type = (text) => {
    const el = document.querySelector('input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, text);
    el.dispatchEvent(new window.Event('input', { bubbles: true }));
  };

  return {
    App,
    log,
    api,
    inject: (v) => {
      injectAt = v;
    },
  };
}

async function mount(harness) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  root.render(h(harness.App));
  await waitFor(() => harness.log.events.some((e) => e.kind === 'list-commit'), 'mount');
  return () => {
    root.unmount();
    container.remove();
  };
}

const firstIndex = (log, kind, text) => log.events.findIndex((e) => e.kind === kind && e.text === text);
const firstT = (log, kind, text) => log.events.find((e) => e.kind === kind && e.text === text)?.t;
const commits = (log) => log.events.filter((e) => e.kind === 'list-commit').map((e) => e.text);

// ---------- Kịch bản 1: máy chậm, danh sách 300 dòng x 1 ms, một phím gõ chen vào giữa lúc danh sách đang render ----------
async function slowDevice(mode, via = 'event') {
  const H = makeHarness({ mode, rows: 300, msPerRow: 1, fetchOn: 'list' });
  const unmount = await mount(H);
  H.inject({ text: 'a', rowIndex: 50, next: 'ab', via });
  setTimeout(() => {
    H.log.events.push({ kind: 'phim', text: 'a', t: now() });
    H.api.type('a');
  }, 0);
  await waitFor(() => commits(H.log).includes('ab'), `${mode}: danh sách commit "ab"`);
  await sleep(20);
  unmount();
  return { log: H.log };
}

// ---------- Kịch bản 2: máy nhanh, danh sách rẻ, đo thời gian từ phím gõ tới lúc danh sách commit ----------
async function fastDevice(mode) {
  const H = makeHarness({ mode, rows: 50, msPerRow: 0, fetchOn: 'none' });
  const unmount = await mount(H);
  let tKey = 0;
  setTimeout(() => {
    tKey = now();
    H.api.type('x');
  }, 0);
  await waitFor(() => commits(H.log).includes('x'), `${mode}: danh sách commit "x"`);
  const lag = firstT(H.log, 'list-commit', 'x') - tKey;
  unmount();
  return lag;
}

// ---------- Kịch bản 3: gõ "react" mỗi phím cách nhau 150 ms, đếm request ----------
async function requests(mode, fetchOn) {
  const H = makeHarness({ mode, rows: 50, msPerRow: 0, fetchOn });
  // mode 'both': danh sách theo useDeferredValue, request theo giá trị đã debounce.
  const unmount = await mount(H);
  for (const q of ['r', 're', 'rea', 'reac', 'react']) {
    H.api.type(q);
    await sleep(150);
  }
  await sleep(DEBOUNCE_MS + 200);
  unmount();
  return H.log.fetches;
}

const fails = [];
const check = (cond, msg) => {
  if (!cond) fails.push(msg);
};

// Kịch bản 1
const slowNone = await slowDevice('none');
{
  const { log } = slowNone;
  const c = commits(log).slice(1);
  console.log(
    `[may-cham / không tối ưu] commit của danh sách: [${c.join(', ')}]; ` +
      `số dòng đã render cho "a": ${log.rowRenders.a ?? 0}/300; ` +
      `phím "ab" chờ luồng chính: ${log.probe.toFixed(1)} ms`,
  );
  check(log.rowRenders.a === 300, `none: render "a" phải chạy hết 300 dòng, thấy ${log.rowRenders.a}`);
  check(JSON.stringify(c) === JSON.stringify(['a', 'ab']), `none: danh sách phải commit [a, ab], thấy [${c}]`);
  check(log.probe > 150, `none: phím chen vào phải chờ trên 150 ms, thấy ${log.probe.toFixed(1)} ms`);
}
const slowDeferred = await slowDevice('deferred');
const slowDebounce = await slowDevice('debounce');
{
  const { log } = slowDeferred;
  const c = commits(log).slice(1); // bỏ commit lúc mount
  console.log(
    `[may-cham / useDeferredValue] commit của danh sách: [${c.join(', ')}]; ` +
      `số dòng đã render cho "a" rồi bỏ: ${log.rowRenders.a ?? 0}/300; ` +
      `phím "ab" chờ luồng chính: ${log.probe.toFixed(1)} ms; request: [${log.fetches.join(', ')}]`,
  );
  check(firstIndex(log, 'input-commit', 'a') !== -1, 'deferred: ô nhập phải commit "a"');
  check(
    firstIndex(log, 'input-commit', 'a') < firstIndex(log, 'list-bat-dau-render', 'a'),
    'deferred: ô nhập phải commit "a" trước khi danh sách bắt đầu render "a" (render nền)',
  );
  check((log.rowRenders.a ?? 0) > 0 && (log.rowRenders.a ?? 0) < 300, `deferred: render "a" phải bị bỏ giữa chừng, thấy ${log.rowRenders.a ?? 0}/300 dòng`);
  check(!c.includes('a'), `deferred: danh sách không được commit "a" (đã bị ngắt), thấy [${c}]`);
  check(c.length === 1 && c[0] === 'ab', `deferred: danh sách chỉ commit "ab", thấy [${c}]`);
  check(log.probe < 100, `deferred: phím chen vào phải được xử lý sau dưới 100 ms, thấy ${log.probe.toFixed(1)} ms`);
  check(
    JSON.stringify(log.fetches) === JSON.stringify(['ab']),
    `deferred: effect của lần render bị bỏ không được chạy, request phải là [ab], thấy [${log.fetches}]`,
  );
  check(
    firstIndex(log, 'input-commit', 'ab') < firstIndex(log, 'list-commit', 'ab'),
    'deferred: ô nhập phải commit "ab" trước danh sách',
  );
}
{
  const { log } = slowDebounce;
  const c = commits(log).slice(1);
  console.log(
    `[may-cham / debounce ${DEBOUNCE_MS} ms] commit của danh sách: [${c.join(', ')}]; ` +
      `số dòng đã render cho "a": ${log.rowRenders.a ?? 0}/300; ` +
      `phím "ab" chờ luồng chính: ${log.probe.toFixed(1)} ms; request: [${log.fetches.join(', ')}]`,
  );
  check(log.rowRenders.a === 300, `debounce: render "a" phải chạy hết 300 dòng, thấy ${log.rowRenders.a}`);
  check(JSON.stringify(c) === JSON.stringify(['a', 'ab']), `debounce: danh sách phải commit [a, ab], thấy [${c}]`);
  check(
    firstIndex(log, 'list-commit', 'a') < firstIndex(log, 'input-commit', 'ab'),
    'debounce: phím "ab" chỉ hiện trong ô nhập sau khi danh sách "a" commit xong (bị chặn)',
  );
  check(log.probe > 150, `debounce: phím chen vào phải chờ trên 150 ms (render còn ~250 dòng x 1 ms), thấy ${log.probe.toFixed(1)} ms`);
}

// Kịch bản 2
const lagDeferred = await fastDevice('deferred');
const lagDebounce = await fastDevice('debounce');
console.log(
  `[may-nhanh] từ phím gõ tới lúc danh sách commit: useDeferredValue ${lagDeferred.toFixed(1)} ms; debounce ${DEBOUNCE_MS} ms: ${lagDebounce.toFixed(1)} ms`,
);
check(lagDeferred < 150, `may-nhanh: useDeferredValue phải cập nhật danh sách dưới 150 ms, thấy ${lagDeferred.toFixed(1)} ms`);
check(lagDebounce >= DEBOUNCE_MS - 5, `may-nhanh: debounce phải chờ ít nhất ~${DEBOUNCE_MS} ms, thấy ${lagDebounce.toFixed(1)} ms`);

// Kịch bản 3
const reqDeferred = await requests('deferred', 'list');
const reqBoth = await requests('both', 'debounced');
console.log(
  `[request] gõ "react", mỗi phím cách 150 ms: chỉ useDeferredValue -> ${reqDeferred.length} request [${reqDeferred.join(', ')}]; ` +
    `useDeferredValue cho danh sách + debounce ${DEBOUNCE_MS} ms cho request -> ${reqBoth.length} request [${reqBoth.join(', ')}]`,
);
check(reqDeferred.length === 5, `request: chỉ useDeferredValue phải gửi 5 request, thấy ${reqDeferred.length}`);
check(JSON.stringify(reqBoth) === JSON.stringify(['react']), `request: thêm debounce phải chỉ gửi [react], thấy [${reqBoth}]`);

// Kịch bản 4: như kịch bản 1 (useDeferredValue, máy chậm) nhưng giá trị mới đến từ setState trong callback của timer,
// không qua sự kiện gõ phím (ví dụ giá trị đẩy về từ WebSocket hay một debounce đặt trước useDeferredValue).
const slowTimer = await slowDevice('deferred', 'timer');
{
  const { log } = slowTimer;
  const c = commits(log).slice(1);
  console.log(
    `[may-cham / useDeferredValue, giá trị mới từ timer] commit của danh sách: [${c.join(', ')}]; ` +
      `số dòng đã render cho "a": ${log.rowRenders.a ?? 0}/300`,
  );
  check(log.rowRenders.a === 300, `timer: render nền "a" phải chạy hết 300 dòng (không bị ngắt), thấy ${log.rowRenders.a}`);
  check(JSON.stringify(c) === JSON.stringify(['a', 'ab']), `timer: danh sách phải commit [a, ab], thấy [${c}]`);
}

if (fails.length) {
  for (const f of fails) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-12 đạt kỳ vọng: useDeferredValue bỏ render dở để xử lý phím mới và không có độ trễ cố định; ' +
    'debounce chỉ hoãn, khi chạy vẫn chặn phím; request vẫn cần debounce.',
);
process.exit(0);
