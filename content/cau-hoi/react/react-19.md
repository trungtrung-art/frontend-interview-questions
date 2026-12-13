---
id: react-19
mang: react
tang: sau
tags: [react, server-components, use-client, bundle-size, serialization]
lien-quan: [react-18, react-17, react-29, react-20]
cap-nhat: 2026-12-07
---

:::vi
# Thêm "use client" vào layout làm bundle client phình to, truyền hàm xuống Client Component thì báo lỗi
## Tình huống
Giả sử ứng dụng chạy trên một framework hỗ trợ [[Server Component]]. Layout gốc có sidebar thu gọn được, nên một bạn trong team thêm `'use client'` vào đầu `Layout.jsx` để dùng `useState` cho nút thu gọn. Sau lần phát hành đó, JS client của trang bài viết tăng từ 180 KB lên 420 KB (gzip), dù trang bài viết chỉ hiển thị markdown tĩnh render bằng một thư viện nặng {e10}.

Cùng tuần, `ProductPage` (Server Component) truyền `onAddToCart={(id) => db.cart.add(id)}` xuống `<AddToCartButton>` (một [[Client Component]]) và server báo lỗi `Event handlers cannot be passed to Client Component props.` {e12}. Một bạn đề xuất thêm `'use client'` vào `ProductPage` cho "hết lỗi" {e10}.
## Câu hỏi
Vì sao một dòng `'use client'` làm bundle client phình to, bạn đo và sửa thế nào? Vì sao hàm không qua được ranh giới server/client, và sửa chỗ `onAddToCart` ra sao mà không lặp lại lỗi thứ nhất?
## Sơ đồ
`'use client'` đánh dấu module và mọi [[Transitive dependency]] của nó là code client {e1}. Repro đo được: đặt ở layout thì `BaiViet`, `MenuDieuHuong` và thư viện nặng đều vào bundle client, dù không file nào trong ba file đó có directive {e2}:

```mermaid
flowchart TD
  P["page.jsx (server)"] --> L["Layout.jsx có 'use client'"]
  L --> B["BaiViet.jsx: không directive, vẫn thành client"]
  L --> M["MenuDieuHuong.jsx: thành client"]
  B --> T["Thư viện markdown nặng: vào bundle client"]
  classDef client fill:#fde2e2,stroke:#c0392b
  class L,B,M,T client
```

Đẩy ranh giới xuống lá: chỉ khung thu gọn là client, phần server đi qua `children` dưới dạng JSX {e1}. Repro: bundle client chỉ còn `KhungThuGon.jsx` {e2}:

```mermaid
flowchart TD
  P["page.jsx (server)"] --> L["Layout.jsx (server)"]
  L -->|"import"| K["KhungThuGon.jsx có 'use client'"]
  L -->|"import"| B["BaiViet.jsx (server)"]
  B --> T["Thư viện markdown nặng: ở lại server"]
  L -.->|"truyền JSX qua children"| K
  classDef client fill:#fde2e2,stroke:#c0392b
  class K client
```
## Cách xử lý
**1. Đo: biết chính xác cái gì vào bundle client.** So JS của trang trước và sau commit thêm directive. Coverage panel của Chrome DevTools cho báo cáo tổng byte đã dùng và chưa dùng của từng file JavaScript {e7}, nên thấy ngay thư viện markdown được tải mà gần như không chạy. Để biết module nào nằm trong chunk client, đọc báo cáo build của bundler: repro đọc `moduleIds` của từng chunk trong output build của Vite {e2}.

**2. Khoanh vùng: hiểu ranh giới là module, không phải component.** react.dev nói `'use client'` đánh dấu module và các phụ thuộc bắc cầu của nó là code client, và bundler coi chỗ import đó là ranh giới giữa code chạy ở server và code chạy ở client {e1}. Mọi code thuộc cây module client đều được gửi xuống và chạy ở client, không riêng component {e1}. Repro: `Layout.jsx` có directive kéo `BaiViet.jsx`, `MenuDieuHuong.jsx` và thư viện nặng vào bundle, 83820 byte so với 256 byte khi đặt ranh giới đúng {e2}. Lý do bạn kia thêm directive là Server Component không dùng được phần lớn Hook {e1}. Repro thấy rõ ở mức gói: chạy Node với `--conditions=react-server` thì `react` không export `useState`, `useEffect`, `useContext`, `createContext`, `useReducer` {e2}, vì gói `react` khai báo một bản riêng cho điều kiện `react-server` trong `exports` {e8}, còn cờ `--conditions` của Node chọn điều kiện đó khi resolve {e9}.

Với lỗi `onAddToCart`: props từ Server Component sang Client Component phải serialize được {e1}. Hàm không nằm trong danh sách được hỗ trợ, trừ khi là Server Function hoặc được export từ module đã đánh dấu client {e1}. Thông điệp lỗi trên lấy nguyên văn từ `ReactFlightServer.js` của React: với giá trị là hàm, prop có tên bắt đầu bằng `on` và một chữ hoa, như `onAddToCart`, nhận thông điệp này kèm gợi ý chuyển một phần sang Client Component {e12}. Hàm truyền qua prop có tên khác thì có hai nhánh: ở bản dev, hàm nằm ở vị trí `children` (con JSX) nhận `Functions are not valid as a child of Client Components`, các trường hợp còn lại nhận `Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server"` {e12}. Cùng chỗ đó, truyền instance của một class (ví dụ object `Money` tự viết) cũng lỗi với thông điệp `Only plain objects, and a few built-ins, can be passed to Client Components` {e12}.

**3. Sửa: mỗi lỗi một cách.**

- **Đẩy ranh giới xuống lá.** Tách phần cần state thành `KhungThuGon.jsx` có `'use client'`, `Layout.jsx` giữ là server. Client Component vẫn render được Server Component vì JSX truyền được qua props {e1}, nên layout truyền `<BaiViet />` qua `children` và `<MenuDieuHuong />` qua một prop. Repro: bundle client chỉ còn `KhungThuGon.jsx` {e2}. Server Component render ở server thì bundle không chứa thư viện đắt tiền dùng để render nội dung tĩnh {e3}.
- **Context ở layout cũng làm theo cách đó.** Server Component không tạo được context nhưng render được provider import từ một module Client Component {e3}. Tách provider ra file client riêng, bọc `children`.
- **Thư viện bên thứ ba dùng Hook mà chưa có `'use client'`:** tạo một file Client Component riêng làm lớp đệm {e1}, thay vì đánh dấu cả trang.
- **`onAddToCart` là hành vi ở client (đổi state, mở modal):** định nghĩa hàm ngay trong `AddToCartButton`, Server Component chỉ truyền dữ liệu serialize được như `productId` {e1}.
- **`onAddToCart` cần chạy ở server (ghi DB):** biến nó thành Server Function với `'use server'`. Framework tự tạo một tham chiếu tới hàm và truyền tham chiếu đó xuống Client Component, khi gọi thì React gửi request lên server để chạy hàm {e4}. Server Function là endpoint công khai, nên phải kiểm tra quyền và coi đối số là input không tin cậy {e5}, và đối số phải serialize được {e5}.

**4. Kiểm lại.** Build lại, so danh sách module trong chunk client và đo lại bằng Coverage panel {e7}. Repro kiểm đúng điều này: biến thể đẩy ranh giới xuống lá chỉ còn `KhungThuGon.jsx` trong bundle và nhỏ hơn trên 20 lần {e2}. Nên đặt ngân sách kích thước bundle trong CI để directive đặt sai bị bắt ở PR chứ không phải sau phát hành {e11}. Repro dùng Vite, ở đó `build.chunkSizeWarningLimit` là ngưỡng cảnh báo kích thước chunk tính bằng kB, so với kích thước chưa nén {e16}. Webpack chỉ là ví dụ khác: `performance.maxEntrypointSize` đặt ngưỡng theo byte cho entry point, và tài liệu webpack khuyên dùng `performance.hints: 'error'` khi build production để tránh triển khai bundle quá lớn {e14}.
## Bẫy: cách sửa hiển nhiên mà sai
**Thêm `'use client'` vào `ProductPage` cho hết lỗi hàm.** Lỗi biến mất vì không còn ranh giới ở đó, nhưng đó chính là lỗi thứ nhất lặp lại: cả trang và mọi phụ thuộc bắc cầu thành code client {e1}, và component không còn đọc DB được nữa vì code client chạy ở trình duyệt {e1}.

**Dời `'use client'` xuống một component nhỏ hơn nhưng component đó vẫn tự import `BaiViet`.** Trông như đã "đẩy xuống lá", nhưng module không có directive mà được import từ module client thì vẫn là code client {e1}. Repro biến thể `client-import-component-server`: `KhungThuGon.jsx` nhỏ nhưng bundle vẫn 83820 byte vì kéo theo `BaiViet` và thư viện nặng {e2}. Phải nhận phần server qua `children` hoặc props JSX {e1}.

**Thêm `'use server'` vào `Layout.jsx` để "ép nó về server".** react.dev gọi thẳng đây là hiểu lầm phổ biến: không có directive nào cho Server Component, `'use server'` dành cho Server Function {e3}.

Các cách sửa trên hay gặp vì chúng làm lỗi biến mất ngay {e11}.
## Đánh đổi
- **Đẩy ranh giới xuống lá làm nhiều thứ phải đi qua ranh giới hơn.** Mọi prop qua ranh giới phải serialize được {e1}, nên không truyền được hàm thường hay instance class. Code chia nhỏ thành nhiều file hơn, phải nghĩ xem mỗi file chạy ở đâu {e11}.
- **Có lúc nên để là client.** Component có HTML output lớn so với source của nó, ví dụ trả về chuỗi SVG path dài, có thể hiệu quả hơn khi luôn là Client Component {e1}.
- **Server Function tốn một request mạng mỗi lần gọi** {e4}. Nó dành cho thao tác thay đổi dữ liệu, không nên dùng để lấy dữ liệu, và framework thường xử lý từng action một {e5}. Hành vi chỉ ở UI thì giữ trong Client Component.
- **Một module không directive có thể chạy ở cả hai phía.** Nó được chạy ở server khi được import từ code server và ở client khi được import từ code client {e1}, nên code dùng chung phải chạy được ở cả hai môi trường.
## Câu đào sâu
- **Một component không có directive là Server hay Client Component?** Tùy chỗ dùng: nó là Client Component nếu được import và gọi trong Client Component, còn lại là Server Component {e1}. Quan hệ cha con khi render không bảo đảm cùng môi trường {e1}.
- **File có `'use client'` được import từ một module client khác thì sao?** Directive không có tác dụng {e1}. Nó chỉ có nghĩa ở chỗ code server import vào.
- **Export một hàm tiện ích `formatPrice` từ file `'use client'` rồi gọi trong Server Component được không?** Không. Giá trị code server import từ module `'use client'` phải là React component hoặc giá trị serialize được để truyền làm prop, mọi cách dùng khác sẽ ném lỗi {e1}. Đưa hàm đó ra một module không directive.
- **Truyền nguyên object `user` lấy từ DB xuống Client Component có sao không?** Phần render ở server được gửi xuống client {e1}, nên mọi field serialize được của object đi theo. react.dev dặn phải cẩn thận không truyền thẳng object khi môi trường server có dữ liệu nhạy cảm {e6}. `experimental_taintObjectReference` chặn được trường hợp này nhưng mới là API thử nghiệm, chưa có ở bản ổn định {e6}. Cách chắc là chỉ chọn field cần.
- **Muốn truyền dữ liệu chậm xuống client mà không chặn render?** Promise serialize được {e1}. Tạo promise ở server, truyền xuống, rồi đợi ở client bằng `use` {e3}.
- **Truyền class instance thì lỗi gì?** `Only plain objects, and a few built-ins, can be passed to Client Components from Server Components` {e12}. Hàm và class đã bị chặn sẵn khi truyền sang Client Component {e6}. Chuyển sang object thường hoặc kiểu dựng sẵn như `Date`, `Map` {e1}.
- **`'use client'` có làm trang mất HTML ban đầu không?** Không nhất thiết: react.dev mô tả bundle gồm cả Client Component có thể được SSR để tạo HTML ban đầu của trang {e3}. Cái tốn là JS, vì để hydrate React "gắn" logic của component vào HTML server đã tạo {e13}, nên code của Client Component vẫn phải tải về trình duyệt. Người dùng nhìn HTML do server tạo trong lúc JS chưa tải xong {e13}, nên bundle phình làm thời gian chờ JS dài hơn chứ không lấy mất HTML ban đầu.
- **SSR đã cho HTML rồi thì Server Component hơn ở đâu?** Server Component render trước, trước khi bundle, trong một môi trường tách khỏi app client và cả SSR server {e3}. Thư viện đắt tiền nó dùng để render nội dung tĩnh không có trong bundle {e3}, nên không phải tải về trình duyệt.
- **Bấm thu gọn làm state của `KhungThuGon` đổi thì `BaiViet` (truyền qua `children`) có render lại hay gọi lại server không?** Không. Server Component chạy một lần lúc build hoặc chạy cho mỗi request trên web server {e3}, và output của nó về cơ bản là danh sách component để client render {e1}. Code của Server Component không được gửi xuống trình duyệt {e3}, nên đổi state ở client không chạy lại `BaiViet`. Phía client, khi component bọc nhận JSX qua `children` cập nhật state của chính nó, React biết `children` không cần render lại {e15}. Chỉ `KhungThuGon` render lại.
- **Vậy `BaiViet` dùng `useState` được không, vì nó nằm trong một Client Component?** Không. Nó được import và gọi ở `Layout.jsx` (server), không phải trong Client Component, nên vẫn là Server Component {e1}. Server Component không được gửi xuống trình duyệt nên không dùng được API tương tác như `useState` {e3}.
## Trả lời mẫu 60 giây
`'use client'` đánh dấu cả module và mọi phụ thuộc bắc cầu của nó là code client, không phải một component {e1}. Đặt nó ở layout thì mọi thứ layout import, kể cả thư viện markdown nặng, vào bundle client {e2}. Tôi đo bằng Coverage panel {e7} và danh sách module trong chunk client của bundler {e2}. Cách sửa là đẩy ranh giới xuống lá: chỉ khung cần state là client, phần server truyền vào qua `children` vì JSX qua được ranh giới {e1}. Repro: bundle từ 83820 byte còn 256 byte {e2}. Lỗi hàm là vì props qua ranh giới phải serialize được {e1}, cái giá của việc đẩy ranh giới xuống lá. Hành vi UI thì viết trong Client Component, việc cần server thì dùng Server Function có kiểm quyền {e5}. Bẫy là thêm `'use client'` cho hết lỗi, vì nó lặp lại đúng lỗi phình bundle {e1}.
:::

:::en
# Adding "use client" to the layout bloats the client bundle, and passing a function to a Client Component throws
## Scenario
Suppose the app runs on a framework that supports [[Server Component]]s. The root layout has a collapsible sidebar, so a teammate adds `'use client'` to the top of `Layout.jsx` to use `useState` for the collapse button. After that release, the article page's client JS grows from 180 KB to 420 KB (gzipped), even though the article page only displays static markdown rendered by a heavy library {e10}.

The same week, `ProductPage` (a Server Component) passes `onAddToCart={(id) => db.cart.add(id)}` to `<AddToCartButton>` (a [[Client Component]]) and the server throws `Event handlers cannot be passed to Client Component props.` {e12}. A teammate suggests adding `'use client'` to `ProductPage` to "make the error go away" {e10}.
## Question
Why does one `'use client'` line bloat the client bundle, and how do you measure and fix it? Why can't a function cross the server/client boundary, and how do you fix `onAddToCart` without repeating the first mistake?
## Diagram
`'use client'` marks the module and every [[Transitive dependency]] of it as client code {e1}. The repro measures it: on the layout, `BaiViet`, `MenuDieuHuong` and the heavy library all end up in the client bundle, even though none of those three files has the directive {e2}:

```mermaid
flowchart TD
  P["page.jsx (server)"] --> L["Layout.jsx with 'use client'"]
  L --> B["BaiViet.jsx: no directive, still becomes client"]
  L --> M["MenuDieuHuong.jsx: becomes client"]
  B --> T["Heavy markdown library: in the client bundle"]
  classDef client fill:#fde2e2,stroke:#c0392b
  class L,B,M,T client
```

Push the boundary down to the leaves: only the collapsible frame is client, and the server part goes through `children` as JSX {e1}. Repro: the client bundle contains only `KhungThuGon.jsx` {e2}:

```mermaid
flowchart TD
  P["page.jsx (server)"] --> L["Layout.jsx (server)"]
  L -->|"import"| K["KhungThuGon.jsx with 'use client'"]
  L -->|"import"| B["BaiViet.jsx (server)"]
  B --> T["Heavy markdown library: stays on the server"]
  L -.->|"passes JSX as children"| K
  classDef client fill:#fde2e2,stroke:#c0392b
  class K client
```
## How to approach it
**1. Measure: know exactly what goes into the client bundle.** Compare the page's JS before and after the commit that added the directive. The Chrome DevTools Coverage panel reports the total used and unused bytes of each JavaScript file {e7}, so you immediately see the markdown library being downloaded while barely running. To know which modules are in the client chunk, read the bundler's build report: the repro reads each chunk's `moduleIds` from Vite's build output {e2}.

**2. Isolate: understand that the boundary is a module, not a component.** react.dev says `'use client'` marks the module and its transitive dependencies as client code, and the bundler treats that import as a boundary between server-run and client-run code {e1}. All code in the client module subtree is sent to and run by the client, not just components {e1}. Repro: `Layout.jsx` with the directive pulls `BaiViet.jsx`, `MenuDieuHuong.jsx` and the heavy library into the bundle, 83820 bytes versus 256 bytes with the boundary placed correctly {e2}. The teammate added the directive because Server Components cannot use most Hooks {e1}. The repro shows this at the package level: running Node with `--conditions=react-server`, `react` does not export `useState`, `useEffect`, `useContext`, `createContext`, `useReducer` {e2}, because the `react` package declares a separate build for the `react-server` condition in its `exports` {e8}, and Node's `--conditions` flag selects that condition during resolution {e9}.

For the `onAddToCart` error: props passed from a Server Component to a Client Component must be serializable {e1}. Functions are not on the supported list unless they are Server Functions or exported from a client-marked module {e1}. The error message above is taken verbatim from React's `ReactFlightServer.js`: for a function value, a prop whose name starts with `on` followed by an uppercase letter, such as `onAddToCart`, gets this message plus a hint to convert part of the tree to a Client Component {e12}. A function passed through a prop with another name hits one of two branches: in development builds, a function in the `children` position (a JSX child) gets `Functions are not valid as a child of Client Components`, and every other case gets `Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server"` {e12}. In the same place, passing an instance of a class (for example a hand-written `Money` object) also throws, with the message `Only plain objects, and a few built-ins, can be passed to Client Components` {e12}.

**3. Fix: one approach per error.**

- **Push the boundary down to the leaves.** Split the stateful part into `KhungThuGon.jsx` with `'use client'` and keep `Layout.jsx` on the server. A Client Component can still render Server Components because JSX can be passed as props {e1}, so the layout passes `<BaiViet />` through `children` and `<MenuDieuHuong />` through a prop. Repro: the client bundle contains only `KhungThuGon.jsx` {e2}. When the Server Component renders on the server, the bundle does not include the expensive libraries used to render static content {e3}.
- **Context in the layout works the same way.** Server Components cannot create context, but they can render a provider imported from a Client Component module {e3}. Move the provider into its own client file and wrap `children`.
- **A third-party library that uses Hooks but has no `'use client'`:** add your own Client Component file in between {e1}, instead of marking the whole page.
- **If `onAddToCart` is client behavior (changing state, opening a modal):** define the function inside `AddToCartButton`; the Server Component only passes serializable data such as `productId` {e1}.
- **If `onAddToCart` must run on the server (writing to the DB):** make it a Server Function with `'use server'`. The framework creates a reference to the function and passes that reference to the Client Component, and when it is called React sends a request to the server to execute it {e4}. A Server Function is a public endpoint, so authorize the caller and treat arguments as untrusted input {e5}, and the arguments must be serializable {e5}.

**4. Verify.** Rebuild, compare the module list in the client chunk, and measure again with the Coverage panel {e7}. The repro checks exactly this: the push-the-boundary-down variant has only `KhungThuGon.jsx` in the bundle and is more than 20 times smaller {e2}. Set a bundle size budget in CI so a misplaced directive is caught in the PR rather than after release {e11}. The repro uses Vite, where `build.chunkSizeWarningLimit` is the chunk size warning threshold in kB, compared against the uncompressed chunk size {e16}. Webpack is just another example: `performance.maxEntrypointSize` sets a byte threshold for the entry point, and the webpack docs recommend `performance.hints: 'error'` in production builds to avoid deploying bundles that are too large {e14}.
## Trap: the obvious fix that is wrong
**Adding `'use client'` to `ProductPage` to make the function error go away.** The error disappears because there is no longer a boundary there, but that is the first mistake again: the whole page and all its transitive dependencies become client code {e1}, and the component can no longer read the DB because client code runs in the browser {e1}.

**Moving `'use client'` down to a smaller component that still imports `BaiViet` itself.** It looks like "pushing it to the leaves", but a module without the directive that is imported from a client module is still client code {e1}. Repro variant `client-import-component-server`: `KhungThuGon.jsx` is small but the bundle is still 83820 bytes because it pulls in `BaiViet` and the heavy library {e2}. The server part must come in through `children` or JSX props {e1}.

**Adding `'use server'` to `Layout.jsx` to "force it back to the server".** react.dev calls this a common misunderstanding outright: there is no directive for Server Components, and `'use server'` is for Server Functions {e3}.

These fixes are common because they make the error disappear immediately {e11}.
## Trade-offs
- **Pushing the boundary down means more things cross the boundary.** Every prop that crosses it must be serializable {e1}, so you can't pass plain functions or class instances. Code is split into more files, and you have to think about where each file runs {e11}.
- **Sometimes client is the better choice.** A component whose HTML output is large relative to its source, such as one returning a long SVG path string, may be more efficient as an always-Client Component {e1}.
- **A Server Function costs a network request per call** {e4}. It is meant for mutations, not recommended for data fetching, and frameworks typically process one action at a time {e5}. Keep UI-only behavior in the Client Component.
- **A module without a directive can run on both sides.** It is evaluated on the server when imported from server code and on the client when imported from client code {e1}, so shared code must work in both environments.
## Follow-up questions
- **Is a component without a directive a Server or a Client Component?** It depends on usage: it is a Client Component if it is imported and called in a Client Component, otherwise a Server Component {e1}. A parent-child render relationship does not guarantee the same environment {e1}.
- **What if a `'use client'` file is imported from another client module?** The directive has no effect {e1}. It only matters where server code imports it.
- **Can you export a `formatPrice` utility from a `'use client'` file and call it in a Server Component?** No. Values that server code imports from a `'use client'` module must be React components or serializable values passed as props, and any other use throws {e1}. Move that function to a module without the directive.
- **Is it a problem to pass the whole `user` object from the DB to a Client Component?** The server-rendered part is sent to the client {e1}, so every serializable field of the object goes along. react.dev warns to be careful not to pass objects straight through when the server environment has sensitive data {e6}. `experimental_taintObjectReference` can block this case but is an experimental API, not in a stable release {e6}. The safe way is to pick only the fields you need.
- **How do you pass slow data to the client without blocking rendering?** Promises are serializable {e1}. Create the promise on the server, pass it down, and await it on the client with `use` {e3}.
- **What error do you get when passing a class instance?** `Only plain objects, and a few built-ins, can be passed to Client Components from Server Components` {e12}. Functions and classes are already blocked from being passed to Client Components {e6}. Convert to a plain object or a built-in type such as `Date` or `Map` {e1}.
- **Does `'use client'` make the page lose its initial HTML?** Not necessarily: react.dev describes the bundle, including Client Components, as optionally server-side rendered to create the page's initial HTML {e3}. The cost is JS, because to hydrate, React "attaches" the components' logic to the HTML generated by the server {e13}, so the Client Component's code still has to be downloaded to the browser. The user looks at the server-generated HTML while the JS is still loading {e13}, so a bloated bundle means a longer wait for JS, not a missing initial HTML.
- **If SSR already gives HTML, what does a Server Component add?** A Server Component renders ahead of time, before bundling, in an environment separate from the client app and from the SSR server {e3}. The expensive libraries it uses to render static content are not in the bundle {e3}, so they never have to be downloaded to the browser.
- **When clicking collapse changes `KhungThuGon`'s state, does `BaiViet` (passed via `children`) re-render or call the server again?** No. A Server Component runs once at build time or for each request on a web server {e3}, and its output is essentially a list of components for the client to render {e1}. Server Component code is not sent to the browser {e3}, so a client state change does not re-run `BaiViet`. On the client, when a wrapper that accepts JSX as `children` updates its own state, React knows the `children` don't need to re-render {e15}. Only `KhungThuGon` re-renders.
- **Then can `BaiViet` use `useState`, since it sits inside a Client Component?** No. It is imported and called in `Layout.jsx` (server), not in a Client Component, so it is still a Server Component {e1}. Server Components are not sent to the browser, so they cannot use interactive APIs like `useState` {e3}.
## 60-second model answer
`'use client'` marks a whole module and all its transitive dependencies as client code, not one component {e1}. On the layout, everything the layout imports, including a heavy markdown library, lands in the client bundle {e2}. I measure with the Coverage panel {e7} and the bundler's list of modules in the client chunk {e2}. The fix is to push the boundary down to the leaves: only the stateful frame is client, and server content comes in through `children`, because JSX can cross the boundary {e1}. In the repro the bundle drops from 83820 to 256 bytes {e2}. The function error happens because props crossing the boundary must be serializable {e1}, the cost of pushing the boundary down. UI behavior belongs in the Client Component, and server work becomes an authorized Server Function {e5}. The trap is adding `'use client'` to silence the error, which repeats the bundle bloat {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/rsc/use-client
  ghi-chu: "'use client' at the top of a file to mark the module and its transitive dependencies as client code; bundler will treat the module import as a boundary between server-run and client-run code; All code that is a part of the Client module sub-tree is sent to and run by the client; directive has no effect khi import từ module client; a single module may be evaluated on the server when imported from server code and on the client when imported from client code; values imported from a 'use client' module must be a React component or serializable props, Any other use case will throw an exception; Client Components can render Server Components because you can pass JSX as props; parent-child render relationship does not guarantee the same render environment; Server Components cannot use most Hooks; Prop values passed from a Server Component to Client Component must be serializable, danh sách gồm Promises, JSX, Server Functions, Date, Map; không hỗ trợ Functions that are not exported from client-marked modules or marked with 'use server', classes; long SVG path string có thể hiệu quả hơn khi là Client Component; thư viện chưa cập nhật thì thêm Client Component file in between."
- id: e2
  loai: chay
  repro: repro/react-19/
- id: e3
  loai: nguon
  url: https://react.dev/reference/rsc/server-components
  ghi-chu: "the bundle does not include the expensive libraries needed to render the static content; Server Components are a new type of Component that renders ahead of time, before bundling, in an environment separate from your client app or SSR server; The bundler then combines the data, rendered Server Components and dynamic Client Components into a bundle. Optionally, that bundle can then be server-side rendered (SSR) to create the initial HTML for the page; Server Components cannot create context, but they can render a context provider imported from a Client Component module; A common misunderstanding is that Server Components are denoted by 'use server', but there is no directive for Server Components; You can even create a promise on the server, and await it on the client."
- id: e4
  loai: nguon
  url: https://react.dev/reference/rsc/server-functions
  ghi-chu: "With 'use server', your framework will automatically create a reference to the Server Function, and pass that reference to the Client Component. When that function is called on the client, React will send a request to the server to execute the function, and return the result."
- id: e5
  loai: nguon
  url: https://react.dev/reference/rsc/use-server
  ghi-chu: "Always treat arguments to Server Functions as untrusted input and authorize any mutations; Server Functions are exposed server endpoints; any arguments passed will need to be serializable; designed for mutations, not recommended for data fetching, frameworks typically process one action at a time."
- id: e6
  loai: nguon
  url: https://react.dev/reference/react/experimental_taintObjectReference
  ghi-chu: "This API is experimental and is not available in a stable version of React yet; Functions and classes are already blocked from being passed to Client Components; If you're running a Server Components environment that has access to sensitive data, you have to be careful not to pass objects straight through."
- id: e7
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/coverage
  ghi-chu: "The Coverage panel lets you record your page and view a report of the total used and unused bytes of CSS and Javascript resources."
- id: e8
  loai: nguon
  url: https://raw.githubusercontent.com/facebook/react/main/packages/react/package.json
  ghi-chu: "Trường exports của gói react khai báo điều kiện \"react-server\": \"./react.react-server.js\"."
- id: e9
  loai: nguon
  url: https://nodejs.org/api/cli.html
  ghi-chu: "Mục -C condition, --conditions=condition: Provide custom conditional exports resolution conditions."
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật. Kích thước 180 KB và 420 KB, đoạn code onAddToCart và đề xuất của đồng nghiệp là giả định của đề bài; thông điệp lỗi Event handlers cannot be passed to Client Component props được lấy nguyên văn từ mã nguồn React (e12).
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm (các cách sửa sai hay gặp vì làm lỗi biến mất ngay, đặt ngân sách bundle trong CI, chi phí chia nhỏ file). Các nguồn đã dẫn không nói trực tiếp điều này và repro không mô phỏng.
- id: e12
  loai: nguon
  url: https://raw.githubusercontent.com/facebook/react/main/packages/react-server/src/ReactFlightServer.js
  ghi-chu: "Mã nguồn serializer của Server Components: với giá trị là hàm, nhánh else if (/^on[A-Z]/.test(parentPropertyName)) chạy trước và ném 'Event handlers cannot be passed to Client Component props.' kèm 'If you need interactivity, consider converting part of this to a Client Component.'; ở bản dev, hàm ở vị trí children (jsxChildrenParents hoặc parentPropertyName === 'children') ném 'Functions are not valid as a child of Client Components'; các prop tên khác còn lại rơi vào nhánh cuối ném 'Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with \"use server\".'; class instance nhận 'Only plain objects, and a few built-ins, can be passed to Client Components from Server Components. Classes or null prototypes are not supported.'"
- id: e13
  loai: nguon
  url: https://react.dev/reference/react-dom/client/hydrateRoot
  ghi-chu: "To hydrate your app, React will attach your components' logic to the initial generated HTML from the server; The user will spend some time looking at the server-generated HTML before your JavaScript code loads."
- id: e14
  loai: nguon
  url: https://webpack.js.org/configuration/performance/
  ghi-chu: "maxEntrypointSize: This option controls when webpack should emit performance hints based on the maximum entry point size in bytes. Trang khuyên dùng hints error during production builds to help prevent deploying production bundles that are too large."
- id: e15
  loai: nguon
  url: https://react.dev/reference/react/memo
  ghi-chu: "When a component visually wraps other components, let it accept JSX as children. This way, when the wrapper component updates its own state, React knows that its children don't need to re-render."
- id: e16
  loai: nguon
  url: https://vite.dev/config/build-options
  ghi-chu: "build.chunkSizeWarningLimit: Limit for chunk size warnings (in kB). It is compared against the uncompressed chunk size."
:::
