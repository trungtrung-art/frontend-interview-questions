---
id: react-14
mang: react
tang: sau
tags: [react, use-transition, async-action, race-condition, use-action-state]
lien-quan: [react-09, react-13, react-15, react-24]
cap-nhat: 2026-12-07
---

:::vi
# Đã bọc startTransition mà bảng vẫn bị thay bằng spinner và hiện lẫn kết quả: hàm async trong Transition
## Tình huống
Giả sử trang "Đơn hàng" của admin có thanh lọc trạng thái (Tất cả, Đang giao, Đã hủy). Mỗi hàng của bảng đọc tên khách bằng `use(getCustomer(id))` bên trong một `<Suspense>`, promise lấy từ cache của thư viện dữ liệu. Code đổi bộ lọc hiện tại là:

```js
function selectFilter(f) {
  setFilter(f); // nút lọc sáng ngay
  startTransition(async () => {
    const orders = await fetchOrders(f);
    setResult({ filter: f, orders });
  });
}
```

Đề bài có ba báo lỗi {e11}. Một: mỗi lần đổi lọc, bảng đang hiện bị thay bằng spinner "Đang tải bảng…" dù code đã dùng `startTransition`. Hai: bấm nhanh "Đang giao" rồi "Đã hủy", nút "Đã hủy" đang sáng mà bảng lại hiện các đơn đang giao. Ba: ở màn sửa đơn, ô số lượng cũng gọi API trong `startTransition`, bấm "+1" ba lần liên tiếp từ 1 thì đôi khi cả màn hình lẫn database dừng ở 2 thay vì 4.
## Câu hỏi
Vì sao `startTransition` không giữ được bảng cũ, vì sao kết quả hiện lẫn thứ tự, bạn chứng minh bằng cách nào, và sửa ra sao cho cả thao tác đọc (bộ lọc) lẫn thao tác ghi (số lượng)?
## Sơ đồ
React chỉ đánh dấu là Transition những cập nhật được lên lịch đồng bộ trong lúc hàm action đang chạy, còn cập nhật sau `await` thì không {e1}. Repro cho thấy hai lần bấm lọc với phản hồi về ngược thứ tự kết thúc bằng bảng của lần bấm cũ {e2}:

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant R as React
  participant S as Server
  U->>R: "Bấm Đang giao: setFilter + startTransition(async)"
  R->>S: "GET đơn đang giao (chậm)"
  U->>R: "Bấm Đã hủy: setFilter + startTransition(async)"
  R->>S: "GET đơn đã hủy (nhanh)"
  S-->>R: "Đơn đã hủy về trước"
  Note over R: "Chưa commit: các Transition đang chạy bị gộp"
  S-->>R: "Đơn đang giao về sau"
  R->>R: "Commit cuối: nút Đã hủy, bảng Đang giao (sai)"
```

Chọn cách sửa theo loại thao tác:

```mermaid
flowchart TD
  A["Action async trong startTransition"] --> B{"Set state sau await?"}
  B -->|"Có"| C["Bọc lại startTransition sau mỗi await"]
  C --> D{"Đọc hay ghi?"}
  D -->|"Đọc: bộ lọc, tìm kiếm"| E["Kết quả mới nhất thắng: hủy request cũ bằng AbortController, bỏ kết quả cũ"]
  D -->|"Ghi: số lượng, giỏ hàng"| F["Xếp hàng: useActionState, thêm useOptimistic cho phản hồi tức thì"]
```
## Cách xử lý
**1. Đo: tách hai lỗi ra cho rõ.** Ghi log mỗi request với bộ lọc gửi đi, thời điểm gửi và về bằng `performance.now()`, rồi so với bộ lọc đang sáng ở lần commit cuối. Bấm thật nhanh trên mạng chậm để tái hiện ca phản hồi về ngược thứ tự {e12}. Với lỗi spinner, mở Performance panel của Chrome và xem [[React Performance Tracks]]: Scheduler track có subtrack Transition cho việc không chặn, thường khởi từ `startTransition` {e8}. Các track này chỉ có ở bản development và bản profiling {e8}. Repro dùng React 19 trên jsdom và tái hiện cả ba lỗi một cách tất định {e2}.

**2. Khoanh vùng lỗi spinner: cập nhật sau `await` không còn là Transition.** React gọi hàm action ngay và đánh dấu là Transition mọi cập nhật được lên lịch đồng bộ trong lúc hàm đó chạy {e4}. Khi dùng `await` trong hàm truyền vào `startTransition`, các cập nhật xảy ra sau `await` không được đánh dấu là Transition {e1}. react.dev gọi đây là giới hạn của JavaScript, do React mất phạm vi của ngữ cảnh async {e1}. Vì thế `setResult` sau `await` là cập nhật khẩn {e1}. Khi một component suspend, Suspense boundary gần nhất chuyển sang hiện fallback, và React chỉ tránh fallback không mong muốn với cập nhật không khẩn {e6}. Repro đo đúng điều này: lúc danh sách mới đã về mà tên khách chưa về, bảng cũ bị ẩn và fallback hiện ra {e2}.

**3. Sửa lỗi spinner: bọc lại `startTransition` sau mỗi `await`.** react.dev yêu cầu bọc mọi cập nhật state sau mỗi `await` trong một lời gọi `startTransition` {e1}. Trong Transition, React chờ đủ dữ liệu để không hiện fallback không mong muốn {e6}. Repro xác nhận: bảng cũ vẫn hiện, `isPending` là `true` cho tới khi tên khách về {e2}. Nếu component nhận một prop `action` từ cha, hãy `await` nó bên trong Transition để action đó sync hay async đều được {e1}.

**4. Khoanh vùng lỗi lệch thứ tự: Transition không bảo đảm thứ tự.** Bọc lại chưa đủ. Nếu `await` bên trong `startTransition`, cập nhật có thể xảy ra lệch thứ tự, vì React không biết thứ tự mong muốn khi cập nhật được lên lịch bất đồng bộ {e3}. react.dev nói rõ Action trong Transition không bảo đảm thứ tự thực thi {e3}. Đây là một [[Race condition]] {e3}. Repro còn cho thấy một hệ quả của việc các Transition đang chạy bị gộp lại {e4}: khi request cũ còn bay, kết quả "Đã hủy" đã về vẫn chưa được commit, rồi commit cuối lại là bảng "Đang giao" {e2}.

**5. Sửa cho thao tác đọc: kết quả mới nhất thắng.** Với trường hợp nâng cao, react.dev bảo bạn tự viết logic xếp hàng và hủy {e3}. Với bộ lọc, chỉ lần bấm mới nhất có nghĩa, nên mỗi lần bấm hãy gọi `abort()` trên [[AbortController]] của request trước, tạo controller mới, và trước khi set state thì so id của lần bấm với id mới nhất lưu trong `useRef`. Khi `abort()` được gọi, promise của `fetch()` bị reject với `DOMException` tên `AbortError` {e9}. Hãy bắt lỗi này và `return`, vì hàm action trả về promise bị reject thì có thể bị Error Boundary hiện thành lỗi {e13}. Kiểm id vẫn cần, vì request có thể bị hủy sau khi `fetch()` đã xong nhưng trước khi đọc body, lúc đó việc đọc body mới reject {e9}. Repro: 1 request bị hủy, bảng khớp nút "Đã hủy" ngay khi phản hồi mới về, không có lỗi {e2}.

**6. Sửa cho thao tác ghi: xếp hàng bằng `useActionState`.** Với thao tác ghi, bỏ kết quả cũ là không đủ, vì server đã nhận cả ba request song song {e2}. Với các trường hợp phổ biến, react.dev đưa ra `useActionState` và `<form>` action để lo thứ tự giúp bạn {e3}. React xếp hàng và chạy tuần tự các lần gọi `dispatchAction`, mỗi lần gọi `reducerAction` nhận kết quả của lần trước {e5}. Repro: `useTransition` gửi song song thì có 3 request cùng bay, server xử lý xong theo thứ tự 3, 4, 2 nên màn hình và server dừng ở 2; `useActionState` chỉ có 1 request mỗi lúc, gửi lần lượt 2, 3, 4 và cả hai đều là 4 {e2}. Nếu `reducerAction` set state khác sau `await`, vẫn phải bọc thêm `startTransition` {e5}.

**7. Kiểm lại.** Chạy lại repro sau mỗi thay đổi {e2}. Trên trình duyệt, lặp lại kịch bản bấm nhanh trên mạng chậm và xác nhận log: bộ lọc của lần commit cuối luôn trùng bộ lọc đang sáng, giá trị server lưu trùng giá trị màn hình {e12}.
## Bẫy: cách sửa hiển nhiên mà sai
**"Bọc lại `startTransition` sau `await` là xong."** Cách này đúng là cần, và nó sửa được lỗi spinner {e1}. Nhưng ví dụ trên react.dev bọc đúng như vậy vẫn ghi rõ là không xử lý request hoàn thành lệch thứ tự {e3}. Repro cho thấy sau khi bọc lại, nút lọc là "Đã hủy" còn bảng vẫn là kết quả "Đang giao" {e2}. Đây là hai lỗi khác nhau, và sửa lỗi đầu dễ làm ta tưởng đã sửa cả lỗi sau {e12}.

**Dùng một cách sửa cho cả đọc lẫn ghi.** Mang mẹo "bỏ kết quả cũ" sang ô số lượng chỉ làm màn hình hiện đúng giá trị cuối mà client gửi, còn server vẫn nhận ba request song song và lưu theo thứ tự request xử lý xong; trong repro, server lưu theo thứ tự đó và dừng ở 2 {e2}. Ngược lại, dùng `useActionState` cho bộ lọc thì mỗi lần bấm phải chờ request trước xong, vì React phải chờ Action trước xong rồi mới gọi Action sau {e5}.
## Đánh đổi
- **`useActionState` chậm hơn khi bấm nhiều lần.** React phải chờ Action trước xong mới gọi Action sau, nên các lần bấm cộng dồn thời gian chờ {e5}. react.dev gợi ý thường giải quyết bằng `useOptimistic`, còn ca phức tạp thì cân nhắc hủy action đang xếp hàng hoặc bỏ `useActionState` {e5}. Muốn chạy các Action song song thì dùng thẳng `useState` và `useTransition` {e5}.
- **Một lỗi làm mất cả hàng đợi.** Nếu `dispatchAction` ném lỗi, React hủy mọi action đang xếp hàng và hiện Error Boundary gần nhất {e5}. Lỗi nghiệp vụ dự kiến được (hết hàng, sai dữ liệu) nên trả về trong state thay vì ném {e5}.
- **Hủy request không hủy việc server đã làm.** `abort()` dừng phía client {e9}, còn server có thể đã xử lý xong. Với thao tác ghi, server vẫn nên có cơ chế chống ghi đè lệch thứ tự như số phiên bản hoặc khóa idempotency {e14}.
- **Khi nào không cần Transition.** Cập nhật Transition không dùng được để điều khiển ô nhập chữ {e4}. Nếu chỉ cần hiện trạng thái đang tải mà không cần giữ nội dung cũ hay không chặn tương tác, một state `isLoading` đơn giản dễ đọc hơn {e12}.
## Câu đào sâu
- **Vì sao React không tự nhận ra cập nhật sau `await`?** react.dev nói đây là giới hạn của JavaScript, do React mất phạm vi của ngữ cảnh async, và giới hạn sẽ được gỡ khi có AsyncContext {e1}. Đề xuất Async Context hiện ở Stage 2 của TC39, nên chưa dùng được {e10}.
- **`isPending` của hai lần bấm lọc chồng nhau hoạt động thế nào?** Khi có nhiều Transition đang chạy, React hiện gộp chúng lại {e4}. Repro thấy `isPending` vẫn `true` và kết quả mới chưa được commit cho tới khi request cũ cũng xong; hủy request cũ thì kết quả mới hiện ngay {e2}.
- **Gõ vào ô tìm kiếm khi bảng đang render trong Transition thì sao?** Cập nhật Transition bị các cập nhật khác ngắt: React xử lý cập nhật của ô input trước rồi render lại phần đang làm dở {e4}. Bản thân giá trị của ô input không được để trong Transition {e4}.
- **Dùng `startTransition` import thẳng từ `react` thay vì từ `useTransition` có khác gì?** Bản độc lập vẫn đánh dấu được Transition nhưng không có `isPending`, và Error Boundary không bắt được lỗi từ Transition của nó {e13}.
- **Gọi setter của `useOptimistic` ngoài Action thì sao?** Giá trị lạc quan hiện thoáng qua rồi quay lại ngay giá trị gốc, vì không có Transition để giữ nó trong lúc Action chạy {e7}.
## Trả lời mẫu 60 giây
Có hai lỗi chồng nhau. Thứ nhất, React chỉ đánh dấu là Transition những cập nhật xảy ra đồng bộ trong hàm action, còn set state sau await là cập nhật khẩn {e1}. Cập nhật khẩn làm Suspense boundary đã hiện chuyển về fallback, nên bảng bị thay bằng spinner {e6}. Tôi đo bằng log request và repro, rồi sửa bằng cách bọc lại startTransition sau mỗi await {e2}. Thứ hai, Transition không bảo đảm thứ tự, nên phản hồi của lần bấm cũ về sau sẽ đè kết quả mới {e3}. Với thao tác đọc như bộ lọc, tôi hủy request cũ bằng AbortController và bỏ kết quả không phải của lần bấm mới nhất {e9}. Với thao tác ghi như số lượng, tôi dùng useActionState để React xếp hàng, mỗi lần nhận kết quả của lần trước {e5}. Cái giá là các lần bấm phải chờ nhau, nên tôi thêm useOptimistic cho phản hồi tức thì {e5}.
:::

:::en
# startTransition is already there, yet the table flips to a spinner and shows mixed-up results: async functions in a Transition
## Scenario
Suppose an admin "Orders" page has a status filter bar (All, Shipping, Cancelled). Each table row reads the customer's name with `use(getCustomer(id))` inside a `<Suspense>`, with the promise coming from a data library's cache. The current filter code is:

```js
function selectFilter(f) {
  setFilter(f); // the filter button lights up immediately
  startTransition(async () => {
    const orders = await fetchOrders(f);
    setResult({ filter: f, orders });
  });
}
```

The scenario has three bug reports {e11}. First: on every filter change, the visible table is replaced by a "Loading table…" spinner even though the code uses `startTransition`. Second: click "Shipping" and then "Cancelled" quickly, and the "Cancelled" button is lit while the table shows shipping orders. Third: on the order edit screen, the quantity stepper also calls the API inside `startTransition`, and clicking "+1" three times in a row from 1 sometimes leaves both the screen and the database at 2 instead of 4.
## Question
Why doesn't `startTransition` keep the old table on screen, why do results show up out of order, how do you prove it, and how do you fix it for both the read operation (the filter) and the write operation (the quantity)?
## Diagram
React only marks as Transitions the updates scheduled synchronously while the action function is running, not the updates after an `await` {e1}. The repro shows that two filter clicks whose responses arrive in reverse order end with the table of the older click {e2}:

```mermaid
sequenceDiagram
  participant U as User
  participant R as React
  participant S as Server
  U->>R: "Click Shipping: setFilter + startTransition(async)"
  R->>S: "GET shipping orders (slow)"
  U->>R: "Click Cancelled: setFilter + startTransition(async)"
  R->>S: "GET cancelled orders (fast)"
  S-->>R: "Cancelled orders arrive first"
  Note over R: "Not committed yet: ongoing Transitions are batched"
  S-->>R: "Shipping orders arrive later"
  R->>R: "Final commit: Cancelled button, Shipping table (wrong)"
```

Pick the fix by the kind of operation:

```mermaid
flowchart TD
  A["Async action inside startTransition"] --> B{"Setting state after await?"}
  B -->|"Yes"| C["Wrap again in startTransition after every await"]
  C --> D{"Read or write?"}
  D -->|"Read: filter, search"| E["Latest wins: abort the old request with AbortController, drop stale results"]
  D -->|"Write: quantity, cart"| F["Queue: useActionState, add useOptimistic for instant feedback"]
```
## How to approach it
**1. Measure: separate the two bugs.** Log each request with the filter it was sent for and its send and arrival times using `performance.now()`, then compare against the filter that is lit at the final commit. Click very quickly on a slow network to reproduce responses arriving in reverse order {e12}. For the spinner bug, open Chrome's Performance panel and look at the [[React Performance Tracks]]: the Scheduler track has a Transition subtrack for non-blocking work, usually initiated via `startTransition` {e8}. These tracks are only available in development and profiling builds {e8}. The repro uses React 19 on jsdom and reproduces all three bugs deterministically {e2}.

**2. Isolate the spinner bug: updates after `await` are no longer Transitions.** React calls the action immediately and marks as Transitions all state updates scheduled synchronously while it runs {e4}. When you use `await` inside a function passed to `startTransition`, the state updates that happen after the `await` are not marked as Transitions {e1}. react.dev calls this a JavaScript limitation, caused by React losing the scope of the async context {e1}. So `setResult` after the `await` is an urgent update {e1}. When a component suspends, the closest Suspense boundary switches to showing the fallback, and React only prevents unwanted fallbacks during non-urgent updates {e6}. The repro measures exactly this: when the new list has arrived but the customer names have not, the old table is hidden and the fallback appears {e2}.

**3. Fix the spinner bug: wrap in `startTransition` again after every `await`.** react.dev says to wrap state updates after each `await` in a `startTransition` call {e1}. During a Transition, React waits until enough data has loaded to prevent an unwanted fallback {e6}. The repro confirms it: the old table stays visible and `isPending` is `true` until the customer names arrive {e2}. If a component receives an `action` prop from its parent, `await` it inside the Transition so that the action can be either sync or async {e1}.

**4. Isolate the ordering bug: Transitions don't guarantee order.** Wrapping again is not enough. If you `await` inside `startTransition`, updates can happen out of order, because React cannot know the intended order when updates are scheduled asynchronously {e3}. react.dev states that Actions within a Transition do not guarantee execution order {e3}. This is a [[Race condition]] {e3}. The repro also shows a consequence of ongoing Transitions being batched together {e4}: while the old request is still in flight, the "Cancelled" result that already arrived is not committed, and then the final commit is the "Shipping" table {e2}.

**5. Fix reads: the latest result wins.** For advanced cases, react.dev says you need to implement your own queuing and abort logic {e3}. For a filter only the latest click matters, so on every click call `abort()` on the previous request's [[AbortController]], create a new controller, and before setting state compare the click's id with the latest id stored in a `useRef`. When `abort()` is called, the `fetch()` promise rejects with a `DOMException` named `AbortError` {e9}. Catch it and `return`, because an action function that returns a rejected promise can be shown as an error by an Error Boundary {e13}. The id check is still needed, because a request can be aborted after `fetch()` has been fulfilled but before the body is read, and only reading the body rejects then {e9}. Repro: 1 request is aborted, the table matches the "Cancelled" button as soon as the new response arrives, and there is no error {e2}.

**6. Fix writes: queue with `useActionState`.** For writes, dropping stale results is not enough, because the server has already received all three requests in parallel {e2}. For common cases, react.dev provides `useActionState` and `<form>` actions that handle ordering for you {e3}. React queues and executes multiple calls to `dispatchAction` sequentially, and each call to `reducerAction` receives the result of the previous call {e5}. Repro: with `useTransition` sending in parallel there are 3 requests in flight, the server finishes them in the order 3, 4, 2, so the screen and the server stop at 2; with `useActionState` there is 1 request at a time, sent as 2, 3, 4, and both end at 4 {e2}. If `reducerAction` sets other state after an `await`, you still need an extra `startTransition` {e5}.

**7. Verify.** Re-run the repro after every change {e2}. In the browser, repeat the quick-click scenario on a slow network and check the log: the filter of the final commit always equals the lit filter, and the value stored on the server equals the value on screen {e12}.
## Trap: the obvious fix that is wrong
**"Wrapping in `startTransition` again after `await` is enough."** It is necessary, and it does fix the spinner bug {e1}. But the react.dev example that wraps exactly like this explicitly says it does not handle requests completing out of order {e3}. The repro shows that after wrapping again, the filter button says "Cancelled" while the table is still the "Shipping" result {e2}. These are two different bugs, and fixing the first one easily makes you think you fixed both {e12}.

**Using one fix for both reads and writes.** Moving the "drop stale results" trick to the quantity stepper only makes the screen show the last value the client sent, while the server still receives three parallel requests and stores them in the order they finish; in the repro the server stores in that order and stops at 2 {e2}. Conversely, using `useActionState` for the filter makes every click wait for the previous request, because React has to wait for the previous Action to finish before calling the next one {e5}.
## Trade-offs
- **`useActionState` is slower under repeated clicks.** React has to wait for the previous Action to finish before calling the next one, so the waits add up {e5}. react.dev suggests you can typically solve this with `useOptimistic`, and for more complex cases consider cancelling queued actions or not using `useActionState` {e5}. To run Actions in parallel, use `useState` and `useTransition` directly {e5}.
- **One error drops the whole queue.** If `dispatchAction` throws an error, React cancels all queued actions and shows the nearest Error Boundary {e5}. Expected business errors (out of stock, invalid data) should be returned in state rather than thrown {e5}.
- **Aborting a request does not undo the server's work.** `abort()` stops the client side {e9}, but the server may already have processed it. For writes, the server should still guard against out-of-order overwrites with something like a version number or an idempotency key {e14}.
- **When you don't need a Transition.** Transition updates can't be used to control text inputs {e4}. If you only need a loading indicator, without keeping old content or staying non-blocking, a plain `isLoading` state is easier to read {e12}.
## Follow-up questions
- **Why doesn't React detect updates after `await` by itself?** react.dev says it is a JavaScript limitation, caused by React losing the scope of the async context, and that it will be removed once AsyncContext is available {e1}. The Async Context proposal is currently at TC39 Stage 2, so it can't be used yet {e10}.
- **How does `isPending` behave for two overlapping filter clicks?** When there are multiple ongoing Transitions, React currently batches them together {e4}. The repro sees `isPending` stay `true` and the new result stay uncommitted until the old request also finishes; aborting the old request makes the new result appear immediately {e2}.
- **What if the user types into a search box while the table renders in a Transition?** A Transition update is interrupted by other state updates: React handles the input update first and then restarts the unfinished rendering work {e4}. The input's own value must not live in a Transition {e4}.
- **What changes if you import `startTransition` directly from `react` instead of using `useTransition`?** The standalone version can still mark Transitions but does not provide `isPending`, and an Error Boundary cannot handle errors from its Transition {e13}.
- **What happens if you call the `useOptimistic` setter outside an Action?** The optimistic value briefly appears and then immediately reverts to the original value, because there is no Transition to hold it while the Action runs {e7}.
## 60-second model answer
Two bugs overlap. First, React only marks updates made synchronously inside the action as a Transition, so setting state after an await is an urgent update {e1}. An urgent update sends an already visible Suspense boundary back to its fallback, which is why the table turns into a spinner {e6}. I prove it with request logs and a repro, then wrap the update in startTransition again after every await {e2}. Second, Transitions don't guarantee order, so a slow response from an older click overwrites the newer result {e3}. For reads like the filter, I abort the old request with AbortController and drop any result that isn't from the latest click {e9}. For writes like the quantity, I use useActionState so React queues the calls and each one receives the previous result {e5}. The cost is that clicks wait for each other, so I add useOptimistic for instant feedback {e5}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useTransition
  ghi-chu: "Mục Troubleshooting React doesn't treat my state update after await as a Transition nói cập nhật state sau await trong hàm truyền vào startTransition không được đánh dấu là Transition, phải bọc cập nhật sau mỗi await trong một lời gọi startTransition; đây là giới hạn của JavaScript do React mất phạm vi của ngữ cảnh async, sẽ được gỡ khi có AsyncContext. Note ở mục Exposing action prop nói nên await action prop bên trong transition để action sync hay async đều được."
- id: e2
  loai: chay
  repro: repro/react-14/
- id: e3
  loai: nguon
  url: https://react.dev/reference/react/useTransition
  ghi-chu: "Mục Troubleshooting My state updates in Transitions are out of order: await trong startTransition có thể làm cập nhật lệch thứ tự; React không biết thứ tự mong muốn vì cập nhật được lên lịch bất đồng bộ; Action trong Transition không bảo đảm thứ tự thực thi; trường hợp phổ biến dùng useActionState và form action, trường hợp nâng cao tự viết logic xếp hàng và hủy. Ví dụ ở mục Usage (đã bọc startTransition sau await) ghi rõ không xử lý request hoàn thành lệch thứ tự."
- id: e4
  loai: nguon
  url: https://react.dev/reference/react/useTransition
  ghi-chu: "Mục startTransition(action) nói React gọi action ngay và đánh dấu là Transition mọi cập nhật được lên lịch đồng bộ trong lúc action chạy. Caveats: cập nhật Transition bị các cập nhật khác ngắt (ví dụ gõ vào input khi chart đang render), không dùng được để điều khiển ô nhập chữ, và nhiều Transition đang chạy thì React hiện gộp lại."
- id: e5
  loai: nguon
  url: https://react.dev/reference/react/useActionState
  ghi-chu: "Caveats: React xếp hàng và chạy tuần tự các lần gọi dispatchAction, mỗi lần gọi reducerAction nhận kết quả của lần trước; dispatchAction ném lỗi thì React hủy mọi action đang xếp hàng và hiện Error Boundary gần nhất; set state sau await trong reducerAction vẫn phải bọc thêm startTransition. Deep Dive về hàng đợi nói React phải chờ Action trước xong mới gọi Action sau, thường giải quyết bằng useOptimistic, ca phức tạp thì hủy action đang xếp hàng hoặc bỏ useActionState; muốn chạy song song thì dùng useState và useTransition. Mục Handling errors nói lỗi biết trước (như hết hàng từ backend) thì trả về trong state của reducerAction để hiển thị."
- id: e6
  loai: nguon
  url: https://react.dev/reference/react/Suspense
  ghi-chu: "Mục Preventing already revealed content from hiding: khi component suspend, Suspense boundary gần nhất chuyển sang hiện fallback. Troubleshooting: trong Transition React chờ đủ dữ liệu để không hiện fallback không mong muốn, và chỉ tránh fallback không mong muốn với cập nhật không khẩn."
- id: e7
  loai: nguon
  url: https://react.dev/reference/react/useOptimistic
  ghi-chu: Troubleshooting nói gọi setter ngoài Action thì giá trị lạc quan hiện thoáng qua rồi quay lại ngay giá trị gốc, vì không có Transition giữ nó trong lúc Action chạy.
- id: e8
  loai: nguon
  url: https://react.dev/reference/dev-tools/react-performance-tracks
  ghi-chu: "React Performance Tracks chỉ có ở bản development và profiling; Scheduler track có các subtrack theo độ ưu tiên, trong đó Transition là việc không chặn chạy nền, thường khởi từ startTransition."
- id: e9
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal
  ghi-chu: Khi gọi abort(), promise của fetch() reject với DOMException tên AbortError; nếu hủy sau khi fetch() đã xong nhưng trước khi đọc body thì việc đọc body mới reject với AbortError.
- id: e10
  loai: nguon
  url: https://github.com/tc39/proposal-async-context
  ghi-chu: "README của đề xuất ghi trạng thái TC39: Stage 2."
- id: e11
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật. Trang Đơn hàng, ba báo lỗi và số lượng 1, 2, 4 là giả định của đề bài; repro dựng lại đúng các ca này.
- id: e12
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách đo và tái hiện (log request, bấm nhanh trên mạng chậm), về việc sửa lỗi spinner dễ làm tưởng đã sửa cả lỗi thứ tự, và về lúc nên dùng state isLoading đơn giản. Không có trang chính thức nào khẳng định các điểm này, repro không chạy trên trình duyệt thật.
- id: e13
  loai: nguon
  url: https://react.dev/reference/react/useTransition
  ghi-chu: "Mục Displaying an error to users with an error boundary nói hàm truyền vào startTransition ném lỗi hoặc trả về promise bị reject thì có thể hiện lỗi bằng error boundary. Troubleshooting I want to call useTransition from outside a component nói startTransition độc lập không có isPending và Error Boundary không bắt được lỗi từ Transition của nó."
- id: e14
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về thiết kế API ghi (số phiên bản, khóa idempotency). Các nguồn React đã dẫn không nói điều này, và repro chỉ mô phỏng server lưu theo thứ tự request xử lý xong.
:::
