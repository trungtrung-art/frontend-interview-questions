---
id: perf-08
mang: hieu-nang
tang: sau
tags: [http-caching, cache-control, cdn, etag, deploy]
lien-quan: [js-23, web-09, perf-07]
cap-nhat: 2026-12-14
---

:::vi
# Deploy giao diện mới mà một phần người dùng vẫn thấy bản cũ cả ngày: index.html không có Cache-Control, và vì sao gắn no-store cho mọi thứ là sai
## Tình huống
Đề bài: một SPA đặt sau CDN. File JS và CSS có hash trong tên, ví dụ `app.3f9a.js`. Sau lần deploy giao diện mới, ticket hỗ trợ báo một phần người dùng vẫn thấy giao diện cũ suốt cả ngày, có người tới hôm sau mới thấy bản mới {e12}. Xem response của `index.html` thì thấy không có header `Cache-Control`, chỉ có `Last-Modified` cách đó khoảng một tháng {e12}.

Trưởng nhóm đề xuất: "Gắn `Cache-Control: no-store` cho mọi response là hết lo cache."
## Câu hỏi
Vì sao người dùng kẹt ở bản cũ dù không ai cấu hình cache cho HTML? Bạn thiết kế header cache cho từng loại response thế nào, và vì sao `no-store` cho mọi thứ là cách sửa sai?
## Sơ đồ
Đường đi của một lần mở trang khi header đã đúng {e1}:

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant C as Cache trình duyệt
  participant E as CDN edge
  participant O as Origin
  B->>C: GET /assets/app.3f9a.js
  C-->>B: còn tươi, immutable, không đi mạng
  B->>C: GET /index.html
  C-->>B: no-cache, phải xác thực lại
  B->>E: GET /index.html kèm If-None-Match
  alt Edge còn bản tươi theo s-maxage
    E-->>B: 304 Not Modified
  else Edge trượt hoặc vừa bị purge
    E->>O: chuyển request
    O-->>E: 200 HTML mới, ETag mới
    E-->>B: 200, trỏ tới app.7c1d.js
  end
```

Chọn header theo loại response:

```mermaid
flowchart TD
  R["Loại response?"] --> A{"Tên file có hash nội dung?"}
  A -->|"Có"| A1["public, max-age=31536000, immutable"]
  A -->|"Không"| H{"Nội dung gì?"}
  H -->|"HTML công khai"| H1["no-cache + ETag, CDN dùng s-maxage và purge khi deploy"]
  H -->|"HTML hoặc API cá nhân hóa"| H2["no-cache, private"]
  H -->|"Dữ liệu nhạy cảm"| H3["no-store, chấp nhận cái giá"]
  H -->|"API chấp nhận hơi cũ"| H4["max-age ngắn + stale-while-revalidate"]
```
## Cách xử lý
**1. Đo.** Mở tab Network của DevTools, xem response header của `index.html` và của các chunk JS. Response lấy từ cache cục bộ thì không đi qua mạng, và DevTools ghi rằng khi đó header request gốc không được lưu, nên muốn thấy đủ header thì tắt cache {e10}. Ô Disable cache cũng là cách giả lập lần truy cập đầu tiên {e10}. Kiểm thêm header mà CDN trả về, vì CDN là một [[Shared cache]] có cấu hình riêng.

**2. Khoanh vùng: [[Heuristic caching]].** HTTP được thiết kế để cache nhiều nhất có thể, nên kể cả khi không có `Cache-Control`, response vẫn được lưu và dùng lại nếu thỏa vài điều kiện {e1}. Khi có `Last-Modified`, RFC 9111 khuyến khích cache dùng thời hạn ước lượng không quá một phần của khoảng thời gian kể từ đó, và gợi ý một tỉ lệ điển hình là 10% {e2}. Với `Last-Modified` cách một tháng, trình duyệt có thể coi HTML còn tươi khoảng ba ngày mà không hỏi lại server {e2} {e12}. HTML cũ thì trỏ tới chunk cũ, nên người dùng thấy giao diện cũ dù server đã có bản mới. MDN ghi rõ heuristic caching là giải pháp tạm có từ trước khi `Cache-Control` phổ biến, và về cơ bản mọi response nên khai báo `Cache-Control` rõ ràng {e1}.

**3. Sửa theo từng loại response.**

- **Asset có hash trong tên.** Đây là [[Cache busting]]: đổi URL mỗi khi nội dung đổi, nên URL đó được cache rất lâu {e1}. MDN gợi ý `Cache-Control: public, max-age=31536000, immutable`, trong đó `immutable` báo rằng không cần xác thực lại kể cả khi người dùng reload {e1}.
- **HTML công khai.** HTML là main resource nên không đổi URL theo nội dung được {e1}. Dùng `no-cache` kèm `ETag` hoặc `Last-Modified`: trình duyệt vẫn lưu, nhưng trước mỗi lần dùng phải gửi một [[Conditional request]] với `If-None-Match`, server trả `304 Not Modified` nếu không đổi hoặc `200` kèm bản mới {e1}.
- **HTML sau đăng nhập.** Thêm `private`: `Cache-Control: no-cache, private` {e1}. Nội dung cá nhân hóa mà nằm trong cache dùng chung thì người khác có thể lấy được {e1}.
- **CDN.** `s-maxage` ghi đè `max-age` cho riêng cache dùng chung {e2}. Muốn CDN giữ HTML lâu hơn thì phải có purge qua API hoặc dashboard khi deploy, vì chỉ với directive chuẩn của HTTP thì không có cách chủ động xóa cache khi nội dung đổi {e1}.
- **API chấp nhận dữ liệu hơi cũ.** Ví dụ `max-age=1, stale-while-revalidate=59`: trong giây đầu dùng thẳng bản đã lưu, từ giây 1 tới giây 60 trả bản cũ đồng thời làm mới ở nền, sau 60 giây thì phải chờ mạng {e3}.

**4. Kiểm lại.** Reload với cache bật: `index.html` trả 304 khi không đổi, 200 khi có bản mới, còn chunk có hash không đi mạng {e1}. Sau mỗi lần deploy, theo dõi tỉ lệ phiên còn chạy bản cũ qua phiên bản gửi kèm log lỗi client; đây là cách làm kinh nghiệm, không phải tính năng chuẩn {e13}.
## Bẫy: cách sửa hiển nhiên mà sai
**Bẫy 1: `no-store` cho mọi thứ.** Đây là ba vấn đề cùng lúc:

- Nó không cứu người đang kẹt. `no-store` không xóa bản đã lưu trước đó của cùng URL {e1}. Bản HTML đã được cache theo heuristic vẫn được dùng tới khi hết hạn, trừ khi người dùng tự reload hoặc xóa lịch sử {e1}.
- Nó bỏ luôn lợi ích của cache. Asset có hash mất cache dài hạn, mỗi lần mở trang tải lại toàn bộ thay vì nhận 304 nhẹ. MDN khuyên không dùng `no-store` tràn lan vì mất nhiều lợi thế của HTTP và trình duyệt, kể cả back/forward cache, và khuyên dùng `no-cache` kết hợp `private` {e1}.
- Nó có thể đẩy trang khỏi bfcache. web.dev ghi rằng trước nay, khi trang chính có `Cache-Control: no-store`, trình duyệt thường không đưa trang đó vào bfcache, và chỉ nên dùng `no-store` cho trang chứa thông tin nhạy cảm {e4}.

**Bẫy 2: header "bồn rửa bát".** Chuỗi `no-store, no-cache, max-age=0, must-revalidate, proxy-revalidate` là cách vá cho các proxy cũ không hiểu spec hiện hành {e1}. MDN khuyên dùng `no-cache` thay vì tổ hợp `max-age=0, must-revalidate` {e1}.
## Đánh đổi
- **`no-cache` vẫn tốn một vòng mạng.** Mỗi lần mở trang có một request xác thực lại, dù response chỉ là 304 không có body {e1}. Đổi lại người dùng luôn nhận HTML mới ngay sau deploy.
- **Cache HTML ở CDN cần quy trình purge tin cậy.** Purge hỏng hoặc chậm thì CDN phục vụ HTML cũ cho mọi người, không chỉ một người {e1}. Trang cá nhân hóa thì không cache ở CDN được.
- **`immutable` không đồng đều giữa trình duyệt.** MDN ghi Chrome không cài directive này mà đổi cách reload để không xác thực lại subresource {e1}. Vì vậy URL có hash mới là thứ đảm bảo tính đúng, `immutable` chỉ bớt request khi reload.
- **`stale-while-revalidate` đổi tính tươi lấy tốc độ.** Trong cửa sổ đó người dùng có thể thấy dữ liệu cũ {e3}. Không dùng cho giá, tồn kho hay quyền truy cập; đây là nhận định kinh nghiệm {e13}.
## Câu đào sâu
- **Người dùng đang kẹt bản cũ thì làm gì ngay?** Header mới chỉ tới được trình duyệt khi nó gửi request. Bản đã lưu sẽ ở lại tới khi hết hạn, trừ khi người dùng reload, force-reload hoặc xóa lịch sử {e1}. `Clear-Site-Data: cache` xóa được cache trình duyệt nhưng không tác động cache trung gian {e1}. Thực tế là chờ hết hạn heuristic, purge CDN, và cho app tự phát hiện phiên bản mới; ý cuối là kinh nghiệm {e13}.
- **Đã có `no-cache`, bấm Back vẫn thấy trang cũ?** MDN ghi `no-cache` không đảm bảo xác thực lại cho điều hướng lịch sử như nút Back {e1}. Ngoài ra trang có thể được khôi phục nguyên trạng từ bfcache {e4}.
- **Trang cá nhân hóa theo cookie, sao không dùng `Vary: Cookie`?** MDN khuyên với ứng dụng dùng cookie để chặn người khác dùng lại nội dung cá nhân hóa thì đặt `Cache-Control: private` thay vì đưa cookie vào `Vary` {e1}.
- **CDN đã cache HTML mà TTFB vẫn cao?** web.dev nêu một nguyên nhân hay gặp: tham số URL độc nhất cho analytics làm mỗi request thành một khóa cache riêng, nên mọi request đều phải về origin {e5}.
- **HTML mới về trong lúc chunk cũ đã bị xóa khỏi server thì sao?** Đó là bài toán khác, lỗi tải chunk sau deploy của tab mở từ trước, xem câu về dynamic import ở mảng JS runtime. Ở đây chỉ cần nhớ: header đúng không thay được việc giữ asset của vài bản deploy trước; đây là nhận định kinh nghiệm {e13}.
## Trả lời mẫu 60 giây
HTML không có `Cache-Control` vẫn bị cache theo heuristic {e1}. Spec gợi ý thời hạn khoảng 10% thời gian kể từ `Last-Modified`, nên file sửa lần cuối một tháng trước có thể được dùng lại vài ngày {e2}. Tôi xác nhận bằng header trong tab Network. Cách sửa là chia theo loại response: asset có hash dùng `max-age=31536000, immutable` vì URL đổi theo nội dung, HTML dùng `no-cache` kèm `ETag` để luôn hỏi lại và nhận 304, trang đăng nhập thêm `private`, CDN dùng `s-maxage` và purge khi deploy {e1} {e2}. Tôi không dùng `no-store` cho mọi thứ: nó không xóa bản đã lưu nên không cứu người đang kẹt, làm mất cache của asset, và có thể đẩy trang khỏi bfcache {e1} {e4}. Cái giá của `no-cache` là một vòng xác thực lại mỗi lần mở trang. Cuối cùng tôi kiểm reload trả 304.
:::

:::en
# After a redesign deploy, some users see the old UI all day: index.html has no Cache-Control, and why no-store on everything is wrong
## Scenario
The setup: an SPA sits behind a CDN. JS and CSS files have a hash in their names, for example `app.3f9a.js`. After a redesign deploy, support tickets say some users still see the old UI all day, and some only see the new one the next day {e12}. Looking at the `index.html` response, there is no `Cache-Control` header, only a `Last-Modified` from about a month earlier {e12}.

The team lead proposes: "Put `Cache-Control: no-store` on every response and caching stops being a problem."
## Question
Why are users stuck on the old version when nobody configured caching for the HTML? How do you design cache headers for each kind of response, and why is `no-store` on everything the wrong fix?
## Diagram
How one page load goes once the headers are right {e1}:

```mermaid
sequenceDiagram
  participant B as Browser
  participant C as Browser cache
  participant E as CDN edge
  participant O as Origin
  B->>C: GET /assets/app.3f9a.js
  C-->>B: fresh, immutable, no network
  B->>C: GET /index.html
  C-->>B: no-cache, must revalidate
  B->>E: GET /index.html with If-None-Match
  alt Edge has a fresh copy per s-maxage
    E-->>B: 304 Not Modified
  else Edge miss or just purged
    E->>O: forward request
    O-->>E: 200 new HTML, new ETag
    E-->>B: 200, points to app.7c1d.js
  end
```

Picking headers by response type:

```mermaid
flowchart TD
  R["Response type?"] --> A{"Content hash in file name?"}
  A -->|"Yes"| A1["public, max-age=31536000, immutable"]
  A -->|"No"| H{"What content?"}
  H -->|"Public HTML"| H1["no-cache + ETag, CDN uses s-maxage and purges on deploy"]
  H -->|"Personalized HTML or API"| H2["no-cache, private"]
  H -->|"Sensitive data"| H3["no-store, accept the cost"]
  H -->|"API that tolerates slightly stale data"| H4["short max-age + stale-while-revalidate"]
```
## How to approach it
**1. Measure.** Open the DevTools Network panel and look at the response headers of `index.html` and the JS chunks. A response served from a local cache never went over the network, and DevTools notes that the original request headers are not stored in that case, so disable caching to see the full headers {e10}. The Disable cache checkbox is also how you emulate a first-time visit {e10}. Also check the headers the CDN returns, because the CDN is a [[Shared cache]] with its own configuration.

**2. Isolate: [[Heuristic caching]].** HTTP is designed to cache as much as possible, so even without `Cache-Control`, responses are stored and reused if certain conditions are met {e1}. When there is a `Last-Modified`, RFC 9111 encourages caches to use a heuristic expiration of no more than some fraction of the time since then, and suggests 10% as a typical fraction {e2}. With a `Last-Modified` one month old, the browser may treat the HTML as fresh for about three days without asking the server {e2} {e12}. Old HTML points to old chunks, so users see the old UI even though the server already has the new one. MDN states that heuristic caching is a workaround from before `Cache-Control` was widely adopted, and that basically all responses should explicitly specify `Cache-Control` {e1}.

**3. Fix it per response type.**

- **Assets with a hash in the name.** This is [[Cache busting]]: change the URL whenever the content changes, so that URL can be cached for a long time {e1}. MDN suggests `Cache-Control: public, max-age=31536000, immutable`, where `immutable` says no revalidation is needed even when the user reloads {e1}.
- **Public HTML.** HTML is a main resource, so its URL cannot change with its content {e1}. Use `no-cache` with `ETag` or `Last-Modified`: the browser still stores it, but before each use it sends a [[Conditional request]] with `If-None-Match`, and the server returns `304 Not Modified` if nothing changed or `200` with the new version {e1}.
- **HTML after login.** Add `private`: `Cache-Control: no-cache, private` {e1}. Personalized content stored in a shared cache can be retrieved by other users {e1}.
- **CDN.** `s-maxage` overrides `max-age` for shared caches only {e2}. If you want the CDN to keep HTML longer, you need purging via an API or dashboard on deploy, because standard HTTP directives give you no way to actively delete cached content when it changes {e1}.
- **APIs that tolerate slightly stale data.** For example `max-age=1, stale-while-revalidate=59`: within the first second the cached copy is used as is, from second 1 to second 60 the stale copy is returned while a background revalidation runs, and after 60 seconds the request waits for the network {e3}.

**4. Verify.** Reload with the cache enabled: `index.html` returns 304 when unchanged and 200 when there is a new version, while hashed chunks never hit the network {e1}. After each deploy, track the share of sessions still running the old version through the version tag attached to client error logs; this is an experience-based practice, not a standard feature {e13}.
## Trap: the obvious fix that is wrong
**Trap 1: `no-store` on everything.** That is three problems at once:

- It does not rescue the users who are stuck. `no-store` does not delete an already-stored response for the same URL {e1}. HTML that was cached heuristically is still reused until it expires, unless the user reloads or clears history {e1}.
- It throws away the benefits of caching. Hashed assets lose long-term caching, and every page load downloads everything again instead of getting a light 304. MDN advises against granting `no-store` liberally because you lose many advantages of HTTP and browsers, including the back/forward cache, and recommends `no-cache` combined with `private` instead {e1}.
- It can push the page out of the bfcache. web.dev notes that historically, when `Cache-Control: no-store` is set on the page itself, browsers have chosen not to store it in the bfcache, and that `no-store` should only be used for pages containing sensitive information {e4}.

**Trap 2: kitchen-sink headers.** The string `no-store, no-cache, max-age=0, must-revalidate, proxy-revalidate` is a workaround for old proxies that do not understand the current spec {e1}. MDN recommends plain `no-cache` instead of the `max-age=0, must-revalidate` combination {e1}.
## Trade-offs
- **`no-cache` still costs a round trip.** Every page load makes one revalidation request, even if the response is a 304 with no body {e1}. In return, users always get the new HTML right after a deploy.
- **Caching HTML on the CDN needs a reliable purge process.** If a purge fails or is slow, the CDN serves old HTML to everyone, not just one user {e1}. Personalized pages cannot be cached on the CDN at all.
- **`immutable` is not uniform across browsers.** MDN notes that Chrome did not implement the directive and instead changed its reload behavior so subresources are not revalidated {e1}. So the hashed URL is what guarantees correctness; `immutable` only saves requests on reload.
- **`stale-while-revalidate` trades freshness for speed.** Within that window users may see stale data {e3}. Don't use it for prices, stock levels or permissions; this is an experience-based judgment {e13}.
## Follow-up questions
- **What do you do right now for users already stuck on the old version?** New headers only reach the browser when it sends a request. The stored copy stays until it expires, unless the user reloads, force-reloads or clears history {e1}. `Clear-Site-Data: cache` can clear browser caches but has no effect on intermediate caches {e1}. In practice you wait out the heuristic lifetime, purge the CDN, and have the app detect new versions itself; the last part is experience-based {e13}.
- **With `no-cache` in place, why does Back still show an old page?** MDN notes that `no-cache` does not guarantee revalidation for history navigations such as the Back button {e1}. The page may also be restored as-is from the bfcache {e4}.
- **For pages personalized by cookie, why not `Vary: Cookie`?** MDN recommends that applications using cookies to prevent others from reusing personalized content specify `Cache-Control: private` instead of putting the cookie in `Vary` {e1}.
- **The CDN caches the HTML, so why is TTFB still high?** web.dev names a common cause: unique URL parameters used for analytics turn every request into its own cache key, so every request goes all the way back to the origin {e5}.
- **What if the new HTML arrives after the old chunks were deleted from the server?** That is a different problem, chunk load failures after deploy in tabs opened earlier, covered by the dynamic import question in the JS runtime area. The point here is that correct headers do not replace keeping the assets of a few previous deploys; this is an experience-based judgment {e13}.
## 60-second model answer
HTML without `Cache-Control` still gets cached heuristically {e1}. The spec suggests a lifetime of about 10% of the time since `Last-Modified`, so a file last changed a month ago can be reused for days {e2}. I confirm it from the headers in the Network panel. The fix is per response type: hashed assets get `max-age=31536000, immutable` because the URL changes with the content, HTML gets `no-cache` with an `ETag` so it always revalidates and usually gets a 304, logged-in pages add `private`, and the CDN uses `s-maxage` plus a purge on deploy {e1} {e2}. I would not put `no-store` on everything: it does not delete stored copies, so it does not rescue stuck users, it kills asset caching, and it can push pages out of the bfcache {e1} {e4}. The cost of `no-cache` is one revalidation round trip per page load. Finally I verify that reloads return 304.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching
  ghi-chu: "Nguyên văn: \"even if no Cache-Control is given, responses will get stored and reused if certain conditions are met. This is called heuristic caching.\"; \"basically all responses should explicitly specify a Cache-Control header\"; \"Cache-Control: public, max-age=31536000, immutable\"; \"main resources cannot be cache busted\"; \"The no-store directive prevents a response from being stored, but does not delete any already-stored response for the same URL.\"; \"it's not recommended to grant no-store liberally\"; \"does not guarantee revalidation for history navigations\"; \"you should specify Cache-Control: private instead of specifying a cookie for Vary\"; \"Chrome has changed its implementation so that revalidation is not performed during reloads for subresources\"."
- id: e2
  loai: nguon
  url: https://www.rfc-editor.org/rfc/rfc9111.html
  ghi-chu: "Nguyên văn: \"A typical setting of this fraction might be 10%.\"; \"The s-maxage response directive indicates that, for a shared cache, the maximum age specified by this directive overrides the maximum age\"."
- id: e3
  loai: nguon
  url: https://web.dev/articles/stale-while-revalidate
  ghi-chu: "Nguyên văn: \"Cache-Control: max-age=1, stale-while-revalidate=59\"; \"If a request is repeated between 1 and 60 seconds later, then the cached value will be stale, but will be used to fulfill the API request.\"; \"If a request is repeated after more than 60 seconds, then the stale response isn't used at all\"."
- id: e4
  loai: nguon
  url: https://web.dev/articles/bfcache
  ghi-chu: "Nguyên văn: \"browsers have chosen not to store the page in bfcache so any pages using Cache-Control: no-store may not be eligible for bfcache\"; \"it should only be set on pages that contain sensitive information where caching of any sort is never appropriate\"."
- id: e5
  loai: nguon
  url: https://web.dev/articles/optimize-lcp
  ghi-chu: "Nguyên văn: \"when cached content cannot be used from a CDN edge server, and all requests must be directed all the way back to the origin server. This can happen if unique URL parameters are used by visitors for analytics\"."
- id: e10
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/network/reference
  ghi-chu: "Nguyên văn: \"served from a local cache, which doesn't store the original request headers. In this case, you can disable caching to see the full request headers.\"; \"To emulate how a first-time user experiences your site, check the Disable cache checkbox.\""
- id: e12
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật. Thời gian "khoảng ba ngày" là phép tính minh họa theo tỉ lệ 10% gợi ý ở e2; thời hạn thật tùy trình duyệt.
- id: e13
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm (theo dõi phiên bản trong log lỗi client, không dùng stale-while-revalidate cho dữ liệu nhạy thời gian, app tự phát hiện bản mới, giữ asset của vài bản deploy trước); chưa đối chiếu với một trang tài liệu cụ thể.
:::
