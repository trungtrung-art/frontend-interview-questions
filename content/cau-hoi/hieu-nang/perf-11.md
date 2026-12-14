---
id: perf-11
mang: hieu-nang
tang: sau
tags: [memory-leak, inp, event-listener, spa, devtools]
lien-quan: [js-11, js-13, js-17, perf-03, react-10]
cap-nhat: 2026-12-14
---

:::vi
# INP tốt ở phiên ngắn nhưng xấu dần ở phiên dài: listener bị đăng ký thêm mỗi lần vào route, và vì sao bọc handler bằng useCallback không phải cách sửa
## Tình huống
Đề bài: một dashboard nội bộ viết bằng React, người dùng mở cả ngày và chuyển qua lại giữa các route hàng chục lần. Dữ liệu RUM cho thấy [[INP]] [[p75]] của phiên dưới 30 phút là 160ms, còn phiên trên 4 giờ là 620ms {e10}. Người dùng than chiều nào bấm nút "Lọc" hay gõ phím tắt cũng khựng, reload thì hết {e10}. Trên máy dev, không ai tái hiện được.

Trong code có một màn hình báo cáo như sau:

```js
useEffect(() => {
  document.addEventListener('keydown', (e) => handleShortcut(e, filters));
  store.subscribe(() => recomputeSummary(store.getState()));
}, [filters]);
```
## Câu hỏi
Vì sao INP xấu dần theo độ dài phiên mà máy dev không thấy? Bạn đo, khoanh vùng, sửa và chống tái phát thế nào?
## Sơ đồ
Vòng đời của một route khi thiếu cleanup:

```mermaid
stateDiagram-v2
  [*] --> VaoRoute
  VaoRoute --> DangKy: addEventListener, subscribe
  DangKy --> RoiRoute: người dùng chuyển route
  RoiRoute --> SachSe: cleanup gỡ hết đăng ký
  RoiRoute --> Ro: thiếu cleanup, closure còn giữ state cũ
  SachSe --> VaoRoute
  Ro --> VaoRoute: lần vào sau đăng ký thêm một bản
  Ro --> ChamDan: mỗi phím chạy N handler, heap tăng
```

Vì sao INP chịu: mọi handler của cùng một tương tác đều nằm trong processing duration {e2}:

```mermaid
flowchart LR
  K["Một lần bấm phím"] --> ID["Input delay"]
  ID --> PD["Processing duration: handler 1, handler 2, ... handler N"]
  PD --> PR["Presentation delay"]
  PR --> F["Khung hình kế tiếp"]
  GC["GC dài hơn khi heap lớn"] -.->|"chặn script"| ID
```
## Cách xử lý
**1. Đo ở dữ liệu thật.** INP lấy tương tác chậm nhất quan sát được trong suốt lượt xem trang, chỉ bỏ một giá trị cao nhất cho mỗi 50 tương tác {e2}. Với SPA mở cả ngày, càng nhiều tương tác thì càng có nhiều cơ hội gặp tương tác chậm. Bản attribution của `web-vitals` cho biết `interactionTarget`, `inputDelay` và `processingDuration` của tương tác INP {e3}. Gửi kèm tuổi phiên hoặc số lần đã chuyển route như một chiều dữ liệu tự định nghĩa, rồi xem `processingDuration` có tăng theo tuổi phiên không; đây là cách phân tích kinh nghiệm {e11}. Nếu `processingDuration` tăng dần còn `interactionTarget` vẫn là cùng một nút, nghi phạm là handler bị nhân bản.

**2. Tái hiện trên máy dev.** Máy dev không thấy vì dev reload liên tục, phiên không bao giờ "già" {e11}. Muốn thấy thì làm phiên già đi có chủ đích:

- Mở panel Performance monitor, theo dõi số DOM node, số JS event listener và JS heap {e4}. Đi qua lại giữa hai route 10 lần. Nếu số listener tăng theo bậc thang mỗi vòng và không về lại, đó là listener bị đăng ký thêm.
- Trong Console, `getEventListeners(document)` trả về các listener đang gắn trên `document` {e5}. Sau 10 vòng mà thấy 10 listener `keydown` giống nhau là khoanh vùng xong.
- Ghi Performance có bật Memory, bấm Collect garbage ở đầu và cuối {e1}. Nếu heap sau lần GC cuối vẫn cao hơn lúc đầu thì có khả năng rò bộ nhớ {e1}. Muốn biết ai giữ object thì dùng [[Heap snapshot]] so sánh, như câu về detached DOM ở mảng JS runtime.

**3. Hiểu cơ chế.** `addEventListener` không thêm lần hai nếu đúng hàm đó đã có trong danh sách listener của target {e6}. Nhưng hàm ẩn danh tạo lại mỗi lần chạy là hàm khác, dù cùng mã nguồn, nên mỗi lần effect chạy là thêm một listener mới {e6}. Effect ở trên chạy lại mỗi khi `filters` đổi và mỗi lần vào route, không có cleanup, nên số handler chỉ tăng. Mọi handler của một tương tác đều tính vào processing duration của INP {e2}. Song song, closure cũ giữ `filters` cũ và state của màn hình đã rời đi, nên heap phình theo tuổi phiên. Đó là [[Memory leak]]: trang dùng ngày càng nhiều bộ nhớ theo thời gian, và DevTools mô tả triệu chứng là hiệu năng xấu dần theo thời gian {e1}. Trong lúc GC chạy, mọi script bị tạm dừng, nên heap lớn còn làm tăng input delay {e1}.

**4. Sửa.** Effect đăng ký gì thì [[Cleanup]] phải gỡ đúng cái đó {e7}. Gom các đăng ký vào một [[AbortController]]: listener truyền `signal` sẽ bị gỡ khi gọi `abort()` {e6}.

```js
useEffect(() => {
  const ac = new AbortController();
  document.addEventListener('keydown', (e) => handleShortcut(e, filters), { signal: ac.signal });
  const unsubscribe = store.subscribe(() => recomputeSummary(store.getState()));
  return () => { ac.abort(); unsubscribe(); };
}, [filters]);
```

`store.subscribe` không nhận `signal`, nên phải gọi hàm hủy của nó riêng.

**5. Kiểm lại và chống tái phát.** Lặp lại 10 vòng qua lại: số listener và heap quay về mức nền {e4}. Ở development, Strict Mode chạy thêm một chu kỳ setup và cleanup trước lần setup thật để kiểm cleanup có "đối xứng" với setup không {e7}. Viết test E2E đi qua lại N lần rồi kiểm số listener hoặc số node DOM; đây là cách làm kinh nghiệm {e11}. Ở field, theo dõi `processingDuration` theo tuổi phiên sau bản sửa {e3}.
## Bẫy: cách sửa hiển nhiên mà sai
**Bẫy 1: bọc handler bằng `useCallback` để `addEventListener` bỏ qua bản trùng.** Trong cùng một instance component, hàm ổn định có thể làm trình duyệt không thêm lần hai {e6}. Nhưng listener vẫn không bao giờ bị gỡ. Khi rời route, React hủy state của component bị gỡ {e8}, nên lần vào sau là một instance mới với hàm mới và listener lại bị thêm; đây là suy luận từ cách Hook gắn với instance {e11}. Listener cũ vẫn chạy với closure cũ, vẫn giữ bộ nhớ của màn hình đã rời đi. Bẫy này che triệu chứng trong một trường hợp và giữ nguyên lỗi gốc.

**Bẫy 2: debounce phím tắt hoặc hẹn giờ reload trang.** Debounce chỉ giảm số lần N handler chạy, không giảm N. Reload định kỳ làm mất trạng thái người dùng và giấu lỗi khỏi chính dữ liệu RUM đang dùng để phát hiện nó; đây là nhận định kinh nghiệm {e11}.
## Đánh đổi
- **Gom vào `AbortController` gọn nhưng không phủ hết.** `signal` chỉ gỡ được listener đăng ký với nó {e6}. Timer, subscription của thư viện, observer phải được hủy riêng trong cùng cleanup.
- **Giữ màn hình cũ trong bộ nhớ để quay lại nhanh là đánh đổi có chủ đích.** Cache màn hình hay danh sách đã tải thì bộ nhớ cao hơn, và phải có trần, ví dụ LRU; phân biệt nó với rò bằng cách xem heap có tăng mãi theo số vòng lặp không {e11}.
- **Đo theo tuổi phiên tốn công.** Cần thêm chiều dữ liệu vào RUM và đủ phiên dài để có ý nghĩa thống kê; app ít người dùng phiên dài thì tín hiệu yếu {e11}.
## Câu đào sâu
- **Làm sao phân biệt rò thật với heap tăng vì cache hợp lệ?** Rò thật thì tăng theo số lần lặp lại cùng một thao tác và không giảm sau khi ép GC {e1}. Cache hợp lệ thì có trần. So hai heap snapshot sau khi ép GC, xem nhóm object nào tăng đúng N lần sau N vòng {e11}.
- **Strict Mode đã bật, sao vẫn lọt?** Strict Mode chỉ chạy thêm một chu kỳ setup và cleanup ở development {e7}. Nó làm lỗi lộ ra sớm hơn, như hai listener sau một lần vào route, nhưng không tự báo lỗi; nếu không ai mở `getEventListeners` hay Performance monitor thì vẫn không ai thấy {e5}.
- **Người dùng chuyển route rất nhanh, effect cũ chưa kịp cleanup thì sao?** React chạy cleanup với props và state cũ trước khi chạy setup với giá trị mới, và chạy cleanup lần cuối khi component bị gỡ khỏi trang {e7}. Nên chỉ cần cleanup đúng, thứ tự là an toàn.
- **Không phải React, chỉ là widget JS thuần tạo lại mỗi lần đổi route?** Cùng nguyên tắc: widget cần một hàm `destroy` gỡ mọi thứ nó đăng ký, và router phải gọi nó. Thiết kế vòng đời hủy này có ở câu về `AbortController` trong mảng JS runtime.
- **Đo bộ nhớ ở production được không?** Có cách đo theo mẫu ở production, nhưng có điều kiện về cross-origin isolation và chỉ có ở một số trình duyệt; chi tiết ở câu về đo bộ nhớ production trong mảng JS runtime. Với bài này, `processingDuration` theo tuổi phiên thường là tín hiệu sớm và rẻ hơn {e3} {e11}.
## Trả lời mẫu 60 giây
INP tốt ở phiên ngắn nhưng xấu ở phiên dài là dấu hiệu của rò rỉ theo tuổi phiên. Hàm ẩn danh tạo lại mỗi lần là hàm mới nên `addEventListener` thêm một listener mới mỗi lần effect chạy {e6}, và mọi handler của một tương tác đều tính vào processing duration {e2}. Heap lớn còn làm GC chạy lâu, mà GC tạm dừng mọi script {e1}. Tôi đo ở field bằng attribution INP của `web-vitals`, xem `processingDuration` theo tuổi phiên {e3}. Ở lab, tôi đi qua lại giữa route 10 lần với Performance monitor và `getEventListeners` để thấy số listener tăng theo bậc {e4} {e5}. Cách sửa là cleanup gỡ đúng thứ đã đăng ký, gom bằng `AbortController` {e6} {e7}. Bọc handler bằng `useCallback` không sửa được vì listener vẫn không bao giờ bị gỡ. Đánh đổi là phải hủy riêng timer và subscription.
:::

:::en
# INP is fine in short sessions but degrades in long ones: a listener is added again on every route visit, and why wrapping the handler in useCallback is not the fix
## Scenario
The setup: an internal React dashboard that users keep open all day, switching between routes dozens of times. RUM data shows [[p75]] [[INP]] of 160ms for sessions under 30 minutes, but 620ms for sessions over 4 hours {e10}. Users complain that every afternoon the "Filter" button and keyboard shortcuts feel sluggish, and a reload fixes it {e10}. Nobody can reproduce it on a dev machine.

One report screen has this code:

```js
useEffect(() => {
  document.addEventListener('keydown', (e) => handleShortcut(e, filters));
  store.subscribe(() => recomputeSummary(store.getState()));
}, [filters]);
```
## Question
Why does INP get worse with session length while dev machines never see it? How do you measure, isolate, fix and prevent it?
## Diagram
A route's lifecycle when cleanup is missing:

```mermaid
stateDiagram-v2
  [*] --> EnterRoute
  EnterRoute --> Register: addEventListener, subscribe
  Register --> LeaveRoute: user switches route
  LeaveRoute --> Clean: cleanup removes every registration
  LeaveRoute --> Leak: no cleanup, closures keep old state
  Clean --> EnterRoute
  Leak --> EnterRoute: next visit registers one more copy
  Leak --> Slower: each key press runs N handlers, heap grows
```

Why INP pays for it: every handler of one interaction is part of the processing duration {e2}:

```mermaid
flowchart LR
  K["One key press"] --> ID["Input delay"]
  ID --> PD["Processing duration: handler 1, handler 2, ... handler N"]
  PD --> PR["Presentation delay"]
  PR --> F["Next frame"]
  GC["Longer GC with a bigger heap"] -.->|"pauses script"| ID
```
## How to approach it
**1. Measure in the field.** INP takes the longest interaction observed over the whole page visit, ignoring only one highest value for every 50 interactions {e2}. In an SPA kept open all day, more interactions mean more chances to hit a slow one. The attribution build of `web-vitals` gives you `interactionTarget`, `inputDelay` and `processingDuration` for the INP interaction {e3}. Send the session age or the number of route changes along as a custom dimension, then check whether `processingDuration` grows with session age; this is an experience-based analysis {e11}. If `processingDuration` keeps growing while `interactionTarget` stays the same button, the suspect is a duplicated handler.

**2. Reproduce on a dev machine.** Dev machines don't see it because developers reload constantly, so sessions never get "old" {e11}. To see it, age a session on purpose:

- Open the Performance monitor panel and watch DOM nodes, JS event listeners and JS heap {e4}. Switch between two routes 10 times. If the listener count climbs in steps on every round trip and never comes back down, listeners are being added again.
- In the Console, `getEventListeners(document)` returns the listeners registered on `document` {e5}. Ten identical `keydown` listeners after 10 rounds means you have isolated it.
- Record in the Performance panel with Memory enabled, clicking Collect garbage at the start and end {e1}. If the heap after the final GC still ends higher than it began, that potentially means a memory leak {e1}. To find out who holds the objects, compare [[Heap snapshot]]s, as in the detached DOM question in the JS runtime area.

**3. Understand the mechanism.** `addEventListener` does not add a function a second time if that exact function is already in the target's listener list {e6}. But an anonymous function created again on every run is a different function, even with the same source, so every effect run adds a new listener {e6}. The effect above re-runs whenever `filters` changes and on every route visit, with no cleanup, so the handler count only grows. All handlers of one interaction count toward INP's processing duration {e2}. At the same time, old closures keep old `filters` and the state of screens already left, so the heap grows with session age. That is a [[Memory leak]]: the page uses more and more memory over time, and DevTools describes the symptom as performance getting progressively worse over time {e1}. During garbage collection all script execution is paused, so a large heap also adds input delay {e1}.

**4. Fix.** Whatever an effect registers, its [[Cleanup]] must remove {e7}. Group registrations under one [[AbortController]]: a listener given a `signal` is removed when `abort()` is called {e6}.

```js
useEffect(() => {
  const ac = new AbortController();
  document.addEventListener('keydown', (e) => handleShortcut(e, filters), { signal: ac.signal });
  const unsubscribe = store.subscribe(() => recomputeSummary(store.getState()));
  return () => { ac.abort(); unsubscribe(); };
}, [filters]);
```

`store.subscribe` does not take a `signal`, so its unsubscribe function has to be called separately.

**5. Verify and prevent regressions.** Repeat the 10 round trips: the listener count and heap return to baseline {e4}. In development, Strict Mode runs one extra setup and cleanup cycle before the real setup to check that cleanup "mirrors" setup {e7}. Write an E2E test that switches routes N times and then checks the listener or DOM node count; this is an experience-based practice {e11}. In the field, track `processingDuration` by session age after the fix ships {e3}.
## Trap: the obvious fix that is wrong
**Trap 1: wrapping the handler in `useCallback` so `addEventListener` skips duplicates.** Within one component instance, a stable function can stop the browser from adding it twice {e6}. But the listener is still never removed. When you leave the route, React destroys the state of the removed component {e8}, so the next visit is a new instance with a new function and the listener is added again; this is an inference from how Hooks belong to an instance {e11}. The old listener keeps running with its old closure and keeps the memory of the screen you left. This trap hides the symptom in one case and leaves the root bug in place.

**Trap 2: debouncing the shortcut or scheduling page reloads.** Debouncing only reduces how often the N handlers run, not N. Periodic reloads lose user state and hide the bug from the very RUM data you use to detect it; this is an experience-based judgment {e11}.
## Trade-offs
- **Grouping under an `AbortController` is tidy but not complete.** A `signal` only removes listeners registered with it {e6}. Timers, library subscriptions and observers must be cancelled separately in the same cleanup.
- **Keeping old screens in memory for fast back navigation is a deliberate trade-off.** Caching screens or loaded lists means higher memory, and it needs a cap, for example an LRU; tell it apart from a leak by checking whether the heap keeps growing with the number of round trips {e11}.
- **Measuring by session age costs effort.** You need an extra dimension in RUM and enough long sessions for the numbers to mean something; an app with few long sessions gives a weak signal {e11}.
## Follow-up questions
- **How do you tell a real leak from a heap that grows because of a legitimate cache?** A real leak grows with the number of repetitions of the same action and does not drop after a forced GC {e1}. A legitimate cache has a ceiling. Compare two heap snapshots after forcing GC and look for an object group that grew exactly N times after N rounds {e11}.
- **Strict Mode is on, so how did this slip through?** Strict Mode only runs one extra setup and cleanup cycle in development {e7}. It makes the bug show up earlier, as two listeners after one route visit, but it does not report anything; if nobody opens `getEventListeners` or the Performance monitor, nobody sees it {e5}.
- **What if the user switches routes very fast, before the old effect has cleaned up?** React runs cleanup with the old props and state before running setup with the new values, and runs cleanup one last time when the component is removed from the page {e7}. So as long as cleanup is correct, the ordering is safe.
- **What if it is not React, just a plain JS widget recreated on every route change?** Same principle: the widget needs a `destroy` function that removes everything it registered, and the router has to call it. That teardown lifecycle design is covered by the `AbortController` question in the JS runtime area.
- **Can you measure memory in production?** There are ways to sample it in production, but they require cross-origin isolation and exist only in some browsers; details are in the production memory question in the JS runtime area. For this problem, `processingDuration` by session age is usually an earlier and cheaper signal {e3} {e11}.
## 60-second model answer
INP that is fine in short sessions but bad in long ones points to a leak that grows with session age. An anonymous function created on every run is a new function, so `addEventListener` adds another listener every time the effect runs {e6}, and every handler of an interaction counts toward processing duration {e2}. A bigger heap also means longer garbage collection, which pauses all script {e1}. In the field I use `web-vitals` INP attribution and look at `processingDuration` by session age {e3}. In the lab I switch routes 10 times with the Performance monitor and `getEventListeners` to see the listener count climb in steps {e4} {e5}. The fix is cleanup that removes exactly what was registered, grouped with an `AbortController` {e6} {e7}. Wrapping the handler in `useCallback` does not fix it, because the listener is still never removed. The trade-off: timers and subscriptions need separate cancellation.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/memory-problems
  ghi-chu: "Nguyên văn: \"A page's performance gets progressively worse over time. This is possibly a symptom of a\" (memory leak); \"During collections, all script execution is paused.\"; \"It's a good practice to start and end your recording with a forced garbage collection.\"; \"the JS heap ends higher than it began\"; \"it would potentially mean a memory leak\"."
- id: e2
  loai: nguon
  url: https://web.dev/articles/inp
  ghi-chu: "Nguyên văn: \"we ignore one highest interaction for every 50 interactions\"; \"the processing duration of INP includes all event handler callbacks within that frame\"."
- id: e3
  loai: nguon
  url: https://github.com/GoogleChrome/web-vitals
  ghi-chu: README liệt kê các trường attribution của INP gồm interactionTarget, inputDelay, processingDuration.
- id: e4
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/performance-monitor
  ghi-chu: "Nguyên văn: \"The total number of DOM nodes, JavaScript event listeners, documents, and frames on the page.\"; \"it persists throughout page navigation\"."
- id: e5
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/console/utilities
  ghi-chu: "Nguyên văn: \"getEventListeners(object) returns the event listeners registered on the specified object.\""
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/EventTarget/addEventListener
  ghi-chu: "Nguyên văn: \"If the function or object is already in the list of event listeners for this target, the function or object is not added a second time.\"; \"anonymous functions are not identical even if defined using\"; \"The listener will be removed when the abort() method of the AbortController which owns the AbortSignal is called.\""
- id: e7
  loai: nguon
  url: https://react.dev/reference/react/useEffect
  ghi-chu: "Nguyên văn: \"When Strict Mode is on, React will run one extra development-only setup+cleanup cycle before the first real setup.\"; \"The cleanup function should stop or undo whatever the setup function was doing.\"; trang cũng mô tả cleanup chạy với props và state cũ trước setup mới, và chạy lần cuối khi component bị gỡ."
- id: e8
  loai: nguon
  url: https://react.dev/learn/preserving-and-resetting-state
  ghi-chu: "Nguyên văn: \"when React removes a component, it destroys its state\"."
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và suy luận (phân tích INP theo tuổi phiên, máy dev không thấy vì reload liên tục, useCallback không giúp qua lần mount mới vì cache của Hook gắn với instance, test E2E đếm listener, reload định kỳ che lỗi, phân biệt cache và rò bằng snapshot); chưa đối chiếu với một trang tài liệu cụ thể.
:::
