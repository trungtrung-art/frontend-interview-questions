# Repro react-12: debounce hay useDeferredValue cho ô lọc danh sách lớn

## Mục đích

So sánh bằng số đo ba cách nối ô nhập với một danh sách render chậm: render thẳng từ `query` (không tối ưu), debounce 300 ms rồi mới cập nhật danh sách, và `useDeferredValue(query)` với danh sách bọc `memo`. Cho thấy:

- Với `useDeferredValue`, một phím gõ đến giữa lúc danh sách đang render được xử lý gần như ngay, lần render dở bị bỏ và không bao giờ được commit, nên effect của nó cũng không chạy.
- Với debounce, khi timer bắn thì lần render danh sách vẫn chạy một mạch: phím gõ đến giữa chừng phải chờ tới khi render xong, giống hệt cách không tối ưu.
- Trên máy nhanh, `useDeferredValue` cập nhật danh sách gần như ngay, còn debounce luôn chờ ít nhất bằng độ trễ đã chọn.
- `useDeferredValue` không giảm số request: gõ "react" từng phím cách nhau 150 ms vẫn gửi 5 request; thêm debounce 300 ms cho riêng request thì còn 1.
- Ghi nhận thêm: nếu giá trị mới đến từ `setState` gọi trong callback của timer (không qua sự kiện gõ phím), render nền đang dở **không** bị ngắt mà chạy hết rồi mới render giá trị mới.

Cách dựng: React 19 (`react-dom/client`, bản development) trên DOM của `jsdom`. Repro **không** dùng `act`, vì `act` xả hết công việc một mạch nên không thấy được việc React nhường luồng; Scheduler thật của React tự chia việc. Phím gõ được giả lập bằng cách đổi `value` của `<input>` rồi phát sự kiện `input` qua DOM, để React xử lý như một sự kiện gõ phím thật. Mỗi dòng của danh sách chậm bận CPU 1 ms (giả lập máy chậm, 300 dòng); kịch bản "máy nhanh" dùng 50 dòng không bận. Phím chen vào được phát từ một `setTimeout(0)` đặt lúc danh sách đang render dòng thứ 50; thời gian từ lúc đặt tới lúc callback chạy là thời gian phím đó phải chờ luồng chính.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Khi sửa tạm cho `deferredQuery = query` (bỏ `useDeferredValue`), repro in sáu dòng `✗ deferred: …` (ví dụ `✗ deferred: render "a" phải bị bỏ giữa chừng, thấy 300/300 dòng`) và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-12 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng. Chạy mất khoảng 10 giây.

## Kết quả kỳ vọng

- Không tối ưu: render `"a"` chạy hết 300 dòng, danh sách commit `[a, ab]`, phím `"ab"` chờ trên 150 ms.
- `useDeferredValue`: ô nhập commit `"a"` trước khi danh sách bắt đầu render `"a"`; render `"a"` bị bỏ khi mới được một phần (dưới 300 dòng); danh sách chỉ commit `[ab]`; phím `"ab"` chờ dưới 100 ms; chỉ có request `[ab]`.
- Debounce 300 ms: render `"a"` chạy hết 300 dòng, danh sách commit `[a, ab]`, ô nhập chỉ hiện `"ab"` sau khi danh sách `"a"` commit, phím `"ab"` chờ trên 150 ms.
- Máy nhanh: từ phím gõ tới lúc danh sách commit, `useDeferredValue` dưới 150 ms, debounce từ 295 ms trở lên.
- Request: chỉ `useDeferredValue` gửi 5 request; thêm debounce cho request thì chỉ gửi `[react]`.
- Giá trị mới từ timer: render nền `"a"` chạy hết 300 dòng, danh sách commit `[a, ab]`.
- Dòng cuối là `✓ Repro react-12 đạt kỳ vọng…`, mã thoát 0.

Ngưỡng thời gian để biên rộng (100 ms, 150 ms) so với số đo thật (vài ms và khoảng 260 ms). jsdom không vẽ màn hình nên repro không đo INP; nó đo cơ chế bên dưới: phím gõ phải chờ luồng chính bao lâu và lần render nào được commit. Repro chạy trên Node, không phải trình duyệt, và chỉ kiểm trên đúng phiên bản React ghi ở dưới.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[may-cham / không tối ưu] commit của danh sách: [a, ab]; số dòng đã render cho "a": 300/300; phím "ab" chờ luồng chính: 273.9 ms
[may-cham / useDeferredValue] commit của danh sách: [ab]; số dòng đã render cho "a" rồi bỏ: 55/300; phím "ab" chờ luồng chính: 5.2 ms; request: [ab]
[may-cham / debounce 300 ms] commit của danh sách: [a, ab]; số dòng đã render cho "a": 300/300; phím "ab" chờ luồng chính: 262.5 ms; request: [a, ab]
[may-nhanh] từ phím gõ tới lúc danh sách commit: useDeferredValue 4.0 ms; debounce 300 ms: 309.5 ms
[request] gõ "react", mỗi phím cách 150 ms: chỉ useDeferredValue -> 5 request [r, re, rea, reac, react]; useDeferredValue cho danh sách + debounce 300 ms cho request -> 1 request [react]
[may-cham / useDeferredValue, giá trị mới từ timer] commit của danh sách: [a, ab]; số dòng đã render cho "a": 300/300
✓ Repro react-12 đạt kỳ vọng: useDeferredValue bỏ render dở để xử lý phím mới và không có độ trễ cố định; debounce chỉ hoãn, khi chạy vẫn chặn phím; request vẫn cần debounce.
```
