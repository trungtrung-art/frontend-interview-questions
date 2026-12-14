---
id: test-03
mang: testing
tang: sau
tags: [fake-timers, vitest, microtask, retry-backoff, async-test]
lien-quan: [test-02, test-05, js-01, js-08]
cap-nhat: 2026-12-14
---

:::vi
# Test retry có backoff: tiến đồng hồ giả 1000 ms mà hàm vẫn chưa được gọi lại, vì timer được hẹn sau một await
## Tình huống
Đề bài: hàm `retryWithBackoff(fn)` gọi `fn`, nếu lỗi thì chờ rồi thử lại, khoảng chờ tăng gấp đôi sau mỗi lần: 1 giây, 2 giây, 4 giây, tối đa 3 lần thử lại {e6}.

```ts
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function retryWithBackoff<T>(fn: () => Promise<T>, retries = 3, base = 1000) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (err) {
      if (i >= retries) throw err;
      await sleep(base * 2 ** i);
    }
  }
}
```

Test hiện tại bật [[Fake timers]] bằng `vi.useFakeTimers()`, cho `fn` lỗi lần đầu rồi thành công, gọi `retryWithBackoff(fn)` không `await`, rồi `vi.advanceTimersByTime(1000)` và kỳ vọng `fn` được gọi 2 lần. Test đỏ: `fn` mới được gọi 1 lần. Một dev đề xuất bỏ fake timers, dùng `await new Promise((r) => setTimeout(r, 7000))` cho chắc, làm file test chạy thêm 7 giây {e6}.
## Câu hỏi
Vì sao tiến đồng hồ giả đúng bằng khoảng chờ đầu tiên mà `fn` chưa được gọi lại? Bạn viết test này thế nào cho đúng và nhanh?
## Sơ đồ
Timer chưa tồn tại lúc tiến đồng hồ đồng bộ, vì code còn kẹt sau `await` trong hàng [[Microtask]]:

```mermaid
sequenceDiagram
  participant T as Test
  participant C as retryWithBackoff
  participant MQ as Microtask queue
  participant FT as Fake timers
  T->>C: gọi, không await
  C->>C: gọi fn lần 1, promise bị reject
  C->>MQ: phần sau await chờ trong microtask
  T->>FT: advanceTimersByTime 1000, đồng bộ
  FT-->>T: chưa có timer nào, không chạy gì
  MQ->>C: vào catch, gọi sleep
  C->>FT: setTimeout 1000
  T->>FT: await advanceTimersByTimeAsync 1000
  FT->>C: timer đến hạn, resolve sleep
  C->>C: gọi fn lần 2
```

Chọn công cụ tiến thời gian:

```mermaid
flowchart TD
  Q{"Code có await trước khi hẹn timer?"} -->|"Có"| A["Dùng biến thể Async"]
  Q -->|"Không"| S["Bản đồng bộ là đủ"]
  A --> N{"Cần kiểm từng mốc thời gian?"}
  N -->|"Có"| B["advanceTimersByTimeAsync với số khớp đặc tả"]
  N -->|"Chỉ cần chạy tới hết"| R["runAllTimersAsync, ném lỗi nếu vòng vô hạn"]
```
## Cách xử lý
**1. Đo.** In `fn.mock.calls.length` ngay sau khi gọi hàm và sau mỗi lần tiến đồng hồ. Thấy 1 lần trước và sau `advanceTimersByTime(1000)` nghĩa là timer chưa được hẹn vào lúc tiến đồng hồ.

**2. Khoanh vùng.** `retryWithBackoff` gọi `fn` đồng bộ, nhưng phần xử lý lỗi nằm sau `await fn()`. Khi giá trị được `await` xong, phần code còn lại của hàm được đưa vào một microtask mới, kể cả khi giá trị đó là promise đã xong {e3}. Test gọi `advanceTimersByTime` ngay trên cùng một lượt đồng bộ, nên microtask đó chưa chạy và `setTimeout` của `sleep` chưa tồn tại. `advanceTimersByTime` chỉ gọi các timer đã được khởi tạo cho tới khi đủ số mili giây hoặc hàng đợi rỗng {e1}. Hàng đợi đang rỗng nên nó không làm gì. `vi.runAllTimers()` đồng bộ gặp đúng vấn đề này vì nó cũng chỉ chạy các timer đã được khởi tạo {e1}.

**3. Sửa.** Dùng `await vi.advanceTimersByTimeAsync(ms)`: tài liệu Vitest ghi bản này cũng chạy timer tới mốc thời gian, nhưng tính cả timer được hẹn bất đồng bộ {e1}. Kiểm từng mốc của backoff thay vì chỉ kiểm kết quả cuối:

```ts
afterEach(() => vi.useRealTimers());

test('thử lại sau 1s, 2s, 4s rồi ném lỗi', async () => {
  vi.useFakeTimers();
  const fn = vi.fn().mockRejectedValue(new Error('503'));
  const p = retryWithBackoff(fn);
  const done = expect(p).rejects.toThrow('503'); // gắn handler trước khi tiến đồng hồ

  expect(fn).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(999);
  expect(fn).toHaveBeenCalledTimes(1);           // chưa tới mốc
  await vi.advanceTimersByTimeAsync(1);
  expect(fn).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(2000);
  expect(fn).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(4000);
  expect(fn).toHaveBeenCalledTimes(4);
  await done;
});
```

Mốc 999 rồi 1 là chỗ đáng giá nhất: nó chứng minh khoảng chờ đúng 1000 chứ không phải "ít nhất là có chờ" {e7}. Gắn `expect(p).rejects` trước khi tiến đồng hồ để promise bị reject luôn có handler; đây là nhận định kinh nghiệm {e7}.

**4. Kiểm lại.** Bỏ phần nhân đôi trong code, chờ cố định `sleep(base)`: test phải đỏ ở mốc thứ ba, vì tới đó `fn` đã bị gọi 4 lần thay vì 3. Test không còn chờ thời gian thật nên chạy gần như tức thì. Gọi `vi.useRealTimers()` trong `afterEach` để timer giả không rò sang test khác; khi gọi, mọi timer đã hẹn trước đó bị bỏ {e1}.
## Bẫy: cách sửa hiển nhiên mà sai
**Chờ thời gian thật cho chắc.** `await new Promise((r) => setTimeout(r, 7000))` làm test pass nhưng mỗi lần chạy mất thêm 7 giây, và trên máy CI chậm vẫn có thể không đủ {e6}. Chờ thời gian không chứng minh được khoảng chờ đúng bao nhiêu, chỉ chứng minh là sau 7 giây thì xong; đây là nhận định kinh nghiệm {e7}.

**Thay bằng `vi.runAllTimers()`.** Bản đồng bộ chạy mọi timer đã khởi tạo tới khi hàng đợi rỗng {e1}. Ở đây hàng đợi rỗng vì timer chưa được hẹn, nên nó cũng không gọi lại `fn`. Kể cả bản `runAllTimersAsync` chạy được tới cuối thì nó chỉ kiểm kết quả cuối, không kiểm từng khoảng chờ {e1}. Với code polling dùng `setInterval` hay timer tự hẹn lại, cả hai bản ném lỗi sau 10 000 lần, có thể chỉnh bằng `fakeTimers.loopLimit` {e1}.

**Rắc `await Promise.resolve()` trước `advanceTimersByTime`.** Một lần `await` chỉ nhường đúng một lượt microtask {e3}. Code có hai ba `await` lồng nhau trước `setTimeout` thì cần đúng bấy nhiêu lần, và test vỡ ngay khi ai đó thêm một `await` vào hàm. Biến thể Async của Vitest làm việc này thay bạn {e1}.
## Đánh đổi
- **Fake timers giả nhiều hơn bạn nghĩ.** `vi.useFakeTimers()` bọc `setTimeout`, `setInterval`, `setImmediate`, `clearImmediate` và `Date` cho tới khi gọi `vi.useRealTimers()` {e1}. Thư viện bên thứ ba dùng các API đó bên trong cũng bị giả theo và có thể treo; giới hạn bằng `toFake` hoặc `toNotFake` {e1}.
- **Không phải mọi thứ đều bị giả.** `process.nextTick` và `queueMicrotask` không bị giả mặc định, trừ khi thêm vào `toFake` {e1}. Response mạng giả có độ trễ thật (ví dụ `delay()` của MSW) không đi theo đồng hồ giả, trừ khi bạn tự điều khiển; đây là nhận định kinh nghiệm chưa đối chiếu nguồn {e7}.
- **`vi.setSystemTime` chỉ đổi giờ hệ thống.** Khi bật fake timers, nó giả lập người dùng đổi đồng hồ hệ thống, ảnh hưởng `new Date()` và `performance.now`, nhưng không kích hoạt timer nào {e1}. Muốn timer chạy thì vẫn phải tiến đồng hồ.
- **Khi nào không dùng fake timers:** test E2E chạy app thật, hoặc test tích hợp mà khoảng chờ rất ngắn và không phải thứ cần kiểm. Khi đó chờ điều kiện, như `vi.waitFor`, rõ hơn chờ thời gian; đây là nhận định kinh nghiệm {e7}.
## Câu đào sâu
- **`vi.waitFor` có chạy được với fake timers không?** Có. Khi dùng fake timers, `vi.waitFor` tự gọi `vi.advanceTimersByTime(interval)` trong mỗi lần kiểm {e1}. Mặc định timeout là 1000 và interval là 50 {e1}. `expect.poll` thì tiến timer theo interval sau mỗi lần thử thất bại {e2}. Với backoff dài thì tiến đồng hồ tường minh rõ hơn, vì mỗi lần thử chỉ tiến một interval; đây là nhận định kinh nghiệm {e7}.
- **`runOnlyPendingTimers` khác `runAllTimers` thế nào?** `runOnlyPendingTimers` gọi các timer đã khởi tạo, không gọi timer sinh ra trong lúc nó chạy {e1}. `runAllTimers` chạy tới khi hàng đợi rỗng, kể cả timer mới sinh {e1}. Polling hay retry thì `runOnlyPendingTimers` cho bạn đi từng lượt.
- **Test "hết phiên sau 15 phút" ở E2E thì sao?** Playwright có `page.clock`: `install()` rồi `fastForward('15:00')`; khi tua nhanh, mọi timer đến hạn chạy một lần ngay, như trong trình duyệt thật {e4}. `page.clock` giả `Date`, `setTimeout`, `setInterval`, `requestAnimationFrame` và `performance` {e4}. `install` phải được gọi trước mọi lời gọi liên quan đồng hồ khác {e4}.
- **Assertion tự retry ở E2E có bắt được race "response cũ về sau" không?** Không chắc. Assertion web-first của Playwright thử lại tới khi đạt hoặc hết timeout {e5}. Nó có thể thấy giá trị đúng trong khoảnh khắc rồi pass, trước khi response chậm về và ghi đè. Muốn bắt race thì điều khiển thứ tự response rồi kiểm trạng thái sau khi mọi request đã xong; cách làm cụ thể là nhận định kinh nghiệm {e7}.
- **Sao không chạy test race 100 lần cho chắc?** Chạy lặp chỉ tăng xác suất thấy lỗi, không chứng minh lỗi đã hết. Lặp như `--repeat-each` dùng để phát hiện flaky, xem câu test-05; nhận định kinh nghiệm {e7}.
## Trả lời mẫu 60 giây
Hàm retry gọi fn đồng bộ, nhưng phần catch và setTimeout nằm sau một await, nên chúng chỉ chạy ở microtask kế tiếp {e3}. Test tiến đồng hồ đồng bộ ngay sau đó, lúc timer chưa được hẹn, nên advanceTimersByTime không có gì để chạy {e1}. Tôi đo bằng cách in số lần gọi fn sau mỗi bước. Cách sửa là dùng await advanceTimersByTimeAsync, vì bản này tính cả timer được hẹn bất đồng bộ {e1}, rồi kiểm từng mốc: 999 thì chưa gọi lại, thêm 1 thì gọi lại, sau đó 2000 rồi 4000. Tôi không chờ thời gian thật vì chậm và không chứng minh khoảng chờ đúng bao nhiêu {e7}, và không dùng runAllTimers vì nó chỉ kiểm kết quả cuối, còn với vòng vô hạn thì ném lỗi {e1}. Cái giá của fake timers là chúng giả cả Date và setImmediate {e1}, nên tôi luôn gọi useRealTimers trong afterEach.
:::

:::en
# Testing retry with backoff: advancing the fake clock by 1000 ms still does not retry, because the timer is scheduled after an await
## Scenario
The setup: `retryWithBackoff(fn)` calls `fn`, and on error waits and retries, doubling the wait each time: 1 second, 2 seconds, 4 seconds, with at most 3 retries {e6}.

```ts
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function retryWithBackoff<T>(fn: () => Promise<T>, retries = 3, base = 1000) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (err) {
      if (i >= retries) throw err;
      await sleep(base * 2 ** i);
    }
  }
}
```

The current test turns on [[Fake timers]] with `vi.useFakeTimers()`, makes `fn` fail once and then succeed, calls `retryWithBackoff(fn)` without `await`, then `vi.advanceTimersByTime(1000)` and expects `fn` to have been called twice. It fails: `fn` has been called only once. A developer proposes dropping fake timers and using `await new Promise((r) => setTimeout(r, 7000))` to be safe, which adds 7 seconds to the test file {e6}.
## Question
Why does advancing the fake clock by exactly the first wait not call `fn` again? How would you write this test so it is correct and fast?
## Diagram
The timer does not exist yet when the clock is advanced synchronously, because the code is still waiting after an `await` in the [[Microtask]] queue:

```mermaid
sequenceDiagram
  participant T as Test
  participant C as retryWithBackoff
  participant MQ as Microtask queue
  participant FT as Fake timers
  T->>C: call, no await
  C->>C: call fn the first time, promise rejects
  C->>MQ: code after await waits in a microtask
  T->>FT: advanceTimersByTime 1000, synchronous
  FT-->>T: no timer yet, nothing runs
  MQ->>C: enter catch, call sleep
  C->>FT: setTimeout 1000
  T->>FT: await advanceTimersByTimeAsync 1000
  FT->>C: timer due, sleep resolves
  C->>C: call fn the second time
```

Choosing how to advance time:

```mermaid
flowchart TD
  Q{"Does the code await before scheduling the timer?"} -->|"Yes"| A["Use the Async variant"]
  Q -->|"No"| S["The sync version is enough"]
  A --> N{"Need to check each point in time?"}
  N -->|"Yes"| B["advanceTimersByTimeAsync with numbers from the spec"]
  N -->|"Only need to run to the end"| R["runAllTimersAsync, throws on infinite loops"]
```
## How to approach it
**1. Measure.** Log `fn.mock.calls.length` right after calling the function and after each clock advance. Seeing 1 both before and after `advanceTimersByTime(1000)` means the timer had not been scheduled when the clock moved.

**2. Narrow it down.** `retryWithBackoff` calls `fn` synchronously, but the error handling sits after `await fn()`. When the awaited value settles, the rest of the function is scheduled as a new microtask, even if the value is an already-resolved promise {e3}. The test calls `advanceTimersByTime` in the same synchronous turn, so that microtask has not run and the `setTimeout` inside `sleep` does not exist yet. `advanceTimersByTime` only invokes timers that have been initiated, until the given milliseconds pass or the queue is empty {e1}. The queue is empty, so it does nothing. The synchronous `vi.runAllTimers()` hits the same problem, because it also only runs initiated timers {e1}.

**3. Fix it.** Use `await vi.advanceTimersByTimeAsync(ms)`: the Vitest docs say it also runs timers up to the given time, but includes asynchronously set timers {e1}. Check each point of the backoff instead of only the final result:

```ts
afterEach(() => vi.useRealTimers());

test('retries after 1s, 2s, 4s then throws', async () => {
  vi.useFakeTimers();
  const fn = vi.fn().mockRejectedValue(new Error('503'));
  const p = retryWithBackoff(fn);
  const done = expect(p).rejects.toThrow('503'); // attach the handler before advancing

  expect(fn).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(999);
  expect(fn).toHaveBeenCalledTimes(1);           // not due yet
  await vi.advanceTimersByTimeAsync(1);
  expect(fn).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(2000);
  expect(fn).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(4000);
  expect(fn).toHaveBeenCalledTimes(4);
  await done;
});
```

The 999-then-1 step is the most valuable part: it proves the wait is exactly 1000, not merely "there is some wait" {e7}. Attaching `expect(p).rejects` before advancing makes sure the rejected promise always has a handler; this is an experience-based recommendation {e7}.

**4. Verify.** Remove the doubling from the code and wait a fixed `sleep(base)`: the test must fail at the third checkpoint, because by then `fn` has been called 4 times instead of 3. The test no longer waits for real time, so it runs almost instantly. Call `vi.useRealTimers()` in `afterEach` so fake timers do not leak into other tests; when it is called, all previously scheduled timers are discarded {e1}.
## Trap: the obvious fix that is wrong
**Waiting real time to be safe.** `await new Promise((r) => setTimeout(r, 7000))` makes the test pass, but every run costs another 7 seconds, and on a slow CI machine it may still not be enough {e6}. Waiting for time does not prove how long the backoff is, only that things are done after 7 seconds; this is an experience-based observation {e7}.

**Switching to `vi.runAllTimers()`.** The synchronous version runs every initiated timer until the queue is empty {e1}. Here the queue is empty because the timer has not been scheduled, so it does not call `fn` again either. Even `runAllTimersAsync`, which does run to the end, only checks the final result, not each wait {e1}. With polling code that uses `setInterval` or self-rescheduling timers, both versions throw after 10 000 tries, configurable with `fakeTimers.loopLimit` {e1}.

**Sprinkling `await Promise.resolve()` before `advanceTimersByTime`.** One `await` yields exactly one microtask turn {e3}. Code with two or three nested `await`s before `setTimeout` needs exactly that many, and the test breaks as soon as someone adds an `await` to the function. Vitest's Async variants do this for you {e1}.
## Trade-offs
- **Fake timers fake more than you think.** `vi.useFakeTimers()` wraps `setTimeout`, `setInterval`, `setImmediate`, `clearImmediate` and `Date` until `vi.useRealTimers()` is called {e1}. Third-party libraries that use those APIs internally are faked too and may hang; limit it with `toFake` or `toNotFake` {e1}.
- **Not everything is faked.** `process.nextTick` and `queueMicrotask` are not faked by default unless you add them to `toFake` {e1}. Mock network responses with a real delay (for example MSW's `delay()`) do not follow the fake clock unless you control them yourself; this is an experience-based observation not checked against a source {e7}.
- **`vi.setSystemTime` only changes the system time.** With fake timers on, it simulates a user changing the system clock, affecting `new Date()` and `performance.now`, but it does not fire any timers {e1}. To run timers you still have to advance the clock.
- **When not to use fake timers:** E2E tests running the real app, or integration tests where the wait is very short and not what you are testing. There, waiting for a condition, such as `vi.waitFor`, is clearer than waiting for time; this is an experience-based observation {e7}.
## Follow-up questions
- **Does `vi.waitFor` work with fake timers?** Yes. With fake timers, `vi.waitFor` automatically calls `vi.advanceTimersByTime(interval)` in every check {e1}. The default timeout is 1000 and the default interval is 50 {e1}. `expect.poll` advances timers by the interval after every failed attempt {e2}. For long backoffs, advancing the clock explicitly is clearer, because each check only advances one interval; this is an experience-based observation {e7}.
- **How does `runOnlyPendingTimers` differ from `runAllTimers`?** `runOnlyPendingTimers` calls timers that were already initiated and does not fire timers initiated during its call {e1}. `runAllTimers` runs until the queue is empty, including newly created timers {e1}. For polling or retries, `runOnlyPendingTimers` lets you step one round at a time.
- **What about testing "session expires after 15 minutes" in E2E?** Playwright has `page.clock`: `install()` then `fastForward('15:00')`; when fast-forwarding, all due timers fire once immediately, as in the real browser {e4}. `page.clock` fakes `Date`, `setTimeout`, `setInterval`, `requestAnimationFrame` and `performance` {e4}. `install` must be called before any other clock-related calls {e4}.
- **Does an auto-retrying E2E assertion catch a "stale response arrives last" race?** Not reliably. Playwright's web-first assertions retry until they pass or the timeout is reached {e5}. One can see the right value for an instant and pass, before the slow response arrives and overwrites it. To catch the race, control the response order and check the state after every request has finished; the exact technique is an experience-based observation {e7}.
- **Why not run the race test 100 times to be sure?** Repeating only raises the chance of seeing the bug, it does not prove the bug is gone. Repetition such as `--repeat-each` is for detecting flakiness, see question test-05; experience-based observation {e7}.
## 60-second model answer
The retry function calls fn synchronously, but the catch block and the setTimeout come after an await, so they only run in the next microtask {e3}. The test advances the clock synchronously right after, when the timer has not been scheduled yet, so advanceTimersByTime has nothing to run {e1}. I log the call count after each step. The fix is await advanceTimersByTimeAsync, which includes asynchronously set timers {e1}, and then checking each point: at 999 there is no retry, one more millisecond triggers it, then 2000, then 4000. I don't wait for real time, because it is slow and doesn't prove how long the wait is {e7}, and I don't use runAllTimers, because it only checks the end result and throws on infinite loops {e1}. The cost of fake timers is that they also fake Date and setImmediate {e1}, so I always call useRealTimers in afterEach.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://vitest.dev/api/vi
  ghi-chu: "Tài liệu API vi: useFakeTimers bọc setTimeout, setInterval, clearTimeout, clearInterval, setImmediate, clearImmediate và Date, không tự giả process.nextTick và queueMicrotask, có toFake/toNotFake; advanceTimersByTime gọi các timer đã khởi tạo tới mốc ms hoặc khi hàng đợi rỗng; advanceTimersByTimeAsync \"will include asynchronously set timers\"; runAllTimers và runAllTimersAsync ném lỗi sau 10 000 lần, chỉnh bằng fakeTimers.loopLimit; runOnlyPendingTimers không gọi timer khởi tạo trong lúc nó chạy; useRealTimers bỏ mọi timer đã hẹn; setSystemTime không kích hoạt timer; waitFor mặc định timeout 1000, interval 50 và tự gọi advanceTimersByTime(interval) khi dùng fake timers."
- id: e2
  loai: nguon
  url: https://vitest.dev/guide/mocking/timers
  ghi-chu: "Mục Automatic Advancing: vi.waitFor và vi.waitUntil tiến timer theo interval trước mỗi lần kiểm, expect.poll tiến timer theo interval sau mỗi lần thử thất bại."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/await
  ghi-chu: "MDN await: khi giá trị được await xong, một microtask khác tiếp tục phần code đang dừng được đưa vào hàng đợi, kể cả khi giá trị là promise đã resolve hoặc không phải promise."
- id: e4
  loai: nguon
  url: https://playwright.dev/docs/clock
  ghi-chu: "Playwright Clock: install, fastForward, runFor; page.clock giả Date, setTimeout, setInterval, requestAnimationFrame, performance...; install phải được gọi trước mọi lời gọi liên quan đồng hồ khác; ví dụ fastForward('05:00') ghi \"All the timers due will fire once immediately, as in the real browser.\""
- id: e5
  loai: nguon
  url: https://playwright.dev/docs/test-assertions
  ghi-chu: "Playwright Assertions: các assertion web-first \"will retry until the assertion passes, or the assertion timeout is reached\"."
- id: e6
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e7
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách viết test thời gian (kiểm từng mốc, gắn handler reject trước khi tiến đồng hồ, không chờ thời gian thật, delay của mock mạng không theo đồng hồ giả, chờ điều kiện thay vì chờ thời gian, cách bắt race ở E2E). Người viết đã thử nhanh hành vi advanceTimersByTime so với advanceTimersByTimeAsync trên Vitest 4.1.12 ngoài repo, nhưng không có repro trong content/repro nên không tính là bằng chứng chạy.
:::
