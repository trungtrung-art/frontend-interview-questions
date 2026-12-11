# Repro js-04: regex và JSON.parse chặn event loop của server Node

## Mục đích

Cho thấy một hàm đồng bộ chạy lâu trên event loop làm **mọi** request khác của process phải chờ, và cách đo, cách sửa:

1. **Regex lồng lượng từ.** `^([a-zA-Z0-9]+\s?)*$` (kiểm tra "tên hiển thị") chạy theo hàm mũ khi input gần khớp nhưng hỏng ở cuối (`"a".repeat(n) + "!"`). Repro đo n=20 và n=24, kiểm tra thời gian tăng ít nhất 4 lần (lý thuyết khoảng 16 lần). Bản viết lại `^(?:[a-zA-Z0-9]+(?:\s[a-zA-Z0-9]+)*\s?)?$` cho cùng kết quả trên các ca thử và xử lý input 200.000 ký tự nhanh hơn bản lồng với 24 ký tự.
2. **Server HTTP thật.** Server chạy trong một thread riêng (có event loop riêng) để client ở main thread đo được từ bên ngoài. Server dùng `monitorEventLoopDelay` của `node:perf_hooks` để ghi event loop delay.
   - Chế độ `main`: regex chạy ngay trên event loop của server. Request `/health` gửi 30 ms sau request độc phải chờ gần hết thời gian chặn, histogram ghi delay max tương ứng.
   - Chế độ `worker`: regex chạy trong `worker_threads` với hạn 100 ms, quá hạn thì `worker.terminate()`. Request độc trả 422 `timeout`, `/health` gần như không phải chờ. Repro tạo một worker cho mỗi request cho gọn; production nên dùng pool.
3. **JSON.parse lớn.** Parse một chuỗi JSON khoảng 18 MB trên main thread, histogram ghi delay max ít nhất bằng nửa thời gian parse.
4. **Chi phí tạo lại worker.** Worker đã `terminate()` thì pool phải tạo worker mới. Repro đo thời gian từ `new Worker()` tới khi nhận message đầu tiên (trung vị 7 lần) và so với một lần chạy regex đã sửa trên tên thường.

Mọi ngưỡng là tỉ lệ có biên rộng (so với thời gian chặn đo ngay trên máy chạy), không phụ thuộc tốc độ máy. `run.mjs` tự kiểm tra: đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

Ghi chú: server làm nóng regex trong thread của nó trước khi đo, vì trên máy viết repro lần chạy đầu tiên của regex trong một thread mới chậm hơn nhiều so với các lần sau.

## Lệnh chạy

```bash
cd content/repro/js-04 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Không cần mạng: server nghe trên cổng ngẫu nhiên của `127.0.0.1`. Chạy khoảng 4–5 giây.

## Kết quả kỳ vọng

- Regex lồng lượng từ: n=24 chậm hơn n=20 ít nhất 4 lần; bản viết lại cho cùng kết quả và nhanh hơn hẳn.
- Chế độ `main`: `/validate` trả 422 `invalid`; `/health` chờ ít nhất nửa thời gian chặn; event loop delay max của server ít nhất nửa thời gian chặn.
- Chế độ `worker`: `/validate` trả 422 `timeout` sớm nhờ hạn giờ; `/health` và delay max đều dưới một phần tư so với chế độ `main`.
- JSON.parse: delay max ít nhất nửa thời gian parse.
- Tạo worker mới tốn hơn 100 lần một lần chạy regex đã sửa.
- Dòng cuối là `✓ Repro js-04 đạt kỳ vọng…`, mã thoát 0.

Đã kiểm thêm: sửa tạm server cho chạy regex đã viết lại (`SAFE`) ở chế độ `main` thì repro in các dòng `✗` và thoát 1; sửa tạm ngưỡng của phần 4 cho không thể đạt thì repro in `✗ Tạo worker …` và thoát 1.

## Output mẫu

Node 22.15.1, Windows 11 (các số ms dao động giữa các lần chạy):

```text
[regex] lồng lượng từ: n=20 mất 5.8 ms, n=24 mất 92.9 ms (x16.1 khi thêm 4 ký tự)
[regex] bản viết lại: n=27 mất 0.00 ms, n=200000 mất 0.55 ms
[regex] một lần test() với n=27 trên main thread: 744 ms
[server, regex trên event loop] /validate trả 422 invalid sau 745 ms; /health chờ 715 ms; event loop delay max của server 746 ms
[server, regex trên worker] /validate trả 422 timeout sau 109 ms; /health chờ 2 ms; event loop delay max của server 16 ms
[json] JSON.parse 18.6 MB mất 153 ms; event loop delay max 169 ms
[worker] tạo một worker mới tới khi nhận message đầu: trung vị 22.4 ms (7 lần); một lần SAFE.test() trên tên thường: 0.001 ms
✓ Repro js-04 đạt kỳ vọng: regex lồng lượng từ và JSON.parse lớn chặn event loop; đưa regex sang worker có hạn giờ thì /health không phải chờ
```
