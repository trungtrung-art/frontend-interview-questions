---
id: css-03
mang: html-css-a11y
tang: sau
tags: [css, stacking-context, z-index, top-layer, popover, containing-block]
lien-quan: [react-27, css-02, css-04]
cap-nhat: 2026-12-14
---

:::vi
# Dropdown trong card bị header sticky che và bị cắt ở mép card, tăng z-index lên 99999 vẫn không ăn thua
## Tình huống
Đề bài: trang danh sách sản phẩm có header `position: sticky; z-index: 10`. Mỗi card sản phẩm có nút "Tùy chọn" mở một dropdown `position: absolute; z-index: 99999`. Card có `transform: translateY(0)` để làm hiệu ứng nhấc lên khi hover, và `overflow: hidden` để bo góc ảnh.

Khi cuộn để card nằm sát dưới header rồi mở dropdown, phần trên dropdown bị header che, phần dưới bị cắt ngang ở mép card. Dev đã thử tăng `z-index` của dropdown lên `2147483647` mà không có gì thay đổi.
## Câu hỏi
Vì sao `z-index` cực lớn vẫn thua `z-index: 10`, vì sao dropdown bị cắt, và bạn sửa thế nào?
## Sơ đồ
`z-index` của dropdown chỉ có nghĩa bên trong [[Stacking context]] của card; ở cấp gốc, card (z-index auto) đứng sau header (z-index 10) {e1}:

```mermaid
flowchart TD
  subgraph ROOT["Stacking context gốc: html"]
    H["Header sticky, z-index 10"]
    subgraph CARD["Card có transform: stacking context riêng"]
      M["Dropdown z-index 99999"]
    end
  end
  TL["Top layer: popover đang mở, dialog showModal"]
  H -->|"10 đè lên card"| CARD
  M -. "99999 chỉ so với anh em trong card" .-> CARD
  TL -->|"luôn nằm trên mọi stacking context"| ROOT
```

Chẩn đoán "z-index không ăn":

```mermaid
flowchart TD
  Z["z-index lớn vẫn bị che hoặc bị cắt"] --> Q1{"Ancestor nào tạo stacking context?"}
  Q1 -->|"Có: transform, opacity nhỏ hơn 1, filter, sticky, will-change, container-type"| A1["Chỉ so trong context đó"]
  Q1 -->|"Không"| Q2{"Phần tử bị cắt ở mép ancestor?"}
  Q2 -->|"Có"| A2["Không phải lỗi z-index: overflow của ancestor cắt phần tràn"]
  Q2 -->|"Không"| A3["So z-index với anh em cùng context"]
  A1 --> FIX["Sửa: đưa lên top layer bằng popover, hoặc đổi cấu trúc và dùng isolation"]
  A2 --> FIX
```
## Cách xử lý
**1. Đo.** Mở Layers panel của Chrome DevTools để xem sơ đồ 3D các lớp của trang và kiểm tra từng lớp {e8}. Trong Elements, đi ngược từ dropdown lên từng ancestor, đối chiếu thuộc tính của chúng với danh sách các điều kiện tạo stacking context {e1}. Kiểm thêm `overflow` của từng ancestor, vì phần bị cắt là dấu hiệu của overflow chứ không phải của xếp lớp {e9}.

**2. Khoanh vùng.** Có hai lỗi chồng lên nhau.

- **Bị che.** Phần tử có `transform` khác `none` tạo stacking context mới {e1}. Header có `position: sticky` cũng tạo stacking context {e1}. Bên trong một stacking context, `z-index` của con chỉ có nghĩa trong context cha, và cả context được xếp như một khối duy nhất trong context bên ngoài {e1}. MDN ví `z-index` như số phiên bản: con là số phụ nằm dưới số chính của cha {e1}. Nên dropdown là "card.99999", còn ở cấp gốc card có `z-index: auto` và thua header `z-index: 10`; tăng `z-index` của dropdown bao nhiêu cũng không vượt ra khỏi card.
- **Bị cắt.** `overflow: hidden` cắt nội dung tràn ở padding box của card {e9}. Dropdown `position: absolute` vẫn là con của card trong cây hiển thị, nên phần tràn bị cắt dù `z-index` là bao nhiêu.

**3. Sửa.** Cách gọn nhất là đưa dropdown lên [[Top layer]] bằng thuộc tính `popover`:

```html
<button popovertarget="menu-1">Tùy chọn</button>
<div id="menu-1" popover>…</div>
```

Khi mở, popover nằm trên mọi phần tử khác trong top layer và không bị `position` hay `overflow` của phần tử cha ảnh hưởng {e2}. Popover `auto` (giá trị mặc định khi để trống) tự đóng khi bấm ra ngoài hoặc nhấn Esc, và `popovertarget` nối nút với popover mà không cần JS {e2}. Popover đã chạy trên các trình duyệt chính từ tháng 4-2024 {e2}. Popover không tự định vị cạnh nút mở; bạn tự đặt vị trí bằng JS hoặc CSS anchor positioning, và cần kiểm mức hỗ trợ của anchor positioning trên trình duyệt người dùng trước khi dựa vào nó {e7}.

Nếu phải giữ cấu trúc cũ: chỉ đặt `transform` ở trạng thái `:hover` thay vì trạng thái mặc định, chuyển `overflow` sang đúng phần tử ảnh thay vì cả card, và đặt `isolation: isolate` lên card để chủ động nhốt `z-index` nội bộ. `isolation` là thuộc tính quyết định phần tử có buộc phải tạo stacking context mới hay không {e4}. Đây là hướng sửa theo kinh nghiệm, không có nguồn nào bảo đảm nó hợp mọi layout {e7}.

**4. Kiểm lại.** Cuộn tới mọi vị trí, mở dropdown: nó nằm trên header và không bị cắt. Nhấn Esc thì đóng {e2}. Trong Elements, Chrome hiện các phần tử đang ở top layer trong một mục riêng của cây DOM, nên có thể kiểm dropdown đã thật sự lên top layer {e5}.
## Bẫy: cách sửa hiển nhiên mà sai
**Tăng `z-index` của dropdown, hoặc đặt cả thang `z-index` thật lớn cho mọi thứ.** `z-index` chỉ so với anh em trong cùng stacking context {e1}. Khi card đã là một stacking context, giá trị của dropdown không bao giờ được so với header. Việc Mid-level hay chọn cách này là nhận định kinh nghiệm {e7}.

**Thêm `z-index` cho card để nó đè header.** Card sẽ đè header ở mọi chỗ, kể cả phần thân card lúc cuộn, và vẫn không giải quyết chuyện bị `overflow` cắt {e9}. Nó chỉ dời lỗi sang chỗ khác.

**Gỡ `transform` mà quên các thuộc tính khác.** Danh sách tạo stacking context còn có `opacity` nhỏ hơn 1, `filter`, `will-change` với thuộc tính tạo stacking context, `contain: layout` hoặc `paint`, và `container-type: size` hoặc `inline-size` {e1}. Gỡ một thuộc tính trong khi một thuộc tính khác vẫn còn thì lỗi y nguyên.
## Đánh đổi
- **Popover** giải quyết cả hai lỗi mà không cần `z-index`, nhưng nó không gắn role widget nào; `<div popover>` được ánh xạ sang role `group`, nên bạn vẫn phải tự cấp ngữ nghĩa phù hợp {e2}. MDN cũng khuyên đặt popover gần nút mở trong DOM để thứ tự đọc khớp thứ tự focus bàn phím {e2}.
- **Popover không phải modal.** Popover tạo bằng Popover API luôn là non-modal, phần còn lại của trang vẫn tương tác được; muốn modal thì `<dialog>` là lựa chọn đúng {e10}. Dialog mở bằng `showModal()` nằm trong top layer, và phần còn lại của tài liệu trở thành inert {e6}.
- **Portal (render dropdown ra cuối `body`)** cũng thoát được stacking context và overflow của card, nhưng tách dropdown khỏi vị trí cạnh nút mở trong DOM, nên thứ tự đọc và thứ tự Tab không còn cạnh nút; cần tự quản lý focus {e2}.
- **Khi nào không cần top layer.** Tooltip nhỏ nằm gọn trong card, không tràn ra ngoài, thì không cần popover; sửa đúng stacking context là đủ, đây là nhận định kinh nghiệm {e7}.
## Câu đào sâu
- **Modal `position: fixed` lại trôi theo cuộn và lệch góc, vì sao?** Thông thường khối chứa của phần tử `fixed` là viewport {e3}. Nhưng nếu một ancestor có `transform`, `filter`, `perspective`, `contain: paint`, `will-change: transform` hoặc `content-visibility: auto`, padding box của ancestor đó thành [[Containing block]] của phần tử `fixed` {e3}. Hay gặp khi thư viện animation để lại `transform` trên wrapper của trang. Cách sửa là render modal ra ngoài wrapper, hoặc dùng `<dialog>` với `showModal()` để lên top layer {e6}.
- **`isolation: isolate` để làm gì nếu nó không đổi gì về hình ảnh?** Chính vì nó không có tác dụng phụ: `isolation: isolate` tạo stacking context mới {e1}. Dùng nó để nhốt `z-index` của một component một cách có chủ đích, thay vì dựa vào `opacity` hay `transform` tình cờ có mặt {e4}.
- **Bật container query cho card (`container-type: inline-size`) thì menu bên trong bị che, vì sao?** `container-type` giá trị `size` hoặc `inline-size` cũng tạo stacking context {e1}. Bật container query là vô tình đổi thứ tự xếp lớp; phải kiểm lại menu và tooltip bên trong card sau khi bật.
- **Flex item có `z-index` nhưng không có `position` thì `z-index` có tác dụng không?** Có. Flex item hoặc grid item có `z-index` khác `auto` tạo stacking context dù không có `position` {e1}.
- **Top layer có cần `z-index` không?** Không. Top layer phủ toàn viewport và nằm trên mọi lớp khác của tài liệu, do trình duyệt tạo ra, code không thao tác trực tiếp được {e5}. Phần tử trong top layer tạo stacking context mới {e5}.
## Trả lời mẫu 60 giây
z-index chỉ so sánh trong cùng một stacking context {e1}. Card có transform nên tạo stacking context riêng, dropdown 99999 chỉ là số phụ bên trong card, còn ở cấp gốc card có z-index auto nên thua header sticky z-index 10 {e1}. Phần bị cắt là do overflow hidden của card, không liên quan z-index {e9}. Tôi đo bằng Layers panel và đi ngược các ancestor tìm thuộc tính tạo stacking context {e8}. Cách sửa gọn nhất là đưa dropdown lên top layer bằng popover: nó nằm trên mọi thứ, không bị position hay overflow của cha ảnh hưởng, và có sẵn đóng bằng Esc {e2}. Đánh đổi là popover không có ngữ nghĩa sẵn và tôi tự lo định vị {e2}. Nếu phải giữ cấu trúc, tôi chỉ đặt transform khi hover, chuyển overflow xuống phần tử ảnh và dùng isolation isolate {e4}.
:::

:::en
# A dropdown inside a card is covered by a sticky header and clipped at the card's edge, and raising z-index to 99999 does nothing
## Scenario
Problem statement: a product list page has a header with `position: sticky; z-index: 10`. Each product card has an "Options" button that opens a dropdown with `position: absolute; z-index: 99999`. The card has `transform: translateY(0)` for a lift-on-hover effect, and `overflow: hidden` to round the image corners.

When you scroll so a card sits right below the header and open the dropdown, the top of the dropdown is covered by the header and the bottom is cut off at the card's edge. A developer already tried raising the dropdown's `z-index` to `2147483647` and nothing changed.
## Question
Why does a huge `z-index` still lose to `z-index: 10`, why is the dropdown clipped, and how do you fix it?
## Diagram
The dropdown's `z-index` only means something inside the card's [[Stacking context]]; at the root level, the card (z-index auto) sits below the header (z-index 10) {e1}:

```mermaid
flowchart TD
  subgraph ROOT["Root stacking context: html"]
    H["Sticky header, z-index 10"]
    subgraph CARD["Card with transform: its own stacking context"]
      M["Dropdown z-index 99999"]
    end
  end
  TL["Top layer: open popover, showModal dialog"]
  H -->|"10 is above the card"| CARD
  M -. "99999 only compares with siblings inside the card" .-> CARD
  TL -->|"always above every stacking context"| ROOT
```

Diagnosing "z-index does not work":

```mermaid
flowchart TD
  Z["A large z-index is still covered or clipped"] --> Q1{"Which ancestor creates a stacking context?"}
  Q1 -->|"Some: transform, opacity below 1, filter, sticky, will-change, container-type"| A1["Comparison happens only inside that context"]
  Q1 -->|"None"| Q2{"Is the element cut at an ancestor's edge?"}
  Q2 -->|"Yes"| A2["Not a z-index bug: the ancestor's overflow clips it"]
  Q2 -->|"No"| A3["Compare z-index with siblings in the same context"]
  A1 --> FIX["Fix: move to the top layer with popover, or restructure and use isolation"]
  A2 --> FIX
```
## How to approach it
**1. Measure.** Open the Chrome DevTools Layers panel to see a 3D diagram of the page's layers and inspect each layer {e8}. In Elements, walk up from the dropdown through each ancestor and check their properties against the list of conditions that create a stacking context {e1}. Also check each ancestor's `overflow`, because being cut off points to overflow, not stacking {e9}.

**2. Narrow it down.** There are two bugs on top of each other.

- **Covered.** An element with `transform` other than `none` creates a new stacking context {e1}. A header with `position: sticky` also creates a stacking context {e1}. Inside a stacking context, a child's `z-index` only has meaning within its parent context, and the whole context is stacked as a single unit in the outer context {e1}. MDN compares `z-index` to version numbers: children are minor versions under their parent's major version {e1}. So the dropdown is "card.99999", while at the root level the card has `z-index: auto` and loses to the header's `z-index: 10`; no `z-index` on the dropdown can escape the card.
- **Clipped.** `overflow: hidden` clips overflowing content at the card's padding box {e9}. The `position: absolute` dropdown is still a child of the card in the rendering tree, so the overflowing part is clipped whatever its `z-index`.

**3. Fix it.** The cleanest fix is to move the dropdown into the [[Top layer]] with the `popover` attribute:

```html
<button popovertarget="menu-1">Options</button>
<div id="menu-1" popover>…</div>
```

When open, a popover appears above all other elements in the top layer and is not influenced by its parents' `position` or `overflow` {e2}. An `auto` popover (the default when the value is empty) closes when you click outside it or press Esc, and `popovertarget` wires the button to the popover without JS {e2}. Popover has worked across major browsers since April 2024 {e2}. A popover does not position itself next to its button; you place it with JS or CSS anchor positioning, and you should check anchor positioning support in your users' browsers before relying on it {e7}.

If you must keep the existing structure: apply `transform` only in the `:hover` state instead of the default state, move `overflow` to the image element instead of the whole card, and put `isolation: isolate` on the card to contain its internal `z-index` deliberately. `isolation` is the property that decides whether an element must create a new stacking context {e4}. This is an experience-based fix, and no source guarantees it suits every layout {e7}.

**4. Verify.** Scroll to every position and open the dropdown: it sits above the header and is not clipped. Pressing Esc closes it {e2}. In Elements, Chrome shows elements in the top layer inside a special DOM tree entry, so you can confirm the dropdown really is in the top layer {e5}.
## Trap: the obvious fix that is wrong
**Raising the dropdown's `z-index`, or giving everything a huge `z-index` scale.** `z-index` only compares siblings within the same stacking context {e1}. Once the card is a stacking context, the dropdown's value is never compared with the header. That Mid-level developers often reach for this is an experience-based observation {e7}.

**Giving the card a `z-index` so it beats the header.** The card then covers the header everywhere, including the card body while scrolling, and it still does not fix the `overflow` clipping {e9}. It only moves the bug.

**Removing `transform` but forgetting the other properties.** The list of stacking context triggers also includes `opacity` below 1, `filter`, `will-change` with a property that creates a stacking context, `contain: layout` or `paint`, and `container-type: size` or `inline-size` {e1}. Remove one while another remains and the bug stays.
## Trade-offs
- **Popover** fixes both bugs without `z-index`, but it gives no widget role; `<div popover>` maps to the `group` role, so you still have to provide appropriate semantics {e2}. MDN also recommends placing the popover near its invoker in the DOM so reading order matches keyboard focus order {e2}.
- **Popover is not modal.** Popovers created with the Popover API are always non-modal, so the rest of the page stays interactive; for a modal, `<dialog>` is the right choice {e10}. A dialog opened with `showModal()` sits in the top layer, and the rest of the document becomes inert {e6}.
- **A portal (rendering the dropdown at the end of `body`)** also escapes the card's stacking context and overflow, but it separates the dropdown from its button in the DOM, so reading order and Tab order no longer follow the button; you have to manage focus yourself {e2}.
- **When you do not need the top layer.** A small tooltip that stays inside the card and never overflows does not need a popover; fixing the stacking context is enough, which is an experience-based judgement {e7}.
## Follow-up questions
- **A `position: fixed` modal scrolls with the page and is offset. Why?** Normally the containing block of a `fixed` element is the viewport {e3}. But if an ancestor has `transform`, `filter`, `perspective`, `contain: paint`, `will-change: transform` or `content-visibility: auto`, that ancestor's padding box becomes the [[Containing block]] of the `fixed` element {e3}. This often happens when an animation library leaves a `transform` on the page wrapper. The fix is to render the modal outside the wrapper, or use `<dialog>` with `showModal()` to put it in the top layer {e6}.
- **What is `isolation: isolate` for if it changes nothing visually?** Precisely because it has no side effects: `isolation: isolate` creates a new stacking context {e1}. You use it to contain a component's `z-index` on purpose, instead of relying on an `opacity` or `transform` that happens to be there {e4}.
- **Turning on container queries for the card (`container-type: inline-size`) makes a menu inside it get covered. Why?** `container-type` with `size` or `inline-size` also creates a stacking context {e1}. Enabling container queries silently changes stacking order; recheck menus and tooltips inside the card after turning them on.
- **A flex item has `z-index` but no `position`. Does `z-index` apply?** Yes. A flex item or grid item with `z-index` other than `auto` creates a stacking context even without `position` {e1}.
- **Does the top layer need `z-index`?** No. The top layer spans the viewport and sits on top of all other layers of the document; the browser creates it and code cannot manipulate it directly {e5}. Elements placed in the top layer generate a new stacking context {e5}.
## 60-second model answer
z-index only compares within the same stacking context {e1}. The card's transform creates its own stacking context, so the dropdown's 99999 is a minor number inside the card, while at the root level the card has z-index auto and loses to the sticky header's 10 {e1}. The clipping comes from the card's overflow hidden, not z-index {e9}. I measure with the Layers panel and by walking up the ancestors for stacking context triggers {e8}. The cleanest fix is moving the dropdown to the top layer with popover: it sits above everything, ignores its parents' position and overflow, and closes on Esc for free {e2}. The trade-off is that popover has no built-in semantics and I position it myself {e2}. If I must keep the structure, I apply the transform only on hover, move overflow to the image, and use isolation isolate {e4}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Positioned_layout/Stacking_context
  ghi-chu: "MDN Stacking context: danh sách điều kiện tạo stacking context gồm \"Element with a position value fixed or sticky.\", \"Element with a container-type value size or inline-size set\", \"Element that is a flex item with a z-index value other than auto.\", \"Element with an opacity value less than 1.\", transform, filter, \"Element with the isolation value isolate.\", will-change, contain layout hoặc paint. \"The stacking contexts of these nested elements only have meaning in this parent. Stacking contexts are treated atomically as a single unit in the parent stacking context.\" Ví z-index như \"version number\"."
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/popover
  ghi-chu: "MDN popover: \"When open, popover elements will appear above all other elements in the top layer, and won't be influenced by parent elements' position or overflow styling.\" Popover auto có light dismiss bằng bấm ra ngoài hoặc Esc; popover rỗng tương đương auto. Accessibility: \"Adding the popover attribute does not give an element a specific widget role\", div được ánh xạ sang group, và nên đặt popover \"near its invoker in the DOM so reading order matches keyboard focus order\". Baseline \"available across browsers since April 2024\"."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Display/Containing_block
  ghi-chu: "MDN Layout and the containing block: \"If the position property is fixed, the containing block is established by the viewport\"; với absolute hoặc fixed, khối chứa có thể là padding box của ancestor gần nhất có \"A filter, backdrop-filter, transform, perspective, rotate, scale, or translate value other than none.\", contain layout/paint, will-change tương ứng, hoặc \"A content-visibility value of auto.\""
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/isolation
  ghi-chu: "MDN isolation: \"The isolation CSS property determines whether an element must create a new stacking context.\""
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Glossary/Top_layer
  ghi-chu: "MDN Glossary Top layer: \"The top layer is a specific layer that spans the entire width and height of the viewport and sits on top of all other layers displayed in a web document.\" \"Elements placed in the top layer generate a new stacking context\". \"the top layer is an internal browser concept and cannot be directly manipulated from code\". \"Some browsers, such as Chrome, show elements placed in the top layer inside a special DOM tree entry.\""
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/showModal
  ghi-chu: "MDN showModal(): \"A modal dialog displays in the top layer, along with a ::backdrop pseudo-element.\" \"Elements inside the same document as the dialog, except the dialog and its descendants, become inert\"."
- id: e7
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về phản xạ tăng z-index, hướng sửa giữ cấu trúc (transform chỉ khi hover, overflow trên ảnh, isolation), việc cần kiểm hỗ trợ anchor positioning, và khi nào không cần top layer. Chưa đối chiếu nguồn chính thức hay chạy thử.
- id: e8
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/layers
  ghi-chu: "Chrome DevTools Layers panel: \"The Layers panel helps you understand the composition of your website and how the browser renders content. Analyze a 3D diagram of your website\"; dùng để \"View document layers.\" và \"Inspect document layers.\""
- id: e9
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overflow
  ghi-chu: "MDN overflow, giá trị hidden: \"Overflow content is clipped at the element's padding box, hiding the clipped content.\""
- id: e10
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Popover_API
  ghi-chu: "MDN Popover API: \"Popovers created using the Popover API are always non-modal. If you want to create a modal popover, a <dialog> element is the right way to go.\" Non-modal nghĩa là \"the rest of the page can be interacted with while the popover is being shown.\""
:::
