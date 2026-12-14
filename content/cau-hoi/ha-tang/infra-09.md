---
id: infra-09
mang: ha-tang
tang: khai-niem
tags: [source-map, sentry, release-health, debug-id, canary]
lien-quan: [js-19, js-20, js-23]
cap-nhat: 2026-12-14
---

:::vi
# Stack trace trên Sentry chỉ còn main.3f9a.js:1:48213, sửa bằng cách public source map thì đội bảo mật tải được mã nguồn: upload source map đúng cách và dùng release health để quyết định rollback
## Tình huống
Đề bài: một SPA build bằng Vite, lỗi production được gửi lên Sentry. Pipeline CI có hai job: job "release" chạy `vite build` có plugin Sentry để upload [[Source map]], còn job "deploy" chạy lại `vite build` bằng cấu hình thường rồi đẩy `dist` lên CDN. Mọi stack trace trên Sentry chỉ còn dạng `TypeError ... at a.b (main.3f9a.js:1:48213)`. Một bạn sửa bằng cách bật `build.sourcemap: true` cho build deploy để file `.map` nằm cạnh bundle. Một tuần sau, đội bảo mật báo có thể tải gần nguyên mã nguồn từ `/assets/*.js.map`. Cùng lúc, team muốn dùng dữ liệu lỗi để quyết định mở rộng hay dừng canary, và sau lần deploy gần nhất số lỗi tăng gấp ba trong 30 phút đầu {e9}.
## Câu hỏi
Vì sao stack trace không được ánh xạ? Bạn sửa pipeline thế nào để có stack trace đọc được mà không public mã nguồn, và dùng dữ liệu theo release ra sao để quyết định rollback?
## Sơ đồ
Một lần build, cùng một `dist` cho upload và deploy:

```mermaid
sequenceDiagram
  participant CI as Job build duy nhất
  participant ET as Sentry
  participant CDN as CDN
  participant B as Trình duyệt
  CI->>CI: vite build, plugin chèn Debug ID, source map hidden
  CI->>ET: Upload file .map bằng token trong secret của CI
  CI->>CI: Xóa .map khỏi dist sau khi upload
  CI->>CDN: Deploy đúng dist đó, không có .map
  B->>ET: Gửi lỗi kèm stack đã minify, Debug ID, release
  ET->>ET: Tra map theo Debug ID, ra file và dòng gốc
```

Quyết định canary dựa trên dữ liệu theo release:

```mermaid
flowchart TD
  NEW["Release mới đạt đủ adoption"] --> CMP{"Crash free sessions thấp hơn release trước quá ngưỡng đặt sẵn?"}
  CMP -->|"Có"| TYPE{"Lỗi tăng là lỗi tải chunk từ tab cũ?"}
  TYPE -->|"Đúng"| KEEP["Không rollback, xử lý ở hosting và client"]
  TYPE -->|"Không"| RB["Dừng canary, rollback"]
  CMP -->|"Không"| GO["Mở rộng canary"]
```
## Cách xử lý
**Đo.** Mở một event trên Sentry và đọc phần thông báo xử lý source map: nó nói lý do không ánh xạ được. Theo tài liệu Sentry, mặc định Sentry ghép source map với bundle bằng Debug ID được chèn vào output lúc build {e3}. Sentry liệt kê một lỗi thường gặp: "Sentry not part of build pipeline", tức code đã deploy thiếu Debug ID {e3}. Mở bundle trên CDN và tìm Debug ID để xác nhận.

**Khoanh vùng.** Bundle trên CDN do job "deploy" tạo, không có plugin Sentry, nên không mang Debug ID nào khớp với map đã upload ở job "release" {e3}. Đây là hậu quả của việc build hai lần thay vì build một lần rồi dùng cùng artifact. Còn chuyện lộ mã nguồn: với `build.sourcemap: true`, Vite tạo file map riêng và giữ comment trỏ tới map trong bundle {e1}. File `.map` được deploy cùng bundle thì ai cũng tải được.

**Sửa.**

1. **Build một lần.** Một job chạy `vite build` có plugin Sentry, upload map, rồi deploy chính `dist` đó.
2. **Để plugin lo source map.** Không tự đặt `build.sourcemap`: khi đó plugin Sentry cho Vite tự bật source map dạng hidden, upload lên Sentry rồi xóa khỏi output build {e4}. Dạng `'hidden'` giống `true` nhưng bỏ comment trỏ tới map trong bundle {e1}. Nếu bạn tự đặt `build.sourcemap`, plugin upload nhưng giữ map trong output, nơi chúng có thể bị public; muốn xóa sau upload thì đặt `sourcemaps.delete: true` {e4}.
3. **Token upload là secret.** Truyền auth token qua biến môi trường của CI {e4}. Nếu dùng file `.env.sentry-build-plugin` thì phải thêm vào `.gitignore` vì đây là dữ liệu nhạy cảm {e4}.
4. **Dọn phần đã lộ.** Xóa các file `.map` đang có trên CDN, purge cache, và coi như mã nguồn cũ đã lộ; đây là kinh nghiệm {e10}.
5. **Gắn release.** Truyền `release` khi khởi tạo SDK; tên release được gắn vào mỗi event {e5}. Từ đó có [[Release health]].

**Dùng release health để quyết định.** Crash free sessions là phần trăm phiên không kết thúc bằng crash trong khoảng thời gian đã chọn; crash free users là phần trăm người dùng không gặp crash {e6}. Với ứng dụng JavaScript, Sentry tạo một session mỗi lần tải trang, và ở SPA thì cả mỗi lần đổi route {e6}. Dữ liệu session không bị lấy mẫu {e6}. So crash free sessions của release mới với release trước khi release mới đã có đủ phiên, đặt ngưỡng dừng từ trước; ngưỡng cụ thể là quyết định của team {e10}. Sentry có crash rate monitor để báo khi tỉ lệ crash free tụt dưới một ngưỡng {e6}. Với đợt lỗi tăng gấp ba sau deploy, trước tiên xem đó là lỗi gì: nếu phần lớn là lỗi tải chunk từ tab mở trước deploy thì bản mới không hỏng, rollback không giúp {e10}.

**Kiểm lại.** Cố ý ném một lỗi ở môi trường preview: stack trace trên Sentry phải ra đúng file `.tsx` và dòng. Gọi `curl -I` một đường `/assets/*.js.map`: phải là 404. Kiểm bundle không còn comment `sourceMappingURL`.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa hiển nhiên là bật `build.sourcemap: true` để map nằm cạnh bundle. Stack trace có thể đọc được trở lại, vì Sentry nói với ứng dụng trình duyệt cũng có thể host source map công khai, dù họ khuyên mạnh việc upload trong quy trình build {e3}. Nhưng file map cho mọi người tải mã nguồn gốc. Tệ hơn, khi đã dùng plugin mà vẫn tự bật `build.sourcemap`, plugin giữ map trong output nên map vẫn public dù đã upload {e4}.

Bẫy thứ hai là chặn `*.map` ở CDN rồi coi như xong. Đó là lớp phòng thủ thêm, không phải cách sửa: build vẫn sinh map public nếu ai đó đổi cấu hình CDN, và bundle vẫn trỏ tới map. Đây là nhận định kinh nghiệm {e10}.
## Đánh đổi
- **Hidden map và upload riêng:** mã nguồn không lộ, nhưng dev không debug trực tiếp bằng DevTools trên production được nữa, và pipeline phụ thuộc token upload; đây là kinh nghiệm {e10}.
- **Public map:** debug dễ, đổi lại lộ comment, tên nội bộ và đường dẫn API chưa công bố. Bảo mật không được dựa vào việc giấu mã client; đây là kinh nghiệm {e10}.
- **Quyết định theo release health:** cần đủ phiên của release mới mới có ý nghĩa, nên canary nhỏ sẽ phải chờ lâu hơn trước khi đủ dữ liệu; đây là kinh nghiệm {e10}.
## Câu đào sâu
- **Lộ source map có phải lỗ hổng không?** Không trực tiếp. Nếu có secret trong bundle thì vấn đề là secret, không phải map: tài liệu Vite nói biến `VITE_*` không được chứa thông tin nhạy cảm như API key, vì giá trị của chúng được đóng vào mã nguồn lúc build {e7}.
- **Thử ở máy bằng `vite dev` mà không thấy map được upload?** Plugin Sentry cho Vite không upload source map ở chế độ watch hay development; muốn kiểm thì chạy build production {e4}.
- **Với web, "crash" nghĩa là gì?** Sentry định nghĩa crash là ứng dụng bị crash cứng, còn unhandled là lỗi không được ứng dụng xử lý tường minh, và từ v25.9.0 hai loại được đếm riêng {e6}. Đọc định nghĩa này trước khi đặt ngưỡng rollback.
- **Lỗi tăng vọt sau deploy toàn là lỗi tải chunk thì có rollback không?** Thường không: đó là tab cũ xin asset đã xóa, bản mới không hỏng, rollback lại tạo thêm một lần deploy nữa. Gắn nhãn riêng cho loại lỗi này để nó không lẫn vào chỉ số quyết định; đây là kinh nghiệm {e10}.
- **Adoption nghĩa là gì?** Theo Sentry, session adoption là số session của một release trong 24 giờ qua {e6}.
## Trả lời mẫu 60 giây
Stack trace chưa được ánh xạ vì Sentry ghép map với bundle bằng Debug ID chèn lúc build, mà bundle đã deploy đến từ một lần build khác, không có plugin, nên thiếu Debug ID {e3}. Bật source map công khai làm stack trace đọc được, nhưng cho mọi người tải mã nguồn. Tôi sửa bằng một lần build duy nhất: plugin Sentry bật source map dạng hidden, upload, xóa map khỏi output, rồi deploy đúng `dist` đó {e4}. Token upload nằm trong secret của CI. Tôi gắn release khi khởi tạo SDK để mỗi event mang tên release {e5}. Rồi tôi so crash free sessions của release mới với release trước, theo ngưỡng đặt sẵn, để mở rộng hay dừng canary {e6}. Đánh đổi là không debug trực tiếp trên production được, và canary nhỏ cần thời gian mới đủ dữ liệu {e10}.
:::

:::en
# Sentry stack traces show only main.3f9a.js:1:48213, and making source maps public lets the security team download the source: uploading source maps properly and using release health to decide on rollback
## Scenario
The setup: a single-page app built with Vite sends production errors to Sentry. The CI pipeline has two jobs: a "release" job runs `vite build` with the Sentry plugin to upload [[Source map]] files, and a "deploy" job runs `vite build` again with the plain config and pushes `dist` to the CDN. Every stack trace in Sentry looks like `TypeError ... at a.b (main.3f9a.js:1:48213)`. Someone fixes it by enabling `build.sourcemap: true` in the deploy build so the `.map` files sit next to the bundle. A week later, the security team reports that nearly the full source code can be downloaded from `/assets/*.js.map`. At the same time, the team wants to use error data to decide whether to widen or stop a canary, and after the latest deploy the error count tripled in the first 30 minutes {e9}.
## Question
Why are stack traces not mapped? How do you fix the pipeline so stack traces are readable without making the source public, and how do you use per-release data to decide on a rollback?
## Diagram
One build, the same `dist` for upload and deploy:

```mermaid
sequenceDiagram
  participant CI as Single build job
  participant ET as Sentry
  participant CDN as CDN
  participant B as Browser
  CI->>CI: vite build, plugin injects Debug IDs, hidden source maps
  CI->>ET: Upload .map files with a token from CI secrets
  CI->>CI: Delete .map files from dist after upload
  CI->>CDN: Deploy that exact dist, without .map files
  B->>ET: Send the error with minified stack, Debug ID, release
  ET->>ET: Look up the map by Debug ID, get the original file and line
```

Deciding on the canary from per-release data:

```mermaid
flowchart TD
  NEW["New release reaches enough adoption"] --> CMP{"Crash free sessions below the previous release by more than the preset threshold?"}
  CMP -->|"Yes"| TYPE{"Is the increase chunk load errors from old tabs?"}
  TYPE -->|"Yes"| KEEP["Do not roll back, fix it in hosting and on the client"]
  TYPE -->|"No"| RB["Stop the canary, roll back"]
  CMP -->|"No"| GO["Widen the canary"]
```
## How to approach it
**Measure.** Open one event in Sentry and read the source map processing notice: it states why mapping failed. Per Sentry's docs, by default Sentry links source maps to bundles using Debug IDs injected into the build output {e3}. Sentry lists a common problem: "Sentry not part of build pipeline", meaning the deployed code is missing Debug IDs {e3}. Open the bundle on the CDN and look for a Debug ID to confirm.

**Narrow it down.** The bundle on the CDN was produced by the "deploy" job, which has no Sentry plugin, so it carries no Debug ID that matches the maps uploaded by the "release" job {e3}. This is what happens when you build twice instead of building once and reusing the same artifact. As for the source leak: with `build.sourcemap: true`, Vite creates a separate map file and keeps the comment pointing to it in the bundle {e1}. A `.map` file deployed with the bundle can be downloaded by anyone.

**Fix.**

1. **Build once.** One job runs `vite build` with the Sentry plugin, uploads the maps, then deploys that same `dist`.
2. **Let the plugin handle source maps.** Do not set `build.sourcemap` yourself: then the Sentry Vite plugin turns on hidden source maps, uploads them to Sentry and removes them from the build output {e4}. The `'hidden'` mode works like `true` except that the sourcemap comments in the bundle are suppressed {e1}. If you do set `build.sourcemap` yourself, the plugin uploads the maps but keeps them in the output, where they can be public; to delete them after upload, set `sourcemaps.delete: true` {e4}.
3. **The upload token is a secret.** Pass the auth token through a CI environment variable {e4}. If you use a `.env.sentry-build-plugin` file, add it to `.gitignore`, because it is sensitive data {e4}.
4. **Clean up what leaked.** Delete the existing `.map` files on the CDN, purge the cache, and assume the old source has leaked; this is experience {e10}.
5. **Tag the release.** Pass `release` when initialising the SDK; the release name is attached to each event {e5}. That unlocks [[Release health]].

**Use release health to decide.** Crash free sessions is the percentage of sessions in the selected time range not ended by a crash; crash free users is the percentage of users who did not experience a crash {e6}. For JavaScript apps, Sentry creates a session on every page load, and in an SPA also on every navigation change {e6}. Session data has no sampling applied {e6}. Compare the new release's crash free sessions with the previous release once the new one has enough sessions, with a stop threshold set in advance; the exact threshold is a team decision {e10}. Sentry has crash rate monitors that alert when the crash free percentage falls below a threshold {e6}. For the tripled error count after the deploy, first look at what the errors are: if most are chunk load errors from tabs opened before the deploy, the new version is not broken and rolling back will not help {e10}.

**Verify.** Throw a deliberate error in the preview environment: the Sentry stack trace must point to the right `.tsx` file and line. Run `curl -I` on an `/assets/*.js.map` path: it must return 404. Check that the bundle no longer has a `sourceMappingURL` comment.
## Trap: the obvious fix that is wrong
The obvious fix is enabling `build.sourcemap: true` so the maps sit next to the bundle. Stack traces may become readable again, since Sentry says browser apps can also host source maps publicly, though it strongly recommends uploading them as part of the build {e3}. But the map files let anyone download the original source. Worse, if you use the plugin and still set `build.sourcemap` yourself, the plugin keeps the maps in the output, so they stay public even after upload {e4}.

The second trap is blocking `*.map` at the CDN and calling it done. That is an extra layer of defence, not a fix: the build still produces public maps if someone changes the CDN config, and the bundle still points to them. This is an experience-based view {e10}.
## Trade-offs
- **Hidden maps with a separate upload:** the source does not leak, but developers can no longer debug production directly in DevTools, and the pipeline depends on an upload token; this is experience {e10}.
- **Public maps:** easy debugging, at the cost of exposing comments, internal names and unannounced API paths. Security must not rely on hiding client code; this is experience {e10}.
- **Deciding by release health:** the new release needs enough sessions to be meaningful, so a small canary has to wait longer before it has enough data; this is experience {e10}.
## Follow-up questions
- **Is a leaked source map a vulnerability?** Not directly. If there is a secret in the bundle, the problem is the secret, not the map: the Vite docs say `VITE_*` variables must not contain sensitive information such as API keys, because their values are bundled into your source code at build time {e7}.
- **Testing locally with `vite dev` and no maps get uploaded?** The Sentry Vite plugin does not upload source maps in watch or development mode; run a production build to test {e4}.
- **On the web, what does "crash" mean?** Sentry defines a crash as a hard crash of the application, and unhandled as an error not explicitly handled by the application, and since v25.9.0 the two are counted separately {e6}. Read this definition before setting a rollback threshold.
- **Errors spike after a deploy but they are all chunk load errors: do you roll back?** Usually not: those are old tabs requesting deleted assets, the new version is not broken, and rolling back just adds another deploy. Tag this error type separately so it does not pollute the decision metrics; this is experience {e10}.
- **What does adoption mean?** Per Sentry, session adoption is the number of sessions of a release in the last 24 hours {e6}.
## 60-second model answer
Stack traces were not mapped because Sentry links maps to bundles by Debug IDs injected at build time, and the deployed bundle came from a different build without the plugin, so it had no Debug IDs {e3}. Making source maps public makes traces readable but lets anyone download the source. I fix it with a single build: the Sentry plugin turns on hidden source maps, uploads them, removes them from the output, and I deploy that exact `dist` {e4}. The upload token lives in CI secrets. I set the release when initialising the SDK so every event carries the release name {e5}. Then I compare the new release's crash free sessions with the previous one, against a preset threshold, to widen or stop the canary {e6}. The trade-off is no direct debugging in production, and small canaries need time to gather enough data {e10}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://vite.dev/config/build-options
  ghi-chu: "Vite build.sourcemap: true tạo file sourcemap riêng; 'hidden' giống true nhưng bỏ comment sourcemap trong file đã bundle."
- id: e3
  loai: nguon
  url: https://docs.sentry.io/platforms/javascript/sourcemaps/
  ghi-chu: "Sentry: mặc định ghép source map bằng cách chèn Debug ID vào output build; khuyên mạnh upload source map trong quy trình build, nhưng với ứng dụng trình duyệt cũng có thể host source map công khai; lỗi thường gặp \"Sentry not part of build pipeline\" là code đã deploy thiếu Debug ID."
- id: e4
  loai: nguon
  url: https://docs.sentry.io/platforms/javascript/sourcemaps/uploading/vite/
  ghi-chu: "Plugin Sentry cho Vite: không đặt build.sourcemap thì plugin bật source map hidden, upload rồi xóa khỏi output; tự đặt build.sourcemap thì plugin upload và giữ map trong output, nơi có thể bị public, muốn xóa thì đặt sourcemaps.delete: true; không upload ở chế độ watch/development; auth token qua SENTRY_AUTH_TOKEN, file .env.sentry-build-plugin phải thêm vào .gitignore vì là dữ liệu nhạy cảm, khuyên đặt token trong môi trường CI/CD."
- id: e5
  loai: nguon
  url: https://docs.sentry.io/platforms/javascript/configuration/releases/
  ghi-chu: "Sentry: đặt release name thì mỗi event được gắn tên release đó; nên đặt release name khi build và deploy."
- id: e6
  loai: nguon
  url: https://docs.sentry.io/product/releases/health/
  ghi-chu: "Sentry release health: crash free sessions là phần trăm session không kết thúc bằng crash trong khoảng thời gian đã chọn, crash free users là phần trăm người dùng không gặp crash; ứng dụng JavaScript tạo session mỗi lần tải trang và mỗi lần đổi route ở SPA; dữ liệu session không lấy mẫu; crash là crash cứng, unhandled là lỗi không được xử lý tường minh, từ v25.9.0 đếm riêng; session adoption là số session của release trong 24 giờ qua; có crash rate monitor báo khi tỉ lệ crash free tụt dưới ngưỡng."
- id: e7
  loai: nguon
  url: https://vite.dev/guide/env-and-mode
  ghi-chu: "Vite: biến VITE_* không được chứa thông tin nhạy cảm như API key, vì giá trị được đóng vào mã nguồn lúc build."
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: "Nhận định kinh nghiệm chưa đối chiếu nguồn: dọn map đã lộ và coi mã cũ đã lộ, chặn *.map ở CDN chỉ là lớp phòng thủ thêm, ngưỡng rollback do team đặt, lỗi tải chunk sau deploy không phải lý do rollback, cái giá của hidden map và public map, canary nhỏ cần thời gian để đủ dữ liệu."
:::
