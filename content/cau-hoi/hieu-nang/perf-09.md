---
id: perf-09
mang: hieu-nang
tang: sau
tags: [ssr, ssg, isr, hydration, streaming, ttfb]
lien-quan: [react-18, react-19, react-16, perf-08]
cap-nhat: 2026-12-14
---

:::vi
# Trang danh mục viết bằng CSR có LCP kém, team muốn chuyển cả app sang SSR: chỉ số nào tốt lên, chỉ số nào có thể xấu đi, và khi nào SSG hay ISR hợp hơn
## Tình huống
Đề bài: trang danh mục của một site thương mại điện tử là [[CSR]] thuần. HTML gần rỗng, ảnh sản phẩm chỉ xuất hiện sau khi bundle JS tải xong, chạy, rồi gọi API. LCP p75 trên mobile ở dữ liệu thật là 4,8 giây {e9}. web.dev đặt mục tiêu LCP từ 2,5 giây trở xuống ở p75, nên con số này còn xa mức tốt {e8}. Site có khoảng 3 000 URL danh mục, nội dung giống nhau cho mọi người và đổi vài lần mỗi giờ; chỉ giỏ hàng và giá theo khu vực là khác nhau {e9}.

Tech lead đề xuất: "Chuyển toàn bộ app sang [[SSR]], SSR nhanh hơn CSR."
## Câu hỏi
Chuyển CSR sang SSR thì chỉ số nào tốt lên, chỉ số nào có thể xấu đi? Với trang danh mục này, bạn chọn chiến lược render nào, đo và kiểm chứng ra sao?
## Sơ đồ
Ba chiến lược, cùng một trang. Mỗi cách dời công việc sang chỗ khác, không xóa nó đi {e1}:

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant S as Server hoặc CDN
  Note over B,S: CSR
  S-->>B: HTML gần rỗng + link bundle
  B->>S: tải bundle, chạy JS, gọi API
  B->>B: dựng DOM, lúc này ảnh LCP mới được phát hiện
  Note over B,S: SSR có hydration
  S->>S: render HTML cho từng request, TTFB chờ việc này
  S-->>B: HTML đầy đủ, LCP sớm
  B->>B: tải và chạy JS hydrate, trông xong mà chưa bấm được
  Note over B,S: SSG hoặc ISR từ CDN
  S-->>B: HTML dựng sẵn, TTFB nhanh và ổn định
  B->>B: chỉ hydrate phần cần tương tác
```

Cây quyết định:

```mermaid
flowchart TD
  Q{"Nội dung đổi theo người dùng hay theo request?"} -->|"Không, đổi theo lần deploy"| SSG["SSG, phục vụ từ CDN"]
  Q -->|"Đổi định kỳ, giống nhau cho mọi người"| ISR["ISR hoặc SSG có revalidate"]
  Q -->|"Có, cần SEO hoặc LCP nhanh"| SSR["SSR streaming, giảm JS client"]
  Q -->|"App sau đăng nhập, tương tác dày"| CSR["CSR + code splitting theo route"]
  SSR --> H["Kiểm hydration: TBT, INP lúc tải"]
  ISR --> P["Phần cá nhân hóa render ở client, có giữ chỗ"]
```
## Cách xử lý
Câu hỏi không phải "SSR hay CSR nhanh hơn", mà là công việc render đang nằm ở đâu và chỉ số nào chịu.

**1. Đo trước khi chọn.** Dùng bản attribution của thư viện `web-vitals`: LCP được tách thành `timeToFirstByte`, `resourceLoadDelay`, `resourceLoadDuration` và `elementRenderDelay` {e6}. Với trang CSR, thường thấy `resourceLoadDelay` lớn vì ảnh LCP không nằm trong HTML, trong khi web.dev khuyên tài nguyên LCP phải phát hiện được từ mã HTML {e4}. Khoảng cách lớn giữa TTFB và FCP cũng là dấu hiệu kinh điển của site dựa nặng vào render phía client {e4}.

**2. Hiểu cái giá của từng chiến lược** theo web.dev:

- **CSR:** lượng JavaScript cần thiết có xu hướng tăng theo app và có thể làm xấu INP {e1}.
- **SSR:** thường cho FCP nhanh, nhưng tạo trang trên server mất thời gian nên có thể làm tăng TTFB {e1}. Kèm [[Hydration]], trang có thể trông như đã tải và tương tác được nhưng chưa phản hồi input cho tới khi script phía client chạy xong và gắn xong event handler {e1}. web.dev gọi đây là "One app for the price of two": server gửi cả mô tả UI, cả dữ liệu nguồn, cả bản cài đặt đầy đủ của UI để chạy lại ở client {e1}.
- **[[Static rendering]] (SSG):** render lúc build, FCP nhanh, TBT và INP thấp nếu giới hạn JS phía client, TTFB nhanh ổn định vì HTML không phải sinh động trên server, và triển khai được lên CDN {e1}. Nhược điểm là phải sinh HTML cho mọi URL, khó khi số URL lớn hoặc không đoán trước được {e1}.

**3. Chọn cho đề bài.** Nội dung danh mục giống nhau cho mọi người và đổi định kỳ, nên không cần render lại cho từng request.

- Phần danh mục dùng [[ISR]] của Next.js: trang được cache, hết thời gian `revalidate` thì request kế tiếp vẫn nhận bản cũ, đồng thời bản mới được sinh ở nền {e2}. Với nhiều URL, `generateStaticParams` dựng trước một danh sách trang lúc build, còn URL chưa dựng sẽ được sinh khi có request đầu tiên {e2}.
- Phần cá nhân hóa (giỏ hàng, giá theo khu vực) render ở client sau khi tải, có giữ chỗ cố định để không gây CLS. Trang cần cá nhân hóa vốn không hợp với static rendering {e1}.
- Phần chỉ hiển thị dùng [[Server Components]]: thư viện dùng để render nội dung tĩnh không nằm trong bundle gửi xuống client {e5}.

**4. Kiểm lại.** So LCP và INP p75 theo route trước và sau, không chỉ LCP. Kiểm TTFB không tăng: header `x-nextjs-cache` cho biết response là `HIT`, `STALE`, `MISS` hay `REVALIDATED` {e2}. Kiểm INP lúc tải không xấu đi vì hydration {e1}.
## Bẫy: cách sửa hiển nhiên mà sai
**Bẫy 1: SSR toàn bộ cho mỗi request vì "SSR nhanh hơn".** LCP có thể tốt lên, nhưng TTFB có thể tăng vì server render mỗi request {e1}. Nhiều giải pháp SSR không flush sớm, làm chậm TTFB, hoặc gửi gấp đôi dữ liệu dưới dạng state nhúng cho client {e1}. Còn nếu sau khi HTML về, phía client vẫn phải làm nhiều việc thì TBT và INP vẫn có thể cao hơn {e1}. Với trang giống nhau cho mọi người, render lại ở mỗi request là trả chi phí server cho một kết quả có thể cache.

**Bẫy 2: chỉ nhìn một chỉ số.** Đo mỗi LCP thì bỏ lọt hồi quy INP do hydration, đo mỗi TTFB thì bỏ lọt việc nội dung thật về muộn. web.dev ghi rằng việc flush sớm phần đầu của HTML cũng được tính vào TTFB, nên khó so TTFB giữa các nền tảng dùng tính năng khác nhau {e3}.
## Đánh đổi
- **ISR cho người dùng thấy bản cũ.** Người tới ngay sau khi hết hạn vẫn nhận trang cũ, bản mới chỉ có ở request sau {e2}. Không hợp với tồn kho hay giá cần chính xác từng giây.
- **ISR có ràng buộc hạ tầng.** Chỉ hỗ trợ Node.js runtime, không dùng được với static export {e2}. Chạy nhiều instance thì cache file-system mặc định là riêng từng instance {e2}.
- **SSR vẫn đáng khi cần dữ liệu tươi theo request.** Ưu điểm của SSR là lấy được dữ liệu "sống" hơn và phục vụ được nhiều loại request hơn static rendering {e1}. Đổi lại là chi phí tính toán ở server {e1}.
- **CSR vẫn hợp cho app sau đăng nhập, tương tác dày,** với điều kiện giữ JS chặt và chia code mạnh tay để giảm TBT, INP lúc tải {e1}.
## Câu đào sâu
- **Có 3 000 URL, dựng hết lúc build không?** Không cần. `generateStaticParams` dựng trước một danh sách, URL ngoài danh sách được sinh khi có request lần đầu, có thể đổi hành vi bằng `dynamicParams` {e2}. Static rendering thuần thì phải sinh HTML cho mọi URL có thể có, khó với site nhiều trang {e1}.
- **Quá trình sinh lại ở nền bị lỗi giữa chừng thì sao?** Next.js tiếp tục phục vụ dữ liệu sinh thành công gần nhất từ cache, và thử sinh lại ở request kế tiếp {e2}. Nên lỗi API tạm thời không làm sập trang, nhưng trang có thể cũ lâu hơn dự kiến.
- **Chạy 4 instance sau load balancer, gọi `revalidatePath` khi sửa danh mục thì sao?** Chỉ instance nhận lời gọi bị vô hiệu cache, các instance khác vẫn giữ bản cũ; cần cache handler dùng chung để phối hợp {e2}. `revalidatePath` cũng chỉ vô hiệu cache, việc sinh lại xảy ra ở request kế tiếp {e2}.
- **Streaming SSR giúp gì so với SSR thường?** HTML được gửi thành từng khúc để trình duyệt render dần, nên FCP nhanh hơn {e1}. Trình duyệt parse HTML stream từng phần và tự nhường luồng giữa chừng, khác với HTML do JS dựng ra {e7}. Nhưng TTFB của bên streaming trông tốt hơn vì lần flush sớm cũng được tính là byte đầu {e3}.
- **Giảm cái giá hydration thế nào?** Bớt JS phía client: Server Components cho phần tĩnh {e5}, hydrate dần từng phần thay vì khởi tạo cả app một lần {e1}. web.dev ghi partial rehydration đã chứng tỏ khó triển khai {e1}.
## Trả lời mẫu 60 giây
Tôi không hỏi SSR hay CSR nhanh hơn mà hỏi công việc render nằm ở đâu. Attribution LCP của `web-vitals` cho thấy trang này chậm vì ảnh LCP không nằm trong HTML, phải chờ JS và API {e4} {e6}. SSR thường làm FCP và LCP nhanh hơn, nhưng có thể làm tăng TTFB, và hydration có thể làm xấu TBT, INP: trang trông xong mà chưa bấm được {e1}. Nội dung danh mục giống nhau cho mọi người nên tôi chọn ISR: phục vụ HTML từ cache, hết hạn thì sinh lại ở nền {e2}. Giỏ hàng và giá theo khu vực render ở client có giữ chỗ, phần tĩnh dùng Server Components để bớt JS {e5}. Đánh đổi là người dùng có thể thấy bản cũ một lúc, và chạy nhiều instance cần cache dùng chung {e2}. Cuối cùng tôi so LCP, INP và TTFB p75 theo route trước và sau.
:::

:::en
# A CSR category page has poor LCP and the team wants to move the whole app to SSR: which metrics improve, which can get worse, and when SSG or ISR fits better
## Scenario
The setup: an e-commerce site's category page is pure [[CSR]]. The HTML is nearly empty, and product images only appear after the JS bundle downloads, runs and calls the API. Field p75 LCP on mobile is 4.8 seconds {e9}. web.dev sets the LCP target at 2.5 seconds or less at p75, so this is far from good {e8}. The site has about 3,000 category URLs; their content is the same for everyone and changes a few times an hour, and only the cart and regional prices differ {e9}.

The tech lead proposes: "Move the whole app to [[SSR]], SSR is faster than CSR."
## Question
When you move from CSR to SSR, which metrics improve and which can get worse? For this category page, which rendering strategy do you choose, and how do you measure and verify it?
## Diagram
Three strategies, one page. Each moves the work somewhere else instead of removing it {e1}:

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server or CDN
  Note over B,S: CSR
  S-->>B: near-empty HTML + bundle link
  B->>S: download bundle, run JS, call API
  B->>B: build DOM, only now is the LCP image discovered
  Note over B,S: SSR with hydration
  S->>S: render HTML per request, TTFB waits for this
  S-->>B: full HTML, early LCP
  B->>B: download and run JS to hydrate, looks ready but not clickable
  Note over B,S: SSG or ISR from a CDN
  S-->>B: prebuilt HTML, fast and stable TTFB
  B->>B: hydrate only the interactive parts
```

Decision tree:

```mermaid
flowchart TD
  Q{"Does content change per user or per request?"} -->|"No, per deploy"| SSG["SSG, served from a CDN"]
  Q -->|"Periodically, same for everyone"| ISR["ISR or SSG with revalidate"]
  Q -->|"Yes, needs SEO or fast LCP"| SSR["Streaming SSR, less client JS"]
  Q -->|"Logged-in app, heavy interaction"| CSR["CSR + route-level code splitting"]
  SSR --> H["Check hydration: TBT, INP during load"]
  ISR --> P["Personalized parts render on the client, with reserved space"]
```
## How to approach it
The question is not "is SSR or CSR faster" but where the rendering work sits and which metric pays for it.

**1. Measure before choosing.** Use the attribution build of the `web-vitals` library: LCP is broken into `timeToFirstByte`, `resourceLoadDelay`, `resourceLoadDuration` and `elementRenderDelay` {e6}. On a CSR page you typically see a large `resourceLoadDelay`, because the LCP image is not in the HTML, while web.dev says the LCP resource should be discoverable from the HTML source {e4}. A large gap between TTFB and FCP is also a classic sign of a site that relies heavily on client-side rendering {e4}.

**2. Know the cost of each strategy**, according to web.dev:

- **CSR:** the amount of JavaScript required tends to grow with the app, which can hurt INP {e1}.
- **SSR:** generally gives a fast FCP, but generating pages on the server takes time, which can increase TTFB {e1}. With [[Hydration]], the page can appear loaded and interactive but cannot respond to input until the client-side scripts have run and event handlers are attached {e1}. web.dev calls this "One app for the price of two": the server sends a description of the UI, the source data, and a complete copy of the UI's implementation that boots up again on the client {e1}.
- **[[Static rendering]] (SSG):** rendered at build time, with a fast FCP, low TBT and INP if client-side JS is limited, a consistently fast TTFB because the HTML is not generated on the server per request, and deployable to CDNs {e1}. The downside is generating HTML for every URL, which is hard when there are many URLs or they cannot be predicted {e1}.

**3. Choose for this setup.** Category content is the same for everyone and changes periodically, so there is no need to re-render it per request.

- The catalog uses Next.js [[ISR]]: pages are cached, and after the `revalidate` time the next request still gets the cached stale page while a new version is generated in the background {e2}. With many URLs, `generateStaticParams` prebuilds a list of pages at build time, and URLs not prebuilt are generated on the first request {e2}.
- The personalized parts (cart, regional prices) render on the client after load, with fixed reserved space so they don't cause CLS. Pages that need personalization do not work well with static rendering anyway {e1}.
- Display-only parts use [[Server Components]]: the libraries needed to render static content are not included in the bundle sent to the client {e5}.

**4. Verify.** Compare p75 LCP and INP per route before and after, not just LCP. Check that TTFB did not go up: the `x-nextjs-cache` header tells you whether a response was a `HIT`, `STALE`, `MISS` or `REVALIDATED` {e2}. Check that INP during load did not get worse because of hydration {e1}.
## Trap: the obvious fix that is wrong
**Trap 1: full per-request SSR because "SSR is faster".** LCP may improve, but TTFB can rise because the server renders every request {e1}. Many SSR solutions don't flush early, delay TTFB, or double the data sent as inlined state for the client {e1}. And if the client still has a lot of work to do after the HTML arrives, TBT and INP can still end up higher {e1}. For a page that is the same for everyone, rendering it on every request means paying server cost for a result you could cache.

**Trap 2: looking at one metric.** Measure only LCP and you miss an INP regression from hydration; measure only TTFB and you miss the real content arriving late. web.dev notes that early flushing of the start of the HTML is also counted as TTFB, which makes it hard to compare TTFB across platforms that use different features {e3}.
## Trade-offs
- **ISR shows users a stale page.** A visitor right after expiry still gets the old page; the new one only appears on a later request {e2}. It does not fit stock or prices that must be exact to the second.
- **ISR has infrastructure constraints.** It is only supported on the Node.js runtime and not with a static export {e2}. With multiple instances, the default file-system cache is per instance {e2}.
- **SSR is still worth it when you need fresh per-request data.** Its upside is pulling more "live" data and handling a wider set of requests than static rendering can {e1}. The price is server compute cost {e1}.
- **CSR still fits logged-in, interaction-heavy apps**, provided you keep a tight JS budget and split code aggressively to lower TBT and INP during load {e1}.
## Follow-up questions
- **With 3,000 URLs, do you build them all at build time?** No need. `generateStaticParams` prebuilds a list, URLs outside it are generated on their first request, and `dynamicParams` can change that behavior {e2}. Pure static rendering would have to generate HTML for every possible URL, which is hard for sites with many pages {e1}.
- **What if background regeneration fails halfway?** Next.js keeps serving the last successfully generated data from the cache and retries on the next request {e2}. So a temporary API error does not take the page down, but the page may stay stale longer than planned.
- **With 4 instances behind a load balancer, what happens when you call `revalidatePath` after editing a category?** Only the instance that receives the call is invalidated; the others keep the old copy, so you need a shared cache handler to coordinate {e2}. `revalidatePath` also only invalidates; regeneration happens on the next request {e2}.
- **How does streaming SSR help over plain SSR?** HTML is sent in chunks that the browser renders progressively, which speeds up FCP {e1}. The browser parses streamed HTML incrementally and yields along the way, unlike HTML built by JavaScript {e7}. But the streaming side's TTFB looks better because the early flush counts as the first byte {e3}.
- **How do you reduce the cost of hydration?** Ship less client JS: Server Components for static parts {e5}, and booting parts of the page progressively instead of initializing the whole app at once {e1}. web.dev notes that partial rehydration has proven difficult to implement {e1}.
## 60-second model answer
I don't ask whether SSR or CSR is faster; I ask where the rendering work sits. LCP attribution from `web-vitals` shows this page is slow because the LCP image is not in the HTML and waits for JS and the API {e4} {e6}. SSR usually makes FCP and LCP faster, but it can raise TTFB, and hydration can hurt TBT and INP: the page looks ready but does not respond {e1}. Category content is the same for everyone, so I choose ISR: HTML is served from cache and regenerated in the background after it expires {e2}. Cart and regional prices render on the client with reserved space, and static parts use Server Components to cut JS {e5}. The trade-off is that users may see a stale page for a while, and multiple instances need a shared cache {e2}. Finally I compare p75 LCP, INP and TTFB per route before and after.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/articles/rendering-on-the-web
  ghi-chu: "Nguyên văn: \"generating pages on the server takes time, which can increase your page's TTFB\"; \"Server-side rendered pages can appear to be loaded and interactive, but can't\"; \"A rehydration problem: One app for the price of two\"; \"the amount of JavaScript required tends to grow as an application grows, which can impact a page's INP\"; \"One of the downsides to static rendering is that it must generate individual\"; \"Pages that need personalization\"; \"Partial rehydration has proven difficult to implement.\"; \"Many server-side rendering solutions don't flush early, delay TTFB, or double the data being sent\"."
- id: e2
  loai: nguon
  url: https://nextjs.org/docs/app/guides/incremental-static-regeneration
  ghi-chu: "Nguyên văn: \"the next request will still return the cached (now stale) page\"; \"a new version of the page begins generating in the background\"; \"ISR is only supported when using the Node.js runtime (default).\"; \"ISR is not supported when creating a Static Export.\"; \"When running multiple instances, the default file-system cache is per-instance. On-demand revalidation only invalidates the instance that receives the call.\"; \"the last successfully generated data will continue to be served from the cache\"; \"revalidatePath invalidates the cache entries but regeneration happens on the next request\"; giá trị x-nextjs-cache HIT, STALE, MISS, REVALIDATED."
- id: e3
  loai: nguon
  url: https://web.dev/articles/ttfb
  ghi-chu: "Nguyên văn: \"this does make it difficult to compare TTFB across different platforms or technologies depending on what features they use\"; \"This is another reason why all these are measured as responseStart and so TTFB.\""
- id: e4
  loai: nguon
  url: https://web.dev/articles/optimize-lcp
  ghi-chu: "Nguyên văn: \"your LCP resource should be discoverable from the HTML source\"; \"a classic sign of a site that relies heavily on client-side rendering\"."
- id: e5
  loai: nguon
  url: https://react.dev/reference/rsc/server-components
  ghi-chu: "Nguyên văn: \"the bundle does not include the expensive libraries needed to render the static content\"."
- id: e6
  loai: nguon
  url: https://github.com/GoogleChrome/web-vitals
  ghi-chu: README liệt kê các trường attribution của LCP gồm timeToFirstByte, resourceLoadDelay, resourceLoadDuration, elementRenderDelay.
- id: e7
  loai: nguon
  url: https://web.dev/articles/optimize-inp
  ghi-chu: "Nguyên văn: \"The browser optimizes how it handles a stream by incrementally parsing chunks of that stream as they arrive, and rendering them bit by bit.\""
- id: e8
  loai: nguon
  url: https://web.dev/articles/lcp
  ghi-chu: "Nguyên văn: \"sites should strive to have Largest Contentful Paint of 2.5 seconds or less\"; \"a good threshold to measure is the 75th percentile of page loads\"."
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
:::
