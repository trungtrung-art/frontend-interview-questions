---
id: web-04
mang: trinh-duyet
tang: sau
tags: [indexeddb, storage-quota, eviction, persistent-storage, localstorage, offline]
lien-quan: [web-05]
cap-nhat: 2026-12-14
---

:::vi
# Bản nháp soạn offline tự mất trên iPhone sau vài ngày: eviction, persist() và vì sao chuyển sang localStorage không cứu được
## Tình huống
Đề bài: ứng dụng soạn ghi chú lưu bản nháp offline trong IndexedDB. Có ba loại báo lỗi:

- Người dùng iPhone mở lại app sau khoảng một tuần thì toàn bộ bản nháp biến mất.
- Vài người dùng desktop mất dữ liệu sau khi ổ đĩa gần đầy.
- Thỉnh thoảng bản nháp được lưu nhưng thiếu phần metadata, console có `TransactionInactiveError`. Đoạn code lưu:

```js
const tx = db.transaction('drafts', 'readwrite');
const store = tx.objectStore('drafts');
store.put(draft, id);
await fetch('/api/sync', { method: 'POST', body: JSON.stringify(draft) });
store.put(meta, `meta:${id}`); // TransactionInactiveError
```

Một thành viên đề xuất: "IndexedDB phức tạp quá, chuyển hết sang `localStorage` cho chắc."
## Câu hỏi
Vì sao dữ liệu IndexedDB bị xóa mà app không làm gì? Bạn đo và sửa thế nào, vì sao chuyển sang `localStorage` không giải quyết được, và lỗi `TransactionInactiveError` đến từ đâu?
## Sơ đồ
Ba đường dẫn tới việc trình duyệt tự xóa dữ liệu, và chỗ `persist()` can thiệp {e1}:

```mermaid
flowchart TD
  D["Dữ liệu của origin, mặc định best-effort"] --> P{"Đang ở chế độ persistent?"}
  P -->|"Có"| K["Chỉ bị xóa khi người dùng tự xóa"]
  P -->|"Không"| C{"Điều kiện nào xảy ra?"}
  C -->|"Đĩa sắp đầy hoặc vượt tổng dung lượng trình duyệt cho phép"| L["Xóa theo LRU từng origin"]
  C -->|"Safari, 7 ngày dùng trình duyệt không tương tác"| S["Xóa dữ liệu do script tạo"]
  L --> A["Xóa toàn bộ dữ liệu của origin cùng lúc"]
  S --> A
```

Vòng đời transaction IndexedDB và vì sao `await fetch` ở giữa làm hỏng nó {e3}:

```mermaid
stateDiagram-v2
  [*] --> Active: db.transaction
  Active --> Active: put trong callback, còn request chờ
  Active --> Inactive: quay về event loop, không còn request chờ
  Inactive --> Committed: tự commit
  Inactive --> Loi: put sau await fetch
  Loi --> [*]: TransactionInactiveError
  Committed --> [*]: sự kiện complete
```
## Cách xử lý
**1. Đo.** Lúc khởi động, gửi về telemetry kết quả `navigator.storage.persisted()`, cho biết dữ liệu của site đã được đánh dấu persistent hay chưa {e2}. Gửi kèm `navigator.storage.estimate()`, nhưng nhớ đây chỉ là ước lượng, trình duyệt còn cố ý độn kích thước dữ liệu từ origin khác {e1}. Ghi thêm thời điểm mở app gần nhất và nền tảng, để so nhóm mất dữ liệu với nhóm không mất.

**2. Khoanh vùng.** Mặc định dữ liệu của origin là [[Best-effort storage]]: nó chỉ còn khi origin dưới quota, máy còn đủ chỗ và người dùng không tự xóa {e1}. Khớp từng triệu chứng với quy tắc [[Eviction]]:

- **iPhone sau một tuần:** khi bật chống theo dõi chéo site, Safari xóa dữ liệu do script tạo của origin không có tương tác như click hay tap trong 7 ngày dùng trình duyệt gần nhất {e1}.
- **Desktop khi đĩa đầy:** khi thiếu chỗ, trình duyệt xóa dữ liệu theo LRU, origin ít dùng nhất bị xóa trước, và cơ chế này bỏ qua origin đã được cấp persistent {e1}.
- **Mất sạch chứ không mất một phần:** khi xóa, trình duyệt xóa toàn bộ dữ liệu của origin cùng lúc, cả IndexedDB lẫn Cache API {e1}.
- **`TransactionInactiveError`:** transaction gắn chặt với event loop. Quay về event loop mà không có request nào đang chờ thì transaction thành inactive {e3}. `await fetch()` chính là quay về event loop, nên `put` thứ hai chạy trên transaction đã inactive {e3}.

**3. Sửa.**

- **Xin [[Persistent storage]] đúng lúc.** Dữ liệu persistent chỉ bị xóa khi người dùng tự xóa {e1}. Gọi `navigator.storage.persist()` khi người dùng lưu dữ liệu quan trọng, tốt nhất trong một thao tác của người dùng, không gọi lúc tải trang {e2}.
- **Không coi client là nơi lưu cuối cùng.** Persistent storage dành cho dữ liệu không được lưu ở nơi khác {e1}. Với bản nháp, đồng bộ lên server khi có mạng và chỉ coi IndexedDB là bộ đệm offline; đây là nhận định thiết kế từ kinh nghiệm {e6}.
- **Bắt lỗi quota.** Ghi vượt quota của origin qua IndexedDB hay Cache thì thất bại với `QuotaExceededError` {e1}. Bọc lệnh ghi bằng `try/catch` và báo người dùng thay vì nuốt lỗi.
- **Sửa transaction:** làm việc mạng trước hoặc sau, mọi `put` của một transaction gửi liền nhau, không `await` thứ không phải IndexedDB ở giữa {e3}.

```js
async function saveDraft(db, id, draft, meta) {
  const tx = db.transaction('drafts', 'readwrite');
  tx.objectStore('drafts').put(draft, id);
  tx.objectStore('drafts').put(meta, `meta:${id}`); // cùng lượt, transaction còn active
  await new Promise((ok, fail) => { tx.oncomplete = ok; tx.onerror = () => fail(tx.error); });
  if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  queueSync(id); // đồng bộ lên server ngoài transaction
}
```

**4. Kiểm lại.** Theo dõi tỉ lệ `persisted() === true` theo nền tảng trong telemetry, và tỉ lệ báo mất bản nháp trước và sau bản sửa {e2}. Viết test giả `QuotaExceededError` ở lớp lưu trữ để kiểm nhánh báo lỗi; cách test này là đề xuất, chưa chạy {e6}.
## Bẫy: cách sửa hiển nhiên mà sai
**Chuyển sang `localStorage`.** Nó không thoát khỏi eviction: quy tắc 7 ngày của Safari áp cho mọi dữ liệu do script tạo, và cookie do server đặt mới được miễn {e1}. Danh sách thứ được persistent storage bảo vệ cũng có Local Storage, tức nó nằm chung chế độ best-effort với IndexedDB {e2}. Thêm nữa, `localStorage` chỉ lưu cặp khóa, giá trị kiểu chuỗi {e1}. Nó giới hạn 5 MiB mỗi origin, vượt thì ném `QuotaExceededError` {e1}. Mọi thao tác đọc, ghi đều đồng bộ, chặn JavaScript khác cho tới khi xong, nên ghi bản nháp lớn trên luồng chính làm giao diện khựng {e4}.

**Gọi `persist()` ngay lúc tải trang.** web.dev khuyên không làm vậy: trình duyệt có thể hỏi người dùng, mà người dùng chưa làm gì cần lưu thì dễ thấy khó hiểu và từ chối {e2}. Nếu bị từ chối thì cũng đừng hỏi lại ngay ở lần lưu kế tiếp {e2}.
## Đánh đổi
- **Persistent storage không có đường lùi:** hiện chưa có cách bằng code để báo trình duyệt rằng bạn không cần persistent nữa {e2}. Dữ liệu persistent chỉ mất khi người dùng tự xóa, nên app phải tự dọn dữ liệu cũ, nếu không nó chiếm chỗ mãi; đây là nhận định kinh nghiệm {e6}.
- **Không kiểm soát được kết quả:** Firefox hiện popup hỏi người dùng {e1}. Chrome tự quyết theo mức tương tác, việc site đã được cài hay bookmark, và quyền thông báo, không hiện gì {e2}. WebKit hiện cấp theo heuristic như việc site được mở dưới dạng Home Screen Web App {e5}.
- **Đồng bộ lên server** thêm logic xung đột khi sửa cùng bản nháp trên nhiều máy; chi phí này là nhận định kinh nghiệm {e6}.
- **Chế độ duyệt riêng tư:** quota có thể khác và dữ liệu thường bị xóa khi phiên kết thúc, persist không đổi được điều đó {e1}.
## Câu đào sâu
- **Trên iPhone, `persist()` trả `false` thì làm gì?** Điều này dự đoán được: WebKit hiện cấp persistent theo heuristic như việc site được mở dưới dạng Home Screen Web App {e5}. Khi đó chỉ còn cách giảm thiệt hại: đồng bộ sớm lên server và báo người dùng rằng bản nháp chưa đồng bộ có thể mất; đây là đề xuất thiết kế {e6}.
- **Chrome nói dữ liệu rất hiếm khi bị xóa, vậy có cần persist không?** MDN dẫn nghiên cứu của Chrome: site được ghé thường xuyên thì rất ít khả năng bị xóa dù ở best-effort {e1}. Nhưng người dùng iPhone một tuần không mở app chính là trường hợp "không ghé thường xuyên", và quy tắc 7 ngày của Safari là chủ động, không chờ đĩa đầy {e1}.
- **Mở bản app mới ở tab thứ hai với version DB cao hơn thì sao?** Mọi kết nối đang mở tới DB phải xác nhận trước khi nâng cấp; chừng nào chúng chưa đóng hay tải lại thì sự kiện `blocked` cứ được phát {e3}. Tab cũ cần lắng nghe `onversionchange` để đóng kết nối {e3}.
- **Sự kiện `complete` của transaction có nghĩa là dữ liệu đã nằm trên đĩa?** Không hẳn: từ Firefox 40, `complete` được phát sau khi hệ điều hành được yêu cầu ghi nhưng có thể trước khi dữ liệu thật sự được flush, nên mất điện đúng lúc có thể mất transaction {e3}. Trường hợp này hiếm, nhưng là lý do nữa để không coi client là nơi lưu cuối {e3}.
- **Dùng `estimate()` để quyết định còn chỗ ghi không?** Chỉ là số ước lượng, không phải giá trị thật {e1}. Vẫn phải bắt `QuotaExceededError` ở mỗi lần ghi {e1}.
## Trả lời mẫu 60 giây
Dữ liệu IndexedDB mặc định là best-effort, nên trình duyệt được tự xóa: Safari xóa dữ liệu do script tạo sau 7 ngày dùng trình duyệt không có tương tác, còn khi đĩa đầy thì trình duyệt xóa theo LRU, và luôn xóa cả origin một lúc {e1}. Tôi đo bằng persisted và estimate gửi về telemetry, rồi so nhóm mất dữ liệu với nhóm không mất {e2}. Cách sửa là xin persist khi người dùng lưu thứ quan trọng, bắt QuotaExceededError, và đồng bộ bản nháp lên server thay vì coi client là nơi lưu cuối {e1} {e2}. Chuyển sang localStorage không cứu được vì nó cũng bị xóa theo cùng quy tắc, lại đồng bộ và giới hạn 5 MiB {e1} {e4}. Lỗi TransactionInactiveError là do await fetch giữa transaction, nên tôi gửi mọi put liền nhau {e3}. Đánh đổi là persist không chắc được cấp, nhất là trên iPhone, nên server mới là nguồn thật {e5}.
:::

:::en
# Offline drafts vanish on iPhone after a few days: eviction, persist() and why switching to localStorage does not help
## Scenario
Problem statement: a note-taking app stores offline drafts in IndexedDB. There are three kinds of reports:

- iPhone users who reopen the app after about a week find all drafts gone.
- Some desktop users lose data after their disk gets nearly full.
- Occasionally a draft is saved but its metadata is missing, and the console shows `TransactionInactiveError`. The save code:

```js
const tx = db.transaction('drafts', 'readwrite');
const store = tx.objectStore('drafts');
store.put(draft, id);
await fetch('/api/sync', { method: 'POST', body: JSON.stringify(draft) });
store.put(meta, `meta:${id}`); // TransactionInactiveError
```

A teammate proposes: "IndexedDB is too complicated, let's move everything to `localStorage` to be safe."
## Question
Why is IndexedDB data deleted when the app does nothing? How do you measure and fix it, why does moving to `localStorage` not solve it, and where does `TransactionInactiveError` come from?
## Diagram
Three paths by which the browser deletes data on its own, and where `persist()` steps in {e1}:

```mermaid
flowchart TD
  D["Origin data, best-effort by default"] --> P{"In persistent mode?"}
  P -->|"Yes"| K["Only deleted when the user chooses"]
  P -->|"No"| C{"Which condition happens?"}
  C -->|"Disk almost full or browser total space exceeded"| L["Evict per origin by LRU"]
  C -->|"Safari, 7 days of browser use with no interaction"| S["Delete script-created data"]
  L --> A["Delete all of the origin's data at once"]
  S --> A
```

The IndexedDB transaction lifecycle and why an `await fetch` in the middle breaks it {e3}:

```mermaid
stateDiagram-v2
  [*] --> Active: db.transaction
  Active --> Active: put in a callback, requests pending
  Active --> Inactive: back to the event loop, no pending requests
  Inactive --> Committed: auto commit
  Inactive --> Failed: put after await fetch
  Failed --> [*]: TransactionInactiveError
  Committed --> [*]: complete event
```
## How to approach it
**1. Measure.** At startup, send `navigator.storage.persisted()` to telemetry; it tells whether the site's storage has been marked persistent {e2}. Send `navigator.storage.estimate()` too, but remember it is only an estimate, and browsers deliberately pad the size of cross-origin data {e1}. Also record the last time the app was opened and the platform, so you can compare users who lost data with those who did not.

**2. Narrow it down.** By default an origin's data is [[Best-effort storage]]: it survives only while the origin is under quota, the device has enough space and the user does not delete it {e1}. Match each symptom to an [[Eviction]] rule:

- **iPhone after a week:** with cross-site tracking prevention on, Safari deletes script-created data of an origin with no user interaction such as a click or tap in the last seven days of browser use {e1}.
- **Desktop when the disk is full:** under storage pressure, browsers evict by LRU, deleting the least recently used origin first, and this mechanism skips origins granted persistence {e1}.
- **Everything lost, not part of it:** when evicting, the browser deletes all of an origin's data at the same time, IndexedDB and Cache API alike {e1}.
- **`TransactionInactiveError`:** transactions are tied closely to the event loop. Returning to the event loop with no pending request makes the transaction inactive {e3}. `await fetch()` is exactly a return to the event loop, so the second `put` runs on an inactive transaction {e3}.

**3. Fix it.**

- **Request [[Persistent storage]] at the right moment.** Persistent data is only deleted if the user chooses to {e1}. Call `navigator.storage.persist()` when the user saves critical data, ideally inside a user gesture, not on page load {e2}.
- **Do not treat the client as the final store.** Persistent storage is meant for data not persisted anywhere else {e1}. For drafts, sync to the server when online and treat IndexedDB as an offline buffer; this is an experience-based design judgment {e6}.
- **Handle quota errors.** Storing more than the origin's quota through IndexedDB or Cache fails with `QuotaExceededError` {e1}. Wrap writes in `try/catch` and tell the user instead of swallowing the error.
- **Fix the transaction:** do network work before or after, issue all `put` calls of a transaction back to back, and never `await` something that is not IndexedDB in between {e3}.

```js
async function saveDraft(db, id, draft, meta) {
  const tx = db.transaction('drafts', 'readwrite');
  tx.objectStore('drafts').put(draft, id);
  tx.objectStore('drafts').put(meta, `meta:${id}`); // same turn, transaction still active
  await new Promise((ok, fail) => { tx.oncomplete = ok; tx.onerror = () => fail(tx.error); });
  if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  queueSync(id); // sync to the server outside the transaction
}
```

**4. Verify.** Track the share of `persisted() === true` per platform in telemetry, and the rate of lost-draft reports before and after the fix {e2}. Write a test that fakes `QuotaExceededError` in the storage layer to check the error branch; this test approach is a proposal, not run {e6}.
## Trap: the obvious fix that is wrong
**Moving to `localStorage`.** It does not escape eviction: Safari's seven-day rule applies to all data created from script, and only cookies set by the server are exempt {e1}. The list of what persistent storage protects also includes Local Storage, meaning it lives under the same best-effort regime as IndexedDB {e2}. On top of that, `localStorage` only stores string key/value pairs {e1}. It is limited to 5 MiB per origin and throws `QuotaExceededError` past that {e1}. Every read and write is synchronous and blocks other JavaScript until done, so writing a large draft on the main thread makes the UI stutter {e4}.

**Calling `persist()` right at page load.** web.dev advises against it: the browser may prompt the user, and a user who is not doing anything worth saving finds it confusing and will likely reject {e2}. If they decline, do not ask again on the very next save {e2}.
## Trade-offs
- **Persistent storage has no way back:** there is currently no programmatic way to tell the browser you no longer need persistent storage {e2}. Persistent data only goes away when the user deletes it, so the app must clean up old data itself or it occupies space forever; this is an experience-based observation {e6}.
- **You do not control the outcome:** Firefox shows a popup asking the user {e1}. Chrome decides on its own from site engagement, whether the site is installed or bookmarked, and notification permission, with no prompt {e2}. WebKit currently grants based on heuristics like whether the site is opened as a Home Screen Web App {e5}.
- **Syncing to a server** adds conflict handling when the same draft is edited on several devices; this cost is an experience-based observation {e6}.
- **Private browsing:** quotas may differ and data is usually deleted when the session ends, and persist cannot change that {e1}.
## Follow-up questions
- **On iPhone `persist()` returns `false`: what then?** That is predictable: WebKit currently grants persistence based on heuristics like being opened as a Home Screen Web App {e5}. Then all you can do is limit the damage: sync to the server early and tell the user that unsynced drafts may be lost; this is a design proposal {e6}.
- **Chrome says data is very rarely deleted, so is persist needed at all?** MDN cites Chrome research: a site visited regularly is very unlikely to be evicted even in best-effort mode {e1}. But an iPhone user who skips the app for a week is exactly the "not visited regularly" case, and Safari's seven-day rule is proactive, not waiting for a full disk {e1}.
- **A new app version opens in a second tab with a higher DB version: what happens?** All other open connections must acknowledge before the upgrade; until they close or reload, a `blocked` event keeps firing {e3}. The old tab needs an `onversionchange` handler that closes its connection {e3}.
- **Does the transaction's `complete` event mean the data is on disk?** Not exactly: since Firefox 40, `complete` fires after the OS has been told to write but possibly before the data is actually flushed, so a power loss at that moment can lose the transaction {e3}. It is rare, but one more reason not to treat the client as the final store {e3}.
- **Can you use `estimate()` to decide whether there is room to write?** It is only an estimate, not the actual value {e1}. You still have to catch `QuotaExceededError` on every write {e1}.
## 60-second model answer
IndexedDB data is best-effort by default, so the browser may delete it on its own: Safari removes script-created data after seven days of browser use without interaction, and under disk pressure browsers evict by LRU, always deleting a whole origin at once {e1}. I measure by sending persisted and estimate to telemetry and comparing users who lost data with those who did not {e2}. The fix is to request persist when the user saves something important, catch QuotaExceededError, and sync drafts to the server instead of treating the client as the final store {e1} {e2}. Moving to localStorage does not help because it is evicted under the same rules, and it is synchronous and capped at five mebibytes per origin {e1} {e4}. The TransactionInactiveError comes from awaiting fetch mid-transaction, so I issue all puts back to back {e3}. The trade-off is that persistence is not guaranteed, especially on iPhone, so the server stays the source of truth {e5}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
  ghi-chu: "MDN Storage quotas and eviction criteria: dữ liệu mặc định là best-effort, persistent chỉ bị xóa khi người dùng chọn; persist() cho dữ liệu không lưu ở nơi khác; Firefox hỏi bằng popup; nghiên cứu Chrome cho thấy dữ liệu rất hiếm khi bị xóa nếu site được ghé thường xuyên; duyệt riêng tư có quota khác và thường xóa khi kết thúc; Web Storage chỉ chuỗi, 5 MiB mỗi origin, vượt thì QuotaExceededError; IndexedDB, Cache vượt quota cũng QuotaExceededError; estimate() chỉ ước lượng, có độn dữ liệu khác origin; eviction theo LRU bỏ qua origin persistent; Safari xóa dữ liệu do script tạo sau 7 ngày không tương tác, cookie do server đặt được miễn; khi xóa thì xóa toàn bộ dữ liệu của origin cùng lúc."
- id: e2
  loai: nguon
  url: https://web.dev/articles/persistent-storage
  ghi-chu: "web.dev Persistent storage: persisted() cho biết đã persistent chưa, persist() để xin; xin khi người dùng lưu dữ liệu quan trọng, tốt nhất trong user gesture, không xin lúc tải trang, bị từ chối thì đừng hỏi lại ngay; Chrome tự quyết theo engagement, cài đặt hay bookmark, quyền thông báo; persistent bảo vệ Cache API, cookie, Local Storage, IndexedDB; không có cách bằng code để tắt persistent."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
  ghi-chu: "MDN Using IndexedDB: transaction gắn với event loop, quay về event loop mà không có request chờ thì inactive; nâng version khi tab khác còn mở kết nối thì phát blocked tới khi chúng đóng, dùng onversionchange; từ Firefox 40 sự kiện complete có thể phát trước khi dữ liệu thật sự flush xuống đĩa."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API
  ghi-chu: "MDN Web Storage API: sessionStorage và localStorage là đồng bộ, thao tác chặn JavaScript khác tới khi xong; IndexedDB là lựa chọn bất đồng bộ cho dữ liệu lớn."
- id: e5
  loai: nguon
  url: https://webkit.org/blog/14403/updates-to-storage-policy/
  ghi-chu: "Blog WebKit Updates to Storage Policy: origin ở persistent mode có thể được loại khỏi eviction; WebKit hiện cấp persist dựa trên heuristic như việc site được mở dưới dạng Home Screen Web App."
- id: e6
  loai: chua-kiem
  ghi-chu: "Nhận định thiết kế từ kinh nghiệm: đồng bộ bản nháp lên server và coi IndexedDB là bộ đệm, chi phí xử lý xung đột, việc app phải tự dọn dữ liệu persistent, cách test giả QuotaExceededError, và báo người dùng khi persist bị từ chối. Chưa kiểm bằng repro."
:::
