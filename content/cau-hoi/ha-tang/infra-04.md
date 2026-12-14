---
id: infra-04
mang: ha-tang
tang: vung
tags: [build-once, env-variables, runtime-config, secrets, vite]
lien-quan: [infra-03]
cap-nhat: 2026-12-14
---

:::vi
# Production chạy một bundle khác bản đã test trên staging, và khóa API tính tiền nằm trong bundle: build một lần, cấu hình lúc chạy, secret ở server
## Tình huống
Đề bài: một SPA build bằng Vite. CI build hai lần: lần đầu với `VITE_API_URL` của staging để QA test, lần sau, khi QA duyệt xong, chạy lại `vite build` trên `main` với `VITE_API_URL` của production rồi đẩy lên CDN. Tuần này có hai sự cố:

- Bản production có một lỗi QA chưa từng thấy. Hóa ra giữa hai lần build, `main` đã có thêm hai commit chưa qua QA.
- Hóa đơn dịch vụ bản đồ (tính tiền theo lượt gọi) tăng gấp khoảng 8 lần trong ba ngày {e5}. Khóa của dịch vụ được khai là `VITE_MAPS_KEY` và là loại khóa server, không giới hạn domain.
## Câu hỏi
Bạn thiết kế lại cách build và cấu hình thế nào để thứ chạy trên production đúng là thứ đã test trên staging? Và xử lý khóa bản đồ ra sao?
## Sơ đồ
Build một lần, chỉ cấu hình là khác:

```mermaid
flowchart TD
  M["Merge vào main"] --> B["Build một lần: dist gắn release ID"]
  B --> S["Deploy staging"]
  B --> P["Deploy production: cùng dist"]
  CS["config.json của staging"] --> S
  CP["config.json của production"] --> P
  subgraph SAI["Cách cũ"]
    B1["Build với VITE_API_URL staging"] --> X1["Bundle A được QA test"]
    B2["Build lại trên main với URL production"] --> X2["Bundle B chưa ai test"]
  end
```

Giá trị này nên nằm ở đâu:

```mermaid
flowchart TD
  V{"Giá trị này là gì?"} -->|"Bí mật: khóa trả phí, khóa ký"| SV["Chỉ ở server hoặc function, client gọi qua đó"]
  V -->|"Công khai, đổi theo môi trường"| RT["Nạp lúc chạy: config.json hoặc server chèn vào HTML"]
  V -->|"Công khai, giống mọi môi trường"| BT["Được thay lúc build"]
```
## Cách xử lý
**1. Đo.** Tính checksum các file trong `dist` của bản staging và bản production: khác nhau, nghĩa là hai bundle khác nhau dù cùng tên phiên bản. Tìm chuỗi khóa trong `dist`: có trong một chunk. Vite giải thích cả hai: `import.meta.env` được thay tĩnh lúc build {e1}. Biến có tiền tố `VITE_` lộ ra trong mã nguồn phía client sau khi bundle {e1}.

**2. Khoanh vùng.** Vì giá trị được nướng vào lúc build, mỗi môi trường buộc phải có một lần build riêng, và lần build sau lấy code của `main` tại thời điểm đó, không phải code QA đã duyệt. Twelve-Factor gọi đúng điều cần có: tách bạch các giai đoạn build, release và run {e3}. Giai đoạn release lấy bản build có sẵn rồi ghép với cấu hình của lần deploy {e3}. Còn khóa bản đồ: Vite ghi rõ biến `VITE_*` không được chứa thông tin nhạy cảm như API key, vì giá trị được gộp vào mã nguồn lúc build {e1}.

**3. Sửa.**
- **Thu hồi khóa ngay.** Đổi khóa ở nhà cung cấp trước mọi việc khác, vì bundle cũ và các bản đã cache vẫn chứa khóa cũ; đây là nhận định kinh nghiệm {e6}.
- **Đưa khóa về server.** Vite khuyên dùng backend server hoặc serverless, edge function để giữ secret cho production {e1}. Client gọi endpoint của bạn, endpoint giữ khóa mới và có thể giới hạn tần suất. Nếu dịch vụ có loại khóa dành cho trình duyệt thì dùng loại đó kèm giới hạn theo domain.
- **Build một lần sau khi merge.** Mỗi bản build có một release ID duy nhất, ví dụ timestamp hoặc số tăng dần {e3}. Chính `dist` đó đi qua staging rồi production.
- **[[Runtime config]] cho giá trị công khai đổi theo môi trường.** App tải `/config.json` (URL API, DSN theo dõi lỗi, cờ tính năng) trước khi khởi động, mỗi môi trường phục vụ một file khác nhau. Giá trị công khai và giống mọi môi trường thì vẫn để Vite thay lúc build.
- **Chặn tái phát.** Thêm bước CI tìm mẫu khóa trong `dist` và repo, thấy thì fail; đây là gợi ý thiết kế {e6}.

**4. Kiểm lại.** Checksum `dist` trên staging và production phải giống hệt nhau. Đổi `config.json` của staging không cần build lại. Khóa cũ gọi thử phải bị từ chối, và hóa đơn trở về mức cũ.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa hay gặp với khóa là xóa `VITE_MAPS_KEY` khỏi code, deploy lại và coi như xong. Khóa đã lộ vẫn còn trong các bundle cũ người dùng đã tải, trong cache và trong lịch sử git, nên không thu hồi thì kẻ xấu vẫn dùng được; đây là nhận định kinh nghiệm {e6}. Một biến thể khác là mã hóa base64 hay "làm rối" khóa trong bundle: mọi thứ trong bundle đều nằm ở client {e1}, nên code giải mã cũng nằm ngay đó.

Cách sai với chuyện build là giữ hai lần build nhưng "khóa `main`" trong lúc QA. Nó giảm rủi ro chứ không loại bỏ: lần build thứ hai vẫn có thể khác, và team bị chặn merge trong lúc chờ QA; đây là nhận định kinh nghiệm {e6}.
## Đánh đổi
- **Thêm một request trước khi app khởi động.** Runtime config bắt app chờ `config.json` rồi mới render; đây là nhận định kinh nghiệm {e6}. File này cũng không được cache lâu, vì đổi cấu hình phải có hiệu lực ngay.
- **Mất tối ưu lúc build.** Vite thay tĩnh `import.meta.env` lúc build chính là để tree shaking hiệu quả {e1}. Cờ tính năng đọc lúc chạy thì nhánh code bị tắt vẫn nằm trong bundle.
- **Khi nào không cần.** App chỉ có một môi trường, hoặc mọi giá trị đều giống nhau giữa các môi trường, thì thay lúc build là đơn giản và đủ; đây là nhận định kinh nghiệm {e6}.
## Câu đào sâu
- **Next.js với `NEXT_PUBLIC_` có build một lần được không?** Không trọn vẹn. Biến `NEXT_PUBLIC_` được inline vào bundle JavaScript lúc `next build` {e2}. Nếu deploy một Docker image cho nhiều môi trường, mọi biến `NEXT_PUBLIC_` bị đóng băng ở giá trị lúc build {e2}. Code server đọc biến môi trường trong lúc dynamic rendering thì lấy giá trị lúc chạy, nên một image vẫn promote được qua nhiều môi trường {e2}. Cần giá trị lúc chạy ở client thì phải tự làm API trả về {e2}.
- **"Promote to Production" từ một preview trên Vercel có phải build một lần không?** Không. Vercel build lại deployment với biến môi trường Production rồi mới gán domain production {e4}. Muốn promote mà không build lại thì phải tạo staged production deployment {e4}.
- **`config.json` tải lỗi thì app làm gì?** Dừng và báo lỗi rõ ràng, đừng âm thầm rơi về giá trị mặc định trỏ tới production; đây là gợi ý thiết kế {e6}. Mặc định sai môi trường có thể làm staging ghi vào dữ liệu thật.
- **DSN của công cụ theo dõi lỗi hay key analytics có phải secret không?** Chúng được thiết kế để nằm ở client và không cho quyền đọc dữ liệu, nhưng vẫn bị lạm dụng để gửi rác; câu hỏi đúng là "lộ ra thì kẻ xấu làm được gì". Đây là nhận định kinh nghiệm {e6}.
- **Làm sao biết bản đang chạy là bản nào?** Gắn release ID duy nhất cho mỗi bản build {e3}, ghi nó vào HTML hoặc header và vào công cụ theo dõi lỗi để lọc lỗi theo release.
## Trả lời mẫu 60 giây
Gốc của cả hai sự cố là nướng cấu hình vào lúc build. Vite thay `import.meta.env` tĩnh lúc build {e1}, nên mỗi môi trường phải build riêng, và bản production là code chưa ai test. Tôi đo bằng checksum `dist` giữa hai môi trường và tìm chuỗi khóa trong bundle. Cách sửa: build một lần sau khi merge, gắn release ID {e3}, rồi đưa đúng bản đó qua staging và production, chỉ cấu hình là khác, theo tinh thần tách build, release, run của Twelve-Factor {e3}. Giá trị công khai đổi theo môi trường thì nạp lúc chạy từ `config.json`. Khóa bản đồ thì thu hồi ngay, vì xóa khỏi code không đủ {e6}, và chuyển lời gọi về server, vì biến `VITE_` không được chứa secret {e1}. Cái giá là thêm một request trước khi app khởi động {e6} và mất phần tree shaking theo cờ lúc build {e1}. Với Next.js cũng vậy: `NEXT_PUBLIC_` bị đóng băng lúc build {e2}.
:::

:::en
# Production runs a different bundle from the one tested on staging, and a paid API key sits in the bundle: build once, configure at runtime, keep secrets on the server
## Scenario
The setup: a SPA built with Vite. CI builds twice: first with the staging `VITE_API_URL` for QA, then, once QA signs off, it runs `vite build` again on `main` with the production `VITE_API_URL` and pushes the result to the CDN. This week there were two incidents:

- The production release has a bug QA never saw. It turns out `main` got two more commits, never QA'd, between the two builds.
- The maps service bill (charged per call) grew about 8 times in three days {e5}. Its key is declared as `VITE_MAPS_KEY` and is a server key with no domain restriction.
## Question
How do you redesign the build and configuration so that what runs in production is exactly what was tested on staging? And what do you do about the maps key?
## Diagram
Build once; only configuration differs:

```mermaid
flowchart TD
  M["Merge to main"] --> B["Build once: dist tagged with a release ID"]
  B --> S["Deploy to staging"]
  B --> P["Deploy to production: the same dist"]
  CS["staging config.json"] --> S
  CP["production config.json"] --> P
  subgraph SAI["The old way"]
    B1["Build with the staging VITE_API_URL"] --> X1["Bundle A, tested by QA"]
    B2["Rebuild main with the production URL"] --> X2["Bundle B, never tested"]
  end
```

Where a value should live:

```mermaid
flowchart TD
  V{"What is this value?"} -->|"Secret: paid key, signing key"| SV["Only on a server or function, the client calls through it"]
  V -->|"Public, differs per environment"| RT["Load at runtime: config.json or injected into HTML by the server"]
  V -->|"Public, same in every environment"| BT["Replaced at build time"]
```
## How to approach it
**1. Measure.** Compute checksums of the files in `dist` for the staging and production releases: they differ, so these are two different bundles under the same version name. Search `dist` for the key string: it is in one chunk. Vite explains both: `import.meta.env` is statically replaced at build time {e1}. Variables prefixed with `VITE_` are exposed in client-side source code after bundling {e1}.

**2. Narrow it down.** Because values are baked in at build time, each environment needs its own build, and the later build takes whatever `main` is at that moment, not the code QA approved. Twelve-Factor names what is missing: strict separation between the build, release and run stages {e3}. The release stage takes an existing build and combines it with the deploy's current config {e3}. As for the maps key, Vite states that `VITE_*` variables should not contain sensitive information such as API keys, because their values are bundled into the source code at build time {e1}.

**3. Fix.**
- **Revoke the key immediately.** Rotate it at the provider before anything else, because old bundles and cached copies still contain the old key; this is an experience-based judgement {e6}.
- **Move the key to a server.** Vite recommends a backend server or serverless or edge functions to properly secure secrets in production {e1}. The client calls your endpoint, which holds the new key and can apply rate limits. If the service offers a browser key type, use that with a domain restriction.
- **Build once after merging.** Each build gets a unique release ID, such as a timestamp or an incrementing number {e3}. That same `dist` goes through staging and then production.
- **[[Runtime config]] for public values that differ per environment.** The app loads `/config.json` (API URL, error tracker DSN, feature flags) before starting, and each environment serves its own file. Public values that are the same everywhere can still be replaced by Vite at build time.
- **Prevent a repeat.** Add a CI step that searches `dist` and the repo for key patterns and fails if one is found; this is a design suggestion {e6}.

**4. Verify.** The `dist` checksums on staging and production must be identical. Changing the staging `config.json` must not require a rebuild. A test call with the old key must be rejected, and the bill returns to its old level.
## Trap: the obvious fix that is wrong
The common fix for the key is to delete `VITE_MAPS_KEY` from the code, redeploy and call it done. The leaked key still lives in old bundles users have downloaded, in caches and in git history, so without revoking it attackers can keep using it; this is an experience-based judgement {e6}. A variant is base64-encoding or "obfuscating" the key in the bundle: everything in the bundle sits on the client {e1}, so the decoding code is right there too.

The wrong fix for the build is keeping two builds but "freezing `main`" while QA runs. That lowers the risk without removing it: the second build can still differ, and the team is blocked from merging while waiting for QA; this is an experience-based judgement {e6}.
## Trade-offs
- **One more request before the app starts.** Runtime config makes the app wait for `config.json` before rendering; this is an experience-based judgement {e6}. The file also must not be cached for long, because configuration changes have to take effect immediately.
- **Losing build-time optimisation.** Vite replaces `import.meta.env` statically at build time precisely to make tree-shaking effective {e1}. With flags read at runtime, the disabled code path stays in the bundle.
- **When you do not need it.** An app with a single environment, or whose values are identical across environments, is fine with build-time replacement, which is simpler; this is an experience-based judgement {e6}.
## Follow-up questions
- **Can Next.js with `NEXT_PUBLIC_` build once?** Not fully. `NEXT_PUBLIC_` variables are inlined into the JavaScript bundle during `next build` {e2}. If you deploy a single Docker image to multiple environments, all `NEXT_PUBLIC_` variables are frozen with the value evaluated at build time {e2}. Server code that reads environment variables during dynamic rendering gets runtime values, so one image can still be promoted through several environments {e2}. If the client needs runtime values, you have to set up your own API to provide them {e2}.
- **Is "Promote to Production" from a Vercel preview a build-once promotion?** No. Vercel rebuilds the deployment with your Production environment variables and then assigns the production domains {e4}. To promote without rebuilding, you stage a production deployment instead {e4}.
- **What does the app do if `config.json` fails to load?** Stop and show a clear error; do not silently fall back to defaults pointing at production; this is a design suggestion {e6}. A wrong-environment default could make staging write to real data.
- **Is an error tracker DSN or an analytics key a secret?** They are designed to live in the client and grant no read access, but they can still be abused to send junk; the right question is "what can an attacker do with it". This is an experience-based judgement {e6}.
- **How do you know which build is running?** Give every build a unique release ID {e3}, and put it in the HTML or a header and in the error tracker so you can filter errors by release.
## 60-second model answer
Both incidents come from baking configuration in at build time. Vite replaces `import.meta.env` statically at build time {e1}, so each environment needs its own build, and the production bundle is code nobody tested. I measure by comparing `dist` checksums across environments and searching the bundle for the key. The fix is to build once after merging, tag it with a release ID {e3}, and move that exact build through staging and production with only configuration changing, following Twelve-Factor's separation of build, release and run {e3}. Public values that vary per environment are loaded at runtime from `config.json`. The maps key gets revoked right away, because deleting it from code is not enough {e6}, and the calls move to a server, since `VITE_` variables must not hold secrets {e1}. The cost is one more request before startup {e6} and losing build-time tree-shaking of flags {e1}. Next.js is the same: `NEXT_PUBLIC_` values are frozen at build time {e2}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://vite.dev/guide/env-and-mode
  ghi-chu: "Trang nói các hằng import.meta.env are defined as global variables during dev and statically replaced at build time to make tree-shaking effective; Variables prefixed with VITE_ will be exposed in client-side source code after Vite bundling; mục Protecting secrets nói VITE_* variables should not contain sensitive information such as API keys. The values of these variables are bundled into your source code at build time. For production deployments, consider a backend server or serverless/edge functions to properly secure secrets."
- id: e2
  loai: nguon
  url: https://nextjs.org/docs/app/guides/environment-variables
  ghi-chu: "Trang nói public environment variables will be inlined into the JavaScript bundle during next build; if you build and deploy a single Docker image to multiple environments, all NEXT_PUBLIC_ variables will be frozen with the value evaluated at build time; If you need access to runtime environment values, you'll have to set up your own API to provide them to the client; đọc biến trên server during dynamic rendering This allows you to use a singular Docker image that can be promoted through multiple environments with different values."
- id: e3
  loai: nguon
  url: https://12factor.net/build-release-run
  ghi-chu: "Trang nói The twelve-factor app uses strict separation between the build, release, and run stages; The release stage takes the build produced by the build stage and combines it with the deploy's current config; Every release should always have a unique release ID, such as a timestamp of the release hoặc an incrementing number."
- id: e4
  loai: nguon
  url: https://vercel.com/docs/deployments/environments
  ghi-chu: "Trang nói khi Promote to Production từ preview, Vercel rebuilds the deployment with your Production environment variables, then assigns your production domains to it, và To promote a build without rebuilding it, stage a production deployment instead."
- id: e5
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e6
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và gợi ý thiết kế chưa đối chiếu nguồn - phải thu hồi khóa đã lộ vì bundle cũ, cache và lịch sử git vẫn giữ; khóa main trong lúc QA không loại bỏ rủi ro; runtime config thêm một request và không được cache lâu; khi nào không cần runtime config; xử lý khi config.json tải lỗi; DSN và key analytics được thiết kế để công khai; bước CI quét khóa trong dist.
:::
