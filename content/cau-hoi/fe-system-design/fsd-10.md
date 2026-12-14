---
id: fsd-10
mang: fe-system-design
tang: sau
tags: [observability, rum, error-tracking, send-beacon, trace-context, sampling]
lien-quan: [js-19, js-20, web-10, fsd-09]
cap-nhat: 2026-12-14
---

:::vi
# Sau deploy, khách kêu "bấm không được" mà dashboard lỗi vẫn phẳng: thiết kế đường quan sát frontend để không mù đúng lúc cần
## Tình huống
Đề bài: một SPA bán hàng. SDK theo dõi lỗi được import trong chunk chính và khởi tạo sau khi app chạy. Sự kiện được gom trong bộ nhớ và gửi bằng `fetch` ở sự kiện `beforeunload`. Mọi loại dữ liệu, kể cả lỗi, đều lấy mẫu 10% {e12}.

Sau khi deploy bản 2.14, bộ phận hỗ trợ nhận khoảng 200 phàn nàn "bấm không được" trong một buổi sáng, phần lớn từ điện thoại, nhưng dashboard lỗi không có gì bất thường {e12}.
## Câu hỏi
Vì sao dashboard im lặng đúng lúc có sự cố? Bạn thiết kế lại hệ thống quan sát frontend (RUM, lỗi, log, trace) thế nào để phát hiện sự cố kiểu này trong vài phút?
## Sơ đồ
Đường dữ liệu quan sát sau khi thiết kế lại:

```mermaid
flowchart LR
  subgraph B["Trình duyệt"]
    STUB["Bộ bắt lỗi tối thiểu inline đầu trang"]
    SDK["SDK đầy đủ, tải bất đồng bộ"]
    WV["web-vitals: LCP, INP, CLS"]
    Q["Hàng đợi: gắn release, route, biến thể flag, bỏ dữ liệu cá nhân"]
  end
  STUB -->|"lỗi trước khi SDK sẵn sàng"| Q
  SDK --> Q
  WV --> Q
  Q -->|"sendBeacon khi visibilitychange hidden"| COL["Collector"]
  COL --> DASH["Dashboard theo release"]
  COL --> AL["Cảnh báo: tỉ lệ lỗi, p75, lượng sự kiện tụt"]
  API["fetch kèm traceparent"] --> BE["Trace backend"]
  BE --> DASH
```

Vì sao bản 2.14 im lặng:

```mermaid
flowchart TD
  D["Bản 2.14 lỗi lúc khởi tạo app"] --> S{"SDK nằm trong chunk chính, khởi tạo sau app?"}
  S -->|"Có"| M1["SDK chưa chạy thì app đã hỏng: không bắt được lỗi"]
  D --> U{"Gửi ở beforeunload?"}
  U -->|"Có"| M2["Điện thoại chuyển app rồi bị tắt: sự kiện không bắn, dữ liệu mất"]
  M1 --> Z["Dashboard phẳng, không phải vì không có lỗi"]
  M2 --> Z
```
## Cách xử lý
**1. Làm rõ yêu cầu.** Hệ thống quan sát frontend trả lời ba câu: người dùng thật đang trải nghiệm thế nào ([[RUM]]), cái gì đang hỏng (theo dõi lỗi), và chuyện gì xảy ra trước khi hỏng (log, trace). Hỏi thêm ràng buộc: ngân sách chi phí cho dữ liệu, dữ liệu nào không được rời trình duyệt (dữ liệu cá nhân, token), và SDK được phép nặng bao nhiêu. Đây là khung thiết kế đề xuất {e13}.

**2. Đo chính hệ thống quan sát trước.** Vẽ số sự kiện nhận được chia cho số phiên, theo từng release. Nếu bản 2.14 gửi rất ít sự kiện so với lượng truy cập, thì dashboard phẳng vì hệ thống mù, không phải vì không có lỗi {e13}.

**3. Khoanh vùng: ba lỗ hổng.**

- **Bắt lỗi quá muộn.** SDK nằm trong chunk chính và khởi tạo sau app; app hỏng lúc khởi tạo thì SDK chưa kịp đăng ký listener nào {e13}.
- **Gửi ở thời điểm không đáng tin.** MDN nói `unload`, `beforeunload` và `pagehide` không đáng tin để gửi dữ liệu cuối phiên, nhất là trên mobile: người dùng chuyển sang app khác rồi tắt trình duyệt bằng trình quản lý app thì các sự kiện này không bắn {e1}. Khớp với việc phần lớn phàn nàn đến từ điện thoại {e13}.
- **Lấy mẫu cả lỗi.** Lấy mẫu 10% lỗi làm một sự cố mới ở một release ít người dùng chỉ còn vài sự kiện, khó vượt ngưỡng cảnh báo; đây là nhận định kinh nghiệm {e13}.

**4. Thiết kế lại.**

- **Bộ bắt lỗi tối thiểu chạy sớm nhất.** Một script nhỏ inline đầu trang đăng ký `error` và `unhandledrejection` rồi xếp hàng lỗi cho tới khi SDK đầy đủ tải xong. `error` chỉ bắn cho lỗi script ném đồng bộ; promise bị reject mà không có handler thì bắn `unhandledrejection` {e2}. `unhandledrejection` được gửi tới global scope, thường là `window` {e3}. Chi tiết cách bắt lỗi cho đủ xem câu js-19.
- **Gửi khi trang thành `hidden`.** MDN gọi `visibilitychange` là cách đáng tin nhất để gửi dữ liệu cuối phiên {e1}. Sự kiện này bắn cả khi người dùng chuyển tab, thu nhỏ trình duyệt, hay trên mobile chuyển sang app khác {e4}. `navigator.sendBeacon()` gửi mà không làm chậm việc rời trang, nhưng tổng dữ liệu xếp hàng giới hạn 64 KiB {e1}. Cần đổi method, header hay đọc response thì dùng `fetch()` với `keepalive: true`, cũng giới hạn body 64 KiB {e5}.
- **RUM bằng `web-vitals`.** README của thư viện nói CLS và INP nên được báo mỗi khi `visibilityState` chuyển sang `hidden`, và nên gom nhiều số đo vào một request {e6}. Bản attribution thêm dữ liệu chẩn đoán để tìm nguyên nhân, lớn hơn bản thường khoảng 1.5K sau brotli {e6}.
- **Ngữ cảnh trên mọi sự kiện.** Phiên bản release, route, biến thể flag (xem fsd-09), loại thiết bị, nhưng không có nội dung ô nhập hay token {e13}. Lỗi production đã minify thì giải bằng [[Source map]] tải lên dịch vụ theo dõi lỗi, không cần phục vụ công khai {e13}.
- **Nối frontend với backend bằng [[Trace context]].** Chuẩn W3C Trace Context là Recommendation, định nghĩa header `traceparent` gồm version, trace-id, parent-id và trace-flags {e7}. Bit thấp nhất của trace-flags là cờ sampled, cho biết bên gọi có thể đã ghi dữ liệu trace {e7}. Frontend gắn `traceparent` vào request API, nên một lỗi "bấm không được" tra ngược được tới log backend của đúng request đó.
- **[[Sampling]] có chọn lọc.** Lấy mẫu dữ liệu chi tiết như trace và breadcrumb; giữ lỗi và bộ đếm phiên không lấy mẫu để tỉ lệ "phiên có lỗi" đúng. Đây là nhận định thiết kế {e13}.
- **Cảnh báo.** Cảnh báo trên tỉ lệ chứ không trên số tuyệt đối (phiên có lỗi chia tổng phiên), cắt theo release. Thêm một cảnh báo ít người nghĩ tới: lượng sự kiện theo release tụt bất thường so với traffic, vì "không có lỗi" cũng có thể là "không gửi được lỗi" {e13}.

**5. Kiểm chứng.** Cố ý deploy lên staging một bản lỗi ngay lúc khởi tạo: lỗi phải lên dashboard kèm stack đã giải bằng source map trong vài phút. Trên điện thoại thật: mở trang, chuyển sang app khác, tắt trình duyệt bằng trình quản lý app; sự kiện của phiên đó vẫn phải tới collector {e1} {e13}. Theo dõi tỉ lệ sự kiện trên phiên của từng release: con số này ổn định giữa các release thì hệ thống không mù {e13}.
## Bẫy: cách sửa hiển nhiên mà sai
**Bỏ lấy mẫu rồi thôi.** Đề xuất hay gặp là nâng tỉ lệ lấy mẫu lên 100% {e13}. Lỗi vẫn không được bắt khi app hỏng trước lúc SDK khởi tạo, và dữ liệu vẫn mất khi trình duyệt mobile không bắn `beforeunload` {e1} {e13}. Gửi gấp mười lần lượng dữ liệu mà vẫn mù đúng chỗ cũ.

**Chặn rời trang để kịp gửi.** Trước đây nhiều trang dùng XHR đồng bộ hoặc tạo ảnh trong handler rời trang để trì hoãn việc unload; MDN nói mọi cách này chặn việc unload và làm chậm điều hướng sang trang sau {e1}. `unload` còn không tương thích với bfcache {e1}.
## Đánh đổi
- **Script inline đầu trang** thêm byte trước nội dung và phải giữ thật nhỏ; SDK đầy đủ vẫn tải bất đồng bộ. Một SDK nặng có thể làm xấu chính chỉ số nó đo, nên tính nó vào ngân sách bundle; đây là nhận định kinh nghiệm {e13}.
- **`traceparent` trên request khác origin kích hoạt preflight CORS.** Chỉ các header trong danh sách CORS-safelisted mới không cần preflight, và `traceparent` không có trong danh sách đó; server phải cho phép nó qua `Access-Control-Allow-Headers` {e8}. Đổi lại là thêm một lượt preflight cho request chưa được cache preflight {e13}.
- **Lấy mẫu tiết kiệm nhưng mất lỗi hiếm.** Lỗi chỉ gặp ở một nhóm thiết bị nhỏ có thể không bao giờ được giữ lại nếu lấy mẫu cả lỗi {e13}.
- **Quyền riêng tư.** Breadcrumb và log càng chi tiết càng dễ lẫn dữ liệu cá nhân; lọc ở client trước khi gửi {e13}.
## Câu đào sâu
- **Gom nhiều sự kiện vượt 64 KiB thì sao?** `sendBeacon()` trả về `false` nếu trình duyệt không xếp hàng được dữ liệu {e1}. Chia lô nhỏ hơn, và khi nhận `false` thì giữ lại lô đó để gửi ở lần sau {e13}.
- **Lấy mẫu thế nào để tỉ lệ vẫn đúng?** Quyết định lấy mẫu một lần cho cả phiên thay vì từng sự kiện, để giữ trọn chuỗi sự kiện của phiên được chọn; giữ bộ đếm phiên và phiên có lỗi không lấy mẫu {e13}. Truyền quyết định đó xuống backend bằng cờ sampled trong `traceparent`, để trace phía server khớp với phía client {e7}.
- **Lỗi từ extension trình duyệt làm nhiễu dashboard?** Lọc theo nguồn script, chỉ giữ stack có file của mình, và cảnh báo theo xu hướng tỉ lệ thay vì từng lỗi lẻ; đây là nhận định kinh nghiệm {e13}. Với lỗi từ script khác origin chỉ hiện "Script error.", xem js-19.
- **Mất mạng đúng lúc gửi?** Beacon không xếp hàng được hay request thất bại thì sự kiện mất. Có thể lưu hàng đợi sự kiện vào IndexedDB và gửi lại ở lần mở sau, đổi lại là phức tạp hơn và phải giới hạn dung lượng; đây là thiết kế đề xuất {e13}.
- **Lab đẹp mà RUM xấu thì tin cái nào?** RUM là trải nghiệm của người dùng thật nên mục tiêu đặt trên RUM; lab dùng để tái hiện và gỡ lỗi {e13}. Bản attribution của `web-vitals` thêm dữ liệu chẩn đoán để tìm gốc của số đo xấu {e6}.
## Trả lời mẫu 60 giây
Dashboard phẳng không có nghĩa là không có lỗi. Tôi đo chính hệ thống quan sát trước: số sự kiện trên mỗi phiên theo release. Bản mới gửi rất ít, vì SDK khởi tạo sau app nên app hỏng sớm là không bắt được, và vì dữ liệu chỉ gửi ở beforeunload, sự kiện mà MDN nói không đáng tin trên mobile {e1} {e13}. Tôi thêm một bộ bắt error và unhandledrejection inline đầu trang, xếp hàng lỗi tới khi SDK tải xong {e2}. Dữ liệu gửi bằng sendBeacon khi trang thành hidden {e1}. Mỗi sự kiện mang release, route và biến thể flag, request API mang traceparent để nối sang backend {e7}. Tôi không lấy mẫu lỗi, và thêm cảnh báo khi lượng sự kiện theo release tụt bất thường {e13}. Cái giá là script inline phải thật nhỏ, và traceparent kích hoạt preflight CORS {e8}.
:::

:::en
# After a deploy, customers say "the button does nothing" but the error dashboard stays flat: designing frontend observability so it is not blind when it matters
## Scenario
The setup: an e-commerce SPA. The error-tracking SDK is imported in the main chunk and initialised after the app starts. Events are buffered in memory and sent with `fetch` on the `beforeunload` event. Every kind of data, errors included, is sampled at 10% {e12}.

After release 2.14 goes out, support receives about 200 "the button does nothing" complaints in one morning, mostly from phones, yet the error dashboard shows nothing unusual {e12}.
## Question
Why is the dashboard silent exactly when there is an incident? How do you redesign frontend observability (RUM, errors, logs, traces) so an incident like this is caught within minutes?
## Diagram
The observability data path after the redesign:

```mermaid
flowchart LR
  subgraph B["Browser"]
    STUB["Minimal inline error catcher at the top of the page"]
    SDK["Full SDK, loaded asynchronously"]
    WV["web-vitals: LCP, INP, CLS"]
    Q["Queue: add release, route, flag variant, strip personal data"]
  end
  STUB -->|"errors before the SDK is ready"| Q
  SDK --> Q
  WV --> Q
  Q -->|"sendBeacon on visibilitychange hidden"| COL["Collector"]
  COL --> DASH["Dashboard by release"]
  COL --> AL["Alerts: error rate, p75, event volume drop"]
  API["fetch with traceparent"] --> BE["Backend traces"]
  BE --> DASH
```

Why release 2.14 was silent:

```mermaid
flowchart TD
  D["Release 2.14 fails during app start-up"] --> S{"SDK in the main chunk, initialised after the app?"}
  S -->|"Yes"| M1["App breaks before the SDK runs: the error is never caught"]
  D --> U{"Sending on beforeunload?"}
  U -->|"Yes"| M2["Phone switches apps and is then killed: the event never fires, data lost"]
  M1 --> Z["Flat dashboard, not because there are no errors"]
  M2 --> Z
```
## How to approach it
**1. Clarify requirements.** Frontend observability answers three questions: what are real users experiencing ([[RUM]]), what is broken (error tracking), and what happened before it broke (logs, traces). Also ask about constraints: the budget for data, which data must never leave the browser (personal data, tokens), and how heavy the SDK may be. This is a proposed design framework {e13}.

**2. Measure the observability system itself first.** Plot events received divided by sessions, per release. If release 2.14 sends very few events relative to its traffic, the dashboard is flat because the system is blind, not because there are no errors {e13}.

**3. Narrow it down: three holes.**

- **Errors are captured too late.** The SDK lives in the main chunk and initialises after the app; if the app breaks during start-up, the SDK has not registered any listener yet {e13}.
- **Sending at an unreliable moment.** MDN says `unload`, `beforeunload` and `pagehide` are unreliable for sending end-of-session data, especially on mobile: if the user switches to another app and later closes the browser from the app manager, these events do not fire {e1}. That matches most complaints coming from phones {e13}.
- **Sampling errors too.** Sampling errors at 10% leaves a new incident in a low-traffic release with only a handful of events, which rarely crosses an alert threshold; this is an experience-based observation {e13}.

**4. Redesign.**

- **A minimal error catcher that runs first.** A small inline script at the top of the page registers `error` and `unhandledrejection` and queues errors until the full SDK has loaded. `error` only fires for script errors thrown synchronously; a promise rejected with no handler fires `unhandledrejection` instead {e2}. `unhandledrejection` is sent to the global scope, typically `window` {e3}. For the details of capturing every kind of error, see question js-19.
- **Send when the page becomes `hidden`.** MDN calls `visibilitychange` the most reliable way to send end-of-session data {e1}. It fires when the user switches tabs, minimizes the browser, or on mobile switches to a different app {e4}. `navigator.sendBeacon()` sends without delaying the page unload, but the total queued data is limited to 64 KiB {e1}. If you need another method, custom headers or the response, use `fetch()` with `keepalive: true`, whose body is also limited to 64 KiB {e5}.
- **RUM with `web-vitals`.** The library's README says CLS and INP should be reported any time `visibilityState` changes to `hidden`, and recommends batching several metric reports into one request {e6}. The attribution build adds diagnostic data to find root causes and is about 1.5K brotli'd larger than the standard build {e6}.
- **Context on every event.** Release version, route, flag variant (see fsd-09), device type, but never input contents or tokens {e13}. Minified production errors are resolved with a [[Source map]] uploaded to the error-tracking service, with no need to serve it publicly {e13}.
- **Connect frontend and backend with [[Trace context]].** W3C Trace Context is a Recommendation that defines the `traceparent` header, made of version, trace-id, parent-id and trace-flags {e7}. The least significant bit of trace-flags is the sampled flag, meaning the caller may have recorded trace data {e7}. The frontend adds `traceparent` to API requests, so a "the button does nothing" error can be traced to the backend logs of that exact request.
- **Selective [[Sampling]].** Sample detailed data such as traces and breadcrumbs; keep errors and session counters unsampled so the "sessions with errors" rate is accurate. This is a design observation {e13}.
- **Alerts.** Alert on rates rather than absolute counts (sessions with errors over all sessions), sliced by release. Add one alert few people think of: event volume per release dropping unusually relative to traffic, because "no errors" can also mean "errors could not be sent" {e13}.

**5. Verify.** Deliberately deploy to staging a build that fails during start-up: the error must show up on the dashboard with a stack resolved through source maps within minutes. On a real phone: open the page, switch to another app, close the browser from the app manager; that session's events must still reach the collector {e1} {e13}. Track events per session for each release: if that ratio stays stable across releases, the system is not blind {e13}.
## Trap: the obvious fix that is wrong
**Removing sampling and stopping there.** The common proposal is to raise the sampling rate to 100% {e13}. Errors are still not captured when the app breaks before the SDK initialises, and data is still lost when the mobile browser never fires `beforeunload` {e1} {e13}. You send ten times the data and stay blind in exactly the same place.

**Blocking the page from leaving so you can send.** Pages used to make a synchronous XHR or create an image in an unload handler to delay unloading; MDN says all these methods block unloading the document and slow down navigation to the next page {e1}. The `unload` event is also incompatible with the bfcache {e1}.
## Trade-offs
- **An inline script at the top of the page** adds bytes before content and must stay tiny; the full SDK still loads asynchronously. A heavy SDK can worsen the very metrics it measures, so count it in the bundle budget; this is an experience-based observation {e13}.
- **`traceparent` on cross-origin requests triggers a CORS preflight.** Only CORS-safelisted headers avoid a preflight, and `traceparent` is not one of them; the server must allow it through `Access-Control-Allow-Headers` {e8}. The cost is an extra preflight round trip for requests whose preflight is not cached {e13}.
- **Sampling saves money but loses rare errors.** An error seen only on a small group of devices may never be kept if errors are sampled too {e13}.
- **Privacy.** The more detailed breadcrumbs and logs are, the easier it is for personal data to slip in; filter on the client before sending {e13}.
## Follow-up questions
- **What if a batch of events exceeds 64 KiB?** `sendBeacon()` returns `false` if the browser could not queue the data {e1}. Split into smaller batches, and on `false` keep that batch to send next time {e13}.
- **How do you sample and keep rates accurate?** Decide once per session rather than per event, so a chosen session keeps its whole event chain; keep session and error-session counters unsampled {e13}. Pass that decision to the backend through the sampled flag in `traceparent`, so server-side traces match the client side {e7}.
- **Errors from browser extensions add noise to the dashboard?** Filter by script source, keep only stacks containing your own files, and alert on rate trends rather than individual errors; this is an experience-based observation {e13}. For errors from cross-origin scripts that only show "Script error.", see js-19.
- **The network drops just as you send?** If the beacon cannot be queued or the request fails, the event is lost. You can persist the event queue in IndexedDB and resend on the next visit, at the cost of more complexity and a size cap; this is a proposed design {e13}.
- **Lab looks good but RUM looks bad: which do you trust?** RUM is the experience of real users, so targets are set on RUM; lab is for reproducing and debugging {e13}. The attribution build of `web-vitals` adds diagnostic data to find the root cause of bad values {e6}.
## 60-second model answer
A flat dashboard does not mean there are no errors. I first measure the observability system itself: events per session by release. The new release sends very few, because the SDK initialises after the app, so an early crash is never caught, and because data is only sent on beforeunload, which MDN says is unreliable on mobile {e1} {e13}. I add a tiny inline catcher for error and unhandledrejection at the top of the page that queues errors until the SDK loads {e2}. Data goes out with sendBeacon when the page becomes hidden {e1}. Every event carries the release, route and flag variant, and API requests carry traceparent to link to the backend {e7}. I don't sample errors, and I alert when event volume per release drops unusually {e13}. The costs are keeping the inline script tiny and the CORS preflight that traceparent triggers {e8}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Navigator/sendBeacon
  ghi-chu: "MDN sendBeacon(): \"The total size of queued data is limited to 64 KiB (65,536 bytes).\"; trả về true nếu \"successfully queued the data for transfer. Otherwise, it returns false.\"; các cách cũ (XHR đồng bộ, tạo img) \"block unloading the document, which slows down navigation to the next page\"; \"The most reliable way to do this is to send the data on the visibilitychange event\"; \"In the past, many websites have used the unload, beforeunload, or pagehide events to send analytics at the end of a session.\" / \"However, this is unreliable. In many situations, especially on mobile, the browser will not fire these events.\", kèm kịch bản chuyển sang app khác rồi đóng bằng app manager; \"the unload event is incompatible with the back/forward cache (bfcache)\"; nhu cầu khác thì dùng fetch() với keepalive."
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Window/error_event
  ghi-chu: "MDN Window error event: \"This event is only generated for script errors thrown synchronously\"; promise bị reject không có handler thì \"an unhandledrejection event is fired instead\"."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Window/unhandledrejection_event
  ghi-chu: "MDN unhandledrejection: \"The unhandledrejection event is sent to the global scope of a script when a JavaScript Promise that has no rejection handler is rejected; typically, this is the window\"."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event
  ghi-chu: "MDN visibilitychange: bắn \"when the user switches browser tabs, navigates to a new page, minimizes or closes the browser, or on mobile, switches to a different app\"."
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/RequestInit
  ghi-chu: "MDN RequestInit keepalive: trình duyệt không hủy request khi trang khởi tạo nó bị unload; dùng được method khác POST, tùy chỉnh request, đọc response; \"The body size for keepalive requests is limited to 64 kibibytes.\""
- id: e6
  loai: nguon
  url: https://github.com/GoogleChrome/web-vitals
  ghi-chu: "README web-vitals: \"CLS and INP should be reported any time the page's visibilityState changes to hidden.\"; \"you can minimize your network usage by batching multiple metric reports together in a single network request\"; bản attribution \"including additional diagnostic information with each metric to help you identify the root cause\", lớn hơn bản standard \"(by about 1.5K, brotli'd)\"."
- id: e7
  loai: nguon
  url: https://www.w3.org/TR/trace-context/
  ghi-chu: "W3C Trace Context, W3C Recommendation 23 November 2021: traceparent gồm version và version-format, trong đó version-format là trace-id, parent-id, trace-flags nối bằng dấu gạch ngang; sampled flag: \"When set, the least significant bit (right-most), denotes that the caller may have recorded trace data.\""
- id: e8
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Glossary/CORS-safelisted_request_header
  ghi-chu: "MDN CORS-safelisted request header: danh sách gồm Accept, Accept-Language, Content-Language, Content-Type, Range; \"When containing only these headers ... a request doesn't need to send a preflight request\"; \"You can safelist more headers using the Access-Control-Allow-Headers header\"."
- id: e12
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e13
  loai: chua-kiem
  ghi-chu: Nhận định thiết kế và kinh nghiệm (khung ba câu hỏi, đo số sự kiện trên phiên theo release, SDK khởi tạo sau app thì không bắt được lỗi sớm, lấy mẫu cả lỗi làm sự cố khó vượt ngưỡng, ngữ cảnh sự kiện, source map tải lên riêng, lấy mẫu theo phiên, cảnh báo khi lượng sự kiện tụt, chi phí script inline và SDK nặng, chi phí preflight, lưu hàng đợi vào IndexedDB, lọc lỗi extension, RUM so với lab). Chưa đối chiếu với nguồn chính thức.
:::
