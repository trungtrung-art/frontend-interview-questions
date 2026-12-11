# Repro js-02: parse dữ liệu lớn làm nút Hủy "chết"

## Mục đích

Cho thấy bằng chạy thật, trên Node `worker_threads` (postMessage của nó tương thích với thuật toán structured clone của HTML, cùng mô hình với Web Worker), các điểm mà câu js-02 dựa vào:

1. Bọc vòng lặp parse trong `async function` không làm nó nhường lượt: "nút Hủy" (một task `setTimeout(0)` đăng ký **trước** khi parse) chỉ chạy sau khi đủ 300 000 dòng xong.
2. "Nhường" bằng `await Promise.resolve()` giữa các lát cũng không giúp gì, vì đó là microtask: task Hủy vẫn phải chờ.
3. Nhường bằng một **task** mới (`await new Promise(r => setTimeout(r, 0))`, vai trò như `scheduler.yield()` trong trình duyệt) sau mỗi lát 5 000 dòng: task Hủy chạy ngay sau lát đầu và vòng lặp dừng ở 5 000 dòng.
4. Chuyển sang worker nhưng vẫn viết vòng lặp đồng bộ: message `{type: 'cancel'}` gửi vào worker chỉ được đọc sau khi vòng lặp xong, nên hủy bằng message cũng phải có điểm nhường bên trong worker.
5. Worker kiểm một cờ trong `SharedArrayBuffer` mỗi 1 000 dòng: trong lúc worker bận, main thread vẫn chạy được timer của nó, bật cờ, và worker dừng sớm.
6. `worker.terminate()` dừng được cả worker đang chạy vòng lặp vô hạn không kiểm gì.
7. `postMessage(buf)` sao chép (hai bên đều có 8 MiB), còn `postMessage(buf, [buf])` chuyển quyền sở hữu (bên gửi còn `byteLength` 0).
8. `structuredClone` một object chứa hàm ném `DataCloneError`, nên không gửi callback `onProgress` sang worker được.
9. Khối byte cắt đôi một ký tự UTF-8 nhiều byte (`à` trong `Hà Nội`): giải mã riêng từng khối bằng `TextDecoder` ra ký tự thay thế U+FFFD, còn một `TextDecoder` dùng `{ stream: true }` cho tới khối cuối thì khớp chuỗi gốc.

Repro không đo thời gian khung hình hay vẽ giao diện (Node không có trình duyệt). Phần "trình duyệt chỉ vẽ lại giữa các task" dựa vào nguồn MDN và web.dev dẫn trong câu hỏi.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-02 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Không cần mạng, không cần gói ngoài. `run.mjs` tìm `worker.mjs` theo `import.meta.url` nên chạy từ thư mục nào cũng được.

## Kết quả kỳ vọng

- Thí nghiệm 1 và 2: `kết quả=xong`, Hủy chạy khi đã xử lý 300000 dòng.
- Thí nghiệm 3: `kết quả=huy`, Hủy chạy khi đã xử lý đúng 5000 dòng.
- Thí nghiệm 4: worker đọc được `cancel` khi đã xử lý 300000/300000 dòng.
- Thí nghiệm 5: timer của main đã chạy, worker dừng trước trần 2 000 000 000 dòng (số dòng dừng thay đổi theo máy).
- Thí nghiệm 6: worker thoát (Node trả exit code 1 khi bị terminate).
- Thí nghiệm 7: sao chép thì bên gửi còn 8388608 byte, transfer thì bên gửi còn 0 byte.
- Thí nghiệm 8: `DataCloneError`.
- Thí nghiệm 9: giải mã riêng từng khối có U+FFFD là `true`, `stream: true` khớp chuỗi gốc là `true`.
- Dòng cuối là `✓ Repro js-02 đạt kỳ vọng…`, mã thoát 0.

Các kiểm tra dựa vào **thứ tự** sự kiện, không dựa vào ngưỡng thời gian, nên tất định. Riêng thí nghiệm 5 và 6 có bộ chặn 30 và 10 giây chỉ để không treo khi sai.

Đã thử làm sai tạm (bỏ danh sách transfer, đổi cách nhường ở thí nghiệm 3 thành microtask): repro in hai dòng `✗` và thoát 1. Ở vòng sửa, đã thử bỏ `{ stream: true }` ở thí nghiệm 9: repro in `✗ TextDecoder stream: true: kỳ vọng khớp chuỗi gốc` và thoát 1.

## Output mẫu

Node 22.15.1, Windows 11:

```text
[async, không nhường] kết quả=xong, đã xử lý 300000/300000 dòng, nút Hủy chạy khi đã xử lý 300000 dòng
[nhường bằng microtask] kết quả=xong, đã xử lý 300000/300000 dòng, nút Hủy chạy khi đã xử lý 300000 dòng
[nhường bằng task mới] kết quả=huy, đã xử lý 5000/300000 dòng, nút Hủy chạy khi đã xử lý 5000 dòng
[worker, hủy bằng message] worker đọc được 'cancel' khi đã xử lý 300000/300000 dòng
[worker, cờ SharedArrayBuffer] timer của main đã chạy: true; worker dừng sau 57000 dòng (trần 2000000000)
[worker, terminate()] worker vòng lặp vô hạn đã thoát, exit code 1
[postMessage sao chép] worker nhận 8388608 byte, bên gửi còn 8388608 byte
[postMessage transfer] worker nhận 8388608 byte, bên gửi còn 0 byte
[structuredClone với hàm] lỗi: DataCloneError
[UTF-8 cắt giữa khối] giải mã riêng từng khối có U+FFFD: true; stream: true khớp chuỗi gốc: true
✓ Repro js-02 đạt kỳ vọng: chỉ nhường bằng task mới, hoặc chuyển sang worker kèm cờ chia sẻ hay terminate(), mới cho nút Hủy chạy giữa chừng; transfer làm bên gửi mất buffer
```
