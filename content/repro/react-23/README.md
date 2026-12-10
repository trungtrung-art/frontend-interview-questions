# Repro react-23: fetch trong effect rồi chép vào store, so với một lớp cache server state

## Mục đích

Đo, bằng component thật (React 19, `react-dom/client` trên DOM của `jsdom`, dùng `act`) và một server giả trong bộ nhớ có đếm request, hai cách giữ dữ liệu từ API:

- `effect-store`: mỗi component fetch trong `useEffect` rồi chép kết quả vào một store toàn cục theo lát riêng (`list` cho danh sách, `detail` cho chi tiết). Component giữ cờ `loading` cục bộ. Khi sửa tên, code chỉ cập nhật lát `detail` bằng object server trả về.
- `query-cache`: một cache tự viết khoảng 60 dòng, giữ dữ liệu theo key (`['products', 'list']`, `['products', 'detail', 1]`), khử trùng request cùng key đang bay, có `staleTime`, hiện dữ liệu cũ trong cache rồi làm mới nền khi đã stale (stale-while-revalidate), và sau khi sửa thì invalidate mọi query có tiền tố `['products']`.

Màn hình có ba component: `ProductList`, `ProductDetail` và `ProductMini` (một widget khác cũng hiển thị sản phẩm 1). Kịch bản: mở trang, sửa tên sản phẩm 1, rời trang rồi quay lại khi còn trong `staleTime`, người khác đổi tên sản phẩm 2 ở server, rời trang rồi quay lại khi đã hết `staleTime`. Thêm một lần mở trang riêng bọc trong `<StrictMode>` (bản React development) để đếm request khi effect bị chạy thêm một lần. Đồng hồ là biến do repro điều khiển (đơn vị ảo), không đọc giờ máy.

Cache tự viết chỉ để minh họa các việc một lớp cache server state phải làm. Nó không có retry, hủy request, dọn bộ nhớ hay xử lý lỗi, nên không dùng làm code production.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-23 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `effect-store`: mở trang gửi 1 request danh sách và 2 request chi tiết cho cùng sản phẩm (không khử trùng). Sau khi sửa, chi tiết và mini hiện tên mới nhưng danh sách vẫn là tên cũ (hai màn hình lệch nhau). Mỗi lần quay lại, lần render đầu là "Đang tải" và tải lại từ đầu (1 danh sách, 2 chi tiết).
- `query-cache`: mở trang gửi 1 request danh sách và 1 request chi tiết. Sau khi sửa, invalidate theo tiền tố làm cả ba component hiện tên mới, mỗi key đang được xem tải lại đúng 1 lần. Quay lại khi còn trong `staleTime`: lần render đầu đã có dữ liệu, 0 request mới. Quay lại khi hết `staleTime`: lần render đầu vẫn là dữ liệu cũ trong cache, sau đó làm mới nền (1 request mỗi key) và hiện tên mới do người khác sửa.
- Mở trang trong `<StrictMode>`: `effect-store` gửi gấp đôi (2 danh sách, 4 chi tiết) vì effect chạy thêm một lần; `query-cache` vẫn 1 danh sách, 1 chi tiết vì lần chạy thứ hai dùng lại request cùng key đang bay.
- Dòng cuối là `✓ Repro react-23 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[effect-store] mở trang      -> request danh sách 1, request chi tiết 2
[effect-store] sau khi sửa   -> danh sách "Áo khoác, Giày chạy" | chi tiết "Áo khoác mới" | mini "Áo khoác mới" | tổng request danh sách 1, chi tiết 2
[effect-store] quay lại (còn trong staleTime) -> lần render đầu "Đang tải", request mới: danh sách 1, chi tiết 2
[effect-store] quay lại (hết staleTime)       -> lần render đầu "Đang tải", sau cùng "Áo khoác mới, Giày chạy bản 2", request mới: danh sách 1, chi tiết 2
[query-cache] mở trang      -> request danh sách 1, request chi tiết 1
[query-cache] sau khi sửa   -> danh sách "Áo khoác mới, Giày chạy" | chi tiết "Áo khoác mới" | mini "Áo khoác mới" | tổng request danh sách 2, chi tiết 2
[query-cache] quay lại (còn trong staleTime) -> lần render đầu "Áo khoác mới, Giày chạy", request mới: danh sách 0, chi tiết 0
[query-cache] quay lại (hết staleTime)       -> lần render đầu "Áo khoác mới, Giày chạy", sau cùng "Áo khoác mới, Giày chạy bản 2", request mới: danh sách 1, chi tiết 1
[effect-store] mở trang trong StrictMode -> request danh sách 2, request chi tiết 4
[query-cache] mở trang trong StrictMode -> request danh sách 1, request chi tiết 1
✓ Repro react-23 đạt kỳ vọng: fetch trong effect rồi chép vào store không khử trùng, quay lại phải tải lại từ đầu và hai màn hình lệch nhau sau khi sửa; cache theo key khử trùng request, hiện ngay dữ liệu cache khi quay lại, làm mới nền khi hết staleTime và invalidate theo tiền tố làm mọi màn hình khớp; trong StrictMode effect-store gửi gấp đôi còn query-cache vẫn 1 request mỗi key
```

Khi sửa tạm cache cho bỏ dòng khử trùng (`if (e.promise) return e.promise;`), repro in `✗ query-cache: hai component cùng key phải dùng chung 1 request, thấy 2` (cùng ba dòng `✗` khác, trong đó có dòng StrictMode thấy 2 và 4) và thoát 1.
