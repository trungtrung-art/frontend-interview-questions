---
id: react-08
mang: react
tang: sau
tags: [react, use-effect-event, use-effect, dependencies, stale-closure]
lien-quan: [react-06, react-07]
cap-nhat: 2026-12-04
---

:::vi
# Đổi theme làm phòng chat ngắt kết nối: tách phần phản ứng khỏi phần chỉ đọc bằng useEffectEvent
## Tình huống
Giả sử component `ChatRoom` nhận `roomId` và `theme`, có một effect gọi `createConnection(roomId)`, và khi sự kiện `connected` tới thì gửi log analytics kèm `theme` hiện tại. Vì effect đọc `theme`, lint `exhaustive-deps` bắt thêm `theme` vào dependency. Từ đó mỗi lần người dùng bấm đổi sáng/tối, phòng chat ngắt và kết nối lại.

Đề bài cho thêm: mỗi lần kết nối lại mất khoảng 800 ms, trong khoảng đó ô nhập bị khóa, và dashboard thấy số kết nối mới mỗi phút tăng khoảng 30% sau khi ra mắt nút đổi theme {e6}. Một đồng nghiệp đề xuất thêm dòng `eslint-disable-next-line` để chỉ còn `[roomId]`.
## Câu hỏi
Vì sao đổi theme lại làm kết nối lại, sửa thế nào để đổi phòng vẫn kết nối lại nhưng đổi theme thì không, và `useEffectEvent` có giới hạn gì?
## Sơ đồ
Effect gộp hai loại logic: phần phản ứng theo `roomId` và phần chỉ cần đọc `theme` mới nhất. Tách phần sau ra Effect Event.

```mermaid
flowchart LR
  R["roomId đổi"] --> E["Effect: connect/disconnect"]
  T["theme đổi"] -.->|"không chạy lại effect"| E
  E -->|"sự kiện connected"| V["Effect Event: onConnected"]
  T -->|"đọc giá trị mới nhất khi được gọi"| V
  V --> A["Log analytics kèm theme"]
```

Chọn cách sửa theo câu hỏi: giá trị này có nên làm effect chạy lại không?

```mermaid
flowchart TD
  Q{"Giá trị đổi thì phải đồng bộ lại?"} -->|Có| D["Giữ trong dependency"]
  Q -->|Không, chỉ cần đọc mới nhất| EE["Đọc trong useEffectEvent"]
  EE --> C1["Chỉ gọi từ effect"]
  EE --> C2["Không đưa vào dependency"]
  EE --> C3["Không gọi trong render, không truyền cho component khác"]
```
## Cách xử lý
**1. Đo.** Đặt log hoặc counter ở `connect()` và `disconnect()`, rồi đổi theme vài lần và đếm. Trong Network panel lọc WS để thấy mỗi lần đổi theme là một kết nối mới {e8}. Repro đi kèm làm đúng phép đếm này với React 19 thật: đổi theme 3 lần sau khi đã kết nối thì bản khai `[roomId, theme]` có 4 lần connect {e5}.

**2. Khoanh vùng.** `theme` là một [[Reactive value]], và mọi reactive value mà effect đọc đều phải khai làm dependency {e2}. React mô tả đúng triệu chứng này: vì `theme` cũng là dependency nên chat kết nối lại mỗi lần chuyển giữa theme sáng và tối {e2}. Câu hỏi thật sự là: log analytics có phải là phần cần đồng bộ lại không? Không. Nó là một "sự kiện" xảy ra khi kết nối xong, chỉ cần đọc `theme` lúc đó.

**3. Sửa bằng [[Effect Event]].** Bọc phần đọc `theme` trong `useEffectEvent`, gọi nó từ callback `connected`, và dependency chỉ còn `[roomId]`. Effect Event luôn "thấy" giá trị mới nhất của render mà không làm effect đồng bộ lại, nên nó không nằm trong dependency {e1}. `useEffectEvent` có từ React 19.2, và cần nâng `eslint-plugin-react-hooks` lên bản mới để lint không đòi thêm nó vào dependency {e3}.

```js
const onConnected = useEffectEvent(() => {
  logAnalytics('connected', { roomId, theme }); // luôn đọc theme mới nhất
});

useEffect(() => {
  const connection = createConnection(roomId);
  connection.on('connected', () => onConnected());
  connection.connect();
  return () => connection.disconnect();
}, [roomId]); // theme và onConnected không nằm ở đây
```

**4. Kiểm lại.** Đếm lại như bước 1: đổi theme 3 lần thì chỉ còn 1 lần connect, đổi phòng `general` sang `travel` thì vẫn kết nối lại, và log cuối thuộc phòng `travel` {e5}. Kiểm thêm trường hợp khó: đổi theme trong lúc đang kết nối rồi `connected` mới tới, analytics phải nhận `dark` chứ không phải `light` {e5}. Sau khi deploy, theo dõi lại chỉ số kết nối mới mỗi phút trên dashboard: nó phải về mức trước khi có nút đổi theme.
## Bẫy: cách sửa hiển nhiên mà sai
**Tắt lint, chỉ để `[roomId]`.** Kiểu tắt lint này có thật trong codebase, chính react.dev nói bạn có thể gặp nó và khuyên không bao giờ tắt lint {e2}. Nó hết kết nối lại, nhưng callback `connected` là một [[Stale closure]] giữ `theme` của lần render đã kết nối. Repro cho thấy đổi theme từ `light` sang `dark` trong lúc đang kết nối thì analytics vẫn nhận `light` {e5}. React nói nếu không bao giờ tắt lint thì sẽ không gặp lỗi giá trị cũ {e2}. Tệ hơn, lint im lặng mãi, lần sau có ai đọc thêm một prop phản ứng trong effect thì không còn cảnh báo.

**Bọc bằng `useCallback` rồi đưa vào dependency.** Hàm `useCallback` phụ thuộc `theme` nên đổi identity mỗi khi `theme` đổi, effect vẫn chạy lại. Repro cho ra đúng 4 lần connect như bản không sửa {e5}. Việc đây là cách sửa hay gặp là nhận định kinh nghiệm {e7}.

**Dùng `useEffectEvent` để giấu mọi dependency.** React cảnh báo đúng lỗi này: đừng dùng `useEffectEvent` để né khai dependency, ví dụ đọc `pageUrl` trong Effect Event với `[]` thì bỏ lỡ log; giá trị nào phải làm effect chạy lại thì giữ trong dependency {e1}. Nếu bạn chuyển cả `roomId` vào Effect Event, đổi phòng sẽ không kết nối lại nữa.
## Đánh đổi
- **Khi nào không dùng Effect Event.** Chỉ tách Effect Event khi bạn thật sự muốn một phần code không phản ứng {e2}. React 19.2 nói không cần bọc mọi thứ bằng `useEffectEvent` hay dùng nó chỉ để tắt lint, vì có thể sinh bug {e3}. Nếu đổi theme thật sự cần gửi lại gì đó lên server, đó là phần phản ứng và phải ở dependency.
- **Giới hạn phải chấp nhận.** Effect Event chỉ gọi được từ effect hoặc Effect Event khác, không được gọi trong render hay truyền cho component hoặc Hook khác {e1}. Gọi trong render thì React ném lỗi "A function wrapped in useEffectEvent can't be called during rendering." {e5}. Identity của nó cố ý đổi mỗi lần render {e1}. Repro cho thấy đưa nó vào dependency thì mỗi lần render lại kết nối lại, kể cả khi props không đổi {e5}.
- **Dự án chưa lên React 19.2.** Cách thay thế quen thuộc là lưu giá trị mới nhất vào ref. Cái giá là phải cập nhật ref trong effect, vì React cấm đọc hay ghi `ref.current` trong lúc render, trừ khởi tạo {e4}. Lint cũng không biết ref đó là "event" nên không bảo vệ bạn như với Effect Event.
- **Đôi khi sửa thiết kế tốt hơn.** Nếu analytics không cần gắn với lúc kết nối, gửi nó từ event handler của nút đổi theme là đủ, vì logic trong event handler không phản ứng {e2}.
## Câu đào sâu
- **Effect Event đọc giá trị "mới nhất" là mới nhất lúc nào?** Là giá trị đã commit mới nhất tại thời điểm gọi, không phải lúc effect chạy {e1}. Repro cho thấy đổi theme trước khi `connected` tới thì Effect Event đọc được `dark` {e5}.
- **Với logic bất đồng bộ, nên đọc `roomId` bên trong Effect Event hay truyền vào làm tham số?** Truyền vào. React giải thích giá trị đọc bên trong là giá trị mới nhất (có thể đã đổi), còn tham số là giá trị đã khiến effect chạy {e2}. Repro: timer của phòng `general` chạy sau khi đã sang `travel` thì tham số là `general`, đọc bên trong là `travel` {e5}.
- **Vì sao Effect Event không có identity ổn định như hàm `set` của `useState`?** React nói đó là thiết kế có chủ ý: vì chỉ gọi cục bộ và không được đưa vào dependency, identity ổn định không có ích mà còn che bug {e1}. Repro xác nhận identity khác nhau giữa hai lần render {e5}.
- **Chỗ nào bắt các giới hạn này?** `eslint-plugin-react-hooks` bắt việc gọi sai chỗ và việc đưa vào dependency {e1}. Riêng gọi trong render thì React còn ném lỗi lúc chạy {e5}.
- **Effect Event khác event handler ở đâu?** Logic bên trong đều không phản ứng, nhưng event handler chạy khi người dùng tương tác, còn Effect Event do bạn gọi từ effect {e2}.
## Trả lời mẫu 60 giây
Theme là một reactive value nên lint bắt khai nó làm dependency, và vì vậy đổi theme làm effect kết nối lại {e2}. Tôi đo bằng cách đếm connect và disconnect khi đổi theme vài lần. Câu hỏi là log analytics có cần đồng bộ lại không. Không, nó là một sự kiện lúc kết nối xong. Nên tôi bọc phần đọc theme trong useEffectEvent, gọi nó từ callback connected, và dependency chỉ còn roomId {e1}. Effect Event luôn đọc giá trị mới nhất mà không làm effect chạy lại {e1}. Bẫy là tắt lint: hết kết nối lại nhưng analytics gửi theme cũ {e5}. Đánh đổi là Effect Event chỉ gọi từ effect, không vào dependency, không gọi trong render, và không được dùng để giấu dependency thật như roomId {e1}. Kiểm lại thì đổi theme không kết nối lại, đổi phòng vẫn kết nối lại {e5}.
:::

:::en
# Switching theme disconnects the chat room: separating reactive logic from read-only logic with useEffectEvent
## Scenario
Suppose a `ChatRoom` component receives `roomId` and `theme`, has an effect that calls `createConnection(roomId)`, and when the `connected` event arrives it sends an analytics log with the current `theme`. Because the effect reads `theme`, the `exhaustive-deps` lint forces `theme` into the dependencies. From then on, every time the user toggles light/dark, the chat room disconnects and reconnects.

The problem statement adds: each reconnect takes about 800 ms, the input is locked during that time, and the dashboard shows new connections per minute rising by about 30% after the theme toggle shipped {e6}. A teammate proposes adding an `eslint-disable-next-line` comment to leave only `[roomId]`.
## Question
Why does switching theme reconnect, how do you fix it so changing room still reconnects but changing theme does not, and what are the limits of `useEffectEvent`?
## Diagram
The effect mixes two kinds of logic: the reactive part driven by `roomId` and the part that only needs to read the latest `theme`. Move the latter into an Effect Event.

```mermaid
flowchart LR
  R["roomId changes"] --> E["Effect: connect/disconnect"]
  T["theme changes"] -.->|"does not re-run the effect"| E
  E -->|"connected event"| V["Effect Event: onConnected"]
  T -->|"latest value read when called"| V
  V --> A["Analytics log with theme"]
```

Pick the fix by asking: should a change to this value make the effect re-run?

```mermaid
flowchart TD
  Q{"Must a change re-synchronize?"} -->|Yes| D["Keep it in the dependencies"]
  Q -->|No, only the latest value is needed| EE["Read it in useEffectEvent"]
  EE --> C1["Call only from Effects"]
  EE --> C2["Never put it in dependencies"]
  EE --> C3["Never call during render or pass to other components"]
```
## How to approach it
**1. Measure.** Put a log or counter in `connect()` and `disconnect()`, then switch theme a few times and count. In the Network panel, filter by WS to see that each theme switch opens a new connection {e8}. The accompanying repro does exactly this count with real React 19: switching theme 3 times after connecting gives 4 connects for the `[roomId, theme]` version {e5}.

**2. Narrow it down.** `theme` is a [[Reactive value]], and every reactive value an effect reads must be declared as a dependency {e2}. React describes this exact symptom: because `theme` is also a dependency, the chat reconnects every time you switch between the dark and the light theme {e2}. The real question is: is the analytics log something that needs to re-synchronize? No. It is an "event" that happens when the connection is established, and it only needs to read `theme` at that moment.

**3. Fix it with an [[Effect Event]].** Wrap the code that reads `theme` in `useEffectEvent`, call it from the `connected` callback, and leave only `[roomId]` as dependencies. An Effect Event always "sees" the latest values from render without re-synchronizing the effect, so it is excluded from the dependencies {e1}. `useEffectEvent` ships in React 19.2, and you need to upgrade `eslint-plugin-react-hooks` to the latest version so the lint does not try to add it as a dependency {e3}.

```js
const onConnected = useEffectEvent(() => {
  logAnalytics('connected', { roomId, theme }); // always reads the latest theme
});

useEffect(() => {
  const connection = createConnection(roomId);
  connection.on('connected', () => onConnected());
  connection.connect();
  return () => connection.disconnect();
}, [roomId]); // theme and onConnected are not here
```

**4. Verify.** Count again as in step 1: switching theme 3 times now gives only 1 connect, switching room from `general` to `travel` still reconnects, and the last log belongs to room `travel` {e5}. Also check the hard case: switch theme while connecting and only then let `connected` arrive, analytics must receive `dark`, not `light` {e5}. After deploying, watch the new-connections-per-minute metric on the dashboard again: it must return to the level before the theme toggle shipped.
## Trap: the obvious fix that is wrong
**Disabling the lint and leaving only `[roomId]`.** This kind of suppression is real in codebases, react.dev itself says you may see it and recommends never suppressing the linter {e2}. It stops the reconnects, but the `connected` callback is a [[Stale closure]] holding the `theme` of the render that connected. The repro shows that switching theme from `light` to `dark` while connecting still sends `light` to analytics {e5}. React says that if you never suppress the linter, you will never see stale-value problems {e2}. Worse, the lint stays silent forever, so the next time someone reads another reactive prop in the effect there is no warning.

**Wrapping it in `useCallback` and putting it in the dependencies.** The `useCallback` function depends on `theme`, so its identity changes whenever `theme` changes and the effect still re-runs. The repro gives exactly 4 connects, the same as the unfixed version {e5}. That this is a common fix is an experience-based observation {e7}.

**Using `useEffectEvent` to hide every dependency.** React warns about exactly this: do not use `useEffectEvent` to avoid declaring dependencies, for example reading `pageUrl` inside an Effect Event with `[]` means you miss logs; if a value should make the effect re-run, keep it as a dependency {e1}. If you move `roomId` into the Effect Event too, changing room no longer reconnects.
## Trade-offs
- **When not to use an Effect Event.** Only extract an Effect Event when you genuinely want part of the code to be non-reactive {e2}. React 19.2 says you do not need to wrap everything in `useEffectEvent` or use it just to silence the lint, because that can lead to bugs {e3}. If a theme switch really must send something to the server again, that is reactive logic and belongs in the dependencies.
- **Limits you have to accept.** An Effect Event can only be called from Effects or other Effect Events, never during render or passed to other components or Hooks {e1}. Calling it during render makes React throw "A function wrapped in useEffectEvent can't be called during rendering." {e5}. Its identity intentionally changes on every render {e1}. The repro shows that putting it in the dependencies reconnects on every render, even when props do not change {e5}.
- **Projects not yet on React 19.2.** The familiar substitute is storing the latest value in a ref. The cost is that the ref must be updated in an effect, because React forbids reading or writing `ref.current` during render except for initialization {e4}. The lint also does not know that ref is an "event", so it does not protect you the way it does with an Effect Event.
- **Sometimes a design change is better.** If the analytics does not need to be tied to the moment of connecting, sending it from the theme button's event handler is enough, because logic inside event handlers is not reactive {e2}.
## Follow-up questions
- **The Effect Event reads the "latest" value, latest as of when?** The latest committed value at the time of the call, not when the effect ran {e1}. The repro shows that switching theme before `connected` arrives lets the Effect Event read `dark` {e5}.
- **With async logic, should you read `roomId` inside the Effect Event or pass it as an argument?** Pass it. React explains that a value read inside is the latest one (which may have changed), while the argument is the value that caused the effect to run {e2}. Repro: the `general` room's timer runs after switching to `travel`, the argument is `general` and the value read inside is `travel` {e5}.
- **Why does an Effect Event not have a stable identity like the `set` function from `useState`?** React says it is a deliberate design: since it is only called locally and never put in dependencies, a stable identity would serve no purpose and would mask bugs {e1}. The repro confirms the identity differs between two renders {e5}.
- **What enforces these limits?** `eslint-plugin-react-hooks` catches calls from the wrong place and putting it in dependencies {e1}. Calling it during render also makes React throw at runtime {e5}.
- **How does an Effect Event differ from an event handler?** The logic inside both is non-reactive, but event handlers run in response to user interactions while Effect Events are triggered by you from Effects {e2}.
## 60-second model answer
Theme is a reactive value, so the lint forces it into the dependencies, and that is why switching theme reconnects the effect {e2}. I measure by counting connects and disconnects while switching theme a few times. The question is whether the analytics log needs to re-synchronize. It does not, it is an event at connection time. So I wrap the code reading theme in useEffectEvent, call it from the connected callback, and keep only roomId as a dependency {e1}. An Effect Event always reads the latest values without re-running the effect {e1}. The trap is disabling the lint: no reconnects, but analytics sends a stale theme {e5}. The trade-off is that an Effect Event is only called from Effects, never in dependencies, never during render, and must not hide a real dependency like roomId {e1}. To verify, theme switches no longer reconnect while room changes still do {e5}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useEffectEvent
  ghi-chu: Tài liệu useEffectEvent. Viết rằng Effect Event luôn thấy giá trị mới nhất của render mà không đồng bộ lại effect nên không nằm trong dependency, callback đọc giá trị đã commit mới nhất tại thời điểm gọi, chỉ gọi từ effect hoặc Effect Event khác, không gọi trong render hay truyền cho component hoặc Hook khác (eslint-plugin-react-hooks bắt lỗi này), identity cố ý đổi mỗi lần render, và cảnh báo không dùng useEffectEvent để né khai dependency (ví dụ thiếu pageUrl thì bỏ lỡ log).
- id: e2
  loai: nguon
  url: https://react.dev/learn/separating-events-from-effects
  ghi-chu: Trang Separating Events from Effects. Ví dụ ChatRoom với theme kết nối lại mỗi lần đổi theme sáng/tối, mọi reactive value effect đọc phải là dependency, khuyên không bao giờ tắt lint và nói không tắt lint thì không gặp lỗi giá trị cũ, chỉ tách Effect Event khi muốn một phần code không phản ứng, logic trong event handler không phản ứng, và với logic bất đồng bộ thì tham số giữ giá trị đã khiến effect chạy còn giá trị đọc bên trong là mới nhất.
- id: e3
  loai: nguon
  url: https://react.dev/blog/2025/10/01/react-19-2
  ghi-chu: Bài React 19.2 công bố useEffectEvent, nói cần nâng eslint-plugin-react-hooks@latest để lint không chèn Effect Event vào dependency, và không cần bọc mọi thứ bằng useEffectEvent hay dùng nó chỉ để tắt lint vì có thể sinh bug.
- id: e4
  loai: nguon
  url: https://react.dev/reference/react/useRef
  ghi-chu: Tài liệu useRef viết không đọc hay ghi ref.current trong lúc render, trừ khởi tạo.
- id: e5
  loai: chay
  repro: repro/react-08/
- id: e6
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e7
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng bọc useCallback là cách sửa hay gặp, chưa có nguồn thống kê. Việc cách sửa này vẫn kết nối lại đã có repro ở e5.
- id: e8
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách đo bằng bộ lọc WS trong Network panel, chưa dẫn tài liệu Chrome DevTools. Phép đếm connect/disconnect đã có repro ở e5.
:::
