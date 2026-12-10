---
id: react-29
mang: react
tang: sau
tags: [react, context, composition, prop-drilling, compound-component]
lien-quan: [react-21, react-30, react-19, react-27, react-28]
cap-nhat: 2026-12-08
---

:::vi
# Prop user đi qua năm tầng chỉ để tầng cuối dùng: tạo Context ngay hay đổi sang composition
## Tình huống
Giả sử trang Dashboard có `App` giữ state `user` lấy sau khi đăng nhập, rồi truyền nó qua `DashboardPage → Sidebar → AccountPanel → ProfileCard → Avatar`. Chỉ `Avatar` thật sự đọc `user`, bốn tầng giữa chỉ nhận rồi chuyển tiếp. `Sidebar` có state thu gọn của riêng nó.

Trong buổi review, một người muốn tạo `UserContext` ngay để "khỏi truyền prop". Người khác đề xuất composition: các tầng bố cục nhận `children`, `App` tự ghép `<Avatar user={user} />` vào chỗ cần.

Cùng lúc, đội có một component `Tabs` dùng `Children.map` và `cloneElement` để bơm `selected`, `onSelect` vào từng `Tab`. Một bạn vừa bọc `Tab` trong `IconTab` để thêm icon, và tab đó không còn sáng lên khi được chọn.
## Câu hỏi
Bạn chọn giữa giữ [[Prop drilling]], chuyển sang composition qua `children`, dùng Context, và làm `Tabs` thành [[Compound component]] như thế nào? Mỗi cách tốn gì về phụ thuộc ẩn, số lần render lại và độ khó khi test?
## Sơ đồ
Thứ tự cân nhắc theo react.dev, trước khi chạm tới Context:

```mermaid
flowchart TD
  S["Dữ liệu phải đi qua nhiều tầng"] --> Q1{"Các tầng giữa có dùng dữ liệu không?"}
  Q1 -->|"Có"| P["Giữ prop: luồng dữ liệu tường minh"]
  Q1 -->|"Không, chỉ chuyển tiếp"| Q2{"Tầng giữa chỉ là khung bố cục?"}
  Q2 -->|"Có"| C["Composition: tầng bố cục nhận children"]
  Q2 -->|"Không, hoặc nhiều nhánh xa nhau cùng cần"| Q3{"Dữ liệu kiểu tài khoản hiện tại, theme?"}
  Q3 -->|"Có"| X["Context: provider giữ state và nhận children"]
  Q3 -->|"Không"| P
```

Số tầng render trong repro, khi đổi user và khi `Sidebar` tự thu gọn:

```mermaid
flowchart LR
  D["Prop drilling"] --> D1["Đổi user: 5/5 tầng"]
  D --> D2["Sidebar thu gọn: 4 tầng"]
  CO["Composition"] --> C1["Đổi user: 5/5 tầng"]
  CO --> C2["Sidebar thu gọn: 1 tầng"]
  CX["Context, provider nhận children"] --> X1["Đổi user: chỉ Avatar"]
  CX --> X2["Sidebar thu gọn: 4 tầng"]
```
## Cách xử lý
**1. Đo.** Trước khi đổi kiến trúc, ghi lại ai đọc `user` và ai render khi `user` đổi. `<Profiler>` đo hiệu năng render của một cây React bằng code {e8}, hoặc viết một test đếm số lần render từng tầng như repro {e9}. Đo hai thao tác: đổi `user` và thu gọn `Sidebar`.

**2. Khoanh vùng.** Tách tầng "dùng" khỏi tầng "chuyển tiếp". Mở React DevTools: panel Components để xem props của từng tầng, panel Profiler để thấy tầng nào render {e12}; hoặc đọc số đếm render từ bước 1 {e9}. react.dev viết rằng nếu dữ liệu đi qua nhiều tầng không dùng nó mà chỉ chuyển tiếp, thì thường là bạn quên tách component ở đâu đó {e1}. Ở đây bốn tầng giữa là khung bố cục, nên vấn đề là cấu trúc, chưa phải thiếu Context.

**3. Sửa theo thứ tự react.dev gợi ý.** react.dev liệt kê hai cách nên thử trước Context: truyền prop, rồi tách component và truyền JSX qua `children` {e1}. Chỉ khi cả hai không ổn mới cân nhắc Context {e1}.

- **Composition:** cho `DashboardPage`, `Sidebar`, `AccountPanel`, `ProfileCard` nhận `children`, để `App` ghép `<Avatar user={user} />`. Component có `children` giống một chỗ trống mà component cha lấp bằng JSX tùy ý {e7}. Các tầng giữa không còn biết `user`. Khi tầng bao ngoài tự cập nhật state, React biết `children` của nó không cần render lại {e4}: repro cho thấy thu gọn `Sidebar` chỉ render `Sidebar`, so với 4 tầng khi khoan prop {e9}.
- **Context, khi nó đúng chỗ:** react.dev xếp "tài khoản hiện tại" vào các use case của Context, vì nhiều component cần biết người đang đăng nhập {e1}. Nếu `user` được đọc ở nhiều nhánh xa nhau (header, comment, settings), đó là dấu hiệu Context sẽ giúp {e1}. Đặt state trong một `UserProvider` nhận `children`: khi đổi user, repro chỉ render `Avatar`, các tầng giữa đứng yên {e9}, vì React render lại các component đọc context bắt đầu từ provider nhận value khác {e2}. Từ React 19 render thẳng `<UserContext value={user}>`, còn `UserContext.Provider` là cách cũ {e3}.
- **Bọc `useContext` trong hook tự kiểm:** ngoài provider, `useContext` trả về `defaultValue` truyền cho `createContext` {e2}, và repro nhận về `null` mà không có cảnh báo nào {e9}. Hook `useUser` ném lỗi khi gặp `null` biến phụ thuộc ẩn thành lỗi có thông báo rõ {e9}.
- **`Tabs` thành compound component dựa trên Context:** `Tabs` giữ `active` và cung cấp qua context, mỗi `Tab` tự đọc. react.dev cảnh báo `cloneElement` hiếm khi cần và dễ làm code mong manh, và đưa truyền dữ liệu qua context làm một cách thay thế {e5}.

**4. Kiểm lại.** Chạy lại test đếm render cho hai thao tác {e9}. Thêm test cho trường hợp `Tab` bị bọc trong component khác: bản `cloneElement` không tab nào được chọn, bản Context chọn đúng {e9}. Thêm test render `Avatar` ngoài provider để chắc hook ném lỗi rõ {e9}.
## Bẫy: cách sửa hiển nhiên mà sai
**Tạo Context ngay vì "phải truyền năm tầng".** react.dev cảnh báo đúng phản xạ này: phải truyền prop qua vài tầng không có nghĩa là nên đưa dữ liệu vào Context {e1}. Cái giá là luồng dữ liệu bị ẩn: truyền prop làm rõ component nào dùng dữ liệu nào {e1}, còn Context thì component đọc nó ở ngoài provider sẽ lặng lẽ nhận `defaultValue` {e2}. Repro cho thấy `useContext` trả về `null` mà không báo gì {e9}.

**Chọn composition "để giảm render".** Composition không giảm render khi chính chủ dữ liệu đổi state. Trong repro, đổi user vẫn render 5/5 tầng như khoan prop, vì `App` tạo mọi element {e9}. Lợi ích về render chỉ có khi tầng bao ngoài tự đổi state {e4}.

**Giữ `Children.map` + `cloneElement` cho `Tabs` và bắt mọi người không được bọc `Tab`.** Cấu trúc `children` không chứa output đã render của các component con {e6}, nên `Tabs` chỉ bơm được prop vào con trực tiếp. `IconTab` nhận prop được bơm nhưng không chuyển tiếp, và repro cho ra không tab nào được chọn {e9}. react.dev nói thao tác trên `children` bằng các hàm của `Children` thường dẫn tới code mong manh {e6}.

Việc ba cách này là phản xạ đầu tiên của nhiều người là nhận định kinh nghiệm {e10}.
## Đánh đổi
- **Prop drilling** rõ ràng, mỗi component nói ra nó cần gì {e1}. react.dev viết rằng truyền cả chục prop qua cả chục component không phải chuyện bất thường {e1}. Cái giá: truyền prop trở nên dài dòng và bất tiện khi phải truyền sâu qua cây hoặc khi nhiều component cần cùng một prop {e1}. Đó là ngưỡng để bỏ nó: nếu chỉ một nhánh dùng thì chuyển sang composition, nếu nhiều nhánh xa nhau cùng cần thì chuyển sang Context {e1}.
- **Composition** gỡ được các tầng chuyển tiếp mà không thêm phụ thuộc ẩn {e1}. Cái giá là component chủ phải ghép nhiều JSX hơn. Khi tầng bố cục cần đưa dữ liệu của nó vào con, `children` thuần không đủ, phải gọi một [[Render prop]] {e6}. Đổi user vẫn render cả cây {e9}.
- **Context** hợp với dữ liệu nhiều nhánh xa nhau cùng cần như theme, tài khoản hiện tại {e1}. Cái giá: mọi component đọc context render lại khi value đổi {e2}; value là object tạo mới mỗi lần render thì mọi consumer render theo {e2}, dù ở app nhỏ việc này không phải vấn đề {e2}. Khi consumer chỉ cần một phần value, tách context cho dữ liệu và context cho hàm cập nhật {e13}. Component đọc context cần provider trong test, nếu không nó nhận `defaultValue` {e2}.
- **Compound component qua Context** vẫn chạy khi người dùng bọc hay tách thêm component {e9}, điều mà cách `Children.map` không làm được {e6}. Cái giá là `Tab` chỉ dùng được bên trong `Tabs`, cần hook tự kiểm để báo lỗi rõ {e9}.
- **Không nên tách thành Context** khi chỉ một nhánh dùng dữ liệu và các tầng giữa chỉ là khung: đó là trường hợp react.dev khuyên tách component và truyền JSX qua `children` {e1}.
## Câu đào sâu
1. **Composition có làm giảm render không?** Chỉ khi tầng bao ngoài tự đổi state: React biết `children` của nó không cần render lại {e4}. Khi chủ dữ liệu đổi state, repro vẫn render 5/5 tầng {e9}.
2. **Vì sao chuyển state vào `UserProvider` nhận `children` lại làm các tầng giữa đứng yên?** `children` là element do `App` tạo, không đổi khi chỉ `UserProvider` render lại {e4}. React chỉ render lại các component đọc context, bắt đầu từ provider nhận value khác {e2}. Repro: đổi user chỉ render `Avatar` {e9}. Nếu provider tự tạo cây thay vì render `children`, repro ra 5/5 tầng {e9}.
3. **Test component dùng Context thế nào?** Bọc provider với value giả trong test, vì ngoài provider `useContext` trả về `defaultValue` {e2}. `defaultValue` chỉ là phương án dự phòng cuối cùng {e3}. Tách một `Avatar` thuần nhận `user` qua prop và một component mỏng đọc context rồi truyền xuống giúp phần lớn test không cần provider {e11}.
4. **Vì sao compound component nên dùng Context thay vì `cloneElement`?** react.dev nói `cloneElement` hiếm khi cần, dễ mong manh, và gợi ý truyền dữ liệu qua context {e5}. Cách không dựa vào thao tác trên `children` vẫn chạy khi bạn tách thêm component {e6}, repro xác nhận với `IconTab` {e9}.
5. **`UserContext` chứa cả `user` lẫn `logout`, nút đăng xuất chỉ cần `logout` mà vẫn render lại mỗi khi `user` đổi. Xử lý thế nào?** Component đọc một context sẽ render lại khi value của context đó đổi {e2}, nên tách thành hai context: một cho dữ liệu, một cho hàm cập nhật, như react.dev tách `TasksContext` và `TasksDispatchContext` {e13}. Bọc `logout` bằng `useCallback` để hàm không đổi giữa các lần render {e2}. `memo` trên nút không cứu được: component đã memo vẫn render lại khi context nó dùng đổi {e14}. Nếu không muốn tách context, tách component làm hai, phần ngoài đọc context rồi truyền phần cần thiết làm prop cho một con đã `memo` {e14}. Cùng lý do, value viết inline như `{ active, setActive }` của `TabsContext` là object mới mỗi lần `Tabs` render, làm mọi consumer render lại {e2}; bọc bằng `useMemo` khi đo thấy cần, còn ở app nhỏ việc này không phải vấn đề {e2}.
## Trả lời mẫu 60 giây
Tôi không tạo Context chỉ vì prop phải đi qua năm tầng, react.dev cảnh báo điều đó {e1}. Tôi đo ai đọc `user` và ai render, bằng `Profiler` hoặc test đếm render {e8}. Nếu bốn tầng giữa chỉ là khung bố cục, tôi cho chúng nhận `children` và để `App` ghép `Avatar`, như react.dev gợi ý {e1}. Nhưng composition không giảm render khi `user` đổi, repro vẫn render cả năm tầng {e9}. Nếu `user` được đọc ở nhiều nhánh xa nhau, Context là hợp lý vì tài khoản hiện tại là use case điển hình {e1}. Tôi đặt state trong provider nhận `children` để chỉ consumer render {e9}, và bọc `useContext` trong hook tự ném lỗi khi thiếu provider {e9}. Với `Tabs`, tôi thay `cloneElement` mong manh bằng Context {e5}. Đánh đổi: Context ẩn phụ thuộc và làm test phải bọc provider {e2}.
:::

:::en
# A user prop passes through five layers just for the last one: create a Context now or switch to composition
## Scenario
Suppose a Dashboard page has `App` holding `user` state loaded after login, which it passes through `DashboardPage → Sidebar → AccountPanel → ProfileCard → Avatar`. Only `Avatar` actually reads `user`, and the four middle layers just receive it and pass it on. `Sidebar` has its own collapsed state.

In code review, one person wants to create a `UserContext` right away to "stop passing props". Another proposes composition: the layout layers accept `children`, and `App` places `<Avatar user={user} />` where it is needed.

At the same time, the team has a `Tabs` component that uses `Children.map` and `cloneElement` to inject `selected` and `onSelect` into each `Tab`. A teammate just wrapped a `Tab` in `IconTab` to add an icon, and that tab no longer highlights when selected.
## Question
How do you choose between keeping [[Prop drilling]], switching to composition through `children`, using Context, and turning `Tabs` into a [[Compound component]]? What does each cost in hidden dependencies, re-renders and testing difficulty?
## Diagram
The order of consideration from react.dev, before reaching for Context:

```mermaid
flowchart TD
  S["Data must pass through many layers"] --> Q1{"Do the middle layers use the data?"}
  Q1 -->|"Yes"| P["Keep props: explicit data flow"]
  Q1 -->|"No, they only pass it on"| Q2{"Are the middle layers just layout?"}
  Q2 -->|"Yes"| C["Composition: layout layers accept children"]
  Q2 -->|"No, or many distant branches need it"| Q3{"Is it like current account or theme?"}
  Q3 -->|"Yes"| X["Context: provider holds state and accepts children"]
  Q3 -->|"No"| P
```

Layers rendered in the repro, on a user change and when `Sidebar` collapses itself:

```mermaid
flowchart LR
  D["Prop drilling"] --> D1["Change user: 5/5 layers"]
  D --> D2["Sidebar collapses: 4 layers"]
  CO["Composition"] --> C1["Change user: 5/5 layers"]
  CO --> C2["Sidebar collapses: 1 layer"]
  CX["Context, provider accepts children"] --> X1["Change user: only Avatar"]
  CX --> X2["Sidebar collapses: 4 layers"]
```
## How to approach it
**1. Measure.** Before changing the architecture, record who reads `user` and who renders when `user` changes. `<Profiler>` measures the rendering performance of a React tree programmatically {e8}, or you write a test that counts renders per layer like the repro {e9}. Measure two interactions: changing `user` and collapsing `Sidebar`.

**2. Narrow it down.** Separate the layers that use the data from the layers that pass it on. Open React DevTools: the Components panel to inspect each layer's props, the Profiler panel to see which layers render {e12}; or read the render counts from step 1 {e9}. react.dev says that if data goes through many layers that do not use it and only pass it further down, it often means you forgot to extract some components along the way {e1}. Here the four middle layers are layout shells, so the problem is structure, not a missing Context.

**3. Fix in the order react.dev suggests.** react.dev lists two things to try before Context: passing props, then extracting components and passing JSX as `children` {e1}. Only if neither works well should you consider Context {e1}.

- **Composition:** make `DashboardPage`, `Sidebar`, `AccountPanel`, `ProfileCard` accept `children`, and let `App` place `<Avatar user={user} />`. A component with `children` is like a hole that its parent fills with arbitrary JSX {e7}. The middle layers no longer know about `user`. When the wrapper updates its own state, React knows its `children` do not need to re-render {e4}: in the repro, collapsing `Sidebar` renders only `Sidebar`, versus 4 layers with prop drilling {e9}.
- **Context, when it fits:** react.dev lists "current account" as a use case for Context, because many components need to know the logged-in user {e1}. If `user` is read in many distant branches (header, comments, settings), that is a sign Context will help {e1}. Put the state in a `UserProvider` that accepts `children`: on a user change the repro renders only `Avatar`, and the middle layers stay still {e9}, because React re-renders the components reading a context starting from the provider that receives a different value {e2}. Since React 19 you render `<UserContext value={user}>` directly, and `UserContext.Provider` is the legacy way {e3}.
- **Wrap `useContext` in a self-checking hook:** outside a provider, `useContext` returns the `defaultValue` passed to `createContext` {e2}, and the repro gets `null` with no warning at all {e9}. A `useUser` hook that throws on `null` turns the hidden dependency into an error with a clear message {e9}.
- **Make `Tabs` a Context-based compound component:** `Tabs` holds `active` and provides it through context, and each `Tab` reads it. react.dev warns that `cloneElement` is uncommon and can lead to fragile code, and offers passing data through context as an alternative {e5}.

**4. Verify.** Re-run the render-count test for both interactions {e9}. Add a test where a `Tab` is wrapped in another component: the `cloneElement` version selects no tab, the Context version selects the right one {e9}. Add a test that renders `Avatar` outside the provider to make sure the hook throws a clear error {e9}.
## Trap: the obvious fix that is wrong
**Creating a Context right away because "it goes five layers deep".** react.dev warns against exactly this reflex: needing to pass props several levels deep does not mean you should put that data into Context {e1}. The cost is a hidden data flow: passing props makes it clear which components use which data {e1}, while a component reading Context outside its provider silently gets the `defaultValue` {e2}. The repro shows `useContext` returning `null` without any warning {e9}.

**Choosing composition "to reduce renders".** Composition does not reduce renders when the data owner itself changes state. In the repro, changing the user still renders 5/5 layers, just like prop drilling, because `App` creates every element {e9}. The render benefit only exists when the wrapper changes its own state {e4}.

**Keeping `Children.map` + `cloneElement` for `Tabs` and telling everyone not to wrap `Tab`.** The `children` structure does not include the rendered output of child components {e6}, so `Tabs` can only inject props into its direct children. `IconTab` receives the injected props but does not forward them, and the repro ends up with no tab selected {e9}. react.dev says manipulating `children` with the `Children` methods often leads to fragile code {e6}.

That these three fixes are many people's first reflex is an experience-based judgment {e10}.
## Trade-offs
- **Prop drilling** is explicit, and each component states what it needs {e1}. react.dev says passing a dozen props through a dozen components is not unusual {e1}. The cost: passing props becomes verbose and inconvenient when you pass a prop deeply through the tree or when many components need the same prop {e1}. That is the threshold for dropping it: if only one branch uses the data, move to composition, and if many distant branches need it, move to Context {e1}.
- **Composition** removes the pass-through layers without adding a hidden dependency {e1}. The cost is that the owner component composes more JSX. When a layout layer needs to give its own data to the child, plain `children` is not enough and you call a [[Render prop]] {e6}. A user change still renders the whole tree {e9}.
- **Context** suits data needed by many distant branches, like theme or the current account {e1}. The cost: every component reading the context re-renders when the value changes {e2}, and a value that is a new object on each render makes every consumer render too {e2}, although in small apps this is not a problem {e2}. When consumers need only part of the value, split it into a context for the data and a context for the update function {e13}. A component reading context needs a provider in tests, otherwise it gets the `defaultValue` {e2}.
- **A Context-based compound component** keeps working when users wrap or extract more components {e9}, which the `Children.map` approach cannot do {e6}. The cost is that `Tab` only works inside `Tabs`, so you need a self-checking hook to report a clear error {e9}.
- **Do not reach for Context** when only one branch uses the data and the middle layers are just shells: that is the case where react.dev recommends extracting components and passing JSX as `children` {e1}.
## Follow-up questions
1. **Does composition reduce renders?** Only when the wrapper changes its own state: React knows its `children` do not need to re-render {e4}. When the data owner changes state, the repro still renders 5/5 layers {e9}.
2. **Why does moving the state into a `UserProvider` that accepts `children` keep the middle layers still?** The `children` are elements created by `App`, which do not change when only `UserProvider` re-renders {e4}. React re-renders only the components reading the context, starting from the provider that receives a different value {e2}. Repro: a user change renders only `Avatar` {e9}. If the provider builds the tree itself instead of rendering `children`, the repro gets 5/5 layers {e9}.
3. **How do you test a component that uses Context?** Wrap it in a provider with a fake value in the test, because outside a provider `useContext` returns the `defaultValue` {e2}. The `defaultValue` is only a last-resort fallback {e3}. Splitting into a pure `Avatar` that takes `user` as a prop and a thin component that reads the context and passes it down lets most tests skip the provider {e11}.
4. **Why should a compound component use Context instead of `cloneElement`?** react.dev says `cloneElement` is uncommon, can be fragile, and suggests passing data through context {e5}. An approach that does not manipulate `children` keeps working when you extract more components {e6}, and the repro confirms this with `IconTab` {e9}.
5. **`UserContext` holds both `user` and `logout`, and the logout button only needs `logout` but still re-renders every time `user` changes. How do you handle it?** A component reading a context re-renders when that context's value changes {e2}, so split it into two contexts: one for the data and one for the update function, as react.dev splits `TasksContext` and `TasksDispatchContext` {e13}. Wrap `logout` in `useCallback` so the function stays the same between renders {e2}. `memo` on the button does not help: a memoized component still re-renders when a context it uses changes {e14}. If you do not want to split the context, split the component in two: the outer part reads the context and passes what is needed as a prop to a memoized child {e14}. For the same reason, an inline value like `{ active, setActive }` for `TabsContext` is a new object on every `Tabs` render and makes every consumer re-render {e2}; wrap it in `useMemo` when measurement shows it matters, and in small apps this is not a problem {e2}.
## 60-second model answer
I do not create a Context just because a prop goes five layers deep, react.dev warns against that {e1}. I measure who reads `user` and who renders, with `Profiler` or a render-count test {e8}. If the four middle layers are only layout shells, I make them accept `children` and let `App` place `Avatar`, as react.dev suggests {e1}. But composition does not reduce renders when `user` changes, the repro still renders all five layers {e9}. If `user` is read in many distant branches, Context is reasonable because the current account is a classic use case {e1}. I put the state in a provider that accepts `children` so only consumers render {e9}, and wrap `useContext` in a hook that throws when the provider is missing {e9}. For `Tabs`, I replace fragile `cloneElement` with Context {e5}. Trade-off: Context hides dependencies and makes tests wrap a provider {e2}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/learn/passing-data-deeply-with-context
  ghi-chu: Bài Passing Data Deeply with Context. Định nghĩa prop drilling. Mục Before you use context viết rằng phải truyền prop qua vài tầng không có nghĩa là nên đưa vào context; khuyên bắt đầu bằng truyền prop (làm rõ component nào dùng dữ liệu nào, truyền cả chục prop qua cả chục component không phải bất thường), rồi tách component và truyền JSX qua children (dữ liệu đi qua nhiều tầng không dùng nó thường là quên tách component); nếu cả hai không ổn mới cân nhắc context. Mục Use cases liệt kê Theming và Current account, và nói thông tin cần ở nhiều component xa nhau trong các phần khác nhau của cây là dấu hiệu context sẽ giúp. Recap - «Before you use context, try passing props or passing JSX as children.»
- id: e2
  loai: nguon
  url: https://react.dev/reference/react/useContext
  ghi-chu: Tài liệu useContext. Viết rằng useContext trả về value của provider gần nhất phía trên, không có provider thì trả về defaultValue truyền cho createContext; React tự render lại các component dùng context bắt đầu từ provider nhận value khác. Mục Optimizing re-renders when passing objects and functions - mỗi lần MyApp render lại, value là object khác nên mọi component gọi useContext phải render lại, và ở app nhỏ đây không phải vấn đề.
- id: e3
  loai: nguon
  url: https://react.dev/reference/react/createContext
  ghi-chu: Tài liệu createContext. Viết rằng defaultValue là phương án dự phòng cuối cùng («last resort» fallback), tĩnh và không đổi; SomeContext.Provider là cách cũ trước React 19, từ React 19 render thẳng SomeContext làm provider.
- id: e4
  loai: nguon
  url: https://react.dev/reference/react/useMemo
  ghi-chu: Tài liệu useMemo. Viết rằng component bao ngoài nên nhận JSX qua children, để khi nó tự cập nhật state thì React biết children không cần render lại.
- id: e5
  loai: nguon
  url: https://react.dev/reference/react/cloneElement
  ghi-chu: Tài liệu cloneElement. Pitfall - dùng cloneElement hiếm khi cần và có thể dẫn tới code mong manh. Mục Alternatives có Passing data through context, là một cách thay thế cho cloneElement.
- id: e6
  loai: nguon
  url: https://react.dev/reference/react/Children
  ghi-chu: Tài liệu Children. Viết rằng thao tác trên children bằng các hàm của Children thường dẫn tới code mong manh; cấu trúc children không chứa output đã render của component con; cách xuất nhiều component (thay vì Children.map) vẫn chạy khi bạn tách thêm component; mục Calling a render prop to customize rendering cho cách truyền dữ liệu từ component cha vào phần con.
- id: e7
  loai: nguon
  url: https://react.dev/learn/passing-props-to-a-component
  ghi-chu: Bài Passing Props to a Component, mục Passing JSX as children. Viết rằng component có prop children giống một chỗ trống mà component cha lấp bằng JSX tùy ý, thường dùng cho khung bố cục.
- id: e8
  loai: nguon
  url: https://react.dev/reference/react/Profiler
  ghi-chu: Tài liệu Profiler. Viết rằng Profiler cho phép đo hiệu năng render của một cây React bằng code.
- id: e9
  loai: chay
  repro: repro/react-29/
- id: e10
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng tạo Context ngay, chọn composition để giảm render và giữ cloneElement là phản xạ hay gặp, chưa có nguồn thống kê. Việc chúng không đúng hoặc không đủ thì đã có nguồn ở e1, e4, e5, e6 và repro e9.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách tổ chức test (tách component thuần nhận prop và component mỏng đọc context). react.dev không nói trực tiếp điều này cho mục đích test.
- id: e12
  loai: nguon
  url: https://react.dev/learn/react-developer-tools
  ghi-chu: Bài React Developer Tools. Viết rằng React DevTools dùng để kiểm tra component, sửa props và state, và tìm vấn đề hiệu năng; sau khi cài extension sẽ thấy hai panel Components và Profiler.
- id: e13
  loai: nguon
  url: https://react.dev/learn/scaling-up-with-reducer-and-context
  ghi-chu: Bài Scaling Up with Reducer and Context. Tạo hai context riêng - TasksContext cung cấp danh sách task, TasksDispatchContext cung cấp hàm dispatch; Recap - «Create two contexts (for state and for dispatch functions).»
- id: e14
  loai: nguon
  url: https://react.dev/reference/react/memo
  ghi-chu: Tài liệu memo. Viết rằng component đã memo vẫn render lại khi context nó dùng đổi, memo chỉ liên quan tới props từ cha; muốn chỉ render lại khi một phần context đổi thì tách component làm hai, đọc context ở phần ngoài và truyền xuống con đã memo qua prop.
:::
