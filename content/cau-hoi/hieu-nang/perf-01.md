---
id: perf-01
mang: hieu-nang
tang: sau
tags: [core-web-vitals, crux, rum, lighthouse, field-data, lab-data]
lien-quan: [perf-02, perf-04, perf-05, perf-03, web-09]
cap-nhat: 2026-12-14
---

:::vi
# Lighthouse 98 điểm mà Search Console vẫn báo LCP mobile cần cải thiện: số nào đúng, và đo gì để biết phải sửa gì
## Tình huống
Đề bài: Search Console báo nhóm URL trang sản phẩm "cần cải thiện" vì [[LCP]] trên mobile. PageSpeed Insights cho một URL tiêu biểu hiện [[LCP]] [[p75]] của người dùng thật trên mobile là 3,4 s, trong khi Lighthouse chạy trên máy dev cho 98 điểm hiệu năng {e9}. Một nửa team nói "Lighthouse đã xanh, Google đo sai", nửa còn lại muốn tối ưu tiếp tới khi Lighthouse đạt 100.
## Câu hỏi
Vì sao hai con số lệch nhau, con số nào quyết định ưu tiên, và bạn dựng cách đo thế nào để biết phải sửa phần nào của LCP?
## Sơ đồ
Hai loại dữ liệu, hai việc khác nhau:

```mermaid
flowchart TD
  U["Người dùng thật"] --> CR["CrUX: người dùng Chrome đủ điều kiện, cửa sổ 28 ngày, p75"]
  U --> RUM["RUM: web-vitals bản attribution trên trang của bạn"]
  CR --> PSI["PageSpeed Insights, Search Console"]
  RUM --> DASH["Dashboard riêng: lọc theo route, thiết bị, bản deploy"]
  LAB["Lab: Lighthouse, Performance panel"] --> DBG["Gỡ lỗi: tái hiện, trace"]
  PSI --> P{"Chỉ số nào xấu ở p75?"}
  DASH --> P
  P -->|"Chọn ưu tiên"| DBG
  DBG --> V["Sửa rồi đối chiếu lại với field"]
```

Vì sao lab đẹp mà field xấu:

```mermaid
flowchart LR
  L["Lab: một máy, một mạng, cache lạnh, không tương tác"] --> D{"Khác gì người dùng thật?"}
  D --> D1["Màn hình khác nên phần tử LCP khác"]
  D --> D2["Máy yếu hơn, mạng chậm hơn"]
  D --> D3["Cache ấm, khôi phục từ bfcache"]
  D --> D4["Điểm Lighthouse là trung bình có trọng số, không phải CWV"]
```
## Cách xử lý
**1. Đọc đúng hai con số.** Phần trên của PageSpeed Insights là dữ liệu field từ CrUX, phần dưới là Lighthouse chạy một lần trong lab. Core Web Vitals được đánh giá ở [[p75]] của các lượt tải trang, tách riêng mobile và desktop {e1}. LCP tốt khi từ 2,5 s trở xuống {e3}. Vậy 3,4 s ở p75 nghĩa là hơn một phần tư lượt tải trên mobile chậm hơn con số đó {e1} {e9}. Điểm Lighthouse thì là trung bình có trọng số của nhiều chỉ số: TBT 30%, LCP 25%, CLS 25%, FCP 10%, Speed Index 10% {e7}. Đó không phải Core Web Vitals, nên điểm 98 không mâu thuẫn với LCP field kém {e7}.

**2. Hiểu vì sao lab khác field.** Lab thường tải trang với cache lạnh, còn người dùng quay lại có thể đã có sẵn tài nguyên trong cache {e2}. Phần tử LCP mà Lighthouse tìm ra có thể không phải phần tử người dùng thấy, vì màn hình khác nhau thì phần tử nằm trong viewport khác nhau {e2}. Ở field, trình duyệt ngừng báo ứng viên LCP mới ngay khi người dùng chạm, cuộn hoặc bấm phím {e3}. Kết luận của web.dev: có cả hai thì dùng field để chọn ưu tiên {e2}. Lab vẫn cần, nhưng để tái hiện và gỡ lỗi, như TBT là chỉ số đo được trong lab dùng làm đại diện cho INP {e1}.

**3. Biết giới hạn của [[CrUX]].** CrUX chỉ gồm người dùng Chrome đã đồng bộ lịch sử duyệt web và bật gửi thống kê sử dụng {e4}. Chrome trên iOS, WebView trong app Android và các trình duyệt Chromium khác như Edge không góp dữ liệu {e4}. Dữ liệu là trung bình trượt 28 ngày, cập nhật hằng ngày, chia theo `PHONE`, `TABLET`, `DESKTOP` {e5}. CrUX chỉ có số tổng hợp, không cho biết route nào, phần nào của LCP hay phần tử nào gây chậm, nên cần [[RUM]] của riêng bạn {e10}.

**4. Dựng RUM có attribution.** Gắn bản attribution của thư viện `web-vitals`: `onLCP` trả thêm `timeToFirstByte`, `resourceLoadDelay`, `resourceLoadDuration`, `elementRenderDelay`, tức bốn phần của LCP {e6}. README khuyên gom số đo vào hàng đợi rồi gửi khi `visibilitychange` báo trang bị ẩn, thay cho `beforeunload` hay `unload`, và gửi bằng `navigator.sendBeacon()` vì nó gửi được cả lúc trang đang đóng {e6}. Gửi kèm route và loại thiết bị để gom theo nhóm {e10}. Khi so RUM với CrUX, phải so cùng kiểu: p75, cửa sổ 28 ngày, và nếu được thì chỉ lấy người dùng Chrome {e8}.

```js
import { onLCP } from 'web-vitals/attribution';
const queue = new Set();
onLCP((m) => queue.add({ value: m.value, route: location.pathname, ...m.attribution }));
addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && queue.size) {
    navigator.sendBeacon('/rum', JSON.stringify([...queue]));
    queue.clear();
  }
});
```

**5. Sửa đúng phần phình, rồi kiểm lại.** Sau khi RUM chỉ ra phần nào của LCP lớn nhất, tái hiện trong Performance panel với throttling rồi sửa đúng phần đó (xem câu về bốn phần của LCP). Kiểm lại bằng p75 của RUM theo route trước, vì CrUX là trung bình trượt 28 ngày nên hiệu quả hiện dần chứ không ngay hôm sau deploy {e5}.
## Bẫy: cách sửa hiển nhiên mà sai
**Tối ưu cho điểm Lighthouse.** Điểm Lighthouse dao động phần lớn không phải do Lighthouse mà do A/B test, quảng cáo, định tuyến mạng, thiết bị chạy thử, extension và antivirus {e7}. Tài liệu Lighthouse khuyên coi hiệu năng như một phân phối điểm chứ không phải một con số {e7}. Đẩy 98 lên 100 trên máy dev không thay đổi gì cho phần tử LCP mà người dùng mobile thật nhìn thấy {e2}.

**Kết luận "Google đo sai".** CrUX là số từ trình duyệt của người dùng thật, chính là thứ Search Console dùng; lab chỉ là một lần chạy trên một máy {e2}. Khi hai bên lệch, đó là tín hiệu điều kiện thật khác lab, và việc của bạn là tìm điều kiện đó bằng RUM {e2} {e10}.

**Gửi số đo trong `unload`.** Đây là chỗ hay mất dữ liệu; README của `web-vitals` khuyên dùng `visibilitychange` thay cho `beforeunload` và `unload` {e6}.
## Đánh đổi
- **RUM tự làm hay mua dịch vụ.** Tự làm thì rẻ và giữ dữ liệu trong nhà, nhưng phải tự lo lấy mẫu, lưu trữ, tính phân vị và dashboard; đây là nhận định kinh nghiệm {e10}.
- **RUM không bao giờ khớp CrUX hoàn toàn.** API trên trang không nhìn vào nội dung `<iframe>`, kể cả iframe cùng origin, trong khi CrUX do chính Chrome đo nên có tính nội dung iframe {e6} {e8}. CrUX tính lần khôi phục từ bfcache là một lượt điều hướng, nên RUM phải xử lý trường hợp này cho giống {e8}.
- **RUM thấy được Safari và Firefox, nhưng không đủ chỉ số.** `onLCP` và `onINP` chạy trên Chromium, Firefox và Safari, còn `onCLS` chỉ chạy trên Chromium {e6}.
- **`reportAllChanges: true`** có ích khi gỡ lỗi, nhưng README nói thường không cần và không được khuyên dùng {e6}.
## Câu đào sâu
- **Vì sao p75 mà không phải trung bình hay p50?** Web.dev chọn p75 của lượt tải trang, tách mobile và desktop, để chắc rằng phần lớn người dùng đạt ngưỡng {e1}. Trung bình bị vài lượt cực xấu kéo lệch, p50 bỏ qua nửa số người chậm hơn; p95 hay p99 vẫn đáng theo dõi trong dashboard nội bộ, nhưng đó là lựa chọn của team, không phải tiêu chí CWV {e10}.
- **Người dùng Safari có nằm trong CrUX không, đo họ thế nào?** Không, CrUX chỉ lấy người dùng Chrome đủ điều kiện {e4}. Muốn thấy Safari phải tự đo bằng RUM; LCP và INP đo được, CLS thì không vì `onCLS` chỉ chạy trên Chromium {e6}.
- **SPA chuyển route bằng `pushState` thì LCP của route sau tính thế nào?** LCP ngừng ghi nhận khi người dùng tương tác, nên route sau không có LCP riêng trong một lượt xem trang {e3}. INP thì tính trên mọi tương tác suốt vòng đời lượt xem đó {e11}. Đo Core Web Vitals cho [[Soft navigation]] là tính năng riêng của `web-vitals`, README ghi chỉ hỗ trợ trên Chromium 151+ {e6}.
- **Trang mở ở tab nền rồi người dùng mới chuyển sang: có làm LCP xấu đi không?** Công cụ của Google không báo LCP cho trang tải ở nền, vì con số đó không phản ánh thời gian người dùng cảm nhận {e3}. `web-vitals` đã lọc sẵn; code tự viết bằng `PerformanceObserver` thì phải tự lọc {e10}.
- **Sửa xong hôm nay, khi nào Search Console chuyển xanh?** CrUX là trung bình trượt 28 ngày cập nhật hằng ngày, nên con số đi xuống dần trong vài tuần {e5}. Trong lúc chờ, dùng p75 của RUM theo route để biết bản sửa có tác dụng {e8} {e10}.
## Trả lời mẫu 60 giây
Hai con số đo hai thứ khác nhau. Search Console dùng CrUX, tức LCP ở p75 của người dùng Chrome thật trên mobile, trong cửa sổ 28 ngày {e1} {e5}. Lighthouse là một lần chạy trong lab, và điểm của nó là trung bình có trọng số của nhiều chỉ số, không phải Core Web Vitals {e7}. Lab thường dùng cache lạnh và có thể chọn sai phần tử LCP so với màn hình người dùng {e2}. Nguyên tắc là dùng field để chọn ưu tiên, dùng lab để gỡ lỗi {e2}. CrUX chỉ có số tổng hợp, nên tôi gắn bản attribution của web-vitals, gửi bằng sendBeacon khi trang bị ẩn, kèm route và thiết bị, để biết phần nào trong bốn phần của LCP đang phình {e6}. Sửa xong thì theo dõi p75 của RUM trước, vì CrUX trượt 28 ngày nên đổi chậm {e5}. Cái bẫy là đuổi theo điểm Lighthouse, vốn dao động theo A/B test, quảng cáo và extension {e7}.
:::

:::en
# Lighthouse scores 98 but Search Console still flags mobile LCP as needing improvement: which number is right, and what to measure to know what to fix
## Scenario
The setup: Search Console flags a group of product page URLs as "needs improvement" because of mobile [[LCP]]. PageSpeed Insights for a representative URL shows a real-user mobile [[p75]] [[LCP]] of 3.4 s, while Lighthouse on a developer laptop gives a performance score of 98 {e9}. Half the team says "Lighthouse is green, Google is measuring it wrong", and the other half wants to keep optimizing until Lighthouse reaches 100.
## Question
Why do the two numbers disagree, which one decides priorities, and how do you set up measurement so you know which part of LCP to fix?
## Diagram
Two kinds of data, two different jobs:

```mermaid
flowchart TD
  U["Real users"] --> CR["CrUX: eligible Chrome users, 28-day window, p75"]
  U --> RUM["RUM: web-vitals attribution build on your page"]
  CR --> PSI["PageSpeed Insights, Search Console"]
  RUM --> DASH["Your own dashboard: filter by route, device, deploy"]
  LAB["Lab: Lighthouse, Performance panel"] --> DBG["Debug: reproduce, trace"]
  PSI --> P{"Which metric is poor at p75?"}
  DASH --> P
  P -->|"Set priorities"| DBG
  DBG --> V["Fix, then check against field data again"]
```

Why the lab looks good while the field looks bad:

```mermaid
flowchart LR
  L["Lab: one machine, one network, cold cache, no interaction"] --> D{"How is it different from real users?"}
  D --> D1["Different screens, so a different LCP element"]
  D --> D2["Slower devices, slower networks"]
  D --> D3["Warm cache, bfcache restores"]
  D --> D4["The Lighthouse score is a weighted average, not CWV"]
```
## How to approach it
**1. Read the two numbers correctly.** The top of PageSpeed Insights is field data from CrUX, the bottom is a single Lighthouse run in the lab. Core Web Vitals are assessed at the [[p75]] of page loads, segmented across mobile and desktop {e1}. LCP is good at 2.5 s or less {e3}. So 3.4 s at p75 means more than a quarter of mobile page loads are slower than that number {e1} {e9}. The Lighthouse score, on the other hand, is a weighted average of several metrics: TBT 30%, LCP 25%, CLS 25%, FCP 10%, Speed Index 10% {e7}. It is not Core Web Vitals, so a score of 98 does not contradict a poor field LCP {e7}.

**2. Understand why lab differs from field.** Lab tests typically load a page with a cold cache, while returning users may already have resources cached {e2}. The LCP element Lighthouse finds may not be the one users see, because different screen sizes put different elements in the viewport {e2}. In the field, the browser stops reporting new LCP candidates as soon as the user taps, scrolls or presses a key {e3}. web.dev's conclusion: when you have both, use field data to prioritize {e2}. Lab is still needed, but for reproducing and debugging, the way TBT is a lab-measurable proxy for INP {e1}.

**3. Know the limits of [[CrUX]].** CrUX only includes Chrome users who sync their browser history and have usage statistic reporting enabled {e4}. Chrome on iOS, Android apps using WebView, and other Chromium browsers such as Edge do not contribute data {e4}. The data is a 28-day rolling average, updated daily, split into `PHONE`, `TABLET` and `DESKTOP` {e5}. CrUX only has aggregates; it cannot tell you which route, which part of LCP, or which element is slow, so you need your own [[RUM]] {e10}.

**4. Set up RUM with attribution.** Add the attribution build of the `web-vitals` library: `onLCP` also reports `timeToFirstByte`, `resourceLoadDelay`, `resourceLoadDuration` and `elementRenderDelay`, the four parts of LCP {e6}. The README recommends queueing measurements and sending them when `visibilitychange` reports the page is hidden, instead of `beforeunload` or `unload`, and sending with `navigator.sendBeacon()` because it can send while the page is unloading {e6}. Attach the route and device type so you can group the data {e10}. When comparing RUM with CrUX, compare like for like: p75, a 28-day window, and Chrome users only if you can {e8}.

```js
import { onLCP } from 'web-vitals/attribution';
const queue = new Set();
onLCP((m) => queue.add({ value: m.value, route: location.pathname, ...m.attribution }));
addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && queue.size) {
    navigator.sendBeacon('/rum', JSON.stringify([...queue]));
    queue.clear();
  }
});
```

**5. Fix the part that is growing, then verify.** Once RUM shows which part of LCP is largest, reproduce it in the Performance panel with throttling and fix exactly that part (see the question on the four parts of LCP). Verify with RUM p75 per route first, because CrUX is a 28-day rolling average, so the effect shows up gradually rather than the day after the deploy {e5}.
## Trap: the obvious fix that is wrong
**Optimizing for the Lighthouse score.** Most of the variability in the Lighthouse score is not due to Lighthouse but to A/B tests, ads, network routing, the test device, extensions and antivirus software {e7}. The Lighthouse docs suggest thinking of performance as a distribution of scores rather than a single number {e7}. Pushing 98 to 100 on a developer laptop changes nothing about the LCP element real mobile users see {e2}.

**Concluding "Google measures it wrong".** CrUX numbers come from real users' browsers, and they are what Search Console uses; the lab is a single run on a single machine {e2}. When the two disagree, it signals that real conditions differ from the lab, and your job is to find those conditions with RUM {e2} {e10}.

**Sending measurements in `unload`.** This is where data gets lost; the `web-vitals` README recommends `visibilitychange` over `beforeunload` and `unload` {e6}.
## Trade-offs
- **Build RUM yourself or buy it.** Building it is cheap and keeps the data in-house, but you have to handle sampling, storage, percentile calculation and dashboards yourself; this is an experience-based observation {e10}.
- **RUM never matches CrUX exactly.** Page APIs have no visibility into `<iframe>` content, not even same-origin iframes, while CrUX is measured by Chrome itself and does include iframe content {e6} {e8}. CrUX counts bfcache restores as page navigations, so your RUM has to handle that case the same way {e8}.
- **RUM can see Safari and Firefox, but not every metric.** `onLCP` and `onINP` run on Chromium, Firefox and Safari, while `onCLS` runs only on Chromium {e6}.
- **`reportAllChanges: true`** helps when debugging, but the README says it is generally not needed or recommended {e6}.
## Follow-up questions
- **Why p75 and not the mean or p50?** web.dev picks p75 of page loads, split by mobile and desktop, to make sure most users hit the threshold {e1}. The mean is skewed by a few extreme loads, and p50 ignores the slower half of users; p95 or p99 are still worth tracking on an internal dashboard, but that is a team choice, not a CWV criterion {e10}.
- **Are Safari users in CrUX, and how do you measure them?** No, CrUX only includes eligible Chrome users {e4}. To see Safari you have to measure it with RUM; LCP and INP can be measured, CLS cannot, because `onCLS` runs only on Chromium {e6}.
- **In an SPA that changes routes with `pushState`, how is LCP of later routes counted?** LCP stops recording once the user interacts, so later routes get no LCP of their own within one page view {e3}. INP, on the other hand, covers every interaction across the lifespan of that page view {e11}. Measuring Core Web Vitals for a [[Soft navigation]] is a separate `web-vitals` feature, and the README lists it as supported only on Chromium 151+ {e6}.
- **A page loads in a background tab and the user switches to it later: does that make LCP worse?** Google's tools do not report LCP for pages loaded in the background, because that number does not reflect user-perceived load time {e3}. `web-vitals` already filters this; hand-written `PerformanceObserver` code has to filter it itself {e10}.
- **You ship the fix today: when does Search Console turn green?** CrUX is a 28-day rolling average updated daily, so the number drops gradually over several weeks {e5}. Meanwhile, use RUM p75 per route to see whether the fix works {e8} {e10}.
## 60-second model answer
The two numbers measure different things. Search Console uses CrUX, which is LCP at p75 for real Chrome users on mobile over a 28-day window {e1} {e5}. Lighthouse is one lab run, and its score is a weighted average of several metrics, not Core Web Vitals {e7}. The lab usually uses a cold cache and may pick a different LCP element from what users' screens show {e2}. The rule is to prioritize with field data and debug with lab data {e2}. CrUX only gives aggregates, so I add the web-vitals attribution build, send with sendBeacon when the page is hidden, and attach route and device, to see which of the four parts of LCP is growing {e6}. After the fix I watch RUM p75 first, because CrUX moves slowly over 28 days {e5}. The trap is chasing the Lighthouse score, which swings with A/B tests, ads and extensions {e7}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/articles/vitals
  ghi-chu: "Ngưỡng đánh giá là 75th percentile of page loads, segmented across mobile and desktop devices; TBT is lab-measurable and is a proxy for INP."
- id: e2
  loai: nguon
  url: https://web.dev/articles/lab-and-field-data-differences
  ghi-chu: "Lab tests typically load a page with a cold cache; LCP element trong lab có thể không phải phần tử người dùng thấy vì màn hình khác nhau; ở field trình duyệt ngừng theo dõi phần tử lớn hơn sau khi người dùng cuộn hay tương tác; field data is what you should use to prioritize your efforts."
- id: e3
  loai: nguon
  url: https://web.dev/articles/lcp
  ghi-chu: "LCP tốt là 2.5 seconds or less; trình duyệt stop reporting new entries as soon as the user interacts with the page (tap, scroll, keypress); Google tools không báo LCP if the page was loaded in the background."
- id: e4
  loai: nguon
  url: https://developer.chrome.com/docs/crux/methodology
  ghi-chu: "Người dùng phải Enable usage statistic reporting và Sync their browser history; ngoại lệ không góp dữ liệu gồm Chrome on iOS, Android apps using WebView, Other Chromium browsers (for example Microsoft Edge)."
- id: e5
  loai: nguon
  url: https://developer.chrome.com/docs/crux/api
  ghi-chu: "The data in the Chrome UX Report is a 28-day rolling average of aggregated metrics; Data is updated daily around 04:00 UTC; form factor chia PHONE, TABLET, and DESKTOP."
- id: e6
  loai: nguon
  url: https://github.com/GoogleChrome/web-vitals
  ghi-chu: "README: bản attribution của onLCP có timeToFirstByte, resourceLoadDelay, resourceLoadDuration, elementRenderDelay; gom hàng đợi và flush khi visibilitychange hidden, visibilitychange is recommended over beforeunload and unload; sendBeacon supports sending data as the page is being unloaded; onCLS(): Chromium, onLCP và onINP: Chromium, Firefox, Safari; Core Web Vitals for soft navigations: Chromium 151+; API không thấy iframe content (not even same-origin iframes); reportAllChanges is not needed (or recommended)."
- id: e7
  loai: nguon
  url: https://developer.chrome.com/docs/lighthouse/performance/performance-scoring
  ghi-chu: "The Performance score is a weighted average of the metric scores; Lighthouse 10 trọng số FCP 10%, Speed Index 10%, LCP 25%, TBT 30%, CLS 25%; A lot of the variability ... is not due to Lighthouse (A/B tests, ads, routing, devices, extensions, antivirus); think of your site performance as a distribution of scores, rather than a single number."
- id: e8
  loai: nguon
  url: https://web.dev/articles/crux-and-rum-differences
  ghi-chu: "CrUX data is based on a 28 day sliding window; so với CrUX phải ensure you are looking at 75th percentile data to compare like-for-like, lọc chỉ người dùng Chrome; CrUX considers Back/forward cache (or bfcache) restores as page navigations; CrUX does measure metrics within iframes."
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật. Ngưỡng LCP có nguồn ở e3, cách đánh giá ở p75 có nguồn ở e1.
- id: e10
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về vận hành RUM (gắn route và thiết bị, chi phí tự làm, theo dõi p95 và p99 nội bộ, tự lọc tab nền khi tự viết PerformanceObserver, CrUX không có số theo route hay theo phần của LCP). Chưa đối chiếu với một trang tài liệu nói thẳng.
- id: e11
  loai: nguon
  url: https://web.dev/articles/inp
  ghi-chu: "INP observes the latency of all click, tap, and keyboard interactions that occur throughout the lifespan of a user's visit to a page."
:::
