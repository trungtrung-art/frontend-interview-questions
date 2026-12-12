# Repro js-13: widget tạo lại mỗi lần đổi route mà dọn dẹp không đủ

## Mục đích

Cho thấy vì sao một widget không framework, tạo lại mỗi lần đổi route, làm rò listener, interval và kết nối, và so sánh các cách hủy. Mỗi widget gắn listener `scroll` và `resize` lên một `window` giả, chạy một `setInterval`, mở một socket giả nghe `message`. Mỗi widget giữ một "phần tử" có `ArrayBuffer` 1 MiB để mô phỏng một cây DOM lớn. Repro "đổi route" 20 lần: mỗi lần gọi hủy widget cũ (nếu có hàm hủy) rồi tạo widget mới.

- `window` giả là `EventTarget` thật của Node (có tùy chọn `signal` cho `addEventListener`). Số listener đếm bằng `getEventListeners` của `node:events`.
- Số interval còn chạy đếm bằng `process.getActiveResourcesInfo()` (đếm mục `Timeout`).
- Socket giả là một lớp kế thừa `EventTarget`. Tập `FakeSocket.open` đóng vai trình duyệt giữ socket đang mở: theo mục Garbage collection của WebSockets Standard, WebSocket ở trạng thái OPEN mà còn listener `message` thì không bị GC. Repro không mở kết nối mạng thật.
- Widget cũ có được GC thu hồi hay không thì kiểm bằng `WeakRef` sau khi gọi `gc()` (bật bằng `v8.setFlagsFromString('--expose-gc')`, không cần cờ dòng lệnh). Repro nhường vòng lặp trước khi GC vì `WeakRef` giữ đích tới hết job hiện tại.

Các kịch bản:

1. **Không hủy:** router chỉ bỏ tham chiếu tới widget.
2. **`destroy()` gỡ bằng `bind()` mới:** đăng ký `this.onScroll.bind(this)`, gỡ bằng một lời gọi `bind()` khác; có `clearInterval` và `socket.close()`.
3. **Một `AbortController` cho mỗi instance:** mọi listener nhận `{ signal }`, `clearInterval` và `socket.close()` được nối vào sự kiện `abort`; `destroy()` là `controller.abort()`.
   - **3b.** Như 3 nhưng quên nối `clearInterval` vào sự kiện `abort`.
4. **Controller dùng chung cấp module:** widget 1 và widget 2 dùng cùng một controller; hủy widget 1 rồi tạo widget 2.
5. **`fetch` đang chờ khi `destroy()`:** một server HTTP cục bộ (`127.0.0.1`, cổng ngẫu nhiên) giữ response tới khi repro đã gọi hủy, rồi mới trả `42`. So bốn cách: fetch không signal; fetch có `{ signal }`; fetch không signal nhưng kiểm `signal.aborted` sau `await`; signal gộp bằng `AbortSignal.any([route, widget])` và route bị hủy.
6. **Socket có handler `close` tự kết nối lại:** `destroy()` gọi `socket.close()`. So ba cách: handler không signal; handler đăng ký với `{ signal }`; handler kiểm `signal.aborted`. Socket giả bắn sự kiện `close` ở lượt sau (`setImmediate`), không bắn ngay trong `close()`, giống trình duyệt.

Ngoài ra repro bọc `setInterval`/`clearInterval` bằng một bộ đếm dùng được cả trên trình duyệt, và kiểm bộ đếm này khớp `process.getActiveResourcesInfo()` ở kịch bản 1 đến 3b.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-13
node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên. Không cần mạng (kịch bản 5 chỉ dùng server trên `127.0.0.1`), chạy dưới một giây, tất định (interval đặt chu kỳ một giờ nên không bao giờ thật sự bắn trong lúc chạy).

## Kết quả kỳ vọng

- **Không hủy:** 20 listener `scroll`, 20 listener `resize`, 20 interval, 20 socket mở; 0/19 widget cũ được thu hồi.
- **`bind()` mới:** interval và socket về 1, nhưng vẫn 20 listener mỗi loại; 0/19 widget cũ được thu hồi vì listener còn giữ closure.
- **`AbortController` mỗi instance:** 1 listener mỗi loại, 1 interval, 1 socket (của widget đang hiển thị); 19/19 widget cũ được thu hồi.
- **3b, quên `clearInterval`:** listener về 1 mỗi loại nhưng 20 interval vẫn chạy; 0/19 widget cũ được thu hồi.
- **Controller dùng chung:** widget 1 có 1 listener; sau khi hủy, widget 2 không đăng ký được listener nào và nhận 0 sự kiện `scroll`, không có lỗi nào được báo.
- **Bộ đếm bọc `setInterval`:** khớp số đếm của Node ở 4/4 kịch bản.
- **`fetch` đang chờ:** không signal thì ghi `"42"` vào widget cũ; có signal thì `AbortError`, không ghi; kiểm `signal.aborted` sau `await` thì không ghi; `AbortSignal.any` khi route hủy thì `AbortError`, không ghi.
- **Socket tự kết nối lại:** handler không signal để lại 1 socket mở (1 lần kết nối lại); handler có signal và handler kiểm `signal.aborted` đều để lại 0 socket mở.
- Dòng cuối là `✓ Repro js-13 đạt kỳ vọng…`, mã thoát 0.

Node in thêm `MaxListenersExceededWarning` ra stderr ở kịch bản 1 và 2 khi một `EventTarget` có hơn 10 listener cùng loại. Đó là cảnh báo rò rỉ có sẵn của Node, không ảnh hưởng kết quả; trình duyệt không có cảnh báo tương tự.

## Output mẫu

Node 22.15.1, Windows 11:

```text
(node:1628) MaxListenersExceededWarning: Possible EventTarget memory leak detected. 11 scroll listeners added to EventTarget. MaxListeners is 10. Use events.setMaxListeners() to increase limit
(Use `node --trace-warnings ...` to show where the warning was created)
[không hủy] listener scroll=20, resize=20; interval còn chạy=20; socket còn mở=20; widget cũ được GC thu hồi 0/19
(node:1628) MaxListenersExceededWarning: Possible EventTarget memory leak detected. 11 scroll listeners added to EventTarget. MaxListeners is 10. Use events.setMaxListeners() to increase limit
[destroy với bind()] listener scroll=20, resize=20; interval còn chạy=1; socket còn mở=1; widget cũ được GC thu hồi 0/19
[AbortController mỗi instance] listener scroll=1, resize=1; interval còn chạy=1; socket còn mở=1; widget cũ được GC thu hồi 19/19
[AbortController, quên clearInterval] listener scroll=1, resize=1; interval còn chạy=20; socket còn mở=1; widget cũ được GC thu hồi 0/19
[controller dùng chung] widget 1: 1 listener scroll; sau khi hủy và tạo widget 2: 0 listener, widget 2 nhận 0 sự kiện scroll; signal.aborted=true
[bọc setInterval/clearInterval] khớp process.getActiveResourcesInfo ở 4/4 kịch bản
[fetch đang chờ khi destroy()] không signal: ghi "42" vào widget cũ; fetch có signal: không ghi (AbortError); kiểm signal.aborted sau await: không ghi; AbortSignal.any khi route hủy: không ghi (AbortError)
[socket tự kết nối lại khi close] handler không signal: 1 socket mở, 1 lần kết nối lại; handler có signal: 0 socket mở, 0 lần kết nối lại; handler kiểm signal.aborted: 0 socket mở, 0 lần kết nối lại
✓ Repro js-13 đạt kỳ vọng: chỉ một AbortController riêng cho mỗi instance, nối thêm clearInterval và socket.close vào sự kiện abort, mới gỡ hết tài nguyên và để GC thu hồi widget cũ
```
