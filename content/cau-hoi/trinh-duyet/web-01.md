---
id: web-01
mang: trinh-duyet
tang: sau
tags: [critical-rendering-path, async, defer, render-blocking, fcp, domcontentloaded]
lien-quan: [web-03, web-02, perf-03]
cap-nhat: 2026-12-14
---

:::vi
# Trang sản phẩm trắng lâu dù HTML về nhanh: script đồng bộ trong head, và vì sao gắn async cho tất cả là sai
## Tình huống
Đề bài: trang sản phẩm có HTML trả về nhanh, nhưng trên điện thoại màn hình trắng khá lâu, [[FCP]] ở p75 khoảng 4,2 s {e9}. Phần `<head>` hiện tại:

```html
<link rel="stylesheet" href="/app.css">  <!-- gộp style mọi trang và style in -->
<script src="/ab-test.js"></script>      <!-- đổi tiêu đề, nút theo nhóm thử nghiệm -->
<script src="/vendor.js"></script>
<script src="/app.js"></script>          <!-- dùng thư viện trong vendor.js, init trong DOMContentLoaded -->
<script src="https://analytics.example/a.js"></script>
```

Trong buổi review, một thành viên đề xuất: "Thêm `async` cho cả năm script là xong."
## Câu hỏi
Vì sao HTML về nhanh mà màn hình vẫn trắng lâu? Vì sao gắn `async` cho mọi script là sai, và bạn sẽ sửa phần `<head>` này thế nào?
## Sơ đồ
Parser gặp script cổ điển thì dừng, còn `defer` và `async` tải song song nhưng chạy ở hai thời điểm khác nhau {e2}:

```mermaid
sequenceDiagram
  participant P as HTML parser
  participant N as Mạng
  participant E as Chạy JS
  Note over P,E: Script cổ điển trong head
  P->>N: gặp script src, dừng parse
  N-->>E: tải xong
  E-->>P: chạy xong mới parse tiếp phần body
  Note over P,E: defer
  P->>N: tải song song, parse tiếp
  P->>E: parse xong, chạy các script defer theo thứ tự
  E-->>P: rồi mới phát DOMContentLoaded
  Note over P,E: async
  P->>N: tải song song, parse tiếp
  N-->>E: tải xong là chạy ngay, không theo thứ tự
```

Chọn cách tải cho từng script:

```mermaid
flowchart TD
  S["Một script trong head"] --> Q1{"Phải chạy trước lần vẽ đầu?"}
  Q1 -->|"Có, rất nhỏ"| IN["Inline trong head"]
  Q1 -->|"Có, file ngoài"| BR["async kèm blocking render"]
  Q1 -->|"Không"| Q2{"Phụ thuộc script khác hoặc cần DOM đầy đủ?"}
  Q2 -->|"Có"| DF["defer, giữ đúng thứ tự trong HTML"]
  Q2 -->|"Không, độc lập như analytics"| AS["async"]
```
## Cách xử lý
**1. Đo.** Chạy Lighthouse hoặc ghi trace trong Performance panel: từ Lighthouse 13, audit về tài nguyên chặn render đã gộp vào insight "Render-blocking requests" {e11}. Insight này liệt kê các request đã ngăn lần vẽ đầu tiên của trang {e5}. Trong trace, các vạch FCP và DCL nằm trên dòng thời gian, còn track Network đánh dấu request chặn render bằng tam giác đỏ ở góc trên bên phải {e6}. Bật preset throttling như Slow 4G trong Network panel để thứ tự tải hiện rõ như trên điện thoại {e7}. Số ngoài thực tế lấy từ [[RUM]] bằng thư viện `web-vitals` (`onFCP`), vì đo FCP bằng tay có nhiều trường hợp đặc biệt {e8}.

**2. Khoanh vùng.** Bốn script không có `async`, `defer` hay `type="module"` nên được tải và chạy ngay trước khi trình duyệt parse tiếp {e2}. Chúng nằm trong `<head>`, nên phần `<body>` chưa được parse cho tới khi cả bốn tải và chạy xong, và chưa có nội dung nào để vẽ; MDN mô tả script không `async`, `defer` là chặn render và tạm dừng parse HTML {e1}. Đó là [[Parser-blocking]]. Thêm nữa, script cổ điển phải chờ các stylesheet đã gặp trước nó tải xong {e3}. Lý do là script hay hỏi style đã tính của phần tử, nên CSS chặn JavaScript dù không chặn parse {e1}. Vì vậy `app.css` to làm cả bốn script đứng chờ. `app.css` không khai báo `media` nên luôn là [[Render-blocking]], kể cả phần style chỉ dùng khi in {e4}.

**3. Sửa từng script theo vai trò của nó.**

- `vendor.js` và `app.js` phụ thuộc nhau và cần DOM: đổi sang `defer`, vì script `defer` chạy đúng thứ tự xuất hiện trong tài liệu {e2}. `DOMContentLoaded` chỉ phát sau khi các script `defer` đã tải và chạy xong, nên `init` trong listener của `app.js` vẫn chạy {e3}.
- Analytics độc lập: `async`, vì MDN khuyên dùng `async` cho script chạy độc lập, không phụ thuộc script nào khác {e2}.
- `ab-test.js` đổi nội dung nhìn thấy nên phải chạy trước lần vẽ đầu, nếu không người dùng thấy bản gốc rồi nháy sang bản thử nghiệm; đây là nhận định kinh nghiệm {e10}. Nếu file nhỏ thì inline, đúng gợi ý của insight là inline thứ cần cho lần vẽ đầu mà nhỏ {e5}. Nếu phải là file ngoài thì dùng `<script blocking="render" async>`: script không chặn parse nhưng chắc chắn chạy trước khi bắt đầu render {e2}.
- CSS: tách style in ra `<link rel="stylesheet" href="/print.css" media="print">`, file này không chặn lần render đầu nhưng vẫn được tải với ưu tiên thấp hơn {e4}. Style của trang khác tách thành file riêng để giảm phần chặn render, đúng hướng "chỉ giữ CSS và script cần cho lần vẽ đầu" của insight {e5}.

```html
<link rel="stylesheet" href="/product.css">
<link rel="stylesheet" href="/print.css" media="print">
<script>/* ab-test rút gọn, inline */</script>
<script src="/vendor.js" defer></script>
<script src="/app.js" defer></script>
<script src="https://analytics.example/a.js" async></script>
```

**4. Kiểm lại.** Ghi lại trace với cùng preset throttling: vạch FCP phải sớm hơn và insight không còn liệt kê ba script đã đổi {e6}. Mở console kiểm không có lỗi biến chưa định nghĩa do đổi thứ tự chạy, vì đó là hậu quả điển hình khi script phụ thuộc nhau chạy sai thứ tự {e2}. Sau khi deploy, theo dõi FCP p75 từ `web-vitals` để chắc thay đổi có tác dụng với người dùng thật {e8}.
## Bẫy: cách sửa hiển nhiên mà sai
**Gắn `async` cho cả năm script.** Script `async` chạy ngay khi tải xong và không có gì bảo đảm thứ tự {e2}. MDN có đúng ví dụ này: thư viện và script dùng thư viện cùng `async` thì script có thể chạy trước khi thư viện được định nghĩa và báo lỗi {e2}. Lỗi phụ thuộc tốc độ mạng nên lúc có lúc không, khó tái hiện trên máy dev; đây là nhận định kinh nghiệm {e10}.

Hậu quả thứ hai kín hơn: `app.js` đăng ký `init` trong `DOMContentLoaded`. Với `<script async>`, lúc script chạy thì `DOMContentLoaded` có thể đã phát rồi, và logic setup có thể không bao giờ chạy {e3}. Cuối cùng, `async` không làm script hết tốn: tải xong là nó chạy ngay và chặn trang hiển thị phần còn lại cho tới khi chạy xong {e2}.

**Chuyển hết script xuống cuối `<body>`.** Cách này để nội dung phía trên được parse trước, nhưng các script vẫn là script cổ điển nên vẫn chạy tuần tự và chặn parse phần sau nó {e2}. `defer` trong `<head>` cho cùng mục tiêu, và preload scanner vẫn tìm thấy file để tải sớm trong lúc parser chạy {e1}. Việc `defer` gọn và dễ đọc hơn là nhận định kinh nghiệm {e10}.
## Đánh đổi
- **`defer` làm script chạy muộn hơn:** script `defer` chỉ chạy sau khi tài liệu đã parse xong {e3}. Tính năng tương tác vì thế có muộn hơn lần vẽ đầu, nên script nào cần trước lần vẽ đầu (A/B test, chọn theme) không được `defer`, nếu không sẽ nháy nội dung; đây là nhận định kinh nghiệm {e10}.
- **`blocking="render"` là đặt lại chặn render có chủ đích:** nó bảo đảm script chạy trước khi render {e2}. Cái giá là nếu file chậm thì FCP chờ theo, nên chỉ dùng cho file nhỏ, ổn định; đây là suy luận từ chính cơ chế chặn render, chưa đo {e10}.
- **Inline:** bỏ được một request trên đường găng {e5}. Nhưng Chrome ghi rõ inline CSS là kỹ thuật nâng cao, làm sai dễ sinh lỗi, và đa số site đạt mục tiêu hiệu năng mà không cần nó {e5}.
- **`async` cho analytics:** mất bảo đảm thứ tự và có thể chạy sau `DOMContentLoaded` {e3}. Chấp nhận được vì analytics không phụ thuộc script khác {e2}.
## Câu đào sâu
- **Đặt `defer` lên một `<script>` inline được không?** Không có tác dụng: `defer` không được dùng khi không có `src`, với script cổ điển inline thì nó bị bỏ qua {e2}. Muốn trì hoãn code inline thì dùng `type="module"`: chỉ script inline không có `type="module"` mới chạy ngay trước khi parse tiếp {e2}. Module script mặc định đã defer {e2}.
- **CSS có chặn parse HTML không?** Không, chờ CSS không chặn parse hay tải HTML, nhưng chặn JavaScript {e1}. Script cổ điển đứng sau phải chờ stylesheet đã gặp, và script `defer` cũng chờ stylesheet {e3}. Nên một file CSS chậm vẫn gián tiếp làm parser đứng nếu ngay sau nó là script đồng bộ.
- **Script bên thứ ba được chèn động bằng `document.createElement('script')`, muốn nó chặn render thì sao?** Script chèn động không chặn render; muốn chặn thì phải đặt `blocking = "render"` cho nó {e2}. Ngược lại, code trong script chèn động hay `async` không nên chỉ nghe `DOMContentLoaded`: kiểm `document.readyState` trước, nếu đã qua `loading` thì chạy setup ngay {e3}.
- **Lab đã nhanh mà FCP ngoài thực tế vẫn chậm, vì sao?** FCP tính cả thời gian unload trang trước, thiết lập kết nối, redirect và TTFB, nên số đo thực tế có thể lệch xa số lab {e8}. Lúc đó phải xem phần trước khi HTML về (redirect, TTFB), không chỉ phần `<head>`.
- **Ngưỡng FCP thế nào là tốt?** web.dev coi FCP từ 1,8 s trở xuống là tốt và trên 3 s là kém {e8}. Con số 4,2 s trong đề bài là số giả định, nằm trong vùng kém {e9}.
## Trả lời mẫu 60 giây
HTML về nhanh nhưng màn hình trắng vì bốn script cổ điển trong head chặn parse: parser dừng ở từng script, mà mỗi script lại phải chờ file CSS lớn đứng trước nó, nên body chưa được parse để vẽ {e1} {e3}. Tôi đo bằng insight Render-blocking requests và vạch FCP trong Performance panel có bật throttling, rồi theo dõi FCP thật bằng web-vitals {e5} {e8}. Tôi sửa theo vai trò: vendor và app dùng defer để giữ thứ tự, analytics dùng async, script A/B test thì inline hoặc async kèm blocking render, còn style in thì tách ra media print {e2} {e4}. Gắn async cho tất cả là sai vì mất thứ tự, app có thể chạy trước vendor, và listener DOMContentLoaded có thể không bao giờ chạy {e2} {e3}. Đánh đổi là defer làm tương tác có muộn hơn, nên thứ phải có trước lần vẽ đầu thì giữ nhỏ và inline {e5}.
:::

:::en
# Product page stays blank although HTML arrives fast: synchronous scripts in head, and why making every script async is wrong
## Scenario
Problem statement: a product page returns its HTML quickly, but on phones the screen stays blank for a long time, with p75 [[FCP]] around 4.2 s {e9}. The current `<head>`:

```html
<link rel="stylesheet" href="/app.css">  <!-- bundles styles for every page and print styles -->
<script src="/ab-test.js"></script>      <!-- changes headline and button per experiment group -->
<script src="/vendor.js"></script>
<script src="/app.js"></script>          <!-- uses the library in vendor.js, init in DOMContentLoaded -->
<script src="https://analytics.example/a.js"></script>
```

In code review, a teammate proposes: "Just add `async` to all five scripts."
## Question
Why does the screen stay blank when the HTML arrives fast? Why is adding `async` to every script wrong, and how would you fix this `<head>`?
## Diagram
The parser stops at a classic script, while `defer` and `async` download in parallel but run at two different moments {e2}:

```mermaid
sequenceDiagram
  participant P as HTML parser
  participant N as Network
  participant E as JS execution
  Note over P,E: Classic script in head
  P->>N: meets script src, stops parsing
  N-->>E: download done
  E-->>P: runs, only then parsing of body continues
  Note over P,E: defer
  P->>N: downloads in parallel, keeps parsing
  P->>E: parsing done, runs defer scripts in order
  E-->>P: then DOMContentLoaded fires
  Note over P,E: async
  P->>N: downloads in parallel, keeps parsing
  N-->>E: runs as soon as downloaded, in no order
```

Choosing how to load each script:

```mermaid
flowchart TD
  S["A script in head"] --> Q1{"Must it run before the first paint?"}
  Q1 -->|"Yes, very small"| IN["Inline in head"]
  Q1 -->|"Yes, external file"| BR["async with blocking render"]
  Q1 -->|"No"| Q2{"Depends on other scripts or needs the full DOM?"}
  Q2 -->|"Yes"| DF["defer, keep the order in the HTML"]
  Q2 -->|"No, independent like analytics"| AS["async"]
```
## How to approach it
**1. Measure.** Run Lighthouse or record a trace in the Performance panel: since Lighthouse 13, the render-blocking resources audit has moved into the "Render-blocking requests" insight {e11}. That insight lists the requests that prevented the first paint of the page {e5}. In the trace, the FCP and DCL markers sit on the timeline, and the Network track marks render-blocking requests with a red triangle in the upper right corner {e6}. Turn on a throttling preset such as Slow 4G in the Network panel so the loading order shows up as it would on a phone {e7}. Real-world numbers come from [[RUM]] with the `web-vitals` library (`onFCP`), because measuring FCP by hand has many special cases {e8}.

**2. Narrow it down.** Four scripts have no `async`, `defer` or `type="module"`, so they are fetched and executed immediately before the browser continues to parse {e2}. They sit in `<head>`, so `<body>` is not parsed until all four have downloaded and run, and there is nothing to paint yet; MDN describes scripts without `async` or `defer` as blocking rendering and pausing HTML parsing {e1}. That is [[Parser-blocking]]. On top of that, classic scripts wait for stylesheets already met before them to load {e3}. The reason is that scripts often query computed styles, so CSS blocks JavaScript even though it does not block parsing {e1}. So the large `app.css` makes all four scripts wait. `app.css` declares no `media`, so it is always [[Render-blocking]], including the styles used only for printing {e4}.

**3. Fix each script according to its role.**

- `vendor.js` and `app.js` depend on each other and need the DOM: switch them to `defer`, because `defer` scripts run in the order they appear in the document {e2}. `DOMContentLoaded` only fires after the `defer` scripts have downloaded and run, so the `init` listener in `app.js` still runs {e3}.
- Analytics is independent: `async`, because MDN recommends `async` for scripts that run independently and depend on no other script {e2}.
- `ab-test.js` changes visible content, so it has to run before the first paint, otherwise users see the original and then a flash to the variant; this is an experience-based observation {e10}. If the file is small, inline it, which matches the insight's advice to inline what is critical for first paint but small {e5}. If it must stay an external file, use `<script blocking="render" async>`: the script does not block parsing but is guaranteed to run before rendering starts {e2}.
- CSS: move print styles into `<link rel="stylesheet" href="/print.css" media="print">`, which does not block the first render but is still downloaded with a lower priority {e4}. Split other pages' styles into their own files to shrink what blocks rendering, in line with the insight's advice to keep only the CSS and scripts the first paint needs {e5}.

```html
<link rel="stylesheet" href="/product.css">
<link rel="stylesheet" href="/print.css" media="print">
<script>/* trimmed ab-test, inlined */</script>
<script src="/vendor.js" defer></script>
<script src="/app.js" defer></script>
<script src="https://analytics.example/a.js" async></script>
```

**4. Verify.** Record the trace again with the same throttling preset: the FCP marker should move earlier and the insight should no longer list the three changed scripts {e6}. Check the console for undefined-variable errors caused by the new execution order, since that is the typical result when dependent scripts run out of order {e2}. After deploying, track p75 FCP from `web-vitals` to confirm the change helps real users {e8}.
## Trap: the obvious fix that is wrong
**Adding `async` to all five scripts.** An `async` script runs as soon as it is downloaded and nothing guarantees the order {e2}. MDN has exactly this example: a library and the scripts using it all marked `async`, so a script may run before the library is defined and throw {e2}. The error depends on network speed, so it comes and goes and is hard to reproduce on a dev machine; this is an experience-based observation {e10}.

The second consequence is quieter: `app.js` registers `init` in `DOMContentLoaded`. With `<script async>`, `DOMContentLoaded` may already have fired by the time the script runs, and the setup logic may never execute {e3}. Finally, `async` does not make a script free: once downloaded it runs immediately and blocks the page from showing the rest of the content until it finishes {e2}.

**Moving every script to the end of `<body>`.** This lets the content above get parsed first, but the scripts are still classic scripts, so they still run one by one and block parsing of whatever follows them {e2}. `defer` in `<head>` reaches the same goal, and the preload scanner still finds the files to fetch early while the parser works {e1}. That `defer` is cleaner and easier to read is an experience-based observation {e10}.
## Trade-offs
- **`defer` makes scripts run later:** a `defer` script only runs after the document has been parsed {e3}. Interactive features therefore arrive after the first paint, so scripts needed before the first paint (A/B tests, theme selection) must not be `defer` or the content will flash; this is an experience-based observation {e10}.
- **`blocking="render"` puts render blocking back on purpose:** it guarantees the script runs before rendering {e2}. The cost is that if the file is slow, FCP waits for it, so use it only for small, stable files; this is an inference from the render-blocking mechanism itself, not measured {e10}.
- **Inlining:** removes one request from the critical path {e5}. But Chrome states that inlining CSS is an advanced technique that can cause bugs if done wrong, and most sites reach the performance targets without it {e5}.
- **`async` for analytics:** loses ordering and may run after `DOMContentLoaded` {e3}. That is acceptable because analytics depends on no other script {e2}.
## Follow-up questions
- **Can you put `defer` on an inline `<script>`?** It has no effect: `defer` must not be used without `src`, and for an inline classic script it is ignored {e2}. To defer inline code, use `type="module"`: only inline scripts without `type="module"` run immediately before parsing continues {e2}. Module scripts are deferred by default {e2}.
- **Does CSS block HTML parsing?** No, waiting for CSS does not block HTML parsing or downloading, but it does block JavaScript {e1}. A classic script that follows must wait for the stylesheets already met, and `defer` scripts wait for stylesheets too {e3}. So a slow CSS file still stalls the parser indirectly when a synchronous script sits right after it.
- **A third-party script is injected with `document.createElement('script')`: how do you make it block rendering?** Injected scripts do not block rendering; to block, you must set `blocking = "render"` on it {e2}. Conversely, code in an injected or `async` script should not only listen for `DOMContentLoaded`: check `document.readyState` first, and if it is past `loading`, run the setup immediately {e3}.
- **The lab is fast but field FCP is still slow: why?** FCP includes unload time of the previous page, connection setup, redirects and TTFB, so field numbers can differ a lot from lab numbers {e8}. Then you must look at what happens before the HTML arrives (redirects, TTFB), not only at `<head>`.
- **What counts as a good FCP?** web.dev considers FCP of 1.8 s or less good and above 3 s poor {e8}. The 4.2 s in the problem statement is an assumed number, in the poor range {e9}.
## 60-second model answer
The HTML arrives fast but the screen stays blank because four classic scripts in the head block parsing: the parser stops at each one, and each must wait for the large CSS file before it, so the body is not parsed and there is nothing to paint {e1} {e3}. I measure with the Render-blocking requests insight and the FCP marker in a throttled Performance trace, then track real FCP with web-vitals {e5} {e8}. I fix by role: vendor and app get defer to keep their order, analytics gets async, the A/B test script is inlined or loaded async with blocking render, and print styles move to a print media stylesheet {e2} {e4}. Making everything async is wrong because order is lost, app may run before vendor, and a DOMContentLoaded listener may never run {e2} {e3}. The trade-off is that defer delays interactivity, so whatever must exist before first paint stays small and inline {e5}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work
  ghi-chu: "MDN nói script, nhất là script không async hay defer, chặn render và tạm dừng parse HTML; chờ CSS không chặn parse hay tải HTML nhưng chặn JavaScript vì script hay hỏi style của phần tử; preload scanner tìm và xin tài nguyên trước khi parser chính tới."
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script
  ghi-chu: "MDN về thẻ script: script không async, defer hay type=module được tải và chạy ngay trước khi parse tiếp; async chạy ngay khi có, không bảo đảm thứ tự, ví dụ jquery async gây lỗi; defer chạy theo thứ tự trong tài liệu; defer không có tác dụng với script inline cổ điển; module mặc định defer; blocking=render async thì không chặn parse nhưng chạy trước khi render; script chèn động phải đặt blocking = render."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Document/DOMContentLoaded_event
  ghi-chu: "MDN nói DOMContentLoaded phát khi parse xong và các script defer, module đã chạy; không chờ script async; script defer chờ stylesheet; script đồng bộ chờ stylesheet đã parse; script async hoặc chèn động có thể chạy khi DOMContentLoaded đã phát, nên kiểm readyState trước."
- id: e4
  loai: nguon
  url: https://web.dev/articles/critical-rendering-path/render-blocking-css
  ghi-chu: "web.dev nói CSS mặc định chặn render, stylesheet không khai báo media luôn chặn render, stylesheet media print không chặn lần tải đầu, và trình duyệt vẫn tải CSS không chặn render với ưu tiên thấp hơn."
- id: e5
  loai: nguon
  url: https://developer.chrome.com/docs/performance/insights/render-blocking
  ghi-chu: "Trang insight Render-blocking requests: liệt kê request đã ngăn lần vẽ đầu, gợi ý defer thứ không cần cho lần vẽ đầu, inline thứ cần mà nhỏ, giảm CSS và script xuống phần cần cho lần vẽ đầu, và cảnh báo inline CSS là kỹ thuật nâng cao dễ sinh lỗi."
- id: e6
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/performance/reference
  ghi-chu: "Tài liệu Performance panel: trace có vạch FCP, LCP, DCL; track Network đánh dấu request chặn render bằng tam giác đỏ ở góc trên bên phải."
- id: e7
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/network/reference
  ghi-chu: "Tài liệu Network panel: chọn preset Fast 4G, Slow 4G hoặc 3G trong menu Throttling để giả lập mạng chậm."
- id: e8
  loai: nguon
  url: https://web.dev/articles/fcp
  ghi-chu: "web.dev về FCP: FCP tốt là từ 1,8 s trở xuống, kém là trên 3 s; FCP tính cả unload, thiết lập kết nối, redirect và TTFB nên số thực tế có thể lệch số lab; đo FCP bằng tay có nhiều trường hợp đặc biệt, nên dùng thư viện web-vitals (onFCP)."
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: "Nhận định kinh nghiệm: nháy nội dung khi script A/B chạy sau lần vẽ đầu, lỗi thứ tự async lúc có lúc không theo tốc độ mạng, defer gọn hơn đưa script xuống cuối body, và cái giá của blocking=render với file chậm. Chưa đo bằng repro."
- id: e11
  loai: nguon
  url: https://developer.chrome.com/docs/lighthouse/performance/render-blocking-resources
  ghi-chu: Trang audit cũ của Lighthouse về tài nguyên chặn render ghi rằng audit này đã chuyển vào insight Render-blocking requests từ Lighthouse 13.
:::
