---
id: web-05
mang: trinh-duyet
tang: sau
tags: [service-worker, skip-waiting, cache-strategy, deploy, update-flow]
lien-quan: [js-23, web-04]
cap-nhat: 2026-12-14
---

:::vi
# Deploy xong mà người dùng vẫn chạy bản cũ nhiều ngày, thêm skipWaiting thì lỗi tải chunk: thiết kế luồng cập nhật Service Worker
## Tình huống
Đề bài: một SPA có [[Service Worker]] (SW) [[Precache]] app shell, gồm cả `index.html`, và dùng cache first cho mọi request, kể cả HTML. Sau mỗi lần deploy có hai loại báo lỗi:

- Người dùng để tab mở liên tục vẫn thấy giao diện cũ nhiều ngày, bấm F5 cũng không đổi.
- Sau một bản hotfix thêm `self.skipWaiting()` và `clients.claim()` vào sự kiện `install`, một nhóm người dùng gặp lỗi tải [[Chunk]] JS khi mở một màn hình chưa từng mở.

Một thành viên đề xuất: mỗi lần deploy đổi tên file thành `sw-v2.js`, `sw-v3.js` để "ép trình duyệt cập nhật".
## Câu hỏi
Vì sao bản SW mới không chạy, vì sao `skipWaiting()` lại sinh lỗi tải chunk, và bạn thiết kế luồng cập nhật thế nào? Đổi tên file SW có giúp gì không?
## Sơ đồ
Vòng đời một bản SW mới và chỗ nó bị kẹt {e1}:

```mermaid
stateDiagram-v2
  [*] --> Installing: điều hướng trong scope, script khác byte
  Installing --> Redundant: install lỗi, bản cũ vẫn chạy
  Installing --> Waiting: install xong
  Waiting --> Waiting: còn client do bản cũ kiểm soát, F5 chưa đủ
  Waiting --> Activating: không còn client cũ, hoặc skipWaiting
  Activating --> Activated: activate xong, dọn cache cũ
  Activated --> [*]
```

Luồng cập nhật có hỏi người dùng:

```mermaid
sequenceDiagram
  participant P as Trang
  participant B as Trình duyệt
  participant N as SW mới
  P->>B: điều hướng hoặc registration.update
  B->>N: tải sw.js khác byte, chạy install
  N-->>P: registration.waiting có giá trị
  P->>P: hiện banner Có bản mới
  P->>N: postMessage SKIP_WAITING khi người dùng bấm
  N->>N: self.skipWaiting
  B-->>P: sự kiện controllerchange
  P->>P: location.reload đúng một lần
```
## Cách xử lý
**1. Đo.** Trong DevTools, tab Application cho thấy SW mới đang ở trạng thái waiting {e1}. Ở production, ghi phiên bản SW và phiên bản bundle vào telemetry cho mỗi phiên, để biết bao nhiêu người đang chạy bản cũ và bao lâu; đây là đề xuất từ kinh nghiệm {e5}. Trong trang, `registration.waiting` cho biết có bản SW đang chờ hay không {e1}.

**2. Khoanh vùng.**

- **Kẹt ở waiting:** bản mới cài xong sẽ chờ tới khi bản cũ không còn kiểm soát client nào {e1}. Tải lại một tab không đủ, vì trang hiện tại chưa biến mất cho tới khi có response header của trang mới, nên trong lúc refresh bản cũ luôn còn kiểm soát một client {e1}. Phải đóng hoặc rời mọi tab đang dùng bản cũ {e1}.
- **HTML cache first:** bản cũ trả `index.html` cũ từ cache, nên tab kẹt cả vào HTML cũ. Workbox khuyên network first cho HTML để người dùng có mạng luôn nhận bản mới nhất, mất mạng thì dùng bản cache gần nhất {e2}.
- **Lỗi chunk sau `skipWaiting()`:** `skipWaiting()` làm SW mới có khả năng kiểm soát những trang đã tải bằng bản cũ; một số request của trang do SW cũ phục vụ, các request sau do SW mới phục vụ {e1}. Trang cũ xin chunk của bản cũ, mà `activate` của bản mới đã dọn cache cũ và server cũng có thể đã xóa file cũ, nên tải thất bại; đây là dạng [[Version skew]], phần suy luận về cache là nhận định kinh nghiệm {e5}.

**3. Sửa.**

- **Chiến lược theo loại tài nguyên:** HTML dùng network first {e2}. Asset tĩnh có hash trong tên dùng cache first, vì nó hợp với asset bất biến và vẫn có khi offline {e2}.
- **Không tự `skipWaiting()` trong `install`.** Hiện banner khi có `registration.waiting`; người dùng bấm thì gửi `postMessage`, SW gọi `skipWaiting()`. web.dev nêu đúng cách gọi `skipWaiting()` sau một thao tác của người dùng qua `postMessage()` {e1}. Trang nghe `controllerchange`, sự kiện phát khi SW kiểm soát trang thay đổi, rồi tải lại đúng một lần {e1}.
- **Phiên dài:** người dùng để trang mở lâu không tải lại thì gọi `registration.update()` định kỳ, ví dụ mỗi giờ {e1}.
- **Giữ asset bản trước một thời gian** khi dọn cache trong `activate`, và server cũng giữ file chunk cũ, để tab chưa tải lại vẫn chạy được; đây là nhận định kinh nghiệm {e5}.

```js
// sw.js: không skipWaiting trong install
self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

// trang
const reg = await navigator.serviceWorker.register('/sw.js');
if (reg.waiting) showUpdateBanner(reg.waiting);
reg.addEventListener('updatefound', () => {
  const w = reg.installing;
  w.addEventListener('statechange', () => {
    if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner(w);
  });
});
let reloaded = false;
navigator.serviceWorker.addEventListener('controllerchange', () => {
  if (!reloaded) { reloaded = true; location.reload(); }
});
setInterval(() => reg.update(), 60 * 60 * 1000);
```

**4. Kiểm lại.** Viết test end-to-end: cài bản 1, deploy bản 2, kiểm banner xuất hiện, bấm, trang chạy bản 2 và mở được màn hình dùng chunk mới mà không lỗi; đây là đề xuất, chưa chạy {e5}. Theo dõi phân bố phiên bản trong telemetry: tỉ lệ phiên chạy bản cũ phải giảm nhanh sau deploy {e5}. Lúc phát triển, tùy chọn Update on reload trong DevTools cho bản mới cài và bỏ qua waiting ở mỗi lần điều hướng {e1}. Không dùng nó làm bằng chứng cho hành vi ở production.
## Bẫy: cách sửa hiển nhiên mà sai
**Đổi URL file SW mỗi lần deploy.** web.dev nói rõ đừng làm vậy {e1}. `index.html` đăng ký `sw-v1.js`, và `sw-v1.js` phục vụ `index.html` từ cache; bạn sửa `index.html` để đăng ký `sw-v2.js`, nhưng người dùng không bao giờ nhận được nó vì `sw-v1.js` vẫn trả `index.html` cũ {e1}. Muốn cập nhật SW thì lại phải cập nhật SW trước {e1}. Cứ cập nhật script ở đúng vị trí cũ {e1}.

**`skipWaiting()` và `clients.claim()` làm khuôn mẫu.** Tác giả bài web.dev viết rằng thấy nhiều người coi `clients.claim()` là boilerplate nhưng chính ông hiếm khi dùng, vì nó chỉ có ý nghĩa ở lần tải đầu {e1}. Nếu việc trang được hai bản SW phục vụ có thể làm hỏng thứ gì thì đừng dùng `skipWaiting()` {e1}.
## Đánh đổi
- **Banner cần người dùng bấm:** người không bấm vẫn chạy bản cũ tới khi đóng hết tab, đó là cái giá của việc chỉ chạy một phiên bản tại một thời điểm, giống cách Chrome tải bản cập nhật ở nền nhưng chỉ áp dụng khi khởi động lại {e1}. Bản sửa bảo mật gấp thì có thể chấp nhận `skipWaiting()` kèm reload ngay; đây là nhận định kinh nghiệm {e5}.
- **Network first cho HTML** chậm hơn cache first khi mạng yếu, vì phải chờ mạng trước khi rơi về cache {e2}. Có thể thêm timeout ngắn rồi trả bản cache, đổi lại người dùng đôi khi thấy HTML cũ; đây là nhận định kinh nghiệm {e5}.
- **Reload tự động khi `controllerchange`** có thể làm mất dữ liệu đang nhập trong tab khác, vì mọi tab cùng nghe sự kiện này; nên lưu nháp trước khi reload, đây là nhận định kinh nghiệm {e5}.
## Câu đào sâu
- **Vì sao F5 không đủ?** Khi điều hướng, trang hiện tại chưa biến mất cho tới khi nhận được response header, nên trong lúc refresh bản SW cũ luôn còn kiểm soát một client {e1}.
- **HTTP cache của chính `sw.js` có làm chậm cập nhật không?** Phần lớn trình duyệt, gồm Chrome từ bản 68, mặc định bỏ qua header cache khi kiểm cập nhật script SW đã đăng ký, nhưng vẫn tôn trọng header cache với file nạp qua `importScripts()` {e1}. Tùy chọn `updateViaCache` đổi được hành vi đó: `'none'` thì không dùng HTTP cache cho cả script chính lẫn file import {e3}.
- **Bản mới precache một file bị 404 thì sao?** Bản mới có status lỗi như 404, parse lỗi, ném lỗi khi chạy hoặc reject trong `install` thì bị bỏ, còn bản hiện tại vẫn chạy {e1}. Không gây sập, nhưng người dùng kẹt ở bản cũ mà không ai biết nếu không có telemetry phiên bản {e5}.
- **Trình duyệt kiểm cập nhật SW khi nào?** Khi điều hướng tới trang trong scope, và khi có sự kiện chức năng như `push`, `sync` nếu chưa kiểm trong 24 giờ trước đó {e1}. Bản mới được coi là cập nhật khi khác byte với bản đang có {e1}.
- **Bật navigation preload thì cần lưu ý gì?** Phải dùng `event.preloadResponse`; nếu vẫn gọi `fetch(event.request)` thì điều hướng bị gửi hai lần {e4}.
## Trả lời mẫu 60 giây
Bản SW mới cài xong sẽ chờ tới khi bản cũ không còn kiểm soát tab nào, và F5 không đủ vì trang cũ còn sống trong lúc tải lại, nên người để tab mở cứ chạy bản cũ {e1}. Cache first cho HTML làm tình hình tệ hơn vì HTML cũ cũng bị giữ {e2}. Tôi đo bằng trạng thái waiting trong DevTools và telemetry phiên bản SW, bundle {e1} {e5}. Thêm skipWaiting vào install thì trang cũ bị SW mới phục vụ, xin chunk cũ đã bị dọn nên lỗi {e1}. Tôi sửa bằng network first cho HTML, cache first cho asset có hash, banner có bản mới gửi postMessage để skipWaiting, nghe controllerchange để reload một lần, và gọi update định kỳ {e1} {e2}. Đổi tên file SW là sai vì SW cũ cứ trả HTML cũ đăng ký file cũ {e1}. Đánh đổi là người không bấm banner vẫn chạy bản cũ lâu hơn {e1}.
:::

:::en
# After a deploy users run the old version for days, and adding skipWaiting causes chunk load errors: designing the Service Worker update flow
## Scenario
Problem statement: an SPA has a [[Service Worker]] (SW) that [[Precache]]s the app shell, including `index.html`, and uses cache first for every request, HTML included. After each deploy there are two kinds of reports:

- Users who keep a tab open all the time see the old UI for days, and pressing F5 changes nothing.
- After a hotfix that added `self.skipWaiting()` and `clients.claim()` in the `install` event, a group of users gets JS [[Chunk]] load errors when opening a screen they have not opened before.

A teammate proposes renaming the file to `sw-v2.js`, `sw-v3.js` on every deploy to "force the browser to update".
## Question
Why does the new SW not run, why does `skipWaiting()` cause chunk load errors, and how would you design the update flow? Does renaming the SW file help?
## Diagram
The lifecycle of a new SW version and where it gets stuck {e1}:

```mermaid
stateDiagram-v2
  [*] --> Installing: navigation in scope, byte-different script
  Installing --> Redundant: install fails, old version keeps running
  Installing --> Waiting: install done
  Waiting --> Waiting: clients still controlled by the old version, F5 not enough
  Waiting --> Activating: no old clients left, or skipWaiting
  Activating --> Activated: activate done, old caches cleaned
  Activated --> [*]
```

An update flow that asks the user:

```mermaid
sequenceDiagram
  participant P as Page
  participant B as Browser
  participant N as New SW
  P->>B: navigation or registration.update
  B->>N: fetch byte-different sw.js, run install
  N-->>P: registration.waiting is set
  P->>P: show a New version banner
  P->>N: postMessage SKIP_WAITING when the user clicks
  N->>N: self.skipWaiting
  B-->>P: controllerchange event
  P->>P: location.reload exactly once
```
## How to approach it
**1. Measure.** In DevTools, the Application tab shows the new SW in the waiting state {e1}. In production, log the SW version and bundle version for each session in telemetry, to know how many people run the old version and for how long; this is an experience-based proposal {e5}. In the page, `registration.waiting` tells you whether a SW version is waiting {e1}.

**2. Narrow it down.**

- **Stuck in waiting:** once installed, the new version waits until the old one controls zero clients {e1}. Reloading a tab is not enough, because the current page does not go away until the new page's response headers arrive, so during a refresh the old version always still controls a client {e1}. You have to close or navigate away from every tab using the old version {e1}.
- **Cache-first HTML:** the old version serves the old `index.html` from cache, so the tab is stuck on old HTML too. Workbox recommends network first for HTML so online users always get the most recent version and offline users get the latest cached one {e2}.
- **Chunk errors after `skipWaiting()`:** `skipWaiting()` means the new SW is likely controlling pages loaded with an older version; some of the page's requests were handled by the old SW and later ones by the new SW {e1}. The old page asks for old chunks, the new version's `activate` has cleaned the old cache and the server may have deleted the old files, so the load fails; this is a form of [[Version skew]], and the cache reasoning is an experience-based observation {e5}.

**3. Fix it.**

- **Strategy per resource type:** HTML uses network first {e2}. Static assets with a hash in the file name use cache first, because it suits immutable assets and keeps them available offline {e2}.
- **Do not `skipWaiting()` inside `install`.** Show a banner when `registration.waiting` is set; when the user clicks, send a `postMessage` and the SW calls `skipWaiting()`. web.dev describes exactly calling `skipWaiting()` after a user interaction via `postMessage()` {e1}. The page listens for `controllerchange`, which fires when the SW controlling the page changes, and reloads exactly once {e1}.
- **Long sessions:** if users keep the page open for a long time without reloading, call `registration.update()` on an interval, such as hourly {e1}.
- **Keep the previous version's assets for a while** when cleaning caches in `activate`, and keep old chunk files on the server, so tabs that have not reloaded still work; this is an experience-based observation {e5}.

```js
// sw.js: no skipWaiting in install
self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

// page
const reg = await navigator.serviceWorker.register('/sw.js');
if (reg.waiting) showUpdateBanner(reg.waiting);
reg.addEventListener('updatefound', () => {
  const w = reg.installing;
  w.addEventListener('statechange', () => {
    if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner(w);
  });
});
let reloaded = false;
navigator.serviceWorker.addEventListener('controllerchange', () => {
  if (!reloaded) { reloaded = true; location.reload(); }
});
setInterval(() => reg.update(), 60 * 60 * 1000);
```

**4. Verify.** Write an end-to-end test: install version 1, deploy version 2, check the banner appears, click it, and the page runs version 2 and opens a screen using a new chunk without errors; this is a proposal, not run {e5}. Watch the version distribution in telemetry: the share of sessions on the old version should drop quickly after a deploy {e5}. During development, the Update on reload option in DevTools installs the new version and skips waiting on every navigation {e1}. Do not use it as evidence of production behaviour.
## Trap: the obvious fix that is wrong
**Changing the SW URL on every deploy.** web.dev says plainly not to do this {e1}. `index.html` registers `sw-v1.js`, and `sw-v1.js` serves `index.html` from cache; you change `index.html` to register `sw-v2.js`, but users never get it because `sw-v1.js` keeps serving the old `index.html` {e1}. To update the SW you would first need to update the SW {e1}. Just update the script at its current location {e1}.

**`skipWaiting()` and `clients.claim()` as boilerplate.** The author of the web.dev article writes that many people include `clients.claim()` as boilerplate but he rarely does, because it only really matters on the very first load {e1}. If having a page served by two SW versions might break things, do not use `skipWaiting()` {e1}.
## Trade-offs
- **The banner needs a click:** users who never click stay on the old version until they close every tab, which is the price of running only one version at a time, similar to how Chrome downloads updates in the background but applies them only on restart {e1}. For an urgent security fix, `skipWaiting()` with an immediate reload may be acceptable; this is an experience-based observation {e5}.
- **Network first for HTML** is slower than cache first on a poor network, because it waits for the network before falling back to cache {e2}. You can add a short timeout and then serve the cached copy, at the cost of users sometimes seeing old HTML; this is an experience-based observation {e5}.
- **Auto reload on `controllerchange`** can lose in-progress input in another tab, because every tab listens for this event; save drafts before reloading, this is an experience-based observation {e5}.
## Follow-up questions
- **Why is F5 not enough?** During a navigation the current page does not go away until the response headers are received, so during a refresh the old SW always still controls a client {e1}.
- **Does the HTTP cache of `sw.js` itself slow updates?** Most browsers, including Chrome 68 and later, ignore caching headers by default when checking for updates of the registered SW script, but still respect caching headers for files loaded via `importScripts()` {e1}. The `updateViaCache` option changes that: `'none'` uses no HTTP cache for either the main script or its imports {e3}.
- **What if the new version precaches a file that returns 404?** A new worker with a non-ok status such as 404, a parse failure, an error during execution or a rejection during `install` is thrown away, and the current one remains active {e1}. Nothing crashes, but users stay on the old version without anyone noticing unless you have version telemetry {e5}.
- **When does the browser check for SW updates?** On a navigation to an in-scope page, and on functional events such as `push` and `sync` unless there has been an update check within the previous 24 hours {e1}. The new version counts as an update when it is byte-different from the current one {e1}.
- **What should you watch for when enabling navigation preload?** You must use `event.preloadResponse`; if you still call `fetch(event.request)`, navigations are requested twice {e4}.
## 60-second model answer
A newly installed SW waits until the old one controls no tabs, and F5 is not enough because the old page is still alive during the reload, so users who keep a tab open stay on the old version {e1}. Cache-first HTML makes it worse because the old HTML is kept too {e2}. I measure with the waiting state in DevTools and telemetry of SW and bundle versions {e1} {e5}. Adding skipWaiting in install lets the new SW serve old pages, which request old chunks that were cleaned up, so they fail {e1}. I fix it with network first for HTML, cache first for hashed assets, an update banner that sends postMessage to trigger skipWaiting, a single reload on controllerchange, and periodic update calls {e1} {e2}. Renaming the SW file is wrong because the old SW keeps serving old HTML that registers the old file {e1}. The trade-off is that users who ignore the banner stay on the old version longer {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/articles/service-worker-lifecycle
  ghi-chu: "web.dev Service worker lifecycle: bản mới chờ tới khi bản cũ kiểm soát 0 client, tải lại không đủ vì client chồng nhau khi refresh, phải đóng hoặc rời mọi tab; tab Application của DevTools cho thấy bản đang waiting; skipWaiting làm SW mới kiểm soát trang tải bằng bản cũ, nếu có thể làm hỏng thì đừng dùng; gọi skipWaiting sau thao tác người dùng qua postMessage; controllerchange; gọi update() định kỳ như mỗi giờ; không đổi URL SW (ví dụ sw-v1.js, sw-v2.js); clients.claim hay bị coi là boilerplate; kiểm cập nhật khi điều hướng trong scope và khi có push, sync nếu chưa kiểm trong 24 giờ; khác byte là bản mới; bản mới 404 hoặc reject trong install thì bị bỏ, bản cũ vẫn chạy; Chrome 68+ bỏ qua header cache cho script SW chính nhưng tôn trọng với importScripts; DevTools có Update on reload; so sánh với cách Chrome áp dụng bản cập nhật khi khởi động lại."
- id: e2
  loai: nguon
  url: https://developer.chrome.com/docs/workbox/caching-strategies-overview
  ghi-chu: "Workbox caching strategies: cache first hợp với asset tĩnh, nhất là asset có hash, có sẵn khi offline; network first đi mạng trước, offline thì dùng bản cache mới nhất, rất hợp cho HTML hoặc API khi muốn bản mới nhất lúc có mạng."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register
  ghi-chu: "MDN register(): tùy chọn updateViaCache với ba giá trị all, imports, none; none thì không dùng HTTP cache cho script chính lẫn file import."
- id: e4
  loai: nguon
  url: https://web.dev/blog/navigation-preload
  ghi-chu: "web.dev navigation preload: đừng bật navigation preload rồi quên dùng; dùng fetch(event.request) thay vì event.preloadResponse sẽ gửi request điều hướng hai lần."
- id: e5
  loai: chua-kiem
  ghi-chu: "Nhận định kinh nghiệm và đề xuất chưa chạy: telemetry phiên bản SW và bundle, lỗi chunk do cache cũ bị dọn và file cũ bị xóa trên server, giữ asset bản trước, test end-to-end luồng cập nhật, timeout cho network first, skipWaiting cho bản sửa bảo mật, mất dữ liệu đang nhập khi reload tự động."
:::
