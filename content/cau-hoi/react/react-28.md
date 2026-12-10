---
id: react-28
mang: react
tang: sau
tags: [react, testing, testing-library, act, msw]
lien-quan: [react-29]
cap-nhat: 2026-12-08
---

:::vi
# Refactor không đổi hành vi mà hàng chục test vỡ, test khác in cảnh báo act: viết lại test theo cách người dùng thấy
## Tình huống
Giả sử một ô tìm người dùng có `<label>` "Tên người dùng", nút "Tìm" và danh sách kết quả. Component dùng một custom hook `useUsers` gọi `fetch` trong effect. Một đồng nghiệp refactor: bỏ hook, gọi `fetch` trong handler submit, gom state vào `useReducer`, đổi tên class CSS. Người dùng thấy y hệt trước.

Đề bài cho thêm: sau lần refactor đó, khoảng 40 test component chuyển đỏ {e19}. Các test này mock module `useUsers` rồi đếm phần tử theo class `.user-item`. Một nhóm test khác vẫn xanh nhưng in đầy log "An update to UserSearch inside a test was not wrapped in act(...)".
## Câu hỏi
Vì sao refactor không đổi hành vi lại làm vỡ test, act dùng để làm gì và vì sao React Testing Library đã bọc sẵn, cảnh báo act thật ra đang báo điều gì, và bạn viết lại bộ test thế nào để nó đứng vững qua refactor mà vẫn bắt được lỗi thật?
## Sơ đồ
Test bám vào đâu thì vỡ khi chỗ đó đổi:

```mermaid
flowchart LR
  subgraph IMPL["Chi tiết cài đặt: đổi khi refactor"]
    H["Hook useUsers"]
    C["Class .user-item"]
    S["State nội bộ"]
  end
  subgraph BEHAV["Hợp đồng với người dùng: giữ nguyên"]
    L["Label 'Tên người dùng'"]
    R["Role button, list, listitem"]
    N["Request GET /api/users?q="]
  end
  T1["Test mock hook, đếm class"] --> H
  T1 --> C
  T2["Test theo role, label, chặn ở tầng request"] --> L
  T2 --> R
  T2 --> N
```

Cảnh báo act xuất hiện khi state đổi lúc test không còn chờ:

```mermaid
sequenceDiagram
  participant T as Test
  participant C as Component
  participant N as Mạng giả
  T->>C: user.click nút Tìm
  C->>N: fetch /api/users?q=an
  T->>T: kiểm "Đang tải…" rồi kết thúc
  N-->>C: trả JSON
  C->>C: setState ngoài act
  Note over C: React in "not wrapped in act"
```
## Cách xử lý
**1. Đo.** Chạy lại bộ test trên nhánh refactor và phân loại từng test đỏ: test vỡ vì hành vi đổi, hay vì bám vào thứ người dùng không thấy. Cách phân loại có hệ thống: chạy cùng bộ test trên commit ngay trước refactor rồi trên nhánh refactor, lấy các test xanh ở lần đầu mà đỏ ở lần sau. Với mỗi test đó, xem nó mock hay truy vấn thứ gì. Testing Library liệt kê các [[Implementation detail]] nên tránh: state nội bộ, method nội bộ, lifecycle và component con {e3}. Với log act, ghi lại test nào in cảnh báo và component nào được nêu tên. Cách gom có hệ thống là gọi `failOnConsole()` của `vitest-fail-on-console` trong một file ở `setupFiles`: công cụ này làm đỏ từng test có log ra console {e22}. Khi đó mọi test in cảnh báo act đều nằm trong danh sách test đỏ mà runner in ra {e22}. React chỉ in cảnh báo này khi `IS_REACT_ACT_ENVIRONMENT` bật và cập nhật xảy ra lúc không có act nào đang chạy {e14} {e21}.

**2. Khoanh vùng.** Test bám chi tiết cài đặt hỏng theo hai kiểu: vỡ khi refactor dù phần mềm vẫn chạy ([[False negative]]) và không vỡ khi phần mềm hỏng ([[False positive]]) {e12}. Repro cho thấy cả hai: test mock hook và đếm `.user-item` đạt ở bản gốc, vỡ ở bản refactor không đổi hành vi, và vẫn đạt ở bản có lỗi gửi `?name=` thay vì `?q=` {e18}. Với cảnh báo act, tìm cập nhật nào xảy ra sau lúc test đã thôi chờ. Repro dừng test ở "Đang tải…" rồi mới cho `fetch` trả về, và React in "An update to UserSearch inside a test was not wrapped in act(...)" {e18}.

**3. Sửa.** Testing Library đặt nguyên tắc: test càng giống cách phần mềm được dùng thì càng cho nhiều tin cậy {e2}.

- Truy vấn như người dùng tìm: `getByRole` với tùy chọn `name` là lựa chọn ưu tiên cho hầu hết mọi thứ, `getByLabelText` cho trường form {e4}. `name` lọc theo [[Accessible name]] của phần tử {e4}. Testing Library không khuyên dùng `querySelector` theo class hay id vì người dùng không thấy chúng {e4}.
- Mô phỏng tương tác bằng user-event: `fireEvent` chỉ phát sự kiện DOM, còn user-event mô phỏng cả tương tác, có thể phát nhiều sự kiện và kiểm thêm trên đường đi {e8}. Gọi `userEvent.setup()` trước khi render {e8}.
- Chặn ở tầng request thay vì mock hook. Mock Service Worker chặn request và chạy với mọi request client, từ `fetch` gốc tới Axios, React Query hay Apollo {e11}. Hook đổi tên hay bị gỡ thì test vẫn đứng, vì request đi ra vẫn là request đó. Trong repro, test theo role, label với stub ở tầng request đạt ở cả bản gốc lẫn bản refactor, và bắt được lỗi gửi sai tham số {e18}.
- Chờ trạng thái cuối mà người dùng thấy, không dừng ở trạng thái trung gian. `findBy…` là `getBy…` kết hợp `waitFor` {e7}. Trong repro, cùng luồng đó nhưng `await screen.findAllByRole('listitem')` thì không còn cảnh báo act {e18}.

**Act để làm gì.** Act đảm bảo mọi cập nhật liên quan tới một "đơn vị" tương tác (render, sự kiện, tải dữ liệu) đã được xử lý và áp vào DOM trước khi bạn kiểm {e1}. Cập nhật trong `actFn` được đưa vào một hàng đợi act nội bộ rồi được flush cùng lúc {e1}. react.dev khuyên dùng `await act(async () => …)` và sẽ bỏ dạng đồng bộ trong tương lai {e1}. Dùng act phải bật `global.IS_REACT_ACT_ENVIRONMENT=true` {e1}.

**Vì sao RTL đã bọc sẵn.** `render` và `fireEvent` của RTL mặc định đã bọc trong act {e5}. Trong mã nguồn, RTL cấu hình `eventWrapper` của DOM Testing Library để gọi act {e6}. Trong repro, bấm bằng `dispatchEvent` thô sinh 1 cảnh báo act và DOM chưa đổi ngay sau đó, còn `fireEvent.click` của RTL sinh 0 cảnh báo và DOM đã cập nhật {e18}. Trong lúc `waitFor` chạy, `asyncWrapper` của RTL tạm tắt `IS_REACT_ACT_ENVIRONMENT` {e6}. `IS_REACT_ACT_ENVIRONMENT` cũng được RTL đặt sẵn {e1}, cụ thể là trong `beforeAll` khi test runner có `beforeAll` và `afterAll` toàn cục {e17}.

**4. Kiểm lại.** Chạy bộ test mới trên cả nhánh trước và sau refactor: phải xanh ở cả hai. Rồi cố ý làm hỏng một hành vi (gửi sai tham số query) để chắc test đỏ, như cách repro kiểm bản `v3` {e18}. Coi log act là lỗi: cảnh báo act thường báo có điều không mong đợi đang xảy ra trong test, không phải thứ để tắt {e13}. Vitest không làm đỏ test khi có `console.error` {e22}, nên giữ `failOnConsole()` trong setup file trên CI để test nào log cảnh báo act cũng bị đỏ {e22}.
## Bẫy: cách sửa hiển nhiên mà sai
Cách thứ nhất là sửa test cho khớp code mới: đổi mock sang hook mới, đổi selector sang class mới. Test xanh lại, nhưng vẫn bám vào [[Implementation detail]], nên lần refactor sau lại vỡ và lỗi thật bị mock che vẫn lọt {e12}. Repro cho thấy test mock hook vẫn đạt khi hook gửi sai tham số {e18}. Việc đây là phản xạ đầu tiên của nhiều người là nhận định kinh nghiệm {e20}.

Cách thứ hai là dập cảnh báo act: bọc thêm `act(() => …)` quanh `render` hay `fireEvent`, hoặc chặn `console.error`. Bọc thêm là vô ích vì `render` và `fireEvent` đã nằm trong act sẵn {e5}. Bài viết về các lỗi hay gặp với React Testing Library của Kent C. Dodds mô tả đúng lỗi này: người ta bọc act vì thấy cảnh báo và cố mọi cách cho nó biến mất {e13}. Chặn log thì giấu đúng cái cảnh báo đang báo: test đã kết thúc trước khi giao diện tới trạng thái cuối {e18}.
## Đánh đổi
- **Test theo hành vi chậm và rộng hơn.** `getByRole` là truy vấn nên dùng nhất, nhưng phép tính của nó tốn kém trên cây DOM lớn {e15}. Có thể đặt `hidden: true` để bỏ bước kiểm khả năng hiển thị, hoặc dùng `getByLabelText`, `getByText` nhanh hơn nhưng kém chắc hơn {e15}.
- **`data-testid` vẫn có chỗ.** Testing Library chỉ khuyên dùng khi không khớp được theo role hay text, hoặc khi text động {e4}.
- **Chặn ở tầng request cần thêm hạ tầng.** Phải giữ handler cho từng endpoint. Đổi lại, trong trình duyệt MSW chặn request ở tầng mạng bằng Service Worker thay vì vá `fetch` của ứng dụng, còn trong Node nó dùng class extension thay vì vá module {e11}. Cùng một bộ handler chạy được với mọi request client {e11}. Stub `globalThis.fetch` như repro là cách rút gọn, nó vẫn là vá `fetch` {e18}.
- **jsdom không làm layout.** jsdom không tính layout, tức vị trí các phần tử được bố trí theo CSS {e16}. Hành vi phụ thuộc kích thước, cuộn hay vị trí phải kiểm trên trình duyệt thật.
- **Mock hook vẫn hợp lý** khi hook bọc một SDK bên thứ ba không đi qua mạng, nơi không có tầng request để chặn. Đây là nhận định kinh nghiệm {e20}.
## Câu đào sâu
1. **Vì sao `findBy…` không gây cảnh báo dù state đổi trong lúc chờ?** `findBy…` là `getBy…` cộng `waitFor` {e7}. RTL cấu hình `asyncWrapper` để tắt `IS_REACT_ACT_ENVIRONMENT` trong lúc chờ rồi trả lại sau đó {e6}. React chỉ in cảnh báo khi biến này bật {e14} {e21}. Repro B4 ra 0 cảnh báo {e18}.
2. **Dùng Vitest mà không bật `globals` thì sao?** RTL chỉ tự đăng ký cleanup khi có `afterEach` (hoặc `teardown`) toàn cục, và chỉ đặt `IS_REACT_ACT_ENVIRONMENT` khi có `beforeAll`, `afterAll` toàn cục {e17}. Tài liệu RTL hướng dẫn bật `globals` trong cấu hình Vitest, hoặc tự gọi `cleanup` trong `afterEach` {e10}. Không có `afterEach` toàn cục thì phải tự gọi `cleanup()` sau mỗi test {e9}.
3. **Khi nào cần tự gọi act?** Khi cập nhật đến từ nơi RTL không bọc, ví dụ bạn tự `dispatchEvent` như repro B2, nơi việc đó sinh cảnh báo act {e18}. React cảnh báo mọi cập nhật xảy ra khi không có act nào đang chạy trong môi trường act {e14}. react.dev khuyên dạng `await act(async () => …)` {e1}.
4. **Log act không làm test đỏ, nên vài tuần sau lại đầy log. Làm sao để CI chặn nó?** Vitest không làm đỏ test khi có `console.error` {e22}. Gọi `failOnConsole()` của `vitest-fail-on-console` trong một file ở `setupFiles` để làm đỏ từng test có log ra console {e22}. Test cố ý sinh `console.error` thì spy `console.error` rồi assert đúng lời gọi đó {e22}. Tùy chọn `allowMessage` trả về `true` cho thông điệp được phép in mà không làm đỏ test {e22}. Đừng dùng nó để cho qua chuỗi "not wrapped in act", vì cảnh báo act thường báo điều không mong đợi đang xảy ra trong test {e13}.
5. **Ô tìm kiếm thêm debounce, team dùng fake timers, và `user.type` bị treo. Xử lý thế nào mà không quay lại bọc act thủ công?** user-event chèn độ trễ giữa một số thao tác liên tiếp, nên khi dùng fake timers phải truyền hàm tiến thời gian của test runner vào tùy chọn `advanceTimers`, ví dụ `userEvent.setup({advanceTimers: jest.advanceTimersByTime})` {e23}. Tài liệu user-event không khuyên đặt `delay: null` để tránh timeout khi dùng fake timers, vì có thể gây hành vi không mong đợi {e23}.
## Trả lời mẫu 60 giây
Test vỡ vì chúng bám vào chi tiết cài đặt: mock đúng tên hook và đếm theo class, nên refactor không đổi hành vi cũng làm chúng đỏ, còn lỗi thật bị mock che thì lọt {e12}. Tôi viết lại chúng theo cách người dùng thấy: tìm bằng role và label {e4}, tương tác bằng user-event {e8}, chặn ở tầng request bằng MSW thay vì mock hook {e11}. Act đảm bảo mọi cập nhật đã áp vào DOM trước khi kiểm {e1}. `render` và `fireEvent` của RTL đã bọc act sẵn {e5}, nên cảnh báo act nghĩa là state đổi sau khi test thôi chờ, ví dụ fetch trả về sau lúc test kết thúc {e18}. Cách sửa là `await findBy…` trạng thái cuối, không phải bọc thêm act hay tắt log {e13}. Đánh đổi: `getByRole` chậm hơn trên cây DOM lớn {e15}, và jsdom không làm layout nên phần đó cần trình duyệt thật {e16}.
:::

:::en
# A behaviour-preserving refactor breaks dozens of tests, others print act warnings: rewriting tests around what the user sees
## Scenario
Suppose a user search box has a `<label>` "User name", a "Search" button and a result list. The component uses a custom hook `useUsers` that calls `fetch` in an effect. A colleague refactors it: drops the hook, calls `fetch` in the submit handler, moves state into `useReducer`, and renames the CSS classes. Users see exactly the same thing.

The brief adds: after that refactor, about 40 component tests go red {e19}. These tests mock the `useUsers` module and count elements by the `.user-item` class. Another group of tests stays green but floods the log with "An update to UserSearch inside a test was not wrapped in act(...)".
## Question
Why does a behaviour-preserving refactor break tests, what is act for and why does React Testing Library already wrap it, what is the act warning actually telling you, and how do you rewrite the suite so it survives refactors and still catches real bugs?
## Diagram
A test breaks when whatever it holds on to changes:

```mermaid
flowchart LR
  subgraph IMPL["Implementation details: change in a refactor"]
    H["useUsers hook"]
    C[".user-item class"]
    S["Internal state"]
  end
  subgraph BEHAV["Contract with the user: unchanged"]
    L["Label 'User name'"]
    R["Roles button, list, listitem"]
    N["Request GET /api/users?q="]
  end
  T1["Test that mocks the hook and counts classes"] --> H
  T1 --> C
  T2["Test by role and label, intercepting at the request layer"] --> L
  T2 --> R
  T2 --> N
```

The act warning appears when state changes after the test has stopped waiting:

```mermaid
sequenceDiagram
  participant T as Test
  participant C as Component
  participant N as Fake network
  T->>C: user.click on Search
  C->>N: fetch /api/users?q=an
  T->>T: checks "Loading…" and ends
  N-->>C: returns JSON
  C->>C: setState outside act
  Note over C: React prints "not wrapped in act"
```
## How to approach it
**1. Measure.** Re-run the suite on the refactor branch and classify each red test: did it break because behaviour changed, or because it holds on to something the user cannot see? A systematic way to classify them: run the same suite on the commit just before the refactor and then on the refactor branch, and take the tests that are green the first time and red the second. For each of those, look at what it mocks or queries. Testing Library lists which kinds of [[Implementation detail]] to avoid: internal state, internal methods, lifecycle methods and child components {e3}. For the act log, record which tests print the warning and which component it names. A systematic way to collect them is to call `failOnConsole()` from `vitest-fail-on-console` in a file listed in `setupFiles`: the tool fails each test that logs to the console {e22}. Every test that prints an act warning then shows up in the list of red tests the runner prints {e22}. React prints this warning only when `IS_REACT_ACT_ENVIRONMENT` is on and the update happens while no act scope is running {e14} {e21}.

**2. Narrow it down.** Tests that depend on implementation details fail in two ways: they break on a refactor while the software still works ([[False negative]]), and they do not break when the software is broken ([[False positive]]) {e12}. The repro shows both: the test that mocks the hook and counts `.user-item` passes on the original, breaks on the behaviour-preserving refactor, and still passes on a buggy version that sends `?name=` instead of `?q=` {e18}. For the act warning, look for an update that happens after the test has stopped waiting. The repro ends the test at "Loading…" and only then lets `fetch` resolve, and React prints "An update to UserSearch inside a test was not wrapped in act(...)" {e18}.

**3. Fix.** Testing Library's guiding principle: the more your tests resemble the way your software is used, the more confidence they can give you {e2}.

- Query the way users find things: `getByRole` with the `name` option is the top preference for almost everything, and `getByLabelText` for form fields {e4}. `name` filters by the element's [[Accessible name]] {e4}. Testing Library does not recommend `querySelector` by class or id, because users cannot see them {e4}.
- Simulate interaction with user-event: `fireEvent` only dispatches DOM events, while user-event simulates full interactions that may fire several events and run extra checks along the way {e8}. Call `userEvent.setup()` before rendering {e8}.
- Intercept at the request layer instead of mocking the hook. Mock Service Worker intercepts requests and works with every request client, from native `fetch` to Axios, React Query or Apollo {e11}. If the hook is renamed or removed, the test still holds, because the outgoing request is the same request. In the repro, the test by role and label with a request-layer stub passes on both the original and the refactor, and catches the wrong-parameter bug {e18}.
- Wait for the final state the user sees, not an intermediate one. `findBy…` is `getBy…` combined with `waitFor` {e7}. In the repro, the same flow with `await screen.findAllByRole('listitem')` no longer produces an act warning {e18}.

**What act is for.** Act makes sure every update related to a "unit" of interaction (rendering, events, data fetching) has been processed and applied to the DOM before you assert {e1}. Updates inside `actFn` go into an internal act queue and are flushed together {e1}. react.dev recommends `await act(async () => …)` and will remove the sync form in the future {e1}. Using act requires `global.IS_REACT_ACT_ENVIRONMENT=true` {e1}.

**Why RTL already wraps it.** RTL's `render` and `fireEvent` are wrapped in act by default {e5}. In the source, RTL configures DOM Testing Library's `eventWrapper` to call act {e6}. In the repro, clicking with a raw `dispatchEvent` produces 1 act warning and the DOM has not changed right after, while RTL's `fireEvent.click` produces 0 warnings and the DOM is already updated {e18}. While `waitFor` runs, RTL's `asyncWrapper` temporarily turns `IS_REACT_ACT_ENVIRONMENT` off {e6}. RTL also sets `IS_REACT_ACT_ENVIRONMENT` for you {e1}, specifically in `beforeAll` when the test runner provides global `beforeAll` and `afterAll` {e17}.

**4. Verify.** Run the new suite on both the pre- and post-refactor branches: it must be green on both. Then break one behaviour on purpose (send the wrong query parameter) to make sure a test goes red, the way the repro checks version `v3` {e18}. Treat the act log as a failure: an act warning usually tells you something unexpected is happening in the test, not something to silence {e13}. Vitest does not fail a test when there is a `console.error` {e22}, so keep `failOnConsole()` in the setup file on CI so that any test that logs an act warning goes red {e22}.
## Trap: the obvious fix that is wrong
The first fix is to update the tests to match the new code: point the mock at the new hook, switch the selector to the new class. The tests go green, but they still depend on an [[Implementation detail]], so the next refactor breaks them again and real bugs hidden by the mock still slip through {e12}. The repro shows the hook-mocking test still passing when the hook sends the wrong parameter {e18}. That this is many people's first reflex is an experience-based judgment {e20}.

The second fix is to silence the act warning: wrap `render` or `fireEvent` in another `act(() => …)`, or stub out `console.error`. Extra wrapping is useless because `render` and `fireEvent` are already inside act {e5}. Kent C. Dodds' article on common mistakes with React Testing Library describes exactly this mistake: people wrap things in act because they see the warning and try anything to make it go away {e13}. Silencing the log hides exactly what the warning reports: the test ended before the UI reached its final state {e18}.
## Trade-offs
- **Behaviour tests are slower and broader.** `getByRole` is the most preferred query, but its calculations are expensive on large DOM trees {e15}. You can set `hidden: true` to skip the visibility checks, or use `getByLabelText` and `getByText`, which are faster but less robust {e15}.
- **`data-testid` still has a place.** Testing Library recommends it only when you cannot match by role or text, or when the text is dynamic {e4}.
- **Request-layer interception needs extra infrastructure.** You have to maintain a handler per endpoint. In return, in the browser MSW intercepts requests at the network level with a Service Worker instead of patching the application's `fetch`, and in Node it uses class extension instead of module patching {e11}. The same set of handlers works with every request client {e11}. Stubbing `globalThis.fetch` as the repro does is a shortcut, and it still patches `fetch` {e18}.
- **jsdom does no layout.** jsdom does not compute layout, that is, where elements are laid out by CSS {e16}. Behaviour that depends on size, scrolling or position must be tested in a real browser.
- **Mocking a hook is still reasonable** when the hook wraps a third-party SDK that does not go over the network, so there is no request layer to intercept. This is an experience-based judgment {e20}.
## Follow-up questions
1. **Why does `findBy…` not trigger the warning even though state changes while it waits?** `findBy…` is `getBy…` plus `waitFor` {e7}. RTL configures `asyncWrapper` to turn `IS_REACT_ACT_ENVIRONMENT` off while waiting and restore it afterwards {e6}. React only prints the warning when that flag is on {e14} {e21}. Repro B4 shows 0 warnings {e18}.
2. **What if you use Vitest without `globals`?** RTL only registers cleanup automatically when a global `afterEach` (or `teardown`) exists, and only sets `IS_REACT_ACT_ENVIRONMENT` when global `beforeAll` and `afterAll` exist {e17}. The RTL docs say to enable `globals` in the Vitest config, or call `cleanup` yourself in an `afterEach` {e10}. Without a global `afterEach`, you must call `cleanup()` after each test {e9}.
3. **When do you need to call act yourself?** When the update comes from somewhere RTL does not wrap, for example your own `dispatchEvent` as in repro B2, where it produces an act warning {e18}. React warns about any update that happens while no act scope is running in an act environment {e14}. react.dev recommends the `await act(async () => …)` form {e1}.
4. **The act log does not fail tests, so a few weeks later it is full again. How do you make CI stop it?** Vitest does not fail a test when there is a `console.error` {e22}. Call `failOnConsole()` from `vitest-fail-on-console` in a file listed in `setupFiles` to fail each test that logs to the console {e22}. For a test that emits a `console.error` on purpose, spy on `console.error` and assert that exact call {e22}. The `allowMessage` option returns `true` for a message that may print without failing the test {e22}. Do not use it to let "not wrapped in act" through, because an act warning usually tells you something unexpected is happening in the test {e13}.
5. **The search box gets a debounce, the team uses fake timers, and `user.type` hangs. How do you handle it without going back to wrapping act by hand?** user-event adds a delay between some subsequent inputs, so with fake timers you must pass the test runner's time advancement function to the `advanceTimers` option, for example `userEvent.setup({advanceTimers: jest.advanceTimersByTime})` {e23}. The user-event docs do not recommend setting `delay: null` to avoid timeouts with fake timers, because it may cause unexpected behaviour {e23}.
## 60-second model answer
The tests broke because they depend on implementation details: they mock the hook by name and count by class, so a behaviour-preserving refactor turns them red, while real bugs hidden by the mock slip through {e12}. I rewrite them around what users see: query by role and label {e4}, interact with user-event {e8}, and intercept at the request layer with MSW instead of mocking the hook {e11}. Act makes sure every update is applied to the DOM before asserting {e1}. RTL's `render` and `fireEvent` already wrap act {e5}, so an act warning means state changed after the test stopped waiting, like a fetch resolving after the test ended {e18}. The fix is to `await findBy…` the final state, not to add act or silence the log {e13}. Trade-offs: `getByRole` is slower on large trees {e15}, and jsdom does no layout, so that needs a real browser {e16}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/act
  ghi-chu: Tài liệu act. Viết rằng act đảm bảo mọi cập nhật liên quan tới các "đơn vị" tương tác (render, sự kiện, tải dữ liệu) đã được xử lý và áp vào DOM trước khi kiểm; cập nhật trong actFn được đưa vào hàng đợi act nội bộ rồi flush cùng lúc; khuyên dùng act với await và hàm async, sẽ bỏ dạng đồng bộ; dùng act cần đặt global.IS_REACT_ACT_ENVIRONMENT=true; React Testing Library có helper đã bọc act và đã đặt sẵn IS_REACT_ACT_ENVIRONMENT.
- id: e2
  loai: nguon
  url: https://testing-library.com/docs/guiding-principles
  ghi-chu: Nguyên tắc của Testing Library. Trích "The more your tests resemble the way your software is used, the more confidence they can give you", và tiện ích nên làm việc với DOM node thay vì instance của component.
- id: e3
  loai: nguon
  url: https://testing-library.com/docs/
  ghi-chu: Trang giới thiệu Testing Library. Muốn refactor (đổi cài đặt, không đổi chức năng) không làm vỡ test; liệt kê chi tiết cài đặt nên tránh là state nội bộ, method nội bộ, lifecycle method và component con.
- id: e4
  loai: nguon
  url: https://testing-library.com/docs/queries/about
  ghi-chu: Trang About Queries, phần Priority. getByRole với tùy chọn name lọc theo accessible name, là ưu tiên hàng đầu cho gần như mọi thứ; getByLabelText rất hợp cho trường form; getByTestId chỉ khuyên dùng khi không khớp được theo role hay text hoặc text động; dùng querySelector theo class hay id không được khuyên vì người dùng không thấy chúng.
- id: e5
  loai: nguon
  url: https://testing-library.com/docs/react-testing-library/faq
  ghi-chu: FAQ của React Testing Library. Trích "By default, render and fireEvent are wrapped in act."
- id: e6
  loai: nguon
  url: https://raw.githubusercontent.com/testing-library/react-testing-library/main/src/pure.js
  ghi-chu: Mã nguồn RTL. configure của DOM Testing Library với eventWrapper gọi act quanh callback, và asyncWrapper gọi setReactActEnvironment(false) trong lúc chờ rồi trả lại giá trị cũ trong finally.
- id: e7
  loai: nguon
  url: https://testing-library.com/docs/dom-testing-library/api-async
  ghi-chu: Trang Async Methods. findBy là kết hợp getBy và waitFor, nhận tùy chọn của waitFor; timeout mặc định của waitFor là 1000ms.
- id: e8
  loai: nguon
  url: https://testing-library.com/docs/user-event/intro
  ghi-chu: Giới thiệu user-event 14. fireEvent phát sự kiện DOM, user-event mô phỏng cả tương tác, có thể phát nhiều sự kiện và kiểm thêm; gõ cần focus, sự kiện bàn phím, input và đổi value, selection; không cho bấm phần tử ẩn hay gõ vào ô disabled; khuyên gọi userEvent.setup() trước khi render.
- id: e9
  loai: nguon
  url: https://testing-library.com/docs/react-testing-library/api
  ghi-chu: API của RTL, mục cleanup. cleanup được gọi tự động nếu framework test đưa afterEach toàn cục vào môi trường, nếu không thì phải tự gọi cleanup() sau mỗi test.
- id: e10
  loai: nguon
  url: https://testing-library.com/docs/react-testing-library/setup
  ghi-chu: Trang Setup của RTL, mục Auto Cleanup in Vitest. Muốn cleanup tự động trong Vitest thì bật globals trong cấu hình, hoặc import cleanup và gọi trong afterEach ở setupFiles.
- id: e11
  loai: nguon
  url: https://mswjs.io/docs/
  ghi-chu: Tài liệu Mock Service Worker. Viết rằng MSW chạy với mọi request client, từ fetch gốc tới Axios, React Query, Apollo; dùng Service Worker API để chặn request ở tầng mạng thay vì vá fetch của ứng dụng.
- id: e12
  loai: nguon
  url: https://kentcdodds.com/blog/testing-implementation-details
  ghi-chu: Bài Testing Implementation Details của Kent C. Dodds (tác giả Testing Library). Test kiểm chi tiết cài đặt có thể vỡ khi refactor (false negative) và có thể không vỡ khi code hỏng (false positive).
- id: e13
  loai: nguon
  url: https://kentcdodds.com/blog/common-mistakes-with-react-testing-library
  ghi-chu: Bài Common mistakes with React Testing Library, mục Wrapping things in act unnecessarily. Người ta bọc act vì thấy cảnh báo và cố mọi cách cho nó biến mất, trong khi render và fireEvent đã bọc act sẵn; cảnh báo act thường không phải thứ để tắt mà đang báo điều không mong đợi xảy ra trong test.
- id: e14
  loai: nguon
  url: https://raw.githubusercontent.com/facebook/react/main/packages/react-reconciler/src/ReactFiberWorkLoop.js
  ghi-chu: Mã nguồn React, hàm warnIfUpdatesNotWrappedWithActDEV. Nếu isConcurrentActEnvironment() sai (không ở môi trường act) thì không cảnh báo; nếu actQueue rỗng thì console.error "An update to %s inside a test was not wrapped in act(...)".
- id: e15
  loai: nguon
  url: https://testing-library.com/docs/queries/byrole
  ghi-chu: Trang ByRole, mục Performance. getByRole là truy vấn nên dùng nhất nhưng tốn kém trên cây DOM lớn; có thể đặt hidden true để bỏ kiểm khả năng hiển thị, hoặc thay bằng getByLabelText, getByText nhanh hơn nhưng kém chắc.
- id: e16
  loai: nguon
  url: https://raw.githubusercontent.com/jsdom/jsdom/main/README.md
  ghi-chu: README của jsdom, mục Unimplemented parts of the web platform. Nêu hai tính năng nằm ngoài phạm vi jsdom, trong đó có Layout, tức khả năng tính vị trí các phần tử được bố trí theo CSS (ảnh hưởng getBoundingClientRects(), offsetTop).
- id: e17
  loai: nguon
  url: https://raw.githubusercontent.com/testing-library/react-testing-library/main/src/index.js
  ghi-chu: Mã nguồn RTL src/index.js. Đăng ký afterEach(cleanup) khi typeof afterEach === 'function', nếu không thì teardown(cleanup) khi typeof teardown === 'function'; và chỉ đặt IS_REACT_ACT_ENVIRONMENT = true trong beforeAll khi beforeAll và afterAll toàn cục là hàm.
- id: e18
  loai: chay
  repro: repro/react-28/
- id: e19
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e20
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm, chưa có nguồn thống kê. Việc sửa test cho khớp mock mới vẫn bỏ lọt lỗi thì đã có repro e18 và nguồn e12.
- id: e21
  loai: nguon
  url: https://raw.githubusercontent.com/facebook/react/main/packages/react-reconciler/src/ReactFiberAct.js
  ghi-chu: Mã nguồn React, hàm isConcurrentActEnvironment. Ở bản dev, hàm trả về giá trị biến toàn cục IS_REACT_ACT_ENVIRONMENT (typeof IS_REACT_ACT_ENVIRONMENT !== 'undefined' ? IS_REACT_ACT_ENVIRONMENT undefined). Đây là hàm mà warnIfUpdatesNotWrappedWithActDEV ở e14 gọi trước khi cảnh báo.
- id: e22
  loai: nguon
  url: https://raw.githubusercontent.com/thomasbrodusch/vitest-fail-on-console/master/README.md
  ghi-chu: README của vitest-fail-on-console. Vitest không làm đỏ test khi có console.error; công cụ làm đỏ từng test có log ra console; gọi failOnConsole() trong file ở setupFiles của Vitest; console.error có chủ đích thì spy và assert; tùy chọn allowMessage trả về true thì thông điệp được in và test không đỏ.
- id: e23
  loai: nguon
  url: https://testing-library.com/docs/user-event/options
  ghi-chu: Trang Options của user-event, mục advanceTimers. user-event chèn độ trễ giữa một số thao tác liên tiếp; khi dùng fake timers cần đặt advanceTimers là hàm tiến thời gian của test runner, ví dụ userEvent.setup({advanceTimers jest.advanceTimersByTime}); không khuyên đặt delay null vì có thể gây hành vi không mong đợi.
:::
