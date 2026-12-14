---
id: test-05
mang: testing
tang: sau
tags: [flaky-test, playwright, trace-viewer, test-isolation, test-data]
lien-quan: [test-01, test-03, test-04]
cap-nhat: 2026-12-14
---

:::vi
# Test E2E "đổi địa chỉ giao hàng" đỏ ở khoảng 5% lượt CI, rerun thì xanh: điều tra flaky bằng trace và cô lập dữ liệu theo worker
## Tình huống
Đề bài: suite Playwright chạy trên CI với `retries: 1` và 4 worker. Test "đổi địa chỉ giao hàng" đỏ ở lần chạy đầu trong khoảng 5% số lượt, retry thì xanh, nên pipeline vẫn xanh và không ai để ý {e8}. Chạy ở máy dev thì chưa bao giờ đỏ. Mọi test đăng nhập bằng chung một tài khoản QA. Trưởng nhóm muốn tăng `retries` lên 3 "cho chắc".
## Câu hỏi
Bạn điều tra một [[Flaky test]] như thế này thế nào, sửa ra sao, và làm gì để flaky không âm thầm tích lũy?
## Sơ đồ
Đi từ trace của lần fail tới nguyên nhân:

```mermaid
flowchart TD
  F["Test đỏ trên CI, xanh ở máy dev"] --> TR["Mở trace của lần fail"]
  TR --> K{"Call log và snapshot nói gì?"}
  K -->|"Phần tử bị che"| OV["Overlay, toast, cookie banner: chờ nó biến mất hoặc đóng nó"]
  K -->|"Assertion thấy dữ liệu cũ"| WF["Dùng web-first assertion, chờ đúng response"]
  K -->|"Dữ liệu lạ do test khác sửa"| ISO["Cô lập dữ liệu: tạo qua API, mỗi worker một tài khoản"]
  K -->|"Dịch vụ ngoài chậm"| RT["Mock bằng page.route"]
  K -->|"Chưa rõ"| REP["repeat-each, đổi số worker để tái hiện"]
  REP --> K
  OV --> V["Kiểm lại: repeat-each trên CI"]
  WF --> V
  ISO --> V
  RT --> V
```

Browser context cô lập trình duyệt, không cô lập server:

```mermaid
flowchart LR
  subgraph W1["Worker 0"]
    C1["Browser context: cookie, storage riêng"]
  end
  subgraph W2["Worker 1"]
    C2["Browser context: cookie, storage riêng"]
  end
  C1 --> ACC["Tài khoản QA dùng chung trên server"]
  C2 --> ACC
  ACC --> BUG["Hai test cùng sửa danh sách địa chỉ"]
```
## Cách xử lý
**1. Đo.** Playwright xếp test fail lần đầu mà pass khi retry là "flaky", pass ngay là "passed", fail mọi lần là "failed" {e1}. Lấy báo cáo vài chục lượt chạy gần nhất, đếm số lần mỗi test bị xếp flaky thay vì chỉ nhìn màu cuối của pipeline. Bật `trace: 'on-first-retry'` kèm `retries: 1`, đúng cấu hình tài liệu Playwright gợi ý cho CI, để mỗi test được retry có một file `trace.zip` {e2}.

**2. Khoanh vùng.** Mở trace bằng `npx playwright show-trace` hoặc kéo vào trace.playwright.dev; bản web nạp trace hoàn toàn trong trình duyệt và không gửi dữ liệu ra ngoài {e2}. Với mỗi action, trace có snapshot DOM trước, tại lúc thao tác, và sau {e2}. Trong đề bài, snapshot "trước" cho thấy danh sách địa chỉ có thêm một dòng lạ. Thử tái hiện: chạy `--repeat-each` với số lớn và nhiều worker, rồi so với khi chỉ một worker {e6}. Nếu một worker không bao giờ đỏ mà nhiều worker thì đỏ đều, nghi phạm là state dùng chung giữa các test chạy song song; đây là suy luận kinh nghiệm {e9}.

Nguyên nhân: mỗi test chạy trong một browser context riêng, với local storage, session storage và cookie riêng {e3}. Nhưng cô lập đó nằm ở phía trình duyệt. Tài liệu Playwright nói khi test sửa state phía server và chạy song song thì các test phải dùng tài khoản khác nhau {e4}. Ở đây mọi test dùng chung một tài khoản QA, nên test "thêm địa chỉ" ở worker khác làm lệch dữ liệu.

**3. Sửa.**
- **Mỗi worker một tài khoản.** Tài liệu Playwright có đúng mẫu này: ghi đè fixture `storageState` để đăng nhập một lần cho mỗi worker, dùng `testInfo.parallelIndex` để phân biệt worker {e4}. Chọn `parallelIndex` thay vì `workerIndex`: khi worker khởi động lại sau một lần fail, worker mới giữ cùng `parallelIndex` nhưng có `workerIndex` mới {e5}.
- **Tạo dữ liệu qua API, không qua UI.** Mỗi test tự tạo địa chỉ nó cần rồi mới thao tác UI. Playwright khuyên kiểm soát dữ liệu khi làm việc với database {e7}. Tạo qua UI chậm và kéo theo độ flaky của các màn hình khác; đây là nhận định kinh nghiệm {e9}.
- **Không gọi dịch vụ bên thứ ba thật.** Playwright khuyên chỉ test thứ bạn kiểm soát, và chặn request tới dịch vụ ngoài bằng `page.route` {e7}.

```ts
// Minh họa: mỗi worker một tài khoản, dữ liệu tạo qua API
export const test = base.extend<{}, { account: Account }>({
  account: [async ({}, use, workerInfo) => {
    const acc = await createTestAccount(`qa-${workerInfo.parallelIndex}`);
    await use(acc);
    await deleteTestAccount(acc.id);
  }, { scope: 'worker' }],
});

test('đổi địa chỉ giao hàng', async ({ page, request, account }) => {
  await request.post('/api/test/addresses', { data: { userId: account.id, line: '1 Lê Lợi' } });
  // đăng nhập bằng account, thao tác UI, kiểm kết quả bằng web-first assertion
});
```

**4. Kiểm lại.** Chạy lại `--repeat-each` với nhiều worker trên CI: phải xanh hết {e6}. Khi suite đã sạch, bật `--fail-on-flaky-tests` cho nhánh chính để test bị xếp flaky làm lệnh fail, vì mặc định cờ này tắt {e6}. Flaky mới khi đó đỏ ngay chứ không âm thầm qua.
## Bẫy: cách sửa hiển nhiên mà sai
**Tăng `retries` lên 3.** Test fail lần đầu mà pass khi retry vẫn chỉ được xếp là flaky {e1}. Nếu không bật `--fail-on-flaky-tests` thì lệnh không fail vì flaky, nên pipeline vẫn xanh {e6}. Retry nhiều hơn chỉ làm lỗi thật dễ lọt hơn và pipeline chậm hơn; đây là nhận định kinh nghiệm {e9}. Nếu muốn retry nhiều lần thì giới hạn vào lỗi hạ tầng: Playwright cho khai báo `retries` là danh sách, mỗi mục có `count` và một `condition` dạng regex khớp với thông báo lỗi {e1}. Ví dụ trong tài liệu retry mọi lỗi một lần, và tới ba lần khi trình duyệt hoặc worker bị crash {e1}.

**Dồn các bước thành `test.describe.serial`.** Trong serial, một test fail thì mọi test sau bị bỏ qua, và cả nhóm được retry cùng nhau {e1}. Tài liệu Playwright ghi rõ dùng serial là không được khuyến nghị, tốt hơn là làm test cô lập để chạy độc lập {e5}.

**Bật `trace: 'on'` cho mọi test để "có đủ dữ liệu".** Tài liệu Playwright ghi lựa chọn này không được khuyến nghị vì nặng về hiệu năng {e2}. Dùng `'on-first-retry'`, hoặc `'retain-on-failure'` nếu không bật retry, vì nó ghi trace cho mọi test nhưng xóa trace của lượt chạy thành công {e2}.
## Đánh đổi
- **Một tài khoản cho mỗi worker** cần hệ thống cho phép tạo và xóa tài khoản test, và số tài khoản tăng theo số worker {e4}. Nếu test chỉ đọc state server thì đăng nhập một lần trong setup project và dùng chung là cách tài liệu khuyên dùng, rẻ hơn nhiều {e4}.
- **File `storageState` chứa cookie và header nhạy cảm** có thể dùng để mạo danh tài khoản test. Playwright khuyên đặt nó trong `playwright/.auth` và đưa thư mục này vào `.gitignore` {e4}.
- **Retry vẫn có ích:** nó cho ra trace của lần fail và giữ cho một lỗi hạ tầng hiếm không chặn cả team. Khi một test fail, Playwright bỏ cả worker process cùng trình duyệt và khởi động worker mới, nên lần retry chạy trên môi trường sạch {e1}. Cái giá là phải có quy trình theo dõi số flaky, nếu không retry thành tấm thảm che bụi; đây là nhận định kinh nghiệm {e9}.
- **Cách ly test flaky** bằng `fixme` giúp nhánh chính xanh lại, nhưng phải có người chịu trách nhiệm và hạn xử lý, nếu không nó thành nghĩa địa test bị tắt; đây là nhận định kinh nghiệm {e9}.
## Câu đào sâu
- **Retry chạy ngay hay để cuối?** Mặc định retry chạy càng sớm càng tốt, trước các test chưa chạy {e1}. Đặt `retryStrategy: 'deferred'` để dời retry ra sau các test chưa chạy {e1}.
- **Browser context cô lập những gì, không cô lập gì?** Mỗi test có local storage, session storage và cookie riêng, nhờ browser context giống một hồ sơ ẩn danh, tạo nhanh và rẻ {e3}. Nó không cô lập dữ liệu trên server: test sửa state server chạy song song vẫn cần tài khoản khác nhau {e4}.
- **Test đỏ vì giờ hệ thống hay múi giờ của máy CI khác máy dev?** Điều khiển thời gian bằng `page.clock` thay vì phụ thuộc giờ thật, xem câu test-03 {e10}. Đặt `timezoneId` và `locale` trong phần `use` của config để Playwright giả lập cùng múi giờ và ngôn ngữ trình duyệt trên mọi máy {e11}.
- **Đăng nhập lặp lại ở mỗi test làm suite chậm?** Tạo một setup project, khai báo nó là dependency của mọi project test; nó luôn chạy và đăng nhập trước mọi test, các project khác dùng state đã lưu qua `storageState` {e4}.
- **Flaky do một request tới dịch vụ bên thứ ba chậm thì sao?** Không test thứ bạn không kiểm soát: chặn request đó bằng `page.route` và trả dữ liệu test {e7}. Phần tích hợp với dịch vụ đó kiểm riêng bằng contract test, xem câu test-04.
## Trả lời mẫu 60 giây
Retry không phải là sửa. Playwright xếp test fail lần đầu mà pass khi retry là flaky {e1}, và nếu không bật fail-on-flaky-tests thì pipeline vẫn xanh {e6}. Tôi đếm flaky theo từng test qua nhiều lượt chạy, bật trace on-first-retry để có trace của lần fail {e2}, rồi tái hiện bằng repeat-each với nhiều worker. Trong trường hợp này trace cho thấy dữ liệu lạ: browser context cô lập cookie và storage {e3}, nhưng mọi test dùng chung một tài khoản trên server. Tài liệu Playwright nói test sửa state server mà chạy song song thì phải dùng tài khoản khác nhau, nên tôi tạo mỗi worker một tài khoản theo parallelIndex {e4} và tạo dữ liệu qua API. Kiểm lại bằng repeat-each, rồi bật fail-on-flaky-tests trên nhánh chính. Cái giá là hạ tầng tạo tài khoản test. Retry nhiều lần tôi chỉ dành cho lỗi crash, bằng retries có điều kiện {e1}.
:::

:::en
# The "change shipping address" E2E test fails on about 5% of CI runs and passes on rerun: investigating flakiness with traces and isolating data per worker
## Scenario
The setup: a Playwright suite runs on CI with `retries: 1` and 4 workers. The "change shipping address" test fails on its first run in about 5% of runs and passes on retry, so the pipeline stays green and nobody notices {e8}. It has never failed on a developer machine. Every test logs in with the same shared QA account. The tech lead wants to raise `retries` to 3 "to be safe".
## Question
How do you investigate a [[Flaky test]] like this, how do you fix it, and what do you do so flakiness does not quietly accumulate?
## Diagram
From the trace of the failed run to the cause:

```mermaid
flowchart TD
  F["Fails on CI, passes on a dev machine"] --> TR["Open the trace of the failed run"]
  TR --> K{"What do the call log and snapshots say?"}
  K -->|"Element is covered"| OV["Overlay, toast, cookie banner: wait for it to go or close it"]
  K -->|"Assertion sees stale data"| WF["Use web-first assertions, wait for the right response"]
  K -->|"Unexpected data changed by another test"| ISO["Isolate data: create via API, one account per worker"]
  K -->|"Slow external service"| RT["Mock with page.route"]
  K -->|"Unclear"| REP["repeat-each, change worker count to reproduce"]
  REP --> K
  OV --> V["Verify: repeat-each on CI"]
  WF --> V
  ISO --> V
  RT --> V
```

A browser context isolates the browser, not the server:

```mermaid
flowchart LR
  subgraph W1["Worker 0"]
    C1["Browser context: own cookies and storage"]
  end
  subgraph W2["Worker 1"]
    C2["Browser context: own cookies and storage"]
  end
  C1 --> ACC["Shared QA account on the server"]
  C2 --> ACC
  ACC --> BUG["Two tests edit the same address list"]
```
## How to approach it
**1. Measure.** Playwright categorizes a test that failed on the first run but passed when retried as "flaky", one that passed on the first run as "passed", and one that failed every attempt as "failed" {e1}. Take the reports from the last few dozen runs and count how often each test is categorized as flaky, instead of only looking at the final pipeline colour. Turn on `trace: 'on-first-retry'` with `retries: 1`, the configuration the Playwright docs suggest for CI, so every retried test produces a `trace.zip` {e2}.

**2. Narrow it down.** Open the trace with `npx playwright show-trace` or drop it into trace.playwright.dev; the web version loads the trace entirely in your browser and does not transmit any data externally {e2}. For each action, the trace has DOM snapshots from before, at the moment of the input, and after {e2}. In this setup, the "before" snapshot shows an extra, unexpected row in the address list. Try to reproduce: run `--repeat-each` with a large number and several workers, then compare with a single worker {e6}. If one worker never fails while several workers fail consistently, the suspect is state shared between tests running in parallel; this is an experience-based inference {e9}.

The cause: each test runs in its own browser context, with its own local storage, session storage and cookies {e3}. But that isolation is on the browser side. The Playwright docs say that when tests modify server-side state and run in parallel, they must use different accounts {e4}. Here every test shares one QA account, so the "add address" test in another worker throws the data off.

**3. Fix it.**
- **One account per worker.** The Playwright docs have exactly this pattern: override the `storageState` fixture to authenticate once per worker, using `testInfo.parallelIndex` to tell workers apart {e4}. Choose `parallelIndex` over `workerIndex`: when a worker restarts after a failure, the new worker process keeps the same `parallelIndex` but gets a new `workerIndex` {e5}.
- **Create data through the API, not the UI.** Each test creates the address it needs before driving the UI. Playwright advises controlling the data when working with a database {e7}. Creating it through the UI is slow and drags in the flakiness of other screens; this is an experience-based observation {e9}.
- **Do not call real third-party services.** Playwright advises testing only what you control, and intercepting requests to external services with `page.route` {e7}.

```ts
// Illustration: one account per worker, data created via the API
export const test = base.extend<{}, { account: Account }>({
  account: [async ({}, use, workerInfo) => {
    const acc = await createTestAccount(`qa-${workerInfo.parallelIndex}`);
    await use(acc);
    await deleteTestAccount(acc.id);
  }, { scope: 'worker' }],
});

test('change shipping address', async ({ page, request, account }) => {
  await request.post('/api/test/addresses', { data: { userId: account.id, line: '1 Le Loi' } });
  // log in as account, drive the UI, check the result with a web-first assertion
});
```

**4. Verify.** Run `--repeat-each` again with several workers on CI: everything must pass {e6}. Once the suite is clean, turn on `--fail-on-flaky-tests` for the main branch so a test flagged as flaky makes the command fail, since the flag is off by default {e6}. New flakiness then shows up red immediately instead of slipping through.
## Trap: the obvious fix that is wrong
**Raising `retries` to 3.** A test that fails first and passes on retry is still only categorized as flaky {e1}. Without `--fail-on-flaky-tests`, the command does not fail because of flaky tests, so the pipeline stays green {e6}. More retries only make real bugs easier to miss and the pipeline slower; this is an experience-based observation {e9}. If you do want several retries, limit them to infrastructure failures: Playwright lets you declare `retries` as a list, each entry with a `count` and a regex `condition` matched against the error message {e1}. The example in the docs retries any failure once, and up to three times when the browser or the worker crashed {e1}.

**Bundling the steps into `test.describe.serial`.** In serial mode, if one test fails, all subsequent tests are skipped, and the whole group is retried together {e1}. The Playwright docs state that using serial is not recommended, and that it is usually better to make tests isolated so they can run independently {e5}.

**Turning on `trace: 'on'` for every test to "have enough data".** The Playwright docs list this option as not recommended because it is performance heavy {e2}. Use `'on-first-retry'`, or `'retain-on-failure'` if you do not enable retries, since it records a trace for each test but removes it from successful runs {e2}.
## Trade-offs
- **One account per worker** needs a system that lets you create and delete test accounts, and the number of accounts grows with the number of workers {e4}. If tests only read server state, authenticating once in a setup project and sharing it is the approach the docs recommend, and much cheaper {e4}.
- **The `storageState` file contains sensitive cookies and headers** that could be used to impersonate the test account. Playwright recommends keeping it in `playwright/.auth` and adding that directory to `.gitignore` {e4}.
- **Retries still have value:** they produce a trace of the failed run and keep a rare infrastructure hiccup from blocking the whole team. When a test fails, Playwright discards the entire worker process along with the browser and starts a new one, so the retry runs in a clean environment {e1}. The cost is that you need a process for tracking the flaky count, otherwise retries become a rug to sweep things under; this is an experience-based observation {e9}.
- **Quarantining a flaky test** with `fixme` turns the main branch green again, but it needs an owner and a deadline, otherwise it becomes a graveyard of disabled tests; this is an experience-based observation {e9}.
## Follow-up questions
- **Does a retry run right away or at the end?** By default a retry runs as soon as possible, before the tests that have not run yet {e1}. Set `retryStrategy: 'deferred'` to run retries after the tests that have not run yet {e1}.
- **What does a browser context isolate, and what not?** Each test gets its own local storage, session storage and cookies, through a browser context that is like an incognito profile, fast and cheap to create {e3}. It does not isolate server data: tests that modify server state and run in parallel still need different accounts {e4}.
- **A test fails because the CI machine's clock or time zone differs from the dev machine?** Control time with `page.clock` instead of depending on real time, see question test-03 {e10}. Set `timezoneId` and `locale` in the `use` section of the config so Playwright emulates the same browser time zone and locale on every machine {e11}.
- **Logging in again in every test makes the suite slow?** Create a setup project and declare it as a dependency of every testing project; it always runs and authenticates before all tests, and the other projects use the saved state through `storageState` {e4}.
- **What if the flakiness comes from a slow third-party request?** Do not test what you do not control: intercept that request with `page.route` and return test data {e7}. Check the integration with that service separately with a contract test, see question test-04.
## 60-second model answer
Retrying is not fixing. Playwright categorizes a test that fails first and passes on retry as flaky {e1}, and without fail-on-flaky-tests the pipeline stays green {e6}. I count flaky results per test across many runs, turn on trace on-first-retry to get a trace of the failure {e2}, and reproduce with repeat-each across several workers. Here the trace showed unexpected data: the browser context isolates cookies and storage {e3}, but every test shared one account on the server. The Playwright docs say tests that modify server state in parallel must use different accounts, so I give each worker its own account by parallelIndex {e4} and create test data through the API. I verify with repeat-each, then turn on fail-on-flaky-tests for the main branch. The cost is infrastructure for creating test accounts. Multiple retries I reserve for crashes, using conditional retries {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://playwright.dev/docs/test-retries
  ghi-chu: "Playwright Retries: mặc định không retry; xếp loại passed, flaky (\"failed on the first run, but passed when retried\"), failed; test fail thì bỏ cả worker process cùng trình duyệt và khởi động worker mới; conditional retries với danh sách count và condition, ví dụ retry tới ba lần khi trình duyệt hoặc worker crash; retryStrategy mặc định immediate, có deferred; serial mode bỏ các test sau khi một test fail và retry cả nhóm."
- id: e2
  loai: nguon
  url: https://playwright.dev/docs/trace-viewer
  ghi-chu: "Trace viewer: nên ghi trace trên CI ở lần retry đầu bằng trace: 'on-first-retry' kèm retries: 1; 'on' \"not recommended as it's performance heavy\"; 'retain-on-failure' xóa trace của lượt thành công; mở bằng npx playwright show-trace hoặc trace.playwright.dev, nơi trace được nạp hoàn toàn trong trình duyệt và không gửi dữ liệu ra ngoài; snapshot Before, Action, After cho mỗi action."
- id: e3
  loai: nguon
  url: https://playwright.dev/docs/browser-contexts
  ghi-chu: "Isolation: mỗi test có local storage, session storage, cookie riêng nhờ BrowserContext tương đương hồ sơ ẩn danh, tạo nhanh và rẻ; Playwright tạo một context cho mỗi test."
- id: e4
  loai: nguon
  url: https://playwright.dev/docs/auth
  ghi-chu: "Authentication: test sửa state phía server và chạy song song thì phải dùng tài khoản khác nhau; mẫu một tài khoản mỗi worker ghi đè storageState và dùng testInfo.parallelIndex; setup project chạy và đăng nhập trước mọi test, là cách khuyên dùng cho test không có state server; khuyên đặt playwright/.auth vào .gitignore vì file chứa cookie và header nhạy cảm."
- id: e5
  loai: nguon
  url: https://playwright.dev/docs/test-parallel
  ghi-chu: "Parallelism: worker khởi động lại sau lỗi giữ cùng parallelIndex và có workerIndex mới; \"Using serial is not recommended. It is usually better to make your tests isolated, so they can be run independently.\""
- id: e6
  loai: nguon
  url: https://playwright.dev/docs/test-cli
  ghi-chu: "Command line: --fail-on-flaky-tests \"Fail if any test is flagged as flaky (default: false)\"; --repeat-each chạy mỗi test N lần."
- id: e7
  loai: nguon
  url: https://playwright.dev/docs/best-practices
  ghi-chu: "Best Practices: \"Only test what you control\", chặn dịch vụ bên thứ ba bằng page.route; khi làm việc với database thì \"make sure you control the data\"."
- id: e8
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e9
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách suy luận nguyên nhân flaky từ số worker, chi phí tạo dữ liệu qua UI, việc tăng retry làm lỗi thật dễ lọt, quy trình cách ly test flaky có chủ và hạn.
- id: e10
  loai: nguon
  url: https://playwright.dev/docs/clock
  ghi-chu: "Playwright Clock: page.clock cho phép điều khiển thời gian trong test (setFixedTime, install, fastForward, runFor)."
- id: e11
  loai: nguon
  url: https://playwright.dev/docs/emulation
  ghi-chu: "Emulation: đặt locale và timezoneId trong use của playwright.config để giả lập ngôn ngữ và múi giờ của trình duyệt."
:::
