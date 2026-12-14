---
id: css-10
mang: html-css-a11y
tang: sau
tags: [axe-core, lighthouse, playwright, a11y-testing, wcag]
lien-quan: [css-08, css-09, react-28]
cap-nhat: 2026-12-14
---

:::vi
# Lighthouse báo 100 điểm accessibility mà audit bên ngoài vẫn trả về 37 lỗi: thiết kế lại cách kiểm thử a11y
## Tình huống
Đề bài: công ty phải đạt WCAG 2.2 AA theo hợp đồng. Team đã đặt mục tiêu "Lighthouse Accessibility 100" và đạt được trên mọi trang chính. Đợt audit bên ngoài vẫn trả về 37 lỗi, trong đó có thứ tự focus sai trong modal, thông báo lỗi form không được trình đọc màn hình đọc, alt không đúng nghĩa, kéo-thả sắp xếp không có cách thay thế, và hai nút icon quá nhỏ đặt sát nhau {e9}.

Quản lý hỏi: "Lighthouse 100 rồi mà sao vẫn lỗi? Thêm công cụ gì để lần sau không bị nữa?"
## Câu hỏi
Vì sao điểm Lighthouse 100 không nói lên việc đạt WCAG 2.2 AA, và bạn thiết kế quy trình kiểm thử accessibility thế nào để lỗi máy bắt được không quay lại, còn lỗi máy không bắt được thì có người kiểm?
## Sơ đồ
Ba tầng kiểm thử, không tầng nào thay được tầng khác {e1} {e4}:

```mermaid
flowchart LR
  DEV["Viết code"] --> UNIT["Test component: query theo role và name"]
  UNIT --> E2E["E2E với axe ở từng trạng thái, đủ tag tới wcag22aa"]
  E2E --> CI{"Có vi phạm mới?"}
  CI -->|"Có"| BLOCK["Chặn merge"]
  CI -->|"Không"| MAN["Kiểm thủ công theo checklist mỗi tính năng"]
  MAN --> SR["Trình đọc màn hình trên tổ hợp chính, trước release lớn"]
  SR --> USER["Kiểm với người dùng khuyết tật"]
  USER -.-> DEV
```

Lighthouse ở chế độ mặc định chỉ thấy trang ngay sau khi tải, còn lỗi nằm ở trạng thái sau tương tác {e6}:

```mermaid
flowchart TD
  LOAD["Trang vừa tải xong"] -->|"Lighthouse navigation mode"| LH["Điểm 100"]
  LOAD --> CLICK["Mở modal, gửi form lỗi, mở menu"]
  CLICK --> STATE["Trạng thái mới của trang"]
  STATE -->|"Không được kiểm"| BUG["Lỗi focus, lỗi form, target nhỏ"]
```
## Cách xử lý
**1. Đo.** Phân loại 37 lỗi theo tiêu chí WCAG và theo câu hỏi "máy có bắt được không" {e10}. Đọc lại cách Lighthouse tính điểm: điểm là trung bình có trọng số của các audit accessibility, mỗi audit chỉ đỗ hoặc trượt, và audit thủ công không ảnh hưởng điểm {e5}.

**2. Khoanh vùng.**
- **Giới hạn của công cụ tự động:** README của axe-core ghi rằng trung bình axe tìm được 57% vấn đề WCAG một cách tự động {e1}. Phần axe không chắc, nó trả về nhóm `incomplete` và cần người kiểm tay {e1}.
- **Giới hạn trạng thái:** chế độ navigation của Lighthouse, vẫn là mặc định, phân tích một lần tải trang, và không phân tích được nội dung không có ngay lúc tải {e6}. Modal mở, form báo lỗi hay menu thả xuống đều nằm ngoài phạm vi đó.
- **Giới hạn phiên bản WCAG:** trong danh sách rule của axe-core, các rule WCAG 2.2 mức A và AA bị tắt mặc định cho tới khi WCAG 2.2 được áp dụng rộng hơn {e2}. Rule `target-size` cho 2.5.8 nằm trong nhóm này {e2}. Hai nút icon nhỏ sát nhau vì vậy lọt qua lần chạy mặc định.
- **Lỗi máy không bắt được:** alt có đúng nghĩa không, thứ tự focus có hợp lý không, thông báo có được đọc đúng lúc không là các câu hỏi cần người phán đoán. 2.5.7 đòi mọi chức năng dùng thao tác kéo phải làm được bằng một con trỏ mà không cần kéo {e7}. Có nút "lên, xuống" thay thế hay không là chuyện thiết kế, máy không tự biết; đây là nhận định kinh nghiệm {e10}.

**3. Sửa.** Đưa axe vào E2E, chạy ở từng trạng thái quan trọng, với đủ tag của mức AA tới 2.2:

```ts
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("checkout, form lỗi: không có vi phạm WCAG 2.2 AA tự động", async ({ page }) => {
  await page.goto("/checkout");
  await page.getByRole("button", { name: "Thanh toán" }).click();
  // chờ trang về đúng trạng thái lỗi rồi mới quét
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveAttribute("aria-invalid", "true");

  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(result.violations).toEqual([]);
});
```

- Tài liệu Playwright nhấn mạnh phải chờ trang về đúng trạng thái mong muốn trước khi gọi `analyze()` {e4}.
- Tag trong axe không cộng dồn: tài liệu API ghi muốn chạy cả rule WCAG 2.0 mức A và mức AA thì phải ghi cả `wcag2a` lẫn `wcag2aa` {e3}. Bảng tag của axe định nghĩa `wcag22aa` là WCAG 2.2 Level AA {e3}. Vì vậy danh sách phải liệt kê từng tag từ `wcag2a` tới `wcag22aa`.
- Query bằng `getByRole` với `name` vừa là test hành vi vừa kiểm [[Accessible name]]; câu `react-28` đi sâu phần này.
- Thêm checklist thủ công vào định nghĩa "xong" của mỗi tính năng (chỉ bàn phím, zoom, giảm chuyển động), và một vòng kiểm bằng trình đọc màn hình trước release lớn. Playwright cũng khuyên kết hợp kiểm tự động, đánh giá thủ công và kiểm thử với người dùng đa dạng, vì nhiều vấn đề chỉ phát hiện được bằng kiểm tay {e4}.

**4. Kiểm lại.** Ở đợt audit sau, nhóm lỗi máy bắt được phải về 0 và CI chặn tái phát {e10}. Nhóm lỗi thủ công giảm dần theo checklist. Theo dõi số lỗi a11y đang mở theo tiêu chí WCAG như một chỉ số chất lượng, thay cho điểm Lighthouse; đây là nhận định kinh nghiệm {e10}.
## Bẫy: cách sửa hiển nhiên mà sai
**Coi điểm Lighthouse là KPI.** Điểm chỉ tính audit tự động, và audit thủ công không ảnh hưởng điểm {e5}. Team sẽ tối ưu những gì được chấm, còn thứ tự focus hay chất lượng alt vẫn hỏng; đây là nhận định kinh nghiệm {e10}.

**Thêm `new AxeBuilder({ page }).analyze()` không tag vào E2E rồi coi là đã kiểm WCAG 2.2.** Rule WCAG 2.2 tắt mặc định trong axe-core {e2}. Người viết đã thử với axe-core 4.14.1 trên Chromium, hai nút 10×10 CSS px đặt sát nhau: chạy mặc định thì `target-size` không có trong kết quả, chạy với tag `wcag22aa` thì báo vi phạm {e11}. Ngược lại, chỉ ghi mỗi `wcag22aa` thì lần chạy đó chỉ còn đúng các rule mang tag 2.2, bỏ hết rule của 2.0 và 2.1 {e11}.

**Chỉ quét lúc vừa tải trang.** Đây chính là lý do Lighthouse cho 100: lỗi nằm ở modal, form lỗi và menu, những trạng thái không có lúc tải {e6}.
## Đánh đổi
- **E2E với axe tốn thời gian CI:** mỗi trạng thái là một lần quét. Chọn các luồng quan trọng (đăng nhập, thanh toán, form chính) thay vì quét mọi trang ở mọi trạng thái; đây là nhận định kinh nghiệm {e10}.
- **Bật `wcag22aa` trên codebase cũ** có thể làm CI đỏ hàng loạt ngay ngày đầu. Cần cách sống chung với lỗi đã biết trong lúc sửa, xem câu đào sâu bên dưới {e4}.
- **Không dựa hết vào tự động:** axe cam kết không báo sai, trừ khi có bug {e1}. Đổi lại nó chỉ phủ một phần vấn đề, nên phần còn lại vẫn cần người kiểm {e1}.
- **Kiểm bằng trình đọc màn hình tốn công:** chọn một hai tổ hợp chính mà người dùng thật dùng nhiều, thay vì mọi tổ hợp; đây là nhận định kinh nghiệm {e10}.
## Câu đào sâu
- **Codebase cũ có hàng trăm lỗi đã biết, bật axe là CI đỏ hết. Dùng `exclude()` cho các phần tử lỗi được không?** Được nhưng có giá: `exclude()` loại cả phần tử đó lẫn mọi phần tử con, và chặn mọi rule trên chúng chứ không chỉ rule ứng với lỗi đã biết {e4}. Tài liệu Playwright còn đưa hai cách hẹp hơn: `disableRules()` để tạm tắt từng rule, và snapshot danh sách vi phạm có sẵn để chỉ chặn khi xuất hiện vi phạm mới {e4}. Không nên snapshot toàn bộ kết quả quét, vì nó chứa chi tiết cài đặt như đoạn HTML đã render và sẽ vỡ khi component đổi vì lý do không liên quan {e4}.
- **Kết quả `incomplete` của axe thì xử lý thế nào?** Đó là các phần tử axe không chắc chắn và cần người kiểm tay {e1}. Đưa chúng vào checklist thủ công của tính năng thay vì bỏ qua; đây là nhận định kinh nghiệm {e10}.
- **Muốn Lighthouse kiểm trạng thái sau tương tác thì sao?** Lighthouse có chế độ snapshot để phân tích trang ở một trạng thái cụ thể {e6}. Chế độ timespan thì không có hạng mục Accessibility {e6}.
- **Có cần snapshot cây trợ năng không?** Playwright có `toMatchAriaSnapshot()` để so cấu trúc trợ năng của trang với một mẫu định sẵn {e8}. Hợp cho component ổn định, dễ vỡ với giao diện hay đổi; đây là nhận định kinh nghiệm {e10}.
- **2.5.8 Target Size đòi gì, icon 16px có trượt chắc không?** Tiêu chí đòi target cho con trỏ tối thiểu 24 × 24 CSS pixel, trừ một số ngoại lệ, trong đó có ngoại lệ về khoảng cách cho target nhỏ {e7}. Nên icon 16px chưa chắc trượt, phải xét khoảng cách tới target bên cạnh; đây là cách đọc tiêu chí cần đối chiếu đủ ngoại lệ trong bản WCAG {e7}.
## Trả lời mẫu 60 giây
Lighthouse 100 chỉ nghĩa là các audit tự động được chấm đều đỗ, và audit thủ công không tính vào điểm {e5}. axe tự nhận chỉ tìm được trung bình 57% vấn đề WCAG {e1}. Lighthouse mặc định còn chỉ kiểm lúc vừa tải trang, nên modal, form lỗi và menu không được kiểm {e6}. Rule WCAG 2.2 trong axe tắt mặc định, nên target nhỏ lọt qua {e2}. Tôi đưa axe vào E2E, quét ở từng trạng thái sau khi chờ trang ổn định, với đủ tag từ wcag2a tới wcag22aa vì tag không cộng dồn {e3} {e4}. CI chặn vi phạm mới, lỗi cũ thì tạm tắt từng rule hoặc snapshot danh sách vi phạm thay vì exclude cả vùng {e4}. Phần máy không bắt được như thứ tự focus và alt đúng nghĩa thì có checklist thủ công và kiểm bằng trình đọc màn hình {e4}. Đánh đổi là CI chậm hơn, nên tôi chỉ quét các luồng quan trọng {e10}.
:::

:::en
# Lighthouse scores 100 for accessibility yet an external audit still returns 37 failures: redesigning accessibility testing
## Scenario
Problem statement: the company must meet WCAG 2.2 AA under contract. The team set the goal "Lighthouse Accessibility 100" and reached it on every main page. An external audit still returns 37 failures, including wrong focus order in a modal, form error messages that screen readers do not announce, alt text that does not convey meaning, drag-to-reorder with no alternative, and two tiny icon buttons placed next to each other {e9}.

The manager asks: "We have Lighthouse 100, so why are there still failures? What tool do we add so this does not happen again?"
## Question
Why does a Lighthouse score of 100 not tell you that you meet WCAG 2.2 AA, and how would you design an accessibility testing process so that failures a machine can catch do not come back, while failures a machine cannot catch get a human check?
## Diagram
Three layers of testing, none of which replaces another {e1} {e4}:

```mermaid
flowchart LR
  DEV["Write code"] --> UNIT["Component tests: query by role and name"]
  UNIT --> E2E["E2E with axe in each state, all tags up to wcag22aa"]
  E2E --> CI{"New violations?"}
  CI -->|"Yes"| BLOCK["Block the merge"]
  CI -->|"No"| MAN["Manual checklist per feature"]
  MAN --> SR["Screen reader on the main combinations, before major releases"]
  SR --> USER["Testing with disabled users"]
  USER -.-> DEV
```

Lighthouse in its default mode only sees the page right after load, while the failures live in states after interaction {e6}:

```mermaid
flowchart TD
  LOAD["Page just loaded"] -->|"Lighthouse navigation mode"| LH["Score 100"]
  LOAD --> CLICK["Open modal, submit invalid form, open menu"]
  CLICK --> STATE["New page state"]
  STATE -->|"Not tested"| BUG["Focus bugs, form errors, small targets"]
```
## How to approach it
**1. Measure.** Classify the 37 failures by WCAG criterion and by the question "can a machine catch this?" {e10}. Re-read how Lighthouse scores: the score is a weighted average of the accessibility audits, each audit is pass or fail, and manual audits do not affect the score {e5}.

**2. Narrow it down.**
- **Limits of automated tools:** the axe-core README says axe finds on average 57% of WCAG issues automatically {e1}. Where axe is not certain, it returns elements as `incomplete` for manual review {e1}.
- **Limits of state:** Lighthouse's navigation mode, still the default, analyzes a single page load and cannot analyze content that is not available immediately on page load {e6}. An open modal, a form showing errors or a dropdown menu are all outside that scope.
- **Limits of WCAG version:** in axe-core's rule list, the WCAG 2.2 Level A and AA rules are disabled by default until WCAG 2.2 is more widely adopted {e2}. The `target-size` rule for 2.5.8 is in that group {e2}. That is why the two small adjacent icon buttons slipped through the default run.
- **Failures a machine cannot catch:** whether alt text conveys meaning, whether focus order makes sense, whether a message is announced at the right time all need human judgment. 2.5.7 requires that any functionality using a dragging movement can be achieved by a single pointer without dragging {e7}. Whether there are "up, down" buttons as an alternative is a design question a machine cannot know; this is an experience-based observation {e10}.

**3. Fix it.** Put axe into E2E, run it in each important state, with every tag of Level AA up to 2.2:

```ts
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("checkout, invalid form: no automated WCAG 2.2 AA violations", async ({ page }) => {
  await page.goto("/checkout");
  await page.getByRole("button", { name: "Pay" }).click();
  // wait for the page to reach the error state before scanning
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveAttribute("aria-invalid", "true");

  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(result.violations).toEqual([]);
});
```

- The Playwright docs stress waiting for the page to reach the desired state before calling `analyze()` {e4}.
- axe tags are not cumulative: the API docs say that to run both WCAG 2.0 Level A and Level AA rules you must specify both `wcag2a` and `wcag2aa` {e3}. axe's tag table defines `wcag22aa` as WCAG 2.2 Level AA {e3}. So the list has to name every tag from `wcag2a` to `wcag22aa`.
- Querying with `getByRole` and `name` is both a behavior test and an [[Accessible name]] check; question `react-28` goes deeper into this.
- Add a manual checklist to each feature's definition of done (keyboard only, zoom, reduced motion), and a screen reader pass before major releases. Playwright also recommends combining automated testing, manual assessments and inclusive user testing, because many problems can only be found manually {e4}.

**4. Verify.** At the next audit, the machine-detectable group should be at zero, with CI blocking regressions {e10}. The manual group shrinks as the checklist is followed. Track open accessibility issues by WCAG criterion as a quality metric instead of the Lighthouse score; this is an experience-based observation {e10}.
## Trap: the obvious fix that is wrong
**Treating the Lighthouse score as a KPI.** The score only counts automated audits, and manual audits do not affect it {e5}. The team ends up optimizing what is scored while focus order and alt quality stay broken; this is an experience-based observation {e10}.

**Adding `new AxeBuilder({ page }).analyze()` without tags to E2E and calling WCAG 2.2 covered.** WCAG 2.2 rules are disabled by default in axe-core {e2}. The author tried it with axe-core 4.14.1 on Chromium with two adjacent 10×10 CSS px buttons: the default run did not include `target-size` in its results at all, while a run with the `wcag22aa` tag reported a violation {e11}. Conversely, passing only `wcag22aa` makes that run use only the rules tagged for 2.2, dropping every 2.0 and 2.1 rule {e11}.

**Scanning only right after page load.** That is exactly why Lighthouse gave 100: the failures are in the modal, the invalid form and the menu, states that do not exist at load time {e6}.
## Trade-offs
- **E2E with axe costs CI time:** each state is one scan. Pick the important flows (sign-in, checkout, main forms) rather than every page in every state; this is an experience-based observation {e10}.
- **Turning on `wcag22aa` in an old codebase** can turn CI red everywhere on day one. You need a way to live with known violations while fixing them, see the follow-up questions below {e4}.
- **Do not rely on automation alone:** axe promises zero false positives, bugs notwithstanding {e1}. In return it covers only part of the issues, so the rest still needs a human {e1}.
- **Screen reader testing is expensive:** choose one or two main combinations that real users use most, rather than every combination; this is an experience-based observation {e10}.
## Follow-up questions
- **The old codebase has hundreds of known violations and enabling axe turns CI red. Can you `exclude()` the failing elements?** You can, at a cost: `exclude()` removes the element and all its descendants, and blocks every rule on them, not just the rules for the known issue {e4}. The Playwright docs offer two narrower options: `disableRules()` to temporarily turn off individual rules, and a snapshot of the existing violations so that only new violations fail {e4}. Do not snapshot the whole scan result, because it contains implementation details such as rendered HTML snippets and will break when a component changes for unrelated reasons {e4}.
- **What do you do with axe's `incomplete` results?** They are elements axe could not be certain about, which need manual review {e1}. Put them into the feature's manual checklist instead of ignoring them; this is an experience-based observation {e10}.
- **What if you want Lighthouse to check a post-interaction state?** Lighthouse has a snapshot mode that analyzes the page in a particular state {e6}. Timespan mode, by contrast, has no Accessibility category {e6}.
- **Should you snapshot the accessibility tree?** Playwright has `toMatchAriaSnapshot()` to compare the page's accessible structure with a predefined template {e8}. It suits stable components and breaks easily on frequently changing UI; this is an experience-based observation {e10}.
- **What does 2.5.8 Target Size require, and does a 16px icon always fail?** The criterion requires pointer targets of at least 24 × 24 CSS pixels, with exceptions, including a spacing exception for undersized targets {e7}. So a 16px icon does not necessarily fail; you have to look at its spacing to neighboring targets, and this reading must be checked against the full list of exceptions in WCAG {e7}.
## 60-second model answer
Lighthouse 100 only means the scored automated audits all pass, and manual audits do not count toward the score {e5}. axe itself says it finds on average 57% of WCAG issues {e1}. By default Lighthouse also only checks right after page load, so modals, invalid forms and menus are never tested {e6}. WCAG 2.2 rules in axe are disabled by default, so small targets slip through {e2}. I put axe into E2E, scanning each state after the page settles, with every tag from wcag2a to wcag22aa because tags are not cumulative {e3} {e4}. CI blocks new violations, and known ones are handled by disabling individual rules or snapshotting the violation list instead of excluding whole regions {e4}. What machines cannot catch, like focus order and meaningful alt text, gets a manual checklist and screen reader testing {e4}. The trade-off is slower CI, so I scan only the important flows {e10}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://github.com/dequelabs/axe-core
  ghi-chu: README axe-core ghi "on average 57% of WCAG issues automatically", trả phần tử về nhóm incomplete khi không chắc chắn và cần người kiểm tay, và "It returns zero false positives (bugs notwithstanding)".
- id: e2
  loai: nguon
  url: https://github.com/dequelabs/axe-core/blob/develop/doc/rule-descriptions.md
  ghi-chu: "Danh sách rule axe-core, mục WCAG 2.2 Level A & AA Rules: \"These rules are disabled by default, until WCAG 2.2 is more widely adopted and required\"; rule target-size mang tag wcag22aa và wcag258."
- id: e3
  loai: nguon
  url: https://github.com/dequelabs/axe-core/blob/develop/doc/API.md
  ghi-chu: Tài liệu API axe-core, bảng tag định nghĩa wcag22aa là WCAG 2.2 Level AA, và phần ví dụ runOnly nói muốn chạy cả rule WCAG 2.0 Level A và Level AA thì phải ghi cả wcag2a và wcag2aa.
- id: e4
  loai: nguon
  url: https://playwright.dev/docs/accessibility-testing
  ghi-chu: Tài liệu Playwright Accessibility testing, chờ trang về trạng thái mong muốn trước khi gọi analyze(), ví dụ withTags với wcag2a, wcag2aa, wcag21a, wcag21aa; exclude() loại phần tử cùng mọi phần tử con và chặn mọi rule trên chúng; disableRules() tạm tắt từng rule; dùng snapshot để cho phép một tập vi phạm có sẵn, không snapshot toàn bộ kết quả quét vì chứa chi tiết cài đặt; nhiều vấn đề chỉ phát hiện bằng kiểm tay, khuyên kết hợp kiểm tự động, đánh giá thủ công và kiểm thử với người dùng.
- id: e5
  loai: nguon
  url: https://developer.chrome.com/docs/lighthouse/accessibility/scoring
  ghi-chu: Tài liệu Lighthouse Accessibility scoring, điểm là trung bình có trọng số của các audit accessibility, mỗi audit đỗ hoặc trượt, không có điểm một phần, và audit thủ công không ảnh hưởng điểm.
- id: e6
  loai: nguon
  url: https://github.com/GoogleChrome/lighthouse/blob/main/docs/user-flows.md
  ghi-chu: Tài liệu Lighthouse user flows, navigation mode phân tích một lần tải trang và vẫn là mặc định, không phân tích được nội dung không có ngay lúc tải; snapshot mode phân tích trang ở một trạng thái cụ thể; timespan không có hạng mục Accessibility.
- id: e7
  loai: nguon
  url: https://www.w3.org/TR/WCAG22/
  ghi-chu: WCAG 2.2, 2.5.7 Dragging Movements yêu cầu chức năng dùng thao tác kéo làm được bằng một con trỏ không cần kéo; 2.5.8 Target Size (Minimum) yêu cầu target tối thiểu 24 x 24 CSS pixel, có các ngoại lệ trong đó có Spacing cho target nhỏ.
- id: e8
  loai: nguon
  url: https://playwright.dev/docs/aria-snapshots
  ghi-chu: Tài liệu Playwright Snapshot testing, toMatchAriaSnapshot() so cấu trúc trợ năng của trang với mẫu aria snapshot định sẵn.
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách phân loại lỗi audit, việc máy không tự biết có cách thay thế kéo-thả, chọn luồng để quét, theo dõi số lỗi theo tiêu chí, xử lý kết quả incomplete, và giới hạn của snapshot cây trợ năng. Chưa kiểm trên dự án thật.
- id: e11
  loai: chua-kiem
  ghi-chu: Người viết đã tự chạy thử bằng Playwright Chromium với axe-core 4.14.1 có sẵn trong node_modules của repo, trang có hai nút 10x10 px sát nhau. axe.run() mặc định không có target-size trong cả bốn nhóm kết quả; runOnly tag wcag22aa chỉ chạy đúng một rule áp dụng được và báo target-size; danh sách đủ năm tag báo target-size. Không lưu thành repro trong content/repro vì CI chạy repro trước bước cài trình duyệt Playwright.
:::
