---
id: perf-03
mang: hieu-nang
tang: sau
tags: [inp, react, debounce, virtualization, devtools]
lien-quan: []
cap-nhat: 2026-11-27
---

:::vi
# Gõ vào ô tìm kiếm thấy khựng, INP 480ms
## Tình huống
Giả sử dữ liệu đo từ người dùng thật cho thấy [[INP]] ở [[p75]] của trang tìm kiếm là 480 ms {e1}. Người dùng than ô tìm kiếm khựng mỗi lần gõ, và mỗi phím lại lọc một danh sách kết quả có hàng nghìn dòng.

Theo web.dev, INP được đánh giá ở p75: từ 200 ms trở xuống là tốt, trên 200 ms tới 500 ms là cần cải thiện, trên 500 ms là kém {e1}. Vậy 480 ms đang ở nhóm "cần cải thiện" và chỉ còn cách ngưỡng kém một chút {e1}.
## Câu hỏi
Bạn chẩn đoán theo thứ tự nào, sửa thế nào, và tránh cách sửa nào?
## Sơ đồ
Giải phẫu một lần gõ phím. INP tính cả khoảng từ lúc bấm phím tới khi khung hình kế tiếp được vẽ, không chỉ phần chạy JavaScript {e1}.

```mermaid
flowchart LR
  K[Phím bấm] --> I[Độ trễ đầu vào]
  I --> P["Xử lý sự kiện: lọc + dựng toàn bộ danh sách (long task)"]
  P --> R["Độ trễ hiển thị: style, layout, paint"]
  R --> F[Khung hình kế tiếp]
  P -.- N[INP đo toàn bộ khoảng này]
  style P stroke-width:3px
```

Cây quyết định khi chẩn đoán:

```mermaid
flowchart TD
  A[Throttle CPU 4x, ghi Performance] --> B{Long task trong trình xử lý sự kiện?}
  B -->|Có| C[React Profiler: component nào render?]
  B -->|Không| H[Xem độ trễ hiển thị: kích thước DOM, layout]
  C --> D{Việc đó có cần chạy ngay mỗi phím không?}
  D -->|Không| E["useDeferredValue / startTransition"]
  D -->|Không| G[Debounce request]
  D -->|Có nhưng quá nhiều dòng| V[Virtualization]
```
## Cách xử lý
**Hiểu INP đo gì trước đã.** INP theo dõi mọi tương tác click, chạm và bấm phím trên trang, rồi lấy tương tác chậm nhất, chỉ bỏ một giá trị cao nhất cho mỗi 50 tương tác {e1}. Nghĩa là chỉ riêng ô tìm kiếm chậm cũng đủ kéo INP của cả trang lên, dù các nút khác đều nhanh {e1}.

Một tương tác có ba phần: độ trễ đầu vào (chờ trước khi callback đầu tiên được chạy), thời gian xử lý (chạy hết các event callback), và độ trễ hiển thị (từ lúc callback xong tới khi khung hình kế tiếp hiện ra) {e1}. Mỗi phần có cách tối ưu riêng, nên phải biết phần nào đang phình ra rồi mới sửa {e2}.

Sau đó đi theo thứ tự:

1. **Tái hiện trên máy mình.** Mở tab Performance của Chrome DevTools và bật CPU throttling, ví dụ 4x slowdown, để gần với máy yếu của người dùng hơn {e3}. Throttling tính tương đối theo máy của bạn và không giả lập đúng CPU điện thoại, nên số đo ở đây chỉ dùng để so trước và sau khi sửa {e3}.
2. **Tìm [[Long task]] trên [[Main thread]].** Ghi profile trong lúc gõ vài phím. Long task là khoảng thời gian luồng chính bận liên tục từ 50 ms trở lên {e4}. DevTools đánh dấu long task bằng tam giác đỏ {e3}. Nếu mỗi phím ứng với một long task, mở nó ra xem bên trong là hàm lọc, React render hay layout.
3. **Dùng React Profiler để biết component nào.** Tab Profiler của React Developer Tools, hoặc component `<Profiler>`, cho biết phần nào của cây được render và render mất bao lâu ở mỗi lần cập nhật {e5}. Chỉ sau bước này mới chọn cách sửa.

Repro đi kèm cho thấy đúng cơ chế này: với cùng 20 000 mục, ô lọc và vẽ lại toàn bộ danh sách ngay trong trình xử lý sự kiện có tương tác chậm nhất trên 200 ms khi CPU chậm 4 lần, còn ô debounce 150 ms và chỉ vẽ 100 dòng thì dưới 100 ms {e6}.

Cách sửa chia hai nhóm, cộng một bước kiểm lại:

- **Đừng chặn phím gõ.** State của ô nhập vẫn cập nhật ngay, còn danh sách kết quả render từ `useDeferredValue(query)`, hoặc cập nhật kết quả được bọc trong `startTransition` {e7} {e8}. Render bị hoãn có thể bị ngắt: có phím mới thì React bỏ lần render đang dở, xử lý phím trước rồi render lại {e7} {e8}.
- **Làm ít việc hơn.** [[Debounce]] cho request mạng, vì `useDeferredValue` tự nó không ngăn request thừa {e7}. Với danh sách dài, dùng [[Virtualization]] qua thư viện windowing như `react-window` để giảm số node DOM được tạo ra {e10}. DOM càng lớn thì mỗi lần cập nhật giao diện càng tốn, tức độ trễ hiển thị càng dài {e2}.
- **Đo lại.** Profile lại với cùng mức throttle, rồi theo dõi p75 INP ở dữ liệu thật, vì INP được đánh giá trên số đo từ người dùng thật chứ không phải trên máy dev {e1}.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa "hiển nhiên" là rải `useMemo` và `memo` khắp nơi mà không đo. `useMemo` chỉ trả lại giá trị đã cache khi dependency không đổi, còn dependency đổi thì nó tính lại {e9}. Với ô tìm kiếm, mỗi phím đều làm `query` đổi, nên việc lọc vẫn chạy lại và long task vẫn còn nguyên. Chính react.dev khuyên dùng profiler của React Developer Tools để xem component nào thật sự đáng memo, thay vì đoán {e9}.

Bẫy thứ hai là đưa chính state của ô nhập vào transition. react.dev ghi rõ cập nhật trong transition không dùng để điều khiển text input, vì transition không chặn còn ô nhập cần cập nhật đồng bộ {e8}. Cách đúng là giữ ô nhập cập nhật bình thường, chỉ hoãn phần danh sách, bằng hai state riêng hoặc bằng `useDeferredValue` {e8}.
## Đánh đổi
- `useDeferredValue` không có độ trễ cố định như debounce: máy mạnh thì danh sách cập nhật gần như ngay, máy yếu thì danh sách "chạy theo sau" ô nhập, và lần render hoãn có thể bị ngắt {e7}. Nhưng nó không tự giảm số request mạng, nên request vẫn cần debounce {e7}.
- Debounce bắt người dùng chờ đúng một khoảng cố định trước khi thấy kết quả, kể cả trên máy mạnh {e11}.
- Virtualization làm Ctrl+F của trình duyệt không tìm thấy các dòng chưa render, và cần cẩn thận với trình đọc màn hình và các dòng có chiều cao không đều {e12}.
- Trong lúc chờ, người dùng nhìn thấy kết quả cũ, nên cần một tín hiệu "đang cập nhật", ví dụ làm mờ danh sách khi `query !== deferredQuery` {e7}.
## Câu đào sâu
- Phân biệt input delay và presentation delay: mỗi loại thường do đâu gây ra?
- Khi nào đưa việc lọc sang web worker là đáng, và khi nào nó không giúp gì?
- Đo INP ngoài thực tế bằng gì, và làm sao biết tương tác nào là tương tác chậm nhất?
- `useDeferredValue` khác `startTransition` ở chỗ nào, khi nào chọn cái nào?
- Danh sách có dòng cao thay đổi theo nội dung thì virtualize thế nào?
## Trả lời mẫu 60 giây
INP 480 ms ở p75 là nhóm cần cải thiện, chỉ còn cách ngưỡng kém 500 ms một chút {e1}. Tôi không đoán mà đo theo thứ tự. Đầu tiên tái hiện trong tab Performance với CPU throttling để giả lập máy yếu {e3}. Sau đó tìm long task ứng với mỗi phím gõ và xem nó nằm ở phần xử lý sự kiện hay phần hiển thị {e1}. Rồi dùng React Profiler để biết component nào render và mất bao lâu {e5}. Cách sửa thường là để ô nhập cập nhật ngay, còn danh sách kết quả thì dùng `useDeferredValue` hoặc `startTransition` để render bị hoãn và có thể bị ngắt {e7}. Request mạng thì debounce, danh sách dài thì virtualize để giảm số node DOM {e10}. Cái bẫy là rải `useMemo` khắp nơi: `query` đổi mỗi phím nên việc lọc vẫn chạy lại {e9}. Cuối cùng đo lại và theo dõi p75 INP ở dữ liệu thật {e1}.
:::

:::en
# Typing in the search box feels janky, INP 480ms
## Scenario
Suppose field data from real users shows that the [[p75]] [[INP]] of the search page is 480 ms {e1}. Users complain that the search box stutters as they type, and every keystroke re-filters a result list with thousands of rows.

According to web.dev, INP is assessed at p75: 200 ms or less is good, above 200 ms up to 500 ms needs improvement, and above 500 ms is poor {e1}. So 480 ms sits in "needs improvement", just short of the poor threshold {e1}.
## Question
In what order do you diagnose this, how do you fix it, and which fix do you avoid?
## Diagram
Anatomy of one keystroke. INP covers the whole span from the key press until the next frame is painted, not only the JavaScript part {e1}.

```mermaid
flowchart LR
  K[Key press] --> I[Input delay]
  I --> P["Event handling: filter + build the whole list (long task)"]
  P --> R["Presentation delay: style, layout, paint"]
  R --> F[Next frame]
  P -.- N[INP measures this whole span]
  style P stroke-width:3px
```

Decision tree for the diagnosis:

```mermaid
flowchart TD
  A[Throttle CPU 4x, record Performance] --> B{Long task in the event handler?}
  B -->|Yes| C[React Profiler: which components render?]
  B -->|No| H[Check presentation delay: DOM size, layout]
  C --> D{Does that work need to run on every keystroke?}
  D -->|No| E["useDeferredValue / startTransition"]
  D -->|No| G[Debounce the request]
  D -->|Yes, but too many rows| V[Virtualization]
```
## How to approach it
**First, know what INP measures.** INP observes every click, tap and key press on the page and reports the slowest interaction, ignoring only one highest value for every 50 interactions {e1}. That means one slow search box is enough to drag up the INP of the whole page, even if every other control is fast {e1}.

An interaction has three parts: input delay (waiting before the first callback runs), processing duration (running all event callbacks), and presentation delay (from the end of the callbacks until the next frame is presented) {e1}. Each part has its own optimizations, so find out which one is growing before you change anything {e2}.

Then work in order:

1. **Reproduce it locally.** Open the Performance panel in Chrome DevTools and turn on CPU throttling, for example 4x slowdown, to get closer to the weaker devices your users have {e3}. Throttling is relative to your own machine and cannot truly simulate a phone CPU, so treat these numbers as a before-and-after comparison only {e3}.
2. **Find the [[Long task]] on the [[Main thread]].** Record a profile while typing a few characters. A long task is any uninterrupted period where the main thread is busy for 50 ms or longer {e4}. DevTools marks long tasks with a red triangle {e3}. If every keystroke lines up with a long task, open it and see what is inside: the filter function, React rendering, or layout.
3. **Use the React Profiler to find the component.** The Profiler tab in React Developer Tools, or the `<Profiler>` component, tells you what rendered and how long it took for each update {e5}. Only after this step do you pick a fix.

The accompanying repro shows exactly this mechanism: with the same 20,000 items, the box that filters and re-renders the whole list inside the event handler has a slowest interaction above 200 ms at 4x CPU slowdown, while the box that debounces by 150 ms and renders only 100 rows stays below 100 ms {e6}.

The fixes fall into two groups, plus a final check:

- **Don't block the keystroke.** Keep the input state updating immediately, and render the result list from `useDeferredValue(query)`, or wrap the result update in `startTransition` {e7} {e8}. The deferred render is interruptible: when a new keystroke arrives, React abandons the render in progress, handles the keystroke, then renders again {e7} {e8}.
- **Do less work.** [[Debounce]] the network request, because `useDeferredValue` on its own does not prevent extra requests {e7}. For long lists, use [[Virtualization]] through a windowing library such as `react-window` to cut the number of DOM nodes created {e10}. A larger DOM makes every rendering update more expensive, which means a longer presentation delay {e2}.
- **Measure again.** Re-profile with the same throttling, then watch p75 INP in field data, because INP is assessed on measurements from real users, not on a developer laptop {e1}.
## Trap: the obvious fix that is wrong
The "obvious" fix is to sprinkle `useMemo` and `memo` everywhere without measuring. `useMemo` only returns the cached value when its dependencies have not changed, and recalculates when they do {e9}. In a search box, every keystroke changes `query`, so the filter still re-runs and the long task is still there. react.dev itself recommends using the React Developer Tools profiler to see which components actually benefit from memoization, instead of guessing {e9}.

The second trap is putting the input's own state into a transition. react.dev states that transition updates can't be used to control text inputs, because transitions are non-blocking while an input must update synchronously {e8}. The right shape is to let the input update normally and defer only the list, either with two separate state variables or with `useDeferredValue` {e8}.
## Trade-offs
- `useDeferredValue` has no fixed delay like debounce: on a fast device the list updates almost immediately, on a slow one it "lags behind" the input, and the deferred render can be interrupted {e7}. But it does not reduce network requests by itself, so requests still need a debounce {e7}.
- Debounce makes users wait a fixed interval before they see results, even on a fast machine {e11}.
- Virtualization means the browser's Ctrl+F cannot find rows that are not rendered, and it needs care with screen readers and rows of uneven height {e12}.
- While waiting, users see stale results, so you need an "updating" signal, for example dimming the list while `query !== deferredQuery` {e7}.
## Follow-up questions
- How do input delay and presentation delay differ, and what usually causes each?
- When is moving the filtering into a web worker worth it, and when does it not help?
- How do you measure INP in the field, and how do you find which interaction is the slowest?
- How do `useDeferredValue` and `startTransition` differ, and when do you pick each?
- How do you virtualize a list whose row heights depend on content?
## 60-second model answer
A p75 INP of 480 ms is in the needs-improvement band, just under the poor threshold of 500 ms {e1}. I wouldn't guess, I'd measure in order. First I reproduce it in the Performance panel with CPU throttling to approximate a slower device {e3}. Then I look for a long task on each keystroke and check whether the time goes into event processing or into presentation {e1}. Next I use the React Profiler to see which components render and how long they take {e5}. The usual fix is to let the input update right away and render the results from useDeferredValue or inside startTransition, so that render is deferred and interruptible {e7}. I debounce the network request and virtualize the long list to cut DOM nodes {e10}. The trap is sprinkling useMemo everywhere, because the query changes on every keystroke, so the filter runs anyway {e9}. Finally I measure again and watch p75 INP in field data {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/articles/inp
- id: e2
  loai: nguon
  url: https://web.dev/articles/optimize-inp
- id: e3
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/performance/reference
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongTaskTiming
- id: e5
  loai: nguon
  url: https://react.dev/reference/react/Profiler
- id: e6
  loai: chay
  repro: repro/perf-03/
- id: e7
  loai: nguon
  url: https://react.dev/reference/react/useDeferredValue
- id: e8
  loai: nguon
  url: https://react.dev/reference/react/useTransition
- id: e9
  loai: nguon
  url: https://react.dev/reference/react/useMemo
- id: e10
  loai: nguon
  url: https://developer.chrome.com/docs/lighthouse/performance/dom-size
- id: e11
  loai: chua-kiem
  ghi-chu: Suy ra từ định nghĩa debounce. Trang react.dev về useDeferredValue có so sánh "debounce phải chọn một độ trễ cố định" nhưng không nói thẳng về máy mạnh.
- id: e12
  loai: chua-kiem
  ghi-chu: Kinh nghiệm chung về danh sách ảo hoá. Trang web.dev về react-window không nhắc tới Ctrl+F hay trình đọc màn hình.
:::
