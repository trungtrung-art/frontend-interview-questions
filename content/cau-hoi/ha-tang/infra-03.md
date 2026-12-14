---
id: infra-03
mang: ha-tang
tang: vung
tags: [ci, github-actions, cache, sharding, concurrency]
lien-quan: [infra-01]
cap-nhat: 2026-12-14
---

:::vi
# CI của mỗi PR mất 25 phút, dev bắt đầu merge khi "chắc là ổn": rút ngắn pipeline mà không bỏ bước kiểm nào
## Tình huống
Đề bài: repo frontend dùng GitHub Actions và pnpm. Pipeline của PR có năm job chạy nối tiếp nhau: `lint`, `typecheck`, `unit`, `build`, `e2e`. Mỗi job tự checkout và tự cài dependency, mỗi lần cài mất khoảng 4 phút vì không có cache {e7}. Job `e2e` tự build lại app rồi chạy toàn bộ bộ Playwright tuần tự trong khoảng 14 phút {e7}. Tổng cộng p50 của pipeline là khoảng 25 phút {e7}. Dev hay push ba bốn commit nhỏ liên tiếp, nên các lượt chạy chồng lên nhau, và vài người đã bắt đầu merge trước khi CI xong.

Một đồng nghiệp đề xuất: "Cache luôn `node_modules` bằng `actions/cache`, và đổi sang `pnpm install --no-frozen-lockfile` cho khỏi lỗi lockfile."
## Câu hỏi
Bạn đo và rút ngắn pipeline này thế nào mà vẫn giữ đủ các bước kiểm? Đề xuất của đồng nghiệp có gì sai?
## Sơ đồ
Pipeline sau khi sửa:

```mermaid
flowchart LR
  PUSH["Push lên nhánh PR"] --> CC["concurrency: hủy lượt cũ của cùng PR"]
  CC --> L["lint"]
  CC --> T["typecheck"]
  CC --> U["unit"]
  CC --> B["build một lần, upload artifact dist"]
  B --> E1["e2e shard 1 tải dist"]
  B --> E2["e2e shard 2 tải dist"]
  B --> E3["e2e shard 3 tải dist"]
  L --> G{"Tất cả xanh?"}
  T --> G
  U --> G
  E1 --> G
  E2 --> G
  E3 --> G
  G -->|"Có"| OK["Cho phép merge"]
  G -->|"Không"| NO["Chặn merge"]
```

Chuyện gì xảy ra khi push ba commit liên tiếp vào cùng một concurrency group:

```mermaid
sequenceDiagram
  participant Dev as Dev
  participant GH as GitHub Actions
  Dev->>GH: push commit 1
  Note over GH: Lượt 1 đang chạy
  Dev->>GH: push commit 2
  Note over GH: Có cancel-in-progress, lượt 1 bị hủy, lượt 2 chạy
  Dev->>GH: push commit 3
  Note over GH: Lượt 2 bị hủy, chỉ lượt 3 chạy tới cùng
```
## Cách xử lý
**1. Đo.** Mở giao diện Actions, ghi thời gian từng job và từng bước trong khoảng một tuần, lấy p50 và p90 thay vì nhìn một lần chạy. Vẽ ra [[Critical path]]: chuỗi job dài nhất mà merge phải chờ. Ở đề bài, đường găng là năm job nối tiếp, cộng năm lần cài dependency, cộng một lần build thừa trong `e2e`.

**2. Khoanh vùng.** Có ba loại lãng phí: việc lặp lại (cài dependency năm lần, build hai lần), việc tuần tự không cần thiết (lint, typecheck, unit không phụ thuộc nhau), và việc vô ích (lượt chạy của commit đã bị commit mới hơn thay thế).

**3. Sửa.**
- **Cache store của package manager, không cache `node_modules`.** `actions/setup-node` có sẵn cache dựa trên `actions/cache` để cache dữ liệu package toàn cục, hỗ trợ npm, yarn và pnpm {e1}. Action này mặc định tìm file lockfile ở gốc repo và dùng hash của nó làm một phần khóa cache {e1}. Với npm, cache tự bật khi `package.json` khai package manager là npm; với yarn và pnpm phải khai input `cache` {e1}.
- **Cài đúng lockfile.** Trên CI, pnpm mặc định không sinh lockfile và cài thất bại nếu lockfile lệch với manifest {e3}. Với npm, `npm ci` thoát với lỗi thay vì cập nhật lockfile khi hai bên không khớp, và không bao giờ ghi vào `package.json` hay lockfile {e2}.
- **Tách job song song.** `lint`, `typecheck`, `unit`, `build` chạy cùng lúc; chỉ `e2e` cần chờ `build`.
- **Build một lần, chia cho các shard.** Job `build` upload `dist` bằng `upload-artifact`, các job `e2e` tải về bằng `download-artifact`; GitHub mô tả artifact chính là cách chia sẻ dữ liệu giữa các job trong một workflow {e4}.
- **[[Shard]] bộ e2e.** Playwright chia bộ test thành các shard bằng `--shard=x/y`, mỗi shard chạy như một job riêng trên CI {e5}. Bật `fullyParallel: true` để chia theo từng test, nếu không Playwright chia theo file và các shard dễ lệch nhau {e5}. Mỗi shard xuất blob report, sau đó gộp lại thành một báo cáo {e5}.
- **Hủy lượt cũ.** Đặt `concurrency` theo PR với `cancel-in-progress: true` để hủy job hoặc workflow đang chạy trong cùng group khi có lượt mới {e6}.

**4. Kiểm lại.** So p50 và p90 của pipeline trong vài ngày trước và sau thay đổi. Xem log bước cài để chắc cache trúng ở phần lớn lượt chạy. Cố tình làm lệch lockfile trong một PR thử để chắc bước cài vẫn fail.
## Bẫy: cách sửa hiển nhiên mà sai
Đề xuất của đồng nghiệp sai ở cả hai nửa.

Nửa thứ nhất, cache `node_modules`. `setup-node` cố ý không cache `node_modules` {e1}. Nếu dùng `npm ci` thì cache đó còn vô ích: `npm ci` tự xóa `node_modules` có sẵn trước khi cài {e2}. `node_modules` còn phụ thuộc hệ điều hành, phiên bản Node và các module native đã build, nên khôi phục một bản không khớp gây lỗi khó hiểu; đây là nhận định kinh nghiệm {e8}. Cache store của package manager rồi cài lại từ store là an toàn hơn {e1}.

Nửa thứ hai, `--no-frozen-lockfile`. Lỗi lockfile trên CI là tín hiệu có ích: nó báo PR đổi `package.json` mà không commit lockfile tương ứng {e3}. Cho CI tự sửa lockfile nghĩa là CI cài một cây dependency chưa ai review. `npm ci` và pnpm trên CI mặc định chặn đúng chuyện đó {e2} {e3}.
## Đánh đổi
- **Nhiều job song song tốn nhiều phút CI hơn.** Mỗi job tự checkout và cài dependency, nên thời gian chờ giảm nhưng tổng phút máy có thể tăng; đây là nhận định kinh nghiệm {e8}. Với repo nhỏ, gộp lint, typecheck, unit vào một job có thể rẻ hơn.
- **Sharding chỉ hiệu quả khi test chạy song song được.** Playwright chỉ shard được những test có thể chạy song song {e5}. Bộ test phụ thuộc thứ tự hoặc dùng chung dữ liệu phải được tách trước.
- **`cancel-in-progress` không dùng cho deploy production.** Hủy một lượt deploy đang chạy có thể để môi trường ở trạng thái nửa cũ nửa mới; đây là nhận định kinh nghiệm {e8}. GitHub cho phép đặt `cancel-in-progress` bằng biểu thức để chỉ hủy trên nhánh phát triển, không hủy trên nhánh phát hành {e6}.
- **Artifact có chi phí lưu trữ.** Có thể đặt thời gian giữ riêng cho từng artifact {e4}. Artifact `dist` của PR chỉ cần sống vài ngày.
## Câu đào sâu
- **Monorepo có nhiều lockfile hoặc lockfile không ở gốc thì khóa cache thế nào?** `setup-node` có input `cache-dependency-path` cho trường hợp dùng nhiều file dependency hoặc file nằm ở thư mục con {e1}. Hash của các file đó vẫn là một phần khóa cache {e1}.
- **Đặt `group` thế nào để không hủy nhầm các lượt chạy trên `main`?** Tài liệu GitHub có ví dụ `group: ${{ github.head_ref || github.run_id }}` {e6}. `head_ref` chỉ có giá trị trong sự kiện pull request, còn `run_id` khác nhau ở mỗi lượt, nên các lượt trên `main` không bao giờ chung group; phần giải thích này là suy luận từ ngữ nghĩa hai biến, chưa chạy thử {e8}.
- **Không bật `cancel-in-progress` thì sao, có lượt nào bị bỏ không?** Có. Mặc định, khi một lượt mới vào hàng chờ, lượt đang chờ trong cùng group bị hủy và thay thế, chỉ lượt đang chạy là được giữ {e6}. Muốn nhiều lượt cùng chờ thì dùng `queue: max`, cho phép tới 100 lượt chờ {e6}.
- **Sau khi shard, một shard mất 9 phút còn các shard khác 3 phút, sửa thế nào {e7}?** Không có `fullyParallel`, Playwright giao nguyên cả file test cho một shard, nên một file lớn kéo dài một shard {e5}. Bật `fullyParallel: true` để chia từng test đều cho các shard {e5}.
- **Cache vẫn trượt liên tục dù lockfile không đổi?** Xem lại khóa cache: nếu nó trỏ sai file lockfile thì hash không ổn định hoặc không khớp {e1}. Kiểm thêm phiên bản pnpm và Node có cố định giữa các lượt chạy không, vì đổi chúng làm store khác đi; đây là nhận định kinh nghiệm {e8}.
## Trả lời mẫu 60 giây
Tôi bắt đầu bằng đo: lấy thời gian từng job trong một tuần, xem p50 và p90, rồi tìm đường găng. Ở đây có ba loại lãng phí: cài dependency năm lần không cache, build hai lần, và năm job nối tiếp dù không phụ thuộc nhau. Tôi bật cache của `setup-node`, nó cache store của package manager với khóa gồm hash lockfile {e1}. Tôi tách lint, typecheck, unit, build thành job song song, build một lần rồi chia `dist` qua artifact {e4}, và shard Playwright với `fullyParallel` để các shard đều nhau {e5}. Thêm `concurrency` với `cancel-in-progress` để hủy lượt cũ của cùng PR {e6}. Tôi không cache `node_modules`, vì `npm ci` xóa nó trước khi cài {e2}, và không tắt frozen lockfile, vì lỗi lockfile báo PR thiếu lockfile mới {e3}. Cái giá là nhiều phút máy hơn {e8}, và không bao giờ hủy giữa chừng một lượt deploy production {e8}.
:::

:::en
# Every PR's CI takes 25 minutes and developers have started merging when it is "probably fine": shortening the pipeline without dropping any checks
## Scenario
The setup: a frontend repo uses GitHub Actions and pnpm. The PR pipeline has five jobs running one after another: `lint`, `typecheck`, `unit`, `build`, `e2e`. Each job checks out and installs dependencies on its own, and each install takes about 4 minutes because there is no cache {e7}. The `e2e` job builds the app again and runs the whole Playwright suite serially in about 14 minutes {e7}. Overall, the pipeline's p50 is about 25 minutes {e7}. Developers often push three or four small commits in a row, so runs pile up, and a few people have started merging before CI finishes.

A colleague proposes: "Just cache `node_modules` with `actions/cache`, and switch to `pnpm install --no-frozen-lockfile` so lockfile errors go away."
## Question
How do you measure and shorten this pipeline while keeping every check? What is wrong with the colleague's proposal?
## Diagram
The pipeline after the fix:

```mermaid
flowchart LR
  PUSH["Push to a PR branch"] --> CC["concurrency: cancel older runs of the same PR"]
  CC --> L["lint"]
  CC --> T["typecheck"]
  CC --> U["unit"]
  CC --> B["build once, upload dist artifact"]
  B --> E1["e2e shard 1 downloads dist"]
  B --> E2["e2e shard 2 downloads dist"]
  B --> E3["e2e shard 3 downloads dist"]
  L --> G{"All green?"}
  T --> G
  U --> G
  E1 --> G
  E2 --> G
  E3 --> G
  G -->|"Yes"| OK["Merge allowed"]
  G -->|"No"| NO["Merge blocked"]
```

What happens when three commits are pushed in a row into the same concurrency group:

```mermaid
sequenceDiagram
  participant Dev as Dev
  participant GH as GitHub Actions
  Dev->>GH: push commit 1
  Note over GH: Run 1 is in progress
  Dev->>GH: push commit 2
  Note over GH: With cancel-in-progress, run 1 is cancelled, run 2 runs
  Dev->>GH: push commit 3
  Note over GH: Run 2 is cancelled, only run 3 runs to the end
```
## How to approach it
**1. Measure.** Open the Actions UI and record each job's and each step's time over about a week, taking p50 and p90 instead of looking at one run. Draw the [[Critical path]]: the longest chain of jobs a merge has to wait for. In the setup, the critical path is five jobs in series, plus five dependency installs, plus a redundant build inside `e2e`.

**2. Narrow it down.** There are three kinds of waste: repeated work (installing dependencies five times, building twice), unnecessary serialisation (lint, typecheck and unit do not depend on each other), and useless work (runs for commits that a newer commit has already replaced).

**3. Fix.**
- **Cache the package manager's store, not `node_modules`.** `actions/setup-node` has built-in caching that uses `actions/cache` to cache global packages data, with support for npm, yarn and pnpm {e1}. By default the action looks for the lockfile in the repository root and uses its hash as part of the cache key {e1}. For npm, caching turns on automatically when `package.json` declares npm as the package manager; for yarn and pnpm you must set the `cache` input {e1}.
- **Install exactly the lockfile.** In CI, pnpm by default does not generate a lockfile and fails to install if the lockfile is out of sync with the manifest {e3}. With npm, `npm ci` exits with an error instead of updating the lockfile when they do not match, and it never writes to `package.json` or the lockfile {e2}.
- **Split into parallel jobs.** `lint`, `typecheck`, `unit` and `build` run at the same time; only `e2e` needs to wait for `build`.
- **Build once and share it with the shards.** The `build` job uploads `dist` with `upload-artifact`, and the `e2e` jobs fetch it with `download-artifact`; GitHub describes artifacts as the way to share data between jobs in a workflow {e4}.
- **[[Shard]] the e2e suite.** Playwright splits the suite into shards with `--shard=x/y`, and each shard runs as a separate job in CI {e5}. Turn on `fullyParallel: true` to split by individual test; otherwise Playwright splits by file and the shards easily become uneven {e5}. Each shard emits a blob report, and those are then merged into one report {e5}.
- **Cancel stale runs.** Set `concurrency` per PR with `cancel-in-progress: true` so that a running job or workflow in the same group is cancelled when a new run arrives {e6}.

**4. Verify.** Compare the pipeline's p50 and p90 over several days before and after the change. Check the install step's log to make sure the cache hits on most runs. Deliberately break the lockfile in a test PR to make sure the install step still fails.
## Trap: the obvious fix that is wrong
The colleague's proposal is wrong in both halves.

First half, caching `node_modules`. `setup-node` deliberately does not cache `node_modules` {e1}. With `npm ci`, such a cache is also useless: `npm ci` removes any existing `node_modules` before it installs {e2}. `node_modules` also depends on the operating system, the Node version and built native modules, so restoring a mismatched copy causes confusing errors; this is an experience-based judgement {e8}. Caching the package manager's store and installing from it is safer {e1}.

Second half, `--no-frozen-lockfile`. A lockfile error in CI is a useful signal: it says the PR changed `package.json` without committing the matching lockfile {e3}. Letting CI fix the lockfile means CI installs a dependency tree nobody reviewed. `npm ci`, and pnpm in CI by default, block exactly that {e2} {e3}.
## Trade-offs
- **More parallel jobs cost more CI minutes.** Each job checks out and installs dependencies itself, so the wait goes down while total machine minutes may go up; this is an experience-based judgement {e8}. For a small repo, combining lint, typecheck and unit into one job may be cheaper.
- **Sharding only helps when tests can run in parallel.** Playwright can only shard tests that can be run in parallel {e5}. A suite that depends on test order or shared data has to be untangled first.
- **No `cancel-in-progress` for production deploys.** Cancelling a deploy halfway can leave the environment half old and half new; this is an experience-based judgement {e8}. GitHub lets you set `cancel-in-progress` to an expression so it only cancels on development branches, not on release branches {e6}.
- **Artifacts cost storage.** You can set a custom retention period for each artifact {e4}. A PR's `dist` artifact only needs to live a few days.
## Follow-up questions
- **In a monorepo with several lockfiles, or a lockfile not at the root, what is the cache key?** `setup-node` has a `cache-dependency-path` input for cases where several dependency files are used or they live in subdirectories {e1}. The hash of those files is still part of the cache key {e1}.
- **How do you set `group` so runs on `main` are never cancelled by mistake?** GitHub's docs give the example `group: ${{ github.head_ref || github.run_id }}` {e6}. `head_ref` only has a value on pull request events, and `run_id` differs for every run, so runs on `main` never share a group; this explanation is reasoning from what the two variables mean, not something I ran {e8}.
- **Without `cancel-in-progress`, is any run dropped?** Yes. By default, when a new run is queued, any pending run in the same group is cancelled and replaced, and only the run in progress is kept {e6}. To let several runs wait, use `queue: max`, which allows up to 100 pending runs {e6}.
- **After sharding, one shard takes 9 minutes and the others take 3, so how do you fix it {e7}?** Without `fullyParallel`, Playwright assigns whole test files to a shard, so one big file stretches one shard {e5}. Turn on `fullyParallel: true` to spread individual tests evenly across the shards {e5}.
- **The cache keeps missing even though the lockfile has not changed?** Check the cache key: if it points at the wrong lockfile, the hash is unstable or does not match {e1}. Also check that the pnpm and Node versions are pinned between runs, because changing them changes the store; this is an experience-based judgement {e8}.
## 60-second model answer
I start by measuring: take each job's time over a week, look at p50 and p90, and find the critical path. Here there are three kinds of waste: five uncached dependency installs, two builds, and five jobs in series even though they do not depend on each other. I turn on `setup-node` caching, which caches the package manager's store with a key that includes the lockfile hash {e1}. I split lint, typecheck, unit and build into parallel jobs, build once and share `dist` as an artifact {e4}, and shard Playwright with `fullyParallel` so shards are even {e5}. I add `concurrency` with `cancel-in-progress` to cancel older runs of the same PR {e6}. I would not cache `node_modules`, because `npm ci` deletes it before installing {e2}, and I would not turn off the frozen lockfile, because a lockfile error means the PR is missing its new lockfile {e3}. The cost is more machine minutes {e8}, and I never cancel a production deploy halfway {e8}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://github.com/actions/setup-node
  ghi-chu: "README nói The action has a built-in functionality for caching and restoring dependencies. It uses actions/cache under the hood for caching global packages data, hỗ trợ npm, yarn, pnpm (v6.10+); Note: The action does not cache node_modules; mặc định tìm package-lock.json, npm-shrinkwrap.json hoặc yarn.lock ở gốc repo and uses its hash as a part of the cache key; có cache-dependency-path cho nhiều file hoặc thư mục con; caching tự bật cho npm khi packageManager hoặc devEngines.packageManager là npm, còn yarn và pnpm phải khai cache."
- id: e2
  loai: nguon
  url: https://docs.npmjs.com/cli/v11/commands/npm-ci
  ghi-chu: "Trang nói If dependencies in the package lock do not match those in package.json, npm ci will exit with an error, instead of updating the package lock; If a node_modules is already present, it will be automatically removed before npm ci begins its install; It will never write to package.json or any of the package-locks."
- id: e3
  loai: nguon
  url: https://pnpm.io/cli/install
  ghi-chu: "Mục --frozen-lockfile nói If true, pnpm doesn't generate a lockfile and fails to install if the lockfile is out of sync with the manifest, và This setting is true by default in CI environments."
- id: e4
  loai: nguon
  url: https://docs.github.com/en/actions/tutorials/store-and-share-data
  ghi-chu: "Trang nói Use artifacts to share data between jobs in a workflow, You can use the upload-artifact and download-artifact actions to share data between jobs in a workflow, và You can define a custom retention period for individual artifacts created by a workflow."
- id: e5
  loai: nguon
  url: https://playwright.dev/docs/test-sharding
  ghi-chu: "Trang nói To shard the test suite, pass --shard=x/y, In a CI pipeline, each shard can run as a separate job, Playwright can only shard tests that can be run in parallel, với fullyParallel true thì chia từng test đều cho các shard, không có thì defaults to file-level granularity; blob report của các shard can be merged."
- id: e6
  loai: nguon
  url: https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency
  ghi-chu: "Trang nói To also cancel any currently running job or workflow in the same concurrency group, specify cancel-in-progress: true; có thể dùng biểu thức để cancel in-progress jobs on development branches but not on release branches; By default, any existing pending job or workflow in the same concurrency group will be canceled and the new queued job or workflow will take its place; queue max cho phép Up to 100 jobs or workflow runs can be pending; có ví dụ group: ${{ github.head_ref || github.run_id }}."
- id: e7
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e8
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm chưa đối chiếu nguồn - node_modules phụ thuộc hệ điều hành, phiên bản Node và module native; nhiều job song song tốn thêm phút máy; hủy deploy production giữa chừng gây trạng thái nửa vời; giải thích vì sao head_ref hoặc run_id tách group cho main; phiên bản pnpm và Node không cố định làm cache trượt.
:::
