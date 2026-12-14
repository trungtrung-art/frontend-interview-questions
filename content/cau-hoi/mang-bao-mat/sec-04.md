---
id: sec-04
mang: mang-bao-mat
tang: sau
tags: [csp, strict-csp, nonce, strict-dynamic, trusted-types]
lien-quan: [sec-03, js-19]
cap-nhat: 2026-12-14
---

:::vi
# CSP hiện tại là danh sách host kèm 'unsafe-inline': triển khai strict CSP với nonce và Trusted Types mà không làm vỡ production
## Tình huống
Đề bài: sau sự cố XSS, team kiểm lại [[CSP]] đang chạy và thấy `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://cdn.chat-widget.example https://cdn.jsdelivr.net`. Ứng dụng render HTML ở server, dùng Google Tag Manager, một chat widget của bên thứ ba, vài template cũ còn `onclick="..."` inline, và một thư viện biểu đồ cũ gọi `eval`. Một số trang marketing được cache HTML ở CDN.

Trưởng nhóm muốn "bật CSP cho chặt" nhưng không được làm vỡ production. Một thành viên đề xuất chỉ cần bỏ `cdn.jsdelivr.net` khỏi danh sách và giữ phần còn lại.
## Câu hỏi
Vì sao CSP kiểu danh sách host này gần như không chặn được XSS, strict CSP trông thế nào, triển khai nó ra sao cho an toàn, và Trusted Types thêm được gì?
## Sơ đồ
Trình duyệt quyết định cho script chạy hay không dưới strict CSP:

```mermaid
flowchart TD
  R["Server render HTML"] --> N["Sinh nonce mới cho response này"]
  N --> H["Header CSP: script-src nonce và strict-dynamic"]
  N --> T["Gắn nonce vào mọi thẻ script hợp lệ"]
  H --> B["Trình duyệt parse trang"]
  T --> B
  B --> Q{"Script này có nonce khớp?"}
  Q -->|"Có"| RUN["Chạy"]
  Q -->|"Không, nhưng do script tin cậy nạp vào"| RUN
  Q -->|"Không: inline bị chèn, onclick, javascript URL"| BLOCK["Chặn và gửi báo cáo vi phạm"]
```

Lộ trình triển khai không làm vỡ production:

```mermaid
stateDiagram-v2
  [*] --> KiemKe: liệt kê inline script, handler inline, eval
  KiemKe --> ReportOnly: bật CSP Report-Only bản strict, gom báo cáo
  ReportOnly --> SuaCode: thêm nonce, bỏ onclick inline, bỏ eval
  SuaCode --> ReportOnly: còn vi phạm hợp lệ
  SuaCode --> Enforce: báo cáo sạch qua một chu kỳ phát hành
  Enforce --> TrustedTypes: thêm require-trusted-types-for ở Report-Only
  TrustedTypes --> [*]: bật thật
```
## Cách xử lý
**1. Đo.** Bật header `Content-Security-Policy-Report-Only` với chính sách strict, song song với CSP cũ đang chạy. Ở chế độ report-only, CSP không chặn gì nhưng trình duyệt vẫn ghi lỗi ra console và gửi báo cáo vi phạm, nên thấy được cái gì sẽ vỡ {e1}. Báo cáo được gửi tới endpoint khai bằng header `Reporting-Endpoints` và chọn bằng directive `report-to`; `report-uri` đã deprecated và đang được `report-to` thay thế {e3}. Report-Only phải đặt bằng header, vì thẻ `<meta>` không hỗ trợ nó {e3}.

**2. Khoanh vùng.** Vì sao CSP hiện tại yếu: web.dev nói CSP kiểu danh sách host cần tùy biến nhiều và kẻ tấn công vượt được {e1}. Có `'unsafe-inline'` thì script inline bị chèn vào vẫn chạy, nên chính sách này gần như vô dụng với XSS kiểu chèn thẻ; nhận định này là suy luận từ ý nghĩa của từ khóa {e8}. Bỏ một host khỏi danh sách không đổi được điều đó. Chia báo cáo vi phạm theo nhóm:

- Script inline không có nonce trong template cũ.
- Handler inline như `onclick=`: strict CSP chặn handler sự kiện inline và URL `javascript:` {e1}.
- `eval` trong thư viện biểu đồ: strict CSP không cho, trừ khi thêm `'unsafe-eval'`, và web.dev nói từ khóa này làm chính sách kém an toàn hơn {e1}.
- Script do GTM và chat widget nạp: `'strict-dynamic'` truyền niềm tin từ script có nonce sang mọi script nó nạp {e2}.

**3. Sửa.**

- **Chính sách strict dựa trên [[Nonce]].** `script-src 'nonce-{RANDOM}' 'strict-dynamic'; object-src 'none'; base-uri 'none'` {e1}. Nonce phải là giá trị ngẫu nhiên mạnh, lý tưởng từ 128 bit, sinh mới cho mỗi response và mã hóa base64 {e1}. Với `'strict-dynamic'`, mọi allowlist host và các từ khóa như `'self'`, `'unsafe-inline'` bị bỏ qua {e2}. `object-src 'none'` tắt plugin, `base-uri 'none'` chặn việc chèn thẻ `<base>` {e1}.
- **Tương thích trình duyệt cũ.** Thêm `https:` làm dự phòng cho Safari bản cũ chưa hỗ trợ `'strict-dynamic'`, và `'unsafe-inline'` cho trình duyệt rất cũ; mọi trình duyệt gần đây bỏ qua `'unsafe-inline'` khi có nonce hoặc hash {e1}.

```js
import { randomBytes } from 'node:crypto';

export function cspMiddleware(req, res, next) {
  const nonce = randomBytes(16).toString('base64');          // 128 bit, mới cho mỗi response
  res.locals.nonce = nonce;                                  // template gắn vào <script nonce>
  res.setHeader('Content-Security-Policy',
    `script-src 'nonce-${nonce}' 'strict-dynamic' https: 'unsafe-inline'; ` +
    `object-src 'none'; base-uri 'none'; frame-ancestors 'none'; report-to csp`);
  res.setHeader('Reporting-Endpoints', 'csp="https://example.com/csp-reports"');
  next();
}
```

- **Sửa code theo nhóm báo cáo.** Gắn nonce vào thẻ script của framework và vào snippet nạp GTM; chuyển `onclick` sang `addEventListener`, vì CSP cho phép handler đăng ký bằng JavaScript {e1}. Thay thư viện biểu đồ dùng `eval` thay vì thêm `'unsafe-eval'` {e1}.
- **Trang HTML được cache ở CDN.** Dùng CSP dựa trên hash cho trang tĩnh hoặc trang cần cache {e1}. Nonce cố định nằm trong HTML đã cache thì mọi người dùng nhận cùng một nonce, trái với yêu cầu sinh mới cho mỗi response {e1}.

**4. Kiểm lại.** Khi báo cáo sạch qua một chu kỳ phát hành, chuyển sang header `Content-Security-Policy` thật; chọn mốc một chu kỳ phát hành là nhận định kinh nghiệm {e8}. Trên staging, chèn thử một `<img src=x onerror=...>` và một script inline không nonce: cả hai phải bị chặn và có báo cáo vi phạm {e1}. Kiểm chính sách bằng CSP Evaluator hoặc Lighthouse như web.dev gợi ý {e1}. Sau phát hành, theo dõi số báo cáo vi phạm theo ngày để bắt script hợp lệ bị chặn ngoài ý muốn {e8}.

**5. Bước tiếp: [[Trusted Types]].** Thêm `require-trusted-types-for 'script'` ở Report-Only trước. Khi directive này có hiệu lực, gán chuỗi vào các API nguy hiểm như `innerHTML` sẽ ném exception, và code phải đưa vào một giá trị trusted type {e5}. Directive `trusted-types` liệt kê tên policy được phép, `createPolicy()` với tên không có trong danh sách sẽ ném exception {e4}. Trusted Types là Baseline 2026, chạy trên các trình duyệt chính bản mới từ tháng 2 năm 2026 {e4}.
## Bẫy: cách sửa hiển nhiên mà sai
**Thêm `'unsafe-inline'` hay `'unsafe-eval'` cho hết lỗi.** Khi đã có nonce thì trình duyệt mới bỏ qua `'unsafe-inline'` {e1}. Nhưng nếu ai đó bỏ nonce đi "cho đơn giản", `'unsafe-inline'` lại có hiệu lực và script chèn vào chạy được; đây là suy luận từ quy tắc trên {e8}. `'unsafe-eval'` làm chính sách kém an toàn hơn {e1}.

**Sinh nonce một lần lúc build.** Nonce phải sinh mới cho mỗi response {e1}. Một nonce cố định nằm sẵn trong mã nguồn hay HTML cache thì kẻ tấn công đọc được và gắn vào script của mình.

**Đặt `default-src 'none'` rồi tưởng đã chống clickjacking.** `frame-ancestors` không lùi về `default-src`; chính sách có `default-src 'none'` vẫn cho bất kỳ ai nhúng trang {e6}. Phải khai `frame-ancestors` riêng, và đặt bằng header vì directive này không hỗ trợ trong thẻ `<meta>` {e6}.

**Để mãi ở Report-Only.** Report-Only không chặn gì {e1}. Nhiều team dừng ở bước này vì sợ vỡ; đây là nhận định kinh nghiệm {e8}.
## Đánh đổi
- **Strict CSP tốn công sửa code.** Phải gắn nonce vào mọi thẻ script, bỏ handler inline, và đôi khi thay thư viện cũ; nonce còn buộc HTML phải sinh theo từng response, nên trang cần cache phải chuyển sang hash {e1}. Đổi lại là không còn phụ thuộc danh sách host dễ bị vượt {e1}.
- **`'strict-dynamic'` tin cả chuỗi script được nạp.** Nó giúp script bên thứ ba như GTM chạy mà không phải liệt kê host {e2}. Cái giá là một script đã được tin, như GTM, nạp gì thì cái đó cũng được tin, nên ai sửa được container GTM là chạy được script trên trang; đây là suy luận {e8}.
- **Trusted Types chặn cả code hợp lệ.** Mọi chỗ gán chuỗi vào sink đều ném lỗi, kể cả code của thư viện. Policy `default` giúp tìm các chỗ đó, nhưng MDN khuyên chỉ dùng nó trong giai đoạn chuyển đổi {e4}.
## Câu đào sâu
- **Trang tĩnh, không sinh nonce được thì sao?** Dùng CSP dựa trên hash (`'sha256-...'`) của từng script inline, kèm `'strict-dynamic'`; web.dev khuyên dùng hash cho trang tĩnh hoặc trang cần cache {e1}.
- **Nonce nằm trong DOM, script độc đọc được thì có sao không?** Nonce chỉ có tác dụng khi kẻ tấn công không đoán được nó trước {e1}. Script độc mà đã chạy được trên trang thì trận đấu đã thua từ trước; nonce chặn được các script bị **chèn vào** HTML, vì kẻ chèn không biết nonce của response đó. Nhận định này là suy luận {e8}.
- **CSP strict đã chặn script chèn vào, Trusted Types còn để làm gì?** DOM XSS có thể dùng chính code hợp lệ đang chạy: một script tin cậy gán chuỗi xấu vào `innerHTML`. Trusted Types khóa các sink đó, gán chuỗi sẽ ném exception {e5}. web.dev nói Trusted Types bổ sung rất tốt cho strict CSP {e1}.
- **React có chạy được với Trusted Types không?** JSX thường không gán chuỗi vào sink HTML. Với `dangerouslySetInnerHTML`, truyền một giá trị `TrustedHTML` do policy tạo, và React đưa thẳng giá trị đó cho trình duyệt mà không đổi sang chuỗi {e7}.
- **Đặt CSP bằng thẻ `<meta>` cho nhanh được không?** Thẻ `<meta>` không hỗ trợ Report-Only {e3} và không hỗ trợ `frame-ancestors` {e6}. web.dev khuyên đặt CSP bằng header HTTP ở production {e1}.
## Trả lời mẫu 60 giây
CSP hiện tại là danh sách host kèm unsafe-inline, loại mà web.dev nói cần tùy biến nhiều và hay bị vượt {e1}. Tôi chuyển sang strict CSP: script-src với nonce và strict-dynamic, object-src none, base-uri none {e1}. Nonce ngẫu nhiên từ 128 bit, sinh mới cho mỗi response {e1}. Strict-dynamic truyền niềm tin sang script mà GTM nạp, nên không cần danh sách host {e2}. Tôi triển khai bằng header Report-Only trước, gom báo cáo, gắn nonce, chuyển onclick sang addEventListener và bỏ thư viện dùng eval {e1}. Trang cache ở CDN thì dùng hash thay nonce {e1}. Khi báo cáo sạch mới bật thật, rồi thêm Trusted Types để khóa các sink như innerHTML {e5}. Cái giá là công sửa template và thư viện cũ, và strict-dynamic tin cả những gì script đã tin nạp vào {e8}.
:::

:::en
# The current CSP is a host allowlist with 'unsafe-inline': rolling out a nonce-based strict CSP and Trusted Types without breaking production
## Scenario
The setup: after an XSS incident, the team reviews the [[CSP]] in production and finds `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://cdn.chat-widget.example https://cdn.jsdelivr.net`. The app renders HTML on the server and uses Google Tag Manager, a third-party chat widget, a few old templates that still have inline `onclick="..."`, and an old charting library that calls `eval`. Some marketing pages have their HTML cached at the CDN.

The tech lead wants to "tighten CSP" without breaking production. A teammate suggests simply removing `cdn.jsdelivr.net` from the list and keeping the rest.
## Question
Why does this host-allowlist CSP barely stop XSS, what does a strict CSP look like, how do you roll it out safely, and what does Trusted Types add?
## Diagram
How the browser decides whether a script may run under a strict CSP:

```mermaid
flowchart TD
  R["Server renders HTML"] --> N["Generate a new nonce for this response"]
  N --> H["CSP header: script-src nonce and strict-dynamic"]
  N --> T["Attach the nonce to every legitimate script tag"]
  H --> B["Browser parses the page"]
  T --> B
  B --> Q{"Does this script have a matching nonce?"}
  Q -->|"Yes"| RUN["Run"]
  Q -->|"No, but a trusted script loaded it"| RUN
  Q -->|"No: injected inline, onclick, javascript URL"| BLOCK["Block and send a violation report"]
```

A rollout path that does not break production:

```mermaid
stateDiagram-v2
  [*] --> Inventory: list inline scripts, inline handlers, eval
  Inventory --> ReportOnly: turn on a strict CSP Report-Only, collect reports
  ReportOnly --> FixCode: add nonces, drop inline onclick, drop eval
  FixCode --> ReportOnly: legitimate violations remain
  FixCode --> Enforce: reports stay clean for one release cycle
  Enforce --> TrustedTypes: add require-trusted-types-for in Report-Only
  TrustedTypes --> [*]: enforce it
```
## How to approach it
**1. Measure.** Turn on a `Content-Security-Policy-Report-Only` header with the strict policy, alongside the old CSP that is still enforced. In report-only mode the CSP blocks nothing, but the browser still logs console errors and sends violation reports, so you see what would break {e1}. Reports go to an endpoint declared in the `Reporting-Endpoints` header and selected with the `report-to` directive; `report-uri` is deprecated and being replaced by `report-to` {e3}. Report-Only must be set as a header, because the `<meta>` element does not support it {e3}.

**2. Narrow it down.** Why the current CSP is weak: web.dev says host-allowlist CSPs require a lot of customization and can be bypassed by attackers {e1}. With `'unsafe-inline'`, an injected inline script still runs, so this policy is nearly useless against tag-injection XSS; that is an inference from what the keyword means {e8}. Removing one host does not change that. Group the violation reports:

- Inline scripts without a nonce in old templates.
- Inline handlers such as `onclick=`: a strict CSP blocks inline event handlers and `javascript:` URLs {e1}.
- `eval` in the charting library: a strict CSP does not allow it unless you add `'unsafe-eval'`, and web.dev says that keyword makes the policy less secure {e1}.
- Scripts loaded by GTM and the chat widget: `'strict-dynamic'` propagates trust from a script with a nonce to every script it loads {e2}.

**3. Fix it.**

- **A strict policy based on a [[Nonce]].** `script-src 'nonce-{RANDOM}' 'strict-dynamic'; object-src 'none'; base-uri 'none'` {e1}. The nonce must be a cryptographically strong random value, ideally 128 bits or more, newly generated for every response and base64 encoded {e1}. With `'strict-dynamic'`, any host allowlist and keywords such as `'self'` and `'unsafe-inline'` are ignored {e2}. `object-src 'none'` disables plugins, and `base-uri 'none'` blocks injected `<base>` tags {e1}.
- **Compatibility with old browsers.** Add `https:` as a fallback for older Safari versions without `'strict-dynamic'`, and `'unsafe-inline'` for very old browsers; all recent browsers ignore `'unsafe-inline'` when a nonce or hash is present {e1}.

```js
import { randomBytes } from 'node:crypto';

export function cspMiddleware(req, res, next) {
  const nonce = randomBytes(16).toString('base64');          // 128 bits, new for every response
  res.locals.nonce = nonce;                                  // the template adds it to <script nonce>
  res.setHeader('Content-Security-Policy',
    `script-src 'nonce-${nonce}' 'strict-dynamic' https: 'unsafe-inline'; ` +
    `object-src 'none'; base-uri 'none'; frame-ancestors 'none'; report-to csp`);
  res.setHeader('Reporting-Endpoints', 'csp="https://example.com/csp-reports"');
  next();
}
```

- **Fix the code group by group.** Attach the nonce to the framework's script tags and to the GTM loader snippet; move `onclick` to `addEventListener`, because CSP allows event handlers registered from JavaScript {e1}. Replace the charting library that uses `eval` instead of adding `'unsafe-eval'` {e1}.
- **HTML cached at the CDN.** Use a hash-based CSP for static pages or pages that need to be cached {e1}. A fixed nonce inside cached HTML gives every user the same nonce, which breaks the rule that it is newly generated for every response {e1}.

**4. Verify.** Once the reports stay clean for one release cycle, switch to the enforcing `Content-Security-Policy` header; picking one release cycle is an experience-based choice {e8}. On staging, inject an `<img src=x onerror=...>` and an inline script without a nonce: both must be blocked and reported {e1}. Check the policy with CSP Evaluator or Lighthouse as web.dev suggests {e1}. After release, watch the daily count of violation reports to catch legitimate scripts blocked by mistake {e8}.

**5. Next step: [[Trusted Types]].** Add `require-trusted-types-for 'script'` in Report-Only first. Once this directive is enforced, passing strings to dangerous APIs such as `innerHTML` throws an exception, and code has to pass a trusted type instead {e5}. The `trusted-types` directive lists the allowed policy names, and `createPolicy()` throws if given a name that is not on the list {e4}. Trusted Types is Baseline 2026, working across the latest versions of the major browsers since February 2026 {e4}.
## Trap: the obvious fix that is wrong
**Adding `'unsafe-inline'` or `'unsafe-eval'` to make the errors go away.** Browsers only ignore `'unsafe-inline'` when a nonce is present {e1}. If someone later drops the nonce "to keep things simple", `'unsafe-inline'` takes effect again and injected scripts run; this is an inference from that rule {e8}. `'unsafe-eval'` makes the policy less secure {e1}.

**Generating the nonce once at build time.** The nonce must be newly generated for every response {e1}. A fixed nonce sitting in source code or in cached HTML can be read by an attacker and attached to their own script.

**Setting `default-src 'none'` and assuming clickjacking is covered.** `frame-ancestors` does not fall back to `default-src`; a policy with `default-src 'none'` still lets anyone embed the page {e6}. You must declare `frame-ancestors` separately, and set it in a header because this directive is not supported in a `<meta>` element {e6}.

**Staying in Report-Only forever.** Report-Only blocks nothing {e1}. Many teams stop at this step out of fear of breaking things; this is an experience-based observation {e8}.
## Trade-offs
- **A strict CSP costs code changes.** You must add a nonce to every script tag, remove inline handlers and sometimes replace old libraries; nonces also force HTML to be generated per response, so pages that need caching must move to hashes {e1}. In return you no longer depend on a host allowlist that is easy to bypass {e1}.
- **`'strict-dynamic'` trusts the whole chain of loaded scripts.** It lets third-party scripts like GTM run without listing hosts {e2}. The cost is that whatever a trusted script such as GTM loads is trusted too, so anyone who can edit the GTM container can run script on the page; this is an inference {e8}.
- **Trusted Types also blocks legitimate code.** Every place that assigns a string to a sink throws, including library code. A `default` policy helps find those places, but MDN recommends using it only while transitioning {e4}.
## Follow-up questions
- **A static page cannot generate nonces: then what?** Use a hash-based CSP (`'sha256-...'`) for each inline script, together with `'strict-dynamic'`; web.dev recommends hashes for static pages or pages that need caching {e1}.
- **The nonce is in the DOM, so malicious script can read it: does that matter?** A nonce only helps if attackers cannot guess it in advance {e1}. If malicious script is already running on the page, the game was lost earlier; the nonce stops scripts **injected** into the HTML, because whoever injects them does not know that response's nonce. This is an inference {e8}.
- **Strict CSP already blocks injected scripts, so what is Trusted Types for?** DOM XSS can use legitimate code that is already running: a trusted script assigns a bad string to `innerHTML`. Trusted Types locks those sinks, and assigning a string throws {e5}. web.dev says Trusted Types complements strict CSP very well {e1}.
- **Does React work with Trusted Types?** Plain JSX does not assign strings to HTML sinks. For `dangerouslySetInnerHTML`, pass a `TrustedHTML` value created by a policy, and React hands it to the browser without converting it to a string {e7}.
- **Can you just set the CSP in a `<meta>` tag to move faster?** The `<meta>` element supports neither Report-Only {e3} nor `frame-ancestors` {e6}. web.dev recommends setting the CSP as an HTTP header in production {e1}.
## 60-second model answer
The current CSP is a host allowlist with unsafe-inline, the kind web.dev says needs a lot of customization and is often bypassed {e1}. I move to a strict CSP: script-src with a nonce and strict-dynamic, object-src none, base-uri none {e1}. The nonce is a random value of at least 128 bits, newly generated for every response {e1}. Strict-dynamic propagates trust to scripts that GTM loads, so no host list is needed {e2}. I roll it out with a Report-Only header first, collect reports, add nonces, move onclick to addEventListener and drop the library that uses eval {e1}. Pages cached at the CDN use hashes instead of nonces {e1}. Only when reports are clean do I enforce it, and then I add Trusted Types to lock sinks like innerHTML {e5}. The cost is the effort of fixing templates and old libraries, and strict-dynamic trusts whatever a trusted script loads {e8}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/articles/strict-csp
  ghi-chu: "web.dev, Mitigate XSS with a strict CSP: allowlist CSP \"require a lot of customization and can be bypassed by attackers\"; chính sách script-src nonce + strict-dynamic, object-src none, base-uri none; nonce \"ideally 128+ bits in length\", \"Newly generated for every response\", base64; strict CSP \"blocks untrusted inline scripts like inline event handlers or javascript: URIs\", \"restricts base-uri to block the injection of base tags\"; CSP cho phép handler đăng ký bằng JavaScript; dùng unsafe-eval làm chính sách kém an toàn hơn; https: là dự phòng cho Safari cũ, \"All recent browsers ignore unsafe-inline if a CSP nonce or hash is present\"; \"Use a hash-based CSP for HTML pages served statically, or pages that need to be cached\"; report-only để thử thay đổi trên production; khuyên đặt CSP bằng header; kiểm bằng CSP Evaluator hoặc Lighthouse; \"Trusted Types complements strict CSP very well\"."
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src
  ghi-chu: "MDN script-src: với strict-dynamic, niềm tin trao cho script có nonce hoặc hash \"shall be propagated to all the scripts loaded by that root script\", đồng thời \"any allowlist or source expressions such as 'self' or 'unsafe-inline' will be ignored\"."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy-Report-Only
  ghi-chu: "MDN Content-Security-Policy-Report-Only: \"This header is not supported inside a meta element\"; endpoint khai trong Reporting-Endpoints và chọn bằng report-to; \"deprecated report-uri directive (this is being replaced by report-to)\"."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API
  ghi-chu: "MDN Trusted Types API: Baseline 2026, \"Since February 2026, this feature works across the latest devices and browser versions\"; createPolicy() ném exception khi tên không có trong directive trusted-types; khuyên \"use the default policy only while you are transitioning\"."
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS
  ghi-chu: "MDN XSS: khi có directive require-trusted-types-for, \"passing string arguments to unsafe APIs will throw an exception\" (ví dụ innerHTML ném TypeError), phải truyền trusted type."
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors
  ghi-chu: "MDN frame-ancestors: directive này \"does not fall back to the default-src setting\", chính sách default-src none vẫn cho mọi bên nhúng trang; \"This directive is not supported in the meta element\"."
- id: e7
  loai: nguon
  url: https://react.dev/reference/react-dom/components/common
  ghi-chu: "react.dev, Common components: site bật Trusted Types thì truyền TrustedHTML do policy tạo vào __html, \"React passes the value to the browser without converting it to a string\"."
- id: e8
  loai: chua-kiem
  ghi-chu: Suy luận và nhận định kinh nghiệm chưa kiểm bằng repro (unsafe-inline không có nonce làm CSP vô dụng với XSS chèn thẻ, mốc một chu kỳ phát hành trước khi enforce, theo dõi số báo cáo, team hay dừng ở Report-Only, rủi ro strict-dynamic với container GTM, nonce lộ trong DOM).
:::
