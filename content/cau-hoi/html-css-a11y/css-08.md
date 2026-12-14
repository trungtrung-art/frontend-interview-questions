---
id: css-08
mang: html-css-a11y
tang: sau
tags: [accessible-name, aria, wcag, label-in-name, component-library]
lien-quan: [css-09, css-10, react-27]
cap-nhat: 2026-12-14
---

:::vi
# Thư viện component bị audit báo hàng chục lỗi Name, Role, Value: sửa accessible name và biết khi nào không dùng ARIA
## Tình huống
Đề bài: công ty có thư viện component nội bộ dùng chung cho nhiều sản phẩm. Hợp đồng với khách hàng đòi đạt WCAG 2.2 mức AA. Đợt audit bên ngoài trả về 42 lỗi, phần lớn thuộc 4.1.2 Name, Role, Value và 2.5.3 Label in Name {e10}. Ba component bị nêu nhiều nhất:

- `IconButton` chỉ chứa một SVG, không có chữ.
- `Select` tự làm bằng `<div role="listbox">`: không nhận phím mũi tên, không có tên.
- Nút hiện chữ "Lưu" nhưng có `aria-label="Lưu thay đổi hồ sơ người dùng"`.

Một dev đề xuất "rải `aria-label` cho mọi component, thêm `role` cho chắc" rồi đóng ticket.
## Câu hỏi
Trình duyệt tính accessible name thế nào, bạn sửa ba component này ra sao, và vì sao "thêm ARIA cho chắc" thường làm tình hình tệ hơn?
## Sơ đồ
Thứ tự tính tên rút gọn theo spec Accessible Name and Description Computation 1.2: bước nào cho ra tên thì dừng ở đó {e1}:

```mermaid
flowchart TD
  E["Phần tử cần tên"] --> H{"Bị ẩn và không được aria-labelledby trỏ tới?"}
  H -->|"Có"| EMPTY["Không lấy tên"]
  H -->|"Không"| LB{"Có aria-labelledby hợp lệ?"}
  LB -->|"Có"| N1["Ghép chữ các phần tử được trỏ tới"]
  LB -->|"Không"| AL{"Có aria-label không rỗng?"}
  AL -->|"Có"| N2["Dùng aria-label"]
  AL -->|"Không"| NAT{"Có nhãn gốc: label, alt?"}
  NAT -->|"Có"| N3["Dùng nhãn gốc"]
  NAT -->|"Không"| CT{"Role cho phép lấy tên từ nội dung?"}
  CT -->|"Có"| N4["Chữ bên trong phần tử"]
  CT -->|"Không"| T{"Có title?"}
  T -->|"Có"| N5["Dùng title"]
  T -->|"Không"| NONE["Không có tên"]
```

Quyết định có dùng ARIA hay không, theo luật đầu tiên của ARIA {e2}:

```mermaid
flowchart LR
  Q{"HTML có phần tử gốc với ngữ nghĩa và hành vi cần?"} -->|"Có"| NATIVE["Dùng phần tử gốc: button, select, input"]
  Q -->|"Không"| APG["Theo pattern APG, tự viết đủ bàn phím"]
  APG --> TEST["Kiểm bằng bàn phím và trình đọc màn hình"]
```
## Cách xử lý
**1. Đo.** Chạy axe trên Storybook của thư viện, mỗi story một trang, để có danh sách lỗi theo rule như `button-name` và `aria-input-field-name` {e11}. axe-core có rule `button-name` kiểm nút có chữ phân biệt được, và `aria-input-field-name` kiểm mỗi ô nhập ARIA có [[Accessible name]] {e9}. Rồi kiểm tay từng control trong tab Accessibility của Chrome DevTools, nơi xem được [[Accessibility tree]], thuộc tính ARIA và các thuộc tính trợ năng đã tính như tên và role {e8}.

**2. Khoanh vùng.**
- `IconButton`: không có chữ, không có `aria-label`, nên đi hết các bước của thuật toán mà không ra tên {e1}. 4.1.2 đòi tên và role của mọi thành phần giao diện xác định được bằng chương trình {e5}.
- `Select`: role là một lời hứa. APG viết rằng khác với phần tử input của HTML, role ARIA không khiến trình duyệt cấp hành vi bàn phím hay style {e3}. Pattern Listbox của APG đòi phím Down Arrow chuyển focus sang option kế tiếp, và component này không làm {e6}.
- Nút "Lưu": `aria-label` đứng trước nội dung trong thứ tự tính, nên tên là chuỗi dài, còn chữ "Lưu" bị bỏ qua {e1}. 2.5.3 đòi tên của thành phần có nhãn chữ phải chứa chữ nhìn thấy, và khuyên chữ đó đứng đầu tên {e4}.

**3. Sửa.**

```html
<!-- IconButton: tên từ chữ ẩn bằng CSS, SVG bị loại khỏi cây trợ năng -->
<button type="button">
  <svg aria-hidden="true" focusable="false">…</svg>
  <span class="visually-hidden">Xóa</span>
</button>

<!-- Select: dùng phần tử gốc trước khi tự làm -->
<label for="tinh">Tỉnh</label>
<select id="tinh">…</select>

<!-- Nút Lưu: chữ nhìn thấy là tên, ngữ cảnh thêm đưa vào mô tả -->
<button type="submit" aria-describedby="luu-mo-ta">Lưu</button>
<p id="luu-mo-ta" class="visually-hidden">Lưu thay đổi hồ sơ người dùng</p>
```

- `IconButton`: SVG có `aria-hidden="true"` là phần tử ẩn, nên không góp chữ vào tên {e1}. Span visually-hidden chỉ bị giấu khỏi mắt bằng CSS, không phải ẩn theo nghĩa của thuật toán, nên chữ của nó được lấy làm tên qua bước tên từ nội dung {e1}.
- `Select`: theo luật đầu tiên của ARIA, có phần tử HTML gốc với ngữ nghĩa và hành vi cần thì dùng nó, thay vì dùng lại phần tử khác rồi thêm role, state, property {e2}. Chỉ tự làm khi `<select>` không đáp ứng yêu cầu, và khi đó làm đúng pattern Listbox hoặc Combobox của APG, gồm cả phần bàn phím {e6}.
- Nút "Lưu": bỏ `aria-label` để chữ nhìn thấy làm tên {e4}. Ngữ cảnh thêm đi qua `aria-describedby`, là mô tả chứ không phải tên {e1}.

**4. Kiểm lại.** Chạy lại axe trên Storybook: hết `button-name` và `aria-input-field-name` {e9}. Tab Accessibility hiện đúng role và tên của từng control {e8}. Thử phần mềm điều khiển bằng giọng nói: 2.5.3 tồn tại để người dùng nhập bằng giọng nói gọi được control bằng chính chữ họ nhìn thấy, nên nói "bấm Lưu" phải trúng nút {e4}. Đưa axe vào CI của thư viện để lỗi không quay lại; câu `css-10` đi sâu phần này.
## Bẫy: cách sửa hiển nhiên mà sai
**Rải `aria-label` và `role` cho chắc.** `aria-label` đè lên chữ bên trong trong thứ tự tính tên {e1}. Nên trên nút đã có chữ, nó vừa thừa, vừa dễ lệch với chữ nhìn thấy và vi phạm 2.5.3 như nút "Lưu" {e4}. Thêm `role="listbox"` cho `div` cũng không cho nó phím mũi tên, vì role không kéo theo hành vi bàn phím {e3}. APG tóm lại bằng câu "No ARIA is better than Bad ARIA" {e3}. Dữ liệu WebAIM Million 2026 khớp với cảnh báo này: trang chủ có ARIA trung bình 59,1 lỗi phát hiện được, trang không có ARIA là 42 {e7}. Đó là tương quan, không chứng minh ARIA gây lỗi.

**Đặt `aria-hidden="true"` lên cả vùng chứa nút để "ẩn bớt".** Một trong các luật dùng ARIA là không đặt `role="presentation"` hay `aria-hidden="true"` lên phần tử focus được {e2}. Nút vẫn nhận Tab nhưng trình đọc màn hình không biết nó là gì.
## Đánh đổi
- **Khi nào buộc phải tự làm và dùng ARIA:** widget mà HTML không có sẵn (tabs, tree, combobox có gợi ý), hoặc yêu cầu mà `<select>` gốc không đáp ứng. Cái giá là tự viết toàn bộ bàn phím theo APG và kiểm trên nhiều tổ hợp trình đọc màn hình {e6}. Đánh giá việc nào đáng tự làm là nhận định kinh nghiệm {e11}.
- **`aria-labelledby` hay `aria-label`:** `aria-labelledby` trỏ vào chữ có sẵn trên trang, nên đổi theo khi trang được dịch và luôn khớp chữ nhìn thấy; `aria-label` là chuỗi riêng, dễ bị sót khi dịch. Đây là nhận định kinh nghiệm {e11}.
- **`title` làm tên chính:** spec chỉ dùng thuộc tính tooltip khi các bước trước không cho ra tên {e1}. Tooltip `title` thường không hiện với người dùng bàn phím hay màn hình cảm ứng, nên không nên dựa vào nó; đây là nhận định kinh nghiệm {e11}.
- **Đạt AA không có nghĩa là dùng tốt:** đạt AA là thỏa mọi tiêu chí mức A và AA {e12}. Checklist không đo được nhãn có dễ hiểu không, nên kiểm với người dùng thật khi có thể; đây là nhận định kinh nghiệm {e11}.
## Câu đào sâu
- **Có cả `aria-labelledby` và `aria-label` thì cái nào thắng?** `aria-labelledby` thắng, vì nó là bước đứng trước `aria-label` trong thuật toán {e1}. Nó còn lấy được chữ của phần tử đang bị ẩn: khi phần tử được `aria-labelledby` trỏ tới bị ẩn, trình duyệt vẫn phải lấy toàn bộ cây con của nó vào tên {e1}.
- **Đặt `aria-label` lên một `div` thường có tác dụng không?** Không nên. `div` có role `generic`, và WAI-ARIA 1.2 xếp `generic` vào nhóm role không được đặt tên (Name prohibited) {e13}. Tên dành cho control, landmark và các role được phép đặt tên.
- **Muốn vô hiệu cả một vùng có nút bên trong thì làm sao, nếu không được dùng `aria-hidden`?** Dùng thuộc tính `inert`: phần tử inert cùng con của nó bị loại khỏi tab order và cây trợ năng {e14}. MDN lưu ý không có dấu hiệu nhìn thấy nào cho biết vùng nào đang inert, nên phải tự làm mờ hoặc phủ vùng đó {e14}.
- **axe có bắt được lỗi 2.5.3 không?** Có một phần. axe-core có rule `label-content-name-mismatch` gắn tag `wcag253`, kiểm phần tử lấy nhãn từ nội dung phải có chữ nhìn thấy trong tên, và loại kết quả của nó gồm cả "needs review" {e9}. Những kết quả không chắc chắn, axe trả về nhóm `incomplete` để người kiểm tay {e15}.
- **Lỗi phổ biến nhất trên web là gì, có liên quan tên không?** WebAIM Million 2026 thấy 95,9% trang chủ có lỗi WCAG 2 phát hiện tự động được {e7}. Trong các lỗi hay gặp nhất có thiếu label form (51% trang), link rỗng (46,3%) và nút rỗng (30,6%), đều là lỗi thiếu tên {e7}.
## Trả lời mẫu 60 giây
Trình duyệt tính tên theo thứ tự: aria-labelledby, rồi aria-label, rồi nhãn gốc như label hay alt, rồi chữ bên trong, cuối cùng là title {e1}. Tôi đo bằng axe trên Storybook rồi kiểm tay trong tab Accessibility của DevTools {e8}. IconButton cần chữ ẩn bằng CSS và SVG gắn aria-hidden. Select tự làm thì quay về select gốc, vì luật đầu tiên của ARIA là dùng phần tử HTML có sẵn hành vi {e2}. Role chỉ là lời hứa, không tự có bàn phím {e3}. Nút Lưu bỏ aria-label để tên chứa chữ nhìn thấy, đúng 2.5.3, ngữ cảnh thêm đưa vào aria-describedby {e4}. Rải ARIA cho chắc thường làm tệ hơn, vì aria-label đè chữ nhìn thấy {e1}. Đánh đổi là tự làm widget thì phải theo APG và tự viết đủ bàn phím {e6}.
:::

:::en
# A component library audit reports dozens of Name, Role, Value failures: fixing accessible names and knowing when not to use ARIA
## Scenario
Problem statement: the company has an internal component library shared by several products. The customer contract requires WCAG 2.2 Level AA. An external audit returns 42 failures, mostly under 4.1.2 Name, Role, Value and 2.5.3 Label in Name {e10}. The three components cited most often:

- `IconButton` contains only an SVG, with no text.
- `Select` is hand-built from `<div role="listbox">`: it ignores arrow keys and has no name.
- A button shows the text "Save" but has `aria-label="Save user profile changes"`.

A developer proposes to "sprinkle `aria-label` on every component and add `role` to be safe" and close the ticket.
## Question
How does the browser compute the accessible name, how would you fix these three components, and why does "adding ARIA to be safe" often make things worse?
## Diagram
The name computation order, simplified from the Accessible Name and Description Computation 1.2 spec: the first step that yields a name wins {e1}:

```mermaid
flowchart TD
  E["Element that needs a name"] --> H{"Hidden and not referenced by aria-labelledby?"}
  H -->|"Yes"| EMPTY["No name taken"]
  H -->|"No"| LB{"Valid aria-labelledby?"}
  LB -->|"Yes"| N1["Concatenate text of referenced elements"]
  LB -->|"No"| AL{"Non-empty aria-label?"}
  AL -->|"Yes"| N2["Use aria-label"]
  AL -->|"No"| NAT{"Native label: label, alt?"}
  NAT -->|"Yes"| N3["Use the native label"]
  NAT -->|"No"| CT{"Role allows name from content?"}
  CT -->|"Yes"| N4["Text inside the element"]
  CT -->|"No"| T{"Has title?"}
  T -->|"Yes"| N5["Use title"]
  T -->|"No"| NONE["No name"]
```

Deciding whether to use ARIA, following the first rule of ARIA {e2}:

```mermaid
flowchart LR
  Q{"Does HTML have a native element with the semantics and behavior you need?"} -->|"Yes"| NATIVE["Use the native element: button, select, input"]
  Q -->|"No"| APG["Follow the APG pattern, write the full keyboard support"]
  APG --> TEST["Test with keyboard and screen reader"]
```
## How to approach it
**1. Measure.** Run axe against the library's Storybook, one story per page, to get a list of failures by rule such as `button-name` and `aria-input-field-name` {e11}. axe-core's `button-name` rule checks that buttons have discernible text, and `aria-input-field-name` checks that every ARIA input field has an [[Accessible name]] {e9}. Then check each control by hand in the Accessibility tab of Chrome DevTools, where you can see the [[Accessibility tree]], ARIA attributes and computed accessibility properties such as name and role {e8}.

**2. Narrow it down.**
- `IconButton`: no text and no `aria-label`, so it goes through every step of the algorithm without getting a name {e1}. 4.1.2 requires that the name and role of every user interface component can be programmatically determined {e5}.
- `Select`: a role is a promise. APG says that unlike HTML input elements, ARIA roles do not cause browsers to provide keyboard behaviors or styling {e3}. The APG Listbox pattern requires Down Arrow to move focus to the next option, and this component does not do it {e6}.
- The "Save" button: `aria-label` comes before content in the computation order, so the name is the long string and the word "Save" is ignored {e1}. 2.5.3 requires that for components whose labels include text, the name contains the visible text, and recommends that text be at the start of the name {e4}.

**3. Fix it.**

```html
<!-- IconButton: name from CSS-hidden text, SVG removed from the accessibility tree -->
<button type="button">
  <svg aria-hidden="true" focusable="false">…</svg>
  <span class="visually-hidden">Delete</span>
</button>

<!-- Select: use the native element before building your own -->
<label for="province">Province</label>
<select id="province">…</select>

<!-- Save button: visible text is the name, extra context goes into the description -->
<button type="submit" aria-describedby="save-desc">Save</button>
<p id="save-desc" class="visually-hidden">Save user profile changes</p>
```

- `IconButton`: the SVG with `aria-hidden="true"` is a hidden element, so it contributes no text to the name {e1}. The visually-hidden span is only hidden from sight with CSS, not hidden in the algorithm's sense, so its text becomes the name through the name-from-content step {e1}.
- `Select`: by the first rule of ARIA, if a native HTML element has the semantics and behavior you need, use it instead of re-purposing another element and adding a role, state or property {e2}. Only build your own when `<select>` cannot meet the requirement, and then follow the APG Listbox or Combobox pattern exactly, keyboard included {e6}.
- The "Save" button: drop `aria-label` so the visible text becomes the name {e4}. Extra context goes through `aria-describedby`, which is a description, not a name {e1}.

**4. Verify.** Run axe on Storybook again: no more `button-name` or `aria-input-field-name` {e9}. The Accessibility tab shows the right role and name for each control {e8}. Try voice control software: 2.5.3 exists so that speech-input users can activate controls by speaking the visible label, so saying "click Save" must hit the button {e4}. Add axe to the library's CI so the failures do not come back; question `css-10` goes deeper into that.
## Trap: the obvious fix that is wrong
**Sprinkling `aria-label` and `role` to be safe.** `aria-label` overrides the text inside in the name computation order {e1}. So on a button that already has text it is redundant and easily drifts from the visible text, breaking 2.5.3 like the "Save" button {e4}. Adding `role="listbox"` to a `div` does not give it arrow keys either, because a role brings no keyboard behavior {e3}. APG sums it up as "No ARIA is better than Bad ARIA" {e3}. WebAIM Million 2026 data fits this warning: home pages with ARIA had 59.1 detected errors on average, pages without ARIA had 42 {e7}. That is a correlation, not proof that ARIA causes errors.

**Putting `aria-hidden="true"` on a whole container of buttons to "hide some of it".** One of the rules of ARIA use is not to put `role="presentation"` or `aria-hidden="true"` on a focusable element {e2}. The button still receives Tab but the screen reader does not know what it is.
## Trade-offs
- **When you must build your own and use ARIA:** widgets HTML does not provide (tabs, tree, combobox with suggestions), or requirements the native `<select>` cannot meet. The cost is writing all keyboard support per APG yourself and testing on several screen reader combinations {e6}. Judging which cases are worth building is an experience-based call {e11}.
- **`aria-labelledby` or `aria-label`:** `aria-labelledby` points at text already on the page, so it follows when the page is translated and always matches the visible text; `aria-label` is a separate string that is easy to miss in translation. This is an experience-based observation {e11}.
- **`title` as the main name:** the spec only uses the tooltip attribute when earlier steps yield no name {e1}. A `title` tooltip usually does not show for keyboard or touch users, so do not rely on it; this is an experience-based observation {e11}.
- **Meeting AA does not mean usable:** AA conformance means satisfying every Level A and Level AA criterion {e12}. A checklist cannot measure whether labels are understandable, so test with real users when you can; this is an experience-based observation {e11}.
## Follow-up questions
- **With both `aria-labelledby` and `aria-label`, which wins?** `aria-labelledby` wins, because it is the step before `aria-label` in the algorithm {e1}. It can also take text from a hidden element: when the node referenced by `aria-labelledby` is hidden, the browser must still include its whole subtree in the name {e1}.
- **Does `aria-label` on a plain `div` do anything?** You should not rely on it. A `div` has the `generic` role, and WAI-ARIA 1.2 lists `generic` among the roles that cannot be named (Name prohibited) {e13}. Names are for controls, landmarks and roles that allow naming.
- **How do you disable a whole region with buttons inside, if `aria-hidden` is off the table?** Use the `inert` attribute: an inert element and its descendants are removed from the tab order and the accessibility tree {e14}. MDN notes there is no visual sign of which region is inert, so you have to dim or cover it yourself {e14}.
- **Can axe catch 2.5.3 failures?** Partly. axe-core has a `label-content-name-mismatch` rule tagged `wcag253` that checks elements labelled through their content have their visible text in their name, and its issue type includes "needs review" {e9}. Results axe cannot be certain about are returned as `incomplete` for manual review {e15}.
- **What are the most common failures on the web, and do they involve names?** WebAIM Million 2026 found detected WCAG 2 failures on 95.9% of home pages {e7}. Among the most common are missing form labels (51% of pages), empty links (46.3%) and empty buttons (30.6%), all missing-name failures {e7}.
## 60-second model answer
The browser computes the name in order: aria-labelledby, then aria-label, then native labels like label or alt, then the text inside, and finally title {e1}. I measure with axe on Storybook, then check by hand in the DevTools Accessibility tab {e8}. IconButton needs CSS-hidden text and an SVG with aria-hidden. The custom Select goes back to the native select, because the first rule of ARIA is to use the HTML element that already has the behavior {e2}. A role is only a promise and brings no keyboard support {e3}. The Save button drops aria-label so the name contains the visible text, as 2.5.3 requires, and extra context goes into aria-describedby {e4}. Adding ARIA to be safe often makes it worse, because aria-label overrides the visible text {e1}. The trade-off is that a custom widget must follow APG and implement the full keyboard behavior {e6}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://www.w3.org/TR/accname-1.2/
  ghi-chu: Accessible Name and Description Computation 1.2, các bước Hidden Not Referenced, LabelledBy, AriaLabel, Host Language Label (alt, label), Name From Content, Tooltip Attribute theo thứ tự; khi node được aria-labelledby trỏ tới bị ẩn thì vẫn lấy toàn bộ cây con vào tên; aria-describedby dùng để tính mô tả.
- id: e2
  loai: nguon
  url: https://www.w3.org/TR/using-aria/
  ghi-chu: "Using ARIA (Discontinued Draft 24 February 2026), luật đầu tiên: \"If you can use a native HTML element [HTML] or attribute with the semantics and behavior you require already built in, instead of re-purposing an element and adding an ARIA role, state or property to make it accessible, then do so.\" Một luật khác cấm đặt role presentation hoặc aria-hidden true lên phần tử focus được."
- id: e3
  loai: nguon
  url: https://www.w3.org/WAI/ARIA/apg/practices/read-me-first/
  ghi-chu: "APG Read Me First, mục \"No ARIA is better than Bad ARIA\" và \"Principle 1: A role is a promise\": \"Unlike HTML input elements, ARIA roles do not cause browsers to provide keyboard behaviors or styling.\""
- id: e4
  loai: nguon
  url: https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html
  ghi-chu: Understanding 2.5.3 Label in Name, tên của thành phần có nhãn chữ phải chứa chữ được trình bày, best practice là đặt chữ của nhãn ở đầu tên, mục đích là để người dùng nhập bằng giọng nói gọi được control bằng chữ nhìn thấy.
- id: e5
  loai: nguon
  url: https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html
  ghi-chu: Understanding 4.1.2 Name, Role, Value, với mọi thành phần giao diện, tên và role xác định được bằng chương trình.
- id: e6
  loai: nguon
  url: https://www.w3.org/WAI/ARIA/apg/patterns/listbox/
  ghi-chu: "APG Listbox pattern: \"Down Arrow: Moves focus to the next option\", và role listbox hỗ trợ aria-activedescendant thay cho việc di chuyển DOM focus giữa các option."
- id: e7
  loai: nguon
  url: https://webaim.org/projects/million/
  ghi-chu: "WebAIM Million, báo cáo 2026: 95.9% trang chủ có lỗi WCAG 2 phát hiện được; trang có ARIA trung bình 59.1 lỗi, trang không có ARIA 42; lỗi phổ biến gồm Missing form input labels 51%, Empty links 46.3%, Empty buttons 30.6%."
- id: e8
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/accessibility/reference
  ghi-chu: Tài liệu Chrome DevTools nói tab Accessibility là nơi xem cây trợ năng, thuộc tính ARIA và các thuộc tính trợ năng đã tính (Computed Properties) của node DOM.
- id: e9
  loai: nguon
  url: https://github.com/dequelabs/axe-core/blob/develop/doc/rule-descriptions.md
  ghi-chu: "Danh sách rule của axe-core: button-name \"Ensure buttons have discernible text\", aria-input-field-name \"Ensure every ARIA input field has an accessible name\", label-content-name-mismatch gắn tag wcag253 với loại kết quả failure, needs review."
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách chạy axe trên Storybook, khi nào đáng tự làm widget, ưu điểm của aria-labelledby khi dịch, title không hiện với bàn phím và cảm ứng, và giới hạn của checklist. Chưa kiểm trên dự án thật.
- id: e12
  loai: nguon
  url: https://www.w3.org/TR/WCAG22/
  ghi-chu: WCAG 2.2, yêu cầu tuân thủ mức AA là trang thỏa mọi tiêu chí mức A và AA, hoặc có phiên bản thay thế đạt AA.
- id: e13
  loai: nguon
  url: https://www.w3.org/TR/wai-aria-1.2/
  ghi-chu: WAI-ARIA 1.2, mục Roles which cannot be named (Name prohibited) liệt kê generic cùng caption, code, deletion, emphasis và các role khác.
- id: e14
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/inert
  ghi-chu: MDN inert, phần tử inert cùng con của nó bị loại khỏi tab order và cây trợ năng, và mặc định không có dấu hiệu nhìn thấy nào cho biết phần tử có đang inert hay không.
- id: e15
  loai: nguon
  url: https://github.com/dequelabs/axe-core
  ghi-chu: README axe-core nói axe trả về phần tử ở nhóm incomplete khi không chắc chắn và cần người kiểm tay.
:::
