---
id: web-07
mang: trinh-duyet
tang: sau
tags: [web-locks, broadcast-channel, refresh-token, multi-tab, race-condition]
lien-quan: [web-06, web-10, js-10]
cap-nhat: 2026-12-14
---

:::vi
# Mở năm tab, access token hết hạn thì bốn tab bị đăng xuất: phối hợp làm mới token giữa các tab bằng Web Locks và BroadcastChannel
## Tình huống
Đề bài: một SPA quản trị giữ refresh token trong cookie `HttpOnly`, access token sống 15 phút {e10}. Server bật [[Refresh token rotation]]: mỗi lần gọi `POST /auth/refresh` thì cấp refresh token mới và vô hiệu token cũ. Mỗi tab có một interceptor HTTP: gặp `401` thì tự gọi `/auth/refresh` rồi gửi lại request.

Người dùng hay mở năm tab của app. Hỗ trợ khách hàng báo: cứ khoảng 15 phút là có người bị đá về trang đăng nhập, thường là ở bốn trong năm tab {e10}. Log server cho thấy nhiều request `/auth/refresh` mang **cùng một** refresh token tới gần như cùng lúc, request đầu thành công, các request sau bị từ chối và cả phiên bị thu hồi {e10}.
## Câu hỏi
Vì sao mở nhiều tab lại làm người dùng bị đăng xuất, và bạn thiết kế việc làm mới token thế nào để chỉ một tab gọi server, các tab khác dùng lại kết quả?
## Sơ đồ
Một tab giữ khóa và làm mới, các tab khác chờ khóa rồi thấy việc đã xong {e1}:

```mermaid
sequenceDiagram
  participant A as Tab A
  participant L as navigator.locks
  participant B as Tab B
  participant S as Server
  A->>L: request auth-refresh
  B->>L: request auth-refresh, phải xếp hàng
  L-->>A: cấp khóa
  A->>S: POST /auth/refresh với refresh token cũ
  S-->>A: cookie mới, token cũ bị vô hiệu
  A->>A: ghi refreshedAt vào localStorage
  A-->>L: callback xong, nhả khóa
  L-->>B: cấp khóa
  B->>B: đọc refreshedAt, thấy mới hơn lúc mình lỗi
  B-->>L: không gọi server, nhả khóa, gửi lại request
```

Chọn công cụ theo mục đích phối hợp giữa các tab:

```mermaid
flowchart TD
  Q["Cần phối hợp nhiều tab"] --> T{"Mục đích?"}
  T -->|"Chỉ một tab được làm việc"| WL["Web Locks"]
  T -->|"Báo một sự kiện: đăng xuất, đã làm mới"| BC["BroadcastChannel"]
  T -->|"Dữ liệu vốn nằm trong localStorage"| SE["Sự kiện storage"]
  WL --> R["Trong khóa: đọc lại trạng thái dùng chung trước khi làm"]
```
## Cách xử lý
**1. Đo.** Gom log server theo phiên: trong mỗi lần bị đăng xuất, đếm số request `/auth/refresh` mang cùng refresh token và khoảng cách thời gian giữa chúng. Phía client, ghi kèm một id tab vào header của request refresh để biết các request đến từ những tab nào; cách gắn id là tùy hệ thống, đây là gợi ý kinh nghiệm {e11}. Dựng lại lỗi bằng Playwright: mỗi browser context là một môi trường tách biệt có localStorage, sessionStorage và cookie riêng {e8}. Vì vậy phải mở nhiều page trong **cùng** một context, vì một context chứa được nhiều page, mỗi page là một tab {e12}. Cho server giả trả `401` cùng lúc ở mọi page và đếm số lần `/auth/refresh` được gọi.

**2. Khoanh vùng.** Mỗi tab làm mới độc lập, nên năm tab gặp `401` gần như cùng lúc gửi năm request cùng một refresh token. Với refresh token rotation, mỗi lần làm mới server cấp refresh token mới và vô hiệu token trước đó {e5}. Khi thấy một refresh token đã bị vô hiệu được gửi lại, server không biết ai gửi, nên thu hồi luôn refresh token đang hoạt động, với cái giá là người dùng hợp lệ phải xác thực lại {e5}. Đó chính là triệu chứng: server đang làm đúng việc chống đánh cắp token, lỗi nằm ở client.

**3. Sửa: một tab làm, các tab khác dùng lại kết quả.**

- **Bọc việc làm mới trong Web Locks.** Khi một khóa đang được giữ, không script nào khác cùng origin lấy được khóa cùng tên {e1}. Các request khác, từ tab này hay tab khác, được xếp hàng, và request đầu hàng chỉ được cấp khi khóa được nhả {e1}. Khóa tự nhả khi callback trả về, nên callback thường là hàm async để khóa chỉ nhả khi mọi việc trong đó xong {e1}.
- **Trong khóa, đọc lại trạng thái dùng chung trước khi gọi server.** Tab vào sau có thể đã chờ trong lúc tab trước làm xong. Lưu một mốc `auth:refreshedAt` trong `localStorage`: nếu mốc mới hơn lúc tab này gặp `401` thì bỏ qua việc gọi server và chỉ gửi lại request. Mốc này không phải bí mật, token vẫn nằm trong cookie `HttpOnly`.
- **Báo cho các tab khác bằng [[BroadcastChannel]].** API này dùng để phát hiện hành động của người dùng ở tab khác cùng origin, như đăng nhập hay đăng xuất {e3}. Dữ liệu gửi qua kênh được tuần tự hóa bằng [[Structured clone]] {e3}. Dùng nó để báo `refreshed` hoặc `logout`, không dùng nó làm khóa.

```js
const bc = new BroadcastChannel('auth');

async function refreshOnce(failedAt) {
  await navigator.locks.request('auth-refresh', async () => {
    const last = Number(localStorage.getItem('auth:refreshedAt') ?? 0);
    if (last > failedAt) return; // tab khác vừa làm mới trong lúc mình chờ khóa
    const res = await fetch('/auth/refresh', { method: 'POST', credentials: 'include' });
    if (!res.ok) throw new Error('refresh-failed'); // khóa vẫn được nhả khi ném lỗi
    localStorage.setItem('auth:refreshedAt', String(Date.now()));
    bc.postMessage({ type: 'refreshed' });
  });
}

bc.onmessage = (e) => {
  if (e.data.type === 'logout') location.assign('/login');
};
```

**4. Kiểm lại.** Chạy lại test Playwright: nhiều page trong cùng context, `401` đồng thời, khẳng định server giả chỉ nhận đúng một `/auth/refresh` và mọi page đều gửi lại request thành công. Khi cần soi trạng thái khóa lúc debug, `navigator.locks.query()` trả về ảnh chụp các khóa đang giữ và đang chờ của origin {e1}. Trên production, theo dõi số lần bị đăng xuất do dùng lại refresh token: con số phải về gần 0; đây là chỉ số vận hành tự đặt, chưa có số đo {e11}.
## Bẫy: cách sửa hiển nhiên mà sai
**Dùng một cờ `refreshing` trong `localStorage` làm khóa.** Đọc cờ rồi ghi cờ là hai bước riêng, hai tab có thể cùng đọc "chưa ai làm" rồi cùng làm; và tab đang giữ cờ mà bị đóng đột ngột thì cờ kẹt mãi. Đây là suy luận về một cách làm hay gặp, chưa có repro {e11}. Web Locks do trình duyệt quản lý hàng đợi {e1}. Đặc tả còn quy định khi tài liệu bị gỡ (đóng tab, rời trang), mọi khóa và yêu cầu khóa của nó bị kết thúc {e4}.

**Chỉ dùng BroadcastChannel: tab A báo "đang làm mới", các tab khác chờ tin.** Tin nhắn không phải khóa: việc gửi chỉ xếp một task cho từng đối tượng nhận, nên tab B có thể đã gửi request của mình trước khi tin của A tới {e6}. Hai tab gặp `401` cùng lúc vẫn cùng gửi. BroadcastChannel hợp để **báo**, không hợp để **loại trừ**.

**Nhờ server nới tay: cho refresh token cũ dùng lại thoải mái.** Cơ chế thu hồi khi token bị dùng lại là cách RFC 9700 dùng để chặn kẻ đánh cắp token, tắt nó đi là bỏ lớp bảo vệ đó {e5}. Một khoảng ân hạn ngắn ở server có thể là lưới an toàn bổ sung, nhưng không thay được việc client chỉ làm mới một lần; đây là nhận định thiết kế, tùy chính sách bảo mật của từng hệ thống {e11}.
## Đánh đổi
- **Web Locks chỉ có trong secure context** {e1}. Môi trường HTTP thuần (một số môi trường test nội bộ) sẽ không có `navigator.locks`, cần phát hiện tính năng và có đường lui.
- **Khóa xếp hàng làm chậm tab vào sau** đúng bằng thời gian tab trước làm mới. Đừng giữ khóa trong khi chờ việc khác, như chờ người dùng bấm gì đó, vì mọi tab đang xếp hàng sẽ treo theo; đây là nhận định kinh nghiệm {e11}.
- **Mốc `refreshedAt` trong `localStorage`** đơn giản và không chứa bí mật, nhưng dựa vào đồng hồ của cùng một máy. Nếu app giữ access token trong bộ nhớ từng tab thay vì cookie, bạn phải chọn chỗ dùng chung để chuyền token mới, và mỗi chỗ có rủi ro riêng (ví dụ token trong `localStorage` đọc được bởi script bị chèn); đây là đánh đổi thiết kế, chưa kiểm {e11}.
- **Khi nào không cần làm:** app chỉ mở một tab, hoặc server không xoay vòng refresh token, thì làm mới trùng chỉ tốn thêm request chứ không đăng xuất ai {e5}.
## Câu đào sâu
- **Tab đang giữ khóa bị đóng giữa chừng, hoặc bị trình duyệt đóng băng, thì các tab khác có kẹt mãi không?** Đóng tab: đặc tả quy định khi tài liệu bị gỡ, khóa và yêu cầu khóa của nó bị kết thúc, nên tab kế tiếp được cấp khóa {e4}. Đóng băng thì khó hơn: tài liệu Page Lifecycle khuyên khi trang bị đóng băng phải nhả mọi Web Locks đang giữ, vì chúng có thể ảnh hưởng các tab khác cùng origin {e7}. Phía tab chờ, truyền `signal` của một `AbortController` để đặt thời hạn chờ {e1}. Hết hạn thì `request` bị từ chối với `AbortError` {e2}. Còn tùy chọn `steal` cướp khóa đang giữ {e1}. Nhưng `steal` có thể khiến hai tab cùng làm mới, đúng lỗi cần tránh, nên chỉ dùng làm lối thoát cuối cùng.
- **Gọi `/auth/refresh` thất bại giữa chừng thì sao?** Khóa được nhả khi callback kết thúc vì bất kỳ lý do gì, kể cả khi ném lỗi {e4}. Tab kế tiếp trong hàng vào khóa, thấy `refreshedAt` chưa đổi nên tự thử lại: hợp lý nếu lỗi là mạng chập chờn. Nếu server trả lỗi vì phiên đã bị thu hồi thì tab đó phát `logout` cho cả nhóm thay vì để từng tab thử lại lần lượt; đây là gợi ý thiết kế {e11}.
- **Vì sao tab gửi `logout` không nhận được tin của chính nó, và có cần sự kiện `storage` không?** Thuật toán `postMessage` của BroadcastChannel loại chính đối tượng gửi khỏi danh sách nhận {e6}. Nên tab gửi phải tự xử lý đăng xuất của mình. Sự kiện `storage` cũng vậy: không phát ở cửa sổ gây ra thay đổi, chỉ phát ở các cửa sổ khác cùng origin {e9}. Nó chỉ cần làm đường lui khi dữ liệu vốn đã nằm trong `localStorage`.
- **App được nhúng dưới dạng iframe trong trang của đối tác thì iframe đó có phối hợp được với tab mở trực tiếp không?** Không chắc. BroadcastChannel chỉ thông giữa các ngữ cảnh dùng cùng storage partition, và partition tính theo site cấp cao nhất, nên iframe trong trang đối tác không nghe được tab mở trực tiếp dù cùng origin {e3}. Web Locks cũng chỉ phối hợp trong phạm vi các agent dùng chung một storage bucket {e4}. Iframe đó phải tự làm mới riêng, và server phải chịu được việc này.
- **Có nên thay cả cơ chế bằng một tab "leader" duy nhất lo mọi việc làm mới?** Đó là mẫu [[Leader election]]: mỗi tab xin một khóa tên cố định, chỉ một tab thành công và làm leader {e1}. Cái giá là phải xử lý chuyển giao khi leader bị đóng hoặc đóng băng {e7}. Với bài toán làm mới token chỉ xảy ra vài phút một lần, khóa theo từng lần làm mới đơn giản hơn; đây là nhận định thiết kế {e11}.
## Trả lời mẫu 60 giây
Server đang xoay vòng refresh token: mỗi lần làm mới, token cũ bị vô hiệu, và nếu token cũ bị dùng lại thì server thu hồi cả phiên vì coi đó là dấu hiệu bị đánh cắp {e5}. Năm tab cùng gặp 401 nên cùng gửi một refresh token, bốn tab thua và người dùng bị đăng xuất. Tôi xác nhận bằng log server theo phiên và một test Playwright mở nhiều page trong cùng context {e8}. Cách sửa là bọc việc làm mới trong Web Locks để chỉ một tab giữ khóa, các tab khác xếp hàng {e1}. Trong khóa, tab đọc lại mốc làm mới dùng chung và bỏ qua nếu tab khác vừa làm xong, sau đó báo các tab bằng BroadcastChannel {e3}. Khóa tự nhả khi tab đóng hoặc callback lỗi, và tab chờ có thời hạn qua AbortSignal {e4} {e1}.
:::

:::en
# Five tabs open, the access token expires and four tabs get logged out: coordinating token refresh across tabs with Web Locks and BroadcastChannel
## Scenario
Problem statement: an admin SPA keeps the refresh token in an `HttpOnly` cookie, and the access token lives for 15 minutes {e10}. The server uses [[Refresh token rotation]]: each `POST /auth/refresh` issues a new refresh token and invalidates the old one. Each tab has an HTTP interceptor: on `401` it calls `/auth/refresh` itself and then resends the request.

Users often keep five tabs of the app open. Customer support reports that roughly every 15 minutes someone gets kicked back to the login page, usually in four of the five tabs {e10}. Server logs show several `/auth/refresh` requests carrying **the same** refresh token arriving almost at once; the first succeeds, the later ones are rejected and the whole session is revoked {e10}.
## Question
Why does opening several tabs log the user out, and how do you design token refresh so that only one tab calls the server and the other tabs reuse the result?
## Diagram
One tab holds the lock and refreshes; the other tabs wait for the lock and then see the work is done {e1}:

```mermaid
sequenceDiagram
  participant A as Tab A
  participant L as navigator.locks
  participant B as Tab B
  participant S as Server
  A->>L: request auth-refresh
  B->>L: request auth-refresh, has to queue
  L-->>A: grant lock
  A->>S: POST /auth/refresh with the old refresh token
  S-->>A: new cookie, old token invalidated
  A->>A: write refreshedAt to localStorage
  A-->>L: callback done, release lock
  L-->>B: grant lock
  B->>B: read refreshedAt, newer than its own failure
  B-->>L: no server call, release lock, resend request
```

Pick the tool by what the tabs need to coordinate:

```mermaid
flowchart TD
  Q["Several tabs need to coordinate"] --> T{"Purpose?"}
  T -->|"Only one tab may do the work"| WL["Web Locks"]
  T -->|"Announce an event: logout, refreshed"| BC["BroadcastChannel"]
  T -->|"Data already lives in localStorage"| SE["storage event"]
  WL --> R["Inside the lock: re-read shared state before acting"]
```
## How to approach it
**1. Measure.** Group server logs by session: for each forced logout, count the `/auth/refresh` requests carrying the same refresh token and the time between them. On the client, attach a tab id to a header on the refresh request so you know which tabs the requests came from; how you attach the id depends on the system, and this is an experience-based suggestion {e11}. Reproduce it with Playwright: each browser context is an isolated environment with its own localStorage, sessionStorage and cookies {e8}. So you must open several pages in **the same** context, since one context can host multiple pages and each page is a tab {e12}. Make a fake server return `401` to every page at once and count how many times `/auth/refresh` is called.

**2. Narrow it down.** Each tab refreshes on its own, so five tabs that hit `401` at nearly the same time send five requests with the same refresh token. With refresh token rotation, every refresh makes the server issue a new refresh token and invalidate the previous one {e5}. When it sees an invalidated refresh token presented again, the server cannot tell who sent it, so it revokes the active refresh token too, at the cost of forcing the legitimate user to authenticate again {e5}. That is exactly the symptom: the server is correctly defending against token theft, and the bug is on the client.

**3. Fix it: one tab does the work, the others reuse the result.**

- **Wrap the refresh in Web Locks.** While a lock is held, no other script in the same origin can acquire the lock with the same name {e1}. Other requests, from this tab or other tabs, are queued, and the first queued request is granted only when the lock is released {e1}. The lock is released automatically when the callback returns, so the callback is usually an async function and the lock is released only when everything inside it has finished {e1}.
- **Inside the lock, re-read the shared state before calling the server.** A tab that gets the lock later may have been waiting while the previous tab finished. Keep an `auth:refreshedAt` timestamp in `localStorage`: if it is newer than the moment this tab got its `401`, skip the server call and just resend the request. This timestamp is not a secret; the tokens stay in the `HttpOnly` cookie.
- **Tell the other tabs with [[BroadcastChannel]].** This API is meant for detecting user actions in other tabs of the same origin, such as logging in or out {e3}. Data sent over the channel is serialized with [[Structured clone]] {e3}. Use it to announce `refreshed` or `logout`, not as a lock.

```js
const bc = new BroadcastChannel('auth');

async function refreshOnce(failedAt) {
  await navigator.locks.request('auth-refresh', async () => {
    const last = Number(localStorage.getItem('auth:refreshedAt') ?? 0);
    if (last > failedAt) return; // another tab refreshed while we waited for the lock
    const res = await fetch('/auth/refresh', { method: 'POST', credentials: 'include' });
    if (!res.ok) throw new Error('refresh-failed'); // the lock is still released on throw
    localStorage.setItem('auth:refreshedAt', String(Date.now()));
    bc.postMessage({ type: 'refreshed' });
  });
}

bc.onmessage = (e) => {
  if (e.data.type === 'logout') location.assign('/login');
};
```

**4. Verify.** Run the Playwright test again: several pages in the same context, simultaneous `401`s, and assert that the fake server receives exactly one `/auth/refresh` and every page resends its request successfully. When you need to inspect lock state while debugging, `navigator.locks.query()` returns a snapshot of the held and pending locks for the origin {e1}. In production, track logouts caused by refresh token reuse: the number should drop to near 0; this is a self-defined operational metric, not a measured result {e11}.
## Trap: the obvious fix that is wrong
**Using a `refreshing` flag in `localStorage` as a lock.** Reading the flag and writing it are two separate steps, so two tabs can both read "nobody is doing it" and both do it; and if the tab holding the flag is closed abruptly, the flag stays stuck forever. This is reasoning about a common approach, without a repro {e11}. Web Locks let the browser manage the queue {e1}. The specification also says that when a document is unloaded (tab closed, navigated away), all of its locks and lock requests are terminated {e4}.

**Using only BroadcastChannel: tab A announces "refreshing" and the others wait for the message.** A message is not a lock: sending only queues a task for each receiving object, so tab B may already have sent its own request before A's message arrives {e6}. Two tabs that hit `401` at the same time still both send. BroadcastChannel is good for **announcing**, not for **mutual exclusion**.

**Asking the server to relax: let old refresh tokens be reused freely.** Revoking on reuse is how RFC 9700 stops an attacker who stole a token, and turning it off removes that protection {e5}. A short grace period on the server can be an extra safety net, but it does not replace the client refreshing only once; this is a design judgment that depends on each system's security policy {e11}.
## Trade-offs
- **Web Locks are only available in secure contexts** {e1}. A plain HTTP environment (some internal test setups) will not have `navigator.locks`, so you need feature detection and a fallback.
- **Queuing on the lock delays the later tabs** by exactly the time the first tab spends refreshing. Do not hold the lock while waiting for something else, such as a user click, because every queued tab hangs with it; this is an experience-based observation {e11}.
- **The `refreshedAt` timestamp in `localStorage`** is simple and holds no secret, but it relies on the clock of a single machine. If the app keeps the access token in each tab's memory instead of a cookie, you have to choose a shared place to pass the new token around, and each choice has its own risk (for example a token in `localStorage` can be read by injected script); this is a design trade-off, not checked {e11}.
- **When you do not need it:** if the app only runs in one tab, or the server does not rotate refresh tokens, duplicate refreshes only cost extra requests and log nobody out {e5}.
## Follow-up questions
- **If the tab holding the lock is closed mid-refresh, or frozen by the browser, are the other tabs stuck forever?** Closed: the specification says that when a document is unloaded, its locks and lock requests are terminated, so the next tab gets the lock {e4}. Frozen is harder: the Page Lifecycle guide says that when a page is frozen it should release any held Web Locks, because they can affect other open tabs in the same origin {e7}. On the waiting side, pass the `signal` of an `AbortController` to put a time limit on the wait {e1}. When it fires, `request` rejects with an `AbortError` {e2}. There is also the `steal` option, which takes over a held lock {e1}. But `steal` can make two tabs refresh at once, the very bug we are avoiding, so keep it as a last-resort escape hatch.
- **What if the call to `/auth/refresh` fails halfway?** The lock is released when the callback exits for any reason, including a throw {e4}. The next tab in the queue gets the lock, sees `refreshedAt` unchanged and tries again itself: reasonable if the failure was a flaky network. If the server rejects because the session was revoked, that tab should broadcast `logout` to the group instead of letting every tab retry in turn; this is a design suggestion {e11}.
- **Why does the tab that sends `logout` not receive its own message, and do you need the `storage` event?** The BroadcastChannel `postMessage` algorithm removes the sending object itself from the list of destinations {e6}. So the sending tab must handle its own logout. The `storage` event behaves the same way: it does not fire on the window that made the change, only on other windows of the same origin {e9}. It is only worth it as a fallback when the data already lives in `localStorage`.
- **If the app is embedded as an iframe in a partner's page, can that iframe coordinate with a tab opened directly?** Not necessarily. BroadcastChannel only connects contexts that use the same storage partition, and partitions are keyed by the top-level site, so the iframe in the partner page cannot hear the directly opened tab even though they share an origin {e3}. Web Locks also only coordinate among agents sharing a storage bucket {e4}. That iframe has to refresh on its own, and the server has to tolerate it.
- **Should you replace all this with a single "leader" tab that does every refresh?** That is the [[Leader election]] pattern: each tab requests a lock with a fixed name, only one succeeds and becomes the leader {e1}. The cost is handling the handover when the leader is closed or frozen {e7}. For a refresh that only happens every few minutes, a lock per refresh is simpler; this is a design judgment {e11}.
## 60-second model answer
The server rotates refresh tokens: each refresh invalidates the old token, and if an old token is presented again the server revokes the whole session because it treats that as a sign of theft {e5}. Five tabs hit 401 together and send the same refresh token, four of them lose and the user is logged out. I confirm it with server logs grouped by session and a Playwright test that opens several pages in one context {e8}. The fix is to wrap the refresh in Web Locks so only one tab holds the lock while the others queue {e1}. Inside the lock, a tab re-reads a shared refresh timestamp and skips the call if another tab just finished, then announces it over BroadcastChannel {e3}. The lock is released when a tab closes or the callback throws, and waiting tabs get a time limit through an AbortSignal {e4} {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API
  ghi-chu: MDN nói khi khóa được giữ thì không script nào khác cùng origin lấy được khóa cùng tên; request khác được xếp hàng, request đầu hàng chỉ được cấp khi khóa nhả; khóa tự nhả khi callback trả về nên callback thường là hàm async; mẫu leader election (chỉ một tab thành công); tùy chọn ifAvailable, steal, signal (đặt thời hạn chờ) và escape hatch chống deadlock; navigator.locks.query() xem trạng thái khóa của origin; chỉ có trong secure context.
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/LockManager/request
  ghi-chu: MDN nói request() trả về promise bị từ chối với AbortError khi tùy chọn signal tồn tại và bị abort.
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API
  ghi-chu: MDN nói BroadcastChannel thông giữa các ngữ cảnh dùng cùng storage partition, partition theo site cấp cao nhất nên iframe b.com nhúng trong a.com không nói chuyện được với trang b.com mở trực tiếp; dữ liệu tuần tự hóa bằng structured clone; dùng để phát hiện hành động ở tab khác như đăng nhập hay đăng xuất; close() ngắt kết nối và cho GC thu hồi.
- id: e4
  loai: nguon
  url: https://w3c.github.io/web-locks/
  ghi-chu: Đặc tả Web Locks nói phối hợp diễn ra trong phạm vi các agent dùng chung storage bucket; khi chạy unloading document cleanup steps thì kết thúc mọi khóa và yêu cầu khóa của agent đó; khóa được nhả khi callback kết thúc vì bất kỳ lý do gì, trả về hay ném lỗi.
- id: e5
  loai: nguon
  url: https://www.rfc-editor.org/rfc/rfc9700.txt
  ghi-chu: RFC 9700 (OAuth 2.0 Security Best Current Practice) mục 4.14.2 mô tả refresh token rotation - mỗi lần làm mới cấp refresh token mới và vô hiệu token cũ; khi token đã vô hiệu bị dùng lại, server không biết ai gửi nên thu hồi refresh token đang hoạt động, với cái giá là client hợp lệ phải xin cấp quyền lại.
- id: e6
  loai: nguon
  url: https://html.spec.whatwg.org/multipage/web-messaging.html
  ghi-chu: Đặc tả HTML, thuật toán postMessage của BroadcastChannel gửi tới các đối tượng BroadcastChannel khác cùng kênh, có bước "Remove this from destinations" (bỏ chính đối tượng gửi), rồi với mỗi đích thì queue a global task để phát sự kiện message.
- id: e7
  loai: nguon
  url: https://developer.chrome.com/docs/web-platform/page-lifecycle-api
  ghi-chu: Tài liệu Page Lifecycle khuyên khi trang chuyển sang frozen thì đóng kết nối có thể ảnh hưởng các tab khác cùng origin, trong đó có nhả mọi Web Locks đang giữ.
- id: e8
  loai: nguon
  url: https://playwright.dev/docs/browser-contexts
  ghi-chu: Playwright nói mỗi test có browser context riêng với local storage, session storage, cookie riêng.
- id: e9
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event
  ghi-chu: MDN nói sự kiện storage không phát ở cửa sổ gây ra thay đổi; với localStorage, nó phát ở mọi ngữ cảnh khác cùng origin, kể cả tab khác.
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu và log giả định để dựng tình huống (access token 15 phút, năm tab, bốn tab bị đăng xuất), không phải số đo thật.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và gợi ý thiết kế chưa kiểm bằng repro - gắn id tab vào request, cờ localStorage không nguyên tử và có thể kẹt, khoảng ân hạn ở server, không giữ khóa khi chờ việc khác, chỗ dùng chung để chuyền access token, phát logout khi phiên bị thu hồi, so sánh với leader election, chỉ số số lần bị đăng xuất.
- id: e12
  loai: nguon
  url: https://playwright.dev/docs/pages
  ghi-chu: Playwright nói mỗi browser context chứa được nhiều page, mỗi page là một tab hoặc popup trong context đó.
:::
