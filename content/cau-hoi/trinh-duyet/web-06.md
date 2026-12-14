---
id: web-06
mang: trinh-duyet
tang: sau
tags: [shared-array-buffer, cross-origin-isolation, coop, coep, wasm-threads]
lien-quan: [js-02, web-07]
cap-nhat: 2026-12-14
---

:::vi
# Trình cắt video dùng WASM đa luồng báo "SharedArrayBuffer is not defined" trên production: bật cross-origin isolation mà không làm vỡ ảnh CDN và popup đăng nhập
## Tình huống
Đề bài: một SPA chỉnh sửa video vừa thêm thư viện WASM đa luồng (kiểu ffmpeg.wasm bản multi-thread) cho tính năng cắt video ngay trong trình duyệt. Trên máy dev mọi thứ chạy, nhưng trên production console báo `ReferenceError: SharedArrayBuffer is not defined` và tính năng không mở được.

Trang hiện nạp ảnh thumbnail từ CDN ảnh của công ty (`img.example-cdn.com`), một script analytics bên thứ ba, một iframe YouTube ở trang giới thiệu, và đăng nhập Google bằng popup có dùng `window.opener` để báo kết quả về trang. Một đồng nghiệp đề xuất "thêm hai header COOP và COEP cho toàn site là xong".
## Câu hỏi
Vì sao `SharedArrayBuffer` biến mất trên production, và bạn bật được nó thế nào mà không làm vỡ ảnh, script bên thứ ba và luồng đăng nhập popup?
## Sơ đồ
Lộ trình bật [[Cross-origin isolation]]: đo bằng chế độ Report-Only trước, sửa từng loại tài nguyên, rồi mới bật thật {e2}:

```mermaid
flowchart TD
  A["self.crossOriginIsolated === false"] --> B["Thêm COOP same-origin và COEP-Report-Only"]
  B --> C{"Báo cáo: tài nguyên nào sẽ bị chặn?"}
  C -->|"CDN của mình"| D["Thêm Cross-Origin-Resource-Policy: cross-origin"]
  C -->|"Bên thứ ba có CORS"| E["Thêm thuộc tính crossorigin"]
  C -->|"Bên thứ ba không hợp tác"| F["Cân nhắc COEP credentialless hoặc bỏ khỏi route editor"]
  C -->|"Popup đăng nhập cần opener"| G["Không cách ly route đăng nhập"]
  D --> H["Đổi Report-Only thành COEP thật"]
  E --> H
  F --> H
  G --> H
  H --> I["Kiểm self.crossOriginIsolated === true"]
```

Khi đã cách ly, main thread và worker cùng nhìn một vùng nhớ, đồng bộ bằng `Atomics` {e1}:

```mermaid
sequenceDiagram
  participant M as Main thread
  participant W as Worker WASM
  participant S as Vùng nhớ SAB
  M->>W: postMessage SAB, hai bên trỏ cùng khối dữ liệu
  W->>S: ghi khung hình đã cắt
  W->>S: Atomics.store cờ xong, Atomics.notify
  M->>S: Atomics.waitAsync, không chặn UI
  S-->>M: resolve, đọc kết quả
```
## Cách xử lý
**1. Đo.** Mở console trên trang editor ở production và gõ `self.crossOriginIsolated`; MDN dùng chính thuộc tính này để biết trang có được cách ly hay không {e1}. Nó trả `false`. Xem response header của tài liệu chính trong tab Network: thiếu cả `Cross-Origin-Opener-Policy` lẫn `Cross-Origin-Embedder-Policy`. Muốn dùng bộ nhớ chia sẻ, tài liệu phải ở secure context và được cách ly khác origin {e1}. Thiếu hai header thì constructor `SharedArrayBuffer` trên global bị ẩn, đúng lỗi đang thấy {e1}. Thư viện WASM đa luồng cũng bị chặn theo, vì `WebAssembly.Memory` chia sẻ chịu cùng yêu cầu như `SharedArrayBuffer` {e1}. Máy dev chạy được có thể vì dev server của thư viện tự gắn header, đây là phỏng đoán cần kiểm bằng cách xem header ở môi trường dev {e7}.

**2. Khoanh vùng.** Đừng bật COEP thật ngay. Đặt `Cross-Origin-Opener-Policy: same-origin` cùng `Cross-Origin-Embedder-Policy-Report-Only: require-corp` ở staging: chế độ Report-Only gửi báo cáo mà không chặn nội dung nhúng {e2}. Khai báo endpoint bằng [[Reporting API]] để trình duyệt gửi báo cáo mỗi khi COEP chặn một tài nguyên hoặc COOP cách ly một cửa sổ {e2}. Mỗi báo cáo COEP có URL bị chặn (`blockedURL`), loại tài nguyên (`destination`) và loại vi phạm {e4}. Giả sử báo cáo chỉ ra ba nhóm: ảnh từ CDN của mình, script analytics và iframe YouTube {e8}. Lưu ý script và style bị chặn thường không để lại dấu vết trên giao diện, nên phải đọc báo cáo hoặc cột Status trong Network, nơi request bị chặn hiện `(blocked:NotSameOriginAfterDefaultedToSameOriginByCoep)` {e2}.

**3. Sửa theo từng loại tài nguyên.**

- **CDN của mình:** thêm header `Cross-Origin-Resource-Policy: cross-origin` cho tài nguyên khác origin mà bạn kiểm soát {e2}. Đây là [[CORP]].
- **Bên thứ ba có hỗ trợ CORS:** thêm thuộc tính `crossorigin` vào thẻ nạp nó {e2}. Request ở chế độ cors không bị COEP chặn, nhưng vẫn phải được [[CORS]] cho phép {e4}.
- **Bên thứ ba không hợp tác:** `credentialless` cho nạp tài nguyên no-cors khác origin mà không cần CORP, đổi lại request không gửi cookie và cookie trong response bị bỏ qua {e4}. Hoặc đơn giản là không nạp nó trên route editor.
- **Worker:** script nạp bằng Web Worker phải cùng origin {e2}. Khi đổi Report-Only sang COEP thật, áp header cho mọi tài liệu, kể cả iframe và script worker {e2}.
- **Popup đăng nhập:** với COOP `same-origin`, tài liệu khác origin mở ra sẽ ở [[Browsing context group]] mới và không dùng được `window.opener` để chạm vào trang của bạn {e5}. Vì vậy chỉ gắn hai header cho route editor, giữ trang đăng nhập không cách ly; đây là cách làm theo kinh nghiệm, cần test kỹ luồng chuyển trang giữa hai loại route {e7}.

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Trong code, luôn kiểm tra trước khi dùng và có đường lui: MDN có mẫu dùng `SharedArrayBuffer` khi `crossOriginIsolated` là `true`, ngược lại dùng `ArrayBuffer` thường {e1}. Với thư viện WASM, đường lui là bản build đơn luồng.

**4. Kiểm lại.** Trên route editor, `self.crossOriginIsolated` phải là `true`. Panel Application của DevTools, mục Frames, cho xem trạng thái của từng frame, gồm cả việc `SharedArrayBuffer` có dùng được hay không {e2}. Cột Status trong Network không còn request bị chặn bởi COEP {e2}. Giữ endpoint báo cáo sau khi bật thật để bắt tài nguyên mới bị chặn khi ai đó thêm script bên thứ ba {e2}. Thêm test E2E cho luồng đăng nhập popup ở các route không cách ly.
## Bẫy: cách sửa hiển nhiên mà sai
**Bật `require-corp` cho toàn site, không qua Report-Only.** Ảnh bị chặn thì còn thấy ô trống, nhưng script và style bị chặn có thể không ai nhận ra {e2}. COEP còn áp lên tài nguyên trong iframe và frame lồng nhau, nên iframe nhúng không có CORP cũng bị chặn {e4}. Hậu quả là analytics im lặng mất dữ liệu trên toàn site chỉ để một tính năng dùng được bộ nhớ chia sẻ. Việc đây là lối tắt hay gặp là nhận định kinh nghiệm {e8}.

**Đổi COOP sang `same-origin-allow-popups` để giữ popup đăng nhập.** MDN giới thiệu giá trị này cho đúng trường hợp OAuth hay thanh toán qua popup khác origin {e5}. Nhưng điều kiện để dùng các tính năng cần cách ly, như `SharedArrayBuffer`, là COOP `same-origin` cùng COEP `require-corp` hoặc `credentialless` {e5}. Popup chạy lại, còn `crossOriginIsolated` vẫn `false` và lỗi cũ quay về. Luôn kiểm bằng `self.crossOriginIsolated` sau mỗi thay đổi header {e1}.

**Gán `globalThis.SharedArrayBuffer = ArrayBuffer` để hết lỗi.** Hết `ReferenceError`, nhưng không có bộ nhớ chia sẻ nào cả: chỉ `SharedArrayBuffer` mới cho hai bên trỏ tới cùng một khối dữ liệu khi gửi qua `postMessage` {e1}. Thư viện đa luồng sẽ treo hoặc cho kết quả sai thay vì báo lỗi rõ ràng; đây là suy luận chưa chạy thử với thư viện thật {e8}.
## Đánh đổi
- **Cái giá của cách ly** là mọi tài nguyên khác origin phải đồng ý bằng CORP hoặc CORS {e3}. Đó là chi phí duy trì lâu dài: mỗi script hay iframe bên thứ ba thêm sau này đều có thể bị chặn, nên endpoint báo cáo phải chạy mãi {e2}.
- **`credentialless`** gỡ được bên thứ ba không chịu thêm CORP, nhưng request không mang cookie {e4}. Ảnh hay tài nguyên riêng tư cần cookie để xác thực sẽ hỏng.
- **Chỉ cách ly route editor** giữ được popup và iframe ở phần còn lại, nhưng header được trình duyệt đọc khi tải tài liệu {e4}. Trong SPA, chuyển sang editor bằng điều hướng phía client sẽ không đổi trạng thái cách ly của tài liệu đang mở, nên lối vào editor phải là một lần tải trang đầy đủ; đây là suy luận từ cách header gắn với tài liệu, cần kiểm trên app thật {e7}.
- **Khi nào không nên làm:** nếu bản WASM đơn luồng đủ nhanh, hoặc việc nặng có thể đẩy lên server, thì không cần gánh chi phí cách ly. Nhận định này tùy sản phẩm {e7}.
## Câu đào sâu
- **Vì sao trình duyệt bắt hai header mới cho dùng `SharedArrayBuffer`?** Bộ nhớ chia sẻ và bộ đếm giờ độ phân giải cao bị tắt từ đầu 2018 vì [[Spectre]] {e1}. Spectre khiến mọi dữ liệu đã nạp vào cùng browsing context group với code của bạn có thể bị đọc, và `SharedArrayBuffer` là một bộ đếm giờ ngầm có độ chính xác cao giúp tấn công nhanh hơn {e3}. COEP bảo đảm mọi tài nguyên khác origin đã đồng ý được nạp, COOP tách các cửa sổ khác origin sang nhóm riêng, nên dữ liệu chưa đồng ý không lọt vào nhóm của trang {e3} {e2}.
- **`credentialless` khác `require-corp` thế nào?** `require-corp` chỉ nạp tài nguyên no-cors khác origin nếu nó có CORP cho phép {e4}. `credentialless` nạp được không cần CORP, nhưng bỏ cookie khỏi request và bỏ qua cookie trong response {e4}. Request ở chế độ cors thì hai giá trị cư xử như nhau: vẫn cần CORS {e4}.
- **Editor được nhúng vào trang của đối tác qua iframe thì sao?** Muốn iframe được cách ly, thẻ `<iframe>` phải có permissions policy `allow="cross-origin-isolated"`, và cả chuỗi tài liệu từ trang cha tới các frame con đều phải được cách ly {e2}. Trang đối tác không bật COOP và COEP thì iframe của bạn không có `SharedArrayBuffer`, nên đường lui đơn luồng là bắt buộc {e1}.
- **Main thread muốn chờ worker xong thì gọi `Atomics.wait` được không?** Không. `Atomics.wait` chặn luồng nên không dùng được trên main thread, gọi ở đó sẽ ném `TypeError`; bản không chặn là `Atomics.waitAsync` {e6}. Và đọc, ghi trực tiếp vào vùng nhớ chung không đủ: thay đổi ở một bên chỉ "cuối cùng sẽ" thấy được ở bên kia, muốn đồng bộ phải dùng thao tác nguyên tử {e1}.
- **Trình duyệt của người dùng không vào được trạng thái cách ly thì sao?** Không tạo được `SharedArrayBuffer`, và `postMessage` một SAB sẽ ném lỗi {e1}. Vì vậy kiểm `crossOriginIsolated` rồi chọn bản build, đúng như mẫu của MDN chọn giữa `SharedArrayBuffer` và `ArrayBuffer` {e1}. Ghi lại tỉ lệ phiên phải dùng bản đơn luồng bằng [[RUM]] để biết có đáng tối ưu tiếp hay không; đây là gợi ý vận hành, chưa kiểm {e7}.
## Trả lời mẫu 60 giây
SharedArrayBuffer chỉ có khi trang ở secure context và được cách ly khác origin, thiếu header COOP và COEP thì constructor bị ẩn, đúng lỗi trên production {e1}. Tôi kiểm self.crossOriginIsolated và header của tài liệu, rồi bật COOP same-origin cùng COEP ở chế độ Report-Only trước để thu báo cáo mà chưa chặn gì {e2}. Với từng tài nguyên bị báo: CDN của mình thêm CORP cross-origin, bên thứ ba có CORS thì thêm crossorigin, bên không hợp tác thì cân nhắc credentialless, chấp nhận mất cookie {e2} {e4}. Vì COOP same-origin cắt window.opener của popup đăng nhập, tôi chỉ cách ly route editor {e5}. Sau đó mới bật COEP thật, giữ endpoint báo cáo, và luôn có bản WASM đơn luồng khi trang không được cách ly {e1}.
:::

:::en
# A multi-threaded WASM video trimmer throws "SharedArrayBuffer is not defined" in production: enabling cross-origin isolation without breaking CDN images and the login popup
## Scenario
Problem statement: a video-editing SPA just added a multi-threaded WASM library (something like the multi-thread build of ffmpeg.wasm) to trim videos right in the browser. Everything works on the dev machine, but in production the console shows `ReferenceError: SharedArrayBuffer is not defined` and the feature will not open.

The page currently loads thumbnails from the company's image CDN (`img.example-cdn.com`), a third-party analytics script, a YouTube iframe on the landing page, and uses a Google sign-in popup that relies on `window.opener` to report the result back to the page. A teammate suggests "just add the COOP and COEP headers to the whole site".
## Question
Why does `SharedArrayBuffer` disappear in production, and how do you enable it without breaking images, third-party scripts and the popup sign-in flow?
## Diagram
The rollout for [[Cross-origin isolation]]: measure with Report-Only first, fix each kind of resource, and only then enforce {e2}:

```mermaid
flowchart TD
  A["self.crossOriginIsolated === false"] --> B["Add COOP same-origin and COEP-Report-Only"]
  B --> C{"Reports: which resources would be blocked?"}
  C -->|"Our own CDN"| D["Add Cross-Origin-Resource-Policy: cross-origin"]
  C -->|"Third party with CORS"| E["Add the crossorigin attribute"]
  C -->|"Uncooperative third party"| F["Consider COEP credentialless or drop it from the editor route"]
  C -->|"Login popup needs opener"| G["Do not isolate the login route"]
  D --> H["Switch Report-Only to enforced COEP"]
  E --> H
  F --> H
  G --> H
  H --> I["Check self.crossOriginIsolated === true"]
```

Once isolated, the main thread and the worker see the same memory, synchronized with `Atomics` {e1}:

```mermaid
sequenceDiagram
  participant M as Main thread
  participant W as WASM worker
  participant S as SAB memory
  M->>W: postMessage SAB, both sides point to the same data block
  W->>S: write trimmed frames
  W->>S: Atomics.store done flag, Atomics.notify
  M->>S: Atomics.waitAsync, UI not blocked
  S-->>M: resolve, read the result
```
## How to approach it
**1. Measure.** Open the console on the production editor page and type `self.crossOriginIsolated`; MDN uses this very property to tell whether a page is isolated {e1}. It returns `false`. Look at the main document's response headers in the Network tab: both `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` are missing. To use shared memory, the document must be in a secure context and cross-origin isolated {e1}. Without the two headers the `SharedArrayBuffer` constructor on the global object is hidden, which is exactly the error we see {e1}. The multi-threaded WASM library is blocked too, because a shared `WebAssembly.Memory` has the same requirements as `SharedArrayBuffer` {e1}. The dev machine may work because the library's dev server adds the headers itself; that is a guess to confirm by checking the headers in the dev environment {e7}.

**2. Narrow it down.** Do not enforce COEP right away. Set `Cross-Origin-Opener-Policy: same-origin` together with `Cross-Origin-Embedder-Policy-Report-Only: require-corp` on staging: Report-Only sends reports without blocking embedded content {e2}. Declare an endpoint with the [[Reporting API]] so the browser sends a report whenever COEP blocks a resource or COOP isolates a window {e2}. Each COEP report carries the blocked URL (`blockedURL`), the resource type (`destination`) and the violation type {e4}. Suppose the reports point to three groups: images from our own CDN, the analytics script and the YouTube iframe {e8}. Note that blocked scripts and styles often leave no visible trace in the UI, so you must read the reports or the Status column in Network, where a blocked request shows `(blocked:NotSameOriginAfterDefaultedToSameOriginByCoep)` {e2}.

**3. Fix each kind of resource.**

- **Our own CDN:** add the `Cross-Origin-Resource-Policy: cross-origin` header for cross-origin resources you control {e2}. This is [[CORP]].
- **Third party that supports CORS:** add the `crossorigin` attribute to the tag that loads it {e2}. Requests in cors mode are not blocked by COEP, but they must still be allowed by [[CORS]] {e4}.
- **Uncooperative third party:** `credentialless` loads cross-origin no-cors resources without CORP, at the cost that cookies are omitted from the request and ignored in the response {e4}. Or simply do not load it on the editor route.
- **Workers:** scripts loaded with a Web Worker must be same-origin {e2}. When you switch from Report-Only to enforced COEP, apply the header to every document, including iframes and worker scripts {e2}.
- **Login popup:** with COOP `same-origin`, a cross-origin document opened from the page lands in a new [[Browsing context group]] and cannot use `window.opener` to reach your page {e5}. So add the two headers only to the editor route and keep the sign-in page non-isolated; this is an experience-based approach, and the navigation between the two kinds of route needs careful testing {e7}.

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

In code, always check first and keep a way back: MDN has a sample that uses `SharedArrayBuffer` when `crossOriginIsolated` is `true` and a plain `ArrayBuffer` otherwise {e1}. For the WASM library, the way back is the single-threaded build.

**4. Verify.** On the editor route, `self.crossOriginIsolated` must be `true`. The Frames section of the DevTools Application panel shows each frame's status, including whether `SharedArrayBuffer` is available {e2}. The Status column in Network no longer shows requests blocked by COEP {e2}. Keep the report endpoint after enforcing, to catch newly blocked resources when someone adds a third-party script {e2}. Add an E2E test for the popup sign-in on the non-isolated routes.
## Trap: the obvious fix that is wrong
**Enforcing `require-corp` site-wide without Report-Only.** A blocked image at least leaves an empty box, but blocked scripts and styles can go unnoticed {e2}. COEP also applies to resources in iframes and nested frames, so an embedded iframe without CORP is blocked too {e4}. The result is analytics silently losing data across the whole site just so one feature can use shared memory. That this shortcut is common is an experience-based observation {e8}.

**Switching COOP to `same-origin-allow-popups` to keep the login popup.** MDN presents this value for exactly the case of OAuth or payments through a cross-origin popup {e5}. But the condition for features that need isolation, such as `SharedArrayBuffer`, is COOP `same-origin` together with COEP `require-corp` or `credentialless` {e5}. The popup works again, `crossOriginIsolated` stays `false`, and the original error comes back. Always check `self.crossOriginIsolated` after every header change {e1}.

**Assigning `globalThis.SharedArrayBuffer = ArrayBuffer` to silence the error.** The `ReferenceError` is gone, but there is no shared memory at all: only `SharedArrayBuffer` lets both sides point to the same data block when sent through `postMessage` {e1}. The multi-threaded library will hang or produce wrong results instead of failing clearly; this is an inference not yet run against the real library {e8}.
## Trade-offs
- **The cost of isolation** is that every cross-origin resource must opt in with CORP or CORS {e3}. That is a long-term maintenance cost: any third-party script or iframe added later may be blocked, so the report endpoint has to run forever {e2}.
- **`credentialless`** unblocks third parties that will not add CORP, but the requests carry no cookies {e4}. Private images or resources that need cookies for authentication will break.
- **Isolating only the editor route** keeps popups and iframes working elsewhere, but the browser reads the header when it loads the document {e4}. In an SPA, reaching the editor through client-side navigation does not change the isolation state of the document already open, so the way into the editor has to be a full page load; this is an inference from how the header is tied to the document and must be checked on the real app {e7}.
- **When not to do it:** if the single-threaded WASM build is fast enough, or the heavy work can move to the server, you do not need to carry the cost of isolation. This judgment depends on the product {e7}.
## Follow-up questions
- **Why does the browser require two headers before exposing `SharedArrayBuffer`?** Shared memory and high-resolution timers were effectively disabled at the start of 2018 because of [[Spectre]] {e1}. Spectre makes any data loaded into the same browsing context group as your code potentially readable, and `SharedArrayBuffer` is an implicit high-precision timer that speeds the attack up {e3}. COEP makes sure every cross-origin resource has agreed to be loaded, and COOP moves cross-origin windows into a separate group, so data that never agreed does not end up in the page's group {e3} {e2}.
- **How does `credentialless` differ from `require-corp`?** `require-corp` only loads a cross-origin no-cors resource if it has a CORP header that allows it {e4}. `credentialless` loads it without CORP, but omits cookies from the request and ignores cookies in the response {e4}. For requests in cors mode the two values behave the same: CORS is still required {e4}.
- **What if the editor is embedded in a partner's page through an iframe?** For the iframe to be isolated, the `<iframe>` tag needs the `allow="cross-origin-isolated"` permissions policy, and the entire chain of documents from the parent to the child frames must be isolated too {e2}. If the partner page does not set COOP and COEP, your iframe has no `SharedArrayBuffer`, so the single-threaded fallback is mandatory {e1}.
- **Can the main thread call `Atomics.wait` to wait for the worker?** No. `Atomics.wait` blocks, so it cannot be used on the main thread, and calling it there throws a `TypeError`; the non-blocking version is `Atomics.waitAsync` {e6}. Plain reads and writes to the shared memory are not enough either: a change on one side only "eventually" becomes visible on the other, and synchronization needs atomic operations {e1}.
- **What if the user's browser cannot reach the isolated state?** You cannot create a `SharedArrayBuffer`, and `postMessage` with a SAB throws {e1}. So check `crossOriginIsolated` and pick the build, just like the MDN sample chooses between `SharedArrayBuffer` and `ArrayBuffer` {e1}. Record the share of sessions that fall back to the single-threaded build with [[RUM]] to know whether it is worth optimizing further; this is an operational suggestion, not yet checked {e7}.
## 60-second model answer
SharedArrayBuffer only exists when the page is in a secure context and cross-origin isolated, and without the COOP and COEP headers the constructor is hidden, which is exactly the production error {e1}. I check self.crossOriginIsolated and the document headers, then turn on COOP same-origin with COEP in Report-Only mode first, to collect reports without blocking anything {e2}. For each reported resource: our CDN adds CORP cross-origin, third parties with CORS get the crossorigin attribute, and for uncooperative ones I consider credentialless and accept losing cookies {e2} {e4}. Because COOP same-origin cuts window.opener for the login popup, I isolate only the editor route {e5}. Only then do I enforce COEP, keep the report endpoint running, and always ship a single-threaded WASM build for pages that are not isolated {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer
  ghi-chu: MDN nói muốn dùng bộ nhớ chia sẻ thì tài liệu phải ở secure context và cross-origin isolated, kiểm bằng crossOriginIsolated; thiếu hai header thì constructor trên global bị ẩn và postMessage ném lỗi với SAB; bộ nhớ chia sẻ và timer độ phân giải cao bị tắt từ đầu 2018 vì Spectre; khi gửi qua postMessage hai bên trỏ cùng một khối dữ liệu và thay đổi "will eventually become visible", muốn đồng bộ cần thao tác nguyên tử; WebAssembly.Memory chia sẻ chịu cùng yêu cầu; có mẫu chọn SharedArrayBuffer hoặc ArrayBuffer theo crossOriginIsolated.
- id: e2
  loai: nguon
  url: https://web.dev/articles/coop-coep
  ghi-chu: "web.dev hướng dẫn bật cross-origin isolation: COOP same-origin tách cửa sổ mở ra sang browsing context group riêng; thêm Cross-Origin-Resource-Policy: cross-origin cho tài nguyên mình kiểm soát, thuộc tính crossorigin cho tài nguyên có CORS; script của Web Worker phải cùng origin; chạy thử bằng Cross-Origin-Embedder-Policy-Report-Only (nhận báo cáo, không chặn) rồi chuyển sang header thật cho mọi tài liệu kể cả iframe và worker; iframe cần allow cross-origin-isolated và cả chuỗi tài liệu phải được cách ly; script và style bị chặn có thể không ai nhận ra, cột Status hiện blocked:NotSameOriginAfterDefaultedToSameOriginByCoep; panel Application mục Frames cho xem SharedArrayBuffer có dùng được; Reporting API gửi báo cáo khi COEP chặn tài nguyên hoặc COOP cách ly cửa sổ."
- id: e3
  loai: nguon
  url: https://web.dev/articles/why-coop-coep
  ghi-chu: web.dev giải thích Spectre làm mọi dữ liệu nạp vào cùng browsing context group với code có thể bị đọc, tấn công nhanh hơn nhờ timer độ phân giải cao kể cả timer ngầm như SharedArrayBuffer; COEP buộc tài nguyên khác origin phải cho phép bằng CORP hoặc CORS.
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy
  ghi-chu: MDN nói COEP cấu hình chính sách của tài liệu hiện tại khi nạp tài nguyên khác origin ở chế độ no-cors; require-corp chỉ nạp nếu có CORP cho phép; request ở chế độ cors không bị COEP chặn nhưng vẫn phải qua CORS; credentialless nạp không cần CORP nhưng bỏ cookie trong request và bỏ qua cookie trong response; chính sách áp cho cả tài nguyên trong iframe và frame lồng nhau; báo cáo vi phạm có blockedURL, destination và type.
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy
  ghi-chu: MDN nói với COOP same-origin, tài liệu chỉ chung browsing context group khi cùng origin và cùng giá trị same-origin, tài liệu mở ra ở nhóm mới không truy cập được qua window.opener; same-origin-allow-popups dành cho OAuth hoặc thanh toán qua popup; các tính năng cần cách ly như SharedArrayBuffer đòi COOP same-origin cùng COEP require-corp hoặc credentialless.
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Atomics/wait
  ghi-chu: MDN nói Atomics.wait chặn luồng nên không dùng được trên main thread, ném TypeError nếu luồng hiện tại không được phép chặn, và bản không chặn là Atomics.waitAsync.
- id: e7
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và suy luận chưa kiểm bằng repro - dev server tự gắn header, chỉ cách ly route editor, điều hướng phía client trong SPA không đổi trạng thái cách ly nên cần tải trang đầy đủ, khi nào không đáng cách ly, đo tỉ lệ phiên dùng bản đơn luồng.
- id: e8
  loai: chua-kiem
  ghi-chu: Giả định để dựng tình huống (ba nhóm tài nguyên trong báo cáo) và nhận định kinh nghiệm về các cách sửa hay gặp; chưa chạy thử thư viện WASM thật với ArrayBuffer giả làm SharedArrayBuffer.
:::
