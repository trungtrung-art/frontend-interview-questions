---
id: infra-10
mang: ha-tang
tang: khai-niem
tags: [supply-chain, ci, pnpm, github-actions, secrets, oidc]
lien-quan: [infra-09]
cap-nhat: 2026-12-14
---

:::vi
# Một dependency gián tiếp phát hành bản có postinstall đánh cắp token trên CI, dù repo có lockfile: xử lý sự cố và dựng lại các lớp phòng thủ chuỗi cung ứng
## Tình huống
Đề bài: repo frontend dùng pnpm và GitHub Actions. Ba giờ trước, một PR tự động "cập nhật dependency" được merge; lockfile mới kéo theo một bản vừa phát hành của một dependency gián tiếp {e11}. Cộng đồng vừa báo bản đó có script `postinstall` đọc biến môi trường rồi gửi ra ngoài. Workflow trên nhánh `main` cài dependency trong cùng job có `NPM_TOKEN` để publish thư viện nội bộ và khóa truy cập cloud dài hạn để deploy, cả hai là secret cấp repo. Từ lúc merge tới giờ có khoảng 12 lượt chạy CI {e11}.
## Câu hỏi
Bạn xử lý sự cố này theo thứ tự nào? Vì sao lockfile và cài đóng băng không chặn được nó, và bạn dựng lại pipeline thế nào để lần sau một bản độc tương tự không lấy được gì?
## Sơ đồ
Đường đi của bản độc và chỗ mỗi lớp phòng thủ chặn nó:

```mermaid
flowchart LR
  PUB["Bản độc lên registry"] --> AGE{"Đủ tuổi phát hành tối thiểu?"}
  AGE -->|"Chưa"| STOP1["pnpm không chọn bản này"]
  AGE -->|"Rồi"| LOCK["PR cập nhật đưa vào lockfile"]
  LOCK --> INS["CI cài dependency"]
  INS --> BLD{"Package có trong allowBuilds?"}
  BLD -->|"Không"| STOP2["Script không chạy, install fail"]
  BLD -->|"Có"| RUN["postinstall chạy"]
  RUN --> SEC{"Job có secret dài hạn?"}
  SEC -->|"Không, secret nằm ở environment có người duyệt"| STOP3["Không lấy được gì đáng giá"]
  SEC -->|"Có"| LEAK["Token bị đánh cắp"]
```

Trình tự xử lý sự cố:

```mermaid
flowchart TD
  A["Xác định lượt chạy nào đã cài bản độc"] --> B["Liệt kê secret mà các lượt đó thấy được"]
  B --> C["Thu hồi và tạo lại mọi secret đó"]
  C --> D["Ghim lại bản sạch, cài lại"]
  D --> E["Rà log publish và deploy trong khoảng bị lộ"]
  E --> F["Dựng lại các lớp phòng thủ"]
```
## Cách xử lý
**Đo.** Tìm bản độc nằm ở đâu trong cây dependency (`pnpm why <tên-package>`), rồi đối chiếu lịch sử lockfile với danh sách lượt chạy CI để biết lượt nào đã cài nó. Với mỗi lượt, liệt kê secret có trong môi trường của job. GitHub nhắc rằng mọi người có quyền ghi vào repo đều đọc được mọi secret cấu hình ở repo, nên secret cấp repo là bề mặt rộng {e3}.

**Khoanh vùng.** Lockfile và cài đóng băng bảo đảm CI cài đúng cây đã được chấp nhận; nhưng bản độc đã được chấp nhận qua chính PR cập nhật, nên cài đóng băng chỉ cài nó một cách chính xác. Đây là nhận định kinh nghiệm {e12}. Script `postinstall` chạy trong lúc cài, cùng job với secret, nên đọc được chúng.

**Sửa ngay.** Thu hồi và tạo lại mọi secret mà các lượt chạy đó thấy được; GitHub khuyên khi secret bị lộ thì xóa log và đổi secret {e3}. Ghim lại bản sạch, cài lại. Rà log của registry và nhà cung cấp cloud trong khoảng bị lộ để tìm hành động lạ; đây là kinh nghiệm {e12}.

**Dựng lại các lớp phòng thủ.**

1. **Chặn script cài đặt chưa duyệt.** Ở pnpm hiện hành, package không có trong `allowBuilds` bị coi là chưa duyệt và không được chạy script build {e1}. Với mặc định `strictDepBuilds`, install fail với `ERR_PNPM_IGNORED_BUILDS` khi gặp một script build chưa ai duyệt {e1}. Chỉ thêm vào `allowBuilds` những package thật sự cần build.
2. **Chờ bản mới đủ tuổi.** `minimumReleaseAge` mặc định 1440 phút, áp cho mọi dependency kể cả gián tiếp; tài liệu pnpm ghi phần lớn bản độc bị phát hiện và gỡ khỏi registry trong vòng một giờ {e2}. Lưu ý: mặc định có sẵn này ở chế độ không nghiêm, nếu không có bản nào đủ tuổi thì pnpm vẫn lấy bản chưa đủ tuổi để cài cho được; muốn thực thi thật thì khai báo `minimumReleaseAge` tường minh, khi đó chế độ nghiêm bật mặc định {e2}.
3. **Chặn tụt mức tin cậy.** `trustPolicy: no-downgrade` làm install fail nếu mức tin cậy của package giảm so với các bản trước, ví dụ trước publish bằng trusted publisher mà nay không có bằng chứng nào {e2}. Mặc định của nó là tắt {e2}.
4. **Không để secret dài hạn trong job cài dependency.** Secret deploy đưa vào một environment có người duyệt: job dùng environment đó chỉ đọc được secret sau khi các rule như người duyệt bắt buộc đã qua {e4}. Với cloud, dùng OIDC: workflow xin token truy cập ngắn hạn, chỉ dùng được trong thời gian của job, nên không cần lưu khóa cloud dài hạn làm secret {e5}. Với npm, [[Trusted publishing]] dùng OIDC để publish mà không cần token npm dài hạn {e6}.
5. **Quyền tối thiểu cho `GITHUB_TOKEN`.** GitHub khuyên đặt quyền mặc định của `GITHUB_TOKEN` là chỉ đọc nội dung repo, rồi nâng cho từng job khi cần {e3}.
6. **Khóa phiên bản action.** GitHub coi lockfile cho dependency của workflow là biện pháp mạnh nhất, thay cho việc ghim SHA với repo dùng được nó; repo chưa dùng được thì ghim action theo commit SHA đầy đủ {e3}.

**Kiểm lại.** Thêm thử một package có script `postinstall` chưa duyệt vào một nhánh thử: install trên CI phải fail. Rà mọi workflow có khai `permissions` rõ ràng, và job cài dependency của PR không còn thấy secret deploy nào.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa hiển nhiên là "repo có lockfile và CI cài đóng băng, nên chỉ cần revert PR là xong". Revert chỉ ngăn những lần chạy sau; token đã bị gửi ra ngoài vẫn dùng được cho tới khi bị thu hồi, nên bước bắt buộc là đổi mọi secret đã lộ {e3}. Lockfile không phải lớp chặn mã độc, vì bản độc đã đi vào lockfile qua PR cập nhật {e12}.

Bẫy thứ hai xuất hiện sau đó: install bắt đầu fail vì script chưa duyệt, và ai đó bật `dangerouslyAllowAllBuilds` cho nhanh. Cờ này cho mọi script build của dependency (preinstall, install, postinstall) tự chạy mà không cần duyệt {e1}. Làm vậy là tắt đúng lớp phòng thủ vừa cứu bạn.
## Đánh đổi
- **`minimumReleaseAge`:** làm chậm việc nhận bản vá bảo mật khẩn. Có thể liệt kê package cần cài bản mới nhất ngay trong `minimumReleaseAgeExclude` {e2}.
- **`allowBuilds` và chế độ nghiêm:** mỗi package mới có script build cần người duyệt, thêm việc bảo trì {e1}.
- **Environment có người duyệt:** mỗi lần deploy cần người bấm duyệt. Ở gói GitHub Free, Pro hoặc Team, người duyệt bắt buộc chỉ có cho repo public {e4}. Repo private ở các gói đó phải dựa vào cách khác như OIDC và tách job; đây là kinh nghiệm {e12}.
- **Trusted publishing:** cần npm CLI 11.5.1 trở lên và Node 22.14.0 trở lên {e6}. Khi đã bật, nên chọn "Require two-factor authentication and disallow tokens" để chặn hẳn publish bằng token {e6}.
## Câu đào sâu
- **PR từ fork có đọc được secret không?** Không: trừ `GITHUB_TOKEN`, secret không được truyền cho runner khi workflow chạy từ fork, và `GITHUB_TOKEN` chỉ có quyền đọc trong PR từ fork {e7}. Workflow do PR của Dependabot kích hoạt cũng bị đối xử như từ fork {e7}.
- **Vậy dùng `pull_request_target` để PR từ fork có secret được không?** Không nên: GitHub khuyên tránh `pull_request_target` và `workflow_run` với PR hoặc code không tin cậy, vì checkout code của PR trong các trigger này làm repo bị lộ {e3}.
- **Provenance có chứng minh package sạch không?** Không. Provenance cho biết package được build ở đâu và ai publish, nhưng npm nói rõ nó không bảo đảm package không chứa mã độc {e8}. Publish bằng trusted publishing từ GitHub Actions thì provenance được tạo tự động {e6}.
- **Bản độc ra đời đúng lúc có lỗ hổng nghiêm trọng cần vá ngay thì sao?** Thêm đúng package đó vào `minimumReleaseAgeExclude` để cài bản mới nhất ngay, thay vì tắt `minimumReleaseAge` cho cả repo {e2}.
- **Dependency gián tiếp khai nguồn git hay tarball URL thì sao?** Mặc định `blockExoticSubdeps` là true: chỉ dependency trực tiếp được dùng nguồn như git hay tarball URL, dependency gián tiếp phải lấy từ nguồn tin cậy như registry đã cấu hình {e2}.
## Trả lời mẫu 60 giây
Việc đầu tiên là xác định lượt CI nào đã cài bản độc và các lượt đó thấy những secret nào, rồi thu hồi và tạo lại toàn bộ, vì revert PR không làm token đã lộ hết hiệu lực {e3}. Lockfile không cứu được vì bản độc đã vào lockfile qua PR cập nhật {e12}. Sau đó tôi dựng lại các lớp. Một, pnpm chặn script build của package chưa duyệt, và install fail khi gặp script chưa ai duyệt {e1}. Hai, khai `minimumReleaseAge` tường minh để chế độ nghiêm bật, vì bản độc thường bị gỡ trong vòng một giờ {e2}. Ba, job cài dependency không có secret dài hạn: secret deploy nằm trong environment có người duyệt {e4}, cloud dùng OIDC, npm dùng trusted publishing {e6}. Bốn, `GITHUB_TOKEN` quyền tối thiểu và khóa phiên bản action {e3}. Đánh đổi là bản vá khẩn tới chậm hơn và thêm việc duyệt, nên tôi dùng danh sách ngoại lệ cho từng package {e2}.
:::

:::en
# A transitive dependency publishes a version whose postinstall steals CI tokens, even though the repo has a lockfile: handling the incident and rebuilding supply chain defences
## Scenario
The setup: a frontend repo uses pnpm and GitHub Actions. Three hours ago, an automated "update dependencies" PR was merged; the new lockfile pulled in a freshly published version of a transitive dependency {e11}. The community has just reported that this version has a `postinstall` script that reads environment variables and sends them out. The workflow on `main` installs dependencies in the same job that has `NPM_TOKEN` for publishing an internal library and a long-lived cloud access key for deploying, both repository-level secrets. About 12 CI runs have happened since the merge {e11}.
## Question
In what order do you handle this incident? Why did the lockfile and frozen installs not stop it, and how do you rebuild the pipeline so that a similar malicious version gets nothing next time?
## Diagram
The malicious version's path and where each defence stops it:

```mermaid
flowchart LR
  PUB["Malicious version hits the registry"] --> AGE{"Old enough to pass the minimum release age?"}
  AGE -->|"Not yet"| STOP1["pnpm does not pick this version"]
  AGE -->|"Yes"| LOCK["Update PR puts it in the lockfile"]
  LOCK --> INS["CI installs dependencies"]
  INS --> BLD{"Is the package in allowBuilds?"}
  BLD -->|"No"| STOP2["Script does not run, install fails"]
  BLD -->|"Yes"| RUN["postinstall runs"]
  RUN --> SEC{"Does the job hold long-lived secrets?"}
  SEC -->|"No, secrets live in an environment with reviewers"| STOP3["Nothing valuable to steal"]
  SEC -->|"Yes"| LEAK["Tokens are stolen"]
```

Incident response order:

```mermaid
flowchart TD
  A["Find which runs installed the malicious version"] --> B["List the secrets those runs could see"]
  B --> C["Revoke and regenerate every one of them"]
  C --> D["Pin back the clean version, reinstall"]
  D --> E["Review publish and deploy logs for the exposure window"]
  E --> F["Rebuild the defences"]
```
## How to approach it
**Measure.** Find where the malicious version sits in the dependency tree (`pnpm why <package-name>`), then match the lockfile history against the list of CI runs to see which ones installed it. For each run, list the secrets present in the job's environment. GitHub points out that anyone with write access to the repository has read access to all secrets configured in it, so repository-level secrets are a wide surface {e3}.

**Narrow it down.** A lockfile and frozen installs make CI install exactly the tree that was accepted; but the malicious version was accepted through the update PR itself, so the frozen install simply installed it precisely. This is an experience-based view {e12}. The `postinstall` script runs during install, in the same job as the secrets, so it can read them.

**Fix now.** Revoke and regenerate every secret those runs could see; GitHub advises deleting the log and rotating the secret when one is exposed {e3}. Pin back the clean version and reinstall. Review registry and cloud provider logs for the exposure window to find unusual actions; this is experience {e12}.

**Rebuild the defences.**

1. **Block unreviewed install scripts.** In current pnpm, packages not listed in `allowBuilds` are treated as unreviewed and their build scripts do not run {e1}. Under the default `strictDepBuilds`, install fails with `ERR_PNPM_IGNORED_BUILDS` when it reaches a build nobody has ruled on {e1}. Only add packages that truly need to build to `allowBuilds`.
2. **Wait for new versions to age.** `minimumReleaseAge` defaults to 1440 minutes and applies to all dependencies, including transitive ones; the pnpm docs note that most malicious releases are discovered and removed from the registry within an hour {e2}. Note: this built-in default is non-strict, so if no version is old enough, pnpm falls back to a version that is not, so the install still succeeds; to actually enforce it, set `minimumReleaseAge` explicitly, which turns strict mode on by default {e2}.
3. **Block trust downgrades.** `trustPolicy: no-downgrade` fails the install if a package's trust level has dropped compared to earlier releases, for example a package once published by a trusted publisher that now has no trust evidence {e2}. It is off by default {e2}.
4. **No long-lived secrets in the job that installs dependencies.** Put deploy secrets in an environment with reviewers: jobs that use that environment can only read its secrets after rules such as required reviewers pass {e4}. For the cloud, use OIDC: the workflow requests a short-lived access token that is only available for the duration of the job, so no long-lived cloud key has to be stored as a secret {e5}. For npm, [[Trusted publishing]] uses OIDC to publish without long-lived npm tokens {e6}.
5. **Least privilege for `GITHUB_TOKEN`.** GitHub recommends setting the default `GITHUB_TOKEN` permission to read-only for repository contents, then raising it per job as needed {e3}.
6. **Lock action versions.** GitHub calls a lockfile for workflow dependencies the strongest protection, superseding SHA pinning for repositories that adopt it; repositories that cannot should pin actions to a full-length commit SHA {e3}.

**Verify.** On a test branch, add a package with an unreviewed `postinstall` script: the CI install must fail. Check that every workflow declares `permissions` explicitly, and that the PR jobs that install dependencies no longer see any deploy secret.
## Trap: the obvious fix that is wrong
The obvious fix is "we have a lockfile and frozen installs, so reverting the PR is enough". Reverting only protects future runs; tokens already sent out stay valid until revoked, so rotating every exposed secret is mandatory {e3}. The lockfile is not a malware filter, because the malicious version entered the lockfile through the update PR {e12}.

The second trap comes right after: installs start failing because of unreviewed scripts, and someone turns on `dangerouslyAllowAllBuilds` to move fast. That flag lets every dependency build script (preinstall, install, postinstall) run automatically without approval {e1}. It switches off exactly the defence that would have saved you.
## Trade-offs
- **`minimumReleaseAge`:** delays urgent security fixes. You can list packages that must always get the newest version right away in `minimumReleaseAgeExclude` {e2}.
- **`allowBuilds` and strict mode:** every new package with a build script needs someone to review it, which adds maintenance {e1}.
- **Environments with reviewers:** every deploy needs someone to approve it. On GitHub Free, Pro or Team plans, required reviewers are only available for public repositories {e4}. Private repos on those plans have to rely on other measures such as OIDC and separate jobs; this is experience {e12}.
- **Trusted publishing:** requires npm CLI 11.5.1 or later and Node 22.14.0 or later {e6}. Once enabled, choose "Require two-factor authentication and disallow tokens" to block token-based publishing entirely {e6}.
## Follow-up questions
- **Can a PR from a fork read secrets?** No: apart from `GITHUB_TOKEN`, secrets are not passed to the runner when a workflow is triggered from a fork, and `GITHUB_TOKEN` is read-only in pull requests from forks {e7}. Workflows triggered by Dependabot pull requests are treated as if they came from a fork {e7}.
- **So should I use `pull_request_target` to give fork PRs secrets?** No: GitHub advises avoiding `pull_request_target` and `workflow_run` with untrusted pull requests or code, because checking out PR code under these triggers exposes the repository {e3}.
- **Does provenance prove a package is clean?** No. Provenance shows where a package was built and who published it, but npm states it does not guarantee the package has no malicious code {e8}. Publishing with trusted publishing from GitHub Actions generates provenance automatically {e6}.
- **What if a critical vulnerability needs a fix right now?** Add just that package to `minimumReleaseAgeExclude` so its newest version installs immediately, instead of turning `minimumReleaseAge` off for the whole repo {e2}.
- **What if a transitive dependency declares a git or tarball URL source?** By default `blockExoticSubdeps` is true: only direct dependencies may use sources like git or tarball URLs, and transitive dependencies must resolve from a trusted source such as the configured registry {e2}.
## 60-second model answer
First I find which CI runs installed the malicious version and which secrets they could see, then I revoke and regenerate all of them, because reverting the PR does not invalidate tokens that already leaked {e3}. The lockfile did not help, since the malicious version entered it through the update PR {e12}. Then I rebuild the layers. One, pnpm blocks build scripts of unreviewed packages, and install fails on a script nobody has approved {e1}. Two, I set `minimumReleaseAge` explicitly so strict mode is on, since malicious releases are usually removed within an hour {e2}. Three, the install job holds no long-lived secrets: deploy secrets sit in an environment with reviewers {e4}, the cloud uses OIDC, and npm uses trusted publishing {e6}. Four, least-privilege `GITHUB_TOKEN` and locked action versions {e3}. The trade-off is slower urgent patches and more review work, so I keep a per-package exclusion list {e2}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://pnpm.io/settings/build
  ghi-chu: "pnpm (tài liệu bản 12.x): package không có trong allowBuilds bị coi là chưa duyệt và không được chạy build; strictDepBuilds mặc định true, install fail với ERR_PNPM_IGNORED_BUILDS khi gặp build chưa ai duyệt; dangerouslyAllowAllBuilds cho mọi script build của dependency (preinstall, install, postinstall) tự chạy không cần duyệt."
- id: e2
  loai: nguon
  url: https://pnpm.io/settings/dependency-resolution
  ghi-chu: "pnpm: minimumReleaseAge mặc định 1440 phút, áp cho mọi dependency kể cả gián tiếp, phần lớn bản độc bị phát hiện và gỡ trong vòng một giờ; minimumReleaseAgeStrict mặc định true nếu khai minimumReleaseAge tường minh, false nếu không, mặc định có sẵn 1440 phút là không nghiêm và sẽ lấy bản chưa đủ tuổi để cài cho được; minimumReleaseAgeExclude cho package luôn cài bản mới nhất; trustPolicy no-downgrade (mặc định off) làm install fail khi mức tin cậy giảm; blockExoticSubdeps mặc định true, chỉ dependency trực tiếp được dùng nguồn git hay tarball URL."
- id: e3
  loai: nguon
  url: https://docs.github.com/en/actions/reference/security/secure-use
  ghi-chu: "GitHub Actions secure use: người có quyền ghi đọc được mọi secret của repo; cấp GITHUB_TOKEN quyền tối thiểu, mặc định chỉ đọc nội dung repo rồi nâng theo job; secret lộ trong log thì xóa log và đổi secret; lockfile cho dependency của workflow là biện pháp mạnh nhất, thay cho ghim SHA, repo chưa dùng được thì ghim action theo commit SHA đầy đủ; tránh pull_request_target và workflow_run với PR hoặc code không tin cậy."
- id: e4
  loai: nguon
  url: https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments
  ghi-chu: "GitHub: job dùng environment chỉ đọc được secret của environment sau khi các rule (ví dụ người duyệt bắt buộc) đã qua; ở gói Free, Pro, Team, các rule như wait timer hay required reviewers chỉ có cho repo public."
- id: e5
  loai: nguon
  url: https://docs.github.com/en/actions/concepts/security/openid-connect
  ghi-chu: "GitHub OIDC: workflow xin token truy cập ngắn hạn từ nhà cung cấp cloud, token chỉ dùng được trong thời gian của job; không cần lưu thông tin cloud dài hạn làm secret."
- id: e6
  loai: nguon
  url: https://docs.npmjs.com/trusted-publishers
  ghi-chu: "npm trusted publishing: publish từ CI/CD bằng OIDC, không cần token npm dài hạn; cần npm CLI 11.5.1 trở lên và Node 22.14.0 trở lên; publish qua trusted publishing từ GitHub Actions hoặc GitLab thì provenance tự sinh (với repo public, package public); khuyên chọn Require two-factor authentication and disallow tokens."
- id: e7
  loai: nguon
  url: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
  ghi-chu: "GitHub: trừ GITHUB_TOKEN, secret không được truyền cho runner khi workflow chạy từ repo fork; GITHUB_TOKEN chỉ đọc trong PR từ fork; workflow do PR của Dependabot kích hoạt bị coi như từ fork."
- id: e8
  loai: nguon
  url: https://docs.npmjs.com/generating-provenance-statements
  ghi-chu: "npm provenance cho phép công khai nơi package được build và ai publish; package có provenance không bảo đảm không có mã độc."
- id: e11
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e12
  loai: chua-kiem
  ghi-chu: "Nhận định kinh nghiệm chưa đối chiếu nguồn: lockfile không chặn bản độc đã được chấp nhận qua PR cập nhật, rà log registry và cloud trong khoảng bị lộ, repo private ở gói thấp phải dựa vào OIDC và tách job."
:::
