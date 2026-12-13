---
id: react-11
mang: react
tang: sau
tags: [react, use-effect, derived-state, re-render, event-handler]
lien-quan: [react-02, react-10]
cap-nhat: 2026-12-04
---

:::vi
# Giỏ hàng nháy tổng tiền cũ rồi mới đúng: chuỗi useEffect nuôi state dẫn xuất
## Tình huống
Giả sử màn giỏ hàng giữ `items` trong state, rồi có bốn `useEffect` nối nhau: effect 1 tính `subtotal` từ `items`, effect 2 tính `discount` từ `subtotal`, effect 3 tính `total = subtotal - discount`, effect 4 tính `canCheckout` từ `total`. Mỗi effect gọi set state để kích hoạt effect sau. Luật giá của đề: đơn giá 200 000 đ, tạm tính từ 500 000 đ được giảm 10%, tổng dưới 300 000 đ thì khóa nút "Thanh toán" {e10}.

Người dùng tăng số lượng từ 1 lên 3 và thấy dòng sản phẩm đã ghi "x 3" nhưng tổng tiền vẫn là số cũ, nháy một nhịp rồi mới đúng. Đề bài thêm hai ràng buộc production. Một: số tiền được đồng bộ sang widget thanh toán chạy trong iframe của bên thứ ba, nên mỗi giá trị `total` đi qua đều được gửi ra ngoài React. Hai: thông báo "Đơn đủ điều kiện giảm 10%" đang nằm trong một effect theo `discount`, và team analytics báo thông báo này hiện cả khi người dùng chỉ mở lại tab có giỏ đã lưu {e10}.
## Câu hỏi
Vì sao màn hình hiện giá trị cũ rồi mới đúng, bạn chứng minh bằng số đo thế nào, và viết lại ra sao để mỗi thao tác chỉ có một lần commit đúng, widget không nhận số tiền sai và thông báo chỉ hiện khi người dùng thật sự đổi giỏ?
## Sơ đồ
Mỗi lần set state trong effect làm React render lại cả component và cây con, rồi commit, rồi chạy effect tiếp theo {e1}. Repro đo được 4 commit cho một lần đổi số lượng, 3 commit trong đó hiện tổng tiền hoặc nút sai {e2}:

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant R as React
  participant E as Chuỗi effect
  participant W as Widget thanh toán
  U->>R: "setItems: số lượng 1 → 3"
  R->>R: "Commit 1: x 3, tổng 200 000 (sai)"
  R->>E: "effect 1: setSubtotal(600 000)"
  R->>R: "Commit 2: tổng vẫn 200 000 (sai)"
  R->>E: "effect 2 và 3: setDiscount(60 000), setTotal(600 000 - 0)"
  R->>R: "Commit 3: tổng 600 000, nút vẫn khóa (sai)"
  R->>W: "gửi 600 000 (số lai, không bao giờ đúng)"
  R->>E: "effect 3 và 4: setTotal(540 000), setCanCheckout(true)"
  R->>R: "Commit 4: tổng 540 000, nút bật"
  R->>W: "gửi 540 000"
```

Cách đúng: mọi giá trị dẫn xuất tính trong lúc render từ một nguồn duy nhất là `items`, nên chỉ có một commit {e2}:

```mermaid
flowchart LR
  I["items (state duy nhất)"] --> S["subtotal = tổng giá × số lượng"]
  S --> D["discount = 10% nếu ≥ 500 000"]
  S --> T["total = subtotal - discount"]
  D --> T
  T --> C["canCheckout = total ≥ 300 000"]
  T --> W["useEffect đồng bộ widget theo total"]
  H["onChange số lượng (event handler)"] -->|"setItems + thông báo nếu vừa vượt ngưỡng"| I
```
## Cách xử lý
**1. Đo: đếm commit và bắt commit sai.** Bọc màn giỏ trong `<Profiler>`: React gọi `onRender` mỗi khi component trong cây được đo cập nhật, kèm `phase` và thời gian render {e7}. Một lần bấm mà `onRender` chạy nhiều lần là dấu hiệu [[Cascading update]]. Tab Profiler của React DevTools cho cùng thông tin dưới dạng danh sách commit. Để bắt commit sai, thêm tạm một `useLayoutEffect` không deps trong component hiển thị tổng, so `total` đang hiện với giá trị tính lại từ `items` của chính lần render đó. Repro làm đúng việc này với React 19: chuỗi bốn effect cho 4 commit, 3 commit sai, `ItemList` render 4 lần cho một lần đổi số lượng, và widget nhận lần lượt 600 000 rồi 540 000 {e2}. Lưu ý khi đo: `<Profiler>` bị tắt trong bản build production theo mặc định {e7}, còn ở development có [[Strict Mode]] thì mỗi component render hai lần, nên hãy so số commit tương đối chứ đừng tin thời gian tuyệt đối {e1}.

**2. Khoanh vùng: vì sao nháy được trên màn hình.** react.dev mô tả đúng cơ chế: React gọi component để tính giao diện, commit vào DOM, rồi mới chạy effect; nếu effect lại set state ngay thì cả quá trình bắt đầu lại từ đầu {e1}. Commit đầu đã nằm trong DOM với tổng cũ, và kể cả khi effect do một cú bấm gây ra, React vẫn có thể cho trình duyệt vẽ lại màn hình trước khi xử lý state update trong effect {e3}. Đó là nhịp nháy người dùng thấy. Commit 3 còn tệ hơn giá trị cũ: tổng 600 000 là tạm tính mới trừ giảm giá cũ, một con số không ứng với bất kỳ trạng thái giỏ nào, và nó được gửi sang widget {e2}. Đây đúng là loại lỗi react.dev cảnh báo: các state lệch nhau khi một giá trị dẫn xuất được giữ trong state {e1}.

**3. Sửa: bỏ state dẫn xuất, tính trong lúc render.** Thinking in React đặt câu hỏi: tính được từ state hay props hiện có thì chắc chắn không phải state {e8}. Cả `subtotal`, `discount`, `total`, `canCheckout` đều là [[Derived state]] của `items`, nên xóa bốn state và bốn effect, tính thẳng trong thân component bằng một hàm thuần `priceOf(items)`. react.dev nói cách này nhanh hơn vì tránh các cập nhật dây chuyền, gọn hơn, và ít lỗi hơn vì không còn state lệch nhau {e1}. Hai phần còn lại đặt đúng chỗ:

- **Widget thanh toán giữ trong effect**, vì đó là đồng bộ với hệ thống bên ngoài như một widget không phải React, đúng việc của effect {e1}. Nhưng giờ nó phụ thuộc `total` tính trong render, nên chỉ nhận một giá trị đúng mỗi thao tác {e2}.
- **Thông báo giảm giá chuyển vào event handler.** Effect chỉ dành cho code chạy vì component được hiển thị, còn thông báo hiện vì người dùng vừa đổi số lượng {e1}. Handler tính giá của giỏ cũ và giỏ mới bằng cùng hàm `priceOf`, hiện thông báo khi vừa vượt ngưỡng, rồi gọi `setItems`. Repro cho thấy khôi phục giỏ đã lưu làm phiên bản effect bắn thông báo thừa 1 lần, còn phiên bản handler bắn 0 lần {e2}.

Chỉ thêm `useMemo` khi phép tính thật sự đắt: đo bằng `console.time`, nếu tổng thời gian đáng kể (react.dev lấy ví dụ từ 1 ms trở lên) thì mới memo {e1}. `useMemo` chỉ là tối ưu hiệu năng; code phải đúng khi chưa có nó {e9}. Repro có biến thể `useMemo` cho đúng cùng kết quả với biến thể tính thẳng: 1 commit, 0 sai {e2}.

**4. Kiểm lại.** Chạy lại repro: biến thể tính trong render có 1 commit, 0 commit sai, `ItemList` render 1 lần, widget nhận đúng `[540000]` {e2}. Trong Profiler, một lần đổi số lượng chỉ còn một commit. Bật luật `set-state-in-effect` của `eslint-plugin-react-hooks` để CI chặn mẫu này quay lại: luật bắt việc gọi setState đồng bộ trong effect, trong đó có mẫu suy state từ props {e5}, và nó nằm trong preset `recommended` của plugin {e6}. Phía server vẫn phải tự tính lại số tiền khi tạo giao dịch thay vì tin số client gửi, vì một bản client cũ còn chuỗi effect vẫn có thể gửi số lai {e11}.
## Bẫy: cách sửa hiển nhiên mà sai
**Đổi bốn `useEffect` thành `useLayoutEffect` để hết nháy.** `useLayoutEffect` chạy trước khi trình duyệt vẽ lại {e4}, nên người dùng không còn thấy nhịp nháy. Nhưng repro cho thấy vẫn đủ 4 commit, 3 commit sai, commit đầu vẫn có tổng cũ 200 000 trong DOM, các commit sau có `phase` là `nested-update`, và widget (một `useEffect` thường) vẫn nhận số lai 600 000 trước 540 000 {e2}. Cái nháy biến mất nhưng lỗi dữ liệu còn nguyên, kèm cái giá react.dev cảnh báo: `useLayoutEffect` có thể làm chậm, nên ưu tiên `useEffect` khi được {e4}. Luật `set-state-in-effect` cũng nói setState đồng bộ trong effect gây render lại trước khi trình duyệt kịp vẽ, làm chậm và giật hình {e5}.

**Gom cả chuỗi vào một effect set bốn state.** Trông như đã sửa vì hết số lai: repro cho widget nhận đúng `[540000]` {e2}. Nhưng vẫn có 2 commit, commit đầu vẫn hiện tổng cũ, và thông báo trong effect vẫn bắn thừa khi khôi phục giỏ {e2}. Đúng như react.dev mô tả với `fullName`: một lượt render đầy đủ với giá trị cũ rồi render lại ngay với giá trị mới {e1}. Gốc lỗi là giữ giá trị dẫn xuất trong state, không phải số lượng effect.
## Đánh đổi
- **Khi nào chuỗi effect là đúng.** react.dev nói có trường hợp không tính được state kế tiếp ngay trong event handler, ví dụ form nhiều dropdown mà lựa chọn của dropdown sau tải từ mạng theo giá trị của dropdown trước; khi đó chuỗi effect hợp lý vì đang đồng bộ với mạng {e1}. Giá giảm lấy từ API theo mã coupon cũng thuộc loại này, nhưng khi đó state là dữ liệu tải về, còn `total` vẫn tính trong render.
- **Tính trong render chạy lại mỗi lần render.** Phép tính rẻ thì không sao; phép tính đắt thì cần `useMemo`, và `useMemo` không làm lần render đầu nhanh hơn, chỉ bỏ qua việc thừa ở các lần cập nhật {e1}.
- **Logic trong handler phải tự tính giá trị kế tiếp.** Handler đọc state của lần render hiện tại, nên muốn biết "vừa vượt ngưỡng" phải gọi hàm tính giá cho giỏ mới trước khi `setItems`. Cái giá là hàm tính giá phải là hàm thuần dùng chung, nhưng đổi lại react.dev khuyên cập nhật state của nhiều component trong một sự kiện duy nhất thay vì qua effect {e1}.
- **Chuỗi effect còn khó bảo trì.** Thêm tính năng khôi phục lịch sử hay hoàn tác, đặt lại state cũ sẽ kích hoạt cả chuỗi và đổi dữ liệu đang hiển thị, react.dev gọi kiểu code này là cứng và dễ vỡ {e1}.
## Câu đào sâu
- **Sao không dùng `useLayoutEffect` cho nhanh?** Nó chỉ chặn vẽ, không bỏ được commit thừa: repro vẫn 4 commit, 3 sai và widget vẫn nhận số lai {e2}. react.dev khuyên ưu tiên `useEffect` vì `useLayoutEffect` có thể làm chậm {e4}.
- **Widget thanh toán có nên chuyển vào event handler không?** Không: widget là hệ thống bên ngoài cần khớp với thứ đang hiển thị, đúng việc effect dùng để đồng bộ {e1}. Chỉ cần nó phụ thuộc `total` tính trong render để nhận một giá trị đúng mỗi thao tác {e2}.
- **Giả sử phép tính giá chạy 2 ms trên máy dev {e10}, có memo không?** Đo bằng `console.time`; react.dev gợi ý từ khoảng 1 ms trở lên mới đáng memo, và nên đo với CPU throttling vì máy dev thường nhanh hơn máy người dùng {e1}. Memo xong phải đo lại xem thời gian có giảm không {e1}.
- **Làm sao chặn mẫu này trong cả codebase?** Bật `set-state-in-effect`, luật bắt setState đồng bộ trong effect {e5}, có sẵn trong preset `recommended` của `eslint-plugin-react-hooks` {e6}. Thêm test giống repro: đổi số lượng rồi khẳng định chỉ có một commit và widget nhận đúng một số tiền.
- **State nào thì được giữ?** Chỉ thứ không tính được từ props hay state khác {e8}. Ở đây là `items` và mã coupon người dùng nhập; tổng, giảm giá, trạng thái nút đều tính ra.
## Trả lời mẫu 60 giây
Mỗi effect set state làm React render lại, commit, rồi chạy effect kế, nên một thao tác thành nhiều commit và commit đầu vẫn chứa tổng cũ {e1}. Tôi đo bằng Profiler: một lần đổi số lượng ra bốn commit, ba commit hiện số sai, và widget thanh toán nhận cả một số lai không ứng với giỏ nào {e2}. Tổng tiền, giảm giá và trạng thái nút đều tính được từ items, nên chúng không phải state {e8}. Tôi xóa các state đó và tính trong lúc render, chỉ thêm useMemo nếu đo thấy phép tính đắt {e1}. Widget vẫn đồng bộ bằng effect, nhưng thông báo giảm giá chuyển vào event handler để không bắn khi khôi phục giỏ {e2}. Bẫy là useLayoutEffect: hết nháy nhưng vẫn bốn commit và widget vẫn nhận số sai {e2}. Cuối cùng bật luật set-state-in-effect {e5}.
:::

:::en
# The cart flashes the old total before the right one: a chain of useEffects feeding derived state
## Scenario
Suppose the cart screen keeps `items` in state, followed by four chained `useEffect`s: effect 1 computes `subtotal` from `items`, effect 2 computes `discount` from `subtotal`, effect 3 computes `total = subtotal - discount`, and effect 4 computes `canCheckout` from `total`. Each effect sets state to trigger the next one. The pricing rules of this scenario: unit price 200,000 VND, a 10% discount from a subtotal of 500,000 VND, and the "Checkout" button is locked when the total is below 300,000 VND {e10}.

A user raises the quantity from 1 to 3 and sees the row already reading "x 3" while the total still shows the old number, flashing for a beat before it becomes correct. The scenario adds two production constraints. First, the amount is synced to a third-party payment widget running in an iframe, so every value `total` passes through is sent outside React. Second, the "Your order qualifies for 10% off" notification lives in an effect on `discount`, and the analytics team reports that it also appears when users merely reopen a tab with a saved cart {e10}.
## Question
Why does the screen show stale values before the correct ones, how do you prove it with measurements, and how do you rewrite it so each action produces one correct commit, the widget never receives a wrong amount, and the notification only appears when the user actually changes the cart?
## Diagram
Each state update inside an effect makes React re-render the component and its subtree, commit, and then run the next effect {e1}. The repro measures 4 commits for one quantity change, 3 of which show a wrong total or button state {e2}:

```mermaid
sequenceDiagram
  participant U as User
  participant R as React
  participant E as Effect chain
  participant W as Payment widget
  U->>R: "setItems: quantity 1 → 3"
  R->>R: "Commit 1: x 3, total 200,000 (wrong)"
  R->>E: "effect 1: setSubtotal(600,000)"
  R->>R: "Commit 2: total still 200,000 (wrong)"
  R->>E: "effects 2 and 3: setDiscount(60,000), setTotal(600,000 - 0)"
  R->>R: "Commit 3: total 600,000, button still locked (wrong)"
  R->>W: "send 600,000 (a hybrid, never correct)"
  R->>E: "effects 3 and 4: setTotal(540,000), setCanCheckout(true)"
  R->>R: "Commit 4: total 540,000, button enabled"
  R->>W: "send 540,000"
```

The right shape: every derived value is computed during rendering from a single source, `items`, so there is only one commit {e2}:

```mermaid
flowchart LR
  I["items (the only state)"] --> S["subtotal = sum of price × quantity"]
  S --> D["discount = 10% if ≥ 500,000"]
  S --> T["total = subtotal - discount"]
  D --> T
  T --> C["canCheckout = total ≥ 300,000"]
  T --> W["useEffect syncs the widget on total"]
  H["quantity onChange (event handler)"] -->|"setItems + notify if just crossed the threshold"| I
```
## How to approach it
**1. Measure: count commits and catch wrong ones.** Wrap the cart in `<Profiler>`: React calls `onRender` every time components within the profiled tree update, with the `phase` and render timing {e7}. One click producing several `onRender` calls is the signature of a [[Cascading update]]. The Profiler tab in React DevTools shows the same data as a list of commits. To catch wrong commits, temporarily add a dependency-free `useLayoutEffect` in the component that displays the total and compare the displayed `total` with a value recomputed from that render's `items`. The repro does exactly this with React 19: the four-effect chain yields 4 commits, 3 of them wrong, `ItemList` renders 4 times for one quantity change, and the widget receives 600,000 and then 540,000 {e2}. Two measurement caveats: `<Profiler>` is disabled in production builds by default {e7}, and in development [[Strict Mode]] renders each component twice, so compare commit counts relatively and don't trust absolute timings {e1}.

**2. Isolate: why the flash reaches the screen.** react.dev describes the mechanism: React calls your components to work out the UI, commits to the DOM, and only then runs effects; if an effect immediately sets state, the whole process restarts from scratch {e1}. The first commit is already in the DOM with the old total, and even when the effect was caused by a click, React may let the browser repaint the screen before processing the state updates inside the effect {e3}. That is the flash users see. Commit 3 is worse than stale: 600,000 is the new subtotal minus the old discount, a number that matches no cart state at all, and it is sent to the widget {e2}. This is the bug react.dev describes as state variables getting out of sync when a derived value is kept in state {e1}.

**3. Fix: drop the derived state and compute during rendering.** Thinking in React asks: if you can compute it from existing state or props, it definitely isn't state {e8}. `subtotal`, `discount`, `total` and `canCheckout` are all [[Derived state]] of `items`, so delete the four state variables and four effects and compute them in the component body with one pure function, `priceOf(items)`. react.dev says this is faster because it avoids the cascading updates, simpler, and less error-prone because state can no longer drift out of sync {e1}. The remaining two pieces go where they belong:

- **The payment widget stays in an effect**, because syncing with an external system such as a non-React widget is exactly what effects are for {e1}. But it now depends on the `total` computed during render, so it receives one correct value per action {e2}.
- **The discount notification moves into the event handler.** Effects are only for code that should run because the component was displayed, and this notification appears because the user just changed the quantity {e1}. The handler prices the old cart and the new cart with the same `priceOf` function, notifies when the threshold was just crossed, then calls `setItems`. The repro shows that restoring a saved cart fires the effect version's notification 1 extra time, and the handler version 0 times {e2}.

Only add `useMemo` when the calculation is genuinely expensive: measure with `console.time`, and only memoize if the total is significant (react.dev's example is 1 ms or more) {e1}. `useMemo` is only a performance optimization; the code must be correct without it {e9}. The repro's `useMemo` variant gives exactly the same result as the plain one: 1 commit, 0 wrong {e2}.

**4. Verify.** Re-run the repro: the compute-during-render variant has 1 commit, 0 wrong commits, `ItemList` renders once, and the widget receives exactly `[540000]` {e2}. In the Profiler, one quantity change is now one commit. Turn on the `set-state-in-effect` rule of `eslint-plugin-react-hooks` so CI blocks the pattern from coming back: the rule catches synchronous setState calls in effects, including deriving state from props {e5}, and it is part of the plugin's `recommended` preset {e6}. The server must still recompute the amount itself when it creates the transaction instead of trusting the client's number, because an old client build that still has the effect chain can send the hybrid amount {e11}.
## Trap: the obvious fix that is wrong
**Switching the four `useEffect`s to `useLayoutEffect` to kill the flash.** `useLayoutEffect` fires before the browser repaints {e4}, so users no longer see the flash. But the repro still shows 4 commits, 3 wrong, the first commit still has the old total of 200,000 in the DOM, the later commits have `phase` `nested-update`, and the widget (a regular `useEffect`) still receives the hybrid 600,000 before 540,000 {e2}. The flash is gone but the data bug remains, plus the cost react.dev warns about: `useLayoutEffect` can hurt performance, so prefer `useEffect` when possible {e4}. The `set-state-in-effect` rule also says synchronous setState in effects triggers re-renders before the browser can paint, causing performance issues and visual jank {e5}.

**Collapsing the chain into one effect that sets four state variables.** It looks fixed because the hybrid number disappears: the repro's widget receives exactly `[540000]` {e2}. But there are still 2 commits, the first still shows the old total, and the notification in the effect still fires spuriously when a cart is restored {e2}. This is exactly what react.dev describes for `fullName`: an entire render pass with a stale value, then an immediate re-render with the updated one {e1}. The root cause is keeping derived values in state, not the number of effects.
## Trade-offs
- **When an effect chain is right.** react.dev says that sometimes you can't calculate the next state in the event handler, for example a form with several dropdowns where the next dropdown's options are fetched from the network based on the previous selection; then a chain of effects is appropriate because you are synchronizing with the network {e1}. A discount fetched from an API by coupon code belongs to this category, but then the state is the fetched data, and `total` is still computed during render.
- **Computing during render runs on every render.** Cheap calculations don't matter; expensive ones need `useMemo`, and `useMemo` won't make the first render faster, it only skips unnecessary work on updates {e1}.
- **Handler logic must compute the next value itself.** A handler reads the current render's state, so to know the threshold was "just crossed" it must price the new cart before calling `setItems`. The cost is that the pricing function must be a shared pure function, but in return react.dev recommends updating the state of several components during a single event rather than through effects {e1}.
- **Effect chains are also hard to maintain.** Add history or undo, and restoring an old state value triggers the whole chain and changes the data you're showing; react.dev calls such code rigid and fragile {e1}.
## Follow-up questions
- **Why not just use `useLayoutEffect`?** It only blocks painting, it doesn't remove the extra commits: the repro still has 4 commits, 3 wrong, and the widget still gets the hybrid amount {e2}. react.dev recommends preferring `useEffect` because `useLayoutEffect` can hurt performance {e4}.
- **Should the payment widget move into the event handler?** No: the widget is an external system that must match what is displayed, which is exactly what effects synchronize {e1}. It just has to depend on the `total` computed during render to get one correct value per action {e2}.
- **Suppose the pricing function takes 2 ms on a dev laptop {e10}. Memoize it?** Measure with `console.time`; react.dev suggests memoizing from roughly 1 ms or more, and testing with CPU throttling because your machine is probably faster than your users' {e1}. After memoizing, measure again to confirm the time actually dropped {e1}.
- **How do you block this pattern across the codebase?** Turn on `set-state-in-effect`, which catches synchronous setState in effects {e5} and ships in the `recommended` preset of `eslint-plugin-react-hooks` {e6}. Add a test like the repro: change the quantity, then assert there is one commit and the widget receives exactly one amount.
- **What is allowed to stay in state?** Only what can't be computed from other props or state {e8}. Here that is `items` and the coupon code the user types; the total, discount and button state are all computed.
## 60-second model answer
Every effect that sets state makes React re-render, commit, and run the next effect, so one action becomes several commits and the first one still holds the old total {e1}. I measure with the Profiler: one quantity change gives four commits, three show wrong values, and the payment widget even receives a hybrid amount that matches no cart {e2}. The total, discount and button state can all be computed from the items, so they are not state {e8}. I delete that state and compute it during rendering, adding useMemo only if measurement shows the calculation is expensive {e1}. The widget still syncs through an effect, but the discount notification moves into the event handler so it doesn't fire when a cart is restored {e2}. The trap is useLayoutEffect: no flash, but still four commits and a wrong amount for the widget {e2}. Finally, I enable the set-state-in-effect lint rule {e5}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/learn/you-might-not-need-an-effect
  ghi-chu: Trang nói effect là lối thoát để đồng bộ với hệ thống bên ngoài như widget không phải React, mạng hay DOM; giá trị tính được từ props hay state thì tính trong lúc render, nhanh hơn vì tránh cập nhật dây chuyền và ít lỗi hơn vì state không lệch nhau; effect set state ngay thì quá trình render, commit, chạy effect bắt đầu lại từ đầu; ví dụ fullName render một lượt với giá trị cũ rồi render lại; mục Chains of computations nói component và cây con render lại giữa mỗi lần set, code cứng và dễ vỡ, và chuỗi effect hợp lý khi đồng bộ với mạng (dropdown phụ thuộc nhau); code chạy vì người dùng bấm thì đặt trong event handler; cập nhật state của nhiều component trong một sự kiện; memo khi console.time cho khoảng 1ms trở lên, useMemo không làm lần render đầu nhanh hơn, máy dev nhanh hơn máy người dùng, Strict Mode làm mỗi component render hai lần.
- id: e2
  loai: chay
  repro: repro/react-11/
- id: e3
  loai: nguon
  url: https://react.dev/reference/react/useEffect
  ghi-chu: Caveat nói kể cả khi effect do tương tác như click gây ra, React có thể cho trình duyệt vẽ lại màn hình trước khi xử lý state update trong effect.
- id: e4
  loai: nguon
  url: https://react.dev/reference/react/useLayoutEffect
  ghi-chu: useLayoutEffect là phiên bản của useEffect chạy trước khi trình duyệt vẽ lại; Pitfall nói nó có thể làm chậm, nên ưu tiên useEffect khi được.
- id: e5
  loai: nguon
  url: https://react.dev/reference/eslint-plugin-react-hooks/lints/set-state-in-effect
  ghi-chu: Luật set-state-in-effect bắt việc gọi setState đồng bộ trong effect; setState như vậy tạo thêm một lượt render lẽ ra tránh được bằng cách tính trong render, gây render lại trước khi trình duyệt kịp vẽ, làm chậm và giật hình; ví dụ sai gồm suy state từ props trong effect.
- id: e6
  loai: nguon
  url: https://react.dev/reference/eslint-plugin-react-hooks
  ghi-chu: Mục Recommended Rules liệt kê các luật có trong preset recommended của eslint-plugin-react-hooks, trong đó có set-state-in-effect.
- id: e7
  loai: nguon
  url: https://react.dev/reference/react/Profiler
  ghi-chu: onRender được gọi mỗi khi component trong cây được đo cập nhật, kèm phase (mount, update, nested-update) và actualDuration; profiling mặc định bị tắt trong bản build production.
- id: e8
  loai: nguon
  url: https://react.dev/learn/thinking-in-react
  ghi-chu: Bước tìm state tối thiểu nói nếu tính được từ state hay props hiện có trong component thì chắc chắn không phải state.
- id: e9
  loai: nguon
  url: https://react.dev/reference/react/useMemo
  ghi-chu: Chỉ nên dựa vào useMemo như một tối ưu hiệu năng; code không chạy đúng khi thiếu nó thì phải sửa gốc lỗi trước.
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật. Luật giá (đơn giá, ngưỡng giảm 10%, mức tối thiểu) và báo cáo của analytics đều là giả định của đề bài; repro dùng đúng các số này.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về thiết kế thanh toán (server không tin số tiền client gửi). Không có trang chính thức nào trong các nguồn đã dẫn nói điều này, và repro không mô phỏng server.
:::
