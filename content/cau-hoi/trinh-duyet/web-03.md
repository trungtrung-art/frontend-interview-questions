---
id: web-03
mang: trinh-duyet
tang: sau
tags: [lcp, preload, fetchpriority, preconnect, resource-hints]
lien-quan: [web-01, perf-03]
cap-nhat: 2026-12-14
---

:::vi
# Ảnh hero nằm trong CSS làm LCP chậm: chọn preload, fetchpriority hay preconnect, và vì sao preload mọi thứ lại phản tác dụng
## Tình huống
Đề bài: trang chủ có [[LCP]] ở p75 khoảng 3,8 s trên mobile {e10}. Phần tử LCP là khối hero, ảnh nằm trong CSS: `.hero { background-image: url(https://img.cdn.example/hero.avif) }`. Font Inter tự host, khai báo bằng `@font-face` trong cùng file CSS. Trang còn nhúng SDK chat từ một origin bên thứ ba và một carousel 4 ảnh ngay dưới hero.

Một thành viên đề xuất: thêm `<link rel="preload">` cho ảnh hero, 4 file font, mọi chunk JS và SDK chat, rồi `preconnect` tới cả 8 origin mà trang dùng "cho chắc".
## Câu hỏi
Vì sao ảnh hero tải muộn? Mỗi loại [[Resource hint]] giải quyết vấn đề gì, bạn sẽ dùng cái nào ở đây, và vì sao đề xuất preload mọi thứ là sai?
## Sơ đồ
LCP chia thành bốn phần nối nhau, không chồng và không hở {e1}:

```mermaid
flowchart LR
  A["TTFB: tới byte HTML đầu tiên"] --> B["Resource load delay: từ TTFB tới lúc bắt đầu tải ảnh"]
  B --> C["Resource load duration: tải ảnh"]
  C --> D["Element render delay: ảnh tải xong tới lúc vẽ"]
```

Chọn gợi ý theo câu hỏi "trình duyệt chưa biết điều gì":

```mermaid
flowchart TD
  Q["Tài nguyên cần sớm hơn"] --> A{"Dùng ở trang hiện tại?"}
  A -->|"Không, trang kế tiếp"| PF["prefetch, ưu tiên thấp"]
  A -->|"Có"| B{"Preload scanner thấy trong HTML?"}
  B -->|"Có, chỉ xếp sai hàng"| FP["fetchpriority high hoặc low"]
  B -->|"Không: ảnh nền CSS, font"| C{"Biết URL chính xác?"}
  C -->|"Có"| PL["preload, as đúng, crossorigin nếu là font"]
  C -->|"Chỉ biết origin"| PC["preconnect cho vài origin quan trọng, còn lại dns-prefetch"]
```
## Cách xử lý
**1. Đo.** Trace trong Performance panel có insight chia LCP thành các phần thời gian, và Lighthouse có chẩn đoán phần tử LCP với cùng kiểu chia nhỏ {e1}. Trong Network panel, bật cột Priority để xem độ ưu tiên trình duyệt gán cho từng tài nguyên {e3}. Trong trace, di chuột lên request sẽ thấy độ ưu tiên và việc nó có chặn render hay không, còn tab Summary có cả Initial Priority và Priority cuối {e8}.

**2. Khoanh vùng.** Thứ cần xem trước là resource load delay: tài nguyên LCP nên bắt đầu tải cùng lúc với tài nguyên đầu tiên của trang, bắt đầu muộn hơn là còn chỗ cải thiện {e1}. Ở đây ảnh chỉ được nhắc trong CSS, nên trình duyệt chỉ biết tới nó sau khi tải và xử lý CSS; web.dev nêu đúng trường hợp phần tử LCP cần ảnh nền CSS là không phát hiện được từ HTML {e1}. Thêm nữa, ảnh nằm ở origin khác, nên trình duyệt phải kết nối tới origin đó trước khi tải được {e1}. Ảnh mặc định bắt đầu ở ưu tiên Low và chỉ được nâng lên High khi layout thấy nó nằm trong viewport, điều này thường làm ảnh hero chậm đáng kể {e3}.

**3. Sửa, theo thứ tự ưu tiên.**

- **Cho preload scanner thấy ảnh.** Cách gọn nhất là đổi hero thành `<img src="..." fetchpriority="high">` trong HTML: tài nguyên LCP nên phát hiện được từ chính HTML, và `fetchpriority="high"` báo cho trình duyệt đây là ảnh quan trọng {e1}.
- **Nếu buộc phải giữ ảnh nền CSS** thì preload kèm ưu tiên cao để nó bắt đầu tải cùng stylesheet {e1}. web.dev nói preload vẫn cần cho ảnh LCP nằm trong CSS, và thêm `fetchpriority="high"` vào preload để nâng ưu tiên {e3}.
- **Kết nối sớm tới origin ảnh.** `preconnect` làm trước DNS, TCP và TLS, có lợi cho request khác origin, không có lợi cho cùng origin vì kết nối đã mở {e4}. Tốt hơn nữa là host ảnh cùng origin với HTML để dùng lại kết nối có sẵn {e1}.
- **Font:** preload với `as="font"`, `type` và `crossorigin`. Font được tải ở chế độ CORS ẩn danh, nên `crossorigin` phải khớp chế độ CORS của request thật, kể cả khi không khác origin {e5}. Thiếu `crossorigin` thì font bị tải hai lần {e6}.
- **SDK chat** không cần cho LCP: chỉ `dns-prefetch`, vì `preconnect` chỉ nên dành cho vài kết nối quan trọng nhất {e4}.
- **Carousel:** ảnh đầu tiên giữ ưu tiên cao, các ảnh còn lại `fetchpriority="low"`, vì chúng có thể bị coi là "đủ gần" viewport và được nâng ưu tiên dù đã có `loading="lazy"` {e3}.

```html
<link rel="preconnect" href="https://img.cdn.example">
<link rel="preload" href="/fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="dns-prefetch" href="https://chat.vendor.example">
<!-- trong body -->
<img class="hero" src="https://img.cdn.example/hero.avif" fetchpriority="high" alt="...">
```

**4. Kiểm lại.** Ghi lại trace với cùng cấu hình: trong Network, ảnh hero phải bắt đầu tải gần lúc stylesheet đầu tiên bắt đầu, và resource load delay trong insight LCP gần bằng không {e1}. Sau deploy, so LCP p75 với mốc tốt là 2,5 s trở xuống {e7}.
## Bẫy: cách sửa hiển nhiên mà sai
**Preload mọi thứ và preconnect tới mọi origin.** Preload là lệnh bắt buộc với trình duyệt, không phải gợi ý, nên phải dùng dè sẻn và chỉ cho tài nguyên quan trọng nhất {e6}. Khi quá nhiều tài nguyên được ưu tiên thì thực chất không cái nào được ưu tiên, và tác hại rõ nhất trên mạng chậm, nơi băng thông bị tranh nhau {e6}. Preload không dùng tới còn sinh cảnh báo trong Console của Chrome khoảng 3 giây sau sự kiện `load` {e6}. Với `preconnect`, preconnect tới nhiều origin bên thứ ba có thể phản tác dụng {e4}. Gắn `fetchpriority="high"` cho hơn một hai ảnh cũng làm việc đặt ưu tiên mất tác dụng {e1}.

**`loading="lazy"` cho mọi ảnh, kể cả hero.** Không bao giờ lazy-load ảnh LCP, vì nó luôn thêm resource load delay không cần thiết {e1}.

**Preload thiếu `as` hoặc thiếu `crossorigin`.** Thiếu `as` hoặc `as` sai thì trình duyệt không biết đang tải gì nên không đặt đúng ưu tiên, và một số tài nguyên như script có thể bị tải hai lần {e6}. Font thiếu `crossorigin` cũng bị tải hai lần {e6}.
## Đánh đổi
- **`fetchpriority` chỉ là gợi ý:** trình duyệt cố tôn trọng nhưng có thể áp quy tắc riêng khi xung đột {e3}. CDN cũng không thực hiện ưu tiên HTTP/2, HTTP/3 đồng đều, nên kết quả khó kiểm thử {e3}.
- **Preload là bắt buộc:** URL sai hoặc không dùng tới là phí băng thông {e6}. Ảnh hero đổi theo kích thước màn hình thì preload kèm thuộc tính `media` để không tải nhầm ảnh {e5}.
- **Preconnect giữ kết nối mở:** chỉ đáng cho vài origin chắc chắn dùng sớm, phần còn lại dùng `dns-prefetch` chỉ làm trước bước DNS {e4}.
- **Đưa ảnh vào HTML** là sửa ở gốc, nhưng phải sửa template và cách làm art direction mà CSS đang lo; chi phí này là nhận định kinh nghiệm {e11}.
## Câu đào sâu
- **Nén ảnh hero sang AVIF nhỏ hơn mà LCP không giảm, vì sao?** Giảm resource load duration có thể chỉ dồn thời gian sang element render delay, ví dụ khi phần tử LCP bị ẩn tới lúc JavaScript chạy xong {e1}. Phải xem cả bốn phần, không chỉ kích thước ảnh {e1}.
- **`preload` khác `prefetch` thế nào?** `prefetch` là cho điều hướng tương lai, kết quả nằm trong HTTP cache, và trình duyệt cho nó ưu tiên thấp hơn preload vì trang hiện tại quan trọng hơn trang kế tiếp {e9}. Với tài liệu HTML của trang kế, MDN khuyên dùng Speculation Rules API nơi được hỗ trợ {e9}.
- **Đã preload ảnh ở đầu `<head>` rồi, có cần thêm `fetchpriority="high"` không?** Nếu preload đã nằm đầu `<head>` thì ưu tiên cao có thể không cải thiện LCP đáng kể; nếu preload đứng sau các tài nguyên khác thì ưu tiên cao có thể giúp {e3}. Preload giải bài toán phát hiện, Fetch Priority giải bài toán ưu tiên {e3}.
- **Preload font cùng origin mà vẫn tải hai lần, vì sao?** Vì `crossorigin` phải khớp chế độ CORS của request thật kể cả khi cùng origin, mà font luôn tải ở chế độ CORS ẩn danh {e5}.
- **Stylesheet in có `media="print"` mà đặt `fetchpriority="high"` thì sao?** CSS có `media` không khớp không được preload scanner tải, chỉ được xử lý khi parser chính tới, thường là rất muộn, kể cả khi có `fetchpriority="high"` {e3}.
## Trả lời mẫu 60 giây
Ảnh hero tải muộn vì nó chỉ được nhắc trong CSS, nên preload scanner không thấy nó trong HTML, lại nằm ở origin khác và mặc định có ưu tiên thấp {e1} {e3}. Tôi đo bằng phần chia nhỏ LCP trong Performance panel và cột Priority trong Network, tập trung vào resource load delay {e1}. Cách sửa tốt nhất là đưa ảnh vào HTML bằng thẻ img có fetchpriority high; nếu phải giữ ảnh nền thì preload kèm ưu tiên cao, preconnect tới origin ảnh, preload font kèm crossorigin, còn SDK chat chỉ dns-prefetch {e1} {e4} {e5}. Preload mọi thứ là sai vì preload là bắt buộc, khi mọi thứ được ưu tiên thì không gì được ưu tiên, và preconnect quá nhiều origin phản tác dụng {e6} {e4}. Đánh đổi là fetchpriority chỉ là gợi ý mà CDN có thể không tôn trọng, nên phải đo lại LCP p75 sau khi deploy {e3} {e7}.
:::

:::en
# A hero image in CSS slows down LCP: choosing preload, fetchpriority or preconnect, and why preloading everything backfires
## Scenario
Problem statement: the home page has a p75 [[LCP]] of about 3.8 s on mobile {e10}. The LCP element is the hero block, with the image in CSS: `.hero { background-image: url(https://img.cdn.example/hero.avif) }`. The Inter font is self-hosted and declared with `@font-face` in the same CSS file. The page also embeds a chat SDK from a third-party origin and a 4-image carousel right below the hero.

A teammate proposes: add `<link rel="preload">` for the hero image, 4 font files, every JS chunk and the chat SDK, then `preconnect` to all 8 origins the page uses "just in case".
## Question
Why does the hero image load late? What problem does each kind of [[Resource hint]] solve, which would you use here, and why is preloading everything wrong?
## Diagram
LCP splits into four consecutive subparts with no overlap or gap {e1}:

```mermaid
flowchart LR
  A["TTFB: until the first HTML byte"] --> B["Resource load delay: from TTFB until the image starts loading"]
  B --> C["Resource load duration: loading the image"]
  C --> D["Element render delay: image loaded until painted"]
```

Pick a hint by asking "what does the browser not know yet":

```mermaid
flowchart TD
  Q["A resource needed earlier"] --> A{"Used on the current page?"}
  A -->|"No, the next page"| PF["prefetch, low priority"]
  A -->|"Yes"| B{"Does the preload scanner see it in HTML?"}
  B -->|"Yes, only queued wrong"| FP["fetchpriority high or low"]
  B -->|"No: CSS background, font"| C{"Exact URL known?"}
  C -->|"Yes"| PL["preload, correct as, crossorigin for fonts"]
  C -->|"Only the origin"| PC["preconnect for a few key origins, dns-prefetch for the rest"]
```
## How to approach it
**1. Measure.** A Performance panel trace has an insight that breaks LCP into subpart timings, and Lighthouse has an LCP element diagnostic with the same kind of breakdown {e1}. In the Network panel, enable the Priority column to see the priority the browser assigned to each resource {e3}. In the trace, hovering over a request shows its priority and whether it is render-blocking, and the Summary tab shows both Initial Priority and the final Priority {e8}.

**2. Narrow it down.** Look at resource load delay first: the LCP resource should start loading at the same time as the first resource of the page, and starting later means there is room to improve {e1}. Here the image is only referenced in CSS, so the browser learns about it only after loading and processing the CSS; web.dev lists exactly the case of an LCP element needing a CSS background image as not discoverable from the HTML {e1}. On top of that, the image is on another origin, so the browser must connect to that origin before it can load {e1}. Images start at Low priority by default and are only boosted to High once layout finds them in the viewport, which often delays hero images significantly {e3}.

**3. Fix it, in order of preference.**

- **Let the preload scanner see the image.** The cleanest fix is to turn the hero into an `<img src="..." fetchpriority="high">` in the HTML: the LCP resource should be discoverable from the HTML itself, and `fetchpriority="high"` tells the browser this image matters {e1}.
- **If the CSS background must stay**, preload it with a high priority so it starts loading together with the stylesheet {e1}. web.dev says preload is still required for LCP images in CSS backgrounds, and to add `fetchpriority="high"` on the preload to boost it {e3}.
- **Connect early to the image origin.** `preconnect` performs DNS, TCP and TLS ahead of time, helps cross-origin requests and has no benefit for same-origin requests because the connection is already open {e4}. Better still, host the image on the same origin as the HTML to reuse the existing connection {e1}.
- **Font:** preload with `as="font"`, `type` and `crossorigin`. Fonts are fetched in anonymous-mode CORS, so `crossorigin` must match the real request's CORS mode, even when the fetch is not cross-origin {e5}. Without `crossorigin` the font is fetched twice {e6}.
- **The chat SDK** is not needed for LCP: just `dns-prefetch`, because `preconnect` is best kept for the few most critical connections {e4}.
- **Carousel:** keep the first image at high priority and give the rest `fetchpriority="low"`, because they may be considered "close enough" to the viewport and get boosted even with `loading="lazy"` {e3}.

```html
<link rel="preconnect" href="https://img.cdn.example">
<link rel="preload" href="/fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="dns-prefetch" href="https://chat.vendor.example">
<!-- in body -->
<img class="hero" src="https://img.cdn.example/hero.avif" fetchpriority="high" alt="...">
```

**4. Verify.** Record the trace again with the same settings: in Network, the hero image should start loading close to when the first stylesheet starts, and resource load delay in the LCP insight should be near zero {e1}. After deploying, compare p75 LCP against the good threshold of 2.5 s or less {e7}.
## Trap: the obvious fix that is wrong
**Preloading everything and preconnecting to every origin.** Preload is mandatory for the browser, not a hint, so use it sparingly and only for the most critical resources {e6}. If too many resources are prioritized, effectively none of them are, and the harm is worst on slow networks where bandwidth contention is more visible {e6}. Unused preloads also trigger a Chrome Console warning about 3 seconds after the `load` event {e6}. As for `preconnect`, preconnecting to many third-party domains can be counterproductive {e4}. Setting `fetchpriority="high"` on more than one or two images also makes prioritization unhelpful {e1}.

**`loading="lazy"` on every image, including the hero.** Never lazy-load the LCP image, because it always adds unnecessary resource load delay {e1}.

**Preload without `as` or without `crossorigin`.** Missing or invalid `as` means the browser does not know what it is fetching, so it cannot set the right priority, and some resources such as scripts may be fetched twice {e6}. A font without `crossorigin` is also fetched twice {e6}.
## Trade-offs
- **`fetchpriority` is only a hint:** the browser tries to respect it but may apply its own preferences to resolve conflicts {e3}. CDNs also do not implement HTTP/2 and HTTP/3 prioritization uniformly, which makes results hard to test {e3}.
- **Preload is mandatory:** a wrong or unused URL wastes bandwidth {e6}. If the hero image changes with screen size, preload with a `media` attribute so the wrong image is not fetched {e5}.
- **Preconnect holds a connection open:** only worth it for a few origins surely used early; the rest get `dns-prefetch`, which only does the DNS step ahead of time {e4}.
- **Moving the image into HTML** fixes the root cause, but you must change templates and the art direction that CSS handled; this cost is an experience-based observation {e11}.
## Follow-up questions
- **You compressed the hero to a smaller AVIF and LCP did not improve: why?** Reducing resource load duration can just shift the time into element render delay, for example when the LCP element stays hidden until JavaScript finishes {e1}. You must look at all four subparts, not only image size {e1}.
- **How does `preload` differ from `prefetch`?** `prefetch` is for future navigations, its result goes into the HTTP cache, and browsers give it lower priority than preload because the current page matters more than the next {e9}. For the next page's HTML document, MDN advises the Speculation Rules API where supported {e9}.
- **The image is already preloaded at the top of `<head>`: do you still need `fetchpriority="high"`?** If the preload is already among the first items in `<head>`, high priority might not improve LCP significantly; if the preload comes after other resources, high priority can help {e3}. Preload solves discovery, Fetch Priority solves priority {e3}.
- **A same-origin font preload is still fetched twice: why?** Because `crossorigin` must match the real request's CORS mode even for same-origin fetches, and fonts are always fetched in anonymous-mode CORS {e5}.
- **What if a print stylesheet with `media="print"` gets `fetchpriority="high"`?** CSS whose media does not match is not fetched by the preload scanner and is only processed when the main parser reaches it, usually very late, even with `fetchpriority="high"` {e3}.
## 60-second model answer
The hero image loads late because it is only referenced in CSS, so the preload scanner cannot see it in the HTML, it sits on another origin, and it starts at low priority {e1} {e3}. I measure with the LCP subpart breakdown in the Performance panel and the Priority column in Network, focusing on resource load delay {e1}. The best fix is moving the image into HTML as an img with high fetchpriority; if it must stay a background, I preload it with high priority, preconnect to the image origin, preload the font with crossorigin, and only dns-prefetch the chat SDK {e1} {e4} {e5}. Preloading everything is wrong because preload is mandatory, when everything is prioritized nothing is, and preconnecting too many origins backfires {e6} {e4}. The trade-off is that fetchpriority is only a hint a CDN may ignore, so I re-measure p75 LCP after deploying {e3} {e7}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/articles/optimize-lcp
  ghi-chu: "web.dev Optimize LCP: chia LCP thành TTFB, resource load delay, resource load duration, element render delay, không chồng và không hở; Performance panel và Lighthouse có phần chia nhỏ; tài nguyên LCP nên bắt đầu tải cùng tài nguyên đầu tiên; ảnh nền CSS không phát hiện được từ HTML; preload kèm fetchpriority high; origin khác phải kết nối trước; không lazy-load ảnh LCP; fetchpriority high cho hơn một hai ảnh mất tác dụng; nén ảnh có thể chỉ dồn thời gian sang element render delay."
- id: e3
  loai: nguon
  url: https://web.dev/articles/fetch-priority
  ghi-chu: "web.dev Fetch Priority: cột Priority trong Network panel; ảnh bắt đầu ở Low, được nâng High khi layout thấy trong viewport; preload vẫn cần cho ảnh LCP là nền CSS, thêm fetchpriority high; ảnh carousel ngoài viewport có thể được nâng dù có loading lazy nên dùng fetchpriority low; fetchpriority là gợi ý; CDN không thực hiện ưu tiên HTTP/2, HTTP/3 đồng đều; preload ở đầu head thì high có thể không cải thiện nhiều; CSS media không khớp không được preload scanner tải."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/preconnect
  ghi-chu: "MDN preconnect: làm trước DNS+TCP+TLS, có lợi cho request khác origin, không có lợi cho cùng origin; preconnect tới nhiều domain bên thứ ba có thể phản tác dụng, chỉ dùng cho kết nối quan trọng nhất, còn lại dns-prefetch."
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/preload
  ghi-chu: "MDN preload: crossorigin phải khớp chế độ CORS và credentials của tài nguyên kể cả khi không khác origin; font tải ở chế độ CORS ẩn danh; link preload nhận thuộc tính media để preload theo kích thước màn hình."
- id: e6
  loai: nguon
  url: https://web.dev/articles/preload-critical-assets
  ghi-chu: "web.dev Preload critical assets: preload là bắt buộc, dùng dè sẻn; preload không dùng tới gây cảnh báo Console khoảng 3 giây sau load; thiếu as hoặc as sai thì không đặt đúng ưu tiên và script có thể bị tải hai lần; font preload thiếu crossorigin bị tải hai lần; quá nhiều tài nguyên được ưu tiên thì thực chất không cái nào được ưu tiên, tệ nhất trên mạng chậm."
- id: e7
  loai: nguon
  url: https://web.dev/articles/lcp
  ghi-chu: "web.dev LCP: LCP tốt là 2,5 giây trở xuống, đo ở phân vị 75 của các lần tải trang."
- id: e8
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/performance/reference
  ghi-chu: "Tài liệu Performance panel: tooltip của request trên track Network cho thấy Priority và có phải Render-blocking hay không; tab Summary có Initial Priority và Priority."
- id: e9
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/prefetch
  ghi-chu: "MDN prefetch: dành cho điều hướng tương lai, kết quả lưu trong HTTP cache, trình duyệt cho prefetch ưu tiên thấp hơn preload vì trang hiện tại quan trọng hơn trang kế; khuyên dùng Speculation Rules API cho tài liệu."
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về chi phí chuyển ảnh nền CSS sang thẻ img (sửa template, art direction). Chưa kiểm.
:::
