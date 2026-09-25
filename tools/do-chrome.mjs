/**
 * Đo Chrome thật để kiểm các khẳng định trong bộ câu hỏi chế độ hỏng.
 *
 * Vì sao có file này: trong đợt viết mảng 1 và 2, suy luận tự tin về nội bộ trình
 * duyệt đã sai nhiều lần, và lần nào cũng do người khác bắt chứ không phải tự bắt.
 * Đo một lần rẻ hơn nhiều so với in ra tài liệu sai. Mảng 3 (mạng), 5 (dựng hình)
 * và 6 (realtime) còn nhiều khẳng định cùng loại.
 *
 * Không cần cài gì: Node 18+ có `fetch`, Node 22+ có `WebSocket` dựng sẵn.
 *
 *   node tools/do-chrome.mjs --tu-kiem     chạy lại ba phép đo đã dùng cho mảng 2
 *
 * Dùng như thư viện:
 *
 *   import { moChrome } from './tools/do-chrome.mjs';
 *   const c = await moChrome();
 *   await c.chay(`document.title`);           // Runtime.evaluate
 *   const s = await c.chupHeap();             // snapshot đã phân tích sẵn
 *   s.giuLai(s.timNode(i => s.ten(i) === 'Map'));   // Retained Size
 *   await c.dong();
 */
import { spawn, execSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const CHROME_MAC = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const nghi = ms => new Promise(r => setTimeout(r, ms));

/** Mở một Chrome headless riêng và nối vào tab đầu tiên qua CDP. */
export async function moChrome({ cong = 9222 + (process.pid % 500), co = [] } = {}) {
  const hoSo = mkdtempSync(join(tmpdir(), 'do-chrome-'));
  const tienTrinh = spawn(CHROME_MAC, [
    '--headless=new', `--remote-debugging-port=${cong}`, `--user-data-dir=${hoSo}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', ...co, 'about:blank',
  ], { stdio: 'ignore' });

  let url;
  for (let i = 0; i < 60 && !url; i++) {
    try {
      const ds = await (await fetch(`http://127.0.0.1:${cong}/json/list`)).json();
      url = ds.find(t => t.type === 'page' && t.webSocketDebuggerUrl)?.webSocketDebuggerUrl;
    } catch { /* Chrome chưa mở cổng */ }
    if (!url) await nghi(250);
  }
  if (!url) { tienTrinh.kill(); throw new Error('Chrome không mở cổng debug'); }

  const ws = new WebSocket(url);
  await new Promise((ok, loi) => { ws.onopen = ok; ws.onerror = loi; });

  let dem = 0;
  const cho = new Map();
  const manh = [];
  const suKien = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.method === 'HeapProfiler.addHeapSnapshotChunk') return void manh.push(m.params.chunk);
    if (m.method) suKien.push(m);
    if (!cho.has(m.id)) return;
    const { ok, loi } = cho.get(m.id); cho.delete(m.id);
    m.error ? loi(new Error(JSON.stringify(m.error))) : ok(m.result);
  };
  const goi = (pp, ts = {}) => new Promise((ok, loi) => {
    const id = ++dem; cho.set(id, { ok, loi });
    ws.send(JSON.stringify({ id, method: pp, params: ts }));
  });

  const phienBan = (await (await fetch(`http://127.0.0.1:${cong}/json/version`)).json()).Browser;

  return {
    phienBan, goi, suKien,

    /** Runtime.evaluate, trả thẳng giá trị. Tự chờ Promise. */
    async chay(bieuThuc) {
      const r = await goi('Runtime.evaluate',
        { expression: bieuThuc, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description
        ?? r.exceptionDetails.text);
      return r.result.value;
    },

    /**
     * Physical footprint từng tiến trình Chrome của phiên này, theo loại (MB).
     *
     * Dùng `vmmap` chứ KHÔNG dùng `ps -o rss`, vì đây mới là đại lượng cột
     * **Memory footprint** của Chrome Task Manager hiển thị trên macOS. Chuyện này
     * không phải bắt bẻ chữ nghĩa: đo cùng một kịch bản 300MB Blob bằng RSS cho
     * bốn kết quả mâu thuẫn nhau qua bốn lượt — có lượt chỉ vào renderer, có lượt
     * chỉ vào browser — còn footprint cho +310MB ở tiến trình browser, lặp lại ba
     * lượt chênh dưới 0,5MB. RSS không phải dụng cụ đúng cho câu hỏi này.
     */
    boNho() {
      const ps = execSync(`ps -eo pid,command | grep '${hoSo}' | grep -v grep || true`,
        { encoding: 'utf8', maxBuffer: 1 << 24 });
      const gom = {};
      for (const dong of ps.trim().split('\n').filter(Boolean)) {
        const m = /^\s*(\d+)\s+(.*)$/.exec(dong);
        if (!m) continue;
        const loai = /--type=renderer/.test(m[2]) ? 'renderer'
          : /--type=gpu/.test(m[2]) ? 'gpu'
          : /--type=utility/.test(m[2]) ? 'utility' : 'BROWSER';
        try {
          const ra = execSync(
            `vmmap --summary ${m[1]} 2>/dev/null | grep -i 'Physical footprint:' | head -1`,
            { encoding: 'utf8' });
          const g = /([\d.]+)([KMG])/.exec(ra);
          if (g) gom[loai] = (gom[loai] ?? 0) + +g[1] * (g[2] === 'G' ? 1024 : g[2] === 'K' ? 1 / 1024 : 1);
        } catch { /* tiến trình vừa thoát */ }
      }
      return gom;
    },

    /** Ép thu gom rác. Bắt buộc gọi trước mọi phép đo bộ nhớ — xem ghi chú ở cuối file. */
    async epGC() { await goi('HeapProfiler.enable'); await goi('HeapProfiler.collectGarbage'); },

    async chupHeap() {
      manh.length = 0;
      await goi('HeapProfiler.enable');
      await goi('HeapProfiler.collectGarbage');
      await goi('HeapProfiler.takeHeapSnapshot',
        { reportProgress: false, treatGlobalObjectsAsRoots: true });
      return phanTichSnapshot(JSON.parse(manh.join('')));
    },

    async dong() {
      try { ws.close(); } catch {}
      tienTrinh.kill();
      await nghi(300);
      try { rmSync(hoSo, { recursive: true, force: true }); } catch {}
    },
  };
}

/**
 * Bọc heap snapshot thô thành thứ tra cứu được.
 *
 * `giuLai(i)` tính Retained Size theo đúng định nghĩa DevTools dùng: tổng self_size
 * của những node mất đường về root khi bỏ node i đi. Không dựng cây dominator —
 * BFS hai lượt, chậm hơn nhưng không sai tinh vi được.
 */
export function phanTichSnapshot(snap) {
  const meta = snap.snapshot.meta;
  const RN = meta.node_fields.length, RC = meta.edge_fields.length;
  const vTen = meta.node_fields.indexOf('name'), vLoai = meta.node_fields.indexOf('type');
  const vCo = meta.node_fields.indexOf('self_size'), vSoCanh = meta.node_fields.indexOf('edge_count');
  const vRoi = meta.node_fields.indexOf('detachedness');
  const cLoai = meta.edge_fields.indexOf('type'), cToi = meta.edge_fields.indexOf('to_node');
  const tenLoai = meta.node_types[vLoai], tenLoaiCanh = meta.edge_types[cLoai];
  const YEU = tenLoaiCanh.indexOf('weak');
  const { nodes, edges, strings } = snap;
  const N = nodes.length / RN;

  const moc = new Uint32Array(N + 1);
  for (let i = 0, cong = 0; i < N; i++) { moc[i] = cong; cong += nodes[i * RN + vSoCanh]; moc[i + 1] = cong; }

  const toiDuoc = bo => {
    const thay = new Uint8Array(N); const ngan = [0]; thay[0] = 1;
    while (ngan.length) {
      const u = ngan.pop();
      for (let e = moc[u]; e < moc[u + 1]; e++) {
        const b = e * RC;
        if (edges[b + cLoai] === YEU) continue;      // DevTools bỏ cạnh yếu khi tính retained
        const v = edges[b + cToi] / RN;
        if (v === bo || thay[v]) continue;
        thay[v] = 1; ngan.push(v);
      }
    }
    return thay;
  };
  const nen = toiDuoc(-1);

  const api = {
    soNode: N,
    ten: i => strings[nodes[i * RN + vTen]],
    loai: i => tenLoai[nodes[i * RN + vLoai]],
    co: i => nodes[i * RN + vCo],
    /** 2 = detached. Chrome chỉ gắn cờ này cho element, KHÔNG gắn cho Text node. */
    roiDOM: i => (vRoi === -1 ? 0 : nodes[i * RN + vRoi]),

    timNode(dieuKien) { for (let i = 0; i < N; i++) if (dieuKien(i)) return i; return -1; },
    locNode(dieuKien) { const ra = []; for (let i = 0; i < N; i++) if (dieuKien(i)) ra.push(i); return ra; },

    giuLai(i) {
      if (i < 0) throw new Error('không có node nào khớp');
      const khong = toiDuoc(i);
      let js = 0, native = 0, dem = 0;
      for (let k = 0; k < N; k++) {
        if (!nen[k] || khong[k]) continue;
        dem++;
        if (api.loai(k) === 'native') native += api.co(k); else js += api.co(k);
      }
      return { dem, js, native, tong: js + native };
    },

    /** Gom node detached theo tên — cột `Detached` của DevTools đếm đúng những node này. */
    thongKeRoi() {
      const gom = new Map();
      for (let i = 0; i < N; i++) {
        if (api.roiDOM(i) !== 2) continue;
        const khoa = `${api.loai(i)} · ${api.ten(i)}`;
        const e = gom.get(khoa) ?? { dem: 0, byte: 0 };
        e.dem++; e.byte += api.co(i);
        gom.set(khoa, e);
      }
      return [...gom].sort((a, b) => b[1].byte - a[1].byte);
    },
  };
  return api;
}

const MB = b => (b / 1048576).toFixed(2) + 'MB';

/** Chạy lại ba phép đo đã dùng để chốt số liệu mảng 2. Số có thể lệch theo bản Chrome. */
async function tuKiem() {
  const c = await moChrome();
  console.log(c.phienBan + '\n');

  // 1. heap snapshot có tính node DOM native không, và Retained Size là bao nhiêu
  await c.chay(`(() => {
    const tao = (the, lop, chu) => { const e = document.createElement(the);
      if (lop) e.className = lop; if (chu != null) e.textContent = chu; return e; };
    globalThis.__callbacks = new Map();
    for (let i = 0; i < 500; i++) {
      const dong = tao('div', 'msg-row'); dong.dataset.id = 'msg-' + i;
      dong.appendChild(tao('img', 'avatar'));
      const than = tao('div', 'msg-body');
      than.appendChild(tao('span', 'author', 'Nguyễn Văn ' + i));
      than.appendChild(tao('div', 'msg-text', 'Nội dung tin nhắn số ' + i));
      for (let k = 0; k < 32; k++) than.appendChild(tao('span', 'tok', 'từ' + k));
      dong.appendChild(than);
      document.body.appendChild(dong);
      __callbacks.set(dong, () => dong.getBoundingClientRect().width);
    }
    for (const d of __callbacks.keys()) d.remove();
  })()`);

  const s = await c.chupHeap();
  const roi = s.thongKeRoi();
  console.log('node detached (DevTools đếm element, không đếm Text node):');
  for (const [ten, v] of roi.slice(0, 4))
    console.log(`  ${String(v.dem).padStart(6)} × ${ten} — ${v.byte} byte (tb ${(v.byte / v.dem).toFixed(1)})`);

  const g = s.giuLai(s.timNode(i => s.ten(i) === 'Map' && s.giuLai(i).dem > 1000));
  console.log(`\nRetained Size của Map: ${MB(g.tong)} — ${g.dem} node`);
  console.log(`  native ${MB(g.native)} (${(100 * g.native / g.tong).toFixed(0)}%) · JS ${MB(g.js)}`);
  console.log(`  mỗi dòng ${(g.tong / 500 / 1024).toFixed(2)}KB`);
  await c.dong();

  // 2. byte của Blob nằm ở tiến trình nào
  const c2 = await moChrome({ cong: 9401 });
  await nghi(1500);
  const truoc = c2.boNho();
  await c2.chay(`(async () => {
    globalThis.__urls = [];
    for (let i = 0; i < 200; i++)
      __urls.push(URL.createObjectURL(new Blob([new Uint8Array(1572864)], { type: 'image/jpeg' })));
    await new Promise(r => setTimeout(r, 5000));
  })()`);
  await c2.epGC(); await nghi(5000);
  const sau = c2.boNho();
  await c2.chay(`__urls.forEach(u => URL.revokeObjectURL(u)); __urls.length = 0; true`);
  await c2.epGC(); await nghi(6000);
  const thuHoi = c2.boNho();

  console.log('\n300MB Blob — physical footprint đổi bao nhiêu (MB):');
  console.log('  tiến trình    tạo      thu hồi');
  for (const k of ['BROWSER', 'renderer'])
    console.log(`  ${k.padEnd(10)} ${((sau[k] ?? 0) - (truoc[k] ?? 0)).toFixed(1).padStart(7)}`
      + `${((thuHoi[k] ?? 0) - (sau[k] ?? 0)).toFixed(1).padStart(12)}`);
  console.log('  → thu hồi làm tiến trình nào nhả byte thì blob nằm ở đó');
  await c2.dong();

  // 3. chuỗi thông báo khi ResizeObserver lặp quá hạn
  const c3 = await moChrome({ cong: 9402 });
  const chuoi = await c3.chay(`(async () => {
    globalThis.__thay = [];
    addEventListener('error', e => __thay.push(e.message));
    const o = document.createElement('div');
    o.style.cssText = 'width:100px;height:100px';
    document.body.appendChild(o);
    new ResizeObserver(() => { o.style.width = (o.clientWidth + 10) + 'px'; }).observe(o);
    o.style.width = '120px';
    await new Promise(r => setTimeout(r, 1500));
    return __thay[0] ?? '(không có)';
  })()`);
  console.log(`\nResizeObserver lặp quá hạn → ${JSON.stringify(chuoi)}`);
  console.log('  (đến qua sự kiện error của window, KHÔNG qua console.error)');
  await c3.dong();
}

/**
 * Hai cái bẫy đã dính, đừng dính lại.
 *
 * 1. Không ép GC trước khi đo thì kết luận có thể NGƯỢC HẲN: mảng `Uint8Array` dùng
 *    dựng Blob còn nằm lại renderer và bị tính nhầm thành chỗ chứa blob.
 *
 * 2. Đo bằng `ps -o rss` thì không lặp lại được. Cùng một kịch bản 300MB Blob, bốn
 *    lượt RSS cho bốn kết quả mâu thuẫn — có lượt renderer +229 / browser +10, có
 *    lượt browser +213 / renderer +133, có lượt renderer nhả 172 khi thu hồi. Đổi
 *    sang physical footprint (`vmmap`, đúng đại lượng Chrome Task Manager dùng trên
 *    macOS) thì ba lượt cho browser +310MB / thu hồi −306MB, chênh dưới 0,5MB.
 *
 *    Bài học chung: một kết quả sạch từ một lượt chạy duy nhất không phải bằng chứng.
 *    Chạy lại ba lượt trước khi tin, và nếu ba lượt không giống nhau thì dụng cụ sai
 *    chứ không phải hiện tượng thất thường.
 */
// so sánh bằng đường dẫn đã giải mã: repo này nằm dưới thư mục có dấu cách và
// tiếng Việt, nên import.meta.url bị mã hoá phần trăm và so chuỗi thô sẽ trượt
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  if (process.argv.includes('--tu-kiem')) await tuKiem();
  else console.log('Dùng: node tools/do-chrome.mjs --tu-kiem\nHoặc import { moChrome } từ file này.');
}
