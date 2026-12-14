---
id: web-02
mang: trinh-duyet
tang: sau
tags: [layout-thrashing, forced-reflow, compositor, will-change, content-visibility, inp]
lien-quan: [web-01, perf-03]
cap-nhat: 2026-12-14
---

:::vi
# Bấm "Mở rộng tất cả" trên bảng 2 000 dòng thì đứng hình: layout thrashing, và vì sao will-change cho mọi dòng không cứu được
## Tình huống
Đề bài: trang quản trị có bảng 2 000 dòng, mỗi dòng có phần chi tiết thu gọn. Nút "Mở rộng tất cả" chạy đoạn code sau:

```js
for (const row of rows) {
  const detail = row.querySelector('.detail');
  detail.style.height = `${detail.scrollHeight}px`; // đọc chiều cao thật rồi ghi ngay
  row.classList.add('expanded');
}
```

Dữ liệu [[RUM]] cho thấy [[INP]] của thao tác này khoảng 900 ms ở p75, và trên điện thoại tầm trung trang đứng hình rõ rệt {e9}. Một thành viên đề xuất thêm `will-change: transform` cho mọi `.row` "để GPU lo phần vẽ".
## Câu hỏi
Điều gì làm thao tác này chậm? Bạn đo, khoanh vùng và sửa thế nào, và vì sao đề xuất `will-change` cho mọi dòng không giải quyết vấn đề?
## Sơ đồ
Đọc xen ghi trong vòng lặp ép trình duyệt tính layout ở mỗi vòng, còn gom đọc trước rồi ghi sau chỉ cần một lần layout {e1}:

```mermaid
sequenceDiagram
  participant JS as Vòng lặp JS
  participant R as Rendering engine
  Note over JS,R: Đọc xen ghi
  JS->>R: ghi style dòng 1
  JS->>R: đọc scrollHeight dòng 2
  R-->>JS: áp style và tính layout ngay rồi mới trả số
  JS->>R: ghi style dòng 2
  JS->>R: đọc scrollHeight dòng 3
  R-->>JS: lại tính layout
  Note over JS,R: Gom đọc rồi ghi
  JS->>R: đọc scrollHeight của mọi dòng
  JS->>R: ghi style của mọi dòng
  R->>R: tính layout một lần khi dựng khung kế tiếp
```

Mỗi loại thay đổi đi qua bao nhiêu bước của pipeline:

```mermaid
flowchart LR
  JS["JS đổi style"] --> ST["Style"]
  ST --> LY["Layout"]
  LY --> PT["Paint"]
  PT --> CP["Composite"]
  G["height, width, top, left"] -.->|"cần layout"| LY
  T["transform, opacity trên layer riêng"] -.->|"chỉ compositor"| CP
```
## Cách xử lý
**1. Đo.** Ghi trace trong Performance panel lúc bấm nút. DevTools có insight Forced Reflow để chỉ ra các chỗ [[Forced synchronous layout]] {e1}. Trong trace, tìm task dài của handler click, bên trong là chuỗi khối Layout nối đuôi nhau. Ở người dùng thật, Long Animation Frames API có thuộc tính `forcedStyleAndLayoutDuration` cho biết tổng thời gian script bị ép tính style và layout {e5}. Thuộc tính này còn experimental và chưa chạy trên mọi trình duyệt phổ biến, nên chỉ có số từ trình duyệt Chromium {e5}.

**2. Khoanh vùng.** Mỗi vòng ghi `style.height` rồi vòng sau đọc `scrollHeight`, một thuộc tính nằm trong danh sách buộc trình duyệt tính layout đồng bộ {e11}. Để trả lời phép đọc, trình duyệt phải áp thay đổi style vừa ghi và chạy layout trước, đúng mẫu mà web.dev gọi là [[Layout thrashing]]: chuyện này xảy ra ở mọi vòng lặp {e1}. Layout gần như luôn có phạm vi toàn tài liệu, nên bảng càng nhiều phần tử thì mỗi lần layout càng đắt {e1}. 2 000 dòng nhân với một lần layout mỗi vòng là lý do task kéo dài; con số cụ thể phải lấy từ trace của chính trang này.

**3. Sửa.** Tách pha đọc và pha ghi: đọc mọi giá trị trước, rồi ghi hàng loạt, đúng cách web.dev khuyên {e1}.

```js
const details = rows.map((row) => row.querySelector('.detail'));
const heights = details.map((d) => d.scrollHeight);          // pha đọc
details.forEach((d, i) => { d.style.height = `${heights[i]}px`; }); // pha ghi
rows.forEach((row) => row.classList.add('expanded'));
```

Bảng dài thì thêm `content-visibility: auto` cho các khối dòng: trình duyệt bỏ qua việc dựng hình (gồm layout và paint) của khối không liên quan tới người dùng cho tới khi cần {e4}. Đi kèm `contain-intrinsic-size` để giữ chỗ, giảm nhảy layout khi nội dung bị bỏ qua {e4}.

**4. Kiểm lại.** Ghi lại trace: insight Forced Reflow không còn trỏ vào handler này và chỉ còn một khối Layout cho thao tác {e1}. Sau khi deploy, theo dõi INP p75 của thao tác và `forcedStyleAndLayoutDuration` trên Chromium {e5}.
## Bẫy: cách sửa hiển nhiên mà sai
**Thêm `will-change: transform` cho mọi dòng.** Thứ đắt ở đây là layout do JavaScript ép ra, không phải composite. Đổi `height` là đổi thuộc tính hình học, nên vẫn phải tính layout {e1}. Chỉ `transform` và `opacity` là xử lý được bởi riêng [[Compositor]] {e2}. Đưa phần tử lên layer riêng không đổi được điều đó. Tệ hơn, mỗi layer tốn bộ nhớ và chi phí quản lý; trên máy ít bộ nhớ, tác động xấu có thể lớn hơn lợi ích {e2}. MDN gọi `will-change` là phương án cuối cho vấn đề hiệu năng đang có, và dùng cho quá nhiều phần tử có thể làm trang chậm hơn {e3}. `will-change: opacity` còn tạo stacking context ngay từ đầu, có thể đổi cách các lớp chồng lên nhau {e3}.

**Bọc phần ghi trong `requestAnimationFrame` cho "đúng khung hình".** `requestAnimationFrame` không tự chữa thrashing. Ví dụ của web.dev chạy trong `requestAnimationFrame`, đổi class rồi đọc `offsetHeight`, và trình duyệt vẫn phải áp style và chạy layout trước khi trả số {e1}. Thứ tự đọc rồi ghi mới là chỗ sửa {e1}.
## Đánh đổi
- **Gom đọc rồi ghi** đòi tách code thành hai pha, khó hơn khi phép ghi của phần tử này ảnh hưởng tới phép đọc của phần tử kia. Thường không cần áp style rồi mới đọc, giá trị layout của khung trước là đủ {e1}. Nếu thật sự cần số sau khi đổi, chấp nhận đúng một lần layout ép, không phải một lần mỗi vòng.
- **`content-visibility: auto`** giữ nội dung trong DOM và cây accessibility, find-in-page và tab vẫn hoạt động {e4}. Nhưng nó không giảm số node trong DOM. Với danh sách cực lớn, [[Virtualization]] gỡ hẳn node nên tiết kiệm hơn, đổi lại phải tự lo focus và find-in-page; đây là nhận định kinh nghiệm {e10}.
- **Animate bằng `transform`** thay cho `height` mượt hơn vì không cần layout và paint {e2}. Nhưng `transform: scale` làm méo nội dung con, nên mở rộng hàng thường phải dùng kỹ thuật FLIP để chuyển animation đắt sang `transform` {e2}. Chi phí code cao hơn đổi trực tiếp `height`; đây là nhận định kinh nghiệm {e10}.
- **Layer riêng** đáng dùng cho vài phần tử sắp animate, bật bằng script trước khi animate và tắt sau, như ví dụ của MDN {e3}.
## Câu đào sâu
- **Chỉ đọc `offsetHeight` có gây reflow không?** Không nhất thiết. Khi JavaScript chạy, mọi giá trị layout của khung trước đã có sẵn để đọc {e1}. Phép đọc chỉ ép layout khi trước đó có thay đổi style chưa được áp {e1}. Vấn đề là đọc xen kẽ với ghi.
- **Bảng là component React, thư viện đo kích thước gọi `getBoundingClientRect()` cho từng dòng mỗi lần render thì sao?** Đó là thrashing ẩn trong thư viện: `getBoundingClientRect()` nằm trong danh sách các API buộc trình duyệt tính style và layout đồng bộ khi được gọi, cùng nhóm với `scrollHeight` {e11}. Nó chỉ thật sự tốn khi trước đó có style chưa được áp {e1}. Thay việc chủ động đọc bằng `ResizeObserver`, API báo khi kích thước content box hay border box của phần tử thay đổi {e6}. Việc đây là hướng sửa tốt hơn là nhận định kinh nghiệm {e10}.
- **Trên máy dev không chậm, chỉ người dùng máy yếu than thì làm sao chứng minh?** Bật CPU throttling khi ghi trace để giống máy yếu {e7}. Ngoài thực tế thì dựa vào INP p75 và `forcedStyleAndLayoutDuration`, nhưng thuộc tính này chỉ có trên Chromium {e5}.
- **Vì sao animate `transform` vẫn mượt khi main thread bận?** Animation không được composite cần nhiều việc hơn và dễ giật trên điện thoại yếu hoặc khi main thread đang chạy việc nặng {e2}. `transform` và `opacity` trên layer riêng thì compositor xử lý được một mình {e2}.
- **Ngân sách thời gian của một khung là bao nhiêu?** Để cuộn và animation mượt, mọi việc trên main thread, gồm tính style, reflow và paint, phải dưới 16,67 ms {e8}.
## Trả lời mẫu 60 giây
Thao tác chậm vì layout thrashing: vòng lặp ghi chiều cao một dòng rồi đọc scrollHeight của dòng sau, nên mỗi vòng trình duyệt phải áp style và tính lại layout của cả tài liệu {e1}. Tôi xác nhận bằng insight Forced Reflow trong Performance panel, và ở người dùng thật bằng forcedStyleAndLayoutDuration của Long Animation Frames trên Chromium {e1} {e5}. Cách sửa là gom mọi phép đọc lên trước rồi ghi hàng loạt, để chỉ còn một lần layout, và thêm content-visibility auto cho các khối ngoài màn hình {e1} {e4}. Gắn will-change cho mọi dòng không giúp gì vì đổi chiều cao vẫn cần layout, còn mỗi layer tốn bộ nhớ, và MDN coi will-change là phương án cuối {e2} {e3}. Đánh đổi là code tách hai pha khó viết hơn, và danh sách cực lớn vẫn cần virtualization {e10}.
:::

:::en
# "Expand all" on a 2,000-row table freezes the page: layout thrashing, and why will-change on every row does not help
## Scenario
Problem statement: an admin page has a 2,000-row table, each row with a collapsed detail section. The "Expand all" button runs this code:

```js
for (const row of rows) {
  const detail = row.querySelector('.detail');
  detail.style.height = `${detail.scrollHeight}px`; // read the real height, write it right away
  row.classList.add('expanded');
}
```

[[RUM]] data shows the [[INP]] of this interaction is about 900 ms at p75, and on mid-range phones the page visibly freezes {e9}. A teammate proposes adding `will-change: transform` to every `.row` "so the GPU handles the drawing".
## Question
What makes this interaction slow? How do you measure, narrow down and fix it, and why does the `will-change` on every row proposal not solve the problem?
## Diagram
Interleaving reads and writes in a loop forces the browser to compute layout on every iteration, while batching reads and then writes needs a single layout {e1}:

```mermaid
sequenceDiagram
  participant JS as JS loop
  participant R as Rendering engine
  Note over JS,R: Interleaved read and write
  JS->>R: write style of row 1
  JS->>R: read scrollHeight of row 2
  R-->>JS: applies styles and runs layout now, then returns the number
  JS->>R: write style of row 2
  JS->>R: read scrollHeight of row 3
  R-->>JS: runs layout again
  Note over JS,R: Batched reads then writes
  JS->>R: read scrollHeight of every row
  JS->>R: write style of every row
  R->>R: runs layout once when building the next frame
```

How many pipeline steps each kind of change goes through:

```mermaid
flowchart LR
  JS["JS changes style"] --> ST["Style"]
  ST --> LY["Layout"]
  LY --> PT["Paint"]
  PT --> CP["Composite"]
  G["height, width, top, left"] -.->|"needs layout"| LY
  T["transform, opacity on own layer"] -.->|"compositor only"| CP
```
## How to approach it
**1. Measure.** Record a trace in the Performance panel while clicking the button. DevTools has a Forced Reflow insight that points to [[Forced synchronous layout]] {e1}. In the trace, look for the long task of the click handler, containing a chain of Layout blocks back to back. For real users, the Long Animation Frames API has a `forcedStyleAndLayoutDuration` property giving the total time a script spent on forced style and layout {e5}. The property is still experimental and does not work in some of the most widely used browsers, so you only get numbers from Chromium browsers {e5}.

**2. Narrow it down.** Each iteration writes `style.height` and the next one reads `scrollHeight`, a property on the list of those that make the browser compute layout synchronously {e11}. To answer the read, the browser must apply the style change just written and run layout first, exactly the pattern web.dev calls [[Layout thrashing]]: it happens on every single iteration {e1}. Layout is almost always scoped to the entire document, so the more elements the table has, the more each layout costs {e1}. 2,000 rows times one layout per iteration is why the task runs long; the actual numbers must come from this page's own trace.

**3. Fix it.** Separate the read phase from the write phase: read every value first, then write in a batch, exactly as web.dev advises {e1}.

```js
const details = rows.map((row) => row.querySelector('.detail'));
const heights = details.map((d) => d.scrollHeight);          // read phase
details.forEach((d, i) => { d.style.height = `${heights[i]}px`; }); // write phase
rows.forEach((row) => row.classList.add('expanded'));
```

For a long table, add `content-visibility: auto` to row blocks: the browser skips rendering work (including layout and painting) for blocks that are not relevant to the user until needed {e4}. Pair it with `contain-intrinsic-size` to reserve space and reduce layout shift while content is skipped {e4}.

**4. Verify.** Record the trace again: the Forced Reflow insight should no longer point at this handler and the interaction should show a single Layout block {e1}. After deploying, track the p75 INP of the interaction and `forcedStyleAndLayoutDuration` on Chromium {e5}.
## Trap: the obvious fix that is wrong
**Adding `will-change: transform` to every row.** The expensive part here is layout forced by JavaScript, not compositing. Changing `height` changes a geometric property, so layout is still required {e1}. Only `transform` and `opacity` can be handled by the [[Compositor]] alone {e2}. Promoting the element to its own layer does not change that. Worse, every layer requires memory and management; on devices with limited memory the harm can outweigh the benefit {e2}. MDN calls `will-change` a last resort for existing performance problems, and applying it to too many elements can make the page slower {e3}. `will-change: opacity` also creates a stacking context up front, which can change how layers stack {e3}.

**Wrapping the writes in `requestAnimationFrame` "to match the frame".** `requestAnimationFrame` does not cure thrashing by itself. The web.dev example runs inside `requestAnimationFrame`, adds a class and then reads `offsetHeight`, and the browser still has to apply styles and run layout before returning the number {e1}. Reading before writing is the actual fix {e1}.
## Trade-offs
- **Batching reads then writes** forces code into two phases, harder when one element's write affects another element's read. Usually you do not need to apply styles and then query; the previous frame's layout values are enough {e1}. If you truly need the value after a change, accept exactly one forced layout, not one per iteration.
- **`content-visibility: auto`** keeps content in the DOM and the accessibility tree, and find-in-page and tab order still work {e4}. But it does not reduce the number of DOM nodes. For huge lists, [[Virtualization]] removes nodes entirely and saves more, at the cost of handling focus and find-in-page yourself; this is an experience-based observation {e10}.
- **Animating with `transform`** instead of `height` is smoother because it needs no layout or paint {e2}. But `transform: scale` distorts child content, so expanding a row usually needs the FLIP technique to remap an expensive animation to `transform` {e2}. That costs more code than changing `height` directly; this is an experience-based observation {e10}.
- **Own layers** are worth it for a few elements about to animate, turned on by script before the animation and off after it, as in MDN's example {e3}.
## Follow-up questions
- **Does just reading `offsetHeight` cause a reflow?** Not necessarily. While JavaScript runs, all layout values from the previous frame are available to query {e1}. A read only forces layout when there is a style change that has not been applied yet {e1}. The problem is interleaving reads with writes.
- **The table is a React component and a sizing library calls `getBoundingClientRect()` for every row on every render: what then?** That is hidden thrashing inside the library: `getBoundingClientRect()` is on the list of APIs that make the browser calculate style and layout synchronously when called, in the same group as `scrollHeight` {e11}. It only really costs something when there are style changes not yet applied {e1}. Replace active reads with `ResizeObserver`, the API that reports changes to an element's content box or border box size {e6}. That this is the better fix is an experience-based observation {e10}.
- **It is not slow on the dev machine, only users on weak devices complain: how do you prove it?** Turn on CPU throttling when recording the trace to mimic a weak device {e7}. In the field, rely on p75 INP and `forcedStyleAndLayoutDuration`, but that property only exists in Chromium {e5}.
- **Why does a `transform` animation stay smooth while the main thread is busy?** Non-composited animations need more work and can be janky on low-end phones or while heavy tasks run on the main thread {e2}. `transform` and `opacity` on their own layer can be handled by the compositor alone {e2}.
- **What is the time budget of a frame?** For smooth scrolling and animation, everything on the main thread, including style calculation, reflow and paint, must take less than 16.67 ms {e8}.
## 60-second model answer
The interaction is slow because of layout thrashing: the loop writes one row's height and then reads the next row's scrollHeight, so on every iteration the browser must apply styles and recompute layout for the whole document {e1}. I confirm it with the Forced Reflow insight in the Performance panel, and for real users with forcedStyleAndLayoutDuration from Long Animation Frames on Chromium {e1} {e5}. The fix is to batch all reads first and then write in one go, so only one layout remains, and to add content-visibility auto to off-screen blocks {e1} {e4}. Adding will-change to every row does not help, because changing height still needs layout, every layer costs memory, and MDN treats will-change as a last resort {e2} {e3}. The trade-off is that two-phase code is harder to write, and very large lists still need virtualization {e10}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing
  ghi-chu: "web.dev: đổi thuộc tính hình học như width, height, left, top cần layout; layout gần như luôn có phạm vi toàn tài liệu; đổi style rồi đọc offsetHeight ép forced synchronous layout, kể cả trong requestAnimationFrame; giá trị layout của khung trước có sẵn để đọc; vòng lặp đọc offsetWidth rồi ghi style gây layout ở mọi vòng (layout thrashing); cách sửa là đọc trước rồi ghi; DevTools có insight Forced Reflow."
- id: e2
  loai: nguon
  url: https://web.dev/articles/stick-to-compositor-only-properties-and-manage-layer-count
  ghi-chu: "web.dev: chỉ transform và opacity xử lý được bởi riêng compositor, phần tử cần ở layer riêng; animation không composite dễ giật trên điện thoại yếu hoặc khi main thread bận; mỗi layer tốn bộ nhớ và quản lý, trên máy ít bộ nhớ có thể hại nhiều hơn lợi; nhắc kỹ thuật FLIP để chuyển animation sang transform."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/will-change
  ghi-chu: "MDN: will-change là phương án cuối cho vấn đề hiệu năng đang có, không dùng để phòng xa; dùng cho quá nhiều phần tử có thể làm trang chậm hơn; will-change: opacity tạo stacking context ngay từ đầu; nên bật và tắt bằng script quanh lúc thay đổi."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/content-visibility
  ghi-chu: "MDN: content-visibility auto cho phép bỏ qua việc dựng hình (gồm layout và paint) của phần tử không liên quan tới người dùng; nội dung vẫn trong DOM, cây accessibility, vẫn dùng được với find-in-page và tab; contain-intrinsic-size giúp giảm nhảy layout."
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/PerformanceScriptTiming/forcedStyleAndLayoutDuration
  ghi-chu: "MDN: forcedStyleAndLayoutDuration của PerformanceScriptTiming (Long Animation Frames API) trả tổng thời gian script xử lý forced layout/style; trang ghi Limited availability, không chạy trên một số trình duyệt phổ biến, và Experimental."
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver
  ghi-chu: MDN nói ResizeObserver báo thay đổi kích thước content box hoặc border box của một Element.
- id: e7
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/performance/reference
  ghi-chu: Tài liệu Performance panel có mục Throttle the CPU while recording để giả lập CPU chậm khi ghi trace, và gợi ý hiệu chỉnh preset cho máy tầm thấp và tầm trung.
- id: e8
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work
  ghi-chu: "MDN: để cuộn và animation mượt, mọi việc trên main thread, gồm tính style, reflow và paint, phải dưới 16,67 ms."
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: "Nhận định kinh nghiệm: so sánh content-visibility với virtualization, chi phí code của FLIP, và việc dùng ResizeObserver thay cho đọc kích thước chủ động. Chưa kiểm bằng repro."
- id: e11
  loai: nguon
  url: https://gist.github.com/paulirish/5d52fb081b3570c81e3a
  ghi-chu: "Danh sách What forces layout/reflow của Paul Irish: các thuộc tính và phương thức liệt kê, gồm elem.getBoundingClientRect() và elem.scrollHeight, khi gọi trong JavaScript buộc trình duyệt tính style và layout đồng bộ."
:::
