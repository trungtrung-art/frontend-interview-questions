---
id: sec-05
mang: mang-bao-mat
tang: sau
tags: [csrf, samesite, fetch-metadata, csrf-token, cookie]
lien-quan: [sec-01, sec-02, react-20]
cap-nhat: 2026-12-14
---

:::vi
# Trang ngoài đổi được email của người dùng bằng một form ẩn: SameSite có đủ không, và đặt Fetch Metadata với CSRF token ở đâu
## Tình huống
Đề bài: web app dùng cookie session, vừa thêm trang "đổi email" với endpoint `POST /account/email` nhận form `application/x-www-form-urlencoded`. Cookie phiên đang đặt `SameSite=None; Secure` vì trước đây cần cho một widget nhúng trên site đối tác. App còn một endpoint cũ `GET /account/unsubscribe?all=1` đổi cài đặt nhận thư.

Pentest chứng minh: một trang ở `https://evil.example` có form ẩn tự submit, nạn nhân đang đăng nhập chỉ cần mở trang đó là email tài khoản bị đổi sang email của kẻ tấn công, rồi kẻ tấn công dùng "quên mật khẩu" để chiếm tài khoản. Một đồng nghiệp đề xuất: "Đổi cookie sang `SameSite=Lax` là xong, khỏi cần token."
## Câu hỏi
Vì sao request từ trang ngoài lại được xử lý, đổi sang `SameSite=Lax` có đủ không, và bạn thiết kế lớp chống [[CSRF]] thế nào?
## Sơ đồ
Cuộc tấn công và chỗ chặn sau khi sửa:

```mermaid
sequenceDiagram
  participant V as Nạn nhân đã đăng nhập app.example.com
  participant E as evil.example
  participant B as app.example.com
  V->>E: mở trang có form ẩn tự submit
  E-->>V: form POST tới app.example.com/account/email
  V->>B: POST /account/email, Origin evil.example, Sec-Fetch-Site cross-site
  Note over V,B: Cookie có được gửi kèm hay không do SameSite quyết định
  B->>B: kiểm Sec-Fetch-Site trước, rồi CSRF token
  B-->>V: 403, email không đổi
```

Thứ tự kiểm ở server cho request đổi dữ liệu:

```mermaid
flowchart TD
  R["Request đổi dữ liệu"] --> M{"Có Sec-Fetch-Site?"}
  M -->|"cross-site"| X["403"]
  M -->|"same-origin"| T
  M -->|"same-site: subdomain khác"| T
  M -->|"Không có: trình duyệt cũ"| O{"Origin khớp chính xác origin của app?"}
  O -->|"Không, thiếu, hoặc null"| X
  O -->|"Có"| T{"CSRF token hợp lệ, gắn với phiên?"}
  T -->|"Có"| OK["Xử lý"]
  T -->|"Không"| X
```
## Cách xử lý
**1. Đo.** Dựng lại tấn công bằng một file HTML ở origin khác có form tự submit, mở bằng trình duyệt đang đăng nhập app, rồi xem request trong tab Network: có mang cookie phiên không, header `Origin` và `Sec-Fetch-Site` là gì. Request đổi dữ liệu từ form là request mà form HTML gửi được tới bất kỳ origin nào, không cần preflight {e6}. Trình duyệt tự gắn mọi cookie, kể cả cookie phiên, nên server không phân biệt được request thật với request giả nếu không có cơ chế kiểm riêng {e1}.

**2. Khoanh vùng.** Ba nguyên nhân chồng lên nhau:

- Cookie `SameSite=None` được gửi kèm cả request cross-site lẫn same-site {e3}.
- Endpoint không kiểm token hay nguồn gốc request.
- `GET /account/unsubscribe` đổi trạng thái bằng `GET`, trái khuyến nghị không dùng `GET` cho thao tác đổi trạng thái {e1}.

**3. Sửa, nhiều lớp.**

- **Tách cookie.** Cookie phiên chính dùng `SameSite=Lax` hoặc `Strict` và tiền tố `__Host-`; cookie có `__Host-` phải có `Secure`, không có `Domain` và `Path=/`, nên chỉ gửi về đúng host đã đặt {e3}. Widget nhúng dùng cookie riêng, phạm vi hẹp. `SameSite=None` bắt buộc đi với `Secure` {e3}.
- **[[Fetch Metadata]] làm lớp chặn đầu tiên.** OWASP gọi `Sec-Fetch-Site` là tín hiệu chính để chống CSRF, và mặc định từ chối các phương thức không an toàn (`POST`, `PUT`, `PATCH`, `DELETE`) khi `Sec-Fetch-Site` là `cross-site` {e1}. Chỉ coi `same-site` là được phép nếu mô hình đe dọa tin các subdomain anh em {e1}. Chạy kiểm này trước bước xác thực, để không lộ thông tin thời gian {e2}.
- **Thiếu header thì lùi về kiểm `Origin` và token.** Không phải trình duyệt nào cũng gửi Fetch Metadata {e2}. Khi thiếu header, OWASP cho hai lựa chọn: chặn luôn (khuyên cho endpoint nhạy cảm) hoặc cho qua nhưng lùi về kiểm origin, CSRF token và kiểm thêm {e1}. `Origin` được gửi với request khác origin và với request cùng origin không phải `GET` hay `HEAD`, nên form `POST` luôn có nó {e5}. Thiếu header hay `Origin: null` không phải bằng chứng request cùng origin {e1}.
- **[[Synchronizer token]].** App có trạng thái nên dùng synchronizer token: token gắn với phiên, gửi trong trường ẩn của form hoặc header, server so với token trong phiên {e1}. Token không được lộ trong log server hay URL {e1}. Đổi `GET /account/unsubscribe` sang `POST` có token.

```js
// Đặt trước bước xác thực và router
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
function csrfGuard(req, res, next) {
  const site = req.headers['sec-fetch-site'];
  if (site === 'cross-site' && !SAFE.has(req.method)) return deny(res);
  if (!site && !SAFE.has(req.method) && req.headers.origin !== 'https://app.example.com') return deny(res);
  if (!SAFE.has(req.method) && !tokenMatchesSession(req)) return deny(res);
  next();
}
```

**4. Kiểm lại.** Chạy lại trang tấn công: server trả 403 và email không đổi. Thử ca subdomain: request từ `blog.example.com` có `Sec-Fetch-Site: same-site` vẫn phải có token hợp lệ mới qua. Thử bằng `curl` không có `Sec-Fetch-Site` và `Origin: null`: bị từ chối. Mở link từ email vào app vẫn thấy đã đăng nhập, vì `Lax` vẫn gửi cookie khi điều hướng top-level bằng phương thức an toàn {e3}. web.dev khuyên chạy chính sách Fetch Metadata ở chế độ chỉ ghi log trên traffic thật trước khi chặn {e2}.
## Bẫy: cách sửa hiển nhiên mà sai
**"Đổi sang `SameSite=Lax` là xong, khỏi cần token."** OWASP nói SameSite là lớp phòng thủ chiều sâu, không thay được chống CSRF đúng nghĩa trong đa số triển khai {e1}. Có ba lỗ ngay trong đề bài:

- `Lax` vẫn gửi cookie khi điều hướng top-level dùng phương thức an toàn như `GET` {e3}. Thao tác đổi trạng thái nào đi qua `GET`, như `/account/unsubscribe`, thì `Lax` không chặn được {e1}.
- SameSite tính theo registrable domain, không theo origin {e1}. `support.mozilla.org` và `developer.mozilla.org` cùng một site {e4}. Một subdomain bị chiếm hay chứa nội dung người dùng gửi request mà trình duyệt coi là same-site {e1}.
- Mặc định không đồng nhất: trình duyệt nhân Chromium coi cookie không khai SameSite là `Lax`, Firefox và Safari thì không {e1}. Khi `Lax` được áp như mặc định, cookie còn được gửi kèm request `POST` nếu cookie vừa được đặt không quá 2 phút trước đó {e3}.

**Double-submit cookie bản "ngây thơ".** Chỉ so cookie với giá trị trong form thì kẻ ghi được cookie lên domain, ví dụ qua một subdomain anh em có lỗ hổng, đặt được cặp khớp nhau {e1}. OWASP khuyên bản có ký, gắn với phiên {e1}.

**Chặn mọi request thiếu `Sec-Fetch-Site`.** Làm hỏng trình duyệt không gửi header này {e2}. Với endpoint nhạy cảm, OWASP chấp nhận chặn khi thiếu header, nhưng đó là lựa chọn có chủ ý về rủi ro, không phải mặc định cho cả app {e1}.
## Đánh đổi
- **Fetch Metadata rẻ và không cần trạng thái**, chỉ cần vài dòng logic ở server và không phải sửa client {e1}. Google ghi nhận đa số ứng dụng mặc định tương thích với chính sách này {e2}. Nhưng nó chỉ chạy với trình duyệt gửi header, nên vẫn cần lớp dự phòng {e2}.
- **Token chắc chắn hơn nhưng có vòng đời.** Token theo từng request an toàn hơn token theo phiên, nhưng nút Back của trình duyệt có thể gửi lại token cũ và bị coi là tấn công {e1}. Token theo phiên đơn giản hơn {e1}.
- **`Strict` hay `Lax`.** `Strict` chặn cả điều hướng từ link ở site khác, nên người dùng bấm link từ email vào sẽ như chưa đăng nhập {e1}. Một số app dùng hai cookie: `Lax` để đọc, `Strict` cho thao tác nhạy cảm; đây là nhận định kinh nghiệm {e7}.
## Câu đào sâu
- **App dùng `Authorization: Bearer` thay cookie thì có bị CSRF không?** CSRF cổ điển dựa vào việc trình duyệt tự gắn cookie {e1}. Header `Authorization` do code của app tự đặt, trình duyệt không tự gắn, nên trang khác không mượn được; đổi lại token phải nằm ở chỗ JavaScript đọc được nên rủi ro XSS lớn hơn, như câu sec-02 bàn; đây là nhận định kinh nghiệm {e7}.
- **Có XSS thì CSRF token còn cứu được không?** Không. OWASP nói XSS vô hiệu được mọi kỹ thuật chống CSRF {e1}. Script chạy trên trang đọc được token, và request nó gửi là `same-origin` nên Fetch Metadata cũng cho qua {e1}.
- **Form đăng nhập có cần chống CSRF không?** Có. Login CSRF đăng nhập nạn nhân vào tài khoản của kẻ tấn công để thu thông tin nạn nhân nhập sau đó {e1}. Chống bằng pre-session có token trong form đăng nhập, và sau khi đăng nhập phải hủy phiên đó, tạo phiên mới để tránh session fixation {e1}.
- **API JSON chỉ gọi bằng `fetch` thì có cách nào không cần token?** Bắt buộc một custom header: request có custom header phải qua preflight CORS, và trang khác không qua được preflight nếu server không cho phép origin đó {e1}. Server cũng phải từ chối body JSON gửi với `Content-Type` khác, nếu không kẻ tấn công gửi bằng form `text/plain` không cần preflight {e6}.
- **CDN cache response của endpoint có kiểm Fetch Metadata thì sao?** Response thay đổi theo `Sec-Fetch-Site` hay `Origin` thì phải có `Vary` tương ứng, ví dụ `Vary: Sec-Fetch-Site, Origin`, để cache không trả nhầm response của ngữ cảnh khác {e1}.
## Trả lời mẫu 60 giây
Trình duyệt tự gắn cookie phiên vào request, nên trang khác gửi được form POST đổi email nhân danh nạn nhân {e1}. Ở đây cookie lại là SameSite None, nên đi cùng cả request cross-site {e3}. Tôi tái hiện bằng một form tự submit ở origin khác và xem header của request trong tab Network. Đổi sang Lax là cần nhưng không đủ: Lax vẫn gửi cookie khi điều hướng GET, và SameSite tính theo site nên subdomain bị chiếm vẫn là same-site {e1}. Tôi sửa nhiều lớp: cookie phiên Lax với tiền tố __Host-, Fetch Metadata chặn request đổi dữ liệu có Sec-Fetch-Site cross-site trước bước xác thực, lùi về kiểm Origin khi thiếu header, và synchronizer token gắn với phiên {e1} {e2}. Endpoint GET đổi trạng thái chuyển sang POST. Đổi lại, token có vòng đời phải quản lý, và có XSS thì mọi lớp này đều bị vượt {e1}.
:::

:::en
# An outside page can change a user's email with a hidden form: is SameSite enough, and where do Fetch Metadata and a CSRF token fit
## Scenario
The setup: a web app uses cookie sessions and just added a "change email" page with a `POST /account/email` endpoint that accepts an `application/x-www-form-urlencoded` form. The session cookie is set with `SameSite=None; Secure` because it was once needed for a widget embedded on a partner site. The app also has an old `GET /account/unsubscribe?all=1` endpoint that changes mail preferences.

A pentest proves it: a page at `https://evil.example` with a hidden self-submitting form changes the account email to the attacker's as soon as a logged-in victim opens it, and the attacker then uses "forgot password" to take over the account. A teammate proposes: "Switch the cookie to `SameSite=Lax` and we're done, no token needed."
## Question
Why does a request from an outside page get processed, is switching to `SameSite=Lax` enough, and how do you design the [[CSRF]] defense?
## Diagram
The attack and where it is stopped after the fix:

```mermaid
sequenceDiagram
  participant V as Victim logged in to app.example.com
  participant E as evil.example
  participant B as app.example.com
  V->>E: open a page with a hidden self-submitting form
  E-->>V: form POST to app.example.com/account/email
  V->>B: POST /account/email, Origin evil.example, Sec-Fetch-Site cross-site
  Note over V,B: SameSite decides whether the cookie is attached
  B->>B: check Sec-Fetch-Site first, then the CSRF token
  B-->>V: 403, email unchanged
```

The order of server-side checks for a state-changing request:

```mermaid
flowchart TD
  R["State-changing request"] --> M{"Has Sec-Fetch-Site?"}
  M -->|"cross-site"| X["403"]
  M -->|"same-origin"| T
  M -->|"same-site: another subdomain"| T
  M -->|"Missing: older browser"| O{"Origin exactly matches the app origin?"}
  O -->|"No, missing, or null"| X
  O -->|"Yes"| T{"Valid CSRF token bound to the session?"}
  T -->|"Yes"| OK["Process"]
  T -->|"No"| X
```
## How to approach it
**1. Measure.** Rebuild the attack with an HTML file on another origin containing a self-submitting form, open it in a browser logged in to the app, and inspect the request in the Network tab: does it carry the session cookie, and what are the `Origin` and `Sec-Fetch-Site` headers. A form submission is a request an HTML form can send to any origin with no preflight {e6}. The browser attaches all cookies automatically, including the session cookie, so without a dedicated check the server cannot tell a genuine request from a forged one {e1}.

**2. Narrow it down.** Three causes stack up:

- A `SameSite=None` cookie is sent with both cross-site and same-site requests {e3}.
- The endpoint checks neither a token nor where the request came from.
- `GET /account/unsubscribe` changes state with `GET`, against the recommendation not to use `GET` for state-changing operations {e1}.

**3. Fix it, in layers.**

- **Split the cookies.** The main session cookie uses `SameSite=Lax` or `Strict` and the `__Host-` prefix; a `__Host-` cookie must be `Secure`, have no `Domain` and `Path=/`, so it is only sent to the host that set it {e3}. The embedded widget gets its own narrowly scoped cookie. `SameSite=None` must be combined with `Secure` {e3}.
- **[[Fetch Metadata]] as the first gate.** OWASP calls `Sec-Fetch-Site` the primary signal for CSRF protection and by default rejects non-safe methods (`POST`, `PUT`, `PATCH`, `DELETE`) when `Sec-Fetch-Site` is `cross-site` {e1}. Treat `same-site` as allowed only if your threat model trusts sibling subdomains {e1}. Run this check before authentication so you do not leak timing information {e2}.
- **When the header is missing, fall back to `Origin` and the token.** Not all browsers send Fetch Metadata {e2}. When it is missing, OWASP gives two options: block (recommended for sensitive endpoints) or let it through but fall back to origin verification, CSRF tokens and extra validation {e1}. `Origin` is sent with cross-origin requests and with same-origin requests other than `GET` or `HEAD`, so a form `POST` always has it {e5}. A missing header or `Origin: null` is not evidence of a same-origin request {e1}.
- **A [[Synchronizer token]].** A stateful app should use the synchronizer token pattern: a token bound to the session, sent in a hidden form field or a header, which the server compares with the one in the session {e1}. The token must not leak into server logs or URLs {e1}. Change `GET /account/unsubscribe` to a `POST` with a token.

```js
// Mount before authentication and the router
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
function csrfGuard(req, res, next) {
  const site = req.headers['sec-fetch-site'];
  if (site === 'cross-site' && !SAFE.has(req.method)) return deny(res);
  if (!site && !SAFE.has(req.method) && req.headers.origin !== 'https://app.example.com') return deny(res);
  if (!SAFE.has(req.method) && !tokenMatchesSession(req)) return deny(res);
  next();
}
```

**4. Verify.** Rerun the attack page: the server returns 403 and the email is unchanged. Try the subdomain case: a request from `blog.example.com` with `Sec-Fetch-Site: same-site` still needs a valid token to pass. Try `curl` without `Sec-Fetch-Site` and with `Origin: null`: rejected. Following a link from an email into the app still shows the user as logged in, because `Lax` still sends the cookie on top-level navigations with a safe method {e3}. web.dev recommends running the Fetch Metadata policy in a log-only mode on real traffic before enforcing it {e2}.
## Trap: the obvious fix that is wrong
**"Switch to `SameSite=Lax` and we're done, no token needed."** OWASP says SameSite is a defense-in-depth control and does not replace a proper CSRF defense in most deployments {e1}. There are three holes in this very scenario:

- `Lax` still sends the cookie on top-level navigations that use a safe method such as `GET` {e3}. Any state change reachable through `GET`, like `/account/unsubscribe`, is not stopped by `Lax` {e1}.
- SameSite is scoped to the registrable domain, not the origin {e1}. `support.mozilla.org` and `developer.mozilla.org` are the same site {e4}. A taken-over subdomain, or one hosting user content, sends requests the browser treats as same-site {e1}.
- Defaults are inconsistent: Chromium-based browsers treat cookies without a SameSite attribute as `Lax`, but Firefox and Safari do not {e1}. When `Lax` is applied as a default, cookies are also sent on `POST` requests if they were set no more than 2 minutes earlier {e3}.

**The "naive" double-submit cookie.** Comparing only the cookie with a form value lets anyone who can write cookies on the domain, for example through a vulnerable sibling subdomain, plant a matching pair {e1}. OWASP recommends the signed version bound to the session {e1}.

**Blocking every request without `Sec-Fetch-Site`.** It breaks browsers that do not send the header {e2}. For sensitive endpoints OWASP accepts blocking when the header is missing, but that is a deliberate risk decision, not a default for the whole app {e1}.
## Trade-offs
- **Fetch Metadata is cheap and stateless**: a few lines of server logic and no client changes {e1}. Google reports most applications are compatible with such a policy by default {e2}. But it only works for browsers that send the headers, so you still need a fallback {e2}.
- **Tokens are more robust but have a lifecycle.** Per-request tokens are safer than per-session tokens, but the browser Back button can resubmit an old token that then looks like an attack {e1}. Per-session tokens are simpler {e1}.
- **`Strict` or `Lax`.** `Strict` also blocks navigations from links on other sites, so a user following a link from an email lands as if logged out {e1}. Some apps use two cookies: `Lax` for reading, `Strict` for sensitive actions; this is an experience-based observation {e7}.
## Follow-up questions
- **If the app uses `Authorization: Bearer` instead of cookies, is it vulnerable to CSRF?** Classic CSRF relies on the browser attaching cookies automatically {e1}. The `Authorization` header is set by the app's own code and never attached by the browser, so another page cannot borrow it; the trade-off is that the token must live where JavaScript can read it, which raises the XSS risk, as question sec-02 discusses; this is an experience-based observation {e7}.
- **With an XSS, does the CSRF token still help?** No. OWASP says XSS can defeat all CSRF mitigation techniques {e1}. Script on the page can read the token, and its requests are `same-origin`, so Fetch Metadata lets them through as well {e1}.
- **Does the login form need CSRF protection?** Yes. Login CSRF signs the victim into the attacker's account to collect whatever the victim enters afterwards {e1}. Defend with a pre-session and a token in the login form, then destroy that session after login and create a new one to avoid session fixation {e1}.
- **For a JSON API called only through `fetch`, can you avoid tokens?** Require a custom header: a request with a custom header must pass a CORS preflight, and another page cannot pass the preflight unless the server allows its origin {e1}. The server must also reject JSON bodies sent with any other `Content-Type`, otherwise an attacker sends it from a `text/plain` form that needs no preflight {e6}.
- **What if a CDN caches responses from endpoints that check Fetch Metadata?** If the response varies with `Sec-Fetch-Site` or `Origin`, it needs a matching `Vary`, for example `Vary: Sec-Fetch-Site, Origin`, so the cache does not serve a response built for a different context {e1}.
## 60-second model answer
The browser attaches the session cookie automatically, so another page can submit a POST form changing the email for the victim {e1}. Here the cookie is SameSite None, so it goes along with cross-site requests too {e3}. I reproduce it with a self-submitting form on another origin and check the request headers in the Network tab. Switching to Lax is necessary but not enough: Lax still sends cookies on GET navigations, and SameSite is per site, so a taken-over subdomain is still same-site {e1}. I fix it in layers: a Lax session cookie with the __Host- prefix, Fetch Metadata rejecting cross-site state-changing requests before authentication, an Origin check when the header is missing, and a synchronizer token bound to the session {e1} {e2}. The GET endpoint that changes state becomes a POST. The cost is a token lifecycle to manage, and an XSS bypasses all of these layers {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
  ghi-chu: "OWASP CSRF Cheat Sheet: trình duyệt tự gắn mọi cookie; \"Do not use GET requests for state changing operations\"; \"Stateful software should use the synchronizer token pattern\"; token \"must not be leaked in the server logs or in the URL\"; token theo request và nút Back; Sec-Fetch-Site là \"the primary signal for CSRF protection\", \"reject non-safe methods (POST / PUT / PATCH / DELETE) when Sec-Fetch-Site: cross-site\", same-site chỉ cho qua nếu tin subdomain anh em; thiếu header thì Fail-safe hoặc Fail-open; \"Vary: Sec-Fetch-Site, Origin\"; \"SameSite is useful as a defense-in-depth control but it does not replace a proper CSRF defense in most deployments\", Lax không chặn thao tác đi qua GET, \"SameSite is scoped to the registrable domain, not the origin\", Chromium mặc định Lax còn Firefox và Safari thì không; Strict chặn cả link từ site khác; \"Missing headers and Origin: null are not evidence of a same-origin request\"; naive double-submit bị vượt khi ghi được cookie lên domain, khuyên bản có ký; custom header buộc preflight; login CSRF, pre-session, hủy phiên để tránh session fixation; XSS vô hiệu mọi kỹ thuật chống CSRF."
- id: e2
  loai: nguon
  url: https://web.dev/articles/fetch-metadata
  ghi-chu: "web.dev Fetch Metadata: \"Since not all browsers support Fetch Metadata\" nên phải cho qua request thiếu header; có thể bỏ same-site để chặt hơn khi không tin subdomain; \"reject invalid requests before running authentication checks\" để tránh lộ thông tin thời gian; thử chính sách ở chế độ chỉ báo cáo trước; kinh nghiệm ở Google: \"most applications are by default compatible with such a policy\"."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie
  ghi-chu: "MDN Set-Cookie: Lax gửi cookie cho điều hướng top-level cross-site dùng phương thức an toàn (\"this excludes POST, PUT, and DELETE\"); khi Lax là mặc định thì cookie còn đi kèm POST nếu được đặt \"no more than two minutes before the request was made\"; None gửi với cả cross-site và same-site, \"The Secure attribute must also be set when using this value\"; tiền tố __Host- yêu cầu Secure, không có Domain, Path=/."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Glossary/Site
  ghi-chu: "MDN Site: site xác định theo registrable domain; \"support.mozilla.org and developer.mozilla.org are part of the same site\"."
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Origin
  ghi-chu: "MDN Origin: trình duyệt thêm Origin vào request khác origin và \"same-origin requests except for GET or HEAD requests\"."
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS
  ghi-chu: "MDN CORS: form HTML gửi được simple request tới mọi origin, không cần preflight; text/plain là một trong ba Content-Type của simple request."
- id: e7
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm (dùng hai cookie Lax và Strict, Bearer token không bị CSRF cổ điển nhưng tăng rủi ro XSS), chưa đối chiếu nguồn cụ thể.
:::
