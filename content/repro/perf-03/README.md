# Repro perf-03: gõ vào ô tìm kiếm làm khựng trang

## Mục đích

Cho thấy với cùng một danh sách 20 000 mục:

- **Ô A** lọc và vẽ lại toàn bộ kết quả ngay trong trình xử lý sự kiện `input`. Mỗi phím tạo một long task trên luồng chính, nên tương tác bị chậm.
- **Ô B** để trình duyệt cập nhật ô nhập trước, hoãn việc lọc 150 ms (debounce) và chỉ vẽ 100 dòng đầu. Tương tác nhanh.

Trang tự đo "tương tác chậm nhất" của từng ô bằng Event Timing API (`PerformanceEventTiming`, chỉ tính sự kiện có `interactionId`).

Trang dùng JavaScript thuần để mở thẳng được qua `file://`, không cần build. Nó chứng minh cơ chế chung: việc nặng chạy đồng bộ trong trình xử lý sự kiện làm tương tác chậm. Các API riêng của React (`useDeferredValue`, `startTransition`) có bằng chứng từ react.dev, không từ repro này.

## Lệnh chạy

**Cách 1: chạy tay trong Chrome**

1. Mở `content/repro/perf-03/index.html` bằng Chrome (kéo file vào cửa sổ trình duyệt). Không cần server.
2. Mở DevTools (F12), chọn tab **Performance**. Bấm biểu tượng bánh răng, đặt **CPU: 4x slowdown**.
3. Bấm **Record**, click vào ô A, gõ `rea` chậm (mỗi phím cách nhau khoảng nửa giây), rồi bấm **Stop**.
4. Trong track **Main**, mỗi phím ứng với một task. Task có tam giác đỏ ở góc là long task. Mở task ra sẽ thấy `Event: input` → hàm lọc → dựng DOM (`Parse HTML`), rồi tới layout. Track **Interactions** hiện thời lượng từng tương tác.
5. Bấm **Đặt lại số đo** trên trang, lặp lại bước 3–4 với ô B.
6. Đọc hai số "Tương tác chậm nhất" ở đầu trang.

**Cách 2: đo tự động**, chạy từ thư mục gốc dự án (cần `npx playwright install chromium`):

```bash
node content/repro/perf-03/do-tu-dong.mjs
```

## Kết quả kỳ vọng

- Khi CPU chậm 4 lần: **ô A trên 200 ms** (vượt ngưỡng "tốt" của INP), **ô B dưới 100 ms**.
- Trong Performance: ở ô A, mỗi phím sinh một long task chứa toàn bộ việc lọc và dựng DOM. Ở ô B, task của sự kiện rất ngắn; việc lọc chạy thành một task riêng sau khoảng chờ và chỉ dựng 100 dòng.
- Khi không giảm tốc CPU, ô A thường vẫn trên 200 ms trên máy để bàn. Máy rất mạnh có thể thấp hơn; khi đó hãy dùng CPU 4x.

## Số đo khi viết kế hoạch

Ngày 2026-11-27, Windows 11, Chromium của Playwright 1.65, chạy `do-tu-dong.mjs` ba lần:

| CPU | Ô A | Ô B |
|---|---|---|
| bình thường | 264–424 ms | 16–24 ms |
| chậm 4 lần | 1192–1528 ms | 32–40 ms |

Số đo phụ thuộc máy. Thứ được kiểm là chiều so sánh và hai ngưỡng ở mục "Kết quả kỳ vọng".
