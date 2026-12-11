# Repro js-03: process.nextTick đệ quy làm đói I/O

## Mục đích

Cho thấy xử lý một hàng đợi nội bộ bằng `process.nextTick` gọi lại chính nó sau mỗi phần tử sẽ chặn mọi I/O, kể cả request `/health`, cho tới khi hết hàng đợi. Đổi sang `queueMicrotask` hay `await` một giá trị đã sẵn sàng (`await null`) trong vòng lặp **không** sửa được; nhường lượt bằng `setImmediate` (từng phần tử hoặc theo lô) thì event loop quay lại phase poll và trả lời request. Vòng `async` mà mỗi phần tử `await` một I/O thật thì cũng không làm đói `/health`.

Repro chạy một server HTTP thật trên `127.0.0.1` (cổng ngẫu nhiên), route nào cũng trả `ok` ngay. Trong cùng process có một hàng đợi 40.000 phần tử, mỗi phần tử là một vòng tính toán nhỏ đồng bộ. Với mỗi cách đi qua hàng đợi, repro:

1. Gửi một request `/health` trên kết nối keep-alive đã mở sẵn, rồi bắt đầu hàng đợi ngay trong cùng lượt đồng bộ.
2. Ghi lại lúc server xử lý `/health` thì hàng đợi đã xong bao nhiêu phần tử.
3. Đo độ trễ event loop lớn nhất và p99 bằng `perf_hooks.monitorEventLoopDelay({ resolution: 10 })`.

Sáu cách được so: `process.nextTick` đệ quy, `queueMicrotask` đệ quy, `async/await` mỗi phần tử (`await null`), `await` một I/O thật mỗi phần tử (`await fsp.stat(process.execPath)`), `setImmediate` mỗi phần tử, `setImmediate` theo lô 200 phần tử (đo thêm thời gian mỗi lô bằng `performance.now()`).

Hai nhánh phụ:

- Nối 200 bước bằng `setTimeout(next, 0)` so với `setImmediate(next)`, không có việc gì khác, đo thời gian chờ trung bình mỗi bước.
- Chạy `process.nextTick` đệ quy 40.000 phần tử bên trong một `worker_threads` Worker; worker xếp một I/O (`fs.stat`) ngay trước hàng đợi và ghi lại callback I/O chạy khi hàng đợi đã xong bao nhiêu phần tử, trong lúc luồng chính đo độ trễ event loop của chính nó.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-03 && node run.mjs
```

Hoặc `npm run repro` ở thư mục gốc (chạy mọi repro có `run.mjs`). Chỉ dùng module có sẵn của Node (`node:http`, `node:net`, `node:fs/promises`, `node:worker_threads`, `node:perf_hooks`), không cần mạng. Chạy khoảng 8 giây trên Windows (nhánh `await` I/O thật mất cỡ 2 giây, nhánh `setTimeout` cỡ 3 giây vì độ phân giải timer).

## Kết quả kỳ vọng

- **`process.nextTick`, `queueMicrotask`, `async/await` giá trị sẵn có:** `/health` chỉ được xử lý khi hàng đợi đã xong đủ 40000/40000 phần tử, và độ trễ event loop lớn nhất ít nhất bằng nửa thời gian chạy hàng đợi (thực tế gần bằng cả thời gian đó).
- **`setImmediate` mỗi phần tử, theo lô, và `await` I/O thật mỗi phần tử:** `/health` được xử lý khi hàng đợi chưa xong một nửa (thực tế sau 1 phần tử, hoặc sau lô đầu tiên 200 phần tử), và độ trễ event loop lớn nhất nhỏ hơn nửa thời gian chạy hàng đợi.
- **`setTimeout(next, 0)`:** mỗi bước chờ trung bình ít nhất 0,8 ms (delay được đặt thành 1 ms), và lâu hơn `setImmediate` ít nhất 5 lần.
- **Worker:** callback I/O của worker chỉ chạy khi hàng đợi trong worker đã xong đủ 40000/40000 phần tử, còn độ trễ event loop lớn nhất của luồng chính nhỏ hơn nửa thời gian hàng đợi trong worker.
- Repro còn kiểm hàng đợi `nextTick` chạy ít nhất 100 ms để phép đo có ý nghĩa.
- Dòng cuối là `✓ Repro js-03 đạt kỳ vọng…`, mã thoát 0.

Các ngưỡng chỉ so thứ tự và tỉ lệ (riêng `setTimeout` so với mức tối thiểu 1 ms có biên), không so thời gian tuyệt đối, nên máy chậm hay CI bận vẫn ra cùng kết luận.

## Output mẫu

Node 22.15.1, Windows 11 (số ms dao động giữa các lần chạy; hàng đợi mất 320–380 ms, `/health` ở nhánh `setImmediate` được trả lời sau 0,6–4,7 ms):

```text
[process.nextTick đệ quy] /health được xử lý khi hàng đợi đã xong 40000/40000 phần tử; client nhận trả lời sau 331.3 ms; hàng đợi xong sau 330.7 ms; độ trễ event loop lớn nhất 347.1 ms, p99 347.1 ms
[queueMicrotask đệ quy] /health được xử lý khi hàng đợi đã xong 40000/40000 phần tử; client nhận trả lời sau 326.8 ms; hàng đợi xong sau 326.2 ms; độ trễ event loop lớn nhất 341.3 ms, p99 341.3 ms
[async/await mỗi phần tử] /health được xử lý khi hàng đợi đã xong 40000/40000 phần tử; client nhận trả lời sau 329.4 ms; hàng đợi xong sau 328.9 ms; độ trễ event loop lớn nhất 344.7 ms, p99 344.7 ms
[await I/O thật mỗi phần tử] /health được xử lý khi hàng đợi đã xong 1/40000 phần tử; client nhận trả lời sau 1.3 ms; hàng đợi xong sau 2332.7 ms; độ trễ event loop lớn nhất 23.2 ms, p99 15.8 ms
[setImmediate mỗi phần tử] /health được xử lý khi hàng đợi đã xong 1/40000 phần tử; client nhận trả lời sau 0.6 ms; hàng đợi xong sau 366.1 ms; độ trễ event loop lớn nhất 15.9 ms, p99 15.9 ms
[setImmediate theo lô] /health được xử lý khi hàng đợi đã xong 200/40000 phần tử; client nhận trả lời sau 4.4 ms; hàng đợi xong sau 324.3 ms; độ trễ event loop lớn nhất 18.3 ms, p99 18.3 ms; một lô 200 phần tử chạy trung bình 1.61 ms, lâu nhất 2.51 ms
[setTimeout(next, 0) so với setImmediate(next)] nối 200 bước không có việc gì: setTimeout trung bình 15.34 ms mỗi bước, setImmediate 0.0021 ms mỗi bước
[process.nextTick đệ quy trong worker] callback I/O của worker chạy khi hàng đợi đã xong 40000/40000 phần tử; hàng đợi trong worker xong sau 346.6 ms; độ trễ event loop lớn nhất của luồng chính trong lúc đó 16.1 ms
✓ Repro js-03 đạt kỳ vọng: nextTick, queueMicrotask và await giá trị sẵn có đều chặn /health tới khi hết hàng đợi; setImmediate và await I/O thật thì không; setTimeout(next, 0) chậm hơn setImmediate mỗi bước; nextTick đệ quy trong worker chỉ làm đói I/O của worker
```

Đã thử sửa tạm nhánh `process.nextTick` thành `setImmediate`: repro in hai dòng `✗ process.nextTick đệ quy: …` và thoát 1. Đã thử sửa tạm nhánh `setTimeout(f, 0)` thành `setImmediate(f)`: repro in hai dòng `✗` về `setTimeout(next, 0)` và thoát 1.
