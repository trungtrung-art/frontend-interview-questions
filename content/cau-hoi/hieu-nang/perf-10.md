---
id: perf-10
mang: hieu-nang
tang: sau
tags: [performance-budget, lighthouse-ci, size-limit, ci, regression]
lien-quan: [perf-03, perf-07, js-22]
cap-nhat: 2026-12-14
---

:::vi
# LCP đã sửa về mức tốt, hai tháng sau quay lại mức cũ mà không ai biết PR nào gây ra: dựng performance budget trong CI thay vì chặn theo điểm Lighthouse
## Tình huống
Đề bài: team đã sửa LCP p75 trên mobile xuống dưới 2,5 giây, tức mức tốt {e10} {e5}. Hai tháng sau dashboard [[RUM]] cho thấy nó quay lại khoảng 3,6 giây, và trong khoảng đó có hơn 200 PR đã merge {e10}. Lần ngược lại thì thấy hai thủ phạm: một PR thêm ảnh banner bằng CSS background, một PR import tĩnh một thư viện biểu đồ vào layout dùng chung {e10}.

Một bạn đề xuất: "Thêm Lighthouse vào CI, điểm Performance dưới 90 thì fail."
## Câu hỏi
Bạn dựng [[Performance budget]] thế nào để hồi quy kiểu này bị chặn ngay ở PR gây ra nó? Vì sao chặn theo điểm Performance tổng không phải cách tốt?
## Sơ đồ
Ba tầng kiểm tra, từ rẻ và ổn định tới đắt và sát trải nghiệm thật:

```mermaid
flowchart LR
  PR["Pull request"] --> B["Build production"]
  B --> SL["size-limit: entry chunk, chunk theo route"]
  SL -->|"vượt"| X["Chặn PR, bình luận kích thước"]
  SL -->|"đạt"| LH["Lighthouse CI: 5 lần, median, LCP, CLS, TBT"]
  LH -->|"vượt mức error"| X
  LH -->|"đạt"| M["Merge và deploy"]
  M --> RUM["RUM: p75 theo route và theo bản deploy"]
  RUM -->|"xấu đi"| AL["Cảnh báo, so với bản trước"]
```
## Cách xử lý
**1. Đo: tìm khi nào chỉ số đổi.** Đối chiếu dashboard RUM theo bản deploy để biết chỉ số xấu đi từ bản nào, rồi xem các PR trong khoảng đó. Việc này chỉ làm được nếu dữ liệu RUM được gắn phiên bản; đây là cách làm kinh nghiệm {e11}.

**2. Khoanh vùng: vì sao không ai thấy.** Không có ngưỡng nào chặn ở PR. Budget chỉ có ích khi nó làm CI đỏ, không phải khi nó nằm trong tài liệu {e11}.

**3. Sửa quy trình bằng ba tầng.**

- **Tầng 1, kích thước bundle, mỗi PR.** `size-limit` tự mô tả là công cụ performance budget cho JavaScript: kiểm mỗi commit trên CI và ném lỗi nếu chi phí vượt giới hạn {e1}. Với GitHub Action, nó bình luận thay đổi kích thước bundle vào PR {e1}. Nếu dùng webpack, `performance.hints` có thể đặt thành `"error"`, và tài liệu webpack khuyên dùng `"error"` cho bản build production để tránh deploy bundle quá lớn {e2}. Tầng này bắt được PR import tĩnh thư viện biểu đồ, và nó tất định: cùng code thì cùng kết quả.
- **Tầng 2, [[Lighthouse CI]] trên vài URL tiêu biểu.** Assertion viết theo kiểu eslint, khóa theo audit ID của Lighthouse {e3}. Mức `warn` chỉ in ra stderr, còn mức `error` làm lệnh trả exit code khác 0 {e3}. `numberOfRuns` mặc định là 3, và tăng số lần chạy giúp giảm dao động tự nhiên giữa các lần {e3}. Đặt `aggregationMethod` là `median` hoặc `median-run` {e3}. Tầng này bắt được ảnh banner làm LCP chậm.

```js
// lighthouserc.js (minh họa)
module.exports = {
  ci: {
    collect: { url: ['http://localhost:4173/', 'http://localhost:4173/products'], numberOfRuns: 5 },
    assert: {
      assertions: {
        'largest-contentful-paint': ['error', { maxNumericValue: 2500, aggregationMethod: 'median' }],
        'cumulative-layout-shift':  ['error', { maxNumericValue: 0.1,  aggregationMethod: 'median' }],
        'total-blocking-time':      ['warn',  { maxNumericValue: 300,  aggregationMethod: 'median' }],
      },
    },
  },
};
```

Ngưỡng LCP và CLS trong ví dụ lấy theo mức tốt của Core Web Vitals {e5}. Ngưỡng TBT là con số tự chọn, hãy đặt theo baseline của bạn {e11}.

- **Tầng 3, dữ liệu thật.** Lighthouse tải trang trong môi trường giả lập không có người dùng nên không đo được INP; TBT đo được trong lab và là chỉ số đại diện cho INP {e5}. Vậy INP chỉ thấy được ở RUM: p75 theo route, so giữa các bản deploy, cảnh báo khi xấu đi {e11}.

**4. Kiểm lại.** Cố ý mở một PR import tĩnh một thư viện lớn và một PR thêm ảnh nặng vào màn hình đầu, rồi xác nhận CI chặn cả hai. Một budget chưa từng chặn được gì thì chưa chứng minh được là nó hoạt động; đây là nhận định kinh nghiệm {e11}.
## Bẫy: cách sửa hiển nhiên mà sai
**Bẫy 1: chặn theo điểm Performance tổng.** Điểm Performance là trung bình có trọng số của các điểm chỉ số {e4}. Một chỉ số xấu đi có thể bị chỉ số khác tốt lên che mất, và khi fail thì không biết ngay chỉ số nào gây ra; đặt assertion cho từng chỉ số thì rõ nguyên nhân hơn {e11}.

**Bẫy 2: chạy một lần, giữ cách gộp mặc định.** Trong mã nguồn LHCI, `aggregationMethod` mặc định là `optimistic` {e6}. `optimistic` dùng giá trị dễ đạt nhất trong các lần chạy {e3}. Nghĩa là chỉ cần một lần chạy may mắn là assertion qua, dễ bỏ lọt hồi quy.

**Bẫy 3: chạy Lighthouse trên dev server.** LHCI cần thư mục chứa asset đã build cho production để tự dựng static server, hoặc một lệnh chạy server production {e3}. Đo bản dev thì con số không đại diện cho người dùng; đây là nhận định kinh nghiệm {e11}.
## Đánh đổi
- **Budget theo byte và theo thời gian.** Theo byte thì tất định, rẻ, chạy mỗi PR. Theo thời gian thì sát trải nghiệm hơn nhưng dao động: README của `size-limit` ghi rằng số đo của plugin `time` phụ thuộc tài nguyên máy và có thể không ổn định {e1}. Cách thường dùng là byte để chặn cứng, Lighthouse để chặn chỉ số ổn định, RUM để xác nhận {e11}.
- **Thời gian CI.** Mỗi tầng thêm thời gian chạy. Bundle size chạy mỗi PR, LHCI có thể chỉ chạy cho PR chạm vào phần frontend {e11}.
- **Budget quá lỏng hay quá chặt đều chết.** Lỏng thì không bao giờ fail, chặt thì fail liên tục và team tắt nó đi {e11}. Dùng [[Ratchet]]: ngưỡng bằng kích thước hiện tại cộng một khoảng nhỏ, mỗi lần tối ưu xong thì hạ ngưỡng xuống.
## Câu đào sâu
- **Lighthouse trong CI dao động, làm sao không fail ngẫu nhiên?** Chạy nhiều lần và gộp bằng `median` hoặc `median-run` {e3}. Đặt `error` cho LCP, CLS và `warn` cho TBT vì TBT nhạy với CPU của runner; chạy trên runner ổn định, tránh máy dùng chung đang tải nặng {e11}.
- **CI không đo được INP, chống hồi quy INP thế nào?** Dùng TBT làm tín hiệu gián tiếp trong lab {e5}, giới hạn kích thước JS ban đầu bằng `size-limit` {e1}, còn tín hiệu chính là INP p75 ở RUM theo route và theo bản deploy {e11}.
- **Nâng Lighthouse lên bản 13, assertion cũ có còn đúng không?** Không chắc. Lighthouse 13 gỡ các audit cũ khỏi báo cáo và cả JSON, thay bằng insight mới, ví dụ `uses-responsive-images` được thay bằng `image-delivery-insight` {e7}. Điểm Performance không đổi vì nó dựa trên chỉ số, chỉ các audit không tính điểm thay đổi {e7}. Vì vậy hãy ghim phiên bản Lighthouse và LHCI, và đặt budget chính trên các audit chỉ số {e11}.
- **Một PR cần vượt budget có lý do chính đáng thì sao?** Nâng ngưỡng trong chính PR đó để thay đổi được review công khai, kèm lý do; đừng tắt kiểm tra. Đây là quy ước kinh nghiệm {e11}.
- **Trang nặng nhất không phải trang chủ thì sao?** Chạy LHCI trên vài URL tiêu biểu, gồm cả trang nặng nhất; LHCI hỗ trợ ma trận assertion để đặt ngưỡng khác nhau theo mẫu URL {e3}.
## Trả lời mẫu 60 giây
Tối ưu một lần thì dễ, giữ được mới khó, nên tôi biến budget thành thứ làm CI đỏ. Tầng một là kích thước bundle bằng `size-limit` mỗi PR: tất định, rẻ, và ném lỗi khi vượt giới hạn {e1}. Tầng hai là Lighthouse CI trên vài URL tiêu biểu, chạy năm lần, gộp bằng median, assertion mức `error` cho LCP và CLS {e3}. Tôi không chặn theo điểm Performance tổng, vì đó là trung bình có trọng số nên một chỉ số xấu có thể bị che {e4}. Tôi cũng không để mặc định `optimistic`, vì nó lấy lần chạy dễ đạt nhất {e3} {e6}. Tầng ba là RUM theo bản deploy, vì Lighthouse không đo được INP {e5}. Đánh đổi là thêm thời gian CI, và ngưỡng phải được nâng hạ có kỷ luật. Cuối cùng tôi kiểm chứng bằng một PR cố ý làm hồi quy và xác nhận CI chặn nó.
:::

:::en
# LCP was fixed to good, then two months later it was back where it started and nobody knew which PR did it: build a performance budget in CI instead of gating on the Lighthouse score
## Scenario
The setup: the team brought mobile p75 LCP under 2.5 seconds, the good level {e10} {e5}. Two months later the [[RUM]] dashboard shows it back at about 3.6 seconds, and more than 200 PRs were merged in between {e10}. Tracing back, there are two culprits: a PR that added a banner image as a CSS background, and a PR that statically imported a charting library into the shared layout {e10}.

Someone proposes: "Add Lighthouse to CI and fail if the Performance score drops below 90."
## Question
How do you set up a [[Performance budget]] so this kind of regression is blocked at the PR that causes it? Why is gating on the overall Performance score not a good approach?
## Diagram
Three layers of checks, from cheap and stable to expensive and close to real experience:

```mermaid
flowchart LR
  PR["Pull request"] --> B["Production build"]
  B --> SL["size-limit: entry chunk, per-route chunks"]
  SL -->|"over"| X["Block PR, comment with sizes"]
  SL -->|"pass"| LH["Lighthouse CI: 5 runs, median, LCP, CLS, TBT"]
  LH -->|"over error level"| X
  LH -->|"pass"| M["Merge and deploy"]
  M --> RUM["RUM: p75 per route and per release"]
  RUM -->|"worse"| AL["Alert, compare with previous release"]
```
## How to approach it
**1. Measure: find when the metric changed.** Line up the RUM dashboard by release to see which release made the metric worse, then look at the PRs in that window. This only works if RUM data is tagged with a version; this is an experience-based practice {e11}.

**2. Isolate: why nobody noticed.** No threshold blocked anything at PR time. A budget is only useful when it turns CI red, not when it lives in a document {e11}.

**3. Fix the process with three layers.**

- **Layer 1, bundle size, every PR.** `size-limit` describes itself as a performance budget tool for JavaScript: it checks every commit on CI and throws an error if the cost exceeds the limit {e1}. With its GitHub Action, it posts bundle size changes as a comment on the PR {e1}. With webpack, `performance.hints` can be set to `"error"`, and the webpack docs recommend `"error"` for production builds to avoid deploying bundles that are too large {e2}. This layer catches the PR that statically imports the charting library, and it is deterministic: the same code gives the same result.
- **Layer 2, [[Lighthouse CI]] on a few representative URLs.** Assertions use an eslint-style format keyed by Lighthouse audit ID {e3}. The `warn` level only prints to stderr, while the `error` level makes the command return a non-zero exit code {e3}. `numberOfRuns` defaults to 3, and more runs help mitigate natural run-to-run variability {e3}. Set `aggregationMethod` to `median` or `median-run` {e3}. This layer catches the banner image that slows down LCP.

```js
// lighthouserc.js (illustration)
module.exports = {
  ci: {
    collect: { url: ['http://localhost:4173/', 'http://localhost:4173/products'], numberOfRuns: 5 },
    assert: {
      assertions: {
        'largest-contentful-paint': ['error', { maxNumericValue: 2500, aggregationMethod: 'median' }],
        'cumulative-layout-shift':  ['error', { maxNumericValue: 0.1,  aggregationMethod: 'median' }],
        'total-blocking-time':      ['warn',  { maxNumericValue: 300,  aggregationMethod: 'median' }],
      },
    },
  },
};
```

The LCP and CLS thresholds in this example follow the Core Web Vitals "good" levels {e5}. The TBT threshold is a self-chosen number; set it from your own baseline {e11}.

- **Layer 3, field data.** Lighthouse loads pages in a simulated environment without a user, so it cannot measure INP; TBT is lab-measurable and is a proxy for INP {e5}. So INP is only visible in RUM: p75 per route, compared across releases, with an alert when it gets worse {e11}.

**4. Verify.** Deliberately open one PR that statically imports a large library and one that adds a heavy image above the fold, and confirm CI blocks both. A budget that has never blocked anything has not proven it works; this is an experience-based judgment {e11}.
## Trap: the obvious fix that is wrong
**Trap 1: gating on the overall Performance score.** The Performance score is a weighted average of the metric scores {e4}. One metric getting worse can be hidden by another getting better, and when it fails you don't immediately know which metric caused it; assertions per metric make the cause clear {e11}.

**Trap 2: running once with the default aggregation.** In the LHCI source code, `aggregationMethod` defaults to `optimistic` {e6}. `optimistic` uses the value most likely to pass from all runs {e3}. So a single lucky run is enough for the assertion to pass, which lets regressions slip through.

**Trap 3: running Lighthouse against the dev server.** LHCI needs the directory of productionized static assets so it can spin up a static server, or a command that starts a production server {e3}. Measuring a dev build gives numbers that do not represent users; this is an experience-based judgment {e11}.
## Trade-offs
- **Byte budgets versus time budgets.** Byte budgets are deterministic, cheap, and run on every PR. Time budgets are closer to experience but fluctuate: the `size-limit` README notes that the `time` plugin's measurements depend on available resources and might be unstable {e1}. A common setup is bytes as a hard gate, Lighthouse to gate stable metrics, and RUM to confirm {e11}.
- **CI time.** Every layer adds run time. Bundle size runs on every PR, while LHCI can run only for PRs that touch the frontend {e11}.
- **Too loose or too tight both kill a budget.** Too loose and it never fails; too tight and it fails constantly until the team turns it off {e11}. Use a [[Ratchet]]: set the threshold at the current size plus a small margin, and lower it after each optimization.
## Follow-up questions
- **Lighthouse fluctuates in CI; how do you avoid random failures?** Run several times and aggregate with `median` or `median-run` {e3}. Use `error` for LCP and CLS and `warn` for TBT, because TBT is sensitive to the runner's CPU; run on a stable runner, not a busy shared machine {e11}.
- **CI cannot measure INP; how do you guard against INP regressions?** Use TBT as an indirect lab signal {e5}, cap initial JS size with `size-limit` {e1}, and treat p75 INP in RUM per route and per release as the main signal {e11}.
- **After upgrading to Lighthouse 13, are the old assertions still valid?** Not necessarily. Lighthouse 13 removes the old audits from both the report and the JSON and replaces them with new insights, for example `uses-responsive-images` is replaced by `image-delivery-insight` {e7}. The Performance score does not change because it is based on metrics; only the non-scored audits change {e7}. So pin the Lighthouse and LHCI versions, and put your main budget on metric audits {e11}.
- **What if a PR has a good reason to exceed the budget?** Raise the threshold in that same PR so the change is reviewed in the open with a reason; don't disable the check. This is an experience-based convention {e11}.
- **What if the heaviest page is not the home page?** Run LHCI on a few representative URLs, including the heaviest one; LHCI supports an assertion matrix to set different thresholds by URL pattern {e3}.
## 60-second model answer
Optimizing once is easy; keeping it is hard, so I turn the budget into something that makes CI red. Layer one is bundle size with `size-limit` on every PR: deterministic, cheap, and it throws an error when the limit is exceeded {e1}. Layer two is Lighthouse CI on a few representative URLs, five runs aggregated by median, with `error`-level assertions on LCP and CLS {e3}. I don't gate on the overall Performance score, because it is a weighted average, so one bad metric can be hidden {e4}. I also don't keep the default `optimistic` aggregation, because it takes the easiest run {e3} {e6}. Layer three is RUM per release, because Lighthouse cannot measure INP {e5}. The trade-off is extra CI time, and thresholds must be raised and lowered with discipline. Finally I prove it works with a deliberately regressing PR that CI blocks.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://github.com/ai/size-limit
  ghi-chu: "Nguyên văn README (các đoạn bị ngắt dòng trong mã nguồn): \"Size Limit is a performance budget tool for JavaScript.\"; \"throws an error\" / \"if the cost exceeds the limit\"; \"Size Limit will post bundle size changes as a comment\"; \"these measurements depend on available resources and might\" / \"be unstable\"."
- id: e2
  loai: nguon
  url: https://webpack.js.org/configuration/performance/
  ghi-chu: "Nguyên văn: \"tells webpack to throw either an error or a warning when hints are found\"; \"We recommend using hints: \\\"error\\\" during production builds to help prevent deploying production bundles that are too large\"."
- id: e3
  loai: nguon
  url: https://github.com/GoogleChrome/lighthouse-ci/blob/main/docs/configuration.md
  ghi-chu: "Nguyên văn: \"follow an eslint-style format\"; \"failure will not result in a non-zero exit code\"; \"failure will result in a non-zero exit code\"; \"[default: 3]\"; \"This option helps mitigate fluctuations due to natural page\"; \"Use the value that is most likely to pass from all runs.\"; \"The path to the directory where the project's productionized static assets are kept.\"; \"Assertion matrix configurations can be used to differentiate\"."
- id: e4
  loai: nguon
  url: https://developer.chrome.com/docs/lighthouse/performance/performance-scoring
  ghi-chu: "Nguyên văn: \"The Performance score is a weighted average of the metric scores.\""
- id: e5
  loai: nguon
  url: https://web.dev/articles/vitals
  ghi-chu: "Nguyên văn: \"Tools like Lighthouse that load pages in a simulated environment without a user cannot measure INP, as there is no user input. However, the Total Blocking Time (TBT) metric is lab-measurable and is a proxy for INP.\"; \"LCP should occur within 2.5 seconds\"; \"CLS of 0.1\"."
- id: e6
  loai: nguon
  url: https://github.com/GoogleChrome/lighthouse-ci/blob/main/packages/utils/src/assertions.js
  ghi-chu: "Mã nguồn LHCI: \"aggregationMethod = 'optimistic'\" là giá trị mặc định khi destructure options của assertion. Tài liệu configuration.md không ghi thẳng giá trị mặc định."
- id: e7
  loai: nguon
  url: https://developer.chrome.com/blog/lighthouse-13-0
  ghi-chu: "Nguyên văn: \"in Lighthouse 13 we are removing the old audits from both the report and the underlying JSON\"; \"There are no changes to the performance scoring in this version of Lighthouse, which is based on the metrics rather than the audits. Only the non-scored audits are changing.\"; bảng thay thế có image-delivery-insight thay uses-responsive-images."
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu và bối cảnh giả định để dựng tình huống, không phải số đo thật.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về quy trình (gắn phiên bản cho RUM, budget phải làm CI đỏ, ngưỡng TBT tự chọn, assertion theo từng chỉ số, chạy bản production, chia tầng theo chi phí CI, ratchet ngưỡng, ghim phiên bản Lighthouse); chưa đối chiếu với một trang tài liệu cụ thể.
:::
