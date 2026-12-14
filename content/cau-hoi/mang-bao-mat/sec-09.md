---
id: sec-09
mang: mang-bao-mat
tang: sau
tags: [supply-chain, npm, lockfile, install-scripts, incident-response]
lien-quan: [js-19, sec-07, sec-10]
cap-nhat: 2026-12-14
---

:::vi
# Tin báo một gói npm phổ biến bị chiếm và phát hành bản độc trong đêm: xác định mình có dính không, xử lý, và chặn lần sau
## Tình huống
Đề bài: sáng thứ Hai, một bản tin bảo mật báo gói `color-kit` (một [[Transitive dependency]] của thư viện biểu đồ mà app đang dùng) bị chiếm tài khoản người duy trì, và hai phiên bản độc được phát hành rạng sáng Chủ nhật trước khi bị gỡ {e10}. Mã độc quét máy đang cài để tìm token GitHub, token npm và khóa cloud, rồi dùng token npm của nạn nhân để phát hành bản độc của các gói khác mà họ sở hữu, giống kiểu sâu Shai-Hulud mà CISA cảnh báo năm 2025 {e1}.

Repo có `package-lock.json` được commit. CI chạy `npm install` rồi build. Vài lập trình viên có thói quen chạy `npm update` vào cuối tuần. Sếp hỏi: "Mình có dính không? Có lockfile rồi thì chắc an toàn chứ?"
## Câu hỏi
Bạn trả lời "có dính không" bằng cách nào, xử lý ra sao nếu dính, và đổi những gì trong quy trình để lần sau một bản độc mới phát hành không vào được máy dev hay CI?
## Sơ đồ
Các điểm mà một bản độc mới có thể đi vào, và lớp chặn ở từng điểm {e2} {e3} {e4}:

```mermaid
flowchart LR
  REG["Registry: bản độc vừa phát hành"] --> UPD["Dev chạy npm update hoặc thêm gói"]
  UPD --> LOCK["package-lock.json đổi, vào PR"]
  UPD --> SCR["Install script chạy trên máy dev: đánh cắp token"]
  LOCK --> CI["CI cài theo lockfile"]
  CI --> BUN["Bundle production"]
  AGE["Tuổi phát hành tối thiểu"] -.->|"chặn bản quá mới"| UPD
  ALLOW["allowScripts: chặn script chưa duyệt"] -.-> SCR
  REV["Review diff lockfile"] -.-> LOCK
  NCI["npm ci: lỗi nếu lockfile lệch"] -.-> CI
```

Trình tự trả lời câu "có dính không" {e1} {e13}:

```mermaid
flowchart TD
  Q["Gói và phiên bản bị nêu"] --> L{"Lockfile, kể cả nhánh lồng, từng trỏ tới bản độc?"}
  L -->|"Không, ở mọi commit trong khung giờ"| M{"Máy dev nào cài hoặc update trong khung giờ?"}
  L -->|"Có"| C["Coi như dính: build và máy cài đều nghi"]
  M -->|"Không"| S["Không dính, vẫn bật lớp chặn cho lần sau"]
  M -->|"Có"| C
  C --> R["Ghim bản sạch, xóa cache artifact, xoay vòng mọi credential, rà dấu vết"]
```
## Cách xử lý
**1. Đo.** Làm theo trình tự CISA khuyên cho sự cố Shai-Hulud: rà toàn bộ dependency, tìm trong `package-lock.json` các gói bị nêu, kể cả gói nằm sâu trong cây phụ thuộc, và tìm các bản bị nêu trong kho artifact và cache {e1}. `npm explain color-kit` in chuỗi phụ thuộc làm gói đó được cài {e13}. Chạy lệnh này và grep lockfile trên mọi commit của nhánh chính trong khung giờ bản độc còn trên registry, không chỉ commit hiện tại. Đối chiếu log CI xem các lần cài trong khung giờ đó lấy phiên bản nào. Hỏi từng lập trình viên có chạy `npm install` hay `npm update` trong khung giờ đó không; bước hỏi người là nhận định kinh nghiệm, vì máy dev thường không có log tập trung {e9}.

**2. Khoanh vùng.** Có hai câu hỏi tách biệt.

- *Bundle có dính không?* Khi lockfile đã khớp với khoảng phiên bản trong `package.json`, `npm install` dùng đúng phiên bản trong lockfile; chỉ khi lệch, nó mới resolve phiên bản mới và cập nhật lockfile {e2}. Vậy CI dùng `npm install` với lockfile đã khớp vẫn cài phiên bản trong lockfile {e2}. Rủi ro nằm ở commit đã đổi lockfile: `npm update` cập nhật gói lên bản mới nhất thỏa khoảng semver của cả dự án lẫn các gói phụ thuộc, tức là kéo được bản độc nếu nó vừa ra và nằm trong khoảng {e6}. Lockfile đổi do `npm update` mà được merge thì CI sẽ cài đúng bản độc {e2} {e6}.
- *Máy cài có dính không?* Đây là câu nặng hơn. Mã độc kiểu Shai-Hulud quét môi trường để lấy credential, đánh cắp token GitHub và khóa API cloud, rồi phát hành bản độc của gói khác bằng tài khoản npm của nạn nhân {e1}. Máy dev chỉ cần cài bản độc một lần là đã có thể mất token, dù bản đó không bao giờ vào bundle production {e1}. Đường chạy code sớm nhất của một gói là [[Install script]], chạy ngay lúc cài; từ npm 12, script cài đặt của dependency bị chặn mặc định trừ khi có trong `allowScripts` {e3}.

**3. Sửa.** Nếu dính, theo khuyến nghị của CISA: ghim phiên bản về bản sạch phát hành trước sự cố, xoay vòng ngay mọi credential của lập trình viên, bắt MFA chống phishing cho mọi tài khoản phát triển như GitHub và npm, bật GitHub Secret Scanning và Dependabot security updates, theo dõi kết nối mạng bất thường {e1}. Xóa các bản độc khỏi cache artifact {e1}.

Rồi đổi quy trình để chặn lần sau, mỗi lớp đóng một đường:

- **CI dùng `npm ci`.** Lệnh này bắt buộc có `package-lock.json`, báo lỗi và thoát nếu lockfile lệch `package.json` thay vì cập nhật lockfile, và không bao giờ ghi vào `package.json` hay lockfile {e7}.
- **Chặn script cài đặt chưa duyệt.** Ở npm 12, script cài đặt của dependency bị chặn mặc định; `npm approve-scripts` ghi danh sách được phép vào trường `allowScripts` của `package.json`, mặc định ghim theo phiên bản (`pkg@1.2.3`) để chấp thuận chỉ áp cho đúng bản đã review {e3}. Với pnpm, `strictDepBuilds` mặc định `true` làm cài đặt thất bại khi có build script chưa review, và `allowBuilds` cho phép hay chặn từng gói {e8}.
- **Tuổi phát hành tối thiểu.** npm có `min-release-age` theo số ngày: chỉ cài phiên bản đã phát hành quá số ngày đó {e2}. pnpm có `minimumReleaseAge` theo phút, mặc định 1440 phút (1 ngày), áp cho cả gói bắc cầu {e4}. Tài liệu pnpm nói phần lớn bản độc bị phát hiện và gỡ khỏi registry trong vòng một giờ {e4}.
- **Review diff [[Lockfile]] trong PR**, nhất là PR chỉ đổi lockfile, vì đó là chỗ phiên bản mới đi vào nhánh chính {e2}. Chặn PR đổi lockfile mà không có người review là nhận định kinh nghiệm {e9}.

**4. Kiểm lại.** `npm audit signatures` kiểm chữ ký registry và provenance attestation của các gói đã tải {e5}. Grep lại lockfile, không còn phiên bản bị nêu. Thử thêm một gói vừa phát hành hôm nay vào nhánh thử: cài đặt phải bị chặn bởi tuổi phát hành, và một gói có `postinstall` chưa duyệt phải không chạy script {e2} {e3}. Theo dõi các token đã thu hồi không còn được dùng {e1}.
## Bẫy: cách sửa hiển nhiên mà sai
**"Có lockfile rồi nên an toàn."** Lockfile chỉ khóa phiên bản khi nó khớp với `package.json`; `npm update` hay đổi khoảng phiên bản sẽ viết lại lockfile theo bản mới nhất thỏa khoảng {e2} {e6}. Và lockfile không bảo vệ máy dev: lệnh cài đặt kéo bản độc về là mã độc đã có cơ hội chạy, với Shai-Hulud là lấy token và lây tiếp {e1}.

**"Chạy `npm audit`, sạch là xong."** `npm audit` gửi mô tả dependency lên registry và hỏi báo cáo về các lỗ hổng đã biết {e5}. Một bản độc phát hành vài giờ trước có thể chưa có trong cơ sở dữ liệu cảnh báo, nên audit sạch không chứng minh được gì cho sự cố đang diễn ra; đây là suy luận từ cách audit hoạt động {e9}. `--audit-level` cũng chỉ đổi ngưỡng làm lệnh thất bại, không lọc báo cáo {e5}.

**Chạy `npm audit fix --force` cho nhanh.** Cờ `--force` cho phép cài cả bản nâng major ngoài khoảng semver hiện tại {e5}. Đây là thay đổi lớn đưa vào giữa sự cố, không phải bản vá; nên ghim chính xác về bản sạch như CISA khuyên {e1}.

**Chỉ xóa gói độc rồi cài lại.** Không xoay vòng credential thì token đã bị lấy vẫn dùng được {e1}.
## Đánh đổi
- **Tuổi phát hành tối thiểu làm chậm cả bản vá khẩn.** Khi cần một bản vá bảo mật vừa ra, phải có đường ngoại lệ: npm có `min-release-age-exclude`, pnpm có `minimumReleaseAgeExclude` {e2} {e4}. Mỗi ngoại lệ nên có người review, nhận định kinh nghiệm {e9}.
- **Chặn script cài đặt làm vỡ gói cần build native.** Gói cần biên dịch addon lúc cài sẽ không chạy cho tới khi được duyệt; đổi lại mỗi gói được phép chạy code lúc cài đều có người đã nhìn qua {e3} {e8}. Ghim chấp thuận theo phiên bản an toàn hơn nhưng phải duyệt lại mỗi lần nâng {e3}.
- **`npm ci` xóa `node_modules` trước khi cài**, nên mỗi lần cài là cài sạch {e7}. Cái giá là CI chậm hơn nếu không cache thư mục cache của npm; nhận định này chưa đo {e9}.
- **Không thêm dependency** là lớp rẻ nhất: mỗi gói bắc cầu là một tài khoản người duy trì nữa mà bạn tin; nhận định kinh nghiệm {e9}.
## Câu đào sâu
- **CI vẫn dùng `npm install` với lockfile đã khớp, có cần đổi sang `npm ci` gấp không?** Với lockfile khớp, `npm install` cài đúng bản trong lockfile {e2}. Giá trị của `npm ci` nằm ở trường hợp lệch: nó báo lỗi thay vì lặng lẽ resolve bản mới và sửa lockfile, và không bao giờ ghi vào lockfile {e7}. Đổi sang `npm ci` biến một thay đổi ngầm thành một lần CI đỏ có người phải nhìn.
- **Đội mình phát hành thư viện nội bộ lên npm bằng token trong biến môi trường CI. Shai-Hulud lây qua đúng đường đó, sửa thế nào?** Chuyển sang trusted publishing: npm tin một workflow CI cụ thể qua OIDC, mỗi lần publish dùng token ngắn hạn, bỏ được rủi ro của write token dài hạn bị lộ hay quên xoay vòng {e11}. Cần npm CLI 11.5.1 trở lên và Node 22.14.0 trở lên {e11}.
- **App còn nhúng script từ CDN bên thứ ba thì sao?** Dùng [[SRI]]: thuộc tính `integrity` chứa mã băm, nội dung không khớp thì trình duyệt từ chối tải và trả lỗi mạng {e12}. Tài nguyên khác origin dùng SRI phải đi qua CORS, nên cần thuộc tính `crossorigin` và server trả `Access-Control-Allow-Origin` {e12}.
- **Một gói mình duyệt `allowScripts` bằng tên, không ghim phiên bản, rồi gói đó bị chiếm thì sao?** Chấp thuận theo tên cho phép mọi phiên bản tương lai chạy script {e3}. Vì vậy `npm approve-scripts` mặc định ghi mục ghim phiên bản, và `--no-allow-scripts-pin` mới ghi mục chỉ có tên {e3}.
- **Làm sao biết đúng khung giờ bản độc còn trên registry?** Lấy từ bản tin của nhà nghiên cứu hay thông báo chính thức của registry; CISA dẫn các bài phân tích của nhiều công ty bảo mật cho sự cố Shai-Hulud {e1}. Khi chưa chắc, lấy khung rộng hơn và coi mọi lần cài trong khung đó là nghi ngờ; nhận định kinh nghiệm {e9}.
## Trả lời mẫu 60 giây
Tôi tách hai câu hỏi: bundle có dính không, và máy cài có dính không. Với bundle, tôi grep lockfile trên mọi commit trong khung giờ, kể cả nhánh lồng, và dùng npm explain để xem vì sao gói được cài {e1} {e13}. Lockfile khớp thì npm install vẫn cài đúng bản trong đó, rủi ro là ai đó chạy npm update và merge lockfile mới {e2} {e6}. Câu nặng hơn là máy dev: mã độc kiểu Shai-Hulud lấy token ngay trên máy cài, nên ai cài trong khung giờ đó phải xoay vòng mọi credential và bật MFA chống phishing {e1}. Audit sạch không chứng minh gì cho bản độc vừa ra {e5}. Để chặn lần sau, CI dùng npm ci, chặn install script chưa duyệt bằng allowScripts, đặt tuổi phát hành tối thiểu, review diff lockfile {e7} {e3} {e2}. Đánh đổi là bản vá khẩn cần đường ngoại lệ có review {e4}.
:::

:::en
# News says a popular npm package was hijacked and a malicious version published overnight: finding out whether you are affected, responding, and blocking the next one
## Scenario
The setup: on Monday morning, a security bulletin reports that the package `color-kit` (a [[Transitive dependency]] of the charting library the app uses) had its maintainer account hijacked, and two malicious versions were published early on Sunday before being taken down {e10}. The malware scans the installing machine for GitHub tokens, npm tokens and cloud keys, then uses the victim's npm token to publish malicious versions of other packages they own, like the Shai-Hulud worm CISA warned about in 2025 {e1}.

The repo has a committed `package-lock.json`. CI runs `npm install` and then builds. A few developers habitually run `npm update` at the weekend. Your manager asks: "Are we affected? We have a lockfile, so we should be safe, right?"
## Question
How do you answer "are we affected", how do you respond if you are, and what do you change in the process so that next time a freshly published malicious version cannot get onto developer machines or CI?
## Diagram
The points where a new malicious version can get in, and the blocking layer at each one {e2} {e3} {e4}:

```mermaid
flowchart LR
  REG["Registry: malicious version just published"] --> UPD["Dev runs npm update or adds a package"]
  UPD --> LOCK["package-lock.json changes, goes into a PR"]
  UPD --> SCR["Install script runs on the dev machine: steals tokens"]
  LOCK --> CI["CI installs from the lockfile"]
  CI --> BUN["Production bundle"]
  AGE["Minimum release age"] -.->|"blocks too-new versions"| UPD
  ALLOW["allowScripts: blocks unreviewed scripts"] -.-> SCR
  REV["Review the lockfile diff"] -.-> LOCK
  NCI["npm ci: fails if the lockfile is out of sync"] -.-> CI
```

The order for answering "are we affected" {e1} {e13}:

```mermaid
flowchart TD
  Q["Named package and versions"] --> L{"Did the lockfile, nested entries included, ever point to a bad version?"}
  L -->|"No, in every commit in the window"| M{"Did any dev machine install or update in the window?"}
  L -->|"Yes"| C["Treat as affected: builds and installing machines are suspect"]
  M -->|"No"| S["Not affected, still turn on the blocking layers"]
  M -->|"Yes"| C
  C --> R["Pin clean versions, purge artifact caches, rotate every credential, look for traces"]
```
## How to approach it
**1. Measure.** Follow the order CISA recommended for the Shai-Hulud incident: review all dependencies, check `package-lock.json` for the named packages, including those nested deep in the dependency tree, and search artifact repositories and caches for the named versions {e1}. `npm explain color-kit` prints the chain of dependencies causing that package to be installed {e13}. Run it and grep the lockfile on every commit of the main branch during the window the bad versions were on the registry, not just the current commit. Check CI logs for which versions the installs in that window pulled. Ask each developer whether they ran `npm install` or `npm update` in that window; asking people is an experience-based step, because developer machines usually have no central logs {e9}.

**2. Narrow it down.** There are two separate questions.

- *Is the bundle affected?* When the lockfile satisfies the version ranges in `package.json`, `npm install` uses exactly the versions in the lockfile; only when they conflict does it resolve new versions and update the lockfile {e2}. So CI using `npm install` with an in-sync lockfile still installs the lockfile versions {e2}. The risk is a commit that changed the lockfile: `npm update` updates packages to the latest version that satisfies the semver constraints of both the project and its dependencies, so it can pull a bad version that has just been published within range {e6}. If a lockfile changed by `npm update` gets merged, CI installs exactly that bad version {e2} {e6}.
- *Are the installing machines affected?* This is the heavier question. Shai-Hulud-style malware scans the environment for credentials, steals GitHub tokens and cloud API keys, then publishes bad versions of other packages using the victim's npm account {e1}. A developer machine only needs to install the bad version once to lose its tokens, even if that version never reaches the production bundle {e1}. The earliest way a package can run code is an [[Install script]], which runs at install time; since npm 12, dependency install scripts are blocked by default unless they are listed in `allowScripts` {e3}.

**3. Fix it.** If you are affected, follow CISA's recommendations: pin versions to clean releases from before the incident, immediately rotate all developer credentials, mandate phishing-resistant MFA on all developer accounts such as GitHub and npm, enable GitHub Secret Scanning and Dependabot security updates, and monitor for anomalous network behaviour {e1}. Purge the bad versions from artifact caches {e1}.

Then change the process to block the next one, each layer closing one path:

- **CI uses `npm ci`.** It requires a `package-lock.json`, exits with an error if the lockfile does not match `package.json` instead of updating it, and never writes to `package.json` or the lockfile {e7}.
- **Block unreviewed install scripts.** In npm 12, dependency install scripts are blocked by default; `npm approve-scripts` records the allowed packages in the `allowScripts` field of `package.json`, writing version-pinned entries (`pkg@1.2.3`) by default so an approval only covers the exact version reviewed {e3}. In pnpm, `strictDepBuilds` defaults to `true` and fails the install when there are unreviewed build scripts, and `allowBuilds` allows or blocks each package {e8}.
- **A minimum release age.** npm has `min-release-age` in days: only versions published more than that many days ago are installed {e2}. pnpm has `minimumReleaseAge` in minutes, defaulting to 1440 minutes (1 day), applied to transitive dependencies too {e4}. The pnpm docs say most malicious releases are discovered and removed from the registry within an hour {e4}.
- **Review the [[Lockfile]] diff in PRs**, especially PRs that only change the lockfile, because that is where new versions enter the main branch {e2}. Blocking lockfile changes that nobody reviewed is an experience-based observation {e9}.

**4. Verify.** `npm audit signatures` verifies registry signatures and provenance attestations of downloaded packages {e5}. Grep the lockfile again: no named versions left. On a test branch, try adding a package published today: the install must be blocked by the release age, and a package with an unapproved `postinstall` must not run its script {e2} {e3}. Watch that revoked tokens are no longer being used {e1}.
## Trap: the obvious fix that is wrong
**"We have a lockfile, so we are safe."** A lockfile only pins versions while it matches `package.json`; `npm update` or a changed range rewrites the lockfile to the latest version within range {e2} {e6}. And a lockfile does not protect developer machines: once an install pulls the bad version, the malware has had its chance to run, which for Shai-Hulud meant stealing tokens and spreading further {e1}.

**"Run `npm audit`, if it is clean we are done."** `npm audit` submits a description of the dependencies to the registry and asks for a report of known vulnerabilities {e5}. A bad version published a few hours ago may not be in the advisory database yet, so a clean audit proves nothing about an ongoing incident; this is an inference from how audit works {e9}. `--audit-level` also only changes the failure threshold, it does not filter the report {e5}.

**Running `npm audit fix --force` to be quick.** `--force` allows installing SemVer-major updates outside the current ranges {e5}. That is a big change made in the middle of an incident, not a patch; pin exactly to clean versions as CISA advises {e1}.

**Just removing the bad package and reinstalling.** Without rotating credentials, stolen tokens remain usable {e1}.
## Trade-offs
- **A minimum release age also delays urgent patches.** When you need a security patch released today, you need an exception path: npm has `min-release-age-exclude`, pnpm has `minimumReleaseAgeExclude` {e2} {e4}. Each exception should have a reviewer, an experience-based observation {e9}.
- **Blocking install scripts breaks packages that build native code.** A package that compiles an addon at install time will not work until it is approved; in return, every package allowed to run code at install time has been looked at by someone {e3} {e8}. Pinning approvals by version is safer but means re-approving on every upgrade {e3}.
- **`npm ci` removes `node_modules` before installing**, so every install is clean {e7}. The cost is slower CI if you do not cache npm's cache directory; this observation has not been measured {e9}.
- **Not adding a dependency** is the cheapest layer: every transitive package is one more maintainer account you trust; an experience-based observation {e9}.
## Follow-up questions
- **CI still uses `npm install` with an in-sync lockfile: do we urgently need `npm ci`?** With an in-sync lockfile, `npm install` installs exactly the lockfile versions {e2}. The value of `npm ci` is in the out-of-sync case: it errors instead of quietly resolving new versions and fixing the lockfile, and it never writes to the lockfile {e7}. Switching to `npm ci` turns a silent change into a red CI run that someone has to look at.
- **Our team publishes internal libraries to npm with a token in a CI environment variable. Shai-Hulud spread exactly that way, how do we fix it?** Move to trusted publishing: npm trusts a specific CI workflow via OIDC, and each publish uses short-lived tokens, removing the risk of long-lived write tokens being exposed or never rotated {e11}. It requires npm CLI 11.5.1 or later and Node 22.14.0 or higher {e11}.
- **The app also loads a script from a third-party CDN: what about that?** Use [[SRI]]: the `integrity` attribute holds a hash, and if the content does not match, the browser refuses to load it and returns a network error {e12}. Cross-origin resources using SRI must use CORS, so you need the `crossorigin` attribute and a server that sends `Access-Control-Allow-Origin` {e12}.
- **We approved a package in `allowScripts` by name, without a version pin, and then that package got hijacked: what happens?** A name-only approval allows any future version to run scripts {e3}. That is why `npm approve-scripts` writes version-pinned entries by default, and only `--no-allow-scripts-pin` writes name-only entries {e3}.
- **How do you know exactly when the bad versions were on the registry?** From researchers' write-ups or the registry's official notice; CISA cited analyses from several security companies for the Shai-Hulud incident {e1}. When unsure, take a wider window and treat every install within it as suspect; an experience-based observation {e9}.
## 60-second model answer
I split it into two questions: is the bundle affected, and are the installing machines affected. For the bundle, I grep the lockfile across every commit in the window, nested entries included, and use npm explain to see why the package is installed {e1} {e13}. With an in-sync lockfile, npm install still installs those exact versions; the risk is someone running npm update and merging the new lockfile {e2} {e6}. The heavier question is developer machines: Shai-Hulud-style malware steals tokens right on the installing machine, so anyone who installed in the window must rotate every credential, with phishing-resistant MFA {e1}. A clean audit proves nothing for a version published hours ago {e5}. To block the next one, CI uses npm ci, unreviewed install scripts are blocked with allowScripts, there is a minimum release age, and lockfile diffs get reviewed {e7} {e3} {e2}. The trade-off is that urgent patches need a reviewed exception path {e4}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://www.cisa.gov/news-events/alerts/2025/09/23/widespread-supply-chain-compromise-impacting-npm-ecosystem
  ghi-chu: "CISA (23/9/2025) về sâu Shai-Hulud: hơn 500 gói bị ảnh hưởng; mã độc quét môi trường lấy credential, nhắm GitHub PAT và khóa API cloud, rồi dùng tài khoản npm của nạn nhân để phát hành bản độc của gói khác. Khuyến nghị: rà dependency, kiểm package-lock.json kể cả gói lồng, tìm bản độc trong cache artifact, ghim bản trước 16/9/2025, xoay vòng ngay credential, MFA chống phishing cho GitHub và npm, Secret Scanning, Dependabot, theo dõi mạng."
- id: e2
  loai: nguon
  url: https://docs.npmjs.com/cli/v12/commands/npm-install
  ghi-chu: "Tài liệu npm install (CLI 12): lockfile khớp khoảng trong package.json thì dùng đúng phiên bản trong lockfile, lệch thì resolve bản mới và cập nhật lockfile; muốn không sửa và giữ hai file khớp thì dùng npm ci; cấu hình min-release-age (số ngày) và min-release-age-exclude."
- id: e3
  loai: nguon
  url: https://docs.npmjs.com/cli/v12/commands/npm-approve-scripts
  ghi-chu: "Tài liệu npm approve-scripts (CLI 12): script cài đặt của dependency bị chặn mặc định, install bỏ qua lifecycle script của dependency không có trong allowScripts; lệnh mặc định ghi mục ghim phiên bản pkg@1.2.3, --no-allow-scripts-pin ghi mục chỉ có tên cho phép mọi phiên bản sau này. Trang cùng lệnh của CLI 11 (https://docs.npmjs.com/cli/v11/commands/npm-approve-scripts) ghi trường này chỉ mang tính khuyến nghị, script vẫn chạy mặc định, nên hành vi chặn mặc định là của npm 12."
- id: e4
  loai: nguon
  url: https://pnpm.io/settings/dependency-resolution
  ghi-chu: "Tài liệu pnpm: minimumReleaseAge mặc định 1440 (phút), áp cho cả dependency bắc cầu; phần lớn bản độc bị phát hiện và gỡ trong vòng một giờ; minimumReleaseAgeExclude cho ngoại lệ."
- id: e5
  loai: nguon
  url: https://docs.npmjs.com/cli/v12/commands/npm-audit
  ghi-chu: "Tài liệu npm audit (CLI 12): gửi mô tả dependency lên registry và hỏi báo cáo lỗ hổng đã biết; --audit-level chỉ đổi ngưỡng thất bại, không lọc báo cáo; audit fix --force cài cả bản SemVer-major; npm audit signatures kiểm chữ ký registry và provenance attestation."
- id: e6
  loai: nguon
  url: https://docs.npmjs.com/cli/v12/commands/npm-update
  ghi-chu: Tài liệu npm update (CLI 12) nói lệnh cập nhật gói lên bản mới nhất (theo tag), tôn trọng ràng buộc semver của cả dự án và các gói phụ thuộc.
- id: e7
  loai: nguon
  url: https://docs.npmjs.com/cli/v12/commands/npm-ci
  ghi-chu: Tài liệu npm ci (CLI 12) nói dự án phải có package-lock.json, lockfile lệch package.json thì npm ci thoát với lỗi thay vì cập nhật lockfile, node_modules có sẵn bị xóa trước khi cài, và không bao giờ ghi vào package.json hay package-lock.json.
- id: e8
  loai: nguon
  url: https://pnpm.io/settings/build
  ghi-chu: Tài liệu pnpm build settings nói strictDepBuilds mặc định true, cài đặt thoát với mã khác 0 nếu có dependency có build script chưa review; allowBuilds là map cho phép (true) hoặc chặn (false) chạy script theo gói.
- id: e9
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và suy luận (hỏi từng dev vì máy dev không có log tập trung, audit sạch không chứng minh gì với bản độc vừa ra, review PR đổi lockfile, mỗi ngoại lệ cần người review, chi phí CI của npm ci, ít dependency thì ít tài khoản phải tin, chọn khung giờ rộng khi chưa chắc), chưa có nguồn hay số đo riêng.
- id: e10
  loai: chua-kiem
  ghi-chu: Tình huống giả định để dựng đề bài, gói color-kit và thời điểm phát hành bản độc là bịa, không phải sự cố thật.
- id: e11
  loai: nguon
  url: https://docs.npmjs.com/trusted-publishers
  ghi-chu: Tài liệu npm trusted publishing nói npm tin một workflow CI cụ thể qua OIDC, mỗi lần publish dùng token ngắn hạn, loại bỏ rủi ro của write token dài hạn; cần npm CLI 11.5.1 trở lên và Node 22.14.0 trở lên.
- id: e12
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Subresource_Integrity
  ghi-chu: MDN Subresource Integrity nói nếu mã băm không khớp trình duyệt từ chối tải tài nguyên và trả lỗi mạng; request khác origin dùng SRI phải dùng CORS, server gửi Access-Control-Allow-Origin, và markup phải có thuộc tính crossorigin.
- id: e13
  loai: nguon
  url: https://docs.npmjs.com/cli/v12/commands/npm-explain
  ghi-chu: Tài liệu npm explain (CLI 12) nói lệnh in chuỗi phụ thuộc làm một gói được cài trong dự án.
:::
