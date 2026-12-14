---
id: test-08
mang: testing
tang: sau
tags: [coverage, mutation-testing, stryker, vitest, quality-metrics]
lien-quan: [test-01, test-10, test-09]
cap-nhat: 2026-12-14
---

:::vi
# Coverage đạt 92% mà lỗi tính giá vẫn lọt production: coverage đo gì, và mutation testing lấp chỗ nào
## Tình huống
Đề bài: ban lãnh đạo đặt chỉ tiêu coverage 90% cho cả repo frontend {e7}. Sáu tháng sau báo cáo Vitest ghi 92% dòng, nhưng số lỗi production ở module giá không giảm {e7}. Lỗi gần nhất: đơn đúng 500 000 đ không được miễn phí giao hàng, trong khi chính sách là "từ 500 000 đ".

Hàm liên quan và test của nó:

```ts
export function phiGiaoHang(tamTinh: number): number {
  if (tamTinh >= 500_000) return 0;
  return 30_000;
}

test('miễn phí khi đơn lớn', () => {
  expect(phiGiaoHang(800_000)).toBe(0);
});
test('tính phí khi đơn nhỏ', () => {
  expect(phiGiaoHang(100_000)).toBe(30_000);
});
```

Hai test này phủ toàn bộ dòng và nhánh của hàm, nhưng một lần sửa đã đổi `>=` thành `>` mà CI vẫn xanh. Một thành viên đề xuất nâng chỉ tiêu lên 95% {e7}.
## Câu hỏi
Coverage đo cái gì và không đo cái gì? Bạn chứng minh bộ test yếu thế nào, và thay chỉ tiêu coverage bằng gì?
## Sơ đồ
Coverage hỏi "dòng này có chạy không", [[Mutation testing]] hỏi "nếu dòng này sai đi một chút, test có đỏ không" {e4}:

```mermaid
flowchart TD
  SRC["tamTinh >= 500000"] --> MUT["Stryker sinh mutant: tamTinh > 500000"]
  MUT --> RUN["Chạy các test phủ dòng đó"]
  RUN --> Q{"Có test nào fail?"}
  Q -->|"Có"| K["Killed: test bắt được thay đổi"]
  Q -->|"Không"| S["Survived: thiếu test ở đúng 500000"]
  Q -->|"Chạy không dứt"| T["Timeout: vẫn tính là detected"]
  S --> ADD["Viết test cho giá trị biên"]
  ADD --> RUN
  COV["Coverage 100 phần trăm dòng và nhánh"] -. "vẫn có thể có mutant sống" .-> S
```

Cách tính điểm theo Stryker {e5}:

```mermaid
flowchart LR
  KILL["Killed"] --> DET["Detected"]
  TO["Timeout"] --> DET
  SUR["Survived"] --> UND["Undetected"]
  NOC["No coverage"] --> UND
  DET --> VAL["Valid"]
  UND --> VAL
  DET --> SCORE["Mutation score bằng detected chia valid nhân 100"]
  VAL --> SCORE
```
## Cách xử lý
**1. Đo.** Trước hết làm con số coverage trung thực: mặc định Vitest chỉ đưa vào báo cáo các file được import trong lúc test chạy, nên file không test nào chạm tới sẽ vắng mặt; đặt `coverage.include` để chúng hiện ra {e1}. Sau đó chạy Stryker với `@stryker-mutator/vitest-runner` trên vài module rủi ro cao (giá, quyền, định dạng tiền) {e6}. Stryker chèn lỗi nhỏ vào code (mutant), chạy test với từng mutant: test đỏ thì mutant bị diệt, test vẫn xanh thì mutant sống sót và đó là dấu hiệu thiếu test {e4} {e5}. Danh sách mutant sống sót là bằng chứng cụ thể thay cho cảm giác "test yếu".

**2. Khoanh vùng.** Với hàm trên, Stryker có toán tử đột biến biên đổi `a >= b` thành `a > b` {e8}. Không test nào chạy ở đúng 500 000 đ, nên mutant này sống sót dù dòng và nhánh đều đã phủ. Mutant sống sót tập trung ở so sánh biên và nhánh lỗi là mẫu hay gặp, đây là nhận định kinh nghiệm {e9}. Lục thêm các test không có assertion: tài liệu Stryker nhắc thẳng tới kiểu test không có assertion viết ra chỉ để tăng coverage {e4}.

**3. Sửa.**

- **Viết test cho đúng chỗ mutant sống**, ở đây là ba giá trị 499 999, 500 000, 500 001, rồi chạy lại để thấy mutant bị diệt {e8}.
- **Chặn test không có assertion.** Bật `expect.requireAssertions` trong config Vitest, tương đương gọi `expect.hasAssertions()` ở đầu mỗi test {e2}.
- **Bỏ chỉ tiêu toàn cục cứng.** Giữ ngưỡng vừa phải để chặn tụt dốc, dùng `coverage.thresholds.autoUpdate` để ngưỡng tự nâng khi coverage tăng {e3}. Đặt ngưỡng cao hơn cho glob của module rủi ro, vì `coverage.thresholds` nhận ngưỡng theo glob pattern {e3}. Cơ chế chỉ cho đi lên này là một [[Ratchet]].
- **Mutation testing theo lịch.** Chạy Stryker hằng đêm hoặc hằng tuần trên module rủi ro với `--incremental`, chế độ chỉ chạy lại phần code và test đã đổi mà vẫn cho báo cáo đầy đủ {e10}. Mutant sống sót thành ticket.

```ts
// vitest.config.ts
export default defineConfig({
  test: {
    expect: { requireAssertions: true },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      thresholds: {
        lines: 80, branches: 75, autoUpdate: true,
        'src/pricing/**': { lines: 95, branches: 95 },
      },
    },
  },
});
```

**4. Kiểm lại.** Theo dõi [[Mutation score]] của module giá qua vài sprint, và số lỗi production loại "sai biên" ở module đó. Coverage có thể giảm nhẹ sau khi xóa test rỗng, và điều đó chấp nhận được; đây là nhận định kinh nghiệm {e9}.
## Bẫy: cách sửa hiển nhiên mà sai
**Nâng chỉ tiêu coverage cao hơn nữa.** Coverage chỉ cho biết dòng đã chạy, không cho biết kết quả đã được kiểm, nên tài liệu Stryker nói nó không phản ánh hết hiệu quả của test {e4}. Đội bị đo bằng con số sẽ viết thêm test để tăng con số, đúng kiểu test không assertion mà tài liệu Stryker nhắc tới {e4}. Với `phiGiaoHang`, coverage đã phủ hết dòng và nhánh mà lỗi biên vẫn lọt.

**Chèn `/* v8 ignore */` để đạt ngưỡng.** Con số đẹp lên, rủi ro còn nguyên. Với TypeScript, esbuild xóa comment khi biên dịch nên phải thêm `@preserve`, và Vitest cảnh báo comment này có thể lọt vào bản build production {e1}.

**Đuổi theo mutation score tuyệt đối.** Có những [[Equivalent mutant]] mà đổi code không đổi hành vi, Stryker không có cách chắc chắn nào để tìm và bỏ qua chúng {e11}. Tài liệu Stryker khuyên đừng sợ việc không đạt 100% {e11}.
## Đánh đổi
- **Chi phí chạy.** Test được chạy lại cho từng mutant, nên mutation testing đắt hơn nhiều so với một lần chạy test {e4}. Vì vậy hợp để chạy theo lịch hoặc incremental, không phải cổng mỗi PR; đây là nhận định kinh nghiệm {e9}.
- **Test chậm hay flaky làm kết quả nhiễu.** Mutant gây vòng lặp vô hạn được tính là Timeout và vẫn là detected {e5}. Nhưng test flaky làm mutant "bị diệt" vì lý do không liên quan; làm test ổn định trước, đây là nhận định kinh nghiệm {e9}.
- **Khi nào không cần mutation testing.** Code giao diện mỏng, ít logic (bố cục, chữ) thì mutant chủ yếu là đổi chuỗi và màu, ít giá trị; nên tập trung vào module có logic nghiệp vụ, đây là nhận định kinh nghiệm {e9}.
- **Coverage vẫn có ích** để tìm vùng chưa có test, nhất là nhánh lỗi, và để chặn tụt dốc bằng ngưỡng tự nâng {e3}. Nó chỉ tệ khi thành KPI.
## Câu đào sâu
- **Mutation score tính thế nào, mutant "No coverage" có bị trừ điểm không?** Mutation score là detected chia valid nhân 100, với detected gồm killed và timeout, undetected gồm survived và no coverage, valid là detected cộng undetected {e5}. Mutant No coverage nằm trong undetected nên kéo điểm xuống. Stryker còn có điểm "dựa trên code được phủ" là detected chia covered, với covered là detected cộng survived {e5}.
- **Mutant Runtime error hay Compile error có tính vào điểm không?** Không, chúng là mutant không hợp lệ và không nằm trong mutation score {e5}.
- **`v8` hay `istanbul`?** `v8` là provider mặc định, không cần chèn mã trước khi chạy, và từ Vitest 3.2.0 dùng remap theo AST cho báo cáo giống hệt Istanbul {e1}. `istanbul` chèn mã đếm vào source nên chạy được trên mọi runtime JavaScript, đổi lại chậm hơn và tốn bộ nhớ hơn {e1}. Cần `istanbul` khi chạy trên môi trường không dùng V8 như Firefox hay Bun {e1}.
- **Ngưỡng âm nghĩa là gì?** Số dương là phần trăm tối thiểu, số âm là số mục chưa phủ tối đa, ví dụ `lines: -10` cho phép tối đa 10 dòng chưa phủ {e3}. Hợp cho file nhỏ nơi phần trăm dao động mạnh, đây là nhận định kinh nghiệm {e9}.
- **Lần chạy incremental tái dùng kết quả cũ khi nào?** Khi mutant đã bị diệt và test diệt nó còn đó, không đổi; hoặc mutant chưa bị diệt, không có test mới phủ nó và không test nào đổi {e10}. Stryker so khác biệt kiểu git giữa code hiện tại và bản trong file kết quả incremental {e10}.
## Trả lời mẫu 60 giây
Coverage chỉ cho biết dòng nào đã chạy khi test chạy, không cho biết kết quả có được kiểm hay không, nên tài liệu Stryker nói nó không phản ánh hết hiệu quả của test {e4}. Ở đây hàm phí giao hàng đã được phủ toàn bộ mà đổi lớn hơn hoặc bằng thành lớn hơn vẫn xanh. Tôi chứng minh bằng mutation testing: Stryker đổi code một chút rồi chạy test, mutant sống sót chỉ ra đúng chỗ test yếu, ở đây là thiếu test tại 500 nghìn {e5} {e8}. Tôi thay chỉ tiêu toàn cục bằng ngưỡng tự nâng để chặn tụt dốc, ngưỡng cao hơn cho module giá, bắt buộc test có assertion, và chạy Stryker incremental hằng đêm trên module rủi ro {e2} {e3} {e10}. Đánh đổi là mutation testing tốn thời gian chạy, và có mutant tương đương không bao giờ diệt được nên không đuổi theo 100% {e11}.
:::

:::en
# Coverage hits 92% yet pricing bugs still reach production: what coverage measures, and what gap mutation testing fills
## Scenario
The problem statement: leadership set a 90% coverage target for the whole frontend repo {e7}. Six months later the Vitest report shows 92% of lines, but the number of production bugs in the pricing module has not dropped {e7}. The latest bug: an order of exactly 500,000 VND did not get free shipping, while the policy says "from 500,000 VND".

The function involved and its tests:

```ts
export function shippingFee(subtotal: number): number {
  if (subtotal >= 500_000) return 0;
  return 30_000;
}

test('free for large orders', () => {
  expect(shippingFee(800_000)).toBe(0);
});
test('charges for small orders', () => {
  expect(shippingFee(100_000)).toBe(30_000);
});
```

These two tests cover every line and branch of the function, yet a change that turned `>=` into `>` kept CI green. A teammate proposes raising the target to 95% {e7}.
## Question
What does coverage measure and what does it not? How do you prove the test suite is weak, and what do you replace the coverage target with?
## Diagram
Coverage asks "did this line run", [[Mutation testing]] asks "if this line were slightly wrong, would a test fail" {e4}:

```mermaid
flowchart TD
  SRC["subtotal >= 500000"] --> MUT["Stryker creates a mutant: subtotal > 500000"]
  MUT --> RUN["Run the tests covering that line"]
  RUN --> Q{"Does any test fail?"}
  Q -->|"Yes"| K["Killed: tests caught the change"]
  Q -->|"No"| S["Survived: no test at exactly 500000"]
  Q -->|"Never finishes"| T["Timeout: still counted as detected"]
  S --> ADD["Write a boundary test"]
  ADD --> RUN
  COV["100 percent line and branch coverage"] -. "mutants can still survive" .-> S
```

How Stryker computes the score {e5}:

```mermaid
flowchart LR
  KILL["Killed"] --> DET["Detected"]
  TO["Timeout"] --> DET
  SUR["Survived"] --> UND["Undetected"]
  NOC["No coverage"] --> UND
  DET --> VAL["Valid"]
  UND --> VAL
  DET --> SCORE["Mutation score equals detected divided by valid times 100"]
  VAL --> SCORE
```
## How to approach it
**1. Measure.** First make the coverage number honest: by default Vitest only includes files imported during the test run, so files no test touches are missing; set `coverage.include` so they show up {e1}. Then run Stryker with `@stryker-mutator/vitest-runner` on a few high-risk modules (pricing, permissions, currency formatting) {e6}. Stryker inserts small bugs (mutants) into the code and runs the tests against each one: if a test fails the mutant is killed, if the tests still pass the mutant survived, which signals a missing test {e4} {e5}. The list of surviving mutants is concrete evidence instead of a feeling that "the tests are weak".

**2. Narrow it down.** For the function above, Stryker has a boundary mutator that turns `a >= b` into `a > b` {e8}. No test runs at exactly 500,000, so this mutant survives even though lines and branches are covered. Surviving mutants clustering around boundary comparisons and error branches is a common pattern, an experience-based observation {e9}. Also look for tests without assertions: the Stryker docs explicitly mention tests without an assertion written purely to increase coverage {e4}.

**3. Fix it.**

- **Write tests exactly where mutants survive**, here the three values 499,999, 500,000 and 500,001, then rerun to see the mutant killed {e8}.
- **Block tests without assertions.** Turn on `expect.requireAssertions` in the Vitest config, which is the same as calling `expect.hasAssertions()` at the start of every test {e2}.
- **Drop the hard global target.** Keep a moderate threshold to prevent decline, and use `coverage.thresholds.autoUpdate` so the thresholds rise as coverage improves {e3}. Set higher thresholds for the risky module's glob, because `coverage.thresholds` accepts thresholds per glob pattern {e3}. This up-only mechanism is a [[Ratchet]].
- **Scheduled mutation testing.** Run Stryker nightly or weekly on risky modules with `--incremental`, the mode that only reruns changed code and tests while still producing the full report {e10}. Surviving mutants become tickets.

```ts
// vitest.config.ts
export default defineConfig({
  test: {
    expect: { requireAssertions: true },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      thresholds: {
        lines: 80, branches: 75, autoUpdate: true,
        'src/pricing/**': { lines: 95, branches: 95 },
      },
    },
  },
});
```

**4. Verify.** Track the pricing module's [[Mutation score]] over a few sprints, and the number of "wrong boundary" production bugs in that module. Coverage may dip slightly after empty tests are deleted, and that is acceptable; this is an experience-based observation {e9}.
## Trap: the obvious fix that is wrong
**Raising the coverage target even higher.** Coverage only tells you a line ran, not that its result was checked, which is why the Stryker docs say it does not tell you everything about the effectiveness of your tests {e4}. A team measured by the number will write tests to raise the number, exactly the assertion-free tests the Stryker docs mention {e4}. For `shippingFee`, coverage already reached every line and branch and the boundary bug still got through.

**Adding `/* v8 ignore */` to reach the threshold.** The number looks better and the risk stays. With TypeScript, esbuild strips comments during compilation so you need `@preserve`, and Vitest warns that these hints may end up in the production build {e1}.

**Chasing a perfect mutation score.** Some [[Equivalent mutant]]s change the code without changing behaviour, and Stryker has no definitive way to find and ignore them {e11}. The Stryker docs say not to be scared of not reaching 100% {e11}.
## Trade-offs
- **Run cost.** Tests are run for each mutant, so mutation testing costs far more than a single test run {e4}. That makes it a fit for scheduled or incremental runs, not a per-PR gate; this is an experience-based observation {e9}.
- **Slow or flaky tests make results noisy.** A mutant that causes an infinite loop is counted as Timeout and still detected {e5}. But a flaky test "kills" mutants for unrelated reasons; stabilize tests first, an experience-based observation {e9}.
- **When mutation testing is not worth it.** Thin UI code with little logic (layout, copy) mostly yields string and colour mutants of little value; focus on modules with business logic, an experience-based observation {e9}.
- **Coverage is still useful** for finding untested areas, especially error branches, and for preventing decline with self-raising thresholds {e3}. It only goes bad when it becomes a KPI.
## Follow-up questions
- **How is the mutation score computed, and do "No coverage" mutants lower it?** The mutation score is detected divided by valid times 100, where detected is killed plus timeout, undetected is survived plus no coverage, and valid is detected plus undetected {e5}. No coverage mutants are undetected, so they pull the score down. Stryker also has a score "based on covered code", detected divided by covered, where covered is detected plus survived {e5}.
- **Do Runtime error or Compile error mutants count toward the score?** No, they are invalid mutants and are not represented in the mutation score {e5}.
- **`v8` or `istanbul`?** `v8` is the default provider, needs no pre-instrumentation, and since Vitest 3.2.0 uses AST-based remapping that produces coverage reports identical to Istanbul {e1}. `istanbul` adds instrumentation to the source so it works on any JavaScript runtime, at the cost of slower execution and higher memory use {e1}. You need `istanbul` on environments that don't use V8, such as Firefox or Bun {e1}.
- **What does a negative threshold mean?** A positive number is the minimum percentage, a negative number is the maximum number of uncovered items, for example `lines: -10` allows at most 10 uncovered lines {e3}. It suits small files where percentages swing a lot, an experience-based observation {e9}.
- **When does an incremental run reuse old results?** When a mutant was killed and the killing test still exists unchanged; or when a mutant was not killed, no new test covers it and no tests changed {e10}. Stryker does a git-like diff between the current code and the version stored in the incremental report file {e10}.
## 60-second model answer
Coverage only tells you which lines ran during the tests, not whether their results were checked, which is why the Stryker docs say it does not show how effective tests are {e4}. Here the shipping fee function was fully covered, yet changing greater-or-equal to greater-than stayed green. I prove the gap with mutation testing: Stryker changes the code slightly and reruns the tests, and surviving mutants point at weak spots, here the missing test at exactly five hundred thousand {e5} {e8}. I replace the global target with self-raising thresholds to stop decline, stricter thresholds for pricing, mandatory assertions in every test, and nightly incremental Stryker runs on risky modules {e2} {e3} {e10}. The trade-off is run time, and equivalent mutants can never be killed, so I don't chase a perfect score {e11}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://vitest.dev/guide/coverage
  ghi-chu: "Trang Coverage của Vitest nói mặc định dùng provider v8, từ v3.2.0 dùng remap theo AST cho báo cáo giống hệt Istanbul, không cần pre-instrumentation, không chạy trên môi trường không dùng V8 như Firefox hay Bun. Istanbul chèn instrumentation nên chạy mọi runtime nhưng chậm hơn và tốn bộ nhớ hơn. Mặc định chỉ hiện file được import trong lúc test, đặt coverage.include để file chưa phủ hiện ra. Với TypeScript qua esbuild cần @preserve trong ignore hint và hint có thể lọt vào bản build production."
- id: e2
  loai: nguon
  url: https://vitest.dev/config/expect
  ghi-chu: "Mục expect.requireAssertions (mặc định false) tương đương gọi expect.hasAssertions() ở đầu mỗi test, để không test nào pass một cách tình cờ."
- id: e3
  loai: nguon
  url: https://vitest.dev/config/coverage
  ghi-chu: "Mục coverage.thresholds: số dương là phần trăm tối thiểu, số âm là số mục chưa phủ tối đa (lines -10 là tối đa 10 dòng). Có lines, functions, branches, statements, perFile, autoUpdate (cập nhật ngưỡng khi coverage tốt hơn ngưỡng đã đặt) và ngưỡng theo glob pattern."
- id: e4
  loai: nguon
  url: https://stryker-mutator.io/docs/
  ghi-chu: "Trang giới thiệu Stryker nói mutant được chèn vào code, test chạy với từng mutant, test fail thì mutant bị diệt, pass thì sống sót. Mục But wait, what about code coverage nói code coverage không cho biết hết hiệu quả của test và hỏi lần cuối bạn thấy test không có assertion, viết chỉ để tăng coverage."
- id: e5
  loai: nguon
  url: https://stryker-mutator.io/docs/mutation-testing-elements/mutant-states-and-metrics/
  ghi-chu: "Trang Mutant states and metrics định nghĩa Killed, Survived, No coverage, Timeout (tính là detected), Runtime error và Compile error (không tính vào điểm), Ignored. Detected = killed + timeout, Undetected = survived + no coverage, Covered = detected + survived, Valid = detected + undetected, Mutation score = detected / valid * 100, score dựa trên code được phủ = detected / covered * 100."
- id: e6
  loai: nguon
  url: https://stryker-mutator.io/docs/stryker-js/vitest-runner/
  ghi-chu: "Trang Vitest Runner của StrykerJS: plugin @stryker-mutator/vitest-runner dùng vitest làm test runner trong Stryker, cài bằng npm i --save-dev @stryker-mutator/vitest-runner."
- id: e7
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e8
  loai: nguon
  url: https://stryker-mutator.io/docs/mutation-testing-elements/supported-mutators/
  ghi-chu: "Trang Supported mutators, nhóm Equality Operator, có GreaterThanEqualBoundary đổi a >= b thành a > b, và các toán tử biên, phủ định khác."
- id: e9
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về nơi mutant hay sống sót, khi nào mutation testing đáng chạy, ảnh hưởng của test flaky, và cách dùng ngưỡng âm. Chưa có repro hay số đo.
- id: e10
  loai: nguon
  url: https://stryker-mutator.io/docs/stryker-js/incremental/
  ghi-chu: "Trang Incremental nói chế độ --incremental theo dõi thay đổi của code và test, chỉ chạy mutation testing trên phần đổi mà vẫn cho báo cáo đầy đủ, lưu kết quả ở reports/stryker-incremental.json, tái dùng khi mutant đã bị diệt và test diệt nó không đổi, hoặc mutant chưa bị diệt và không có test mới phủ, không test nào đổi; so khác biệt kiểu git."
- id: e11
  loai: nguon
  url: https://stryker-mutator.io/docs/mutation-testing-elements/equivalent-mutants/
  ghi-chu: "Trang Equivalent mutants nói không có cách chắc chắn nào để Stryker tìm và bỏ qua mutant tương đương, cách duy nhất là tìm bằng tay, và khuyên đừng sợ không đạt 100% mutation score."
:::
