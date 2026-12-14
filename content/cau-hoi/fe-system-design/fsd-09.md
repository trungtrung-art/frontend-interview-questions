---
id: fsd-09
mang: fe-system-design
tang: sau
tags: [feature-flag, rollout, cls, ssr, openfeature]
lien-quan: [js-28, react-18, react-20, fsd-08, fsd-10]
cap-nhat: 2026-12-14
---

:::vi
# Bật flag checkout mới cho 10% người dùng thì lỗi tăng và CLS trang chủ tăng với cả người ngoài nhóm: thiết kế lại cách đánh giá và vòng đời flag
## Tình huống
Đề bài: một trang thương mại điện tử render HTML ở server, còn [[Feature flag]] được đánh giá ở client bằng SDK của nhà cung cấp flag, chạy sau khi trang đã hiện. Team bật flag `newCheckout` cho 10% người dùng {e10}. Một giờ sau, tỉ lệ lỗi JavaScript tăng, và CLS p75 của trang chủ tăng từ 0.05 lên 0.18, kể cả ở người dùng không thuộc nhóm được bật {e10}.

Kiểm tra thêm thì repo đang có khoảng 140 flag, nhiều flag đã bật cho mọi người từ lâu mà chưa ai gỡ {e10}.
## Câu hỏi
Bạn xử lý sự cố này thế nào, và thiết kế lại hệ thống feature flag ở frontend ra sao để không lặp lại?
## Sơ đồ
Đánh giá flag ở server rồi nhúng kết quả vào HTML, client chỉ đọc:

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant E as Server hoặc edge
  participant F as Dịch vụ flag
  B->>E: GET /checkout, cookie người dùng
  E->>F: đánh giá flag theo userId, quốc gia, gói
  F-->>E: newCheckout bật, biến thể B
  E-->>B: HTML theo biến thể B, kèm bảng flag đã đánh giá
  B->>B: client đọc bảng flag, không đánh giá lại, không nháy
  B->>E: sự kiện exposure biến thể B, gắn vào RUM và lỗi
```

Vì sao CLS tăng với cả người ngoài nhóm khi đánh giá ở client:

```mermaid
flowchart LR
  H["HTML render khối mặc định"] --> P["Trang hiện"]
  P --> SDK["SDK flag tải và gọi dịch vụ"]
  SDK --> R{"Kết quả khác mặc định?"}
  R -->|"Có"| SH["Đổi khối giao diện: layout shift"]
  R -->|"Không"| BAN["Banner hoặc khối phụ thuộc flag vẫn chèn sau: layout shift"]
```
## Cách xử lý
**1. Dập lửa trước: tắt flag.** Đây đúng là việc của một [[Kill switch]]. Bài "Feature Toggles" trên martinfowler.com mô tả Ops Toggle là cờ để người vận hành tắt hoặc giảm một tính năng nhanh khi có sự cố, và vì vậy phải đổi cấu hình được cực nhanh, không phải chờ một bản release {e1}. Tắt flag xong mới điều tra, không rollback cả bản deploy.

**2. Đo và khoanh vùng.** Gắn tên flag và biến thể vào mọi sự kiện lỗi và [[RUM]], rồi cắt số liệu theo biến thể {e11}.

- **Lỗi chỉ ở biến thể mới**: bug thật của checkout mới.
- **CLS tăng với mọi người**: web.dev nói layout shift ngoài ý muốn thường xảy ra khi tài nguyên tải bất đồng bộ hoặc phần tử DOM được chèn động lên trên nội dung có sẵn {e3}. SDK trả lời sau lần render đầu, trang hiện khối mặc định rồi đổi hoặc chèn khối phụ thuộc flag, nên mọi người đều chịu shift, kể cả người không được bật {e11}. Ngưỡng CLS tốt là 0.1 trở xuống, đo ở p75 {e3}.

**3. Làm rõ yêu cầu của hệ thống flag.** Bài của Fowler chia flag theo tuổi thọ và mức động {e1}:

- **Release toggle**: giấu tính năng chưa xong, thường không nên sống lâu hơn một hai tuần, quyết định rất tĩnh {e1}.
- **Experiment toggle**: A/B test, mỗi người dùng vào một nhóm và luôn đi cùng một nhánh code {e1}.
- **Ops toggle**: kill switch, phải đổi được cực nhanh {e1}.
- **Permissioning toggle**: tính năng trả phí hay beta, có thể sống nhiều năm, quyết định theo từng request {e1}.

Câu hỏi tiếp: đánh giá ở đâu, người dùng có cần thấy cùng biến thể giữa các lần tải không, quy tắc nhắm mục tiêu có được lộ ra client không, và ai gỡ flag khi xong.

**4. Phương án và quyết định.**

- **Đánh giá ở server hoặc edge, nhúng kết quả vào HTML.** Bài của Fowler khuyên đặt điểm toggle cần ngữ cảnh từng request (experiment, permissioning) ở các dịch vụ biên, nơi request của người dùng đi vào đầu tiên, và nhiều khi đặt ngay chỗ render HTML {e1}. Server render đúng biến thể từ đầu, kèm bảng flag đã đánh giá; client chỉ đọc bảng này. Không có bước đổi khối sau khi hiện, nên không còn shift do flag {e11}.
- **Nếu buộc phải đánh giá ở client.** OpenFeature React SDK có hỗ trợ Suspense: hiển thị fallback trong lúc provider khởi động và khi đối chiếu lại context {e4}. Cách này tránh nháy nhưng làm khối đó hiện chậm hơn; khối phụ thuộc flag cần giữ chỗ cố định kích thước {e11}.
- **Ổn định theo người dùng.** Gán nhóm theo id người dùng, ví dụ lấy modulo của user ID, để mỗi người luôn thấy tính năng ở cùng một trạng thái {e1}. Gán theo cookie thiết bị thì cùng người trên hai máy thấy hai biến thể, và A/B test mất nghĩa {e11}.
- **Một lớp trừu tượng.** OpenFeature là đặc tả mở, cung cấp API trung lập nhà cung cấp cho feature flag {e2}. Provider là lớp dịch giữa API đánh giá và hệ thống quản lý flag, nên đổi nhà cung cấp không phải sửa chỗ gọi {e2}.
- **Vòng đời.** Coi flag là hàng tồn kho có chi phí giữ: tạo việc gỡ flag ngay khi thêm release toggle, đặt ngày hết hạn, có team làm test thất bại khi flag quá hạn, hoặc giới hạn tổng số flag {e1}. Với 140 flag hiện có, bắt đầu từ các flag đã bật cho mọi người: gỡ nhánh cũ rồi xóa flag {e11}.

**5. Kiểm chứng.** CLS p75 của trang chủ về mức cũ. Bật lại `newCheckout` cho nhóm nhỏ sau khi sửa bug, theo dõi tỉ lệ lỗi và chỉ số nghiệp vụ theo biến thể, rồi mới tăng dần; đây là cách Fowler mô tả canary release: chỉ bật cho một phần nhỏ người dùng và theo dõi chỉ số của cả hai nhóm {e1}. Đếm số flag theo tháng và tuổi trung bình của flag để biết tồn kho có giảm không {e11}.
## Bẫy: cách sửa hiển nhiên mà sai
**Ẩn trang hoặc khối tới khi SDK trả lời.** Đặt `opacity: 0` hay spinner cho tới khi có kết quả flag thì hết nháy, nhưng mọi người dùng phải chờ một request mạng mới thấy nội dung, kể cả người không thuộc thí nghiệm. Vấn đề gốc là quyết định đến muộn, và chỗ đúng để quyết định là lúc render HTML {e1} {e11}.

**Dùng flag để giấu tính năng chưa công bố hoặc tính năng cho admin.** Flag đánh giá ở client chỉ quyết định có render hay không. Code của tính năng vẫn nằm trong bundle nếu không tách chunk, và ai đọc được bundle là thấy; quyền thật phải kiểm ở server. Đây là nhận định thiết kế {e11}.
## Đánh đổi
- **Đánh giá ở server làm HTML khó cache chung.** HTML đã khác nhau theo biến thể, nên CDN phải cache theo nhóm hoặc không cache trang đó; đây là nhận định thiết kế {e11}.
- **Đánh giá ở client linh hoạt hơn** khi flag cần đổi ngay trong phiên, nhưng phải trả giá bằng fallback hoặc shift {e4} {e11}.
- **Mỗi flag thêm nhánh cần test.** Có nhiều flag thì số trạng thái bùng nổ theo tổ hợp {e1}. Không cần test mọi tổ hợp: test cấu hình dự kiến lên production, cấu hình dự phòng với các flag sắp bật vẫn tắt, và nhiều team test thêm trường hợp mọi flag bật {e1}.
- **Khi nào không cần flag.** Thay đổi nhỏ, ít rủi ro, release được trong một lần thì flag chỉ thêm nhánh cần test và thêm hàng tồn kho có chi phí giữ {e1}. Ranh giới "nhỏ, ít rủi ro" là nhận định kinh nghiệm {e11}.
## Câu đào sâu
- **Bảng flag nhúng trong HTML là tĩnh: kill switch có tác dụng ngay với người đang mở trang không?** Không, cho tới lần tải trang sau. Ops toggle cần đổi cực nhanh {e1}, nên với kill switch quan trọng, client đăng ký sự kiện của provider: OpenFeature có events để phản ứng khi trạng thái provider hoặc hệ thống flag đổi {e2}. Chỉ làm vậy cho kill switch, vì đổi giao diện giữa phiên gây khó hiểu {e11}.
- **SSR xong, client đánh giá lại và ra kết quả khác thì sao?** Cây React lúc hydrate khác HTML server, gây lỗi [[Hydration]] {e11}. Vì vậy client phải đọc bảng flag server đã nhúng, không tự đánh giá lại ở lần render đầu {e11}.
- **Người dùng chưa đăng nhập rồi đăng nhập giữa chừng?** Trước đăng nhập chỉ có id ẩn danh, sau đăng nhập là user id, nên nhóm có thể đổi. Cần quyết định gán nhóm theo id nào và ghi sự kiện exposure theo cả hai; đây là nhận định thiết kế {e11}. Mục tiêu là người dùng trải nghiệm tính năng nhất quán, luôn bật hoặc luôn tắt {e1}.
- **Test thế nào khi có hàng chục flag?** Không test mọi tổ hợp. Test cấu hình dự kiến lên production cộng các flag sắp bật, cấu hình dự phòng với các flag đó tắt, và nhiều team thêm một lần chạy với mọi flag bật {e1}. Quy ước tắt là hành vi cũ, bật là hành vi mới thì cách test này mới có nghĩa {e1}.
- **Phát hiện flag chết thế nào?** Đặt ngày hết hạn và cho test thất bại khi flag quá hạn, đúng kiểu "time bomb" {e1}. Kèm lint tìm tên flag trong code không còn trong cấu hình; đây là gợi ý kinh nghiệm {e11}.
## Trả lời mẫu 60 giây
Việc đầu tiên là tắt flag, vì ops toggle tồn tại để người vận hành tắt nhanh mà không cần release {e1}. Sau đó tôi gắn biến thể vào mọi sự kiện lỗi và RUM để cắt theo biến thể: lỗi chỉ ở biến thể mới là bug thật, còn CLS tăng với mọi người là vì SDK trả lời sau lần render đầu, khối giao diện đổi sau khi đã hiện {e3} {e11}. Tôi chuyển đánh giá flag lên server, nơi request đi vào và HTML được render, rồi nhúng kết quả cho client đọc {e1}. Nhóm được gán theo user id để mỗi người luôn thấy cùng một biến thể {e1}. Tôi bọc nhà cung cấp sau OpenFeature để đổi được về sau {e2}. Cuối cùng là coi flag như hàng tồn kho: mỗi flag có ngày hết hạn và việc gỡ đi kèm {e1}.
:::

:::en
# Turning on a new checkout flag for 10% of users raises errors and home page CLS even for users outside the group: redesigning flag evaluation and lifecycle
## Scenario
The setup: an e-commerce site renders HTML on the server, while [[Feature flag]]s are evaluated on the client by the flag vendor's SDK, which runs after the page is shown. The team turns on the `newCheckout` flag for 10% of users {e10}. An hour later, the JavaScript error rate is up, and home page CLS at p75 has gone from 0.05 to 0.18, including for users who are not in the enabled group {e10}.

Looking further, the repo has about 140 flags, many of them turned on for everyone long ago and never removed {e10}.
## Question
How do you handle this incident, and how do you redesign the frontend feature flag system so it does not happen again?
## Diagram
Evaluate flags on the server and embed the results in the HTML, the client only reads them:

```mermaid
sequenceDiagram
  participant B as Browser
  participant E as Server or edge
  participant F as Flag service
  B->>E: GET /checkout, user cookie
  E->>F: evaluate flags by userId, country, plan
  F-->>E: newCheckout on, variant B
  E-->>B: HTML for variant B, plus the evaluated flag map
  B->>B: client reads the flag map, no re-evaluation, no flicker
  B->>E: exposure event for variant B, attached to RUM and errors
```

Why CLS rises even for users outside the group when evaluation runs on the client:

```mermaid
flowchart LR
  H["HTML renders the default block"] --> P["Page is shown"]
  P --> SDK["Flag SDK loads and calls the service"]
  SDK --> R{"Result differs from the default?"}
  R -->|"Yes"| SH["Block is swapped: layout shift"]
  R -->|"No"| BAN["Banner or flag-dependent block still inserted later: layout shift"]
```
## How to approach it
**1. Put the fire out: turn the flag off.** This is exactly what a [[Kill switch]] is for. The "Feature Toggles" article on martinfowler.com describes Ops Toggles as flags that let operators disable or degrade a feature quickly during an incident, so they must be re-configurable extremely quickly, without waiting for a release {e1}. Turn the flag off first, then investigate, rather than rolling back the whole deploy.

**2. Measure and narrow down.** Attach the flag name and variant to every error and [[RUM]] event, then slice the numbers by variant {e11}.

- **Errors only in the new variant**: a real bug in the new checkout.
- **CLS up for everyone**: web.dev says unexpected layout shifts usually happen when resources load asynchronously or DOM elements are dynamically added above existing content {e3}. The SDK answers after the first render, so the page shows the default block and then swaps or inserts the flag-dependent block, and everyone gets the shift, including users who are not enabled {e11}. A good CLS is 0.1 or less, measured at p75 {e3}.

**3. Clarify the flag system's requirements.** Fowler's article classifies flags by longevity and dynamism {e1}:

- **Release toggle**: hides unfinished work, should generally not stick around much longer than a week or two, and its decision is very static {e1}.
- **Experiment toggle**: A/B tests, each user is placed in a cohort and always sent down the same code path {e1}.
- **Ops toggle**: kill switches that must be changeable extremely quickly {e1}.
- **Permissioning toggle**: premium or beta features, can live for years, decided per request {e1}.

Then ask: where is it evaluated, must a user see the same variant across page loads, may targeting rules be exposed to the client, and who removes the flag when it is done.

**4. Options and decision.**

- **Evaluate on the server or edge and embed the results in the HTML.** Fowler's article recommends placing toggle points that need per-request context (experiments, permissioning) in the edge services where user requests first enter, often right where HTML is rendered {e1}. The server renders the right variant from the start, plus the evaluated flag map; the client only reads that map. There is no swap after the page is shown, so no flag-induced shift {e11}.
- **If you must evaluate on the client.** The OpenFeature React SDK has Suspense support: it renders a fallback while the provider starts up and during context reconciliation {e4}. That avoids flicker but shows the block later; flag-dependent blocks need fixed-size reserved space {e11}.
- **Stable per user.** Assign cohorts by user id, for example a modulo of the user ID, so each user consistently experiences the feature in the same state {e1}. Assigning by device cookie means one person on two devices sees two variants, and the A/B test loses its meaning {e11}.
- **One abstraction layer.** OpenFeature is an open specification providing a vendor-agnostic API for feature flagging {e2}. A provider is the translation layer between the evaluation API and the flag management system, so switching vendors does not touch call sites {e2}.
- **Lifecycle.** Treat flags as inventory with a carrying cost: add a removal task when a release toggle is introduced, set expiration dates, some teams make a test fail when a flag is past its expiration, or cap the total number of flags {e1}. For the existing 140 flags, start with those already on for everyone: remove the old branch and delete the flag {e11}.

**5. Verify.** Home page CLS at p75 returns to its old level. After the bug fix, turn `newCheckout` back on for a small cohort, watch the error rate and business metrics by variant, and only then ramp up; this is how Fowler describes a canary release: turn the feature on for a small share of users and monitor metrics for both groups {e1}. Track the number of flags per month and their average age to see whether the inventory is shrinking {e11}.
## Trap: the obvious fix that is wrong
**Hiding the page or block until the SDK answers.** Setting `opacity: 0` or a spinner until the flag result arrives removes the flicker, but every user has to wait for a network request before seeing content, including those not in the experiment. The root problem is that the decision arrives late, and the right place to decide is when the HTML is rendered {e1} {e11}.

**Using flags to hide unreleased or admin-only features.** A flag evaluated on the client only decides whether to render. The feature's code is still in the bundle unless it is split into its own chunk, and anyone who reads the bundle can see it; real permissions must be checked on the server. This is a design observation {e11}.
## Trade-offs
- **Server evaluation makes HTML harder to cache.** The HTML now differs by variant, so the CDN must cache per cohort or not cache that page; this is a design observation {e11}.
- **Client evaluation is more flexible** when a flag must change within a session, at the cost of a fallback or a shift {e4} {e11}.
- **Each flag adds branches to test.** With several flags the number of states explodes combinatorially {e1}. You do not need to test every combination: test the configuration expected to go live, the fallback configuration with the about-to-be-released flags still off, and many teams also test with all flags on {e1}.
- **When you do not need a flag.** For a small, low-risk change that can ship in one go, a flag only adds a branch to test and more inventory with a carrying cost {e1}. Where "small, low-risk" ends is an experience-based judgement {e11}.
## Follow-up questions
- **The flag map embedded in the HTML is static: does a kill switch take effect for people who already have the page open?** No, not until the next page load. Ops toggles must change extremely quickly {e1}, so for important kill switches the client subscribes to provider events: OpenFeature has events to react to state changes in the provider or the flag management system {e2}. Only do this for kill switches, because changing the UI mid-session is confusing {e11}.
- **After SSR, the client re-evaluates and gets a different result?** The React tree during hydration differs from the server HTML, causing a [[Hydration]] error {e11}. So the client must read the flag map the server embedded, not re-evaluate on the first render {e11}.
- **A user is anonymous and then logs in mid-session?** Before login there is only an anonymous id, after login a user id, so the cohort can change. You need to decide which id drives assignment and record exposure events under both; this is a design observation {e11}. The goal is that users consistently experience the feature as always on or always off {e1}.
- **How do you test with dozens of flags?** Not every combination. Test the configuration expected to go live plus the flags about to be turned on, the fallback configuration with those flags off, and many teams add one run with all flags on {e1}. This only makes sense with the convention that off means legacy behaviour and on means new behaviour {e1}.
- **How do you find dead flags?** Set expiration dates and make a test fail when a flag is past its date, the "time bomb" approach {e1}. Add a lint that finds flag names in code that no longer exist in the configuration; this is an experience-based suggestion {e11}.
## 60-second model answer
First I turn the flag off, because ops toggles exist so operators can disable things quickly without a release {e1}. Then I attach the variant to every error and RUM event to slice by variant: errors only in the new variant are a real bug, while CLS rising for everyone means the SDK answers after the first render and swaps the block once the page is visible {e3} {e11}. I move evaluation to the server, where requests enter and HTML is rendered, and embed the results for the client to read {e1}. Cohorts are assigned by user id so each person always sees the same variant {e1}. I put the vendor behind OpenFeature so we can switch later {e2}. Finally I treat flags as inventory: every flag gets an expiration date and a removal task {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://martinfowler.com/articles/feature-toggles.html
  ghi-chu: "Bài Feature Toggles (Pete Hodgson, martinfowler.com). Release Toggles \"should generally not stick around\" / \"much longer than a week or two\", quyết định \"typically very static\"; Experiment Toggles \"consistently send a given user down one codepath or the other\"; Ops Toggles \"need to be re-configured extremely quickly\", có \"long-lived “Kill Switches”\"; Permissioning Toggle \"at the scale of multiple years\", \"always be per-request\"; cohort \"consistently experience a feature as always being On or Off\", \"perhaps using a modulo of user ID\", canary cohort và theo dõi chỉ số của cả hai nhóm; Toggles at the edge \"place Toggle Points in the\" / \"edge services of your system\", \"right where you're rendering HTML\"; \"combinatoric explosion of possible toggle states\", \"it is not necessary to test *every* possible combination\", test cấu hình \"you expect to become live\", \"fall-back configuration\", \"tests with all toggles flipped On\"; \"inventory which comes\" / \"with a carrying cost\", \"expiration dates\", \"time bombs\", \"placing\" / \"a limit on the number of feature flags\"."
- id: e2
  loai: nguon
  url: https://openfeature.dev/docs/reference/intro
  ghi-chu: "OpenFeature: \"an open specification that provides a vendor-agnostic, community-driven API for feature flagging\"; provider là translation layer, \"between the evaluation API and the flag management system in use\"; \"Events enable the ability to react to state changes in the provider or underlying flag management system.\""
- id: e3
  loai: nguon
  url: https://web.dev/articles/cls
  ghi-chu: "web.dev CLS: \"Unexpected movement of page content usually happens when resources load asynchronously or DOM elements are dynamically added to the page before existing content.\"; \"sites should strive to have a CLS score of 0.1 or less\", đo ở \"the 75th percentile of page loads\"."
- id: e4
  loai: nguon
  url: https://openfeature.dev/docs/reference/sdks/client/web/react
  ghi-chu: "OpenFeature React SDK: \"it will render your loading fallback automatically while your provider starts up and during context reconciliation for any of your components using feature flags\"; trang ghi Suspense của React là tính năng thử nghiệm trong SDK."
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định thiết kế và kinh nghiệm (gắn biến thể vào sự kiện lỗi và RUM, cơ chế shift khi SDK trả lời sau render đầu, giữ chỗ cố định, gán nhóm theo cookie thiết bị, gỡ flag đã bật cho mọi người, đo tồn kho flag, ẩn trang tới khi SDK trả lời, flag không phải cơ chế bảo mật, cache HTML theo biến thể, hydration mismatch khi client đánh giá lại, người dùng ẩn danh rồi đăng nhập, lint tìm flag chết). Chưa đối chiếu với nguồn chính thức.
:::
