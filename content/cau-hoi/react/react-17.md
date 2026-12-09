---
id: react-17
mang: react
tang: sau
tags: [react, suspense, use, data-fetching, cache-invalidation]
lien-quan: [react-15, react-16]
cap-nhat: 2026-12-07
---

:::vi
# Fallback nhấp nháy mãi với use(fetch(url)): promise nên được tạo ở Server Component, loader của router hay thư viện cache
## Tình huống
Giả sử đội chuyển trang chi tiết sản phẩm sang đọc dữ liệu bằng `use()` trong `<Suspense>`. Bản đầu viết `const product = use(fetch(url).then(r => r.json()))` ngay trong Client Component `ProductDetail`. Lên môi trường thử, trang chỉ hiện skeleton, skeleton nhấp nháy liên tục và nội dung không bao giờ hiện ra.

Đề bài cho thêm: API sản phẩm trả về trong khoảng 300 ms, và trang chi tiết là một chunk JS riêng tải bằng `React.lazy` mất khoảng 400 ms {e18}. Giá sản phẩm có thể bị admin sửa bất kỳ lúc nào, và sau khi sửa thì người đang xem phải thấy giá mới {e18}.
## Câu hỏi
Vì sao promise tạo trong render làm fallback hiện mãi? Promise nên được tạo ở đâu: Server Component, loader của router, hay một thư viện cache phía client? Khi dữ liệu đổi thì ai làm mất hiệu lực promise cũ, và mỗi lựa chọn ảnh hưởng thế nào tới waterfall?
## Sơ đồ
Vòng lặp khi promise được tạo trong render: mỗi lần promise xong, React render lại từ đầu và lại tạo promise mới {e1}.

```mermaid
flowchart LR
  R["Render ProductDetail"] --> F["fetch() tạo promise mới"]
  F --> U["use(promise) suspend"]
  U --> FB["Hiện fallback"]
  FB --> D["Promise xong"]
  D -->|"React render lại từ đầu, không giữ state"| R
```

Chọn nơi tạo promise, và ai làm mất hiệu lực nó khi dữ liệu đổi:

```mermaid
flowchart TD
  Q{"Dữ liệu cần ở đâu và đổi khi nào?"} --> SC["Server Component"]
  Q --> L["Loader của router"]
  Q --> C["Thư viện cache phía client"]
  SC --> SC1["Tải trên server lúc có request, giá trị phải serialize được"]
  SC1 --> SC2["Framework làm mới: revalidatePath, router.refresh"]
  L --> L1["Chạy lúc điều hướng, song song với tải code"]
  L1 --> L2["Router chạy lại loader sau action"]
  C --> C1["Cache theo key, dedupe request"]
  C1 --> C2["Tự gọi invalidate theo key"]
```
## Cách xử lý
**1. Đo.** Mở Network panel và lọc Fetch/XHR {e16}. Tải lại trang: cùng một URL `/api/products/42` bị gọi lặp đi lặp lại, đúng hình mà repro đo được {e17}. Rê chuột lên cột Initiator để xem stack trace dẫn tới request, nó chỉ thẳng vào hàm render của `ProductDetail` {e16}. Nếu cần nhìn phía React, ghi một trace ở Performance panel: Scheduler track của React Performance tracks có làn Suspense cho việc hiện fallback và hiện nội dung, nhưng chỉ có ở bản development và profiling {e15}.

**2. Khoanh vùng.** Tài liệu `use` nói thẳng: promise tạo trong render bị tạo lại ở mỗi lần render, khiến React hiện fallback lặp lại và nội dung không bao giờ xuất hiện {e1}. Lý do là sau mỗi lần suspend, React render lại từ đầu {e1}. Với component chưa mount lần nào, React không giữ bất kỳ state nào của lần render bị suspend {e2}. Repro đo đúng hình này: sau 10 lần response về, trang vẫn chỉ có fallback và đã gửi 12 request {e17}. Gắn thêm `.then(r => r.json())` cũng tạo promise mới ở mỗi lần render, kể cả khi hàm fetch bên trong đã được cache {e1}.

**3. Sửa: tạo promise một lần, ở ngoài render.** Tài liệu `use` nói lý tưởng là tạo promise trước khi render, trong event handler, route loader hoặc Server Component, rồi truyền xuống component gọi `use` {e1}. Ba nơi này khác nhau ở thời điểm bắt đầu tải, ràng buộc, và ai làm mất hiệu lực khi dữ liệu đổi:

- **Server Component.** Server Components có thể chạy trên web server lúc có request và đọc thẳng tầng dữ liệu mà không cần dựng API {e12}. Cách đơn giản nhất là `await` ngay chỗ tạo promise, nhưng khi đó cả phần cây bên dưới phải chờ theo {e1}. Muốn chỉ một phần chờ, truyền promise xuống làm prop và để Client Component đọc bằng `use` trong một `<Suspense>` {e1}. Giá trị resolve của promise đi từ Server Component sang Client Component phải serialize được {e1}. Danh sách kiểu serialize được có `Date`, `Map`, `Set` và Promise, nhưng không có instance của class tự định nghĩa hay hàm thường {e3}. Làm mất hiệu lực là việc của framework, ví dụ Next.js có `revalidatePath` để làm mất hiệu lực dữ liệu đã cache của một path {e13}. Next.js còn có `router.refresh()` để gửi request mới lên server, tải lại dữ liệu và render lại Server Components {e14}.
- **Loader của router.** Khi người dùng điều hướng giữa các route, [[Route loader]] được gọi trước khi component của route render {e5}. React khuyên prefetch dữ liệu trong loader của router hoặc trên server càng nhiều càng tốt, vì fetch trực tiếp trong component dễ tạo network waterfall {e4}. Repro có trang chi tiết lười tải: tạo promise trong component thì request dữ liệu chỉ bắt đầu lúc 400 ms ảo, khi code đã về, và trang hiện lúc 700 ms ảo {e17}. Tạo promise lúc điều hướng như một loader thì code và dữ liệu cùng bắt đầu lúc 0, trang hiện lúc 400 ms ảo {e17}. React Router chờ loader xong mới render component của route; dữ liệu không quan trọng thì trả promise chưa `await` để không chặn {e7}. Làm mất hiệu lực: khi một action xong, React Router tự chạy lại dữ liệu của mọi loader trên trang {e6}.
- **Thư viện cache phía client.** Cache theo key trả cùng một promise cho cùng một key, nên `use` đọc được giá trị đã resolve mà không suspend lại {e1}. Repro với cache theo key chỉ gửi 1 request, tức có [[Request deduplication]], và hiện nội dung lúc 300 ms ảo {e17}. Với TanStack Query, key phải serialize được bằng `JSON.stringify` và duy nhất cho dữ liệu của query {e9}. Làm mất hiệu lực bằng `invalidateQueries`: query bị đánh dấu là cũ và được tải lại nếu đang được render {e8}. Cache tự viết theo kiểu trong tài liệu `use` giữ promise theo URL để dùng lại qua các lần render, và `use` gặp promise có `status` là `'rejected'` thì ném `reason` {e1}. Lỗi đó đi tới Error Boundary gần nhất, nên bọc component gọi `use` trong một Error Boundary {e1}. Muốn thử lại thì phải xóa entry bị reject rồi fetch mới, như hàm `refetchData` trong tài liệu xóa entry cũ và bắt đầu fetch mới cùng URL {e1}.

**4. Làm mất hiệu lực khi giá đổi.** Đây là bài toán [[Cache invalidation]]: cache không tự biết dữ liệu trên server đã đổi. Repro cho thấy sau khi giá trên server đổi, render lại vẫn hiện "giá 100" vì `use` đọc lại promise cũ đã resolve {e17}. Tài liệu `use` hướng dẫn: xóa entry trong cache, bắt đầu fetch mới trong `startTransition`, lưu promise mới vào state; trong lúc chờ, React giữ nội dung cũ vì cập nhật nằm trong Transition {e1}. Repro xác nhận: có transition thì vẫn hiện "giá 100" trong lúc chờ rồi đổi sang "giá 120", không có transition thì React ẩn nội dung cũ và hiện fallback {e17}. Điều này khớp tài liệu Suspense: nội dung đã hiện mà suspend lại thì fallback quay lại, trừ khi cập nhật đến từ `startTransition` hoặc `useDeferredValue` {e2}. Vì giá cũ vẫn nằm trên màn hình trong lúc chờ, hãy báo cho người dùng biết: `isPending` trả về từ `useTransition` dùng để cho biết một Transition đang chạy {e21}. Ví dụ làm mới trong tài liệu `use` dùng `isPending` để khóa nút và làm mờ nội dung trong lúc tải lại {e1}; ở đây là làm mờ giá và khóa nút mua.

**5. Kiểm lại.** Tải lại với Network panel: mỗi URL sản phẩm chỉ còn một request, và Initiator chỉ vào loader hoặc hàm cache thay vì hàm render {e16}. Thêm một test giống repro, đếm số request và kiểm request dữ liệu bắt đầu cùng lúc với request tải code {e17}. Kiểm cả phần làm mất hiệu lực: sau khi đổi giá, Network panel phải có đúng một request mới cho URL đó và Initiator chỉ vào hàm làm mới chứ không phải hàm render {e16}. Màn hình phải đổi sang giá mới mà không hiện lại fallback, như biến thể có transition trong repro {e17}.
## Bẫy: cách sửa hiển nhiên mà sai
**Bọc bằng `useMemo` hoặc `useState` ngay trong component đang suspend.** Phản xạ hay gặp là "promise bị tạo lại thì memo nó lại" {e19}. Nhưng React không giữ state nào cho lần render bị suspend trước khi component mount lần đầu {e2}. Repro với `useMemo(() => fetch(...), [])` trong chính component đó vẫn kẹt ở fallback và cũng gửi 12 request sau 10 lần response về {e17}.

**Chuyển fetch về `useEffect` cho "chắc ăn".** Hết vòng lặp, nhưng Suspense không phát hiện được dữ liệu fetch trong Effect hay event handler {e2}. Vậy là mất luôn fallback của Suspense và quay về waterfall: fetch trực tiếp trong component dễ tạo network waterfall {e4}.

**Tự viết một `Map` ở module rồi coi như xong.** Hết vòng lặp, nhưng cache không có cơ chế làm mất hiệu lực thì người dùng thấy giá cũ mãi, repro cho thấy render lại vẫn là "giá 100" sau khi server đã đổi {e17}. React cũng nhắc framework hỗ trợ Suspense thường có sẵn cơ chế cache và làm mất hiệu lực, nên ưu tiên giải pháp tải dữ liệu của framework {e1}.
## Đánh đổi
- **Server Component.** Không nên chọn khi dự án không chạy trên framework hỗ trợ React Server Components: các API bên dưới để dựng bundler hay framework cho Server Components không theo semver và có thể vỡ giữa các bản minor của React 19.x {e12}. Dữ liệu cần class instance hay hàm thường phải đổi sang dạng serialize được trước khi gửi xuống client {e3}. `cache` của React chỉ dùng cho Server Components và bị React làm mất hiệu lực ở mỗi request, nên nó dedupe trong một request chứ không thay được cache phía client {e11}.
- **Loader của router.** Dữ liệu gắn với điều hướng: loader được gọi khi chuyển route {e5}, và React Router tự tải lại sau action {e6}. Dữ liệu đổi mà không có điều hướng hay action (ví dụ admin sửa giá từ máy khác) thì vẫn cần một cách làm mới khác, như polling hay thư viện cache {e20}. Loader `await` mọi thứ thì chặn cả route, nên phải tách dữ liệu không quan trọng ra thành promise trả về chưa `await` {e7}.
- **Thư viện cache.** Được dedupe và invalidate theo key, nhưng thêm một phụ thuộc, và key phải được thiết kế để serialize được và duy nhất cho dữ liệu {e9}. Nếu promise được lấy từ cache ngay bên trong component, request vẫn chỉ bắt đầu khi component render, nên không gỡ được waterfall với code-splitting {e17}. Thư viện có thể gắn vào loader của router để prefetch sớm hơn {e4}. Cache giữ dữ liệu theo key cần chính sách dọn entry, nếu không nó giữ dữ liệu của mọi sản phẩm đã xem: TanStack Query đặt hẹn giờ dọn bằng `gcTime` khi query không còn instance nào đang dùng, mặc định 5 phút {e22}. Cache tự viết kiểu `Map` ở module thì phải tự lo việc này.
- **Preload lúc hover.** Dữ liệu chỉ cần sau một cú hover hay click (popover, tooltip) vẫn dùng được `use` + Suspense: gọi hàm cache trong event handler lúc hover để bắt đầu tải sớm, và vì promise đã nằm trong cache nên dữ liệu có thể đã có sẵn khi người dùng bấm {e1}. Cái giá là không hover trước thì bấm vẫn hiện fallback tải {e1}.
## Câu đào sâu
- **Vì sao `useMemo` không cứu được?** Vì component suspend trước khi mount lần đầu thì React không giữ state của lần render đó {e2}. Repro với `useMemo` vẫn kẹt ở fallback {e17}. Promise phải sống ở ngoài component đang suspend: cache ở module, state của component cha đã mount, loader hoặc server {e1}. Biến thể invalidate của repro giữ promise trong state của component cha và hiện được nội dung {e17}.
- **Hai `use()` trong cùng một component có chạy song song không?** Không, nếu promise được tạo lười. Repro cho thấy request thứ hai chỉ bắt đầu khi promise thứ nhất xong, đủ dữ liệu lúc 800 ms ảo thay vì 500 ms ảo khi tạo cả hai trước khi render {e17}. Tài liệu TanStack Query cảnh báo đúng chuyện này với nhiều `useSuspenseQuery` trong một component và khuyên dùng `useSuspenseQueries` {e10}.
- **Có thể truyền `Date`, `Map` hay một instance của class `Money` từ Server Component xuống không?** `Date` và `Map` thì được vì nằm trong danh sách kiểu serialize được {e3}. Instance của class tự định nghĩa thì không, phải chuyển thành object thuần trước {e3}.
- **Dùng `cache` của React làm cache phía client được không?** Không. `cache` chỉ dùng cho Server Components và bị làm mất hiệu lực ở mỗi request của server {e11}.
- **Admin sửa giá thì ai cập nhật màn hình người đang xem?** Với loader, React Router tự chạy lại loader sau action {e6} và gọi loader khi điều hướng {e5}, nhưng thay đổi từ máy khác không kích hoạt cái nào. Muốn làm mới định kỳ, `useRevalidator` của React Router dùng để revalidate dữ liệu trang vì lý do ngoài mutation thông thường, như window focus hay polling theo chu kỳ {e23}. Người xem ở máy khác cần polling hoặc tải lại chủ động; đó là quyết định thiết kế, không phải việc của `use` {e20}. Với thư viện cache, gọi `invalidateQueries` thì query đang render được tải lại nền {e8}. Với Server Component trên Next.js, gọi `revalidatePath` trong Server Function sau khi sửa dữ liệu {e13}.
- **Trong lúc refetch trong transition, màn hình vẫn hiện giá 100 dù server đã là 120. Người dùng bấm mua đúng lúc đó thì sao?** Dùng `isPending` của `useTransition` để báo đang tải lại {e21}, như ví dụ trong tài liệu `use` khóa nút và làm mờ nội dung khi `isPending` {e1}. Nút mua bị khóa nên không gửi được đơn với giá đang hiển thị lỗi thời. Dù vậy, giá đúng phải do server kiểm lại lúc đặt hàng, vì giao diện có thể cũ ngay cả khi không có transition nào đang chạy {e24}.
- **Nếu lần refetch đó lỗi thì sao?** Promise mới bị reject vẫn đi tới Error Boundary gần nhất như mọi promise đọc bằng `use` {e1}. Thử lại theo cùng cách: xóa entry rồi fetch mới {e1}.
- **API trả 500 và cache theo key đã giữ promise bị reject thì sao?** Promise bị reject truyền lỗi tới Error Boundary gần nhất, nên bọc component gọi `use` trong một Error Boundary để hiện fallback lỗi {e1}. Cache trong tài liệu `use` giữ promise theo URL, và khi `status` là `'rejected'` thì `use` ném `reason`, nên entry đó còn nằm trong cache thì mỗi lần đọc lại vẫn ném lỗi {e1}.
- **Vậy ai xóa entry để thử lại?** Ví dụ trong tài liệu `use` có Error Boundary hiện nút "Try again", lần đầu fetch bị reject và lần thử lại thành công {e1}. Nút đó gọi `refetchData`, hàm xóa entry cũ và bắt đầu fetch mới cùng URL, rồi lưu promise mới vào state trong `startTransition` {e1}.
## Trả lời mẫu 60 giây
Fallback nhấp nháy mãi vì promise được tạo trong render: sau mỗi lần suspend, React render lại từ đầu, không giữ state, nên lại tạo promise mới {e1}. Network panel cho thấy cùng một URL bị gọi lặp, Initiator chỉ vào hàm render {e16}. Cách sửa là tạo promise một lần ở ngoài render. Server Component tải trên server lúc có request {e12}, nhưng giá trị phải serialize được {e3}. Loader của router chạy lúc điều hướng {e5}, song song với tải code {e17}, và router tự tải lại sau action {e6}. Thư viện cache cho dedupe và invalidate theo key, nhưng đọc lười trong component thì chờ component đó render {e17}. Bẫy là bọc `useMemo` trong component đang suspend, vì React bỏ state đó {e2}. Với đề này tôi chọn loader, có gắn thư viện cache vào loader {e4}, và khi giá đổi thì xóa entry cache rồi fetch lại trong transition {e1}.
:::

:::en
# A fallback that flickers forever with use(fetch(url)): should the promise come from a Server Component, a router loader, or a caching library
## Scenario
Suppose the team moves the product detail page to reading data with `use()` inside `<Suspense>`. The first version writes `const product = use(fetch(url).then(r => r.json()))` directly in the Client Component `ProductDetail`. On the staging environment the page only shows a skeleton, the skeleton keeps flickering, and the content never appears.

The problem statement adds: the product API responds in about 300 ms, and the detail page is a separate JS chunk loaded with `React.lazy` that takes about 400 ms {e18}. An admin can change a product's price at any time, and people viewing the page must see the new price afterwards {e18}.
## Question
Why does a promise created during render make the fallback show forever? Where should the promise be created: a Server Component, a router loader, or a client-side caching library? When the data changes, who invalidates the old promise, and how does each choice affect waterfalls?
## Diagram
The loop when the promise is created during render: each time the promise settles, React renders again from scratch and creates another promise {e1}.

```mermaid
flowchart LR
  R["Render ProductDetail"] --> F["fetch() creates a new promise"]
  F --> U["use(promise) suspends"]
  U --> FB["Show fallback"]
  FB --> D["Promise settles"]
  D -->|"React re-renders from scratch, no state kept"| R
```

Choosing where to create the promise, and who invalidates it when the data changes:

```mermaid
flowchart TD
  Q{"Where is the data needed and when does it change?"} --> SC["Server Component"]
  Q --> L["Router loader"]
  Q --> C["Client-side caching library"]
  SC --> SC1["Loads on the server during the request, value must be serializable"]
  SC1 --> SC2["Framework refreshes it: revalidatePath, router.refresh"]
  L --> L1["Runs on navigation, in parallel with loading code"]
  L1 --> L2["Router re-runs loaders after an action"]
  C --> C1["Cache by key, dedupes requests"]
  C1 --> C2["You call invalidate by key"]
```
## How to approach it
**1. Measure.** Open the Network panel and filter by Fetch/XHR {e16}. Reload: the same URL `/api/products/42` is requested over and over, the same shape the repro measures {e17}. Hover the Initiator column to see the stack trace leading up to the request, and it points straight at the render function of `ProductDetail` {e16}. To see React's side, record a trace in the Performance panel: the Scheduler track of React Performance tracks has a Suspense lane for showing fallbacks and revealing content, but only in development and profiling builds {e15}.

**2. Narrow it down.** The `use` docs say it plainly: promises created during render are recreated on every render, which makes React show the fallback repeatedly and prevents the content from appearing {e1}. The reason is that after each suspension React retries rendering from scratch {e1}. For a component that has never mounted, React does not preserve any state from the suspended render {e2}. The repro measures exactly this: after 10 responses arrive, the page still shows only the fallback and has sent 12 requests {e17}. Adding `.then(r => r.json())` also creates a new promise on every render, even if the inner fetch function is cached {e1}.

**3. Fix: create the promise once, outside render.** The `use` docs say that ideally promises are created before rendering, in an event handler, a route loader or a Server Component, and passed down to the component that calls `use` {e1}. These three places differ in when loading starts, what constraints apply, and who invalidates the data when it changes:

- **Server Component.** Server Components can run on a web server during a request and read the data layer directly without building an API {e12}. The simplest option is to `await` where the promise is created, but then the whole subtree below has to wait too {e1}. To make only part of the tree wait, pass the promise down as a prop and let a Client Component read it with `use` inside a `<Suspense>` {e1}. The resolved value of a promise going from a Server Component to a Client Component must be serializable {e1}. The list of serializable types includes `Date`, `Map`, `Set` and Promises, but not instances of your own classes or plain functions {e3}. Invalidation is the framework's job, for example Next.js has `revalidatePath` to invalidate cached data for a path {e13}. Next.js also has `router.refresh()` to make a new request to the server, re-fetch data and re-render Server Components {e14}.
- **Router loader.** As the user navigates between routes, a [[Route loader]] is called before the route component renders {e5}. React recommends prefetching data in router loaders or on the server as much as possible, because fetching directly in components easily creates network waterfalls {e4}. The repro has a lazily loaded detail page: creating the promise in the component means the data request only starts at 400 virtual ms, once the code has arrived, and the page appears at 700 virtual ms {e17}. Creating the promise on navigation like a loader means code and data both start at 0 and the page appears at 400 virtual ms {e17}. React Router awaits loaders before rendering the route component; for non-critical data, return an unawaited promise so it does not block {e7}. Invalidation: when an action completes, React Router revalidates all loader data on the page {e6}.
- **Client-side caching library.** A cache by key returns the same promise for the same key, so `use` reads the resolved value without suspending again {e1}. The repro with a cache by key sends only 1 request, which is [[Request deduplication]], and shows the content at 300 virtual ms {e17}. With TanStack Query, the key must be serializable with `JSON.stringify` and unique to the query's data {e9}. Invalidate with `invalidateQueries`: the query is marked as stale and refetched if it is currently rendered {e8}. A hand-written cache like the one in the `use` docs stores the promise by URL so the same instance is reused across renders, and when `use` sees a promise whose `status` is `'rejected'` it throws `reason` {e1}. That error goes to the nearest Error Boundary, so wrap the component that calls `use` in an Error Boundary {e1}. To retry you have to clear the rejected entry and fetch again, the way `refetchData` in the docs clears the old cache entry and starts a new fetch at the same URL {e1}.

**4. Invalidate when the price changes.** This is a [[Cache invalidation]] problem: a cache does not know by itself that the data on the server has changed. The repro shows that after the server price changes, a re-render still shows "giá 100" because `use` reads the old, already resolved promise {e17}. The `use` docs describe the fix: clear the cache entry, start a new fetch inside `startTransition`, and store the new promise in state; while it is pending, React keeps the existing content because the update is inside a Transition {e1}. The repro confirms it: with a transition, "giá 100" stays visible while waiting and then changes to "giá 120", and without a transition React hides the old content and shows the fallback {e17}. This matches the Suspense docs: content that was shown and then suspends again brings the fallback back, unless the update came from `startTransition` or `useDeferredValue` {e2}. Because the old price stays on screen while waiting, tell the user: the `isPending` value returned by `useTransition` is there to indicate that a Transition is in progress {e21}. The refresh example in the `use` docs uses `isPending` to disable the button and dim the content while reloading {e1}; here that means dimming the price and disabling the buy button.

**5. Verify.** Reload with the Network panel open: each product URL now has a single request, and Initiator points at the loader or cache function instead of the render function {e16}. Add a test like the repro that counts requests and checks that the data request starts together with the code request {e17}. Verify the invalidation too: after changing the price, the Network panel must show exactly one new request for that URL, with Initiator pointing at the refresh function rather than the render function {e16}. The screen must switch to the new price without showing the fallback again, like the transition variant in the repro {e17}.
## Trap: the obvious fix that is wrong
**Wrapping it in `useMemo` or `useState` inside the suspending component.** The common reflex is "the promise is recreated, so memoize it" {e19}. But React does not preserve any state for a render that suspended before the component mounted for the first time {e2}. The repro with `useMemo(() => fetch(...), [])` in that same component still gets stuck on the fallback and also sends 12 requests after 10 responses {e17}.

**Moving the fetch back into `useEffect` "to be safe".** The loop is gone, but Suspense does not detect data fetched inside an Effect or event handler {e2}. So you lose the Suspense fallback and go back to waterfalls: fetching directly in components easily creates network waterfalls {e4}.

**Writing a module-level `Map` and calling it done.** The loop is gone, but a cache with no invalidation shows the old price forever, and the repro shows a re-render still at "giá 100" after the server has changed it {e17}. React also notes that Suspense-enabled frameworks usually ship their own caching and invalidation, so prefer the framework's data fetching solution {e1}.
## Trade-offs
- **Server Component.** Do not pick it when the project does not run on a framework that supports React Server Components: the underlying APIs for building a Server Components bundler or framework do not follow semver and may break between React 19.x minors {e12}. Data that needs class instances or plain functions has to be converted to a serializable form before it goes to the client {e3}. React's `cache` is only for Server Components and React invalidates it for each request, so it dedupes within one request and cannot replace a client-side cache {e11}.
- **Router loader.** The data is tied to navigation: loaders are called when the route changes {e5}, and React Router reloads them after actions {e6}. Data that changes without a navigation or action (for example an admin editing the price from another machine) still needs another refresh mechanism, such as polling or a caching library {e20}. A loader that awaits everything blocks the whole route, so non-critical data has to be split out as an unawaited promise {e7}.
- **Caching library.** You get dedupe and invalidation by key, but you add a dependency, and keys must be designed to be serializable and unique to the data {e9}. If the promise is read from the cache inside the component, the request still only starts when the component renders, so it does not remove the waterfall with code-splitting {e17}. The library can be wired into router loaders to prefetch earlier {e4}. A cache that keeps data by key needs an eviction policy, or it holds the data of every product ever viewed: TanStack Query sets a garbage collection timeout with `gcTime` once a query has no active instances, 5 minutes by default {e22}. A hand-written module-level `Map` has to handle this itself.
- **Preloading on hover.** Data that is only needed after a hover or click (popovers, tooltips) can still use `use` + Suspense: call the cache function in the hover event handler to start loading early, and because the promise is already in the cache, the data may be available by the time the user clicks {e1}. The cost is that clicking without hovering first still shows the loading fallback {e1}.
## Follow-up questions
- **Why does `useMemo` not help?** Because when a component suspends before its first mount, React does not keep the state of that render {e2}. The repro with `useMemo` is still stuck on the fallback {e17}. The promise has to live outside the suspending component: a module cache, state in a parent that has mounted, a loader or the server {e1}. The repro's invalidation variant keeps the promise in a parent component's state and does show the content {e17}.
- **Do two `use()` calls in the same component run in parallel?** Not if the promises are created lazily. The repro shows the second request only starts after the first promise settles, with all data ready at 800 virtual ms instead of 500 virtual ms when both are created before rendering {e17}. The TanStack Query docs warn about exactly this with several `useSuspenseQuery` calls in one component and recommend `useSuspenseQueries` {e10}.
- **Can you pass a `Date`, a `Map` or an instance of a `Money` class from a Server Component?** `Date` and `Map` are fine because they are on the list of serializable types {e3}. An instance of your own class is not, so convert it to a plain object first {e3}.
- **Can React's `cache` be used as a client-side cache?** No. `cache` is only for Server Components and is invalidated for each server request {e11}.
- **When an admin edits the price, who updates the screen of someone viewing it?** With loaders, React Router re-runs loaders automatically after an action {e6} and calls loaders on navigation {e5}, but a change made from another machine triggers neither. For periodic refreshes, React Router's `useRevalidator` revalidates the page data for reasons outside normal data mutations, such as window focus or polling on an interval {e23}. A viewer on another machine needs polling or an explicit reload; that is a design decision, not something `use` does {e20}. With a caching library, calling `invalidateQueries` refetches the rendered query in the background {e8}. With Server Components on Next.js, call `revalidatePath` in a Server Function after updating the data {e13}.
- **While refetching inside a transition, the screen still shows price 100 although the server already has 120. What if the user clicks buy right then?** Use `isPending` from `useTransition` to show that a reload is in progress {e21}, the way the example in the `use` docs disables the button and dims the content while `isPending` {e1}. With the buy button disabled, no order can be sent with the stale price on screen. Even so, the server must re-check the price when the order is placed, because the UI can be stale even when no transition is running {e24}.
- **What if that refetch fails?** The new rejected promise still goes to the nearest Error Boundary, like any promise read with `use` {e1}. Retry the same way: clear the entry and fetch again {e1}.
- **What if the API returns 500 and the cache by key is holding a rejected promise?** A rejected promise propagates to the nearest Error Boundary, so wrap the component that calls `use` in an Error Boundary to show an error fallback {e1}. The cache in the `use` docs stores the promise by URL, and when `status` is `'rejected'` `use` throws `reason`, so as long as that entry stays in the cache every read throws again {e1}.
- **So who clears the entry to retry?** The example in the `use` docs has an Error Boundary with a "Try again" button, where the first fetch rejects and the retry succeeds {e1}. The button calls `refetchData`, which clears the old cache entry and starts a new fetch at the same URL, and stores the new promise in state inside `startTransition` {e1}.
## 60-second model answer
The fallback flickers forever because the promise is created during render: after each suspension React re-renders from scratch without keeping state, so it creates another promise {e1}. The Network panel shows the same URL repeating, with Initiator pointing at render {e16}. The fix: create the promise once, outside render. A Server Component loads on the server during the request {e12}, but the value must be serializable {e3}. A router loader runs on navigation {e5}, in parallel with loading code {e17}, and it reloads after actions {e6}. A caching library dedupes and invalidates by key, but read lazily inside a component it waits for that render {e17}. The trap is `useMemo` inside the suspending component, because React discards that state {e2}. Here I would use a loader wired to the caching library {e4}, and on a price change clear the entry and refetch inside a transition {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/use
  ghi-chu: "Tài liệu use (React 19.3). Pitfall: promise tạo trong render bị tạo lại mỗi lần render, React hiện fallback lặp lại và nội dung không xuất hiện; sau mỗi lần suspend React render lại từ đầu; thêm .then cũng tạo promise mới dù fetchData đã cache. Lý tưởng là tạo promise trước khi render (event handler, route loader, Server Component); fetch lười trong render làm trễ request và có thể tạo waterfall. Cache trả cùng promise cho cùng URL thì use đọc giá trị đồng bộ. Re-fetch: xóa entry cache, fetch mới trong startTransition, lưu promise vào state, React giữ nội dung cũ vì nằm trong Transition. Framework hỗ trợ Suspense thường có cơ chế cache và invalidation riêng. Server Component: await ngay chỗ tạo thì cây bên dưới chờ theo, truyền promise xuống thì chỉ phần đọc nó chờ; giá trị resolve phải serializable. Preload lúc hover."
- id: e2
  loai: nguon
  url: https://react.dev/reference/react/Suspense
  ghi-chu: "Tài liệu Suspense. Suspense không phát hiện dữ liệu fetch trong Effect hay event handler; React không giữ state của lần render bị suspend trước khi mount lần đầu và render lại từ đầu; nội dung đã hiện mà suspend lại thì fallback quay lại trừ khi cập nhật đến từ startTransition hoặc useDeferredValue; framework hỗ trợ Suspense giữ cache promise và gọi use."
- id: e3
  loai: nguon
  url: https://react.dev/reference/rsc/use-client
  ghi-chu: "Mục Serializable types. Prop từ Server Component sang Client Component phải serializable; danh sách gồm primitive, Array, Map, Set, Date, object thuần, Server Function, JSX, Promise; không hỗ trợ hàm thường không phải Server Function, class, instance của class (trừ built-in đã kể)."
- id: e4
  loai: nguon
  url: https://react.dev/learn/build-a-react-app-from-scratch
  ghi-chu: "Mục Data Fetching. Thư viện tải dữ liệu có thể gắn vào routing loaders để pre-fetch sớm hơn; fetch trực tiếp trong component dễ chậm vì network request waterfalls, nên khuyên prefetch trong router loaders hoặc trên server càng nhiều càng tốt."
- id: e5
  loai: nguon
  url: https://reactrouter.com/start/data/data-loading
  ghi-chu: "React Router: khi người dùng điều hướng giữa các route, loader được gọi trước khi component của route render."
- id: e6
  loai: nguon
  url: https://reactrouter.com/start/data/actions
  ghi-chu: "React Router: khi action xong, mọi dữ liệu loader trên trang được revalidate để giao diện khớp dữ liệu mà không cần viết thêm code."
- id: e7
  loai: nguon
  url: https://reactrouter.com/how-to/suspense
  ghi-chu: "React Router chờ loader xong mới render component của route; với dữ liệu không quan trọng, trả promise thay vì await trong loader để không chặn."
- id: e8
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/query-invalidation
  ghi-chu: "TanStack Query: invalidateQueries đánh dấu query là stale và nếu query đang được render bằng useQuery hay hook liên quan thì được refetch nền."
- id: e9
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/query-keys
  ghi-chu: "TanStack Query: query key dùng được miễn là serialize được bằng JSON.stringify và duy nhất cho dữ liệu của query."
- id: e10
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/request-waterfalls
  ghi-chu: "TanStack Query: nhiều useSuspenseQuery trong một component chạy nối tiếp, mỗi cái một roundtrip; sửa bằng useSuspenseQueries."
- id: e11
  loai: nguon
  url: https://react.dev/reference/react/cache
  ghi-chu: "cache chỉ dùng với React Server Components; React làm mất hiệu lực cache của mọi hàm memo ở mỗi request của server."
- id: e12
  loai: nguon
  url: https://react.dev/reference/rsc/server-components
  ghi-chu: "Server Components có thể chạy trên web server lúc có request, truy cập tầng dữ liệu không cần dựng API; API bên dưới để dựng bundler hay framework cho RSC không theo semver và có thể vỡ giữa các bản minor 19.x."
- id: e13
  loai: nguon
  url: https://nextjs.org/docs/app/api-reference/functions/revalidatePath
  ghi-chu: "Next.js: revalidatePath làm mất hiệu lực dữ liệu đã cache theo yêu cầu cho một path; gọi được trong Server Functions và Route Handlers."
- id: e14
  loai: nguon
  url: https://nextjs.org/docs/app/api-reference/functions/use-router
  ghi-chu: "Next.js: router.refresh() gửi request mới lên server, tải lại dữ liệu và render lại Server Components."
- id: e15
  loai: nguon
  url: https://react.dev/reference/dev-tools/react-performance-tracks
  ghi-chu: "React Performance tracks chỉ có ở bản development và profiling; làn Suspense của Scheduler track là công việc liên quan Suspense boundary như hiện fallback hay hiện nội dung."
- id: e16
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/network/reference
  ghi-chu: "Chrome DevTools Network reference: lọc request theo loại (Fetch/XHR…); rê chuột lên cột Initiator để xem stack trace dẫn tới request."
- id: e17
  loai: chay
  repro: repro/react-17/
- id: e18
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e19
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng bọc useMemo là phản xạ hay gặp, chưa có nguồn thống kê. Việc nó không hiệu quả đã có nguồn (e2) và repro (e17).
- id: e20
  loai: chua-kiem
  ghi-chu: Suy luận thiết kế (dữ liệu đổi từ máy khác không đi qua điều hướng hay action của người đang xem nên cần polling, tải lại chủ động hoặc thư viện cache), chưa có nguồn chính thức hay số đo.
- id: e21
  loai: nguon
  url: https://react.dev/reference/react/useTransition
  ghi-chu: "useTransition: dùng giá trị boolean isPending trả về từ useTransition để báo cho người dùng biết một Transition đang chạy (mục Displaying a pending visual state)."
- id: e22
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/caching
  ghi-chu: "TanStack Query Caching: khi query không còn instance nào đang dùng, một hẹn giờ garbage collection được đặt bằng gcTime để xóa query, mặc định 5 phút."
- id: e23
  loai: nguon
  url: https://reactrouter.com/api/hooks/useRevalidator
  ghi-chu: "useRevalidator: revalidate dữ liệu trên trang vì lý do ngoài mutation thông thường, như Window focus hay polling theo chu kỳ."
- id: e24
  loai: chua-kiem
  ghi-chu: Nhận định thiết kế (giá phải được server kiểm lại lúc đặt hàng vì giao diện có thể hiện dữ liệu cũ), chưa có nguồn chính thức hay số đo.
:::
