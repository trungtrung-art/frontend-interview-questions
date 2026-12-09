---
id: react-18
mang: react
tang: sau
tags: [react, ssr, hydration, suppress-hydration-warning, suspense]
lien-quan: [react-19]
cap-nhat: 2026-12-07
---

:::vi
# Bật SSR xong, console báo hydration mismatch ở dòng giờ cập nhật và ở khối chỉ có khi có window
## Tình huống
Giả sử trang bảng điều khiển vừa chuyển sang server rendering rồi [[Hydration]] bằng `hydrateRoot`. Đầu trang có dòng "Cập nhật lúc HH:mm" định dạng bằng `new Intl.DateTimeFormat('vi-VN', …)` không truyền `timeZone`. Cột bên có widget "Chế độ tối" viết theo kiểu `typeof window !== 'undefined' ? <Widget /> : null`. Server chạy ở múi giờ UTC, người dùng ở Việt Nam (UTC+7), nên mốc 07:05 UTC hiện là `07:05` trong HTML server và `14:05` ở trình duyệt {e10}.

Console của bản development báo `Hydration failed because the server rendered text didn't match the client`, còn ở production không ai nhìn được console trên máy người dùng, chỉ có đội vận hành báo trang "giật" một nhịp sau khi tải. Một bạn trong team đề xuất thêm `suppressHydrationWarning` vào `<body>` cho "hết lỗi" {e10}.
## Câu hỏi
Bạn tìm ra chỗ server và client lệch nhau thế nào, chọn cách sửa nào cho từng chỗ (dòng giờ, widget chỉ có ở trình duyệt), và vì sao không được che lỗi bằng `suppressHydrationWarning` đặt bừa?
## Sơ đồ
`hydrateRoot` cần lượt render đầu ở client giống hệt HTML server {e1}. Khi lệch, React dựng lại cây đó ở client {e6}. Repro đo được: không có `<Suspense>` thì node `<main>` không hề lệch vẫn bị thay, tức cả root bị dựng lại {e2}:

```mermaid
sequenceDiagram
  participant S as Server (UTC, không có window)
  participant B as Trình duyệt (UTC+7)
  participant R as React hydrateRoot
  S->>B: "HTML: Cập nhật lúc 07:05, không có widget"
  B->>R: "tải JS, bắt đầu hydrate"
  R->>R: "render lần đầu ở client: 14:05, có widget"
  R-->>R: "lệch chữ: Hydration failed (production: lỗi #418)"
  R->>B: "vứt DOM của root, dựng lại ở client"
  R->>B: "gọi onRecoverableError"
```

Cây quyết định cho từng chỗ lệch {e2}:

```mermaid
flowchart TD
  A["Chỗ lệch giữa server và client"] --> B{"Server tạo được đúng kết quả không?"}
  B -->|"Có: ghi rõ timeZone, locale, gửi snapshot"| C["Sửa dữ liệu: mọi lượt đều khớp"]
  B -->|"Không"| D{"Nội dung chỉ có nghĩa ở trình duyệt?"}
  D -->|"Có: window, matchMedia, localStorage"| E["use(browser()) trong Suspense"]
  D -->|"Không, cần hiện bản server trước"| F["Render hai lượt"]
  F --> G{"Một phần tử, bản server chấp nhận được?"}
  G -->|"Có"| H["suppressHydrationWarning tại đúng phần tử đó"]
```
## Cách xử lý
**1. Đo: thấy được lỗi ở cả hai môi trường.** Ở development, React 19 in một thông điệp kèm diff giữa server và client, và liệt kê các nguyên nhân hay gặp: nhánh `typeof window`, giá trị đổi mỗi lần gọi như `Date.now()`, định dạng ngày theo locale của người dùng không khớp server, dữ liệu thay đổi mà không gửi snapshot kèm HTML, lồng thẻ HTML sai, và extension trình duyệt sửa HTML trước khi React tải {e6}. Ở production, mặc định React chỉ log lỗi ra console {e1}, tức là trên máy người dùng, nên gắn `onRecoverableError` vào `hydrateRoot` để gửi lỗi về hệ thống giám sát {e1}. Repro cho thấy ở production lỗi vẫn xảy ra, root vẫn bị dựng lại, chỉ có thông điệp rút gọn thành `Minified React error #418` {e2}. Muốn so tay, lấy HTML server bằng View Source hoặc `curl` rồi so với DOM sau hydrate.

**2. Khoanh vùng: tìm nguồn lệch thật.** Dòng giờ lệch vì `Intl.DateTimeFormat` không có `timeZone` dùng múi giờ của runtime, và không có `locales` thì dùng locale mặc định của runtime {e9}. Server và trình duyệt là hai runtime khác nhau. Widget lệch vì nhánh `typeof window` trả kết quả khác ở server, và react.dev xếp nó vào nhóm nguyên nhân phổ biến nhất, cùng với gọi API chỉ có ở trình duyệt như `window.matchMedia` trong lúc render {e1}. Lưu ý repro: khi có hai chỗ lệch, React chỉ báo một lỗi rồi dựng lại cả root, nên sửa xong dòng giờ thì lỗi của widget mới lộ ra {e2}. Lỗi chỉ thấy ở vài người dùng thì nghi extension: React 19 bỏ qua thẻ lạ trong `<head>` và `<body>` {e6}, nhưng repro cho thấy phần tử do extension chèn vào **bên trong** root vẫn gây lỗi và bị xóa khi dựng lại {e2}.

Ở production, khoanh vùng bằng tham số thứ hai của `onRecoverableError`: React gọi hàm này với lỗi và một object `errorInfo` chứa `componentStack` {e1}. Gửi `componentStack` kèm lỗi về hệ thống giám sát rồi nhóm lỗi theo stack. Repro: ở bản production, `componentStack` của lỗi dòng giờ bắt đầu bằng `p < GioTheoRuntime`, chỉ đúng component lệch, và thông điệp #418 kèm link `react.dev/errors/418` để đọc bản đầy đủ {e2}. Với bundle đã minify, dịch stack về tên gốc bằng [[Source map]], tệp ánh xạ code đã minify về dạng gốc {e12}.

**3. Sửa: mỗi nguồn lệch một cách.**

- **Dòng giờ: làm cho server tạo được đúng kết quả.** Truyền `timeZone` và `locales` rõ ràng (ví dụ giờ Việt Nam kèm nhãn) thì server và client cho cùng một chuỗi {e9}. Repro biến thể này hydrate 0 lỗi và component chỉ render 1 lần {e2}. Nếu bắt buộc hiện theo múi giờ của từng máy, dùng [[Two-pass rendering]]: lượt hydrate render đúng như server, rồi render lại với giá trị của client {e1}. Có thể làm bằng state `isClient` bật trong Effect như react.dev {e1}, hoặc bằng `useSyncExternalStore` với `getServerSnapshot`, vốn chỉ được dùng khi server render và khi hydrate {e7}. Repro: 0 lỗi, giữ nguyên DOM, dòng giờ render 2 lần {e2}.
- **Widget: tuyên bố rõ là chỉ render ở trình duyệt.** React 19.3 thêm `browser()` cho đúng việc này {e5}. Component gọi `use(browser())` sẽ suspend khi server render, HTML chứa fallback của [[Suspense boundary]] gần nhất, còn ở trình duyệt thì render bình thường {e4}. Bắt buộc phải có `<Suspense>` bao ngoài, thiếu thì server render lỗi {e4}. Repro: HTML server chứa fallback "Đang tải…", widget hiện sau hydrate, 0 lỗi {e2}.
- **Đặt `<Suspense>` để giới hạn thiệt hại.** Repro cho thấy bọc vùng hay lệch trong `<Suspense>` thì node `<main>` bên ngoài được giữ, chỉ phần trong boundary bị dựng lại {e2}. Đây là lưới an toàn, không phải cách sửa, vì lỗi vẫn được báo {e2}.

**4. Kiểm lại.** Chạy lại trang với `onRecoverableError` đang ghi log: phải không còn lỗi nào {e1}. Repro tự kiểm cả bản development lẫn production: biến thể múi giờ ghi rõ cộng `use(browser())` cho 0 lỗi và giữ nguyên node `<main>` từ HTML server {e2}. Theo dõi số lỗi hydrate trên hệ thống giám sát sau khi phát hành, vì extension của người dùng vẫn có thể gây lỗi mà code không đổi {e11}.
## Bẫy: cách sửa hiển nhiên mà sai
**Thêm `suppressHydrationWarning` để "hết lỗi".** Thuộc tính này chỉ có tác dụng một cấp, là lối thoát hiểm và react.dev dặn đừng lạm dụng {e3}. Repro chỉ ra hai cái sai {e2}:

- Đặt ở phần tử cha (như `<body>` hay `<header>`) thì không che được phần tử con: biến thể `suppress-o-header` vẫn 1 lỗi và vẫn dựng lại cả root, biến thể đặt ở `<section>` bọc widget cũng vẫn lỗi {e2}.
- Đặt đúng ở `<p>` chứa giờ thì hết lỗi, nhưng React không vá chữ lệch {e1}. Repro: sau hydrate trang vẫn hiện `07:05` giờ UTC cho người dùng Việt Nam, ở cả development và production {e2}. Lỗi biến mất khỏi console nhưng dữ liệu hiển thị vẫn sai.

**Đổi `typeof window` thành kiểm tra khác trong lúc render** (ví dụ `window.matchMedia` bọc `try`) cũng chỉ đổi một nguyên nhân phổ biến sang nguyên nhân phổ biến khác trong danh sách của react.dev {e1}. Gốc vấn đề là lượt render đầu ở client khác HTML server, chứ không phải cách viết phép kiểm.
## Đánh đổi
- **Render hai lượt tốn thêm.** Hydrate chậm hơn vì component render hai lần, và trên mạng chậm JS có thể tải muộn hơn HTML nhiều nên nội dung đổi ngay sau hydrate trông giật {e1}. Chỉ dùng khi bản server là thứ chấp nhận được để hiện trước.
- **`use(browser())` làm HTML server mất nội dung đó.** Người dùng thấy fallback cho tới khi hydrate {e4}. Không hợp với nội dung cần cho SEO hay cần hiện ngay. Nó cũng chỉ có từ React 19.3 {e5}. Trước đó, có thể ném lỗi khi chạy ở server bên trong `<Suspense>` để server gửi fallback và client render lại {e8}.
- **Múi giờ cố định đúng cho mọi người nhưng không "địa phương".** Hợp với ứng dụng mà dữ liệu thuộc về một múi giờ (giờ cửa hàng, giờ sàn) {e11}. Nếu cần giờ địa phương mà server biết được múi giờ (lưu trong hồ sơ người dùng), gửi kèm HTML như một snapshot thì vẫn khớp {e7}.
- **Khi nào `suppressHydrationWarning` là đúng.** Một phần tử duy nhất mà giá trị không thể khớp, như timestamp {e1}, và hiện bản server tới lần render sau là chấp nhận được, vì React không vá chữ {e1}.
## Câu đào sâu
- **Vì sao lệch một dòng chữ mà cả trang bị ảnh hưởng?** React dựng lại cây bị lệch ở client {e6}. Repro: không có `<Suspense>` thì cả root bị thay, có `<Suspense>` thì chỉ phần trong boundary {e2}. react.dev nói tốt nhất là chậm đi, tệ nhất là event handler bị gắn nhầm phần tử {e1}.
- **Thuộc tính lệch (ví dụ `className` theo theme) thì sao?** Development có cảnh báo, nhưng không có gì bảo đảm thuộc tính lệch được vá, vì kiểm toàn bộ markup quá tốn {e1}. Tức là có thể sai lặng lẽ ở production, nên sửa nguồn lệch chứ đừng trông vào React vá hộ.
- **Theme đọc từ localStorage rồi đổi class trên `<html>`: làm sao không nháy theme sáng mà cũng không lệch hydrate?** `use(browser())` hay render hai lượt đều để người dùng thấy bản server (fallback hoặc theme mặc định) cho tới khi hydrate {e4}, mà JS có thể tải muộn hơn HTML nhiều {e1}. Thay vào đó, đặt một script nội tuyến trong `<head>` đọc theme và gán class cho `<html>`: script nội tuyến không có `type="module"` chạy ngay, trước khi trình duyệt parse tiếp trang {e13}, nên `<body>` hiện ra đã đúng theme. Class này khác `className` React render nên là thuộc tính lệch, và không có gì bảo đảm React vá thuộc tính lệch {e1}. Repro: class `dark` do script đặt được giữ sau hydrate, 0 lỗi, chỉ có 1 cảnh báo thuộc tính lệch ở development {e2}. Thêm `suppressHydrationWarning` vào đúng `<html>` để React không cảnh báo lệch thuộc tính của chính phần tử đó {e3}, repro: 0 `console.error` {e2}.
- **`suppressHydrationWarning` trên `<html>` có che luôn lỗi ở phần tử con không?** Không, nó chỉ có tác dụng một cấp {e3}. Repro: biến thể `suppress-o-header` đặt ở cha vẫn để lỗi của `<p>` con được báo và vẫn dựng lại cả root {e2}.
- **Giám sát production chỉ nhận `Minified React error #418` từ hàng nghìn phiên, làm sao biết component nào lệch?** Đọc `componentStack` trong `errorInfo`, tham số thứ hai của `onRecoverableError` {e1}. Repro: bản production vẫn cho stack `p < GioTheoRuntime < header < div < Khung` {e2}. Bundle đã minify thì dịch stack bằng [[Source map]] {e12}. Thông điệp đầy đủ của #418 đọc ở link `react.dev/errors/418` mà thông điệp rút gọn kèm sẵn {e2}.
- **Lỗi do extension thì xử lý sao?** React 19 bỏ qua thẻ lạ trong `<head>` và `<body>`, và khi phải dựng lại cả document thì giữ stylesheet do extension chèn {e6}. Repro xác nhận thẻ lạ ở cuối `<body>` không gây lỗi, nhưng phần tử chèn vào trong root thì có {e2}. Không sửa được extension, nên nhóm lỗi theo trình duyệt và thử lại trong cửa sổ không extension trước khi kết luận là bug của mình {e11}.
- **`useSyncExternalStore` liên quan gì đến hydration?** `getServerSnapshot` được dùng khi server render và khi hydrate, phải giống nhau ở server và client, và thường được serialize gửi kèm HTML {e7}. Thiếu nó thì render ở server sẽ ném lỗi {e7}.
- **Ở production, làm sao biết người dùng gặp lỗi?** Mặc định React log mọi lỗi ra console {e1}, mà console đó nằm trên máy người dùng. Gắn `onRecoverableError` vào `hydrateRoot` để gửi về hệ thống giám sát, vì React gọi nó mỗi khi tự phục hồi sau lỗi {e1}. Repro cho thấy bản production vẫn gọi hàm này với lỗi #418 {e2}.
## Trả lời mẫu 60 giây
`hydrateRoot` cần lượt render đầu ở client giống hệt HTML server, và lệch thì React dựng lại cây đó ở client {e1} {e6}. Tôi bắt lỗi bằng diff trong console development và `onRecoverableError` ở production, vì bản production vẫn dựng lại cả root và vẫn gọi hàm này {e2}. Dòng giờ lệch vì `Intl.DateTimeFormat` không có `timeZone` dùng múi giờ của runtime {e9}, nên tôi ghi rõ múi giờ, hoặc render hai lượt nếu cần giờ địa phương {e1}. Widget chỉ có ở trình duyệt thì dùng `use(browser())` trong `<Suspense>`, server gửi fallback {e4}. Đánh đổi là render hai lượt làm hydrate chậm hơn và fallback làm HTML mất nội dung đó {e1}. Bẫy là `suppressHydrationWarning`: nó chỉ che một cấp và không vá chữ, nên trang vẫn hiện giờ UTC {e2}.
:::

:::en
# After turning on SSR, the console reports a hydration mismatch in the last-updated time and in a window-only block
## Scenario
Suppose a dashboard page has just moved to server rendering and then [[Hydration]] with `hydrateRoot`. The header shows "Updated at HH:mm", formatted with `new Intl.DateTimeFormat('vi-VN', …)` without a `timeZone`. The sidebar has a "Dark mode" widget written as `typeof window !== 'undefined' ? <Widget /> : null`. The server runs in UTC and users are in Vietnam (UTC+7), so the instant 07:05 UTC shows as `07:05` in the server HTML and `14:05` in the browser {e10}.

The development console reports `Hydration failed because the server rendered text didn't match the client`, while in production nobody can see the console on users' machines; only the ops team reports the page "jumps" for a beat after loading. A teammate suggests adding `suppressHydrationWarning` to `<body>` to "make the error go away" {e10}.
## Question
How do you find where the server and the client diverge, which fix do you choose for each spot (the time, the browser-only widget), and why must you not hide the error with a carelessly placed `suppressHydrationWarning`?
## Diagram
`hydrateRoot` expects the first client render to be identical to the server HTML {e1}. When it differs, React regenerates that tree on the client {e6}. The repro measures it: without `<Suspense>`, the `<main>` node, which does not differ at all, is still replaced, meaning the whole root is rebuilt {e2}:

```mermaid
sequenceDiagram
  participant S as Server (UTC, no window)
  participant B as Browser (UTC+7)
  participant R as React hydrateRoot
  S->>B: "HTML: Updated at 07:05, no widget"
  B->>R: "JS loads, hydration starts"
  R->>R: "first client render: 14:05, with widget"
  R-->>R: "text mismatch: Hydration failed (production: error #418)"
  R->>B: "discard the root's DOM, rebuild on the client"
  R->>B: "call onRecoverableError"
```

Decision tree for each mismatch {e2}:

```mermaid
flowchart TD
  A["A server/client mismatch"] --> B{"Can the server produce the exact result?"}
  B -->|"Yes: explicit timeZone, locale, send a snapshot"| C["Fix the data: every pass matches"]
  B -->|"No"| D{"Is the content only meaningful in the browser?"}
  D -->|"Yes: window, matchMedia, localStorage"| E["use(browser()) inside Suspense"]
  D -->|"No, the server version must show first"| F["Two-pass rendering"]
  F --> G{"A single element, server version acceptable?"}
  G -->|"Yes"| H["suppressHydrationWarning on exactly that element"]
```
## How to approach it
**1. Measure: see the error in both environments.** In development, React 19 logs one message with a diff between server and client and lists the common causes: a `typeof window` branch, values that change on every call such as `Date.now()`, date formatting in a user's locale that doesn't match the server, changing data without a snapshot sent along with the HTML, invalid HTML tag nesting, and a browser extension that messes with the HTML before React loads {e6}. In production, React by default only logs errors to the console {e1}, which is on the user's machine, so attach `onRecoverableError` to `hydrateRoot` and send errors to your monitoring system {e1}. The repro shows that in production the error still happens and the root is still rebuilt; only the message is shortened to `Minified React error #418` {e2}. To compare by hand, get the server HTML with View Source or `curl` and compare it with the DOM after hydration.

**2. Isolate: find the real source of divergence.** The time differs because `Intl.DateTimeFormat` without `timeZone` uses the runtime's time zone, and without `locales` it uses the runtime's default locale {e9}. The server and the browser are two different runtimes. The widget differs because the `typeof window` branch returns a different result on the server, and react.dev lists it among the most common causes, together with calling browser-only APIs such as `window.matchMedia` during rendering {e1}. Note from the repro: with two mismatches, React reports only one error and rebuilds the whole root, so the widget's error only surfaces after the time is fixed {e2}. If only some users hit it, suspect extensions: React 19 skips unexpected tags in `<head>` and `<body>` {e6}, but the repro shows that an element injected by an extension **inside** the root still causes an error and is removed by the rebuild {e2}.

In production, isolate with the second argument of `onRecoverableError`: React calls it with the error and an `errorInfo` object containing the `componentStack` {e1}. Send the `componentStack` with the error to your monitoring system and group errors by stack. Repro: in the production build, the `componentStack` of the time error starts with `p < GioTheoRuntime`, pointing at exactly the mismatched component, and the #418 message includes a `react.dev/errors/418` link to read the full text {e2}. With a minified bundle, translate the stack back to the original names using a [[Source map]], a file that maps minified code back to its original form {e12}.

**3. Fix: one approach per source.**

- **The time: make the server able to produce the exact result.** Pass explicit `timeZone` and `locales` (for example Vietnam time with a label) and the server and client produce the same string {e9}. The repro's variant hydrates with 0 errors and the component renders only once {e2}. If you must show each machine's own time zone, use [[Two-pass rendering]]: the hydration pass renders exactly what the server did, then re-renders with the client value {e1}. You can do it with an `isClient` state set in an Effect as react.dev shows {e1}, or with `useSyncExternalStore` and `getServerSnapshot`, which is used only during server rendering and hydration {e7}. Repro: 0 errors, DOM preserved, the time renders twice {e2}.
- **The widget: declare that it renders only in the browser.** React 19.3 added `browser()` for exactly this {e5}. A component that calls `use(browser())` suspends during server rendering, the HTML contains the fallback of the nearest [[Suspense boundary]], and in the browser it renders normally {e4}. A surrounding `<Suspense>` is mandatory; without one server rendering fails {e4}. Repro: the server HTML contains the "Loading…" fallback, the widget appears after hydration, 0 errors {e2}.
- **Place `<Suspense>` to limit the damage.** The repro shows that wrapping mismatch-prone regions in `<Suspense>` preserves the `<main>` node outside, and only the content inside the boundary is rebuilt {e2}. This is a safety net, not a fix, because the error is still reported {e2}.

**4. Verify.** Reload the page with `onRecoverableError` logging: there must be no errors left {e1}. The repro checks both development and production: the explicit time zone plus `use(browser())` variant gives 0 errors and keeps the `<main>` node from the server HTML {e2}. Track the number of hydration errors in monitoring after release, because users' extensions can still cause errors without any code change {e11}.
## Trap: the obvious fix that is wrong
**Adding `suppressHydrationWarning` to "make the error go away".** It only works one level deep, is an escape hatch, and react.dev says not to overuse it {e3}. The repro shows two things wrong with it {e2}:

- On a parent element (such as `<body>` or `<header>`) it does not cover child elements: the `suppress-o-header` variant still has 1 error and still rebuilds the whole root, and the variant on the `<section>` wrapping the widget still errors too {e2}.
- On exactly the `<p>` holding the time, the error disappears, but React does not patch mismatched text {e1}. Repro: after hydration the page still shows `07:05` UTC to Vietnamese users, in both development and production {e2}. The error is gone from the console but the displayed data is still wrong.

**Replacing `typeof window` with another check during rendering** (for example `window.matchMedia` in a `try`) just swaps one common cause for another from react.dev's list {e1}. The root problem is that the first client render differs from the server HTML, not how the check is written.
## Trade-offs
- **Two-pass rendering costs extra.** Hydration is slower because components render twice, and on slow connections the JS can load much later than the HTML, so content that changes right after hydration feels jarring {e1}. Use it only when the server version is acceptable to show first.
- **`use(browser())` removes that content from the server HTML.** Users see the fallback until hydration {e4}. It doesn't suit content needed for SEO or needed immediately. It also only exists from React 19.3 {e5}. Before that, you could throw on the server inside `<Suspense>` so the server sends the fallback and the client renders again {e8}.
- **A fixed time zone is right for everyone but not "local".** It fits apps whose data belongs to one time zone (store hours, exchange hours) {e11}. If you need local time and the server can know the time zone (stored in the user profile), send it with the HTML as a snapshot and it still matches {e7}.
- **When `suppressHydrationWarning` is right.** A single element whose value cannot match, such as a timestamp {e1}, and showing the server version until the next render is acceptable, because React does not patch text {e1}.
## Follow-up questions
- **Why does one mismatched line of text affect the whole page?** React regenerates the mismatched tree on the client {e6}. Repro: without `<Suspense>` the whole root is replaced, with `<Suspense>` only the content inside the boundary {e2}. react.dev says in the best case it's a slowdown, in the worst case event handlers get attached to the wrong elements {e1}.
- **What about mismatched attributes (for example a theme-based `className`)?** Development warns, but there is no guarantee attribute differences will be patched, because validating all markup is too expensive {e1}. So it can be silently wrong in production; fix the source instead of relying on React to patch it.
- **The theme is read from localStorage and changes a class on `<html>`: how do you avoid a light-theme flash without a hydration mismatch?** `use(browser())` and two-pass rendering both leave users seeing the server version (a fallback or the default theme) until hydration {e4}, and the JS can load much later than the HTML {e1}. Instead, put an inline script in `<head>` that reads the theme and sets the class on `<html>`: an inline script without `type="module"` runs immediately, before the browser continues to parse the page {e13}, so `<body>` appears with the right theme. That class differs from the `className` React renders, so it is an attribute mismatch, and there is no guarantee React patches attribute differences {e1}. Repro: the `dark` class set by the script survives hydration, 0 errors, only 1 attribute-mismatch warning in development {e2}. Add `suppressHydrationWarning` to exactly `<html>` so React doesn't warn about mismatches in that element's own attributes {e3}; repro: 0 `console.error` {e2}.
- **Does `suppressHydrationWarning` on `<html>` also hide errors in child elements?** No, it only works one level deep {e3}. Repro: the `suppress-o-header` variant on the parent still lets the child `<p>` error be reported and still rebuilds the whole root {e2}.
- **Monitoring only receives `Minified React error #418` from thousands of sessions: how do you know which component mismatched?** Read the `componentStack` in `errorInfo`, the second argument of `onRecoverableError` {e1}. Repro: the production build still gives the stack `p < GioTheoRuntime < header < div < Khung` {e2}. With a minified bundle, translate the stack using a [[Source map]] {e12}. The full text of #418 is at the `react.dev/errors/418` link the shortened message already includes {e2}.
- **How do you handle errors caused by extensions?** React 19 skips unexpected tags in `<head>` and `<body>`, and when it must re-render the entire document it leaves stylesheets inserted by extensions in place {e6}. The repro confirms an unexpected tag at the end of `<body>` causes no error, but an element injected inside the root does {e2}. You can't fix extensions, so group errors by browser and retry in a window without extensions before concluding it's your bug {e11}.
- **How does `useSyncExternalStore` relate to hydration?** `getServerSnapshot` is used during server rendering and during hydration, must be the same on server and client, and is usually serialized and sent with the HTML {e7}. Without it, rendering on the server throws an error {e7}.
- **In production, how do you know users hit errors?** By default React logs all errors to the console {e1}, and that console is on the user's machine. Attach `onRecoverableError` to `hydrateRoot` to send them to monitoring, because React calls it whenever it automatically recovers from an error {e1}. The repro shows the production build still calls it with error #418 {e2}.
## 60-second model answer
`hydrateRoot` expects the first client render to match the server HTML exactly, and on a mismatch React regenerates that tree on the client {e1} {e6}. I catch it with the development console diff and with `onRecoverableError` in production, because the production build still rebuilds the whole root and still calls it {e2}. The time differs because `Intl.DateTimeFormat` without `timeZone` uses the runtime's time zone {e9}, so I pass an explicit time zone, or render in two passes if local time is required {e1}. The browser-only widget uses `use(browser())` inside `<Suspense>`, so the server sends a fallback {e4}. The trade-off is that two passes slow hydration and the fallback removes that content from the HTML {e1}. The trap is `suppressHydrationWarning`: it only covers one level and doesn't patch text, so the page still shows UTC time {e2}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react-dom/client/hydrateRoot
  ghi-chu: "Caveats: hydrateRoot() expects the rendered content to be identical with the server-rendered content; treat mismatches as bugs; development warns; no guarantees that attribute differences will be patched, because validating all markup would be prohibitively expensive. Troubleshooting liệt kê nguyên nhân phổ biến: typeof window !== 'undefined' trong render, API chỉ có ở trình duyệt như window.matchMedia, dữ liệu khác nhau; best case slowdown, worst case event handler gắn nhầm phần tử. Mục suppress: một phần tử không thể khớp (ví dụ timestamp), chỉ một cấp, escape hatch, React will not attempt to patch mismatched text content. Mục two-pass: isClient bật trong Effect, Pitfall nói hydrate chậm hơn vì render hai lần và đổi UI ngay sau hydrate có thể gây giật; gợi ý use(browser()) cho component chỉ render ở trình duyệt. onRecoverableError được gọi khi React tự phục hồi sau lỗi; mặc định React log mọi lỗi ra console."
- id: e2
  loai: chay
  repro: repro/react-18/
- id: e3
  loai: nguon
  url: https://react.dev/reference/react-dom/components/common
  ghi-chu: "Prop suppressHydrationWarning: React không cảnh báo lệch ở thuộc tính và nội dung của chính phần tử đó; It only works one level deep, and is intended to be used as an escape hatch. Don't overuse it."
- id: e4
  loai: nguon
  url: https://react.dev/reference/react/use
  ghi-chu: "Mục use(browser()): khi server render, component suspend và React đưa fallback của Suspense boundary gần nhất vào HTML; ở trình duyệt use(browser()) trả undefined và component render bình thường. Caveat: phải nằm trong Suspense boundary khi server render, thiếu thì server rendering fails; trong ứng dụng RSC phải gọi từ Client Component."
- id: e5
  loai: nguon
  url: https://react.dev/blog/2026/09/09/react-19-3
  ghi-chu: "Bài React 19.3 (2026-09-09): In 19.3, React now includes a first-class API for this technique; use(browser()) trigger Suspense ở server nhưng không ở client."
- id: e6
  loai: nguon
  url: https://react.dev/blog/2024/12/05/react-19
  ghi-chu: "Mục Diffs for hydration errors: thông điệp Hydration failed ... this tree will be regenerated on the client, liệt kê typeof window, Date.now()/Math.random(), date formatting in a user's locale, external changing data without a snapshot, invalid HTML tag nesting, browser extension. Mục Compatibility with third-party scripts and extensions: unexpected tags in head and body will be skipped over; khi phải re-render cả document thì giữ stylesheet do extension chèn."
- id: e7
  loai: nguon
  url: https://react.dev/reference/react/useSyncExternalStore
  ghi-chu: "getServerSnapshot: used only during server rendering and during hydration; must be the same between the client and the server, usually serialized and passed from the server to the client; thiếu thì render ở server ném lỗi."
- id: e8
  loai: nguon
  url: https://react.dev/reference/react/Suspense
  ghi-chu: "Mục Providing a fallback for server errors and client-only content: component ném lỗi ở server thì React đưa fallback của Suspense gần nhất vào HTML và thử render lại ở client; dùng để loại component khỏi server rendering."
- id: e9
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat/DateTimeFormat
  ghi-chu: "timeZone: The default is the runtime's time zone. locales: The runtime's default locale is used when undefined is passed."
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật. Múi giờ server (UTC), múi giờ người dùng (UTC+7), mốc 07:05 UTC, phản ánh của đội vận hành và đề xuất của đồng nghiệp đều là giả định của đề bài; repro dùng đúng các giá trị giờ này.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm vận hành (theo dõi lỗi hydrate sau phát hành, khoanh vùng lỗi do extension bằng cửa sổ không extension, chọn múi giờ cố định cho dữ liệu thuộc một múi giờ). Các nguồn đã dẫn không nói trực tiếp điều này và repro không mô phỏng.
- id: e12
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Glossary/Source_map
  ghi-chu: "A source map is a JSON file format that maps between minified or transformed code received by the browser and its original unmodified form, allowing the original code to be reconstructed and used when debugging."
- id: e13
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script
  ghi-chu: "Scripts without async, defer or type=\"module\" attributes, as well as inline scripts without the type=\"module\" attribute, are fetched and executed immediately before the browser continues to parse the page."
:::
