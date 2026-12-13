---
id: react-24
mang: react
tang: sau
tags: [react, use-action-state, use-form-status, double-submit, idempotency]
lien-quan: [react-14, react-25, react-10, react-20]
cap-nhat: 2026-12-08
---

:::vi
# Bấm Gửi hai lần ra hai đơn: Actions, useFormStatus và idempotency key ở server
## Tình huống
Giả sử form thanh toán đang có code sau:

```jsx
const [submitting, setSubmitting] = useState(false);

async function handleSubmit(e) {
  e.preventDefault();
  if (submitting) return;
  const token = await tokenizeCard(card); // gọi cổng thanh toán
  setSubmitting(true);
  try {
    await placeOrder({ cartId, token });
  } finally {
    setSubmitting(false);
  }
}
// <button type="submit" disabled={submitting}>Gửi</button>
```

Đề bài có hai báo lỗi {e9}. Một: log server có những cặp đơn giống hệt nhau (cùng giỏ hàng, cùng thẻ) tạo sát nhau, khách bị trừ tiền hai lần. Hai: trên mạng chập chờn, có khách chỉ bấm một lần mà vẫn ra hai đơn, vì client tự gửi lại khi request đầu hết thời gian chờ.
## Câu hỏi
Vì sao nút `disabled` tự quản lý không chặn được lần bấm thứ hai, bạn chứng minh bằng cách nào, và sửa ra sao để có trạng thái pending đáng tin bằng Actions, `useActionState`, `useFormStatus`? Vì sao sửa xong ở client vẫn phải chống trùng ở server?
## Sơ đồ
Cửa sổ lỗi nằm giữa lần bấm đầu và lúc `setSubmitting(true)` chạy sau `await`; repro cho thấy hai lần bấm trong cửa sổ đó tạo hai đơn {e1}:

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant F as Form
  participant P as Cổng thanh toán
  participant S as Server
  U->>F: "Bấm Gửi lần 1"
  F->>P: "tokenizeCard() (chưa khóa nút)"
  U->>F: "Bấm Gửi lần 2, nút vẫn bật"
  F->>P: "tokenizeCard() lần 2"
  P-->>F: "token 1, setSubmitting(true)"
  F->>S: "POST /orders (đơn 1)"
  P-->>F: "token 2"
  F->>S: "POST /orders (đơn 2, trùng)"
```

Mỗi lớp chặn một loại lặp khác nhau, không lớp nào thay được lớp khác:

```mermaid
flowchart TD
  A["Lần gửi lặp"] --> B{"Đến từ đâu?"}
  B -->|"Bấm nút hai lần"| C["Nút con dùng useFormStatus: disabled khi pending"]
  B -->|"Submit không qua nút: requestSubmit, phím tắt"| D["reducerAction thấy state trước đã có mã đơn thì trả lại state cũ"]
  B -->|"Gửi lại khi hết thời gian chờ, hai tab, tải lại trang"| E["Server: Idempotency-Key, trả lại kết quả cũ"]
  C --> F["Kiểm lại: repro và đếm đơn trùng ở server"]
  D --> F
  E --> F
```
## Cách xử lý
**1. Đo: tách loại lặp.** Ở server, truy vấn bảng đơn hàng, gom theo `user_id` và `cart_id`, lấy các nhóm có từ hai đơn trở lên, rồi tính khoảng cách `created_at` giữa hai đơn liền nhau {e10}. Nối với log request qua mã phiên (cookie phiên hoặc header request id) để biết hai đơn có cùng một phiên trình duyệt hay không {e10}. Tiêu chí tách: hai đơn cùng phiên cách nhau dưới một giây là bấm đúp, còn hai đơn cách nhau xấp xỉ đúng thời gian chờ của client là client tự gửi lại {e10}. Ở client, ghi log mỗi lần submit và mỗi request đơn hàng kèm `performance.now()`, rồi tái hiện bằng cách bấm đúp và bằng cách cho request đầu hết thời gian chờ {e10}. Repro dựng lại cả hai loại lặp trên React 19 và jsdom một cách tất định {e1}.

**2. Khoanh vùng: nút chỉ bị khóa sau `await`.** Trong code hiện tại, `setSubmitting(true)` chạy sau khi `tokenizeCard` xong, nên lần bấm thứ hai thấy nút vẫn bật và `submitting` vẫn `false`; repro cho thấy mã hóa thẻ chạy hai lần và server tạo hai đơn {e1}. Chuyển `setSubmitting(true)` lên đầu handler thì repro chặn được bấm đúp {e1}. Nhưng một submit không đi qua nút, như `form.requestSubmit()` gọi hai lần, vẫn tạo hai đơn dù nút đã bị khóa {e1}. Còn loại lặp thứ hai (client gửi lại khi hết thời gian chờ) thì client không biết request đầu đã được xử lý hay chưa, nên không lớp nào ở client giải được {e7}.

**3. Sửa ở client bằng Actions.** Chuyển sang `<form action={formAction}>` với `formAction` lấy từ `useActionState`: khi truyền một hàm vào `action`, React chạy nó trong một [[Transition]] {e6}. Truyền `dispatchAction` vào prop `action` thì React tự bọc lần submit trong Transition, không cần gọi `startTransition` {e2}. Tách nút Gửi thành component con gọi `useFormStatus` và đặt `disabled={pending}`, vì `pending` là `true` trong lúc form cha đang chạy một [[Action]] {e5}. Repro cho thấy nút đã bị khóa ngay sau lần bấm đầu và server chỉ tạo một đơn {e1}. Nếu không muốn tách component, dùng cờ `isPending` mà `useActionState` trả về, cờ này cho biết còn Action nào đã dispatch đang chờ hay không {e2}.

**4. Chặn lần thừa ngay trong `reducerAction`.** React xếp hàng và chạy tuần tự các lần gọi `dispatchAction`, mỗi lần gọi `reducerAction` nhận kết quả của lần trước {e2}. Vì vậy reducer kiểm được `if (prev.orderId) return prev;` trước khi gọi API: repro gọi `requestSubmit()` hai lần, reducer chạy hai lần nhưng server chỉ tạo một đơn {e1}. Lỗi biết trước (thẻ bị từ chối) nên trả về trong state, vì khi `reducerAction` ném lỗi React bỏ mọi lần gọi đang xếp hàng và hiện [[Error Boundary]] gần nhất {e4}.

**5. Chống trùng ở server bằng [[Idempotency key]].** POST không được bảo đảm là idempotent, và việc giữ đúng ngữ nghĩa đó là trách nhiệm của server {e8}. Client tạo một khóa duy nhất (bản draft khuyên dùng UUID) cho mỗi lần thanh toán, gửi trong header `Idempotency-Key`, và dùng lại đúng khóa đó khi gửi lại {e7}. Server lưu khóa cùng kết quả: lần gửi lại sau khi request gốc xong nhận lại kết quả cũ, lần gửi lại khi request gốc còn đang xử lý nhận 409 {e7}. Repro mô phỏng ba lần gửi: không có khóa thì ba đơn, có cùng khóa thì một đơn {e1}. Khóa phải được ghi nguyên tử (ràng buộc unique trong database), nếu không hai request đồng thời vẫn cùng lọt qua bước kiểm {e10}.

Khóa sinh một lần khi bắt đầu lượt thanh toán, ví dụ khi trang checkout mount, chứ không sinh trong handler mỗi lần bấm {e10}. `crypto.randomUUID()` tạo một UUID v4 bằng bộ sinh số ngẫu nhiên an toàn mật mã {e12}. Lưu khóa trong `sessionStorage` thì khóa sống qua tải lại trang {e11}. Nhưng mở trang ở tab hay cửa sổ mới tạo một phiên `sessionStorage` mới {e11}, nên không thể dựa vào nó để hai tab dùng chung khóa {e10}. Muốn hai tab dùng chung một khóa thì server cấp khóa gắn với giỏ hàng (theo `cartId`), đổi lại phải thêm một request và lưu trạng thái ở server {e10}. Đơn tạo xong thì xóa khóa cũ để lượt thanh toán sau có khóa mới {e10}.

**6. Kiểm lại.** Chạy lại repro. Bấm đúp trên bản build thật với mạng giả lập chậm bằng preset Slow 4G hoặc 3G trong menu Throttling của Chrome DevTools {e13}. Sau khi phát hành, theo dõi tỉ lệ đơn trùng trên tổng số đơn bằng chính truy vấn ở bước 1, kỳ vọng tỉ lệ này về 0 {e10}.
## Bẫy: cách sửa hiển nhiên mà sai
**"Chuyển sang `useActionState` là hết trùng."** `useActionState` xếp hàng các lần dispatch và chạy lần lượt, chứ không bỏ bớt lần nào {e2}. Repro với nút không bị khóa cho thấy reducer chạy hai lần, mỗi lúc chỉ một request, và server vẫn tạo hai đơn {e1}. Xếp hàng chỉ biến hai request song song thành hai request nối tiếp.

**"Gọi `useFormStatus` ngay trong component checkout."** Hook này phải được gọi từ một component render bên trong form, và không trả trạng thái cho form render trong cùng component {e5}. Repro cho thấy gọi như vậy thì `pending` không bao giờ là `true` và nút không bao giờ bị khóa {e1}.

**"Debounce nút, hoặc khóa bằng `useRef`, là đủ."** Các cách này chỉ chặn được lần bấm trong cùng một tab {e10}. Chúng không giúp gì khi request đầu hết thời gian chờ mà server vẫn đang xử lý, vì client không biết có nên gửi lại hay không {e7}. Hủy request cũ bằng `AbortController` cũng không phải lời giải: hủy request mạng không hoàn tác thay đổi đã xảy ra ở server, đó là lý do `useActionState` không tự hủy {e3}. Việc Mid-level hay dừng ở các cách này là nhận định kinh nghiệm {e10}.
## Đánh đổi
- `useActionState` buộc các lần submit chạy nối tiếp: React phải chờ Action trước xong mới gọi Action sau {e2}. Thao tác cần chạy song song thì react.dev khuyên dùng thẳng `useState` và `useTransition` {e2}.
- Khóa nút khi pending nghĩa là nếu request treo, người dùng bị kẹt; cần thời gian chờ ở client và cho phép thử lại với **cùng** khóa {e10}.
- Form dùng `action` là hàm thì React tự reset các ô không điều khiển sau khi Action thành công {e6}. Khi lỗi, phải trả lại giá trị đã nhập trong state nếu không muốn người dùng nhập lại {e10}.
- Chặn `if (prev.orderId) return prev;` trong reducer biến form thành dùng một lần: muốn đặt đơn tiếp trong cùng trang thì phải chủ động đưa state về rỗng khi bắt đầu lượt mới, và phần code reset này cũng phải được kiểm {e10}.
- Idempotency key tốn chỗ lưu và cần chính sách hết hạn: bản draft nói server nên định nghĩa và công bố chính sách đó {e7}. Server có thể lưu thêm dấu vân tay của payload để phát hiện cùng khóa mà khác payload {e7}. Cơ chế này còn là Internet-Draft của IETF, chưa phải RFC {e7}.
- Thao tác vốn idempotent (PUT, DELETE theo ngữ nghĩa HTTP) không cần khóa riêng {e8}.
## Câu đào sâu
1. **Khóa idempotency sinh ở đâu và lưu ở đâu để tải lại trang hay mở tab thứ hai vẫn dùng đúng khóa cũ?** Sinh một lần khi bắt đầu lượt thanh toán, không sinh trong handler mỗi lần bấm, vì hai khóa khác nhau là hai request riêng và server xử lý cả hai {e7}. `sessionStorage` giữ khóa qua tải lại trang {e11}, nhưng tab mới có phiên `sessionStorage` riêng {e11}. Muốn hai tab dùng chung khóa thì server cấp khóa theo giỏ hàng, đổi lại tốn thêm một request {e10}.
2. **Gửi lại khi request gốc còn đang chạy thì server trả gì?** Bản draft khuyên trả 409 Conflict; client nên chờ rồi hỏi lại thay vì coi là lỗi cuối {e7}. Repro kiểm đúng nhánh này {e1}. Còn gửi lại cùng khóa nhưng payload khác (người dùng sửa giỏ hàng rồi gửi) thì bản draft khuyên trả 422, nên client phải tạo khóa mới khi payload đổi {e7}.
3. **`reducerAction` ném lỗi giữa chừng thì các lần submit đang xếp hàng ra sao?** React hủy mọi Action đang xếp hàng và hiện Error Boundary gần nhất; muốn các lần sau vẫn chạy thì bắt lỗi và trả về state lỗi {e4}.
4. **Không dùng `action` mà vẫn dùng `onSubmit` thì `useFormStatus` có chạy không?** Có, nếu `onSubmit` gọi `event.preventDefault()` và bắt đầu một Transition, vì `pending` cũng là `true` khi form đang chạy Transition từ `onSubmit` {e5}.
5. **Người dùng rời trang khi đơn đang gửi, có nên hủy request không?** Hủy chỉ dừng phía client, thay đổi ở server không được hoàn tác {e3}. Lần quay lại, client gửi lại với cùng khóa để biết đơn đã tạo hay chưa {e7}.
## Trả lời mẫu 60 giây
Nút disabled tự quản lý chỉ bị khóa sau khi mã hóa thẻ xong, nên lần bấm thứ hai lọt qua, và repro tái hiện đúng hai đơn {e1}. Tôi tách hai loại lặp: bấm đúp trong một tab, và client gửi lại khi hết thời gian chờ. Ở client, tôi dùng form action với useActionState, nút Gửi là component con đọc pending từ useFormStatus để khóa ngay {e5}. useActionState chỉ xếp hàng chứ không bỏ bớt, nên reducer kiểm state trước, đã có mã đơn thì trả lại state cũ {e2}. Nhưng client không biết request hết thời gian chờ đã được xử lý chưa, nên server phải có idempotency key: một khóa cho mỗi lần thanh toán, gửi lại cùng khóa thì nhận lại đơn cũ {e7}. Cái giá là các lần submit chạy nối tiếp {e2}, và server phải lưu khóa với chính sách hết hạn {e7}.
:::

:::en
# Double-clicking Submit creates two orders: Actions, useFormStatus and a server-side idempotency key
## Scenario
Suppose the checkout form currently has this code:

```jsx
const [submitting, setSubmitting] = useState(false);

async function handleSubmit(e) {
  e.preventDefault();
  if (submitting) return;
  const token = await tokenizeCard(card); // call the payment gateway
  setSubmitting(true);
  try {
    await placeOrder({ cartId, token });
  } finally {
    setSubmitting(false);
  }
}
// <button type="submit" disabled={submitting}>Submit</button>
```

The brief has two bug reports {e9}. One: the server log shows pairs of identical orders (same cart, same card) created right after each other, and customers are charged twice. Two: on flaky networks, some customers click only once and still get two orders, because the client resends when the first request times out.
## Question
Why does the self-managed `disabled` button fail to stop the second click, how do you prove it, and how do you fix it to get a reliable pending state with Actions, `useActionState` and `useFormStatus`? Why do you still need deduplication on the server after fixing the client?
## Diagram
The bug window lies between the first click and the moment `setSubmitting(true)` runs after `await`; the repro shows that two clicks inside that window create two orders {e1}:

```mermaid
sequenceDiagram
  participant U as User
  participant F as Form
  participant P as Payment gateway
  participant S as Server
  U->>F: "Click Submit #1"
  F->>P: "tokenizeCard() (button not locked yet)"
  U->>F: "Click Submit #2, button still enabled"
  F->>P: "tokenizeCard() #2"
  P-->>F: "token 1, setSubmitting(true)"
  F->>S: "POST /orders (order 1)"
  P-->>F: "token 2"
  F->>S: "POST /orders (order 2, duplicate)"
```

Each layer stops a different kind of repeat, and none of them replaces another:

```mermaid
flowchart TD
  A["Repeated submit"] --> B{"Where does it come from?"}
  B -->|"Button clicked twice"| C["Child button uses useFormStatus: disabled while pending"]
  B -->|"Submit not via the button: requestSubmit, shortcuts"| D["reducerAction sees the previous state already has an order id and returns it"]
  B -->|"Resend after timeout, two tabs, page reload"| E["Server: Idempotency-Key, replay the stored result"]
  C --> F["Verify: repro and count duplicate orders on the server"]
  D --> F
  E --> F
```
## How to approach it
**1. Measure: separate the kinds of repeats.** On the server, query the orders table, group by `user_id` and `cart_id`, keep the groups with two or more orders, then compute the `created_at` gap between consecutive orders {e10}. Join with the request log through the session id (session cookie or request id header) to see whether the two orders come from the same browser session {e10}. The criterion: two orders in the same session less than a second apart are a double click, while two orders roughly one client timeout apart are the client resending {e10}. On the client, log every submit and every order request with `performance.now()`, then reproduce by double-clicking and by letting the first request time out {e10}. The repro rebuilds both kinds of repeats deterministically on React 19 and jsdom {e1}.

**2. Isolate: the button is only locked after `await`.** In the current code, `setSubmitting(true)` runs after `tokenizeCard` finishes, so the second click finds the button still enabled and `submitting` still `false`; the repro shows card tokenization running twice and the server creating two orders {e1}. Moving `setSubmitting(true)` to the top of the handler stops the double click in the repro {e1}. But a submit that does not go through the button, such as calling `form.requestSubmit()` twice, still creates two orders even though the button is locked {e1}. As for the second kind of repeat (the client resending after a timeout), the client does not know whether the first request was processed, so no client-side layer can solve it {e7}.

**3. Fix the client with Actions.** Switch to `<form action={formAction}>` with `formAction` from `useActionState`: when you pass a function to `action`, React runs it in a [[Transition]] {e6}. Passing `dispatchAction` to the `action` prop makes React wrap the submission in a Transition automatically, without calling `startTransition` {e2}. Extract the Submit button into a child component that calls `useFormStatus` and sets `disabled={pending}`, because `pending` is `true` while the parent form is running an [[Action]] {e5}. The repro shows the button already locked right after the first click and the server creating only one order {e1}. If you do not want a separate component, use the `isPending` flag returned by `useActionState`, which tells you whether any dispatched Action is still pending {e2}.

**4. Drop the extra call inside `reducerAction`.** React queues and executes calls to `dispatchAction` sequentially, and each call to `reducerAction` receives the result of the previous call {e2}. So the reducer can check `if (prev.orderId) return prev;` before calling the API: the repro calls `requestSubmit()` twice, the reducer runs twice, but the server creates only one order {e1}. Return expected errors (a declined card) in state, because when `reducerAction` throws, React drops every queued call and shows the nearest [[Error Boundary]] {e4}.

**5. Deduplicate on the server with an [[Idempotency key]].** POST is not guaranteed to be idempotent, and keeping those semantics is the server's responsibility {e8}. The client creates a unique key (the draft recommends a UUID) for each checkout attempt, sends it in the `Idempotency-Key` header, and reuses that exact key when resending {e7}. The server stores the key with the result: a resend after the original request completes gets the stored result back, and a resend while the original is still processing gets 409 {e7}. The repro simulates three sends: without a key there are three orders, with the same key there is one {e1}. The key must be written atomically (a unique constraint in the database), otherwise two concurrent requests can both pass the check {e10}.

Generate the key once when the checkout attempt starts, for example when the checkout page mounts, not in the handler on every click {e10}. `crypto.randomUUID()` generates a v4 UUID using a cryptographically secure random number generator {e12}. Storing the key in `sessionStorage` keeps it across page reloads {e11}. But opening the page in a new tab or window creates a new `sessionStorage` session {e11}, so you cannot rely on it for two tabs to share one key {e10}. If two tabs must share a key, have the server issue a key tied to the cart (by `cartId`), at the cost of an extra request and state stored on the server {e10}. Once the order is created, clear the old key so the next checkout attempt gets a new one {e10}.

**6. Verify.** Rerun the repro. Double-click on a real build with a throttled network using the Slow 4G or 3G preset in the Chrome DevTools Throttling menu {e13}. After release, track the ratio of duplicate orders to total orders with the same query as in step 1, and expect it to drop to 0 {e10}.
## Trap: the obvious fix that is wrong
**"Switching to `useActionState` removes duplicates."** `useActionState` queues dispatches and runs them in order; it does not drop any of them {e2}. The repro with an unlocked button shows the reducer running twice, one request at a time, and the server still creating two orders {e1}. Queuing only turns two parallel requests into two sequential ones.

**"Call `useFormStatus` right in the checkout component."** The Hook must be called from a component rendered inside the form, and it returns no status for a form rendered in the same component {e5}. The repro shows that called this way, `pending` is never `true` and the button is never locked {e1}.

**"Debouncing the button, or locking it with `useRef`, is enough."** These only stop clicks within the same tab {e10}. They do nothing when the first request times out while the server is still processing it, because the client cannot tell whether it is safe to resend {e7}. Aborting the old request with `AbortController` is not the answer either: aborting the network request does not undo a change that already happened on the server, which is why `useActionState` does not abort by default {e3}. That mid-level engineers often stop at these fixes is an experience-based observation {e10}.
## Trade-offs
- `useActionState` forces submissions to run one after another: React has to wait for the previous Action to finish before calling the next one {e2}. For operations that must run in parallel, react.dev recommends using `useState` and `useTransition` directly {e2}.
- Locking the button while pending means a hung request leaves the user stuck; you need a client-side timeout and a retry that reuses the **same** key {e10}.
- With a function `action`, React automatically resets uncontrolled fields after the Action succeeds {e6}. On error, return the entered values in state if you do not want the user to retype them {e10}.
- The `if (prev.orderId) return prev;` guard in the reducer makes the form single-use: to place another order on the same page you must explicitly bring the state back to empty when a new attempt starts, and that reset code needs testing too {e10}.
- An idempotency key costs storage and needs an expiry policy: the draft says the server should define and publish that policy {e7}. The server can also store a fingerprint of the payload to detect the same key reused with a different payload {e7}. This mechanism is still an IETF Internet-Draft, not an RFC {e7}.
- Operations that are already idempotent (PUT, DELETE under HTTP semantics) do not need a separate key {e8}.
## Follow-up questions
1. **Where is the idempotency key generated and stored, so that a page reload or a second tab still uses the old key?** Generate it once when the checkout attempt starts, not in the handler on every click, because two different keys are two separate requests and the server processes both {e7}. `sessionStorage` keeps the key across page reloads {e11}, but a new tab gets its own `sessionStorage` session {e11}. If two tabs must share a key, have the server issue it per cart, at the cost of an extra request {e10}.
2. **What does the server return for a resend while the original request is still running?** The draft recommends 409 Conflict; the client should wait and ask again rather than treat it as a final error {e7}. The repro checks exactly this branch {e1}. A resend with the same key but a different payload (the user edits the cart and submits again) gets 422 per the draft, so the client must create a new key when the payload changes {e7}.
3. **If `reducerAction` throws midway, what happens to the queued submissions?** React cancels every queued Action and shows the nearest Error Boundary; to keep later calls running, catch the error and return an error state {e4}.
4. **Does `useFormStatus` still work if you use `onSubmit` instead of `action`?** Yes, if `onSubmit` calls `event.preventDefault()` and starts a Transition, because `pending` is also `true` while the form runs a Transition from `onSubmit` {e5}.
5. **The user leaves the page while the order is being sent: should you abort the request?** Aborting only stops the client side, and the server-side change is not undone {e3}. When the user comes back, the client resends with the same key to learn whether the order was created {e7}.
## 60-second model answer
The self-managed disabled button is only locked after card tokenization finishes, so the second click slips through, and the repro reproduces exactly two orders {e1}. I separate two kinds of repeats: a double click in one tab, and the client resending after a timeout. On the client, I use a form action with useActionState, and the Submit button is a child component that reads pending from useFormStatus to lock immediately {e5}. useActionState only queues and never drops calls, so the reducer checks the previous state and returns it if an order id already exists {e2}. But the client cannot know whether a timed-out request was processed, so the server needs an idempotency key: one key per checkout attempt, and resending the same key returns the existing order {e7}. The cost is that submissions run sequentially {e2}, and the server must store keys with an expiry policy {e7}.
:::

:::bang-chung
- id: e1
  loai: chay
  repro: repro/react-24/
- id: e2
  loai: nguon
  url: https://react.dev/reference/react/useActionState
  ghi-chu: "Caveats: React queues and executes multiple calls to dispatchAction sequentially, mỗi lần gọi reducerAction nhận kết quả của lần trước. Phần Returns: isPending cho biết còn Action nào đã dispatch đang chờ. Deep Dive How useActionState queuing works: React phải chờ Action trước xong mới gọi Action sau. Deep Dive khác useReducer: muốn chạy song song thì dùng useState và useTransition. Mục Using with form Action props: truyền dispatchAction vào action của form thì React tự bọc lần submit trong Transition."
- id: e3
  loai: nguon
  url: https://react.dev/reference/react/useActionState
  ghi-chu: "Pitfall ở mục Cancelling queued Actions: hủy Action không phải lúc nào cũng an toàn; Action ghi dữ liệu thì hủy request mạng không hoàn tác thay đổi ở server, vì vậy useActionState không tự hủy."
- id: e4
  loai: nguon
  url: https://react.dev/reference/react/useActionState
  ghi-chu: "Caveats: dispatchAction ném lỗi thì React hủy mọi action đang xếp hàng và hiện Error Boundary gần nhất. Mục Handling errors: lỗi biết trước thì trả về trong state. Troubleshooting My actions are being skipped: reducerAction ném lỗi thì React bỏ mọi lần gọi xếp hàng sau đó, nên bắt lỗi và trả state lỗi."
- id: e5
  loai: nguon
  url: https://react.dev/reference/react-dom/hooks/useFormStatus
  ghi-chu: "Returns: pending là true khi form cha đang submit một Action hoặc chạy Transition từ onSubmit. Caveats: hook phải được gọi từ component render bên trong form, và không trả trạng thái cho form render trong cùng component hay component con của nó. Mục Display a pending state with an onSubmit handler: gọi event.preventDefault() và bắt đầu Transition trong onSubmit thì component con dùng được useFormStatus."
- id: e6
  loai: nguon
  url: https://react.dev/reference/react-dom/components/form
  ghi-chu: "Props: truyền hàm vào action thì React chạy nó trong Transition theo mẫu Action prop; sau khi Action thành công React reset mọi ô không điều khiển. Mục Handling form submission with an action prop: React đưa trạng thái pending tới component con qua useFormStatus."
- id: e7
  loai: nguon
  url: https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/
  ghi-chu: "Internet-Draft draft-ietf-httpapi-idempotency-key-header-09 (tháng 11/2026), chưa phải RFC. Header Idempotency-Key làm POST, PATCH chịu lỗi được; ví dụ request hết thời gian chờ khiến client không biết tài nguyên đã được tạo hay chưa và có nên gửi lại hay không. Khóa phải duy nhất, không dùng lại cho payload khác; khuyên dùng UUID; hai khóa khác nhau là hai request riêng và đều được xử lý. Server nên định nghĩa, công bố chính sách hết hạn; có thể lưu dấu vân tay payload. Gửi lại sau khi request gốc xong thì trả kết quả nhất quán với request đã hoàn tất; gửi lại khi request gốc còn đang xử lý thì trả 409; dùng lại khóa với payload khác thì trả 422."
- id: e8
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Glossary/Idempotent
  ghi-chu: "Mọi phương thức an toàn là idempotent, cùng với PUT và DELETE; POST và PATCH không được bảo đảm là idempotent; trên thực tế server phải tự bảo đảm các route của mình đúng ngữ nghĩa này."
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật. Form thanh toán, đoạn code và hai báo lỗi là giả định của đề bài; repro dựng lại đúng các ca này.
- id: e10
  loai: chua-kiem
  ghi-chu: "Nhận định kinh nghiệm về cách đo và tái hiện (truy vấn gom đơn trùng theo user_id, cart_id, nối log qua mã phiên, tiêu chí tách bấm đúp với gửi lại theo khoảng cách thời gian, log performance.now(), tỉ lệ đơn trùng sau phát hành), về việc debounce hay khóa bằng useRef chỉ chặn được trong một tab, về việc ghi khóa idempotency phải nguyên tử, về nơi sinh và lưu khóa (sinh khi bắt đầu lượt thanh toán, server cấp khóa theo giỏ hàng để hai tab dùng chung, xóa khóa sau khi tạo đơn), về thời gian chờ ở client, về việc trả lại giá trị đã nhập khi lỗi, về cái giá của chặn prev.orderId (form dùng một lần, phải reset state), và về việc Mid-level hay dừng ở các cách sửa này. Các nguồn đã dẫn không khẳng định trực tiếp các điểm này; repro chỉ mô phỏng server bằng Map trong bộ nhớ."
- id: e11
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage
  ghi-chu: "Phiên của trang kéo dài khi tab hoặc trình duyệt còn mở và sống qua tải lại trang; mở trang ở tab hay cửa sổ mới tạo một phiên mới."
- id: e12
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Crypto/randomUUID
  ghi-chu: "randomUUID() tạo một UUID v4 bằng bộ sinh số ngẫu nhiên an toàn mật mã."
- id: e13
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/network/reference
  ghi-chu: "Network features reference của Chrome DevTools: để giả lập fast 4G, slow 4G hoặc 3G thì chọn preset tương ứng trong menu Throttling."
:::
