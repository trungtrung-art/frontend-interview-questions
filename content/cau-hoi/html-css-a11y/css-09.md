---
id: css-09
mang: html-css-a11y
tang: sau
tags: [focus-visible, focus-not-obscured, contrast, keyboard, wcag]
lien-quan: [css-08, css-10, react-27]
cap-nhat: 2026-12-14
---

:::vi
# Người dùng bàn phím mất dấu focus, header dính và banner cookie che phần tử đang focus: sửa theo WCAG 2.2 AA
## Tình huống
Đề bài: trang danh sách sản phẩm của một cửa hàng phải đạt WCAG 2.2 AA. Người dùng chỉ dùng bàn phím báo ba vấn đề:

- Tab xuống vài lần là không còn biết focus đang ở đâu.
- Khi Shift+Tab ngược lên, link đang focus nằm khuất hẳn dưới header `position: sticky` cao 80px {e9}.
- Ở cuối trang, banner cookie `position: fixed` che kín các link ở chân trang.

Ngoài ra nút "Bỏ lọc" dùng chữ màu `#A0A0A0` trên nền trắng. Một dev đề xuất: thêm `:focus { outline: 2px solid blue }` và tăng `z-index` của nội dung trang để nó nằm trên header.
## Câu hỏi
Bạn khoanh vùng và sửa từng vấn đề thế nào, mỗi vấn đề chạm tiêu chí WCAG nào, và vì sao đề xuất trên chưa đúng?
## Sơ đồ
Kiểm một phần tử đang focus theo ba câu hỏi, mỗi câu ứng với một tiêu chí {e2} {e3} {e6}:

```mermaid
flowchart TD
  F["Phần tử nhận focus bằng bàn phím"] --> V{"Thấy được chỉ báo focus?"}
  V -->|"Không: reset outline none"| F1["Lỗi 2.4.7 Focus Visible"]
  V -->|"Có"| O{"Bị header dính hoặc banner che kín?"}
  O -->|"Có"| F2["Lỗi 2.4.11 Focus Not Obscured"]
  O -->|"Không"| C{"Chỉ báo đạt 3:1 với màu kề bên?"}
  C -->|"Không"| F3["Rủi ro 1.4.11 Non-text Contrast"]
  C -->|"Có"| OK["Đạt"]
```

`scroll-padding` thu nhỏ vùng hiển thị tối ưu của khung cuộn, nên trình duyệt cuộn phần tử vào phần không bị che {e5}:

```mermaid
flowchart TD
  H["Header dính: scroll-padding-top"] --- VP["Vùng hiển thị tối ưu"]
  VP --- B["Banner cookie: scroll-padding-bottom"]
  T["Tab tới link"] --> S["Trình duyệt cuộn link vào vùng hiển thị tối ưu"]
  S --> VP
```
## Cách xử lý
**1. Đo.**
- Rút chuột, chỉ dùng bàn phím đi hết trang. Trong Console của Chrome DevTools, tạo một Live Expression `document.activeElement` để thấy giá trị cập nhật theo thời gian thực, nhờ đó biết focus đang ở đâu khi không nhìn thấy viền {e7}.
- Chạy axe với rule `color-contrast`, rule kiểm contrast giữa màu chữ và màu nền theo ngưỡng tối thiểu mức AA của WCAG 2 {e12}.
- Với chỉ báo focus và viền control, đo contrast bằng công cụ chọn màu vì đó không phải chữ; đây là cách làm theo kinh nghiệm {e10}.

**2. Khoanh vùng.**
- CSS reset có `*:focus { outline: none }`. 2.4.7 đòi mọi giao diện thao tác được bằng bàn phím phải có chế độ mà [[Focus indicator]] nhìn thấy được {e2}.
- Header dính và banner cookie: 2.4.11 (AA) đòi phần tử nhận focus bằng bàn phím không bị nội dung do tác giả tạo ra che hoàn toàn {e3}. Tài liệu Understanding nêu đích danh footer dính, header dính và dialog không modal là loại nội dung hay che phần tử đang focus, và banner cookie dạng dính sẽ trượt tiêu chí nếu che hoàn toàn phần tử đang focus {e3}.
- Nút "Bỏ lọc": chữ thường cần contrast tối thiểu 4.5:1 theo 1.4.3 {e6}. Tính theo công thức [[Contrast ratio]] của WCAG, `#A0A0A0` trên nền trắng chỉ khoảng 2.61:1 {e11}.

**3. Sửa.**

```css
/* Bỏ outline: none trong reset, style lại bằng :focus-visible */
:focus-visible {
  outline: 3px solid var(--color-focus);
  outline-offset: 2px;
}
html {
  scroll-padding-top: 88px;     /* chiều cao header dính cộng khoảng thở */
  scroll-padding-bottom: 120px; /* chừa chỗ cho banner cookie */
}
.filter-reset { color: var(--color-text-muted); } /* token đã kiểm contrast */
```

- **Chỉ báo focus:** style `:focus-visible` thay vì xóa viền. Pseudo-class này khớp khi phần tử đang focus và trình duyệt dùng heuristic để quyết định nên làm focus hiện rõ {e1}. MDN nói style focus luôn cần khi người dùng điều hướng bằng bàn phím hay khi focus do script quản lý, và xóa style focus làm điều hướng bàn phím không dùng được với người nhìn thấy màn hình {e1}.
- **Header và banner:** `scroll-padding` tạo phần lõm trong khung cuộn để chừa chỗ cho thứ có thể che nội dung, như thanh công cụ dạng fixed {e5}. Đây chính là kỹ thuật C43 mà Understanding 2.4.11 xếp vào nhóm đủ để đạt tiêu chí {e3}. Ví dụ của C43 là đúng một banner fixed ở đáy màn hình che link ở chân trang {e4}. Với banner cookie còn có cách thứ hai: làm nó thành modal để người dùng phải đóng trước khi đi tiếp {e3}.
- **Màu chữ:** lấy màu từ token đã kiểm contrast, ví dụ `#767676` trên nền trắng tính ra khoảng 4.54:1, vừa qua ngưỡng 4.5:1 {e11}.

**4. Kiểm lại.** Tab hết trang theo cả hai chiều: luôn thấy viền focus, không phần tử nào khuất hoàn toàn dưới header hay banner {e3}. axe không còn báo `color-contrast` {e12}. Kiểm viền focus đạt 3:1 với màu kề bên trên mọi nền mà nó xuất hiện, kể cả theme tối, vì 1.4.11 áp cho thông tin nhìn thấy cần để nhận ra trạng thái của control {e6}.
## Bẫy: cách sửa hiển nhiên mà sai
**Dùng `:focus` để thêm viền.** Cách này làm viền hiện cả khi người dùng click chuột vào nút, và nhiều đội sẽ quay lại xóa viền vì thấy xấu. MDN mô tả đúng lịch sử này: style focus ban đầu dựa trên `:focus` nên mọi link và nút đều có viền khi focus, nhiều người thấy xấu, và trình duyệt chuyển sang dùng heuristic để chỉ hiện chỉ báo khi có ích {e1}. Style `:focus-visible` đi theo đúng heuristic đó {e1}.

**Tăng `z-index` để nội dung đè lên header.** Cách này không đưa phần tử đang focus ra khỏi vùng bị che, chỉ làm nội dung trang vẽ đè lên header khi cuộn, và header mất tác dụng. Thứ cần đổi là vị trí cuộn, không phải thứ tự xếp lớp; đây là nhận định kinh nghiệm {e10}. `scroll-padding` giải đúng chỗ đó {e5}.
## Đánh đổi
- **`scroll-padding` cố định theo pixel:** header đổi chiều cao theo breakpoint hay khi banner có nhiều dòng thì giá trị cố định sẽ sai. Dùng custom property cập nhật theo chiều cao thật, hoặc đặt theo từng breakpoint; đây là nhận định kinh nghiệm {e10}.
- **Banner cookie dạng modal** đạt 2.4.11 nhưng chặn người dùng ngay khi vào trang {e3}. Chọn modal hay scroll-padding là quyết định sản phẩm, không chỉ là chuyện kỹ thuật; đây là nhận định kinh nghiệm {e10}.
- **Khi nào không tự vẽ viền focus:** nếu viền mặc định của trình duyệt đã đủ rõ trên mọi nền, giữ nguyên là rẻ nhất. Tự vẽ thì phải tự kiểm contrast của viền trên từng nền; đây là nhận định kinh nghiệm {e10}.
- **Không ép thứ tự bằng `tabindex` dương:** widget có nhiều nút con như nhóm chip lọc thì dùng [[Roving tabindex]] của APG: phần tử đang được chọn có `tabindex="0"`, các phần tử khác `tabindex="-1"`, phím mũi tên di chuyển bên trong {e8}. Cái giá là phải tự viết xử lý phím.
## Câu đào sâu
- **Phần tử bị header che mất một nửa thì có vi phạm 2.4.11 không?** Không, ở mức AA. Tài liệu Understanding nói tiêu chí AA này cho phép phần tử nhận focus bị nội dung khác che một phần, vì thiết kế responsive ngày nay phức tạp {e3}. Mức AAA thì khác: 2.4.12 đòi không phần nào của phần tử nhận focus bị che {e6}.
- **Viền focus cần contrast bao nhiêu?** Theo 1.4.11 (AA), thông tin nhìn thấy cần để nhận ra control và trạng thái của nó phải đạt tối thiểu 3:1 với màu kề bên {e6}. 2.4.13 Focus Appearance ở mức AAA còn đòi vùng chỉ báo ít nhất bằng một đường viền dày 2 CSS pixel quanh control và đạt 3:1 giữa trạng thái có focus và không focus {e6}.
- **Chữ lớn hay nút bị vô hiệu thì sao?** Chữ lớn, tức từ 18 point hoặc 14 point đậm, chỉ cần 3:1 {e6}. Chữ thuộc control đang không hoạt động được miễn yêu cầu contrast {e6}. Nhưng "Bỏ lọc" là nút đang dùng được, nên không được miễn.
- **Banner cookie do người dùng tự mở ra, ví dụ menu thả xuống, che focus thì có tính không?** Understanding nói nội dung do người dùng mở có thể che phần tử nhận focus, và nếu người dùng làm lộ lại được phần tử đó mà không phải chuyển focus thì không tính là bị che {e3}. Banner cookie thì tự hiện khi vào trang, nên không thuộc ngoại lệ này {e3}.
- **Trang có hàng trăm phần tử focus được, Tab rất mệt thì sao?** Dùng roving tabindex cho các widget phức hợp để mỗi widget chỉ là một điểm dừng Tab {e8}. Bàn phím vẫn phải làm được mọi chức năng theo 2.1.1 {e6}.
## Trả lời mẫu 60 giây
Có ba lỗi riêng. Reset có outline none làm mất chỉ báo focus, vi phạm 2.4.7 {e2}. Header dính và banner cookie che kín phần tử đang focus, vi phạm 2.4.11 {e3}. Chữ xám A0A0A0 trên nền trắng chỉ khoảng 2.6:1, dưới ngưỡng 4.5:1 {e11}. Tôi đo bằng bàn phím, một Live Expression theo dõi document.activeElement, và axe cho contrast {e7}. Tôi style focus-visible thay vì focus, vì trình duyệt tự quyết khi nào nên hiện viền {e1}. Header và banner dùng scroll-padding, đúng kỹ thuật C43 mà W3C xếp là đủ {e3}. Tăng z-index không giúp, vì vấn đề là vị trí cuộn chứ không phải thứ tự lớp {e10}. Đánh đổi là scroll-padding cố định dễ sai khi header đổi chiều cao, và viền focus phải đạt 3:1 trên cả theme tối {e6}.
:::

:::en
# Keyboard users lose track of focus, and a sticky header and cookie banner hide the focused element: fixing it for WCAG 2.2 AA
## Scenario
Problem statement: a store's product listing page must meet WCAG 2.2 AA. Keyboard-only users report three problems:

- After a few Tab presses they no longer know where focus is.
- When they Shift+Tab back up, the focused link sits completely under an 80px `position: sticky` header {e9}.
- At the bottom of the page, a `position: fixed` cookie banner fully covers the footer links.

Also, the "Clear filters" button uses `#A0A0A0` text on a white background. A developer proposes adding `:focus { outline: 2px solid blue }` and raising the `z-index` of the page content so it sits above the header.
## Question
How would you narrow down and fix each problem, which WCAG criterion does each one touch, and why is that proposal not right?
## Diagram
Check a focused element with three questions, one per criterion {e2} {e3} {e6}:

```mermaid
flowchart TD
  F["Element receives keyboard focus"] --> V{"Is a focus indicator visible?"}
  V -->|"No: reset has outline none"| F1["Fails 2.4.7 Focus Visible"]
  V -->|"Yes"| O{"Fully covered by sticky header or banner?"}
  O -->|"Yes"| F2["Fails 2.4.11 Focus Not Obscured"]
  O -->|"No"| C{"Indicator 3:1 against adjacent colors?"}
  C -->|"No"| F3["Risk under 1.4.11 Non-text Contrast"]
  C -->|"Yes"| OK["Passes"]
```

`scroll-padding` shrinks the scrollport's optimal viewing region, so the browser scrolls the element into the uncovered part {e5}:

```mermaid
flowchart TD
  H["Sticky header: scroll-padding-top"] --- VP["Optimal viewing region"]
  VP --- B["Cookie banner: scroll-padding-bottom"]
  T["Tab to a link"] --> S["Browser scrolls the link into the optimal viewing region"]
  S --> VP
```
## How to approach it
**1. Measure.**
- Unplug the mouse and go through the page with the keyboard only. In the Chrome DevTools Console, create a Live Expression for `document.activeElement` to watch its value update in real time, so you know where focus is when no outline is visible {e7}.
- Run axe with the `color-contrast` rule, which checks foreground and background contrast against the WCAG 2 AA minimum thresholds {e12}.
- For focus indicators and control borders, measure contrast with a color picker since they are not text; this is an experience-based practice {e10}.

**2. Narrow it down.**
- The CSS reset has `*:focus { outline: none }`. 2.4.7 requires any keyboard-operable interface to have a mode where the keyboard [[Focus indicator]] is visible {e2}.
- Sticky header and cookie banner: 2.4.11 (AA) requires that a component receiving keyboard focus is not entirely hidden by author-created content {e3}. The Understanding document names sticky footers, sticky headers and non-modal dialogs as typical content that overlaps focused items, and says a sticky cookie banner fails the criterion if it entirely obscures a component receiving focus {e3}.
- The "Clear filters" button: normal text needs at least 4.5:1 contrast under 1.4.3 {e6}. Computed with the WCAG [[Contrast ratio]] formula, `#A0A0A0` on white is only about 2.61:1 {e11}.

**3. Fix it.**

```css
/* Remove outline: none from the reset, restyle with :focus-visible */
:focus-visible {
  outline: 3px solid var(--color-focus);
  outline-offset: 2px;
}
html {
  scroll-padding-top: 88px;     /* sticky header height plus breathing room */
  scroll-padding-bottom: 120px; /* room for the cookie banner */
}
.filter-reset { color: var(--color-text-muted); } /* contrast-checked token */
```

- **Focus indicator:** style `:focus-visible` instead of removing the outline. This pseudo-class matches when the element has focus and the browser decides through heuristics that focus should be made evident {e1}. MDN says focus styles are always required when users navigate with the keyboard or when focus is managed by script, and removing focus styles makes keyboard navigation inaccessible for sighted users {e1}.
- **Header and banner:** `scroll-padding` creates insets in the scrollport to make room for things that might obscure content, such as fixed-positioned toolbars {e5}. This is technique C43, which Understanding 2.4.11 lists as sufficient for the criterion {e3}. C43's own example is exactly a fixed banner at the bottom of the screen covering a footer link {e4}. For the cookie banner there is a second option: make it modal so the user has to dismiss it before moving on {e3}.
- **Text color:** take the color from a contrast-checked token, for example `#767676` on white computes to about 4.54:1, just above the 4.5:1 threshold {e11}.

**4. Verify.** Tab through the whole page in both directions: the focus outline is always visible, and no element is fully hidden under the header or banner {e3}. axe no longer reports `color-contrast` {e12}. Check that the focus outline reaches 3:1 against adjacent colors on every background it appears on, dark theme included, because 1.4.11 covers the visual information needed to identify a control's state {e6}.
## Trap: the obvious fix that is wrong
**Using `:focus` to add the outline.** This shows the outline even when the user clicks a button with the mouse, and many teams then remove the outline again because it looks ugly. MDN describes exactly this history: focus styles were originally based on `:focus`, so every link and button got a ring when focused, many found it ugly, and browsers moved to heuristics that show the indicator only when it helps {e1}. Styling `:focus-visible` follows those same heuristics {e1}.

**Raising `z-index` so content draws over the header.** This does not move the focused element out of the covered area; it just makes page content paint over the header while scrolling, and the header stops doing its job. What needs to change is the scroll position, not the stacking order; this is an experience-based observation {e10}. `scroll-padding` fixes exactly that {e5}.
## Trade-offs
- **A fixed pixel `scroll-padding`:** if the header changes height across breakpoints or the banner wraps to several lines, a fixed value goes wrong. Use a custom property updated with the real height, or set it per breakpoint; this is an experience-based observation {e10}.
- **A modal cookie banner** passes 2.4.11 but blocks users as soon as they land on the page {e3}. Choosing modal or scroll-padding is a product decision, not just a technical one; this is an experience-based observation {e10}.
- **When not to draw your own focus outline:** if the browser's default ring is already clear on every background, keeping it is cheapest. Drawing your own means checking its contrast on each background yourself; this is an experience-based observation {e10}.
- **Do not force order with positive `tabindex`:** for widgets with many child controls, such as a group of filter chips, use APG's [[Roving tabindex]]: the active element has `tabindex="0"`, the others `tabindex="-1"`, and arrow keys move inside {e8}. The cost is writing the key handling yourself.
## Follow-up questions
- **Does an element half-hidden by the header fail 2.4.11?** Not at AA. The Understanding document says this AA criterion allows the focused component to be partially obscured by other content, given how complex responsive designs are today {e3}. AAA is different: 2.4.12 requires that no part of the focused component is hidden {e6}.
- **How much contrast does the focus outline need?** Under 1.4.11 (AA), visual information required to identify components and their states needs at least 3:1 against adjacent colors {e6}. 2.4.13 Focus Appearance at AAA also requires the indicator area to be at least as large as a 2 CSS pixel thick perimeter of the control, with 3:1 between focused and unfocused states {e6}.
- **What about large text or disabled buttons?** Large text, meaning at least 18 point or 14 point bold, only needs 3:1 {e6}. Text that is part of an inactive control has no contrast requirement {e6}. But "Clear filters" is an active button, so it is not exempt.
- **If content the user opened, like a dropdown, covers focus, does it count?** Understanding says content opened by the user may obscure the focused component, and if the user can reveal it without moving keyboard focus, it is not considered hidden {e3}. A cookie banner appears on its own when the page loads, so this exception does not apply {e3}.
- **The page has hundreds of focusable elements and tabbing is exhausting?** Use roving tabindex for composite widgets so each widget is a single Tab stop {e8}. The keyboard must still be able to reach every function under 2.1.1 {e6}.
## 60-second model answer
There are three separate failures. The reset's outline none removes the focus indicator, failing 2.4.7 {e2}. The sticky header and cookie banner fully cover the focused element, failing 2.4.11 {e3}. The grey A0A0A0 text on white is only about 2.6 to 1, below the 4.5 to 1 threshold {e11}. I measure with the keyboard, a Live Expression watching document.activeElement, and axe for contrast {e7}. I style focus-visible rather than focus, because the browser decides when the ring should show {e1}. The header and banner get scroll-padding, which is technique C43 that W3C lists as sufficient {e3}. Raising z-index does not help, because the problem is the scroll position, not the stacking order {e10}. The trade-off is that a fixed scroll-padding breaks when the header height changes, and the focus ring must reach 3 to 1 in dark theme too {e6}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/:focus-visible
  ghi-chu: MDN focus-visible nói pseudo-class này áp khi phần tử khớp focus và trình duyệt quyết định bằng heuristic rằng focus nên hiện rõ; style focus luôn cần khi điều hướng bằng bàn phím hoặc focus do script quản lý; xóa style focus làm điều hướng bàn phím không dùng được với người nhìn thấy; phần focus vs focus-visible kể việc style dựa trên focus làm mọi link và nút có viền, nhiều người thấy xấu, nên trình duyệt chuyển sang heuristic.
- id: e2
  loai: nguon
  url: https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html
  ghi-chu: Understanding 2.4.7 Focus Visible, mọi giao diện thao tác bằng bàn phím có chế độ mà chỉ báo focus bàn phím nhìn thấy được.
- id: e3
  loai: nguon
  url: https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html
  ghi-chu: Understanding 2.4.11 Focus Not Obscured (Minimum), phần tử nhận focus không bị nội dung tác giả tạo che hoàn toàn; tiêu chí AA cho phép bị che một phần; nội dung hay che gồm footer dính, header dính, dialog không modal; banner cookie dạng dính trượt nếu che hoàn toàn, cách đạt là làm modal hoặc dùng scroll padding; nội dung do người dùng mở mà người dùng làm lộ lại được phần tử không cần chuyển focus thì không tính; kỹ thuật đủ C43 dùng scroll-padding.
- id: e4
  loai: nguon
  url: https://www.w3.org/WAI/WCAG22/Techniques/css/C43
  ghi-chu: Kỹ thuật C43 Using CSS scroll-padding to un-obscure content, ví dụ banner fixed ở đáy màn hình che link ở footer, dùng padding và scroll-padding để link cuộn vào tầm nhìn khi focus bằng bàn phím.
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/scroll-padding
  ghi-chu: MDN scroll-padding nói thuộc tính định nghĩa vùng hiển thị tối ưu (optimal viewing region) của khung cuộn, tạo phần lõm để chừa chỗ cho thứ có thể che nội dung như thanh công cụ hay sidebar dạng fixed.
- id: e6
  loai: nguon
  url: https://www.w3.org/TR/WCAG22/
  ghi-chu: "WCAG 2.2: 1.4.3 chữ tối thiểu 4.5:1, chữ lớn 3:1, chữ lớn là từ 18 point hoặc 14 point đậm, chữ thuộc control không hoạt động được miễn; công thức tỷ lệ contrast (L1 + 0.05) / (L2 + 0.05); 1.4.11 thành phần giao diện và thông tin nhìn thấy cần để nhận ra control và trạng thái đạt 3:1 với màu kề bên; 2.1.1 mọi chức năng thao tác được bằng bàn phím; 2.4.12 (AAA) không phần nào của phần tử nhận focus bị che; 2.4.13 Focus Appearance (AAA) vùng chỉ báo tối thiểu bằng viền dày 2 CSS pixel, 3:1 giữa trạng thái focus và không focus."
- id: e7
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/console/live-expressions
  ghi-chu: Tài liệu Chrome DevTools về Live Expressions, theo dõi giá trị biểu thức JavaScript theo thời gian thực trong Console, thay vì gõ lại cùng biểu thức nhiều lần.
- id: e8
  loai: nguon
  url: https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/
  ghi-chu: APG Developing a Keyboard Interface, chiến lược roving tabindex trong widget phức hợp, phần tử nằm trong thứ tự Tab có tabindex 0, các phần tử focus được khác trong widget có tabindex -1.
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về đo contrast của viền bằng công cụ chọn màu, vì sao z-index không giải được việc bị che, giới hạn của scroll-padding cố định, cân nhắc banner modal, và khi nào giữ viền mặc định. Chưa kiểm trên trang thật.
- id: e11
  loai: chua-kiem
  ghi-chu: Tỷ lệ 2.61:1 của A0A0A0 và 4.54:1 của 767676 trên nền trắng do người viết tự tính trong Node bằng công thức relative luminance và tỷ lệ contrast của WCAG (nguồn công thức ở e6), chưa đối chiếu bằng công cụ đo contrast.
- id: e12
  loai: nguon
  url: https://github.com/dequelabs/axe-core/blob/develop/doc/rule-descriptions.md
  ghi-chu: Danh sách rule của axe-core, color-contrast kiểm contrast giữa màu chữ và màu nền theo ngưỡng tối thiểu mức AA của WCAG 2.
:::
