# Repro js-19: lỗi nào tới được `window`, và vì sao lỗi từ CDN chỉ còn "Script error."

## Mục đích

Cho thấy, trên một trình duyệt thật, lỗi nào tới được listener toàn cục mà công cụ theo dõi lỗi phía client thường gắn vào, và lỗi nào không:

- Sự kiện `error` của `window` chỉ nhận lỗi ném đồng bộ. Hàm `async` ném lỗi mà không ai bắt chỉ tới `unhandledrejection`.
- Lỗi từ script khác origin tải không qua CORS bị ẩn thành `"Script error."`, `filename` rỗng, `lineno` 0, `event.error` là `null`. Promise bị reject trong script đó không phát `unhandledrejection` chút nào.
- Thêm `crossorigin="anonymous"` **và** server trả `Access-Control-Allow-Origin` thì thấy đủ message, file, dòng, stack, và `unhandledrejection` phát bình thường.
- Thêm `crossorigin` mà server **không** trả header thì script không chạy luôn.
- Lỗi tải tài nguyên (ảnh 404) không nổi bọt tới listener `error` thường ở `window`, chỉ listener ở pha capture thấy.
- `import()` động tới một chunk đã bị xóa (404) không có phần tử nào nhận sự kiện `error`, nên listener capture cũng không thấy; lỗi chỉ tới `unhandledrejection` với `reason` là `TypeError`.
- Cache trả lại bản response đã lưu từ request `no-cors` (không có `Access-Control-Allow-Origin`) cho request có `crossorigin` cùng URL, làm script bị chặn; thêm `Vary: Origin` thì không.

Repro có hai server Node trên `127.0.0.1`, khác cổng nên khác origin: server "app" phục vụ `index.html`, server "CDN" phục vụ `lib.js` (có hoặc không có header `Access-Control-Allow-Origin` tùy tham số `cors=1`) và ghi lại header `Sec-Fetch-Mode`, `Origin` của từng request.

Mười lăm kịch bản trong `index.html` (mỗi kịch bản xóa nhật ký rồi chờ khoảng 200 ms):

1. Lỗi đồng bộ trong callback `setTimeout`, script cùng origin.
2. Hàm `async` ném lỗi, gọi mà không `await`, không `.catch`.
3. Như 2 nhưng bọc `try/catch` mà không `await`.
4. `try/catch` có `await`.
5. `Promise.reject` rồi 100 ms sau mới gắn `.catch`.
6. Đã `catch` nhưng gọi `reportError(e)` để vẫn báo về listener toàn cục.
7. Script CDN không có `crossorigin`, ném lỗi đồng bộ khi chạy.
8. Script CDN có `crossorigin="anonymous"`, server trả `Access-Control-Allow-Origin: *`, ném lỗi.
9. Script CDN có `crossorigin="anonymous"`, server không trả header.
10. Script CDN không có `crossorigin`, gọi hàm `async` ném lỗi mà không ai bắt.
11. Như 10 nhưng có `crossorigin` và header CORS.
12. Ảnh 404 từ CDN.
14. `import()` động tới `/chunk-cu.js` (server app trả 404), không ai bắt.
15. `bieu-do.js` trên CDN: server chỉ trả `Access-Control-Allow-Origin` khi request có `Origin`, `Cache-Control: public, max-age=600`, không có `Vary`. Tải lần một không có `crossorigin`, lần hai cùng URL có `crossorigin`. Đây là cache HTTP của chính trình duyệt, đóng vai một cache dùng chung của CDN.
16. Như 15 nhưng response kèm `Vary: Origin`.

`kiem-playwright.mjs` mở trang trong Chromium headless, tự kiểm từng kịch bản (kịch bản 13 là header `Sec-Fetch-Mode` server CDN nhận được, kiểm ở phía server), đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. File này cố ý **không** tên `run.mjs`: CI chạy `npm run repro` trước khi cài trình duyệt cho Playwright, nên đây là repro chạy tay.

## Lệnh chạy

Tự kiểm bằng Playwright (cần trình duyệt Chromium của Playwright, cài một lần bằng `npx playwright install chromium`):

```bash
cd content/repro/js-19
node kiem-playwright.mjs
```

Hoặc xem bằng mắt trên trình duyệt của bạn:

```bash
cd content/repro/js-19
node server.mjs
```

rồi mở URL được in ra (dạng `http://127.0.0.1:<cổng>/?cdn=…`). Kết quả JSON hiện trên trang và trong Console. Mở tab Network, chọn request `lib.js`: request không có `crossorigin` mang `Sec-Fetch-Mode: no-cors`, request có `crossorigin` mang `Sec-Fetch-Mode: cors` và header `Origin`. `index.html` không mở được qua `file://` vì cần origin thứ hai làm CDN.

Cần Node 22 trở lên. Không cần mạng ngoài. Chạy khoảng 4 giây.

## Kết quả kỳ vọng

- 1: một sự kiện `error` có message thật và `event.error.stack`, không có `unhandledrejection`.
- 2: không có sự kiện `error`; một `unhandledrejection` với `reason` là `Error("luu don hang that bai")` có stack.
- 3: `catch` không chạy; lỗi thoát ra thành `unhandledrejection`.
- 4: `catch` chạy, không có sự kiện toàn cục nào.
- 5: một `unhandledrejection` rồi một `rejectionhandled`.
- 6: một sự kiện `error` có `event.error` (là lỗi đã bắt).
- 7: script vẫn chạy; sự kiện `error` có message `"Script error."`, `filename` rỗng, `lineno` 0, `colno` 0, `event.error` là `null`.
- 8: script chạy; sự kiện `error` có message thật, `filename` là URL `lib.js`, `lineno` lớn hơn 0, có stack.
- 9: thẻ `<script>` nhận sự kiện `error`, script không chạy, không có `ErrorEvent` nào ở `window` (listener capture ở `window` thấy sự kiện `error` của phần tử `SCRIPT`).
- 10: script chạy nhưng không có `unhandledrejection`.
- 11: một `unhandledrejection` với `reason` `"cdn: tai cau hinh that bai"`.
- 12: ảnh nhận `error`; listener `error` thường ở `window` thấy 0 sự kiện, listener capture thấy 1 với target `IMG`.
- 13: request không có header `Origin` mang `Sec-Fetch-Mode: no-cors`; request có `Origin` mang `Sec-Fetch-Mode: cors`.
- 14: không có sự kiện `error` nào ở `window`, kể cả listener capture; một `unhandledrejection` với `reason` là `TypeError`; server app nhận đúng một request `chunk-cu.js` và trả 404.
- 15: lần một chạy (`load`), lần hai bị chặn (`error`); server CDN chỉ nhận một request, tức lần hai lấy từ cache.
- 16: cả hai lần đều chạy; server CDN nhận hai request, lần hai kèm header `Origin`.
- Dòng cuối là `✓ Repro js-19 đạt kỳ vọng…`, mã thoát 0.

Đây là hành vi đo trên Chromium. Đặc tả HTML ghi rằng các trình duyệt chưa thống nhất việc chọn script nào để quyết định có ẩn lỗi hay không trong các trường hợp ít gặp, nên đừng suy rộng kết quả này cho mọi trình duyệt mà không chạy lại.

## Output mẫu

Chromium 159.0.8154.6 (bản đi kèm Playwright của repo), Node 22.15.1, Windows 11:

```text
Chromium 159.0.8154.6, Node v22.15.1
[1 lỗi đồng bộ trong setTimeout] error: "Uncaught TypeError: Cannot read properties of undefined (reading 'length')", filename=có, lineno=88, event.error=có; unhandledrejection: không có
[2 async không await] error: không có; unhandledrejection: "luu don hang that bai"
[3 try/catch không await] catch chạy = false; error: không có; unhandledrejection: "luu don hang that bai"
[4 try/catch có await] catch chạy = true; error: không có; unhandledrejection: không có
[5 gắn handler muộn 100 ms] unhandledrejection = 1, rejectionhandled = 1
[6 reportError sau khi đã catch] error: "Uncaught SyntaxError: Expected property name or '}' in JSON at position 1 (line 1 column 2)", filename=có, lineno=1, event.error=có; unhandledrejection: không có
[7 CDN, không crossorigin, ném lỗi] script chạy = true; error: "Script error.", filename="", lineno=0, event.error=null; unhandledrejection: không có
[8 CDN, crossorigin + header CORS, ném lỗi] script chạy = true; error: "Uncaught TypeError: Cannot read properties of undefined (reading 'length')", filename=có, lineno=2, event.error=có; unhandledrejection: không có
[9 CDN, crossorigin nhưng thiếu header] sự kiện của thẻ script = error, script chạy = false; error: không có; unhandledrejection: không có
[10 CDN, không crossorigin, reject không ai bắt] script chạy = true; error: không có; unhandledrejection: không có
[11 CDN, crossorigin + header CORS, reject không ai bắt] script chạy = true; error: không có; unhandledrejection: "cdn: tai cau hinh that bai"
[12 ảnh 404] listener bubble ở window thấy 0, listener capture thấy 1 (target IMG)
[13 server CDN] request không có Origin: Sec-Fetch-Mode = no-cors; request có Origin: Sec-Fetch-Mode = cors
[14 import() chunk 404] listener error bubble thấy 0, capture thấy 0; unhandledrejection: TypeError: "Failed to fetch dynamically imported module: http://127.0.0.1:51330/chunk-cu.js?n=1797067619009"
[15 cache, không Vary] lần 1 no-cors = load, lần 2 crossorigin = error, server nhận 1 request
[16 cache, có Vary: Origin] lần 1 no-cors = load, lần 2 crossorigin = load, server nhận 2 request
✓ Repro js-19 đạt kỳ vọng: lỗi async chỉ tới unhandledrejection, lỗi script khác origin bị ẩn cho tới khi có crossorigin + CORS
```
