---
id: fsd-07
mang: fe-system-design
tang: sau
tags: [offline-first, indexeddb, outbox, idempotency-key, dong-bo]
lien-quan: [web-04, react-24, react-25, fsd-06]
cap-nhat: 2026-12-14
---

:::vi
# Ứng dụng kiểm kê dùng offline cả ngày: phiếu bị tạo hai lần, vài phiếu biến mất, thiết kế lại outbox và đồng bộ
## Tình huống
Đề bài: một ứng dụng web kiểm kê cho nhân viên kho, cả ngày làm việc trong kho gần như không có sóng. Mỗi lần quét kệ tạo một phiếu kiểm. Bản hiện tại làm thế này: bấm Lưu thì gọi `POST /phieu`; nếu `navigator.onLine` là `false` thì đẩy phiếu vào một mảng trong IndexedDB; khi sự kiện `online` bắn thì gửi lần lượt từng phiếu, gửi xong thì xóa khỏi mảng.

Sau một tuần chạy thử, đối soát cho thấy khoảng 3% phiếu bị tạo hai lần ở server và khoảng 1% phiếu không bao giờ tới server {e13}. Vài máy trong kho còn báo là đang online dù mạng nội bộ của kho không ra được Internet.
## Câu hỏi
Bạn thiết kế lại phần ghi offline và đồng bộ thế nào để không mất phiếu và không trùng phiếu? Chọn gì, và đánh đổi gì?
## Sơ đồ
Luồng ghi và đồng bộ sau khi thiết kế lại:

```mermaid
flowchart LR
  UI["Bấm Lưu"] --> TX["Một transaction: ghi phiếu và thêm vào outbox"]
  TX --> IDB["IndexedDB: phiếu cục bộ"]
  TX --> OB["Outbox: thao tác có id làm Idempotency-Key"]
  TRG["Mở app, online, tab hiện lại, định kỳ, Background Sync nếu có"] --> SY["Một tab giữ lock và xả outbox"]
  OB --> SY
  SY -->|"POST kèm Idempotency-Key"| API["Server"]
  API -->|"2xx: xóa khỏi outbox"| OB
  API -->|"Lỗi mạng hoặc 5xx: giữ lại, thử lại có backoff"| SY
  API -->|"4xx vĩnh viễn: chuyển sang danh sách lỗi"| ERR["Người dùng xem và sửa"]
```

Vì sao phiếu bị trùng: request đã tới server nhưng response mất trên đường về:

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: POST /phieu, key a1
  S->>S: tạo phiếu 501, lưu key a1
  S--xC: response mất vì mạng chập chờn
  C->>S: gửi lại POST /phieu, key a1
  S-->>C: trả lại kết quả cũ, phiếu 501, không tạo mới
```
## Cách xử lý
**1. Làm rõ yêu cầu.** Hỏi: thao tác nào phải làm được khi offline (tạo phiếu, sửa số lượng, xóa); offline lâu nhất bao lâu; nhiều thiết bị có sửa cùng một bản ghi không; máy có dùng chung giữa nhiều người không; độ trễ đồng bộ chấp nhận được là bao nhiêu. Với đề này: tạo phiếu là chính, có sửa số lượng, offline cả ca, máy dùng chung theo ca.

**2. Khoanh vùng hai triệu chứng.** Trước khi sửa, ghi log đồng bộ cục bộ (cũng vào IndexedDB): mỗi lần xả hàng đợi, mỗi thao tác gửi đi, mã phản hồi; có mạng thì gửi log này lên. Đây là cách đo đề xuất {e14}.

- **Phiếu trùng.** `POST` không phải phương thức idempotent {e7}. Request tới server, server tạo phiếu, nhưng response mất; client không biết nên gửi lại, và server tạo phiếu thứ hai.
- **Phiếu mất.** Có ba nghi phạm. Một: phiếu bị xóa khỏi mảng trước khi server xác nhận, hoặc ghi phiếu và ghi hàng đợi là hai bước rời nhau nên tab đóng giữa chừng thì lệch {e14}. Hai: dữ liệu mặc định ở chế độ best-effort, và trình duyệt có thể dọn dữ liệu best-effort mà không hỏi người dùng {e4}. Ba: chỉ xả hàng đợi ở sự kiện `online`. MDN nói kết nối tới LAN thường được coi là online dù LAN không ra Internet, và gọi thuộc tính này là "inherently unreliable" {e5}. Máy báo online nên không bao giờ có sự kiện `online` mới, hàng đợi nằm im {e14}.

**3. Phương án và quyết định.**

- **Đọc và ghi cục bộ trước: [[Offline-first]].** UI luôn đọc ghi IndexedDB; mạng chỉ là kênh đồng bộ nền {e14}.
- **Ghi phiếu và [[Outbox]] trong cùng một transaction.** Transaction của IndexedDB là một tập thao tác đọc ghi nguyên tử {e8}. Phạm vi của transaction được khai báo bằng mảng tên object store, nên một transaction `readwrite` trên cả `phieu` và `outbox` ghi cả hai hoặc không ghi gì {e9}.
- **Mỗi thao tác mang một [[Idempotency key]] sinh lúc tạo.** Bản nháp IETF định nghĩa header `Idempotency-Key` để làm các phương thức không idempotent như `POST` chịu lỗi được, và khuyên dùng UUID làm khóa {e7}. Server lưu khóa cùng kết quả; gửi lại cùng khóa thì trả kết quả cũ thay vì tạo mới. Dùng lại khóa với payload khác thì server nên trả `422`, gửi lại khi request gốc còn đang xử lý thì nên trả `409` {e7}.
- **Chỉ xóa khỏi outbox khi có xác nhận.** `2xx` thì xóa. Lỗi mạng hoặc `5xx` thì giữ lại và thử lại với [[Backoff]] có jitter, tức thêm ngẫu nhiên để rải các lần thử theo thời gian {e10}. Lỗi `4xx` vĩnh viễn thì chuyển sang danh sách lỗi để người dùng xem, không thử lại mãi {e14}.
- **Nhiều điểm kích hoạt đồng bộ.** Background Sync API cho phép hoãn việc tới khi có mạng ổn định, nhưng MDN đánh dấu nó là Limited availability, không phải Baseline {e6}. Nên xả outbox cả khi mở app, khi `online`, khi tab hiện lại và định kỳ lúc app mở; `navigator.onLine` chỉ dùng làm gợi ý hiển thị, MDN khuyên không tắt tính năng dựa vào nó {e5}. Nguồn sự thật là request thật thành công hay thất bại {e14}.
- **Chỉ một tab xả outbox.** MDN dùng đúng ví dụ này cho Web Locks: muốn chỉ một tab đồng bộ dữ liệu giữa mạng và IndexedDB thì mỗi tab thử lấy cùng một lock, chỉ một tab thành công {e11}. Idempotency key vẫn là lưới an toàn nếu hai lần gửi lỡ trùng nhau.
- **Xin persistent storage.** `navigator.storage.persist()` xin quyền dùng persistent storage và trả về promise resolve `true` hoặc `false`; trình duyệt có thể không chấp nhận {e3}. Nhận `false` mà outbox còn thao tác thì hiện cảnh báo "còn N phiếu chưa đồng bộ" {e14}.
- **Xung đột khi sửa số lượng.** Phiếu tạo mới không xung đột vì mỗi phiếu có id riêng do client sinh. Sửa số lượng thì gửi kèm `If-Match` với phiên bản đã đọc; không khớp thì server trả `412 Precondition Failed`, và đây là cách tránh lost update {e12}. Khi nhận `412`, client đưa bản ghi vào danh sách xung đột cho người dùng chọn {e14}.

**4. Kiểm chứng.** Viết test e2e bằng Playwright. `browserContext.setOffline(true)` giả lập mất mạng cho cả context {e15}. Kịch bản: offline, tạo 50 phiếu, tải lại trang, đóng mở lại, bật mạng, rồi kiểm số phiếu ở server đúng bằng 50. Thêm một kịch bản tiêm lỗi: chặn request bằng `page.route`, dùng `route.fetch()` cho request đi tới server thật, rồi `route.abort()` để client không nhận được response {e16}. Client gửi lại và server vẫn chỉ có một phiếu. Trên production, theo dõi số thao tác tồn trong outbox và tuổi của thao tác cũ nhất theo thiết bị {e14}.
## Bẫy: cách sửa hiển nhiên mà sai
**Chống trùng bằng cách so nội dung ở server.** Mid-level hay đề xuất: server bỏ phiếu mới nếu đã có phiếu cùng mã kệ, cùng số lượng, trong vài phút gần đây. Nhưng hai lần quét giống hệt nhau có thể đều hợp lệ, nên cách này gộp nhầm phiếu thật, còn lần gửi lại sau khoảng thời gian đó vẫn bị trùng. Khóa phải là danh tính của thao tác, do client sinh lúc tạo, đúng như định nghĩa idempotency key là giá trị duy nhất do client sinh để server nhận ra các lần thử lại của cùng một request {e7}. Việc đây là đề xuất hay gặp là nhận định kinh nghiệm {e14}.

**Trông vào Background Sync hoặc sự kiện `online`.** Background Sync không chạy trên mọi trình duyệt lớn {e6}. `navigator.onLine` có thể báo online khi máy chỉ nối LAN không ra Internet {e5}. Cả hai chỉ là điểm kích hoạt thêm, không thể là đường đồng bộ duy nhất.
## Đánh đổi
- **Chi phí lớn nhất nằm ở đồng bộ và xung đột.** Outbox, idempotency ở server, di trú schema IndexedDB, màn hình xung đột đều là code phải viết và test. Chỉ chọn offline-first khi yêu cầu thật sự cần ghi lúc mất mạng; đây là nhận định thiết kế {e14}.
- **Server phải lưu khóa.** Idempotency cần server lưu khóa và kết quả trong một thời hạn, và từ chối khóa dùng lại với payload khác {e7}. Hết hạn lưu khóa mà client mới gửi lại thì vẫn có thể trùng, nên thời hạn lưu phải dài hơn thời gian offline lâu nhất {e14}.
- **Persistent storage không được bảo đảm.** Trình duyệt có thể từ chối `persist()` {e3}. Dữ liệu best-effort thì có thể bị dọn khi trình duyệt cần chỗ {e4}. Không có cách nào phía web cam kết tuyệt đối dữ liệu còn đó, nên đồng bộ sớm và hiện số thao tác chưa gửi là phần của thiết kế {e14}.
- **Không hợp với dữ liệu cần tức thời và chính xác.** Với số dư tài khoản hay tồn kho dùng để bán, hiện số cũ có thể nguy hiểm hơn hiện "mất mạng"; đây là nhận định thiết kế {e14}.
## Câu đào sâu
- **Sao không gửi `fetch` rồi xóa khỏi outbox ngay trong cùng transaction?** Transaction của IndexedDB tự commit nếu không có request mới nào khi nó còn active {e8}. Chờ `fetch` xong thì transaction đã commit, thao tác xóa sau đó lỗi. Làm hai bước: đọc thao tác, gửi, rồi mở transaction mới xóa theo id. Khoảng hở giữa hai bước an toàn nhờ idempotency key {e7}.
- **Hai tab cùng mở, cùng xả outbox?** Dùng Web Locks để chỉ một tab đồng bộ, đúng ví dụ của MDN {e11}. Nếu lock lỡ được cấp hai lần do lỗi logic, khóa idempotency khiến server trả lại kết quả cũ thay vì tạo bản ghi mới {e7}.
- **Đổi schema khi máy còn outbox chứa thao tác định dạng cũ?** Mỗi thao tác mang số phiên bản định dạng; bước nâng cấp IndexedDB chuyển đổi thao tác cũ, và server chấp nhận định dạng cũ trong một thời gian. Đây là thiết kế đề xuất {e14}.
- **Máy dùng chung theo ca: đăng xuất thì dữ liệu offline sao?** Nếu outbox còn thao tác thì chặn đăng xuất hoặc cảnh báo trước {e14}. Sau đó xóa dữ liệu của người dùng đó; trang xác nhận đăng xuất có thể gửi header `Clear-Site-Data` với `"storage"` để trình duyệt xóa dữ liệu lưu trữ của site {e2}.
- **Hai thiết bị cùng sửa số lượng một kệ khi offline?** `If-Match` biến xung đột thành `412` thay vì ghi đè im lặng {e12}. Có cách tránh xung đột từ gốc: lưu thao tác dạng chênh lệch (thêm 3, bớt 1) thay vì số tuyệt đối, vì phép cộng không phụ thuộc thứ tự; đây là nhận định thiết kế {e14}.
## Trả lời mẫu 60 giây
Hai triệu chứng có hai gốc. Trùng phiếu vì POST không idempotent: request tới server nhưng response mất, client gửi lại {e7}. Mất phiếu vì xóa khỏi hàng đợi trước khi có xác nhận, vì dữ liệu best-effort có thể bị dọn, và vì chỉ đồng bộ ở sự kiện online, trong khi navigator.onLine không đáng tin {e4} {e5}. Tôi thiết kế lại theo offline-first: ghi phiếu và outbox trong cùng một transaction IndexedDB {e8}. Mỗi thao tác mang một UUID làm Idempotency-Key, và chỉ xóa khỏi outbox khi server xác nhận {e7}. Đồng bộ khi mở app, khi online, khi tab hiện lại, vì Background Sync chưa phải Baseline {e6}. Tôi kiểm bằng Playwright: offline, tạo phiếu, cắt response giữa chừng, rồi đếm phiếu ở server {e15} {e16}. Cái giá là server phải lưu khóa và phải có màn hình xung đột.
:::

:::en
# An inventory app used offline all day: some records created twice, some lost, redesigning the outbox and sync
## Scenario
The setup: a web app for warehouse staff doing stock counts, working all day in a warehouse with almost no signal. Each shelf scan creates a count record. The current version works like this: pressing Save calls `POST /phieu`; if `navigator.onLine` is `false`, the record goes into an array in IndexedDB; when the `online` event fires, it sends the records one by one and removes each from the array once sent.

After a week of trial, reconciliation shows about 3% of records created twice on the server and about 1% that never reach it {e13}. Some devices also report being online even though the warehouse's internal network cannot reach the Internet.
## Question
How do you redesign offline writes and sync so that no record is lost and none is duplicated? What do you choose, and what does it cost?
## Diagram
The write and sync flow after the redesign:

```mermaid
flowchart LR
  UI["Press Save"] --> TX["One transaction: write the record and add to the outbox"]
  TX --> IDB["IndexedDB: local records"]
  TX --> OB["Outbox: operations with an id used as Idempotency-Key"]
  TRG["App open, online, tab visible, periodic, Background Sync if available"] --> SY["One tab holds the lock and drains the outbox"]
  OB --> SY
  SY -->|"POST with Idempotency-Key"| API["Server"]
  API -->|"2xx: remove from outbox"| OB
  API -->|"Network error or 5xx: keep, retry with backoff"| SY
  API -->|"Permanent 4xx: move to the error list"| ERR["User reviews and fixes"]
```

Why records get duplicated: the request reached the server but the response was lost on the way back:

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: POST /phieu, key a1
  S->>S: creates record 501, stores key a1
  S--xC: response lost on a flaky network
  C->>S: resends POST /phieu, key a1
  S-->>C: returns the stored result, record 501, nothing new
```
## How to approach it
**1. Clarify requirements.** Ask: which operations must work offline (create, edit quantity, delete); the longest offline period; whether several devices edit the same record; whether devices are shared between people; and what sync delay is acceptable. Here: creating records is the main job, quantities get edited, devices are offline for a whole shift, and devices are shared per shift.

**2. Narrow down the two symptoms.** Before fixing anything, keep a local sync log (also in IndexedDB): each queue drain, each operation sent, each response code; upload it when online. This is a proposed way to measure {e14}.

- **Duplicates.** `POST` is not an idempotent method {e7}. The request reaches the server, the server creates a record, but the response is lost; the client cannot tell, so it resends, and the server creates a second record.
- **Lost records.** There are three suspects. One: a record is removed from the array before the server confirms it, or writing the record and writing the queue are two separate steps, so a tab closed in between leaves them out of sync {e14}. Two: data is best-effort by default, and the browser can evict best-effort data without asking the user {e4}. Three: the queue is only drained on the `online` event. MDN says a connection to a LAN is generally considered online even if the LAN has no Internet access, and calls the property "inherently unreliable" {e5}. A device that reports online never gets a new `online` event, so the queue just sits there {e14}.

**3. Options and decision.**

- **Read and write locally first: [[Offline-first]].** The UI always reads and writes IndexedDB; the network is only a background sync channel {e14}.
- **Write the record and the [[Outbox]] entry in one transaction.** An IndexedDB transaction is an atomic set of data-access and data-modification operations {e8}. A transaction's scope is declared as an array of object store names, so one `readwrite` transaction over both `phieu` and `outbox` writes both or neither {e9}.
- **Every operation carries an [[Idempotency key]] generated at creation.** The IETF draft defines the `Idempotency-Key` header to make non-idempotent methods such as `POST` fault-tolerant, and recommends a UUID as the key {e7}. The server stores the key with the result; a resend with the same key returns the stored result instead of creating a new record. Reusing a key with a different payload should get a `422`, and a retry while the original request is still being processed should get a `409` {e7}.
- **Remove from the outbox only on confirmation.** On `2xx`, remove it. On a network error or `5xx`, keep it and retry with [[Backoff]] plus jitter, which adds randomness to spread the retries out in time {e10}. On a permanent `4xx`, move it to an error list for the user to review instead of retrying forever {e14}.
- **Several sync triggers.** The Background Sync API lets you defer work until there is a stable network connection, but MDN marks it as Limited availability, not Baseline {e6}. So also drain the outbox on app open, on `online`, when the tab becomes visible, and periodically while the app is open; use `navigator.onLine` only as a display hint, since MDN advises against disabling features based on it {e5}. The source of truth is whether a real request succeeds or fails {e14}.
- **Only one tab drains the outbox.** MDN uses exactly this example for Web Locks: to make sure only one tab is syncing data between the network and IndexedDB, each tab tries to acquire the same lock and only one succeeds {e11}. The idempotency key is still the safety net if two sends ever overlap.
- **Ask for persistent storage.** `navigator.storage.persist()` requests permission to use persistent storage and returns a promise that resolves to `true` or `false`; the browser may not honor the request {e3}. If it returns `false` while the outbox is not empty, show a warning such as "N records not yet synced" {e14}.
- **Conflicts when editing quantities.** New records do not conflict because each has its own client-generated id. For quantity edits, send `If-Match` with the version that was read; if it does not match, the server returns `412 Precondition Failed`, which is how you prevent the lost update problem {e12}. On a `412`, the client puts the record on a conflict list for the user to resolve {e14}.

**4. Verify.** Write an e2e test with Playwright. `browserContext.setOffline(true)` emulates the network being offline for the whole context {e15}. Scenario: go offline, create 50 records, reload the page, close and reopen, go back online, then check the server has exactly 50. Add a fault-injection scenario: intercept the request with `page.route`, let it reach the real server with `route.fetch()`, then call `route.abort()` so the client never receives the response {e16}. The client resends and the server still has only one record. In production, watch the number of pending operations in the outbox and the age of the oldest one per device {e14}.
## Trap: the obvious fix that is wrong
**De-duplicating by content on the server.** A common mid-level proposal: the server drops a new record if one with the same shelf code and quantity arrived in the last few minutes. But two identical scans can both be legitimate, so this merges real records, and a resend after that window is still duplicated. The key must be the identity of the operation, generated by the client at creation, which is exactly how an idempotency key is defined: a unique value generated by the client so the server can recognize retries of the same request {e7}. That this proposal is common is an experience-based observation {e14}.

**Relying on Background Sync or the `online` event.** Background Sync does not work in some of the most widely used browsers {e6}. `navigator.onLine` can report online when the device only has a LAN without Internet {e5}. Both are only extra triggers and cannot be the only sync path.
## Trade-offs
- **The biggest cost is sync and conflicts.** The outbox, server-side idempotency, IndexedDB schema migrations and a conflict screen are all code to write and test. Only choose offline-first when you truly need writes while offline; this is a design observation {e14}.
- **The server must store keys.** Idempotency needs the server to store keys and results for a period, and to reject a reused key with a different payload {e7}. If a client resends after the key has expired, you can still get a duplicate, so the retention period must be longer than the longest offline period {e14}.
- **Persistent storage is not guaranteed.** The browser may refuse `persist()` {e3}. Best-effort data can be evicted when the browser needs space {e4}. Nothing on the web side guarantees the data stays, so syncing early and showing the count of unsent operations is part of the design {e14}.
- **Not suited to data that must be current and exact.** For an account balance or stock that is being sold, showing an old number can be more dangerous than showing "offline"; this is a design observation {e14}.
## Follow-up questions
- **Why not call `fetch` and remove from the outbox inside the same transaction?** An IndexedDB transaction auto-commits if no new requests are made while it is active {e8}. By the time `fetch` finishes, the transaction has committed and the later delete fails. Do it in two steps: read the operation, send it, then open a new transaction to delete it by id. The gap between the steps is safe thanks to the idempotency key {e7}.
- **Two tabs open, both draining the outbox?** Use Web Locks so only one tab syncs, exactly MDN's example {e11}. If a logic bug ever grants it twice, the idempotency key makes the server return the stored result instead of creating a new record {e7}.
- **The schema changes while a device still has old-format operations in its outbox?** Each operation carries a format version; the IndexedDB upgrade step converts old operations, and the server accepts the old format for a while. This is a proposed design {e14}.
- **Devices shared per shift: what happens to offline data on logout?** If the outbox still has operations, block logout or warn first {e14}. Then clear that user's data; the page confirming logout can send the `Clear-Site-Data` header with `"storage"` so the browser removes the site's stored data {e2}.
- **Two devices edit the same shelf's quantity while offline?** `If-Match` turns the conflict into a `412` instead of a silent overwrite {e12}. You can also avoid the conflict at the source: store operations as deltas (add 3, remove 1) instead of absolute numbers, since addition does not depend on order; this is a design observation {e14}.
## 60-second model answer
The two symptoms have two causes. Duplicates come from POST not being idempotent: the request reaches the server, the response is lost, and the client resends {e7}. Lost records come from removing items before confirmation, from best-effort storage that can be evicted, and from syncing only on the online event, while navigator.onLine is unreliable {e4} {e5}. I redesign it as offline-first: the record and its outbox entry are written in one IndexedDB transaction {e8}. Each operation carries a UUID as its Idempotency-Key and leaves the outbox only when the server confirms {e7}. Sync runs on app open, on online and when the tab becomes visible, because Background Sync is not Baseline {e6}. I verify with Playwright: go offline, create records, cut a response mid-flight, then count records on the server {e15} {e16}. The cost is that the server must store keys and we need a conflict screen.
:::

:::bang-chung
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Clear-Site-Data
  ghi-chu: "MDN Clear-Site-Data: header phản hồi báo client xóa dữ liệu duyệt web theo loại (cookies, storage, cache); ví dụ đặt header ở trang xác nhận đăng xuất, giá trị gồm \"storage\"."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist
  ghi-chu: "MDN persist(): \"requests permission to use persistent storage, and returns a Promise that resolves to true if permission is granted\"; \"The browser may or may not honor the request\"."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
  ghi-chu: "MDN Storage quotas and eviction criteria: \"The data stored in the browser by an origin is best-effort by default.\"; \"when the browser needs to evict best-effort data, it does so without interrupting the user\"."
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Navigator/onLine
  ghi-chu: "MDN navigator.onLine: \"connection to LAN is considered online, even though the LAN may not have Internet access\"; \"this property is inherently unreliable, and you should not disable features based on the online status\"."
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API
  ghi-chu: "MDN Background Synchronization API: \"defer tasks so that they can be run in a service worker once the user has a stable network connection\"; nhãn Limited availability, \"This feature is not Baseline because it does not work in some of the most widely-used browsers.\""
- id: e7
  loai: nguon
  url: https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/
  ghi-chu: "Bản nháp IETF (Active Internet-Draft, bản -09): \"The HTTP Idempotency-Key request header field can be used to make\" / \"non-idempotent HTTP methods such as POST or PATCH fault-tolerant.\"; \"An idempotency key is a unique value generated by the client which\" / \"the resource uses to recognize subsequent retries of the same\" request; \"It is RECOMMENDED that a UUID\"; theo RFC9110 \"methods POST and PATCH are not\" idempotent; mục Idempotency Key Validity and Expiry nói resource có thể xóa khóa khi hết hạn và \"SHOULD define\" / \"such expiration policy\"; khóa dùng lại với payload khác thì SHOULD trả 422, gửi lại khi request gốc đang xử lý thì SHOULD trả 409. Đây là bản nháp, chưa phải RFC."
- id: e8
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Basic_Terminology
  ghi-chu: "MDN IndexedDB terminology: transaction là \"An atomic set of data-access and data-modification operations on a particular database\"; \"transactions auto-commit if no new requests are made when the transaction is active\"."
- id: e9
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/transaction
  ghi-chu: "MDN IDBDatabase.transaction(): storeNames là \"The names of object stores that are in the scope of the new transaction, declared as an array of strings\"."
- id: e10
  loai: nguon
  url: https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter
  ghi-chu: "Bài của AWS (Builder Center): \"Jitter adds some amount of randomness to the backoff to spread the retries around in time.\""
- id: e11
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API
  ghi-chu: "MDN Web Locks API: \"if a web app running in multiple tabs wants to ensure that only one tab is syncing data between the network and Indexed DB, each tab could try to acquire a ... lock, but only one tab will succeed\"."
- id: e12
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/If-Match
  ghi-chu: "MDN If-Match: \"If the conditional does not match, the 412 Precondition Failed response is returned instead.\"; \"If-Match can be used to prevent the lost update problem\"."
- id: e13
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e14
  loai: chua-kiem
  ghi-chu: Nhận định thiết kế và kinh nghiệm (log đồng bộ cục bộ, nghi phạm mất dữ liệu, xử lý 4xx vĩnh viễn, cảnh báo khi persist bị từ chối, danh sách xung đột, chống trùng theo nội dung là đề xuất hay gặp, thời hạn lưu khóa, di trú định dạng thao tác, lưu dạng chênh lệch, chi phí của offline-first). Chưa đối chiếu với nguồn chính thức.
- id: e15
  loai: nguon
  url: https://playwright.dev/docs/api/class-browsercontext
  ghi-chu: "Playwright browserContext.setOffline(offline): \"Whether to emulate network being offline for the browser context.\""
- id: e16
  loai: nguon
  url: https://playwright.dev/docs/api/class-route
  ghi-chu: "Playwright Route: route.fetch() \"Performs the request and fetches result without fulfilling it\"; route.abort() \"Aborts the route's request.\""
:::
