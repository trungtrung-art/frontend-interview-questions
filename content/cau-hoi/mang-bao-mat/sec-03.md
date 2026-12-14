---
id: sec-03
mang: mang-bao-mat
tang: sau
tags: [xss, dangerously-set-inner-html, dompurify, sanitize, react]
lien-quan: [sec-04, react-20]
cap-nhat: 2026-12-14
---

:::vi
# App React mà vẫn dính XSS qua mô tả sản phẩm: React escape tới đâu, và vì sao regex lọc thẻ script không cứu được
## Tình huống
Đề bài: một sàn thương mại cho người bán soạn "mô tả sản phẩm có định dạng" bằng editor WYSIWYG. Server lưu HTML do editor sinh ra, chỉ lọc bằng một regex xóa thẻ `<script>`. Trang sản phẩm viết bằng React hiển thị mô tả bằng `<div dangerouslySetInnerHTML={{ __html: product.descriptionHtml }} />`, và hiện link "Website của shop" bằng `<a href={seller.website}>`.

Pentest báo một người bán chèn được `<img src=x onerror=...>` vào mô tả: ai mở trang sản phẩm cũng chạy script đó, và script gửi cookie phiên (không có `HttpOnly`) ra ngoài. Trong buổi họp có hai đề xuất: "thêm `onerror` vào regex là xong" và "đặt cookie `HttpOnly` là hết lỗi".
## Câu hỏi
App viết bằng React, vốn tự escape, sao vẫn bị [[XSS]]? Bạn sửa thế nào cho đúng, và vì sao hai đề xuất kia không đủ?
## Sơ đồ
Dữ liệu không tin cậy đi tới [[Sink]] nào thì phải xử lý theo cách nấy:

```mermaid
flowchart LR
  subgraph SRC["Nguồn không tin cậy"]
    S1["HTML mô tả do người bán soạn"]
    S2["URL website do người bán nhập"]
    S3["location.hash, postMessage"]
  end
  SRC --> CHK{"Đi vào đâu?"}
  CHK -->|"JSX thường, textContent"| SAFE["An toàn: thành chữ"]
  CHK -->|"dangerouslySetInnerHTML, innerHTML"| PUR["DOMPurify với allowlist hẹp, không sửa chuỗi sau đó"]
  CHK -->|"href, src"| URL["new URL rồi chỉ nhận http và https"]
  CHK -->|"eval, setTimeout chuỗi"| NO["Không bao giờ: đổi thiết kế"]
```

Đường đi của stored XSS trong đề bài:

```mermaid
sequenceDiagram
  participant A as Người bán độc hại
  participant S as Server
  participant V as Người mua
  A->>S: lưu mô tả chứa img onerror
  S->>S: regex chỉ xóa thẻ script, img onerror lọt
  V->>S: mở trang sản phẩm
  S-->>V: JSON có descriptionHtml
  V->>V: dangerouslySetInnerHTML gán vào innerHTML
  V->>V: ảnh lỗi, onerror chạy trong origin của sàn
  V->>A: script gửi document.cookie ra ngoài
```
## Cách xử lý
**1. Đo.** Tái hiện bằng một payload thử không dùng `alert` mà gọi một endpoint log của chính team, để biết chắc code đã chạy và chạy ở trang nào; đây là cách làm theo kinh nghiệm {e7}. Tìm mọi cửa thoát trong repo bằng `grep -rn "dangerouslySetInnerHTML\|innerHTML\|insertAdjacentHTML\|eval(" src`. Đó đúng là các sink mà MDN liệt kê: `innerHTML` (React dùng nó bên dưới `dangerouslySetInnerHTML`), `outerHTML`, `insertAdjacentHTML()`, `document.write()` diễn dịch chuỗi thành HTML, còn `eval()`, `setTimeout()` và `setInterval()` chạy chuỗi thành JavaScript {e2}.

**2. Khoanh vùng.** React tự encode giá trị nhúng trong JSX {e2}. Repro đi kèm xác nhận với React 19.3.1: `<div>{payload}</div>` ra `&lt;img src=x onerror=alert(1)&gt;`, và một giá trị thuộc tính chứa dấu ngoặc kép không thoát được khỏi thuộc tính {e5}. Lỗ hổng nằm ở cửa thoát: OWASP gọi tên `dangerouslySetInnerHTML` không sanitize là một cách dùng framework không an toàn {e1}. react.dev cũng ghi rằng nếu HTML bên trong không đáng tin, ví dụ dựa trên dữ liệu người dùng, thì bạn có nguy cơ tạo lỗ hổng XSS {e3}. Repro cho thấy `dangerouslySetInnerHTML` đưa payload ra nguyên văn {e5}. Link website là lỗ thứ hai: OWASP ghi React 19 chặn URL `javascript:` trong `src` và `href`, nhưng việc đó không thay được kiểm tra URL theo ứng dụng {e1}. Repro cho thấy React thay `javascript:` (kể cả ` JaVaScRiPt:`) nhưng giữ nguyên `data:text/html,...` {e5}.

**3. Sửa.**

- **Sanitize HTML bằng thư viện, ở đúng một chỗ.** Khi phải hiển thị HTML do người dùng soạn, OWASP khuyên dùng DOMPurify để [[HTML sanitization]] {e1}. Gom vào một component duy nhất, allowlist thẻ hẹp bằng `ALLOWED_TAGS` và `ALLOWED_ATTR` {e4}. Repro cho thấy với allowlist này DOMPurify bỏ `<img onerror>`, `<svg><script>`, `<iframe srcdoc>`, thuộc tính `onclick`, và bỏ cả `href` dạng `javascript:` lẫn `data:` {e5}.

```jsx
import DOMPurify from 'dompurify';

export function RichText({ html }) {
  const clean = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'a', 'p', 'ul', 'ol', 'li', 'br'],
    ALLOWED_ATTR: ['href'],
  });
  return <div dangerouslySetInnerHTML={{ __html: clean }} />; // không sửa clean sau bước này
}
```

- **Kiểm URL bằng `new URL()` và allowlist scheme.** Chỉ nhận `protocol` là `https:` hoặc `http:`, không so chuỗi bằng `startsWith('javascript')`. Repro cho thấy hàm này chặn `javascript:` viết hoa có khoảng trắng đầu và `data:`, vẫn nhận đường dẫn tương đối {e5}.
- **Sanitize cả ở server khi lưu**, để client khác (app di động, email) không nhận HTML bẩn. DOMPurify chạy được ở server nhưng cần một DOM, thường là jsdom {e4}. Cách đặt hai lớp này là nhận định kinh nghiệm {e7}.
- **Lớp dự phòng.** Bật CSP nghiêm (câu sec-04): nếu lớp encoding và sanitize hỏng, một CSP đúng vẫn ngăn trình duyệt chạy payload {e2}. Đặt cookie phiên `HttpOnly` để script không đọc được nó qua `document.cookie` {e8}.

**4. Kiểm lại.** Chạy lại bộ payload (thuộc tính sự kiện, `javascript:` và `data:` trong `href`, `<svg>`, `<iframe srcdoc>`) vào cả mô tả lẫn link website: endpoint log không nhận được gì {e5}. Thêm luật lint cấm `dangerouslySetInnerHTML` ngoài component `RichText`, để chỗ mới phải đi qua review; đây là nhận định kinh nghiệm {e7}. Theo dõi phiên bản DOMPurify, vì OWASP nói phải vá thư viện sanitize thường xuyên khi trình duyệt đổi hành vi và bypass mới được tìm ra {e1}.
## Bẫy: cách sửa hiển nhiên mà sai
**Thêm `onerror` vào regex.** Danh sách vector rất dài: mọi thuộc tính sự kiện, `<svg>`, URL `javascript:`, các mẹo dựa vào cách parser biến đổi HTML; DOMPurify có hẳn một trang liệt kê các lớp tấn công như mutation XSS, namespace confusion, DOM clobbering mà nó phòng {e4}. Một regex tự viết sẽ luôn chậm hơn danh sách đó. OWASP khuyên dùng DOMPurify cho việc sanitize HTML {e1}.

**Sanitize xong rồi "làm đẹp" chuỗi.** OWASP cảnh báo: sanitize rồi sửa nội dung sau đó thì dễ làm mất tác dụng của sanitize {e1}. Repro dựng đúng ca này: người dùng gõ chữ `&lt;img src=x onerror=alert(1)&gt;` vào mô tả, DOMPurify giữ nó là chữ, nhưng một bước "giải mã entity cho đẹp" sau đó biến nó thành thẻ `<img onerror>` sống {e5}.

**"Đặt cookie `HttpOnly` là hết lỗi."** `HttpOnly` chỉ chặn JavaScript đọc cookie, cookie vẫn được gửi kèm các request do JavaScript tạo ra như `fetch()` {e8}. Script độc chạy trong origin của sàn vẫn gọi API đổi địa chỉ nhận hàng hay đặt đơn thay người dùng. Nó chặn được việc mang cookie đi, không chặn XSS.
## Đánh đổi
- **Allowlist thẻ hẹp hay rộng.** Hẹp thì an toàn hơn nhưng người bán mất định dạng (bảng, ảnh, màu chữ). Mở rộng dần theo nhu cầu thật, và mỗi thẻ hay thuộc tính thêm vào là thêm bề mặt tấn công; đây là nhận định kinh nghiệm {e7}.
- **Không lưu HTML mà lưu định dạng có cấu trúc.** Lưu Markdown hay JSON của editor rồi render bằng component React thì không cần `dangerouslySetInnerHTML`, giá trị đi qua JSX nên được encode {e2}. Cái giá là phải viết renderer và chuyển đổi dữ liệu cũ. Nếu dùng thư viện Markdown sinh HTML thì vẫn phải sanitize đầu ra, react.dev nhắc rằng làm vậy là đang tin parser không có bug {e3}.
- **Sanitize chạy trên main thread.** Mô tả dài thì DOMPurify tốn thời gian ở mỗi lần render; có thể sanitize một lần khi dữ liệu về rồi cache kết quả. Chưa đo con số, đây là nhận định kinh nghiệm {e7}.
## Câu đào sâu
- **Sanitize ở input hay escape ở output?** Escape ở output theo ngữ cảnh hiển thị, vì lúc nhập chưa biết dữ liệu sẽ vào HTML, URL hay JSON; OWASP chia cách encode theo ngữ cảnh HTML, thuộc tính, URL {e1}. Sanitize dành cho trường hợp cố ý hiển thị HTML {e1}. Validate ở input là lớp bổ sung, không thay escape; đây là nhận định kinh nghiệm {e7}.
- **Muốn hiện chữ thường từ JavaScript thuần thì dùng gì?** Gán vào `textContent`: nó tạo một text node mà không parse HTML {e1}. Đây là cách sửa DOM XSS kiểu `el.innerHTML = location.hash`.
- **Trang bật Trusted Types thì `dangerouslySetInnerHTML` có chạy không?** Được, nếu truyền một giá trị `TrustedHTML` do policy tạo; React đưa thẳng giá trị đó cho trình duyệt mà không đổi sang chuỗi {e3}. DOMPurify có tùy chọn `RETURN_TRUSTED_TYPE` để trả về `TrustedHTML` thay vì chuỗi {e4}. Trusted Types không tự sanitize, nó chỉ bảo đảm hàm sanitize của bạn đã được gọi {e2}.
- **Có XSS thì CSRF token còn cứu được không?** Không. OWASP nói XSS vô hiệu được mọi kỹ thuật chống CSRF {e9}. Script chạy trên trang đọc được token và gửi request như người dùng.
- **Payload nằm trong `location.hash`, log server và WAF không thấy gì thì sao?** Đó là DOM XSS: dữ liệu đi từ nguồn phía client vào sink phía client, như ví dụ MDN gán tham số URL vào `innerHTML` {e2}. Phần fragment không được gửi lên server, nên chỉ code review, lint và Trusted Types bắt được; nhận định về WAF là kinh nghiệm {e7}.
## Trả lời mẫu 60 giây
React chỉ encode giá trị nhúng trong JSX {e2}. Lỗ hổng nằm ở cửa thoát: mô tả sản phẩm đi thẳng vào dangerouslySetInnerHTML, và OWASP gọi tên đúng cách dùng không sanitize đó {e1}. Link website cũng là một lỗ, vì React 19 chặn javascript nhưng repro cho thấy URL data vẫn đi qua {e5}. Tôi đo bằng payload gọi endpoint log của mình và grep mọi sink. Cách sửa là sanitize bằng DOMPurify với allowlist hẹp, gom vào một component, không sửa chuỗi sau khi sanitize, kiểm URL bằng new URL chỉ nhận http và https, rồi sanitize thêm ở server {e1} {e4}. Regex không theo kịp các vector, còn HttpOnly chỉ chặn đọc cookie, script vẫn gọi API thay người dùng {e8}. CSP nghiêm là lớp dự phòng {e2}. Đổi lại, allowlist hẹp làm người bán mất bớt định dạng {e7}.
:::

:::en
# A React app still gets XSS through product descriptions: how far React escapes, and why a regex that strips script tags does not save you
## Scenario
The setup: a marketplace lets sellers write a "rich product description" with a WYSIWYG editor. The server stores the HTML the editor produces, filtered only by a regex that removes `<script>` tags. The React product page renders the description with `<div dangerouslySetInnerHTML={{ __html: product.descriptionHtml }} />`, and shows a "Shop website" link with `<a href={seller.website}>`.

A pentest reports that a seller managed to inject `<img src=x onerror=...>` into a description: everyone who opens the product page runs that script, and it sends the session cookie (which lacks `HttpOnly`) to an outside server. In the meeting there are two proposals: "add `onerror` to the regex and we're done" and "set the cookie to `HttpOnly` and the bug is gone".
## Question
The app is written in React, which escapes by default, so why does it still have [[XSS]]? How do you fix it properly, and why are those two proposals not enough?
## Diagram
Where untrusted data ends up decides how it must be handled at each [[Sink]]:

```mermaid
flowchart LR
  subgraph SRC["Untrusted sources"]
    S1["Description HTML written by the seller"]
    S2["Website URL entered by the seller"]
    S3["location.hash, postMessage"]
  end
  SRC --> CHK{"Where does it go?"}
  CHK -->|"Plain JSX, textContent"| SAFE["Safe: becomes text"]
  CHK -->|"dangerouslySetInnerHTML, innerHTML"| PUR["DOMPurify with a narrow allowlist, no edits afterwards"]
  CHK -->|"href, src"| URL["new URL, then accept only http and https"]
  CHK -->|"eval, setTimeout with a string"| NO["Never: change the design"]
```

The path of the stored XSS in this scenario:

```mermaid
sequenceDiagram
  participant A as Malicious seller
  participant S as Server
  participant V as Buyer
  A->>S: save a description containing img onerror
  S->>S: regex only removes script tags, img onerror gets through
  V->>S: open the product page
  S-->>V: JSON with descriptionHtml
  V->>V: dangerouslySetInnerHTML assigns it to innerHTML
  V->>V: image fails, onerror runs in the marketplace origin
  V->>A: script sends document.cookie out
```
## How to approach it
**1. Measure.** Reproduce with a test payload that does not use `alert` but calls a logging endpoint owned by the team, so you know for sure the code ran and on which page; this is an experience-based approach {e7}. Find every escape hatch in the repo with `grep -rn "dangerouslySetInnerHTML\|innerHTML\|insertAdjacentHTML\|eval(" src`. These are exactly the sinks MDN lists: `innerHTML` (which React uses under `dangerouslySetInnerHTML`), `outerHTML`, `insertAdjacentHTML()` and `document.write()` interpret strings as HTML, while `eval()`, `setTimeout()` and `setInterval()` execute strings as JavaScript {e2}.

**2. Narrow it down.** React automatically encodes values embedded in JSX {e2}. The accompanying repro confirms it with React 19.3.1: `<div>{payload}</div>` becomes `&lt;img src=x onerror=alert(1)&gt;`, and an attribute value containing a double quote cannot break out of the attribute {e5}. The hole is in the escape hatches: OWASP names `dangerouslySetInnerHTML` without sanitizing as an insecure way to use the framework {e1}. react.dev also says that if the HTML inside is not trusted, for example if it is based on user data, you risk introducing an XSS vulnerability {e3}. The repro shows `dangerouslySetInnerHTML` outputs the payload verbatim {e5}. The website link is the second hole: OWASP notes that React 19 blocks `javascript:` URLs in `src` and `href`, but this does not replace application-specific URL validation {e1}. The repro shows React replaces `javascript:` (including ` JaVaScRiPt:`) but leaves `data:text/html,...` untouched {e5}.

**3. Fix it.**

- **Sanitize HTML with a library, in exactly one place.** When you must display user-authored HTML, OWASP recommends DOMPurify for [[HTML sanitization]] {e1}. Put it in a single component with a narrow tag allowlist via `ALLOWED_TAGS` and `ALLOWED_ATTR` {e4}. The repro shows that with this allowlist DOMPurify drops `<img onerror>`, `<svg><script>`, `<iframe srcdoc>`, the `onclick` attribute, and both `javascript:` and `data:` `href` values {e5}.

```jsx
import DOMPurify from 'dompurify';

export function RichText({ html }) {
  const clean = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'a', 'p', 'ul', 'ol', 'li', 'br'],
    ALLOWED_ATTR: ['href'],
  });
  return <div dangerouslySetInnerHTML={{ __html: clean }} />; // do not modify clean after this
}
```

- **Validate URLs with `new URL()` and a scheme allowlist.** Accept only a `protocol` of `https:` or `http:`, and do not compare strings with `startsWith('javascript')`. The repro shows this function blocks mixed-case `javascript:` with leading whitespace and `data:`, while still accepting relative paths {e5}.
- **Sanitize on the server at save time too**, so other clients (mobile app, email) never get dirty HTML. DOMPurify runs on the server but needs a DOM, usually jsdom {e4}. Putting these two layers in place is an experience-based recommendation {e7}.
- **Backup layers.** Turn on a strict CSP (question sec-04): if encoding and sanitizing fail, a properly configured CSP still stops the browser from running the payload {e2}. Set the session cookie to `HttpOnly` so scripts cannot read it through `document.cookie` {e8}.

**4. Verify.** Rerun the payload set (event attributes, `javascript:` and `data:` in `href`, `<svg>`, `<iframe srcdoc>`) through both the description and the website link: the logging endpoint receives nothing {e5}. Add a lint rule that forbids `dangerouslySetInnerHTML` outside the `RichText` component so any new use has to go through review; this is an experience-based recommendation {e7}. Keep DOMPurify up to date, because OWASP says you must patch sanitization libraries regularly as browsers change and new bypasses are found {e1}.
## Trap: the obvious fix that is wrong
**Adding `onerror` to the regex.** The list of vectors is long: every event attribute, `<svg>`, `javascript:` URLs, tricks that rely on how the parser rewrites HTML; DOMPurify has a whole page cataloguing attack classes such as mutation XSS, namespace confusion and DOM clobbering that it defends against {e4}. A hand-written regex will always lag behind that list. OWASP recommends DOMPurify for HTML sanitization {e1}.

**Sanitizing, then "tidying up" the string.** OWASP warns that if you sanitize content and then modify it afterwards, you can easily void your security efforts {e1}. The repro builds exactly this case: a user types the text `&lt;img src=x onerror=alert(1)&gt;` into a description, DOMPurify keeps it as text, but a later "decode entities to make it pretty" step turns it into a live `<img onerror>` tag {e5}.

**"Set the cookie to `HttpOnly` and the bug is gone."** `HttpOnly` only stops JavaScript from reading the cookie; the cookie is still sent with JavaScript-initiated requests such as `fetch()` {e8}. A malicious script running in the marketplace origin can still call the API to change the shipping address or place orders on the user's behalf. It stops the cookie from being carried away, not the XSS.
## Trade-offs
- **A narrow or a wide tag allowlist.** Narrow is safer but sellers lose formatting (tables, images, colours). Widen it as real needs appear, knowing every tag or attribute you add is more attack surface; this is an experience-based observation {e7}.
- **Store structured content instead of HTML.** Storing Markdown or the editor's JSON and rendering it with React components removes the need for `dangerouslySetInnerHTML`, and values go through JSX, which encodes them {e2}. The cost is writing a renderer and migrating old data. If you use a Markdown library that produces HTML, you still have to sanitize its output, and react.dev points out that doing so means trusting the parser has no bugs {e3}.
- **Sanitizing runs on the main thread.** For long descriptions DOMPurify costs time on every render; you can sanitize once when the data arrives and cache the result. Not measured, this is an experience-based observation {e7}.
## Follow-up questions
- **Sanitize on input or escape on output?** Escape on output, for the context where the value is displayed, because at input time you do not know whether the data will end up in HTML, a URL or JSON; OWASP splits encoding by HTML, attribute and URL contexts {e1}. Sanitizing is for when you deliberately display HTML {e1}. Input validation is an extra layer, not a replacement for escaping; this is an experience-based observation {e7}.
- **What do you use to show plain text from vanilla JavaScript?** Assign to `textContent`: it creates a text node without parsing HTML {e1}. That is the fix for DOM XSS such as `el.innerHTML = location.hash`.
- **With Trusted Types enforced, does `dangerouslySetInnerHTML` still work?** Yes, if you pass a `TrustedHTML` value created by a policy; React passes that value to the browser without converting it to a string {e3}. DOMPurify has a `RETURN_TRUSTED_TYPE` option to return `TrustedHTML` instead of a string {e4}. Trusted Types does not sanitize by itself; it only guarantees that your sanitization function has been called {e2}.
- **With an XSS, does a CSRF token still help?** No. OWASP says XSS can defeat all CSRF mitigation techniques {e9}. Script running on the page can read the token and send requests as the user.
- **The payload lives in `location.hash`, and the server logs and WAF see nothing: then what?** That is DOM XSS: data flows from a client-side source to a client-side sink, like MDN's example that assigns a URL parameter to `innerHTML` {e2}. The fragment is not sent to the server, so only code review, linting and Trusted Types catch it; the point about WAFs is experience-based {e7}.
## 60-second model answer
React only encodes values embedded in JSX {e2}. The hole is in the escape hatches: the product description goes straight into dangerouslySetInnerHTML, and OWASP names exactly that unsanitized use {e1}. The website link is another hole, because React 19 blocks javascript URLs but the repro shows data URLs still get through {e5}. I measure with a payload that calls our logging endpoint and grep for every sink. The fix: sanitize with DOMPurify using a narrow allowlist in one component, never edit the string afterwards, validate URLs with new URL accepting only http and https, and sanitize again on the server {e1} {e4}. A regex cannot keep up with the vectors, and HttpOnly only stops cookie reads, scripts can still call the API as the user {e8}. A strict CSP is the backup layer {e2}. The cost is that a narrow allowlist takes some formatting away from sellers {e7}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
  ghi-chu: "OWASP XSS Prevention Cheat Sheet: liệt kê \"React’s dangerouslySetInnerHTML without sanitizing the HTML\" là cách dùng framework không an toàn; \"React 19 blocks javascript: URLs in src and href, but this does not replace application-specific URL validation\"; \"OWASP recommends DOMPurify for HTML Sanitization\"; \"If you sanitize content and then modify it afterwards, you can easily void your security efforts\"; \"You must regularly patch DOMPurify or other HTML Sanitization libraries\"; encode theo ngữ cảnh HTML, thuộc tính, URL; textContent \"creates a text node without parsing HTML\"."
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS
  ghi-chu: "MDN XSS: với React \"values embedded in JSX are automatically encoded\"; các API diễn dịch chuỗi thành HTML gồm Element.innerHTML (\"also used internally by React's dangerouslySetInnerHTML\"), outerHTML, insertAdjacentHTML(), Document.write(), còn eval(), setTimeout(), setInterval() chạy chuỗi thành JavaScript; ví dụ DOM XSS gán tham số URL vào innerHTML; CSP là \"a backup defense\"; \"The Trusted Types API does not provide a sanitization function\"."
- id: e3
  loai: nguon
  url: https://react.dev/reference/react-dom/components/common
  ghi-chu: "react.dev, Common components: dangerouslySetInnerHTML \"should be used with extreme caution\", nếu HTML không đáng tin (ví dụ dựa trên dữ liệu người dùng) thì có nguy cơ tạo lỗ hổng XSS; site bật Trusted Types thì truyền TrustedHTML, \"React passes the value to the browser without converting it to a string\"; ví dụ Markdown nhắc rằng hiển thị HTML từ parser là tin parser không có bug."
- id: e4
  loai: nguon
  url: https://github.com/cure53/DOMPurify
  ghi-chu: "README DOMPurify: \"DOMPurify sanitizes HTML and prevents XSS attacks\"; cấu hình ALLOWED_TAGS, ALLOWED_ATTR; \"Running DOMPurify on the server requires a DOM to be present\", thường dùng jsdom; RETURN_TRUSTED_TYPE trả TrustedHTML; trang Attack Classes liệt kê mutation XSS, namespace confusion, DOM clobbering."
- id: e5
  loai: chay
  repro: repro/sec-03/
  ghi-chu: "Repro chạy với React 19.3.1 (renderToString), DOMPurify 3.5.0 trên jsdom, Node v22.15.1, kết quả 19 OK, 0 SAI: JSX encode payload; React thay href javascript: kể cả viết hoa có khoảng trắng; giữ nguyên href data:text/html; dangerouslySetInnerHTML ra nguyên văn; DOMPurify với allowlist hẹp loại các vector; giải mã entity sau sanitize sinh lại img onerror; hàm kiểm URL bằng new URL chặn javascript: và data:."
- id: e7
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm (payload gọi endpoint log riêng, sanitize hai lớp client và server, luật lint cấm dangerouslySetInnerHTML ngoài một component, độ rộng allowlist, chi phí sanitize trên main thread, validate input là lớp phụ, WAF không thấy phần fragment), chưa đo hay đối chiếu nguồn cụ thể.
- id: e8
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie
  ghi-chu: "MDN Set-Cookie, thuộc tính HttpOnly: \"Forbids JavaScript from accessing the cookie, for example, through the Document.cookie property\", nhưng cookie HttpOnly vẫn được gửi kèm request do JavaScript tạo ra như fetch()."
- id: e9
  loai: nguon
  url: https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
  ghi-chu: "OWASP CSRF Cheat Sheet: \"Remember that Cross-Site Scripting (XSS) can defeat all CSRF mitigation techniques!\"."
:::
