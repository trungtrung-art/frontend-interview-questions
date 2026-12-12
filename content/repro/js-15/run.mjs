// Repro js-15: Map giữ phần tử DOM đã gỡ, WeakMap thì không, và WeakMap không cứu được
// khi còn một đường giữ khác (listener trên window).
//
// Đếm đối tượng sống bằng v8.queryObjects(), API này chạy một lần full GC trước khi đếm
// (tài liệu Node: "in the heap after a full garbage collection"). Không cần cờ --expose-gc.
// DOM giả lập bằng jsdom (đã có trong package.json của repo).
import { queryObjects } from 'node:v8';
import { setImmediate as nextMacrotask } from 'node:timers/promises';
import { JSDOM } from 'jsdom';

const SO_TRANG = 5; // số lần "chuyển trang" trong SPA
const SO_NUT = 200; // số nút có tooltip trên mỗi trang
const KICH_THUOC_PHAN_TU = 2_500; // phần tử mảng trong metadata, để thấy rõ trên heapUsed

const loi = [];
const kiem = (dieuKien, thongBao) => {
  if (!dieuKien) loi.push(thongBao);
};

// Mỗi kịch bản dùng một class metadata riêng, để số đếm của kịch bản này không lẫn kịch bản khác.
function taoClassMetadata() {
  return class TooltipMeta {
    constructor(el, payload) {
      this.el = el; // value tham chiếu ngược lại key: WeakMap vẫn thả được (ephemeron)
      this.payload = payload;
    }
  };
}

// Thư viện tooltip, năm biến thể:
// - 'map'              : Map<Element, Meta>, không bao giờ xóa
// - 'weakmap'          : WeakMap<Element, Meta>
// - 'weakmap-listener' : WeakMap, nhưng gắn listener 'scroll' lên window mà không gỡ
// - 'weakmap-abort'    : như trên, nhưng listener gắn với AbortSignal của trang và abort khi gỡ trang
// - 'map-huy'          : Map, và gọi huy() (destroy) xóa entry khi gỡ trang (dọn tường minh)
function taoThuVienTooltip(kieu, window, Meta) {
  const store = kieu.startsWith('map') ? new Map() : new WeakMap();
  return {
    store,
    gan(el, payload, signal) {
      store.set(el, new Meta(el, payload));
      if (kieu === 'weakmap-listener' || kieu === 'weakmap-abort') {
        const capNhatViTri = () => store.get(el); // closure giữ el
        window.addEventListener('scroll', capNhatViTri, kieu === 'weakmap-abort' ? { signal } : undefined);
      }
    },
    huy(el) {
      store.delete(el);
    },
  };
}

async function chayKichBan(kieu) {
  const Meta = taoClassMetadata();
  const dom = new JSDOM('<!doctype html><body></body>');
  const { window } = dom;
  const { document } = window;
  const lib = taoThuVienTooltip(kieu, window, Meta);

  let trangHienTai = null; // { root, controller, nut }
  const moTrang = (soThuTu) => {
    const root = document.createElement('main');
    const controller = new window.AbortController(); // jsdom chỉ nhận AbortSignal của chính nó
    const nut = [];
    for (let i = 0; i < SO_NUT; i++) {
      const btn = document.createElement('button');
      btn.textContent = `trang ${soThuTu} nút ${i}`;
      root.append(btn);
      lib.gan(btn, new Array(KICH_THUOC_PHAN_TU).fill(soThuTu), controller.signal);
      nut.push(btn);
    }
    document.body.replaceChildren(root); // gỡ trang cũ khỏi DOM, gắn trang mới
    return { root, controller, nut };
  };
  const goTrang = (trang) => {
    if (kieu === 'weakmap-abort') trang.controller.abort();
    if (kieu === 'map-huy') for (const btn of trang.nut) lib.huy(btn);
  };

  for (let t = 0; t < SO_TRANG; t++) {
    if (trangHienTai) goTrang(trangHienTai);
    trangHienTai = moTrang(t);
  }

  // Code của trang không giữ phần tử nào ngoài trang đang hiển thị.
  trangHienTai = { nut: [] };
  await nextMacrotask();

  const metaSong = queryObjects(Meta); // full GC rồi đếm
  const heapUsedMB = process.memoryUsage().heapUsed / 1024 / 1024;
  const nutTrongDom = document.querySelectorAll('button').length;
  const size = lib.store instanceof Map ? lib.store.size : undefined;
  window.close();
  return { kieu, metaSong, nutTrongDom, size, heapUsedMB };
}

const inKetQua = (r, moTa) =>
  console.log(
    `[${moTa}] nút còn trong DOM: ${r.nutTrongDom}; metadata còn sống sau full GC: ${r.metaSong}` +
      (r.size !== undefined ? `; map.size: ${r.size}` : '; WeakMap không có size') +
      `; heapUsed ≈ ${r.heapUsedMB.toFixed(1)} MB`,
  );

const tong = SO_TRANG * SO_NUT;

const rMap = await chayKichBan('map');
inKetQua(rMap, `Map, ${SO_TRANG} lần chuyển trang × ${SO_NUT} nút`);
kiem(rMap.nutTrongDom === SO_NUT, `Map: kỳ vọng ${SO_NUT} nút trong DOM, thấy ${rMap.nutTrongDom}`);
kiem(rMap.metaSong === tong, `Map: kỳ vọng Map giữ cả ${tong} metadata (và phần tử đã gỡ), thấy ${rMap.metaSong}`);
kiem(rMap.size === tong, `Map: kỳ vọng size ${tong}, thấy ${rMap.size}`);

const rWeak = await chayKichBan('weakmap');
inKetQua(rWeak, 'WeakMap');
kiem(rWeak.metaSong === SO_NUT, `WeakMap: kỳ vọng chỉ còn ${SO_NUT} metadata của trang đang hiển thị, thấy ${rWeak.metaSong}`);

const rListener = await chayKichBan('weakmap-listener');
inKetQua(rListener, 'WeakMap + listener scroll trên window không gỡ');
kiem(
  rListener.metaSong === tong,
  `WeakMap + listener: kỳ vọng vẫn rò ${tong} metadata vì closure của listener giữ phần tử, thấy ${rListener.metaSong}`,
);

const rAbort = await chayKichBan('weakmap-abort');
inKetQua(rAbort, 'WeakMap + listener gắn AbortSignal, abort khi gỡ trang');
kiem(rAbort.metaSong === SO_NUT, `WeakMap + abort: kỳ vọng còn ${SO_NUT}, thấy ${rAbort.metaSong}`);

const rHuy = await chayKichBan('map-huy');
inKetQua(rHuy, 'Map + destroy() tường minh khi gỡ trang');
kiem(rHuy.metaSong === SO_NUT, `Map + destroy: kỳ vọng còn ${SO_NUT}, thấy ${rHuy.metaSong}`);
kiem(rHuy.size === SO_NUT, `Map + destroy: kỳ vọng size ${SO_NUT}, thấy ${rHuy.size}`);

// Giới hạn API của WeakMap.
const wm = new WeakMap();
const khongDuyetDuoc = !('size' in wm) && typeof wm.keys !== 'function' && typeof wm.clear !== 'function' && typeof wm[Symbol.iterator] !== 'function';
let loiKeyChuoi = null;
try {
  wm.set('tooltip-123', {});
} catch (e) {
  loiKeyChuoi = e.constructor.name;
}
console.log(
  `[giới hạn WeakMap] không có size, keys(), clear(), iterator: ${khongDuyetDuoc}; set với key là chuỗi ném: ${loiKeyChuoi}`,
);
kiem(khongDuyetDuoc, 'WeakMap: kỳ vọng không có size, keys(), clear() hay iterator');
kiem(loiKeyChuoi === 'TypeError', `WeakMap: kỳ vọng key chuỗi ném TypeError, thấy ${loiKeyChuoi}`);

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log(
  `✓ Repro js-15 đạt kỳ vọng: Map giữ ${tong} metadata của phần tử đã gỡ, WeakMap chỉ còn ${SO_NUT}; ` +
    'listener chưa gỡ vẫn làm rò dù đã dùng WeakMap; abort listener hoặc dọn tường minh thì hết rò',
);
