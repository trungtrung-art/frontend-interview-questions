---
id: react-05
mang: react
tang: sau
tags: [react, react-compiler, use-memo, memoization, rules-of-react]
lien-quan: [react-04, react-07]
cap-nhat: 2026-12-04
---

:::vi
# useMemo ở khắp nơi và kế hoạch bật React Compiler: tách memo để tối ưu khỏi memo che lỗi logic
## Tình huống
Giả sử codebase có `useMemo` và `useCallback` ở gần như mọi component. Vài chỗ đã có người thử xóa memo cho gọn và gặp lỗi: màn hình chat kết nối lại WebSocket sau mỗi phím gõ, một bảng không cập nhật khi thêm dòng. Nhóm đang cân nhắc bật React Compiler cho cả dự án trong một lần release.

Đề bài cho thêm: khoảng 900 component, khoảng 1.400 lời gọi `useMemo`/`useCallback`, test end-to-end chỉ phủ luồng thanh toán, và trang danh sách đơn hàng có INP p75 khoảng 350 ms trên RUM {e16}. Không được làm gãy production, và cần số liệu chứng minh Compiler đáng bật.
## Câu hỏi
Làm sao phân biệt memo để tối ưu với memo đang che lỗi logic, điều kiện nào để bật React Compiler an toàn, và bạn lên kế hoạch bật dần, đo trước và sau như thế nào?
## Sơ đồ
Cùng một chỗ dùng memo, câu hỏi đầu tiên là gỡ memo ra thì code còn đúng không:

```mermaid
flowchart TD
  M["Một chỗ dùng useMemo / useCallback / memo"] --> T{"Gỡ memo ra, code còn đúng?"}
  T -->|Đúng, chỉ chậm hơn| P["Memo để tối ưu: giữ, Compiler xử lý được"]
  T -->|"Sai, effect chạy lại, UI kẹt"| C["Memo che lỗi logic"]
  C --> F["Sửa gốc: object vào trong effect, cập nhật bất biến, bỏ object tự đổi ruột"]
  F --> P
```

Kế hoạch bật dần, mỗi bước đều có số đo để quyết định đi tiếp hay lùi:

```mermaid
flowchart LR
  B["Đo baseline: Profiler, INP p75"] --> L["ESLint react-hooks recommended"]
  L --> S["Sửa vi phạm ở một thư mục"]
  S --> O["Bật Compiler cho thư mục đó"]
  O --> G["Gating A/B trên production"]
  G --> K{"INP p75 không xấu hơn, tỷ lệ lỗi theo nhóm không tăng?"}
  K -->|Có| S
  K -->|Không| N["use no memo tạm, mở ticket"]
```
## Cách xử lý
**1. Đo baseline trước khi đụng vào code.** Ghi lại số đo hiện tại để sau này so sánh. Dùng React DevTools Profiler trên đúng tương tác chậm (lọc danh sách đơn hàng), và nếu cần số trên production thì dùng `<Profiler onRender>`, nhưng nhớ rằng profiling bị tắt trong bản production mặc định và phải dùng bản build riêng có bật profiling {e12}. Đo trên bản build production với CPU Throttling của Chrome, vì đo ở development không chính xác {e1}. Ghi thêm INP p75 của trang từ RUM, đó là con số người dùng thật cảm thấy.

**2. Khoanh vùng: tìm memo che lỗi logic.** react.dev viết rằng chỉ được dựa vào `useMemo` như một tối ưu, và nếu code không chạy đúng khi thiếu nó thì phải tìm và sửa vấn đề gốc trước {e1}. `memo` cũng có cảnh báo y như vậy {e2}. Có hai công cụ để tìm:

- Bật preset recommended của `eslint-plugin-react-hooks`, plugin này hiện chẩn đoán của React Compiler và dùng được cả khi app chưa bật Compiler {e8}. Các rule đáng xem trước là `immutability` (mutate props, state) {e13}, `incompatible-library` (thư viện không tương thích với memo) {e7} và `preserve-manual-memoization` {e14}.
- Gỡ thử memo trong component nghi ngờ và chạy test. Trang debugging của Compiler khuyên đúng thao tác này: gỡ `useMemo`, `useCallback`, `memo` để kiểm app còn đúng khi không có memo nào, nếu lỗi vẫn còn thì đó là vi phạm Rules of React cần sửa {e5}.

Repro đi kèm cho thấy cả ba dạng lỗi. Effect phụ thuộc object `options` có `useMemo` thì connect 1 lần khi người dùng gõ 5 ký tự, bỏ `useMemo` thì connect 6 lần {e6}. Cha `push` thẳng vào mảng state thì không có `memo` con vẫn tình cờ hiện mục mới, có `memo` thì con kẹt ở 3 mục trong khi cha hiện "tổng 4" {e6}. Một store giữ nguyên tham chiếu nhưng đổi giá trị bên trong thì `useMemo(() => store.get(), [store])` làm UI kẹt ở giá trị cũ {e6}. Đó là [[Interior mutability]] mà react.dev mô tả {e7}. Repro không chạy Compiler thật vì gói Compiler không có trong repo, nên nó chỉ chứng minh hành vi của memo, không chứng minh output của Compiler {e6}. Nó vẫn có ích vì react.dev viết rằng cái gì gãy với `useMemo` thủ công cũng gãy với memo tự động của Compiler {e7}.

**3. Sửa gốc, không vá bằng memo.** Với effect, chuyển object vào trong effect để dependency là giá trị nguyên thủy, vì `useMemo` không phải bảo đảm ngữ nghĩa và React có thể bỏ giá trị đã cache {e1}. Trong repro, bản sửa gốc connect 1 lần khi gõ và kết nối lại đúng 1 lần khi đổi phòng, không cần memo {e6}. Với state, tạo mảng hoặc object mới thay vì mutate {e13}. Bản bất biến trong repro hiện đủ 4 mục dù con có `memo` {e6}. Đây là điều kiện tiên quyết, vì độ an toàn khi đưa Compiler lên production phụ thuộc vào sức khỏe codebase và mức tuân thủ [[Rules of React]] {e3}.

**4. Bật dần.** Hướng dẫn chính thức có ba cách: Babel overrides theo thư mục, chế độ `compilationMode: 'annotation'` chỉ biên dịch hàm có `"use memo"`, và runtime gating bằng feature flag {e4}. Với gating, Compiler bọc code đã tối ưu trong một phép kiểm lúc chạy, cổng trả về true thì chạy bản tối ưu, ngược lại chạy code gốc {e4}. Giữ `panicThreshold` là `'none'` cho production để component không biên dịch được thì bị bỏ qua thay vì làm gãy build {e11}. Ghim Compiler vào một phiên bản cụ thể thay vì khoảng SemVer, vì react.dev khuyên vậy khi test chưa phủ tốt {e9}. Trong 900 component, chọn thư mục bật trước theo hai tiêu chí: chứa tương tác chậm mà Profiler và RUM đã chỉ ra (lọc danh sách đơn hàng), và còn ít vi phạm lint sau bước 3, để A/B đo được tác động ngay trên con số cần cải thiện {e22}.

**5. Kiểm lại.** Component đã được tối ưu hiện huy hiệu "Memo ✨" trong React DevTools {e10}. Gating cho phép chạy A/B test để đo tác động thật của Compiler {e4}. So INP p75 và thời gian render trong Profiler giữa hai nhóm với baseline ở bước 1, tách mobile và desktop vì web.dev khuyên đo INP ở p75 của dữ liệu thực địa theo từng loại thiết bị {e19}. Lỗi ném exception thì bắt qua `onUncaughtError` và `onCaughtError` của `createRoot` {e20}, gắn nhãn nhóm gate vào mỗi báo cáo để so tỷ lệ lỗi giữa hai nhóm {e22}. Lỗi "mất cập nhật" không ném exception, nên cần thêm tín hiệu nghiệp vụ theo nhóm gate: tỷ lệ hoàn tất luồng chính, số lần người dùng tải lại trang ngay sau một thao tác, và smoke test tay các luồng của thư mục vừa bật với cổng bật và tắt {e22}. Ngưỡng ví dụ để mở rộng sang thư mục tiếp theo: chạy ít nhất 2 tuần, mỗi nhóm vài nghìn lượt xem trang, INP p75 không xấu hơn baseline và tỷ lệ lỗi không tăng {e21}. Chỗ nào lỗi thì đặt `"use no memo"` để cô lập {e5}, kèm ticket, vì directive tắt biên dịch phải là tạm thời {e15}.
## Bẫy: cách sửa hiển nhiên mà sai
**Bật Compiler cho toàn bộ app rồi xóa hết `useMemo`/`useCallback` cho gọn.** Đây là phản xạ hay gặp khi đọc rằng Compiler tự memo {e17}. Nó sai ở hai chỗ. Một, với code hiện có react.dev khuyên giữ memo đang có hoặc test kỹ trước khi xóa, vì xóa có thể đổi output biên dịch {e3}. Hai, Compiler có thể memo khác cách bạn viết tay, nên code dựa vào memo để chạy đúng sẽ gặp effect chạy quá nhiều, vòng lặp vô hạn hoặc mất cập nhật {e5}. Với test end-to-end chỉ phủ thanh toán, các lỗi này lọt ra production.

**Thấy lỗi khi gỡ memo thì thêm `useMemo` lại.** Cách này giữ nguyên lỗi gốc. `useMemo` là tối ưu chứ không phải bảo đảm ngữ nghĩa, React có thể bỏ cache, và khi đó effect lại chạy lại {e1}.

**Rắc `"use no memo"` cho mọi component lỗi rồi coi như xong.** Directive này là lối thoát tạm thời, phải có ticket và kế hoạch gỡ {e15}. Directive này đưa hàm ra khỏi biên dịch {e15}. Cái giá cụ thể: component đó mất tối ưu chừng nào directive còn, còn vi phạm Rules of React bên trong vẫn nằm đó và lộ lại ngay khi có người gỡ directive.
## Đánh đổi
- **Khi nào không nên bật ngay.** Nếu chưa có test end-to-end tốt, react.dev khuyên ghim phiên bản chính xác và tự kiểm tay mỗi lần nâng cấp {e9}. Đổi cách memo, kể cả khi nâng phiên bản Compiler, có thể làm `useEffect` chạy thừa hoặc thiếu {e9}.
- **Lợi ích không chắc chắn.** Meta Quest Store ghi nhận tải trang và chuyển trang nhanh hơn tới 12%, một số tương tác nhanh hơn trên 2,5 lần, nhưng react.dev cũng nói kết quả của bạn có thể khác {e9}. Với app mà phần lớn tương tác là thay cả trang hay cả khu vực, memo thường không cần {e1}. Vì vậy phải đo ở bước 1 và bước 5 chứ không bật vì tin. Nếu A/B cho INP trung tính, lý do vẫn bật tiếp là bớt memo thủ công phải bảo trì và lint đã chặn vi phạm Rules of React, còn lý do dừng là bundle lớn hơn và thêm bước build {e22}. Số quyết định là tỷ lệ lỗi theo nhóm gate và thời gian tải trang: hai số này không xấu đi thì bật tiếp, xấu đi thì dừng {e21}.
- **Cái giá của bật dần.** Gating chạy bản tối ưu hoặc code gốc tùy cổng {e4}. Suy ra cả hai bản nằm trong bundle, nên bundle lớn hơn trong thời gian A/B {e18}. Build cũng thêm bước Babel. Từ `@vitejs/plugin-react` 6.0.0, tùy chọn Babel viết inline trong plugin đã bị bỏ, và Vite bật Compiler bằng `reactCompilerPreset` chạy qua `@rolldown/plugin-babel`, còn bản plugin cũ hơn dùng tùy chọn `babel` {e10}.
- **Compiler không thay mọi memo.** Compiler chỉ memo component và hook, và memo của nó không dùng chung giữa các component {e3}. Hàm tính toán nặng dùng ở nhiều nơi vẫn nên có cache riêng ngoài React {e3}. `useMemo`/`useCallback` vẫn là lối thoát hợp lệ, ví dụ khi giá trị đã memo được dùng làm dependency của effect {e3}.
- **Thư viện không tương thích.** Lint `incompatible-library` nhận ra API thuộc một danh sách thư viện đã biết, và nhờ đó Compiler có thể tự bỏ qua component gọi các API này {e7}. API có interior mutability nằm ngoài danh sách, như store tự viết trong repro, thì không được bảo vệ: phải tự sửa hoặc đặt `"use no memo"`, và react.dev mời báo issue khi linter không tự bỏ qua {e7}. Muốn tối ưu những chỗ đó phải đổi cách dùng thư viện hoặc chờ thư viện cập nhật.
## Câu đào sâu
- **Compiler có xóa `useMemo` bạn viết tay không?** Không, nó giữ `useMemo`, `useCallback` và `React.memo` có sẵn {e14}. Nó chỉ biên dịch component khi suy luận của nó khớp hoặc vượt memo thủ công, nên dependency thiếu trong `useMemo` làm component đó không được tối ưu {e14}.
- **Code vi phạm Rules of React mà lint không phát hiện thì sao?** Compiler bỏ qua code nó thấy có thể vi phạm {e5}. Lỗi runtime xảy ra khi vi phạm tinh vi tới mức Compiler không phát hiện và lỡ biên dịch component đó {e5}. Cách cô lập là `"use no memo"`, lỗi biến mất thì nhiều khả năng là vi phạm Rules of React {e5}.
- **`memo` + `useCallback` có đủ để con không render lại không?** Không nếu vẫn truyền arrow function viết inline. react.dev chỉ ra arrow function tạo function mới mỗi lần render nên phá memo {e3}. Repro đo được: `Row` có `memo` + `useCallback` render 1 lần qua 6 lần render của cha, còn khi truyền arrow inline thì render 6 lần, bằng với không có `memo` {e6}. `memo` so từng prop bằng `Object.is` {e2}, đó là [[Referential equality]].
- **Sau hai tuần A/B, INP p75 của nhóm bật Compiler gần như không đổi so với 350 ms {e16} thì sao?** 350 ms vẫn nằm trong vùng "cần cải thiện" của web.dev, tức trên 200 ms và không quá 500 ms {e19}. Vậy Compiler không gỡ được chỗ nghẽn chính, và việc tiếp theo là ghi Performance panel cho tương tác lọc để tìm long task, thay vì chờ Compiler. Còn bật tiếp hay dừng thì quyết bằng tỷ lệ lỗi theo nhóm gate và thời gian tải trang, theo ngưỡng giả định ở bước 5 {e21}. Mục đích của A/B chính là cho dữ liệu để quyết định có bật toàn bộ hay không {e4}.
- **E2E chỉ phủ thanh toán, lỗi "mất cập nhật" lại không ném exception. Phát hiện bằng gì trước khi người dùng báo?** `onUncaughtError` và `onCaughtError` của `createRoot` chỉ bắt lỗi bị ném {e20}. Với lỗi im lặng, so tín hiệu nghiệp vụ giữa hai nhóm gate: tỷ lệ hoàn tất luồng, số lần tải lại trang ngay sau một thao tác, và smoke test tay với cổng bật và tắt {e22}. Nhóm bật Compiler lệch rõ ở một luồng thì tắt cổng cho thư mục đó, gỡ memo trong component nghi ngờ để kiểm như trang debugging hướng dẫn {e5}.
## Trả lời mẫu 60 giây
Có hai loại memo. Gỡ memo để tối ưu thì code chỉ chậm hơn. Gỡ memo che lỗi logic thì effect chạy lại hay UI kẹt, và react.dev nói phải sửa gốc trước {e1}. Tôi đo baseline bằng Profiler trên bản production cùng INP từ RUM, rồi bật lint react-hooks recommended, lint này tìm vi phạm Rules of React cả khi chưa có Compiler {e8}. Tôi sửa gốc: object chuyển vào trong effect, state cập nhật bất biến {e6}. Sau đó bật Compiler theo từng thư mục, A/B bằng gating {e4}, và ghim phiên bản vì test còn mỏng {e9}. Bẫy là bật toàn bộ rồi xóa hết memo, vì Compiler có thể memo khác {e5}. Cái giá là bundle lớn hơn trong lúc A/B, nên tôi chỉ mở rộng khi INP p75 và tỷ lệ lỗi theo nhóm gate không xấu đi {e21}.
:::

:::en
# useMemo everywhere and a plan to enable React Compiler: separating memo for performance from memo that hides logic bugs
## Scenario
Suppose the codebase has `useMemo` and `useCallback` in almost every component. A few people have tried deleting memoization to tidy up and hit bugs: the chat screen reconnects its WebSocket after every keystroke, and a table does not update when a row is added. The team is considering enabling React Compiler for the whole project in a single release.

The problem statement adds: about 900 components, about 1,400 `useMemo`/`useCallback` calls, end-to-end tests that only cover checkout, and an order list page with an INP p75 of about 350 ms in RUM {e16}. Production must not break, and you need numbers proving the Compiler is worth enabling.
## Question
How do you tell memoization for performance apart from memoization that hides a logic bug, what makes it safe to enable React Compiler, and how would you plan a gradual rollout with measurements before and after?
## Diagram
For any memoized spot, the first question is whether the code is still correct without the memo:

```mermaid
flowchart TD
  M["A useMemo / useCallback / memo call site"] --> T{"Remove the memo, is the code still correct?"}
  T -->|Correct, just slower| P["Memo for performance: keep it, the Compiler can handle it"]
  T -->|"Wrong, effect re-fires, UI freezes"| C["Memo hiding a logic bug"]
  C --> F["Fix the root cause: object inside the effect, immutable updates, drop self-mutating objects"]
  F --> P
```

The gradual rollout plan, where every step has a measurement to decide whether to continue or roll back:

```mermaid
flowchart LR
  B["Measure baseline: Profiler, INP p75"] --> L["ESLint react-hooks recommended"]
  L --> S["Fix violations in one directory"]
  S --> O["Enable the Compiler for that directory"]
  O --> G["Gating A/B in production"]
  G --> K{"INP p75 no worse, error rate per group not up?"}
  K -->|Yes| S
  K -->|No| N["Temporary use no memo, open a ticket"]
```
## How to approach it
**1. Measure a baseline before touching code.** Record the current numbers so you can compare later. Use the React DevTools Profiler on the exact slow interaction (filtering the order list), and if you need numbers from production use `<Profiler onRender>`, keeping in mind that profiling is disabled in the default production build and needs a special build with profiling enabled {e12}. Measure on a production build with Chrome's CPU Throttling, because measuring in development is not accurate {e1}. Also record the page's INP p75 from RUM, which is the number real users feel.

**2. Narrow it down: find memoization that hides logic bugs.** react.dev says you should only rely on `useMemo` as a performance optimization, and if your code does not work without it you must find and fix the underlying problem first {e1}. `memo` carries the same warning {e2}. There are two tools for finding these spots:

- Enable the recommended preset of `eslint-plugin-react-hooks`, which surfaces React Compiler diagnostics and works even if the app has not adopted the Compiler {e8}. The rules worth reading first are `immutability` (mutating props and state) {e13}, `incompatible-library` (libraries incompatible with memoization) {e7} and `preserve-manual-memoization` {e14}.
- Remove the memoization in a suspicious component and run the tests. The Compiler's debugging page recommends exactly this: remove `useMemo`, `useCallback` and `memo` to check the app works without any memoization, and if the bug remains you have a Rules of React violation to fix {e5}.

The accompanying repro shows all three kinds of bug. An effect that depends on an `options` object connects 1 time while the user types 5 characters when `useMemo` is present, and 6 times without it {e6}. When the parent `push`es straight into the state array, the child without `memo` still shows the new item by accident, while with `memo` the child is stuck at 3 items as the parent shows "tổng 4" (total 4) {e6}. A store that keeps the same reference but changes its inner value makes `useMemo(() => store.get(), [store])` freeze the UI on the old value {e6}. That is the [[Interior mutability]] react.dev describes {e7}. The repro does not run the real Compiler because the Compiler package is not in the repo, so it only proves how memoization behaves, not what the Compiler outputs {e6}. It is still useful because react.dev says that if something breaks with manual `useMemo`, it also breaks the Compiler's automatic memoization {e7}.

**3. Fix the root cause, do not patch it with memo.** For effects, move the object inside the effect so the dependencies are primitive values, because `useMemo` is not a semantic guarantee and React may throw away the cached value {e1}. In the repro the root-cause fix connects 1 time while typing and reconnects exactly 1 time when the room changes, with no memo at all {e6}. For state, create a new array or object instead of mutating {e13}. The immutable variant in the repro shows all 4 items even though the child uses `memo` {e6}. This is a prerequisite, because how safely you can roll the Compiler out to production depends on the health of your codebase and how well you have followed the [[Rules of React]] {e3}.

**4. Roll out gradually.** The official guide gives three approaches: Babel overrides per directory, `compilationMode: 'annotation'` which only compiles functions marked `"use memo"`, and runtime gating with a feature flag {e4}. With gating, the Compiler wraps the optimized code in a runtime check, and if the gate returns true the optimized version runs, otherwise the original code runs {e4}. Keep `panicThreshold` at `'none'` for production so components that cannot be compiled are skipped instead of breaking the build {e11}. Pin the Compiler to an exact version instead of a SemVer range, because react.dev recommends that when test coverage is not good {e9}. Out of the 900 components, pick the first directory by two criteria: it contains the slow interaction that the Profiler and RUM pointed to (filtering the order list), and it has few lint violations left after step 3, so the A/B test measures impact directly on the number you need to improve {e22}.

**5. Verify.** Components optimized by the Compiler show a "Memo ✨" badge in React DevTools {e10}. Gating lets you run A/B tests to measure the real-world impact of the Compiler {e4}. Compare INP p75 and Profiler render times between the two groups against the baseline from step 1, split by mobile and desktop because web.dev recommends measuring INP at the 75th percentile of field data per device type {e19}. Errors that throw are caught through `onUncaughtError` and `onCaughtError` on `createRoot` {e20}, and you tag each report with the gate group to compare error rates between the groups {e22}. A "missing update" bug does not throw, so you also need business signals per gate group: the completion rate of the main flows, how often users reload the page right after an action, and manual smoke tests of the flows in the newly enabled directory with the gate on and off {e22}. Example thresholds for moving on to the next directory: run for at least 2 weeks, a few thousand page views per group, INP p75 no worse than the baseline and no rise in the error rate {e21}. Wherever something breaks, add `"use no memo"` to isolate it {e5}, with a ticket, because opt-out directives must be temporary {e15}.
## Trap: the obvious fix that is wrong
**Enable the Compiler for the whole app and delete every `useMemo`/`useCallback` to tidy up.** This is a common reflex after reading that the Compiler memoizes automatically {e17}. It is wrong in two ways. First, for existing code react.dev recommends leaving existing memoization in place or testing carefully before removing it, because removing it can change the compilation output {e3}. Second, the Compiler may memoize differently from your manual approach, so code that relies on memoization for correctness ends up with effects over-firing, infinite loops or missing updates {e5}. With end-to-end tests covering only checkout, these bugs reach production.

**Seeing a bug after removing a memo and adding `useMemo` back.** This keeps the root bug in place. `useMemo` is an optimization, not a semantic guarantee, React may throw away the cache, and then the effect re-fires {e1}.

**Sprinkling `"use no memo"` on every broken component and calling it done.** This directive is a temporary escape hatch that needs a ticket and a removal plan {e15}. The directive opts the function out of compilation {e15}. The concrete cost: that component loses optimization for as long as the directive stays, while the Rules of React violation inside it is still there and resurfaces as soon as someone removes the directive.
## Trade-offs
- **When not to enable it right away.** Without good end-to-end tests, react.dev recommends pinning an exact version and checking manually on every upgrade {e9}. Changing memoization, including when upgrading the Compiler, can make a `useEffect` over-fire or under-fire {e9}.
- **The benefit is not guaranteed.** Meta Quest Store saw initial loads and cross-page navigations improve by up to 12% and certain interactions run more than 2.5 times faster, but react.dev also says your mileage may vary {e9}. In an app where most interactions replace a page or a whole section, memoization is usually unnecessary {e1}. So you measure in step 1 and step 5 instead of enabling it on faith. If the A/B test shows neutral INP, the reasons to keep going are less manual memoization to maintain and a linter that already blocks Rules of React violations, while the reasons to stop are a larger bundle and an extra build step {e22}. The deciding numbers are the error rate per gate group and page load time: if neither gets worse you keep going, if either does you stop {e21}.
- **The cost of a gradual rollout.** Gating runs either the optimized version or the original code depending on the gate {e4}. It follows that both versions are in the bundle, so the bundle is larger during the A/B period {e18}. The build also gains a Babel step. Since `@vitejs/plugin-react` 6.0.0 the inline Babel option in the plugin has been removed, and Vite enables the Compiler with `reactCompilerPreset` run through `@rolldown/plugin-babel`, while older plugin versions use the `babel` option {e10}.
- **The Compiler does not replace every memo.** The Compiler only memoizes components and hooks, and its memoization is not shared across components {e3}. A heavy calculation used in many places should still have its own cache outside React {e3}. `useMemo`/`useCallback` remain a valid escape hatch, for example when a memoized value is used as an effect dependency {e3}.
- **Incompatible libraries.** The `incompatible-library` lint recognizes APIs from a known list of libraries, and that lets the Compiler automatically skip components that call those APIs {e7}. Interior-mutability APIs outside that list, such as the hand-written store in the repro, are not protected: you have to fix them yourself or add `"use no memo"`, and react.dev asks you to file an issue when the linter does not skip them automatically {e7}. Optimizing those spots means changing how you use the library or waiting for it to update.
## Follow-up questions
- **Does the Compiler delete the `useMemo` you wrote by hand?** No, it preserves existing `useMemo`, `useCallback` and `React.memo` calls {e14}. It only compiles a component when its inference matches or exceeds the manual memoization, so a missing dependency in `useMemo` leaves that component unoptimized {e14}.
- **What about Rules of React violations the linter does not catch?** The Compiler skips code it sees might break the rules {e5}. Runtime issues happen when a violation is subtle enough that the Compiler cannot detect it and mistakenly compiles that component {e5}. The way to isolate it is `"use no memo"`, and if the bug disappears it is likely a Rules of React violation {e5}.
- **Are `memo` plus `useCallback` enough to stop a child re-rendering?** Not if you still pass an inline arrow function. react.dev points out that an arrow function creates a new function every render and so breaks memoization {e3}. The repro measures it: `Row` with `memo` plus `useCallback` renders 1 time across 6 parent renders, while passing an inline arrow makes it render 6 times, the same as without `memo` {e6}. `memo` compares each prop with `Object.is` {e2}, which is [[Referential equality]].
- **After two weeks of A/B, the Compiler group's INP p75 is almost unchanged from 350 ms {e16}. Now what?** 350 ms is still in web.dev's "needs improvement" band, meaning above 200 ms and at most 500 ms {e19}. So the Compiler did not remove the main bottleneck, and the next step is to record the filter interaction in the Performance panel to find long tasks instead of waiting on the Compiler. Whether to keep enabling it or stop is decided by the error rate per gate group and page load time, using the assumed thresholds from step 5 {e21}. Giving you data to decide on full adoption is exactly what the A/B test is for {e4}.
- **E2E only covers checkout, and a "missing update" bug does not throw. How do you detect it before users report it?** `onUncaughtError` and `onCaughtError` on `createRoot` only catch errors that are thrown {e20}. For silent bugs, compare business signals between the two gate groups: flow completion rate, how often users reload right after an action, and manual smoke tests with the gate on and off {e22}. If the Compiler group clearly diverges on one flow, turn the gate off for that directory and remove memoization in the suspicious component to check it, as the debugging page describes {e5}.
## 60-second model answer
There are two kinds of memoization. Removing a performance memo only makes code slower. Removing a memo that hides a logic bug makes effects re-fire or the UI freeze, and react.dev says to fix that root cause first {e1}. I measure a baseline with the Profiler on a production build plus INP from RUM, then enable the recommended react-hooks lint, which finds Rules of React violations even without the Compiler {e8}. I fix root causes: objects move inside effects, state updates become immutable {e6}. Then I enable the Compiler directory by directory, A/B test it with gating {e4}, and pin the version because tests are thin {e9}. The trap is enabling it everywhere and deleting every memo, since the Compiler may memoize differently {e5}. The cost is a larger bundle during A/B, so I expand only when INP p75 and per-group error rates do not get worse {e21}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useMemo
  ghi-chu: Tài liệu useMemo. Viết rằng chỉ dựa vào useMemo như tối ưu, code không chạy được khi thiếu nó thì sửa gốc trước. Viết rằng useMemo không phải bảo đảm ngữ nghĩa, React có thể bỏ giá trị đã cache và khi đó effect chạy lại, nên tốt hơn là chuyển object vào trong effect. Mục đo hiệu năng khuyên dùng CPU Throttling, đo trên bản build production, và nói app có tương tác thô (thay cả trang) thường không cần memo.
- id: e2
  loai: nguon
  url: https://react.dev/reference/react/memo
  ghi-chu: Tài liệu memo. Viết rằng chỉ dựa vào memo như tối ưu, và mặc định React so từng prop bằng Object.is.
- id: e3
  loai: nguon
  url: https://react.dev/learn/react-compiler/introduction
  ghi-chu: Giới thiệu React Compiler. Nói độ an toàn khi đưa lên production phụ thuộc sức khỏe codebase và mức tuân thủ Rules of React. Với code hiện có, khuyên giữ memo đang có hoặc test kỹ trước khi xóa vì xóa có thể đổi output biên dịch. useMemo/useCallback vẫn là lối thoát, ví dụ giá trị memo làm dependency của effect. Compiler chỉ memo component và hook, memo không dùng chung giữa các component. Note chỉ ra arrow function inline phá memo dù đã dùng useCallback.
- id: e4
  loai: nguon
  url: https://react.dev/learn/react-compiler/incremental-adoption
  ghi-chu: Hướng dẫn bật Compiler từng phần. Ba cách gồm Babel overrides theo thư mục, compilationMode annotation với "use memo", runtime gating bằng feature flag. Gating bọc code tối ưu trong phép kiểm lúc chạy, cổng true thì chạy bản tối ưu, ngược lại chạy code gốc. Nói có thể chạy A/B test để đo tác động thật.
- id: e5
  loai: nguon
  url: https://react.dev/learn/react-compiler/debugging
  ghi-chu: Trang debugging của Compiler. Nói Compiler bỏ qua code có thể vi phạm Rules of React, lỗi runtime xảy ra khi vi phạm tinh vi không phát hiện được. Một cách chính làm gãy app là code dựa vào memo để chạy đúng, Compiler có thể memo khác nên gây effect chạy quá nhiều, vòng lặp vô hạn, mất cập nhật. Khuyên dùng "use no memo" để cô lập và gỡ hết memo để kiểm app còn đúng.
- id: e6
  loai: chay
  repro: repro/react-05/
- id: e7
  loai: nguon
  url: https://react.dev/reference/eslint-plugin-react-hooks/lints/incompatible-library
  ghi-chu: Rule incompatible-library. Viết rằng cái gì gãy với useMemo thủ công cũng gãy với memo tự động của Compiler, định nghĩa interior mutability là object giữ trạng thái ẩn thay đổi theo thời gian dù tham chiếu không đổi, và nói khi lint nhận ra API thuộc một danh sách đã biết thì Compiler có thể tự bỏ qua component dùng các API đó; linter không tự bỏ qua thì mời báo issue.
- id: e8
  loai: nguon
  url: https://react.dev/reference/eslint-plugin-react-hooks
  ghi-chu: Tổng quan eslint-plugin-react-hooks. Chẩn đoán của React Compiler được plugin hiện ra và dùng được cả khi app chưa bật Compiler. Danh sách rule trong preset recommended có immutability, incompatible-library, preserve-manual-memoization.
- id: e9
  loai: nguon
  url: https://react.dev/blog/2025/10/07/react-compiler-1
  ghi-chu: Bài công bố React Compiler 1.0 ngày 7/10/2025. Có số liệu Meta Quest Store (tới 12%, trên 2.5 lần) kèm lưu ý kết quả có thể khác. Mục nâng cấp nói đổi cách memo có thể làm useEffect chạy thừa hoặc thiếu, khuyên ghim phiên bản chính xác nếu test chưa phủ tốt.
- id: e10
  loai: nguon
  url: https://react.dev/learn/react-compiler/installation
  ghi-chu: Hướng dẫn cài đặt. Component được Compiler tối ưu hiện huy hiệu Memo ✨ trong React DevTools. Mục Vite viết rằng với @vitejs/plugin-react từ 6.0.0 dùng reactCompilerPreset qua @rolldown/plugin-babel, và ghi chú rằng ở bản 6.0.0 tùy chọn Babel inline đã bị bỏ, bản cũ hơn dùng tùy chọn babel của plugin.
- id: e11
  loai: nguon
  url: https://react.dev/reference/react-compiler/panicThreshold
  ghi-chu: Tùy chọn panicThreshold. Mặc định và khuyên dùng cho production là none, bỏ qua component không biên dịch được và tiếp tục build.
- id: e12
  loai: nguon
  url: https://react.dev/reference/react/Profiler
  ghi-chu: Tài liệu Profiler. Profiling bị tắt trong bản production mặc định, muốn đo production phải dùng bản build riêng có bật profiling.
- id: e13
  loai: nguon
  url: https://react.dev/reference/eslint-plugin-react-hooks/lints/immutability
  ghi-chu: Rule immutability. Props và state là snapshot bất biến, không được mutate, phải tạo mảng hoặc object mới.
- id: e14
  loai: nguon
  url: https://react.dev/reference/eslint-plugin-react-hooks/lints/preserve-manual-memoization
  ghi-chu: Rule preserve-manual-memoization. Compiler giữ useMemo, useCallback, React.memo có sẵn và chỉ biên dịch khi suy luận của nó khớp hoặc vượt memo thủ công, dependency thiếu cản tối ưu.
- id: e15
  loai: nguon
  url: https://react.dev/reference/react-compiler/directives
  ghi-chu: Tài liệu directive. "use no memo" đưa một hàm ra khỏi biên dịch. Directive tắt biên dịch nên là tạm thời, kèm TODO, ticket và kế hoạch gỡ.
- id: e16
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e17
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng đây là phản xạ hay gặp, chưa có nguồn thống kê. Việc cách làm này rủi ro thì đã có nguồn ở e3 và e5.
- id: e18
  loai: chua-kiem
  ghi-chu: Suy luận từ mô tả gating ở e4 (chạy bản tối ưu hoặc code gốc lúc chạy), chưa đo kích thước bundle thật vì gói Compiler không có trong repo.
- id: e19
  loai: nguon
  url: https://web.dev/articles/inp
  ghi-chu: Bài INP của web.dev. INP không quá 200 mili giây là tốt, trên 200 và không quá 500 mili giây là cần cải thiện, trên 500 là kém. Khuyên đo ở p75 của dữ liệu thực địa, tách mobile và desktop.
- id: e20
  loai: nguon
  url: https://react.dev/reference/react-dom/client/createRoot
  ghi-chu: Tài liệu createRoot. Có các tùy chọn onUncaughtError, onCaughtError, onRecoverableError để tự làm hệ thống báo lỗi; onUncaughtError được gọi khi lỗi bị ném mà Error Boundary không bắt.
- id: e21
  loai: chua-kiem
  ghi-chu: Ngưỡng giả định để minh họa cách ra quyết định (thời gian chạy, cỡ mẫu, tiêu chí không xấu hơn baseline), không phải con số từ nguồn chính thức hay số đo thật.
- id: e22
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách chọn thư mục bật trước, cách gắn nhãn nhóm gate vào báo cáo lỗi, các tín hiệu nghiệp vụ để phát hiện lỗi im lặng và lý do bật tiếp hay dừng khi A/B trung tính. Chưa có nguồn chính thức nêu đúng các bước này.
:::
