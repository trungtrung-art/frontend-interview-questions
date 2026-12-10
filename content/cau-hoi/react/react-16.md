---
id: react-16
mang: react
tang: sau
tags: [react, suspense, data-fetching, network-waterfall, server-components]
lien-quan: [react-09, react-15, react-17, react-23]
cap-nhat: 2026-12-07
---

:::vi
# Dashboard tải chậm vì cha fetch xong con mới fetch: gỡ network waterfall và sắp Suspense boundary
## Tình huống
Giả sử trang dashboard có component `Dashboard` fetch cấu hình trong `useEffect`, chưa có cấu hình thì chỉ hiện "Đang tải". Có cấu hình rồi mới render ba widget `Sales`, `Traffic`, `Orders`, và mỗi widget lại tự fetch dữ liệu của nó trong `useEffect`. Người dùng than dashboard "trắng rất lâu rồi mới hiện dần từng ô".

Đề bài cho thêm: API cấu hình mất khoảng 400 ms, ba API widget mất khoảng 300 ms, 500 ms và 800 ms {e9}. Danh sách widget cố định, và dữ liệu của widget chỉ cần id dashboard có sẵn trên URL, không cần gì từ cấu hình {e9}.
## Câu hỏi
Vì sao trang chậm hơn mức cần thiết, bạn đo và sửa thế nào, chọn giữa đưa yêu cầu dữ liệu lên route, preload, fetch song song hay Server Components ra sao, và đặt Suspense boundary để các widget hiện cùng lúc hay lần lượt?
## Sơ đồ
Waterfall cha con: request của widget chỉ bắt đầu khi cha đã có dữ liệu và render con.

```mermaid
sequenceDiagram
  participant D as Dashboard
  participant W as Ba widget
  participant API as API
  D->>API: GET config
  API-->>D: config về sau 400 ms ảo
  D->>W: Render widget
  W->>API: "GET sales, traffic, orders (cùng lúc)"
  API-->>W: orders về sau cùng
  Note over D,W: Đủ dữ liệu lúc 400 + 800 = 1200 ms ảo
```

Chọn cách sửa theo câu hỏi "request này có thật sự cần dữ liệu của cha không":

```mermaid
flowchart TD
  Q{"Widget có cần dữ liệu của cha?"} -->|Không| P["Bắt đầu mọi request cùng lúc"]
  P --> P1["Đưa lên route hoặc cha (Promise.all)"]
  P --> P2["Preload trước khi render, con đọc bằng use()"]
  P --> P3["Thư viện cache hoặc framework"]
  Q -->|Có| C["Request độc lập vẫn bắt đầu ngay, nối request phụ thuộc sau config (config.then)"]
  C --> S["Bỏ hẳn lượt chờ: BFF hoặc Server Components"]
  P1 --> B{"Hiện cùng lúc hay lần lượt?"}
  P2 --> B
  B -->|Cùng lúc| B1["Một Suspense boundary bọc cả nhóm"]
  B -->|Lần lượt| B2["Mỗi widget một boundary"]
```
## Cách xử lý
**1. Đo.** Mở Network panel và chọn preset Fast 4G hoặc Slow 4G ở menu Throttling, vì waterfall chỉ lộ rõ khi mạng không nhanh {e5}. React nói thẳng rằng khi mạng không nhanh, waterfall cha con chậm hơn đáng kể so với fetch mọi dữ liệu song song {e1}. Cột Waterfall mặc định xếp request theo thời điểm bắt đầu, nên một [[Network waterfall]] hiện ra như bậc thang: request cấu hình xong thì ba request widget mới bắt đầu {e5}. Để có con số trước và sau khi sửa, dùng `performance.measure` để đo khoảng giữa hai mark {e7}. Mốc bắt đầu: với lần tải trang đầu, gọi `performance.measure` chỉ với tên thì mốc bắt đầu là 0 {e7}; với điều hướng trong SPA, đặt `performance.mark` bắt đầu trong handler điều hướng rồi đo tới mark kết thúc {e7}. Mark kết thúc nên đặt lúc ô cuối cùng hiện ra chứ không phải lúc dữ liệu về, ví dụ trong `useEffect` của ô đó khi nó đã render có dữ liệu, vì effect không do tương tác gây ra thường chạy sau khi trình duyệt đã vẽ màn hình mới {e1}.

**2. Khoanh vùng.** Giữ Shift và rê chuột lên request của widget: DevTools tô xanh request khởi phát và tô đỏ request phụ thuộc {e5}. Rê lên cột Initiator để xem stack trace dẫn tới request, và nó sẽ chỉ vào `useEffect` của widget, tức request chỉ được gửi sau khi widget được render {e5}. Đây là câu hỏi then chốt: widget có thật sự cần dữ liệu của cha không. Trong đề này thì không, nên phụ thuộc chỉ đến từ cấu trúc component, không phải từ dữ liệu {e9}. Repro đo đúng hình này: ba request widget cùng bắt đầu lúc 400 ms ảo, và đủ ba widget lúc 1200 ms ảo, bằng độ trễ của cấu hình cộng độ trễ của widget chậm nhất {e8}.

**3. Sửa: bắt đầu mọi request cùng lúc.** React gợi ý hai hướng: preload dữ liệu hoặc đưa yêu cầu dữ liệu lên route {e1}.

- Đưa lên route hoặc cha: gửi cả bốn request cùng lúc bằng `Promise.all` rồi truyền dữ liệu xuống qua props. Repro cho thấy cả bốn request bắt đầu lúc 0 và đủ ba widget lúc 800 ms ảo, tức chỉ còn bằng request chậm nhất {e8}.
- Preload rồi đọc bằng `use()`: tài liệu `use` nói lý tưởng là tạo promise trước khi render, trong event handler, route loader hoặc Server Component, rồi truyền cho component gọi `use` {e2}. Repro tạo cả bốn promise trước khi render, widget đọc bằng `use()` từ cache, và cũng đủ dữ liệu lúc 800 ms ảo {e8}.
- Dùng thư viện hoặc framework: React kể TanStack Query, useSWR và React Router, và nói nếu tự xây thì phải tự lo dedupe request, cache response và tránh waterfall {e1}. Framework hỗ trợ Suspense giữ một cache promise và gọi `use` để suspend trên promise đó {e3}.
- Nếu widget thật sự cần dữ liệu của cha: request phụ thuộc phải chờ kết quả của cha, nên song song hóa ở client không xóa được bước chờ đó {e12}. Không có Server Components thì vẫn gỡ được phần còn lại: tạo trước khi render các request độc lập, và nối riêng request phụ thuộc ngay sau cấu hình bằng `configPromise.then(...)`, không chờ component render {e8}. Repro cho `Traffic` cần cấu hình: `Sales`, `Orders` vẫn bắt đầu lúc 0, `Traffic` bắt đầu lúc 400 và hiện lúc 900 ms ảo, tức bằng max(request độc lập chậm nhất, cấu hình cộng request phụ thuộc) thay vì 1200 ms ảo của waterfall {e8}. Muốn bỏ hẳn lượt chờ đó trên mạng của người dùng thì gộp hai bước vào một endpoint phía server (BFF) hoặc chuyển phụ thuộc về server bằng Server Components {e12}. [[Server Components]] chạy trên server lúc có request và đọc thẳng tầng dữ liệu mà không cần dựng API {e4}. Component lồng nhau vẫn tải tuần tự, nhưng React ghi chú là nhanh nếu dữ liệu ở gần {e4}.

**4. Sắp [[Suspense boundary]].** Mặc định cả cây bên trong một `<Suspense>` được xem là một khối {e3}. Một boundary bọc cả ba widget thì cả ba hiện cùng lúc khi widget chậm nhất xong, repro đo là cả ba hiện lúc 800 ms ảo {e8}. Mỗi widget một boundary thì fallback của từng boundary được thay khi phần nội dung của nó sẵn sàng {e3}. Repro đo `Sales` hiện lúc 400, `Traffic` lúc 500, `Orders` lúc 800 ms ảo {e8}. `Sales` có dữ liệu từ 300 mà vẫn hiện lúc 400 ms ảo, vì boundary của nó nằm dưới `Dashboard` đang chờ cấu hình {e8}. Widget không cần cấu hình thì đừng để tổ tiên chung của chúng đọc cấu hình: đưa phần đọc cấu hình vào một component có boundary riêng, đặt anh em với boundary của các widget, và repro đo `Sales` hiện lúc 300, `Traffic` lúc 500, `Orders` lúc 800 ms ảo {e8}. Trên trình duyệt, React còn hiện nội dung đã suspend tối đa một lần mỗi 300 ms, nên các boundary sẵn sàng trong cửa sổ đó được hiện cùng nhau {e3}. Chọn theo trình tự tải mà người dùng nên thấy, vì React khuyên boundary không nên chi tiết hơn trình tự đó {e3}.

**5. Kiểm lại.** Chạy lại với cùng preset Throttling: trong cột Waterfall, bốn request giờ phải bắt đầu gần như cùng lúc thay vì bậc thang {e5}. Đo lại khoảng `performance.measure` cũ để có con số so sánh {e7}. Viết thêm một test giống repro, kiểm thời điểm bắt đầu của từng request, để một component con mới tự fetch không âm thầm dựng lại waterfall {e8}.
## Bẫy: cách sửa hiển nhiên mà sai
**Chuyển sang `use()` và `<Suspense>` nhưng vẫn tạo promise trong component con.** Nghe như "Suspense lo hết", nhưng Suspense chỉ quyết định hiện gì trong lúc chờ, còn request bắt đầu khi nào là do nơi tạo promise {e2}. Tài liệu `use` cảnh báo đúng chỗ này: fetch lười trong lúc render làm request bị trễ và có thể tạo waterfall {e2}. Repro có biến thể này: widget gọi `use()` với promise được cache, nhưng chỉ tạo promise khi chính nó render, nên không request nào của widget bắt đầu trước 400 ms ảo và trang xong muộn hơn hẳn 800 ms ảo {e8}. Trong môi trường `act` của repro, ba widget anh em còn bắt đầu nối đuôi nhau và xong lúc 2000 ms ảo {e8}.

**Thêm skeleton cho từng widget.** Cách này làm trang trông bận rộn hơn, nhưng không làm request nào bắt đầu sớm hơn {e10}. Repro cho thấy dù mỗi widget có boundary riêng, `Sales` có dữ liệu sau 300 ms ảo vẫn chỉ hiện lúc 400 ms ảo, vì boundary của nó nằm dưới `Dashboard` đang chờ cấu hình {e8}.
## Đánh đổi
- **`Promise.all` ở cha.** `Promise.all` chỉ fulfill khi mọi promise fulfill, và reject ngay khi một promise reject {e6}. Vậy dashboard chờ widget chậm nhất mới hiện được gì, và một widget lỗi kéo cả trang lỗi {e6}. Nếu cần kết quả của từng widget bất kể lỗi, dùng `Promise.allSettled` {e6}. Hoặc tạo một promise riêng cho từng widget và để mỗi widget đọc bằng `use()` trong boundary riêng {e2}. Nhưng Suspense boundary không bắt lỗi: promise truyền cho `use` bị reject thì lỗi lan tới [[Error Boundary]] gần nhất {e2}. Không có Error Boundary nào thì React gỡ cả giao diện khỏi màn hình {e14}. Vì vậy mỗi widget cần một Error Boundary bên cạnh Suspense boundary của nó: repro cho `Orders` reject, thiếu Error Boundary thì DOM rỗng, có Error Boundary thì `Sales`, `Traffic` vẫn còn và chỉ ô `Orders` hiện lỗi {e8}.
- **Đưa dữ liệu lên route làm mất tính tự chứa của widget.** Route hay cha phải biết widget cần gì, nên thêm widget mới là sửa hai nơi {e12}. Thư viện cache giảm cái giá này vì cho widget khai báo dữ liệu của nó, nhưng thêm một phụ thuộc và phải thiết kế key cache {e12}.
- **Preload quá tay.** Preload dữ liệu của widget người dùng không bao giờ thấy (tab ẩn, cuối trang) là tốn băng thông và tải server {e12}. Ví dụ trên react.dev bắt đầu promise của phần bình luận ở server nhưng chờ nó ở client bằng `use`, vì phần đó nằm dưới màn hình đầu và ít ưu tiên hơn {e4}. Promise preload còn phải được cache theo id dashboard lấy từ URL cộng tên widget, không chỉ theo tên widget: trong repro, chuyển từ dashboard A sang B mà cache theo tên thì không có request mới nào và màn hình vẫn là dữ liệu của A {e8}. Cache theo id thì không cần ai chủ động xóa promise cũ, vì id đổi thì component đọc promise khác {e8}. Cái giá là các entry của dashboard cũ vẫn nằm trong cache, nên cần giới hạn số entry hoặc dọn khi rời trang {e12}.
- **Server Components không miễn phí.** Cần bundler hoặc framework hỗ trợ, và React nói các API bên dưới dùng để dựng bundler hay framework cho Server Components không theo semver, có thể vỡ giữa các bản minor của React 19.x {e4}.
- **Một boundary so với nhiều boundary.** Một boundary hiện cả nhóm cùng lúc nhưng chờ phần chậm nhất {e3}. Nhiều boundary hiện sớm hơn nhưng giao diện nhảy nhiều lần, nên fallback của từng ô nên giữ chỗ đúng kích thước của ô {e12}. Đừng bọc từng component: chỗ đặt trạng thái tải nên lấy từ thiết kế {e3}.
## Câu đào sâu
- **Suspense, cùng cơ chế "pre-warm" của React 19, hay một thư viện như TanStack Query có tự làm các request chạy song song không?** Không. Suspense chỉ chọn fallback trong lúc chờ, còn tạo promise trong lúc render vẫn làm request trễ và có thể tạo waterfall {e2}. Theo hướng dẫn nâng cấp React 19, khi một component suspend, React commit fallback ngay rồi lên lịch render lại các anh em bị suspend để "pre-warm" request {e11}. Điều đó không giúp waterfall cha con, vì con chưa được render khi cha còn đang chờ dữ liệu {e8}. Repro chạy trong `act` còn thấy các widget anh em nối đuôi nhau, nên không nên coi pre-warm là cách sửa {e8}. Thư viện cũng không tự động: React nói nếu tự xây giải pháp cache thì phải thêm logic tránh waterfall bằng preload dữ liệu hoặc đưa yêu cầu dữ liệu lên route {e1}. Suy luận từ đó: widget gọi hook trong chính nó thì vẫn chỉ gửi request khi được render, giống biến thể `use()` tạo promise trong con của repro {e13}.
- **Mỗi widget một promise đọc bằng `use()` trong boundary riêng, API `Orders` trả 500 thì cả trang ra sao? Suspense có cô lập được lỗi không?** Không. Promise truyền cho `use` bị reject thì lỗi lan tới Error Boundary gần nhất, không phải Suspense boundary {e2}. Không có Error Boundary nào thì React gỡ cả giao diện khỏi màn hình {e14}. Repro đo đúng hai trường hợp: thiếu Error Boundary thì DOM rỗng, mỗi widget một Error Boundary thì `Sales`, `Traffic` vẫn còn và ô `Orders` hiện lỗi {e8}. Error Boundary hiện chưa viết được bằng function component, nên hoặc viết một class component, hoặc dùng gói `react-error-boundary` {e14}.
- **`Orders` thật sự cần một trường trong cấu hình, app là SPA Vite không có Server Components: gỡ được gì, tổng thời gian tối thiểu là bao nhiêu?** Vẫn bắt đầu cấu hình, `Sales`, `Traffic` ngay từ đầu, và chỉ nối `Orders` sau cấu hình bằng `configPromise.then(...)`, như biến thể `Orders` phụ thuộc của repro {e8}. Thời gian tối thiểu là max(request độc lập chậm nhất, cấu hình cộng request phụ thuộc); với số của đề là 400 + 800 = 1200 ms {e9}. Nếu mỗi ô có boundary riêng, tách khỏi nhánh chờ cấu hình, thì các ô độc lập không phải chờ ô phụ thuộc: repro có biến thể cho đúng `Orders` phụ thuộc cấu hình, `Orders` bắt đầu lúc 400 và hiện lúc 1200 ms ảo, còn `Sales` vẫn hiện lúc 300 và `Traffic` lúc 500 ms ảo {e8}. Muốn xuống dưới mức đó thì phải bỏ lượt khứ hồi thứ hai trên mạng của người dùng, bằng một endpoint phía server gộp hai bước (BFF) {e12}.
- **Promise preload được cache theo tên widget. Người dùng chuyển từ dashboard A sang B (id trên URL đổi) mà không tải lại trang: làm sao không hiện dữ liệu của A, và ai làm mất hiệu lực promise cũ?** Đưa id dashboard vào key của cache, và để nơi preload chạy lại khi param đổi: với React Router, loader của route được revalidate khi param của chính route đó đổi {e15}. Repro đo hai cách: cache theo tên widget thì sau khi chuyển không có request mới và màn hình vẫn là dữ liệu của A; cache theo id dashboard thì có 3 request mới và màn hình chỉ có dữ liệu của B {e8}. Không ai phải xóa promise cũ, vì id đổi thì component đọc promise khác {e8}. Response của A về muộn cũng không lọt lên màn hình: trong repro, `Traffic` và `Orders` của A về lúc 500 và 800 ms ảo, sau khi đã chuyển lúc 300 ms ảo, và người dùng không lần nào thấy dữ liệu của A {e8}. Còn trong lúc chờ B thì thấy gì: boundary đang hiện nội dung mà suspend lại thì hiện lại fallback, trừ khi cập nhật đó đến từ `startTransition` hoặc `useDeferredValue` {e3}. Router hỗ trợ Suspense được kỳ vọng bọc điều hướng trong Transition, và trong Transition React tránh ẩn nội dung đã hiện, nên dữ liệu của A có thể còn trên màn hình trong lúc chờ B {e3}. Muốn hiện fallback thay vì dữ liệu của dashboard khác, đặt `key` bằng id dashboard lên boundary hoặc component phía trên, để React coi đó là nội dung khác và reset boundary {e3}.
- **Server Components có hết waterfall không?** Không tự động. Component async lồng nhau vẫn tải sau component cha, React chỉ ghi chú là nhanh nếu dữ liệu ở gần {e4}. Muốn không chặn, tạo promise ở server mà không `await`, truyền xuống Client Component và đọc bằng `use`, vì `await` trong component async làm React suspend và chạy được qua ranh giới server và client cùng streaming của Suspense {e4}.
## Trả lời mẫu 60 giây
Đây là network waterfall: con chỉ fetch sau khi cha fetch xong, nên thời gian chờ là cha cộng widget chậm nhất, không chỉ request chậm nhất {e1}. Tôi đo bằng Network panel có throttling: cột Waterfall hiện bậc thang, còn Initiator chỉ vào effect của widget {e5}. Câu hỏi then chốt là widget có thật sự cần dữ liệu của cha không. Nếu không, tôi bắt đầu mọi request cùng lúc bằng cách đưa lên route hoặc preload, và trong repro thời gian giảm từ 1200 xuống 800 ms ảo {e8}. Nếu có, tôi bắt đầu các request độc lập cùng lúc và chỉ nối request phụ thuộc sau cấu hình {e8}. BFF hoặc Server Components bỏ luôn lượt chờ đó {e12}. Bẫy là chuyển sang Suspense mà vẫn tạo promise trong con {e2}. Cuối cùng, Suspense boundary đi theo trình tự tải mà thiết kế muốn {e3}.
:::

:::en
# A slow dashboard because children only fetch after the parent: removing a network waterfall and placing Suspense boundaries
## Scenario
Suppose a dashboard has a `Dashboard` component that fetches its config in `useEffect` and only shows "Loading" until the config arrives. Only then does it render three widgets, `Sales`, `Traffic` and `Orders`, and each widget fetches its own data in its own `useEffect`. Users complain that the dashboard "stays blank for a long time and then fills in tile by tile".

The problem statement adds: the config API takes about 400 ms, and the three widget APIs take about 300 ms, 500 ms and 800 ms {e9}. The widget list is fixed, and widget data only needs the dashboard id already in the URL, nothing from the config {e9}.
## Question
Why is the page slower than it needs to be, how do you measure and fix it, how do you choose between hoisting data requirements to the route, preloading, parallel fetching and Server Components, and how do you place Suspense boundaries so the widgets appear together or one by one?
## Diagram
Parent-child waterfall: a widget's request only starts once the parent has its data and renders the children.

```mermaid
sequenceDiagram
  participant D as Dashboard
  participant W as Three widgets
  participant API as API
  D->>API: GET config
  API-->>D: config arrives after 400 virtual ms
  D->>W: Render widgets
  W->>API: "GET sales, traffic, orders (at once)"
  API-->>W: orders arrives last
  Note over D,W: All data at 400 + 800 = 1200 virtual ms
```

Pick the fix by asking "does this request really need the parent's data":

```mermaid
flowchart TD
  Q{"Does the widget need the parent's data?"} -->|No| P["Start every request at the same time"]
  P --> P1["Hoist to the route or parent (Promise.all)"]
  P --> P2["Preload before rendering, children read with use()"]
  P --> P3["Caching library or framework"]
  Q -->|Yes| C["Independent requests still start at once, chain the dependent one after config (config.then)"]
  C --> S["Remove the wait entirely: BFF or Server Components"]
  P1 --> B{"Reveal together or one by one?"}
  P2 --> B
  B -->|Together| B1["One Suspense boundary around the group"]
  B -->|One by one| B2["One boundary per widget"]
```
## How to approach it
**1. Measure.** Open the Network panel and pick the Fast 4G or Slow 4G preset in the Throttling menu, because a waterfall only stands out when the network is not fast {e5}. React states plainly that when the network is not very fast, a parent-child waterfall is significantly slower than fetching all data in parallel {e1}. The Waterfall column orders requests by start time by default, so a [[Network waterfall]] shows up as a staircase: the three widget requests only start once the config request finishes {e5}. To get before and after numbers, use `performance.measure` to measure the span between two marks {e7}. The start point: for the initial page load, calling `performance.measure` with only a name sets the start timestamp to 0 {e7}; for an in-app SPA navigation, put the start `performance.mark` in the navigation handler and measure up to the end mark {e7}. Put the end mark when the last tile appears rather than when its data arrives, for example in that tile's `useEffect` once it has rendered with data, because an effect not caused by an interaction generally runs after the browser has painted the updated screen {e1}.

**2. Narrow it down.** Hold Shift and hover a widget request: DevTools colours its initiators green and its dependencies red {e5}. Hover the Initiator column to see the stack trace leading up to the request, and it points at the widget's `useEffect`, meaning the request is only sent after the widget renders {e5}. This is the key question: does the widget really need the parent's data. Here it does not, so the dependency comes from the component structure, not from the data {e9}. The repro measures exactly this shape: all three widget requests start at 400 virtual ms, and all three widgets are ready at 1200 virtual ms, the config latency plus the slowest widget's latency {e8}.

**3. Fix: start every request at the same time.** React suggests two directions: preloading data or hoisting data requirements to routes {e1}.

- Hoist to the route or parent: send all four requests at once with `Promise.all` and pass the data down as props. The repro shows all four requests starting at 0 and all three widgets ready at 800 virtual ms, which is just the slowest request {e8}.
- Preload, then read with `use()`: the `use` docs say that ideally promises are created before rendering, in an event handler, a route loader or a Server Component, and passed to the component that calls `use` {e2}. The repro creates all four promises before rendering, the widgets read them with `use()` from a cache, and the data is also ready at 800 virtual ms {e8}.
- Use a library or framework: React lists TanStack Query, useSWR and React Router, and says that if you build your own you must handle request deduplication, response caching and avoiding waterfalls yourself {e1}. A Suspense-enabled framework keeps a cache of promises and calls `use` to suspend on them {e3}.
- If the widget really does need the parent's data: the dependent request must wait for the parent result, so client-side parallelism cannot remove that wait {e12}. Without Server Components you can still remove the rest: create the independent requests before rendering, and chain only the dependent request right after the config with `configPromise.then(...)`, without waiting for a component to render {e8}. In the repro `Traffic` needs the config: `Sales` and `Orders` still start at 0, `Traffic` starts at 400 and appears at 900 virtual ms, which is max(slowest independent request, config plus dependent request) instead of the waterfall's 1200 virtual ms {e8}. To remove that wait from the user's network entirely, merge the two steps into one server-side endpoint (a BFF) or move the dependency to the server with Server Components {e12}. [[Server Components]] run on the server during a request and read the data layer directly without building an API {e4}. Nested components still load sequentially, but React notes this is fast if the data is co-located {e4}.

**4. Place the [[Suspense boundary]].** By default the whole tree inside one `<Suspense>` is treated as a single unit {e3}. With one boundary around all three widgets, all three appear together when the slowest one is done, and the repro measures all three appearing at 800 virtual ms {e8}. With one boundary per widget, each boundary's fallback is replaced as its own content becomes ready {e3}. The repro measures `Sales` at 400, `Traffic` at 500 and `Orders` at 800 virtual ms {e8}. `Sales` has its data at 300 yet only appears at 400 virtual ms, because its boundary sits under a `Dashboard` that is still waiting for the config {e8}. If the widgets do not need the config, do not let their common ancestor read it: move the config read into a component with its own boundary, placed as a sibling of the widget boundaries, and the repro measures `Sales` at 300, `Traffic` at 500 and `Orders` at 800 virtual ms {e8}. In the browser, React also reveals suspended content at most once every 300 ms, so boundaries that become ready within that window are revealed together {e3}. Choose based on the loading sequence the user should see, because React advises that boundaries should not be more granular than that sequence {e3}.

**5. Verify.** Run again with the same Throttling preset: in the Waterfall column the four requests should now start almost together instead of as a staircase {e5}. Take the same `performance.measure` again to get a comparable number {e7}. Add a test like the repro that checks each request's start time, so a new child component that fetches on its own does not silently rebuild the waterfall {e8}.
## Trap: the obvious fix that is wrong
**Switching to `use()` and `<Suspense>` but still creating the promise in the child.** It sounds like "Suspense takes care of it", but Suspense only decides what to show while waiting, and when a request starts depends on where the promise is created {e2}. The `use` docs warn about exactly this: fetching lazily in render delays network requests and can create waterfalls {e2}. The repro has this variant: each widget calls `use()` with a cached promise but only creates it when the widget itself renders, so no widget request starts before 400 virtual ms and the page finishes well after 800 virtual ms {e8}. In the repro's `act` environment, the three sibling widgets even start one after another and finish at 2000 virtual ms {e8}.

**Adding a skeleton to every widget.** This makes the page look busier, but it does not make any request start earlier {e10}. The repro shows that even with a boundary per widget, `Sales`, whose data is ready after 300 virtual ms, only appears at 400 virtual ms, because its boundary sits under a `Dashboard` that is still waiting for the config {e8}.
## Trade-offs
- **`Promise.all` in the parent.** `Promise.all` only fulfills when every promise fulfills, and rejects as soon as one promise rejects {e6}. So the dashboard waits for the slowest widget before showing anything, and one failing widget takes the whole page down {e6}. If you need every widget's result regardless of failures, use `Promise.allSettled` {e6}. Or create a separate promise per widget and let each widget read it with `use()` inside its own boundary {e2}. But a Suspense boundary does not catch errors: if the promise passed to `use` is rejected, the error propagates to the nearest [[Error Boundary]] {e2}. With no Error Boundary at all, React removes the whole UI from the screen {e14}. So each widget needs an Error Boundary next to its Suspense boundary: in the repro `Orders` rejects, and without an Error Boundary the DOM ends up empty, while with one `Sales` and `Traffic` stay and only the `Orders` tile shows an error {e8}.
- **Hoisting data to the route costs widget self-containment.** The route or parent has to know what each widget needs, so adding a widget means editing two places {e12}. A caching library lowers that cost because widgets declare their own data, but it adds a dependency and you have to design cache keys {e12}.
- **Over-preloading.** Preloading data for widgets the user never sees (hidden tabs, bottom of the page) wastes bandwidth and server load {e12}. The react.dev example starts the comments promise on the server but waits for it on the client with `use`, because that part is below the fold and lower priority {e4}. Preloaded promises must also be cached by the dashboard id from the URL plus the widget name, not by the widget name alone: in the repro, switching from dashboard A to B with a cache keyed by name sends no new request and the screen still shows A's data {e8}. With the id in the key nobody has to actively evict the old promise, because a new id makes the component read a different promise {e8}. The cost is that the old dashboard's entries stay in the cache, so cap the number of entries or clear them when leaving the page {e12}.
- **Server Components are not free.** They need a bundler or framework that supports them, and React says the underlying APIs used to build a Server Components bundler or framework do not follow semver and may break between React 19.x minors {e4}.
- **One boundary versus many.** One boundary reveals the group together but waits for the slowest part {e3}. Many boundaries reveal earlier but the layout jumps several times, so each tile's fallback should reserve the tile's exact size {e12}. Do not wrap every component: where the loading states go should come from the design {e3}.
## Follow-up questions
- **Do Suspense, plus React 19's "pre-warming", or a library like TanStack Query make requests run in parallel by themselves?** No. Suspense only picks a fallback while waiting, and creating promises during render still delays requests and can create waterfalls {e2}. According to the React 19 upgrade guide, when a component suspends, React commits the fallback immediately and then schedules another render of the suspended siblings to "pre-warm" requests {e11}. That does not help a parent-child waterfall, because the child is not rendered while the parent is still waiting for data {e8}. The repro, running under `act`, even shows the sibling widgets starting one after another, so do not treat pre-warming as the fix {e8}. A library does not do it automatically either: React says that if you build your own caching solution you have to add logic to avoid waterfalls by preloading data or hoisting data requirements to routes {e1}. By inference, a widget that calls the hook inside itself still only sends its request once it renders, like the repro's `use()` variant that creates the promise in the child {e13}.
- **With one promise per widget read by `use()` inside its own boundary, what happens to the page when the `Orders` API returns 500? Does Suspense isolate the error?** No. If the promise passed to `use` is rejected, the error propagates to the nearest Error Boundary, not to a Suspense boundary {e2}. With no Error Boundary at all, React removes the whole UI from the screen {e14}. The repro measures both cases: without an Error Boundary the DOM ends up empty, with one Error Boundary per widget `Sales` and `Traffic` stay and the `Orders` tile shows an error {e8}. An Error Boundary cannot currently be written as a function component, so either write a class component or use the `react-error-boundary` package {e14}.
- **`Orders` really needs a field from the config, and the app is a Vite SPA without Server Components: what can you still remove, and what is the minimum total time?** Still start the config, `Sales` and `Traffic` right away, and chain only `Orders` after the config with `configPromise.then(...)`, like the repro's dependent-`Orders` variant {e8}. The minimum is max(slowest independent request, config plus dependent request); with the problem's numbers that is 400 + 800 = 1200 ms {e9}. If each tile has its own boundary outside the branch waiting for the config, the independent tiles do not wait for the dependent one: the repro has a variant where exactly `Orders` depends on the config, `Orders` starts at 400 and appears at 1200 virtual ms, while `Sales` still appears at 300 and `Traffic` at 500 virtual ms {e8}. Going below that means removing the second round trip from the user's network, with one server-side endpoint that does both steps (a BFF) {e12}.
- **Preloaded promises are cached by widget name. The user switches from dashboard A to B (the id in the URL changes) without reloading the page: how do you avoid showing A's data, and who invalidates the old promise?** Put the dashboard id into the cache key, and let whatever preloads run again when the param changes: with React Router, a route loader is revalidated when its own route params change {e15}. The repro measures both: with a cache keyed by widget name, the switch sends no new request and the screen still shows A's data; with a cache keyed by dashboard id, there are 3 new requests and the screen shows only B's data {e8}. Nobody has to evict the old promise, because a new id makes the component read a different promise {e8}. A late response for A does not leak onto the screen either: in the repro, A's `Traffic` and `Orders` arrive at 500 and 800 virtual ms, after the switch at 300 virtual ms, and the user never sees A's data {e8}. As for what the user sees while B loads: a boundary that was showing content and suspends again shows the fallback again, unless the update came from `startTransition` or `useDeferredValue` {e3}. Suspense-enabled routers are expected to wrap navigations in Transitions, and during a Transition React avoids hiding already revealed content, so A's data may stay on screen while B loads {e3}. To show the fallback instead of another dashboard's data, put a `key` equal to the dashboard id on the boundary or a component above it, so React treats it as different content and resets the boundary {e3}.
- **Do Server Components remove waterfalls?** Not automatically. Nested async components still load after their parent, and React only notes that this is fast if the data is co-located {e4}. To avoid blocking, create the promise on the server without `await`, pass it to a Client Component and read it with `use`, because `await` in an async component makes React suspend and this works across the server and client boundary with Suspense streaming {e4}.
## 60-second model answer
This is a network waterfall: children only fetch after the parent's fetch finishes, so the wait is the parent plus the slowest widget, not just the slowest request {e1}. I measure it in the throttled Network panel: the Waterfall column shows a staircase, and Initiator points at the widget's effect {e5}. The key question is whether the widget really needs the parent's data. If not, I start every request at once by hoisting to the route or preloading, and in the repro the time drops from 1200 to 800 virtual ms {e8}. If it does, I start independent requests at once and chain only the dependent one after the config {e8}. A BFF or Server Components removes that wait too {e12}. The trap is switching to Suspense while still creating the promise in the child {e2}. Finally, Suspense boundaries follow the loading sequence the design wants {e3}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useEffect
  ghi-chu: Deep Dive về fetch trong effect. Viết rằng fetch trực tiếp trong effect dễ tạo network waterfall (cha render, fetch, render con, rồi con mới fetch), chậm hơn đáng kể so với fetch song song khi mạng không nhanh. Liệt kê TanStack Query, useSWR, React Router, và nói tự xây thì phải thêm dedupe request, cache response và tránh waterfall bằng preload dữ liệu hoặc đưa yêu cầu dữ liệu lên route. Mục Caveats viết rằng nếu Effect không do tương tác (như click) gây ra, React thường để trình duyệt vẽ màn hình đã cập nhật trước khi chạy Effect.
- id: e2
  loai: nguon
  url: https://react.dev/reference/react/use
  ghi-chu: Tài liệu use của React 19.3. Viết rằng lý tưởng là tạo promise trước khi render (event handler, route loader, Server Component) rồi truyền cho component gọi use, và rằng fetch lười trong lúc render làm request bị trễ và có thể tạo waterfall. Mục Error Boundary viết "If the Promise passed to use is rejected, the error propagates to the nearest Error Boundary." và có ví dụ fallback với nút "Try again".
- id: e3
  loai: nguon
  url: https://react.dev/reference/react/Suspense
  ghi-chu: Tài liệu Suspense. Mặc định cả cây trong Suspense là một khối; boundary lồng nhau được thay fallback khi phần nội dung kế tiếp sẵn sàng; boundary không nên chi tiết hơn trình tự tải muốn người dùng thấy, nên hỏi designer; React hiện nội dung đã suspend tối đa một lần mỗi 300ms và gom các boundary sẵn sàng trong cửa sổ đó; framework hỗ trợ Suspense giữ cache promise và gọi use. Boundary đang hiện nội dung mà suspend lại thì hiện lại fallback, trừ khi cập nhật đến từ startTransition hoặc useDeferredValue; router hỗ trợ Suspense được kỳ vọng bọc điều hướng trong Transition; trong Transition React tránh ẩn nội dung đã hiện; đặt key khác (ví dụ id) lên boundary hoặc component phía trên thì React coi là nội dung khác và reset boundary.
- id: e4
  loai: nguon
  url: https://react.dev/reference/rsc/server-components
  ghi-chu: Tài liệu Server Components. Server Components chạy trên web server lúc có request, truy cập tầng dữ liệu không cần dựng API; component async lồng nhau tải sau cha "but is fast if data is co-located"; có thể tạo promise ở server và chờ ở client bằng use cho phần dưới màn hình đầu, ít ưu tiên; await trong component async làm React suspend, chạy qua ranh giới server và client cùng streaming của Suspense; API dựng bundler hay framework cho RSC không theo semver giữa các bản minor 19.x.
- id: e5
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/network/reference
  ghi-chu: Chrome DevTools Network reference. Cột Waterfall mặc định xếp theo thời điểm bắt đầu request; giữ Shift và rê chuột để thấy initiator (xanh) và dependency (đỏ); rê lên cột Initiator để xem stack trace dẫn tới request; menu Throttling có preset fast 4G, slow 4G, 3G.
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all
  ghi-chu: MDN nói Promise.all fulfill khi mọi promise fulfill, reject ngay khi một promise reject với lý do reject đầu tiên, và khuyên dùng allSettled khi cần kết quả cuối của mọi promise.
- id: e7
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Performance/measure
  ghi-chu: MDN nói measure() tạo một PerformanceMeasure biểu diễn khoảng thời gian giữa hai mark trên performance timeline của trình duyệt, và nếu chỉ truyền tên thì mốc bắt đầu là 0, mốc kết thúc là giá trị performance.now().
- id: e8
  loai: chay
  repro: repro/react-16/
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng thêm skeleton là cách phản ứng hay gặp và không rút thời gian tải, chưa có nguồn thống kê. Phần skeleton không làm request bắt đầu sớm hơn đã có repro ở e8.
- id: e11
  loai: nguon
  url: https://react.dev/blog/2024/04/25/react-19-upgrade-guide
  ghi-chu: Hướng dẫn nâng cấp React 19, mục cải tiến Suspense. Viết rằng khi một component suspend, React commit fallback của boundary gần nhất ngay mà không chờ render cả cây anh em, rồi sau khi fallback commit thì lên lịch render lại các anh em bị suspend để pre-warm request.
- id: e12
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và suy luận thiết kế (phụ thuộc dữ liệu thật giữa cha và con, gộp hai bước vào một endpoint phía server kiểu BFF để bỏ lượt khứ hồi thứ hai, chi phí bảo trì khi đưa dữ liệu lên route, băng thông khi preload quá tay, thư viện cache cho widget tự khai báo dữ liệu nhưng thêm phụ thuộc và phải thiết kế key cache, giao diện nhảy khi nhiều boundary hiện lần lượt và cách giữ chỗ kích thước cho fallback, entry của dashboard cũ còn nằm trong cache promise nên cần giới hạn số entry hoặc dọn khi rời trang, BFF hoặc Server Components bỏ được lượt chờ của request phụ thuộc), chưa có nguồn chính thức hay số đo.
- id: e13
  loai: chua-kiem
  ghi-chu: Suy luận, bài đã ghi rõ là suy luận. Chưa có repro với TanStack Query vì gói này không có trong package.json của repo; repro e8 chỉ kiểm biến thể use() tạo promise trong con.
- id: e14
  loai: nguon
  url: https://react.dev/reference/react/Component
  ghi-chu: Tài liệu Component, mục bắt lỗi render bằng Error Boundary. Viết "By default, if your application throws an error during rendering, React will remove its UI from the screen." và "There is currently no way to write an Error Boundary as a function component.", gợi ý dùng gói react-error-boundary.
- id: e15
  loai: nguon
  url: https://reactrouter.com/start/data/route-object
  ghi-chu: Tài liệu React Router (Data Mode), mục shouldRevalidate. Viết "A route loader is revalidated when:" và liệt kê "its own route params change", thay đổi URL search params, và sau khi action trả mã không lỗi.
:::
