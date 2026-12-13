// Repro js-11: panel chi tiết đóng rồi nhưng DOM của nó vẫn nằm trong heap (detached DOM).
// Dùng jsdom làm DOM và heap snapshot thật của V8 (v8.writeHeapSnapshot) để làm đúng việc
// người ta làm trong Memory panel: chụp snapshot, mở rồi đóng panel nhiều lần, chụp lại, so số object.
// Mỗi panel là một <details> chứa ROWS thẻ <li>. Không phần nào khác của trang dùng <details> hay <li>,
// nên đếm object HTMLDetailsElementImpl / HTMLLIElementImpl trong snapshot là đếm panel / dòng còn sống.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát mã 0, sai thì in "✗ ..." và thoát mã 1.
import { JSDOM } from 'jsdom';
import v8 from 'node:v8';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const ROWS = 50; // số dòng trong một panel
const CYCLES = 20; // số lần mở rồi đóng panel giữa hai snapshot

let failed = false;
function check(cond, msg) {
  if (!cond) {
    console.log(`✗ ${msg}`);
    failed = true;
  }
}

// ---------- Đọc heap snapshot ----------
// Chụp snapshot ra file tạm, đọc JSON, xóa file. V8 chạy GC đầy đủ trước khi chụp,
// nên object không còn đường tới gốc sẽ không có trong snapshot.
function takeSnapshot() {
  const file = path.join(os.tmpdir(), `js11-${process.pid}-${Date.now()}.heapsnapshot`);
  const written = v8.writeHeapSnapshot(file);
  const raw = JSON.parse(fs.readFileSync(written, 'utf8'));
  fs.unlinkSync(written);
  return raw;
}

function countObjects(snap, names) {
  const meta = snap.snapshot.meta;
  const nf = meta.node_fields.length;
  const typeI = meta.node_fields.indexOf('type');
  const nameI = meta.node_fields.indexOf('name');
  const objectType = meta.node_types[0].indexOf('object');
  const result = Object.fromEntries(names.map((n) => [n, 0]));
  for (let i = 0; i < snap.nodes.length; i += nf) {
    if (snap.nodes[i + typeI] !== objectType) continue;
    const name = snap.strings[snap.nodes[i + nameI]];
    if (name in result) result[name] += 1;
  }
  return result;
}

const count = (snap) => {
  const c = countObjects(snap, ['HTMLDetailsElementImpl', 'HTMLLIElementImpl']);
  return { panels: c.HTMLDetailsElementImpl, rows: c.HTMLLIElementImpl };
};

// Tìm đường giữ (retaining path) ngắn nhất từ gốc snapshot tới một object có tên targetName,
// bỏ qua cạnh weak, giống cột Distance và mục Retainers của DevTools.
function retainingPath(snap, targetName) {
  const meta = snap.snapshot.meta;
  const nf = meta.node_fields.length;
  const ef = meta.edge_fields.length;
  const typeI = meta.node_fields.indexOf('type');
  const nameI = meta.node_fields.indexOf('name');
  const ecI = meta.node_fields.indexOf('edge_count');
  const eTypeI = meta.edge_fields.indexOf('type');
  const eNameI = meta.edge_fields.indexOf('name_or_index');
  const eToI = meta.edge_fields.indexOf('to_node');
  const nodeTypes = meta.node_types[0];
  const edgeTypes = meta.edge_types[0];
  const weak = edgeTypes.indexOf('weak');
  const nodeCount = snap.nodes.length / nf;
  const firstEdge = new Uint32Array(nodeCount + 1);
  for (let n = 0; n < nodeCount; n++) firstEdge[n + 1] = firstEdge[n] + snap.nodes[n * nf + ecI];
  const prevNode = new Int32Array(nodeCount).fill(-1);
  const prevEdge = new Int32Array(nodeCount).fill(-1);
  const seen = new Uint8Array(nodeCount);
  const queue = [0];
  seen[0] = 1;
  let found = -1;
  for (let q = 0; q < queue.length && found < 0; q++) {
    const n = queue[q];
    for (let e = firstEdge[n]; e < firstEdge[n + 1]; e++) {
      const base = e * ef;
      if (snap.edges[base + eTypeI] === weak) continue;
      const to = snap.edges[base + eToI] / nf;
      if (seen[to]) continue;
      seen[to] = 1;
      prevNode[to] = n;
      prevEdge[to] = e;
      if (nodeTypes[snap.nodes[to * nf + typeI]] === 'object' && snap.strings[snap.nodes[to * nf + nameI]] === targetName) {
        found = to;
        break;
      }
      queue.push(to);
    }
  }
  if (found < 0) return null;
  const steps = [];
  for (let n = found; n !== 0; n = prevNode[n]) {
    const e = prevEdge[n] * ef;
    const eType = edgeTypes[snap.edges[e + eTypeI]];
    const eName =
      eType === 'element' || eType === 'hidden' ? String(snap.edges[e + eNameI]) : snap.strings[snap.edges[e + eNameI]];
    steps.unshift({
      edge: `${eType}:${eName}`,
      type: nodeTypes[snap.nodes[n * nf + typeI]],
      name: snap.strings[snap.nodes[n * nf + nameI]],
    });
  }
  return steps;
}

// ---------- Trang giả lập ----------
function makePage() {
  const dom = new JSDOM('<!doctype html><body><main id="app"><button id="open">Mở</button></main></body>');
  const { window } = dom;
  const document = window.document;
  const app = document.getElementById('app');
  function buildPanel(id) {
    const panel = document.createElement('details');
    const ul = document.createElement('ul');
    for (let i = 0; i < ROWS; i++) {
      const li = document.createElement('li');
      li.textContent = `Đơn hàng ${id}-${i}`;
      ul.append(li);
    }
    panel.append(ul);
    return panel;
  }
  return { dom, window, document, app, buildPanel };
}

// Chạy một kịch bản: tạo trang, mở/đóng 1 lần để khởi động, chụp snapshot nền,
// rồi mở/đóng CYCLES lần sau mỗi mốc và chụp lại. Trả về số object tăng thêm so với nền.
function scenario(label, setup, checkpoints = [CYCLES]) {
  const page = makePage();
  const { open, close } = setup(page);
  let id = 0;
  const cycle = () => {
    open(id++);
    close();
  };
  cycle();
  const base = count(takeSnapshot());
  const deltas = [];
  let done = 0;
  let lastSnap = null;
  for (const target of checkpoints) {
    while (done < target) {
      cycle();
      done++;
    }
    lastSnap = takeSnapshot();
    const c = count(lastSnap);
    deltas.push({ after: target, panels: c.panels - base.panels, rows: c.rows - base.rows });
  }
  const text = deltas.map((d) => `sau ${d.after} lần: +${d.panels} panel, +${d.rows} dòng`).join('; ');
  console.log(`[${label}] ${text}`);
  return { deltas, lastSnap, page };
}

// 1. Rò rỉ: đóng panel chỉ gỡ khỏi DOM, listener resize trên window vẫn giữ closure, closure giữ panel.
const leak = scenario('rò rỉ: listener resize không gỡ', ({ window, app, buildPanel }) => {
  let panel = null;
  return {
    open(id) {
      panel = buildPanel(id);
      app.append(panel);
      const el = panel;
      function onResize() {
        el.style.maxHeight = `${window.innerHeight - 100}px`;
      }
      window.addEventListener('resize', onResize);
    },
    close() {
      panel.remove();
      panel = null;
    },
  };
});
check(leak.deltas[0].panels === CYCLES, `rò rỉ: kỳ vọng +${CYCLES} panel, thấy +${leak.deltas[0].panels}`);
check(leak.deltas[0].rows === CYCLES * ROWS, `rò rỉ: kỳ vọng +${CYCLES * ROWS} dòng, thấy +${leak.deltas[0].rows}`);

// Đọc Retainers: ai đang giữ một panel đã đóng?
const steps = retainingPath(leak.lastSnap, 'HTMLDetailsElementImpl');
check(steps !== null, 'rò rỉ: không tìm được đường giữ tới panel đã đóng');
if (steps) {
  const shown = steps
    .filter((s) => s.type === 'closure' || /^(property|context):/.test(s.edge))
    .map((s) => `${s.edge} → ${s.name} (${s.type})`);
  console.log(`[rò rỉ: đường giữ ngắn nhất tới panel đã đóng] ${shown.join('  |  ')}`);
  const viaClosure = steps.some((s) => s.type === 'closure' && s.name === 'onResize');
  const viaContext = steps.some((s) => s.edge === 'context:el');
  check(viaClosure, 'rò rỉ: đường giữ không đi qua closure onResize');
  check(viaContext, 'rò rỉ: đường giữ không đi qua biến el trong context của closure');
}
leak.page.window.close();
leak.lastSnap = null;

// 1b. Có gọi removeEventListener nhưng truyền một hàm .bind() MỚI: không khớp listener đã đăng ký,
//     removeEventListener im lặng không làm gì, rò rỉ y như cũ.
const bindLeak = scenario('có removeEventListener nhưng truyền hàm .bind() mới', ({ window, app, buildPanel }) => {
  class DetailPanel {
    constructor(id) {
      this.el = buildPanel(id);
    }
    onResize() {
      this.el.style.maxHeight = `${window.innerHeight - 100}px`;
    }
    mount() {
      app.append(this.el);
      window.addEventListener('resize', this.onResize.bind(this));
    }
    unmount() {
      window.removeEventListener('resize', this.onResize.bind(this)); // hàm khác, không gỡ được gì
      this.el.remove();
    }
  }
  let current = null;
  return {
    open(id) {
      current = new DetailPanel(id);
      current.mount();
    },
    close() {
      current.unmount();
      current = null;
    },
  };
});
check(bindLeak.deltas[0].panels === CYCLES, `bind mới: kỳ vọng vẫn +${CYCLES} panel, thấy +${bindLeak.deltas[0].panels}`);
bindLeak.page.window.close();
bindLeak.lastSnap = null;

// 2. Sửa: listener đăng ký kèm signal, đóng panel thì abort() gỡ mọi listener của panel đó.
const fixed = scenario('đã sửa: listener gỡ bằng AbortController', ({ window, app, buildPanel }) => {
  let panel = null;
  let controller = null;
  return {
    open(id) {
      panel = buildPanel(id);
      app.append(panel);
      controller = new window.AbortController();
      const el = panel;
      function onResize() {
        el.style.maxHeight = `${window.innerHeight - 100}px`;
      }
      window.addEventListener('resize', onResize, { signal: controller.signal });
    },
    close() {
      controller.abort();
      controller = null;
      panel.remove();
      panel = null;
    },
  };
});
check(fixed.deltas[0].panels === 0, `đã sửa: kỳ vọng +0 panel, thấy +${fixed.deltas[0].panels}`);
check(fixed.deltas[0].rows === 0, `đã sửa: kỳ vọng +0 dòng, thấy +${fixed.deltas[0].rows}`);
fixed.page.window.close();
fixed.lastSnap = null;

// 3. Một tham chiếu tới MỘT dòng (ví dụ biến cấp module nhớ "dòng vừa chọn") giữ cả cây panel đã đóng,
//    vì mỗi node giữ parentNode của nó. Listener đã gỡ đúng cách, chỉ còn tham chiếu tới một <li>.
function leafScenario() {
  const page = makePage();
  const holder = { lastSelectedRow: null };
  const before = count(takeSnapshot());
  // Mở rồi đóng panel trong một hàm riêng, để biến cục bộ `panel` không còn sống khi chụp snapshot.
  (function openThenClose() {
    const panel = page.buildPanel('x');
    page.app.append(panel);
    holder.lastSelectedRow = panel.firstChild.firstChild; // <li> đầu tiên
    panel.remove();
  })();
  const held = count(takeSnapshot());
  const ancestor = holder.lastSelectedRow.parentNode.parentNode.localName;
  holder.lastSelectedRow = null;
  const cleared = count(takeSnapshot());
  page.window.close();
  return {
    held: { panels: held.panels - before.panels, rows: held.rows - before.rows },
    cleared: { panels: cleared.panels - before.panels, rows: cleared.rows - before.rows },
    ancestor,
  };
}
const leaf = leafScenario();
console.log(
  `[giữ một <li> sau khi đóng] còn giữ: +${leaf.held.panels} panel, +${leaf.held.rows} dòng (li.parentNode.parentNode là <${leaf.ancestor}>); bỏ tham chiếu: +${leaf.cleared.panels} panel, +${leaf.cleared.rows} dòng`,
);
check(
  leaf.held.panels === 1 && leaf.held.rows === ROWS,
  `giữ một <li>: kỳ vọng cả cây còn (+1 panel, +${ROWS} dòng), thấy +${leaf.held.panels} panel, +${leaf.held.rows} dòng`,
);
check(
  leaf.cleared.panels === 0 && leaf.cleared.rows === 0,
  `giữ một <li>: bỏ tham chiếu rồi kỳ vọng +0 panel, +0 dòng, thấy +${leaf.cleared.panels} panel, +${leaf.cleared.rows} dòng`,
);

// 4. Rò rỉ thật hay cache có chủ đích? Cả hai đều giữ DOM đã tách khỏi trang.
//    Phân biệt bằng ba snapshot: rò rỉ tăng theo số lần thao tác, cache có giới hạn thì dừng ở giới hạn.
const CACHE_LIMIT = 3;
const mapLeak = scenario(
  'Map theo id panel, không bao giờ xóa',
  ({ window, app, buildPanel }) => {
    const panelsById = new Map();
    let panel = null;
    return {
      open(id) {
        panel = buildPanel(id);
        panelsById.set(id, panel);
        app.append(panel);
      },
      close() {
        panel.remove();
        panel = null;
      },
    };
  },
  [CYCLES / 2, CYCLES],
);
const lru = scenario(
  `cache LRU giữ tối đa ${CACHE_LIMIT} panel để mở lại nhanh`,
  ({ window, app, buildPanel }) => {
    const cache = new Map();
    let panel = null;
    return {
      open(id) {
        panel = cache.get(id) ?? buildPanel(id);
        cache.delete(id);
        cache.set(id, panel);
        if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
        app.append(panel);
      },
      close() {
        panel.remove();
        panel = null;
      },
    };
  },
  [CYCLES / 2, CYCLES],
);
const [m1, m2] = mapLeak.deltas;
const [l1, l2] = lru.deltas;
check(m2.panels - m1.panels === CYCLES / 2, `Map không xóa: kỳ vọng tăng thêm ${CYCLES / 2} panel giữa hai mốc, thấy ${m2.panels - m1.panels}`);
// Nền được chụp khi cache đã có 1 panel, nên sau mỗi mốc cache đầy thì thấy +CACHE_LIMIT-1 so với nền.
check(l1.panels === CACHE_LIMIT - 1 && l2.panels === CACHE_LIMIT - 1, `cache LRU: kỳ vọng dừng ở +${CACHE_LIMIT - 1} so với nền ở cả hai mốc, thấy +${l1.panels} và +${l2.panels}`);
mapLeak.page.window.close();
lru.page.window.close();

if (failed) process.exit(1);
console.log(
  `✓ Repro js-11 đạt kỳ vọng: listener không gỡ (kể cả gỡ bằng hàm .bind() mới) giữ mọi panel đã đóng qua closure onResize; AbortController gỡ listener thì không còn panel nào; giữ một dòng là giữ cả cây; rò rỉ tăng theo số lần thao tác còn cache LRU dừng ở giới hạn`,
);
