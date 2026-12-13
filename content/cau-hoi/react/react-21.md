---
id: react-21
mang: react
tang: sau
tags: [react, context, re-render, memo, use-sync-external-store, profiler]
lien-quan: [react-05, react-22, react-23, react-29, react-04]
cap-nhat: 2026-12-07
---

:::vi
# Thêm món vào giỏ làm cả menu người dùng và nút đổi theme render lại: một Context ôm user, theme và giỏ hàng
## Tình huống
Giả sử một ứng dụng thương mại điện tử đặt `user`, `theme` và giỏ hàng vào một `AppContext` duy nhất ở gốc. Component gốc cũng giữ state của route, và provider nhận `value={{ user, theme, cart, addToCart }}` viết inline.

Đề bài cho thêm: bấm "Thêm vào giỏ" thấy khựng, React DevTools Profiler ghi một commit khoảng 45 ms với khoảng 180 component render, trong khi chỉ huy hiệu giỏ hàng cần đổi {e12}. Mỗi lần đổi route, menu người dùng và nút đổi theme cũng render lại dù dữ liệu của chúng không đổi.
## Câu hỏi
Vì sao các component không liên quan vẫn render lại, bạn chẩn đoán bằng công cụ gì, và chọn giữa memo hóa value, tách context theo tần suất thay đổi hay chuyển sang store ngoài có [[Selector]] như thế nào?
## Sơ đồ
Hai nguyên nhân khác nhau, mỗi nguyên nhân một cách sửa:

```mermaid
flowchart TD
  R["Component gốc render lại"] --> Q{"value của provider có tham chiếu mới?"}
  Q -->|"Có, object viết inline"| A["Mọi consumer của context render lại, kể cả đã bọc memo"]
  Q -->|"Không, đã bọc useMemo"| B{"Dữ liệu trong value thật sự đổi?"}
  B -->|"Không, chỉ route đổi"| S["Consumer được bỏ qua"]
  B -->|"Có, giỏ hàng đổi"| A2["Mọi consumer vẫn render, cả UserMenu và ThemeSwitch"]
  A2 --> F["Tách context theo dữ liệu, hoặc store ngoài có selector"]
```

Sau khi tách, mỗi consumer chỉ nghe đúng thứ nó đọc:

```mermaid
flowchart LR
  U["UserContext: đổi khi đăng nhập"] --> UM["UserMenu"]
  T["ThemeContext: đổi khi đổi theme"] --> TS["ThemeSwitch"]
  C["CartContext: đổi mỗi lần thêm món"] --> CB["CartBadge"]
  CA["CartActionsContext: hàm ổn định"] --> AB["AddButton"]
```
## Cách xử lý
**1. Đo.** Mở React DevTools Profiler, ghi lại đúng hai thao tác: thêm vào giỏ và đổi route. Bật tính năng "Why did this render?" trong phần cài đặt của Profiler, tính năng này ghi lại props và state nào đổi giữa các lần render và có thể tắt vì tốn thêm chút overhead {e8}. DevTools cũng báo được lần render do context đổi {e8}. Muốn số liệu từ production thì dùng `<Profiler onRender>`: `actualDuration` là thời gian render cây con cho lần cập nhật đó, `baseDuration` ước lượng thời gian render lại cả cây con khi không có tối ưu nào {e7}. Profiling bị tắt trong bản build production mặc định, nên phải dùng bản build riêng có bật profiling {e7}.

**2. Khoanh vùng.** Tách các lần render trong commit thành hai nhóm:

- Render khi đổi route: value viết inline là object mới sau mỗi lần gốc render. React so value cũ và mới bằng `Object.is` rồi render lại mọi component đọc context đó, bắt đầu từ provider nhận value khác {e1}. Đây là chuyện [[Referential equality]], không phải dữ liệu đổi. react.dev dùng đúng ví dụ này: mỗi lần `MyApp` render lại (ví dụ khi route cập nhật), value là object khác trỏ tới function khác, nên mọi component gọi `useContext` của context đó phải render lại {e1}.
- Render khi thêm vào giỏ: value thật sự đổi. `useContext` trả về value của provider gần nhất phía trên {e1}, không có tham số để chỉ nghe một phần, nên `ThemeSwitch` chỉ đọc `theme` vẫn render khi `cart` đổi {e11}.

**3. Sửa theo từng nguyên nhân.**

- Bọc object value bằng `useMemo` và hàm bằng `useCallback`. Đây là cách react.dev đưa ra để consumer không phải render khi gốc render lại mà dữ liệu không đổi {e1}. Trong repro, đổi route giảm từ 4/4 consumer render xuống 0/4 {e11}.
- Tách context theo dữ liệu và tần suất đổi: `UserContext`, `ThemeContext`, `CartContext`, và một context riêng chỉ chứa hành động, giống cách react.dev tách `TasksContext` và `TasksDispatchContext` {e4}. Hàm set của `useState` có identity ổn định {e13}, `dispatch` của `useReducer` cũng vậy {e14}, nên context hành động không đổi khi giỏ đổi. Trong repro, thêm vào giỏ chỉ còn `CartBadge` render (1/4) {e11}.
- Nếu giỏ hàng đổi rất thường và nhiều chỗ chỉ cần một lát (số món, tổng tiền), chuyển giỏ sang [[External store]] và đọc bằng `useSyncExternalStore`, với `getSnapshot` trả về đúng lát cần. React chỉ render lại component khi giá trị `getSnapshot` trả về khác lần trước theo `Object.is` {e3}. Repro cho kết quả giống bản tách context: thêm vào giỏ chỉ `CartBadge` render {e11}.
- Trước khi đưa thêm thứ gì vào context, cân nhắc truyền prop hoặc đưa JSX qua `children` {e5}. Component bọc ngoài nhận JSX qua `children` thì khi nó tự cập nhật state, React biết các `children` đó không cần render lại {e6}.

Ở React 19, render thẳng `<AppContext value={…}>` làm provider, còn `AppContext.Provider` là cách cũ trước React 19 {e9}.

**4. Kiểm lại.** Ghi Profiler lại cùng hai thao tác trên cùng bản build có bật profiling {e7}, so số component render và thời gian commit trước và sau. Thêm một test đếm số lần render như repro để chặn hồi quy khi có người thêm trường mới vào context {e11}.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa đầu tiên hay gặp là bọc `memo` cho các component con. Nó không giúp được: bỏ qua render bằng `memo` không ngăn component nhận value context mới {e1}, và component đã memo vẫn render lại khi context nó dùng đổi {e2}. Trong repro, cả bốn consumer đều bọc `memo` và không nhận prop nào, vậy mà vẫn render 4/4 khi đổi route {e11}.

Cách sửa thứ hai là bọc value bằng `useMemo` rồi coi như xong. Nó chỉ cứu trường hợp đổi route. Khi thêm vào giỏ, value thật sự đổi nên mọi component đọc context đó vẫn render {e1}, repro vẫn ra 4/4 {e11}.

Việc hai cách này là phản xạ đầu tiên của nhiều người là nhận định kinh nghiệm {e15}.
## Đánh đổi
- **App nhỏ thì chưa cần làm gì.** react.dev viết rằng ở app nhỏ, việc render lại này không phải vấn đề {e1}. Đo trước, chỉ sửa khi Profiler cho thấy commit đáng kể.
- **`useMemo` value** rẻ và ít đụng code, nhưng chỉ có ích khi component giữ provider render lại mà dữ liệu không đổi {e11}.
- **Tách context** sửa đúng gốc khi các phần dữ liệu đổi với tần suất khác nhau, nhưng mỗi context là thêm một provider lồng nhau. Component cần cả `user` lẫn `cart` vẫn render khi giỏ đổi, vì nó đọc `CartContext` và mọi component đọc context đó đều render khi value đổi {e1}.
- **Store ngoài** render chọn lọc nhất, nhưng react.dev khuyên dùng state có sẵn của React (`useState`, `useReducer`) khi có thể {e3}. `getSnapshot` phải trả về cùng giá trị khi store chưa đổi {e3}, và nếu store bị đổi trong một Transition không chặn thì React lùi về cập nhật kiểu chặn {e3}.
- **Theme và người dùng hiện tại** đổi hiếm, để trong context là hợp lý: react.dev liệt kê theme và tài khoản đang đăng nhập là các use case của context {e5}.
## Câu đào sâu
1. **Vì sao `memo` không chặn được render do context?** `memo` chỉ so props. Component đã memo vẫn render khi context nó dùng đổi {e2}. Muốn chỉ render khi một phần context đổi, react.dev gợi ý tách component làm hai: component ngoài đọc context, truyền đúng phần cần xuống component con bọc `memo` qua prop {e2}.
2. **Bật React Compiler thì còn phải tách không?** Compiler tự áp dụng phần tương đương memo thủ công {e10}, tức là ngang với bọc value bằng `useMemo`. Khi giỏ đổi, value vẫn đổi và mọi component đọc context đó vẫn render {e1}, nên vẫn phải tách context hoặc dùng store.
3. **Context hành động có cần `useMemo` không?** Hàm set của `useState` có identity ổn định {e13}, `dispatch` cũng vậy {e14}. Nhưng nếu gói chúng trong một object thì object đó phải được memo hóa, vì object mới sau mỗi lần render sẽ làm mọi consumer render lại {e1}.
4. **Khi nào chọn store ngoài thay vì tách context?** Khi dữ liệu đổi thường và nhiều component chỉ cần một lát. `useSyncExternalStore` chỉ render lại khi giá trị `getSnapshot` trả về khác theo `Object.is` {e3}. Cái giá là phải tự giữ `getSnapshot` ổn định khi store chưa đổi {e3}, và cập nhật store trong Transition không chặn sẽ bị React chạy kiểu chặn {e3}.
5. **Đo trên production thế nào?** Profiling bị tắt trong bản build production mặc định, cần bản build có bật profiling {e7}. `onRender` cho `actualDuration` và `baseDuration` của từng lần commit để so trước và sau {e7}.
## Trả lời mẫu 60 giây
Có hai nguyên nhân khác nhau. Thứ nhất, value của provider là object viết inline, nên mỗi lần gốc render, kể cả khi chỉ route đổi, React so bằng `Object.is`, thấy khác và render lại mọi consumer {e1}. Thứ hai, value gộp cả giỏ hàng, nên thêm một món là mọi consumer render, kể cả component chỉ đọc theme {e11}. Tôi đo bằng DevTools Profiler với "Why did this render?" để xem component nào render vì context {e8}. `useMemo` cho value cứu trường hợp đổi route {e1}. Tách context theo tần suất đổi, hoặc chuyển giỏ hàng sang store ngoài đọc bằng `useSyncExternalStore` với snapshot chỉ là lát cần dùng, cứu trường hợp giỏ đổi {e3}. Bẫy là bọc `memo` cho con, vì `memo` không chặn được context {e2}. Đánh đổi: app nhỏ thì chưa cần {e1}, còn store ngoài thì thêm việc giữ `getSnapshot` ổn định {e3}.
:::

:::en
# Adding an item to the cart re-renders the user menu and the theme toggle: one Context holding user, theme and cart
## Scenario
Suppose an e-commerce app puts `user`, `theme` and the cart into a single `AppContext` at the root. The root component also holds the route state, and the provider receives an inline `value={{ user, theme, cart, addToCart }}`.

The brief adds: clicking "Add to cart" feels janky, and the React DevTools Profiler records a commit of about 45 ms with about 180 components rendering, while only the cart badge needs to change {e12}. On every route change, the user menu and the theme toggle also re-render even though their data has not changed.
## Question
Why do unrelated components still re-render, which tools do you use to diagnose it, and how do you choose between memoizing the value, splitting the context by how often it changes, or moving to an external store with a [[Selector]]?
## Diagram
Two different causes, each with its own fix:

```mermaid
flowchart TD
  R["Root component re-renders"] --> Q{"Does the provider value have a new reference?"}
  Q -->|"Yes, inline object"| A["Every consumer of the context re-renders, even with memo"]
  Q -->|"No, wrapped in useMemo"| B{"Did the data in the value really change?"}
  B -->|"No, only the route changed"| S["Consumers are skipped"]
  B -->|"Yes, the cart changed"| A2["Every consumer still renders, including UserMenu and ThemeSwitch"]
  A2 --> F["Split the context by data, or an external store with a selector"]
```

After the split, each consumer listens only to what it reads:

```mermaid
flowchart LR
  U["UserContext: changes on login"] --> UM["UserMenu"]
  T["ThemeContext: changes on theme switch"] --> TS["ThemeSwitch"]
  C["CartContext: changes on every add"] --> CB["CartBadge"]
  CA["CartActionsContext: stable functions"] --> AB["AddButton"]
```
## How to approach it
**1. Measure.** Open the React DevTools Profiler and record exactly two interactions: adding to the cart and changing the route. Turn on "Why did this render?" in the Profiler settings, which records which props and state changed between renders and can be disabled because it adds a small overhead {e8}. DevTools also reports re-renders caused by context changes {e8}. For numbers from production, use `<Profiler onRender>`: `actualDuration` is the time spent rendering the subtree for that update, and `baseDuration` estimates the time to re-render the whole subtree without any optimization {e7}. Profiling is disabled in the production build by default, so you need a separate build with profiling enabled {e7}.

**2. Narrow it down.** Split the renders in the commit into two groups:

- Renders on route change: the inline value is a new object after every root render. React compares the old and new value with `Object.is` and re-renders every component that reads that context, starting from the provider that received a different value {e1}. This is about [[Referential equality]], not about data changing. react.dev uses exactly this example: whenever `MyApp` re-renders (for example on a route update), the value is a different object pointing at a different function, so every component calling `useContext` on that context has to re-render {e1}.
- Renders on add to cart: the value really changed. `useContext` returns the value of the closest provider above {e1}, with no parameter to listen to only one part, so `ThemeSwitch`, which reads only `theme`, still renders when `cart` changes {e11}.

**3. Fix each cause separately.**

- Wrap the value object in `useMemo` and the function in `useCallback`. This is the fix react.dev gives so consumers do not re-render when the root re-renders but the data has not changed {e1}. In the repro, a route change goes from 4/4 consumers rendering to 0/4 {e11}.
- Split the context by data and change frequency: `UserContext`, `ThemeContext`, `CartContext`, and a separate context holding only actions, the same way react.dev splits `TasksContext` and `TasksDispatchContext` {e4}. The `useState` set function has a stable identity {e13}, and so does `useReducer`'s `dispatch` {e14}, so the actions context does not change when the cart changes. In the repro, adding to the cart now renders only `CartBadge` (1/4) {e11}.
- If the cart changes very often and many places need only a slice (item count, total), move the cart into an [[External store]] and read it with `useSyncExternalStore`, with `getSnapshot` returning exactly the slice needed. React re-renders the component only when the value returned by `getSnapshot` differs from last time by `Object.is` {e3}. The repro gives the same result as the split contexts: adding to the cart renders only `CartBadge` {e11}.
- Before putting anything else into context, consider passing props or passing JSX through `children` {e5}. When a wrapper component accepts JSX as `children` and updates its own state, React knows those `children` do not need to re-render {e6}.

In React 19, you render `<AppContext value={…}>` directly as the provider, and `AppContext.Provider` is the legacy way from before React 19 {e9}.

**4. Verify.** Record the same two interactions again in the Profiler on the same profiling-enabled build {e7}, and compare the number of components rendered and the commit time before and after. Add a test that counts renders like the repro, to catch regressions when someone adds a new field to the context {e11}.
## Trap: the obvious fix that is wrong
The first common fix is to wrap the child components in `memo`. It does not help: skipping re-renders with `memo` does not stop a component from receiving a fresh context value {e1}, and a memoized component still re-renders when a context it uses changes {e2}. In the repro, all four consumers are wrapped in `memo` and receive no props, yet they still render 4/4 on a route change {e11}.

The second fix is to wrap the value in `useMemo` and call it done. That only fixes the route change. When an item is added, the value really changes, so every component reading that context still renders {e1}, and the repro still shows 4/4 {e11}.

That these two fixes are many people's first reflex is an experience-based judgment {e15}.
## Trade-offs
- **In a small app, do nothing yet.** react.dev says that in smaller apps these re-renders are not a problem {e1}. Measure first and only fix when the Profiler shows a significant commit.
- **Memoizing the value** is cheap and touches little code, but it only helps when the component holding the provider re-renders while the data stays the same {e11}.
- **Splitting the context** fixes the root cause when parts of the data change at different rates, but every context adds another nested provider. A component that needs both `user` and `cart` still renders when the cart changes, because it reads `CartContext` and every component reading that context renders when its value changes {e1}.
- **An external store** is the most selective, but react.dev recommends built-in React state (`useState`, `useReducer`) when possible {e3}. `getSnapshot` must return the same value while the store has not changed {e3}, and if the store is mutated during a non-blocking Transition, React falls back to performing that update as blocking {e3}.
- **Theme and the current user** change rarely, so keeping them in context is reasonable: react.dev lists theming and the current account as use cases for context {e5}.
## Follow-up questions
1. **Why does `memo` not stop renders caused by context?** `memo` only compares props. A memoized component still re-renders when a context it uses changes {e2}. To re-render only when part of a context changes, react.dev suggests splitting the component in two: the outer one reads the context and passes just the needed part down to a memoized child as a prop {e2}.
2. **With React Compiler enabled, do you still need to split?** The Compiler automatically applies the equivalent of manual memoization {e10}, which is the same as wrapping the value in `useMemo`. When the cart changes, the value still changes and every component reading that context still renders {e1}, so you still need to split the context or use a store.
3. **Does the actions context need `useMemo`?** The `useState` set function has a stable identity {e13}, and so does `dispatch` {e14}. But if you wrap them in an object, that object must be memoized, because a new object after every render makes every consumer re-render {e1}.
4. **When do you pick an external store over splitting the context?** When the data changes often and many components need only a slice. `useSyncExternalStore` re-renders only when the value returned by `getSnapshot` differs by `Object.is` {e3}. The cost is keeping `getSnapshot` stable while the store has not changed {e3}, and store updates during a non-blocking Transition are run as blocking by React {e3}.
5. **How do you measure in production?** Profiling is disabled in the production build by default, so you need a build with profiling enabled {e7}. `onRender` gives `actualDuration` and `baseDuration` for each commit so you can compare before and after {e7}.
## 60-second model answer
Two separate causes. First, the provider value is an inline object, so every time the root renders, even on a route change, React compares with `Object.is`, sees a difference and re-renders every consumer {e1}. Second, the value bundles the cart, so adding one item re-renders every consumer, even one that only reads the theme {e11}. I measure with the DevTools Profiler and "Why did this render?" to see which components render because of context {e8}. Memoizing the value fixes the route case {e1}. Splitting the context by change frequency, or moving the cart into an external store read with `useSyncExternalStore` whose snapshot is just the needed slice, fixes the cart case {e3}. The trap is wrapping children in `memo`, because `memo` does not block context {e2}. Trade-off: a small app does not need this yet {e1}, and an external store means keeping `getSnapshot` stable {e3}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useContext
  ghi-chu: Tài liệu useContext. Viết rằng React tự render lại mọi component con dùng một context, bắt đầu từ provider nhận value khác, value cũ và mới so bằng Object.is; bỏ qua render bằng memo không ngăn con nhận value context mới. useContext trả về value của provider gần nhất phía trên. Mục Optimizing re-renders when passing objects and functions có ví dụ MyApp render lại khi route cập nhật tạo object và function mới nên mọi component gọi useContext(AuthContext) phải render lại, cách sửa là bọc function bằng useCallback và object bằng useMemo, và nói ở app nhỏ đây không phải vấn đề.
- id: e2
  loai: nguon
  url: https://react.dev/reference/react/memo
  ghi-chu: Tài liệu memo, mục Updating a memoized component using a context. Viết rằng component đã memo vẫn render lại khi context nó dùng đổi, và muốn chỉ render khi một phần context đổi thì tách component làm hai, đọc context ở component ngoài và truyền xuống con đã memo qua prop.
- id: e3
  loai: nguon
  url: https://react.dev/reference/react/useSyncExternalStore
  ghi-chu: Tài liệu useSyncExternalStore. Viết rằng nếu store đổi và giá trị trả về khác (so bằng Object.is) thì React render lại component; khi store chưa đổi, các lần gọi getSnapshot liên tiếp phải trả cùng giá trị; khuyên dùng useState, useReducer có sẵn khi có thể; nếu store bị đổi trong một Transition không chặn thì React lùi về cập nhật kiểu chặn.
- id: e4
  loai: nguon
  url: https://react.dev/learn/scaling-up-with-reducer-and-context
  ghi-chu: Bài Scaling Up with Reducer and Context. Tách hai context, TasksContext cung cấp danh sách task hiện tại, TasksDispatchContext cung cấp hàm dispatch.
- id: e5
  loai: nguon
  url: https://react.dev/learn/passing-data-deeply-with-context
  ghi-chu: Bài Passing Data Deeply with Context. Mục Before you use context nói context dễ bị lạm dụng, khuyên bắt đầu bằng truyền prop và tách component, truyền JSX qua children. Mục Use cases for context liệt kê Theming và Current account.
- id: e6
  loai: nguon
  url: https://react.dev/reference/react/useMemo
  ghi-chu: Tài liệu useMemo, phần nói về việc có nên thêm useMemo khắp nơi. Viết rằng component bọc ngoài nên nhận JSX qua children, khi nó tự cập nhật state thì React biết children không cần render lại.
- id: e7
  loai: nguon
  url: https://react.dev/reference/react/Profiler
  ghi-chu: Tài liệu Profiler. Định nghĩa actualDuration (thời gian render Profiler và con cháu cho lần cập nhật hiện tại) và baseDuration (ước lượng thời gian render lại cả cây con khi không có tối ưu). Viết rằng profiling bị tắt trong bản build production mặc định.
- id: e8
  loai: nguon
  url: https://raw.githubusercontent.com/facebook/react/main/packages/react-devtools/CHANGELOG.md
  ghi-chu: CHANGELOG của React DevTools trong repo facebook/react. Mục "Why did this render?" viết rằng Profiler ghi lại props và state nào đổi giữa các lần render, tính năng này tốn thêm chút overhead nên tắt được trong phần cài đặt của Profiler. Một mục khác ghi DevTools báo đúng các lần render do context (useContext) đổi.
- id: e9
  loai: nguon
  url: https://react.dev/reference/react/createContext
  ghi-chu: Tài liệu createContext. Viết rằng từ React 19 có thể render SomeContext làm provider, SomeContext.Provider là cách cũ trước React 19.
- id: e10
  loai: nguon
  url: https://react.dev/learn/react-compiler/introduction
  ghi-chu: Giới thiệu React Compiler. Viết rằng Compiler tự áp dụng phần tương đương memo thủ công.
- id: e11
  loai: chay
  repro: repro/react-21/
- id: e12
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e13
  loai: nguon
  url: https://react.dev/reference/react/useState
  ghi-chu: Tài liệu useState. Viết rằng hàm set có identity ổn định.
- id: e14
  loai: nguon
  url: https://react.dev/reference/react/useReducer
  ghi-chu: Tài liệu useReducer. Viết rằng hàm dispatch có identity ổn định.
- id: e15
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng đây là phản xạ hay gặp, chưa có nguồn thống kê. Việc hai cách này không đủ thì đã có nguồn ở e1, e2 và repro e11.
:::
