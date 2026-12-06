// Repro react-06: bộ đếm setInterval trong useEffect, stale closure và các cách sửa.
// Render component thật bằng React 19 trên DOM của jsdom, dùng act của React.
// Đồng hồ là giả: component gọi clock.setInterval / clock.clearInterval, repro tự đẩy thời gian,
// nên kết quả tất định, không phụ thuộc tốc độ máy.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useEffect, useEffectEvent, useRef, useState, createElement: h, StrictMode } = React;

// ---------- Đồng hồ giả ----------
function createClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  const stats = { created: 0, cleared: 0, fires: [] };
  return {
    stats,
    get now() {
      return now;
    },
    get active() {
      return timers.size;
    },
    setInterval(fn, delay) {
      const id = nextId++;
      timers.set(id, { fn, delay, next: now + delay });
      stats.created++;
      return id;
    },
    clearInterval(id) {
      if (timers.delete(id)) stats.cleared++;
    },
    // Đẩy thời gian thêm ms mili giây, chạy từng callback tới hạn bên trong act.
    async tick(ms) {
      const target = now + ms;
      for (;;) {
        let due = null;
        let dueId = null;
        for (const [id, t] of timers) {
          if (t.next <= target && (due === null || t.next < due.next)) {
            due = t;
            dueId = id;
          }
        }
        if (due === null) break;
        now = due.next;
        due.next += due.delay;
        stats.fires.push(now);
        await act(async () => {
          // Timer có thể đã bị clear bởi một callback trước đó trong cùng lượt.
          if (timers.has(dueId)) due.fn();
        });
      }
      now = target;
    },
  };
}

// ---------- Các biến thể ----------
function makeCounter(variant, clock) {
  return function Counter() {
    const [count, setCount] = useState(0);
    const [step, setStep] = useState(1);
    const savedTick = useRef(null);

    // Effect Event và ref luôn được khai báo để số hook giống nhau giữa các biến thể.
    const onTick = useEffectEvent(() => {
      setCount(count + step);
    });
    useEffect(() => {
      savedTick.current = () => setCount(count + step);
    });

    useEffect(() => {
      if (variant === 'deps-rong') {
        // Bẫy: closure của lần render đầu, count luôn là 0.
        const id = clock.setInterval(() => setCount(count + step), 1000);
        return () => clock.clearInterval(id);
      }
      if (variant === 'updater') {
        const id = clock.setInterval(() => setCount((c) => c + step), 1000);
        return () => clock.clearInterval(id);
      }
      if (variant === 'effect-event') {
        const id = clock.setInterval(() => onTick(), 1000);
        return () => clock.clearInterval(id);
      }
      if (variant === 'ref') {
        const id = clock.setInterval(() => savedTick.current(), 1000);
        return () => clock.clearInterval(id);
      }
      if (variant === 'thieu-cleanup') {
        // Bẫy: không trả về cleanup.
        clock.setInterval(() => setCount((c) => c + 1), 1000);
        return;
      }
      return undefined;
    }, []); // Cố ý để [] cho mọi biến thể (repro không chạy linter).

    // Biến thể "thêm count vào dependency": effect riêng có dependency [count].
    useEffect(() => {
      if (variant !== 'them-count') return undefined;
      const id = clock.setInterval(() => setCount(count + step), 1000);
      return () => clock.clearInterval(id);
    }, [count, step]);

    return h(
      'div',
      null,
      h('output', null, String(count)),
      h('button', { id: 'cong10', onClick: () => setCount((c) => c + 10) }, '+10'),
      h('button', { id: 'buoc5', onClick: () => setStep(5) }, 'step=5'),
    );
  };
}

async function mount(variant, { strict = false } = {}) {
  const clock = createClock();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const Counter = makeCounter(variant, clock);
  const tree = strict ? h(StrictMode, null, h(Counter)) : h(Counter);
  await act(async () => root.render(tree));
  const read = () => Number(container.querySelector('output').textContent);
  const click = async (id) =>
    act(async () => {
      container.querySelector(`#${id}`).dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
  const unmount = async () => {
    await act(async () => root.unmount());
    container.remove();
  };
  return { clock, read, click, unmount };
}

const failures = [];
function check(cond, msg) {
  if (!cond) failures.push(msg);
}

// ---------- Kịch bản 1: 5 giây, không ai bấm gì ----------
const ket1 = {};
for (const variant of ['deps-rong', 'them-count', 'updater', 'effect-event', 'ref']) {
  const m = await mount(variant);
  await m.clock.tick(5000);
  ket1[variant] = { count: m.read(), created: m.clock.stats.created, cleared: m.clock.stats.cleared };
  console.log(
    `[5 giây] ${variant.padEnd(12)} count = ${ket1[variant].count}, interval tạo ${ket1[variant].created}, hủy ${ket1[variant].cleared}`,
  );
  await m.unmount();
}
check(ket1['deps-rong'].count === 1, `deps-rong phải đứng ở 1, thấy ${ket1['deps-rong'].count}`);
check(ket1['deps-rong'].created === 1, `deps-rong phải tạo 1 interval, thấy ${ket1['deps-rong'].created}`);
check(ket1['them-count'].count === 5, `them-count phải ra 5, thấy ${ket1['them-count'].count}`);
check(ket1['them-count'].created === 6, `them-count phải tạo 6 interval (1 + 5 lần tạo lại), thấy ${ket1['them-count'].created}`);
check(ket1['them-count'].cleared === 5, `them-count phải hủy 5 interval trong lúc chạy, thấy ${ket1['them-count'].cleared}`);
for (const v of ['updater', 'effect-event', 'ref']) {
  check(ket1[v].count === 5, `${v} phải ra 5, thấy ${ket1[v].count}`);
  check(ket1[v].created === 1 && ket1[v].cleared === 0, `${v} phải giữ 1 interval, thấy tạo ${ket1[v].created} hủy ${ket1[v].cleared}`);
}

// ---------- Kịch bản 2: người dùng bấm +10 ở giây 0,9 ----------
const ket2 = {};
for (const variant of ['them-count', 'updater']) {
  const m = await mount(variant);
  await m.clock.tick(900);
  await m.click('cong10');
  await m.clock.tick(1500);
  ket2[variant] = { firstFire: m.clock.stats.fires[0], count: m.read() };
  console.log(`[bấm +10 lúc 900 ms] ${variant.padEnd(12)} lần tăng tự động đầu tiên lúc ${ket2[variant].firstFire} ms, count = ${ket2[variant].count}`);
  await m.unmount();
}
check(ket2['updater'].firstFire === 1000, `updater phải tăng lần đầu lúc 1000 ms, thấy ${ket2['updater'].firstFire}`);
check(ket2['them-count'].firstFire === 1900, `them-count phải bị lùi nhịp tới 1900 ms, thấy ${ket2['them-count'].firstFire}`);

// ---------- Kịch bản 3: đổi step từ 1 lên 5 ở giây thứ 2 ----------
const ket3 = {};
for (const variant of ['deps-rong', 'updater', 'effect-event', 'ref']) {
  const m = await mount(variant);
  await m.clock.tick(2000);
  await m.click('buoc5');
  await m.clock.tick(2000);
  ket3[variant] = { count: m.read(), created: m.clock.stats.created };
  console.log(`[đổi step lúc 2 giây] ${variant.padEnd(12)} count = ${ket3[variant].count}, interval tạo ${ket3[variant].created}`);
  await m.unmount();
}
check(ket3['deps-rong'].count === 1, `deps-rong vẫn phải đứng ở 1, thấy ${ket3['deps-rong'].count}`);
// updater đặt trong effect deps [] nên step trong closure vẫn là 1: 4 lần cộng 1.
check(ket3['updater'].count === 4, `updater với step trong closure phải ra 4 (không thấy step mới), thấy ${ket3['updater'].count}`);
check(ket3['effect-event'].count === 12, `effect-event phải ra 1 + 1 + 5 + 5 = 12, thấy ${ket3['effect-event'].count}`);
check(ket3['ref'].count === 12, `ref phải ra 12, thấy ${ket3['ref'].count}`);
check(ket3['effect-event'].created === 1 && ket3['ref'].created === 1, 'effect-event và ref phải giữ đúng 1 interval');

// ---------- Kịch bản 4: Strict Mode (bản development) ----------
const ket4 = {};
for (const variant of ['updater', 'thieu-cleanup']) {
  const m = await mount(variant, { strict: true });
  await m.clock.tick(5000);
  ket4[variant] = { count: m.read(), created: m.clock.stats.created, active: m.clock.active };
  console.log(
    `[Strict Mode, 5 giây] ${variant.padEnd(13)} count = ${ket4[variant].count}, interval tạo ${ket4[variant].created}, còn chạy ${ket4[variant].active}`,
  );
  await m.unmount();
}
check(ket4['updater'].count === 5, `updater trong Strict Mode phải ra 5, thấy ${ket4['updater'].count}`);
check(ket4['updater'].created === 2 && ket4['updater'].active === 1, `updater trong Strict Mode phải tạo 2, còn 1 chạy, thấy tạo ${ket4['updater'].created} còn ${ket4['updater'].active}`);
check(ket4['thieu-cleanup'].count === 10, `thieu-cleanup trong Strict Mode phải đếm gấp đôi (10), thấy ${ket4['thieu-cleanup'].count}`);
check(ket4['thieu-cleanup'].active === 2, `thieu-cleanup phải còn 2 interval chạy, thấy ${ket4['thieu-cleanup'].active}`);

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log('✓ Repro react-06 đạt kỳ vọng: deps rỗng kẹt ở 1, thêm count tạo lại interval và lùi nhịp, updater/Effect Event/ref giữ một interval');
