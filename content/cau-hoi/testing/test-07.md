---
id: test-07
mang: testing
tang: sau
tags: [a11y, axe-core, eslint-plugin-jsx-a11y, playwright, keyboard-testing]
lien-quan: [css-10, css-08, react-28, test-06, test-10]
cap-nhat: 2026-12-14
---

:::vi
# Axe trong CI báo 0 vi phạm mà trang thanh toán vẫn có alt vô nghĩa, nút làm bằng div và tabindex dương: mỗi lớp kiểm tự động bắt được gì
## Tình huống
Đề bài: trang thanh toán viết bằng React đã có test Playwright quét bằng `new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()` và assert mảng `violations` rỗng. CI xanh nhiều tháng. Một đợt kiểm thủ công tìm ra ba lỗi người dùng bàn phím và trình đọc màn hình gặp ngay:

- Ảnh biểu đồ có `alt="image"`.
- Nút "Thanh toán" là `<div onClick={pay}>`, không vào được bằng phím Tab.
- Hai ô nhập có `tabIndex={3}` và `tabIndex={1}`, thứ tự focus bị đảo.

Trong buổi họp, một người đề xuất "quét axe ở thêm thật nhiều trang", người khác đề xuất "bỏ axe, thay bằng `eslint-plugin-jsx-a11y` cho nhanh".
## Câu hỏi
Vì sao axe không báo ba lỗi này, mỗi lớp tự động (lint JSX, axe trên DOM, query theo role, test bàn phím) bắt được phần nào, và bạn xếp chúng vào pipeline thế nào?
## Sơ đồ
Mỗi lỗi trong đề bài được lớp nào bắt, theo tài liệu của từng công cụ và một lần chạy thử axe-core 4.14.1 {e2} {e3} {e7}:

```mermaid
flowchart LR
  subgraph LOI["Lỗi trong đề bài"]
    A["alt bằng chữ image"]
    B["div có onClick"]
    C["tabIndex dương"]
  end
  A --> L1["jsx-a11y: img-redundant-alt"]
  B --> L2["jsx-a11y: click-events-have-key-events, no-static-element-interactions"]
  B --> L3["getByRole button không tìm thấy"]
  B --> L4["Test bàn phím: Tab không tới"]
  C --> L5["jsx-a11y: tabindex-no-positive"]
  C --> L6["axe rule tabindex, tag best-practice"]
  A --> H["Alt có mô tả đúng dữ liệu không: cần người"]
```

Xếp các lớp vào pipeline theo chi phí, lớp rẻ chạy trước:

```mermaid
flowchart TD
  E["Editor và PR: ESLint với jsx-a11y"] --> U["Component test: query theo role và name"]
  U --> X["E2E: AxeBuilder ở từng trạng thái, gồm cả best-practice"]
  X --> K["E2E: vài luồng chính chỉ dùng bàn phím"]
  K --> M["Checklist thủ công và trình đọc màn hình trước release"]
```
## Cách xử lý
**1. Đo.** Dựng lại đúng ba lỗi trên một trang thử rồi chạy axe với cùng cấu hình CI. Lần chạy thử với axe-core 4.14.1 cho mảng `violations` rỗng khi chỉ dùng tag `wcag2a` và `wcag2aa`; thêm tag `best-practice` thì có đúng một vi phạm, rule `tabindex` {e7}. Kết quả này khớp với tài liệu Playwright: công cụ tự động phát hiện được một số lỗi phổ biến như thiếu thuộc tính hay thuộc tính sai, còn nhiều lỗi khác chỉ phát hiện được bằng kiểm thủ công {e1}. W3C WAI cũng nói công cụ không kiểm được mọi khía cạnh, cần phán đoán của người, và công cụ không xác định được một trang có accessible hay không {e4}.

**2. Khoanh vùng.** Xét từng lỗi.

- **`tabIndex` dương.** axe có rule `tabindex` kiểm giá trị `tabindex` không lớn hơn 0, nhưng rule này mang tag `best-practice` chứ không mang tag WCAG {e2}. `withTags()` giới hạn lần quét vào các rule mang tag được chọn, và tài liệu Playwright nói axe có những rule "best practice" không gắn với tiêu chí WCAG nào {e1}. Cấu hình CI chỉ có tag WCAG nên tự loại rule này.
- **`alt="image"`.** Rule `image-alt` của axe chỉ đòi `<img>` có alt hoặc role none/presentation {e2}. Ảnh đã có alt nên qua rule đó. Alt có mô tả đúng biểu đồ hay không là chuyện phán đoán của người {e4}.
- **`div` có `onClick`.** Đây là kết luận từ lần chạy thử: axe không báo gì cho phần tử này ở cả hai cấu hình {e7}. Thêm `role="button"` chỉ báo cho trình đọc màn hình rằng đó là nút, không thêm hành vi bàn phím; phần tử không tự focus được thì phải tự thêm `tabindex` và xử lý Enter, Space {e6}.

**3. Sửa.** Mỗi lớp nhận phần nó bắt rẻ nhất.

- **Lint JSX.** `eslint-plugin-jsx-a11y` là bộ kiểm tĩnh trên AST của JSX {e3}. Bộ rule của nó có `img-redundant-alt` (alt không được chứa chữ "image", "picture", "photo"), `click-events-have-key-events` (phần tử không tương tác có click phải có listener bàn phím), `no-static-element-interactions` (phần tử như `<div>` có click handler phải có role), và `tabindex-no-positive` {e3}. Cả ba lỗi trong đề bài đều nằm trong phạm vi các rule này khi chúng được viết thẳng trong JSX; nhận định này dựa trên mô tả rule, chưa chạy lint trên code mẫu {e8}.
- **Axe thêm tag `best-practice`.** Giữ tag WCAG để biết mức tuân thủ, thêm `best-practice` để bắt các rule như `tabindex` {e2} {e7}. Quét sau khi đưa trang về từng trạng thái cần kiểm, vì `analyze()` quét trang ở trạng thái lúc gọi {e1}.
- **Query theo role trong component test.** `getByRole` tìm phần tử theo role trong [[Accessibility tree]], có tính role mặc định, ví dụ `<button>` có role button mà không cần thuộc tính `role` {e5}. Test viết `getByRole('button', { name: 'Thanh toán' })` sẽ đỏ với `<div onClick>`, nên lỗi lộ ra từ component test.
- **Test bàn phím cho vài luồng chính.** Một test E2E chỉ dùng phím Tab và Enter để đi hết luồng thanh toán, assert focus bằng `toBeFocused()`, assertion kiểm locator trỏ tới phần tử đang có focus {e9}.

```ts
// Luồng thanh toán chỉ bằng bàn phím
await page.getByRole('textbox', { name: 'Email' }).focus();
await page.keyboard.press('Tab');
await expect(page.getByRole('textbox', { name: 'Tên' })).toBeFocused();
await page.keyboard.press('Tab');
await expect(page.getByRole('button', { name: 'Thanh toán' })).toBeFocused();
await page.keyboard.press('Enter');
await expect(page.getByRole('heading', { name: 'Đặt hàng thành công' })).toBeVisible();
```

**4. Kiểm lại.** Tạo một nhánh cố ý đưa ba lỗi trở lại và xác nhận mỗi lỗi làm đỏ ít nhất một lớp: lint đỏ cả ba, axe đỏ ở `tabindex`, component test và test bàn phím đỏ ở nút `div`. Đây là cách kiểm "bỏ phần sửa thì test phải đỏ", áp cho cả pipeline; đề xuất này là nhận định kinh nghiệm {e8}. Lỗi alt có nghĩa hay không vẫn nằm trong checklist thủ công {e4}.
## Bẫy: cách sửa hiển nhiên mà sai
**Quét axe ở thêm thật nhiều trang.** Thêm trang không làm axe thấy lỗi mà rule của nó không kiểm: lần chạy thử vẫn ra 0 vi phạm cho alt "image" và `div` có `onClick` dù đã thêm `best-practice` {e7}. Thêm trang chỉ nhân số lần quét cùng một điểm mù.

**Bỏ axe, thay bằng lint JSX.** README của `eslint-plugin-jsx-a11y` tự nói nó chỉ bắt lỗi trong code tĩnh, nên phải dùng cùng công cụ kiểm DOM đã render {e3}. Lint không thấy component tùy biến như `<Clickable>` là `div` hay `button` trừ khi bạn khai báo ánh xạ component sang phần tử DOM trong settings {e3}. Màu chữ, độ tương phản và trạng thái sau tương tác chỉ có ở DOM thật; nhận định này là suy luận từ việc lint chỉ đọc mã nguồn {e8}.

**Thêm `role="button"` cho `div` để test xanh.** `getByRole` sẽ tìm thấy phần tử, nhưng `role="button"` không thêm khả năng focus hay xử lý phím {e6}. Test role xanh mà người dùng bàn phím vẫn không bấm được; chỉ test bàn phím hoặc rule lint `click-events-have-key-events` mới lộ ra {e3}. Cách sửa đúng là dùng `<button>`.
## Đánh đổi
- **Lint JSX** chạy trong editor nên phản hồi tức thì, nhưng gặp component bọc ngoài hay giá trị động thì nó im lặng, và có thể báo nhầm với component đã tự lo bàn phím; đây là nhận định kinh nghiệm {e8}. Cần ánh xạ component trong settings để lint hiểu component nội bộ {e3}.
- **Thêm tag `best-practice`** bắt thêm lỗi như `tabindex` dương, nhưng vi phạm best-practice không phải vi phạm WCAG {e1}. Nếu báo cáo tuân thủ cần tách hai loại thì giữ hai lần quét hoặc nhóm kết quả theo tag; đây là nhận định kinh nghiệm {e8}.
- **Test bàn phím** chậm và dễ vỡ khi bố cục đổi, nên chỉ viết cho vài luồng chính (đăng nhập, thanh toán), không cho mọi trang; đây là nhận định kinh nghiệm {e8}.
- **Không lớp tự động nào** trả lời được alt có mô tả đúng dữ liệu không, hay thông báo có được đọc đúng lúc không {e4}. Lớp thủ công vẫn bắt buộc, tài liệu Playwright khuyên kết hợp kiểm tự động, đánh giá thủ công và kiểm thử với người dùng {e1}.
## Câu đào sâu
- **Alt đổi thành "biểu đồ" thì lint còn bắt không?** Không. Rule `img-redundant-alt` chỉ cấm các chữ "image", "picture", "photo" {e3}. "Biểu đồ" không cho biết doanh thu tăng hay giảm, và chỉ người mới phán được alt có tương đương nội dung ảnh hay không {e4}.
- **Lint báo lỗi ở component đã tự xử lý bàn phím đúng thì sao?** Tắt rule tại dòng đó bằng `eslint-disable-next-line` kèm lý do sau `--`, đúng cú pháp mô tả của ESLint {e10}. ESLint khuyên tắt rule inline chỉ khi có lý do rõ ràng, không làm cách xử lý mặc định {e10}.
- **Codebase cũ có hàng trăm vi phạm axe thì chặn thế nào mà không đỏ hết?** Tài liệu Playwright khuyên snapshot một "fingerprint" gồm đủ thông tin để nhận ra từng vi phạm thay vì snapshot cả mảng `violations`, vì mảng đó chứa HTML đã render và vỡ khi component đổi vì lý do không liên quan {e1}. Câu `css-10` đi sâu phần này.
- **Modal hay menu chỉ hiện sau khi bấm thì axe có thấy?** Chỉ khi test đưa trang về trạng thái đó trước khi gọi `analyze()`, vì nó quét trang ở trạng thái hiện tại; tài liệu Playwright nhấn mạnh phải chờ trạng thái mong muốn trước khi quét {e1}.
## Trả lời mẫu 60 giây
Axe báo 0 vì cấu hình CI chỉ có tag WCAG, nên rule tabindex mang tag best-practice bị loại, còn alt vô nghĩa và div có onClick thì không rule nào của axe bắt; tôi đã chạy thử axe-core 4.14.1 và thấy đúng vậy {e2} {e7}. Mỗi lớp có phần riêng. Lint jsx-a11y là bộ kiểm tĩnh, mô tả rule của nó phủ cả ba lỗi khi viết thẳng trong JSX {e3}. Axe thêm tag best-practice bắt tabindex. Query theo role trong component test đỏ với nút làm bằng div {e5}. Một test chỉ dùng bàn phím cho luồng thanh toán xác nhận nút thật sự bấm được. Tôi kiểm pipeline bằng một nhánh cố ý đưa lỗi trở lại. Đánh đổi: lint im lặng với component bọc ngoài, test bàn phím tốn công bảo trì, và alt có đúng nghĩa không thì vẫn cần người kiểm {e4}.
:::

:::en
# Axe in CI reports 0 violations, yet the checkout page has a meaningless alt, a div used as a button and a positive tabindex: what each automated layer catches
## Scenario
The problem statement: a React checkout page already has a Playwright test that scans with `new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()` and asserts that the `violations` array is empty. CI has been green for months. A manual review finds three bugs that keyboard and screen reader users hit immediately:

- The chart image has `alt="image"`.
- The "Pay" button is a `<div onClick={pay}>` that cannot be reached with the Tab key.
- Two inputs have `tabIndex={3}` and `tabIndex={1}`, so the focus order is reversed.

In the meeting, one person proposes "scan many more pages with axe", another proposes "drop axe and use `eslint-plugin-jsx-a11y` instead because it is faster".
## Question
Why did axe miss these three bugs, which part does each automated layer (JSX lint, axe on the DOM, role queries, keyboard tests) catch, and how do you arrange them in the pipeline?
## Diagram
Which layer catches each bug in the problem statement, according to each tool's documentation and a trial run of axe-core 4.14.1 {e2} {e3} {e7}:

```mermaid
flowchart LR
  subgraph LOI["Bugs in the problem statement"]
    A["alt is the word image"]
    B["div with onClick"]
    C["positive tabIndex"]
  end
  A --> L1["jsx-a11y: img-redundant-alt"]
  B --> L2["jsx-a11y: click-events-have-key-events, no-static-element-interactions"]
  B --> L3["getByRole button finds nothing"]
  B --> L4["Keyboard test: Tab never reaches it"]
  C --> L5["jsx-a11y: tabindex-no-positive"]
  C --> L6["axe rule tabindex, tag best-practice"]
  A --> H["Does the alt describe the data: needs a person"]
```

Arrange the layers in the pipeline by cost, cheapest first:

```mermaid
flowchart TD
  E["Editor and PR: ESLint with jsx-a11y"] --> U["Component tests: queries by role and name"]
  U --> X["E2E: AxeBuilder per state, including best-practice"]
  X --> K["E2E: a few key flows using only the keyboard"]
  K --> M["Manual checklist and screen reader before release"]
```
## How to approach it
**1. Measure.** Rebuild exactly these three bugs on a test page and run axe with the same configuration as CI. A trial run with axe-core 4.14.1 returned an empty `violations` array with only the `wcag2a` and `wcag2aa` tags; adding the `best-practice` tag produced exactly one violation, the `tabindex` rule {e7}. This matches the Playwright docs: automated tools can detect some common problems such as missing or invalid properties, while many others can only be discovered through manual testing {e1}. W3C WAI also says tools cannot check all accessibility aspects, human judgement is required, and tools cannot determine whether a page is accessible {e4}.

**2. Narrow it down.** Take each bug in turn.

- **Positive `tabIndex`.** axe has a `tabindex` rule that checks `tabindex` values are not greater than 0, but that rule carries the `best-practice` tag, not a WCAG tag {e2}. `withTags()` limits the scan to rules with the selected tags, and the Playwright docs say axe has "best practice" rules that are not required by any WCAG criterion {e1}. The CI configuration only has WCAG tags, so it excludes this rule.
- **`alt="image"`.** axe's `image-alt` rule only requires an `<img>` to have alt text or a role of none or presentation {e2}. The image has alt text, so it passes that rule. Whether the alt describes the chart correctly is a matter of human judgement {e4}.
- **`div` with `onClick`.** This is a conclusion from the trial run: axe reported nothing for this element under either configuration {e7}. Adding `role="button"` only tells the screen reader it is a button and adds no keyboard behaviour; an element that is not focusable by itself needs a `tabindex` and handlers for Enter and Space {e6}.

**3. Fix it.** Each layer takes the part it catches most cheaply.

- **JSX lint.** `eslint-plugin-jsx-a11y` is a static AST checker for JSX {e3}. Its rules include `img-redundant-alt` (alt must not contain the words "image", "picture", "photo"), `click-events-have-key-events` (a clickable non-interactive element needs a keyboard listener), `no-static-element-interactions` (elements such as `<div>` with click handlers must have a role), and `tabindex-no-positive` {e3}. All three bugs fall within these rules when written directly in JSX; this is based on the rule descriptions, the lint was not run on the sample code {e8}.
- **Add the `best-practice` tag to axe.** Keep the WCAG tags to know the conformance level, and add `best-practice` to catch rules such as `tabindex` {e2} {e7}. Scan after bringing the page into each state you want to check, because `analyze()` scans the page in its state at the time of the call {e1}.
- **Role queries in component tests.** `getByRole` finds elements by role in the [[Accessibility tree]] and takes default roles into account, for example `<button>` has the button role without an explicit `role` attribute {e5}. A test written as `getByRole('button', { name: 'Pay' })` fails against `<div onClick>`, so the bug surfaces in component tests.
- **Keyboard tests for a few key flows.** An E2E test uses only Tab and Enter to complete checkout and asserts focus with `toBeFocused()`, the assertion that the locator points to a focused DOM node {e9}.

```ts
// Checkout using only the keyboard
await page.getByRole('textbox', { name: 'Email' }).focus();
await page.keyboard.press('Tab');
await expect(page.getByRole('textbox', { name: 'Name' })).toBeFocused();
await page.keyboard.press('Tab');
await expect(page.getByRole('button', { name: 'Pay' })).toBeFocused();
await page.keyboard.press('Enter');
await expect(page.getByRole('heading', { name: 'Order placed' })).toBeVisible();
```

**4. Verify.** Create a branch that deliberately reintroduces the three bugs and confirm each one turns at least one layer red: lint fails on all three, axe fails on `tabindex`, the component test and keyboard test fail on the `div` button. This is the "remove the fix and the test must fail" check applied to the whole pipeline; the proposal is an experience-based observation {e8}. Whether the alt is meaningful stays on the manual checklist {e4}.
## Trap: the obvious fix that is wrong
**Scanning many more pages with axe.** More pages do not make axe see bugs its rules do not check: the trial run still reported 0 violations for the "image" alt and the `div` with `onClick` even with `best-practice` added {e7}. More pages only multiply the same blind spot.

**Dropping axe for JSX lint.** The `eslint-plugin-jsx-a11y` README itself says it only catches errors in static code, so it must be combined with a tool that checks the rendered DOM {e3}. The lint cannot tell whether a custom component such as `<Clickable>` is a `div` or a `button` unless you map components to DOM elements in its settings {e3}. Text colour, contrast and post-interaction state only exist in the real DOM; this is an inference from the fact that lint only reads source code {e8}.

**Adding `role="button"` to the `div` to make the test pass.** `getByRole` will find the element, but `role="button"` adds no focusability or key handling {e6}. The role test goes green while keyboard users still cannot press it; only the keyboard test or the `click-events-have-key-events` lint rule exposes it {e3}. The right fix is a `<button>`.
## Trade-offs
- **JSX lint** runs in the editor and gives instant feedback, but it stays silent on wrapper components and dynamic values, and can false-alarm on components that already handle the keyboard; this is an experience-based observation {e8}. It needs component mapping in its settings to understand in-house components {e3}.
- **Adding the `best-practice` tag** catches extra bugs such as a positive `tabindex`, but best-practice violations are not WCAG violations {e1}. If the compliance report must separate the two, keep two scans or group results by tag; this is an experience-based observation {e8}.
- **Keyboard tests** are slow and break when the layout changes, so write them only for a few key flows (sign-in, checkout), not for every page; this is an experience-based observation {e8}.
- **No automated layer** can tell whether an alt describes the data correctly or whether an announcement is read at the right time {e4}. The manual layer is still required, and the Playwright docs recommend combining automated testing, manual assessments and inclusive user testing {e1}.
## Follow-up questions
- **If the alt becomes "chart", does the lint still catch it?** No. The `img-redundant-alt` rule only forbids the words "image", "picture", "photo" {e3}. "Chart" does not say whether revenue went up or down, and only a person can judge whether the alt is equivalent to the image content {e4}.
- **What if the lint flags a component that already handles the keyboard correctly?** Disable the rule on that line with `eslint-disable-next-line` and a reason after `--`, following ESLint's comment description syntax {e10}. ESLint recommends disabling rules inline only with a clear and valid reason, not as the default way to resolve lint errors {e10}.
- **A legacy codebase has hundreds of axe violations: how do you gate it without turning everything red?** The Playwright docs recommend snapshotting a "fingerprint" with just enough information to identify each violation instead of snapshotting the whole `violations` array, because that array contains rendered HTML and breaks when a component changes for an unrelated reason {e1}. Question `css-10` goes deeper on this.
- **Does axe see a modal or menu that only appears after a click?** Only if the test brings the page into that state before calling `analyze()`, because it scans the page in its current state; the Playwright docs stress waiting for the desired state before scanning {e1}.
## 60-second model answer
Axe reported zero because the CI config only had WCAG tags, so the tabindex rule, which is tagged best-practice, was excluded, and no axe rule catches a meaningless alt or a div with onClick; I ran axe-core 4.14.1 on a test page and saw exactly that {e2} {e7}. Each layer has its own share. The jsx-a11y lint is a static checker, and its rule descriptions cover all three bugs when they are written directly in JSX {e3}. Axe with the best-practice tag catches tabindex. Role queries in component tests fail on a div posing as a button {e5}. One keyboard-only test of checkout proves the button really works. I verify the pipeline with a branch that reintroduces the bugs. The trade-offs: lint is blind to wrapper components, keyboard tests cost maintenance, and judging whether an alt is meaningful still needs a person {e4}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://playwright.dev/docs/accessibility-testing
  ghi-chu: "Trang Accessibility testing của Playwright có Disclaimer: kiểm tự động phát hiện được một số lỗi phổ biến như thuộc tính thiếu hoặc sai, nhiều lỗi chỉ phát hiện bằng kiểm thủ công, khuyên kết hợp kiểm tự động, đánh giá thủ công và kiểm thử với người dùng. analyze() quét trang ở trạng thái hiện tại, phải waitFor trạng thái mong muốn trước khi quét. withTags() giới hạn quét vào rule mang tag WCAG, có rule best practice không gắn với tiêu chí WCAG nào. Không snapshot cả mảng violations vì chứa HTML đã render, snapshot một fingerprint thay thế."
- id: e2
  loai: nguon
  url: https://github.com/dequelabs/axe-core/blob/develop/doc/rule-descriptions.md
  ghi-chu: "Bảng rule của axe-core 4.14: rule tabindex (Ensure tabindex attribute values are not greater than 0) mang tag cat.keyboard, best-practice; rule image-alt (Ensure img elements have alternative text or a role of none or presentation) mang tag wcag2a; rule image-redundant-alt là best-practice và chỉ kiểm alt lặp lại chữ xung quanh."
- id: e3
  loai: nguon
  url: https://github.com/jsx-eslint/eslint-plugin-jsx-a11y
  ghi-chu: "README nói plugin là Static AST checker for accessibility rules on JSX elements, chỉ bắt lỗi trong code tĩnh nên phải dùng cùng công cụ kiểm DOM đã render, có settings ánh xạ component tùy biến sang phần tử DOM. Bảng rule có img-redundant-alt (alt không chứa chữ image, picture, photo), click-events-have-key-events, no-static-element-interactions, interactive-supports-focus, tabindex-no-positive."
- id: e4
  loai: nguon
  url: https://www.w3.org/WAI/test-evaluate/tools/selecting/
  ghi-chu: "W3C WAI nói Tools cannot check all accessibility aspects automatically. Human judgement is required. Công cụ có thể cho kết quả sai hoặc gây hiểu lầm, và không xác định được accessibility, chỉ hỗ trợ việc đó."
- id: e5
  loai: nguon
  url: https://testing-library.com/docs/queries/byrole
  ghi-chu: "Tài liệu ByRole nói query tìm phần tử theo role, có tính role mặc định (button có role button mà không cần thuộc tính role), và lọc theo accessible name bằng tùy chọn name."
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/button_role
  ghi-chu: "MDN nói thêm role=button chỉ báo cho trình đọc màn hình đó là nút, không cung cấp click và xử lý bàn phím; phần tử không tự focus được như div thì phải thêm tabindex và xử lý Enter, Space."
- id: e7
  loai: chua-kiem
  ghi-chu: "Lần chạy thử ngoài repo, chưa đóng gói thành repro trong content/repro: trang có img alt=image, div onclick, hai input tabindex 3 và 1, quét bằng @axe-core/playwright với axe-core 4.14.1 trên Chromium của Playwright. Tag wcag2a, wcag2aa cho violations rỗng; thêm best-practice cho đúng [tabindex]; không lọc tag cũng cho [tabindex]."
- id: e8
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và suy luận về phạm vi của lint JSX (chưa chạy lint trên code mẫu), cách kiểm pipeline bằng nhánh đưa lỗi trở lại, chi phí test bàn phím và cách tách báo cáo best-practice với WCAG.
- id: e9
  loai: nguon
  url: https://playwright.dev/docs/api/class-locatorassertions
  ghi-chu: "Mục toBeFocused của LocatorAssertions nói assertion bảo đảm Locator trỏ tới phần tử DOM đang có focus."
- id: e10
  loai: nguon
  url: https://eslint.org/docs/latest/use/configure/rules
  ghi-chu: "Trang Configure Rules của ESLint nói comment cấu hình có thể kèm mô tả sau hai dấu gạch trở lên (ví dụ eslint-disable-next-line no-console -- lý do), và khuyên tắt rule inline chỉ khi có lý do rõ ràng, không phải cách mặc định để xử lý lỗi lint."
:::
