# Ôn phỏng vấn Senior Frontend: Mạng và bảo mật web

> **Cách dùng trang này.** Mỗi mục là một nhóm chủ đề. Đọc theo thứ tự **Cốt lõi → Sơ đồ → Tình huống → Câu hỏi**. Gặp câu hỏi thì tự trả lời thành tiếng trước khi đọc đáp án. Phần "Bẫy và đánh đổi" là chỗ nhà tuyển dụng hay hỏi dồn. Trước buổi phỏng vấn, chỉ cần đọc lại bảng **Ôn nhanh 1 trang** ở cuối.
>
> Mọi khẳng định cụ thể trong trang lấy từ nguồn chính thức (MDN, OWASP Cheat Sheet, RFC của IETF, web.dev, tài liệu chính thức của công cụ) có link ngay tại chỗ, hoặc đã tự chạy lại bằng Node 22.15.1, React 19.3.1, DOMPurify 3.5.0 và Chromium 159 headless qua Playwright (ghi rõ "đã chạy"). Code không ghi "đã chạy" là code minh họa, chưa chạy. Riêng chỗ có dấu 💭 là lời khuyên thiết kế suy ra từ kinh nghiệm, chưa có nguồn trực tiếp: coi là gợi ý để bàn, không phải sự thật đã kiểm.
>
> Trang này không lặp lại phần đã có ở trang khác: thuộc tính cookie (`HttpOnly`, `SameSite`, `Partitioned`, tiền tố `__Host-`) nằm ở [trình duyệt, mục 5](trinh-duyet.md#5-lưu-trữ-phía-client-cookie-web-storage-indexeddb-cache-api-quota); COOP và COEP để bật `SharedArrayBuffer` nằm ở [trình duyệt, mục 7](trinh-duyet.md#7-web-workers-sharedarraybuffer-và-cross-origin-isolation); header cache nằm ở [hiệu năng, mục 8](hieu-nang.md#8-http-caching-cdn-và-bfcache); `crossorigin` và lỗi "Script error." nằm ở [JS runtime, mục 7](js-runtime.md#7-xử-lý-lỗi-unhandled-rejection-lỗi-client-bọc-lỗi).

## Mục lục

0. [Bức tranh tổng quan: một request và các lớp phòng thủ](#0-bức-tranh-tổng-quan-một-request-và-các-lớp-phòng-thủ)
1. [Giao thức: HTTP/1.1, HTTP/2, HTTP/3, TLS và DNS](#1-giao-thức-http11-http2-http3-tls-và-dns)
2. [Same-origin policy và CORS](#2-same-origin-policy-và-cors)
3. [Phiên đăng nhập: cookie session, token và nơi lưu](#3-phiên-đăng-nhập-cookie-session-token-và-nơi-lưu)
4. [OAuth 2.0 và OIDC cho SPA: PKCE, BFF, refresh token rotation](#4-oauth-20-và-oidc-cho-spa-pkce-bff-refresh-token-rotation)
5. [XSS: ba loại, escape theo ngữ cảnh, React và sanitize](#5-xss-ba-loại-escape-theo-ngữ-cảnh-react-và-sanitize)
6. [CSP và Trusted Types](#6-csp-và-trusted-types)
7. [CSRF: SameSite, token và Fetch Metadata](#7-csrf-samesite-token-và-fetch-metadata)
8. [Clickjacking, open redirect và postMessage](#8-clickjacking-open-redirect-và-postmessage)
9. [Prototype pollution](#9-prototype-pollution)
10. [Header bảo mật: HSTS, COOP, CORP, Permissions-Policy, Referrer-Policy](#10-header-bảo-mật-hsts-coop-corp-permissions-policy-referrer-policy)
11. [Chuỗi cung ứng: npm, lockfile, SRI, audit](#11-chuỗi-cung-ứng-npm-lockfile-sri-audit)
12. [Rò rỉ dữ liệu và OWASP Top 10 ở góc frontend](#12-rò-rỉ-dữ-liệu-và-owasp-top-10-ở-góc-frontend)
13. [Ôn nhanh 1 trang](#13-ôn-nhanh-1-trang)
14. [Thuật ngữ Anh–Việt](#14-thuật-ngữ-anhviệt)

---

## 0. Bức tranh tổng quan: một request và các lớp phòng thủ

Câu hỏi bảo mật ở vòng Senior Frontend hiếm khi là "XSS là gì". Người phỏng vấn muốn nghe bạn **đặt từng cơ chế vào đúng lớp**: cái gì do mạng lo (TLS, HSTS), cái gì do trình duyệt cưỡng chế (same-origin policy, CORS, CSP, SameSite), cái gì phải do code của bạn làm (escape, kiểm redirect, không để secret trong bundle), và cái gì **bắt buộc ở server** vì client không bao giờ đáng tin (phân quyền, kiểm CSRF, validate).

Ba ý phải nói được ngay:

- **Trình duyệt bảo vệ người dùng, không bảo vệ server.** CORS chặn trang khác **đọc** response, nhưng request đơn giản vẫn tới server (mục 2). Ai cũng gửi được request bằng `curl`, nên mọi kiểm tra quyền phải nằm ở server.
- **XSS phá mọi lớp khác.** Script lạ chạy trong origin của bạn có cùng quyền với code của bạn: gửi request kèm cookie, đọc token trong bộ nhớ, vượt CSRF token. OWASP viết thẳng: XSS có thể vô hiệu hóa mọi kỹ thuật chống CSRF ([OWASP CSRF Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)). Vì vậy XSS là ưu tiên số một ở frontend.
- **Phòng thủ nhiều lớp (defense in depth).** Mỗi lớp đều có lỗ: escape có thể sót, CSP là lớp dự phòng khi escape hỏng ([MDN XSS](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS)), `HttpOnly` chỉ giảm thiệt hại. Câu trả lời senior luôn gồm "lớp chính" và "lớp dự phòng".

### Một request đi qua những lớp nào

```mermaid
flowchart TD
  U["Người dùng gõ URL hoặc app gọi fetch"] --> DNS["DNS: tên miền ra địa chỉ IP, có thể kèm bản ghi HTTPS"]
  DNS --> HSTS{"Host nằm trong danh sách HSTS?"}
  HSTS -->|"Có"| TLS["Ép dùng https"]
  HSTS -->|"Không"| HTTP["http có thể bị chặn giữa đường"]
  TLS --> CONN["TCP + TLS 1.3, hoặc QUIC cho HTTP/3"]
  CONN --> REQ["Request: cookie theo SameSite, Origin, Sec-Fetch-*"]
  REQ --> SRV["Server: xác thực phiên, kiểm CSRF, phân quyền"]
  SRV --> RES["Response kèm header: CSP, HSTS, CORS, COOP, nosniff"]
  RES --> SOP{"Khác origin?"}
  SOP -->|"Có"| CORS["CORS quyết định script có được đọc response không"]
  SOP -->|"Không"| DOM["Render vào DOM"]
  CORS --> DOM
  DOM --> CSP["CSP và Trusted Types chặn script lạ, sink nguy hiểm"]
```

### Bản đồ tấn công phía client

```mermaid
flowchart LR
  subgraph "Kẻ tấn công chèn được code"
    XSS["XSS: stored, reflected, DOM"]
    PP["Prototype pollution dẫn tới gadget"]
    SC["Chuỗi cung ứng: package npm, CDN"]
  end
  subgraph "Kẻ tấn công lừa trình duyệt"
    CSRF["CSRF: request kèm cookie từ site khác"]
    CJ["Clickjacking: nhúng iframe trong suốt"]
    OR["Open redirect: mượn domain uy tín"]
  end
  subgraph "Rò rỉ"
    SEC["Secret trong bundle"]
    PII["PII trong log, analytics, Referer"]
  end
  XSS --> D1["Escape theo ngữ cảnh, sanitize, CSP, Trusted Types"]
  PP --> D2["Map, Object.create null, validate schema"]
  SC --> D3["Lockfile, npm ci, SRI, audit, trusted publishing"]
  CSRF --> D4["SameSite, CSRF token, Fetch Metadata, kiểm Origin"]
  CJ --> D5["CSP frame-ancestors"]
  OR --> D6["Allowlist sau khi parse URL"]
  SEC --> D7["Secret chỉ ở server hoặc BFF"]
  PII --> D8["Che dữ liệu trước khi gửi, Referrer-Policy"]
```

---

## 1. Giao thức: HTTP/1.1, HTTP/2, HTTP/3, TLS và DNS

### Cốt lõi

**HTTP/1.1** cho phép dùng lại một kết nối TCP cho nhiều request, nhưng trên mỗi kết nối, request sau phải chờ response trước (**head-of-line blocking**, nghẽn đầu hàng). Để đỡ, hầu hết trình duyệt mở tối đa khoảng sáu kết nối TCP cho mỗi origin ([MDN Evolution of HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Evolution_of_HTTP)). Các mẹo thời HTTP/1.1 như gộp file, sprite, domain sharding (chia tài nguyên ra nhiều subdomain) đều sinh ra từ giới hạn này.

**HTTP/2** là giao thức nhị phân, **multiplex** (nhiều request song song trên **một** kết nối) và nén header ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Evolution_of_HTTP)). Nhưng nó vẫn chạy trên **một** kết nối TCP: một gói tin mất thì TCP giữ lại mọi luồng phía sau cho tới khi truyền lại xong. RFC 9114 mô tả đúng hiện tượng này: với HTTP/2 trên TCP, một gói mất hoặc sai thứ tự làm mọi giao dịch đang chạy bị khựng ([RFC 9114 §1.1](https://www.rfc-editor.org/rfc/rfc9114.html)). **Server Push** của HTTP/2 đã bị Chrome tắt mặc định từ Chrome 106; thay thế được khuyên dùng là `103 Early Hints` và `preload` ([developer.chrome.com](https://developer.chrome.com/blog/removing-push)).

**HTTP/3** giữ nguyên ngữ nghĩa HTTP nhưng chạy trên **QUIC** qua UDP. QUIC tự lo mất gói **theo từng luồng**, nên lỗi ở một gói chỉ chặn luồng chứa gói đó ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Evolution_of_HTTP)). QUIC tích hợp bắt tay TLS ngay trong giao thức, có chế độ gửi dữ liệu ngay (0-RTT) khi đã từng kết nối, và dùng **connection ID** để kết nối chuyển được sang đường mạng mới, ví dụ từ Wi-Fi sang 4G ([RFC 9000 §1](https://www.rfc-editor.org/rfc/rfc9000.html)). HTTP/3 thay HPACK bằng QPACK để nén header ([RFC 9114 §2](https://www.rfc-editor.org/rfc/rfc9114.html)). Trình duyệt biết server hỗ trợ HTTP/3 qua header `Alt-Svc` trong một response HTTP/1.1 hoặc HTTP/2 trước đó ([RFC 9114 §3.1](https://www.rfc-editor.org/rfc/rfc9114.html)), hoặc qua bản ghi DNS **HTTPS** có tham số `alpn` chứa `h3`, nhờ vậy biết ngay từ bước DNS mà không phải chờ một kết nối HTTP đầu tiên ([RFC 9460](https://www.rfc-editor.org/rfc/rfc9460.html)).

**TLS 1.3** cho ba tính chất: server luôn được xác thực (client thì tùy chọn), dữ liệu chỉ hai đầu đọc được, và không sửa được mà không bị phát hiện ([RFC 8446 §1](https://www.rfc-editor.org/rfc/rfc8446.html)). Bắt tay đầy đủ tốn một vòng (1-RTT). Chế độ **0-RTT** gửi dữ liệu ngay trong lượt đầu khi nối lại, nhưng dữ liệu đó **không có forward secrecy** và **không được đảm bảo chống phát lại** ([RFC 8446 §2.3](https://www.rfc-editor.org/rfc/rfc8446.html)); QUIC cũng ghi rõ 0-RTT không chống replay ([RFC 9000 §5](https://www.rfc-editor.org/rfc/rfc9000.html)). Hệ quả cho frontend: request đi trong 0-RTT có thể bị gửi lại, nên chỉ hợp với request idempotent như `GET` 💭.

**DNS** biến tên miền thành địa chỉ; nó chạy trước mọi thứ và là lý do `preconnect`, `dns-prefetch` tồn tại ([trình duyệt, mục 3](trinh-duyet.md#3-ưu-tiên-tải-tài-nguyên-preload-prefetch-preconnect-fetchpriority)). Về bảo mật, DNS thường là kênh không an toàn; RFC 9460 dặn chỉ nên tin tín hiệu "nâng lên https" từ bản ghi HTTPS ngang với một redirect 307 qua kênh không mã hóa ([RFC 9460](https://www.rfc-editor.org/rfc/rfc9460.html)). Bảo vệ thật trước tấn công hạ cấp là HSTS (mục 10).

**Cache HTTP** (`Cache-Control`, `ETag`, `Vary`) đã nói ở [hiệu năng, mục 8](hieu-nang.md#8-http-caching-cdn-và-bfcache). Ở góc bảo mật chỉ cần nhớ: response cá nhân hóa phải có `private` (hoặc `no-store` cho dữ liệu nhạy cảm), và response CORS trả origin cụ thể phải có `Vary: Origin` ([MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)).

### Sơ đồ

Nghẽn đầu hàng ở ba thế hệ:

```mermaid
flowchart TD
  subgraph H1["HTTP/1.1"]
    A1["Kết nối 1: req A, chờ res A, rồi req B"]
    A2["Tối đa khoảng 6 kết nối mỗi origin"]
  end
  subgraph H2["HTTP/2"]
    B1["1 kết nối TCP, nhiều stream xen kẽ"]
    B2["Mất 1 gói TCP: mọi stream cùng chờ"]
  end
  subgraph H3["HTTP/3"]
    C1["QUIC trên UDP, mất gói xử lý theo từng stream"]
    C2["Mất 1 gói: chỉ stream chứa gói đó chờ"]
  end
  H1 -->|"multiplex"| H2
  H2 -->|"bỏ TCP, dùng QUIC"| H3
```

Trình duyệt phát hiện HTTP/3:

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant D as DNS
  participant S as Server
  B->>D: tra A, AAAA và bản ghi HTTPS
  D-->>B: HTTPS RR có alpn h3
  B->>S: kết nối QUIC ngay (không cần thử TCP trước)
  Note over B,S: Nếu không có bản ghi HTTPS
  B->>S: lần đầu đi HTTP/2 trên TCP + TLS
  S-->>B: response có Alt-Svc h3
  B->>S: các request sau thử HTTP/3
```

### Tình huống thực chiến

Trang dashboard tải chậm trên mạng di động chập chờn, dù đã gộp bundle và bật nén.

1. **Đo:** DevTools, tab Network, bật cột **Protocol** để xem `http/1.1`, `h2` hay `h3`. Xem waterfall: nhiều request nằm ở pha "Stalled" hoặc "Queueing" trên `http/1.1` là dấu hiệu chạm giới hạn kết nối mỗi origin.
2. **Khoanh vùng:** API ở một origin vẫn chạy HTTP/1.1 sau một proxy cũ; CDN chạy `h2` nhưng chưa quảng bá `h3` (response không có `Alt-Svc`).
3. **Sửa:** bật HTTP/2 cho origin API; bật HTTP/3 ở CDN (thường là một công tắc) và kiểm `Alt-Svc` xuất hiện. Gỡ domain sharding cũ: với HTTP/2 mỗi origin thêm là thêm một lần DNS, TCP, TLS 💭.
4. **Kiểm lại:** cột Protocol hiện `h2`/`h3`; so lại thời gian bằng Lighthouse hoặc dữ liệu field (RUM) chia theo loại mạng, không kết luận từ một lần đo trên máy dev 💭.

### Câu hỏi hay gặp

**Q1. HTTP/2 giải quyết head-of-line blocking chưa?**
Ở tầng HTTP thì có: nhiều stream song song trên một kết nối, không phải chờ response trước. Ở tầng TCP thì chưa: một gói mất làm mọi stream chờ truyền lại. HTTP/3 chuyển sang QUIC, xử lý mất gói theo từng stream nên chỉ stream bị mất gói phải chờ.
- *Hỏi dồn:* "Vậy HTTP/3 luôn nhanh hơn?" → Không có gì "luôn". Lợi rõ nhất trên mạng mất gói và khi đổi mạng (connection migration). Một số mạng chặn UDP thì trình duyệt phải lùi về HTTP/2, nên server phải phục vụ cả hai 💭.

**Q2. Vì sao Server Push bị bỏ, thay bằng gì?**
Chrome 106 tắt mặc định. Chrome khuyên `103 Early Hints` (server chỉ gợi ý, trình duyệt tự quyết có tải không) hoặc `preload` ([developer.chrome.com](https://developer.chrome.com/blog/removing-push)). Một lý do hay được nêu: push có thể đẩy tài nguyên mà trình duyệt đã có trong cache, còn Early Hints để trình duyệt tự quyết 💭.
- *Hỏi dồn:* "Early Hints khác preload trong HTML ở đâu?" → Bài của Chrome ghi preload phải chờ trang được gửi trước, nên chậm hơn Early Hints; Early Hints là response `103` đến trước response chính, nên trình duyệt bắt đầu tải sớm hơn trong lúc server còn đang tạo HTML 💭.

**Q3. 0-RTT nguy hiểm thế nào?**
Dữ liệu 0-RTT không có forward secrecy và không được đảm bảo chống phát lại giữa các kết nối ([RFC 8446 §2.3](https://www.rfc-editor.org/rfc/rfc8446.html)). Kẻ nghe lén có thể gửi lại nguyên gói. Một `POST /transfer` đi trong 0-RTT có thể chạy hai lần.
- *Hỏi dồn:* "Frontend làm được gì?" → Hầu như không điều khiển trực tiếp; server hoặc CDN quyết định nhận 0-RTT cho request nào. Phía app, giữ thao tác đổi dữ liệu có idempotency key là lớp phòng thủ chung 💭.

**Q4. HTTPS chống được gì và không chống được gì?**
Chống nghe lén và sửa dữ liệu trên đường truyền, và xác thực server. Không chống XSS, CSRF, lỗi phân quyền, hay server bị chiếm. Lần đầu truy cập bằng `http://` vẫn có thể bị chặn giữa đường nếu chưa có HSTS (mục 10).

### Bẫy và đánh đổi

- Bẫy: giữ domain sharding và gộp mọi thứ thành một bundle khổng lồ khi đã có HTTP/2. Gộp quá tay làm mất lợi ích cache theo file 💭.
- Bẫy: bật HTTP/3 nhưng quên `Alt-Svc` hoặc bản ghi HTTPS, nên trình duyệt không bao giờ thử `h3`.
- Bẫy: tin 0-RTT là "miễn phí". Nó đổi độ trễ lấy rủi ro phát lại.
- Đánh đổi: HTTP/3 chạy trên UDP, một số tường lửa doanh nghiệp chặn; phải có đường lùi HTTP/2 💭.
- `fetchpriority` và ưu tiên HTTP/2, HTTP/3 chỉ là gợi ý, CDN có thể không tôn trọng ([trình duyệt, mục 3](trinh-duyet.md#3-ưu-tiên-tải-tài-nguyên-preload-prefetch-preconnect-fetchpriority)).

### Đọc sâu

- [MDN: Evolution of HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Evolution_of_HTTP)
- [RFC 9114: HTTP/3](https://www.rfc-editor.org/rfc/rfc9114.html)
- [RFC 8446: TLS 1.3](https://www.rfc-editor.org/rfc/rfc8446.html)

---

## 2. Same-origin policy và CORS

### Cốt lõi

**Origin** gồm scheme, host và port. **Same-origin policy** (chính sách cùng nguồn) mặc định cho phép trang **gửi** request sang origin khác (form, ảnh, script, `fetch`) nhưng **không cho script đọc** response. **CORS** (chia sẻ tài nguyên khác nguồn) là cách server **nới** chính sách đó: server trả header để nói origin nào được đọc response. CORS không phải lớp bảo vệ server; nó bảo vệ dữ liệu của người dùng khỏi bị trang khác đọc trộm.

**Request đơn giản** (simple request) không có preflight. Điều kiện theo [MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS):

- Phương thức `GET`, `HEAD` hoặc `POST`.
- Chỉ đặt tay các header "CORS-safelisted": `Accept`, `Accept-Language`, `Content-Language`, `Content-Type`, `Range` (một khoảng).
- `Content-Type` chỉ là `application/x-www-form-urlencoded`, `multipart/form-data` hoặc `text/plain`.
- Không có listener trên `xhr.upload`, không dùng `ReadableStream`.

Không thỏa thì trình duyệt gửi **preflight** `OPTIONS` trước, kèm `Access-Control-Request-Method` và `Access-Control-Request-Headers`. Server trả `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers`, và có thể `Access-Control-Max-Age` để cache kết quả. Mặc định là 5 giây; Firefox chặn trần 24 giờ, Chromium từ bản 76 chặn trần 2 giờ ([MDN Access-Control-Max-Age](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Max-Age)). Vì vậy `fetch` gửi JSON (`Content-Type: application/json`) hoặc header `Authorization` luôn có preflight.

**Request kèm credential** (cookie, HTTP auth): `fetch` mặc định **không** gửi credential khi khác origin; phải đặt `credentials: "include"`. Khi đó server phải trả `Access-Control-Allow-Credentials: true` và **không được** dùng `*` cho `Access-Control-Allow-Origin`, `-Headers`, `-Methods`, `-Expose-Headers`. Có cookie mà response là `Allow-Origin: *` thì trình duyệt chặn đọc, và `Set-Cookie` trong response đó cũng không được lưu. Cookie trong request CORS còn chịu chính sách cookie bên thứ ba, nên server cho phép mà trình duyệt vẫn có thể không gửi cookie ([MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)).

Repro (đã chạy, Chromium 159, trang ở `localhost`, API ở `127.0.0.1` khác origin, server không trả header CORS nào trừ ca thứ ba):

| Request từ trang | Server nhận gì | Script đọc được? |
|---|---|---|
| `POST` `text/plain` | `POST /simple` **đã tới server** | Không, lỗi CORS |
| `POST` `application/json` | chỉ `OPTIONS /json` (preflight), request thật không được gửi | Không |
| `GET` `credentials: "include"`, server trả `Allow-Origin: *` + `Allow-Credentials: true` | `GET /star`, không có cookie | Không |

Ca thứ ba không mang cookie vì cookie thử nghiệm không khai `SameSite`, và request đi chéo site: đây là hành vi đo được trên Chromium, đừng dựa vào mặc định này ([trình duyệt, mục 5](trinh-duyet.md#5-lưu-trữ-phía-client-cookie-web-storage-indexeddb-cache-api-quota)). Ca đầu là bài học chính: **CORS không chặn request đơn giản tới server**, chỉ chặn script đọc kết quả. Một form `POST` kiểu đó chính là CSRF (mục 7).

### Sơ đồ

```mermaid
flowchart TD
  F["fetch sang origin khác"] --> S{"Request đơn giản? GET, HEAD, POST, header safelisted, Content-Type form hoặc text"}
  S -->|"Có"| SEND["Gửi luôn, kèm header Origin"]
  S -->|"Không: JSON, Authorization, PUT, DELETE"| PF["Preflight OPTIONS"]
  PF --> OK{"Allow-Origin, Allow-Methods, Allow-Headers khớp?"}
  OK -->|"Không"| BLOCK["Không gửi request thật, lỗi CORS"]
  OK -->|"Có"| SEND
  SEND --> R["Server xử lý và trả response"]
  R --> C{"Allow-Origin khớp? Nếu có credential: origin cụ thể và Allow-Credentials true"}
  C -->|"Có"| READ["Script đọc được response"]
  C -->|"Không"| HIDE["Script nhận lỗi, nhưng server đã xử lý xong"]
```

```mermaid
sequenceDiagram
  participant P as app.example.com
  participant B as Trình duyệt
  participant A as api.example.com
  P->>B: fetch PUT /items, credentials include, JSON
  B->>A: OPTIONS /items, Origin app.example.com, Access-Control-Request-Method PUT
  A-->>B: 204, Allow-Origin app.example.com, Allow-Methods PUT, Allow-Credentials true, Max-Age 600
  B->>A: PUT /items kèm cookie
  A-->>B: 200, Allow-Origin app.example.com, Allow-Credentials true, Vary Origin
  B-->>P: Response đọc được
```

### Tình huống thực chiến

Sau khi tách API sang `api.example.com`, đăng nhập vẫn chạy nhưng mọi request lấy dữ liệu báo lỗi CORS; một đồng nghiệp đề xuất "cứ trả lại `Origin` của request cho xong".

1. **Đo:** tab Network, lọc request lỗi. Xem có preflight `OPTIONS` không và status của nó. Console ghi rõ thiếu header nào (ví dụ "wildcard không dùng được khi credentials mode là include").
2. **Khoanh vùng:** preflight trả 401 vì middleware xác thực chạy trước middleware CORS: preflight không bao giờ mang credential ([MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)), nên phải trả lời được khi chưa đăng nhập. Request thật trả `Allow-Origin: *` cùng `credentials: "include"`, nên bị chặn.
3. **Sửa:** cho `OPTIONS` đi qua CORS trước xác thực; so `Origin` với **allowlist cố định** rồi mới trả đúng origin đó; thêm `Allow-Credentials: true` và `Vary: Origin`. Không phản chiếu `Origin` bất kỳ.
4. **Kiểm lại:** gọi từ một origin không nằm trong danh sách phải bị chặn; kiểm bằng `curl -H "Origin: https://evil.example" -i` để thấy response không có `Access-Control-Allow-Origin`.

```js
// Minh họa middleware CORS có allowlist (Express-like)
const ALLOWED = new Set(['https://app.example.com', 'https://admin.example.com']);

function cors(req, res, next) {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');                         // cache riêng theo Origin
  if (origin && ALLOWED.has(origin)) {                      // so khớp chính xác, không regex lỏng
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
    res.setHeader('Access-Control-Max-Age', '600');
    return res.end();                                       // preflight không cần đăng nhập
  }
  next();
}
```

### Câu hỏi hay gặp

**Q1. CORS có chống được CSRF không?**
Không trực tiếp. Request đơn giản (form `POST`, `text/plain`) vẫn tới server, server vẫn xử lý; CORS chỉ chặn đọc response. Repro ở trên cho thấy `POST /simple` đã tới server dù script bị chặn đọc. Nhưng nếu API **bắt buộc** `Content-Type: application/json` hoặc một header tự đặt, request từ site khác sẽ phải qua preflight, và preflight thất bại thì request thật không đi. OWASP dùng đúng ý này: yêu cầu custom header cho API ([OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)).
- *Hỏi dồn:* "Vậy chỉ cần kiểm `Content-Type: application/json` là đủ?" → Đó là một lớp; server phải **từ chối** body JSON gửi với `text/plain`. Vẫn nên có SameSite và kiểm `Origin` hoặc `Sec-Fetch-Site` 💭.

**Q2. Vì sao phản chiếu `Origin` kèm `Allow-Credentials: true` là lỗ hổng?**
Mọi site đều được coi là "được phép": trang độc gọi `fetch(..., {credentials: 'include'})`, trình duyệt gửi cookie của nạn nhân (nếu SameSite cho phép), và trang độc **đọc** được dữ liệu riêng. Allowlist phải so khớp chính xác. Đừng cho phép `null`: `Origin` là `null` trong iframe `sandbox` không có `allow-same-origin`, tài liệu từ `data:`, redirect khác origin… ([MDN Origin](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Origin)), tức kẻ tấn công tự tạo ra được.
- *Hỏi dồn:* "Regex `/example\.com$/` có ổn không?" → Không, `evilexample.com` cũng khớp. Dùng `Set` các origin đầy đủ 💭.

**Q3. Preflight làm chậm, giảm thế nào?**
Đặt `Access-Control-Max-Age` hợp lý (trình duyệt có trần riêng, Chromium 2 giờ). Hoặc bỏ hẳn CORS bằng cách đưa API về **cùng origin** qua reverse proxy hay BFF (mục 4) 💭.
- *Hỏi dồn:* "Đổi sang `text/plain` để né preflight được không?" → Được về kỹ thuật nhưng là đi ngược bảo mật: mất luôn lớp chống CSRF nhờ preflight 💭.

**Q4. Header nào của response script đọc được?**
Mặc định chỉ các header "CORS-safelisted response": `Cache-Control`, `Content-Language`, `Content-Length`, `Content-Type`, `Expires`, `Last-Modified`, `Pragma`. Muốn đọc header khác (ví dụ `X-Total-Count`) server phải liệt kê trong `Access-Control-Expose-Headers`. Với request có credential, `*` không còn là wildcard mà bị hiểu là header tên `*` ([MDN Access-Control-Expose-Headers](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Expose-Headers)).
- *Hỏi dồn:* "Phân trang dùng header `Link` mà client đọc ra `null`?" → Thiếu `Access-Control-Expose-Headers: Link`.

### Bẫy và đánh đổi

- Bẫy: middleware xác thực chặn `OPTIONS` (preflight không bao giờ mang credential).
- Bẫy: trả origin cụ thể mà quên `Vary: Origin`; CDN có thể trả response của origin này cho origin khác ([JS runtime, mục 7](js-runtime.md#7-xử-lý-lỗi-unhandled-rejection-lỗi-client-bọc-lỗi) có repro cùng loại).
- Bẫy: redirect sau preflight: MDN ghi không phải trình duyệt nào cũng theo được redirect sau một request đã preflight ([MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)). Gọi đúng URL cuối, kể cả dấu `/` cuối 💭.
- Bẫy: "tắt CORS" bằng extension hay cờ trình duyệt khi dev rồi quên rằng production vẫn bật.
- Đánh đổi: API cùng origin qua proxy thì bỏ được CORS và preflight, đổi lại thêm một chặng mạng và một thành phần phải vận hành 💭.

### Đọc sâu

- [MDN: Cross-Origin Resource Sharing](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
- [MDN: Same-origin policy](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy)

---

## 3. Phiên đăng nhập: cookie session, token và nơi lưu

### Cốt lõi

Có hai mô hình lớn:

- **Cookie session (stateful):** server tạo phiên, lưu ở server (hoặc store như Redis), gửi về một **session ID** ngẫu nhiên trong cookie `HttpOnly; Secure; SameSite`. Đăng xuất hay thu hồi chỉ cần xóa phiên ở server. Trình duyệt tự gửi cookie, nên phải chống CSRF (mục 7).
- **Token (thường là JWT, stateless):** server ký một token chứa claim (người dùng, hạn dùng), client gửi lại qua header `Authorization: Bearer ...`. Server không cần tra phiên, nhưng **thu hồi khó** trước khi hết hạn, nên access token phải ngắn hạn và đi kèm refresh token 💭. Token ký (JWS) chỉ được **ký**, không được **mã hóa**: phần payload là base64url, ai có token cũng đọc được. Đã chạy: `Buffer.from(payload, 'base64url')` trên một JWT mẫu cho ra nguyên `{"sub":"42","email":"an@example.com"}`. Đừng để PII hay bí mật trong claim.

**Lưu token ở đâu** là câu hỏi kinh điển, và câu trả lời trung thực là: **khi kẻ tấn công đã chạy được JavaScript trong origin của bạn, không chỗ lưu nào trong trình duyệt bảo vệ được token**. RFC 10017 (OAuth 2.0 cho ứng dụng chạy trên trình duyệt, BCP, tháng 8/2026) phân tích từng chỗ:

- `localStorage` không chống được JavaScript độc; tồn tại qua reload và dùng chung giữa các tab. `sessionStorage` gắn với một tab. IndexedDB dùng chung giữa các tab và Service Worker ([RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html)).
- Giữ trong bộ nhớ (biến, closure) thì không sống qua reload, và closure có thể bị làm yếu bởi prototype poisoning (mục 9).
- Token giữ trong Service Worker thì script trang không đọc được, nhưng RFC kết luận: không phương án nào chặn hết việc đánh cắp token khi kẻ tấn công chạy được code. Hơn nữa, kẻ tấn công có thể **tự chạy một luồng đăng nhập mới** trong iframe ẩn để lấy token mới, bất kể bạn cất token cũ ở đâu ([RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html)).
- Cookie `HttpOnly` thì script không đọc được, nhưng XSS vẫn gửi request kèm cookie thay người dùng ([trình duyệt, mục 5](trinh-duyet.md#5-lưu-trữ-phía-client-cookie-web-storage-indexeddb-cache-api-quota)).

Vì vậy hướng an toàn nhất cho ứng dụng nghiệp vụ là **không đưa token xuống trình duyệt**: dùng BFF (mục 4), trình duyệt chỉ giữ cookie phiên `HttpOnly`. OWASP cũng khuyên không lưu định danh phiên trong local storage ([OWASP HTML5 Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)).

### Sơ đồ

```mermaid
flowchart TD
  Q["Lưu thông tin đăng nhập ở đâu?"] --> B{"Có server riêng của frontend được không: BFF, SSR?"}
  B -->|"Có"| BFF["BFF giữ token, trình duyệt chỉ có cookie HttpOnly, Secure, SameSite"]
  B -->|"Không, SPA thuần gọi thẳng API"| MEM["Access token ngắn hạn trong bộ nhớ"]
  MEM --> RT{"Cần giữ phiên qua reload?"}
  RT -->|"Có"| ROT["Refresh token xoay vòng hoặc gắn với khóa: DPoP"]
  RT -->|"Không"| SILENT["Đăng nhập lại qua máy chủ ủy quyền"]
  BFF --> CSRF["Bắt buộc chống CSRF"]
  ROT --> XSS["Vẫn phải chống XSS: không chỗ lưu nào an toàn nếu có XSS"]
  CSRF --> XSS
```

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant S as Server
  participant R as Session store
  B->>S: POST /login (mật khẩu)
  S->>R: tạo phiên sid ngẫu nhiên, gắn user 42
  S-->>B: Set-Cookie __Host-sid HttpOnly Secure SameSite Lax
  B->>S: GET /orders, cookie tự gửi kèm
  S->>R: tra sid
  R-->>S: user 42 còn hiệu lực
  S-->>B: 200 dữ liệu
  B->>S: POST /logout
  S->>R: xóa phiên, thu hồi ngay
```

### Tình huống thực chiến

Pentest báo: access token JWT sống 7 ngày, lưu ở `localStorage`; một XSS ở trang hồ sơ cho phép lấy token gửi ra ngoài, và đổi mật khẩu không làm token cũ hết hiệu lực.

1. **Đo:** DevTools, tab Application, Local Storage: thấy token. Giải mã payload để xem `exp`. Thử đổi mật khẩu rồi dùng lại token cũ bằng `curl`: vẫn 200.
2. **Khoanh vùng:** ba vấn đề tách rời: (a) XSS là gốc, (b) token đọc được bằng script nên bị mang đi dùng ở máy khác, (c) token dài hạn và không thu hồi được.
3. **Sửa:** vá XSS và bật CSP (mục 5, 6). Chuyển sang BFF: token ở server, trình duyệt chỉ có cookie `__Host-` `HttpOnly; Secure; SameSite=Lax`, thêm chống CSRF. Nếu chưa làm BFF được: access token vài phút trong bộ nhớ, refresh token xoay vòng, và đổi mật khẩu thì thu hồi mọi refresh token của người dùng 💭.
4. **Kiểm lại:** `document.cookie` và Storage không còn chứa gì dùng làm thông tin đăng nhập được; dùng lại token cũ sau đổi mật khẩu bị 401; XSS thử nghiệm bị CSP chặn và có báo cáo vi phạm.

### Câu hỏi hay gặp

**Q1. `localStorage` hay cookie `HttpOnly`?**
Cookie `HttpOnly` vì script không đọc được, nên XSS không mang token đi dùng ở nơi khác được. Đổi lại phải chống CSRF. Nhưng nói rõ: `HttpOnly` không chặn XSS, script độc vẫn gửi request thay người dùng ngay trên trang.
- *Hỏi dồn:* "Vậy giữ access token trong biến JS, refresh token trong cookie `HttpOnly` có ổn?" → Tốt hơn `localStorage`, nhưng RFC 10017 chỉ ra kẻ có XSS vẫn đọc được access token trong bộ nhớ hoặc tự chạy luồng lấy token mới. Đó là lý do RFC xếp BFF an toàn nhất.

**Q2. JWT hay session?**
Session: thu hồi tức thì, cookie nhỏ, nhưng server phải tra store. JWT: server không cần tra phiên, hợp khi nhiều service cùng xác minh, nhưng khó thu hồi và payload ai cũng đọc được. Với web app có một backend, session cookie thường đơn giản và an toàn hơn 💭.
- *Hỏi dồn:* "Thu hồi JWT thế nào?" → Hạn ngắn + refresh token thu hồi được ở server, hoặc danh sách chặn theo `jti`, tức là lại có trạng thái 💭.

**Q3. Đăng xuất ở SPA cần làm gì?**
Gọi server hủy phiên hoặc thu hồi refresh token; xóa cookie bằng `Set-Cookie` có `Max-Age=0` cùng `Path` và `Domain` như lúc đặt; xóa state trong bộ nhớ và cache dữ liệu riêng (React Query, Service Worker cache); báo các tab khác qua `BroadcastChannel` ([trình duyệt, mục 8](trinh-duyet.md#8-giao-tiếp-giữa-các-tab-broadcastchannel-storage-event-web-locks)) 💭.

### Bẫy và đánh đổi

- Bẫy: tin JWT "được mã hóa". JWS chỉ ký; muốn mã hóa phải là JWE.
- Bẫy: access token dài ngày "cho đỡ phải refresh". Bị lộ là dùng được tới hết hạn 💭.
- Bẫy: đặt token trong URL (query string). URL vào lịch sử, log server, và header `Referer` (mục 12).
- Bẫy: cookie `Domain=example.com` để "dùng chung subdomain": mọi subdomain, kể cả do bên khác vận hành, nhận được cookie. Dùng `__Host-` ([trình duyệt, mục 5](trinh-duyet.md#5-lưu-trữ-phía-client-cookie-web-storage-indexeddb-cache-api-quota)).
- Đánh đổi: BFF an toàn nhất nhưng thêm một server phải vận hành và một chặng mạng cho mỗi API call ([RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html)).

### Đọc sâu

- [RFC 10017: OAuth 2.0 for Browser-Based Applications](https://www.rfc-editor.org/rfc/rfc10017.html)
- [OWASP: Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [OWASP: HTML5 Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)

---

## 4. OAuth 2.0 và OIDC cho SPA: PKCE, BFF, refresh token rotation

### Cốt lõi

**OAuth 2.0** là giao thức **ủy quyền**: app xin access token để gọi API thay người dùng. **OpenID Connect (OIDC)** xây trên OAuth để **xác thực**: thêm `id_token` cho biết người dùng là ai. Hai tài liệu chuẩn cần biết ở 2026-12:

- **RFC 9700** (OAuth 2.0 Security BCP, tháng 1/2025): client **không nên** dùng implicit grant (`response_type=token`), dùng `code` thay thế; public client **phải** dùng PKCE, confidential client được khuyến nghị dùng; nên dùng phương thức `S256`; refresh token của public client **phải** gắn với người gửi (sender-constrained) hoặc **xoay vòng**; luồng resource owner password **không được** dùng; máy chủ ủy quyền **phải** so `redirect_uri` khớp chuỗi chính xác ([RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html)).
- **RFC 10017** (OAuth 2.0 cho ứng dụng trên trình duyệt, BCP, tháng 8/2026): mô tả ba kiến trúc theo thứ tự an toàn giảm dần: **BFF**, **token-mediating backend**, và **client OAuth chạy hoàn toàn trong trình duyệt**. BFF được "khuyến nghị mạnh" cho ứng dụng nghiệp vụ, ứng dụng nhạy cảm và xử lý dữ liệu cá nhân ([RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html)).

**PKCE** (Proof Key for Code Exchange): client sinh `code_verifier` ngẫu nhiên dài 43 đến 128 ký tự, gửi `code_challenge = BASE64URL(SHA256(code_verifier))` lên lúc xin code, và gửi `code_verifier` lúc đổi code lấy token. Kẻ chặn được authorization code không có verifier nên không đổi được ([RFC 7636](https://www.rfc-editor.org/rfc/rfc7636.html)).

**BFF** (Backend for Frontend): một server nhỏ cùng site với SPA làm **confidential client**, giữ token phía server, gọi API thay trình duyệt. Trình duyệt chỉ giữ cookie. RFC 10017 đặt yêu cầu: cookie của BFF **phải** `Secure` và `HttpOnly`, **nên** `SameSite=Strict`, nên có tiền tố tên cookie cho thấy cookie do HTTP đặt; BFF **phải** có chống CSRF đúng cách, và nếu dựa vào CORS thì nên bắt SPA gửi một custom header ([RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html)). BFF không chặn được kẻ có XSS gửi request **qua** BFF (session riding), nhưng chặn được việc mang token đi và chặn được kiểu tấn công tự chạy luồng lấy token mới, vì đổi code lấy token cần secret của confidential client ([RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html)).

**Refresh token rotation**: mỗi lần dùng refresh token, máy chủ cấp refresh token mới và vô hiệu cái cũ. Nếu cái cũ bị dùng lại (một bên là kẻ trộm), máy chủ phát hiện được. RFC 10017 yêu cầu máy chủ **phải** xoay vòng hoặc gắn refresh token với người gửi cho client trên trình duyệt, nhưng cũng nói rõ xoay vòng **không đủ** để chặn lạm dụng nếu kẻ tấn công liên tục đánh cắp token mới nhất. **DPoP** gắn token với một khóa riêng không xuất ra được (tạo bằng Web Crypto), nên token bị đánh cắp không dùng được ở nơi khác; nhưng nó vẫn không chặn kẻ tấn công chạy luồng mới ngay trên trang ([RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html)).

### Sơ đồ

Authorization code + PKCE qua BFF:

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant F as BFF (cùng site)
  participant AS as Máy chủ ủy quyền
  participant API as Resource server
  B->>F: GET /login
  F->>F: sinh state, nonce, code_verifier
  F-->>B: 302 tới AS, kèm code_challenge S256, state, redirect_uri chính xác
  B->>AS: đăng nhập, đồng ý
  AS-->>B: 302 về /callback?code=...&state=...
  B->>F: GET /callback?code&state
  F->>F: so state khớp phiên
  F->>AS: đổi code + code_verifier + client secret
  AS-->>F: access token, refresh token, id_token
  F->>F: kiểm id_token, nonce, lưu token phía server
  F-->>B: Set-Cookie __Host-session HttpOnly Secure SameSite
  B->>F: GET /api/orders, cookie + header chống CSRF
  F->>API: Authorization Bearer access token
  API-->>F: dữ liệu
  F-->>B: dữ liệu (không có token)
```

Refresh token rotation và phát hiện dùng lại:

```mermaid
stateDiagram-v2
  [*] --> RT1: đăng nhập, cấp RT1
  RT1 --> RT2: client dùng RT1, AS cấp RT2, RT1 hết hiệu lực
  RT2 --> RT3: client dùng RT2
  RT2 --> ThuHoi: RT1 cũ bị dùng lại, có kẻ trộm
  RT3 --> ThuHoi: phát hiện dùng lại bất kỳ token cũ
  ThuHoi --> [*]: thu hồi cả họ token, bắt đăng nhập lại
```

### Tình huống thực chiến

SPA cũ dùng implicit grant (token nằm trong fragment `#access_token=...`), đội bảo mật yêu cầu chuyển sang chuẩn hiện hành trong một quý.

1. **Đo:** tìm `response_type=token` trong code và cấu hình client ở máy chủ ủy quyền. Mở DevTools, xem URL callback: token nằm trong URL, có thể vào lịch sử trình duyệt. Liệt kê nơi token được lưu (`localStorage`?).
2. **Khoanh vùng:** RFC 9700 nói client không nên dùng implicit grant. Có hai đích: client trên trình duyệt dùng code + PKCE (nhanh), hoặc BFF (an toàn nhất theo RFC 10017).
3. **Sửa:** bước 1, đổi sang authorization code + PKCE `S256` bằng thư viện OIDC có sẵn, không tự viết; bật refresh token rotation ở máy chủ ủy quyền; `redirect_uri` đăng ký chính xác. Bước 2, dựng BFF trên server SSR sẵn có, chuyển token về server, thêm chống CSRF 💭.
4. **Kiểm lại:** URL callback chỉ chứa `code` và `state`; dùng lại một `code` lần hai bị từ chối; dùng lại refresh token cũ thì cả họ token bị thu hồi; Storage không còn token.

```js
// Minh họa: sinh PKCE trong trình duyệt bằng Web Crypto (luồng client trên trình duyệt)
function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function createPkce() {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));   // 43 ký tự
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return { verifier, challenge: base64url(new Uint8Array(digest)), method: 'S256' };
}
```

### Câu hỏi hay gặp

**Q1. Vì sao SPA cần PKCE dù đã có `state`?**
`state` chống CSRF trên callback (gắn phản hồi với phiên đã khởi tạo). PKCE chống **dùng code bị chặn**: ai lấy được code mà không có verifier thì không đổi ra token được ([RFC 7636](https://www.rfc-editor.org/rfc/rfc7636.html)). RFC 9700 bắt buộc PKCE cho public client.
- *Hỏi dồn:* "`plain` có được không?" → RFC 9700 nói nên dùng phương thức không để lộ verifier trong request ủy quyền, và `S256` là phương thức duy nhất như vậy.

**Q2. `id_token` và access token khác nhau thế nào?**
`id_token` (OIDC) dành cho **client**, cho biết ai đã đăng nhập; client phải kiểm chữ ký, `aud`, `exp`, `nonce` ([OIDC Core §3.1.3.7](https://openid.net/specs/openid-connect-core-1_0.html)). Access token dành cho **resource server**; client nên coi nó là chuỗi mờ, không phân tích nội dung để ra quyết định phân quyền 💭. Đừng gửi `id_token` làm Bearer cho API.
- *Hỏi dồn:* "`nonce` để làm gì?" → OIDC Core: gắn phiên của client với `id_token` và giảm tấn công phát lại; giá trị phải đủ ngẫu nhiên để không đoán được.

**Q3. BFF có phải là "giải pháp chống XSS"?**
Không. Có XSS thì kẻ tấn công vẫn gửi request qua BFF bằng cookie của nạn nhân khi nạn nhân đang mở trang. RFC 10017 thừa nhận kịch bản này không chặn được bằng biện pháp ở tầng ứng dụng. BFF thu hẹp thiệt hại: token không rời server, kẻ tấn công không dùng được ngoài phiên trình duyệt của nạn nhân.
- *Hỏi dồn:* "BFF đổi lại gì?" → Thêm server, thêm chặng mạng, phải chống CSRF, và mọi API đi qua một chỗ nên đó là điểm nghẽn cần scale 💭.

**Q4. Refresh token rotation có đủ không?**
RFC 10017 nói không đủ để chặn lạm dụng khi kẻ tấn công liên tục lấy được refresh token mới nhất. Nó phát hiện được **dùng lại** token cũ, không phát hiện được kẻ trộm dùng token mới hơn trước nạn nhân. Bổ sung: thời hạn tuyệt đối của phiên, DPoP, hoặc chuyển sang BFF.

### Bẫy và đánh đổi

- Bẫy: tự viết OAuth client. Dùng thư viện OIDC đã được chứng nhận hoặc phổ biến 💭.
- Bẫy: `redirect_uri` dùng wildcard hay so tiền tố. RFC 9700 bắt so chuỗi chính xác; kết hợp với open redirect (mục 8) là lộ code.
- Bẫy: luồng đăng nhập dạng popup gặp COOP `same-origin`: tham chiếu `window.opener` bị cắt. MDN gợi ý `same-origin-allow-popups` cho tích hợp OAuth hay thanh toán ([MDN COOP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy)).
- Bẫy: "silent renew" bằng iframe ẩn phụ thuộc cookie bên thứ ba của máy chủ ủy quyền; trình duyệt chặn cookie bên thứ ba là luồng gãy 💭.
- Đánh đổi: client trên trình duyệt đơn giản, không cần server; BFF an toàn hơn nhưng tốn hạ tầng.

### Đọc sâu

- [RFC 9700: Best Current Practice for OAuth 2.0 Security](https://www.rfc-editor.org/rfc/rfc9700.html)
- [RFC 10017: OAuth 2.0 for Browser-Based Applications](https://www.rfc-editor.org/rfc/rfc10017.html)
- [RFC 7636: PKCE](https://www.rfc-editor.org/rfc/rfc7636.html)

---

## 5. XSS: ba loại, escape theo ngữ cảnh, React và sanitize

### Cốt lõi

**XSS** (cross-site scripting) là khi kẻ tấn công làm site chạy code độc như thể là code của site ([MDN XSS](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS)). OWASP chia ba loại ([OWASP Types of XSS](https://community.owasp.org/Types_of_Cross-Site_Scripting)):

- **Reflected:** input của người dùng được trả ngay về trong response (ví dụ trang tìm kiếm in lại từ khóa).
- **Stored:** input được lưu trên server rồi phục vụ cho người khác (bình luận, tên hiển thị). Nặng nhất vì ai xem trang cũng dính.
- **DOM-based:** payload chạy do script phía client sửa DOM bằng dữ liệu xấu; response HTTP có thể không đổi. Cách chia mới hơn của OWASP là **Server XSS** và **Client XSS**, DOM-based là một phần của Client XSS.

DOM XSS là phần frontend chịu trách nhiệm chính. Nguồn (source) thường gặp: `location.search`, `location.hash`, `postMessage`, dữ liệu API. Sink (chỗ ghi nguy hiểm): `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` diễn dịch chuỗi thành HTML; `eval`, `setTimeout`/`setInterval` với chuỗi chạy chuỗi thành JS ([MDN XSS](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS)). Thuộc tính sự kiện như `onblur` và `src` của `<iframe>` cũng nguy hiểm.

**Escape theo ngữ cảnh** (output encoding): cùng một chuỗi phải mã hóa khác nhau tùy chỗ đặt ([OWASP XSS Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)):

| Ngữ cảnh | Cách làm |
|---|---|
| Giữa thẻ HTML | Entity encoding cho `&`, `<`, `>`, `"`, `'` |
| Giá trị thuộc tính | Entity encoding và **luôn đặt trong ngoặc kép** |
| Tham số URL | `%HH` encoding (`encodeURIComponent`), và kiểm scheme của cả URL |
| JavaScript | Không chèn code, tên biến hay biểu thức từ ngoài vào; dữ liệu đưa qua JSON hoặc `data-*` |
| CSS | Không nội suy dữ liệu không tin cậy vào CSS |

OWASP nhấn mạnh: encoding không phải lúc nào cũng đủ, đừng đặt biến vào ngữ cảnh nguy hiểm. Hướng tốt nhất trong code DOM là bỏ sink nguy hiểm, dùng `textContent` hoặc `value`.

**React** tự encode giá trị nhúng trong JSX ([MDN XSS](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS)). Lỗ hổng nằm ở các "cửa thoát": `dangerouslySetInnerHTML`, ref rồi gán `innerHTML`, URL do người dùng nhập. OWASP ghi React 19 chặn URL `javascript:` trong `src` và `href`, nhưng việc đó không thay được kiểm tra URL theo ứng dụng ([OWASP XSS Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)). Đã chạy (`renderToString`, React 19.3.1):

| Đầu vào | Kết quả |
|---|---|
| `<div>{'<img src=x onerror=alert(1)>'}</div>` | `<div>&lt;img src=x onerror=alert(1)&gt;</div>`: thành chữ |
| `title='" onmouseover="x'` | `title="&quot; onmouseover=&quot;x"`: không thoát khỏi thuộc tính |
| `href="javascript:alert(1)"` (kể cả viết ` JaVaScRiPt:`) | thay bằng `javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')` |
| `href="data:text/html,<script>..."` | **giữ nguyên** |
| `dangerouslySetInnerHTML={{__html: payload}}` | `<img src=x onerror=alert(1)>` **nguyên văn** |

**Sanitize** (làm sạch HTML) khi thật sự phải hiển thị HTML do người dùng soạn: dùng thư viện uy tín, OWASP khuyên **DOMPurify**, và **không sửa nội dung sau khi sanitize** vì dễ làm mất tác dụng ([OWASP XSS Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)). Đã chạy (DOMPurify 3.5.0 trên jsdom): `<img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a><b>ok</b>` thành `<img src="x"><a>x</a><b>ok</b>`.

### Sơ đồ

```mermaid
flowchart LR
  subgraph SRC["Nguồn: dữ liệu không tin cậy"]
    S1["location.search, hash"]
    S2["Response API, nội dung người dùng"]
    S3["message từ postMessage"]
  end
  subgraph SINK["Sink nguy hiểm"]
    K1["innerHTML, insertAdjacentHTML, document.write"]
    K2["eval, setTimeout chuỗi, new Function"]
    K3["href, src nhận URL javascript hoặc data"]
    K4["dangerouslySetInnerHTML"]
  end
  SRC --> CHK{"Đi qua đâu?"}
  CHK -->|"textContent, JSX thường"| SAFE["An toàn: thành chữ"]
  CHK -->|"Sink HTML"| PUR["DOMPurify rồi gán, không sửa sau đó"]
  CHK -->|"Sink URL"| URL["Parse bằng URL, chỉ cho http và https"]
  CHK -->|"Sink JS"| NO["Không bao giờ: đổi thiết kế"]
  PUR --> SINK
  URL --> SINK
```

Ba loại XSS khác nhau ở chỗ payload đi qua đâu:

```mermaid
sequenceDiagram
  participant A as Kẻ tấn công
  participant V as Nạn nhân
  participant S as Server
  Note over A,S: Reflected
  A->>V: gửi link có payload trong query
  V->>S: GET /search?q=payload
  S-->>V: HTML in lại q không escape, script chạy
  Note over A,S: Stored
  A->>S: đăng bình luận chứa payload
  V->>S: mở trang bình luận
  S-->>V: HTML chứa payload đã lưu
  Note over A,S: DOM-based
  A->>V: link có payload trong hash
  V->>V: script trang đọc location.hash, gán innerHTML
```

### Tình huống thực chiến

Tính năng "mô tả sản phẩm có định dạng" dùng editor WYSIWYG; một người bán chèn được `<img onerror>` làm trang sản phẩm gửi cookie không `HttpOnly` ra ngoài.

1. **Đo:** tái hiện bằng payload thử, không phải `alert` mà là gọi một endpoint log của mình để biết code đã chạy. Tìm mọi `dangerouslySetInnerHTML`, `innerHTML`, `insertAdjacentHTML`, `eval` trong repo (`grep -rn "dangerouslySetInnerHTML\|innerHTML\|insertAdjacentHTML" src`). Cấu hình ESLint có rule `react/no-danger` để báo lỗi các chỗ mới 💭.
2. **Khoanh vùng:** HTML từ API được đưa thẳng vào `dangerouslySetInnerHTML`. Server chỉ "lọc `<script>`" bằng regex, bỏ sót thuộc tính sự kiện.
3. **Sửa:** sanitize bằng DOMPurify ngay trước khi render, chỉ cho phép thẻ định dạng cần thiết; thêm sanitize ở server khi lưu (phòng các client khác). Thêm CSP nghiêm (mục 6) làm lớp dự phòng. Đặt cookie phiên `HttpOnly`.
4. **Kiểm lại:** chạy lại bộ payload (thuộc tính sự kiện, `javascript:` trong `href`, `<svg>`, `<iframe srcdoc>`): DOMPurify loại hết; CSP Report-Only không báo vi phạm từ trang sản phẩm.

```jsx
// Minh họa: gom việc sanitize vào một component duy nhất, cấm dùng dangerouslySetInnerHTML nơi khác
import DOMPurify from 'dompurify';

export function RichText({ html }) {
  const clean = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'a', 'p', 'ul', 'ol', 'li', 'br'],
    ALLOWED_ATTR: ['href'],
  });
  return <div dangerouslySetInnerHTML={{ __html: clean }} />;   // không sửa clean sau bước này
}
```

### Câu hỏi hay gặp

**Q1. React đã escape, sao app React vẫn bị XSS?**
React chỉ escape **giá trị trong JSX**. Các đường vòng: `dangerouslySetInnerHTML`; URL do người dùng nhập vào `href` (React 19 chặn `javascript:` nhưng `data:` vẫn đi qua, đã chạy ở trên); gán `innerHTML` qua ref; thư viện bên thứ ba thao tác DOM trực tiếp; SSR nhúng JSON vào `<script>` mà không escape `</script>` 💭.
- *Hỏi dồn:* "Kiểm URL người dùng nhập thế nào?" → `new URL(value)` rồi chỉ chấp nhận `protocol` là `https:` hoặc `http:`; không so chuỗi bằng `startsWith('javascript')` vì có thể viết hoa, có khoảng trắng đầu 💭.

**Q2. Sanitize ở input hay escape ở output?**
Escape ở **output**, theo ngữ cảnh hiển thị, vì lúc nhập chưa biết dữ liệu sẽ đi vào HTML, URL hay JSON. Sanitize là cho trường hợp **cố ý** hiển thị HTML. Validate ở input (độ dài, định dạng) là lớp bổ sung, không thay escape 💭.
- *Hỏi dồn:* "Sao không tự viết regex lọc `<script>`?" → Có quá nhiều vector (thuộc tính sự kiện, `<svg>`, URL `javascript:`, mutation của parser). MDN và OWASP đều khuyên thư viện uy tín như DOMPurify.

**Q3. DOM XSS qua `location.hash` trông thế nào, sửa ra sao?**
`el.innerHTML = decodeURIComponent(location.hash.slice(1))`. Request tới server không chứa phần hash, nên log server và WAF không thấy gì. Sửa: `el.textContent = ...`. Bật Trusted Types (mục 6) để mọi gán chuỗi vào `innerHTML` bị chặn ở runtime.

### Bẫy và đánh đổi

- Bẫy: sanitize rồi lại xử lý chuỗi (thay thế, cắt ngắn, ghép template). OWASP cảnh báo sửa sau khi sanitize có thể làm mất tác dụng.
- Bẫy: đặt thuộc tính không có ngoặc kép trong template phía server. MDN chỉ ra payload không ngoặc như `onmouseover=alert(1)` vẫn chạy dù đã encode dấu ngoặc ([MDN XSS](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS)).
- Bẫy: tin `HttpOnly` là chống XSS. Nó chỉ chặn đọc cookie.
- Bẫy: Markdown renderer cho phép HTML thô. Tắt HTML thô hoặc sanitize đầu ra của renderer 💭.
- Đánh đổi: allowlist thẻ hẹp thì an toàn hơn nhưng người dùng mất định dạng; mở rộng dần theo nhu cầu thật 💭.

### Đọc sâu

- [OWASP: Cross Site Scripting Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)
- [OWASP: DOM based XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html)
- [MDN: Cross-site scripting (XSS)](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS)

---

## 6. CSP và Trusted Types

### Cốt lõi

**CSP** (Content Security Policy) là header cho trình duyệt biết được chạy script từ đâu. Với XSS, MDN gọi CSP là **lớp phòng thủ dự phòng**: khi escape đã hỏng và payload đã vào trang, CSP đúng cách vẫn ngăn nó chạy ([MDN XSS](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS)).

CSP kiểu **allowlist host** (`script-src 'self' cdn.a.com cdn.b.com`) dễ bị vượt vì phải tùy biến nhiều, và một host được cho phép mà chứa script lạm dụng được là đủ. web.dev khuyên **strict CSP** dựa trên nonce hoặc hash ([web.dev Strict CSP](https://web.dev/articles/strict-csp)):

```http
Content-Security-Policy:
  script-src 'nonce-{RANDOM}' 'strict-dynamic';
  object-src 'none';
  base-uri 'none';
```

- **Nonce**: giá trị ngẫu nhiên mạnh (khuyên từ 128 bit), **sinh lại cho mỗi response**; chỉ `<script nonce="...">` khớp mới chạy.
- **`'strict-dynamic'`**: niềm tin trao cho script có nonce hoặc hash được **truyền sang mọi script nó nạp**; đồng thời allowlist host và `'self'`, `'unsafe-inline'` bị bỏ qua ([MDN script-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src)). Nhờ vậy loader của bên thứ ba vẫn chạy mà không phải liệt kê host.
- `object-src 'none'` tắt plugin; `base-uri 'none'` chặn thẻ `<base>` chèn vào làm đổi nơi tải script đường dẫn tương đối.
- Tương thích ngược: trình duyệt hiện đại bỏ qua `'unsafe-inline'` khi có nonce hoặc hash; Safari cần thêm `https:` cho `strict-dynamic` ([web.dev](https://web.dev/articles/strict-csp)).

Đã chạy (Chromium 159, header như trên): script inline có nonce chạy; script nó tạo bằng `createElement('script')` cũng chạy (nhờ `strict-dynamic`); script inline không nonce bị chặn; thuộc tính `onerror` chèn qua `insertAdjacentHTML` bị chặn; click link `javascript:` bị chặn. Console ghi từng vi phạm.

**Report-Only**: header `Content-Security-Policy-Report-Only` chỉ báo cáo, không chặn, dùng để thử chính sách trước khi bật thật. Không dùng được trong thẻ `<meta>`. `report-uri` đang bị thay bằng `report-to` (khai endpoint bằng header `Reporting-Endpoints`), nhưng `report-to` chưa hỗ trợ đủ mọi trình duyệt nên thường khai cả hai ([MDN CSP-Report-Only](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy-Report-Only)).

**Trusted Types** chặn DOM XSS ở **sink**: với `require-trusted-types-for 'script'`, gán **chuỗi** vào `innerHTML`, `eval`, `script.src`… ném `TypeError`; chỉ nhận đối tượng `TrustedHTML`, `TrustedScript`, `TrustedScriptURL` do một **policy** tạo ra. Directive `trusted-types` liệt kê tên policy được phép tạo. Policy tên `default` bắt các chuỗi còn sót, MDN khuyên chỉ dùng trong giai đoạn chuyển đổi. MDN ghi Trusted Types là **Baseline 2026** (mọi trình duyệt chính từ tháng 2/2026) ([MDN Trusted Types API](https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API)). Trusted Types **không** cung cấp hàm sanitize; nó đảm bảo hàm sanitize của bạn đã được gọi ([MDN XSS](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS)).

Đã chạy (Chromium 159, `require-trusted-types-for 'script'; trusted-types app`): `d.innerHTML = '<b>x</b>'` ném `TypeError`; qua policy `app` thì gán được; `createPolicy('other')` ném `TypeError` vì tên không nằm trong danh sách.

### Sơ đồ

```mermaid
flowchart TD
  R["Server render HTML"] --> N["Sinh nonce mới cho response này"]
  N --> H["Header CSP: script-src nonce + strict-dynamic"]
  N --> T["Gắn nonce vào mọi thẻ script hợp lệ"]
  H --> B["Trình duyệt parse"]
  T --> B
  B --> Q{"Script này có nonce khớp?"}
  Q -->|"Có"| RUN["Chạy"]
  Q -->|"Không, nhưng do script tin cậy tạo ra"| RUN
  Q -->|"Không: inline chèn vào, onerror, javascript URL"| BLOCK["Chặn và gửi báo cáo vi phạm"]
```

Lộ trình triển khai không làm vỡ production:

```mermaid
stateDiagram-v2
  [*] --> KiemKe: liệt kê inline script, handler inline, eval
  KiemKe --> ReportOnly: bật CSP-Report-Only strict, gom báo cáo
  ReportOnly --> SuaCode: thêm nonce, bỏ onclick inline, bỏ eval
  SuaCode --> ReportOnly: còn vi phạm
  SuaCode --> Enforce: báo cáo sạch trong một chu kỳ phát hành
  Enforce --> TrustedTypes: thêm require-trusted-types-for ở Report-Only
  TrustedTypes --> [*]: bật thật
```

### Tình huống thực chiến

Đội muốn bật CSP cho app Next.js đang có Google Tag Manager, chat widget và vài `onclick` inline trong HTML cũ.

1. **Đo:** bật `Content-Security-Policy-Report-Only` với chính sách strict và `report-to`; gom báo cáo một tuần. Xem cả console DevTools: mỗi vi phạm ghi rõ directive.
2. **Khoanh vùng:** báo cáo chia nhóm: script inline không nonce (do template cũ), handler inline (`onclick=`), `eval` trong một thư viện biểu đồ cũ, script bên thứ ba do GTM nạp (được `strict-dynamic` cho qua nếu GTM có nonce).
3. **Sửa:** middleware sinh nonce mỗi request và truyền cho framework gắn vào script của nó; chuyển `onclick` sang `addEventListener`; thay thư viện dùng `eval`. Không thêm `'unsafe-inline'` hay `'unsafe-eval'` để "cho qua" 💭.
4. **Kiểm lại:** chuyển sang header enforce; theo dõi số báo cáo sau phát hành; thử chèn một `<img onerror>` trên staging và thấy nó bị chặn.

```js
// Minh họa: middleware sinh nonce cho mỗi response
import { randomBytes } from 'node:crypto';

export function cspMiddleware(req, res, next) {
  const nonce = randomBytes(16).toString('base64');        // 128 bit, mới cho mỗi response
  res.locals.nonce = nonce;                                // template gắn vào <script nonce>
  res.setHeader('Content-Security-Policy',
    `script-src 'nonce-${nonce}' 'strict-dynamic' https: 'unsafe-inline'; ` +   // https:, unsafe-inline chỉ cho trình duyệt cũ
    `object-src 'none'; base-uri 'none'; frame-ancestors 'none'; report-to csp`);
  res.setHeader('Reporting-Endpoints', 'csp="https://example.com/csp-reports"');
  next();
}
```

### Câu hỏi hay gặp

**Q1. Vì sao không dùng allowlist host?**
web.dev: allowlist cần tùy biến nhiều và hay bị vượt. Chỉ cần một host trong danh sách có endpoint JSONP hay thư viện cho chạy template là kẻ tấn công lợi dụng được 💭. Strict CSP với nonce không phụ thuộc host.
- *Hỏi dồn:* "Trang tĩnh, không sinh nonce được thì sao?" → Dùng hash (`'sha256-...'`) của từng script inline, kèm `'strict-dynamic'` ([web.dev](https://web.dev/articles/strict-csp)).

**Q2. Nonce có cache được không?**
Nonce phải mới cho mỗi response. HTML cache ở CDN với cùng một nonce cho mọi người dùng làm nonce thành giá trị đoán trước được 💭. HTML cache được thì dùng hash, hoặc để edge chèn nonce mới.
- *Hỏi dồn:* "Nonce lộ ra trong DOM có sao không?" → Script độc đã chạy thì đã thua rồi; nonce chỉ ngăn script **chèn vào** chạy.

**Q3. Trusted Types giải quyết gì mà CSP strict chưa?**
CSP strict chặn script **mới** chèn vào. Nhưng DOM XSS có thể dùng code hợp lệ có sẵn: một script tin cậy gán chuỗi xấu vào `innerHTML` hay `script.src`. Trusted Types khóa chính các sink đó: chỉ nhận đối tượng qua policy, nên chỗ duy nhất phải review là các policy. web.dev nói Trusted Types bổ sung rất tốt cho strict CSP ([web.dev](https://web.dev/articles/strict-csp)).
- *Hỏi dồn:* "React có hợp Trusted Types không?" → JSX thường không đụng sink chuỗi; `dangerouslySetInnerHTML` sẽ cần giá trị `TrustedHTML` từ policy, gom sanitize vào một chỗ 💭.

**Q4. CSP trong `<meta>` khác header ở đâu?**
`frame-ancestors` không hỗ trợ trong `<meta>` ([MDN frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)); Report-Only không hỗ trợ trong `<meta>`. Dùng header khi có thể.

### Bẫy và đánh đổi

- Bẫy: thêm `'unsafe-inline'` để hết lỗi. Với trình duyệt hiện đại, có nonce thì `'unsafe-inline'` bị bỏ qua, nhưng nếu quên nonce thì CSP gần như vô dụng với XSS 💭.
- Bẫy: dùng lại một nonce cố định trong build.
- Bẫy: `default-src 'none'` rồi tưởng đã chống clickjacking; `frame-ancestors` không lùi về `default-src`.
- Bẫy: thiếu `base-uri`; một thẻ `<base>` chèn vào đổi nơi nạp mọi script đường dẫn tương đối.
- Đánh đổi: strict CSP cần sửa template và đôi khi bỏ thư viện cũ; Report-Only trước giúp không vỡ production, nhưng đừng để nó ở Report-Only mãi 💭.
- Đánh đổi: Trusted Types chặn cả code hợp lệ dùng sink chuỗi; bắt đầu ở Report-Only và dùng policy `default` chỉ trong lúc chuyển đổi.

### Đọc sâu

- [web.dev: Mitigate XSS with a strict CSP](https://web.dev/articles/strict-csp)
- [MDN: Trusted Types API](https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API)
- [OWASP: Content Security Policy Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html)

---

## 7. CSRF: SameSite, token và Fetch Metadata

### Cốt lõi

**CSRF** (cross-site request forgery): trang độc khiến trình duyệt nạn nhân gửi request **đổi dữ liệu** tới site của bạn, và trình duyệt tự gắn cookie phiên. Kẻ tấn công không cần đọc response; chỉ cần request được xử lý. Đây là hệ quả trực tiếp của việc xác thực bằng cookie, và là lý do BFF **phải** có chống CSRF ([RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html)).

Khuyến nghị của OWASP ([OWASP CSRF Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)):

- Dùng cơ chế có sẵn của framework trước.
- App có trạng thái: **synchronizer token** (token gắn với phiên, gửi trong form hoặc header, server so khớp).
- App không trạng thái: **signed double-submit cookie** (token có HMAC gắn với phiên). Bản "ngây thơ" không ký bị vượt khi kẻ tấn công ghi được cookie lên domain (qua subdomain anh em hay HTTP không mã hóa).
- Trình duyệt hiện đại: **Fetch Metadata**: `Sec-Fetch-Site` là tín hiệu chính để chặn request đổi dữ liệu từ site khác; lùi về kiểm `Origin`/`Referer` khi thiếu header.
- API và AJAX: bắt buộc **custom header**, vì header đó kích hoạt preflight CORS.
- **SameSite** và kiểm `Origin` là lớp phòng thủ chiều sâu, **không thay** được chống CSRF đúng nghĩa trong đa số triển khai.
- Không dùng `GET` để đổi dữ liệu: `SameSite=Lax` vẫn gửi cookie khi điều hướng top-level bằng `GET`.
- Không đặt CSRF token trong URL. Chống cả **login CSRF** (form đăng nhập cũng cần token), và hủy phiên trước đăng nhập để tránh session fixation.

**Fetch Metadata**: `Sec-Fetch-Site` có giá trị `same-origin`, `same-site`, `cross-site`, `none` (người dùng tự gõ, bookmark); `Sec-Fetch-Mode` (`navigate`, `cors`, `no-cors`…); `Sec-Fetch-Dest` (`script`, `image`…). web.dev đưa một **resource isolation policy**: cho qua request không có header (trình duyệt cũ), cho `same-origin`, `same-site`, `none`, cho điều hướng `GET` top-level, chặn mọi request cross-site còn lại bằng 403. Nó chống CSRF, XSSI, timing attack và XS-Leaks ([web.dev Fetch Metadata](https://web.dev/articles/fetch-metadata)).

`Origin` được gửi với mọi request CORS và với request cùng origin không phải `GET`/`HEAD`, nên một form `POST` luôn có `Origin` ([MDN Origin](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Origin)).

### Sơ đồ

```mermaid
sequenceDiagram
  participant V as Nạn nhân (đã đăng nhập bank.example)
  participant E as evil.example
  participant B as bank.example
  V->>E: mở trang có form ẩn tự submit
  E-->>V: form POST tới bank.example/transfer
  V->>B: POST /transfer, Origin evil.example, Sec-Fetch-Site cross-site
  Note over V,B: Cookie có được gửi không phụ thuộc SameSite
  B->>B: kiểm Sec-Fetch-Site và CSRF token
  B-->>V: 403, không chuyển tiền
```

```mermaid
flowchart TD
  R["Request đổi dữ liệu tới server"] --> M{"Có Sec-Fetch-Site?"}
  M -->|"Không: trình duyệt cũ"| O{"Origin thuộc allowlist?"}
  M -->|"same-origin"| T
  M -->|"cross-site"| X["403"]
  M -->|"same-site: subdomain khác"| T
  O -->|"Không hoặc thiếu"| X
  O -->|"Có"| T{"CSRF token hoặc custom header hợp lệ?"}
  T -->|"Có"| OK["Xử lý"]
  T -->|"Không"| X
```

### Tình huống thực chiến

Sau khi thêm trang "đổi email" vào app dùng cookie session, pentest chứng minh một trang ngoài đổi được email nạn nhân bằng một form `POST` `application/x-www-form-urlencoded`.

1. **Đo:** tái hiện bằng một file HTML ở origin khác có form tự submit. Tab Network: request mang cookie phiên (cookie đặt `SameSite=None` để phục vụ một widget nhúng cũ), `Sec-Fetch-Site: cross-site`.
2. **Khoanh vùng:** endpoint không kiểm token hay `Origin`; cookie `SameSite=None` nên đi cùng request cross-site. Form `x-www-form-urlencoded` là request đơn giản, không có preflight.
3. **Sửa:** tách cookie phiên chính (`SameSite=Lax` hoặc `Strict`, `__Host-`) khỏi cookie của widget; thêm middleware Fetch Metadata chặn cross-site không phải điều hướng; API JSON yêu cầu header `X-CSRF-Token` (synchronizer token) và từ chối `Content-Type` khác `application/json`.
4. **Kiểm lại:** chạy lại trang tấn công: 403. Kiểm cả ca subdomain: `Sec-Fetch-Site: same-site` vẫn phải có token hợp lệ mới qua.

```js
// Minh họa: resource isolation policy theo web.dev, đặt trước router
function fetchMetadataGuard(req, res, next) {
  const site = req.headers['sec-fetch-site'];
  if (!site) return next();                                       // trình duyệt cũ: dựa vào token, Origin
  if (['same-origin', 'same-site', 'none'].includes(site)) return next();
  const mode = req.headers['sec-fetch-mode'];
  const dest = req.headers['sec-fetch-dest'];
  if (mode === 'navigate' && req.method === 'GET' && !['object', 'embed'].includes(dest)) return next();
  res.statusCode = 403;
  res.end('Cross-site request blocked');
}
```

### Câu hỏi hay gặp

**Q1. Đã có `SameSite=Lax`, còn cần CSRF token không?**
OWASP: SameSite là phòng thủ chiều sâu, không thay chống CSRF đúng nghĩa. Lý do: `Lax` vẫn gửi cookie cho điều hướng `GET` top-level; **same-site** khác **same-origin**, một subdomain bị chiếm (`blog.example.com`) là cùng site với `app.example.com` ([MDN Site](https://developer.mozilla.org/en-US/docs/Glossary/Site)); và RFC 10017 cũng nói SameSite chỉ đủ nếu BFF không bao giờ cùng site với ứng dụng khác.
- *Hỏi dồn:* "`Strict` thì sao?" → Chặn cả điều hướng từ site khác, nên người dùng bấm link từ email vào sẽ như chưa đăng nhập. Một số app dùng hai cookie: `Lax` để đọc, `Strict` cho thao tác nhạy cảm 💭.

**Q2. App dùng `Authorization: Bearer` thay cookie có bị CSRF không?**
Trình duyệt không tự gắn header `Authorization`, nên CSRF cổ điển không xảy ra. Đổi lại token phải nằm ở chỗ JS đọc được, tức là rủi ro XSS lớn hơn (mục 3).
- *Hỏi dồn:* "Có XSS thì CSRF token có cứu không?" → Không. OWASP: XSS vô hiệu mọi kỹ thuật chống CSRF, vì script đọc được token trên trang.

**Q3. Double-submit cookie sai ở đâu?**
Bản ngây thơ chỉ so cookie với header. Kẻ ghi được cookie lên domain (qua subdomain anh em hay HTTP không mã hóa) đặt được cặp khớp nhau. OWASP khuyên bản có ký HMAC gắn với phiên.

### Bẫy và đánh đổi

- Bẫy: endpoint `GET /logout`, `GET /delete?id=` đổi dữ liệu; `Lax` vẫn gửi cookie.
- Bẫy: CSRF token đặt trong query string; lộ qua log, lịch sử, `Referer`.
- Bẫy: quên login CSRF: kẻ tấn công đăng nhập nạn nhân vào **tài khoản của kẻ tấn công** để thu thập dữ liệu nạn nhân nhập sau đó.
- Bẫy: chặn mọi request thiếu `Sec-Fetch-Site`: hỏng trình duyệt cũ, công cụ nội bộ; web.dev cho qua và lùi về kiểm khác.
- Đánh đổi: Fetch Metadata rẻ và không cần state, nhưng chỉ chạy được với trình duyệt gửi header; token chắc chắn hơn nhưng phải quản lý vòng đời 💭.

### Đọc sâu

- [OWASP: Cross-Site Request Forgery Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [web.dev: Protect your resources from web attacks with Fetch Metadata](https://web.dev/articles/fetch-metadata)

---

## 8. Clickjacking, open redirect và postMessage

### Cốt lõi

**Clickjacking**: trang độc nhúng trang của bạn trong `<iframe>` trong suốt rồi dụ người dùng bấm vào nút "Xác nhận" mà họ không thấy. Phòng chống bằng CSP `frame-ancestors`: chỉ định cha nào được nhúng trang. `'none'` gần với `X-Frame-Options: DENY`. Ba điểm hay bị hỏi ([MDN frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)):

- Nó kiểm **mọi** tổ tiên, không chỉ cha trực tiếp.
- Nó **không** lùi về `default-src`: `default-src 'none'` vẫn cho mọi site nhúng.
- Nó không hỗ trợ trong `<meta>`; `X-Frame-Options` trong `<meta>` cũng không có tác dụng ([MDN X-Frame-Options](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Frame-Options)).
- `X-Frame-Options: ALLOW-FROM` đã lỗi thời; trình duyệt hiện đại gặp nó sẽ bỏ qua cả header, nên muốn cho một vài origin nhúng thì dùng `frame-ancestors`.

**Open redirect**: endpoint nhận URL đích từ tham số (`/login?returnTo=...`) và chuyển hướng không kiểm. Kẻ tấn công mượn domain uy tín để lừa đảo, hoặc nặng hơn, kết hợp với OAuth để lấy code hay token: RFC 9700 cấm client và máy chủ ủy quyền để lộ URL chuyển hướng tùy ý ([RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html)). OWASP khuyên: tránh redirect theo input; dùng ID ánh xạ phía server; nếu cần đích ngoài thì allowlist **sau khi parse** (scheme, host chuẩn hóa, port); **không** so tiền tố hay hậu tố chuỗi thô; từ chối URL có userinfo; redirect bằng chính URL đã kiểm ([OWASP Unvalidated Redirects](https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html)).

**postMessage**: nếu không cần nhận message từ site khác thì đừng đăng ký listener `message`. Có nhận thì **luôn kiểm `event.origin`** và cú pháp dữ liệu; khi gửi thì luôn chỉ định `targetOrigin` chính xác, không dùng `"*"`, vì cửa sổ đích có thể đã bị điều hướng sang site khác ([MDN postMessage](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage)). Liên quan: link `target="_blank"` giờ ngầm có hành vi `rel="noopener"`, trang mới không có `window.opener` ([MDN noopener](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/noopener)).

### Sơ đồ

```mermaid
flowchart TD
  I["Tham số returnTo từ URL"] --> P["new URL(raw, origin của app)"]
  P --> E{"Parse lỗi?"}
  E -->|"Có"| H["Về trang chủ"]
  E -->|"Không"| O{"url.origin đúng bằng origin app?"}
  O -->|"Không: //evil.com, app.com.evil.com, user@evil.com, javascript:"| H
  O -->|"Có"| G["Redirect tới pathname + search + hash đã parse"]
```

```mermaid
sequenceDiagram
  participant P as Trang cha shop.example
  participant W as iframe pay.example
  participant X as evil.example
  X->>W: postMessage giả, ra lệnh xác nhận
  W->>W: event.origin là evil.example, bỏ qua
  P->>W: postMessage amount, targetOrigin https://pay.example
  W->>W: event.origin là shop.example, kiểm schema rồi xử lý
  W-->>P: postMessage kết quả, targetOrigin https://shop.example
```

### Tình huống thực chiến

Email lừa đảo dùng link `https://app.example.com/login?returnTo=//evil-login.example`; người dùng thấy domain thật nên tin.

1. **Đo:** tìm mọi chỗ đọc `returnTo`, `next`, `redirect` trong code client và server; thử các biến thể: `//evil.com`, `/\evil.com`, `https://app.example.com.evil.com`, `https://app.example.com@evil.com`, `javascript:alert(1)`.
2. **Khoanh vùng:** code kiểm `returnTo.startsWith('/')`, nên `//evil.com` (URL không scheme, trỏ sang host khác) lọt qua.
3. **Sửa:** parse bằng `URL` với base là origin của app và so `origin`. Đã chạy (Node 22) hàm dưới với chín biến thể: chỉ `/orders?id=1` được giữ (thành `https://app.example.com/orders?id=1`); `//evil.com`, `/\evil.com`, `https://app.example.com.evil.com/`, `https://app.example.com@evil.com/`, `javascript:alert(1)` và `\t//evil.com` đều về `/`. Trong khi đó `startsWith('/')` cho qua `//evil.com` và `/\evil.com`; `startsWith(origin)` cho qua cả hai URL đánh lừa host. **Đừng ghép lại `url.pathname + url.search + url.hash`** sau khi kiểm: với `/.//evil.com` hay `https://app.example.com//evil.com`, `origin` vẫn đúng nhưng `pathname` là `//evil.com`, chuỗi ghép lại thành URL không scheme và trình duyệt đi sang `evil.com`. Hãy chuyển hướng bằng chính `url.href` đã kiểm (repro ở [sec-06](../content/cau-hoi/mang-bao-mat/sec-06.md)).
4. **Kiểm lại:** thêm test đơn vị với bộ biến thể trên, kể cả `/.//evil.com`; kiểm phía server cũng dùng cùng logic.

```js
// Đã chạy (Node 22.15.1) với bộ biến thể ở trên, kể cả /.//evil.com
const APP_ORIGIN = 'https://app.example.com';
function safeReturnTo(raw) {
  try {
    const url = new URL(raw, APP_ORIGIN);          // parse như trình duyệt
    if (url.origin !== APP_ORIGIN) return '/';     // chỉ cho về chính origin
    return url.href;                               // không ghép lại pathname
  } catch { return '/'; }
}
```

### Câu hỏi hay gặp

**Q1. `X-Frame-Options` hay `frame-ancestors`?**
`frame-ancestors` linh hoạt hơn (nhiều origin, kiểm mọi tổ tiên) và MDN dẫn tới nó cho nhu cầu vượt quá `X-Frame-Options`. Có thể gửi cả hai: `X-Frame-Options` cho trình duyệt cũ 💭.
- *Hỏi dồn:* "Trang cần được nhúng bởi đối tác thì sao?" → `frame-ancestors 'self' https://partner.example`; và thiết kế thao tác nguy hiểm yêu cầu xác nhận thêm 💭.

**Q2. Open redirect có nghiêm trọng không, "chỉ là chuyển trang"?**
Một mình nó giúp lừa đảo đáng tin hơn. Kết hợp với OAuth, nó có thể làm lộ authorization code hoặc token qua URL chuyển tiếp; RFC 9700 vì thế yêu cầu `redirect_uri` khớp chính xác và cấm open redirector trên server chứa redirect URI.
- *Hỏi dồn:* "Sao không dùng regex host?" → Dễ sai với userinfo, hậu tố domain, ký tự lạ; OWASP yêu cầu so thành phần **sau khi parse** bằng parser tương thích trình duyệt.

**Q3. Bắt `message` từ iframe thanh toán cần kiểm gì?**
`event.origin` khớp chính xác origin mong đợi, có thể kiểm thêm `event.source` là đúng `iframe.contentWindow`, và validate cấu trúc dữ liệu. MDN nhắc: site tin cậy có lỗ hổng vẫn có thể gửi dữ liệu xấu, nên vẫn phải kiểm cú pháp.

### Bẫy và đánh đổi

- Bẫy: chỉ dùng `default-src` và tưởng đã chặn nhúng.
- Bẫy: `X-Frame-Options` trong thẻ `<meta>`: không có tác dụng.
- Bẫy: so `event.origin.includes('example.com')`; `example.com.evil.net` khớp 💭.
- Bẫy: `postMessage(data, '*')` mang dữ liệu nhạy cảm.
- Đánh đổi: chặn redirect ra ngoài hoàn toàn đơn giản nhất; cần đối tác thì dùng bảng ánh xạ ID phía server thay vì nhận URL.

### Đọc sâu

- [OWASP: Clickjacking Defense Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Clickjacking_Defense_Cheat_Sheet.html)
- [OWASP: Unvalidated Redirects and Forwards Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html)
- [MDN: Window.postMessage, Security concerns](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage)

---

## 9. Prototype pollution

### Cốt lõi

Object JavaScript thường tra thuộc tính dọc **prototype chain** tới `Object.prototype`. **Prototype pollution** là khi dữ liệu từ ngoài ghi được thuộc tính lên `Object.prototype` (qua khóa `__proto__`, hoặc `constructor.prototype`), làm **mọi** object trong ứng dụng "có" thuộc tính đó. Hậu quả có thể là truy cập trái phép, leo thang quyền, thậm chí thực thi code từ xa ([OWASP Prototype Pollution Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Prototype_Pollution_Prevention_Cheat_Sheet.html)). Phía client, thuộc tính bị bơm vào thường được một đoạn code hợp lệ (**gadget**) đọc như cấu hình, ví dụ `options.html` hay `config.src`, rồi đưa vào sink và thành XSS 💭.

Cơ chế cần nói chính xác (đã chạy, Node 22.15.1):

- `JSON.parse('{"__proto__": {"isAdmin": true}}')` tạo **khóa riêng** tên `__proto__` (`Object.keys` ra `['__proto__']`), chưa ô nhiễm gì.
- Hàm merge đệ quy kiểu `for (const k in src) target[k] = ...` đi vào `target['__proto__']`, tức là **chính `Object.prototype`**. Sau đó `({}).isAdmin === true`.
- Object literal `{"__proto__": {...}}` thì khác: nó **đặt prototype** của object đó, không tạo khóa riêng (`Object.keys` rỗng).
- Spread `{...evil}` và `structuredClone(evil)` giữ `__proto__` như khóa riêng, không ô nhiễm prototype chung.

Biện pháp theo OWASP: dùng `Map`/`Set` thay object làm từ điển; tạo object bằng `Object.create(null)` (hoặc `{__proto__: null}`) để không kế thừa `Object.prototype`; `Object.freeze(Object.prototype)` (nông, và có thể làm vỡ thư viện sửa prototype); `Object.seal` **không** đủ; ở Node có cờ `--disable-proto=delete` để gỡ `__proto__`, nhưng `constructor.prototype` vẫn là đường khác. Đã chạy: sau `Object.freeze(Object.prototype)`, merge độc không còn ô nhiễm được; với `--disable-proto=delete`, `({}).__proto__` là `undefined`.

### Sơ đồ

```mermaid
flowchart LR
  IN["Input JSON hoặc query: __proto__.isAdmin=true"] --> P["JSON.parse hoặc parser query string"]
  P --> M["Merge hoặc set theo đường dẫn, không chặn khóa đặc biệt"]
  M --> OP["Object.prototype.isAdmin = true"]
  OP --> G1["if (user.isAdmin) ở chỗ khác: leo quyền"]
  OP --> G2["Gadget đọc options.html: đưa vào innerHTML thành XSS"]
```

```mermaid
flowchart TD
  D["Nhận dữ liệu không tin cậy"] --> V["Validate bằng schema, chỉ giữ khóa đã biết"]
  V --> S{"Cần từ điển khóa động?"}
  S -->|"Có"| MAP["Map, hoặc Object.create null"]
  S -->|"Không"| OBJ["Object có cấu trúc cố định"]
  MAP --> MG["Merge an toàn: bỏ __proto__, constructor, prototype"]
  OBJ --> MG
  MG --> FZ["Phòng thủ thêm: freeze Object.prototype nếu tương thích"]
```

### Tình huống thực chiến

Trang tìm kiếm đọc bộ lọc từ query string bằng một thư viện parse lồng nhau, rồi merge vào cấu hình mặc định; báo cáo bug bounty cho thấy `?__proto__[innerHTML]=<img src=x onerror=...>` làm widget chú thích hiển thị HTML lạ.

1. **Đo:** trên console, mở URL thử rồi kiểm `({}).innerHTML` hay `Object.prototype.hasOwnProperty('innerHTML')`. Đặt breakpoint có điều kiện trong hàm merge khi khóa là `__proto__`.
2. **Khoanh vùng:** đặt breakpoint ở cả parser lẫn `deepMerge`. Parser query lồng nhau tự viết có thể **tự ô nhiễm ngay lúc parse**, vì nó gán `cur['__proto__']['innerHTML']` theo đường dẫn, chưa cần tới merge (repro ở [sec-07](../content/cau-hoi/mang-bao-mat/sec-07.md)); hàm `deepMerge` tự viết là đường thứ hai đi xuyên vào `Object.prototype`; widget đọc `opts.innerHTML ?? ''` như cấu hình tùy chọn (gadget).
3. **Sửa:** parse query bằng `URLSearchParams` và chỉ nhận tham số có trong schema; `deepMerge` bỏ qua `__proto__`, `constructor`, `prototype` và chỉ duyệt `Object.hasOwn`; cấu hình tạo từ `Object.create(null)`; widget dùng `textContent`.
4. **Kiểm lại:** test đơn vị với payload `__proto__` và `constructor.prototype`, assert `({}).innerHTML === undefined`; quét dependency có cảnh báo prototype pollution bằng `npm audit` (mục 11).

```js
// Minh họa: merge chặn khóa nguy hiểm và chỉ đi qua khóa riêng
const BLOCKED = new Set(['__proto__', 'constructor', 'prototype']);
function safeMerge(target, source) {
  for (const key of Object.keys(source)) {                  // chỉ khóa riêng, enumerable
    if (BLOCKED.has(key)) continue;
    const v = source[key];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if (!Object.hasOwn(target, key)) target[key] = Object.create(null);
      safeMerge(target[key], v);
    } else target[key] = v;
  }
  return target;
}
```

### Câu hỏi hay gặp

**Q1. `JSON.parse` có tự gây prototype pollution không?**
Không. Đã chạy: nó tạo khóa riêng tên `__proto__`. Ô nhiễm xảy ra ở bước sau, khi code gán `target[key]` với `key === '__proto__'` (merge, `set(obj, path, value)`, clone tự viết).
- *Hỏi dồn:* "Spread có an toàn không?" → Đã chạy: `{...evil}` giữ `__proto__` như khóa riêng, không ô nhiễm `Object.prototype`. Nhưng object kết quả mang khóa lạ đó đi tiếp vào code khác.

**Q2. Vì sao frontend phải quan tâm, đây không phải lỗi server à?**
Client cũng merge cấu hình từ URL, `postMessage`, `localStorage`. Ở trình duyệt, thuộc tính bị bơm vào gặp gadget trong thư viện UI có thể thành XSS. RFC 10017 còn nhắc token giữ trong closure có thể bị làm yếu bởi prototype poisoning.

**Q3. Đóng băng `Object.prototype` có nên làm không?**
Là lớp phòng thủ mạnh nhưng OWASP lưu ý phải kiểm tương thích, vì một số thư viện sửa prototype built-in. Nó chỉ nông, không đóng băng `Array.prototype` hay prototype khác 💭.

### Bẫy và đánh đổi

- Bẫy: chỉ chặn `__proto__` mà quên `constructor.prototype`.
- Bẫy: dùng `for...in` (duyệt cả thuộc tính kế thừa) trong merge.
- Bẫy: dùng object thường làm từ điển khóa do người dùng đặt (`counts[userInput]++`).
- Đánh đổi: `Object.create(null)` không có `hasOwnProperty`, `toString`; dùng `Object.hasOwn` và đổi thói quen debug 💭.

### Đọc sâu

- [OWASP: Prototype Pollution Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Prototype_Pollution_Prevention_Cheat_Sheet.html)
- [MDN: Inheritance and the prototype chain](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Inheritance_and_the_prototype_chain)

---

## 10. Header bảo mật: HSTS, COOP, CORP, Permissions-Policy, Referrer-Policy

### Cốt lõi

Header bảo mật là cấu hình rẻ nhất mà hiệu quả. Cần nói được mỗi cái chặn gì:

| Header | Chặn gì | Điểm cần nhớ |
|---|---|---|
| `Strict-Transport-Security` | Hạ cấp xuống HTTP, chặn giữa đường | Trình duyệt bỏ qua header nếu nhận qua HTTP; lần truy cập đầu chưa được bảo vệ, preload khắc phục ([MDN HSTS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security)) |
| `Content-Security-Policy` | XSS, clickjacking (`frame-ancestors`) | Mục 6 và 8 |
| `X-Content-Type-Options: nosniff` | Đoán kiểu MIME | Chặn script mà MIME không phải JavaScript, style không phải `text/css`; không coi response `text/plain` là HTML ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options)) |
| `Referrer-Policy` | Lộ URL qua `Referer` | Mặc định `strict-origin-when-cross-origin` ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Referrer-Policy)) |
| `Cross-Origin-Opener-Policy` | XS-Leaks qua `window.opener`, Spectre | `same-origin` cắt liên kết với cửa sổ khác origin ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy)) |
| `Cross-Origin-Resource-Policy` | Site khác nhúng tài nguyên `no-cors` | `same-origin`, `same-site`, `cross-origin` ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Resource-Policy)) |
| `Cross-Origin-Embedder-Policy` | Cùng COOP bật cross-origin isolation | [trình duyệt, mục 7](trinh-duyet.md#7-web-workers-sharedarraybuffer-và-cross-origin-isolation) |
| `Permissions-Policy` | Iframe hay script dùng camera, vị trí… | Chưa Baseline ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy)) |

**HSTS**: `max-age` là số giây trình duyệt nhớ "chỉ dùng HTTPS"; `includeSubDomains` áp cho mọi subdomain; `preload` là điều kiện để vào danh sách preload của trình duyệt, đòi `max-age` ít nhất `31536000` (1 năm) và có `includeSubDomains`. Danh sách preload không thuộc đặc tả HSTS. HTTP thì redirect `301` sang HTTPS, không kèm HSTS ([MDN HSTS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security)).

**Referrer-Policy** mặc định `strict-origin-when-cross-origin`: cùng origin gửi đủ URL (kể cả query); khác origin chỉ gửi origin; HTTPS sang HTTP không gửi gì. `no-referrer` bỏ hẳn; `same-origin` chỉ gửi cho cùng origin ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Referrer-Policy)). Với mặc định, URL đầy đủ (kể cả token trong query) vẫn đi tới **chính origin bạn**, và tới script, ảnh cùng origin, log và analytics của bạn.

**COOP** có bốn giá trị: `unsafe-none` (mặc định), `same-origin-allow-popups`, `same-origin`, `noopener-allow-popups`. Đặt trang vào nhóm ngữ cảnh duyệt (BCG) riêng thì tham chiếu với cửa sổ mở nó bị cắt, chặn được một lớp tấn công **XS-Leaks**. `same-origin` làm hỏng popup OAuth hay thanh toán cần giữ tham chiếu; MDN đề xuất `same-origin-allow-popups` cho trường hợp đó ([MDN COOP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy)).

**Permissions-Policy**: `camera=()` tắt tính năng cho mọi ngữ cảnh kể cả iframe; `geolocation=(self "https://maps.example")` chỉ cho các origin liệt kê. Thuộc tính `allow` của `<iframe>` chỉ trao được quyền **trong** giới hạn header đã cho ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy)). MDN đánh dấu chưa Baseline vì một số trình duyệt lớn chưa hỗ trợ, nên coi là lớp bổ sung.

### Sơ đồ

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant M as Kẻ chặn giữa đường
  participant S as app.example.com
  Note over B,S: Lần đầu, chưa có HSTS, không preload
  B->>M: GET http://app.example.com
  M-->>B: có thể trả trang giả (SSL stripping)
  Note over B,S: Đã từng nhận HSTS qua HTTPS
  B->>B: tự đổi sang https trước khi gửi (307 nội bộ)
  B->>S: GET https://app.example.com
  S-->>B: Strict-Transport-Security max-age=63072000, includeSubDomains, preload
```

```mermaid
flowchart TD
  P["Trang có token reset mật khẩu trong URL"] --> L{"Trang tải tài nguyên hay link đi đâu?"}
  L -->|"Script analytics bên thứ ba"| X["Mặc định chỉ gửi origin, nhưng script đọc được location.href"]
  L -->|"Ảnh, API cùng origin"| Y["Gửi đủ URL, token vào log server"]
  L -->|"Link sang http"| Z["Không gửi Referer"]
  X --> F["Sửa: no-referrer cho trang này, đổi token khỏi URL ngay khi tải"]
  Y --> F
```

### Tình huống thực chiến

Đánh giá bảo mật trước khi ra mắt: một công cụ quét header (Mozilla Observatory, hoặc tự `curl -sI`) chấm điểm thấp.

1. **Đo:** `curl -sI https://app.example.com` và một trang con, một asset tĩnh, một response API; ghi header nào thiếu ở loại response nào.
2. **Khoanh vùng:** HTML thiếu HSTS, CSP, `nosniff`; API thiếu `nosniff`; ảnh người dùng tải lên phục vụ từ cùng origin với `Content-Type` do người dùng khai báo.
3. **Sửa:** đặt header ở một chỗ (reverse proxy hay middleware) để không sót route. HSTS bắt đầu `max-age` ngắn trên staging, rồi tăng, cuối cùng mới `includeSubDomains; preload` khi chắc mọi subdomain có HTTPS 💭. Ảnh người dùng chuyển sang domain riêng, kèm `nosniff` và `Content-Disposition: attachment` cho loại không phải ảnh 💭.
4. **Kiểm lại:** quét lại; kiểm subdomain nội bộ còn chạy HTTP trước khi bật `includeSubDomains`.

```http
# Minh họa bộ header cho tài liệu HTML
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
Content-Security-Policy: script-src 'nonce-...' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Cross-Origin-Opener-Policy: same-origin-allow-popups
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

### Câu hỏi hay gặp

**Q1. HSTS preload có rủi ro gì?**
Danh sách nằm trong trình duyệt; vào rồi thì mọi subdomain buộc HTTPS. Subdomain nội bộ còn HTTP sẽ không truy cập được. Gỡ ra cũng chậm vì phải chờ trình duyệt phát hành bản mới 💭.
- *Hỏi dồn:* "Tắt HSTS thế nào?" → Gửi `max-age=0` qua HTTPS; MDN ghi không tắt được qua HTTP.

**Q2. `Referrer-Policy` mặc định đã an toàn chưa?**
Với request khác origin, chỉ origin được gửi. Nhưng URL đầy đủ vẫn đi tới chính origin của bạn, và script bên thứ ba **đang chạy trên trang** thì đọc thẳng `location.href`. Token trong URL vẫn là thiết kế sai 💭.

**Q3. COOP và CORP khác nhau ở đâu?**
COOP là trang của bạn tự cách ly khỏi **cửa sổ** khác origin (popup, opener). CORP là **tài nguyên** của bạn (ảnh, script, JSON) từ chối bị origin khác nhúng qua request `no-cors`. COEP là trang của bạn đòi mọi tài nguyên nhúng phải đồng ý (CORP hoặc CORS).

### Bẫy và đánh đổi

- Bẫy: gửi HSTS qua HTTP: bị bỏ qua.
- Bẫy: `includeSubDomains; preload` khi còn subdomain chưa có HTTPS.
- Bẫy: `X-Frame-Options` và `frame-ancestors` mâu thuẫn nhau giữa các tầng proxy 💭.
- Bẫy: COOP `same-origin` làm hỏng đăng nhập popup.
- Bẫy: `X-XSS-Protection` là header cũ, không phải biện pháp chống XSS hiện nay; dùng CSP 💭.
- Đánh đổi: header chặt hơn có thể vỡ tích hợp (widget, popup, iframe đối tác). Bật dần, đo lỗi, có danh sách ngoại lệ có chủ sở hữu 💭.

### Đọc sâu

- [OWASP: HTTP Headers Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html)
- [MDN: Strict-Transport-Security](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security)
- [MDN: Cross-Origin-Opener-Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy)

---

## 11. Chuỗi cung ứng: npm, lockfile, SRI, audit

### Cốt lõi

Bundle frontend thường chứa hàng trăm package bạn không đọc. OWASP Top 10:2025 đưa **Software Supply Chain Failures** lên vị trí A03 ([OWASP Top 10:2025](https://top10.owasp.org/2025)). Hai sự cố thật đáng nhớ:

- **polyfill.io (công bố 25/6/2024)**: tháng 2/2024 domain và tài khoản GitHub của dự án được bán cho công ty khác; sau đó `cdn.polyfill.io` chèn mã độc chuyển hướng người dùng di động sang site cá cược, chỉ kích hoạt trên một số thiết bị, giờ nhất định và né người quản trị. Hơn 100 nghìn site nhúng domain này ([Sansec](https://sansec.io/research/polyfill-supply-chain-attack)). Bài học: script nhúng từ domain bạn không kiểm soát có thể đổi bất cứ lúc nào.
- **Shai-Hulud (tháng 9/2025)**: sâu tự lây trong npm: đánh cắp GitHub token và khóa API đám mây, rồi dùng token npm của lập trình viên để đăng bản độc của các package khác họ sở hữu. CISA ghi hơn 500 package bị ảnh hưởng và khuyên: rà lockfile kể cả phụ thuộc lồng, ghim phiên bản trước 16/9/2025, xoay vòng mọi credential, bắt MFA chống phishing cho tài khoản GitHub và npm ([CISA](https://www.cisa.gov/news-events/alerts/2025/09/23/widespread-supply-chain-compromise-impacting-npm-ecosystem)).

Các lớp phòng thủ:

- **Lockfile và `npm ci`**: `npm ci` bắt buộc có `package-lock.json`, **báo lỗi** nếu lockfile lệch `package.json` thay vì sửa, xóa `node_modules` cũ, và không bao giờ ghi vào `package.json` hay lockfile ([npm ci](https://docs.npmjs.com/cli/v12/commands/npm-ci)). CI chỉ dùng `npm ci`.
- **Script cài đặt**: ở npm 12, script cài đặt của dependency bị **chặn mặc định**; `npm approve-scripts` ghi danh sách được phép vào trường `allowScripts` của `package.json`, mặc định ghim theo phiên bản (`pkg@1.2.3`) ([npm approve-scripts](https://docs.npmjs.com/cli/v12/commands/npm-approve-scripts)). Ở npm 11 trường này chỉ mang tính khuyến nghị. pnpm theo tài liệu hiện hành mặc định **không chạy** build script của dependency chưa được duyệt trong `allowBuilds`, và `strictDepBuilds` mặc định `true` làm cài đặt thất bại khi có script chưa duyệt ([pnpm build settings](https://pnpm.io/settings/build)).
- **Độ trễ phát hành**: npm 12 có `min-release-age` theo số ngày ([npm install](https://docs.npmjs.com/cli/v12/commands/npm-install)). `minimumReleaseAge` của pnpm không cài bản phát hành chưa đủ số phút; mặc định 1440 phút (một ngày), nhưng mặc định có sẵn này ở chế độ **không nghiêm**: không có bản nào đủ tuổi thì pnpm vẫn lấy bản chưa đủ tuổi để cài cho được; phải khai báo `minimumReleaseAge` tường minh thì chế độ nghiêm mới bật ([pnpm](https://pnpm.io/settings/dependency-resolution)). Mã độc thường bị phát hiện và gỡ trong khoảng thời gian đó 💭.
- **`npm audit`**: gửi danh sách dependency lên registry để lấy báo cáo lỗ hổng; `--audit-level` chỉ đổi **ngưỡng exit code**, không lọc báo cáo; `npm audit fix --force` có thể cài bản major ngoài khoảng semver, tài liệu khuyên đừng dùng nếu không rõ mình làm gì; `npm audit signatures` kiểm chữ ký registry và provenance ([npm audit](https://docs.npmjs.com/cli/v12/commands/npm-audit)).
- **Trusted publishing**: phát hành package từ CI bằng OIDC, không cần token npm dài hạn; hỗ trợ GitHub Actions, GitLab CI/CD, CircleCI trên runner cloud; cần npm CLI 11.5.1 trở lên; GitHub Actions và GitLab tự sinh provenance ([npm docs](https://docs.npmjs.com/trusted-publishers)). Đây là việc của bạn nếu đội phát hành thư viện nội bộ lên npm.
- **SRI** cho script và CSS tải từ CDN: `integrity="sha384-..."`; tài nguyên khác origin phải tải bằng CORS (`crossorigin` + server trả `Access-Control-Allow-Origin`), thiếu thì luôn thất bại; hash không khớp thì trình duyệt từ chối và trả lỗi mạng. Header `Integrity-Policy` (và bản Report-Only) bắt buộc script phải có `integrity` ([MDN SRI](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Subresource_Integrity)).

### Sơ đồ

```mermaid
flowchart LR
  DEV["Dev thêm package"] --> LOCK["package-lock.json được review trong PR"]
  LOCK --> CI["CI: npm ci, ignore-scripts nếu được"]
  CI --> AUD["npm audit --audit-level=high, audit signatures"]
  AUD --> BUILD["Build bundle"]
  BUILD --> DEPLOY["Deploy: script bên thứ ba có SRI hoặc tự host"]
  DEPLOY --> CSP["CSP báo cáo script lạ ở runtime"]
  REG["Registry npm"] -.->|"bản độc mới phát hành"| DEV
  DELAY["Chờ tuổi phát hành tối thiểu"] -.-> DEV
```

```mermaid
sequenceDiagram
  participant P as Trang
  participant C as CDN bên thứ ba
  P->>C: GET lib.js, mode cors (có crossorigin)
  C-->>P: lib.js + Access-Control-Allow-Origin
  P->>P: băm SHA-384, so với integrity
  alt khớp
    P->>P: chạy script
  else không khớp (CDN bị sửa)
    P->>P: lỗi mạng, không chạy
  end
```

### Tình huống thực chiến

Tin báo một package phổ biến bị chiếm và phát hành bản độc trong đêm; sếp hỏi "mình có dính không?".

1. **Đo:** tìm trong lockfile (kể cả phụ thuộc lồng): `npm ls <package>` và grep `package-lock.json` theo tên và phiên bản bị nêu. Kiểm thời điểm các lần `npm install` gần đây trên máy dev và CI (log CI).
2. **Khoanh vùng:** nếu lockfile chưa từng trỏ tới bản độc và CI chỉ dùng `npm ci`, CI an toàn; rủi ro còn lại là máy dev từng chạy `npm install`/`npm update` trong khung giờ đó.
3. **Sửa:** ghim về bản sạch (CISA khuyên ghim trước mốc sự cố), xóa cache artifact chứa bản độc, xoay vòng token npm, GitHub và khóa cloud trên máy bị nghi; bật MFA chống phishing; bật `minimumReleaseAge` hoặc chính sách tương đương, và chặn script cài đặt mặc định.
4. **Kiểm lại:** `npm audit signatures` sạch; lockfile diff chỉ còn thay đổi có chủ đích; CI chặn PR đổi lockfile mà không ai review 💭.

### Câu hỏi hay gặp

**Q1. Có lockfile rồi, sao vẫn bị dính?**
Khi lockfile khớp `package.json`, cả `npm install` cũng cài đúng bản trong lockfile; chỉ khi lệch nó mới resolve bản mới và ghi lại lockfile ([npm install](https://docs.npmjs.com/cli/v12/commands/npm-install)). `npm ci` thì báo lỗi thay vì sửa lockfile, nên CI nên dùng nó. Bản độc thường lọt vào qua **commit đổi lockfile**: một lập trình viên chạy `npm update` hay một PR cập nhật dependency được merge đúng lúc bản độc vừa ra là đủ. Sâu kiểu Shai-Hulud còn lây qua **máy dev** (script cài đặt đánh cắp token), không cần vào bundle production.
- *Hỏi dồn:* "Ghim chính xác mọi phiên bản trong `package.json` có thay được lockfile?" → Không, phụ thuộc lồng vẫn trôi theo khoảng của package con; lockfile mới khóa cả cây 💭.

**Q2. SRI có cứu được vụ polyfill.io không?**
Polyfill.io sinh nội dung động theo header của request ([Sansec](https://sansec.io/research/polyfill-supply-chain-attack)), nên không gắn được một hash cố định; trong thực tế SRI không áp dụng được và cách sửa là bỏ hoặc tự host 💭. Với file tĩnh có phiên bản trên CDN, SRI đúng là lớp chặn khi CDN bị sửa nội dung.
- *Hỏi dồn:* "Vì sao SRI cần `crossorigin`?" → MDN: tài nguyên khác origin dùng SRI phải đi qua CORS; ở chế độ `no-cors` thì luôn thất bại.

**Q3. `npm audit` đỏ hàng trăm dòng, xử lý thế nào?**
Ưu tiên theo khả năng khai thác thật: dependency chạy ở production và nằm trên đường xử lý input, không phải công cụ build chỉ chạy lúc dev 💭. `--omit=dev` để bỏ dev dependency khỏi lần quét ([npm audit](https://docs.npmjs.com/cli/v12/commands/npm-audit)). Không chạy `audit fix --force` mù quáng.

### Bẫy và đánh đổi

- Bẫy: CI dùng `npm install`. Dùng `npm ci`.
- Bẫy: thêm script từ CDN công cộng không SRI, không ai sở hữu; domain có thể đổi chủ như polyfill.io.
- Bẫy: token npm dài hạn trong biến môi trường CI. Chuyển sang trusted publishing.
- Bẫy: tin `npm audit` sạch là an toàn; nó chỉ biết lỗ hổng **đã được báo cáo**, không biết bản độc vừa phát hành 💭.
- Đánh đổi: chặn script cài đặt và trễ phát hành làm chậm việc lấy bản vá khẩn; cần đường ngoại lệ có review 💭.

### Đọc sâu

- [CISA: Widespread Supply Chain Compromise Impacting npm Ecosystem](https://www.cisa.gov/news-events/alerts/2025/09/23/widespread-supply-chain-compromise-impacting-npm-ecosystem)
- [MDN: Subresource Integrity](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Subresource_Integrity)
- [OWASP: NPM Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/NPM_Security_Cheat_Sheet.html)

---

## 12. Rò rỉ dữ liệu và OWASP Top 10 ở góc frontend

### Cốt lõi

**Mọi thứ trong bundle là công khai.** Biến môi trường dành cho client được **thay cứng vào code lúc build**:

- Vite chỉ đưa biến có tiền tố `VITE_` ra client; giá trị được biên dịch vào mã nguồn lúc build, nên tài liệu dặn không đặt API key hay dữ liệu nhạy cảm vào biến `VITE_`, giữ secret ở backend hay serverless ([Vite env](https://vite.dev/guide/env-and-mode)).
- Next.js: biến không có `NEXT_PUBLIC_` chỉ có ở môi trường Node; biến có `NEXT_PUBLIC_` được inline vào JavaScript gửi xuống trình duyệt lúc `next build` và "đóng băng" từ đó ([Next.js env](https://nextjs.org/docs/app/guides/environment-variables)).

Hệ quả: key thanh toán, key AI, token quản trị không bao giờ được có tiền tố public. Key "công khai được" (key Maps giới hạn theo domain, key analytics) thì vẫn phải giới hạn ở phía nhà cung cấp 💭. Source map công khai cũng làm lộ mã nguồn gốc và chú thích; chỉ tải source map lên công cụ theo dõi lỗi, không phục vụ công khai 💭.

**PII trong log và analytics.** OWASP liệt kê dữ liệu thường **không** ghi thẳng vào log: định danh phiên (băm nếu cần theo dõi), access token, mật khẩu, PII nhạy cảm, userinfo trong URL và giá trị query nhạy cảm, giá trị trường form nhạy cảm, chuỗi kết nối DB, khóa mã hóa, dữ liệu thẻ, và dữ liệu người dùng chưa đồng ý thu thập ([OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)). Phía frontend, các ống rò hay gặp: URL có email hay token đi vào analytics page view; công cụ session replay ghi lại nội dung form; Sentry gửi breadcrumb chứa URL và body request. SDK Sentry có `beforeSend` (trả event đã sửa hoặc `null` để bỏ) và `beforeBreadcrumb` để lọc trước khi gửi ([Sentry options](https://docs.sentry.io/platforms/javascript/configuration/options/)).

**OWASP Top 10:2025** ([top10.owasp.org](https://top10.owasp.org/2025)) đọc từ góc frontend 💭:

| Mã | Tên | Frontend chạm vào ở đâu |
|---|---|---|
| A01 | Broken Access Control | Ẩn nút trên UI không phải phân quyền; server phải kiểm mọi request |
| A02 | Security Misconfiguration | Thiếu header, CORS phản chiếu origin, source map công khai |
| A03 | Software Supply Chain Failures | npm, CDN bên thứ ba (mục 11) |
| A04 | Cryptographic Failures | Thiếu HTTPS/HSTS, tự "mã hóa" trong JS với khóa nằm trong bundle |
| A05 | Injection | XSS, DOM XSS (mục 5) |
| A06 | Insecure Design | Token trong URL, OAuth implicit, tin dữ liệu client |
| A07 | Authentication Failures | Lưu token sai chỗ, phiên không thu hồi được (mục 3, 4) |
| A08 | Software or Data Integrity Failures | Script không SRI, deserialization không kiểm |
| A09 | Security Logging and Alerting Failures | Không có báo cáo CSP, log chứa PII |
| A10 | Mishandling of Exceptional Conditions | Thông báo lỗi lộ stack, nhánh lỗi bỏ qua kiểm quyền |

Ví dụ rằng "frontend" cũng có thể là bề mặt server: tháng 12/2025 React công bố **CVE-2025-55182**, lỗ hổng thực thi code từ xa không cần xác thực, CVSS 10.0, trong cách React giải mã payload gửi tới endpoint Server Function của React Server Components. Bản ảnh hưởng là 19.0, 19.1.0, 19.1.1, 19.2.0 của `react-server-dom-webpack`, `-parcel`, `-turbopack`, kéo theo các framework như Next.js, React Router; bản vá là 19.0.1, 19.1.2, 19.2.1. App React chỉ chạy phía client không bị ảnh hưởng ([react.dev](https://react.dev/blog/2025/12/03/critical-security-vulnerability-in-react-server-components)).

### Sơ đồ

```mermaid
flowchart TD
  ENV[".env: DB_URL, STRIPE_SECRET, VITE_API_URL"] --> B{"Có tiền tố public: VITE_ hoặc NEXT_PUBLIC_?"}
  B -->|"Có"| BUNDLE["Thay cứng vào bundle, ai cũng đọc được"]
  B -->|"Không"| SERVER["Chỉ ở server, BFF, serverless"]
  BUNDLE --> REVIEW{"Đây có phải secret?"}
  REVIEW -->|"Có"| LEAK["Rò rỉ: xoay vòng key ngay, chuyển sang server"]
  REVIEW -->|"Không: URL công khai, key bị giới hạn domain"| OK["Chấp nhận"]
```

```mermaid
flowchart LR
  E["Sự kiện trong trình duyệt: lỗi, page view, replay"] --> F["Lọc ở client: beforeSend, beforeBreadcrumb, che trường form"]
  F --> U["Bỏ query nhạy cảm, token, email khỏi URL"]
  U --> S["Gửi tới công cụ bên thứ ba"]
  S --> R["Lọc lần hai phía server của công cụ, thời hạn lưu"]
```

### Tình huống thực chiến

Đội nhận báo cáo: key API của dịch vụ AI xuất hiện trong file JS công khai, và hóa đơn tăng đột biến.

1. **Đo:** tải bundle production, tìm chuỗi đặc trưng của key (`grep -o "sk-[A-Za-z0-9]*" dist/assets/*.js`). Tìm trong code `import.meta.env.VITE_` và `process.env.NEXT_PUBLIC_`. Dùng công cụ quét secret trong repo và CI (GitHub Secret Scanning như CISA khuyên).
2. **Khoanh vùng:** biến `VITE_AI_KEY` được dùng để gọi thẳng API từ trình duyệt "cho nhanh".
3. **Sửa:** **xoay vòng key ngay** (key đã lộ là mất, xóa khỏi bundle không đủ); chuyển lời gọi sang một endpoint server có xác thực người dùng, giới hạn tần suất và hạn mức; thêm kiểm tra CI làm build thất bại nếu thấy mẫu secret trong `dist/` 💭.
4. **Kiểm lại:** grep bundle mới không còn key; key cũ đã bị thu hồi trả 401; theo dõi chi phí theo ngày.

### Câu hỏi hay gặp

**Q1. Obfuscate (làm rối) key trong bundle có được không?**
Không. Trình duyệt phải có giá trị thật để gửi đi, nên ai mở tab Network cũng thấy nó trong request. Secret thật phải ở server; client gọi server, server gọi bên thứ ba 💭.
- *Hỏi dồn:* "Firebase config hay Maps key trong bundle thì sao?" → Những key thiết kế để công khai, an toàn dựa vào luật truy cập phía server và giới hạn domain hoặc hạn mức ở nhà cung cấp, không dựa vào việc giấu 💭.

**Q2. Làm sao để PII không lọt vào công cụ theo dõi lỗi?**
Thu thập tối thiểu; lọc ở client trước khi gửi (`beforeSend`, `beforeBreadcrumb` của Sentry); bỏ token và email khỏi URL ngay từ thiết kế; che trường form trong session replay; đặt thời hạn lưu. OWASP Logging liệt kê đúng các loại dữ liệu cần loại bỏ hoặc che.

**Q3. Ẩn nút "Xóa" với người không phải admin đã đủ chưa?**
Không. Đó là trải nghiệm, không phải phân quyền (A01). Ai cũng gọi được API bằng `curl`; server phải kiểm quyền mọi request.

### Bẫy và đánh đổi

- Bẫy: xóa key khỏi code nhưng không xoay vòng; key vẫn nằm trong lịch sử git, cache CDN, bản build cũ.
- Bẫy: đưa ID người dùng, email vào URL (`/users/an@example.com`) rồi URL đi vào analytics và log.
- Bẫy: bật session replay mặc định ghi mọi input.
- Bẫy: `console.log` dữ liệu nhạy cảm để lại trong production 💭.
- Đánh đổi: thu ít dữ liệu hơn thì debug khó hơn; dùng ID giả danh (pseudonym) thay PII để vẫn nối được sự kiện 💭.

### Đọc sâu

- [OWASP Top 10:2025](https://top10.owasp.org/2025)
- [OWASP: Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
- [Vite: Env Variables and Modes](https://vite.dev/guide/env-and-mode)

---

## 13. Ôn nhanh 1 trang

| # | Câu then chốt | Trả lời một dòng |
|---|---|---|
| 1 | HTTP/2 hơn HTTP/1.1 ở đâu? | Nhị phân, multiplex trên một kết nối, nén header; HTTP/1.1 phải mở khoảng 6 kết nối mỗi origin. |
| 2 | HTTP/2 còn nghẽn đầu hàng không? | Còn ở tầng TCP: mất một gói làm mọi stream chờ. |
| 3 | HTTP/3 khác gì? | QUIC trên UDP, xử lý mất gói theo stream, TLS tích hợp, connection migration. |
| 4 | Trình duyệt biết có HTTP/3 bằng cách nào? | Header `Alt-Svc` từ response trước, hoặc bản ghi DNS HTTPS có `alpn` h3. |
| 5 | Server Push còn dùng không? | Chrome 106 tắt mặc định; dùng 103 Early Hints hoặc preload. |
| 6 | Rủi ro của 0-RTT? | Không forward secrecy, có thể bị phát lại; chỉ hợp request idempotent. |
| 7 | CORS bảo vệ ai? | Dữ liệu người dùng khỏi bị trang khác đọc; không bảo vệ server, request đơn giản vẫn tới. |
| 8 | Khi nào có preflight? | Phương thức khác GET/HEAD/POST, header không safelisted (như `Authorization`), `Content-Type` JSON. |
| 9 | Credential với CORS cần gì? | `credentials: "include"`, `Allow-Credentials: true`, origin cụ thể, không `*`. |
| 10 | Lỗi cấu hình CORS nguy hiểm nhất? | Phản chiếu mọi `Origin` kèm `Allow-Credentials: true`, hoặc cho phép `null`. |
| 11 | Trần `Access-Control-Max-Age`? | Mặc định 5 giây; Chromium trần 2 giờ, Firefox 24 giờ. |
| 12 | Lưu token ở đâu an toàn trước XSS? | Không chỗ nào trong trình duyệt; BFF giữ token ở server là an toàn nhất (RFC 10017). |
| 13 | JWT có bị đọc nội dung không? | Có; JWS chỉ ký, payload là base64url. |
| 14 | Implicit grant còn dùng không? | Không nên (RFC 9700); dùng authorization code + PKCE. |
| 15 | PKCE làm gì? | Gắn code với `code_verifier`; ai chặn code mà không có verifier thì không đổi được token. |
| 16 | Phương thức PKCE nên dùng? | `S256`: challenge là BASE64URL(SHA256(verifier)). |
| 17 | Refresh token cho SPA cần gì? | Xoay vòng hoặc gắn với người gửi (DPoP); xoay vòng không đủ nếu token mới nhất bị đánh cắp liên tục. |
| 18 | BFF chặn được gì, không chặn được gì? | Chặn mang token đi; không chặn XSS gửi request qua BFF bằng cookie nạn nhân. |
| 19 | Ba loại XSS? | Reflected, stored, DOM-based (một phần của Client XSS). |
| 20 | React escape đến đâu? | Giá trị trong JSX; React 19 chặn `href` `javascript:` nhưng không chặn `data:`; `dangerouslySetInnerHTML` không escape. |
| 21 | Hiển thị HTML người dùng thế nào? | DOMPurify với allowlist hẹp, không sửa chuỗi sau khi sanitize. |
| 22 | Strict CSP gồm gì? | `script-src 'nonce-…' 'strict-dynamic'; object-src 'none'; base-uri 'none'`, nonce mới mỗi response. |
| 23 | `strict-dynamic` làm gì? | Truyền niềm tin từ script có nonce sang script nó nạp; bỏ qua allowlist host. |
| 24 | Bật CSP không vỡ production? | `Content-Security-Policy-Report-Only` trước, gom báo cáo qua `report-to`, sửa rồi mới enforce. |
| 25 | Trusted Types làm gì? | Sink như `innerHTML` chỉ nhận đối tượng từ policy; chuỗi thì `TypeError`; Baseline 2026. |
| 26 | `SameSite=Lax` có thay CSRF token? | Không; chỉ là phòng thủ chiều sâu; `Lax` vẫn gửi cookie với điều hướng GET top-level. |
| 27 | Fetch Metadata chống CSRF thế nào? | Server chặn request `Sec-Fetch-Site: cross-site` không phải điều hướng GET. |
| 28 | XSS có vượt được CSRF token? | Có; XSS vô hiệu mọi biện pháp chống CSRF. |
| 29 | Chống clickjacking? | CSP `frame-ancestors`, không lùi về `default-src`, không chạy trong `<meta>`. |
| 30 | Chống open redirect? | Parse bằng `URL` rồi so `origin`; không dùng `startsWith`. |
| 31 | `postMessage` an toàn? | Kiểm `event.origin` và cú pháp dữ liệu; gửi với `targetOrigin` chính xác. |
| 32 | Prototype pollution sinh ra ở đâu? | Merge hoặc set theo đường dẫn ghi vào khóa `__proto__`; `JSON.parse` một mình không ô nhiễm. |
| 33 | Chống prototype pollution? | `Map`, `Object.create(null)`, chặn khóa đặc biệt, freeze prototype, validate schema. |
| 34 | HSTS preload đòi gì? | `max-age` ít nhất 31536000, `includeSubDomains`, `preload`. |
| 35 | Điểm yếu của HSTS? | Lần đầu truy cập chưa được bảo vệ; preload khắc phục. |
| 36 | `Referrer-Policy` mặc định? | `strict-origin-when-cross-origin`: khác origin chỉ gửi origin. |
| 37 | COOP gây hỏng gì? | `same-origin` cắt `window.opener` của popup OAuth; dùng `same-origin-allow-popups`. |
| 38 | `npm ci` khác `npm install`? | Cần lockfile, lỗi nếu lệch, không sửa lockfile, xóa `node_modules`. |
| 39 | SRI cần gì với CDN khác origin? | `integrity` + `crossorigin` + server trả header CORS. |
| 40 | Secret trong `VITE_` hay `NEXT_PUBLIC_`? | Bị thay cứng vào bundle công khai; secret chỉ ở server. |
| 41 | OWASP Top 10:2025 có hạng mục nào liên quan trực tiếp chuỗi cung ứng? | A03 Software Supply Chain Failures; ngoài ra có A10 Mishandling of Exceptional Conditions. |

---

## 14. Thuật ngữ Anh–Việt

| Thuật ngữ | Nghĩa tiếng Việt |
|---|---|
| Origin | Nguồn: bộ ba scheme, host, port |
| Site (same-site) | Theo registrable domain (eTLD+1); subdomain là cùng site; luật SameSite của cookie còn xét scheme (schemeful same-site) |
| Same-origin policy | Chính sách cùng nguồn: không cho script đọc dữ liệu khác origin |
| CORS | Chia sẻ tài nguyên khác nguồn: server cho phép origin khác đọc response |
| Preflight | Request `OPTIONS` hỏi trước khi gửi request thật |
| Credentialed request | Request mang theo cookie hoặc HTTP auth |
| Head-of-line blocking | Nghẽn đầu hàng: một phần chậm chặn mọi phần phía sau |
| Multiplexing | Ghép nhiều luồng trên một kết nối |
| QUIC | Giao thức truyền tải trên UDP, nền của HTTP/3 |
| 0-RTT / early data | Gửi dữ liệu ngay lượt đầu khi nối lại, có rủi ro phát lại |
| Forward secrecy | Lộ khóa dài hạn sau này không giải mã được phiên cũ |
| Replay attack | Tấn công phát lại gói tin đã ghi |
| Session fixation | Cố định phiên: ép nạn nhân dùng session ID kẻ tấn công biết trước |
| JWT, JWS, JWE | Token JSON; bản ký; bản mã hóa |
| OAuth 2.0 / OIDC | Giao thức ủy quyền / lớp xác thực trên OAuth |
| Authorization code | Mã tạm đổi lấy token |
| PKCE | Bằng chứng gắn code với client đã yêu cầu |
| Public / confidential client | Client không giữ được bí mật (SPA) / giữ được (server) |
| BFF (Backend for Frontend) | Server riêng của frontend, giữ token thay trình duyệt |
| Refresh token rotation | Xoay vòng refresh token mỗi lần dùng |
| Sender-constrained token, DPoP | Token gắn với khóa của người gửi |
| Session riding | Dùng phiên của nạn nhân để gửi request qua trình duyệt của họ |
| XSS (stored, reflected, DOM-based) | Chèn script: lưu trên server, phản chiếu ngay, qua DOM phía client |
| Source / sink | Nguồn dữ liệu không tin cậy / điểm ghi nguy hiểm |
| Output encoding | Mã hóa đầu ra theo ngữ cảnh hiển thị |
| Sanitization | Làm sạch HTML, bỏ phần nguy hiểm |
| CSP, nonce, strict-dynamic | Chính sách bảo mật nội dung; số dùng một lần; truyền niềm tin cho script con |
| Report-Only | Chế độ chỉ báo cáo, không chặn |
| Trusted Types | Kiểu tin cậy: sink chỉ nhận đối tượng do policy tạo |
| CSRF | Giả mạo request từ site khác |
| Synchronizer token / double-submit cookie | Token đồng bộ theo phiên / so cookie với header |
| Fetch Metadata (`Sec-Fetch-*`) | Header trình duyệt cho biết request đến từ đâu, kiểu gì |
| Clickjacking | Lừa bấm qua iframe trong suốt |
| Open redirect | Chuyển hướng tới URL tùy ý do input quyết định |
| Prototype pollution | Ô nhiễm prototype chung của object |
| Gadget | Đoạn code hợp lệ bị lợi dụng để biến ô nhiễm thành tấn công |
| HSTS, preload list | Ép dùng HTTPS; danh sách cài sẵn trong trình duyệt |
| SSL stripping | Hạ cấp kết nối xuống HTTP ở lần đầu |
| MIME sniffing | Trình duyệt tự đoán kiểu nội dung |
| COOP / COEP / CORP | Chính sách cách ly cửa sổ / nhúng / tài nguyên khác origin |
| XS-Leaks | Rò rỉ thông tin giữa các site qua kênh phụ |
| Browsing context group (BCG) | Nhóm ngữ cảnh duyệt có thể tham chiếu nhau |
| Permissions-Policy | Chính sách bật tắt tính năng trình duyệt cho trang và iframe |
| Supply chain attack | Tấn công chuỗi cung ứng qua dependency hoặc CDN |
| Lockfile | File khóa phiên bản toàn bộ cây dependency |
| Provenance, trusted publishing | Chứng thực nguồn gốc bản build; phát hành từ CI bằng OIDC |
| SRI (Subresource Integrity) | Kiểm tính toàn vẹn tài nguyên bằng hash |
| PII | Thông tin định danh cá nhân |
| Secret | Bí mật: key, token, mật khẩu |
| Defense in depth | Phòng thủ nhiều lớp |
