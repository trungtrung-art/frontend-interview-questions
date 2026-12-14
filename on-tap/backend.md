# Ôn phỏng vấn Senior Frontend: Backend cho frontend dev

> **Cách dùng trang này.** Trang này dành cho frontend dev cần nói chuyện ngang hàng với backend: thiết kế API, đọc được một query chậm, hiểu vì sao job chạy hai lần, viết được một BFF Node không sập. Không cần sâu như backend engineer. Mỗi mục đọc theo thứ tự **Cốt lõi → Sơ đồ → Tình huống → Câu hỏi**. Gặp câu hỏi thì tự trả lời thành tiếng trước khi đọc đáp án. Trước buổi phỏng vấn, chỉ cần đọc lại bảng **Ôn nhanh 1 trang** ở cuối.
>
> Khẳng định cụ thể (ngữ nghĩa HTTP, mặc định, giới hạn, hành vi công cụ) lấy từ nguồn chính thức có link ngay tại chỗ, từ bài đã qua kiểm `content/cau-hoi/backend/be-01.md`, hoặc đã tự chạy bằng Node 22.15.1. Code mẫu trong trang là **minh họa, chưa chạy** trừ chỗ ghi rõ "đã chạy". Chỗ có dấu 💭 là lời khuyên thiết kế suy ra từ kinh nghiệm, chưa có nguồn trực tiếp: hãy coi là gợi ý để bàn, không phải sự thật đã kiểm.

## Mục lục

0. [Bức tranh tổng quan: một request đi qua những đâu](#0-bức-tranh-tổng-quan-một-request-đi-qua-những-đâu)
1. [REST và ngữ nghĩa HTTP: method, status code, lost update](#1-rest-và-ngữ-nghĩa-http-method-status-code-lost-update)
2. [Idempotency và idempotency key cho thanh toán](#2-idempotency-và-idempotency-key-cho-thanh-toán)
3. [Phân trang, versioning và định dạng lỗi](#3-phân-trang-versioning-và-định-dạng-lỗi)
4. [GraphQL: N+1, DataLoader, cái giá của query linh hoạt](#4-graphql-n1-dataloader-cái-giá-của-query-linh-hoạt)
5. [tRPC, RPC và BFF](#5-trpc-rpc-và-bff)
6. [Cơ sở dữ liệu: SQL hay NoSQL, index, transaction, N+1 query](#6-cơ-sở-dữ-liệu-sql-hay-nosql-index-transaction-n1-query)
7. [Cache với Redis: cache-aside, TTL, invalidation, stampede](#7-cache-với-redis-cache-aside-ttl-invalidation-stampede)
8. [Server Node: event loop, streaming response, timeout và tắt êm](#8-server-node-event-loop-streaming-response-timeout-và-tắt-êm)
9. [Queue và background job: retry, backoff, at-least-once, outbox](#9-queue-và-background-job-retry-backoff-at-least-once-outbox)
10. [Rate limiting và xác thực phía server](#10-rate-limiting-và-xác-thực-phía-server)
11. [Observability và health check: log, trace, probe](#11-observability-và-health-check-log-trace-probe)
12. [Lỗi giữa các service: timeout, retry, circuit breaker](#12-lỗi-giữa-các-service-timeout-retry-circuit-breaker)
13. [Ôn nhanh 1 trang](#13-ôn-nhanh-1-trang)
14. [Thuật ngữ Anh–Việt](#14-thuật-ngữ-anhviệt)

---

## 0. Bức tranh tổng quan: một request đi qua những đâu

Phỏng vấn senior frontend hiếm khi hỏi "viết một API CRUD". Họ hỏi những chỗ frontend **chạm** vào backend và trả giá khi backend làm sai: client retry một POST thanh toán, danh sách vô hạn bị lặp phần tử, GraphQL query làm DB nghẹt, BFF Node treo vì một regex, cache hết hạn cùng lúc làm sập DB, job gửi mail chạy hai lần.

Ba ý xuyên suốt cả trang:

- **Mạng không đáng tin.** Request có thể thành công ở server nhưng client không nhận được trả lời. Mọi thứ có thể bị **gửi lại**, nên thao tác ghi phải chịu được việc lặp: đó là **idempotency** (tính lũy đẳng: làm một lần hay nhiều lần cho cùng kết quả). RFC 9110 nói rõ lợi ích của method idempotent là request có thể được lặp lại tự động khi lỗi giao tiếp xảy ra trước khi client đọc được trả lời ([RFC 9110 §9.2.2](https://www.rfc-editor.org/rfc/rfc9110.html#name-idempotent-methods)).
- **Mỗi tầng có một giới hạn.** Connection pool của DB, event loop của Node, bộ nhớ Redis, quota của API bên thứ ba. Thiết kế tốt là biết tầng nào sẽ nghẽn trước và cho nó **thất bại có kiểm soát** (429, 503, hàng đợi có trần) thay vì sập dây chuyền.
- **Thấy được thì mới sửa được.** Log có trace ID, metric p99, health check đúng nghĩa. Không có chúng thì mọi tình huống dưới đây chỉ còn là đoán.

```mermaid
flowchart LR
  B["Trình duyệt / app"] -->|"HTTPS"| CDN["CDN, cache HTTP"]
  CDN --> GW["API gateway: rate limit, xác thực"]
  GW --> BFF["BFF Node: gộp dữ liệu cho UI"]
  BFF -->|"REST / GraphQL / RPC"| S1["Service đơn hàng"]
  BFF --> S2["Service người dùng"]
  S1 --> DB[("SQL: Postgres")]
  S1 --> R[("Redis cache")]
  S1 -->|"sự kiện, job"| Q["Queue / Kafka"]
  Q --> W["Worker: email, thanh toán, báo cáo"]
  W --> EXT["API bên thứ ba"]
  OT["OpenTelemetry: log, trace, metric"] -.-> BFF
  OT -.-> S1
  OT -.-> W
```

Mỗi mũi tên trong sơ đồ là một chỗ có thể chậm, lỗi hoặc bị gửi lặp. Các mục dưới đây đi lần lượt từ hợp đồng API (mục 1–5), qua tầng dữ liệu (6–7), tới runtime Node (8), bất đồng bộ (9) và vận hành (10–12).

---

## 1. REST và ngữ nghĩa HTTP: method, status code, lost update

### Cốt lõi

**REST** ở mức thực dụng là: mỗi thứ nghiệp vụ là một **resource** (tài nguyên) có URL (`/orders/123`), thao tác qua method HTTP với ngữ nghĩa chuẩn, trạng thái báo bằng status code chuẩn. Cái lợi không nằm ở "đẹp", mà ở chỗ mọi tầng trung gian (trình duyệt, CDN, proxy, thư viện client, công cụ giám sát) **hiểu được** ngữ nghĩa đó mà không cần đọc code của bạn.

Hai tính chất senior phải nói được ngay, theo RFC 9110:

- **Safe** (an toàn, chỉ đọc): GET, HEAD, OPTIONS, TRACE ([RFC 9110 §9.2.1](https://www.rfc-editor.org/rfc/rfc9110.html#name-safe-methods)). Vì thế prefetch, crawler, CDN được phép tự gọi GET. Một endpoint `GET /logout` hay `GET /delete?id=` là phá hợp đồng này.
- **Idempotent**: PUT, DELETE và các method safe. POST thì không, và client **không nên tự động retry** một request có method không idempotent ([RFC 9110 §9.2.2](https://www.rfc-editor.org/rfc/rfc9110.html#name-idempotent-methods)). PATCH mặc định "neither safe nor idempotent", nhưng có thể làm idempotent bằng request có điều kiện ([RFC 5789 §2](https://www.rfc-editor.org/rfc/rfc5789.html#section-2)).

PUT nghĩa là "tạo hoặc **thay thế** trạng thái resource bằng representation gửi lên" ([RFC 9110 §9.3.4](https://www.rfc-editor.org/rfc/rfc9110.html#name-put)). Gửi PUT hai lần cùng body thì kết quả như một lần. PATCH gửi một **thay đổi**: `{"op":"increment"}` gửi hai lần là cộng hai lần.

**Lost update** (mất cập nhật): hai người cùng mở form sửa sản phẩm, người sau bấm lưu đè mất thay đổi của người trước. HTTP có sẵn cách chặn: server trả `ETag` (định danh phiên bản), client gửi lại trong `If-Match`; nếu resource đã đổi, server **không được** thực hiện method và có thể trả **412 Precondition Failed** ([RFC 9110 §13.1.1](https://www.rfc-editor.org/rfc/rfc9110.html#name-if-match)). Đây là **optimistic concurrency** (khóa lạc quan): không khóa trước, chỉ kiểm lúc ghi.

Bảng status code hay bị hỏi (định nghĩa theo [RFC 9110 §15](https://www.rfc-editor.org/rfc/rfc9110.html#name-status-codes)):

| Code | Nghĩa chuẩn | Dùng khi |
|---|---|---|
| 201 Created | Đã tạo; resource chính được chỉ bởi `Location` | `POST /orders` thành công |
| 202 Accepted | Đã nhận, **có thể** sẽ được xử lý hoặc không; HTTP không có cách gửi lại status của thao tác bất đồng bộ | Export báo cáo chạy nền, trả link để poll |
| 204 No Content | Thành công, không có nội dung | `DELETE` thành công |
| 400 Bad Request | Lỗi phía client: cú pháp sai, framing sai | JSON hỏng |
| 401 Unauthorized | Thiếu credential hợp lệ; server **phải** gửi `WWW-Authenticate` | Token hết hạn |
| 403 Forbidden | Hiểu nhưng từ chối; muốn giấu sự tồn tại thì **được** trả 404 thay thế | Không có quyền trên đơn này |
| 409 Conflict | Xung đột với trạng thái hiện tại của resource | Trùng username, sửa trên phiên bản cũ |
| 412 Precondition Failed | Điều kiện trong header (`If-Match`) sai | ETag không khớp |
| 422 Unprocessable Content | Hiểu content type, cú pháp đúng, nhưng không xử lý được nội dung | Validate nghiệp vụ thất bại |
| 429 Too Many Requests | Gửi quá nhiều trong một khoảng thời gian; **có thể** kèm `Retry-After` ([RFC 6585 §4](https://www.rfc-editor.org/rfc/rfc6585.html#section-4)) | Rate limit |
| 503 Service Unavailable | Tạm thời không phục vụ được; **có thể** kèm `Retry-After` | Quá tải, bảo trì |

`Retry-After` nhận một HTTP-date hoặc số giây ([RFC 9110 §10.2.3](https://www.rfc-editor.org/rfc/rfc9110.html#name-retry-after)).

### Sơ đồ

Lost update và cách `If-Match` chặn nó:

```mermaid
sequenceDiagram
  participant A as Admin A
  participant B as Admin B
  participant S as API
  A->>S: GET /products/7
  S-->>A: 200, ETag v1
  B->>S: GET /products/7
  S-->>B: 200, ETag v1
  A->>S: PUT /products/7, If-Match v1, giá 100
  S-->>A: 200, ETag v2
  B->>S: PUT /products/7, If-Match v1, tên mới
  S-->>B: 412 Precondition Failed
  Note over B,S: UI tải lại bản v2, cho B so sánh rồi lưu lại
```

Chọn status code cho lỗi ghi:

```mermaid
flowchart TD
  R["Request ghi thất bại"] --> A{"Có credential hợp lệ?"}
  A -->|"Không"| C401["401 + WWW-Authenticate"]
  A -->|"Có"| P{"Có quyền trên resource?"}
  P -->|"Không, muốn giấu"| C404["404"]
  P -->|"Không"| C403["403"]
  P -->|"Có"| F{"Body parse được?"}
  F -->|"Không"| C400["400"]
  F -->|"Có"| V{"Điều kiện If-Match đúng?"}
  V -->|"Sai"| C412["412"]
  V -->|"Đúng"| N{"Hợp lệ nghiệp vụ?"}
  N -->|"Không"| C422["422"]
  N -->|"Xung đột trạng thái"| C409["409"]
```

### Tình huống thực chiến

Trang quản trị sản phẩm: thỉnh thoảng giá vừa sửa "tự quay lại" giá cũ. Không ai báo lỗi.

1. **Đo:** bật log truy cập có `method`, `path`, `user`, thời điểm. Lọc theo một sản phẩm bị báo: thấy hai `PUT` cách nhau vài giây từ hai admin khác nhau, cả hai 200.
2. **Khoanh vùng:** form gửi **toàn bộ** object (PUT) dựng từ dữ liệu tải lúc mở trang. Người lưu sau đè mọi trường, kể cả trường họ không sửa. Không có kiểm phiên bản.
3. **Sửa:** server trả `ETag` (hash hoặc cột `version`), nhận `If-Match` ở PUT/PATCH; muốn bắt buộc mọi lần ghi phải có điều kiện thì trả **428 Precondition Required** khi thiếu `If-Match`, mã này sinh ra chính để chống lost update ([RFC 6585 §3](https://www.rfc-editor.org/rfc/rfc6585.html#section-3)). Ở DB, cập nhật có điều kiện để tránh khe hở giữa kiểm và ghi:

```sql
UPDATE products SET price = $1, version = version + 1
WHERE id = $2 AND version = $3;   -- 0 dòng bị ảnh hưởng => trả 412
```

UI bắt 412: tải bản mới, hiện khác biệt, cho người dùng chọn.

4. **Kiểm lại:** test tích hợp mở hai phiên, lưu lần lượt, khẳng định lần thứ hai nhận 412 và dữ liệu lần một còn nguyên.

### Câu hỏi hay gặp

**Q1. PUT và PATCH khác nhau thế nào? Cái nào retry an toàn?**
PUT thay toàn bộ trạng thái resource, nên idempotent theo RFC 9110. PATCH gửi một tập thay đổi, mặc định không idempotent; nó idempotent khi nội dung patch là "đặt giá trị" hoặc khi kèm `If-Match` (lần lặp thứ hai sẽ nhận 412 vì ETag đã đổi).
- *Hỏi dồn:* "DELETE idempotent, vậy lần thứ hai trả gì?" → Idempotent nói về **trạng thái server**, không về status code. Lần hai trả 404 hay 204 đều được, resource vẫn không còn. Client nên coi 404 sau một DELETE đã retry là thành công 💭.

**Q2. 401 và 403 khác nhau ở đâu? Khi nào trả 404 thay vì 403?**
401: không có hoặc sai credential, server phải gửi `WWW-Authenticate`. 403: đã biết bạn là ai nhưng không cho. RFC 9110 cho phép trả 404 để giấu sự tồn tại của resource bị cấm, hữu ích khi ID đoán được (`/invoices/1001`).
- *Hỏi dồn:* "Frontend xử lý hai mã này khác nhau ra sao?" → 401: thử refresh token một lần rồi chuyển trang đăng nhập; 403: hiện "không có quyền", không đăng xuất người dùng 💭.

**Q3. Validate thất bại thì 400 hay 422?**
RFC 9110: 400 là lỗi phía client như cú pháp hỏng; 422 là cú pháp đúng, content type hiểu được, nhưng không xử lý được nội dung. Nhiều team dùng 400 cho mọi lỗi validate; quan trọng hơn là **nhất quán** và body lỗi có cấu trúc (mục 3) 💭.
- *Hỏi dồn:* "Email đã tồn tại thì sao?" → Đó là xung đột với trạng thái hiện tại: 409 hợp nghĩa hơn 422.

**Q4. POST trả về có cache được không?**
Chỉ khi response có thông tin freshness tường minh ([RFC 9110 §9.3.3](https://www.rfc-editor.org/rfc/rfc9110.html#name-post)). Thực tế CDN và trình duyệt gần như không cache POST, nên API đọc dữ liệu nên là GET nếu muốn cache được. Đây cũng là lý do GraphQL persisted query chuyển sang GET (mục 4).

### Bẫy và đánh đổi

- Bẫy: trả `200 {"success": false}` cho mọi lỗi. Mọi tầng trung gian (retry, cache, giám sát tỉ lệ lỗi) đều hiểu sai.
- Bẫy: `GET` có tác dụng phụ. Prefetch của trình duyệt hoặc link preview của ứng dụng chat có thể gọi nó.
- Bẫy: client tự retry POST khi timeout. RFC 9110 nói không nên với method không idempotent; cần idempotency key (mục 2).
- Đánh đổi `If-Match`: chặn được lost update nhưng UI phải có luồng xử lý 412. Với trường độc lập (bật/tắt một cờ), PATCH từng trường ít xung đột hơn PUT cả object 💭.
- Đánh đổi 404 thay 403: giấu được sự tồn tại, nhưng gỡ lỗi khó hơn cho chính team; ghi lý do thật vào log phía server 💭.

### Đọc sâu

- [RFC 9110: HTTP Semantics (method, status code, conditional request)](https://www.rfc-editor.org/rfc/rfc9110.html)
- [RFC 5789: PATCH](https://www.rfc-editor.org/rfc/rfc5789.html)
- [RFC 6585: 429 Too Many Requests](https://www.rfc-editor.org/rfc/rfc6585.html)

---

## 2. Idempotency và idempotency key cho thanh toán

### Cốt lõi

Người dùng bấm "Thanh toán", mạng di động chập chờn, request đã tới server và thẻ đã bị trừ, nhưng response mất trên đường về. Client thấy timeout. Retry thì có thể trừ tiền hai lần; không retry thì người dùng không biết đã trả hay chưa. POST không idempotent, nên phải **tự làm cho nó idempotent**.

Cách chuẩn là **idempotency key**: client sinh một khóa duy nhất cho **ý định** thanh toán (không phải cho từng lần gửi), gửi trong header `Idempotency-Key`. Server lưu kết quả lần đầu theo khóa; lần sau cùng khóa thì trả lại kết quả đã lưu thay vì làm lại. Stripe là mẫu được nhắc nhiều nhất ([Stripe: Idempotent requests](https://docs.stripe.com/api/idempotent_requests)):

- Khóa do client sinh, khuyên dùng UUID v4 hoặc chuỗi đủ ngẫu nhiên; dài tối đa 255 ký tự; không dùng dữ liệu nhạy cảm như email làm khóa.
- Với API v1, Stripe lưu status code và body của request đầu **sau khi endpoint bắt đầu chạy**; retry cùng khóa trả lại response đã lưu, **kể cả lỗi 500**.
- Request fail validate, hoặc xung đột với một request cùng khóa **đang chạy**, thì không được lưu, có thể retry.
- So tham số của request mới với request gốc, khác thì báo lỗi để chống dùng nhầm khóa.
- Khóa bị xóa sau ít nhất 24 giờ; dùng lại sau đó thì coi là request mới.
- Mọi `POST` nhận khóa; gửi khóa với `GET`, `DELETE` không có tác dụng vì chúng vốn idempotent.

IETF đang chuẩn hóa header này: bản nháp `draft-ietf-httpapi-idempotency-key-header` (bản -09, 21/11/2026, **chưa phải RFC**) đề xuất trả **400** khi thiếu khóa ở endpoint bắt buộc, **422** khi dùng lại khóa với payload khác, **409** khi request gốc còn đang xử lý ([IETF datatracker](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/)).

Phía server, phần khó là **đồng thời**: hai request cùng khóa tới gần như cùng lúc. Phải "giữ chỗ" khóa một cách nguyên tử trước khi làm việc, ví dụ `INSERT` vào bảng có ràng buộc `UNIQUE(key)` trong cùng transaction với việc ghi đơn, hoặc `SET key ... NX` trên Redis (mục 7).

### Sơ đồ

```mermaid
sequenceDiagram
  participant C as Client
  participant API as API thanh toán
  participant K as Bảng idempotency
  participant P as Cổng thanh toán
  C->>API: POST /payments, Idempotency-Key k1
  API->>K: INSERT k1, trạng thái đang xử lý
  API->>P: trừ tiền
  P-->>API: thành công
  API->>K: lưu 201 và body cho k1
  API--xC: response mất trên mạng
  C->>API: retry POST /payments, Idempotency-Key k1
  API->>K: tìm k1
  K-->>API: đã có 201 và body
  API-->>C: 201, body cũ, không trừ tiền lần hai
```

Server xử lý một khóa:

```mermaid
stateDiagram-v2
  [*] --> ChuaCo
  ChuaCo --> DangXuLy: giữ chỗ khóa nguyên tử
  DangXuLy --> DaXong: lưu status và body
  DangXuLy --> ChuaCo: lỗi trước khi làm gì, nhả khóa
  DangXuLy --> DangXuLy: request trùng tới, trả 409
  DaXong --> DaXong: request trùng, trả response đã lưu
  DaXong --> [*]: hết hạn lưu, xóa khóa
```

### Tình huống thực chiến

Báo cáo đối soát có vài đơn bị trừ tiền hai lần mỗi tuần, đều trên mạng di động.

1. **Đo:** đối chiếu log cổng thanh toán với log API theo `order_id`: hai lần trừ cách nhau đúng bằng timeout của client cộng độ trễ retry. Log frontend cho thấy thư viện HTTP có bật retry tự động khi timeout.
2. **Khoanh vùng:** lần một đã tới server (có log `charge ok`), response bị mất. Client không gửi khóa nên server coi lần hai là thanh toán mới.
3. **Sửa:**
   - Frontend sinh khóa **một lần khi tạo ý định thanh toán**, lưu cùng state của màn checkout (kể cả qua reload, ví dụ `sessionStorage`), dùng lại cho mọi retry. Không sinh khóa mới trong hàm retry.
   - Server giữ chỗ khóa nguyên tử, gắn với user và endpoint, so hash của body để phát hiện dùng sai khóa.
   - Nên chuyển khóa xuống cả lời gọi sang cổng thanh toán nếu cổng hỗ trợ, để chính lời gọi đó cũng retry an toàn.

```ts
// Frontend: khóa thuộc về ý định thanh toán, không thuộc về lần gửi
const key = checkout.idempotencyKey ??= crypto.randomUUID();
await fetchWithRetry('/api/payments', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
  body: JSON.stringify({ orderId, amount }),
});
```

4. **Kiểm lại:** test gửi cùng khóa hai lần song song và tuần tự: chỉ một lần gọi cổng thanh toán, hai response giống nhau; gửi cùng khóa với `amount` khác thì bị từ chối.

### Câu hỏi hay gặp

**Q1. Vì sao không dùng `orderId` làm idempotency key luôn?**
Được, nếu một đơn chỉ có đúng một lần thanh toán. Nhưng thanh toán thất bại rồi người dùng đổi thẻ thử lại là **ý định mới**, cần khóa mới; dùng `orderId` thì lần thử lại sẽ nhận nguyên lỗi cũ (Stripe lưu cả lỗi 500 theo khóa). Khóa nên gắn với một lần thử có chủ đích của người dùng 💭.
- *Hỏi dồn:* "Vậy khi nào sinh khóa mới?" → Khi tham số đổi (thẻ khác, số tiền khác) hoặc người dùng chủ động bấm lại sau khi thấy lỗi cuối cùng 💭.

**Q2. Hai request cùng khóa tới cùng lúc thì sao?**
Phải có bước giữ chỗ nguyên tử. Request thứ hai thấy khóa đang ở trạng thái "đang xử lý" thì trả lỗi để client thử lại sau; bản nháp IETF đề xuất 409. Stripe cũng không lưu kết quả cho request xung đột với request đang chạy, nên có thể retry.
- *Hỏi dồn:* "Giữ chỗ bằng Redis hay DB?" → Ghi khóa trong cùng transaction DB với đơn hàng thì không có khe hở giữa "đã trừ tiền" và "đã lưu khóa". Redis nhanh hơn nhưng là hệ thống thứ hai, crash giữa chừng thì hai nơi lệch nhau 💭.

**Q3. Đã có idempotency key, có cần ràng buộc UNIQUE ở DB nữa không?**
Có. Khóa bảo vệ trước retry của **cùng một client**; ràng buộc nghiệp vụ (`UNIQUE(order_id)` trên bảng thanh toán thành công) bảo vệ trước mọi đường ghi khác: hai tab, job đối soát, bug 💭.

### Bẫy và đánh đổi

- Bẫy: sinh `crypto.randomUUID()` **bên trong** hàm retry. Mỗi lần retry là một khóa mới, vô dụng.
- Bẫy: chỉ kiểm "khóa đã tồn tại chưa" rồi mới ghi, hai bước riêng. Hai request song song cùng qua được bước kiểm.
- Bẫy: lưu kết quả trước khi làm xong việc, hoặc làm xong việc mà crash trước khi lưu. Gói việc ghi khóa và ghi nghiệp vụ vào một transaction khi có thể.
- Đánh đổi thời gian giữ khóa: ngắn thì retry muộn bị coi là mới; dài thì tốn chỗ. Stripe chọn ít nhất 24 giờ cho API v1.
- Đánh đổi lưu cả lỗi 500: retry không làm lại được, nhưng đảm bảo không có lần thực thi thứ hai sau khi endpoint đã bắt đầu chạy.

### Đọc sâu

- [Stripe: Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [IETF draft: The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/)

---

## 3. Phân trang, versioning và định dạng lỗi

### Cốt lõi

**Phân trang offset** (`?page=50&limit=20` → `LIMIT 20 OFFSET 980`) dễ làm, nhảy trang được, nhưng có hai vấn đề:

- **Hiệu năng:** PostgreSQL ghi rõ các dòng bị bỏ qua bởi `OFFSET` vẫn phải được tính trong server, nên `OFFSET` lớn có thể kém hiệu quả ([PostgreSQL: LIMIT and OFFSET](https://www.postgresql.org/docs/current/queries-limit.html)).
- **Tính đúng:** dữ liệu được thêm hoặc xóa giữa hai lần tải trang thì offset trượt, sinh phần tử **trùng** hoặc **sót**. Tài liệu GraphQL cũng nêu đúng điểm này ([graphql.org: Pagination](https://graphql.org/learn/pagination/)). Thêm nữa, không có `ORDER BY` xác định duy nhất thì các trang cho kết quả không nhất quán ([PostgreSQL](https://www.postgresql.org/docs/current/queries-limit.html)).

**Phân trang cursor** (hay keyset): trang sau bắt đầu **sau phần tử cuối** của trang trước, theo một thứ tự duy nhất. Với SQL, so sánh theo bộ `(created_at, id)` bằng row comparison: các phần tử được so từ trái sang phải, dừng ở cặp khác nhau đầu tiên ([PostgreSQL: Row constructor comparison](https://www.postgresql.org/docs/current/functions-comparisons.html)). Kèm index trên đúng bộ cột đó, mỗi trang chỉ đọc `limit` dòng dù sâu đến đâu. Đổi lại: không nhảy thẳng tới trang 50, khó hiện "tổng số trang".

Ví dụ thật: Stripe dùng cursor qua `starting_after`/`ending_before` (là ID object), `limit` từ 1 tới 100, mặc định 10, và `has_more` cho biết còn dữ liệu ([Stripe: Pagination](https://docs.stripe.com/api/pagination)). GraphQL khuyến nghị cursor **opaque** (mờ, client không được hiểu cấu trúc), gợi ý mã hóa base64, với `first`/`after` và `pageInfo { endCursor hasNextPage }` theo mô hình connection ([graphql.org](https://graphql.org/learn/pagination/)).

**Versioning**: đổi hợp đồng API mà không làm vỡ client cũ. Ba cách phổ biến: version trong URL (`/v1/`), trong header, hoặc theo ngày. GitHub REST dùng header `X-GitHub-Api-Version` với tên theo ngày phát hành; thay đổi phá vỡ (xóa operation, đổi tên tham số, thêm tham số bắt buộc) ra version mới, còn thay đổi bổ sung (tham số tùy chọn, trường mới, giá trị enum mới) có ở mọi version; version cũ được hỗ trợ ít nhất 24 tháng sau khi có version mới; không gửi header thì mặc định `2022-11-28` ([GitHub Docs: API versions](https://docs.github.com/en/rest/about-the-rest-api/api-versions)). Hệ quả cho frontend: **thêm giá trị enum là thay đổi "không phá vỡ" theo nhiều nhà cung cấp**, nên client phải có nhánh mặc định cho giá trị lạ.

**Định dạng lỗi**: RFC 9457 (thay RFC 7807) định nghĩa "problem details" với media type `application/problem+json` và các trường `type`, `status`, `title`, `detail`, `instance`; thiếu `type` thì coi như `about:blank` ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html)). Thêm trường mở rộng như `errors` theo từng field để form hiện lỗi đúng ô.

### Sơ đồ

Vì sao offset làm trùng phần tử trong infinite scroll:

```mermaid
sequenceDiagram
  participant U as Client
  participant S as API
  U->>S: GET /feed?offset=0&limit=3
  S-->>U: A, B, C
  Note over S: Có bài mới X chèn lên đầu
  U->>S: GET /feed?offset=3&limit=3
  S-->>U: C, D, E (C bị trùng)
  Note over U,S: Cursor: after=C trả D, E, F dù có bài mới
```

Chọn kiểu phân trang:

```mermaid
flowchart TD
  Q{"Người dùng cần nhảy tới trang N?"} -->|"Có, dữ liệu ít, ít đổi"| OFF["Offset: dễ, có tổng số trang"]
  Q -->|"Không: feed, log, infinite scroll"| CUR["Cursor theo khóa sắp xếp duy nhất"]
  CUR --> IDX["Index trên đúng bộ cột sắp xếp, ví dụ created_at, id"]
  OFF --> CAP["Đặt trần offset hoặc chuyển sang cursor khi sâu"]
```

### Tình huống thực chiến

Trang "Lịch sử giao dịch" của khách lớn: trang đầu nhanh, kéo xuống càng sâu càng chậm, và người dùng báo thấy một giao dịch xuất hiện hai lần.

1. **Đo:** `EXPLAIN ANALYZE` câu truy vấn với `OFFSET` nhỏ và lớn. Lệnh này **chạy thật** câu truy vấn và in số dòng, thời gian thực từng node ([PostgreSQL: Using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html)). Thấy số dòng đọc tăng theo offset.
2. **Khoanh vùng:** `ORDER BY created_at DESC` không duy nhất (nhiều giao dịch cùng thời điểm), cộng giao dịch mới đổ vào trong lúc người dùng cuộn.
3. **Sửa:** đổi sang cursor theo `(created_at, id)`, cursor là base64 của cặp đó, thêm index tương ứng:

```sql
CREATE INDEX CONCURRENTLY tx_user_created_id ON transactions (user_id, created_at DESC, id DESC);

SELECT * FROM transactions
WHERE user_id = $1 AND (created_at, id) < ($2, $3)
ORDER BY created_at DESC, id DESC
LIMIT 50;
```

`CONCURRENTLY` dựng index mà không khóa insert/update/delete, đổi lại chậm hơn, không chạy được trong transaction block, và lỗi giữa chừng để lại index "invalid" phải xóa rồi dựng lại ([PostgreSQL: CREATE INDEX](https://www.postgresql.org/docs/current/sql-createindex.html)).

4. **Kiểm lại:** `EXPLAIN ANALYZE` trang sâu: dùng index, số dòng đọc bằng `limit`. Test chèn bản ghi mới giữa hai lần tải trang, khẳng định không trùng không sót.

### Câu hỏi hay gặp

**Q1. Offset hay cursor? Có khi nào chọn offset?**
Cursor cho feed, log, infinite scroll, dữ liệu lớn hoặc thay đổi liên tục. Offset hợp với bảng quản trị nhỏ cần "trang 7 trên 12" và chấp nhận trượt nhẹ. Cả hai đều cần `ORDER BY` xác định duy nhất.
- *Hỏi dồn:* "Cursor có cần là opaque không?" → Nên. Client không phụ thuộc cấu trúc thì server đổi khóa sắp xếp (thêm cột, đổi sang ID) mà không vỡ client; graphql.org gợi ý base64 chính vì lý do này.

**Q2. Thêm một giá trị enum mới có phải breaking change không?**
Với GitHub REST thì không: thêm enum được coi là thay đổi bổ sung và có ở mọi version. Nghĩa là client viết `switch` không có `default` sẽ vỡ khi server thêm trạng thái. Frontend phải xử lý giá trị lạ (hiện nhãn chung, log cảnh báo).
- *Hỏi dồn:* "Server muốn đổi tên trường thì làm sao?" → Thêm trường mới, giữ trường cũ, đánh dấu deprecated, đo xem client nào còn dùng, rồi mới gỡ ở version sau 💭.

**Q3. Body lỗi nên trông thế nào?**
`application/problem+json` theo RFC 9457: `type` (URI định danh loại lỗi), `title`, `status`, `detail`, `instance`, thêm trường mở rộng như danh sách lỗi từng field. Frontend dựa vào `type` (ổn định) chứ không parse `detail` (cho người đọc).

### Bẫy và đánh đổi

- Bẫy: cursor chỉ theo `created_at`. Hai bản ghi cùng giá trị thì một bản bị bỏ qua ở biên trang; luôn thêm cột duy nhất làm tie-breaker.
- Bẫy: trả `total` chính xác cho mọi request. `COUNT(*)` trên bảng lớn tốn; cân nhắc `has_more` như Stripe 💭.
- Bẫy: version trong URL nhưng chia sẻ code xử lý, sửa v2 làm vỡ v1. Cần test hợp đồng cho từng version đang hỗ trợ 💭.
- Đánh đổi version theo ngày: mịn, client tự chọn lúc nâng cấp; nhưng server phải duy trì nhiều lớp chuyển đổi.
- Đánh đổi GraphQL không version: schema tiến hóa bằng thêm trường và `@deprecated`, tránh được version nhưng phải theo dõi trường nào còn được dùng 💭.

### Đọc sâu

- [PostgreSQL: LIMIT and OFFSET](https://www.postgresql.org/docs/current/queries-limit.html)
- [graphql.org: Pagination](https://graphql.org/learn/pagination/)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457.html)

---

## 4. GraphQL: N+1, DataLoader, cái giá của query linh hoạt

### Cốt lõi

GraphQL cho client tự chọn trường và lồng quan hệ trong một request. Cái giá nằm ở server: mỗi trường có một **resolver** (hàm lấy dữ liệu cho trường), và resolver chạy **cho từng phần tử**. Query `posts(first: 50) { author { name } }` mà resolver `author` gọi `SELECT * FROM users WHERE id = ?` thì thành 1 query lấy bài + 50 query lấy tác giả: **N+1**.

**DataLoader** sửa bằng cách gom: mọi lời gọi `load(id)` xảy ra trong cùng một "frame of execution" được gom lại và gọi batch function **một lần** với danh sách khóa. Batch function phải trả mảng giá trị **cùng độ dài và cùng thứ tự** với mảng khóa. Instance DataLoader thường được tạo **mỗi request** để cache không rò dữ liệu giữa các user, và cache của nó **không thay** Redis hay cache dùng chung ([graphql/dataloader](https://github.com/graphql/dataloader)).

Cái giá của query linh hoạt: client (hoặc kẻ tấn công) có thể gửi query sâu, rộng, lồng list trong list, làm server tốn tài nguyên theo cấp số nhân. graphql.org khuyến nghị: giới hạn độ sâu (kiểm **trước khi thực thi**), giới hạn số trường top-level và alias, giới hạn số query trong một batch, **phân tích độ phức tạp** (gán trọng số cho trường, vượt ngưỡng thì từ chối), trừ chi phí vào ngân sách rate limit, phân trang mọi list lớn, và với API chỉ phục vụ client của mình thì dùng **trusted documents** (danh sách operation được phép) ([graphql.org: Security](https://graphql.org/learn/security/)).

**Persisted queries** có hai nghĩa, hay bị nhầm:

- **APQ** (automatic persisted queries, Apollo): client gửi hash SHA-256 thay vì cả chuỗi query; server chưa có thì trả `PERSISTED_QUERY_NOT_FOUND`, client gửi lại kèm chuỗi đầy đủ để server lưu. Hash ngắn nên gửi được bằng GET, và CDN thường chỉ cache GET ([Apollo: APQ](https://www.apollographql.com/docs/apollo-server/performance/apq)). APQ là tối ưu **hiệu năng**, không phải bảo mật, vì cache được điền động theo bất cứ query nào gửi tới ([Apollo: Safelisting](https://www.apollographql.com/docs/graphos/platform/security/persisted-queries)).
- **Trusted documents / safelisting**: danh sách operation đăng ký lúc build; server từ chối mọi operation không có trong danh sách. Đây mới là lớp bảo mật, nhưng không dùng được cho API công khai vì không biết trước query của bên thứ ba ([graphql.org: Security](https://graphql.org/learn/security/)).

Về HTTP: spec GraphQL over HTTP (đang là Working Draft) cấm dùng GET cho mutation, khuyến nghị 405; với media type `application/graphql-response+json`, response có `data` khác null phải là 2xx, còn lỗi request không có `data` phải là 4xx/5xx; với `application/json` kiểu cũ, lỗi field trong lúc thực thi thì nên trả `200 OK` ([GraphQL over HTTP](https://graphql.github.io/graphql-over-http/draft/)). Hệ quả cho frontend: **không thể chỉ nhìn status code**, phải đọc mảng `errors`.

### Sơ đồ

N+1 và DataLoader:

```mermaid
sequenceDiagram
  participant G as GraphQL server
  participant L as DataLoader users
  participant DB as Database
  G->>DB: SELECT posts LIMIT 50
  DB-->>G: 50 bài
  Note over G,DB: Không có DataLoader: 50 lần SELECT user theo id
  G->>L: load 1, load 2, load 3 ... load 50 trong cùng frame
  L->>DB: SELECT users WHERE id IN danh sách
  DB-->>L: các user
  L-->>G: trả đúng thứ tự cho từng resolver
```

Bảo vệ một GraphQL endpoint:

```mermaid
flowchart TD
  R["Request GraphQL"] --> T{"Client nội bộ?"}
  T -->|"Có"| TD["Trusted documents: chỉ nhận ID đã đăng ký"]
  T -->|"Không, API công khai"| D["Giới hạn độ sâu, alias, batch"]
  D --> C["Tính complexity, vượt ngưỡng thì từ chối"]
  TD --> E["Thực thi với DataLoader mỗi request"]
  C --> RL["Trừ chi phí vào ngân sách rate limit"]
  RL --> E
  E --> P["List lớn bắt buộc phân trang"]
```

### Tình huống thực chiến

Sau khi ra trang "Bảng tin", DB của team tăng gấp nhiều lần số query dù lượng người dùng không đổi.

1. **Đo:** bật log query của ORM hoặc trace OpenTelemetry (mục 11) cho một request `feed`: một span GraphQL chứa hàng chục span DB giống hệt nhau chỉ khác tham số `id`.
2. **Khoanh vùng:** resolver `Post.author` và `Post.commentsCount` mỗi cái gọi DB riêng cho từng bài.
3. **Sửa:** tạo loader trong context mỗi request; resolver gọi `loaders.user.load(post.authorId)`. Đếm comment bằng một query `GROUP BY post_id` trong batch function.

```ts
// Tạo mới mỗi request: cache không rò giữa các user
function createContext({ req }) {
  return {
    user: req.user,
    loaders: {
      user: new DataLoader(async (ids: readonly string[]) => {
        const rows = await db.users.findMany({ where: { id: { in: [...ids] } } });
        const byId = new Map(rows.map((u) => [u.id, u]));
        return ids.map((id) => byId.get(id) ?? null);   // cùng độ dài, cùng thứ tự
      }),
    },
  };
}
```

4. **Kiểm lại:** trace cho thấy mỗi loại dữ liệu còn một query cho cả trang. Thêm test đếm số query cho operation `feed` để chống thoái lui.

Repro tối thiểu cơ chế gom theo microtask (đã chạy bằng Node 22.15.1, tự viết, không dùng thư viện): 5 lời gọi `load(1), load(2), load(3), load(2), load(5)` trong cùng một lượt sinh đúng 1 query `... WHERE id IN (1,2,3,2,5)`. Khóa `2` lặp lại vì bản tự viết không có cache; thư viện DataLoader thật có cache theo khóa trong một instance nên sẽ không gửi trùng.

### Câu hỏi hay gặp

**Q1. Vì sao GraphQL dễ dính N+1 hơn REST?**
Resolver chạy độc lập cho từng phần tử của list, không biết các phần tử anh em đang cần gì. REST endpoint thường viết một query JOIN cho cả trang. DataLoader khôi phục khả năng gom bằng cách chờ tới cuối frame thực thi.
- *Hỏi dồn:* "Sao không đặt DataLoader toàn cục để cache lâu hơn?" → Cache sẽ trộn dữ liệu giữa các user (có thể lộ dữ liệu theo quyền) và không bao giờ được làm mới; tài liệu DataLoader khuyên tạo mỗi request và dùng Redis nếu cần cache dùng chung.

**Q2. APQ có chặn được query độc không?**
Không. APQ chỉ thay chuỗi bằng hash để gửi ít byte và dùng GET cho CDN; server vẫn nhận và lưu bất kỳ query nào. Muốn chặn phải bật safelisting với danh sách đăng ký lúc build, và Apollo yêu cầu tắt APQ khi bật safelisting.
- *Hỏi dồn:* "API công khai thì làm gì?" → Không biết trước query, nên dùng giới hạn độ sâu, alias, batch, complexity và rate limit theo chi phí.

**Q3. GraphQL trả 200 kèm `errors`, frontend xử lý thế nào?**
Luôn đọc `errors` kể cả khi 200; có thể có `data` một phần kèm lỗi ở vài trường. Với `application/graphql-response+json`, request lỗi hẳn (không có `data`) sẽ là 4xx/5xx, nên client mới có thể dựa vào status hơn. Giám sát tỉ lệ lỗi không được chỉ đếm 5xx 💭.

**Q4. Cache HTTP với GraphQL khó ở đâu?**
Mặc định mọi thứ là POST tới một URL, nên CDN không cache được. APQ hoặc trusted documents qua GET giúp CDN cache theo URL. Phần lớn cache nằm ở client (normalized cache theo `id` và `__typename`) 💭.

### Bẫy và đánh đổi

- Bẫy: batch function trả mảng theo thứ tự DB trả về, không theo thứ tự khóa. Resolver nhận nhầm tác giả.
- Bẫy: tắt introspection ở production rồi coi là đã an toàn. graphql.org gọi đó là "security through obscurity", phải kèm trusted documents và phân quyền.
- Bẫy: kiểm quyền ở resolver cha rồi quên resolver con trỏ tới object khác (`order.customer.paymentMethods`). Quyền phải kiểm ở tầng nghiệp vụ, mỗi đối tượng 💭.
- Đánh đổi: GraphQL bớt over-fetch cho client, nhưng dồn độ phức tạp sang server: cost analysis, N+1, cache, giám sát theo operation.
- Đánh đổi trusted documents: bảo mật và hiệu năng tốt nhất, nhưng mọi query mới phải đi qua build và đăng ký trước khi deploy client.

### Đọc sâu

- [graphql/dataloader](https://github.com/graphql/dataloader)
- [graphql.org: Security](https://graphql.org/learn/security/)
- [Apollo: Automatic Persisted Queries](https://www.apollographql.com/docs/apollo-server/performance/apq)

---

## 5. tRPC, RPC và BFF

### Cốt lõi

**RPC** (remote procedure call: gọi hàm từ xa) coi API là tập hàm `createOrder(input)` thay vì tập resource. gRPC, JSON-RPC, tRPC đều thuộc họ này. RPC hợp với thao tác nghiệp vụ không khớp CRUD ("hủy đơn và hoàn tiền một phần"), nhưng mất phần ngữ nghĩa chung của HTTP: thường mọi thứ đi POST, cache HTTP và retry theo method không tự có.

**tRPC** là RPC cho dự án TypeScript full-stack: "build & consume fully typesafe APIs without schemas or code generation", dựa trực tiếp vào suy luận kiểu của TypeScript ([trpc.io](https://trpc.io/docs)). Client import **kiểu** của router server, nên đổi tên một trường ở server là `tsc` báo lỗi ngay ở client. Cái giá: client và server phải cùng TypeScript và chia sẻ được kiểu (thường là monorepo), kiểu chỉ kiểm lúc biên dịch nên **vẫn phải validate input lúc chạy** (zod hay tương tự), và không hợp làm API công khai cho bên thứ ba 💭.

**BFF** (Backend for Frontend): mỗi loại giao diện có một backend riêng (web, mobile), nằm giữa client và các service. Theo Azure Architecture Center: BFF chỉ nên chứa logic riêng cho trải nghiệm của client đó; phần chung như giám sát, phân quyền nên tách ra (gateway, rate limiting); chi phí là thêm một hop mạng làm tăng độ trễ, thêm service phải vận hành, và **trùng code** là hệ quả gần như chắc chắn; không hợp khi các giao diện gửi request giống nhau hoặc chỉ có một giao diện ([Azure: BFF pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends)). Trang này cũng nói nếu đã dùng GraphQL với resolver riêng cho frontend thì BFF có thể không thêm giá trị.

Việc frontend senior hay làm ở BFF: gộp 5 lời gọi service thành 1 response vừa đủ cho màn hình, giữ token phía server (cookie `HttpOnly` thay vì token trong JS, xem [mang-bao-mat.md](mang-bao-mat.md)), validate dữ liệu từ service trước khi đưa xuống client, và render server.

### Sơ đồ

```mermaid
flowchart LR
  W["Web SPA"] --> BW["BFF web: gộp, cắt trường, session cookie"]
  M["Mobile app"] --> BM["BFF mobile: payload nhỏ, phân trang nhỏ"]
  BW --> GW["Gateway: xác thực, rate limit, log"]
  BM --> GW
  GW --> S1["Service đơn hàng"]
  GW --> S2["Service catalog"]
  GW --> S3["Service người dùng"]
```

Chọn kiểu API:

```mermaid
flowchart TD
  Q{"Ai gọi API?"} -->|"Bên thứ ba, công khai"| REST["REST + OpenAPI: ngữ nghĩa HTTP, cache, công cụ phổ biến"]
  Q -->|"Chỉ client của team"| T{"Client và server cùng TypeScript, chung repo?"}
  T -->|"Có"| TRPC["tRPC: kiểu end-to-end, không codegen"]
  T -->|"Không"| G{"Nhiều màn hình cần hình dạng dữ liệu khác nhau?"}
  G -->|"Có"| GQL["GraphQL hoặc BFF theo client"]
  G -->|"Không"| REST2["REST đơn giản"]
  Q -->|"Service với service, hiệu năng cao"| RPC["gRPC hoặc RPC nội bộ"]
```

### Tình huống thực chiến

Trang chi tiết đơn hàng trên mobile mất vài giây trên 4G: waterfall cho thấy 6 request nối tiếp (đơn → khách → địa chỉ → sản phẩm → tồn kho → khuyến mãi).

1. **Đo:** tab Network của DevTools với throttling "Slow 4G", hoặc RUM: mỗi request ngắn nhưng chúng **nối tiếp** vì request sau cần ID từ request trước.
2. **Khoanh vùng:** số round-trip, không phải thời gian xử lý server, là phần lớn độ trễ. Payload còn chứa trường không dùng.
3. **Sửa:** một endpoint BFF `GET /bff/order-detail/:id` gọi song song các service có thể song song (`Promise.all` với timeout cho từng lời gọi, mục 12), cắt trường thừa, trả một JSON đúng hình màn hình. Phần không thiết yếu (khuyến mãi) lỗi thì trả `null` kèm cờ, không làm hỏng cả trang 💭.
4. **Kiểm lại:** đo lại waterfall: 1 request; theo dõi p95 của endpoint BFF và tỉ lệ thành phần bị thiếu.

### Câu hỏi hay gặp

**Q1. tRPC khác REST với OpenAPI codegen ở đâu?**
tRPC không có schema hay bước sinh code: client dùng trực tiếp kiểu suy ra từ router server. OpenAPI có hợp đồng trung lập ngôn ngữ, dùng được cho mọi client, nhưng cần sinh code và giữ đồng bộ. tRPC nhanh cho team full-stack TypeScript; OpenAPI hợp khi có client khác ngôn ngữ hoặc API công khai 💭.
- *Hỏi dồn:* "Có kiểu end-to-end rồi thì bỏ validate input được không?" → Không. Kiểu TypeScript bị xóa lúc chạy; request có thể đến từ bất cứ đâu. tRPC thường đi kèm validator cho input.

**Q2. BFF khác API gateway thế nào?**
Gateway lo việc chung cho mọi client (xác thực, rate limit, routing, log). BFF lo việc **riêng của một client**: gộp, định hình dữ liệu. Azure khuyên tách việc chung ra khỏi BFF.
- *Hỏi dồn:* "Có nên một BFF cho cả web và mobile?" → Azure nêu đánh đổi: chung thì yêu cầu khác nhau làm BFF phình; riêng thì trùng code. Quyết định theo mức khác nhau thật của hai client.

**Q3. Next.js route handler hay server action có phải BFF không?**
Về vai trò thì có thể: server của framework đứng giữa UI và service, gộp dữ liệu, giữ secret. Vẫn phải trả lời các câu của BFF: timeout cho từng lời gọi, cache, xử lý lỗi một phần, giám sát 💭.

### Bẫy và đánh đổi

- Bẫy: BFF dần chứa logic nghiệp vụ (tính giá, kiểm tồn kho). Logic đó phải ở service để mọi client nhất quán.
- Bẫy: BFF gọi service tuần tự trong khi không phụ thuộc nhau; độ trễ cộng dồn.
- Bẫy: BFF không đặt timeout cho lời gọi xuống dưới; một service chậm giữ toàn bộ request (mục 12).
- Đánh đổi thêm hop mạng: thường lợi khi gộp được nhiều round-trip từ client, vì mạng client chậm hơn nhiều so với mạng trong datacenter 💭.
- Đánh đổi tRPC: tốc độ phát triển cao trong monorepo, nhưng ràng client và server vào cùng ngôn ngữ và nhịp release.

### Đọc sâu

- [Azure Architecture Center: Backends for Frontends](https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends)
- [tRPC docs](https://trpc.io/docs)

---

## 6. Cơ sở dữ liệu: SQL hay NoSQL, index, transaction, N+1 query

### Cốt lõi

**SQL hay NoSQL** không phải câu hỏi "cái nào nhanh hơn", mà là **thiết kế theo dữ liệu hay theo truy vấn**. Tài liệu DynamoDB nói thẳng: với RDBMS, bạn thiết kế mô hình chuẩn hóa mà không cần biết trước mẫu truy cập, truy vấn linh hoạt; với DynamoDB, **không nên bắt đầu thiết kế schema khi chưa biết các câu hỏi nó phải trả lời**, dữ liệu được tổ chức theo đúng hình dạng sẽ được truy vấn, truy vấn ngoài các đường đã thiết kế thì đắt và chậm ([AWS: NoSQL design for DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-general-nosql-design.html)). MongoDB thao tác một document là nguyên tử, có transaction nhiều document nhưng tài liệu cảnh báo transaction phân tán thường tốn hơn ghi một document, và không thay được thiết kế schema tốt ([MongoDB: Transactions](https://www.mongodb.com/docs/manual/core/transactions/)).

Mặc định hợp lý cho đa số sản phẩm: một DB quan hệ (Postgres, MySQL) cho dữ liệu nghiệp vụ có quan hệ và cần transaction, thêm kho chuyên dụng khi có mẫu truy cập rõ ràng (Redis cho cache, search engine cho tìm kiếm toàn văn) 💭.

**Index** là cấu trúc phụ giúp tìm dòng mà không quét cả bảng. Postgres mặc định dùng B-tree ([CREATE INDEX](https://www.postgresql.org/docs/current/sql-createindex.html)). Index nhiều cột B-tree hiệu quả nhất khi điều kiện ràng buộc **các cột dẫn đầu** (bên trái): index `(user_id, created_at)` phục vụ tốt `WHERE user_id = ?` và `WHERE user_id = ? AND created_at > ?`, kém với chỉ `WHERE created_at > ?` ([PostgreSQL: Multicolumn indexes](https://www.postgresql.org/docs/current/indexes-multicolumn.html)). Index tăng tốc đọc nhưng mọi lệnh ghi phải cập nhật index, và tốn chỗ 💭.

**Transaction** gom nhiều lệnh thành một đơn vị: hoặc tất cả, hoặc không gì. **Isolation level** quyết định transaction đồng thời thấy nhau tới đâu. Postgres mặc định **Read Committed**; chỉ cài đặt ba mức thật (Read Uncommitted chạy như Read Committed); ở Repeatable Read và Serializable, ứng dụng **phải sẵn sàng retry** cả transaction khi gặp lỗi serialization (SQLSTATE `40001`) ([PostgreSQL: Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)). MySQL InnoDB mặc định **Repeatable Read** ([MySQL 8.4](https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-isolation-levels.html)). Hai DB phổ biến, hai mặc định khác nhau: đừng giả định.

| Mức (Postgres) | Dirty read | Non-repeatable read | Phantom read | Serialization anomaly |
|---|---|---|---|---|
| Read Committed (mặc định) | Không | Có thể | Có thể | Có thể |
| Repeatable Read | Không | Không | Không (trong PG) | Có thể |
| Serializable | Không | Không | Không | Không |

**N+1 query** ở ORM giống hệt GraphQL: lấy 50 đơn rồi trong vòng lặp truy cập `order.customer` khiến ORM bắn 50 query. Sửa bằng eager loading (JOIN hoặc `IN (...)`), hoặc DataLoader.

### Sơ đồ

Read Committed và lỗi "đọc rồi ghi" (kiểm tồn kho):

```mermaid
sequenceDiagram
  participant T1 as Transaction 1
  participant DB as Postgres
  participant T2 as Transaction 2
  T1->>DB: SELECT stock = 1
  T2->>DB: SELECT stock = 1
  T1->>DB: UPDATE stock = 0, tạo đơn
  T1->>DB: COMMIT
  T2->>DB: UPDATE stock = 0, tạo đơn
  T2->>DB: COMMIT
  Note over T1,T2: Bán 2 lần cho 1 món hàng
  Note over T1,T2: Sửa: UPDATE ... SET stock = stock - 1 WHERE stock > 0, kiểm số dòng
```

Chọn kho dữ liệu:

```mermaid
flowchart TD
  Q{"Đã biết rõ mọi mẫu truy cập?"} -->|"Chưa, còn đổi nhiều"| SQL["SQL: chuẩn hóa, truy vấn linh hoạt, transaction"]
  Q -->|"Rồi, ít mẫu, tải rất lớn"| KV["Key-value / document theo mẫu truy cập"]
  SQL --> X{"Có mẫu đặc thù?"}
  X -->|"Đọc lặp nhiều"| R["Thêm Redis cache"]
  X -->|"Tìm kiếm toàn văn"| S["Thêm search engine"]
  X -->|"Không"| D["Giữ một DB, thêm index theo số đo"]
```

### Tình huống thực chiến

API "Đơn hàng của tôi" chậm dần theo thời gian; người dùng mới thì nhanh, người dùng lâu năm thì chậm.

1. **Đo:** trace của request cho thấy phần lớn thời gian nằm trong một span DB. Chạy `EXPLAIN ANALYZE` câu đó: `Seq Scan on orders`, số dòng đọc lớn hơn nhiều số dòng trả về. Nhớ `EXPLAIN ANALYZE` **chạy thật** câu lệnh: với `UPDATE`/`DELETE` phải bọc `BEGIN ... ROLLBACK` ([PostgreSQL: Using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html)).
2. **Khoanh vùng:** `WHERE user_id = $1 ORDER BY created_at DESC` không có index phù hợp. Ngoài ra trace có 20 span `SELECT ... FROM order_items WHERE order_id = ?`: N+1 trong vòng lặp.
3. **Sửa:** `CREATE INDEX CONCURRENTLY ON orders (user_id, created_at DESC)`; lấy item bằng một query `WHERE order_id = ANY($1)` rồi gom trong code.
4. **Kiểm lại:** `EXPLAIN ANALYZE` cho thấy Index Scan; trace còn 2 span DB; theo dõi p95 endpoint theo nhóm người dùng nhiều đơn.

### Câu hỏi hay gặp

**Q1. Khi nào chọn NoSQL?**
Khi đã biết rõ mẫu truy cập, cần scale theo khóa với tải rất lớn, hoặc dữ liệu tự nhiên là document độc lập. Tài liệu DynamoDB nhấn mạnh phải biết câu hỏi trước khi thiết kế. Còn nghiệp vụ nhiều quan hệ, đang thay đổi, cần báo cáo linh hoạt thì SQL ít rủi ro hơn 💭.
- *Hỏi dồn:* "MongoDB có transaction rồi, vậy khác gì SQL?" → Có, nhưng tài liệu MongoDB nói transaction phân tán thường tốn hơn và mô hình nhúng document vẫn tối ưu cho nhiều trường hợp; nghĩa là triết lý thiết kế vẫn khác.

**Q2. Index nhiều cột `(a, b)` có dùng được cho `WHERE b = ?` không?**
Có thể dùng nhưng kém hiệu quả: B-tree nhiều cột hiệu quả nhất khi ràng buộc cột dẫn đầu. Postgres có tối ưu skip scan giúp được khi cột đầu ít giá trị khác nhau. Thứ tự cột trong index phải theo câu truy vấn thật.
- *Hỏi dồn:* "Sao không index mọi cột?" → Mỗi index làm chậm mọi lệnh ghi và tốn chỗ; thêm index theo truy vấn chậm đã đo được 💭.

**Q3. Hai request cùng mua món hàng cuối cùng, làm sao không bán hai lần?**
Ở Read Committed, "SELECT rồi UPDATE" có khe hở. Cách đơn giản: cập nhật có điều kiện nguyên tử `UPDATE ... SET stock = stock - 1 WHERE id = ? AND stock > 0` và kiểm số dòng bị ảnh hưởng. Cách khác: `SELECT ... FOR UPDATE` khóa các dòng đọc được, transaction khác muốn sửa hay khóa chúng phải chờ tới khi transaction hiện tại kết thúc ([PostgreSQL: Explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html)); hoặc Serializable kèm retry khi gặp `40001`.
- *Hỏi dồn:* "Serializable có phải luôn đúng nhất không?" → Đúng nhất về tính nhất quán, nhưng ứng dụng phải retry cả transaction khi xung đột, và tỉ lệ xung đột tăng theo tải.

### Bẫy và đánh đổi

- Bẫy: thêm index trên bảng lớn production bằng `CREATE INDEX` thường: khóa ghi tới khi xong. Dùng `CONCURRENTLY` và theo dõi index invalid nếu lỗi.
- Bẫy: gọi API bên ngoài (gửi mail, gọi cổng thanh toán) **bên trong** transaction DB. Transaction giữ khóa lâu, và rollback không thu hồi được mail đã gửi (mục 9: outbox).
- Bẫy: ORM che giấu N+1. Bật log query ở môi trường dev và test đếm số query cho endpoint quan trọng 💭.
- Đánh đổi chuẩn hóa và phi chuẩn hóa: chuẩn hóa ít trùng lặp, ghi dễ đúng; phi chuẩn hóa đọc nhanh, nhưng phải giữ các bản sao đồng bộ.
- Đánh đổi isolation cao: ít bất thường hơn, nhiều retry và chờ khóa hơn.

### Đọc sâu

- [PostgreSQL: Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [PostgreSQL: Multicolumn Indexes](https://www.postgresql.org/docs/current/indexes-multicolumn.html)
- [AWS: NoSQL design for DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-general-nosql-design.html)

---

## 7. Cache với Redis: cache-aside, TTL, invalidation, stampede

### Cốt lõi

**Cache-aside** (ứng dụng tự quản cache) theo Azure Architecture Center ([Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside)):

- **Đọc:** thử cache; miss thì đọc DB, ghi vào cache, trả về.
- **Ghi:** ghi DB **trước**, rồi **xóa** mục cache. Thứ tự quan trọng: xóa cache trước thì có khe hở để một request khác đọc DB cũ và ghi bản cũ ngược vào cache.
- Pattern này **không đảm bảo nhất quán** giữa cache và DB: tiến trình khác sửa DB thì cache không biết; giữa lúc ghi và lần đọc sau, người đọc có thể thấy dữ liệu cũ. Cần đọc ngay sau khi ghi thì cân nhắc write-through.
- TTL không quá ngắn (cache gần như vô dụng) cũng không quá dài (dữ liệu cũ). Không hợp với dữ liệu nhạy cảm dùng chung cache.

**TTL** đặt bằng `SET key value EX seconds` (hoặc `PX` mili giây); `SET` thành công thì TTL cũ bị bỏ ([Redis: SET](https://redis.io/docs/latest/commands/set/)). Khi đầy bộ nhớ, Redis xử lý theo `maxmemory-policy`: `noeviction` báo lỗi khi ghi thêm; `allkeys-lru` là lựa chọn mặc định tốt nếu không có lý do khác; `maxmemory` bằng 0 (không giới hạn) là mặc định trên hệ 64-bit ([Redis: Key eviction](https://redis.io/docs/latest/develop/reference/eviction/)). Dùng Redis làm cache mà để policy không phù hợp thì khi đầy, lệnh ghi cache bắt đầu lỗi thay vì đẩy khóa cũ ra.

**Cache stampede** (giẫm đạp cache, còn gọi thundering herd): một khóa nóng hết hạn, hàng trăm request cùng miss và cùng đổ vào DB để tính lại cùng một giá trị. Các cách chặn:

- **Gộp request trong process** (single-flight): request thứ hai trở đi chờ chung Promise của request đầu. Repro đã chạy bằng Node 22.15.1: 100 request đồng thời cho cùng khóa, bản ngây thơ gọi DB 100 lần, bản gộp gọi 1 lần.
- **Khóa phân tán**: chỉ request lấy được `SET lock:key token NX EX 10` mới tính lại; số còn lại trả bản cũ hoặc chờ ngắn. Tài liệu Redis nêu mẫu khóa `SET ... NX EX` nhưng khuyên dùng Redlock khi cần khóa có đảm bảo, và khi nhả khóa phải kiểm token để không xóa khóa của client khác ([Redis: SET, mục Patterns](https://redis.io/docs/latest/commands/set/)). Với stampede, khóa chỉ để giảm tải, lỡ hai process cùng tính lại cũng không sai dữ liệu 💭.
- **Phục vụ bản cũ trong lúc làm mới** (stale-while-revalidate): ý tưởng giống chỉ thị HTTP `stale-while-revalidate` của RFC 5861, cho phép cache trả response đã cũ trong một khoảng trong khi làm mới ở nền ([RFC 5861](https://www.rfc-editor.org/rfc/rfc5861.html)).
- **TTL có jitter** (thêm ngẫu nhiên vào TTL) để các khóa nạp cùng lúc không hết hạn cùng lúc 💭.

Cache HTTP và CDN cho frontend (Cache-Control, ETag) xem [hieu-nang.md mục 8](hieu-nang.md#8-http-caching-cdn-và-bfcache).

### Sơ đồ

Cache-aside: đọc và ghi.

```mermaid
sequenceDiagram
  participant A as App
  participant R as Redis
  participant D as DB
  Note over A,D: Đọc
  A->>R: GET product:7
  R-->>A: miss
  A->>D: SELECT product 7
  D-->>A: dữ liệu
  A->>R: SET product:7 EX 300
  Note over A,D: Ghi: DB trước, xóa cache sau
  A->>D: UPDATE product 7
  A->>R: DEL product:7
```

Stampede và gộp request:

```mermaid
flowchart TD
  E["Khóa nóng hết hạn"] --> M["Hàng trăm request cùng miss"]
  M --> N{"Có gộp request?"}
  N -->|"Không"| DB["Hàng trăm query giống nhau vào DB, DB nghẽn"]
  N -->|"Single-flight trong process"| P1["Mỗi process một query"]
  P1 --> L{"Nhiều process?"}
  L -->|"Có"| LK["SET lock NX EX: chỉ một process tính lại, số còn lại trả bản cũ"]
  L -->|"Không"| OK["Một query"]
  LK --> OK
```

### Tình huống thực chiến

Mỗi ngày đúng 0 giờ, DB tăng CPU đột biến, trang chủ chậm vài giây. Cache trang chủ có TTL 24 giờ, được nạp lúc deploy.

1. **Đo:** biểu đồ `keyspace_misses` của Redis (từ `INFO stats`) và số query DB theo thời gian: miss và query cùng nhảy vào một thời điểm. Trace của các request chậm đều chứa cùng một câu truy vấn tổng hợp.
2. **Khoanh vùng:** nhiều khóa được nạp cùng lúc nên hết hạn cùng lúc; mỗi khóa nóng bị hàng trăm request cùng tính lại.
3. **Sửa:** TTL có jitter; single-flight trong mỗi process; khóa `NX EX` để chỉ một process làm mới; lưu kèm "hạn mềm" để phục vụ bản cũ trong lúc làm mới 💭.

```ts
// Minh họa: single-flight trong process + bản cũ khi đang có process khác làm mới
const inflight = new Map<string, Promise<unknown>>();

async function getCached<T>(key: string, load: () => Promise<T>, ttlSec: number): Promise<T> {
  const raw = await redis.get(key);
  const entry = raw ? (JSON.parse(raw) as { v: T; softExp: number }) : null;
  if (entry && Date.now() < entry.softExp) return entry.v;

  if (!inflight.has(key)) {
    inflight.set(key, (async () => {
      const token = crypto.randomUUID();
      const gotLock = await redis.set(`lock:${key}`, token, { NX: true, EX: 10 });
      if (!gotLock && entry) return entry.v;                 // process khác đang làm mới
      const v = await load();
      const ttl = ttlSec + Math.floor(Math.random() * ttlSec * 0.1);  // jitter
      await redis.set(key, JSON.stringify({ v, softExp: Date.now() + ttl * 1000 }), { EX: ttl * 2 });
      return v;
    })().finally(() => inflight.delete(key)));
  }
  return inflight.get(key) as Promise<T>;
}
```

4. **Kiểm lại:** tải giả lập bằng `autocannon` vào lúc ép khóa hết hạn: số query DB cho khóa đó còn 1 mỗi chu kỳ làm mới; p99 trang chủ không còn đỉnh.

### Câu hỏi hay gặp

**Q1. Ghi DB rồi xóa cache, hay cập nhật cache?**
Cache-aside khuyên xóa (invalidate), lần đọc sau nạp lại. Cập nhật cache trực tiếp dễ sinh race: hai lần ghi tới cache theo thứ tự ngược với DB thì cache giữ bản cũ mãi tới hết TTL 💭. Và phải ghi DB trước, xóa cache sau, như Azure giải thích.
- *Hỏi dồn:* "Vẫn còn khe hở nào không?" → Có: một request đọc DB bản cũ ngay trước khi ghi, rồi ghi bản cũ vào cache ngay sau lệnh xóa. TTL là lưới an toàn cuối cùng; dữ liệu không chịu được cũ thì đừng cache hoặc dùng write-through 💭.

**Q2. TTL bao lâu là hợp lý?**
Không có con số chung. Đặt theo mức chịu được dữ liệu cũ của nghiệp vụ (giá đang khuyến mãi khác mô tả sản phẩm) và theo tỉ lệ hit đo được. Azure nhắc: quá ngắn thì liên tục nạp lại, quá dài thì dữ liệu cũ.

**Q3. Redis đầy bộ nhớ thì chuyện gì xảy ra?**
Tùy `maxmemory-policy`. `noeviction`: lệnh ghi thêm dữ liệu báo lỗi, lệnh đọc vẫn chạy. `allkeys-lru`: đẩy khóa ít dùng gần đây ra, hợp cho cache. Các policy `volatile-*` chỉ đẩy khóa có TTL, không có khóa nào có TTL thì hành xử như `noeviction`.
- *Hỏi dồn:* "Dùng chung một Redis cho cache và cho session?" → Tài liệu Redis gợi ý `volatile-*` cho trường hợp trộn này nhưng khuyên tách thành hai instance nếu được.

### Bẫy và đánh đổi

- Bẫy: cache theo khóa không có user/tenant (`/api/me` cache chung) làm lộ dữ liệu người khác.
- Bẫy: cache giá trị "không tìm thấy" không có TTL, hoặc hoàn toàn không cache nó: request cho ID không tồn tại xuyên thẳng vào DB. Cache kết quả rỗng với TTL ngắn 💭.
- Bẫy: cache trong bộ nhớ process ở nhiều instance: mỗi instance một bản, lệch nhau. Azure gợi ý cache dùng chung khi cần nhất quán giữa instance.
- Đánh đổi: cache thêm một hệ thống có thể hỏng. Redis chết thì app phải đọc thẳng DB được (có giới hạn tải), không sập theo 💭.
- Đánh đổi stale-while-revalidate: độ trễ ổn định, nhưng người dùng có thể thấy dữ liệu cũ trong một cửa sổ đã chọn.

### Đọc sâu

- [Azure: Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside)
- [Redis: Key eviction](https://redis.io/docs/latest/develop/reference/eviction/)
- [RFC 5861: stale-while-revalidate, stale-if-error](https://www.rfc-editor.org/rfc/rfc5861.html)

---

## 8. Server Node: event loop, streaming response, timeout và tắt êm

### Cốt lõi

**Chặn event loop.** Node phục vụ mọi request trên một event loop; một đoạn JavaScript đồng bộ chạy lâu (regex backtracking, `JSON.parse` payload lớn, vòng lặp nặng) làm **mọi** request khác chờ, kể cả health check. Chi tiết cách đo (`monitorEventLoopDelay`, ELU, `--cpu-prof`) và sửa đã có ở [js-runtime.md mục 2](js-runtime.md#2-event-loop-node-phase-nexttick-chặn-event-loop). Điểm cần nói ở đây: việc tốn CPU thì đưa sang **worker threads**; tài liệu Node nói worker hữu ích cho JavaScript tốn CPU, **không giúp nhiều** cho việc nặng I/O vì I/O bất đồng bộ có sẵn của Node đã hiệu quả hơn ([Node: worker_threads](https://nodejs.org/api/worker_threads.html)).

**Streaming response.** Thay vì gom cả kết quả trong bộ nhớ rồi gửi, server gửi từng phần ngay khi có: export CSV lớn, proxy file, kết quả AI sinh dần. Lợi ích: byte đầu tới sớm, bộ nhớ server phẳng. Cái phải nắm là **backpressure** (áp lực ngược): nguồn sinh nhanh hơn đích nhận. `writable.write()` trả `false` nghĩa là buffer đã đầy, phải dừng và chờ sự kiện `'drain'`; `highWaterMark` mặc định của byte stream là 64 KiB trên các nền tảng không phải Windows và 16 KiB trên Windows ([Node: stream](https://nodejs.org/api/stream.html)). Bỏ qua backpressure trong ví dụ gzip của tài liệu Node làm bộ nhớ lên khoảng 1,52 GB so với khoảng 87,8 MB khi tôn trọng nó. Nên dùng `pipeline()` thay `pipe()` vì `pipeline()` chuyển lỗi và hủy mọi stream trong chuỗi ([Node: Backpressuring in Streams](https://nodejs.org/en/learn/modules/backpressuring-in-streams)).

Với trình duyệt, kênh "server đẩy" đơn giản nhất là **SSE** (Server-Sent Events): response `text/event-stream`, các trường `event`, `data`, `id`, `retry`; `EventSource` tự kết nối lại; không dùng HTTP/2 thì bị giới hạn **6 kết nối mỗi trình duyệt + domain**, HTTP/2 thì số stream đồng thời được thương lượng (mặc định 100) ([MDN: Using SSE](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)). Khi kết nối lại, trình duyệt gửi header `Last-Event-ID` để server tiếp tục; server trả 204 để bảo client ngừng kết nối lại; spec gợi ý gửi một dòng comment (bắt đầu bằng `:`) khoảng mỗi 15 giây để proxy không cắt kết nối rảnh ([HTML spec: Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html)).

**Timeout phía server.** Trong tài liệu Node v26: `server.requestTimeout` mặc định 300000 ms (thời gian nhận **toàn bộ** request), `server.headersTimeout` mặc định là giá trị nhỏ hơn giữa `requestTimeout` và 60000; `server.timeout` (socket rảnh) mặc định 0, tức không có ([Node: http](https://nodejs.org/api/http.html)). Các timeout này bảo vệ việc **nhận** request; thời gian xử lý và lời gọi xuống dưới phải tự đặt (mục 12). Client ngắt giữa chừng thì `res` phát `'close'` trước khi response hoàn tất: dùng để hủy việc đang làm.

**Tắt êm** (graceful shutdown). Kubernetes khi xóa pod gửi `SIGTERM`, chờ `terminationGracePeriodSeconds` (mặc định 30 giây), hết hạn thì `SIGKILL`; việc gỡ pod khỏi EndpointSlice diễn ra **đồng thời** với lúc bắt đầu tắt, không phải trước ([Kubernetes: Pod termination](https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/)). Server Node cần: bắt `SIGTERM`, báo readiness thất bại, ngừng nhận kết nối mới (`server.close()` dừng nhận kết nối mới, giữ các kết nối đang có và chỉ phát `'close'` khi chúng kết thúc hết, theo [Node: net](https://nodejs.org/api/net.html)), chờ request đang chạy xong trong hạn, đóng pool DB, rồi thoát.

### Sơ đồ

Streaming có backpressure:

```mermaid
sequenceDiagram
  participant DB as Cursor DB
  participant S as Server Node
  participant C as Client mạng chậm
  S->>DB: đọc lô 1000 dòng
  S->>C: write CSV, trả true
  S->>DB: đọc lô tiếp
  S->>C: write CSV, trả false vì buffer đầy
  Note over S: dừng đọc DB, chờ drain
  C-->>S: drain
  S->>DB: đọc lô tiếp
  C-->>S: close giữa chừng
  Note over S: hủy cursor, giải phóng kết nối DB
```

Tắt êm trên Kubernetes:

```mermaid
stateDiagram-v2
  [*] --> PhucVu
  PhucVu --> DangTat: nhận SIGTERM
  DangTat --> DangTat: readiness trả lỗi, ngừng nhận kết nối mới
  DangTat --> DangTat: chờ request đang chạy xong
  DangTat --> Thoat: đóng pool DB, process exit 0
  DangTat --> BiGiet: quá grace period, SIGKILL
  Thoat --> [*]
  BiGiet --> [*]
```

### Tình huống thực chiến

Nút "Xuất CSV" cho khách lớn làm pod BFF bị OOM kill; trong lúc export, các API khác cũng chậm.

1. **Đo:** metric bộ nhớ pod tăng dốc trong lúc export rồi bị kill; event loop delay p99 tăng (đo như js-runtime.md mục 2). Heap snapshot (môi trường thử) cho thấy một mảng hàng trăm nghìn object và một chuỗi CSV khổng lồ.
2. **Khoanh vùng:** code `const rows = await db.query(...)` lấy hết, rồi `rows.map(...).join('\n')`, rồi `res.send(csv)`. Bộ nhớ gấp nhiều lần dữ liệu; `join` lớn chiếm event loop.
3. **Sửa:** đọc theo lô bằng cursor của DB, biến đổi từng dòng thành CSV trong một stream, nối bằng `pipeline` để backpressure và hủy hoạt động đúng; client ngắt thì `pipeline` hủy nguồn.

```ts
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

app.get('/export.csv', async (req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="orders.csv"');
  async function* rows() {
    yield 'id,created_at,total\n';
    for await (const batch of db.cursor('SELECT id, created_at, total FROM orders WHERE user_id = $1', [req.user.id], 1000)) {
      for (const r of batch) yield `${r.id},${r.created_at.toISOString()},${r.total}\n`;
    }
  }
  await pipeline(Readable.from(rows()), res);   // lỗi hoặc client ngắt: hủy cả chuỗi
});
```

4. **Kiểm lại:** export bộ dữ liệu lớn nhất với mạng bị giới hạn: bộ nhớ pod phẳng, event loop delay p99 bình thường, ngắt tải giữa chừng thì kết nối DB được trả về pool.

### Câu hỏi hay gặp

**Q1. Vì sao export lớn nên stream thay vì tạo file rồi gửi?**
Gom cả kết quả thì bộ nhớ tỉ lệ với dữ liệu và byte đầu tới muộn. Stream giữ bộ nhớ gần như hằng số nhờ backpressure, và người dùng thấy tải bắt đầu ngay. Export rất lâu (vài phút) thì nên chuyển thành job nền trả 202 và link tải sau, vì kết nối dài dễ bị cắt bởi proxy hoặc deploy 💭.
- *Hỏi dồn:* "Stream rồi mà lỗi giữa chừng thì sao?" → Status 200 đã gửi đi, không đổi được nữa. Client chỉ thấy file cụt; cân nhắc dòng kết thúc hoặc kiểm số dòng, hoặc chuyển sang job nền cho dữ liệu quan trọng 💭.

**Q2. SSE hay WebSocket cho thông báo thời gian thực?**
SSE: một chiều server tới client, chạy trên HTTP thường, tự kết nối lại và tiếp tục bằng `Last-Event-ID`. WebSocket: hai chiều, giao thức riêng. Thông báo, tiến trình job, token AI sinh dần thì SSE thường đủ. Lưu ý giới hạn 6 kết nối mỗi domain khi không có HTTP/2.
- *Hỏi dồn:* "Mở nhiều tab thì sao?" → Mỗi tab một kết nối, HTTP/1.1 nhanh chóng chạm giới hạn 6. Dùng HTTP/2, hoặc một tab giữ kết nối rồi chia sẻ qua BroadcastChannel (xem trinh-duyet.md mục 8).

**Q3. Deploy xong có vài request lỗi 502. Vì sao?**
Pod cũ nhận `SIGTERM` và thoát ngay, trong khi việc gỡ khỏi EndpointSlice diễn ra đồng thời, nên vài request vẫn được chuyển tới pod đang tắt. Sửa: bắt `SIGTERM`, ngừng nhận mới, chờ request đang chạy xong trong grace period; có thể thêm `preStop` chờ vài giây.
- *Hỏi dồn:* "Grace period mặc định bao lâu?" → 30 giây. `preStop` chạy trong khoảng đó, cần lâu hơn thì tăng `terminationGracePeriodSeconds`.

### Bẫy và đánh đổi

- Bẫy: `readable.on('data', c => res.write(c))` bỏ qua giá trị trả về của `write`. Client chậm làm bộ nhớ server phình.
- Bẫy: dùng `pipe()` không xử lý lỗi; lỗi giữa chừng để lại stream không bị hủy. Dùng `pipeline()`.
- Bẫy: worker threads cho việc I/O. Tài liệu Node nói không giúp nhiều.
- Bẫy: không nghe `'close'` của response. Người dùng đóng tab nhưng server vẫn chạy truy vấn nặng tới hết.
- Đánh đổi streaming: bộ nhớ thấp, byte đầu sớm; nhưng lỗi giữa chừng không đổi được status code, và khó retry hơn response trọn gói.

### Đọc sâu

- [Node.js: Backpressuring in Streams](https://nodejs.org/en/learn/modules/backpressuring-in-streams)
- [Node.js: Don't Block the Event Loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)
- [Kubernetes: Pod termination](https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/)

---

## 9. Queue và background job: retry, backoff, at-least-once, outbox

### Cốt lõi

Việc không cần xong trong lúc người dùng chờ (gửi email, resize ảnh, tạo báo cáo, gọi webhook) nên tách ra **background job**: API đẩy job vào **queue** (hàng đợi) rồi trả ngay (thường 202 với link theo dõi), **worker** lấy job ra làm. Lợi ích: API nhanh, worker scale riêng, lỗi tạm thời được retry mà không phiền người dùng.

**At-least-once** (ít nhất một lần) là ngữ nghĩa thực tế của hầu hết queue: message có thể được giao **nhiều hơn một lần**. Amazon SQS standard queue nói rõ một bản sao message có thể không bị xóa khi một server lưu nó tạm thời không có mặt, nên bạn có thể nhận lại; **hãy thiết kế ứng dụng idempotent** ([SQS: at-least-once delivery](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues-at-least-once-delivery.html)). Ngoài ra, worker nhận message thì message tạm ẩn; worker xử lý xong mà chưa kịp xóa (crash, quá visibility timeout) thì message hiện lại và được giao lần nữa (theo be-01, nguồn SQS visibility timeout). Vì vậy **consumer phải idempotent**: lưu ID message đã xử lý, hoặc làm thao tác tự nhiên idempotent (upsert theo khóa).

**Retry với backoff và jitter**: thử lại sau khoảng chờ tăng dần (thường theo cấp số nhân, có trần) và cộng ngẫu nhiên để các client không retry cùng nhịp; giới hạn tổng số lần thử ([AWS Builders' Library: Timeouts, retries and backoff with jitter](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter)). Ví dụ BullMQ (thư viện job queue phổ biến cho Node trên Redis): `attempts` là số lần thử tối đa, backoff `exponential` chờ `2 ^ (attempts - 1) * delay` ms, có tùy chọn `jitter` từ 0 tới 1; không đặt backoff thì retry ngay ([BullMQ: Retrying failing jobs](https://docs.bullmq.io/guide/retrying-failing-jobs)). Hết số lần thử thì message nên vào **dead-letter queue** (DLQ) để người xem xét, thay vì retry mãi (RabbitMQ, SQS đều có DLQ, xem be-01).

**Dual write và outbox.** "Ghi DB rồi publish message" là hai hệ thống: crash giữa hai bước thì đơn đã lưu mà sự kiện mất, hoặc ngược lại. **Transactional outbox**: ghi message vào bảng `outbox` trong **cùng transaction** với dữ liệu nghiệp vụ; một tiến trình relay đọc outbox và publish. Message được gửi khi và chỉ khi transaction commit, giữ thứ tự; nhưng relay có thể publish **nhiều hơn một lần** (crash sau khi publish, trước khi đánh dấu), nên consumer vẫn phải idempotent ([microservices.io: Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html)).

**Queue hay Kafka**: hàng đợi job cho việc độc lập cần retry, delay, DLQ từng job; Kafka cho log sự kiện nhiều bên cùng đọc, đọc lại được, thứ tự theo khóa trong partition. Phân tích đầy đủ ở `content/cau-hoi/backend/be-01.md`.

### Sơ đồ

Job có retry, backoff và DLQ:

```mermaid
stateDiagram-v2
  [*] --> ChoXuLy
  ChoXuLy --> DangChay: worker nhận job
  DangChay --> HoanThanh: thành công, ack
  DangChay --> ChoRetry: lỗi tạm thời, còn lượt
  ChoRetry --> ChoXuLy: hết thời gian backoff có jitter
  DangChay --> DLQ: hết lượt hoặc lỗi vĩnh viễn
  DangChay --> ChoXuLy: worker chết, quá visibility timeout
  HoanThanh --> [*]
  DLQ --> ChoXuLy: người vận hành sửa xong, đẩy lại
```

Outbox và consumer idempotent:

```mermaid
sequenceDiagram
  participant API as API đơn hàng
  participant DB as DB
  participant RL as Relay
  participant Q as Queue
  participant W as Worker email
  API->>DB: BEGIN, INSERT order, INSERT outbox, COMMIT
  RL->>DB: đọc outbox chưa gửi
  RL->>Q: publish OrderCreated id m1
  Note over RL: crash trước khi đánh dấu đã gửi
  RL->>Q: publish lại m1
  Q->>W: m1
  W->>DB: INSERT processed m1, gửi mail
  Q->>W: m1 lần hai
  W->>DB: INSERT processed m1 bị trùng khóa, bỏ qua
```

### Tình huống thực chiến

Khách phàn nàn nhận hai email "Đơn hàng đã xác nhận", tỉ lệ nhỏ nhưng đều đặn; mỗi lần deploy thì tăng.

1. **Đo:** log worker theo `messageId`: cùng một message xử lý hai lần, lần hai bắt đầu đúng sau visibility timeout kể từ lần một, hoặc ngay sau khi một pod worker bị thay trong lúc deploy.
2. **Khoanh vùng:** worker gửi mail xong mới ack; pod bị kill giữa "đã gửi" và "đã ack" thì message quay lại. Gửi mail lại chậm hơn visibility timeout ở giờ cao điểm.
3. **Sửa:**
   - Consumer idempotent: bảng `processed_messages(message_id PRIMARY KEY)`; ghi trước, trùng khóa thì bỏ qua. Với nhà cung cấp email có idempotency key thì truyền `messageId` xuống 💭.
   - Đặt visibility timeout lớn hơn thời gian xử lý tối đa; worker tắt êm (mục 8) để xử lý xong job đang dở trước khi thoát.
   - Retry với backoff có jitter và trần số lần; lỗi vĩnh viễn (email không hợp lệ) vào DLQ ngay, không retry.
4. **Kiểm lại:** test đẩy cùng message hai lần, khẳng định chỉ một mail; theo dõi metric số message trùng bị bỏ qua và độ dài DLQ.

### Câu hỏi hay gặp

**Q1. Exactly-once có tồn tại không? Thiết kế thế nào cho an toàn?**
Ở mức hệ thống phân tán, cách thực dụng là **at-least-once + consumer idempotent**, tức "hiệu quả như đúng một lần". SQS standard nói thẳng phải thiết kế idempotent; outbox cũng có thể publish trùng. Kể cả khi broker có đảm bảo mạnh hơn trong phạm vi của nó, tác dụng phụ ra ngoài broker (gửi mail, gọi API) vẫn cần idempotency 💭.
- *Hỏi dồn:* "Lưu `processed` trước hay sau khi gửi mail?" → Lưu trước thì crash sau khi lưu là mất mail (at-most-once); lưu sau thì crash trước khi lưu là gửi trùng. Chọn theo cái nào tệ hơn cho nghiệp vụ, hoặc đẩy idempotency key xuống nhà cung cấp 💭.

**Q2. Vì sao cần jitter, backoff thôi chưa đủ sao?**
Nhiều client cùng lỗi một lúc sẽ cùng retry ở 1s, 2s, 4s, tạo các đợt tải dồn đúng lúc server đang hồi phục. Jitter rải các lần retry ra. AWS nêu mục đích jitter chính là tránh các client đồng bộ retry thành từng đợt.

**Q3. Khi nào trả 202 thay vì làm luôn?**
Khi việc lâu hơn mức người dùng chịu chờ trong một request, hoặc phụ thuộc hệ thống ngoài không ổn định. RFC 9110: 202 nghĩa là đã nhận, **có thể** được xử lý hoặc không, và HTTP không có cách gửi lại status của thao tác bất đồng bộ; nên phải cho client cách theo dõi (link trạng thái để poll, SSE, webhook).

### Bẫy và đánh đổi

- Bẫy: gửi message **bên trong** transaction DB chưa commit: transaction rollback nhưng message đã đi. Hoặc gửi sau commit mà crash ở giữa. Dùng outbox.
- Bẫy: retry mọi lỗi như nhau. Lỗi 4xx kiểu dữ liệu sai sẽ sai mãi; phân loại tạm thời và vĩnh viễn 💭.
- Bẫy: DLQ không ai xem. Đặt cảnh báo khi DLQ có message 💭.
- Bẫy: job chứa cả object lớn thay vì ID; dữ liệu cũ khi job chạy muộn. Truyền ID, worker đọc bản mới 💭.
- Đánh đổi queue: API nhanh và bền hơn, nhưng thêm độ trễ cuối-cuối, thêm hệ thống phải giám sát, và UI phải hiển thị trạng thái "đang xử lý".

### Đọc sâu

- [microservices.io: Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html)
- [AWS SQS: At-least-once delivery](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues-at-least-once-delivery.html)
- [BullMQ: Retrying failing jobs](https://docs.bullmq.io/guide/retrying-failing-jobs)

---

## 10. Rate limiting và xác thực phía server

### Cốt lõi

**Rate limiting** giới hạn số request một chủ thể (user, API key, IP, tenant) được gửi trong một khoảng thời gian, để bảo vệ tài nguyên và chia công bằng. Vượt giới hạn thì trả **429**, có thể kèm `Retry-After`; RFC 6585 **không** quy định cách server nhận diện người dùng hay đếm request: có thể đếm theo resource, cả server, hay cả nhóm server ([RFC 6585 §4](https://www.rfc-editor.org/rfc/rfc6585.html#section-4)). "Unrestricted Resource Consumption" là API4 trong OWASP API Security Top 10 2023 ([OWASP API Top 10 2023](https://api-security.owasp.org/editions/2023/en/0x11-t10)).

Thuật toán hay gặp, ở mức khái niệm:

- **Fixed window**: đếm theo cửa sổ cố định (mỗi phút). Đơn giản, nhưng cho phép dồn gần gấp đôi quanh ranh giới hai cửa sổ 💭.
- **Sliding window**: đếm trong khoảng trượt về trước, mượt hơn, tốn bộ nhớ hoặc phép tính hơn 💭.
- **Token bucket**: xô có sức chứa C, được đổ thêm token với tốc độ r; mỗi request lấy một token. Cho phép burst tới C nhưng tốc độ trung bình là r. AWS dùng chính ý tưởng này để giới hạn **retry** phía client ([AWS Builders' Library](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter)).

Header báo quota cho client: bản nháp IETF `draft-ietf-httpapi-ratelimit-headers` (bản -12, 20/11/2026, **chưa phải RFC**) định nghĩa `RateLimit-Policy` và `RateLimit` ([IETF datatracker](https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/)). Thực tế nhiều API vẫn dùng header riêng kiểu `X-RateLimit-*`, nên client đọc theo tài liệu của từng nhà cung cấp 💭. Với GraphQL, nên trừ theo **chi phí** query chứ không theo số request (mục 4).

**Xác thực phía server** (authentication: bạn là ai) và **phân quyền** (authorization: bạn được làm gì). Chi tiết cookie, token, CSRF, OAuth xem [mang-bao-mat.md](mang-bao-mat.md). Ở góc backend, điều senior phải nói được: lỗi phổ biến nhất trong OWASP API Top 10 2023 là **API1: Broken Object Level Authorization** (BOLA): endpoint `GET /orders/:id` kiểm "đã đăng nhập" mà không kiểm "đơn này có thuộc về bạn không". Ẩn nút ở UI không phải phân quyền; mọi kiểm tra phải lặp lại ở server cho **từng object** 💭. Danh sách còn có API3 (phân quyền ở mức thuộc tính: trả hoặc cho sửa trường không được phép) và API5 (phân quyền ở mức chức năng: user thường gọi được endpoint admin) ([OWASP API Top 10 2023](https://api-security.owasp.org/editions/2023/en/0x11-t10)).

### Sơ đồ

Token bucket:

```mermaid
flowchart LR
  F["Đổ token với tốc độ r mỗi giây"] --> B["Xô chứa tối đa C token"]
  R["Request tới"] --> Q{"Xô còn token?"}
  B --> Q
  Q -->|"Còn: lấy 1 token"| OK["Cho qua"]
  Q -->|"Hết"| D["429 + Retry-After"]
```

Thứ tự kiểm ở một endpoint:

```mermaid
flowchart TD
  R["GET /orders/123"] --> RL{"Vượt rate limit?"}
  RL -->|"Có"| C429["429"]
  RL -->|"Không"| AU{"Xác thực được?"}
  AU -->|"Không"| C401["401"]
  AU -->|"Có"| FN{"Vai trò được gọi chức năng này?"}
  FN -->|"Không"| C403["403"]
  FN -->|"Có"| OB{"Đơn 123 thuộc user hoặc tenant này?"}
  OB -->|"Không"| C404["404 để không lộ sự tồn tại"]
  OB -->|"Có"| FL["Lọc trường theo quyền rồi trả"]
```

### Tình huống thực chiến

Nhân viên bảo mật báo: một user đổi số trong URL `/invoices/10234` thành `/invoices/10235` và tải được hóa đơn của công ty khác.

1. **Đo:** tìm trong log truy cập các user truy cập nhiều ID liên tiếp, và các request trả 200 cho object thuộc tenant khác (cần log có `user_id`, `tenant_id`, `resource_id`).
2. **Khoanh vùng:** handler chỉ có middleware `requireLogin`, truy vấn `SELECT * FROM invoices WHERE id = $1`. Không có điều kiện tenant.
3. **Sửa:** đưa điều kiện sở hữu vào chính truy vấn, để không thể "quên kiểm":

```ts
// Minh họa: quyền theo object nằm trong truy vấn, không phải if rời rạc
const invoice = await db.invoices.findFirst({
  where: { id: req.params.id, tenantId: req.user.tenantId },
});
if (!invoice) return res.status(404).end();   // không phân biệt "không có" và "không phải của bạn"
```

Thêm rate limit theo user cho endpoint tải hóa đơn để việc dò hàng loạt chậm lại và lộ ra trong metric. Cân nhắc ID không đoán được (UUID), nhưng **không** coi đó là phân quyền 💭.
4. **Kiểm lại:** test tự động cho mọi endpoint có tham số ID: user của tenant A gọi với ID của tenant B phải nhận 404 💭.

### Câu hỏi hay gặp

**Q1. Rate limit theo IP có đủ không?**
Không đủ một mình: nhiều người dùng sau một NAT công ty chung IP (chặn oan), còn kẻ tấn công đổi IP dễ dàng. Thường kết hợp: theo API key hoặc user cho request đã xác thực, theo IP cho endpoint công khai như đăng nhập 💭. RFC 6585 để việc chọn cách nhận diện cho server.
- *Hỏi dồn:* "Nhiều instance thì đếm ở đâu?" → Bộ đếm dùng chung (Redis) hoặc ở gateway; đếm trong bộ nhớ từng instance thì giới hạn thật nhân theo số instance 💭.

**Q2. Client nên làm gì khi nhận 429?**
Tôn trọng `Retry-After` nếu có (số giây hoặc HTTP-date theo RFC 9110), nếu không thì backoff có jitter. Không retry ngay lập tức. UI nên báo cho người dùng thay vì im lặng thử mãi.

**Q3. BOLA là gì, vì sao đứng đầu OWASP API Top 10?**
API1:2023, Broken Object Level Authorization: API nhận ID object từ client mà không kiểm người gọi có quyền trên object đó. API thường lộ ID trong URL, nên chỉ cần đổi số. Cách chặn bền là đưa điều kiện sở hữu vào truy vấn và test tự động chéo tenant.
- *Hỏi dồn:* "Dùng UUID thay số tự tăng có giải quyết không?" → Chỉ làm khó việc đoán, không phải phân quyền; ID vẫn lộ qua link chia sẻ, log, lịch sử trình duyệt 💭.

### Bẫy và đánh đổi

- Bẫy: rate limit chỉ ở frontend (disable nút). Không phải giới hạn thật.
- Bẫy: trả 429 không kèm thông tin, client retry ngay làm tải tệ hơn.
- Bẫy: kiểm quyền ở BFF rồi service bên dưới tin tuyệt đối mọi request; service gọi trực tiếp được thì quyền bị vượt. Kiểm ở nơi giữ dữ liệu 💭.
- Đánh đổi rate limit chặt: bảo vệ hệ thống, nhưng chặn oan người dùng hợp lệ đang dùng mạnh; cần quota theo gói và giám sát tỉ lệ 429 💭.
- Đánh đổi 404 thay 403 cho BOLA: không lộ sự tồn tại, nhưng hỗ trợ khách hàng khó phân biệt "sai ID" và "không có quyền"; ghi lý do thật vào log server 💭.

### Đọc sâu

- [OWASP API Security Top 10 2023](https://api-security.owasp.org/editions/2023/en/0x11-t10)
- [RFC 6585 §4: 429 Too Many Requests](https://www.rfc-editor.org/rfc/rfc6585.html#section-4)
- [IETF draft: RateLimit header fields for HTTP](https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/)

---

## 11. Observability và health check: log, trace, probe

### Cốt lõi

**Observability** (khả năng quan sát) là trả lời được "chuyện gì đang xảy ra" từ dữ liệu hệ thống phát ra. OpenTelemetry (OTel) là chuẩn mở để phát dữ liệu đó; các tín hiệu đang hỗ trợ là **traces, metrics, logs** và **baggage** (dữ liệu ngữ cảnh đi kèm), còn events và profiles đang phát triển ([OpenTelemetry: Signals](https://opentelemetry.io/docs/concepts/signals/)).

- **Trace** là đường đi của một request qua hệ thống, gồm các **span** (một đoạn việc có thời điểm bắt đầu, kết thúc, thuộc tính). Nhìn trace là thấy request 2 giây tốn ở đâu: DB, service khác, hay chính code.
- **Context propagation** là cách mang ngữ cảnh trace qua ranh giới service; propagator mặc định của OTel theo chuẩn **W3C Trace Context** ([OTel: Context propagation](https://opentelemetry.io/docs/concepts/context-propagation/)). Header `traceparent` có dạng `version-traceid-parentid-flags`, trace-id 32 ký tự hex, parent-id 16 ký tự hex, ví dụ `00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`; spec là W3C Recommendation ([W3C Trace Context](https://www.w3.org/TR/trace-context/)).
- **Log** có ích nhất khi là log có cấu trúc (JSON) và mang **trace ID, span ID**: SDK OTel có thể tự chèn hai ID này vào bản ghi log ([OTel: Context propagation](https://opentelemetry.io/docs/concepts/context-propagation/)). Từ một dòng log lỗi nhảy thẳng sang trace của đúng request đó.
- **Metric** là số đo gộp theo thời gian (tỉ lệ lỗi, p95, độ dài queue). Dùng để cảnh báo; trace và log dùng để điều tra.

Với frontend: gắn `traceparent` vào request từ trình duyệt (khi backend cho phép header đó qua CORS) để nối trace phía client với phía server, và gửi trace ID kèm báo cáo lỗi của client 💭.

**Health check.** Kubernetes có ba loại probe ([Kubernetes: Probes](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/)):

- **Liveness**: thất bại quá ngưỡng thì kubelet **khởi động lại** container. Chỉ nên báo lỗi không tự hồi phục được (deadlock). Tài liệu cảnh báo liveness probe cài sai có thể gây **lỗi dây chuyền**: container bị restart khi tải cao, các pod còn lại gánh thêm tải.
- **Readiness**: thất bại thì pod bị gỡ khỏi EndpointSlice của Service, **không nhận traffic** nhưng không bị restart. Tài liệu gợi ý: app có phụ thuộc backend thì liveness chỉ kiểm bản thân app, còn readiness kiểm thêm các backend bắt buộc.
- **Startup**: khi có, Kubernetes chưa chạy liveness và readiness cho tới khi startup probe thành công, cho app khởi động chậm có thời gian.

`timeoutSeconds` của probe mặc định 1 giây ([Kubernetes: Configure probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)). Server Node có event loop bị chặn vài giây sẽ trượt probe dù "không có lỗi gì" (xem js-runtime.md mục 2).

### Sơ đồ

Một trace đi qua các service:

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant F as BFF
  participant O as Service đơn hàng
  participant D as Postgres
  B->>F: GET /bff/order/7, traceparent 00-T-A-01
  Note over F: span BFF, cha là A
  F->>O: GET /orders/7, traceparent 00-T-B-01
  Note over O: span đơn hàng, cùng trace T
  O->>D: SELECT, span DB
  D-->>O: 1800 ms
  O-->>F: 200
  F-->>B: 200
  Note over B,D: Log mọi tầng có trace T: lọc một lần thấy cả chuỗi
```

Liveness và readiness:

```mermaid
flowchart TD
  P["Kubelet gọi probe"] --> L{"Liveness: process còn phản hồi?"}
  L -->|"Không, quá failureThreshold"| RS["Restart container"]
  L -->|"Có"| R{"Readiness: app và phụ thuộc bắt buộc sẵn sàng?"}
  R -->|"Không"| NT["Gỡ khỏi Service, không nhận traffic, không restart"]
  R -->|"Có"| T["Nhận traffic"]
  NT --> R
```

### Tình huống thực chiến

Mỗi khi DB chậm vài phút, toàn bộ pod API bị restart liên tục, sự cố kéo dài hơn nhiều so với lúc DB chậm.

1. **Đo:** event của Kubernetes (`kubectl describe pod`, `kubectl get events`) cho thấy "Liveness probe failed" rồi restart, đúng lúc DB chậm. Trace của `/healthz` có span `SELECT 1` tốn hơn 1 giây.
2. **Khoanh vùng:** `/healthz` dùng cho **liveness** mà lại query DB. DB chậm → liveness trượt → restart → pod mới khởi động, mở lại connection pool, dồn thêm tải vào DB đang yếu: đúng kịch bản lỗi dây chuyền tài liệu Kubernetes cảnh báo.
3. **Sửa:** tách hai endpoint: `/livez` chỉ trả 200 nếu event loop còn phản hồi, không gọi gì ra ngoài; `/readyz` kiểm DB với timeout ngắn và kết quả cache vài giây 💭. Liveness trỏ vào `/livez`, readiness trỏ vào `/readyz`; thêm startup probe nếu app khởi động lâu.

```ts
app.get('/livez', (_req, res) => res.status(200).send('ok'));  // không gọi ra ngoài
let ready = { ok: false, at: 0 };
app.get('/readyz', async (_req, res) => {
  if (Date.now() - ready.at > 5_000) {
    ready = { ok: await db.ping({ signal: AbortSignal.timeout(500) }).then(() => true, () => false), at: Date.now() };
  }
  res.status(ready.ok && !shuttingDown ? 200 : 503).end();
});
```

4. **Kiểm lại:** giả lập DB chậm ở môi trường thử: pod chuyển sang not-ready, không bị restart; khi DB hồi phục thì tự nhận traffic lại.

### Câu hỏi hay gặp

**Q1. Liveness và readiness khác nhau thế nào? Có nên kiểm DB trong liveness?**
Liveness thất bại thì restart; readiness thất bại thì chỉ ngừng nhận traffic. Restart không sửa được DB đang chậm, chỉ làm tệ hơn. Tài liệu Kubernetes gợi ý đưa kiểm phụ thuộc vào readiness, liveness chỉ kiểm bản thân app.
- *Hỏi dồn:* "Mọi pod cùng not-ready vì DB chết thì sao?" → Service không còn endpoint nào, client nhận lỗi ngay. Cân nhắc cho readiness chỉ kiểm phụ thuộc thật sự bắt buộc, và có chế độ trả lỗi rõ ràng (503) thay vì mất hết endpoint 💭.

**Q2. Trace khác log thế nào? Cần cả hai không?**
Trace cho cấu trúc và thời gian của một request qua nhiều service; log cho chi tiết sự kiện tại một điểm. Gắn trace ID vào log để nối hai thứ; OTel SDK làm được tự động. Metric để cảnh báo, trace và log để điều tra.
- *Hỏi dồn:* "Trace mọi request có tốn không?" → Có; thường lấy mẫu (sampling). Bit cuối trong `traceparent` (trace-flags) mang cờ "sampled" để các service sau theo cùng quyết định.

**Q3. Frontend được lợi gì từ distributed tracing?**
Gửi `traceparent` từ trình duyệt hoặc ghi trace ID trả về trong header response vào báo cáo lỗi client: người hỗ trợ có trace ID là tìm được đúng request phía server. Cần cấu hình CORS cho header đó khi gọi khác origin 💭.

### Bẫy và đánh đổi

- Bẫy: liveness probe gọi DB hoặc service khác. Lỗi phụ thuộc biến thành restart hàng loạt.
- Bẫy: log chuỗi tự do không có trace ID, không có trường cố định; không lọc được khi có sự cố.
- Bẫy: log dữ liệu nhạy cảm (token, mật khẩu, số thẻ) vào hệ thống log dùng chung 💭.
- Bẫy: tự sinh header trace riêng thay vì W3C Trace Context; các công cụ không nối được trace qua ranh giới 💭.
- Đánh đổi sampling: giảm chi phí lưu trữ, nhưng request hiếm gặp lỗi có thể không được giữ; nhiều hệ thống ưu tiên giữ trace lỗi và trace chậm 💭.

### Đọc sâu

- [OpenTelemetry: Context propagation](https://opentelemetry.io/docs/concepts/context-propagation/)
- [W3C Trace Context](https://www.w3.org/TR/trace-context/)
- [Kubernetes: Liveness, Readiness, and Startup Probes](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/)

---

## 12. Lỗi giữa các service: timeout, retry, circuit breaker

### Cốt lõi

Khi BFF gọi 5 service, xác suất **ít nhất một** service chậm cao hơn nhiều so với từng service riêng lẻ. Không có timeout, một service chậm giữ request, giữ connection, giữ bộ nhớ, rồi cạn tài nguyên ở BFF: lỗi lan ngược lên. Ba công cụ, theo thứ tự dùng:

**1. Timeout cho mọi lời gọi ra ngoài.** AWS khuyên đặt timeout cho **mọi** lời gọi từ xa; cách chọn: chấp nhận một tỉ lệ timeout nhầm (ví dụ 0,1%), rồi lấy percentile độ trễ tương ứng của service phía dưới (p99.9) làm timeout; đặt quá thấp thì chính retry có thể gây sự cố ([AWS Builders' Library](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter)). Trong Node, `fetch(url, { signal: AbortSignal.timeout(ms) })`; tổng thời gian của request đến từ client nên là một **ngân sách** chia cho các lời gọi con 💭.

**2. Retry có kỷ luật.** Retry là "ích kỷ": nó bắt server tốn thêm tài nguyên cho request của bạn; ổn với lỗi hiếm và tạm thời, nhưng làm quá tải tệ hơn. Retry ở **mọi tầng** thì nhân tải: AWS lấy ví dụ 5 tầng, mỗi tầng thử 3 lần, tải lên DB tăng **243 lần** (3^5). Khuyến nghị: retry ở **một điểm** trong stack, backoff cấp số nhân có trần, jitter, giới hạn số lần, và giới hạn retry cục bộ bằng token bucket; chỉ retry thao tác idempotent ([AWS Builders' Library](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter)).

**3. Circuit breaker** (cầu dao). Bọc lời gọi ra ngoài, đếm lỗi; quá ngưỡng thì **open**: trả lỗi ngay mà không gọi, để service phía dưới thở và caller không phải chờ timeout. Sau một khoảng thời gian chuyển sang **half-open**: cho một lời gọi thử; thành công thì **closed** lại, thất bại thì quay về open. Caller phải có phương án khi cầu dao mở: xếp hàng làm sau, hoặc hiện dữ liệu hơi cũ ([Martin Fowler: CircuitBreaker](https://martinfowler.com/bliki/CircuitBreaker.html)).

Kèm theo là **fallback** và **suy giảm có kiểm soát**: trang chi tiết sản phẩm vẫn hiện được khi service gợi ý lỗi, chỉ ẩn khối gợi ý 💭.

### Sơ đồ

Circuit breaker:

```mermaid
stateDiagram-v2
  [*] --> Closed
  Closed --> Closed: gọi thành công, đặt lại bộ đếm
  Closed --> Open: số lỗi vượt ngưỡng
  Open --> Open: gọi tới, trả lỗi ngay không gọi xuống
  Open --> HalfOpen: hết thời gian chờ
  HalfOpen --> Closed: lời gọi thử thành công
  HalfOpen --> Open: lời gọi thử thất bại
```

Khuếch đại retry khi mọi tầng đều retry:

```mermaid
flowchart LR
  C["Client: 1 request, thử 3 lần"] --> B["BFF: mỗi lần thử 3 lần"]
  B --> S["Service: mỗi lần thử 3 lần"]
  S --> D["DB nhận tới 27 lần cho 1 thao tác"]
  N["Retry ở một tầng, các tầng khác fail nhanh"] -.-> B
```

### Tình huống thực chiến

Service khuyến mãi chậm (không lỗi, chỉ chậm), kéo theo trang thanh toán treo và BFF hết kết nối, dù khuyến mãi chỉ là phần phụ.

1. **Đo:** trace cho thấy span gọi service khuyến mãi kéo dài hàng chục giây; metric BFF: số request đồng thời tăng vọt, bộ nhớ tăng, p99 mọi endpoint tăng chứ không riêng checkout.
2. **Khoanh vùng:** lời gọi không có timeout; client HTTP retry 3 lần khi lỗi; frontend cũng retry. Mỗi request checkout giữ tài nguyên của BFF rất lâu.
3. **Sửa:**
   - Timeout theo p99.9 đo được của service khuyến mãi; ngân sách tổng cho endpoint checkout.
   - Chỉ retry ở BFF, một lần, có jitter, chỉ cho GET; frontend không tự retry thêm 💭.
   - Circuit breaker quanh service khuyến mãi; mở thì trả checkout **không có** khuyến mãi tự động, kèm thông báo nhẹ 💭.

```ts
// Minh họa: timeout + fallback cho phần không thiết yếu
async function getPromotions(cartId: string) {
  if (breaker.isOpen()) return { items: [], degraded: true };
  try {
    const res = await fetch(`${PROMO_URL}/carts/${cartId}/promotions`, { signal: AbortSignal.timeout(300) });
    if (!res.ok) throw new Error(`promo ${res.status}`);
    breaker.success();
    return { items: await res.json(), degraded: false };
  } catch (err) {
    breaker.failure();
    logger.warn({ err, cartId }, 'promotions degraded');
    return { items: [], degraded: true };
  }
}
```

4. **Kiểm lại:** giả lập độ trễ cho service khuyến mãi (fault injection): checkout vẫn trả trong ngân sách, cầu dao mở rồi tự đóng khi service hồi phục; metric `degraded` hiện rõ trên dashboard.

### Câu hỏi hay gặp

**Q1. Timeout đặt bao nhiêu là đúng?**
Theo số đo, không theo cảm tính: lấy percentile cao (AWS ví dụ p99.9) của độ trễ service phía dưới ứng với tỉ lệ timeout nhầm chấp nhận được. Và phải nằm trong ngân sách của request cha: timeout con lớn hơn timeout của caller là vô nghĩa 💭.
- *Hỏi dồn:* "Timeout rồi thì việc phía dưới có dừng không?" → Không tự dừng. Hủy fetch chỉ đóng kết nối phía caller; server phải nghe `'close'` mới dừng được (mục 8). Vì thế thao tác ghi bị timeout phải coi là "không biết đã xong chưa" và cần idempotency (mục 2).

**Q2. Vì sao không nên retry ở mọi tầng?**
Khuếch đại theo cấp số nhân: AWS tính 5 tầng × 3 lần thì DB chịu tải gấp 243 lần đúng lúc nó đang yếu. Retry ở một điểm, các tầng khác thất bại nhanh và truyền lỗi lên.

**Q3. Circuit breaker khác retry thế nào? Dùng cùng nhau được không?**
Retry cố gắng thêm cho **một** request; circuit breaker quan sát **nhiều** request và ngừng gọi khi service rõ ràng đang hỏng. Dùng cùng nhau: retry bên trong cầu dao, cầu dao mở thì không retry nữa 💭.
- *Hỏi dồn:* "Cầu dao mở thì trả gì cho người dùng?" → Fowler nêu các lựa chọn như xếp hàng làm sau hoặc hiện dữ liệu hơi cũ; với phần không thiết yếu thì ẩn khối đó.

### Bẫy và đánh đổi

- Bẫy: thư viện HTTP mặc định không có timeout, hoặc timeout rất dài; mặc định không phải là quyết định thiết kế 💭.
- Bẫy: retry thao tác ghi không idempotent khi timeout: có thể làm hai lần.
- Bẫy: một circuit breaker chung cho mọi endpoint của một service; một endpoint lỗi làm mở cầu dao cho cả các endpoint khỏe 💭.
- Đánh đổi timeout ngắn: bảo vệ caller, nhưng tăng tỉ lệ lỗi giả khi service phía dưới chỉ chậm nhất thời.
- Đánh đổi fallback: trải nghiệm không gãy, nhưng dữ liệu thiếu hoặc cũ có thể gây hiểu nhầm (giá không có khuyến mãi); phải hiển thị rõ và đo tần suất 💭.

### Đọc sâu

- [AWS Builders' Library: Timeouts, retries, and backoff with jitter](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter)
- [Martin Fowler: CircuitBreaker](https://martinfowler.com/bliki/CircuitBreaker.html)

---

## 13. Ôn nhanh 1 trang

| # | Câu then chốt | Trả lời một dòng |
|---|---|---|
| 1 | Method nào safe, idempotent theo RFC 9110? | Safe: GET, HEAD, OPTIONS, TRACE. Idempotent: thêm PUT, DELETE. POST không. |
| 2 | PATCH có idempotent không? | Mặc định không (RFC 5789); làm idempotent bằng `If-Match` hoặc patch kiểu "đặt giá trị". |
| 3 | Chặn lost update thế nào? | ETag + `If-Match`; điều kiện sai thì không thực hiện, trả 412. |
| 4 | 401 vs 403? | 401 thiếu credential, phải có `WWW-Authenticate`; 403 hiểu nhưng từ chối; muốn giấu thì 404. |
| 5 | 400 vs 422 vs 409? | 400 cú pháp hỏng; 422 cú pháp đúng nhưng không xử lý được nội dung; 409 xung đột trạng thái hiện tại. |
| 6 | 202 nghĩa là gì? | Đã nhận, có thể xử lý hoặc không; phải cho client cách theo dõi kết quả. |
| 7 | `Retry-After` nhận gì? | HTTP-date hoặc số giây; dùng với 429 và 503. |
| 8 | Idempotency key sinh khi nào? | Một lần cho mỗi ý định (lần thanh toán), dùng lại cho mọi retry; không sinh trong hàm retry. |
| 9 | Stripe giữ khóa bao lâu, lưu gì? | API v1: ít nhất 24 giờ; lưu status và body kể cả 500, sau khi endpoint bắt đầu chạy. |
| 10 | Hai request cùng khóa đồng thời? | Giữ chỗ khóa nguyên tử; request sau nhận lỗi để thử lại (draft IETF: 409). |
| 11 | Offset có vấn đề gì? | `OFFSET` lớn vẫn phải tính các dòng bị bỏ qua; dữ liệu đổi giữa hai trang gây trùng, sót. |
| 12 | Cursor đúng cách? | Khóa sắp xếp duy nhất `(created_at, id)`, row comparison, index cùng bộ cột, cursor opaque. |
| 13 | Thêm enum có phá client không? | GitHub coi là thay đổi bổ sung; client phải có nhánh mặc định cho giá trị lạ. |
| 14 | Định dạng lỗi chuẩn? | RFC 9457 `application/problem+json`: type, title, status, detail, instance. |
| 15 | N+1 trong GraphQL? | Resolver chạy từng phần tử; DataLoader gom `load` trong một frame thành một batch. |
| 16 | DataLoader tạo ở đâu? | Mỗi request; cache của nó không thay Redis. |
| 17 | APQ có phải bảo mật? | Không; chỉ thay chuỗi bằng hash SHA-256, dùng GET cho CDN. Bảo mật là trusted documents. |
| 18 | Bảo vệ GraphQL công khai? | Giới hạn độ sâu, alias, batch; complexity analysis; rate limit theo chi phí; phân trang. |
| 19 | GraphQL status code? | `application/json` lỗi field vẫn 200; luôn đọc `errors`; mutation không qua GET. |
| 20 | tRPC là gì, giá gì? | Kiểu end-to-end không schema, không codegen; cần TypeScript cả hai đầu, vẫn validate lúc chạy. |
| 21 | BFF và gateway? | Gateway: việc chung (auth, rate limit); BFF: định hình dữ liệu cho một client; giá: thêm hop, trùng code. |
| 22 | SQL hay NoSQL? | NoSQL thiết kế theo mẫu truy cập đã biết; SQL linh hoạt khi nghiệp vụ còn đổi. |
| 23 | Index `(a, b)` dùng cho `WHERE b`? | Kém hiệu quả; B-tree nhiều cột mạnh nhất khi ràng buộc cột dẫn đầu. |
| 24 | Isolation mặc định? | Postgres: Read Committed. MySQL InnoDB: Repeatable Read. |
| 25 | Bán quá số tồn kho? | Cập nhật có điều kiện nguyên tử, `FOR UPDATE`, hoặc Serializable + retry khi `40001`. |
| 26 | Thêm index production an toàn? | `CREATE INDEX CONCURRENTLY`: không khóa ghi, chậm hơn, không trong transaction, có thể để lại index invalid. |
| 27 | Cache-aside ghi theo thứ tự nào? | Ghi DB trước, xóa cache sau; pattern không đảm bảo nhất quán. |
| 28 | Cache stampede chặn sao? | Single-flight trong process, khóa `SET NX EX`, phục vụ bản cũ khi làm mới, TTL có jitter. |
| 29 | Redis đầy bộ nhớ? | Theo `maxmemory-policy`; `noeviction` báo lỗi khi ghi; `allkeys-lru` là mặc định tốt cho cache. |
| 30 | Node: việc CPU nặng làm gì? | Worker threads; không giúp nhiều cho I/O. Đo và sửa chặn event loop: js-runtime.md mục 2. |
| 31 | Backpressure là gì? | `write()` trả false thì dừng, chờ `'drain'`; dùng `pipeline()` để chuyển lỗi và hủy chuỗi. |
| 32 | SSE cần nhớ gì? | `text/event-stream`, tự kết nối lại với `Last-Event-ID`; HTTP/1.1 giới hạn 6 kết nối mỗi domain. |
| 33 | Tắt êm trên Kubernetes? | SIGTERM, grace mặc định 30 giây rồi SIGKILL; gỡ endpoint diễn ra đồng thời; ngừng nhận mới, chờ xong. |
| 34 | At-least-once nghĩa là gì cho consumer? | Message có thể tới nhiều lần; consumer phải idempotent (lưu ID đã xử lý). |
| 35 | Outbox giải quyết gì? | Dual write: ghi message cùng transaction với dữ liệu; relay có thể gửi trùng. |
| 36 | Backoff và jitter để làm gì? | Giãn retry theo cấp số nhân có trần; jitter rải retry để client không dồn cùng nhịp. |
| 37 | BOLA là gì? | API1:2023: không kiểm quyền trên từng object theo ID; đưa điều kiện sở hữu vào truy vấn. |
| 38 | Rate limit nhiều instance? | Bộ đếm dùng chung (Redis, gateway); trả 429 kèm `Retry-After`. |
| 39 | `traceparent` gồm gì? | version-traceid(32 hex)-parentid(16 hex)-flags; mặc định propagator của OTel. |
| 40 | Liveness vs readiness? | Liveness lỗi thì restart; readiness lỗi thì gỡ khỏi traffic; kiểm phụ thuộc ở readiness. |
| 41 | Retry ở mọi tầng sao lại hại? | Nhân tải: 5 tầng × 3 lần = 243 lần; retry ở một điểm. |
| 42 | Circuit breaker có mấy trạng thái? | Closed, open (fail ngay), half-open (một lời gọi thử). |

---

## 14. Thuật ngữ Anh–Việt

| Thuật ngữ | Nghĩa tiếng Việt |
|---|---|
| Resource | Tài nguyên: thứ nghiệp vụ có URL riêng |
| Safe method | Method an toàn: chỉ đọc, không đổi trạng thái server |
| Idempotent / idempotency | Lũy đẳng: làm một hay nhiều lần cho cùng trạng thái |
| Idempotency key | Khóa lũy đẳng: client gửi để server nhận ra request lặp |
| Conditional request | Request có điều kiện (`If-Match`, `If-None-Match`) |
| ETag | Định danh phiên bản của representation |
| Lost update | Mất cập nhật: người ghi sau đè thay đổi của người trước |
| Optimistic concurrency | Kiểm soát đồng thời lạc quan: không khóa, kiểm phiên bản lúc ghi |
| Problem details | Định dạng lỗi chuẩn RFC 9457 |
| Offset / cursor (keyset) pagination | Phân trang theo vị trí / theo khóa của phần tử cuối |
| Opaque cursor | Cursor mờ: client không được hiểu cấu trúc |
| Breaking change / additive change | Thay đổi phá vỡ / thay đổi bổ sung |
| Resolver | Hàm lấy dữ liệu cho một trường GraphQL |
| N+1 query | 1 truy vấn lấy danh sách + N truy vấn cho từng phần tử |
| DataLoader | Tiện ích gom và cache lời gọi tải dữ liệu trong một request |
| Persisted query / APQ | Query lưu sẵn ở server, gửi bằng ID hoặc hash |
| Trusted documents / safelisting | Danh sách operation được phép thực thi |
| Query complexity analysis | Phân tích độ phức tạp, chi phí của query |
| RPC | Gọi hàm từ xa |
| BFF (Backend for Frontend) | Backend riêng cho một loại giao diện |
| API gateway | Cổng vào chung: xác thực, rate limit, routing |
| Index (B-tree) | Chỉ mục giúp tìm dòng không quét cả bảng |
| Transaction / isolation level | Giao dịch / mức cô lập giữa các giao dịch đồng thời |
| Serialization failure | Lỗi tuần tự hóa, phải chạy lại cả transaction |
| Normalization / denormalization | Chuẩn hóa / phi chuẩn hóa dữ liệu |
| Cache-aside | Ứng dụng tự đọc DB khi miss và tự xóa cache khi ghi |
| Write-through | Ghi đồng thời vào cache và kho dữ liệu |
| TTL (time to live) | Thời gian sống của mục cache |
| Eviction policy | Chính sách đẩy khóa ra khi đầy bộ nhớ |
| Cache stampede / thundering herd | Nhiều request cùng miss và cùng nạp lại một khóa |
| Single-flight / request coalescing | Gộp các request trùng thành một lần thực thi |
| Stale-while-revalidate | Phục vụ bản cũ trong lúc làm mới ở nền |
| Backpressure | Áp lực ngược: đích chậm báo nguồn dừng lại |
| highWaterMark | Ngưỡng buffer của stream |
| Server-Sent Events (SSE) | Server đẩy sự kiện một chiều qua HTTP |
| Graceful shutdown | Tắt êm: xử lý xong việc dở rồi mới thoát |
| Background job / worker | Việc chạy nền / tiến trình xử lý việc nền |
| At-least-once / at-most-once | Giao ít nhất một lần / nhiều nhất một lần |
| Idempotent consumer | Consumer xử lý message lặp mà không gây tác dụng phụ lặp |
| Dead-letter queue (DLQ) | Hàng đợi chứa message xử lý thất bại hết lượt |
| Visibility timeout | Thời gian message tạm ẩn sau khi được nhận (SQS) |
| Exponential backoff / jitter | Lùi thời gian chờ theo cấp số nhân / thêm ngẫu nhiên |
| Transactional outbox | Bảng outbox ghi cùng transaction để publish sự kiện tin cậy |
| Dual write | Ghi vào hai hệ thống không có transaction chung |
| Rate limiting / quota | Giới hạn tần suất / hạn mức |
| Token bucket | Xô token: cho burst tới sức chứa, trung bình theo tốc độ đổ |
| BOLA | Lỗi phân quyền ở mức object |
| Observability | Khả năng quan sát hệ thống từ dữ liệu nó phát ra |
| Trace / span | Đường đi của request / một đoạn việc trong trace |
| Context propagation | Mang ngữ cảnh trace qua ranh giới service |
| Sampling | Lấy mẫu trace |
| Liveness / readiness / startup probe | Probe sống / sẵn sàng nhận traffic / đã khởi động |
| Cascading failure | Lỗi dây chuyền |
| Circuit breaker | Cầu dao: ngừng gọi service đang hỏng |
| Fallback / graceful degradation | Phương án dự phòng / suy giảm có kiểm soát |
| Retry amplification | Khuếch đại tải do retry ở nhiều tầng |
