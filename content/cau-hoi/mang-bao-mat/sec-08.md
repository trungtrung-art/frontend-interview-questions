---
id: sec-08
mang: mang-bao-mat
tang: sau
tags: [hsts, preload, https, security-headers, rollout]
lien-quan: [web-06, sec-06]
cap-nhat: 2026-12-14
---

:::vi
# Công cụ quét báo thiếu HSTS trước ngày ra mắt: vì sao không bật ngay includeSubDomains; preload, và lộ trình bật an toàn
## Tình huống
Đề bài: một tuần trước ngày ra mắt `app.example.com`, công cụ quét header bảo mật chấm điểm thấp vì thiếu `Strict-Transport-Security`. Trưởng nhóm đề xuất thêm ngay `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` vào reverse proxy của `example.com` và `app.example.com`, rồi gửi domain lên danh sách preload trong hôm nay "cho chắc".

Đề bài cho thêm: công ty có wiki nội bộ `wiki.corp.example.com` chỉ chạy HTTP trong mạng văn phòng, một máy in quản trị qua `http://printer.office.example.com`, và một service dashboard nội bộ chạy HTTP ở `app.example.com:8080`.
## Câu hỏi
HSTS chặn được gì và còn hở ở đâu? Đề xuất bật ngay `includeSubDomains; preload` sai ở đâu, và bạn bật HSTS theo lộ trình nào, quay lui thế nào nếu có sự cố?
## Sơ đồ
Lần đầu truy cập chưa có [[HSTS]] thì request HTTP đầu tiên vẫn hở; từ lần sau trình duyệt tự đổi sang HTTPS trước khi gửi {e1}:

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant M as Kẻ chặn giữa đường
  participant S as app.example.com
  Note over B,S: Lần đầu, chưa biết HSTS, không preload
  B->>M: GET http://app.example.com
  M-->>B: Có thể giữ người dùng ở HTTP hoặc trả trang giả
  Note over B,S: Đã nhận HSTS qua HTTPS trước đó
  B->>B: Đổi scheme sang https trước khi gửi
  B->>S: GET https://app.example.com
  S-->>B: Strict-Transport-Security max-age=2592000, includeSubDomains
```

Lộ trình bật theo từng nấc, mỗi nấc chờ hết `max-age` rồi mới lên nấc sau {e2}:

```mermaid
flowchart LR
  A["Kiểm kê mọi subdomain, kể cả nội bộ"] --> B["max-age=300, includeSubDomains"]
  B --> C["max-age=604800, includeSubDomains"]
  C --> D["max-age=2592000, includeSubDomains"]
  D --> E["max-age dài, ví dụ 31536000"]
  E -.->|"chỉ khi chắc chắn lâu dài"| F["preload và gửi lên hstspreload.org"]
  B -->|"có trang vỡ"| R["Sửa, hoặc gửi max-age=0 qua HTTPS"]
  C -->|"có trang vỡ"| R
```
## Cách xử lý
**1. Đo.** Chạy `curl -sI` trên `http://` và `https://` của `example.com`, `www.example.com`, `app.example.com`, một asset tĩnh và một response API. Ghi lại response HTTP có chuyển hướng vĩnh viễn (như `301`) sang HTTPS không, và response HTTPS có header HSTS không {e1}. Kiểm kê mọi subdomain, kể cả subdomain nội bộ không công khai, vì khuyến nghị triển khai của hstspreload.org yêu cầu kiểm hết subdomain và subdomain lồng nhau trước khi bật {e2}. Trên Chrome, `chrome://net-internals/#hsts` cho tra một domain trong danh sách preload hiện tại của Chrome {e2}.

**2. Khoanh vùng: HSTS chặn gì, đề xuất hỏng ở đâu.**

- *Chặn gì.* Với host đã biết là HSTS, trình duyệt đổi `http` thành `https` trước khi tải, và không cho người dùng bấm vượt qua lỗi TLS như chứng chỉ sai {e1}. hstspreload.org liệt kê ba loại tấn công của [[On-path attacker]] mà HSTS chặn: lộ lịch sử duyệt qua URL HTTP, hạ cấp giao thức bằng cách viết lại redirect, và chiếm hay chèn cookie trên request HTTP {e2}.
- *Còn hở ở đâu.* HSTS chỉ có hiệu lực sau khi trình duyệt đã có ít nhất một kết nối HTTPS tới host và nhận header; request HTTP đầu tiên trước đó vẫn dễ bị tấn công mạng {e1}. Header gửi qua HTTP bị trình duyệt bỏ qua {e1}.
- *`includeSubDomains` làm vỡ gì.* Chính sách áp cho mọi subdomain {e1}. Nếu `example.com` gửi `includeSubDomains`, thì `wiki.corp.example.com` và `printer.office.example.com` chỉ chạy HTTP sẽ bị trình duyệt ép sang HTTPS và không mở được {e1} {e2}.
- *Cổng cũng bị ảnh hưởng.* HSTS áp cho mọi cổng của host; với URL có cổng khác 80, trình duyệt giữ nguyên cổng nhưng kết nối bằng HTTPS {e1}. Vậy dashboard HTTP ở `app.example.com:8080` cũng hỏng ngay khi `app.example.com` gửi HSTS, kể cả không có `includeSubDomains` {e1}.
- *`preload` làm vỡ lâu dài.* Danh sách preload được cài cứng trong mã nguồn Chrome; mục mới có thể mất vài tháng mới tới bản stable, và gỡ ra cũng mất vài tháng để tới người dùng {e2}. hstspreload.org cảnh báo rằng preload áp cho mọi subdomain, kể cả subdomain nội bộ không công khai {e2}.

**3. Sửa theo lộ trình.**

- Gửi header ở một chỗ duy nhất (reverse proxy hay middleware) cho mọi response HTTPS, kể cả `www`. MDN khuyên mỗi subdomain vẫn tự gửi header dù domain cha có `includeSubDomains`, vì trình duyệt có thể truy cập subdomain trước domain cha {e1}.
- Port 80 chỉ trả chuyển hướng vĩnh viễn sang HTTPS, và response chuyển hướng đó không kèm HSTS {e1}.
- Đưa các dịch vụ HTTP nội bộ lên HTTPS hoặc dời chúng ra khỏi cây `example.com` trước khi bật `includeSubDomains`; dời domain là gợi ý thiết kế, chưa đối chiếu với nguồn {e3}.
- Tăng `max-age` theo nấc mà hstspreload.org gợi ý: 300 giây (5 phút), 604800 giây (1 tuần), 2592000 giây (1 tháng), mỗi nấc theo dõi trang vỡ và số liệu (traffic, doanh thu), sửa lỗi rồi chờ hết `max-age` của nấc đó mới lên nấc sau {e2}. Có thể thử các nấc đầu với một nhóm nhân viên hay người dùng beta trước {e2}.
- Chỉ thêm `preload` khi chắc chắn mọi subdomain hỗ trợ HTTPS lâu dài. Điều kiện của hstspreload.org: chứng chỉ hợp lệ, chuyển hướng HTTP sang HTTPS trên cùng host, mọi subdomain chạy HTTPS, và header trên domain gốc có `max-age` ít nhất 31536000 giây cùng `includeSubDomains` và `preload` {e2}.

**4. Kiểm lại.** Chạy lại `curl -sI` trên mọi host; mở các subdomain nội bộ từ một máy đã nhận header để chắc chúng không bị khóa; theo dõi lỗi kết nối và traffic qua từng nấc như hstspreload.org gợi ý {e2}. Ở mỗi nấc, xóa trạng thái HSTS của domain trong `chrome://net-internals/#hsts` trên máy thử để kiểm lại hành vi lần truy cập đầu; thao tác này là kinh nghiệm thực hành, chưa đối chiếu với tài liệu Chrome {e3}.
## Bẫy: cách sửa hiển nhiên mà sai
**Bật ngay `max-age` 2 năm, `includeSubDomains` và `preload`.** Mỗi lần nhận header, trình duyệt cộng `max-age` vào thời điểm hiện tại để tính hạn {e1}. Nên một máy đã nhận header với `max-age` 2 năm sẽ khóa các subdomain HTTP suốt khoảng đó, trừ khi site gửi được `max-age=0` qua HTTPS tới đúng trình duyệt đó {e1}. Gửi thêm `preload` là xin vào danh sách preload, và hstspreload.org nói đã vào thì không dễ gỡ, gỡ mất vài tháng và không bảo đảm cho trình duyệt khác Chrome {e2}. Trang này còn kể họ thường xuyên nhận email của những người bật thử HSTS như vậy rồi phát hiện mình đã vào danh sách preload khi vẫn còn subdomain không chạy được HTTPS {e2}.

**Bỏ header đi khi có sự cố.** Response không có header thì chính sách cũ vẫn còn tới khi hết hạn {e1}. Muốn tắt phải gửi `max-age=0`, chỉ có tác dụng khi trình duyệt gửi request HTTPS và nhận header đó, và theo thiết kế không thể tắt HSTS qua HTTP {e1}.

**Gửi HSTS trên response HTTP cho "đủ chỗ".** Trình duyệt bỏ qua header nhận qua HTTP, để kẻ chặn giữa đường không sửa được nó {e1}.
## Đánh đổi
- **HSTS khóa luôn đường lui khi chứng chỉ lỗi.** Trình duyệt không cho bấm vượt lỗi TLS với host HSTS {e1}. Chứng chỉ hết hạn vì quên gia hạn sẽ làm người dùng không vào được site cho tới khi sửa xong, nên gia hạn tự động và cảnh báo hạn chứng chỉ trở thành bắt buộc; đây là nhận định vận hành {e3}.
- **Preload đổi ít lợi ích lấy nhiều ràng buộc.** hstspreload.org ghi rằng nhiều trình duyệt (Chrome, Safari) tự nâng mọi điều hướng HTTP lên HTTPS bất kể HSTS, nên lợi ích của preload là nhỏ so với HSTS, và trang này khuyên dùng HSTS nhưng không khuyên preload {e2}.
- **`includeSubDomains` ép cả hạ tầng nội bộ.** Lợi ích là phủ cả subdomain mà người dùng chưa từng ghé {e1}. Cái giá là mọi dịch vụ dưới domain, kể cả thiết bị văn phòng, phải có HTTPS {e2}.
- **Không bật HSTS** chỉ hợp lý khi site còn phục vụ nội dung bắt buộc qua HTTP. Với một app đăng nhập, khoảng hở ở redirect đầu tiên là đủ để kẻ tấn công mạng hạ cấp kết nối {e2}.
## Câu đào sâu
- **`example.com` đã gửi `includeSubDomains`, vì sao `www.example.com` vẫn phải gửi header?** Nếu mọi link đều trỏ thẳng tới `www.example.com` thì trình duyệt không bao giờ thấy header của `example.com` {e1}. Vì vậy `www` cũng nên tự gửi header {e1}.
- **Có `max-age` 1 năm thì người dùng đều đặn quay lại có bao giờ hết hạn không?** Không: mỗi response có header đẩy hạn ra xa thêm, nên dùng `max-age` cố định có thể làm HSTS không bao giờ hết hạn với người dùng quay lại thường xuyên {e1}.
- **Kẻ tấn công trên Wi-Fi giả có chứng chỉ giả thì sao?** Với host đã là HSTS, trình duyệt dùng HTTPS ngay, thấy chứng chỉ không hợp lệ thì báo lỗi và không cho người dùng bỏ qua, nên người dùng không gửi mật khẩu cho kẻ tấn công {e1}.
- **HSTS đã có, `upgrade-insecure-requests` hay [[HSTS preload list]] còn cần không?** Preload chỉ giải quyết lần truy cập đầu, và hstspreload.org nói lợi ích đó nhỏ vì nhiều trình duyệt đã tự nâng điều hướng HTTP lên HTTPS {e2}. Còn tài nguyên HTTP nhúng trong trang (mixed content) là chuyện của CSP, không phải HSTS; phần này nằm ngoài câu và chưa đối chiếu nguồn {e3}.
- **Một subdomain thật sự không thể chạy HTTPS sau khi đã preload thì làm gì?** Gửi yêu cầu gỡ qua trang removal của hstspreload.org; họ thường chấp nhận khi có lý do kỹ thuật hay chi phí rõ ràng, nhưng thay đổi mất vài tháng mới tới người dùng Chrome và không bảo đảm cho trình duyệt khác {e2}.
## Trả lời mẫu 60 giây
HSTS làm trình duyệt tự đổi http sang https trước khi gửi và không cho bấm vượt lỗi chứng chỉ, nhưng chỉ sau khi đã nhận header qua HTTPS một lần, nên request đầu tiên vẫn hở {e1}. Tôi đo bằng curl trên mọi host và kiểm kê mọi subdomain, kể cả nội bộ {e2}. Bật ngay includeSubDomains và preload là sai: wiki và máy in chạy HTTP sẽ không mở được, HSTS áp cho mọi cổng nên dashboard ở cổng 8080 cũng hỏng, và bỏ header không tắt được chính sách cũ {e1}. Tôi tăng max-age theo nấc 5 phút, 1 tuần, 1 tháng, chờ hết mỗi nấc và theo dõi lỗi {e2}. Quay lui bằng max-age bằng 0 qua HTTPS {e1}. Preload tôi chỉ cân nhắc sau cùng, vì gỡ mất vài tháng và hstspreload.org nói lợi ích của nó nhỏ {e2}.
:::

:::en
# A header scanner flags missing HSTS a week before launch: why not turn on includeSubDomains; preload right away, and a safe rollout path
## Scenario
The setup: one week before launching `app.example.com`, a security header scanner gives a low score because `Strict-Transport-Security` is missing. The team lead proposes adding `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` to the reverse proxy for `example.com` and `app.example.com` right away, and submitting the domain to the preload list today "to be safe".

The setup adds: the company has an internal wiki at `wiki.corp.example.com` that only runs HTTP on the office network, a printer administered at `http://printer.office.example.com`, and an internal dashboard service running HTTP at `app.example.com:8080`.
## Question
What does HSTS block, and where is it still open? What is wrong with turning on `includeSubDomains; preload` right away, what rollout path would you use for HSTS, and how do you roll back if something breaks?
## Diagram
On a first visit without [[HSTS]] the first HTTP request is still exposed; afterwards the browser switches to HTTPS before sending anything {e1}:

```mermaid
sequenceDiagram
  participant B as Browser
  participant M as On-path attacker
  participant S as app.example.com
  Note over B,S: First visit, HSTS unknown, no preload
  B->>M: GET http://app.example.com
  M-->>B: Can keep the user on HTTP or serve a fake page
  Note over B,S: HSTS already received over HTTPS
  B->>B: Switch the scheme to https before sending
  B->>S: GET https://app.example.com
  S-->>B: Strict-Transport-Security max-age=2592000, includeSubDomains
```

The staged rollout, waiting out each `max-age` before moving to the next step {e2}:

```mermaid
flowchart LR
  A["Inventory every subdomain, including internal ones"] --> B["max-age=300, includeSubDomains"]
  B --> C["max-age=604800, includeSubDomains"]
  C --> D["max-age=2592000, includeSubDomains"]
  D --> E["Long max-age, for example 31536000"]
  E -.->|"only when sure for the long term"| F["preload and submit to hstspreload.org"]
  B -->|"broken pages"| R["Fix, or send max-age=0 over HTTPS"]
  C -->|"broken pages"| R
```
## How to approach it
**1. Measure.** Run `curl -sI` against `http://` and `https://` for `example.com`, `www.example.com`, `app.example.com`, a static asset and an API response. Record whether the HTTP response does a permanent redirect (such as `301`) to HTTPS, and whether the HTTPS response carries the HSTS header {e1}. Inventory every subdomain, including internal ones that are not publicly accessible, because hstspreload.org's deployment recommendations say to examine all subdomains and nested subdomains before enabling it {e2}. In Chrome, `chrome://net-internals/#hsts` lets you look up a domain in Chrome's current preload list {e2}.

**2. Narrow it down: what HSTS blocks, and where the proposal breaks.**

- *What it blocks.* For a known HSTS host, the browser replaces `http` with `https` before loading, and does not let the user click through TLS errors such as an invalid certificate {e1}. hstspreload.org lists three attacks by an [[On-path attacker]] that HSTS protects against: browsing history leaks through HTTP URLs, protocol downgrades by rewriting the redirect, and cookie hijacking or injection on HTTP requests {e2}.
- *Where it is still open.* HSTS does not take effect until the browser has made at least one HTTPS connection to the host and received the header; the first HTTP request before that is still vulnerable to network attacks {e1}. A header sent over HTTP is ignored by the browser {e1}.
- *What `includeSubDomains` breaks.* The policy applies to every subdomain {e1}. If `example.com` sends `includeSubDomains`, then `wiki.corp.example.com` and `printer.office.example.com`, which only run HTTP, get forced to HTTPS by the browser and stop loading {e1} {e2}.
- *Ports are affected too.* HSTS applies to all ports of the host; for a URL with a port other than 80, the browser keeps the port but connects with HTTPS {e1}. So the HTTP dashboard at `app.example.com:8080` breaks as soon as `app.example.com` sends HSTS, even without `includeSubDomains` {e1}.
- *What `preload` breaks for a long time.* The preload list is hardcoded into the Chrome source code; new entries can take several months to reach the stable version, and removals also take months to reach users {e2}. hstspreload.org warns that preloading applies to all subdomains, including internal subdomains that are not publicly accessible {e2}.

**3. Fix it along a rollout path.**

- Send the header from one place (a reverse proxy or middleware) on every HTTPS response, including `www`. MDN recommends that each subdomain sends the header itself even if the parent domain uses `includeSubDomains`, because the browser may contact a subdomain before the parent domain {e1}.
- Port 80 only returns a permanent redirect to HTTPS, and that redirect response does not include HSTS {e1}.
- Move internal HTTP services to HTTPS or out of the `example.com` tree before enabling `includeSubDomains`; moving domains is a design suggestion not checked against a source {e3}.
- Ramp up `max-age` in the stages hstspreload.org suggests: 300 seconds (5 minutes), 604800 seconds (1 week), 2592000 seconds (1 month), watching for broken pages and metrics (traffic, revenue) at each stage, fixing problems and waiting the full `max-age` of that stage before moving on {e2}. You can try the first stages on a group of employees or beta users first {e2}.
- Only add `preload` once you are sure every subdomain supports HTTPS for the long term. hstspreload.org's requirements: a valid certificate, an HTTP-to-HTTPS redirect on the same host, HTTPS on all subdomains, and a header on the base domain with `max-age` of at least 31536000 seconds plus `includeSubDomains` and `preload` {e2}.

**4. Verify.** Rerun `curl -sI` against every host; open the internal subdomains from a machine that has received the header to make sure they are not locked out; watch connection errors and traffic through each stage as hstspreload.org suggests {e2}. At each stage, delete the domain's HSTS state in `chrome://net-internals/#hsts` on a test machine to recheck the first-visit behaviour; this is a practical habit, not checked against Chrome documentation {e3}.
## Trap: the obvious fix that is wrong
**Turning on a 2-year `max-age`, `includeSubDomains` and `preload` immediately.** Every time the browser receives the header, it computes the expiry by adding `max-age` to the current time {e1}. So a machine that received a 2-year `max-age` keeps the HTTP subdomains locked out for that whole period, unless the site manages to send `max-age=0` over HTTPS to that same browser {e1}. Adding `preload` asks for inclusion in the preload list, and hstspreload.org says inclusion cannot easily be undone, removal takes months and there are no guarantees for browsers other than Chrome {e2}. The site also says it gets regular emails from operators who tried out HSTS this way and found themselves on the preload list while some subdomains could not support HTTPS {e2}.

**Removing the header when something breaks.** A response without the header leaves the previous policy in effect until it expires {e1}. To turn it off you must send `max-age=0`, which only takes effect once the browser makes an HTTPS request and receives that header, and by design you cannot disable HSTS over HTTP {e1}.

**Sending HSTS on HTTP responses "for completeness".** The browser ignores the header when received over HTTP, so an on-path attacker cannot tamper with it {e1}.
## Trade-offs
- **HSTS also removes the way out when a certificate breaks.** The browser does not let users click through TLS errors on an HSTS host {e1}. A certificate that expires because nobody renewed it locks users out of the site until it is fixed, so automatic renewal and certificate expiry alerts become mandatory; this is an operational observation {e3}.
- **Preload trades little benefit for many constraints.** hstspreload.org says that many browsers (Chrome, Safari) automatically upgrade all HTTP navigations to HTTPS regardless of HSTS, so the benefit of preloading is minimal compared to HSTS, and the site recommends HSTS but not preloading {e2}.
- **`includeSubDomains` forces internal infrastructure too.** The benefit is covering subdomains users have never visited {e1}. The cost is that every service under the domain, office devices included, must have HTTPS {e2}.
- **Not enabling HSTS** only makes sense while the site still has to serve content over HTTP. For an app with login, the gap at the first redirect is enough for a network attacker to downgrade the connection {e2}.
## Follow-up questions
- **`example.com` already sends `includeSubDomains`, why must `www.example.com` still send the header?** If every link goes straight to `www.example.com`, the browser never sees `example.com`'s header {e1}. So `www` should send the header itself {e1}.
- **With a 1-year `max-age`, does it ever expire for users who come back regularly?** No: every response with the header pushes the expiry further out, so a fixed `max-age` can keep HSTS from ever expiring for regular visitors {e1}.
- **What if an attacker on a rogue Wi-Fi has a fake certificate?** For a host already known as HSTS, the browser goes straight to HTTPS, shows an invalid certificate error and does not let the user bypass it, so the user does not hand the password to the attacker {e1}.
- **With HSTS in place, do you still need `upgrade-insecure-requests` or the [[HSTS preload list]]?** Preload only covers the first visit, and hstspreload.org says that benefit is small because many browsers already upgrade HTTP navigations to HTTPS {e2}. HTTP resources embedded in a page (mixed content) are a CSP matter, not HSTS; that is outside this question and not checked against a source {e3}.
- **A subdomain truly cannot run HTTPS after preloading: what now?** Request removal through hstspreload.org's removal form; they generally honor requests with strong technical or cost reasons, but the change takes months to reach Chrome users and there are no guarantees for other browsers {e2}.
## 60-second model answer
HSTS makes the browser switch http to https before sending and refuse to let users click through certificate errors, but only after it has received the header over HTTPS once, so the very first request is still exposed {e1}. I measure with curl on every host and inventory every subdomain, internal ones included {e2}. Turning on includeSubDomains and preload right away is wrong: the HTTP wiki and printer stop loading, HSTS applies to every port so the dashboard on port 8080 breaks too, and removing the header does not cancel the old policy {e1}. I ramp up max-age in stages of 5 minutes, 1 week and 1 month, waiting out each stage and watching for errors {e2}. I roll back by sending max-age=0 over HTTPS {e1}. Preload comes last, if at all, because removal takes months and hstspreload.org says its benefit is small {e2}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security
  ghi-chu: "MDN Strict-Transport-Security: trình duyệt thay http bằng https trước khi tải, áp cho mọi cổng, không cho bấm vượt lỗi TLS; header qua HTTP bị bỏ qua; mỗi lần nhận header thì hạn = hiện tại + max-age, thiếu header thì chính sách cũ còn tới hạn, tắt bằng max-age=0 chỉ qua HTTPS; includeSubDomains áp cho subdomain, mỗi subdomain nên tự gửi header; HTTP nên trả redirect vĩnh viễn (như 301) không kèm HSTS; điểm yếu là lần đầu chưa có kết nối HTTPS; preload đòi max-age ít nhất 31536000 và includeSubDomains."
- id: e2
  loai: nguon
  url: https://hstspreload.org/
  ghi-chu: "hstspreload.org: HSTS chặn lộ lịch sử, hạ cấp giao thức, chiếm cookie; khuyến nghị kiểm mọi subdomain kể cả nội bộ, tăng max-age theo nấc 300, 604800, 2592000 và chờ hết mỗi nấc; điều kiện preload; danh sách cài cứng trong Chrome, mất vài tháng tới bản stable; nhiều trình duyệt tự nâng điều hướng HTTP nên lợi ích preload nhỏ, HSTS được khuyên còn preload thì không; gỡ khỏi danh sách mất vài tháng; tra danh sách preload hiện tại của Chrome ở chrome://net-internals/#hsts."
- id: e3
  loai: chua-kiem
  ghi-chu: Nhận định vận hành và gợi ý thiết kế (dời dịch vụ HTTP nội bộ khỏi cây domain, xóa trạng thái HSTS trên máy thử để kiểm lần truy cập đầu, gia hạn chứng chỉ tự động, mixed content thuộc CSP), chưa đối chiếu với một nguồn cụ thể.
:::
