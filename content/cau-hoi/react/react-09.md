---
id: react-09
mang: react
tang: sau
tags: [react, use-effect, race-condition, abort-controller, data-fetching]
lien-quan: [ai-01, react-16, react-23, js-08, react-10]
cap-nhat: 2026-12-03
---

:::vi
# Bấm chuyển nhanh giữa sản phẩm thì trang chi tiết hiện dữ liệu cũ: race condition khi fetch trong useEffect
## Tình huống
Giả sử trang chi tiết sản phẩm fetch dữ liệu trong `useEffect` theo `productId`. Người dùng bấm "sản phẩm tiếp theo" liên tục, và thỉnh thoảng URL đã là sản phẩm B nhưng tên, giá, ảnh lại là của sản phẩm A. Lỗi không tái hiện được trên máy dev, chỉ thấy qua báo lỗi của người dùng.

Đề bài cho thêm: API chi tiết có p95 khoảng 1,5 giây với sản phẩm nhiều biến thể và khoảng 200 ms với sản phẩm thường {e9}. Code hiện tại là `fetch(...).then(setProduct)` trong effect, không có hàm dọn dẹp.
## Câu hỏi
Vì sao trang hiện dữ liệu của sản phẩm trước, bạn tái hiện và sửa thế nào, và nên chọn cờ `ignore`, `AbortController` hay một thư viện có cache?
## Sơ đồ
Hai request chạy đua. Request gửi trước nhưng về sau thắng, vì nó gọi `setProduct` sau cùng.

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant C as ProductPage
  participant API as API
  U->>C: Mở sản phẩm A
  C->>API: "GET /products/A (chậm)"
  U->>C: Bấm sang sản phẩm B
  C->>API: "GET /products/B (nhanh)"
  API-->>C: Response B
  Note over C: setProduct(B), hiển thị đúng
  API-->>C: Response A về muộn
  Note over C: setProduct(A) ghi đè, URL là B nhưng dữ liệu là A
```

Chọn cách sửa theo việc bạn cần chặn hiển thị, hủy request, hay cả cache:

```mermaid
flowchart TD
  Q{"Fetch tự viết trong effect?"} -->|Có| C1["Cleanup bắt buộc"]
  C1 --> I["Cờ ignore: chặn setState cũ"]
  C1 --> A["AbortController: chặn setState cũ và hủy request"]
  Q -->|Không| L["Framework hoặc thư viện cache (TanStack Query, SWR)"]
  L --> S["Cache theo key, truyền signal để hủy"]
```
## Cách xử lý
**1. Đo và tái hiện.** Lỗi phụ thuộc thứ tự response, nên phải ép thứ tự đó thay vì chờ may rủi. React nói thẳng rằng response mạng có thể về không theo thứ tự bạn gửi {e1}. Trong Chrome DevTools, mở Network panel, chuột phải vào request của sản phẩm A và chọn Throttle request để chỉ làm chậm đúng request đó {e8}. Rồi bấm A, bấm ngay sang B: response B về trước, response A về sau, và màn hình hiện A. Repro đi kèm làm đúng việc này với mạng giả do repro tự điều khiển thứ tự, render component thật bằng React 19, và cho thấy biến thể không có cleanup hiện "Sản phẩm 1" trong khi `productId` đã là 2 {e6}.

**2. Khoanh vùng.** Nhìn vào effect: không có hàm dọn dẹp, nên mọi response đều được `setProduct`, và response nào gọi sau cùng thì thắng {e2}. Đây là một [[Race condition]], không phải lỗi cache hay lỗi API. Vì lỗi chỉ thấy qua báo lỗi của người dùng, hãy xác nhận giả thuyết trên production trước khi sửa: lúc render, nếu `product.id` khác `productId` đang hiển thị thì gửi một sự kiện lên công cụ error tracking hoặc RUM (Sentry, Datadog RUM…) kèm hai id và thời gian từ lúc gửi request. Có sự kiện như vậy, và chúng dồn vào các sản phẩm có API chậm, thì báo lỗi của người dùng được nối với race condition chứ không còn là phỏng đoán.

**3. Sửa bằng [[Cleanup]].** Khi dependency đổi, React chạy cleanup với giá trị cũ rồi mới chạy setup với giá trị mới {e1}. Đó là chỗ để vô hiệu hóa request cũ. Có hai mức:

- Cờ `ignore`: đặt `let ignore = false` trong effect, cleanup đặt `ignore = true`, và chỉ `setProduct` khi `!ignore` {e1}. Mọi response trừ response của lần yêu cầu cuối đều bị bỏ qua {e2}.
- [[AbortController]]: mỗi lần effect chạy tạo một controller, truyền `signal` vào `fetch`, cleanup gọi `abort()` {e4}. `abort()` hủy được cả request lẫn việc đọc response body {e5}. Request chưa về thì `fetch` reject với `AbortError`, còn nếu response đã về mà body chưa đọc xong thì lệnh đọc body reject với `AbortError` {e4}.

```js
useEffect(() => {
  const controller = new AbortController();
  (async () => {
    try {
      const res = await fetch(`/api/products/${productId}`, { signal: controller.signal });
      const data = await res.json();
      if (!controller.signal.aborted) setProduct(data); // chốt chặn cho mọi bước không nhận signal
    } catch (e) {
      if (e.name !== 'AbortError') setError(e); // AbortError là do người dùng chuyển trang
    }
  })();
  return () => controller.abort();
}, [productId]);
```

Dòng kiểm `signal.aborted` trước `setProduct` có lý do: nếu `fetch` đã xong trước khi cleanup chạy mà sau đó bạn còn `await` một bước không nhận signal (biến đổi dữ liệu, gọi thêm một hàm bất đồng bộ), `abort()` không còn thao tác nào để reject, nên bước đó chạy xong và ghi state cũ {e6}. Repro có đúng kịch bản này: không kiểm `signal.aborted` thì màn hình hiện "Sản phẩm 1" và không có `AbortError` nào, có kiểm thì hiện "Sản phẩm 2" {e6}. Nói cách khác, dòng kiểm này biến controller thành luôn cờ `ignore` {e6}.

**4. Phân biệt "hủy hiển thị" với "hủy request".** React viết rằng không thể "hoàn tác" một network request đã gửi, và việc của cleanup là bảo đảm request không còn liên quan không tiếp tục ảnh hưởng tới app {e3}. Cờ `ignore` chỉ làm đúng việc đó: request cũ vẫn chạy tới khi có response, chỉ là kết quả bị bỏ. Repro cho thấy với cờ `ignore`, request của sản phẩm 1 không bị hủy, còn với `AbortController` thì bị abort {e6}. Hủy ở client cũng không có nghĩa server ngừng xử lý: repro của câu ai-01 cho thấy server Node không nghe sự kiện `'close'` của response thì vẫn sinh dữ liệu tiếp sau khi client hủy {e15}.

**5. Kiểm lại.** Chạy lại đúng kịch bản throttle request A: màn hình phải hiện B {e8}. Trong Network panel, request A giờ bị hủy thay vì chạy hết, vì `abort()` hủy chính fetch request {e5}. Ở development với [[Strict Mode]], bạn sẽ thấy hai fetch khi mount, và React nói điều đó không có gì sai, ở production chỉ có một request {e3}. Repro kiểm luôn điều này: bọc `<StrictMode>` thì khi mount có 2 request, request đầu bị abort ngay, và hiển thị vẫn đúng {e6}. Viết thêm một test tự động giống repro (mạng giả, resolve ngược thứ tự) để lỗi không quay lại. Sau khi deploy, theo dõi đúng sự kiện lệch id đã gắn ở bước 2: số sự kiện phải về 0 và báo lỗi kiểu này của người dùng phải ngừng, đó mới là bằng chứng lỗi đã hết trên production.
## Bẫy: cách sửa hiển nhiên mà sai
**So id trong callback với `productId`.** Cách sửa hay gặp là `.then(p => { if (p.id === productId) setProduct(p) })` {e10}. Nghe hợp lý, nhưng `productId` trong callback là giá trị của lần render đã gửi request, tức một [[Stale closure]]. Response của A được so với `productId` bằng A, nên phép so luôn đúng và A vẫn ghi đè. Repro có đúng biến thể này, và nó vẫn hiện "Sản phẩm 1" như bản không sửa {e6}.

**Debounce hoặc khóa nút trong lúc tải.** Hai cách này giảm số request chồng nhau nhưng không xóa được lỗi, vì không có gì bảo đảm thứ tự response về {e2}. Khóa nút còn làm trải nghiệm tệ hơn mà vẫn để lọt trường hợp `productId` đổi từ nơi khác như nút Back.

**Ref `isMounted`.** Cờ "còn mount hay không" không giúp gì, vì đổi `productId` không gỡ component: React chỉ chạy cleanup rồi chạy lại effect với giá trị mới {e1}. Component vẫn mount, nên cờ vẫn là `true` khi response cũ về.
## Đánh đổi
- **Cờ `ignore` so với `AbortController`.** Cờ `ignore` đơn giản và dùng được với mọi hàm trả promise, kể cả SDK không nhận signal {e1}. Cái giá là request cũ vẫn chạy và tốn băng thông {e3}. `AbortController` hủy được request thật nhưng chỉ khi API bạn gọi nhận `signal`, và bạn phải bắt `AbortError` để không hiện nó như lỗi {e4}.
- **Khi nào không nên tự viết fetch trong effect.** Với màn hình thật, React khuyên dùng cơ chế fetch của framework, nếu không thì dùng hoặc tự xây client-side cache như TanStack Query, useSWR, React Router {e3}. Lý do là race condition chỉ là một phần, còn cache response khi bấm Back, fetch trên server và tránh network waterfall nữa {e2}. Cái giá là thêm một dependency và phải học mô hình cache của nó.
- **Thư viện không tự hủy request.** TanStack Query đưa `AbortSignal` cho mỗi query function {e7}. Signal đó chỉ hủy được request khi query function truyền nó vào `fetch`, còn nếu không truyền thì mặc định query bị unmount hay không còn dùng trước khi promise xong sẽ không bị hủy, request chạy hết và kết quả vào cache {e7}.
- **Khi nào không nên hủy.** TanStack Query nói kết quả còn nằm trong cache có ích khi component mount lại trước khi query bị garbage collect {e7}. Với trang chi tiết mà người dùng hay bấm Back về đúng sản phẩm vừa rời, để request cũ chạy hết đổi lấy một lần hiển thị tức thì có thể đáng hơn tiết kiệm băng thông.
- **Hủy request không hoàn tác thao tác ghi.** Với request có tác dụng phụ như POST, `abort()` ở client không gỡ được việc server đã làm {e3}. Khi đó cần thiết kế idempotent ở server, không dựa vào hủy {e12}.
## Câu đào sâu
- **Vì sao Strict Mode bắn hai request khi mount, có nên tắt nó?** Ở development, React cố ý chạy thêm một vòng setup và cleanup, nên có hai fetch nhưng cleanup làm request thừa không ảnh hưởng state, ở production chỉ có một request {e3}. Không tắt, vì chính nó làm lộ effect thiếu cleanup.
- **Thay `useEffect` bằng event handler được không?** Được cho fetch do một hành động cụ thể gây ra, nhưng `productId` đổi từ nhiều nơi (link, nút Back), nên đồng bộ theo `productId` vẫn là việc của effect hoặc thư viện cache, và vẫn cần cleanup {e2}.
- **Chuyển sang `use()` với Suspense của React 19 thì còn race condition và còn cần `AbortController` không?** Với `use`, component đọc promise được truyền ở lần render hiện tại, và promise truyền vào `use` ở Client Component phải được cache để cùng một instance được dùng lại qua các lần render {e11}. Repro có biến thể này: đổi sang sản phẩm 2, promise 2 resolve trước, promise 1 resolve sau, màn hình vẫn hiện "Sản phẩm 2", nhưng request của sản phẩm 1 không bị hủy mà chạy tới khi có response {e6}. Vậy phần hiển thị hết lỗi, còn việc hủy request thuộc về lớp cache hoặc framework tạo ra promise: react.dev khuyên tạo promise trước khi render (trong event handler, route loader hoặc Server Component) và nói framework hỗ trợ Suspense thường có cơ chế cache và invalidation riêng {e11}.
- **TanStack Query có tự giải quyết race condition không?** Phần hiển thị thì nhiều khả năng có, vì thư viện quản lý cache theo query key {e13}. Theo mô hình đó, response của key cũ được ghi vào cache của key cũ chứ không thay dữ liệu đang hiện cho key mới, nhưng đây là suy luận chưa được kiểm bằng repro {e14}. Phần request thì rõ: request cũ chỉ bị hủy khi query function dùng `signal` {e7}.
- **Server có ngừng xử lý khi client abort không?** Không chắc. Repro của câu ai-01 cho thấy server Node nghe sự kiện `'close'` của response thì ngừng sinh dữ liệu sau khi client hủy, còn server không nghe thì vẫn sinh tiếp {e15}.
## Trả lời mẫu 60 giây
Đây là race condition: mỗi lần productId đổi, effect gửi một request mới, và response về không theo thứ tự gửi, nên response cũ về muộn sẽ ghi đè {e1}. Tôi xác nhận trên production bằng cách ghi log mỗi khi id sản phẩm đang hiện khác productId, rồi tái hiện bằng Throttle request trong Network panel trên request của sản phẩm cũ {e8}. Cách sửa là cleanup trong effect. Cờ ignore chỉ chặn hiển thị, request vẫn chạy {e3}. AbortController hủy luôn request cũ, và tôi bỏ qua AbortError {e4}. Bẫy hay gặp là so id trong callback, một stale closure nên phép so luôn đúng {e6}. Sửa xong, tôi chạy lại kịch bản throttle và theo dõi log lệch id về 0. Với app thật, tôi ưu tiên thư viện cache như TanStack Query và truyền signal vào fetch {e7}.
:::

:::en
# Switching quickly between products shows stale data: a race condition when fetching in useEffect
## Scenario
Suppose a product detail page fetches data in `useEffect` based on `productId`. Users click "next product" repeatedly, and sometimes the URL already says product B while the name, price and images belong to product A. The bug does not reproduce on dev machines and only shows up in user reports.

The problem statement adds: the detail API has a p95 of about 1.5 seconds for products with many variants and about 200 ms for regular products {e9}. The current code is `fetch(...).then(setProduct)` inside the effect, with no cleanup function.
## Question
Why does the page show the previous product's data, how do you reproduce and fix it, and should you pick an `ignore` flag, `AbortController` or a caching library?
## Diagram
Two requests race. The request sent first but answered last wins, because it calls `setProduct` last.

```mermaid
sequenceDiagram
  participant U as User
  participant C as ProductPage
  participant API as API
  U->>C: Opens product A
  C->>API: "GET /products/A (slow)"
  U->>C: Clicks to product B
  C->>API: "GET /products/B (fast)"
  API-->>C: Response B
  Note over C: setProduct(B), correct screen
  API-->>C: Response A arrives late
  Note over C: setProduct(A) overwrites, URL is B but data is A
```

Pick the fix by what you need to stop: the display, the request, or also caching:

```mermaid
flowchart TD
  Q{"Hand-written fetch in an Effect?"} -->|Yes| C1["Cleanup is mandatory"]
  C1 --> I["ignore flag: blocks the stale setState"]
  C1 --> A["AbortController: blocks the stale setState and cancels the request"]
  Q -->|No| L["Framework or caching library (TanStack Query, SWR)"]
  L --> S["Cache by key, pass the signal to cancel"]
```
## How to approach it
**1. Measure and reproduce.** The bug depends on response order, so force that order instead of waiting for luck. React states plainly that network responses may arrive in a different order than you sent them {e1}. In Chrome DevTools, open the Network panel, right-click the request for product A and choose Throttle request so only that request is slowed down {e8}. Then click A and immediately B: response B arrives first, response A arrives last, and the screen shows A. The accompanying repro does exactly this with a fake network whose response order the repro controls, renders a real component with React 19, and shows that the variant without cleanup displays "Sản phẩm 1" (product 1) while `productId` is already 2 {e6}.

**2. Narrow it down.** Look at the effect: there is no cleanup, so every response reaches `setProduct`, and whichever calls it last wins {e2}. This is a [[Race condition]], not a caching or API bug. Because the bug only shows up in user reports, confirm the hypothesis in production before fixing it: at render time, if `product.id` differs from the `productId` being displayed, send an event to your error tracking or RUM tool (Sentry, Datadog RUM…) with both ids and the time since the request was sent. If such events exist and cluster on products with a slow API, the user reports are tied to the race condition instead of remaining a guess.

**3. Fix it with [[Cleanup]].** When a dependency changes, React runs the cleanup with the old values and then the setup with the new values {e1}. That is where you neutralise the old request. There are two levels:

- An `ignore` flag: set `let ignore = false` in the effect, have the cleanup set `ignore = true`, and only call `setProduct` when `!ignore` {e1}. Every response except the one for the last request is ignored {e2}.
- [[AbortController]]: each effect run creates a controller, passes `signal` to `fetch`, and the cleanup calls `abort()` {e4}. `abort()` can cancel both the request and the reading of the response body {e5}. If the request has not resolved, `fetch` rejects with an `AbortError`, and if the response has arrived but the body has not been read, reading the body rejects with an `AbortError` {e4}.

```js
useEffect(() => {
  const controller = new AbortController();
  (async () => {
    try {
      const res = await fetch(`/api/products/${productId}`, { signal: controller.signal });
      const data = await res.json();
      if (!controller.signal.aborted) setProduct(data); // guard for any step that does not take the signal
    } catch (e) {
      if (e.name !== 'AbortError') setError(e); // AbortError means the user navigated away
    }
  })();
  return () => controller.abort();
}, [productId]);
```

The `signal.aborted` check before `setProduct` has a reason: if `fetch` already finished before the cleanup ran and you then `await` a step that does not take the signal (a data transform, another async call), `abort()` has no operation left to reject, so that step finishes and writes stale state {e6}. The repro has exactly this scenario: without the `signal.aborted` check the screen shows "Sản phẩm 1" (product 1) with no `AbortError` at all, with the check it shows "Sản phẩm 2" (product 2) {e6}. In other words, this check turns the controller into an `ignore` flag as well {e6}.

**4. Tell "cancelling the display" apart from "cancelling the request".** React writes that you can't undo a network request that already happened, and that the cleanup's job is to make sure the request that is no longer relevant does not keep affecting the app {e3}. An `ignore` flag does exactly that and no more: the old request still runs until it gets a response, its result is just dropped. The repro shows that with the `ignore` flag the request for product 1 is not cancelled, while with `AbortController` it is aborted {e6}. Cancelling on the client also does not mean the server stops working: the repro for question ai-01 shows that a Node server which does not listen for the response's `'close'` event keeps producing data after the client cancels {e15}.

**5. Verify.** Rerun the same scenario with request A throttled: the screen must show B {e8}. In the Network panel, request A is now cancelled instead of running to completion, because `abort()` cancels the fetch request itself {e5}. In development with [[Strict Mode]] you will see two fetches on mount, and React says there is nothing wrong with that, in production there is only one request {e3}. The repro checks this too: wrapped in `<StrictMode>`, mounting sends 2 requests, the first is aborted immediately, and the display is still correct {e6}. Add an automated test like the repro (fake network, responses resolved in reverse order) so the bug does not come back. After deploying, watch the same id-mismatch event added in step 2: the count must drop to 0 and user reports of this kind must stop, which is the real evidence that the bug is gone in production.
## Trap: the obvious fix that is wrong
**Comparing the id in the callback with `productId`.** A common fix is `.then(p => { if (p.id === productId) setProduct(p) })` {e10}. It sounds reasonable, but `productId` inside the callback is the value from the render that sent the request, a [[Stale closure]]. Response A is compared with a `productId` equal to A, so the check always passes and A still overwrites. The repro has exactly this variant, and it still shows "Sản phẩm 1" (product 1) just like the unfixed version {e6}.

**Debouncing or disabling the button while loading.** Both reduce overlapping requests but do not remove the bug, because nothing guarantees the order responses arrive in {e2}. Disabling the button also makes the experience worse while still missing cases where `productId` changes from elsewhere, such as the Back button.

**An `isMounted` ref.** A "still mounted" flag does not help, because changing `productId` does not unmount the component: React just runs the cleanup and re-runs the effect with the new value {e1}. The component stays mounted, so the flag is still `true` when the old response arrives.
## Trade-offs
- **`ignore` flag versus `AbortController`.** The `ignore` flag is simple and works with any promise-returning function, including SDKs that do not accept a signal {e1}. The cost is that the old request keeps running and uses bandwidth {e3}. `AbortController` cancels the actual request but only when the API you call accepts `signal`, and you must catch `AbortError` so it is not shown as an error {e4}.
- **When not to hand-write fetching in an effect.** For real screens, React recommends your framework's data fetching mechanism, or otherwise using or building a client-side cache such as TanStack Query, useSWR or React Router {e3}. The reason is that race conditions are only part of it, there is also caching responses for the Back button, fetching on the server and avoiding network waterfalls {e2}. The cost is one more dependency and learning its caching model.
- **Libraries do not cancel requests by themselves.** TanStack Query gives every query function an `AbortSignal` {e7}. That signal only cancels the request when the query function passes it to `fetch`, and if it does not, then by default queries that unmount or become unused before their promise resolves are not cancelled, the request runs to completion and the result goes into the cache {e7}.
- **When not to cancel.** TanStack Query says a result still in the cache is useful when the component mounts again before the query is garbage collected {e7}. On a detail page where users often press Back to the product they just left, letting the old request finish in exchange for an instant display can be worth more than the saved bandwidth.
- **Cancelling a request does not undo a write.** For requests with side effects such as a POST, `abort()` on the client cannot undo what the server already did {e3}. There you need idempotency on the server rather than relying on cancellation {e12}.
## Follow-up questions
- **Why does Strict Mode fire two requests on mount, and should you turn it off?** In development React deliberately runs an extra setup and cleanup cycle, so there are two fetches but the cleanup keeps the extra request from affecting state, and production has only one request {e3}. Do not turn it off, because it is what exposes effects that lack cleanup.
- **Can you replace `useEffect` with an event handler?** Yes for fetches caused by one specific action, but `productId` changes from many places (links, the Back button), so syncing on `productId` is still the job of an effect or a caching library, and it still needs cleanup {e2}.
- **If you move to `use()` with Suspense in React 19, is the race condition still there, and do you still need `AbortController`?** With `use`, the component reads the promise passed in the current render, and promises passed to `use` in Client Components must be cached so the same instance is reused across renders {e11}. The repro has this variant: switch to product 2, promise 2 resolves first, promise 1 resolves last, and the screen still shows "Sản phẩm 2" (product 2), but the request for product 1 is not cancelled and runs until it gets a response {e6}. So the display bug is gone, while cancelling the request belongs to the cache or framework layer that creates the promise: react.dev recommends creating promises before rendering (in an event handler, a route loader or a Server Component) and says frameworks that support Suspense typically provide their own caching and invalidation mechanisms {e11}.
- **Does TanStack Query solve the race condition by itself?** For the display, probably yes, because the library manages caching based on query keys {e13}. Under that model a response for the old key is written to the old key's cache instead of replacing the data shown for the new key, but this is an inference not yet checked with a repro {e14}. For the request the answer is clear: the old request is only cancelled when the query function uses `signal` {e7}.
- **Does the server stop working when the client aborts?** Not necessarily. The repro for question ai-01 shows that a Node server listening for the response's `'close'` event stops producing data after the client cancels, while a server that does not listen keeps going {e15}.
## 60-second model answer
This is a race condition: each time productId changes, the effect sends a new request, and responses can arrive out of order, so a late old response overwrites the screen {e1}. I confirm it in production by logging whenever the displayed product id differs from productId, then reproduce it with Throttle request in the Network panel on the old product's request {e8}. The fix is cleanup in the effect. An ignore flag only blocks the display, the request keeps running {e3}. AbortController also cancels the old request, and I ignore AbortError {e4}. The common trap is comparing ids inside the callback, a stale closure, so the check always passes {e6}. After the fix I rerun the throttled scenario and watch the mismatch log drop to zero. In a real app I prefer a caching library like TanStack Query and pass the signal to fetch {e7}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useEffect
  ghi-chu: Tài liệu useEffect. Ví dụ fetch dùng cờ ignore và viết "network responses may arrive in a different order than you sent them". Mục tham số nói sau mỗi commit có dependency đổi, React chạy cleanup với giá trị cũ rồi chạy setup với giá trị mới.
- id: e2
  loai: nguon
  url: https://react.dev/learn/you-might-not-need-an-effect
  ghi-chu: Mục fetch dữ liệu nói không có gì bảo đảm thứ tự response về, gọi đó là race condition, sửa bằng cleanup để mọi response trừ response của yêu cầu cuối bị bỏ qua, và liệt kê thêm cache, fetch trên server, network waterfall.
- id: e3
  loai: nguon
  url: https://react.dev/learn/synchronizing-with-effects
  ghi-chu: Trang nói ở development React remount mọi component một lần ngay sau lần mount đầu. Mục fetch dữ liệu nói không thể "undo" network request đã xảy ra, ở development thấy hai fetch trong Network tab, ở production chỉ một request, và khuyên dùng cơ chế fetch của framework hoặc client-side cache (TanStack Query, useSWR, React Router).
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch#canceling_a_request
  ghi-chu: MDN nói gọi abort() thì fetch() reject với AbortError, và nếu abort sau khi fetch() đã fulfill nhưng trước khi đọc body thì đọc body reject với AbortError.
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/AbortController/abort
  ghi-chu: MDN nói abort() hủy được fetch request, việc đọc response body và stream.
- id: e6
  loai: chay
  repro: repro/react-09/
- id: e7
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation
  ghi-chu: TanStack Query đưa AbortSignal cho mỗi query function, signal bị abort khi query lỗi thời hoặc không còn dùng, nhưng mặc định query unmount trước khi promise xong thì không bị hủy và kết quả vẫn vào cache.
- id: e8
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/request-conditions
  ghi-chu: Chrome DevTools cho chuột phải vào một request trong Network panel và chọn Block request hoặc Throttle request để chặn hay làm chậm riêng request đó.
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng đây là cách sửa hay gặp, chưa có nguồn thống kê. Việc cách sửa này sai thì đã có repro ở e6.
- id: e11
  loai: nguon
  url: https://react.dev/reference/react/use
  ghi-chu: Tài liệu use của React 19.3. Viết rằng promise truyền vào use ở Client Component phải được cache để cùng một instance được dùng lại qua các lần render, rằng lý tưởng là tạo promise trước khi render (event handler, route loader, Server Component), và rằng framework hỗ trợ Suspense thường có cơ chế cache và invalidation riêng.
- id: e12
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về thiết kế API. Repro ai-01 chỉ kiểm việc server có ngừng sinh dữ liệu khi client hủy, không kiểm thao tác ghi hay idempotency.
- id: e13
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/query-keys
  ghi-chu: TanStack Query viết rằng thư viện quản lý cache của query dựa trên query key.
- id: e14
  loai: chua-kiem
  ghi-chu: Suy luận từ việc cache theo query key (e13), bài đã ghi rõ là suy luận. Chưa có repro với TanStack Query vì gói này không có trong package.json của repo.
- id: e15
  loai: chay
  repro: repro/ai-01/
:::
