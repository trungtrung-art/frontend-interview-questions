# Ôn phỏng vấn Senior Frontend: Build, deploy, hạ tầng

> **Cách dùng trang này.** Mỗi mục là một nhóm chủ đề. Đọc theo thứ tự **Cốt lõi → Sơ đồ → Tình huống → Câu hỏi**. Gặp câu hỏi thì tự trả lời thành tiếng trước khi đọc đáp án. Mảng này ở mức **khái niệm vững và quyết định thực tế**: nhà tuyển dụng không chờ bạn viết Terraform, mà muốn nghe bạn chọn gì, vì sao, và khi hỏng thì lần ra ở đâu. Trước buổi phỏng vấn, chỉ cần đọc lại bảng **Ôn nhanh 1 trang** ở cuối.
>
> Hành vi và mặc định của công cụ trong trang đã được đối chiếu với tài liệu chính thức bản mới nhất ở thời điểm viết (tháng 12/2026): Vite 8.4, Next.js 16, pnpm 12, `actions/setup-node` v7. Công cụ đổi nhanh, nên trước khi khẳng định một mặc định trong phỏng vấn, hãy nói kèm "ở bản X". Code mẫu là **minh họa, chưa chạy**: dùng để nắm ý, không chép thẳng vào production. Chỗ có dấu 💭 là lời khuyên thiết kế suy từ kinh nghiệm, chưa có nguồn trực tiếp: coi là gợi ý để bàn, không phải sự thật đã kiểm.
>
> Trang này **không lặp** hai phần đã có: bundler, tree shaking, ESM/CJS và lỗi chunk sau deploy nằm ở [js-runtime, mục 8](js-runtime.md#8-module-esm-dual-package-tree-shaking-chunk-lỗi-import-vòng); cache HTTP và CDN nằm ở [hieu-nang, mục 8](hieu-nang.md#8-http-caching-cdn-và-bfcache). Ở đây chỉ dẫn chéo tới đó.

## Mục lục

0. [Bức tranh tổng quan: từ commit tới người dùng](#0-bức-tranh-tổng-quan-từ-commit-tới-người-dùng)
1. [Build tooling: Vite, Rolldown, webpack, esbuild, SWC](#1-build-tooling-vite-rolldown-webpack-esbuild-swc)
2. [Build cho thư viện và build cho app](#2-build-cho-thư-viện-và-build-cho-app)
3. [Monorepo: pnpm workspaces, task graph, remote cache](#3-monorepo-pnpm-workspaces-task-graph-remote-cache)
4. [Quản lý phiên bản và phát hành: changesets](#4-quản-lý-phiên-bản-và-phát-hành-changesets)
5. [Pipeline CI: các bước, cache, chạy song song, preview deploy](#5-pipeline-ci-các-bước-cache-chạy-song-song-preview-deploy)
6. [Artifact bất biến, cấu hình theo môi trường và secret](#6-artifact-bất-biến-cấu-hình-theo-môi-trường-và-secret)
7. [Chiến lược deploy: blue-green, canary, rollback, feature flag](#7-chiến-lược-deploy-blue-green-canary-rollback-feature-flag)
8. [Deploy SPA tĩnh lên CDN và version skew](#8-deploy-spa-tĩnh-lên-cdn-và-version-skew)
9. [Container: Docker multi-stage cho app SSR Node](#9-container-docker-multi-stage-cho-app-ssr-node)
10. [Edge và serverless: cold start, giới hạn runtime](#10-edge-và-serverless-cold-start-giới-hạn-runtime)
11. [Giám sát sau deploy: source map, release health](#11-giám-sát-sau-deploy-source-map-release-health)
12. [Bảo mật chuỗi cung ứng trong CI](#12-bảo-mật-chuỗi-cung-ứng-trong-ci)
13. [Ôn nhanh 1 trang](#13-ôn-nhanh-1-trang)
14. [Thuật ngữ Anh–Việt](#14-thuật-ngữ-anhviệt)

---

## 0. Bức tranh tổng quan: từ commit tới người dùng

Ba ý cần nói được ngay khi bị hỏi "kể về quy trình deploy của team bạn":

- **Tách build khỏi release.** Mô hình Twelve-Factor chia ba giai đoạn: **build** biến repo thành một gói chạy được, **release** ghép gói đó với cấu hình của môi trường, **run** chạy release đó. Release là "sổ cái chỉ ghi thêm", không sửa được sau khi tạo, mỗi release có ID riêng, và công cụ deploy thường cho **rollback** về release trước ([12factor.net, Build, release, run](https://12factor.net/build-release-run)).
- **Deploy khác với phát hành tính năng.** Đưa code lên production (deploy) và cho người dùng thấy tính năng (release) có thể tách nhau bằng canary và feature flag. Đây là cách giảm rủi ro chứ không phải giảm số lần deploy.
- **Sau deploy chưa phải là xong.** Phải có tín hiệu để biết bản mới có tệ hơn bản cũ không: lỗi theo release, tỉ lệ phiên không crash, Web Vitals theo bản deploy. Không có tín hiệu thì canary và rollback chỉ là hình thức 💭.

```mermaid
flowchart LR
  DEV["Commit, mở PR"] --> CI["CI: cài dependency theo lockfile, lint, typecheck, test, build"]
  CI --> PRV["Preview deploy theo PR"]
  PRV --> REV["Review code và review bản chạy thật"]
  REV --> MERGE["Merge vào main"]
  MERGE --> ART["Build MỘT lần ra artifact bất biến, gắn release ID"]
  ART --> SM["Upload source map riêng, không public"]
  ART --> STG["Staging: artifact + cấu hình staging"]
  STG --> PROD["Production: CÙNG artifact + cấu hình production"]
  PROD --> CAN{"Canary hoặc bật flag dần"}
  CAN -->|"Chỉ số tốt"| FULL["100% người dùng"]
  CAN -->|"Lỗi tăng"| RB["Rollback: trỏ về release trước"]
  FULL --> MON["Giám sát: lỗi theo release, release health, Web Vitals"]
  MON -.->|"phát hiện hồi quy"| RB
```

Phần còn lại của trang đi theo đúng dòng chảy này: công cụ build (mục 1–2), tổ chức repo (3–4), CI (5), artifact và cấu hình (6), cách tung ra (7–10), giám sát (11), và bảo vệ chính đường ống (12).

---

## 1. Build tooling: Vite, Rolldown, webpack, esbuild, SWC

### Cốt lõi

Câu hỏi "vì sao Vite/esbuild nhanh" có ba tầng trả lời, nói đủ cả ba mới là senior:

1. **Ngôn ngữ và song song.** esbuild viết bằng Go, biên dịch ra mã máy, thiết kế để dùng hết các nhân CPU, chỉ duyệt toàn bộ AST (cây cú pháp) ba lần, tự viết mọi thứ từ đầu và bố trí dữ liệu gọn trong bộ nhớ ([esbuild FAQ, Why is esbuild fast?](https://esbuild.github.io/faq/)). SWC viết bằng Rust và được Next.js, Parcel, Deno dùng ([swc.rs](https://swc.rs/)). Rolldown (bundler của Vite 8) và Turbopack (bundler mặc định của Next.js 16) cũng viết bằng Rust.
2. **Làm ít việc hơn.** esbuild **không kiểm kiểu** TypeScript: nó chỉ bỏ phần kiểu đi, nên vẫn phải chạy `tsc --noEmit` song song ([esbuild, TypeScript caveats](https://esbuild.github.io/content-types/)). Turbopack cũng vậy: "Type-checking is not done by Turbopack" ([Next.js Turbopack](https://nextjs.org/docs/app/api-reference/turbopack)). Vì biên dịch từng file riêng lẻ, esbuild khuyên bật `isolatedModules` để TypeScript báo các mẫu code cần thông tin của file khác (ví dụ re-export một type mà không có `export type`).
3. **Không bundle khi dev.** Dev server của Vite không bundle mã nguồn: dependency được pre-bundle một lần, còn mã nguồn được phục vụ theo yêu cầu qua **native ESM** (module ES chạy thẳng trong trình duyệt), trang cần file nào thì biến đổi file đó ([Vite, Why Vite](https://vite.dev/guide/why)). Turbopack chọn hướng khác: nó **có** bundle khi dev nhưng lười (chỉ bundle cái dev server được xin) và cache kết quả tới mức hàm, vì nhóm Next.js cho rằng native ESM gây quá nhiều request ở app lớn.

**Bối cảnh 2026 cần biết.** Vite 8 (ra ngày 12/03/2026) dùng **Rolldown làm bundler duy nhất** cho cả dev và build, thay cặp esbuild (dev) + Rollup (build) trước đây. **Oxc** lo phần parse, resolve, transform, minify. Rolldown giữ API plugin của Rollup và Vite, có lớp tương thích tự chuyển cấu hình `esbuild` và `rollupOptions` cũ ([Announcing Vite 8](https://vite.dev/blog/announcing-vite8)). Hệ quả thực tế:

- `build.rollupOptions` là alias đã deprecated của `build.rolldownOptions`.
- `build.minify` mặc định là `'oxc'` cho client, `'esbuild'` đã deprecated.
- `build.target` mặc định là `'baseline-widely-available'` (tương đương `chrome111`, `edge111`, `firefox114`, `safari16.4`, `ios16.4`) ([Vite build options](https://vite.dev/config/build-options)).
- Vite 8 cần Node 20.19+ hoặc 22.12+.

**webpack** vẫn là lựa chọn của nhiều codebase lâu năm vì hệ plugin/loader lớn. Cache của nó mặc định **tắt ở production** và chỉ ở bộ nhớ khi development. Muốn build lại nhanh trên CI phải bật `cache.type: 'filesystem'` và khai `buildDependencies.config: [__filename]` để cache bị vô hiệu khi đổi cấu hình ([webpack cache](https://webpack.js.org/configuration/cache/)). **Rspack** là bundler viết bằng Rust, tương thích phần lớn cấu hình và API của webpack, loader/plugin webpack thường dùng lại được ([Rspack introduction](https://rspack.rs/guide/start/introduction)). Đây là đường nâng cấp ít đau cho dự án webpack lớn.

### Sơ đồ

```mermaid
flowchart TD
  SRC["Mã nguồn TS, TSX"] --> TR["Transpile từng file: Oxc, SWC, esbuild. Bỏ kiểu, không kiểm kiểu"]
  SRC --> TC["tsc --noEmit: kiểm kiểu cả dự án, chạy song song"]
  TR --> DEVQ{"Đang dev hay build?"}
  DEVQ -->|"Vite dev"| ESM["Phục vụ từng module qua native ESM, dependency pre-bundle một lần"]
  DEVQ -->|"Turbopack dev"| LZ["Bundle lười, chỉ phần được xin, cache tới mức hàm"]
  DEVQ -->|"Build production"| BD["Bundle, tree shaking, tách chunk, minify, hash tên file"]
  TC --> GATE{"Có lỗi kiểu?"}
  GATE -->|"Có"| FAIL["CI fail dù build vẫn ra file"]
  GATE -->|"Không"| OK["Cho phép merge"]
```

### Tình huống thực chiến

**Build xanh trên CI nhưng production nổ `TypeError` vì sai kiểu rõ ràng.** Team vừa chuyển từ `ts-loader` sang một công cụ dựa trên SWC hoặc esbuild.

1. **Đo:** chạy `npx tsc --noEmit` trên commit đó: ra lỗi kiểu ngay. Build không báo vì công cụ mới chỉ transpile.
2. **Khoanh vùng:** xem lại pipeline: bước typecheck trước đây nằm ẩn trong `ts-loader`, khi đổi công cụ thì không ai thêm bước riêng.
3. **Sửa:** thêm job `typecheck` chạy song song với `build` (không nối tiếp, để không làm chậm), bật `isolatedModules` trong `tsconfig`, đánh dấu rõ `import type`/`export type`.
4. **Kiểm lại:** cố tình tạo một PR có lỗi kiểu, xác nhận CI đỏ ở job `typecheck` và branch protection chặn merge.

```jsonc
// package.json (minh họa)
{
  "scripts": {
    "build": "vite build",
    "typecheck": "tsc --noEmit",
    "ci": "pnpm run typecheck && pnpm run build" // trên CI nên tách thành hai job song song
  }
}
```

### Câu hỏi hay gặp

**Q1. Vì sao esbuild/SWC nhanh hơn Babel/tsc nhiều như vậy?**
Ba lý do: viết bằng ngôn ngữ biên dịch ra mã máy và chạy song song trên nhiều nhân; ít lượt duyệt AST, dữ liệu gọn trong bộ nhớ; và quan trọng nhất là **bỏ việc**: không kiểm kiểu, không sinh `.d.ts` (esbuild không sinh được file khai báo). Phần việc bị bỏ không biến mất, nó chuyển sang bước `tsc --noEmit` riêng.
- *Hỏi dồn:* "Vậy có con số cụ thể không?" → Các trang chính thức có nêu benchmark, nhưng điều kiện đo khác nhau (esbuild ghi rõ: three.js nhân 10 lần, MacBook Pro 6 nhân 2019, lấy lần tốt nhất trong 3). Đừng đem con số "nhanh hơn N lần" vào phỏng vấn mà không kèm điều kiện; hãy đo trên chính repo của mình. 💭

**Q2. Vite 8 thay đổi gì so với Vite 7, và việc nâng cấp có rủi ro gì?**
Một bundler (Rolldown) cho cả dev và build thay vì esbuild cho dev và Rollup cho build, nên hết cảnh "dev chạy được mà build hỏng" do hai đường biến đổi khác nhau. Rủi ro: plugin phụ thuộc chi tiết nội bộ của Rollup hoặc tùy chọn `esbuild` cũ; Vite có lớp tương thích tự chuyển cấu hình nhưng chính Vite khuyên đi từng bước với dự án phức tạp.
- *Hỏi dồn:* "Kiểm thế nào là nâng cấp an toàn?" → So output build trước và sau (bundle analyzer, kích thước từng chunk), chạy e2e trên preview deploy, so lỗi theo release sau khi lên production. 💭

**Q3. Dự án webpack 5 build 8 phút trên CI, bạn làm gì trước khi đề xuất đổi công cụ?**
Đo trước: profile build, xem thời gian theo loader. Bật cache filesystem (mặc định tắt ở production) và giữ thư mục cache giữa các lần chạy CI; khai `buildDependencies` để không dùng cache cũ khi đổi cấu hình. Thay `babel-loader`/`ts-loader` bằng loader dựa trên SWC hoặc esbuild và tách typecheck. Chỉ khi vẫn chưa đủ mới cân nhắc Rspack (giữ được phần lớn cấu hình) hay chuyển hẳn sang Vite.
- *Hỏi dồn:* "Cache filesystem có rủi ro gì?" → Cache sai khi một đầu vào không được khai làm build dependency; triệu chứng là build ra kết quả cũ. Phải có cách xóa cache bằng tay trên CI. 💭

### Bẫy và đánh đổi

- Bẫy: tin rằng "build xanh" nghĩa là "kiểu đúng". Với esbuild, SWC, Oxc, Turbopack thì không.
- Bẫy: so tốc độ dev server ở app nhỏ rồi suy ra cho app lớn. Native ESM ở dev có thể sinh rất nhiều request với app hàng nghìn module; đó là lý do Turbopack bundle khi dev, và Vite 8 có Full Bundle Mode thử nghiệm.
- Bẫy: Next.js 16 dùng Turbopack mặc định cho cả `next dev` và `next build`; Turbopack **không hỗ trợ webpack plugin** (chỉ hỗ trợ loader). Dự án có `webpack()` tùy biến phải chạy `--webpack` hoặc tìm thay thế.
- Đánh đổi: công cụ Rust/Go nhanh nhưng viết plugin bằng JS chạy qua cầu nối có chi phí; plugin JS nặng có thể kéo tốc độ về gần công cụ cũ. 💭
- Đánh đổi: đổi bundler là thay đổi lớn về hành vi (thứ tự CSS, tách chunk, tên export). Cần so sánh output, không chỉ "chạy được".

### Đọc sâu

- [Vite: Why Vite](https://vite.dev/guide/why) và [Announcing Vite 8](https://vite.dev/blog/announcing-vite8)
- [esbuild: TypeScript caveats](https://esbuild.github.io/content-types/)
- [Next.js: Turbopack](https://nextjs.org/docs/app/api-reference/turbopack)

---

## 2. Build cho thư viện và build cho app

### Cốt lõi

Build **app** và build **thư viện** có mục tiêu ngược nhau, và nhầm hai thứ là lỗi phổ biến khi team bắt đầu tách design system ra package riêng.

| | App | Thư viện |
|---|---|---|
| Người tiêu thụ | Trình duyệt | Bundler của người khác |
| Dependency | Gộp vào bundle | **Không gộp** (external), để app tự dedupe |
| Đầu vào | File HTML | File JS/TS (thư viện không thể lấy HTML làm entry) |
| Minify | Có | Thường không cần, app sẽ minify |
| Tên file | Có hash để cache dài | Tên ổn định, khai trong `exports` |
| Kiểu | Không cần phát hành | Phải có `.d.ts` |

Vite có **library mode** (`build.lib`). Entry bắt buộc vì "the library cannot use HTML as entry"; định dạng mặc định là `['es', 'umd']`, hoặc `['es', 'cjs']` khi có nhiều entry ([Vite build options](https://vite.dev/config/build-options)). Tài liệu nhắc phải **externalize** những dependency không nên gộp, ví dụ `rolldownOptions.external: ['vue']`. Nếu thư viện import CSS, CSS được gộp thành **một file** nằm cạnh file JS ([Vite, Library mode](https://vite.dev/guide/build)).

Vì sao phải external `react`, `vue`? Nếu thư viện gộp sẵn một bản React, app sẽ có hai bản React: hook hỏng, context không thông nhau. Đây là cùng họ vấn đề với dual package hazard ở [js-runtime, mục 8](js-runtime.md#8-module-esm-dual-package-tree-shaking-chunk-lỗi-import-vòng): hai bản của cùng một module là hai trạng thái. Cách chuẩn: khai các framework đó là `peerDependencies` và đưa vào `external`.

Về công cụ chuyên cho thư viện: **tsdown** là library bundler xây trên Rolldown, tự sinh file khai báo `.d.ts`, lấy cảm hứng từ tsup ([tsdown guide](https://tsdown.dev/guide/)). Sau khi build, chạy **publint** để bắt lỗi cấu hình `package.json` thường gặp ([publint](https://publint.dev/docs/)). Chi tiết về điều kiện `exports`, ESM-only hay dual, và `sideEffects` đã nằm ở js-runtime mục 8; ở đây chỉ nhấn quyết định: với Node hiện hành, phát hành **chỉ ESM** thường là đủ.

### Sơ đồ

```mermaid
flowchart LR
  subgraph LIB["Build thư viện"]
    L1["src/index.ts"] --> L2["Bundle code của chính mình"]
    L2 --> L3["react, vue: external, khai peerDependencies"]
    L2 --> L4["dist/index.js ESM + index.d.ts + style.css"]
    L4 --> L5["publint kiểm package.json"]
  end
  subgraph APP["Build app"]
    A1["index.html"] --> A2["Bundle mọi thứ, gồm thư viện ở trên"]
    A2 --> A3["Dedupe: một bản react duy nhất"]
    A3 --> A4["Minify, tách chunk, hash tên file"]
  end
  L5 -->|"npm publish hoặc workspace"| A2
```

### Tình huống thực chiến

**Sau khi tách design system ra package `@acme/ui`, app báo "Invalid hook call" ở mọi component của thư viện.**

1. **Đo:** trong app, kiểm `npm ls react` (hoặc `pnpm why react`): thấy hai phiên bản. Mở bundle analyzer: có một bản React nằm trong chunk của `@acme/ui`.
2. **Khoanh vùng:** đọc cấu hình build của thư viện: `react` nằm trong `dependencies` và không có trong `external`, nên bị gộp vào `dist`.
3. **Sửa:** chuyển `react`, `react-dom` sang `peerDependencies` (thêm vào `devDependencies` để dev được), khai `external` cho cả `react/jsx-runtime`.
4. **Kiểm lại:** build lại thư viện, `grep` trong `dist` không còn mã nguồn React; app chỉ còn một bản trong analyzer.

```ts
// vite.config.ts của thư viện (minh họa)
import { defineConfig } from 'vite';
export default defineConfig({
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'] },
    rolldownOptions: {
      external: ['react', 'react-dom', 'react/jsx-runtime'],
    },
  },
});
```

### Câu hỏi hay gặp

**Q1. Thư viện có nên tự minify không?**
Thường không cần: app sẽ minify toàn bộ, còn bản không minify dễ đọc khi người dùng debug và vẫn tree shake được. Ngoại lệ là bản phát hành dùng thẳng qua `<script>` từ CDN, bản đó cần minify. 💭
- *Hỏi dồn:* "Vậy target cú pháp chọn thế nào?" → Để thư viện ra cú pháp hiện đại, nhường việc hạ cú pháp cho app vì chỉ app biết mình hỗ trợ trình duyệt nào. Hạ ở thư viện sẽ làm mọi app phải mang polyfill dù không cần. 💭

**Q2. Vì sao không bundle thư viện thành một file duy nhất cho gọn?**
Một file lớn khó tree shake hơn nếu có code chạy ở cấp module. Giữ cấu trúc module (preserve modules) hoặc nhiều entry qua `exports` cho phép app chỉ kéo phần dùng. Đồng thời phải khai `sideEffects` chính xác (xem js-runtime mục 8). 💭
- *Hỏi dồn:* "CSS của thư viện thì sao?" → Vite library mode gộp CSS thành một file; app phải import file đó. Muốn CSS theo component thì cần chiến lược khác (CSS Modules xuất riêng, hoặc CSS-in-JS lúc build).

**Q3. Trong monorepo, app có nên dùng thư viện qua `dist` đã build hay trỏ thẳng vào `src`?**
Trỏ vào `src` (qua `exports` có điều kiện riêng cho dev, hoặc alias) cho vòng phản hồi nhanh, không phải build thư viện trước. Đổi lại, app phải biên dịch được TS của thư viện với cùng cấu hình, và bạn không còn kiểm được bản build thật trước khi phát hành. Thư viện phát hành ra ngoài thì CI vẫn phải build và chạy publint. 💭

### Bẫy và đánh đổi

- Bẫy: đặt `react` trong `dependencies` của thư viện. Hai bản React, hook hỏng.
- Bẫy: quên external các đường dẫn con (`react/jsx-runtime`, `lodash/merge`). `external: ['react']` không tự khớp các đường con trong mọi công cụ; kiểm bằng cách `grep` output. 💭
- Bẫy: phát hành mà `exports` trỏ tới file không có trong gói (vì `files` thiếu). publint bắt được loại lỗi này.
- Đánh đổi: dual ESM/CJS phục vụ người dùng cũ nhưng thêm rủi ro dual package hazard; ESM-only gọn nhưng bỏ rơi môi trường cũ.
- Đánh đổi: tự sinh `.d.ts` bằng `tsc` chậm nhưng chuẩn; công cụ sinh nhanh có thể không hỗ trợ đủ mọi mẫu kiểu. Kiểm bằng cách dùng thử gói trong một dự án TS sạch. 💭

### Đọc sâu

- [Vite: Building for production, Library mode](https://vite.dev/guide/build)
- [tsdown: Introduction](https://tsdown.dev/guide/)
- [publint](https://publint.dev/docs/)

---

## 3. Monorepo: pnpm workspaces, task graph, remote cache

### Cốt lõi

**Monorepo** (nhiều package trong một repo) giải quyết bài toán đổi đồng bộ: sửa API của `@acme/ui` và mọi app dùng nó trong cùng một PR. Cái giá là CI: nếu mỗi PR build và test **mọi** package thì thời gian tăng theo kích thước repo. Hai lớp công cụ:

**Lớp 1: package manager với workspace.** pnpm cần file `pnpm-workspace.yaml` ở gốc, liệt kê thư mục các package. Giao thức `workspace:` buộc pnpm chỉ phân giải về package trong workspace, không bao giờ lấy nhầm từ registry; khi pack hoặc publish, pnpm **thay** `workspace:*`, `workspace:^`, `workspace:~` bằng phiên bản thật ([pnpm workspaces](https://pnpm.io/workspaces)). **Catalogs** (định nghĩa trong `pnpm-workspace.yaml`) cho phép khai phiên bản một dependency ở một chỗ và các package tham chiếu tới đó, tránh mỗi app một phiên bản React ([pnpm settings](https://pnpm.io/settings)).

**Lớp 2: task runner có cache.** Turborepo, Nx dựng **task graph** (đồ thị việc): `build` của app phụ thuộc `build` của các package nó dùng. Trong Turborepo, `dependsOn: ["^build"]` nghĩa là "chờ task `build` của các **dependency** của package này chạy xong trước" ([Turborepo configuration](https://turborepo.dev/docs/reference/configuration)). Sau đó mỗi task được băm thành một **fingerprint** (dấu vân tay) từ đầu vào; trùng dấu vân tay thì không chạy lại mà khôi phục output và **phát lại log** từ lần chạy đầu ([Turborepo caching](https://turborepo.dev/docs/core-concepts/caching)). Những gì đi vào hash theo tài liệu Turborepo:

- **Global hash:** định nghĩa task trong `turbo.json`, thay đổi lockfile ảnh hưởng gốc workspace, nội dung các file `globalDependencies`, giá trị các biến trong `globalEnv`.
- **Task hash:** thay đổi lockfile ảnh hưởng package, `package.json` của package, và file thay đổi. `inputs` mặc định là **mọi file được git theo dõi** trong thư mục package.
- **Biến môi trường:** biến khai trong `env` đi vào hash; `passThroughEnv` chỉ cho task đọc được, **không** vào hash. Chế độ `strict` là mặc định: task chỉ thấy biến đã khai. Biến có tiền tố framework như `NEXT_PUBLIC_` được tự nhận diện (Framework Inference).

**Remote cache** đẩy output lên kho dùng chung, nên máy CI khác (hoặc máy đồng nghiệp) trúng cache ngay lần đầu chạy task đó. Turborepo nói rõ giả định nền: **task phải tất định** (cùng đầu vào cho cùng đầu ra), và chỉ file khai trong `outputs` mới được cache.

Nx có **affected**: chỉ chạy những gì bị thay đổi ảnh hưởng. Base mặc định là `main`, head là trạng thái file hiện tại; trên CI đặt bằng `--base`/`--head` hoặc `NX_BASE`/`NX_HEAD`. Bản Nx mới chọn **task** có input bị chạm thay vì mọi task của project bị chạm; cách cũ theo project vẫn còn qua `affected.legacy` ([Nx affected](https://nx.dev/docs/features/ci-features/affected)).

### Sơ đồ

```mermaid
flowchart TD
  subgraph G["Task graph khi chạy turbo run build cho app web"]
    UTB["utils: build"] --> UIB["ui: build"]
    UTB --> WB["web: build"]
    UIB --> WB
  end
  WB --> H["Tính hash: file của package, lockfile, biến trong env, hash của task phụ thuộc"]
  H --> C{"Có trong cache local hoặc remote?"}
  C -->|"Trúng"| R["Khôi phục outputs, phát lại log, không chạy"]
  C -->|"Trượt"| X["Chạy task, lưu outputs đã khai vào cache"]
```

> Ghi chú: trong sơ đồ, mũi tên đi từ việc phải chạy trước tới việc chạy sau. Turborepo viết quan hệ ngược lại trong `dependsOn`.

### Tình huống thực chiến

**A. Bản production gọi API staging dù build "thành công" (trúng cache sai).**

1. **Đo:** log CI hiện `cache hit, replaying logs` cho `web#build` ở job production. Mở bundle: URL API là của staging.
2. **Khoanh vùng:** `VITE_API_URL` khác nhau giữa job staging và production nhưng không khai trong `env` của task `build`, nên không vào hash: hai job có cùng hash và job production lấy output của staging. (Biến `VITE_` có thể được Framework Inference tự thêm nếu Turborepo nhận ra Vite; kiểm bằng `turbo run build --dry=json`: output liệt kê hash của từng task và các biến trong `env`, `passThroughEnv` ([turbo run](https://turborepo.dev/docs/reference/run)).)
3. **Sửa:** khai `env: ["VITE_API_URL"]` (hoặc dùng wildcard theo tiền tố) cho task `build`. Tốt hơn nữa: đừng nướng URL theo môi trường vào bundle (xem mục 6).
4. **Kiểm lại:** chạy `--dry=json` với hai giá trị khác nhau, hash phải khác nhau.

```jsonc
// turbo.json (minh họa)
{
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"],
      "env": ["VITE_*"]
    },
    "test": { "dependsOn": ["^build"], "outputs": [] },
    "lint": {}
  }
}
```

**B. Trúng cache nhưng thư mục `dist` trống khi deploy.**

Task `build` không khai `outputs` (hoặc khai sai đường dẫn), nên Turborepo không có file để khôi phục: tài liệu nói rõ không khai output thì không cache file. Sửa `outputs`, chạy lại với `--force` (bỏ qua cache có sẵn, chạy lại mọi task và ghi đè cache) để làm mới cache.

### Câu hỏi hay gặp

**Q1. Remote cache có thể làm hỏng production không? Khi nào?**
Có, khi hash thiếu một đầu vào thật sự ảnh hưởng output: biến môi trường không khai, file ngoài package mà build đọc tới, phiên bản công cụ ở máy không nằm trong lockfile, hoặc task không tất định (nhúng thời gian build). Hai bản khác nhau trùng hash thì bản sai được dùng lại.
- *Hỏi dồn:* "Phòng thế nào?" → Chế độ env strict (mặc định), khai `inputs`/`env` chính xác, không nhúng timestamp vào output, và chỉ cho CI của nhánh tin cậy **ghi** vào remote cache. 💭

**Q2. `workspace:*` khác gì `"^1.2.0"` khi package chưa phát hành?**
`workspace:*` buộc dùng bản trong repo, install sẽ fail nếu không tìm thấy thay vì lặng lẽ tải bản trên registry. Khi publish, pnpm thay bằng phiên bản thật nên người dùng ngoài nhận dependency bình thường.
- *Hỏi dồn:* "Vì sao lấy nhầm từ registry nguy hiểm?" → Bạn test với bản cũ trên npm mà tưởng là code mới; tệ hơn, nếu tên package nội bộ chưa đăng ký trên npm công khai thì kẻ xấu có thể đăng tên đó (dependency confusion, xem mục 12). 💭

**Q3. Khi nào monorepo không đáng?**
Khi các phần ít khi đổi cùng nhau, có chu kỳ phát hành và quyền truy cập khác nhau, hoặc team chưa sẵn sàng đầu tư CI có cache và affected. Monorepo không có công cụ thì CI chậm dần theo kích thước repo. 💭

### Bẫy và đánh đổi

- Bẫy: quên `outputs` → trúng cache mà không có file.
- Bẫy: biến môi trường ảnh hưởng build mà không vào hash → trúng cache sai môi trường.
- Bẫy: script `build` nhúng `Date.now()` hay commit SHA vào output khiến output khác nhau dù hash giống; cache vẫn trả bản cũ, và nếu SHA nằm trong input thì không bao giờ trúng cache.
- Đánh đổi: remote cache tăng tốc mạnh nhưng là bề mặt tấn công mới: ai ghi được cache là ghi được vào bản build của người khác. 💭
- Đánh đổi: affected dựa vào git diff; CI clone nông (`fetch-depth: 1`) sẽ không có base để so. Cần fetch đủ lịch sử cho nhánh base. 💭

### Đọc sâu

- [pnpm: Workspace](https://pnpm.io/workspaces)
- [Turborepo: Caching](https://turborepo.dev/docs/core-concepts/caching) và [Configuration reference](https://turborepo.dev/docs/reference/configuration)
- [Nx: Affected](https://nx.dev/docs/features/ci-features/affected)

---

## 4. Quản lý phiên bản và phát hành: changesets

### Cốt lõi

Khi monorepo phát hành nhiều package lên npm, câu hỏi khó không phải "publish thế nào" mà là "**ai quyết định bump bản gì, và changelog viết lúc nào**". Nếu để tới lúc phát hành, người phát hành phải đọc lại hàng chục PR để đoán thay đổi nào là breaking.

**Changesets** chuyển quyết định đó về đúng lúc viết code. Một **changeset** là một file Markdown có YAML frontmatter, liệt kê các package bị đổi và mức bump semver của từng cái (`major`, `minor`, `patch`), kèm phần tóm tắt dùng làm changelog ([Changesets, Getting started](https://changesets.dev/guide/getting-started)). Luồng làm việc:

- `changeset` (hoặc `changeset add`): người viết PR tạo file changeset.
- `changeset version`: cập nhật phiên bản package và changelog từ các changeset đang có; người phát hành xem lại rồi commit.
- `changeset publish`: phát hành các phiên bản mới, mặc định tạo git tag cho mỗi package dạng `pkg-name@X.Y.Z` ([Versioning and publishing](https://changesets.dev/guide/versioning-and-publishing)).

Tự động hóa bằng GitHub Action của Changesets: khi trên `main` còn changeset, action **tạo hoặc cập nhật một PR bump phiên bản**; khi không còn changeset và có package cần phát hành, action **publish**. Changesets bot nhắc thiếu changeset trong PR mà không chặn merge ([Automating Changesets](https://changesets.dev/guide/automating)).

Semver ở đây có hệ quả thực: bump `major` cho một package nội bộ kéo theo các package phụ thuộc phải đổi khoảng phiên bản. Vì vậy người viết PR, người hiểu thay đổi nhất, là người nên chọn mức bump 💭.

### Sơ đồ

```mermaid
sequenceDiagram
  participant Dev as Dev
  participant PR as Pull request
  participant Main as Nhánh main
  participant Act as Changesets Action
  participant Npm as npm registry
  Dev->>PR: code + file .changeset chọn minor cho ui
  PR->>Main: merge
  Main->>Act: push lên main
  Act->>Main: còn changeset, mở hoặc cập nhật PR bump phiên bản
  Note over Act,Main: PR này chứa phiên bản mới và changelog
  Main->>Act: merge PR bump phiên bản
  Act->>Npm: hết changeset, chạy changeset publish
  Act->>Main: tạo git tag ui@2.3.0
```

### Tình huống thực chiến

**Một bản `patch` của `@acme/ui` làm vỡ app của team khác.**

1. **Đo:** so diff giữa hai tag `ui@2.2.4` và `ui@2.2.5`: một prop bị đổi tên. Changelog chỉ ghi "fix button".
2. **Khoanh vùng:** file changeset của PR đó chọn `patch`; reviewer không xem file changeset vì nó nằm cuối diff.
3. **Sửa:** phát hành ngay `2.2.6` khôi phục prop cũ (deprecated), sau đó phát hành `3.0.0` cho thay đổi thật. Thêm quy ước review: file `.changeset` là một phần của review, và kiểm API công khai bằng công cụ so sánh API (ví dụ báo cáo API của `tsc` hoặc API Extractor) trong CI. 💭
4. **Kiểm lại:** PR đổi chữ ký export mà chỉ khai `patch` thì CI cảnh báo.

### Câu hỏi hay gặp

**Q1. Vì sao không tự sinh phiên bản từ commit message (conventional commits)?**
Được, và nhiều repo làm vậy. Changesets tách khỏi commit message: một PR nhiều commit chỉ cần một changeset, và tóm tắt viết cho người dùng thư viện thay vì cho người đọc git log. Chọn cách nào tùy team; quan trọng là quyết định bump nằm trong PR và được review. 💭
- *Hỏi dồn:* "App nội bộ không publish có cần changeset không?" → Thường không; changeset có ích cho package có người tiêu thụ ngoài PR đó.

**Q2. Phát hành bản thử (canary của thư viện) cho một PR thế nào?**
Changesets có **snapshot release**: phát hành để test mà không cập nhật phiên bản thật. Chạy `changeset version --snapshot` rồi `changeset publish --tag <tên>`; phiên bản có dạng `0.0.0-<tên>-<thời điểm>`. Tài liệu dặn luôn dùng tag (không thì cài mặc định sẽ lấy bản thử) và **không** push hay merge thay đổi phiên bản của lượt snapshot ([Changesets, Snapshot releases](https://changesets.dev/guide/snapshot-releases)).

### Bẫy và đánh đổi

- Bẫy: coi file changeset là thủ tục và chọn `patch` cho mọi thứ.
- Bẫy: phát hành bằng token cá nhân lưu trong secret lâu năm. Dùng trusted publishing (mục 12).
- Đánh đổi: thêm một bước cho mỗi PR; đổi lại changelog có chất lượng và quyết định semver được review.
- Đánh đổi: "fixed" hoặc "linked" packages (nhiều package chung phiên bản) đơn giản cho người dùng nhưng bump cả nhóm dù chỉ một package đổi.

### Đọc sâu

- [Changesets: Getting started](https://changesets.dev/guide/getting-started)
- [Changesets: Automating Changesets](https://changesets.dev/guide/automating)

---

## 5. Pipeline CI: các bước, cache, chạy song song, preview deploy

### Cốt lõi

Một pipeline CI cho frontend thường gồm: **cài dependency theo lockfile → lint, typecheck, unit test, build (song song) → e2e trên bản build → preview deploy → (sau merge) build production và deploy**. Ba quyết định quan trọng hơn danh sách bước:

**1. Cài đúng lockfile.** `npm ci` bắt buộc có `package-lock.json`, **thoát với lỗi** thay vì sửa lockfile nếu không khớp `package.json`, xóa `node_modules` cũ, và không bao giờ ghi vào `package.json` hay lockfile ([npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci)). pnpm tự bật `--frozen-lockfile` trên CI khi có lockfile ([pnpm install](https://pnpm.io/cli/install)). Lý do: CI phải cài đúng thứ đã được review, không tự nâng phiên bản.

**2. Cache đúng thứ.** `actions/setup-node` (v7) có input `cache` cho `npm`, `yarn`, `pnpm`; nó cache **dữ liệu package toàn cục** (store, cache của package manager), **không cache `node_modules`**, với khóa cache gồm hash của lockfile ([actions/setup-node](https://github.com/actions/setup-node)). Với npm, cache tự bật khi `package.json` khai package manager là npm; với yarn và pnpm phải khai `cache` thủ công. Ngoài dependency, còn cache được kết quả build (cache của bundler, cache Turborepo/Nx).

**3. Song song và hủy bản cũ.** Tách job độc lập (lint, typecheck, test, build) để chạy song song; chia test theo shard nếu bộ e2e dài. Đặt `concurrency` để mỗi nhánh chỉ có một lượt chạy: với `cancel-in-progress: true`, lượt đang chạy trong cùng group bị hủy khi có push mới; mặc định, lượt đang **chờ** trong group cũng bị thay ([GitHub Actions concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)). Đừng hủy lượt deploy production đang chạy giữa chừng; dùng biểu thức để chỉ hủy trên nhánh PR.

**Preview deploy theo PR** biến review code thành review sản phẩm: mỗi PR có URL chạy thật. Ví dụ Vercel tạo preview deployment khi push vào nhánh không phải production hoặc khi mở PR; mỗi deployment có URL riêng, có URL theo nhánh (luôn trỏ bản mới nhất của nhánh) và URL theo commit; preview dùng biến môi trường của môi trường Preview, không dùng của Production ([Vercel Environments](https://vercel.com/docs/deployments/environments)). Preview mặc định có `X-Robots-Tag: noindex` và có thể yêu cầu đăng nhập.

### Sơ đồ

```mermaid
flowchart LR
  PUSH["Push lên nhánh PR"] --> CC["concurrency: hủy lượt cũ của cùng nhánh"]
  CC --> INST["Cài theo lockfile, cache store của package manager"]
  INST --> L["lint"]
  INST --> T["typecheck"]
  INST --> U["unit test"]
  INST --> B["build"]
  B --> E1["e2e shard 1"]
  B --> E2["e2e shard 2"]
  B --> BUD["kiểm ngân sách bundle"]
  L --> GATE{"Tất cả xanh?"}
  T --> GATE
  U --> GATE
  E1 --> GATE
  E2 --> GATE
  BUD --> GATE
  GATE -->|"Có"| PV["Preview deploy, bình luận URL vào PR"]
  GATE -->|"Không"| BLOCK["Chặn merge"]
```

### Tình huống thực chiến

**CI của PR mất 25 phút, dev bắt đầu bỏ qua và merge khi "chắc là ổn".**

1. **Đo:** xem thời gian từng job và từng bước trong giao diện Actions. Ví dụ phát hiện: cài dependency 4 phút mỗi job (không có cache), e2e chạy tuần tự 14 phút, mọi job chạy nối tiếp.
2. **Khoanh vùng:** job nào trên **đường găng** (chuỗi dài nhất phải chờ)? Bước nào lặp lại ở nhiều job?
3. **Sửa:**
   - Bật `cache: pnpm` trong `setup-node`.
   - Tách lint, typecheck, test, build thành các job song song.
   - Build một lần, upload artifact, các shard e2e tải về dùng chung thay vì mỗi shard tự build.
   - Thêm `concurrency` hủy lượt cũ khi push mới.
   - Trong monorepo, chỉ chạy affected (mục 3).
4. **Kiểm lại:** so thời gian p50 và p90 của pipeline trước và sau trong vài ngày, không chỉ một lần chạy. 💭

```yaml
# .github/workflows/ci.yml (minh họa)
on: pull_request
concurrency:
  group: ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true
permissions:
  contents: read
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@<sha-đầy-đủ>      # ghim SHA, xem mục 12
      - uses: pnpm/action-setup@<sha-đầy-đủ>
      - uses: actions/setup-node@<sha-đầy-đủ>
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install                          # tự frozen-lockfile trên CI
      - run: pnpm build
      - uses: actions/upload-artifact@<sha-đầy-đủ>
        with: { name: dist, path: dist }
  e2e:
    needs: build
    strategy: { matrix: { shard: [1, 2, 3] } }
    runs-on: ubuntu-latest
    steps:
      - uses: actions/download-artifact@<sha-đầy-đủ>
        with: { name: dist, path: dist }
      - run: npx playwright test --shard=${{ matrix.shard }}/3
```

### Câu hỏi hay gặp

**Q1. Sao không cache luôn `node_modules` cho nhanh?**
`setup-node` chủ ý không làm vậy. `node_modules` phụ thuộc hệ điều hành, phiên bản Node và có thể chứa kết quả build native; khôi phục bản không khớp gây lỗi khó hiểu. Cache store của package manager rồi cài lại (nhanh vì không tải mạng) an toàn hơn. 💭
- *Hỏi dồn:* "Khóa cache nên gồm gì?" → Hash lockfile là tối thiểu (setup-node đã làm); thêm hệ điều hành và phiên bản Node nếu tự cache thứ phụ thuộc chúng.

**Q2. `npm install` trên CI thì sao, vẫn chạy mà?**
`npm install` có thể cập nhật lockfile cho khớp `package.json`, nghĩa là CI cài một cây dependency **chưa ai review**. `npm ci` fail khi không khớp, buộc người sửa phải commit lockfile mới vào PR.
- *Hỏi dồn:* "Lockfile có đủ chống tấn công chuỗi cung ứng không?" → Lockfile ghim phiên bản và hash, nhưng không bảo vệ khỏi một phiên bản độc **đã** được đưa vào lockfile. Xem mục 12.

**Q3. Preview deploy có rủi ro gì?**
Preview chạy code chưa review với một bộ biến môi trường nào đó: nếu preview dùng chung secret hay database với production, một PR có thể đọc hoặc ghi dữ liệu thật. Preview phải có biến riêng trỏ tới tài nguyên không phải production. Thêm nữa, PR từ fork không nên tự động deploy kèm secret (mục 12). 💭
- *Hỏi dồn:* "Preview có bị Google index không?" → Vercel thêm `X-Robots-Tag: noindex` cho preview, trừ khi phục vụ preview qua custom domain gán cho nhánh; khi đó phải tự bảo vệ.

### Bẫy và đánh đổi

- Bẫy: `cancel-in-progress: true` trên workflow deploy production: hủy giữa chừng có thể để môi trường ở trạng thái nửa cũ nửa mới. Chỉ hủy trên PR.
- Bẫy: e2e chạy trên dev server thay vì bản build production; bỏ sót lỗi chỉ có sau minify, tách chunk.
- Bẫy: test chập chờn (flaky) được xử lý bằng "chạy lại cho xanh". Mỗi lần chạy lại dạy team bỏ qua tín hiệu đỏ. 💭
- Đánh đổi: nhiều job song song nhanh hơn nhưng tốn phút CI hơn (mỗi job tự checkout, cài đặt).
- Đánh đổi: chặn merge theo ngân sách bundle hay Lighthouse ([hieu-nang, mục 10](hieu-nang.md#10-performance-budget-trong-ci)) bảo vệ hiệu năng nhưng thêm thời gian và nhiễu.

### Đọc sâu

- [actions/setup-node](https://github.com/actions/setup-node)
- [GitHub Docs: Control the concurrency of workflows and jobs](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)
- [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci)

---

## 6. Artifact bất biến, cấu hình theo môi trường và secret

### Cốt lõi

**Build một lần, promote qua các môi trường.** Artifact (bundle, image) được build một lần sau khi merge, rồi **chính artifact đó** đi qua staging tới production; chỉ cấu hình là khác. Lý do: cái bạn test trên staging phải là cái chạy trên production, từng byte. Build lại cho mỗi môi trường mở cửa cho khác biệt: dependency được phân giải lại, cache khác, thời điểm khác. Đây là tinh thần build, release, run của Twelve-Factor ở mục 0.

Nhưng frontend có một cái bẫy riêng: **biến môi trường lúc build bị nướng vào bundle**.

- Vite: `import.meta.env` được **thay tĩnh lúc build**; chỉ biến có tiền tố `VITE_` lộ ra mã client, và Vite cảnh báo biến `VITE_*` **không được** chứa thông tin nhạy cảm như API key ([Vite, Env variables and modes](https://vite.dev/guide/env-and-mode)).
- Next.js: biến `NEXT_PUBLIC_` được **inline lúc `next build`**. Tài liệu nói thẳng: nếu promote một bản build qua nhiều môi trường hay deploy **một Docker image cho nhiều môi trường**, mọi biến `NEXT_PUBLIC_` bị **đóng băng** ở giá trị lúc build. Muốn giá trị theo môi trường lúc chạy, phải tự làm API trả cấu hình cho client. Ngược lại, code server đọc `process.env` trong lúc render động thì lấy giá trị lúc chạy, nên "một image promote qua nhiều môi trường" là được ([Next.js Environment variables](https://nextjs.org/docs/app/guides/environment-variables)). Truy cập động như `process.env[varName]` không được inline.

Vậy với SPA tĩnh muốn build một lần, cấu hình theo môi trường (URL API, key analytics công khai, cờ tính năng) phải được **nạp lúc chạy**: một file `/config.json` do môi trường cung cấp, hoặc server chèn vào HTML. Đánh đổi là thêm một request hoặc một bước xử lý HTML 💭.

**Secret không bao giờ vào bundle.** Mọi thứ trong bundle client là công khai: ai cũng tải và đọc được. "Biến môi trường" không có nghĩa là "bí mật". Secret (khóa API trả phí, khóa ký, mật khẩu DB) chỉ sống ở server, serverless function hoặc BFF; client gọi qua đó. Vite cũng khuyên thêm `*.local` vào `.gitignore` vì `.env.*.local` là nơi giữ giá trị nhạy cảm cục bộ.

### Sơ đồ

```mermaid
flowchart TD
  M["Merge vào main"] --> B["Build một lần: dist hoặc image, gắn release ID"]
  B --> S["Staging"]
  B --> P["Production"]
  CS["config staging: API, flag"] --> S
  CP["config production: API, flag"] --> P
  subgraph BAD["Cách sai thường gặp"]
    B1["Build với VITE_API_URL staging"] --> X1["Bundle staging"]
    B2["Build lại với VITE_API_URL production"] --> X2["Bundle production, KHÁC bản đã test"]
  end
```

```mermaid
flowchart TD
  V{"Giá trị này là gì?"} -->|"Bí mật: khóa trả phí, khóa ký, mật khẩu"| SV["Chỉ ở server, function, BFF. Không bao giờ có tiền tố VITE_ hay NEXT_PUBLIC_"]
  V -->|"Công khai nhưng đổi theo môi trường"| RT["Nạp lúc chạy: config.json hoặc server chèn vào HTML"]
  V -->|"Công khai và giống mọi môi trường"| BT["Được nướng lúc build"]
```

### Tình huống thực chiến

**Một khóa API của dịch vụ bản đồ (tính tiền theo lượt) bị dùng trộm, hóa đơn tăng vọt.**

1. **Đo:** mở bundle production, tìm chuỗi khóa: có trong một chunk, vì biến tên `VITE_MAPS_KEY`.
2. **Khoanh vùng:** khóa này là loại "server key" (không giới hạn domain), không phải loại dành cho trình duyệt.
3. **Sửa:**
   - **Thu hồi (rotate) khóa ngay.** Khóa đã lộ coi như mất, xóa khỏi code không đủ, vì bundle cũ và các bản lưu ở CDN vẫn còn khóa.
   - Chuyển lời gọi sang một endpoint server giữ khóa mới.
   - Nếu dịch vụ có khóa dành cho trình duyệt thì dùng loại đó kèm giới hạn theo domain.
   - Thêm bước quét secret trên bundle và repo vào CI. 💭
4. **Kiểm lại:** `grep` toàn bộ `dist` theo mẫu khóa trong CI, fail nếu thấy.

```js
// SPA build một lần: nạp cấu hình lúc chạy (minh họa)
async function loadConfig() {
  const res = await fetch('/config.json', { cache: 'no-store' }); // file do môi trường cung cấp, không có hash
  if (!res.ok) throw new Error(`Không tải được cấu hình: ${res.status}`);
  return res.json(); // { apiUrl, sentryDsn, flags } — chỉ giá trị CÔNG KHAI
}
loadConfig().then((config) => startApp(config));
```

### Câu hỏi hay gặp

**Q1. "Build once, deploy many" với Next.js có được không khi dùng `NEXT_PUBLIC_`?**
Không trọn vẹn: giá trị `NEXT_PUBLIC_` bị đóng băng lúc build, tài liệu Next.js nói rõ. Cách làm: giá trị theo môi trường thì đọc ở server lúc render động hoặc qua API cấu hình; chỉ để `NEXT_PUBLIC_` cho giá trị giống mọi môi trường.
- *Hỏi dồn:* "Standalone output có mang theo file `.env` không?" → Có: nếu `next build` đọc `.env` hoặc `.env.production` thì bản copy nằm trong `.next/standalone` và làm giá trị mặc định lúc chạy. Next.js khuyên chỉ để giá trị không bí mật trong đó, ví dụ Docker của họ loại `.env` khỏi build context bằng `.dockerignore` ([Next.js output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)).

**Q2. DSN của Sentry, key của analytics có phải secret không?**
Chúng được thiết kế để nằm trong client: lộ ra không cho quyền đọc dữ liệu. Nhưng vẫn có thể bị lạm dụng để gửi rác vào project, nên dịch vụ thường có lọc theo domain và giới hạn tần suất. Câu hỏi đúng là "lộ ra thì kẻ xấu làm được gì", không phải "có phải biến môi trường không". 💭

**Q3. Promote một preview lên production có phải "build once" không?**
Tùy nền tảng, phải đọc kỹ. Ví dụ Vercel: "Promote to Production" từ một preview **build lại** với biến Production; muốn promote **không build lại** thì dùng staged production deployment rồi promote ([Vercel Environments](https://vercel.com/docs/deployments/environments)). Phỏng vấn hay hỏi chính chỗ này để xem bạn có kiểm hành vi thật hay chỉ tin tên nút.

### Bẫy và đánh đổi

- Bẫy: đặt tiền tố `VITE_`/`NEXT_PUBLIC_` cho một secret "để code chạy được". Tiền tố chính là lệnh "công khai biến này".
- Bẫy: xóa secret khỏi code mà không thu hồi: bundle cũ, cache CDN, lịch sử git vẫn giữ.
- Bẫy: commit `.env.production` có giá trị thật. Dùng secret store của CI hoặc nền tảng.
- Đánh đổi: cấu hình lúc chạy cho phép build một lần nhưng thêm một request trước khi app khởi động, và mất khả năng tree shake theo cờ lúc build.
- Đánh đổi: nướng cấu hình lúc build cho bundle nhỏ và không cần request, nhưng mỗi môi trường một bản build khác nhau.

### Đọc sâu

- [Vite: Env variables and modes](https://vite.dev/guide/env-and-mode)
- [Next.js: Environment variables](https://nextjs.org/docs/app/guides/environment-variables)
- [The Twelve-Factor App: Build, release, run](https://12factor.net/build-release-run)

---

## 7. Chiến lược deploy: blue-green, canary, rollback, feature flag

### Cốt lõi

Ba kỹ thuật giảm rủi ro khi tung ra, cần phân biệt rõ:

- **Blue-green:** hai môi trường production giống nhau nhất có thể; một cái đang nhận traffic, cái kia nhận bản mới và được kiểm lần cuối, rồi **chuyển router** để mọi request sang cái mới. Rollback nhanh: chuyển router về. Khó nhất là **database**: hai phiên bản app phải cùng làm việc được với một schema, nên thay đổi schema tách ra deploy riêng, trước hết làm schema hỗ trợ cả bản cũ và bản mới ([Fowler, BlueGreenDeployment](https://martinfowler.com/bliki/BlueGreenDeployment.html)).
- **Canary:** đưa bản mới cho **một nhóm nhỏ** người dùng trước rồi mở rộng dần; nhóm có thể chọn ngẫu nhiên, nhân viên nội bộ trước, hoặc theo hồ sơ người dùng. Rollback là đưa người dùng về bản cũ. Canary để phát hiện hồi quy, **khác với A/B test** (kiểm giả thuyết sản phẩm), và Fowler khuyên đừng trộn hai mục đích. Cái giá là phải chạy nhiều phiên bản cùng lúc ([Fowler, CanaryRelease](https://martinfowler.com/bliki/CanaryRelease.html)).
- **Feature flag (feature toggle):** code mới đã deploy nhưng bị tắt; bật bằng cấu hình. Fowler chia bốn loại: **release toggle** (giấu tính năng chưa xong, nên sống không quá một hai tuần), **experiment toggle** (A/B, rất động), **ops toggle** (kill switch, đổi phải cực nhanh), **permissioning toggle** (tính năng theo gói, sống lâu, quyết định theo từng request). Flag là **hàng tồn kho có chi phí lưu kho**: phải gỡ khi xong, có team đặt hạn hết hạn hoặc giới hạn số flag ([Fowler, Feature Toggles](https://martinfowler.com/articles/feature-toggles.html)).

Với frontend, có một điểm khác backend: **người dùng giữ phiên bản cũ trong tab**. Canary ở tầng server không kiểm soát được JS đã tải trong trình duyệt; tab mở từ hôm qua vẫn chạy bundle hôm qua. Vì vậy API phải tương thích ngược với ít nhất bản client trước, và feature flag phía client nên đọc lúc chạy chứ không nướng lúc build 💭. Phần version skew nằm ở mục 8.

**Rollback** của frontend tĩnh thường chỉ là trỏ HTML về bản trước, vì asset có hash vẫn còn (nếu bạn không xóa). Rollback **không** quay lui được: dữ liệu đã ghi theo định dạng mới, migration database, email đã gửi. Đó là lý do thay đổi phá vỡ nên đi kiểu "mở rộng rồi thu hẹp" (expand/contract, Fowler gọi là parallel change) 💭.

### Sơ đồ

```mermaid
stateDiagram-v2
  [*] --> DaDeploy: artifact lên production, flag tắt
  DaDeploy --> NoiBo: bật cho nhân viên
  NoiBo --> Canary5: chỉ số ổn, bật 5 phần trăm
  Canary5 --> Canary25: lỗi và Web Vitals không xấu đi
  Canary25 --> ToanBo: vẫn ổn
  Canary5 --> TatFlag: lỗi tăng, tắt flag trong vài giây
  Canary25 --> TatFlag: lỗi tăng
  TatFlag --> DaDeploy: sửa, deploy lại
  ToanBo --> GoFlag: ổn định, xóa flag và nhánh code cũ
  GoFlag --> [*]
```

```mermaid
flowchart LR
  subgraph BG["Blue-green"]
    R1["Router"] -->|"100%"| BLUE["Blue: bản cũ"]
    R1 -.->|"chuyển một lần"| GREEN["Green: bản mới"]
  end
  subgraph CN["Canary"]
    R2["Router"] -->|"95%"| OLD["Bản cũ"]
    R2 -->|"5%"| NEW["Bản mới"]
  end
```

### Tình huống thực chiến

**Bản checkout mới tăng tỉ lệ lỗi thanh toán, phát hiện sau 20 phút.**

1. **Đo:** dashboard lỗi lọc theo release cho thấy lỗi mới chỉ xuất hiện ở release mới; số đơn thành công mỗi phút giảm.
2. **Khoanh vùng:** tính năng nằm sau release toggle `new-checkout` đang bật 25%; lỗi chỉ ở nhóm bật flag.
3. **Sửa:** tắt flag (vài giây, không cần deploy). Nếu không có flag: rollback bằng cách trỏ về release trước. Sau đó sửa lỗi, deploy, bật lại từ nhóm nhỏ.
4. **Kiểm lại:** tỉ lệ lỗi về mức cũ trên cùng dashboard. Rút kinh nghiệm: đặt cảnh báo tự động theo tỉ lệ lỗi của release mới so với release cũ để phát hiện trong vài phút thay vì 20. 💭

```ts
// Đọc flag lúc chạy, có giá trị mặc định an toàn (minh họa)
const enabled = flags.isEnabled('new-checkout', { userId, defaultValue: false });
return enabled ? <NewCheckout /> : <LegacyCheckout />;
// Quy ước Fowler: tắt flag = hành vi cũ. Test cả hai trạng thái, không test mọi tổ hợp.
```

### Câu hỏi hay gặp

**Q1. Blue-green và canary khác nhau ở đâu, chọn cái nào?**
Blue-green chuyển toàn bộ traffic một lần, rollback bằng chuyển lại, cần gấp đôi hạ tầng trong lúc chuyển. Canary chuyển dần, phát hiện lỗi khi mới ảnh hưởng một phần nhỏ, nhưng phải chạy nhiều phiên bản cùng lúc và cần chỉ số đủ nhạy để thấy lỗi ở nhóm nhỏ. Với frontend tĩnh trên CDN, "blue-green" thường chỉ là đổi con trỏ HTML; canary thường làm bằng feature flag hoặc định tuyến ở edge. 💭
- *Hỏi dồn:* "Database thì sao?" → Cả hai đều cần schema tương thích hai phiên bản; tách migration ra deploy trước (mở rộng), deploy code, sau cùng mới dọn (thu hẹp).

**Q2. Feature flag có nhược điểm gì?**
Mỗi flag nhân đôi số trạng thái cần test; flag quên gỡ thành nợ kỹ thuật và mã chết; flag đánh giá ở client có thể làm nhấp nháy giao diện nếu tải muộn; flag lộ tên tính năng chưa công bố trong bundle. Fowler khuyên test cấu hình sẽ chạy production và cấu hình dự phòng khi tắt flag, không cố test mọi tổ hợp.
- *Hỏi dồn:* "Flag đánh giá ở server hay client?" → Server (hoặc edge) tránh nhấp nháy và không lộ quy tắc nhắm đối tượng; client linh hoạt hơn cho SPA tĩnh. Có thể đánh giá ở server rồi gửi kết quả xuống trong HTML. 💭

**Q3. Rollback frontend có luôn an toàn không?**
Không. Nếu bản mới đã ghi dữ liệu theo định dạng mới vào `localStorage`, IndexedDB hay server, bản cũ có thể không đọc được. Nếu đã xóa asset của bản cũ khỏi CDN, rollback trỏ HTML về file không còn. Thiết kế để bản cũ đọc được dữ liệu của bản mới, hoặc có version trong dữ liệu lưu phía client. 💭

### Bẫy và đánh đổi

- Bẫy: canary không có chỉ số so sánh theo release, nên "canary" chỉ là deploy chậm hơn.
- Bẫy: dùng chung một hệ thống cho release toggle và experiment toggle mà không phân biệt vòng đời; flag thí nghiệm bị quên vì "có thể cần lại".
- Bẫy: flag nướng lúc build (`VITE_FEATURE_X=true`) → muốn tắt phải build và deploy lại, mất tác dụng kill switch.
- Đánh đổi: flag cho phép tách deploy khỏi release nhưng thêm độ phức tạp ở code và test.
- Đánh đổi: canary theo phần trăm ngẫu nhiên mỗi request làm người dùng nhảy qua lại giữa hai phiên bản; phải gắn theo người dùng hoặc phiên (sticky). 💭

### Đọc sâu

- [Martin Fowler: Blue Green Deployment](https://martinfowler.com/bliki/BlueGreenDeployment.html)
- [Martin Fowler: Canary Release](https://martinfowler.com/bliki/CanaryRelease.html)
- [martinfowler.com: Feature Toggles](https://martinfowler.com/articles/feature-toggles.html)

---

## 8. Deploy SPA tĩnh lên CDN và version skew

### Cốt lõi

Deploy một SPA tĩnh (thư mục `dist` của Vite) lên object storage + CDN nghe đơn giản, nhưng có ba quyết định mà senior phải nói được.

**1. Hai loại file, hai chính sách cache.** Asset có hash nội dung trong tên (`app.3f9a.js`) cache rất lâu và `immutable`; HTML thì `no-cache` để luôn xác thực lại. Chi tiết directive và lý do nằm ở [hieu-nang, mục 8](hieu-nang.md#8-http-caching-cdn-và-bfcache), không lặp ở đây. Hệ quả cho deploy: **HTML là con trỏ**, đổi HTML là đổi phiên bản.

**2. Thứ tự upload và giữ asset cũ.**
- Upload **asset trước, HTML sau cùng**. Nếu HTML mới lên trước, người dùng tải HTML trỏ tới chunk chưa tồn tại.
- **Không xóa asset cũ ngay.** Tab đang mở vẫn giữ HTML cũ và sẽ xin chunk cũ khi chuyển route. Vite nói rõ lỗi tải module động sau deploy là do hosting xóa asset của bản trước, và khuyên HTML `Cache-Control: no-cache` ([Vite build, Load error handling](https://vite.dev/guide/build)). Cách bắt lỗi phía client (`vite:preloadError`, reload một lần) ở [js-runtime mục 8](js-runtime.md#8-module-esm-dual-package-tree-shaking-chunk-lỗi-import-vòng). 💭 Giữ asset của vài bản gần nhất và dọn theo chính sách.
- Sau khi upload, **purge cache CDN cho HTML** (nếu CDN có cache HTML với `s-maxage`).

**3. SPA fallback.** Router phía client dùng đường dẫn như `/orders/42`, nhưng không có file nào ở đó. Host phải **rewrite** mọi đường không khớp file về `/index.html` (ví dụ cấu hình Firebase Hosting trong tài liệu Vite dùng `"destination": "/index.html"`, [Vite static deploy](https://vite.dev/guide/static-deploy)). Cẩn thận: rewrite cả request tới `/assets/chunk-cu.js` đã bị xóa sẽ trả **HTML với mã 200** cho một request JS, và trình duyệt báo lỗi MIME khó hiểu thay vì 404 💭. Chỉ rewrite các đường không có phần mở rộng file, hoặc loại trừ thư mục asset. Và: `vite preview` chỉ để xem bản build ở máy, **không phải server production**.

**Version skew** (lệch phiên bản) là khi client và server chạy hai phiên bản khác nhau: client cũ gửi request kiểu cũ tới server mới. Với SPA thuần gọi API, phải giữ API tương thích ngược. Với framework có server (Next.js, SvelteKit, Nuxt), một số nền tảng làm **version locking**: ví dụ Skew Protection của Vercel gắn deployment ID vào request do framework tạo (asset, điều hướng phía client, prefetch, Server Actions) qua `?dpl=`, header `x-deployment-id` hoặc cookie `__vdpl`, và định tuyến về đúng deployment đã phục vụ trang. Nó **không** ghim điều hướng tải lại toàn trang, có thời hạn tối đa (mặc định 12 giờ ở gói Pro, 1 ngày ở Enterprise), và chỉ có ở gói Pro và Enterprise ([Vercel Skew Protection](https://vercel.com/docs/skew-protection)).

### Sơ đồ

```mermaid
sequenceDiagram
  participant CI as CI deploy
  participant S as Object storage
  participant CDN as CDN
  participant T as Tab đang mở bản cũ
  CI->>S: 1. upload assets mới có hash, giữ nguyên assets cũ
  CI->>S: 2. upload index.html mới, no-cache
  CI->>CDN: 3. purge index.html
  T->>CDN: chuyển route, xin chunk cũ theo HTML cũ
  CDN-->>T: 200, chunk cũ vẫn còn
  Note over T: Lần tải lại sau sẽ nhận HTML mới
  CI->>S: 4. vài ngày sau, dọn assets không còn bản nào tham chiếu
```

```mermaid
flowchart TD
  REQ["Request tới CDN"] --> F{"Đường dẫn khớp một file?"}
  F -->|"Có"| FILE["Trả file với header cache tương ứng"]
  F -->|"Không"| EXT{"Có phần mở rộng như .js, .css, .png?"}
  EXT -->|"Có"| N404["Trả 404 thật, để client biết chunk đã mất"]
  EXT -->|"Không"| IDX["Rewrite về index.html, no-cache"]
```

### Tình huống thực chiến

**Sau mỗi lần deploy, Sentry nhận một đợt lỗi `Failed to fetch dynamically imported module` và "Expected a JavaScript module script but the server responded with a MIME type of text/html".**

1. **Đo:** lỗi tập trung trong khoảng một giờ sau deploy, ở phiên đã mở trước thời điểm deploy (xem thời gian bắt đầu phiên trong event).
2. **Khoanh vùng:** script deploy dùng lệnh đồng bộ thư mục có cờ xóa file không còn trong `dist` mới, nên chunk cũ bị xóa. Rule SPA fallback rewrite **mọi** 404 về `index.html`, nên request chunk cũ nhận HTML với mã 200, gây lỗi MIME.
3. **Sửa:** bỏ cờ xóa khi đồng bộ; thêm job dọn asset quá N ngày và không thuộc K bản gần nhất. Giới hạn rewrite cho đường không có phần mở rộng. Upload HTML cuối cùng. Phía client: bắt `vite:preloadError` và reload có kiểm soát (js-runtime mục 8). 💭
4. **Kiểm lại:** mở một tab, deploy bản mới, chuyển route trong tab cũ: chunk cũ vẫn tải được. Request một file `.js` không tồn tại phải trả 404.

### Câu hỏi hay gặp

**Q1. Tại sao người dùng "vẫn thấy bản cũ" sau deploy?**
Thường là HTML bị cache: không có `Cache-Control` nên trình duyệt cache theo heuristic, hoặc CDN cache HTML mà không purge, hoặc service worker phục vụ bản cũ. Asset có hash không gây chuyện này vì tên đổi theo nội dung. Kiểm bằng header của response HTML trong DevTools. (Chi tiết heuristic ở hieu-nang mục 8.)
- *Hỏi dồn:* "Có service worker thì sao?" → Service worker thường cache shell HTML; cần chiến lược cập nhật (phát hiện bản mới, báo người dùng tải lại) thay vì để nó phục vụ bản cũ vô thời hạn. 💭

**Q2. Version skew là gì và giải quyết ở đâu?**
Client và server khác phiên bản trong cùng một phiên dùng. Ba tầng: giữ API và định dạng dữ liệu tương thích ngược (bắt buộc); giữ asset cũ đủ lâu; và nếu nền tảng hỗ trợ, ghim request của phiên về deployment đã phục vụ nó. Ghim có giới hạn: hết thời hạn hoặc deployment bị xóa thì request đi về bản mới nhất.
- *Hỏi dồn:* "Có nên ép người dùng tải lại khi có bản mới?" → Ép tải lại giữa lúc đang điền form là trải nghiệm tệ. Thường báo "có phiên bản mới" và tải lại ở lần điều hướng tiếp theo. 💭

**Q3. Deploy dưới đường dẫn con (`example.com/app/`) cần gì?**
Đặt `base` của Vite thành `'/app/'` để đường dẫn asset được viết lại; khi cần ghép URL lúc chạy, dùng `import.meta.env.BASE_URL` ([Vite build, Public base path](https://vite.dev/guide/build)). Router phía client cũng phải biết basename.

### Bẫy và đánh đổi

- Bẫy: đồng bộ thư mục kèm xóa file cũ ngay khi deploy.
- Bẫy: SPA fallback trả `index.html` với 200 cho cả request asset bị thiếu.
- Bẫy: upload HTML trước asset → vài giây người dùng nhận HTML trỏ tới file chưa có.
- Bẫy: dùng `vite preview` làm server production.
- Đánh đổi: giữ asset cũ lâu tốn dung lượng và kéo dài thời gian mã có lỗ hổng còn tải được; giữ ngắn thì tab mở lâu gặp lỗi chunk. 💭
- Đánh đổi: ghim phiên bản giảm lỗi skew nhưng để người dùng ở lại bản cũ lâu hơn, kể cả bản có lỗi; Vercel có ngưỡng để chặn deployment lỗi khỏi được ghim.

### Đọc sâu

- [Vite: Deploying a static site](https://vite.dev/guide/static-deploy)
- [Vercel: Skew Protection](https://vercel.com/docs/skew-protection)
- [Industrial Empathy: Version skew](https://www.industrialempathy.com/posts/version-skew/)

---

## 9. Container: Docker multi-stage cho app SSR Node

### Cốt lõi

App SSR (Next.js, Remix/React Router, Nuxt) cần một tiến trình Node chạy liên tục, nên khi không dùng nền tảng serverless, nó thường được đóng gói thành **container image**. Mức khái niệm cần nắm:

**Multi-stage build.** Dockerfile có nhiều `FROM`, mỗi `FROM` là một stage; stage sau dùng `COPY --from=<stage>` lấy đúng thứ cần từ stage trước. Image cuối chỉ chứa những gì được copy vào, công cụ build và file trung gian bị bỏ lại. Đặt tên stage bằng `AS`; `--target` dừng ở một stage; BuildKit chỉ build các stage mà stage đích phụ thuộc ([Docker multi-stage builds](https://docs.docker.com/build/building/multi-stage/)).

**Thứ tự layer quyết định cache.** Đổi một bước thì mọi bước sau phải chạy lại, nên bước đắt và ít đổi để trên: copy file khai báo dependency và cài trước, copy mã nguồn sau. Giữ build context nhỏ bằng `.dockerignore`; dùng cache mount (`RUN --mount=type=cache,...`) cho thư mục cache của package manager ([Docker, Optimize cache usage](https://docs.docker.com/build/cache/optimize/)).

**Next.js standalone.** `output: 'standalone'` tạo `.next/standalone` chứa `server.js` tối thiểu và chỉ phần `node_modules` cần thiết (nhờ file tracing), deploy được mà không cần cài lại `node_modules`. Nó **không copy** `public` và `.next/static` (Next.js cho rằng nên để CDN phục vụ); muốn `server.js` tự phục vụ thì copy thủ công. Cổng và host đặt qua `PORT`, `HOSTNAME` ([Next.js output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)).

**Chạy Node trong container đúng cách** (theo best practices của image Node chính thức, [docker-node BestPractices](https://github.com/nodejs/docker-node/blob/main/docs/BestPractices.md)):
- Chạy bằng user `node` (uid 1000) có sẵn trong image, không chạy root.
- Node không được thiết kế để chạy làm **PID 1**; dùng `docker run --init` hoặc thêm Tini để xử lý tín hiệu.
- `CMD ["node", "server.js"]` thay vì `npm start`, để `SIGTERM`/`SIGINT` tới thẳng tiến trình Node.
- `NODE_ENV=production`.

Tín hiệu quan trọng vì orchestrator (Kubernetes, ECS) gửi `SIGTERM` khi cuộn bản mới: app phải ngừng nhận request mới, xử lý xong request đang dở rồi thoát (graceful shutdown). Không bắt được tín hiệu thì sau một khoảng chờ tiến trình bị giết cứng, request đang dở bị cắt.

### Sơ đồ

```mermaid
flowchart LR
  subgraph DEPS["Stage deps"]
    D1["COPY package.json, lockfile"] --> D2["pnpm install --frozen-lockfile, cache mount"]
  end
  subgraph BUILD["Stage build"]
    B1["COPY --from=deps node_modules"] --> B2["COPY mã nguồn"]
    B2 --> B3["next build, output standalone"]
  end
  subgraph RUN["Stage runner, image cuối"]
    R1["Base image Node bản slim"] --> R2["COPY --from=build .next/standalone"]
    R2 --> R3["COPY public và .next/static nếu không dùng CDN"]
    R3 --> R4["USER node, CMD node server.js"]
  end
  DEPS --> BUILD --> RUN
```

### Tình huống thực chiến

**Mỗi lần rolling deploy, vài phần trăm request trả 502 trong khoảng 30 giây.**

1. **Đo:** log của load balancer: 502 tập trung đúng lúc pod cũ bị dừng. Log app không có dòng "shutting down".
2. **Khoanh vùng:** Dockerfile dùng `CMD ["npm", "start"]`: theo best practices của image Node, npm có thể không chuyển tín hiệu, Node không nhận `SIGTERM`, tới hết thời gian chờ thì bị giết, request đang dở bị cắt.
3. **Sửa:** đổi sang `CMD ["node", "server.js"]`, chạy với `--init` hoặc Tini, thêm handler `SIGTERM` để đóng server sau khi xử lý xong request đang dở. Cấu hình readiness probe để load balancer ngừng gửi request mới trước khi tiến trình thoát. 💭
4. **Kiểm lại:** chạy tải nhẹ liên tục trong lúc rolling deploy, đếm 502 về 0.

```dockerfile
# Dockerfile cho Next.js standalone (minh họa, chưa chạy)
FROM node:22-slim AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,target=/pnpm-store pnpm install --frozen-lockfile --store-dir /pnpm-store

FROM node:22-slim AS build
WORKDIR /app
RUN corepack enable
COPY --from=deps /app/node_modules ./node_modules
COPY . .                     # .dockerignore loại .env, .git, node_modules
RUN pnpm build               # next.config: output: 'standalone'

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
CMD ["node", "server.js"]    # chạy container với --init hoặc thêm Tini
```

### Câu hỏi hay gặp

**Q1. Multi-stage giải quyết vấn đề gì?**
Tách môi trường build (compiler, devDependencies, mã nguồn) khỏi môi trường chạy. Image cuối nhỏ hơn, ít bề mặt tấn công hơn, không mang mã nguồn và công cụ build. Đồng thời các stage được cache riêng: đổi mã nguồn không làm cài lại dependency nếu thứ tự layer đúng.
- *Hỏi dồn:* "Secret cần lúc build (token npm private) thì đưa vào sao?" → Không dùng `ARG`/`ENV` vì có thể nằm lại trong lịch sử image; dùng secret mount của BuildKit để secret chỉ có trong lúc chạy bước đó. 💭

**Q2. Vì sao không chạy Node làm PID 1, vì sao không dùng `npm start`?**
PID 1 trong Linux có hành vi đặc biệt với tín hiệu, Node không được thiết kế cho vai trò đó; best practices của image Node khuyên `--init` hoặc Tini. `npm start` thêm một tiến trình trung gian có thể nuốt `SIGTERM`, nên app không có cơ hội tắt êm.
- *Hỏi dồn:* "Tắt êm gồm những gì?" → Ngừng nhận kết nối mới, chờ request đang dở xong (có hạn), đóng kết nối DB, rồi thoát. 💭 Phần tắt êm khi gặp lỗi nằm ở [js-runtime, mục 7](js-runtime.md#7-xử-lý-lỗi-unhandled-rejection-lỗi-client-bọc-lỗi).

**Q3. Asset tĩnh của app SSR nên phục vụ từ container hay CDN?**
CDN: Next.js standalone không copy `.next/static` mặc định chính vì lý do này. Container chỉ nên lo render. Nếu phục vụ từ container phía sau CDN, vẫn cần header cache đúng và nhớ vấn đề version skew khi nhiều phiên bản container chạy cùng lúc trong rolling deploy (pod mới không có chunk của pod cũ). 💭

### Bẫy và đánh đổi

- Bẫy: `COPY . .` trước khi cài dependency → mỗi lần sửa một dòng code là cài lại toàn bộ.
- Bẫy: không có `.dockerignore` → `.env`, `.git`, `node_modules` của máy dev vào build context, thậm chí vào image.
- Bẫy: rolling deploy nhiều phiên bản cùng phục vụ asset từ container: HTML từ pod mới, chunk xin vào pod cũ → 404. Dùng CDN cho asset hoặc sticky session. 💭
- Đánh đổi: base image slim hoặc distroless nhỏ và ít lỗ hổng hơn nhưng khó debug (không có shell). 💭
- Đánh đổi: tự vận hành container cho toàn quyền (thời gian chạy dài, WebSocket, bộ nhớ lớn) nhưng phải tự lo scale, vá base image, tắt êm.

### Đọc sâu

- [Docker: Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)
- [Next.js: output standalone](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)
- [nodejs/docker-node: Best practices](https://github.com/nodejs/docker-node/blob/main/docs/BestPractices.md)

---

## 10. Edge và serverless: cold start, giới hạn runtime

### Cốt lõi

**Serverless function** (AWS Lambda, Vercel Functions, Netlify Functions) chạy code theo request trong môi trường do nền tảng quản lý, tự scale, tính tiền theo lượt chạy. Cái giá đầu tiên là **cold start**. Theo AWS, khi chưa có môi trường sẵn, Lambda phải tải code, khởi động môi trường và chạy **code khởi tạo nằm ngoài handler** (giai đoạn Init); hai bước đầu thường được gọi là cold start. Môi trường sau đó được giữ một thời gian và tái sử dụng (**warm start**): object khai ở ngoài handler vẫn còn, nên tạo kết nối DB ở đó để dùng lại. AWS ghi cold start thường xảy ra ở dưới 1% số lần gọi và kéo dài từ dưới 100 ms tới hơn 1 giây, phổ biến hơn ở function ít được gọi. Giai đoạn Init giới hạn 10 giây với cấu hình thường; **provisioned concurrency** khởi tạo sẵn môi trường để giảm cold start ([AWS Lambda execution environment](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html)). Yếu tố làm Init chậm: kích thước gói và thư viện import, lượng việc khởi tạo. Nên import đúng phần cần dùng.

**Edge runtime** chạy gần người dùng trên mạng CDN, thường dựa trên **V8 isolate** thay vì container hay VM. Cloudflare giải thích một runtime chứa hàng trăm tới hàng nghìn isolate, nên mô hình này loại bỏ cold start của mô hình VM; tài liệu của họ nêu isolate khởi động nhanh hơn nhiều so với một tiến trình Node trong container hay VM, nhưng không kèm phương pháp đo ([Cloudflare, How Workers works](https://developers.cloudflare.com/workers/reference/how-workers-works/)). Đổi lại là giới hạn chặt (Cloudflare Workers, [Limits](https://developers.cloudflare.com/workers/platform/limits/)):

- Bộ nhớ 128 MB mỗi isolate.
- CPU time mỗi request HTTP: 10 ms ở gói Free; gói Paid mặc định 30 giây, tối đa 5 phút.
- Code ở phạm vi toàn cục phải parse và chạy xong trong 1 giây.
- Kích thước Worker 64 MiB (không nén).

Và API hạn chế: Edge Runtime của Next.js **không hỗ trợ API Node gốc** (không đọc ghi filesystem), không cho gọi `require` trực tiếp, cấm `eval` và `new Function(chuỗi)`, không hỗ trợ ISR. Trong Next.js 16, **Node.js runtime là mặc định** để render, Edge Runtime dùng cho Proxy ([Next.js Edge Runtime](https://nextjs.org/docs/app/api-reference/edge)).

Quyết định thực tế: edge hợp cho việc **nhẹ và gần người dùng** (chuyển hướng theo vùng, kiểm cookie đăng nhập, gắn header, A/B ở tầng định tuyến). Render cần gọi database ở một vùng thì đặt function **gần database**, vì một trang gọi DB năm lần từ edge xa DB sẽ chậm hơn render ở vùng của DB 💭.

### Sơ đồ

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant P as Nền tảng
  participant E as Môi trường function
  U->>P: request đầu tiên
  P->>E: chưa có môi trường, tải code, khởi động runtime
  E->>E: Init: chạy code ngoài handler, tạo client DB
  E-->>U: handler trả response, chậm hơn vì cold start
  U->>P: request tiếp theo
  P->>E: môi trường còn, tái sử dụng
  E-->>U: chỉ chạy handler, warm start
  Note over P,E: Môi trường có thể bị thu hồi bất kỳ lúc nào, đừng dựa vào trạng thái trong bộ nhớ
```

```mermaid
flowchart TD
  Q{"Việc cần chạy là gì?"} -->|"Nhẹ: redirect, header, kiểm cookie, chọn biến thể"| EDGE["Edge: gần người dùng, giới hạn CPU và API"]
  Q -->|"Render cần DB hoặc API ở một vùng"| REG["Function đặt cùng vùng với DB"]
  Q -->|"Chạy lâu, WebSocket, bộ nhớ lớn, thư viện native"| CONT["Container hoặc server thường trực"]
  Q -->|"Nội dung giống mọi người"| STATIC["Tĩnh trên CDN, không cần compute"]
```

### Tình huống thực chiến

**Trang sản phẩm render trên serverless có TTFB p95 cao bất thường vào sáng sớm, p50 bình thường.**

1. **Đo:** log của function có dòng thời gian Init (với Lambda là `Init Duration` trong dòng `REPORT`). Các request chậm đều có Init dài; thời điểm trùng lúc traffic thấp, môi trường đã bị thu hồi.
2. **Khoanh vùng:** gói function lớn vì import nguyên SDK và một thư viện ngày tháng đầy đủ locale; code khởi tạo tạo nhiều client không dùng tới ở route này.
3. **Sửa:** import đúng phần cần (AWS lấy chính ví dụ SDK con thay cho cả SDK), lười khởi tạo những gì chỉ một số đường dùng, tách function theo route. Nếu cần độ trễ đều, cân nhắc provisioned concurrency (tốn tiền giữ sẵn) hoặc cache trang ở CDN.
4. **Kiểm lại:** so TTFB p95 theo giờ trước và sau, và thời gian Init trong log.

### Câu hỏi hay gặp

**Q1. Cold start là gì, giảm bằng cách nào?**
Theo AWS, cold start là phần tải code và dựng môi trường mới; code khởi tạo ngoài handler chạy ngay sau đó và cũng cộng vào độ trễ của lần gọi đầu. Giảm bằng gói nhỏ, ít việc khởi tạo, lười khởi tạo; dùng provisioned concurrency hoặc tương đương để giữ môi trường ấm; hoặc chuyển phần phù hợp sang edge isolate hay cache CDN.
- *Hỏi dồn:* "Ping function mỗi 5 phút để giữ ấm có ổn không?" → Chỉ giữ ấm một môi trường; khi traffic tăng, môi trường mới vẫn cold start. AWS cũng nói sẽ thu hồi môi trường vài giờ một lần kể cả khi gọi liên tục. Cách chính thức là provisioned concurrency. 💭

**Q2. Vì sao một thư viện chạy ở Node mà vỡ ở edge?**
Edge runtime chỉ có tập API web chuẩn (fetch, Request, Response, Web Crypto, Streams...) và một số polyfill; không có `fs`, `net`, module native, không cho `eval`. Thư viện dùng `require` hay API Node gốc sẽ vỡ. Kiểm danh sách API được hỗ trợ của runtime trước khi chọn edge.
- *Hỏi dồn:* "Edge có luôn nhanh hơn không?" → Không: nếu dữ liệu ở một vùng, mỗi lần gọi DB từ edge xa là một vòng đi về dài. Edge nhanh khi việc tự đủ hoặc dữ liệu cũng ở edge. 💭

**Q3. Serverless khác container ở trạng thái thế nào?**
Function không được giả định giữ trạng thái giữa các lần gọi: môi trường có thể bị thu hồi bất kỳ lúc nào, và nhiều môi trường chạy song song không chung bộ nhớ. Cache trong bộ nhớ chỉ là tối ưu, không được là nguồn sự thật; session, rate limit phải ở kho ngoài.

### Bẫy và đánh đổi

- Bẫy: mở kết nối DB trong handler mỗi request → cạn kết nối khi scale ra hàng trăm môi trường. Tạo ngoài handler để tái dùng, và dùng pool/proxy kết nối phù hợp serverless. 💭
- Bẫy: chọn edge cho trang cần năm lần gọi DB ở một vùng.
- Bẫy: biến toàn cục giữ dữ liệu của một request → rò sang request sau trong cùng môi trường ấm. AWS khuyên biến chỉ dùng trong một lần gọi thì để trong handler.
- Đánh đổi: serverless không lo scale và trả tiền theo dùng, đổi lại cold start, giới hạn thời gian chạy và bộ nhớ, khó dùng WebSocket lâu dài.
- Đánh đổi: edge cho độ trễ thấp toàn cầu, đổi lại API hạn chế và giới hạn CPU time chặt (Workers Free: 10 ms mỗi request).

### Đọc sâu

- [AWS Lambda: Understanding the execution environment lifecycle](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html)
- [Cloudflare Workers: How Workers works](https://developers.cloudflare.com/workers/reference/how-workers-works/) và [Limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Next.js: Edge Runtime](https://nextjs.org/docs/app/api-reference/edge)

---

## 11. Giám sát sau deploy: source map, release health

### Cốt lõi

Lỗi production đến từ code đã minify: `TypeError: Cannot read properties of undefined (reading 'id') at a.b (main.3f9a.js:1:48213)`. **Source map** ánh xạ vị trí đó về file, dòng, tên hàm gốc. Câu hỏi senior là **đặt source map ở đâu**.

- **Public** (file `.map` cạnh bundle, có comment `sourceMappingURL`): ai cũng đọc được mã nguồn gốc gần như nguyên vẹn, kể cả comment và tên biến nội bộ.
- **Hidden**: Vite `build.sourcemap: 'hidden'` sinh file map như `true` nhưng **bỏ comment** trỏ tới map trong bundle ([Vite build options](https://vite.dev/config/build-options)), nên trình duyệt không tự tải. Sau đó **upload map lên dịch vụ error tracking** trong CI rồi **không deploy** file `.map` lên CDN.

Với Sentry: cách dễ nhất là wizard (`npx @sentry/wizard@latest -i sourcemaps`); có plugin cho webpack, Rollup, Vite, esbuild; còn lại dùng Sentry CLI. Mặc định Sentry ghép map với bundle bằng **Debug ID** được chèn vào output lúc build ([Sentry, Source maps](https://docs.sentry.io/platforms/javascript/sourcemaps/)). Plugin Vite của Sentry: nếu bạn **không** tự bật `build.sourcemap`, plugin bật source map dạng hidden, upload rồi xóa khỏi output; nếu bạn **tự** bật thì plugin upload và **giữ map trong output**, nơi chúng có thể bị public, nên phải bật tùy chọn xóa sau upload. Plugin không upload ở chế độ dev/watch. Token upload đặt làm biến môi trường của CI, không commit ([Sentry, Vite](https://docs.sentry.io/platforms/javascript/sourcemaps/uploading/vite/)).

**Release** gắn mọi sự kiện với một phiên bản: khai `release` khi khởi tạo SDK thì mỗi event được gắn tên release đó ([Sentry, Releases](https://docs.sentry.io/platforms/javascript/configuration/releases/)). Từ đó có **release health**: Sentry theo dõi **session** (một lần người dùng tương tác với app; SDK trình duyệt theo dõi session mặc định, bắt đầu khi tải trang), tính **crash-free sessions** (phần trăm phiên không kết thúc bằng crash), **crash-free users** (phần trăm người dùng không gặp crash) và **adoption** (mức độ một release được dùng trong 24 giờ qua). Session có trạng thái healthy, errored (có lỗi được xử lý), crashed, abnormal ([Sentry, Release health](https://docs.sentry.io/product/releases/health/)). Đây là tín hiệu để quyết định mở rộng canary hay rollback ở mục 7.

Ngoài lỗi, theo dõi **Web Vitals theo release** để thấy hồi quy hiệu năng (xem [hieu-nang](hieu-nang.md#1-core-web-vitals-ngưỡng-field-và-lab)).

### Sơ đồ

```mermaid
sequenceDiagram
  participant CI as CI build
  participant ET as Error tracking
  participant CDN as CDN
  participant B as Trình duyệt
  CI->>CI: build với source map hidden, chèn Debug ID và release
  CI->>ET: upload file .map bằng token trong secret CI
  CI->>CI: xóa file .map khỏi dist
  CI->>CDN: deploy dist không có .map
  B->>CDN: tải bundle đã minify
  B->>ET: gửi lỗi kèm stack đã minify, Debug ID, release
  ET->>ET: tra map theo Debug ID, ra file và dòng gốc
  Note over ET: Gom theo release: lỗi mới, crash-free sessions, adoption
```

### Tình huống thực chiến

**A. Stack trace trên Sentry chỉ toàn `main.3f9a.js:1:48213`.**

1. **Đo:** mở event, phần thông báo xử lý source map của Sentry cho biết lý do không ánh xạ được (không tìm thấy artifact, không khớp Debug ID...).
2. **Khoanh vùng:** CI có upload map, nhưng bundle trên CDN được build ở một bước **khác** (build lại sau khi upload), Debug ID không khớp. Đây là một hậu quả của việc không "build một lần" (mục 6).
3. **Sửa:** upload map từ **chính** bản build được deploy; một job build, sau đó upload và deploy cùng một `dist`.
4. **Kiểm lại:** cố tình ném lỗi ở preview, stack trace trên Sentry ra đúng file `.tsx` và dòng.

**B. Đội bảo mật phát hiện mã nguồn đầy đủ có thể tải từ `/assets/*.js.map`.**

Sửa: chuyển sang hidden source map và xóa `.map` khỏi output sau khi upload; xóa file `.map` đã có trên CDN và purge cache; chặn đường `*.map` ở CDN như lớp phòng thủ thứ hai. Coi như mã nguồn cũ đã lộ: rà xem có secret hay endpoint nội bộ trong đó không. 💭

### Câu hỏi hay gặp

**Q1. Có nên public source map không?**
Đánh đổi: public giúp debug trực tiếp trên DevTools ở production và một số dịch vụ có thể tự tải; nhưng lộ mã nguồn gốc. Sentry nói hosting public là một lựa chọn, đồng thời khuyên upload trong quy trình build. Phần lớn team chọn hidden + upload riêng; mã client vốn đọc được sau minify, nhưng map làm việc đọc dễ hơn nhiều. 💭
- *Hỏi dồn:* "Lộ source map có phải lỗ hổng bảo mật không?" → Không trực tiếp, vì bảo mật không được dựa vào việc giấu mã client. Nhưng nó lộ comment, tên nội bộ, đường dẫn API chưa công bố, và nếu có secret trong bundle thì vấn đề là secret, không phải map.

**Q2. Dùng release health để quyết định rollback thế nào?**
So crash-free sessions và lỗi mới của release mới với release trước, khi adoption đủ lớn để có ý nghĩa thống kê. Đặt ngưỡng trước (ví dụ giảm bao nhiêu điểm phần trăm thì dừng canary), đừng quyết định cảm tính khi đang có sự cố. 💭
- *Hỏi dồn:* "Với web, 'crash' nghĩa là gì?" → Với SDK trình duyệt, session bị đánh dấu theo loại lỗi (lỗi không được xử lý hay lỗi đã xử lý), không phải tiến trình chết như app native. Đọc định nghĩa của dịch vụ trước khi đặt ngưỡng.

**Q3. Lỗi tăng vọt sau deploy nhưng toàn là lỗi tải chunk. Có rollback không?**
Lỗi tải chunk ngay sau deploy thường là tab cũ xin asset đã xóa (mục 8, js-runtime mục 8), không phải bản mới hỏng. Rollback không giúp, có khi còn làm nặng hơn. Gắn nhãn riêng cho loại lỗi này để không lẫn vào chỉ số quyết định rollback. 💭

### Bẫy và đánh đổi

- Bẫy: upload map từ một lần build khác với bản deploy → không khớp.
- Bẫy: tự bật `build.sourcemap: true` khi dùng plugin Sentry mà không bật xóa sau upload → map public.
- Bẫy: không gắn `release` → không phân biệt được lỗi cũ hay lỗi do bản mới.
- Bẫy: token upload source map để trong `.env` commit vào repo. Token này có quyền ghi vào project.
- Đánh đổi: lấy mẫu (sample rate) thấp tiết kiệm chi phí nhưng làm chỉ số của canary nhỏ thiếu dữ liệu.

### Đọc sâu

- [Sentry: Source maps for JavaScript](https://docs.sentry.io/platforms/javascript/sourcemaps/)
- [Sentry: Release health](https://docs.sentry.io/product/releases/health/)
- [Vite: build.sourcemap](https://vite.dev/config/build-options)

---

## 12. Bảo mật chuỗi cung ứng trong CI

### Cốt lõi

Pipeline CI có quyền mà dev không có: publish package, deploy production, đọc secret. Vì vậy nó là mục tiêu. Mục này tập trung vào **những gì frontend dev cấu hình trong CI**; các khái niệm bảo mật web chung (XSS, CSP, CORS...) nằm ở [mang-bao-mat.md](mang-bao-mat.md). Bốn lớp:

**1. Dependency: cài đúng thứ đã review, và chặn script lạ.**
- Lockfile + cài đóng băng (`npm ci`, pnpm frozen trên CI) ở mục 5.
- pnpm hiện hành (12.x) **chặn script build của dependency mặc định**: package không có trong `allowBuilds` bị coi là chưa review và không được chạy `preinstall`/`install`/`postinstall`; `strictDepBuilds` mặc định `true` khiến install **fail** nếu có script chưa review ([pnpm build settings](https://pnpm.io/settings/build)).
- `minimumReleaseAge` (mặc định 1440 phút, tức một ngày) không cài phiên bản vừa phát hành chưa đủ lâu, giảm rủi ro dính bản độc bị gỡ trong vài giờ đầu. Lưu ý: mặc định có sẵn này ở chế độ **không nghiêm**, không có bản nào đủ tuổi thì pnpm vẫn lấy bản chưa đủ tuổi để cài cho được; khai báo `minimumReleaseAge` tường minh thì chế độ nghiêm mới bật ([pnpm](https://pnpm.io/settings/dependency-resolution)).
- `blockExoticSubdeps` mặc định `true`: chỉ dependency trực tiếp được dùng nguồn "lạ" như git hay tarball URL.
- `trustPolicy: no-downgrade` làm install fail khi mức tin cậy của một package giảm so với các bản trước ([pnpm dependency resolution](https://pnpm.io/settings/dependency-resolution)).
- Với npm, cờ `--ignore-scripts` chặn script ở mức thô hơn.

**2. Workflow: ít quyền, ghim phiên bản, không chạy code lạ với secret.** Theo hướng dẫn bảo mật GitHub Actions ([Secure use reference](https://docs.github.com/en/actions/reference/security/secure-use)):
- **Khóa dependency của workflow bằng lockfile**: GitHub gọi đây là biện pháp mạnh nhất, ghi lại commit chính xác của mọi action kể cả action gián tiếp, và thay cho việc ghim SHA với repo dùng được nó ([GitHub: secure use](https://docs.github.com/en/actions/reference/security/secure-use)). Repo chưa dùng được thì **ghim action theo commit SHA đầy đủ** (tag có thể bị dời sang commit khác).
- Cấp `GITHUB_TOKEN` **quyền tối thiểu** (khai `permissions` rõ ràng).
- Không đưa input không tin cậy (tiêu đề PR, tên nhánh) thẳng vào `run:`; đi qua biến môi trường trung gian.
- **Tránh `pull_request_target` và `workflow_run` với PR hoặc code không tin cậy.**

Với PR từ fork: trừ `GITHUB_TOKEN`, secret **không** được truyền cho runner, và `GITHUB_TOKEN` chỉ có quyền đọc. Còn `pull_request_target` chạy trong ngữ cảnh nhánh mặc định của repo gốc; GitHub cảnh báo chạy code không tin cậy ở đó có thể dẫn tới lỗ hổng, và khuyên tránh event này nếu cần build hay chạy code của PR ([Events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)).

**3. Danh tính: OIDC thay cho secret dài hạn.**
- **OIDC** cho workflow đổi lấy token ngắn hạn từ nhà cung cấp cloud, chỉ dùng được trong một job rồi tự hết hạn, nên không cần lưu khóa cloud dài hạn làm secret ([GitHub OIDC](https://docs.github.com/en/actions/concepts/security/openid-connect)).
- **Environment** có protection rule (người duyệt bắt buộc, thời gian chờ, giới hạn nhánh được deploy); secret của environment chỉ được cấp sau khi các rule đã qua ([Managing environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)).
- Với npm: **trusted publishing** dùng OIDC để publish từ GitHub Actions, GitLab CI/CD hoặc CircleCI mà không cần token npm dài hạn. Nó cần npm CLI 11.5.1+ và Node 22.14.0+. npm khuyên chặn hẳn publish bằng token ("Require two-factor authentication and disallow tokens") ([npm trusted publishers](https://docs.npmjs.com/trusted-publishers)).

**4. Provenance: chứng minh gói đến từ đâu.**
- **Provenance** của npm công khai liên kết từ gói tới mã nguồn và quy trình build đã tạo ra nó, ký qua Sigstore và ghi vào sổ minh bạch công khai. Người dùng kiểm bằng `npm audit signatures`. npm nói rõ provenance **không bảo đảm gói không có mã độc**, chỉ cho bạn đường để kiểm ([npm provenance](https://docs.npmjs.com/generating-provenance-statements)).
- Publish bằng trusted publishing từ GitHub Actions hoặc GitLab thì provenance được sinh tự động. Cách cũ là `npm publish --provenance` với quyền `id-token: write` trên runner do GitHub host.
- Với artifact bất kỳ (bundle, image), **artifact attestations** của GitHub cho provenance đạt SLSA v1.0 Build Level 2, Level 3 nếu dùng reusable workflow, kiểm bằng `gh attestation verify`. Tương tự, attestation không phải bảo đảm artifact an toàn ([Artifact attestations](https://docs.github.com/en/actions/concepts/security/artifact-attestations)).

### Sơ đồ

```mermaid
flowchart TD
  subgraph IN["Đầu vào"]
    LF["Lockfile đã review"] --> INS["Cài đóng băng, chặn script build chưa duyệt, chờ bản mới đủ tuổi"]
    ACT["Action bên thứ ba"] --> PIN["Ghim theo commit SHA đầy đủ"]
  end
  subgraph WF["Workflow"]
    INS --> BLD["Build với GITHUB_TOKEN quyền tối thiểu"]
    PIN --> BLD
    FORK{"PR từ fork?"} -->|"Có"| NOSEC["pull_request: không secret, token chỉ đọc"]
    FORK -->|"Không"| BLD
  end
  subgraph OUT["Đầu ra"]
    BLD --> ENV["Environment production: người duyệt, giới hạn nhánh"]
    ENV --> OIDC["OIDC: token ngắn hạn cho cloud và npm"]
    OIDC --> PUB["Publish hoặc deploy kèm provenance, attestation"]
  end
  PUB --> VER["Người dùng kiểm: npm audit signatures, gh attestation verify"]
```

### Tình huống thực chiến

**Một dependency gián tiếp vừa phát hành bản có `postinstall` đánh cắp token trong biến môi trường CI.**

1. **Đo:** tin cảnh báo từ cộng đồng hoặc nhà cung cấp; kiểm lockfile xem có phiên bản bị ảnh hưởng không (`pnpm why <pkg>`), kiểm log CI các lượt chạy gần đây có bước cài phiên bản đó không.
2. **Khoanh vùng:** nếu lockfile không chứa bản độc: CI an toàn nhờ cài đóng băng (không tự nâng). Nếu đã có, ví dụ do một PR "update deps" được merge: xác định các lượt chạy đã cài bản độc và secret nào có trong môi trường của chúng.
3. **Sửa:**
   - **Thu hồi mọi secret** mà các lượt chạy đó thấy được.
   - Ghim lại phiên bản sạch, cài lại.
   - Về lâu dài: dùng pnpm với script build bị chặn mặc định và `minimumReleaseAge`; publish bằng trusted publishing để không còn token npm dài hạn để mất; đưa secret deploy vào environment có người duyệt để job cài dependency của PR không thấy chúng.
4. **Kiểm lại:** chạy lại install trên CI, xác nhận install fail nếu có package với script chưa duyệt; rà quyền `permissions` của mọi workflow. 💭

```yaml
# Publish package bằng trusted publishing (minh họa)
permissions:
  contents: read
  id-token: write          # cho OIDC
jobs:
  publish:
    runs-on: ubuntu-latest  # runner do GitHub host
    environment: npm-publish
    steps:
      - uses: actions/checkout@<sha-đầy-đủ>
      - uses: actions/setup-node@<sha-đầy-đủ>
        with: { node-version: 22, registry-url: 'https://registry.npmjs.org' }
      - run: npm ci
      - run: npm publish     # trusted publishing: không cần NPM_TOKEN, provenance tự sinh
```

### Câu hỏi hay gặp

**Q1. Lockfile có đủ bảo vệ chuỗi cung ứng không?**
Không. Lockfile bảo đảm CI cài **đúng** cây đã review và phát hiện tarball bị tráo (hash không khớp). Nó không chặn một bản độc đã vào lockfile qua PR cập nhật dependency, và không chặn script cài đặt chạy. Cần thêm: review cập nhật dependency, chặn script build mặc định, chờ bản mới đủ tuổi, ít secret trong job cài đặt.
- *Hỏi dồn:* "Dependency confusion là gì?" → Kẻ xấu đăng trên registry công khai một package trùng tên package nội bộ với phiên bản cao hơn; cấu hình phân giải sai sẽ lấy bản công khai. Phòng bằng scope riêng (`@acme/`) trỏ về registry nội bộ, và giao thức `workspace:` cho package trong monorepo. 💭

**Q2. Vì sao phải ghim action theo SHA, tag `v4` không đủ sao?**
Tag là con trỏ, người có quyền ở repo action có thể dời nó sang commit khác, kể cả khi tài khoản đó bị chiếm. SHA đầy đủ là bất biến. Đổi lại phải cập nhật SHA thủ công hoặc bằng bot cập nhật dependency. Với repo dùng được lockfile cho workflow, GitHub coi lockfile là biện pháp mạnh hơn và thay cho ghim SHA, vì nó khóa cả action gián tiếp ([GitHub: secure use](https://docs.github.com/en/actions/reference/security/secure-use)).
- *Hỏi dồn:* "Còn `pull_request_target`?" → Nó chạy với ngữ cảnh của repo gốc; nếu workflow checkout và build code của PR thì code lạ chạy trong môi trường có quyền cao. GitHub khuyên tránh event này khi cần chạy code của PR.

**Q3. Provenance chứng minh được gì và không chứng minh được gì?**
Chứng minh gói được build từ repo nào, commit nào, workflow nào, nên phát hiện được gói publish từ máy cá nhân hay từ nơi khác với khai báo. Không chứng minh mã nguồn đó vô hại: nếu repo bị cài mã độc thì provenance vẫn hợp lệ. npm và GitHub đều nói rõ điều này.

### Bẫy và đánh đổi

- Bẫy: một workflow có `permissions: write-all` hoặc không khai, dùng mặc định rộng.
- Bẫy: secret deploy production nằm ở mức repo, mọi workflow kể cả job test PR đều đọc được. Đưa vào environment có người duyệt.
- Bẫy: `echo ${{ github.event.pull_request.title }}` trong `run:` → script injection.
- Bẫy: bật `dangerouslyAllowAllBuilds` cho nhanh, mất toàn bộ lớp chặn script của pnpm.
- Đánh đổi: `minimumReleaseAge` làm chậm việc nhận bản vá bảo mật khẩn; dùng `minimumReleaseAgeExclude` cho từng trường hợp.
- Đánh đổi: ghim SHA và duyệt script tăng việc bảo trì; đổi lại giảm mạnh bề mặt tấn công. 💭

### Đọc sâu

- [GitHub Docs: Secure use reference](https://docs.github.com/en/actions/reference/security/secure-use)
- [npm Docs: Trusted publishing](https://docs.npmjs.com/trusted-publishers) và [Generating provenance statements](https://docs.npmjs.com/generating-provenance-statements)
- [pnpm: Build settings](https://pnpm.io/settings/build)

---

## 13. Ôn nhanh 1 trang

| # | Câu then chốt | Trả lời một dòng |
|---|---|---|
| 1 | Build, release, run là gì? | Build ra gói chạy được, release ghép gói với cấu hình, run chạy release; release bất biến, có ID, rollback được. |
| 2 | Vì sao esbuild/SWC nhanh? | Mã máy, song song nhiều nhân, ít lượt duyệt AST, và bỏ việc: không kiểm kiểu, không sinh `.d.ts`. |
| 3 | Build xanh có nghĩa kiểu đúng? | Không với esbuild/SWC/Oxc/Turbopack; chạy `tsc --noEmit` thành job riêng, bật `isolatedModules`. |
| 4 | Vite 8 khác gì Vite 7? | Rolldown là bundler duy nhất cho dev và build, Oxc lo transform và minify; `rollupOptions` thành alias deprecated. |
| 5 | Vite dev vì sao khởi động nhanh? | Không bundle mã nguồn: phục vụ theo yêu cầu qua native ESM, dependency pre-bundle một lần. |
| 6 | Bundler mặc định của Next.js 16? | Turbopack cho cả dev và build; không hỗ trợ webpack plugin, dùng `--webpack` nếu cần. |
| 7 | Build webpack chậm trên CI? | Cache mặc định tắt ở production: bật `filesystem`, khai `buildDependencies`, giữ cache giữa các lượt; Rspack nếu cần nữa. |
| 8 | Thư viện khác app khi build? | External framework (peerDependencies), entry JS không phải HTML, không cần minify, phải có `.d.ts`. |
| 9 | "Invalid hook call" sau khi tách UI lib? | Hai bản React: lib gộp React vào bundle; chuyển sang peer + external. |
| 10 | `workspace:*` làm gì? | Chỉ phân giải về package trong workspace; khi publish được thay bằng phiên bản thật. |
| 11 | `dependsOn: ["^build"]`? | Chờ task `build` của các dependency của package chạy xong trước. |
| 12 | Cái gì vào hash của Turborepo? | File git theo dõi trong package, lockfile, `package.json`, biến trong `env`/`globalEnv`, hash task phụ thuộc. |
| 13 | Trúng cache mà `dist` trống? | Không khai `outputs` nên không có file để khôi phục. |
| 14 | Trúng cache sai môi trường? | Biến ảnh hưởng build không vào hash; khai trong `env`, giữ chế độ strict. |
| 15 | Changeset là gì? | File Markdown có frontmatter khai package và mức bump; `version` cập nhật phiên bản và changelog, `publish` phát hành và tạo tag. |
| 16 | `npm ci` khác `npm install`? | Bắt buộc lockfile, fail nếu không khớp, xóa `node_modules`, không ghi `package.json` hay lockfile. |
| 17 | `setup-node` cache cái gì? | Store hoặc cache toàn cục của package manager, khóa theo hash lockfile; không cache `node_modules`. |
| 18 | `cancel-in-progress` dùng ở đâu? | Workflow PR để hủy lượt cũ; không dùng cho deploy production đang chạy. |
| 19 | Preview deploy theo PR có rủi ro gì? | Chạy code chưa review; phải dùng biến và tài nguyên không phải production. |
| 20 | Build một lần, promote là gì? | Cùng một artifact đi qua staging tới production, chỉ cấu hình khác. |
| 21 | `VITE_`/`NEXT_PUBLIC_` có bí mật được không? | Không: thay tĩnh lúc build vào bundle client, ai cũng đọc được. |
| 22 | Một Docker image cho nhiều môi trường với Next.js? | `NEXT_PUBLIC_` bị đóng băng lúc build; giá trị theo môi trường đọc ở server lúc render động hoặc qua API cấu hình. |
| 23 | Secret lỡ vào bundle? | Thu hồi ngay; xóa code không đủ vì bundle cũ và cache CDN còn giữ. |
| 24 | Blue-green? | Hai môi trường giống nhau, chuyển router một lần, rollback bằng chuyển lại; DB phải tương thích hai bản. |
| 25 | Canary khác A/B test? | Canary phát hiện hồi quy bằng nhóm nhỏ; A/B kiểm giả thuyết sản phẩm; đừng trộn. |
| 26 | Bốn loại feature toggle? | Release (ngắn), experiment (động), ops/kill switch (đổi nhanh), permission (sống lâu). |
| 27 | Rollback frontend có luôn an toàn? | Không: dữ liệu đã ghi theo định dạng mới, asset cũ đã xóa; thiết kế expand/contract. |
| 28 | Thứ tự upload SPA lên CDN? | Asset trước, HTML sau cùng, purge HTML; giữ asset cũ vài bản. |
| 29 | SPA fallback gây lỗi MIME? | Rewrite cả request `.js` thiếu về `index.html` với 200; chỉ rewrite đường không có phần mở rộng. |
| 30 | Version skew? | Client và server khác phiên bản; API tương thích ngược, giữ asset cũ, ghim deployment nếu nền tảng hỗ trợ. |
| 31 | Multi-stage build? | Nhiều `FROM`, `COPY --from` lấy đúng thứ cần; image cuối không có công cụ build. |
| 32 | Thứ tự layer Docker? | Copy file khai báo dependency và cài trước, copy mã nguồn sau; `.dockerignore`. |
| 33 | Node trong container? | User `node`, `--init` hoặc Tini vì Node không hợp làm PID 1, `CMD ["node", ...]` thay `npm start`. |
| 34 | Next.js standalone? | `.next/standalone` có `server.js` và `node_modules` tối thiểu; không copy `public` và `.next/static`. |
| 35 | Cold start? | Tải code, dựng môi trường mới (rồi chạy code ngoài handler); giảm bằng gói nhỏ, lười khởi tạo, provisioned concurrency. |
| 36 | Edge runtime giới hạn gì? | Chỉ API web chuẩn, không `fs`, không `require`, không `eval`; Workers 128 MB, CPU thấp, khởi tạo trong 1 giây. |
| 37 | Khi nào không dùng edge? | Khi render cần gọi DB ở một vùng nhiều lần; đặt function gần DB. |
| 38 | Source map production đặt đâu? | Hidden (không comment), upload lên error tracking trong CI, xóa `.map` khỏi bản deploy. |
| 39 | Stack trace vẫn minify dù đã upload? | Map từ lần build khác bản deploy, Debug ID không khớp; upload từ chính `dist` được deploy. |
| 40 | Release health? | Session theo release: crash-free sessions, crash-free users, adoption; dùng để quyết định canary hay rollback. |
| 41 | pnpm chặn tấn công qua script cài đặt? | Script build của dependency bị chặn mặc định, chỉ chạy nếu có trong `allowBuilds`; `minimumReleaseAge` mặc định 1 ngày. |
| 42 | Bảo vệ workflow GitHub Actions? | Ghim SHA, `permissions` tối thiểu, tránh `pull_request_target` với code lạ, input qua biến trung gian. |
| 43 | Trusted publishing và provenance? | OIDC thay token npm dài hạn, provenance tự sinh; chứng minh nguồn gốc, không chứng minh vô hại. |

---

## 14. Thuật ngữ Anh–Việt

| Thuật ngữ | Nghĩa tiếng Việt |
|---|---|
| Build / release / run | Build ra gói chạy được / ghép gói với cấu hình / chạy |
| Artifact | Sản phẩm của bước build (thư mục `dist`, image) |
| Immutable artifact | Artifact bất biến, không sửa sau khi tạo |
| Promote | Đưa cùng một artifact sang môi trường tiếp theo |
| Bundler | Công cụ gộp module thành các file phục vụ trình duyệt |
| Transpile | Biến đổi mã nguồn sang cú pháp hoặc ngôn ngữ khác (bỏ kiểu TS, hạ cú pháp) |
| Type check | Kiểm kiểu toàn dự án |
| Native ESM | Module ES chạy thẳng trong trình duyệt, không bundle |
| Pre-bundling | Gộp sẵn dependency một lần trước khi dev |
| Library mode | Chế độ build thư viện |
| External | Dependency không gộp vào bundle, để bên dùng cung cấp |
| Peer dependency | Dependency mà bên dùng phải tự cài, dùng chung một bản |
| Monorepo / workspace | Một repo nhiều package / tập package được package manager quản lý chung |
| Task graph | Đồ thị việc và quan hệ phụ thuộc giữa chúng |
| Remote cache | Cache dùng chung giữa các máy |
| Affected | Phần bị thay đổi ảnh hưởng, chỉ chạy phần đó |
| Changeset | File ghi ý định phát hành: package nào, bump mức nào, tóm tắt |
| Semver (major, minor, patch) | Đánh số phiên bản theo ngữ nghĩa: phá vỡ, thêm tính năng, sửa lỗi |
| Lockfile | File ghim chính xác phiên bản và hash của cây dependency |
| Frozen lockfile | Cài đúng lockfile, fail nếu cần sửa |
| Pipeline / job / step | Đường ống CI / một việc chạy trên một runner / một bước trong việc |
| Concurrency group | Nhóm lượt chạy không được chạy cùng lúc |
| Shard | Chia bộ test thành nhiều phần chạy song song |
| Preview deployment | Bản deploy riêng cho một PR hoặc nhánh |
| Build-time / runtime config | Cấu hình nướng vào lúc build / nạp lúc chạy |
| Secret | Giá trị bí mật: khóa, token, mật khẩu |
| Blue-green deployment | Triển khai hai môi trường, chuyển traffic một lần |
| Canary release | Phát hành cho nhóm nhỏ trước rồi mở rộng dần |
| Rollback | Quay về phiên bản trước |
| Feature flag / toggle | Công tắc bật tắt tính năng bằng cấu hình |
| Kill switch | Công tắc tắt khẩn một tính năng |
| Expand/contract (parallel change) | Mở rộng cho tương thích hai bản, rồi thu hẹp khi bản cũ hết dùng |
| SPA fallback / rewrite | Trả `index.html` cho đường dẫn không khớp file |
| Purge | Xóa bản lưu trong cache CDN |
| Version skew | Lệch phiên bản giữa client và server |
| Multi-stage build | Dockerfile nhiều stage, image cuối chỉ lấy thứ cần |
| Build context | Tập file gửi cho Docker khi build |
| PID 1 | Tiến trình đầu tiên trong container |
| Graceful shutdown | Tắt êm: ngừng nhận mới, xử lý xong việc dở |
| Serverless function | Hàm chạy theo request trên hạ tầng do nền tảng quản lý |
| Cold start / warm start | Khởi động môi trường mới / tái dùng môi trường sẵn có |
| Provisioned concurrency | Giữ sẵn môi trường đã khởi tạo |
| Edge runtime | Môi trường chạy gần người dùng, API hạn chế |
| V8 isolate | Vùng thực thi cô lập trong một tiến trình V8 |
| Source map / hidden source map | Bản đồ về mã gốc / bản đồ không được bundle trỏ tới |
| Debug ID | Mã ghép bundle với đúng source map |
| Release health | Sức khỏe của một release qua session |
| Crash-free sessions / users | Tỉ lệ phiên / người dùng không gặp crash |
| Supply chain attack | Tấn công chuỗi cung ứng qua dependency hoặc công cụ build |
| Dependency confusion | Lừa phân giải sang package công khai trùng tên package nội bộ |
| OIDC | Chuẩn danh tính cho phép đổi lấy token ngắn hạn |
| Trusted publishing | Publish package bằng OIDC, không cần token dài hạn |
| Provenance / attestation | Chứng nhận nguồn gốc / bản khẳng định có chữ ký về cách artifact được build |
| SLSA | Khung mức độ bảo đảm chuỗi cung ứng phần mềm |
