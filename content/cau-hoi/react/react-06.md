---
id: react-06
mang: react
tang: sau
tags: [stale-closure, useeffect, setinterval, useeffectevent, updater-function]
lien-quan: [react-08, react-09, react-07]
cap-nhat: 2026-12-04
---

:::vi
# Bộ đếm setInterval đứng yên ở 1: stale closure trong useEffect
## Tình huống
Giả sử một màn hình có bộ đếm tự tăng mỗi 1 giây, viết bằng `setInterval` trong `useEffect` với mảng dependency rỗng, callback gọi `setCount(count + step)` {e12}. Trên màn hình, số tăng lên 1 rồi đứng yên mãi. Một đồng nghiệp làm theo cảnh báo của linter, thêm `count` vào dependency: số đã tăng đúng, nhưng log cho thấy interval bị hủy và tạo lại sau mỗi lần đếm, và mỗi lần người dùng bấm nút sửa số bằng tay thì nhịp đếm bị lệch.

Đề bài thêm một ràng buộc: bước nhảy `step` do người dùng chỉnh được trong lúc bộ đếm đang chạy.
## Câu hỏi
Vì sao bộ đếm kẹt ở 1, vì sao thêm `count` vào dependency lại sinh vấn đề khác, và bạn chọn cách sửa nào giữa [[Updater function]], `useEffectEvent`, `useRef` hay đổi thiết kế, với cái giá của từng cách?
## Sơ đồ
Mỗi lần render tạo một closure mới, nhưng interval chỉ giữ closure của lần render đầu:

```mermaid
sequenceDiagram
  participant R1 as Render 1 (count = 0)
  participant E as Effect deps rỗng
  participant T as Interval
  participant R2 as Render 2 (count = 1)
  R1->>E: chạy setup một lần
  E->>T: setInterval(tick, 1000)
  Note over T: tick giữ closure của Render 1
  T->>R2: setCount(0 + 1)
  T->>R2: setCount(0 + 1) lần nữa
  Note over R2: giá trị không đổi, màn hình đứng ở 1
```

Chọn cách sửa theo câu hỏi "callback cần đọc gì":

```mermaid
flowchart TD
  A["Callback của interval cần đọc gì?"] --> B{"Chỉ state trước đó để tính state mới?"}
  B -- Có --> C["Updater function: setCount(c => c + 1), deps rỗng"]
  B -- Không, cần props hoặc state khác --> D{"Giá trị đó có nên khởi động lại interval không?"}
  D -- Có, ví dụ đổi chu kỳ --> E["Đưa vào dependency, chấp nhận tạo lại interval"]
  D -- Không --> F{"React 19.2 trở lên?"}
  F -- Có --> G["useEffectEvent cho phần đọc giá trị mới nhất"]
  F -- Không --> H["useRef giữ callback mới nhất, cập nhật trong effect"]
  A --> I{"Thật ra cần thời gian thực đã trôi qua?"}
  I -- Có --> J["Đổi thiết kế: tính từ mốc thời gian, interval chỉ để vẽ lại"]
```
## Cách xử lý
**1. Đo: đếm số lần setup và cleanup.** Đặt `console.count('setup')` trong thân effect và `console.count('cleanup')` trong hàm cleanup, rồi chạy bộ đếm vài giây. Bản deps rỗng chỉ in `setup` một lần, còn bản có `count` trong dependency in một cặp cleanup và setup sau mỗi lần đếm. Repro đi kèm đo đúng con số này bằng đồng hồ giả: sau 5 giây, bản deps rỗng tạo 1 interval và đứng ở 1, bản thêm `count` ra 5 nhưng tạo 6 interval và hủy 5 {e2}.

**2. Khoanh vùng: closure nào đang chạy.** Đặt breakpoint trong callback của interval ở tab Sources, nhìn mục Closure trong Scope: `count` luôn là 0. Lý do nằm ở JavaScript chứ không riêng React: closure cho hàm truy cập phạm vi bao ngoài, và được tạo ra đúng lúc hàm được tạo {e3}. Callback tạo ở render đầu nên mãi thấy `count` của render đầu, tức một [[Stale closure]]. react.dev mô tả đúng ca này: vì "nói dối" React rằng effect không phụ thuộc gì, React giữ mãi hàm `onTick` của lần render đầu, khi đó `count` là 0, nên mỗi giây nó gọi `setCount(0 + 1)` {e4}. Linter `react-hooks/exhaustive-deps` báo thiếu dependency ngay tại dòng này, và react.dev khuyên coi lỗi lint đó như lỗi biên dịch {e4}.

**3. Sửa: chọn theo thứ callback cần đọc.**

- Chỉ cần state trước đó: truyền [[Updater function]] `setCount(c => c + 1)`. React xếp hàm này vào hàng đợi và tính state mới từ state đang chờ, nên effect không còn phụ thuộc `count` và không phải cleanup rồi setup lại interval mỗi lần đếm {e1} {e5}.
- Cần đọc thêm giá trị khác mà không muốn khởi động lại timer (ở đây là `step`): dùng `useEffectEvent`. Tài liệu có đúng ví dụ timer: Effect Event đọc `count` và `increment` mới nhất mà interval không bị tạo lại {e6}. Hook này có từ React 19.2 {e8}.
- Còn ở bản React cũ hơn: cất callback mới nhất vào `useRef`, cập nhật `ref.current` trong một effect, interval gọi `ref.current()`. Không ghi `ref.current` ngay trong thân render, vì react.dev cấm đọc hoặc ghi `ref.current` khi render, trừ lúc khởi tạo {e9}.

**4. Kiểm lại.** Viết test với đồng hồ giả (fake timers của Vitest hoặc Jest, hay một đồng hồ tự viết như repro) và `act`: đẩy thời gian 5 giây, kiểm giá trị hiển thị **và** số lần gọi `setInterval`, đúng như repro làm {e2}. Trong repro, ba cách sửa đều ra 5 với đúng 1 interval {e2}. Kiểm thêm kịch bản đổi `step` giữa chừng: đổi từ 1 lên 5 ở giây thứ 2, `useEffectEvent` và `useRef` ra 12, còn bản updater chỉ ra 4 vì `step` trong closure vẫn là 1 {e2}. Cuối cùng bật [[Strict Mode]] ở development: React chạy thêm một vòng setup và cleanup để lộ lỗi thiếu [[Cleanup]] {e10}. Bản có cleanup vẫn ra 5 với 1 interval còn chạy, bản quên `clearInterval` đếm gấp đôi thành 10 {e2}.
## Bẫy: cách sửa hiển nhiên mà sai
**Bẫy 1: thêm `count` vào dependency rồi coi là xong.** Giá trị đúng, nhưng chính react.dev gọi đây là "không lý tưởng" vì effect cleanup và setup lại mỗi khi `count` đổi {e1}. Cái giá thấy được: mỗi lần `count` đổi vì lý do khác, như người dùng bấm nút, interval bị tạo lại và nhịp đếm bị lùi. Trong repro, người dùng bấm `+10` ở mốc 900 ms thì lần tăng tự động đầu tiên rơi vào 1900 ms thay vì 1000 ms {e2}.

**Bẫy 2: thêm dòng `eslint-disable` để giữ mảng rỗng.** Bài blog React 19.2 thừa nhận phần lớn người dùng xử lý kiểu này bằng cách tắt luật lint và bỏ dependency, và chỉ ra rằng làm vậy dẫn tới lỗi vì linter không còn giúp giữ dependency đúng khi effect thay đổi về sau {e8}. Ví dụ bộ đếm của react.dev là đúng lỗi này: tắt lint thì bộ đếm mãi gọi `setCount(0 + 1)` {e4}.

**Bẫy 3: đổi sang updater rồi tưởng đã hết stale closure.** Updater chỉ làm `count` không còn cũ. Mọi giá trị khác mà callback đọc, như `step`, vẫn là giá trị của lần render tạo ra closure: repro cho thấy bản updater ra 4 thay vì 12 sau khi người dùng đổi `step` {e2}. Ngược lại, dùng `useEffectEvent` để giấu một giá trị đáng lẽ phải khởi động lại effect cũng sai: tài liệu cấm dùng nó để né khai báo dependency {e7}.
## Đánh đổi
- **Updater function:** rẻ nhất và không cần API mới, nhưng chỉ giải quyết state tính từ state trước. Hàm phải thuần, vì trong Strict Mode React gọi updater hai lần ở development để tìm chỗ không thuần {e5}.
- **`useEffectEvent`:** đúng ý nghĩa nhất cho phần "đọc giá trị mới nhất", nhưng cần React 19.2 trở lên và `eslint-plugin-react-hooks` bản mới nhất để linter không đòi thêm nó vào dependency {e8}. Hàm Effect Event chỉ được gọi trong Effect hoặc Effect Event khác, không gọi khi render và không truyền xuống component hay Hook khác {e7}. Danh tính của nó cố ý đổi sau mỗi render, nên không thể dùng thay `useCallback` cho prop {e7}.
- **`useRef` giữ callback:** chạy được ở mọi bản React có Hook, nhưng là quy ước tự viết: phải nhớ cập nhật trong effect chứ không trong render {e9}. Thay đổi ref cũng không gây render lại, nên đừng đặt giá trị cần hiển thị vào đó {e9}. Giữa lúc render xong và lúc effect cập nhật ref có một khoảng ngắn mà tick có thể gọi callback cũ {e13}.
- **Khi nào không dùng cả ba:** nếu giá trị đổi thật sự nên khởi động lại timer, ví dụ người dùng đổi chu kỳ đếm, thì để nó trong dependency và chấp nhận interval được tạo lại {e13}. Nếu thứ cần hiển thị là thời gian thực đã trôi qua thì đừng cộng dồn theo tick: trình duyệt áp độ trễ tối thiểu cho timer ở tab không hoạt động, Firefox desktop là 1 giây {e11}. Hãy lưu mốc bắt đầu và tính lại từ `performance.now()` hoặc `Date.now()` mỗi lần vẽ {e13}.
## Câu đào sâu
- **Strict Mode làm effect chạy hai lần thì bộ đếm có tăng gấp đôi không?** Chỉ khi thiếu cleanup. React chạy thêm một vòng setup và cleanup ở development chính là để lộ lỗi này {e10}. Repro: có `clearInterval` thì vẫn ra 5, quên thì ra 10 {e2}.
- **Updater bị gọi hai lần trong Strict Mode có làm sai số không?** Không, nếu updater thuần: React gọi hai lần để tìm chỗ không thuần, chỉ ở development, và bỏ kết quả của một lần {e5}.
- **Sao không đưa hàm từ `useEffectEvent` vào dependency hay truyền nó xuống con?** Danh tính của nó cố ý đổi sau mỗi render, và nó chỉ được gọi trong Effect của cùng component {e7}. Đưa vào dependency thì effect chạy lại sau mỗi render, đúng thứ mình muốn tránh.
- **Vì sao không cập nhật `ref.current = callback` ngay trong thân component cho gọn?** react.dev cấm đọc hoặc ghi `ref.current` trong lúc render, trừ khởi tạo, vì component phải hành xử như hàm thuần {e9}.
- **Bộ đếm ngược cho phiên thanh toán thì sao?** Không tin số tick: tab nền bị giãn timer, Firefox desktop tối thiểu 1 giây {e11}. Lưu thời điểm hết hạn, mỗi lần vẽ thì tính phần còn lại từ đồng hồ {e13}.
## Trả lời mẫu 60 giây
Bộ đếm kẹt ở 1 vì callback của interval là closure của lần render đầu, lúc đó count bằng 0, nên mỗi tick nó đặt 0 cộng 1 {e3} {e4}. Thêm count vào dependency thì đúng giá trị nhưng interval bị tạo lại sau mỗi lần đếm {e1}. Tôi đo bằng đồng hồ giả và đếm số lần gọi setInterval: repro ra 6 interval cho 5 giây, và một lần bấm ở 900 ms đẩy nhịp sang 1900 ms {e2}. Nếu callback chỉ cần state trước, tôi dùng updater function {e1}. Nếu nó phải đọc thêm props hay state khác mà không khởi động lại timer, tôi dùng useEffectEvent từ React 19.2, hoặc ref cập nhật trong effect ở bản cũ hơn {e6} {e8} {e9}. Đánh đổi: updater vẫn đọc step cũ, còn tắt lint là giấu lỗi {e2} {e4}. Nếu cần thời gian thực, tôi tính từ mốc thời gian, vì tab nền bị giãn timer {e11}.
:::

:::en
# The setInterval counter stops at 1: a stale closure in useEffect
## Scenario
Suppose a screen has a counter that increments every 1 second, written with `setInterval` inside a `useEffect` with an empty dependency array, and the callback calls `setCount(count + step)` {e12}. On screen the number goes up to 1 and then stays there forever. A teammate follows the linter warning and adds `count` to the dependencies: the number now increments correctly, but the logs show the interval being torn down and recreated after every tick, and whenever the user presses a button that changes the number by hand, the rhythm of the counter shifts.

The task adds one constraint: the user can change the increment `step` while the counter is running.
## Question
Why does the counter get stuck at 1, why does adding `count` to the dependencies cause a different problem, and which fix do you pick between an [[Updater function]], `useEffectEvent`, `useRef` or a redesign, and what does each one cost?
## Diagram
Every render creates a new closure, but the interval only holds the closure from the first render:

```mermaid
sequenceDiagram
  participant R1 as Render 1 (count = 0)
  participant E as Effect with empty deps
  participant T as Interval
  participant R2 as Render 2 (count = 1)
  R1->>E: runs setup once
  E->>T: setInterval(tick, 1000)
  Note over T: tick holds the closure of Render 1
  T->>R2: setCount(0 + 1)
  T->>R2: setCount(0 + 1) again
  Note over R2: value does not change, screen stays at 1
```

Pick the fix by asking "what does the callback need to read":

```mermaid
flowchart TD
  A["What does the interval callback need to read?"] --> B{"Only the previous state to compute the next state?"}
  B -- Yes --> C["Updater function: setCount(c => c + 1), empty deps"]
  B -- No, it needs other props or state --> D{"Should that value restart the interval?"}
  D -- Yes, for example a new period --> E["Keep it in the dependencies, accept a recreated interval"]
  D -- No --> F{"React 19.2 or later?"}
  F -- Yes --> G["useEffectEvent for the part that reads the latest values"]
  F -- No --> H["useRef holding the latest callback, updated in an effect"]
  A --> I{"Do you actually need real elapsed time?"}
  I -- Yes --> J["Redesign: compute from a timestamp, the interval only triggers a redraw"]
```
## How to approach it
**1. Measure: count setups and cleanups.** Put `console.count('setup')` in the effect body and `console.count('cleanup')` in the cleanup function, then let the counter run for a few seconds. The empty-deps version prints `setup` once, while the version with `count` in the dependencies prints a cleanup and setup pair after every tick. The accompanying repro measures exactly these numbers with a fake clock: after 5 seconds the empty-deps version created 1 interval and stays at 1, while the version with `count` reaches 5 but created 6 intervals and cleared 5 {e2}.

**2. Narrow it down: which closure is running.** Set a breakpoint inside the interval callback in the Sources tab and look at the Closure entry under Scope: `count` is always 0. The reason is JavaScript, not React specifically: a closure gives a function access to its outer scope, and it is created at the moment the function is created {e3}. The callback was created during the first render, so it always sees the first render's `count`, which is a [[Stale closure]]. react.dev describes this exact case: because you "lied" to React that the Effect depends on nothing, React keeps using the `onTick` function from the initial render forever, when `count` was 0, so every second it calls `setCount(0 + 1)` {e4}. The `react-hooks/exhaustive-deps` linter flags the missing dependency on this very line, and react.dev recommends treating that lint error as a compilation error {e4}.

**3. Fix: choose by what the callback needs to read.**

- Only the previous state: pass an [[Updater function]] `setCount(c => c + 1)`. React queues this function and computes the next state from the pending state, so the effect no longer depends on `count` and does not have to clean up and set up the interval again on every tick {e1} {e5}.
- It also needs another value without restarting the timer (here `step`): use `useEffectEvent`. The docs have this exact timer example: an Effect Event reads the latest `count` and `increment` without the interval being recreated {e6}. This Hook ships in React 19.2 {e8}.
- On an older React version: keep the latest callback in a `useRef`, update `ref.current` inside an effect, and have the interval call `ref.current()`. Do not write `ref.current` directly in the render body, because react.dev forbids reading or writing `ref.current` during rendering, except for initialization {e9}.

**4. Verify.** Write a test with a fake clock (Vitest or Jest fake timers, or a hand-written clock like the repro's) and `act`: advance time by 5 seconds and assert both the displayed value **and** the number of `setInterval` calls, exactly as the repro does {e2}. In the repro, all three fixes reach 5 with exactly 1 interval {e2}. Also test changing `step` midway: changing it from 1 to 5 at the 2-second mark, `useEffectEvent` and `useRef` reach 12, while the updater version only reaches 4 because `step` in its closure is still 1 {e2}. Finally turn on [[Strict Mode]] in development: React runs an extra setup and cleanup cycle to surface missing [[Cleanup]] {e10}. The version with cleanup still reaches 5 with 1 interval running, and the version that forgets `clearInterval` counts double, to 10 {e2}.
## Trap: the obvious fix that is wrong
**Trap 1: add `count` to the dependencies and call it done.** The value is right, but react.dev itself calls this "not ideal" because the Effect cleans up and sets up again every time `count` changes {e1}. The visible cost: whenever `count` changes for another reason, such as a button press, the interval is recreated and the rhythm slips. In the repro, a `+10` press at 900 ms pushes the first automatic increment to 1900 ms instead of 1000 ms {e2}.

**Trap 2: add an `eslint-disable` line to keep the empty array.** The React 19.2 blog post admits that most users handle this by disabling the lint rule and excluding the dependency, and points out that this leads to bugs because the linter can no longer keep the dependencies correct when the effect changes later {e8}. react.dev's counter example is exactly this bug: with the lint suppressed, the counter calls `setCount(0 + 1)` forever {e4}.

**Trap 3: switch to an updater and assume the stale closure is gone.** The updater only stops `count` from being stale. Every other value the callback reads, such as `step`, is still the value from the render that created the closure: the repro shows the updater version reaching 4 instead of 12 after the user changes `step` {e2}. Conversely, using `useEffectEvent` to hide a value that should restart the effect is also wrong: the docs forbid using it to avoid declaring dependencies {e7}.
## Trade-offs
- **Updater function:** the cheapest option and needs no new API, but it only covers state computed from the previous state. It must be pure, because in Strict Mode React calls updaters twice in development to find impurities {e5}.
- **`useEffectEvent`:** the most accurate fit for "read the latest values", but it needs React 19.2 or later and the latest `eslint-plugin-react-hooks` so the linter does not ask you to add it to the dependencies {e8}. An Effect Event may only be called from an Effect or another Effect Event, not during rendering, and must not be passed to other components or Hooks {e7}. Its identity intentionally changes on every render, so it cannot replace `useCallback` for a prop {e7}.
- **`useRef` holding the callback:** works in every React version with Hooks, but it is a hand-rolled convention: you must remember to update it in an effect, not during render {e9}. Changing a ref does not trigger a re-render either, so never put a value you need to display in it {e9}. Between the end of render and the effect updating the ref there is a short window in which a tick can call the old callback {e13}.
- **When to use none of them:** if a changing value genuinely should restart the timer, for example the user changes the counting period, keep it in the dependencies and accept that the interval is recreated {e13}. If what you display is real elapsed time, do not accumulate ticks: browsers enforce a minimum timer delay in inactive tabs, 1 second on Firefox desktop {e11}. Store the start timestamp and recompute from `performance.now()` or `Date.now()` on every redraw {e13}.
## Follow-up questions
- **Strict Mode runs the effect twice, so does the counter go up twice as fast?** Only if cleanup is missing. React runs the extra setup and cleanup cycle in development precisely to surface this bug {e10}. Repro: with `clearInterval` it still reaches 5, without it the count reaches 10 {e2}.
- **Does calling the updater twice in Strict Mode break the count?** No, as long as the updater is pure: React calls it twice to find impurities, in development only, and ignores the result of one of the calls {e5}.
- **Why not put the function from `useEffectEvent` in the dependencies or pass it to a child?** Its identity intentionally changes on every render, and it may only be called from Effects in the same component {e7}. Putting it in the dependencies would rerun the effect after every render, which is exactly what you wanted to avoid.
- **Why not just write `ref.current = callback` in the component body?** react.dev forbids reading or writing `ref.current` during rendering, except for initialization, because the component must behave like a pure function {e9}.
- **What about a checkout session countdown?** Do not trust the tick count: background tabs stretch timers, at least 1 second on Firefox desktop {e11}. Store the expiry time and compute the remaining time from the clock on every redraw {e13}.
## 60-second model answer
The counter sticks at 1 because the interval callback is a closure from the first render, when count was 0, so every tick sets 0 plus 1 {e3} {e4}. Adding count to the dependencies fixes the value but recreates the interval after every tick {e1}. I measure it with a fake clock and count setInterval calls: the repro shows 6 intervals in 5 seconds, and a press at 900 ms pushes the next tick to 1900 ms {e2}. If the callback only needs previous state, I use an updater function {e1}. If it must read other props or state without restarting the timer, I use useEffectEvent from React 19.2, or a ref updated in an effect on older versions {e6} {e8} {e9}. Trade-offs: an updater still reads a stale step, and suppressing lint hides bugs {e2} {e4}. For real elapsed time, I compute from a timestamp, because background tabs throttle timers {e11}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useEffect#updating-state-based-on-previous-state-from-an-effect
  ghi-chu: "Mục Updating state based on previous state from an Effect: thêm count vào dependency làm Effect cleanup và setup lại mỗi khi count đổi («This is not ideal»), cách sửa là truyền updater c => c + 1 để Effect không còn phụ thuộc count."
- id: e2
  loai: chay
  repro: repro/react-06/
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Closures
  ghi-chu: "MDN định nghĩa closure cho hàm truy cập phạm vi bao ngoài và được tạo đúng lúc hàm được tạo («closures are created every time a function is created, at function creation time»)."
- id: e4
  loai: nguon
  url: https://react.dev/learn/removing-effect-dependencies#why-is-suppressing-the-dependency-linter-so-dangerous
  ghi-chu: "Deep Dive dùng đúng ví dụ bộ đếm setInterval với deps rỗng và tắt lint: React giữ mãi onTick của lần render đầu (count là 0) nên luôn gọi setCount(0 + 1). Trang khuyên coi lỗi lint dependency như lỗi biên dịch."
- id: e5
  loai: nguon
  url: https://react.dev/reference/react/useState#setstate-parameters
  ghi-chu: "Truyền hàm làm nextState thì nó là updater function, phải thuần, nhận state đang chờ và trả state mới, React xếp vào hàng đợi. Phần Caveats: trong Strict Mode React gọi updater hai lần ở development và bỏ kết quả của một lần."
- id: e6
  loai: nguon
  url: https://react.dev/reference/react/useEffectEvent#using-a-timer-with-latest-values
  ghi-chu: "Ví dụ Timer: Effect Event onTick đọc count và increment mới nhất mà không làm interval khởi động lại."
- id: e7
  loai: nguon
  url: https://react.dev/reference/react/useEffectEvent#caveats
  ghi-chu: "Caveats: Effect Event chỉ gọi trong Effect hoặc Effect Event khác, không gọi khi render, không truyền cho component hay Hook khác; không dùng useEffectEvent để né khai báo dependency; danh tính cố ý đổi sau mỗi render."
- id: e8
  loai: nguon
  url: https://react.dev/blog/2025/10/01/react-19-2#use-effect-event
  ghi-chu: "Bài phát hành React 19.2 liệt kê useEffectEvent trong New React Features. Trích: «To solve this, most users just disable the lint rule and exclude the dependency.» Cần nâng eslint-plugin-react-hooks@latest để linter không thêm Effect Event vào dependency."
- id: e9
  loai: nguon
  url: https://react.dev/reference/react/useRef#caveats
  ghi-chu: "Caveats của useRef: «Changing a ref does not trigger a re-render.» và «Do not write or read ref.current during rendering, except for initialization.»"
- id: e10
  loai: nguon
  url: https://react.dev/reference/react/StrictMode
  ghi-chu: "Strict Mode ở development: component chạy lại Effect thêm một lần để tìm lỗi do thiếu cleanup («re-run Effects an extra time to find bugs caused by missing Effect cleanup»)."
- id: e11
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout#timeouts_in_inactive_tabs
  ghi-chu: "Trình duyệt áp độ trễ tối thiểu cho timeout ở tab không hoạt động, chi tiết tùy trình duyệt; Firefox desktop tối thiểu 1 giây."
- id: e12
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e13
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm, chưa có nguồn hay repro riêng - khi nào nên để giá trị trong dependency, khoảng hở giữa render và lúc effect cập nhật ref, và khuyên tính thời gian từ mốc thay vì cộng dồn tick. Phần tab nền giãn timer có nguồn ở e11.
:::
