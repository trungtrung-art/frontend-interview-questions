---
id: test-04
mang: testing
tang: sau
tags: [msw, contract-test, pact, api-mocking, can-i-deploy]
lien-quan: [test-01, test-02, js-25]
cap-nhat: 2026-12-14
---

:::vi
# Backend đổi total từ số sang object, test frontend với MSW vẫn xanh mà staging trắng màn hình: mock mạng cần nguồn sự thật
## Tình huống
Đề bài: màn hình đơn hàng gọi `GET /api/orders/:id` và hiển thị `order.total.toFixed(0)`. Test component dùng MSW, handler viết tay từ một response chụp nửa năm trước: `{ id: 'o1', total: 120000 }`. Team backend đổi `total` thành `{ amount, currency }` để hỗ trợ nhiều loại tiền. Mọi test frontend vẫn xanh, nhưng lên staging thì màn hình đơn hàng trắng với lỗi `toFixed is not a function`.

Điều tra thêm, team còn thấy một test gọi tới `/api/promotions` mà không có handler nào, nhưng test vẫn xanh trên máy dev và thỉnh thoảng đỏ trên CI.
## Câu hỏi
Vì sao test với mock mạng xanh mà app vẫn vỡ? Bạn thiết kế lớp kiểm nào để mock không trôi khỏi API thật, và chặn được việc deploy một bên làm vỡ bên kia?
## Sơ đồ
Luồng [[Contract test]] kiểu consumer-driven với Pact:

```mermaid
sequenceDiagram
  participant FE as Test frontend
  participant PM as Pact mock provider
  participant BR as Pact Broker
  participant BE as Pipeline backend
  participant CD as Bước deploy
  FE->>PM: gửi request theo kỳ vọng đã khai báo
  PM-->>FE: so request, trả response mẫu
  FE->>BR: publish pact file kèm phiên bản consumer
  BE->>BE: phát lại từng request trên code thật, so với response tối thiểu
  BE->>BR: publish kết quả verify kèm phiên bản provider
  CD->>BR: can-i-deploy phiên bản X tới production
  BR-->>CD: exit 0 nếu có cặp đã verify thành công
```

Hai lớp, mỗi lớp trả lời một câu hỏi khác:

```mermaid
flowchart LR
  MSW["MSW: code thật chạy với response giả"] --> Q1["UI xử lý response thế nào?"]
  PACT["Pact: hợp đồng được cả hai bên kiểm"] --> Q2["Response giả có còn giống API thật?"]
  Q1 --> OK["Tự tin khi deploy"]
  Q2 --> OK
```
## Cách xử lý
**1. Đo.** Lỗi runtime `toFixed is not a function` trên staging, trong khi handler MSW vẫn trả `total: 120000`. Mock không có cơ chế nào biết API đã đổi; không ai sở hữu [[Source of truth]] về hình dạng response. Với request tới `/api/promotions`, xem log test: MSW mặc định xử lý request không có handler bằng cách in cảnh báo rồi cho request đi tiếp như bình thường {e4}. Test xanh hay đỏ tùy mạng thật lúc đó.

**2. Khoanh vùng.** Có hai lỗ hổng riêng:
- Handler chép tay trôi dần khỏi API thật. MSW chạy được code thật của client nhưng response là do bạn viết, nên nó chỉ đúng tới ngày API đổi; đây là nhận định kinh nghiệm {e9}.
- Request không có handler đi ra mạng thật. Tùy chọn `onUnhandledFrame` của `listen()` mặc định là `"warn"` {e4}.

**3. Sửa lỗ hổng thứ hai trước, vì rẻ.** Đặt `server.listen({ onUnhandledFrame: 'error' })`: MSW in lỗi và dừng request đó thay vì cho đi tiếp {e4}. Giữ đúng vòng đời ba bước mà tài liệu MSW mô tả: `server.listen()` trước mọi test, `server.resetHandlers()` giữa các test, `server.close()` sau cùng để khôi phục các module phát request gốc {e1}. `server.use()` chèn handler lên đầu danh sách, và handler đó tồn tại trên server tới khi runtime Node kết thúc {e2}. Vì vậy `resetHandlers()` trong `afterEach` là bắt buộc: nó gỡ mọi handler đã chèn bằng `server.use()` {e3}.

```ts
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

**4. Sửa lỗ hổng thứ nhất bằng contract test.** Pact định nghĩa contract testing là kiểm một điểm tích hợp bằng cách kiểm từng bên riêng rẽ, xem thông điệp nó gửi hay nhận có khớp một hiểu biết chung ghi trong "hợp đồng" không {e5}. Pact theo kiểu consumer-driven: hợp đồng sinh ra khi chạy test tự động của consumer {e5}.
- Test frontend mô tả request và phần response nó cần. Mock provider của Pact so request thật với request kỳ vọng và trả response kỳ vọng nếu khớp {e6}. Chạy xong, Pact sinh pact file mô tả từng tương tác {e6}.
- Pipeline backend gửi từng request trong pact file tới provider thật và so response thật với response tối thiểu trong test consumer {e6}. Verify đạt nếu response chứa ít nhất dữ liệu đã mô tả {e6}.
- Pact Broker lưu ma trận các cặp phiên bản consumer và provider đã được kiểm với nhau {e7}. Trước khi deploy, mỗi bên chạy `can-i-deploy`: exit code 0 là được, 1 là không {e7}.

Với đề bài này, backend đổi `total` thì bước verify phía provider đỏ ngay, vì response không còn chứa `total` dạng số như frontend đã mô tả {e6}.

**5. Kiểm lại.** Trên một nhánh, đổi kiểu `total` ở backend: pipeline provider phải đỏ ở bước verify, hoặc `can-i-deploy` phải chặn {e7}. Xóa một handler MSW: test phải đỏ chứ không âm thầm gọi ra mạng {e4}.
## Bẫy: cách sửa hiển nhiên mà sai
**Cập nhật handler MSW cho khớp response mới rồi thôi.** Lần này sửa được, nhưng không có gì ngăn lần sau trôi tiếp: handler vẫn là bản chép tay, và không bước nào trong pipeline so nó với API thật; đây là nhận định kinh nghiệm {e9}.

**Thêm E2E với backend thật để bắt.** E2E cần dựng cả hệ thống, chạy chậm, và khi đỏ thì không chỉ ra bên nào làm vỡ hợp đồng; đây là nhận định kinh nghiệm {e9}. Pact thì cho biết chính xác cặp phiên bản nào chưa được verify thành công {e7}.

**Viết hợp đồng khớp chính xác mọi giá trị.** Hợp đồng vỡ mỗi khi dữ liệu mẫu đổi. Pact có type matching cho chỗ bạn không quan tâm giá trị chính xác, chỉ cần giá trị có mặt và đúng kiểu {e8}. Khi đó phía provider chỉ kiểm kiểu của trường đó {e8}.

**Chỉ kiểm provider theo OpenAPI.** Kiểm provider khớp tài liệu OpenAPI giúp code và tài liệu khớp nhau, nhưng tự nó không bảo đảm consumer gọi provider đúng cách hay provider đáp ứng mọi kỳ vọng của consumer {e5}.
## Đánh đổi
- **Pact cần hạ tầng và quy trình giữa hai team:** Broker, bước verify trong pipeline backend, bước `can-i-deploy` ở cả hai bên {e7}. Với một app nhỏ do một team giữ cả frontend lẫn backend, chi phí này có thể lớn hơn lợi ích; đây là nhận định kinh nghiệm {e9}.
- **API công khai không biết consumer là ai** thì consumer-driven không áp dụng được. Lựa chọn thay thế là sinh kiểu TypeScript từ spec OpenAPI cho handler MSW dùng, và validate response ở biên lúc runtime; đây là nhận định kinh nghiệm {e9}.
- **Ưu điểm lớn của consumer-driven:** chỉ phần giao tiếp mà consumer thật sự dùng mới được kiểm, nên provider được đổi phần không ai dùng mà không vỡ test {e5}.
- **Pact không thay E2E.** Mỗi tương tác trong Pact được coi là độc lập và mỗi test chỉ kiểm một tương tác {e6}. Nó không kiểm luồng nghiệp vụ nhiều bước như đăng nhập rồi thanh toán.
## Câu đào sâu
- **Vì sao mock ở tầng request tốt hơn mock module API client?** Client thật, interceptor, phần parse JSON và xử lý lỗi vẫn chạy, và đổi thư viện HTTP không cần sửa test; đây là nhận định kinh nghiệm {e9}. Mock module bỏ qua đúng những phần đó, xem câu test-02.
- **Có request tới analytics hay font làm ồn khi đặt `"error"` thì sao?** `onUnhandledFrame` nhận một hàm tùy chỉnh để quyết định theo từng trường hợp, và hàm nhận các chiến lược có sẵn để tái dùng {e4}. Bỏ qua theo URL cho analytics, gọi chiến lược `error` cho phần còn lại.
- **Response cần trạng thái dữ liệu cụ thể, ví dụ đơn hàng đã tồn tại, thì Pact làm sao?** Dùng provider state: mô tả điều kiện tiên quyết phía provider cần có để sinh response kỳ vọng, ví dụ một user cụ thể đã tồn tại {e6}.
- **Frontend đã deploy phiên bản mới, backend muốn deploy sau: ai chặn ai?** Broker biết phiên bản nào đang ở môi trường nào nhờ bước ghi nhận deploy (`record-deployment`) {e7}. `can-i-deploy` của backend kiểm có kết quả verify thành công với mọi phiên bản ứng dụng liên quan đang ở môi trường đó không {e7}.
- **Một test `server.use()` trả lỗi 500, test kế tiếp nhận 500 luôn, vì sao?** Thiếu `resetHandlers()` trong `afterEach`, mà handler chèn bằng `server.use()` tồn tại trên server tới khi runtime kết thúc {e2} {e3}.
## Trả lời mẫu 60 giây
Mock mạng như MSW cho code thật chạy với response giả, nhưng response đó do tôi viết nên trôi dần khỏi API thật. Tôi sửa hai lỗ hổng. Lỗ rẻ trước: đặt onUnhandledFrame là error, vì mặc định MSW chỉ cảnh báo rồi cho request ra mạng thật {e4}, và resetHandlers sau mỗi test {e3}. Lỗ chính là không ai sở hữu hình dạng response. Trong cùng công ty tôi dùng Pact: test frontend sinh hợp đồng, backend phát lại từng request trên code thật trong pipeline {e6}, và cả hai bên chạy can-i-deploy trước khi deploy, exit code 1 là chặn {e7}. Tôi viết hợp đồng bằng type matching để không vỡ vì dữ liệu mẫu {e8}. Cái giá là Broker và quy trình giữa hai team. Với API công khai thì tôi sinh kiểu từ OpenAPI và validate ở biên, chấp nhận rằng kiểm provider theo spec không kiểm consumer gọi đúng hay chưa {e5}.
:::

:::en
# The backend changes total from a number to an object, frontend tests with MSW stay green and staging shows a blank screen: mocks need a source of truth
## Scenario
The setup: the order screen calls `GET /api/orders/:id` and shows `order.total.toFixed(0)`. Component tests use MSW, with a handler written by hand from a response captured six months ago: `{ id: 'o1', total: 120000 }`. The backend team changes `total` to `{ amount, currency }` to support multiple currencies. Every frontend test stays green, but on staging the order screen goes blank with `toFixed is not a function`.

Digging further, the team also finds a test that calls `/api/promotions` without any handler, yet it passes on developer machines and occasionally fails on CI.
## Question
Why do tests with a network mock pass while the app breaks? What layer of checks would you design so mocks do not drift from the real API, and so one side cannot deploy a change that breaks the other?
## Diagram
A consumer-driven [[Contract test]] flow with Pact:

```mermaid
sequenceDiagram
  participant FE as Frontend test
  participant PM as Pact mock provider
  participant BR as Pact Broker
  participant BE as Backend pipeline
  participant CD as Deploy step
  FE->>PM: send request matching the declared expectation
  PM-->>FE: compare request, return sample response
  FE->>BR: publish pact file with consumer version
  BE->>BE: replay each request on real code, compare with minimal response
  BE->>BR: publish verification result with provider version
  CD->>BR: can-i-deploy version X to production
  BR-->>CD: exit 0 if a verified pair exists
```

Two layers, each answering a different question:

```mermaid
flowchart LR
  MSW["MSW: real code runs against fake responses"] --> Q1["How does the UI handle the response?"]
  PACT["Pact: a contract both sides verify"] --> Q2["Does the fake response still match the real API?"]
  Q1 --> OK["Confidence to deploy"]
  Q2 --> OK
```
## How to approach it
**1. Measure.** The runtime error on staging is `toFixed is not a function`, while the MSW handler still returns `total: 120000`. The mock has no way of knowing the API changed; nobody owns the [[Source of truth]] for the response shape. For the request to `/api/promotions`, read the test log: by default MSW handles a request with no matching handler by printing a warning and performing it as-is {e4}. Whether the test passes depends on the real network at that moment.

**2. Narrow it down.** There are two separate gaps:
- Hand-written handlers drift away from the real API. MSW runs the real client code, but the response is whatever you wrote, so it is only right until the day the API changes; this is an experience-based observation {e9}.
- Requests without a handler go out to the real network. The `onUnhandledFrame` option of `listen()` defaults to `"warn"` {e4}.

**3. Close the second gap first, because it is cheap.** Set `server.listen({ onUnhandledFrame: 'error' })`: MSW prints an error and halts that request instead of letting it through {e4}. Keep the three-step lifecycle the MSW docs describe: `server.listen()` before all tests, `server.resetHandlers()` between tests, and `server.close()` at the end to restore the native request-issuing modules {e1}. `server.use()` prepends handlers, and those handlers persist on the server for as long as the Node runtime exists {e2}. So `resetHandlers()` in `afterEach` is mandatory: it removes every handler prepended with `server.use()` {e3}.

```ts
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

**4. Close the first gap with contract tests.** Pact defines contract testing as testing an integration point by checking each application in isolation to ensure the messages it sends or receives conform to a shared understanding documented in a "contract" {e5}. Pact is consumer-driven: the contract is generated while the consumer's automated tests run {e5}.
- The frontend test describes the request and the part of the response it needs. Pact's mock provider compares the actual request with the expected one and returns the expected response if they match {e6}. Afterwards Pact generates a pact file describing each interaction {e6}.
- The backend pipeline sends each request in the pact file to the real provider and compares the actual response with the minimal expected response from the consumer test {e6}. Verification passes if the response contains at least the data described {e6}.
- The Pact Broker keeps a matrix of which consumer and provider versions have been tested against each other {e7}. Before deploying, each side runs `can-i-deploy`: exit code 0 means yes, 1 means no {e7}.

In this setup, when the backend changes `total`, provider verification fails immediately, because the response no longer contains `total` as a number the way the frontend described it {e6}.

**5. Verify.** On a branch, change the type of `total` in the backend: the provider pipeline must fail at the verify step, or `can-i-deploy` must block {e7}. Remove an MSW handler: the test must fail instead of silently calling the network {e4}.
## Trap: the obvious fix that is wrong
**Updating the MSW handler to match the new response and stopping there.** It fixes this instance, but nothing stops the next drift: the handler is still a hand-written copy, and no step in the pipeline compares it with the real API; this is an experience-based observation {e9}.

**Adding E2E against the real backend to catch it.** E2E needs the whole system running, is slow, and when it fails it does not tell you which side broke the contract; this is an experience-based observation {e9}. Pact tells you exactly which version pair has not been verified successfully {e7}.

**Writing contracts that match every value exactly.** The contract breaks every time sample data changes. Pact has type matching for places where you do not care about the exact value, only that a value is present and of the expected type {e8}. The provider side then only checks the type of that field {e8}.

**Only checking the provider against OpenAPI.** Checking that the provider matches its OpenAPI document keeps code and documentation in sync, but on its own it does not assure that consumers call the provider correctly or that the provider meets all its consumers' expectations {e5}.
## Trade-offs
- **Pact needs infrastructure and a process between two teams:** a Broker, a verify step in the backend pipeline, and a `can-i-deploy` step on both sides {e7}. For a small app where one team owns both frontend and backend, the cost may outweigh the benefit; this is an experience-based observation {e9}.
- **A public API with unknown consumers** cannot use the consumer-driven approach. The alternative is to generate TypeScript types from the OpenAPI spec for the MSW handlers and validate responses at the boundary at runtime; this is an experience-based observation {e9}.
- **The big upside of consumer-driven:** only the parts of the communication that consumers actually use get tested, so provider behaviour no one uses is free to change without breaking tests {e5}.
- **Pact does not replace E2E.** Each interaction in Pact is considered independent and each test only tests one interaction {e6}. It does not check multi-step business flows such as logging in and then paying.
## Follow-up questions
- **Why is mocking at the request layer better than mocking the API client module?** The real client, interceptors, JSON parsing and error handling still run, and switching HTTP libraries does not require changing tests; this is an experience-based observation {e9}. Mocking the module skips exactly those parts, see question test-02.
- **What if requests to analytics or fonts make noise once you set `"error"`?** `onUnhandledFrame` accepts a custom function that decides case by case, and the function receives the predefined strategies to reuse {e4}. Skip analytics by URL and call the `error` strategy for everything else.
- **What if a response needs specific data, such as an existing order?** Use provider states: they describe the preconditions on the provider needed to generate the expected response, for example the existence of specific user data {e6}.
- **The frontend has deployed a new version and the backend wants to deploy later: who blocks whom?** The Broker knows which version is in which environment through the deployment recording step (`record-deployment`) {e7}. The backend's `can-i-deploy` checks for a successful verification result against every integrated application version already in that environment {e7}.
- **One test's `server.use()` returns a 500, and the next test gets a 500 too: why?** `resetHandlers()` is missing from `afterEach`, and handlers prepended with `server.use()` persist on the server until the runtime exits {e2} {e3}.
## 60-second model answer
MSW runs real code against fake responses that I write, so they drift from the real API. First the cheap gap: set onUnhandledFrame to error, because by default MSW only warns and lets the request go to the real network {e4}, and reset handlers after each test {e3}. The main gap is that nobody owns the response shape. Within one company I use Pact: frontend tests generate the contract, the backend replays each request against real code in its pipeline {e6}, and both sides run can-i-deploy before deploying, where exit code 1 blocks {e7}. I write contracts with type matching so they don't break on sample data {e8}. The cost is a Broker and a process between two teams. For a public API I generate types from OpenAPI and validate at the boundary, accepting that checking the provider against a spec does not check how consumers call it {e5}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://mswjs.io/docs/integrations/node
  ghi-chu: "MSW với Node: ba bước tích hợp với test runner, server.listen() trước mọi test, server.resetHandlers() giữa các test, server.close() để \"Restore native request-issuing modules after all tests run\"."
- id: e2
  loai: nguon
  url: https://mswjs.io/docs/api/setup-server/use
  ghi-chu: "server.use: \"Prepend handlers to the current server instance.\" và \"The prepended handlers persist on the server instance as long as the current Node.js runtime exists.\""
- id: e3
  loai: nguon
  url: https://mswjs.io/docs/api/setup-server/reset-handlers
  ghi-chu: "server.resetHandlers() gọi không tham số thì gỡ mọi runtime handler đã chèn bằng server.use()."
- id: e4
  loai: nguon
  url: https://mswjs.io/docs/api/setup-server/listen
  ghi-chu: "listen(): tùy chọn onUnhandledFrame mặc định \"warn\" (in cảnh báo rồi thực hiện frame như bình thường), \"error\" in lỗi và dừng frame, \"bypass\" không in gì; có thể truyền hàm tùy chỉnh nhận frame và các chiến lược có sẵn."
- id: e5
  loai: nguon
  url: https://docs.pact.io/
  ghi-chu: "Pact Introduction: định nghĩa contract testing là kiểm từng ứng dụng riêng rẽ xem thông điệp có khớp hiểu biết chung ghi trong contract; Pact là consumer-driven, hợp đồng sinh khi chạy test consumer, chỉ phần consumer dùng mới được kiểm nên provider đổi phần không ai dùng mà không vỡ test; kiểm provider theo OpenAPI tự nó không bảo đảm consumer gọi đúng cách."
- id: e6
  loai: nguon
  url: https://docs.pact.io/getting_started/how_pact_works
  ghi-chu: "How Pact works: mock provider so request thật với kỳ vọng và trả response kỳ vọng; mỗi tương tác độc lập, mỗi test kiểm một tương tác, có provider states; sinh pact file; provider verification gửi từng request tới provider và so với response tối thiểu, đạt nếu response chứa ít nhất dữ liệu đã mô tả."
- id: e7
  loai: nguon
  url: https://docs.pact.io/pact_broker/can_i_deploy
  ghi-chu: "Can I Deploy: Pact Matrix là bảng các phiên bản consumer và provider đã được kiểm với nhau, record-deployment ghi phiên bản ở môi trường, can-i-deploy kiểm có kết quả verify thành công với mọi phiên bản đang ở môi trường đó; \"exit code 0 means yes\", \"exit code 1 means no\"."
- id: e8
  loai: nguon
  url: https://docs.pact.io/getting_started/matching
  ghi-chu: "Pact Matching: type matching dùng khi không quan tâm giá trị chính xác, chỉ cần giá trị có mặt và đúng kiểu; khi pact:verify chạy ở provider thì chỉ kiểm kiểu."
- id: e9
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về handler MSW chép tay trôi khỏi API thật, giới hạn của E2E khi chẩn đoán vỡ hợp đồng, chi phí Pact với team nhỏ, phương án sinh kiểu từ OpenAPI cho API công khai, và lợi ích mock ở tầng request.
:::
