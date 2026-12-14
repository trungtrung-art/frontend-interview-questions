---
id: infra-01
mang: ha-tang
tang: vung
tags: [typescript, vite, esbuild, typecheck, ci]
lien-quan: [infra-03]
cap-nhat: 2026-12-14
---

:::vi
# Build xanh trên CI nhưng production nổ TypeError vì sai kiểu rõ ràng: công cụ build chỉ transpile, không kiểm kiểu
## Tình huống
Đề bài: team vừa chuyển một app React từ webpack với `ts-loader` sang Vite để CI nhanh hơn. Cùng đợt đó, ai đó sửa script `build` từ `tsc -b && vite build` thành `vite build` cho gọn. Ba tuần sau, một PR đổi hàm `getOrders()` từ trả về `Order[]` sang trả về `{ items: Order[] }`, nhưng quên sửa một chỗ gọi `orders.map(...)` ở trang lịch sử đơn. CI xanh, review không ai thấy, và sau deploy công cụ theo dõi lỗi báo `TypeError: orders.map is not a function` trên khoảng 3% phiên truy cập trang đó {e9}.
## Câu hỏi
Vì sao một lỗi kiểu mà TypeScript bắt được ngay lại lọt qua CI xanh? Bạn sửa pipeline thế nào để chuyện này không lặp lại mà vẫn giữ được tốc độ build?
## Sơ đồ
Trước và sau khi sửa pipeline:

```mermaid
flowchart TD
  SRC["Mã nguồn TS"] --> TR["Vite hoặc esbuild: transpile từng file, bỏ kiểu"]
  TR --> DIST["dist: build xanh"]
  DIST --> PROD["Production: TypeError"]
  SRC --> TC["Job typecheck: tsc --noEmit trên cả dự án"]
  TC --> G{"Có lỗi kiểu?"}
  G -->|"Có"| RED["Check bắt buộc đỏ, chặn merge"]
  G -->|"Không"| OK["Cho phép merge"]
  DIST --> OK
```

Vì sao transpile không thấy lỗi này:

```mermaid
flowchart LR
  A["api.ts: getOrders trả object"] -.->|"transpiler chỉ đọc một file"| T1["api.js"]
  B["history.tsx: orders.map"] -.->|"transpiler chỉ đọc một file"| T2["history.js"]
  A --> CK["Trình kiểm kiểu đọc cả đồ thị module"]
  B --> CK
  CK --> ERR["Báo lỗi: map không có trên kiểu object"]
```
## Cách xử lý
**1. Đo: tách "build được" khỏi "đúng kiểu".** Chạy `npx tsc --noEmit` trên chính commit gây lỗi: lỗi kiểu ở `history.tsx` hiện ra ngay, trong khi `vite build` vẫn xanh. Lý do nằm ở thiết kế công cụ: Vite chỉ [[Transpile]] file `.ts` và không kiểm kiểu, nó giả định việc kiểm kiểu do IDE và quy trình build lo {e2}. esbuild cũng không kiểm kiểu và tài liệu của nó dặn vẫn phải chạy `tsc -noEmit` song song {e1}. Turbopack của Next.js cũng vậy: tài liệu ghi rõ nó không kiểm kiểu và khuyên chạy `tsc --watch` hoặc dựa vào IDE {e3}.

**2. Khoanh vùng: bước kiểm kiểu đã biến mất ở đâu.** Trước đây việc kiểm kiểu nằm ẩn trong `ts-loader` hoặc trong script `build`, vì template React TS của create-vite khai `"build": "tsc -b && vite build"` {e5}. Khi đổi công cụ và rút gọn script, không ai thêm lại một bước riêng. Vì sao Vite không làm luôn: transpile làm được trên từng file, còn kiểm kiểu cần hiểu cả đồ thị module, nhét kiểm kiểu vào pipeline biến đổi sẽ làm mất lợi thế tốc độ của Vite {e2}. Trong đề bài, lỗi nằm đúng ở chỗ hai file nói chuyện với nhau: `api.ts` đổi kiểu trả về, `history.tsx` vẫn dùng kiểu cũ.

**3. Sửa: thêm job typecheck song song và bắt buộc.**
- Thêm job `typecheck` chạy `tsc --noEmit` (hoặc `tsc -b` với project references) song song với job `build`, không nối tiếp, để không kéo dài thời gian chờ; Vite khuyên chính cách này cho build production {e2}.
- Đặt `typecheck` là required status check trong [[Branch protection]]: khi đã bật, mọi check bắt buộc phải qua thì mới merge được {e8}.
- Bật `isolatedModules` trong `tsconfig` để TypeScript cảnh báo những mẫu code mà công cụ transpile từng file không hiểu đúng {e4}. esbuild khuyên bật cờ này vì nó biên dịch từng file riêng nên không phân biệt được tên import là kiểu hay giá trị {e1}.
- Khi dev, chạy `tsc --noEmit --watch` ở tiến trình riêng hoặc dùng `vite-plugin-checker` nếu muốn thấy lỗi kiểu ngay trong trình duyệt {e2}.

**4. Kiểm lại.** Mở một PR cố tình có lỗi kiểu, xác nhận job `typecheck` đỏ và nút merge bị chặn. Xem lại cấu hình để chắc job này không bao giờ bị bỏ qua, vì check bắt buộc ở trạng thái skipped vẫn được tính là qua {e8}.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa hay gặp là vá đúng chỗ nổ: đổi thành `orders?.map(...)` hoặc thêm `Array.isArray(orders)` rồi deploy lại. Trang hết nổ nhưng hiện danh sách trống, và gốc rễ vẫn còn: CI không kiểm kiểu, nên những lỗi kiểu khác đang nằm im trong codebase vẫn chưa được ai thấy; đây là nhận định kinh nghiệm {e10}. Chạy `tsc --noEmit` một lần trên `main` thường là cách nhanh nhất để biết còn bao nhiêu lỗi như vậy.

Cách sai thứ hai là quay về `ts-loader` vì "công cụ mới có lỗi". Công cụ mới không có lỗi: không kiểm kiểu là hành vi được ghi trong tài liệu của Vite, esbuild và Turbopack {e1} {e2} {e3}. Quay về chỉ mất tốc độ mà không học được gì về pipeline {e10}.
## Đánh đổi
- **Thêm phút CI.** Job typecheck song song không kéo dài thời gian chờ nhưng vẫn tốn thêm phút máy và một lượt cài dependency. Với repo nhỏ, nối `tsc --noEmit && vite build` trong một job đơn giản hơn và đủ dùng {e10}.
- **Typecheck chậm ở repo lớn.** Đây là lý do nhiều team lười tách job. TypeScript 7 là bản port native viết bằng Go, nhóm TypeScript công bố thường nhanh hơn 8 đến 12 lần khi build đầy đủ {e7}. Hãy đo trên repo của mình trước khi tin con số đó.
- **`isolatedModules` cấm một số mẫu code.** Ví dụ namespace chỉ được dùng trong file là module {e4}. Codebase cũ dùng nhiều mẫu đó sẽ phải sửa trước khi bật.
- **Kiểm kiểu không thay kiểm tra lúc chạy.** Typecheck xanh không bảo vệ khỏi dữ liệu API trả về sai hình dạng, vì chú thích kiểu không bao giờ đổi hành vi lúc chạy của chương trình {e6}.
## Câu đào sâu
- **Vì sao Vite không kiểm kiểu luôn cho tiện?** Transpile hợp với mô hình biên dịch theo yêu cầu từng file, còn kiểm kiểu cần biết cả đồ thị module, nên gộp vào sẽ làm mất tốc độ của Vite {e2}. Vite khuyên tách các bước phân tích tĩnh như kiểm kiểu hay ESLint ra khỏi pipeline biến đổi {e2}.
- **`isolatedModules` bắt được lỗi gì, và nó có thay được `tsc` không?** Nó chỉ làm TypeScript cảnh báo những đoạn code mà công cụ transpile từng file không hiểu đúng {e4}. Ví dụ esbuild không biết một tên được import là kiểu hay giá trị nên không biết có được bỏ đi không {e1}. Nó không kiểm `orders.map` có hợp kiểu hay không; việc đó vẫn là của `tsc` {e1}.
- **Typecheck đã xanh mà production vẫn có `TypeError` từ dữ liệu API thì sao?** Kiểu TypeScript bị xóa khi biên dịch và không bao giờ đổi hành vi lúc chạy {e6}. Dữ liệu từ mạng phải được kiểm ở biên bằng [[Runtime validation]], ví dụ một schema parse phản hồi trước khi đưa vào app; đây là gợi ý thiết kế {e10}.
- **Job typecheck bị bỏ qua vì bộ lọc đường dẫn (`paths`) thì có chặn merge không?** Không. Check bắt buộc ở trạng thái successful, skipped hoặc neutral đều được tính là qua {e8}. Nếu dùng bộ lọc đường dẫn, phải đảm bảo mọi thay đổi có thể ảnh hưởng kiểu đều kích hoạt job.
- **Dev có phải đợi CI mới thấy lỗi kiểu không?** Không cần: chạy `tsc --noEmit --watch` ở tiến trình riêng, hoặc dùng `vite-plugin-checker` để lỗi hiện thẳng trong trình duyệt {e2}.
## Trả lời mẫu 60 giây
Lỗi lọt vì công cụ build mới chỉ transpile. Vite, esbuild và Turbopack đều bỏ phần kiểu đi mà không kiểm, tài liệu của cả ba nói rõ {e1} {e2} {e3}. Trước đây việc kiểm kiểu nằm ẩn trong `ts-loader` hoặc trong script build kiểu `tsc -b && vite build`, và khi đổi công cụ thì bước đó mất {e5}. Tôi đo bằng cách chạy `tsc --noEmit` trên commit lỗi để xác nhận lỗi kiểu có ở đó. Cách sửa là thêm job typecheck chạy song song với build để không làm chậm, đặt nó là check bắt buộc trước khi merge {e8}, và bật `isolatedModules` để bắt các mẫu code mà transpiler từng file hiểu sai {e4}. Tôi không vá bằng optional chaining ở chỗ nổ, vì như vậy chỉ giấu triệu chứng {e10}. Cái giá là thêm phút CI; nếu typecheck chậm thì TypeScript 7 bản native giúp nhiều {e7}. Và typecheck không thay kiểm dữ liệu lúc chạy, vì kiểu bị xóa khi biên dịch {e6}.
:::

:::en
# CI is green but production throws a TypeError from an obvious type mistake: the build tool only transpiles, it does not type-check
## Scenario
The setup: a team has just moved a React app from webpack with `ts-loader` to Vite to speed up CI. In the same change, someone simplified the `build` script from `tsc -b && vite build` to `vite build`. Three weeks later, a PR changes `getOrders()` from returning `Order[]` to returning `{ items: Order[] }`, but misses one call site, `orders.map(...)`, on the order history page. CI is green, nobody spots it in review, and after the deploy the error tracker reports `TypeError: orders.map is not a function` on about 3% of sessions on that page {e9}.
## Question
Why did a type error that TypeScript would catch immediately slip through a green CI? How do you fix the pipeline so it does not happen again, while keeping the build fast?
## Diagram
The pipeline before and after the fix:

```mermaid
flowchart TD
  SRC["TS source"] --> TR["Vite or esbuild: transpile each file, strip types"]
  TR --> DIST["dist: green build"]
  DIST --> PROD["Production: TypeError"]
  SRC --> TC["typecheck job: tsc --noEmit on the whole project"]
  TC --> G{"Type errors?"}
  G -->|"Yes"| RED["Required check is red, merge blocked"]
  G -->|"No"| OK["Merge allowed"]
  DIST --> OK
```

Why transpiling cannot see this error:

```mermaid
flowchart LR
  A["api.ts: getOrders returns an object"] -.->|"transpiler reads one file"| T1["api.js"]
  B["history.tsx: orders.map"] -.->|"transpiler reads one file"| T2["history.js"]
  A --> CK["Type checker reads the whole module graph"]
  B --> CK
  CK --> ERR["Error: map does not exist on the object type"]
```
## How to approach it
**1. Measure: separate "it builds" from "the types are right".** Run `npx tsc --noEmit` on the commit that broke: the type error in `history.tsx` shows up at once, while `vite build` stays green. The reason is the tool's design: Vite only does a [[Transpile]] of `.ts` files and does not type-check, assuming type checking is handled by your IDE and build process {e2}. esbuild does not type-check either, and its docs say you still need to run `tsc -noEmit` in parallel {e1}. Next.js's Turbopack is the same: its docs say type checking is not done by Turbopack and suggest running `tsc --watch` or relying on the IDE {e3}.

**2. Narrow it down: where did the type-check step go.** Before, type checking was hidden inside `ts-loader` or inside the `build` script, since create-vite's React TS template declares `"build": "tsc -b && vite build"` {e5}. When the tool changed and the script was shortened, nobody added a separate step back. Why Vite does not do it for you: transpiling works per file, while type checking needs the entire module graph, and forcing type checking into the transform pipeline would give up Vite's speed advantage {e2}. In the setup, the bug sits exactly where two files talk to each other: `api.ts` changed its return type, `history.tsx` still uses the old one.

**3. Fix: add a parallel, required typecheck job.**
- Add a `typecheck` job running `tsc --noEmit` (or `tsc -b` with project references) in parallel with the `build` job, not after it, so it does not lengthen the wait; Vite recommends exactly this for production builds {e2}.
- Make `typecheck` a required status check in [[Branch protection]]: once enabled, every required check must pass before changes can be merged {e8}.
- Turn on `isolatedModules` in `tsconfig` so TypeScript warns about code patterns that a per-file transpiler cannot interpret correctly {e4}. esbuild recommends this flag because it compiles each file in isolation and cannot tell whether an imported name is a type or a value {e1}.
- During development, run `tsc --noEmit --watch` in a separate process, or use `vite-plugin-checker` if you want type errors shown directly in the browser {e2}.

**4. Verify.** Open a PR with a deliberate type error and confirm the `typecheck` job goes red and the merge button is blocked. Review the config to make sure this job is never skipped, because a required check with a skipped status still counts as passing {e8}.
## Trap: the obvious fix that is wrong
The common fix is to patch the exact spot that crashed: change it to `orders?.map(...)` or add `Array.isArray(orders)` and redeploy. The page stops crashing but shows an empty list, and the root cause is still there: CI does not type-check, so the other type errors sleeping in the codebase are still unseen; this is an experience-based judgement {e10}. Running `tsc --noEmit` once on `main` is usually the quickest way to find out how many more there are.

The second wrong fix is going back to `ts-loader` because "the new tool is buggy". The new tool is not buggy: not type-checking is documented behaviour of Vite, esbuild and Turbopack {e1} {e2} {e3}. Going back only loses speed and teaches nothing about the pipeline {e10}.
## Trade-offs
- **More CI minutes.** A parallel typecheck job does not lengthen the wait, but it still costs machine minutes and another dependency install. For a small repo, chaining `tsc --noEmit && vite build` in one job is simpler and good enough {e10}.
- **Type checking is slow in large repos.** That is why many teams skip a separate job. TypeScript 7 is a native port written in Go, and the TypeScript team reports speedups typically between 8x and 12x on full builds {e7}. Measure on your own repo before trusting that number.
- **`isolatedModules` forbids some patterns.** For example, namespaces are only allowed in files that are modules {e4}. An older codebase that uses such patterns heavily has to be fixed before turning it on.
- **Type checking does not replace runtime checks.** A green typecheck does not protect you from an API returning data in the wrong shape, because type annotations never change the runtime behaviour of the program {e6}.
## Follow-up questions
- **Why doesn't Vite just type-check for you?** Transpiling fits its on-demand, per-file compile model, while type checking needs knowledge of the whole module graph, so combining them would compromise Vite's speed {e2}. Vite recommends separating static analysis checks such as type checking or ESLint from the transform pipeline {e2}.
- **What does `isolatedModules` catch, and can it replace `tsc`?** It only makes TypeScript warn about code that a per-file transpiler cannot interpret correctly {e4}. For example, esbuild cannot tell whether an imported name is a type or a value, so it cannot know whether to drop it {e1}. It does not check whether `orders.map` fits the type; that is still `tsc`'s job {e1}.
- **Typecheck is green but production still gets a `TypeError` from API data. Now what?** TypeScript types are erased at compile time and never change runtime behaviour {e6}. Data from the network has to be checked at the boundary with [[Runtime validation]], for example a schema that parses the response before it enters the app; this is a design suggestion {e10}.
- **If the typecheck job is skipped because of a `paths` filter, does it still block the merge?** No. A required check with a successful, skipped or neutral status counts as passing {e8}. If you use path filters, make sure every change that can affect types triggers the job.
- **Do developers have to wait for CI to see type errors?** No: run `tsc --noEmit --watch` in a separate process, or use `vite-plugin-checker` so errors appear directly in the browser {e2}.
## 60-second model answer
The error slipped through because the new build tool only transpiles. Vite, esbuild and Turbopack all strip types without checking them, and all three say so in their docs {e1} {e2} {e3}. Type checking used to be hidden inside `ts-loader` or a build script like `tsc -b && vite build`, and it disappeared when the tool changed {e5}. I measure by running `tsc --noEmit` on the failing commit to confirm the type error is there. The fix is a typecheck job that runs in parallel with the build so it adds no wait, made a required check before merging {e8}, plus `isolatedModules` to catch patterns a per-file transpiler gets wrong {e4}. I would not patch the crash site with optional chaining, because that only hides the symptom {e10}. The cost is extra CI minutes; if type checking is slow, the native TypeScript 7 helps a lot {e7}. And type checking does not replace validating data at runtime, because types are erased at compile time {e6}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://esbuild.github.io/content-types/
  ghi-chu: "Trang nói esbuild does not do any type checking so you will still need to run tsc -noEmit in parallel with esbuild to check types. Trang cũng nói esbuild và Babel compile each file in isolation so they can't tell if an imported name is a type or a value, vì vậy you should enable the isolatedModules TypeScript configuration option."
- id: e2
  loai: nguon
  url: https://vite.dev/guide/features
  ghi-chu: "Mục Transpile Only nói Vite only performs transpilation on .ts files and does NOT perform type checking, giả định type checking do IDE và build process lo. Lý do: transpilation làm được per-file, type checking requires knowledge of the entire module graph, gộp vào sẽ compromise Vite's speed benefits. Khuyên separating static analysis checks (gồm ESLint), chạy tsc --noEmit in addition to Vite's build command, và khi dev chạy tsc --noEmit --watch hoặc dùng vite-plugin-checker."
- id: e3
  loai: nguon
  url: https://nextjs.org/docs/app/api-reference/turbopack
  ghi-chu: "Bảng hỗ trợ ngôn ngữ ghi: Type-checking is not done by Turbopack (run tsc --watch or rely on your IDE for type checks)."
- id: e4
  loai: nguon
  url: https://www.typescriptlang.org/tsconfig/isolatedModules.html
  ghi-chu: "Trang nói Setting the isolatedModules flag tells TypeScript to warn you if you write certain code that can't be correctly interpreted by a single-file transpilation process, và nêu ví dụ namespace chỉ được phép trong file là module khi bật cờ này."
- id: e5
  loai: nguon
  url: https://raw.githubusercontent.com/vitejs/vite/main/packages/create-vite/template-react-ts/package.json
  ghi-chu: "package.json của template react-ts trong create-vite có script \"build\": \"tsc -b && vite build\"."
- id: e6
  loai: nguon
  url: https://www.typescriptlang.org/docs/handbook/2/basic-types.html
  ghi-chu: "Handbook nói Type annotations never change the runtime behavior of your program, và Most TypeScript-specific code gets erased away."
- id: e7
  loai: nguon
  url: https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/
  ghi-chu: "Bài công bố TypeScript 7, a 10x faster native port of TypeScript, viết bằng Go, với shared memory multithreading và typically yield speedups between 8x and 12x on full builds."
- id: e8
  loai: nguon
  url: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches
  ghi-chu: "Mục Require status checks before merging nói Required status checks must have a successful, skipped, or neutral status before collaborators can make changes to a protected branch, và After enabling required status checks, all required status checks must pass before collaborators can merge changes."
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách sửa hay gặp (vá chỗ nổ bằng optional chaining, quay về công cụ cũ), về việc nối typecheck và build trong một job cho repo nhỏ, và gợi ý kiểm dữ liệu API bằng schema ở biên. Chưa có nguồn thống kê.
:::
