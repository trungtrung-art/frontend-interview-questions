---
id: test-01
mang: testing
tang: sau
tags: [test-strategy, test-pyramid, testing-trophy, e2e, unit-test]
lien-quan: [test-02, test-04, test-05, react-28]
cap-nhat: 2026-12-14
---

:::vi
# CI E2E chạy 40 phút, team rerun tới khi xanh mà production vẫn lọt lỗi tính giá: phân bổ lại test theo rủi ro
## Tình huống
Đề bài: một trang thương mại điện tử có khoảng 300 test E2E chạy trên CI mất 40 phút, và gần như không có unit test {e4}. Team đã quen bấm rerun cho tới khi pipeline xanh. Trong 3 tháng gần nhất, production lọt 4 lỗi tính sai tổng tiền khi khách dùng mã giảm giá {e4}. Logic tính giá nằm trong component giỏ hàng. Trưởng nhóm hỏi: "Ta nên theo [[Test pyramid]] hay [[Testing Trophy]]? Có nên viết thêm E2E cho mã giảm giá không?"
## Câu hỏi
Bạn chọn pyramid hay trophy, và cụ thể bạn sẽ dời test nào đi đâu để vừa giảm thời gian CI vừa chặn được lỗi tính giá?
## Sơ đồ
Đặt mỗi rủi ro vào tầng rẻ nhất bắt được nó:

```mermaid
flowchart TD
  R["Rủi ro: tính sai tổng tiền với mã giảm giá"] --> Q1{"Bắt được bằng kiểu hay lint?"}
  Q1 -->|"Có"| ST["Static: TypeScript, ESLint"]
  Q1 -->|"Không"| Q2{"Logic thuần, không cần DOM hay mạng?"}
  Q2 -->|"Có"| UN["Unit test dạng bảng, nhiều case biên"]
  Q2 -->|"Không"| Q3{"Nhiều module ghép lại, mạng mock được?"}
  Q3 -->|"Có"| IN["Integration hoặc component test"]
  Q3 -->|"Không"| E2["E2E, chỉ luồng xương sống"]
  E2 --> COST["Đổi lại: chậm, đắt, dễ flaky"]
```

Hình hiện tại và hình đích:

```mermaid
flowchart LR
  subgraph NOW["Hiện tại: cây kem"]
    A1["300 E2E"] --> A2["Vài integration"] --> A3["Gần như không có unit"]
  end
  subgraph TARGET["Đích"]
    B1["Static: tsc, ESLint"] --> B2["Unit cho logic giá"] --> B3["Integration dày cho form và giỏ"] --> B4["E2E mỏng: đăng nhập, giỏ, thanh toán"]
  end
  NOW -->|"đẩy test xuống thấp"| TARGET
```
## Cách xử lý
**1. Đo.** Liệt kê test theo tầng kèm thời gian chạy. Từ báo cáo Playwright, đếm số test bị xếp là flaky, tức fail lần đầu nhưng pass khi retry {e3}. Lấy danh sách lỗi production 3 tháng gần nhất và hỏi với từng lỗi: tầng nào lẽ ra bắt được, và test ở tầng đó có tồn tại không {e5}.

**2. Khoanh vùng.** Hình thường gặp trong đề bài này là cái bài "The Practical Test Pyramid" gọi là test ice-cream cone (cây kem): nhiều test UI mà ít unit, khó bảo trì và chạy quá lâu {e1}. E2E vốn nổi tiếng là flaky và hay fail vì những lý do không lường trước {e1}. Lỗi giá lọt được vì E2E chỉ thử một hai mã giảm giá, còn tổ hợp làm tròn, nhiều mã chồng nhau, mã hết hạn thì không ai thử; đây là nhận định kinh nghiệm cho đề bài này {e5}.

**3. Sửa.** Hai mô hình không mâu thuẫn. Bài trên trang Martin Fowler rút từ pyramid của Mike Cohn hai điều: viết test ở nhiều độ mịn khác nhau, và càng lên cao thì càng ít test {e1}. [[Testing Trophy]] của Kent C. Dodds thêm tầng Static, vì trong JavaScript việc kiểm tra tĩnh không có sẵn như ở các ngôn ngữ mà pyramid ra đời từ đó {e2}. Kent định nghĩa unit là một hàm, class hay object có logic, unit test chạy nó với phụ thuộc không có hoặc đã mock, còn integration test chạy nhiều unit cùng nhau {e2}. Vậy câu trả lời không phải "tôi theo trophy" mà là liệt kê rủi ro rồi đặt mỗi rủi ro vào tầng rẻ nhất bắt được nó {e5}.

- Tách logic giá ra hàm thuần và viết unit test dạng bảng cho các case biên. Bài của Fowler giải thích test tầng thấp giúp khoanh lỗi tốt hơn, tái hiện lỗi một cách cô lập, chạy nhanh hơn, và thành test hồi quy cho sau này {e1}.
- Chuyển các biến thể validation của form từ E2E xuống component test với mạng mock ở tầng request {e1}.
- Giữ E2E cho vài luồng xương sống: đăng nhập, thêm vào giỏ, thanh toán {e1}.
- Áp hai quy tắc chống trùng lặp của Fowler: test tầng cao bắt được lỗi mà không có test tầng thấp nào đỏ thì viết test tầng thấp, và đẩy test xuống thấp nhất có thể {e1}.

```ts
// Unit test dạng bảng: rẻ, nhanh, nhiều case biên
test.each([
  { items: [100_000], codes: [], want: 100_000 },
  { items: [100_000], codes: ['GIAM10'], want: 90_000 },
  { items: [99_999], codes: ['GIAM10'], want: 89_999 },
  { items: [100_000], codes: ['GIAM10', 'GIAM10'], want: 90_000 },
])('$items với $codes', ({ items, codes, want }) => {
  expect(totalWithDiscount(items, codes)).toBe(want);
});
```

**4. Kiểm lại.** Mỗi lỗi giá đã lọt phải có một unit test tái hiện, thấy đỏ trước khi sửa {e1}. Theo dõi ba con số qua vài sprint: thời gian CI, số test flaky trong báo cáo, và số lỗi production loại "tính giá" {e5}. Con số quan trọng nhất là con số cuối, vì mục tiêu của test là tự tin chứ không phải số test {e2}.
## Bẫy: cách sửa hiển nhiên mà sai
**Viết thêm E2E cho mã giảm giá.** Nghe hợp lý vì E2E "giống người dùng nhất", nhưng nó làm cây kem to thêm: CI chậm hơn, thêm test dễ flaky, và khi đỏ thì không chỉ ra lỗi nằm ở đâu {e1}. Tổ hợp mã giảm giá có hàng chục case, đi qua UI cho từng case là đắt nhất có thể {e1}.

**Đặt chỉ tiêu 70/20/10 rồi đếm test.** Pyramid và trophy là mô hình để nghĩ, không phải tỉ lệ để tuân thủ; tối ưu con số thay vì tối ưu tự tin là nhận định kinh nghiệm {e5}. Kent nói rõ thứ cần tối ưu là lợi tức đầu tư, trong đó lợi tức là tự tin và vốn là thời gian {e2}.

**Viết cùng một kiểm tra ở cả ba tầng.** Bài của Fowler nói mỗi test là thêm gánh nặng: viết, đọc và chạy đều tốn thời gian {e1}. Nếu tầng thấp đã kiểm đủ mọi điều kiện thì không cần giữ test tầng cao cho cùng điều đó {e1}.
## Đánh đổi
- **Unit test với mock dày** chạy nhanh nhưng có thể xanh hết trong khi app không chạy, vì các mảnh không khớp nhau; đây là nhận định kinh nghiệm {e5}. Integration test chạy nhiều unit cùng nhau, nên chỗ ghép giữa chúng được chạy thật {e2}.
- **Không bỏ hẳn E2E.** Component test không thấy lỗi routing, cấu hình build, cookie hay chỗ ghép với backend thật; đây là nhận định kinh nghiệm {e5}. E2E mỏng vẫn cần cho luồng tiền.
- **Tách logic ra hàm thuần tốn công refactor**, và refactor component cũ không có test cũng có rủi ro. Cái giá này đáng trả cho logic tiền, chưa chắc đáng cho một màn hình tĩnh {e5}.
- **Chi phí bảo trì là một phần chi phí của test.** Test vỡ mỗi lần refactor là test đắt dù chạy nhanh, vì test càng giống cách phần mềm được dùng thì càng cho nhiều tự tin {e2}.
## Câu đào sâu
- **Vậy unit test còn cần không, khi đã "mostly integration"?** Có, cho logic thuần nhiều nhánh như giá, ngày giờ, parser, nơi tổ hợp case quá nhiều để đi qua UI. Khẩu hiệu "Write tests. Not too many. Mostly integration." là cách Kent diễn lại một tweet của Guillermo Rauch, nói về trọng tâm, không cấm unit {e2}.
- **Mock bao nhiêu thì vẫn còn là integration?** Theo định nghĩa của Kent, unit test là test có phụ thuộc đã mock, integration là nhiều unit chạy cùng nhau {e2}. Mock ở biên hệ thống (mạng, thời gian) thì các unit của chính mình vẫn chạy thật; mock module của chính mình thì test trượt về phía unit. Ranh giới "biên hệ thống" là nhận định kinh nghiệm {e5}.
- **Lỗi chỉ tái hiện được với dữ liệu production thì viết test ở đâu?** Vẫn ở tầng thấp nhất tái hiện được: rút dữ liệu thành fixture tối thiểu, bỏ thông tin cá nhân, đưa vào unit test, đúng quy tắc viết test tầng thấp khi tầng cao bắt được lỗi {e1}.
- **Team cứ rerun tới khi xanh, xử lý ra sao?** Playwright xếp test fail lần đầu mà pass khi retry là flaky {e3}. Đếm số đó trong báo cáo thay vì chỉ nhìn màu cuối cùng; cách điều tra flaky nằm ở câu test-05.
- **Chỉ có E2E tái hiện được lỗi thì sao?** Hỏi vì sao tầng dưới không thấy. Thường là logic đang dính vào UI và cần tách ra, đúng lý do Fowler khuyên viết test tầng thấp khi tầng cao bắt được lỗi {e1}.
## Trả lời mẫu 60 giây
Pyramid và trophy là mô hình để nghĩ, không phải tỉ lệ. Cả hai cùng nói viết test ở nhiều độ mịn và càng lên cao càng ít test {e1}, trophy thêm tầng static cho JavaScript {e2}. Ở đây hình đang là cây kem: nhiều E2E, gần như không có unit, nên CI chậm và lỗi giá vẫn lọt {e1}. Tôi bắt đầu bằng đo: thời gian theo tầng, số test flaky trong báo cáo Playwright {e3}, và với mỗi lỗi production thì tầng nào lẽ ra bắt được. Sau đó tôi tách logic giá ra hàm thuần, viết unit test dạng bảng cho case biên, dời biến thể form xuống component test, giữ E2E cho đăng nhập, giỏ và thanh toán. Quy tắc là test tầng cao bắt lỗi mà tầng thấp không đỏ thì viết test tầng thấp {e1}. Cái giá là công tách logic. Tôi đo thành công bằng số lỗi giá lọt ra production, vì lợi tức của test là tự tin {e2}.
:::

:::en
# E2E on CI takes 40 minutes, the team reruns until green, and pricing bugs still reach production: rebalancing tests by risk
## Scenario
The setup: an e-commerce site has about 300 E2E tests that take 40 minutes on CI, and almost no unit tests {e4}. The team is used to hitting rerun until the pipeline is green. In the last 3 months, production let through 4 bugs where the total was wrong when a customer used a discount code {e4}. The pricing logic lives inside the cart component. The tech lead asks: "Should we follow the [[Test pyramid]] or the [[Testing Trophy]]? Should we add more E2E tests for discount codes?"
## Question
Which do you pick, pyramid or trophy, and concretely which tests would you move where to cut CI time and stop the pricing bugs?
## Diagram
Put each risk in the cheapest layer that can catch it:

```mermaid
flowchart TD
  R["Risk: wrong total with a discount code"] --> Q1{"Caught by types or lint?"}
  Q1 -->|"Yes"| ST["Static: TypeScript, ESLint"]
  Q1 -->|"No"| Q2{"Pure logic, no DOM or network?"}
  Q2 -->|"Yes"| UN["Table-driven unit test, many edge cases"]
  Q2 -->|"No"| Q3{"Several modules together, network mockable?"}
  Q3 -->|"Yes"| IN["Integration or component test"]
  Q3 -->|"No"| E2["E2E, backbone flows only"]
  E2 --> COST["The cost: slow, expensive, flaky"]
```

The current shape and the target shape:

```mermaid
flowchart LR
  subgraph NOW["Now: ice-cream cone"]
    A1["300 E2E"] --> A2["A few integration"] --> A3["Almost no unit"]
  end
  subgraph TARGET["Target"]
    B1["Static: tsc, ESLint"] --> B2["Unit for pricing logic"] --> B3["Thick integration for forms and cart"] --> B4["Thin E2E: login, cart, checkout"]
  end
  NOW -->|"push tests down"| TARGET
```
## How to approach it
**1. Measure.** List tests by layer with their run time. From the Playwright report, count the tests categorized as flaky, meaning they failed on the first run but passed when retried {e3}. Take the production bugs from the last 3 months and ask for each one: which layer should have caught it, and does a test at that layer exist {e5}.

**2. Narrow it down.** The shape you usually find in a setup like this is what "The Practical Test Pyramid" calls the test ice-cream cone: many UI tests and few unit tests, a nightmare to maintain and far too slow to run {e1}. E2E tests are notoriously flaky and often fail for unexpected and unforeseeable reasons {e1}. The pricing bugs got through because E2E only tries one or two codes, while the combinations of rounding, stacked codes and expired codes are never tried; this is an experience-based observation for this setup {e5}.

**3. Fix it.** The two models do not contradict each other. The article on Martin Fowler's site takes two things from Mike Cohn's pyramid: write tests with different granularity, and the more high-level you get the fewer tests you should have {e1}. Kent C. Dodds' [[Testing Trophy]] adds a Static layer, because in JavaScript static checking is not a given as it is in the languages the pyramid came from {e2}. Kent defines a unit as a single function, class or object that contains logic, a unit test runs it with no dependencies or with them mocked, and an integration test runs several units together {e2}. So the answer is not "I follow the trophy" but listing the risks and putting each one in the cheapest layer that catches it {e5}.

- Extract the pricing logic into a pure function and write table-driven unit tests for the edge cases. Fowler's article explains that lower-level tests narrow down errors better, replicate them in isolation, run faster, and serve as regression tests later {e1}.
- Move the form validation variants from E2E down to component tests with the network mocked at the request layer {e1}.
- Keep E2E for a few backbone flows: login, add to cart, checkout {e1}.
- Apply Fowler's two rules against duplication: if a higher-level test spots an error and no lower-level test fails, write a lower-level test, and push tests as far down the pyramid as you can {e1}.

```ts
// Table-driven unit test: cheap, fast, many edge cases
test.each([
  { items: [100_000], codes: [], want: 100_000 },
  { items: [100_000], codes: ['GIAM10'], want: 90_000 },
  { items: [99_999], codes: ['GIAM10'], want: 89_999 },
  { items: [100_000], codes: ['GIAM10', 'GIAM10'], want: 90_000 },
])('$items with $codes', ({ items, codes, want }) => {
  expect(totalWithDiscount(items, codes)).toBe(want);
});
```

**4. Verify.** Every pricing bug that got through must have a unit test that reproduces it and is seen failing before the fix {e1}. Track three numbers over a few sprints: CI time, the flaky count in the report, and the number of "pricing" production bugs {e5}. The last one matters most, because the goal of tests is confidence, not test count {e2}.
## Trap: the obvious fix that is wrong
**Adding E2E tests for discount codes.** It sounds reasonable because E2E is "closest to the user", but it makes the cone bigger: slower CI, more tests that tend to be flaky, and when one fails it does not point at where the bug is {e1}. Discount combinations run to dozens of cases, and going through the UI for each one is the most expensive option there is {e1}.

**Setting a 70/20/10 target and counting tests.** The pyramid and the trophy are models to think with, not ratios to comply with; optimizing the number instead of confidence is an experience-based observation {e5}. Kent says plainly that what you optimize is return on investment, where the return is confidence and the investment is time {e2}.

**Writing the same check at all three layers.** Fowler's article says every test is extra baggage: writing, reading and running it all take time {e1}. If a lower-level test already covers every condition, there is no need to keep a higher-level test for the same thing {e1}.
## Trade-offs
- **Unit tests with heavy mocking** run fast but can all be green while the app does not work, because the pieces do not fit; this is an experience-based observation {e5}. Integration tests run several units together, so the seams between them run for real {e2}.
- **Do not drop E2E entirely.** Component tests do not see routing errors, build configuration, cookies, or the seam with the real backend; this is an experience-based observation {e5}. A thin E2E layer is still needed for the money flow.
- **Extracting logic into pure functions costs refactoring effort**, and refactoring an old component without tests carries risk. That cost is worth it for money logic, not necessarily for a static screen {e5}.
- **Maintenance is part of a test's cost.** A test that breaks on every refactor is expensive even if it runs fast, because the more your tests resemble the way your software is used, the more confidence they give you {e2}.
## Follow-up questions
- **Are unit tests still needed when it is "mostly integration"?** Yes, for pure logic with many branches like pricing, dates and parsers, where the combinations are too many to drive through the UI. The slogan "Write tests. Not too many. Mostly integration." is Kent's take on a tweet by Guillermo Rauch, and it is about emphasis, not a ban on unit tests {e2}.
- **How much can you mock and still call it integration?** By Kent's definition, a unit test has its dependencies mocked, and integration means several units running together {e2}. Mock at the system boundary (network, time) and your own units still run for real; mock your own modules and the test slides toward a unit test. The "system boundary" line is an experience-based observation {e5}.
- **A bug only reproduces with production data: where do you write the test?** Still at the lowest layer that reproduces it: reduce the data to a minimal fixture, strip personal data, and put it in a unit test, following the rule of writing a lower-level test when a higher-level one catches a bug {e1}.
- **The team keeps rerunning until green: what do you do?** Playwright categorizes a test that fails on the first run but passes on retry as flaky {e3}. Count that number in the report instead of only looking at the final colour; how to investigate flakiness is covered in question test-05.
- **What if only E2E can reproduce the bug?** Ask why the lower layers cannot see it. Usually the logic is tangled with the UI and needs extracting, which is exactly why Fowler says to write a lower-level test when a higher-level one catches a bug {e1}.
## 60-second model answer
Pyramid and trophy are models, not ratios. Both say write tests at different granularity and fewer tests the higher you go {e1}, and the trophy adds a static layer {e2}. Here the shape is an ice-cream cone: lots of E2E, almost no unit tests, so CI is slow and pricing bugs still get through {e1}. I measure time per layer, the flaky count in the Playwright report {e3}, and which layer should have caught each production bug. Then I extract the pricing logic into a pure function with table-driven unit tests, move form variants down to component tests, and keep E2E for login, cart and checkout. If a higher-level test catches a bug and no lower-level test fails, I write the lower-level test {e1}. The cost is the extraction work. I judge success by pricing bugs reaching production, because the return on tests is confidence {e2}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://martinfowler.com/articles/practical-test-pyramid.html
  ghi-chu: "Bài The Practical Test Pyramid: từ pyramid của Mike Cohn rút ra \"Write tests with different granularity\" và \"The more high-level you get the fewer tests you should have\", cảnh báo \"test ice-cream cone that will be a nightmare to maintain\", nói E2E \"notoriously flaky\", mỗi test là \"additional baggage\", và hai quy tắc \"If a higher-level test spots an error and there's no lower-level test failing, you need to write a lower-level test\" và \"Push your tests as far down the test pyramid as you can\"; test tầng thấp giúp khoanh lỗi, tái hiện cô lập, chạy nhanh và làm test hồi quy."
- id: e2
  loai: nguon
  url: https://kentcdodds.com/blog/the-testing-trophy-and-testing-classifications
  ghi-chu: "Kent C. Dodds định nghĩa unit là \"a single function, class, or object that contains logic\", unit test có phụ thuộc không có hoặc đã mock, integration test chạy nhiều unit cùng nhau; thêm static vì trong JavaScript nó không có sẵn; khẩu hiệu \"Write tests. Not too many. Mostly integration.\" là cách diễn lại tweet của Guillermo Rauch; lợi tức là confidence, vốn là time; \"The more your tests resemble the way your software is used, the more confidence they can give you.\""
- id: e3
  loai: nguon
  url: https://playwright.dev/docs/test-retries
  ghi-chu: "Playwright xếp \"flaky\" là test \"failed on the first run, but passed when retried\"; mặc định không retry."
- id: e4
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e5
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách đo và phân bổ test theo rủi ro (đối chiếu lỗi production với tầng test, tỉ lệ cố định là phản mẫu, giới hạn của component test so với E2E, chi phí tách logic). Chưa có nguồn thống kê trực tiếp.
:::
