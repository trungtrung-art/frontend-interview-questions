# Repro react-30: lỗi nào Error Boundary bắt được, lỗi nào lọt

## Mục đích

Kiểm bằng component thật (React 19, `react-dom/client` trên DOM của `jsdom`, dùng `act`) xem lỗi ở đâu thì vào Error Boundary, lỗi ở đâu thì lọt, và callback nào của `createRoot` (`onCaughtError`, `onUncaughtError`) được gọi. Mỗi kịch bản dùng một root mới và đếm số lần gọi từng callback, đếm sự kiện `error` của `window`, rồi đọc DOM:

- **A. Không có boundary**: biểu đồ ném lỗi khi render. Kịch bản này tắt môi trường `act` và render bằng `flushSync`, vì trong `act` React ném lại lỗi không ai bắt thay vì gọi `onUncaughtError`.
- **B. Boundary theo widget**: sidebar, bảng, biểu đồ, mỗi cái một boundary; biểu đồ ném lỗi khi render.
- **C. Lỗi trong `onClick`**: nút "Lưu" ném lỗi trong event handler, nằm trong boundary.
- **D. Lỗi trong callback `setTimeout`**: nút đặt `setTimeout` mà callback ném lỗi.
- **E. `try/catch` rồi ném lại trong render**: `onClick` bắt lỗi, gọi `setError(e)`, lần render sau `if (error) throw error`.
- **F. `startTransition` của `useTransition`** với hàm async bị reject.
- **G. Phục hồi**: biểu đồ lỗi ở route `/a`, bình thường ở `/b`. So boundary có `key={route}` với boundary không có `key`; thêm nút "Thử lại" reset state của boundary sau khi dữ liệu đã đúng.
- **H. Chính fallback ném lỗi**: boundary bao biểu đồ có fallback đọc thuộc tính của `null`. So có và không có boundary cha (boundary theo route).
- **I. Cùng một lỗi tới cả `componentDidCatch` lẫn `onCaughtError`**: đếm số lần gọi mỗi callback và thứ tự gọi; `componentDidCatch` thử gắn tên widget lên đối tượng lỗi xem `onCaughtError` có thấy không; đếm thêm sự kiện `error` của `window` ở bản development.
- **J. Mặc định của root**: root không truyền `onCaughtError` / `onUncaughtError`. Đếm lỗi caught ghi ra `console.error` và lỗi uncaught tới sự kiện `error` của `window`.
- **K. Lỗi trong effect**: biểu đồ ném lỗi trong `useEffect`, trong `useLayoutEffect`, và trong callback `setTimeout` đặt bên trong `useEffect`.
- **L. `componentStack` ở bản production**: `run.mjs` chạy file con `prod-stack.mjs` với `NODE_ENV=production`; component tên `a` (như sau khi minify) có `displayName = 'Chart'`.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Khi bỏ boundary cha ở kịch bản H, lỗi của fallback không ai bắt và repro thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-30 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- A: trước lỗi có 3 widget, sau lỗi HTML của container rỗng (cả trang trắng); `onUncaughtError` 1 lần, `onCaughtError` 0.
- B: bảng và sidebar còn, biểu đồ hiện fallback; `onCaughtError` 1 lần, `componentStack` chứa `Chart` và `Dashboard`.
- C và D: không fallback nào hiện, cả hai callback của root đều 0 lần; lỗi chỉ tới sự kiện `error` của `window` đúng 1 lần.
- E: boundary hiện fallback, `onCaughtError` nhận đúng lỗi `save: 500`, không còn lỗi lọt ra `window`.
- F: boundary hiện fallback, `onCaughtError` nhận lỗi `save: 503`.
- G: không có `key` thì sang `/b` boundary vẫn kẹt ở fallback; có `key={route}` thì `/b` render lại biểu đồ; nút "Thử lại" render lại được khi dữ liệu đã đúng.
- H: có boundary cha thì boundary cha hiện fallback, `onCaughtError` 1 lần, `onUncaughtError` 0; không có boundary cha thì HTML rỗng và `onUncaughtError` 1 lần.
- I: `componentDidCatch` 1 lần, `onCaughtError` 1 lần, `onCaughtError` chạy trước nên không thấy tên widget do `componentDidCatch` gắn; sự kiện `error` của `window` 0 lần dù chạy bản development.
- A (bổ sung): đã truyền `onUncaughtError` thì sự kiện `error` của `window` 0 lần.
- J: lỗi caught mặc định ghi `console.error` 1 lần, không tới `window`; lỗi uncaught mặc định tới sự kiện `error` của `window` 1 lần.
- K: lỗi trong `useEffect` và `useLayoutEffect` làm boundary hiện fallback, `onCaughtError` 1 lần; lỗi trong `setTimeout` đặt trong effect không vào boundary, chỉ tới `window`.
- L: dòng đầu của `componentStack` mang tên `a`, không có `Chart`; mọi dòng kết thúc bằng vị trí `file:dòng:cột`.
- Dòng cuối là `✓ Repro react-30 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[A] không boundary    -> widget trước: 3, HTML sau lỗi: 0 ký tự | caught 0, uncaught 1; window error: 0
[B] boundary widget   -> còn: table, sidebar; fallback chart: có | caught 1, uncaught 0; componentStack có Chart: true, có Dashboard: true
[C] lỗi onClick       -> fallback: không | caught 0, uncaught 0; window error: 1
[D] lỗi setTimeout    -> fallback: không | caught 0, uncaught 0; window error: 1
[E] set state + ném   -> fallback: có | caught 1, uncaught 0; window error: 0; componentStack có SaveButtonRethrow: true
[F] startTransition   -> fallback: có | caught 1, uncaught 0; window error: 0
[G] đổi route, key=không -> /a lỗi: true; sang /b hiện lại chart: false
[G] đổi route, key=route -> /a lỗi: true; sang /b hiện lại chart: true
[G] nút thử lại       -> lần đầu lỗi: true; sau khi bấm Thử lại hiện chart: true
[H] fallback ném lỗi, boundary cha=có -> fallback route: true; HTML: 87 ký tự | caught 1, uncaught 0
[H] fallback ném lỗi, boundary cha=không -> fallback route: false; HTML: 0 ký tự | caught 0, uncaught 1
[I] cùng một lỗi      -> componentDidCatch 1 lần, onCaughtError 1 lần; thứ tự: onCaughtError -> componentDidCatch; onCaughtError thấy widget: chưa có; window error (bản development): 0
[J] mặc định của root -> lỗi caught: console.error 1, window error 0 | lỗi uncaught: window error 1
[K] lỗi useEffect               -> fallback: có | caught 1, uncaught 0; window error: 0
[K] lỗi useLayoutEffect         -> fallback: có | caught 1, uncaught 0; window error: 0
[K] lỗi setTimeout trong effect -> fallback: không | caught 0, uncaught 0; window error: 1
[L] production stack  -> NODE_ENV: production; dòng đầu có tên "a": true; có "Chart" (displayName): false; dòng có file:dòng:cột: true
✓ Repro react-30 đạt kỳ vọng: không boundary thì cả trang trắng (onUncaughtError); boundary theo widget giữ phần còn lại (onCaughtError kèm componentStack); lỗi onClick và setTimeout không vào boundary nào, chỉ tới window; set state rồi ném lại trong render, hoặc startTransition, đưa lỗi vào boundary; đổi key hoặc nút thử lại phục hồi boundary; fallback hỏng thì lỗi lan lên boundary cha; cùng một lỗi gọi cả onCaughtError lẫn componentDidCatch, onCaughtError trước, không tới window; mặc định lỗi caught ra console.error, lỗi uncaught tới window; lỗi trong useEffect/useLayoutEffect vào boundary, setTimeout trong effect thì không; componentStack production mang tên hàm kèm file:dòng:cột
```

Khi sửa tạm kịch bản E cho không ném lại lỗi trong render (`if (false) throw error`), repro in `✗ E: boundary phải bắt lỗi được ném lại trong render` cùng `✗ E: onCaughtError phải nhận đúng lỗi "save: 500", thấy []` và thoát 1.
