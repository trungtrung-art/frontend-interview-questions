---
id: fsd-06
mang: fe-system-design
tang: sau
tags: [realtime, sse, websocket, polling, http2, multi-tab]
lien-quan: [web-07, web-09, react-07, fsd-07]
cap-nhat: 2026-12-14
---

:::vi
# Bảng điều phối realtime: chọn polling, SSE hay WebSocket, và vì sao tab thứ bảy treo
## Tình huống
Đề bài: thiết kế phần cập nhật realtime cho bảng điều phối giao hàng. Server đẩy trạng thái đơn xuống (đơn mới, tài xế đã nhận, đã giao), khoảng 20 sự kiện mỗi phút vào giờ cao điểm, còn client chỉ thỉnh thoảng gửi thao tác như gán tài xế {e13}. Nhân viên điều phối thường mở nhiều tab, mỗi tab một khu vực. Một phần hạ tầng vẫn phục vụ qua HTTP/1.1, và xác thực dùng cookie phiên.

Trong buổi họp, một bạn đề xuất "dùng WebSocket cho chắc". Bản thử nghiệm dùng [[SSE]] lên staging thì QA báo: mở tới tab thứ bảy là trang treo, kể cả các API thường cũng không về.
## Câu hỏi
Bạn chọn cơ chế realtime nào cho bảng điều phối này và vì sao? Lỗi tab thứ bảy treo xử lý thế nào?
## Sơ đồ
Chọn cơ chế theo hướng dữ liệu và độ tươi cần có:

```mermaid
flowchart TD
  Q1{"Độ tươi vài chục giây là đủ?"} -->|"Có"| P["Short polling kèm ETag"]
  Q1 -->|"Không"| Q2{"Client cần gửi lên dày đặc?"}
  Q2 -->|"Không, chủ yếu server đẩy xuống"| SSE["SSE: tự nối lại, Last-Event-ID"]
  Q2 -->|"Có: chat, cộng tác, game"| WS["WebSocket: tự viết nối lại, heartbeat, resume"]
  SSE --> H2{"Endpoint chạy HTTP/2 trở lên?"}
  H2 -->|"Có"| OK["Nhiều stream trên một kết nối"]
  H2 -->|"Không"| LIM["Giới hạn 6 kết nối: một tab giữ SSE, phát lại cho tab khác"]
```

Khi chưa có HTTP/2: một tab giữ lock và giữ SSE, tab khác nhận lại qua BroadcastChannel:

```mermaid
sequenceDiagram
  participant A as Tab A giữ lock
  participant B as Tab B chờ lock
  participant S as Server
  A->>S: GET /events
  S-->>A: id 41, đơn 1093 đã giao
  A->>B: BroadcastChannel phát lại sự kiện 41
  S--xA: kết nối đứt
  A->>S: GET /events kèm Last-Event-ID 41
  S-->>A: id 42 trở đi
  A->>A: tab A đóng, lock được giải phóng
  B->>S: GET /events, id cuối 42 đặt trên URL
```
## Cách xử lý
**1. Làm rõ yêu cầu.** Hỏi năm điều: dữ liệu đi chiều nào, cần tươi tới mức nào, có chấp nhận mất sự kiện lúc đứt mạng không, xác thực bằng cookie hay token, hạ tầng đã có HTTP/2 chưa. Thêm một câu hay bị quên: người dùng mở bao nhiêu tab cùng lúc. Với đề này, luồng chủ yếu một chiều từ server xuống, cần tươi trong vài giây, không được mất sự kiện, xác thực bằng cookie, và người dùng mở nhiều tab.

**2. Phương án.**

- **Short polling.** Gọi `GET` theo chu kỳ. Kèm `ETag`, server so với `If-None-Match` và trả `304 Not Modified` không có body khi tài nguyên chưa đổi {e10}. Đơn giản và đi qua mọi hạ tầng HTTP, nhưng độ trễ bằng chu kỳ poll và tốn request khi không có gì mới; đây là nhận định thiết kế {e14}.
- **SSE.** Một kết nối HTTP mà server đẩy sự kiện một chiều qua `EventSource`. Client tự kết nối lại khi kết nối đóng, và server có thể bảo client thôi nối lại bằng mã `204 No Content` {e1}. Khi nối lại, trình duyệt đặt header `Last-Event-ID` bằng id sự kiện cuối đã nhận, để server gửi tiếp từ đó {e1}.
- **WebSocket.** Kênh hai chiều trên một kết nối. Giao thức có ping và pong frame để giữ kết nối và phát hiện kết nối chết, nhưng chúng không được lộ ra API {e4}. API cũng không có cách áp backpressure {e5}. Nối lại, heartbeat ở tầng ứng dụng, resume theo số thứ tự và khử trùng đều do ứng dụng tự viết; đây là nhận định thiết kế {e14}.

**3. Quyết định: SSE cho chiều xuống, `POST` thường cho thao tác gán tài xế.** Lý do: luồng một chiều, và tự nối lại cùng `Last-Event-ID` có sẵn trong trình duyệt {e1}. Các chi tiết phải chốt:

- Mỗi sự kiện có trường `id`. Trình duyệt chỉ gửi `Last-Event-ID` khi chuỗi last event ID của nó không rỗng {e1}. Server giữ một bộ đệm sự kiện gần đây để gửi tiếp; id quá cũ thì gửi một sự kiện bảo client tải lại snapshot {e14}.
- Gửi một dòng comment (bắt đầu bằng `:`) khoảng 15 giây một lần, vì proxy cũ có thể cắt kết nối HTTP rảnh sau một thời gian ngắn {e1}. Trường `retry` đặt thời gian chờ trước khi nối lại {e1}.
- Xác thực bằng cookie phiên: constructor `EventSource` chỉ nhận URL và một object tùy chọn có đúng một mục là `withCredentials` {e3}.
- Response không phải 200, hoặc `Content-Type` không phải `text/event-stream`, thì kết nối thất bại, `readyState` thành `CLOSED`, có sự kiện `error`, và trình duyệt không thử lại nữa {e1}. Vậy khi phiên hết hạn và server trả 401, client đứng im: ứng dụng phải nghe `error`, thấy `CLOSED` thì chuyển sang đăng nhập lại {e1}.

**4. Lỗi tab thứ bảy: đo, khoanh vùng, sửa.**

- **Đo.** Mở Network của Chrome DevTools ở tab treo. Request nằm ở giai đoạn Queueing hoặc Stalled, và cột Protocol cho biết giao thức, ví dụ `h2` là HTTP/2 {e6}.
- **Khoanh vùng.** Chrome xếp hàng request khi đã có sáu kết nối TCP mở tới origin, giới hạn này chỉ áp dụng cho HTTP/1.0 và HTTP/1.1 {e6}. MDN ghi rõ với SSE: khi không chạy trên HTTP/2, giới hạn là 6 kết nối cho mỗi trình duyệt cộng tên miền, tính chung mọi tab, và Chrome, Firefox đã đánh dấu "Won't fix" {e2}. Sáu tab giữ sáu SSE là hết suất, tab thứ bảy và mọi request khác tới tên miền đó phải chờ {e2} {e6}.
- **Sửa, cách chính.** Bật HTTP/2 hoặc HTTP/3 cho endpoint: khi đó số stream HTTP đồng thời do server và client thương lượng, mặc định 100 {e2}.
- **Sửa, khi chưa bật được HTTP/2.** Chỉ một tab giữ SSE. Web Locks đảm bảo khi một tab giữ lock thì không script nào khác cùng origin lấy được lock đó, các yêu cầu khác xếp hàng chờ {e7}. Tab giữ lock phát lại sự kiện cho các tab khác qua `BroadcastChannel`, kênh này gửi message tới mọi đối tượng đang nghe trừ chính đối tượng gửi {e8}. Khi tab giữ lock đóng, đặc tả Web Locks giải phóng lock của document đó trong bước dọn dẹp lúc unload {e12}, nên yêu cầu đầu hàng chờ được cấp lock và tab đó mở SSE {e7}. Cách tạm khác là đặt SSE ở tên miền con riêng, vì giới hạn tính theo tên miền {e2}.
- **bfcache.** web.dev khuyên đóng kết nối mở trong `pagehide` hoặc `freeze`, để trình duyệt cache được trang mà không ảnh hưởng các tab khác {e9}.

**5. Kiểm chứng.** Mở 10 tab: mọi tab nhận sự kiện, API thường vẫn về, cột Protocol là `h2` hoặc `h3` {e6}. Cắt kết nối giữa chừng rồi bật lại: request nối lại mang `Last-Event-ID`, và tab EventStream của request cho thấy sự kiện nối tiếp không bị hụt {e6}. Trả `204` cho một client thử và xác nhận nó không nối lại {e1}.
## Bẫy: cách sửa hiển nhiên mà sai
**Chọn WebSocket theo phản xạ.** Luồng ở đây chủ yếu một chiều. Với WebSocket, ping và pong frame không lộ ra API {e4}, nên bạn phải tự viết heartbeat, nối lại, resume và khử trùng, tức là viết lại đúng những thứ SSE có sẵn qua tự nối lại và `Last-Event-ID` {e1} {e14}. Kết nối dài qua load balancer và proxy cũng thường cần cấu hình riêng; đây là nhận định kinh nghiệm {e14}. Đổi sang WebSocket cũng không tự chữa lỗi tab thứ bảy, vì gốc của lỗi là giới hạn kết nối trên HTTP/1.1 {e6}, và việc trình duyệt tính kết nối WebSocket vào giới hạn nào chưa được kiểm ở đây {e14}.

**Quên `id` cho từng sự kiện.** Không có id thì chuỗi last event ID rỗng, trình duyệt không gửi `Last-Event-ID` khi nối lại {e1}. Server không biết gửi tiếp từ đâu, sự kiện phát ra trong lúc đứt bị mất mà không ai báo lỗi {e14}.
## Đánh đổi
- **SSE chỉ một chiều.** Nếu sau này client cần gửi dày đặc (con trỏ cộng tác, gõ phím trong chat), WebSocket hợp hơn; đây là nhận định thiết kế {e14}.
- **Không gắn được header tùy ý.** `EventSource` chỉ có tùy chọn `withCredentials` {e3}. Hệ thống bắt buộc bearer token thì phải tự đọc stream bằng `fetch()` và tự lo nối lại, resume {e14}.
- **Tab trưởng thêm độ phức tạp.** Phải xử lý chuyển giao khi tab đóng và đồng bộ id cuối giữa các tab {e14}. Chỉ nên làm khi chưa thể bật HTTP/2, vì HTTP/2 gỡ giới hạn ở tầng hạ tầng {e2}.
- **Polling vẫn có chỗ.** Khi độ tươi vài chục giây là đủ hoặc hạ tầng không giữ được kết nối dài, polling kèm `ETag` đơn giản hơn và server trả `304` khi không đổi {e10}.
## Câu đào sâu
- **Server khởi động lại, hàng nghìn client nối lại cùng lúc thì sao?** Đặc tả cho phép trình duyệt chờ thêm và dùng [[Backoff]] lũy thừa sau lần thử thất bại, nhưng chỉ là "might", không bắt buộc {e1}. Phía server có thể gửi `retry` khác nhau cho từng client để rải thời điểm nối lại. AWS dùng jitter, thêm ngẫu nhiên vào backoff để rải các lần thử theo thời gian {e11}.
- **Laptop ngủ hoặc mất mạng hẳn?** Nếu hệ điều hành báo không có mạng, trình duyệt có thể chờ mạng trở lại rồi mới thử nối {e1}. Đứt lâu hơn thời gian server giữ bộ đệm sự kiện thì client phải tải lại snapshot thay vì trông vào resume {e14}.
- **Tab trưởng đóng, tab mới mở SSE: làm sao nó không mất sự kiện?** Lock được giải phóng khi document unload {e12}. Nhưng `EventSource` mới có chuỗi last event ID rỗng, và constructor không cho đặt header {e3}, nên không có `Last-Event-ID` ở kết nối đầu {e1}. Cách làm: tab mới lấy id cuối đã nhận qua `BroadcastChannel`, đặt vào query string, server đọc cả header lẫn query; đây là thiết kế đề xuất {e14}.
- **Nếu vẫn chọn WebSocket, phát hiện kết nối "chết im" thế nào?** JavaScript không gửi được ping frame vì chúng không lộ ra API {e4}. Dùng heartbeat ở tầng ứng dụng: không nhận gì trong một khoảng thì tự đóng và nối lại có backoff kèm jitter {e11} {e14}.
- **Cần gửi token trong header thay vì cookie?** `EventSource` không có tùy chọn header {e3}. Dùng cookie, hoặc tự đọc `text/event-stream` bằng `fetch()` và tự viết nối lại cùng `Last-Event-ID` {e14}.
## Trả lời mẫu 60 giây
Tôi bắt đầu bằng hướng dữ liệu: bảng điều phối chủ yếu nhận sự kiện từ server, nên tôi chọn SSE cho chiều xuống và POST cho thao tác. SSE tự nối lại và gửi Last-Event-ID để server gửi tiếp, nên mỗi sự kiện phải có id {e1}. Tôi gửi comment giữ kết nối khoảng mười lăm giây một lần và xác thực bằng cookie, vì EventSource không đặt được header {e1} {e3}. Lỗi tab thứ bảy là giới hạn 6 kết nối mỗi trình duyệt cộng tên miền khi không chạy HTTP/2 {e2}. Tôi xác nhận bằng cột Protocol trong DevTools, sửa bằng HTTP/2, và nếu chưa được thì để một tab giữ SSE bằng Web Locks rồi phát lại qua BroadcastChannel {e6} {e7} {e8}. WebSocket hợp khi client gửi dày, nhưng phải tự viết heartbeat vì ping không lộ ra API {e4}.
:::

:::en
# Real-time dispatch board: choosing polling, SSE or WebSocket, and why the seventh tab hangs
## Scenario
The setup: design the real-time updates for a delivery dispatch board. The server pushes order status down (new order, driver accepted, delivered), about 20 events per minute at peak, while the client only occasionally sends actions such as assigning a driver {e13}. Dispatchers usually open several tabs, one per area. Part of the infrastructure still serves over HTTP/1.1, and authentication uses a session cookie.

In the meeting, someone proposes "let's use WebSocket to be safe". The [[SSE]] prototype goes to staging and QA reports: open a seventh tab and the page hangs, and even ordinary API calls stop returning.
## Question
Which real-time mechanism do you pick for this board, and why? How do you deal with the seventh tab hanging?
## Diagram
Pick the mechanism by data direction and the freshness you need:

```mermaid
flowchart TD
  Q1{"Is freshness of a few tens of seconds enough?"} -->|"Yes"| P["Short polling with ETag"]
  Q1 -->|"No"| Q2{"Does the client send a lot?"}
  Q2 -->|"No, mostly server pushes"| SSE["SSE: auto reconnect, Last-Event-ID"]
  Q2 -->|"Yes: chat, collaboration, games"| WS["WebSocket: write reconnect, heartbeat, resume yourself"]
  SSE --> H2{"Does the endpoint run HTTP/2 or later?"}
  H2 -->|"Yes"| OK["Many streams on one connection"]
  H2 -->|"No"| LIM["6-connection limit: one tab holds SSE, relays to others"]
```

Without HTTP/2: one tab holds a lock and the SSE connection, the other tabs receive events through BroadcastChannel:

```mermaid
sequenceDiagram
  participant A as Tab A holds the lock
  participant B as Tab B waits for the lock
  participant S as Server
  A->>S: GET /events
  S-->>A: id 41, order 1093 delivered
  A->>B: BroadcastChannel relays event 41
  S--xA: connection drops
  A->>S: GET /events with Last-Event-ID 41
  S-->>A: id 42 onwards
  A->>A: tab A closes, lock released
  B->>S: GET /events, last id 42 in the URL
```
## How to approach it
**1. Clarify requirements.** Ask five things: which way the data flows, how fresh it must be, whether losing events during a drop is acceptable, whether auth uses cookies or tokens, and whether the infrastructure has HTTP/2. Add one that often gets forgotten: how many tabs users keep open at once. Here, the flow is mostly one-way from the server, it must be fresh within a few seconds, no events may be lost, auth is a cookie, and users open many tabs.

**2. Options.**

- **Short polling.** Call `GET` on an interval. With an `ETag`, the server compares it with `If-None-Match` and returns `304 Not Modified` without a body when the resource has not changed {e10}. It is simple and passes through any HTTP infrastructure, but latency equals the poll interval and requests are wasted when nothing is new; this is a design observation {e14}.
- **SSE.** One HTTP connection over which the server pushes one-way events through `EventSource`. The client reconnects on its own when the connection closes, and the server can tell it to stop reconnecting with a `204 No Content` response {e1}. On reconnect, the browser sets the `Last-Event-ID` header to the id of the last event received, so the server can continue from there {e1}.
- **WebSocket.** A two-way channel over one connection. The protocol has ping and pong frames for keep-alive and detecting failed connections, but they are not exposed in the API {e4}. The API also has no way to apply backpressure {e5}. Reconnecting, application-level heartbeats, resuming by sequence number and de-duplication are all written by the application; this is a design observation {e14}.

**3. Decision: SSE for the downstream, plain `POST` for assigning drivers.** The reason: the flow is one-way, and auto-reconnect with `Last-Event-ID` is built into the browser {e1}. Details to settle:

- Every event has an `id` field. The browser only sends `Last-Event-ID` when its last event ID string is not empty {e1}. The server keeps a buffer of recent events to continue from; if the id is too old, it sends an event telling the client to reload a snapshot {e14}.
- Send a comment line (starting with `:`) every 15 seconds or so, because legacy proxies can drop idle HTTP connections after a short timeout {e1}. The `retry` field sets the wait before reconnecting {e1}.
- Authenticate with the session cookie: the `EventSource` constructor only takes a URL and an options object whose only entry is `withCredentials` {e3}.
- If the response is not 200, or its `Content-Type` is not `text/event-stream`, the connection fails, `readyState` becomes `CLOSED`, an `error` event fires, and the browser does not try again {e1}. So when the session expires and the server returns 401, the client just stops: the app must listen for `error` and, on `CLOSED`, send the user to log in again {e1}.

**4. The seventh tab: measure, narrow down, fix.**

- **Measure.** Open Chrome DevTools Network in the hung tab. Requests sit in Queueing or Stalled, and the Protocol column shows the protocol, for example `h2` for HTTP/2 {e6}.
- **Narrow it down.** Chrome queues requests when there are already six TCP connections open for the origin, a limit that applies to HTTP/1.0 and HTTP/1.1 only {e6}. MDN states it for SSE: when not used over HTTP/2, the limit is 6 connections per browser plus domain, across all tabs, and Chrome and Firefox have marked it "Won't fix" {e2}. Six tabs holding six SSE connections use up every slot, so the seventh tab and every other request to that domain wait {e2} {e6}.
- **Main fix.** Turn on HTTP/2 or HTTP/3 for the endpoint: the number of simultaneous HTTP streams is then negotiated between server and client, 100 by default {e2}.
- **Fix when HTTP/2 is not yet possible.** Only one tab holds the SSE connection. With Web Locks, while one tab holds a lock no other script in the same origin can acquire it, and other requests queue {e7}. The lock-holding tab relays events to the others through `BroadcastChannel`, which delivers a message to every listening object except the one that sent it {e8}. When the lock-holding tab closes, the Web Locks spec releases that document's locks during its unload cleanup {e12}, so the first queued request is granted and that tab opens the SSE connection {e7}. Another stopgap is putting SSE on its own subdomain, since the limit is per domain {e2}.
- **bfcache.** web.dev recommends closing open connections in `pagehide` or `freeze`, so the browser can cache the page without affecting other tabs {e9}.

**5. Verify.** Open 10 tabs: every tab receives events, ordinary APIs still return, and the Protocol column shows `h2` or `h3` {e6}. Cut the connection mid-stream and restore it: the reconnect request carries `Last-Event-ID`, and the request's EventStream tab shows the events continuing without gaps {e6}. Return `204` to a test client and confirm it does not reconnect {e1}.
## Trap: the obvious fix that is wrong
**Picking WebSocket by reflex.** The flow here is mostly one-way. With WebSocket, ping and pong frames are not exposed in the API {e4}, so you have to write heartbeats, reconnects, resume and de-duplication yourself, which is rewriting exactly what SSE gives you through auto-reconnect and `Last-Event-ID` {e1} {e14}. Long-lived connections through load balancers and proxies also often need their own configuration; this is an experience-based observation {e14}. Switching to WebSocket does not by itself fix the seventh tab either, because the root cause is the connection limit on HTTP/1.1 {e6}, and which limit browsers count WebSocket connections against has not been checked here {e14}.

**Forgetting an `id` on each event.** Without ids the last event ID string is empty, and the browser sends no `Last-Event-ID` on reconnect {e1}. The server does not know where to continue, and events sent during the drop are lost without anyone reporting an error {e14}.
## Trade-offs
- **SSE is one-way.** If the client later needs to send a lot (collaborative cursors, typing in chat), WebSocket fits better; this is a design observation {e14}.
- **No custom headers.** `EventSource` only has the `withCredentials` option {e3}. If the system requires a bearer token, you have to read the stream with `fetch()` yourself and handle reconnect and resume yourself {e14}.
- **A leader tab adds complexity.** You must handle hand-over when a tab closes and share the last id between tabs {e14}. Only do it while HTTP/2 is not possible, because HTTP/2 removes the limit at the infrastructure level {e2}.
- **Polling still has its place.** When freshness of a few tens of seconds is enough or the infrastructure cannot hold long connections, polling with `ETag` is simpler and the server answers `304` when nothing changed {e10}.
## Follow-up questions
- **The server restarts and thousands of clients reconnect at once: what then?** The spec allows the browser to wait longer and use exponential [[Backoff]] after a failed attempt, but only as a "might", not a requirement {e1}. The server can send a different `retry` to each client to spread reconnects out. AWS uses jitter, adding randomness to the backoff to spread retries out in time {e11}.
- **The laptop sleeps, or the network is gone entirely?** If the operating system reports no network connectivity, the browser may wait for the network to return before retrying {e1}. If the drop lasted longer than the server's event buffer, the client must reload a snapshot instead of relying on resume {e14}.
- **The leader tab closes and a new tab opens SSE: how does it avoid missing events?** The lock is released when the document unloads {e12}. But a new `EventSource` has an empty last event ID string, and the constructor cannot set headers {e3}, so the first connection has no `Last-Event-ID` {e1}. The approach: the new tab takes the last id it received through `BroadcastChannel` and puts it in the query string, and the server reads either the header or the query; this is a proposed design {e14}.
- **If you still pick WebSocket, how do you detect a silently dead connection?** JavaScript cannot send ping frames because they are not exposed in the API {e4}. Use an application-level heartbeat: if nothing arrives within a window, close and reconnect with backoff plus jitter {e11} {e14}.
- **You need to send a token in a header instead of a cookie?** `EventSource` has no header option {e3}. Use a cookie, or read `text/event-stream` with `fetch()` yourself and write reconnect and `Last-Event-ID` handling yourself {e14}.
## 60-second model answer
I start from data direction: the dispatch board mostly receives events from the server, so I pick SSE for the downstream and POST for actions. SSE reconnects on its own and sends Last-Event-ID so the server can continue, which means every event needs an id {e1}. I send a keep-alive comment about every fifteen seconds and authenticate with a cookie, because EventSource cannot set headers {e1} {e3}. The seventh tab hanging is the limit of 6 connections per browser plus domain when not on HTTP/2 {e2}. I confirm it with the Protocol column in DevTools, fix it with HTTP/2, and until then let one tab hold the SSE connection through Web Locks and relay events over BroadcastChannel {e6} {e7} {e8}. WebSocket fits when the client sends a lot, but I would have to write heartbeats myself because ping frames are not exposed to the API {e4}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://html.spec.whatwg.org/multipage/server-sent-events.html
  ghi-chu: "Đặc tả WHATWG về SSE. Nguyên văn: \"Clients will reconnect if the connection is closed; a client can be told to stop\" / \"reconnecting using the HTTP 204 No Content response code\"; header Last-Event-ID chỉ được đặt khi \"last event ID string is not the empty\"; \"if res's status is\" / \"not 200, or if res's `Content-Type` is not\" thì fail the connection, đặt readyState thành CLOSED, bắn sự kiện error và \"it does not attempt to reconnect\"; \"authors can include a comment line (one starting\" / \"with a ':' character) every 15 seconds or so\"; \"user agents might introduce an exponential backoff delay\"; trường retry đặt reconnection time; khi hệ điều hành báo không có mạng, user agent \"might wait for the operating system to announce that the network\"."
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/EventSource
  ghi-chu: "MDN EventSource: \"When not used over HTTP/2, SSE suffers from a limitation to the maximum number of open connections\"... \"set to a very low number (6)\", vấn đề bị đánh dấu Won't fix ở Chrome và Firefox, \"This limit is per browser + domain\"; với HTTP/2 số stream đồng thời được thương lượng, mặc định 100."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/EventSource/EventSource
  ghi-chu: "Constructor EventSource nhận url và options; mục options duy nhất được liệt kê là withCredentials (\"A boolean value, defaulting to false, indicating\")."
- id: e4
  loai: nguon
  url: https://websockets.spec.whatwg.org/
  ghi-chu: "WHATWG WebSockets Standard, mục Ping and Pong frames: \"heart-beats, network status probing, latency instrumentation, and so forth. These are not currently\" / \"exposed in the API.\""
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/WebSocket
  ghi-chu: "MDN WebSocket: \"The WebSocket API has no way to apply backpressure\", gợi ý WebSocketStream khi cần backpressure."
- id: e6
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/network/reference
  ghi-chu: "Tài liệu Network panel của Chrome DevTools: Queueing khi \"There are already six TCP connections open for this origin, which is the limit. (Applies to\" HTTP/1.0 và HTTP/1.1; cột \"Protocol. The protocol of the request (for example, h2 for HTTP/2, h3 for HTTP/3, etc).\"; tab EventStream để xem sự kiện SSE."
- id: e7
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API
  ghi-chu: "MDN Web Locks API: \"While held, no other script executing in the same origin can acquire the same lock\"; \"requests for the same lock from this execution context, or from other tabs/workers, will be queued. The first queued request will be granted only when the lock is released.\""
- id: e8
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/BroadcastChannel
  ghi-chu: "MDN BroadcastChannel: \"Messages are broadcasted via a message event fired at all BroadcastChannel objects listening to the channel, except the object that sent the message.\""
- id: e9
  loai: nguon
  url: https://web.dev/articles/bfcache
  ghi-chu: "web.dev bfcache: \"we strongly recommend closing connections and removing or disconnecting observers during the pagehide or freeze event\", để trình duyệt cache được trang mà không ảnh hưởng tab khác."
- id: e10
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/ETag
  ghi-chu: "MDN ETag: server so ETag client gửi bằng If-None-Match, khớp thì \"the server sends back a 304 Not Modified status, without a body\"."
- id: e11
  loai: nguon
  url: https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter
  ghi-chu: "Bài của AWS (Builder Center) về timeout, retry và backoff: \"Jitter adds some amount of randomness to the backoff to spread the retries around in time.\""
- id: e12
  loai: nguon
  url: https://w3c.github.io/web-locks/
  ghi-chu: "Đặc tả Web Locks, mục Termination of Locks: \"Whenever the unloading document cleanup steps run with a document, terminate remaining locks and requests with its agent.\""
- id: e13
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e14
  loai: chua-kiem
  ghi-chu: Nhận định thiết kế và kinh nghiệm (chi phí của polling, phần ứng dụng phải tự viết với WebSocket, cấu hình kết nối dài qua load balancer, bộ đệm sự kiện và snapshot ở server, đưa id cuối qua query string khi tab mới mở SSE, đọc stream bằng fetch). Chưa đối chiếu với nguồn chính thức. Chưa kiểm cách trình duyệt tính kết nối WebSocket vào giới hạn kết nối.
:::
