---
id: react-13
mang: react
tang: sau
tags: [react, use-transition, use-deferred-value, concurrent, controlled-input, inp]
lien-quan: [react-12, react-14, react-15]
cap-nhat: 2026-12-07
---

:::vi
# Bấm sang tab nặng làm đứng cả giao diện, bọc ô input trong startTransition thì mất ký tự
## Tình huống
Giả sử trang quản trị có ba tab "Giới thiệu", "Bài viết", "Liên hệ". Tab "Bài viết" render 250 dòng, mỗi dòng tốn khoảng 1 ms CPU trên máy dev, tức khoảng 250 ms cho một lượt render đủ {e11}. Người dùng bấm "Bài viết", đổi ý và bấm "Liên hệ" ngay, nhưng giao diện đứng: cú bấm thứ hai không có phản hồi cho tới khi danh sách bài viết hiện xong.

Trong tab còn có ô lọc, mỗi phím gõ làm danh sách 250 dòng lọc lại. Một đồng nghiệp đã thử "chữa giật" bằng cách bọc `setText` của ô input trong `startTransition`. Kết quả: ô input bị lag, gõ nhanh "abc" thì ô chỉ còn "c" {e11}.
## Câu hỏi
Cập nhật nào là khẩn cấp, cập nhật nào được phép trễ? Bạn đo và chứng minh việc chặn luồng chính thế nào, sửa tab và ô lọc ra sao, và vì sao bọc `setText` trong transition lại làm mất ký tự?
## Sơ đồ
Repro đo trên React 19: với `setState` thường, cú bấm "Liên hệ" chỉ được xử lý sau khi tab nặng đã render đủ 250/250 dòng và commit; với `startTransition`, cú bấm chen vào được khi tab nặng mới render một phần, và lượt render đó bị bỏ {e1}:

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant M as Luồng chính
  participant R as React
  U->>M: "Bấm Bài viết"
  alt "setTab thường (khẩn cấp)"
    M->>R: "Render đủ 250 dòng liền một mạch"
    U->>M: "Bấm Liên hệ (phải chờ)"
    R->>M: "Commit Bài viết"
    M->>R: "Lúc này mới xử lý cú bấm Liên hệ"
  else "startTransition(() => setTab(...))"
    M->>R: "Commit khẩn cấp: isPending = true"
    R->>M: "Render Bài viết trong nền"
    U->>M: "Bấm Liên hệ (xử lý ngay)"
    R->>R: "Bỏ lượt render Bài viết đang dở"
    R->>M: "Commit Liên hệ"
  end
```

Ô lọc: state của ô input luôn cập nhật khẩn cấp, chỉ phần danh sách nặng được trễ {e3}. Danh sách phải bọc `memo` thì lượt khẩn cấp mới bỏ qua được nó {e4}:

```mermaid
flowchart LR
  K["Phím gõ (onChange)"] --> T["setText(v) khẩn cấp"]
  T --> I["input value = text, commit ngay"]
  T --> D["deferredText = useDeferredValue(text)"]
  D --> L["memo(SlowList) render trong nền, ngắt được"]
  X["startTransition(() => setText(v))"] -.->|"sai: ô bị trả về giá trị cũ"| I
```
## Cách xử lý
**1. Đo: chứng minh luồng chính bị giữ.** Ghi trace bằng Performance panel của Chrome DevTools trong lúc bấm tab: task nào dài hơn 50 ms là [[Long task]], và trong lúc đó [[Main thread]] không làm được việc khác vì mỗi lúc nó chỉ xử lý một task {e6}. Bật React Performance Tracks: track Scheduler tách việc Blocking (cập nhật đồng bộ, có thể do tương tác của người dùng) khỏi việc Transition (việc nền không chặn, thường từ `startTransition`) {e8}. Track Components cho thời gian render của từng component dưới dạng flamegraph, đủ để thấy tab "Bài viết" là thủ phạm {e8}. Các track này chỉ có ở bản development và bản profiling {e8}. Với ô lọc, chỉ số người dùng cảm thấy là [[INP]]: từ 200 ms trở xuống là tốt {e7}. Repro cho cùng kết luận bằng số đếm: với `setState` thường, lúc cú bấm thứ hai được xử lý thì tab nặng đã render đủ 250/250 dòng và đã commit; ở ô lọc bản đồng bộ, mỗi phím render đủ 250 dòng ngay trong sự kiện {e1}.

**2. Khoanh vùng: phân loại cập nhật.** Ô input là cập nhật khẩn cấp: react.dev nói cập nhật input theo sự kiện change phải xảy ra đồng bộ {e3}. Với [[Controlled input]], nếu state truyền vào `value` không được cập nhật đồng bộ trong `onChange`, React trả ô về giá trị đã chỉ định sau mỗi phím {e5}. Nội dung tab và danh sách kết quả thì được phép trễ một nhịp, đó là chỗ của [[Transition]]: cập nhật đánh dấu transition sẽ bị cập nhật khác ngắt {e2}.

**3. Sửa: tách khẩn cấp khỏi không khẩn cấp.**

- **Tab:** bọc `setTab` trong `startTransition` lấy từ `useTransition`. Với transition, người dùng bấm một tab rồi đổi ý bấm tab khác mà không phải chờ lượt render đầu xong {e2}. Cờ `isPending` cho biết có transition đang chờ, dùng để hiện chỉ báo trên tab {e3}. Repro: lúc cú bấm "Liên hệ" được xử lý, tab nặng mới render một phần (28/250 dòng ở lần chạy mẫu), lượt render đó bị bỏ, tab nặng không bao giờ được commit, và trước đó có một commit khẩn cấp với `isPending = true` {e1}.
- **Ô lọc:** giữ `setText` khẩn cấp, rồi chọn một trong hai cách react.dev nêu: hai state (một cho input, luôn cập nhật đồng bộ; một cập nhật trong transition và "chạy sau" input), hoặc một state cộng `useDeferredValue` {e3}. Cả hai cần danh sách bọc `memo`: trong lượt render khẩn cấp, giá trị trễ vẫn là giá trị cũ nên danh sách bỏ qua được render, còn thiếu `memo` thì vẫn phải render lại {e4}. Repro: cả hai cách đều có 0 dòng nặng render trong sự kiện gõ phím, các lượt render dở cho "a", "ab" bị bỏ, và danh sách chỉ commit một lần với "abc" {e1}.
- **Báo nội dung đang cũ:** làm mờ danh sách khi `text !== deferredText`, để người dùng biết kết quả chưa khớp chữ vừa gõ {e4}.

**4. Kiểm lại.** Chạy lại repro: tab chuyển bằng transition bị cú bấm sau ngắt, ô lọc không còn dòng nặng nào render trong sự kiện gõ phím {e1}. Ghi lại trace: phần render danh sách phải nằm ở subtrack Transition, không còn ở Blocking {e8}. Trace cũng không còn một task liền cho cả lượt render tab nặng: với render đồng bộ, một khi cập nhật bắt đầu render thì không gì ngắt được cho tới khi kết quả lên màn hình, còn render concurrent có thể dừng giữa chừng, làm tiếp sau, thậm chí bỏ hẳn lượt render dở {e13}. Repro thấy đúng điều này: cú bấm "Liên hệ" xếp lịch sau 30 ms chạy được khi tab nặng mới render 28/250 dòng (ở lần chạy mẫu), tức React đã trả luồng chính giữa lượt render, còn ở bản đồng bộ cú bấm chỉ chạy sau khi đủ 250/250 dòng {e1}. Sau khi ra production, theo dõi INP của trang này bằng dữ liệu người dùng thật {e7}.
## Bẫy: cách sửa hiển nhiên mà sai
**Bọc `setText` của ô input trong `startTransition`.** react.dev ghi rõ cập nhật transition không dùng để điều khiển ô text được {e2}, và có hẳn một mục Troubleshooting cho đúng lỗi này {e3}. Cơ chế: state truyền vào `value` chưa đổi trong lượt khẩn cấp, nên React trả ô về giá trị cũ sau mỗi phím {e5}. Repro: gõ "a", "b", "c" cách nhau 30 ms, ngay sau mỗi phím ô hiện "", và ô cuối chỉ còn "c" vì người dùng gõ tiếp vào ô đã bị trả về rỗng {e1}.

**Dùng `useDeferredValue` nhưng quên `memo`.** Trông như đã sửa vì ô gõ đúng chữ. Nhưng repro cho thấy mỗi phím vẫn render lại đủ 250 dòng với chữ cũ ngay trong sự kiện, tức vẫn chặn như bản đồng bộ {e1}. react.dev cảnh báo đúng điều này: thiếu `memo` thì danh sách vẫn phải render lại, mất tác dụng của tối ưu {e4}.

**[[Debounce]] ô lọc.** Debounce chỉ dời thời điểm render; tới lúc render chạy thì nó vẫn chặn phím gõ, còn lượt render nền của `useDeferredValue` thì ngắt được {e4}.
## Đánh đổi
- **Hai state với transition hay `useDeferredValue`?** Cần cờ `isPending` để hiện chỉ báo thì dùng hai state với `useTransition`, vì `useTransition` trả về cờ `isPending` {e3}. Component chỉ nhận query qua prop hoặc từ custom Hook, không có hàm `set`, thì dùng `useDeferredValue` {e2}, và khi đó so `text !== deferredText` để biết danh sách đang cũ {e4}.
- **Không làm render nhanh hơn.** `memo` cộng `useDeferredValue` không làm lượt render danh sách nhanh hơn, chỉ cho React hạ ưu tiên nó {e4}. Trên máy chậm, danh sách "chạy sau" input tương ứng với độ chậm của máy {e4}. Nếu một lượt render đủ vẫn quá đắt thì phải giảm việc, ví dụ [[Virtualization]] {e12}.
- **Việc bị bỏ là CPU đã tốn.** Trong repro, bản `useDeferredValue` có `memo` gọi `SlowItem` hơn 250 lần dù màn hình cuối chỉ có 250 dòng, phần dư là các lượt render nền bị bỏ dở {e1}.
- **Người dùng thấy nội dung cũ một lúc.** Cần chỉ báo bằng `isPending` {e3} hoặc làm mờ khi giá trị trễ khác giá trị mới {e4}.
- **Việc không nằm trong render thì không defer được.** Gọi mạng theo ô lọc vẫn nên debounce hoặc throttle, có thể dùng chung với `useDeferredValue` {e4}.
- **Giới hạn hiện tại của transition.** Chỉ bọc được khi có hàm `set` của state; muốn phản ứng theo prop hay giá trị từ custom Hook thì dùng `useDeferredValue` {e2}. Cập nhật state sau `await` phải bọc lại trong `startTransition` khác {e2}.
## Câu đào sâu
- **Vì sao ô input bị trả về giá trị cũ?** Ô có kiểm soát luôn mang đúng `value` đã truyền; state không đổi đồng bộ trong `onChange` thì React trả ô về giá trị đó sau mỗi phím {e5}. Trong repro, ô hiện "" ngay sau cả ba phím {e1}.
- **Bấm hai tab liên tiếp, cả hai đều là transition thì sao?** Cập nhật transition bị cập nhật khác ngắt {e2}, và hiện tại nhiều transition đang chạy được React gộp lại {e2}. Repro cho thấy tab nặng không bao giờ được commit, màn hình đi thẳng sang "Liên hệ" {e1}.
- **`useDeferredValue` khác debounce thế nào?** Nó không có độ trễ cố định: React bắt đầu render nền ngay sau lượt khẩn cấp, và lượt nền này bị phím gõ mới ngắt rồi làm lại từ đầu {e4}.
- **Dự án đã bật React Compiler thì còn cần `memo` tay không?** Compiler tự áp dụng memo lúc build để component chỉ render lại khi cần {e10}. Nhưng memo là tối ưu chứ không phải cam kết {e9}, nên vẫn kiểm bằng trace rằng lượt khẩn cấp không còn render danh sách.
- **Ô lọc gọi API thì `useDeferredValue` có giảm số request không?** Không: thứ được trì hoãn là việc hiển thị kết quả, mỗi phím vẫn có một request {e4}. Muốn bớt request thì debounce phần gọi mạng {e4}.
- **Sau khi chuyển tab sang `startTransition`, long task khoảng 250 ms còn không, khi tổng việc render vẫn như cũ {e11}?** Không còn thành một khối liền: render concurrent có thể dừng giữa chừng rồi làm tiếp, thậm chí bỏ hẳn lượt dở {e13}. Tổng việc không giảm, nhưng giữa các phần, luồng chính được trả lại: trong repro, cú bấm "Liên hệ" chạy được khi tab nặng mới render 28/250 dòng ở lần chạy mẫu {e1}.
- **Đã bọc `SlowList` bằng `memo` mà trace vẫn thấy nó render trong lượt khẩn cấp, vì cha truyền thêm `onSelect={(id) => ...}` viết inline. Vì sao?** `memo` so từng prop với giá trị cũ bằng `Object.is`, nên hàm hay object tạo mới mỗi lần cha render luôn bị coi là đã đổi {e9}. Sửa: khai báo hàm ngoài component, hoặc bọc bằng `useCallback` (object thì `useMemo`) {e9}, hoặc để React Compiler tự memo {e10}.
- **Truyền một object tạo trong render vào `useDeferredValue` thì sao?** Object đó khác nhau mỗi lần render nên gây các lượt render nền thừa; nên truyền giá trị primitive như chuỗi, số, hoặc object tạo ngoài render {e4}.
## Trả lời mẫu 60 giây
Tôi tách cập nhật khẩn cấp khỏi cập nhật được phép trễ: ô input phải cập nhật đồng bộ, còn nội dung tab và danh sách lọc thì chờ một nhịp được {e3}. Tôi đo bằng Performance panel và React Performance Tracks, thấy render tab nằm ở Blocking {e8} thành một long task {e6}. Repro xác nhận cú bấm tab thứ hai phải chờ tab nặng commit xong {e1}. Tôi sửa tab bằng startTransition, để cú bấm sau ngắt lượt render dở {e2}, và isPending cho chỉ báo {e3}. Với ô lọc, tôi giữ setText khẩn cấp, đưa giá trị qua useDeferredValue hoặc một state thứ hai cập nhật trong transition, và bọc danh sách bằng memo, nếu không nó vẫn render trong lượt khẩn cấp {e4}. Bẫy là bọc setText trong transition: React trả ô về giá trị cũ sau mỗi phím nên mất ký tự {e5}. Render không nhanh hơn, chỉ là không còn chặn {e4}.
:::

:::en
# Switching to a heavy tab freezes the whole UI, and wrapping the input in startTransition drops characters
## Scenario
Suppose an admin page has three tabs: "About", "Posts" and "Contact". The "Posts" tab renders 250 rows, each costing about 1 ms of CPU on a dev laptop, so roughly 250 ms for a full render {e11}. A user clicks "Posts", changes their mind and immediately clicks "Contact", but the UI is frozen: the second click gets no response until the post list has finished appearing.

The tab also has a filter box, and every keystroke re-filters the 250-row list. A teammate tried to "fix the jank" by wrapping the input's `setText` in `startTransition`. The result: the input lags, and typing "abc" quickly leaves only "c" in the box {e11}.
## Question
Which updates are urgent and which are allowed to lag? How do you measure and prove that the main thread is blocked, how do you fix the tabs and the filter box, and why does wrapping `setText` in a transition drop characters?
## Diagram
The repro measures this on React 19: with a plain `setState`, the "Contact" click is only handled after the heavy tab has rendered all 250/250 rows and committed; with `startTransition`, the click gets in while the heavy tab has rendered only part of it, and that render is thrown away {e1}:

```mermaid
sequenceDiagram
  participant U as User
  participant M as Main thread
  participant R as React
  U->>M: "Click Posts"
  alt "plain setTab (urgent)"
    M->>R: "Render all 250 rows in one go"
    U->>M: "Click Contact (has to wait)"
    R->>M: "Commit Posts"
    M->>R: "Only now handle the Contact click"
  else "startTransition(() => setTab(...))"
    M->>R: "Urgent commit: isPending = true"
    R->>M: "Render Posts in the background"
    U->>M: "Click Contact (handled right away)"
    R->>R: "Throw away the unfinished Posts render"
    R->>M: "Commit Contact"
  end
```

Filter box: the input's state always updates urgently, and only the heavy list is allowed to lag {e3}. The list must be wrapped in `memo` so the urgent pass can skip it {e4}:

```mermaid
flowchart LR
  K["Keystroke (onChange)"] --> T["setText(v), urgent"]
  T --> I["input value = text, committed immediately"]
  T --> D["deferredText = useDeferredValue(text)"]
  D --> L["memo(SlowList) renders in the background, interruptible"]
  X["startTransition(() => setText(v))"] -.->|"wrong: the box is reverted to the old value"| I
```
## How to approach it
**1. Measure: prove the main thread is held.** Record a trace in the Chrome DevTools Performance panel while clicking the tab: any task longer than 50 ms is a [[Long task]], and during it the [[Main thread]] can do nothing else because it processes only one task at a time {e6}. Turn on React Performance Tracks: the Scheduler track separates Blocking work (synchronous updates, which could have been initiated by user interactions) from Transition work (non-blocking background work, usually initiated via `startTransition`) {e8}. The Components track shows each component's render duration as a flamegraph, enough to see that the "Posts" tab is the culprit {e8}. These tracks are only available in development and profiling builds {e8}. For the filter box, the metric users feel is [[INP]]: 200 ms or less is good {e7}. The repro reaches the same conclusion with counts: with a plain `setState`, by the time the second click is handled the heavy tab has rendered all 250/250 rows and committed; in the synchronous filter version, every keystroke renders all 250 rows inside the event {e1}.

**2. Isolate: classify the updates.** The input is an urgent update: react.dev says updating an input in response to the change event should happen synchronously {e3}. With a [[Controlled input]], if the state passed as `value` isn't updated synchronously during `onChange`, React reverts the input after every keystroke back to the value you specified {e5}. The tab content and the result list may lag a beat, and that is where a [[Transition]] belongs: an update marked as a Transition is interrupted by other state updates {e2}.

**3. Fix: separate urgent from non-urgent.**

- **Tabs:** wrap `setTab` in the `startTransition` from `useTransition`. With a Transition, a user can click one tab, change their mind and click another without waiting for the first re-render to finish {e2}. The `isPending` flag tells you a Transition is pending, so you can show an indicator on the tab {e3}. Repro: when the "Contact" click is handled, the heavy tab has rendered only part of it (28/250 rows in the sample run), that render is thrown away, the heavy tab is never committed, and before that there is one urgent commit with `isPending = true` {e1}.
- **Filter box:** keep `setText` urgent, then pick one of the two options react.dev gives: two state variables (one for the input, always updated synchronously; one updated in a Transition that "lags behind" the input), or one state variable plus `useDeferredValue` {e3}. Both need the list wrapped in `memo`: during the urgent pass the deferred value still holds the old value, so the list can skip rendering, and without `memo` it has to re-render anyway {e4}. Repro: both options render 0 heavy rows inside the keystroke event, the unfinished renders for "a" and "ab" are thrown away, and the list commits once, with "abc" {e1}.
- **Signal stale content:** dim the list when `text !== deferredText`, so users know the results don't match what they just typed yet {e4}.

**4. Verify.** Re-run the repro: the tab switch done in a Transition is interrupted by the later click, and the filter box no longer renders any heavy row inside the keystroke event {e1}. Record the trace again: the list rendering must sit in the Transition subtrack, no longer in Blocking {e8}. The trace also no longer shows one continuous task for the whole heavy-tab render: with synchronous rendering, once an update starts rendering nothing can interrupt it until the user sees the result, while concurrent rendering can pause in the middle, continue later, or even abandon an in-progress render altogether {e13}. The repro shows exactly this: the "Contact" click scheduled 30 ms later runs while the heavy tab has rendered only 28/250 rows (in the sample run), meaning React handed the main thread back mid-render, whereas in the synchronous version the click runs only after all 250/250 rows {e1}. After shipping, track this page's INP with real-user data {e7}.
## Trap: the obvious fix that is wrong
**Wrapping the input's `setText` in `startTransition`.** react.dev states plainly that Transition updates can't be used to control text inputs {e2}, and it has a dedicated Troubleshooting entry for exactly this bug {e3}. The mechanism: the state passed as `value` hasn't changed in the urgent pass, so React reverts the input to the old value after every keystroke {e5}. Repro: typing "a", "b", "c" 30 ms apart, the box shows "" right after each keystroke, and ends up with only "c" because the user keeps typing into a box that was reverted to empty {e1}.

**Using `useDeferredValue` but forgetting `memo`.** It looks fixed because the box shows the right text. But the repro shows every keystroke still re-renders all 250 rows with the old text inside the event, so it blocks just like the synchronous version {e1}. react.dev warns about exactly this: without `memo` the list has to re-render anyway, defeating the optimization {e4}.

**[[Debounce]] the filter box.** Debouncing only postpones the render; when the render runs it still blocks typing, while the background render of `useDeferredValue` is interruptible {e4}.
## Trade-offs
- **Two state variables with a Transition, or `useDeferredValue`?** If you need the `isPending` flag for an indicator, use two state variables with `useTransition`, because `useTransition` returns the `isPending` flag {e3}. If the component only receives the query through a prop or a custom Hook, with no `set` function, use `useDeferredValue` {e2}, and then you compare `text !== deferredText` to know the list is stale {e4}.
- **Rendering doesn't get faster.** `memo` plus `useDeferredValue` doesn't make the list render faster, it only lets React deprioritize it {e4}. On a slow device the list "lags behind" the input proportionally to how slow the device is {e4}. If one full render is still too expensive, you have to do less work, for example with [[Virtualization]] {e12}.
- **Discarded work is CPU already spent.** In the repro, the `useDeferredValue` version with `memo` calls `SlowItem` more than 250 times although the final screen has only 250 rows; the extra calls are background renders that were thrown away {e1}.
- **Users see stale content for a moment.** You need an indicator, either `isPending` {e3} or dimming while the deferred value differs from the latest one {e4}.
- **Work outside rendering can't be deferred.** Network calls driven by the filter box should still be debounced or throttled, and that can be combined with `useDeferredValue` {e4}.
- **Current limits of Transitions.** You can only wrap an update if you have its `set` function; to react to a prop or a custom Hook value, use `useDeferredValue` {e2}. State updates after an `await` must be wrapped in another `startTransition` {e2}.
## Follow-up questions
- **Why does the input get reverted to the old value?** A controlled input always holds exactly the `value` you pass; if the state isn't updated synchronously in `onChange`, React reverts the input to that value after every keystroke {e5}. In the repro the box shows "" right after all three keystrokes {e1}.
- **What if two tab clicks in a row are both Transitions?** A Transition update is interrupted by other updates {e2}, and React currently batches multiple ongoing Transitions together {e2}. The repro shows the heavy tab is never committed and the screen goes straight to "Contact" {e1}.
- **How is `useDeferredValue` different from debouncing?** It has no fixed delay: React starts the background render right after the urgent pass, and that background render is interrupted by a new keystroke and restarted from scratch {e4}.
- **The project has React Compiler enabled. Do you still need a manual `memo`?** The compiler applies memoization automatically at build time so components only re-render when necessary {e10}. But memoization is an optimization, not a guarantee {e9}, so still check in a trace that the urgent pass no longer renders the list.
- **If the filter box calls an API, does `useDeferredValue` reduce the number of requests?** No: what gets deferred is displaying the results, and there is still one request per keystroke {e4}. To send fewer requests, debounce the network call {e4}.
- **After moving the tabs to `startTransition`, is the roughly 250 ms long task still there, given the total render work is unchanged {e11}?** Not as one continuous block: concurrent rendering can pause in the middle and continue later, or even abandon an in-progress render {e13}. The total work doesn't shrink, but the main thread is handed back between chunks: in the repro, the "Contact" click runs while the heavy tab has rendered only 28/250 rows in the sample run {e1}.
- **You wrapped `SlowList` in `memo`, yet the trace still shows it rendering in the urgent pass, because the parent also passes an inline `onSelect={(id) => ...}`. Why?** `memo` compares each prop with its previous value using `Object.is`, so a function or object created anew on every parent render always counts as changed {e9}. Fix: declare the function outside the component, or wrap it in `useCallback` (`useMemo` for an object) {e9}, or let React Compiler memoize it {e10}.
- **What if you pass an object created during rendering to `useDeferredValue`?** It differs on every render, causing unnecessary background re-renders; pass primitive values such as strings and numbers, or objects created outside rendering {e4}.
## 60-second model answer
I separate urgent updates from ones allowed to lag: the input must update synchronously, while tab content and the filtered list can wait a beat {e3}. I measure with the Performance panel and React Performance Tracks, which show the tab render in Blocking {e8} as a long task {e6}. The repro confirms the second tab click waits until the heavy tab commits {e1}. I fix the tabs with startTransition, so a later click interrupts the unfinished render {e2}, and isPending drives an indicator {e3}. For the filter, I keep setText urgent, pass the value through useDeferredValue or a second state updated in a Transition, and wrap the list in memo, otherwise it still renders in the urgent pass {e4}. The trap is wrapping setText in a Transition: React reverts the input after each keystroke, so characters get lost {e5}. Rendering isn't faster, it just stops blocking {e4}.
:::

:::bang-chung
- id: e1
  loai: chay
  repro: repro/react-13/
- id: e2
  loai: nguon
  url: https://react.dev/reference/react/startTransition
  ghi-chu: "Caveats: cập nhật transition bị cập nhật khác ngắt (ví dụ đang render chart thì gõ phím, React làm lại render chart sau khi xử lý input); Transition updates can’t be used to control text inputs; nhiều transition đang chạy hiện bị gộp; chỉ bọc được khi có hàm set, prop hay giá trị custom Hook thì dùng useDeferredValue; cập nhật sau await phải bọc lại startTransition. Mục Usage: người dùng bấm tab rồi đổi ý bấm tab khác mà không phải chờ lượt render đầu xong."
- id: e3
  loai: nguon
  url: https://react.dev/reference/react/useTransition
  ghi-chu: "isPending cho biết có transition đang chờ. Troubleshooting «Updating an input in a Transition doesn’t work»: transition không chặn, nhưng cập nhật input theo sự kiện change phải đồng bộ; hai cách: hai state (một cho input cập nhật đồng bộ, một cập nhật trong transition và chạy sau) hoặc một state cộng useDeferredValue."
- id: e4
  loai: nguon
  url: https://react.dev/reference/react/useDeferredValue
  ghi-chu: "Pitfall: tối ưu cần SlowList bọc memo, vì trong lượt render lại của cha giá trị trễ vẫn cũ nên SlowList bỏ qua được, thiếu memo thì vẫn phải render lại. memo không làm render nhanh hơn, chỉ cho React hạ ưu tiên. Không có độ trễ cố định, lượt render nền ngắt được và làm lại từ đầu khi giá trị đổi. Khác debounce/throttle: hai kỹ thuật đó vẫn chặn, chỉ dời thời điểm render; danh sách chạy sau tương ứng với độ chậm của máy; việc ngoài render (gọi mạng) vẫn nên debounce, dùng chung được. Vẫn có một request mỗi phím, thứ được trì hoãn là việc hiển thị kết quả. Làm mờ khi query !== deferredQuery để báo nội dung cũ. Giá trị truyền vào nên là primitive."
- id: e5
  loai: nguon
  url: https://react.dev/reference/react-dom/components/input
  ghi-chu: "Pitfall: truyền state vào value mà không cập nhật state đó đồng bộ trong onChange thì React trả ô về value đã chỉ định sau mỗi phím."
- id: e6
  loai: nguon
  url: https://web.dev/articles/optimize-long-tasks
  ghi-chu: "Task dài hơn 50 milliseconds là long task; main thread mỗi lúc chỉ xử lý được một task."
- id: e7
  loai: nguon
  url: https://web.dev/articles/inp
  ghi-chu: "INP từ 200 milliseconds trở xuống là phản hồi tốt; INP quan sát độ trễ của mọi tương tác của người dùng với trang."
- id: e8
  loai: nguon
  url: https://react.dev/reference/dev-tools/react-performance-tracks
  ghi-chu: "Track Scheduler có các subtrack Blocking (cập nhật đồng bộ, có thể do tương tác người dùng) và Transition (việc nền không chặn, thường từ startTransition); track Components hiện thời gian render component dạng flamegraph; các track chỉ có ở bản development và profiling."
- id: e9
  loai: nguon
  url: https://react.dev/reference/react/memo
  ghi-chu: "memo là tối ưu hiệu năng, không phải cam kết: React vẫn có thể render lại. React so từng prop với giá trị cũ bằng Object.is; tạo object hay mảng mới mỗi lần cha render thì React vẫn coi là đã đổi. Cần truyền hàm vào component memo thì khai báo ngoài component hoặc dùng useCallback; vì vậy thường cần useMemo và useCallback đi cùng memo."
- id: e10
  loai: nguon
  url: https://react.dev/learn/react-compiler/introduction
  ghi-chu: "React Compiler tự tối ưu lúc build, tự áp dụng memo để app chỉ render lại khi cần, thay cho memo, useMemo, useCallback viết tay."
- id: e13
  loai: nguon
  url: https://react.dev/blog/2022/03/29/react-v18
  ghi-chu: "Render đồng bộ là một giao dịch liền, không bị ngắt: một khi bắt đầu render thì không gì ngắt được cho tới khi người dùng thấy kết quả. Render concurrent ngắt được: React có thể bắt đầu render, dừng giữa chừng, làm tiếp sau, thậm chí bỏ hẳn lượt render dở."
- id: e11
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật. Số dòng, chi phí mỗi dòng và hiện tượng mất ký tự là giả định của đề bài; repro dùng đúng 250 dòng, 1 ms mỗi dòng và tái hiện được hiện tượng mất ký tự.
- id: e12
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm. Ảo hóa danh sách là cách giảm việc phổ biến khi một lượt render đủ quá đắt; các nguồn react.dev đã dẫn không nói điều này và repro không đo virtualization.
:::
