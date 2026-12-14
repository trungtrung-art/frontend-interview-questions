---
id: web-08
mang: trinh-duyet
tang: sau
tags: [intersection-observer, infinite-scroll, lazy-loading, forced-reflow, scroll-performance]
lien-quan: [perf-03, web-09]
cap-nhat: 2026-12-14
---

:::vi
# Trang danh sách sản phẩm cuộn giật vì scroll listener gọi getBoundingClientRect cho hàng trăm thẻ: chuyển sang IntersectionObserver và những chỗ nó không tự lo
## Tình huống
Đề bài: trang danh sách sản phẩm dạng [[Infinite scroll]] đang có khoảng 500 thẻ sau vài lần tải thêm {e5}. Code cũ gắn một listener `scroll` trên `window`; mỗi lần chạy, nó lặp qua mọi thẻ, gọi `getBoundingClientRect()`, thẻ nào gần viewport thì gán `src` cho ảnh và thêm class `is-loaded`, và nếu thẻ cuối gần đáy thì gọi API tải trang kế tiếp.

Người dùng mobile báo cuộn giật, nhất là sau khi đã cuộn xa. Trong buổi review, một người đề xuất bọc handler bằng [[Throttle]] 100 ms là đủ {e5}.
## Câu hỏi
Vì sao cách làm này làm cuộn giật, throttle có giải quyết được không, và bạn thay bằng gì?
## Sơ đồ
Mỗi sự kiện scroll là một vòng đọc, ghi xen kẽ trên [[Main thread]], ép trình duyệt tính layout nhiều lần {e2}:

```mermaid
flowchart LR
  S["Sự kiện scroll"] --> L["Lặp 500 thẻ"]
  L --> R["Đọc getBoundingClientRect()"]
  R --> W["Ghi: gán src, thêm class"]
  W -->|"Thẻ kế tiếp: đọc lại"| F["Layout bị ép tính lại"]
  F --> R
  L --> T["Task dài, khung hình bị trễ"]
```

Chọn công cụ theo điều cần biết:

```mermaid
flowchart TD
  Q["Cần phản ứng khi cuộn"] --> A{"Cần biết điều gì?"}
  A -->|"Ảnh sắp vào màn hình"| IMG["Thuộc tính loading lazy của img"]
  A -->|"Khối dữ liệu hoặc đáy danh sách sắp vào màn hình"| IO["Một IntersectionObserver chung, rootMargin để tải trước"]
  A -->|"Vị trí chính xác từng pixel"| SC["Sự kiện scroll passive hoặc animation theo cuộn"]
  IO --> U["unobserve sau khi tải, disconnect khi gỡ trang"]
```
## Cách xử lý
**1. Đo.** Ghi Performance panel trong Chrome DevTools trong lúc cuộn trên thiết bị yếu hoặc bật giới hạn CPU. Tìm các [[Long task]] bắt đầu từ sự kiện `scroll`, bên trong là nhiều khối Layout nhỏ xen kẽ với code JavaScript. DevTools có insight Forced Reflow để chỉ ra các chỗ layout bị ép tính đồng bộ {e2}. Ở production, có thể phát hiện việc này bằng Long Animation Frame API, xem thuộc tính `forcedStyleAndLayoutDuration` trong phần quy trách nhiệm cho script {e2}.

**2. Khoanh vùng.** Trình tự bình thường là chạy JavaScript, rồi tính style, rồi layout; nhưng JavaScript có thể ép trình duyệt tính layout sớm hơn, gọi là forced synchronous layout hay forced reflow {e2}. Vòng lặp đọc hình học của thẻ này rồi ghi class cho thẻ đó, sang thẻ kế lại đọc: mỗi lần đọc sau một lần ghi có thể ép layout, và làm liên tiếp nhiều lần thì càng tệ {e2}. MDN mô tả đúng kiểu code này: phát hiện giao cắt bằng handler và vòng lặp gọi `getBoundingClientRect()` cho từng phần tử, tất cả chạy trên main thread nên dễ gây vấn đề hiệu năng {e1}.

**3. Sửa: tách hai việc, mỗi việc một công cụ.**

- **Ảnh:** dùng `loading="lazy"` có sẵn của trình duyệt. Trước đây chỉ có hai cách hoãn tải ảnh ngoài màn hình: Intersection Observer hoặc handler `scroll`, `resize`, `orientationchange` {e3}. Lazy loading ở mức trình duyệt không cần thư viện, và vẫn tải ảnh khi người dùng tắt JavaScript {e3}. Ảnh nhìn thấy ngay ở viewport đầu thì vẫn tải bình thường, không gắn lazy {e3}.
- **Tải trang kế tiếp:** đặt một phần tử [[Sentinel]] ở cuối danh sách và dùng **một** IntersectionObserver. API cho đăng ký callback chạy khi phần tử đi vào hoặc ra khỏi vùng giao với viewport, trang không phải tự làm gì trên main thread để theo dõi, và trình duyệt tự tối ưu việc tính giao cắt {e1}. `rootMargin` dương mở rộng hộp của root trước khi tính giao cắt, dùng để bắt đầu tải trước khi phần tử thật sự hiện ra {e1}. Giá trị chỉ nhận `px` hoặc `%` {e1}.

```js
const io = new IntersectionObserver(async (entries) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  io.unobserve(sentinel);              // không theo dõi trong lúc đang tải
  await appendNextPage();              // thêm thẻ mới vào DOM
  if (hasMore) io.observe(sentinel);   // observe lại: có lần gọi đầu với trạng thái hiện tại
}, { rootMargin: '0px 0px 600px 0px' });
io.observe(sentinel);
```

Callback chạy trên main thread nên phải nhanh, việc tốn thời gian thì dời sang `requestIdleCallback()` {e1}.

**4. Kiểm lại.** Ghi lại Performance panel với cùng kịch bản cuộn: không còn task dài bắt đầu từ `scroll`, insight Forced Reflow không còn chỉ tới handler cũ {e2}. Kiểm số request ảnh khi mở trang trong tab Network: chỉ ảnh gần viewport được tải. Theo dõi [[INP]] và tỉ lệ khung hình trễ ở production trước và sau bản sửa; ngưỡng mong đợi tùy trang, đây là gợi ý đo, chưa có số {e4}.
## Bẫy: cách sửa hiển nhiên mà sai
**Throttle handler `scroll`.** Throttle giảm **số lần** chạy, không giảm **chi phí mỗi lần**: mỗi lần chạy vẫn lặp qua toàn bộ thẻ, vẫn đọc hình học xen giữa các lần ghi nên vẫn có thể ép layout {e2}. Danh sách càng dài thì mỗi lần chạy càng nặng, và giữa hai lần chạy, thẻ có thể đã lướt qua viewport mà không được tải. Đây là phân tích từ cơ chế, không có số đo riêng {e4}.

**Tạo một IntersectionObserver cho mỗi thẻ.** Không sai về kết quả nhưng thừa: một observer theo dõi được bao nhiêu phần tử cũng được, miễn chung cấu hình giao cắt {e1}. Gom về một observer giúp code gỡ dọn đơn giản (một lần `disconnect()`); nhận định về chi phí bộ nhớ là kinh nghiệm, chưa đo {e4}.

**Quên rằng observer chỉ báo khi trạng thái giao cắt đổi.** Với `threshold` mặc định 0, callback được gọi vào khoảng lúc `isIntersecting` đổi giá trị {e1}. Nếu trang mới tải về quá ngắn và sentinel vẫn nằm trong vùng giao, sẽ không có lần gọi nào nữa và danh sách đứng im. Code mẫu ở trên gọi `observe` lại sau mỗi lần tải: observer luôn gọi callback lần đầu khi được giao một phần tử mới để theo dõi {e1}.
## Đánh đổi
- **IntersectionObserver không cho biết chính xác bao nhiêu pixel giao nhau** {e1}. Hiệu ứng gắn theo từng pixel cuộn (thanh tiến độ đọc, parallax) không hợp với nó.
- **`loading="lazy"` ít quyền điều khiển hơn**: trình duyệt tự chọn khoảng cách bắt đầu tải theo loại kết nối, và con số này đã được Chrome điều chỉnh qua các phiên bản {e3}. Nếu cần tải trước theo logic riêng (ví dụ theo hướng cuộn), bạn phải tự viết bằng IntersectionObserver.
- **`rootMargin` lớn** tải trước nhiều hơn, cuộn mượt hơn, nhưng tốn băng thông cho nội dung người dùng có thể không bao giờ xem; chọn con số là đánh đổi theo sản phẩm {e4}.
- **Khi nào giữ listener `scroll`:** khi thật sự cần vị trí cuộn chính xác ở từng khung hình. Khi đó listener nên là passive và chỉ đọc giá trị rẻ, gom việc ghi DOM lại; đây là gợi ý kinh nghiệm {e4}.
## Câu đào sâu
- **Ảnh nằm trong một carousel cuộn ngang bên trong trang: đặt `rootMargin` rồi mà ảnh vẫn chỉ tải khi đã hiện ra, vì sao?** Mặc định, giao cắt chỉ được tính khi container đã vào root **và** phần tử đã vào vùng cắt của container cuộn chứa nó {e1}. `rootMargin` chỉ nới hộp của root, không nới vùng cắt của container cuộn lồng bên trong. Tùy chọn `scrollMargin` cộng lề cho mọi container cuộn lồng nhau trong root, nên một observer dùng được cho mọi phần tử lồng nhau {e1}. MDN ghi một số phần của API có mức hỗ trợ khác nhau giữa các trình duyệt, nên kiểm bảng tương thích trước khi dựa vào `scrollMargin` {e1}.
- **Đội quảng cáo muốn đếm lượt hiển thị thật, quảng cáo bị che hay mờ thì không tính: IntersectionObserver có đủ không?** Mặc định thì không, nó chỉ báo phần tử đã vào vùng viewport. Với đo quảng cáo, điều quan trọng là phần tử không bị che hay biến dạng {e1}. Tùy chọn `trackVisibility` kiểm thêm điều đó, nhưng phép tính rất tốn kém, chỉ dùng khi cần, và phải đặt `delay` tối thiểu 100 milliseconds {e1}.
- **Callback phải gọi API và render nhiều thẻ thì có làm giật lại không?** Có thể, vì callback chạy trên main thread {e1}. Giữ callback ngắn: chỉ đánh dấu và khởi động việc tải, phần tốn thời gian thì dời đi, MDN gợi ý `requestIdleCallback()` {e1}. Khi số thẻ trong DOM tiếp tục tăng, vấn đề chuyển sang kích thước DOM và nên cân nhắc virtualization; đây là nhận định kinh nghiệm {e4}.
- **Người dùng cuộn rất nhanh qua 50 thẻ: có tải cả 50 ảnh không?** Với cách tự viết, tùy logic của bạn; đã `unobserve` sau khi tải thì mỗi phần tử chỉ được tải một lần. Thông báo của observer được xếp hàng và có thể gom nhiều entry trong một lần gọi, nên khi cần thứ tự chính xác hãy dựa vào `entry.time` {e1}. Có hủy tải ảnh đã lướt qua hay không là chính sách riêng, chưa kiểm {e4}.
## Trả lời mẫu 60 giây
Handler scroll lặp qua hàng trăm thẻ, đọc getBoundingClientRect xen giữa các lần ghi DOM, nên mỗi lần cuộn là một task dài với nhiều lần layout bị ép tính lại {e2}. Tôi xác nhận bằng Performance panel và insight Forced Reflow, ở production thì nhìn forcedStyleAndLayoutDuration của Long Animation Frame {e2}. Throttle chỉ giảm số lần chạy, mỗi lần vẫn nặng như cũ. Tôi tách hai việc: ảnh dùng loading lazy của trình duyệt, còn tải trang kế tiếp dùng một IntersectionObserver chung trên một sentinel, rootMargin dương để tải trước {e3} {e1}. Sau mỗi lần tải tôi observe lại sentinel, vì observer chỉ báo khi trạng thái giao cắt đổi {e1}. Đổi lại, observer không cho vị trí chính xác từng pixel, nên hiệu ứng gắn theo cuộn vẫn cần cách khác {e1}.
:::

:::en
# A product list stutters while scrolling because a scroll listener calls getBoundingClientRect on hundreds of cards: moving to IntersectionObserver and what it does not handle for you
## Scenario
Problem statement: an [[Infinite scroll]] product list holds about 500 cards after a few "load more" rounds {e5}. The old code attaches a `scroll` listener to `window`; on every run it loops over every card, calls `getBoundingClientRect()`, sets the image `src` and adds an `is-loaded` class for cards near the viewport, and if the last card is near the bottom it calls the API for the next page.

Mobile users report janky scrolling, especially after scrolling far. In review, someone suggests that wrapping the handler in a 100 ms [[Throttle]] is enough {e5}.
## Question
Why does this code make scrolling janky, does throttling fix it, and what do you replace it with?
## Diagram
Each scroll event is an interleaved read and write loop on the [[Main thread]], forcing the browser to compute layout many times {e2}:

```mermaid
flowchart LR
  S["scroll event"] --> L["Loop over 500 cards"]
  L --> R["Read getBoundingClientRect()"]
  R --> W["Write: set src, add class"]
  W -->|"Next card: read again"| F["Layout forced again"]
  F --> R
  L --> T["Long task, frame delayed"]
```

Pick the tool by what you need to know:

```mermaid
flowchart TD
  Q["Need to react while scrolling"] --> A{"What do you need to know?"}
  A -->|"An image is about to enter the screen"| IMG["The img loading lazy attribute"]
  A -->|"A data block or the end of the list is about to enter"| IO["One shared IntersectionObserver, rootMargin to preload"]
  A -->|"The exact pixel position"| SC["A passive scroll event or a scroll-driven animation"]
  IO --> U["unobserve after loading, disconnect when the page goes away"]
```
## How to approach it
**1. Measure.** Record the Performance panel in Chrome DevTools while scrolling on a slow device or with CPU throttling on. Look for [[Long task]] entries that start from a `scroll` event and contain many small Layout blocks interleaved with JavaScript. DevTools has a Forced Reflow insight that points out where layout is forced synchronously {e2}. In production you can detect it with the Long Animation Frame API, through the `forcedStyleAndLayoutDuration` property in its script attribution {e2}.

**2. Narrow it down.** The normal order is JavaScript, then style, then layout; but JavaScript can force the browser to perform layout earlier, which is called forced synchronous layout or forced reflow {e2}. The loop reads one card's geometry, writes that card's class, then reads the next card: each read after a write can force layout, and doing it many times in quick succession makes it worse {e2}. MDN describes exactly this kind of code: intersection detection with event handlers and loops calling `getBoundingClientRect()` for every element, all running on the main thread and prone to performance problems {e1}.

**3. Fix it: split the two jobs, one tool each.**

- **Images:** use the browser's built-in `loading="lazy"`. Previously there were only two ways to defer offscreen images: Intersection Observer, or `scroll`, `resize` and `orientationchange` handlers {e3}. Browser-level lazy loading needs no library and still loads images when the user disables JavaScript {e3}. Images visible in the first viewport should still load eagerly, without lazy {e3}.
- **Loading the next page:** put a [[Sentinel]] element at the end of the list and use **one** IntersectionObserver. The API runs a callback when an element enters or leaves an intersection with the viewport, so the page no longer has to do anything on the main thread to watch for it, and the browser is free to optimize how it computes intersections {e1}. A positive `rootMargin` grows the root's box before computing intersections, which is used to start loading before the element actually becomes visible {e1}. Its values can only be in `px` or `%` {e1}.

```js
const io = new IntersectionObserver(async (entries) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  io.unobserve(sentinel);              // stop watching while loading
  await appendNextPage();              // add the new cards to the DOM
  if (hasMore) io.observe(sentinel);   // observe again: there is an initial call with the current state
}, { rootMargin: '0px 0px 600px 0px' });
io.observe(sentinel);
```

The callback runs on the main thread, so it must be fast, and anything time-consuming should be moved to `requestIdleCallback()` {e1}.

**4. Verify.** Record the Performance panel again with the same scroll script: no more long tasks starting from `scroll`, and the Forced Reflow insight no longer points to the old handler {e2}. Check the number of image requests on page open in the Network tab: only images near the viewport are fetched. Track [[INP]] and the share of delayed frames in production before and after the fix; the expected threshold depends on the page, and this is a measurement suggestion without numbers {e4}.
## Trap: the obvious fix that is wrong
**Throttling the `scroll` handler.** Throttling reduces **how often** it runs, not **how much each run costs**: each run still loops over every card and still reads geometry between writes, so it can still force layout {e2}. The longer the list, the heavier each run, and between two runs a card can sweep past the viewport without being loaded. This is an analysis from the mechanism, with no separate measurement {e4}.

**Creating one IntersectionObserver per card.** The result is not wrong but wasteful: one observer can watch any number of elements as long as they share the intersection configuration {e1}. A single observer also makes cleanup simple (one `disconnect()`); the memory-cost observation is experience-based and not measured {e4}.

**Forgetting that the observer only reports when the intersection state changes.** With the default `threshold` of 0, the callback is called roughly when `isIntersecting` flips {e1}. If the newly loaded page is too short and the sentinel is still inside the intersection area, there are no further calls and the list stops growing. The sample above calls `observe` again after each load: the observer always calls back once when it is first asked to watch an element {e1}.
## Trade-offs
- **IntersectionObserver does not tell you exactly how many pixels overlap** {e1}. Effects tied to every scroll pixel (a reading progress bar, parallax) are a poor fit for it.
- **`loading="lazy"` gives you less control**: the browser picks the distance at which loading starts based on the connection type, and Chrome has tuned these numbers across versions {e3}. If you need preloading with your own logic (for example by scroll direction), you have to write it with IntersectionObserver yourself.
- **A large `rootMargin`** preloads more and scrolls more smoothly, but spends bandwidth on content the user may never see; choosing the number is a product trade-off {e4}.
- **When to keep a `scroll` listener:** when you really need the exact scroll position on every frame. Then the listener should be passive, read only cheap values and batch the DOM writes; this is an experience-based suggestion {e4}.
## Follow-up questions
- **Images sit in a horizontally scrolling carousel inside the page: with `rootMargin` set, they still only load once visible. Why?** By default an intersection is observed only when the container has scrolled into the root **and** the element has scrolled into the clipping rectangle of its own scroll container {e1}. `rootMargin` only grows the root's box, not the clipping area of a nested scroll container. The `scrollMargin` option adds margin to every nested scroll container in the root, so one observer works for all nested targets {e1}. MDN notes that some parts of the API have varying levels of support, so check the compatibility table before relying on `scrollMargin` {e1}.
- **The ads team wants to count real impressions, not ads that are covered or faded: is IntersectionObserver enough?** Not by default; it only reports that the element entered the viewport area. For ad impressions it matters that the element is not hidden or distorted {e1}. The `trackVisibility` option checks that as well, but the calculation is computationally expensive, should only be used when necessary, and needs a `delay` of at least 100 milliseconds {e1}.
- **If the callback has to call an API and render many cards, does the jank come back?** It can, because the callback runs on the main thread {e1}. Keep the callback short: mark and start the load, and move time-consuming work elsewhere, where MDN suggests `requestIdleCallback()` {e1}. As the number of cards in the DOM keeps growing, the problem shifts to DOM size and virtualization is worth considering; this is an experience-based observation {e4}.
- **The user flings past 50 cards: do all 50 images load?** With hand-written logic it depends on that logic; with `unobserve` after loading, each element loads only once. Observer notifications are queued and one call can batch several entries, so use `entry.time` when you need exact ordering {e1}. Whether to cancel images that were swept past is a separate policy, not checked here {e4}.
## 60-second model answer
The scroll handler loops over hundreds of cards and reads getBoundingClientRect between DOM writes, so every scroll becomes a long task with many forced layouts {e2}. I confirm it with the Performance panel and the Forced Reflow insight, and in production with forcedStyleAndLayoutDuration from Long Animation Frames {e2}. Throttling only reduces how often it runs, and each run stays just as heavy. I split the two jobs: images use the browser's lazy loading, and loading the next page uses one shared IntersectionObserver on a sentinel, with a positive rootMargin to preload {e3} {e1}. After each load I observe the sentinel again, because the observer only reports when the intersection state changes {e1}. The trade-off is that the observer does not give exact pixel positions, so scroll-linked effects still need another approach {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API
  ghi-chu: MDN mô tả cách cũ dùng handler và vòng lặp gọi getBoundingClientRect chạy trên main thread gây vấn đề hiệu năng; Intersection Observer cho đăng ký callback, trang không phải làm gì trên main thread để theo dõi; callback được gọi cả lần đầu khi observer được giao phần tử; rootMargin chỉ nhận px hoặc %, số dương nới hộp root để tải trước; không cho biết chính xác số pixel giao nhau; callback chạy trên main thread, việc tốn thời gian dùng requestIdleCallback; threshold 0 thì gọi khoảng lúc isIntersecting đổi; entry được xếp hàng, dùng entry.time để sắp thứ tự; scrollMargin cho container cuộn lồng nhau, một observer cho mọi phần tử lồng; trackVisibility tốn kém, delay tối thiểu 100 ms, dùng cho đo quảng cáo; một observer theo dõi được nhiều phần tử; một số phần có mức hỗ trợ khác nhau.
- id: e2
  loai: nguon
  url: https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing
  ghi-chu: web.dev nói JavaScript có thể ép trình duyệt tính layout sớm, gọi là forced synchronous layout hay forced reflow; làm nhiều lần liên tiếp thì càng tệ (layout thrashing); DevTools có insight Forced Reflow; ở production phát hiện qua Long Animation Frame API, thuộc tính forcedStyleAndLayoutDuration.
- id: e3
  loai: nguon
  url: https://web.dev/articles/browser-level-image-lazy-loading
  ghi-chu: web.dev nói trước đây hoãn tải ảnh bằng Intersection Observer hoặc handler scroll, resize, orientationchange; lazy loading mức trình duyệt không cần thư viện, vẫn tải ảnh khi tắt JavaScript; ảnh trong viewport đầu nên tải ngay; Chrome đã điều chỉnh ngưỡng khoảng cách tới viewport theo loại kết nối.
- id: e4
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và phân tích từ cơ chế, chưa có số đo riêng - throttle không giảm chi phí mỗi lần chạy, chi phí của nhiều observer, chọn rootMargin, khi nào giữ scroll listener, virtualization khi DOM lớn, chính sách hủy tải ảnh, chỉ số theo dõi sau bản sửa.
- id: e5
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
:::
