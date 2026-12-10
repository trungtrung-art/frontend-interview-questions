---
id: react-22
mang: react
tang: sau
tags: [react, use-sync-external-store, tearing, concurrent-rendering, ssr]
lien-quan: [react-21]
cap-nhat: 2026-12-08
---

:::vi
# Store tự viết đọc qua useEffect làm bảng giá hiện hai giá cho cùng một mã, chuyển sang useSyncExternalStore thì render vô hạn
## Tình huống
Giả sử một màn hình giao dịch có bảng giá khoảng 200 dòng, đọc từ một store tự viết: một module giữ `state`, có `getState`, `setState` và `subscribe`. Mỗi dòng chép giá vào state bằng `useState(() => store.getState().prices[id])` rồi đăng ký nghe store trong `useEffect`. Đổi bộ lọc được bọc trong `startTransition`, mỗi lần render lại bảng mất khoảng 300 ms {e6}.

Đề bài cho thêm hai triệu chứng. Thứ nhất, QA chụp được màn hình có hai dòng cùng một mã mà hiện hai giá khác nhau, và có dòng giữ giá cũ cho tới khi tải lại trang. Thứ hai, nhóm chuyển sang `useSyncExternalStore` với `getSnapshot = () => ({ prices: store.getState().prices, filter: store.getState().filter })` thì màn hình trắng, console báo "The result of getSnapshot should be cached to avoid an infinite loop" rồi "Maximum update depth exceeded" {e5}.
## Câu hỏi
Vì sao đọc store ngoài bằng `useEffect` + `useState` có thể làm giao diện lệch khi render đồng thời, vì sao `getSnapshot` trả object mới gây vòng lặp vô hạn, và bạn viết `subscribe`, `getSnapshot`, `getServerSnapshot` thế nào cho đúng?
## Sơ đồ
Store đổi đúng lúc React nhường luồng giữa chừng một lần render trong Transition:

```mermaid
sequenceDiagram
  participant R as React
  participant S as Store
  participant D as DOM
  R->>S: Dòng 1 đọc giá 100
  Note over R: Nhường luồng giữa chừng render
  S->>S: Giá đổi thành 120
  R->>S: Dòng 2 tới 12 đọc giá 120
  alt useEffect và useState
    R->>D: Commit 1 dòng 100 và 11 dòng 120, giao diện lệch
  else useSyncExternalStore
    R->>S: Gọi lại getSnapshot ngay trước khi commit, thấy khác
    R->>R: Render lại từ đầu dưới dạng cập nhật chặn
    R->>D: Commit cả 12 dòng giá 120
  end
```

Vì sao `getSnapshot` trả object mới thì không bao giờ dừng:

```mermaid
flowchart TD
  A["Render gọi getSnapshot()"] --> B{"Kết quả giống lần trước theo Object.is?"}
  B -->|"Có"| C["Dùng lại, không render thêm"]
  B -->|"Không"| D["Render lại component"]
  D --> A
  X["getSnapshot trả { prices, filter } mới mỗi lần gọi"] -.-> B
  D --> E["Lặp mãi, React dừng với Maximum update depth exceeded"]
```
## Cách xử lý
**1. Đo.** Chạy bản development và đọc console: với `getSnapshot` trả object mới, React in cảnh báo "The result of getSnapshot should be cached to avoid an infinite loop" rồi ném "Maximum update depth exceeded" {e5}. Đếm số lần render bằng `<Profiler onRender>`, vì React gọi `onRender` mỗi lần một component trong cây commit một cập nhật {e7}. Lỗi lệch giá khó bắt bằng mắt, nên viết một test như repro: render bảng trong `startTransition`, cho store đổi đúng lúc React nhường luồng, rồi chụp giá của mọi dòng trong `useLayoutEffect` của component bảng lúc commit {e5}.

**2. Khoanh vùng.** Có hai lỗi độc lập:

- [[Tearing]]: giao diện hiện nhiều giá trị cho cùng một state {e2}. Với [[Concurrent rendering]], React có thể dừng giữa chừng để việc khác chạy, và giữa các lần dừng đó có cập nhật chen vào làm đổi dữ liệu đang dùng để render {e2}. Cách `useEffect` + `useState` để mỗi dòng chép giá ở thời điểm chính nó render, nên dòng render trước khi store đổi giữ giá cũ: repro commit một bảng có 1 dòng 100 và 11 dòng 120 {e5}. Repro còn cho thấy lỗi thứ hai của cách này: store đổi trước khi effect kịp đăng ký nghe, nên dòng đó giữ giá 100 cả sau khi effect chạy {e5}.
- Vòng lặp vô hạn: React render lại khi giá trị `getSnapshot` trả về khác lần trước theo `Object.is`, nên nếu lần nào cũng trả giá trị khác thì vào vòng lặp vô hạn {e1}. Đây là chuyện [[Referential equality]] của kết quả, không phải dữ liệu đổi.

**3. Sửa.**

- Bỏ effect, đọc store bằng `useSyncExternalStore`. react.dev viết rằng React có Hook dựng riêng cho việc đăng ký nghe store ngoài và nên dùng nó thay cho effect, vì nó ít lỗi hơn việc tự đồng bộ dữ liệu khả biến vào state bằng effect {e3}. Hướng dẫn nâng cấp React 18 mô tả Hook này giúp store ngoài hỗ trợ đọc đồng thời bằng cách ép cập nhật của store chạy đồng bộ {e4}. Cụ thể, với mỗi cập nhật Transition, React gọi `getSnapshot` lần thứ hai ngay trước khi ghi vào DOM; nếu kết quả khác lần đầu, React render lại từ đầu dưới dạng cập nhật chặn để mọi component trên màn hình cùng phản ánh một phiên bản của store {e1}. Trong repro, cách này commit cả 12 dòng giá 120 {e5}.
- Viết `getSnapshot` trả giá trị ổn định: khi store chưa đổi, các lần gọi liên tiếp phải trả cùng một giá trị {e1}. Store bất biến thì trả thẳng `state`, hoặc tách thành nhiều lần gọi `useSyncExternalStore`, mỗi lần trả một lát như `prices` hay `filter` (một [[Selector]] trả tham chiếu có sẵn hoặc giá trị nguyên thủy) {e1}. Trong repro, store báo cho listener mà dữ liệu không đổi thì không component nào render lại, đổi `user` thì component chỉ đọc `count` không render {e5}.
- Store khả biến thì snapshot phải bất biến: dữ liệu đổi thì trả snapshot bất biến mới, chưa đổi thì trả snapshot đã cache {e1}. Repro dùng một số phiên bản tăng mỗi lần sửa để biết khi nào tạo snapshot mới, và không có cảnh báo {e5}.
- Khai báo `subscribe` ngoài component, vì truyền một hàm `subscribe` khác ở lần render sau thì React đăng ký lại với store {e1}. Nếu `subscribe` phụ thuộc prop, bọc nó bằng `useCallback` {e1}.
- Có render ở server thì truyền `getServerSnapshot`. Hàm này chỉ dùng khi render ở server và khi [[Hydration]] nội dung đó ở client, và snapshot phải giống nhau giữa client và server {e1}. Thiếu nó thì render component đó ở server sẽ ném lỗi {e1}; repro in "Missing getServerSnapshot, which is required for server-rendered content" {e5}.

**4. Kiểm lại.** Console không còn cảnh báo cache, `onRender` cho thấy mỗi thao tác chỉ commit một lần {e7}. Giữ test render trong `startTransition` như repro trong CI để chặn hồi quy {e5}. Nếu cần số liệu từ production, profiling bị tắt trong bản build production mặc định, nên phải dùng bản build riêng có bật profiling {e7}.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa đầu tiên hay gặp khi thấy vòng lặp là bọc `getSnapshot` bằng `useCallback` để "ổn định nó". Không đủ: điều React đòi là các lần gọi trả cùng một giá trị khi store chưa đổi {e1}, không phải hàm có cùng identity. Trong repro, `getSnapshot` khai báo ngoài component (identity không đổi, giống `useCallback`) nhưng vẫn trả object mới, và React vẫn cảnh báo rồi ném "Maximum update depth exceeded" {e5}. react.dev có hẳn một mục xử lý lỗi cho đúng trường hợp `getSnapshot` trả object mới mỗi lần {e1}.

Cách sửa thứ hai là để store sửa object tại chỗ rồi cho `getSnapshot` trả thẳng object đó, vì "tham chiếu không đổi thì hết vòng lặp". Hết vòng lặp nhưng sai theo hướng ngược lại: tham chiếu không đổi nên React không render lại. Repro thêm phần tử vào mảng sửa tại chỗ thì component không render lại, DOM giữ dữ liệu cũ {e5}. Đây là lý do react.dev đòi snapshot phải bất biến {e1}.

Việc hai cách này là phản xạ đầu tiên của nhiều người là nhận định kinh nghiệm {e8}.
## Đánh đổi
- **State thuộc về React thì không cần store ngoài.** react.dev khuyên dùng `useState` và `useReducer` có sẵn khi có thể, `useSyncExternalStore` chủ yếu hữu ích khi tích hợp với code không phải React {e1}.
- **Mất tính không chặn của Transition.** Store bị đổi trong một cập nhật Transition không chặn thì React lùi về cập nhật kiểu chặn {e1}. react.dev cũng không khuyến khích suspend dựa trên giá trị lấy từ `useSyncExternalStore`, vì thay đổi của store ngoài không thể đánh dấu là cập nhật Transition không chặn, nên chúng kích hoạt fallback của Suspense gần nhất {e1}. Màn hình dựa nhiều vào [[Transition]] thì giữ state đó trong React.
- **Cache snapshot là thêm việc.** Store khả biến cần một cách biết dữ liệu đã đổi hay chưa, react.dev để việc này tùy vào store của bạn {e1}. Repro dùng số phiên bản, nghĩa là mọi đường sửa store đều phải tăng nó {e5}.
- **`getServerSnapshot` đòi chuyển dữ liệu từ server xuống.** Nó phải trả đúng dữ liệu đã dùng ở server trong lần render đầu ở client, ví dụ qua một `<script>` gán biến toàn cục {e1}. Nếu không có giá trị ban đầu có nghĩa cho server, react.dev khuyên bỏ tham số này để ép render ở client {e1}.
## Câu đào sâu
1. **Viết `getSnapshot` inline trong component có sao không?** Không, nếu giá trị trả về ổn định. Trong repro, `CountOnly` dùng `getSnapshot` inline trả `count`, store báo mà không đổi thì nó không render lại {e5}. Hàm cần ổn định là `subscribe`, vì đổi `subscribe` thì React đăng ký lại {e1}.
2. **Selector trả mảng đã lọc, như `prices.filter(...)`, thì sao?** Mỗi lần gọi là một mảng mới, nên cũng vào vòng lặp vô hạn như object mới {e1}. `getSnapshot` chỉ nên trả object khác khi dữ liệu thật sự đổi {e1}: trả lát gốc rồi lọc trong lúc render, hoặc cache kết quả lọc theo tham chiếu của `prices`.
3. **Store đổi trong lúc một Transition đang render thì sao?** React gọi lại `getSnapshot` ngay trước khi commit, thấy khác thì render lại từ đầu kiểu chặn {e1}. Giao diện nhất quán, đổi lại lần cập nhật đó không còn ngắt được.
4. **Giữ effect nhưng đọc lại store ngay sau khi đăng ký có đủ không?** Không chữa được tearing. react.dev viết ví dụ effect như vậy (gọi `updateState()` ngay sau khi đăng ký) và vẫn đánh dấu là chưa tốt, khuyên thay bằng `useSyncExternalStore` {e3}. Trong repro, bảng lệch giá đã được commit trước khi bất kỳ effect nào chạy {e5}.
5. **`getServerSnapshot` trả dữ liệu khác server thì sao?** Snapshot của server phải giống nhau giữa client và server {e1}. react.dev dặn phải trả đúng dữ liệu đó trong lần render đầu ở client, thường bằng cách serialize dữ liệu của store từ server xuống {e1}.
## Trả lời mẫu 60 giây
Có hai lỗi tách biệt. Chép store vào `useState` qua effect thì mỗi component đọc store ở thời điểm chính nó render. Trong render đồng thời, React nhường luồng giữa chừng, store đổi chen vào, nên giao diện hiện hai giá trị cho cùng dữ liệu, gọi là tearing {e2}. Vòng lặp vô hạn là vì React render lại khi `getSnapshot` trả giá trị khác theo `Object.is`, mà object mới thì lần nào cũng khác {e1}. Tôi đo bằng cảnh báo trong console bản development và một test render trong `startTransition` đổi store giữa chừng {e5}. Sửa bằng `useSyncExternalStore`, vì trong Transition React kiểm lại snapshot trước khi commit và render lại kiểu chặn nếu store đã đổi {e1}. `getSnapshot` trả state bất biến, lát nguyên thủy, hoặc snapshot đã cache, `subscribe` khai báo ngoài component, và thêm `getServerSnapshot` khi có render ở server {e1}. Đánh đổi: cập nhật store không còn là Transition không chặn {e1}.
:::

:::en
# A hand-rolled store read through useEffect shows two prices for the same symbol, and switching to useSyncExternalStore renders forever
## Scenario
Suppose a trading screen has a price table of about 200 rows, read from a hand-rolled store: a module holding `state`, with `getState`, `setState` and `subscribe`. Each row copies its price into state with `useState(() => store.getState().prices[id])` and subscribes to the store in a `useEffect`. Changing the filter is wrapped in `startTransition`, and each re-render of the table takes about 300 ms {e6}.

The brief adds two symptoms. First, QA captured a screen where two rows for the same symbol show two different prices, and one row keeps the old price until the page is reloaded. Second, the team switched to `useSyncExternalStore` with `getSnapshot = () => ({ prices: store.getState().prices, filter: store.getState().filter })`, and the screen went blank, with the console reporting "The result of getSnapshot should be cached to avoid an infinite loop" and then "Maximum update depth exceeded" {e5}.
## Question
Why can reading an external store with `useEffect` + `useState` make the UI inconsistent under concurrent rendering, why does a `getSnapshot` that returns a new object cause an infinite loop, and how do you write `subscribe`, `getSnapshot` and `getServerSnapshot` correctly?
## Diagram
The store changes right when React yields in the middle of a render inside a Transition:

```mermaid
sequenceDiagram
  participant R as React
  participant S as Store
  participant D as DOM
  R->>S: Row 1 reads price 100
  Note over R: Yields in the middle of rendering
  S->>S: Price changes to 120
  R->>S: Rows 2 to 12 read price 120
  alt useEffect and useState
    R->>D: Commits 1 row at 100 and 11 rows at 120, inconsistent UI
  else useSyncExternalStore
    R->>S: Calls getSnapshot again right before commit, sees a difference
    R->>R: Re-renders from scratch as a blocking update
    R->>D: Commits all 12 rows at 120
  end
```

Why a `getSnapshot` that returns a new object never stops:

```mermaid
flowchart TD
  A["Render calls getSnapshot()"] --> B{"Same result as last time by Object.is?"}
  B -->|"Yes"| C["Reuse it, no extra render"]
  B -->|"No"| D["Re-render the component"]
  D --> A
  X["getSnapshot returns a new { prices, filter } on every call"] -.-> B
  D --> E["Loops forever, React stops with Maximum update depth exceeded"]
```
## How to approach it
**1. Measure.** Run the development build and read the console: with a `getSnapshot` that returns a new object, React logs "The result of getSnapshot should be cached to avoid an infinite loop" and then throws "Maximum update depth exceeded" {e5}. Count renders with `<Profiler onRender>`, because React calls `onRender` every time a component in the tree commits an update {e7}. The inconsistent prices are hard to catch by eye, so write a test like the repro: render the table inside `startTransition`, let the store change exactly when React yields, then capture every row's price in a `useLayoutEffect` of the table component at commit time {e5}.

**2. Narrow it down.** There are two independent bugs:

- [[Tearing]]: the UI shows multiple values for the same state {e2}. With [[Concurrent rendering]], React can pause mid-render to let other work happen, and between those pauses updates can sneak in that change the data being used to render {e2}. The `useEffect` + `useState` approach has each row copy the price at the moment that row renders, so rows rendered before the store changed keep the old price: the repro commits a table with 1 row at 100 and 11 rows at 120 {e5}. The repro also shows a second bug in this approach: the store changed before the effect got to subscribe, so that row keeps 100 even after the effects run {e5}.
- The infinite loop: React re-renders when the value returned by `getSnapshot` differs from last time by `Object.is`, so if it always returns a different value, you enter an infinite loop {e1}. This is about the [[Referential equality]] of the result, not about data changing.

**3. Fix.**

- Remove the effect and read the store with `useSyncExternalStore`. react.dev says React has a purpose-built Hook for subscribing to an external store that is preferred over an Effect, because it is less error-prone than manually syncing mutable data to React state with an Effect {e3}. The React 18 upgrade guide describes this Hook as letting external stores support concurrent reads by forcing updates to the store to be synchronous {e4}. Concretely, for every Transition update React calls `getSnapshot` a second time just before applying changes to the DOM; if the result differs from the first call, React restarts the update from scratch as a blocking update so every component on screen reflects the same version of the store {e1}. In the repro, this commits all 12 rows at 120 {e5}.
- Write a `getSnapshot` that returns a stable value: while the store has not changed, repeated calls must return the same value {e1}. With an immutable store, return `state` directly, or split it into several `useSyncExternalStore` calls, each returning one slice such as `prices` or `filter` (a [[Selector]] that returns an existing reference or a primitive) {e1}. In the repro, when the store notifies listeners without changing data, no component re-renders, and changing `user` does not re-render the component that only reads `count` {e5}.
- With a mutable store, the snapshot must be immutable: when the data changes, return a new immutable snapshot, otherwise return the cached one {e1}. The repro uses a version number incremented on every mutation to know when to build a new snapshot, and there is no warning {e5}.
- Declare `subscribe` outside the component, because passing a different `subscribe` function on a later render makes React re-subscribe to the store {e1}. If `subscribe` depends on a prop, wrap it in `useCallback` {e1}.
- With server rendering, pass `getServerSnapshot`. It is used only during server rendering and during [[Hydration]] of that content on the client, and the snapshot must be the same between client and server {e1}. Without it, rendering that component on the server throws an error {e1}; the repro prints "Missing getServerSnapshot, which is required for server-rendered content" {e5}.

**4. Verify.** The console no longer shows the cache warning, and `onRender` shows each interaction commits only once {e7}. Keep a test that renders inside `startTransition`, like the repro, in CI to catch regressions {e5}. For numbers from production, profiling is disabled in the production build by default, so you need a separate build with profiling enabled {e7}.
## Trap: the obvious fix that is wrong
The first common fix on seeing the loop is to wrap `getSnapshot` in `useCallback` to "stabilize it". Not enough: what React requires is that repeated calls return the same value while the store has not changed {e1}, not that the function keeps the same identity. In the repro, `getSnapshot` is declared outside the component (stable identity, like `useCallback`) but still returns a new object, and React still warns and then throws "Maximum update depth exceeded" {e5}. react.dev has a whole troubleshooting entry for exactly the case where `getSnapshot` returns a new object every time {e1}.

The second fix is to have the store mutate the object in place and let `getSnapshot` return that object directly, because "the reference never changes, so the loop is gone". The loop is gone, but it is wrong in the other direction: the reference never changes, so React does not re-render. In the repro, adding an item to an array mutated in place does not re-render the component, and the DOM keeps the old data {e5}. This is why react.dev requires the snapshot to be immutable {e1}.

That these two fixes are many people's first reflex is an experience-based judgment {e8}.
## Trade-offs
- **State that belongs to React does not need an external store.** react.dev recommends built-in `useState` and `useReducer` when possible, and says `useSyncExternalStore` is mostly useful for integrating with non-React code {e1}.
- **You lose the non-blocking nature of Transitions.** If the store is mutated during a non-blocking Transition update, React falls back to performing it as blocking {e1}. react.dev also discourages suspending based on a value from `useSyncExternalStore`, because mutations to an external store cannot be marked as non-blocking Transition updates, so they trigger the nearest Suspense fallback {e1}. A screen that relies heavily on [[Transition]] updates should keep that state in React.
- **Caching snapshots is extra work.** A mutable store needs a way to tell whether its data changed, and react.dev leaves that to your store {e1}. The repro uses a version number, which means every mutation path must increment it {e5}.
- **`getServerSnapshot` requires shipping data from the server.** It must return exactly the data used on the server during the first client render, for example through a `<script>` that sets a global {e1}. If there is no meaningful initial value for server rendering, react.dev suggests omitting the argument to force rendering on the client {e1}.
## Follow-up questions
1. **Is an inline `getSnapshot` inside the component a problem?** No, as long as its return value is stable. In the repro, `CountOnly` uses an inline `getSnapshot` returning `count`, and it does not re-render when the store notifies without changing {e5}. The function that must be stable is `subscribe`, because a new `subscribe` makes React re-subscribe {e1}.
2. **What about a selector that returns a filtered array, like `prices.filter(...)`?** Every call creates a new array, so it hits the same infinite loop as a new object {e1}. `getSnapshot` should only return a different object when the data actually changed {e1}: return the original slice and filter during render, or cache the filtered result by the `prices` reference.
3. **What if the store changes while a Transition is rendering?** React calls `getSnapshot` again just before committing, and if it differs, restarts as a blocking update {e1}. The UI stays consistent, at the cost of that update no longer being interruptible.
4. **Is it enough to keep the effect but re-read the store right after subscribing?** It does not fix tearing. react.dev shows exactly such an effect (calling `updateState()` right after subscribing), still marks it as not ideal, and recommends replacing it with `useSyncExternalStore` {e3}. In the repro, the inconsistent table is committed before any effect runs {e5}.
5. **What if `getServerSnapshot` returns different data than the server used?** The server snapshot must be the same between client and server {e1}. react.dev says you must return that same data on the first client render, usually by serializing the store's data from the server {e1}.
## 60-second model answer
Two separate bugs. Copying the store into `useState` through an effect means each component reads the store when it renders. Under concurrent rendering React yields mid-render, a store change sneaks in, and the UI shows two values for the same data, which is tearing {e2}. The infinite loop happens because React re-renders when `getSnapshot` returns a different value by `Object.is`, and a new object is always different {e1}. I measure with the development console warning and a test that renders inside `startTransition` and changes the store midway {e5}. The fix is `useSyncExternalStore`, because during a Transition React re-checks the snapshot before committing and re-renders as blocking if the store changed {e1}. `getSnapshot` returns immutable state, a primitive slice or a cached snapshot, `subscribe` lives outside the component, and `getServerSnapshot` is added for server rendering {e1}. Trade-off: store updates are no longer non-blocking Transitions {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useSyncExternalStore
  ghi-chu: Tài liệu useSyncExternalStore. Viết rằng khi store chưa đổi, các lần gọi getSnapshot liên tiếp phải trả cùng giá trị, React render lại khi giá trị trả về khác theo Object.is; snapshot phải bất biến, store khả biến thì trả snapshot bất biến mới khi dữ liệu đổi, không thì trả snapshot đã cache; truyền subscribe khác thì React đăng ký lại, có thể bọc useCallback; store bị đổi trong Transition không chặn thì React gọi lại getSnapshot ngay trước khi ghi DOM và render lại từ đầu kiểu chặn để mọi component cùng một phiên bản store; không khuyến khích suspend dựa trên giá trị store vì thay đổi của store không đánh dấu được là Transition; getServerSnapshot chỉ dùng khi render ở server và hydrate, phải giống nhau giữa client và server, thiếu thì render ở server ném lỗi, không có giá trị ban đầu có nghĩa thì bỏ để ép render ở client; mục xử lý lỗi "The result of getSnapshot should be cached" nói trả giá trị khác mỗi lần sẽ vào vòng lặp vô hạn; khuyên dùng useState, useReducer khi có thể.
- id: e2
  loai: nguon
  url: https://github.com/reactwg/react-18/discussions/69
  ghi-chu: Bài "What is tearing?" của nhóm làm việc React 18. Định nghĩa tearing là giao diện hiện nhiều giá trị cho cùng một state; khi dùng tính năng đồng thời như startTransition hay Suspense, React có thể dừng giữa chừng để việc khác chạy, và giữa các lần dừng có cập nhật chen vào làm đổi dữ liệu đang dùng để render, khiến giao diện hiện hai giá trị khác nhau cho cùng dữ liệu.
- id: e3
  loai: nguon
  url: https://react.dev/learn/you-might-not-need-an-effect
  ghi-chu: Bài You Might Not Need an Effect, mục Subscribing to an external store. Ví dụ đăng ký nghe trong effect (gọi updateState ngay sau khi đăng ký) được đánh dấu "Not ideal"; viết rằng React có Hook dựng riêng cho việc đăng ký nghe store ngoài và nên dùng nó, cách này ít lỗi hơn việc tự đồng bộ dữ liệu khả biến vào state bằng effect.
- id: e4
  loai: nguon
  url: https://react.dev/blog/2022/03/08/react-18-upgrade-guide
  ghi-chu: Hướng dẫn nâng cấp React 18. Viết rằng useSyncExternalStore là Hook mới giúp store ngoài hỗ trợ đọc đồng thời bằng cách ép cập nhật của store chạy đồng bộ.
- id: e5
  loai: chay
  repro: repro/react-22/
- id: e6
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e7
  loai: nguon
  url: https://react.dev/reference/react/Profiler
  ghi-chu: Tài liệu Profiler. Viết rằng React gọi onRender mỗi lần một component trong cây commit một cập nhật, và profiling bị tắt trong bản build production mặc định, cần bản build riêng có bật profiling.
- id: e8
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng đây là phản xạ hay gặp, chưa có nguồn thống kê. Việc hai cách này sai đã có nguồn ở e1 và repro e5.
:::
