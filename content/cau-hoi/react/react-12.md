---
id: react-12
mang: react
tang: sau
tags: [react, use-deferred-value, debounce, inp, concurrent]
lien-quan: [react-13, perf-03]
cap-nhat: 2026-12-07
---

:::vi
# Ô lọc danh sách lớn bị khựng: debounce hay useDeferredValue?
## Tình huống
Giả sử một trang quản trị có ô lọc trên danh sách 5 000 sản phẩm đã tải sẵn ở client, mỗi phím gõ lọc lại và render lại cả danh sách, đồng thời gọi API lấy gợi ý tìm kiếm theo từ khóa. Dữ liệu đo từ người dùng thật cho thấy [[INP]] ở [[p75]] của trang là 380 ms, và người dùng than gõ bị khựng {e16}. Đây là số liệu giả định của đề bài {e16}.

Trong buổi review, một người đề xuất [[Debounce]] 300 ms cho ô lọc: chờ người dùng ngừng gõ rồi mới lọc {e16}. Người khác đề xuất `useDeferredValue`: ô nhập cập nhật ngay, danh sách render theo một giá trị "trễ" do React tự điều phối {e1}.
## Câu hỏi
Hai cách này khác nhau ở cơ chế nào, chọn cách nào cho phần render danh sách và cách nào cho phần gọi API, khi nào cần cả hai, và bạn đo thế nào để chứng minh lựa chọn đúng?
## Sơ đồ
Với `useDeferredValue`, React render lại trước với giá trị cũ, rồi render nền với giá trị mới; phím gõ mới làm React bỏ lần render nền đang dở, xử lý phím, rồi render nền lại {e1}. Repro đo được đúng trình tự này {e2}:

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant R as React
  participant L as "Danh sách (memo)"
  U->>R: "Gõ 'a'"
  R->>R: "Render khẩn: ô nhập = 'a', danh sách giữ giá trị cũ"
  R->>L: "Render nền với 'a' (nhường luồng định kỳ)"
  U->>R: "Gõ 'ab' giữa chừng"
  R--xL: "Bỏ render 'a', không commit, effect không chạy"
  R->>R: "Render khẩn: ô nhập = 'ab'"
  R->>L: "Render nền lại từ đầu với 'ab'"
  L-->>U: "Commit danh sách 'ab'"
```

Chọn công cụ theo chỗ tốn thời gian:

```mermaid
flowchart TD
  A["Gõ phím chậm: ghi Performance, CPU 4x"] --> B{"Thời gian nằm ở đâu?"}
  B -->|"Render React (Profiler chỉ ra component)"| C["useDeferredValue + danh sách bọc memo"]
  B -->|"Không phải render: request, tính toán trong handler"| D["Debounce hoặc throttle"]
  C --> E{"Có gọi mạng theo từ khóa?"}
  E -->|Có| F["Thêm debounce cho request, bỏ response cũ"]
  E -->|Không| G["Đo lại tương tác"]
  F --> G
  C --> H{"Một lần render vẫn quá nặng?"}
  H -->|Có| I["Giảm việc: virtualization, lọc rẻ hơn"]
```
## Cách xử lý
**1. Đo.** Mở tab Performance của Chrome DevTools, bật CPU throttling 4x slowdown, ghi lại trong lúc gõ vài phím {e5}. Throttling tính tương đối theo máy của bạn, nên số đo ở đây chỉ dùng để so trước và sau khi sửa {e6}. Track Interactions đánh tam giác đỏ cho tương tác trên 200 ms, và tooltip của từng tương tác tách ra input delay, processing time và presentation delay {e6}. INP được tính từ cả ba phần đó: chờ trước khi callback chạy, chạy callback, và từ lúc callback xong tới khi khung hình kế tiếp được vẽ {e4}.

**2. Khoanh vùng.** Tab Profiler của React Developer Tools hoặc component `<Profiler>` cho biết component nào render và mất bao lâu ở mỗi lần cập nhật {e8}. React Performance tracks trên tab Performance có track Scheduler tách việc theo mức ưu tiên: Blocking là cập nhật đồng bộ có thể do tương tác của người dùng, Transition là việc không chặn chạy nền {e7}. Câu hỏi quyết định là: chi phí nằm trong lúc render hay không. react.dev ghi rõ nếu việc cần tối ưu không xảy ra trong lúc render thì debounce và throttle vẫn hữu ích {e1}.

**3. Sửa.** Hai việc tách riêng:

- **Phần render danh sách: `useDeferredValue`.** State của ô nhập cập nhật bình thường, danh sách nhận `deferredQuery` và phải được bọc `memo`, nếu không nó vẫn render lại cùng ô nhập ở mỗi phím và việc hoãn mất tác dụng {e1}. `useDeferredValue` không có độ trễ cố định: máy nhanh thì lần render nền xong gần như ngay, máy chậm thì danh sách "chạy theo sau" ô nhập tương ứng với độ chậm của máy {e1}. Lần render nền ngắt được, và các cập nhật do sự kiện như gõ phím sẽ ngắt nó và được ưu tiên hơn {e1}.
- **Phần gọi API: debounce.** `useDeferredValue` tự nó không ngăn request thừa {e1}. Debounce gom các lần gọi sát nhau thành một lần, chạy sau khi các lần gọi ngừng lại trong một khoảng thời gian {e11}. Vì response có thể về không đúng thứ tự đã gửi, effect gọi mạng cần bỏ kết quả cũ, ví dụ bằng biến `ignore` đặt thành `true` trong cleanup {e9}, hoặc hủy hẳn request bằng [[AbortController]] {e10}. Debounce đặt trên `query` của ô nhập, và effect gọi API chạy theo giá trị đã debounce ở component giữ `query`, không theo `deferredQuery`; repro viết đúng như vậy {e2}. Effect theo `deferredQuery` mà không debounce sẽ chạy mỗi khi một lần render nền commit, vì render nền chỉ chạy Effect khi đã commit {e1}.
- **Báo cho người dùng biết kết quả đang cũ**, ví dụ làm mờ danh sách khi `query !== deferredQuery` {e1}.

Repro đi kèm đo cơ chế bên dưới trên React 19.3.1 với danh sách 300 dòng, mỗi dòng bận CPU 1 ms {e2}. Một phím gõ chen vào giữa lúc danh sách đang render phải chờ luồng chính khoảng 260–275 ms khi không tối ưu và cả khi dùng debounce 300 ms, nhưng chỉ vài ms khi dùng `useDeferredValue` {e2}. Với `useDeferredValue`, lần render dở bị bỏ sau khoảng 50 dòng, không được commit, và effect gọi API của nó không chạy {e2}. Trên danh sách rẻ (máy nhanh), `useDeferredValue` cập nhật danh sách chỉ sau vài ms, còn debounce luôn chờ trên 300 ms {e2}. Gõ "react" từng phím cách nhau 150 ms thì chỉ `useDeferredValue` vẫn gửi 5 request, thêm debounce 300 ms cho riêng request thì còn 1 {e2}.

**4. Kiểm lại.** Ghi lại profile với cùng mức throttle và so track Interactions trước và sau {e6}. Sau khi phát hành, theo dõi p75 INP từ dữ liệu người dùng thật, vì INP là chỉ số trên tương tác của người dùng thật: từ 200 ms trở xuống là tốt {e4}. Profiler bị tắt trong bản build production theo mặc định {e8}. Vì vậy, để quy INP ở field về đúng tương tác, dùng bản attribution của thư viện web-vitals: `onINP` trả `interactionTarget` là CSS selector của phần tử gây ra INP, cùng `inputDelay`, `processingDuration` và `presentationDelay` {e18}. Từ bản 4, thư viện còn kèm các entry của Long Animation Frames API (LoAF) gắn với tương tác đó {e18}.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa hiển nhiên là "debounce ô lọc là xong". Nó giảm số lần lọc, nhưng react.dev chỉ ra rằng debounce và throttle vẫn gây giật vì chúng chặn luồng: chúng chỉ dời thời điểm lần render chặn phím gõ {e1}. Repro cho thấy đúng điều đó: khi timer của debounce bắn, lần render 300 dòng chạy một mạch, và một phím gõ đến giữa chừng phải chờ trên 250 ms, gần như y hệt khi không tối ưu {e2}. web.dev cũng liệt kê timer là một trong những nguồn gây input delay, khi tương tác phải chờ luồng chính đang bận {e3}. Trên máy nhanh, debounce còn bắt người dùng chờ đủ độ trễ đã chọn dù việc render chỉ tốn vài ms {e2}.

Bẫy ngược lại là nghĩ `useDeferredValue` thay được debounce ở mọi chỗ. Nó không làm bản thân lần render danh sách nhanh hơn, chỉ báo cho React rằng render đó được phép hạ ưu tiên {e1}. Nó cũng không giảm request: react.dev ghi rõ trong ví dụ của họ vẫn có một request cho mỗi phím gõ, thứ được hoãn là việc hiển thị kết quả chứ không phải request {e1}. Và nếu quên bọc danh sách trong `memo`, danh sách vẫn render lại ngay ở mỗi phím {e1}.
## Đánh đổi
- **Khi nào không dùng `useDeferredValue`:** khi chi phí không nằm trong render, như request mạng, vì react.dev ghi rõ việc không nằm trong render thì debounce và throttle vẫn hữu ích, ví dụ để gửi ít request hơn {e1}. Khi giá trị truyền vào là object tạo mới trong mỗi lần render, vì mỗi lần render nó khác nhau và gây render nền thừa {e1}. Khi cập nhật đã nằm trong transition, vì lúc đó `useDeferredValue` trả luôn giá trị mới và không tạo render nền {e1}.
- **Giá của `useDeferredValue`:** máy chậm thì danh sách hiển thị kết quả cũ một lúc, nên cần chỉ báo "đang cập nhật" {e1}. Nó không làm bản thân lần render danh sách nhanh hơn {e1}. Nếu một lần render đã quá nặng thì phải giảm việc, ví dụ virtualization: chỉ render phần người dùng đang thấy, giúp cả render lẫn cuộn nhanh hơn {e19}. Cái giá của virtualization là khi cuộn nhanh có thể chớp khoảng trống trước khi dòng mới hiện ra, nên phải render dư một số dòng ngoài cửa sổ (overscan) để giảm {e19}. Thư viện ảo hóa cũng cần được cho biết kích thước dòng, ví dụ react-window trong bài web.dev nhận chiều cao, chiều rộng và kích thước dòng qua prop {e19}.
- **Giá của debounce:** phải chọn một độ trễ cố định {e1}. Người dùng chờ ít nhất khoảng đó trên mọi máy, và khi timer bắn thì việc nặng vẫn chặn luồng chính {e2}.
- **Dùng cả hai** khi có gọi mạng: `useDeferredValue` cho phần render, debounce cho request {e1}. Cái giá là thêm code dọn dẹp timer và xử lý response về sai thứ tự {e9}.
## Câu đào sâu
- **Throttle khác debounce thế nào?** [[Throttle]] đảm bảo thao tác vẫn chạy đều với tần suất tối đa khi lời gọi diễn ra liên tục, còn debounce chờ tới khi lời gọi ngừng hẳn một khoảng thời gian {e12}. MDN lấy ví dụ throttle cho hàm nghe sự kiện `scroll` tốn CPU, vì sự kiện này có thể bắn ở mỗi pixel cuộn {e12}. Còn ví dụ điển hình của debounce là phản hồi khi người dùng gõ: đợi người dùng ngừng gõ rồi mới lọc kết quả hay đưa gợi ý {e11}.
- **`useDeferredValue` khác `startTransition` ở đâu?** Chỉ bọc được một cập nhật trong transition khi bạn có hàm `set` của state đó; nếu giá trị đến từ prop hay custom Hook thì dùng `useDeferredValue` {e13}. Không đưa state của ô nhập vào transition, vì cập nhật trong transition không dùng để điều khiển text input {e13}.
- **Khi dùng cả hai, debounce đặt trên `query` hay `deferredQuery`, effect gọi API nằm ở đâu, đặt sai thì sao?** Debounce đặt trên `query`, effect gọi API chạy theo giá trị đã debounce ở component giữ `query`, còn `deferredQuery` chỉ dùng để render; cách đặt này chỉ gửi 1 request khi gõ "react" trong repro {e2}. Nếu effect gọi API nằm trong danh sách theo `deferredQuery` mà không debounce, mỗi lần render nền commit sẽ chạy effect, vì render nền chỉ chạy Effect khi đã commit {e1}. Repro đo được 5 request cho 5 phím cách nhau 150 ms trong trường hợp đó {e2}. Còn nếu debounce trước rồi đưa giá trị đã debounce vào `useDeferredValue`, giá trị mới đến từ callback của timer chứ không từ sự kiện gõ phím, giống như giá trị đẩy về từ WebSocket {e2}. Điều này quan trọng vì react.dev nói cập nhật do sự kiện như gõ phím sẽ ngắt render nền {e1}, và bài phát hành React 18 nói transition bị ngắt khi có cập nhật khẩn hơn như click hay bấm phím {e14}. Trong repro, `setState` gọi từ callback của timer không ngắt được render nền đang dở: render đó chạy hết rồi mới tới giá trị mới {e2}. Repro chỉ kiểm điều này trên React 19.3.1 chạy trong jsdom {e2}.
- **Background render bị suspend thì người dùng thấy gì?** `useDeferredValue` tích hợp với `<Suspense>`: nếu render nền với giá trị mới bị suspend, người dùng không thấy fallback mà thấy giá trị cũ cho tới khi dữ liệu về {e1}.
- **Lab đã đẹp nhưng p75 INP ở field vẫn cao sau khi phát hành, Profiler không chạy ở production, làm sao quy INP về đúng ô lọc?** Profiler bị tắt trong bản build production theo mặc định {e8}. Thu thập dữ liệu field bằng bản attribution của web-vitals: `interactionTarget` là CSS selector của phần tử gây ra INP, nên lọc theo selector của ô lọc {e18}. Sau đó so `inputDelay`, `processingDuration` và `presentationDelay` để biết nên tập trung vào phần nào của tương tác {e18}. Input delay xảy ra khi luồng chính đang bận xử lý một task khác lúc người dùng tương tác, và mỗi entry LoAF trong `longAnimationFrameEntries` có danh sách script liên quan, kèm URL của script nơi khung hình dài bắt đầu {e18}.
## Trả lời mẫu 60 giây
Debounce và useDeferredValue giải hai việc khác nhau. Debounce chờ một khoảng cố định sau khi ngừng gõ, nên làm ít việc hơn, nhưng khi timer bắn thì lần render danh sách vẫn chạy một mạch và chặn phím gõ tiếp theo {e1}. useDeferredValue không có độ trễ cố định: ô nhập cập nhật ngay, danh sách bọc memo render nền theo tốc độ của máy, và phím gõ mới làm React bỏ lần render dở {e1}. Trong repro, phím chen vào chờ khoảng 260 ms với debounce nhưng chỉ vài ms với useDeferredValue {e2}. Tôi đo bằng tab Performance có CPU throttling và đọc input delay trên track Interactions {e6}. Phần render dùng useDeferredValue, còn request thì vẫn debounce, vì useDeferredValue không giảm request {e1}. Cái giá là kết quả cũ hiện ra một lúc, nên tôi thêm chỉ báo đang cập nhật {e1}. Cuối cùng tôi theo dõi p75 INP ở dữ liệu thật {e4}.
:::

:::en
# A big filtered list stutters while typing: debounce or useDeferredValue?
## Scenario
Suppose an admin page has a filter box over a list of 5,000 products already loaded on the client: every keystroke re-filters and re-renders the whole list, and also calls an API for search suggestions based on the query. Field data from real users shows the page's [[p75]] [[INP]] is 380 ms, and users complain that typing stutters {e16}. These are numbers assumed for this scenario {e16}.

In the review, one engineer proposes a 300 ms [[Debounce]] on the filter box: wait until the user stops typing, then filter {e16}. Another proposes `useDeferredValue`: the input updates immediately, and the list renders from a "lagging" value that React schedules itself {e1}.
## Question
How do the two approaches differ mechanically, which one do you pick for rendering the list and which for the API call, when do you need both, and how do you measure to prove the choice is right?
## Diagram
With `useDeferredValue`, React first re-renders with the old value, then renders in the background with the new value; a new keystroke makes React abandon the background render in progress, handle the keystroke, and start the background render again {e1}. The repro measures exactly this sequence {e2}:

```mermaid
sequenceDiagram
  participant U as User
  participant R as React
  participant L as "List (memo)"
  U->>R: "Types 'a'"
  R->>R: "Urgent render: input = 'a', list keeps the old value"
  R->>L: "Background render with 'a' (yields periodically)"
  U->>R: "Types 'ab' midway"
  R--xL: "Abandons the 'a' render: no commit, no effects"
  R->>R: "Urgent render: input = 'ab'"
  R->>L: "Background render restarts with 'ab'"
  L-->>U: "Commits the 'ab' list"
```

Pick the tool by where the time goes:

```mermaid
flowchart TD
  A["Slow keystrokes: record Performance, CPU 4x"] --> B{"Where is the time spent?"}
  B -->|"React rendering (Profiler names the component)"| C["useDeferredValue + list wrapped in memo"]
  B -->|"Not rendering: requests, work in the handler"| D["Debounce or throttle"]
  C --> E{"Network call per query?"}
  E -->|Yes| F["Add a debounce for the request, drop stale responses"]
  E -->|No| G["Measure the interaction again"]
  F --> G
  C --> H{"Is a single render still too heavy?"}
  H -->|Yes| I["Do less work: virtualization, cheaper filtering"]
```
## How to approach it
**1. Measure.** Open the Performance panel in Chrome DevTools, turn on CPU throttling at 4x slowdown, and record while typing a few characters {e5}. Throttling is relative to your own machine, so treat these numbers only as a before-and-after comparison {e6}. The Interactions track marks interactions over 200 ms with a red triangle, and each interaction's tooltip splits it into input delay, processing time and presentation delay {e6}. INP is built from those three parts: waiting before the callbacks run, running the callbacks, and the time from the end of the callbacks until the next frame is presented {e4}.

**2. Narrow it down.** The Profiler tab in React Developer Tools, or the `<Profiler>` component, tells you which components rendered and how long each update took {e8}. React Performance tracks in the Performance panel include a Scheduler track that splits work by priority: Blocking is synchronous updates that could have been started by user interactions, Transition is non-blocking work that happens in the background {e7}. The deciding question is whether the cost is inside rendering or not. react.dev states that if the work you are optimizing does not happen during rendering, debouncing and throttling are still useful {e1}.

**3. Fix.** Two separate jobs:

- **Rendering the list: `useDeferredValue`.** The input state updates normally, the list receives `deferredQuery` and must be wrapped in `memo`, otherwise it re-renders together with the input on every keystroke and deferring achieves nothing {e1}. `useDeferredValue` has no fixed delay: on a fast device the background render finishes almost immediately, on a slow one the list "lags behind" the input in proportion to how slow the device is {e1}. The background render is interruptible, and updates caused by events such as typing interrupt it and take priority {e1}.
- **The API call: debounce.** `useDeferredValue` does not by itself prevent extra network requests {e1}. Debouncing consolidates calls that happen close together into a single call that runs once the calls have stopped for a period of time {e11}. Because responses can arrive in a different order than they were sent, the effect that fetches must drop stale results, for example with an `ignore` variable set to `true` in cleanup {e9}, or cancel the request outright with an [[AbortController]] {e10}. The debounce sits on the input's `query`, and the effect that calls the API runs on the debounced value in the component that holds `query`, not on `deferredQuery`; the repro is written exactly this way {e2}. An effect keyed on `deferredQuery` without a debounce runs every time a background render commits, because the background render fires Effects only once it is committed {e1}.
- **Tell the user the results are stale**, for example by dimming the list while `query !== deferredQuery` {e1}.

The accompanying repro measures the underlying mechanism on React 19.3.1 with a 300-row list where each row burns 1 ms of CPU {e2}. A keystroke arriving while the list is rendering waits for the main thread about 260–275 ms with no optimization and also with a 300 ms debounce, but only a few ms with `useDeferredValue` {e2}. With `useDeferredValue`, the unfinished render is abandoned after about 50 rows, is never committed, and its API effect never runs {e2}. On a cheap list (a fast device), `useDeferredValue` updates the list after only a few ms, while the debounce always waits more than 300 ms {e2}. Typing "react" one key every 150 ms still sends 5 requests with `useDeferredValue` alone, and only 1 once a 300 ms debounce is added for the request {e2}.

**4. Verify.** Record again with the same throttling and compare the Interactions track before and after {e6}. After release, watch p75 INP from real-user data, because INP is measured on real users' interactions: 200 ms or less is good {e4}. Profiling is disabled in the production build by default {e8}. So to attribute field INP to the right interaction, use the attribution build of the web-vitals library: `onINP` reports `interactionTarget`, a CSS selector for the element that produced the INP, along with `inputDelay`, `processingDuration` and `presentationDelay` {e18}. Since version 4, the library also includes the Long Animation Frames API (LoAF) entries associated with that interaction {e18}.
## Trap: the obvious fix that is wrong
The obvious fix is "just debounce the filter box". It cuts the number of filter runs, but react.dev points out that debouncing and throttling still produce a janky experience because they are blocking: they merely postpone the moment when rendering blocks the keystroke {e1}. The repro shows exactly that: when the debounce timer fires, the 300-row render runs in one go, and a keystroke arriving midway waits more than 250 ms, almost the same as with no optimization {e2}. web.dev also lists timers among the causes of input delay, when an interaction has to wait for a busy main thread {e3}. On a fast device, the debounce also makes the user wait the full chosen delay even though rendering takes only a few ms {e2}.

The opposite trap is thinking `useDeferredValue` replaces debounce everywhere. It does not make the list's render itself faster, it only tells React that the render can be deprioritized {e1}. It does not reduce requests either: react.dev states that its example still makes one request per keystroke, and what gets deferred is displaying results, not the requests themselves {e1}. And if you forget to wrap the list in `memo`, the list still re-renders immediately on every keystroke {e1}.
## Trade-offs
- **When not to use `useDeferredValue`:** when the cost is not in rendering, such as network requests, because react.dev states that for work outside rendering debouncing and throttling are still useful, for example to fire fewer network requests {e1}. When the value you pass is an object created during each render, because it differs on every render and causes unnecessary background re-renders {e1}. When the update is already inside a Transition, because then `useDeferredValue` returns the new value right away and does not spawn a background render {e1}.
- **The cost of `useDeferredValue`:** on a slow device the list shows stale results for a while, so you need an "updating" indicator {e1}. It does not make the list's render itself faster {e1}. If a single render is already too heavy, you must do less work, for example virtualization: render only what the user can see, which improves both rendering and scrolling performance {e19}. The cost of virtualization is that blank space can briefly flash during fast scrolling before new rows appear, so you render some extra rows outside the window (overscan) to reduce it {e19}. The virtualization library also needs to be told the row size, for example react-window in the web.dev article takes a height, a width and an item size as props {e19}.
- **The cost of debounce:** you must choose a fixed delay {e1}. Users wait at least that long on every device, and when the timer fires the heavy work still blocks the main thread {e2}.
- **Use both** when there is a network call: `useDeferredValue` for rendering, debounce for the request {e1}. The cost is extra code to clean up the timer and to handle responses arriving out of order {e9}.
## Follow-up questions
- **How does throttle differ from debounce?** A [[Throttle]] makes sure the operation still runs at a maximum rate while calls keep happening, whereas a debounce waits until the calls stop for a certain amount of time {e12}. MDN's throttle example is an expensive `scroll` listener, because the scroll event may fire as often as every pixel scrolled {e12}. The typical debounce example is responding to typing: wait until the user pauses, then filter results or give suggestions {e11}.
- **How does `useDeferredValue` differ from `startTransition`?** You can wrap an update in a Transition only if you have access to that state's `set` function; if the value comes from a prop or a custom Hook, use `useDeferredValue` {e13}. Do not put the input's own state in a Transition, because transition updates can't be used to control text inputs {e13}.
- **When you use both, does the debounce sit on `query` or on `deferredQuery`, where does the API effect live, and what goes wrong if you get it wrong?** The debounce sits on `query`, the API effect runs on the debounced value in the component that holds `query`, and `deferredQuery` is used only for rendering; in the repro this setup sends just 1 request while typing "react" {e2}. If the API effect lives in the list and is keyed on `deferredQuery` without a debounce, every committed background render runs the effect, because the background render fires Effects only once it is committed {e1}. In that case the repro measured 5 requests for 5 keystrokes 150 ms apart {e2}. And if you debounce first and then pass the debounced value into `useDeferredValue`, the new value comes from a timer callback rather than from a typing event, just like a value pushed from a WebSocket {e2}. This matters because react.dev says updates caused by events such as typing interrupt the background render {e1}, and the React 18 release post says transitions are interrupted when more urgent updates like clicks or key presses come in {e14}. In the repro, a `setState` called from a timer callback does not interrupt the background render in progress: that render runs to completion before the new value is rendered {e2}. The repro checks this only on React 19.3.1 running in jsdom {e2}.
- **What does the user see if the background render suspends?** `useDeferredValue` is integrated with `<Suspense>`: if the background render with the new value suspends, the user does not see the fallback but keeps seeing the old value until the data loads {e1}.
- **The lab looks good but field p75 INP is still high after release, and the Profiler does not run in production: how do you attribute INP to the filter box?** Profiling is disabled in the production build by default {e8}. Collect field data with the attribution build of web-vitals: `interactionTarget` is a CSS selector for the element that produced the INP, so filter on the filter box's selector {e18}. Then compare `inputDelay`, `processingDuration` and `presentationDelay` to see which part of the interaction to focus on {e18}. Input delay happens when the main thread is already processing another task as the user interacts, and each LoAF entry in `longAnimationFrameEntries` lists the scripts involved, including the URL of the script the long animation frame originated from {e18}.
## 60-second model answer
Debounce and useDeferredValue solve different problems. Debounce waits a fixed time after typing stops, so it does less work, but when the timer fires the list render still runs in one block and blocks the next keystroke {e1}. useDeferredValue has no fixed delay: the input updates immediately, the memoized list renders in the background at the device's pace, and a new keystroke makes React abandon the unfinished render {e1}. In the repro, a keystroke arriving midway waited about 260 ms with debounce but only a few ms with useDeferredValue {e2}. I measure with the Performance panel under CPU throttling and read input delay on the Interactions track {e6}. Rendering gets useDeferredValue, while requests still get a debounce, because useDeferredValue doesn't reduce requests {e1}. The cost is briefly stale results, so I add an updating indicator {e1}. Finally, I watch p75 INP in field data {e4}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useDeferredValue
  ghi-chu: "Trang nói: lúc cập nhật React render lại trước với giá trị cũ rồi render nền với giá trị mới; render nền ngắt được, cập nhật do sự kiện như gõ phím sẽ ngắt và được ưu tiên; nếu React đang render dở danh sách lớn mà người dùng gõ thêm phím thì React bỏ lần render đó, xử lý phím rồi render nền lại; render nền không chạy effect cho tới khi commit; danh sách phải bọc memo; không có độ trễ cố định, máy nhanh thì gần như ngay, máy chậm thì danh sách lag theo độ chậm của máy; debounce và throttle chặn luồng, chỉ dời thời điểm render chặn phím; việc không nằm trong render thì debounce và throttle vẫn hữu ích; useDeferredValue không tự ngăn request thừa, ví dụ vẫn có một request mỗi phím; không làm render SlowList nhanh hơn; object tạo mới trong render gây render nền thừa; trong transition thì trả giá trị mới và không tạo render nền; tích hợp với Suspense, người dùng thấy giá trị cũ thay vì fallback; có thể làm mờ danh sách khi query !== deferredQuery."
- id: e2
  loai: chay
  repro: repro/react-12/
- id: e3
  loai: nguon
  url: https://web.dev/articles/optimize-inp
  ghi-chu: "Input delay có thể do hoạt động trên luồng chính như script đang tải và chạy, xử lý fetch, timer, hoặc các tương tác khác chồng lên nhau."
- id: e4
  loai: nguon
  url: https://web.dev/articles/inp
  ghi-chu: "INP quan sát độ trễ của mọi tương tác click, chạm và bàn phím; tương tác gồm input delay, processing duration, presentation delay; INP từ 200 ms trở xuống là tốt; đánh giá ở p75."
- id: e5
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/performance
  ghi-chu: "Hướng dẫn tab Performance chọn CPU 4x slowdown."
- id: e6
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/performance/reference
  ghi-chu: "Throttling tính tương đối theo năng lực máy; track Interactions đánh tam giác đỏ cho tương tác trên 200 ms; di chuột lên tương tác để xem tooltip có input delay, processing time và presentation delay."
- id: e7
  loai: nguon
  url: https://react.dev/reference/dev-tools/react-performance-tracks
  ghi-chu: "React Performance tracks là các mục tùy biến trên timeline của tab Performance; track Scheduler có Blocking (cập nhật đồng bộ, có thể do tương tác) và Transition (việc không chặn chạy nền, thường do startTransition); có ở bản development và profiling."
- id: e8
  loai: nguon
  url: https://react.dev/reference/react/Profiler
  ghi-chu: "Profiler đo hiệu năng render của cây React; profiling bị tắt trong bản build production theo mặc định."
- id: e9
  loai: nguon
  url: https://react.dev/reference/react/useEffect
  ghi-chu: "Ví dụ fetch trong effect dùng biến ignore khởi tạo false, đặt thành true trong cleanup, để tránh race condition: response mạng có thể về khác thứ tự đã gửi."
- id: e10
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/AbortController
  ghi-chu: "AbortController cho phép hủy một hay nhiều request web; hủy được fetch, việc đọc body response và stream."
- id: e11
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Glossary/Debounce
  ghi-chu: "Debounce bỏ các thao tác xảy ra quá sát nhau trong một khoảng thời gian và gom chúng thành một lần gọi; chờ tới khi lời gọi ngừng một khoảng thời gian; ví dụ điển hình là phản hồi khi người dùng gõ, đợi ngừng gõ rồi mới lọc kết quả hay đưa gợi ý."
- id: e12
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Glossary/Throttle
  ghi-chu: "Khi lời gọi diễn ra liên tục, throttle đảm bảo thao tác vẫn chạy với một tần suất tối đa, còn debounce chờ tới khi lời gọi ngừng một khoảng thời gian; trang lấy ví dụ throttle cho hàm onScrolled nghe sự kiện scroll tốn CPU, vì sự kiện scroll có thể bắn ở mỗi pixel cuộn."
- id: e13
  loai: nguon
  url: https://react.dev/reference/react/useTransition
  ghi-chu: "Chỉ bọc được cập nhật trong transition khi có hàm set của state đó; muốn bắt đầu transition theo prop hay giá trị của custom Hook thì dùng useDeferredValue; cập nhật trong transition không dùng để điều khiển text input."
- id: e14
  loai: nguon
  url: https://react.dev/blog/2022/03/29/react-v18
  ghi-chu: "Cập nhật bọc trong startTransition được xử lý là không khẩn và sẽ bị ngắt nếu có cập nhật khẩn hơn như click hay bấm phím."
- id: e16
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật. Số sản phẩm, INP 380 ms và độ trễ debounce 300 ms đều là giả định của đề bài; ngưỡng đánh giá INP thì có nguồn ở e4.
- id: e18
  loai: nguon
  url: https://web.dev/articles/find-slow-interactions-in-the-field
  ghi-chu: "Bản attribution của thư viện web-vitals (onINP từ web-vitals/attribution) cho dữ liệu field về tương tác chậm: interactionTarget là CSS selector của phần tử gây ra INP; inputDelay, processingDuration, presentationDelay; từ bản 4 có longAnimationFrameEntries là các entry LoAF gắn với tương tác, mỗi entry có mảng script kèm URL của script nơi khung hình dài bắt đầu; input delay xảy ra khi luồng chính đang bận xử lý task khác."
- id: e19
  loai: nguon
  url: https://web.dev/articles/virtualize-long-lists-react-window
  ghi-chu: "Virtualization chỉ render phần người dùng nhìn thấy, cải thiện cả hiệu năng render và cuộn; vì dòng chỉ đổi khi cuộn nên khoảng trống có thể chớp lên khi cuộn nhanh, react-window cho render dư dòng ngoài cửa sổ bằng overscanCount; component danh sách của react-window nhận height, width và itemSize."
:::
