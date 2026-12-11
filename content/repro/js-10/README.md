# Repro js-10: timeout bằng Promise.race so với AbortSignal.timeout và AbortSignal.any

## Mục đích

Cho thấy timeout viết bằng `Promise.race` + `setTimeout` không hủy gì cả, và so sánh với cách truyền một signal gộp (`AbortSignal.any([signalNguoiDung, AbortSignal.timeout(ms)])`) xuyên qua các tầng.

Repro chạy một server HTTP thật trên `127.0.0.1`. Route `/slow` làm việc trong một khoảng thời gian rồi mới trả lời, và nghe `res.on('close')`: nếu `writableEnded` còn `false` thì client đã bỏ đi, server hủy phần việc. Route `/flaky` luôn trả 503 để client thử lại. Client dùng `fetch` có sẵn của Node.

Tám kịch bản:

1. **`Promise.race`, hết giờ (50 ms, server cần 300 ms):** race reject với lỗi timeout tự tạo, nhưng server vẫn chạy hết việc và `fetch` vẫn tải xong body sau khi race đã reject.
2. **`Promise.race`, request thắng:** timer 150 ms không được xóa nên callback của nó vẫn chạy sau khi race đã resolve.
3. **Signal gộp, hết giờ:** `fetch` reject với `TimeoutError`, server thấy `'close'` sớm và hủy phần việc.
4. **Signal gộp, người dùng hủy ở 30 ms:** `fetch` reject với `AbortError`, server cũng hủy phần việc. Hàm phân loại trả `nguoi-dung` thay vì `timeout`.
5. **Hết giờ khi đang chờ backoff giữa hai lần thử:** `setTimeout` của `node:timers/promises` nhận cùng signal và bị cắt ngang ngay, nhưng lỗi nó ném có tên `AbortError` (lý do thật nằm ở `cause`, là `TimeoutError`). Phân loại theo `signal.reason` của signal gộp vẫn ra đúng `timeout`. Server chỉ nhận đúng 1 request, không có lần thử lại nào sau khi hết giờ.
6. **Listener trên signal sống lâu:** 20 lần gọi, mỗi lần thêm một listener `'abort'` lên signal của "trang". Không gỡ thì còn 20 listener (đếm bằng `events.getEventListeners`), gỡ trong `finally` thì còn 0, dùng `AbortSignal.any` thì không có listener nào gắn lên signal nguồn.
7. **Timer giữ event loop:** đếm số mục `'Timeout'` trong `process.getActiveResourcesInfo()`. Timer 5000 ms của `Promise.race` vẫn hiện thêm 1 mục sau khi race đã xong, `clearTimeout` đưa về 0, còn `AbortSignal.timeout(5000)` có gắn listener thì không thêm mục nào (trên Node 22.15.1).
8. **Timeout từng lần thử kết hợp hạn tổng:** mỗi lần thử dùng `AbortSignal.any([tong, AbortSignal.timeout(moiLanMs)])`, với `tong = AbortSignal.any([signalNguoiDung, AbortSignal.timeout(tongMs)])`. Khi lỗi, kiểm `tong.aborted` trước: đúng thì bỏ cuộc và phân loại theo `tong.reason`, không thì nếu chỉ signal của lần thử bị hủy thì thử lại. Server `/slow` cần 1000 ms. (a) Mỗi lần 80 ms, tổng 5000 ms, tối đa 3 lần: thử đủ 3 lần, phân loại `het-lan-thu`. (b) Mỗi lần 200 ms, tổng 300 ms: lần 1 hết giờ riêng nên thử lại, lần 2 bị hạn tổng cắt ngang, phân loại `timeout`, server nhận 2 request.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-10
node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên (có sẵn `fetch`, `AbortSignal.any`, `AbortSignal.timeout`). Không cần mạng: server nghe trên cổng ngẫu nhiên của `127.0.0.1`. Chạy khoảng một giây.

## Kết quả kỳ vọng

- Kịch bản 1: race reject với `timeout`; server `xong=true, hủy=false`; body về muộn 1 lần.
- Kịch bản 2: callback của timer chạy 1 lần sau khi race đã resolve.
- Kịch bản 3: lỗi gốc `TimeoutError`, phân loại `timeout`; server `xong=false, hủy=true`.
- Kịch bản 4: lỗi gốc `AbortError`, phân loại `nguoi-dung`; server `xong=false, hủy=true`.
- Kịch bản 5: lỗi gốc `AbortError` với `cause` là `TimeoutError`, phân loại `timeout`, server nhận 1 request, thời gian dưới 800 ms dù backoff là 1000 ms (các lần chạy thực tế khoảng 110 ms; ngưỡng để rộng cho máy chậm).
- Kịch bản 6: 20 / 0 / 0 listener.
- Kịch bản 7: 1 / 0 / 0 mục `'Timeout'` tăng thêm.
- Kịch bản 8: (a) `het-lan-thu`, 3 request; (b) `timeout`, 2 request. Các ngưỡng cách nhau ít nhất 100 ms để không phụ thuộc tốc độ máy.
- Dòng cuối là `✓ Repro js-10 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11 (các con số mili giây dao động vài ms giữa các lần chạy):

```text
[Promise.race, hết giờ] race reject sau 64 ms với "timeout"; server: xong=true, hủy=false; body vẫn về sau khi race đã xong: 1 lần
[Promise.race, request thắng] timer 150 ms vẫn chạy callback sau khi race đã resolve: 1 lần
[signal gộp, hết giờ] reject sau 66 ms, err.name gốc = TimeoutError, phân loại = timeout; server: xong=false, hủy=true
[signal gộp, người dùng hủy] err.name gốc = AbortError, phân loại = nguoi-dung; server: xong=false, hủy=true
[hết giờ khi đang backoff] reject sau 110 ms, err.name gốc = AbortError, cause của lỗi gốc = TimeoutError, phân loại theo signal.reason = timeout; server nhận 1 request
[signal sống lâu, 20 lần gọi] listener 'abort' còn lại: thêm mà không gỡ = 20, gỡ trong finally = 0, dùng AbortSignal.any = 0
[event loop] số 'Timeout' tăng thêm trong getActiveResourcesInfo(): sau Promise.race đã xong = 1, sau clearTimeout = 0, sau AbortSignal.timeout có listener = 0
[timeout từng lần + hạn tổng] mỗi lần 80 ms, tổng 5000 ms: phân loại = het-lan-thu, server nhận 3 request; mỗi lần 200 ms, tổng 300 ms: phân loại = timeout, server nhận 2 request
✓ Repro js-10 đạt kỳ vọng: Promise.race không hủy gì, signal gộp hủy tới server và phân biệt được hết giờ với người dùng hủy
```
