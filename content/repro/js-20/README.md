# Repro js-20: lỗi mất nguyên nhân gốc qua các tầng và thành object rỗng khi gửi lên server

## Mục đích

Cho thấy bằng số liệu chạy thật (không cần mạng, "server" giám sát được mô phỏng bằng `JSON.parse` của đúng chuỗi client gửi đi):

- **`JSON.stringify` một Error ra `{}`:** `message` và `stack` (V8) là thuộc tính riêng nhưng không enumerable, `cause` cũng vậy, còn `name` nằm ở prototype. Vì vậy `JSON.stringify({ error: err })` cho `{"error":{}}` và `{ ...err }` không có khóa nào.
- **Bọc lỗi không có `cause`:** tầng service bắt lỗi `HttpError` 503 của tầng gọi API rồi `throw new Error('Không tải được đơn hàng')`. Stack của lỗi mới chỉ có khung `layDonHangCu`, không còn khung `goiApi`, và không có đường nào quay lại lỗi gốc.
- **Bọc lỗi có `cause`:** `new Error('…', { cause: err })` giữ nguyên đối tượng lỗi gốc, kể cả `status` và stack có khung `goiApi`. `util.inspect` (cách `console.log` của Node in lỗi) in cả chuỗi `[cause]`. Nhưng `JSON.stringify` vẫn cho `{}`.
- **Cách sửa hiển nhiên `JSON.stringify(err, Object.getOwnPropertyNames(err))`:** mảng replacer chỉ gồm tên khóa riêng của lỗi tầng trên (`stack`, `message`, `cause`), nên mất `name`, mất `status` của lỗi gốc, và `cause` là object thường (`url`, `traceId`) thành `{}`. Khi `cause` tạo vòng lặp, nó ném `TypeError`.
- **`serializeError` tự viết:** lấy tường minh `name`, `message`, `stack`, thuộc tính riêng enumerable, `cause` (đệ quy) và `errors` (của AggregateError), có giới hạn độ sâu và chặn vòng lặp. Server nhận đủ chuỗi lỗi.
- **Lỗi gộp:** `Promise.any` với ba mirror đều reject (theo thứ tự thời gian ngược với thứ tự đầu vào) cho `AggregateError` với `errors` theo thứ tự đầu vào; `JSON.stringify` của nó cũng là `{}`. Gộp các lý do `rejected` của `Promise.allSettled` thành một `AggregateError` tự tạo, qua `serializeError` thì server giữ được từng lỗi kèm `name` và `status`.
- **`structuredClone` (cùng thuật toán với `postMessage`):** trong Node, `HttpError` sau khi clone có `name` là `Error`, mất `status` và class, nhưng còn `message`, `stack` và `cause`. `AggregateError` sau khi clone thành `Error` và mất `errors`.
- **`Error.stackTraceLimit`** mặc định của V8 là 10.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Không có ngưỡng thời gian: các timer chỉ dùng để tạo thứ tự reject khác thứ tự đầu vào.

## Lệnh chạy

```bash
cd content/repro/js-20
node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node có `Error` cause, `AggregateError`, `Promise.any`, `structuredClone` và `Object.hasOwn` (đã chạy với Node 22.15.1). Không cần mạng. Chạy dưới một giây.

## Kết quả kỳ vọng

- `JSON.stringify({ error: err })` là `{"error":{}}`; spread ra 0 khóa; `message`, `stack`, `cause` là thuộc tính riêng không enumerable; `name` không phải thuộc tính riêng.
- Bọc không `cause`: stack có khung `layDonHangCu`, không có khung `goiApi`.
- Bọc có `cause`: `cause` là đúng `HttpError` gốc, `status` 503, stack có `goiApi`; `util.inspect` in `[cause]`; `JSON.stringify` vẫn ra `{"error":{}}`.
- Replacer `getOwnPropertyNames`: khóa tầng trên là `cause,message,stack`, không có `name`; `cause.status` mất; `cause.cause` là `{}`; vòng lặp thì `TypeError`.
- `serializeError`: giữ `name`, `message`, `stack` tầng trên, `name` `HttpError`, `status` 503 và stack có `goiApi` ở `cause`; vòng lặp thành `"[Vòng lặp]"`.
- `Promise.any`: `AggregateError`, `errors` là `["cdn-a lỗi","cdn-b lỗi","cdn-c lỗi"]`, `JSON.stringify` là `{}`. AggregateError tự tạo từ allSettled qua `serializeError`: 2 lỗi `HttpError 503` và `TypeError`.
- `structuredClone`: `HttpError` thành `Error`, mất `status`, không còn `instanceof HttpError`, còn `cause`; `AggregateError` thành `Error`, `errors` là `undefined`.
- `Error.stackTraceLimit` là 10.
- Dòng cuối là `✓ Repro js-20 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11:

```text
[JSON.stringify] {"error":{}}; spread {...err} có 0 khóa; message: own=true, enumerable=false; stack: own=true, enumerable=false; cause enumerable=false; name là của riêng: false
[bọc không cause] message: "Không tải được đơn hàng"; stack có khung layDonHangCu: true; có khung goiApi: false; cause: undefined
[bọc có cause] cause là HttpError: true; cause.status: 503; cause.stack có khung goiApi: true
[util.inspect] in ra có "[cause]" kèm lỗi gốc: true
[gửi bằng JSON.stringify] server nhận: {"error":{}}
[replacer getOwnPropertyNames] khóa tầng trên: cause,message,stack; có name: false; cause.status: undefined; cause.cause: {}
[cause vòng lặp] replacer: TypeError; serializeError: "[Vòng lặp]"
[serializeError] name: Error; message: "Không tải được đơn hàng"; cause.name: HttpError; cause.status: 503; cause.stack có goiApi: true
[Promise.any] AggregateError: "All promises were rejected"; errors: ["cdn-a lỗi","cdn-b lỗi","cdn-c lỗi"]; JSON.stringify: {}
[allSettled → AggregateError] server nhận: "2/3 khối không tải được", errors: ["HttpError 503","TypeError"]
[structuredClone HttpError] name: Error; message: "HTTP 503 ở /api/orders/42"; status: undefined; instanceof HttpError: false; cause: TypeError: Failed to fetch; có stack: true
[structuredClone AggregateError] name: Error; message: "gộp"; errors: undefined
[Error.stackTraceLimit] 10
✓ Repro js-20 đạt kỳ vọng: JSON.stringify một Error ra {}; bọc không cause mất stack gốc, có cause thì giữ; replacer getOwnPropertyNames mất name, status của cause và ném TypeError khi vòng lặp; serializeError giữ đủ chuỗi; Promise.any ra AggregateError có errors theo thứ tự đầu vào; structuredClone mất class, status và errors
```
