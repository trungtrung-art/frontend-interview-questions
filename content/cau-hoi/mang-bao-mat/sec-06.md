---
id: sec-06
mang: mang-bao-mat
tang: sau
tags: [open-redirect, url-parser, returnto, oauth, phishing]
lien-quan: [sec-08]
cap-nhat: 2026-12-14
---

:::vi
# Email lừa đảo dùng link đăng nhập thật có returnTo=//evil-login.example: vá open redirect mà không để lọt biến thể
## Tình huống
Đề bài: trang đăng nhập của `https://app.example.com` nhận tham số `returnTo` để đăng nhập xong thì đưa người dùng về trang họ đang xem. Đội bảo mật nhận báo cáo một chiến dịch email lừa đảo dùng link `https://app.example.com/login?returnTo=//evil-login.example`. Người dùng thấy đúng domain thật, đăng nhập, rồi bị đưa sang một trang giả hỏi lại mật khẩu.

Code hiện tại kiểm `returnTo.startsWith('/')` rồi chuyển hướng. Một bạn đề xuất sửa nhanh: chỉ nhận chuỗi bắt đầu bằng `https://app.example.com` hoặc bằng `/`. Một bạn khác đề xuất parse bằng `new URL()`, so `origin`, rồi chuyển hướng tới `url.pathname + url.search + url.hash`. App cũng dùng đăng nhập OAuth với một nhà cung cấp danh tính.
## Câu hỏi
Vì sao `startsWith('/')` để lọt, hai đề xuất sửa còn hở ở đâu, và bạn sửa thế nào để không còn biến thể nào lọt? Lỗi này nghiêm trọng tới đâu khi app có OAuth?
## Sơ đồ
Cách kiểm đúng: parse như trình duyệt, so origin, rồi chuyển hướng bằng chính URL đã kiểm, không ghép lại chuỗi {e1} {e3}:

```mermaid
flowchart TD
  I["returnTo từ query"] --> P["new URL(raw, origin của app)"]
  P --> E{"Parse lỗi?"}
  E -->|"Có"| H["Về trang chủ"]
  E -->|"Không"| O{"url.origin đúng bằng origin app?"}
  O -->|"Không: //evil.com, app.com.evil.com, user@evil.com, javascript:"| H
  O -->|"Có"| G["Chuyển hướng tới url.href đã kiểm"]
  O -->|"Có, nhưng ghép lại pathname"| B["Bẫy: pathname //evil.com thành URL không scheme"]
```

Vì sao open redirect nặng hơn khi có OAuth: URL chuyển hướng mở có thể bị dùng để đẩy authorization code hay token ra ngoài {e2}:

```mermaid
sequenceDiagram
  participant K as Kẻ tấn công
  participant N as Người dùng
  participant A as app.example.com
  participant X as evil-login.example
  K->>N: Email có link app.example.com/login?returnTo=//evil-login.example
  N->>A: Mở link, thấy domain thật, đăng nhập
  A-->>N: Chuyển hướng theo returnTo không kiểm
  N->>X: Trình duyệt tới evil-login.example
  X-->>N: Trang giả hỏi lại mật khẩu
```
## Cách xử lý
**1. Đo.** Tìm mọi chỗ đọc tham số đích chuyển hướng (`returnTo`, `next`, `redirect`, `continue`) ở cả code client lẫn server, kể cả chỗ gọi `location.href = ...` hay `router.push(...)` với giá trị từ URL. Với mỗi chỗ, chạy cùng một bộ biến thể: `//evil.com`, `/\evil.com`, một ký tự tab trước `//evil.com`, `https://app.example.com.evil.com/`, `https://app.example.com@evil.com/`, `javascript:alert(1)`, `/.//evil.com`, `https://app.example.com//evil.com`. Repro đi kèm chạy đúng 11 payload này qua bốn cách kiểm, và giải chuỗi trả về như trình duyệt giải header `Location` để xem người dùng thật sự tới đâu {e3}.

**2. Khoanh vùng.** `//evil.com` bắt đầu bằng `/` nhưng không phải đường dẫn: nó là một [[Scheme-relative URL]], phần sau `//` là host {e4}. Bộ phân tích URL theo chuẩn WHATWG coi `\` như `/` với scheme đặc biệt như `https`, chỉ ghi nhận đó là lỗi kiểm hợp lệ chứ không từ chối {e4}. Vì vậy `/\evil.com` cũng đi sang host khác {e3}. Trong repro, `startsWith('/')` để lọt 2/11 payload là đúng hai chuỗi đó {e3}.

Đề xuất thứ nhất, so tiền tố `https://app.example.com`, để lọt 4/11 payload: thêm `https://app.example.com.evil.com/` (host thật là `app.example.com.evil.com`) và `https://app.example.com@evil.com/` (phần trước `@` là userinfo, host thật là `evil.com`) {e3}. OWASP nói thẳng không dùng so tiền tố hay hậu tố chuỗi thô, vì userinfo và hostname đánh lừa vượt qua được kiểu kiểm này {e1}.

Đề xuất thứ hai đúng hướng nhưng hở ở bước cuối. Parse và so origin chặn được cả sáu payload trên, nhưng ghép lại `pathname` thì `/.//evil.com` và `https://app.example.com//evil.com` đều cho `pathname` là `//evil.com` {e3}. Chuỗi đó làm `Location` thì trình duyệt lại hiểu là URL không scheme và đi tới `evil.com`, nên đề xuất này vẫn để lọt 2/11 {e3}. OWASP yêu cầu chuyển hướng bằng chính URL đã kiểm, không biến đổi nó sau khi kiểm {e1}.

**3. Sửa.** Theo thứ tự OWASP khuyên {e1}:

- Tốt nhất là không nhận URL: cho client gửi một ID hay tên ngắn, server ánh xạ sang URL đích đầy đủ {e1}. Với `returnTo` sau đăng nhập, có thể lưu đường dẫn vào session phía server lúc chuyển sang trang đăng nhập, thay vì đặt nó trên query; đây là gợi ý thiết kế, chưa đối chiếu với nguồn {e6}.
- Nếu phải nhận URL, parse bằng một bộ phân tích URL tương thích với cách trình duyệt hiểu URL, so scheme, host chuẩn hóa và port với allowlist, từ chối URL có userinfo {e1}. Với đích chỉ là chính app, so `url.origin` với origin của app là đủ cho ba thành phần đó, vì origin gồm scheme, host và port {e3}.
- Chuyển hướng bằng `url.href` đã kiểm. Trong repro, cách này để lọt 0/11 payload, và `/.//evil.com` thành `https://app.example.com//evil.com`, vẫn trong app {e3}.

```js
const APP_ORIGIN = 'https://app.example.com';
function safeReturnTo(raw) {
  try {
    const url = new URL(raw, APP_ORIGIN);     // parse theo chuẩn WHATWG như trình duyệt
    if (url.origin !== APP_ORIGIN) return APP_ORIGIN + '/';
    return url.href;                          // chuyển hướng bằng chính URL đã kiểm, không ghép lại
  } catch {
    return APP_ORIGIN + '/';
  }
}
```

**4. Kiểm lại.** Đưa bộ payload trên vào test đơn vị cho hàm kiểm, và assert theo đích cuối cùng mà trình duyệt sẽ tới, không assert theo chuỗi trả về; repro làm đúng như vậy {e3}. Dùng chung một hàm kiểm cho mọi nơi chuyển hướng, client lẫn server. Khi thêm một tham số đích mới, test phải chạy lại bộ payload này; đây là nhận định kinh nghiệm {e6}.
## Bẫy: cách sửa hiển nhiên mà sai
**So chuỗi thô.** `startsWith('/')`, `startsWith(origin)`, `includes('example.com')` hay một regex host đều so chuỗi thô, trong khi trình duyệt hiểu URL theo chuẩn với userinfo, dấu `\`, ký tự tab và URL không scheme {e1} {e4}. Trình duyệt bỏ mọi ký tự tab và xuống dòng trong URL trước khi parse {e4}. Repro cho thấy hai cách so tiền tố để lọt 2/11 và 4/11 payload {e3}.

**Parse đúng rồi ghép lại chuỗi.** Đây là bẫy tinh vi hơn, vì nó qua được mọi payload hay được nêu trong bài viết. Nhưng `pathname` bắt đầu bằng `//` thì ghép lại thành URL không scheme, và repro cho thấy 2/11 payload vẫn lọt {e3}. Kiểm một giá trị rồi dùng một giá trị khác là cùng loại lỗi; OWASP yêu cầu chuyển hướng bằng chính URL đã kiểm {e1}.

**Coi open redirect là "chỉ chuyển trang".** Một mình nó làm link lừa đảo đáng tin hơn vì domain trong link là domain thật {e1}. Trong OAuth, RFC 9700 cấm client và máy chủ ủy quyền để lộ open redirector, vì nó có thể làm lộ authorization code và access token {e2}.
## Đánh đổi
- **Ánh xạ ID phía server** an toàn nhất nhưng cần bảng đích được duyệt, và phải cẩn thận để người dùng không duyệt qua lần lượt các ID để liệt kê mọi đích {e1}.
- **Chỉ cho về chính origin** đơn giản và đủ cho `returnTo` sau đăng nhập. Nếu cần đi sang đối tác, phải mở rộng thành allowlist theo scheme, host, port đã parse, mỗi mục thêm vào là thêm một đích tin cậy cần quản lý {e1}.
- **Trang trung gian** báo "bạn sắp rời site" và hiện rõ đích là cách OWASP gợi ý cho đích ngoài, đổi lại người dùng mất thêm một cú bấm {e1}.
- Không nên nhận cả URL ngoài chỉ để tiện: mỗi đích ngoài được chấp nhận là một nơi kẻ tấn công có thể mượn uy tín domain của bạn {e1}.
## Câu đào sâu
- **Client đã kiểm `returnTo` rồi, server có cần kiểm lại không?** Có, nếu server là nơi trả `Location`: người tấn công tự dựng URL và gửi thẳng tới server, không đi qua code client. Nguyên tắc là kiểm ở đúng nơi thực hiện chuyển hướng; đây là nhận định kinh nghiệm {e6}. OWASP yêu cầu giá trị nhận vào phải hợp lệ, phù hợp với ứng dụng và được phép với người dùng đó {e1}.
- **Chuyển hướng ở client bằng `location.href = returnTo` thì khác gì?** Nặng hơn: URL `javascript:` dùng được ở mọi nơi là đích điều hướng, kể cả `window.location`, và trình duyệt chạy đoạn script đó {e5}. Tức là open redirect ở client có thể thành XSS. CSP với `script-src` có thể chặn điều hướng `javascript:` {e5}. Hàm kiểm theo origin chặn luôn `javascript:` vì origin của nó không phải origin app {e3}.
- **Payload mã hóa như `/%2F%2Fevil.com` có lọt không?** Với hàm trên thì không: bộ phân tích giữ `%2F` nguyên dạng mã hóa trong đường dẫn, nên kết quả là `https://app.example.com/%2F%2Fevil.com`, vẫn trong app {e3}. Rủi ro nằm ở chỗ có tầng nào giải mã chuỗi lần nữa sau khi kiểm, cũng là lý do không biến đổi URL sau khi kiểm {e1}.
- **Open redirect liên quan gì tới OAuth?** RFC 9700 định nghĩa open redirector là endpoint chuyển trình duyệt tới URI tùy ý lấy từ query, và nêu đúng trường hợp đưa người dùng về URL họ định xem trước khi bị trang đăng nhập cắt ngang {e2}. Máy chủ ủy quyền phải so `redirect_uri` bằng khớp chuỗi chính xác, trừ cổng của redirect URI localhost cho ứng dụng native, và client cùng máy chủ ủy quyền không được để lộ open redirector vì nó có thể làm lộ authorization code và access token {e2}.
- **Trang thanh toán trong iframe nhận lệnh qua `postMessage` thì có cùng loại lỗi không?** Cùng gốc: tin vào nguồn mà không kiểm. Nếu không cần nhận tin từ site khác thì đừng đăng ký listener `message`; có nhận thì luôn kiểm `origin` của người gửi và cú pháp dữ liệu, và khi gửi thì chỉ định `targetOrigin` chính xác, không dùng `*` {e7}.
## Trả lời mẫu 60 giây
Gốc lỗi là so chuỗi thô: //evil.com bắt đầu bằng dấu gạch chéo nhưng là URL không scheme trỏ sang host khác, và trình duyệt còn coi dấu gạch ngược như gạch chéo {e4}. Tôi đo bằng một bộ payload chạy qua mọi chỗ đọc returnTo, và kiểm theo đích cuối mà trình duyệt tới {e3}. So tiền tố origin cũng lọt, vì userinfo và hostname đánh lừa, nên OWASP cấm so tiền tố hay hậu tố {e1}. Cách sửa là parse bằng URL theo origin của app, so origin, rồi chuyển hướng bằng chính url.href đã kiểm; nếu ghép lại pathname thì /.//evil.com vẫn thoát ra ngoài {e3}. Tốt hơn nữa là không nhận URL mà ánh xạ ID phía server {e1}. Với OAuth, lỗi này nặng hơn vì RFC 9700 nói open redirector có thể làm lộ authorization code và token {e2}. Đánh đổi là cần đích ngoài thì phải quản lý allowlist {e1}.
:::

:::en
# A phishing email uses the real login link with returnTo=//evil-login.example: fixing an open redirect without letting variants through
## Scenario
The setup: the login page of `https://app.example.com` takes a `returnTo` parameter so that after login the user goes back to the page they were viewing. The security team gets a report of a phishing campaign using the link `https://app.example.com/login?returnTo=//evil-login.example`. Users see the real domain, log in, and are then sent to a fake page that asks for their password again.

The current code checks `returnTo.startsWith('/')` and then redirects. One teammate proposes a quick fix: only accept strings that start with `https://app.example.com` or with `/`. Another proposes parsing with `new URL()`, comparing `origin`, then redirecting to `url.pathname + url.search + url.hash`. The app also uses OAuth login with an identity provider.
## Question
Why does `startsWith('/')` let the attack through, where are the two proposed fixes still open, and how do you fix it so no variant gets through? How serious is this when the app uses OAuth?
## Diagram
The right check: parse like the browser, compare the origin, then redirect with the validated URL itself instead of rebuilding a string {e1} {e3}:

```mermaid
flowchart TD
  I["returnTo from the query"] --> P["new URL(raw, app origin)"]
  P --> E{"Parse error?"}
  E -->|"Yes"| H["Go to home page"]
  E -->|"No"| O{"url.origin equals app origin?"}
  O -->|"No: //evil.com, app.com.evil.com, user@evil.com, javascript:"| H
  O -->|"Yes"| G["Redirect to the validated url.href"]
  O -->|"Yes, but rebuild from pathname"| B["Trap: pathname //evil.com becomes a scheme-less URL"]
```

Why an open redirect is worse with OAuth: an open redirect URL can be used to push the authorization code or token out {e2}:

```mermaid
sequenceDiagram
  participant K as Attacker
  participant N as User
  participant A as app.example.com
  participant X as evil-login.example
  K->>N: Email with link app.example.com/login?returnTo=//evil-login.example
  N->>A: Opens the link, sees the real domain, logs in
  A-->>N: Redirects to the unvalidated returnTo
  N->>X: Browser goes to evil-login.example
  X-->>N: Fake page asks for the password again
```
## How to approach it
**1. Measure.** Find every place that reads a redirect target parameter (`returnTo`, `next`, `redirect`, `continue`) in both client and server code, including calls like `location.href = ...` or `router.push(...)` with a value from the URL. For each one, run the same set of variants: `//evil.com`, `/\evil.com`, a tab character before `//evil.com`, `https://app.example.com.evil.com/`, `https://app.example.com@evil.com/`, `javascript:alert(1)`, `/.//evil.com`, `https://app.example.com//evil.com`. The accompanying repro runs exactly these 11 payloads through four checks, and resolves each returned string the way a browser resolves a `Location` header to see where the user really ends up {e3}.

**2. Narrow it down.** `//evil.com` starts with `/` but is not a path: it is a [[Scheme-relative URL]], and what follows `//` is the host {e4}. The WHATWG URL parser treats `\` like `/` for special schemes such as `https`, only recording it as a validation error rather than rejecting it {e4}. So `/\evil.com` also goes to another host {e3}. In the repro, `startsWith('/')` lets 2/11 payloads through, exactly those two strings {e3}.

The first proposal, prefix-matching `https://app.example.com`, lets 4/11 payloads through: add `https://app.example.com.evil.com/` (the real host is `app.example.com.evil.com`) and `https://app.example.com@evil.com/` (the part before `@` is userinfo, the real host is `evil.com`) {e3}. OWASP says plainly not to use raw prefix or suffix matching, because userinfo and misleading hostnames bypass such checks {e1}.

The second proposal is on the right track but leaks at the last step. Parsing and comparing the origin blocks all six payloads above, but rebuilding from `pathname` gives `//evil.com` as the `pathname` for both `/.//evil.com` and `https://app.example.com//evil.com` {e3}. Used as a `Location`, that string is again read by the browser as a scheme-less URL and goes to `evil.com`, so this proposal still lets 2/11 through {e3}. OWASP requires redirecting with the validated URL rather than transforming it afterward {e1}.

**3. Fix it.** In the order OWASP recommends {e1}:

- Best is not to accept a URL at all: let the client send an ID or short name that the server maps to a full target URL {e1}. For `returnTo` after login, you can store the path in the server-side session when sending the user to the login page, instead of putting it in the query; this is a design suggestion not checked against a source {e6}.
- If you must accept a URL, parse it with a URL parser compatible with browser URL interpretation, compare scheme, canonical host and port against an allowlist, and reject URLs with userinfo {e1}. When the only allowed target is the app itself, comparing `url.origin` with the app's origin covers those three components, because the origin is scheme, host and port {e3}.
- Redirect with the validated `url.href`. In the repro this lets 0/11 payloads through, and `/.//evil.com` becomes `https://app.example.com//evil.com`, still inside the app {e3}.

```js
const APP_ORIGIN = 'https://app.example.com';
function safeReturnTo(raw) {
  try {
    const url = new URL(raw, APP_ORIGIN);     // WHATWG parsing, same as the browser
    if (url.origin !== APP_ORIGIN) return APP_ORIGIN + '/';
    return url.href;                          // redirect with the validated URL itself, no rebuilding
  } catch {
    return APP_ORIGIN + '/';
  }
}
```

**4. Verify.** Put the payload set into unit tests for the check function, and assert on the final destination the browser will reach, not on the returned string; the repro does exactly that {e3}. Use one shared check function for every redirect, client and server. When someone adds a new target parameter, the tests must run this payload set again; this is an experience-based observation {e6}.
## Trap: the obvious fix that is wrong
**Raw string matching.** `startsWith('/')`, `startsWith(origin)`, `includes('example.com')` or a host regex all compare raw strings, while the browser interprets URLs by the standard, with userinfo, `\`, tab characters and scheme-less URLs {e1} {e4}. The browser removes all tab and newline characters from a URL before parsing it {e4}. The repro shows the two prefix checks letting 2/11 and 4/11 payloads through {e3}.

**Parsing correctly, then rebuilding a string.** This trap is subtler, because it passes every payload commonly listed in write-ups. But a `pathname` that starts with `//` rebuilds into a scheme-less URL, and the repro shows 2/11 payloads still getting through {e3}. Checking one value and then using a different one is the same class of bug; OWASP requires redirecting with the validated URL {e1}.

**Treating an open redirect as "just a page change".** On its own it makes phishing links more convincing because the domain in the link is the real one {e1}. In OAuth, RFC 9700 forbids clients and authorization servers from exposing open redirectors, because they can enable exfiltration of authorization codes and access tokens {e2}.
## Trade-offs
- **Server-side ID mapping** is the safest but needs a table of approved targets, and you must make sure users cannot cycle through IDs to enumerate every target {e1}.
- **Only allowing the app's own origin** is simple and enough for `returnTo` after login. If you need to send users to partners, you have to extend it to an allowlist on parsed scheme, host and port, and every entry you add is another trusted target to manage {e1}.
- **An interstitial page** saying "you are leaving the site" with the destination clearly shown is what OWASP suggests for external targets, at the cost of one more click for the user {e1}.
- Do not accept arbitrary external URLs just for convenience: every accepted external target is a place where an attacker can borrow your domain's trust {e1}.
## Follow-up questions
- **The client already checks `returnTo`, does the server need to check again?** Yes, if the server is the one sending `Location`: an attacker builds the URL and sends it straight to the server without going through client code. The principle is to check where the redirect actually happens; this is an experience-based observation {e6}. OWASP requires the supplied value to be valid, appropriate for the application, and authorized for the user {e1}.
- **What changes when the client redirects with `location.href = returnTo`?** It is worse: `javascript:` URLs can be used anywhere a URL is a navigation target, including `window.location`, and the browser runs that script {e5}. So a client-side open redirect can become XSS. CSP with `script-src` can block `javascript:` navigation {e5}. The origin check blocks `javascript:` too, because its origin is not the app's origin {e3}.
- **Do encoded payloads like `/%2F%2Fevil.com` get through?** Not with the function above: the parser keeps `%2F` encoded in the path, so the result is `https://app.example.com/%2F%2Fevil.com`, still inside the app {e3}. The risk is some layer decoding the string again after the check, which is another reason not to transform the URL after validating it {e1}.
- **How does an open redirect relate to OAuth?** RFC 9700 defines an open redirector as an endpoint that forwards the browser to an arbitrary URI taken from a query parameter, and names exactly the case of sending users back to the URL they intended to visit before a login prompt interrupted them {e2}. Authorization servers must compare `redirect_uri` with exact string matching, except for the port of localhost redirect URIs in native apps, and clients and authorization servers must not expose open redirectors because they can enable exfiltration of authorization codes and access tokens {e2}.
- **A payment page in an iframe takes commands over `postMessage`: is that the same class of bug?** Same root: trusting a source without checking it. If you do not expect messages from other sites, do not add a `message` listener at all; if you do, always verify the sender's `origin` and the syntax of the data, and when sending, specify an exact `targetOrigin`, not `*` {e7}.
## 60-second model answer
The root cause is raw string matching: //evil.com starts with a slash but is a scheme-less URL pointing to another host, and the browser even treats a backslash like a slash {e4}. I measure with a payload set run through every place that reads returnTo, asserting on the final destination the browser reaches {e3}. Prefix-matching the origin also fails because of userinfo and misleading hostnames, which is why OWASP forbids prefix or suffix matching {e1}. The fix is to parse with URL against the app origin, compare the origin, then redirect with the validated url.href itself; rebuilding from pathname still lets /.//evil.com escape {e3}. Better still is not accepting URLs at all and mapping IDs on the server {e1}. With OAuth it is worse, because RFC 9700 says open redirectors can leak authorization codes and tokens {e2}. The trade-off is that external targets mean maintaining an allowlist {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html
  ghi-chu: "OWASP nói domain thật trong link làm lừa đảo đáng tin hơn; cách phòng theo thứ tự: tránh redirect, không nhận URL làm đích, ánh xạ ID phía server (cẩn thận lỗ liệt kê ID), giá trị phải hợp lệ, phù hợp và được phép với người dùng, allowlist theo thành phần URL đã parse, trang trung gian báo rời site. Mục Validating URLs: dùng parser tương thích cách trình duyệt hiểu URL, so scheme, host chuẩn hóa, port; từ chối userinfo; redirect bằng URL đã kiểm, không biến đổi sau đó; không so tiền tố hay hậu tố chuỗi thô."
- id: e2
  loai: nguon
  url: https://www.rfc-editor.org/rfc/rfc9700.html
  ghi-chu: RFC 9700 (OAuth 2.0 Security BCP) định nghĩa open redirector, yêu cầu máy chủ ủy quyền so redirect URI bằng exact string matching (trừ cổng localhost của native app), cấm client và máy chủ ủy quyền để lộ open redirector vì có thể làm lộ authorization code và access token, và nêu ví dụ đưa người dùng về URL họ định xem trước khi bị trang đăng nhập cắt ngang.
- id: e3
  loai: chay
  repro: repro/sec-06/
- id: e4
  loai: nguon
  url: https://url.spec.whatwg.org/
  ghi-chu: "WHATWG URL Standard: scheme-relative URL string bắt đầu bằng //, theo sau là host; lỗi kiểm invalid-reverse-solidus (URL có scheme đặc biệt dùng \\ thay cho /) chỉ là validation error, parser vẫn chạy tiếp; bước parse xóa mọi ASCII tab or newline khỏi input."
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Schemes/javascript
  ghi-chu: "MDN nói URL javascript: dùng được ở mọi nơi là đích điều hướng, kể cả thuộc tính window.location, trình duyệt chạy đoạn script khi điều hướng, và điều hướng javascript có thể bị CSP chặn, nhất là script-src."
- id: e6
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và gợi ý thiết kế (lưu returnTo vào session phía server, kiểm ở nơi thực hiện chuyển hướng, chạy lại bộ payload khi thêm tham số đích mới), chưa đối chiếu với một nguồn cụ thể.
- id: e7
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage
  ghi-chu: MDN mục Security concerns - không mong nhận tin từ site khác thì đừng thêm listener message; có nhận thì luôn kiểm danh tính người gửi bằng origin (và có thể source), rồi vẫn kiểm cú pháp tin nhận được; khi gửi luôn chỉ định target origin chính xác, không dùng *.
:::
