---
id: test-02
mang: testing
tang: sau
tags: [vitest, vi-mock, test-double, mock-cleanup, hoisting]
lien-quan: [test-01, test-04, js-25]
cap-nhat: 2026-12-14
---

:::vi
# Mock getPrice mà total() vẫn tính giá thật, test xanh khi chạy riêng mà đỏ khi chạy chung: vi.mock thay gì và dọn mock thế nào
## Tình huống
Đề bài: module `pricing.ts` có ba hàm export: `getPrice()`, `tax()` và `total()`, trong đó `total()` gọi thẳng `getPrice() + tax()`. Một dev viết test cho `total()` bằng [[Partial mock]]: `vi.mock('./pricing', async (importOriginal) => ({ ...await importOriginal(), getPrice: vi.fn(() => 1) }))`, rồi kỳ vọng `total()` trả `11`. Test đỏ: `total()` vẫn trả `110`, trong khi gọi `getPrice()` từ file test thì đúng là `1`.

Cùng tuần đó, một dev khác gom các mock dùng chung vào `setupFiles` để "đỡ lặp". Từ đó vài test xanh khi chạy riêng từng file nhưng đỏ khi chạy cả bộ, và đỏ ở chỗ khác nhau mỗi lần CI chạy.
## Câu hỏi
Vì sao mock `getPrice` không ảnh hưởng `total()`? Vì sao test đổi màu theo cách chạy, và bạn dọn [[Test double]] thế nào để mỗi test độc lập?
## Sơ đồ
`vi.mock` được kéo lên đầu file và chỉ thay binding mà module khác import vào:

```mermaid
flowchart TD
  T["File test"] --> H["vi.mock được hoist lên trước mọi import"]
  H --> F{"Factory đọc biến top-level?"}
  F -->|"Biến const thường"| ERR["ReferenceError: biến còn trong TDZ"]
  F -->|"Biến tạo bằng vi.hoisted"| OK["Chạy được"]
  OK --> P{"Lời gọi đi từ đâu?"}
  P -->|"Từ file test hoặc module khác"| M["Gặp getPrice đã mock"]
  P -->|"Từ total trong cùng pricing.ts"| R["Gọi thẳng getPrice gốc"]
```

Ba cấp dọn mock của Vitest:

```mermaid
flowchart LR
  C["mockClear: xóa lịch sử gọi"] --> RS["mockReset: xóa lịch sử, đưa implementation về ban đầu"]
  RS --> RT["mockRestore: như reset, trả descriptor gốc cho spy tạo bằng vi.spyOn"]
```
## Cách xử lý
**1. Đo.** Tách hai triệu chứng. Với `total()`, in cả `getPrice()` lẫn `total()` từ file test để thấy mock có tác dụng với lời gọi từ ngoài mà không với lời gọi bên trong. Với test đổi màu, chạy riêng từng file rồi chạy cả bộ với thứ tự ngẫu nhiên bằng `--sequence.shuffle`, ghi lại `--sequence.seed` để tái hiện được {e7}. Test xanh khi chạy riêng mà đỏ khi chạy chung là dấu hiệu state rò giữa các test; đây là nhận định kinh nghiệm {e9}.

**2. Khoanh vùng triệu chứng thứ nhất.** Tài liệu Vitest nói rõ không thể mock lời gọi tới hàm được gọi bên trong hàm khác của cùng file {e3}. Hàm được tham chiếu trực tiếp, nên mock chỉ ảnh hưởng lời gọi `foo` ở các module khác, không ảnh hưởng lời gọi bên trong `foobar` {e3}. Đây đúng là `getPrice` bên trong `total()`. Vitest ghi đây là hành vi có chủ đích và không định làm cách vòng qua; tài liệu khuyên tách code ra nhiều file hoặc dùng dependency injection {e3}.

**3. Khoanh vùng triệu chứng thứ hai.** Có ba nguồn rò hay gặp:
- Vitest không mock các module đã được import trong setup file, vì lúc file test chạy chúng đã nằm trong cache {e1}. Setup file vừa import một module để cấu hình vừa gọi `vi.mock` cho nó thì mock đó không có tác dụng như người viết tưởng. Mock đặt trong setup còn áp cho mọi file test, nên một test đổi implementation của nó là đổi luôn điều kiện cho các test sau trong cùng file; đây là nhận định kinh nghiệm {e9}.
- Một test đặt implementation bằng `mockReturnValue` mà không dọn. `clearMocks` mặc định là `true` trong cấu hình hiện hành, nhưng nó chỉ xóa lịch sử gọi, không đụng implementation {e5}. `restoreMocks` mặc định là `false` {e6}.
- Gán thẳng `globalThis.fetch = ...` hay `window.innerWidth = ...`. Cách đó đổi được giá trị, nhưng `vi.unstubAllGlobals` không khôi phục được giá trị gốc {e1}.

**4. Sửa.**
- Với `total()`: đưa giá vào làm tham số, hoặc tách `getPrice` sang module riêng để `total()` import nó qua registry module, đúng hai hướng tài liệu khuyên {e3}.
- Với biến mà factory cần đọc: tạo bằng `vi.hoisted` rồi dùng trong `vi.mock` {e1}.
- Đặt mock trong chính file test thay vì `setupFiles` {e1}. Bật `restoreMocks` để Vitest gọi `vi.restoreAllMocks()` trước mỗi test {e6}. Bật `unstubGlobals` để Vitest gọi `vi.unstubAllGlobals()` trước mỗi test {e8}. Đổi global bằng `vi.stubGlobal` thay vì gán trực tiếp {e1}.

```ts
// Sửa thiết kế: phụ thuộc đi vào qua tham số, test không cần vi.mock
export const total = (getPrice = defaultGetPrice, tax = defaultTax) => getPrice() + tax();

test('total cộng giá và thuế', () => {
  expect(total(() => 1, () => 10)).toBe(11);
});

// Biến dùng trong factory phải tạo bằng vi.hoisted
const { mockFetchUser } = vi.hoisted(() => ({ mockFetchUser: vi.fn() }));
vi.mock('./api', () => ({ fetchUser: mockFetchUser }));
```

**5. Kiểm lại.** Chạy cả bộ với `--sequence.shuffle` và vài seed khác nhau {e7}. Mọi file phải cho cùng kết quả khi chạy riêng và khi chạy chung. Đặt một job CI theo lịch chạy shuffle là nhận định kinh nghiệm {e9}.
## Bẫy: cách sửa hiển nhiên mà sai
**Chuyển sang `vi.spyOn(mod, 'getPrice')`.** Vẫn không ăn thua: ví dụ trong tài liệu Vitest dùng đúng `vi.spyOn(mod, 'foo')` và ghi nó chỉ ảnh hưởng `foo` bên ngoài module gốc {e3}. Vấn đề nằm ở lời gọi nội bộ, không ở cách tạo mock.

**Khai báo `const mockGetPrice = vi.fn()` rồi dùng trong factory.** `vi.mock` được hoist nên luôn chạy trước mọi import {e1}. Biến `const` nằm trong [[Temporal dead zone]] từ đầu khối tới chỗ khai báo, và truy cập nó trong vùng đó ném `ReferenceError` {e10}. Muốn tham chiếu biến ngoài scope của `vi.mock` thì định nghĩa nó trong `vi.hoisted` {e1}.

**Rắc `vi.restoreAllMocks()` vào `afterEach` và tin là đã sạch.** Hàm này chỉ trả lại implementation gốc cho spy tạo bằng `vi.spyOn` {e1}. Nó không xóa lịch sử gọi và không reset implementation như `mockRestore` {e1}. Mock tạo bằng `vi.fn()` với `mockReturnValue` vẫn mang giá trị cũ sang test sau.

**Tin `mockReset` ở Jest và Vitest giống nhau.** Ở Vitest, reset mock tạo bằng `vi.fn(impl)` đưa implementation về `impl`, còn `vi.fn()` thì về hàm rỗng trả `undefined` {e2}. Ở Jest, `mockReset()` thay implementation bằng hàm rỗng trả `undefined` {e4}. Chuyển bộ test từ Jest sang Vitest mà dựa vào hành vi cũ thì test đổi nghĩa âm thầm.
## Đánh đổi
- **Dependency injection** làm test đơn giản và không cần `vi.mock`, nhưng đổi chữ ký hàm, và mọi nơi gọi phải biết tới tham số mặc định. Với hàm nhỏ là đáng; với cây phụ thuộc sâu thì nên inject ở biên (client HTTP, đồng hồ) thay vì từng hàm; đây là nhận định kinh nghiệm {e9}.
- **Tách module chỉ để mock được** làm cấu trúc code bị lái bởi test. Tài liệu Vitest chấp nhận điều này: làm ứng dụng dễ test là việc của kiến trúc ứng dụng, không phải của test runner {e3}.
- **Bật `restoreMocks` toàn cục** có thể làm vỡ test đang vô tình dựa vào spy rò từ test trước. Đó là lỗi có sẵn được lộ ra, nhưng cần dọn dần; nhận định kinh nghiệm {e9}.
- **Không mock gì cả** cũng có giá: gọi mạng thật trong unit test làm test chậm và flaky. Ranh giới hợp lý là mock ở biên hệ thống như mạng, thời gian, ngẫu nhiên, không mock module của chính mình; đây là nhận định kinh nghiệm {e9}.
## Câu đào sâu
- **`vi.mock` khác `vi.doMock` thế nào?** `vi.doMock` giống `vi.mock` nhưng không được hoist, nên tham chiếu được biến trong scope của file, và chỉ áp cho lần import động kế tiếp {e1}. Nó không mock các module đã import trước khi gọi {e1}.
- **`clearMocks` đã mặc định `true`, vậy còn cần dọn gì?** `clearMocks` chỉ gọi `vi.clearAllMocks()`, tức xóa lịch sử gọi mà không đụng implementation {e5}. Implementation đặt bằng `mockReturnValue` cần `vi.resetAllMocks()`, hàm này xóa lịch sử và reset implementation của từng mock {e1}. Spy cần trả hàm thật thì cần `restoreMocks` {e6}.
- **Biến môi trường thì sao?** Dùng `vi.stubEnv`, khôi phục bằng `vi.unstubAllEnvs` {e1}. Gán thẳng vào `import.meta.env` vẫn đổi được giá trị nhưng `vi.unstubAllEnvs` không khôi phục được {e1}.
- **Mock một hook gọi API thì có vấn đề gì?** Test vẫn xanh khi hook gửi sai tham số, vì phần gửi request không chạy. Mock ở tầng request để hook thật chạy, xem câu test-04; đây là nhận định kinh nghiệm {e9}.
- **Hai test chạy song song trong cùng file có giẫm mock của nhau không?** Mặc định Vitest chạy tuần tự các test trong một file {e11}. Các file thì chạy song song ở nhiều worker, mỗi file có môi trường cô lập riêng nên test ở hai file không ảnh hưởng nhau {e11}. Test đánh dấu `concurrent` thì chạy chung một worker với file của nó, được gom lại và chạy bằng `Promise.all` {e11}. Khi đó mock và global là state dùng chung giữa các test đang chạy xen nhau, nên tránh đặt implementation hay stub global trong các test đó; đây là nhận định kinh nghiệm {e9}.
## Trả lời mẫu 60 giây
Có hai vấn đề tách biệt. Thứ nhất, vi.mock chỉ thay binding mà module khác import vào, còn total gọi getPrice trong cùng file nên vẫn gặp hàm gốc; tài liệu Vitest nói không mock được lời gọi nội bộ và khuyên tách file hoặc inject phụ thuộc {e3}. Tôi chọn đưa giá vào làm tham số, test không cần mock nữa. Thứ hai, test đổi màu theo cách chạy là state rò. Tôi tái hiện bằng sequence.shuffle với seed cố định {e7}. Nguyên nhân hay gặp là mock đặt trong setup file, vì module import ở đó đã nằm trong cache {e1}, implementation không được reset, và global gán thẳng không khôi phục được {e1}. Tôi đặt mock trong file test, bật restoreMocks và unstubGlobals {e6} {e8}, và dùng stubGlobal thay vì gán. Cái giá là đổi chữ ký hàm và dọn dần những test đang dựa vào mock rò.
:::

:::en
# Mocking getPrice but total() still uses the real price, and tests pass alone but fail together: what vi.mock replaces and how to clean up mocks
## Scenario
The setup: a `pricing.ts` module exports three functions, `getPrice()`, `tax()` and `total()`, where `total()` calls `getPrice() + tax()` directly. A developer tests `total()` with a [[Partial mock]]: `vi.mock('./pricing', async (importOriginal) => ({ ...await importOriginal(), getPrice: vi.fn(() => 1) }))`, and expects `total()` to return `11`. The test fails: `total()` still returns `110`, while calling `getPrice()` from the test file really does return `1`.

The same week, another developer moves shared mocks into `setupFiles` to "avoid repetition". Since then a few tests pass when each file runs alone but fail when the whole suite runs, and they fail in different places on each CI run.
## Question
Why does mocking `getPrice` not affect `total()`? Why do tests change colour depending on how they run, and how do you clean up [[Test double]]s so every test is independent?
## Diagram
`vi.mock` is lifted to the top of the file and only replaces the binding other modules import:

```mermaid
flowchart TD
  T["Test file"] --> H["vi.mock is hoisted before every import"]
  H --> F{"Does the factory read a top-level variable?"}
  F -->|"A plain const"| ERR["ReferenceError: variable still in the TDZ"]
  F -->|"Created with vi.hoisted"| OK["Works"]
  OK --> P{"Where does the call come from?"}
  P -->|"The test file or another module"| M["Hits the mocked getPrice"]
  P -->|"total inside the same pricing.ts"| R["Calls the original getPrice directly"]
```

Vitest's three levels of mock cleanup:

```mermaid
flowchart LR
  C["mockClear: clear call history"] --> RS["mockReset: clear history, restore the initial implementation"]
  RS --> RT["mockRestore: like reset, plus restore the original descriptor for vi.spyOn spies"]
```
## How to approach it
**1. Measure.** Separate the two symptoms. For `total()`, log both `getPrice()` and `total()` from the test file to see that the mock affects calls from outside but not the internal call. For the colour-changing tests, run each file alone, then run the whole suite in random order with `--sequence.shuffle`, recording `--sequence.seed` so it can be reproduced {e7}. A test that passes alone but fails together is a sign of state leaking between tests; this is an experience-based observation {e9}.

**2. Narrow down the first symptom.** The Vitest docs say plainly that it is not possible to mock calls to methods that are called inside other methods of the same file {e3}. The function is referenced directly, so the mock only affects calls to `foo` from other modules, not the call inside `foobar` {e3}. That is exactly `getPrice` inside `total()`. Vitest calls this intended behaviour with no plan for a workaround; the docs suggest splitting the code into several files or using dependency injection {e3}.

**3. Narrow down the second symptom.** There are three common sources of leaks:
- Vitest will not mock modules that were imported inside a setup file, because they are cached by the time a test file runs {e1}. A setup file that imports a module to configure it and also calls `vi.mock` on it will not get the mock its author expects. A mock placed in setup also applies to every test file, so a test that changes its implementation changes the conditions for later tests in the same file; this is an experience-based observation {e9}.
- A test sets an implementation with `mockReturnValue` and never cleans it up. `clearMocks` defaults to `true` in the current config, but it only clears call history and does not touch implementations {e5}. `restoreMocks` defaults to `false` {e6}.
- Assigning `globalThis.fetch = ...` or `window.innerWidth = ...` directly. That does change the value, but `vi.unstubAllGlobals` cannot restore the original {e1}.

**4. Fix it.**
- For `total()`: pass the price in as a parameter, or move `getPrice` to its own module so `total()` imports it through the module registry, the two directions the docs suggest {e3}.
- For a variable the factory needs to read: create it with `vi.hoisted` and use it inside `vi.mock` {e1}.
- Put mocks in the test file itself instead of `setupFiles` {e1}. Turn on `restoreMocks` so Vitest calls `vi.restoreAllMocks()` before each test {e6}. Turn on `unstubGlobals` so Vitest calls `vi.unstubAllGlobals()` before each test {e8}. Change globals with `vi.stubGlobal` instead of assigning them directly {e1}.

```ts
// Design fix: the dependency comes in as a parameter, no vi.mock needed
export const total = (getPrice = defaultGetPrice, tax = defaultTax) => getPrice() + tax();

test('total adds price and tax', () => {
  expect(total(() => 1, () => 10)).toBe(11);
});

// Variables used in the factory must be created with vi.hoisted
const { mockFetchUser } = vi.hoisted(() => ({ mockFetchUser: vi.fn() }));
vi.mock('./api', () => ({ fetchUser: mockFetchUser }));
```

**5. Verify.** Run the whole suite with `--sequence.shuffle` and a few different seeds {e7}. Every file must give the same result alone and together. Adding a scheduled CI job that runs shuffled is an experience-based recommendation {e9}.
## Trap: the obvious fix that is wrong
**Switching to `vi.spyOn(mod, 'getPrice')`.** It still does not work: the example in the Vitest docs uses exactly `vi.spyOn(mod, 'foo')` and notes that it only affects `foo` outside the original module {e3}. The problem is the internal call, not how the mock is created.

**Declaring `const mockGetPrice = vi.fn()` and using it in the factory.** `vi.mock` is hoisted, so it always runs before all imports {e1}. A `const` is in the [[Temporal dead zone]] from the start of the block until its declaration, and accessing it there throws a `ReferenceError` {e10}. To reference a variable outside the scope of `vi.mock`, define it inside `vi.hoisted` {e1}.

**Sprinkling `vi.restoreAllMocks()` into `afterEach` and assuming everything is clean.** It only restores original implementations on spies created with `vi.spyOn` {e1}. Unlike `mockRestore`, it does not clear mock history or reset the mock implementation {e1}. A `vi.fn()` mock with `mockReturnValue` still carries its old value into the next test.

**Assuming `mockReset` behaves the same in Jest and Vitest.** In Vitest, resetting a mock created with `vi.fn(impl)` resets the implementation to `impl`, while `vi.fn()` goes back to an empty function returning `undefined` {e2}. In Jest, `mockReset()` replaces the implementation with an empty function returning `undefined` {e4}. Move a suite from Jest to Vitest while relying on the old behaviour and tests silently change meaning.
## Trade-offs
- **Dependency injection** makes tests simple and removes the need for `vi.mock`, but it changes function signatures and every caller has to know about the default parameters. For small functions it is worth it; for deep dependency trees, inject at the boundary (HTTP client, clock) rather than per function; this is an experience-based observation {e9}.
- **Splitting modules just to make them mockable** lets tests drive code structure. The Vitest docs accept this: making the application testable is the job of the application architecture, not of the test runner {e3}.
- **Turning on `restoreMocks` globally** can break tests that accidentally depend on a spy leaking from an earlier test. That is an existing bug being exposed, but it needs gradual cleanup; experience-based observation {e9}.
- **Mocking nothing at all** has a cost too: real network calls in unit tests make them slow and flaky. A sensible line is to mock at the system boundary, such as network, time and randomness, and not your own modules; this is an experience-based observation {e9}.
## Follow-up questions
- **How does `vi.mock` differ from `vi.doMock`?** `vi.doMock` is like `vi.mock` but not hoisted, so it can reference variables in the file scope, and it only applies to the next dynamic import {e1}. It does not mock modules imported before it was called {e1}.
- **`clearMocks` already defaults to `true`, so what else needs cleaning?** `clearMocks` only calls `vi.clearAllMocks()`, which clears call history without touching implementations {e5}. An implementation set with `mockReturnValue` needs `vi.resetAllMocks()`, which clears history and resets each mock's implementation {e1}. A spy that should go back to the real function needs `restoreMocks` {e6}.
- **What about environment variables?** Use `vi.stubEnv` and restore with `vi.unstubAllEnvs` {e1}. Assigning to `import.meta.env` directly still changes the value but `vi.unstubAllEnvs` cannot restore it {e1}.
- **What is wrong with mocking a hook that calls an API?** The test stays green when the hook sends the wrong parameters, because the request code never runs. Mock at the request layer so the real hook runs, see question test-04; this is an experience-based observation {e9}.
- **Can two tests running concurrently in the same file step on each other's mocks?** By default Vitest runs the tests within a single file sequentially {e11}. Files run in parallel across several workers, and each file gets its own isolated environment, so tests in different files cannot interfere with each other {e11}. Tests marked `concurrent` run in the same worker as their file, grouped together and run with `Promise.all` {e11}. Mocks and globals are then state shared between interleaving tests, so avoid setting implementations or stubbing globals in those tests; this is an experience-based observation {e9}.
## 60-second model answer
There are two separate problems. First, vi.mock only replaces the binding other modules import, and total calls getPrice inside the same file, so it still hits the original; the Vitest docs say internal calls cannot be mocked and suggest splitting files or injecting dependencies {e3}. I pass the price in as a parameter, so no mock is needed. Second, tests that change colour depending on how they run mean leaking state. I reproduce it with sequence shuffle and a fixed seed {e7}. The usual causes are mocks placed in a setup file, since modules imported there are already cached {e1}, implementations that are never reset, and globals assigned directly, which cannot be restored {e1}. I put mocks in the test file, turn on restoreMocks and unstubGlobals {e6} {e8}, and use stubGlobal instead of assignment. The cost is changed function signatures and gradually fixing tests that relied on leaked mocks.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://vitest.dev/api/vi
  ghi-chu: "Tài liệu API vi: vi.mock được hoist, luôn chạy trước mọi import, biến ngoài scope thì định nghĩa trong vi.hoisted; Vitest không mock module đã import trong setup file vì đã cache; vi.doMock không hoist, chỉ áp cho lần import động kế tiếp và không mock module đã import trước đó; vi.restoreAllMocks chỉ khôi phục spy tạo bằng vi.spyOn, không xóa lịch sử hay reset implementation; vi.resetAllMocks xóa lịch sử và reset implementation; gán trực tiếp vào globalThis hay import.meta.env thì vi.unstubAllGlobals, vi.unstubAllEnvs không khôi phục được."
- id: e2
  loai: nguon
  url: https://vitest.dev/api/mock
  ghi-chu: "mockReset: reset mock tạo từ vi.fn() thành hàm rỗng trả undefined, reset mock tạo từ vi.fn(impl) về impl."
- id: e3
  loai: nguon
  url: https://vitest.dev/guide/mocking/modules
  ghi-chu: "Mục Mocking Modules Pitfalls: \"it is not possible to mock calls to methods that are called inside other methods of the same file\", vi.spyOn(mod, 'foo') chỉ ảnh hưởng foo bên ngoài module gốc, đây là hành vi có chủ đích, khuyên tách file hoặc dependency injection, và làm ứng dụng dễ test là việc của kiến trúc ứng dụng."
- id: e4
  loai: nguon
  url: https://jestjs.io/docs/mock-function-api
  ghi-chu: "Jest 30.x: mockFn.mockReset() \"Does everything that mockFn.mockClear() does, and also replaces the mock implementation with an empty function, returning undefined.\""
- id: e5
  loai: nguon
  url: https://vitest.dev/config/clearmocks
  ghi-chu: "clearMocks mặc định true, gọi vi.clearAllMocks() trước mỗi test, xóa lịch sử gọi mà không đụng implementation."
- id: e6
  loai: nguon
  url: https://vitest.dev/config/restoremocks
  ghi-chu: "restoreMocks mặc định false, gọi vi.restoreAllMocks() trước mỗi test."
- id: e7
  loai: nguon
  url: https://vitest.dev/config/sequence
  ghi-chu: "sequence.shuffle cho file và test chạy ngẫu nhiên, CLI --sequence.shuffle, kèm --sequence.seed."
- id: e8
  loai: nguon
  url: https://vitest.dev/config/unstubglobals
  ghi-chu: "unstubGlobals mặc định false, gọi vi.unstubAllGlobals() trước mỗi test."
- id: e9
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về dấu hiệu rò state, chạy shuffle theo lịch, chi phí dependency injection, bật restoreMocks toàn cục và ranh giới nên mock ở biên hệ thống.
- id: e10
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/let
  ghi-chu: "MDN: biến khai báo bằng let, const hay class nằm trong temporal dead zone tới khi được khởi tạo, truy cập trong TDZ ném ReferenceError."
- id: e11
  loai: nguon
  url: https://vitest.dev/guide/parallelism
  ghi-chu: "Vitest 5.1: chạy các file song song ở nhiều worker, mỗi file có môi trường cô lập; trong một file chạy test tuần tự mặc định; test concurrent chạy chung worker với file, được gom và chạy bằng Promise.all."
:::
