---
id: sec-01
mang: mang-bao-mat
tang: sau
tags: [cors, preflight, credentials, origin, vary]
lien-quan: [sec-05, js-19]
cap-nhat: 2026-12-14
---

:::vi
# Tách API sang subdomain thì mọi request báo lỗi CORS: vì sao "trả lại Origin của request cho xong" là lỗ hổng
## Tình huống
Đề bài: SPA chạy ở `https://app.example.com`, vừa tách API sang `https://api.example.com`. Phiên đăng nhập là cookie, frontend gọi `fetch(url, { credentials: 'include' })`, các request ghi dữ liệu gửi body JSON.

Sau khi deploy, trang đăng nhập vẫn chạy, nhưng mọi màn hình lấy dữ liệu đều báo lỗi CORS trong console. Server đang trả `Access-Control-Allow-Origin: *` cho mọi response, và middleware xác thực được gắn trước middleware CORS.

Trong buổi họp, một đồng nghiệp đề xuất: "Cứ lấy header `Origin` của request trả lại vào `Access-Control-Allow-Origin`, thêm `Access-Control-Allow-Credentials: true`, thế là hết lỗi."
## Câu hỏi
Vì sao request bị chặn, vì sao đề xuất trả lại `Origin` bất kỳ là lỗ hổng, và cấu hình [[CORS]] đúng cho trường hợp này trông thế nào?
## Sơ đồ
Trình duyệt quyết định gửi gì và cho script đọc gì:

```mermaid
flowchart TD
  F["fetch sang origin khác"] --> S{"Simple request? GET, HEAD, POST, header safelisted, Content-Type form hoặc text/plain"}
  S -->|"Có"| SEND["Gửi luôn, kèm header Origin"]
  S -->|"Không: JSON, Authorization, PUT, DELETE"| PF["Preflight OPTIONS, không mang cookie"]
  PF --> OK{"Allow-Origin, Allow-Methods, Allow-Headers khớp?"}
  OK -->|"Không, hoặc preflight bị 401"| BLOCK["Không gửi request thật"]
  OK -->|"Có"| SEND
  SEND --> R["Server xử lý và trả response"]
  R --> C{"Có credential: Allow-Origin là origin cụ thể và Allow-Credentials true?"}
  C -->|"Có"| READ["Script đọc được response"]
  C -->|"Không, ví dụ Allow-Origin là *"| HIDE["Script nhận lỗi CORS, nhưng server đã xử lý xong"]
```

Luồng sau khi sửa, với một request `PUT` gửi JSON:

```mermaid
sequenceDiagram
  participant P as app.example.com
  participant B as Trình duyệt
  participant A as api.example.com
  P->>B: fetch PUT /items, credentials include, JSON
  B->>A: OPTIONS /items, Origin app.example.com, không có cookie
  A-->>B: 204, Allow-Origin app.example.com, Allow-Methods PUT, Allow-Credentials true, Vary Origin
  B->>A: PUT /items kèm cookie
  A-->>B: 200, Allow-Origin app.example.com, Allow-Credentials true, Vary Origin
  B-->>P: Response đọc được
```
## Cách xử lý
**1. Đo.** Mở tab Network của DevTools, lọc các request lỗi, xem trước mỗi request ghi dữ liệu có một request `OPTIONS` không và status của nó là gì; console thường ghi rõ header nào thiếu hoặc sai, đây là cách làm theo kinh nghiệm {e9}. Tái hiện preflight ngoài trình duyệt bằng `curl -i -X OPTIONS -H "Origin: https://app.example.com" -H "Access-Control-Request-Method: PUT" https://api.example.com/items` để thấy server trả gì khi không có cookie. Header `Access-Control-Request-Method` báo cho server biết request thật sẽ dùng phương thức nào {e1}.

**2. Khoanh vùng.** Có hai lỗi tách rời.

- **Preflight bị middleware xác thực chặn.** `Content-Type: application/json` không nằm trong ba kiểu mà một [[Simple request]] được phép dùng (`application/x-www-form-urlencoded`, `multipart/form-data`, `text/plain`), nên trình duyệt gửi [[Preflight]] trước {e1}. Trình duyệt chỉ gửi request thật sau khi server chấp thuận preflight {e1}. Preflight không bao giờ mang credential {e1}. Middleware xác thực chạy trước CORS nên trả 401 cho preflight, và request thật không bao giờ được gửi.
- **Wildcard đi cùng credential.** Request có cookie mà response trả `Access-Control-Allow-Origin: *` thì trình duyệt chặn script đọc response và báo lỗi CORS trong console {e1}. `Set-Cookie` trong một response như vậy cũng không đặt được cookie {e1}. Với request `GET` đơn giản, không có preflight, nên server **đã nhận và xử lý** request, trình duyệt chỉ giấu response khỏi script {e1}.

**3. Sửa.**

- Đặt middleware CORS **trước** middleware xác thực và trả lời `OPTIONS` mà không đòi đăng nhập, vì preflight không mang credential {e1}.
- So `Origin` với một **allowlist cố định**, khớp chính xác cả chuỗi, rồi mới trả lại đúng origin đó. Khi có credential, server phải trả một origin cụ thể thay cho `*`, và `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers` cũng phải là danh sách cụ thể thay cho `*` {e1}. Response ở preflight phải có `Access-Control-Allow-Credentials: true` thì request thật mới được gửi kèm credential {e1}.
- Thêm `Vary: Origin` khi giá trị `Access-Control-Allow-Origin` đổi theo origin của request {e2}.
- Đặt `Access-Control-Max-Age` để trình duyệt cache kết quả preflight; giá trị mặc định chỉ là 5 giây {e4}.

```js
const ALLOWED = new Set(['https://app.example.com', 'https://admin.example.com']);

function cors(req, res, next) {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  if (origin && ALLOWED.has(origin)) {            // khớp chính xác, không regex
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
    res.setHeader('Access-Control-Max-Age', '600');
    return res.end();                              // preflight không cần đăng nhập
  }
  next();
}
// app.use(cors); app.use(auth);  CORS đứng trước xác thực
```

**4. Kiểm lại.** Chạy lại lệnh `curl` preflight với `Origin: https://app.example.com`: phải có `Access-Control-Allow-Origin` đúng origin đó, `Access-Control-Allow-Credentials: true` và `Vary: Origin`. Chạy lại với `Origin: https://evil.example` và với `Origin: null`: response không được có `Access-Control-Allow-Origin`. Gọi `curl -H "Origin: https://app.example.com.evil.example"` để chắc allowlist không khớp theo tiền tố, vì so tiền tố hay hậu tố là lỗi cấu hình hay gặp {e6}. Cuối cùng mở lại SPA trong trình duyệt và xác nhận không còn lỗi CORS trong console.
## Bẫy: cách sửa hiển nhiên mà sai
**Trả lại `Origin` bất kỳ kèm `Allow-Credentials: true`.** PortSwigger ghi rõ: ứng dụng trả lại mọi origin trong `Access-Control-Allow-Origin` thì bất kỳ domain nào cũng đọc được tài nguyên, và việc phản chiếu origin mà không kiểm là lỗi khai thác được dễ dàng {e6}. Cụ thể, một trang độc gọi `fetch` tới API với `credentials: 'include'`, trình duyệt gắn cookie của nạn nhân nếu chính sách cookie cho phép, và server trả lại đúng origin của trang độc nên trình duyệt cho nó đọc dữ liệu riêng {e1} {e6}. Lỗi CORS biến mất vì chính lớp bảo vệ đã bị tắt.

**Cho phép `null` "để dev local chạy được".** Tài liệu `Access-Control-Allow-Origin` khuyên tránh giá trị `null`, vì bất kỳ origin nào cũng tạo được một tài liệu có origin `null` {e2}. `Origin` là `null` trong iframe có `sandbox` mà không có `allow-same-origin`, trong tài liệu sinh từ URL `data:`, và khi redirect khác origin {e3}.

**Đổi `Content-Type` sang `text/plain` để né preflight.** Về kỹ thuật thì hết preflight, vì `text/plain` là kiểu được phép của simple request {e1}. Nhưng làm vậy là bỏ luôn một lớp chống [[CSRF]]: OWASP dùng chính việc custom header buộc phải có preflight để chống CSRF cho API {e7}.
## Đánh đổi
- **Allowlist cố định hay cho mọi subdomain.** Allowlist cố định an toàn nhất nhưng phải sửa cấu hình mỗi khi thêm frontend. Cho phép mọi subdomain bằng regex tiện hơn, nhưng gồm cả subdomain chưa tồn tại, và một lỗi trong regex là cấp quyền cho domain ngoài ý muốn {e6}.
- **Max-Age dài hay ngắn.** Max-Age dài giảm số preflight, nhưng trình duyệt có trần riêng: Firefox 24 giờ, Chromium từ bản 76 là 2 giờ {e4}. Cái giá là đổi chính sách CORS thì trình duyệt đã cache sẽ chậm nhận; đây là suy luận từ cơ chế cache, chưa đo {e9}.
- **Bỏ hẳn CORS bằng cùng origin.** Đưa API về cùng origin qua reverse proxy hay BFF thì không còn CORS và preflight, đổi lại thêm một chặng mạng và một thành phần phải vận hành; đây là nhận định kinh nghiệm {e9}.
- **CORS không thay kiểm quyền ở server.** CORS chỉ định nghĩa hành vi của trình duyệt, không bao giờ thay được việc bảo vệ dữ liệu nhạy cảm ở phía server {e6}. Server vẫn phải xác thực và kiểm quyền cho từng request.
## Câu đào sâu
- **Có CORS đúng rồi thì có chống được CSRF không?** Không trực tiếp. Form HTML gửi được simple request tới bất kỳ origin nào, và server nhận request trông như form mà không cần chấp thuận qua preflight {e1}. CORS chỉ chặn script đọc response. Nhưng nếu API bắt buộc một custom header, request từ trình duyệt phải qua preflight, và OWASP dùng đúng điểm này làm một cách chống CSRF cho API {e7}.
- **Vì sao bắt buộc `Vary: Origin`?** Khi `Access-Control-Allow-Origin` đổi theo origin của request, `Vary: Origin` báo cho cache biết response khác nhau theo header `Origin` {e2}. Thiếu nó, một CDN có thể trả response có `Allow-Origin` của origin này cho origin khác; đây là suy luận từ cơ chế cache {e9}.
- **Server đã trả đủ header mà cookie vẫn không được gửi, vì sao?** Cookie trong request CORS chịu chính sách cookie bên thứ ba của trình duyệt, nên có thể không được gửi dù server cho phép bằng `Access-Control-Allow-Credentials` {e1}. Ở đề bài này `app` và `api` cùng site `example.com`, nên điều cần kiểm là thuộc tính `SameSite` và `Domain` của cookie {e1}.
- **Client đọc header `X-Total-Count` ra `null` dù thấy nó trong tab Network?** Mặc định script chỉ đọc được các CORS-safelisted response header; header khác phải được liệt kê trong `Access-Control-Expose-Headers` {e5}. Với request có credential, `*` trong header đó không còn là wildcard mà là tên header `*` {e5}.
- **API trả redirect 301 từ `/items` sang `/items/` thì sao?** Không phải trình duyệt nào cũng theo được redirect sau một request đã preflight, và một số trình duyệt báo lỗi {e1}. Gọi đúng URL cuối cùng.
## Trả lời mẫu 60 giây
Có hai lỗi tách rời. Request JSON không phải simple request nên trình duyệt gửi preflight OPTIONS trước, và preflight không bao giờ mang cookie {e1}. Middleware xác thực chạy trước nên trả 401 cho nó, và request thật không được gửi. Còn request GET thì vẫn tới server, nhưng response có Allow-Origin là sao trong khi request mang credential, nên trình duyệt chặn script đọc {e1}. Tôi đo bằng tab Network và một lệnh curl OPTIONS không có cookie. Cách sửa là đặt CORS trước xác thực, so Origin với một allowlist khớp chính xác, trả đúng origin đó kèm Allow-Credentials và Vary Origin {e1} {e2}. Tôi không phản chiếu Origin bất kỳ, vì như vậy mọi site đều đọc được dữ liệu của người dùng {e6}. Nếu muốn bỏ hẳn preflight thì đưa API về cùng origin qua proxy, đổi lại thêm một chặng mạng {e9}.
:::

:::en
# After moving the API to a subdomain every request fails with a CORS error: why "just echo back the request Origin" is a vulnerability
## Scenario
The setup: an SPA runs at `https://app.example.com`, and the API was just split out to `https://api.example.com`. The login session is a cookie, the frontend calls `fetch(url, { credentials: 'include' })`, and write requests send a JSON body.

After the deploy, the login page still works, but every data screen shows a CORS error in the console. The server currently returns `Access-Control-Allow-Origin: *` on every response, and the authentication middleware is mounted before the CORS middleware.

In a meeting, a teammate proposes: "Just take the request's `Origin` header, echo it into `Access-Control-Allow-Origin`, add `Access-Control-Allow-Credentials: true`, and the errors go away."
## Question
Why are the requests blocked, why is echoing back any `Origin` a vulnerability, and what does a correct [[CORS]] setup look like here?
## Diagram
How the browser decides what to send and what scripts may read:

```mermaid
flowchart TD
  F["fetch to another origin"] --> S{"Simple request? GET, HEAD, POST, safelisted headers, form or text/plain Content-Type"}
  S -->|"Yes"| SEND["Send right away, with an Origin header"]
  S -->|"No: JSON, Authorization, PUT, DELETE"| PF["Preflight OPTIONS, no cookies"]
  PF --> OK{"Allow-Origin, Allow-Methods, Allow-Headers match?"}
  OK -->|"No, or the preflight gets a 401"| BLOCK["The actual request is never sent"]
  OK -->|"Yes"| SEND
  SEND --> R["Server processes it and responds"]
  R --> C{"With credentials: Allow-Origin is a specific origin and Allow-Credentials is true?"}
  C -->|"Yes"| READ["Script can read the response"]
  C -->|"No, for example Allow-Origin is *"| HIDE["Script gets a CORS error, but the server already did the work"]
```

The flow after the fix, for a `PUT` request with a JSON body:

```mermaid
sequenceDiagram
  participant P as app.example.com
  participant B as Browser
  participant A as api.example.com
  P->>B: fetch PUT /items, credentials include, JSON
  B->>A: OPTIONS /items, Origin app.example.com, no cookie
  A-->>B: 204, Allow-Origin app.example.com, Allow-Methods PUT, Allow-Credentials true, Vary Origin
  B->>A: PUT /items with cookie
  A-->>B: 200, Allow-Origin app.example.com, Allow-Credentials true, Vary Origin
  B-->>P: Readable response
```
## How to approach it
**1. Measure.** Open the DevTools Network tab, filter for failed requests, and check whether each write request is preceded by an `OPTIONS` request and what its status is; the console usually names the missing or wrong header, and this is an experience-based approach {e9}. Reproduce the preflight outside the browser with `curl -i -X OPTIONS -H "Origin: https://app.example.com" -H "Access-Control-Request-Method: PUT" https://api.example.com/items` to see what the server returns without a cookie. The `Access-Control-Request-Method` header tells the server which method the actual request will use {e1}.

**2. Narrow it down.** There are two separate bugs.

- **The preflight is blocked by the auth middleware.** `Content-Type: application/json` is not one of the three types a [[Simple request]] may use (`application/x-www-form-urlencoded`, `multipart/form-data`, `text/plain`), so the browser sends a [[Preflight]] first {e1}. The browser only sends the actual request after the server approves the preflight {e1}. A preflight never includes credentials {e1}. The auth middleware runs before CORS, so it answers the preflight with a 401, and the actual request is never sent.
- **A wildcard combined with credentials.** If a request carries a cookie and the response has `Access-Control-Allow-Origin: *`, the browser blocks the script from reading the response and reports a CORS error in the console {e1}. A `Set-Cookie` in such a response does not set a cookie either {e1}. A simple `GET` request has no preflight, so the server **has already received and processed** it, and the browser only hides the response from the script {e1}.

**3. Fix it.**

- Put the CORS middleware **before** the auth middleware and answer `OPTIONS` without requiring login, because a preflight carries no credentials {e1}.
- Compare `Origin` against a **fixed allowlist**, matching the whole string exactly, and only then echo back that origin. With credentials, the server must return a specific origin instead of `*`, and `Access-Control-Allow-Methods` and `Access-Control-Allow-Headers` must also be explicit lists instead of `*` {e1}. The preflight response must include `Access-Control-Allow-Credentials: true` for the actual request to be sent with credentials {e1}.
- Add `Vary: Origin` whenever the `Access-Control-Allow-Origin` value depends on the request's origin {e2}.
- Set `Access-Control-Max-Age` so the browser caches the preflight result; the default is only 5 seconds {e4}.

```js
const ALLOWED = new Set(['https://app.example.com', 'https://admin.example.com']);

function cors(req, res, next) {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  if (origin && ALLOWED.has(origin)) {            // exact match, no regex
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
    res.setHeader('Access-Control-Max-Age', '600');
    return res.end();                              // preflight needs no login
  }
  next();
}
// app.use(cors); app.use(auth);  CORS comes before auth
```

**4. Verify.** Rerun the preflight `curl` with `Origin: https://app.example.com`: it must return `Access-Control-Allow-Origin` with exactly that origin, `Access-Control-Allow-Credentials: true` and `Vary: Origin`. Rerun it with `Origin: https://evil.example` and with `Origin: null`: the response must not contain `Access-Control-Allow-Origin`. Call `curl -H "Origin: https://app.example.com.evil.example"` to make sure the allowlist does not match on a prefix, because prefix or suffix matching is a common misconfiguration {e6}. Finally, reopen the SPA in the browser and confirm the console has no more CORS errors.
## Trap: the obvious fix that is wrong
**Echoing back any `Origin` with `Allow-Credentials: true`.** PortSwigger states it plainly: an application that reflects arbitrary origins in `Access-Control-Allow-Origin` lets absolutely any domain access its resources, and reflecting origins without validation is readily exploitable {e6}. Concretely, a malicious page calls `fetch` on the API with `credentials: 'include'`, the browser attaches the victim's cookie if the cookie policy allows it, and the server echoes the malicious page's origin, so the browser lets it read private data {e1} {e6}. The CORS errors disappear because the protection itself has been switched off.

**Allowing `null` "so local dev works".** The `Access-Control-Allow-Origin` reference says to avoid the `null` value, because any origin can create a document with a `null` origin {e2}. `Origin` is `null` in an iframe with `sandbox` but without `allow-same-origin`, in documents generated from a `data:` URL, and on cross-origin redirects {e3}.

**Switching `Content-Type` to `text/plain` to dodge the preflight.** Technically the preflight goes away, because `text/plain` is an allowed type for a simple request {e1}. But that also drops a layer of [[CSRF]] defense: OWASP relies on exactly the fact that a custom header forces a preflight to protect APIs against CSRF {e7}.
## Trade-offs
- **A fixed allowlist or every subdomain.** A fixed allowlist is the safest but needs a config change for every new frontend. Allowing every subdomain with a regex is more convenient, but it includes subdomains that do not exist yet, and one mistake in the regex grants access to unintended domains {e6}.
- **Long or short Max-Age.** A long Max-Age means fewer preflights, but browsers have their own caps: Firefox 24 hours, Chromium from version 76 2 hours {e4}. The cost is that browsers that already cached a preflight pick up a CORS policy change late; this is an inference from the caching mechanism, not measured {e9}.
- **Dropping CORS by going same-origin.** Serving the API from the same origin through a reverse proxy or a BFF removes CORS and preflights, at the cost of one more network hop and one more component to run; this is an experience-based observation {e9}.
- **CORS does not replace server-side authorization.** CORS only defines browser behaviour and is never a replacement for server-side protection of sensitive data {e6}. The server still has to authenticate and authorize every request.
## Follow-up questions
- **With CORS configured correctly, are you protected against CSRF?** Not directly. An HTML form can submit simple requests to any origin, and the server does not have to approve anything that looks like a form submission through a preflight {e1}. CORS only stops scripts from reading the response. But if the API requires a custom header, a browser request has to go through a preflight, and OWASP uses exactly that as a CSRF defense for APIs {e7}.
- **Why is `Vary: Origin` mandatory?** When `Access-Control-Allow-Origin` depends on the request's origin, `Vary: Origin` tells caches that responses differ by the `Origin` header {e2}. Without it, a CDN could serve a response carrying one origin's `Allow-Origin` to a different origin; this is an inference from how caches work {e9}.
- **The server returns every header correctly, yet the cookie is still not sent: why?** Cookies in CORS requests are subject to the browser's third-party cookie policies, so they may not be sent even when the server allows it with `Access-Control-Allow-Credentials` {e1}. Here `app` and `api` share the site `example.com`, so the thing to check is the cookie's `SameSite` and `Domain` attributes {e1}.
- **The client reads `X-Total-Count` as `null` even though it shows in the Network tab?** By default scripts can only read the CORS-safelisted response headers; any other header must be listed in `Access-Control-Expose-Headers` {e5}. For requests with credentials, `*` in that header is not a wildcard but a header literally named `*` {e5}.
- **What if the API redirects with a 301 from `/items` to `/items/`?** Not all browsers support following redirects after a preflighted request, and some report an error {e1}. Call the final URL directly.
## 60-second model answer
There are two separate bugs. A JSON request is not a simple request, so the browser sends an OPTIONS preflight first, which never carries cookies {e1}. The auth middleware runs first and answers it with a 401, so the real request is never sent. GET requests do reach the server, but the response uses a wildcard Allow-Origin while the request carries credentials, so the browser blocks the script from reading it {e1}. I measure it with the Network tab and a curl OPTIONS call without a cookie. The fix is to put CORS before auth, compare Origin against an exact-match allowlist, and echo only that origin with Allow-Credentials and Vary Origin {e1} {e2}. I never echo back any Origin, because then every site can read the user's data {e6}. To drop preflights entirely, serve the API from the same origin through a proxy, at the cost of an extra hop {e9}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS
  ghi-chu: "Hướng dẫn CORS của MDN: điều kiện simple request (chỉ ba Content-Type application/x-www-form-urlencoded, multipart/form-data, text/plain); form HTML gửi được simple request tới mọi origin nên server không cần chấp thuận qua preflight; preflight OPTIONS kèm Access-Control-Request-Method, gửi request thật sau khi server chấp thuận; \"CORS-preflight requests must never include credentials\"; khi có credential server không được dùng * cho Allow-Origin, Allow-Headers, Allow-Methods, Expose-Headers; có cookie mà Allow-Origin là * thì trình duyệt chặn đọc response và Set-Cookie không đặt được cookie; cookie trong request CORS chịu chính sách cookie bên thứ ba; \"Not all browsers currently support following redirects after a preflighted request\"."
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Allow-Origin
  ghi-chu: "Trang header Access-Control-Allow-Origin: \"The value null should not be used\" vì tài liệu từ scheme data:, file: và tài liệu sandbox có origin null, \"any origin can create a hostile document with a null origin\"; khi trả origin cụ thể thì response nên có Vary: Origin."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Origin
  ghi-chu: Trang header Origin liệt kê các trường hợp giá trị là null, gồm tài liệu sinh từ URL data, redirect khác origin, iframe có sandbox không có allow-same-origin.
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Max-Age
  ghi-chu: "Trang Access-Control-Max-Age: \"Firefox caps this at 24 hours (86400 seconds)\", \"Chromium (starting in v76) caps at 2 hours (7200 seconds)\", \"The default value is 5 seconds\"."
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Expose-Headers
  ghi-chu: "Trang Access-Control-Expose-Headers: \"Only the CORS-safelisted response headers are exposed by default\"; với request có credential, * \"is treated as the literal header name *\"."
- id: e6
  loai: nguon
  url: https://portswigger.net/web-security/cors
  ghi-chu: "PortSwigger Web Security Academy về CORS: ứng dụng phản chiếu mọi origin thì \"absolutely any domain can access resources\"; \"dynamically reflecting origins from cross-origin requests without validation is readily exploitable\"; allowlist so tiền tố, hậu tố hay regex dễ cấp quyền cho domain ngoài ý muốn, kể cả subdomain chưa tồn tại; \"CORS is not a substitute for server-side security policies\"."
- id: e7
  loai: nguon
  url: https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
  ghi-chu: "OWASP CSRF Cheat Sheet, mục Employing Custom Request Headers for AJAX/API: \"This defense relies on the CORS preflight mechanism\", \"All modern browsers designate requests with custom headers as\" cần preflight."
- id: e9
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và suy luận chưa đo (cách đọc tab Network và console khi gỡ lỗi CORS, CDN thiếu Vary Origin có thể trả nhầm response, thay đổi chính sách chậm có hiệu lực khi Max-Age dài, chi phí của proxy cùng origin).
:::
