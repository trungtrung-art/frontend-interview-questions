---
id: react-25
mang: react
tang: sau
tags: [react, use-optimistic, transition, error-handling, race-condition]
lien-quan: [react-24, react-09, react-14, react-16]
cap-nhat: 2026-12-08
---

:::vi
# Nút thích đổi màu ngay khi bấm, request lỗi thì tim vẫn đỏ và số lượt thích nhảy lung tung: thiết kế optimistic update với useOptimistic
## Tình huống
Giả sử một trang feed có nút thích kèm số lượt thích. Đề bài cho biết request lưu lượt thích có [[p75]] khoảng 600 ms trên mạng di động và khoảng 1% request lỗi {e5}. Để nút phản hồi ngay, code hiện tại chép `post.liked` và `post.count` vào `useState` của nút, đổi ngay khi bấm, gửi request, và trong `catch` thì set lại giá trị cũ.

Có ba báo lỗi: thỉnh thoảng request lỗi mà người dùng không thấy thông báo gì; khi có người khác thích cùng lúc thì sau một lần lỗi, số lượt thích hiện ít hơn thật; bấm thích rồi bỏ thích thật nhanh thì đôi khi tim vẫn đỏ dù server ghi nhận là không thích.
## Câu hỏi
Bạn thiết kế lại [[Optimistic update]] cho nút này thế nào: [[Source of truth]] là gì, chuyện gì xảy ra khi request lỗi, xử lý nhiều lần bấm chồng nhau ra sao, và khi nào không nên cập nhật lạc quan?
## Sơ đồ
Luồng một lần bấm, thành công và lỗi:

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant B as LikeButton
  participant P as Component cha
  participant S as Server
  U->>B: Bấm thích
  B->>B: "applyLike(true) trong Action, hiện ngay 'Bỏ thích 11'"
  B->>S: "Gửi liked = true"
  alt Server lưu được
    S-->>B: "liked = true, count = 11"
    B->>P: "startTransition(() => onSaved(...))"
    P-->>B: "post mới, state lạc quan và state thật trùng nhau"
  else Server lỗi
    S-->>B: Lỗi
    B->>B: "catch: hiện thông báo"
    Note over B,P: "Transition kết thúc, React render lại với post của cha, chưa đổi"
  end
```

Hai lần bấm chồng nhau, phản hồi về sai thứ tự:

```mermaid
flowchart TD
  C1["Bấm thích: request 1, số thứ tự 1"] --> C2["Bấm bỏ thích: request 2, số thứ tự 2"]
  C2 --> R2["Request 2 về trước: không thích, 10"]
  R2 --> R1["Request 1 về muộn: thích, 11"]
  R1 --> Q{"Phản hồi có cũ hơn phản hồi thành công đã ghi?"}
  Q -->|"Không kiểm"| W["Ghi đè thành thích, 11: lệch server"]
  Q -->|"Kiểm, 1 nhỏ hơn 2"| OK["Bỏ qua, giữ không thích, 10: khớp server"]
```
## Cách xử lý
**1. Đo và tái hiện.** Mở tab Network của Chrome DevTools, chọn preset chậm như Slow 4G để kéo dài khoảng thời gian chờ {e8}. Bấm chuột phải vào request lưu lượt thích và chọn Block request để ép nhánh lỗi; request bị chặn hiện trạng thái `(blocked:devtools)` trong cột Status {e7}. Trong lúc throttle, bấm thích rồi bỏ thích thật nhanh để thấy hai request chồng nhau. Để kiểm thứ tự trả lời một cách tất định, viết test có "server" là các Promise do test tự resolve hoặc reject như repro {e4}.

**2. Khoanh vùng: chọn nguồn sự thật.** Nguồn sự thật là `{ liked, count }` đã được server xác nhận, do component cha hoặc thư viện cache giữ, chỉ đổi khi server trả lời thành công. Phần lạc quan chỉ là lớp tạm phủ lên trên: tham số `value` của `useOptimistic` là giá trị được trả về khi không có Action nào đang chờ {e1}. Code hiện tại sai từ gốc vì có hai nguồn sự thật: state chép từ props chỉ được khởi tạo ở lần render đầu, cha truyền giá trị mới sau đó thì state không cập nhật {e9}. Để thấy tận mắt, dùng React DevTools, công cụ cho xem component và sửa props, state {e16}. Chọn nút trong tab Components sau khi cha nhận dữ liệu mới: props `post` đã đổi mà state cục bộ vẫn giữ giá trị cũ, đúng như kịch bản F của repro {e4}.

**3. Sửa.**

- Dùng `useOptimistic(post, reducer)` và gọi hàm set bên trong một Action, tức là trong `startTransition` hoặc trong một prop Action {e1}. Gọi hàm set ngoài Action thì React cảnh báo, giá trị lạc quan hiện thoáng qua rồi quay ngay về giá trị gốc {e1}. `useOptimistic` là hook mới của React 19 {e11}.
- Chỉ cập nhật state thật khi request thành công. Cập nhật state sau `await` phải bọc thêm một `startTransition`, vì React không coi các cập nhật sau `await` là Transition {e2}.
- **Khi lỗi:** Action ném lỗi thì [[Transition]] vẫn kết thúc và React render với `value` hiện tại; cha chỉ cập nhật khi thành công nên giao diện quay về như trước lần cập nhật lạc quan {e1}. Không cần tự viết rollback. Bắt lỗi bằng `try/catch` để hiện thông báo cho người dùng {e1}. Trong repro, sau lỗi nút tự về `Thích 10` và hiện thông báo {e4}.
- Không bắt lỗi thì sao: hàm truyền vào `startTransition` ném lỗi hoặc trả về Promise bị reject thì có thể hiện lỗi bằng [[Error Boundary]] {e2}. Trong repro, với `startTransition` của `useTransition`, cả nút bị fallback thay thế; với `startTransition` độc lập import từ `react`, không Error Boundary nào hiện, nút lặng lẽ quay về và lỗi chỉ ra `console.error` {e4}. Đây chính là báo lỗi thứ nhất: người dùng không biết lượt thích chưa được lưu.
- **Nền đổi trong lúc chờ:** dùng reducer tính tương đối với state hiện tại. Nếu `value` đổi trong lúc Action còn chờ, React chạy lại reducer với giá trị mới {e1}. Setter giá trị tuyệt đối như `setOptimistic(5)` luôn đặt 5 dù `count` đã đổi {e1}. Trong repro, người khác thích giữa chừng (nền 10 → 11): reducer hiện 12, setter tuyệt đối vẫn hiện 11 {e4}.
- **Nhiều lần bấm chồng nhau:** react.dev nói rõ request trong Transition có thể xong sau request gửi sau và làm state cập nhật sai thứ tự, đây là giới hạn đã biết; tự quản lý Transition thì phải tự xử lý thứ tự request {e2}. Hai việc cần làm. Gửi trạng thái mong muốn (`liked: true` hoặc `false`) thay vì lệnh "đảo trạng thái", để request lặp lại không đổi kết quả; MDN định nghĩa phương thức idempotent là gửi một lần hay nhiều lần giống nhau đều cho cùng tác động lên server {e6}, và PUT, DELETE là idempotent {e6}. Ở client, đánh số thứ tự mỗi lần bấm và chỉ ghi phản hồi thành công nếu số thứ tự của nó không nhỏ hơn phản hồi thành công đã ghi gần nhất. Trong repro, không kiểm số thứ tự thì phản hồi cũ về muộn ghi đè thành `Bỏ thích 11` dù server ghi không thích; có kiểm thì giữ `Thích 10` {e4}. Đây là một dạng [[Race condition]]. Đừng chỉ ghi phản hồi của lần bấm mới nhất: khi lần bấm mới nhất lỗi mà lần bấm cũ đã lưu được, cách đó bỏ mất kết quả đã lưu, repro hiện `Thích 10` trong khi server ghi thích, 11; chính sách ở trên hiện `Bỏ thích 11`, khớp server {e4}. Khi có lỗi và không còn request nào chờ, refetch trạng thái thật để đưa giao diện về đúng server, như TanStack Query khuyên refetch sau cả lỗi lẫn thành công {e17}.
- Muốn React tự xếp hàng thay cho số thứ tự thì dùng `useActionState`: React xếp hàng và chạy lần lượt các lần gọi `dispatchAction`, mỗi lần nhận kết quả của lần trước {e3}. Kết hợp với `useOptimistic` để giao diện vẫn phản hồi ngay {e3}.

**4. Kiểm lại.** Lặp lại các bước ở mục 1: chặn request thì nút phải quay về và có thông báo; throttle rồi bấm nhanh, sau đó chọn request thành công cuối cùng trong Network, mở tab Response để xem body {e8}, và so với nhãn cuối trên nút cùng kết quả một request đọc lại trạng thái từ server; ba giá trị phải trùng. Giữ test có Promise tự điều khiển cho cả ba nhánh thành công, lỗi và trả lời sai thứ tự để chặn hồi quy {e4}.
## Bẫy: cách sửa hiển nhiên mà sai
Cách hay gặp là cách trong đề: chép props vào `useState`, đổi ngay khi bấm, `catch` thì set lại ảnh chụp lúc bấm. react.dev dùng đúng mẫu `useState(prop)` làm ví dụ phổ biến của state thừa {e9}, và việc người ta hay chọn nó khi làm optimistic update là nhận định kinh nghiệm {e13}. Nó sai vì hai lẽ. Một, đối số của `useState` bị bỏ qua sau lần render đầu {e10}, nên dữ liệu mới từ server không tới được nút. Hai, ảnh chụp lúc bấm đã cũ: trong repro, người khác thích giữa chừng (sự thật là 11), rồi request lỗi, rollback tay đưa nút về `Thích 10`, còn `useOptimistic` hiện đúng `Thích 11` {e4}.

Cách sửa thứ hai hay gặp là chuyển sang `useOptimistic` nhưng tính giá trị tuyệt đối lúc bấm và không bắt lỗi. Giá trị tuyệt đối không theo kịp nền mới {e1}, còn bỏ `catch` thì tùy cách gọi `startTransition` mà hoặc cả nút bị fallback thay, hoặc người dùng không thấy gì {e4}.
## Đánh đổi
- **Khi nào không nên lạc quan.** Thao tác mà hiện "đã xong" rồi rút lại sẽ gây hại (thanh toán, chuyển tiền, gửi thông báo cho người khác, xóa không khôi phục được) thì nên hiện trạng thái đang chờ rồi chờ server xác nhận. Đây là nhận định kinh nghiệm {e12}. Thao tác rẻ, dễ đảo, tỷ lệ lỗi thấp như thích, theo dõi, đánh dấu thì hợp với optimistic {e12}.
- **Giá phải trả khi lỗi.** Người dùng đã thấy kết quả rồi lại thấy nó biến mất, nên phải có thông báo rõ {e1}. react.dev có ví dụ xóa lạc quan: xóa lỗi thì mục tự hiện lại trong danh sách {e1}.
- **Số thứ tự tự viết hay `useActionState`.** `useActionState` lo thứ tự giúp bạn nhưng chạy tuần tự: trong ví dụ của react.dev, bấm 4 lần với độ trễ giả 1 giây mất khoảng 4 giây {e3}. Muốn chạy song song thì react.dev khuyên dùng `useState` và `useTransition` trực tiếp {e3}, khi đó bạn tự lo thứ tự {e2}.
- **Lỗi trong `useActionState`.** Reducer ném lỗi thì React hủy mọi Action đang xếp hàng và hiện Error Boundary gần nhất {e3}. Với lỗi đã biết, nên trả lỗi về như một phần state thay vì ném {e3}.
## Câu đào sâu
1. **Vì sao không cần tự viết rollback?** Giá trị lạc quan chỉ được render trong lúc Action chạy. Khi Transition kết thúc, kể cả do lỗi, React render với `value` hiện tại {e1}. React cũng không cần một lần render riêng để "xóa" state lạc quan: state lạc quan và state thật hội tụ trong cùng lần render khi Transition xong {e1}.
2. **Làm sao biết đang chờ để hiện chỉ báo nhỏ?** So `optimistic !== value`: khác nhau nghĩa là còn Transition đang chạy {e1}. Cách khác là thêm cờ `pending` vào từng mục trong reducer, hoặc dùng `isPending` của `useTransition`, vốn dựa trên `useOptimistic` bên dưới {e1}.
3. **Bấm thích rồi bỏ thích, request thích lưu được còn request bỏ thích lỗi: nút hiện gì?** Nếu chỉ ghi phản hồi của lần bấm mới nhất, phản hồi thành công của lần bấm cũ bị bỏ, nút hiện `Thích 10` trong khi server ghi thích, 11 {e4}. Với chính sách ghi phản hồi thành công không cũ hơn phản hồi đã ghi, repro ra `Bỏ thích 11`, khớp server, dù lỗi về trước hay thành công về trước {e4}. Số thứ tự là do client tự đặt theo lúc bấm, nên để chắc khớp server thì khi có lỗi và không còn request chờ, refetch trạng thái thật; TanStack Query nói phần lớn trường hợp lỗi chỉ cần refetch để đưa dữ liệu về trạng thái thật trên server {e17}.
4. **Nếu `post` nằm trong cache của TanStack Query thì sao?** Thư viện có hai cách: dùng `variables` của `useMutation` để vẽ kết quả lên giao diện, hoặc sửa thẳng cache trong `onMutate` {e17}. Chỉ một chỗ hiện kết quả lạc quan thì dùng `variables`, ít code hơn và không phải lo rollback; nhiều chỗ trên màn hình cần biết thì sửa cache {e17}. Sửa cache thì trong `onMutate` phải hủy các refetch đang chạy để chúng không ghi đè giá trị lạc quan, và refetch lại trong `onSettled` sau cả lỗi lẫn thành công {e17}. Nếu vẫn dùng `useOptimistic` với `value` là dữ liệu của query, refetch về giữa chừng chỉ đổi `value`, React chạy lại reducer trên nền mới {e1}, như kịch bản D của repro {e4}.
5. **Có nên hủy request cũ bằng [[AbortController]] thay cho số thứ tự?** Hủy request ở client không hoàn tác thay đổi mà server đã ghi {e14}. Vì vậy vẫn cần request idempotent để gửi lại hay trùng lặp đều vô hại {e6}, còn số thứ tự ở client chỉ quyết định phản hồi nào được ghi vào state {e4}.
## Trả lời mẫu 60 giây
Nguồn sự thật là trạng thái thích và số lượt thích đã được server xác nhận, do component cha hoặc cache giữ. Phủ lên đó, `useOptimistic` với reducer tính tương đối trong một Action đổi nút ngay, và nếu nền đổi thì React chạy lại reducer {e1}. Khi request lỗi, Transition kết thúc và React render giá trị chưa đổi, nên tôi không viết rollback; tôi chỉ bắt lỗi để báo cho người dùng {e1}. Bấm chồng nhau thì phản hồi có thể về sai thứ tự và React để tôi tự xử lý {e2}, nên tôi gửi trạng thái mong muốn một cách idempotent, chỉ ghi phản hồi thành công nếu nó không cũ hơn phản hồi đã ghi {e4}, và refetch sau lỗi {e17}. Tôi tái hiện bằng throttle và Block request của DevTools {e7}. Bẫy là chép props vào state rồi rollback tay về ảnh chụp cũ {e9}. Thao tác khó rút lại như thanh toán thì tôi không lạc quan {e12}.
:::

:::en
# The like button turns red on click, but on failure it stays red and the count jumps around: designing an optimistic update with useOptimistic
## Scenario
Suppose a feed page has a like button with a like count. The brief says the request that saves a like has a [[p75]] of about 600 ms on mobile networks and about 1% of requests fail {e5}. To make the button respond instantly, the current code copies `post.liked` and `post.count` into the button's `useState`, flips them on click, sends the request, and in `catch` sets the old values back.

There are three bug reports: sometimes the request fails and the user sees no message; when someone else likes at the same time, after one failure the count shows fewer likes than the real number; liking and then unliking very quickly sometimes leaves the heart red even though the server recorded "not liked".
## Question
How do you redesign the [[Optimistic update]] for this button: what is the [[Source of truth]], what happens when the request fails, how do you handle overlapping clicks, and when should you not update optimistically?
## Diagram
The flow of one click, success and failure:

```mermaid
sequenceDiagram
  participant U as User
  participant B as LikeButton
  participant P as Parent component
  participant S as Server
  U->>B: Click like
  B->>B: "applyLike(true) inside an Action, show 'Unlike 11' immediately"
  B->>S: "Send liked = true"
  alt Server saves it
    S-->>B: "liked = true, count = 11"
    B->>P: "startTransition(() => onSaved(...))"
    P-->>B: "new post, optimistic and real state are equal"
  else Server fails
    S-->>B: Error
    B->>B: "catch: show a message"
    Note over B,P: "The Transition ends, React re-renders with the parent's unchanged post"
  end
```

Two overlapping clicks, responses arriving out of order:

```mermaid
flowchart TD
  C1["Click like: request 1, sequence 1"] --> C2["Click unlike: request 2, sequence 2"]
  C2 --> R2["Request 2 returns first: not liked, 10"]
  R2 --> R1["Request 1 returns late: liked, 11"]
  R1 --> Q{"Is the response older than the last successful one written?"}
  Q -->|"Not checked"| W["Overwritten to liked, 11: disagrees with the server"]
  Q -->|"Checked, 1 is less than 2"| OK["Ignored, stays not liked, 10: matches the server"]
```
## How to approach it
**1. Measure and reproduce.** Open the Network tab in Chrome DevTools and pick a slow preset such as Slow 4G to stretch the waiting window {e8}. Right-click the request that saves the like and choose Block request to force the failure path; a blocked request shows `(blocked:devtools)` in the Status column {e7}. While throttled, like and then unlike very quickly to get two overlapping requests. To check response ordering deterministically, write a test whose "server" is a set of Promises the test resolves or rejects itself, like the repro {e4}.

**2. Narrow it down: choose the source of truth.** The source of truth is the server-confirmed `{ liked, count }`, held by the parent component or a cache library, and it only changes when the server responds successfully. The optimistic part is just a temporary layer on top: the `value` argument of `useOptimistic` is the value returned when there are no pending Actions {e1}. The current code is wrong at the root because it has two sources of truth: state copied from props is only initialized on the first render, so when the parent passes a new value later, the state does not update {e9}. To see it directly, use React DevTools, the tool for inspecting components and editing props and state {e16}. Select the button in the Components tab after the parent receives new data: the `post` prop has changed while the local state still holds the old value, exactly like scenario F of the repro {e4}.

**3. Fix.**

- Use `useOptimistic(post, reducer)` and call the set function inside an Action, that is inside `startTransition` or inside an Action prop {e1}. If you call the set function outside an Action, React warns, and the optimistic value briefly appears and then immediately reverts to the original value {e1}. `useOptimistic` is a new hook in React 19 {e11}.
- Update the real state only when the request succeeds. State updates after an `await` must be wrapped in another `startTransition`, because React does not treat updates after an `await` as a Transition {e2}.
- **On failure:** if the Action throws, the [[Transition]] still ends and React renders with whatever `value` currently is; since the parent only updates on success, the UI shows what it showed before the optimistic update {e1}. You do not need to write a rollback yourself. Catch the error with `try/catch` to show the user a message {e1}. In the repro, after the failure the button returns to `Like 10` by itself and shows a message {e4}.
- What if you do not catch: if the function passed to `startTransition` throws or returns a rejected Promise, you can display the error with an [[Error Boundary]] {e2}. In the repro, with the `startTransition` from `useTransition`, the whole button is replaced by the fallback; with the standalone `startTransition` imported from `react`, no Error Boundary appears, the button quietly reverts and the error only goes to `console.error` {e4}. That is exactly the first bug report: the user does not know the like was not saved.
- **Base changes while pending:** use a reducer that computes relative to the current state. If `value` changes while the Action is still pending, React re-runs the reducer with the new value {e1}. An absolute setter such as `setOptimistic(5)` always sets 5 even if `count` changed {e1}. In the repro, someone else likes mid-flight (base 10 → 11): the reducer shows 12, the absolute setter still shows 11 {e4}.
- **Overlapping clicks:** react.dev states that a request in a Transition can finish after a later request and make state update out of order, that this is a known limitation, and that if you manage Transitions yourself you must handle request ordering yourself {e2}. Two things to do. Send the desired state (`liked: true` or `false`) instead of a "toggle" command, so a repeated request does not change the outcome; MDN defines an idempotent method as one where making a single request has the same intended effect on the server as making several identical requests {e6}, and PUT and DELETE are idempotent {e6}. On the client, number each click and only write a successful response if its sequence number is not lower than the last successful response written. In the repro, without the sequence check a stale response arriving late overwrites the button to `Unlike 11` even though the server recorded not liked; with the check it stays at `Like 10` {e4}. This is a form of [[Race condition]]. Do not write only the response of the latest click: when the latest click fails but an earlier click was saved, that approach throws away the saved result, and the repro shows `Like 10` while the server recorded liked, 11; the policy above shows `Unlike 11`, matching the server {e4}. When there is an error and no request is pending, refetch the real state to bring the UI back to the server's, as TanStack Query recommends refetching after both error and success {e17}.
- If you want React to do the queuing instead of a sequence number, use `useActionState`: React queues and executes calls to `dispatchAction` one after another, and each call receives the result of the previous one {e3}. Combine it with `useOptimistic` so the UI still responds immediately {e3}.

**4. Verify.** Repeat the steps from part 1: with the request blocked, the button must revert and show a message; with throttling and fast clicks, then select the last successful request in Network, open its Response tab to see the body {e8}, and compare it with the final label on the button and with the result of a request that reads the state back from the server; all three must match. Keep the test with self-controlled Promises for all three paths, success, failure and out-of-order responses, to catch regressions {e4}.
## Trap: the obvious fix that is wrong
The common approach is the one in the brief: copy props into `useState`, flip on click, and in `catch` set back the snapshot taken at click time. react.dev uses exactly this `useState(prop)` pattern as a common example of redundant state {e9}, and that people often pick it for optimistic updates is an experience-based judgment {e13}. It is wrong for two reasons. First, the `useState` argument is ignored after the initial render {e10}, so new data from the server never reaches the button. Second, the click-time snapshot is already stale: in the repro, someone else likes mid-flight (the truth is 11), then the request fails, and the manual rollback puts the button at `Like 10`, while `useOptimistic` correctly shows `Like 11` {e4}.

The second common fix is to switch to `useOptimistic` but compute an absolute value at click time and not catch the error. The absolute value does not follow the new base {e1}, and without `catch`, depending on how `startTransition` is called, either the whole button is replaced by a fallback or the user sees nothing {e4}.
## Trade-offs
- **When not to be optimistic.** For actions where showing "done" and then taking it back causes harm (payments, money transfers, notifying other people, deletes that cannot be undone), show a pending state and wait for the server to confirm. This is an experience-based judgment {e12}. Cheap, easily reversible actions with a low failure rate, such as like, follow or bookmark, are a good fit for optimistic updates {e12}.
- **The cost on failure.** The user saw the result and then sees it disappear, so a clear message is required {e1}. react.dev has an optimistic delete example: when the delete fails, the item automatically reappears in the list {e1}.
- **Hand-written sequence number or `useActionState`.** `useActionState` handles ordering for you but runs sequentially: in the react.dev example, 4 clicks with an artificial 1 second delay take about 4 seconds {e3}. To run in parallel, react.dev recommends using `useState` and `useTransition` directly {e3}, and then you handle ordering yourself {e2}.
- **Errors in `useActionState`.** If the reducer throws, React cancels all queued Actions and shows the nearest Error Boundary {e3}. For known errors, return the error as part of the state instead of throwing {e3}.
## Follow-up questions
1. **Why is no hand-written rollback needed?** The optimistic value is only rendered while the Action is running. When the Transition ends, even because of an error, React renders with the current `value` {e1}. React also needs no extra render to "clear" the optimistic state: the optimistic and real state converge in the same render when the Transition completes {e1}.
2. **How do you know it is pending, to show a small indicator?** Compare `optimistic !== value`: if they differ, a Transition is in progress {e1}. Alternatives are adding a `pending` flag to each item in the reducer, or using `isPending` from `useTransition`, which uses `useOptimistic` under the hood {e1}.
3. **Like then unlike, the like request is saved but the unlike request fails: what does the button show?** If you only write the response of the latest click, the earlier click's successful response is dropped and the button shows `Like 10` while the server recorded liked, 11 {e4}. With the policy of writing a successful response that is not older than the last one written, the repro shows `Unlike 11`, matching the server, whether the error or the success arrives first {e4}. The sequence number is set by the client at click time, so to be sure you match the server, refetch the real state when there is an error and no request is pending; TanStack Query says that in most failure cases you can just refetch to revert the data to its true server state {e17}.
4. **What if `post` lives in the TanStack Query cache?** The library offers two ways: use the `variables` of `useMutation` to draw the result in the UI, or update the cache directly in `onMutate` {e17}. If only one place shows the optimistic result, use `variables`, which needs less code and no rollback handling; if several places on the screen need to know, update the cache {e17}. When updating the cache, cancel outgoing refetches in `onMutate` so they do not overwrite the optimistic value, and refetch again in `onSettled` after both error and success {e17}. If you still use `useOptimistic` with the query data as `value`, a refetch arriving mid-flight only changes `value`, and React re-runs the reducer on the new base {e1}, like scenario D of the repro {e4}.
5. **Should you abort old requests with [[AbortController]] instead of a sequence number?** Aborting the request on the client does not undo a change the server has already written {e14}. So you still need idempotent requests so that retries or duplicates are harmless {e6}, while the client-side sequence number only decides which response gets written into state {e4}.
## 60-second model answer
The source of truth is the server-confirmed like state and count, held by the parent or a cache. On top, `useOptimistic` with a relative reducer inside an Action changes the button at once, and React re-runs the reducer if the base changes {e1}. If the request fails, the Transition ends and React renders the unchanged value, so I write no rollback; I only catch the error to tell the user {e1}. Overlapping clicks can return out of order, and React leaves that to me {e2}, so I send the desired state idempotently, write a success only if it is not older than the last one written {e4}, and refetch after a failure {e17}. I reproduce it with DevTools throttling and Block request {e7}. The trap is copying props into state and rolling back to a stale snapshot {e9}. For hard-to-undo actions like payments, I do not go optimistic {e12}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useOptimistic
  ghi-chu: Tài liệu useOptimistic. Tham số value là giá trị trả về khi không có Action nào đang chờ. Hàm set phải gọi trong Action; gọi ngoài Action thì React cảnh báo, state lạc quan hiện thoáng qua rồi quay ngay về giá trị gốc. Mục What happens when the Action fails viết rằng Action ném lỗi thì Transition vẫn kết thúc, React render với value hiện tại, cha thường chỉ cập nhật khi thành công nên giao diện về như trước, có thể catch để báo người dùng. Nếu value đổi khi Action đang chờ, React chạy lại reducer với giá trị mới; setOptimistic(5) luôn đặt 5 dù count đã đổi. Không có lần render riêng để xóa state lạc quan. Ví dụ xóa lạc quan, lỗi thì mục tự hiện lại. Phần Troubleshooting nêu lỗi Cannot update optimistic state while rendering và ba cách biết đang chờ, trong đó useTransition dùng useOptimistic cho isPending.
- id: e2
  loai: nguon
  url: https://react.dev/reference/react/useTransition
  ghi-chu: Tài liệu useTransition. Viết rằng request trước có thể xong sau request sau làm state cập nhật sai thứ tự, đây là giới hạn đã biết; useActionState, form action và Server Functions lo thứ tự giúp, còn tự dùng Transition thì phải tự xử lý thứ tự request. Cập nhật state sau await không được coi là Transition, phải bọc thêm startTransition. Hàm truyền vào startTransition ném lỗi hoặc trả Promise bị reject thì hiện lỗi bằng error boundary. Nhiều Transition đang chạy thì hiện React gộp chúng lại.
- id: e3
  loai: nguon
  url: https://react.dev/reference/react/useActionState
  ghi-chu: Tài liệu useActionState. React xếp hàng và chạy lần lượt các lần gọi dispatchAction, mỗi lần nhận kết quả lần trước; muốn chạy song song thì dùng useState và useTransition trực tiếp. Kết hợp được với useOptimistic. Ví dụ 4 lần bấm với độ trễ giả 1 giây mất khoảng 4 giây. Reducer ném lỗi thì React hủy mọi Action đang xếp hàng và hiện Error Boundary gần nhất; lỗi đã biết thì nên trả về trong state.
- id: e4
  loai: chay
  repro: repro/react-25/
- id: e5
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Glossary/Idempotent
  ghi-chu: MDN Glossary Idempotent. Phương thức HTTP là idempotent nếu tác động dự định lên server của một request giống với nhiều request giống hệt nhau; client có thể gửi lại an toàn. Mọi phương thức safe là idempotent, cùng với PUT và DELETE; POST và PATCH không được bảo đảm idempotent.
- id: e7
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/request-conditions
  ghi-chu: Chrome DevTools Request conditions. Bấm chuột phải vào request trong Network panel và chọn Block request hoặc Throttle request; request bị chặn hiện (blocked:devtools) ở cột Status.
- id: e8
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/network/reference
  ghi-chu: Chrome DevTools Network reference. Chọn preset fast 4G, slow 4G hoặc 3G trong menu Throttling để giả lập mạng chậm, hoặc Offline để giả lập mất mạng. Mục View a response body hướng dẫn chọn request trong cột Name rồi mở tab Response để xem body của phản hồi.
- id: e9
  loai: nguon
  url: https://react.dev/learn/choosing-the-state-structure
  ghi-chu: Bài Choosing the State Structure, Deep Dive Don't mirror props in state. Gọi useState(messageColor) là ví dụ phổ biến của state thừa; nếu cha truyền giá trị khác về sau thì state không cập nhật, vì state chỉ được khởi tạo ở lần render đầu.
- id: e10
  loai: nguon
  url: https://react.dev/reference/react/useState
  ghi-chu: Tài liệu useState. Đối số initialState bị bỏ qua sau lần render đầu.
- id: e11
  loai: nguon
  url: https://react.dev/blog/2024/12/05/react-19
  ghi-chu: Bài React v19 trên blog react.dev, mục New hook useOptimistic.
- id: e12
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về loại thao tác không nên cập nhật lạc quan (thanh toán, chuyển tiền, gửi thông báo, xóa không khôi phục). Tài liệu React không đưa ra danh sách này.
- id: e13
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng chép props vào state rồi rollback tay là cách hay gặp khi làm optimistic update, chưa có nguồn thống kê. Việc cách này sai đã có nguồn ở e9, e10 và repro e4.
- id: e14
  loai: nguon
  url: https://react.dev/reference/react/useActionState
  ghi-chu: Phần Pitfall về hủy Action bằng AbortController trong tài liệu useActionState viết rằng nếu Action thực hiện một thay đổi (như ghi vào database) thì hủy request mạng không hoàn tác thay đổi phía server.
- id: e16
  loai: nguon
  url: https://react.dev/learn/react-developer-tools
  ghi-chu: Bài React Developer Tools trên react.dev. Câu mở đầu nói dùng React Developer Tools để xem component, sửa props và state, và tìm vấn đề hiệu năng.
- id: e17
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates
  ghi-chu: Hướng dẫn Optimistic Updates của TanStack Query (React). Có hai cách cập nhật lạc quan, sửa cache trong onMutate hoặc dùng variables trả về từ useMutation. Phần lớn trường hợp lỗi chỉ cần refetch để đưa query về trạng thái thật trên server. Ví dụ sửa cache hủy các refetch đang chạy trong onMutate để chúng không ghi đè cập nhật lạc quan, và luôn refetch trong onSettled sau lỗi hay thành công. Chỉ một chỗ hiện kết quả thì dùng variables ít code hơn và không cần xử lý rollback; nhiều chỗ thì sửa cache.
:::
