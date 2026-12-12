# Repro js-14: Map cache cấp module của server render phình theo query string

## Mục đích

Giả lập một server render giữ HTML đã render trong một `Map` khai báo ở cấp module, key là URL đầy đủ kèm query string, rồi kiểm tra năm điều:

1. **Map không giới hạn phình theo số URL khác nhau.** 3000 request vào 30 trang, mỗi request có `utm_id` khác nhau: cache không trúng lần nào, `cache.size` bằng 3000, `heapUsed` sau GC (gọi `gc()` qua `v8.setFlagsFromString('--expose-gc')`) tăng hơn 8 MB (mỗi trang khoảng 4 KB).
2. **Heap snapshot xác nhận nghi phạm.** Gọi `v8.writeHeapSnapshot()`, đọc file `.heapsnapshot` (JSON) bằng chính script: đếm số chuỗi HTML đã render còn sống, lần ngược retainer từ một chuỗi tới object `Map`, và xem ai giữ `Map` đó (cạnh `context` mang tên biến cấp module `naiveCache`). Đồng thời kiểm tra lời gọi là đồng bộ: một `setTimeout(0)` hẹn ngay trước đó chỉ chạy sau khi `writeHeapSnapshot()` trả về.
3. **Hai cách sửa có trần.** (a) Chuẩn hóa key: chỉ giữ tham số đổi nội dung (`page`, `sort`), sắp xếp bằng `URLSearchParams.sort()`: còn đúng 30 entry. (b) LRU tối giản dựa trên thứ tự chèn của `Map`, `max` 200, cố tình dùng key chưa chuẩn hóa: giữ đúng 200 entry, heap tăng dưới một phần tư so với (1), giữ lại key vừa được đọc. Snapshot sau khi sửa chỉ còn khoảng 231 chuỗi HTML.
4. **Bẫy "thêm TTL".** TTL chỉ kiểm khi đọc (giống cách `lru-cache` mặc định không chủ động dọn mục hết hạn): sau 10 lần TTL (đồng hồ giả, không phụ thuộc thời gian máy) cả 3000 entry hết hạn vẫn nằm trong Map; đọc lại một key thì chỉ key đó bị xóa.
5. **Rò rỉ dữ liệu giữa các request.** Cache HTML có tên người dùng lấy từ cookie, key chỉ là URL: user thứ hai nhận HTML có tên user thứ nhất. Bản sửa chỉ cache phần công khai và ghép phần cá nhân theo từng request.

`run.mjs` tự kiểm tra: đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. File snapshot ghi vào một thư mục tạm của hệ điều hành và bị xóa khi chạy xong.

## Lệnh chạy

```bash
cd content/repro/js-14 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Không cần mạng, không cần cờ dòng lệnh. Chạy khoảng 1–2 giây.

## Kết quả kỳ vọng

- Phần 1: `cache.size=3000`, trúng 0 lần, `heapUsed` sau GC tăng hơn 8 MB.
- Phần 2: `setTimeout(0)` chạy sau khi snapshot xong (`true`); snapshot có ít nhất 3000 chuỗi HTML; retainer đi `string ← array ← object "Map"`, và `Map` được giữ bởi cạnh `context "naiveCache"`.
- Phần 3: key chuẩn hóa còn 30 entry; LRU giữ đúng 200 entry; snapshot sau khi sửa còn khoảng 231 chuỗi HTML.
- Phần 4: 3000 entry hết hạn vẫn nằm trong Map.
- Phần 5: bản cache theo URL trả "Xin chào An" cho user Bình; bản sửa trả đúng tên.
- Dòng cuối bắt đầu bằng `✓ Repro js-14 đạt kỳ vọng`, mã thoát 0.

Đã kiểm thêm: sửa tạm LRU cho không bao giờ loại entry (`if (this.map.size > this.max)` thành `if (false)`) thì repro in ba dòng `✗` (LRU giữ 3000 entry, heap không giảm, snapshot còn 3033 chuỗi HTML) và thoát 1.

## Output mẫu

Node 22.15.1, Windows 11 (số ms và MB dao động giữa các lần chạy):

```text
[1. Map theo URL đầy đủ] 3000 request trên 30 trang: cache.size=3000, trúng 0 lần, heapUsed sau GC tăng 12.3 MB
[2. heap snapshot] writeHeapSnapshot mất 238 ms (đồng bộ: setTimeout(0) hẹn trước chỉ chạy sau khi xong = true); heapUsed 16.5 MB, file 9.4 MB, 74467 node
   chuỗi HTML đã render còn trong heap: 3001 (self size 11.9 MB)
   retainer của một trang: string "<!doctype html><!--ssr-p" ← array "" ← object "Map"
   Map đó được giữ bởi: context "naiveCache" của object "system / Context"
[3a. key chuẩn hóa] cache.size=30, trúng 2970/3000
[3b. LRU max 200, key không chuẩn hóa] cache.size=200, loại 2800 entry, heapUsed sau GC tăng 0.8 MB
   heap snapshot sau khi sửa: còn 232 chuỗi HTML (Map cũ đã clear, LRU giữ 200, cache chuẩn hóa giữ 30)
[4. bẫy TTL không giới hạn] sau 10×TTL: cache.size=3000, trong đó 3000 entry đã hết hạn vẫn bị Map giữ
[5. rò rỉ giữa request] cache theo URL: user Bình nhận "Xin chào An"; chỉ cache phần công khai: user Bình nhận "Xin chào Bình"
✓ Repro js-14 đạt kỳ vọng: Map theo URL đầy đủ phình theo số query khác nhau, heap snapshot lần ra Map giữ HTML; key chuẩn hóa và LRU có trần, TTL đơn thuần thì không; cache HTML cá nhân hóa làm rò dữ liệu giữa user
```

Ghi chú: số chuỗi HTML trong snapshot lớn hơn số entry một chút (3001, 232) vì còn chuỗi vừa render nằm trong biến tạm.
