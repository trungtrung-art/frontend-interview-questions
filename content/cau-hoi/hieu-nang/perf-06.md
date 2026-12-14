---
id: perf-06
mang: hieu-nang
tang: sau
tags: [code-splitting, dynamic-import, react-lazy, bundle, performance-budget]
lien-quan: [perf-05, perf-03, js-23, js-22, web-01]
cap-nhat: 2026-12-14
---

:::vi
# JavaScript ban đầu của dashboard tăng gấp đôi, INP lúc mới tải xấu đi: tách bundle theo route và theo hành động, và vì sao lazy() mọi component là sai
## Tình huống
Đề bài: sau ba tháng, JavaScript tải lúc đầu của một dashboard React tăng từ khoảng 300 KB lên 650 KB (đã nén) {e10}. [[RUM]] cho thấy [[INP]] p75 xấu đi, và phần lớn các tương tác chậm xảy ra trong vài giây đầu sau khi tải, với pha input delay lớn {e10}. Thư viện biểu đồ chỉ dùng ở trang Báo cáo, và thư viện xuất Excel chỉ dùng khi bấm nút "Xuất file", nhưng cả hai đều nằm trong entry chunk.

Một bạn đề xuất: "Bọc mọi component bằng `lazy()` là xong."
## Câu hỏi
Vì sao bundle lớn làm INP xấu chứ không chỉ làm tải chậm, bạn đo và tách bundle thế nào, và tách tới mức nào thì phản tác dụng?
## Sơ đồ
Ranh giới tách hợp lý: route và hành động hiếm dùng:

```mermaid
flowchart LR
  E["Entry: main.js"] --> V["vendor chung: react, router"]
  E --> R1["route Trang chủ"]
  E -.->|"import() khi vào route"| R2["route Báo cáo"]
  R2 -.->|"import() khi mở tab"| C["thư viện biểu đồ"]
  R2 -.->|"import() khi bấm Xuất file"| X["thư viện xuất Excel"]
```

Quy trình giảm bundle:

```mermaid
flowchart TD
  A["Đo: analyzer trên build production, Coverage, RUM có loadState"] --> B{"Thứ gì to?"}
  B -->|"Thư viện chỉ dùng ở vài route"| S1["lazy() ở cấp route"]
  B -->|"Thư viện chỉ dùng khi bấm"| S2["import() trong handler"]
  B -->|"Một gói bị gộp hai lần"| S3["Dedupe phiên bản trong lockfile"]
  S1 --> V["Đo lại, đặt budget trong CI"]
  S2 --> V
  S3 --> V
```
## Cách xử lý
**1. Hiểu vì sao JavaScript tốn hai lần.** Ngoài byte trên mạng, mỗi script phải được parse, compile và chạy trên [[Main thread]], vì JavaScript được biên dịch just-in-time trước khi chạy {e1}. Trong lúc trang tải, việc đánh giá script là một thứ có thể kéo dài input delay của tương tác {e2}. Gửi một bundle lớn duy nhất dễ chặn main thread hơn {e1}. Nên bundle phình ra làm xấu INP ở những giây đầu, đúng triệu chứng của đề bài {e1} {e10}.

**2. Đo.** Ở field, bản attribution của `onINP` trong `web-vitals` có `loadState`, trạng thái tải của tài liệu lúc xảy ra tương tác INP, và `inputDelay` {e3}. Gom theo hai trường này xác nhận tương tác chậm rơi vào lúc tải {e3} {e11}. Ở lab, build production rồi mở tab Coverage của DevTools: nó báo tổng byte đã dùng và chưa dùng của từng file CSS và JavaScript {e4}. Insight của Performance panel còn chỉ ra JavaScript cũ và JavaScript bị trùng lặp {e5}. Dùng một bundle analyzer dạng treemap để thấy module nào nằm trong chunk nào; đây là công cụ quen dùng, câu này không dẫn tài liệu riêng {e11}.

**3. Khoanh vùng.** Analyzer cho thấy thư viện biểu đồ bị import tĩnh trong một component dùng chung ở layout, nên vào entry chunk; thư viện Excel cũng import tĩnh ở đầu file {e10}.

**4. Sửa: tách theo route và theo hành động.**

- **Theo route.** Thay import tĩnh bằng `lazy(() => import('./Reports'))` để hoãn tải code của component tới lần render đầu tiên, và bọc trong `<Suspense>` để hiện trạng thái đang tải {e6}. Luôn khai báo `lazy` ở cấp module: khai báo bên trong component khác thì mọi state bị reset ở mỗi lần re-render {e6}. Promise và kết quả được cache, nên React không gọi hàm `load` quá một lần {e6}.
- **Theo hành động.** Thư viện Excel chỉ cần khi bấm, nên gọi `import()` trong handler. Module được hoãn tải về sau giúp giảm tranh chấp main thread lúc khởi động, và mỗi lời gọi `import()` tách việc compile và đánh giá module đó thành task riêng {e1}.
- **Bundler lo phần chunk chung.** Vite tự viết lại lời gọi `import()` kèm bước preload, nên khi chunk A được yêu cầu, chunk chung C mà A cần được tải song song thay vì thêm một vòng mạng {e7}. CSS dùng trong chunk async được tách ra file riêng và tải kèm chunk đó {e7}.

```js
// Tách theo hành động: chỉ tải thư viện khi người dùng bấm
exportButton.addEventListener('click', async () => {
  exportButton.disabled = true;          // phản hồi ngay cho khung hình kế tiếp
  const { exportToXlsx } = await import('./export-xlsx.js');
  await exportToXlsx(currentRows);
  exportButton.disabled = false;
});
```

**5. Kiểm lại và chặn hồi quy.** Chạy lại analyzer và Coverage trên build production {e4} {e11}. Đặt budget: webpack có `performance.hints`, mặc định là `'warning'` ở mode production, và ngưỡng `maxAssetSize`, `maxEntrypointSize` mặc định đều là 250000 byte {e8}. Ở field, theo dõi INP p75 của các tương tác có `loadState` là lúc đang tải {e3}.
## Bẫy: cách sửa hiển nhiên mà sai
**`lazy()` cho mọi component.** Mỗi chunk tải khi cần là một request, và chuỗi `import()` lồng nhau buộc mỗi tầng phải chờ tầng trước tải và chạy xong mới bắt đầu, mỗi tầng tốn một vòng mạng nối tiếp {e8}. webpack có hẳn các kiểm tra cho hai lỗi này: `asyncChunkWaterfalls` báo chuỗi `import()` như vậy, `tinyChunks` báo chunk tải khi cần mà nhỏ tới mức chi phí request lớn hơn số byte nó hoãn được {e8}. Tách quá nhỏ còn làm người dùng phải chờ mạng đúng lúc bấm vào từng mảnh UI; đây là nhận định kinh nghiệm {e11}.

**Khai báo `lazy()` bên trong component.** Mỗi lần re-render tạo một component lazy mới, và state bị reset {e6}.

**`import()` một module rất lớn đúng lúc người dùng tương tác.** Lời gọi đó sinh ra một task đánh giá script lớn, có thể cản main thread phản hồi input nếu tương tác xảy ra cùng lúc {e1}. Tách theo hành động không có nghĩa là để nguyên thư viện khổng lồ rồi tải lúc bấm; vẫn phải xem kích thước của chính chunk đó {e1} {e11}.
## Đánh đổi
- **Ít chunk hay nhiều chunk.** Script lớn nén tốt hơn, nhưng dễ dồn việc đánh giá đắt vào ít task hơn, và làm mất cache cả khối khi có thay đổi nhỏ, nên hiệu quả cache kém đi {e1}. Nhiều chunk nhỏ hơn thì cache bền hơn nhưng nhiều request hơn {e1} {e8}.
- **Chờ mạng lúc vào route lazy.** Người dùng phải chờ chunk tải lần đầu khi vào route; có thể prefetch khi rê chuột lên link hoặc khi trình duyệt rảnh. Đây là nhận định kinh nghiệm {e11}.
- **Chunk lỗi sau deploy.** Tab cũ có thể xin một chunk mà bản deploy mới đã xóa, nên tách bundle phải đi kèm cách xử lý lỗi tải chunk; đây là nhận định vận hành, xem câu riêng về chủ đề này {e11}.
## Câu đào sâu
- **Kích thước sau nén nhỏ mà INP lúc tải vẫn xấu, vì sao?** Byte trên mạng chỉ là một nửa; script vẫn phải được parse, compile và chạy trên main thread, và đó là thứ kéo dài input delay lúc tải {e1} {e2}. Việc đánh giá script làm trên mã đã giải nén, nên budget nên đặt cho cả kích thước sau nén lẫn trước nén; câu sau là nhận định kinh nghiệm {e11}.
- **Vite đã preload chunk chung, sao vẫn có thể bị thác nước?** Preload của Vite xử lý chunk chung mà một chunk async cần {e7}. Nhưng nếu chính code của bạn gọi `import()` lồng nhau, tầng sau chỉ bắt đầu khi tầng trước đã tải và chạy, mỗi tầng một vòng mạng {e8}.
- **Một thư viện bị gộp hai lần với hai phiên bản: phát hiện thế nào?** Insight của Performance panel chỉ ra JavaScript bị trùng lặp {e5}. webpack có kiểm tra `duplicatePackages` báo gói có mặt nhiều lần, khác phiên bản hoặc nhiều bản sao cùng phiên bản {e8}.
- **Tách script ra nhiều file nhỏ có giúp INP lúc tải không?** Có: mỗi phần tử `<script>` khởi một task riêng để đánh giá script, nên nhiều script nhỏ thành nhiều task nhỏ thay vì một task lớn chặn main thread {e1}. Nhưng vẫn phải cân hiệu quả nén và việc mất cache {e1}.
- **Làm sao chặn PR sau thêm lại một import tĩnh nặng?** Đặt budget kích thước trong CI, ví dụ `performance.hints` của webpack với `maxEntrypointSize`, và cho build thất bại khi vượt {e8}.
## Trả lời mẫu 60 giây
JavaScript tốn hai lần: byte trên mạng và thời gian parse, compile, chạy trên main thread {e1}. Việc đánh giá script lúc tải kéo dài input delay, nên bundle phình làm INP xấu ở những giây đầu {e2}. Tôi xác nhận ở field bằng loadState và inputDelay trong attribution của web-vitals, rồi build production, xem Coverage và analyzer để biết thư viện nào nằm sai chunk {e3} {e4}. Tôi tách theo route bằng lazy khai báo ở cấp module, bọc Suspense, và tách theo hành động bằng import trong handler cho thư viện chỉ dùng khi bấm {e6} {e1}. Tôi không lazy mọi component, vì chuỗi import lồng nhau và chunk tí hon tốn thêm vòng mạng {e8}. Đánh đổi là chunk lớn nén tốt hơn nhưng dồn việc vào ít task và mất cache cả khối {e1}. Cuối cùng đặt budget trong CI để chặn hồi quy {e8}.
:::

:::en
# A dashboard's initial JavaScript doubled and INP right after load got worse: splitting the bundle by route and by action, and why lazy() on every component is wrong
## Scenario
The setup: over three months, the initial JavaScript of a React dashboard grew from about 300 KB to 650 KB (compressed) {e10}. [[RUM]] shows p75 [[INP]] getting worse, and most slow interactions happen in the first few seconds after load, with a large input delay phase {e10}. The chart library is only used on the Reports page, and the Excel export library only when the "Export" button is clicked, but both sit in the entry chunk.

A teammate proposes: "Wrap every component in `lazy()` and we're done."
## Question
Why does a large bundle hurt INP and not just load time, how do you measure and split the bundle, and how far can you split before it backfires?
## Diagram
Sensible split boundaries: routes and rarely used actions:

```mermaid
flowchart LR
  E["Entry: main.js"] --> V["shared vendor: react, router"]
  E --> R1["Home route"]
  E -.->|"import() on entering the route"| R2["Reports route"]
  R2 -.->|"import() when the tab opens"| C["chart library"]
  R2 -.->|"import() on clicking Export"| X["Excel export library"]
```

Bundle reduction workflow:

```mermaid
flowchart TD
  A["Measure: analyzer on a production build, Coverage, RUM with loadState"] --> B{"What is big?"}
  B -->|"A library used only on a few routes"| S1["lazy() at the route level"]
  B -->|"A library used only on click"| S2["import() inside the handler"]
  B -->|"A package bundled twice"| S3["Dedupe versions in the lockfile"]
  S1 --> V["Measure again, set a budget in CI"]
  S2 --> V
  S3 --> V
```
## How to approach it
**1. Understand why JavaScript costs twice.** Besides bytes on the network, every script has to be parsed, compiled and executed on the [[Main thread]], because JavaScript is compiled just-in-time before execution {e1}. While the page loads, script evaluation is one thing that can extend an interaction's input delay {e2}. Sending one large bundle is more likely to block the main thread {e1}. So a growing bundle hurts INP in the first seconds, which is exactly the symptom in the scenario {e1} {e10}.

**2. Measure.** In the field, the attribution build of `onINP` in `web-vitals` includes `loadState`, the loading state of the document when the INP interaction happened, and `inputDelay` {e3}. Grouping by these two fields confirms that the slow interactions fall during load {e3} {e11}. In the lab, make a production build and open the DevTools Coverage tab: it reports the total used and unused bytes of each CSS and JavaScript file {e4}. Performance panel insights also point out legacy and duplicated JavaScript {e5}. Use a treemap bundle analyzer to see which module sits in which chunk; it is a common tool and this answer cites no specific docs for it {e11}.

**3. Narrow it down.** The analyzer shows the chart library statically imported in a shared layout component, so it lands in the entry chunk; the Excel library is also statically imported at the top of a file {e10}.

**4. Fix: split by route and by action.**

- **By route.** Replace the static import with `lazy(() => import('./Reports'))` to defer loading the component's code until it first renders, and wrap it in `<Suspense>` to show a loading state {e6}. Always declare `lazy` at the module's top level: declaring it inside another component resets all state on every re-render {e6}. Both the Promise and its result are cached, so React does not call `load` more than once {e6}.
- **By action.** The Excel library is only needed on click, so call `import()` inside the handler. Deferring modules to load later reduces main-thread contention during startup, and each `import()` call puts that module's compilation and evaluation in its own task {e1}.
- **Let the bundler handle shared chunks.** Vite automatically rewrites code-split `import()` calls with a preload step, so when chunk A is requested, the common chunk C it needs is fetched in parallel instead of adding a network round trip {e7}. CSS used in an async chunk is extracted into its own file and loaded with that chunk {e7}.

```js
// Split by action: load the library only when the user clicks
exportButton.addEventListener('click', async () => {
  exportButton.disabled = true;          // immediate feedback for the next frame
  const { exportToXlsx } = await import('./export-xlsx.js');
  await exportToXlsx(currentRows);
  exportButton.disabled = false;
});
```

**5. Verify and prevent regressions.** Re-run the analyzer and Coverage on a production build {e4} {e11}. Set a budget: webpack has `performance.hints`, which defaults to `'warning'` in production mode, and `maxAssetSize` and `maxEntrypointSize` both default to 250000 bytes {e8}. In the field, track p75 INP for interactions whose `loadState` is during load {e3}.
## Trap: the obvious fix that is wrong
**`lazy()` on every component.** Each on-demand chunk is a request, and nested `import()` chains force each level to wait until the previous one has arrived and run, so every level costs a round trip in series {e8}. webpack has dedicated checks for both problems: `asyncChunkWaterfalls` reports such `import()` chains, and `tinyChunks` reports on-demand chunks so small that the request costs more than the bytes it defers {e8}. Splitting too finely also makes users wait on the network right when they click each piece of UI; this is an experience-based observation {e11}.

**Declaring `lazy()` inside a component.** Each re-render creates a new lazy component, and state is reset {e6}.

**`import()` of a very large module right when the user interacts.** That call kicks off a large script evaluation task, which can interfere with the main thread's ability to respond to input if an interaction happens at the same time {e1}. Splitting by action does not mean keeping a huge library and loading it on click; you still have to look at the size of that chunk itself {e1} {e11}.
## Trade-offs
- **Fewer chunks or more chunks.** Larger scripts compress better, but tend to put expensive evaluation into fewer tasks and invalidate the cache for the whole block on small changes, lowering caching efficiency {e1}. More, smaller chunks cache better but mean more requests {e1} {e8}.
- **Waiting on the network when entering a lazy route.** Users wait for the chunk the first time they enter the route; you can prefetch on link hover or when the browser is idle. This is an experience-based observation {e11}.
- **Chunk errors after deploys.** An old tab may request a chunk that the new deploy removed, so bundle splitting needs a way to handle chunk load failures; this is an operational observation, covered in its own question {e11}.
## Follow-up questions
- **The compressed size is small but INP during load is still bad: why?** Network bytes are only half of it; the script still has to be parsed, compiled and executed on the main thread, and that is what extends input delay during load {e1} {e2}. Script evaluation works on the uncompressed code, so set budgets for both compressed and uncompressed sizes; that last point is an experience-based observation {e11}.
- **Vite already preloads common chunks, so how can there still be a waterfall?** Vite's preload handles the common chunks an async chunk needs {e7}. But if your own code nests `import()` calls, each level only starts after the previous one has loaded and run, one round trip per level {e8}.
- **A library is bundled twice in two versions: how do you find it?** Performance panel insights point out duplicated JavaScript {e5}. webpack has a `duplicatePackages` check that reports packages included more than once, in different versions or as several copies of the same version {e8}.
- **Does splitting scripts into several smaller files help INP during load?** Yes: each `<script>` element kicks off its own task to evaluate the script, so several small scripts become several small tasks instead of one large task blocking the main thread {e1}. But you still have to weigh compression efficiency and cache invalidation {e1}.
- **How do you stop a later PR from adding a heavy static import back?** Set a size budget in CI, for example webpack's `performance.hints` with `maxEntrypointSize`, and fail the build when it is exceeded {e8}.
## 60-second model answer
JavaScript costs twice: bytes on the network and time to parse, compile and run on the main thread {e1}. Script evaluation during load extends input delay, so a growing bundle hurts INP in the first seconds {e2}. I confirm it in the field with loadState and inputDelay from the web-vitals attribution, then make a production build and check Coverage and an analyzer to see which libraries sit in the wrong chunk {e3} {e4}. I split by route with lazy declared at module level and wrapped in Suspense, and by action with import inside the handler for libraries only used on click {e6} {e1}. I don't lazy-load every component, because nested import chains and tiny chunks add network round trips {e8}. The trade-off is that bigger chunks compress better but concentrate work into fewer tasks and lose cache as a whole {e1}. Finally I set a budget in CI to block regressions {e8}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/articles/script-evaluation-and-long-tasks
  ghi-chu: "JavaScript is compiled just-in-time before execution; each script element kicks off a task to evaluate the requested script (parsed, compiled, executed); one large script bundle is more likely to block the main thread; dynamic import() có hai lợi thế: Modules which are deferred to load later reduce main thread contention during startup, và each call will effectively separate the compilation and evaluation of each module to its own task; a dynamic import() that loads a very large module will kick off a rather large script evaluation task ... can interfere with ... user input; Larger scripts will compress better, but are more likely to involve more expensive script evaluation work in fewer tasks, and result in browser cache invalidation."
- id: e2
  loai: nguon
  url: https://web.dev/articles/optimize-inp
  ghi-chu: "One thing that can extend an interaction's input delay while a page loads is script evaluation."
- id: e3
  loai: nguon
  url: https://github.com/GoogleChrome/web-vitals
  ghi-chu: "Attribution của onINP có inputDelay (main thread being busy with other work) và loadState (The loading state of the document at the time when the interaction corresponding to INP occurred)."
- id: e4
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/coverage
  ghi-chu: "The Coverage panel lets you record your page and view a report of the total used and unused bytes of CSS and Javascript resources."
- id: e5
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/performance/reference
  ghi-chu: "Insights của Performance panel gồm third parties, as well as legacy and duplicated JavaScript resources."
- id: e6
  loai: nguon
  url: https://react.dev/reference/react/lazy
  ghi-chu: "lazy hoãn tải code của component until it's rendered for the first time; Use Suspense to display a loading indicator; Do not declare lazy components inside other components ... all state to be reset on re-renders, always declare them at the top level of your module; Both the returned Promise and the Promise's resolved value will be cached, so React will not call load more than once."
- id: e7
  loai: nguon
  url: https://vite.dev/guide/features
  ghi-chu: "Vite automatically rewrites code-split dynamic import calls with a preload step so that when A is requested, C is fetched in parallel (tránh extra network roundtrip); CSS Code Splitting: Vite tự tách CSS dùng trong async chunk ra file riêng, tải qua link khi chunk được tải."
- id: e8
  loai: nguon
  url: https://webpack.js.org/configuration/performance/
  ghi-chu: "performance.hints mặc định 'warning' ở mode production; performance.maxAssetSize number = 250000 và performance.maxEntrypointSize number = 250000; asyncChunkWaterfalls: chains of import() calls where each chunk can only be requested once the one before it has arrived and run, so every level of the chain costs a round trip in series; tinyChunks: chunks loaded on demand but carry less than splitChunks.minSize, where the request costs more than the bytes it defers; duplicatePackages: packages included more than once, either in different versions or as several copies of the same version."
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu và kết quả analyzer giả định để dựng tình huống, không phải số đo thật.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm (dùng bundle analyzer dạng treemap, gom RUM theo loadState, tách quá nhỏ làm chờ mạng lúc bấm, prefetch route lazy, budget cho cả kích thước trước nén, chunk lỗi sau deploy xem js-23). Chưa đối chiếu với trang nói thẳng.
:::
