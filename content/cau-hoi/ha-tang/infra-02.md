---
id: infra-02
mang: ha-tang
tang: vung
tags: [library-build, peer-dependencies, vite-library-mode, react, external]
lien-quan: [infra-01]
cap-nhat: 2026-12-14
---

:::vi
# Tách design system ra package riêng, app báo "Invalid hook call" ở mọi component dùng hook: thư viện đã gộp luôn một bản React
## Tình huống
Đề bài: team tách bộ component dùng chung thành package `@acme/ui`, build bằng Vite library mode rồi phát hành lên registry nội bộ. Trong `package.json` của thư viện, `react` và `react-dom` nằm ở `dependencies`, còn cấu hình build không khai `external`. Một app của team khác cài `@acme/ui@1.0.0`: mọi component không dùng hook hiển thị bình thường, nhưng `Dropdown`, `Modal` và các component có hook đều nổ lỗi "Invalid hook call". Kèm theo đó, bundle của app tăng khoảng 60 KB sau nén {e8}.

Người viết thư viện nói: "Ở trang demo của thư viện thì chạy được mà."
## Câu hỏi
Vì sao hook trong thư viện hỏng khi dùng ở app, trong khi trang demo vẫn chạy? Build một thư viện component khác build một app ở điểm nào, và bạn sửa thế nào cho đúng?
## Sơ đồ
Hai bản React trong một trang, mỗi bản giữ trạng thái riêng:

```mermaid
flowchart TD
  APP["App: import react"] --> R1["React bản A trong node_modules của app"]
  RD["react-dom của app"] --> R1
  LIB["dist của @acme/ui"] --> R2["React bản B đã bị gộp vào dist"]
  HOOK["useState trong Dropdown"] --> R2
  R1 -.->|"react-dom đang render bằng bản A"| X["Bản B không biết component nào đang render: Invalid hook call"]
  R2 -.-> X
```

Build thư viện đúng cách so với build app:

```mermaid
flowchart LR
  subgraph LIBB["Build thư viện"]
    L1["src/index.ts"] --> L2["Chỉ gộp code của chính thư viện"]
    L2 --> L3["react, react-dom, react/jsx-runtime: external, khai peerDependencies"]
    L3 --> L4["dist ESM giữ nguyên import from react"]
  end
  subgraph APPB["Build app"]
    A1["index.html"] --> A2["Gộp mọi thứ, gồm @acme/ui"]
    A2 --> A3["Một bản React duy nhất"]
  end
  L4 --> A2
```
## Cách xử lý
**1. Đo: tìm xem có mấy bản React.** Hook chỉ chạy được khi lệnh import `react` trong code của bạn phân giải tới đúng module mà `react-dom` dùng bên trong {e1}. Nếu hai import đó trỏ tới hai object export khác nhau, React báo lỗi này, thường vì có hai bản sao của package `react` {e1}. Chạy `npm ls react` (hoặc `pnpm why react`) trong app: thấy nhiều hơn một React là phải sửa cây dependency {e1}. Nhưng ở đề bài này lệnh đó có thể chỉ hiện một bản, vì bản thứ hai không phải một package trong `node_modules` mà là mã nguồn React đã bị gộp thẳng vào `dist` của thư viện. Nên đo thêm bằng [[Bundle analyzer]] của app, hoặc tìm trong `node_modules/@acme/ui/dist` xem còn dòng `import ... from "react"` hay đã thành mã React được chép vào. Tài liệu React còn gợi ý một mẹo: gán `require('react')` vào hai biến toàn cục ở hai nơi rồi so sánh bằng `===`, ra `false` là có hai React {e1}.

**2. Khoanh vùng: vì sao trang demo vẫn chạy.** Trang demo chạy trong chính repo thư viện: `react-dom` của trang demo và React được gộp trong code thư viện là cùng một bản. Khi sang app khác, `react-dom` là của app, còn hook gọi vào bản React nằm trong `dist`. Build thư viện khác build app ở chỗ này: Vite yêu cầu bạn tự externalize những dependency không muốn gộp vào thư viện, và chính tài liệu lấy ví dụ `vue` hoặc `react` {e2}. Thư viện cũng không lấy được HTML làm entry, nên `build.lib` cần một entry JS hoặc TS {e3}.

**3. Sửa.**
- Chuyển `react` và `react-dom` từ `dependencies` sang [[Peer dependency]] (và thêm vào `devDependencies` để trang demo, test vẫn chạy). Tài liệu React gọi đúng tên nguyên nhân phổ biến: thư viện khai `react` là dependency thay vì peer dependency {e1}.
- Khai `external` cho cả các đường dẫn con: `['react', 'react-dom', 'react/jsx-runtime']`, hoặc một biểu thức chính quy như `/^react(-dom)?(\/|$)/`. Rolldown so khớp chuỗi đúng như được viết trong lệnh import, nên `'react'` không tự khớp `'react/jsx-runtime'` {e4}. JSX trong thư viện được biên dịch thành import từ `react/jsx-runtime`, nên quên đường này thì vẫn gộp một phần React vào `dist`; đây là nhận định từ cách JSX transform hoạt động, chưa kiểm trên repo cụ thể {e9}.
- Chạy `npx publint` trong CI của thư viện để bắt các lỗi cấu hình `package.json` thường gặp trước khi phát hành {e5}.

**4. Kiểm lại.** Build lại thư viện, tìm trong `dist`: phải còn các dòng import từ `react`, không còn mã nguồn React. Cài bản mới vào app: Bundle analyzer chỉ còn một React, các component dùng hook chạy được, và bundle của app giảm lại.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa hay gặp là chữa ở phía app: thêm `resolve.dedupe: ['react']` vào Vite config của app, hoặc dùng `resolutions`/`overrides` để ép một phiên bản. `resolve.dedupe` buộc Vite luôn phân giải các dependency được liệt kê về cùng một bản ở gốc dự án {e6}. Nó chỉ tác động tới lệnh import, nên không gỡ được mã React đã bị chép thẳng vào `dist`; đây là suy luận từ cách dedupe hoạt động {e9}. Tài liệu React cũng chỉ coi `resolutions` là cách tạm thời cho tới khi thư viện được sửa {e1}. Mỗi app dùng thư viện lại phải tự vá một lần, trong khi gốc lỗi nằm ở cấu hình build của thư viện.

Cách sai thứ hai là chỉ chuyển `react` sang `devDependencies` mà không khai `peerDependencies`. Build có thể đã đúng nếu `external` đủ, nhưng app dùng thư viện không còn được báo thư viện cần React phiên bản nào. Từ npm v7, peer dependency được cài mặc định {e7}, nên khai đúng peer là cách để package manager tự kiểm và cài.
## Đánh đổi
- **Khi nào nên gộp React vào bundle.** Một widget bên thứ ba nhúng vào trang lạ qua thẻ `<script>`, tự render bằng `react-dom` của riêng nó, thì gộp React là chấp nhận được. React hỗ trợ nhiều bản độc lập trên một trang, ví dụ app và một widget bên thứ ba cùng dùng React {e1}. Nó chỉ hỏng khi component và bản `react-dom` render nó phân giải `react` khác nhau {e1}. Cái giá là trang tải hai bản React.
- **Peer dependency đẩy việc tương thích sang người dùng.** Khoảng phiên bản peer quá hẹp thì app phải nâng React mới cài được thư viện; quá rộng thì bạn phải test trên nhiều bản React. Đây là nhận định kinh nghiệm {e9}.
- **Định dạng phát hành.** Mặc định Vite library mode xuất `['es', 'umd']`, hoặc `['es', 'cjs']` khi có nhiều entry {e3}. Thêm định dạng là thêm bản build phải kiểm, và phát hành cả ESM lẫn CJS mở ra nguy cơ [[Dual package hazard]].
## Câu đào sâu
- **`npm ls react` chỉ hiện một bản, vì sao vẫn lỗi?** Bản thứ hai có thể không phải một package mà là mã đã gộp trong `dist`, nên phải xem bundle chứ không chỉ cây dependency. Trường hợp khác là dùng `npm link` hoặc liên kết kiểu workspace: bundler có thể thấy hai React, một ở thư mục app và một ở thư mục thư viện {e1}. Với Vite, `resolve.dedupe` được làm cho đúng trường hợp có nhiều bản do hoisting hoặc package liên kết trong monorepo {e6}.
- **`external: ['react']` đã đủ chưa?** Chưa. Một mục dạng chuỗi chỉ khớp tên import được viết đúng như vậy {e4}. Phải liệt kê `react/jsx-runtime`, `react-dom/client`, hoặc dùng biểu thức chính quy theo tiền tố như ví dụ trong tài liệu Rolldown {e4}.
- **Hai bản React trên một trang có bao giờ ổn không?** Có, nếu mỗi phần được render bằng đúng bản `react-dom` đi cùng bản `react` của nó, như app và một widget bên thứ ba độc lập {e1}. Lỗi chỉ xảy ra khi component gọi hook vào một bản còn `react-dom` đang render nó là bản kia {e1}.
- **Thư viện có dùng `process.env.NODE_ENV` để bật cảnh báo dev, build xong giá trị đó bị đóng cứng không?** Không. Trong library mode, `import.meta.env.*` được thay tĩnh khi build production, còn `process.env.*` thì không, để bundler của app dùng thư viện tự quyết {e2}.
- **Làm sao chặn lỗi này trước khi phát hành, không đợi app khác báo?** Chạy `publint` trên package {e5}, và thêm một bước CI cài gói vừa đóng (`npm pack`) vào một app mẫu sạch rồi render thử component có hook; bước sau là gợi ý thiết kế {e9}.
## Trả lời mẫu 60 giây
Hook chỉ chạy khi `react` mà component import là cùng một module với `react` bên trong `react-dom`; hai bản React thì báo đúng lỗi "Invalid hook call" {e1}. Ở đây thư viện khai `react` trong `dependencies` và không externalize, nên `dist` mang theo bản React riêng. Trang demo vẫn chạy vì demo và thư viện dùng chung bản đó. Tôi đo bằng `npm ls react` và bundle analyzer, vì bản gộp trong `dist` không hiện trong cây dependency. Cách sửa nằm ở thư viện: chuyển React sang `peerDependencies`, khai `external` cho cả `react/jsx-runtime` vì external dạng chuỗi chỉ khớp đúng tên import {e4}, rồi chạy `publint` trước khi phát hành {e5}. Tôi không vá bằng `resolve.dedupe` ở mỗi app, vì nó chỉ đổi cách phân giải import chứ không gỡ được mã đã gộp {e6} {e9}. Ngoại lệ là widget nhúng độc lập tự render bằng `react-dom` riêng, khi đó gộp React là chấp nhận được {e1}.
:::

:::en
# After splitting the design system into its own package, the app throws "Invalid hook call" in every component that uses hooks: the library bundled its own copy of React
## Scenario
The setup: a team splits its shared components into a package, `@acme/ui`, builds it with Vite library mode and publishes it to an internal registry. In the library's `package.json`, `react` and `react-dom` are under `dependencies`, and the build config declares no `external`. Another team's app installs `@acme/ui@1.0.0`: every component without hooks renders fine, but `Dropdown`, `Modal` and every component with hooks throw "Invalid hook call". On top of that, the app's bundle grows by about 60 KB compressed {e8}.

The library author says: "It works on the library's demo page."
## Question
Why do the library's hooks break inside the app when the demo page works? How is building a component library different from building an app, and how do you fix it properly?
## Diagram
Two copies of React on one page, each keeping its own state:

```mermaid
flowchart TD
  APP["App: import react"] --> R1["React copy A in the app's node_modules"]
  RD["The app's react-dom"] --> R1
  LIB["dist of @acme/ui"] --> R2["React copy B bundled into dist"]
  HOOK["useState in Dropdown"] --> R2
  R1 -.->|"react-dom renders with copy A"| X["Copy B does not know which component is rendering: Invalid hook call"]
  R2 -.-> X
```

Building a library correctly compared with building an app:

```mermaid
flowchart LR
  subgraph LIBB["Library build"]
    L1["src/index.ts"] --> L2["Bundle only the library's own code"]
    L2 --> L3["react, react-dom, react/jsx-runtime: external, declared as peerDependencies"]
    L3 --> L4["ESM dist keeps import from react"]
  end
  subgraph APPB["App build"]
    A1["index.html"] --> A2["Bundle everything, including @acme/ui"]
    A2 --> A3["A single copy of React"]
  end
  L4 --> A2
```
## How to approach it
**1. Measure: find out how many copies of React there are.** Hooks only work when the `react` import in your code resolves to the same module as the `react` import inside `react-dom` {e1}. If those imports resolve to two different exports objects, React shows this warning, typically because you ended up with two copies of the `react` package {e1}. Run `npm ls react` (or `pnpm why react`) in the app: more than one React means you must fix the dependency tree {e1}. But in this setup that command may show only one copy, because the second one is not a package in `node_modules`; it is React's source code bundled straight into the library's `dist`. So also measure with the app's [[Bundle analyzer]], or look inside `node_modules/@acme/ui/dist` to see whether `import ... from "react"` lines remain or React's code has been copied in. The React docs also suggest a trick: assign `require('react')` to two globals in two places and compare them with `===`; `false` means two Reacts {e1}.

**2. Narrow it down: why the demo page works.** The demo page runs inside the library's own repo: the demo's `react-dom` and the React bundled into the library code are the same copy. In another app, `react-dom` belongs to the app, while the hooks call into the React inside `dist`. This is where building a library differs from building an app: Vite asks you to externalize any dependencies you do not want bundled into your library, and its own docs use `vue` or `react` as the example {e2}. A library also cannot use HTML as its entry, so `build.lib` needs a JS or TS entry {e3}.

**3. Fix.**
- Move `react` and `react-dom` from `dependencies` to [[Peer dependency]] (and add them to `devDependencies` so the demo page and tests still run). The React docs name exactly this common cause: a library specifying `react` as a dependency rather than a peer dependency {e1}.
- Declare `external` for the subpaths too: `['react', 'react-dom', 'react/jsx-runtime']`, or a regular expression like `/^react(-dom)?(\/|$)/`. Rolldown matches a string exactly as it is written in the import statement, so `'react'` does not match `'react/jsx-runtime'` on its own {e4}. JSX in the library compiles to imports from `react/jsx-runtime`, so forgetting that path still bundles part of React into `dist`; this is reasoning from how the JSX transform works, not checked on a specific repo {e9}.
- Run `npx publint` in the library's CI to catch common `package.json` configuration mistakes before publishing {e5}.

**4. Verify.** Rebuild the library and search `dist`: the imports from `react` must still be there, with no React source code. Install the new version in the app: the bundle analyzer shows a single React, components with hooks work, and the app's bundle shrinks back.
## Trap: the obvious fix that is wrong
The common fix is to patch the app side: add `resolve.dedupe: ['react']` to the app's Vite config, or use `resolutions`/`overrides` to force one version. `resolve.dedupe` forces Vite to always resolve the listed dependencies to the same copy from the project root {e6}. It only affects import statements, so it cannot remove React code that was copied straight into `dist`; this is reasoning from how dedupe works {e9}. The React docs also treat `resolutions` only as a workaround until the library is fixed {e1}. Every app that uses the library would have to patch it again, while the root cause is in the library's build config.

The second wrong fix is moving `react` to `devDependencies` only, without declaring `peerDependencies`. The build may be right if `external` is complete, but apps using the library are no longer told which React version it needs. Since npm v7, peer dependencies are installed by default {e7}, so declaring the peer correctly is how the package manager checks and installs it for you.
## Trade-offs
- **When bundling React is fine.** A third-party widget embedded in someone else's page via a `<script>` tag, rendering with its own `react-dom`, can bundle React. React supports multiple independent copies on one page, for example an app and a third-party widget both using it {e1}. It only breaks when `react` resolves differently between a component and the `react-dom` copy it was rendered with {e1}. The cost is that the page loads two copies of React.
- **Peer dependencies push compatibility onto the consumer.** A peer range that is too narrow forces apps to upgrade React before they can install the library; too wide and you have to test against many React versions. This is an experience-based judgement {e9}.
- **Output formats.** By default Vite library mode emits `['es', 'umd']`, or `['es', 'cjs']` with multiple entries {e3}. Every extra format is another build to check, and publishing both ESM and CJS opens the door to the [[Dual package hazard]].
## Follow-up questions
- **`npm ls react` shows only one copy, so why does it still fail?** The second copy may not be a package but code bundled into `dist`, so you have to inspect the bundle, not just the dependency tree. Another case is `npm link` or workspace-style linking: the bundler may see two Reacts, one in the app folder and one in the library folder {e1}. In Vite, `resolve.dedupe` exists for exactly the case of duplicated copies caused by hoisting or linked packages in monorepos {e6}.
- **Is `external: ['react']` enough?** No. A string entry only matches an import written exactly that way {e4}. You must list `react/jsx-runtime` and `react-dom/client`, or use a prefix regular expression as in the Rolldown docs' example {e4}.
- **Are two copies of React on one page ever fine?** Yes, if each part is rendered by the `react-dom` that goes with its own `react`, like an app and an independent third-party widget {e1}. It only fails when a component calls hooks on one copy while the `react-dom` rendering it is the other {e1}.
- **If the library uses `process.env.NODE_ENV` for dev warnings, is that value frozen at build time?** No. In library mode, `import.meta.env.*` is statically replaced in production builds, but `process.env.*` is not, so the consuming app's bundler decides {e2}.
- **How do you catch this before publishing, instead of waiting for another app to report it?** Run `publint` on the package {e5}, and add a CI step that installs the packed tarball (`npm pack`) into a clean sample app and renders a component with hooks; the second step is a design suggestion {e9}.
## 60-second model answer
Hooks only work when the `react` a component imports is the same module as the `react` inside `react-dom`; with two copies, you get exactly "Invalid hook call" {e1}. Here the library lists `react` under `dependencies` and does not externalize it, so `dist` carries its own copy of React. The demo page works because the demo and the library share that copy. I measure with `npm ls react` and a bundle analyzer, because a copy bundled into `dist` does not show up in the dependency tree. The fix belongs in the library: move React to `peerDependencies`, declare `external` including `react/jsx-runtime`, since a string external only matches the exact import name {e4}, and run `publint` before publishing {e5}. I would not patch each app with `resolve.dedupe`, because it only changes how imports resolve and cannot remove bundled code {e6} {e9}. The exception is a standalone embedded widget that renders with its own `react-dom`, where bundling React is acceptable {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/warnings/invalid-hook-call-warning
  ghi-chu: "Mục Duplicate React nói In order for Hooks to work, the react import from your application code needs to resolve to the same module as the react import from inside the react-dom package, nếu phân giải ra hai exports object khác nhau thì thấy cảnh báo, có thể do two copies of the react package. Gợi ý chạy npm ls react, nêu ví dụ a library you're using incorrectly specifies react as a dependency (rather than a peer dependency), Yarn resolutions là one possible workaround tới khi thư viện được sửa, mẹo so window.React1 === window.React2, trường hợp npm link khiến bundler thấy hai React. Ghi chú: React supports using multiple independent copies on one page (for example, if an app and a third-party widget both use it), chỉ hỏng khi require('react') resolves differently between the component and the react-dom copy it was rendered with."
- id: e2
  loai: nguon
  url: https://vite.dev/guide/build
  ghi-chu: "Mục Library Mode nói Make sure to also externalize any dependencies that you do not want to bundle into your library, e.g. vue or react. Mục Environment Variables trong library mode nói all import.meta.env.* usage are statically replaced when building for production. However, process.env.* usage are not, so that consumers of your library can dynamically change it."
- id: e3
  loai: nguon
  url: https://vite.dev/config/build-options
  ghi-chu: "Mục build.lib nói entry là bắt buộc since the library cannot use HTML as entry, và Default formats are ['es', 'umd'], or ['es', 'cjs'], if multiple entries are used."
- id: e4
  loai: nguon
  url: https://rolldown.rs/reference/InputOptions.external
  ghi-chu: "Trang nói To mark import \"dependency\" as external, use \"dependency\" exactly as written in the import statement, và có ví dụ Exact package names ['vue', 'react', 'react-dom'] cùng Package name patterns [/^vue/, /^react/, /^@mui/]."
- id: e5
  loai: nguon
  url: https://publint.dev/docs/
  ghi-chu: "Trang nói Publint is a linter that checks npm packages to ensure the widest compatibility across environments, such as Vite, Webpack, Rollup, Node.js, và reports best practices and common configuration mistakes; chạy cục bộ bằng npx publint."
- id: e6
  loai: nguon
  url: https://vite.dev/config/shared-options
  ghi-chu: "Mục resolve.dedupe nói If you have duplicated copies of the same dependency in your app (likely due to hoisting or linked packages in monorepos), use this option to force Vite to always resolve listed dependencies to the same copy (from project root)."
- id: e7
  loai: nguon
  url: https://docs.npmjs.com/cli/v11/configuring-npm/package-json
  ghi-chu: "Mục peerDependencies nói In npm versions 3 through 6, peerDependencies were not automatically installed, và As of npm v7, peerDependencies are installed by default."
- id: e8
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e9
  loai: chua-kiem
  ghi-chu: Suy luận và nhận định kinh nghiệm chưa kiểm trên repo cụ thể - JSX automatic runtime sinh import từ react/jsx-runtime nên phải externalize đường này; resolve.dedupe chỉ đổi cách phân giải import nên không gỡ được mã đã gộp vào dist; chọn khoảng phiên bản peer; gợi ý thêm bước CI cài gói đã npm pack vào app mẫu.
:::
