# Ôn phỏng vấn Senior Frontend: Testing và chất lượng

**Cách dùng trang này.** Mỗi mục gồm cơ chế, sơ đồ, một tình huống thực chiến theo nhịp *đo → khoanh vùng → sửa → kiểm lại*, câu hỏi kèm câu hỏi dồn, rồi bẫy và đánh đổi. Lần đầu nên đọc tuần tự, mỗi buổi 3–4 mục. Trước buổi phỏng vấn chỉ cần đọc bảng "Ôn nhanh 1 trang" ở cuối. Dấu 💭 đánh dấu lời khuyên suy từ kinh nghiệm, chưa có nguồn trực tiếp. Mọi khẳng định khác lấy từ tài liệu chính thức có link ở mục "Đọc sâu", hoặc từ thí nghiệm chạy thật.

**Về code mẫu.** Đoạn nào ghi *"đã chạy"* là thí nghiệm chạy thật với Vitest 4.1.12, Playwright 1.65.1 (Chromium), MSW 3.0.10 và @axe-core/playwright 4.14.1, và output in kèm là output thật. Các đoạn còn lại là minh họa rút gọn, chưa chạy nguyên văn.

**Phiên bản tham chiếu (2026-12).** Vitest 5.x là bản mới nhất. Thí nghiệm chạy trên 4.1.12, và các hành vi được minh họa không nằm trong danh sách breaking change của Vitest 5.0, trừ chỗ có ghi riêng. Playwright 1.66, MSW 3.x, Jest 30.

Trang này nói về chiến lược và công cụ test nói chung. Phần test component React (Testing Library, `act`, `findBy…`) nằm ở [React §11 Testing](react.md#11-testing). Phần a11y thủ công và trình đọc màn hình nằm ở [HTML, CSS, a11y §11](html-css-a11y.md#11-kiểm-thử-accessibility). Budget hiệu năng trong CI nằm ở [Hiệu năng §10](hieu-nang.md#10-performance-budget-trong-ci).

## Mục lục

0. [Bức tranh tổng: mỗi tầng test bắt loại lỗi nào](#0-bức-tranh-tổng-mỗi-tầng-test-bắt-loại-lỗi-nào)
1. [Chiến lược test: pyramid, trophy và rủi ro](#1-chiến-lược-test-pyramid-trophy-và-rủi-ro)
2. [Test double và mock module](#2-test-double-và-mock-module)
3. [Thời gian, async và race condition](#3-thời-gian-async-và-race-condition)
4. [Mock mạng và contract test](#4-mock-mạng-và-contract-test)
5. [Integration test và component test](#5-integration-test-và-component-test)
6. [E2E với Playwright: locator, auto-wait, assertion](#6-e2e-với-playwright-locator-auto-wait-assertion)
7. [Flaky test: điều tra và phòng ngừa](#7-flaky-test-điều-tra-và-phòng-ngừa)
8. [Visual regression](#8-visual-regression)
9. [Test accessibility tự động và giới hạn](#9-test-accessibility-tự-động-và-giới-hạn)
10. [Coverage và mutation testing](#10-coverage-và-mutation-testing)
11. [Test trong CI: song song, shard, chọn lọc](#11-test-trong-ci-song-song-shard-chọn-lọc)
12. [Chất lượng code: lint, typecheck, review, quality gate](#12-chất-lượng-code-lint-typecheck-review-quality-gate)
13. [Ôn nhanh 1 trang](#13-ôn-nhanh-1-trang)
14. [Thuật ngữ Anh–Việt](#14-thuật-ngữ-anhviệt)

---

## 0. Bức tranh tổng: mỗi tầng test bắt loại lỗi nào

Câu hỏi phỏng vấn Senior về testing hiếm khi là "Jest khác Vitest chỗ nào". Câu hỏi thật là: **với ngân sách thời gian có hạn, bạn đặt test ở đâu để có nhiều tự tin nhất cho mỗi phút CI**. Kent C. Dodds gọi đó là bài toán lợi tức đầu tư: tự tin là lợi tức, thời gian (viết, chạy, bảo trì) là vốn bỏ ra.

Mỗi tầng bắt một loại lỗi khác nhau, và có giá khác nhau:
- **Static** (phân tích tĩnh): TypeScript, ESLint. Bắt lỗi gõ sai, sai kiểu, quên `await`, trước khi chạy dòng code nào.
- **Unit**: một hàm, một class có logic, phụ thuộc thật hoặc đã mock. Nhanh, khoanh lỗi chính xác, nhưng không nói gì về chuyện các mảnh ghép có khớp nhau không.
- **Integration / component**: nhiều đơn vị chạy cùng nhau, ví dụ một form React thật với store thật, mạng mock ở tầng request. Ở frontend đây thường là tầng có tỉ lệ tự tin trên chi phí tốt nhất 💭.
- **E2E** (end-to-end): trình duyệt thật, app thật, thường backend thật hoặc gần thật. Tự tin cao nhất, chậm nhất, dễ flaky nhất.

Ngoài bốn tầng chức năng còn các kiểm tra **phi chức năng** chạy song song: visual regression, a11y tự động, contract test, coverage và mutation testing. Toàn bộ được nối vào CI bằng **quality gate**: điều kiện phải đạt thì PR mới merge được.

```mermaid
flowchart TD
  PR["PR mở"] --> S["Static: tsc, ESLint"]
  S -->|"đỏ"| BLOCK["Chặn merge"]
  S -->|"xanh"| U["Unit và integration: Vitest, jsdom hoặc Browser Mode"]
  U --> NET["Mạng mock ở tầng request: MSW"]
  U -->|"đỏ"| BLOCK
  U -->|"xanh"| E["E2E: Playwright, chia shard"]
  E --> V["Visual: toHaveScreenshot"]
  E --> A["A11y: AxeBuilder theo trạng thái"]
  C["Contract: Pact, can-i-deploy"] --> G
  V --> G{"Quality gate"}
  A --> G
  E --> G
  COV["Coverage threshold, mutation score theo lịch"] -.-> G
  G -->|"đạt"| MERGE["Merge, deploy"]
  G -->|"không đạt"| BLOCK
  MERGE --> PROD["Production: giám sát lỗi, RUM"]
  PROD -. "lỗi lọt: viết test ở tầng thấp nhất tái hiện được" .-> U
```

**Ba câu then chốt để nói trong phỏng vấn:**
- Test **giống cách phần mềm được dùng** thì càng cho nhiều tự tin. Test bám chi tiết cài đặt vỡ khi refactor mà không bắt thêm lỗi nào.
- Chọn tầng theo **rủi ro và chi phí**, không theo tỉ lệ cố định. Một lỗi tầng cao lọt mà không có test tầng thấp nào đỏ là tín hiệu phải viết test tầng thấp.
- Test flaky **tệ hơn không có test**: nó dạy team bỏ qua màu đỏ 💭.

Đọc sâu: [The Testing Trophy and Testing Classifications](https://kentcdodds.com/blog/the-testing-trophy-and-testing-classifications) · [The Practical Test Pyramid](https://martinfowler.com/articles/practical-test-pyramid.html)

---

## 1. Chiến lược test: pyramid, trophy và rủi ro

### Cốt lõi

**Test pyramid** (kim tự tháp test) do Mike Cohn đưa ra trong sách *Succeeding with Agile*, với ba lớp unit, service, UI. Bài "The Practical Test Pyramid" trên trang Martin Fowler rút ra hai quy tắc: viết test ở nhiều độ mịn khác nhau, và càng lên cao thì càng ít test. Hình ngược lại, nhiều test UI mà ít unit, được gọi là **ice-cream cone** (cây kem): khó bảo trì và chạy quá lâu. Bài cũng đưa ra hai quy tắc chống trùng lặp. Một: nếu test tầng cao bắt được lỗi mà không có test tầng thấp nào đỏ, hãy viết test tầng thấp. Hai: đẩy test xuống thấp nhất có thể.

**Testing trophy** (cúp test) của Kent C. Dodds có bốn tầng từ dưới lên: Static, Unit, Integration, E2E. Static có mặt vì JavaScript không có kiểm tra tĩnh sẵn như các ngôn ngữ mà kim tự tháp ra đời từ đó. Khẩu hiệu "Write tests. Not too many. Mostly integration." là cách Kent diễn lại một tweet của Guillermo Rauch tháng 12/2016. Kent định nghĩa unit là một hàm, class hay object có logic, unit test chạy nó với phụ thuộc không có hoặc đã mock, còn integration test chạy nhiều unit cùng nhau.

Hai hình không mâu thuẫn như người ta hay tranh cãi. Cả hai cùng nói: **mỗi tầng một vai, tầng cao đắt nên chỉ dùng cho cái tầng thấp không bắt được**. Khác nhau ở chỗ đặt trọng tâm. Ở frontend, phần lớn lỗi nằm ở chỗ ghép: component với state, form với validation, UI với response API. Vì vậy trọng tâm thường rơi vào integration 💭. Câu trả lời của Senior không phải "tôi theo trophy", mà là "tôi liệt kê rủi ro rồi đặt mỗi rủi ro vào tầng rẻ nhất bắt được nó" 💭.

### Sơ đồ

```mermaid
flowchart TD
  R["Một rủi ro cụ thể: ví dụ tính sai tổng tiền khi có mã giảm giá"] --> Q1{"Bắt được bằng kiểu hay lint?"}
  Q1 -->|"Có"| ST["Static: type, rule lint"]
  Q1 -->|"Không"| Q2{"Logic thuần, không cần DOM hay mạng?"}
  Q2 -->|"Có"| UN["Unit test, nhiều case biên"]
  Q2 -->|"Không"| Q3{"Cần nhiều module ghép với nhau, mạng mock được?"}
  Q3 -->|"Có"| IN["Integration hoặc component test, MSW"]
  Q3 -->|"Không"| Q4{"Cần trình duyệt thật, layout, nhiều trang, backend thật?"}
  Q4 -->|"Có"| E2["E2E, chỉ luồng quan trọng"]
  Q4 -->|"Không rõ"| IN
  E2 --> COST["Đổi lại: chậm, đắt, dễ flaky"]
```

### Tình huống thực chiến

**CI E2E chạy 40 phút, team đã quen rerun cho tới khi xanh, mà production vẫn lọt lỗi tính giá.**

- **Đo.** Liệt kê test theo tầng và thời gian chạy. Lấy danh sách lỗi production 3 tháng gần nhất và hỏi với từng lỗi: tầng nào lẽ ra bắt được, test ở tầng đó có tồn tại không. Từ báo cáo Playwright, đếm số test bị đánh dấu *flaky* (fail lần đầu, pass khi retry).
- **Khoanh vùng.** Thường thấy hình cây kem: hàng trăm E2E kiểm từng biến thể của form (sai email, thiếu số điện thoại…), còn logic giá nằm trong component, không có unit test nào. Lỗi giá lọt vì E2E chỉ thử một mã giảm giá 💭.
- **Sửa.**
  - Tách logic giá ra hàm thuần, viết unit test bảng (table-driven) cho các case biên: làm tròn, nhiều mã chồng nhau, mã hết hạn.
  - Chuyển các biến thể validation từ E2E xuống component test với MSW.
  - Giữ E2E cho vài luồng xương sống: đăng nhập, thêm vào giỏ, thanh toán.
  - Áp quy tắc của Fowler: mỗi lỗi lọt phải có một test ở tầng thấp nhất tái hiện được nó trước khi sửa.

```ts
// Unit test bảng cho logic giá: rẻ, nhanh, nhiều case biên.
import { describe, test, expect } from 'vitest';
import { totalWithDiscount } from './pricing';

describe('totalWithDiscount', () => {
  test.each([
    { items: [100_000], codes: [], want: 100_000 },
    { items: [100_000], codes: ['GIAM10'], want: 90_000 },
    { items: [99_999], codes: ['GIAM10'], want: 89_999 },        // làm tròn xuống tới đồng
    { items: [100_000], codes: ['GIAM10', 'GIAM10'], want: 90_000 }, // không chồng cùng mã
  ])('$items với $codes → $want', ({ items, codes, want }) => {
    expect(totalWithDiscount(items, codes)).toBe(want);
  });
});
```

- **Kiểm lại.** Thời gian CI giảm, số test flaky giảm, và chỉ số quan trọng nhất: lỗi production loại "tính giá" không tái diễn. Theo dõi tỉ lệ lỗi lọt theo loại qua vài sprint 💭.

### Câu hỏi hay gặp

**H1. Pyramid hay trophy, bạn chọn cái nào?**
Cả hai là mô hình để nghĩ, không phải tỉ lệ để tuân thủ. Tôi bắt đầu từ danh sách rủi ro, đặt mỗi rủi ro vào tầng rẻ nhất bắt được nó. Ở frontend kết quả thường giống trophy: static mạnh, integration dày, E2E mỏng cho luồng xương sống 💭.
- *Hỏi dồn:* "Vậy unit test có còn cần?" → Có, cho logic thuần nhiều nhánh (giá, ngày giờ, parser), nơi tổ hợp case quá nhiều để đi qua UI.

**H2. Định nghĩa "unit" và "integration" ở frontend?**
Theo Kent C. Dodds: unit là một hàm, class, object có logic, test với phụ thuộc không có hoặc đã mock. Integration là nhiều unit cùng chạy. Một component render cùng hook, store thật và mạng mock ở tầng request được xếp vào integration.
- *Hỏi dồn:* "Mock bao nhiêu thì vẫn là integration?" → Mock ở biên hệ thống (mạng, thời gian, trình duyệt thiếu API), không mock module của chính mình. Mỗi mock là một chỗ test có thể nói dối 💭.

**H3. Lỗi lọt production, bạn viết test thế nào?**
Viết test ở tầng thấp nhất tái hiện được lỗi, chạy thấy đỏ, rồi mới sửa. Nếu chỉ E2E tái hiện được thì hỏi vì sao tầng dưới không thấy: thường là logic đang dính vào UI, cần tách ra.
- *Hỏi dồn:* "Lỗi chỉ xảy ra với dữ liệu production?" → Rút gọn dữ liệu thành fixture tối thiểu, bỏ thông tin cá nhân, đưa vào unit test.

### Bẫy và đánh đổi

- Đặt chỉ tiêu "70/20/10" rồi đếm test: tối ưu con số thay vì tối ưu tự tin 💭.
- Viết cùng một kiểm tra ở cả ba tầng: tốn gấp ba công bảo trì, không thêm tự tin.
- Chỉ viết E2E vì "giống người dùng nhất": chậm, flaky, và khi đỏ thì không chỉ ra lỗi nằm đâu.
- Chỉ viết unit với mock dày đặc: xanh hết mà app không chạy, vì các mảnh không khớp nhau.
- Chi phí bảo trì là một phần chi phí của test. Test vỡ mỗi lần refactor là test đắt, dù nó chạy nhanh 💭.

### Đọc sâu

- [Martin Fowler: The Practical Test Pyramid](https://martinfowler.com/articles/practical-test-pyramid.html)
- [Kent C. Dodds: The Testing Trophy and Testing Classifications](https://kentcdodds.com/blog/the-testing-trophy-and-testing-classifications)

---

## 2. Test double và mock module

### Cốt lõi

**Test double** (vật thay thế trong test) là tên chung cho thứ đứng thay phụ thuộc thật. Hay gặp nhất:
- **Stub**: trả giá trị dựng sẵn, không quan tâm được gọi thế nào.
- **Spy**: ghi lại lời gọi (đối số, số lần) để kiểm sau. `vi.spyOn(obj, 'm')` bọc phương thức thật, mặc định vẫn gọi hàm gốc.
- **Mock**: double có kỳ vọng về cách được gọi. Trong Vitest và Jest, `vi.fn()` / `jest.fn()` vừa là spy vừa là stub.
- **Fake**: một bản cài đặt chạy được nhưng đơn giản: IndexedDB trong bộ nhớ, server MSW.

Vitest có ba cấp "dọn" mock, và cách đặt tên dễ gây nhầm:
- `mockClear()`: xóa lịch sử gọi, giữ implementation.
- `mockReset()`: xóa lịch sử và reset implementation. Ở **Vitest**, `vi.fn(impl)` reset về `impl`, còn `vi.fn()` về hàm trả `undefined`. Ở **Jest 30**, `mockReset()` thay implementation bằng hàm rỗng trả `undefined`. Cùng tên mà khác hành vi: chuyển từ Jest sang Vitest cần để ý.
- `mockRestore()`: như reset, cộng trả lại descriptor gốc cho object bị `spyOn`.

`vi.restoreAllMocks()` chỉ trả lại hàm gốc cho spy tạo bằng `vi.spyOn`, không xóa lịch sử, không reset implementation. Từ Vitest 5, `clearMocks` mặc định là `true`, tức lịch sử gọi được xóa trước mỗi test.

**Mock module** (`vi.mock`) thay cả một module trong registry. Hai điều phải hiểu:
1. `vi.mock` được **hoist** (kéo) lên đầu file, chạy trước mọi `import`. Factory không đọc được biến khai báo ở top-level, trừ khi biến đó tạo bằng `vi.hoisted`.
2. Mock module thay **binding được export**, không thay lời gọi *bên trong* module. Nếu `total()` gọi `getPrice()` trong cùng file, mock `getPrice` ở ngoài không ảnh hưởng `total()`.

### Sơ đồ

```mermaid
flowchart TD
  T["File test"] --> H["vi.mock được hoist lên đầu file"]
  H --> I["import module đã bị thay"]
  I --> F{"Factory đọc biến top-level?"}
  F -->|"Có, biến thường"| ERR["ReferenceError: Cannot access before initialization"]
  F -->|"Biến tạo bằng vi.hoisted"| OK["Chạy được"]
  OK --> P{"Partial mock với importOriginal?"}
  P -->|"Có"| B["Chỉ export bị thay. Lời gọi nội bộ trong module vẫn đi tới hàm thật"]
  P -->|"Không"| ALL["Mọi export lấy từ factory"]
```

### Tình huống thực chiến

**Câu đố (đã chạy).** Module `dep.ts`:

```ts
export const getPrice = () => 100;
export const tax = () => 10;
export const total = () => getPrice() + tax();
```

Test partial mock:

```ts
import { test, vi } from 'vitest';
import { getPrice, total } from './dep';
vi.mock('./dep', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./dep')>();
  return { ...mod, getPrice: vi.fn(() => 1) };
});
test('partial mock', () => { console.log('getPrice', getPrice(), 'total', total()); });
```

Output thật: `getPrice 1 total 110`. Mock có tác dụng với lời gọi từ file test, nhưng `total()` vẫn gọi `getPrice` gốc trong module. Muốn kiểm `total` với giá khác thì đưa giá vào làm tham số, hoặc tách `getPrice` sang module riêng 💭.

**Câu đố 2 (đã chạy).** Biến top-level trong factory:

```ts
const mockGetPrice = vi.fn(() => 7);
vi.mock('./dep', () => ({ getPrice: mockGetPrice }));
```

Output thật: suite fail với `ReferenceError: Cannot access 'mockGetPrice' before initialization`, kèm lời nhắc của Vitest "make sure there are no top level variables inside, since this call is hoisted to top of the file". Cách sửa (đã chạy, in `getPrice 7` rồi `after 9` sau `mockReturnValue(9)`):

```ts
const { mockGetPrice } = vi.hoisted(() => ({ mockGetPrice: vi.fn(() => 7) }));
vi.mock('./dep', () => ({ getPrice: mockGetPrice }));
```

**Câu đố 3 (đã chạy).** `restoreAllMocks` và `resetAllMocks`:

```ts
const obj = { greet: () => 'real' };
const spy = vi.spyOn(obj, 'greet').mockReturnValue('spy');
const fn = vi.fn(() => 'impl');
fn(); obj.greet();
vi.restoreAllMocks();
// obj.greet() = 'real', fn() = 'impl', fn.mock.calls.length = 2
vi.resetAllMocks();
// fn() = 'impl', fn.mock.calls.length = 1
```

`restoreAllMocks` trả `obj.greet` về hàm thật nhưng không đụng `vi.fn` và không xóa lịch sử (vẫn 2 lời gọi). `resetAllMocks` xóa lịch sử, và vì `fn` tạo bằng `vi.fn(impl)` nên reset về `impl` chứ không về `undefined`.

**Tình huống thật: test suite "xanh mà sai" sau khi gom mock vào `setupFiles`.**

- **Đo.** Chạy riêng từng file test (`vitest run path/to/file`) và chạy cả bộ với thứ tự ngẫu nhiên (`--sequence.shuffle.tests`, ghi lại `--sequence.seed`). Test xanh khi chạy riêng mà đỏ khi chạy chung, hoặc ngược lại, là dấu hiệu rò state.
- **Khoanh vùng.** Tìm mock đặt implementation trong một test (`mockReturnValue`) mà không dọn, và `vi.stubGlobal` / `vi.stubEnv` không được hoàn tác.
- **Sửa.** Bật cấu hình dọn tự động phù hợp (`restoreMocks`, `unstubGlobals`, `unstubEnvs`), và đặt mock theo test thay vì trong setup chung. Với global và biến môi trường, dùng `vi.stubGlobal` / `vi.stubEnv` thay vì gán trực tiếp, vì gán trực tiếp thì `unstubAll…` không hoàn tác được.
- **Kiểm lại.** Chạy shuffle với vài seed khác nhau trên CI theo lịch 💭.

### Câu hỏi hay gặp

**H1. Khi nào mock, khi nào không?**
Mock ở biên hệ thống: mạng, thời gian, ngẫu nhiên, API trình duyệt mà môi trường test thiếu, SDK bên thứ ba. Không mock module của chính mình chỉ để test "cô lập", vì khi đó test xác nhận lại implementation chứ không xác nhận hành vi 💭.
- *Hỏi dồn:* "Mock một hook gọi API thì sao?" → Test vẫn xanh khi hook gửi sai tham số. Mock ở tầng request (MSW) để hook thật chạy (xem [React §11](react.md#11-testing)).

**H2. `vi.mock` và `vi.doMock` khác nhau gì?**
`vi.mock` được hoist lên đầu file, áp cho cả import tĩnh. `vi.doMock` không hoist, đọc được biến trong scope, nhưng chỉ áp cho lần `import()` động kế tiếp, không áp cho module đã import tĩnh.
- *Hỏi dồn:* "Từ Vitest 5 gọi `vi.mock` trong thân test thì sao?" → Ném lỗi thay vì cảnh báo như trước.

**H3. Vì sao mock một export mà hàm khác trong cùng module không thấy?**
Mock thay binding mà module *khác* import vào. Lời gọi nội bộ trong module tham chiếu thẳng tới hàm cục bộ, không đi qua registry module. Xem câu đố 1.
- *Hỏi dồn:* "Có cách nào ép không?" → Có vài mẹo (gọi qua object export), nhưng đó là tín hiệu thiết kế: đưa phụ thuộc vào qua tham số thì test và code đều sạch hơn 💭.

### Bẫy và đánh đổi

- Tin rằng `mockReset` giống nhau ở Jest và Vitest. Ở Vitest, `vi.fn(impl)` reset về `impl`.
- Kiểm `toHaveBeenCalledWith` cho mọi lời gọi nội bộ: test khóa cứng cách cài đặt, đổi thứ tự gọi là vỡ.
- Mock trả dữ liệu sai hình dạng so với API thật: test xanh, production đỏ. Sinh kiểu hoặc dùng contract test (mục 4).
- Gán `globalThis.fetch = …` trực tiếp: không có cách hoàn tác tự động, rò sang test khác.
- Mock quá ít cũng có giá: gọi mạng thật trong unit test làm test chậm và flaky.

### Đọc sâu

- [Vitest: vi (vi.mock, vi.hoisted, vi.doMock, restoreAllMocks)](https://vitest.dev/api/vi)
- [Vitest: Mock functions (mockClear, mockReset, mockRestore)](https://vitest.dev/api/mock)
- [Jest: Mock Function API](https://jestjs.io/docs/mock-function-api)

---

## 3. Thời gian, async và race condition

### Cốt lõi

Code frontend đầy thời gian: debounce, retry có backoff, hết phiên sau 15 phút, toast tự ẩn. Chờ thời gian thật trong test làm test chậm và flaky. **Fake timers** (đồng hồ giả) thay `setTimeout`, `setInterval`, `Date`… bằng bản điều khiển được, và thời gian chỉ trôi khi bạn bảo nó trôi.

Trong Vitest:
- `vi.useFakeTimers()` giả timer và `Date`. Tài liệu Vitest ghi `nextTick` và `queueMicrotask` **không** bị giả trừ khi thêm vào `toFake`. Thí nghiệm dưới đây cho thấy `performance.now()` và `setImmediate` có bị giả. Từ Vitest 5, `Temporal` cũng bị giả mặc định.
- `vi.advanceTimersByTime(ms)` chạy đồng bộ các timer đến hạn trong khoảng đó.
- `vi.advanceTimersByTimeAsync(ms)` làm việc tương tự nhưng **xả microtask** giữa các bước. Đây là khác biệt quyết định khi code có `await` trước khi hẹn giờ.
- `vi.runAllTimers()` chạy tới khi hết timer, kể cả timer mới sinh. Với `setInterval` vô hạn, nó dừng sau 10 000 timer và ném lỗi.
- `vi.runOnlyPendingTimers()` chỉ chạy các timer đang chờ lúc gọi, không chạy timer chúng sinh ra.
- `vi.waitFor` thử lại callback tới khi hết ném lỗi, mặc định timeout 1000 ms, mỗi lần cách 50 ms. Khi đang dùng fake timers, nó tự tiến đồng hồ trước mỗi lần thử.

**Race condition** (điều kiện tranh chấp) ở frontend thường là: hai request bay song song, response cũ về sau và ghi đè kết quả mới. Test được race condition nghĩa là **điều khiển được thứ tự response**, không phải "chạy nhiều lần mong nó lộ ra".

### Sơ đồ

```mermaid
sequenceDiagram
  participant T as Test
  participant C as Code
  participant MQ as Microtask queue
  participant FT as Fake timers
  T->>C: gọi retryLater, không await
  C->>MQ: await Promise.resolve
  Note over FT: Chưa có timer nào được hẹn
  T->>FT: advanceTimersByTime 1000, đồng bộ
  FT-->>T: không có gì đến hạn, spy chưa được gọi
  MQ->>C: tiếp tục sau await
  C->>FT: setTimeout 1000
  T->>FT: advanceTimersByTimeAsync 1000
  FT->>MQ: xả microtask trước mỗi bước
  FT->>C: timer đến hạn, gọi fn
  C-->>T: spy được gọi 1 lần
```

### Tình huống thực chiến

**Câu đố (đã chạy).** Đoán số lần `spy` được gọi:

```ts
async function retryLater(fn: () => Promise<string>) {
  await Promise.resolve();               // một bước async trước khi hẹn giờ
  return new Promise<string>((r) => setTimeout(() => fn().then(r), 1000));
}

test('A', async () => {
  vi.useFakeTimers();
  const spy = vi.fn(async () => 'ok');
  retryLater(spy);
  vi.advanceTimersByTime(1000);
  console.log('sync advance, calls =', spy.mock.calls.length);
  await vi.advanceTimersByTimeAsync(1000);
  console.log('after async advance, calls =', spy.mock.calls.length);
});
```

Output thật: `sync advance, calls = 0`, rồi `after async advance, calls = 1`. Lúc gọi `advanceTimersByTime` đồng bộ, `setTimeout` chưa được hẹn vì code còn kẹt sau `await` trong hàng microtask. Bản async xả microtask trước, nên timer được hẹn rồi chạy. Quy tắc: **code có `await` thì dùng biến thể `…Async`** 💭.

**Các hành vi khác cùng thí nghiệm (đã chạy):**
- `vi.setSystemTime(new Date('2026-12-31T23:59:59Z'))` rồi `new Date().toISOString()` cho đúng `2026-12-31T23:59:59.000Z`.
- Tiến 1000 ms thì cả `Date.now()` lẫn `performance.now()` đều tăng đúng 1000.
- `queueMicrotask` vẫn chạy bình thường mà không cần tiến đồng hồ. `setImmediate` thì không chạy cho tới khi gọi `vi.runAllTimers()`.
- `setInterval(() => {}, 100)` rồi `vi.runAllTimers()` ném `Aborting after running 10000 timers, assuming an infinite loop!`
- Timer A hẹn timer B: `runOnlyPendingTimers()` lần đầu chỉ chạy A, lần hai mới chạy B.
- `vi.waitFor` với callback luôn ném lỗi: thất bại sau khoảng 1007 ms.

**Tình huống thật: ô tìm kiếm thỉnh thoảng hiện kết quả của từ khóa cũ.**

- **Đo.** Lỗi chỉ thấy khi mạng chậm và gõ nhanh. Ghi lại bằng Network panel với throttling: request `q=a` gửi trước nhưng về sau request `q=ab`.
- **Khoanh vùng.** Handler `input` gọi fetch rồi gán thẳng kết quả, không kiểm response có còn là mới nhất không.
- **Sửa.** Chỉ nhận response của request mới nhất (đếm id hoặc `AbortController` hủy request cũ), và viết test **điều khiển thứ tự response**. Với MSW (đã chạy, kết quả `shown = ab`):

```ts
test('race: response cũ về sau không được ghi đè', async () => {
  server.use(http.get('https://api.test/search', async ({ request }) => {
    const q = new URL(request.url).searchParams.get('q')!;
    await delay(q === 'a' ? 50 : 5); // 'a' gửi trước nhưng về sau
    return HttpResponse.json({ q });
  }));
  const s = makeSearch();           // bỏ response có id cũ
  await Promise.all([s.search('a'), s.search('ab')]);
  expect(s.shown).toBe('ab');
});
```

  Muốn chắc chắn hơn nữa thì thay `delay` bằng promise do test tự resolve theo thứ tự mong muốn, khi đó không phụ thuộc vào số mili giây 💭.
- **Kiểm lại.** Bỏ dòng `if (id === latest)` trong code: test phải đỏ. Một test race mà vẫn xanh khi bỏ phần sửa là test không kiểm gì.

**Bẫy ở tầng E2E (đã chạy).** Cùng lỗi race, viết bằng Playwright, response `q=a` trễ 600 ms, `q=ab` trễ 50 ms, code không bỏ response cũ:

```ts
await page.getByLabel('Tìm').pressSequentially('ab');
await expect(page.locator('#out')).toHaveText('ab');   // PASS
await page.waitForTimeout(800);
console.log(await page.locator('#out').textContent()); // in ra: a
```

Test **pass** vì `toHaveText` thấy `ab` trong khoảnh khắc, rồi response cũ về sau ghi đè thành `a`. Assertion chờ-cho-tới-khi-đúng không chứng minh trạng thái *cuối* là đúng. Muốn bắt race ở E2E thì phải chờ mọi request xong (ví dụ chờ response của request chậm) rồi mới kiểm 💭.

### Câu hỏi hay gặp

**H1. `advanceTimersByTime` và `advanceTimersByTimeAsync` khác gì?**
Bản đồng bộ chỉ chạy timer đang có. Bản async xả microtask giữa các bước, nên timer hẹn sau một `await` cũng được chạy. Code có promise thì dùng bản async.
- *Hỏi dồn:* "Dùng fake timers với user-event?" → Truyền `advanceTimers: vi.advanceTimersByTime` vào `userEvent.setup`, nếu không `user.type` treo (xem [React §11](react.md#11-testing)).

**H2. `runAllTimers` hay `runOnlyPendingTimers`?**
`runAllTimers` chạy tới khi không còn timer, với `setInterval` hay timer tự hẹn lại thì nó ném lỗi sau 10 000 timer. `runOnlyPendingTimers` chạy đúng một "lượt", hợp với polling và retry. Rõ ràng nhất là `advanceTimersByTime` với số cụ thể khớp đặc tả ("sau 15 phút thì hết phiên") 💭.
- *Hỏi dồn:* "Test 'hết phiên' trong E2E?" → Playwright có `page.clock`: `install()` rồi `fastForward('15:00')` (đã chạy: text đổi thành "Hết phiên" ngay, không chờ 15 phút thật).

**H3. Test race condition thế nào cho ổn định?**
Điều khiển thứ tự response: handler MSW hay `page.route` có độ trễ khác nhau, tốt hơn nữa là promise do test resolve. Rồi kiểm trạng thái cuối, sau khi mọi request đã xong. Và kiểm ngược: bỏ phần sửa thì test phải đỏ.
- *Hỏi dồn:* "Sao không chạy 100 lần?" → Chạy lặp chỉ tăng xác suất thấy lỗi, không chứng minh lỗi đã hết. Dùng lặp (`--repeat-each`) để *phát hiện* flaky, không dùng để *chứng minh* đúng.

### Bẫy và đánh đổi

- Quên `vi.useRealTimers()` trong `afterEach`: fake timers rò sang test khác, test sau treo khó hiểu.
- Fake timers với thư viện dùng `setImmediate` hoặc `performance.now()` bên trong: các API này cũng bị giả (thí nghiệm trên), có thể làm thư viện treo. Giới hạn bằng `toFake` khi cần.
- `await new Promise(r => setTimeout(r, 500))` trong test để "chờ cho chắc": chậm và vẫn flaky. Chờ điều kiện, không chờ thời gian.
- Assertion tự retry bắt được trạng thái trung gian đúng rồi pass, trong khi trạng thái cuối sai (thí nghiệm Playwright ở trên).
- Fake timers không giả mạng: response MSW có `delay()` vẫn dùng thời gian thật, trừ khi bạn tự điều khiển.

### Đọc sâu

- [Vitest: Fake timers](https://vitest.dev/guide/mocking/timers) · [Vitest: vi.useFakeTimers, vi.waitFor](https://vitest.dev/api/vi)
- [Playwright: Clock](https://playwright.dev/docs/clock)

---

## 4. Mock mạng và contract test

### Cốt lõi

**MSW** (Mock Service Worker) chặn request ở tầng mạng. Trong trình duyệt nó dùng Service Worker, trong Node nó thay các module phát request (`server.close()` được tài liệu mô tả là "khôi phục các module phát request gốc"). Ứng dụng gọi `fetch` như thật, không biết mình đang bị mock, nên một bộ handler dùng được cho test Node, test trình duyệt, Storybook và dev server 💭.

Vòng đời chuẩn với Vitest:
- `beforeAll(() => server.listen())`
- `afterEach(() => server.resetHandlers())`: bỏ handler thêm trong test, về bộ ban đầu.
- `afterAll(() => server.close())`

`server.use(...)` **chèn handler lên đầu** danh sách cho test hiện tại, dùng để dựng ca lỗi (500, timeout) mà không đổi bộ handler chung.

Request **không có handler** thì sao? Ở MSW 3, tùy chọn của `listen()` tên là `onUnhandledFrame` (các bài viết về MSW 2 dùng tên `onUnhandledRequest`, bản 3.0.10 không còn tên này). Mặc định là `"warn"`: in cảnh báo rồi **cho request đi ra mạng thật**. Trong test nên đặt `"error"`, để quên handler là test đỏ chứ không âm thầm gọi ra ngoài 💭.

**Contract test** (kiểm thử hợp đồng) trả lời câu hỏi mock không trả lời được: *mock có còn giống API thật không?* Pact mô tả nó là kỹ thuật kiểm một điểm tích hợp, trong đó mỗi bên được kiểm riêng xem thông điệp có khớp hợp đồng chung không. Pact theo kiểu **consumer-driven** (bên dùng dẫn dắt):
1. Test của frontend (consumer) mô tả request nó gửi và phần response nó cần. Chạy test sinh ra file hợp đồng (pact file).
2. Backend (provider) chạy lại các cặp request/response đó trên code thật của mình trong pipeline.
3. Pact Broker lưu ma trận "phiên bản consumer nào đã được kiểm với phiên bản provider nào". `can-i-deploy` đọc ma trận đó: exit code 0 là deploy được, 1 là không.

Chỉ phần API mà consumer thật sự dùng mới được kiểm, nên provider được đổi phần không ai dùng mà không vỡ test.

### Sơ đồ

```mermaid
sequenceDiagram
  participant FE as Test frontend
  participant PM as Pact mock server
  participant BR as Pact Broker
  participant BE as Pipeline backend
  participant CD as Bước deploy
  FE->>PM: gọi API theo kỳ vọng đã khai báo
  PM-->>FE: trả response mẫu
  FE->>BR: publish pact file kèm phiên bản consumer
  BR->>BE: webhook hoặc lịch: cần verify
  BE->>BE: phát lại từng cặp request và response trên code thật
  BE->>BR: publish kết quả verify kèm phiên bản provider
  CD->>BR: can-i-deploy phiên bản X lên production
  BR-->>CD: exit 0 nếu ma trận có cặp đã verify thành công
```

### Tình huống thực chiến

**Câu đố (đã chạy).** Với `setupServer(http.get('https://api.test/user', …))` và `listen()` không tùy chọn, test gọi `fetch('https://api.test/unknown')`. Kết quả thật:
- stderr in `[MSW] Warning: intercepted a request without a matching request handler: • GET https://api.test/unknown`.
- Request đi ra mạng thật và `fetch` ném `fetch failed` với `cause.code = ENOTFOUND`.

Với `listen({ onUnhandledFrame: 'error' })`, MSW in `[MSW] Error: …` và `fetch` cũng ném `fetch failed`. Cũng trong thí nghiệm đó: `server.use()` trả 500 trong một test, test kế tiếp sau `resetHandlers()` lại nhận 200.

**Tình huống thật: frontend xanh hết, lên staging thì màn hình đơn hàng trắng vì backend đổi `total` từ số sang object `{ amount, currency }`.**

- **Đo.** Lỗi runtime `toFixed is not a function`. Test frontend xanh vì handler MSW vẫn trả `total: 120000` theo hình dạng cũ.
- **Khoanh vùng.** Mock không có cơ chế nào biết API đã đổi. Không ai sở hữu "sự thật" về hình dạng response.
- **Sửa.** Hai lớp, chọn theo tổ chức 💭:
  - **Cùng một công ty, biết rõ consumer:** Pact. Test consumer sinh hợp đồng, backend verify trong pipeline, cả hai bên gọi `can-i-deploy` trước khi deploy.
  - **API công khai hoặc có spec OpenAPI làm nguồn sự thật:** sinh kiểu TypeScript từ spec, cho handler MSW dùng kiểu đó, và kiểm response thật ở biên bằng schema runtime (xem [JS runtime §9](js-runtime.md#9-typescript-nâng-cao-runtime-validation-union-strict-satisfies)). Pact lưu ý kiểm hợp đồng chỉ phía provider theo OpenAPI thì không kiểm được consumer gọi provider như thế nào.
- **Kiểm lại.** Đổi kiểu `total` ở backend trên một nhánh: pipeline provider phải đỏ ở bước verify, hoặc `can-i-deploy` phải chặn.

```ts
// Minh họa: handler MSW dùng kiểu sinh từ OpenAPI, đổi spec là tsc báo lỗi ở handler.
import type { components } from './api-types'; // sinh từ openapi.yaml
type Order = components['schemas']['Order'];
export const handlers = [
  http.get('/api/orders/:id', () =>
    HttpResponse.json<Order>({ id: 'o1', total: { amount: 120000, currency: 'VND' } })),
];
```

### Câu hỏi hay gặp

**H1. Vì sao mock ở tầng request tốt hơn mock `fetch` hay mock module API client?**
Code thật (client, interceptor, parse JSON, xử lý lỗi) vẫn chạy. Đổi thư viện HTTP mà không đổi test. Một bộ handler dùng chung cho test, Storybook và dev.
- *Hỏi dồn:* "Khi nào vẫn mock module?" → SDK bên thứ ba không đi qua HTTP (Bluetooth, WebUSB, SDK thanh toán nhúng), nơi không có request để chặn.

**H2. `onUnhandledFrame` nên đặt gì?**
Trong test là `"error"`: quên handler thì đỏ, không gọi ra mạng thật. Mặc định `"warn"` cho request đi qua mạng, test vẫn có thể xanh nhờ may.
- *Hỏi dồn:* "Có request đến analytics, font… làm ồn?" → Dùng hàm tùy chỉnh để bỏ qua theo URL, vẫn báo lỗi phần còn lại.

**H3. Contract test khác E2E với backend thật chỗ nào?**
Contract test kiểm hai bên riêng rẽ, nhanh, chỉ ra bên nào làm vỡ hợp đồng, và chặn deploy theo cặp phiên bản. E2E cần cả hệ thống dựng lên, chậm, và khi đỏ thì không rõ do đâu.
- *Hỏi dồn:* "Pact có thay được E2E?" → Không. Pact kiểm hình dạng và ngữ nghĩa từng cặp request/response, không kiểm luồng nghiệp vụ nhiều bước.

### Bẫy và đánh đổi

- Handler MSW chép tay từ response cũ: trôi dần khỏi API thật. Cần nguồn sự thật (OpenAPI, Pact).
- Để `onUnhandledFrame` mặc định: test gọi ra mạng thật, chậm và flaky.
- Hợp đồng Pact viết quá chặt (khớp chính xác mọi giá trị): vỡ vì đổi dữ liệu mẫu. Khớp theo kiểu và hình dạng 💭.
- Pact cần hạ tầng (Broker, webhook, quy trình hai team). Với API công khai không biết consumer thì không hợp.
- `server.use` trong test mà quên `resetHandlers` ở `afterEach`: handler lỗi rò sang test sau.

### Đọc sâu

- [MSW: Node.js integration](https://mswjs.io/docs/integrations/node) · [MSW: server.use](https://mswjs.io/docs/api/setup-server/use)
- [Pact: Introduction](https://docs.pact.io/) · [Pact: can-i-deploy](https://docs.pact.io/pact_broker/can_i_deploy)

---

## 5. Integration test và component test

### Cốt lõi

Component test ở frontend là integration test thu nhỏ: render một component thật cùng hook, context, store thật, mạng mock ở tầng request, rồi tương tác như người dùng. Testing Library đặt nguyên tắc: test càng giống cách phần mềm được dùng thì càng cho nhiều tự tin. Chi tiết với React (`act`, `findBy…`, cảnh báo act, user-event và fake timers) nằm ở [React §11](react.md#11-testing). Mục này chỉ bàn phần không riêng React: **chọn query** và **chọn môi trường chạy**.

**Thứ tự query** theo Testing Library:
1. Truy vấn mọi người dùng được: `getByRole`, `getByLabelText`, `getByPlaceholderText`, `getByText`, `getByDisplayValue`.
2. Truy vấn ngữ nghĩa: `getByAltText`, `getByTitle`.
3. Test id: `getByTestId`, chỉ khi không khớp được theo role hay text, vì người dùng không thấy và không nghe được nó.

Query theo role kèm `name` có lợi kép: test hành vi, đồng thời kiểm luôn accessible name. Nút mất nhãn là test đỏ. Playwright khuyến nghị cùng thứ tự với `getByRole` đứng đầu, nên kỹ năng này dùng lại được ở E2E.

**Môi trường chạy:**
- **jsdom / happy-dom**: DOM giả lập trong Node. Nhanh, nhưng không có layout, không có CSS thật, không có focus theo Tab.
- **Vitest Browser Mode**: chạy test trong trình duyệt thật qua provider (Playwright hoặc WebdriverIO). Ổn định từ Vitest 4 (bỏ nhãn experimental). Có `toMatchScreenshot` cho visual regression và hỗ trợ trace của Playwright.

### Sơ đồ

```mermaid
flowchart TD
  NEED["Component cần test"] --> L{"Hành vi phụ thuộc layout, CSS, focus, cuộn, API trình duyệt thật?"}
  L -->|"Không"| J["jsdom hoặc happy-dom: nhanh, chạy trong Node"]
  L -->|"Có"| B["Vitest Browser Mode: trình duyệt thật"]
  J --> Q["Query: getByRole kèm name, rồi label, text"]
  B --> Q
  Q --> TID{"Không khớp được role hay text?"}
  TID -->|"Đúng vậy"| T["getByTestId, ghi lý do"]
  TID -->|"Khớp được"| ACT["Tương tác bằng user-event, chờ trạng thái cuối"]
  T --> ACT
  ACT --> NET["Mạng: MSW ở tầng request"]
```

### Tình huống thực chiến

**Component test của dropdown tự chọn hướng mở (lên hoặc xuống theo chỗ trống) luôn xanh, mà trên màn hình nhỏ menu bị cắt.**

- **Đo.** Test trong jsdom kiểm `menu.dataset.placement === 'top'` khi đặt dropdown ở cuối trang, và nó xanh. Trên thiết bị thật thì sai.
- **Khoanh vùng.** jsdom không tính layout: `getBoundingClientRect()` trả toàn số 0, nên code luôn đi một nhánh. Test xanh vì nó vô tình khớp với nhánh đó, và có lẽ test đã được "chỉnh cho xanh" 💭.
- **Sửa.** Chuyển các test phụ thuộc layout sang Vitest Browser Mode (hoặc Playwright component test), đặt viewport cụ thể, kiểm vị trí thật của menu so với viewport. Giữ các test logic còn lại ở jsdom cho nhanh.
- **Kiểm lại.** Đổi viewport sang chiều cao nhỏ: test phải đỏ khi bỏ phần tính hướng mở.

```ts
// Minh họa: test chạy trong Vitest Browser Mode, có layout thật.
import { page } from 'vitest/browser';
test('menu mở lên khi sát đáy viewport', async () => {
  await page.viewport(375, 500);
  render(<Dropdown style={{ position: 'fixed', bottom: 8 }} />);
  await page.getByRole('button', { name: 'Chọn tỉnh' }).click();
  const menu = document.querySelector('[role="listbox"]')!.getBoundingClientRect(); // layout thật
  expect(menu.bottom).toBeLessThanOrEqual(500);
});
```

### Câu hỏi hay gặp

**H1. Vì sao ưu tiên `getByRole` thay vì `data-testid`?**
Vì người dùng và công nghệ hỗ trợ tìm phần tử theo role và tên, không theo test id. Test theo role vỡ khi hành vi đổi (mất nhãn, đổi thẻ `button` thành `div`), không vỡ khi đổi class hay cấu trúc DOM.
- *Hỏi dồn:* "Danh sách 50 dòng, mỗi dòng có nút 'Xóa' giống nhau?" → Khoanh trong dòng trước (`within(row)` ở Testing Library, `filter({ hasText })` ở Playwright) rồi mới lấy nút.

**H2. jsdom hay trình duyệt thật cho component test?**
jsdom cho logic, render, tương tác cơ bản: nhanh, chạy được hàng nghìn test. Trình duyệt thật cho layout, cuộn, focus bằng Tab, `IntersectionObserver`, CSS. Trộn cả hai bằng project riêng trong cấu hình Vitest 💭.
- *Hỏi dồn:* "Browser Mode chậm hơn bao nhiêu?" → Phụ thuộc dự án. Đo trên chính bộ test của mình trước khi chuyển hàng loạt 💭.

**H3. Component test và E2E chồng nhau, xóa bên nào?**
Áp quy tắc đẩy xuống thấp: biến thể validation, trạng thái lỗi, trạng thái rỗng ở component test. E2E chỉ giữ luồng xương sống qua nhiều trang và backend thật.
- *Hỏi dồn:* "Sao không bỏ hẳn E2E?" → Component test không thấy lỗi routing, cấu hình build, cookie, CORS, và chỗ ghép với backend thật.

### Bẫy và đánh đổi

- Test pass trong jsdom vì `getBoundingClientRect()` toàn 0, `offsetWidth` là 0: test kiểm một nhánh code không bao giờ chạy ở production.
- `getByTestId` khắp nơi: dễ viết, nhưng mất lớp kiểm accessible name miễn phí.
- `getByRole` chậm trên cây DOM lớn. Chỉ tối ưu ở chỗ thật sự chậm.
- Snapshot test cả cây DOM: vỡ vì mọi thay đổi nhỏ, rồi người review bấm cập nhật mà không đọc 💭.
- Bọc provider thật (router, store, query client) trong một hàm `renderWithProviders` dùng chung, thay vì mock từng provider.

### Đọc sâu

- [Testing Library: About Queries](https://testing-library.com/docs/queries/about/)
- [Vitest 4.0 (Browser Mode ổn định)](https://vitest.dev/blog/vitest-4)

---

## 6. E2E với Playwright: locator, auto-wait, assertion

### Cốt lõi

Ba cơ chế làm Playwright khác hẳn kiểu "tìm phần tử rồi `sleep`":

**1. Locator lười và nghiêm.** Locator không gắn với một DOM node: mỗi lần thao tác nó tìm lại phần tử, nên DOM render lại giữa hai lần gọi thì vẫn dùng phần tử hiện tại. Locator **strict** (nghiêm): thao tác trên locator khớp nhiều hơn một phần tử thì ném lỗi. `first()`, `last()`, `nth()` vượt qua kiểm tra này nhưng tài liệu không khuyến khích. Thứ tự ưu tiên: `getByRole`, `getByText`, `getByLabel`, `getByPlaceholder`, `getByAltText`, `getByTitle`, `getByTestId`. CSS và XPath "không được khuyến nghị" vì vỡ khi DOM đổi.

**2. Auto-wait (tự chờ) trước thao tác.** Trước mỗi thao tác, Playwright kiểm các điều kiện **actionability** (sẵn sàng thao tác) tùy loại:
- `click`, `check`: Visible, Stable, Receives Events, Enabled, Not Inert.
- `fill`, `clear`: Visible, Enabled, Editable, Not Inert.
- `hover`: Visible, Stable, Receives Events.
- `focus`, `press`, `dispatchEvent`, `setInputFiles`: không kiểm gì.

Visible nghĩa là bounding box khác rỗng và không `visibility:hidden` (`opacity:0` vẫn tính là visible). Stable nghĩa là bounding box giữ nguyên ít nhất hai animation frame liên tiếp. Receives Events nghĩa là phần tử là đích thật của sự kiện chuột ở điểm thao tác, không bị overlay che. Hết timeout mà chưa đạt thì ném `TimeoutError`. `force: true` tắt các kiểm tra không thiết yếu, ví dụ bỏ kiểm Receives Events.

**3. Web-first assertion.** `expect(locator).toHaveText()`, `toBeVisible()`, `expect(page).toHaveURL()` thử lại tới khi đạt hoặc hết timeout (mặc định **5 giây**, đổi bằng `expect.timeout` trong config). Assertion không retry (`toBe`, `toEqual` trên giá trị đã lấy ra) kiểm một lần, nên dễ flaky khi nội dung tải bất đồng bộ. `expect.poll` thử lại một hàm (mặc định 5 giây), `expect(...).toPass()` thử lại cả khối code (mặc định timeout 0, tức không giới hạn).

### Sơ đồ

```mermaid
stateDiagram-v2
  [*] --> Resolve
  Resolve: Tìm lại phần tử theo locator
  Resolve --> Strict
  Strict: Đếm số phần tử khớp
  Strict --> Error: nhiều hơn 1, strict mode violation
  Strict --> Resolve: 0 phần tử, chờ rồi thử lại
  Strict --> Checks: đúng 1
  Checks: Visible, Stable, Enabled, Receives Events
  Checks --> Resolve: chưa đạt, thử lại
  Checks --> Act: đạt hết
  Act: Thực hiện click
  Checks --> Timeout: hết timeout
  Timeout --> [*]
  Error --> [*]
  Act --> [*]
```

### Tình huống thực chiến

**Câu đố (đã chạy, Playwright 1.65.1, Chromium).** Năm hành vi cần nói được:

```ts
// 1. Nút disabled, 700 ms sau mới enabled.
await page.getByRole('button', { name: 'Lưu' }).click();
// → click tự chờ (~0,9 s), handler chạy. Không cần waitForTimeout.

// 2. Overlay trong suốt phủ màn hình, 600 ms sau bị gỡ.
await page.getByRole('button', { name: 'Gửi' }).click();
// → click chờ (~0,9 s) tới khi overlay biến mất.

// 3. Overlay không bao giờ biến mất.
await page.getByRole('button', { name: 'Gửi' }).click({ timeout: 1500 });
// → "locator.click: Timeout 1500ms exceeded."
//   call log: "<div id="ov"></div> intercepts pointer events", "retrying click action"

// 4. Hai nút cùng tên "Xóa".
await page.getByRole('button', { name: 'Xóa' }).click();
// → "strict mode violation: getByRole('button', { name: 'Xóa' }) resolved to 2 elements"

// 5. Text đổi từ "Đang tải" sang "Xong" sau 500 ms.
await page.locator('#s').textContent();            // → "Đang tải" (lấy một lần)
await expect(page.locator('#s')).toHaveText('Xong'); // → pass, tự chờ
```

Bài học: đọc call log của lỗi timeout trước khi đoán. Nó nói thẳng điều kiện nào không đạt, ở đây là "intercepts pointer events" (overlay, cookie banner, toast che nút).

**Tình huống thật: suite E2E đầy `waitForTimeout(2000)`, vẫn đỏ ngẫu nhiên, và chạy chậm.**

- **Đo.** Đếm `waitForTimeout`, `isVisible()` trong `if`, `expect(await x.textContent()).toBe(...)`, và selector CSS dài. Bật `trace: 'on-first-retry'` để có trace cho mỗi lần fail.
- **Khoanh vùng.** Mở trace của các lần fail. Hầu hết rơi vào hai nhóm: assertion lấy giá trị một lần khi dữ liệu chưa về, và click trúng overlay đang mờ dần.
- **Sửa.**

```ts
// Trước
await page.waitForTimeout(2000);
expect(await page.locator('.order-list > div:nth-child(1) .status').textContent()).toBe('Đã giao');

// Sau
const row = page.getByRole('row').filter({ hasText: 'DH-1024' });
await expect(row.getByRole('cell', { name: 'Đã giao' })).toBeVisible();
```

  Bật rule `@typescript-eslint/no-floating-promises` (tài liệu Playwright khuyên dùng) để bắt thiếu `await` trước `expect` và thao tác.
- **Kiểm lại.** Chạy `--repeat-each=20` trên các file đã sửa. Không còn `waitForTimeout` trong code test (chặn bằng lint 💭). Thời gian suite giảm vì không còn chờ cố định.

### Câu hỏi hay gặp

**H1. Auto-wait của Playwright chờ những gì?**
Tùy thao tác. Với `click`: phần tử visible, stable (bounding box giữ nguyên hai animation frame), enabled, không inert, và nhận được sự kiện (không bị phần tử khác che). Với `fill`: visible, enabled, editable. `focus`, `press` không kiểm gì.
- *Hỏi dồn:* "Khi nào dùng `force: true`?" → Gần như không bao giờ trong test hành vi. Nó bỏ kiểm "nhận sự kiện", tức có thể click xuyên qua overlay mà người dùng thật không click được 💭.

**H2. Vì sao `expect(await loc.textContent()).toBe(x)` flaky còn `await expect(loc).toHaveText(x)` thì không?**
Cái đầu lấy text đúng một lần, rồi so. Cái sau là web-first assertion: thử lại tới khi khớp hoặc hết 5 giây.
- *Hỏi dồn:* "Quên `await` trước `expect(locator)` thì sao?" → Đã chạy với 1.65.1: test fail với "Test ended" vì assertion chưa xong khi test kết thúc. Tuy vậy vẫn nên chặn bằng `no-floating-promises`, đừng dựa vào runtime.

**H3. Locator khớp 2 phần tử thì sao? Có nên dùng `.first()`?**
Thao tác ném "strict mode violation". `.first()` làm im lỗi nhưng chọn mù, và test sẽ click sai khi thứ tự đổi. Hãy khoanh vùng: `filter({ hasText })`, `filter({ has })`, hoặc locator trong locator.
- *Hỏi dồn:* "`getByTestId` đọc thuộc tính nào?" → `data-testid` mặc định, đổi bằng `testIdAttribute`.

### Bẫy và đánh đổi

- `waitForTimeout` để "đợi cho chắc": chậm, và vẫn flaky khi máy CI chậm hơn.
- `isVisible()` không chờ: `if (await btn.isVisible())` là rẽ nhánh theo một khoảnh khắc.
- Selector CSS theo cấu trúc DOM: vỡ khi đổi layout, không nói được test kiểm cái gì.
- Assertion tự retry có thể pass ở trạng thái trung gian (xem thí nghiệm race ở mục 3).
- Tăng timeout toàn cục để "chữa" flaky: che vấn đề, làm test fail chậm hơn.

### Đọc sâu

- [Playwright: Auto-waiting (Actionability)](https://playwright.dev/docs/actionability)
- [Playwright: Locators](https://playwright.dev/docs/locators)
- [Playwright: Assertions](https://playwright.dev/docs/test-assertions)

---

## 7. Flaky test: điều tra và phòng ngừa

### Cốt lõi

**Flaky test** (test chập chờn) là test lúc xanh lúc đỏ trên cùng code. Playwright định nghĩa cụ thể: khi bật retries, test fail lần đầu mà pass ở lần retry được xếp là **flaky**. Pass ngay lần đầu là passed, fail mọi lần là failed. Mặc định Playwright **không** retry. Khi một test fail, Playwright bỏ cả worker process cùng trình duyệt và khởi động worker mới, nên lần retry chạy trên môi trường sạch.

Nguồn gốc flaky ở frontend gom lại thành vài nhóm 💭:
- **Thời gian**: chờ cố định, assertion không retry, animation, debounce.
- **Thứ tự và chia sẻ state**: test phụ thuộc test trước, dữ liệu dùng chung trên server, mock rò.
- **Môi trường**: máy CI chậm hơn, font khác, múi giờ, locale.
- **Bên ngoài**: API bên thứ ba, mạng thật, dữ liệu staging bị người khác sửa.

**Isolation** (cô lập) ở Playwright: mỗi test chạy trong một **browser context** riêng, giống một hồ sơ ẩn danh, với cookie, local storage, session storage riêng. Context tạo nhanh và rẻ. Nhưng isolation phía trình duyệt **không** cô lập dữ liệu phía server: hai test chạy song song cùng sửa giỏ hàng của một tài khoản vẫn giẫm chân nhau.

**Test data** (dữ liệu test): Playwright khuyên "chỉ test thứ bạn kiểm soát" và "kiểm soát dữ liệu" khi có database. Hai mẫu chuẩn:
- **Tạo dữ liệu qua API** trong test hoặc hook bằng `request` fixture (`APIRequestContext`), dọn trong `afterAll`. `page.request` dùng chung cookie với browser context, còn `apiRequest.newContext()` có kho cookie riêng.
- **Mỗi worker một tài khoản** khi test sửa state phía server: fixture `storageState` theo phạm vi worker, đánh số theo `testInfo.parallelIndex`. Đăng nhập dùng chung thì làm trong một **setup project**, lưu `storageState` vào `playwright/.auth` và đưa thư mục này vào `.gitignore`, vì file chứa cookie nhạy cảm.

**Trace viewer** là công cụ điều tra chính. Tài liệu Playwright khuyên dùng trace thay vì video và screenshot để gỡ lỗi CI. Trace có: từng action kèm DOM snapshot trước, trong và sau, film strip, source, call log, console, network, lỗi. Cấu hình thường dùng trên CI là `trace: 'on-first-retry'` cộng `retries: 1`. Mở bằng `npx playwright show-trace trace.zip` hoặc kéo vào trace.playwright.dev, nơi trace được nạp trong trình duyệt và không gửi dữ liệu đi.

### Sơ đồ

```mermaid
flowchart TD
  F["Test đỏ trên CI, xanh ở máy"] --> TR["Mở trace của lần fail"]
  TR --> K{"Call log và snapshot nói gì?"}
  K -->|"intercepts pointer events"| OV["Overlay, toast, cookie banner che: chờ nó biến mất hoặc đóng nó"]
  K -->|"Assertion thấy dữ liệu cũ"| WF["Đổi sang web-first assertion, chờ đúng response"]
  K -->|"Dữ liệu lạ, đã bị test khác sửa"| ISO["Cô lập dữ liệu: tạo qua API, mỗi worker một tài khoản"]
  K -->|"Request ra dịch vụ ngoài chậm"| RT["Mock bằng page.route"]
  K -->|"Không rõ"| REP["--repeat-each, --workers=1, shuffle để tái hiện"]
  OV --> V["Kiểm lại: --repeat-each=50 trên CI"]
  WF --> V
  ISO --> V
  RT --> V
  REP --> K
  V --> Q{"Vẫn flaky?"}
  Q -->|"Có"| QUAR["Cách ly: đánh dấu fixme, có ticket và hạn"]
  Q -->|"Không"| DONE["Xong, theo dõi tỉ lệ flaky"]
```

### Tình huống thực chiến

**Câu đố (đã chạy).** Config `retries: 1`, test fail khi `testInfo.retry === 0`:

```ts
test('flaky giả lập', async ({}, testInfo) => {
  expect(testInfo.retry).toBe(1);
});
```

Output thật: lần đầu `x`, lần retry `ok`, báo cáo cuối có dòng `1 flaky`. Exit code của lệnh là **0**, tức CI vẫn xanh. Chạy lại với `--fail-on-flaky-tests` thì exit code là **1**. Đây là chỗ retries trở thành tấm thảm che bụi: nếu không theo dõi số flaky, nó tích dần mà không ai thấy 💭.

**Tình huống thật: 5% lượt chạy CI đỏ ở test "đổi địa chỉ giao hàng", rerun thì xanh.**

- **Đo.** Lấy báo cáo vài chục lượt chạy, lọc test flaky, đếm theo tên test. Mở trace của các lần fail.
- **Khoanh vùng.** Trace cho thấy danh sách địa chỉ có thêm một dòng lạ. Chạy `--workers=1` thì không bao giờ fail, `--repeat-each=30 --workers=4` thì fail đều. Nguyên nhân: mọi test dùng chung một tài khoản QA, test "thêm địa chỉ" chạy song song làm lệch dữ liệu.
- **Sửa.**

```ts
// Minh họa: mỗi worker một tài khoản, tạo dữ liệu qua API thay vì qua UI.
export const test = base.extend<{}, { account: Account }>({
  account: [async ({}, use, workerInfo) => {
    const acc = await createTestAccount(`qa-${workerInfo.parallelIndex}`); // gọi API nội bộ
    await use(acc);
    await deleteTestAccount(acc.id);
  }, { scope: 'worker' }],
});

test('đổi địa chỉ giao hàng', async ({ page, request, account }) => {
  await request.post('/api/test/addresses', { data: { userId: account.id, line: '1 Lê Lợi' } });
  // … đăng nhập bằng account, thao tác UI, kiểm kết quả
});
```

- **Kiểm lại.** `--repeat-each=50 --workers=4` xanh hết. Đặt `--fail-on-flaky-tests` cho nhánh chính sau khi suite đã sạch, để flaky mới đỏ ngay chứ không âm thầm qua 💭.

### Câu hỏi hay gặp

**H1. Có nên bật retries trên CI?**
Có, với `retries: 1` hoặc 2 và `trace: 'on-first-retry'`, để có trace của lần fail và để một lỗi hạ tầng hiếm không chặn cả team. Nhưng phải theo dõi số test flaky trong báo cáo và có quy trình xử lý. Retry không phải là sửa 💭.
- *Hỏi dồn:* "Làm sao để flaky không tích lũy?" → `--fail-on-flaky-tests` trên nhánh chính, hoặc dashboard đếm flaky theo test, cộng quy tắc cách ly có hạn.

**H2. Browser context cô lập những gì, không cô lập những gì?**
Cô lập cookie, local storage, session storage và các state tương tự của trình duyệt cho mỗi test. Không cô lập dữ liệu trên server, nên tài khoản dùng chung vẫn làm test giẫm chân nhau. Cần dữ liệu riêng cho mỗi test hoặc mỗi worker.
- *Hỏi dồn:* "`workerIndex` hay `parallelIndex` để chọn tài khoản?" → `parallelIndex`, nằm trong khoảng 0 tới số worker trừ 1, và giữ nguyên khi worker khởi động lại. `workerIndex` thì tăng mỗi lần có worker mới.

**H3. Có nên dùng `test.describe.serial` cho luồng nhiều bước?**
Tài liệu Playwright ghi rõ không khuyến nghị. Trong serial, một test fail thì các test sau bị bỏ, và khi retry cả nhóm chạy lại từ đầu. Viết một test dài với `test.step`, hoặc dựng state qua API để mỗi test độc lập 💭.
- *Hỏi dồn:* "Đăng nhập lặp lại mỗi test thì chậm?" → Setup project đăng nhập một lần, lưu `storageState`, các project khác khai báo `dependencies: ['setup']`.

### Bẫy và đánh đổi

- Rerun tới khi xanh rồi merge: dạy team phớt lờ màu đỏ, lỗi thật lẫn vào flaky 💭.
- Trace `'on'` cho mọi test: tài liệu ghi là nặng về hiệu năng. Dùng `'on-first-retry'` hoặc `'retain-on-failure'`.
- Commit file `storageState`: lộ cookie phiên đăng nhập.
- Tạo dữ liệu test qua UI: chậm và kéo theo flaky của các màn hình khác. Tạo qua API.
- Cách ly test flaky mà không có chủ và hạn: thành nghĩa địa test bị tắt 💭.
- Test phụ thuộc giờ hệ thống hay múi giờ của máy CI: dùng `page.clock` hoặc đặt `timezoneId`, `locale` trong config.

### Đọc sâu

- [Playwright: Retries](https://playwright.dev/docs/test-retries) · [Playwright: Trace viewer](https://playwright.dev/docs/trace-viewer)
- [Playwright: Authentication (setup project, mỗi worker một tài khoản)](https://playwright.dev/docs/auth)
- [Playwright: Best Practices](https://playwright.dev/docs/best-practices)

---

## 8. Visual regression

### Cốt lõi

**Visual regression** (hồi quy giao diện) chụp ảnh màn hình rồi so với ảnh chuẩn (baseline) đã duyệt, để bắt lỗi mà assertion DOM không thấy: CSS vỡ, lệch layout, chữ tràn, đổi màu nhầm.

Với `expect(page).toHaveScreenshot()` của Playwright:
- **Lần chạy đầu** chưa có baseline: test fail với thông báo "A snapshot doesn't exist at …, writing actual." và ghi ảnh hiện tại làm baseline.
- Trước khi so, Playwright chụp lặp lại tới khi **hai ảnh liên tiếp giống nhau**, rồi mới so ảnh cuối với baseline.
- Mặc định: `animations: "disabled"` (animation hữu hạn tua tới cuối, vô hạn quay về trạng thái đầu), `caret: "hide"`, `scale: "css"`, `fullPage: false`, `threshold: 0.2` (độ lệch màu từng pixel trong không gian YIQ, 0 là chặt, 1 là lỏng).
- `maxDiffPixels`, `maxDiffPixelRatio`: số hoặc tỉ lệ pixel được phép khác.
- `mask`: phủ hộp màu (mặc định hồng `#FF00FF`) lên vùng động. `stylePath`: CSS áp khi chụp để ẩn nội dung động.
- Cập nhật baseline: `--update-snapshots`. Không kèm giá trị thì mặc định là `changed`.

Vấn đề lớn nhất là **môi trường**: tài liệu cảnh báo kết quả render có thể khác theo hệ điều hành, phiên bản, cài đặt, phần cứng, nguồn điện. Tên file baseline kèm nền tảng (thí nghiệm trên Windows tạo `hello-win32.png`) và tên project nếu có. Baseline phải sinh trong **cùng môi trường** với nơi chạy test.

Vitest Browser Mode cũng có `toMatchScreenshot` cho visual regression ở mức component.

### Sơ đồ

```mermaid
flowchart TD
  RUN["Chạy toHaveScreenshot"] --> EX{"Có baseline cho project và nền tảng này?"}
  EX -->|"Chưa"| W["Ghi ảnh hiện tại làm baseline, test fail lần đầu"]
  EX -->|"Có"| ST["Chụp lặp tới khi hai ảnh liên tiếp giống nhau"]
  ST --> CMP{"Khác baseline vượt threshold và maxDiffPixels?"}
  CMP -->|"Không"| PASS["Pass"]
  CMP -->|"Có"| DIFF["Fail, đính kèm ảnh expected, actual, diff"]
  DIFF --> REV{"Người review: thay đổi có chủ ý?"}
  REV -->|"Có"| UPD["--update-snapshots trong đúng môi trường CI, commit baseline mới"]
  REV -->|"Không"| BUG["Lỗi giao diện: sửa CSS"]
```

### Tình huống thực chiến

**Visual test đỏ liên tục trên CI vì lệch vài pixel quanh chữ, dev cập nhật baseline trên máy Mac rồi CI Linux lại đỏ.**

- **Đo.** Mở ảnh diff trong báo cáo HTML: vùng đỏ tập trung ở viền chữ và ô hiển thị giờ.
- **Khoanh vùng.** Hai nguồn: baseline sinh trên macOS, CI chạy Linux (khác font rendering), và đồng hồ hiển thị giờ thật.
- **Sửa.**
  - Sinh và cập nhật baseline **chỉ** trong môi trường giống CI, ví dụ cùng một Docker image chạy cả ở máy dev lẫn CI 💭.
  - Che vùng động bằng `mask` hoặc cố định thời gian bằng `page.clock`.
  - Chụp theo vùng (component, section) thay vì cả trang, để một thay đổi nhỏ không làm đỏ hàng chục ảnh 💭.

```ts
// Minh họa
test('thẻ đơn hàng', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-13T08:00:00'));
  await page.goto('/orders/DH-1024');
  await expect(page.getByRole('article', { name: 'Đơn DH-1024' })).toHaveScreenshot('order-card.png', {
    mask: [page.getByTestId('live-eta')],
    maxDiffPixelRatio: 0.01,
  });
});
```

- **Kiểm lại.** Chạy lặp trên CI không có diff. Một PR đổi màu nút có chủ ý: diff hiện đúng vùng nút, người review duyệt ảnh mới cùng PR.

### Câu hỏi hay gặp

**H1. Vì sao visual test hay flaky và chữa thế nào?**
Do môi trường render khác nhau (OS, font, GPU) và nội dung động (giờ, animation, quảng cáo, dữ liệu). Cố định môi trường (cùng image), cố định dữ liệu và thời gian, che vùng động, tắt animation (mặc định đã tắt), chụp theo component.
- *Hỏi dồn:* "Tăng `threshold` cho xong?" → Tăng ngưỡng là bớt độ nhạy với lỗi thật. Sửa nguồn lệch trước, chỉ nới `maxDiffPixels` nhỏ khi đã hiểu nguồn lệch 💭.

**H2. Visual regression đặt ở tầng nào?**
Mức component (Storybook hoặc Vitest Browser Mode) cho thư viện UI: nhanh, ít nhiễu. Mức trang ở E2E cho vài màn hình quan trọng. Không chụp mọi trang ở mọi viewport 💭.
- *Hỏi dồn:* "Ai duyệt ảnh mới?" → Người review PR, cùng lúc với code. Baseline nằm trong repo và đi qua review như code 💭.

**H3. Lần đầu chạy không có baseline thì sao?**
Playwright ghi ảnh hiện tại làm baseline và cho test fail ("writing actual"). Chạy lại thì so với ảnh đó. Vì vậy phải xem ảnh baseline đầu tiên bằng mắt trước khi commit.

### Bẫy và đánh đổi

- Cập nhật baseline hàng loạt mà không xem: visual test thành nghi thức, không bắt lỗi nào 💭.
- Baseline sinh trên máy dev khác OS với CI.
- Chụp cả trang dài: mọi thay đổi nhỏ đều làm đỏ, nhiễu che tín hiệu.
- Visual test không thay được test hành vi: ảnh đúng không có nghĩa là nút bấm được.
- Ảnh baseline làm repo phình to. Giữ số ảnh vừa phải hoặc dùng dịch vụ lưu riêng 💭.

### Đọc sâu

- [Playwright: Visual comparisons](https://playwright.dev/docs/test-snapshots)
- [Playwright: toHaveScreenshot options](https://playwright.dev/docs/api/class-pageassertions#page-assertions-to-have-screenshot-1)

---

## 9. Test accessibility tự động và giới hạn

### Cốt lõi

Ba tầng kiểm a11y (tự động, thủ công có checklist, trình đọc màn hình và người dùng thật) đã được trình bày ở [HTML, CSS, a11y §11](html-css-a11y.md#11-kiểm-thử-accessibility). Mục này chỉ bàn chuyện đưa phần tự động vào pipeline và giới hạn của nó.

W3C WAI nói thẳng: công cụ đánh giá **không xác định được** một trang có accessible hay không, chỉ hỗ trợ việc đó. Công cụ không kiểm được mọi khía cạnh, một số kiểm tra cần phán đoán của người, và công cụ có thể cho kết quả sai hoặc gây hiểu lầm. Deque (đơn vị làm axe-core) công bố năm 2021 rằng kiểm tự động phủ trung bình 57% vấn đề. Con số tính theo **khối lượng lỗi** trên dữ liệu audit của chính họ (hơn 2 000 audit, khoảng 300 000 lỗi), không phải theo số tiêu chí WCAG, và không phải nghiên cứu độc lập.

Tài liệu Playwright cho các điểm cụ thể:
- `withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])` giới hạn rule theo mức WCAG.
- `include()` khoanh vùng quét, và phải chờ nội dung hiện ra trước khi gọi `analyze()`.
- `exclude()` bỏ phần tử và **mọi con của nó**, với **mọi rule**.
- `disableRules()` tắt tạm từng rule theo id.
- Với lỗi đã biết, snapshot cả mảng `violations` thì dễ vỡ. Tài liệu khuyên snapshot một "fingerprint" gồm id rule cộng selector phần tử bị ảnh hưởng.

### Sơ đồ

```mermaid
flowchart LR
  subgraph AUTO["Máy bắt được"]
    A1["Thiếu alt"]
    A2["Input không có nhãn"]
    A3["Contrast thấp"]
    A4["ARIA sai cú pháp"]
  end
  subgraph HUMAN["Cần người"]
    H1["Alt có đúng nghĩa không"]
    H2["Div bấm được mà không vào được bằng bàn phím"]
    H3["Thứ tự focus hợp lý không"]
    H4["Thông báo có được đọc đúng lúc không"]
  end
  AUTO --> CI["CI: AxeBuilder theo từng trạng thái, chặn vi phạm mới"]
  HUMAN --> MAN["Checklist thủ công trong định nghĩa xong, trình đọc màn hình trước release"]
```

### Tình huống thực chiến

**Câu đố (đã chạy, axe-core qua @axe-core/playwright 4.14.1, tag `wcag2a` và `wcag2aa`).**

Trang 1:

```html
<main><img src="x.png"><input type="text"></main>
```

Kết quả: `['image-alt', 'label']`. Máy bắt được.

Trang 2:

```html
<main><h1>Đơn hàng</h1>
  <img src="chart.png" alt="image">
  <div onclick="alert(1)" style="cursor:pointer">Thanh toán</div>
  <input aria-label="Tên" tabindex="3"><input aria-label="Email" tabindex="1">
</main>
```

Kết quả: `[]`, **không có vi phạm nào**. Trong khi đó trang có ba lỗi người dùng gặp ngay: alt "image" không mô tả biểu đồ, nút "Thanh toán" là `div` không vào được bằng Tab và không có role, thứ tự focus bị `tabindex` dương đảo ngược. Đây là minh họa cụ thể cho câu "0 violations không có nghĩa là accessible".

**Tình huống thật: team muốn bật axe trong CI nhưng trang cũ có hơn 200 vi phạm, bật lên là đỏ hết.**

- **Đo.** Chạy AxeBuilder trên các trang chính ở nhiều trạng thái (menu mở, modal mở, form lỗi). Nhóm vi phạm theo rule id.
- **Khoanh vùng.** Phần lớn nằm ở vài component dùng chung (icon button thiếu tên, màu chữ phụ thiếu contrast). Sửa vài component là giảm được nhiều vi phạm 💭.
- **Sửa.** Chặn **vi phạm mới** trước, trả nợ cũ dần:

```ts
// Minh họa: fingerprint các vi phạm đã biết, chỉ fail khi xuất hiện vi phạm mới.
const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
const fingerprints = result.violations.map((v) => ({ rule: v.id, targets: v.nodes.map((n) => n.target) }));
expect(fingerprints).toMatchSnapshot();
```

  Không dùng `exclude()` cho cả vùng có lỗi đã biết, vì nó tắt mọi rule trên mọi phần tử con.
- **Kiểm lại.** Mỗi lần sửa component, snapshot fingerprint nhỏ lại và được cập nhật trong PR. PR thêm vi phạm mới thì đỏ. Đặt mục tiêu snapshot rỗng theo quý 💭.

### Câu hỏi hay gặp

**H1. CI axe báo 0 vi phạm, trang đã accessible chưa?**
Chưa. Máy chỉ kiểm được những gì xác định được bằng quy tắc: thiếu thuộc tính, thuộc tính sai, contrast. Ý nghĩa của alt, khả năng dùng bằng bàn phím, thứ tự focus, nội dung thông báo cần người kiểm. Thí nghiệm trên: một trang có ba lỗi rõ ràng vẫn ra 0 vi phạm.
- *Hỏi dồn:* "Vậy tự động có đáng không?" → Có. Rẻ, nhanh, không báo sai các lỗi phổ biến, và quan trọng nhất là chặn tái phát.

**H2. Quét axe ở đâu trong test?**
Trong E2E, sau khi đưa trang về từng trạng thái cần kiểm: modal mở, form lỗi, menu bung. Quét lúc vừa tải trang là bỏ sót phần lớn UI tương tác. Thêm query theo role ở component test để bắt mất tên sớm.
- *Hỏi dồn:* "Lỗi a11y đã biết chưa sửa kịp?" → Fingerprint (rule id cộng selector) rồi snapshot, hoặc `disableRules` tạm có ticket. Tránh `exclude()` cả vùng.

**H3. Lint a11y (như `eslint-plugin-jsx-a11y`) có thay được axe?**
Không. Lint thấy JSX tĩnh, không thấy DOM cuối cùng, contrast hay trạng thái động. Axe thấy DOM thật nhưng chỉ ở trạng thái bạn đưa nó tới. Hai lớp bổ sung nhau 💭.

### Bẫy và đánh đổi

- Xem "0 violations" là đích đến: tối ưu cho công cụ thay vì cho người dùng 💭.
- `exclude()` cả component để CI xanh: tắt mọi rule cho mọi phần tử con.
- Snapshot nguyên mảng `violations`: vỡ vì đổi HTML không liên quan.
- Chỉ quét trang lúc tải xong, bỏ qua trạng thái động.
- Thêm `role` và `aria-*` để làm vừa lòng công cụ mà không kiểm bằng bàn phím: có thể làm trải nghiệm tệ hơn 💭.

### Đọc sâu

- [Playwright: Accessibility testing](https://playwright.dev/docs/accessibility-testing)
- [W3C WAI: Selecting Web Accessibility Evaluation Tools](https://www.w3.org/WAI/test-evaluate/tools/selecting/)
- [Deque: Automated testing study identifies 57 percent of digital accessibility issues](https://www.deque.com/blog/automated-testing-study-identifies-57-percent-of-digital-accessibility-issues/)

---

## 10. Coverage và mutation testing

### Cốt lõi

**Coverage** (độ phủ) đo dòng, nhánh, hàm, câu lệnh nào đã **chạy** khi test chạy. Nó không đo dòng nào đã được **kiểm**. Một test gọi hàm rồi không `expect` gì vẫn cho 100% coverage. Vì vậy coverage tốt để tìm **chỗ chưa có test**, tệ khi dùng làm thước đo **chất lượng test** 💭.

Trong Vitest:
- Provider mặc định là `v8`. Từ 3.2.0 nó remap coverage dựa trên AST, cho báo cáo giống Istanbul. `istanbul` chèn mã đếm (instrument) vào source trước khi chạy: chạy được mọi runtime, nhưng chậm hơn và tốn bộ nhớ hơn.
- Mặc định **chỉ file được import trong lúc test** mới có trong báo cáo. File không test nào import sẽ không hiện, nên con số có thể cao giả. Đặt `coverage.include` (ví dụ `src/**/*.{ts,tsx}`) để file chưa test hiện ra với 0%.
- `coverage.thresholds`: `lines`, `functions`, `branches`, `statements`. Số dương là phần trăm tối thiểu, số âm là số mục chưa phủ tối đa (`lines: -10` là cho phép tối đa 10 dòng chưa phủ). Có `perFile`, `autoUpdate` (nâng ngưỡng khi coverage tăng), và ngưỡng theo glob.

**Mutation testing** (kiểm thử đột biến) trả lời câu coverage không trả lời được: *test có bắt được lỗi không?* Stryker đưa thay đổi nhỏ vào code (mutant: đổi `>` thành `>=`, `&&` thành `||`, xóa một câu lệnh…), rồi chạy test với từng mutant:
- Test fail: mutant **killed** (bị diệt), tốt.
- Test vẫn pass: mutant **survived** (sống sót), có thể thiếu test.
- Ngoài ra còn các trạng thái No coverage, Timeout, Runtime error, Compile error, Ignored.

**Mutation score** = detected / valid × 100, với detected là killed cộng timeout. Bản "trên code được phủ" = detected / covered × 100, với covered là detected cộng survived. StrykerJS có runner cho Vitest, Jest, Mocha, Karma, Jasmine, Cucumber, Tap, và có chế độ incremental. Cái giá là phải chạy test rất nhiều lần, nên hợp để chạy theo lịch hoặc trên phần code thay đổi hơn là mỗi PR 💭.

### Sơ đồ

```mermaid
flowchart TD
  SRC["Code: if total > 0"] --> M["Stryker sinh mutant: total >= 0"]
  M --> RUN["Chạy các test phủ dòng đó"]
  RUN --> R{"Có test fail?"}
  R -->|"Có"| K["Killed: test bắt được thay đổi"]
  R -->|"Không"| S["Survived: thiếu case biên total bằng 0"]
  R -->|"Chạy quá lâu"| TO["Timeout: tính là detected"]
  S --> ADD["Viết test cho total bằng 0"]
  ADD --> RUN
  COV["Coverage 100 phần trăm dòng"] -. "vẫn có thể có mutant sống sót" .-> S
```

### Tình huống thực chiến

**Ban lãnh đạo đặt chỉ tiêu coverage 90%. Sáu tháng sau coverage đạt 92% mà lỗi production không giảm.**

- **Đo.** Chạy Stryker trên vài module lõi (giá, quyền, định dạng tiền). Nhìn danh sách mutant sống sót. Đếm test không có `expect` hoặc chỉ `expect(x).toBeDefined()`.
- **Khoanh vùng.** Test được viết để tăng coverage: render component rồi không kiểm gì, gọi hàm và kiểm "không ném lỗi". Coverage cao nhưng mutation score ở module giá thấp, mutant sống sót tập trung ở so sánh biên và nhánh lỗi 💭.
- **Sửa.**
  - Bỏ chỉ tiêu coverage toàn cục cứng. Thay bằng: ngưỡng coverage vừa phải để chặn tụt dốc (dùng `autoUpdate` để chỉ tăng không giảm), và yêu cầu coverage trên **code thay đổi** trong PR 💭.
  - Chạy mutation testing theo lịch (đêm, tuần) trên module rủi ro cao, ở chế độ incremental. Mutant sống sót thành việc cần làm.
  - Đặt `coverage.include` để file chưa test hiện ra, không trốn khỏi báo cáo.

```ts
// Minh họa: vitest.config.ts
export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      thresholds: {
        lines: 80, branches: 75,
        'src/pricing/**': { lines: 95, branches: 95 }, // module rủi ro cao
      },
    },
  },
});
```

- **Kiểm lại.** Mutation score module giá tăng qua vài sprint. Lỗi production loại "biên số" giảm. Coverage có thể giảm nhẹ sau khi xóa test rỗng, và điều đó chấp nhận được 💭.

### Câu hỏi hay gặp

**H1. Coverage 100% nghĩa là gì?**
Mọi dòng (hoặc nhánh) đã chạy ít nhất một lần khi test chạy. Không có nghĩa kết quả đã được kiểm, không có nghĩa mọi tổ hợp đầu vào đã thử, càng không có nghĩa code đúng yêu cầu.
- *Hỏi dồn:* "Vậy dùng coverage để làm gì?" → Tìm vùng chưa có test, nhất là nhánh lỗi. Chặn tụt dốc. Đọc báo cáo, đừng chỉ đọc con số 💭.

**H2. Mutation testing khác coverage thế nào?**
Coverage hỏi "code có chạy không". Mutation hỏi "nếu code sai đi một chút, test có phát hiện không". Mutant sống sót chỉ ra chỗ test yếu, ngay cả trên dòng đã phủ.
- *Hỏi dồn:* "Sao không chạy mỗi PR?" → Mỗi mutant là một lượt chạy test liên quan, tổng chi phí lớn. Chạy theo lịch, chạy incremental, hoặc giới hạn ở file thay đổi 💭.

**H3. Vì sao coverage của Vitest có thể cao giả?**
Mặc định chỉ file được import khi test mới có trong báo cáo. File không ai test thì không xuất hiện. Đặt `coverage.include` để chúng hiện với 0%.
- *Hỏi dồn:* "`v8` hay `istanbul`?" → `v8` mặc định, không cần instrument và từ 3.2.0 cho báo cáo giống Istanbul. `istanbul` khi chạy trên runtime không phải V8, ví dụ Firefox hay Bun.

### Bẫy và đánh đổi

- Coverage làm KPI: người ta viết test cho con số, không cho hành vi (định luật Goodhart) 💭.
- Bỏ qua coverage nhánh, chỉ nhìn dòng: một `if` không có `else` vẫn 100% dòng.
- Comment `/* v8 ignore */` để đạt ngưỡng: con số đẹp, rủi ro còn nguyên. Với TypeScript qua esbuild phải thêm `-- @preserve`, và comment có thể lọt vào bản build.
- Mutant tương đương (đổi mà hành vi không đổi) không bao giờ bị diệt, đừng đuổi theo 100% mutation score 💭.
- Mutation testing trên test chậm hoặc flaky cho kết quả nhiễu: làm test nhanh và ổn định trước.

### Đọc sâu

- [Vitest: Coverage](https://vitest.dev/guide/coverage) · [Vitest: coverage config, thresholds](https://vitest.dev/config/coverage)
- [Stryker: Mutant states and metrics](https://stryker-mutator.io/docs/mutation-testing-elements/mutant-states-and-metrics/)

---

## 11. Test trong CI: song song, shard, chọn lọc

### Cốt lõi

Ba đòn bẩy để CI nhanh mà không mất tự tin: **chạy song song** trên một máy, **chia shard** ra nhiều máy, và **chạy chọn lọc** theo thay đổi.

**Song song trong một máy (Playwright):**
- Mặc định các **file** test chạy song song trên nhiều worker, còn các test trong cùng file chạy tuần tự trong một worker.
- `fullyParallel: true` cho mọi test chạy song song.
- `--workers` mặc định là 50% số lõi CPU logic.
- Worker không giao tiếp được với nhau, mỗi worker có trình duyệt riêng.
- Thứ tự giữa các file không được bảo đảm khi chạy song song.

**Song song trong một máy (Vitest):** chạy file song song qua pool (mặc định `forks`), mỗi file cô lập (`--isolate` mặc định bật). `--maxWorkers` giới hạn số worker.

**Shard (chia mảnh):**
- Playwright `--shard=1/4`… `--shard=4/4`, mỗi shard một job. Với `fullyParallel: true`, chia theo **từng test** nên cân hơn. Không bật thì chia theo **file**, file to nhỏ khác nhau làm shard lệch. Báo cáo: mỗi shard dùng reporter `blob`, gom lại rồi `npx playwright merge-reports --reporter html ./all-blob-reports`.
- Vitest `--shard=1/3` (không dùng được với watch), reporter `blob`, gộp bằng `--merge-reports`. Từ Vitest 5, blob nằm ở `.vitest/blob/`.
- Jest `--shard=1/3`.

**Chạy chọn lọc:**
- Vitest `--changed [since]` (ví dụ `--changed origin/main`) chạy test bị ảnh hưởng bởi file thay đổi. `vitest related <files>` chạy test phủ các file chỉ định, theo import tĩnh, không theo import động.
- Jest `--onlyChanged`, `--changedSince`, `--findRelatedTests`. Tài liệu ghi `--onlyChanged` cần đồ thị phụ thuộc tĩnh (không `require` động).
- Playwright `--only-changed [ref]` chạy các **file test** đã thay đổi giữa `HEAD` và `ref` (chỉ hỗ trợ Git). `--last-failed` chạy lại test vừa fail.

Chạy chọn lọc dựa trên đồ thị import, nên **không thấy** thay đổi qua import động, file cấu hình, biến môi trường, dữ liệu, hay backend. Vì vậy nó là lớp tăng tốc cho PR, không thay được lần chạy đầy đủ 💭.

### Sơ đồ

```mermaid
flowchart LR
  PR["Push lên PR"] --> FAST["Job nhanh: tsc, lint, vitest --changed origin/main"]
  FAST -->|"đỏ"| STOP["Dừng sớm, báo lỗi"]
  FAST -->|"xanh"| SH["Playwright --shard 1 đến 4, fullyParallel"]
  SH --> S1["Shard 1: blob report"]
  SH --> S2["Shard 2: blob report"]
  SH --> S3["Shard 3: blob report"]
  SH --> S4["Shard 4: blob report"]
  S1 --> MR["merge-reports thành HTML, upload artifact"]
  S2 --> MR
  S3 --> MR
  S4 --> MR
  MR --> GATE{"Có test failed?"}
  MAIN["Nhánh main hoặc lịch đêm"] --> FULL["Chạy đầy đủ, không chọn lọc"]
  FULL --> GATE
```

### Tình huống thực chiến

**E2E chạy 35 phút trên một máy. Chia 4 shard thì shard 3 mất 22 phút, các shard còn lại 5 phút.**

- **Đo.** Xem thời gian từng shard và từng file trong báo cáo đã merge.
- **Khoanh vùng.** Config không có `fullyParallel`, nên Playwright chia theo file. Một file `checkout.spec.ts` chứa 60 test chiếm gần hết shard 3.
- **Sửa.**

```ts
// Minh họa: playwright.config.ts
export default defineConfig({
  fullyParallel: true,                       // chia shard theo từng test
  forbidOnly: !!process.env.CI,              // test.only lọt vào là fail
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'blob' : 'html',
  use: { trace: 'on-first-retry' },
});
```

```yaml
# Minh họa: GitHub Actions
strategy:
  fail-fast: false
  matrix:
    shardIndex: [1, 2, 3, 4]
    shardTotal: [4]
steps:
  - run: npx playwright test --shard=${{ matrix.shardIndex }}/${{ matrix.shardTotal }}
  - uses: actions/upload-artifact@v4
    if: ${{ !cancelled() }}
    with: { name: blob-report-${{ matrix.shardIndex }}, path: blob-report }
# Job merge-reports: needs shard job, tải pattern blob-report-* với merge-multiple: true,
# rồi chạy npx playwright merge-reports --reporter html ./all-blob-reports
```

  Bật `fullyParallel` thì các test trong cùng file phải thật sự độc lập: kiểm lại test nào dựa vào state test trước (mục 7).
- **Kiểm lại.** Bốn shard chênh nhau ít. Tổng thời gian tường giảm. Số flaky không tăng sau khi bật `fullyParallel`. Nếu tăng thì đó là test phụ thuộc thứ tự vừa lộ ra, và cần sửa.

### Câu hỏi hay gặp

**H1. Shard và worker khác nhau thế nào?**
Worker là process song song trong một máy, chia sẻ CPU của máy đó. Shard chia bộ test ra nhiều máy hoặc nhiều job. Thường dùng cả hai: mỗi shard chạy vài worker.
- *Hỏi dồn:* "Báo cáo bị tách 4 mảnh?" → Reporter `blob` ở mỗi shard rồi `merge-reports` ở job cuối. Upload artifact với `if: !cancelled()` để vẫn có báo cáo khi test fail.

**H2. Chạy chọn lọc theo thay đổi có an toàn không?**
Đủ an toàn cho phản hồi nhanh trên PR, không đủ làm cổng cuối cùng. Đồ thị import không thấy import động, cấu hình, dữ liệu, backend. Nhánh chính hoặc lịch đêm vẫn chạy đầy đủ 💭.
- *Hỏi dồn:* "`--only-changed` của Playwright chọn theo gì?" → Theo file test thay đổi giữa `HEAD` và ref, chỉ hỗ trợ Git.

**H3. Làm sao chặn `test.only` lọt lên CI?**
Playwright `forbidOnly: !!process.env.CI` hoặc `--forbid-only`. Vitest `allowOnly` mặc định là `!process.env.CI`, tức trên CI có `.only` là lỗi.
- *Hỏi dồn:* "Dừng sớm khi đã có nhiều lỗi?" → Playwright `--max-failures N` (`-x` là dừng ở lỗi đầu tiên), Vitest `--bail N`.

### Bẫy và đánh đổi

- Bật `fullyParallel` khi test trong file phụ thuộc nhau: flaky tăng vọt.
- Shard nhiều hơn mức cần: mỗi job tốn thời gian cài đặt, build, tải trình duyệt. Có điểm mà thêm shard không còn giảm thời gian 💭.
- Cài mọi trình duyệt trên CI: tài liệu Playwright khuyên chỉ cài thứ thật sự cần.
- Chạy chọn lọc làm cổng merge duy nhất: lỗi qua import động hoặc cấu hình lọt thẳng vào main.
- Cache `node_modules` và trình duyệt Playwright sai khóa: dùng bản cũ, lỗi khó hiểu 💭.

### Đọc sâu

- [Playwright: Sharding](https://playwright.dev/docs/test-sharding) · [Playwright: Parallelism](https://playwright.dev/docs/test-parallel)
- [Playwright: Command line](https://playwright.dev/docs/test-cli) · [Vitest: CLI](https://vitest.dev/guide/cli)

---

## 12. Chất lượng code: lint, typecheck, review, quality gate

### Cốt lõi

Tầng **static** là tầng rẻ nhất của testing trophy: chạy trong vài giây, bắt lỗi trước khi có dòng test nào chạy. Ba công cụ, ba vai:
- **TypeScript** (`tsc --noEmit`): sai kiểu, thiếu trường, gọi hàm sai chữ ký. Bật `strict` để `null` / `undefined` không lọt (xem [JS runtime §9](js-runtime.md#9-typescript-nâng-cao-runtime-validation-union-strict-satisfies)).
- **ESLint**: mẫu code nguy hiểm mà kiểu không bắt được. Ví dụ `@typescript-eslint/no-floating-promises` bắt promise không được xử lý (không `await`, không `.catch`, không `return`, không `void`). Rule này **cần thông tin kiểu** (đổi lại tốn thời gian chạy), có trong `recommended-type-checked`. Tùy chọn `ignoreVoid` mặc định `true`, nhưng tài liệu cảnh báo `void` một promise không xử lý nó và không đổi hành vi runtime. Trong test Playwright, rule này bắt đúng lỗi quên `await` trước `expect`.
- **Formatter** (Prettier hoặc tương đương): tách tranh luận định dạng ra khỏi review 💭.

**Quality gate** (cổng chất lượng) là tập điều kiện máy kiểm, PR không đạt thì không merge: typecheck, lint không lỗi, test xanh, không `.only`, coverage không tụt, a11y không có vi phạm mới, budget hiệu năng. Nguyên tắc: cái gì máy kiểm được thì để máy chặn, review của người dành cho thiết kế, tên gọi, rủi ro, và test có kiểm đúng hành vi không 💭.

**Review test** là kỹ năng Senior hay bị hỏi. Những câu nên đặt ra khi review một PR 💭:
- Test này đỏ khi nào? Bỏ phần sửa thì test có đỏ không?
- Test bám hành vi hay bám cài đặt (tên hàm nội bộ, class CSS, số lần render)?
- Mock có nhiều hơn cần không? Mock có cùng hình dạng với API thật không?
- Có `waitForTimeout`, `sleep`, `.first()` không có lý do không?
- Dữ liệu test có dùng chung, có phụ thuộc thứ tự không?

### Sơ đồ

```mermaid
flowchart TD
  C["Commit"] --> PRE["Pre-commit tùy chọn: format, lint file đổi"]
  PRE --> PUSH["Push, mở PR"]
  PUSH --> G1["tsc --noEmit"]
  PUSH --> G2["ESLint, có rule type-checked"]
  PUSH --> G3["Unit và integration test"]
  G1 --> AND{"Tất cả xanh?"}
  G2 --> AND
  G3 --> AND
  AND -->|"Không"| FIX["Tác giả sửa, máy chặn, không cần người nhắc"]
  AND -->|"Có"| HUM["Review của người: thiết kế, rủi ro, test có kiểm đúng hành vi"]
  HUM --> E2E["E2E, visual, a11y theo shard"]
  E2E --> MERGE["Merge khi mọi gate đạt"]
  FIX --> PUSH
```

### Tình huống thực chiến

**Lỗi production: đơn hàng thỉnh thoảng không được lưu, không có lỗi nào trong log.**

- **Đo.** Giám sát lỗi client không có gì. Log server cho thấy request lưu đôi khi không tới.
- **Khoanh vùng.** Handler submit gọi `saveOrder(data)` không `await`, rồi `router.push('/thanks')` ngay. Điều hướng hủy request đang bay. Lỗi bị nuốt vì promise không có ai xử lý.
- **Sửa.** `await saveOrder(data)` rồi mới điều hướng, có xử lý lỗi. Thêm cổng để lớp lỗi này không quay lại:

```js
// Minh họa: eslint.config.mjs (flat config, theo mẫu typed linting của typescript-eslint)
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
export default defineConfig({
  files: ['**/*.{ts,tsx}'],
  extends: [tseslint.configs.recommendedTypeChecked],
  languageOptions: { parserOptions: { projectService: true } },
  rules: { '@typescript-eslint/no-floating-promises': 'error' },
});
```

  Chạy lint trên toàn repo sẽ lộ ra các promise trôi nổi khác. Sửa theo nhóm, đừng tắt rule hàng loạt.
- **Kiểm lại.** Một PR cố ý bỏ `await` phải đỏ ở bước lint. Theo dõi số đơn hàng thiếu sau bản deploy.

### Câu hỏi hay gặp

**H1. Static analysis có thay được test không?**
Không, nhưng nó bắt cả một lớp lỗi với giá gần bằng 0: sai kiểu, quên `await`, import sai. Đó là lý do testing trophy đặt Static ở đáy. Test dành cho hành vi và logic mà kiểu không diễn đạt được.
- *Hỏi dồn:* "Lint có type-checked thì chậm?" → Đúng, tài liệu typescript-eslint nói rõ có đánh đổi hiệu năng. Chạy đầy đủ trên CI, ở máy dev thì dựa vào editor và lint file thay đổi 💭.

**H2. Quality gate nên gồm những gì, và cái gì không nên chặn?**
Chặn: typecheck, lint lỗi, test đỏ, `.only`, vi phạm a11y mới, vượt budget bundle. Không chặn cứng bằng con số dễ "chơi" như coverage tuyệt đối. Thay bằng "không tụt" hoặc coverage trên code thay đổi 💭.
- *Hỏi dồn:* "Cảnh báo lint thì sao?" → Cảnh báo không ai sửa sẽ thành nhiễu. Hoặc nâng lên lỗi, hoặc tắt. ESLint có `--max-warnings` để chặn số cảnh báo tăng 💭.

**H3. Khi review test của người khác, bạn nhìn gì đầu tiên?**
Test có đỏ khi bỏ phần sửa không. Test bám hành vi người dùng hay cài đặt. Mock có che mất đúng thứ cần kiểm không. Chờ bằng điều kiện hay bằng thời gian 💭.
- *Hỏi dồn:* "PR không có test?" → Hỏi rủi ro của thay đổi. Sửa chữ, đổi màu thì không cần. Đổi logic giá thì bắt buộc, và lỗi đã lọt production thì phải có test tái hiện 💭.

### Bẫy và đánh đổi

- `// eslint-disable-next-line` không ghi lý do: nợ ẩn. Bắt buộc ghi lý do trong comment khi review 💭, và giữ `linterOptions.reportUnusedDisableDirectives` (mặc định `"warn"`) để directive không còn cần thiết bị báo.
- `void promise` để im `no-floating-promises`: im rule nhưng lỗi vẫn bị nuốt.
- Gate quá chậm làm dev tìm cách vượt: giữ job nhanh dưới vài phút, việc nặng chạy song song hoặc theo lịch 💭.
- Gate dựa trên con số dễ chơi (coverage, số test): tối ưu con số thay vì chất lượng.
- `any` và `as` lan rộng làm `strict` mất tác dụng. Theo dõi bằng lint (`no-explicit-any`, `no-unsafe-*`) 💭.

### Đọc sâu

- [typescript-eslint: no-floating-promises](https://typescript-eslint.io/rules/no-floating-promises/)
- [Playwright: Best Practices (lint, CI, web-first assertions)](https://playwright.dev/docs/best-practices)

---

## 13. Ôn nhanh 1 trang

| # | Câu hỏi | Một dòng trả lời |
|---|---|---|
| 1 | Pyramid hay trophy? | Mô hình để nghĩ, không phải tỉ lệ. Đặt mỗi rủi ro vào tầng rẻ nhất bắt được nó. |
| 2 | Bốn tầng của testing trophy? | Static, Unit, Integration, E2E. Trọng tâm frontend thường ở integration. |
| 3 | Ice-cream cone là gì? | Nhiều test UI, ít unit: chậm, khó bảo trì, khó khoanh lỗi. |
| 4 | Lỗi lọt production thì làm gì trước? | Viết test ở tầng thấp nhất tái hiện được, thấy đỏ, rồi mới sửa. |
| 5 | Stub, spy, mock, fake? | Trả giá trị dựng sẵn / ghi lời gọi / có kỳ vọng về lời gọi / bản cài đặt đơn giản chạy được. |
| 6 | `mockReset` Vitest khác Jest? | Vitest: `vi.fn(impl)` về `impl`. Jest 30: về hàm trả `undefined`. |
| 7 | `vi.restoreAllMocks` làm gì? | Trả hàm gốc cho spy của `vi.spyOn`. Không xóa lịch sử, không reset `vi.fn`. |
| 8 | Factory `vi.mock` dùng biến ngoài? | Bị hoist nên `ReferenceError`. Tạo biến bằng `vi.hoisted`. |
| 9 | Partial mock một export, hàm khác trong module có thấy? | Không. Lời gọi nội bộ đi thẳng tới hàm thật. |
| 10 | Fake timers giả những gì? | Timer, `Date`, cả `performance.now` và `setImmediate`. Không giả `nextTick`, `queueMicrotask`. |
| 11 | Code có `await` trước `setTimeout`? | Dùng `advanceTimersByTimeAsync`, bản đồng bộ bỏ lỡ timer. |
| 12 | `runAllTimers` với `setInterval`? | Ném lỗi sau 10 000 timer. Dùng `advanceTimersByTime` hoặc `runOnlyPendingTimers`. |
| 13 | `vi.waitFor` mặc định? | Timeout 1000 ms, interval 50 ms, tự tiến fake timers. |
| 14 | Test race condition? | Điều khiển thứ tự response, kiểm trạng thái cuối, bỏ phần sửa thì phải đỏ. |
| 15 | Vì sao `toHaveText` có thể che race? | Pass ở trạng thái trung gian đúng, response cũ ghi đè sau đó. |
| 16 | MSW vòng đời? | `listen` ở beforeAll, `resetHandlers` ở afterEach, `close` ở afterAll. |
| 17 | Request không có handler trong MSW 3? | `onUnhandledFrame` mặc định `"warn"`: request ra mạng thật. Đặt `"error"` trong test. |
| 18 | Contract test giải quyết gì? | Mock trôi khỏi API thật. Consumer sinh hợp đồng, provider verify, `can-i-deploy` chặn. |
| 19 | Thứ tự query? | Role, label, placeholder, text, display value. Rồi alt, title. Test id cuối cùng. |
| 20 | jsdom không làm được gì? | Layout (`getBoundingClientRect` toàn 0), CSS thật, focus theo Tab. Dùng Browser Mode. |
| 21 | Locator Playwright khớp 2 phần tử? | Thao tác ném strict mode violation. Khoanh bằng `filter`, đừng `.first()`. |
| 22 | Click tự chờ gì? | Visible, Stable, Receives Events, Enabled, Not Inert. |
| 23 | Timeout click với "intercepts pointer events"? | Có phần tử khác che: overlay, toast, cookie banner. |
| 24 | Web-first assertion timeout mặc định? | 5 giây, đổi bằng `expect.timeout`. `toPass` mặc định 0 (không giới hạn). |
| 25 | `force: true`? | Bỏ kiểm tra không thiết yếu như Receives Events. Có thể click xuyên overlay. |
| 26 | Flaky theo định nghĩa Playwright? | Fail lần đầu, pass khi retry. Exit code vẫn 0 trừ khi `--fail-on-flaky-tests`. |
| 27 | Trace trên CI? | `trace: 'on-first-retry'` với `retries: 1`. Mở bằng `show-trace` hoặc trace.playwright.dev. |
| 28 | Browser context cô lập gì? | Cookie, storage của mỗi test. Không cô lập dữ liệu server. |
| 29 | Dữ liệu test cho test song song? | Tạo qua API, mỗi worker một tài khoản theo `parallelIndex`. |
| 30 | `storageState` lưu ở đâu? | `playwright/.auth`, đưa vào `.gitignore` vì chứa cookie nhạy cảm. |
| 31 | `toHaveScreenshot` lần đầu? | Fail và ghi ảnh hiện tại làm baseline. Xem ảnh trước khi commit. |
| 32 | Visual test lệch giữa máy và CI? | Render khác theo OS, font, phần cứng. Sinh baseline trong cùng môi trường CI. |
| 33 | Axe 0 vi phạm nghĩa là accessible? | Không. Alt vô nghĩa, div bấm được, tabindex dương đều lọt (đã chạy). |
| 34 | Lỗi a11y đã biết trong CI? | Snapshot fingerprint (rule id cộng selector). Tránh `exclude()` cả vùng. |
| 35 | Coverage đo gì? | Code đã chạy, không phải code đã được kiểm. Tìm chỗ thiếu test, không đo chất lượng test. |
| 36 | Vitest coverage cao giả? | Mặc định chỉ file được import. Đặt `coverage.include`. |
| 37 | Mutation score? | detected / valid × 100, detected = killed + timeout. |
| 38 | Shard Playwright lệch? | Bật `fullyParallel` để chia theo test thay vì theo file. |
| 39 | Gộp báo cáo shard? | Reporter `blob` mỗi shard, `merge-reports` ở job cuối. |
| 40 | Chạy test theo thay đổi có đủ? | Đủ cho phản hồi nhanh trên PR, không đủ làm cổng cuối: import động, cấu hình không lộ ra. |

---

## 14. Thuật ngữ Anh–Việt

| Thuật ngữ | Nghĩa ngắn |
|---|---|
| Test pyramid | Kim tự tháp test: nhiều unit, ít UI test |
| Testing trophy | Cúp test: Static, Unit, Integration, E2E, trọng tâm integration |
| Ice-cream cone | Hình ngược của kim tự tháp: nhiều test UI, ít unit |
| Static analysis | Phân tích tĩnh: kiểm code mà không chạy (TypeScript, ESLint) |
| Unit test | Test một hàm, class, object có logic, phụ thuộc đã mock hoặc không có |
| Integration test | Test nhiều đơn vị chạy cùng nhau |
| Component test | Test một component UI thật cùng các phụ thuộc của nó |
| E2E (end-to-end) | Test toàn hệ thống qua trình duyệt thật |
| Test double | Vật thay thế phụ thuộc thật trong test |
| Stub / Spy / Mock / Fake | Trả giá trị dựng sẵn / ghi lời gọi / có kỳ vọng lời gọi / bản cài đặt đơn giản |
| Hoisting | Kéo lời gọi lên đầu file trước khi chạy (như `vi.mock`) |
| Partial mock | Chỉ thay vài export của module, giữ phần còn lại |
| Fake timers | Đồng hồ giả, thời gian chỉ trôi khi test bảo |
| Microtask | Việc chạy ngay sau tác vụ hiện tại (promise), trước timer |
| Race condition | Kết quả phụ thuộc thứ tự các tác vụ bất đồng bộ hoàn thành |
| Request handler | Hàm MSW trả response giả cho một request khớp |
| Contract test | Kiểm mỗi bên của một tích hợp có khớp hợp đồng chung không |
| Consumer-driven contract | Hợp đồng do bên dùng API viết từ nhu cầu thật của mình |
| Pact Broker / can-i-deploy | Nơi lưu hợp đồng và kết quả verify / lệnh hỏi được phép deploy chưa |
| jsdom | DOM giả lập trong Node, không có layout |
| Browser Mode | Chế độ Vitest chạy test trong trình duyệt thật |
| Locator | Cách tìm phần tử của Playwright, tìm lại mỗi lần thao tác |
| Strict mode (locator) | Thao tác lỗi khi locator khớp nhiều hơn một phần tử |
| Actionability | Điều kiện phần tử sẵn sàng cho thao tác (visible, stable, enabled…) |
| Auto-wait | Tự chờ điều kiện actionability trước khi thao tác |
| Web-first assertion | Assertion tự thử lại tới khi đạt hoặc hết timeout |
| Flaky test | Test lúc xanh lúc đỏ trên cùng code |
| Retry | Chạy lại test fail |
| Quarantine | Cách ly test flaky khỏi cổng merge, có chủ và hạn |
| Test isolation | Mỗi test chạy độc lập, không phụ thuộc state test khác |
| Browser context | Phiên trình duyệt riêng như hồ sơ ẩn danh, mỗi test một cái |
| Fixture | Thứ test cần được dựng sẵn và dọn sau (trang, tài khoản, dữ liệu) |
| Storage state | Cookie và storage đã lưu để dùng lại phiên đăng nhập |
| Trace viewer | Công cụ xem lại từng bước test: DOM snapshot, network, console |
| Visual regression | Hồi quy giao diện: so ảnh chụp với ảnh chuẩn |
| Baseline | Ảnh chuẩn đã duyệt để so |
| Mask | Che vùng động trước khi so ảnh |
| Fingerprint (a11y) | Tóm tắt vi phạm gồm rule id và selector, dùng để snapshot |
| Coverage | Độ phủ: phần code đã chạy khi test |
| Instrumentation | Chèn mã đếm vào code để đo coverage |
| Mutation testing | Đột biến code rồi xem test có phát hiện không |
| Mutant killed / survived | Test fail với mutant (tốt) / test vẫn pass (thiếu test) |
| Mutation score | Tỉ lệ mutant bị phát hiện trên số mutant hợp lệ |
| Shard | Một mảnh của bộ test, chạy trên máy hoặc job riêng |
| Worker | Process chạy test song song trong một máy |
| Blob report | Báo cáo trung gian của mỗi shard, để gộp lại |
| Selective testing | Chỉ chạy test liên quan đến file thay đổi |
| Quality gate | Cổng chất lượng: điều kiện máy kiểm, không đạt thì không merge |
| Floating promise | Promise không được await hay xử lý lỗi |
| Type-aware lint | Lint dùng thông tin kiểu của TypeScript |
