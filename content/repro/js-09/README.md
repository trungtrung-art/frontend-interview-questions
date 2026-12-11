# Repro js-09: trang tổng quan gọi 20 API cùng lúc

## Mục đích

Cho thấy bằng số đếm phía server (không chỉ phía client) điều gì xảy ra khi một trang gọi 20 API bằng một `Promise.all`, và các cách xử lý:

- **`Promise.all`:** một API (`/fail`, trả 500) lỗi là promise gộp reject ngay với lỗi đó. Các response khác bị server giữ lại tới sau lúc reject, rồi mới được thả. Kỳ vọng: lúc reject chưa request nào xong, sau đó server vẫn chạy xong cả 19 request còn lại, không kết nối nào bị cắt. Reject sớm không hủy gì.
- **`Promise.allSettled`:** cùng 20 API đó, kết quả là 19 `fulfilled` và 1 `rejected`, đủ để hiển thị một phần trang.
- **Giới hạn đồng thời:** server đếm số request đang xử lý cùng lúc. Không giới hạn thì server thấy hơn 4 (thực tế 20). Qua một hàng đợi tự viết giới hạn 4 (cùng ý tưởng với `p-limit`) thì không quá 4, và tổng thời gian không thể dưới 5 đợt × 100 ms vì mỗi API trả lời sau 100 ms.
- **Rời trang (`abort()`):** không giới hạn thì cả 20 request đã tới backend trước khi kịp hủy, server thấy 20 kết nối bị cắt. Có giới hạn 4 thì backend chỉ nhận 4 request, 16 request còn trong hàng đợi không bao giờ được gửi. Cả hai trường hợp, 20 lời gọi đều reject với `AbortError`.
- **Timeout từng request:** mỗi request dùng `AbortSignal.any([page.signal, AbortSignal.timeout(300)])`. API treo (`/hang`) reject với `TimeoutError`, các API khác vẫn thành công, signal của trang không bị hủy. Rời trang trước khi hết giờ thì lỗi là `AbortError`.
- **React StrictMode ở dev (mount, cleanup, mount lại):** mô phỏng effect chạy hai lần, cleanup gọi `abort()`. Nếu `AbortController` tạo một lần ngoài effect thì sau cleanup đầu nó đã bị hủy, lần mount thứ hai cả 3 lời gọi reject `AbortError` ngay và backend không nhận request nào. Lý do của `abort()` không truyền lý do là `AbortError`. Tạo controller mới trong mỗi lần chạy effect thì lần mount thứ hai chạy bình thường.
- **Thứ tự vào hàng đợi:** 2 API bắt buộc (`/me`, `/kpi`) và 18 khối phụ, giới hạn 4, gọi cả hai nhóm ngay (không chờ nhóm bắt buộc xong mới gọi khối phụ). Nhóm bắt buộc vào hàng đợi trước thì xong ngay trong đợt đầu (lúc đó server mới xong tối đa 4 request, khoảng 100 ms). Vào sau thì phải chờ gần hết hàng đợi (ít nhất 400 ms). Tổng thời gian xong cả 20 API vẫn ít nhất 500 ms dù thứ tự nào.
- **API bắt buộc lỗi rồi `page.abort()`:** nhóm bắt buộc là `/fail` và `/kpi`. Bắt lỗi của `Promise.all` rồi gọi `page.abort()`: backend chỉ nhận tối đa 5 request, cả 18 khối phụ reject `AbortError`.
- **Rời trang khi nhóm bắt buộc còn chạy:** `catch` của `Promise.all` nhóm bắt buộc kiểm `err.name === 'AbortError'` thì bỏ qua (người dùng đã rời trang), không hiện màn hình lỗi; lỗi khác mới gọi `page.abort()` và báo lỗi.
- **Timeout tạo ở đâu:** giới hạn 1, 6 request, mỗi request 100 ms, timeout 350 ms. Tạo `AbortSignal.timeout` lúc xếp hàng thì đồng hồ chạy cả khi request còn chờ, ba request cuối (phải chờ 300, 400 và 500 ms nên xong sớm nhất ở mốc 400, 500 và 600 ms, đều quá 350 ms) bị `TimeoutError` oan. Tạo bên trong hàm truyền cho hàng đợi thì cả 6 đều ok.

Server HTTP thật trên `127.0.0.1`, client là `fetch` có sẵn của Node. Các khẳng định về thứ tự dùng chế độ "giữ response tới khi repro thả", nên không phụ thuộc tốc độ máy. Các ngưỡng thời gian chủ yếu là cận dưới (giới hạn 4 phải mất ít nhất 500 ms), luôn đúng nếu giới hạn hoạt động. Phần thứ tự vào hàng đợi kiểm bằng số request server đã xong, không bằng đồng hồ. Phần timeout tạo ở đâu có biên rộng: mỗi request 100 ms so với timeout 350 ms, còn ba request cuối xong sớm nhất ở mốc 400, 500 và 600 ms. Chỉ kiểm hai request đầu (xong ở 100 và 200 ms), không kiểm request thứ ba (xong ở 300 ms, sát timeout).

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-09
node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên (có sẵn `fetch`, `AbortSignal.any`, `AbortSignal.timeout`). Không cần mạng. Chạy khoảng bốn giây.

## Kết quả kỳ vọng

- `Promise.all`: reject với `HTTP 500 ở /fail`; lúc reject server mới xong 0 request; sau đó server chạy xong 19/19 request còn lại, 0 kết nối bị cắt.
- `Promise.allSettled`: 19 khối hiển thị được, 1 khối lỗi.
- Không giới hạn: server thấy hơn 4 request cùng lúc. Giới hạn 4: tối đa 4, tổng ít nhất 500 ms.
- Rời trang, không giới hạn: backend nhận 20 request, 20 `AbortError`. Rời trang, giới hạn 4: backend nhận 4 request, 20 `AbortError`.
- Timeout: `["ok","ok","TimeoutError","ok"]`, signal của trang không bị hủy. Rời trang trước timeout: `AbortError`.
- StrictMode, controller tạo một lần: lần mount thứ hai `["AbortError","AbortError","AbortError"]`, backend nhận thêm 0 request, lý do là `AbortError`. Controller tạo trong effect: `["ok","ok","ok"]`.
- Bắt buộc vào trước: xong khi server mới xong tối đa 4 request. Bắt buộc vào sau: xong khi server đã xong ít nhất 15 request, sau ít nhất 400 ms. Tổng vẫn ít nhất 500 ms.
- Bắt buộc lỗi rồi `page.abort()`: lỗi `HTTP 500 ở /fail`, backend nhận tối đa 5 request, 18/18 khối phụ `AbortError`.
- Rời trang khi `/me` đang chạy: `catch` bỏ qua `AbortError`, trả về `bỏ qua` chứ không hiện màn hình lỗi.
- Timeout tạo lúc xếp hàng: hai request đầu `ok`, ba request cuối `TimeoutError`. Timeout tạo trong hàm của hàng đợi: 6 `ok`.
- Dòng cuối là `✓ Repro js-09 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11 (thời gian tổng khác nhau giữa các máy, các số đếm thì không):

```text
[Promise.all] reject với "HTTP 500 ở /fail"; lúc reject server mới xong 0 request; sau đó server vẫn chạy xong 19/19 request còn lại, bị cắt sớm: 0
[Promise.allSettled] 19 khối hiển thị được, 1 khối lỗi: ["HTTP 500 ở /fail"]
[không giới hạn] server thấy tối đa 20 request cùng lúc; tổng 122 ms
[giới hạn 4] server thấy tối đa 4 request cùng lúc; tổng 554 ms
[rời trang, không giới hạn] backend đã nhận 20 request; 20 AbortError; server thấy 20 kết nối bị cắt
[rời trang, giới hạn 4] backend chỉ nhận 4 request (trước khi hủy: 4); 16 request trong hàng đợi không được gửi; 20 AbortError
[timeout 300 ms] kết quả: ["ok","ok","TimeoutError","ok"]; signal của trang bị hủy: false
[rời trang trước timeout] lỗi: AbortError
[StrictMode, controller tạo một lần] lần mount thứ hai: ["AbortError","AbortError","AbortError"]; backend nhận thêm 0 request; lý do của abort() không truyền lý do: AbortError
[StrictMode, controller tạo trong effect] lần mount thứ hai: ["ok","ok","ok"]
[giới hạn 4, bắt buộc vào trước] nhóm bắt buộc xong sau 108 ms, lúc đó server mới xong 4 request; tổng 542 ms
[giới hạn 4, bắt buộc vào sau] nhóm bắt buộc xong sau 541 ms, lúc đó server đã xong 20 request; tổng 541 ms
[bắt buộc lỗi → page.abort()] lỗi: "HTTP 500 ở /fail"; backend chỉ nhận 4/20 request; 18/18 khối phụ reject AbortError
[rời trang khi /me đang chạy] catch trả về: bỏ qua
[timeout tạo lúc xếp hàng] ["ok","ok","ok","TimeoutError","TimeoutError","TimeoutError"]
[timeout tạo trong hàm của limit] ["ok","ok","ok","ok","ok","ok"]
✓ Repro js-09 đạt kỳ vọng: Promise.all reject sớm mà không hủy request nào; allSettled hiển thị được 19/20; giới hạn 4 giữ backend ở tối đa 4 request cùng lúc; hủy khi rời trang chặn được request còn trong hàng đợi; TimeoutError và AbortError phân biệt được; StrictMode cần controller mới mỗi lần chạy effect; API bắt buộc vào hàng đợi trước thì xong ngay đợt đầu; lỗi bắt buộc + page.abort() chặn khối phụ; rời trang thì catch bỏ qua AbortError; timeout phải tạo trong hàm của limit
```
