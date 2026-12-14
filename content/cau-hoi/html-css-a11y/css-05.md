---
id: css-05
mang: html-css-a11y
tang: sau
tags: [css, viewport-units, clamp, responsive, wcag, zoom]
lien-quan: [css-04, css-01]
cap-nhat: 2026-12-14
---

:::vi
# Nút "Thanh toán" bị thanh công cụ của trình duyệt di động che lúc mới mở, và tiêu đề không lớn thêm khi zoom: 100vh, svh, dvh và clamp()
## Tình huống
Đề bài: màn hình checkout trên mobile là một khối `height: 100vh`, nút "Thanh toán" nằm ở đáy khối. Trên iOS Safari và Chrome Android, lúc mới mở trang nút bị thanh công cụ của trình duyệt che, phải cuộn một chút mới thấy. Trên desktop, khi người dùng zoom 200% thì nội dung chữ lớn lên nhưng tiêu đề `h1` gần như không đổi; tiêu đề đang dùng `font-size: 4vw` {e5}.
## Câu hỏi
Vì sao `100vh` cao hơn phần nhìn thấy trên mobile, nên thay bằng gì? Vì sao tiêu đề không lớn theo zoom, và viết cỡ chữ "lỏng" theo bề rộng thế nào để vẫn đạt WCAG?
## Sơ đồ
Ba loại viewport theo trạng thái thanh công cụ của trình duyệt {e1}:

```mermaid
stateDiagram-v2
  [*] --> ThanhHien: mở trang
  ThanhHien --> ThanhThu: cuộn xuống
  ThanhThu --> ThanhHien: cuộn lên
  note right of ThanhHien
    Phần nhìn thấy bằng svh
    dvh bằng svh
    vh bằng lvh nên cao hơn phần nhìn thấy
  end note
  note right of ThanhThu
    Phần nhìn thấy bằng lvh
    dvh bằng lvh
    svh thấp hơn, hở một khoảng
  end note
```

Cỡ chữ tính bằng gì thì phản ứng với zoom thế nào {e3} {e6}:

```mermaid
flowchart LR
  Z["Người dùng zoom hoặc tăng cỡ chữ mặc định"] --> V{"font-size tính bằng gì?"}
  V -->|"Chỉ vw"| BAD["Không phóng theo zoom: rủi ro trượt 1.4.4"]
  V -->|"rem"| OK1["Theo cỡ chữ người dùng chọn"]
  V -->|"clamp: min và max bằng rem, max từ 2 lần min"| OK2["Lỏng theo bề rộng mà vẫn phóng được tới 200 phần trăm"]
```
## Cách xử lý
**1. Đo.** Mở trang trên máy thật, hoặc dùng remote debugging của Chrome DevTools để debug nội dung đang chạy trên thiết bị Android từ máy tính {e7}. So `window.innerHeight` với chiều cao thực tế của khối `100vh`, lúc mới tải và sau khi cuộn. Trên desktop, zoom trình duyệt lên 200% và đổi cỡ chữ mặc định của trình duyệt, chụp ảnh so sánh trước và sau; đây là quy trình đo theo kinh nghiệm {e8}.

**2. Khoanh vùng.**

- **`100vh` quá cao.** Trên mobile, kích thước viewport đổi theo thanh công cụ của trình duyệt, nhưng `vw` và `vh` thì không, nên phần tử cao `100vh` tràn ra ngoài phần nhìn thấy {e1}. Lúc mới tải, khi thanh công cụ đang hiện, `100vh` cao quá; khi cuộn xuống và thanh công cụ thu lại thì nó mới vừa {e1}. Lý do là `vh` tương đương `lvh`, đơn vị tính theo large viewport {e2}.
- **Tiêu đề không phóng.** Đơn vị viewport tính theo viewport nên không phóng được bằng zoom hay chỉnh cỡ chữ; W3C ghi lại đây là một lỗi trượt WCAG 1.4.4 khi đơn vị viewport là cách chính để định cỡ chữ {e6}. WCAG 1.4.4 yêu cầu chữ phóng được tới 200 phần trăm mà không mất nội dung hay chức năng {e4}.

**3. Sửa.**

```css
.checkout {
  min-height: 100svh; /* vừa phần nhìn thấy nhỏ nhất, không nhảy khi cuộn */
}
.checkout h1 {
  font-size: clamp(1.5rem, 1rem + 2vw, 3rem); /* max là rem và bằng 2 lần min */
}
```

- `svh` tính theo small viewport, tức kích thước khi các thanh công cụ đang mở rộng {e1}. Khối `100svh` luôn vừa phần nhìn thấy nhỏ nhất, nên nút không bị che lúc mới tải. Dùng `min-height` thay `height` để nội dung dài hơn vẫn mở rộng được; đây là lựa chọn kinh nghiệm {e8}.
- Với cỡ chữ, MDN khuyên khi dùng `clamp()` thì giá trị max là đơn vị tương đối và không nhỏ hơn hai lần min, để chữ phóng được tới ít nhất 200% khi zoom {e3}. Phần giữa `1rem + 2vw` có thành phần `rem` nên vẫn theo cỡ chữ người dùng, còn `vw` làm nó lỏng theo bề rộng.

**4. Kiểm lại.** Trên máy thật, nút nhìn thấy ngay khi tải. Zoom 200% và tăng cỡ chữ mặc định: tiêu đề lớn theo {e3}. Kiểm thêm WCAG 1.4.10 Reflow: nội dung cuộn dọc phải dùng được ở bề rộng tương đương 320 CSS pixel mà không cần cuộn hai chiều, và mức này tương đương cửa sổ rộng 1280 CSS pixel ở zoom 400% {e4}. Kiểm 1.4.12 Text Spacing: tăng line-height lên 1.5 lần cỡ chữ, khoảng cách đoạn 2 lần, letter-spacing 0.12 lần, word-spacing 0.16 lần mà không mất nội dung {e4}.
## Bẫy: cách sửa hiển nhiên mà sai
**Đổi hết sang `100dvh` cho "luôn đúng".** `dvh` đổi theo trạng thái thanh công cụ: bằng small viewport khi thanh công cụ mở, bằng large viewport khi thu lại {e1}. Nghĩa là khối checkout đổi chiều cao khi người dùng cuộn, đẩy nội dung khác đi theo. web.dev còn ghi giá trị dynamic viewport không cập nhật ở 60fps mà bị điều tiết, và có trình duyệt bỏ qua cập nhật tùy cử chỉ cuộn {e1}. Việc Mid-level hay chọn `dvh` cho mọi thứ là nhận định kinh nghiệm {e8}.

**Sửa bằng JS: đo `window.innerHeight` rồi gán vào biến CSS khi `resize`.** Đây là mẹo từ trước khi có các đơn vị mới; nó thêm code chạy theo sự kiện và lặp lại việc trình duyệt đã làm sẵn. Các đơn vị mới có từ Chrome 108, còn Safari và Firefox đã hỗ trợ trước đó {e1}. Nhận định về mẹo JS là kinh nghiệm {e8}.

**Cỡ chữ `4vw` thêm `min-font-size` hay media query.** Chữ chủ yếu tính bằng `vw` vẫn không phản ứng với zoom và chỉnh cỡ chữ {e6}. Phải có thành phần `rem` và max đủ lớn {e3}.
## Đánh đổi
- **`svh` hay `dvh`.** `svh` ổn định nhưng khi thanh công cụ thu lại thì khối thấp hơn phần nhìn thấy, hở một khoảng ở dưới {e1}. `dvh` bám đúng phần nhìn thấy nhưng đổi kích thước khi cuộn {e1}. Dùng `dvh` cho thứ thật sự cần bám chiều cao nhìn thấy như trình phát video toàn màn hình, và chấp nhận layout đổi khi cuộn; đây là nhận định kinh nghiệm {e8}.
- **Trên desktop không có khác biệt.** Ở trình duyệt không có thanh công cụ co giãn, như Chrome desktop, large, small và dynamic viewport có cùng kích thước {e1}. Lỗi này chỉ lộ ra khi kiểm trên mobile.
- **`clamp()` cho cỡ chữ** cho bố cục mượt giữa các bề rộng, nhưng thêm một công thức mà cả team phải hiểu và kiểm khi zoom. Với trang chủ yếu là chữ đọc, `rem` cố định theo vài breakpoint thường đủ và dễ kiểm hơn; đây là nhận định kinh nghiệm {e8}.
## Câu đào sâu
- **Bàn phím ảo mở lên thì `svh`, `dvh` có đổi không?** Không. Bàn phím ảo không được coi là một phần giao diện của trình duyệt, nên không ảnh hưởng tới kích thước của các đơn vị viewport {e1}. web.dev ghi Chrome có cơ chế opt-in để bàn phím ảo ảnh hưởng tới các đơn vị này {e1}.
- **`100vw` trên Windows có thanh cuộn cổ điển thì sao?** Không đơn vị viewport nào tính tới thanh cuộn, nên phần tử `100vw` hơi quá rộng khi trang có thanh cuộn cổ điển, và đó là đúng spec {e1}. Bề rộng toàn trang thì dùng `width: 100%` của khối chứa thay vì `100vw`; đây là lựa chọn kinh nghiệm {e8}.
- **Vì sao dùng `rem` mà không dùng `px` cho min và max?** `rem` tính theo cỡ chữ của phần tử gốc, mà cỡ chữ gốc đi theo thiết lập cỡ chữ của người dùng; `px` thì không theo thiết lập đó. Phần này là nhận định kinh nghiệm, chưa đối chiếu nguồn {e8}. Zoom toàn trang thì phóng cả `px`, nên khác biệt chỉ lộ ra khi người dùng đổi cỡ chữ mặc định {e8}.
- **Thanh điều hướng 8 mục ở bề rộng 320 CSS pixel thì đạt 1.4.10 thế nào?** Nội dung cuộn dọc ở bề rộng đó không được bắt cuộn ngang, trừ phần cần bố cục hai chiều như bảng hay bản đồ {e4}. Cách thường làm là thu điều hướng thành nút menu có tên truy cập được và trạng thái mở hoặc đóng; đây là kinh nghiệm {e8}.
- **Đặt `maximum-scale=1` trong meta viewport để form khỏi tự zoom khi focus trên iOS có được không?** Không nên: nó cản người cần phóng to, đi ngược mục tiêu của 1.4.4 là phóng chữ tới 200 phần trăm {e4}. Cách sửa gốc là để ô nhập có cỡ chữ đủ lớn; hành vi tự zoom của iOS là nhận định kinh nghiệm, chưa kiểm {e8}.
## Trả lời mẫu 60 giây
Trên mobile, thanh công cụ của trình duyệt co giãn khi cuộn nhưng vh không đổi theo, vì vh tương đương lvh tính khi thanh công cụ đã thu lại {e2}. Nên khối 100vh cao hơn phần nhìn thấy lúc mới tải và nút ở đáy bị che {e1}. Tôi đo trên máy thật hoặc qua remote debugging, so innerHeight với chiều cao khối {e7}. Tôi sửa bằng min-height 100svh, vì svh tính khi thanh công cụ đang hiện nên luôn vừa phần nhìn thấy nhỏ nhất {e1}. Tôi không dùng dvh cho mọi thứ vì nó đổi khi cuộn và cập nhật bị điều tiết {e1}. Tiêu đề không phóng vì cỡ chữ chỉ bằng vw, W3C ghi đó là lỗi trượt tiêu chí phóng chữ {e6}. Tôi dùng clamp với min và max bằng rem, max ít nhất gấp đôi min, theo khuyến nghị của MDN {e3}. Cuối cùng tôi kiểm reflow ở zoom 400% và text spacing theo WCAG {e4}.
:::

:::en
# A "Pay" button hidden by the mobile browser toolbar on first load, and a heading that does not grow on zoom: 100vh, svh, dvh and clamp()
## Scenario
Problem statement: the mobile checkout screen is a block with `height: 100vh`, and the "Pay" button sits at the bottom of that block. On iOS Safari and Chrome Android, when the page first opens, the button is hidden behind the browser toolbar and the user must scroll a little to see it. On desktop, when users zoom to 200%, body text grows but the `h1` heading barely changes; the heading uses `font-size: 4vw` {e5}.
## Question
Why is `100vh` taller than the visible area on mobile, and what should replace it? Why does the heading not grow on zoom, and how do you write fluid, width-based font sizes that still meet WCAG?
## Diagram
The three viewport types by browser toolbar state {e1}:

```mermaid
stateDiagram-v2
  [*] --> ToolbarShown: page opens
  ToolbarShown --> ToolbarHidden: scroll down
  ToolbarHidden --> ToolbarShown: scroll up
  note right of ToolbarShown
    Visible area equals svh
    dvh equals svh
    vh equals lvh so it is taller than the visible area
  end note
  note right of ToolbarHidden
    Visible area equals lvh
    dvh equals lvh
    svh is shorter and leaves a gap
  end note
```

How the unit used for font size reacts to zoom {e3} {e6}:

```mermaid
flowchart LR
  Z["User zooms or raises the default font size"] --> V{"What is font-size based on?"}
  V -->|"Only vw"| BAD["Does not scale with zoom: risks failing 1.4.4"]
  V -->|"rem"| OK1["Follows the user's chosen font size"]
  V -->|"clamp: min and max in rem, max at least 2 times min"| OK2["Fluid with width and still scales to 200 percent"]
```
## How to approach it
**1. Measure.** Open the page on a real device, or use Chrome DevTools remote debugging to debug live content on an Android device from your computer {e7}. Compare `window.innerHeight` with the actual height of the `100vh` block, on load and after scrolling. On desktop, zoom the browser to 200% and change the browser's default font size, taking before and after screenshots; this is an experience-based measurement procedure {e8}.

**2. Narrow it down.**

- **`100vh` is too tall.** On mobile the viewport size changes with the browser toolbars, but `vw` and `vh` do not, so an element `100vh` tall bleeds out of the visible area {e1}. On load, with the toolbar shown, `100vh` is too tall; only after scrolling down and the toolbar retracting does it fit {e1}. The reason is that `vh` is equivalent to `lvh`, the unit based on the large viewport {e2}.
- **The heading does not scale.** Viewport units are relative to the viewport, so they cannot be resized by zooming or adjusting text size; W3C documents this as a failure of WCAG 1.4.4 when viewport units are the primary way of sizing text {e6}. WCAG 1.4.4 requires text to be resizable up to 200 percent without loss of content or functionality {e4}.

**3. Fix it.**

```css
.checkout {
  min-height: 100svh; /* fits the smallest visible area, does not jump on scroll */
}
.checkout h1 {
  font-size: clamp(1.5rem, 1rem + 2vw, 3rem); /* max is in rem and equals 2 times min */
}
```

- `svh` is based on the small viewport, the size assuming the toolbars are expanded {e1}. A `100svh` block always fits the smallest visible area, so the button is visible on load. Use `min-height` rather than `height` so longer content can still grow; this is an experience-based choice {e8}.
- For font size, MDN recommends that when you use `clamp()`, the maximum is a relative unit and no less than twice the minimum, so text can scale to at least 200% when the page is zoomed {e3}. The middle value `1rem + 2vw` has a `rem` component so it still follows the user's font size, while `vw` makes it fluid with width.

**4. Verify.** On a real device, the button is visible right after load. Zoom to 200% and raise the default font size: the heading grows {e3}. Also check WCAG 1.4.10 Reflow: vertically scrolling content must work at a width equivalent to 320 CSS pixels without scrolling in two dimensions, which corresponds to a 1280 CSS pixel wide window at 400% zoom {e4}. Check 1.4.12 Text Spacing: line height at 1.5 times the font size, paragraph spacing at 2 times, letter spacing at 0.12 times and word spacing at 0.16 times without losing content {e4}.
## Trap: the obvious fix that is wrong
**Switching everything to `100dvh` so it is "always right".** `dvh` changes with the toolbar state: it equals the small viewport when toolbars are expanded and the large viewport when they are retracted {e1}. That means the checkout block changes height as the user scrolls, pushing other content around. web.dev also notes that dynamic viewport values do not update at 60fps but are throttled, and some browsers debounce updates depending on the scroll gesture {e1}. That Mid-level developers often reach for `dvh` everywhere is an experience-based observation {e8}.

**Fixing it in JS: reading `window.innerHeight` into a CSS variable on `resize`.** This trick predates the new units; it adds event-driven code that repeats what the browser already does. The new units shipped in Chrome 108, with Safari and Firefox supporting them earlier {e1}. The judgement about the JS trick is experience {e8}.

**Keeping `4vw` and adding a minimum size or a media query.** Text sized mainly in `vw` still does not respond to zoom or text-size changes {e6}. It needs a `rem` component and a large enough maximum {e3}.
## Trade-offs
- **`svh` or `dvh`.** `svh` is stable, but when the toolbar retracts the block is shorter than the visible area and leaves a gap at the bottom {e1}. `dvh` tracks the visible area exactly but resizes as you scroll {e1}. Use `dvh` for things that truly need to match the visible height, such as a fullscreen video player, and accept layout changes on scroll; this is an experience-based judgement {e8}.
- **No difference on desktop.** In browsers without dynamic toolbars, such as Chrome on desktop, the large, small and dynamic viewports are the same size {e1}. The bug only shows up when you test on mobile.
- **`clamp()` for font size** gives smooth scaling across widths, but adds a formula the whole team must understand and test under zoom. For text-heavy pages, fixed `rem` sizes at a few breakpoints are often enough and easier to verify; this is an experience-based judgement {e8}.
## Follow-up questions
- **Does opening the on-screen keyboard change `svh` or `dvh`?** No. The virtual keyboard is not considered part of the browser UI, so it does not affect the size of the viewport units {e1}. web.dev notes that Chrome has an opt-in behaviour where the virtual keyboard does affect these units {e1}.
- **What about `100vw` on Windows with classic scrollbars?** No viewport unit accounts for scrollbars, so a `100vw` element is a little too wide on systems with classic scrollbars, and that is per specification {e1}. For full-width blocks, use `width: 100%` of the containing block instead of `100vw`; this is an experience-based choice {e8}.
- **Why `rem` rather than `px` for the min and max?** `rem` is relative to the root element's font size, and the root font size follows the user's font-size setting; `px` does not follow that setting. This part is an experience-based claim not checked against a source {e8}. Full-page zoom scales `px` too, so the difference only shows when users change the default font size {e8}.
- **An 8-item navigation bar at a width of 320 CSS pixels: how do you meet 1.4.10?** Vertically scrolling content at that width must not require horizontal scrolling, except for parts that need a two-dimensional layout such as tables or maps {e4}. The usual approach is to collapse the navigation into a menu button with an accessible name and an open or closed state; this is experience {e8}.
- **Can you set `maximum-scale=1` in the meta viewport so forms stop auto-zooming on focus in iOS?** Better not: it blocks people who need to zoom, which works against 1.4.4's goal of resizing text up to 200 percent {e4}. The root fix is giving inputs a large enough font size; the iOS auto-zoom behaviour is an experience-based claim that was not tested {e8}.
## 60-second model answer
On mobile the browser toolbar expands and retracts as you scroll, but vh does not follow, because vh equals lvh, measured with the toolbar retracted {e2}. So a 100vh block is too tall on load and the button at the bottom is hidden {e1}. I measure on a real device or through remote debugging, comparing innerHeight with the block's height {e7}. I fix it with min-height 100svh, because svh is measured with the toolbar shown, so it fits the smallest visible area {e1}. I avoid dvh everywhere because it changes while scrolling and updates are throttled {e1}. The heading does not scale because it is sized only in vw, a documented failure of the resize text criterion {e6}. I use clamp with min and max in rem, the max at least twice the min, as MDN recommends {e3}. Then I check reflow at 400% zoom and text spacing {e4}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/blog/viewport-units
  ghi-chu: "web.dev, The large, small, and dynamic viewport units: \"Although the viewport size can change, the vw and vh sizes do not. As a result, elements sized to be 100vh tall will bleed out of the viewport.\" Small Viewport tính khi UI của trình duyệt mở rộng, Large Viewport khi thu lại. \"When the dynamic toolbars are expanded, the dynamic viewport is equal to the size of the small viewport.\" \"The values for the dynamic viewport do not update at 60fps.\" \"In browsers that don't have dynamic UA UI–such as Chrome on desktop–the size of the large, small, and dynamic viewports are the same.\" \"None of the viewport units take the size of scrollbars into account.\" \"The on-screen keyboard (also known as the virtual keyboard) is not considered part of the UA UI.\" \"These units ship in Chrome 108, joining Safari and Firefox which already have support.\""
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/length
  ghi-chu: "MDN <length>: \"vh is equivalent to lvh, representing the viewport-percentage length unit based on the large viewport size.\" \"Currently, all default viewport units (vh, vw, etc.) are equivalent to their large viewport counterparts (lvh, lvw, etc.).\""
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/clamp
  ghi-chu: "MDN clamp(), mục Accessibility: \"When clamp() is used for controlling text size, make sure that the maximum allowed value is a relative length unit that is no less than twice the minimum allowed value\", ví dụ clamp(1rem, 2.5vw, 2rem). \"This helps to ensure that text size can scale to at least 200% if the page is zoomed.\""
- id: e4
  loai: nguon
  url: https://www.w3.org/TR/WCAG22/
  ghi-chu: "WCAG 2.2. 1.4.4: \"text can be resized without assistive technology up to 200 percent without loss of content or functionality.\" 1.4.10: \"Vertical scrolling content at a width equivalent to 320 CSS pixels;\", \"Except for parts of the content which require two-dimensional layout\", và ghi chú \"320 CSS pixels is equivalent to a starting viewport width of 1280 CSS pixels wide at 400% zoom.\" 1.4.12: \"Line height (line spacing) to at least 1.5 times the font size;\", khoảng cách đoạn 2 lần, letter spacing 0.12 lần, word spacing 0.16 lần."
- id: e5
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e6
  loai: nguon
  url: https://www.w3.org/WAI/WCAG22/Techniques/failures/F94
  ghi-chu: "W3C Technique F94, Failure of Success Criterion 1.4.4 due to incorrect use of viewport units to resize text: \"As these units are relative to the viewport, it means they cannot be resized by zooming or adjusting text-size.\" \"if they are used as the primary method for defining text-size, they are likely to cause a failure of Success Criterion 1.4.4 Resize Text.\""
- id: e7
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/remote-debugging
  ghi-chu: "Chrome DevTools: \"Remote debug live content on an Android device from your Windows, Mac, or Linux computer.\""
- id: e8
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về quy trình đo (so innerHeight, chụp ảnh khi zoom), chọn min-height, phản xạ dùng dvh cho mọi thứ, mẹo JS gán innerHeight vào biến CSS, khi nào dùng dvh, chi phí của clamp, rem so với px khi đổi cỡ chữ mặc định, thu gọn điều hướng ở bề rộng hẹp, và hành vi tự zoom của iOS. Chưa đối chiếu nguồn chính thức hay chạy thử.
:::
