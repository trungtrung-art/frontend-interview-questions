---
id: react-07
mang: react
tang: sau
tags: [react, use-effect, exhaustive-deps, stale-closure, use-effect-event, websocket]
lien-quan: [react-06, react-08, react-05]
cap-nhat: 2026-12-14
---

:::vi
# Effect WebSocket nối lại sau mỗi lần gõ phím vì dependency là object: vì sao không được tắt exhaustive-deps
## Tình huống
Giả sử màn hình chat có component `ChatRoom` mở WebSocket trong `useEffect`. Code hiện tại tạo `const options = { serverUrl, roomId }` ngay trong thân component rồi viết `useEffect(() => { const conn = createConnection(options); conn.connect(); return () => conn.disconnect(); }, [options])`. Handler tin nhắn trong effect đọc `isMuted` để quyết định có phát âm thanh hay không.

Đề bài cho thêm: log server cho thấy trung bình mỗi phiên chat mở khoảng 120 kết nối WebSocket trong 10 phút, và người dùng báo thỉnh thoảng mất tin nhắn lúc đang gõ {e8}. Trong buổi review, một thành viên đề xuất đổi dependency thành `[]` và thêm dòng `// eslint-disable-next-line react-hooks/exhaustive-deps` để "effect chỉ chạy khi mount".
## Câu hỏi
Vì sao effect nối lại sau mỗi lần gõ phím, vì sao đề xuất tắt lint là sai, và có những cách nào để bỏ một dependency cho đúng?
## Sơ đồ
Mỗi lần re-render tạo một object `options` mới, React so bằng `Object.is`, thấy khác, nên chạy cleanup rồi setup lại {e2}:

```mermaid
flowchart LR
  T["Gõ phím: setDraft"] --> R["Re-render ChatRoom"]
  R --> O["options mới = { serverUrl, roomId }"]
  O --> C{"Object.is(options cũ, options mới)?"}
  C -->|"false"| D["Cleanup: disconnect()"]
  D --> S["Setup: connect() lại"]
  C -->|"true"| K["Giữ kết nối"]
```

Chọn cách bỏ dependency theo việc giá trị đó có cần làm effect chạy lại hay không:

```mermaid
flowchart TD
  Q{"Effect có cần chạy lại khi giá trị này đổi?"} -->|Có| P{"Giá trị là object hoặc hàm?"}
  P -->|"Tạo trong component"| M["Tạo object bên trong effect, deps là giá trị nguyên thủy"]
  P -->|"Nhận từ props"| X["Tách giá trị nguyên thủy ra ngoài effect"]
  Q -->|"Không, chỉ cần đọc giá trị mới nhất"| E["Bọc logic đó bằng useEffectEvent"]
  Q -->|"Muốn bỏ qua cho nhanh"| L["Tắt lint: sai, sinh stale closure"]
```
## Cách xử lý
**1. Đo.** Mở Network panel của Chrome DevTools, lọc theo loại WS để chỉ thấy kết nối WebSocket, rồi gõ vài ký tự vào ô soạn tin {e7}. Mỗi lần nối lại là một dòng WS mới trong bảng, và tab Messages của từng kết nối liệt kê cả frame đóng kết nối (Connection Close Frame) {e7}. Để có con số thay vì cảm giác, đặt `console.count('connect')` trong setup và `console.count('disconnect')` trong cleanup, hoặc đẩy số kết nối mỗi phiên lên công cụ giám sát {e11}. Repro đi kèm làm đúng phép đếm này với React 19 thật: gõ 3 ký tự là đã có 4 kết nối, và cả kịch bản (gõ, bật mute, đổi phòng) tạo 6 kết nối thay vì 2 {e3}.

**2. Khoanh vùng.** Tìm dependency nào đổi ở mỗi lần render: tài liệu `useEffect` gợi ý tạm log mảng deps ra console ngay sau effect, chuột phải vào mảng của hai lần render, chọn "Store as a global variable", rồi so `Object.is(temp1[0], temp2[0])` cho từng phần tử {e2}. Repro làm đúng phép so này: với `options` tạo trong thân component, `Object.is` cho `false` ở cả 3 lần gõ, còn với `roomId` thì cho `true` cả 3 lần {e3}. React so từng dependency với giá trị trước bằng `Object.is` {e2}. Object `options` được tạo lại từ đầu ở mỗi lần render, nên React thấy đó là một object khác và đồng bộ lại effect, dù nội dung y hệt {e1}. Hai chuỗi `'music'` thì `Object.is` cho `true`, còn hai object cùng nội dung thì cho `false` {e1}. Tài liệu `useEffect` mô tả đúng triệu chứng này: effect nối lại sau mỗi commit vì object `options` khác nhau ở mỗi lần render {e2}. Mất tin nhắn lúc gõ khớp với giả thuyết: mỗi lần nối lại có một khoảng không có kết nối nào mở, nhưng đây là suy luận, cần đối chiếu log server theo thời điểm {e11}.

**3. Sửa, theo thứ tự ưu tiên.** Mục tiêu là chứng minh giá trị đó không phải dependency, không phải giấu nó khỏi linter {e1}.

- **Tạo object bên trong effect.** Chuyển `const options = { serverUrl, roomId }` vào trong effect, deps chỉ còn `[roomId]`, vì effect giờ chỉ phụ thuộc chuỗi `roomId` {e2}. Ví dụ này coi `serverUrl` là hằng ngoài component; nếu nó là prop hay biến khai báo trong component thì nó là [[Reactive value]] và phải vào deps {e2}. Object tạo trong effect không phải [[Reactive value]] nên không cần làm dependency {e1}. Repro: gõ và bật mute không nối lại, đổi phòng thì nối đúng phòng mới, tổng đúng 2 kết nối {e3}.
- **Nhận object từ props thì tách giá trị nguyên thủy.** Nếu cha truyền `options={{ serverUrl, roomId }}`, object đó mới ở mỗi lần cha render và effect sẽ nối lại mỗi lần cha re-render {e1}. Đọc `const { serverUrl, roomId } = options` bên ngoài effect rồi để deps là hai giá trị đó {e1}. Repro cho cha re-render 3 lần với object mới, con vẫn giữ 1 kết nối {e3}.
- **Logic chỉ cần đọc giá trị mới nhất thì dùng [[Effect Event]].** `isMuted` không nên làm nối lại phòng chat. Bọc handler bằng `useEffectEvent`: hàm này luôn thấy props và state mới nhất mà không đồng bộ lại effect, nên không nằm trong deps {e4}. Repro: bật mute không nối lại và tin tới sau đó không phát âm thanh {e3}. `useEffectEvent` có từ React 19.2, cần `eslint-plugin-react-hooks@latest` để linter không đòi thêm nó vào deps {e10}.

```js
function ChatRoom({ roomId, isMuted }) {
  const onMessage = useEffectEvent((msg) => {
    if (!isMuted) playSound(msg); // đọc isMuted mới nhất, không làm nối lại
  });
  useEffect(() => {
    const options = { serverUrl, roomId }; // tạo trong effect: không còn là dependency
    const conn = createConnection(options);
    conn.on('message', (msg) => onMessage(msg));
    conn.connect();
    return () => conn.disconnect();
  }, [roomId]); // serverUrl là hằng ngoài component
}
```

**4. Kiểm lại.** Lặp lại phép đo ở bước 1: gõ phím không còn dòng WS mới, đổi phòng thì đúng một lần ngắt và một lần nối {e3}. Ở development có [[Strict Mode]], khi mount sẽ thấy nối, ngắt, nối, vì React chạy thêm một vòng setup và cleanup trước lần setup thật để kiểm [[Cleanup]] có đối xứng với setup hay không {e2}. Đó là hành vi đúng ở development, không phải lỗi còn sót {e13}. Sau khi deploy, theo dõi số kết nối mỗi phiên trên log server: con số phải về gần số lần người dùng thật sự đổi phòng {e11}. Triệu chứng mất tin nhắn thì repro không kiểm được: cần đối chiếu thời điểm disconnect trên log server với thời điểm của các tin bị báo mất, trước và sau bản sửa, xem tin bị mất có còn rơi vào khoảng nối lại hay không {e11}. Bật luật `react-hooks/exhaustive-deps` ở mức error trong CI, vì react.dev khuyên coi lỗi lint dependency như lỗi biên dịch {e1}.
## Bẫy: cách sửa hiển nhiên mà sai
**Tắt lint và để `[]`.** react.dev có hẳn một cảnh báo về các effect trong codebase cũ tắt linter bằng đúng dòng `eslint-ignore-next-line react-hooks/exhaustive-deps`, và gọi đó là "nói dối" React về những giá trị effect phụ thuộc {e1}. Khi một giá trị được dùng trong hook mà không có trong deps, React không chạy lại effect khi giá trị đó đổi, và hook dùng giá trị lỗi thời: một [[Stale closure]] {e5}. Repro cho thấy hai hậu quả cùng lúc: số kết nối đúng là còn 1, nhưng khi UI đã sang phòng `travel` thì kết nối vẫn kẹt ở `general`, và đã bật mute mà tin nhắn vẫn phát âm thanh vì handler đọc `isMuted` của lần render đầu {e3}. Lỗi kiểu này không văng exception, không có cảnh báo nào nữa vì lint đã tắt, nên rất khó tìm {e1}.

**`useMemo` cho `options`.** Cách này làm repro hết nối lại {e3}. Nhưng React nói chỉ nên dựa vào `useMemo` như một tối ưu hiệu năng, code không chạy đúng khi thiếu nó thì phải sửa gốc trước {e6}. React cũng có thể bỏ cache của `useMemo`, ví dụ ở development khi bạn sửa file của component {e6}. Nếu cache bị bỏ sau khi đã mount thì `options` thành object mới và effect phụ thuộc nó sẽ nối lại ngoài ý muốn {e2}. Tạo object trong effect gọn hơn và không phụ thuộc vào cache. Việc `useMemo` là phản xạ hay gặp là nhận định kinh nghiệm {e9}.

**Dùng `useEffectEvent` để né dependency.** Tài liệu nói rõ không dùng `useEffectEvent` để tránh khai báo dependency, vì nó giấu lỗi {e4}. `roomId` phải làm effect chạy lại, nên nó ở lại trong deps. Cũng đừng đưa hàm từ `useEffectEvent` vào deps: hàm này cố ý không giữ danh tính giữa các lần render để lộ lỗi, effect sẽ chạy lại sau mỗi render {e4}. Repro có đúng biến thể này: 3 lần re-render thành 4 kết nối {e3}.
## Đánh đổi
- **Tạo object trong effect** là cách rẻ nhất, nhưng chỉ dùng được khi effect tự dựng object từ các giá trị nguyên thủy {e2}. Nếu thư viện kết nối cần một object phức tạp do nơi khác cấu hình, bạn phải đưa phần cấu hình tĩnh ra ngoài component hoặc tách từng trường nguyên thủy {e1}.
- **Tách giá trị nguyên thủy từ props** làm code lặp lại: đọc từng giá trị ra ngoài effect rồi dựng lại object cùng giá trị bên trong effect, nên deps dài hơn khi object có nhiều trường {e1}. Nếu bỏ sót một trường mà effect có dùng, React không chạy lại effect khi trường đó đổi {e5}. Đổi lại, effect chỉ chạy lại khi thứ thật sự ảnh hưởng tới kết nối đổi {e3}.
- **`useEffectEvent`** chỉ gọi được bên trong effect hoặc Effect Event khác của cùng component, không gọi trong lúc render và không truyền sang component hay hook khác {e4}. "Bên trong effect" không có nghĩa là phải gọi đồng bộ trong thân effect: gọi từ listener mà effect đăng ký, như `conn.on('message', (msg) => onMessage(msg))` trong code mẫu, là hợp lệ, và tài liệu có hẳn ví dụ listener đặt trong effect đọc giá trị mới nhất qua Effect Event {e4}. Nó cũng là ranh giới thiết kế: giá trị nào nên làm effect chạy lại thì phải giữ trong deps, dùng sai chỗ thì sẽ mất log hoặc kết nối không theo kịp {e4}.
- **Khi nào nên chấp nhận nối lại.** Nếu một trường trong `options` thật sự đổi cấu hình kết nối, như `roomId` hay token xác thực, thì nối lại là đúng hành vi và nó phải nằm trong deps {e4}. Cái giá là phải thiết kế phía server và client chịu được việc nối lại (gửi lại tin bị lỡ, giới hạn tần suất), nhận định này chưa được kiểm bằng repro {e11}.
## Câu đào sâu
- **Dự án đã bật React Compiler, nó tự memo `options` thì còn cần chuyển object vào trong effect không?** Vẫn nên. Gặp code có thể vi phạm Rules of React, Compiler bỏ qua không tối ưu thay vì liều đổi hành vi, nên không có gì bảo đảm `options` được memo {e12}. Tài liệu Compiler còn cảnh báo code dựa vào memoization để chạy đúng, như effect cần object giữ nguyên tham chiếu qua các lần render, có thể hỏng vì Compiler có thể memo khác cách bạn làm tay, dẫn tới effect chạy thừa {e12}. Đó cũng là lý do không dựa vào `useMemo` {e6}. Tạo object trong effect thì deps chỉ là chuỗi `roomId`, đúng dù có Compiler hay không {e2}.
- **Nếu bọc `ChatRoom` bằng `memo` thì có hết nối lại không?** Không, khi lần re-render đến từ chính state `draft` của `ChatRoom` (gõ phím), `options` vẫn được tạo lại trong lần render đó; repro gây re-render bằng chính state `draft` (không qua cha) và vẫn thấy 4 kết nối sau 3 ký tự {e3}.
- **Callback `onReceiveMessage` từ cha mới ở mỗi render thì sao?** Đó là dependency kiểu hàm, gây nối lại y như object {e1}. Nếu nó chỉ cần đọc mới nhất thì bọc trong `useEffectEvent` bên trong `ChatRoom` rồi gọi từ effect, deps không cần chứa nó {e1}.
- **Dự án còn ở React 18, chưa có `useEffectEvent`: giữ `isMuted` trong ref được không, và khác `useEffectEvent` ở đâu?** Được. Tạo `const isMutedRef = useRef(isMuted)`, gán `isMutedRef.current = isMuted` trong một effect không có mảng deps (chạy sau mỗi lần commit {e2}), rồi handler trong effect kết nối đọc `isMutedRef.current`. Đọc và ghi ref trong effect hay event handler là hợp lệ {e14}. Đổi ref không gây re-render {e14}. Ref object giữ nguyên danh tính qua các lần render nên tự nó không làm effect chạy lại {e13}. Repro có biến thể này: bật mute không nối lại, tin tới sau đó không phát âm thanh, tổng 2 kết nối {e3}. Chỗ giống: cả hai tách phần chỉ cần đọc giá trị mới nhất ra khỏi deps. Cái giá của ref: không được đọc hay ghi `ref.current` trong lúc render {e14}, bạn tự lo gán ref, và linter không biết ref đang mang giá trị nào nên không nhắc khi bạn quên gán; đây là nhận định kinh nghiệm {e15}. Với `useEffectEvent`, React tự đưa giá trị mới nhất của lần render vào hàm {e4}, và hàm cố ý đổi danh tính mỗi lần render như một kiểm tra lúc chạy, nên lỡ đưa nó vào deps thì effect chạy lại sau mỗi render và lỗi lộ ra ngay {e4}. Lên React 19.2 thì nên chuyển ref sang `useEffectEvent` {e10}.
- **Đổi phòng nhanh, một tin của phòng `general` tới sau khi cleanup đã chạy: handler có đẩy tin đó vào UI phòng `travel` không?** Có thể, nếu thư viện kết nối vẫn gọi listener cho tin đang trên đường sau khi bạn gọi `disconnect()`; điều này tùy thư viện và là nhận định chưa kiểm trên thư viện thật {e11}. Effect đăng ký thứ gì thì cleanup phải hủy đăng ký thứ đó {e13}. Nên cleanup không chỉ gọi `disconnect()` mà còn gỡ listener (`conn.off`) hoặc đặt cờ `ignore = true` để handler bỏ qua tin, đúng mẫu cờ `ignore` mà tài liệu `useEffect` dùng để tránh race condition khi phản hồi về sai thứ tự {e2}. Repro mô phỏng tin `general` tới kết nối cũ sau khi đã đổi sang `travel`: cleanup chỉ `disconnect()` thì UI phòng `travel` hiện cả tin `general:cu`, có cờ `ignore` thì tin đó bị bỏ {e3}. Ở development, Strict Mode mount lại component một lần sau mount, giúp lộ sớm những effect thiếu cleanup và lỗi race condition kiểu này {e13}.
## Trả lời mẫu 60 giây
Effect nối lại sau mỗi lần gõ phím vì options là object tạo lại ở mỗi lần render, React so dependency bằng Object.is nên luôn thấy khác {e2}. Tôi đo bằng cách lọc WS trong Network panel và đếm số lần connect trong effect {e7}. Tắt lint với mảng rỗng hết nối lại nhưng sinh stale closure: đổi phòng xong mà kết nối vẫn ở phòng cũ, và handler đọc isMuted cũ {e3}. Cách đúng là chứng minh giá trị không phải dependency: tạo object bên trong effect và để deps là roomId, nếu object đến từ props thì tách giá trị nguyên thủy, còn logic chỉ cần đọc giá trị mới nhất thì bọc bằng useEffectEvent {e1} {e4}. Tôi không dựa vào useMemo, vì React coi nó chỉ là tối ưu {e6}. Sửa xong, gõ phím không còn kết nối mới, và CI báo đỏ khi có lỗi exhaustive-deps {e1}.
:::

:::en
# A WebSocket effect reconnects on every keystroke because a dependency is an object: why you must not disable exhaustive-deps
## Scenario
Suppose a chat screen has a `ChatRoom` component that opens a WebSocket in `useEffect`. The current code creates `const options = { serverUrl, roomId }` directly in the component body and then writes `useEffect(() => { const conn = createConnection(options); conn.connect(); return () => conn.disconnect(); }, [options])`. The message handler inside the effect reads `isMuted` to decide whether to play a sound.

The problem statement adds: server logs show each chat session opens about 120 WebSocket connections in 10 minutes on average, and users report occasionally losing messages while typing {e8}. In code review, a teammate proposes changing the dependencies to `[]` and adding `// eslint-disable-next-line react-hooks/exhaustive-deps` so that "the effect only runs on mount".
## Question
Why does the effect reconnect on every keystroke, why is disabling the lint wrong, and what are the correct ways to remove a dependency?
## Diagram
Every re-render creates a new `options` object, React compares with `Object.is`, sees a difference, and runs the cleanup then the setup again {e2}:

```mermaid
flowchart LR
  T["Keystroke: setDraft"] --> R["ChatRoom re-renders"]
  R --> O["new options = { serverUrl, roomId }"]
  O --> C{"Object.is(old options, new options)?"}
  C -->|"false"| D["Cleanup: disconnect()"]
  D --> S["Setup: connect() again"]
  C -->|"true"| K["Keep the connection"]
```

Pick how to remove a dependency by whether that value should make the effect run again:

```mermaid
flowchart TD
  Q{"Should the effect re-run when this value changes?"} -->|Yes| P{"Is the value an object or a function?"}
  P -->|"Created in the component"| M["Create the object inside the effect, depend on primitives"]
  P -->|"Received from props"| X["Extract primitive values outside the effect"]
  Q -->|"No, it only needs the latest value"| E["Wrap that logic in useEffectEvent"]
  Q -->|"Want a quick way around it"| L["Disable the lint: wrong, causes stale closures"]
```
## How to approach it
**1. Measure.** Open the Network panel in Chrome DevTools, filter by the WS type to see only WebSocket connections, then type a few characters in the message box {e7}. Each reconnect is a new WS row in the table, and the Messages tab of each connection also lists the close frame (Connection Close Frame) {e7}. To get a number instead of a feeling, put `console.count('connect')` in the setup and `console.count('disconnect')` in the cleanup, or send the connection count per session to your monitoring tool {e11}. The accompanying repro does exactly this count with real React 19: typing 3 characters already produces 4 connections, and the whole scenario (typing, muting, switching rooms) creates 6 connections instead of 2 {e3}.

**2. Narrow it down.** Find which dependency changes on every render: the `useEffect` reference suggests temporarily logging the dependency array to the console right after the effect, right-clicking the arrays from two renders, choosing "Store as a global variable", then comparing `Object.is(temp1[0], temp2[0])` for each element {e2}. The repro does exactly this comparison: for `options` created in the component body, `Object.is` gives `false` on all 3 keystrokes, while for `roomId` it gives `true` all 3 times {e3}. React compares each dependency with its previous value using `Object.is` {e2}. The `options` object is created from scratch on every render, so React sees a different object and re-synchronizes the effect even though the contents are identical {e1}. Two `'music'` strings give `true` with `Object.is`, while two objects with the same contents give `false` {e1}. The `useEffect` reference describes exactly this symptom: the effect reconnects after every commit because the `options` object is different for every render {e2}. Losing messages while typing fits the hypothesis: each reconnect has a window with no open connection, but this is an inference that needs to be matched against server logs by timestamp {e11}.

**3. Fix it, in order of preference.** The goal is to prove the value is not a dependency, not to hide it from the linter {e1}.

- **Create the object inside the effect.** Move `const options = { serverUrl, roomId }` into the effect, leaving only `[roomId]` as the dependencies, because the effect now depends only on the `roomId` string {e2}. This example treats `serverUrl` as a constant outside the component; if it is a prop or a variable declared in the component, it is a [[Reactive value]] and must be in the dependencies {e2}. An object created inside the effect is not a [[Reactive value]] so it does not need to be a dependency {e1}. Repro: typing and muting do not reconnect, switching rooms connects to the new room, exactly 2 connections in total {e3}.
- **If the object comes from props, extract primitive values.** If the parent passes `options={{ serverUrl, roomId }}`, that object is new on every parent render and the effect reconnects every time the parent re-renders {e1}. Read `const { serverUrl, roomId } = options` outside the effect and depend on those two values {e1}. The repro has the parent re-render 3 times with a new object, and the child still keeps 1 connection {e3}.
- **Logic that only needs the latest value goes into an [[Effect Event]].** `isMuted` should not reconnect the chat room. Wrap the handler in `useEffectEvent`: it always sees the latest props and state without re-synchronizing the effect, so it stays out of the dependencies {e4}. Repro: muting does not reconnect and a message arriving afterwards plays no sound {e3}. `useEffectEvent` is available since React 19.2, and you need `eslint-plugin-react-hooks@latest` so the linter does not ask you to add it to the dependencies {e10}.

```js
function ChatRoom({ roomId, isMuted }) {
  const onMessage = useEffectEvent((msg) => {
    if (!isMuted) playSound(msg); // reads the latest isMuted, does not reconnect
  });
  useEffect(() => {
    const options = { serverUrl, roomId }; // created inside the effect: no longer a dependency
    const conn = createConnection(options);
    conn.on('message', (msg) => onMessage(msg));
    conn.connect();
    return () => conn.disconnect();
  }, [roomId]); // serverUrl is a constant outside the component
}
```

**4. Verify.** Repeat the measurement from step 1: typing no longer adds WS rows, and switching rooms produces exactly one disconnect and one connect {e3}. In development with [[Strict Mode]], on mount you will see connect, disconnect, connect, because React runs one extra setup and cleanup cycle before the first real setup to check that the [[Cleanup]] mirrors the setup {e2}. That is correct behaviour in development, not a leftover bug {e13}. After deploying, watch connections per session in the server logs: the number should drop to about the number of times users actually switch rooms {e11}. The lost-message symptom is not something the repro can check: match disconnect timestamps in the server logs against the timestamps of messages reported lost, before and after the fix, to see whether lost messages still fall inside reconnect windows {e11}. Turn on `react-hooks/exhaustive-deps` at error level in CI, because react.dev recommends treating the dependency lint error as a compilation error {e1}.
## Trap: the obvious fix that is wrong
**Disabling the lint and using `[]`.** react.dev has a dedicated pitfall about Effects in existing codebases that suppress the linter with exactly the line `eslint-ignore-next-line react-hooks/exhaustive-deps`, and calls it "lying" to React about the values the effect depends on {e1}. When a value used in a hook is missing from the dependencies, React does not re-run the effect when that value changes, and the hook uses outdated values: a [[Stale closure]] {e5}. The repro shows both consequences at once: the connection count does drop to 1, but when the UI has moved to room `travel` the connection is still stuck on `general`, and after muting, messages still play a sound because the handler reads `isMuted` from the first render {e3}. Bugs like this throw no exception and produce no warning since the lint is off, so they are very hard to find {e1}.

**`useMemo` for `options`.** This does stop the reconnects in the repro {e3}. But React says you should only rely on `useMemo` as a performance optimization, and if code does not work without it you must fix the underlying problem first {e6}. React may also throw away the `useMemo` cache, for example in development when you edit the file of your component {e6}. If the cache is dropped after mount, `options` becomes a new object and the effect that depends on it reconnects unexpectedly {e2}. Creating the object inside the effect is simpler and does not depend on a cache. That `useMemo` is a common reflex is an experience-based observation {e9}.

**Using `useEffectEvent` to dodge a dependency.** The docs say plainly not to use `useEffectEvent` to avoid specifying dependencies, because it hides bugs {e4}. `roomId` must make the effect re-run, so it stays in the dependencies. Also do not put the function from `useEffectEvent` into the dependencies: it deliberately has no stable identity across renders to expose bugs, and the effect re-runs after every render {e4}. The repro has exactly this variant: 3 re-renders become 4 connections {e3}.
## Trade-offs
- **Creating the object inside the effect** is the cheapest option, but it only works when the effect builds the object itself from primitive values {e2}. If the connection library needs a complex object configured elsewhere, you have to move the static configuration outside the component or extract each primitive field {e1}.
- **Extracting primitives from props** makes the code repetitive: you read each value outside the effect and then rebuild an object with the same values inside it, so the dependency list grows when the object has many fields {e1}. If you miss a field that the effect uses, React does not re-run the effect when that field changes {e5}. In return, the effect only re-runs when something that actually affects the connection changes {e3}.
- **`useEffectEvent`** can only be called inside an effect or another Effect Event of the same component, not during rendering, and it cannot be passed to other components or hooks {e4}. "Inside an effect" does not mean it must be called synchronously in the effect body: calling it from a listener the effect registers, like `conn.on('message', (msg) => onMessage(msg))` in the sample code, is valid, and the docs have a dedicated example of a listener set up in an effect that reads the latest values through an Effect Event {e4}. It is also a design boundary: a value that should make the effect re-run must stay in the dependencies, and using it in the wrong place means missed logs or a connection that falls behind {e4}.
- **When to accept a reconnect.** If a field in `options` really changes the connection configuration, such as `roomId` or an auth token, reconnecting is the correct behaviour and it must be in the dependencies {e4}. The cost is designing the server and client to tolerate reconnects (resending missed messages, rate limiting), an observation not yet checked with a repro {e11}.
## Follow-up questions
- **The project already has React Compiler on, and it memoizes `options` automatically, so do you still need to move the object into the effect?** Yes. When it meets code that might break the Rules of React, the Compiler skips optimization rather than risk changing behaviour, so nothing guarantees `options` gets memoized {e12}. The Compiler docs also warn that code relying on memoization for correctness, such as an effect that needs an object to keep the same reference across renders, can break because the Compiler may memoize differently than your manual approach, leading to effects over-firing {e12}. That is the same reason not to rely on `useMemo` {e6}. Creating the object inside the effect leaves only the `roomId` string as a dependency, which is correct with or without the Compiler {e2}.
- **Does wrapping `ChatRoom` in `memo` stop the reconnects?** No, when the re-render comes from `ChatRoom`'s own `draft` state (typing), `options` is still recreated during that render; the repro triggers re-renders through the `draft` state itself (not through the parent) and still sees 4 connections after 3 characters {e3}.
- **What about an `onReceiveMessage` callback from the parent that is new on every render?** It is a function dependency and causes reconnects just like an object {e1}. If it only needs the latest value, wrap it in `useEffectEvent` inside `ChatRoom` and call it from the effect, so the dependencies do not need it {e1}.
- **The project is still on React 18 without `useEffectEvent`: can you keep `isMuted` in a ref, and how does that differ from `useEffectEvent`?** Yes. Create `const isMutedRef = useRef(isMuted)`, assign `isMutedRef.current = isMuted` in an effect with no dependency array (it runs after every commit {e2}), and have the handler in the connection effect read `isMutedRef.current`. Reading and writing refs in effects or event handlers is allowed {e14}. Changing a ref does not trigger a re-render {e14}. The ref object keeps the same identity across renders, so by itself it never makes the effect re-run {e13}. The repro has this variant: muting does not reconnect, a message arriving afterwards plays no sound, 2 connections in total {e3}. What they share: both take the part that only needs the latest value out of the dependencies. The cost of the ref: you must not read or write `ref.current` during rendering {e14}, you have to keep the ref assigned yourself, and the linter does not know what value the ref carries so it will not warn when you forget to assign it; this is an experience-based observation {e15}. With `useEffectEvent`, React itself passes the latest values from render into the function {e4}, and the function deliberately changes identity on every render as a runtime assertion, so if you accidentally put it in the dependencies the effect re-runs after every render and the bug shows up immediately {e4}. Once on React 19.2, move the ref to `useEffectEvent` {e10}.
- **When switching rooms quickly, a `general` message arrives after the cleanup has run: does the handler push it into the `travel` room UI?** It can, if the connection library still calls the listener for an in-flight message after you call `disconnect()`; this depends on the library and is an observation not checked against a real library {e11}. If your effect subscribes to something, the cleanup must unsubscribe from it {e13}. So the cleanup should not only call `disconnect()` but also remove the listener (`conn.off`) or set an `ignore = true` flag so the handler drops the message, the same `ignore` flag pattern the `useEffect` reference uses to avoid race conditions when responses arrive out of order {e2}. The repro simulates a `general` message reaching the old connection after the switch to `travel`: with a cleanup that only calls `disconnect()` the `travel` room UI also shows `general:cu`, with the `ignore` flag that message is dropped {e3}. In development, Strict Mode remounts the component once after mount, which helps expose effects missing cleanup and race conditions like this early {e13}.
## 60-second model answer
The effect reconnects on every keystroke because options is an object recreated on each render, and React compares dependencies with Object.is, so it always sees a change {e2}. I measure it by filtering WS in the Network panel and counting connects in the effect {e7}. Disabling the lint with an empty array stops the reconnects but creates a stale closure: after a room switch the connection stays on the old room, and the handler reads an old isMuted {e3}. The right fix is to prove the value is not a dependency: create the object inside the effect and depend on roomId, extract primitives if it comes from props, and wrap logic that only needs the latest value in useEffectEvent {e1} {e4}. I don't rely on useMemo, which React treats as an optimization only {e6}. After the fix, typing opens no new connections, and CI fails on exhaustive-deps errors {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/learn/removing-effect-dependencies
  ghi-chu: Trang nói object options được tạo lại từ đầu ở mỗi lần re-render nên React thấy là object khác và đồng bộ lại effect (ví dụ Object.is với hai object cho false, hai chuỗi cho true). Có Pitfall về effect tắt linter bằng eslint-ignore-next-line react-hooks/exhaustive-deps, gọi đó là "lie" to React, Deep Dive "Suppressing the linter leads to very unintuitive bugs that are hard to find and fix", khuyên coi lỗi lint dependency như lỗi biên dịch. Hướng dẫn chuyển object vào trong effect, đọc giá trị nguyên thủy từ object nhận qua props, và dùng Effect Event cho callback như onReceiveMessage.
- id: e2
  loai: nguon
  url: https://react.dev/reference/react/useEffect
  ghi-chu: Tài liệu useEffect nói React so từng dependency với giá trị trước bằng Object.is, effect phụ thuộc object tạo trong lúc render sẽ nối lại sau mỗi commit, khuyên tạo object bên trong effect, dùng cờ ignore đặt thành true trong cleanup để tránh race condition khi phản hồi mạng về sai thứ tự, và khi bật Strict Mode React chạy thêm một vòng setup+cleanup chỉ ở development trước lần setup thật.
- id: e3
  loai: chay
  repro: repro/react-07/
- id: e4
  loai: nguon
  url: https://react.dev/reference/react/useEffectEvent
  ghi-chu: Tài liệu useEffectEvent nói Effect Event luôn thấy props và state mới nhất mà không đồng bộ lại effect nên không nằm trong deps, chỉ gọi được trong effect hoặc Effect Event khác của cùng component, có ví dụ "Using an event listener with latest values" gọi Effect Event từ listener đăng ký trong effect, không dùng để tránh khai báo dependency vì sẽ giấu lỗi, giá trị cần làm effect chạy lại thì giữ trong deps, và hàm trả về cố ý không ổn định danh tính như một runtime assertion.
- id: e5
  loai: nguon
  url: https://react.dev/reference/eslint-plugin-react-hooks/lints/exhaustive-deps
  ghi-chu: Trang luật exhaustive-deps nói khi giá trị dùng trong hook không có trong dependency array, React không chạy lại effect khi giá trị đổi, và điều này gây stale closure, hook dùng giá trị lỗi thời.
- id: e6
  loai: nguon
  url: https://react.dev/reference/react/useMemo
  ghi-chu: Tài liệu useMemo nói chỉ nên dựa vào useMemo như tối ưu hiệu năng, code không chạy được khi thiếu nó thì sửa gốc trước, và React có thể bỏ cache, ví dụ khi component suspend lúc mount lần đầu.
- id: e7
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/network/reference
  ghi-chu: Tài liệu Network panel của Chrome DevTools có bộ lọc loại WS (WebSocket) và mục xem tin nhắn của kết nối WebSocket qua tab Messages, liệt kê cả Connection Close Frame.
- id: e8
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e9
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng useMemo là cách sửa hay gặp, chưa có nguồn thống kê. Việc useMemo chỉ là tối ưu thì có nguồn ở e6.
- id: e10
  loai: nguon
  url: https://react.dev/blog/2025/10/01/react-19-2
  ghi-chu: Bài thông báo React 19.2 giới thiệu useEffectEvent và nói cần nâng eslint-plugin-react-hooks@latest để linter không cố thêm Effect Event vào dependency.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách đo và vận hành kết nối WebSocket ở production (đếm kết nối mỗi phiên, khoảng trống khi nối lại, đối chiếu thời điểm tin bị mất với log server, gửi lại tin bị lỡ). Repro chỉ đếm kết nối trên server giả, không đo mất tin hay tải server thật.
- id: e12
  loai: nguon
  url: https://react.dev/learn/react-compiler/debugging
  ghi-chu: Trang gỡ lỗi React Compiler nói khi gặp code có thể vi phạm Rules of React, Compiler bỏ qua tối ưu thay vì liều đổi hành vi, và cảnh báo code dựa vào memoization để chạy đúng (ví dụ effect phụ thuộc object hay mảng giữ nguyên tham chiếu qua các lần render) có thể hỏng vì Compiler có thể memo khác cách làm tay, dẫn tới effect chạy thừa.
- id: e13
  loai: nguon
  url: https://react.dev/learn/synchronizing-with-effects
  ghi-chu: Trang nói nếu effect đăng ký (subscribe) thứ gì thì cleanup phải hủy đăng ký, ref object có danh tính ổn định (React luôn trả cùng object từ cùng lời gọi useRef) nên tự nó không làm effect chạy lại, và Strict Mode mount lại mỗi component một lần sau mount ở development, giúp tìm effect cần cleanup và lộ sớm lỗi race condition.
- id: e14
  loai: nguon
  url: https://react.dev/reference/react/useRef
  ghi-chu: Tài liệu useRef nói đổi ref không gây re-render, không đọc hay ghi ref.current trong lúc render (trừ khởi tạo), và có thể đọc hay ghi ref trong event handler hoặc effect.
- id: e15
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về mẫu ref giữ giá trị mới nhất (phải tự gán ref, linter không kiểm ref đang mang giá trị nào). Repro chỉ kiểm mẫu này chạy đúng ở kịch bản bật mute, không kiểm hành vi của linter.
:::
