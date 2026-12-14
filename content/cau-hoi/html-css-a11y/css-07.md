---
id: css-07
mang: html-css-a11y
tang: sau
tags: [content-visibility, containment, animation, prefers-reduced-motion, rendering]
lien-quan: [css-06, perf-03, js-01]
cap-nhat: 2026-12-14
---

:::vi
# Trang tài liệu 3000 mục mở chậm, accordion giật: content-visibility, animation rẻ và giảm chuyển động
## Tình huống
Đề bài: trang tài liệu nội bộ render một lần 3000 mục, mỗi mục là một khối accordion có tiêu đề và nội dung. Trên laptop tầm trung, khung hình đầu tiên mất khoảng 1,8 giây, trong đó phần lớn là Layout và Paint {e11}. Mở một accordion thì thấy giật, vì hiệu ứng mở đang animate `height` từ 0 tới chiều cao thật trong 300ms {e11}.

Một đồng nghiệp đề xuất hai việc: thêm `will-change: transform, height` cho mọi khối accordion để "bật GPU", và ẩn các mục chưa nhìn thấy bằng `display: none` rồi hiện dần khi cuộn tới.
## Câu hỏi
Bạn đo và sửa thế nào để trang mở nhanh và accordion mượt, mà không làm mất find-in-page, không làm hỏng điều hướng bàn phím và trình đọc màn hình, và tôn trọng người dùng đã bật giảm chuyển động?
## Sơ đồ
Thuộc tính bị animate quyết định trình duyệt phải chạy lại những bước nào. web.dev khuyên tránh thuộc tính kích hoạt layout hoặc paint, và giới hạn animation vào `opacity` và `transform` để ở lại bước compositing {e4}:

```mermaid
flowchart LR
  JS["Đổi style"] --> S["Style"]
  S --> L["Layout"]
  L --> P["Paint"]
  P --> C["Composite"]
  H["height, top, margin"] -->|"chạy lại từ layout"| L
  CO["color, box-shadow"] -->|"chạy lại từ paint"| P
  TO["transform, opacity"] -->|"có thể chỉ cần ghép lớp"| C
```

Khối có `content-visibility: auto` mà không liên quan tới người dùng (ví dụ nằm ngoài màn hình) thì bỏ qua render nội dung bên trong {e1}:

```mermaid
flowchart TD
  B["Khối doc-section"] --> Q{"Đang liên quan tới người dùng?"}
  Q -->|"Có: gần viewport, có focus, được chọn"| R["Render đầy đủ"]
  Q -->|"Không: ngoài màn hình"| K["Bỏ qua render nội dung"]
  K --> SZ["Giữ chỗ bằng contain-intrinsic-size"]
  K --> AT["Vẫn trong DOM và cây trợ năng, vẫn find-in-page, vẫn Tab tới"]
```
## Cách xử lý
**1. Đo.** Ghi Performance trong Chrome DevTools lúc tải trang và lúc mở accordion, xem thời gian Layout và Paint của khung đầu và các khung dài khi mở; đây là cách đo theo kinh nghiệm {e12}. Mở tab Rendering và bật Paint flashing để thấy vùng nào bị vẽ lại {e10}. Ghi lại con số mốc trước khi sửa.

**2. Khoanh vùng.** Lần layout đầu xử lý cả 3000 mục dù chỉ vài mục nằm trong màn hình, nên chi phí tăng theo độ dài trang; đây là suy luận cần xác nhận bằng bản ghi ở bước 1 {e12}. Accordion animate `height` là animate một thuộc tính kích hoạt layout, và web.dev cảnh báo nếu buộc phải dùng thuộc tính kích hoạt layout hoặc paint thì nhiều khả năng không giữ được animation mượt {e4}.

**3. Sửa.**
- **Bỏ qua render phần ngoài màn hình.** Đặt `content-visibility: auto` lên từng khối. Giá trị `auto` bật layout, style và paint [[Containment]], và khi khối không liên quan tới người dùng thì bỏ qua nội dung bên trong {e1}. Nội dung bị bỏ qua vẫn phải dùng được bình thường với find-in-page và điều hướng Tab {e1}.
- **Giữ chỗ để thanh cuộn không nhảy.** Thêm `contain-intrinsic-size: auto 600px`. Từ khóa `auto` nghĩa là dùng kích thước đã nhớ từ lần render bình thường gần nhất nếu có và khối đang bị bỏ qua, nếu chưa có thì dùng độ dài khai báo {e2}.
- **Animate thứ rẻ.** Đổi hiệu ứng mở sang `opacity` cộng `transform`, đúng khuyến nghị giữ animation ở bước [[Compositing]] {e4}.
- **Tôn trọng giảm chuyển động.** `prefers-reduced-motion: reduce` khớp khi người dùng đã bật cài đặt giảm chuyển động trên thiết bị {e6}. Hiệu ứng phóng to hay lia các vật lớn có thể gây khó chịu cho người có rối loạn tiền đình {e6}.

```css
.doc-section {
  content-visibility: auto;
  contain-intrinsic-size: auto 600px;
}
.accordion-panel {
  transition: opacity 200ms, transform 200ms;
}
@media (prefers-reduced-motion: reduce) {
  .accordion-panel { transition: none; }
}
```

**4. Kiểm lại.** Ghi Performance lại và so thời gian Layout của khung đầu với mốc cũ {e12}. Cuộn nhanh từ đầu tới cuối: thanh cuộn nhảy nhiều thì chỉnh độ dài trong `contain-intrinsic-size` sát kích thước thật hơn {e2}. Dùng find-in-page tìm một chữ ở mục cuối trang và Tab tới một link ở mục xa: cả hai phải hoạt động {e1}. Bật giảm chuyển động trong hệ điều hành rồi mở accordion: không còn chuyển động {e6}.
## Bẫy: cách sửa hiển nhiên mà sai
**`will-change` cho mọi khối.** MDN nói `will-change` là phương án cuối để xử lý vấn đề hiệu năng đang có, không dùng để đón đầu {e5}. MDN cũng cảnh báo không áp cho quá nhiều phần tử, vì các tối ưu đi kèm tốn nhiều tài nguyên máy và dùng quá đà có thể làm trang chậm hơn {e5}. Thêm `height` vào `will-change` cũng không biến animate `height` thành rẻ: nó vẫn là thuộc tính kích hoạt layout {e4}. Ngoài ra `will-change` với giá trị tạo stacking context sẽ tạo stacking context ngay từ đầu, có thể đổi cách xếp lớp của tooltip hay dropdown {e5}.

**Ẩn mục ngoài màn hình bằng `display: none`.** Trang nhẹ đi, nhưng nội dung bị ẩn kiểu này không dùng được với find-in-page và điều hướng Tab: MDN mô tả `content-visibility: hidden` là giống `display: none` với nội dung, và chính vì vậy nội dung bị bỏ qua không được tới được bằng find-in-page hay tab order {e1}. Còn `auto` thì nội dung bị bỏ qua vẫn dùng được bình thường với các tính năng đó, và vẫn nằm trong cây trợ năng {e1}. Ẩn bằng `display: none` thì trình đọc màn hình cũng không thấy nội dung, nên người dùng trình đọc màn hình chỉ duyệt được phần đã hiện; điểm này là nhận định kinh nghiệm {e12}.
## Đánh đổi
- **Khi nào không dùng `content-visibility: auto`:** trang ngắn, hoặc khối có con cần tràn ra ngoài như tooltip, dropdown, viền focus. Khối dùng `auto` bật paint containment {e1}. Paint containment cắt con tràn ra ngoài biên của khối {e3}.
- **Tác dụng phụ với phần tử định vị:** layout hoặc paint containment tạo containing block mới cho con `position: absolute` hay `fixed`, và tạo stacking context mới {e3}. Popup bên trong khối có thể định vị theo khối thay vì theo viewport {e3}. Cách tránh là đưa popup ra ngoài khối, ví dụ render vào top layer hoặc portal; đây là nhận định kinh nghiệm {e12}.
- **Virtualization (chỉ render phần nhìn thấy)** tiết kiệm bộ nhớ hơn vì gỡ hẳn DOM ngoài màn hình, nhưng cũng vì thế mất find-in-page và trình đọc màn hình không thấy phần chưa render; đây là nhận định kinh nghiệm {e12}. Với vài nghìn mục tài liệu tĩnh, `content-visibility` thường là bước đầu rẻ hơn, chỉ chuyển sang virtualization khi bộ nhớ là vấn đề đo được {e12}.
- **Giảm chuyển động không có nghĩa là bỏ mọi phản hồi:** thay trượt và phóng bằng đổi trạng thái tức thì hoặc mờ dần, vẫn giữ phản hồi như nút đổi màu khi bấm; đây là nhận định kinh nghiệm {e12}.
## Câu đào sâu
- **`content-visibility: auto` có làm hại accessibility không?** Không theo nghĩa mất nội dung: MDN nói nội dung ngoài màn hình vẫn nằm trong DOM và cây trợ năng {e1}. Nhưng có một bẫy ngược: vì style của nội dung ngoài màn hình không được render, phần tử bạn cố ý ẩn bằng `display: none` hay `visibility: hidden` bên trong khối đó vẫn xuất hiện trong cây trợ năng, nên phần tử không muốn trình đọc màn hình thấy thì phải thêm `aria-hidden="true"` {e1}.
- **Tooltip trong khối bị cắt hoặc định vị lệch sau khi thêm `content-visibility`?** Vì `auto` bật layout và paint containment {e1}. Hai loại containment này tạo containing block mới cho con `absolute` hay `fixed`, và paint containment cắt con tràn ra ngoài {e3}. Đưa tooltip ra ngoài khối, hoặc không đặt `content-visibility` lên khối chứa nó.
- **Animation chạy bằng JavaScript thì tôn trọng giảm chuyển động thế nào?** Đọc `matchMedia("(prefers-reduced-motion: reduce)")` khi khởi tạo, và nghe sự kiện `change` của `MediaQueryList`, sự kiện này bắn khi trạng thái khớp của media query đổi {e9}. Nhờ vậy người dùng bật cài đặt giữa chừng cũng có hiệu lực ngay.
- **WCAG có bắt buộc tắt animation không?** Tiêu chí 2.3.3 Animation from Interactions yêu cầu tắt được chuyển động do tương tác gây ra, trừ khi chuyển động đó thiết yếu, nhưng đây là mức AAA {e7}. Ở mức A, 2.2.2 Pause, Stop, Hide yêu cầu nội dung tự chuyển động, nhấp nháy hay cuộn phải có cách dừng, tạm ngưng hoặc ẩn {e8}.
- **Ước lượng `contain-intrinsic-size` sai nhiều thì sao?** Khối chưa render lần nào sẽ chiếm đúng độ dài ước lượng, khi cuộn tới và render thật thì kích thước đổi và thanh cuộn nhảy. Với `auto`, sau lần render đầu trình duyệt nhớ kích thước thật nên lần sau không nhảy nữa {e2}.
## Trả lời mẫu 60 giây
Trang chậm vì lần layout đầu xử lý cả 3000 mục, và accordion animate height nên mỗi khung phải chạy lại layout {e4}. Tôi ghi Performance để xem Layout và Paint, và bật Paint flashing để thấy vùng vẽ lại {e10}. Tôi đặt content-visibility auto lên từng khối để bỏ qua render phần ngoài màn hình mà vẫn giữ find-in-page, Tab và cây trợ năng, kèm contain-intrinsic-size auto để thanh cuộn không nhảy {e1} {e2}. Hiệu ứng mở chuyển sang opacity và transform, và tắt khi người dùng bật giảm chuyển động {e6}. Tôi không rải will-change khắp nơi vì MDN gọi nó là phương án cuối {e5}. Đánh đổi là containment cắt con tràn ra ngoài và đổi containing block, nên tooltip bên trong phải đưa ra ngoài khối {e3}.
:::

:::en
# A 3000-item docs page opens slowly and the accordion stutters: content-visibility, cheap animation and reduced motion
## Scenario
Problem statement: an internal docs page renders 3000 items at once, and each item is an accordion block with a heading and content. On a mid-range laptop the first frame takes about 1.8 seconds, mostly in Layout and Paint {e11}. Opening an accordion stutters, because the open effect animates `height` from 0 to the real height over 300ms {e11}.

A teammate proposes two things: add `will-change: transform, height` to every accordion block to "turn on the GPU", and hide items not yet on screen with `display: none`, revealing them as the user scrolls.
## Question
How would you measure and fix this so the page opens fast and the accordion is smooth, without losing find-in-page, without breaking keyboard navigation and screen readers, and while respecting users who turned on reduced motion?
## Diagram
The animated property decides which steps the browser has to re-run. web.dev recommends avoiding properties that trigger layout or paint, and restricting animations to `opacity` and `transform` to stay at the compositing stage {e4}:

```mermaid
flowchart LR
  JS["Style change"] --> S["Style"]
  S --> L["Layout"]
  L --> P["Paint"]
  P --> C["Composite"]
  H["height, top, margin"] -->|"re-runs from layout"| L
  CO["color, box-shadow"] -->|"re-runs from paint"| P
  TO["transform, opacity"] -->|"may only need compositing"| C
```

A block with `content-visibility: auto` that is not relevant to the user (for example off screen) skips rendering its contents {e1}:

```mermaid
flowchart TD
  B["doc-section block"] --> Q{"Relevant to the user?"}
  Q -->|"Yes: near the viewport, focused, selected"| R["Render fully"]
  Q -->|"No: off screen"| K["Skip rendering the contents"]
  K --> SZ["Reserve space with contain-intrinsic-size"]
  K --> AT["Still in the DOM and accessibility tree, still find-in-page, still reachable by Tab"]
```
## How to approach it
**1. Measure.** Record a Chrome DevTools Performance trace during page load and while opening an accordion, and look at Layout and Paint time in the first frame and in the long frames when opening; this is an experience-based way to measure {e12}. Open the Rendering tab and turn on Paint flashing to see which areas are repainted {e10}. Write down the baseline numbers before changing anything.

**2. Narrow it down.** The first layout processes all 3000 items even though only a few are on screen, so the cost grows with page length; this is an inference that the recording from step 1 must confirm {e12}. The accordion animates `height`, a property that triggers layout, and web.dev warns that if you must use a property that triggers layout or paint, you probably will not be able to keep the animation smooth {e4}.

**3. Fix it.**
- **Skip rendering what is off screen.** Put `content-visibility: auto` on each block. The `auto` value turns on layout, style and paint [[Containment]], and when the block is not relevant to the user it skips its contents {e1}. The skipped contents must still be available as normal to find-in-page and Tab navigation {e1}.
- **Reserve space so the scrollbar does not jump.** Add `contain-intrinsic-size: auto 600px`. The `auto` keyword means use the remembered size from the last normal render if there is one and the block is skipping its contents, otherwise use the declared length {e2}.
- **Animate cheap things.** Switch the open effect to `opacity` plus `transform`, following the advice to keep animations at the [[Compositing]] stage {e4}.
- **Respect reduced motion.** `prefers-reduced-motion: reduce` matches when the user has turned on the reduced motion setting on their device {e6}. Scaling or panning large objects can cause discomfort for people with vestibular motion disorders {e6}.

```css
.doc-section {
  content-visibility: auto;
  contain-intrinsic-size: auto 600px;
}
.accordion-panel {
  transition: opacity 200ms, transform 200ms;
}
@media (prefers-reduced-motion: reduce) {
  .accordion-panel { transition: none; }
}
```

**4. Verify.** Record Performance again and compare first-frame Layout time with the baseline {e12}. Scroll quickly from top to bottom: if the scrollbar jumps a lot, move the length in `contain-intrinsic-size` closer to the real size {e2}. Use find-in-page for a word in the last item and Tab to a link in a far item: both must work {e1}. Turn on reduced motion in the OS and open an accordion: there is no more motion {e6}.
## Trap: the obvious fix that is wrong
**`will-change` on every block.** MDN says `will-change` is a last resort for existing performance problems, not something to use in anticipation of them {e5}. MDN also warns against applying it to too many elements, because the optimizations behind it use a lot of machine resources and overuse can make the page slower {e5}. Adding `height` to `will-change` does not make animating `height` cheap either: it is still a property that triggers layout {e4}. On top of that, `will-change` with a value that creates a stacking context creates it up front, which can change how tooltips or dropdowns stack {e5}.

**Hiding off-screen items with `display: none`.** The page gets lighter, but content hidden this way does not work with find-in-page and Tab navigation: MDN describes `content-visibility: hidden` as similar to giving the contents `display: none`, and that is exactly why skipped contents are not reachable by find-in-page or tab order {e1}. With `auto`, skipped contents stay available as normal to those features and stay in the accessibility tree {e1}. With `display: none` screen readers do not see the content either, so screen reader users can only browse what has been revealed; this point is an experience-based observation {e12}.
## Trade-offs
- **When not to use `content-visibility: auto`:** short pages, or blocks whose children need to overflow, such as tooltips, dropdowns or focus outlines. A block with `auto` turns on paint containment {e1}. Paint containment clips children that overflow the block's bounds {e3}.
- **Side effect on positioned elements:** layout or paint containment creates a new containing block for `position: absolute` or `fixed` descendants, and a new stacking context {e3}. A popup inside the block may then position itself against the block instead of the viewport {e3}. The way out is to move the popup outside the block, for example rendering it in the top layer or a portal; this is an experience-based observation {e12}.
- **Virtualization (rendering only what is visible)** saves more memory because it removes off-screen DOM entirely, but for the same reason it loses find-in-page and screen readers do not see what is not rendered; this is an experience-based observation {e12}. For a few thousand static docs items, `content-visibility` is usually the cheaper first step, and you move to virtualization only when memory is a measured problem {e12}.
- **Reduced motion does not mean removing all feedback:** replace slides and zooms with instant state changes or fades, and keep feedback such as a button changing color when pressed; this is an experience-based observation {e12}.
## Follow-up questions
- **Does `content-visibility: auto` hurt accessibility?** Not in the sense of losing content: MDN says off-screen content stays in the DOM and the accessibility tree {e1}. But there is a reverse trap: because styles for off-screen content are not rendered, elements you deliberately hid with `display: none` or `visibility: hidden` inside that block still appear in the accessibility tree, so anything screen readers should not see needs `aria-hidden="true"` {e1}.
- **A tooltip inside a block is clipped or mispositioned after adding `content-visibility`?** Because `auto` turns on layout and paint containment {e1}. Those create a new containing block for `absolute` or `fixed` descendants, and paint containment clips overflowing children {e3}. Move the tooltip out of the block, or do not put `content-visibility` on the block that contains it.
- **How do JavaScript-driven animations respect reduced motion?** Read `matchMedia("(prefers-reduced-motion: reduce)")` at startup, and listen for the `change` event on the `MediaQueryList`, which fires when the media query's match status changes {e9}. That way a user who turns the setting on mid-session gets the effect immediately.
- **Does WCAG require turning animations off?** Success criterion 2.3.3 Animation from Interactions requires that motion triggered by interaction can be disabled unless it is essential, but it is Level AAA {e7}. At Level A, 2.2.2 Pause, Stop, Hide requires that content that moves, blinks or scrolls automatically can be paused, stopped or hidden {e8}.
- **What if the `contain-intrinsic-size` estimate is far off?** A block that has never rendered takes exactly the estimated length, and when you scroll to it and it renders for real the size changes and the scrollbar jumps. With `auto`, after the first render the browser remembers the real size, so it does not jump again {e2}.
## 60-second model answer
The page is slow because the first layout processes all 3000 items, and the accordion animates height, so every frame re-runs layout {e4}. I record a Performance trace to see Layout and Paint, and turn on Paint flashing to see what repaints {e10}. I put content-visibility auto on each block to skip rendering off-screen content while keeping find-in-page, Tab and the accessibility tree, with contain-intrinsic-size auto so the scrollbar does not jump {e1} {e2}. The open effect moves to opacity and transform, and is turned off when the user enables reduced motion {e6}. I don't sprinkle will-change everywhere, since MDN calls it a last resort {e5}. The trade-off is that containment clips overflowing children and changes the containing block, so tooltips inside a block have to move outside it {e3}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/content-visibility
  ghi-chu: "MDN content-visibility: giá trị auto bật layout, style và paint containment, và nếu phần tử không liên quan tới người dùng thì bỏ qua nội dung; nội dung bị bỏ qua vẫn phải dùng được với find-in-page, tab order; nội dung ngoài màn hình vẫn trong DOM và cây trợ năng; vì style của nội dung ngoài màn hình không được render, phần tử ẩn bằng display none hay visibility hidden vẫn xuất hiện trong cây trợ năng, dùng aria-hidden=\"true\" nếu không muốn; giá trị hidden giống display none với nội dung."
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/contain-intrinsic-size
  ghi-chu: MDN contain-intrinsic-size mô tả auto kèm độ dài là kích thước đã nhớ của lần render bình thường nếu có và phần tử đang bỏ qua nội dung (ví dụ ngoài màn hình), nếu không thì dùng độ dài khai báo.
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/contain
  ghi-chu: MDN contain nói giá trị layout, paint, strict hoặc content tạo containing block mới cho con absolute hoặc fixed, tạo stacking context mới, và với paint containment thì con tràn ra ngoài bị cắt theo biên của phần tử chứa.
- id: e4
  loai: nguon
  url: https://web.dev/articles/animations-guide
  ghi-chu: web.dev Animations guide khuyên tránh thuộc tính kích hoạt layout hoặc paint trừ khi thật cần, cảnh báo nếu buộc dùng thì nhiều khả năng không giữ được animation mượt, và khuyên giới hạn animation vào opacity và transform để ở lại bước compositing.
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/will-change
  ghi-chu: MDN will-change nói dùng như phương án cuối cho vấn đề hiệu năng đang có, không dùng để đón đầu, không áp cho quá nhiều phần tử vì tốn tài nguyên và có thể làm trang chậm hơn, và với giá trị tạo stacking context thì stacking context được tạo ngay từ đầu.
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
  ghi-chu: MDN prefers-reduced-motion nói giá trị reduce cho biết người dùng đã bật cài đặt giảm chuyển động trên thiết bị, và animation như phóng to hay lia vật lớn có thể gây khó chịu cho người có rối loạn tiền đình.
- id: e7
  loai: nguon
  url: https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
  ghi-chu: Understanding 2.3.3 Animation from Interactions (Level AAA), chuyển động do tương tác gây ra phải tắt được, trừ khi thiết yếu cho chức năng hoặc thông tin.
- id: e8
  loai: nguon
  url: https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html
  ghi-chu: Understanding 2.2.2 Pause, Stop, Hide (Level A), áp cho thông tin chuyển động, nhấp nháy hoặc cuộn tự bắt đầu, phải có cơ chế để dừng, tạm ngưng hoặc ẩn.
- id: e9
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/MediaQueryList/change_event
  ghi-chu: MDN nói sự kiện change của MediaQueryList bắn khi trạng thái hỗ trợ của media query thay đổi.
- id: e10
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/rendering/performance
  ghi-chu: Tài liệu Chrome DevTools hướng dẫn mở tab Rendering và bật Paint flashing để xem vùng đang được vẽ lại.
- id: e11
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e12
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách đọc bản ghi Performance, việc chi phí layout tăng theo độ dài trang, cách đưa popup ra ngoài khối, so sánh virtualization với content-visibility, và cách thiết kế giảm chuyển động. Chưa đo trên trang thật.
:::
