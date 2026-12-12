// Chạy bởi run.mjs dưới dạng tiến trình con: node --expose-gc kich-ban.mjs <ten-kich-ban>
// Mỗi kịch bản in đúng một dòng JSON ra stdout.
if (typeof globalThis.gc !== 'function') {
  console.error('Cần chạy với --expose-gc');
  process.exit(2);
}

const nghi = (ms) => new Promise((r) => setTimeout(r, ms));

// Giả lập ảnh đã giải mã: giữ một buffer lớn và có close() tường minh như ImageBitmap.
class AnhGiaLap {
  static soLanClose = 0;
  constructor(url, bytes) {
    this.url = url;
    this.bytes = bytes;
    this.data = new Uint8Array(bytes);
    this.daDong = false;
  }
  close() {
    if (!this.daDong) {
      this.daDong = true;
      this.data = null;
      AnhGiaLap.soLanClose++;
    }
  }
}

// Ép GC rồi nhường event loop vài lần, tối đa `lan` vòng, dừng sớm khi dieuKien() đúng.
async function gcVaCho(dieuKien = () => false, lan = 40) {
  for (let i = 0; i < lan; i++) {
    // Nhường trước khi gc(): deref() ở lần kiểm trước giữ target tới hết job đó.
    await nghi(0);
    globalThis.gc();
    await nghi(5);
    if (dieuKien()) return i + 1;
  }
  return -1;
}

const kichBan = {
  // 1. WeakRef: trong cùng một job, target được giữ dù đã ép GC. Sau khi job kết thúc thì mới thu gom được.
  async 'weakref-cung-job'() {
    let anh = new AnhGiaLap('a.png', 1024 * 1024);
    const ref = new WeakRef(anh);
    anh = null;
    globalThis.gc();
    const conTrongCungJob = ref.deref() !== undefined;
    const soVong = await gcVaCho(() => ref.deref() === undefined);
    return { conTrongCungJob, conSauKhiNhuong: ref.deref() !== undefined, soVong };
  },

  // 2. FinalizationRegistry: callback không bao giờ chạy đồng bộ, kể cả ngay sau gc().
  async 'callback-khong-dong-bo'() {
    let goi = 0;
    const registry = new FinalizationRegistry(() => { goi++; });
    (function () {
      const anh = new AnhGiaLap('b.png', 1024 * 1024);
      registry.register(anh, 'b.png');
    })();
    await nghi(0); // kết thúc job đã register để target hết được giữ
    globalThis.gc();
    globalThis.gc();
    const goiNgaySauGc = goi;
    const soVong = await gcVaCho(() => goi > 0);
    return { goiNgaySauGc, goiSauKhiNhuong: goi, soVong, registryConSong: !!registry };
  },

  // 3. Tiến trình thoát ngay sau GC: callback (và việc "đóng kết nối" đặt trong đó) không chạy.
  async 'thoat-ngay'() {
    let goi = 0;
    const registry = new FinalizationRegistry(() => { goi++; });
    (function () {
      registry.register(new AnhGiaLap('c.png', 1024 * 1024), 'ket-noi-c');
    })();
    await nghi(0);
    globalThis.gc();
    globalThis.gc();
    process.stdout.write(JSON.stringify({ goiKhiThoat: goi }) + '\n');
    process.exit(0);
  },

  // 4. Không ép GC, chương trình tự kết thúc: callback không chạy lần nào.
  async 'khong-gc'() {
    let goi = 0;
    const registry = new FinalizationRegistry(() => { goi++; });
    for (let i = 0; i < 20; i++) {
      registry.register(new AnhGiaLap(`d${i}.png`, 1024), `ket-noi-${i}`);
    }
    process.on('exit', () => {
      process.stdout.write(JSON.stringify({ goiKhiThoat: goi, daDangKy: 20, registryConSong: !!registry }) + '\n');
    });
    return null; // in ở sự kiện exit
  },

  // 5. Held value trỏ ngược tới target: registry giữ held value mạnh, nên target không bao giờ được thu gom.
  async 'held-value-giu-target'() {
    let goi = 0;
    const registry = new FinalizationRegistry(() => { goi++; });
    let ref;
    (function () {
      const anh = new AnhGiaLap('e.png', 1024 * 1024);
      ref = new WeakRef(anh);
      registry.register(anh, { anh, ketNoi: 'ws-e' });
    })();
    await nghi(0);
    await gcVaCho(() => ref.deref() === undefined, 20);
    return { targetConSong: ref.deref() !== undefined, goi, registryConSong: !!registry };
  },

  // 6. Cache bằng WeakRef: tỉ lệ trúng phụ thuộc vào GC chứ không theo chính sách nào của bạn.
  async 'cache-weakref'() {
    const cache = new Map();
    const lay = (url) => {
      const anh = cache.get(url)?.deref();
      if (anh) return { anh, trung: true };
      const moi = new AnhGiaLap(url, 512 * 1024);
      cache.set(url, new WeakRef(moi));
      return { anh: moi, trung: false };
    };
    const urls = Array.from({ length: 10 }, (_, i) => `f${i}.png`);
    for (const u of urls) lay(u);
    await nghi(0);
    // Lần 2, không ép GC giữa chừng
    let trungKhongGc = 0;
    for (const u of urls) if (lay(u).trung) trungKhongGc++;
    // Lần 3, sau khi GC chạy
    await nghi(0);
    await gcVaCho(() => [...cache.values()].every((r) => r.deref() === undefined), 20);
    let trungSauGc = 0;
    for (const u of urls) if (lay(u).trung) trungSauGc++;
    return { tong: urls.length, trungKhongGc, trungSauGc, soMucTrongMap: cache.size };
  },

  // 7. Cách thay thế: LRU giới hạn theo byte, close() tường minh khi bị đẩy ra hoặc khi xóa cache.
  async 'lru-theo-byte'() {
    AnhGiaLap.soLanClose = 0;
    class LruAnh {
      constructor(gioiHanByte) { this.gioiHan = gioiHanByte; this.tong = 0; this.map = new Map(); }
      get(url) {
        const anh = this.map.get(url);
        if (!anh) return undefined;
        this.map.delete(url); // đưa về cuối: mới dùng gần nhất
        this.map.set(url, anh);
        return anh;
      }
      set(url, anh) {
        const cu = this.map.get(url);
        if (cu) { this.map.delete(url); this.tong -= cu.bytes; cu.close(); }
        this.map.set(url, anh);
        this.tong += anh.bytes;
        while (this.tong > this.gioiHan) {
          const [urlCu, anhCu] = this.map.entries().next().value; // đầu Map = cũ nhất
          this.map.delete(urlCu);
          this.tong -= anhCu.bytes;
          anhCu.close();
        }
      }
      clear() { for (const anh of this.map.values()) anh.close(); this.map.clear(); this.tong = 0; }
    }
    const MiB = 1024 * 1024;
    const lru = new LruAnh(16 * MiB);
    for (let i = 0; i < 4; i++) lru.set(`g${i}.png`, new AnhGiaLap(`g${i}.png`, 4 * MiB));
    lru.get('g0.png'); // g0 vừa được dùng, nên g1 là cũ nhất
    for (let i = 4; i < 6; i++) lru.set(`g${i}.png`, new AnhGiaLap(`g${i}.png`, 4 * MiB));
    const sauKhiNap = {
      closeSauKhiNap: AnhGiaLap.soLanClose,
      conLai: [...lru.map.keys()],
      tongMiB: lru.tong / MiB,
    };
    lru.clear();
    return { ...sauKhiNap, closeSauKhiClear: AnhGiaLap.soLanClose };
  },

  // 8. Hai lời gọi cùng url chạy song song: kiểm cache trước await thì cả hai cùng trượt và mở hai kênh.
  //    Lưu Promise đang chạy theo url thì lời gọi thứ hai dùng lại Promise đó, chỉ mở một kênh.
  async 'goi-song-song'() {
    const giaiMa = () => nghi(5).then(() => ({ bytes: 4 }));
    // Bản đề xuất: kiểm cache, mở kênh, rồi mới await giải mã.
    let kenhDeXuat = 0;
    const cacheDeXuat = new Map();
    async function layAnhDeXuat(url) {
      const coSan = cacheDeXuat.get(url)?.deref();
      if (coSan) return coSan;
      kenhDeXuat++; // moKenhChuThich(url)
      const bitmap = await giaiMa();
      cacheDeXuat.set(url, new WeakRef(bitmap));
      return bitmap;
    }
    await Promise.all([layAnhDeXuat('a.png'), layAnhDeXuat('a.png')]);
    // Bản sửa: gộp lời gọi đang chạy theo url.
    let kenhGop = 0;
    const dangTai = new Map();
    function layAnhGop(url) {
      let p = dangTai.get(url);
      if (!p) {
        kenhGop++;
        p = giaiMa().finally(() => dangTai.delete(url));
        dangTai.set(url, p);
      }
      return p;
    }
    const [x, y] = await Promise.all([layAnhGop('a.png'), layAnhGop('a.png')]);
    return { kenhDeXuat, kenhGop, cungMotAnh: x === y };
  },
};

const ten = process.argv[2];
const ketQua = await kichBan[ten]();
if (ketQua !== null && ketQua !== undefined) process.stdout.write(JSON.stringify(ketQua) + '\n');
