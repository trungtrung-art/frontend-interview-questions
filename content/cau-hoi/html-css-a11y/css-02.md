---
id: css-02
mang: html-css-a11y
tang: sau
tags: [css, cascade, cascade-layers, specificity, important]
lien-quan: [css-03]
cap-nhat: 2026-12-14
---

:::vi
# Ghi đè style thư viện component phải leo specificity rồi rải !important khắp nơi: dùng @layer để lấy lại quyền kiểm soát cascade
## Tình huống
Đề bài: dự án ghép CSS từ bốn nguồn: một file reset, thư viện component bên thứ ba, CSS của từng team và một bộ class utility. Thư viện viết selector kiểu `.lib-btn.lib-btn--primary:not(:disabled)`. Để đổi màu nút, team phải viết `.page .card .btn`, rồi khi vẫn thua thì thêm `!important`. Grep codebase thấy khoảng 300 lần `!important` {e6}.

Thêm một triệu chứng: cùng một nút có màu khác nhau giữa hai route. Mỗi route được code splitting nên tải các file CSS theo thứ tự khác nhau.
## Câu hỏi
Vì sao cuộc đua specificity này không có điểm dừng, và bạn tổ chức lại cascade thế nào để style của team thắng thư viện mà không cần leo specificity hay `!important`?
## Sơ đồ
Cascade so các khai báo theo thứ tự này; [[Cascade layer]] được xét trước [[Specificity]] {e1} {e3}:

```mermaid
flowchart TD
  D["Nhiều khai báo cho cùng một thuộc tính"] --> O{"Khác origin hoặc importance?"}
  O -->|"Có"| OW["Bên ưu tiên cao hơn thắng"]
  O -->|"Không"| L{"Khác layer?"}
  L -->|"Có, khai báo thường"| LN["Layer khai báo sau thắng. Ngoài layer thắng mọi layer"]
  L -->|"Có, có !important"| LI["Đảo ngược: layer khai báo trước thắng"]
  L -->|"Không"| SP{"Specificity khác nhau?"}
  SP -->|"Có"| SW["Specificity cao hơn thắng"]
  SP -->|"Không"| ORD["Khai báo xuất hiện sau thắng"]
```

Thứ tự layer là hợp đồng của cả dự án, khai báo một lần ở đầu:

```mermaid
flowchart LR
  R["reset"] --> V["vendor"] --> B["base"] --> C["components"] --> U["utilities"] --> UL["CSS ngoài layer"]
  UL -.- N["Khai báo thường: càng về phải càng ưu tiên"]
```
## Cách xử lý
**1. Đo.** Trong Chrome DevTools, tab Elements > Styles liệt kê mọi rule áp cho phần tử, kể cả khai báo đã bị ghi đè; tab Computed chỉ hiện giá trị thật sự được áp {e5}. Styles cũng hiện các cascade layer và có nút xem thứ tự layer {e5}. Đếm số `!important` bằng grep để có một chỉ số nợ kỹ thuật theo dõi theo thời gian; đây là thực hành kinh nghiệm {e7}.

**2. Khoanh vùng.** Selector của thư viện có specificity 0-3-0: mỗi class và pseudo-class cộng 0-1-0 {e2}. `:not()` tự nó không cộng trọng số, nhưng đối số bên trong thì có {e2}. Nên team phải viết selector nặng hơn, rồi thư viện nâng cấp lại nặng hơn nữa. Khi một khai báo có `!important`, nó thắng mọi khai báo khác cùng origin và cùng layer, bất kể specificity {e4}. Vì vậy một khi có `!important`, cách duy nhất để thắng là thêm `!important` khác, và cuộc đua chuyển sang tầng mới. Triệu chứng khác màu giữa hai route là bước cuối của cascade: khi origin, layer và specificity bằng nhau thì khai báo xuất hiện sau thắng, nên thứ tự tải file quyết định kết quả {e3}.

**3. Sửa.** Đưa toàn bộ CSS vào các layer có thứ tự rõ ràng. Một khi thứ tự layer đã định, rule ở layer sau thắng dù specificity thấp hơn, vì specificity và thứ tự xuất hiện bị bỏ qua giữa các layer {e1}.

```css
/* File được tải đầu tiên. Dòng này là hợp đồng thứ tự của cả dự án. */
@layer reset, vendor, base, components, utilities;

@import url("normalize.css") layer(reset);
@import url("lib/button.css") layer(vendor);

@layer components {
  .btn { background: var(--color-primary); } /* thắng .lib-btn.lib-btn--primary:not(:disabled) */
}
```

Câu lệnh `@layer reset, vendor, …;` ở đầu định thứ tự; khai báo lại tên layer sau đó chỉ nối thêm rule vào layer, không đổi thứ tự {e1}. Nhờ vậy route nào tải file nào trước cũng không còn quan trọng. `@import … layer(…)` đưa nguyên stylesheet của thư viện vào một layer, và `@import` phải đứng trước mọi rule khác, trừ `@charset` và câu lệnh `@layer` {e1}.

**4. Kiểm lại.** Xóa dần `!important` và selector leo thang theo từng component, chạy visual regression (so ảnh chụp) trên các trang chính sau mỗi đợt; đây là cách làm kinh nghiệm {e7}. Trong Styles, rule của team giờ nằm ở layer `components` và đè rule ở layer `vendor` {e5}. Mở hai route theo thứ tự khác nhau, nút phải cùng màu.
## Bẫy: cách sửa hiển nhiên mà sai
**Viết selector nặng hơn, hoặc thêm `!important` "lần này thôi".** Selector nặng hơn chỉ thắng tới khi thư viện hoặc team khác viết nặng hơn nữa. `!important` còn tệ hơn: nó thắng mọi khai báo cùng origin và cùng layer, nên muốn ghi đè nó lại phải dùng `!important` khác, và khi hai `!important` cùng origin, cùng layer gặp nhau thì lại so specificity {e4}. Việc Mid-level hay chọn cách này là nhận định kinh nghiệm {e7}.

**Đưa CSS của team vào layer nhưng để thư viện ngoài layer.** Style không thuộc layer nào luôn thắng style trong layer đặt tên hay layer ẩn danh, với khai báo thường {e1}. Vậy thư viện chưa vào layer sẽ thắng toàn bộ code của team vừa được "tổ chức lại". Phải đưa thư viện vào layer, ví dụ bằng `@import … layer(vendor)` {e1}.
## Đánh đổi
- **Chi phí chuyển đổi.** Đưa code cũ vào layer là hạ ưu tiên của nó xuống dưới mọi CSS còn ngoài layer {e1}. Nên chuyển theo thứ tự: thư viện và reset trước, code của team sau; chuyển cả cục một lần dễ đảo ngược kết quả ở chỗ không ngờ, đây là nhận định kinh nghiệm {e7}.
- **`!important` trong layer có nghĩa ngược.** Với `!important`, layer khai báo trước lại thắng, và `!important` trong layer thắng `!important` ngoài layer {e1}. Đây là chủ ý: lớp nền như reset dùng nó để bảo vệ giá trị, nhưng ai quen nghĩ "layer sau thắng" sẽ bất ngờ.
- **Khi nào không cần.** Dự án nhỏ, một nguồn CSS, không có thư viện bên thứ ba thì thứ tự file và quy ước đặt tên là đủ; thêm layer là thêm một khái niệm cho cả team phải hiểu {e7}. `@layer` đã chạy trên các trình duyệt chính từ tháng 3-2022, nên hỗ trợ trình duyệt thường không còn là lý do để tránh {e1}.
- **Layer không giải quyết va chạm tên.** Layer xử lý thứ tự ưu tiên, còn hai team cùng viết `.card` thì vẫn đụng nhau; cần thêm CSS Modules hoặc quy ước đặt tên {e7}.
## Câu đào sâu
- **Inline style hoặc thư viện CSS-in-JS gắn `style="…"` thì layer có giúp được không?** Không. Inline style thường thắng mọi khai báo author thường, bất kể specificity {e3}. MDN coi inline style như có trọng số 1-0-0-0 và nói cách duy nhất để ghi đè nó là `!important` {e2}. Layer chỉ sắp xếp các stylesheet, không chạm tới thuộc tính `style`.
- **Reset đặt `[hidden] { display: none !important }` trong layer `reset`. Utility ở layer sau có `!important` có thắng được không?** Không, vì thứ tự đảo ngược với `!important`: `!important` ở layer khai báo trước thắng `!important` ở layer sau {e1}. Thứ thắng được nó là inline style có `!important`, vì loại này thắng mọi style author khác dù có `!important`, inline hay trong layer {e3}. Muốn đổi thì sửa layer `reset`, đó là chủ ý của thiết kế.
- **Tính specificity của `:is(#nav, .x) .item` và `:where(#nav) .item`?** `:is()` lấy trọng số của đối số đặc hiệu nhất trong danh sách, nên là 1-1-0 dù phần tử khớp qua `.x` {e2}. `:where()` luôn có trọng số 0-0-0, nên `:where(#nav) .item` là 0-1-0 {e2}. Vì vậy thư viện nên viết style mặc định trong `:where()` để người dùng ghi đè dễ.
- **Bundler không giữ `@import`, gộp hết CSS thành một file thì đưa thư viện vào layer thế nào?** Bọc nội dung file thư viện trong một khối `@layer vendor { … }` lúc build, vì khối `@layer` có tên cũng tạo layer như `@import … layer()` {e1}. Cách cấu hình bundler cụ thể tùy công cụ, chưa kiểm {e7}.
- **Animation có bị layer chặn không?** Không. Giá trị từ `@keyframes` thắng mọi khai báo thường {e3}. Khai báo `!important` thì thắng animation {e3}.
## Trả lời mẫu 60 giây
Cuộc đua specificity không có điểm dừng vì mỗi lần thắng bằng selector nặng hơn hay !important lại buộc bên kia leo cao hơn, và !important thắng mọi khai báo cùng origin, cùng layer {e4}. Tôi đo bằng tab Styles của DevTools, nơi thấy khai báo nào bị đè và nằm ở layer nào {e5}. Cách sửa là cascade layers: khai báo thứ tự một lần ở đầu, như reset, vendor, components, utilities, rồi đưa thư viện vào layer vendor bằng @import với layer {e1}. Khi thứ tự layer đã định, rule ở layer sau thắng dù specificity thấp hơn, nên team viết selector đơn giản {e1}. Thứ tự file giữa các route cũng hết quan trọng. Bẫy lớn nhất là để thư viện ngoài layer, vì CSS ngoài layer thắng mọi layer {e1}. Đánh đổi là phải chuyển dần, hiểu rằng !important trong layer đảo ngược thứ tự, và layer không giải quyết va chạm tên class {e7}.
:::

:::en
# Overriding a component library's styles means escalating specificity and scattering !important everywhere: using @layer to take back control of the cascade
## Scenario
Problem statement: the project combines CSS from four sources: a reset file, a third-party component library, each team's CSS and a set of utility classes. The library uses selectors like `.lib-btn.lib-btn--primary:not(:disabled)`. To change the button colour, the team has to write `.page .card .btn`, and when that still loses, add `!important`. A grep of the codebase finds about 300 uses of `!important` {e6}.

One more symptom: the same button has different colours on two routes. Each route is code-split and loads its CSS files in a different order.
## Question
Why does this specificity race never end, and how would you reorganise the cascade so the team's styles beat the library without escalating specificity or using `!important`?
## Diagram
The cascade compares declarations in this order; a [[Cascade layer]] is considered before [[Specificity]] {e1} {e3}:

```mermaid
flowchart TD
  D["Several declarations for the same property"] --> O{"Different origin or importance?"}
  O -->|"Yes"| OW["The higher-priority one wins"]
  O -->|"No"| L{"Different layers?"}
  L -->|"Yes, normal declarations"| LN["The later-declared layer wins. Unlayered beats every layer"]
  L -->|"Yes, with !important"| LI["Reversed: the earlier-declared layer wins"]
  L -->|"No"| SP{"Different specificity?"}
  SP -->|"Yes"| SW["Higher specificity wins"]
  SP -->|"No"| ORD["The later declaration wins"]
```

The layer order is a contract for the whole project, declared once at the top:

```mermaid
flowchart LR
  R["reset"] --> V["vendor"] --> B["base"] --> C["components"] --> U["utilities"] --> UL["Unlayered CSS"]
  UL -.- N["Normal declarations: further right has higher priority"]
```
## How to approach it
**1. Measure.** In Chrome DevTools, Elements > Styles lists every rule that applies to the element, including overridden declarations; the Computed tab shows only the values actually applied {e5}. Styles also shows cascade layers and has a button to view the layer order {e5}. Count `!important` with grep to get a tech-debt metric you can track over time; this is an experience-based practice {e7}.

**2. Narrow it down.** The library's selector has specificity 0-3-0: each class and pseudo-class adds 0-1-0 {e2}. `:not()` itself adds no weight, but its argument does {e2}. So the team writes a heavier selector, and the next library upgrade goes heavier still. A declaration with `!important` beats every other declaration from the same origin and the same layer, regardless of specificity {e4}. So once there is an `!important`, the only way to beat it is another `!important`, and the race moves up a level. The colour difference between routes is the last step of the cascade: when origin, layer and specificity are equal, the later declaration wins, so file load order decides the result {e3}.

**3. Fix it.** Put all CSS into layers with an explicit order. Once the layer order is established, a rule in a later layer wins even with lower specificity, because specificity and order of appearance are ignored between layers {e1}.

```css
/* The first file loaded. This line is the ordering contract for the whole project. */
@layer reset, vendor, base, components, utilities;

@import url("normalize.css") layer(reset);
@import url("lib/button.css") layer(vendor);

@layer components {
  .btn { background: var(--color-primary); } /* beats .lib-btn.lib-btn--primary:not(:disabled) */
}
```

The `@layer reset, vendor, …;` statement at the top sets the order; re-declaring a layer name later only appends rules to that layer and does not change the order {e1}. So it no longer matters which route loads which file first. `@import … layer(…)` puts the library's whole stylesheet into a layer, and `@import` must precede all other rules except `@charset` and `@layer` statements {e1}.

**4. Verify.** Remove `!important` and escalated selectors component by component, running visual regression (screenshot comparison) on the main pages after each batch; this is an experience-based approach {e7}. In Styles, the team's rule now sits in the `components` layer and overrides the rule in the `vendor` layer {e5}. Open the two routes in different orders, and the button must have the same colour.
## Trap: the obvious fix that is wrong
**Writing a heavier selector, or adding `!important` "just this once".** A heavier selector wins only until the library or another team writes a heavier one. `!important` is worse: it beats every declaration from the same origin and layer, so overriding it takes another `!important`, and when two `!important` declarations from the same origin and layer meet, specificity decides again {e4}. That Mid-level developers often pick this fix is an experience-based observation {e7}.

**Putting the team's CSS into layers but leaving the library unlayered.** Styles that are not in a layer always override styles in named and anonymous layers, for normal declarations {e1}. So the unlayered library beats all of the team's freshly "organised" code. The library has to go into a layer, for example with `@import … layer(vendor)` {e1}.
## Trade-offs
- **Migration cost.** Moving existing code into a layer lowers its priority below all CSS that is still unlayered {e1}. Migrate in order: the library and reset first, the team's code after; moving everything at once tends to flip results in unexpected places, which is an experience-based observation {e7}.
- **`!important` inside layers works in reverse.** With `!important`, the earlier-declared layer wins, and `!important` inside a layer beats `!important` outside layers {e1}. This is deliberate: base layers such as a reset use it to protect values, but anyone used to "later layer wins" will be surprised.
- **When you do not need it.** A small project with one CSS source and no third-party library can rely on file order and naming conventions; adding layers is one more concept the whole team must understand {e7}. `@layer` has worked across major browsers since March 2022, so browser support is usually no longer a reason to avoid it {e1}.
- **Layers do not solve name collisions.** Layers handle precedence, but two teams both writing `.card` still collide; you still need CSS Modules or a naming convention {e7}.
## Follow-up questions
- **Inline styles or a CSS-in-JS library setting `style="…"`: can layers help?** No. Normal inline styles beat every other normal author declaration, regardless of specificity {e3}. MDN treats inline styles as having a weight of 1-0-0-0 and says the only way to override them is `!important` {e2}. Layers only order stylesheets, they do not touch the `style` attribute.
- **The reset sets `[hidden] { display: none !important }` in the `reset` layer. Can a utility in a later layer with `!important` beat it?** No, because the order reverses for `!important`: `!important` in an earlier-declared layer beats `!important` in a later one {e1}. What can beat it is an important inline style, which beats every other author style whether important, inline or layered {e3}. To change it, edit the `reset` layer, which is the intent of the design.
- **What is the specificity of `:is(#nav, .x) .item` and of `:where(#nav) .item`?** `:is()` takes the weight of the most specific argument in its list, so it is 1-1-0 even when the element matches through `.x` {e2}. `:where()` always has weight 0-0-0, so `:where(#nav) .item` is 0-1-0 {e2}. That is why a library should write default styles inside `:where()` so users can override them easily.
- **The bundler does not keep `@import` and concatenates all CSS into one file. How do you put the library into a layer?** Wrap the library file's content in a `@layer vendor { … }` block at build time, because a named `@layer` block creates a layer just like `@import … layer()` {e1}. The exact bundler configuration depends on the tool and was not checked {e7}.
- **Do layers block animations?** No. Values from `@keyframes` beat all normal declarations {e3}. An `!important` declaration does beat an animation {e3}.
## 60-second model answer
The specificity race never ends because every win through a heavier selector or !important forces the other side higher, and !important beats every declaration from the same origin and layer {e4}. I measure with the DevTools Styles tab, which shows which declarations are overridden and which layer they belong to {e5}. The fix is cascade layers: declare the order once at the top, such as reset, vendor, components, utilities, then import the library into the vendor layer {e1}. Once the layer order is set, a rule in a later layer wins even with lower specificity, so the team writes simple selectors {e1}. File order between routes also stops mattering. The biggest trap is leaving the library unlayered, because unlayered CSS beats every layer {e1}. The trade-offs are migrating gradually, knowing that !important reverses layer order, and remembering that layers do not solve class name collisions {e7}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@layer
  ghi-chu: "MDN @layer: \"Styles that are not defined in a layer always override styles declared in named and anonymous layers.\" \"once the layer order has been established, specificity and order of appearance are ignored.\" \"The first declared layer gets the lowest priority and the last declared layer gets the highest priority. However, the priority is reversed when the !important flag is used.\" \"all important declarations within CSS layers take precedence over any important declarations declared outside of a layer\". Khai báo lại tên layer thì \"the layer order will not be changed\". \"the @import at-rule must precede all other types of rules, except @charset and @layer statements\". Baseline \"available across browsers since March 2022\"."
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Cascade/Specificity
  ghi-chu: "MDN Specificity: mỗi class, attribute selector hay pseudo-class cộng 0-1-0. \":where() and its parameters aren't counted when calculating the weight so their value is 0-0-0\". :is(), :has(), :not() tự nó không cộng trọng số, \"The specificity weight of each comes from the selector parameter in the list of selectors with the highest specificity.\" \"Think of inline styles as having a specificity weight of 1-0-0-0.\" \"The only way to override inline styles is by using !important.\""
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Cascade/Introduction
  ghi-chu: "MDN Introduction to the CSS cascade: thứ tự xét relevance, origin và importance, layer, specificity, scoping proximity, order of appearance. \"Normal inline styles take precedence over any other normal author styles, no matter the specificity of the selector.\" \"Important inline styles take precedence over all other author styles, regardless of whether they are important, inline, or layered.\" \"Property values set by animation @keyframes are more important than all normal styles\". \"Important values take precedence over animations\"."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/important
  ghi-chu: "MDN !important: \"Important declarations override all other declarations from the same origin and cascade layer.\" \"When two important declarations from the same origin and layer apply to the same element, browsers select and use the declaration with the highest specificity.\""
- id: e5
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/css/reference
  ghi-chu: "Chrome DevTools CSS features reference: \"The Styles tab shows you all of the rules that apply to an element, including declarations that\" have been overridden; tab Computed chỉ hiện CSS thật sự được áp. Mục View cascade layers: \"In the Styles tab, view the 3 cascade layers and their styles\" và bấm tên layer hoặc nút Toggle CSS layers view để xem thứ tự layer."
- id: e6
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e7
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về quy trình chuyển đổi (đếm !important làm chỉ số, visual regression, thứ tự chuyển thư viện trước), về phản xạ hay gặp của Mid-level, chi phí thêm khái niệm layer cho dự án nhỏ, việc layer không giải quyết va chạm tên, và cách cấu hình bundler. Chưa đối chiếu với nguồn chính thức.
:::
