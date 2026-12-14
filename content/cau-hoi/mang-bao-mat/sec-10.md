---
id: sec-10
mang: mang-bao-mat
tang: sau
tags: [secrets, env-variables, bundle, key-rotation, pii]
lien-quan: [react-20, sec-09]
cap-nhat: 2026-12-14
---

:::vi
# Hóa đơn dịch vụ AI tăng đột biến vì key nằm trong biến VITE_: xóa khỏi bundle chưa đủ, xử lý rò rỉ secret ở frontend thế nào
## Tình huống
Đề bài: một app React build bằng Vite gọi thẳng API của một nhà cung cấp AI từ trình duyệt, với key đọc từ `import.meta.env.VITE_AI_KEY` "cho nhanh, đỡ phải viết backend". Key được đặt trong biến môi trường của CI, không có trong repo. Sáng nay bộ phận tài chính báo hóa đơn của nhà cung cấp AI tăng gấp nhiều lần so với tuần trước, và một người dùng gửi ảnh chụp tab Sources có chuỗi key trong file JS {e9}.

Một bạn đề xuất: "Xóa biến đó khỏi code, deploy lại là xong." Một bạn khác đề xuất làm rối (obfuscate) key trong bundle.
## Câu hỏi
Vì sao key lọt vào bundle dù không có trong repo, vì sao công cụ quét secret không bắt được, và bạn xử lý sự cố này theo trình tự nào? Hai đề xuất trên sai ở đâu?
## Sơ đồ
Biến có tiền tố public được thay cứng vào bundle lúc build; biến không có tiền tố chỉ ở môi trường server {e1} {e2}:

```mermaid
flowchart TD
  ENV["Biến môi trường CI: VITE_AI_KEY, DB_URL"] --> B{"Có tiền tố public: VITE_ hoặc NEXT_PUBLIC_?"}
  B -->|"Có"| BUNDLE["Thay cứng vào JS lúc build, ai tải trang cũng đọc được"]
  B -->|"Không"| SERVER["Chỉ có ở server, BFF, serverless"]
  BUNDLE --> REVIEW{"Đây có phải secret?"}
  REVIEW -->|"Có"| LEAK["Rò rỉ: thu hồi và xoay vòng key, chuyển lời gọi về server"]
  REVIEW -->|"Không: key thiết kế để công khai và đã giới hạn"| OK["Chấp nhận"]
```

Sau khi sửa, trình duyệt không còn giữ key; server kiểm người dùng và hạn mức rồi mới gọi nhà cung cấp {e1} {e5}:

```mermaid
sequenceDiagram
  participant T as Trình duyệt
  participant S as Endpoint của app
  participant A as Nhà cung cấp AI
  T->>S: POST /api/ai kèm cookie phiên
  S->>S: Kiểm đăng nhập, giới hạn tần suất, hạn mức
  S->>A: Gọi API với key mới, chỉ server biết
  A-->>S: Kết quả
  S-->>T: Kết quả, không có key
```
## Cách xử lý
**1. Đo.** Tải bundle production đang phục vụ và tìm chuỗi đặc trưng của key, ví dụ `grep -o "sk-[A-Za-z0-9_-]*" dist/assets/*.js`, đồng thời tìm trong code mọi chỗ đọc `import.meta.env.VITE_` hay `process.env.NEXT_PUBLIC_` {e1} {e2}. Mở bảng sử dụng của nhà cung cấp để xem lượng gọi theo giờ, và nếu có, theo IP hay ứng dụng gọi; mức chi tiết tùy nhà cung cấp {e8}.

**2. Khoanh vùng.** Vite chỉ đưa ra client các biến có tiền tố `VITE_`, và giá trị của chúng được gộp vào mã nguồn lúc build; tài liệu Vite dặn không đặt API key vào biến `VITE_*`, và giữ secret ở backend hay serverless function {e1}. Next.js cũng vậy: biến có `NEXT_PUBLIC_` được inline vào JavaScript gửi xuống trình duyệt lúc `next build`, còn biến không có tiền tố chỉ có ở môi trường Node {e2}. Vậy key không cần nằm trong repo vẫn lọt: CI đọc nó lúc build và thay cứng vào file JS {e1}.

Công cụ [[Secret scanning]] của GitHub quét toàn bộ lịch sử Git trên mọi nhánh {e3}. Key chỉ có trong biến môi trường CI và trong thư mục build thì không bao giờ vào lịch sử Git, nên công cụ này không thấy nó; đây là suy luận từ phạm vi quét, chưa thử {e8}.

**3. Sửa, theo thứ tự ngăn chặn trước.**

- **Thu hồi ngay key đã lộ, tạo key mới.** OWASP yêu cầu key bị lộ phải bị thu hồi ngay, có key mới thay thế nhanh, và xóa secret khỏi hệ thống bị lộ {e4}. Xóa khỏi bundle không đủ, vì bản build cũ, cache CDN và các bản người khác đã tải về vẫn giữ key cũ; nhận định này là kinh nghiệm {e8}.
- **Chuyển lời gọi về server.** Trình duyệt gọi một endpoint của app, endpoint kiểm người dùng đã đăng nhập, giới hạn tần suất và hạn mức, rồi mới gọi nhà cung cấp bằng key chỉ server biết. Đó là hướng tài liệu Vite gợi ý: giữ secret ở backend hay serverless function {e1}. Giới hạn tần suất và hạn mức theo người dùng là nhận định kinh nghiệm để chặn bị lạm dụng qua chính endpoint mới {e8}.
- **Đặt hạn mức chi tiêu và cảnh báo ở phía nhà cung cấp** nếu có, để lần sau phát hiện trong vài giờ chứ không phải cuối tháng; nhận định kinh nghiệm {e8}.
- **Chặn trong CI.** Thêm bước build xong thì quét thư mục `dist/` tìm mẫu secret, thấy thì làm build thất bại. Bước này bắt được đúng chỗ secret scanning theo lịch sử Git bỏ sót; nhận định kinh nghiệm {e8}.

**4. Kiểm lại.** Grep bundle mới không còn chuỗi key {e1}. Gọi API bằng key cũ phải bị nhà cung cấp từ chối. Theo dõi chi phí theo ngày trên bảng của nhà cung cấp trong vài tuần; các bước này là kinh nghiệm vận hành {e8}.
## Bẫy: cách sửa hiển nhiên mà sai
**Xóa biến khỏi code rồi deploy lại.** Key vẫn còn hiệu lực. OWASP đặt thu hồi và xoay vòng lên trước, rồi mới xóa khỏi nơi bị lộ {e4}. GitHub cũng dặn khi phát hiện credential bị lộ thì xoay vòng ngay, và việc xóa khỏi lịch sử Git tốn công và thường không cần nếu đã thu hồi {e3}.

**Làm rối key trong bundle.** Trình duyệt phải có giá trị thật của key để gửi request, nên ai mở tab Network cũng thấy key trong request, dù code có bị làm rối thế nào; đây là suy luận từ cách request được gửi {e8}. Tài liệu Vite không đưa ra làm rối như một cách bảo vệ, mà nói giữ secret ở backend {e1}.

**Đổi tên sang `NEXT_PUBLIC_` hay đọc lúc chạy từ một file `config.json` công khai.** Tiền tố public nghĩa là được inline vào JavaScript gửi xuống trình duyệt {e2}. File cấu hình tải từ trình duyệt cũng công khai như bundle; mọi thứ trình duyệt đọc được thì người dùng đọc được, nhận định kinh nghiệm {e8}.
## Đánh đổi
- **Thêm một tầng server** tốn công viết và vận hành, và mỗi lời gọi đi thêm một chặng mạng. Đổi lại có chỗ để kiểm người dùng, giới hạn tần suất, ghi log và đổi nhà cung cấp mà không build lại client; nhận định kinh nghiệm {e8}.
- **Key thiết kế để công khai** thì không phải giấu. Google ghi rằng nên luôn giới hạn API key Maps bằng một loại giới hạn ứng dụng, như website cụ thể cho ứng dụng client, cùng một hay nhiều giới hạn API {e5}. Google cũng nói bạn chịu trách nhiệm tài chính cho chi phí do key không giới hạn bị lạm dụng {e5}. Cái giá: giới hạn theo website dựa vào header `Referer`, mà trình duyệt có thể rút gọn hay bỏ header này, nên một số request hợp lệ có thể bị từ chối {e5}.
- **Biến `NEXT_PUBLIC_` đóng băng lúc build.** Build một image Docker rồi đưa qua nhiều môi trường thì mọi biến `NEXT_PUBLIC_` giữ giá trị lúc build {e2}. Đổi key public cũng phải build lại {e2}.
## Câu đào sâu
- **Có cần viết lại lịch sử Git để xóa key không?** Với key chưa từng vào Git như ở đây thì không. Nếu key từng bị commit, OWASP nói có thể squash lịch sử về trước lúc thêm secret, nhưng cách này viết lại lịch sử Git và làm hỏng mọi liên kết tới các commit đó {e4}. GitHub nói nếu đã thu hồi credential thì việc xóa khỏi lịch sử thường không cần {e3}.
- **Source map có làm lộ gì không?** Source map công khai cho người khác đọc mã nguồn gốc, kể cả chú thích; nhận định kinh nghiệm {e8}. Vite có `build.sourcemap: 'hidden'`: vẫn sinh file source map nhưng bỏ chú thích trỏ tới source map trong bundle, để tải source map lên công cụ theo dõi lỗi mà không phục vụ công khai {e6}. File `.map` vẫn nằm trong thư mục build, nên phải đảm bảo không deploy nó lên server công khai; nhận định kinh nghiệm {e8}.
- **Ngoài key, frontend còn rò dữ liệu nhạy cảm qua đâu?** Qua log, analytics và công cụ theo dõi lỗi. OWASP liệt kê dữ liệu thường không ghi thẳng vào log, trong đó có access token, mật khẩu, [[PII]] nhạy cảm, userinfo và giá trị query nhạy cảm trong URL, và giá trị trường form nhạy cảm trong session replay {e7}. SDK Sentry có `beforeSend` trả event đã sửa hoặc `null` để bỏ, và `beforeBreadcrumb` bỏ breadcrumb khi không trả về gì {e10}.
- **Ẩn nút gọi AI với người dùng chưa trả phí có đủ không?** Không. Ẩn nút là trải nghiệm, không phải kiểm quyền: ai cũng gọi được endpoint bằng `curl`, nên endpoint phải tự kiểm quyền và hạn mức; nhận định này nằm trong nhóm Broken Access Control của OWASP Top 10, chưa đối chiếu nguyên văn {e8}.
## Trả lời mẫu 60 giây
Biến có tiền tố VITE_ được thay cứng vào bundle lúc build, nên key nằm trong biến môi trường CI vẫn lọt ra file JS công khai, và tài liệu Vite dặn không đặt API key vào đó {e1}. Secret scanning quét lịch sử Git, mà key này chưa từng vào Git, nên không ai bị cảnh báo {e3}. Tôi đo bằng grep bundle đang phục vụ và xem lượng gọi trên bảng của nhà cung cấp {e1}. Việc đầu tiên là thu hồi key và tạo key mới, vì xóa khỏi bundle không làm key cũ hết hiệu lực {e4}. Rồi chuyển lời gọi về một endpoint server có kiểm đăng nhập, giới hạn tần suất và hạn mức {e1}. Làm rối key vô ích, vì trình duyệt phải gửi key thật {e8}. Cuối cùng thêm bước CI quét dist tìm secret. Đánh đổi là thêm một tầng server phải vận hành {e8}.
:::

:::en
# The AI provider bill spikes because the key sits in a VITE_ variable: removing it from the bundle is not enough, how to handle a frontend secret leak
## Scenario
The setup: a React app built with Vite calls an AI provider's API directly from the browser, with the key read from `import.meta.env.VITE_AI_KEY` "to move fast and skip writing a backend". The key is set as a CI environment variable and is not in the repo. This morning finance reports that the AI provider's bill is many times higher than last week, and a user sends a screenshot of the Sources tab showing the key string in a JS file {e9}.

One teammate proposes: "Remove the variable from the code and redeploy." Another proposes obfuscating the key in the bundle.
## Question
Why did the key end up in the bundle even though it is not in the repo, why did the secret scanner not catch it, and in what order do you handle this incident? Where are the two proposals wrong?
## Diagram
Variables with a public prefix are hardcoded into the bundle at build time; variables without the prefix stay in the server environment {e1} {e2}:

```mermaid
flowchart TD
  ENV["CI environment: VITE_AI_KEY, DB_URL"] --> B{"Public prefix: VITE_ or NEXT_PUBLIC_?"}
  B -->|"Yes"| BUNDLE["Hardcoded into JS at build time, anyone loading the page can read it"]
  B -->|"No"| SERVER["Only on the server, BFF, serverless"]
  BUNDLE --> REVIEW{"Is this a secret?"}
  REVIEW -->|"Yes"| LEAK["Leak: revoke and rotate the key, move the call to the server"]
  REVIEW -->|"No: a key designed to be public and restricted"| OK["Acceptable"]
```

After the fix, the browser no longer holds the key; the server checks the user and quota before calling the provider {e1} {e5}:

```mermaid
sequenceDiagram
  participant T as Browser
  participant S as App endpoint
  participant A as AI provider
  T->>S: POST /api/ai with session cookie
  S->>S: Check login, rate limit, quota
  S->>A: Call the API with the new key, known only to the server
  A-->>S: Result
  S-->>T: Result, no key
```
## How to approach it
**1. Measure.** Download the production bundle being served and search for the key's signature, for example `grep -o "sk-[A-Za-z0-9_-]*" dist/assets/*.js`, and search the code for every read of `import.meta.env.VITE_` or `process.env.NEXT_PUBLIC_` {e1} {e2}. Open the provider's usage dashboard to see calls per hour and, if available, by IP or calling application; the level of detail depends on the provider {e8}.

**2. Narrow it down.** Vite only exposes variables prefixed with `VITE_` to the client, and their values are bundled into the source code at build time; the Vite docs say not to put API keys in `VITE_*` variables and to keep secrets in a backend or serverless functions {e1}. Next.js is the same: variables prefixed with `NEXT_PUBLIC_` are inlined into the JavaScript sent to the browser at `next build`, while variables without the prefix only exist in the Node environment {e2}. So the key does not need to be in the repo to leak: CI reads it at build time and hardcodes it into the JS file {e1}.

GitHub [[Secret scanning]] scans the entire Git history on all branches {e3}. A key that only lives in a CI environment variable and in the build output never enters Git history, so this tool never sees it; this is an inference from the scan scope, not tested {e8}.

**3. Fix it, containment first.**

- **Revoke the leaked key immediately and create a new one.** OWASP requires exposed keys to be revoked immediately, a new secret to be created quickly, and the secret to be removed from the exposed system {e4}. Removing it from the bundle is not enough, because old builds, CDN caches and copies others have already downloaded still contain the old key; this is an experience-based observation {e8}.
- **Move the call to the server.** The browser calls an app endpoint, which checks that the user is logged in, applies rate limits and quotas, then calls the provider with a key only the server knows. That is the direction the Vite docs suggest: keep secrets in a backend or serverless functions {e1}. Per-user rate limits and quotas are an experience-based measure to prevent abuse through the new endpoint itself {e8}.
- **Set spending limits and alerts on the provider side** if available, so next time you notice within hours rather than at the end of the month; an experience-based observation {e8}.
- **Block it in CI.** Add a step after the build that scans `dist/` for secret patterns and fails the build on a match. This catches exactly what Git-history secret scanning misses; an experience-based observation {e8}.

**4. Verify.** Grep the new bundle: no key string left {e1}. Calling the API with the old key must be rejected by the provider. Watch daily cost on the provider's dashboard for a few weeks; these steps are operational experience {e8}.
## Trap: the obvious fix that is wrong
**Removing the variable from the code and redeploying.** The key is still valid. OWASP puts revocation and rotation first, then removal from the exposed system {e4}. GitHub also says that when a credential leaks you should rotate it immediately, and that removing it from Git history is time-intensive and often unnecessary once it is revoked {e3}.

**Obfuscating the key in the bundle.** The browser needs the real key value to send the request, so anyone opening the Network tab sees the key in the request, however the code is obfuscated; this is an inference from how the request is sent {e8}. The Vite docs do not offer obfuscation as protection; they say to keep secrets in a backend {e1}.

**Renaming to `NEXT_PUBLIC_` or reading it at runtime from a public `config.json`.** The public prefix means it is inlined into JavaScript sent to the browser {e2}. A config file fetched by the browser is as public as the bundle; anything the browser can read, the user can read, an experience-based observation {e8}.
## Trade-offs
- **Adding a server layer** costs effort to build and run, and each call takes an extra network hop. In return you get a place to check the user, rate limit, log and switch providers without rebuilding the client; an experience-based observation {e8}.
- **Keys designed to be public** do not need hiding. Google says to always restrict Maps API keys with one type of application restriction, such as specific websites for client-side apps, plus one or more API restrictions {e5}. Google also says you are financially responsible for charges caused by abuse of unrestricted API keys {e5}. The cost: website restrictions rely on the `Referer` header, which browsers may strip or redact, so some legitimate requests can fail {e5}.
- **`NEXT_PUBLIC_` variables are frozen at build time.** If you build one Docker image and promote it across environments, every `NEXT_PUBLIC_` variable keeps its build-time value {e2}. Changing a public key also means rebuilding {e2}.
## Follow-up questions
- **Do we need to rewrite Git history to remove the key?** Not for a key that never entered Git, as here. If a key was committed, OWASP says you can squash history to before the secret was introduced, but that rewrites Git history and breaks any other links to those commits {e4}. GitHub says that once the credential is revoked, removing it from history is often unnecessary {e3}.
- **Do source maps leak anything?** Public source maps let others read the original source code, comments included; an experience-based observation {e8}. Vite has `build.sourcemap: 'hidden'`: it still generates source map files but suppresses the source map comments in the bundle, so you can upload source maps to an error tracker without serving them publicly {e6}. The `.map` files still sit in the build folder, so make sure they are not deployed to a public server; an experience-based observation {e8}.
- **Besides keys, where else does the frontend leak sensitive data?** Through logs, analytics and error trackers. OWASP lists data that should usually not be recorded directly in logs, including access tokens, passwords, sensitive [[PII]], URL userinfo and sensitive query values, and sensitive form field values in session replays {e7}. The Sentry SDK has `beforeSend`, which returns a modified event or `null` to drop it, and `beforeBreadcrumb`, which drops the breadcrumb when nothing is returned {e10}.
- **Is hiding the AI button from non-paying users enough?** No. Hiding a button is user experience, not authorization: anyone can call the endpoint with `curl`, so the endpoint must check permissions and quota itself; this falls under OWASP Top 10's Broken Access Control, not checked verbatim {e8}.
## 60-second model answer
Variables prefixed with VITE_ are hardcoded into the bundle at build time, so a key that only lived in a CI environment variable still ended up in a public JS file, and the Vite docs say not to put API keys there {e1}. Secret scanning looks at Git history, and this key never entered Git, so nobody was alerted {e3}. I measure by grepping the served bundle and checking call volume on the provider's dashboard {e1}. The first step is revoking the key and issuing a new one, because removing it from the bundle does not invalidate the old key {e4}. Then I move the call behind a server endpoint that checks login, rate limits and quotas {e1}. Obfuscation is useless because the browser must send the real key {e8}. Finally I add a CI step that scans dist for secrets. The trade-off is one more server layer to run {e8}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://vite.dev/guide/env-and-mode
  ghi-chu: "Tài liệu Vite: chỉ biến có tiền tố VITE_ được đưa ra client; mục Protecting secrets nói biến VITE_* không nên chứa thông tin nhạy cảm như API key, giá trị được gộp vào mã nguồn lúc build, nên dùng backend hoặc serverless/edge function để giữ secret."
- id: e2
  loai: nguon
  url: https://nextjs.org/docs/app/guides/environment-variables
  ghi-chu: Tài liệu Next.js nói biến không có NEXT_PUBLIC_ chỉ có ở môi trường Node, biến có NEXT_PUBLIC_ được inline vào JavaScript gửi xuống trình duyệt lúc next build, và bị đóng băng với giá trị lúc build khi đưa một image qua nhiều môi trường.
- id: e3
  loai: nguon
  url: https://docs.github.com/en/code-security/secret-scanning/introduction/about-secret-scanning
  ghi-chu: Tài liệu GitHub nói secret scanning quét toàn bộ lịch sử Git trên mọi nhánh của repository; khi nhận cảnh báo thì xoay vòng credential ngay, xóa khỏi lịch sử Git tốn công và thường không cần nếu đã thu hồi.
- id: e4
  loai: nguon
  url: https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html
  ghi-chu: "OWASP Secrets Management mục Remediation: key bị lộ phải thu hồi ngay, tạo secret mới nhanh, xóa secret khỏi hệ thống bị lộ kể cả trong code hay log; có thể squash lịch sử commit về trước lúc thêm secret nhưng việc này viết lại lịch sử Git và làm hỏng liên kết tới commit."
- id: e5
  loai: nguon
  url: https://developers.google.com/maps/api-security-best-practices
  ghi-chu: Google Maps API security best practices nói luôn giới hạn API key bằng một loại giới hạn ứng dụng (như website cụ thể cho ứng dụng client) và một hay nhiều giới hạn API, bạn chịu trách nhiệm tài chính cho chi phí do key không giới hạn bị lạm dụng, và trình duyệt có thể rút gọn header Referer làm request dùng key giới hạn theo website bị lỗi.
- id: e6
  loai: nguon
  url: https://vite.dev/config/build-options
  ghi-chu: "Tài liệu Vite build.sourcemap: giá trị 'hidden' hoạt động như true nhưng bỏ chú thích sourcemap trong file đã bundle."
- id: e7
  loai: nguon
  url: https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
  ghi-chu: OWASP Logging liệt kê dữ liệu thường không ghi thẳng vào log mà phải bỏ, che hay băm, gồm định danh phiên, access token, PII nhạy cảm, mật khẩu, userinfo và giá trị query nhạy cảm trong URL, giá trị trường form nhạy cảm trong session replay, chuỗi kết nối DB, khóa mã hóa.
- id: e8
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và suy luận (bảng sử dụng của nhà cung cấp, secret scanning theo lịch sử Git không thấy key chỉ có trong biến CI và dist, bản build cũ và cache vẫn giữ key, làm rối vô ích vì trình duyệt gửi key thật, hạn mức chi tiêu, quét dist trong CI, chi phí tầng server, source map lộ mã nguồn, ẩn nút không phải phân quyền), chưa có repro hay nguồn nguyên văn.
- id: e9
  loai: chua-kiem
  ghi-chu: Tình huống giả định để dựng đề bài, không phải sự cố hay số liệu thật.
- id: e10
  loai: nguon
  url: https://docs.sentry.io/platforms/javascript/configuration/options/
  ghi-chu: Tài liệu Sentry JavaScript nói beforeSend nhận event và trả event đã sửa hoặc null để bỏ không gửi; beforeBreadcrumb được gọi trước khi thêm breadcrumb, không trả về gì thì breadcrumb bị bỏ.
:::
