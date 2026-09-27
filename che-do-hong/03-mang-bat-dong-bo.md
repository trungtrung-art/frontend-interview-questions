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
nối, Stalled 0,2ms. Nếu chưa bật được ngay thì đặt trần số long-poll đồng thời ở **2**, để lại 4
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
- HTTP/2 xoá giới hạn 6 nhưng dựng lên một giới hạn khác ở chỗ khác — số stream đồng thời do
  server công bố — và nó nằm ngoài tầm với của frontend, phải hỏi đội hạ tầng con số thật.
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

Đổi kiểu trước, đổi hàm sau. Mỗi thẻ mang đúng ba trạng thái và không trạng thái nào mượn hình
của trạng thái kia:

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
được hiện trần trụi khi **đủ tám thẻ** ở trạng thái `co-du-lieu`; thiếu thẻ nào thì nó phải mang
nhãn đi kèm — "4.390 / thiếu 1 kênh" — chứ không hiện một con số trông như đã đủ.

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

- Idempotency key buộc server có chỗ lưu khoá và một chính sách TTL: TTL ngắn thì retry muộn lọt
  lưới, TTL dài thì giữ lại cả kết quả đã cũ.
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
- `CDH-03-01` — retry tự động cũng làm đầy hàng đợi sáu kết nối; hai chế độ hỏng này thường đi
  cùng nhau.
- `CDH-03-03` — cùng gốc: một chính sách chung áp cho nhiều request khác bản chất.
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
mà hàm khoá đang dùng. Hai tầng cùng ghép bằng một ký tự là công thức chắc chắn cho va chạm.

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
- Câu 61 và Câu 62 trong giáo án.
