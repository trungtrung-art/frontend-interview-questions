# Mảng 3 — Mạng và bất đồng bộ

Chế độ hỏng quanh việc request đi lúc nào, huỷ lúc nào, và ai đọc kết quả của nó — cùng cách
chứng minh thời gian nằm ở đâu thay vì đoán "mạng chậm". Mảng 3 của 7; khuôn câu và cách dùng ở
[README](./README.md).

---

## CDH-03-01: Sáu widget realtime chiếm hết kết nối, request thứ bảy nằm im 29,4 giây rồi mới đi

### Tình huống

Hệ điều độ xe nội bộ, chạy sau nginx trong mạng công ty. Trang Điều phối có sáu widget realtime —
vị trí xe, đơn mới, cảnh báo nhiệt độ, tin nhắn tài xế, trạng thái kho, hàng chờ ký — mỗi widget
giữ một vòng long-poll riêng:

```ts
// useLivePoll.ts — dùng ở cả sáu widget
async function vongLap(kenh: string, nhan: (d: Tin[]) => void) {
  for (;;) {
    const r = await fetch(`/api/live/${kenh}`);   // server treo tối đa 30 giây rồi trả 204
    if (r.status === 200) nhan(await r.json());
    // 204 nghĩa là không có tin mới: gọi lại ngay
  }
}
```

Trang tải xong, sáu vòng chạy. Chừng **0,6 giây** sau khi cả sáu vừa bước vào chu kỳ mới, người
điều phối bấm vào một chuyến để mở panel chi tiết. Skeleton đứng **29,45 giây** rồi dữ liệu mới
hiện, đúng và đủ. Mở thêm một tab nữa của cùng app thì tab đó **trắng trơn** gần nửa phút — chưa
có cả HTML, không phải skeleton.

Network panel, dòng `GET /api/trips/8821`, cột **Time**: 29,45 s. Tab **Timing** của chính dòng
đó:

| Mục trong tab Timing | Số đo |
|---|---|
| Queueing | 0,6ms |
| Stalled | 29.397ms |
| DNS Lookup | 0,2ms |
| Initial connection | 1,1ms |
| Request sent | 0,1ms |
| Waiting for server response (TTFB) | 34ms |
| Content Download | 12ms |

Cột **Protocol** — chuột phải vào hàng tiêu đề mới bật ra — ghi `http/1.1` ở mọi dòng.

### Câu hỏi

TTFB 34ms nghĩa là server trả lời trong 34 mili giây. Vậy 29,4 giây kia nằm ở đâu, vì sao con số
đó gần đúng bằng 30 giây trừ đi 0,6 giây, và vì sao nâng timeout long-poll từ 30 lên 60 giây lại
làm mọi thứ tệ gấp đôi chứ không tốt lên?

### Thực sự đang xảy ra gì

HTTP/1.1 không ghép kênh: một kết nối TCP tại một thời điểm phục vụ đúng một request. Muốn sáu
request song song thì phải có sáu kết nối. Chrome cho mỗi origin tối đa **6 kết nối đồng thời**:
bắn 10 `fetch` cùng lúc vào một origin thì server nhận đúng 6, bốn cái còn lại chưa rời khỏi máy.

Sáu vòng long-poll giữ đủ sáu chỗ, mỗi chỗ suốt 30 giây. Request chi tiết không có chỗ nên nó
nằm trong hàng đợi của socket pool: **chưa một byte nào rời khỏi máy**. Server chỉ nhận được nó
khi vòng long-poll đầu tiên chạm mốc 30 giây và trả 204. Người dùng bấm ở giây thứ 0,6 của chu kỳ
nên quãng chờ còn lại là 30.000 − 600 = **29.400ms**, và quãng ấy nằm trọn trong hai mục đầu của
tab Timing: Queueing 0,6 cộng Stalled 29.397 ra 29.397,6ms. Chênh khoảng 2ms so với phép trừ —
dưới ngưỡng phân giải của hai đồng hồ đang so với nhau, không đủ để quy cho cơ chế nào. Năm mục
còn lại chỉ chạy **sau** khi đã có chỗ: 0,2 + 1,1 + 0,1 + 34 + 12 = 47,4ms. Cộng hết ra
29.445,0ms, tức 29,45 s ở cột Time.

Vòng long-poll vừa trả 204 thì gọi lại ngay, nên câu hỏi tiếp theo là ai giành được chỗ vừa nhả.
Đo được: request đang xếp hàng đi trước, request long-poll mới xếp sau nó — nếu ngược lại thì
panel chi tiết sẽ chờ vô hạn chứ không phải 29,4 giây.

Ngân sách 6 không phải mỗi tab một bộ: ba tab cùng mở app, mỗi tab bắn 10 request, server vẫn chỉ
nhận 6 cùng lúc. Luật đúng là **một ngân sách cho mỗi origin trong mỗi phân vùng mạng**, mà phân
vùng thì khoá theo site đang mở ở khung ngoài cùng — nên mọi tab đang mở app này dùng chung một
ngân sách, còn cùng API đó gọi từ một site khác thì bên kia có ngân sách riêng.

Vì vậy tab vừa mở ra trắng trơn: request điều hướng lấy HTML cũng cần một kết nối như mọi request
khác, và nó không tới server cho tới khi một long-poll nhả chỗ. Skeleton thì ngược lại, chỉ xuất
hiện ở tab **đã có shell trong bộ nhớ** và chỉ còn thiếu dữ liệu.

Nâng timeout long-poll lên 60 giây không nới chỗ nào cả, nó giữ mỗi chỗ lâu gấp đôi. Thêm retry
còn tệ hơn: mỗi lần thử lại là một request mới xếp vào đúng hàng đợi đó.

### Cách chứng minh

**1. Đọc cột Protocol trước mọi thứ khác.** Chẩn đoán này chỉ đúng cho `http/1.1`. Đo lại đúng
kịch bản trên một server HTTP/2: 10 long-poll cùng chạy được, không có ai bị giữ chỗ, và request
thứ 11 có Stalled **0,2ms**. HTTP/2 ghép nhiều stream trên một kết nối nên không có hàng đợi kiểu
này. Thấy cột Protocol ghi `h2` mà vẫn chậm thì bỏ hẳn giả thuyết giới hạn kết nối, đi tìm chỗ
khác.

**2. Đọc đúng dòng trong tab Timing.** Bốn đại lượng, bốn ý nghĩa, và chúng không thay nhau được:

- **Queueing** đo từ lúc trang phát request tới lúc tầng mạng nhận việc. Ở đây 0,6ms, tức trình
  duyệt **không** hoãn vì ưu tiên thấp.
- **Stalled** đo từ lúc tầng mạng nhận việc tới mốc DNS/kết nối/gửi đầu tiên — chính là quãng chờ
  một chỗ trong pool. Ở đây 29.397ms.
- **Waiting (TTFB)** đo từ lúc gửi xong tới byte đầu tiên của response: thời gian **của server**.
  34ms.
- **Content Download** đo phần thân response: 12ms.

Server chậm thì TTFB lớn. Chờ chỗ thì Stalled lớn và TTFB nhỏ. Ở đây 29.397 so với 34 — chênh ba
bậc độ lớn, và một mình chỗ chênh ấy đã loại giả thuyết "API chậm".

**3. Đối chứng bằng một origin khác.** Trong lúc sáu chỗ đang bị giữ, gọi cùng một endpoint qua
origin khác (tên miền staging, hoặc cổng khác của chính server đó): đo được **2–3ms**, Stalled
0,1–0,2ms. Bước này phân định được thứ mà bước 2 chưa phân định hết: nếu request qua origin khác
cũng chậm thì nghẽn nằm ở đường truyền hoặc ở server, không phải ở pool của origin này.

**4. Đếm ở đầu kia.** Access log của nginx cho biết có đúng sáu kết nối đang mở và thời điểm
request chi tiết tới nơi. Nếu server nhận nó ngay lúc trình duyệt phát ra thì mọi suy luận trên
sai từ đầu.

**5. Nhìn hình dạng waterfall.** Các thanh xếp thành bậc thang, cứ một long-poll trả về thì đúng
một request khởi hành. Nghẽn băng thông thì không ra hình đó — mọi thanh cùng dài ra.

### Cách sửa

Gốc của vấn đề là số kết nối bị giữ, nên bản vá phải cắt đúng chỗ đó. Gộp sáu kênh vào một vòng:

```ts
// một vòng duy nhất cho cả sáu kênh
const r = await fetch(`/api/live?kenh=${DANH_SACH.join(',')}`);
const tin: Record<Kenh, Tin[]> = await r.json();
for (const kenh of DANH_SACH) boPhat.emit(kenh, tin[kenh] ?? []);
```

Sáu chỗ bị giữ còn một, năm chỗ còn lại trả về cho mọi request thường. Đây là bản vá duy nhất
không phụ thuộc hạ tầng.

Bật HTTP/2 ở tầng edge thì giới hạn biến mất hẳn — đo được 10 long-poll đồng thời trên một kết
nối, Stalled 0,2ms. Nhưng trần vừa gỡ cũng đang che cho server: bỏ nó thì trang phát bao nhiêu
request là ra tới nơi bấy nhiêu — điều kiện sinh ra `CDH-03-10`. Nếu chưa bật được ngay thì đặt trần số long-poll đồng thời ở **2**, để lại 4
chỗ, và cho các widget ít quan trọng dùng chung dữ liệu của vòng chung.

### Vì sao cách sửa hiển nhiên lại sai

**Nâng timeout của client.** Đề xuất đầu tiên khi nhìn thấy 29 giây, và nó không đụng vào bất kỳ
con số nào ở bảng Timing: timeout không cấp thêm chỗ trong pool, nó chỉ quyết định lúc nào thì
bỏ cuộc. Request vẫn Stalled đúng 29,4 giây. Nâng timeout **phía server** của long-poll từ 30 lên
60 giây còn làm Stalled xấu gấp đôi, vì chỗ bị giữ lâu gấp đôi.

**Thêm retry cho request chi tiết.** Nguy hiểm hơn vì nó *trông như* đang làm gì đó. Mỗi lần thử
lại sinh một request mới xếp vào cùng hàng đợi, và nếu lần thử trước chưa bị huỷ thì nay có hai
request cùng chờ một chỗ. Cách duy nhất retry giúp được là khi nó huỷ lần trước — mà huỷ rồi thì
lần thử mới lại về cuối hàng. Retry ở đây còn đặt thêm một bẫy khác nếu endpoint không idempotent,
xem `CDH-03-04`.

**Đổi long-poll sang polling 5 giây một lần.** Kết nối được nhả giữa hai nhịp nên triệu chứng nhẹ
đi và có vẻ đã khỏi. Nhưng sáu vòng polling vẫn có thể trùng nhịp và lấp đủ sáu chỗ ở đúng thời
điểm người dùng bấm; bạn đổi một sự cố chắc chắn thành một sự cố ngẫu nhiên, khó tái hiện hơn
nhiều. Chi phí dữ liệu cũng tăng.

### Đánh đổi

- Gộp sáu kênh thành một: một kênh lỗi thì cả sáu widget cùng mất dữ liệu, và phía server phải
  thêm tầng gom tin. Đổi lại năm chỗ trong pool được trả về.
- HTTP/2 xoá giới hạn 6 nhưng dựng lên một giới hạn khác ở chỗ khác — số stream đồng thời server
  công bố qua `SETTINGS_MAX_CONCURRENT_STREAMS` — và nó nằm ngoài tầm với của frontend, phải hỏi
  đội hạ tầng con số thật.
- Trần 2 long-poll đồng thời làm bốn widget còn lại chậm đi đúng bằng chu kỳ vòng chung.

### Câu đào sâu

- "Giới hạn 6 là của mỗi tab hay của cả phân vùng?" Chỗ hay gãy: nghĩ mỗi tab có ngân sách riêng
  nên bảo người dùng mở thêm tab. Ba tab cùng mở app, mỗi tab 10 request: server vẫn chỉ nhận 6.
  Câu trả lời đầy đủ phải nói cả vế thứ hai — cùng API ấy gọi từ một site khác thì có ngân sách
  riêng, vì pool khoá theo site ở khung ngoài cùng chứ không chỉ theo origin đích.
- "Vì sao tab mới mở ra trắng chứ không phải skeleton?" Chỗ hay gãy: coi HTML là thứ miễn phí.
  Request điều hướng cũng cần một kết nối như mọi request khác, và nó không tới server cho tới khi
  một chỗ được nhả — kể cả khi tab đó vừa được mở ra từ đầu. Phân biệt được hai triệu chứng này là
  phân biệt được "document chưa về" với "document về rồi, dữ liệu chưa về".
- "Vì sao request điều hướng bị chặn mà một `fetch` phát từ chính tab trắng ấy lại đi được?" Chỗ
  hay gãy: kết luận ngân sách là của mỗi tab. Request điều hướng khoá theo **site đích**, nên nó
  rơi vào đúng phân vùng của app và xếp hàng cùng sáu long-poll. Còn `fetch` gõ vào Console của
  một tab chưa tải xong trang thì phát ra từ document `about:blank` — một origin mờ, phân vùng
  riêng, ngân sách riêng. Tự đo lại bằng cách đó sẽ ra "không bị chặn" và kết luận ngược hẳn.

### Nối với

- `CDH-03-04` — mặt kia của cùng một sai lầm: ở đó retry tự động trên POST tạo bản ghi trùng, ở
  đây retry làm dài thêm hàng đợi kết nối.
- `CDH-02-03` — timer mồ côi cũng đẩy request lên mạng liên tục; cộng vào đây thì mỗi timer sống
  sót là một ứng viên chiếm chỗ trong sáu kết nối.
- `CDH-03-06` — cùng dấu hiệu "có dòng ở Network, không có dòng ở log server"; phân định bằng
  `Stalled`, service worker trả thì nó gần 0.
- `CDH-03-10` — bản vá của câu này là điều kiện của câu kia: gỡ trần 6 thì 40 request ra tới
  server cùng lúc và gateway trả 429.
- Câu 80 và Câu 100 trong giáo án.

## CDH-03-02: Rời trang giữa chừng, Sentry ghi 1.240 `AbortError` mỗi ngày và người dùng thấy toast "Tải thất bại" khi bấm Back

### Tình huống

Trang chi tiết hợp đồng gọi hai endpoint song song khi mount, và huỷ cả hai khi unmount:

```tsx
useEffect(() => {
  const ac = new AbortController();
  setDangTai(true);

  Promise.all([
    fetch(`/api/contracts/${id}`, { signal: ac.signal }).then((r) => r.json()),
    fetch(`/api/contracts/${id}/history`, { signal: ac.signal }).then((r) => r.json()),
  ])
    .then(([hd, ls]) => { setHopDong(hd); setLichSu(ls); })
    .catch((err) => {                       // nhánh này không phân biệt gì cả
      toast.error('Tải thất bại');
      capture(err);                         // đẩy sang Sentry
    })
    .finally(() => setDangTai(false));

  return () => ac.abort();
}, [id]);
```

Trong 24 giờ: **620** lượt người dùng bấm Back hoặc đổi hợp đồng trước khi dữ liệu về, mỗi lượt
sinh **2** sự kiện vì có hai request cùng signal — **1.240** sự kiện `AbortError`, chiếm 38% tổng
3.260 lỗi của ngày hôm đó. Người dùng thì thấy toast đỏ "Tải thất bại" nháy lên ở trang vừa quay
về, dù chẳng có gì hỏng.

### Câu hỏi

Cleanup gọi `abort()` là đúng theo sách. Vậy tại sao vẫn có lỗi để mà báo, và vì sao cách sửa
được đề xuất nhiều nhất — kiểm `err.message` xem có chữ "abort" không — hỏng ngay trong cùng một
bản Chrome, chưa cần đổi sang trình duyệt khác?

### Thực sự đang xảy ra gì

`abort()` không xoá promise, nó **reject** promise. Một request bị huỷ và một request thất bại
đều đi vào đúng nhánh `catch` đó, và nhánh này chỉ biết có một loại sự kiện.

Điều rẽ nhánh phải dựa vào là **hình dạng của lỗi**, mà hình dạng ấy nhiều hơn người ta tưởng.
Đo trên cùng một trang, cùng một hàm bắt lỗi:

| Cách kết thúc | `err.name` | `err.message` |
|---|---|---|
| `ac.abort()` không tham số | `AbortError` | `signal is aborted without reason` |
| `ac.abort()` lúc đang đọc `r.json()` | `AbortError` | `The user aborted a request.` |
| `AbortSignal.timeout(2000)` hết giờ | `TimeoutError` | `signal timed out` |
| `ac.abort(new Error('rời trang'))` | `Error` | `rời trang` |
| server không hồi đáp, mạng rớt | `TypeError` | `Failed to fetch` |

Ba chỗ để ý. Một, cùng một `AbortError` trong cùng một trình duyệt đã có **hai** thông điệp khác
nhau, tuỳ huỷ trước hay trong lúc đọc body — thông điệp của `DOMException` không được đặc tả nào
cố định cả, nó là chi tiết cài đặt. Hai, `AbortSignal.timeout()` cho ra `TimeoutError` chứ không
phải `AbortError`: hai thứ khác nhau và **phải** xử lý khác nhau, vì hết giờ là lỗi thật cần báo
còn huỷ là việc ta cố ý làm. Ba, truyền lý do tự đặt vào `abort(reason)` thì promise reject bằng
đúng object đó: `name` thành `Error`, và mọi phép kiểm theo `name` sụp.

Thứ không phụ thuộc vào ai huỷ và huỷ bằng gì là trạng thái của **chính cái controller của mình**:
`ac.signal.aborted` là `true` ngay sau khi `ac.abort()` chạy, kể cả khi lý do là một `Error` tự
đặt. Chỗ này có một cái bẫy đi kèm, đo được: gộp signal huỷ với signal hết giờ bằng
`AbortSignal.any([ac.signal, AbortSignal.timeout(8000)])` rồi kiểm trên **signal gộp** thì khi hết
giờ, `signalGop.aborted` là `true` còn `ac.signal.aborted` vẫn là `false`. Kiểm nhầm cái gộp là
nuốt luôn trường hợp hết giờ.

### Cách chứng minh

**1. Đọc `name` chứ đừng đọc `message`, và in cả hai ra để thấy vì sao.** Dán vào Console ở đúng
trang đang lỗi:

```js
const ac = new AbortController();
const p = fetch(location.href, { signal: ac.signal }).catch((e) => e);
ac.abort();
const e = await p;
console.log(e.name, '|', e.message, '|', e instanceof DOMException);
```

Chạy hai lần — một lần huỷ ngay như trên, một lần huỷ sau khi `await fetch` đã trả về và đang
`await r.json()` — hai thông điệp khác nhau, cùng một `name`. Đây là bước phân định: nó cho thấy
`message` không phải thứ ổn định để rẽ nhánh, còn `name` thì có.

**2. Tách hai giả thuyết bằng chính Sentry.** Nhóm sự kiện theo `err.name` thay vì theo thông
điệp. `AbortError` thành một nhóm, `TypeError: Failed to fetch` thành nhóm khác. Nếu sau khi bỏ
nhóm `AbortError` mà nhóm `TypeError` **vẫn** lớn thì bạn có lỗi mạng thật đang bị trộn lẫn — và
lúc đó bản vá "im lặng bỏ qua khi huỷ" là đúng, còn bản vá "bọc `try/catch` rỗng" sẽ giấu mất
chính nhóm đó.

**3. Đối chiếu với Network.** Request bị huỷ hiện ở cột Status là `(canceled)`; request thất bại
thật hiện `(failed)` và thường kèm một dòng trong Console. Đếm hai loại đó trong một phiên rồi so
với số sự kiện Sentry cùng khoảng: nếu số `(canceled)` khớp với số `AbortError` thì không còn chỗ
cho giả thuyết nào khác.

**4. Kiểm bằng thao tác, không bằng suy luận.** Mở trang rồi bấm Back trong vòng 300ms, lặp 10
lần: phải ra đúng 20 sự kiện — hai request mỗi lượt. Con số **20** mới là thứ kết luận được; ra
10 nghĩa là một trong hai request không dùng chung signal, ra 40 nghĩa là effect đang chạy hai
lần.

### Cách sửa

Rẽ nhánh theo trạng thái của signal, và chỉ nuốt đúng trường hợp mình gây ra:

```tsx
useEffect(() => {
  const ac = new AbortController();
  // gộp hai nguồn dừng, nhưng vẫn giữ `ac` riêng để phân biệt được ai dừng
  const sg = AbortSignal.any([ac.signal, AbortSignal.timeout(8000)]);
  setDangTai(true);

  Promise.all([layHopDong(id, sg), layLichSu(id, sg)])
    .then(([hd, ls]) => {
      if (ac.signal.aborted) return;        // không set state sau khi đã huỷ
      setHopDong(hd); setLichSu(ls);
    })
    .catch((err) => {
      if (ac.signal.aborted) return;        // TA huỷ (không phải hết giờ): im lặng
      if (err.name === 'TimeoutError') { toast.error('Máy chủ phản hồi chậm, thử lại?'); }
      else { toast.error('Tải thất bại'); }
      capture(err);
    })
    .finally(() => { if (!ac.signal.aborted) setDangTai(false); });

  return () => ac.abort();
}, [id]);
```

`ac.signal.aborted` đúng kể cả khi ai đó sau này đổi sang `abort(new Error(...))`, còn phép kiểm
theo `name` thì không. Giữ thêm nhánh `TimeoutError` riêng vì đó là lỗi **thật** mà người dùng
cần biết, và nó không phải `AbortError`.

### Vì sao cách sửa hiển nhiên lại sai

**Bọc `try/catch` rỗng quanh cả khối.** Sentry sạch ngay trong một ngày, nên bản vá này hay được
merge nhanh. Nó nuốt luôn `TypeError: Failed to fetch` — đúng loại lỗi cho biết endpoint đang
chết. Triệu chứng mới là skeleton quay mãi không ai hiểu vì sao, và không còn dấu vết nào trong
Sentry để lần.

**Kiểm `err.message.includes('abort')`.** Trông chắc chắn hơn kiểm `name` vì "thông điệp nói rõ
mà". Bảng đo ở trên đã đủ để bác: cùng một `name` trong cùng một Chrome cho hai thông điệp khác
nhau, `signal is aborted without reason` và `The user aborted a request.` Phép kiểm tình cờ khớp
cả hai nên nó *có vẻ* chạy được — khớp nhờ một chi tiết cài đặt không ai cam kết giữ nguyên. Nó
trượt hẳn ở hai dòng còn lại của bảng: `signal timed out` và một lý do tự đặt như `rời trang` đều
không chứa chữ `abort`, nên hết giờ và huỷ có lý do sẽ bị đối xử như lỗi mạng thật. `name` thì
đặc tả cố định.

**Bỏ hẳn `abort()` trong cleanup.** Sentry cũng sạch, vì không còn ai huỷ. Đổi lại request cũ vẫn
chạy tới cùng và `setState` của nó vẫn chạy trên component đã unmount: hợp đồng vừa mở bị ghi đè
bằng dữ liệu của hợp đồng vừa rời, và mỗi kết nối bị giữ thêm vài giây — xem `CDH-03-01` để biết
sáu kết nối giữ lâu thì hỏng thành ra thế nào.

### Đánh đổi

- Nuốt mọi lỗi khi `signal.aborted`: nếu chính mã của bạn huỷ nhầm — ví dụ deps của effect đổi
  liên tục — thì hỏng đó hoàn toàn im lặng. Nên đếm số lần huỷ vào một metric thay vì bỏ hẳn.
- Một `AbortController` cho cả hai request là đơn giản nhất nhưng đồng nghĩa không huỷ riêng lẻ
  được; muốn giữ phần lịch sử khi chỉ phần chi tiết lỗi thì phải tách hai controller và tách luôn
  hai nhánh `catch`.

### Câu đào sâu

- "Đổi sang `AbortSignal.timeout(2000)` cho gọn thì nhánh `catch` cần sửa gì?" Chỗ hay gãy: nghĩ
  mọi thứ huỷ đều cho ra `AbortError`. Đo được `TimeoutError` / `signal timed out`, nên phép kiểm
  `name === 'AbortError'` không khớp và hết giờ vẫn ra toast — lần này là đúng ý. Cái sai nằm ở
  bản viết gọn hơn: gộp cả hai signal rồi kiểm `signalGop.aborted`, vì khi hết giờ nó cũng bật và
  lỗi thật bị nuốt. Phải kiểm trên controller của mình, không kiểm trên signal gộp.
- "Huỷ ở client thì server có dừng xử lý không?" Chỗ hay gãy: coi `abort()` là lệnh huỷ giao dịch.
  Nó chỉ đóng phía client; request đã tới server thì server chạy tới cùng và vẫn ghi dữ liệu —
  đo được ở `CDH-03-04`, nơi đúng cơ chế này tạo ra bản ghi trùng.

### Nối với

- `CDH-03-04` — cùng một sự thật nhìn từ hai phía: huỷ ở client không huỷ việc ở server.
- `CDH-03-03` — cũng là một nhánh `catch` chung cho nhiều request, nhưng ở đó cái bị đánh đồng là
  kết quả thành công của bảy request khác.
- `CDH-01-03` — race condition khi response cũ về sau response mới; `abort()` là nửa còn lại của
  bản vá đó.
- `CDH-03-09` — mặt đối xứng: ở đây huỷ đúng mà báo lỗi sai, ở đó không ai gọi `abort()` nên
  `AbortError` không bao giờ được phát ra và request chất đống.
- `CDH-03-07` — cũng là request không đi tới đích, nhưng ở đó nó chưa bao giờ rời khỏi máy và
  không sinh lỗi nào để bắt.
- Câu 11 và Câu 12 trong giáo án.

## CDH-03-03: Một thẻ lỗi làm trống cả tám ô, dù bảy endpoint kia đã trả 200 từ 140ms trước đó

### Tình huống

Dashboard doanh thu có tám thẻ, mỗi thẻ một kênh bán và một endpoint riêng:

```tsx
const KENH = ['web', 'app', 'dai-ly', 'ctv', 'sieu-thi', 'tmdt', 'b2b', 'xuat-khau'] as const;

function useDashboard() {
  const [so, setSo] = useState<number[] | null>(null);
  const [loi, setLoi] = useState<string | null>(null);

  useEffect(() => {
    Promise.all(KENH.map((k) => fetch(`/api/revenue/${k}`).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<{ tong: number }>;
    })))
      .then((ds) => setSo(ds.map((d) => d.tong)))
      .catch((e) => setLoi(e.message));       // một lỗi là mất cả tám
  }, []);

  return { so, loi };
}
```

Endpoint `dai-ly` hết quota của bên thứ ba nên trả 500 sau **43ms**. Bảy endpoint kia trả 200
trong khoảng **180ms**. Kết quả trên màn hình: tám ô trống cùng một dòng chữ đỏ "HTTP 500".

Network panel: tám dòng, bảy dòng Status 200 có đủ thân response, một dòng 500. Không dòng nào ở
trạng thái `(canceled)`. Giá trị đúng của bảy thẻ kia là 1.200, 900, 540, 480, 320, 200 và 750
triệu, tức **4.390** trong tổng **5.000** của cả ngày — 610 triệu còn lại chính là kênh đại lý.

### Câu hỏi

Bảy response đã về đủ và Network chứng minh điều đó. Vậy dữ liệu ấy đi đâu, vì sao màn hình trắng
từ mốc 43ms trong khi request chậm nhất mãi 180ms mới xong, và vì sao đổi sang `allSettled` rồi
render hết lại tạo ra một lỗi khó thấy hơn lỗi cũ?

### Thực sự đang xảy ra gì

`Promise.all` reject ở **lần reject đầu tiên**, không chờ ai. Đo lại đúng kịch bản trên: promise
tổng reject ở mốc 43ms, và tại đúng thời điểm đó mới có **1** trong 8 promise con settle — chính
cái vừa reject.

Bảy promise kia không bị huỷ, không bị dừng, không bị ảnh hưởng gì. Chúng chạy tiếp và settle
bình thường sau đó — đo bằng `Promise.allSettled` trên **cùng mảng promise ấy** sau khi mọi thứ
xong: 7 `fulfilled`, 1 `rejected`. Request vẫn đi, băng thông vẫn tốn, server vẫn xử lý. Thứ duy
nhất xảy ra là **không ai đọc kết quả**: `.then` của `Promise.all` không bao giờ chạy vì promise
tổng đã ở trạng thái rejected, và giá trị của bảy promise con nằm trong chính chúng cho tới khi
bị thu gom.

Vậy nên đây không phải lỗi mạng, không phải lỗi backend, và cũng không phải "dashboard chậm". Đó
là một quyết định thiết kế nằm trong đúng một dòng: gom tám nguồn độc lập vào một điểm thất bại
chung.

Phần thứ hai của chế độ hỏng nằm ở **kiểu dữ liệu**. `so` có kiểu `number[] | null`, chỉ mã hoá
được hai trạng thái: "chưa có gì" và "có đủ tám số". Không có chỗ nào trong kiểu đó để nói "thẻ
thứ ba lỗi, bảy thẻ kia có số". Đổi sang `allSettled` mà không đổi kiểu thì chỗ thiếu ấy phải
được lấp bằng một giá trị nào đó — và giá trị gần tay nhất là `0`.

### Cách chứng minh

**1. Đọc Network trước khi đọc mã.** Tám dòng, bảy dòng 200 kèm thân response đúng, và **không**
dòng nào `(canceled)`. Đây là bước phân định giữa hai giả thuyết nghe giống nhau: "Promise.all
huỷ các request còn lại" và "Promise.all bỏ qua kết quả các request còn lại". Nếu nó huỷ thật thì
bảy dòng kia phải là `(canceled)` và không có thân response. Chúng có thân response, nên giả
thuyết huỷ bị loại.

**2. So hai mốc thời gian.** Lấy thời điểm ô trống xuất hiện (React DevTools Profiler, hoặc một
`console.timeStamp` trong nhánh `catch`) và thời điểm response cuối cùng về trong Network. Ở đây
là 43ms so với 180ms: **UI trống trước khi dữ liệu về 137ms**. Nếu hai mốc gần bằng nhau thì
chẩn đoán khác hẳn — lúc đó mới là lỗi xảy ra sau khi mọi thứ đã về.

**3. Đếm trạng thái bằng `allSettled` trên cùng mảng promise.** Đừng gọi lại API để kiểm, vì gọi
lại có thể trúng lúc quota đã hồi:

```js
const ps = KENH.map(k => fetch(`/api/revenue/${k}`).then(r => r.ok ? r.json() : Promise.reject(r.status)));
Promise.all(ps).catch(() => console.log('tổng reject'));
Promise.allSettled(ps).then(ds => console.table(ds.map((d, i) => ({ kenh: KENH[i], trangThai: d.status }))));
```

Ra 7 `fulfilled` / 1 `rejected` thì kết luận được: dữ liệu có thật, chỉ không ai nhận. Ra 8
`rejected` thì vấn đề nằm ở chỗ khác — ví dụ token hết hạn làm mọi endpoint cùng hỏng, và bản vá
`allSettled` sẽ chẳng cứu được gì.

**4. Kiểm lại tổng.** Cộng bảy số về được: 4.390. So với tổng báo cáo cuối ngày 5.000, chênh đúng
610 — bằng kênh đại lý. Bước này là thứ bắt được lỗi ở bản vá sai bên dưới, khi ô lỗi hiện `0`
và tổng vẫn ra 4.390 nhưng nhãn lại ghi "tám kênh".

### Cách sửa

Đổi kiểu trước, đổi hàm sau. Mỗi thẻ mang đúng ba trạng thái và không trạng thái nào phải mượn
cách biểu diễn của trạng thái kia:

```ts
type OThe =
  | { trangThai: 'dang-tai' }
  | { trangThai: 'co-du-lieu'; tong: number }
  | { trangThai: 'loi'; thongDiep: string };

const ds: PromiseSettledResult<{ tong: number }>[] = await Promise.allSettled(KENH.map(layDoanhThu));
setThe(ds.map((d): OThe => d.status === 'fulfilled'
  ? { trangThai: 'co-du-lieu', tong: d.value.tong }
  : { trangThai: 'loi', thongDiep: String(d.reason) }));
```

Thẻ lỗi hiện dấu gạch và một nút "Thử lại" cho riêng nó. Ô tổng vẫn cộng phần có được, nhưng chỉ
được hiện một mình con số khi **đủ tám thẻ** ở trạng thái `co-du-lieu`; thiếu thẻ nào thì nó phải
mang nhãn đi kèm — "4.390 / thiếu 1 kênh" — chứ không hiện một con số trông như đã đủ.

### Vì sao cách sửa hiển nhiên lại sai

**`allSettled` rồi `?? 0`.** Bản vá viết trong năm phút, và là bản vá hay được merge nhất:

```ts
const so = ds.map((d: PromiseSettledResult<{ tong: number }>) =>
  d.status === 'fulfilled' ? d.value.tong : 0);                      // sai
setSo(so);
```

Màn hình đẹp hẳn: bảy thẻ có số, thẻ đại lý hiện `0 ₫`. Không ai báo bug nữa vì trông như dữ liệu
thật — kênh đại lý bán kém hôm nay, chuyện bình thường. Ô tổng cộng ra 4.390 và vẫn ghi nhãn "tổng
tám kênh", lệch 610 triệu mà không có dấu hiệu nào. Bản vá cũ làm cả dashboard trắng, tức là ồn
ào và được sửa trong ngày; bản vá này làm sai lặng lẽ và sống được hàng tháng.

**`allSettled` rồi lọc bỏ phần tử lỗi.** Nhẹ hơn một chút nhưng cùng loại: mảng còn bảy phần tử,
vòng lặp render ra bảy thẻ, bố cục lưới tự dồn lên nên không ai thấy thiếu. Ô tổng lại đúng bằng
tổng của bảy thẻ có mặt, nên phép kiểm "tổng bằng tổng các thẻ" vẫn xanh trong khi số liệu sai.

**Bọc mỗi thẻ trong một Error Boundary.** Đúng hướng ở chỗ cô lập, nhưng Error Boundary không bắt
lỗi trong promise — nó chỉ bắt lỗi ném ra trong lúc render. Một promise reject không được xử lý
đi thẳng ra `unhandledrejection`, Boundary không thấy gì, và bạn vừa thêm một tầng không làm gì.

### Đánh đổi

- `allSettled` không bao giờ reject, nên mọi phép kiểm "có lỗi không" chuyển hết vào phần đọc
  từng phần tử; quên một chỗ là lỗi biến mất im lặng — đúng cái giá của việc không còn fail fast.
- Ba trạng thái mỗi thẻ làm mã render dài ra và mọi component con phải xử lý đủ ba nhánh. Đổi lại
  trình biên dịch bắt giúp chỗ nào quên, điều mà `number | null` không làm được.
- Giữ `Promise.all` vẫn đúng khi các nguồn **thật sự** phụ thuộc nhau, ví dụ phải có cả hồ sơ lẫn
  quyền mới được render gì đó. Quy tắc phân biệt: thiếu một phần thì phần còn lại có ý nghĩa
  không. Có thì `allSettled`, không thì `all`.

### Câu đào sâu

- "Muốn bảy request kia dừng thật khi một cái lỗi thì làm sao?" Chỗ hay gãy: tưởng `Promise.all`
  đã làm việc đó rồi. Phải tự huỷ bằng một `AbortController` chung và gọi `abort()` trong nhánh
  `catch`; lúc đó Network mới hiện `(canceled)`. Và đã huỷ thì phải xử lý đúng nhánh `AbortError`,
  xem `CDH-03-02`.
- "`Promise.any` và `Promise.race` khác gì ở đây?" Chỗ hay gãy: chọn theo tên nghe hợp lý. `race`
  settle theo cái **xong trước**, kể cả nó reject — endpoint lỗi trả 500 ở 43ms sẽ thắng và bạn
  lại mất tất cả. `any` bỏ qua reject và chỉ cần một cái thành công — hợp với "gọi ba CDN lấy
  cái nào về trước", không hợp với tám thẻ cần đủ tám.

### Nối với

- `CDH-03-02` — cùng một nhánh `catch` gom nhiều thứ khác loại vào một chỗ xử lý.
- `CDH-03-01` — ở đó tám request còn phải xếp hàng chờ kết nối; cộng hai chế độ hỏng thì dashboard
  vừa chậm vừa trắng.
- `CDH-03-10` — cùng chuyện `Promise.all` vứt kết quả đã về, nhưng ở đó nguyên nhân sinh ra lỗi
  đầu tiên là chính việc phát quá nhiều request cùng lúc.
- `CDH-03-09` — cùng gốc "một chính sách chung áp cho mọi chỗ gọi"; ở đó là một `AbortSignal` dùng
  chung, ở đây là một nhánh `catch` dùng chung.
- Câu 10 và Câu 91 trong giáo án.

## CDH-03-04: Bấm Lưu một lần, bảng có hai phiếu cách nhau đúng 2,0 giây, và 60 trong 100 phiếu trùng mỗi ngày đến từ mạng nhanh

### Tình huống

Form tạo phiếu nhập kho. Tầng gọi API dùng chung một interceptor thêm từ năm ngoái:

```ts
// http.ts — retry cho "lỗi tạm thời"
export async function goi<T>(duongDan: string, tuyChon: RequestInit = {}): Promise<T> {
  for (let lan = 0; lan < 2; lan++) {                 // thử tối đa 2 lần
    try {
      const r = await fetch(duongDan, { ...tuyChon, signal: AbortSignal.timeout(2000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    } catch (e) {
      if (lan === 1) throw e;                         // hết lượt thì ném ra
    }
  }
  throw new Error('không tới đây');
}

// form gọi như mọi chỗ khác
await goi('/api/receipts', { method: 'POST', body: JSON.stringify(phieu) });
```

Một ngày có **4.000** lượt bấm Lưu: **1.000** từ kho ngoại thành, nơi mỗi lượt đi–về tốn thêm
**300ms** đường truyền, và **3.000** từ văn phòng, nơi đường truyền chỉ tốn **40ms**.

Histogram thời gian xử lý của `POST /api/receipts` trong APM, trung vị **1.100ms**:

| Thời gian xử lý vượt | Tỉ lệ số lượt |
|---|---|
| 1.700ms | 4,0% |
| 1.960ms | 2,0% |
| 2.600ms | 1,0% (đây là p99) |
| 3.700ms | 0,1% |

Lượt điển hình ở kho vẫn an toàn: 1.100 + 300 = 1.400ms, dưới ngưỡng 2.000ms. Nhưng đếm phiếu
trùng trong bảng thì ra **100 phiếu mỗi ngày**, và chúng cách nhau đúng **2,0 giây** — bằng
timeout của client.

Kho báo bug trước và báo dai nhất, nên cả đội gọi đây là "lỗi mạng kho". Người bấm thấy thông báo
đỏ "Lưu thất bại" nên bấm lại; lúc đó bảng có ba phiếu.

### Câu hỏi

Người dùng bấm một lần, client báo thất bại, mà server ghi hai phiếu. Ai đã gửi request thứ hai,
vì sao phiếu vẫn được tạo dù client đã ngắt kết nối, và vì sao 100 phiếu trùng ấy lại chia ra 40
ở kho với 60 ở văn phòng — tức chỗ đường truyền nhanh hơn hẳn lại đóng góp nhiều hơn?

### Thực sự đang xảy ra gì

`AbortSignal.timeout(2000)` hết giờ chỉ **đóng phía client**. Request đã rời máy và đã tới server;
server không biết ai còn nghe, nó chạy tới cùng rồi ghi dữ liệu.

Dựng lại bằng một server cố tình xử lý 3.000ms trong khi client vẫn đặt timeout 2.000ms và
interceptor vẫn thử lại đúng một lần:

| Mốc | Số đo |
|---|---|
| Hai lần gọi đều ném lỗi ở | 2.002ms, `err.name` là `TimeoutError` |
| Server ghi phiếu #1 lúc | 3.003ms sau khi bấm, cờ "client đã ngắt" bật |
| Server ghi phiếu #2 lúc | 5.007ms sau khi bấm, cờ "client đã ngắt" bật |
| Số POST server nhận / số phiếu tạo ra | 2 / 2 |

Cờ "client đã ngắt" bật ở **cả hai** phiếu: server biết không còn ai nghe mà vẫn commit, vì mã xử
lý không kiểm chuyện đó — và phần lớn mã server cũng vậy. Client tin mình thất bại trong khi dữ
liệu đã thành công hai lần.

Interceptor là chỗ sai còn lại: nó áp cho **mọi** phương thức. Thử lại một `GET` cho cùng kết quả;
thử lại một `POST` là tạo thêm một phiếu, vì `POST` không idempotent theo định nghĩa. Retry không
sai — sai ở chỗ nó không phân biệt được request nào lặp lại được.

Timeout 2.000ms cũng sai từ lúc chọn: nó **nhỏ hơn** p99 xử lý 2.600ms, nên kể cả đường truyền
bằng 0 vẫn có hơn 1% số lượt bị cắt ngang.

Cộng đường truyền vào thì mỗi nơi có một ngưỡng riêng cho **thời gian xử lý**, và đó là chỗ con số
100 tách ra:

| Nơi | Ngưỡng xử lý bị cắt | Tỉ lệ trên histogram | Số lượt/ngày | Phiếu trùng/ngày |
|---|---|---|---|---|
| Kho | 2.000 − 300 = 1.700ms | 4,0% | 1.000 | 40 |
| Văn phòng | 2.000 − 40 = 1.960ms | 2,0% | 3.000 | 60 |

Tỉ lệ ở kho gấp đôi nên kho là nơi cảm nhận được, nhưng văn phòng có gấp ba lần số lượt bấm nên
nó đóng góp **60** trong 100 phiếu. Cái tên "lỗi mạng kho" đúng về chỗ ồn nhất và sai về chỗ nặng
nhất: bản vá nào đi theo cái tên ấy cũng bỏ sót 60 trong 100 phiếu, tức ba phần năm thiệt hại.

### Cách chứng minh

**1. Đọc Network, rồi đọc log server — đừng dừng ở cái đầu tiên.** Network hiện hai dòng
`POST /api/receipts`, cả hai `(failed)` hoặc `(canceled)`, không dòng nào 201; dừng ở đây thì kết
luận là "lưu hỏng hoàn toàn", và kết luận đó sai. Access log của server có hai dòng POST cách nhau
2,0 giây, cả hai trả 201. Đây là chế độ hỏng mà **DevTools không phân định được**. Muốn tái hiện
thì cho endpoint thử nghiệm ngủ 3 giây rồi đếm phiếu: ra **2** là đúng, ra 1 nghĩa là timeout chưa
bị chạm.

**2. Gắn một mã cho mỗi lượt bấm để tách retry khỏi double-click.** Sinh mã lúc người dùng bấm,
không phải lúc gửi:

```ts
const maLuot = crypto.randomUUID();                 // sinh trong onSubmit
await goi('/api/receipts', { method: 'POST', headers: { 'X-Luot': maLuot },
  body: JSON.stringify(phieu) });
```

Hai dòng log cùng `X-Luot` là **một** lượt bấm bị retry; hai dòng khác `X-Luot` là người dùng bấm
hai lần. Hai chẩn đoán, hai chỗ sửa — một ở interceptor, một ở nút — nên bước này phải làm trước
khi sửa bất cứ thứ gì.

**3. Đọc histogram, đừng đọc một phân vị.** p99 = 2.600ms chỉ nói 1% số lượt vượt 2.600ms. Ngưỡng
cắt ở đây là 1.700ms và 1.960ms, **nhỏ hơn** p99, nên p99 chỉ cho cận dưới: từ nó suy ra "1% bị
cắt" là suy sai chiều. Đọc thẳng hai ngưỡng ấy trên histogram ra 4,0% và 2,0%, nhân với số lượt
của từng nơi mới ra 40 và 60. Dừng ở p99 và dùng 1% cho cả hai nơi thì ra 10 + 30 = 40 phiếu thay
vì 100 — nhỏ đi 2,5 lần, riêng phần kho nhỏ đi 4 lần — và bản vá bị xếp sai mức ưu tiên vì một
phép chia trên sai phân vị.

### Cách sửa

Ba chỗ, theo thứ tự quan trọng. Một, khoá idempotency — thứ duy nhất chịu được cả retry,
double-click lẫn người dùng bấm lại sau khi thấy báo lỗi:

```ts
const khoa = crypto.randomUUID();                          // sinh MỘT lần cho MỘT ý định
await goi('/api/receipts', { method: 'POST', headers: { 'Idempotency-Key': khoa },
  body: JSON.stringify(phieu) });
```

Server lưu khoá kèm kết quả trong một khoảng TTL; gặp lại khoá cũ thì trả kết quả cũ thay vì tạo
phiếu mới. Khoá sinh ở chỗ **ý định phát sinh** — trong `onSubmit`, không phải trong interceptor.

Hai, cho retry một phạm vi, và phạm vi ấy là **có khoá hay không**:

```ts
const lapLaiDuoc = (tuyChon: RequestInit) =>
  ['GET', 'HEAD', 'OPTIONS'].includes((tuyChon.method ?? 'GET').toUpperCase())
  || new Headers(tuyChon.headers).has('Idempotency-Key');   // chuẩn hoá: nhận cả object literal

lapLaiDuoc({ method: 'POST', headers: { 'Idempotency-Key': khoa } });   // true
```

Chưa có khoá thì `POST` không được retry, **bất kể lỗi thuộc loại nào** — không loại lỗi nào ở
phía client chứng minh được request chưa tới server: `TimeoutError` chỉ nói client thôi chờ, còn
`TypeError: Failed to fetch` vẫn xuất hiện khi response bị chặn sau lúc server đã xử lý xong. Có
khoá rồi thì ngược lại: retry `TimeoutError` an toàn, và đó đúng là việc khoá sinh ra để làm.

Ba, đặt timeout theo histogram: 4.000ms đẩy ngưỡng cắt ở kho lên 3.700ms (0,1%, tức 1 phiếu) và ở
văn phòng lên 3.960ms, tổng còn dưới 5 phiếu trùng mỗi ngày thay vì 100. Vẫn không phải 0, và đó
là lý do timeout không thể là bản vá chính.

### Vì sao cách sửa hiển nhiên lại sai

**Nâng timeout lên 10 giây.** Đếm phiếu trùng tuần sau ra 0, nên bản vá này luôn thắng ở buổi
họp. Nó không đụng tới nguyên nhân: retry vẫn áp cho POST không khoá, chỉ là ngưỡng kích hoạt bị
đẩy ra xa phần đuôi hiện tại. Đến đợt kiểm kê cuối quý, bảng nặng lên và cả histogram dịch phải;
ngưỡng 10 giây lại rơi vào phần đuôi và chế độ hỏng quay lại y nguyên — lần này người dùng nhìn
spinner 10 giây trước mỗi lần thất bại, và mỗi kết nối bị giữ lâu gấp năm, xem `CDH-03-01`.

**Disable nút Lưu sau cú bấm đầu tiên.** Chặn được người, không chặn được máy: retry nằm **dưới**
nút, trong interceptor, và không cần ai bấm gì — bằng chứng là dòng log thứ hai mang cùng
`X-Luot`. Nút disable vẫn nên có, nhưng nó cắt một nguồn trùng khác.

**Server tự chặn trùng bằng "cùng nội dung trong 5 giây".** Rẻ, và không cần client đổi gì. Nó
hỏng ở hai đầu: kho nhập hai phiếu giống hệt nhau cho hai lô cùng loại là chuyện có thật và sẽ bị
nuốt mất một phiếu; còn retry xảy ra sau 5 giây — hoàn toàn có thể khi timeout là 10 giây — thì
lọt qua.

### Đánh đổi

- Idempotency key buộc server có chỗ lưu khoá và một chính sách TTL: TTL ngắn thì retry muộn không
  gặp lại khoá cũ nên vẫn tạo phiếu mới, TTL dài thì giữ lại cả kết quả đã cũ.
- Nhánh **chưa có khoá** phải trả giá: một `POST` trượt vì server chậm một nhịp sẽ không tự phục
  hồi, người dùng nhìn thấy lỗi và phải bấm lại. Đó là giá của việc chưa có khoá chứ không phải
  giá của việc cấm retry — có khoá rồi thì giữ được cả hai, và đó là lý do khoá đứng trước trong
  thứ tự sửa.
- Timeout 4.000ms nghĩa là người dùng ở mạng kém nhìn spinner lâu gấp đôi trước khi biết mình
  thất bại. Bù bằng phản hồi lạc quan trên UI, không bù bằng cách hạ timeout.

### Câu đào sâu

- "Nếu interceptor sinh `Idempotency-Key` mới cho mỗi lần thử thì sao?" Chỗ hay gãy: nghĩ cứ có
  header đó là an toàn. Mỗi lần thử một khoá khác thì server coi là hai ý định khác nhau và tạo
  hai phiếu — đúng y như không có khoá. Khoá gắn với ý định của người dùng, nên nó sinh ở
  `onSubmit` và đi theo mọi lần retry của cùng lượt bấm.
- "Client đã huỷ thì server nên bỏ dở việc chứ?" Chỗ hay gãy: định sửa ở phía server bằng cách
  kiểm kết nối rồi rollback. Kiểm được kết nối đã đóng thì đúng, nhưng thời điểm đóng không quyết
  định được việc đã ghi hay chưa — ở bảng trên, cờ "client đã ngắt" bật mà giao dịch vẫn commit vì
  nó đã ở giữa chừng. Bỏ dở nửa vời còn nguy hiểm hơn ghi đủ.

### Nối với

- `CDH-03-02` — cùng một sự thật: huỷ ở client chỉ đóng phía client. Ở đó nó tạo ra lỗi giả,
  ở đây nó tạo ra dữ liệu trùng.
- `CDH-03-01` — retry tự động cũng làm đầy hàng đợi sáu kết nối.
- `CDH-03-03` — cùng gốc: một chính sách chung áp cho nhiều request khác bản chất.
- `CDH-03-11` — hai mặt của "hai lần ghi": ở đây một người bấm hai lần ra hai bản ghi, ở đó hai
  phiên song song làm một bản ghi mất nội dung.
- Câu 114 và Câu 78 trong giáo án.

## CDH-03-05: Hai `useQuery` khác tham số, panel bên phải hiện hồ sơ đầy đủ của người khác và Network chỉ có một request

### Tình huống

Trang Hồ sơ nhân sự có hai chỗ cùng cần dữ liệu người dùng, qua cùng một hook tự viết:

```ts
// useApi.ts
const bo = new Map<string, Promise<unknown>>();
const khoaCua = (phan: (string | number)[]) => phan.join('-');   // nối chuỗi

export function useApi<T>(phan: (string | number)[], lay: () => Promise<T>) {
  const k = khoaCua(phan);
  if (!bo.has(k)) bo.set(k, lay());
  return useSuspense(bo.get(k) as Promise<T>);
}
```

```tsx
// thẻ bên trái: hồ sơ đầy đủ, 14 trường, gồm lương và số điện thoại
const hoSo = useApi(['user', id, vaiTro], () => layHoSo(id, vaiTro));      // id = 7, vaiTro = 'admin'

// panel Nhật ký thao tác bên phải: backend trả actor dạng "7-admin"
const nguoiLam = useApi(['user', muc.actor], () => layRutGon(muc.actor));  // muc.actor = '7-admin'
```

`layRutGon` gọi `/api/users/7-admin` và trả bản rút gọn đúng **3 trường**: tên, ảnh, phòng ban.
Trên màn hình, panel Nhật ký hiện đủ **14 trường** — cả lương — còn nếu đổi thứ tự mount hai
component thì ngược lại: thẻ hồ sơ chỉ còn 3 trường và 11 ô trống.

Network panel có đúng **một** dòng cho cả hai chỗ. `bo.size` bằng **1**, không phải 2.

### Câu hỏi

Hai lời gọi có tham số khác nhau, hai endpoint khác nhau, hai hình dạng dữ liệu khác nhau. Vì sao
chỉ có một request, vì sao kết quả phụ thuộc vào thứ tự mount, và vì sao thêm một dấu phân cách
hiếm gặp vào hàm khoá không sửa được lỗi này?

### Thực sự đang xảy ra gì

`join('-')` không đơn ánh. Nhiều mảng khác nhau cho ra cùng một chuỗi, và đo trực tiếp thì thấy
ngay:

```js
['user', 7, 'admin'].join('-')   // 'user-7-admin'
['user', '7-admin'].join('-')    // 'user-7-admin'   ← bằng nhau
```

Nối chuỗi làm mất hai thứ cùng lúc. Mất **ranh giới phần tử**: dấu `-` trong dữ liệu không phân
biệt được với dấu `-` do hàm khoá thêm vào, nên một phần tử chứa dấu phân cách tự tách thành hai.
Và mất **kiểu**: `7` với `'7'` cùng ra `'7'`, nên `['user', 7]` và `['user', '7']` cũng là một
khoá.

Chuyện xấu thêm vì chính backend cũng ghép chuỗi: nó trả `actor: '7-admin'`, tức đã dùng đúng dấu
mà hàm khoá đang dùng. Hai tầng cùng ghép bằng một ký tự thì va chạm là chuyện chắc chắn xảy ra.

Phần còn lại là cơ chế cache thông thường: `bo.has(k)` thấy khoá đã có nên trả lại promise cũ và
**không gọi `lay()`** của chỗ thứ hai. Vì vậy chỉ có một request, và request đó là của chỗ nào
mount trước. Thứ tự mount quyết định ai lấy dữ liệu của ai — đó là lý do lỗi đổi hình khi đổi bố
cục, và là lý do nó qua được review: ở màn hình của người viết, thứ tự mount cho ra kết quả trông
đúng.

Chuyện này khác hẳn **dedup có chủ ý** — hai chỗ cố tình dùng chung một khoá để khỏi gọi hai lần.
Ở đó hai tham số **bằng nhau**; ở đây hai tham số **khác nhau** mà khoá lại bằng nhau. Cùng một
triệu chứng "một request cho hai chỗ", hai nguyên nhân ngược nhau.

### Cách chứng minh

**1. In khoá ra trước khi kết luận.** Đây là bước phân định giữa hai giả thuyết trên:

```js
console.log(khoaCua(['user', 7, 'admin']), '|', khoaCua(['user', '7-admin']));
// 'user-7-admin' | 'user-7-admin'
```

Hai khoá **bằng nhau** trong khi tham số khác nhau thì lỗi nằm ở hàm khoá. Hai khoá **khác nhau**
mà vẫn dùng chung dữ liệu thì hàm khoá vô can và phải đi soi tầng cache — ví dụ có ai đó đang
chuẩn hoá khoá ở một chỗ khác nữa.

**2. Đổi thứ tự mount rồi xem dữ liệu có đổi chỗ theo không.** Đảo hai component trong JSX rồi
tải lại: nếu bên trái giờ chỉ còn 3 trường còn bên phải có 14, thì thứ quyết định là **thứ tự
đến trước**, đúng dấu hiệu của va chạm khoá. Nếu dữ liệu không đổi chỗ thì backend đang trả sai
và mọi thứ ở trên là đi nhầm hướng.

**3. Đếm hai con số cùng lúc.** `bo.size` bằng 1 và Network có 1 dòng. Cả hai phải cùng sai mới
kết luận được: `bo.size` bằng 2 mà Network chỉ 1 dòng nghĩa là cache HTTP hoặc service worker trả
lời chỗ thứ hai, một chế độ hỏng khác hẳn.

**4. Quét va chạm trên toàn bộ khoá đang sống.** Đừng dò từng chỗ bằng mắt:

```js
const theoBam = new Map();
for (const phan of moiKhoaDangDung) {                  // mảng gốc, chưa nối
  const k = khoaCua(phan);
  const nhom = theoBam.get(k) ?? new Set();
  nhom.add(JSON.stringify(phan));                      // so bằng dạng có cấu trúc
  theoBam.set(k, nhom);
}
for (const [k, nhom] of theoBam) if (nhom.size > 1) console.warn('va chạm', k, [...nhom]);
```

Nhóm nào có nhiều hơn một mảng gốc là một va chạm thật. Chạy trên một phiên làm việc đầy đủ chứ
không phải một trang, vì va chạm chỉ lộ khi hai khoá cùng sống một lúc.

### Cách sửa

Băm có cấu trúc, và sắp khoá của object để cùng dữ liệu luôn ra cùng chuỗi:

```ts
const khoaCua = (phan: readonly unknown[]) => JSON.stringify(phan, (_k, v) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
    : v);
```

Đo lại hai ví dụ: `["user",7,"admin"]` và `["user","7-admin"]` là hai chuỗi khác nhau, và
`["user",7]` khác `["user","7"]` — ranh giới phần tử nằm trong dấu ngoặc, kiểu nằm trong dấu nháy,
không cái nào lẫn vào dữ liệu được. Đây cũng là cách các thư viện server-state dựng khoá, nên nếu
đang dùng một thư viện như vậy thì bản vá đúng thường là **bỏ hàm khoá tự viết đi** và trả mảng
khoá thẳng cho thư viện.

Ép luôn kiểu để đừng ai nối chuỗi ở chỗ gọi:

```ts
type PhanKhoa = string | number | boolean | null | readonly PhanKhoa[] | { [k: string]: PhanKhoa };
export function useApi<T>(phan: readonly PhanKhoa[], lay: () => Promise<T>): T {
  return useSuspense(layTuBo(khoaCua(phan), lay));   // thân hàm giữ nguyên
}
```

### Vì sao cách sửa hiển nhiên lại sai

**Đổi dấu phân cách sang một ký tự "chắc chắn không có trong dữ liệu".** Bản vá một dòng, được
đề xuất ngay khi ai đó hiểu ra vấn đề. Đo thử với `|`:

```js
['bao-cao', 'q1|q2'].join('|')     // 'bao-cao|q1|q2'
['bao-cao', 'q1', 'q2'].join('|')  // 'bao-cao|q1|q2'   ← vẫn bằng nhau
```

Không có ký tự nào chắc chắn không xuất hiện trong dữ liệu người dùng nhập. Dùng một ký tự điều
khiển thật hiếm, kiểu `\u0000`, thì tần suất va chạm tụt xuống — và đó chính là chỗ nguy hiểm: lỗi
từ chỗ tái hiện được mỗi lần mở trang biến thành chỗ mỗi quý xảy ra một lần trên dữ liệu của một
khách hàng, không ai dựng lại được. Bạn đổi một lỗi dễ bắt lấy một lỗi khó bắt, trong khi nguyên
nhân — hàm khoá không đơn ánh — còn nguyên.

**Băm chuỗi đã nối bằng md5 hay hàm hash nào đó.** Nghe "chắc chắn" hơn vì có chữ hash. Chuỗi đưa
vào hàm băm vẫn là chuỗi đã nối, nên hai khoá va chạm từ trước khi băm vẫn ra cùng một giá trị
băm. Thêm vào đó khoá mất khả năng đọc, nên lần sau nhìn vào cache chẳng ai biết khoá nào của
chỗ nào.

**Thêm tiền tố kiểu vào từng phần tử**, ví dụ `n7` cho số và `s7` cho chuỗi. Sửa được phần mất
kiểu nhưng không sửa phần mất ranh giới — đo thử: `['user', 'x', 7, 'admin']` và
`['user', 'x-n7-sadmin']` cùng ra `suser-sx-n7-sadmin`. Nửa vời còn khó rà hơn vì nó làm bài kiểm
nhanh bằng mắt trông như đã an toàn.

### Đánh đổi

- `JSON.stringify` không ổn định với thứ tự khoá object — đo được `{a:1,b:2}` và `{b:2,a:1}` ra
  hai chuỗi khác nhau — nên phải sắp khoá, và chi phí ấy trả mỗi lần render có khoá là object.
  Bỏ qua bước sắp thì lỗi đổi chiều: cùng một bộ lọc lại thành hai khoá, hai request, cache không
  bao giờ trúng.
- Khoá chỉ được chứa giá trị thuần. Nhét `Date`, `Map` hay một instance class vào khoá thì
  `JSON.stringify` cho ra chuỗi ISO, `{}` hoặc mất trường — va chạm quay lại ở một hình dạng khác.
- Khoá dài hơn và không còn dùng làm mảnh URL hay tên file cache được nữa; chỗ nào cần chuỗi ngắn
  thì băm **sau** khi đã serialize có cấu trúc, đừng băm trước.

### Câu đào sâu

- "Chỗ này khác dedup cố ý của React Query ở đâu?" Chỗ hay gãy: thấy "một request cho hai hook"
  rồi kết luận cache đang chạy đúng. Dedup cố ý là hai chỗ có **cùng tham số** nên cố tình dùng
  chung; ở đây hai tham số khác nhau mà khoá trùng. Phép phân biệt nằm ở so tham số chứ không ở
  so khoá — và đó đúng là lý do bước 1 phải in cả hai ra.
- "Nếu hai chỗ vô tình dùng chung khoá nhưng hình dạng dữ liệu **giống hệt** nhau thì sao?" Chỗ
  hay gãy: nghĩ như vậy là vô hại vì màn hình trông đúng. Nó vẫn sai ở hai điểm: mỗi lần
  `invalidate` một chỗ là kéo theo chỗ kia refetch, và quyền xem có thể khác nhau — bản rút gọn
  vốn không kèm lương, còn bản đầy đủ thì có, nên va chạm khoá vừa biến một ô công khai thành chỗ
  rò dữ liệu nhạy cảm.

### Nối với

- `CDH-01-02` — cùng một hình dạng ở tầng khác: định danh không đơn ánh làm dữ liệu nhảy sang
  hàng khác. Ở đó là `key` của danh sách, ở đây là khoá cache.
- `CDH-03-03` — cùng gốc "một quyết định nhỏ ở tầng dùng chung quyết định số phận của mọi chỗ
  gọi".
- `CDH-03-02` — hai chỗ cùng khoá thì cũng dùng chung một `AbortController` nếu controller gắn
  theo khoá; huỷ ở chỗ này làm hỏng chỗ kia.
- `CDH-03-08` — cùng tầng cache ấy nhưng hỏng ở chiều thời gian thay vì chiều định danh: khoá
  đúng, dữ liệu đúng, chỉ sai ở chỗ response nào được quyền ghi sau cùng.
- Câu 61 và Câu 62 trong giáo án.

## CDH-03-06: Deploy lúc 09:00, 34,1% lượt dựng bảng chạy bundle mới trên dữ liệu cũ, và Ctrl+Shift+R chữa đúng một lần

### Tình huống

App nội bộ *Bảng giá* — SPA, nhân viên quầy mở một tab đầu ca và giữ tới hết ca. Service worker
có từ hai năm trước, dựng lên để trang còn xem được khi mạng cửa hàng rớt:

```ts
// sw.ts — bản đang chạy production
self.addEventListener('fetch', (ev: FetchEvent) => {
  const u = new URL(ev.request.url);
  if (!u.pathname.startsWith('/api/')) return;
  ev.respondWith((async () => {
    const bo = await caches.open('api');          // tên cache không mang phiên bản
    const daCo = await bo.match(ev.request);
    if (daCo) return daCo;                        // cache-first
    const r = await fetch(ev.request);
    await bo.put(ev.request, r.clone());
    return r;
  })());
});
```

09:00 deploy bản `2.14`, đổi cách tính giá. `/api/bang-gia` trả `Cache-Control: no-store` và trong
thân có `meta.phienBan`. Mỗi lần dựng bảng, trang gửi một sự kiện kèm **hai** phiên bản: `bundle`
từ hằng số nén sẵn trong bundle, `gia` từ `meta.phienBan` của chính response đó. Từ 09:00 tới
17:00:

| `bundle` | `gia` | Số lượt |
|---|---|---|
| 2.14 | 2.14 | 4.270 |
| 2.14 | **2.13** | **2.210** |
| 2.13 | bất kỳ | **0** |

Tổng 6.480 lượt; 2.210 / 6.480 = **34,1%**. Application → Service Workers có hai dòng: một
`activated`, một `waiting to activate`.

### Câu hỏi

Bundle mới mà dữ liệu cũ — chỗ nào đang giữ dữ liệu, và vì sao dòng thứ ba của bảng bằng 0 đã loại
được cả một họ giả thuyết trước khi bạn mở thêm tab nào? Vì sao `Ctrl+Shift+R` cho số đúng rồi lần
tải sau lại về số cũ? Và vì sao chuyển `skipWaiting()` vào `install` làm hỏng nặng thêm chứ không
chữa được?

### Thực sự đang xảy ra gì

Hai cơ chế rời nhau, phải có cả hai mới ra được 34,1%.

**Một — Cache Storage không có hạn dùng.** `caches.match` không đọc `Cache-Control`. Đo được:
server đổi giá trị và trả `Cache-Control: no-store`, cache-first vẫn trả bản cũ. Entry vào cache
lần đầu người dùng mở trang rồi nằm đó tới khi có ai gọi `caches.delete` — mà tên cache là
`'api'`, không mang phiên bản, và không handler `activate` nào xoá gì. Cache không hết hạn theo
thời gian: 8 giờ chỉ là độ dài một ca, không phải hạn của cache.

**Hai — bản service worker mới nằm chờ.** Đo được: sau khi `sw.js` đổi nội dung,
`registration.waiting.state` là `'installed'` còn `registration.active` vẫn là bản cũ, và **tải
lại trang thường không đưa bản chờ vào việc**. Bản chờ chỉ vào việc khi không còn client nào do
bản cũ kiểm soát.

Cả chuỗi trạng thái đo được:

| Hành động | `registration.waiting` sau đó | Trang có controller | `/api/bang-gia` trả |
|---|---|---|---|
| `register()` lần đầu | — | **không** | từ server |
| Tải lại thường | — | có | từ server, rồi vào cache |
| Deploy bản mới, `update()` ×3 | `installed` | có — bản **cũ** | **cũ** |
| Tải lại thường | `installed` | có — bản **cũ** | **cũ** |
| `Ctrl+Shift+R` | mất — bản mới vào việc | **không** | **mới** |
| Tải lại thường lần nữa | — | có — bản **mới** | **cũ trở lại** |
| Đóng hết tab rồi mở lại | — | có — bản mới | **cũ** |

`Ctrl+Shift+R` làm hai việc một lúc. Việc thứ nhất là thứ người ta nghĩ tới: request điều hướng
**bỏ qua service worker**, nên trang tải về không có controller và mọi `fetch` của nó đi thẳng ra
mạng. Việc thứ hai là hệ quả: bản cũ mất nốt client cuối cùng nên bản chờ vào việc. Hai dòng cuối
bảng là chỗ phải đọc kỹ — bản mới đã vào việc mà dữ liệu vẫn cũ, vì nó dùng lại đúng cache tên
`'api'`.

Giả thuyết hay bị nghi nhất — HTTP cache giữ lại chính file `sw.js` — đo được là không phải:
`/sw.js` trả `Cache-Control: public, max-age=86400`, gọi `registration.update()` ba lần thì server
lần nào cũng nhận thêm request `/sw.js` — đo được 3 hoặc 4 lượt tuỳ gọi nối tiếp hay song song.
Con số không quan trọng, chỗ khác 0 mới quan trọng: HTTP cache mà phục vụ `/sw.js` thì server phải
nhận đúng **0**.

### Cách chứng minh

**1. Đọc hai phiên bản trong cùng một sự kiện.** Bước phân định, và phải chạy trước mọi bước
khác. `bundle` cũ thì đi tìm ở tầng phát hành file tĩnh; `bundle` mới mà `gia` cũ thì chỉ còn hai
chỗ giữ được dữ liệu — Cache Storage, hoặc một tầng cache trong bộ nhớ app. Dòng `bundle 2.13`
bằng 0 loại cả họ giả thuyết "file tĩnh bị cache": CDN hay tên file băm sai thì bundle cũng cũ.

**2. Mở đúng cái entry.** Application → Cache Storage → `api` → dòng `/api/bang-gia`, đọc
`meta.phienBan` trong thân response. Đó là byte đang gây triệu chứng, không phải suy luận về nó.
Thấy `2.14` ở đó thì chẩn đoán này sai và chỗ giữ dữ liệu nằm trong bộ nhớ app.

**3. Đếm ở server, đừng đếm ở Network.** Đo được: trang gọi `/api/bang-gia` bốn lần, server nhận
**hai**. Dòng có ở Network mà không có trong log server nghĩa là nó chưa rời khỏi máy — dấu hiệu
này còn một nguyên nhân khác hẳn (`CDH-03-01`), phân định bằng `Stalled` ở tab Timing: service
worker trả thì gần 0, chờ chỗ trong socket pool thì cỡ chục nghìn mili giây.

**4. Đọc `registration.waiting`.** `getRegistration()` rồi in `waiting?.state` cùng
`active?.scriptURL`. Có `waiting` nghĩa là bản mới đã tải và install xong — vấn đề nằm ở vòng đời
chứ không ở phát hành. Và đừng dùng `Ctrl+Shift+R` làm phép kiểm: nó đổi đúng cái trạng thái đang
đo, bấm một lần là hết tái hiện được trên máy mình.

### Cách sửa

Ba bước, thứ tự quan trọng. Hai bước đầu ở `sw.ts`; bước thứ ba chia đôi — phần nhận lệnh ở
`sw.ts`, phần hỏi người dùng ở `trang.ts`.

```ts
// sw.ts — cần `export {}` để file là module; thiếu nó thì khai `self` đụng biến
// toàn cục của lib DOM, tsc báo TS2451 rồi TS2339 ở `skipWaiting`.
export {};
declare const self: ServiceWorkerGlobalScope;

// 1. response API đi mạng trước, cache chỉ là phao khi mạng chết
const TEN_CACHE = 'api-2.14';                     // tên mang phiên bản

self.addEventListener('fetch', (ev: FetchEvent) => {
  const u = new URL(ev.request.url);
  if (!u.pathname.startsWith('/api/') || ev.request.method !== 'GET') return;
  ev.respondWith((async () => {
    const bo = await caches.open(TEN_CACHE);
    try {
      const r = await fetch(ev.request);
      if (r.ok) await bo.put(ev.request, r.clone());
      return r;
    } catch (loiMang) {
      const phao = await bo.match(ev.request);
      if (phao) return phao;
      throw loiMang;
    }
  })());
});

// 2. activate — xoá mọi cache không thuộc bản này
self.addEventListener('activate', (ev: ExtendableEvent) => {
  ev.waitUntil((async () => {
    for (const ten of await caches.keys())
      if (ten !== TEN_CACHE) await caches.delete(ten);
  })());
});

// 3. chỉ nhảy hàng khi trang xin, không tự nhảy trong install
self.addEventListener('message', (ev: ExtendableMessageEvent) => {
  if (ev.data?.loai === 'DOI_BAN_NGAY') void self.skipWaiting();
});
```

Bước 3 để người dùng chọn thời điểm, và đổi bundle với service worker **cùng lúc**:

```ts
// trang.ts
const dangKy = await navigator.serviceWorker.register('/sw.js');
const moiDoiBan = (sw: ServiceWorker) => hienThanh('Có bản mới', () => {
  navigator.serviceWorker.addEventListener('controllerchange',
    () => location.reload(), { once: true });
  sw.postMessage({ loai: 'DOI_BAN_NGAY' });
});

if (dangKy.waiting) moiDoiBan(dangKy.waiting);
dangKy.addEventListener('updatefound', () => {
  const moi = dangKy.installing;
  moi?.addEventListener('statechange', () => {
    if (moi.state === 'installed' && navigator.serviceWorker.controller) moiDoiBan(moi);
  });
});
```

### Vì sao cách sửa hiển nhiên lại sai

**Chuyển `skipWaiting()` vào `install`.** Câu trả lời đầu tiên của gần như mọi người, và nó đổi
một lỗi dữ liệu thành một lỗi khó tái hiện hơn nhiều. Đo được: sau khi bản mới install xong, tab
**đang mở** nhận `controllerchange` khoảng 3ms sau đó và request tiếp theo của nó do bản **mới**
phục vụ, trong khi bundle trong tab vẫn là bản cũ. Phép đo phân định là một endpoint chưa từng vào
cache: không có `skipWaiting` thì service worker ghi `cache-miss` từ bản **cũ**, có `skipWaiting`
thì ghi từ bản **mới** — cùng một tab, không lần tải lại nào ở giữa. Từ giây đó nửa giao diện chạy
mã cũ đi qua tầng mạng mới.

**Bảo người dùng `Ctrl+Shift+R`.** Đo được nó đúng một lần rồi hết, và nó xoá luôn bằng chứng.

**Gỡ service worker cho gọn.** Đo được: `unregister()` trả `true`, dữ liệu về đúng ngay, nhưng
`caches.keys()` vẫn ra `['api']` kể cả sau khi tải lại. Cache nằm lại trên đĩa; ngày nào có người
đăng ký lại một service worker dùng đúng tên đó thì dữ liệu cũ sống lại y nguyên.

**Đặt `Cache-Control: no-store` cho endpoint.** Kịch bản trên đã có sẵn header đó; `caches.match`
không đọc nó.

### Đánh đổi

- Mạng trước nghĩa là cache chỉ được dùng khi `fetch` **ném**, không được dùng khi mạng chỉ chậm.
  Muốn cả hai thì phải thêm một trần thời gian, và trần đặt sai thì rơi đúng vào `CDH-03-09`.
- Tên cache mang phiên bản làm mỗi lần deploy là ném đi toàn bộ cache đang ấm; lượt tải đầu sau
  deploy chậm hơn hẳn. Đó là giá của việc biết chắc cache thuộc bản nào.
- Mời người dùng bấm thì có người không bao giờ bấm. Phải có mức chặn cứng: server trả phiên bản
  tối thiểu, client thấy mình thấp hơn thì tự tải lại thay vì hỏi.

### Câu đào sâu

- "`clients.claim()` khác `skipWaiting()` ở đâu?" Chỗ hay gãy: coi hai cái là một, hoặc nghĩ
  `skipWaiting` chỉ ảnh hưởng tab mở sau. Đo được: ngay sau `register()`, chính trang vừa gọi nó
  **không** có controller (`navigator.serviceWorker.controller === null`). `clients.claim()` giành
  mấy trang đang không có controller ấy; còn `skipWaiting()` đưa bản chờ lên làm bản active, và
  việc đó chuyển luôn những trang **đang** do bản cũ kiểm soát.
- "Vì sao sau `Ctrl+Shift+R` trang lại không có controller?" Chỗ hay gãy: nghĩ tải lại cứng chỉ bỏ
  qua HTTP cache. Nó bỏ qua cả service worker, và hệ quả kép là bản chờ vào việc luôn.

### Nối với

- `CDH-03-01` — cùng dấu hiệu "có dòng trong Network mà không có dòng trong log server", hai
  nguyên nhân khác hẳn nhau.
- `CDH-03-08` — cũng là màn hình hiện số cũ hơn sự thật, nhưng ở đó cái cũ đến từ một response
  đang bay chứ không từ đĩa.
- `CDH-03-11` — cả hai đều cần phiên bản đi kèm dữ liệu; ở đó nó đi trên `If-Match`, ở đây đi
  trong tên cache.
- Câu 57 và Câu 116 trong giáo án.

## CDH-03-07: Log API ghi 1.284.000 lượt, kho phân tích nhận 831.000, và `sendBeacon` trả `false` ở đúng byte thứ 65.537

### Tình huống

Thư viện phân tích tự viết. Sự kiện gom vào bộ đệm trong bộ nhớ, xả theo nhịp 30 giây và xả lần
cuối khi trang bị ẩn:

```ts
type SuKien = { ten: string; luc: number; thuocTinh: Record<string, string | number> };

const boDem: SuKien[] = [];
export const ghi = (su: SuKien) => void boDem.push(su);

function xa() {
  if (!boDem.length) return;
  const goi = JSON.stringify({ phien: idPhien, ds: boDem.splice(0) });
  navigator.sendBeacon('/thu-thap', goi);          // giá trị trả về không ai đọc
}

setInterval(xa, 30_000);
addEventListener('pagehide', xa);
```

Mỗi lượt gọi API sinh đúng một sự kiện `goi_api`, và một sự kiện trung bình **480 byte** JSON.
Trong ngày 12/9, access log của API ghi **1.284.000** lượt gọi từ 12.400 phiên, còn kho phân tích
chỉ có **831.000** sự kiện `goi_api`. Thiếu 1.284.000 − 831.000 = 453.000, tức **35,3%**.

Mở DevTools, thao tác cho bộ đệm đầy rồi chờ hết nhịp 30 giây: Network **có** dòng
`POST /thu-thap`, nhưng cột `Status` và cột `Size` của dòng đó trống. Đội backend nói không nhận
được gì.

### Câu hỏi

Dòng `POST /thu-thap` có trong Network mà server không có — request đó đang ở đâu? Vì sao mất
35,3% chứ không mất đều tay, và con số 480 byte quyết định ngưỡng nào? Và vì sao chia gói nhỏ ra
rồi bắn hết cùng lúc lại không cứu được?

### Thực sự đang xảy ra gì

`navigator.sendBeacon` có trần kích thước, và nó báo bằng **giá trị trả về** chứ không bằng ngoại
lệ. Đo được:

| Cỡ thân | `sendBeacon` trả | Server nhận | Dòng trong Network |
|---|---|---|---|
| 1.024 byte | `true` | có | có, hoàn tất |
| 61.440 byte | `true` | có | có, hoàn tất |
| 65.536 byte | `true` | có | có, hoàn tất |
| **65.537 byte** | **`false`** | **không** | **có, không bao giờ hoàn tất** |
| 102.400 byte | `false` | không | có, không bao giờ hoàn tất |

Trần là **65.536 byte**, tức 64KiB, và mốc lật đúng ở byte kế tiếp. Dòng thứ tư là câu trả lời cho
triệu chứng: Chrome vẫn ghi nhận lần gọi bị từ chối. Đo bằng CDP — đúng giao thức mà DevTools
dùng — gói quá trần có `Network.requestWillBeSent`, **không** có `loadingFinished`, cũng **không**
có `loadingFailed`. Network panel ghi lúc **phát**, không phải lúc **hoàn tất**, nên dòng nằm đó
vĩnh viễn ở trạng thái chưa xong và hai cột `Status`, `Size` trống.

Ngưỡng quy ra sự kiện: 65.536 / 480 = 136,5, nên gói từ **137 sự kiện** trở lên là mất trắng, gói
nhỏ hơn đi bình thường. Vì thế mất không đều: phiên thao tác thưa thì mỗi nhịp 30 giây chỉ gom
được vài chục sự kiện và gửi được; phiên thao tác dày — kéo bảng, đổi bộ lọc liên tục — vượt
137 và mất trọn nhịp đó. Thứ mất đi là dữ liệu của những phiên đáng phân tích nhất. Đừng đối chiếu
35,3% với trung bình 1.284.000 / 12.400 = 103,5 sự kiện mỗi phiên: trung bình thấp hơn ngưỡng 137,
nhưng phân bố lệch mạnh nên nó không nói gì về phần đuôi. 35,3% là số **quan sát** từ hai nguồn
độc lập, không phải số suy ra.

Và 64KB không phải trần của mỗi lần gọi mà là **hạn mức dùng chung của mọi beacon đang bay**. Đo
được: bốn lần gọi 20.480 byte liên tiếp tới một endpoint **trả ngay** thì cả bốn đều `true` và cả
bốn đều tới server — hạn mức hồi lại khi request xong. Cũng bốn lần gọi ấy tới một endpoint
**treo** thì ra `[true, true, true, false]` và server nhận đúng ba: 3 × 20.480 = 61.440 còn dưới
65.536, lần thứ tư đẩy tổng lên 81.920 nên bị từ chối.

`fetch` với `keepalive: true` dùng chung đúng cái trần ấy nhưng báo lỗi khác hẳn: đo được 65.536
byte đi được, 65.537 byte **ném `TypeError`** — bắt được bằng `try/catch`, không im lặng như một
`false` không ai đọc.

### Cách chứng minh

**1. Đọc giá trị trả về.** `console.log(navigator.sendBeacon(u, goi), new TextEncoder().encode(goi).length)`
— một dòng, và một mình nó đủ để kết luận: `false` thì không byte nào rời khỏi máy.

**2. Phân biệt bằng cột `Status`, đừng phân biệt bằng "có dòng hay không".** Dòng chưa bao giờ
hoàn tất thì `Status` và `Size` trống; dòng thất bại thật thì có `(failed)` kèm lý do; dòng thành
công có mã và cỡ. Ba trạng thái, ba ý nghĩa, và chỉ trạng thái thứ nhất khớp với chẩn đoán này.

**3. Mẫu số phải đến từ nguồn khác.** Không đếm được cái đã mất bằng chính hệ thống làm mất nó.
Access log của API là nguồn độc lập: mỗi lượt gọi sinh đúng một sự kiện, nên hiệu 453.000 là số
đo chứ không phải ước lượng. Nếu đếm bằng một bộ đếm phía client rồi gửi lên, bộ đếm ấy đi trong
đúng cái gói bị mất.

**4. Đo byte, đừng đo `length`.** `JSON.stringify(...).length` đếm đơn vị mã UTF-16, còn trần đếm
byte UTF-8. Đo được trên một gói sự kiện tiếng Việt có dấu, tỉ lệ byte trên `length` là **1,27**:
`length` báo 52.000 — nghe như còn xa trần — trong khi thân thật đã 66.000 byte và vượt. Dùng
`new TextEncoder().encode(s).length`.

**5. Tái hiện có kiểm soát.** Bắn hai gói 65.536 và 65.537 byte tới endpoint thật rồi đọc log
server. Nếu cả hai đều tới nơi thì trần ở môi trường đó khác và mọi con số trên phải đo lại.

### Cách sửa

```ts
const TRAN_BYTE = 60_000;                 // dưới 65.536 đo được, chừa chỗ cho URL và header
const doByte = (s: string) => new TextEncoder().encode(s).length;

/** Cắt bộ đệm thành các gói dưới trần, tính bằng BYTE chứ không bằng số sự kiện. */
function catGoi(ds: readonly SuKien[]): string[] {
  const coVo = doByte(JSON.stringify({ phien: idPhien, ds: [] }));
  const goi: string[] = [];
  let lo: SuKien[] = [];
  let co = coVo;
  for (const su of ds) {
    const coSu = doByte(JSON.stringify(su)) + 1;                   // +1 cho dấu phẩy
    if (lo.length && co + coSu > TRAN_BYTE) {
      goi.push(JSON.stringify({ phien: idPhien, ds: lo }));
      lo = []; co = coVo;
    }
    lo.push(su); co += coSu;
  }
  if (lo.length) goi.push(JSON.stringify({ phien: idPhien, ds: lo }));
  return goi;
}

/** Gửi ĐÚNG MỘT gói rồi thôi — 64KB là hạn mức dùng chung của mọi beacon đang bay. */
function xaKhiAn(): void {
  const goi = catGoi(boDem.splice(0));
  if (!goi.length) return;
  const [dau, ...conLai] = goi;
  const guiDuoc = navigator.sendBeacon('/thu-thap', dau);
  deDanh(guiDuoc ? conLai : goi);          // phần chưa gửi để lại cho lượt tải sau
}

addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') xaKhiAn();
});
```

Phần để dành gửi lại ở lượt tải sau, nơi có thời gian đọc kết quả và gắn được header:

```ts
const conNo = layDeDanh();
if (conNo.length) {
  const r = await fetch('/thu-thap', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ laGuiLai: true, goi: conNo }),
  });
  if (r.ok) xoaDeDanh();
}
```

### Vì sao cách sửa hiển nhiên lại sai

**Chia gói nhỏ ra rồi bắn hết ở `pagehide`.** Hướng đúng, cách làm sai. Một nhịp 137 sự kiện chia
thành ba gói 46 sự kiện là 3 × 22.080 = 66.240 byte, vượt hạn mức dùng chung 65.536, nên gói thứ
ba trả `false`. Ở `pagehide` lại không gói nào kịp hoàn tất để trả hạn mức về. Đo được đúng hình
dạng ấy: bốn lần 20.480 byte tới endpoint treo ra `[true, true, true, false]`.

**Đổi sang `fetch` với `keepalive: true` rồi coi như xong.** Cùng trần 64KB, cùng hạn mức dùng
chung. Cái được là nó **ném** thay vì trả `false`, nên lỗi hết im lặng. Cái mất: `pagehide` không
chờ Promise nào, nên nhánh `catch` của bạn có thể không bao giờ chạy. `keepalive` đáng dùng ở
lượt tải **sau**, chỗ còn thời gian đọc kết quả.

**Gắn token vào header cho đúng chuẩn.** `sendBeacon` không có chỗ nhận header tuỳ ý. Đo được:
gửi bằng `sendBeacon` thì server thấy `authorization` là `null` ở cả ba dạng thân — chuỗi, `Blob`,
`FormData`; gửi cùng nội dung bằng `fetch` thì thấy `Bearer …`. Lối thoát người ta hay chọn là
nhét token vào query string, và nó đẩy token vào access log, vào `Referer` và vào mọi tầng proxy.
Tầng xác thực bắt buộc header thì `sendBeacon` **không dùng được**, và phải biết điều đó trước khi
triển khai chứ không phải sau.

**Tin `Content-Type` mặc định.** Đo được: `sendBeacon` với thân là chuỗi gửi
`text/plain;charset=UTF-8`, không phải `application/json`. Server nào kiểm `Content-Type` sẽ trả
415 và không ai biết. Muốn đúng kiểu thì bọc thân vào `new Blob([goi], { type: 'application/json' })`
— đo được server nhận đúng kiểu đó.

### Đánh đổi

- Trần 60.000 thay vì 65.536 là bỏ phí 8% dung lượng, đổi lấy khoảng an toàn cho URL, header và
  chênh lệch cách đếm. Đặt sát trần là dựa vào một con số mình không kiểm soát.
- Để dành sang lượt tải sau làm sự kiện tới kho chậm hơn, và người dùng không quay lại thì mất
  luôn. Đổi lại phần mất đi không còn im lặng — có `localStorage` để đếm.
- Gửi một gói mỗi lần ẩn trang làm phiên dài cần nhiều lần ẩn mới xả hết. Muốn xả nhanh hơn thì
  phải hạ nhịp 30 giây xuống, tức trả bằng số request.

### Câu đào sâu

- "`visibilitychange` khác `pagehide` ở đâu, và vì sao nên nghe cái trước?" Chỗ hay gãy: nghĩ
  `pagehide` là thời điểm sớm nhất còn chạy được mã. `visibilitychange` sang `hidden` bắn mỗi lần
  trang bị che — chuyển tab, khoá máy, chuyển app — nên nó cho nhiều cơ hội xả hơn hẳn. `pagehide`
  chỉ bắn khi tài liệu thật sự bị gỡ, và trên di động khi hệ điều hành giết tiến trình thì nó
  không bắn lần nào.
- "Gói dưới trần nhưng server trả 500 thì sao?" Chỗ hay gãy: đọc `true` thành "gửi thành công".
  `true` chỉ nghĩa là **đã xếp được vào hàng chờ gửi**; `sendBeacon` không đợi response và không
  có cách nào đọc mã trạng thái. Mọi lỗi từ 400 trở lên đều im lặng — đó là lý do nhánh gửi lại ở
  lượt tải sau phải dùng `fetch`.

### Nối với

- `CDH-03-02` — cùng chủ đề request bị cắt ngang, nhưng ở đó nó đã lên đường rồi bị huỷ, còn ở đây
  nó chưa bao giờ rời khỏi máy.
- `CDH-03-04` — mặt đối xứng: ở đó server đã nhận và vẫn ghi dù client đứt, ở đây server chưa nhận
  gì mà client tưởng đã gửi.
- `CDH-03-09` — cũng là đọc Network panel rồi kết luận sai; ở đó dòng đang bay thật, ở đây dòng
  chưa bao giờ bay.
- Không có liên kết sang giáo án: giáo án chưa có câu nào về `sendBeacon`, `pagehide` hay
  `visibilitychange`. Ghi ra để biết chỗ trống này là cố ý, và để ai mở rộng giáo án biết chỗ thiếu.

## CDH-03-08: Bật công tắc thấy đổi ngay, 503ms sau nó nhảy về cũ, và chỉ khi hai lần bấm cách nhau dưới 602ms

### Tình huống

Bảng duyệt chứng từ, mỗi hàng một công tắc "đã kiểm". Người dùng thạo việc bấm liên tiếp nhiều
hàng. Hàng bấm sau đổi ngay, rồi khoảng nửa giây sau **quay về giá trị cũ**; bấm chậm thì không
bao giờ gặp. Mutation trả 200, `onError` không chạy lần nào.

```ts
const doiCoKiem = useMutation({
  mutationFn: (v: DoiCo) => fetch(`/api/chung-tu/${v.id}`,
    { method: 'PATCH', body: JSON.stringify(v) }).then(r => r.json()),
  onMutate: (v: DoiCo) => {
    const truoc = qc.getQueryData<BangChungTu>(['chung-tu']);
    qc.setQueryData<BangChungTu>(['chung-tu'], (b?: BangChungTu) =>
      b && { ...b, ds: datCo(b.ds, v.id, v.kiem) });
    return { truoc };
  },
  onError: (_l: unknown, _v: DoiCo, ctx?: { truoc?: BangChungTu }) =>
    qc.setQueryData(['chung-tu'], ctx?.truoc),
  onSettled: () => qc.invalidateQueries({ queryKey: ['chung-tu'] }),
});
```

Một lượt tái hiện trong phòng. Ba mốc đầu lấy từ nhật ký **server**, mốc client lấy từ
`performance.now()`; gốc thời gian đặt ở lúc server đọc bảng cho lượt refetch:

| Mốc | Server | Client |
|---|---|---|
| Refetch do `onSettled` của **hàng A** sinh ra, server **đọc** bảng: phiên bản 1 | 0ms | |
| Người dùng bấm **hàng B**, `onMutate` đặt giá trị lạc quan | | 101ms |
| `PATCH B` **ghi xong**, phiên bản 1 → 2 | 102ms | |
| `PATCH B` trả response mang phiên bản 2; cache nhận, vẫn đúng | 252ms | 254ms |
| Refetch trả response mang phiên bản **1**; cache nhận, hàng B về cũ | 602ms | 604ms |

604 − 101 = **503ms**.

### Câu hỏi

Response nào ghi đè, và bằng chứng nào phân biệt "mutation thất bại" với "mutation thành công rồi
bị một response cũ hơn đè lên"? Vì sao 503ms chứ không phải một hằng số? Và vì sao `await
refetch()` sau mutation vừa mất cảm giác tức thì vừa không chữa được?

### Thực sự đang xảy ra gì

Refetch phát **trước** lúc bấm hàng B nhưng về **sau** response của B. Ba dòng đầu bảng trên là
toàn bộ nội dung: server đọc bảng ở 0ms và thấy phiên bản 1; `PATCH B` ghi ở 102ms và đẩy lên
phiên bản 2; refetch trả ở 602ms, mang theo ảnh chụp **trước** khi B ghi. React Query ghi kết quả
query vào cache theo thứ tự **về**, không theo thứ tự **đọc**, và không có phép so sánh nào ở
giữa. Phép đo đối chứng: cùng kịch bản, chỉ thêm điều kiện "bỏ qua response nào mang phiên bản
không lớn hơn phiên bản đang có" thì kết cục là phiên bản 2 với giá trị mới.

Đây không phải đặc thù của React Query. Luật chung: **một response chỉ được quyền ghi đè trạng
thái nếu nó mới hơn trạng thái đó**, và "mới hơn" phải đo bằng thứ server phát ra chứ không bằng
thứ tự về tới máy.

503ms không phải hằng số. Nó bằng thời gian bay **còn lại** của refetch tại lúc bấm: refetch mất
602ms, bấm ở 101ms, còn 501ms. Chênh 2ms so với con số đo ở client là do đang so hai đồng hồ khác
nhau, dưới ngưỡng phân giải, không quy cho cơ chế nào. Đổi mạng hay đổi tải server là đổi con số
này — cái không đổi là cửa sổ xảy ra lỗi đúng bằng thời gian bay của refetch.

Quy ra hiện trường: trong 30 ngày có 41.200 lượt bật công tắc, **3.640** lượt trong số đó có lượt
bấm liền trước cách dưới 602ms, tức **8,8%**. Gắn một dòng log ở mỗi lần ghi cache thì đếm được
**3.610** lần cache bị ghi bằng phiên bản nhỏ hơn phiên bản đang có. 3.610 so với 3.640 — chỗ
chênh 30 lượt là những lần refetch kịp đọc **sau** khi mutation đã ghi, tức đúng cái cửa sổ này
nhưng không trúng.

### Cách chứng minh

**1. Gắn phiên bản vào response rồi log mỗi lần ghi cache.** Đây là bước phân định, và nó tách
được đúng hai giả thuyết hay bị lẫn. Mutation **thất bại**: `onError` chạy, cache quay về snapshot
`truoc`, Network có một dòng khác 200. Mutation **bị đè**: `onError` không chạy, mutation trả 200,
và cache nhận một giá trị mang phiên bản **nhỏ hơn**. Không có dấu vết nào chung giữa hai cái.

**2. Đọc thời điểm server ĐỌC, không đọc thời điểm response về.** Response của refetch phải mang
theo `phienBan` — hoặc `docLuc`. So nó với thời điểm ghi của mutation: đo được 0ms so với 102ms,
refetch đọc trước 102ms. Không có trường này thì không có cách nào chứng minh, chỉ có cách đoán.

**3. Network panel không phân định được.** Cả hai request đều 200 và đều nhanh; waterfall cho biết
cái nào **về** sau, không cho biết cái nào **đọc** trước. Bằng chứng nằm trong thân response.

**4. Chạy ngược rồi chạy xuôi.** Bỏ `invalidateQueries` trong `onSettled` thì triệu chứng biến mất
hoàn toàn; bật lại thì quay lại. Nếu bỏ mà vẫn nhảy về cũ thì nguồn ghi đè nằm chỗ khác — polling,
`refetchOnWindowFocus`, hoặc một `useQuery` thứ hai trùng khoá, xem `CDH-03-05`.

### Cách sửa

```ts
type CoPhienBan = { phienBan: number };
type NguyenTrang = { truoc?: BangChungTu };
const KHOA = ['chung-tu'] as const;

/** Chỉ ghi khi response mới hơn thứ đang nằm trong cache. */
function ghiNeuMoiHon<T extends CoPhienBan>(khoa: readonly unknown[], moi: T): boolean {
  const dangCo = qc.getQueryData<T>(khoa);
  if (dangCo && dangCo.phienBan >= moi.phienBan) return false;
  qc.setQueryData<T>(khoa, moi);
  return true;
}

const doiCoKiem = useMutation({
  mutationFn: (v: DoiCo): Promise<BangChungTu> => fetch(`/api/chung-tu/${v.id}`,
    { method: 'PATCH', body: JSON.stringify(v) }).then(r => r.json()),
  onMutate: (v: DoiCo) => {
    const truoc = qc.getQueryData<BangChungTu>(KHOA);
    // nửa bậc: đủ chặn mọi response cũ hơn, chưa chiếm số phiên bản của server
    if (truoc) qc.setQueryData<BangChungTu>(KHOA,
      { ...truoc, phienBan: truoc.phienBan + 0.5, ds: datCo(truoc.ds, v.id, v.kiem) });
    return { truoc };
  },
  onSuccess: (sv: BangChungTu) => { ghiNeuMoiHon(KHOA, sv); },
  onError: (_l: unknown, _v: DoiCo, ctx?: NguyenTrang) => {
    if (ctx?.truoc) qc.setQueryData(KHOA, ctx.truoc);
  },
  onSettled: () => qc.invalidateQueries({ queryKey: KHOA }),
});
```

Nhánh refetch cũng phải qua cùng một cửa. `structuralSharing` chạy **trước** lúc React Query ghi
kết quả query, nên đó là chỗ chặn rẻ nhất:

```ts
const bang = useQuery({
  queryKey: KHOA,
  queryFn: layBang,
  structuralSharing: (cu: unknown, moi: unknown) => {
    const a = cu as BangChungTu | undefined;
    const b = moi as BangChungTu;
    return a && a.phienBan >= b.phienBan ? a : b;     // response cũ: giữ nguyên cái đang có
  },
});
```

### Vì sao cách sửa hiển nhiên lại sai

**`await refetch()` sau mutation.** Hỏng hai chỗ. Một: bạn trả lại đúng cái độ trễ mà optimistic
update sinh ra để xoá — đo được 602ms công tắc đứng yên. Hai: nó **không** chữa được. Hai mutation
chồng nhau thì refetch của cái thứ nhất vẫn đang bay lúc cái thứ hai ghi xong; `await` chỉ ràng
buộc mã của chính bạn, không ràng buộc được một request đã phát từ trước.

**Huỷ refetch cũ bằng `AbortController` khi có mutation mới.** Đúng hướng hơn, nhưng huỷ ở client
không chặn được một response **đã về tới máy**; cửa sổ hẹp lại chứ không đóng. Và dùng chung một
signal cho nhiều request thì sinh ra đúng chế độ hỏng ở `CDH-03-09`.

**Tăng `staleTime` cho khoá đó.** Ít refetch hơn nên triệu chứng thưa đi, nguyên nhân không đụng
tới. Bạn đổi một lỗi tái hiện được thành một lỗi hiếm — khó tìm hơn nhiều.

**Bỏ optimistic update.** Triệu chứng hết vì không còn gì để bị đè, nhưng yêu cầu "bảng phải phản
hồi tức thì" cũng hết. Cái sai gốc vẫn nguyên: refetch cũ vẫn ghi đè dữ liệu mới, chỉ là nay nó đè
lên một giá trị cũng đã cũ nên không ai thấy — cho tới khi có hai người cùng sửa, xem `CDH-03-11`.

### Đánh đổi

- Phiên bản phải do server phát và tăng đơn điệu cho **cả bảng**, không phải cho từng hàng. Mỗi
  hàng một phiên bản thì hai hàng đổi song song không so được với nhau.
- Mốc tạm `+0,5` chỉ đúng khi server tăng phiên bản đúng 1 mỗi lần ghi. Server nhảy bậc hoặc dùng
  dấu thời gian thì phải đổi cách đánh dấu tạm, và đánh dấu sai thì chặn nhầm chính response của
  mutation.
- Từ chối response cũ nghĩa là có lúc bạn giữ dữ liệu client trong khi server đã đổi vì lý do khác
  — người khác vừa sửa. Phải còn một đường cho phiên bản thật lớn hơn chen vào, nên vẫn giữ
  `invalidateQueries` chứ không bỏ refetch.

### Câu đào sâu

- "Vì sao không lấy `Date.now()` của client làm phiên bản?" Chỗ hay gãy: thấy nó tăng đều nên
  tưởng dùng được. Hai máy lệch nhau, và ngay trên một máy nó chạy lùi được khi đồng bộ NTP. Thứ
  cần so là thứ tự **ghi ở server**, nên phiên bản phải do một nguồn duy nhất phát.
- "Hai mutation trên hai hàng khác nhau chồng nhau thì phiên bản toàn bảng có chặn nhầm không?"
  Chỗ hay gãy: nghĩ phiên bản toàn bảng quá thô nên sẽ nuốt mất thay đổi. Không nhầm ở đây, vì mỗi
  mutation trả về **cả bảng** đã bao gồm thay đổi của cái trước — phiên bản lớn hơn nghĩa là chứa
  nhiều hơn. Chặn nhầm chỉ xảy ra khi response chỉ trả **một hàng**: lúc đó ghi đè cả bảng bằng
  phiên bản của một hàng mới là mất dữ liệu.

### Nối với

- `CDH-03-05` — cùng tầng cache của React Query; ở đó hai chỗ dùng chung khoá, ở đây một chỗ bị
  response cũ hơn ghi đè.
- `CDH-03-02` — `abort()` là nửa còn lại: huỷ được response cũ trước khi nó về thì không cần so
  phiên bản, nhưng nó chỉ hẹp cửa sổ chứ không đóng.
- `CDH-03-11` — cùng một luật "chỉ được ghi đè thứ cũ hơn mình", một bên trong cache của trang,
  một bên trên đường truyền bằng `If-Match`.
- Câu 44 và Câu 62 trong giáo án.

## CDH-03-09: Giao diện báo hết giờ đúng 5,0 giây một lần nên ai cũng tưởng timeout đang chạy đúng, trong khi hàng đợi dài thêm 3 request mỗi phút

### Tình huống

Bảng điều hành kho, nạp lại `/api/tong-hop` mỗi 5 giây. Timeout tự viết:

```ts
const hetGio = (ms: number) => new Promise<never>((_, tu) =>
  setTimeout(() => tu(new Error('het gio')), ms));

export async function goi<T>(duong: string): Promise<T> {
  const r = await Promise.race([fetch(duong), hetGio(5_000)]);
  return r.json() as Promise<T>;
}

setInterval(() => { void goi('/api/tong-hop').then(ve).catch(baoLoi); }, 5_000);
```

Buổi chiều kho dồn việc, `/api/tong-hop` cần **40 giây** mới trả. Giao diện báo "Hết giờ" đúng 5,0
giây một lần, không sai nhịp, nên cả đội đọc đó là bằng chứng timeout đang làm đúng việc. Nhưng
mọi thao tác khác của trang — mở panel chi tiết, đổi bộ lọc — cũng báo hết giờ, và sau 20 phút bấm
F5 thì tab trắng gần một phút. Bảng theo dõi nội bộ đếm "request đang bay" vẫn báo 0. Cột
`Protocol` ghi `http/1.1` ở mọi dòng.

### Câu hỏi

Nếu timeout đang chạy đúng thì vì sao thao tác khác cũng chết? Con số 3 request dồn lại mỗi phút
ra từ đâu? Vì sao bảng theo dõi đếm được 0? Và vì sao đổi sang `AbortSignal.timeout()` là đúng
hướng mà dùng chung một signal lại làm hỏng thêm?

### Thực sự đang xảy ra gì

`Promise.race` chọn Promise nào settle trước. Nó không có quyền gì với request. `hetGio` reject
thì `fetch` vẫn chạy: kết nối vẫn mở, server vẫn xử lý, chỗ trong socket pool vẫn bị giữ.

Đo được, với trần 500ms trên một endpoint trả sau 3 giây: giao diện nhận lỗi ở **502ms**; server
**nhận** request, **chạy tới cùng** và trả response ở khoảng **3.400ms**; và phía server không ghi
nhận client đóng kết nối lúc nào. Không có gì bị huỷ cả.

Từ đó ra hai con số, và cả hai đều đọc thẳng từ đề bài:

- Sức thông qua của origin = số kết nối chia cho thời gian mỗi request giữ chỗ: 6 / 40 =
  **0,15 request mỗi giây**. Con số 6 là trần kết nối mỗi origin của `CDH-03-01`, và nó **chỉ tồn
  tại trên HTTP/1.1** — đó là lý do cột `Protocol` phải đọc trước mọi thứ khác.
- Tốc độ phát = 1 / 5 = **0,2 request mỗi giây**.

Phát nhanh hơn rút thì hàng đợi dài ra 0,2 − 0,15 = 0,05 request mỗi giây, tức **3 request mỗi
phút**, và nó dài ra mãi chứ không dừng ở mức nào cả. Sau 20 phút là 60 request đang chờ một chỗ.

Trên `h2` thì nguyên nhân gốc không đổi — `Promise.race` vẫn không huỷ gì và request vẫn dồn —
nhưng chúng dồn ở tầng stream chứ không ở socket pool của trình duyệt. Lúc đó số 6 phải thay bằng
trần stream server công bố (`SETTINGS_MAX_CONCURRENT_STREAMS`), và cả ba con số trên phải tính
lại từ trần ấy. Xem `CDH-03-10`.

Đo lại kịch bản ấy với thời gian rút mười lần — phát mỗi 500ms trong 20 giây, server giữ 4 giây,
trần 500ms — được:

| Đại lượng | Tính ra | Đo được |
|---|---|---|
| Số lượt phát | 20 × 2 = 40 | 40 |
| Server nhận | 20 × (6 / 4) = 30 | **31** |
| Còn xếp hàng trong trình duyệt | (2 − 1,5) × 20 = 10 | **9** |
| Đỉnh đồng thời ở server | 6 | **6** |
| Lượt giao diện báo lỗi | 40 | 40 |

Chênh một request giữa 30 và 31 là vì lượt phát đầu tiên bắt đầu ở giây 0 nên nó có trọn 20 giây;
đúng chỗ chênh ấy làm hàng đợi còn 9 thay vì 10.

"Tab ngày càng ì" không phải chuyện bộ nhớ. Sáu chỗ trong pool bị giữ liên tục nên mọi request
khác của origin — kể cả request điều hướng khi bấm F5 — phải xếp sau. Đó đúng là `CDH-03-01`, chỉ
khác chỗ ở đó sáu chỗ bị giữ có chủ ý, còn ở đây chúng bị giữ vì không ai huỷ. Triệu chứng này
cũng thuộc về `http/1.1`: không có pool thì không có cái hàng đợi để request điều hướng xếp vào.

### Cách chứng minh

**1. Đếm ở server, không đếm ở client.** Log server cho biết request có tới không, chạy bao lâu,
và client có đóng kết nối hay không. Đo được: hết giờ ở client mà server vẫn chạy tới cùng. Nếu
log server cho thấy kết nối đứt đúng ở mốc timeout thì chẩn đoán này sai và request thật sự có bị
huỷ.

**2. Bộ đếm "đang bay" phải bám vào `fetch`, không bám vào cái bọc ngoài nó.** Đây là lý do bảng
theo dõi của đội báo 0: `finally` được đặt trên `Promise.race`, mà race settle ở giây thứ 5, nên
bộ đếm giảm trong khi request còn bay thêm 35 giây nữa. Cùng một dòng mã, đặt sai một tầng là mất
hẳn khả năng nhìn thấy sự cố.

**3. Đừng đọc tỉ lệ lỗi.** Tỉ lệ lỗi 100% ổn định trông y hệt "timeout hoạt động đúng". Con số
phân định được là số request **chưa settle**, và nó chỉ đúng khi lấy theo mục 2.

**4. Đọc `Stalled` ở tab Timing — sau khi đã đọc `Protocol`.** Request phát lúc pool đầy có
`Stalled` lớn còn `TTFB` nhỏ; đó là cách phân biệt "API chậm" với "không có chỗ mà đi", và là cầu
nối sang `CDH-03-01`. Bước này chỉ đọc được như vậy trên `http/1.1`. Trên `h2` thì `Stalled` gần 0
kể cả lúc request đang dồn — đo được 0,2ms ở `CDH-03-01` — nên dấu hiệu phải đi tìm ở phía server,
không tìm ở tab Timing.

**5. Chạy ngược rồi chạy xuôi.** Hạ nhịp phát xuống 60 giây — lớn hơn 40 giây server cần — thì
hàng đợi ngừng dài ra; đặt lại 5 giây thì dài lại. Nếu hạ nhịp mà vẫn tăng thì có nguồn phát khác
trong trang.

### Cách sửa

```ts
/** Mỗi lời gọi một signal riêng. Huỷ thật, không chỉ bỏ chờ. */
export async function goi<T>(duong: string, cuaLoi?: AbortSignal): Promise<T> {
  const dau = cuaLoi ? [AbortSignal.timeout(5_000), cuaLoi] : [AbortSignal.timeout(5_000)];
  const r = await fetch(duong, { signal: AbortSignal.any(dau) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json() as Promise<T>;
}
```

Huỷ thật mới trả lại chỗ trong pool, nhưng nó chưa chặn được việc phát quá nhanh. Bỏ nhịp khi
nhịp trước chưa xong:

```ts
let dangBay: Promise<unknown> | null = null;

setInterval(() => {
  if (dangBay) return;                        // nhịp trước chưa xong thì bỏ nhịp này
  dangBay = goi('/api/tong-hop')
    .then(ve, baoLoi)
    .finally(() => { dangBay = null; });      // finally trên fetch, KHÔNG trên race
}, 5_000);
```

### Vì sao cách sửa hiển nhiên lại sai

**Một `AbortSignal.timeout()` dùng chung cho nhiều request.** Đúng hướng, vì `AbortSignal.timeout`
huỷ thật. Sai ở chỗ đồng hồ của signal chạy từ lúc **tạo signal**, không phải từ lúc mỗi request
phát. Đo được, một signal `AbortSignal.timeout(500)` dùng chung cho ba request mỗi cái cần 300ms:

| Request phát ở | Kết quả | Sống được |
|---|---|---|
| 0ms | xong | 300ms |
| 200ms | `TimeoutError` | **300ms** |
| 400ms | `TimeoutError` | **100ms** |

500 − 200 = 300 và 500 − 400 = 100: mỗi request chỉ được phần còn lại của 500ms. Cùng ba thời điểm
ấy nhưng **mỗi request một `AbortSignal.timeout(500)` riêng** thì cả ba đều xong. Signal dùng
chung không phải "timeout cho nhóm", nó là hạn chót của cả chùm tính từ một mốc trong quá khứ.

**Nâng trần từ 5 lên 60 giây.** Người dùng chờ lâu gấp mười hai lần trước khi biết mình thất bại,
còn hàng đợi vẫn dài ra đúng 3 request mỗi phút vì nhịp phát không đổi. Trần thời gian không cấp
thêm chỗ trong pool.

**Thêm retry khi hết giờ.** Mỗi lần thử là một request nữa vào đúng hàng đợi đó, xem `CDH-03-01`.
Endpoint không idempotent thì nó còn tạo dữ liệu trùng, xem `CDH-03-04`.

**Chỉ bỏ nhịp mà không huỷ.** Hàng đợi ngừng dài ra, nhưng sáu chỗ vẫn bị giữ suốt 40 giây mỗi
lượt. Hai bản vá chữa hai chuyện khác nhau và cần cả hai.

### Đánh đổi

- Bỏ nhịp khi nhịp trước chưa xong làm bảng cập nhật thưa đi đúng lúc server chậm. Đó là hành vi
  đúng: server đang không theo kịp thì phát thêm chỉ làm nó chậm hơn.
- `AbortSignal.any` gộp signal hết giờ với signal huỷ của lời gọi, nên nhánh `catch` phải phân
  biệt `TimeoutError` với `AbortError`. Gộp nhầm là rơi đúng vào `CDH-03-02`.
- Huỷ ở client không dừng việc ở server — đo được server vẫn chạy tới cùng. Với `GET` thì chỉ tốn
  tài nguyên; với thao tác ghi thì là `CDH-03-04`.

### Câu đào sâu

- "`Promise.race` còn giữ lại gì ngoài kết nối?" Chỗ hay gãy: chỉ thấy phần kết nối. Nhánh thua
  của race không biến mất: `fetch` vẫn giữ nguyên chuỗi `then` cùng mọi closure nó bắt, và
  `setTimeout` trong `hetGio` không ai `clearTimeout` nên timer sống tới lúc bắn. Với endpoint 40
  giây thì mỗi lượt giữ chỗ 40 giây chứ không phải 5.
- "Vì sao hàng đợi vô hạn không phải do timeout sinh ra?" Chỗ hay gãy: thấy hai thứ đi cùng nhau
  rồi gán nhân quả. Hàng đợi sinh ra khi **tốc độ phát vượt sức thông qua**, mà sức thông qua là 6
  chia cho thời gian server thật sự cần. Trần thời gian chỉ quyết định lúc nào giao diện báo lỗi:
  đặt nhịp phát 60 giây với server 40 giây thì dù trần 1 giây, hàng đợi vẫn không dài ra.

### Nối với

- `CDH-03-01` — hai nửa của cùng một trần 6 kết nối: ở đó sáu chỗ bị giữ có chủ ý, ở đây bị giữ vì
  không ai huỷ.
- `CDH-03-02` — cùng chủ đề huỷ; ở đó `AbortError` bị báo nhầm thành lỗi thật, ở đây nó không bao
  giờ được phát ra vì không ai gọi `abort()`.
- `CDH-03-03` — cùng gốc "một chính sách chung ở tầng dùng chung quyết định số phận mọi chỗ gọi";
  signal dùng chung đúng là hình dạng ấy.
- `CDH-03-10` — cũng là chuyện giới hạn số request đang bay, nhìn từ phía phát thay vì phía huỷ.
- Câu 79 và Câu 98 trong giáo án.

## CDH-03-10: 40 ảnh thu nhỏ phát cùng một mili giây, 33 cái nhận 429, và lưới trống cả 40 ô chứ không phải 33

### Tình huống

Thư viện ảnh nội bộ. Mở một thư mục thì dựng 40 ô thu nhỏ:

```ts
const url = await Promise.all(ds.map((a: AnhThuNho) => layThuNho(a.id)));
```

`layThuNho` gọi `https://anh.noi-bo.vn/thu-nho/{id}.jpg`. Dịch vụ resize giới hạn **8 request
đang xử lý cho mỗi khoá API**, vượt thì trả `429` tức thì, không kèm `Retry-After`. Mỗi ảnh về
mất trung bình **180ms**.

Lưới trống hoàn toàn — không phải 7 ô có ảnh và 33 ô trống, mà **cả 40 ô** trống. Network panel:

- Cột `Protocol` ghi `h2` ở mọi dòng.
- 40 dòng phát trong cùng 4ms.
- 7 dòng `200`, 33 dòng `429`, tất cả xong trong 185ms.

### Câu hỏi

Trình duyệt đã có trần 6 kết nối mỗi origin, vì sao server vẫn thấy 40 request cùng lúc? Bảy ảnh
đã tải xong rồi thì vì sao lưới trống cả 40 ô? Và nếu đặt trần đồng thời thì con số **6** ra từ
đâu, không phải 4 hay 8?

### Thực sự đang xảy ra gì

Hai chế độ hỏng chồng lên nhau, và mỗi cái cần một bản vá riêng.

**Một — trần 6 kết nối chỉ tồn tại trên HTTP/1.1.** Đo được: cùng 40 `fetch` phát cùng lúc, trên
`http/1.1` server thấy tối đa **6** request đồng thời và không có 429 nào; trên `h2` server nhận
cả 40 gần như cùng một thời điểm. HTTP/2 ghép nhiều stream trên một kết nối nên "6 kết nối" không
còn là trần của gì cả. Cột `Protocol` vẫn là chỗ đọc đầu tiên như `CDH-03-01`, nhưng kết luận
ngược hẳn: ở đó `h2` là bản vá, ở đây `h2` là điều kiện để sự cố xảy ra.

**Hai — `Promise.all` reject ngay ở lỗi đầu tiên.** Đo được: `Promise.all` ném ở **4–9ms** với
`HTTP 429`, trong khi bảy response `200` mãi 185ms mới về. Bảy tấm ảnh ấy có thật, tải xong đầy
đủ, và bị vứt — đúng `CDH-03-03`. Reject cũng không huỷ gì: đo được cả 40 request vẫn tới server
sau khi `Promise.all` đã ném.

Về con số 33. Trần gateway là 8 nên phép tính cho 40 − 8 = 32 lượt bị chặn; đo được **33**, tức
chỉ 7 suất được nhận. Chỗ lệch một suất lặp lại ở mọi lần đo nên nó không phải nhiễu. Giả
thuyết gần nhất, **chưa xác nhận**: bộ đếm của gateway tăng trước rồi mới so, nên nó từ chối ngay
khi bộ đếm **chạm** 8 chứ không phải khi vượt 8. Kiểm được bằng cách hạ trần xuống 4 rồi đếm lại —
ra 3 suất thì giả thuyết đúng. Không kết luận nào dưới đây dựa vào con số ấy.

**Vì sao trần đồng thời là 6.** Ba ràng buộc, và 6 là số duy nhất thoả cả ba:

- Phải **dưới 8** — trần của gateway — và còn chừa biên cho request khác của trang đi cùng lúc:
  API, font, ảnh đại diện. Đặt sát 8 là để 429 quay lại ngay khi có thêm bất kỳ request nào khác.
- Phải **không nhỏ hơn 6**: trên HTTP/1.1 trình duyệt đã chặn ở 6, nên đặt pool ở 4 là tự làm
  chậm mình ở mọi môi trường rơi về h1 mà không đổi lại được gì.
- Phải cho thời gian chấp nhận được: ⌈40 / 6⌉ = 7 lượt × 180ms = **1.260ms**.

Ba lựa chọn, cùng 40 ảnh, cùng 180ms mỗi ảnh:

| Cách phát | Tính ra | Đo được | Đỉnh đồng thời ở server | Số 429 |
|---|---|---|---|---|
| Phát hết cùng lúc, `h2` | ~180ms nếu server chịu nổi | 183–185ms | 40 | **33** |
| Pool 6, `h2` | 7 × 180 = 1.260ms | 1.289–1.297ms | 6 | **0** |
| Tuần tự, `h2` | 40 × 180 = 7.200ms | 7.328–7.368ms | 1 | 0 |
| Phát hết cùng lúc, `http/1.1` | 7 × 180 = 1.260ms | 1.283–1.291ms | **6** | 0 |

Tuần tự chậm hơn pool 6 đúng **5,7 lần** (7.349 / 1.293). Pool 6 chậm hơn "phát hết cùng lúc" bảy
lần — nhưng "phát hết cùng lúc" không chạy được, nên phép so sánh có nghĩa là 1,3 giây với 7,3
giây.

### Cách chứng minh

**1. Đọc cột `Protocol` trước.** `http/1.1` thì server không thể thấy quá 6 cùng lúc, nên 429 phải
đến từ một luật khác — theo phút, theo IP dùng chung, theo khoá — và cả chẩn đoán này sai. `h2`
thì bao nhiêu request cũng ra cùng lúc.

**2. Đếm đồng thời ở server, đừng đếm tổng số request.** Tổng vẫn là 40 ở cả bốn cách phát; thứ
phân biệt chúng là **đỉnh đồng thời**, và cột ấy trong bảng trên ra bốn giá trị khác hẳn nhau.

**3. Tách hai chế độ hỏng bằng một lần đổi.** Đổi `Promise.all` sang `Promise.allSettled` rồi chạy
lại: lưới hiện 7 ảnh và 33 ô lỗi. Đó là xác nhận có **hai** nguyên nhân độc lập — một cái làm mất
33 ảnh, một cái làm mất nốt 7 ảnh còn lại. Nếu sau khi đổi mà lưới vẫn trống cả 40 thì nguyên
nhân thứ hai nằm chỗ khác.

**4. Đọc thân của 429.** Có `Retry-After` thì chờ đúng số ấy; không có thì phải tự đặt backoff và
phải hỏi nhà cung cấp trần thật là bao nhiêu, đừng suy từ số 429 đếm được.

### Cách sửa

```ts
/** Pool trượt: luôn có đúng `tran` lời gọi đang bay, xong cái nào thì lấy cái kế tiếp. */
export async function chayCoTran<T, R>(
  ds: readonly T[], tran: number, lam: (x: T, i: number) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const ra = new Array<PromiseSettledResult<R>>(ds.length);
  let ke = 0;
  const motLuong = async (): Promise<void> => {
    while (ke < ds.length) {
      const i = ke++;
      try { ra[i] = { status: 'fulfilled', value: await lam(ds[i], i) }; }
      catch (loi) { ra[i] = { status: 'rejected', reason: loi }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(tran, ds.length) }, motLuong));
  return ra;
}

// 6: dưới trần 8 của gateway, và không dưới trần 6 mà HTTP/1.1 vốn đã áp
const ket = await chayCoTran<AnhThuNho, string>(
  ds, CAU_HINH.tranAnhDongThoi, a => layThuNho(a.id));
```

Mỗi ô tự chịu số phận của mình, không ô nào kéo ô khác xuống:

```ts
type OAnh =
  | { trangThai: 'xong'; url: string }
  | { trangThai: 'loi'; lyDo: string };

const oAnh: OAnh[] = ket.map((k: PromiseSettledResult<string>): OAnh =>
  k.status === 'fulfilled'
    ? { trangThai: 'xong', url: k.value }
    : { trangThai: 'loi', lyDo: String(k.reason) });
```

### Vì sao cách sửa hiển nhiên lại sai

**Đổi sang `allSettled` rồi dừng ở đó.** Lưới hết trống trơn, nhưng đo được vẫn 33 ô lỗi. Bạn đổi
"trống 40 ô" lấy "trống 33 ô", và mất luôn dấu hiệu rõ nhất của sự cố. `allSettled` là chỗ **hiển
thị**, giới hạn đồng thời mới là chỗ **sửa**; cần cả hai.

**Phát tuần tự cho an toàn.** Đo được 7.328–7.368ms so với 1.289–1.297ms — chậm **5,7 lần**, và
vẫn chưa chắc an toàn: nếu trần của gateway tính theo số request **mỗi phút** chứ không theo số
đang xử lý thì tuần tự cũng vượt. Tuần tự chính là trần đồng thời bằng 1, tức cùng một họ bản vá
đặt ở giá trị tệ nhất của nó.

**Retry ngay khi gặp 429.** Không có `Retry-After` thì retry tức thì lại đẩy request vào đúng lúc
gateway đang quá tải, và 40 hoá 80. Phải có backoff, và phải **giảm** trần đồng thời khi gặp 429
chứ không giữ nguyên.

**Dựa vào trần 6 kết nối của trình duyệt.** Đo được nó chỉ tồn tại trên HTTP/1.1. Bật HTTP/2 ở
tầng edge — việc mọi CDN đã làm từ lâu — là xoá cái trần ngầm mà mã của bạn đang dựa vào mà không
biết mình dựa vào. Đây là chế độ hỏng xuất hiện **sau** một thay đổi hạ tầng mà frontend không
được báo, và nó sẽ được báo cáo là "tự nhiên hỏng".

### Đánh đổi

- Trần 6 gắn cứng trong mã sẽ sai ngay khi gateway đổi trần. Con số phải đến từ cấu hình và phải
  có một dòng ghi rõ nó lấy từ đâu — thiếu dòng đó thì người sau sẽ chỉnh nó bằng cảm giác.
- Pool trượt làm thứ tự **hoàn tất** không còn là thứ tự trong danh sách, nên ảnh hiện lộn xộn.
  Muốn hiện đúng thứ tự thì phải giữ chỗ sẵn, và như vậy mất một phần cảm giác nhanh.
- Giới hạn đồng thời ở client không thay được giới hạn ở server. Hai tab cùng mở là gấp đôi, và
  không client nào biết client khác đang phát bao nhiêu.

### Câu đào sâu

- "Không biết trần của gateway thì tính trần đồng thời đúng bằng cách nào?" Chỗ hay gãy: chọn một
  số theo cảm giác rồi để đó mãi. Đo: tăng dần trần, đọc đồng thời tỉ lệ 429 và tổng thời gian.
  Tổng thời gian giảm gần theo 1/K cho tới lúc chạm trần server, rồi 429 xuất hiện — điểm gãy đó
  là trần thật. Phải đo ở giờ cao điểm, vì nhiều gateway tính trần theo tài nguyên còn trống.
- "40 request trên `h2` có thật sự song song không hay chỉ trông như vậy?" Chỗ hay gãy: nghĩ h2 gỡ
  mọi giới hạn. Server công bố `SETTINGS_MAX_CONCURRENT_STREAMS`, vượt số đó thì stream xếp hàng ở
  tầng giao thức và trông y hệt "đang bay" trong Network. Ở đây đo được server nhận cả 40 gần như
  cùng lúc nên trần stream lớn hơn 40; gặp server đặt trần 20 thì cả bảng số trên phải đo lại.

### Nối với

- `CDH-03-01` — cùng đọc cột `Protocol` trước tiên, kết luận ngược nhau: ở đó `h2` gỡ nghẽn, ở đây
  `h2` là điều kiện để nghẽn xảy ra.
- `CDH-03-03` — cùng chuyện `Promise.all` vứt kết quả đã về; ở đó một endpoint lỗi làm trống tám ô,
  ở đây 33 cái lỗi làm trống cả 40.
- `CDH-03-09` — mặt kia của cùng một trần: ở đó request đang bay không được huỷ nên dồn lại, ở đây
  chúng được phát ra quá nhanh ngay từ đầu.
- Câu 89 và Câu 103 trong giáo án.

## CDH-03-11: Hai tab cùng một phiếu, tab lưu sau xoá sạch ba thay đổi của tab kia, và cả hai lần lưu đều trả 200

### Tình huống

Phiếu nhập kho, biểu mẫu **18 trường**. Trang tải bằng `GET /api/phieu/{id}` và lưu bằng `PUT`
với cả object:

```ts
const luu = async (id: string, banGoc: Phieu, daSua: Partial<Phieu>) => {
  await fetch(`/api/phieu/${id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...banGoc, ...daSua }),        // gửi đủ 18 trường
  });
};
```

13:50 hai tab cùng tải một phiếu. 14:02 tab A sửa 3 trường rồi lưu, nhận 200. 14:05 tab B sửa 2
trường **khác** rồi lưu, cũng nhận 200. Mở lại phiếu: 2 trường của B đúng, **3 trường của A quay
về giá trị lúc 13:50**. Không cảnh báo, không log lỗi, và người của tab A chỉ biết khi đối chiếu
chứng từ giấy ba ngày sau.

Bật `If-Match` ở chế độ **chỉ ghi log, không từ chối** trong 7 ngày:

- 8.140 lượt `PUT`;
- **63** lượt có `ETag` client gửi lên khác `ETag` hiện tại của bản ghi, tức **0,77%**;
- trong 63 lượt ấy: **29** lượt hai bên sửa các trường hoàn toàn khác nhau, **34** lượt có ít nhất
  một trường trùng.

### Câu hỏi

Cả hai `PUT` đều 200 thì server lấy đâu ra thông tin để biết cái sau đang ghi đè cái trước? Vì sao
"chỉ gửi trường đã đổi" cứu được 29 lượt mà không cứu được 34 lượt kia, và vì sao 34/63 lại cao
hơn hẳn con số một mô hình ngẫu nhiên cho ra? Và làm cách nào đo được tỉ lệ va chạm **trước** khi
bật cơ chế chặn?

### Thực sự đang xảy ra gì

Tab B gửi đủ 18 trường, trong đó 16 trường mang giá trị **lúc 13:50**. Với server, một `PUT` nghĩa
là "trạng thái cuối phải bằng đúng thế này"; nó không có cách nào phân biệt "tôi không đổi trường
này" với "tôi cố ý đặt trường này về giá trị đó". Ba trường A vừa sửa nằm trong 16 trường ấy nên
chúng bị ghi đè bằng giá trị cũ. Server làm đúng hợp đồng của `PUT` — thứ thiếu là **client chưa
nói nó đang dựa trên bản nào**.

Đo được trên hai tab thật trong một Chrome:

| Cách lưu | A nhận | B nhận | Sửa của A | Sửa của B |
|---|---|---|---|---|
| `PUT` cả object, hai bên sửa trường **khác nhau** | 200 | 200 | **mất** | còn |
| `PUT` cả object, hai bên sửa **cùng** một trường | 200 | 200 | **mất** | còn |
| `PATCH` chỉ trường đã đổi, trường **khác nhau** | 200 | 200 | còn | còn |
| `PATCH` chỉ trường đã đổi, **cùng** một trường | 200 | 200 | **mất** | còn |
| `PUT` kèm `If-Match`, trường **khác nhau** | 200 | **412** | còn | bị chặn |
| `PUT` kèm `If-Match`, **cùng** một trường | 200 | **412** | còn | bị chặn |

Ba dòng đầu giải thích 29 so với 34: `PATCH` cứu đúng những lượt không giao nhau. Hai dòng cuối là
chỗ `If-Match` khác hẳn — nó không cần biết trường nào đổi, nó chỉ hỏi "bản anh dựa vào còn là bản
mới nhất không", nên nó chặn được cả hai loại. Và giá phải trả nằm ngay ở dòng thứ năm: nó chặn
**cả** trường hợp lẽ ra gộp được.

Về con số 54,0%. Mô hình "A chọn ngẫu nhiên đều 3 trong 18 trường, B chọn 2 trong 18" cho xác suất
hai bên không giao nhau là C(15,2) / C(18,2) = 105 / 153 = 68,6%, tức 31,4% va chạm. Đo được
34 / 63 = **54,0%**, tức cao hơn mô hình 1,7 lần. Đừng đọc chỗ chênh ấy thành sai số: hai người
mở cùng một phiếu thường mở vì cùng một lý do nên họ sửa cùng chỗ. Mô hình ngẫu nhiên đều là **cận
dưới** của tỉ lệ va chạm thật, không phải ước lượng của nó.

### Cách chứng minh

**1. Bật `If-Match` ở chế độ chỉ ghi log.** Server so `ETag`, ghi nhận chỗ lệch, nhưng vẫn cho
ghi. Đây là cách duy nhất đo được tỉ lệ va chạm trước khi đổi hành vi, và 63/8.140 là số đo chứ
không phải suy từ số khiếu nại — khiếu nại chỉ đếm được những lần có người phát hiện ra.

**2. So hai lần ghi liên tiếp theo từng trường.** Với mỗi cặp `PUT` cách nhau dưới N phút trên
cùng bản ghi, lấy tập trường đã đổi của mỗi bên rồi giao lại. Giao rỗng thì `PATCH` cứu được, giao
khác rỗng thì không. Đó là cách ra 29 và 34, và là bước phân định giữa hai bản vá.

**3. Đọc `ETag` thật của môi trường mình.** `If-Match` dùng **so sánh mạnh**, nên một `ETag` yếu —
dạng `W/"..."` — không bao giờ khớp và mọi `PUT` sẽ trả 412. Nhiều tầng proxy tự làm yếu `ETag`
khi bật nén. Kiểm bằng `curl -I` qua đúng đường mà trình duyệt đi, trước khi tin bất kỳ con số nào
ở trên.

**4. Tái hiện bằng hai tab thật, không bằng hai lời gọi.** Hai `fetch` trong cùng một tab dùng
chung bộ nhớ và chung cache, nên chúng tái hiện một chế độ hỏng khác — `CDH-03-08`. Phải là hai
tab tải hai lần riêng biệt thì `banGoc` mới thật sự là hai ảnh chụp khác nhau.

### Cách sửa

```ts
// rút gọn còn 4 trong 18 trường của biểu mẫu
type Phieu = { maKho: string; nguoiGiao: string; ghiChu: string; soLuong: number };
type KetQuaLuu =
  | { loai: 'xong'; etagMoi: string }
  | { loai: 'va-cham'; banCuaHo: Phieu; etagMoi: string };

async function luuCoDieuKien(id: string, ban: Phieu, etag: string): Promise<KetQuaLuu> {
  const r = await fetch(`/api/phieu/${id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'if-match': etag },
    body: JSON.stringify(ban),
  });
  if (r.status === 412) {
    const lai = await fetch(`/api/phieu/${id}`);
    return { loai: 'va-cham', banCuaHo: await lai.json() as Phieu,
             etagMoi: lai.headers.get('etag') ?? '' };
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return { loai: 'xong', etagMoi: r.headers.get('etag') ?? '' };
}
```

412 là chỗ **bắt đầu** xử lý chứ không phải chỗ kết thúc. Gộp được thì gộp, không gộp được thì
hỏi — nhưng không bao giờ vứt thứ người dùng vừa gõ:

```ts
/** Trường chỉ một bên đổi thì lấy bên đó; trường cả hai cùng đổi thì để người dùng chọn. */
function gop(goc: Phieu, cuaToi: Phieu, cuaHo: Phieu): { ra: Phieu; canHoi: (keyof Phieu)[] } {
  const ra: Phieu = { ...cuaHo };
  const canHoi: (keyof Phieu)[] = [];
  for (const k of Object.keys(goc) as (keyof Phieu)[]) {
    const toiDoi = cuaToi[k] !== goc[k];
    const hoDoi = cuaHo[k] !== goc[k];
    if (toiDoi && hoDoi) canHoi.push(k);
    else if (toiDoi) Object.assign(ra, { [k]: cuaToi[k] });
  }
  return { ra, canHoi };
}

const kq = await luuCoDieuKien(id, banHienTai, etagDaTai);
if (kq.loai === 'va-cham') hienHopGop(gop(banGoc, banHienTai, kq.banCuaHo), kq.etagMoi);
```

### Vì sao cách sửa hiển nhiên lại sai

**Chỉ gửi trường đã đổi.** Đo được nó cứu 29 trong 63 lượt và bỏ lọt 34 — đúng những lượt hai bên
đụng cùng một trường, mà đó lại là **đa số** ở hiện trường. Nó còn che mất vấn đề: 54% còn lại vẫn
im lặng y như cũ, nên nhìn vào số khiếu nại bạn sẽ tưởng đã sửa xong. `PATCH` là bản vá đúng cho
việc giảm kích thước request, không phải cho việc phát hiện va chạm.

**Khoá bản ghi khi có người mở.** Đổi một lỗi mất dữ liệu lấy một lỗi kẹt: tab đóng đột ngột, máy
sập, người đi họp — khoá vẫn còn đó. Rồi phải thêm hạn khoá, thêm cách cướp khoá, rồi phải xử đúng
trường hợp hai người cùng cướp. `If-Match` không để lại trạng thái nào phải dọn.

**Dùng dấu thời gian sửa cuối thay `ETag`.** Cột `updated_at` thường có độ phân giải giây, nên hai
lần ghi trong cùng một giây không phân biệt được; và đồng hồ giữa các node ứng dụng không bảo đảm
đơn điệu. Phiên bản phải là số tăng do một nguồn duy nhất phát, hoặc là băm của nội dung.

**Bắt 412 rồi tự tải lại và ghi đè.** Chỗ hay hỏng nhất khi triển khai `If-Match`: nhận 412, `GET`
lại để lấy `ETag` mới, rồi `PUT` lại kèm `ETag` ấy. Như vậy là biến cơ chế phát hiện va chạm thành
một vòng retry tự động ghi đè — đúng chế độ hỏng ban đầu, chỉ tốn thêm một vòng round-trip.

### Đánh đổi

- `If-Match` chặn cả những lượt lẽ ra gộp được — dòng thứ năm của bảng trả 412 dù hai bên sửa
  trường khác nhau. Giá đó chỉ chấp nhận được khi có bước gộp; thiếu bước gộp thì bạn vừa đổi 63
  lượt mất dữ liệu lấy 63 lượt người dùng phải gõ lại.
- Server phải sinh `ETag` ổn định và giữ nguyên nó qua mọi tầng nén, proxy và CDN. Thêm một tầng
  là thêm một chỗ `ETag` có thể bị làm yếu hoặc bị bỏ đi.
- Bước gộp cần đủ ba bản: bản gốc lúc tải, bản của mình, bản của server. Client phải giữ `banGoc`
  suốt phiên sửa, và phải đúng là bản đã tải chứ không phải bản đã qua một lần refetch nào đó —
  giữ nhầm thì rơi vào `CDH-03-08`.

### Câu đào sâu

- "`If-Match: *` có dùng được không?" Chỗ hay gãy: thấy dấu sao thì đọc thành "khớp bản nào cũng
  được, cứ kiểm cho chắc". `*` chỉ kiểm bản ghi **có tồn tại** hay không — nó chặn được việc vô
  tình tạo mới, không chặn được ghi đè. Thứ cần ở đây là `ETag` cụ thể của bản đã tải.
- "Server không có `ETag` thì bày một trường `phienBan` trong thân có tương đương không?" Chỗ hay
  gãy: nghĩ hai cái như nhau vì cùng là một con số. Tương đương về cơ chế, khác về chỗ đặt:
  `phienBan` trong thân đi qua tầng ứng dụng nên proxy và cache HTTP không thấy nó, còn `If-Match`
  là chuẩn nên hạ tầng hiểu và có thể can thiệp — vừa là điểm mạnh vừa là chỗ hỏng, xem bước 3
  phần chứng minh.
- "Hai tab của **cùng một người** thì khác gì hai người?" Chỗ hay gãy: nghĩ cùng người thì đồng bộ
  được ở client rồi khỏi cần gì thêm. Trên đường truyền không khác gì cả: hai phiên, hai ảnh chụp,
  hai lần ghi. Đồng bộ giữa các tab là bản vá ở tầng khác và nó không thay được kiểm soát tương
  tranh trên đường truyền, vì nó không bảo vệ được khi hai phiên nằm ở hai máy.

### Nối với

- `CDH-03-04` — mặt còn lại của "hai lần ghi": ở đó một người bấm hai lần và tạo hai bản ghi, ở
  đây hai phiên song song làm một bản ghi mất nội dung. Câu 114 giáo án là trường hợp thứ nhất.
- `CDH-03-08` — cùng luật "chỉ được ghi đè thứ cũ hơn mình"; ở đó so phiên bản trong cache của
  trang, ở đây so `ETag` trên đường truyền.
- `CDH-03-06` — cũng là phiên bản đi kèm dữ liệu, nhưng ở đó nó nằm trong tên cache.
- Câu 115 và Câu 58 trong giáo án. Câu 115 hỏi **cơ chế phát hiện** conflict; ở đây cơ chế ấy có
  sẵn trong HTTP từ lâu mà dữ liệu vẫn mất, vì client không nói nó đang dựa trên bản nào.
