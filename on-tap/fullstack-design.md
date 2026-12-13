# Ôn phỏng vấn Senior Frontend: System design full-stack

**Cách dùng trang này.** Trang này dành cho buổi system design toàn hệ thống: đề cho cả client, API, dịch vụ và dữ liệu, và người phỏng vấn muốn thấy một senior frontend theo được tới tầng dữ liệu, biết điểm nghẽn nằm đâu và nói được đánh đổi. Mục 1 là **khung trả lời** dùng cho mọi đề, mục 2–11 là các khái niệm nền, mục 12–17 là sáu bài thiết kế mẫu. Lần đầu đọc tuần tự, mỗi buổi 3–4 mục. Trước giờ phỏng vấn, đọc lại mục 1 và bảng "Ôn nhanh 1 trang" ở cuối.

Dấu 💭 đánh dấu **lời khuyên kiến trúc suy từ kinh nghiệm, chưa có nguồn trực tiếp**: coi là gợi ý để bàn, không phải chân lý. Hành vi kỹ thuật cụ thể (định nghĩa CAP, presigned URL của S3, mức cô lập mặc định của PostgreSQL, ngữ nghĩa giao nhận của Redis Pub/Sub…) đều có link nguồn chính thức tại chỗ hoặc ở mục "Đọc sâu". **Mọi con số trong phần ước lượng là giả định để luyện cách tính**, không phải số liệu của công ty nào. Code và SQL trong trang là minh họa rút gọn, chưa chạy nguyên văn.

Trang này không lặp lại chi tiết đã có ở trang khác mà dẫn chéo: kiến trúc phía client (state, cache phía client, infinite scroll, kết nối lại WebSocket ở trình duyệt) ở [fe-system-design.md](fe-system-design.md), thiết kế API, xác thực và chi tiết dịch vụ ở [backend.md](backend.md), cache HTTP và CDN từ góc trình duyệt ở [hieu-nang.md](hieu-nang.md#8-http-caching-cdn-và-bfcache). Ở đây tập trung vào **bức tranh từ client tới data**.

## Mục lục

0. [Bức tranh tổng: một request đi từ client tới data](#0-bức-tranh-tổng-một-request-đi-từ-client-tới-data)
1. [Khung trả lời](#1-khung-trả-lời)
2. [Scaling ngang và dọc, load balancer, stateless service](#2-scaling-ngang-và-dọc-load-balancer-stateless-service)
3. [Cache nhiều tầng: CDN, ứng dụng, DB](#3-cache-nhiều-tầng-cdn-ứng-dụng-db)
4. [CAP, PACELC và consistency model](#4-cap-pacelc-và-consistency-model)
5. [Replication, sharding và partitioning](#5-replication-sharding-và-partitioning)
6. [Message queue, event-driven và CQRS](#6-message-queue-event-driven-và-cqrs)
7. [Realtime ở quy mô lớn: fan-out và WebSocket gateway](#7-realtime-ở-quy-mô-lớn-fan-out-và-websocket-gateway)
8. [Rate limiting phân tán](#8-rate-limiting-phân-tán)
9. [File và media: object storage, presigned URL, xử lý ảnh](#9-file-và-media-object-storage-presigned-url-xử-lý-ảnh)
10. [Multi-region và độ trễ](#10-multi-region-và-độ-trễ)
11. [Observability và SLO, SLI, error budget](#11-observability-và-slo-sli-error-budget)
12. [Bài mẫu: URL shortener](#12-bài-mẫu-url-shortener)
13. [Bài mẫu: news feed](#13-bài-mẫu-news-feed)
14. [Bài mẫu: chat](#14-bài-mẫu-chat)
15. [Bài mẫu: upload và xử lý ảnh, video](#15-bài-mẫu-upload-và-xử-lý-ảnh-video)
16. [Bài mẫu: notification system](#16-bài-mẫu-notification-system)
17. [Bài mẫu: đặt chỗ chống bán trùng](#17-bài-mẫu-đặt-chỗ-chống-bán-trùng)
18. [Ôn nhanh 1 trang](#18-ôn-nhanh-1-trang)
19. [Thuật ngữ Anh–Việt](#19-thuật-ngữ-anhviệt)

---

## 0. Bức tranh tổng: một request đi từ client tới data

Hầu hết đề system design toàn hệ thống quy về cùng một bộ khung: client (web, mobile) gọi qua **DNS** và **CDN**, vào **load balancer** (bộ cân bằng tải), tới **API gateway** hoặc **BFF** (Backend for Frontend), rồi tới các **service stateless** (không giữ trạng thái phiên trong bộ nhớ). Service đọc từ **cache** trước, trượt cache thì đọc **database**. Việc chậm hoặc không cần trả lời ngay (gửi email, chuyển mã video, đẩy thông báo) đi qua **message queue** để **worker** xử lý bất đồng bộ. File lớn không đi qua service mà đi thẳng giữa client và **object storage** bằng URL có chữ ký. Kênh realtime đi qua một lớp **WebSocket gateway** riêng.

Mỗi tầng trong sơ đồ dưới tồn tại vì một lý do có thể nói ra được: CDN để gần người dùng và đỡ tải cho origin, load balancer để thêm bớt máy mà client không biết, service stateless để scale ngang, cache để giảm độ trễ và tải đọc lên DB, queue để tách thứ nhanh khỏi thứ chậm và hấp thụ đỉnh tải, object storage để không đẩy byte qua tầng ứng dụng. Trong buổi phỏng vấn, đừng vẽ hết các hộp này ngay từ đầu: vẽ phần tối thiểu chạy đúng, rồi thêm từng hộp khi ước lượng tải cho thấy cần nó 💭.

```mermaid
flowchart LR
  C["Client web, mobile"] --> DNS["DNS"]
  C --> CDN["CDN: tĩnh, media, response cache được"]
  CDN --> LB["Load balancer"]
  C -. "WebSocket" .-> WSG["WebSocket gateway"]
  LB --> GW["API gateway hoặc BFF: xác thực, rate limit"]
  GW --> S1["Service A stateless"]
  GW --> S2["Service B stateless"]
  S1 --> CACHE["Cache phân tán, ví dụ Redis"]
  S1 --> DB[("DB chính")]
  DB --> RR[("Bản sao đọc")]
  S2 --> Q["Message queue hoặc log"]
  Q --> W["Worker"]
  W --> DB
  W --> OBJ[("Object storage")]
  C -. "upload, tải file qua presigned URL" .-> OBJ
  OBJ --> CDN
  W --> WSG
  S1 --> OBS["Log, metric, trace"]
```

**Ba câu then chốt để nói trong phỏng vấn:**
- **Ước lượng quyết định kiến trúc.** 40 request/giây và 40.000 request/giây là hai bài khác nhau. Tính trước, vẽ sau 💭.
- **Mọi tầng thêm vào là một chỗ dữ liệu có thể lệch.** Cache, bản sao đọc, queue, region thứ hai đều kéo theo câu hỏi "người dùng có thấy dữ liệu cũ không, và có chấp nhận được không".
- **Frontend là một phần của hệ thống, không phải người ngoài.** Retry của client, idempotency key, optimistic update, cách client kết nối lại WebSocket đều ảnh hưởng trực tiếp tới tải và tính đúng ở backend.

Đọc sâu: [Google SRE Book, Service Level Objectives](https://sre.google/sre-book/service-level-objectives/) · [Azure Architecture Center, Cache-Aside](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside)

---

## 1. Khung trả lời

### Cốt lõi

Một buổi system design 45–60 phút không chấm đáp án đúng mà chấm **quá trình**: bạn có hỏi đúng câu, có tính tải trước khi chọn công nghệ, có biết điểm nghẽn ở đâu và có nói được cái giá của mỗi lựa chọn không. Khung dưới đây có bảy bước. Phân bổ thời gian chỉ là gợi ý 💭.

| Bước | Làm gì | Thời gian gợi ý 💭 |
|---|---|---|
| 1. Yêu cầu | Chức năng (làm gì) và phi chức năng (nhanh, sẵn sàng, nhất quán tới đâu). Chốt phạm vi | 5–7 phút |
| 2. Ước lượng | QPS, dung lượng, băng thông, tỉ lệ đọc/ghi | 3–5 phút |
| 3. API | Vài endpoint chính, kiểu phân trang, idempotency | 3–5 phút |
| 4. Data model | Thực thể, khóa, chỉ mục, cách truy vấn chính | 5 phút |
| 5. Kiến trúc tổng quan | Sơ đồ hộp chạy đúng cho luồng chính | 8–10 phút |
| 6. Đào sâu điểm nghẽn | 1–2 chỗ khó nhất: hot key, fan-out, tranh chấp ghi | 10–15 phút |
| 7. Đánh đổi | Đã chọn gì, bỏ gì, khi nào phải đổi | Rải suốt buổi, chốt 3 phút cuối |

**1. Yêu cầu chức năng và phi chức năng.** Chức năng là động từ: "rút gọn URL", "xem feed", "gửi tin nhắn". Chọn 2–3 luồng chính và nói rõ cái gì *không* làm. Phi chức năng là tính từ có số: độ trễ (ví dụ p99 đọc dưới 200 ms), độ sẵn sàng (99,9% hay 99,99%), độ nhất quán (đọc thấy ngay dữ liệu mình vừa ghi, hay chấp nhận trễ vài giây), độ bền (mất tin nhắn có chấp nhận được không), quy mô (số người dùng, vùng địa lý). Đây là chỗ senior khác junior: câu hỏi phi chức năng quyết định kiến trúc nhiều hơn câu hỏi chức năng 💭.

**2. Ước lượng tải (back-of-the-envelope).** Mục đích là ra **bậc độ lớn** để biết cần một máy hay một trăm máy, cần shard hay không, chứ không phải ra số chính xác. Các mẹo tính:
- Một ngày có 86.400 giây, làm tròn **10⁵ giây** cho dễ nhân chia.
- **QPS trung bình** = số thao tác mỗi ngày ÷ 86.400. **QPS đỉnh** = trung bình × hệ số đỉnh, hệ số này phải *giả định và nói ra* (ví dụ 2–3 lần).
- **Dung lượng** = số bản ghi mỗi ngày × kích thước mỗi bản ghi × số ngày lưu, nhân thêm số bản sao nếu có replication.
- **Băng thông** = QPS × kích thước response.
- Tách **đọc và ghi**: tỉ lệ đọc/ghi quyết định nên đầu tư vào cache và bản sao đọc hay vào khả năng ghi.

Ví dụ hoàn chỉnh. **Tất cả đầu vào đều là giả định:**
- 10 triệu người dùng hoạt động mỗi ngày (DAU), mỗi người 20 lần đọc và 2 lần ghi mỗi ngày.
- Đọc: 10⁷ × 20 = 2×10⁸ lần/ngày ÷ 86.400 ≈ **2.300 QPS** trung bình. Giả định hệ số đỉnh 3 thì khoảng **7.000 QPS** lúc đỉnh.
- Ghi: 10⁷ × 2 = 2×10⁷ lần/ngày ÷ 86.400 ≈ **230 QPS**.
- Mỗi bản ghi giả định 1 KB: 2×10⁷ × 1 KB = 20 GB/ngày, khoảng **7,3 TB/năm**, chưa tính bản sao và chỉ mục.
- Mỗi response đọc giả định 10 KB: 2.300 × 10 KB ≈ **23 MB/s** trung bình đi ra.

Kết luận rút ra từ số: ghi 230 QPS thì một DB quan hệ có cấu hình hợp lý thường chịu được, chưa cần shard vì ghi. Đọc gấp 10 lần ghi nên cache và bản sao đọc đáng tiền. 7 TB/năm thì vài năm nữa sẽ cần tính tới partition hoặc lưu trữ lạnh 💭. Câu "một DB chịu được" là phán đoán kinh nghiệm, phải nói kèm điều kiện (truy vấn theo khóa có chỉ mục, không join nặng) và đề nghị đo bằng benchmark thật nếu là hệ thống thật.

**3. API.** Viết 3–5 endpoint cho luồng chính, mỗi cái có method, path, input, output. Những điểm nên nói: phân trang bằng **cursor** thay vì offset cho danh sách lớn hay thay đổi, **idempotency key** cho thao tác ghi có thể bị retry (đặt hàng, thanh toán), và giao thức realtime nếu có. Chi tiết thiết kế REST, GraphQL, BFF xem [fe-system-design.md mục 9](fe-system-design.md#9-api-layer-và-caching-rest-graphql-bff) và [backend.md](backend.md).

**4. Data model.** Liệt kê thực thể và quan hệ, **chọn khóa theo truy vấn chính** chứ không theo sơ đồ ER đẹp. Câu hỏi then chốt: truy vấn nóng nhất là gì, nó đi theo khóa nào, có cần chỉ mục phụ không, và nếu sau này shard thì shard theo khóa nào.

**5. Kiến trúc tổng quan.** Vẽ đúng luồng chính trước (client → LB → service → DB), rồi thêm hộp khi có lý do từ bước 1–2. Đi lại luồng chính bằng lời một lần để kiểm sơ đồ chạy được.

**6. Đào sâu điểm nghẽn.** Chọn 1–2 chỗ khó nhất *của đề này* và đào: hot key (một khóa bị đọc hay ghi quá nhiều), fan-out (một sự kiện phải tới hàng triệu người), tranh chấp ghi (nhiều người tranh một chỗ ngồi), dữ liệu lớn (video), độ trễ xuyên vùng. Thường người phỏng vấn sẽ lái bạn vào đây. Hãy chủ động trước.

**7. Đánh đổi.** Mỗi lựa chọn nói theo mẫu: *chọn X vì yêu cầu Y, cái giá là Z, nếu yêu cầu đổi thành W thì chuyển sang V*. Ví dụ: "Chọn fan-out khi ghi vì đọc feed chiếm đa số và cần nhanh. Cái giá là ghi khuếch đại với tài khoản nhiều người theo dõi, nên tài khoản lớn chuyển sang fan-out khi đọc."

### Sơ đồ

```mermaid
flowchart TD
  R["1. Yêu cầu: chức năng, phi chức năng, phạm vi"] --> E["2. Ước lượng: QPS, dung lượng, băng thông, đọc trên ghi"]
  E --> A["3. API: endpoint chính, phân trang, idempotency"]
  A --> D["4. Data model: khóa theo truy vấn nóng"]
  D --> H["5. Kiến trúc tổng quan: luồng chính chạy đúng"]
  H --> B["6. Đào sâu điểm nghẽn"]
  B --> T["7. Đánh đổi và khi nào đổi thiết kế"]
  E -. "số cho thấy cần cache, shard, queue" .-> H
  B -. "phát hiện yêu cầu thiếu" .-> R
```

### Tình huống thực chiến

**Đề "thiết kế hệ thống bình luận cho trang tin", bạn vẽ ngay Kafka, Cassandra và 5 microservice. Người phỏng vấn hỏi: "Vì sao cần những thứ này?"**

- **Đo.** Quay lại bước 2 và tính thành tiếng. Giả định 1 triệu DAU, 5% viết bình luận mỗi ngày, mỗi người 2 bình luận: 10⁵ bình luận/ngày ≈ **1,2 ghi/giây**. Đọc giả định 20 lần/người/ngày: 2×10⁷/86.400 ≈ **230 đọc/giây**.
- **Khoanh vùng.** Với 1,2 ghi/giây, Kafka và Cassandra không giải quyết điểm nghẽn nào cả. Điểm khó thật nằm ở chỗ khác: một bài báo nóng có thể nhận phần lớn lượt đọc trong vài giờ (hot key), và bình luận cần kiểm duyệt.
- **Sửa.** Thu thiết kế lại: một service, một DB quan hệ với chỉ mục `(article_id, created_at)`, phân trang cursor, CDN hoặc cache ngắn hạn cho trang bình luận đầu của bài nóng, một queue nhỏ cho kiểm duyệt bất đồng bộ.
- **Kiểm lại.** Nói rõ ngưỡng đổi thiết kế: khi nào ghi vượt khả năng một DB (đo bằng benchmark), khi nào cần bình luận realtime (thêm kênh đẩy). Người phỏng vấn chấm câu "tôi sẽ thêm X khi số đo cho thấy Y" cao hơn sơ đồ nhiều hộp 💭.

### Câu hỏi hay gặp

**H1. Ước lượng sai thì sao, có bị trừ điểm không?**
Mục đích là bậc độ lớn và cách suy luận. Nói rõ giả định, làm tròn mạnh tay (10⁵ giây mỗi ngày), và rút ra kết luận kiến trúc từ số. Sai một hệ số 2 hiếm khi đổi thiết kế, sai một bậc 10 thì có.
- *Hỏi dồn:* "Hệ số đỉnh lấy ở đâu?" → Từ số đo của hệ thống hiện có nếu có. Không có thì giả định và nói ra, rồi thiết kế để autoscale được thay vì đoán đúng.

**H2. Yêu cầu phi chức năng nào nên hỏi đầu tiên?**
Thường là nhất quán và độ bền, vì chúng đổi kiến trúc nhiều nhất: "đọc ngay thấy ghi của mình" và "không được mất tin" kéo theo replication đồng bộ, outbox, ack. Độ trễ và quy mô hỏi ngay sau 💭.
- *Hỏi dồn:* "Người phỏng vấn nói 'cứ giả định gì cũng được'?" → Tự chọn một bộ số hợp lý, viết lên bảng, và thiết kế theo đó.

**H3. Frontend senior nên nói gì ở phần này mà backend thường bỏ qua?**
Hành vi client tác động lên server: retry và backoff, idempotency key sinh ở client, optimistic update và cách hoàn tác, kết nối lại WebSocket hàng loạt sau sự cố (thundering herd), payload theo màn hình (BFF), cache ở trình duyệt và CDN.
- *Hỏi dồn:* "Retry của client gây hại thế nào?" → Retry ở nhiều tầng nhân tải lên. Bài của AWS Builders' Library ví dụ ba lần retry ở mỗi tầng trong một stack nhiều tầng có thể làm DB đang lỗi nhận tải gấp 243 lần. Retry ở một tầng, có backoff mũ và jitter, chỉ retry thao tác idempotent.

### Bẫy và đánh đổi

- **Vẽ trước, tính sau**: sơ đồ đầy hộp không có lý do là dấu hiệu thuộc lòng 💭.
- **Bỏ qua yêu cầu phi chức năng**: thiết kế "chạy được" nhưng không trả lời được "mất bao nhiêu dữ liệu khi DB chính chết".
- **Đào sâu chỗ dễ**: giải thích load balancer 10 phút trong khi điểm khó của đề là chống bán trùng.
- **Tối ưu sớm**: shard ngay từ ngày đầu với 230 ghi/giây là thêm độ phức tạp vận hành mà chưa cần 💭.
- **Không nói ngưỡng đổi thiết kế**: mỗi lựa chọn nên kèm "khi nào nó không còn đúng".

### Đọc sâu

- [Google SRE Book, Service Level Objectives](https://sre.google/sre-book/service-level-objectives/)
- [AWS Builders' Library, Timeouts, retries, and backoff with jitter](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter)

---

## 2. Scaling ngang và dọc, load balancer, stateless service

### Cốt lõi

**Scale dọc** (vertical scaling) là thay máy mạnh hơn: nhiều CPU, RAM, ổ nhanh hơn. Đơn giản, không đổi code, nhưng có trần phần cứng, giá tăng nhanh ở cấu hình cao, và vẫn là một điểm lỗi duy nhất. **Scale ngang** (horizontal scaling) là thêm máy chạy song song. Không có trần rõ ràng và chịu được một máy chết, nhưng đòi hỏi hai điều: có thứ phân phối request (load balancer), và mỗi máy **không giữ trạng thái riêng** mà request sau cần.

**Stateless service** nghĩa là mọi trạng thái cần giữ qua nhiều request (phiên đăng nhập, giỏ hàng, tiến độ upload) nằm ở chỗ dùng chung: DB, cache phân tán, hoặc token do client mang theo. Khi đó request nào tới máy nào cũng được, máy chết thì LB chuyển sang máy khác, autoscale thêm bớt máy thoải mái. Ngược lại là **sticky session** (LB gắn một client với một máy): chạy được, nhưng phân phối tải lệch, máy chết thì mất phiên, và deploy phải xả kết nối chậm hơn 💭. Azure Architecture Center cũng khuyên tránh phụ thuộc vào client-server affinity khi cache session state trong web farm.

**Load balancer** phân phối request và loại máy không khỏe ra khỏi vòng qua **health check**. Hai tầng hay gặp: **L4** (theo TCP/UDP, không đọc nội dung, nhanh) và **L7** (đọc HTTP, định tuyến theo path, header, cookie, kết thúc TLS). Thuật toán phổ biến: round robin, least connections, hash theo khóa (để cùng khóa về cùng máy). Bản thân LB cũng phải dự phòng, thường là cặp active-passive hoặc dịch vụ LB được quản lý.

Với frontend senior, hai hệ quả cần nói được: **WebSocket là kết nối có trạng thái** nên không stateless được hoàn toàn (xem mục 7), và **deploy kiểu rolling** có lúc hai phiên bản service chạy song song, nên API phải tương thích ngược trong khoảng đó 💭.

### Sơ đồ

```mermaid
flowchart TD
  C["Client"] --> LB["Load balancer L7: TLS, định tuyến theo path"]
  LB -->|"health check đạt"| A1["Instance 1"]
  LB -->|"health check đạt"| A2["Instance 2"]
  LB -.->|"health check trượt, bị loại"| A3["Instance 3 lỗi"]
  A1 --> SS["Session store hoặc token phía client"]
  A2 --> SS
  A1 --> DB[("DB")]
  A2 --> DB
  AS["Autoscaler theo CPU, độ trễ, độ dài hàng đợi"] -. "thêm bớt instance" .-> LB
```

### Tình huống thực chiến

**Sau khi tăng từ 2 lên 6 instance, người dùng thỉnh thoảng bị đăng xuất giữa chừng và giỏ hàng trống.**

- **Đo.** Gắn request id và instance id vào log mỗi request. Lọc theo một phiên bị lỗi: thấy request trước tới instance 2, request sau tới instance 5 thì phiên mất.
- **Khoanh vùng.** Phiên đang lưu trong bộ nhớ process (session store mặc định in-memory của framework). Trước đây có thể LB đang bật sticky session hoặc ít instance nên hiếm gặp. Thêm máy, hoặc một instance bị thay khi autoscale, là lộ ra.
- **Sửa.** Đưa session ra store dùng chung (Redis) hoặc chuyển sang token tự chứa (cookie có chữ ký) cho phần dữ liệu nhỏ. Giỏ hàng lưu vào DB theo user id hoặc cart id. Tắt sticky session.
- **Kiểm lại.** Test tải với LB round robin, chủ động giết một instance giữa chừng: không ai bị đăng xuất. Theo dõi tỉ lệ 401 theo instance sau deploy.

### Câu hỏi hay gặp

**H1. Khi nào scale dọc là lựa chọn đúng?**
Khi tải còn nằm trong khả năng một máy và độ phức tạp của phân tán chưa đáng: DB quan hệ giai đoạn đầu thường scale dọc trước rồi mới thêm bản sao đọc, rồi mới shard 💭. Cái giá: trần phần cứng và thời gian chết khi nâng cấp nếu không có dự phòng.
- *Hỏi dồn:* "Thế tầng service?" → Service stateless thì scale ngang gần như luôn rẻ hơn và an toàn hơn, nên làm từ đầu.

**H2. JWT có làm service "stateless" hoàn toàn không?**
Service không cần tra session store cho mỗi request, nhưng thu hồi token trước hạn lại cần trạng thái (danh sách chặn hoặc token ngắn hạn kèm refresh token). Chi tiết xác thực xem [backend.md](backend.md).
- *Hỏi dồn:* "Token hết hạn ngắn có hại cho frontend không?" → Client phải làm mới token êm, tránh nhiều tab cùng làm mới (xem Web Locks ở [trinh-duyet.md](trinh-duyet.md#8-giao-tiếp-giữa-các-tab-broadcastchannel-storage-event-web-locks)).

**H3. Health check nên kiểm gì?**
Hai loại: liveness (process còn sống) và readiness (sẵn sàng nhận request: đã nạp xong cấu hình, kết nối được phụ thuộc thiết yếu). Readiness kiểm quá sâu thì một phụ thuộc chậm làm tất cả instance bị loại cùng lúc 💭.
- *Hỏi dồn:* "Vậy có nên kiểm DB trong readiness?" → Cân nhắc. Nếu DB chết thì loại instance cũng không giúp gì, có khi trả lỗi nhanh tốt hơn là không có instance nào nhận request 💭.

### Bẫy và đánh đổi

- **State ẩn trong process**: cache in-memory, file tạm trên đĩa local, bộ đếm rate limit trong RAM. Mỗi cái chạy đúng ở 1 instance và sai ở N instance.
- **Sticky session để chữa cháy** thay vì sửa state: tải lệch, mất phiên khi máy chết 💭.
- **Autoscale theo CPU** cho service chờ I/O: CPU thấp mà độ trễ cao. Scale theo độ trễ hoặc độ dài hàng đợi hợp hơn 💭.
- **LB là điểm lỗi duy nhất** nếu không có dự phòng.
- **Kết nối DB nhân theo số instance**: 50 instance × pool 20 = 1.000 kết nối vào một DB. Cần connection pooler hoặc giới hạn pool 💭.

### Đọc sâu

- [Azure Architecture Center, Cache-Aside, mục khi nào không dùng](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside)
- [AWS Builders' Library, Timeouts, retries, and backoff with jitter](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter)

---

## 3. Cache nhiều tầng: CDN, ứng dụng, DB

### Cốt lõi

Một request đọc có thể được trả lời ở nhiều tầng, càng gần người dùng càng nhanh và càng đỡ tải cho phía sau: **cache trình duyệt** → **CDN** (máy chủ ở gần người dùng) → **cache ứng dụng** (Redis, Memcached, hoặc in-memory trong process) → **cache của DB** (buffer pool, materialized view) → đĩa. Cái giá chung của mọi tầng là **dữ liệu có thể cũ**, và càng nhiều tầng thì càng nhiều chỗ phải vô hiệu hóa.

**CDN và cache HTTP** điều khiển bằng header. `s-maxage` chỉ áp cho **shared cache** (CDN, proxy) và đè lên `max-age` cho các cache đó. `private` cấm shared cache lưu vì response dành cho một người dùng (RFC 9111). `stale-while-revalidate` cho phép cache trả response đã cũ trong một khoảng giây nhất định trong lúc làm mới nền, `stale-if-error` cho phép dùng bản cũ khi origin lỗi (RFC 5861). Phía trình duyệt xem [hieu-nang.md mục 8](hieu-nang.md#8-http-caching-cdn-và-bfcache).

**Cache ứng dụng** hay dùng mẫu **cache-aside**: đọc cache trước, trượt thì đọc DB rồi ghi vào cache. Khi cập nhật thì **ghi DB trước rồi xóa khóa trong cache**. Azure Architecture Center giải thích vì sao thứ tự quan trọng: xóa cache trước thì có một khe thời gian một request khác đọc DB *cũ* và ghi lại vào cache, làm cache giữ dữ liệu cũ. Cache-aside không bảo đảm nhất quán: giữa lúc ghi và lần đọc kế tiếp, người đọc có thể thấy dữ liệu cũ trong chốc lát. Cần đọc ngay sau ghi thì cân nhắc **write-through** (ghi DB và cache cùng lúc). Các kiểu khác: **write-behind** (ghi cache rồi ghi DB sau, nhanh nhưng có thể mất dữ liệu).

Ba sự cố kinh điển của cache 💭:
- **Cache stampede** (thundering herd): một khóa nóng hết hạn, hàng nghìn request cùng trượt và cùng đập vào DB. Chống bằng gom request (chỉ một request đi lấy, số còn lại chờ kết quả đó), làm mới trước khi hết hạn, hoặc thêm jitter vào TTL.
- **Hot key**: một khóa nhận quá nhiều lượt đọc, dồn lên một node cache. Chống bằng cache cục bộ ngắn hạn trong process, hoặc nhân bản khóa ra nhiều bản.
- **Cache penetration**: truy vấn khóa không tồn tại, lần nào cũng trượt xuống DB. Chống bằng cache cả kết quả rỗng với TTL ngắn, hoặc Bloom filter.

### Sơ đồ

```mermaid
flowchart LR
  U["Người dùng"] --> B["Cache trình duyệt: Cache-Control max-age"]
  B -->|"trượt"| CDN["CDN: s-maxage, stale-while-revalidate"]
  CDN -->|"trượt"| APP["Service"]
  APP --> L1["Cache cục bộ trong process, TTL rất ngắn"]
  L1 -->|"trượt"| RC["Cache phân tán"]
  RC -->|"trượt"| DB[("DB: buffer pool, chỉ mục")]
```

```mermaid
sequenceDiagram
  participant W as Service ghi
  participant DB as Database
  participant C as Cache
  participant R as Service đọc
  W->>DB: UPDATE giá sản phẩm
  DB-->>W: OK
  W->>C: DEL product:42
  R->>C: GET product:42
  C-->>R: trượt
  R->>DB: SELECT product 42
  DB-->>R: giá mới
  R->>C: SET product:42 kèm TTL
```

### Tình huống thực chiến

**Đổi giá sản phẩm xong, một số người dùng vẫn thấy giá cũ hàng chục phút.**

- **Đo.** Gọi thẳng từng tầng: origin (bỏ qua CDN) trả giá mới chưa? Redis `GET product:42` trả gì, TTL còn bao nhiêu? Header `Age` và `Cache-Control` ở response từ CDN là gì?
- **Khoanh vùng.** Ba khả năng: (1) code cập nhật xóa cache *trước* khi ghi DB, nên có request ghi lại giá cũ vào cache, (2) trang sản phẩm được CDN cache với `s-maxage` dài mà không có purge khi đổi giá, (3) cache in-memory ở từng instance không được vô hiệu hóa.
- **Sửa.** Đổi thứ tự thành ghi DB rồi xóa cache. Với CDN: TTL ngắn cho trang có giá, kèm purge theo URL hoặc theo tag (tính năng tùy nhà cung cấp CDN) khi giá đổi. Hoặc tách giá ra một API không cache ở CDN, trang khung vẫn cache. Cache in-memory: TTL vài giây hoặc phát sự kiện vô hiệu hóa qua pub/sub.
- **Kiểm lại.** Viết test đổi giá rồi đọc qua từng tầng. Theo dõi tỉ lệ cache hit sau thay đổi để chắc không đánh đổi quá nhiều tải lên origin. Bước thanh toán luôn đọc giá từ nguồn chính, không từ cache 💭.

### Câu hỏi hay gặp

**H1. Vì sao ghi DB trước rồi mới xóa cache?**
Xóa trước thì có khe: request đọc khác trượt cache, đọc giá trị cũ từ DB (chưa ghi xong) rồi ghi lại vào cache. Kết quả là cache giữ giá trị cũ tới khi hết TTL. Thứ tự "DB trước, xóa sau" thu hẹp khe này, nhưng vẫn không tuyệt đối, nên luôn đặt TTL làm lưới an toàn.
- *Hỏi dồn:* "Sao không cập nhật cache thay vì xóa?" → Hai request ghi đồng thời có thể cập nhật cache theo thứ tự ngược với DB. Xóa thì lần đọc sau lấy từ nguồn đúng 💭.

**H2. Response cá nhân hóa có cache ở CDN được không?**
Phần riêng của người dùng phải `private` hoặc `no-store` với shared cache. Cách hay dùng: cache khung trang công khai ở CDN, phần cá nhân lấy bằng API riêng hoặc ghép ở edge 💭. Sai chỗ này là lộ dữ liệu người này cho người khác.
- *Hỏi dồn:* "`Vary: Cookie` thì sao?" → Mỗi cookie là một bản cache, tỉ lệ hit gần như bằng 0 💭.

**H3. Chống cache stampede thế nào?**
Gom request cho cùng khóa (một request đi lấy, các request khác chờ), làm mới nền trước khi hết hạn (tương tự `stale-while-revalidate` ở tầng ứng dụng), thêm jitter vào TTL để các khóa không hết hạn cùng lúc 💭.
- *Hỏi dồn:* "Gom request giữa nhiều instance?" → Cần khóa phân tán ngắn hạn, ví dụ `SET key token NX PX` của Redis. Tài liệu Redis tự ghi mẫu khóa một node này kém an toàn hơn Redlock, nên chỉ dùng cho việc mất khóa không gây sai dữ liệu.

### Bẫy và đánh đổi

- **Cache là nguồn sự thật**: dữ liệu chỉ có trong cache sẽ mất khi node cache khởi động lại.
- **TTL quá dài** thì dữ liệu cũ, **quá ngắn** thì tỉ lệ hit thấp và DB chịu tải. Chọn theo mức chịu cũ của từng loại dữ liệu 💭.
- **Cache dữ liệu nhạy cảm dùng chung**: Azure khuyên không cache dữ liệu nhạy cảm khi nhiều người dùng chia chung cache.
- **Cache cục bộ ở nhiều instance** nhanh nhất nhưng mỗi instance một bản, dễ lệch nhau.
- **Thêm cache trước khi có chỉ mục đúng**: che triệu chứng của truy vấn chậm 💭.

### Đọc sâu

- [Azure Architecture Center, Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside)
- [RFC 9111, HTTP Caching](https://www.rfc-editor.org/rfc/rfc9111.html) · [RFC 5861, stale-while-revalidate và stale-if-error](https://www.rfc-editor.org/rfc/rfc5861.html)
- [Redis, lệnh SET và mẫu khóa](https://redis.io/docs/latest/commands/set/)

---

## 4. CAP, PACELC và consistency model

### Cốt lõi

**CAP** nói về một hệ thống dữ liệu có nhiều bản sao trên mạng. Theo cách phát biểu thường dẫn từ chứng minh của Gilbert và Lynch:
- **Consistency (C)** ở đây là **linearizability**: mọi lần đọc thấy lần ghi mới nhất (hoặc nhận lỗi), như thể chỉ có một bản dữ liệu. Chữ C này *không* phải chữ C trong ACID.
- **Availability (A)**: mọi request tới một node *không bị lỗi* đều phải nhận được phản hồi.
- **Partition tolerance (P)**: hệ thống tiếp tục hoạt động dù mạng làm rơi một số lượng tùy ý thông điệp giữa các node.

Hệ quả: **khi có phân vùng mạng**, hệ thống phải chọn giữa trả lời (có thể với dữ liệu cũ, chọn A) hoặc từ chối hay chờ để không trả dữ liệu sai (chọn C). Khi mạng bình thường thì không bị buộc phải chọn. Vì phân vùng mạng là chuyện có thật và không tránh được trong hệ phân tán, "chọn 2 trong 3" dễ gây hiểu sai: thực tế là chọn CP hay AP **trong lúc phân vùng**. Brewer đã viết bài "CAP Twelve Years Later" (2012) để sửa cách hiểu "2 trong 3" này.

**PACELC** (Abadi, 2012) bổ sung phần CAP bỏ qua: **if Partition** thì chọn **A hoặc C**, **Else** (lúc bình thường) thì chọn **Latency hoặc Consistency**. Lý do: muốn mọi bản sao nhất quán thì ghi phải chờ các bản sao xác nhận, tức là chậm hơn, và cái giá độ trễ này có *mọi lúc*, không chỉ lúc phân vùng. Trong phỏng vấn, PACELC thường hữu ích hơn CAP vì nó nói về cái giá hằng ngày 💭.

**Consistency model** là các mức cam kết từ mạnh tới yếu. Theo bảng của Jepsen:
- **Linearizable**: mạnh nhất, như chỉ có một bản. Cùng với **sequential**, không thể "totally available" trong mạng bất đồng bộ.
- **Causal**: thao tác có quan hệ nhân quả được thấy đúng thứ tự (trả lời hiện sau câu hỏi).
- **Read your writes**: tôi luôn thấy cái tôi vừa ghi. Theo Jepsen, các mức từ read your writes trở lên chỉ đạt được tối đa "sticky available": client phải gắn với cùng một node hoặc cùng phiên.
- **Monotonic reads**: đã thấy dữ liệu mới thì không bị lùi về dữ liệu cũ. Mức này và **writes follow reads** có thể totally available.
- **Eventual consistency**: nếu ngừng ghi, các bản sao rồi sẽ hội tụ, không hứa lúc nào.

Với frontend, các mức này hiện ra thành **bug giao diện cụ thể** 💭: đăng bài xong tải lại không thấy bài (thiếu read your writes), F5 hai lần thấy số like lúc 10 lúc 9 (thiếu monotonic reads, mỗi lần đọc một bản sao khác), trả lời hiện trước câu hỏi (thiếu causal).

### Sơ đồ

```mermaid
flowchart TD
  Q{"Có phân vùng mạng?"}
  Q -->|"Có: P"| PC{"Ưu tiên gì?"}
  PC -->|"A: vẫn trả lời"| PA["Có thể trả dữ liệu cũ, hai phía lệch nhau, cần hòa giải sau"]
  PC -->|"C: từ chối hoặc chờ"| PCC["Một phía báo lỗi hoặc treo, dữ liệu không sai"]
  Q -->|"Không: Else"| EL{"Ưu tiên gì?"}
  EL -->|"L: độ trễ thấp"| EL1["Trả lời ngay từ bản sao gần, có thể cũ"]
  EL -->|"C: nhất quán"| EC["Chờ bản sao xác nhận hoặc đọc từ bản chính, chậm hơn"]
```

```mermaid
flowchart TD
  L["Linearizable"] --> S["Sequential"]
  S --> CA["Causal"]
  CA --> RYW["Read your writes"]
  CA --> MR["Monotonic reads"]
  CA --> WFR["Writes follow reads"]
  RYW --> EV["Eventual"]
  MR --> EV
  WFR --> EV
```

### Tình huống thực chiến

**Người dùng đổi ảnh đại diện, trang hồ sơ tải lại vẫn hiện ảnh cũ, vài giây sau mới đúng.**

- **Đo.** Ghi lại request: PUT cập nhật đi vào DB chính, GET hồ sơ ngay sau đó đi vào đâu? Log của data access layer cho thấy GET đọc từ bản sao đọc. Đo độ trễ replication (replication lag) lúc đó.
- **Khoanh vùng.** Replication bất đồng bộ: PostgreSQL ghi rõ streaming replication mặc định bất đồng bộ, có độ trễ nhỏ giữa commit ở primary và lúc thay đổi hiện ở standby. Đây là thiếu **read your writes**, không phải bug cache. (Nếu có CDN cache URL ảnh cũ thì là vấn đề thứ hai.)
- **Sửa.** Ba cách, chọn theo phạm vi 💭: (1) sau khi người dùng ghi, định tuyến đọc của *chính người đó* về primary trong một khoảng ngắn (ghi dấu thời gian ghi cuối vào phiên hoặc cookie), (2) đọc kèm phiên bản tối thiểu: replica chưa theo kịp thì chuyển sang primary, (3) phía client dùng ngay dữ liệu từ response của PUT thay vì GET lại. URL ảnh đổi tên theo phiên bản để không vướng CDN.
- **Kiểm lại.** Test tự động: ghi rồi đọc ngay 1.000 lần, đếm lần thấy dữ liệu cũ phải bằng 0 cho chính người ghi. Theo dõi tải lên primary vì cách (1) chuyển bớt đọc về đó.

### Câu hỏi hay gặp

**H1. Phát biểu CAP chính xác?**
Khi có phân vùng mạng, một hệ thống có bản sao không thể vừa linearizable vừa đảm bảo mọi node không lỗi đều trả lời. C trong CAP là linearizability, không phải C trong ACID. Không có phân vùng thì không buộc phải bỏ gì.
- *Hỏi dồn:* "Vậy có hệ CA không?" → Trong hệ phân tán, phân vùng không tránh được, nên "CA" chỉ có nghĩa với hệ một node hoặc mạng giả định không bao giờ đứt. Câu đúng là hệ thống chọn gì *khi* phân vùng xảy ra.

**H2. PACELC thêm gì so với CAP?**
Lúc mạng bình thường vẫn có đánh đổi độ trễ với nhất quán: chờ bản sao xác nhận thì chậm, không chờ thì có thể đọc cũ. Đây là cái giá mỗi ngày, nên quan trọng hơn trường hợp phân vùng hiếm gặp.
- *Hỏi dồn:* "Cho ví dụ chọn L?" → Đọc từ bản sao đọc gần nhất, chấp nhận trễ vài trăm mili giây, cho feed hay số like 💭.

**H3. Chức năng nào cần nhất quán mạnh, chức năng nào không?**
Cần mạnh: số dư, tồn kho khi chốt đơn, ghế đã bán, quyền truy cập vừa bị thu hồi. Chấp nhận eventual: số like, lượt xem, feed, gợi ý 💭. Thiết kế tốt chia hệ thống theo đường này thay vì chọn một mức cho tất cả.
- *Hỏi dồn:* "Hiện số tồn kho trên trang sản phẩm thì sao?" → Hiển thị được phép cũ, bước đặt hàng mới kiểm nhất quán mạnh (xem mục 17).

### Bẫy và đánh đổi

- **Nhầm C của CAP với C của ACID**: ACID C là ràng buộc toàn vẹn dữ liệu, CAP C là linearizability.
- **"Chọn 2 trong 3"**: cách nói này làm người nghe tưởng có thể bỏ P.
- **Gắn nhãn cả hệ thống là CP hay AP**: nhiều hệ thống cho chọn mức nhất quán theo từng truy vấn, nên nói theo từng chức năng 💭.
- **Eventual consistency không có giới hạn trên**: nói "eventual" mà không đo replication lag là chưa đủ.
- **Sửa thiếu read your writes bằng cách đọc mọi thứ từ primary**: mất lợi ích của bản sao đọc.

### Đọc sâu

- [Brewer, CAP Twelve Years Later: How the "Rules" Have Changed](https://www.infoq.com/articles/cap-twelve-years-later-how-the-rules-have-changed/)
- [Abadi, Consistency Tradeoffs in Modern Distributed Database System Design (PACELC)](https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf)
- [Jepsen, Consistency Models](https://jepsen.io/consistency/models)

---

## 5. Replication, sharding và partitioning

### Cốt lõi

**Replication** (nhân bản) là giữ nhiều bản sao cùng dữ liệu để tăng khả năng đọc và chịu lỗi. Mô hình phổ biến nhất là **leader-follower** (một primary nhận ghi, các bản sao nhận luồng thay đổi và phục vụ đọc). PostgreSQL gọi bản sao phục vụ được truy vấn chỉ đọc là **hot standby**. Điểm quyết định là **đồng bộ hay bất đồng bộ**:
- **Bất đồng bộ** (mặc định của streaming replication trong PostgreSQL): ghi nhanh, nhưng có độ trễ giữa primary và standby. Tài liệu PostgreSQL ghi rõ: primary chết thì một số giao dịch đã commit có thể chưa kịp sang standby, gây **mất dữ liệu tỉ lệ với độ trễ replication** lúc failover.
- **Đồng bộ**: commit chờ ít nhất một bản sao xác nhận, không mất dữ liệu đã commit khi failover nhưng ghi chậm hơn và phụ thuộc bản sao còn sống. Đây chính là chữ "Else, L hay C" của PACELC.

Các mô hình khác: **multi-leader** (mỗi vùng một leader, phải giải xung đột ghi) và **leaderless** (ghi và đọc tới nhiều node theo quorum, kiểu Dynamo).

**Partitioning** là chia một tập dữ liệu thành nhiều phần. Khi các phần nằm trên **nhiều máy** thì gọi là **sharding**. Mục đích là vượt trần ghi và dung lượng của một máy. Hai cách chia chính:
- **Theo khoảng khóa** (range): `user_id` 1–1 triệu ở shard 1… Truy vấn theo khoảng hiệu quả, nhưng dễ dồn tải nếu khóa tăng đơn điệu (mọi bản ghi mới đều rơi vào shard cuối).
- **Theo hash**: `hash(user_id) mod N`. Phân tán đều hơn nhưng mất truy vấn theo khoảng. `mod N` có nhược điểm lớn: đổi N thì gần như mọi khóa phải chuyển chỗ. **Consistent hashing** đặt node và khóa lên một vòng băm để thêm bớt node chỉ di chuyển một phần khóa. Bài báo Dynamo (2007) dùng thêm **virtual node** (mỗi máy giữ nhiều điểm trên vòng) để chia tải đều hơn.

**Chọn shard key là quyết định khó đảo ngược nhất** 💭. Khóa tốt thì truy vấn nóng chỉ chạm một shard và tải chia đều. Khóa tồi gây hai bệnh: **hot shard** (một người nổi tiếng, một bài báo nóng dồn hết vào một shard) và **scatter-gather** (truy vấn phải hỏi mọi shard rồi gộp). Giao dịch và join giữa nhiều shard thì đắt hoặc không có.

### Sơ đồ

```mermaid
flowchart TD
  APP["Service"] -->|"ghi"| P[("Primary")]
  P -->|"WAL stream, bất đồng bộ"| R1[("Replica 1: chỉ đọc")]
  P -->|"WAL stream, bất đồng bộ"| R2[("Replica 2: chỉ đọc")]
  APP -->|"đọc chấp nhận cũ"| R1
  APP -->|"đọc chấp nhận cũ"| R2
  APP -->|"đọc ngay sau ghi"| P
  P -. "primary chết: failover, có thể mất phần chưa sao kịp" .-> R1
```

```mermaid
flowchart LR
  K["Khóa user_id"] --> RT["Router: hash của khóa trên vòng consistent hashing"]
  RT --> S1[("Shard A: vnode 1, 4, 7")]
  RT --> S2[("Shard B: vnode 2, 5, 8")]
  RT --> S3[("Shard C: vnode 3, 6, 9")]
  NEW[("Shard D mới")] -. "chỉ nhận một phần vnode" .-> RT
```

### Tình huống thực chiến

**Bảng `messages` của ứng dụng chat đã shard theo `message_id` hash. Mở một cuộc trò chuyện ngày càng chậm.**

- **Đo.** Bật log truy vấn chậm và đếm số shard mà mỗi truy vấn "lấy 50 tin mới nhất của cuộc trò chuyện X" chạm vào: tất cả các shard.
- **Khoanh vùng.** Truy vấn nóng đi theo `conversation_id`, nhưng shard key là `message_id`, nên tin của một cuộc trò chuyện rải khắp nơi, mỗi lần mở là scatter-gather và gộp sắp xếp.
- **Sửa.** Đổi shard key sang `conversation_id`, khóa chính trong shard là `(conversation_id, message_id)` với `message_id` tăng theo thời gian để đọc theo khoảng. Di chuyển dữ liệu bằng ghi kép: ghi cả bảng cũ và mới, chép dữ liệu nền, so khớp, chuyển đọc, rồi tắt ghi cũ 💭.
- **Kiểm lại.** Mỗi truy vấn mở cuộc trò chuyện chạm đúng một shard. Theo dõi phân bố tải theo shard: nhóm chat cực lớn có thể thành hot shard, khi đó tách riêng theo `(conversation_id, bucket thời gian)` 💭.

### Câu hỏi hay gặp

**H1. Khi nào cần shard?**
Khi ghi hoặc dung lượng vượt khả năng một máy sau khi đã tối ưu truy vấn, chỉ mục, scale dọc, và tách bớt dữ liệu lạnh. Đọc nhiều thì thêm bản sao đọc và cache trước 💭. Shard đến kèm chi phí vận hành, mất join và giao dịch xuyên shard.
- *Hỏi dồn:* "Partition trong một máy có ích không?" → Có, cho dữ liệu theo thời gian: xóa dữ liệu cũ bằng cách bỏ cả partition, truy vấn chỉ quét partition liên quan 💭.

**H2. Failover với replication bất đồng bộ mất gì?**
Những giao dịch đã commit ở primary nhưng chưa kịp sang bản sao, tỉ lệ với độ trễ replication lúc đó (tài liệu PostgreSQL). Cần không mất thì dùng replication đồng bộ cho ít nhất một bản sao, chấp nhận ghi chậm hơn.
- *Hỏi dồn:* "Frontend làm gì được?" → Thao tác quan trọng có idempotency key, để người dùng gửi lại sau sự cố không tạo bản ghi đôi.

**H3. Consistent hashing giải quyết gì?**
Với `hash mod N`, đổi N làm phần lớn khóa đổi chỗ. Consistent hashing chỉ di chuyển phần khóa nằm giữa node mới và node liền trước trên vòng. Virtual node chia tải đều hơn và khi một máy chết thì tải của nó rải ra nhiều máy còn lại.
- *Hỏi dồn:* "Có giúp hot key không?" → Không. Một khóa vẫn về một chỗ. Hot key cần cache hoặc tách khóa.

### Bẫy và đánh đổi

- **Shard key theo id tăng dần với range partition**: mọi ghi mới dồn vào một shard.
- **Đọc từ replica cho mọi thứ**: gây lỗi read your writes (mục 4).
- **Coi replication là backup**: xóa nhầm cũng được nhân bản ngay. Backup và khả năng khôi phục theo thời điểm là việc riêng 💭.
- **Shard quá sớm**: thêm router, di chuyển dữ liệu, mất giao dịch, khi một máy vẫn còn dư sức 💭.
- **Multi-leader** cho phép ghi ở nhiều vùng nhưng phải chọn cách giải xung đột (ghi sau thắng thì có thể mất ghi).

### Đọc sâu

- [PostgreSQL, Log-Shipping Standby Servers](https://www.postgresql.org/docs/current/warm-standby.html)
- [DeCandia và cộng sự, Dynamo: Amazon's Highly Available Key-value Store (SOSP 2007)](https://www.cs.princeton.edu/courses/archive/fall15/cos518/papers/dynamo.pdf)

---

## 6. Message queue, event-driven và CQRS

### Cốt lõi

**Message queue** tách bên gửi khỏi bên xử lý: service ghi một thông điệp rồi trả lời người dùng ngay, **worker** lấy thông điệp ra xử lý sau. Ba lợi ích: request của người dùng không phải chờ việc chậm (gửi email, chuyển mã video), **hấp thụ đỉnh tải** (hàng đợi dài ra thay vì DB sập), và bên xử lý chết thì thông điệp vẫn nằm chờ. Cái giá: hệ thống thành **bất đồng bộ**, người dùng không thấy kết quả ngay, và phải xử lý trùng lặp, thứ tự, thông điệp lỗi.

Ba họ công cụ có ngữ nghĩa khác nhau:
- **Queue** (hàng đợi công việc): mỗi thông điệp được *một* worker xử lý, xử lý xong thì xóa. Hợp với "làm việc này một lần".
- **Log** (kiểu Kafka): thông điệp được giữ lại theo thứ tự, nhiều nhóm consumer đọc độc lập. Kafka bảo đảm consumer đọc sự kiện của một partition **đúng thứ tự đã ghi**, và sự kiện cùng khóa đi vào cùng partition. Muốn mọi sự kiện của một đơn hàng đúng thứ tự thì dùng `order_id` làm khóa. Hợp với "nhiều hệ thống cùng phản ứng với một sự kiện".
- **Pub/Sub không lưu** (ví dụ Redis Pub/Sub): tài liệu Redis ghi rõ ngữ nghĩa **at-most-once**: subscriber lỗi hay mất kết nối là thông điệp mất vĩnh viễn. Cần bền hơn thì Redis Streams lưu thông điệp và hỗ trợ cả at-least-once.

**Ngữ nghĩa giao nhận**: *at-most-once* (có thể mất, không trùng), *at-least-once* (không mất, có thể trùng), *exactly-once* (khó, thường chỉ có trong phạm vi một hệ thống). Thực tế hay chọn **at-least-once cộng consumer idempotent**: xử lý một thông điệp hai lần cho cùng kết quả, ví dụ lưu id thông điệp đã xử lý 💭.

**Bài toán ghi kép** (dual write): service vừa ghi DB vừa gửi thông điệp lên broker. Một trong hai có thể thất bại, để lại trạng thái lệch. Mẫu **transactional outbox** ghi thông điệp vào bảng `outbox` **trong cùng giao dịch** với dữ liệu nghiệp vụ, rồi một tiến trình relay đọc bảng này và đẩy lên broker. microservices.io ghi rõ relay có thể đẩy một thông điệp nhiều lần, nên consumer phải idempotent.

**CQRS** (Command Query Responsibility Segregation) tách mô hình ghi và mô hình đọc: ghi vào mô hình chuẩn hóa, sự kiện cập nhật một hay nhiều **read model** tối ưu cho từng màn hình (bảng phẳng, chỉ mục tìm kiếm). Martin Fowler cảnh báo: với đa số hệ thống, CQRS **thêm độ phức tạp rủi ro**, nên chỉ áp cho phần hệ thống thật sự cần. Hệ quả với frontend: read model cập nhật trễ, nên ngay sau khi ghi, giao diện phải tự hiển thị kết quả (optimistic hoặc dùng response của lệnh ghi) thay vì đọc lại read model 💭.

### Sơ đồ

```mermaid
sequenceDiagram
  participant C as Client
  participant API as Order service
  participant DB as Database
  participant RL as Outbox relay
  participant MQ as Broker
  participant W as Email worker
  C->>API: POST /orders kèm Idempotency-Key
  API->>DB: BEGIN, INSERT order, INSERT outbox, COMMIT
  API-->>C: 201 Created
  RL->>DB: đọc outbox chưa gửi
  RL->>MQ: publish OrderCreated
  RL->>DB: đánh dấu đã gửi
  MQ->>W: OrderCreated
  W->>W: kiểm id này đã xử lý chưa
  W-->>MQ: ack
```

```mermaid
flowchart LR
  CMD["Lệnh ghi"] --> WM[("Mô hình ghi chuẩn hóa")]
  WM --> EV["Sự kiện thay đổi"]
  EV --> RM1[("Read model: danh sách đơn theo khách")]
  EV --> RM2[("Read model: chỉ mục tìm kiếm")]
  Q["Truy vấn màn hình"] --> RM1
  Q --> RM2
```

### Tình huống thực chiến

**Khách thỉnh thoảng nhận hai email xác nhận đơn, có đơn lại không có email nào.**

- **Đo.** Đếm theo `order_id`: số đơn trong DB, số thông điệp `OrderCreated` trên broker, số email đã gửi. Lệch ở cả hai chiều.
- **Khoanh vùng.** Code hiện tại: `INSERT order` → commit → `publish`. Process chết giữa commit và publish thì mất email. Worker gửi email xong nhưng chết trước khi ack thì broker giao lại, gửi lần hai.
- **Sửa.** Outbox: ghi `outbox` trong cùng giao dịch với đơn. Worker idempotent: trước khi gửi, ghi `message_id` vào bảng đã-xử-lý có ràng buộc unique, trùng thì bỏ qua. Thông điệp lỗi nhiều lần thì chuyển vào **dead-letter queue** để người xem xét 💭.
- **Kiểm lại.** Test hỗn loạn: giết relay và worker ngẫu nhiên trong lúc tạo 10.000 đơn, sau đó đối soát mỗi đơn đúng một email. Theo dõi tuổi của thông điệp cũ nhất trong outbox và trong queue làm chỉ số cảnh báo 💭.

### Câu hỏi hay gặp

**H1. Queue và log khác nhau thế nào khi chọn?**
Queue: mỗi việc một worker làm, xong thì xóa, hợp hàng đợi công việc. Log: giữ lại theo thứ tự, nhiều consumer độc lập đọc và đọc lại được, hợp phát sự kiện cho nhiều hệ thống và dựng lại read model. Thứ tự trong Kafka chỉ bảo đảm trong một partition.
- *Hỏi dồn:* "Cần thứ tự toàn cục?" → Một partition duy nhất thì mất khả năng song song. Thường chỉ cần thứ tự theo thực thể, nên chọn khóa partition theo thực thể 💭.

**H2. Exactly-once có làm được không?**
Đầu-cuối qua nhiều hệ thống thì rất khó. Cách thực dụng là at-least-once cộng xử lý idempotent: ghi nhận id đã xử lý, hoặc dùng thao tác tự nhiên idempotent (đặt trạng thái thay vì cộng dồn) 💭.
- *Hỏi dồn:* "Idempotent cho thao tác cộng tiền?" → Ghi một dòng giao dịch với khóa duy nhất theo id sự kiện, số dư tính từ sổ giao dịch, ghi trùng bị ràng buộc unique chặn 💭.

**H3. Khi nào CQRS đáng dùng?**
Khi đọc và ghi khác nhau rất xa về hình dạng và tải: ghi ít, đọc nhiều kiểu màn hình, cần chỉ mục tìm kiếm riêng. Fowler khuyên chỉ dùng cho phần cần, vì với đa số hệ thống nó thêm độ phức tạp rủi ro.
- *Hỏi dồn:* "Giao diện xử lý độ trễ của read model thế nào?" → Dùng response của lệnh ghi hoặc optimistic update, gắn phiên bản để không ghi đè dữ liệu mới bằng dữ liệu cũ 💭.

### Bẫy và đánh đổi

- **Ghi DB rồi publish ngoài giao dịch**: ghi kép, sớm muộn sẽ lệch.
- **Consumer không idempotent** với broker at-least-once: xử lý trùng.
- **Không có dead-letter queue**: một thông điệp lỗi vĩnh viễn chặn cả partition hoặc bị retry vô hạn 💭.
- **Dùng Redis Pub/Sub cho việc không được mất**: ngữ nghĩa at-most-once.
- **Đẩy mọi thứ qua queue**: việc người dùng cần kết quả ngay (kiểm tồn kho khi đặt hàng) không nên bất đồng bộ 💭.
- **Retry không backoff**: worker đập liên tục vào dịch vụ đang lỗi.

### Đọc sâu

- [microservices.io, Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html)
- [Martin Fowler, CQRS](https://martinfowler.com/bliki/CQRS.html)
- [Apache Kafka, Introduction](https://kafka.apache.org/intro) · [Redis Pub/Sub, Delivery semantics](https://redis.io/docs/latest/develop/pubsub/)

---

## 7. Realtime ở quy mô lớn: fan-out và WebSocket gateway

### Cốt lõi

Phía client chọn polling, SSE hay WebSocket và kết nối lại ra sao đã có ở [fe-system-design.md mục 10](fe-system-design.md#10-realtime-polling-sse-websocket). Ở đây là phía server khi có hàng triệu kết nối.

**WebSocket là kết nối có trạng thái, sống lâu.** Bắt tay mở đầu là một request HTTP, server trả **101 Switching Protocols** (RFC 6455). Sau đó kết nối gắn chặt với *một* máy. Giao thức có khung điều khiển Ping/Pong, nhưng RFC 6455 **không định nghĩa** kết nối lại hay xác nhận đã nhận thông điệp ở mức ứng dụng: ứng dụng phải tự làm. Hệ quả kiến trúc:
- Tách **WebSocket gateway** (chỉ giữ kết nối, xác thực, chuyển tiếp) khỏi **service nghiệp vụ** (stateless). Gateway ít khi deploy, nhẹ; service nghiệp vụ deploy thoải mái mà không làm rớt kết nối 💭.
- Cần **registry kết nối**: user X đang nối vào gateway nào. Lưu trong cache phân tán, cập nhật khi nối và ngắt.
- Cần **kênh phân phối** giữa các gateway: service publish "gửi tới user X" hoặc "gửi tới phòng Y", gateway đang giữ kết nối đó nhận và đẩy xuống.

**Fan-out** là một sự kiện phải tới nhiều người nhận. Chi phí tỉ lệ với số người nhận: tin nhắn trong nhóm 10 người là 10 lần đẩy, bình luận trong buổi livestream 1 triệu người xem là 1 triệu lần đẩy. Các cách giảm 💭:
- **Phân cấp**: service publish một lần theo kênh, mỗi gateway tự đẩy tới các kết nối của nó. Chi phí giữa các máy tỉ lệ với số gateway, không phải số người.
- **Gộp và lấy mẫu**: livestream không cần mọi bình luận tới mọi người. Gửi theo lô mỗi vài trăm mili giây, hoặc chỉ một phần.
- **Chỉ đẩy tín hiệu, client tự kéo**: đẩy "có cập nhật" thay vì cả nội dung, client tải qua API có cache.

**Kết nối lại hàng loạt** là sự cố đặc trưng 💭: một gateway chết hay deploy làm rớt hàng chục nghìn kết nối, tất cả nối lại cùng lúc, dồn vào xác thực và registry. Client phải **backoff có jitter**, server nên **xả kết nối dần** khi deploy.

### Sơ đồ

```mermaid
flowchart LR
  U1["User A"] -. "WebSocket" .-> G1["Gateway 1"]
  U2["User B"] -. "WebSocket" .-> G1
  U3["User C"] -. "WebSocket" .-> G2["Gateway 2"]
  G1 --> REG["Registry kết nối: user nào ở gateway nào"]
  G2 --> REG
  U1 -->|"gửi tin"| SVC["Chat service stateless"]
  SVC --> DB[("Lưu tin trước khi phát")]
  SVC --> BUS["Kênh pub/sub theo phòng hoặc theo gateway"]
  BUS --> G1
  BUS --> G2
```

```mermaid
sequenceDiagram
  participant S as Service
  participant B as Bus
  participant G1 as Gateway 1
  participant G2 as Gateway 2
  participant A as User A
  participant C as User C
  S->>S: lưu tin, gán số thứ tự
  S->>B: publish phòng 42, seq 1001
  B->>G1: phòng 42, seq 1001
  B->>G2: phòng 42, seq 1001
  G1->>A: đẩy tin
  G2->>C: đẩy tin
  Note over C: mất kết nối rồi nối lại
  C->>S: lấy tin sau seq 1000
  S-->>C: các tin còn thiếu
```

### Tình huống thực chiến

**Deploy gateway lúc tối, đồ thị CPU của dịch vụ xác thực vọt lên, nhiều người không nối lại được trong vài phút.**

- **Đo.** Đồ thị số kết nối đang mở theo gateway, số lần bắt tay mỗi giây, độ trễ và lỗi của dịch vụ xác thực, cùng trục thời gian với deploy.
- **Khoanh vùng.** Rolling deploy tắt từng gateway đột ngột. Mỗi gateway giữ hàng chục nghìn kết nối, client nối lại ngay với khoảng chờ cố định, mỗi lần nối gọi xác thực đầy đủ.
- **Sửa.** Phía client: backoff mũ có jitter, có trần (chi tiết trình duyệt ở [fe-system-design.md](fe-system-design.md#10-realtime-polling-sse-websocket)). Phía server: khi tắt gateway, báo từng nhóm kết nối nối lại rải trong vài phút thay vì cắt hết; xác thực lúc nối lại bằng token ngắn hạn kiểm được tại chỗ thay vì gọi dịch vụ xác thực mỗi lần 💭. Sau khi nối lại, client gửi số thứ tự cuối đã nhận để lấy bù tin thiếu.
- **Kiểm lại.** Lặp deploy trên môi trường thử với số kết nối giả lập, đo đỉnh bắt tay mỗi giây phải dưới ngưỡng dịch vụ xác thực chịu được, và không client nào thiếu tin sau khi nối lại.

### Câu hỏi hay gặp

**H1. Vì sao tách WebSocket gateway khỏi service nghiệp vụ?**
Kết nối dài sống ở một máy. Gộp chung thì mỗi lần deploy logic là rớt toàn bộ kết nối, và hai chiều scale khác nhau (số kết nối và CPU nghiệp vụ) bị dính vào nhau 💭.
- *Hỏi dồn:* "Load balancer cho WebSocket có gì khác?" → Phải hỗ trợ nâng cấp kết nối và timeout nhàn rỗi đủ dài, hoặc ứng dụng gửi ping định kỳ để giữ kết nối 💭.

**H2. Bảo đảm không mất tin khi đẩy qua WebSocket?**
WebSocket không có xác nhận ở mức ứng dụng. Lưu tin trước khi phát, gán số thứ tự theo phòng, client nhớ số cuối đã nhận và kéo bù khi nối lại. Kênh đẩy chỉ là đường nhanh, nguồn sự thật là kho lưu.
- *Hỏi dồn:* "Dùng Redis Pub/Sub làm bus có sao không?" → Được làm đường nhanh vì đã có kéo bù. Bản thân nó at-most-once, gateway mất kết nối với Redis là mất tin trên đường đẩy.

**H3. Livestream một triệu người xem bình luận thế nào?**
Không đẩy từng bình luận tới từng người. Gộp theo lô theo chu kỳ ngắn, lấy mẫu khi quá nhiều, phân cấp qua gateway 💭. Số người xem hiển thị dạng xấp xỉ.
- *Hỏi dồn:* "Người xem cần thấy bình luận của chính mình?" → Hiển thị ngay ở client (optimistic), không chờ vòng qua server.

### Bẫy và đánh đổi

- **Giữ logic nghiệp vụ trong gateway**: deploy nào cũng làm rớt kết nối 💭.
- **Không có kéo bù sau khi nối lại**: mất tin trong lúc rớt mạng.
- **Đẩy cả nội dung lớn qua kênh realtime**: tốn băng thông, không tận dụng được CDN. Đẩy tín hiệu, kéo nội dung 💭.
- **Kết nối lại không jitter**: tự gây quá tải sau sự cố.
- **Registry kết nối lỗi thời**: gateway chết không dọn mục đăng ký. Dùng TTL và heartbeat 💭.

### Đọc sâu

- [RFC 6455, The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455.html)
- [Redis Pub/Sub, sharded Pub/Sub và delivery semantics](https://redis.io/docs/latest/develop/pubsub/)

---

## 8. Rate limiting phân tán

### Cốt lõi

Rate limiting giới hạn số request trong một khoảng thời gian theo một khóa (user, API key, IP, endpoint) để bảo vệ hệ thống khỏi lạm dụng và khỏi một khách hàng ăn hết tài nguyên. HTTP có mã **429 Too Many Requests** (RFC 6585), response **có thể** kèm header `Retry-After`. RFC 6585 cố ý **không quy định** cách server nhận diện người dùng hay cách đếm: đó là quyết định của bạn.

Các thuật toán phổ biến (mô tả khái niệm):
- **Fixed window**: đếm theo cửa sổ cố định (mỗi giây, mỗi phút). Đơn giản, nhưng cho phép dồn gần gấp đôi quanh ranh giới hai cửa sổ.
- **Sliding window**: lưu thời điểm từng request (sliding log) hoặc nội suy giữa hai cửa sổ (sliding counter). Mượt hơn, tốn bộ nhớ hơn.
- **Token bucket**: thùng chứa tối đa B token, nạp đều r token mỗi giây, mỗi request lấy một token. Cho phép dồn ngắn tới B rồi giữ trung bình r.
- **Leaky bucket**: request vào hàng đợi và được xử lý ra với tốc độ đều, làm phẳng lưu lượng.

**Phân tán** là phần khó: có N instance thì bộ đếm trong RAM từng instance cho phép tới N lần giới hạn. Cách thường dùng là bộ đếm chung trong Redis. Tài liệu lệnh `INCR` của Redis có sẵn mẫu rate limiter: mỗi IP mỗi giây một khóa, `INCR` và `EXPIRE` gói trong `MULTI`/`EXEC`, vượt 10 thì từ chối. Biến thể dùng một bộ đếm thì có **race condition**: `INCR` chạy mà `EXPIRE` không chạy thì khóa còn mãi; tài liệu Redis sửa bằng script Lua. Đánh đổi của bộ đếm tập trung: thêm một lượt mạng mỗi request và Redis thành phụ thuộc. Phải quyết định **khi Redis lỗi thì cho qua hay chặn** (fail open hay fail closed) 💭.

Đặt rate limit ở đâu: **edge, CDN hoặc gateway** để chặn sớm lưu lượng rác, **trong service** cho giới hạn theo nghiệp vụ (số OTP gửi mỗi giờ). Frontend làm đúng phần mình: tôn trọng `Retry-After`, backoff, không tự retry thao tác không idempotent.

### Sơ đồ

```mermaid
flowchart TD
  R["Request tới gateway"] --> K["Tính khóa: api_key hoặc user_id, endpoint"]
  K --> L["Script Lua nguyên khối trên Redis: nạp token theo thời gian, lấy 1 token"]
  L --> D{"Còn token?"}
  D -->|"Có"| OK["Chuyển tới service"]
  D -->|"Không"| E["429 kèm Retry-After"]
  L -. "Redis lỗi" .-> F{"Chính sách"}
  F -->|"fail open"| OK
  F -->|"fail closed"| E
```

```mermaid
stateDiagram-v2
  [*] --> CoToken
  CoToken --> CoToken: request đến, lấy 1 token
  CoToken --> HetToken: token về 0
  HetToken --> HetToken: request đến, trả 429
  HetToken --> CoToken: thời gian trôi, nạp lại token
```

### Tình huống thực chiến

**Giới hạn "100 request/phút mỗi API key" nhưng khách hàng đo được khoảng 600 request/phút đi qua.**

- **Đo.** Đếm request theo API key ở log của từng instance: mỗi instance cho qua khoảng 100. Có 6 instance sau load balancer.
- **Khoanh vùng.** Bộ đếm nằm trong RAM từng process. Khi autoscale lên thêm instance thì giới hạn thực tế tăng theo.
- **Sửa.** Chuyển bộ đếm sang Redis dùng chung, thao tác đọc-nạp-lấy token gói trong một script Lua để nguyên khối. Khóa có TTL để tự dọn. Thêm header báo số còn lại để client tự điều tiết. Chọn fail open cho API đọc, fail closed cho endpoint nhạy cảm như đăng nhập 💭.
- **Kiểm lại.** Test tải 1.000 request/phút qua nhiều instance với một key: số được cho qua xấp xỉ 100. Đo độ trễ thêm vào của lượt gọi Redis ở p99.

### Câu hỏi hay gặp

**H1. Token bucket khác fixed window thế nào?**
Fixed window đếm theo khung cố định, cho phép dồn gần gấp đôi quanh ranh giới. Token bucket cho phép dồn tới dung lượng thùng rồi giữ tốc độ trung bình, nên chịu được dồn ngắn hợp lệ mà vẫn giới hạn dài hạn.
- *Hỏi dồn:* "Chọn cái nào cho API công khai?" → Token bucket hoặc sliding window, kèm header báo giới hạn để client tự điều tiết 💭.

**H2. Vì sao bộ đếm phải nguyên khối?**
Đọc rồi ghi tách rời thì hai instance cùng đọc "99", cùng cho qua. Và như tài liệu Redis chỉ ra, `INCR` rồi `EXPIRE` rời nhau thì có thể để lại khóa không hết hạn. Gói trong `MULTI`/`EXEC` hoặc script Lua.
- *Hỏi dồn:* "Redis Cluster thì sao?" → Các khóa trong một script phải cùng slot, nên thiết kế khóa theo một thực thể 💭.

**H3. Rate limit theo IP có vấn đề gì?**
Nhiều người sau cùng một NAT hay proxy doanh nghiệp bị chặn chung, kẻ tấn công thì xoay IP. Ưu tiên khóa theo danh tính đã xác thực, IP chỉ là lớp phụ cho request chưa đăng nhập 💭.
- *Hỏi dồn:* "Frontend phản ứng với 429 thế nào?" → Đọc `Retry-After` nếu có, backoff, báo người dùng rõ ràng, không tự retry thao tác ghi không có idempotency key.

### Bẫy và đánh đổi

- **Bộ đếm cục bộ** với nhiều instance: giới hạn nhân theo số instance.
- **Fail closed cho mọi thứ**: Redis chết là cả hệ thống từ chối phục vụ 💭.
- **Fixed window** cho phép dồn gần gấp đôi ở ranh giới.
- **Chỉ rate limit ở client**: không phải là bảo vệ, ai cũng gọi thẳng API được.
- **Giới hạn chung cho mọi endpoint**: endpoint đắt (tìm kiếm, xuất báo cáo) cần giới hạn riêng 💭.

### Đọc sâu

- [RFC 6585, mục 4: 429 Too Many Requests](https://www.rfc-editor.org/rfc/rfc6585.html)
- [Redis, lệnh INCR và mẫu rate limiter](https://redis.io/docs/latest/commands/incr/)

---

## 9. File và media: object storage, presigned URL, xử lý ảnh

### Cốt lõi

**Object storage** (S3 và các dịch vụ tương thích) lưu file dưới dạng object trong bucket, định danh bằng khóa. Lý do không lưu file trong DB hay đĩa của service: dung lượng gần như không giới hạn, độ bền cao, phục vụ được qua CDN, và service stateless không phải giữ đĩa. Amazon S3 cung cấp **strong read-after-write consistency** cho PUT và DELETE object ở mọi region: ghi xong thì đọc và liệt kê thấy ngay. Nhưng S3 không có khóa cho người ghi đồng thời: hai PUT cùng khóa thì bản có timestamp mới nhất thắng, và không có cập nhật nguyên khối trên nhiều khóa.

**Presigned URL** (URL có chữ ký) cho phép client tải lên hoặc tải về **trực tiếp** với object storage mà không cần thông tin xác thực AWS và không đi qua service. Theo tài liệu S3:
- URL mang quyền của **người ký** (IAM principal tạo URL). Người ký phải có quyền thực hiện thao tác đó.
- URL gắn với bucket, khóa, **HTTP method** (GET để tải về, PUT để tải lên) và thời hạn.
- AWS gọi presigned URL là **bearer token**: ai có URL đều dùng được, và **dùng được nhiều lần** tới khi hết hạn.
- Thời hạn: tạo bằng console từ 1 phút tới 12 giờ, bằng CLI hay SDK tới 7 ngày. Ký bằng **thông tin xác thực tạm thời** (role) thì URL hết hạn khi credential hết hạn, dù đặt thời hạn dài hơn.
- S3 kiểm hạn **lúc nhận request**: tải về bắt đầu ngay trước khi hết hạn thì vẫn chạy tiếp, nhưng mất kết nối và thử lại sau khi hết hạn thì thất bại.
- PUT vào khóa đã tồn tại thì **ghi đè** object cũ.
- Hạn chế thêm được bằng điều kiện trong bucket policy, ví dụ `s3:signatureAge` để từ chối chữ ký quá cũ, hoặc giới hạn mạng nguồn.

Muốn giới hạn **kích thước file** khi client tải lên, dùng **POST policy** với điều kiện `content-length-range` (khoảng byte nhỏ nhất và lớn nhất). File lớn dùng **multipart upload**: theo trang giới hạn của S3, mỗi phần 5 MiB tới 5 GiB (phần cuối không có tối thiểu), tối đa 10.000 phần, và S3 gợi ý cân nhắc multipart khi object từ khoảng 100 MB. Lợi ích cho người dùng: tải song song nhiều phần, mất mạng thì tải lại phần hỏng chứ không phải cả file.

**Xử lý sau khi tải lên** chạy bất đồng bộ: S3 phát **event notification** (tới SNS, SQS, Lambda, EventBridge) khi có object mới. Tài liệu S3 ghi thông báo **được thiết kế để giao ít nhất một lần**, thường trong vài giây nhưng có khi một phút hoặc lâu hơn. Vì vậy worker xử lý ảnh phải idempotent. AWS còn cảnh báo: worker ghi kết quả vào **chính bucket kích hoạt** thông báo thì có thể tự gọi lại chính nó thành vòng lặp; dùng bucket riêng hoặc giới hạn trigger theo prefix.

### Sơ đồ

```mermaid
sequenceDiagram
  participant C as Client
  participant API as Upload service
  participant S3 as Object storage
  participant Q as Queue
  participant W as Image worker
  participant DB as Database
  C->>API: xin quyền tải lên, loại file, kích thước
  API->>API: kiểm quyền, sinh khóa uploads/uuid
  API->>DB: tạo bản ghi media, trạng thái pending
  API-->>C: POST policy hoặc presigned URL, hết hạn sau vài phút
  C->>S3: tải file trực tiếp
  S3-->>C: 200 hoặc 204
  S3->>Q: event ObjectCreated, ít nhất một lần
  Q->>W: xử lý khóa uploads/uuid
  W->>S3: đọc bản gốc, kiểm định dạng thật, ghi các kích cỡ vào prefix khác
  W->>DB: chuyển sang ready nếu đang pending
  C->>API: hỏi trạng thái hoặc nhận đẩy realtime
```

### Tình huống thực chiến

**Người dùng báo ảnh đại diện thỉnh thoảng "biến mất" hoặc thành ảnh của người khác, và hóa đơn lưu trữ tăng bất thường.**

- **Đo.** Liệt kê object theo prefix, đối chiếu với bảng media trong DB. Bật CloudTrail data event cho S3 (mặc định không bật) hoặc server access log để xem request nào PUT vào khóa nào.
- **Khoanh vùng.** Khóa object lấy từ tên file client gửi (`avatars/{tên file gốc}`), nên hai người cùng tên file ghi đè nhau. Presigned URL đặt hạn 7 ngày và bị chia sẻ lại. Không giới hạn kích thước nên có file vài GB. Upload bỏ dở không được dọn.
- **Sửa.** Server sinh khóa (`uploads/{uuid}`), không nhận tên từ client. Hạn URL vài phút. Chuyển sang POST policy có `content-length-range`. Worker kiểm định dạng thật của file (không tin phần mở rộng), xử lý idempotent, ghi kết quả vào prefix khác. Quy tắc vòng đời (lifecycle) dọn object `pending` quá hạn và multipart chưa hoàn tất 💭.
- **Kiểm lại.** Test hai người tải cùng tên file, test URL hết hạn, test file vượt kích thước bị từ chối. Đối soát định kỳ object không có bản ghi trong DB.

### Câu hỏi hay gặp

**H1. Vì sao không cho file đi qua API service?**
Service phải giữ kết nối và băng thông cho cả file, tốn bộ nhớ, chậm, và vướng giới hạn kích thước request của gateway. Presigned URL cho client nói thẳng với object storage, service chỉ cấp quyền và ghi metadata.
- *Hỏi dồn:* "Mất quyền kiểm soát nội dung?" → Kiểm sau khi tải: worker xác minh định dạng, quét mã độc, chỉ đánh dấu ready khi đạt. Trước đó object nằm ở vùng riêng, không công khai 💭.

**H2. Presigned URL hết hạn giữa lúc tải?**
S3 kiểm hạn lúc nhận request: request đã bắt đầu thì chạy tiếp, nhưng thử lại sau khi hết hạn thì bị từ chối. Với multipart, mỗi phần là một request riêng, nên client cần xin URL mới cho các phần còn lại 💭.
- *Hỏi dồn:* "Đặt hạn dài cho chắc?" → URL là bearer token, dùng được nhiều lần tới khi hết hạn. Hạn ngắn và xin lại khi cần thì an toàn hơn.

**H3. Phục vụ ảnh cho người xem thế nào?**
Ảnh công khai: qua CDN, khóa đổi theo phiên bản để cache lâu. Ảnh riêng tư: presigned GET ngắn hạn hoặc URL có chữ ký của CDN. Tạo sẵn vài kích cỡ, hoặc biến đổi theo yêu cầu có cache. Phía trình duyệt (`srcset`, định dạng ảnh) xem [hieu-nang.md mục 7](hieu-nang.md#7-ảnh-và-font).
- *Hỏi dồn:* "Tạo sẵn hay biến đổi theo yêu cầu?" → Tạo sẵn: đọc rẻ, tốn lưu trữ, thêm kích cỡ mới phải chạy lại. Theo yêu cầu: linh hoạt, lần đầu chậm, cần cache tốt 💭.

### Bẫy và đánh đổi

- **Khóa object do client đặt**: ghi đè lẫn nhau, đoán được đường dẫn.
- **Presigned URL hạn dài**: bearer token lộ ra là dùng lại được.
- **Presigned PUT không giới hạn kích thước**: dùng POST policy với `content-length-range`.
- **Worker ghi vào bucket kích hoạt chính nó**: vòng lặp.
- **Tin event notification giao đúng một lần**: tài liệu chỉ hứa ít nhất một lần, có thể trễ cả phút.
- **Không dọn multipart bỏ dở**: các phần đã tải vẫn chiếm dung lượng 💭.

### Đọc sâu

- [Amazon S3, Download and upload objects with presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html)
- [Amazon S3, Multipart upload limits](https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html) · [POST Policy](https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-HTTPPOSTConstructPolicy.html)
- [Amazon S3, Event Notifications](https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html) · [Data consistency model](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html#ConsistencyModel)

---

## 10. Multi-region và độ trễ

### Cốt lõi

Chạy nhiều region (vùng địa lý) vì hai lý do chính: **độ trễ** (người dùng ở xa máy chủ phải chịu thời gian khứ hồi mạng lớn, không tối ưu code nào bù được) và **chịu lỗi** (cả một region gặp sự cố). Có khi còn vì **yêu cầu pháp lý** về nơi lưu dữ liệu. Cái giá: dữ liệu phải đồng bộ qua khoảng cách xa, và theo PACELC, chờ đồng bộ xa là chờ lâu.

Các mô hình từ đơn giản tới khó 💭:
- **Một region cộng CDN toàn cầu**: nội dung tĩnh và cache được thì gần người dùng, ghi và dữ liệu động vẫn về một nơi. Đủ cho rất nhiều sản phẩm.
- **Active-passive**: region chính phục vụ, region phụ nhận bản sao và chờ chuyển đổi khi sự cố. Chốt hai con số: **RPO** (chấp nhận mất bao nhiêu dữ liệu, phụ thuộc độ trễ replication) và **RTO** (mất bao lâu để chạy lại).
- **Đọc ở nhiều region, ghi về một region**: bản sao đọc ở mỗi region, ghi đi xa. Phải xử lý read your writes xuyên vùng.
- **Active-active**: mỗi region nhận ghi. Nhanh nhất cho người dùng nhưng phải giải xung đột khi hai region cùng sửa một bản ghi. Thường chia dữ liệu theo **region nhà** (dữ liệu của user thuộc một region) để tránh xung đột.

Định tuyến người dùng tới region gần: DNS theo vị trí địa lý hoặc anycast. Khi một region chết, chuyển hướng bằng DNS còn phụ thuộc TTL của bản ghi DNS và cache ở resolver, client 💭.

**Độ trễ tính theo số vòng khứ hồi.** Mỗi lần gọi đi xa là một RTT. Một trang cần nhiều lần gọi tuần tự tới region xa thì độ trễ nhân lên. Ví dụ **với số giả định**: RTT tới region xa 150 ms, trang gọi 4 API tuần tự thì riêng mạng đã 600 ms; gộp thành 1 lượt qua BFF đặt cùng region với service thì còn khoảng 150 ms cộng thời gian xử lý. Vì vậy: gộp request, đặt service gần dữ liệu của nó, tránh chuỗi gọi xuyên vùng trong một request 💭.

### Sơ đồ

```mermaid
flowchart TD
  U1["Người dùng châu Á"] --> DNS["DNS theo vị trí hoặc anycast"]
  U2["Người dùng châu Âu"] --> DNS
  DNS --> SA
  DNS --> SB
  subgraph A["Region A: nhà của user châu Á"]
    SA["Service"] --> DA[("Primary cho dữ liệu vùng A")]
  end
  subgraph B["Region B: nhà của user châu Âu"]
    SB["Service"] --> DBB[("Primary cho dữ liệu vùng B")]
  end
  DA -. "bản sao bất đồng bộ để dự phòng" .-> DBB
  DBB -. "bản sao bất đồng bộ để dự phòng" .-> DA
```

### Tình huống thực chiến

**Mở rộng sang thị trường ở châu lục khác, người dùng ở đó than trang chậm dù CDN đã bật.**

- **Đo.** RUM theo quốc gia: TTFB và thời gian từng API. Trace phân tán của một lần tải trang: phần lớn thời gian là chờ mạng giữa client và region gốc, có 4 API gọi tuần tự.
- **Khoanh vùng.** CDN chỉ cache phần tĩnh. Các API cá nhân hóa đều về region gốc, mỗi lượt chịu một RTT xa. Trang gọi API nối đuôi nhau (waterfall).
- **Sửa.** Bước 1, rẻ: gộp các API vào một lượt qua BFF, bắt đầu tải dữ liệu song song sớm hơn (phía client xem [fe-system-design.md](fe-system-design.md)). Bước 2: thêm bản sao đọc ở region mới cho dữ liệu ít đổi. Bước 3, chỉ khi cần: dữ liệu người dùng có region nhà, ghi tại chỗ 💭.
- **Kiểm lại.** RUM theo quốc gia sau từng bước, p75 và p95. Theo dõi replication lag giữa các region và lỗi read your writes.

### Câu hỏi hay gặp

**H1. RPO và RTO khác nhau thế nào?**
RPO: lượng dữ liệu tối đa chấp nhận mất, tính bằng thời gian (mất tối đa 5 phút dữ liệu). RTO: thời gian tối đa để hệ thống chạy lại. Replication bất đồng bộ cho RPO lớn hơn 0, đồng bộ xuyên vùng cho RPO gần 0 nhưng mỗi lần ghi chịu thêm RTT xa.
- *Hỏi dồn:* "Có cần RPO bằng 0 cho mọi thứ?" → Không. Giao dịch tiền cần, log hoạt động thì không 💭.

**H2. Active-active gặp vấn đề gì?**
Hai region cùng sửa một bản ghi thì phải giải xung đột: ghi sau thắng (mất ghi), gộp theo kiểu dữ liệu (CRDT), hoặc tránh xung đột bằng cách mỗi bản ghi có một region sở hữu 💭.
- *Hỏi dồn:* "Người dùng đi du lịch sang vùng khác?" → Vẫn ghi về region nhà, chấp nhận độ trễ cao hơn, hoặc chuyển nhà có kiểm soát 💭.

**H3. Chuyển vùng khi sự cố có đơn giản là đổi DNS?**
Không chỉ vậy: phải nâng bản sao thành primary, chặn region cũ ghi tiếp khi nó sống lại (tránh hai primary), và resolver hay client có thể còn cache DNS cũ một thời gian 💭.
- *Hỏi dồn:* "Diễn tập thế nào?" → Diễn tập chuyển vùng định kỳ trên môi trường giống thật, đo RTO thật 💭.

### Bẫy và đánh đổi

- **Multi-region khi chưa cần**: chi phí và độ phức tạp gấp nhiều lần, trong khi CDN và gộp request đã giải phần lớn độ trễ 💭.
- **Chuỗi gọi xuyên vùng** trong một request: độ trễ cộng dồn theo số RTT.
- **Hai primary sau failover** (split brain): dữ liệu phân nhánh.
- **Quên dữ liệu phụ**: cache, queue, object storage cũng cần chiến lược vùng 💭.
- **Không diễn tập**: kế hoạch chuyển vùng chưa từng chạy thì RTO chỉ là ước đoán 💭.

### Đọc sâu

- [Abadi, PACELC](https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf)
- [PostgreSQL, Log-Shipping Standby Servers](https://www.postgresql.org/docs/current/warm-standby.html)

---

## 11. Observability và SLO, SLI, error budget

### Cốt lõi

**Observability** dựa trên ba loại tín hiệu: **log** (sự kiện rời rạc có ngữ cảnh), **metric** (số đo theo thời gian, rẻ để lưu và cảnh báo), **trace** (đường đi của một request qua nhiều service, mỗi chặng là một span). Then chốt để chúng dùng được cùng nhau là **một mã định danh request** (trace id) đi từ client qua mọi service và vào mọi dòng log. Phía client (RUM, error tracking) xem [fe-system-design.md mục 16](fe-system-design.md#16-observability-logging-rum-error-tracking).

Theo Google SRE Book:
- **SLI** (Service Level Indicator): một số đo định lượng được định nghĩa cẩn thận về một khía cạnh của mức dịch vụ, ví dụ tỉ lệ request thành công, độ trễ p99.
- **SLO** (Service Level Objective): giá trị mục tiêu hoặc khoảng mục tiêu cho một SLI.
- **SLA** (Service Level Agreement): hợp đồng với người dùng, kèm hậu quả khi đạt hoặc trượt SLO.
- SRE Book thích dùng **percentile** hơn trung bình, vì trung bình che mất đuôi độ trễ. Đòi đạt SLO 100% thời gian là vừa không thực tế vừa không đáng mong muốn.

**Error budget** là phần không tin cậy được phép, tức khoảng cách giữa 100% và SLO. Trong SRE Book, còn ngân sách thì được phát hành; ngân sách cạn thì tạm dừng phát hành để đầu tư vào độ tin cậy. Tính nhanh (chỉ là phép nhân): cửa sổ 30 ngày có 43.200 phút. SLO 99,9% cho phép khoảng **43,2 phút** xấu, 99,99% còn khoảng **4,32 phút**. Mỗi số 9 thêm vào làm ngân sách nhỏ đi 10 lần, nên chọn SLO theo nhu cầu người dùng chứ không theo "càng cao càng tốt" 💭.

Với frontend senior, điểm đáng nói 💭: **đo SLI ở chỗ gần người dùng nhất có thể**. Server báo 99,99% thành công nhưng người dùng vẫn lỗi vì CDN, DNS, JavaScript hỏng. SLI tốt cho một luồng quan trọng thường kết hợp số đo server và RUM.

### Sơ đồ

```mermaid
flowchart LR
  C["Client: RUM, lỗi JS, gắn trace id vào request"] --> G["Gateway: metric request, mã lỗi, độ trễ"]
  G --> S1["Service A: span, log có trace id"]
  S1 --> S2["Service B: span, log có trace id"]
  S2 --> DB[("DB: log truy vấn chậm")]
  G --> M["Kho metric"]
  S1 --> T["Kho trace"]
  S1 --> L["Kho log"]
  M --> SLO["Bảng SLO: SLI so với mục tiêu, tốc độ đốt ngân sách"]
  SLO --> AL["Cảnh báo khi đốt nhanh"]
```

### Tình huống thực chiến

**Dashboard server toàn màu xanh, nhưng bộ phận hỗ trợ nhận nhiều phàn nàn "không thanh toán được".**

- **Đo.** RUM và error tracking phía client cho luồng thanh toán: tỉ lệ người bấm "Thanh toán" mà không tới trang thành công. Đối chiếu với metric server của endpoint thanh toán.
- **Khoanh vùng.** Request không bao giờ tới server: một bản deploy frontend làm script thanh toán lỗi trên một nhóm trình duyệt. SLI hiện tại chỉ đo ở server nên không thấy.
- **Sửa.** Định nghĩa SLI theo hành trình người dùng: "tỉ lệ phiên bắt đầu thanh toán và hoàn tất trong 30 giây", đo cả ở client. Gắn trace id từ client vào request để nối lỗi client với trace server. Cảnh báo theo **tốc độ đốt error budget** thay vì ngưỡng tĩnh 💭.
- **Kiểm lại.** Diễn tập: tiêm lỗi JS vào bản canary, cảnh báo phải kêu trong vài phút. Rà lại SLO định kỳ với sản phẩm.

### Câu hỏi hay gặp

**H1. SLI, SLO, SLA khác nhau thế nào?**
SLI là số đo (tỉ lệ thành công, độ trễ p99). SLO là mục tiêu cho số đo đó. SLA là hợp đồng với khách kèm hậu quả. SLO nội bộ thường đặt chặt hơn SLA để có khoảng đệm 💭.
- *Hỏi dồn:* "Vì sao dùng p99 không dùng trung bình?" → SRE Book: trung bình che đuôi độ trễ và che cả thay đổi ở đuôi.

**H2. Error budget dùng để làm gì?**
Để biến độ tin cậy thành quyết định: còn ngân sách thì được phát hành và thử nghiệm, cạn thì tạm dừng phát hành để sửa độ tin cậy (SRE Book). Nó cũng là lý do không đặt SLO 100%.
- *Hỏi dồn:* "SLO 99,9% trên 30 ngày được phép bao nhiêu phút xấu?" → 43.200 phút × 0,1% = 43,2 phút.

**H3. Trace phân tán giúp gì mà log không giúp được?**
Trace cho thấy thời gian từng chặng của một request đi qua nhiều service, nên thấy ngay chặng nào chậm. Log rời rạc thì phải tự ghép, và chỉ ghép được nếu có chung trace id 💭.
- *Hỏi dồn:* "Trace mọi request có tốn kém không?" → Có, nên lấy mẫu; giữ nhiều hơn cho request lỗi hoặc chậm 💭.

### Bẫy và đánh đổi

- **Chỉ đo ở server**: bỏ sót lỗi ở CDN, DNS, JavaScript.
- **Dùng trung bình** cho độ trễ: che đuôi.
- **SLO quá cao**: ngân sách quá nhỏ, không phát hành được gì 💭.
- **Cảnh báo theo nguyên nhân** (CPU cao) thay vì triệu chứng người dùng thấy: nhiều cảnh báo giả 💭.
- **Log không có trace id**: không nối được các mảnh của một sự cố.
- **Metric có nhãn phân tán cao** (user id làm nhãn): làm nổ kho metric 💭.

### Đọc sâu

- [Google SRE Book, Service Level Objectives](https://sre.google/sre-book/service-level-objectives/)
- [Google SRE Book, Embracing Risk](https://sre.google/sre-book/embracing-risk/)

---

## 12. Bài mẫu: URL shortener

### Yêu cầu

- **Chức năng:** tạo link ngắn từ URL dài (có thể tự đặt alias), truy cập link ngắn thì chuyển hướng tới URL gốc, có hạn dùng tùy chọn, thống kê lượt click cơ bản.
- **Phi chức năng:** chuyển hướng nhanh (đây là đường nóng), sẵn sàng cao cho đọc, link ngắn không đoán được hàng loạt, không bao giờ trỏ nhầm sang URL của người khác.
- **Ngoài phạm vi:** tài khoản doanh nghiệp, tên miền riêng.

### Ước lượng (mọi số là giả định)

- 100 triệu link mới mỗi tháng: 10⁸ ÷ (30 × 86.400) ≈ **39 ghi/giây**.
- Tỉ lệ đọc/ghi giả định 100:1 → khoảng **3.900 chuyển hướng/giây** trung bình, hệ số đỉnh 3 thì khoảng 12.000/giây.
- Lưu 5 năm: 10⁸ × 12 × 5 = **6×10⁹ link**. Mỗi bản ghi giả định 500 byte → khoảng **3 TB**, chưa tính bản sao.
- Độ dài mã: bảng chữ base62 (a–z, A–Z, 0–9). 62⁶ ≈ 5,7×10¹⁰, 62⁷ ≈ 3,5×10¹². Cả hai đều lớn hơn 6×10⁹, nhưng 7 ký tự cho khoảng trống rộng hơn nhiều, giảm xác suất va chạm khi sinh ngẫu nhiên và khó dò hơn.

Kết luận: ghi rất ít, đọc nhiều và đọc theo khóa. Đây là bài về **cache và sinh mã duy nhất**, không phải bài về khả năng ghi.

### API và data model

```http
POST /api/links          { "url": "...", "alias": "tuy-chon", "expiresAt": "..." }  → 201 { "code": "aZ3kQ9x" }
GET  /{code}             → 301 hoặc 302, Location: URL gốc
GET  /api/links/{code}/stats
```

Bảng `links(code PK, long_url, owner_id, created_at, expires_at)`. Truy vấn nóng duy nhất là tra theo `code`, nên mọi kho key-value hay DB quan hệ có chỉ mục khóa chính đều hợp. Shard (nếu cần) theo `code`.

### Kiến trúc

```mermaid
flowchart LR
  U["Trình duyệt"] --> CDN["CDN hoặc edge: cache chuyển hướng phổ biến"]
  CDN --> R["Redirect service"]
  R --> C["Cache: code tới long_url"]
  C -->|"trượt"| DB[("Kho links theo code")]
  R --> Q["Queue sự kiện click"]
  Q --> AGG["Worker tổng hợp thống kê"]
  AGG --> ADB[("Kho thống kê")]
  W["Web tạo link"] --> CR["Create service"]
  CR --> IDG["Sinh mã: bộ đếm theo khối hoặc ngẫu nhiên"]
  CR --> DB
```

### Đào sâu

**Sinh mã duy nhất** có ba cách 💭:
- **Băm URL rồi cắt ngắn**: cùng URL ra cùng mã, nhưng cắt ngắn thì va chạm, phải kiểm và xử lý.
- **Ngẫu nhiên 7 ký tự**: ghi với điều kiện "chưa tồn tại" (ràng buộc unique), trùng thì sinh lại. Đơn giản, không dò được theo thứ tự.
- **Bộ đếm rồi mã hóa base62**: không bao giờ trùng. Để không có một bộ đếm làm nút cổ chai, mỗi instance xin trước một **khối số** (ví dụ 1.000 số) từ kho trung tâm rồi tự cấp trong khối. Nhược điểm: mã tăng dần, đoán được link kế tiếp, nên thường xáo trộn thêm.

**301 hay 302.** RFC 9110: 301 "heuristically cacheable", tức trình duyệt và proxy được cache dù không có header cache rõ ràng. 302 thì không có quy định đó. Hệ quả: 301 giảm tải cho server nhưng trình duyệt có thể không quay lại, nên **mất số liệu click** và không đổi đích được. Muốn thống kê thì 302 (hoặc 301 kèm `Cache-Control` ngắn), muốn rẻ nhất thì 301 💭.

**Thống kê click** không nằm trên đường chuyển hướng: ghi sự kiện vào queue rồi trả chuyển hướng ngay, worker tổng hợp sau. Mất vài sự kiện chấp nhận được thì có thể ghi bất đồng bộ không chờ xác nhận 💭.

### Câu hỏi hay gặp

**H1. Hai người rút gọn cùng một URL có nhận cùng mã không?**
Tùy yêu cầu. Cùng mã tiết kiệm chỗ nhưng lộ việc người khác đã rút gọn URL đó và không gắn được thống kê, hạn dùng riêng. Thường mỗi lần tạo là một mã mới, trừ khi cùng chủ sở hữu 💭.
- *Hỏi dồn:* "Alias tự đặt trùng thì sao?" → Ràng buộc unique trên `code`, trả 409 cho client gợi ý alias khác.

**H2. Chặn lạm dụng (link lừa đảo, spam tạo link) thế nào?**
Rate limit theo người dùng hay IP ở endpoint tạo (mục 8), kiểm URL đích với danh sách độc hại khi tạo và định kỳ, trang cảnh báo trung gian cho link bị gắn cờ 💭.
- *Hỏi dồn:* "Link đã hết hạn?" → Trả 404 hoặc 410, và không cache chuyển hướng lâu hơn hạn của link.

### Đánh đổi

- 301 rẻ nhưng mất thống kê và khó đổi đích. 302 tốn tải hơn nhưng kiểm soát được.
- Mã ngẫu nhiên khó dò nhưng cần kiểm va chạm. Bộ đếm không va chạm nhưng dò được nếu không xáo trộn.
- Cache ở edge giảm độ trễ nhưng xóa hoặc đổi link phải purge.

### Đọc sâu

- [RFC 9110, mục 15.4: Redirection 3xx](https://www.rfc-editor.org/rfc/rfc9110.html)
- [RFC 6585, 429](https://www.rfc-editor.org/rfc/rfc6585.html)

---

## 13. Bài mẫu: news feed

Phía client (infinite scroll, virtualization, cache phía client) xem [fe-system-design.md mục 2](fe-system-design.md#2-bài-mẫu-news-feed-và-infinite-scroll). Ở đây là phía hệ thống.

### Yêu cầu

- **Chức năng:** đăng bài, theo dõi người khác, xem feed gồm bài của người mình theo dõi, mới nhất trước, phân trang.
- **Phi chức năng:** đọc feed nhanh (đọc nhiều hơn ghi rất nhiều), bài mới xuất hiện trong vài giây là được (eventual), người đăng phải thấy ngay bài của chính mình (read your writes).

### Ước lượng (mọi số là giả định)

- 100 triệu DAU, mỗi người mở feed 10 lần/ngày: 10⁹ ÷ 86.400 ≈ **11.600 đọc feed/giây**.
- 1/5 người dùng đăng 1 bài/ngày: 2×10⁷ bài/ngày ≈ **230 bài/giây**.
- Trung bình 200 người theo dõi mỗi tài khoản: fan-out khi ghi là 2×10⁷ × 200 = 4×10⁹ lần chèn/ngày ≈ **46.000 lần chèn/giây**.
- Mỗi feed giữ 500 id bài × 8 byte, cho 10⁸ người: khoảng **400 GB** cho riêng danh sách id, vừa với một cụm cache.

Kết luận: đọc feed là đường nóng, nên chuẩn bị sẵn feed. Ghi bài ít nhưng khuếch đại thành fan-out lớn, và phân bố người theo dõi rất lệch.

### API và data model

```http
POST /api/posts                         { "text": "...", "mediaIds": [] }
GET  /api/feed?cursor=<opaque>&limit=20 → { "items": [...], "nextCursor": "..." }
POST /api/users/{id}/follow
```

Bảng `posts(post_id, author_id, created_at, ...)`, `follows(follower_id, followee_id)`. Feed đã chuẩn bị: danh sách id bài theo người dùng trong cache. `post_id` nên sắp được theo thời gian để cursor đơn giản 💭.

### Kiến trúc

```mermaid
flowchart TD
  A["Người đăng"] --> PS["Post service"]
  PS --> PDB[("Kho bài viết")]
  PS --> Q["Queue: PostCreated"]
  Q --> FO["Fan-out worker"]
  FO --> FG[("Đồ thị theo dõi")]
  FO -->|"tài khoản thường: đẩy id vào feed từng follower"| FC["Feed cache theo user"]
  R["Người đọc"] --> FS["Feed service"]
  FS --> FC
  FS -->|"gộp lúc đọc bài của tài khoản lớn đang theo dõi"| PDB
  FS --> HC["Cache nội dung bài theo id"]
  HC -->|"trượt"| PDB
```

### Đào sâu

**Fan-out khi ghi (push) hay khi đọc (pull)** 💭:
- **Khi ghi**: đăng bài thì chèn id vào feed của từng người theo dõi. Đọc cực rẻ (một lần lấy danh sách). Nhưng tài khoản có hàng chục triệu người theo dõi thì một bài là hàng chục triệu lần chèn, và lãng phí cho người không đăng nhập.
- **Khi đọc**: lúc mở feed mới gom bài mới nhất từ mọi người mình theo dõi rồi trộn. Ghi rẻ, nhưng đọc đắt và chậm khi theo dõi nhiều người.
- **Lai**: tài khoản thường fan-out khi ghi, tài khoản lớn (vượt một ngưỡng người theo dõi) thì gộp lúc đọc. Người không hoạt động lâu không được fan-out, feed dựng lại khi họ quay lại.

**Phân trang**: dùng cursor (id hoặc thời điểm của bài cuối), không dùng offset, vì bài mới chèn lên đầu làm offset trượt, gây trùng hoặc sót bài.

**Read your writes cho người đăng**: feed của chính người đăng được ghi đồng bộ, hoặc client chèn bài vừa đăng lên đầu từ response của POST 💭.

### Câu hỏi hay gặp

**H1. Vì sao không fan-out khi ghi cho tất cả?**
Phân bố người theo dõi lệch: vài tài khoản có số người theo dõi lớn hơn trung bình hàng nghìn lần. Một bài của họ tạo một đợt ghi khổng lồ, làm trễ fan-out cho mọi người khác. Lai hai cách giới hạn được chi phí đó 💭.
- *Hỏi dồn:* "Ngưỡng tài khoản lớn đặt thế nào?" → Đo chi phí fan-out và độ trễ đọc, chọn ngưỡng cân bằng. Không có số chung 💭.

**H2. Xếp hạng feed (không theo thời gian) làm thế nào?**
Tách hai bước: lấy ứng viên (từ feed đã chuẩn bị) rồi xếp hạng bằng một service riêng. Cursor khi đó phải mã hóa trạng thái xếp hạng hoặc chụp lại danh sách cho phiên 💭.
- *Hỏi dồn:* "Bài bị xóa đã nằm trong feed nhiều người?" → Lúc đọc, lọc bằng cache nội dung bài (bài xóa thì bỏ), không cần xóa khỏi từng feed ngay.

### Đánh đổi

- Push: đọc rẻ, ghi khuếch đại. Pull: ghi rẻ, đọc đắt. Lai: phức tạp hơn nhưng giới hạn được cả hai.
- Feed chuẩn bị sẵn tốn bộ nhớ cache, đổi lại độ trễ đọc thấp.
- Eventual consistency cho người theo dõi, read your writes cho người đăng.

### Đọc sâu

- [Kafka, Introduction: khóa và partition](https://kafka.apache.org/intro)
- [Azure Architecture Center, Cache-Aside](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside)

---

## 14. Bài mẫu: chat

Phía client (trạng thái gửi, optimistic, kết nối lại ở trình duyệt) xem [fe-system-design.md mục 4](fe-system-design.md#4-bài-mẫu-chat-realtime).

### Yêu cầu

- **Chức năng:** chat 1-1 và nhóm (giới hạn số thành viên), lịch sử tin, trạng thái đã gửi và đã đọc, trạng thái online, thông báo đẩy khi offline.
- **Phi chức năng:** độ trễ gửi-nhận thấp khi cả hai online, **không mất tin**, thứ tự tin trong một cuộc trò chuyện nhất quán với mọi người, không trùng tin khi client gửi lại.

### Ước lượng (mọi số là giả định)

- 50 triệu DAU, mỗi người gửi 40 tin/ngày: 2×10⁹ tin/ngày ≈ **23.000 tin/giây**.
- Mỗi tin 200 byte: khoảng **400 GB/ngày**, khoảng **146 TB/năm** chưa tính bản sao.
- Giả định 20% DAU online cùng lúc lúc đỉnh: **10 triệu kết nối**. Giả định mỗi gateway giữ 100.000 kết nối: khoảng **100 gateway** (con số này phải đo bằng load test thật).

Kết luận: ghi nhiều và liên tục, nên kho tin phải scale ghi tốt và shard theo cuộc trò chuyện. Số kết nối lớn cần lớp gateway riêng (mục 7).

### API và data model

- Gửi tin: qua WebSocket hoặc HTTP, kèm `client_msg_id` (client sinh, dùng để chống trùng).
- Nhận tin: đẩy qua WebSocket. Lịch sử: `GET /api/conversations/{id}/messages?before=<seq>&limit=50`.
- Bảng `messages(conversation_id, seq, sender_id, client_msg_id, body, created_at)`, khóa `(conversation_id, seq)`, ràng buộc unique `(conversation_id, sender_id, client_msg_id)`. Shard theo `conversation_id` (mục 5).
- `seq` tăng dần trong mỗi cuộc trò chuyện, do server cấp: đây là thứ tự chuẩn, không dùng đồng hồ client.

### Kiến trúc

```mermaid
sequenceDiagram
  participant A as Client A
  participant GA as Gateway của A
  participant CS as Chat service
  participant DB as Kho tin
  participant BUS as Bus
  participant GB as Gateway của B
  participant B as Client B
  participant P as Push worker
  A->>GA: gửi tin, client_msg_id
  GA->>CS: chuyển tiếp
  CS->>DB: INSERT, cấp seq, unique theo client_msg_id
  DB-->>CS: seq 57
  CS-->>A: ack, seq 57
  CS->>BUS: phát tin seq 57 cho cuộc trò chuyện
  BUS->>GB: tin seq 57
  GB->>B: đẩy tin
  B->>GB: đã nhận seq 57
  CS->>P: B offline thì gửi thông báo đẩy
```

### Đào sâu

**Không mất, không trùng, đúng thứ tự** là cốt lõi của bài:
- **Không mất**: lưu tin bền vững *trước* khi ack cho người gửi và trước khi phát. Người nhận nối lại thì kéo bù từ `seq` cuối đã thấy.
- **Không trùng**: client gửi lại (vì không nhận ack) cùng `client_msg_id`, ràng buộc unique làm lần thứ hai trả lại tin đã có thay vì tạo tin mới.
- **Thứ tự**: `seq` do server cấp theo cuộc trò chuyện. Cấp tuần tự trong một cuộc trò chuyện là điểm tuần tự hóa, nên nhóm cực đông có thể thành điểm nóng 💭.

**Trạng thái online** thay đổi rất nhiều và không cần chính xác tuyệt đối: lưu trong cache với TTL làm mới bằng heartbeat, chỉ phát thay đổi cho những người đang mở cuộc trò chuyện liên quan, không phát cho toàn bộ danh bạ 💭.

**Đã đọc trong nhóm**: lưu "seq đã đọc tới đâu" theo từng thành viên thay vì đánh dấu từng tin 💭.

### Câu hỏi hay gặp

**H1. Vì sao không dùng thời gian client để sắp tin?**
Đồng hồ các máy lệch nhau, và client có thể sai giờ. Seq do server cấp theo cuộc trò chuyện cho một thứ tự mà mọi người cùng thấy. Thời gian chỉ để hiển thị.
- *Hỏi dồn:* "Tin hiện ở client trước khi có seq?" → Hiển thị optimistic với trạng thái đang gửi, khi ack về thì đặt lại đúng vị trí theo seq.

**H2. Mã hóa đầu-cuối làm thay đổi gì?**
Server không đọc được nội dung, nên không tìm kiếm và kiểm duyệt phía server được, thông báo đẩy không chứa nội dung, nhóm đông thì quản lý khóa phức tạp. Kiến trúc chuyển tin giữ nguyên, nội dung là blob mờ 💭.
- *Hỏi dồn:* "Đồng bộ lịch sử sang thiết bị mới?" → Phải có cơ chế chuyển khóa giữa thiết bị. Đây là chủ đề riêng, nói rõ là ngoài phạm vi nếu đề không yêu cầu 💭.

### Đánh đổi

- Lưu trước rồi phát: thêm độ trễ một lần ghi, đổi lại không mất tin.
- Seq theo cuộc trò chuyện: thứ tự rõ ràng, nhưng là điểm tuần tự hóa cho nhóm rất đông.
- Online xấp xỉ: rẻ hơn rất nhiều so với chính xác tuyệt đối.

### Đọc sâu

- [RFC 6455, WebSocket](https://www.rfc-editor.org/rfc/rfc6455.html)
- [Redis Pub/Sub, delivery semantics](https://redis.io/docs/latest/develop/pubsub/)

---

## 15. Bài mẫu: upload và xử lý ảnh, video

Phía client (hiển thị ảnh, gallery) xem [fe-system-design.md mục 8](fe-system-design.md#8-bài-mẫu-image-carousel-và-media-gallery).

### Yêu cầu

- **Chức năng:** người dùng tải video hoặc ảnh lên, hệ thống tạo các phiên bản phù hợp (kích cỡ ảnh, nhiều mức chất lượng video), người xem phát video thích ứng theo mạng.
- **Phi chức năng:** tải lên chịu được mạng chập chờn (tiếp tục được), xử lý xong trong vài phút là được, phát mượt ở nhiều mức băng thông, chi phí lưu trữ và băng thông hợp lý.

### Ước lượng (mọi số là giả định)

- 500.000 video tải lên mỗi ngày, trung bình 100 MB: **50 TB/ngày** dữ liệu gốc.
- Băng thông vào: 5×10¹³ byte ÷ 86.400 ≈ **580 MB/s**, khoảng **4,6 Gbps** trung bình.
- Mỗi video giả định ra 4 mức chất lượng, tổng dung lượng bản chuyển mã giả định bằng khoảng 1 lần bản gốc: thêm khoảng 50 TB/ngày.

Kết luận: không có byte nào nên đi qua API service. Chuyển mã là việc nặng CPU, chạy theo lô, nên cần queue và đội worker co giãn. Phần phát là bài toán CDN.

### Kiến trúc

```mermaid
flowchart TD
  C["Client"] -->|"1. xin phiên tải lên"| API["Upload API"]
  API --> MDB[("Metadata: video_id, trạng thái")]
  API -->|"2. presigned URL cho từng phần"| C
  C -->|"3. tải multipart trực tiếp"| RAW[("Bucket gốc, private")]
  RAW -->|"4. event, ít nhất một lần"| Q["Queue việc chuyển mã"]
  Q --> TW["Worker chuyển mã, co giãn theo độ dài queue"]
  TW --> OUT[("Bucket kết quả: các mức chất lượng, playlist")]
  TW --> MDB
  OUT --> CDN["CDN"]
  V["Người xem"] -->|"tải playlist, rồi từng đoạn"| CDN
  TW -->|"xong"| N["Thông báo cho người tải lên"]
```

```mermaid
stateDiagram-v2
  [*] --> DangTai: tạo phiên tải lên
  DangTai --> DaTai: hoàn tất multipart
  DangTai --> BoDo: quá hạn, lifecycle dọn
  DaTai --> DangXuLy: worker nhận việc
  DangXuLy --> SanSang: mọi mức chất lượng xong
  DangXuLy --> Loi: lỗi sau nhiều lần thử
  Loi --> DangXuLy: thử lại thủ công
  SanSang --> [*]
```

### Đào sâu

**Tải lên tiếp tục được**: multipart upload của S3 chia file thành phần 5 MiB tới 5 GiB, tối đa 10.000 phần. Client tải song song vài phần, phần lỗi thì tải lại riêng phần đó. Mỗi phần cần presigned URL riêng; URL hết hạn thì client xin URL mới cho phần còn lại. Lưu danh sách phần đã xong để tiếp tục sau khi tải lại trang 💭.

**Phát thích ứng**: video được chia thành đoạn ngắn ở nhiều mức chất lượng. Với HLS (RFC 8216), một **multivariant playlist** trỏ tới các **variant stream** ở các bitrate khác nhau, mỗi variant là một **media playlist** liệt kê các đoạn. RFC 8216 nói client nên chuyển giữa các variant để thích ứng với điều kiện mạng. Vì mỗi đoạn là một file tĩnh qua HTTP, CDN cache được rất tốt.

**Xử lý bất đồng bộ và idempotent**: event S3 có thể tới hai lần, nên worker kiểm trạng thái trước khi làm (chỉ xử lý nếu `DaTai`), và ghi kết quả vào khóa xác định theo `video_id` để chạy lại không sinh rác. Video dài có thể chia thành đoạn để chuyển mã song song trên nhiều worker 💭.

### Câu hỏi hay gặp

**H1. Người dùng đóng trình duyệt giữa lúc tải?**
Phiên multipart vẫn còn ở server với các phần đã xong. Client lưu `upload_id` và danh sách phần (ví dụ IndexedDB), mở lại thì hỏi server các phần đã có và tải tiếp. Phiên bỏ dở quá lâu thì lifecycle dọn 💭.
- *Hỏi dồn:* "Có giới hạn kích thước không?" → Kiểm ở bước xin phiên tải lên (kích thước khai báo, quota người dùng) và kiểm lại kích thước thật sau khi hoàn tất 💭.

**H2. Vì sao không chuyển mã ngay lúc tải lên?**
Chuyển mã nặng và lâu, giữ request mở thì timeout và không co giãn được. Queue cho phép hấp thụ đỉnh tải và thêm worker theo độ dài hàng đợi 💭.
- *Hỏi dồn:* "Người dùng muốn xem ngay?" → Ưu tiên tạo một mức chất lượng thấp trước để có thể phát sớm, các mức cao làm sau 💭.

### Đánh đổi

- Nhiều mức chất lượng: phát mượt hơn nhưng tốn CPU chuyển mã và dung lượng.
- Chuyển mã trước tất cả hay theo nhu cầu: video ít người xem có thể chỉ cần vài mức 💭.
- Bucket gốc private và tách bucket kết quả: an toàn hơn, tránh vòng lặp event.

### Đọc sâu

- [Amazon S3, Multipart upload limits](https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html) · [Presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html)
- [RFC 8216, HTTP Live Streaming](https://www.rfc-editor.org/rfc/rfc8216.html)

---

## 16. Bài mẫu: notification system

### Yêu cầu

- **Chức năng:** các service khác gửi thông báo tới người dùng qua nhiều kênh (trong ứng dụng, web push, mobile push, email, SMS), người dùng chọn nhận kênh nào, loại nào, giờ yên lặng.
- **Phi chức năng:** không gửi trùng, không gửi cho người đã tắt, thông báo khẩn (OTP, bảo mật) đi nhanh và không bị thông báo marketing làm nghẽn, chịu được nhà cung cấp bên ngoài chậm hoặc lỗi.

### Ước lượng (mọi số là giả định)

- 10 triệu người dùng, trung bình 5 thông báo/người/ngày: 5×10⁷/ngày ≈ **580/giây** trung bình.
- Một chiến dịch marketing gửi 10 triệu thông báo trong 1 giờ: khoảng **2.800/giây**, gấp gần 5 lần trung bình.

Kết luận: tải trung bình không lớn, nhưng có **đợt dồn lớn** và phụ thuộc nhà cung cấp ngoài có giới hạn tốc độ riêng. Đây là bài về **hàng đợi tách theo độ ưu tiên và theo kênh**, idempotency, và tôn trọng tùy chọn người dùng.

### Kiến trúc

```mermaid
flowchart TD
  SVC["Service nghiệp vụ"] -->|"gửi sự kiện, idempotency key"| NAPI["Notification API"]
  NAPI --> DEDUP[("Bảng đã nhận: unique theo idempotency key")]
  NAPI --> PREF["Kiểm tùy chọn, giờ yên lặng, gộp"]
  PREF --> QH["Queue ưu tiên cao: OTP, bảo mật"]
  PREF --> QL["Queue thường: marketing, gợi ý"]
  QH --> WP["Worker push"]
  QH --> WS["Worker SMS"]
  QL --> WP
  QL --> WE["Worker email"]
  WP --> PUSH["Dịch vụ push của trình duyệt, hệ điều hành"]
  WE --> ESP["Nhà cung cấp email"]
  WS --> SMS["Nhà cung cấp SMS"]
  WP --> LOG[("Nhật ký gửi, trạng thái")]
  QL -. "lỗi nhiều lần" .-> DLQ["Dead-letter queue"]
```

### Đào sâu

**Tách hàng đợi theo ưu tiên và theo kênh** 💭: OTP không được nằm sau 10 triệu email marketing. Mỗi kênh có worker riêng và rate limit riêng theo giới hạn của nhà cung cấp, để một nhà cung cấp chậm không chặn các kênh khác.

**Không gửi trùng**: service gọi gửi kèm idempotency key (ví dụ `order-123-shipped`), ràng buộc unique ở bước nhận. Worker cũng kiểm nhật ký gửi trước khi gọi nhà cung cấp, vì queue at-least-once có thể giao lại. Vẫn có kẽ hở: worker gọi nhà cung cấp thành công rồi chết trước khi ghi nhật ký thì lần giao lại sẽ gửi lần hai, trừ khi nhà cung cấp hỗ trợ khóa chống trùng 💭. Có một bản nháp IETF cho header `Idempotency-Key` (draft-ietf-httpapi-idempotency-key-header, tới tháng 12/2026 vẫn là Internet-Draft, chưa thành RFC).

**Web push** (RFC 8030): ứng dụng gửi thông điệp tới **push service** của trình duyệt, push service giao tới thiết bị. Header `TTL` gợi ý push service giữ thông điệp bao lâu nếu thiết bị chưa nhận, và RFC cho phép push service giữ ngắn hơn yêu cầu. Header `Urgency` (very-low, low, normal, high) giúp thiết bị tiết kiệm pin. Nghĩa là push **không bảo đảm tới nơi**: thông báo quan trọng phải có bản lưu trong ứng dụng (hộp thư thông báo) để người dùng thấy khi mở app 💭.

### Câu hỏi hay gặp

**H1. Làm sao gửi 10 triệu thông báo marketing mà không ảnh hưởng OTP?**
Hàng đợi và worker riêng cho ưu tiên cao, rate limit riêng theo kênh, chiến dịch lớn được chia lô và phát dần. Theo dõi độ trễ của queue ưu tiên cao như một SLI riêng 💭.
- *Hỏi dồn:* "Giờ yên lặng theo múi giờ người nhận?" → Lưu múi giờ trong tùy chọn, thông báo không khẩn rơi vào giờ yên lặng thì hẹn gửi lại, không bỏ 💭.

**H2. Nhiều thông báo nhỏ liên tiếp (10 người thích bài) xử lý thế nào?**
Gộp theo cửa sổ thời gian ngắn và theo đối tượng: "An và 9 người khác đã thích bài của bạn". Cần trạng thái gộp tạm trong cache 💭.
- *Hỏi dồn:* "Thông báo trong app đồng bộ giữa nhiều thiết bị?" → Lưu thông báo và trạng thái đã đọc ở server, đẩy tín hiệu cập nhật, client kéo về.

### Đánh đổi

- At-least-once cộng chống trùng: hiếm khi trùng, gần như không mất. At-most-once: không trùng nhưng có thể mất, chỉ hợp thông báo không quan trọng.
- Gộp thông báo: ít làm phiền hơn nhưng trễ hơn.
- Phụ thuộc nhà cung cấp ngoài: cần timeout, retry có backoff, và có thể nhà cung cấp dự phòng cho kênh quan trọng 💭.

### Đọc sâu

- [RFC 8030, Generic Event Delivery Using HTTP Push](https://www.rfc-editor.org/rfc/rfc8030.html)
- [IETF draft, The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/)
- [microservices.io, Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html)

---

## 17. Bài mẫu: đặt chỗ chống bán trùng

Phía client (form nhiều bước, chống submit hai lần) xem [fe-system-design.md mục 7](fe-system-design.md#7-bài-mẫu-checkout-và-form-nhiều-bước).

### Yêu cầu

- **Chức năng:** xem chỗ còn trống (ghế xem phim, phòng khách sạn theo ngày, vé sự kiện), giữ chỗ trong thời gian thanh toán, xác nhận khi thanh toán thành công, tự nhả chỗ khi hết thời gian giữ.
- **Phi chức năng:** **tuyệt đối không bán một chỗ cho hai người** (nhất quán mạnh ở bước đặt), xem sơ đồ chỗ được phép hơi cũ, chịu được đợt mở bán dồn dập.

### Ước lượng (mọi số là giả định)

- Mở bán một sự kiện 50.000 vé, 1 triệu người truy cập trong 10 phút đầu: 10⁶ ÷ 600 ≈ **1.700 người/giây** vào trang, phần lớn tranh một số ít ghế đẹp.
- Ghi đặt chỗ tối đa bằng số vé: 50.000 lần thành công, nhưng số lần *thử* giữ chỗ có thể gấp nhiều lần.

Kết luận: tải đọc lớn nhưng chấp nhận cũ (cache được). Tải ghi không lớn về số lượng nhưng **tranh chấp cao trên cùng một bản ghi**. Đây là bài về điều khiển đồng thời trong DB, không phải về scale ghi.

### Data model

```sql
-- Ghế cố định: mỗi ghế một dòng, trạng thái và hạn giữ.
CREATE TABLE seats (
  event_id    bigint,
  seat_id     text,
  status      text NOT NULL DEFAULT 'available', -- available | held | sold
  held_by     bigint,
  hold_until  timestamptz,
  version     int NOT NULL DEFAULT 0,
  PRIMARY KEY (event_id, seat_id)
);

-- Phòng theo khoảng ngày: chặn chồng lấn bằng exclusion constraint.
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE room_bookings (
  room_id  bigint,
  stay     daterange,
  EXCLUDE USING GIST (room_id WITH =, stay WITH &&)
);
```

Bảng thứ hai dựa trên ví dụ trong tài liệu PostgreSQL: exclusion constraint với toán tử `&&` (chồng lấn) chặn hai khoảng thời gian chồng nhau, và `btree_gist` cho phép kết hợp với điều kiện bằng trên cột thường như mã phòng.

### Kiến trúc

```mermaid
sequenceDiagram
  participant C as Client
  participant API as Booking service
  participant DB as PostgreSQL
  participant PAY as Thanh toán
  participant J as Job nhả chỗ
  C->>API: giữ ghế A12, Idempotency-Key
  API->>DB: UPDATE seats SET held WHERE status available hoặc hết hạn giữ
  DB-->>API: 1 dòng được cập nhật
  API-->>C: đã giữ tới hạn T
  C->>PAY: thanh toán
  PAY-->>API: webhook thành công, kèm hold id
  API->>DB: UPDATE seats SET sold WHERE held_by là người này và còn hạn
  DB-->>API: 1 dòng
  API-->>C: xác nhận vé
  J->>DB: nhả các ghế held đã quá hạn
```

### Đào sâu

Ba cách chặn bán trùng, đều dựa vào **DB làm trọng tài**, không dựa vào kiểm tra ở tầng ứng dụng:

1. **Cập nhật có điều kiện (optimistic)**: một câu lệnh vừa kiểm vừa ghi, đếm số dòng bị ảnh hưởng.
   ```sql
   UPDATE seats
      SET status = 'held', held_by = $user, hold_until = now() + interval '10 minutes',
          version = version + 1
    WHERE event_id = $e AND seat_id = $s
      AND (status = 'available' OR (status = 'held' AND hold_until < now()));
   -- 1 dòng: giữ được. 0 dòng: người khác đã giữ.
   ```
   Đơn giản, không giữ khóa lâu. Hợp khi tranh chấp vừa phải 💭.
2. **Khóa dòng (pessimistic)**: `SELECT ... FOR UPDATE` khóa các dòng được chọn trước cập nhật đồng thời. Với `NOWAIT`, câu lệnh báo lỗi ngay thay vì chờ nếu dòng đang bị khóa. Với `SKIP LOCKED`, dòng đang bị khóa bị bỏ qua: tài liệu PostgreSQL nói cách này cho cái nhìn không nhất quán nên không hợp việc chung, nhưng hợp khi nhiều consumer lấy việc từ một bảng kiểu hàng đợi, ví dụ "cho tôi một ghế bất kỳ còn trống trong khu B".
3. **Ràng buộc trong schema**: unique hoặc exclusion constraint làm lần ghi thứ hai thất bại dù code có lỗi. Đây là lưới an toàn cuối cùng nên luôn có 💭.

**Chú ý mức cô lập**: PostgreSQL mặc định **Read Committed**. Kiểu "SELECT kiểm còn trống, rồi INSERT" ở mức này có thể cho hai giao dịch cùng thấy trống và cùng ghi, trừ khi có ràng buộc hoặc khóa. Ở mức **Serializable**, PostgreSQL có thể hủy một giao dịch với lỗi serialization (SQLSTATE `40001`), và tài liệu yêu cầu ứng dụng có cách xử lý chung là thử lại cả giao dịch.

**Đợt mở bán dồn dập** 💭: đặt **phòng chờ ảo** (virtual waiting room) trước luồng đặt để giới hạn số người vào cùng lúc, cache sơ đồ ghế vài giây (cũ không sao, bước giữ chỗ mới là trọng tài), rate limit theo người dùng.

**Thanh toán**: giữ chỗ có hạn, webhook thanh toán chỉ xác nhận nếu vẫn còn giữ. Thanh toán thành công mà chỗ đã hết hạn giữ và bị người khác lấy thì phải hoàn tiền tự động. Mọi bước có idempotency key, vì webhook và người dùng đều có thể gửi lại 💭.

### Câu hỏi hay gặp

**H1. Vì sao không kiểm "còn trống" ở ứng dụng rồi mới ghi?**
Giữa lúc kiểm và lúc ghi, giao dịch khác có thể ghi chen vào: hai người cùng thấy trống, cùng đặt. Phải để DB làm trọng tài bằng cập nhật có điều kiện, khóa dòng, hoặc ràng buộc.
- *Hỏi dồn:* "Dùng khóa phân tán Redis thay được không?" → Thêm một hệ thống có thể lỗi theo cách riêng, và tài liệu Redis tự ghi mẫu khóa một node kém an toàn hơn Redlock. Khi dữ liệu nằm trong DB quan hệ, để DB làm trọng tài là đơn giản và chắc hơn 💭.

**H2. Optimistic hay pessimistic?**
Optimistic (cập nhật có điều kiện, version) không giữ khóa, hợp khi xung đột không quá dày. Pessimistic (`FOR UPDATE`) xếp hàng các bên tranh chấp, hợp khi xung đột dày và thao tác cần đọc rồi tính nhiều bước, nhưng giữ khóa lâu thì thông lượng giảm 💭.
- *Hỏi dồn:* "Ghế đẹp bị hàng nghìn người tranh?" → Optimistic: hầu hết nhận 0 dòng ngay và được báo "đã có người giữ", không chờ khóa. Giao diện gợi ý ghế khác.

**H3. Overbooking có chủ đích (hãng bay) thì sao?**
Đó là quyết định nghiệp vụ: cho phép bán vượt một ngưỡng có kiểm soát. Ràng buộc chuyển thành "số đã bán không vượt sức chứa cộng hạn mức", vẫn kiểm nguyên khối trong DB 💭.
- *Hỏi dồn:* "Hiển thị số chỗ còn lại realtime?" → Đẩy số xấp xỉ qua kênh realtime hoặc polling, chấp nhận cũ. Bước giữ chỗ luôn kiểm thật.

### Đánh đổi

- Nhất quán mạnh ở bước giữ chỗ, eventual cho sơ đồ ghế.
- Hạn giữ ngắn: nhả chỗ nhanh cho người khác, nhưng người thanh toán chậm bị mất chỗ. Hạn dài: ngược lại 💭.
- Phòng chờ ảo: bảo vệ hệ thống và công bằng hơn, nhưng thêm một bước khó chịu cho người dùng.

### Đọc sâu

- [PostgreSQL, Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [PostgreSQL, SELECT, mục The Locking Clause](https://www.postgresql.org/docs/current/sql-select.html)
- [PostgreSQL, Range Types, mục Constraints on Ranges](https://www.postgresql.org/docs/current/rangetypes.html)

---

## 18. Ôn nhanh 1 trang

| # | Câu hỏi | Trả lời một dòng |
|---|---|---|
| 1 | Khung trả lời có mấy bước? | Yêu cầu, ước lượng, API, data model, kiến trúc, đào sâu điểm nghẽn, đánh đổi. |
| 2 | Tính QPS thế nào? | Số thao tác mỗi ngày ÷ 86.400 (làm tròn 10⁵), nhân hệ số đỉnh giả định. |
| 3 | Dung lượng? | Bản ghi mỗi ngày × kích thước × số ngày lưu × số bản sao. |
| 4 | Băng thông? | QPS × kích thước response. |
| 5 | Vì sao ước lượng trước khi vẽ? | Bậc độ lớn quyết định cần cache, shard, queue hay không. |
| 6 | Scale ngang cần gì? | Load balancer và service stateless: state nằm ở DB, cache, hoặc token. |
| 7 | Sticky session có hại gì? | Tải lệch, mất phiên khi máy chết, deploy khó. |
| 8 | Cache-aside cập nhật thế nào? | Ghi DB trước rồi xóa khóa cache, kèm TTL làm lưới an toàn. |
| 9 | `s-maxage`? | Thời hạn chỉ cho shared cache (CDN), đè `max-age` với các cache đó. |
| 10 | `stale-while-revalidate`? | Trả bản cũ trong số giây cho phép trong lúc làm mới nền (RFC 5861). |
| 11 | Cache stampede? | Khóa nóng hết hạn, nhiều request cùng xuống DB. Gom request, làm mới sớm, jitter TTL. |
| 12 | CAP chính xác? | Khi phân vùng mạng, không thể vừa linearizable vừa mọi node không lỗi đều trả lời. |
| 13 | C của CAP là gì? | Linearizability, không phải C của ACID. |
| 14 | PACELC? | Phân vùng thì A hay C, bình thường thì độ trễ hay nhất quán. |
| 15 | Read your writes hỏng khi nào? | Ghi vào primary, đọc ngay từ replica bất đồng bộ chưa theo kịp. |
| 16 | Replication bất đồng bộ mất gì khi failover? | Giao dịch đã commit chưa kịp sang bản sao, tỉ lệ với replication lag. |
| 17 | Khi nào shard? | Ghi hoặc dung lượng vượt một máy sau khi đã tối ưu, scale dọc, thêm replica. |
| 18 | Chọn shard key? | Theo truy vấn nóng, phân bố đều, tránh khóa tăng dần với range. |
| 19 | Consistent hashing? | Thêm bớt node chỉ di chuyển một phần khóa. Virtual node chia tải đều hơn. |
| 20 | Queue và log? | Queue: mỗi việc một worker. Log: giữ thứ tự, nhiều consumer, thứ tự trong partition. |
| 21 | Redis Pub/Sub giao nhận thế nào? | At-most-once: subscriber mất kết nối là mất tin. |
| 22 | Ghi kép DB và broker? | Transactional outbox, consumer idempotent vì relay có thể gửi trùng. |
| 23 | CQRS khi nào? | Chỉ cho phần có đọc và ghi khác xa nhau. Fowler: đa số hệ thống thêm độ phức tạp rủi ro. |
| 24 | WebSocket bắt tay trả gì? | 101 Switching Protocols. Không có sẵn kết nối lại hay ack mức ứng dụng. |
| 25 | Vì sao tách WebSocket gateway? | Kết nối dài sống ở một máy. Tách để deploy nghiệp vụ không rớt kết nối. |
| 26 | Không mất tin realtime? | Lưu trước khi phát, seq theo phòng, client kéo bù từ seq cuối. |
| 27 | 429 có bắt buộc `Retry-After`? | Không, RFC 6585 ghi là MAY. |
| 28 | Rate limit nhiều instance? | Bộ đếm chung (Redis), thao tác nguyên khối bằng `MULTI`/`EXEC` hoặc Lua. |
| 29 | Presigned URL mang quyền ai? | Của người ký. Là bearer token, dùng nhiều lần tới khi hết hạn. |
| 30 | Hạn presigned URL tối đa? | Console 12 giờ, CLI hay SDK 7 ngày, credential tạm hết hạn thì URL hết theo. |
| 31 | Giới hạn kích thước file tải lên S3? | POST policy với `content-length-range`. |
| 32 | Multipart upload của S3? | Phần 5 MiB tới 5 GiB, tối đa 10.000 phần. |
| 33 | S3 event notification? | Ít nhất một lần, thường vài giây, có khi hơn một phút. Worker idempotent. |
| 34 | RPO và RTO? | RPO: mất tối đa bao nhiêu dữ liệu. RTO: bao lâu chạy lại. |
| 35 | SLI, SLO, SLA? | Số đo, mục tiêu cho số đo, hợp đồng kèm hậu quả. |
| 36 | Error budget 99,9% trong 30 ngày? | 43.200 phút × 0,1% = 43,2 phút. |
| 37 | 301 hay 302 cho URL shortener? | 301 cache được theo heuristic, mất thống kê. 302 giữ kiểm soát. |
| 38 | Fan-out news feed? | Lai: push cho tài khoản thường, pull lúc đọc cho tài khoản rất nhiều người theo dõi. |
| 39 | Chống bán trùng? | DB làm trọng tài: UPDATE có điều kiện, `FOR UPDATE`, unique hoặc exclusion constraint. |
| 40 | Mức cô lập mặc định PostgreSQL? | Read Committed. Serializable có thể báo `40001`, phải thử lại cả giao dịch. |

---

## 19. Thuật ngữ Anh–Việt

| Thuật ngữ | Nghĩa ngắn |
|---|---|
| Back-of-the-envelope estimation | Ước lượng nhanh bậc độ lớn để chọn kiến trúc |
| QPS | Số query (request) mỗi giây |
| Functional / Non-functional requirement | Yêu cầu chức năng (làm gì) / phi chức năng (nhanh, bền, nhất quán tới đâu) |
| Vertical / Horizontal scaling | Thay máy mạnh hơn / thêm máy song song |
| Load balancer (L4, L7) | Bộ cân bằng tải theo tầng TCP hoặc tầng HTTP |
| Stateless service | Service không giữ trạng thái phiên trong bộ nhớ riêng |
| Sticky session | Gắn một client với một máy cố định |
| Health check (liveness, readiness) | Kiểm process còn sống / sẵn sàng nhận request |
| CDN | Mạng máy chủ gần người dùng để phục vụ và cache nội dung |
| Shared cache / Private cache | Cache dùng chung nhiều người (CDN) / cache riêng một người (trình duyệt) |
| Cache-aside | Đọc cache, trượt thì đọc DB rồi ghi cache. Ghi thì cập nhật DB rồi xóa cache |
| Write-through / Write-behind | Ghi DB và cache cùng lúc / ghi cache trước, DB sau |
| Cache stampede, thundering herd | Nhiều request cùng dồn xuống nguồn khi cache trượt hoặc khi nối lại |
| Hot key / Hot shard | Một khóa / một shard nhận tải quá lớn |
| CAP | Khi phân vùng mạng phải chọn nhất quán hay sẵn sàng |
| PACELC | Mở rộng CAP: lúc bình thường chọn độ trễ hay nhất quán |
| Linearizability | Mọi thao tác như xảy ra tức thời trên một bản dữ liệu duy nhất |
| Eventual consistency | Ngừng ghi thì các bản sao rồi sẽ hội tụ |
| Read your writes | Luôn thấy dữ liệu mình vừa ghi |
| Monotonic reads | Đã thấy dữ liệu mới thì không lùi về dữ liệu cũ |
| Replication (leader-follower, multi-leader, leaderless) | Nhân bản dữ liệu theo các mô hình khác nhau |
| Replication lag | Độ trễ giữa primary và bản sao |
| Failover | Chuyển sang bản sao khi primary hỏng |
| Partitioning / Sharding | Chia dữ liệu thành phần / đặt các phần trên nhiều máy |
| Shard key | Khóa quyết định bản ghi nằm ở shard nào |
| Consistent hashing, virtual node | Vòng băm giúp thêm bớt node ít di chuyển dữ liệu / nhiều điểm trên vòng cho một máy |
| Scatter-gather | Truy vấn hỏi mọi shard rồi gộp kết quả |
| Message queue / Log | Hàng đợi công việc / nhật ký sự kiện có thứ tự, đọc lại được |
| At-most-once / At-least-once / Exactly-once | Có thể mất / có thể trùng / đúng một lần |
| Idempotent | Thực hiện nhiều lần cho cùng kết quả như một lần |
| Idempotency key | Khóa giúp server nhận ra request gửi lại của cùng một thao tác |
| Dead-letter queue | Hàng đợi chứa thông điệp xử lý lỗi nhiều lần |
| Transactional outbox | Ghi thông điệp vào bảng outbox trong cùng giao dịch với dữ liệu |
| CQRS | Tách mô hình ghi và mô hình đọc |
| Read model | Dữ liệu dựng sẵn cho truy vấn của một màn hình |
| Fan-out (on write, on read) | Phát một sự kiện tới nhiều người nhận, lúc ghi hoặc lúc đọc |
| WebSocket gateway | Lớp chỉ giữ kết nối WebSocket và chuyển tiếp |
| Backoff, jitter | Giãn thời gian thử lại tăng dần / thêm ngẫu nhiên để không thử lại đồng loạt |
| Rate limiting | Giới hạn số request theo khóa trong một khoảng thời gian |
| Token bucket / Leaky bucket | Thùng token nạp đều cho phép dồn ngắn / hàng đợi xả đều |
| Fail open / Fail closed | Khi bộ kiểm lỗi thì cho qua / chặn |
| Object storage | Kho lưu file dạng object theo khóa trong bucket |
| Presigned URL | URL có chữ ký cấp quyền tạm thời cho một thao tác trên một object |
| POST policy | Chính sách ký kèm form tải lên, đặt điều kiện như khoảng kích thước |
| Multipart upload | Tải file lớn thành nhiều phần độc lập |
| Event notification | Thông báo khi có thay đổi trong bucket |
| Transcoding | Chuyển mã video sang định dạng và chất lượng khác |
| Adaptive bitrate, HLS | Phát video tự chọn mức chất lượng theo mạng / giao thức phát theo playlist và đoạn |
| Region, multi-region | Vùng địa lý của hạ tầng / chạy ở nhiều vùng |
| Active-passive / Active-active | Một vùng phục vụ, vùng kia chờ / nhiều vùng cùng phục vụ và nhận ghi |
| RPO / RTO | Lượng dữ liệu tối đa được mất / thời gian tối đa để chạy lại |
| Split brain | Hai nơi cùng tưởng mình là primary |
| RTT | Thời gian khứ hồi của một lượt mạng |
| Observability: log, metric, trace, span | Ba loại tín hiệu quan sát hệ thống, span là một chặng trong trace |
| SLI / SLO / SLA | Số đo mức dịch vụ / mục tiêu / hợp đồng kèm hậu quả |
| Error budget | Phần không tin cậy được phép, bằng 100% trừ SLO |
| Percentile (p95, p99) | Giá trị mà 95%, 99% số mẫu nằm dưới |
| RUM | Đo hiệu năng và lỗi từ trình duyệt người dùng thật |
| Optimistic / Pessimistic concurrency | Kiểm xung đột lúc ghi / khóa trước khi sửa |
| Isolation level (Read Committed, Serializable) | Mức cô lập giữa các giao dịch đồng thời |
| Exclusion constraint | Ràng buộc PostgreSQL chặn hai dòng thỏa một toán tử, ví dụ khoảng chồng nhau |
| Virtual waiting room | Phòng chờ giới hạn số người vào luồng đặt cùng lúc |
| Overbooking | Bán vượt sức chứa, do lỗi hoặc có chủ đích |
