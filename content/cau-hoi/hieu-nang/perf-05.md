---
id: perf-05
mang: hieu-nang
tang: sau
tags: [loaf, long-animation-frames, inp, rum, third-party, devtools]
lien-quan: [perf-03, perf-01, js-01, react-12, web-02]
cap-nhat: 2026-12-14
---

:::vi
# INP xấu dần sau mỗi bản phát hành mà máy dev không tái hiện được: quy thủ phạm về đúng script ở field bằng Long Animation Frames
## Tình huống
Đề bài: [[INP]] [[p75]] của một trang thương mại điện tử tăng từ 190 ms lên 320 ms qua ba bản phát hành {e10}. Không ai tái hiện được trên MacBook của team: profile trong Performance panel không thấy [[Long task]] nào đáng kể. Trang có code của team, một widget chat bên thứ ba, script analytics và tag quảng cáo. RUM hiện chỉ gửi giá trị INP, không có attribution.

Một bạn đề xuất: "Bật Long Tasks API ở production, task nào dài thì biết."
## Câu hỏi
Bạn thu dữ liệu gì ở field để biết script nào gây ra các tương tác chậm, vì sao Long Tasks API không đủ, và kiểm lại thế nào sau khi sửa?
## Sơ đồ
Đi từ field tới script cụ thể:

```mermaid
flowchart TD
  F["RUM: INP p75 tăng sau mỗi bản phát hành"] --> A["web-vitals attribution: interactionTarget, 3 pha"]
  A --> L["LoAF giao với tương tác: longAnimationFrameEntries"]
  L --> S["Mảng scripts: sourceURL, invokerType, sourceFunctionName, forcedStyleAndLayoutDuration"]
  S --> G{"Gom theo sourceURL và bản phát hành"}
  G -->|"Script bên thứ ba"| T["Tải khi cần, hoãn, đàm phán với nhà cung cấp"]
  G -->|"Script của team"| O["Mở trong Performance panel, tách đọc và ghi layout"]
  T --> V["Kiểm lại: tỉ lệ LoAF của sourceURL đó và INP p75"]
  O --> V
```

Long task và long animation frame khác nhau ở đơn vị đo:

```mermaid
flowchart LR
  subgraph LT["Long Tasks API"]
    T1["Task 60 ms: có entry"]
    T2["Task 45 ms: không có entry"]
  end
  subgraph LF["Long Animation Frames API"]
    F1["Một khung hình: task 45 ms + task 40 ms + render"]
    F1 --> F2["Khung hình trễ quá 50 ms: có entry, kèm script từng phần"]
  end
```
## Cách xử lý
**1. Đo đúng thứ ở field.** Đổi RUM sang bản attribution của `web-vitals`: `onINP` trả `interactionTarget` là phần tử của tương tác, cùng ba pha `inputDelay`, `processingDuration`, `presentationDelay` {e2}. Nó còn trả `longAnimationFrameEntries`, các entry [[LoAF]] giao với tương tác đó; trình duyệt không hỗ trợ API này thì mảng rỗng {e2}. Không có API nào nối trực tiếp một entry INP với LoAF của nó, nên `web-vitals` ghép bằng thời gian bắt đầu và kết thúc {e1}. Gắn thêm số phiên bản phát hành vào từng sự kiện để so trước và sau mỗi bản {e11}.

**2. Hiểu LoAF cho bạn gì.** Một long animation frame là khi lần cập nhật render bị trễ quá 50 ms, cùng ngưỡng với Long Tasks API {e1}. Entry có `blockingDuration`, `renderStart`, `styleAndLayoutStart`, `firstUIEventTimestamp`, và mảng `scripts` cho mỗi script chạy lâu hơn 5 ms trong khung hình đó {e1}. Mỗi script có `invokerType` (ví dụ `event-listener` cho listener của click hay keyup), `sourceURL`, `sourceFunctionName`, và `forcedStyleAndLayoutDuration` là thời gian layout và style bị ép chạy bên trong hàm đó {e1}. Muốn xem rộng hơn khung hình của INP, lọc mọi LoAF có `firstUIEventTimestamp` (tức có tương tác) và `blockingDuration` cao {e1}.

```js
new PerformanceObserver((list) => {
  for (const e of list.getEntries()) {
    if (e.blockingDuration < 100 || !e.firstUIEventTimestamp) continue;
    const top = [...e.scripts].sort((a, b) => b.duration - a.duration).slice(0, 3)
      .map((s) => ({ src: s.sourceURL, type: s.invokerType, fn: s.sourceFunctionName,
                     forced: s.forcedStyleAndLayoutDuration }));
    queue.add({ name: 'loaf', blocking: e.blockingDuration, top, release: RELEASE });
  }
}).observe({ type: 'long-animation-frame', buffered: true });
```

**3. Khoanh vùng.** Gom các script theo `sourceURL` và `invokerType`, so giữa các bản phát hành {e11}. Giả sử kết quả cho thấy phần lớn thời gian chặn nằm trong script widget chat, chạy dạng `event-listener` ở mọi cú click, với `forcedStyleAndLayoutDuration` cao {e10}. Thời gian ép layout cao gợi ý [[Layout thrashing]]: đổi style rồi đọc lại ngay trong cùng task, làm trình duyệt phải layout đồng bộ {e1} {e4}.

**4. Sửa.** Với script bên thứ ba: chỉ tải widget chat khi người dùng mở chat, thay vì lúc tải trang; đây là phương án thiết kế, cần đo lại {e11}. Với code của team: tách phần đọc layout và phần ghi style, vì cập nhật style rồi đọc ngay giá trị buộc trình duyệt làm layout đồng bộ thay vì để sau khi callback chạy xong {e4}.

**5. Kiểm lại.** Trong Performance panel, bật "Dim 3rd parties" để chỉ tập trung vào script của mình {e3}. Ở field, theo dõi tỉ lệ LoAF có `sourceURL` của widget chat và INP p75 theo bản phát hành {e11}.
## Bẫy: cách sửa hiển nhiên mà sai
**Dùng Long Tasks API.** Long Tasks chỉ có mô hình attribution cơ bản: cùng lắm cho biết task xảy ra trong tài liệu chính hay trong `<iframe>` nào, không cho biết script hay hàm nào gọi nó {e1}. Nó cũng chỉ thấy từng task trên 50 ms, nên bỏ sót khung hình bị trễ do nhiều task nhỏ cộng lại, đúng thứ LoAF bắt được {e1}.

**Tin profile trên MacBook.** Throttling trong DevTools tính tương đối theo máy của bạn, và DevTools không thể giả lập đúng CPU điện thoại vì kiến trúc khác hẳn {e3}. Không thấy long task trên máy dev không chứng minh người dùng thật không có {e3} {e5}.

**Đọc `sourceFunctionName` như chỗ nóng chính xác.** Vị trí nguồn trong LoAF là điểm vào của script, không nhất thiết là chỗ trong script tốn nhiều thời gian nhất {e1}. Nó chỉ cho bạn biết mở file nào và từ hàm nào để profile tiếp.
## Đánh đổi
- **Payload và chi phí lưu trữ.** Gửi mảng `scripts` cho mọi khung hình là nhiều dữ liệu; lọc theo ngưỡng `blockingDuration` và chỉ giữ vài script dài nhất là cách giữ payload nhỏ, đây là nhận định kinh nghiệm {e11}.
- **Bộ đệm có giới hạn.** Bộ đệm `long-animation-frame` chỉ giữ 200 entry, giống long tasks, nên dùng observer thay vì đọc lại timeline sau {e1}.
- **Có điểm mù.** Attribution chỉ có cho script trên main thread của trang, kể cả iframe cùng origin {e1}. Iframe khác origin, web worker, service worker và code extension không có attribution {e1}. Script khác origin tải không qua CORS chỉ có `sourceURL`, `sourceFunctionName` rỗng {e1}.
- **Chỉ đại diện trình duyệt hỗ trợ.** Trang Chrome ghi API có từ Chrome 123; ở trình duyệt không hỗ trợ, `longAnimationFrameEntries` là mảng rỗng, nên phát hiện tính năng trước khi đăng ký {e1} {e2}.
## Câu đào sâu
- **`blockingDuration` khác `duration` thế nào?** `blockingDuration` là tổng phần vượt 50 ms của các task dài, tính cả thời gian render cuối trong task dài nhất {e1}. Ví dụ của Chrome: hai task 55 ms và 65 ms rồi render 20 ms thì `duration` khoảng 140 ms nhưng `blockingDuration` là 40 ms {e1}.
- **Chrome có định bỏ Long Tasks API không?** Không, hiện chưa có kế hoạch deprecate Long Tasks API, dù Chrome coi LoAF là API tốt hơn và đầy đủ hơn để đo long task {e1}. Chẩn đoán INP là một trong những lý do chính Chrome làm ra LoAF {e1}.
- **INP tệ chỉ ở vài giây đầu sau khi tải: LoAF cho thấy gì?** Khi đó pha `inputDelay` lớn, vì main thread đang bận việc khác lúc người dùng tương tác {e2}. Đánh giá script trong lúc tải trang là một nguyên nhân có thể kéo dài input delay {e4}. Trong LoAF, việc đánh giá script có `invokerType` riêng là `classic-script` hoặc `module-script`, nên lọc theo hai giá trị này để thấy script nào đang chiếm main thread lúc tải {e1}.
- **`sourceURL` rỗng trên phần lớn khung hình dài, nghĩa là gì?** Có thể khung hình dài không do JavaScript, mà do render; hoặc do JavaScript nhưng không thể cấp attribution vì lý do riêng tư, chủ yếu là JavaScript không thuộc trang {e1}.
- **Có nên tự viết thay vì dùng `web-vitals`?** Có thể, nhưng phải tự ghép LoAF với tương tác theo thời gian bắt đầu và kết thúc {e1}. `web-vitals` từ v4 đã gắn sẵn các LoAF giao với tương tác INP vào attribution {e1}.
## Trả lời mẫu 60 giây
Máy dev không tái hiện được thì phải lấy bằng chứng từ field, vì throttling của DevTools không giả lập đúng CPU điện thoại {e3}. Tôi đổi RUM sang bản attribution của web-vitals để có phần tử của tương tác, ba pha, và các long animation frame giao với tương tác đó {e2}. Long Tasks API không đủ: nó không nói script nào gây ra, và bỏ sót khung hình bị trễ do nhiều task nhỏ {e1}. LoAF cho mỗi script dài hơn 5 ms kèm sourceURL, invokerType và thời gian ép layout {e1}. Tôi gom theo sourceURL và bản phát hành để thấy script nào mới đóng góp; nếu là widget chat bên thứ ba thì chỉ tải nó khi người dùng cần {e11}. Đánh đổi là payload lớn hơn và có điểm mù: iframe khác origin, worker và extension không có attribution {e1}. Kiểm lại bằng tỉ lệ LoAF của script đó và INP p75 theo bản phát hành {e11}.
:::

:::en
# INP gets worse with every release and nobody can reproduce it on a dev machine: attributing the culprit to the right script in the field with Long Animation Frames
## Scenario
The setup: the p75 [[INP]] of an e-commerce page went from 190 ms to 320 ms over three releases {e10}. Nobody can reproduce it on the team's MacBooks: a profile in the Performance panel shows no significant [[Long task]]. The page has the team's own code, a third-party chat widget, an analytics script and ad tags. RUM currently sends only the INP value, with no attribution.

A teammate suggests: "Turn on the Long Tasks API in production, and the long tasks will tell us."
## Question
What do you collect in the field to know which script causes the slow interactions, why is the Long Tasks API not enough, and how do you verify after the fix?
## Diagram
From field data to a specific script:

```mermaid
flowchart TD
  F["RUM: INP p75 rises after every release"] --> A["web-vitals attribution: interactionTarget, 3 phases"]
  A --> L["LoAFs intersecting the interaction: longAnimationFrameEntries"]
  L --> S["scripts array: sourceURL, invokerType, sourceFunctionName, forcedStyleAndLayoutDuration"]
  S --> G{"Group by sourceURL and release"}
  G -->|"Third-party script"| T["Load on demand, defer, talk to the vendor"]
  G -->|"Team's own script"| O["Open it in the Performance panel, separate layout reads and writes"]
  T --> V["Verify: share of LoAFs from that sourceURL, and INP p75"]
  O --> V
```

Long tasks and long animation frames differ in what they measure:

```mermaid
flowchart LR
  subgraph LT["Long Tasks API"]
    T1["60 ms task: has an entry"]
    T2["45 ms task: no entry"]
  end
  subgraph LF["Long Animation Frames API"]
    F1["One frame: 45 ms task + 40 ms task + render"]
    F1 --> F2["Frame delayed beyond 50 ms: has an entry, with per-script detail"]
  end
```
## How to approach it
**1. Measure the right thing in the field.** Switch RUM to the attribution build of `web-vitals`: `onINP` reports `interactionTarget`, the element of the interaction, and the three phases `inputDelay`, `processingDuration`, `presentationDelay` {e2}. It also reports `longAnimationFrameEntries`, the [[LoAF]] entries intersecting that interaction; in browsers without the API the array is empty {e2}. There is no direct API that links an INP entry to its LoAF, so `web-vitals` matches them by start and end times {e1}. Attach the release version to every event so you can compare before and after each release {e11}.

**2. Know what LoAF gives you.** A long animation frame is when a rendering update is delayed beyond 50 ms, the same threshold as the Long Tasks API {e1}. An entry has `blockingDuration`, `renderStart`, `styleAndLayoutStart`, `firstUIEventTimestamp`, and a `scripts` array for each script longer than 5 ms in that frame {e1}. Each script has an `invokerType` (for example `event-listener` for a click or keyup listener), `sourceURL`, `sourceFunctionName`, and `forcedStyleAndLayoutDuration`, the time spent on forced layout and style inside that function {e1}. To look beyond the INP frame, filter all LoAFs that have a `firstUIEventTimestamp` (meaning an interaction) and a high `blockingDuration` {e1}.

```js
new PerformanceObserver((list) => {
  for (const e of list.getEntries()) {
    if (e.blockingDuration < 100 || !e.firstUIEventTimestamp) continue;
    const top = [...e.scripts].sort((a, b) => b.duration - a.duration).slice(0, 3)
      .map((s) => ({ src: s.sourceURL, type: s.invokerType, fn: s.sourceFunctionName,
                     forced: s.forcedStyleAndLayoutDuration }));
    queue.add({ name: 'loaf', blocking: e.blockingDuration, top, release: RELEASE });
  }
}).observe({ type: 'long-animation-frame', buffered: true });
```

**3. Narrow it down.** Group scripts by `sourceURL` and `invokerType` and compare across releases {e11}. Suppose the result shows most of the blocking time inside the chat widget script, running as an `event-listener` on every click, with a high `forcedStyleAndLayoutDuration` {e10}. High forced layout time points to [[Layout thrashing]]: changing styles and then reading them back in the same task, which forces the browser to lay out synchronously {e1} {e4}.

**4. Fix.** For the third-party script: load the chat widget only when the user opens the chat, instead of at page load; this is a design option that needs to be measured again {e11}. For the team's own code: separate layout reads from style writes, because updating styles and immediately reading values forces the browser to do layout synchronously instead of after the callbacks finish {e4}.

**5. Verify.** In the Performance panel, turn on "Dim 3rd parties" to focus on your own scripts {e3}. In the field, track the share of LoAFs with the chat widget's `sourceURL` and INP p75 per release {e11}.
## Trap: the obvious fix that is wrong
**Using the Long Tasks API.** Long Tasks only has a basic attribution model: at best it tells you whether the task happened in the top-level document or in which `<iframe>`, not which script or function called it {e1}. It also only sees individual tasks over 50 ms, so it misses frames delayed by several small tasks added together, exactly what LoAF catches {e1}.

**Trusting a MacBook profile.** DevTools throttling is relative to your own computer, and DevTools cannot truly simulate mobile CPUs because their architecture is very different {e3}. Seeing no long tasks on a dev machine does not prove real users have none {e3} {e5}.

**Reading `sourceFunctionName` as the exact hot spot.** LoAF source locations are the script entry point, not necessarily the place in the script that took the most time {e1}. It only tells you which file and which function to start profiling from.
## Trade-offs
- **Payload and storage cost.** Sending the `scripts` array for every frame is a lot of data; filtering by a `blockingDuration` threshold and keeping only the few longest scripts keeps the payload small, which is an experience-based observation {e11}.
- **The buffer is limited.** The `long-animation-frame` buffer holds only 200 entries, the same as long tasks, so use an observer rather than reading the timeline later {e1}.
- **There are blind spots.** Script attribution is only provided for scripts on the page's main thread, including same-origin iframes {e1}. Cross-origin iframes, web workers, service workers and extension code get no attribution {e1}. No-cors cross-origin scripts only get a `sourceURL`, with an empty `sourceFunctionName` {e1}.
- **It only represents supporting browsers.** The Chrome page lists the API as available from Chrome 123; in browsers without it, `longAnimationFrameEntries` is an empty array, so feature-detect before observing {e1} {e2}.
## Follow-up questions
- **How does `blockingDuration` differ from `duration`?** `blockingDuration` is the sum of the parts of long tasks over 50 ms, including the final render time within the longest task {e1}. Chrome's example: two tasks of 55 ms and 65 ms followed by a 20 ms render give a `duration` of about 140 ms but a `blockingDuration` of 40 ms {e1}.
- **Is Chrome going to remove the Long Tasks API?** No, there are currently no plans to deprecate the Long Tasks API, even though Chrome considers LoAF a better, more complete API for measuring long tasks {e1}. Diagnosing INP is one of the main reasons Chrome built LoAF {e1}.
- **INP is bad only in the first few seconds after load: what does LoAF show?** Then the `inputDelay` phase is large, because the main thread is busy with other work when the user interacts {e2}. Script evaluation during page load is one thing that can extend input delay {e4}. In LoAF, script evaluation has its own `invokerType`, `classic-script` or `module-script`, so filter on those two values to see which scripts hold the main thread during load {e1}.
- **`sourceURL` is empty on most long frames: what does that mean?** The long frame may not be caused by JavaScript at all but by rendering; or it is JavaScript but attribution cannot be provided for privacy reasons, mainly JavaScript not owned by the page {e1}.
- **Should you write it yourself instead of using `web-vitals`?** You can, but you have to match LoAFs to interactions yourself by comparing start and end times {e1}. Since v4, `web-vitals` already attaches the LoAFs that intersect the INP interaction to its attribution {e1}.
## 60-second model answer
If the dev machine can't reproduce it, the evidence has to come from the field, because DevTools throttling cannot truly simulate a phone CPU {e3}. I switch RUM to the web-vitals attribution build to get the interaction's element, its three phases, and the long animation frames that intersect it {e2}. The Long Tasks API is not enough: it doesn't say which script caused the task, and it misses frames delayed by several small tasks {e1}. LoAF lists every script longer than 5 ms with its sourceURL, invokerType and forced layout time {e1}. I group by sourceURL and release to see which script is new; if it's a third-party chat widget, I load it only when the user needs it {e11}. The trade-off is a bigger payload and some blind spots: cross-origin iframes, workers and extensions have no attribution {e1}. I verify with that script's share of LoAFs and INP p75 per release {e11}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.chrome.com/docs/web-platform/long-animation-frames
  ghi-chu: "Hỗ trợ Chrome 123; long animation frame is when a rendering update is delayed beyond 50 milliseconds (the same as the threshold for the Long Tasks API); blockingDuration, renderStart, styleAndLayoutStart, firstUIEventTimestamp; attribution for scripts longer than 5 milliseconds; invokerType event-listener; sourceURL, sourceFunctionName, forcedStyleAndLayoutDuration (see thrashing); Long Tasks API only has a basic attribution model ... not the script or function; There is no direct API to link an INP entry with its related LoAF entry; web-vitals includes all intersecting LoAFs ... from v4; buffer size is set to 200, the same as for long-tasks; Script attribution is only provided for scripts running in the main thread of a page, including same-origin iframes; Cross-origin iframes, web workers, service workers, and extension code ... won't have script attribution; no-cors cross-origin scripts chỉ có sourceURL, sourceFunctionName rỗng; source locations will be the script entry point; ví dụ 55 ms + 65 ms + render 20 ms cho duration ~140 ms và blockingDuration 40 ms; LoAF is a better, more complete API for measuring long tasks, at this time, there are no plans to deprecate the Long Tasks API; use case rõ nhất là chẩn đoán INP; invokerType classic-script và module-script cho script evaluation; attribution cannot be provided for various privacy reasons (JavaScript not owned by the page)."
- id: e2
  loai: nguon
  url: https://github.com/GoogleChrome/web-vitals
  ghi-chu: "Attribution của onINP có interactionTarget, inputDelay (main thread being busy with other work), processingDuration, presentationDelay, longAnimationFrameEntries (If the browser does not support the Long Animation Frame API ... this array will be empty)."
- id: e3
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/performance/reference
  ghi-chu: "Throttling is relative to your computer's capabilities; DevTools can't truly simulate the CPUs of mobile devices; check Dim 3rd parties để chỉ tập trung vào first-party scripts."
- id: e4
  loai: nguon
  url: https://web.dev/articles/optimize-inp
  ghi-chu: "Layout thrashing (forced synchronous layout) xảy ra khi update styles in JavaScript, and then read them in the same task, buộc trình duyệt layout đồng bộ thay vì sau khi event callbacks chạy xong; script evaluation có thể kéo dài input delay lúc trang tải."
- id: e5
  loai: nguon
  url: https://web.dev/articles/lab-and-field-data-differences
  ghi-chu: "field data is what you should use to prioritize your efforts."
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu và kết quả gom nhóm giả định để dựng tình huống, không phải số đo thật.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về vận hành RUM với LoAF (gắn số phiên bản phát hành, gom theo sourceURL, lọc ngưỡng để giữ payload nhỏ, tải widget bên thứ ba khi cần). Trang Chrome (e1) mô tả các trường và ví dụ lọc, không nói thẳng các bước vận hành này.
:::
