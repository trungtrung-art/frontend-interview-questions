---
id: perf-02
mang: hieu-nang
tang: sau
tags: [lcp, element-render-delay, ab-testing, ssr, render-blocking]
lien-quan: [perf-01, web-03, web-01, perf-06]
cap-nhat: 2026-12-14
---

:::vi
# Ảnh hero tải xong từ sớm mà LCP vẫn 3,8 s: element render delay do thư viện A/B test giấu trang, và vì sao nén ảnh hay preload không cứu được
## Tình huống
Giả sử trang chủ là một SPA render ở client. [[RUM]] cho thấy [[LCP]] [[p75]] trên mobile là 3,8 s, và attribution của `web-vitals` cho biết trong đó [[Element render delay]] khoảng 2 s, còn ảnh hero đã tải xong trước mốc 2 s {e10}. Trong `<head>` có một đoạn script của thư viện A/B test đặt `opacity: 0` cho cả trang tới khi thư viện quyết định người dùng thuộc nhóm thử nghiệm nào. Hero là component carousel chỉ được chèn vào DOM sau khi bundle chạy xong.

Team đề xuất: nén ảnh hero sang AVIF nhỏ hơn, thêm `<link rel="preload">` và `fetchpriority="high"`.
## Câu hỏi
Đề xuất đó có giảm LCP không? Bạn chẩn đoán thế nào, và sửa cái gì trước?
## Sơ đồ
Bốn phần của LCP, nối liền nhau, mỗi phần có cách sửa riêng {e1}:

```mermaid
flowchart LR
  A["Bắt đầu điều hướng"] --> T["TTFB"]
  T --> LD["Resource load delay: chưa biết phải tải ảnh"]
  LD --> LU["Resource load duration: đang tải ảnh"]
  LU --> RD["Element render delay: ảnh đã tải, chưa vẽ"]
  RD --> E["LCP"]
  LU -.- F3["Nén ảnh, preload, fetchpriority tác động ở đây"]
  RD -.- F4["Bài này phình ở đây: trang bị giấu, hero chờ JS, CSS chặn, long task"]
  style RD stroke-width:3px
```

Cây chẩn đoán khi render delay lớn:

```mermaid
flowchart TD
  S["Element render delay lớn"] --> Q1{"Phần tử LCP có trong HTML ban đầu?"}
  Q1 -->|"Không, chờ JS chèn vào"| X1["SSR hoặc HTML tĩnh cho hero"]
  Q1 -->|"Có"| Q2{"Có code đang giấu nó?"}
  Q2 -->|"Có, thư viện A/B test"| X2["Chia nhóm ở server hoặc edge, bỏ giấu cả trang"]
  Q2 -->|"Không"| Q3{"CSS hay script đồng bộ trong head chưa tải xong?"}
  Q3 -->|"Có"| X3["Thu nhỏ CSS, bỏ script đồng bộ"]
  Q3 -->|"Không"| X4["Main thread bận long task: chia nhỏ"]
```
## Cách xử lý
**1. Đo: tách LCP thành bốn phần.** Web.dev chia LCP thành TTFB, resource load delay, resource load duration và element render delay {e1}. Bản attribution của `onLCP` trong `web-vitals` trả đúng bốn trường `timeToFirstByte`, `resourceLoadDelay`, `resourceLoadDuration`, `elementRenderDelay` {e2}. Web.dev gợi ý hai phần "delay" nên dưới 10% LCP, còn TTFB và load duration mỗi phần khoảng 40%, và nói rõ đây là hướng dẫn chứ không phải quy tắc cứng {e1}. Ở đề bài, render delay chiếm hơn một nửa LCP, nên đó là chỗ phải sửa {e10}.

**2. Khoanh vùng: vì sao ảnh tải xong mà chưa vẽ.** Web.dev liệt kê bốn lý do: cả trang bị chặn render bởi stylesheet hay script đồng bộ trong `<head>` còn đang tải; tài nguyên LCP đã tải nhưng phần tử LCP chưa được thêm vào DOM vì còn chờ JavaScript; phần tử bị code khác giấu đi, như thư viện A/B test đang chờ quyết định nhóm thử nghiệm; hoặc [[Main thread]] bị [[Long task]] chặn {e1}. Tái hiện trong Performance panel: insight của panel phân tích các phần của LCP, và request chặn render được đánh tam giác đỏ {e3}. Đề bài trúng hai lý do cùng lúc: trang bị giấu và hero chờ bundle {e1}.

Một chi tiết cơ chế: Chromium không coi phần tử có `opacity: 0` là ứng viên LCP {e4}. Nên khi cả trang bị giấu, ảnh hero đã tải xong cũng chưa được tính; LCP chỉ ghi nhận khi trang được hiện ra, và toàn bộ khoảng chờ đó rơi vào render delay {e1} {e4}.

**3. Sửa, theo thứ tự tác động.**

- **Bỏ việc giấu cả trang.** Cách mạnh nhất là chia nhóm thử nghiệm ở server hoặc edge để HTML trả về đã đúng biến thể, không cần giấu gì ở client; nếu chưa làm được thì chỉ giấu đúng phần tử đang thử nghiệm và đặt thời hạn ngắn. Đây là phương án thiết kế, chưa có trang chính thức nói thẳng {e11}.
- **Đưa hero vào HTML ban đầu.** Với SSR, ảnh phát hiện được ngay từ mã HTML, và nội dung trang không phải chờ thêm request JavaScript mới render được {e1}. Slide đầu dùng `<img>` thật có `src` hoặc `srcset`, không lazy-load, vì web.dev nói không bao giờ lazy-load ảnh LCP {e1}.
- **Gỡ chặn render.** Gần như không bao giờ cần script đồng bộ trong `<head>`, và làm vậy hầu như luôn hại hiệu năng {e1}. Stylesheet quá lớn, tải lâu hơn cả ảnh LCP, thì chặn phần tử LCP dù ảnh đã tải xong; cách sửa là thu nhỏ nó, chỉ inline khi nó nhỏ {e1}.
- **Chia long task** còn lại trong lúc tải, vì kể cả khi JavaScript không chặn render, nó vẫn có thể làm trễ LCP {e1}.

**4. Kiểm lại.** Trong trace, mốc LCP phải nằm sát ngay sau khi request ảnh hero xong. Ở field, theo dõi p75 của `elementRenderDelay` theo route trước, rồi mới tới p75 LCP {e2}.
## Bẫy: cách sửa hiển nhiên mà sai
**Nén ảnh, preload và `fetchpriority`.** Ba việc này làm ảnh tải sớm hơn hoặc nhanh hơn, tức tác động lên load delay và load duration {e1}. Web.dev có đúng ví dụ này: giảm kích thước ảnh bằng cách nén hay đổi sang AVIF, WebP làm giảm load duration nhưng không cải thiện LCP, vì thời gian chỉ dồn sang element render delay {e1}. Ở đề bài, ảnh vốn đã về sớm và đang chờ trang được hiện, nên tải nhanh hơn nữa chỉ làm nó chờ lâu hơn {e1} {e10}.

**Thay hero bằng ảnh placeholder mờ cho "có gì đó" sớm.** Chromium bỏ qua ảnh placeholder entropy thấp khi chọn ứng viên LCP, nên LCP vẫn tính theo ảnh thật {e4}.
## Đánh đổi
- **SSR không miễn phí.** Nhược điểm chính của SSR là tốn thêm thời gian xử lý ở server, có thể làm TTFB chậm đi {e1} {e5}. Nếu TTFB đang chiếm phần lớn LCP thì SSR có thể đổi chỗ phình chứ không giảm tổng; phải đo lại cả bốn phần {e1}.
- **Chia nhóm A/B ở server** làm HTML khác nhau theo người dùng, nên khó cache chung ở CDN; đây là nhận định kinh nghiệm, cần cân với lợi ích LCP {e11}.
- **Inline CSS** bớt một request chặn render, nhưng nội dung inline trong HTML không được cache cho các lần tải sau, nên chỉ hợp với stylesheet nhỏ {e1}.
- **Đừng đổi tỉ lệ thành mục tiêu mili giây.** Web.dev cảnh báo không nên đổi các tỉ lệ gợi ý thành con số tuyệt đối {e1}.
## Câu đào sâu
- **Nếu phần tử LCP là chữ chứ không phải ảnh thì sao?** Khi phần tử LCP không cần tải tài nguyên, ví dụ chữ dùng font hệ thống, thì resource load delay và load duration bằng 0 {e1} {e2}. LCP lúc đó gần như là TTFB cộng render delay, và thủ phạm thường là CSS và script chặn render {e1}.
- **Lab không thấy render delay lớn, chỉ field thấy. Vì sao?** Thư viện A/B test có thể không chạy thí nghiệm ở môi trường dev, và máy dev mạnh hơn nên long task ngắn hơn; lab và field khác nhau là bình thường, nên chọn ưu tiên theo field {e6} {e11}.
- **Streaming SSR có giúp không?** Có cho TTFB: một số server cho phép flush sớm phần header hay `<head>` trước khi có phần thân, nên trình duyệt bắt đầu tải CSS và ảnh sớm hơn {e7}. Nhưng nếu hero vẫn bị giấu bởi script A/B test thì render delay vẫn còn {e1}.
- **Sau khi bỏ giấu trang, có bị nháy nội dung (flicker) khi thư viện đổi biến thể không?** Có, nếu vẫn chia nhóm ở client, vì biến thể được áp sau khi trang đã hiện; đó là lý do nên chia nhóm ở server hoặc edge. Đây là nhận định thiết kế, chưa kiểm bằng repro {e11}. Nếu việc đổi biến thể làm bố cục xê dịch thì nó còn cộng vào CLS {e8}.
## Trả lời mẫu 60 giây
Tôi không đoán mà tách LCP thành bốn phần: TTFB, resource load delay, resource load duration và element render delay {e1}. Bản attribution của web-vitals trả đúng bốn số đó ở field {e2}. Ở đây ảnh đã tải xong sớm, render delay chiếm hơn nửa LCP, nên nén ảnh hay preload chỉ làm ảnh chờ lâu hơn: web.dev có đúng ví dụ thời gian bị dồn sang render delay {e1}. Nguyên nhân là thư viện A/B test giấu cả trang, mà Chromium không tính phần tử có opacity bằng 0 là ứng viên LCP, và hero còn chờ JavaScript mới được chèn vào DOM {e1} {e4}. Tôi sẽ chia nhóm thử nghiệm ở server hoặc edge, đưa hero vào HTML bằng SSR, bỏ script đồng bộ trong head {e11} {e1}. Đổi lại, SSR có thể làm TTFB tăng, nên tôi đo lại cả bốn phần sau khi sửa {e1}.
:::

:::en
# The hero image finishes loading early but LCP is still 3.8 s: element render delay from an A/B testing library hiding the page, and why compressing or preloading the image does not help
## Scenario
Suppose the home page is a client-rendered SPA. [[RUM]] shows a mobile [[p75]] [[LCP]] of 3.8 s, and the `web-vitals` attribution says about 2 s of that is [[Element render delay]], while the hero image finished loading before the 2 s mark {e10}. The `<head>` contains a script from an A/B testing library that sets `opacity: 0` on the whole page until the library decides which experiment group the user is in. The hero is a carousel component that is only inserted into the DOM after the bundle has run.

The team proposes: compress the hero to a smaller AVIF, add `<link rel="preload">` and `fetchpriority="high"`.
## Question
Will that proposal reduce LCP? How do you diagnose it, and what do you fix first?
## Diagram
The four parts of LCP, back to back, each with its own fixes {e1}:

```mermaid
flowchart LR
  A["Navigation starts"] --> T["TTFB"]
  T --> LD["Resource load delay: image not yet known"]
  LD --> LU["Resource load duration: image loading"]
  LU --> RD["Element render delay: image loaded, not painted"]
  RD --> E["LCP"]
  LU -.- F3["Compression, preload, fetchpriority act here"]
  RD -.- F4["This case grows here: page hidden, hero waits for JS, blocking CSS, long tasks"]
  style RD stroke-width:3px
```

Diagnosis tree when render delay is large:

```mermaid
flowchart TD
  S["Large element render delay"] --> Q1{"Is the LCP element in the initial HTML?"}
  Q1 -->|"No, waits for JS to insert it"| X1["SSR or static HTML for the hero"]
  Q1 -->|"Yes"| Q2{"Is some code hiding it?"}
  Q2 -->|"Yes, an A/B testing library"| X2["Assign groups on the server or edge, stop hiding the page"]
  Q2 -->|"No"| Q3{"Are CSS or sync scripts in head still loading?"}
  Q3 -->|"Yes"| X3["Shrink CSS, remove sync scripts"]
  Q3 -->|"No"| X4["Main thread busy with long tasks: break them up"]
```
## How to approach it
**1. Measure: split LCP into four parts.** web.dev splits LCP into TTFB, resource load delay, resource load duration and element render delay {e1}. The attribution build of `onLCP` in `web-vitals` reports exactly four fields: `timeToFirstByte`, `resourceLoadDelay`, `resourceLoadDuration`, `elementRenderDelay` {e2}. web.dev suggests the two "delay" parts should each be under 10% of LCP, while TTFB and load duration are each about 40%, and says plainly that these are guidelines, not strict rules {e1}. In this scenario render delay is more than half of LCP, so that is what to fix {e10}.

**2. Narrow it down: why the image has loaded but is not painted.** web.dev lists four reasons: rendering of the whole page is blocked by stylesheets or synchronous scripts in the `<head>` that are still loading; the LCP resource has loaded but the LCP element has not yet been added to the DOM because it is waiting for JavaScript; the element is hidden by other code, such as an A/B testing library still deciding the experiment group; or the [[Main thread]] is blocked by a [[Long task]] {e1}. Reproduce it in the Performance panel: its insights analyze the LCP subparts, and render-blocking requests are marked with a red triangle {e3}. This scenario hits two reasons at once: the page is hidden and the hero waits for the bundle {e1}.

One mechanism detail: Chromium does not treat elements with `opacity: 0` as LCP candidates {e4}. So while the whole page is hidden, the loaded hero image is not counted yet; LCP is only recorded once the page is revealed, and all of that waiting lands in render delay {e1} {e4}.

**3. Fix, in order of impact.**

- **Stop hiding the whole page.** The strongest option is to assign experiment groups on the server or at the edge so the returned HTML is already the right variant and nothing needs hiding on the client; if that is not possible yet, hide only the element under test and set a short timeout. This is a design option with no official page saying it directly {e11}.
- **Put the hero in the initial HTML.** With SSR, the image is discoverable from the HTML source, and the page content does not need additional JavaScript requests to finish before it can render {e1}. The first slide uses a real `<img>` with `src` or `srcset`, not lazy-loaded, because web.dev says never to lazy-load the LCP image {e1}.
- **Remove render blocking.** It is almost never necessary to add synchronous scripts to the `<head>`, and doing so almost always hurts performance {e1}. A stylesheet so large that it takes longer than the LCP image blocks the LCP element even after the image has loaded; the fix is to shrink it, inlining only when it is small {e1}.
- **Break up the remaining long tasks** during load, because even JavaScript that does not block rendering can still delay LCP {e1}.

**4. Verify.** In the trace, the LCP marker should sit right after the hero image request finishes. In the field, watch p75 `elementRenderDelay` per route first, then p75 LCP {e2}.
## Trap: the obvious fix that is wrong
**Compression, preload and `fetchpriority`.** These make the image start earlier or load faster, so they act on load delay and load duration {e1}. web.dev has exactly this example: shrinking the image by compressing it or switching to AVIF or WebP reduces load duration but does not improve LCP, because the time just shifts into element render delay {e1}. In this scenario the image already arrives early and is waiting for the page to be revealed, so loading it even faster only makes it wait longer {e1} {e10}.

**Swapping the hero for a blurry placeholder so "something" shows early.** Chromium ignores low-entropy placeholder images when picking LCP candidates, so LCP is still measured on the real image {e4}.
## Trade-offs
- **SSR is not free.** The main downside of SSR is extra server processing time, which can slow down TTFB {e1} {e5}. If TTFB already dominates LCP, SSR may just move the bulge rather than shrink the total; measure all four parts again {e1}.
- **Assigning A/B groups on the server** makes the HTML differ per user, which makes shared CDN caching harder; this is an experience-based observation to weigh against the LCP gain {e11}.
- **Inlining CSS** removes one render-blocking request, but inlined content in the HTML cannot be cached for later page loads, so it only suits small stylesheets {e1}.
- **Don't turn the ratios into millisecond targets.** web.dev warns against converting the suggested percentages into absolute numbers {e1}.
## Follow-up questions
- **What if the LCP element is text rather than an image?** When the LCP element needs no resource load, for example text in a system font, resource load delay and load duration are 0 {e1} {e2}. LCP is then roughly TTFB plus render delay, and the usual culprits are render-blocking CSS and scripts {e1}.
- **The lab shows no large render delay, only the field does. Why?** The A/B testing library may not run experiments in the dev environment, and a dev machine is faster so long tasks are shorter; lab and field differing is normal, so prioritize with field data {e6} {e11}.
- **Does streaming SSR help?** It helps TTFB: some servers allow early flushing of the headers or the `<head>` before the body is ready, so the browser starts fetching CSS and the image sooner {e7}. But if the hero is still hidden by the A/B script, the render delay remains {e1}.
- **After you stop hiding the page, will content flicker when the library switches variants?** Yes, if groups are still assigned on the client, because the variant is applied after the page is visible; that is why assigning groups on the server or edge is preferable. This is a design observation not checked with a repro {e11}. If switching variants moves the layout, it also adds to CLS {e8}.
## 60-second model answer
I don't guess; I split LCP into four parts: TTFB, resource load delay, resource load duration and element render delay {e1}. The web-vitals attribution build reports exactly those four numbers in the field {e2}. Here the image loads early and render delay is more than half of LCP, so compressing or preloading only makes the image wait longer: web.dev has exactly this example of time shifting into render delay {e1}. The cause is an A/B testing library hiding the whole page, and Chromium does not count elements with zero opacity as LCP candidates, plus the hero waits for JavaScript before it is inserted into the DOM {e1} {e4}. I would assign experiment groups on the server or edge, put the hero in the HTML with SSR, and remove synchronous scripts from the head {e11} {e1}. The cost is that SSR can raise TTFB, so I measure all four parts again after the fix {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/articles/optimize-lcp
  ghi-chu: "Bốn phần TTFB ~40%, Resource load delay <10%, Resource load duration ~40%, Element render delay <10%, these time breakdowns are guidelines, not strict rules, không đổi sang số tuyệt đối; bốn lý do render delay (stylesheets or synchronous scripts in the head, element not yet added to the DOM waiting for JavaScript, hidden by an A/B testing library, main thread blocked due to long tasks); nén ảnh làm thời gian would just shift to the element render delay subpart; SSR làm ảnh discoverable và page content won't require additional JavaScript requests, nhược điểm can slow down your TTFB; Never lazy-load your LCP image; almost never necessary to add synchronous scripts; stylesheet lớn hơn ảnh LCP chặn render, inlined content cannot benefit from caching; text node with system font thì thời gian tải tài nguyên là 0."
- id: e2
  loai: nguon
  url: https://github.com/GoogleChrome/web-vitals
  ghi-chu: "Bản attribution của onLCP có timeToFirstByte, resourceLoadDelay, resourceLoadDuration (if there is one, otherwise 0), elementRenderDelay."
- id: e3
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/performance/reference
  ghi-chu: "Performance panel có insights cho LCP and INP subparts, LCP request discovery; Render-blocking requests are marked with a red triangle in the upper right corner."
- id: e4
  loai: nguon
  url: https://web.dev/articles/lcp
  ghi-chu: "Với trình duyệt Chromium, phần tử bị loại khỏi ứng viên LCP gồm Elements with an opacity of 0 và Placeholder images or other images with a low entropy."
- id: e5
  loai: nguon
  url: https://web.dev/articles/rendering-on-the-web
  ghi-chu: "generating pages on the server takes time, which can increase your page's TTFB."
- id: e6
  loai: nguon
  url: https://web.dev/articles/lab-and-field-data-differences
  ghi-chu: "field data is what you should use to prioritize your efforts."
- id: e7
  loai: nguon
  url: https://web.dev/articles/ttfb
  ghi-chu: "Some servers allow early flushing of the document response to happen before the main body is available, either with just the HTTP headers, or with the head element."
- id: e8
  loai: nguon
  url: https://web.dev/articles/cls
  ghi-chu: "CLS is a measure of the largest burst of layout shift scores for every unexpected layout shift that occurs during the entire lifecycle of a page."
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật. Tỉ lệ gợi ý của bốn phần LCP có nguồn ở e1.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định thiết kế và kinh nghiệm về A/B test (chia nhóm ở server hoặc edge, chỉ giấu phần tử thử nghiệm, ảnh hưởng tới cache CDN, flicker khi đổi biến thể ở client, thí nghiệm có thể không chạy ở dev). web.dev (e1) chỉ nói thư viện A/B test giấu phần tử là một nguyên nhân của render delay.
:::
