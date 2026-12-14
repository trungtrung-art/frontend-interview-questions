---
id: infra-06
mang: ha-tang
tang: khai-niem
tags: [spa-fallback, cdn, cache-control, deploy, mime-type]
lien-quan: [js-23, web-05]
cap-nhat: 2026-12-14
---

:::vi
# Tải lại trang /orders/42 thì 404, sửa bằng cách đổi mọi 404 thành index.html thì chunk thiếu báo lỗi MIME: cấu hình SPA fallback, cache HTML và thứ tự deploy trên CDN
## Tình huống
Đề bài: một SPA build bằng Vite, thư mục `dist` được đẩy lên object storage, phía trước là CDN. Router chạy phía client với đường dẫn sạch như `/orders/42`. Ba chuyện xảy ra liên tiếp:

- Người dùng mở link `/orders/42` trong email, hoặc bấm F5 ở trang đó, thì nhận 404.
- Một bạn trong team sửa nhanh bằng cấu hình CDN: mọi phản hồi 404 từ origin được đổi thành nội dung `/index.html` với mã 200. Deep link chạy lại.
- Từ đó, mỗi lần deploy, công cụ theo dõi lỗi nhận khoảng 300 lỗi "Expected a JavaScript module script but the server responded with a MIME type of text/html" {e9}. Cùng lúc, một số người dùng báo vẫn thấy giao diện cũ nhiều giờ sau deploy {e9}.

Lý do chunk cũ biến mất sau deploy đã được bàn ở câu về lỗi tải chunk; câu này tập trung vào việc server trả gì cho đường dẫn không có file, header cache của HTML, và thứ tự đẩy file.
## Câu hỏi
Vì sao deep link 404, vì sao cách sửa "mọi 404 thành index.html" lại đẻ ra lỗi MIME, và bạn cấu hình fallback, cache và quy trình deploy cho một SPA tĩnh trên CDN thế nào?
## Sơ đồ
Quy tắc định tuyến đúng ở CDN: chỉ đường điều hướng mới được quay về `index.html`.

```mermaid
flowchart TD
  REQ["Request tới CDN"] --> F{"Đường dẫn khớp một file có thật?"}
  F -->|"Có"| FILE["Trả file với header cache của loại file đó"]
  F -->|"Không"| A{"Nằm trong /assets/ hoặc là file tĩnh?"}
  A -->|"Có"| N404["404 thật, trình duyệt báo đúng là thiếu file"]
  A -->|"Không"| IDX["Trả index.html mã 200, Cache-Control no-cache"]
```

Thứ tự một lần deploy an toàn:

```mermaid
sequenceDiagram
  participant CI as Job deploy
  participant S as Object storage
  participant CDN as CDN
  participant B as Trình duyệt
  CI->>S: 1. Đẩy assets có hash, giữ assets cũ
  CI->>S: 2. Đẩy index.html mới sau cùng
  CI->>CDN: 3. Invalidate riêng index.html
  B->>CDN: Tải lại trang
  CDN->>S: index.html no-cache nên phải xác thực lại
  S-->>B: index.html mới trỏ tới assets mới đã có sẵn
```
## Cách xử lý
**Đo.** Trong tab Network của DevTools, xem ba request: `/orders/42` khi tải trực tiếp, một chunk `.js` không tồn tại, và `index.html`. Khi một [[Chunk]] thiếu bị đổi thành `index.html`, response có mã 200 nhưng `Content-Type` là `text/html`. Trình duyệt chỉ chạy module khi server trả `Content-Type` là một MIME type JavaScript, nếu không sẽ báo lỗi kiểm tra MIME nghiêm ngặt và không chạy script {e4}. Với CloudFront, log chuẩn còn cho thấy dấu vết: khi đổi 404 thành 200, cột `sc-status` ghi 200 nhưng cột `x-edge-result-type` vẫn ghi `Error` {e5}. Cuối cùng xem header `Cache-Control` của `index.html`.

**Khoanh vùng.** Có ba nguyên nhân riêng:

1. **Deep link 404.** Object storage không có file nào ở `/orders/42`; origin trả 404 và CDN chuyển nguyên mã đó cho người dùng {e6}. Đường dẫn đó chỉ tồn tại trong router phía client.
2. **Lỗi MIME.** Quy tắc đổi mã ở CDN áp cho mọi 404, không phân biệt trang hay file. CloudFront cho phép trả một trang lỗi tùy chỉnh kèm mã 200 thay cho mã lỗi của origin {e5}. Vậy request tới chunk đã mất cũng nhận HTML với mã 200, và thay vì một 404 dễ hiểu, trình duyệt báo lỗi MIME {e4}.
3. **Vẫn thấy bản cũ.** Nếu `index.html` không có header `Cache-Control`, cache được phép lưu nó theo heuristic {e3}. HTML là con trỏ tới các file có hash, nên HTML cũ trong cache nghĩa là cả bản cũ {e2}.

**Sửa.**

1. **Fallback chỉ cho đường điều hướng.** Trả `index.html` với 200 cho đường dẫn không khớp file và không nằm trong thư mục asset; asset thiếu thì trả 404 thật. Vite có ví dụ Firebase Hosting rewrite mọi đường về `"destination": "/index.html"` {e1}. Netlify dùng quy tắc `/* /index.html 200`, và mặc định không che một URL có file thật, nên file có thật vẫn được trả nguyên {e7}. Nhưng một file asset đã bị xóa thì không còn file thật để che, nên vẫn rơi vào quy tắc `/*`: Netlify nói quy tắc này trả `index.html` thay cho 404 với bất kỳ URL nào {e7}. Cần một quy tắc riêng trả 404 cho `/assets/*` đặt trước quy tắc SPA; đây là suy luận từ cách quy tắc hoạt động, chưa chạy thử {e10}. Trên CloudFront, thay vì đổi mọi 404 bằng trang lỗi tùy chỉnh, dùng một hàm ở edge viết lại URI không có phần mở rộng về `/index.html`; đây là kinh nghiệm, chưa đối chiếu ví dụ chính thức {e10}.
2. **Hai chính sách cache.** File có hash: `Cache-Control: max-age=31536000, immutable`; `index.html`: `no-cache`, đây là mẫu [[Cache busting]] mà MDN mô tả {e3}. Tài liệu Vite cũng dặn đặt `Cache-Control: no-cache` cho file HTML, nếu không asset cũ vẫn được tham chiếu {e2}.
3. **Thứ tự đẩy file.** Đẩy asset trước, `index.html` sau cùng, không xóa asset cũ ngay, rồi invalidate riêng `index.html` ở CDN. CloudFront khuyên dùng tên file có phiên bản cho file đổi thường xuyên, vì invalidate không chạm tới cache của trình duyệt hay proxy công ty {e8}. Vì vậy invalidate chỉ là bước phụ, header `no-cache` mới là thứ quyết định.

**Kiểm lại.** Sau deploy, `curl -I` ba đường: `/orders/42` phải là 200 `text/html` với `no-cache`; `/assets/khong-co.js` phải là 404; một chunk có thật phải có `immutable`. Mở một tab, deploy bản mới, tải lại: trang lấy HTML mới ngay. Theo dõi số lỗi MIME trong công cụ theo dõi lỗi về 0.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa hiển nhiên là cấu hình CDN đổi mọi 404 thành `index.html` mã 200 {e5}. Deep link chạy lại thật, nên ai cũng nghĩ đã xong. Nhưng quy tắc đó biến mọi file thiếu thành một trang HTML "thành công": chunk đã mất không còn trả 404 mà trả HTML, và trình duyệt báo lỗi MIME khó hiểu thay vì báo thiếu file {e4}. Mã 200 còn đánh lừa giám sát: log CloudFront ghi `sc-status` 200 dù origin thực ra trả lỗi {e5}.

Bẫy thứ hai là chữa "người dùng vẫn thấy bản cũ" bằng cách invalidate toàn bộ CDN sau mỗi deploy mà không sửa header. CloudFront nói rõ: invalidate xong, người dùng vẫn có thể thấy bản cũ cho tới khi nó hết hạn trong cache cục bộ hoặc proxy {e8}. Gốc là `index.html` thiếu `no-cache` {e2}.
## Đánh đổi
- **Fallback trả 200 cho mọi route lạ:** route không tồn tại như `/khong-co-trang-nay` cũng nhận 200 rồi router mới hiện "không tìm thấy". Với SEO, đó là một trang lỗi trả mã thành công; muốn 404 thật cho trang không tồn tại thì cần prerender hoặc SSR biết danh sách route. Đây là nhận định kinh nghiệm {e10}.
- **`no-cache` cho HTML:** mỗi lần dùng lại phải xác thực với origin {e3}. Đổi lại một request xác thực để luôn có bản mới; với SPA, chỉ HTML chịu cái giá này vì file có hash dùng `immutable` {e3}.
- **Giữ asset cũ:** tốn chỗ lưu và cần job dọn, như đã bàn ở câu về lỗi tải chunk {e2}.
- **Hàm edge để viết lại URI:** linh hoạt nhưng thêm một đoạn code chạy ở mọi request phải test và giám sát; quy tắc tĩnh của nền tảng (Netlify, Firebase) đơn giản hơn nếu đủ dùng {e10}.
## Câu đào sâu
- **Route có dấu chấm như `/users/john.doe` thì sao, nếu quy tắc dựa vào phần mở rộng?** Nó bị coi là file và trả 404. Vì vậy nên loại trừ theo thư mục asset (`/assets/`), nơi Vite đặt file có hash, thay vì chỉ dựa vào dấu chấm; đây là kinh nghiệm {e10}.
- **Đã đặt `no-cache` cho HTML, sao bấm Back vẫn thấy bản cũ?** MDN ghi `no-cache` không bảo đảm xác thực lại khi điều hướng trong lịch sử như nút Back {e3}. Trang được khôi phục từ lịch sử vẫn là bản cũ; lần tải lại hay điều hướng mới sẽ lấy HTML mới.
- **Job deploy chết giữa chừng thì người dùng thấy gì?** Nếu đẩy asset trước, HTML sau, job chết sau bước asset thì HTML cũ vẫn trỏ tới asset cũ còn nguyên, trang chạy bản cũ bình thường. Đẩy HTML trước thì có khoảng thời gian HTML mới trỏ tới file chưa có. Đây là suy luận từ thứ tự, chưa đo {e10}.
- **App deploy dưới `example.com/app/` thì cần gì?** Đặt `base` của Vite để mọi đường dẫn asset được viết lại; khi ghép URL lúc chạy thì dùng `import.meta.env.BASE_URL` {e2}. Router và quy tắc fallback cũng phải trỏ về `/app/index.html`.
- **Có nên dùng `vite preview` làm server cho đỡ cấu hình?** Không, Vite nói rõ `vite preview` dùng để xem bản build ở máy, không phải server production {e1}.
## Trả lời mẫu 60 giây
Deep link 404 vì object storage không có file ở `/orders/42`, đường đó chỉ có trong router phía client, và CDN chuyển nguyên 404 của origin {e6}. Đổi mọi 404 thành `index.html` mã 200 thì chữa được deep link nhưng biến chunk thiếu thành HTML, nên trình duyệt báo lỗi MIME thay vì 404 {e4}. Tôi đo bằng tab Network và `curl -I`, xem mã, `Content-Type` và `Cache-Control`. Cách sửa: chỉ đường điều hướng mới quay về `index.html`, còn `/assets/` thiếu thì trả 404 thật {e7}. File có hash dùng `immutable`, HTML dùng `no-cache` để luôn xác thực lại {e3}. Deploy đẩy asset trước, HTML sau, giữ asset cũ, rồi invalidate HTML; nhưng invalidate không chạm cache trình duyệt, nên header mới là chính {e8}. Đánh đổi là route lạ vẫn nhận 200 và HTML tốn một lần xác thực mỗi lần tải {e10}.
:::

:::en
# Reloading /orders/42 gives a 404, and turning every 404 into index.html makes missing chunks fail with a MIME error: configuring SPA fallback, HTML caching and deploy order on a CDN
## Scenario
The setup: a single-page app built with Vite; the `dist` folder is pushed to object storage with a CDN in front. The router runs on the client with clean paths like `/orders/42`. Three things happen in a row:

- A user opens the `/orders/42` link in an email, or presses F5 on that page, and gets a 404.
- Someone on the team fixes it quickly in the CDN config: every 404 response from the origin is replaced by the content of `/index.html` with status 200. Deep links work again.
- From then on, every deploy brings about 300 errors "Expected a JavaScript module script but the server responded with a MIME type of text/html" into the error tracker {e9}. At the same time, some users report still seeing the old UI hours after a deploy {e9}.

Why old chunks disappear after a deploy is covered in the question on chunk load errors; this one focuses on what the server returns for paths with no file, the HTML cache header, and the order in which files are pushed.
## Question
Why do deep links 404, why does the "every 404 becomes index.html" fix produce MIME errors, and how do you configure fallback, caching and the deploy process for a static SPA on a CDN?
## Diagram
The right routing rule at the CDN: only navigation paths fall back to `index.html`.

```mermaid
flowchart TD
  REQ["Request reaches the CDN"] --> F{"Does the path match a real file?"}
  F -->|"Yes"| FILE["Serve the file with that file type's cache header"]
  F -->|"No"| A{"Under /assets/ or a static file?"}
  A -->|"Yes"| N404["Real 404, the browser correctly reports a missing file"]
  A -->|"No"| IDX["Serve index.html with 200, Cache-Control no-cache"]
```

A safe order for one deploy:

```mermaid
sequenceDiagram
  participant CI as Deploy job
  participant S as Object storage
  participant CDN as CDN
  participant B as Browser
  CI->>S: 1. Push hashed assets, keep old assets
  CI->>S: 2. Push the new index.html last
  CI->>CDN: 3. Invalidate index.html only
  B->>CDN: Reload the page
  CDN->>S: index.html is no-cache so it must be revalidated
  S-->>B: New index.html points to new assets already in place
```
## How to approach it
**Measure.** In the DevTools Network tab, look at three requests: `/orders/42` loaded directly, a `.js` chunk that does not exist, and `index.html`. When a missing [[Chunk]] is replaced by `index.html`, the response has status 200 but `Content-Type` is `text/html`. The browser only runs a module when the server sends a JavaScript MIME type in `Content-Type`; otherwise it reports a strict MIME type checking error and does not run the script {e4}. With CloudFront, the standard logs also leave a trace: when 404 is changed to 200, the `sc-status` column shows 200 but the `x-edge-result-type` column still shows `Error` {e5}. Finally, check the `Cache-Control` header on `index.html`.

**Narrow it down.** There are three separate causes:

1. **Deep link 404.** Object storage has no file at `/orders/42`; the origin returns 404 and the CDN passes that status on to the user {e6}. The path only exists in the client-side router.
2. **The MIME error.** The CDN's status rewrite applies to every 404, page or file. CloudFront lets you return a custom error page with status 200 instead of the origin's error status {e5}. So a request for a chunk that is gone also gets HTML with 200, and instead of a clear 404 the browser reports a MIME error {e4}.
3. **Still seeing the old version.** If `index.html` has no `Cache-Control` header, caches are allowed to store it heuristically {e3}. HTML is the pointer to the hashed files, so old HTML in a cache means the whole old version {e2}.

**Fix.**

1. **Fall back only for navigation paths.** Serve `index.html` with 200 for paths that match no file and are not in the asset folder; missing assets get a real 404. Vite has a Firebase Hosting example that rewrites every path to `"destination": "/index.html"` {e1}. Netlify uses the rule `/* /index.html 200`, and by default does not shadow a URL that has a real file, so real files are still served as they are {e7}. But an asset that has been deleted has no real file left to shadow, so it still falls into the `/*` rule: Netlify says this rule serves `index.html` instead of a 404 no matter what URL is requested {e7}. You need a separate rule returning 404 for `/assets/*`, placed before the SPA rule; this is reasoning from how the rules work, not something we ran {e10}. On CloudFront, instead of replacing every 404 with a custom error page, use an edge function that rewrites URIs without an extension to `/index.html`; this is experience, not checked against an official example {e10}.
2. **Two cache policies.** Hashed files: `Cache-Control: max-age=31536000, immutable`; `index.html`: `no-cache`, which is the [[Cache busting]] pattern MDN describes {e3}. The Vite docs also say to set `Cache-Control: no-cache` on the HTML file, otherwise old assets will still be referenced {e2}.
3. **Push order.** Push assets first and `index.html` last, do not delete old assets right away, then invalidate only `index.html` on the CDN. CloudFront recommends versioned file names for files that change often, because invalidation does not reach browser caches or corporate proxies {e8}. So invalidation is a secondary step; the `no-cache` header is what decides.

**Verify.** After a deploy, run `curl -I` on three paths: `/orders/42` must be 200 `text/html` with `no-cache`; `/assets/missing.js` must be 404; a real chunk must have `immutable`. Open a tab, deploy a new version, reload: the page gets the new HTML right away. Watch the MIME error count in the error tracker drop to 0.
## Trap: the obvious fix that is wrong
The obvious fix is to configure the CDN to turn every 404 into `index.html` with status 200 {e5}. Deep links really do work again, so everyone thinks it is done. But that rule turns every missing file into a "successful" HTML page: a chunk that is gone no longer returns 404, it returns HTML, and the browser reports a confusing MIME error instead of a missing file {e4}. The 200 also misleads monitoring: CloudFront logs record `sc-status` 200 even though the origin actually returned an error {e5}.

The second trap is fixing "users still see the old version" by invalidating the whole CDN after every deploy without fixing the header. CloudFront says it plainly: after an invalidation, users might continue to see the old version until it expires from local or proxy caches {e8}. The root cause is that `index.html` is missing `no-cache` {e2}.
## Trade-offs
- **Fallback returns 200 for any unknown route:** a non-existent route like `/no-such-page` also gets 200, and only then does the router show "not found". For SEO, that is an error page with a success status; a real 404 for missing pages needs prerendering or SSR that knows the route list. This is an experience-based view {e10}.
- **`no-cache` on HTML:** every reuse must be validated with the origin {e3}. You trade one validation request for always having the latest version; in an SPA only the HTML pays this cost, because hashed files use `immutable` {e3}.
- **Keeping old assets:** it costs storage and needs a cleanup job, as discussed in the chunk load error question {e2}.
- **An edge function to rewrite URIs:** flexible, but it adds code that runs on every request and has to be tested and monitored; a platform's static rules (Netlify, Firebase) are simpler if they are enough {e10}.
## Follow-up questions
- **What about a route with a dot, like `/users/john.doe`, if the rule relies on the extension?** It is treated as a file and gets a 404. That is why it is better to exclude by asset folder (`/assets/`), where Vite puts hashed files, rather than relying on a dot alone; this is experience {e10}.
- **HTML is `no-cache`, so why does the Back button still show the old version?** MDN notes that `no-cache` does not guarantee revalidation for history navigations such as the Back button {e3}. A page restored from history is still the old one; the next reload or fresh navigation gets the new HTML.
- **What do users see if the deploy job dies halfway?** If assets go first and HTML last, and the job dies after the asset step, the old HTML still points to old assets that are intact, so the page keeps running the old version normally. Pushing HTML first leaves a window where the new HTML points to files that are not there yet. This is reasoning from the order, not measured {e10}.
- **What does an app deployed under `example.com/app/` need?** Set Vite's `base` so every asset path is rewritten; when building URLs at runtime, use `import.meta.env.BASE_URL` {e2}. The router and the fallback rule must also point to `/app/index.html`.
- **Why not use `vite preview` as the server and skip all this config?** No: Vite states that `vite preview` is for previewing the build locally and is not meant as a production server {e1}.
## 60-second model answer
Deep links 404 because object storage has no file at `/orders/42`; that path only exists in the client router, and the CDN passes on the origin's 404 {e6}. Turning every 404 into `index.html` with 200 fixes deep links but turns missing chunks into HTML, so the browser reports a MIME error instead of a 404 {e4}. I measure with the Network tab and `curl -I`, checking status, `Content-Type` and `Cache-Control`. The fix: only navigation paths fall back to `index.html`, while missing files under `/assets/` get a real 404 {e7}. Hashed files are `immutable`, HTML is `no-cache` so it is always revalidated {e3}. The deploy pushes assets first and HTML last, keeps old assets, then invalidates the HTML; but invalidation does not reach browser caches, so the header is what matters {e8}. The trade-off is that unknown routes still get 200 and HTML costs one revalidation per load {e10}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://vite.dev/guide/static-deploy
  ghi-chu: "Tài liệu Vite (v8.4) nói vite preview chỉ để xem bản build ở máy, không phải server production (\"not meant as a production server\"), và ví dụ firebase.json có rewrites với \"source\": \"**\" và \"destination\": \"/index.html\"."
- id: e2
  loai: nguon
  url: https://vite.dev/guide/build
  ghi-chu: "Mục Load Error Handling nói hosting có thể xóa asset của bản trước khi deploy mới, và dặn đặt Cache-Control: no-cache trên file HTML, nếu không asset cũ vẫn được tham chiếu. Mục Public Base Path nói đặt base thì mọi đường dẫn asset được viết lại, và dùng import.meta.env.BASE_URL khi ghép URL lúc chạy."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control
  ghi-chu: "MDN nói no-cache cho phép lưu nhưng phải xác thực với origin trước mỗi lần dùng lại, no-cache không bảo đảm xác thực lại khi điều hướng lịch sử như nút Back, immutable tránh request kiểm tra thừa, mẫu cache busting dùng max-age=31536000, immutable cho file có URL mới mỗi lần đổi và no-cache cho HTML; response không có Cache-Control thì cache được phép lưu theo heuristic."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules
  ghi-chu: "MDN nói để module chạy, server phải trả Content-Type chứa một MIME type JavaScript như text/javascript; nếu không sẽ gặp lỗi strict MIME type checking kiểu \"The server responded with a non-JavaScript MIME type\" và trình duyệt không chạy JavaScript đó."
- id: e5
  loai: nguon
  url: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/custom-error-pages-response-code.html
  ghi-chu: "CloudFront cho phép trả cho người xem mã khác với mã origin trả, ví dụ trang lỗi tùy chỉnh kèm 200; khi đổi mã, cột sc-status trong log chuẩn ghi mã đã đổi còn x-edge-result-type vẫn là Error (ví dụ origin 404 được đổi thành 200)."
- id: e6
  loai: nguon
  url: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/GeneratingCustomErrorResponses.html
  ghi-chu: "CloudFront nói khi người xem xin URL không hợp lệ, web server trả 404 cho CloudFront và CloudFront trả nguyên mã đó cho người xem, trừ khi cấu hình phản hồi lỗi tùy chỉnh."
- id: e7
  loai: nguon
  url: https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/
  ghi-chu: "Netlify hướng dẫn SPA dùng quy tắc /* /index.html 200, nói quy tắc này trả index.html thay cho 404 với bất kỳ URL nào trình duyệt xin, và mục Shadowing nói mặc định không thể che một URL có file thật, kể cả với rewrite dùng splat, nên file có thật vẫn được trả nguyên."
- id: e8
  loai: nguon
  url: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Invalidation.html
  ghi-chu: "CloudFront khuyên dùng tên file có phiên bản cho file cập nhật thường xuyên, vì nếu chỉ invalidate thì người dùng có thể vẫn thấy bản cũ tới khi nó hết hạn trong cache cục bộ hoặc proxy công ty."
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: "Các nhận định về quy tắc /assets/* trả 404 trên Netlify, hàm edge viết lại URI trên CloudFront, route có dấu chấm, job deploy chết giữa chừng, SEO của fallback 200 và chi phí hàm edge là suy luận và kinh nghiệm, chưa chạy thử hay đối chiếu nguồn chính thức."
:::
