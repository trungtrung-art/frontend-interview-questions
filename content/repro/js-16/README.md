# Repro js-16: WeakRef và FinalizationRegistry không phải công cụ giải phóng tài nguyên

## Mục đích

Kiểm bằng số những điều câu js-16 dựa vào:

1. `WeakRef` vừa tạo giữ target tới hết job hiện tại, kể cả khi đã ép `gc()`; chỉ sau khi job kết thúc thì target mới bị thu gom.
2. Callback của `FinalizationRegistry` không chạy đồng bộ ngay sau `gc()`; trên V8 của Node nó chạy sau khi nhường event loop (đây là hành vi quan sát được của engine, không phải bảo đảm của spec).
3. Tiến trình thoát ngay sau `gc()` thì callback "đóng kết nối" không chạy lần nào.
4. Không có GC (20 "kết nối" đã đăng ký, chương trình kết thúc tự nhiên) thì callback không chạy lần nào.
5. Held value trỏ ngược tới target thì registry giữ target sống mãi, callback không bao giờ chạy.
6. Cache bằng `WeakRef`: tỉ lệ trúng do GC quyết định (10/10 khi chưa có GC, 0/10 sau một lần GC), và `Map` vẫn giữ các `WeakRef` rỗng nếu không tự dọn.
7. Cách thay thế: LRU giới hạn theo byte gọi `close()` tường minh khi đẩy ảnh ra và khi `clear()`, kết quả tất định.
8. Hai lời gọi `layAnh` cùng `url` chạy song song: bản đề xuất kiểm cache trước `await` nên cả hai cùng trượt và mở 2 kênh; lưu Promise đang chạy theo `url` thì chỉ mở 1 kênh và hai lời gọi nhận cùng một ảnh.

Ảnh đã giải mã được giả lập bằng class `AnhGiaLap` giữ một `Uint8Array` và có `close()` như `ImageBitmap`. Mỗi kịch bản chạy trong một tiến trình Node con với cờ `--expose-gc` để gọi `gc()` có chủ đích. `run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-16
node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Không cần mạng, không cần gói ngoài. Chạy khoảng một tới hai giây.

## Kết quả kỳ vọng

- Kịch bản 1: `deref()` còn trả object = `true` trong cùng job, `false` sau khi nhường event loop rồi `gc()`.
- Kịch bản 2: callback chạy 0 lần ngay sau `gc()`, 1 lần sau khi nhường event loop.
- Kịch bản 3 và 4: callback chạy 0 lần.
- Kịch bản 5: target còn sống = `true`, callback chạy 0 lần.
- Kịch bản 6: trúng 10/10 khi chưa có GC, 0/10 sau GC, `Map` còn 10 mục.
- Kịch bản 7: `close()` 2 lần sau khi nạp, còn lại `g3, g0, g4, g5` = 16 MiB, sau `clear()` tổng 6 lần.
- Kịch bản 8: bản đề xuất mở 2 kênh, bản gộp Promise mở 1 kênh, cùng một ảnh = `true`.
- Dòng cuối là `✓ Repro js-16 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11 (chạy lại ở vòng sửa ngày 2026-12-11 sau khi thêm kịch bản 8):

```text
[WeakRef, cùng job] ép gc() ngay sau khi bỏ tham chiếu mạnh: deref() còn trả object = true; sau khi nhường event loop rồi gc(): còn = false
[FinalizationRegistry] số lần callback chạy ngay sau gc(): 0; sau khi nhường event loop: 1
[thoát ngay sau gc()] số lần callback "đóng kết nối" đã chạy: 0
[không có GC] đăng ký 20 "kết nối", chương trình kết thúc tự nhiên: callback đã chạy 0 lần
[held value trỏ tới target] sau nhiều lần ép GC: target còn sống = true, callback chạy 0 lần
[cache WeakRef] 10 ảnh: trúng 10/10 khi chưa có GC, trúng 0/10 sau một lần GC; Map vẫn còn 10 mục
[LRU 16 MiB] nạp 6 ảnh 4 MiB (đọc lại g0 giữa chừng): close() 2 lần, còn lại g3.png, g0.png, g4.png, g5.png = 16 MiB; sau clear(): close() tổng 6 lần
[2 lời gọi song song cùng url] bản đề xuất mở 2 kênh; gộp Promise đang chạy: mở 1 kênh, cùng một ảnh = true
✓ Repro js-16 đạt kỳ vọng: callback dọn dẹp không đồng bộ, không chạy khi thoát hay khi không có GC, còn LRU theo byte giải phóng tường minh và tất định
```
