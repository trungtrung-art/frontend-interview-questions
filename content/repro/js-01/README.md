# Repro js-01: chuỗi Promise không nhường lượt cho trình duyệt

## Mục đích

Cho thấy đổi một vòng lặp nặng sang chuỗi `.then()` hay vòng `await` từng phần tử **không** làm trang phản hồi: mọi callback `.then()` và phần sau `await` là microtask, và hàng đợi microtask được chạy hết trước khi task kế tiếp (timer, click, vẽ khung hình) được chạy. Chỉ khi chia lô và nhường bằng một **task mới** (`setTimeout`, `scheduler.yield()`) thì task khác mới chen vào được.

Repro có hai phần:

- **`run.mjs` (Node, CI chạy).** Một "ticker" `setTimeout` tự lặp lại, xếp hàng trước khi bắt đầu, đóng vai các task khác của event loop. Cùng 20 000 phần tử được xử lý theo ba cách: A chuỗi `.then()`, B vòng `await null` từng phần tử, C chia lô 500 phần tử và nhường bằng `setTimeout`. Đếm số lần ticker chạy chen vào trong lúc xử lý. Ba cách phải cho cùng một tổng để chắc chúng làm cùng một việc.
- **`index.html` (trình duyệt) và `do-tu-dong.mjs`.** Trang có ô vuông xoay bằng `requestAnimationFrame`. Ba nút xử lý 20 000 phần tử theo ba cách: A chuỗi `.then()`, B chia lô và nhường bằng `setTimeout`, C chia lô và nhường bằng `scheduler.yield()` (không có thì dùng `setTimeout`). Trang đếm số khung hình chạy được trong lúc xử lý và đo task dài nhất bằng `PerformanceObserver` kiểu `longtask` (chỉ Chromium có). `do-tu-dong.mjs` bấm ba nút bằng Chromium của Playwright và đọc bảng kết quả. CI không chạy phần này.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

Phần Node (không cần mạng):

```bash
cd content/repro/js-01 && node run.mjs
```

Hoặc `npm run repro` từ thư mục gốc dự án (lệnh này chạy mọi repro có `run.mjs`).

Phần trình duyệt:

1. Chạy tay: mở `content/repro/js-01/index.html` bằng Chrome qua `file://`, bấm lần lượt ba nút, nhìn ô vuông và bảng kết quả. Có thể ghi profile trong tab Performance để thấy task dài có tam giác đỏ ở cách A.
2. Đo tự động, từ thư mục gốc dự án (cần `npx playwright install chromium`):

```bash
node content/repro/js-01/do-tu-dong.mjs
```

## Kết quả kỳ vọng

Phần Node:

- Cách A và B: ticker chen vào **0** lần.
- Cách C: ticker chen vào ít nhất 5 lần (thực tế 40, tức sau mỗi lô một lần).
- Dòng cuối `✓ Repro js-01 đạt kỳ vọng…`, mã thoát 0.

Phần trình duyệt (`do-tu-dong.mjs`):

- Cách A: **0** khung hình trong lúc xử lý, task dài nhất xấp xỉ cả thời gian xử lý (một task liền). Trace Chromium ghi trong lúc chạy cách A có sự kiện `RunMicrotasks` dài nhất cũng xấp xỉ cả thời gian xử lý (từ 90% trở lên), tức gần như cả task là bước chạy microtask.
- Cách B: ít nhất 5 khung hình, không có long task nào (từ 50 ms trở lên).
- Cách C: ít nhất 3 khung hình, không có long task nào.
- Thời gian tuyệt đối phụ thuộc máy; chỉ nên so các cách với nhau.

## Output mẫu

`run.mjs`, Node 22.15.1, Windows 11 (thời gian cách C dài vì mỗi lần `setTimeout(…, 0)` trên máy này chờ cỡ 15 ms; con số này dao động theo máy):

```text
[A: chuỗi .then()] ticker chen vào 0 lần, xử lý 20000 phần tử mất 32.0 ms
[B: await mỗi phần tử] ticker chen vào 0 lần, xử lý 20000 phần tử mất 29.5 ms
[C: chia lô 500, nhường bằng setTimeout] ticker chen vào 40 lần, xử lý 20000 phần tử mất 604.7 ms
✓ Repro js-01 đạt kỳ vọng: microtask (then/await) không nhường lượt cho task khác, chỉ nhường bằng task mới (setTimeout) mới cho task khác chạy chen vào
```

`do-tu-dong.mjs`, Node 22.15.1, Playwright 1.65.1, Chromium headless 159.0.8154.6, Windows 11 (chạy 5 lần, A luôn 0 khung hình, B luôn 26, C 5–6):

```text
[A: chuỗi .then()] xử lý 286 ms, 0 khung hình trong lúc xử lý, task dài nhất 286 ms
[A: chuỗi .then()] trace: sự kiện RunMicrotasks dài nhất 286 ms
[B: setTimeout] xử lý 444 ms, 26 khung hình trong lúc xử lý, task dài nhất 0 ms
[C: scheduler.yield()] xử lý 284 ms, 6 khung hình trong lúc xử lý, task dài nhất 0 ms
✓ Đạt: chuỗi .then() chạy thành một task liền, không khung hình nào được vẽ; chia lô và nhường bằng task mới thì có khung hình
```

"Task dài nhất 0 ms" nghĩa là observer không ghi nhận task nào từ 50 ms trở lên.
