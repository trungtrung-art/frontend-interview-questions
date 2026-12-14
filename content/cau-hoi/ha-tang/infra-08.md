---
id: infra-08
mang: ha-tang
tang: khai-niem
tags: [serverless, cold-start, aws-lambda, edge-runtime, ttfb]
lien-quan: [infra-07]
cap-nhat: 2026-12-14
---

:::vi
# Trang sản phẩm render trên serverless có TTFB p95 cao vọt vào sáng sớm dù p50 vẫn ổn: đo cold start, giảm Init, và vì sao cron ping giữ ấm không cứu được
## Tình huống
Đề bài: trang sản phẩm được render phía server trong một function trên AWS Lambda. Dashboard cho thấy TTFB p50 cả ngày khoảng 200 ms, nhưng p95 lên tới khoảng 1,8 giây trong khung 6 đến 7 giờ sáng, đúng lúc traffic bắt đầu tăng sau một đêm vắng {e9}. Gói function nặng vì import nguyên một SDK cloud và một thư viện ngày tháng kèm đủ mọi locale {e9}. Một bạn trong team đề xuất thêm một cron gọi function mỗi 5 phút "cho nó ấm" {e9}.
## Câu hỏi
Vì sao chỉ p95 xấu mà p50 vẫn ổn, và chỉ vào sáng sớm? Bạn đo và giảm độ trễ này thế nào, cron ping có giải quyết được không, và khi nào nên trả tiền để giữ môi trường sẵn?
## Sơ đồ
Một request gặp [[Cold start]] và một request gặp môi trường đã ấm:

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant L as Lambda
  participant E as Môi trường chạy
  U->>L: Request đầu sau đêm vắng
  L->>E: Chưa có môi trường rảnh, tải code, dựng runtime
  E->>E: Init chạy code ngoài handler, import SDK, tạo client
  E-->>U: Handler trả HTML, cộng thêm thời gian Init
  U->>L: Request tiếp theo
  L->>E: Có môi trường rảnh, dùng lại
  E-->>U: Chỉ chạy handler, warm start
```

Chọn cách giảm độ trễ đầu tiên:

```mermaid
flowchart TD
  Q{"Init Duration lớn vì đâu?"} -->|"Gói nặng, import thừa"| A["Import đúng phần cần, tách function theo route"]
  Q -->|"Khởi tạo client không dùng"| B["Lười khởi tạo cho route cần"]
  A --> C{"Vẫn cần độ trễ đều ở giờ cao điểm đoán trước được?"}
  B --> C
  C -->|"Có"| D["Provisioned concurrency theo lịch, chấp nhận trả thêm"]
  C -->|"Nội dung giống mọi người"| E["Cache HTML ở CDN, khỏi gọi function"]
```
## Cách xử lý
**Đo.** Mỗi lần gọi có cold start, dòng `REPORT` trong log của Lambda có thêm trường `Init Duration` bên cạnh `Duration` {e1}. Nhóm các request chậm theo giờ và theo việc có `Init Duration` hay không. Nếu request chậm gần như đều có Init, thủ phạm là cold start chứ không phải database. Vì sao chỉ thấy ở p95: AWS ghi cold start thường xảy ra ở dưới 1% số lần gọi, kéo dài từ dưới 100 ms tới hơn 1 giây {e1}. Một nhóm nhỏ request chậm như vậy không chạm tới p50, chỉ hiện ở đuôi phân phối. Vì sao vào sáng sớm: khi có request mới, Lambda dùng một môi trường đã khởi tạo sẵn nếu còn rảnh, nếu không thì tạo môi trường mới {e3}. Sau một đêm ít traffic, lúc traffic tăng lên thì phần lớn request phải chờ dựng môi trường mới; AWS cũng ghi cold start phổ biến hơn ở function ít được gọi {e1}.

**Khoanh vùng.** AWS gọi hai bước đầu, tải code và dựng môi trường, là cold start; sau đó là giai đoạn Init chạy code nằm ngoài handler {e1}. Theo AWS, phần lớn độ trễ trước khi function chạy đến từ code khởi tạo này, và nó phụ thuộc kích thước gói (thư viện import, layer), lượng việc khởi tạo, và tốc độ thiết lập kết nối {e1}. Trong đề bài, import nguyên SDK và thư viện ngày tháng đủ locale là ứng viên số một.

**Sửa.**

1. **Import đúng phần cần.** AWS lấy chính ví dụ: nếu chỉ dùng DynamoDB thì import riêng client đó thay vì cả SDK {e1}. Với thư viện ngày tháng, chỉ nạp locale đang dùng.
2. **Tách và lười khởi tạo.** Function có nhiều object và kết nối có thể tách thành nhiều function chuyên biệt, mỗi cái ít code khởi tạo hơn {e1}. Client chỉ một số route dùng thì tạo lần đầu khi cần; đây là kinh nghiệm {e10}.
3. **Giữ những gì mọi request đều cần ở ngoài handler.** AWS khuyên khởi tạo SDK client và kết nối database ở ngoài handler để các lần gọi sau trong cùng môi trường dùng lại {e2}.
4. **Khi cần độ trễ đều:** AWS gọi [[Provisioned concurrency]] là giải pháp được khuyên dùng khi cần thời gian khởi động dự đoán được {e1}. Nó tốn thêm tiền, và với traffic có quy luật thì nên dùng scheduled scaling, ví dụ bật trước khung 6 giờ sáng {e4}.
5. **Không cần compute thì đừng gọi.** Nếu trang sản phẩm giống nhau cho mọi người, cache HTML ở CDN với thời gian ngắn thì phần lớn request không chạm tới function; đây là kinh nghiệm {e10}.

**Kiểm lại.** So phân phối `Init Duration` trước và sau khi giảm import, và TTFB p95 theo giờ trong một tuần. Nếu bật provisioned concurrency, theo dõi tỉ lệ request vẫn rơi vào môi trường thường lúc traffic vượt mức giữ sẵn.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa hiển nhiên là cron gọi function mỗi 5 phút để giữ ấm {e9}. Nó giữ được khoảng một môi trường. Khi nhiều request tới cùng lúc mà không còn môi trường rảnh, Lambda vẫn tạo môi trường mới, nghĩa là vẫn cold start đúng vào lúc traffic tăng {e3}. AWS còn ghi rằng Lambda chấm dứt môi trường vài giờ một lần để cập nhật runtime và bảo trì, kể cả với function được gọi liên tục {e1}. Ping chỉ che triệu chứng ở dashboard lúc vắng, không giảm thời gian Init.

Bẫy thứ hai là chuyển cả trang sang edge runtime vì "edge không có cold start". Next.js mặc định dùng Node.js runtime để render; Edge Runtime không có đủ API của Node, ví dụ không đọc ghi được filesystem {e7}. Trang này còn gọi database ở một vùng, nên mỗi lần gọi từ edge xa là một vòng đi về dài; đây là kinh nghiệm {e10}.
## Đánh đổi
- **Provisioned concurrency:** độ trễ đều, đổi lại trả tiền cho môi trường giữ sẵn kể cả lúc không dùng {e4}. Traffic vượt mức giữ sẵn thì phần dư vẫn chạy trên môi trường thường và có thể gặp cold start {e4}.
- **Lười khởi tạo:** chuyển chi phí sang request đầu tiên cần tới client đó, chứ không xóa nó; đây là kinh nghiệm {e10}.
- **Tách function:** mỗi function nhỏ hơn, Init nhanh hơn {e1}. Đổi lại có nhiều đơn vị để deploy, giám sát và cấu hình hơn {e10}.
- **Edge isolate:** Cloudflare nói mô hình isolate loại bỏ cold start của mô hình máy ảo {e5}. Đổi lại giới hạn chặt: 128 MB bộ nhớ mỗi isolate, và 10 ms CPU mỗi request HTTP ở gói Free {e6}.
## Câu đào sâu
- **Code khởi tạo chạy quá lâu thì sao?** Giai đoạn Init bị giới hạn 10 giây với cấu hình thường; quá hạn thì Lambda thử Init lại ở lần gọi đầu tiên, lần này theo timeout của function {e1}. Giới hạn 10 giây này không áp cho function dùng provisioned concurrency {e1}.
- **Đã để kết nối DB ngoài handler, có rủi ro gì khi scale?** Mỗi môi trường giữ kết nối riêng, nên khi scale ra hàng trăm môi trường thì số kết nối tới database tăng theo; cần pool hoặc proxy kết nối hợp với serverless. Đây là kinh nghiệm {e10}.
- **Lưu tạm thông tin người dùng trong biến toàn cục cho nhanh được không?** Không. AWS khuyên không dùng môi trường chạy để lưu dữ liệu người dùng hay thông tin nhạy cảm, để tránh rò dữ liệu giữa các lần gọi {e2}. Môi trường ấm được dùng lại cho request của người khác {e1}.
- **Edge Worker có "cold start" kiểu khác không?** Có, ở mức nhỏ hơn: bundle lớn và code khởi tạo đắt ở phạm vi toàn cục làm tăng thời gian khởi động của Worker {e6}.
- **Provisioned concurrency tự scale theo traffic đột biến được không?** Application Auto Scaling cần đợt tăng kéo dài ít nhất 3 phút mới cấp thêm môi trường {e4}. Với đợt tăng ngắn, phần dư vẫn chạy trên môi trường thường {e4}.
## Trả lời mẫu 60 giây
Chỉ p95 xấu vì cold start chỉ xảy ra ở một phần nhỏ request: AWS ghi thường dưới 1% số lần gọi, từ dưới 100 ms tới hơn 1 giây {e1}. Sáng sớm, sau đêm vắng, không còn môi trường rảnh nên Lambda phải dựng môi trường mới {e3}. Tôi xác nhận bằng trường Init Duration trong dòng REPORT, nhóm theo giờ {e1}. Sửa từ gốc: import đúng client cần dùng, tách function theo route, và giữ client chung ngoài handler để tái dùng {e2}. Cron ping không đủ, vì nó chỉ giữ một môi trường, traffic tăng thì vẫn tạo môi trường mới {e3}. Nếu cần độ trễ đều ở giờ cao điểm đoán trước được, tôi dùng provisioned concurrency theo lịch, chấp nhận trả thêm tiền {e4}. Trang giống nhau cho mọi người thì cache ở CDN để khỏi gọi function {e10}.
:::

:::en
# A product page rendered on serverless has a TTFB p95 spike in the early morning while p50 looks fine: measuring cold starts, shrinking Init, and why a keep-warm cron ping does not help
## Scenario
The setup: the product page is server-rendered in a function on AWS Lambda. The dashboard shows a TTFB p50 of about 200 ms all day, but p95 climbs to about 1.8 seconds between 6 and 7 a.m., exactly when traffic starts rising after a quiet night {e9}. The function bundle is heavy because it imports an entire cloud SDK and a date library with every locale {e9}. Someone on the team suggests a cron that calls the function every 5 minutes "to keep it warm" {e9}.
## Question
Why is only p95 bad while p50 is fine, and only in the early morning? How do you measure and reduce this latency, does a cron ping solve it, and when is it worth paying to keep environments ready?
## Diagram
One request that hits a [[Cold start]] and one that hits a warm environment:

```mermaid
sequenceDiagram
  participant U as User
  participant L as Lambda
  participant E as Execution environment
  U->>L: First request after a quiet night
  L->>E: No free environment, download code, set up the runtime
  E->>E: Init runs code outside the handler, imports the SDK, creates clients
  E-->>U: Handler returns HTML, plus the Init time
  U->>L: Next request
  L->>E: A free environment exists, reuse it
  E-->>U: Only the handler runs, warm start
```

Choosing how to cut first-request latency:

```mermaid
flowchart TD
  Q{"Why is Init Duration large?"} -->|"Heavy bundle, unneeded imports"| A["Import only what is needed, split functions by route"]
  Q -->|"Creates clients it does not use"| B["Lazy-initialise for the routes that need them"]
  A --> C{"Still need steady latency at predictable peaks?"}
  B --> C
  C -->|"Yes"| D["Scheduled provisioned concurrency, accept the extra cost"]
  C -->|"Same content for everyone"| E["Cache HTML at the CDN, skip the function"]
```
## How to approach it
**Measure.** For each invocation with a cold start, the `REPORT` line in the Lambda logs carries an extra `Init Duration` field next to `Duration` {e1}. Group slow requests by hour and by whether they have an `Init Duration`. If almost all slow requests have Init, the culprit is the cold start, not the database. Why only p95: AWS notes cold starts typically occur in under 1% of invocations and last from under 100 ms to over 1 second {e1}. A small group of slow requests like that does not move p50; it only shows in the tail. Why the early morning: when a new request arrives, Lambda uses a pre-initialised environment if one is free, and otherwise creates a new one {e3}. After a quiet night, when traffic rises most requests have to wait for a new environment; AWS also notes cold starts are more common for functions that are invoked less often {e1}.

**Narrow it down.** AWS calls the first two steps, downloading the code and setting up the environment, the cold start; then comes the Init phase, which runs code outside the handler {e1}. According to AWS, the largest contributor of latency before the function runs is this initialisation code, and it depends on package size (imported libraries, layers), the amount of initialisation work, and how fast connections are set up {e1}. In this setup, importing the whole SDK and a date library with every locale is the prime suspect.

**Fix.**

1. **Import only what you need.** AWS uses this exact example: if you only use DynamoDB, require that individual client instead of the entire SDK {e1}. For the date library, load only the locales in use.
2. **Split and lazy-initialise.** A function with many objects and connections can be split into several specialised functions, each with less initialisation code {e1}. Clients used by only some routes are created the first time they are needed; this is experience {e10}.
3. **Keep what every request needs outside the handler.** AWS recommends initialising SDK clients and database connections outside the handler so later invocations in the same environment reuse them {e2}.
4. **When you need steady latency:** AWS calls [[Provisioned concurrency]] the recommended solution when you need predictable start times {e1}. It costs extra, and for traffic with a pattern you should use scheduled scaling, for example switching it on before the 6 a.m. window {e4}.
5. **If you do not need compute, do not call it.** If the product page is the same for everyone, caching the HTML at the CDN for a short time keeps most requests from reaching the function; this is experience {e10}.

**Verify.** Compare the `Init Duration` distribution before and after trimming imports, and TTFB p95 by hour over a week. If you enable provisioned concurrency, track the share of requests that still land on standard environments when traffic exceeds the provisioned amount.
## Trap: the obvious fix that is wrong
The obvious fix is a cron that calls the function every 5 minutes to keep it warm {e9}. That keeps roughly one environment around. When many requests arrive at once and no environment is free, Lambda still creates new ones, which means cold starts exactly when traffic rises {e3}. AWS also notes that Lambda terminates execution environments every few hours for runtime updates and maintenance, even for functions invoked continuously {e1}. The ping only hides the symptom on the dashboard during quiet hours; it does not shorten Init.

The second trap is moving the whole page to the edge runtime because "the edge has no cold starts". Next.js renders with the Node.js runtime by default; the Edge Runtime does not have all Node APIs, for example it cannot read or write the filesystem {e7}. This page also calls a database in one region, so every call from a distant edge location is a long round trip; this is experience {e10}.
## Trade-offs
- **Provisioned concurrency:** steady latency, at the cost of paying for pre-initialised environments even when idle {e4}. Traffic above the provisioned amount still runs on standard environments and may hit cold starts {e4}.
- **Lazy initialisation:** it moves the cost to the first request that needs that client rather than removing it; this is experience {e10}.
- **Splitting functions:** each function is smaller and its Init faster {e1}. The cost is more units to deploy, monitor and configure {e10}.
- **Edge isolates:** Cloudflare says the isolate model eliminates the cold starts of the virtual machine model {e5}. The cost is tight limits: 128 MB of memory per isolate, and 10 ms of CPU per HTTP request on the Free plan {e6}.
## Follow-up questions
- **What if the initialisation code runs too long?** The Init phase is limited to 10 seconds in the standard setup; if it does not finish, Lambda retries Init at the first invocation, this time under the function's timeout {e1}. This 10-second limit does not apply to functions using provisioned concurrency {e1}.
- **The DB connection lives outside the handler; what is the risk at scale?** Each environment holds its own connection, so scaling out to hundreds of environments multiplies connections to the database; you need a connection pool or proxy suited to serverless. This is experience {e10}.
- **Can I cache user details in a global variable to go faster?** No. AWS advises against using the execution environment to store user data or security-sensitive information, to avoid data leaks across invocations {e2}. A warm environment is reused for other people's requests {e1}.
- **Do edge Workers have a different kind of "cold start"?** Yes, a smaller one: large bundles and expensive initialisation code in global scope increase a Worker's startup time {e6}.
- **Can provisioned concurrency scale itself for sudden spikes?** Application Auto Scaling needs a burst to last at least 3 minutes before it provisions more environments {e4}. For short bursts, the excess still runs on standard environments {e4}.
## 60-second model answer
Only p95 is bad because cold starts hit a small share of requests: AWS says typically under 1% of invocations, from under 100 ms to over 1 second {e1}. Early in the morning, after a quiet night, there are no free environments, so Lambda has to build new ones {e3}. I confirm it with the Init Duration field in the REPORT line, grouped by hour {e1}. I fix the root: import only the client I need, split functions by route, and keep shared clients outside the handler for reuse {e2}. A cron ping is not enough, because it keeps one environment warm, and rising traffic still creates new ones {e3}. If I need steady latency at predictable peaks, I use scheduled provisioned concurrency and accept the extra cost {e4}. If the page is the same for everyone, I cache it at the CDN so the function is not called at all {e10}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html
  ghi-chu: "AWS: hai bước đầu (tải code, dựng môi trường) thường gọi là cold start; cold start thường dưới 1% số lần gọi, từ dưới 100 ms tới hơn 1 giây, phổ biến hơn ở function ít được gọi; Init phase giới hạn 10 giây, quá hạn thì thử lại ở lần gọi đầu với timeout của function, giới hạn này không áp cho provisioned concurrency; Lambda chấm dứt môi trường vài giờ một lần kể cả khi gọi liên tục; provisioned concurrency là giải pháp được khuyên khi cần thời gian khởi động dự đoán được; phần lớn độ trễ trước khi chạy đến từ code khởi tạo, phụ thuộc kích thước gói, lượng việc khởi tạo, thiết lập kết nối; tách function lớn thành nhiều function chuyên biệt; chỉ import client DynamoDB thay vì cả SDK; ví dụ dòng REPORT có trường Init Duration."
- id: e2
  loai: nguon
  url: https://docs.aws.amazon.com/lambda/latest/dg/best-practices.html
  ghi-chu: "Best practices của Lambda: khởi tạo SDK client và kết nối database ngoài handler; không dùng môi trường chạy để lưu dữ liệu người dùng, sự kiện hay thông tin nhạy cảm để tránh rò dữ liệu giữa các lần gọi."
- id: e3
  loai: nguon
  url: https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html
  ghi-chu: "AWS: khi có request mới, nếu có môi trường đã khởi tạo sẵn đang rảnh thì Lambda dùng nó, nếu không thì tạo môi trường mới để xử lý request."
- id: e4
  loai: nguon
  url: https://docs.aws.amazon.com/lambda/latest/dg/provisioned-concurrency.html
  ghi-chu: "AWS: cấu hình provisioned concurrency tốn thêm phí; traffic có quy luật thì dùng scheduled scaling; Application Auto Scaling cần đợt tăng kéo dài ít nhất 3 phút mới cấp thêm môi trường; request vượt mức provisioned chạy trên concurrency thường."
- id: e5
  loai: nguon
  url: https://developers.cloudflare.com/workers/reference/how-workers-works/
  ghi-chu: "Cloudflare: một runtime chạy hàng trăm tới hàng nghìn isolate, mô hình này loại bỏ cold start của mô hình máy ảo."
- id: e6
  loai: nguon
  url: https://developers.cloudflare.com/workers/platform/limits/
  ghi-chu: "Giới hạn Cloudflare Workers: bộ nhớ 128 MB mỗi isolate; CPU time mỗi request HTTP 10 ms ở gói Free, gói Paid mặc định 30 giây tối đa 5 phút; bundle lớn và code khởi tạo đắt ở phạm vi toàn cục làm tăng thời gian khởi động."
- id: e7
  loai: nguon
  url: https://nextjs.org/docs/app/api-reference/edge
  ghi-chu: "Next.js: Node.js Runtime là mặc định và có đủ API Node; Edge Runtime hạn chế hơn, ví dụ không đọc ghi được filesystem."
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: "Nhận định kinh nghiệm chưa đối chiếu nguồn: lười khởi tạo client theo route, cache HTML ở CDN, edge xa database làm mỗi lần gọi là vòng đi về dài, tách function tăng số đơn vị vận hành, số kết nối database tăng theo số môi trường và cần pool hoặc proxy."
:::
