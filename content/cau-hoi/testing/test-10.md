---
id: test-10
mang: testing
tang: sau
tags: [eslint, quality-gate, no-floating-promises, bulk-suppressions, typescript-eslint]
lien-quan: [js-18, test-08, test-09, test-07]
cap-nhat: 2026-12-14
---

:::vi
# Muốn bật no-floating-promises ở mức error nhưng repo có hơn 300 vi phạm: để warn, rải eslint-disable, hay bulk suppressions
## Tình huống
Đề bài: sau một sự cố đơn hàng thỉnh thoảng không được lưu, team tìm ra nguyên nhân là handler submit gọi `saveOrder(data)` không `await` rồi điều hướng ngay. Tech lead muốn thêm `@typescript-eslint/no-floating-promises` vào [[Quality gate]] của PR để lớp lỗi này không quay lại. Chạy thử trên toàn repo: 312 vi phạm trong 140 file, kể cả nhiều test Playwright thiếu `await` trước `expect` {e8}. Repo cũng đang có khoảng 1 400 cảnh báo lint mà không ai sửa {e8}.

Ba đề xuất được đưa ra:

- Bật rule ở mức `"warn"` để CI không đỏ.
- Viết script chèn `// eslint-disable-next-line` vào cả 312 chỗ.
- Thêm `void` trước mọi lời gọi bị báo.
## Câu hỏi
Bạn đưa rule này vào cổng chất lượng thế nào để chặn vi phạm mới ngay mà không bắt cả team dừng lại sửa 312 chỗ, và vì sao ba đề xuất trên đều sai?
## Sơ đồ
Bulk suppressions biến số vi phạm cũ thành một [[Ratchet]]: chỉ được giảm, không được tăng {e1}:

```mermaid
flowchart TD
  ON["Bật rule ở mức error"] --> SUP["eslint --fix --suppress-all"]
  SUP --> FILE["eslint-suppressions.json, commit vào repo"]
  FILE --> PR{"PR mới chạy ESLint"}
  PR -->|"File không có trong danh sách, có vi phạm"| RED["Lỗi, chặn merge"]
  PR -->|"File vượt số vi phạm đã ghi"| RED
  PR -->|"Đã sửa bớt vi phạm cũ"| PRUNE["Báo suppression thừa, chạy --prune-suppressions"]
  PRUNE --> FILE
```

Việc nào để máy chặn, việc nào để người review:

```mermaid
flowchart LR
  subgraph MAY["Máy chặn trong quality gate"]
    M1["tsc --noEmit"]
    M2["ESLint có rule type-checked"]
    M3["Test xanh, không có test.only"]
  end
  subgraph NGUOI["Người review"]
    H1["Thiết kế và rủi ro của thay đổi"]
    H2["Test có kiểm đúng hành vi không"]
    H3["Lý do của mỗi eslint-disable"]
  end
  MAY --> NGUOI
```
## Cách xử lý
**1. Đo.** Bật rule cho toàn repo một lần ở máy dev và đếm vi phạm theo file và theo mẫu. Rule này cần thông tin kiểu để chạy, nên chậm hơn lint thường; đo luôn thời gian chạy lint trước và sau khi bật {e2} {e3}. Tài liệu typescript-eslint cho phép bật riêng một rule type-checked mà không đổi sang cả bộ config type-checked, miễn là đặt `parserOptions.projectService` cho các file nó chạy {e3}.

**2. Khoanh vùng.** Nhóm vi phạm theo mẫu: handler sự kiện gọi hàm async không `await`, effect gọi hàm async, và test Playwright thiếu `await`. Nhóm cuối đúng là trường hợp tài liệu Playwright khuyên dùng rule này: bảo đảm không thiếu `await` trước các lời gọi bất đồng bộ tới API của Playwright {e5}. Ưu tiên sửa nhóm nằm trên luồng tiền và dữ liệu trước, đây là nhận định kinh nghiệm {e9}.

**3. Sửa.**

- **Bật rule ở mức `"error"`, rồi ghi nhận vi phạm cũ bằng [[Bulk suppression]].** Sau khi bật một rule ở mức `"error"`, chạy `eslint --fix --suppress-all` để ghi nhận mọi vi phạm hiện có một lần; tài liệu khuyên kèm `--fix` để không ghi nhận những vi phạm sửa tự động được {e1}. Chỉ muốn ghi nhận một rule thì dùng `--suppress-rule @typescript-eslint/no-floating-promises` {e1}. ESLint tạo file `eslint-suppressions.json` ở gốc dự án, và file này phải được commit để cả team dùng chung {e1}.
- **Vi phạm mới bị chặn ngay.** Một file có entry trong danh sách mà có nhiều vi phạm hơn số đã ghi thì các vi phạm đó được báo {e1}. File chưa có entry thì vi phạm báo như bình thường, vì suppression chỉ áp cho cặp file và rule có trong file đó {e1}.
- **Trả nợ dần theo nhóm.** Khi sửa xong vi phạm cũ mà suppression còn đó, ESLint thoát với mã khác 0 và báo suppression không còn dùng; chạy `eslint --prune-suppressions` để dọn {e1}. Danh sách vì thế chỉ thu nhỏ lại.
- **Sửa đúng lỗi gốc**: `await saveOrder(data)` trong `try/catch`, báo lỗi cho người dùng, rồi mới điều hướng.

```js
// eslint.config.mjs
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
export default defineConfig({
  files: ['**/*.{ts,tsx}'],
  extends: [tseslint.configs.recommended],
  languageOptions: { parserOptions: { projectService: true } },
  rules: { '@typescript-eslint/no-floating-promises': 'error' },
});
```

**4. Kiểm lại.** Mở một PR cố ý bỏ `await` trước một lời gọi async: bước lint phải đỏ. Theo dõi số entry trong `eslint-suppressions.json` qua từng sprint, con số chỉ được giảm. Sau bản deploy, theo dõi số đơn hàng thiếu trên log server; đây là cách đo đề xuất, chưa có số liệu {e9}.
## Bẫy: cách sửa hiển nhiên mà sai
**Để rule ở mức `"warn"`.** Khi chỉ có cảnh báo mà không có lỗi, ESLint vẫn thoát với trạng thái thành công {e6}. CI xanh, và 312 cảnh báo mới nhập vào 1 400 cảnh báo cũ mà không ai đọc {e8}. Bulk suppressions cũng không giúp được ở đây: ESLint chỉ ghi nhận vi phạm của rule ở mức `"error"`, rule ở mức `"warn"` thì không {e1}. Nếu buộc phải dùng cảnh báo, `--max-warnings` làm ESLint thoát lỗi khi tổng số cảnh báo vượt ngưỡng {e6}.

**Chèn `eslint-disable-next-line` hàng loạt.** ESLint khuyên tắt rule inline chỉ khi có lý do rõ ràng, không phải cách mặc định để xử lý lỗi lint, và nên ghi lý do sau `--` {e7}. 312 comment không lý do là nợ ẩn rải trong code: không ai biết chỗ nào đã xem xét, chỗ nào chưa, đây là nhận định kinh nghiệm {e9}. So với bulk suppressions, comment không tự báo khi vi phạm đã được sửa, trừ khi bật báo directive không dùng; `linterOptions.reportUnusedDisableDirectives` mặc định là `"warn"` {e4}.

**Thêm `void` trước lời gọi.** Tùy chọn `ignoreVoid` của rule mặc định là `true`, nên `void saveOrder(data)` làm rule im {e2}. Nhưng tài liệu cảnh báo `void` không xử lý promise và không đổi hành vi runtime, kết quả chỉ bị bỏ qua như khi tắt rule bằng comment, và rejection vẫn không được xử lý {e2}. Lỗi mất đơn vẫn còn nguyên.
## Đánh đổi
- **Typed linting chậm hơn.** Dùng typed linting là chịu chi phí để TypeScript build dự án trước khi ESLint lint {e3}. Chạy đầy đủ trên CI, còn ở máy dev thì dựa vào editor và lint file đã đổi; đây là nhận định kinh nghiệm {e9}.
- **Bulk suppressions** giúp bật rule ngay, nhưng trong file đang bị ghi nhận, ESLint không áp `--fix` cho rule đó {e1}. Nếu không có kế hoạch trả nợ, danh sách thành nơi chứa nợ vĩnh viễn; đây là nhận định kinh nghiệm {e9}.
- **Gate quá chậm hoặc quá ồn** làm dev tìm cách vượt (force-merge, tắt rule cục bộ); giữ job lint và typecheck nhanh, việc nặng chạy song song hoặc theo lịch, đây là nhận định kinh nghiệm {e9}.
- **Khi nào không đưa một kiểm tra vào gate.** Con số dễ "chơi" như coverage tuyệt đối hay số test không nên chặn cứng; nên chặn tụt dốc thay vì chặn theo mức tuyệt đối, đây là nhận định kinh nghiệm {e9}.
## Câu đào sâu
- **`<form onSubmit={async (e) => { … }}>` thì `no-floating-promises` có bắt không?** Đây là chỗ của rule anh em `no-misused-promises`: rule này chặn việc đưa Promise vào những vị trí trình biên dịch cho phép nhưng không xử lý đúng {e10}. Tùy chọn `checksVoidReturn`, mặc định `true`, báo khi một Promise được trả từ hàm có kiểu trả về `void`, như prop handler sự kiện {e10}.
- **Có lời gọi cố ý không chờ, ví dụ gửi analytics, thì làm sao?** Gắn `.catch()` có xử lý là cách được rule chấp nhận {e2}. Nếu cả một hàm của thư viện được thiết kế để gọi mà không chờ, khai báo nó trong `allowForKnownSafeCalls` thay vì rải comment {e2}.
- **`tsc --noEmit` không bắt được lỗi này sao?** Tài liệu Playwright tách hai vai: dùng `no-floating-promises` để bảo đảm không thiếu `await`, và chạy `tsc --noEmit` trên CI để bảo đảm hàm được gọi đúng chữ ký {e5}. Một promise không ai chờ vẫn đúng kiểu, nên cần lint {e2}.
- **Mảng promise từ `items.map(async …)` có bị báo không?** Có, rule báo cả mảng chứa Promise không được xử lý; cách sửa chính là gộp bằng `Promise.all()`, `Promise.allSettled()`, `Promise.any()` hoặc `Promise.race()` rồi xử lý promise đó {e2}.
- **Review của người còn làm gì khi máy đã chặn hết?** Những thứ máy không kiểm được: thiết kế, rủi ro, test có đỏ khi bỏ phần sửa không, và mỗi `eslint-disable` có lý do chính đáng không. ESLint cũng nhắc review code là chỗ để xem lý do của các comment tắt rule {e7}.
## Trả lời mẫu 60 giây
Tôi bật rule ở mức error ngay, rồi dùng bulk suppressions của ESLint để ghi nhận 312 vi phạm cũ vào một file commit cùng repo {e1} {e8}. Từ đó vi phạm mới bị chặn, còn vi phạm cũ được trả dần, và khi sửa xong ESLint báo suppression thừa để dọn, nên con số chỉ đi xuống {e1}. Để warn thì sai vì ESLint vẫn thoát thành công khi chỉ có cảnh báo {e6}. Chèn eslint-disable hàng loạt là nợ ẩn, ESLint khuyên chỉ tắt khi có lý do rõ ràng {e7}. Thêm void làm rule im nhưng không xử lý promise, lỗi mất đơn vẫn còn {e2}. Tôi kiểm bằng một PR cố ý bỏ await và phải thấy lint đỏ. Đánh đổi là typed linting chậm hơn vì TypeScript phải build dự án trước {e3}, và danh sách suppression cần kế hoạch trả nợ.
:::

:::en
# You want no-floating-promises at error level but the repo has over 300 violations: leave it as warn, scatter eslint-disable, or use bulk suppressions
## Scenario
The problem statement: after an incident where orders were occasionally not saved, the team found that the submit handler called `saveOrder(data)` without `await` and navigated away immediately. The tech lead wants to add `@typescript-eslint/no-floating-promises` to the PR [[Quality gate]] so this class of bug never returns. A trial run over the whole repo: 312 violations in 140 files, including many Playwright tests missing `await` before `expect` {e8}. The repo also has about 1,400 lint warnings that nobody fixes {e8}.

Three proposals come up:

- Turn the rule on at `"warn"` so CI does not go red.
- Write a script that inserts `// eslint-disable-next-line` at all 312 places.
- Put `void` in front of every flagged call.
## Question
How do you bring this rule into the quality gate so it blocks new violations right away without making the whole team stop to fix 312 places, and why are all three proposals wrong?
## Diagram
Bulk suppressions turn the count of existing violations into a [[Ratchet]]: it may go down, never up {e1}:

```mermaid
flowchart TD
  ON["Enable the rule at error level"] --> SUP["eslint --fix --suppress-all"]
  SUP --> FILE["eslint-suppressions.json, committed to the repo"]
  FILE --> PR{"A new PR runs ESLint"}
  PR -->|"File not in the list, has violations"| RED["Error, blocks merge"]
  PR -->|"File exceeds the recorded count"| RED
  PR -->|"Some old violations fixed"| PRUNE["Unused suppressions reported, run --prune-suppressions"]
  PRUNE --> FILE
```

What the machine blocks and what humans review:

```mermaid
flowchart LR
  subgraph MAY["Machine blocks in the quality gate"]
    M1["tsc --noEmit"]
    M2["ESLint with type-checked rules"]
    M3["Tests green, no test.only"]
  end
  subgraph NGUOI["Human review"]
    H1["Design and risk of the change"]
    H2["Do the tests check the right behaviour"]
    H3["The reason for each eslint-disable"]
  end
  MAY --> NGUOI
```
## How to approach it
**1. Measure.** Turn the rule on for the whole repo once on a developer machine and count violations per file and per pattern. The rule requires type information to run, so it is slower than ordinary lint; measure lint run time before and after too {e2} {e3}. The typescript-eslint docs let you enable a single type-checked rule without switching to the whole type-checked config, as long as `parserOptions.projectService` is set for the files it runs on {e3}.

**2. Narrow it down.** Group the violations by pattern: event handlers calling async functions without `await`, effects calling async functions, and Playwright tests missing `await`. The last group is exactly the case the Playwright docs recommend this rule for: making sure there are no missing `await`s before asynchronous calls to the Playwright API {e5}. Fix the groups on money and data paths first, an experience-based observation {e9}.

**3. Fix it.**

- **Enable the rule at `"error"`, then record existing violations with [[Bulk suppression]].** After enabling a rule as `"error"`, run `eslint --fix --suppress-all` to record all existing violations at once; the docs recommend adding `--fix` so you don't suppress violations that can be auto-fixed {e1}. To record a single rule only, use `--suppress-rule @typescript-eslint/no-floating-promises` {e1}. ESLint creates an `eslint-suppressions.json` file in the project root, and that file should be committed so the suppressions are shared with all developers {e1}.
- **New violations are blocked immediately.** If a file with an entry has more violations than the recorded count, those violations are reported {e1}. A file without an entry reports violations as usual, because a suppression only applies to the file and rule pair recorded in the file {e1}.
- **Pay down the debt in groups.** When old violations are fixed but their suppressions remain, ESLint exits with a non-zero code and reports unused suppressions; run `eslint --prune-suppressions` to clean them up {e1}. The list can therefore only shrink.
- **Fix the root bug**: `await saveOrder(data)` inside `try/catch`, show the error to the user, and only then navigate.

```js
// eslint.config.mjs
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
export default defineConfig({
  files: ['**/*.{ts,tsx}'],
  extends: [tseslint.configs.recommended],
  languageOptions: { parserOptions: { projectService: true } },
  rules: { '@typescript-eslint/no-floating-promises': 'error' },
});
```

**4. Verify.** Open a PR that deliberately drops an `await` before an async call: the lint step must fail. Track the number of entries in `eslint-suppressions.json` sprint by sprint; it may only go down. After deploying, watch the number of missing orders in the server logs; this is a proposed measurement, with no data yet {e9}.
## Trap: the obvious fix that is wrong
**Leaving the rule at `"warn"`.** When there are only warnings and no errors, ESLint still exits with a success status {e6}. CI stays green, and 312 new warnings join the 1,400 old ones nobody reads {e8}. Bulk suppressions cannot help here either: ESLint only suppresses violations of rules configured as `"error"`, not `"warn"` {e1}. If you must use warnings, `--max-warnings` makes ESLint exit with an error when the total warning count exceeds the threshold {e6}.

**Inserting `eslint-disable-next-line` in bulk.** ESLint recommends disabling rules inline only with a clear and valid reason, not as the default way to resolve lint errors, and documenting the reason after `--` {e7}. 312 comments without reasons are hidden debt scattered through the code: nobody knows which ones were reviewed, an experience-based observation {e9}. Unlike bulk suppressions, comments do not report themselves when the violation is fixed unless unused-directive reporting is on; `linterOptions.reportUnusedDisableDirectives` defaults to `"warn"` {e4}.

**Putting `void` in front of the call.** The rule's `ignoreVoid` option defaults to `true`, so `void saveOrder(data)` silences it {e2}. But the docs warn that voiding a Promise doesn't handle it or change runtime behaviour, the outcome is just ignored like disabling the rule with a comment, and the rejection is still unhandled {e2}. The lost-order bug remains.
## Trade-offs
- **Typed linting is slower.** With typed linting you pay for TypeScript building your project before ESLint can lint {e3}. Run it fully on CI and rely on the editor and changed-file linting locally; this is an experience-based observation {e9}.
- **Bulk suppressions** let you enable the rule now, but in a suppressed file ESLint does not apply `--fix` for that rule {e1}. Without a payback plan, the list becomes a permanent debt store; this is an experience-based observation {e9}.
- **A gate that is too slow or too noisy** pushes developers to bypass it (force merges, local rule disabling); keep the lint and typecheck jobs fast and run heavy work in parallel or on a schedule, an experience-based observation {e9}.
- **When not to put a check into the gate.** Easily gamed numbers such as absolute coverage or test counts should not hard-block; block regressions instead of absolute levels, an experience-based observation {e9}.
## Follow-up questions
- **Does `no-floating-promises` catch `<form onSubmit={async (e) => { … }}>`?** That is the job of its sibling rule `no-misused-promises`: it forbids providing Promises to locations where the compiler allows them but they are not handled properly {e10}. Its `checksVoidReturn` option, `true` by default, warns when a Promise is returned from a function typed as returning `void`, such as an event handler prop {e10}.
- **What about calls you deliberately don't wait for, such as sending analytics?** Attaching a `.catch()` with a handler is accepted by the rule {e2}. If a whole library function is designed to be called without waiting, declare it in `allowForKnownSafeCalls` instead of scattering comments {e2}.
- **Doesn't `tsc --noEmit` catch this?** The Playwright docs split the roles: use `no-floating-promises` to make sure there are no missing `await`s, and run `tsc --noEmit` on CI to make sure functions are called with the right signature {e5}. A promise nobody waits for is still correctly typed, so you need the lint {e2}.
- **Is an array of promises from `items.map(async …)` flagged?** Yes, the rule also reports arrays containing Promises that are not handled; the main fix is to combine them with `Promise.all()`, `Promise.allSettled()`, `Promise.any()` or `Promise.race()` and handle that promise {e2}.
- **What is human review for once the machine blocks everything?** The things machines cannot check: design, risk, whether the test fails when the fix is removed, and whether each `eslint-disable` has a valid reason. ESLint itself points to code review as the place to check the reasons behind disable comments {e7}.
## 60-second model answer
I turn the rule on at error level right away, then use ESLint bulk suppressions to record the 312 existing violations in a file committed to the repo {e1} {e8}. From then on new violations are blocked, old ones are paid down over time, and once fixed, ESLint reports the unused suppressions for cleanup, so the count only goes down {e1}. Leaving it at warn is wrong because ESLint still exits successfully when there are only warnings {e6}. Bulk eslint-disable comments are hidden debt, and ESLint says to disable rules only with a clear reason {e7}. Adding void silences the rule but does not handle the promise, so the lost-order bug stays {e2}. I verify with a PR that deliberately drops an await and must fail lint. The trade-offs are slower typed linting, since TypeScript builds the project first {e3}, and a suppression list that needs a payback plan.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://eslint.org/docs/latest/use/suppressions
  ghi-chu: "Trang Bulk Suppressions của ESLint: sau khi bật rule ở mức error, dùng --suppress-all (khuyên kèm --fix) hoặc --suppress-rule để ghi nhận vi phạm có sẵn vào eslint-suppressions.json ở gốc dự án, nên commit file này. Chỉ rule mức error được ghi nhận, rule warn thì không. Sửa xong mà suppression còn thì ESLint thoát mã khác 0 và báo suppression không dùng, dọn bằng --prune-suppressions. Suppression áp cho cặp file và rule; file có nhiều vi phạm hơn số đã ghi thì các vi phạm được báo. File bị ghi nhận thì --fix không áp cho rule đó."
- id: e2
  loai: nguon
  url: https://typescript-eslint.io/rules/no-floating-promises/
  ghi-chu: "Trang rule no-floating-promises: floating Promise là promise tạo ra mà không có code xử lý lỗi nó có thể ném; rule báo promise không được .then hai đối số, .catch một đối số, await, return hay void; báo cả mảng chứa Promise, sửa bằng Promise.all, allSettled, any, race; rule cần thông tin kiểu; ignoreVoid mặc định true nhưng void không xử lý promise và không đổi hành vi runtime, rejection vẫn không được xử lý; có allowForKnownSafeCalls."
- id: e3
  loai: nguon
  url: https://typescript-eslint.io/getting-started/typed-linting/
  ghi-chu: "Trang Linting with Type Information: rule type-checked chậm hơn rule thường, dùng typed linting là chịu chi phí để TypeScript build dự án trước khi ESLint lint; có thể bật riêng một rule type-checked như no-floating-promises mà vẫn giữ config recommended thường, miễn đặt languageOptions.parserOptions.projectService."
- id: e4
  loai: nguon
  url: https://eslint.org/docs/latest/use/configure/configuration-files
  ghi-chu: "Trang Configuration Files của ESLint: linterOptions.reportUnusedDisableDirectives là mức báo directive disable và enable không còn dùng, mặc định \"warn\"."
- id: e5
  loai: nguon
  url: https://playwright.dev/docs/best-practices
  ghi-chu: "Trang Best Practices của Playwright khuyên dùng rule @typescript-eslint/no-floating-promises để bảo đảm không thiếu await trước lời gọi bất đồng bộ tới Playwright API, và chạy tsc --noEmit trên CI để bảo đảm hàm được gọi đúng chữ ký."
- id: e6
  loai: nguon
  url: https://eslint.org/docs/latest/use/command-line-interface
  ghi-chu: "Trang Command Line Interface của ESLint: bình thường nếu chỉ có cảnh báo, không có lỗi, ESLint thoát với trạng thái thành công; --max-warnings làm ESLint thoát lỗi khi tổng số cảnh báo lớn hơn ngưỡng."
- id: e7
  loai: nguon
  url: https://eslint.org/docs/latest/use/configure/rules
  ghi-chu: "Trang Configure Rules của ESLint: comment tắt rule có thể kèm mô tả sau hai dấu gạch trở lên; tắt rule inline chỉ nên dùng khi có lý do rõ ràng, không phải cách mặc định để xử lý lỗi lint; nên ghi lý do, tạo việc theo dõi cho cách tạm thời, và dùng code review để xem lý do của các comment tắt rule."
- id: e8
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e9
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về thứ tự trả nợ lint, rủi ro của comment tắt rule không lý do, cách giữ quality gate nhanh, việc không chặn cứng theo con số dễ chơi, và cách đo sau deploy. Chưa có repro hay số đo.
- id: e10
  loai: nguon
  url: https://typescript-eslint.io/rules/no-misused-promises/
  ghi-chu: "Trang rule no-misused-promises: rule chặn việc đưa Promise vào những vị trí trình biên dịch TypeScript cho phép nhưng không được xử lý đúng; checksVoidReturn mặc định true, báo khi Promise được trả từ hàm có kiểu trả về void."
:::
