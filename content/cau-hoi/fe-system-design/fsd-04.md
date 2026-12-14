---
id: fsd-04
mang: fe-system-design
tang: sau
tags: [dashboard, virtualization, web-worker, aria-grid, realtime]
lien-quan: [react-12, perf-03, web-02, js-02]
cap-nhat: 2026-12-14
---

:::vi
# Thiết kế bảng giá 100.000 dòng cập nhật realtime: tính ở đâu, render thế nào, và trình đọc màn hình biết đang ở dòng nào
## Tình huống
Đề bài: thiết kế trang dashboard cho bàn giao dịch nội bộ. Trang có một bảng khoảng 100.000 mã, sắp xếp và lọc theo nhiều cột, cột mã cố định bên trái, giá cập nhật realtime khoảng 50 lần mỗi giây trên toàn bảng, và vài biểu đồ tổng hợp {e8}. Người dùng muốn gửi link cho đồng nghiệp mà vẫn giữ nguyên bộ lọc.

Bản thử đầu tiên tải toàn bộ dữ liệu, render mọi dòng thành `<tr>`, và lọc trên main thread mỗi lần gõ. Trên laptop văn phòng, gõ vào ô lọc khựng thấy rõ và cuộn bị giật {e8}.
## Câu hỏi
Bạn thiết kế bảng này thế nào: dữ liệu được sắp xếp, lọc ở server hay client, render ra sao, cập nhật realtime thế nào cho không giật, và a11y cho một bảng chỉ render một phần?
## Sơ đồ
Cây quyết định "tính ở đâu":

```mermaid
flowchart TD
  Q{"Dữ liệu vừa bộ nhớ thiết bị yếu nhất không?"} -->|"Không"| SV["Server: phân trang, sắp xếp, lọc, tổng hợp"]
  Q -->|"Có"| Q2{"Có phân quyền theo dòng?"}
  Q2 -->|"Có"| SV
  Q2 -->|"Không"| CL["Client: tải một lần"]
  CL --> WK["Web Worker: sắp xếp, lọc, tổng hợp"]
  SV --> VT["Bảng virtualized: chỉ render dòng trong khung nhìn"]
  WK --> VT
  RT["Cập nhật giá realtime"] --> BT["Gộp vào buffer, áp mỗi khung hình"]
  BT --> VT
  VT --> A11Y["role grid, aria-rowcount, aria-rowindex"]
```

Một phím gõ trong ô lọc sau khi tách việc:

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant M as Main thread
  participant W as Web Worker
  U->>M: gõ một phím
  M->>M: cập nhật ô nhập ngay
  M->>W: postMessage bộ lọc mới
  W->>W: lọc và sắp xếp 100.000 dòng
  W-->>M: danh sách id kết quả
  M->>M: render khoảng 40 dòng đang thấy
```
## Cách xử lý
**1. Làm rõ yêu cầu.** Hỏi: 100.000 dòng là tổng hay chỉ là thứ người dùng được xem, có phân quyền theo dòng không, thiết bị yếu nhất phải hỗ trợ là gì, tần suất cập nhật bao nhiêu, cần xuất CSV hay in không. Câu hỏi người phỏng vấn chờ nghe là "tính ở đâu"; đây là nhận định kinh nghiệm {e9}.

**2. Phương án tính toán.**
- **Server:** phân trang, sắp xếp, lọc, tổng hợp ở server, client chỉ giữ phần đang xem. Hợp khi dữ liệu quá lớn, có phân quyền theo dòng, hoặc đổi liên tục {e9}.
- **Client:** tải một lần rồi thao tác cục bộ, phản hồi tức thì. Hợp khi dữ liệu vừa bộ nhớ thiết bị yếu nhất {e9}.
- **Lai:** server lọc thô và tổng hợp, client sắp xếp và lọc tinh trong tập đã tải {e9}.

**3. Quyết định tính toán.** Với 100.000 mã không phân quyền theo dòng và máy văn phòng, tôi chọn client, nhưng đưa việc lọc, sắp xếp, tổng hợp sang [[Web Worker]] để không chặn [[Main thread]] {e9}. Worker không thao tác trực tiếp được DOM {e3}, và đó cũng là ranh giới đúng: worker chỉ tính, main thread chỉ render. Dữ liệu gửi qua `postMessage` được sao chép chứ không dùng chung {e3}. Vì thế không gửi lại 100.000 dòng mỗi phím: dữ liệu nằm sẵn trong worker, mỗi lần chỉ gửi bộ lọc vào và nhận về danh sách id {e9}. Nếu cần chuyển một khối lớn, dùng [[Transferable object]]: tài nguyên được chuyển sang ngữ cảnh kia và chỉ tồn tại ở một nơi một lúc {e4}. Sau khi chuyển, đối tượng gốc không dùng được nữa {e4}.

**4. Quyết định render.** [[Virtualization]]: chỉ render các dòng trong khung nhìn cộng một ít dư ra hai đầu ([[Overscan]]), nên số node DOM gần như không đổi theo số dòng {e9}. Mỗi dòng nhận dữ liệu theo id, chỉ dòng có giá đổi mới render lại. Biểu đồ nhiều điểm thì vẽ bằng canvas thay vì một node SVG cho mỗi điểm {e9}.

**5. Quyết định realtime.** Không áp từng cập nhật giá ngay khi đến. Gom vào một buffer rồi áp một lần mỗi khung hình bằng `requestAnimationFrame`, hàm chạy callback trước lần vẽ kế tiếp {e5}. Dòng ngoài khung nhìn chỉ cập nhật dữ liệu, không render {e9}.

**6. State trên URL.** Bộ lọc và cột sắp xếp nằm trên query string để chia sẻ link và để nút Back hoạt động; lựa chọn dòng và độ rộng cột tạm là state cục bộ {e9}.

**7. A11y.** Bảng tương tác dùng `role="grid"` theo APG, phím mũi tên di chuyển focus giữa các ô {e6}. Khi chỉ một phần dòng có trong DOM, cần báo cho mọi người dùng rằng chỉ một phần dữ liệu đang hiện {e1}. `aria-rowcount` khai tổng số dòng, hoặc `-1` nếu chưa biết tổng để trình duyệt không tự đếm {e1}. Mỗi dòng có `aria-rowindex` theo vị trí trong toàn bảng {e2}. Khi chỉ có một phần dòng được tải thì vẫn phải đặt `aria-rowcount` trên bảng, kể cả khi không biết tổng {e2}.

**8. Kiểm chứng.** Mục tiêu là [[INP]] tốt: web.dev coi INP bằng hoặc dưới 200 mili giây là phản hồi tốt {e7}. Đo ở [[p75]] của dữ liệu thực địa, tách mobile và desktop {e7}. Tái hiện bằng Performance panel với CPU throttling: không còn [[Long task]] gắn với phím bấm. Kiểm bằng trình đọc màn hình rằng dòng giữa bảng được đọc đúng số thứ tự trong toàn bảng. Các bước đo cụ thể là đề xuất, chưa chạy trên hệ thống thật {e9}.
## Bẫy: cách sửa hiển nhiên mà sai
**Chỉ thêm debounce cho ô lọc.** Debounce giảm số lần lọc, nhưng lần lọc cuối vẫn là một long task trên main thread, và render 100.000 `<tr>` vẫn ở nguyên đó. Đây là suy luận từ cấu trúc chi phí, chưa đo trên dữ liệu thật {e9}.

**Đưa cả việc render vào worker.** Worker không thao tác được DOM {e3}. Nếu phần chậm là render DOM thì worker không giúp được; phải giảm số node bằng virtualization {e9}.

**Một store toàn cục, mọi dòng subscribe cả store.** Mỗi cập nhật giá làm cả bảng render lại. Subscribe theo id dòng; đây là nhận định kinh nghiệm {e9}.

**Tải hết rồi "ẩn" dòng không có quyền ở client.** Dữ liệu vẫn nằm trong bộ nhớ trình duyệt và trong response mạng. Phân quyền theo dòng phải làm ở server {e9}.
## Đánh đổi
- **Virtualization mất tính năng trình duyệt.** `Ctrl+F` không thấy dòng ngoài khung nhìn, in chỉ có phần đã render, chiều cao dòng động phải đo nên có thể nhảy khi cuộn {e9}. Trình đọc màn hình phụ thuộc vào `aria-rowcount` và `aria-rowindex` khai bù, vì trình duyệt chỉ tự đếm được khi mọi dòng có trong DOM {e1} {e2}. Với vài trăm dòng thì không đáng {e9}.
- **Worker tốn chi phí chuyển dữ liệu.** Dữ liệu qua `postMessage` bị sao chép {e3}. Transfer thì nhanh nhưng bên gửi mất quyền dùng đối tượng {e4}.
- **Tính ở client cần dữ liệu vừa bộ nhớ.** Khi dữ liệu tăng gấp mười, quyết định có thể phải đổi sang server hoặc lai {e9}.
## Câu đào sâu
- **Tab ẩn một tiếng rồi mở lại: phát lại hàng nghìn cập nhật cũ à?** `requestAnimationFrame` bị tạm dừng ở hầu hết trình duyệt khi chạy trong tab nền {e5}. Nên buffer có thể phình nếu vẫn nhận tin. Khi tab ẩn thì ngừng gom; khi hiện lại thì lấy snapshot mới thay vì phát lại {e9}.
- **Server gửi nhanh hơn client xử lý?** Gộp ở client chỉ giảm chi phí render, không giảm chi phí nhận và phân tích tin. Cần server gộp hoặc giảm tần suất theo client, ví dụ chỉ gửi giá của các mã đang thấy {e9}.
- **Người dùng cần tìm một mã trong bảng?** `Ctrl+F` không thấy dòng chưa render, nên cung cấp ô tìm riêng chạy trên dữ liệu trong worker rồi cuộn tới kết quả và đặt focus vào ô đó {e9}.
- **Xuất CSV 100.000 dòng?** Dữ liệu ở client thì sinh file trong worker rồi tải bằng Blob, không sinh trên main thread; quá lớn cho bộ nhớ thì để server stream file {e9}.
- **Worker đang lọc thì người dùng gõ tiếp: kết quả cũ có đè kết quả mới không?** Có thể, nếu kết quả về sai thứ tự. Gắn số thứ tự cho mỗi yêu cầu lọc và bỏ kết quả không khớp yêu cầu mới nhất; đây là nhận định thiết kế {e9}.
## Trả lời mẫu 60 giây
Câu hỏi đầu tiên tôi trả lời là tính ở đâu. Dữ liệu vừa bộ nhớ và không phân quyền theo dòng thì tôi tải một lần và để Web Worker lọc, sắp xếp, tổng hợp, vì worker không đụng DOM và main thread chỉ render {e3}. Dữ liệu nằm sẵn trong worker, mỗi phím chỉ gửi bộ lọc và nhận về id, vì postMessage sao chép dữ liệu {e3}. Bảng được virtualize, chỉ render dòng đang thấy. Cập nhật giá gom vào buffer và áp một lần mỗi khung hình bằng requestAnimationFrame {e5}. Bộ lọc nằm trên URL. Về a11y, bảng là grid, có aria-rowcount cho tổng số dòng và aria-rowindex cho vị trí từng dòng, vì chỉ một phần dòng có trong DOM {e1} {e2}. Đánh đổi là mất Ctrl+F và phải khai bù a11y. Tôi kiểm bằng INP p75 dưới 200 mili giây và không còn long task khi gõ {e7}.
:::

:::en
# Designing a 100,000-row realtime price table: where to compute, how to render, and how a screen reader knows which row it is on
## Scenario
The setup: design a dashboard for an internal trading desk. The page has a table of about 100,000 symbols, sorting and filtering on many columns, a frozen symbol column on the left, realtime price updates at about 50 per second across the table, and a few summary charts {e8}. Users want to send a link to a colleague that keeps the filters.

The first prototype loads all the data, renders every row as a `<tr>`, and filters on the main thread on every keystroke. On an office laptop, typing in the filter box visibly stutters and scrolling is janky {e8}.
## Question
How do you design this table: is sorting and filtering done on the server or the client, how is it rendered, how do realtime updates avoid jank, and how do you make a table that renders only part of its rows accessible?
## Diagram
The "where to compute" decision tree:

```mermaid
flowchart TD
  Q{"Does the data fit in the weakest device's memory?"} -->|"No"| SV["Server: paging, sorting, filtering, aggregation"]
  Q -->|"Yes"| Q2{"Row-level permissions?"}
  Q2 -->|"Yes"| SV
  Q2 -->|"No"| CL["Client: load once"]
  CL --> WK["Web Worker: sort, filter, aggregate"]
  SV --> VT["Virtualized table: render only rows in view"]
  WK --> VT
  RT["Realtime price updates"] --> BT["Buffer, apply once per frame"]
  BT --> VT
  VT --> A11Y["role grid, aria-rowcount, aria-rowindex"]
```

One keystroke in the filter box after splitting the work:

```mermaid
sequenceDiagram
  participant U as User
  participant M as Main thread
  participant W as Web Worker
  U->>M: types a key
  M->>M: update the input right away
  M->>W: postMessage the new filter
  W->>W: filter and sort 100,000 rows
  W-->>M: list of result ids
  M->>M: render the roughly 40 visible rows
```
## How to approach it
**1. Clarify requirements.** Ask: are 100,000 rows the total or only what this user may see, are there row-level permissions, what is the weakest device to support, how frequent are updates, do users need CSV export or printing. The question the interviewer is waiting for is "where do you compute"; this is an experience-based observation {e9}.

**2. Compute options.**
- **Server:** paging, sorting, filtering and aggregation on the server, with the client holding only what is in view. Fits when the data is too large, has row-level permissions, or changes constantly {e9}.
- **Client:** load once and operate locally for instant feedback. Fits when the data fits in the weakest device's memory {e9}.
- **Hybrid:** the server does coarse filtering and aggregation, the client sorts and refines within the loaded set {e9}.

**3. Compute decision.** With 100,000 symbols, no row-level permissions and office laptops, I pick the client, but move filtering, sorting and aggregation into a [[Web Worker]] so they do not block the [[Main thread]] {e9}. A worker cannot directly manipulate the DOM {e3}, and that is also the right boundary: the worker computes, the main thread renders. Data sent through `postMessage` is copied rather than shared {e3}. So do not resend 100,000 rows on every keystroke: the data lives in the worker, and each time you only send the filter in and get a list of ids back {e9}. If you must move a large block, use a [[Transferable object]]: the resource is transferred to the other context and is only available in one context at a time {e4}. After the transfer, the original object is no longer usable {e4}.

**4. Render decision.** [[Virtualization]]: render only the rows in view plus a few extra at each end ([[Overscan]]), so the number of DOM nodes stays nearly constant regardless of row count {e9}. Each row receives its data by id, and only rows whose price changed re-render. Charts with many points are drawn on canvas instead of one SVG node per point {e9}.

**5. Realtime decision.** Do not apply each price update as it arrives. Collect updates in a buffer and apply them once per frame with `requestAnimationFrame`, which runs a callback before the next repaint {e5}. Rows outside the view only update their data and do not render {e9}.

**6. State in the URL.** Filters and the sort column live in the query string so links can be shared and Back works; row selection and temporary column widths are local state {e9}.

**7. Accessibility.** The interactive table uses `role="grid"` from APG, with arrow keys moving focus between cells {e6}. When only part of the rows are in the DOM, you need to let all users know that only a subset of the data is displayed {e1}. `aria-rowcount` declares the total number of rows, or `-1` if the total is unknown so the browser does not count them itself {e1}. Each row gets an `aria-rowindex` giving its position in the full table {e2}. When only a subset of rows is loaded you still need `aria-rowcount` on the table, even if you do not know the total {e2}.

**8. Verify.** The target is a good [[INP]]: web.dev treats an INP at or below 200 milliseconds as good responsiveness {e7}. Measure at the [[p75]] of field data, split by mobile and desktop {e7}. Reproduce with the Performance panel and CPU throttling: there must be no [[Long task]] tied to a keystroke. Check with a screen reader that a row in the middle of the table is announced with its correct position in the full table. The specific measurement steps are a proposal and have not been run on a real system {e9}.
## Trap: the obvious fix that is wrong
**Only adding a debounce to the filter box.** Debounce reduces how often the filter runs, but the final run is still a long task on the main thread, and rendering 100,000 `<tr>` elements is still there. This is reasoning from the cost structure, not measured on real data {e9}.

**Moving rendering into the worker too.** A worker cannot manipulate the DOM {e3}. If the slow part is DOM rendering, a worker does not help; you have to cut the node count with virtualization {e9}.

**One global store with every row subscribing to all of it.** Each price update re-renders the whole table. Subscribe by row id; this is an experience-based observation {e9}.

**Loading everything and "hiding" unauthorized rows on the client.** The data is still in browser memory and in the network response. Row-level permissions must be enforced on the server {e9}.
## Trade-offs
- **Virtualization loses browser features.** `Ctrl+F` does not find rows outside the view, printing only shows what is rendered, and dynamic row heights must be measured, so scrolling can jump {e9}. Screen readers depend on `aria-rowcount` and `aria-rowindex` being declared, because the browser can only count rows itself when they are all in the DOM {e1} {e2}. For a few hundred rows it is not worth it {e9}.
- **Workers cost data transfer.** Data through `postMessage` is copied {e3}. Transferring is fast, but the sender loses the use of the object {e4}.
- **Client-side compute needs the data to fit in memory.** If the data grows tenfold, the decision may have to move to server or hybrid {e9}.
## Follow-up questions
- **The tab is hidden for an hour and then reopened: do you replay thousands of old updates?** `requestAnimationFrame` calls are paused in most browsers when running in background tabs {e5}. So the buffer can balloon if messages keep arriving. Stop buffering while the tab is hidden; when it becomes visible, fetch a fresh snapshot instead of replaying {e9}.
- **The server sends faster than the client can process?** Batching on the client only cuts render cost, not the cost of receiving and parsing messages. The server needs to batch or throttle per client, for example only sending prices for symbols in view {e9}.
- **Users need to find a symbol in the table?** `Ctrl+F` cannot see rows that are not rendered, so provide a dedicated search box that runs on the data in the worker, then scroll to the result and move focus to that cell {e9}.
- **Export 100,000 rows to CSV?** If the data is on the client, build the file in the worker and download it as a Blob, not on the main thread; if it is too big for memory, let the server stream the file {e9}.
- **The worker is filtering when the user types again: can an old result overwrite a newer one?** It can, if results come back out of order. Tag each filter request with a sequence number and drop results that do not match the latest request; this is a design observation {e9}.
## 60-second model answer
The first question I answer is where to compute. If the data fits in memory and has no row-level permissions, I load it once and let a Web Worker filter, sort and aggregate, because a worker cannot touch the DOM and the main thread only renders {e3}. The data stays in the worker; each keystroke sends only the filter and gets ids back, because postMessage copies data {e3}. The table is virtualized and renders only visible rows. Price updates go into a buffer and are applied once per frame with requestAnimationFrame {e5}. Filters live in the URL. For accessibility the table is a grid, with aria-rowcount for the total and aria-rowindex for each row's position, because only some rows are in the DOM {e1} {e2}. The trade-off is losing Ctrl+F and having to declare accessibility information by hand. I verify with p75 INP under 200 milliseconds and no long tasks while typing {e7}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-rowcount
  ghi-chu: "MDN aria-rowcount: khi chỉ tải một phần dòng thì phải cho mọi người dùng biết chỉ một phần dữ liệu đang hiện; \"If the total number of rows is not known, include aria-rowcount=\\\"-1\\\", which tells the browser to not count the total number of rows\"; nếu mọi dòng có trong DOM thì trình duyệt tự đếm."
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-rowindex
  ghi-chu: "MDN aria-rowindex: khi chỉ một phần dòng có trong DOM, aria-rowindex cần để chỉ vị trí mỗi dòng so với toàn bảng; \"you also need to include aria-rowcount on the table ancestor, even if you don't know the total rowcount\"."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
  ghi-chu: "MDN Using Web Workers: \"you can't directly manipulate the DOM from inside a worker\"; dữ liệu qua postMessage \"is copied rather than shared\"."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects
  ghi-chu: "MDN Transferable objects: tài nguyên được chuyển giữa các ngữ cảnh và \"only available in one context at a time\"; \"Following a transfer, the original object is no longer usable\"."
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame
  ghi-chu: "MDN requestAnimationFrame: gọi callback \"before the next repaint\"; các lời gọi requestAnimationFrame \"are paused in most browsers when running in background tabs or hidden iframes\"."
- id: e6
  loai: nguon
  url: https://www.w3.org/WAI/ARIA/apg/patterns/grid/
  ghi-chu: "APG Grid Pattern: phím mũi tên di chuyển focus giữa các ô (\"Right Arrow: Moves focus one cell to the right.\")."
- id: e7
  loai: nguon
  url: https://web.dev/articles/inp
  ghi-chu: "web.dev INP: \"An INP below or at 200 milliseconds means a page has good responsiveness.\"; ngưỡng đo ở phân vị 75 của dữ liệu thực địa, tách mobile và desktop."
- id: e8
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e9
  loai: chua-kiem
  ghi-chu: "Nhận định kinh nghiệm thiết kế (khung câu hỏi, chọn server, client hay lai, giữ dữ liệu trong worker và chỉ gửi bộ lọc, virtualization và overscan, canvas cho biểu đồ, state trên URL, debounce không đủ, subscribe theo id, phân quyền ở server, tab ẩn, server throttle, ô tìm riêng, xuất CSV, đánh số yêu cầu lọc), chưa kiểm bằng repro hay nguồn chính thức."
:::
