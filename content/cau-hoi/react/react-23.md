---
id: react-23
mang: react
tang: sau
tags: [react, server-state, data-fetching, cache, tanstack-query]
lien-quan: [react-09, react-16, react-17, react-21, react-25]
cap-nhat: 2026-12-08
---

:::vi
# Quay lại danh sách lại thấy spinner, sửa ở trang chi tiết mà danh sách vẫn tên cũ: chép dữ liệu API vào store toàn cục
## Tình huống
Giả sử một trang quản trị sản phẩm có màn hình danh sách và màn hình chi tiết. Mỗi màn hình fetch dữ liệu trong `useEffect` rồi dispatch kết quả vào một store toàn cục: `products.list` cho danh sách, `products.current` cho chi tiết. Một widget "Sản phẩm vừa xem" ở thanh bên cũng tự fetch sản phẩm đang mở trong effect của nó.

Đề bài cho thêm: mỗi lần bấm Back về danh sách, người dùng thấy spinner khoảng 1,2 giây dù vừa xem danh sách đó vài giây trước {e16}. Đổi tên sản phẩm ở trang chi tiết xong, trang chi tiết hiện tên mới nhưng danh sách vẫn hiện tên cũ cho tới khi tải lại trang. Mở tab Network thấy hai request `GET /products/42` gửi gần như cùng lúc mỗi khi mở trang chi tiết {e16}.
## Câu hỏi
Vì sao dữ liệu bị tải lại và lệch nhau dù đã có store toàn cục, một lớp cache cho [[Server state]] phải làm những việc gì, và bạn chọn giữa thư viện server state, cơ chế dữ liệu của framework hay tự xây như thế nào?
## Sơ đồ
Hiện tại: cùng một bản ghi trên server có hai bản sao trong store, mỗi bản do một màn hình tự fetch và tự cập nhật:

```mermaid
flowchart TD
  S["Server: sản phẩm 42"] -->|"fetch trong effect của danh sách"| L["store.products.list (bản sao 1)"]
  S -->|"fetch trong effect của chi tiết"| C["store.products.current (bản sao 2)"]
  S -->|"fetch trong effect của widget"| C
  E["Sửa tên ở trang chi tiết"] -->|"chỉ cập nhật"| C
  L --> LV["Danh sách: tên cũ"]
  C --> CV["Chi tiết: tên mới"]
```

Sau khi có lớp cache theo key: dữ liệu cũ hiện ngay, làm mới nền, sửa xong thì invalidate theo tiền tố key:

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant L as Màn hình danh sách
  participant Q as Cache theo key
  participant S as Server
  U->>L: Bấm Back
  L->>Q: Đọc key products, list
  Q-->>L: Trả ngay dữ liệu trong cache
  Q->>S: Đã stale nên làm mới nền
  S-->>Q: Dữ liệu mới
  Q-->>L: Render lại với dữ liệu mới
  U->>Q: Đổi tên sản phẩm 42 qua mutation
  Q->>S: Gửi request sửa
  S-->>Q: Trả về thành công
  Q->>Q: Phía client tự invalidate tiền tố products
  Q->>S: Tải lại mọi query products đang được xem
```
## Cách xử lý
**1. Đo.** Mở tab Network của Chrome DevTools, lọc Fetch/XHR {e13}, rồi làm lại ba thao tác: mở chi tiết, sửa tên, bấm Back. Đếm số request trùng URL và rê chuột lên cột Initiator để xem stack trace dẫn tới từng request {e13}, từ đó biết component nào đang fetch. Trước khi kết luận, loại trừ [[Strict Mode]]: ở môi trường dev, Strict Mode cho component chạy lại Effect thêm một lần {e21}, nên một fetch trong effect hiện thành hai fetch trong tab Network {e20}. Stack trace ở cột Initiator cho biết hai request đến từ cùng một component hay từ hai component khác nhau {e13}, và đo lại trên bản build production là chắc nhất, vì các kiểm tra của Strict Mode chỉ chạy ở dev và không ảnh hưởng bản production {e21}. Ghi lại thành một test đếm request với server giả, như repro: mở trang với cách hiện tại gửi 2 request chi tiết cho cùng một sản phẩm {e15}.

**2. Khoanh vùng.** Có ba triệu chứng nhưng chung một gốc: dữ liệu của server đang bị đối xử như state của client.

- Spinner khi Back: fetch thẳng trong effect thường có nghĩa là không preload hay cache dữ liệu, component unmount rồi mount lại thì phải fetch lại {e1}. Store toàn cục không cứu được, vì component vẫn bật cờ loading và fetch lại khi mount, repro cho thấy mỗi lần quay lại đều hiện "Đang tải" và gửi lại toàn bộ request {e15}.
- Hai request cùng lúc: không có [[Request deduplication]]. Mỗi component tự fetch nên hai component cùng đọc một sản phẩm là hai request {e15}. Strict Mode chỉ nhân đôi con số này ở dev chứ không giải thích nó: repro mở trang trong `<StrictMode>` thấy 4 request chi tiết, tức 2 component nhân 2 lần chạy effect {e15}.
- Danh sách lệch chi tiết: cùng một bản ghi có hai bản sao, sửa xong chỉ bản sao của màn hình chi tiết được cập nhật {e15}. Server state có chủ sở hữu chung, người khác đổi được mà ta không biết, và có thể trở nên lỗi thời {e3}.

**3. Sửa.** Tách [[Server state]] khỏi [[Client state]], giao server state cho một lớp cache. Tài liệu TanStack Query liệt kê các việc lớp đó phải làm: cache, gộp nhiều request cho cùng dữ liệu thành một, cập nhật dữ liệu lỗi thời ở nền, biết khi nào dữ liệu lỗi thời, phản ánh thay đổi nhanh nhất có thể {e3}. Cụ thể:

- Mỗi dữ liệu có một key duy nhất, ví dụ `['products', 'detail', 42]`, key chỉ cần serialize được bằng `JSON.stringify` và duy nhất cho dữ liệu đó {e18}. Mọi component đọc qua key, không ai giữ bản sao riêng.
- Back về trang cũ thì hiện ngay dữ liệu trong cache rồi làm mới nền, đúng chiến lược [[Stale-while-revalidate]] mà SWR lấy tên từ RFC 5861 {e9}. Trong HTTP, chỉ thị `stale-while-revalidate` của `Cache-Control` cho phép cache dùng lại response đã stale trong lúc revalidate nó {e10}. react.dev nêu đúng mục tiêu này: cache response để người dùng bấm Back là thấy màn hình trước ngay lập tức {e2}.
- Sau khi sửa thành công, invalidate các query liên quan {e7}. `invalidateQueries` đánh dấu query là stale, query nào đang được render thì tải lại nền {e6}, và khớp được theo tiền tố key nên `['products']` trúng cả danh sách lẫn chi tiết {e6}. Nếu server trả về object vừa sửa thì ghi thẳng vào cache bằng `setQueryData`, khỏi tốn một request {e8}.

Chọn công cụ theo thứ tự react.dev gợi ý: dùng framework thì dùng cơ chế tải dữ liệu có sẵn của nó {e1}, không thì dùng hoặc tự xây cache phía client như TanStack Query, useSWR, React Router {e1}. Với React Router, action xong thì mọi dữ liệu loader trên trang được revalidate mà không cần viết thêm code {e12}. Store toàn cục giữ lại cho [[Client state]] thật sự: theme, bộ lọc đang chọn, trạng thái mở của panel.

**4. Kiểm lại.** Chạy lại ba thao tác trong tab Network: mỗi key chỉ còn một request. Đo triệu chứng spinner bằng số thay vì nhìn bằng mắt: gọi `performance.mark()` lúc bấm Back và lúc danh sách render có dữ liệu, rồi `performance.measure()` giữa hai mốc để lấy thời gian trôi qua {e22}, so với con số 1,2 giây trước khi sửa {e16}. Repro cho kết quả: mở trang 1 request chi tiết thay vì 2, quay lại trong `staleTime` thì render đầu tiên đã có dữ liệu và 0 request mới, sửa tên xong cả danh sách lẫn chi tiết đều hiện tên mới {e15}. Lớp cache có khử trùng cũng hết request trùng do Strict Mode: repro trong `<StrictMode>` vẫn chỉ 1 request mỗi key {e15}, đúng giải pháp react.dev khuyên khi request thứ hai ở dev gây phiền là khử trùng request và cache response giữa các component {e20}. Nếu dùng TanStack Query, Devtools của nó cho xem trạng thái từng query {e14}, và mặc định chỉ được đóng gói khi `NODE_ENV` là `development` {e14}.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa hay gặp nhất là vá từng triệu chứng trong store: thêm `if (state.products.list.length) return` vào effect để khỏi fetch lại, và sau khi sửa thì dispatch thêm một action tìm sản phẩm trong `list` để cập nhật tay. Việc đây là phản xạ đầu tiên của nhiều người là nhận định kinh nghiệm {e17}.

Nó sai vì đang tự viết lại một lớp cache mà thiếu phần khó. Điều kiện `length` không biết khi nào dữ liệu lỗi thời, nên danh sách cũ hiện mãi dù người khác đã sửa ở server {e3}. Cập nhật tay phải nhớ mọi nơi chứa bản sao, thêm một màn hình là thêm một chỗ quên, trong khi việc bắt buộc là invalidate mọi query liên quan sau mỗi mutation thành công {e7}. Tài liệu Redux nói thẳng: "data fetching and caching" là một nhóm việc khác với "state management", dùng Redux để cache được nhưng nên dùng công cụ làm riêng cho việc tải dữ liệu {e11}. react.dev cũng nói tự xây thì vẫn dùng Effect bên dưới nhưng phải thêm logic khử trùng request, cache response và tránh network waterfall {e1}.
## Đánh đổi
- **Thư viện server state** giải quyết sẵn khử trùng, cache, làm mới nền và invalidate {e3}, nhưng mặc định có thể làm người mới bất ngờ: dữ liệu trong cache bị coi là stale ngay, và query stale tự tải lại nền khi mount instance mới, khi focus lại cửa sổ, khi có mạng lại {e5}. Không chỉnh `staleTime` thì sẽ thấy nhiều request hơn trước {e5}.
- **Nó không thay client state.** Ứng dụng có nhiều state đồng bộ chỉ ở client như trình thiết kế hình ảnh vẫn cần một client state manager {e4}.
- **Đã dùng framework có loader như React Router** thì action xong framework tự revalidate mọi dữ liệu loader trên trang {e12}, và react.dev khuyên dùng cơ chế tải dữ liệu có sẵn của framework trước khi tính tới cache phía client {e1}. Thêm một thư viện cache nữa là có hai nơi phải invalidate, đây là suy luận thiết kế {e19}.
- **Tự xây** chỉ hợp khi nhu cầu rất hẹp. Repro dựng một cache khoảng 60 dòng chạy được kịch bản này {e15}, nhưng danh sách việc còn lại gồm phân trang, dọn bộ nhớ của server state và structural sharing {e3}.
- **`staleTime` dài** bớt request nhưng chấp nhận hiện dữ liệu cũ lâu hơn {e5}. Dữ liệu cần đúng tuyệt đối như giá lúc thanh toán vẫn phải được server kiểm lại, đây là nhận định thiết kế {e19}.
## Câu đào sâu
1. **Danh sách và chi tiết là hai key khác nhau, sửa một bản ghi thì giữ khớp thế nào?** Invalidate theo tiền tố như `['products']` để trúng mọi query bắt đầu bằng tiền tố đó {e6}. Nếu server trả về object vừa sửa, ghi thẳng vào key chi tiết bằng `setQueryData` {e8} rồi vẫn invalidate danh sách. Repro dùng cách invalidate tiền tố và mỗi key đang được xem chỉ tải lại một lần {e15}.
2. **Chuyển sang TanStack Query xong thấy request "tự nhiên" bắn ra khi quay lại tab, có phải lỗi?** Không, đó là mặc định: query stale được tải lại nền khi cửa sổ được focus lại {e5}. Tăng `staleTime` là cách được khuyên để bớt request, hoặc chỉnh `refetchOnWindowFocus` {e5}.
3. **Query không còn ai dùng thì cache giữ bao lâu?** Query không còn instance nào thì bị đánh dấu inactive và mặc định được dọn sau 5 phút, chỉnh bằng `gcTime` {e5}.
4. **Request lỗi thì sao?** Mặc định query lỗi được thử lại 3 lần với backoff lũy thừa trước khi báo lỗi lên giao diện {e5}. Với mutation không idempotent, đừng dựa vào retry phía client mà không có chống trùng ở server, đây là nhận định thiết kế {e19}.
5. **Người khác sửa dữ liệu trong lúc ta đang xem?** Invalidate chỉ chạy khi chính ứng dụng biết có thay đổi. Dữ liệu đổi từ nơi khác thì dựa vào làm mới khi focus lại hoặc `refetchInterval` để tải lại định kỳ {e5}. Repro cho thấy khi hết `staleTime`, quay lại vẫn hiện ngay bản cũ rồi làm mới nền và hiện tên do người khác sửa {e15}.
6. **Đang dùng Redux thì sao?** Không cần bỏ Redux. Tài liệu Redux giới thiệu RTK Query, một giải pháp tải và cache dữ liệu làm cho ứng dụng Redux {e11}.
7. **Hai request `GET /products/42` thấy ở dev, sao chắc không phải do Strict Mode, và chuyển sang lớp cache rồi Strict Mode còn gây request trùng không?** Strict Mode chạy lại Effect thêm một lần chỉ ở dev và không ảnh hưởng bản production {e21}, nên đo lại trên bản production, ở đó react.dev nói chỉ còn một request {e20}. Ở dev, Strict Mode nhân đôi số request chứ không tạo ra request từ component thứ hai: repro trong `<StrictMode>` thấy cách hiện tại gửi 4 request chi tiết, tức 2 component nhân 2 lần chạy effect {e15}. Có lớp cache khử trùng thì lần chạy thứ hai dùng lại request cùng key đang bay, repro vẫn chỉ 1 request mỗi key {e15}. Tắt Strict Mode để giấu request trùng là sai hướng, vì việc chạy lại Effect là để tìm lỗi do Effect thiếu cleanup {e21}.
8. **Muốn tên mới hiện ngay trước khi server trả lời thì sao?** Dùng optimistic update. Trong TanStack Query, `onMutate` trả về một giá trị được chuyển tới `onError` và `onSettled`, thường là một hàm rollback để hoàn tác khi mutation lỗi {e23}. Trong `onMutate`, gọi `cancelQueries` để hủy các refetch đang bay, tránh chúng ghi đè bản cập nhật lạc quan {e23}. Nếu chỉ một chỗ cần hiện kết quả lạc quan thì hiện thẳng từ `variables` của mutation, ít code hơn và không phải lo rollback, còn nhiều chỗ trên màn hình cùng cần biết thì sửa thẳng cache {e23}.
## Trả lời mẫu 60 giây
Gốc của cả ba triệu chứng là dữ liệu của server đang bị coi như state của client. Fetch thẳng trong effect nghĩa là không cache, component mount lại là fetch lại {e1}. Mỗi component tự fetch nên không khử trùng, và cùng một bản ghi có hai bản sao nên sửa xong chỉ một bản được cập nhật {e15}. Tôi đo bằng tab Network, lọc Fetch/XHR và xem cột Initiator để biết component nào gửi request {e13}. Cách sửa là giao server state cho một lớp cache theo key: khử trùng, hiện dữ liệu cũ rồi làm mới nền, và invalidate theo tiền tố sau mutation {e6}. Có framework thì dùng cơ chế dữ liệu của framework, không thì dùng TanStack Query hay SWR {e1}. Store toàn cục chỉ giữ client state. Đánh đổi: mặc định của thư viện tải lại khá hăng nên cần chỉnh `staleTime` {e5}, và nó không thay client state manager {e4}.
:::

:::en
# Going back to the list shows a spinner again, and editing on the detail page leaves the old name in the list: API data copied into a global store
## Scenario
Suppose a product admin app has a list screen and a detail screen. Each screen fetches data in `useEffect` and dispatches the result into a global store: `products.list` for the list, `products.current` for the detail. A "Recently viewed" widget in the sidebar also fetches the open product in its own effect.

The brief adds: every time users press Back to the list, they see a spinner for about 1.2 seconds even though they saw that list a few seconds earlier {e16}. After renaming a product on the detail page, the detail page shows the new name but the list keeps the old one until a full page reload. The Network tab shows two `GET /products/42` requests sent almost at the same time whenever the detail page opens {e16}.
## Question
Why does data get reloaded and drift apart even though there is a global store, what does a cache layer for [[Server state]] have to do, and how do you choose between a server state library, the framework's data mechanism, or building your own?
## Diagram
Today: the same record on the server has two copies in the store, each fetched and updated by its own screen:

```mermaid
flowchart TD
  S["Server: product 42"] -->|"fetch in the list effect"| L["store.products.list (copy 1)"]
  S -->|"fetch in the detail effect"| C["store.products.current (copy 2)"]
  S -->|"fetch in the widget effect"| C
  E["Rename on the detail page"] -->|"updates only"| C
  L --> LV["List: old name"]
  C --> CV["Detail: new name"]
```

With a keyed cache layer: cached data shows immediately, refreshes in the background, and edits invalidate by key prefix:

```mermaid
sequenceDiagram
  participant U as User
  participant L as List screen
  participant Q as Keyed cache
  participant S as Server
  U->>L: Press Back
  L->>Q: Read key products, list
  Q-->>L: Return cached data immediately
  Q->>S: Stale, so refresh in the background
  S-->>Q: Fresh data
  Q-->>L: Re-render with fresh data
  U->>Q: Rename product 42 through a mutation
  Q->>S: Send the update request
  S-->>Q: Return success
  Q->>Q: The client invalidates prefix products
  Q->>S: Refetch every products query being viewed
```
## How to approach it
**1. Measure.** Open the Network tab in Chrome DevTools, filter by Fetch/XHR {e13}, and repeat three interactions: open the detail, rename, press Back. Count requests to the same URL and hover over the Initiator column to see the stack trace leading to each request {e13}, which tells you which component is fetching. Before concluding, rule out [[Strict Mode]]: in development, Strict Mode makes components re-run Effects an extra time {e21}, so one fetch in an effect shows up as two fetches in the Network tab {e20}. The stack trace in the Initiator column tells you whether the two requests come from the same component or from two different components {e13}, and measuring again on a production build is the surest check, because Strict Mode checks run only in development and do not impact the production build {e21}. Capture it as a test that counts requests against a fake server, like the repro: opening the page the current way sends 2 detail requests for the same product {e15}.

**2. Narrow it down.** There are three symptoms but one root cause: server data is being treated as client state.

- Spinner on Back: fetching directly in Effects usually means you do not preload or cache data, so a component that unmounts and mounts again has to fetch again {e1}. The global store does not save you, because the component still sets its loading flag and refetches on mount, and the repro shows every return first renders the loading text ("Đang tải") and resends every request {e15}.
- Two simultaneous requests: there is no [[Request deduplication]]. Each component fetches on its own, so two components reading one product means two requests {e15}. Strict Mode only doubles this number in development and does not explain it: the repro opens the page inside `<StrictMode>` and sees 4 detail requests, that is 2 components times 2 effect runs {e15}.
- List drifting from detail: the same record has two copies, and after the edit only the detail screen's copy is updated {e15}. Server state has shared ownership, can be changed by other people without your knowledge, and can become out of date {e3}.

**3. Fix.** Separate [[Server state]] from [[Client state]] and hand server state to a cache layer. The TanStack Query docs list what that layer has to do: caching, deduping multiple requests for the same data into one, updating out-of-date data in the background, knowing when data is out of date, and reflecting updates as quickly as possible {e3}. Concretely:

- Each piece of data has one unique key, for example `['products', 'detail', 42]`, and a key only has to be serializable with `JSON.stringify` and unique to that data {e18}. Every component reads through the key, and no one keeps a private copy.
- Going Back shows the cached data immediately and then refreshes in the background, which is the [[Stale-while-revalidate]] strategy that SWR is named after, from RFC 5861 {e9}. In HTTP, the `stale-while-revalidate` directive of `Cache-Control` lets a cache reuse a stale response while it revalidates it {e10}. react.dev states exactly this goal: caching responses so the user can click Back and see the previous screen instantly {e2}.
- After a successful edit, invalidate the related queries {e7}. `invalidateQueries` marks queries as stale and refetches in the background any that are being rendered {e6}, and it matches by key prefix, so `['products']` hits both the list and the detail {e6}. If the server returns the updated object, write it straight into the cache with `setQueryData` and save a request {e8}.

Choose the tool in the order react.dev suggests: if you use a framework, use its built-in data fetching mechanism {e1}, otherwise use or build a client-side cache such as TanStack Query, useSWR or React Router {e1}. With React Router, when an action completes, all loader data on the page is revalidated without writing any extra code {e12}. Keep the global store for real [[Client state]]: theme, selected filters, whether a panel is open.

**4. Verify.** Repeat the three interactions in the Network tab: each key now sends one request. Measure the spinner symptom with a number instead of by eye: call `performance.mark()` when Back is pressed and when the list renders with data, then `performance.measure()` between the two marks to get the elapsed time {e22}, and compare it with the 1.2 seconds before the fix {e16}. The repro shows: opening the page sends 1 detail request instead of 2, returning within `staleTime` has data on the first render with 0 new requests, and after the rename both the list and the detail show the new name {e15}. A deduplicating cache layer also removes the duplicate requests caused by Strict Mode: the repro inside `<StrictMode>` still sends only 1 request per key {e15}, which is the solution react.dev recommends when the second request in development bothers you, deduplicating requests and caching responses between components {e20}. If you use TanStack Query, its Devtools let you inspect the state of each query {e14}, and by default they are only bundled when `NODE_ENV` is `development` {e14}.
## Trap: the obvious fix that is wrong
The most common fix is to patch each symptom in the store: add `if (state.products.list.length) return` to the effect to skip refetching, and after the edit dispatch another action that finds the product in `list` and updates it by hand. That this is many people's first reflex is an experience-based judgment {e17}.

It is wrong because it rewrites a cache layer without the hard parts. The `length` check cannot know when data is out of date, so the old list shows forever even after someone else edits it on the server {e3}. Manual updates must remember every place that holds a copy, so each new screen is one more place to forget, while what is required is invalidating every related query after each successful mutation {e7}. The Redux docs say it directly: "data fetching and caching" is a different set of concerns than "state management", and while you can use Redux to cache data, you should use tools purpose-built for data fetching {e11}. react.dev also says that building your own still uses Effects underneath but you must add logic for deduplicating requests, caching responses and avoiding network waterfalls {e1}.
## Trade-offs
- **A server state library** solves deduplication, caching, background refresh and invalidation out of the box {e3}, but its defaults can surprise newcomers: cached data is treated as stale immediately, and stale queries refetch in the background when a new instance mounts, when the window is refocused and when the network reconnects {e5}. Without tuning `staleTime`, you will see more requests than before {e5}.
- **It does not replace client state.** An app with a lot of synchronous client-only state, such as a visual designer, still needs a client state manager {e4}.
- **If you already use a framework with loaders such as React Router**, it revalidates all loader data on the page after each action {e12}, and react.dev recommends using the framework's built-in data fetching mechanism before reaching for a client-side cache {e1}. Adding another cache library means two places to invalidate, which is a design inference {e19}.
- **Building your own** only fits very narrow needs. The repro builds a cache of about 60 lines that handles this scenario {e15}, but the remaining list includes pagination, memory management of server state and structural sharing {e3}.
- **A long `staleTime`** cuts requests but accepts showing old data for longer {e5}. Data that must be exactly right, like the price at checkout, still has to be rechecked by the server, which is a design judgment {e19}.
## Follow-up questions
1. **The list and the detail are two different keys, so how do you keep them in sync after editing one record?** Invalidate by prefix such as `['products']` to hit every query starting with that prefix {e6}. If the server returns the updated object, write it straight into the detail key with `setQueryData` {e8} and still invalidate the list. The repro uses prefix invalidation, and each key being viewed refetches only once {e15}.
2. **After moving to TanStack Query, requests fire "on their own" when you return to the tab. Is that a bug?** No, it is the default: stale queries refetch in the background when the window is refocused {e5}. Raising `staleTime` is the recommended way to cut requests, or you can adjust `refetchOnWindowFocus` {e5}.
3. **How long does the cache keep a query nobody uses?** A query with no active instances is labeled inactive and is garbage collected after 5 minutes by default, configurable with `gcTime` {e5}.
4. **What happens when a request fails?** By default a failing query is retried 3 times with exponential backoff before the error reaches the UI {e5}. For a non-idempotent mutation, do not rely on client retries without deduplication on the server, which is a design judgment {e19}.
5. **What if someone else edits the data while we are viewing it?** Invalidation only runs when the app itself knows about a change. For changes from elsewhere, rely on refetch on window focus or on `refetchInterval` for periodic refetching {e5}. The repro shows that after `staleTime` has passed, returning still shows the old copy immediately, then refreshes in the background and shows the name edited by someone else {e15}.
6. **What if we already use Redux?** You do not have to drop Redux. The Redux docs present RTK Query, a data fetching and caching solution designed for Redux applications {e11}.
7. **You see two `GET /products/42` requests in development, so how are you sure it is not Strict Mode, and does Strict Mode still cause duplicate requests after moving to a cache layer?** Strict Mode re-runs Effects an extra time only in development and does not impact the production build {e21}, so measure again on a production build, where react.dev says there will only be one request {e20}. In development, Strict Mode doubles the request count but does not create requests from a second component: the repro inside `<StrictMode>` sees the current approach send 4 detail requests, that is 2 components times 2 effect runs {e15}. With a deduplicating cache layer, the second run reuses the in-flight request for the same key, and the repro still sends only 1 request per key {e15}. Turning off Strict Mode to hide the duplicates is the wrong direction, because re-running Effects is there to find bugs caused by missing Effect cleanup {e21}.
8. **What if the new name should appear before the server responds?** Use an optimistic update. In TanStack Query, `onMutate` returns a value that is passed to both `onError` and `onSettled`, usually a rollback function to undo the change when the mutation fails {e23}. Inside `onMutate`, call `cancelQueries` to cancel outgoing refetches so they do not overwrite the optimistic update {e23}. If only one place needs to show the optimistic result, render it straight from the mutation's `variables`, which needs less code and no rollback, and if several places on the screen need to know, update the cache directly {e23}.
## 60-second model answer
All three symptoms come from treating server data as client state. Fetching directly in an effect means no caching, so a remount refetches {e1}. Each component fetches on its own, so nothing is deduplicated, and the same record has two copies, so an edit updates only one {e15}. I measure in the Network tab, filtering Fetch/XHR and checking the Initiator column to see which component sends each request {e13}. The fix is to hand server state to a keyed cache layer: deduplicate, show cached data and refresh in the background, and invalidate by key prefix after mutations {e6}. With a framework, I use its data mechanism, otherwise TanStack Query or SWR {e1}. The global store keeps only client state. Trade-offs: library defaults refetch aggressively, so I tune `staleTime` {e5}, and it does not replace a client state manager {e4}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useEffect
  ghi-chu: "Tài liệu useEffect, Deep Dive về các phương án thay cho fetch trong Effect. Viết rằng fetch thẳng trong Effect thường có nghĩa là không preload hay cache dữ liệu, component unmount rồi mount lại phải fetch lại; dùng framework thì dùng cơ chế tải dữ liệu có sẵn của nó; không thì dùng hoặc tự xây cache phía client (TanStack Query, useSWR, React Router); tự xây thì vẫn dùng Effect bên dưới nhưng thêm logic khử trùng request, cache response và tránh network waterfall."
- id: e2
  loai: nguon
  url: https://react.dev/learn/you-might-not-need-an-effect
  ghi-chu: "Bài You Might Not Need an Effect, mục Fetching data. Viết rằng ngoài race condition còn phải nghĩ tới cache response để người dùng bấm Back là thấy màn hình trước ngay lập tức, và framework hiện đại có cơ chế tải dữ liệu hiệu quả hơn fetch trong Effect."
- id: e3
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/overview
  ghi-chu: "TanStack Query Overview, mục Motivation. Server state được lưu từ xa ở nơi ta không kiểm soát, cần API bất đồng bộ, có chủ sở hữu chung và người khác đổi được mà ta không biết, có thể lỗi thời. Liệt kê các việc: cache, gộp nhiều request cho cùng dữ liệu thành một, cập nhật dữ liệu lỗi thời ở nền, biết khi nào dữ liệu lỗi thời, phản ánh cập nhật nhanh nhất có thể, phân trang và lazy load, quản lý bộ nhớ và garbage collection của server state, structural sharing."
- id: e4
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/does-this-replace-client-state
  ghi-chu: "TanStack Query: là thư viện server state; Redux, MobX, Zustand là thư viện client state dùng được để giữ dữ liệu bất đồng bộ nhưng kém hiệu quả hơn. Ứng dụng có nhiều state đồng bộ chỉ ở client (như visual designer) vẫn cần client state manager; TanStack Query không thay quản lý state cục bộ hay client."
- id: e5
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults
  ghi-chu: "TanStack Query Important Defaults. Mặc định coi dữ liệu cache là stale; query có staleTime là fresh tới khi hết staleTime; query stale tự tải lại nền khi mount instance mới, khi focus lại cửa sổ, khi có mạng lại; staleTime là cách được khuyên để tránh tải lại quá nhiều, chỉnh được refetchOnMount, refetchOnWindowFocus, refetchOnReconnect; refetchInterval tải lại định kỳ; query inactive được dọn sau 5 phút (gcTime); query lỗi được thử lại 3 lần với backoff lũy thừa trước khi hiện lỗi."
- id: e6
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/query-invalidation
  ghi-chu: "TanStack Query Query Invalidation. invalidateQueries đánh dấu query là stale (ghi đè staleTime) và query đang được render bằng useQuery thì được tải lại nền; khớp được nhiều query theo tiền tố key, ví dụ tiền tố todos."
- id: e7
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/invalidations-from-mutations
  ghi-chu: "TanStack Query Invalidations from Mutations. Khi một mutation thành công, rất có thể có các query liên quan cần được invalidate và tải lại; dùng onSuccess của useMutation với invalidateQueries."
- id: e8
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/updates-from-mutation-responses
  ghi-chu: "TanStack Query Updates from Mutation Responses. Khi mutation trả về object mới, thay vì tải lại query và tốn một request cho dữ liệu đã có, cập nhật query hiện có ngay bằng setQueryData."
- id: e9
  loai: nguon
  url: https://swr.vercel.app/
  ghi-chu: "Trang chủ SWR. Tên lấy từ stale-while-revalidate, chiến lược cache của HTTP RFC 5861: trả dữ liệu cache trước, revalidate phía sau, rồi cập nhật; lần xem lại render ngay."
- id: e10
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control
  ghi-chu: "MDN Cache-Control, chỉ thị stale-while-revalidate: cache được dùng lại response đã stale trong lúc revalidate nó."
- id: e11
  loai: nguon
  url: https://redux.js.org/tutorials/essentials/part-7-rtk-query-basics
  ghi-chu: "Redux Essentials phần 7. Viết rằng cộng đồng React nhận ra data fetching and caching là nhóm việc khác với state management; dùng Redux để cache được nhưng nên dùng công cụ làm riêng cho việc tải dữ liệu. Giới thiệu RTK Query là giải pháp tải và cache dữ liệu làm cho ứng dụng Redux."
- id: e12
  loai: nguon
  url: https://reactrouter.com/start/data/actions
  ghi-chu: "React Router Actions. Khi action xong, mọi dữ liệu loader trên trang được revalidate để giao diện khớp dữ liệu mà không cần viết code."
- id: e13
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/network/reference
  ghi-chu: "Chrome DevTools Network reference. Lọc request theo loại bằng các nút All, Fetch/XHR…; rê chuột lên cột Initiator để xem stack trace dẫn tới request."
- id: e14
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/devtools
  ghi-chu: "TanStack Query Devtools. Giúp trực quan hóa hoạt động bên trong của React Query; mặc định chỉ được đóng gói khi process.env.NODE_ENV === 'development'."
- id: e15
  loai: chay
  repro: repro/react-23/
- id: e16
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e17
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng vá store bằng điều kiện length và cập nhật tay là phản xạ hay gặp, chưa có nguồn thống kê. Việc cách này thiếu phần khó của cache đã có nguồn ở e1, e3, e7, e11.
- id: e18
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/query-keys
  ghi-chu: "TanStack Query Query Keys. Query key dùng được miễn là serialize được bằng JSON.stringify và duy nhất cho dữ liệu của query."
- id: e19
  loai: chua-kiem
  ghi-chu: Nhận định thiết kế (hai lớp cache thì hai nơi phải invalidate; dữ liệu quan trọng như giá phải được server kiểm lại; mutation không idempotent cần chống trùng ở server), chưa có nguồn chính thức hay số đo.
- id: e20
  loai: nguon
  url: https://react.dev/learn/synchronizing-with-effects
  ghi-chu: "Bài Synchronizing with Effects, mục Fetching data. Viết rằng ở dev sẽ thấy hai fetch trong tab Network; ở production chỉ còn một request; nếu request thứ hai ở dev gây phiền thì cách tốt nhất là dùng giải pháp khử trùng request và cache response giữa các component."
- id: e21
  loai: nguon
  url: https://react.dev/reference/react/StrictMode
  ghi-chu: "Tài liệu StrictMode. Strict Mode bật các hành vi chỉ có ở dev, trong đó component chạy lại Effect thêm một lần để tìm lỗi do Effect thiếu cleanup; mọi kiểm tra này chỉ chạy ở dev và không ảnh hưởng bản build production."
- id: e22
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Performance/measure
  ghi-chu: "MDN Performance.measure(). Tạo một PerformanceMeasure có tên, biểu diễn khoảng thời gian giữa hai mark trên performance timeline của trình duyệt; object trả về có thuộc tính duration là thời gian trôi qua giữa hai mốc."
- id: e23
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates
  ghi-chu: "TanStack Query Optimistic Updates. onMutate trả về một giá trị được chuyển tới onError và onSettled, thường hữu ích nhất là hàm rollback; ví dụ gọi cancelQueries để hủy refetch đang bay cho khỏi ghi đè bản cập nhật lạc quan; chỉ một chỗ cần hiện kết quả lạc quan thì dùng variables và cập nhật UI trực tiếp, ít code hơn và không phải xử lý rollback; nhiều chỗ trên màn hình cần biết thì sửa thẳng cache."
:::
