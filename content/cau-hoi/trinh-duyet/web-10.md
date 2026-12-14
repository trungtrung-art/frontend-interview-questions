---
id: web-10
mang: trinh-duyet
tang: sau
tags: [page-lifecycle, visibilitychange, send-beacon, tab-discard, timer-throttling]
lien-quan: [web-09, web-07, js-13]
cap-nhat: 2026-12-14
---

:::vi
# Người dùng mobile chuyển sang app camera rồi quay lại thì form trống, còn sự kiện rời trang không về tới analytics: lưu trạng thái theo Page Lifecycle
## Tình huống
Đề bài: một web app khai báo bồi thường bảo hiểm có form dài nhiều bước, người dùng phải rời trình duyệt để chụp ảnh giấy tờ bằng app camera rồi quay lại tải ảnh lên. Code hiện tại: tự lưu bản nháp bằng `setInterval` mỗi 30 giây, lưu thêm một lần trong `beforeunload`, và gửi sự kiện `form_abandon` cho analytics bằng `fetch` thường trong `unload` {e7}.

Hai phản ánh cùng lúc: người dùng Android báo có lúc quay lại thì trang tải lại và form trống trơn; dashboard cho thấy trên mobile, phần lớn phiên có sự kiện bắt đầu nhưng không có sự kiện kết thúc {e7}.
## Câu hỏi
Vì sao dữ liệu mất đúng lúc người dùng rời trình duyệt, và bạn thiết kế lại việc lưu bản nháp và gửi analytics theo vòng đời của trang thế nào?
## Sơ đồ
Các trạng thái của [[Page Lifecycle API]]; chuyển sang `hidden` là mốc cuối cùng quan sát được một cách tin cậy {e1}:

```mermaid
stateDiagram-v2
  [*] --> Active: tải xong, có focus
  Active --> Passive: mất focus
  Passive --> Active: có focus
  Passive --> Hidden: visibilitychange hidden
  Hidden --> Passive: visibilitychange visible
  Hidden --> Frozen: freeze, chỉ Chromium
  Frozen --> Hidden: resume
  Hidden --> Terminated: đóng tab, pagehide
  Frozen --> Discarded: hệ thống thiếu tài nguyên, không có sự kiện
  Hidden --> Discarded: không có sự kiện
  Discarded --> [*]
```

Việc cần làm ở mỗi mốc:

```mermaid
flowchart TD
  E["Sự kiện vòng đời"] --> V{"visibilityState là hidden?"}
  V -->|"Có"| S["Ghi bản nháp vào IndexedDB, gọi commit()"]
  S --> B["Gửi analytics đã gom bằng sendBeacon"]
  V -->|"Không, quay lại visible"| R["Tính lại đồng hồ, làm mới dữ liệu"]
  E --> L{"Tải trang"}
  L --> D["Luôn khôi phục bản nháp từ IndexedDB"]
  E --> U{"Có thay đổi chưa lưu?"}
  U -->|"Có"| A["Gắn beforeunload"]
  U -->|"Đã lưu"| X["Gỡ beforeunload"]
```
## Cách xử lý
**1. Đo.** Tách số phiên có sự kiện bắt đầu nhưng thiếu sự kiện kết thúc theo nền tảng và trình duyệt, để thấy mobile thiếu nhiều hơn hẳn; đây là cách đo tự đặt bằng dữ liệu [[RUM]] của chính app {e8}. Dựng lại lỗi trên desktop bằng trang `chrome://discards`: trang này cho bạn thật sự đóng băng hoặc gỡ (discard) bất kỳ tab nào đang mở {e1}. Trên Android, mở form, chuyển sang app khác, rồi đóng trình duyệt từ trình quản lý app.

**2. Khoanh vùng.** Ba chỗ dựa sai:

- **`beforeunload`, `pagehide`, `unload` không phát trong tình huống này.** Trên mobile, người dùng có thể đóng tab hoặc cả app trình duyệt mà các sự kiện đó không phát {e1}. MDN mô tả đúng kịch bản: người dùng chuyển sang app khác thay vì đóng tab, sau đó đóng app trình duyệt bằng trình quản lý app của điện thoại {e3}.
- **Trang bị gỡ khi đang ẩn.** Ở trạng thái discarded, không task, callback hay JavaScript nào chạy được, vì việc gỡ thường xảy ra khi tài nguyên đang thiếu {e1}. Tab vẫn hiện tiêu đề và favicon dù trang đã mất {e1}. Người dùng quay lại thì trang tải lại từ đầu, form trống.
- **Tự lưu bằng `setInterval` không chạy đúng nhịp khi tab ẩn.** Firefox desktop đặt thời gian chờ tối thiểu 1 giây cho tab không hoạt động, Firefox Android là 15 phút {e5}. Chrome ở mức intensive throttling, áp khi trang ẩn hơn 5 phút và chuỗi timer lồng nhau từ 5 cấp trở lên, chỉ kiểm timer mỗi phút một lần {e5}. Trang bị đóng băng thì timer và callback của fetch không chạy {e1}.

**3. Sửa: làm mọi việc "lần cuối" ở mốc `hidden`.**

- **Coi `hidden` là kết thúc phiên.** MDN nói chuyển sang `hidden` là sự kiện cuối cùng trang quan sát được một cách tin cậy, nên coi đó là lúc phiên có thể kết thúc và gửi analytics {e2}. `visibilitychange` sang `hidden` phát khi điều hướng đi, chuyển tab, đóng tab, thu nhỏ hay đóng trình duyệt, và trên mobile là khi chuyển sang app khác {e2}. Tài liệu Page Lifecycle khuyên ở mốc này lưu mọi trạng thái chưa lưu và gửi analytics chưa gửi {e1}.
- **Lưu bản nháp vào IndexedDB bằng `commit()`.** Ở trạng thái frozen và terminated, API bất đồng bộ không dùng được một cách tin cậy; `IDBTransaction.commit()` bắt đầu ghi ngay mà không chờ các sự kiện của request, nên là cách tin cậy để lưu trong listener `freeze` hay `visibilitychange` {e1}.
- **Gửi analytics bằng `navigator.sendBeacon`.** Nó gửi POST bất đồng bộ khi trình duyệt có cơ hội, không làm chậm việc rời trang {e3}. Tổng dữ liệu đang xếp hàng giới hạn 64 KiB, nên gom sự kiện lại và gửi gọn {e3}. Hàm trả `false` khi trình duyệt không xếp được dữ liệu vào hàng {e3}.
- **Khi tải trang, luôn khôi phục từ IndexedDB.** `document.wasDiscarded` chỉ có trên Chrome desktop, Android còn đang được theo dõi, nên đừng dựa vào nó để quyết định có khôi phục hay không {e1}.
- **`beforeunload` chỉ để hỏi xác nhận.** Chỉ gắn khi có thay đổi chưa lưu và gỡ khi đã lưu; gắn vô điều kiện có thể làm giảm hiệu năng {e1}.

```js
const events = [];
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden') return;
  const tx = db.transaction('drafts', 'readwrite');
  tx.objectStore('drafts').put(readForm(), 'claim');
  tx.commit();                                   // ghi ngay, không chờ thêm task
  if (events.length) {
    const ok = navigator.sendBeacon('/analytics', JSON.stringify(events));
    if (ok) events.length = 0;                   // false: giữ lại để gửi lần sau
  }
});
```

**4. Kiểm lại.** Dùng `chrome://discards` để discard tab đang điền form, quay lại và kiểm bản nháp được khôi phục {e1}. Lưu ý khi đã bắt đầu đóng băng hay gỡ trang, callback `onsuccess` của giao dịch có thể không chạy dù đã ghi xong, nên test phải tải lại trang để khẳng định dữ liệu đã lưu {e1}. Trên production, theo dõi tỉ lệ phiên có sự kiện kết thúc theo nền tảng trước và sau bản sửa; mức kỳ vọng chưa có số đo {e8}.
## Bẫy: cách sửa hiển nhiên mà sai
**Chuyển việc gửi từ `unload` sang `pagehide` hay `beforeunload`.** `pagehide` tốt hơn `unload` vì tương thích bfcache, nhưng vẫn mắc cùng vấn đề không tin cậy; MDN khuyên dùng `visibilitychange` {e3}. Gặp đúng kịch bản chuyển app rồi đóng trình duyệt, cả ba sự kiện đều không phát {e3}.

**Dùng XHR đồng bộ trong `unload` để "chắc chắn gửi được".** Đây là một trong các mẹo cũ để trì hoãn việc gỡ trang, và mọi mẹo kiểu này đều chặn việc gỡ trang, làm trang kế tiếp chậm theo {e3}. Nó cũng không giúp gì khi sự kiện không phát.

**Rút ngắn chu kỳ `setInterval` cho chắc.** Tab ẩn bị hạn chế timer, nên chu kỳ ngắn hơn không có nghĩa là chạy thường hơn; khi bị intensive throttling, timer chỉ được kiểm mỗi phút một lần {e5}. Chu kỳ ngắn chỉ làm tăng số lần ghi khi tab đang hiện. Lưu theo sự kiện (mỗi lần trường đổi, có [[Debounce]]) cộng với lưu ở mốc `hidden` hợp lý hơn; đây là gợi ý thiết kế {e8}.
## Đánh đổi
- **`hidden` phát nhiều lần trong một phiên**: mỗi lần người dùng chuyển tab rồi quay lại. Gửi analytics ở mỗi lần `hidden` có thể sinh sự kiện "kết thúc" trùng, nên mỗi sự kiện cần id riêng để server bỏ trùng, tức xử lý theo kiểu [[Idempotent]]; đây là gợi ý thiết kế {e8}.
- **`sendBeacon` hay `fetch` với `keepalive`.** `sendBeacon` chỉ gửi POST {e3}. Cần method khác, đổi thuộc tính request hay đọc response thì dùng `fetch` với `keepalive: true` {e3}. Request `keepalive` không bị hủy khi trang gỡ, nhưng body của request `keepalive` cũng giới hạn 64 kibibytes {e4}.
- **Không có gì bảo đảm 100%.** `sendBeacon` chỉ báo dữ liệu đã được xếp hàng, không báo server đã nhận {e3}. Sự kiện nào bắt buộc phải tới (ví dụ dữ liệu có giá trị pháp lý) thì phải lưu ở client và gửi lại ở phiên sau, hoặc gửi ngay khi người dùng thao tác; đây là nhận định thiết kế {e8}.
- **Lưu bản nháp có dữ liệu cá nhân vào IndexedDB** giúp không mất form, nhưng dữ liệu nằm trên máy người dùng; cần chính sách xóa khi nộp xong hoặc khi đăng xuất, tùy yêu cầu bảo mật của sản phẩm {e8}.
## Câu đào sâu
- **Form có đồng hồ đếm ngược để giữ chỗ hẹn, người dùng quay lại thì đồng hồ chạy sai. Vì sao và sửa thế nào?** Vì đồng hồ đang đếm số lần callback chạy, mà tab ẩn bị hạn chế timer: Chrome kiểm timer mỗi giây khi ở mức throttling, mỗi phút khi ở mức intensive throttling {e5}. Trang bị đóng băng thì timer không chạy {e1}. Sửa bằng cách lưu mốc hết hạn và hiển thị `deadline - Date.now()` mỗi lần vẽ, rồi tính lại ngay khi `visibilitychange` quay về `visible`; con số đúng không phụ thuộc số lần tick. Hạn thật thì server phải giữ, đây là nhận định thiết kế {e8}.
- **Có cách nào để trang tự chạy việc định kỳ khi đang ẩn, ví dụ đồng bộ mỗi phút?** Không có gì bảo đảm. Trang ẩn bị hạn chế timer {e5}. Trang có thể bị đóng băng, khi đó task bị treo cho tới khi trang được mở băng, việc có thể không bao giờ xảy ra nếu trang bị gỡ {e1}. Ngoại lệ hẹp: trình duyệt có thể không hạn chế timer khi trang đang phát âm thanh qua `AudioContext` {e5}. Việc nền bắt buộc phải chạy nên để server làm; đây là nhận định kinh nghiệm {e8}.
- **Có nên dùng sự kiện `freeze` và `resume` thay cho `visibilitychange`?** Không làm đường chính: `freeze` và `resume` chỉ có trên trình duyệt Chromium {e6}. Chrome có chúng từ bản 68 {e1}. Có thể dùng thêm để đóng kết nối khi trang bị đóng băng, nhưng việc lưu bản nháp và gửi analytics vẫn phải ở mốc `hidden`, vì trang có thể đi từ `hidden` sang discarded mà không có sự kiện nào {e1}.
- **`sendBeacon` trả `false` thì dữ liệu đi đâu?** Nó không được gửi; hàm trả `false` khi trình duyệt không xếp được dữ liệu, ví dụ khi vượt giới hạn 64 KiB của hàng đợi {e3}. Giữ lại các sự kiện đó trong IndexedDB và gửi ở lần tải trang sau; cách lưu tạm này là gợi ý thiết kế {e8}.
## Trả lời mẫu 60 giây
Dữ liệu mất vì code dựa vào beforeunload và unload, mà trên mobile người dùng chuyển sang app khác rồi hệ thống đóng trình duyệt, các sự kiện đó không phát {e3}. Trang ẩn còn có thể bị gỡ để lấy tài nguyên, lúc đó không JavaScript nào chạy, quay lại là tải lại và form trống {e1}. Tôi dựng lại bằng chrome://discards và đo tỉ lệ phiên thiếu sự kiện kết thúc theo nền tảng {e1}. Cách sửa là coi lúc chuyển sang hidden là có thể là lần cuối: ghi bản nháp vào IndexedDB với commit để giao dịch chạy ngay, và gửi analytics đã gom bằng sendBeacon, gọn dưới giới hạn 64 KiB {e1} {e3}. Khi tải trang thì luôn khôi phục từ IndexedDB. Đổi lại, hidden phát nhiều lần nên sự kiện phải có id để server bỏ trùng {e8}.
:::

:::en
# Mobile users switch to the camera app and come back to an empty form, and leave-page events never reach analytics: saving state by the Page Lifecycle
## Scenario
Problem statement: an insurance claim web app has a long multi-step form, and users have to leave the browser to photograph documents with the camera app, then come back to upload them. The current code autosaves the draft with `setInterval` every 30 seconds, saves once more in `beforeunload`, and sends a `form_abandon` analytics event with a plain `fetch` in `unload` {e7}.

Two reports arrive at once: Android users say that sometimes when they come back the page reloads and the form is empty; the dashboard shows that on mobile most sessions have a start event but no end event {e7}.
## Question
Why is data lost exactly when users leave the browser, and how do you redesign draft saving and analytics around the page's life cycle?
## Diagram
The states of the [[Page Lifecycle API]]; moving to `hidden` is the last change that can be reliably observed {e1}:

```mermaid
stateDiagram-v2
  [*] --> Active: loaded, has focus
  Active --> Passive: loses focus
  Passive --> Active: gets focus
  Passive --> Hidden: visibilitychange hidden
  Hidden --> Passive: visibilitychange visible
  Hidden --> Frozen: freeze, Chromium only
  Frozen --> Hidden: resume
  Hidden --> Terminated: tab closed, pagehide
  Frozen --> Discarded: system short on resources, no event
  Hidden --> Discarded: no event
  Discarded --> [*]
```

What to do at each point:

```mermaid
flowchart TD
  E["Lifecycle event"] --> V{"visibilityState is hidden?"}
  V -->|"Yes"| S["Write the draft to IndexedDB, call commit()"]
  S --> B["Send batched analytics with sendBeacon"]
  V -->|"No, back to visible"| R["Recompute the clock, refresh data"]
  E --> L{"Page load"}
  L --> D["Always restore the draft from IndexedDB"]
  E --> U{"Unsaved changes?"}
  U -->|"Yes"| A["Add beforeunload"]
  U -->|"Saved"| X["Remove beforeunload"]
```
## How to approach it
**1. Measure.** Split sessions that have a start event but no end event by platform and browser, to see that mobile is missing far more; this is a self-defined measure using the app's own [[RUM]] data {e8}. Reproduce on desktop with the `chrome://discards` page: it lets you actually freeze or discard any open tab {e1}. On Android, open the form, switch to another app, then close the browser from the app manager.

**2. Narrow it down.** Three wrong assumptions:

- **`beforeunload`, `pagehide` and `unload` do not fire in this situation.** On mobile, users can close the tab or the whole browser app without those events firing {e1}. MDN describes exactly this scenario: the user switches to a different app instead of closing the tab, then later closes the browser app using the phone's app manager {e3}.
- **The page is discarded while hidden.** In the discarded state no tasks, event callbacks or JavaScript of any kind can run, because discards typically happen under resource constraints {e1}. The tab still shows its title and favicon even though the page is gone {e1}. When the user comes back, the page reloads from scratch and the form is empty.
- **`setInterval` autosave does not keep its rhythm in a hidden tab.** Firefox desktop enforces a minimum timeout of 1 second for inactive tabs, and Firefox for Android 15 minutes {e5}. Chrome's intensive throttling, applied when the page has been hidden for more than 5 minutes with a timer chain nested 5 or more levels deep, checks timers only once per minute {e5}. On a frozen page, timers and fetch callbacks do not run at all {e1}.

**3. Fix it: do every "last time" job at the `hidden` point.**

- **Treat `hidden` as the end of the session.** MDN says moving to `hidden` is the last event reliably observable by the page, so treat it as the likely end of the session and the time to send analytics {e2}. `visibilitychange` to `hidden` fires when the user navigates away, switches tabs, closes the tab, minimizes or closes the browser, and on mobile switches to another app {e2}. The Page Lifecycle guide recommends persisting any unsaved state and sending any unsent analytics at this point {e1}.
- **Save the draft to IndexedDB with `commit()`.** In the frozen and terminated states, asynchronous APIs cannot be used reliably; `IDBTransaction.commit()` starts the commit right away without waiting for request events, so it is a reliable way to save from a `freeze` or `visibilitychange` listener {e1}.
- **Send analytics with `navigator.sendBeacon`.** It sends a POST asynchronously when the browser has a chance, without slowing down leaving the page {e3}. The total size of queued data is limited to 64 KiB, so batch events and keep them compact {e3}. It returns `false` when the browser could not queue the data {e3}.
- **On load, always restore from IndexedDB.** `document.wasDiscarded` only exists on desktop Chrome, with Android support still being tracked, so do not rely on it to decide whether to restore {e1}.
- **`beforeunload` is only for asking for confirmation.** Add it only when there are unsaved changes and remove it once they are saved; adding it unconditionally can hurt performance {e1}.

```js
const events = [];
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden') return;
  const tx = db.transaction('drafts', 'readwrite');
  tx.objectStore('drafts').put(readForm(), 'claim');
  tx.commit();                                   // commit now, without waiting for another task
  if (events.length) {
    const ok = navigator.sendBeacon('/analytics', JSON.stringify(events));
    if (ok) events.length = 0;                   // false: keep them to send later
  }
});
```

**4. Verify.** Use `chrome://discards` to discard the tab with a half-filled form, come back and check that the draft is restored {e1}. Note that once the browser has begun to freeze or terminate the page, the transaction's `onsuccess` callback may not run even if the commit succeeded, so the test has to reload the page to assert the data was saved {e1}. In production, track the share of sessions with an end event by platform before and after the fix; the expected level has no measurement yet {e8}.
## Trap: the obvious fix that is wrong
**Moving the send from `unload` to `pagehide` or `beforeunload`.** `pagehide` is better than `unload` because it is compatible with the bfcache, but it suffers from the same reliability problems; MDN recommends `visibilitychange` {e3}. In the exact scenario of switching apps and then closing the browser, none of the three events fires {e3}.

**Using a synchronous XHR in `unload` to "make sure it gets sent".** This is one of the old tricks for delaying unload, and all of them block unloading the document, slowing down the next page {e3}. It also does nothing when the event never fires.

**Shortening the `setInterval` period to be safe.** Hidden tabs have their timers throttled, so a shorter period does not mean more frequent runs; under intensive throttling, timers are only checked once per minute {e5}. A short period only adds writes while the tab is visible. Saving on change (each time a field changes, with a [[Debounce]]) plus saving at the `hidden` point makes more sense; this is a design suggestion {e8}.
## Trade-offs
- **`hidden` fires many times in one session**: every time the user switches tabs and comes back. Sending analytics on every `hidden` can produce duplicate "end" events, so each event needs its own id for the server to drop duplicates, that is, [[Idempotent]] handling; this is a design suggestion {e8}.
- **`sendBeacon` or `fetch` with `keepalive`.** `sendBeacon` only sends POST {e3}. If you need another method, other request properties or the response, use `fetch` with `keepalive: true` {e3}. A `keepalive` request is not aborted when the page unloads, but its body is also limited to 64 kibibytes {e4}.
- **Nothing is 100% guaranteed.** `sendBeacon` only reports that the data was queued, not that the server received it {e3}. Events that must arrive (for example data with legal weight) have to be stored on the client and resent in a later session, or sent right when the user acts; this is a design judgment {e8}.
- **Saving a draft with personal data in IndexedDB** keeps the form from being lost, but the data sits on the user's device; you need a policy to delete it after submission or on logout, depending on the product's security requirements {e8}.
## Follow-up questions
- **The form has a countdown to hold an appointment, and when the user comes back the clock is wrong. Why, and how do you fix it?** Because the clock counts callback runs, and hidden tabs have their timers throttled: Chrome checks timers once per second under throttling and once per minute under intensive throttling {e5}. On a frozen page, timers do not run {e1}. Fix it by storing the deadline and rendering `deadline - Date.now()` on each paint, then recomputing as soon as `visibilitychange` returns to `visible`; the number is correct no matter how many ticks ran. The real deadline must be held by the server; this is a design judgment {e8}.
- **Is there a way for a page to run periodic work while hidden, for example syncing every minute?** Nothing is guaranteed. Hidden pages have their timers throttled {e5}. The page may be frozen, and then its tasks are suspended until it is unfrozen, which may never happen if it is discarded {e1}. A narrow exception: the browser may waive timer throttling while the page plays sound through an `AudioContext` {e5}. Background work that must run belongs on the server; this is an experience-based observation {e8}.
- **Should you use the `freeze` and `resume` events instead of `visibilitychange`?** Not as the main path: `freeze` and `resume` are only supported in Chromium-based browsers {e6}. Chrome has had them since version 68 {e1}. You can add them to close connections when the page is frozen, but saving the draft and sending analytics still belong at the `hidden` point, because a page can go from `hidden` to discarded with no event at all {e1}.
- **Where does the data go when `sendBeacon` returns `false`?** It is not sent; the function returns `false` when the browser could not queue the data, for example when it would exceed the 64 KiB queue limit {e3}. Keep those events in IndexedDB and send them on the next page load; this temporary storage is a design suggestion {e8}.
## 60-second model answer
Data is lost because the code relies on beforeunload and unload, and on mobile the user switches to another app and the system later closes the browser, so those events never fire {e3}. A hidden page can also be discarded to free resources, and then no JavaScript runs, so coming back means a reload and an empty form {e1}. I reproduce it with chrome://discards and measure the share of sessions missing an end event per platform {e1}. The fix is to treat the move to hidden as possibly the last chance: write the draft to IndexedDB and call commit so the transaction runs right away, and send batched analytics with sendBeacon, kept under the 64 KiB limit {e1} {e3}. On load, always restore from IndexedDB. The trade-off is that hidden fires many times, so events need ids for the server to drop duplicates {e8}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.chrome.com/docs/web-platform/page-lifecycle-api
  ghi-chu: Tài liệu Page Lifecycle API mô tả sáu trạng thái; chuyển sang hidden thường là thay đổi cuối cùng quan sát được tin cậy, trên mobile beforeunload, pagehide, unload không phát khi người dùng đóng tab hay app; nên lưu trạng thái chưa lưu và gửi analytics chưa gửi ở mốc này; frozen thì timer và callback fetch không chạy, task bị treo tới khi mở băng, việc có thể không bao giờ xảy ra; discarded thì không JavaScript nào chạy, tab vẫn hiện tiêu đề và favicon, không có sự kiện khi vào discarded; freeze, resume và wasDiscarded có từ Chrome 68, wasDiscarded chỉ trên Chrome desktop; IDBTransaction.commit() là cách tin cậy để lưu trong listener freeze hay visibilitychange, onsuccess có thể không chạy nên test phải tải lại; chrome://discards để thử đóng băng và gỡ tab; beforeunload chỉ dùng để báo thay đổi chưa lưu, gắn vô điều kiện có thể giảm hiệu năng.
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event
  ghi-chu: MDN nói visibilitychange sang hidden phát khi điều hướng, chuyển tab, đóng tab, thu nhỏ hay đóng trình duyệt, trên mobile là chuyển sang app khác; chuyển sang hidden là sự kiện cuối cùng quan sát được tin cậy, nên coi là lúc phiên có thể kết thúc, ví dụ để gửi analytics.
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Navigator/sendBeacon
  ghi-chu: MDN nói sendBeacon gửi POST bất đồng bộ, không làm chậm việc gỡ trang; tổng dữ liệu xếp hàng giới hạn 64 KiB; trả true nếu xếp hàng được, ngược lại false; cần method khác, đổi thuộc tính hay đọc response thì dùng fetch với keepalive; các mẹo cũ như XHR đồng bộ đều chặn việc gỡ trang; unload, beforeunload, pagehide không tin cậy trên mobile, ví dụ người dùng chuyển app rồi đóng app trình duyệt bằng trình quản lý app; pagehide cùng vấn đề, nên dùng visibilitychange.
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/RequestInit
  ghi-chu: MDN nói với keepalive true, trình duyệt không hủy request khi trang gỡ trước khi request xong; cho dùng method khác POST, tùy biến request và đọc response; body của request keepalive giới hạn 64 kibibytes.
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout
  ghi-chu: "MDN mục Timeouts in inactive tabs: Firefox desktop tối thiểu 1 giây, Firefox Android tối thiểu 15 phút; Chrome mức throttling kiểm timer mỗi giây, intensive throttling (từ Chrome 88) khi chuỗi lồng từ 5 cấp, ẩn hơn 5 phút, im lặng hơn 30 giây, không có WebRTC thì kiểm mỗi phút; có thể được miễn khi trang phát âm thanh qua AudioContext."
- id: e6
  loai: nguon
  url: https://web.dev/articles/bfcache
  ghi-chu: web.dev nói các sự kiện freeze và resume của Page Lifecycle chỉ được hỗ trợ trên trình duyệt Chromium.
- id: e7
  loai: chua-kiem
  ghi-chu: Số liệu và code giả định để dựng tình huống (tự lưu mỗi 30 giây, phần lớn phiên mobile thiếu sự kiện kết thúc), không phải số đo thật.
- id: e8
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và gợi ý thiết kế chưa kiểm bằng repro - cách đo tỉ lệ phiên thiếu sự kiện kết thúc, lưu theo sự kiện có debounce, id sự kiện để bỏ trùng, lưu tạm sự kiện gửi lỗi vào IndexedDB, chính sách xóa bản nháp, đồng hồ theo mốc hết hạn và hạn thật ở server, việc nền bắt buộc để server làm.
:::
