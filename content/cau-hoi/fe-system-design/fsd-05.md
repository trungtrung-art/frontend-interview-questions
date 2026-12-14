---
id: fsd-05
mang: fe-system-design
tang: sau
tags: [bff, graphql, api-layer, caching, network-waterfall]
lien-quan: [react-16, react-23, js-04, js-09]
cap-nhat: 2026-12-14
---

:::vi
# Trang tổng quan trên mobile gọi 12 API nối đuôi nhau: thêm BFF, chuyển sang GraphQL, hay chỉ sửa ở client, và cache đặt ở tầng nào
## Tình huống
Đề bài: app ngân hàng có trang tổng quan trên web mobile gồm sáu widget: số dư, giao dịch gần đây, thẻ, khoản vay, ưu đãi, thông báo. Mỗi widget tự gọi service của mình, tổng cộng 12 request, và vài request chỉ bắt đầu sau khi request khác trả về id. Trên mạng di động, trang mất khoảng 4 giây mới hiện đủ {e9}.

Trong buổi họp kiến trúc có ba đề xuất: (a) "chuyển hết sang GraphQL", (b) "thêm một BFF cho app", (c) "cache mọi response ở CDN cho nhanh".
## Câu hỏi
Bạn chọn hướng nào cho lớp API của trang này, vì sao, và cache nên nằm ở những tầng nào? Đề xuất nào trong ba đề xuất là nguy hiểm?
## Sơ đồ
Trước và sau khi gộp ở BFF:

```mermaid
sequenceDiagram
  participant C as Client mobile
  participant B as BFF
  participant S as Các service
  Note over C,S: Trước: client tự gọi, nhiều vòng mạng di động
  C->>S: GET tài khoản
  S-->>C: id tài khoản
  C->>S: GET giao dịch theo id
  C->>S: GET thẻ theo id
  Note over C,S: Sau: một vòng mạng di động
  C->>B: GET dashboard
  B->>S: gọi song song gần service
  S-->>B: dữ liệu từng service
  B-->>C: đúng hình dữ liệu màn hình cần
```

Các tầng cache từ gần tới xa:

```mermaid
flowchart LR
  UI["Component"] --> QC["Cache client theo key: dedupe, làm mới nền"]
  QC -->|"miss hoặc stale"| SWC["Service Worker: Cache API"]
  SWC -->|"miss"| CDN["CDN: chỉ dữ liệu công khai"]
  CDN -->|"miss hoặc private"| BFF["BFF: gộp, đổi hình, giữ token"]
  BFF --> S1["Service A"]
  BFF --> S2["Service B"]
```
## Cách xử lý
**1. Làm rõ yêu cầu.** Hỏi: có bao nhiêu loại client (web mobile, app native, desktop), tổ chức đã có GraphQL chưa, team frontend có vận hành được một service không, dữ liệu nào là cá nhân và dữ liệu nào công khai, độ tươi cần thiết của từng widget. Câu hỏi thật không phải "REST hay GraphQL" mà là ai quyết định hình dạng dữ liệu màn hình cần, và cache nằm ở tầng nào; đây là khung kinh nghiệm {e10}.

**2. Đo trước khi chọn.** Ở DevTools Network với throttling mobile, xem waterfall: request nào chờ request nào. RUM cho LCP p75 của route. Bước đo này là đề xuất chưa chạy trên hệ thống thật {e10}.

**3. Phương án.**
- **Sửa ở client:** đưa việc tải dữ liệu lên mức route để các request độc lập chạy song song thay vì mỗi widget tự gọi khi mount. Rẻ nhất, nhưng không bỏ được các vòng mạng phụ thuộc nhau (cần id từ request trước) {e10}.
- **[[BFF]]:** một tầng server gắn chặt với một trải nghiệm người dùng, thường do chính team làm UI duy trì, nên dễ định nghĩa và đổi API theo UI {e2}. Sam Newman chỉ ra trên mobile, mở nhiều kết nối tới server làm hao pin và tốn gói dữ liệu {e2}. Một lời gọi vào BFF thường thành nhiều lời gọi xuống các microservice, và BFF nên chạy song song càng nhiều càng tốt {e2}.
- **GraphQL:** client mô tả đúng các trường cần trong một request. Server GraphQL phải nhận `POST` cho query và mutation, và có thể nhận `GET` cho query {e1}.

**4. Quyết định.** Với tổ chức chưa có GraphQL và một trải nghiệm mobile rõ ràng, tôi chọn một endpoint `GET /dashboard` ở BFF trả đúng dữ liệu màn hình cần: chuỗi phụ thuộc giữa các service chạy gần service, client chỉ trả một vòng mạng di động {e2}. Song song đó, ở client vẫn đưa request lên mức route để các phần độc lập không nối đuôi {e10}. Nếu tổ chức đã có GraphQL thì một query cho cả màn hình đạt cùng mục tiêu {e1}. BFF cũng là chỗ tự nhiên để giữ token ở server và chỉ đưa cookie `HttpOnly` cho trình duyệt; đây là nhận định thiết kế {e10}.

**5. Cache theo tầng.**
- **Cache dữ liệu ở client theo key**, ví dụ TanStack Query. Mặc định, query không còn dùng bị dọn khỏi cache sau 5 phút {e3}. Query lỗi được thử lại 3 lần với backoff lũy thừa {e3}. Dữ liệu được làm mới khi cửa sổ được focus lại hoặc mạng nối lại {e3}.
- **CDN chỉ cho dữ liệu công khai.** MDN nói shared cache như proxy hay CDN lưu một response rồi dùng lại cho nhiều người, nên tránh lưu nội dung cá nhân vào đó {e4}. Private cache ở client mới là nơi lưu và dùng lại nội dung cá nhân của một người {e4}. Ưu đãi chung có thể cache ở CDN; số dư thì không.
- **Cache ở BFF:** đặt reverse proxy trước BFF để cache kết quả đã gộp, nhưng thời hạn của nó phải ngắn bằng phần tươi nhất trong khối gộp {e2}.

**6. Kiểm chứng.** Số request và độ sâu waterfall của route giảm, LCP p75 trên RUM cải thiện sau khi đủ dữ liệu. Kiểm header của response cá nhân không cho shared cache lưu. Đây là các phép kiểm đề xuất {e10}.
## Bẫy: cách sửa hiển nhiên mà sai
**Cache mọi response ở CDN (đề xuất c).** Đây là đề xuất nguy hiểm: shared cache lưu một response và dùng lại cho nhiều người dùng {e4}. Số dư của người này có thể được trả cho người khác. Dữ liệu cá nhân phải đánh dấu chỉ cho private cache hoặc không cache {e4}.

**"Chuyển hết sang GraphQL" như cách sửa tốc độ.** GraphQL không tự bỏ các lời gọi phụ thuộc phía server: một truy vấn ban đầu có thể kéo theo N truy vấn tiếp theo để lấy dữ liệu cho các trường lồng nhau, gọi là [[N+1 problem]] {e5}. Cách xử lý thường là gom lô, ví dụ dùng DataLoader {e5}. Chuyển cả tổ chức sang GraphQL chỉ để sửa một trang là quá tay khi một endpoint BFF làm được {e10}.

**Một BFF dùng chung cho mọi client.** Sam Newman cảnh báo càng nhiều loại client dùng chung một BFF, BFF càng dễ phình vì gánh nhiều mối quan tâm {e2}. Hướng dẫn hay được trích là "one experience, one BFF" {e2}.
## Đánh đổi
- **BFF là thêm một service.** Phải deploy, giám sát, trực sự cố. Khi chỉ có một client và API sẵn có đã khớp màn hình, hoặc team frontend không vận hành được service, thì chưa cần BFF {e10}.
- **Nhiều BFF lặp logic.** Một BFF cho mỗi giao diện dễ dẫn tới lặp code giữa các BFF {e2}. Gộp chúng lại thành một Edge API chung thì nhiều lần dẫn tới code phình với nhiều mối quan tâm dồn vào một chỗ {e2}.
- **GraphQL và cache HTTP.** Query đi bằng `GET` giúp cache HTTP hoặc CDN {e1}. Nhưng document dài có thể vượt giới hạn độ dài URL của trình duyệt và CDN {e1}. Persisted documents cho client gửi một mã định danh ngắn thay cho cả văn bản query {e1}. Mutation thì luôn phải đi bằng `POST` {e1}.
- **BFF giữ logic nghiệp vụ.** Giữ BFF mỏng, chỉ gộp và đổi hình dữ liệu, nếu không nó thành một monolith thứ hai; đây là nhận định kinh nghiệm {e10}.
## Câu đào sâu
- **Một service sau BFF chậm hoặc lỗi: cả trang trắng à?** Không nên. BFF trả phần đã có và đánh dấu widget lỗi để client hiện trạng thái lỗi riêng cho widget đó, kèm timeout cho từng lời gọi xuống. Đây là nhận định thiết kế, liên quan câu js-09 về `Promise.all` {e10}.
- **Server trả `429`: client thử lại thế nào?** `429` có thể kèm header `Retry-After` cho biết bao lâu mới gửi lại {e6}. Client tôn trọng `Retry-After`; không có thì backoff lũy thừa có jitter. Lỗi `4xx` do request sai thì thử lại vô ích {e10}.
- **Người dùng chuyển tiền ở tab khác, số dư ở tab này còn cũ?** Cache client làm mới khi cửa sổ được focus lại {e3}. Sau mutation thì invalidate các key liên quan, hoặc nhận sự kiện realtime để invalidate {e10}.
- **Spec GraphQL over HTTP đã ổn định chưa?** Chưa: graphql.org nói đặc tả GraphQL-over-HTTP chi tiết vẫn đang được phát triển, chưa hoàn tất {e1}.
- **Server Components hay route handler của framework có phải là BFF?** Về vai trò thì gần giống: code server do team frontend viết, gộp dữ liệu cho một UI. Khác ở chỗ nó gắn vào framework render; đây là nhận định thiết kế {e10}.
## Trả lời mẫu 60 giây
Tôi tách hai câu hỏi: ai quyết định hình dạng dữ liệu màn hình cần, và cache nằm ở đâu. Trang chậm vì 12 request nối đuôi trên mạng di động. Ở client, tôi đưa request lên mức route để phần độc lập chạy song song. Phần phụ thuộc thì gộp vào một endpoint BFF: BFF gắn với một trải nghiệm, do team UI giữ, gọi song song các service ở gần, client chỉ trả một vòng mạng {e2}. Nếu tổ chức đã có GraphQL thì một query cho cả màn hình cũng được, nhưng phải xử lý N+1 phía server bằng gom lô {e5}. Về cache, client cache theo key và làm mới nền {e3}; CDN chỉ cho dữ liệu công khai, vì shared cache dùng lại một response cho nhiều người {e4}. Đề xuất cache mọi thứ ở CDN là nguy hiểm nhất. Đánh đổi của BFF là thêm một service phải vận hành. Tôi kiểm bằng số request, độ sâu waterfall và LCP p75 trên RUM.
:::

:::en
# A mobile overview page makes 12 chained API calls: add a BFF, move to GraphQL, or just fix the client, and which layers should cache
## Scenario
The setup: a banking app has an overview page on mobile web with six widgets: balance, recent transactions, cards, loans, offers, notifications. Each widget calls its own service, 12 requests in total, and some requests only start after another returns an id. On a mobile network the page takes about 4 seconds to fully appear {e9}.

In an architecture meeting there are three proposals: (a) "move everything to GraphQL", (b) "add a BFF for the app", (c) "cache every response on the CDN to make it fast".
## Question
Which direction do you take for this page's API layer, why, and which layers should hold caches? Which of the three proposals is dangerous?
## Diagram
Before and after aggregating in a BFF:

```mermaid
sequenceDiagram
  participant C as Mobile client
  participant B as BFF
  participant S as Services
  Note over C,S: Before: the client calls each one, many mobile round trips
  C->>S: GET account
  S-->>C: account id
  C->>S: GET transactions by id
  C->>S: GET cards by id
  Note over C,S: After: one mobile round trip
  C->>B: GET dashboard
  B->>S: parallel calls close to the services
  S-->>B: data from each service
  B-->>C: exactly the shape the screen needs
```

Cache layers from nearest to farthest:

```mermaid
flowchart LR
  UI["Component"] --> QC["Client cache by key: dedupe, background refresh"]
  QC -->|"miss or stale"| SWC["Service Worker: Cache API"]
  SWC -->|"miss"| CDN["CDN: public data only"]
  CDN -->|"miss or private"| BFF["BFF: aggregate, reshape, hold tokens"]
  BFF --> S1["Service A"]
  BFF --> S2["Service B"]
```
## How to approach it
**1. Clarify requirements.** Ask: how many kinds of client are there (mobile web, native app, desktop), does the organization already have GraphQL, can the frontend team operate a service, which data is personal and which is public, how fresh does each widget need to be. The real question is not "REST or GraphQL" but who decides the shape of the data the screen needs, and at which layer caching lives; this is an experience-based framework {e10}.

**2. Measure before choosing.** In DevTools Network with mobile throttling, look at the waterfall: which request waits on which. Use RUM for the route's p75 LCP. This measurement step is a proposal not run on a real system {e10}.

**3. Options.**
- **Fix it on the client:** lift data loading to the route level so independent requests run in parallel instead of each widget fetching on mount. Cheapest, but it cannot remove dependent round trips (needing an id from an earlier request) {e10}.
- **[[BFF]]:** a server layer tightly coupled to one user experience, typically maintained by the same team as the UI, which makes it easier to define and adapt the API as the UI requires {e2}. Sam Newman points out that on mobile, opening lots of connections to server-side resources drains battery life and limited data plans {e2}. A single call into a BFF commonly results in multiple downstream calls to microservices, and the BFF should run as many of them in parallel as possible {e2}.
- **GraphQL:** the client describes exactly the fields it needs in one request. A GraphQL server must handle `POST` for queries and mutations, and may also accept `GET` for queries {e1}.

**4. Decision.** With an organization that has no GraphQL yet and one clear mobile experience, I pick a `GET /dashboard` endpoint in a BFF that returns exactly what the screen needs: the dependency chain between services runs close to the services, and the client pays one mobile round trip {e2}. In parallel, on the client I still lift requests to the route level so independent parts do not chain {e10}. If the organization already has GraphQL, one query for the whole screen achieves the same goal {e1}. A BFF is also a natural place to keep tokens on the server and give the browser only an `HttpOnly` cookie; this is a design observation {e10}.

**5. Caching by layer.**
- **A client data cache by key**, for example TanStack Query. By default, inactive queries are garbage collected after 5 minutes {e3}. Failed queries are retried 3 times with exponential backoff {e3}. Data is refreshed when the window is refocused or the network reconnects {e3}.
- **CDN for public data only.** MDN says a shared cache such as a proxy or CDN stores one response and reuses it for many users, so personalized content should not be cached there {e4}. A private cache on the client is where one user's personalized content can be stored and reused {e4}. Shared offers can be cached on the CDN; the balance cannot.
- **Caching at the BFF:** put a reverse proxy in front of the BFF to cache aggregated results, but its expiry must be as short as the freshest piece of content in the aggregation {e2}.

**6. Verify.** The route's request count and waterfall depth drop, and p75 LCP in RUM improves once enough data comes in. Check that personal responses carry headers that keep shared caches from storing them. These are proposed checks {e10}.
## Trap: the obvious fix that is wrong
**Caching every response on the CDN (proposal c).** This is the dangerous one: a shared cache stores one response and reuses it for many users {e4}. One user's balance could be served to someone else. Personal data must be marked for private caches only, or not cached {e4}.

**"Move everything to GraphQL" as a speed fix.** GraphQL does not remove dependent calls on the server by itself: an initial request can lead to N follow-up requests to resolve nested fields, the [[N+1 problem]] {e5}. The usual fix is batching, for example with DataLoader {e5}. Moving a whole organization to GraphQL to fix one page is overkill when one BFF endpoint does the job {e10}.

**One BFF shared by every client.** Sam Newman warns that the more kinds of client share a single BFF, the more it tends to bloat by handling multiple concerns {e2}. The often-quoted guideline is "one experience, one BFF" {e2}.
## Trade-offs
- **A BFF is one more service.** It must be deployed, monitored and supported on call. With a single client and an existing API that already fits the screen, or a frontend team that cannot operate a service, you do not need a BFF yet {e10}.
- **Several BFFs duplicate logic.** One BFF per interface easily leads to duplication between the BFFs {e2}. Merging them back into one general Edge API has repeatedly led to bloated code with many concerns squashed together {e2}.
- **GraphQL and HTTP caching.** Queries sent via `GET` help HTTP or CDN caching {e1}. But long documents can exceed the URL length limits that browsers and CDNs impose {e1}. Persisted documents let the client send a short identifier instead of the full query text {e1}. Mutations must always use `POST` {e1}.
- **A BFF holding business logic.** Keep the BFF thin, only aggregating and reshaping data, or it becomes a second monolith; this is an experience-based observation {e10}.
## Follow-up questions
- **A service behind the BFF is slow or failing: does the whole page go blank?** It should not. The BFF returns what it has and flags the failed widget so the client shows an error state just for that widget, with a timeout on each downstream call. This is a design observation, related to question js-09 on `Promise.all` {e10}.
- **The server returns `429`: how does the client retry?** A `429` may include a `Retry-After` header saying how long to wait before trying again {e6}. The client honors `Retry-After`; without it, exponential backoff with jitter. Retrying a `4xx` caused by a bad request is pointless {e10}.
- **The user transfers money in another tab and this tab's balance is stale?** The client cache refreshes when the window is refocused {e3}. After a mutation, invalidate the related keys, or receive a realtime event to invalidate them {e10}.
- **Is the GraphQL over HTTP spec stable?** Not yet: graphql.org says the detailed GraphQL-over-HTTP specification is still in development and not yet finalized {e1}.
- **Are Server Components or a framework's route handlers a BFF?** In role they are close: server code written by the frontend team that aggregates data for one UI. The difference is that it is tied to the rendering framework; this is a design observation {e10}.
## 60-second model answer
I split it into two questions: who decides the shape of the data a screen needs, and where caching lives. The page is slow because 12 requests chain over a mobile network. On the client, I lift requests to the route level so independent parts run in parallel. The dependent parts go into one BFF endpoint: a BFF is tied to one experience, owned by the UI team, calls the services in parallel close to them, and the client pays one round trip {e2}. If the organization already has GraphQL, one query for the whole screen also works, but you must handle N+1 on the server with batching {e5}. For caching, the client caches by key and refreshes in the background {e3}; the CDN only holds public data, because a shared cache reuses one response for many users {e4}. Caching everything on the CDN is the most dangerous proposal. The BFF's trade-off is one more service to run. I verify with request count, waterfall depth and p75 LCP in RUM.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://graphql.org/learn/serving-over-http/
  ghi-chu: "graphql.org Serving over HTTP: server phải nhận POST cho query và mutation, có thể nhận GET cho query; mutation phải dùng POST; GET giúp HTTP caching hoặc edge caching ở CDN nhưng query parameters \"may exceed the limits that browsers and CDNs impose on URL lengths\"; persisted documents, automatic persisted queries, trusted documents cho client gửi mã định danh ngắn; đặc tả GraphQL-over-HTTP \"currently in development. Though not yet finalized\"."
- id: e2
  loai: nguon
  url: https://samnewman.io/patterns/architectural/bff/
  ghi-chu: "Sam Newman, Backends For Frontends: BFF \"tightly coupled to a specific user experience\", thường do cùng team UI duy trì; trên mobile mở nhiều kết nối \"can drain battery life and limited data plans\"; một lời gọi vào BFF thành nhiều lời gọi xuống microservice, nên chạy song song; nhiều client dùng chung một BFF dễ \"become bloated\"; 'one experience, one BFF'; lặp code giữa các BFF, gộp thành Edge API chung dẫn tới \"highly bloated code\"; reverse proxy trước BFF với expiry ngắn bằng phần tươi nhất."
- id: e3
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults
  ghi-chu: "TanStack Query Important Defaults: query inactive bị garbage collect sau 5 phút; query lỗi \"silently retried 3 times, with exponential backoff delay\"; làm mới khi \"The window is refocused\" và \"The network is reconnected\"."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control
  ghi-chu: "MDN Cache-Control: shared cache (proxy, CDN) lưu một response và dùng lại cho nhiều người, \"developers should avoid storing personalized contents to be cached in the shared cache\"; private cache \"can store and reuse personalized content for a single user\"."
- id: e5
  loai: nguon
  url: https://graphql.org/learn/performance/
  ghi-chu: "graphql.org Performance: \"This is known as the N+1 problem\", một request ban đầu kéo theo N request tiếp theo; \"commonly solved by a batching technique\" dùng công cụ như DataLoader."
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/429
  ghi-chu: "MDN 429 Too Many Requests: \"A Retry-After header may be included to this response to indicate how long a client should wait before making the request again.\""
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: "Nhận định kinh nghiệm thiết kế (khung câu hỏi, cách đo waterfall, đưa request lên mức route, BFF giữ token và cookie HttpOnly, GraphQL quá tay cho một trang, chi phí vận hành BFF, giữ BFF mỏng, lỗi từng phần, không retry 4xx, invalidate sau mutation, Server Components như BFF, cách kiểm), chưa kiểm bằng repro hay nguồn chính thức."
:::
