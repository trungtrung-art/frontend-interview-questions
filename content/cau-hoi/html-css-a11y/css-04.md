---
id: css-04
mang: html-css-a11y
tang: sau
tags: [css, container-queries, grid, has-selector, responsive-component]
lien-quan: [css-03, css-05]
cap-nhat: 2026-12-14
---

:::vi
# ProductCard dùng ở ba nơi, có ba biến thể prop và chín media query mà vẫn vỡ khi sidebar thu gọn: chuyển sang container query
## Tình huống
Đề bài: component `ProductCard` được dùng ở ba nơi: lưới 4 cột ở trang danh mục, sidebar rộng 280px ở trang chi tiết, và modal so sánh sản phẩm. Để vừa từng chỗ, card nhận prop `variant` với ba giá trị `grid`, `sidebar`, `compare`, cộng chín media query theo bề rộng viewport. Người dùng có thể thu gọn sidebar thành 200px hoặc kéo rộng tới 600px; khi đó card vỡ dù viewport không đổi. Các con số trên là giả định của đề bài {e8}.
## Câu hỏi
Vì sao media query không giải quyết được bài toán này? Bạn thiết kế lại `ProductCard` thế nào để nó tự đổi bố cục theo chỗ được đặt?
## Sơ đồ
Đổi bố cục theo cái gì thì dùng công cụ đó {e1} {e5}:

```mermaid
flowchart TD
  Q["Component cần đổi bố cục"] --> R{"Đổi theo cái gì?"}
  R -->|"Theo viewport: khung trang, điều hướng"| MQ["Media query"]
  R -->|"Theo chỗ component được đặt"| CQ["Container query trên wrapper"]
  R -->|"Theo nội dung bên trong: có ảnh, có badge"| HAS["Selector :has()"]
  CQ --> L{"Bên trong card cần gì?"}
  L -->|"Một chiều: hàng nút, hàng tag"| FX["Flexbox"]
  L -->|"Hai chiều: ảnh cạnh khối chữ"| GR["Grid"]
```

[[Container query]] chỉ áp cho hậu duệ của container, nên `container-type` đặt trên wrapper chứ không đặt trên chính card {e1}:

```mermaid
flowchart LR
  S["Wrapper .product-slot: container-type inline-size, tên product"] --> C["ProductCard: hậu duệ, đọc bề rộng của wrapper"]
  C --> W{"Wrapper rộng từ 420px?"}
  W -->|"Có"| H["Ảnh bên trái, chữ bên phải"]
  W -->|"Không"| V["Ảnh trên, chữ dưới"]
```
## Cách xử lý
**1. Đo.** Trong Chrome DevTools, phần tử là grid container có badge `grid` trong Elements, bấm vào để bật overlay vẽ các track lên trang {e9}. Đổi bề rộng của **vùng chứa** (sửa `width` của sidebar trong Elements) thay vì đổi viewport, ghi lại card vỡ ở bề rộng nào. Đây là cách đo theo kinh nghiệm {e10}.

**2. Khoanh vùng.** Media query áp style theo kích thước viewport hoặc đặc điểm thiết bị {e1}. Nhưng bề rộng của chỗ đặt card (sidebar thu gọn hay mở rộng) đổi độc lập với viewport, nên không bộ media query nào mô tả đúng được. Ba biến thể `variant` thật ra là ba khoảng bề rộng của container, bị mã hóa cứng vào prop; nhận định này là phân tích của đề bài, không phải nguồn {e10}.

**3. Sửa.** Biến wrapper thành container, để card query bề rộng của wrapper:

```css
.product-slot {
  container-type: inline-size;
  container-name: product;
}

.product-card { display: grid; gap: 0.75rem; }

@container product (min-width: 420px) {
  .product-card { grid-template-columns: 8rem 1fr; }
}

.product-card:has(.badge-sale) { border-color: var(--color-sale); }
```

- `container-type: inline-size` áp inline-size containment: bề rộng của phần tử được tính độc lập, bỏ qua các phần tử con {e2}. Nhờ vậy query không tạo vòng lặp: style bên trong query không thể làm đổi kích thước container rồi làm đổi kết quả query {e2}.
- Query áp style dựa trên kích thước của **ancestor gần nhất** có containment context {e1}. Vì vậy `container-type` đặt trên wrapper `.product-slot`; đặt lên chính `.product-card` thì card không query được chính nó.
- Đặt tên bằng `container-name` để `@container product (…)` nhắm đúng container đó, không vô tình bắt container gần hơn {e1}.
- Biến thể theo nội dung (card có badge giảm giá) dùng `:has()`: nó chọn một phần tử cha dựa trên phần tử con khớp với đối số {e4}.
- Bên trong card, khung ảnh cạnh khối chữ là bố cục hai chiều nên dùng grid; flexbox được thiết kế cho một chiều, hàng hoặc cột {e5}.

Bỏ prop `variant` và chín media query.

**4. Kiểm lại.** Kéo sidebar từ 200px tới 600px: card đổi bố cục đúng ở ngưỡng 420px. Trong Elements, wrapper có badge `container`, bấm vào để thấy overlay của container và các hậu duệ; khối `@container` hiện trong Styles của card khi container thỏa điều kiện {e11}. Kiểm hai tác dụng phụ: `container-type: inline-size` tạo stacking context mới, nên menu bên trong card có thể bị che {e3}; và thứ tự Tab trong card không đổi giữa các bố cục.
## Bẫy: cách sửa hiển nhiên mà sai
**Thêm media query thứ mười, hoặc thêm `variant="sidebar-collapsed"`.** Media query vẫn chỉ biết viewport {e1}, nên mỗi chỗ đặt mới lại cần một biến thể mới và chỗ gọi component phải biết nó đang ở đâu. Việc Mid-level hay chọn cách này là nhận định kinh nghiệm {e10}.

**Dùng `container-type: size` "cho đủ hai chiều".** Size containment áp cho cả hai chiều {e2}. Phần tử có size containment không lấy kích thước từ nội dung, nên nếu không có chiều cao từ ngữ cảnh hay khai báo rõ thì nó sụp {e2}. Card chỉ cần đổi theo bề rộng thì `inline-size` là đủ.

**Đổi chỗ ảnh và chữ bằng `order` hoặc đặt vị trí grid khác thứ tự DOM.** `order` chỉ đổi thứ tự hiển thị, không đổi thứ tự logic hay thứ tự Tab {e6}. Lệch giữa thứ tự hiển thị và thứ tự DOM ảnh hưởng người dùng công nghệ hỗ trợ như trình đọc màn hình {e6}. WCAG 1.3.2 yêu cầu thứ tự đọc đúng phải xác định được bằng chương trình khi thứ tự mang nghĩa, và 2.4.3 yêu cầu thứ tự focus giữ được nghĩa và khả năng thao tác {e7}.
## Đánh đổi
- **Container query không thay hết media query.** Khung trang, thanh điều hướng và các tùy chọn của người dùng như giảm chuyển động gắn với thiết bị và người dùng, nên vẫn là media query; container query dành cho component {e10}.
- **Thêm một wrapper.** Mỗi chỗ đặt card cần một phần tử làm container. Đổi lại, component không cần biết nó đang ở đâu. Container đó cũng tạo stacking context, nên phải kiểm lại các lớp nổi bên trong {e3}.
- **Hỗ trợ trình duyệt.** `container-type` đã chạy trên các trình duyệt chính từ tháng 2-2023 {e2}. `:has()` từ tháng 12-2023 {e4}. Nếu người dùng còn trình duyệt cũ hơn, cần bố cục mặc định dùng được khi query không được hiểu; đây là nhận định kinh nghiệm {e10}.
- **`:has()` có giá.** Trình duyệt phải đánh giá lại `:has()` khi DOM đổi, và selector phức tạp hoặc thiếu giới hạn có thể tốn kém {e4}. Neo `:has()` vào card cụ thể như trên thì rẻ; neo vào `body` hay `:root` thì mọi thay đổi trong cả cây con đều buộc kiểm lại {e4}.
## Câu đào sâu
- **Các card trong một hàng có tiêu đề dài ngắn khác nhau, làm sao cho nút "Mua" thẳng hàng?** Dùng subgrid: đặt `grid-template-rows: subgrid` trên card (là grid item của lưới cha), lưới con dùng các track của lưới cha thay vì tự tạo track riêng {e12}. Grid lồng nhau thông thường độc lập với lưới cha nên các hàng bên trong không thẳng với card bên cạnh {e12}. Subgrid đã chạy trên các trình duyệt chính từ tháng 9-2023 {e12}.
- **Muốn cỡ chữ tiêu đề co theo bề rộng card thì dùng đơn vị gì?** Đơn vị container query như `cqi` (1% inline size của query container) {e1}. Nếu không có container hợp lệ, các đơn vị này quay về đơn vị small viewport của trục đó {e1}.
- **Viết `@container` không có tên mà card nằm trong hai container lồng nhau thì query khớp cái nào?** Ancestor gần nhất có containment context {e1}. Nếu cần container xa hơn thì đặt tên và query theo tên {e1}.
- **Trình duyệt không hiểu `:has()` thì sao?** Cả khối selector chứa `:has()` sẽ hỏng, trừ khi `:has()` nằm trong danh sách "forgiving" như `:is()` hay `:where()` {e4}. Cũng không lồng `:has()` trong `:has()`, và không dùng pseudo-element bên trong nó {e4}.
- **Khi nào nên dùng flexbox thay grid bên trong card?** Flexbox đi từ nội dung ra, kích thước nội dung quyết định mỗi item chiếm bao nhiêu; grid đi từ bố cục vào {e5}. MDN gợi ý: nếu bạn đang tắt bớt độ co giãn của flexbox, ví dụ đặt `width` cho flex item để thẳng hàng với hàng trên, thì nên chuyển sang grid {e5}.
## Trả lời mẫu 60 giây
Media query chỉ biết kích thước viewport, còn chỗ đặt card như sidebar thu gọn đổi bề rộng độc lập với viewport, nên ba biến thể prop và chín media query vẫn vỡ {e1}. Tôi đo bằng cách đổi bề rộng của vùng chứa trong DevTools thay vì đổi viewport, và bật overlay grid để thấy track {e9}. Cách sửa là đặt container-type inline-size và container-name lên wrapper, rồi viết container query cho card, vì query áp cho hậu duệ dựa trên ancestor gần nhất là container {e1}. Biến thể theo nội dung như card có badge dùng :has {e4}. Tôi tránh container-type size vì phần tử sẽ sụp khi không có chiều cao từ ngữ cảnh {e2}. Đánh đổi là thêm một wrapper, container tạo stacking context nên phải kiểm lại menu bên trong {e3}, và đổi chỗ bằng order thì làm lệch thứ tự Tab {e6}.
:::

:::en
# A ProductCard used in three places, with three prop variants and nine media queries, still breaks when the sidebar collapses: moving to container queries
## Scenario
Problem statement: the `ProductCard` component is used in three places: a 4-column grid on the category page, a 280px sidebar on the detail page, and a product comparison modal. To fit each place, the card takes a `variant` prop with three values `grid`, `sidebar`, `compare`, plus nine media queries on viewport width. Users can collapse the sidebar to 200px or drag it out to 600px; then the card breaks even though the viewport has not changed. These numbers are assumptions of the problem statement {e8}.
## Question
Why can media queries not solve this? How would you redesign `ProductCard` so it adapts its layout to wherever it is placed?
## Diagram
Pick the tool by what the layout should respond to {e1} {e5}:

```mermaid
flowchart TD
  Q["A component needs to change layout"] --> R{"Responding to what?"}
  R -->|"The viewport: page frame, navigation"| MQ["Media query"]
  R -->|"Where the component is placed"| CQ["Container query on a wrapper"]
  R -->|"Its own content: has an image, has a badge"| HAS["The :has() selector"]
  CQ --> L{"What does the card need inside?"}
  L -->|"One dimension: button row, tag row"| FX["Flexbox"]
  L -->|"Two dimensions: image next to text block"| GR["Grid"]
```

A [[Container query]] only styles descendants of the container, so `container-type` goes on the wrapper, not on the card itself {e1}:

```mermaid
flowchart LR
  S["Wrapper .product-slot: container-type inline-size, name product"] --> C["ProductCard: a descendant, reads the wrapper's width"]
  C --> W{"Wrapper at least 420px wide?"}
  W -->|"Yes"| H["Image left, text right"]
  W -->|"No"| V["Image on top, text below"]
```
## How to approach it
**1. Measure.** In Chrome DevTools, a grid container has a `grid` badge in Elements; click it to toggle an overlay that draws the tracks on the page {e9}. Change the width of the **container** (edit the sidebar's `width` in Elements) rather than the viewport, and note the width at which the card breaks. This is an experience-based way to measure {e10}.

**2. Narrow it down.** Media queries apply styles based on the viewport size or other device characteristics {e1}. But the width of the card's slot (sidebar collapsed or expanded) changes independently of the viewport, so no set of media queries can describe it. The three `variant` values are really three ranges of container width hard-coded into a prop; this is an analysis of the problem, not a sourced claim {e10}.

**3. Fix it.** Turn the wrapper into a container and let the card query the wrapper's width:

```css
.product-slot {
  container-type: inline-size;
  container-name: product;
}

.product-card { display: grid; gap: 0.75rem; }

@container product (min-width: 420px) {
  .product-card { grid-template-columns: 8rem 1fr; }
}

.product-card:has(.badge-sale) { border-color: var(--color-sale); }
```

- `container-type: inline-size` applies inline-size containment: the element's inline size is computed in isolation, ignoring its children {e2}. That keeps queries free of loops: styles inside a query cannot change the container's size and then flip the query result {e2}.
- A query applies styles based on the size of the **nearest ancestor** with a containment context {e1}. So `container-type` goes on the `.product-slot` wrapper; put it on `.product-card` itself and the card cannot query itself.
- Name it with `container-name` so `@container product (…)` targets that container and does not accidentally match a closer one {e1}.
- Variants driven by content (a card with a sale badge) use `:has()`, which selects a parent element based on children matching its argument {e4}.
- Inside the card, an image next to a text block is a two-dimensional layout, so it uses grid; flexbox was designed for one dimension, a row or a column {e5}.

Remove the `variant` prop and the nine media queries.

**4. Verify.** Drag the sidebar from 200px to 600px: the card switches layout exactly at the 420px threshold. In Elements, the wrapper has a `container` badge; click it to see an overlay of the container and its descendants, and the `@container` block shows up in the card's Styles when the container meets the condition {e11}. Check two side effects: `container-type: inline-size` creates a new stacking context, so menus inside the card may get covered {e3}; and the Tab order inside the card does not change between layouts.
## Trap: the obvious fix that is wrong
**Adding a tenth media query, or adding `variant="sidebar-collapsed"`.** Media queries still only know about the viewport {e1}, so each new placement needs a new variant and the caller has to know where the component lives. That Mid-level developers often pick this is an experience-based observation {e10}.

**Using `container-type: size` "to cover both dimensions".** Size containment applies in both directions {e2}. An element with size containment does not take its size from its content, so without a contextual or explicit height it collapses {e2}. A card that only adapts to width needs just `inline-size`.

**Swapping the image and text with `order` or with grid placement that differs from DOM order.** `order` only changes the visual order, not the logical or tab order {e6}. A mismatch between visual order and DOM order affects users of assistive technology such as screen readers {e6}. WCAG 1.3.2 requires a correct reading sequence to be programmatically determinable when sequence affects meaning, and 2.4.3 requires a focus order that preserves meaning and operability {e7}.
## Trade-offs
- **Container queries do not replace all media queries.** The page frame, navigation and user preferences such as reduced motion are tied to the device and the user, so they stay media queries; container queries are for components {e10}.
- **One more wrapper.** Every placement needs an element to act as the container. In return, the component does not need to know where it lives. That container also creates a stacking context, so recheck floating layers inside it {e3}.
- **Browser support.** `container-type` has worked across major browsers since February 2023 {e2}. `:has()` since December 2023 {e4}. If your users still run older browsers, you need a default layout that works when the query is not understood; this is an experience-based judgement {e10}.
- **`:has()` has a cost.** The browser must re-evaluate `:has()` when the DOM changes, and complex or poorly constrained selectors can be expensive {e4}. Anchoring `:has()` to a specific card as above is cheap; anchoring it to `body` or `:root` means any change in the whole subtree forces a re-check {e4}.
## Follow-up questions
- **Cards in a row have titles of different lengths. How do you line up the "Buy" buttons?** Use subgrid: set `grid-template-rows: subgrid` on the card (a grid item of the parent grid), and the nested grid uses the tracks defined on the parent instead of creating its own {e12}. Ordinary nested grids are independent of the parent, so rows inside one card do not line up with the next card {e12}. Subgrid has worked across major browsers since September 2023 {e12}.
- **To scale the title's font size with the card's width, which unit do you use?** Container query units such as `cqi` (1% of the query container's inline size) {e1}. If no eligible container exists, these units fall back to the small viewport unit for that axis {e1}.
- **An unnamed `@container` query and a card inside two nested containers: which one matches?** The nearest ancestor with a containment context {e1}. If you need a farther container, name it and query by name {e1}.
- **What if a browser does not understand `:has()`?** The whole selector block containing `:has()` fails, unless `:has()` is inside a forgiving selector list such as `:is()` or `:where()` {e4}. Also, `:has()` cannot be nested inside another `:has()`, and pseudo-elements are not valid inside it {e4}.
- **When should you use flexbox instead of grid inside the card?** Flexbox works from the content out, letting content size decide how much space each item takes; grid works from the layout in {e5}. MDN's hint: if you find yourself disabling flexbox's flexibility, for example setting a `width` on a flex item to line it up with the row above, you probably want grid {e5}.
## 60-second model answer
Media queries only know the viewport size, while a slot like a collapsible sidebar changes width independently of the viewport, so three prop variants and nine media queries still break {e1}. I measure by resizing the container in DevTools instead of the viewport, with the grid overlay on to see the tracks {e9}. The fix is putting container-type inline-size and a container name on a wrapper, then writing container queries for the card, because queries style descendants based on the nearest ancestor container {e1}. Content-driven variants such as a card with a badge use the has selector {e4}. I avoid container-type size because the element collapses without a height from its context {e2}. The trade-offs are one more wrapper, the container creating a stacking context so menus inside need rechecking {e3}, and the rule that reordering with the order property breaks Tab order {e6}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_queries
  ghi-chu: "MDN CSS container queries: \"Container queries are an alternative to media queries, which apply styles to elements based on viewport size or other device characteristics.\" Query \"will apply styles to elements based on the size of the nearest ancestor with a containment context.\" container-name để \"target a specific container\". \"cqi: 1% of a query container's inline size\". \"If no eligible container is available for the query, the container query length unit defaults to the small viewport unit for that axis\"."
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/container-type
  ghi-chu: "MDN container-type: inline-size \"The inline size of the element can be computed in isolation, ignoring the child elements\". size: \"Size containment is applied to the element in both the inline and block directions.\" Size containment \"turns off the ability of an element to get size information from its contents, which is important for container queries to avoid infinite loops\". \"If a contextual or explicit size is not available, elements with size containment will collapse.\" Baseline \"available across browsers since February 2023\"."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Positioned_layout/Stacking_context
  ghi-chu: "MDN Stacking context: \"Element with a container-type value size or inline-size set\" là một trong các điều kiện tạo stacking context."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Selectors/:has
  ghi-chu: "MDN :has(): \"a way of selecting a parent element or a previous sibling element with respect to a reference element\". \"the entire selector block will fail unless :has() is in a forgiving selector list, such as in :is() and :where()\". \"The :has() pseudo-class cannot be nested within another :has().\" Pseudo-element không hợp lệ bên trong. \"Browser engines must re-evaluate :has() selectors when the DOM changes, and complex or poorly constrained selectors can lead to expensive computations.\" Không neo vào body, :root hay *. Baseline \"available across browsers since December 2023\"."
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Grid_layout/Relationship_with_other_layout_methods
  ghi-chu: "MDN Relationship of grid layout to other layout methods: \"flexbox was designed for layout in one dimension - either a row or a column. Grid was designed for two-dimensional layout\". \"Flexbox works from the content out.\" \"Grid works from the layout in.\" \"If you are using flexbox and find yourself disabling some of the flexibility, you probably need to use CSS grid layout.\""
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/order
  ghi-chu: "MDN order: \"order is only meant to affect the visual order of elements and not their logical or tab order\". \"Using the order property will create a disconnect between the visual presentation of content and DOM order. This will adversely affect low vision users navigating with the aid of assistive technology such as a screen reader.\""
- id: e7
  loai: nguon
  url: https://www.w3.org/TR/WCAG22/
  ghi-chu: "WCAG 2.2. 1.3.2 Meaningful Sequence: \"When the sequence in which content is presented affects its meaning, a correct reading sequence can be programmatically determined.\" 2.4.3 Focus Order: focusable components nhận focus theo thứ tự \"that preserves meaning and operability\"."
- id: e8
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e9
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/css/grid
  ghi-chu: "Chrome DevTools, Inspect CSS grid: phần tử là grid container có grid badge trong Elements, \"Click the badge to toggle the display of a grid overlay on the page.\""
- id: e10
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách đo bằng cách đổi bề rộng vùng chứa, phân tích biến thể prop là khoảng bề rộng container, phản xạ hay gặp của Mid-level, ranh giới giữa media query và container query, và bố cục dự phòng cho trình duyệt cũ. Chưa đối chiếu nguồn chính thức.
- id: e11
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/css/container-queries
  ghi-chu: "Chrome DevTools, Inspect and debug CSS container queries: \"Every element defined as a query container has a container badge next to it in the Elements panel. The badge toggles a dotted-line overlay of the container and its descendants.\" Elements hiện khai báo @container khi container thỏa điều kiện của query."
- id: e12
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Grid_layout/Subgrid
  ghi-chu: "MDN Subgrid: grid lồng nhau thông thường \"are independent of the parent grid and of each other\". \"If you set the value subgrid on grid-template-columns, grid-template-rows or both, instead of creating a new track listing, the nested grid uses the tracks defined on the parent.\" Baseline \"available across browsers since September 2023\"."
:::
