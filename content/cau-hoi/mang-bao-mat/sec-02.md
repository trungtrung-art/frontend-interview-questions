---
id: sec-02
mang: mang-bao-mat
tang: sau
tags: [oauth, oidc, pkce, bff, refresh-token-rotation]
lien-quan: [web-07]
cap-nhat: 2026-12-14
---

:::vi
# SPA còn dùng implicit grant và cất access token trong localStorage: chuyển sang PKCE hay BFF, và refresh token rotation có đủ không
## Tình huống
Đề bài: một SPA nghiệp vụ đăng nhập bằng OAuth theo [[Implicit grant]]: máy chủ ủy quyền trả access token thẳng trong fragment của URL callback (`#access_token=...`), SPA đọc ra rồi cất vào `localStorage`. Đội bảo mật yêu cầu chuyển sang cách làm theo chuẩn hiện hành.

Team đưa ra hai đề xuất. Một là đổi sang authorization code + [[PKCE]] ngay trong trình duyệt, cất refresh token trong `localStorage` để giữ phiên qua reload, và bật [[Refresh token rotation]] "là đủ an toàn". Hai là dựng một [[BFF]] trên server SSR sẵn có. Ứng dụng có server Node render trang và xử lý dữ liệu cá nhân của khách hàng.
## Câu hỏi
Vì sao phải bỏ implicit grant, PKCE chặn được gì, và với ứng dụng này bạn chọn client OAuth chạy trong trình duyệt hay BFF? Refresh token rotation có đủ khi đã có XSS không?
## Sơ đồ
Authorization code + PKCE qua BFF, trình duyệt không bao giờ thấy token:

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant F as BFF cùng site
  participant AS as Máy chủ ủy quyền
  participant API as Resource server
  B->>F: GET /login
  F->>F: sinh state, nonce, code_verifier
  F-->>B: 302 tới AS kèm code_challenge S256, state, redirect_uri chính xác
  B->>AS: đăng nhập, đồng ý
  AS-->>B: 302 về /callback kèm code và state
  B->>F: GET /callback
  F->>F: so state với phiên
  F->>AS: đổi code bằng code_verifier và client secret
  AS-->>F: access token, refresh token, id_token
  F->>F: kiểm id_token và nonce, lưu token phía server
  F-->>B: Set-Cookie __Host-Http-session HttpOnly Secure SameSite Strict
  B->>F: GET /api/orders kèm cookie và header chống CSRF
  F->>API: Authorization Bearer access token
  API-->>F: dữ liệu
  F-->>B: dữ liệu, không có token
```

Refresh token rotation phát hiện token cũ bị dùng lại:

```mermaid
stateDiagram-v2
  [*] --> RT1: đăng nhập, cấp RT1
  RT1 --> RT2: client dùng RT1, AS cấp RT2, RT1 hết hiệu lực
  RT2 --> RT3: client dùng RT2
  RT2 --> ThuHoi: RT1 bị dùng lại
  RT3 --> ThuHoi: một token đã vô hiệu bị dùng lại
  ThuHoi --> [*]: AS thu hồi refresh token đang hiệu lực, bắt đăng nhập lại
```
## Cách xử lý
Đi theo trình tự làm rõ yêu cầu, phương án, quyết định, kiểm chứng.

**1. Làm rõ hiện trạng.** Tìm `response_type=token` trong code và cấu hình client ở máy chủ ủy quyền, mở DevTools xem URL callback và tab Application xem token nằm ở đâu. RFC 9700 nói implicit grant (response type `token`) và các response type trả access token ngay trong authorization response dễ bị lộ và bị phát lại access token {e1}. Vì vậy client không nên dùng implicit grant, trừ khi chặn được việc tiêm access token và các đường rò kể trên {e1}.

**2. Phương án A: authorization code + PKCE ngay trong trình duyệt.** SPA là public client, và RFC 9700 bắt public client phải dùng PKCE {e1}. Client sinh `code_verifier` ngẫu nhiên dài từ 43 đến 128 ký tự, gửi `code_challenge = BASE64URL-ENCODE(SHA256(ASCII(code_verifier)))` lúc xin code, rồi gửi `code_verifier` lúc đổi code lấy token {e3}. Kẻ chặn được authorization code mà không có `code_verifier` thì không đổi được ra access token {e3}. Dùng phương thức `S256`, vì RFC 9700 nói client nên dùng phương thức không để lộ verifier trong request ủy quyền và hiện `S256` là phương thức duy nhất như vậy {e1}. Máy chủ ủy quyền phải so `redirect_uri` với URI đã đăng ký bằng khớp chuỗi chính xác {e1}. Refresh token của public client phải được gắn với người gửi (sender-constrained) hoặc xoay vòng {e1}.

**3. Phương án B: BFF.** RFC 10017 mô tả ba kiến trúc cho ứng dụng trên trình duyệt, và kiến trúc BFF được "khuyến nghị mạnh" cho ứng dụng nghiệp vụ, ứng dụng nhạy cảm và ứng dụng xử lý dữ liệu cá nhân {e2}. BFF là [[Confidential client]]: token chỉ nằm ở BFF nên trình duyệt không còn token nào để lấy trộm, và kẻ tấn công không tự chạy được một luồng OAuth mới trong trình duyệt để lấy token {e2}. Cookie của BFF phải có `Secure` và `HttpOnly`, nên có `SameSite=Strict`, và nên có tiền tố cho thấy cookie được đặt qua HTTP như `__Host-Http-` {e2}. BFF phải có cơ chế chống [[CSRF]] đúng cách, vì trình duyệt tự gửi cookie {e2}.

**4. Quyết định.** Ứng dụng này là ứng dụng nghiệp vụ xử lý dữ liệu cá nhân và đã có server Node, nên chọn BFF, đúng nhóm mà RFC 10017 khuyến nghị mạnh {e2}. Có thể làm theo hai bước: bước 1 đổi implicit sang code + PKCE `S256` bằng một thư viện OIDC có sẵn để gỡ token khỏi URL ngay; bước 2 chuyển việc đổi code và giữ token sang BFF. Chia hai bước và dùng thư viện có sẵn là nhận định kinh nghiệm {e5}. Ở BFF, kiểm `id_token` theo OIDC: `aud` phải chứa `client_id`, thời điểm hiện tại phải trước `exp`, và `nonce` phải đúng giá trị đã gửi {e4}.

**5. Kiểm chứng.** URL callback chỉ còn `code` và `state`, không còn `access_token`. Dùng lại một `code` lần thứ hai phải bị từ chối. Sau bước 2, tab Application không còn token nào trong `localStorage`, `sessionStorage` hay IndexedDB, và `document.cookie` không đọc được cookie phiên vì nó là `HttpOnly`. Một request tới BFF từ origin khác mà không có header chống CSRF phải bị từ chối.
## Bẫy: cách sửa hiển nhiên mà sai
**"Có rotation rồi thì cất refresh token ở `localStorage` cũng được."** Rotation phát hiện được khi một refresh token đã bị vô hiệu bị dùng lại: máy chủ không biết bên nào là kẻ trộm, nhưng sẽ thu hồi refresh token đang hiệu lực {e1}. Nhưng RFC 10017 nói rotation không đủ để chặn lạm dụng refresh token, vì kẻ tấn công dễ làm cho ứng dụng không dùng tới refresh token mới nhất, ví dụ xóa token của ứng dụng sau khi lấy, hoặc chờ người dùng đóng ứng dụng {e2}. Khi đó không có lần dùng lại nào để máy chủ phát hiện. `localStorage` lại là vùng lưu trữ mà JavaScript độc dễ truy cập hơn các vùng lưu cô lập như Web Worker {e2}.

**"Cất token chỗ khác là hết lo XSS."** Kể cả cơ chế lưu token cô lập hoàn toàn khỏi kẻ tấn công cũng không chặn được việc kẻ tấn công chạy một luồng mới để lấy bộ token mới {e2}. Cụ thể, script độc chèn một iframe ẩn chạy một Authorization Code flow im lặng, dùng lại phiên đăng nhập sẵn có của người dùng ở máy chủ ủy quyền, và nhận về một access token mới, độc lập {e2}. Đó là lý do chỉ BFF, nơi việc đổi code cần thông tin của confidential client, mới chặn được kiểu tấn công này {e2}.
## Đánh đổi
- **BFF cũng không chống được XSS.** Script độc vẫn chạy trong origin của ứng dụng nên vẫn gửi request tới BFF ngay từ trình duyệt của nạn nhân {e2}. Kiểu tấn công này cũng có với ứng dụng server dùng cookie `HttpOnly`, và được coi là không chặn được bằng biện pháp ở tầng ứng dụng {e2}. BFF thu hẹp thiệt hại: không có token để mang đi dùng ở nơi khác {e2}.
- **BFF tốn hạ tầng.** Thêm một server phải vận hành, mọi API call đi thêm một chặng, và BFF thành điểm phải scale; đây là nhận định kinh nghiệm {e5}.
- **Khi nào client trong trình duyệt là chấp nhận được.** Khi không có server nào để làm BFF và dữ liệu ít nhạy cảm. Lúc đó RFC 10017 yêu cầu máy chủ ủy quyền phải xoay vòng hoặc gắn refresh token với người gửi, và phải đặt thời hạn tối đa hoặc cho hết hạn khi lâu không dùng {e2}. Có thể thêm DPoP với khóa riêng không xuất ra được lưu trong IndexedDB, giúp chặn việc mang token đi nơi khác, nhưng vẫn không chặn được kẻ tấn công chạy luồng mới {e2}.
## Câu đào sâu
- **Đã có `state` rồi, sao còn cần PKCE?** `state` gắn phản hồi ở callback với phiên đã khởi tạo; PKCE chặn việc dùng authorization code bị chặn, vì không có `code_verifier` thì không đổi được ra token {e3}. RFC 9700 bắt buộc PKCE cho public client và khuyến nghị cả cho confidential client {e1}. Như vậy BFF vẫn nên dùng PKCE {e1}.
- **`nonce` trong OIDC để làm gì, và khác `state` ở đâu?** `nonce` gắn phiên của client với `id_token` và giảm tấn công phát lại; client phải kiểm `nonce` trong `id_token` đúng giá trị đã gửi {e4}. `state` nằm ở tầng OAuth, đi qua redirect; `nonce` nằm bên trong `id_token` đã ký {e4}.
- **Hai tab cùng refresh một lúc với rotation thì sao?** Tab thứ hai gửi refresh token mà tab thứ nhất vừa làm vô hiệu, máy chủ coi đó là dùng lại và thu hồi refresh token đang hiệu lực, người dùng bị đăng xuất {e1}. Phía SPA phải phối hợp để chỉ một tab refresh tại một thời điểm; câu web-07 bàn cách làm bằng Web Locks. Với BFF, việc refresh nằm ở server nên không còn cuộc đua giữa các tab trình duyệt; nhưng hai request đồng thời tới BFF vẫn có thể đua nhau refresh, nên BFF cũng cần khóa theo phiên, đây là nhận định kinh nghiệm {e5}.
- **"Silent renew" bằng iframe ẩn có còn dùng được không?** Nó dựa vào cookie phiên của máy chủ ủy quyền trong iframe khác site, nên dễ gãy khi trình duyệt chặn cookie bên thứ ba; đây là nhận định kinh nghiệm {e5}. RFC 10017 ghi rằng vì tác động của việc chặn cookie bên thứ ba, refresh token đã trở nên hấp dẫn hơn nhiều {e2}.
- **Gửi `id_token` làm Bearer cho API được không?** Không nên. `id_token` dành cho client, với `aud` chứa `client_id` của client {e4}. API phải nhận access token được cấp cho nó.
## Trả lời mẫu 60 giây
Implicit grant đặt access token trong URL, dễ bị lộ và bị phát lại, nên RFC 9700 nói không nên dùng nó {e1}. Bước đầu tôi đổi sang authorization code với PKCE S256, vì kẻ chặn được code mà không có verifier thì không đổi được ra token {e3}. Nhưng đây là ứng dụng nghiệp vụ xử lý dữ liệu cá nhân và đã có server, nên đích cuối là BFF, kiến trúc RFC 10017 khuyến nghị mạnh {e2}. BFF là confidential client, giữ token ở server, trình duyệt chỉ có cookie HttpOnly, Secure, SameSite Strict, và phải chống CSRF {e2}. Tôi không tin rotation là đủ: kẻ có XSS có thể giữ refresh token mới nhất, hoặc chạy một luồng mới trong iframe ẩn để lấy token mới {e2}. BFF cũng không chặn được XSS gửi request qua nó, nhưng token không bị mang đi; đổi lại là thêm một server và một chặng mạng {e2} {e5}.
:::

:::en
# An SPA still uses the implicit grant and keeps its access token in localStorage: move to PKCE or a BFF, and is refresh token rotation enough
## Scenario
The setup: a business SPA signs in with OAuth using the [[Implicit grant]]: the authorization server returns the access token directly in the callback URL fragment (`#access_token=...`), and the SPA reads it and stores it in `localStorage`. The security team asks for a move to current best practice.

The team has two proposals. One is to switch to authorization code + [[PKCE]] right in the browser, keep the refresh token in `localStorage` so the session survives reloads, and turn on [[Refresh token rotation]] as "safe enough". The other is to build a [[BFF]] on the existing SSR server. The app has a Node server that renders pages, and it handles customers' personal data.
## Question
Why must the implicit grant go, what does PKCE protect against, and for this app do you choose an OAuth client running in the browser or a BFF? Is refresh token rotation enough once there is an XSS?
## Diagram
Authorization code + PKCE through a BFF; the browser never sees a token:

```mermaid
sequenceDiagram
  participant B as Browser
  participant F as Same-site BFF
  participant AS as Authorization server
  participant API as Resource server
  B->>F: GET /login
  F->>F: generate state, nonce, code_verifier
  F-->>B: 302 to AS with code_challenge S256, state, exact redirect_uri
  B->>AS: sign in, consent
  AS-->>B: 302 back to /callback with code and state
  B->>F: GET /callback
  F->>F: compare state with the session
  F->>AS: exchange code with code_verifier and client secret
  AS-->>F: access token, refresh token, id_token
  F->>F: validate id_token and nonce, store tokens server-side
  F-->>B: Set-Cookie __Host-Http-session HttpOnly Secure SameSite Strict
  B->>F: GET /api/orders with cookie and anti-CSRF header
  F->>API: Authorization Bearer access token
  API-->>F: data
  F-->>B: data, no token
```

Refresh token rotation detects reuse of an old token:

```mermaid
stateDiagram-v2
  [*] --> RT1: sign in, issue RT1
  RT1 --> RT2: client uses RT1, AS issues RT2, RT1 is invalidated
  RT2 --> RT3: client uses RT2
  RT2 --> Revoked: RT1 is used again
  RT3 --> Revoked: an invalidated token is used again
  Revoked --> [*]: AS revokes the active refresh token, user must sign in again
```
## How to approach it
Follow the order: clarify the requirements, options, decision, verification.

**1. Clarify the current state.** Search for `response_type=token` in the code and in the client configuration on the authorization server, open DevTools to look at the callback URL, and check the Application tab for where the token is stored. RFC 9700 says the implicit grant (response type `token`) and other response types that issue access tokens in the authorization response are vulnerable to access token leakage and access token replay {e1}. So clients should not use the implicit grant, unless access token injection is prevented and those leakage vectors are mitigated {e1}.

**2. Option A: authorization code + PKCE in the browser.** The SPA is a public client, and RFC 9700 requires public clients to use PKCE {e1}. The client generates a random `code_verifier` of 43 to 128 characters, sends `code_challenge = BASE64URL-ENCODE(SHA256(ASCII(code_verifier)))` when requesting the code, then sends the `code_verifier` when exchanging the code for tokens {e3}. An attacker who intercepts the authorization code but lacks the `code_verifier` cannot redeem it for an access token {e3}. Use the `S256` method, because RFC 9700 says clients should use a method that does not expose the verifier in the authorization request, and `S256` is currently the only such method {e1}. The authorization server must compare `redirect_uri` with the registered URI using exact string matching {e1}. Refresh tokens for public clients must be sender-constrained or rotated {e1}.

**3. Option B: a BFF.** RFC 10017 describes three architectures for browser-based apps, and the BFF architecture is "strongly recommended" for business applications, sensitive applications and applications that handle personal data {e2}. The BFF is a [[Confidential client]]: tokens live only in the BFF, so the browser has no tokens to steal, and an attacker cannot run a new OAuth flow in the browser to obtain tokens {e2}. The BFF's cookies must have `Secure` and `HttpOnly`, should have `SameSite=Strict`, and should use a prefix showing the cookie was set over HTTP, such as `__Host-Http-` {e2}. The BFF must implement a proper [[CSRF]] defense, because the browser sends cookies automatically {e2}.

**4. Decide.** This is a business app handling personal data and it already has a Node server, so choose the BFF, exactly the case RFC 10017 strongly recommends it for {e2}. It can be done in two steps: step 1 replaces implicit with code + PKCE `S256` using an existing OIDC library, which gets tokens out of the URL right away; step 2 moves the code exchange and token storage to the BFF. Splitting it into two steps and using an existing library is an experience-based recommendation {e5}. In the BFF, validate the `id_token` per OIDC: `aud` must contain the `client_id`, the current time must be before `exp`, and `nonce` must match the value that was sent {e4}.

**5. Verify.** The callback URL contains only `code` and `state`, no `access_token`. Reusing a `code` a second time must be rejected. After step 2, the Application tab shows no tokens in `localStorage`, `sessionStorage` or IndexedDB, and `document.cookie` cannot read the session cookie because it is `HttpOnly`. A request to the BFF from another origin without the anti-CSRF header must be rejected.
## Trap: the obvious fix that is wrong
**"With rotation on, keeping the refresh token in `localStorage` is fine."** Rotation detects when an invalidated refresh token is used again: the server cannot tell which party is the thief, but it revokes the active refresh token {e1}. But RFC 10017 says rotation is not sufficient to prevent abuse of a refresh token, because an attacker can easily make sure the application never uses the latest refresh token, for example by clearing the app's tokens after stealing them, or waiting until the user closes the app {e2}. Then there is no reuse for the server to detect. And `localStorage` is a storage area that malicious JavaScript can reach more easily than isolated areas such as a Web Worker {e2}.

**"Store the token somewhere else and XSS stops mattering."** Even a token storage mechanism that completely isolates tokens from the attacker does not stop the attacker from running a new flow to obtain a fresh set of tokens {e2}. Concretely, malicious script injects a hidden iframe that runs a silent Authorization Code flow, reuses the user's existing session at the authorization server, and receives a new, independent access token {e2}. That is why only a BFF, where exchanging the code requires the confidential client's credentials, blocks this attack {e2}.
## Trade-offs
- **A BFF does not stop XSS either.** Malicious script still runs in the app's origin, so it can still send requests to the BFF from the victim's own browser {e2}. The same attack exists for server-side apps using `HttpOnly` cookies, and it is commonly accepted that application-level measures cannot stop it {e2}. A BFF limits the damage: there is no token to carry off and use elsewhere {e2}.
- **A BFF costs infrastructure.** One more server to run, one more hop for every API call, and the BFF becomes something you have to scale; this is an experience-based observation {e5}.
- **When a browser-based client is acceptable.** When there is no server to act as a BFF and the data is not very sensitive. In that case RFC 10017 requires the authorization server to rotate or sender-constrain refresh tokens, and to set a maximum lifetime or expire them after a period of non-use {e2}. You can add DPoP with a non-extractable private key stored in IndexedDB, which stops tokens from being exfiltrated and used elsewhere, but it still does not stop the attacker from running a new flow {e2}.
## Follow-up questions
- **You already have `state`, so why PKCE?** `state` ties the callback response to the session that started the flow; PKCE stops misuse of an intercepted authorization code, because without the `code_verifier` it cannot be redeemed for a token {e3}. RFC 9700 requires PKCE for public clients and recommends it for confidential clients too {e1}. So the BFF should still use PKCE {e1}.
- **What is the OIDC `nonce` for, and how is it different from `state`?** `nonce` associates the client session with the `id_token` and mitigates replay attacks; the client must check that the `nonce` in the `id_token` matches the value it sent {e4}. `state` lives at the OAuth layer and travels through the redirect; `nonce` sits inside the signed `id_token` {e4}.
- **What happens when two tabs refresh at the same time with rotation?** The second tab sends the refresh token the first tab just invalidated, the server treats it as reuse and revokes the active refresh token, and the user is signed out {e1}. The SPA must coordinate so only one tab refreshes at a time; question web-07 covers doing that with Web Locks. With a BFF, refreshing happens on the server, so there is no race between browser tabs; but two concurrent requests to the BFF can still race to refresh, so the BFF also needs a per-session lock, which is an experience-based observation {e5}.
- **Does "silent renew" with a hidden iframe still work?** It relies on the authorization server's session cookie inside a cross-site iframe, so it tends to break when the browser blocks third-party cookies; this is an experience-based observation {e5}. RFC 10017 notes that because of third-party cookie blocking, refresh tokens have become significantly more attractive {e2}.
- **Can you send the `id_token` as a Bearer token to the API?** You should not. The `id_token` is meant for the client, with an `aud` containing the client's `client_id` {e4}. The API must receive an access token issued for it.
## 60-second model answer
The implicit grant puts the access token in the URL, where it can leak and be replayed, so RFC 9700 says not to use it {e1}. My first step is authorization code with PKCE S256, because an attacker who intercepts the code without the verifier cannot redeem it {e3}. But this business app handles personal data and already has a server, so the target is a BFF, which RFC 10017 strongly recommends {e2}. The BFF is a confidential client keeping tokens server-side; the browser only holds an HttpOnly, Secure, SameSite Strict cookie, so CSRF defense is required {e2}. I don't trust rotation alone: an attacker with XSS can keep the newest refresh token, or run a new flow in a hidden iframe {e2}. A BFF cannot stop XSS sending requests through it, but tokens never leave the server; the cost is another server and hop {e2} {e5}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://www.rfc-editor.org/rfc/rfc9700.html
  ghi-chu: "RFC 9700 (OAuth 2.0 Security BCP): \"clients SHOULD NOT use the implicit grant (response type token)\" vì dễ lộ và bị phát lại access token; \"Public clients MUST use PKCE\", với confidential client thì RECOMMENDED; \"Currently, S256 is the only such method\" (phương thức không lộ verifier); máy chủ ủy quyền \"MUST utilize exact string matching\" khi so redirect URI; \"Refresh tokens for public clients MUST be sender-constrained or use refresh token rotation\"; mô tả rotation: refresh token cũ bị vô hiệu, khi bị dùng lại thì máy chủ không biết bên nào gửi nhưng thu hồi refresh token đang hiệu lực."
- id: e2
  loai: nguon
  url: https://www.rfc-editor.org/rfc/rfc10017.html
  ghi-chu: "RFC 10017 (OAuth 2.0 for Browser-Based Applications, BCP, tháng 8/2026): BFF \"strongly recommended for business applications, sensitive applications, and applications that handle personal data\"; \"The BFF is a confidential client, which prevents the attacker from running a new flow within the browser\"; BFF MUST Secure và HttpOnly, SHOULD SameSite=Strict, tiền tố __Host-Http-; \"The BFF MUST implement a proper CSRF defense\"; \"Refresh token rotation is not sufficient to prevent abuse of a refresh token\"; iframe ẩn chạy silent Authorization Code flow; lưu trữ cô lập không chặn việc chạy luồng mới; DPoP với CryptoKeyPair non-extractable trong IndexedDB; tấn công gửi request qua trình duyệt nạn nhân \"cannot be stopped or prevented by application-level security measures\"; máy chủ ủy quyền MUST xoay vòng hoặc sender-constrain, MUST đặt thời hạn tối đa hoặc hết hạn khi không dùng; tác động của chặn cookie bên thứ ba làm refresh token hấp dẫn hơn."
- id: e3
  loai: nguon
  url: https://www.rfc-editor.org/rfc/rfc7636.html
  ghi-chu: "RFC 7636 (PKCE): code_verifier dài tối thiểu 43, tối đa 128 ký tự; code_challenge = BASE64URL-ENCODE(SHA256(ASCII(code_verifier))); kẻ chặn authorization code \"is unable to redeem it for an access token\" vì không có code_verifier."
- id: e4
  loai: nguon
  url: https://openid.net/specs/openid-connect-core-1_0.html
  ghi-chu: "OpenID Connect Core 1.0: nonce là \"String value used to associate a Client session with an ID Token, and to mitigate replay attacks\", giá trị nonce trong ID Token phải được kiểm; client MUST kiểm aud chứa client_id; \"The current time MUST be before the time represented by the exp Claim\"."
- id: e5
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm (chia lộ trình hai bước, dùng thư viện OIDC có sẵn thay vì tự viết, chi phí vận hành BFF, BFF cần khóa refresh theo phiên, silent renew bằng iframe gãy khi chặn cookie bên thứ ba), chưa đối chiếu với một nguồn cụ thể.
:::
