# Repro js-18: promise bị reject mà không ai bắt làm Node tự thoát

## Mục đích

Cho thấy bằng mã thoát và số đếm thật (không phải suy luận) điều gì xảy ra với một promise trôi nổi bị reject, và mỗi cách "sửa" làm được gì:

- **Server, hành vi mặc định:** `app.mjs` là server HTTP có route `/boom` gọi `ghiAudit()` mà không `await`, không `.catch`, trả 202 ngay. Đang có một request `/slow` chạy dở (server giữ 500 ms). Kỳ vọng: process thoát mã 1, stderr có thông điệp lỗi, request `/slow` bị cắt (`ECONNRESET`), request mới sau đó lỗi kết nối.
- **Server, `process.on('unhandledRejection')` chỉ ghi log:** process không chết, vẫn phục vụ request mới, nhưng cờ `dangGhiAudit` mà `ghiAudit()` bật lên trước khi ném lỗi bị kẹt ở `true`. Đây là "trạng thái không chắc chắn" mà tài liệu Node cảnh báo.
- **Server, tắt êm:** handler ghi log, đặt `process.exitCode = 1`, gọi `server.close()`, và đặt một timer buộc thoát sau 5 giây (có `unref()`). Kỳ vọng: request `/slow` đang chạy dở vẫn nhận 200, request mới bị từ chối (`ECONNREFUSED`), process thoát mã 1 mà không cần tới timer buộc thoát.
- **Những cách sửa sai:** `try/catch` bọc lời gọi không `await` thì `catch` không chạy và process vẫn chết. `void ghiAudit()` cũng vậy. Chỉ khi `await` bên trong `try` thì `catch` mới chạy.
- **Gắn handler muộn:** gắn `.catch` trong một microtask (cùng lượt) thì không bị coi là unhandled. Gắn trong `setTimeout(..., 0)` thì đã quá muộn, process chết trước khi `.catch` kịp chạy.
- **Stack trace:** lỗi từ một lời gọi không `await` chỉ có khung của hàm ném lỗi, không có khung nào chỉ tới nơi gọi. Cùng lỗi đó khi nơi gọi có `await` thì stack có thêm khung `at async xuLyDonHang`.
- **Các chế độ `--unhandled-rejections`:** `throw` (mặc định) không hook thì chết; `throw` có hook thì hook nuốt lỗi, sống tiếp, thoát 0; `strict` có hook vẫn chết; `warn` sống tiếp, thoát 0; `warn-with-error-code` sống tiếp nhưng thoát 1.

Mỗi kịch bản chạy trong một process con riêng (`process.execPath`), nên process của repro không bị ảnh hưởng. Server lắng nghe `127.0.0.1` cổng ngẫu nhiên, không cần mạng ngoài. Thứ tự được đồng bộ bằng dòng in ra stdout của process con (`port …`, `slow-started`), không bằng đồng hồ. Ngưỡng thời gian duy nhất là "process còn sống tới mốc 300 ms" và "request chậm 500 ms so với timer buộc thoát 5 giây", đều có biên rộng.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-18
node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 18 trở lên (có sẵn `fetch`). Không cần mạng. Chạy khoảng bảy giây.

## Kết quả kỳ vọng

- Mặc định: `/boom` trả 202, `/slow` đang chạy dở bị cắt, mã thoát 1, stderr có `audit service down`.
- Chỉ log: `/slow` 200, process vẫn trả 200 cho request mới, cờ `dangGhiAudit` kẹt ở `true`.
- Tắt êm: `/slow` 200 `"slow ok"`, request mới `ECONNREFUSED`, mã thoát 1, có `closed-gracefully`, không có `forced-exit`.
- `try/catch` không `await`: mã thoát 1, `catch` không chạy. `void`: mã thoát 1. `try/catch` có `await`: mã thoát 0, `catch` chạy.
- Gắn `.catch` trong microtask: mã thoát 0. Gắn trong `setTimeout 0`: mã thoát 1, `.catch` không chạy.
- Stack trace: không `await` thì không có `at async xuLyDonHang`, có `await` thì có.
- `throw` không hook: 1. `throw` có hook: 0. `strict` có hook: 1. `warn`: 0. `warn-with-error-code`: 1 (nhưng vẫn sống tới hết).
- Dòng cuối là `✓ Repro js-18 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11:

```text
[mặc định] /boom trả 202; request /slow đang chạy dở: ECONNRESET; mã thoát 1; stderr có "audit service down": true
[chỉ log] /slow: 200; process vẫn phục vụ request mới: 200; cờ dangGhiAudit còn kẹt: true; log: true
[tắt êm] /slow đang chạy dở: 200 "slow ok"; request mới sau khi tắt: ECONNREFUSED; mã thoát 1; đóng êm: true; buộc thoát: false
[try/catch quanh lời gọi không await] mã thoát 1; catch chạy: false
[void ghiAudit()] mã thoát 1; còn sống tới 300 ms: false
[try/catch + await] mã thoát 0; catch chạy: true
[gắn .catch trong microtask] mã thoát 0; [gắn .catch trong setTimeout 0] mã thoát 1, catch chạy: false
[stack trace] gọi không await có khung "at async xuLyDonHang": false; gọi có await: true
[throw (mặc định), không hook] mã thoát 1; còn sống tới 300 ms: false; hook chạy: false
[throw (mặc định), có hook] mã thoát 0; còn sống tới 300 ms: true; hook chạy: true
[strict, có hook] mã thoát 1; còn sống tới 300 ms: false; hook chạy: false
[warn, không hook] mã thoát 0; còn sống tới 300 ms: true; hook chạy: false
[warn-with-error-code, không hook] mã thoát 1; còn sống tới 300 ms: true; hook chạy: false
✓ Repro js-18 đạt kỳ vọng (Node v22.15.1): mặc định process chết và cắt request đang chạy; chỉ log thì sống tiếp với trạng thái kẹt; tắt êm cho request đang chạy xong rồi thoát 1; try/catch không await và void không bắt được; gắn handler ở setTimeout 0 là quá muộn; stack trace của promise trôi nổi không có nơi gọi; strict vẫn chết dù có hook; warn sống tiếp, warn-with-error-code sống tiếp nhưng thoát 1
```

Máy viết bài chỉ có Node 22.15.1. Chế độ mặc định `throw` có từ Node 15 và vẫn là mặc định trong tài liệu CLI hiện hành, nên kết quả kỳ vọng giống nhau trên dòng Active LTS (Node 26), nhưng repro chưa được chạy thật trên Node 26.
