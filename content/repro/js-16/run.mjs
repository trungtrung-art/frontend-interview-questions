// Repro js-16: WeakRef và FinalizationRegistry không phải công cụ giải phóng tài nguyên.
// Mỗi kịch bản chạy trong một tiến trình Node con có --expose-gc để ép GC một cách có chủ đích.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const thuMuc = path.dirname(fileURLToPath(import.meta.url));
const fileKichBan = path.join(thuMuc, 'kich-ban.mjs');

function chay(ten) {
  const r = spawnSync(process.execPath, ['--expose-gc', fileKichBan, ten], {
    cwd: thuMuc,
    encoding: 'utf8',
    timeout: 20000,
  });
  if (r.status !== 0) {
    console.error(`✗ Kịch bản ${ten} thoát với mã ${r.status}: ${r.stderr}`);
    process.exit(1);
  }
  const dong = r.stdout.trim().split('\n').filter(Boolean).at(-1);
  return JSON.parse(dong);
}

const loi = [];
const kiem = (dieuKien, moTa) => { if (!dieuKien) loi.push(moTa); };

// 1
const k1 = chay('weakref-cung-job');
console.log(`[WeakRef, cùng job] ép gc() ngay sau khi bỏ tham chiếu mạnh: deref() còn trả object = ${k1.conTrongCungJob}; sau khi nhường event loop rồi gc(): còn = ${k1.conSauKhiNhuong}`);
kiem(k1.conTrongCungJob === true, 'WeakRef vừa tạo phải giữ target tới hết job hiện tại');
kiem(k1.conSauKhiNhuong === false, 'Sau khi job kết thúc và ép GC, target lẽ ra đã bị thu gom');

// 2
const k2 = chay('callback-khong-dong-bo');
console.log(`[FinalizationRegistry] số lần callback chạy ngay sau gc(): ${k2.goiNgaySauGc}; sau khi nhường event loop: ${k2.goiSauKhiNhuong}`);
kiem(k2.goiNgaySauGc === 0, 'Callback dọn dẹp không được chạy đồng bộ ngay sau gc()');
kiem(k2.goiSauKhiNhuong === 1, 'Trên V8 của Node, callback lẽ ra chạy sau khi nhường event loop (đây là hành vi của engine, không phải bảo đảm của spec)');

// 3
const k3 = chay('thoat-ngay');
console.log(`[thoát ngay sau gc()] số lần callback "đóng kết nối" đã chạy: ${k3.goiKhiThoat}`);
kiem(k3.goiKhiThoat === 0, 'Tiến trình thoát ngay sau gc() thì callback không kịp chạy');

// 4
const k4 = chay('khong-gc');
console.log(`[không có GC] đăng ký ${k4.daDangKy} "kết nối", chương trình kết thúc tự nhiên: callback đã chạy ${k4.goiKhiThoat} lần`);
kiem(k4.goiKhiThoat === 0, 'Không có GC thì không callback nào chạy');

// 5
const k5 = chay('held-value-giu-target');
console.log(`[held value trỏ tới target] sau nhiều lần ép GC: target còn sống = ${k5.targetConSong}, callback chạy ${k5.goi} lần`);
kiem(k5.targetConSong === true, 'Held value trỏ tới target thì registry giữ target sống');
kiem(k5.goi === 0, 'Target không bị thu gom thì callback không chạy');

// 6
const k6 = chay('cache-weakref');
console.log(`[cache WeakRef] ${k6.tong} ảnh: trúng ${k6.trungKhongGc}/${k6.tong} khi chưa có GC, trúng ${k6.trungSauGc}/${k6.tong} sau một lần GC; Map vẫn còn ${k6.soMucTrongMap} mục`);
kiem(k6.trungKhongGc === k6.tong, 'Chưa có GC thì mọi lần đọc lại đều trúng');
kiem(k6.trungSauGc === 0, 'Sau GC, mọi ảnh không ai giữ đã mất khỏi cache');
kiem(k6.soMucTrongMap === k6.tong, 'Map vẫn giữ các WeakRef rỗng nếu không tự dọn');

// 7
const k7 = chay('lru-theo-byte');
console.log(`[LRU 16 MiB] nạp 6 ảnh 4 MiB (đọc lại g0 giữa chừng): close() ${k7.closeSauKhiNap} lần, còn lại ${k7.conLai.join(', ')} = ${k7.tongMiB} MiB; sau clear(): close() tổng ${k7.closeSauKhiClear} lần`);
kiem(k7.closeSauKhiNap === 2, 'LRU phải close() đúng 2 ảnh bị đẩy ra');
kiem(JSON.stringify(k7.conLai) === JSON.stringify(['g3.png', 'g0.png', 'g4.png', 'g5.png']), 'g0 vừa được đọc lại phải được giữ, g1 và g2 bị đẩy ra');
kiem(k7.tongMiB <= 16, 'Tổng byte phải không vượt giới hạn');
kiem(k7.closeSauKhiClear === 6, 'clear() phải close() mọi ảnh còn lại');

// 8
const k8 = chay('goi-song-song');
console.log(`[2 lời gọi song song cùng url] bản đề xuất mở ${k8.kenhDeXuat} kênh; gộp Promise đang chạy: mở ${k8.kenhGop} kênh, cùng một ảnh = ${k8.cungMotAnh}`);
kiem(k8.kenhDeXuat === 2, 'Kiểm cache trước await thì hai lời gọi song song cùng trượt và mở 2 kênh');
kiem(k8.kenhGop === 1 && k8.cungMotAnh === true, 'Gộp Promise đang chạy thì chỉ mở 1 kênh và hai lời gọi nhận cùng một ảnh');

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log('✓ Repro js-16 đạt kỳ vọng: callback dọn dẹp không đồng bộ, không chạy khi thoát hay khi không có GC, còn LRU theo byte giải phóng tường minh và tất định');
