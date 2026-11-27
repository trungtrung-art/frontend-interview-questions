# Repro ai-01: hủy giữa chừng luồng stream

## Mục đích

Cho thấy client hủy request bằng `AbortController` là **chưa đủ**: server chỉ ngừng sinh dữ liệu khi nó nghe sự kiện `'close'` của response.

Repro chạy hai server giả lập "sinh token" trên `127.0.0.1`. Mỗi server gửi một chunk định dạng SSE (`data: …` cộng một dòng trống) mỗi 20 ms, tối đa 200 chunk. Client dùng `fetch` có `signal`, đọc body bằng `getReader()`, rồi gọi `abort()` sau khi nhận đủ 5 chunk.

- Server 1 nghe `res.on('close')`. Khi `res.writableEnded` vẫn là `false`, tức client đã bỏ đi trước khi server gọi `res.end()`, server dừng bộ sinh.
- Server 2 không nghe gì và cứ tiếp tục sinh. Ở một server thật, đây là chỗ vòng sinh vẫn chạy, và nếu việc hủy không được truyền xuống thì lời gọi mô hình phía sau cũng có thể chạy tiếp. Nhà cung cấp có tính token phần sinh sau khi client ngắt hay không thì repro này không kiểm được.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1, nên CI sẽ đỏ.

## Lệnh chạy

```bash
node content/repro/ai-01/run.mjs
```

Có thể chạy `npm run repro` thay thế: lệnh này chạy mọi repro có `run.mjs`, và CI dùng đúng lệnh đó. Cần Node 22 (có sẵn `fetch`). Không cần mạng: server nghe trên cổng ngẫu nhiên của `127.0.0.1`.

## Kết quả kỳ vọng

- **Server nghe `'close'`:** thấy kết nối đóng trong vòng 500 ms sau khi client hủy (thực tế chỉ vài ms), và không sinh thêm chunk nào sau đó (cho phép lệch tối đa 2 chunk vì thời gian).
- **Server bỏ qua `'close'`:** vẫn sinh thêm ít nhất 5 chunk trong 400 ms sau khi client hủy (các lần chạy thực tế ra 13; ngưỡng để thấp hơn nhiều để chừa biên cho máy có timer chậm hoặc CI bận).
- Dòng cuối là `✓ Repro ai-01 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11 (khoảng thời gian "thấy kết nối đóng" dao động vài ms giữa các lần chạy, đã thấy 4–8 ms):

```text
[server nghe 'close'] client nhận 5 chunk rồi hủy; server đã sinh 5 chunk lúc hủy, 5 chunk sau 400 ms; thấy kết nối đóng sau 5 ms
[server bỏ qua 'close'] client nhận 5 chunk rồi hủy; server đã sinh 5 chunk lúc hủy, 18 chunk sau 400 ms
✓ Repro ai-01 đạt kỳ vọng: chỉ server nghe sự kiện close mới ngừng sinh token sau khi client hủy
```
