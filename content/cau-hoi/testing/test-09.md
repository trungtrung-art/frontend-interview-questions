---
id: test-09
mang: testing
tang: sau
tags: [playwright, sharding, parallelism, ci, test-selection]
lien-quan: [test-01, test-06, test-08, test-10]
cap-nhat: 2026-12-14
---

:::vi
# Chia E2E ra 4 shard mà một shard chạy gấp bốn lần các shard còn lại: cân shard, song song trong file, và chạy theo thay đổi có làm cổng merge được không
## Tình huống
Đề bài: bộ E2E Playwright chạy 35 phút trên một máy CI {e6}. Team chia thành 4 shard bằng `--shard=1/4` … `--shard=4/4` trong matrix của GitHub Actions. Kết quả: shard 3 mất 22 phút, ba shard còn lại khoảng 5 phút mỗi shard, nên PR vẫn phải chờ hơn 20 phút {e6}. Config không có `fullyParallel`. File `checkout.spec.ts` chứa 60 test, các file khác chỉ vài test.

Hai đề xuất được đưa ra: "tăng lên 8 shard", và "trên PR chỉ chạy `--only-changed`, bỏ lần chạy đầy đủ".
## Câu hỏi
Vì sao [[Sharding]] ở đây cho các shard lệch nhau, sửa thế nào cho cân, và chạy test theo thay đổi có đủ làm cổng merge không?
## Sơ đồ
Không có `fullyParallel`, Playwright chia shard theo file, nên một file lớn kéo cả shard {e1}:

```mermaid
flowchart LR
  subgraph FILE["Chia theo file"]
    F1["Shard 1: 5 file nhỏ"]
    F2["Shard 2: 5 file nhỏ"]
    F3["Shard 3: checkout.spec.ts, 60 test"]
    F4["Shard 4: 5 file nhỏ"]
  end
  subgraph TEST["fullyParallel: chia theo test"]
    T1["Shard 1: một phần tư số test"]
    T2["Shard 2: một phần tư số test"]
    T3["Shard 3: một phần tư số test"]
    T4["Shard 4: một phần tư số test"]
  end
  FILE -->|"bật fullyParallel"| TEST
```

Pipeline sau khi sửa: lớp nhanh chọn lọc cho PR, lớp đầy đủ vẫn là cổng {e1} {e3}:

```mermaid
flowchart TD
  PR["Push lên PR"] --> FAST["Job nhanh: lint, typecheck, vitest --changed"]
  FAST -->|"đỏ"| STOP["Dừng sớm"]
  FAST -->|"xanh"| SH["Playwright --shard 1 đến 4, fullyParallel, reporter blob"]
  SH --> MR["Job merge-reports, chạy cả khi có shard đỏ"]
  MR --> GATE{"Mọi test xanh?"}
  GATE -->|"Có"| MERGE["Cho merge"]
  NIGHT["Lịch đêm"] --> SHUF["Chạy đầy đủ với --shuffle để lộ test phụ thuộc thứ tự"]
```
## Cách xử lý
**1. Đo.** Gom báo cáo các shard lại để nhìn cả bộ trong một chỗ: mỗi shard dùng reporter `blob`, upload artifact, rồi một job cuối chạy `npx playwright merge-reports --reporter html ./all-blob-reports` {e1}. Tên blob report chứa số shard nên không đè nhau {e1}. Trong báo cáo gộp, xem thời gian từng file và từng shard.

**2. Khoanh vùng.** Tài liệu Playwright nói không có `fullyParallel` thì shard được chia theo file, cả file được giao cho một shard, và file to nhỏ không đều sẽ làm một số shard chạy nhiều test hơn hẳn {e1}. Mặc định các file chạy song song, còn các test trong cùng một file chạy tuần tự trong cùng một worker {e2}. `checkout.spec.ts` với 60 test vì thế nằm trọn trong shard 3 và chạy tuần tự.

**3. Sửa.**

- **Bật `fullyParallel: true`.** Khi bật, Playwright chia shard theo từng test và mỗi shard nhận số test đều nhau; tài liệu gọi đây là chế độ nên dùng để cân tải khi shard {e1}.
- **Kiểm tính độc lập trước khi bật.** Test chạy song song nằm ở các worker process riêng, không chia sẻ được state hay biến toàn cục, và mỗi test tự chạy lại các hook như `beforeAll` cho riêng nó {e2}. Chạy `--shuffle` để xếp test theo thứ tự ngẫu nhiên; seed được in ra đầu lần chạy để tái hiện đúng thứ tự đó {e3}. Bản phát hành có `--shuffle` nói nó giúp tìm test vô tình phụ thuộc nhau {e4}.
- **Tài nguyên dùng chung thì khóa, đừng tắt song song cả bộ.** Test khai báo cùng tên khóa, ví dụ `{ lock: 'user-settings' }`, sẽ không bao giờ chạy cùng lúc, còn các test khác vẫn song song; khóa có hiệu lực xuyên file, worker và project {e2}. Nhóm test nào thật sự phải chạy theo thứ tự thì đặt `test.describe.configure({ mode: 'default' })` cho riêng nhóm đó {e2}.
- **Giữ báo cáo khi có shard đỏ.** Upload blob report với `if: ${{ !cancelled() }}`, và job merge cũng chạy với điều kiện đó, để vẫn có báo cáo gộp khi vài shard fail {e1}.

```ts
// playwright.config.ts
export default defineConfig({
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'blob' : 'html',
});
```

**4. Kiểm lại.** Bốn shard phải chênh nhau ít trong báo cáo gộp. Theo dõi số test flaky trong vài tuần sau khi bật `fullyParallel`: nếu tăng, đó là test phụ thuộc thứ tự vừa lộ ra và cần sửa, không phải lý do tắt lại; đây là nhận định kinh nghiệm {e7}.
## Bẫy: cách sửa hiển nhiên mà sai
**Tăng lên 8 shard.** Khi chia theo file, cả `checkout.spec.ts` vẫn được giao cho một shard {e1}. Shard chứa nó không thể nhanh hơn thời gian chạy tuần tự của chính file đó, nên thêm shard chỉ làm các shard khác rảnh hơn; đây là suy luận từ cách chia theo file {e1}. Mỗi job thêm còn tốn thời gian cài đặt, build và tải trình duyệt, đây là nhận định kinh nghiệm {e7}.

**Chỉ chạy `--only-changed` trên PR.** Trong CLI, cờ này chạy các file test đã đổi giữa `HEAD` và `ref`, và chỉ hỗ trợ Git {e3}. Bản phát hành giới thiệu cờ này nói nó chạy thêm các file test import file đã đổi {e4}. Test E2E thường không import code ứng dụng mà đi qua trình duyệt, nên một PR chỉ sửa `src/Checkout.tsx` có thể không chọn được test checkout nào; đây là suy luận từ cách chọn theo import, chưa thử trên repo thật {e7}. Với Vitest, `vitest related` cũng chỉ theo import tĩnh, không theo import động {e5}. Đồ thị import còn không thấy thay đổi ở cấu hình, biến môi trường hay backend, nên chạy chọn lọc là lớp tăng tốc, không phải cổng cuối {e7}.
## Đánh đổi
- **`fullyParallel`** cân shard tốt nhất, nhưng mọi test trong một file phải độc lập, và hook `beforeAll` chạy lại cho từng test thay vì một lần cho cả file {e2}. Nếu `beforeAll` tạo dữ liệu đắt, tổng thời gian máy có thể tăng dù thời gian chờ giảm; đây là nhận định kinh nghiệm {e7}.
- **Khóa (`lock`)** giữ được song song cho phần còn lại, nhưng ở chế độ mặc định và serial, khóa khai báo trên một test được giữ suốt cả file {e2}. Nhiều khóa quá thì bộ test chạy gần như tuần tự trở lại, đây là nhận định kinh nghiệm {e7}.
- **Thêm shard** giảm thời gian chờ tới một điểm, sau đó chi phí cài đặt mỗi job lấn át; con số cụ thể phải đo trên pipeline của bạn {e7}.
- **Khi nào không cần shard.** Bộ test vài phút trên một máy thì tăng `--workers` (mặc định là 50% số lõi CPU logic) rẻ hơn dựng matrix {e3}. Worker chia CPU trong một máy, shard chia bộ test ra nhiều máy; thường dùng cả hai, đây là nhận định kinh nghiệm {e7}.
## Câu đào sâu
- **Shard và worker khác nhau thế nào?** Worker là các process của hệ điều hành chạy song song trên một máy, mỗi worker khởi động trình duyệt riêng và không giao tiếp được với nhau {e2}. Shard chia bộ test thành phần chạy trên các máy hay job khác nhau, chỉ định bằng `--shard=x/y` {e1}. Một shard vẫn có thể chạy nhiều worker.
- **Một shard đỏ thì các shard khác có bị hủy giữa chừng không?** Với matrix của GitHub Actions, ví dụ trong tài liệu Playwright đặt `fail-fast: false` để các shard khác chạy hết, và upload blob report với `if: ${{ !cancelled() }}` {e1}. Nhờ vậy báo cáo gộp có đủ kết quả để biết lỗi chỉ ở một shard hay ở nhiều shard.
- **Test bị bỏ qua tĩnh bằng `test.skip()` có làm lệch shard không?** Test bị bỏ qua tĩnh, như `test.skip()` hay `test.fixme()`, không được tính khi cân shard vì chúng không chạy {e1}.
- **Test cập nhật cài đặt tài khoản dùng chung với test khác, làm sao chạy song song an toàn?** Ưu tiên cho mỗi test dữ liệu riêng, ví dụ tạo id từ `testInfo.testId` để test song song không đụng nhau {e2}. Chỉ khi không tách được (dịch vụ ngoài, cài đặt toàn cục) mới khai báo khóa chung cho các test đó {e2}.
- **Chặn `test.only` lọt lên CI thế nào?** Đặt `forbidOnly: !!process.env.CI` trong config, hoặc dùng cờ `--forbid-only` để lần chạy fail khi gặp `test.only` {e3}.
## Trả lời mẫu 60 giây
Shard lệch vì config không bật fullyParallel, nên Playwright chia shard theo file và cả file checkout sáu mươi test rơi vào một shard, chạy tuần tự trong một worker {e1} {e2}. Tôi đo bằng blob report của từng shard rồi gộp lại để xem thời gian theo file. Cách sửa là bật fullyParallel để chia theo từng test, nhưng trước đó chạy shuffle để lộ test phụ thuộc thứ tự, và dùng khóa cho test đụng tài nguyên chung thay vì tắt song song cả bộ {e3} {e2}. Tăng lên tám shard không giúp vì file lớn vẫn nằm trọn một shard. Chạy theo thay đổi chỉ là lớp tăng tốc cho PR: nó chọn theo import, mà E2E không import code ứng dụng, nên cổng merge vẫn là lần chạy đầy đủ {e4} {e7}. Đánh đổi là hook chạy lại cho từng test và mọi test phải độc lập.
:::

:::en
# E2E split into 4 shards, yet one shard runs four times longer than the rest: balancing shards, parallelism inside a file, and whether change-based selection can gate merges
## Scenario
The problem statement: the Playwright E2E suite takes 35 minutes on one CI machine {e6}. The team splits it into 4 shards with `--shard=1/4` … `--shard=4/4` in a GitHub Actions matrix. Result: shard 3 takes 22 minutes, the other three about 5 minutes each, so PRs still wait more than 20 minutes {e6}. The config has no `fullyParallel`. The file `checkout.spec.ts` holds 60 tests, the other files only a few each.

Two proposals come up: "go to 8 shards", and "on PRs, only run `--only-changed` and drop the full run".
## Question
Why does [[Sharding]] leave the shards unbalanced here, how do you balance them, and is running tests by change enough to gate merges?
## Diagram
Without `fullyParallel`, Playwright shards by file, so one large file drags a whole shard {e1}:

```mermaid
flowchart LR
  subgraph FILE["Split by file"]
    F1["Shard 1: 5 small files"]
    F2["Shard 2: 5 small files"]
    F3["Shard 3: checkout.spec.ts, 60 tests"]
    F4["Shard 4: 5 small files"]
  end
  subgraph TEST["fullyParallel: split by test"]
    T1["Shard 1: a quarter of the tests"]
    T2["Shard 2: a quarter of the tests"]
    T3["Shard 3: a quarter of the tests"]
    T4["Shard 4: a quarter of the tests"]
  end
  FILE -->|"enable fullyParallel"| TEST
```

The pipeline after the fix: a fast selective layer for PRs, the full layer is still the gate {e1} {e3}:

```mermaid
flowchart TD
  PR["Push to the PR"] --> FAST["Fast job: lint, typecheck, vitest --changed"]
  FAST -->|"red"| STOP["Stop early"]
  FAST -->|"green"| SH["Playwright --shard 1 to 4, fullyParallel, blob reporter"]
  SH --> MR["merge-reports job, runs even when a shard fails"]
  MR --> GATE{"All tests green?"}
  GATE -->|"Yes"| MERGE["Allow merge"]
  NIGHT["Nightly schedule"] --> SHUF["Full run with --shuffle to expose order-dependent tests"]
```
## How to approach it
**1. Measure.** Combine the shard reports to see the whole suite in one place: each shard uses the `blob` reporter and uploads an artifact, then a final job runs `npx playwright merge-reports --reporter html ./all-blob-reports` {e1}. Blob report names contain the shard number so they do not clash {e1}. In the merged report, look at the time per file and per shard.

**2. Narrow it down.** The Playwright docs say that without `fullyParallel`, sharding is done per file, entire files are assigned to shards, and unevenly sized files make some shards run significantly more tests than others {e1}. By default, files run in parallel while the tests within one file run in order in the same worker {e2}. So `checkout.spec.ts` with 60 tests sits entirely in shard 3 and runs sequentially.

**3. Fix it.**

- **Enable `fullyParallel: true`.** With it on, Playwright shards per individual test and each shard gets an even share of tests; the docs call this the preferred mode for even load distribution when sharding {e1}.
- **Check independence before enabling it.** Parallel tests run in separate worker processes, cannot share any state or global variables, and each test runs hooks such as `beforeAll` just for itself {e2}. Run `--shuffle` to schedule tests in a random order; the seed is printed at the start of the run so you can reproduce that order {e3}. The release that introduced `--shuffle` says it helps find tests that accidentally depend on each other {e4}.
- **Lock shared resources instead of disabling parallelism for the whole suite.** Tests declaring the same lock name, for example `{ lock: 'user-settings' }`, never run at the same time while all other tests stay parallel; locks work across files, worker processes and projects {e2}. A group of tests that truly must run in order gets `test.describe.configure({ mode: 'default' })` for that group only {e2}.
- **Keep the report when a shard fails.** Upload the blob report with `if: ${{ !cancelled() }}`, and run the merge job under the same condition, so you still get a merged report when some shards fail {e1}.

```ts
// playwright.config.ts
export default defineConfig({
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'blob' : 'html',
});
```

**4. Verify.** The four shards must be close to each other in the merged report. Track the number of flaky tests for a few weeks after enabling `fullyParallel`: if it rises, those are order-dependent tests that just surfaced and need fixing, not a reason to turn it off again; this is an experience-based observation {e7}.
## Trap: the obvious fix that is wrong
**Going to 8 shards.** When sharding by file, all of `checkout.spec.ts` is still assigned to one shard {e1}. The shard holding it cannot finish faster than that file's own sequential run time, so more shards only make the other shards idler; this is an inference from file-level sharding {e1}. Each extra job also costs setup, build and browser download time, an experience-based observation {e7}.

**Running only `--only-changed` on PRs.** In the CLI, this flag runs test files changed between `HEAD` and `ref`, and only supports Git {e3}. The release that introduced it says it also runs all test files that import any changed files {e4}. E2E tests usually do not import application code but go through the browser, so a PR that only edits `src/Checkout.tsx` may select no checkout test at all; this is an inference from import-based selection, not tried on a real repo {e7}. In Vitest, `vitest related` likewise only follows static imports, not dynamic ones {e5}. The import graph also cannot see changes in configuration, environment variables or the backend, so selective runs are a speed layer, not the final gate {e7}.
## Trade-offs
- **`fullyParallel`** balances shards best, but every test in a file must be independent, and `beforeAll` runs again for each test instead of once per file {e2}. If `beforeAll` creates expensive data, total machine time can rise even as wait time falls; this is an experience-based observation {e7}.
- **Locks** keep the rest of the suite parallel, but in the default and serial modes a lock declared on any test is held for the whole file {e2}. Too many locks bring the suite back to nearly sequential, an experience-based observation {e7}.
- **More shards** cut wait time up to a point, after which each job's setup cost dominates; the exact number has to be measured on your pipeline {e7}.
- **When you don't need shards.** For a suite of a few minutes on one machine, raising `--workers` (default 50% of logical CPU cores) is cheaper than building a matrix {e3}. Workers split the CPU of one machine, shards split the suite across machines; you usually use both, an experience-based observation {e7}.
## Follow-up questions
- **How do shards and workers differ?** Workers are OS processes running in parallel on one machine, each starts its own browser, and they cannot communicate with each other {e2}. Shards split the suite into parts that run on different machines or jobs, selected with `--shard=x/y` {e1}. One shard can still run several workers.
- **If one shard fails, are the others cancelled midway?** In a GitHub Actions matrix, the example in the Playwright docs sets `fail-fast: false` so the other shards finish, and uploads the blob report with `if: ${{ !cancelled() }}` {e1}. The merged report then has enough results to tell whether the failure is in one shard or several.
- **Do statically skipped tests with `test.skip()` unbalance the shards?** Statically skipped tests, such as `test.skip()` or `test.fixme()`, are not counted when balancing shards because they do not run {e1}.
- **A test updates account settings shared with other tests: how do you run it in parallel safely?** Prefer giving each test its own data, for example deriving an id from `testInfo.testId` so parallel tests never collide {e2}. Only when you cannot separate them (an external service, a global setting) declare a shared lock on those tests {e2}.
- **How do you stop `test.only` from reaching CI?** Set `forbidOnly: !!process.env.CI` in the config, or use the `--forbid-only` flag so the run fails when it meets `test.only` {e3}.
## 60-second model answer
The shards are unbalanced because the config lacks fullyParallel, so Playwright shards by file and the whole sixty-test checkout file lands in one shard, running sequentially in one worker {e1} {e2}. I measure with a blob report per shard, merged into one report to see time per file. The fix is to enable fullyParallel so it splits by individual test, but first run with shuffle to expose order-dependent tests, and use locks for tests that touch shared resources instead of disabling parallelism for everything {e3} {e2}. Going to eight shards would not help, since the big file still sits in one shard. Change-based selection is only a speed layer for PRs: it follows imports, and E2E tests do not import application code, so the merge gate stays the full run {e4} {e7}. The trade-off is hooks rerunning per test and every test having to be independent.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://playwright.dev/docs/test-sharding
  ghi-chu: "Trang Sharding nói --shard=x/y chia bộ test; có fullyParallel thì chia theo từng test và đây là chế độ nên dùng để cân tải; không có thì chia theo file, cả file giao cho một shard, file không đều làm shard lệch. Test bị skip tĩnh (test.skip, test.fixme) không được tính khi cân shard. Reporter blob mỗi shard, tên chứa số shard, gộp bằng npx playwright merge-reports --reporter html ./all-blob-reports. Ví dụ GitHub Actions dùng fail-fast: false, upload với if: !cancelled(), job merge-reports chạy cả khi có shard fail."
- id: e2
  loai: nguon
  url: https://playwright.dev/docs/test-parallel
  ghi-chu: "Trang Parallelism nói mặc định file chạy song song, test trong một file chạy tuần tự trong cùng worker; worker là OS process, mỗi worker có trình duyệt riêng, không giao tiếp được với nhau; test song song không chia sẻ state hay biến toàn cục và tự chạy hook như beforeAll cho riêng mình. Mục Test locks: test cùng tên khóa không chạy cùng lúc, khóa có hiệu lực xuyên file, worker, project, ở chế độ default và serial khóa được giữ suốt file. Có mode default để tắt fully parallel cho từng describe, và khuyên tạo dữ liệu riêng từ testInfo.testId."
- id: e3
  loai: nguon
  url: https://playwright.dev/docs/test-cli
  ghi-chu: "Trang Command line: --only-changed [ref] chạy file test đã đổi giữa HEAD và ref, chỉ hỗ trợ Git; --shuffle [seed] xếp test ngẫu nhiên, in seed để tái hiện; --workers mặc định 50% số lõi CPU logic; --forbid-only fail khi gặp test.only; --shard current/all."
- id: e4
  loai: nguon
  url: https://playwright.dev/docs/release-notes
  ghi-chu: "Release notes: mục --only-changed nói cờ chạy file test đã đổi từ commit cuối hoặc từ git ref, và chạy thêm mọi file test import file đã đổi. Mục --shuffle nói nó giúp tìm test vô tình phụ thuộc nhau."
- id: e5
  loai: nguon
  url: https://vitest.dev/guide/cli
  ghi-chu: "Trang CLI của Vitest: vitest related chạy test phủ danh sách file nguồn, theo import tĩnh, không theo import động; --changed chạy test bị ảnh hưởng bởi file đổi."
- id: e6
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e7
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và suy luận về chi phí mỗi job shard, điểm mà thêm shard không còn lợi, ảnh hưởng của beforeAll khi bật fullyParallel, số khóa, và việc chọn test theo import không bắt được thay đổi code ứng dụng với E2E (chưa thử trên repo thật).
:::
