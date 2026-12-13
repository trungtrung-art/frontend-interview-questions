---
id: react-10
mang: react
tang: sau
tags: [react, use-effect, strict-mode, idempotency, side-effects]
lien-quan: [react-09, react-07, react-08, react-11, react-24]
cap-nhat: 2026-12-14
---

:::vi
# Effect khi mount chạy hai lần ở dev: tắt Strict Mode, thêm ref cờ, hay sửa thiết kế?
## Tình huống
Giả sử màn hình xác nhận đơn hàng có một `useEffect(..., [])` làm ba việc khi mount: mở WebSocket theo dõi trạng thái đơn, gửi sự kiện analytics "xem trang xác nhận", và gọi `POST /api/points/redeem` để trừ điểm thưởng đã dùng cho đơn. Ở development, cả ba chạy hai lần: Network panel có hai kết nối WebSocket, hai sự kiện analytics, hai request trừ điểm.

Đề bài cho thêm: trong buổi review, một thành viên đề xuất bỏ `<StrictMode>` vì "production đâu có chạy hai lần", người khác đề xuất thêm `const didRun = useRef(false)` và `return` sớm nếu cờ đã bật {e12}. Bộ phận chăm sóc khách hàng từng nhận vài phản ánh "bị trừ điểm hai lần" nhưng chưa ai nối nó với đoạn code này {e12}.
## Câu hỏi
Bạn xử lý từng việc trong effect này thế nào, và vì sao cả hai đề xuất đều không giải quyết đúng vấn đề?
## Sơ đồ
Phân loại theo lý do mỗi việc phải chạy, rồi mới chọn chỗ đặt code:

```mermaid
flowchart TD
  Q{"Vì sao việc này phải chạy?"} -->|"Đồng bộ với hệ ngoài khi màn hình đang hiện"| C["Kết nối WebSocket"]
  C --> C1["Effect + cleanup đối xứng: connect ở setup, disconnect ở cleanup"]
  Q -->|"Vì màn hình được hiển thị"| A["Analytics xem trang"]
  A --> A1["Để trong effect, chấp nhận trùng ở dev, hoặc gửi từ sự kiện đổi route"]
  Q -->|"Vì người dùng bấm"| P["Trừ điểm thưởng"]
  P --> P1["Event handler + idempotency key, server chống trùng"]
```

Ref cờ che được lần chạy thứ hai ở dev, nhưng effect vẫn chạy lại khi người dùng rời trang rồi bấm Back:

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant R as React
  participant E as "Effect có ref cờ"
  participant S as Server
  U->>R: Mở trang xác nhận
  R->>E: "setup (dev: setup, cleanup, setup)"
  E->>S: "POST /redeem lần 1"
  Note over E: Lần setup thứ hai gặp cờ đã bật nên return
  U->>R: Rời trang
  R->>E: Unmount, không có cleanup, WebSocket vẫn mở
  U->>R: Bấm Back
  R->>E: Mount mới, ref mới là false
  E->>S: "POST /redeem lần 2, trừ điểm lần nữa"
```
## Cách xử lý
**1. Đo.** Mở Network panel, bật Preserve log để request không mất khi chuyển trang {e11}. Lọc theo Fetch/XHR để đếm `POST /api/points/redeem`, lọc theo WS để đếm kết nối WebSocket {e11}. Rê chuột vào cột Initiator để xem stack trace dẫn tới request, xác nhận cả hai request đều từ cùng một effect {e11}. Hai lần chạy ở dev là có chủ đích: khi bật Strict Mode, React chạy thêm một vòng setup và cleanup cho mọi effect ở development {e5}. Câu cần trả lời không phải "vì sao chạy hai lần" mà là "production có chạy lại không". Vì vậy deploy lên môi trường staging chạy ở chế độ production, như react.dev gợi ý khi debug analytics {e3}. Trên staging, mở trang xác nhận, chuyển sang trang khác rồi bấm Back: request trừ điểm xuất hiện lần nữa, vì effect chạy lại khi component mount lại {e4}. Phía server, đếm số đơn có hơn một lần trừ điểm để nối với các phản ánh của khách hàng: truy vấn bảng giao dịch điểm, nhóm theo `orderId` và lọc các nhóm có nhiều hơn một dòng trừ điểm, rồi tra log của endpoint `/api/points/redeem` cho các đơn đó để xem có bao nhiêu request và chúng đến lúc nào.

**2. Khoanh vùng.** Effect này gộp ba việc có ba lý do chạy khác nhau. React đưa ra quy tắc: chỉ dùng effect cho code phải chạy vì component được hiển thị cho người dùng {e7}. Kết nối WebSocket là đồng bộ với hệ ngoài trong lúc màn hình hiện. Analytics xem trang chạy vì màn hình được hiển thị, nên vẫn thuộc effect {e7}. Trừ điểm thì không do việc hiển thị gây ra, react.dev nói đúng trường hợp mua hàng: không muốn mua khi người dùng mở trang, mà muốn mua khi người dùng bấm nút {e4}. Có thao tác thay đổi dữ liệu không có cú bấm nào trên trang, ví dụ quay về từ cổng thanh toán. Khi đó trang quay về cũng không được là nơi duy nhất ghi nhận thanh toán: Stripe viết rằng không thể chỉ kích hoạt fulfillment từ landing page, vì không chắc khách sẽ mở trang đó, và bắt buộc dùng webhook {e22}. Trang quay về chỉ đọc trạng thái để hiển thị, còn việc ghi nhận chạy ở server theo webhook, idempotent theo mã phiên thanh toán. Repro đi kèm dựng lại effect gộp ba việc bằng React 19 và đếm: ở Strict Mode, sau mount có 2 kết nối đang mở và điểm bị trừ 2 lần {e8}. Không Strict Mode thì mount chỉ trừ 1 lần, nhưng rời trang rồi bấm Back nâng tổng lên 3 lần, tính cả lần `<Activity>` ẩn rồi hiện {e8}.

**3. Sửa từng việc.**

- **Kết nối:** effect riêng, setup gọi `connect()`, cleanup gọi `disconnect()`. Cleanup phải dừng hoặc hoàn tác những gì effect đã làm, sao cho người dùng không phân biệt được effect chạy một lần với chuỗi setup → cleanup → setup {e1}. Với WebSocket thật, cleanup gọi `socket.close()`, hàm này đóng cả kết nối đang mở lẫn kết nối đang thiết lập dở {e13}.
- **Analytics:** để trong effect riêng. Ở production không có log truy cập trùng, và react.dev cho thêm lựa chọn gửi analytics từ event handler đổi route thay vì từ effect {e3}.
- **Trừ điểm:** bỏ khỏi effect, đưa vào event handler của hành động người dùng (nút "Đặt hàng" hoặc "Dùng điểm") {e4}. Handler nằm ở component có nút đó: nếu điểm được dùng ngay khi bấm "Đặt hàng" ở trang checkout thì handler thuộc trang checkout, không thuộc `OrderConfirmation`. Code dưới giả định màn hình xác nhận có nút "Dùng điểm". `POST` không được bảo đảm [[Idempotent]], nên một request lặp lại có thể trừ điểm lần nữa {e9}. Gửi kèm [[Idempotency key]] gắn với đơn, ví dụ `redeem-points:<orderId>`, để server nhận ra lần gửi lại của cùng một yêu cầu {e10}. Tốt hơn nữa là để server trừ điểm trong cùng giao dịch tạo đơn, client không gọi một API trừ điểm riêng {e14}.

```js
function OrderConfirmation({ orderId }) {
  useEffect(() => {
    const socket = connectOrderStatus(orderId);
    return () => socket.close(); // cleanup đối xứng
  }, [orderId]);

  useEffect(() => {
    trackPageView('order_confirmation', { orderId }); // chạy vì màn hình được hiển thị
  }, [orderId]);

  const [pending, setPending] = useState(false);
  const [redeem, setRedeem] = useState('idle');
  async function handleRedeem() { // gọi từ nút "Dùng điểm" trên màn hình này
    setPending(true);
    try {
      const res = await fetch('/api/points/redeem', {
        method: 'POST',
        headers: { 'Idempotency-Key': `redeem-points:${orderId}` }, // key cố định theo đơn
        body: JSON.stringify({ orderId }),
      });
      if (res.ok) setRedeem('done');
      else if (res.status === 409) setRedeem('checking'); // lần gửi trước còn đang xử lý: chờ rồi hỏi lại trạng thái
      else setRedeem('failed'); // 5xx: cho bấm lại, vẫn gửi cùng key
    } catch {
      setRedeem('unknown'); // mất mạng hoặc timeout: chưa biết đã trừ chưa, gửi lại cùng key
    } finally {
      setPending(false);
    }
  }
  return <button onClick={handleRedeem} disabled={pending}>Dùng điểm</button>;
}
```

**Xử lý kết quả trừ điểm.** Handler phải đọc mã trạng thái, vì promise của `fetch` chỉ reject khi request thất bại như lỗi mạng, còn khi server trả mã lỗi như 504 thì promise vẫn resolve {e17}. Khi request timeout, client không biết điểm đã bị trừ hay chưa, và đó đúng là trường hợp bản nháp IETF dùng để giải thích vì sao cần idempotency key {e10}. Với cùng key, lần gửi lại sau khi request gốc đã xong nhận phản hồi như request đã hoàn tất, còn lần gửi lại khi request gốc còn đang xử lý nhận 409, và với 409 client không cần sửa request trước khi gửi lại {e10}. Vì vậy mất mạng hay timeout thì gửi lại với đúng key cũ, còn nhận 409 thì chờ rồi hỏi lại trạng thái trừ điểm của đơn thay vì báo lỗi cho người dùng. Với các lỗi 5xx, bản nháp để client làm theo tài liệu của API {e10}. Vì thế hợp đồng API nên ghi rõ: server chỉ lưu kết quả theo key khi giao dịch trừ điểm đã commit, lỗi giữa chừng thì rollback và không lưu key, để lần gửi lại sau một 5xx vẫn được xử lý thay vì bị coi là trùng {e20}. Nếu lần gửi lại tới khi request gốc còn đang xử lý, bản nháp IETF nói server nên trả 409 {e10}. Muốn server nhận ra điều đó thì key phải được ghi trước khi bắt đầu làm: chèn một dòng "đang xử lý" cho key dưới ràng buộc unique, request đồng thời thứ hai chèn thất bại và nhận 409, khi commit thì chuyển dòng sang "xong" kèm kết quả đã lưu, khi rollback thì xóa dòng; đây là lựa chọn thiết kế hay gặp, không phải quy định của bản nháp {e21}.

**4. Kiểm lại.** Ở development với Strict Mode, Network panel phải cho thấy kết nối WebSocket thứ nhất bị đóng và chỉ còn một kết nối mở. Repro đo đúng điều này: connect 2, disconnect 1, còn 1 kết nối mở, và không có request trừ điểm nào khi mount {e8}. Bấm nút hai lần liên tiếp gửi 2 request nhưng điểm chỉ bị trừ 1 lần, vì server giả bỏ qua key đã thấy {e8}. Rời trang thì còn 0 kết nối mở, bấm Back thì có lại 1 kết nối và không trừ điểm thêm {e8}. Trên staging, lặp lại kịch bản rời trang rồi bấm Back và xác nhận không còn request trừ điểm nào ngoài lần bấm nút. Sau khi deploy, chạy lại đúng truy vấn ở bước đo nhưng chỉ lấy các đơn tạo sau thời điểm deploy (đơn cũ bị trừ trùng vẫn nằm trong bảng), theo dõi hằng ngày trong tuần đầu: số đơn bị trừ điểm hơn một lần phải bằng 0, còn số request mà server nhận ra là trùng key cho biết lớp chống trùng đang chặn bao nhiêu lần gửi lặp.
## Bẫy: cách sửa hiển nhiên mà sai
**Thêm ref cờ "đã chạy".** react.dev gọi đây là lỗi phổ biến khi muốn chặn effect chạy hai lần ở dev, và nói nó không sửa lỗi: khi người dùng rời trang, kết nối vẫn không được đóng, và khi quay lại thì một kết nối mới được tạo {e2}. Ref sống theo instance của component. Strict Mode giữ nguyên state khi remount nên ref vẫn là `true`, còn bấm Back tạo instance mới với ref mới là `false` {e1}. Repro cho thấy: với ref cờ, sau mount ở Strict Mode trông như chạy đúng một lần, nhưng rời trang kết nối vẫn mở, và bấm Back thì có kết nối thứ 2 và điểm bị trừ lần 2, kể cả khi không bật Strict Mode {e8}. Ref cờ còn phá `<Activity>`: khi ẩn, React dọn effect để phần bị ẩn không giữ subscription nào {e6}. Effect có ref cờ không có cleanup, nên repro thấy kết nối vẫn mở trong lúc `<Activity>` đang ẩn {e8}.

**Tắt Strict Mode.** Lỗi không nằm ở Strict Mode, Strict Mode chỉ làm lộ effect thiếu cleanup ngay lúc dev, ví dụ số kết nối đang mở nhảy lên 2 {e5}. Câu hỏi đúng không phải "làm sao cho effect chạy một lần" mà là "sửa effect thế nào để nó đúng sau khi remount" {e1}. Tắt đi thì production vẫn chạy lại effect khi người dùng bấm Back {e4}. Từ React 19.2, `<Activity>` cũng dọn effect khi ẩn và tạo lại effect khi hiện, ngay ở production {e6}{e15}.

**Đã chuyển sang event handler nhưng tạo key mới mỗi lần bấm.** Viết `Idempotency-Key: crypto.randomUUID()` ngay trong handler trông đúng chuẩn, nhưng key chỉ giúp server nhận ra lần gửi lại khi lần gửi lại mang cùng key {e10}. Key ngẫu nhiên mỗi lần bấm biến lần bấm thứ hai thành một request mới, nên server vẫn trừ điểm lần nữa; key phải gắn với thứ cần trừ đúng một lần, ở đây là đơn {e16}. Bẫy đi kèm là chỉ khóa nút trong lúc request chạy rồi coi như xong: khóa nút chặn bấm đúp trong một tab, nhưng không chặn retry sau khi mất mạng hay hai tab cùng mở, nên vẫn cần server chống trùng {e16}.
## Đánh đổi
- **Analytics: chấp nhận trùng ở dev hay chuyển sang sự kiện đổi route.** Để trong effect đơn giản nhất và production không trùng {e3}. Cái giá là dashboard dev bị trùng, và `<Activity>` hiện lại hay bấm Back đều tính thêm một lượt xem: repro không Strict Mode đếm được 3 page view sau một lần mount, một lần `<Activity>` hiện lại và một lần Back {e8}. Nếu định nghĩa "lượt xem" của nhóm là mỗi lần điều hướng, gửi từ event handler đổi route khớp hơn {e3}. Nếu cần biết phần nào thật sự được nhìn thấy, react.dev gợi ý intersection observer {e3}.
- **Idempotency key ở server.** Key giúp server nhận ra lần gửi lại của cùng một request {e10}. Chỉ server mới chặn chắc chắn được trừ trùng qua mọi đường (bấm hai lần, retry khi mất mạng, hai tab), còn khóa nút ở client chỉ giảm bấm đúp trong một tab {e16}. Cái giá là server phải lưu key, xử lý request trùng đang chạy song song (bản nháp IETF gợi ý trả 409), và quyết định giữ key bao lâu {e10}. Đặc tả `Idempotency-Key` còn là Internet-Draft, chưa phải RFC, nên định dạng cụ thể theo API của nhóm {e10}.
- **Trừ điểm trong cùng giao dịch tạo đơn hay giữ API trừ điểm riêng.** Gộp vào giao dịch tạo đơn bỏ hẳn một request từ client, nhưng ghép dịch vụ điểm thưởng với dịch vụ đơn hàng: muốn tách điểm thưởng thành dịch vụ riêng sau này thì phải gỡ ra, và mọi thay đổi luật trừ điểm đều chạm vào luồng tạo đơn {e14}. Khi điểm được dùng sau khi đơn đã tạo (nút "Dùng điểm" trên màn hình xác nhận) hoặc điểm do dịch vụ khác quản lý, vẫn phải giữ API trừ điểm riêng kèm idempotency key {e14}.
- **Khi nào không cần cleanup đối xứng.** Logic chỉ chạy một lần mỗi lần tải app, như khởi tạo SDK, có thể dùng biến ở mức module (`didInit`) để effect bỏ qua các lần mount sau, hoặc chạy ngay khi khởi tạo module thay vì trong effect {e7}. Đổi lại, nó không chạy lại khi component mount lại, nên không dùng cho thứ gắn với một màn hình như kết nối theo `orderId`.
- **Tắt Strict Mode chỉ tạm thời.** react.dev cho phép tạm tắt Strict Mode để debug sự kiện analytics {e3}. Tắt hẳn để "hết chạy hai lần" là đổi một cảnh báo sớm ở dev lấy lỗi thật ở production {e5}.
## Câu đào sâu
- **Strict Mode chạy lại effect thì state có mất không?** Không. Khi bật Strict Mode, React remount mọi component một lần sau mount, state và DOM được giữ nguyên {e1}. Đó cũng là lý do ref cờ vẫn là `true` ở lần setup thứ hai.
- **Đã có idempotency key ở server rồi, còn cần chuyển trừ điểm ra event handler không?** Còn. Key chặn trừ trùng, nhưng effect vẫn gửi request mỗi lần người dùng mở lại trang, kể cả khi họ chưa hề bấm gì, và react.dev nói thao tác như mua hàng phải do người dùng bấm gây ra {e4}. Ngoài ra, key gắn với đơn chỉ đúng khi mỗi đơn chỉ được trừ điểm một lần, request hợp lệ thứ hai với nội dung khác phải dùng key khác {e10}.
- **`<Activity>` thay đổi gì với effect?** Khi ẩn, React dọn effect của các con. Khi hiện lại, React khôi phục state và tạo lại effect {e6}. Vì vậy effect không có cleanup đối xứng sẽ lỗi cả ở production, không chỉ ở dev với Strict Mode {e8}.
- **Với cleanup đối xứng, ở dev kết nối thứ nhất vẫn mở rồi đóng ngay. Nếu server gửi push hay đếm "khách đang theo dõi đơn" mỗi khi có kết nối mới thì sao?** Kết nối ngắn đó vẫn chạm tới server, và nó không chỉ có ở dev: `<Activity>` ẩn rồi hiện và bấm Back cũng đóng rồi mở lại kết nối ở production {e6}{e4}. Quy tắc của React là người dùng không được phân biệt effect chạy một lần với chuỗi setup → cleanup → setup {e1}. Vì vậy server không nên coi việc mở kết nối là hành động nghiệp vụ: đếm người xem theo kết nối đang mở chứ không theo số lần mở, và gửi push hay đăng ký theo dõi khi client gửi thông điệp xác nhận, có chống trùng theo người dùng và đơn {e16}.
- **Muốn gửi analytics kèm giá trị mới nhất (theme, user) mà không làm kết nối chạy lại thì sao?** Tách analytics khỏi effect kết nối như trong bài, mỗi effect một lý do chạy. Phần đọc giá trị mới nhất mà không thành dependency là chủ đề của câu react-08 {e12}.
- **Khi `orderId` đổi, cleanup gọi `socket.close()`, nhưng một message của đơn cũ đã vào handler. Làm sao chặn trạng thái đơn cũ ghi đè đơn mới?** Với WebSocket gốc của trình duyệt, message đến sau `close()` bị bỏ: `close()` chuyển trạng thái sang CLOSING ngay, và đặc tả bỏ qua message khi trạng thái không còn là OPEN {e18}. Lỗ hổng nằm ở việc async đang chạy dở: handler đã nhận message rồi mới `await` tải chi tiết đơn, và repro cho thấy khi lần tải đó xong sau khi đã chuyển sang đơn `B2`, màn hình `B2` hiện `A1: đã giao` {e8}. Cách sửa giống mẫu react.dev dùng khi fetch trong effect: khai báo `let active = true` trong effect, cleanup đặt `active = false`, handler kiểm `active` trước khi `setState`, để kết quả không còn liên quan bị bỏ qua dù nó đến sau {e19}. Với cờ này, repro giữ màn hình `B2` ở `B2: đang chờ` {e8}. Khi kết nối được dùng chung cho nhiều đơn hoặc đi qua thư viện có hàng đợi riêng, so thêm `msg.orderId` với `orderId` hiện tại trước khi `setState` {e20}.
## Trả lời mẫu 60 giây
Strict Mode không phải lỗi, nó làm lộ lỗi: ở development React chạy thêm một vòng setup và cleanup cho mọi effect {e5}. Tôi đếm request trong Network panel có bật Preserve log, rồi thử bản staging: rời trang và bấm Back thì request trừ điểm lại chạy {e4}. Vì vậy tôi phân loại từng việc. WebSocket có cleanup đối xứng, nên ở dev cuối cùng chỉ còn một kết nối mở {e8}. Analytics ở lại effect vì màn hình được hiển thị, và production không có log truy cập trùng {e3}. Trừ điểm do người dùng bấm, nên chuyển sang event handler kèm idempotency key để server chống trùng {e10}. Ref cờ chỉ che lần chạy thứ hai: kết nối không bao giờ đóng và bấm Back lại trừ điểm {e2}. Tắt Strict Mode chỉ giấu tín hiệu, và Activity vẫn tạo lại effect ở production {e6}.
:::

:::en
# An Effect on mount runs twice in dev: disable Strict Mode, add a ref flag, or fix the design?
## Scenario
Suppose an order confirmation screen has a `useEffect(..., [])` that does three things on mount: opens a WebSocket to track the order status, sends an analytics "viewed confirmation page" event, and calls `POST /api/points/redeem` to deduct the reward points used on the order. In development all three run twice: the Network panel shows two WebSocket connections, two analytics events and two point-deduction requests.

The problem statement adds: in code review, one teammate proposes removing `<StrictMode>` because "production doesn't run it twice", and another proposes adding `const didRun = useRef(false)` and returning early if the flag is set {e12}. Customer support has received a few "my points were deducted twice" reports, but nobody has linked them to this code {e12}.
## Question
How do you handle each task in this Effect, and why do both proposals fail to address the real problem?
## Diagram
Classify by why each task must run, and only then choose where the code goes:

```mermaid
flowchart TD
  Q{"Why must this run?"} -->|"Sync with an external system while the screen is shown"| C["WebSocket connection"]
  C --> C1["Effect + symmetric cleanup: connect in setup, disconnect in cleanup"]
  Q -->|"Because the screen was displayed"| A["Page view analytics"]
  A --> A1["Keep it in an Effect, accept dev duplicates, or send from the route change event"]
  Q -->|"Because the user clicked"| P["Deduct reward points"]
  P --> P1["Event handler + idempotency key, server deduplicates"]
```

A ref flag hides the second run in dev, but the Effect still runs again when the user leaves the page and presses Back:

```mermaid
sequenceDiagram
  participant U as User
  participant R as React
  participant E as "Effect with ref flag"
  participant S as Server
  U->>R: Opens the confirmation page
  R->>E: "setup (dev: setup, cleanup, setup)"
  E->>S: "POST /redeem, first time"
  Note over E: The second setup sees the flag set and returns
  U->>R: Leaves the page
  R->>E: Unmount, no cleanup, WebSocket stays open
  U->>R: Presses Back
  R->>E: New mount, new ref is false
  E->>S: "POST /redeem, second time, points deducted again"
```
## How to approach it
**1. Measure.** Open the Network panel and enable Preserve log so requests survive navigation {e11}. Filter by Fetch/XHR to count `POST /api/points/redeem`, and by WS to count WebSocket connections {e11}. Hover over the Initiator column to see the stack trace leading to each request, confirming both requests come from the same Effect {e11}. The double run in dev is deliberate: with Strict Mode on, React runs one extra setup and cleanup cycle for every Effect in development {e5}. The question to answer is not "why does it run twice" but "does production run it again". So deploy to a staging environment that runs in production mode, as react.dev suggests for debugging analytics {e3}. On staging, open the confirmation page, go to another page and press Back: the point-deduction request appears again, because the Effect runs again when the component mounts again {e4}. On the server, count orders with more than one deduction to link them to the customer reports: query the points transaction table, group by `orderId` and keep the groups with more than one deduction row, then check the `/api/points/redeem` endpoint log for those orders to see how many requests arrived and when.

**2. Narrow it down.** This Effect bundles three tasks with three different reasons to run. React gives the rule: use Effects only for code that should run because the component was displayed to the user {e7}. The WebSocket connection is synchronisation with an external system while the screen is shown. The page view runs because the screen was displayed, so it still belongs in an Effect {e7}. Deducting points is not caused by displaying anything, and react.dev covers exactly the buying case: you don't want to buy when the user visits the page, you want to buy when the user clicks the button {e4}. Some data-changing actions have no click on the page, for example returning from a payment gateway. Then the return page must not be the only place that records the payment either: Stripe says you can't rely on triggering fulfillment only from your landing page, because it's not guaranteed customers visit that page, and webhooks are required {e22}. The return page only reads the status to display it, while recording happens on the server from the webhook, idempotent per checkout session id. The accompanying repro rebuilds the three-task Effect with React 19 and counts: under Strict Mode, after mount there are 2 open connections and the points are deducted 2 times {e8}. Without Strict Mode the mount deducts only once, but leaving and pressing Back brings the total to 3 deductions, counting one `<Activity>` hide and show {e8}.

**3. Fix each task.**

- **Connection:** its own Effect, setup calls `connect()`, cleanup calls `disconnect()`. The cleanup must stop or undo whatever the Effect did, so the user cannot distinguish the Effect running once from a setup → cleanup → setup sequence {e1}. With a real WebSocket the cleanup calls `socket.close()`, which closes both an open connection and a connection attempt still in progress {e13}.
- **Analytics:** keep it in its own Effect. Production has no duplicate visit logs, and react.dev also offers sending analytics from route change event handlers instead of Effects {e3}.
- **Deducting points:** remove it from the Effect and put it in the event handler of the user action (the "Place order" or "Use points" button) {e4}. The handler lives in the component that owns that button: if points are used as soon as "Place order" is clicked on the checkout page, the handler belongs to the checkout page, not to `OrderConfirmation`. The code below assumes the confirmation screen has a "Use points" button. `POST` is not guaranteed to be [[Idempotent]], so a repeated request can deduct points again {e9}. Send an [[Idempotency key]] tied to the order, for example `redeem-points:<orderId>`, so the server recognises retries of the same request {e10}. Better still, have the server deduct the points inside the same transaction that creates the order, so the client never calls a separate deduction API {e14}.

```js
function OrderConfirmation({ orderId }) {
  useEffect(() => {
    const socket = connectOrderStatus(orderId);
    return () => socket.close(); // symmetric cleanup
  }, [orderId]);

  useEffect(() => {
    trackPageView('order_confirmation', { orderId }); // runs because the screen was displayed
  }, [orderId]);

  const [pending, setPending] = useState(false);
  const [redeem, setRedeem] = useState('idle');
  async function handleRedeem() { // called from the "Use points" button on this screen
    setPending(true);
    try {
      const res = await fetch('/api/points/redeem', {
        method: 'POST',
        headers: { 'Idempotency-Key': `redeem-points:${orderId}` }, // fixed key per order
        body: JSON.stringify({ orderId }),
      });
      if (res.ok) setRedeem('done');
      else if (res.status === 409) setRedeem('checking'); // previous send still processing: wait, then ask for the status
      else setRedeem('failed'); // 5xx: allow another click, still with the same key
    } catch {
      setRedeem('unknown'); // network drop or timeout: unknown whether deducted, resend with the same key
    } finally {
      setPending(false);
    }
  }
  return <button onClick={handleRedeem} disabled={pending}>Use points</button>;
}
```

**Handling the deduction result.** The handler must read the status code, because a `fetch` promise only rejects when the request fails, such as on a network error, and still resolves when the server answers with an error code such as 504 {e17}. When the request times out, the client does not know whether the points were deducted, and that is exactly the case the IETF draft uses to explain why an idempotency key is needed {e10}. With the same key, a retry after the original request completed gets a response as if the request had completed, a retry while the original is still being processed gets 409, and for 409 the client does not need to correct the request before retrying {e10}. So on a network drop or timeout, resend with the same key, and on 409, wait and then ask for the order's deduction status instead of showing the user an error. For 5xx errors the draft leaves the client to follow the API's documentation {e10}. So the API contract should state that the server stores the result for a key only once the deduction transaction has committed, and a failure midway rolls back without storing the key, so a retry after a 5xx is still processed instead of being treated as a duplicate {e20}. If a retry arrives while the original request is still being processed, the IETF draft says the server should reply 409 {e10}. For the server to notice that, the key must be recorded before the work starts: insert a "processing" row for the key under a unique constraint, so the second concurrent request fails the insert and gets 409, then switch the row to "done" with the stored result on commit, or delete it on rollback; this is a common design choice, not a rule from the draft {e21}.

**4. Verify.** In development with Strict Mode, the Network panel must show the first WebSocket connection closed and only one connection left open. The repro measures exactly this: connect 2, disconnect 1, 1 connection open, and no point-deduction request on mount {e8}. Clicking the button twice in a row sends 2 requests but deducts the points only once, because the fake server ignores a key it has already seen {e8}. Leaving the page leaves 0 open connections, and pressing Back brings back 1 connection with no extra deduction {e8}. On staging, repeat the leave-and-press-Back scenario and confirm there is no point-deduction request other than the button click. After deploying, rerun the same query from the measure step but only for orders created after the deploy (old double-deducted orders stay in the table), checking daily during the first week: the number of orders deducted more than once must be 0, while the number of requests the server recognised as a duplicate key shows how many repeated sends the deduplication layer is blocking.
## Trap: the obvious fix that is wrong
**Adding a "did run" ref flag.** react.dev calls this a common pitfall when trying to stop Effects firing twice in development, and says it doesn't fix the bug: when the user navigates away the connection still isn't closed, and when they come back a new connection is created {e2}. A ref lives with the component instance. Strict Mode preserves state when it remounts, so the ref is still `true`, while pressing Back creates a new instance whose new ref is `false` {e1}. The repro shows it: with a ref flag, after mount under Strict Mode it looks like it ran exactly once, but leaving the page leaves the connection open, and pressing Back opens a 2nd connection and deducts the points a 2nd time, even without Strict Mode {e8}. A ref flag also breaks `<Activity>`: when hidden, React cleans up Effects so the hidden part holds no subscriptions {e6}. The ref-flag Effect has no cleanup, so the repro sees the connection still open while the `<Activity>` is hidden {e8}.

**Disabling Strict Mode.** The bug is not in Strict Mode, Strict Mode only exposes an Effect missing its cleanup right away in dev, for example the number of active connections jumping to 2 {e5}. The right question isn't "how to run an Effect once" but "how to fix my Effect so that it works after remounting" {e1}. Turn it off and production still re-runs the Effect when the user presses Back {e4}. Since React 19.2, `<Activity>` also cleans up Effects when hidden and re-creates them when shown, in production {e6}{e15}.

**Moving to an event handler but creating a new key on every click.** Writing `Idempotency-Key: crypto.randomUUID()` inside the handler looks by the book, but the key only lets the server recognise a retry when the retry carries the same key {e10}. A random key per click turns the second click into a new request, so the server deducts the points again; the key must be tied to the thing that may be deducted exactly once, here the order {e16}. The companion trap is only disabling the button while the request runs and calling it done: disabling the button stops a double click in one tab, but not a retry after a network drop or two open tabs, so the server still has to deduplicate {e16}.
## Trade-offs
- **Analytics: accept dev duplicates or move to the route change event.** Keeping it in an Effect is simplest and production has no duplicates {e3}. The cost is duplicated dev dashboards, and an `<Activity>` being shown again or a Back press each counts one more view: the repro without Strict Mode counts 3 page views after one mount, one `<Activity>` show and one Back {e8}. If the team defines a "view" as each navigation, sending from the route change event handler fits better {e3}. If you need to know which parts were actually seen, react.dev suggests intersection observers {e3}.
- **Idempotency key on the server.** The key lets the server recognise retries of the same request {e10}. Only the server can reliably stop duplicate deductions across every path (double clicks, retries after a network drop, two tabs), while disabling the button on the client only reduces double clicks in one tab {e16}. The cost is that the server must store keys, handle a duplicate request that arrives while the original is still running (the IETF draft suggests replying 409), and decide how long to keep keys {e10}. The `Idempotency-Key` specification is still an Internet-Draft, not an RFC, so the exact format follows your team's API {e10}.
- **Deduct inside the order transaction or keep a separate deduction API.** Folding it into the order transaction removes a client request entirely, but couples the rewards service to the order service: splitting rewards into its own service later means pulling it back out, and every change to the deduction rules touches the order creation flow {e14}. When points are used after the order already exists (a "Use points" button on the confirmation screen) or another service owns the points, you still need a separate deduction API with an idempotency key {e14}.
- **When symmetric cleanup is not needed.** Logic that must run once per app load, such as initialising an SDK, can use a module-level variable (`didInit`) so the Effect skips later mounts, or run during module initialization instead of in an Effect {e7}. In exchange it does not run again when the component remounts, so do not use it for anything tied to a screen, like a connection per `orderId`.
- **Disabling Strict Mode only temporarily.** react.dev allows temporarily opting out of Strict Mode to debug analytics events {e3}. Turning it off for good to "stop the double run" trades an early warning in dev for a real bug in production {e5}.
## Follow-up questions
- **When Strict Mode re-runs Effects, is state lost?** No. With Strict Mode on, React remounts every component once after mount, and state and DOM are preserved {e1}. That is also why the ref flag is still `true` on the second setup.
- **If the server already has an idempotency key, do you still need to move the deduction to an event handler?** Yes. The key stops duplicate deductions, but the Effect still sends a request every time the user reopens the page, even if they never clicked anything, and react.dev says actions like buying must be caused by the user's click {e4}. Also, a key tied to the order is only right if each order may be deducted once, a second valid request with a different payload must use a different key {e10}.
- **What does `<Activity>` change for Effects?** When hidden, React cleans up the children's Effects. When shown again, React restores state and re-creates the Effects {e6}. So an Effect without symmetric cleanup breaks in production too, not only in dev under Strict Mode {e8}.
- **With symmetric cleanup, in dev the first connection still opens and then closes right away. What if the server sends a push or counts "customers watching this order" on every new connection?** That short connection still reaches the server, and it is not dev-only: an `<Activity>` hide and show or a Back press also closes and reopens the connection in production {e6}{e4}. React's rule is that the user must not be able to distinguish the Effect running once from a setup → cleanup → setup sequence {e1}. So the server should not treat opening a connection as a business action: count viewers by connections currently open rather than by how many were opened, and send pushes or register a watcher when the client sends a confirming message, deduplicated per user and order {e16}.
- **What if analytics must include the latest values (theme, user) without making the connection re-run?** Split analytics from the connection Effect as above, one reason to run per Effect. Reading the latest values without making them dependencies is the topic of question react-08 {e12}.
- **When `orderId` changes, the cleanup calls `socket.close()`, but a message for the old order has already reached the handler. How do you stop the old order's status from overwriting the new one?** With the browser's native WebSocket, a message arriving after `close()` is dropped: `close()` moves the state to CLOSING right away, and the specification ignores a message when the state is no longer OPEN {e18}. The gap is async work already in flight: the handler received the message and then `await`s the order details, and the repro shows that when that load finishes after switching to order `B2`, the `B2` screen shows `A1: đã giao` {e8}. The fix is the pattern react.dev uses for fetching in an Effect: declare `let active = true` in the Effect, set `active = false` in the cleanup, and have the handler check `active` before `setState`, so a result that is no longer relevant is ignored even if it arrives later {e19}. With this flag the repro keeps the `B2` screen at `B2: đang chờ` {e8}. When the connection is shared across orders or goes through a library with its own queue, also compare `msg.orderId` with the current `orderId` before `setState` {e20}.
## 60-second model answer
Strict Mode is not the bug, it exposes one: in development React runs an extra setup and cleanup cycle for every Effect {e5}. I count requests in the Network panel with Preserve log, then test a staging build: leave the page and press Back, and the points request fires again {e4}. So I classify each task. The WebSocket gets a symmetric cleanup, so dev ends with one open connection {e8}. Analytics stays in the Effect because the screen was displayed, and production has no duplicate visit logs {e3}. Deducting points is caused by a click, so it moves to the event handler with an idempotency key the server deduplicates {e10}. A ref flag only hides the second run: the connection never closes and Back deducts again {e2}. Disabling Strict Mode just hides the signal, and Activity re-creates Effects in production anyway {e6}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/learn/synchronizing-with-effects
  ghi-chu: Trang viết "in development React remounts every component once immediately after its initial mount", khi bật Strict Mode thì state và DOM được giữ nguyên, câu hỏi đúng là "how to fix my Effect so that it works after remounting", và cleanup "should stop or undo whatever the Effect was doing" sao cho người dùng không phân biệt được chạy một lần với setup → cleanup → setup.
- id: e2
  loai: nguon
  url: https://react.dev/learn/synchronizing-with-effects
  ghi-chu: Pitfall "Don’t use refs to prevent Effects from firing" gọi ref cờ là "A common pitfall", nói nó "doesn’t fix the bug" vì rời trang thì kết nối không đóng và quay lại thì tạo kết nối mới.
- id: e3
  loai: nguon
  url: https://react.dev/learn/synchronizing-with-effects
  ghi-chu: Mục Sending analytics viết "In production, there will be no duplicate visit logs", gợi ý deploy lên staging (chạy ở chế độ production) hoặc tạm tắt Strict Mode để debug analytics, gửi analytics từ event handler đổi route thay vì effect, và dùng intersection observer để đo phần nào được nhìn thấy.
- id: e4
  loai: nguon
  url: https://react.dev/learn/synchronizing-with-effects
  ghi-chu: Mục Not an Effect - Buying a product viết không nên đặt logic mua trong effect, vì người dùng sang trang khác rồi bấm Back thì effect chạy lại, và muốn mua khi người dùng bấm nút chứ không phải khi mở trang.
- id: e5
  loai: nguon
  url: https://react.dev/reference/react/StrictMode
  ghi-chu: Trang viết khi bật Strict Mode, React chạy thêm một vòng setup+cleanup ở development cho mọi effect, và ví dụ kết nối thiếu cleanup làm số kết nối đang mở nhảy lên 2.
- id: e6
  loai: nguon
  url: https://react.dev/reference/react/Activity
  ghi-chu: Trang viết khi Activity bị ẩn, React dọn (destroy) effect của các con, gỡ subscription đang chạy, và khi hiện lại thì khôi phục state và tạo lại effect.
- id: e7
  loai: nguon
  url: https://react.dev/learn/you-might-not-need-an-effect
  ghi-chu: Trang viết request analytics nên ở lại trong effect vì lý do gửi là form được hiển thị, "Use Effects only for code that should run because the component was displayed to the user", và với logic chỉ chạy một lần mỗi lần tải app thì thêm biến top-level (didInit) để effect bỏ qua các lần sau, hoặc chạy ngay khi khởi tạo module trước khi app render.
- id: e8
  loai: chay
  repro: repro/react-10/
- id: e9
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Glossary/Idempotent
  ghi-chu: MDN định nghĩa phương thức idempotent và viết "The POST and PATCH methods are not guaranteed to be idempotent".
- id: e10
  loai: nguon
  url: https://datatracker.ietf.org/doc/html/draft-ietf-httpapi-idempotency-key-header
  ghi-chu: Internet-Draft của IETF (chưa phải RFC). Định nghĩa idempotency key là giá trị duy nhất do client tạo để server nhận ra lần gửi lại của cùng một request, key không được dùng lại với payload khác, và request gửi lại khi request gốc còn đang xử lý thì server nên trả 409.
- id: e11
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/network/reference?hl=en
  ghi-chu: Tài liệu Network panel của Chrome DevTools - Preserve log giữ request qua các lần tải trang, nút lọc Fetch/XHR và WS (WebSocket), rê chuột vào cột Initiator để xem stack trace dẫn tới request.
- id: e12
  loai: chua-kiem
  ghi-chu: Chi tiết giả định để dựng tình huống, không phải sự việc thật. Việc tắt Strict Mode là đề xuất hay gặp chỉ là nhận định kinh nghiệm. Liên kết tới câu react-08 là tham chiếu nội bộ.
- id: e13
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/WebSocket/close
  ghi-chu: MDN viết WebSocket.close() đóng kết nối WebSocket hoặc lần thử kết nối đang diễn ra, nếu có.
- id: e14
  loai: chua-kiem
  ghi-chu: Nhận định thiết kế từ kinh nghiệm, không phải khẳng định của tài liệu - trừ điểm trong cùng giao dịch tạo đơn ở server, cái giá là ghép dịch vụ điểm với dịch vụ đơn, và khi nào vẫn giữ API trừ điểm riêng. Chưa có nguồn hay repro.
- id: e15
  loai: nguon
  url: https://react.dev/blog/2025/10/01/react-19-2
  ghi-chu: Bài công bố "React 19.2 is now available on npm!" liệt kê Activity trong mục New React Features.
- id: e16
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm, chưa có nguồn hay repro - chỉ server chặn chắc trừ trùng qua mọi đường còn khóa nút chỉ giảm bấm đúp trong một tab, key phải gắn với thứ cần trừ đúng một lần nên tạo key ngẫu nhiên mỗi lần bấm là bẫy hay gặp, và server không nên coi việc mở kết nối là hành động nghiệp vụ.
- id: e17
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Window/fetch
  ghi-chu: MDN viết "A fetch() promise only rejects when the request fails, for example, because of a badly-formed request URL or a network error" và "A fetch() promise does not reject if the server responds with HTTP status codes that indicate errors (404, 504, etc.)".
- id: e18
  loai: nguon
  url: https://websockets.spec.whatwg.org/
  ghi-chu: Đặc tả WebSockets của WHATWG - bước của close() đặt ready state thành CLOSING, và khi nhận một WebSocket message thì "If ready state is not OPEN (1), then return", tức message đến sau close() không phát sự kiện message.
- id: e19
  loai: nguon
  url: https://react.dev/learn/synchronizing-with-effects
  ghi-chu: Mục Fetching data viết cleanup "should either abort the fetch or ignore its result", ví dụ dùng biến cục bộ ignore đặt true ở cleanup, và nói khi userId đổi từ Alice sang Bob thì cleanup bảo đảm phản hồi của Alice bị bỏ qua dù đến sau Bob.
- id: e20
  loai: chua-kiem
  ghi-chu: Nhận định thiết kế từ kinh nghiệm, chưa có nguồn hay repro - bản nháp IETF để lỗi 5xx cho tài liệu của API quyết định, việc chỉ lưu key khi giao dịch đã commit là một lựa chọn hợp đồng hay gặp chứ không phải quy định của bản nháp; việc so orderId trong message khi kết nối dùng chung hoặc đi qua thư viện có hàng đợi riêng cũng là nhận định kinh nghiệm.
- id: e21
  loai: chua-kiem
  ghi-chu: Nhận định thiết kế từ kinh nghiệm, chưa có repro - bản nháp IETF (e10) chỉ nói trả 409 khi request gốc còn đang xử lý, không quy định cách server nhận ra; bản ghi "đang xử lý" với ràng buộc unique là một cách hay gặp.
- id: e22
  loai: nguon
  url: https://docs.stripe.com/checkout/fulfillment
  ghi-chu: Stripe viết "You can't rely on triggering fulfillment only from your checkout landing page, because it's not guaranteed customers visit that page" và "You must use webhooks to make sure fulfillment happens for every payment".
:::
