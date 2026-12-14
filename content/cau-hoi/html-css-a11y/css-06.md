---
id: css-06
mang: html-css-a11y
tang: sau
tags: [css-in-js, css-modules, design-token, custom-property, recalculate-style]
lien-quan: [css-02, perf-03, react-04]
cap-nhat: 2026-12-14
---

:::vi
# Mở danh sách là thấy Recalculate Style dài: gỡ CSS-in-JS runtime mà không phải viết lại cả ứng dụng
## Tình huống
Đề bài: một ứng dụng quản trị lớn dùng thư viện CSS-in-JS kiểu runtime, tức thư viện sinh class và chèn rule vào thẻ `<style>` ngay lúc component render. Màn hình đơn hàng có danh sách 500 dòng, mỗi dòng nhận prop `status` và `progress` để đổi màu nhãn và độ rộng thanh tiến độ. Profile trên máy tầm trung cho thấy mỗi lần mở danh sách có một khối "Recalculate Style" khoảng 120ms, và [[INP]] [[p75]] của màn hình này khoảng 400ms {e10}.

Trong buổi họp có hai đề xuất. Một người muốn giữ thư viện, chỉ nâng lên bản mới "đã dùng `useInsertionEffect` nên hết chậm". Người kia muốn dừng mọi tính năng để viết lại toàn bộ style sang Tailwind trong một đợt.
## Câu hỏi
Vì sao CSS-in-JS runtime làm chậm thao tác này, bạn chuyển đổi theo trình tự nào để không phải dừng phát triển, và giá trị động như `progress` thì xử lý thế nào khi không còn sinh class lúc chạy?
## Sơ đồ
Trước: mỗi giá trị prop mới sinh một class mới và một rule mới chèn lúc render, nên trình duyệt phải tính lại style {e1}:

```mermaid
flowchart LR
  P["Prop progress đổi"] --> R["Component render"]
  R --> G["Thư viện sinh class mới"]
  G --> I["Chèn rule vào thẻ style lúc chạy"]
  I --> S["Trình duyệt tính lại style"]
  S --> L["Layout, paint"]
```

Sau: style tĩnh có sẵn từ lúc build, giá trị động đi qua custom property, không có rule mới nào được chèn:

```mermaid
flowchart TD
  T["Design token JSON"] --> B["Build token"]
  B --> CP["CSS custom property trong file CSS tĩnh"]
  M["CSS Modules hoặc thư viện zero-runtime"] --> F["File CSS tĩnh lúc build"]
  CP --> F
  D["Giá trị động: style inline --progress"] --> V["CSS đọc var(--progress)"]
  F --> V
  TH["data-theme dark"] -.-> CP
```
## Cách xử lý
**1. Đo.** Ghi Performance trong Chrome DevTools đúng thao tác mở danh sách, rồi chọn các khối "Recalculate Style" để xem thời gian và số phần tử bị ảnh hưởng {e9}. Bật Selector Stats nếu cần biết selector nào tốn, nhưng nó tắt mặc định vì làm bản ghi nặng hơn {e9}. Song song, mở Elements và đếm số thẻ `<style>` hay số rule trong đó trước và sau khi mở danh sách: con số tăng theo thao tác là dấu hiệu của chèn lúc chạy, đây là cách đo theo kinh nghiệm {e11}. Lấy INP p75 của màn hình từ [[RUM]] làm mốc trước khi sửa {e11}.

**2. Khoanh vùng.** Tài liệu React nói thẳng họ không khuyên chèn thẻ `<style>` lúc chạy, vì hai lý do: chèn lúc chạy buộc trình duyệt tính lại style thường xuyên hơn nhiều, và có thể rất chậm nếu chèn sai thời điểm trong vòng đời React {e1}. Chi phí tính style tệ nhất xấp xỉ số phần tử nhân số selector, vì trình duyệt phải đối chiếu từng phần tử với từng style {e9}. Với 500 dòng, mỗi giá trị `progress` khác nhau là một class khác nhau, nên số rule tăng theo dữ liệu chứ không theo số component; đây là suy luận từ cơ chế, cần xác nhận bằng số rule đếm ở bước 1 {e11}.

**3. Sửa, chuyển dần theo từng lát.**
- **Token thành custom property.** Đưa màu, khoảng cách, bo góc ra [[Design token]] và build thành [[Custom property]] trong một file CSS tĩnh. Định dạng của W3C Design Tokens Community Group coi mọi object có `$value` là một token và cho phép alias, nên tầng ngữ nghĩa (`color.status.ok`) trỏ được về tầng gốc (`green.600`) {e7}. Theme tối chỉ là đổi giá trị custom property dưới `[data-theme="dark"]`, không build lại.
- **Style tĩnh sang CSS Modules hoặc zero-runtime.** CSS Modules cho class name và animation name phạm vi cục bộ mặc định, nên hai team cùng viết `.badge` không va nhau {e2}. Nếu team muốn giữ cú pháp TypeScript, vanilla-extract viết style bằng TypeScript rồi sinh file CSS tĩnh lúc build {e3}. Bắt đầu từ component lá được dùng nhiều nhất (nhãn trạng thái, dòng bảng), vì đó là chỗ sinh nhiều class nhất; thứ tự này là kinh nghiệm {e11}.
- **Giá trị động qua custom property inline.** React khuyên, nếu dùng CSS-in-JS, thì kết hợp file CSS cho style tĩnh và inline style cho style động {e1}. Cụ thể là `style={{ "--progress": `${p}%` }}` và trong CSS `width: var(--progress)`: giá trị đổi trên phần tử, không có rule mới nào được chèn.
- **Thứ tự cascade cố định.** Khi CSS bị tách theo chunk, file tải sau có thể thắng file tải trước nếu cùng specificity, vì khi các yếu tố khác bằng nhau thì khai báo xuất hiện sau được áp dụng {e13}. Vì vậy hãy khai báo thứ tự `@layer` ngay đầu: layer khai báo trước có ưu tiên thấp nhất, layer khai báo sau có ưu tiên cao nhất {e8}. Câu `css-02` đi sâu phần này.

```css
@layer reset, tokens, components, utilities;

/* components/Progress.module.css */
@layer components {
  .bar { width: var(--progress, 0%); background: var(--color-status-ok); }
}
```

**4. Kiểm lại.** Ghi Performance lại đúng thao tác: số thẻ `<style>` và số rule không tăng sau khi tải, khối Recalculate Style ngắn đi {e9}. So INP p75 trước và sau trên RUM theo từng bản phát hành {e11}. Đo cả kích thước CSS và JS tải về: CSS có thể tăng, đổi lại JS của thư viện style giảm, nên phải nhìn tổng; đây là nhận định kinh nghiệm {e11}.
## Bẫy: cách sửa hiển nhiên mà sai
**Nâng thư viện lên bản dùng `useInsertionEffect` rồi coi như xong.** React viết rõ trong hai vấn đề của chèn lúc chạy, vấn đề thứ nhất (trình duyệt phải tính lại style thường xuyên hơn nhiều) không giải được, `useInsertionEffect` chỉ giúp giải vấn đề thứ hai (chèn sai thời điểm) {e1}. Nên với danh sách sinh hàng trăm class theo dữ liệu, khối Recalculate Style vẫn còn.

**Viết lại toàn bộ trong một đợt.** Đổi cả ứng dụng một lần nghĩa là một bản phát hành rất lớn, khó so INP trước và sau cho từng thay đổi, và khó quay lui khi có lỗi giao diện. Chuyển theo lát (token trước, rồi component lá nóng nhất) cho phép đo từng bước; đây là nhận định kinh nghiệm {e11}.

**Chuyển sang CSS Modules nhưng vẫn sinh class theo giá trị**, ví dụ tạo sẵn `.w-0` tới `.w-100` rồi ghép tên class theo `progress`. Cách này hết chèn lúc chạy, nhưng mỗi lần đổi giá trị vẫn đổi class trên phần tử và kéo theo tính lại style cho phần tử đó, trong khi custom property inline gọn hơn và không cần bảng class; đây là nhận định kinh nghiệm {e11}.
## Đánh đổi
- **Khi nào giữ CSS-in-JS runtime:** ứng dụng nhỏ, ít phần tử, không có tương tác nóng, hoặc theme do người dùng tự cấu hình đến mức không biết trước giá trị. Chi phí chuyển đổi khi đó lớn hơn lợi ích; đây là nhận định kinh nghiệm {e11}.
- **Custom property không phải miễn phí:** custom property chưa đăng ký kiểu thì trình duyệt coi như thay chuỗi, không nội suy được khi animate {e4}. Muốn transition mượt thì phải đăng ký kiểu bằng `@property` {e5}.
- **CSS Modules và utility-first:** Tailwind v4 cấu hình trực tiếp trong CSS thay vì file cấu hình JavaScript, và đưa mọi design token thành biến CSS mặc định {e6}. Nó cũng tự xếp output vào `@layer theme, base, components, utilities` {e6}. Đổi lại markup dài hơn và dễ trôi khỏi token nếu dùng giá trị tùy ý; đây là nhận định kinh nghiệm {e11}.
- **Token là hợp đồng giữa các nền tảng:** đổi tên token làm vỡ mọi nơi dùng nó, nên cần version và changelog như một package; đây là nhận định kinh nghiệm {e11}.
## Câu đào sâu
- **Thư viện đã dùng `useInsertionEffect` rồi, sao vẫn chậm?** Vì React chỉ nói `useInsertionEffect` giúp vấn đề chèn sai thời điểm, còn việc trình duyệt phải tính lại style nhiều hơn thì "không giải được" {e1}.
- **Animate `--progress` cho mượt được không?** Chưa đăng ký thì không: custom property thường hành xử như thay chuỗi, còn custom property đăng ký qua Properties and Values API thì trình duyệt nội suy được {e4}. MDN có đúng ví dụ đăng ký `--progress` kiểu `<percentage>` bằng `@property` rồi animate nó lên 100% {e5}.
- **Design token khác biến Sass ở đâu?** Biến Sass bị biên dịch mất hết, không còn trong CSS chạy trên trình duyệt {e12}. Token là dữ liệu JSON độc lập nền tảng, có alias {e7}, được build ra custom property sống lúc chạy, nên đổi theme không cần build lại, và cùng nguồn đó build được cho iOS, Android.
- **CSS Modules có tự giải chuyện ghi đè giữa module không?** Không. CSS Modules chỉ giải va chạm tên bằng phạm vi cục bộ {e2}. Ai thắng khi hai rule cùng trúng một phần tử vẫn do cascade quyết định, và rule không nằm trong layer luôn thắng rule trong layer {e8}. Vì vậy phải định thứ tự layer, và CSS cũ chưa chuyển nên đưa vào một layer thấp, nếu không nó sẽ thắng mọi thứ đã xếp layer {e8}.
- **Đang chuyển dở, nửa CSS-in-JS nửa CSS Modules, hai bên ghi đè nhau lung tung thì sao?** Bọc phần CSS-in-JS cũ vào một layer khai báo trước, để style mới trong layer sau luôn thắng bất kể thứ tự tải {e8}. Thư viện có cho đặt layer cho style nó chèn hay không thì tùy thư viện, cần kiểm tài liệu của chính thư viện đó; đây là điểm chưa kiểm {e11}.
## Trả lời mẫu 60 giây
Màn hình chậm vì thư viện CSS-in-JS runtime sinh class mới theo từng giá trị prop và chèn rule lúc render, và React nói rõ việc chèn lúc chạy buộc trình duyệt tính lại style nhiều hơn {e1}. Tôi đo bằng Performance panel, xem khối Recalculate Style và số phần tử bị ảnh hưởng {e9}. Nâng thư viện lên bản dùng useInsertionEffect không đủ, vì React nói vấn đề tính lại style là không giải được {e1}. Tôi chuyển dần: token thành custom property, style tĩnh sang CSS Modules từ component lá nóng nhất, giá trị động truyền bằng custom property inline, và cố định thứ tự cascade bằng layer {e2} {e8}. Đánh đổi là CSS tải về có thể tăng và custom property muốn animate thì phải đăng ký bằng @property {e4}. Kiểm lại bằng INP p75 trên RUM theo từng bản phát hành {e11}.
:::

:::en
# Opening a list shows a long Recalculate Style: removing runtime CSS-in-JS without rewriting the whole app
## Scenario
Problem statement: a large admin app uses a runtime CSS-in-JS library, meaning the library generates classes and injects rules into a `<style>` tag while components render. The orders screen has a 500-row list, and each row takes `status` and `progress` props that change the badge color and the progress bar width. A profile on a mid-range machine shows a "Recalculate Style" block of about 120ms each time the list opens, and the [[INP]] [[p75]] for this screen is about 400ms {e10}.

Two proposals come up in the meeting. One person wants to keep the library and just upgrade to a new version that "uses `useInsertionEffect`, so it is no longer slow". The other wants to stop all feature work and rewrite every style to Tailwind in one go.
## Question
Why does runtime CSS-in-JS make this interaction slow, in what order would you migrate so development does not stop, and how do you handle dynamic values like `progress` once you no longer generate classes at runtime?
## Diagram
Before: every new prop value generates a new class and a new rule injected during render, so the browser has to recalculate styles {e1}:

```mermaid
flowchart LR
  P["progress prop changes"] --> R["Component renders"]
  R --> G["Library generates a new class"]
  G --> I["Inject a rule into a style tag at runtime"]
  I --> S["Browser recalculates styles"]
  S --> L["Layout, paint"]
```

After: static styles exist from build time, dynamic values go through a custom property, and no new rule is injected:

```mermaid
flowchart TD
  T["Design token JSON"] --> B["Token build"]
  B --> CP["CSS custom properties in a static CSS file"]
  M["CSS Modules or a zero-runtime library"] --> F["Static CSS file at build time"]
  CP --> F
  D["Dynamic value: inline style --progress"] --> V["CSS reads var(--progress)"]
  F --> V
  TH["data-theme dark"] -.-> CP
```
## How to approach it
**1. Measure.** Record a Chrome DevTools Performance trace of exactly the list-opening interaction, then select the "Recalculate Style" blocks to see the duration and the number of elements affected {e9}. Turn on Selector Stats if you need to know which selectors are expensive, but it is off by default because it adds overhead to the recording {e9}. In parallel, open Elements and count the `<style>` tags or the rules inside them before and after opening the list: a number that grows with interaction is the sign of runtime injection, and this is an experience-based way to measure {e11}. Take the screen's INP p75 from [[RUM]] as the baseline before changing anything {e11}.

**2. Narrow it down.** The React docs say plainly they do not recommend runtime `<style>` tag injection, for two reasons: runtime injection forces the browser to recalculate styles a lot more often, and it can be very slow if it happens at the wrong time in the React lifecycle {e1}. The worst-case cost of style calculation is roughly the number of elements multiplied by the number of selectors, because the browser has to check each element against every style {e9}. With 500 rows, each distinct `progress` value is a distinct class, so the rule count grows with the data rather than with the number of components; this is an inference from the mechanism that the rule count from step 1 must confirm {e11}.

**3. Fix it, migrating slice by slice.**
- **Tokens become custom properties.** Move colors, spacing and radii into [[Design token]]s and build them into [[Custom property]] declarations in a static CSS file. The W3C Design Tokens Community Group format treats any object with a `$value` as a token and allows aliases, so the semantic tier (`color.status.ok`) can point to the base tier (`green.600`) {e7}. Dark theme is just different custom property values under `[data-theme="dark"]`, with no rebuild.
- **Static styles move to CSS Modules or zero-runtime.** CSS Modules scope class names and animation names locally by default, so two teams both writing `.badge` do not collide {e2}. If the team wants to keep TypeScript syntax, vanilla-extract writes styles in TypeScript and generates static CSS files at build time {e3}. Start with the most-used leaf components (status badges, table rows), since that is where most classes are generated; this order is experience-based {e11}.
- **Dynamic values go through an inline custom property.** React recommends that, if you use CSS-in-JS, you combine CSS files for static styles with inline styles for dynamic styles {e1}. Concretely that is `style={{ "--progress": `${p}%` }}` with `width: var(--progress)` in CSS: the value changes on the element, and no new rule is injected.
- **A fixed cascade order.** When CSS is split into chunks, a file loaded later can beat one loaded earlier at equal specificity, because when everything else is equal the last declaration in style order is applied {e13}. So declare the `@layer` order up front: the first declared layer gets the lowest priority and the last declared gets the highest {e8}. Question `css-02` goes deeper into this.

```css
@layer reset, tokens, components, utilities;

/* components/Progress.module.css */
@layer components {
  .bar { width: var(--progress, 0%); background: var(--color-status-ok); }
}
```

**4. Verify.** Record the same interaction again: the number of `<style>` tags and rules no longer grows after load, and the Recalculate Style block is shorter {e9}. Compare INP p75 before and after on RUM per release {e11}. Measure both CSS and JS download size: CSS may grow while the style library's JS shrinks, so look at the total; this is an experience-based observation {e11}.
## Trap: the obvious fix that is wrong
**Upgrading the library to a version that uses `useInsertionEffect` and calling it done.** React states that of the two problems with runtime injection, the first (the browser recalculating styles a lot more often) is not solvable, and `useInsertionEffect` only helps with the second (injecting at the wrong time) {e1}. So with a list that generates hundreds of data-driven classes, the Recalculate Style block is still there.

**Rewriting everything in one go.** Changing the whole app at once means one very large release, makes it hard to compare INP before and after for each change, and is hard to roll back when there is a visual bug. Migrating in slices (tokens first, then the hottest leaf components) lets you measure each step; this is an experience-based observation {e11}.

**Moving to CSS Modules but still generating classes per value**, for example predefining `.w-0` to `.w-100` and building the class name from `progress`. That stops runtime injection, but every value change still swaps a class on the element and triggers a style recalculation for it, while an inline custom property is simpler and needs no class table; this is an experience-based observation {e11}.
## Trade-offs
- **When to keep runtime CSS-in-JS:** a small app with few elements, no hot interactions, or user-configured themes so open-ended that values are not known in advance. The migration cost then outweighs the benefit; this is an experience-based observation {e11}.
- **Custom properties are not free:** an unregistered custom property behaves like string substitution, so the browser cannot interpolate it during an animation {e4}. For a smooth transition you have to register its type with `@property` {e5}.
- **CSS Modules versus utility-first:** Tailwind v4 is configured directly in CSS instead of a JavaScript config file, and exposes every design token as a CSS variable by default {e6}. It also arranges its output into `@layer theme, base, components, utilities` {e6}. In return, markup gets longer and it is easy to drift away from tokens with arbitrary values; this is an experience-based observation {e11}.
- **Tokens are a cross-platform contract:** renaming a token breaks every place that uses it, so it needs versioning and a changelog like a package; this is an experience-based observation {e11}.
## Follow-up questions
- **The library already uses `useInsertionEffect`, so why is it still slow?** Because React only says `useInsertionEffect` helps with injecting at the wrong time, while the browser recalculating styles more often "is not solvable" {e1}.
- **Can you animate `--progress` smoothly?** Not unregistered: a plain custom property behaves like string substitution, while one registered through the Properties and Values API can be interpolated by the browser {e4}. MDN has exactly this example, registering `--progress` as `<percentage>` with `@property` and animating it to 100% {e5}.
- **How is a design token different from a Sass variable?** Sass variables are all compiled away and are not in the CSS the browser runs {e12}. A token is platform-independent JSON data with aliases {e7}, built into custom properties that live at runtime, so switching theme needs no rebuild, and the same source can build for iOS and Android.
- **Do CSS Modules solve overrides between modules by themselves?** No. CSS Modules only solve name collisions through local scope {e2}. Which rule wins when two rules hit the same element is still decided by the cascade, and styles outside any layer always override styles in layers {e8}. So you must set the layer order, and old CSS not yet migrated should go into a low layer, otherwise it beats everything that is layered {e8}.
- **Mid-migration, half CSS-in-JS and half CSS Modules, and the two override each other unpredictably?** Wrap the old CSS-in-JS output in a layer declared first, so new styles in later layers always win regardless of load order {e8}. Whether the library lets you put its injected styles in a layer depends on the library and must be checked in its own docs; this point is unverified {e11}.
## 60-second model answer
The screen is slow because the runtime CSS-in-JS library generates a new class per prop value and injects rules during render, and React says runtime injection forces the browser to recalculate styles more often {e1}. I measure with the Performance panel, looking at the Recalculate Style blocks and how many elements they affect {e9}. Upgrading to a version that uses useInsertionEffect is not enough, because React says the recalculation problem is not solvable that way {e1}. I migrate gradually: tokens become custom properties, static styles move to CSS Modules starting with the hottest leaf components, dynamic values go through inline custom properties, and the cascade order is fixed with layers {e2} {e8}. The trade-off is that downloaded CSS may grow, and custom properties you want to animate must be registered with @property {e4}. I verify with INP p75 on RUM, release by release {e11}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useInsertionEffect
  ghi-chu: "Mục về CSS-in-JS: \"We don’t recommend runtime style tag injection for two reasons\" (nguyên văn có thẻ style trong code): chèn lúc chạy buộc trình duyệt tính lại style thường xuyên hơn nhiều, và có thể rất chậm nếu sai thời điểm trong vòng đời React. Khuyên dùng file CSS cho style tĩnh, inline style cho style động. \"The first problem is not solvable, but useInsertionEffect helps you solve the second problem.\""
- id: e2
  loai: nguon
  url: https://github.com/css-modules/css-modules
  ghi-chu: README định nghĩa CSS Module là file CSS mà mọi class name và animation name có phạm vi cục bộ mặc định ("class names and animation names are scoped locally by default").
- id: e3
  loai: nguon
  url: https://vanilla-extract.style/
  ghi-chu: "Trang chủ vanilla-extract: \"Zero-runtime Stylesheets in TypeScript\", viết class, biến và theme phạm vi cục bộ bằng TypeScript rồi sinh file CSS tĩnh lúc build, \"All styles generated at build time\"."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_properties_and_values_API
  ghi-chu: MDN nói đăng ký custom property qua Properties and Values API chắc chắn hơn khai báo thường khi transition và animate, vì trình duyệt nội suy được giá trị đã đăng ký kiểu, còn thuộc tính khai báo bằng hai gạch ngang hành xử giống thay chuỗi.
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/@property
  ghi-chu: MDN mô tả @property dùng để định nghĩa tường minh custom property (kiểm kiểu, giá trị mặc định, có kế thừa hay không), và có ví dụ "Animating a custom property value" đăng ký --progress kiểu percentage rồi animate lên 100%.
- id: e6
  loai: nguon
  url: https://tailwindcss.com/blog/tailwindcss-v4
  ghi-chu: Bài phát hành Tailwind CSS v4.0 (January 22, 2025) nêu CSS-first configuration (cấu hình trong CSS thay vì file JavaScript), đưa mọi design token thành biến CSS mặc định, và output dùng "@layer theme, base, components, utilities".
- id: e7
  loai: nguon
  url: https://www.designtokens.org/TR/2025.10/format/
  ghi-chu: Định dạng Design Tokens 2025.10 của W3C Design Tokens Community Group nói "An object with a $value property is a token", và một giá trị có thể có nhiều tên qua alias.
- id: e8
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/@layer
  ghi-chu: MDN @layer nói layer khai báo trước có ưu tiên thấp nhất, layer khai báo sau có ưu tiên cao nhất, thứ tự khai báo ban đầu quyết định ưu tiên, và style không nằm trong layer luôn ghi đè style trong layer (với khai báo thường).
- id: e9
  loai: nguon
  url: https://web.dev/articles/reduce-the-scope-and-complexity-of-style-calculations
  ghi-chu: web.dev hướng dẫn chọn khối Recalculate Style trong Performance panel để xem thời gian và số phần tử bị ảnh hưởng, nói chi phí tệ nhất xấp xỉ số phần tử nhân số selector, và Selector Stats tắt mặc định vì làm bản ghi nặng hơn.
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách đo số rule, thứ tự chuyển đổi theo lát, theo dõi INP trên RUM, cân kích thước CSS và JS, khi nào giữ CSS-in-JS, quản lý token như package, và khả năng đặt layer cho style của từng thư viện. Chưa đo trên ứng dụng thật.
- id: e12
  loai: nguon
  url: https://sass-lang.com/documentation/variables/
  ghi-chu: "Tài liệu biến của Sass, mục so sánh với CSS variables: \"Sass variables are all compiled away by Sass.\""
- id: e13
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_cascade/Cascade
  ghi-chu: MDN Cascade, bước Order of appearance, nói khi các giá trị cạnh tranh có selector cùng specificity và cùng scoping proximity thì khai báo cuối cùng theo thứ tự style được áp dụng.
:::
