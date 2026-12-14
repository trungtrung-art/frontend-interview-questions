---
id: fsd-02
mang: fe-system-design
tang: sau
tags: [chat, websocket, reconnect, idempotency, message-ordering]
lien-quan: [react-07, web-07, web-10, be-01]
cap-nhat: 2026-12-14
---

:::vi
# Thiết kế lớp tin nhắn cho chat realtime: không mất, không trùng, đúng thứ tự khi mạng chập chờn
## Tình huống
Đề bài: một ứng dụng chat nhóm trên web dùng WebSocket. Khi bấm gửi, client gửi tin qua socket; nếu sau 5 giây không thấy phản hồi thì tự gửi lại {e8}. Tin đến được nối vào cuối mảng theo thứ tự nhận, và lịch sử bị lỡ được tải bù qua REST sau khi nối lại.

Bộ phận hỗ trợ báo hai lỗi: thỉnh thoảng một tin hiện hai lần, và sau khi mở lại laptop từ chế độ ngủ thì tin hiện sai thứ tự. Log server cho thấy sau mỗi lần deploy, gần như toàn bộ client nối lại trong cùng một giây {e8}.
## Câu hỏi
Bạn thiết kế lớp tin nhắn phía client thế nào để không mất tin, không trùng tin, đúng thứ tự trong một cuộc trò chuyện, và không làm sập server mỗi lần nối lại?
## Sơ đồ
Vòng đời một tin gửi đi:

```mermaid
stateDiagram-v2
  [*] --> Pending: bấm gửi, sinh clientId, hiện tin tạm
  Pending --> Sent: server ack kèm seq
  Pending --> Failed: hết thời gian hoặc lỗi
  Failed --> Pending: thử lại cùng clientId
  Sent --> Read: người nhận đã xem
  Read --> [*]
```

Mất kết nối giữa lúc gửi, rồi nối lại và nhận bù:

```mermaid
sequenceDiagram
  participant T as Tab
  participant W as WebSocket
  participant S as Server
  T->>W: gửi tin clientId c1
  W--xS: mất kết nối
  W->>W: chờ backoff có jitter rồi nối lại
  W->>S: resume, seq cuối đã thấy là 40
  S-->>W: tin 41 đến 43 bị lỡ
  T->>W: gửi lại c1 cùng clientId
  S-->>W: c1 đã có, trả lại seq 44, không tạo trùng
  W-->>T: thay tin tạm c1 bằng tin seq 44
```
## Cách xử lý
**1. Làm rõ yêu cầu.** Hỏi: chat 1–1 hay nhóm, nhóm lớn tới đâu, có cần trạng thái "đã đọc" không, có cần gửi được lúc mất mạng không, người dùng có mở nhiều tab không. Ba yêu cầu phi chức năng quyết định thiết kế: **không mất**, **không trùng**, **đúng thứ tự trong một cuộc trò chuyện**. Đây là khung rút từ kinh nghiệm phỏng vấn {e9}.

**2. Phương án transport.** Chat hai chiều tần suất cao nên WebSocket là lựa chọn tự nhiên. Phương án khác là SSE để nhận và `POST` để gửi: `EventSource` tự nối lại khi mất kết nối, trình duyệt chờ một khoảng rồi thử lại {e6}. API WebSocket không có cơ chế tự nối lại tương ứng, nên phải tự viết; nhận định này đối chiếu từ việc spec không mô tả retry, chưa có câu nguồn nói thẳng {e9}. Spec WebSockets cũng nói Ping và Pong frame, vốn dùng cho heart-beat và dò trạng thái mạng, hiện không được đưa ra API {e1}. Vì vậy [[Heartbeat]] phải làm ở tầng ứng dụng: tự gửi tin `ping` và coi là mất kết nối nếu quá một khoảng không thấy trả lời {e9}.

**3. Quyết định: mô hình tin nhắn có hai định danh.**
- `clientId` do client sinh lúc bấm gửi, và **giữ nguyên qua mọi lần gửi lại**. Server coi nó là [[Idempotency key]]: gặp lại khóa đã xử lý thì trả lại kết quả cũ thay vì tạo tin mới. Đây cùng ý với cách Stripe dùng idempotency key để thử lại request an toàn mà không thực hiện cùng một thao tác hai lần {e7}. Stripe gợi ý sinh khóa bằng UUID v4 hoặc chuỗi ngẫu nhiên đủ entropy để tránh trùng {e7}.
- `seq` do server gán, tăng dần trong từng cuộc trò chuyện. Client sắp xếp theo `seq`, không theo giờ máy, vì giờ của các thiết bị lệch nhau; thấy `seq` nhảy cóc (nhận 41 rồi 44) thì biết thiếu 42 và 43 để tải bù {e9}.

Tin trùng trong đề bài có nguyên nhân rõ: client gửi lại sau 5 giây nhưng server đã xử lý lần đầu, và server không có cách nhận ra hai lần gửi là một thao tác {e9}. Sai thứ tự cũng vậy: tin bù qua REST và tin mới qua socket được nối theo thứ tự về, không theo `seq` {e9}.

**4. Quyết định: nối lại có [[Backoff]] và [[Jitter]].** Sau mỗi lần deploy, mọi client nối lại cùng lúc. AWS Builders' Library giải thích: nếu mọi lời gọi thất bại cùng lùi tới một thời điểm, chúng lại gây tranh chấp hoặc quá tải khi thử lại {e2}. Jitter thêm một lượng ngẫu nhiên vào thời gian backoff để rải các lần thử lại theo thời gian {e2}. Khi nối lại xong, client gửi `seq` cuối đã thấy để server trả phần bị lỡ, rồi mới gửi lại các tin còn ở trạng thái Pending {e9}.

**5. Quyết định: store theo `seq`.** Store ở client là map theo `seq`, render theo `seq` tăng dần. Tin tạm chưa có `seq` luôn nằm cuối; khi ack về thì thay tin tạm (tìm theo `clientId`) bằng tin thật. Tin bù qua REST và tin qua socket cùng đổ vào map nên thứ tự về không còn quan trọng {e9}.

**6. A11y.** Khung tin nhắn dùng `role="log"`. MDN lấy chính chat log và lịch sử tin nhắn làm ví dụ cho role này {e3}. Phần tử có role `log` mang `aria-live` ngầm định là `polite` {e3}. Log bắt buộc có tên truy cập, dùng `aria-labelledby` nếu có nhãn hiện trên màn hình, không thì `aria-label` {e3}.

**7. Kiểm chứng.** Dùng DevTools chuyển Network sang Offline giữa lúc gửi, bật lại, kiểm không trùng, không mất, đúng thứ tự. Đếm tin trùng theo `clientId` và theo `seq` trong store rồi gửi lên RUM, chỉ số phải về 0. Theo dõi biểu đồ số kết nối mới trên server sau deploy: đỉnh phải được rải ra thay vì dồn vào một giây. Các phép kiểm này là đề xuất, chưa chạy trên hệ thống thật {e9}.
## Bẫy: cách sửa hiển nhiên mà sai
**Khử trùng ở client bằng nội dung tin.** Hai tin "ok" liên tiếp là hai tin thật, lọc theo nội dung sẽ xóa nhầm. Và tin trùng đã nằm trong database server, người dùng khác vẫn thấy. Gốc của lỗi là server không nhận ra lần gửi lại, nên sửa bằng idempotency key ở server {e7}.

**Sinh `clientId` mới cho mỗi lần thử lại.** Khi đó mỗi lần gửi lại là một khóa mới và server không có gì để nhận ra; idempotency key chỉ có ý nghĩa khi các lần thử lại của cùng một thao tác dùng cùng khóa {e7}.

**Nối lại ngay lập tức, hoặc backoff lũy thừa mà không có jitter.** Nối lại ngay thì mọi client đổ vào server vừa khởi động. Backoff không jitter chỉ dời cơn dồn sang mốc sau, vì các client vẫn lùi tới cùng thời điểm {e2}.
## Đánh đổi
- **WebSocket hay SSE cộng `POST`.** SSE có sẵn cơ chế tự nối lại {e6}, đi qua hạ tầng HTTP thông thường dễ hơn; đổi lại gửi tin là một request riêng mỗi lần. Nhận định về hạ tầng là kinh nghiệm {e9}.
- **Không có backpressure.** API WebSocket không có cách áp backpressure: tin đến nhanh hơn ứng dụng xử lý thì hoặc đầy bộ nhớ vì phải đệm, hoặc treo vì CPU 100%, hoặc cả hai {e4}. MDN chỉ tới `WebSocketStream` nếu cần backpressure tự động {e4}. Với chat thường thì chưa cần, nhóm rất sôi động thì nên gộp cập nhật trước khi render {e9}.
- **Kênh ack tốn thêm.** Mỗi tin cần ack và mỗi lần nối lại cần resume theo `seq`, server phải giữ lịch sử đủ lâu để trả bù {e9}.
- **`role="log"` với nhóm sôi động.** Mức `polite` vẫn có thể đọc liên tục; cho người dùng tắt thông báo hoặc chỉ thông báo cuộc trò chuyện đang mở {e9}.
## Câu đào sâu
- **Người dùng mở chat ở năm tab: mỗi tab một WebSocket à?** Có thể bầu một tab giữ kết nối và phát tin cho các tab khác qua `BroadcastChannel`, dùng Web Locks để bầu; đổi lại phải xử lý khi tab đó đóng. Mẫu phối hợp giữa các tab này có ở câu web-07, ở đây là nhận định thiết kế {e9}.
- **Người dùng rời trang rồi bấm Back: có nên giữ WebSocket mở?** web.dev khuyên đóng kết nối ở `pagehide` hoặc `freeze` để trình duyệt cache được trang mà không ảnh hưởng tab khác {e5}. Theo web.dev, Chrome (từ bản 149) và Safari không chặn bfcache vì WebSocket đang mở, nhưng trình duyệt khác thì chặn {e5}. Khi trang được khôi phục, mở lại kết nối và resume theo `seq` {e9}.
- **Server deploy giữa lúc tin đang Pending: tin có mất không?** Không, nếu tin Pending nằm trong hàng đợi gửi và được gửi lại cùng `clientId` sau khi nối lại {e7}. Muốn sống qua cả lần tải lại trang thì lưu hàng đợi vào IndexedDB; đây là nhận định thiết kế {e9}.
- **Laptop ngủ một tiếng rồi mở lại: client nhận ra mất kết nối bằng cách nào?** Không chờ heartbeat kế tiếp; khi tab hiện lại thì kiểm kết nối ngay, nếu chết thì nối lại và tải bù theo `seq` cuối {e9}. Ping/Pong của giao thức không có trong API nên không dựa vào nó được {e1}.
- **"Đang gõ" gửi thế nào cho rẻ?** Không gửi mỗi phím; gửi khi bắt đầu, lặp lại thưa khi còn gõ, phía nhận tự tắt sau một khoảng không thấy cập nhật. Sự kiện này không cần lưu, không cần ack; đây là nhận định thiết kế {e9}.
## Trả lời mẫu 60 giây
Tôi chốt ba yêu cầu: không mất, không trùng, đúng thứ tự trong một cuộc trò chuyện. Mỗi tin có clientId do client sinh và giữ nguyên qua mọi lần gửi lại; server coi nó là idempotency key nên gửi lại không tạo tin thứ hai {e7}. Server gán seq tăng dần, client sắp xếp và phát hiện tin thiếu theo seq chứ không theo giờ máy. Ping và Pong của giao thức không có trong API, nên heartbeat làm ở tầng ứng dụng {e1}. Nối lại dùng backoff lũy thừa có jitter, vì nếu mọi client lùi tới cùng một mốc thì lại cùng làm quá tải server {e2}; nối xong thì resume từ seq cuối. Khung tin dùng role log, mặc định polite và cần tên truy cập {e3}. Đánh đổi là thêm ack, resume và lịch sử phía server. Tôi kiểm bằng cách ngắt mạng giữa lúc gửi và theo dõi số tin trùng về 0.
:::

:::en
# Designing the message layer for realtime chat: no lost, duplicated or out-of-order messages on a flaky network
## Scenario
The setup: a web group chat app uses a WebSocket. When the user presses send, the client sends the message over the socket; if there is no response after 5 seconds it resends automatically {e8}. Incoming messages are appended to the end of an array in arrival order, and missed history is backfilled over REST after reconnecting.

Support reports two bugs: occasionally a message shows up twice, and after opening a laptop from sleep messages appear out of order. Server logs show that after each deploy, nearly all clients reconnect within the same second {e8}.
## Question
How do you design the client-side message layer so that messages are not lost, not duplicated, stay in order within a conversation, and reconnects do not take the server down?
## Diagram
The lifecycle of an outgoing message:

```mermaid
stateDiagram-v2
  [*] --> Pending: press send, generate clientId, show temp message
  Pending --> Sent: server acks with seq
  Pending --> Failed: timeout or error
  Failed --> Pending: retry with the same clientId
  Sent --> Read: recipient has seen it
  Read --> [*]
```

Losing the connection mid-send, then reconnecting and backfilling:

```mermaid
sequenceDiagram
  participant T as Tab
  participant W as WebSocket
  participant S as Server
  T->>W: send message clientId c1
  W--xS: connection lost
  W->>W: wait for backoff with jitter, then reconnect
  W->>S: resume, last seen seq is 40
  S-->>W: missed messages 41 to 43
  T->>W: resend c1 with the same clientId
  S-->>W: c1 already exists, returns seq 44, no duplicate
  W-->>T: replace temp message c1 with message seq 44
```
## How to approach it
**1. Clarify requirements.** Ask: one-to-one or group chat, how large can groups get, is "read" status needed, must sending work while offline, do users open several tabs. Three non-functional requirements drive the design: **no loss**, **no duplicates**, **ordered within a conversation**. This framing comes from interview experience {e9}.

**2. Transport options.** Chat is two-way and high-frequency, so WebSocket is the natural choice. An alternative is SSE to receive and `POST` to send: `EventSource` reconnects on its own when the connection drops, with the browser waiting a while before retrying {e6}. The WebSocket API has no matching automatic reconnect, so you must write it yourself; this is inferred from the spec not describing any retry, with no source sentence saying so directly {e9}. The WebSockets spec also says Ping and Pong frames, which serve heart-beats and network status probing, are not currently exposed in the API {e1}. So the [[Heartbeat]] has to live at the application layer: send your own `ping` message and treat the connection as dead if no reply comes within some window {e9}.

**3. Decision: a message model with two identifiers.**
- `clientId` is generated by the client when the user presses send, and **stays the same across every resend**. The server treats it as an [[Idempotency key]]: when it sees a key it already processed, it returns the earlier result instead of creating a new message. This is the same idea as Stripe's idempotency keys, which let you safely retry requests without accidentally performing the same operation twice {e7}. Stripe suggests generating keys as V4 UUIDs or another random string with enough entropy to avoid collisions {e7}.
- `seq` is assigned by the server and increases within each conversation. The client sorts by `seq`, not by device clock, because device clocks drift; when `seq` skips (41 then 44), the client knows 42 and 43 are missing and backfills them {e9}.

The duplicates in the setup have a clear cause: the client resends after 5 seconds but the server already processed the first attempt, and the server has no way to recognize both sends as one operation {e9}. The ordering bug is similar: REST backfill and new socket messages are appended in arrival order, not by `seq` {e9}.

**4. Decision: reconnect with [[Backoff]] and [[Jitter]].** After each deploy, every client reconnects at once. The AWS Builders' Library explains that if all the failed calls back off to the same time, they cause contention or overload again when they are retried {e2}. Jitter adds some amount of randomness to the backoff to spread the retries around in time {e2}. Once reconnected, the client sends the last `seq` it saw so the server returns what was missed, and only then resends messages still in Pending {e9}.

**5. Decision: a store keyed by `seq`.** The client store is a map keyed by `seq`, rendered in ascending `seq`. Temporary messages without a `seq` always sit at the end; when the ack arrives, the temporary message (found by `clientId`) is replaced by the real one. REST backfill and socket messages both flow into the map, so arrival order no longer matters {e9}.

**6. Accessibility.** The message pane uses `role="log"`. MDN uses chat logs and messaging history as examples for this role {e3}. Elements with the `log` role have an implicit `aria-live` value of `polite` {e3}. The log is required to have an accessible name, using `aria-labelledby` if a visible label exists, otherwise `aria-label` {e3}.

**7. Verify.** In DevTools, switch Network to Offline mid-send, turn it back on, and check for no duplicates, no losses and correct order. Count duplicates by `clientId` and by `seq` in the store and report them to RUM; the number must drop to 0. Watch the server's new-connection graph after a deploy: the peak should be spread out instead of landing in one second. These checks are a proposal and have not been run on a real system {e9}.
## Trap: the obvious fix that is wrong
**Deduplicating on the client by message text.** Two consecutive "ok" messages are two real messages, so filtering by content deletes the wrong one. And the duplicate is already in the server's database, so other users still see it. The root of the bug is that the server does not recognize the resend, so the fix is an idempotency key on the server {e7}.

**Generating a new `clientId` for each retry.** Then each resend carries a new key and the server has nothing to recognize; an idempotency key only means something when retries of the same operation use the same key {e7}.

**Reconnecting immediately, or exponential backoff without jitter.** Reconnecting immediately means every client floods the server that just started. Backoff without jitter only moves the surge to a later moment, because clients still back off to the same time {e2}.
## Trade-offs
- **WebSocket versus SSE plus `POST`.** SSE has built-in reconnection {e6} and passes through ordinary HTTP infrastructure more easily; in return, each sent message is a separate request. The infrastructure point is experience-based {e9}.
- **No backpressure.** The WebSocket API has no way to apply backpressure: when messages arrive faster than the application can process them, it either fills up memory buffering them, becomes unresponsive at 100% CPU, or both {e4}. MDN points to `WebSocketStream` for automatic backpressure {e4}. Ordinary chat does not need it yet; very busy groups should batch updates before rendering {e9}.
- **Acks cost extra.** Every message needs an ack and every reconnect needs a `seq`-based resume, and the server must keep history long enough to backfill {e9}.
- **`role="log"` in busy groups.** Even at `polite` it may keep announcing; let users mute announcements or only announce the open conversation {e9}.
## Follow-up questions
- **A user has the chat open in five tabs: one WebSocket per tab?** You can elect one tab to hold the connection and relay messages to the others through `BroadcastChannel`, using Web Locks for the election; the cost is handling that tab closing. This cross-tab pattern is covered in question web-07; here it is a design observation {e9}.
- **The user leaves the page and presses Back: should the WebSocket stay open?** web.dev recommends closing connections in `pagehide` or `freeze` so the browser can cache the page without affecting other tabs {e5}. According to web.dev, Chrome (as of 149) and Safari do not block bfcache on open WebSockets, but other browsers do {e5}. When the page is restored, reopen the connection and resume by `seq` {e9}.
- **The server deploys while a message is Pending: is it lost?** No, if Pending messages sit in a send queue and are resent with the same `clientId` after reconnecting {e7}. To survive a page reload too, store the queue in IndexedDB; this is a design observation {e9}.
- **The laptop sleeps for an hour and is reopened: how does the client notice the connection is dead?** Do not wait for the next heartbeat; when the tab becomes visible again, check the connection right away, and if it is dead, reconnect and backfill from the last `seq` {e9}. Protocol Ping/Pong is not in the API, so you cannot rely on it {e1}.
- **How do you send "typing" cheaply?** Not on every keystroke; send on start, repeat sparsely while typing continues, and let the receiver clear the indicator after a quiet period. This event needs no storage and no ack; this is a design observation {e9}.
## 60-second model answer
I pin down three requirements: no loss, no duplicates, ordered within a conversation. Every message gets a clientId generated by the client and kept across every resend; the server treats it as an idempotency key, so a resend never creates a second message {e7}. The server assigns an increasing seq, and the client sorts and detects gaps by seq rather than by device clock. Protocol Ping and Pong are not exposed in the API, so the heartbeat lives at the application layer {e1}. Reconnects use exponential backoff with jitter, because if every client backs off to the same moment they overload the server again {e2}; after reconnecting, the client resumes from its last seq. The message pane uses role log, which is polite by default and needs an accessible name {e3}. The trade-off is extra acks, resume logic and server-side history. I verify by cutting the network mid-send and watching duplicate counts drop to zero.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://websockets.spec.whatwg.org/
  ghi-chu: "WHATWG WebSockets Standard, mục Ping and Pong frames: Ping và Pong frame dùng cho keep-alive, heart-beats, network status probing, latency instrumentation, \"These are not currently exposed in the API\"."
- id: e2
  loai: nguon
  url: https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter
  ghi-chu: "AWS Builders' Library: \"If all the failed calls back off to the same time, they cause contention or overload again when they are retried.\" và \"Jitter adds some amount of randomness to the backoff to spread the retries around in time.\""
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/log_role
  ghi-chu: "MDN log role: ví dụ gồm chat logs, messaging history; \"Elements with the role log have an implicit aria-live value of polite\"; \"The log is required to have an accessible name. Use aria-labelledby if a visible label is present, otherwise use aria-label.\""
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/WebSocket
  ghi-chu: "MDN WebSocket: \"The WebSocket API has no way to apply backpressure\", tin đến nhanh hơn xử lý thì đầy bộ nhớ, CPU 100% hoặc cả hai; \"For an alternative that provides backpressure automatically, see WebSocketStream.\""
- id: e5
  loai: nguon
  url: https://web.dev/articles/bfcache
  ghi-chu: "web.dev bfcache: \"we strongly recommend closing connections and removing or disconnecting observers during the pagehide or freeze event\"; \"Chrome (as of 149) and Safari do no block on open WebSockets but other browsers do.\""
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events
  ghi-chu: "MDN Using server-sent events, trường retry: \"If the connection to the server is lost, the browser will wait for the specified time before attempting to reconnect.\""
- id: e7
  loai: nguon
  url: https://docs.stripe.com/api/idempotent_requests
  ghi-chu: "Stripe Idempotent requests: idempotency cho phép \"safely retrying requests without accidentally performing the same operation twice\"; client sinh khóa để server nhận ra các lần thử lại của cùng một request, gợi ý \"V4 UUIDs, or another random string with enough entropy to avoid collisions\"."
- id: e8
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e9
  loai: chua-kiem
  ghi-chu: "Nhận định kinh nghiệm thiết kế (khung yêu cầu, seq do server gán và sắp theo seq, nguyên nhân trùng và sai thứ tự, store theo seq, heartbeat tầng ứng dụng, resume theo seq, bầu tab leader, lưu hàng đợi vào IndexedDB, typing indicator, cách kiểm). Việc API WebSocket không tự nối lại là suy ra từ spec không mô tả retry, chưa có câu nguồn nói thẳng."
:::
