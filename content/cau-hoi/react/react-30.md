---
id: react-30
mang: react
tang: sau
tags: [react, error-boundary, error-handling, monitoring, create-root]
lien-quan: [react-16, react-14, react-29, js-19]
cap-nhat: 2026-12-08
---

:::vi
# Một biểu đồ lỗi làm trắng cả trang quản trị, còn lỗi lưu dữ liệu thì không ai thấy: thiết kế lại cách bắt, báo và phục hồi lỗi
## Tình huống
Giả sử một trang quản trị gồm sidebar, bảng dữ liệu và một biểu đồ. Ứng dụng không có Error Boundary nào.

Đề bài cho thêm: khoảng 2% phiên gặp trang trắng hoàn toàn, nguyên nhân là biểu đồ ném lỗi khi render vì một trường dữ liệu bị `null` {e7}. Đồng thời người dùng báo bấm "Lưu" không có phản hồi gì: lỗi trong `onClick` và lỗi trong một callback `setTimeout` làm mới dữ liệu không hiện trên giao diện và cũng không lên hệ thống giám sát.
## Câu hỏi
Vì sao lỗi của biểu đồ làm mất cả trang, vì sao lỗi trong event handler và `setTimeout` không vào [[Error Boundary]] nào, và bạn thiết kế lại ba việc bắt lỗi, báo lỗi lên giám sát, phục hồi giao diện như thế nào?
## Sơ đồ
Lỗi đi đâu tùy chỗ nó bị ném:

```mermaid
flowchart TD
  T{"Lỗi bị ném ở đâu?"} -->|"Khi render cây con"| B{"Có boundary phía trên?"}
  B -->|"Có"| C["Boundary gần nhất hiện fallback, onCaughtError chạy"]
  B -->|"Không"| U["React gỡ cả cây, onUncaughtError chạy"]
  T -->|"Trong onClick hoặc setTimeout"| W["Không boundary nào bắt, chỉ tới sự kiện error của window"]
  T -->|"Hàm truyền vào startTransition"| C
  T -->|"Trong useEffect hoặc useLayoutEffect"| B
  T -->|"setTimeout đặt trong effect"| W
  W --> F["Sửa: try/catch tại chỗ, hoặc set state rồi ném lại khi render"]
  F --> C
```

Ba mức đặt boundary trên cùng một trang:

```mermaid
flowchart LR
  R["Boundary gốc: lưới an toàn cuối"] --> RT["Boundary theo route: key là route"]
  RT --> S["Boundary sidebar"]
  RT --> TB["Boundary bảng"]
  RT --> CH["Boundary biểu đồ: có nút Thử lại"]
```
## Cách xử lý
**1. Đo.** Trước tiên phải thấy được mọi loại lỗi. Truyền `onCaughtError` và `onUncaughtError` vào `createRoot`: cái đầu được gọi khi một Error Boundary bắt lỗi, cái sau khi lỗi bị ném mà không boundary nào bắt, cả hai nhận `errorInfo` có `componentStack` {e2}. Nếu không truyền, từ React 19 lỗi caught được ghi ra `console.error`, còn lỗi uncaught được báo qua `window.reportError` {e14}. Trong repro, lỗi uncaught mặc định tới sự kiện `error` của `window`, còn lỗi caught thì không {e6}. Ở production, tên component bị minify {e1}: trong repro, component tên `a` có `displayName = 'Chart'` vẫn hiện là `a`, kèm vị trí `file:dòng:cột` {e6}. Vì vậy cần tạo source map khi build, vì source map chứa thông tin ánh xạ code đã biên dịch về code gốc {e13}, rồi tải lên hệ thống giám sát để dịch stack về tên và dòng gốc {e16}. Lỗi không đi qua React (event handler, `setTimeout`) thì phải nghe ở sự kiện `error` của `window` {e9} và sự kiện `unhandledrejection`, được gửi tới global scope khi một Promise không có handler reject bị reject {e8}. Gắn tên route và phiên bản bản build vào mỗi báo cáo: trong các callback trên, đọc route hiện tại (ví dụ `location.pathname`) và một hằng phiên bản được bơm vào lúc build, rồi gửi chúng làm tag của báo cáo để lọc trên hệ thống giám sát {e17}.

**2. Khoanh vùng.** Tách lỗi theo chỗ bị ném:

- Lỗi khi render: mặc định React gỡ giao diện khỏi màn hình khi ứng dụng ném lỗi lúc render {e1}. Đó là trang trắng. Trong repro, không có boundary thì HTML của container còn 0 ký tự và `onUncaughtError` chạy 1 lần {e6}.
- Lỗi trong event handler và code bất đồng bộ như callback `setTimeout`: react.dev liệt kê rõ Error Boundary không bắt các lỗi này {e1}. Trong repro, nút "Lưu" nằm trong boundary mà ném lỗi trong `onClick` vẫn không hiện fallback, cả hai callback của root đều không chạy, lỗi chỉ tới sự kiện `error` của `window` {e6}. Callback `setTimeout` cho kết quả giống hệt {e6}.
- Lỗi trong `useEffect` và `useLayoutEffect`: trong repro, boundary bắt được, hiện fallback và `onCaughtError` chạy 1 lần {e6}. Còn callback `setTimeout` đặt bên trong effect thì không vào boundary, chỉ tới sự kiện `error` của `window` {e6}.

**3. Sửa.**

- **Chia boundary theo mức.** Không cần bọc mọi component, hãy đặt boundary ở chỗ hợp lý để hiện thông báo lỗi; react.dev lấy ví dụ app nhắn tin: một boundary quanh danh sách hội thoại, một quanh từng tin nhắn, nhưng không quanh từng avatar {e1}. Ở đây là một boundary gốc làm lưới an toàn, một boundary theo route, và một boundary cho mỗi widget. Trong repro, biểu đồ lỗi chỉ thay biểu đồ bằng [[Fallback]], bảng và sidebar vẫn còn {e6}. Boundary không bắt lỗi ném trong chính nó {e1}: trong repro, khi fallback của boundary biểu đồ cũng ném lỗi, boundary theo route phía trên hiện fallback, còn nếu không có boundary cha thì cả cây bị gỡ và `onUncaughtError` chạy {e6}. Vì vậy fallback nên đơn giản, không đọc lại dữ liệu đã gây lỗi, và boundary gốc là lưới cuối {e12}.
- **Báo lỗi một chỗ.** Boundary là class có `static getDerivedStateFromError` để hiện fallback, thường đi cùng `componentDidCatch` để gửi báo cáo {e1}. Với React 19, `onCaughtError` của root nhận lỗi mà boundary đã bắt kèm `componentStack` {e2}, nên có thể gửi giám sát tại root thay vì trong từng boundary. Trong repro, [[Component stack]] của lỗi biểu đồ chứa cả `Chart` lẫn `Dashboard` {e6}.
- **Lỗi event và async: quyết định từng loại.** Lỗi dự kiến được (lưu thất bại, mạng chập chờn) thì `try/catch` ngay trong handler, hiện thông báo tại chỗ và tự gửi báo cáo, vì boundary sẽ không thấy nó {e1}. Lỗi mà phần giao diện đó không thể chạy tiếp thì đưa vào boundary: bắt trong handler, gọi `setError(e)`, rồi ở lần render sau `if (error) throw error`. Repro cho thấy cách này làm boundary hiện fallback và `onCaughtError` nhận đúng lỗi {e6}. Thư viện `react-error-boundary` gói sẵn việc này trong `showBoundary` của `useErrorBoundary` {e3}.
- **Thao tác lưu chạy trong Transition.** Nếu hàm truyền vào `startTransition` (lấy từ `useTransition`) ném lỗi hoặc trả về Promise bị reject, boundary bao quanh component gọi `useTransition` sẽ hiện fallback {e4}. Repro xác nhận với hàm async bị reject {e6}.
- **Phục hồi.** Đặt `key={route}` cho boundary theo route: đổi `key` thì React reset state của cả cây con {e5}, nên đổi route là boundary thoát fallback. Thêm nút "Thử lại" trong fallback để reset state lỗi của boundary. `react-error-boundary` có `resetErrorBoundary` cho nút thử lại và `resetKeys`, khi các key này đổi thì boundary đang lỗi được reset {e3}.

**4. Kiểm lại.** Viết test như repro: cho từng widget ném lỗi, kiểm phần còn lại vẫn hiện, `onCaughtError` được gọi đúng một lần, và đổi route thì boundary thoát fallback {e6}. Trên hệ thống giám sát, theo dõi riêng số lỗi caught, uncaught và lỗi từ `window` sau khi phát hành, rồi so tỉ lệ phiên gặp lỗi uncaught với mốc khoảng 2% giả định trong đề {e7}.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa đầu tiên hay gặp là bọc một Error Boundary quanh `<App />` rồi coi như xong {e11}. Nó chặn được trang trắng, nhưng một biểu đồ lỗi vẫn thay cả trang bằng fallback, trong khi react.dev khuyên đặt boundary ở chỗ hợp lý để hiện thông báo lỗi {e1}. Tệ hơn, nó tạo cảm giác lỗi `onClick` và `setTimeout` đã được bắt, trong khi boundary không bắt hai loại này {e1}; repro cho thấy chúng không vào boundary và không chạy callback nào của root {e6}.

Cách sửa thứ hai là thêm boundary theo route mà không đặt `key` và không có nút thử lại. Boundary giữ state lỗi, nên trong repro, sang route khác mà dữ liệu đúng vẫn kẹt ở fallback {e6}. Chỉ khi boundary có `key` theo route thì đổi route mới render lại biểu đồ {e6}.
## Đánh đổi
- **Boundary càng nhỏ, càng nhiều fallback phải thiết kế.** Mỗi boundary là một trạng thái lỗi cần chữ, nút thử lại và cách báo cáo. Không nên bọc boundary cho từng thành phần nhỏ như avatar {e1}. Khi các widget phụ thuộc nhau, như bảng và bộ lọc dùng chung state, thì để chung một boundary, tránh hiện nửa giao diện không dùng được {e15}.
- **Ném lại vào boundary** cho trải nghiệm thống nhất và báo cáo đi qua `onCaughtError` {e6}, nhưng làm mất cả phần giao diện trong boundary. Với lỗi dự kiến được như lưu thất bại, thông báo tại chỗ để người dùng thử lại thường tốt hơn {e11}.
- **Class component.** Hiện chưa có cách viết Error Boundary bằng function component {e1}. Phải viết một class `ErrorBoundary` dùng chung cho cả app, hoặc dùng `react-error-boundary` như react.dev gợi ý, đổi lại là thêm một phụ thuộc {e1}.
- **Báo lỗi ở root hay trong boundary.** Gửi tại `onCaughtError` của root thì một chỗ, nhưng chỉ có `componentStack` {e2}. Gửi trong `componentDidCatch` hay `onError` của từng boundary thì gắn được ngữ cảnh riêng của widget {e3}. Repro cho thấy cùng một lỗi gọi cả `onCaughtError` lẫn `componentDidCatch`, mỗi cái đúng một lần, và `onCaughtError` chạy trước nên không thấy ngữ cảnh mà `componentDidCatch` gắn lên đối tượng lỗi {e6}. Vì vậy chọn đúng một chỗ gửi lỗi caught: cần ngữ cảnh widget thì gửi ở boundary và để `onCaughtError` chỉ ghi log, còn `onUncaughtError` vẫn gửi lỗi không ai bắt {e12}.
## Câu đào sâu
1. **Cùng một lỗi bị báo hai lần lên giám sát, vì sao?** Không phải do `window`: từ React 19, lỗi bị Error Boundary bắt không còn bị ném lại mà được ghi ra `console.error`, còn lỗi không ai bắt được báo qua `window.reportError` {e14}. Repro chạy bản development cho thấy lỗi caught tới sự kiện `error` của `window` 0 lần {e6}. Đếm trùng xảy ra khi gửi ở cả `onCaughtError` lẫn `componentDidCatch`, vì cùng một lỗi gọi cả hai, mỗi cái đúng một lần {e6}. Mục Caveats của `componentDidCatch` trên react.dev vẫn viết lỗi caught nổi lên `window` ở development {e1}, nhưng đó là hành vi trước React 19, khi lỗi lúc render bị bắt rồi ném lại {e14}.
2. **`await fetch()` trong `onClick` bị reject thì sao?** Đó là code bất đồng bộ nên boundary không bắt {e1}. Nếu không ai `catch`, nó tới sự kiện `unhandledrejection` {e8}. Muốn boundary hiện lỗi thì chạy hàm async đó trong `startTransition` của `useTransition` {e4}, hoặc `catch` rồi set state và ném lại khi render {e6}. Lưu ý `startTransition` import thẳng từ `react` thì không được: bản độc lập không gắn với component nào, nên Error Boundary không xử lý được lỗi từ Transition của nó {e4}.
3. **Biểu đồ khởi tạo thư viện vẽ trong `useEffect` và ném lỗi ở đó thì boundary có bắt không? Nếu lỗi nằm trong `setTimeout` đặt bên trong `useEffect` thì sao?** Có bắt: trong repro, lỗi ném trong `useEffect` hay `useLayoutEffect` làm boundary hiện fallback và `onCaughtError` chạy 1 lần {e6}. Callback `setTimeout` thì là code bất đồng bộ nên boundary không bắt {e1}, dù được đặt trong effect; repro cho thấy nó chỉ tới sự kiện `error` của `window` {e6}.
4. **Trên production làm sao biết component nào lỗi, khi `componentStack` chỉ còn tên kiểu `a`, `b`?** Owner Stack không giúp được vì chỉ có ở development, `captureOwnerStack` luôn trả `null` ngoài development {e10}. Production dựa vào `componentStack` trong `errorInfo` {e2}, và ở production tên component bị minify {e1}. Trong repro bản production, dòng đầu của `componentStack` mang tên hàm `a` thay vì `displayName` là `Chart`, và mọi dòng đều kèm vị trí `file:dòng:cột` {e6}. Vị trí đó dịch ngược được nhờ source map, vì source map chứa thông tin ánh xạ code đã biên dịch về code gốc {e13}. Trong quy trình build, bật xuất source map và tải chúng lên hệ thống giám sát cho đúng phiên bản bản build {e16}.
5. **Đổi `key` hay dùng `resetKeys`?** Đổi `key` reset state của cả cây con {e5}, đơn giản nhưng mất mọi state bên trong. `resetKeys` của `react-error-boundary` chỉ reset boundary khi nó đang lỗi và key đổi {e3}, còn `onReset` báo khi boundary được reset để dọn state gây lỗi {e3}.
6. **Lỗi biểu đồ lặp ở nhiều phiên, mỗi phiên lại ném nhiều lần qua nút Thử lại: làm sao không tràn quota giám sát mà vẫn đo được tỉ lệ phiên lỗi?** Gộp trùng ngay ở client: lấy `error.message` cộng dòng đầu của `componentStack` làm khóa, mỗi khóa chỉ gửi một lần trong một phiên, và đặt trần số báo cáo mỗi phiên {e17}. Để tỉ lệ phiên lỗi không bị lệch, tách hai luồng: mỗi phiên gửi nhiều nhất một tín hiệu "phiên này có lỗi uncaught" và không lấy mẫu luồng này, còn chi tiết lỗi thì mới gộp trùng và lấy mẫu {e17}. Để nút Thử lại không ném lặp, dọn dữ liệu hỏng trong cache ở `onReset` trước khi boundary render lại {e3}.
## Trả lời mẫu 60 giây
Biểu đồ ném lỗi khi render mà không có boundary nào, nên React gỡ cả cây và trang trắng {e1}. Còn lỗi trong `onClick` và `setTimeout` thì Error Boundary không bắt, repro cho thấy chúng chỉ tới sự kiện `error` của `window` {e6}. Để đo, tôi truyền `onCaughtError` và `onUncaughtError` vào `createRoot` {e2}, và nghe thêm `error` {e9} cùng `unhandledrejection` {e8} của `window`. Để sửa, tôi đặt boundary ở ba mức: gốc, route và từng widget {e1}. Lỗi lưu dự kiến được thì `try/catch` và thông báo tại chỗ, lỗi làm hỏng phần giao diện thì set state rồi ném lại khi render, hoặc chạy trong `startTransition` để boundary bắt {e4}. Phục hồi bằng `key` theo route và nút thử lại {e5}. Đánh đổi: boundary càng nhỏ thì càng nhiều fallback phải thiết kế {e1}, còn ném lại vào boundary thì mất cả vùng giao diện đó, nên lỗi dự kiến được giữ thông báo tại chỗ {e11}.
:::

:::en
# One broken chart blanks the whole admin page, while save errors go unseen: redesigning how errors are caught, reported and recovered
## Scenario
Suppose an admin page has a sidebar, a data table and a chart. The app has no Error Boundary at all.

The brief adds: about 2% of sessions hit a completely blank page, caused by the chart throwing during render because a data field is `null` {e7}. At the same time, users report that clicking "Save" gives no feedback at all: errors in `onClick` and in a `setTimeout` callback that refreshes data do not show up in the UI and never reach the monitoring system.
## Question
Why does the chart's error take down the whole page, why do errors in event handlers and `setTimeout` not reach any [[Error Boundary]], and how do you redesign the three jobs of catching errors, reporting them to monitoring, and recovering the UI?
## Diagram
Where an error goes depends on where it is thrown:

```mermaid
flowchart TD
  T{"Where is the error thrown?"} -->|"While rendering the subtree"| B{"Is there a boundary above?"}
  B -->|"Yes"| C["Nearest boundary shows its fallback, onCaughtError runs"]
  B -->|"No"| U["React removes the whole tree, onUncaughtError runs"]
  T -->|"In onClick or setTimeout"| W["No boundary catches it, it only reaches the window error event"]
  T -->|"Function passed to startTransition"| C
  T -->|"In useEffect or useLayoutEffect"| B
  T -->|"setTimeout set inside an effect"| W
  W --> F["Fix: try/catch in place, or set state and rethrow during render"]
  F --> C
```

Three levels of boundaries on the same page:

```mermaid
flowchart LR
  R["Root boundary: last safety net"] --> RT["Route boundary: key is the route"]
  RT --> S["Sidebar boundary"]
  RT --> TB["Table boundary"]
  RT --> CH["Chart boundary: has a Try again button"]
```
## How to approach it
**1. Measure.** First you have to see every kind of error. Pass `onCaughtError` and `onUncaughtError` to `createRoot`: the first is called when an Error Boundary catches an error, the second when an error is thrown and not caught by any boundary, and both receive an `errorInfo` with the `componentStack` {e2}. If you pass neither, since React 19 caught errors are reported to `console.error` and uncaught errors are reported to `window.reportError` {e14}. In the repro, an uncaught error reaches the `window` `error` event by default, while a caught error does not {e6}. In production, component names are minified {e1}: in the repro, a component named `a` with `displayName = 'Chart'` still shows up as `a`, with a `file:line:column` location {e6}. So generate source maps at build time, because a source map holds the information about how the compiled code maps to the original code {e13}, and upload them to the monitoring system so it can translate the stack back to the original names and lines {e16}. Errors that do not go through React (event handlers, `setTimeout`) must be listened for on the `window` `error` event {e9} and on the `unhandledrejection` event, which is sent to the global scope when a Promise with no rejection handler is rejected {e8}. Attach the route name and the build version to every report: inside the callbacks above, read the current route (for example `location.pathname`) and a version constant injected at build time, and send them as tags on the report so you can filter in the monitoring system {e17}.

**2. Narrow it down.** Split the errors by where they are thrown:

- Render errors: by default React removes the UI from the screen when the app throws during rendering {e1}. That is the blank page. In the repro, with no boundary the container's HTML drops to 0 characters and `onUncaughtError` runs once {e6}.
- Errors in event handlers and asynchronous code such as a `setTimeout` callback: react.dev explicitly lists these as errors that Error Boundaries do not catch {e1}. In the repro, a "Save" button inside a boundary that throws in `onClick` still shows no fallback, neither root callback runs, and the error only reaches the `window` `error` event {e6}. A `setTimeout` callback gives exactly the same result {e6}.
- Errors in `useEffect` and `useLayoutEffect`: in the repro, the boundary catches them, shows its fallback and `onCaughtError` runs once {e6}. A `setTimeout` callback set inside an effect, however, does not reach the boundary and only reaches the `window` `error` event {e6}.

**3. Fix.**

- **Split boundaries by level.** You don't need to wrap every component; place boundaries where it makes sense to show an error message, and react.dev's example is a messaging app: one boundary around the conversation list, one around each message, but not around every avatar {e1}. Here that means a root boundary as a safety net, one boundary per route, and one per widget. In the repro, a broken chart replaces only the chart with a [[Fallback]], and the table and sidebar stay {e6}. A boundary does not catch errors thrown in itself {e1}: in the repro, when the chart boundary's fallback also throws, the route boundary above it shows its fallback, and with no parent boundary the whole tree is removed and `onUncaughtError` runs {e6}. So keep fallbacks simple, do not read the data that caused the error again, and treat the root boundary as the last net {e12}.
- **Report in one place.** A boundary is a class with `static getDerivedStateFromError` to show the fallback, usually paired with `componentDidCatch` to send the report {e1}. In React 19, the root's `onCaughtError` receives errors already caught by a boundary together with the `componentStack` {e2}, so you can send to monitoring at the root instead of in each boundary. In the repro, the [[Component stack]] of the chart error contains both `Chart` and `Dashboard` {e6}.
- **Event and async errors: decide per type.** Expected errors (a failed save, a flaky network) are handled with `try/catch` right in the handler, with an inline message and a manual report, because the boundary will never see them {e1}. For errors after which that part of the UI cannot continue, push them into the boundary: catch in the handler, call `setError(e)`, and on the next render `if (error) throw error`. The repro shows this makes the boundary show its fallback and `onCaughtError` receive the right error {e6}. The `react-error-boundary` library packages this as `showBoundary` from `useErrorBoundary` {e3}.
- **Run the save inside a Transition.** If the function passed to `startTransition` (from `useTransition`) throws or returns a rejected Promise, the boundary around the component calling `useTransition` shows its fallback {e4}. The repro confirms this with a rejected async function {e6}.
- **Recover.** Give the route boundary `key={route}`: changing the `key` makes React reset the state of the whole subtree {e5}, so a route change takes the boundary out of its fallback. Add a "Try again" button in the fallback that resets the boundary's error state. `react-error-boundary` has `resetErrorBoundary` for the retry button and `resetKeys`, which reset a triggered boundary when those keys change {e3}.

**4. Verify.** Write tests like the repro: make each widget throw, check that the rest still shows, that `onCaughtError` is called exactly once, and that a route change takes the boundary out of its fallback {e6}. In monitoring, track caught, uncaught and `window` errors separately after the release, then compare the share of sessions with an uncaught error against the assumed baseline of about 2% from the brief {e7}.
## Trap: the obvious fix that is wrong
The first common fix is to wrap one Error Boundary around `<App />` and call it done {e11}. It stops the blank page, but one broken chart still replaces the whole page with a fallback, while react.dev advises placing boundaries where it makes sense to show an error message {e1}. Worse, it gives the impression that `onClick` and `setTimeout` errors are now caught, when boundaries do not catch these two kinds {e1}; the repro shows they do not reach the boundary and do not run any root callback {e6}.

The second fix is to add route boundaries without a `key` and without a retry button. The boundary keeps its error state, so in the repro, moving to another route with valid data stays stuck on the fallback {e6}. Only when the boundary is keyed by route does a route change render the chart again {e6}.
## Trade-offs
- **The smaller the boundaries, the more fallbacks to design.** Each boundary is an error state that needs copy, a retry button and a reporting path. Do not wrap a boundary around every small piece such as an avatar {e1}. When widgets depend on each other, such as a table and a filter that share state, keep them under one boundary to avoid showing half a UI that cannot be used {e15}.
- **Rethrowing into a boundary** gives a consistent experience and sends the report through `onCaughtError` {e6}, but it takes down the whole UI inside that boundary. For expected errors such as a failed save, an inline message that lets the user retry is usually better {e11}.
- **Class components.** There is currently no way to write an Error Boundary as a function component {e1}. You either write one shared `ErrorBoundary` class for the whole app, or use `react-error-boundary` as react.dev suggests, at the cost of one more dependency {e1}.
- **Report at the root or in the boundary.** Sending from the root's `onCaughtError` is one place, but you only get the `componentStack` {e2}. Sending from each boundary's `componentDidCatch` or `onError` lets you attach widget-specific context {e3}. The repro shows the same error calls both `onCaughtError` and `componentDidCatch` exactly once each, and `onCaughtError` runs first, so it does not see context that `componentDidCatch` attaches to the error object {e6}. So pick exactly one place to send caught errors: if you need widget context, send from the boundary and let `onCaughtError` only log, while `onUncaughtError` still sends errors nobody caught {e12}.
## Follow-up questions
1. **Why is the same error reported twice to monitoring?** It is not because of `window`: since React 19, errors caught by an Error Boundary are no longer rethrown but reported to `console.error`, and errors nobody caught are reported to `window.reportError` {e14}. The repro, running the development build, shows a caught error reaching the `window` `error` event 0 times {e6}. The double count happens when you send from both `onCaughtError` and `componentDidCatch`, because the same error calls both, exactly once each {e6}. The `componentDidCatch` Caveats on react.dev still say caught errors bubble up to `window` in development {e1}, but that is the behaviour before React 19, when render errors were caught and rethrown {e14}.
2. **What if `await fetch()` inside `onClick` rejects?** That is asynchronous code, so the boundary does not catch it {e1}. If nobody `catch`es it, it reaches the `unhandledrejection` event {e8}. To show it in a boundary, run that async function inside `startTransition` from `useTransition` {e4}, or `catch` it, set state and rethrow during render {e6}. Note that `startTransition` imported directly from `react` does not work: the standalone function is not tied to a component, so an Error Boundary cannot handle errors from its Transition {e4}.
3. **The chart initialises its drawing library in `useEffect` and throws there: does the boundary catch it? What if the error is in a `setTimeout` set inside `useEffect`?** It does: in the repro, an error thrown in `useEffect` or `useLayoutEffect` makes the boundary show its fallback and `onCaughtError` runs once {e6}. A `setTimeout` callback is asynchronous code, so the boundary does not catch it {e1}, even when it is set inside an effect; the repro shows it only reaches the `window` `error` event {e6}.
4. **In production, how do you know which component broke when the `componentStack` only has names like `a`, `b`?** Owner Stacks do not help because they are only available in development, and `captureOwnerStack` always returns `null` outside development {e10}. Production relies on the `componentStack` in `errorInfo` {e2}, and in production component names are minified {e1}. In the repro's production build, the first line of the `componentStack` carries the function name `a` instead of the `displayName` `Chart`, and every line has a `file:line:column` location {e6}. That location can be translated back with a source map, because a source map holds the information about how the compiled code maps to the original code {e13}. In the build pipeline, turn on source map output and upload the maps to the monitoring system for the matching build version {e16}.
5. **Change the `key` or use `resetKeys`?** Changing the `key` resets the state of the whole subtree {e5}, which is simple but drops all state inside. `react-error-boundary`'s `resetKeys` resets the boundary only when it has failed and a key changes {e3}, and `onReset` tells you when the boundary is reset so you can clear the state that caused the error {e3}.
6. **The chart error repeats across many sessions, and each session can throw many times through the Try again button: how do you avoid blowing the monitoring quota while still measuring the share of sessions with errors?** Deduplicate on the client: use `error.message` plus the first line of the `componentStack` as a key, send each key only once per session, and cap the number of reports per session {e17}. To keep the session error rate unbiased, split two streams: each session sends at most one "this session had an uncaught error" signal and that stream is never sampled, while only the error details are deduplicated and sampled {e17}. To stop the Try again button from throwing in a loop, clear the broken data from the cache in `onReset` before the boundary renders again {e3}.
## 60-second model answer
The chart throws during render with no boundary above it, so React removes the whole tree and the page goes blank {e1}. Errors in `onClick` and `setTimeout` bypass Error Boundaries, and the repro shows they only reach the `window` `error` event {e6}. To measure, I pass `onCaughtError` and `onUncaughtError` to `createRoot` {e2}, and also listen for `error` {e9} and `unhandledrejection` {e8} on `window`. To fix it, I place boundaries at three levels: root, route and each widget {e1}. Expected save errors get `try/catch` and an inline message; errors that break that part of the UI get set into state and rethrown during render, or run inside `startTransition` so the boundary catches them {e4}. I recover with a route `key` and a retry button {e5}. Trade-off: smaller boundaries mean more fallbacks to design {e1}, and rethrowing into a boundary takes down that whole area, so expected errors stay inline {e11}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/Component
  ghi-chu: "Tài liệu Component, mục Catching rendering errors with an Error Boundary. Viết rằng mặc định khi ứng dụng ném lỗi lúc render thì React gỡ giao diện khỏi màn hình; Error boundaries do not catch errors for Event handlers, Server side rendering, lỗi trong chính boundary, Asynchronous code (setTimeout, requestAnimationFrame) trừ startTransition của useTransition; cần static getDerivedStateFromError để hiện thông báo lỗi, thường dùng cùng componentDidCatch để gửi báo cáo; không cần bọc mọi component, ví dụ app nhắn tin đặt boundary quanh danh sách hội thoại và từng tin nhắn nhưng không quanh từng avatar; hiện chưa có cách viết Error Boundary bằng function component, có thể dùng react-error-boundary. Mục componentDidCatch Caveats vẫn viết: In development, the errors will bubble up to window; đó là hành vi trước React 19, xem e14."
- id: e2
  loai: nguon
  url: https://react.dev/reference/react-dom/client/createRoot
  ghi-chu: "Tài liệu createRoot. onCaughtError: Callback called when React catches an error in an Error Boundary. onUncaughtError: Callback called when an error is thrown and not caught by an Error Boundary. Cả hai nhận errorInfo chứa componentStack. Mặc định React ghi mọi lỗi ra console, muốn tự báo lỗi thì truyền các tùy chọn này."
- id: e3
  loai: nguon
  url: https://github.com/bvaughn/react-error-boundary
  ghi-chu: "README của react-error-boundary. resetKeys: When changed, these keys will reset a triggered error boundary. onReset được gọi khi boundary được reset để React thử render lại; fallbackRender nhận resetErrorBoundary; onError nhận lỗi và component stack; useErrorBoundary trả về showBoundary để đưa lỗi vào boundary gần nhất, dùng cho lỗi event handler và async."
- id: e4
  loai: nguon
  url: https://react.dev/reference/react/useTransition
  ghi-chu: "Tài liệu useTransition, mục Displaying an error to users with an error boundary: hàm truyền vào startTransition ném lỗi hoặc trả về Promise bị reject thì fallback của error boundary bao quanh component gọi useTransition được hiện. Mục Troubleshooting: startTransition độc lập không gắn với component nên Error Boundary không xử lý được lỗi từ Transition của nó."
- id: e5
  loai: nguon
  url: https://react.dev/learn/preserving-and-resetting-state
  ghi-chu: "Bài Preserving and Resetting State. Trích: You can force a subtree to reset its state by giving it a different key."
- id: e6
  loai: chay
  repro: repro/react-30/
- id: e7
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e8
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Window/unhandledrejection_event
  ghi-chu: "MDN. Trích: The unhandledrejection event is sent to the global scope of a script when a JavaScript Promise that has no rejection handler is rejected."
- id: e9
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Window/error_event
  ghi-chu: "MDN. Sự kiện error được bắn trên Window khi một script có lỗi lúc chạy."
- id: e10
  loai: nguon
  url: https://react.dev/reference/react/captureOwnerStack
  ghi-chu: "Tài liệu captureOwnerStack. Trích: Owner Stacks are only available in development. captureOwnerStack will always return null outside of development."
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng bọc một boundary ở gốc là phản xạ hay gặp, và thông báo tại chỗ thường tốt hơn cho lỗi dự kiến được; chưa có nguồn thống kê. Việc boundary gốc không bắt lỗi event và async đã có nguồn e1 và repro e6.
- id: e12
  loai: chua-kiem
  ghi-chu: Khuyến nghị thiết kế rút từ repro e6 (fallback hỏng thì lỗi lan lên boundary cha; cùng một lỗi tới cả onCaughtError lẫn componentDidCatch, onCaughtError chạy trước), không phải câu chữ của tài liệu chính thức. Cách chọn một chỗ gửi và giữ fallback đơn giản là nhận định kinh nghiệm.
- id: e13
  loai: nguon
  url: https://web.dev/articles/source-maps
  ghi-chu: "web.dev, What are source maps. Trích: these source map files contain essential information about how the compiled code maps to the original code."
- id: e14
  loai: nguon
  url: https://react.dev/blog/2024/04/25/react-19-upgrade-guide#errors-in-render-are-not-re-thrown
  ghi-chu: "Hướng dẫn nâng cấp React 19, mục Errors in render are not re-thrown. Trích: In previous versions of React, errors thrown during render were caught and rethrown. … Uncaught Errors: Errors that are not caught by an Error Boundary are reported to window.reportError. Caught Errors: Errors that are caught by an Error Boundary are reported to console.error."
- id: e15
  loai: chua-kiem
  ghi-chu: Nhận định thiết kế, chưa có nguồn chính thức. react.dev chỉ khuyên đặt boundary ở chỗ hợp lý để hiện thông báo lỗi (e1), không nêu tiêu chí gộp các widget phụ thuộc nhau vào một boundary.
- id: e16
  loai: chua-kiem
  ghi-chu: Thực hành chung của các dịch vụ giám sát lỗi; cách tải source map và ghép với phiên bản bản build phụ thuộc từng dịch vụ, nên không dẫn tài liệu của một dịch vụ cụ thể. Việc source map ánh xạ code đã biên dịch về code gốc có nguồn e13.
- id: e17
  loai: chua-kiem
  ghi-chu: Thực hành chung khi gửi báo cáo lỗi (gắn route và phiên bản build làm tag, gộp trùng theo khóa lỗi, trần báo cáo mỗi phiên, tách luồng tín hiệu phiên không lấy mẫu khỏi luồng chi tiết có lấy mẫu). Đây là nhận định thiết kế; API gắn tag, gộp trùng và lấy mẫu phụ thuộc từng dịch vụ giám sát nên không dẫn tài liệu của một dịch vụ cụ thể.
:::
