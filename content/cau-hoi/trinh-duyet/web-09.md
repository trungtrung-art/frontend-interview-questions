---
id: web-09
mang: trinh-duyet
tang: sau
tags: [bfcache, pagehide, pageshow, unload, back-navigation]
lien-quan: [web-08, web-10]
cap-nhat: 2026-12-14
---

:::vi
# Bấm Back từ trang chi tiết về danh sách mất hơn một giây và mất vị trí cuộn: tìm vì sao trang không vào được bfcache
## Tình huống
Đề bài: một trang thương mại điện tử render phía server, mỗi trang là một lần tải tài liệu đầy đủ. Người dùng mở trang danh mục, cuộn xuống, bấm vào một sản phẩm, rồi bấm Back. Trên mobile, trang danh mục mất khoảng 1,5 s mới hiện lại và quay về đầu trang; trang của đối thủ thì Back gần như tức thì {e3}.

Trang danh mục đang: nạp một SDK analytics bên thứ ba, mở một kết nối IndexedDB để đọc danh sách yêu thích, và được server trả về với `Cache-Control: no-store` vì cấu hình mặc định của framework {e3}. Product manager hỏi có nên "cache trang danh mục mạnh tay hơn ở CDN" không.
## Câu hỏi
Vì sao Back chậm và mất vị trí cuộn, bạn tìm nguyên nhân thế nào, và sửa ra sao để trang được khôi phục tức thì mà không hiện dữ liệu cũ?
## Sơ đồ
Vòng đời của một trang với [[bfcache]]: đủ điều kiện thì được giữ nguyên trong bộ nhớ, không đủ thì bị hủy và phải tải lại {e1}:

```mermaid
stateDiagram-v2
  [*] --> Active: tải trang
  Active --> InBfcache: rời trang, pagehide persisted true, đủ điều kiện
  Active --> Destroyed: rời trang, có lý do chặn
  InBfcache --> Active: Back, pageshow persisted true
  InBfcache --> Destroyed: hết hạn hoặc cần bộ nhớ
  Destroyed --> Active: Back tải lại từ đầu, pageshow persisted false
```

Quy trình tìm và gỡ từng lý do chặn:

```mermaid
flowchart TD
  A["DevTools: Application, Back-forward Cache, Run Test"] --> B{"Lý do chặn?"}
  B -->|"unload listener"| C["Đổi sang pagehide, nâng SDK, Permissions-Policy unload"]
  B -->|"IndexedDB đang mở"| D["Đóng trong pagehide, mở lại trong pageshow"]
  B -->|"Cache-Control no-store"| E["Trang không nhạy cảm: no-cache hoặc max-age=0"]
  C --> F["pageshow persisted: làm mới dữ liệu có thể đã cũ"]
  D --> F
  E --> F
  F --> G["Đo ở production: persisted và notRestoredReasons"]
```
## Cách xử lý
**1. Đo.** Mở trang danh mục trong Chrome, vào DevTools, mục Application, Back-forward Cache, bấm Run Test: DevTools rời trang rồi quay lại để xem trang có được khôi phục từ bfcache không {e1}. Không được thì panel ghi lý do, và đánh dấu Actionable với lý do bạn tự sửa được {e1}. Ở production, đọc `notRestoredReasons` trên entry `navigation` của Performance API: thuộc tính này báo các frame trong tài liệu có bị chặn khỏi bfcache không và vì sao {e2}. API này có từ Chrome 123 {e2}. Đây là việc đáng làm: số liệu của Chrome cho thấy cứ 10 lần điều hướng trên desktop có 1 lần, và cứ 5 lần trên mobile có 1 lần, là Back hoặc Forward {e1}.

**2. Khoanh vùng.** Giả sử Run Test báo ba lý do {e3}:

- **Listener `unload` từ SDK analytics.** Firefox desktop coi trang có listener `unload` là không đủ điều kiện vào bfcache {e1}. Chrome đã bỏ sự kiện `unload`, nó không còn phát trong Chrome, trừ trên iOS {e1}.
- **Kết nối IndexedDB đang mở.** Một số trình duyệt không đưa trang vào bfcache khi trang còn kết nối IndexedDB mở, vì tạm dừng task của trang có thể chặn code ở tab khác cùng origin {e1}.
- **`Cache-Control: no-store` trên tài liệu.** Từ trước tới nay, khi header này đặt trên chính tài liệu trang, các trình duyệt chọn không đưa trang vào bfcache {e1}. Chrome đang làm việc để thay đổi hành vi này {e1}.

Mất vị trí cuộn là hệ quả: không có bfcache thì Back là một lần tải trang mới, còn bfcache giữ ảnh chụp của cả trang trong bộ nhớ, kể cả JavaScript heap {e1}.

**3. Sửa.**

- **Bỏ `unload`, dùng `pagehide`.** `pagehide` phát ở mọi trường hợp `unload` phát, và phát cả khi trang được đưa vào bfcache {e1}. Nâng SDK lên bản không dùng `unload`. Thêm header `Permissions-Policy: unload=()` để chặn bên thứ ba hay extension gắn lại `unload` {e1}. Header này chỉ có tác dụng trên trình duyệt Chromium {e1}.
- **Đóng IndexedDB trong `pagehide`, mở lại trong `pageshow`.** web.dev khuyên đóng kết nối và gỡ observer trong `pagehide` hoặc `freeze`, rồi mở lại khi trang được khôi phục, và cẩn thận đừng mở nhiều kết nối nếu nghe nhiều sự kiện {e1}.
- **Bỏ `no-store` với trang không nhạy cảm.** Với trang cần luôn mới mà không chứa thông tin nhạy cảm, dùng `Cache-Control: no-cache` hoặc `max-age=0`, hai giá trị này không ảnh hưởng điều kiện vào bfcache {e1}.
- **Làm mới dữ liệu khi được khôi phục.** Trang khôi phục từ bộ nhớ, không qua HTTP cache, nên không có bước xác thực lại trước khi hiện cho người dùng {e1}. Nghe `pageshow`: `persisted` là `true` khi trang được khôi phục từ bfcache {e1}. Khi đó làm mới số lượng giỏ hàng, giá và tồn kho.

```js
let dbPromise;
const openDB = () => (dbPromise ??= openWishlistDb()); // chỉ mở một kết nối

addEventListener('pagehide', () => {
  dbPromise?.then((db) => db.close());
  dbPromise = undefined;
});
addEventListener('pageshow', (event) => {
  openDB();                          // tải lần đầu hoặc khôi phục: mở lại kết nối
  if (event.persisted) refreshCartBadgeAndStock(); // dữ liệu có thể đã cũ
});
```

**4. Kiểm lại.** Run Test phải báo "Restored from back-forward cache" {e1}. Ở production, đo tỉ lệ dùng bfcache bằng cách đếm số lần điều hướng `back_forward` và số lần khôi phục (`pageshow` có `persisted`) {e1}. Đừng kỳ vọng 100%: trình duyệt vẫn bỏ trang khỏi bfcache sau một thời gian để tiết kiệm bộ nhớ {e1}.
## Bẫy: cách sửa hiển nhiên mà sai
**Cache trang mạnh hơn ở CDN hay HTTP cache.** bfcache khác HTTP cache: bfcache là ảnh chụp cả trang trong bộ nhớ, còn HTTP cache chỉ giữ các response {e1}. web.dev nói khôi phục từ bfcache luôn nhanh hơn cả lần điều hướng không dùng bfcache được tối ưu tốt nhất, vì hiếm khi mọi request của trang đều lấy được từ HTTP cache {e1}. Cache CDN có thể giảm 1,5 s xuống một chút, nhưng trang vẫn phải parse, chạy lại JavaScript và mất vị trí cuộn; đây là suy luận, chưa đo trên trang thật {e4}.

**Tự lưu vị trí cuộn vào `sessionStorage` rồi cuộn lại.** Chữa triệu chứng, không chữa bệnh: trang vẫn tải lại từ đầu. Việc chọn cách này trước khi kiểm bfcache là nhận định kinh nghiệm {e4}.

**Chuyển code từ `unload` sang `beforeunload` gắn vô điều kiện.** `beforeunload` không còn làm trang mất điều kiện bfcache ở trình duyệt hiện đại nhưng vẫn không đáng tin; web.dev khuyên chỉ gắn khi có thay đổi chưa lưu và gỡ ngay khi đã lưu {e1}.
## Đánh đổi
- **Giữ `no-store`** cho trang thật sự nhạy cảm, nơi không bao giờ được phép cache dưới bất kỳ hình thức nào {e1}. Cái giá là mất bfcache ở những trình duyệt còn coi `no-store` là lý do chặn {e1}.
- **Đóng kết nối trong `pagehide`** đổi lấy việc mở lại ở `pageshow`. Kết nối WebSocket còn tùy trình duyệt: Chrome từ bản 149 và Safari không chặn bfcache vì WebSocket đang mở, các trình duyệt khác thì có {e1}. Đóng hết cho chắc thì phải viết code nối lại và lấy lại dữ liệu bị lỡ.
- **Trang bfcache là trang cũ.** Mọi trang có trạng thái người dùng phải tự làm mới hoặc xóa dữ liệu sau khi khôi phục {e1}. Nếu quên, Back sẽ hiện giỏ hàng hay số dư đã lỗi thời.
- **Số liệu analytics đổi.** Khi bfcache được dùng nhiều hơn, tổng số lần tải trang giảm, và các lần tải bị thay thế thường là lần tải nhanh nhất, nên phân phối thời gian tải có thể trông xấu đi dù trải nghiệm tốt hơn {e1}.
## Câu đào sâu
- **Người dùng đăng xuất trên máy công cộng, người sau bấm Back: trang tài khoản hiện lại từ bfcache thì sao?** web.dev nêu đúng ví dụ này {e1}. Trong `pageshow` có `persisted`, kiểm cookie phiên, mất phiên thì gọi `location.reload()`; tải lại vẫn giữ lịch sử để Forward còn dùng được {e1}. Trang chứa thông tin nhạy cảm tới mức không được cache dưới hình thức nào thì vẫn có thể dùng `no-store` {e1}.
- **Sau khi sửa, số page view trong analytics giảm. Có phải lỗi?** Không, nhiều thư viện analytics phổ biến không đếm lần khôi phục từ bfcache là một page view mới {e1}. Muốn đếm, nghe `pageshow` và kiểm `persisted` {e1}. Với Core Web Vitals, sau khi khôi phục thì đặt lại INP và CLS về 0 và tính LCP từ mốc của `pageshow` tới khung hình kế tiếp {e1}.
- **Đọc `notRestoredReasons` thấy `null`, vậy là trang đã vào bfcache?** Không chắc: thuộc tính trả `null` cả khi điều hướng không phải lịch sử lẫn khi không có lý do chặn, nên `null` không cho biết bfcache có được dùng hay không, phải dựa vào `event.persisted` {e2}. Mảng `children` chỉ liệt kê các frame **cùng origin** được nhúng {e2}. Một iframe nhúng dùng API gây chặn cũng có thể chặn cả trang chính {e1}.
- **Trang có `setTimeout` đang chờ và promise chưa xong lúc vào bfcache thì chuyện gì xảy ra?** Trình duyệt tạm dừng các timer và promise đang chờ, gần như mọi task trong hàng đợi, rồi chạy tiếp khi trang được khôi phục {e1}. Với timer thì rủi ro thấp, nhưng thao tác đụng tới tài nguyên dùng chung giữa các tab, như giao dịch IndexedDB, là lý do trình duyệt thường không cache trang đang ở giữa giao dịch {e1}.
- **Nếu trang danh mục là một SPA, bfcache có giúp Back trong app không?** Không: bfcache chỉ áp cho điều hướng do trình duyệt quản lý, không áp cho [[Soft navigation]] bên trong SPA {e1}. Nó chỉ giúp khi người dùng Back từ trang khác **về** SPA, khỏi phải khởi tạo lại cả app {e1}. Back giữa các route của SPA là việc của router: giữ dữ liệu và vị trí cuộn của route trước; đây là nhận định kinh nghiệm {e4}.
## Trả lời mẫu 60 giây
Back chậm vì trang danh mục không vào được bfcache, nên mỗi lần Back là một lần tải lại từ đầu và mất vị trí cuộn {e1}. Tôi chạy Back-forward Cache test trong DevTools để lấy lý do chặn, và ở production đọc notRestoredReasons trên navigation entry {e2}. Giả sử có ba lý do: SDK gắn unload, kết nối IndexedDB đang mở, và no-store trên tài liệu {e1}. Tôi thay unload bằng pagehide và chặn unload bằng Permissions-Policy, đóng IndexedDB trong pagehide rồi mở lại trong pageshow, đổi no-store thành no-cache vì trang không nhạy cảm {e1}. Trang khôi phục không được xác thực lại, nên khi pageshow có persisted tôi làm mới giỏ hàng và tồn kho {e1}. Cache CDN không thay được bfcache, vì bfcache giữ nguyên cả trang trong bộ nhớ {e1}.
:::

:::en
# Back from a product page to the list takes over a second and loses the scroll position: finding why the page cannot enter the bfcache
## Scenario
Problem statement: a server-rendered e-commerce site, where each page is a full document load. The user opens a category page, scrolls down, taps a product, then presses Back. On mobile the category page takes about 1.5 s to come back and returns to the top, while a competitor's Back is nearly instant {e3}.

The category page currently loads a third-party analytics SDK, opens an IndexedDB connection to read the wishlist, and is served with `Cache-Control: no-store` because of the framework's default configuration {e3}. The product manager asks whether we should "cache the category page more aggressively at the CDN".
## Question
Why is Back slow and why is the scroll position lost, how do you find the cause, and how do you fix it so the page is restored instantly without showing stale data?
## Diagram
The life cycle of a page with the [[bfcache]]: if eligible it is kept intact in memory, otherwise it is destroyed and must be loaded again {e1}:

```mermaid
stateDiagram-v2
  [*] --> Active: page load
  Active --> InBfcache: leave, pagehide persisted true, eligible
  Active --> Destroyed: leave, a blocking reason exists
  InBfcache --> Active: Back, pageshow persisted true
  InBfcache --> Destroyed: expired or memory needed
  Destroyed --> Active: Back reloads from scratch, pageshow persisted false
```

The process to find and remove each blocking reason:

```mermaid
flowchart TD
  A["DevTools: Application, Back-forward Cache, Run Test"] --> B{"Blocking reason?"}
  B -->|"unload listener"| C["Switch to pagehide, upgrade the SDK, Permissions-Policy unload"]
  B -->|"Open IndexedDB"| D["Close in pagehide, reopen in pageshow"]
  B -->|"Cache-Control no-store"| E["Non-sensitive page: no-cache or max-age=0"]
  C --> F["pageshow persisted: refresh data that may be stale"]
  D --> F
  E --> F
  F --> G["Measure in production: persisted and notRestoredReasons"]
```
## How to approach it
**1. Measure.** Open the category page in Chrome, go to DevTools, Application, Back-forward Cache, and click Run Test: DevTools navigates away and back to see whether the page can be restored from the bfcache {e1}. If not, the panel shows the reason, and marks it Actionable when it is something you can fix {e1}. In production, read `notRestoredReasons` on the Performance API `navigation` entry: it reports whether frames in the document were blocked from the bfcache and why {e2}. The API has shipped since Chrome 123 {e2}. It is worth the effort: Chrome data shows that 1 in 10 navigations on desktop and 1 in 5 on mobile are Back or Forward {e1}.

**2. Narrow it down.** Suppose Run Test reports three reasons {e3}:

- **An `unload` listener from the analytics SDK.** Firefox desktop makes pages with an `unload` listener ineligible for the bfcache {e1}. Chrome has deprecated the `unload` event and it no longer fires in Chrome, except on iOS {e1}.
- **An open IndexedDB connection.** Some browsers will not put a page into the bfcache while it has an open IndexedDB connection, because pausing the page's tasks could block code in other tabs of the same origin {e1}.
- **`Cache-Control: no-store` on the document.** Historically, when this header is set on the page resource itself, browsers have chosen not to store the page in the bfcache {e1}. Chrome has work underway to change this behaviour {e1}.

The lost scroll position is a consequence: without the bfcache, Back is a fresh page load, whereas the bfcache keeps a snapshot of the entire page in memory, including the JavaScript heap {e1}.

**3. Fix it.**

- **Drop `unload`, use `pagehide`.** `pagehide` fires in every case where `unload` fires, and also fires when the page is put into the bfcache {e1}. Upgrade the SDK to a version without `unload`. Add the `Permissions-Policy: unload=()` header to stop third parties or extensions from adding `unload` again {e1}. This header only has an effect in Chromium-based browsers {e1}.
- **Close IndexedDB in `pagehide`, reopen it in `pageshow`.** web.dev recommends closing connections and disconnecting observers during `pagehide` or `freeze`, reopening them when the page is restored, and taking care not to open multiple connections if you listen to multiple events {e1}.
- **Drop `no-store` on non-sensitive pages.** For pages that must always be fresh but contain no sensitive information, use `Cache-Control: no-cache` or `max-age=0`; these do not affect bfcache eligibility {e1}.
- **Refresh data on restore.** A restored page comes from memory, not the HTTP cache, so there is no revalidation before it is shown to the user {e1}. Listen for `pageshow`: `persisted` is `true` when the page was restored from the bfcache {e1}. Then refresh the cart count, prices and stock.

```js
let dbPromise;
const openDB = () => (dbPromise ??= openWishlistDb()); // only one connection

addEventListener('pagehide', () => {
  dbPromise?.then((db) => db.close());
  dbPromise = undefined;
});
addEventListener('pageshow', (event) => {
  openDB();                          // first load or restore: reopen the connection
  if (event.persisted) refreshCartBadgeAndStock(); // data may be stale
});
```

**4. Verify.** Run Test must report "Restored from back-forward cache" {e1}. In production, measure the bfcache hit ratio by counting `back_forward` navigations and restores (`pageshow` with `persisted`) {e1}. Do not expect 100%: browsers still discard pages from the bfcache after a while to save memory {e1}.
## Trap: the obvious fix that is wrong
**Caching the page harder at the CDN or in the HTTP cache.** The bfcache is not the HTTP cache: the bfcache is a snapshot of the whole page in memory, while the HTTP cache only holds responses {e1}. web.dev says a bfcache restore is always faster than even the best-optimized non-bfcache navigation, because it is rare for every request of a page to be served from the HTTP cache {e1}. A CDN cache may shave a bit off the 1.5 s, but the page still has to parse and re-run JavaScript and still loses its scroll position; this is an inference, not measured on the real page {e4}.

**Saving the scroll position in `sessionStorage` and scrolling back.** It treats the symptom, not the cause: the page still reloads from scratch. That people reach for this before checking the bfcache is an experience-based observation {e4}.

**Moving the `unload` code into an unconditional `beforeunload`.** `beforeunload` no longer makes pages ineligible in modern browsers but is still unreliable; web.dev recommends adding it only when there are unsaved changes and removing it as soon as they are saved {e1}.
## Trade-offs
- **Keep `no-store`** for truly sensitive pages, where caching of any kind is never appropriate {e1}. The cost is losing the bfcache in browsers that still treat `no-store` as a blocker {e1}.
- **Closing connections in `pagehide`** means reopening them in `pageshow`. WebSockets depend on the browser: Chrome as of 149 and Safari do not block the bfcache on an open WebSocket, other browsers do {e1}. Closing everything to be safe means writing reconnect code and fetching missed data.
- **A bfcache page is an old page.** Every page holding user state must refresh or clear its data after a restore {e1}. If you forget, Back shows an outdated cart or balance.
- **Analytics numbers change.** As the bfcache is used more, total page loads drop, and the loads it replaces are usually the fastest ones, so the load-time distribution may look worse even though the experience is better {e1}.
## Follow-up questions
- **A user signs out on a public computer and the next person presses Back: what if the account page comes back from the bfcache?** web.dev uses exactly this example {e1}. In `pageshow` with `persisted`, check the session cookie and call `location.reload()` if it is gone; a reload still preserves history so Forward keeps working {e1}. A page so sensitive that no caching of any kind is acceptable can still use `no-store` {e1}.
- **After the fix, page views in analytics dropped. Is that a bug?** No, many popular analytics libraries do not count bfcache restores as new page views {e1}. To count them, listen for `pageshow` and check `persisted` {e1}. For Core Web Vitals, after a restore reset INP and CLS to 0 and compute LCP from the `pageshow` timestamp to the next painted frame {e1}.
- **`notRestoredReasons` is `null`, so did the page use the bfcache?** Not necessarily: it is `null` both for non-history navigations and when there are no blocking reasons, so `null` does not tell you whether the bfcache was used, and you must rely on `event.persisted` {e2}. The `children` array only lists embedded **same-origin** frames {e2}. An embedded iframe using a blocking API can also block the main frame {e1}.
- **What happens to a pending `setTimeout` and an unresolved promise when the page enters the bfcache?** The browser pauses pending timers and promises, almost every task in the queues, and resumes them when the page is restored {e1}. For timers the risk is low, but work touching resources shared between tabs, such as an IndexedDB transaction, is why browsers generally do not cache a page in the middle of one {e1}.
- **If the category page were an SPA, would the bfcache help Back inside the app?** No: the bfcache works with browser-managed navigations, not with [[Soft navigation]] inside an SPA {e1}. It only helps when the user goes Back from another page **to** the SPA, avoiding a full re-initialisation of the app {e1}. Back between SPA routes is the router's job: keep the previous route's data and scroll position; this is an experience-based observation {e4}.
## 60-second model answer
Back is slow because the category page cannot enter the bfcache, so every Back is a full reload that loses the scroll position {e1}. I run the Back-forward Cache test in DevTools to get the blocking reasons, and in production I read notRestoredReasons on the navigation entry {e2}. Suppose there are three: an SDK adding unload, an open IndexedDB connection, and no-store on the document {e1}. I replace unload with pagehide and block it with Permissions-Policy, close IndexedDB in pagehide and reopen it in pageshow, and switch no-store to no-cache because the page is not sensitive {e1}. A restored page is not revalidated, so when pageshow is persisted I refresh the cart and stock {e1}. A CDN cache cannot replace this, because the bfcache keeps the whole page in memory {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/articles/bfcache
  ghi-chu: web.dev nói bfcache là ảnh chụp cả trang trong bộ nhớ kể cả JS heap, khác HTTP cache, và khôi phục luôn nhanh hơn cả điều hướng không bfcache tối ưu nhất; số liệu Chrome 1/10 điều hướng desktop và 1/5 mobile là Back hoặc Forward; timer và promise đang chờ bị tạm dừng rồi chạy tiếp; không áp cho soft navigation trong SPA; pageshow và pagehide với persisted; Chrome đã bỏ unload (trừ iOS), Firefox desktop coi trang có unload là không đủ điều kiện, dùng pagehide, Permissions-Policy unload=() chỉ trên Chromium; beforeunload chỉ gắn khi có thay đổi chưa lưu; no-store trên tài liệu thường chặn bfcache và Chrome đang thay đổi, trang không nhạy cảm dùng no-cache hoặc max-age=0, khôi phục không xác thực lại; ví dụ đăng xuất trên máy công cộng, kiểm cookie rồi reload; IndexedDB mở chặn, WebSocket không chặn ở Chrome từ 149 và Safari; đóng kết nối trong pagehide, mở lại trong pageshow, đừng mở nhiều kết nối; iframe dùng API chặn có thể chặn trang chính; DevTools Run Test, Actionable, "Restored from back-forward cache"; analytics không đếm lần khôi phục, đếm bằng pageshow persisted; tỉ lệ dùng bfcache từ back_forward và back_forward_cache; trang bị bỏ khỏi bfcache sau một thời gian; số lần tải giảm làm phân phối xấu đi; đặt lại INP và CLS về 0, LCP tính từ pageshow.
- id: e2
  loai: nguon
  url: https://developer.chrome.com/docs/web-platform/bfcache-notrestoredreasons
  ghi-chu: Chrome for Developers nói notRestoredReasons trên PerformanceNavigationTiming báo các frame có bị chặn khỏi bfcache và vì sao, có từ Chrome 123; children chỉ chứa frame cùng origin; trả null với điều hướng không phải lịch sử và cả khi không có lý do chặn, nên null không cho biết bfcache có được dùng, phải dựa vào event.persisted.
- id: e3
  loai: chua-kiem
  ghi-chu: Số liệu và lý do chặn giả định để dựng tình huống (1,5 s, ba lý do trong Run Test), không phải số đo thật.
- id: e4
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và suy luận chưa đo - cache CDN chỉ giảm một phần thời gian, tự lưu vị trí cuộn là chữa triệu chứng, Back giữa các route SPA là việc của router.
:::
