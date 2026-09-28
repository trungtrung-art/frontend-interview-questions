# Chế độ hỏng — Realtime và nhiều tab

Mảng 6 của 7. Xem [README](./README.md) để biết khuôn câu và cách dùng.

---

## CDH-06-01: Hai tab đồng bộ im lặng, ba tab thì một cú bấm sinh 36.000 tin trong 342ms, và bản vá "bỏ tin của chính mình" lọc đúng 0 tin

### Tình huống

Thanh bộ lọc của bảng đơn hàng phải giống nhau ở mọi tab đang mở. Module đồng bộ được import một
lần ở tầng cao nhất:

```ts
// dongBoBoLoc.ts
type BoLoc = { tuKhoa: string; trang: number };

const kenh = new BroadcastChannel('dong-bo-bo-loc');
let boLoc: BoLoc = { tuKhoa: '', trang: 1 };

export function datBoLoc(moi: BoLoc) {
  boLoc = moi;
  kenh.postMessage(boLoc);          // mọi thay đổi đều phát đi
  veLai();
}

kenh.onmessage = (ev: MessageEvent<BoLoc>) => {
  datBoLoc(ev.data);                // nhận tin thì cập nhật — mà cập nhật lại phát đi
};
```

Chạy sáu tháng không ai báo gì; người dùng nào cũng mở hai tab. Tuần này một nhóm bắt đầu mở ba
tab: gõ một ký tự vào ô lọc là quạt rú lên, mà tab vẫn bấm được, vẫn cuộn được, không có cái "treo"
nào để chụp ảnh gửi đi.

Đo thật, Chrome 153 headless, mỗi tab một renderer riêng, cùng origin. Trần an toàn 3.000 tin mỗi
tab — không có trần thì không đọc được số đếm. Ba lượt mỗi dòng, ba lượt trùng nhau từng con số:

| Số tab | `phát` | `nhận` | `nhận`/`phát` | Số tin theo đời 1→8 | Đời 12 |
|---|---|---|---|---|---|
| 2 | 6.000 | 6.000 | 1 | 1, 1, 1, 1, 1, 1, 1, 1 | 1 |
| 3 | 9.000 | 18.000 | 2 | 2, 4, 8, 16, 32, 64, 128, 256 | 4.096 |
| 4 | 12.000 | 36.000 | 3 | 3, 9, 27, 81, 243, 729, 2.187, 6.561 | trần cắt từ đời 9 |

"Đời" là số chặng: cú bấm sinh tin đời 1; tab nhận tin đời *g* thì phát tiếp một tin đời *g*+1.

### Câu hỏi

Con số nào phân định hai tab với ba tab — và ở hai tab vòng lặp có **dừng** không, hay chỉ là không
lớn lên? Vì sao bản vá "gắn id tab vào tin rồi bỏ qua tin của chính mình" lọc được đúng 0 tin,
trong khi nó lại vô tình chữa được một biến thể khác của cùng lỗi này? Và khi ba tab đang nổ thì
cái gì hết trước — CPU, bộ nhớ, hay luồng chính?

### Thực sự đang xảy ra gì

Gọi Đ là số điểm cuối. Mỗi tin một điểm cuối nhận sinh đúng một tin nó phát, và mỗi tin nó phát đến
đúng **Đ − 1** điểm cuối khác. Hệ số nhân là **Đ − 1**, số tin ở đời *g* là (Đ − 1)^*g*. Đo khớp
không lệch một tin: 2^12 = 4.096 ở ba tab, 3^8 = 6.561 ở bốn tab.

Ngưỡng là chỗ Đ − 1 vượt 1, tức Đ = 3 — nhưng dưới ngưỡng không phải là không có vòng lặp. Ở Đ = 2
chuỗi chạy 1, 1, 1, 1… mãi mãi, đúng một tin bay tại mỗi thời điểm, không bao giờ dừng: trần 6.000
cho 12.000 tin trong 555–1.315ms, tức **9.100–21.600 tin mỗi giây**, mỗi chặng 46–110µs. Giá trị
trạng thái không đổi qua từng chặng nên màn hình đứng yên — "hai tab chạy đúng" là *nhìn* thấy đúng.

Bảng tách phần, trần 6.000 tin mỗi tab:

| Số tab | `phát` | `nhận` | `nhận` − `phát` | Tin bị trần chặn | Tỉ lệ chặn | (Đ−2)/(Đ−1) |
|---|---|---|---|---|---|---|
| 2 | 12.000 | 12.000 | 0 | 1 | 0,008% | 0 |
| 3 | 18.000 | 36.000 | 18.000 | 18.001 | 50,003% | 1/2 |
| 4 | 24.000 | 72.000 | 48.000 | 48.001 | 66,668% | 2/3 |

Ba tab tiêu hết 36.000 tin ấy trong 342ms, 219ms và 283ms qua ba lượt; bốn tab, 72.000 tin trong
667ms, 726ms và 652ms.

Một tab chỉ đẩy đi được một tin cho mỗi tin nó nhận, mà nó nhận (Đ − 1) tin cho mỗi tin nó phát —
nó phải phát nhanh gấp (Đ − 1) lần chính nó, bất khả khi Đ ≥ 3. Phần dư (Đ − 2)/(Đ − 1) nằm lại
trong hàng đợi, và cột "chặn" đo đúng phần dư ấy. Sai lệch đúng một tin: tin đầu do người dùng gõ.

Cái vỡ trước là **hàng đợi**, không phải luồng chính: nửa tới hai phần ba số tin nhận được không
đẩy đi nổi, nên hàng đợi dài ra mãi và bộ nhớ đi theo. CPU là hệ quả — `TaskDuration` cộng dồn
999–1.113ms ở bốn tab trên 652–726ms tường, khoảng 1,5 lõi, khi trần đã chặn hai phần ba số tin.
Luồng chính thì **không** bị đói: chuỗi `setTimeout(0)` chạy suốt lượt đo cho khe hở lớn nhất
**5,3–5,5ms** ở tab đang hiện, giống nhau qua cả chín lượt với hai, ba và bốn tab. Chrome vẫn xen
kẽ task timer với task tin nhắn — nên không có cái "treo" nào để chụp.

Tab nền không được tha: ba tab ẩn ở lượt bốn tab vẫn nhận đủ 18.000 tin mỗi tab. Cái bị bóp ga là
timer — khe hở `setTimeout` ở tab ẩn đo được **992–1.001ms** với 1–2 nhịp mỗi lượt, và
`requestAnimationFrame` **không chạy lần nào**. Tin chạy hết tốc, phần đo được lại bị bóp, nên mọi
phép đo dựa vào rAF hay timer ở tab nền đều mù.

### Cách chứng minh

**1. Đếm `phát` và `nhận` từng tab rồi kiểm `nhận` = `phát` × (Đ − 1).** Hai biến đếm, không cần
dụng cụ. Đúng đẳng thức thì mỗi tin nhận sinh đúng một tin phát — đường nhận đang phát lại. `nhận`
lớn hơn thế thì có nguồn phát thứ hai, tìm chỗ khác.

**2. Đánh số đời vào tin.** Gắn `doi: ev.data.doi + 1` rồi đếm theo đời. Đây là phép phân định tách
"người ở tab khác cũng đang gõ" khỏi "vòng lặp": người dùng gõ chỉ sinh đời 1. Đời 2 có (Đ − 1)²
tin là bằng chứng tin do *nhận tin* sinh ra.

**3. Mở đúng ba tab, không phải hai.** Ở hai tab đẳng thức vẫn đúng và vòng lặp vẫn chạy, chỉ là
biểu đồ CPU không nhô lên. Hai tab **không** phải kết quả âm — nó là cùng một lỗi ở hệ số nhân 1.

**4. Đếm số tin bộ lọc id loại được, trước khi tin nó là bộ lọc.** Xem mục dưới.

### Cách sửa

Tách hai đường vào: đường người dùng phát tin, đường nhận tin không bao giờ phát. Không có cờ nào
để quên tắt:

```ts
const kenh = new BroadcastChannel('dong-bo-bo-loc');
let boLoc: BoLoc = { tuKhoa: '', trang: 1 };
let pb = 0;                                      // phiên bản, chỉ tăng ở đường người dùng

/** Áp trạng thái. Không phát. Cả hai đường đều đi qua đây. */
function apDung(moi: BoLoc) { boLoc = moi; veLai(); }

/** Đường người dùng — chỗ DUY NHẤT gọi postMessage. */
export function datTuNguoiDung(moi: BoLoc) {
  apDung(moi);
  kenh.postMessage({ pb: ++pb, boLoc: moi });
}

/** Đường nhận tin — không gọi lại datTuNguoiDung. */
kenh.onmessage = (ev: MessageEvent<{ pb: number; boLoc: BoLoc }>) => {
  if (ev.data.pb <= pb) return;                  // chốt chặn thứ hai, xem bảng dưới
  pb = ev.data.pb;
  apDung(ev.data.boLoc);
};
```

Bảng so, cùng một kịch bản, ba lượt mỗi dòng, ba lượt trùng khít:

| Cách làm | `phát` | `nhận` | Số đời | Ở bốn tab |
|---|---|---|---|---|
| Bản hỏng | không dừng | không dừng | không dừng | 12.000 / 36.000 rồi trần cắt |
| Gắn id tab, bỏ tin của mình | không dừng | không dừng | không dừng | trùng khít bản hỏng |
| `===` trên object dựng mới | không dừng | không dừng | không dừng | trùng khít bản hỏng |
| So giá trị vô hướng | Đ | Đ(Đ−1) | 2 | 4 / 12 |
| Bỏ tin không mới hơn (`pb`) | Đ | Đ(Đ−1) | 2 | 4 / 12 |
| **Đường nhận không phát lại** | **1** | **Đ − 1** | **1** | **1 / 3** |

Chốt `pb` không thay cho phép tách hai đường — nó **giới hạn thiệt hại** nếu một lần refactor sau
lỡ gọi lại `datTuNguoiDung` từ trong handler. Đo riêng, chốt `pb` một mình với đường nhận vẫn phát
lại: cắt vòng ở đời 2, bỏ đúng (Đ − 1)² tin cũ — 9 tin ở bốn tab. Bậc hai của Đ thay vì luỹ thừa
của Đ, và nó đứng vững cả khi phép so bằng nhau hỏng.

### Vì sao cách sửa hiển nhiên lại sai

**Gắn id tab vào tin rồi bỏ qua tin của chính mình.** Lọc được **0 tin trên 18.000 tin nhận**, mọi
số đếm trùng khít bản chưa vá, qua ba lượt ở hai và ba tab. `BroadcastChannel` không gửi lại cho
**object** đã phát, nên với mỗi tab một kênh, id người phát không bao giờ bằng id người nhận.

Nhưng "không gửi lại cho người phát" đúng ở mức object, không đúng ở mức tab. Đo: tin phát từ kênh
`a` thì `a` nhận **0**, kênh `b` khác **trong cùng tab** nhận **1**, tab khác nhận **1**. Đơn vị
đếm là **số object `BroadcastChannel`**, không phải số tab:

| Cấu hình | Điểm cuối | Số tin theo đời |
|---|---|---|
| 1 tab, 1 kênh | 1 | không có tin nào |
| 1 tab, 2 kênh | 2 | 1, 1, 1, 1… |
| 2 tab, 1 kênh | 2 | 1, 1, 1, 1… |
| 1 tab, 3 kênh | 3 | 2, 4, 8, 16… |
| 3 tab, 1 kênh | 3 | 2, 4, 8, 16… |
| **2 tab, 2 kênh** | **4** | **3, 9, 27, 81, 243, 729, 2.187, 6.561** |

Dòng cuối là React Strict Mode: effect mount hai lần nên mỗi tab có hai kênh sống, và **hai tab ở
máy dev nổ đúng như bốn tab ở production**. Bộ lọc id *có* chặn được ca này — hai bản sao cùng tab
thì cùng id — nên nó vá đúng biến thể dev mà không đụng tới nguyên nhân: máy dev im, đẩy lên
production, ba tab vẫn nổ. Cùng cái bẫy "chỉ ở máy dev" với `CDH-01-04`.

**Chỉ phát khi trạng thái thật sự đổi.** Hỏng hay không hoàn toàn nằm ở phép so. `moi === trangThai`
trên object dựng mới mỗi lần nhận — đúng thứ `{ ...s, tuKhoa }` sinh ra — lọc **0 tin**, số đếm
trùng khít bản hỏng. So trên giá trị vô hướng thì cắt ở đời 2, còn 4 phát và 12 nhận ở bốn tab.
Chênh giữa "hết hẳn" và "y nguyên" là một dấu `===` đặt sai chỗ, không có lỗi nào bắn ra.

**Debounce đường phát.** Cửa 50ms, đo 4 giây, ba lượt trùng khít: bốn tab cho 14 phát và 42 nhận,
tích luỹ từng giây là đường **thẳng** — 2, 6, 10, 14 — không có dấu hiệu dừng ở giây thứ tư.
Debounce đổi luỹ thừa thành tuyến tính vì nó gộp (26 lần gộp ở bốn tab), nhưng **không cắt vòng
lặp**: tốc độ đứng lại ở Đ(Đ − 1) tin mỗi cửa, mãi mãi. Nhịp đo được còn là ~1 tin/tab/giây chứ
không phải 20, vì tab ẩn bóp ga `setTimeout` về 1 giây — cửa 50ms ở tab nền không tồn tại. Bạn đổi
một lỗi tái hiện được trong 300ms lấy một dòng rỉ vĩnh viễn dưới ngưỡng ai để ý.

### Đánh đổi

- Tin đi qua **structured clone**, và chỗ mất mát duy nhất là chỗ im lặng. Method nằm **trên
  object** thì `postMessage` ném `DataCloneError` ngay. Method nằm **trên prototype** thì không ném
  gì: instance của class tới nơi thành object trơn, prototype về `Object.prototype`, method và
  trường `#private` biến mất. Lỗi nổ ở **tab nhận**, dạng `boLoc.apDung is not a function` — cách
  chỗ sai một tab.

| Gửi đi | Kết quả |
|---|---|
| hàm, object có method riêng `{ chao(){} }`, `Proxy`, `Symbol`, node DOM | `DataCloneError` ngay lúc `postMessage` |
| **instance của class có method** | **qua lọt, thành object trơn, method mất, không lỗi** |
| **trường `#private`** | **mất im lặng** |
| `Error`/`TypeError` | qua lọt, giữ đúng lớp |
| `Map`, `Set`, `Date`, `RegExp`, `BigInt`, tham chiếu vòng | qua lọt nguyên vẹn |
| getter enumerable | qua lọt, thành **giá trị** đã tính một lần |
| `{ a: undefined, b: 1 }` | qua lọt, **giữ** cả khoá `a` — khác `JSON.stringify` |

- Chỉ gửi dữ liệu trơn: `type BoLoc = { tuKhoa: string; trang: number }` qua được ranh giới tab,
  một class thì không, dù TypeScript gật đầu ở cả hai đầu.
- Biến thể dùng **cờ** `dangApDung` quanh lời gọi hở ngay khi `apDung` thành async và có `await` ở
  giữa. Hai hàm tách rời thì không có cờ để hở.
- `pb` là bộ đếm cục bộ của tab, không phải phiên bản của server: nó chặn vòng lặp nhưng **không**
  giải được hai tab cùng ghi một tài nguyên.

### Câu đào sâu

- "Đặt trần cứng, quá 1.000 tin mỗi giây thì ngắt kênh — được không?" Chỗ hay gãy: thấy trần chặn
  được nổ nên tưởng là chữa. Trần biến lỗi thành mất đồng bộ im lặng — ngắt xong hai tab hiển thị
  khác nhau và không ai biết. Nó là dụng cụ **đo**, chính nó cho ra cột "chặn" ở trên.
- "Đóng bớt một tab giữa lúc đang nổ thì tự khỏi chứ?" Chỗ hay gãy: nghĩ từ ba về hai là hết. Hết
  nổ thật, nhưng hàng đợi đã dồn vẫn phải rút hết và vòng lặp **vẫn chạy** với hai tab còn lại, chỉ
  là phẳng. Hỏi tiếp: đo gì để phân biệt "đã sửa" với "đã về hệ số 1"? Đếm đời, không đếm CPU.
- "`storage` event tránh được lỗi này chứ, vì nó không bắn ở tab ghi?" Chỗ hay gãy: tưởng "không
  bắn ở tab phát" là đủ để cắt vòng — `BroadcastChannel` cũng thế, và vẫn lặp. Xem `CDH-06-02`.

### Nối với

- `CDH-06-02` — cùng vòng lặp trên `storage` event; ở đó "không bắn ở tab ghi" cũng không cứu được,
  vì vòng nằm ở đường gọi chứ không ở cơ chế lan tin.
- `CDH-03-11` — hai tab ghi đè nhau, giải ở **tầng đường truyền** bằng `If-Match` và 412; `pb` ở
  đây không thay được phiên bản của server ở đó.
- `CDH-01-04` — cũng là "chỉ hỏng ở máy dev": Strict Mode mount hai lần, ở đó thành hai lượt đếm, ở
  đây thành hai điểm cuối nên hai tab dev nổ như bốn tab thật.
- `CDH-01-05` — cũng là vòng lặp tự nuôi cháy CPU mà tab vẫn bấm được; ở đó vòng nằm trong một
  `useEffect`, ở đây nằm giữa các tab.
- Câu 115 và Câu 16 trong giáo án.

---

## CDH-06-02: Tab kia đổi số giỏ hàng trong 0,3ms, tab vừa bấm đứng im cho tới khi rời trang rồi quay lại

### Tình huống

Cổng đặt hàng nội bộ của một chuỗi nhà thuốc. Nhân viên mua hàng luôn mở hai tab cùng lúc: một tab
danh mục để tìm thuốc, một tab giỏ để soát lại trước khi gửi. Giỏ đồng bộ giữa hai tab qua
`localStorage` và sự kiện `storage`:

```ts
// kho-gio.ts
const KHOA = 'gio-hang';
export const doc = (): Muc[] => JSON.parse(localStorage.getItem(KHOA) ?? '[]');

export function them(m: Muc) {
  const gio = doc();
  gio.push(m);
  localStorage.setItem(KHOA, JSON.stringify(gio));   // ghi xong là xong,
}                                                    // phần hiển thị để handler 'storage' lo
```

```tsx
// GioProvider.tsx — bọc toàn bộ nhánh route /dat-hang/*
export function GioProvider({ children }: PropsWithChildren) {
  const [gio, setGio] = useState<Muc[]>(doc);        // đọc kho đúng một lần, lúc mount

  useEffect(() => {
    const nhan = (e: StorageEvent) => {
      if (e.key !== KHOA) return;
      setGio(JSON.parse(e.newValue ?? '[]'));        // một đường duy nhất để state đổi
    };
    window.addEventListener('storage', nhan);
    return () => window.removeEventListener('storage', nhan);
  }, []);

  return <Ctx.Provider value={{ gio, them }}>{children}</Ctx.Provider>;
}
```

Báo lỗi, lặp lại được 100% trên mọi máy:

- Bấm **Thêm** ở tab danh mục. Tab giỏ đang mở ở màn hình thứ hai đổi số **ngay** — đo được p50
  **0,3ms**, p95 2,6ms, tối đa 3,0ms.
- Badge số lượng ở góc phải của **chính tab vừa bấm** đứng nguyên. Bấm thêm bốn món nữa: vẫn nguyên.
- Bấm sang mục Báo cáo rồi quay lại nhánh đặt hàng thì badge đúng. F5 cũng đúng.
- Application → Local Storage → `gio-hang`: giá trị đã đúng ngay từ lần bấm đầu tiên, `JSON.parse`
  được, không thiếu món nào.

Đội đã loại ba giả thuyết trước khi chuyển lên: `console.log` đặt ở **dòng đầu tiên** của `nhan`,
trước mọi `if`, không in ra gì ở tab đang bấm; `monitorEvents(window, 'storage')` ở tab đang bấm
rồi bấm Thêm 10 lần cũng không in ra dòng nào, trong khi cùng lệnh ấy ở tab kia in ra đúng 10 dòng;
và `gio` trong Provider không hề đổi tham chiếu, nên không phải React bỏ qua render.

### Câu hỏi

Cùng một `addEventListener('storage', ...)`, cùng một origin, cùng một lần `setItem` — vì sao handler
chạy ở tab kia mà không chạy ở tab vừa ghi? Vì sao rời route rồi quay lại thì đúng, còn ở nguyên
trong nhánh đặt hàng thì không? Và vì sao bản vá hiển nhiên — gọi thẳng handler sau khi ghi — lại
biến một lỗi hiển thị thành một lỗi mất dữ liệu âm thầm?

### Thực sự đang xảy ra gì

`setItem` không phát sự kiện cho nơi vừa gọi nó. Sự kiện `storage` được gửi tới mọi `Window` cùng
origin **trừ** `Window` sở hữu đối tượng `Storage` vừa dùng để ghi. Luồng "ghi rồi để handler cập
nhật giao diện" vì vậy đúng ở mọi tab trừ đúng một tab: tab người dùng đang nhìn.

Đo trực tiếp trên Chrome 153.0.8010.53, ghi từ window top của tab A, ba lượt cho kết quả giống hệt:

| Window | Nhận `storage` |
|---|---|
| tab A, window top — **nơi gọi `setItem`** | **0** |
| iframe **cùng origin** nằm trong chính tab A | 1 |
| iframe khác origin nằm trong chính tab A | 0 |
| tab B, window top | 1 |

Hàng thứ hai là chỗ chữ "tab" trong câu giải thích thông thường bị hỏng. Đơn vị bị loại trừ là
**window**, không phải tab: một iframe cùng origin nằm ngay trong tab đã ghi vẫn nhận được sự kiện.
Đo tiếp để xem Chrome loại theo tiêu chí nào:

| Cách ghi | top tab A | iframe cùng origin trong tab A | tab B |
|---|---|---|---|
| `localStorage.setItem(...)` gọi từ top | 0 | 1 | 1 |
| script **chạy bên trong iframe** gọi `localStorage.setItem(...)` | 1 | 0 | 1 |
| top gọi `frames[0].localStorage.setItem(...)` | **1** | **0** | 1 |

Hàng thứ ba phân định: bị loại là window **sở hữu đối tượng `Storage`** được dùng, không phải window
của đoạn script đang chạy. Top window gọi `setItem` trên `Storage` của iframe thì chính top lại nghe
được, còn iframe thì không.

Còn vì sao "rời route rồi quay lại thì đúng": `GioProvider` bọc nhánh `/dat-hang/*`. Đi sang Báo cáo
là unmount nó, quay lại là mount lại, và `useState<Muc[]>(doc)` đọc lại `localStorage` ở lần mount
mới. Giá trị trong kho vẫn luôn đúng — nó đúng ngay từ mili giây đầu, như cột Application cho thấy.
Thứ thiếu là đường đi từ kho vào state của **tab này**. Ở nguyên trong nhánh đặt hàng thì Provider
không mount lại, nên không có đường nào cả. Điều hướng giữa danh mục và giỏ trong cùng nhánh không
chữa được, đó là lý do người dùng mô tả thành "phải bấm sang chỗ khác".

Độ trễ không liên quan gì tới triệu chứng, nhưng cần đo để loại nó khỏi danh sách nghi ngờ: một
chiều từ tab đã ghi sang tab kia p50 0,3ms, p95 2,6ms, tối đa 3,0ms; khứ hồi tab A → tab B → tab A
p50 0,3ms, tối đa 3,0ms (40 lần ghi mỗi lượt, ba lượt). Không có chuyện "tab này chậm hơn nên chưa
thấy" — nó không bao giờ thấy.

Bốn hình dạng sự kiện mà một handler viết vội sẽ đọc sai. Đo bằng cách ghi ở tab A, đếm ở tab B:

| Thao tác ở tab A | tab B nhận | `key` | `oldValue` | `newValue` |
|---|---|---|---|---|
| `setItem('gio','[1]')`, khoá mới | 1 | `'gio'` | `null` | `'[1]'` |
| `setItem('gio','[1,2]')`, giá trị khác | 1 | `'gio'` | `'[1]'` | `'[1,2]'` |
| `setItem('gio','[1,2]')` — **đúng giá trị đang có** | **0** | — | — | — |
| `setItem('gio','[1, 2]')` — cùng nghĩa, khác chuỗi | 1 | `'gio'` | `'[1,2]'` | `'[1, 2]'` |
| `removeItem('gio')`, khoá có thật | 1 | `'gio'` | `'[1, 2]'` | **`null`** |
| `removeItem('gio')`, khoá không tồn tại | **0** | — | — | — |
| `clear()` khi kho rỗng | **0** | — | — | — |
| `clear()` khi kho có **3 khoá** | **1** | **`null`** | `null` | `null` |
| `setItem('gio','')` | 1 | `'gio'` | `null` | `''` |

Ba dòng in đậm là ba chế độ hỏng riêng biệt, không phải chi tiết vụn:

- **Ghi lại đúng giá trị đang có thì không có sự kiện nào cả.** So sánh là so sánh chuỗi: `'[1,2]'`
  với `'[1,2]'` là bằng nhau nên `setItem` thoát sớm. Mọi cơ chế "đánh dấu" kiểu
  `localStorage.setItem('tick', '1')` chết ngay từ lần thứ hai. Dòng thứ tư cho thấy phép so sánh ấy
  thuần chuỗi chứ không theo nghĩa: `'[1, 2]'` thừa một dấu cách là bắn.
- **`clear()` bắn đúng một sự kiện với `key === null`, không phải ba sự kiện một khoá một cái.**
  Handler nào mở đầu bằng `if (e.key !== KHOA) return` sẽ bỏ qua toàn bộ `clear()`. Tab đăng xuất
  gọi `clear()` thì tab giỏ vẫn hiển thị nguyên giỏ của người vừa đăng xuất.
- **`newValue === null` nghĩa là khoá bị xoá**, không phải giỏ rỗng. `JSON.parse(e.newValue ?? '[]')`
  vô tình xử lý đúng ca này, nhưng đó là may chứ không phải cố ý; `JSON.parse(e.newValue)` thẳng
  tuột sẽ ném `SyntaxError` ngay trong handler.

Ngoài ra `e.url` luôn là URL đầy đủ của **tab đã ghi**, `e.storageArea === localStorage`,
`e.isTrusted === true`. Và không có gộp: 200 lần `setItem` liên tiếp trong một vòng lặp mất 0,4–0,9ms
ở tab ghi, tab kia nhận **đúng 200** sự kiện, đúng thứ tự, ba lượt như nhau.

### Cách chứng minh

**1. Tách "sự kiện không bắn" khỏi "bắn rồi nhưng handler lọc mất".** Đặt `console.log` ở dòng đầu
tiên của handler, **trước** mọi `if`. Không in gì thì sự kiện không tới; in ra rồi mới im thì lỗi
nằm ở nhánh lọc — thường là `e.key !== KHOA` nuốt mất `clear()`. Hai chẩn đoán này chữa bằng hai bản
vá khác hẳn nhau, và bước này là chỗ duy nhất phân định được.

**2. Mở hai tab thật bằng CDP, không suy luận.** Một tab không đủ để nói câu nào về chuyện này:

```js
import { moChrome } from './tools/do-chrome.mjs';
const c = await moChrome({ cong: 9620 });
const ws = (await (await fetch('http://127.0.0.1:9620/json/version')).json()).webSocketDebuggerUrl;
const br = noiCDP(ws);                                    // nối vào endpoint mức trình duyệt
const { targetId } = await br.goi('Target.createTarget', { url: 'http://127.0.0.1:8621/' });
// lấy webSocketDebuggerUrl của targetId trong /json/list rồi mở WebSocket riêng cho tab đó
```

Hai lưu ý làm hỏng phép đo nếu bỏ qua. Thứ nhất, `Target.createTarget` là lệnh mức trình duyệt — gọi
từ WebSocket của một page target có thể bị từ chối, nên nối vào `webSocketDebuggerUrl` trong
`/json/version`. Thứ hai, tab vừa tạo trở thành tab trước mặt và **tab kia thành tab nền**: đo được
10 lần `setTimeout(20ms)` nối đuôi mất 209–211ms ở tab đang hiện nhưng 9.163–9.649ms ở tab nền,
tức khoảng 46 lần chậm hơn, vì Chrome ép timer tab nền xuống chừng một nhịp mỗi giây. Vòng lặp phát
tin có `await setTimeout` đặt nhầm ở tab nền sẽ treo phép đo hàng chục phút mà trông như Chrome
hỏng. Gọi `Target.activateTarget` cho tab đóng vai người dùng trước khi đo. Việc bóp ga này **không**
chạm tới `storage`: đo trong cùng lúc tab B đang bị bóp ga, sự kiện vẫn tới nó với p50 0,3–0,5ms.

**3. Đếm ở cả hai đầu, và đếm cả trong iframe.** `window.__ev.length` ở tab ghi, tab kia, và
`frames[0].__ev.length` của iframe cùng origin. Bộ ba số `0 / 1 / 1` là chữ ký của chế độ hỏng này.
Nếu tab ghi ra 1 thì ai đó đã gắn thêm một đường cập nhật khác và chẩn đoán này sai từ đầu.

**4. Đối chứng bằng `Application → Local Storage`.** Giá trị trong kho đúng mà giao diện sai thì đã
loại được cả tầng ghi lẫn tầng tuần tự hoá; chỗ hỏng chỉ còn nằm giữa kho và state. Ngược lại, giá
trị trong kho cũng sai thì đừng đụng vào `storage` — đi tìm chỗ ghi.

**5. Ép nhánh ngoại lệ chạy.** Đổ đầy kho rồi lặp lại kịch bản. Không đổ đầy thì nhánh `catch` không
bao giờ chạy trong lúc test, và lỗi ở mục dưới không bao giờ lộ ra.

**6. Đừng dùng `navigator.storage.estimate()` để xem kho đầy chưa.** Đo ba lượt: với 500.000 ký tự
đang nằm trong `localStorage`, `estimate()` vẫn trả `usage: 0` và `quota: 10.737.418.240`.
`localStorage` không được tính vào đại lượng đó trên Chrome 153. Muốn biết đang chứa bao nhiêu thì
tự cộng: `for (i…) tong += key.length + getItem(key).length`.

### Cách sửa

Hai đường vào state, một hàm áp dụng. Tab này đi đường gọi thẳng, các tab kia đi đường sự kiện, và
đường gọi thẳng chỉ chạy **sau khi** ghi thành công:

```ts
const KHOA = 'gio-hang';

function ghi(gio: Muc[]): void {
  try {
    localStorage.setItem(KHOA, JSON.stringify(gio));
  } catch (e) {
    if (e instanceof DOMException && e.name === 'QuotaExceededError') throw new LoiHetCho();
    throw e;                                  // không nuốt: lớp trên phải biết
  }
}
```

```tsx
export function GioProvider({ children }: PropsWithChildren) {
  const [gio, setGio] = useState<Muc[]>(doc);

  // đường 1 — tab này. Ghi trước; ném thì state không đổi, giao diện không nói dối.
  const capNhat = useCallback((gioMoi: Muc[]) => {
    ghi(gioMoi);
    setGio(gioMoi);
  }, []);

  // đường 2 — các tab khác. Dùng e.newValue, không đọc lại kho.
  useEffect(() => {
    const nhan = (e: StorageEvent) => {
      if (e.storageArea !== localStorage) return;      // iframe cùng origin cũng gửi sessionStorage
      if (e.key === null) return setGio([]);           // clear(): một sự kiện, key null
      if (e.key !== KHOA) return;
      setGio(e.newValue === null ? [] : JSON.parse(e.newValue));
    };
    window.addEventListener('storage', nhan);
    return () => window.removeEventListener('storage', nhan);
  }, []);

  return <Ctx.Provider value={{ gio, capNhat }}>{children}</Ctx.Provider>;
}
```

Bốn chi tiết đều có số đứng sau, không cái nào là thói quen:

- **`ghi` trước, `setGio` sau.** `setItem` ném thì `setGio` không chạy: badge vẫn là con số ứng với
  thứ thật sự nằm trong kho. Đảo hai dòng là dựng lại đúng chế độ hỏng ở mục dưới.
- **`e.storageArea !== localStorage`.** Đo được: ghi `sessionStorage` ở window top thì iframe cùng
  origin **trong chính tab đó** nhận một sự kiện `storage`, còn tab kia nhận 0. Handler chỉ kiểm
  `e.key` sẽ đọc một lần ghi `sessionStorage` thành cập nhật giỏ.
- **`e.key === null`.** `clear()` từ luồng đăng xuất bắn đúng một sự kiện như thế; không có dòng này
  thì giỏ của người vừa đăng xuất còn nguyên trên màn hình tab kia.
- **`e.newValue` thay vì `localStorage.getItem(e.key)`.** Đo: tab A ghi liền năm giá trị `[1]`…`[5]`
  trong một vòng lặp. `e.newValue` ở tab B cho lại đúng dãy `[1] [2] [3] [4] [5]` ở **cả ba lượt**.
  Cùng handler ấy đọc lại kho cho `[1] [5] [5] [5] [5]`, `[1] [4] [5] [5] [5]`, `[1] [2] [5] [5] [5]`
  — ba lượt ba dãy khác nhau. Sự kiện mang theo ảnh chụp tại thời điểm ghi; kho thì đang chạy tiếp,
  nên đọc lại kho là đọc một trạng thái muộn hơn sự kiện đang xử lý, muộn bao nhiêu thì tuỳ lúc.

### Vì sao cách sửa hiển nhiên lại sai

**Gọi thẳng handler sau khi ghi.** Bản vá đầu tiên ai cũng nghĩ ra, và nó chữa đúng triệu chứng:

```ts
export function them(m: Muc) {
  const gio = doc(); gio.push(m);
  localStorage.setItem(KHOA, JSON.stringify(gio));
  dongBoTuKho();                       // đọc lại localStorage rồi setState
}
```

Chạy đúng ở mọi tab, qua hết mọi lần test tay. Lý do nó qua được là lý do nó nguy hiểm: `setItem` đã
ghi xong **đồng bộ** vào bản sao trong tiến trình render của chính tab này, nên `dongBoTuKho()` đọc
lại thấy ngay giá trị vừa ghi. Nhánh duy nhất không ai chạy qua là nhánh `setItem` ném. Khi kho đầy
nó ném thật, `dongBoTuKho()` **không chạy**, hàm dừng ngay tại dòng ném — và triệu chứng quay về
đúng như cũ: giỏ trong kho không đổi, badge không đổi, không ai thấy lỗi trừ `window.onerror`, vì
lỗi ném từ trình xử lý sự kiện DOM không rơi vào error boundary của React. Đội sẽ đi tìm lại chính
chế độ hỏng vừa chữa, trong khi nguyên nhân đã khác hẳn.

**Bắt ngoại lệ rồi nuốt, cập nhật state từ giá trị trong bộ nhớ.** Tệ hơn hẳn vì nó xoá luôn cả
`window.onerror`:

```ts
try { localStorage.setItem(KHOA, JSON.stringify(gio)); } catch {}
setGio(gio);                           // dùng giá trị trong bộ nhớ nên lúc nào cũng "chạy"
```

Đo ca này: `setItem` ném `QuotaExceededError`, giá trị cũ trong kho **còn nguyên vẹn** — ghi bị từ
chối trọn gói chứ không ghi một nửa — và tab kia nhận **0** sự kiện, ba lượt như nhau. Kết quả là
tab đang bấm hiển thị 12 món, tab kia hiển thị 9 món, kho chứa 9 món, không có dòng log nào ở đâu
cả. F5 làm 3 món biến mất. Đây là lỗi mất dữ liệu, được đổi từ một lỗi hiển thị.

**Tự bắn một `StorageEvent` giả trong tab vừa ghi.** Có chạy: dispatch
`new StorageEvent('storage', { key, oldValue, newValue, url, storageArea: localStorage })` lên
`window` thì handler của chính tab đó có chạy, đo được `isTrusted: false`. Nhưng mọi trường trong sự
kiện giờ do bạn tự dựng bằng tay — `oldValue` phải chụp **trước** khi ghi, nếu không nó sai — và mọi
chỗ ghi mới trong tương lai đều phải nhớ làm đúng như vậy; chỗ nào quên là chế độ hỏng cũ sống lại
riêng ở đường đó. Đồng thời handler mất luôn khả năng phân biệt "mình vừa đổi" với "tab khác vừa
đổi", nên mọi xử lý chỉ dành cho tab khác — ví dụ toast "Giỏ hàng vừa được cập nhật ở tab khác" —
đều bắn sai.

**Bỏ `storage` chuyển sang `setInterval(() => dongBoTuKho(), 500)`.** Chữa được tab đang bấm, và hỏng
đúng ở nhóm tab mà bạn đang muốn đồng bộ: đo được tab nền bị ép timer xuống khoảng một nhịp mỗi
giây — 10 nhịp 20ms mất 9.163–9.649ms so với 209–211ms ở tab hiện — nên cái poll bạn đặt 500ms chạy
ở 1.000ms tại tab đang bị che khuất. Đổi lại, nó nuốt và `JSON.parse` lại toàn bộ giỏ hai lần mỗi
giây, vĩnh viễn, ở mọi tab đang mở.

**Đọc lại kho trong handler ở tab nhận cho "chắc".** Xem dãy số ba lượt ở mục Cách sửa: `e.newValue`
tái hiện đúng thứ tự cả ba lượt, đọc lại kho thì mỗi lượt ra một dãy khác. Với giỏ hàng chỉ cần
trạng thái cuối thì hậu quả nhẹ; với bất cứ thứ gì cần từng bước — nhật ký thao tác, hàng chờ, đếm
tăng dần — thì đây là chỗ mất sự kiện.

### Đánh đổi

- **`localStorage` mang theo trạng thái, `BroadcastChannel` chỉ mang sự kiện.** Đo: ghi giỏ rồi
  `postMessage` cùng lúc, sau đó mới mở một tab thứ ba — tab mới đọc `localStorage` ra đúng giỏ,
  và nhận **0** tin `BroadcastChannel`. Chọn `storage` là được kèm chỗ chứa trạng thái miễn phí;
  chọn `BroadcastChannel` là phải dựng thêm một vòng hỏi-đáp để tab mới xin trạng thái hiện tại.
- **Độ trễ không phải chỗ để cân nhắc.** Một chiều `storage` p50 0,3ms so với `BroadcastChannel`
  p50 0,4ms (tối đa 0,5ms). Chênh lệch nằm dưới ngưỡng phân giải của phép đo, đừng đặt tên cơ chế
  cho nó. Chọn cái nào là chuyện trạng thái so với sự kiện, không phải chuyện nhanh chậm.
- **Chi phí ghi không đáng kể, chi phí mở tab mới thì có.** Đo gộp 3.000 lần: `setItem` một giá trị
  1KB mất 3,5–6,6µs, 4KB mất 5,4–7,9µs, 16KB mất 7,7–14,8µs; `getItem` 0–3,7µs vì bản sao nằm sẵn
  trong tiến trình render. Một giỏ vài KB ghi mất khoảng 6µs — không có gì để tối ưu ở đây. Cái đắt
  nằm chỗ khác: **lần chạm `localStorage` đầu tiên của một tab vừa mở** phải kéo cả vùng kho về, đồng
  bộ, trên luồng chính:

  | `localStorage` của origin đang chứa | `localStorage.length` lần đầu |
  |---|---|
  | rỗng | 0,1–0,2 ms |
  | 524.288 ký tự | 0,9–1,4 ms |
  | 5.210.112 ký tự (sát trần) | **7,2–10,7 ms** |

  Giỏ hàng vài KB thì không sao. Nhưng nó dùng chung kho với mọi thứ khác của origin, nên một cache
  5MB ai đó nhét vào cạnh nó sẽ đánh thuế 7–11ms lên đường khởi động của **mọi** tab, kể cả tab
  không bao giờ đọc tới giỏ. Đây là chỗ để đặt trần, không phải chỗ ghi.
- **Không có gộp sự kiện.** 200 lần ghi liên tiếp mất 0,4–0,9ms ở tab ghi nhưng đẻ ra đúng 200 sự
  kiện ở **mỗi** tab còn lại, mỗi sự kiện một lần chạy handler và một lần `JSON.parse`. Ô số lượng
  ghi theo từng phím gõ sẽ dồn toàn bộ chi phí sang các tab khác. Gom nhịp ở phía ghi, đừng lọc ở
  phía nhận.
- **Trần là trần cứng và dùng chung.** Đo trên Chrome 153: ghi được 5.242.864 đơn vị mã (khoá cộng
  giá trị) rồi ném, ba lượt ra đúng một con số. Bảng cộng các phần:

  | Phần | Số khối | Ký tự mỗi giá trị | Ký tự khoá | Cộng lại |
  |---|---|---|---|---|
  | khối 64KB, khoá `q0`–`q158` | 159 | 32.768 | 526 | 5.210.638 |
  | khối 1KB, khoá `r0`–`r61` | 62 | 512 | 176 | 31.920 |
  | khối 64B, khoá `s0`–`s8` | 9 | 32 | 18 | 306 |
  | **tổng ghi được** | | | | **5.242.864** |
  | 5 × 1024 × 1024 | | | | 5.242.880 |
  | còn lại | | | | 16, trong khi khối kế cần 34 |

  Trần nằm trong khoảng 5.242.864–5.242.898 đơn vị mã, và 5.242.880 rơi đúng vào đó. Cách tính là
  theo **đơn vị mã UTF-16**, không theo byte UTF-8: đổ kho bằng ký tự `ế` cho đúng 5.242.864 đơn vị
  mã như đổ bằng `a`, dù số byte UTF-8 nằm trong kho lúc đó là 15.721.584. Một emoji tốn 2 đơn vị.
  Nghĩa là tiếng Việt có dấu **không** tốn chỗ hơn tiếng Anh, còn emoji thì tốn gấp đôi.
- **Kho còn đó sau khi đăng xuất và sau khi tắt trình duyệt.** `BroadcastChannel` không để lại gì.
  Đổi lấy tiện lợi của việc tab mới đọc được ngay, bạn nhận thêm nghĩa vụ dọn: `clear()` hoặc
  `removeItem` đúng lúc, và không để thứ nhạy cảm nào lọt vào kho này — Câu 55.
- **Tab bị đóng băng không mất tin.** Đo bằng `Page.setWebLifecycleState: frozen`: trong lúc đóng
  băng tab nhận 0 sự kiện, chuyển lại `active` thì nhận đúng 1 và đọc ra giá trị đúng. Sự kiện được
  xếp hàng chứ không rơi. Đổi lại, một tab nền lâu có thể áp một loạt sự kiện cũ liền nhau ngay khi
  tỉnh, nên handler phải chịu được việc chạy nhiều lần liên tiếp.
- **Ghi xong đóng tab ngay vẫn tới nơi.** Đo: tab D `setItem` rồi bị `Target.closeTarget` ngay sau
  đó — tab B vẫn nhận 1 sự kiện và đọc đúng giá trị. Không cần giữ tab ghi sống để tin lan đi.

### Câu đào sâu

- **"`storage` không bắn ở tab đã ghi — đơn vị bị loại trừ là tab hay window?"** Chỗ hay gãy: đáp
  "tab" rồi dừng. Đo được iframe cùng origin **nằm trong chính tab đã ghi** vẫn nhận sự kiện, nên
  đơn vị là window. Câu trả lời đầy đủ phải đi thêm một bước: top window gọi
  `frames[0].localStorage.setItem(...)` thì **top** nhận sự kiện còn **iframe** thì không — bị loại
  là window sở hữu đối tượng `Storage` được dùng, không phải window của script đang chạy. Ai nắm
  được vế này thì cũng thấy luôn một lối thoát rẻ tiền: nhét một iframe cùng origin ẩn vào trang và
  ghi qua `localStorage` của chính trang, iframe sẽ nghe được mọi lần ghi của tab này.
- **"Ghi lại đúng giá trị đang có thì tab kia nhận được gì?"** Chỗ hay gãy: đáp "nhận được, chỉ là
  `oldValue` bằng `newValue`". Đo: **không có sự kiện nào**, `setItem` so sánh chuỗi và thoát sớm.
  Hệ quả phải nói ra được: mọi cơ chế đánh dấu kiểu `setItem('tick','1')` chết từ lần thứ hai, và
  nếu muốn dùng khoá báo hiệu thì giá trị phải đổi mỗi lần — `Date.now()` hoặc `crypto.randomUUID()`.
  Mặt kia của cùng phép so sánh: `'[1,2]'` và `'[1, 2]'` là hai chuỗi khác nhau nên vẫn bắn, dù giỏ
  y hệt; đổi thư viện tuần tự hoá là bắn một loạt sự kiện rỗng nghĩa.
- **"`clear()` khi kho có ba khoá thì bắn mấy sự kiện, và mỗi sự kiện mang gì?"** Chỗ hay gãy: đáp
  ba, mỗi khoá một cái, hoặc đáp một nhưng nghĩ `key` là tên khoá cuối. Đo: đúng **một** sự kiện với
  `key`, `oldValue`, `newValue` đều `null`. Nối thẳng sang hậu quả: `if (e.key !== KHOA) return` ở
  đầu handler nuốt trọn nhánh đăng xuất. Hỏi tiếp cho chặt: `clear()` khi kho **đang rỗng** thì bắn
  0 sự kiện — cùng luật thoát sớm với `removeItem` một khoá không tồn tại.
- **"Trong handler nên dùng `e.newValue` hay đọc lại `localStorage.getItem(e.key)`?"** Chỗ hay gãy:
  nói hai cái như nhau vì "đằng nào cũng cùng một kho". Đo năm lần ghi liền `[1]`…`[5]`:
  `e.newValue` cho đúng dãy ở cả ba lượt, đọc lại kho cho `[1] [5] [5] [5] [5]`,
  `[1] [4] [5] [5] [5]`, `[1] [2] [5] [5] [5]` — ba lượt ba dãy. Ứng viên giỏi sẽ tự nói ra vế
  ngược lại: chính vì `e.newValue` là ảnh chụp, handler không được coi nó là trạng thái hiện thời
  của kho khi đang xử lý một sự kiện cũ tồn trong hàng đợi.
- **"Kho đầy thì `setItem` làm gì?"** Chỗ hay gãy: đáp "trả `false`" hoặc "ghi được một phần". Đo:
  ném `DOMException`, `name` là `QuotaExceededError`, `code` 22, nguyên văn `message` là
  `Failed to execute 'setItem' on 'Storage': Setting the value of 'q159' exceeded the quota.` —
  tên khoá được nhúng thẳng vào chuỗi, nên đừng so khớp chuỗi này trong code. Giá trị cũ **còn
  nguyên** và các tab khác nhận **0** sự kiện. Vế cuối mới là vế quan trọng: một lần ghi hỏng là
  một lần các tab lặng lẽ lệch nhau, không có tín hiệu nào phát ra.

### Nối với

- `CDH-06-01` — cùng bài toán, giải bằng `BroadcastChannel`. Ranh giới sau khi đã đo cả hai: độ trễ
  như nhau (p50 0,3 so với 0,4ms), khác nhau ở chỗ `storage` chở theo trạng thái còn
  `BroadcastChannel` chỉ chở sự kiện, và ở chỗ `BroadcastChannel` chỉ loại trừ đúng **đối tượng
  kênh** đã `postMessage` — đo được một kênh thứ hai trong cùng tab vẫn nhận tin (0 và 1), nên tab
  phát vẫn tự nghe được chính mình nếu giữ hai kênh. `storage` thì không cách nào, vì nó loại trừ
  cả window.
- `CDH-03-11` — hai tab cùng sửa một phiếu, tab lưu sau xoá sạch thay đổi của tab kia. Cặp bổ sung
  chứ không thay thế: câu này làm hai tab **thấy** cùng một giỏ, không làm hai lần ghi đồng thời an
  toàn. Ghi đè vẫn nguyên vẹn ở tầng đường truyền và phải giải bằng phiên bản với `If-Match`.
- `CDH-01-08` — payload đúng bằng nội dung lúc mở tài liệu. Cùng họ với cái bẫy ở đây nếu handler
  `storage` cần trộn với giỏ hiện tại: đăng ký một lần với `[]` thì nó đóng băng `gio` của lần
  render đầu. Dùng dạng hàm `setGio(cu => tron(cu, moi))` hoặc `useRef`.
- `CDH-02-02` — 30 lần chuyển route để lại 30 listener trên `window`. Listener `storage` rò đúng
  kiểu ấy, và ở đây hậu quả nhân lên: mỗi listener sót lại là thêm một lần `JSON.parse` giỏ cho
  **mỗi** sự kiện, mà một tab ghi 200 lần thì có 200 sự kiện.
- Câu 55 trong giáo án — `localStorage`, `sessionStorage`, cookie, `HttpOnly`: vì sao kho này đọc
  được bằng JavaScript và vì sao không để token vào đây.
- Câu 115 trong giáo án — hai tab cùng sửa một tài nguyên và cách phát hiện xung đột.


---

## CDH-06-03: Một tab giữ kết nối realtime, chạy đúng cả tháng, gập máy mở lại thì 2–7 tab cùng giữ và server đếm đúng ngần ấy phiên

### Tình huống

Bảng theo dõi realtime. Người dùng thường mở 4–8 tab cùng lúc. Chỉ **một** tab được giữ kết nối
SSE; các tab còn lại nhận tin qua `BroadcastChannel`. Tab chủ chọn bằng cách ghi id của mình vào
`localStorage`.

```ts
const KHOA_CHU = 'realtime:chu';
const idTab = crypto.randomUUID();
let laChu = false;

export function batDau(): void {
  if (!localStorage.getItem(KHOA_CHU)) {        // đọc
    localStorage.setItem(KHOA_CHU, idTab);      // rồi ghi
    laChu = true;
  }
  if (laChu) moKetNoi();                        // new EventSource('/realtime')
  addEventListener('pagehide', () => {
    if (laChu && localStorage.getItem(KHOA_CHU) === idTab) localStorage.removeItem(KHOA_CHU);
  });
}
```

Một tháng không ai báo gì. Sau một lần gập máy rồi mở lại, server đếm bốn phiên cho một tài khoản
và bốn tab cùng nhận tin.

Dựng lại trong Chrome 153.0.8010.53 (`--headless=new`, macOS). Mỗi tab là một tiến trình renderer
riêng — 5 tab cho 11 tiến trình renderer. Tất cả gọi `batDau()` trong **cùng một mili giây**: mỗi
tab chờ bận tới một mốc `Date.now()` chung rồi mới chạy.

| số tab khởi động cùng một mili giây | số tab tin mình là chủ, 3 lượt | server đếm bao nhiêu phiên |
|---|---|---|
| 2 | 2 · 2 · 2 | 2 · 2 · 2 |
| 4 | 2 · 2 · 3 | 2 · 2 · 3 |
| 8 | 2 · 4 · 7 | 2 · 4 · 6 |

Lượt cuối lệch 1 vì một tab chưa mở xong kết nối lúc đọc. Cùng đoạn mã ấy, cho các tab khởi động
lệch nhau 250–700ms: **20/20 lượt đúng một chủ**.

### Câu hỏi

Có hai kết cục hỏng ngược nhau — nhiều tab cùng làm chủ, và không tab nào làm chủ. Báo cáo nói về
cái nào, và bằng chứng nào phân định? Vì sao một tháng không gặp mà gập máy một lần là gặp? Và vì
sao thêm nhịp tim với hạn dùng thì kết cục "hai chủ" vẫn còn?

### Thực sự đang xảy ra gì

Hai khiếm khuyết khác nhau, và chúng gây ra hai kết cục ngược nhau.

**Một: `localStorage` không có thao tác so-sánh-rồi-ghi.** `getItem` và `setItem` là hai lời gọi
rời. Giữa hai lời gọi ấy, một tab ở tiến trình renderer khác chen vào đọc cùng ô và cũng thấy
trống. Cả hai đều ghi, cả hai đều đặt `laChu = true`, cả hai đều mở kết nối. Lời ghi sau đè lời ghi
trước nên **ô trong `localStorage` cuối cùng chỉ chứa đúng một id** — đo được: ô chứa `R9_1` trong
khi server đang giữ 6 kết nối. Trạng thái dùng chung nhìn hoàn toàn hợp lệ, và nó không phải chỗ
chứa sự thật. Sự thật nằm ở biến `laChu` trong từng tab, và biến ấy không bao giờ được kiểm lại.

**Hai: ô ấy là một bản ghi, không phải một hợp đồng có hạn.** Giết tab chủ đột ngột bằng
`Page.crash` (renderer chết, không chạy được gì):

| | lượt 1 | lượt 2 | lượt 3 |
|---|---|---|---|
| server thấy kết nối đứt sau | 161ms | 174ms | 218ms |
| tab khác nhận vai sau | không bao giờ | không bao giờ | không bao giờ |
| ô `localStorage` sau 12 giây | id tab đã chết | id tab đã chết | id tab đã chết |

Đối chứng: đóng tab chủ tử tế bằng `Target.closeTarget` thì `pagehide` **và** `unload` đều chạy,
cùng một mili giây, ô được dọn về `null` — và vẫn **không tab nào nhận vai**, vì không tab nào kiểm
lại sau lúc nạp trang.

Nên chuỗi "tab chủ chết mà không kịp nhả, tab khác thấy ô trống rồi tự nhận" không đứng: tab chủ
chết đột ngột để lại ô **có id**, và kết cục là **không ai là chủ**, không phải hai chủ. Hai chủ
đến từ khiếm khuyết thứ nhất.

**Vì sao một tháng không gặp.** Cửa sổ va chạm là khoảng giữa lệnh đọc và lệnh ghi của một tab —
dưới một mili giây. Mở tab bằng tay thì cách nhau vài giây, không bao giờ trúng. Gập máy mở lại là
khoảnh khắc duy nhất trong tháng mà mọi tab chạy lại `batDau()` trong cùng một nhịp: tab bị Chrome
huỷ trong lúc ngủ sẽ nạp lại khi màn hình sáng, và chúng nạp lại cùng lúc. Phép đo bên trên chính
là khoảnh khắc ấy: lệch 250–700ms thì 20/20 lượt một chủ, cùng một mili giây thì 9/9 lượt từ hai
chủ trở lên.

### Cách chứng minh

**1. Đếm ở server, đừng đếm ở client.** Thứ nói dối là `laChu`. Gắn id tab vào query của kết nối
realtime rồi đếm số kết nối đang mở theo tài khoản. Ba trạng thái tách nhau sạch: 1 kết nối là
đúng, 0 kết nối kéo dài là mất tin lặng lẽ, từ 2 trở lên là nhân đôi. Đọc `localStorage` không phân
định được gì — nó luôn chứa đúng một id trong cả ba trạng thái.

**2. Giết tab chủ cho đúng kiểu.** Đây là chỗ dụng cụ đánh lừa: đóng tab bằng tay hay bằng
`Target.closeTarget` đều chạy `pagehide` và `unload`, tức là chạy đúng đoạn dọn dẹp của bạn, nên
lỗi không bao giờ hiện ra. Muốn thấy nó phải giết renderer: `Page.crash` qua CDP, hoặc End Process
trong Task Manager của Chrome (Shift+Esc). Phân định: sau crash, ô còn id của tab đã chết; sau khi
đóng tử tế, ô là `null`.

**3. Dựng lại cuộc đua.** Mở N tab, mỗi tab chờ bận tới một mốc `Date.now()` chung rồi mới gọi
`batDau()`. Không cần gập máy thật. 9/9 lượt cho từ hai chủ trở lên.

**4. `navigator.locks.query()`** in ra `held` và `pending` kèm `clientId`. Một dòng cho biết có
đúng một tab đang giữ vai hay không, không cần server.

**5. Chạy ngược.** Thay đúng đoạn nhận vai bằng một khoá, chạy lại kịch bản crash: 3/3 lượt có tab
khác nhận vai, không lượt nào có hai chủ.

### Cách sửa

Web Locks. Khoá do trình duyệt giữ, và trình duyệt nhả nó khi tiến trình renderer biến mất — không
cần hẹn giờ, không cần hạn dùng, không cần ô chung.

```ts
const TEN_KHOA = 'realtime:chu';

/** Giữ vai chủ tới khi tab chết. `lenNgoi` trả về hàm dọn. */
export function giuVaiChu(lenNgoi: () => () => void): () => void {
  const thoi = new AbortController();
  navigator.locks.request(TEN_KHOA, { mode: 'exclusive' }, async () => {
    const xuongNgoi = lenNgoi();                       // mở EventSource ở đây
    try {
      // khoá được giữ đúng chừng nào promise này chưa xong
      await new Promise<never>((_, loi) => thoi.signal.addEventListener(
        'abort', () => loi(thoi.signal.reason), { once: true }));
    } finally {
      xuongNgoi();                                     // đóng kết nối TRƯỚC khi nhả khoá
    }
  }).catch(() => { /* chỉ xảy ra khi tự thôi làm chủ */ });
  return () => thoi.abort(new Error('thôi làm chủ'));
}
```

Mọi tab đều gọi `giuVaiChu`, kể cả tab không phải chủ — lời gọi của chúng nằm trong hàng đợi, và
hàng đợi ấy **chính là** cơ chế bầu. Đo khoảng không ai giữ kết nối, tách thành các phần cộng:

| phần cộng | crash renderer, 3 lượt | đóng tab tử tế, 3 lượt |
|---|---|---|
| Chrome nhận ra renderer chết và đóng socket | 172 · 186 · 269ms | 3 · 10 · 13ms |
| nhả khoá → gọi callback tab kế → tab kế mở kết nối | 0 · 1 · 3ms | 1 · 5 · 3ms |
| **tổng khoảng không ai giữ kết nối** | **172 · 187 · 272ms** | **4 · 15 · 16ms** |

Phần thứ nhất là của Chrome, không sửa được từ mã trang. Phần thứ hai là phần bạn viết, và nó nằm
trong khoảng 0–5ms qua cả sáu lượt. Tự nhả khoá (gọi hàm trả về) thì tab kế nhận sau 1ms.

Ba điều quyết định tính đúng:

- Khoá được giữ **đúng chừng nào** promise trong callback chưa xong. Trả về một promise đã xong là
  nhả khoá ngay lập tức.
- `{ signal }` truyền cho `request` chỉ huỷ được **lúc còn xếp hàng**. Đo 3/3 lượt: abort sau khi
  khoá đã được trao thì khoá vẫn nằm nguyên (`query()` báo `held: 1`) và promise của `request`
  không hề settle. Vì vậy đường thôi làm chủ phải nằm **bên trong** callback, không nằm ở `signal`.
- Tab không phải chủ cũng phải xếp hàng. Bỏ bước này là không có ai chờ sẵn, và khoảng 0–3ms ở trên
  biến thành khoảng bằng thời gian nạp lại trang.

### Vì sao cách sửa hiển nhiên lại sai

**Thêm nhịp tim 5 giây và hạn dùng 15 giây.** Hỏng ba đường, cả ba đo được.

Một, nó mở ra khoảng **không ai là chủ** dài gần bằng hạn dùng. Crash tab chủ, nhịp 5s, hạn 15s:

| phần cộng của khoảng không ai là chủ | lượt 1 | lượt 2 | lượt 3 |
|---|---|---|---|
| tuổi của nhịp cuối lúc crash | 3.880ms | 3.883ms | 3.866ms |
| hạn dùng còn lại tính từ lúc socket đứt | 10.753ms | 10.957ms | 10.943ms |
| chờ tới nhịp kiểm tiếp theo của một tab khác (≤ 5.000) | 982ms | 846ms | 1.723ms |
| **tổng** | **11.735ms** | **11.803ms** | **12.666ms** |

Hai, nó **không** dẹp được hai chủ. Ở lượt 3, hai tab cùng thấy hạn hết trong cùng một nhịp và cùng
nhận vai, cách nhau 1ms. Cho bốn tab khởi động cùng lúc thì 3/4 và 4/4 tab tin mình là chủ — y hệt
mã gốc, vì phép "đọc hạn rồi ghi id" vẫn không nguyên tử.

Ba, nó dựng ra đúng cái triệu chứng đã báo. Đóng băng tab chủ (`Page.setWebLifecycleState` sang
`frozen` — mô phỏng gập máy): kết nối SSE của nó **vẫn mở**, nhịp tim thì ngừng. Đo 3/3 lượt, một
tab khác nhận vai sau 13.302 · 13.305 · 13.305ms, server đếm 2 phiên; cho tab cũ tỉnh lại thì **cả
hai** tab tin mình là chủ và ô `localStorage` mang id của tab cũ. Đối chứng bằng khoá, cùng kịch
bản đóng băng 30 giây: khoá vẫn nằm ở tab bị đóng băng, 1 phiên, 1 chủ.

**Rút hạn dùng xuống 3 giây cho khoảng trống ngắn lại.** Chrome bóp ga timer ở tab nền. Đo 430
giây, `setInterval` 5.000ms, ba lượt:

| | tab đang hiện | tab chạy nền |
|---|---|---|
| số nhịp trong 430 giây | 86 | 61 |
| khoảng giữa hai nhịp, 300 giây đầu | 5.000–5.003ms | 5.000–5.006ms |
| khoảng ngay sau mốc 300 giây | 5.000ms | 33.018ms |
| khoảng giữa hai nhịp từ đó trở đi | 5.000ms | 60.000–60.001ms |

Hai tab nền chạy song song, một tab có kết nối SSE mở suốt và một tab không có gì, cho kết quả
giống nhau trong 3ms — **kết nối realtime đang mở không miễn trừ việc bị bóp ga**. Sau 5 phút ở
nền, nhịp tim 5 giây thành nhịp tim 60 giây. Mọi hạn dùng ngắn hơn 60 giây đều bị chính tab chủ
đang sống và đang giữ kết nối làm hết hạn.

**Nhả ô ở `pagehide` hoặc `beforeunload`.** Đo được: cả hai chạy khi đóng tab thường, cùng một mili
giây, và ô được dọn. Cả hai **không** chạy khi renderer chết. Và gập máy thì không tab nào bị đóng,
nên chẳng có gì để chúng chạy. Bạn phủ đúng trường hợp mình test được và bỏ trống hai trường hợp
thật.

**Cướp khoá bằng `{ steal: true }` khi nghi tab chủ treo.** Đo 3/3 lượt: tab cướp được trao khoá
sau 0ms, và promise `request` của tab cũ bị reject bằng `AbortError`. Nhưng biến `laChu` của tab cũ
**vẫn là `true`** nếu nó không xử lý reject ấy — và một tab đang đóng băng thì không xử lý được gì
cho tới khi tỉnh. `steal` biến "một chủ đang treo" thành "hai chủ" đúng trong khoảng tab cũ còn
đóng băng.

### Đánh đổi

- `navigator.locks` chỉ có ở secure context. Đo trên cùng một server: `http://127.0.0.1:8635` cho
  `isSecureContext === true` và `navigator.locks` là object; `http://10.0.9.68:8635` cho
  `isSecureContext === false` và `navigator.locks === undefined`, trong khi `localStorage` và
  `BroadcastChannel` vẫn chạy bình thường. Máy staging phục vụ http trần theo IP là chỗ bản vá này
  biến mất lặng lẽ, và đó đúng là chỗ người ta test.
- Khoá chỉ có phạm vi **một hồ sơ trình duyệt**. Hai hồ sơ, hai trình duyệt, hai máy thì mỗi bên
  một khoá riêng và mỗi bên một tab chủ. Nếu luật là "một phiên cho một tài khoản" thì trình duyệt
  không làm nổi, server phải làm.
- Khoá nhả khi tab **chết**, không nhả khi tab **sống mà không làm gì**. Đo: trong 8 giây vòng lặp
  bận và trong 30 giây đóng băng, khoá vẫn nằm nguyên, kết nối vẫn mở, không tab nào nhận vai.
  Với đóng băng thì đó là hành vi đúng — kết nối thật sự còn sống. Với tab treo thì đó là hành vi
  sai, và phát hiện nó là việc của một nhịp ở tầng ứng dụng phía server, không phải của khoá.
- Đổi sang khoá là đổi chỗ đặt sự thật: trước đây `laChu` đọc được bất cứ lúc nào từ mã đồng bộ,
  giờ vai chủ chỉ tồn tại bên trong một callback. Mã nào cần biết "tôi có phải chủ không" phải nhận
  tin qua callback ấy chứ không đọc biến toàn cục — và đó chính là ràng buộc đã ngăn được lỗi.

### Câu đào sâu

- **"Dùng `storage` event để các tab báo nhau thì đủ chưa?"** Chỗ hay gãy: nghĩ sự kiện cho biết
  thứ tự nên dùng nó phân xử được. Đo: sự kiện **không** bắn ở chính tab vừa ghi, và bắn ở các tab
  khác sau 0–3ms. Hai tab ghi trong cùng một mili giây thì mỗi bên nhận sự kiện của bên kia **sau
  khi** cả hai đã đặt `laChu = true` và đã mở kết nối. Sự kiện báo lại kết cục, nó không phân xử.
- **"Thế rút hạn dùng xuống 1 giây thì sao, khoảng trống chỉ còn 1 giây?"** Chỗ hay gãy: nghĩ
  khoảng trống tỉ lệ thuận với hạn dùng nên cứ rút là xong. Hai chỗ chặn. Tab nền bị bóp ga xuống
  một nhịp mỗi 60 giây, nên mọi hạn dùng dưới 60 giây đều bị tab chủ khoẻ mạnh làm hết hạn. Và hạn
  càng ngắn thì số lần phải nhận vai lại càng nhiều, mỗi lần là một cuộc đua nữa.
- **"Tab chủ giữ khoá mà treo thì ai phát hiện?"** Chỗ hay gãy: đề nghị `steal` ngay. Khoá không
  biết phân biệt sống với treo, và `steal` thì đo được là sinh ra hai chủ. Thứ phát hiện được là
  nhịp ở tầng ứng dụng đi qua chính kết nối realtime, đánh giá ở phía server — xem Câu 100.

### Nối với

- câu về bóp ga timer ở tab nền (chưa viết) — bóp ga timer ở tab nền. Con số 60.000ms trong bảng trên lấy từ đúng cơ chế đó; ở
  đây nó là thứ làm bản vá nhịp tim tự phá chính mình.
- câu về cả loạt tab reconnect cùng lúc (chưa viết) — cả loạt tab reconnect cùng lúc. Khoảnh khắc gập máy mở lại là lúc mọi tab chạy lại
  đoạn nhận vai trong cùng một nhịp, tức là lúc cuộc đua ở đây nổ.
- `CDH-03-11` — hai tab ghi đè nhau, giải ở **tầng đường truyền** bằng phiên bản và `If-Match`. Ở
  đó các tab không cần biết nhau; ở đây chúng phải tự chọn ra đúng một tab trước khi mở kết nối.
- `CDH-03-06` — cùng một kiểu sai: một bản sao cũ của trạng thái còn sống trong trình duyệt và
  không ai kiểm lại nó.
- Câu 100 và Câu 115 trong giáo án. Câu 100 lo chuyện kết nối còn sống hay đã chết nhìn từ server;
  câu này lo chuyện trình duyệt chọn ai được phép mở kết nối. Câu 115 hỏi cách phát hiện xung đột
  giữa hai tab; ở đây mục tiêu là đừng để có hai tab cùng vai.


---

## CDH-06-05: Hàng đợi ngoại tuyến mất 6,67% bản ghi, Sentry có 8.800 `TransactionInactiveError`, và mỗi lỗi ứng với đúng 23,0 bản ghi biến mất

### Tình huống

Ứng dụng khảo sát hiện trường chạy trong WebView, sóng chập chờn nên thao tác xếp hàng tại máy rồi
đẩy lên sau: thao tác vào một bộ đệm RAM, mỗi **60 giây** bộ đệm xả xuống IndexedDB trong một giao
dịch, một luồng khác đọc hàng đợi rồi gửi lên máy chủ.

```ts
let token: string | null = null;
let hetHan = 0;

async function layToken(): Promise<string> {
  if (token && Date.now() < hetHan) return token;       // ấm — không chạm mạng
  const r = await (await fetch('/token')).json();       // lạnh — đúng 1 lần mỗi 900 giây
  token = r.token; hetHan = Date.now() + r.ttl * 1000;
  return token!;
}

async function xaHangDoi(db: IDBDatabase): Promise<void> {
  const cho = boDemRAM.splice(0);
  if (!cho.length) return;

  const tx = db.transaction('hangDoi', 'readwrite');
  const kho = tx.objectStore('hangDoi');
  kho.put({ id: `moc:${idPhien}:${Date.now()}`, loai: 'moc', dem: cho.length });

  const t = await layToken();                           // ← dòng này
  for (const ban of cho) kho.put({ ...ban, loai: 'ban', token: t });
}

setInterval(() => xaHangDoi(db), 60_000);
```

Bốn mươi thiết bị, 22 ngày công, ứng dụng mở trung bình 2,5 giờ mỗi ngày: nhịp 60 giây cho
9.000 / 60 = **150 lần xả** mỗi máy mỗi ngày, tổng 150 × 22 × 40 = **132.000 lần xả**. Kho nhận **2.833.600** bản ghi. Mỗi bản ghi mang một `soThuTu` tăng đều trong phiên, nên chỗ khuyết
trong dãy đã nhận đếm ra **202.400** số không bao giờ tới; tổng đáng có là **3.036.000**, mất
**6,67%**. Sentry có **8.800** sự kiện `TransactionInactiveError`, tất cả cùng một đỉnh stack: dòng
`kho.put`. Máy dev bật Offline trong DevTools, thao tác hai chục lần, mười lượt — đủ bản ghi,
không lỗi nào.

### Câu hỏi

Máy dev không tái hiện nổi lần nào trong khi hiện trường mất 6,67% — khác nhau ở đâu? Vì sao tỉ số
202.400 / 8.800 = **23,0** đủ để định vị `await` nằm ở đâu trong hàm? Và đã có
`TransactionInactiveError` thì vì sao giao dịch vẫn bắn `complete` chứ không bắn `abort`?

### Thực sự đang xảy ra gì

Giao dịch IndexedDB có **hai cờ tách biệt**, trộn chúng lại là chỗ mọi giải thích sai bắt đầu.
**Cờ hoạt động** quyết định còn nhận thêm yêu cầu hay không: bật trong lượt tác vụ tạo ra giao dịch
và trong lúc phát sự kiện `success`/`error` của yêu cầu thuộc nó, tắt khi quyền điều khiển **quay
về hàng đợi tác vụ**. **Cờ kết thúc** bật khi cờ hoạt động tắt mà hàng đợi yêu cầu rỗng.

Đo trên Chrome 153.0.8010.53 headless, macOS — ghi hai bản, nghỉ, rồi ghi hai bản và đọc một bản.
**32 kịch bản × 3 lượt, không lệch một ô nào.**

| Chỗ nghỉ giữa giao dịch | Lệnh ghi sau đó | Giao dịch kết thúc | Đã lưu |
|---|---|---|---|
| không nghỉ | OK | `complete` | 1,2,3,4 |
| `await Promise.resolve()` ×1 | OK | `complete` | 1,2,3,4 |
| `await Promise.resolve()` ×50 | OK | `complete` | 1,2,3,4 |
| `await Promise.resolve()` ×1000 | OK | `complete` | 1,2,3,4 |
| `await 0` | OK | `complete` | 1,2,3,4 |
| `await { then: r => r() }` | OK | `complete` | 1,2,3,4 |
| `await new Promise(r => queueMicrotask(r))` | OK | `complete` | 1,2,3,4 |
| `await crypto.subtle.digest('SHA-256', 8 byte)` | OK | `complete` | 1,2,3,4 |
| `await crypto.subtle.digest('SHA-256', 64MB)` — chờ 35,1–37,7 ms | OK | `complete` | 1,2,3,4 |
| `setTimeout(fn, 0)` đặt mà **không** chờ | OK | `complete` | 1,2,3,4 |
| **`await new Promise(r => setTimeout(r, 0))`** — chờ 0,1–0,3 ms | **ném** | `complete` | **1,2** |
| **`await fetch('/nho.json')`** | **ném** | `complete` | **1,2** |
| **`await new Promise(r => requestAnimationFrame(r))`** | **ném** | `complete` | **1,2** |
| **`await` một vòng `MessageChannel`** | **ném** | `complete` | **1,2** |
| **`await navigator.locks.request('x', async () => {})`** — chờ 0,1–0,3 ms | **ném** | `complete` | **1,2** |

Ba giả thuyết nghe hợp lý, cả ba bị chính bảng ấy bác bỏ:

| Giả thuyết | Phép đo bác bỏ |
|---|---|
| "promise ngoài IndexedDB thì giết giao dịch" | tám dòng giữa bảng đều là promise ngoài IndexedDB, đều vô hại |
| "chờ lâu thì giết giao dịch" | digest 64MB chờ 35 ms thì sống, `setTimeout(r, 0)` chờ 0,1 ms thì chết |
| "giữ hàng đợi yêu cầu không rỗng thì giao dịch sống" | 16 kịch bản chạy lại với một `put` đang bay: không đổi một ô nào |

Cái quyết định là quay về **hàng đợi tác vụ**, và microtask không quay về. Đo thêm cho chắc: đặt
một `setTimeout(…, 0)` *trước* khi chờ digest thì lúc digest xong timer ấy **chưa chạy** — nên
"máy dev nhanh nên kịp" không giải thích được gì.

Chỗ khác nhau giữa máy dev và hiện trường nằm trên đúng một dòng `await layToken()`:

| Bộ nhớ đệm token | Thời gian chờ | Lệnh ghi sau đó | Đã lưu |
|---|---|---|---|
| ấm — trả thẳng giá trị đã có | 0 ms | OK | 1, 2 |
| lạnh — đi qua `fetch` | 0,4–1,6 ms | `TransactionInactiveError` | chỉ 1 |

Máy dev lấy token từ `.env`, hạn 30 ngày, nên nhánh lạnh **không bao giờ** chạy; hiện trường token
sống 900 giây và xả 60 giây một lần nên đúng **1 trong 15** lần xả đi nhánh lạnh. Ba đường độc lập
cùng ra một số:

| Đường tính | Phép tính | Ra |
|---|---|---|
| chỗ khuyết trong dãy `soThuTu` chia cho tổng đáng có | 202.400 / 3.036.000 | 6,67% |
| số sự kiện Sentry chia cho số lần xả | 8.800 / 132.000 | 6,67% |
| nhịp xả chia cho hạn token | 60 s / 900 s | 6,67% |

Tỉ số **202.400 / 8.800 = 23,0** định vị chỗ đứt: cỡ trung bình một lần xả cũng là
3.036.000 / 132.000 = **23,0**, bằng nhau nghĩa là lần xả hỏng mất **trọn vẹn**, nên `await` nằm
trước vòng lặp — nằm giữa vòng lặp thì tỉ số phải nhỏ hơn 23,0.

**Giao dịch báo thành công.** Hai kiểu hỏng, hai dấu vết hoàn toàn khác nhau:

| Kiểu hỏng | Sự kiện cuối | `tx.error` | Còn trong cửa hàng |
|---|---|---|---|
| cờ hoạt động tắt giữa chừng | `complete` | `null` | phần ghi trước chỗ đứt |
| hỏng thật — `add()` khoá trùng sau 3 bản ghi | `abort` | `ConstraintError` *"Key already exists in the object store."* | **0 bản ghi** |

IndexedDB **vẫn nguyên tử**: nó commit đúng tập yêu cầu đã nhận, mà ở lần xả hỏng thì một dòng
`moc` là tất cả. Hỏng thật thì mất trắng và có tiếng; chết cờ hoạt động thì giữ phần đầu và báo
thành công.

**Hai thông điệp dưới cùng một tên lỗi.** Nguyên văn đo được, ném **đồng bộ** ngay tại lời gọi
`put`, `e instanceof DOMException` là `true` và `e.code` là `0`:

```
TransactionInactiveError: Failed to execute 'put' on 'IDBObjectStore': The transaction has finished.
TransactionInactiveError: Failed to execute 'put' on 'IDBObjectStore': The transaction is not active.
InvalidStateError: Failed to execute 'objectStore' on 'IDBTransaction': The transaction has finished.
```

Câu một khi giao dịch đã commit, câu hai khi nó còn mở mà ngủ — đo bằng cách giữ một `getAll()` dài
đang bay rồi nghỉ qua `setTimeout(r, 0)`, chụp trạng thái *ngay trước* lệnh ghi cho
`daXongGetAll: false, daComplete: false`. Câu ba là tên lỗi khác cho cùng trạng thái, khi lấy lại
object store thay vì ghi. Giao dịch cũng **không lộ trạng thái**: `'active' in tx` là `false`.

Nửa hàng đợi ấy không nằm im: tab A ghi 6 bản với một `await fetch` trước bản thứ 4 rồi bắn
`complete`, tab B cùng hồ sơ đọc ra **`[1, 2, 3]`** mà không biết đó là nửa hàng đợi.

### Cách chứng minh

**1. Đọc nguyên văn thông điệp.** *"has finished"* nghĩa là đã commit, phần trước chỗ đứt **đã nằm
trên đĩa**; *"is not active"* nghĩa là còn mở và sẽ commit sau. Hai cách sửa khác nhau dưới cùng
một tên lỗi.

**2. Thay chỗ nghỉ bằng `await Promise.resolve()` rồi chạy lại.** Một dòng, phân định dứt khoát:
hết ném thì thủ phạm là chỗ `await`, không phải lệnh ghi. Nó giữ nguyên hình dạng `async` của hàm,
chỉ bỏ việc quay về hàng đợi tác vụ.

**3. Đếm lại sau `complete`, mẫu số là SỐ ĐỊNH GHI.** Đo được cái bẫy: ghi 6 bản có `try/catch`,
3 bản xếp được hàng, 3 bản ném, đếm thật ra **3** — phép kiểm "xếp bao nhiêu, lưu bấy nhiêu"
**khớp** mà vẫn mất 3 bản. Mẫu số phải là 6 và phải đến từ nguồn khác: `soThuTu` do bộ đếm RAM
sinh nên chỗ khuyết đếm được **trên những bản đã nhận**, còn trên máy thì tổng `dem` của các dòng
`moc` cho cùng số.

**4. Đọc đỉnh stack và hiểu vì sao nó lừa.** Đỉnh stack đo được là `at chay (…:21:74)` — đúng dòng
`put`, còn `await fetch` ở dòng **20** ngay trên thì không xuất hiện.

### Cách sửa

Không sửa lệnh ghi — **đẩy mọi thứ không phải IndexedDB ra khỏi thân giao dịch**:

```ts
/** Chờ chính GIAO DỊCH. `complete` là tín hiệu thành công duy nhất. */
function xong(tx: IDBTransaction): Promise<void> {
  return new Promise((ok, loi) => {
    tx.oncomplete = () => ok();
    tx.onabort = () => loi(tx.error ?? new DOMException('abort', 'AbortError'));
    tx.onerror = () => loi(tx.error ?? new DOMException('error', 'UnknownError'));
  });
}

export async function xaHangDoi(db: IDBDatabase): Promise<void> {
  const cho = [...boDemRAM];                 // KHÔNG splice — chưa biết có lưu được không
  if (!cho.length) return;

  // GIAI ĐOẠN 1 — mạng, khoá, nén ảnh, đọc cấu hình: tất cả ở đây, TRƯỚC khi mở giao dịch.
  const token = await layToken();
  const dong = cho.map(b => ({ ...b, loai: 'ban' as const, token }));

  // GIAI ĐOẠN 2 — từ dòng này tới `await xong(tx)` KHÔNG await bất cứ thứ gì.
  const tx = db.transaction('hangDoi', 'readwrite');
  const kho = tx.objectStore('hangDoi');
  kho.put({ id: `moc:${idPhien}:${Date.now()}`, loai: 'moc', dem: dong.length });
  for (const d of dong) kho.put(d);
  tx.commit?.();                             // đóng sớm, không chờ hết lượt
  await xong(tx);                            // ném nếu abort — không còn đường im lặng

  boDemRAM.splice(0, cho.length);            // dọn RAM CHỈ SAU khi complete
}
```

Đo mẫu này: 500 bản ghi, `fetch` và `navigator.locks.request` chạy xong trước khi mở giao dịch →
**500/500** lưu được, `complete`, 11,8–17,0 ms.

Luật cho code review, lint được: giữa `db.transaction(...)` và `await xong(tx)` chỉ được `await`
promise bọc `IDBRequest`. Luật này chặt hơn phép đo nhưng **kiểm được bằng mắt**, còn "promise này
có quay về hàng đợi tác vụ không" thì không — nó nằm trong ruột hàm được gọi và đổi theo lần chạy:
cùng dòng `await layToken()`, ấm thì an toàn, lạnh thì giết.

### Vì sao cách sửa hiển nhiên lại sai

**Bọc `try/catch` quanh lệnh ghi.** Cách sửa mà Sentry thưởng: 8.800 sự kiện về 0. Đo được cái
giá: ghi 6 bản có `try/catch` thì giao dịch bắn `complete`, cửa hàng có **3**, và **0 sự kiện toàn
cục** — không `unhandledrejection`, không `window.onerror`. Mất **cùng một lượng** dữ liệu mà không
còn vết nào: nó chỉ gỡ mất dụng cụ đo duy nhất.

**Coi đây là đua thời gian rồi tìm cách chờ ngắn hơn.** Rút `fetch` xuống, thêm cache, hạ timeout
— không cái nào chạm cơ chế: `setTimeout(r, 0)` quay về hàng đợi tác vụ dù chờ bao lâu.

**Giữ giao dịch sống bằng một yêu cầu IndexedDB bắn thêm trước khi nghỉ.** Nửa đầu của suy luận
đúng — hàng đợi không rỗng thì chưa commit — nửa sau sai. Đo 16 kịch bản với một `put` đang bay:
không đổi một ô nào, chỉ khác thông điệp (*"is not active"* thay cho *"has finished"*).

**Tin `request.onsuccess` là đã lưu.** Đo được: `put` trả khoá 7 qua `onsuccess`, đọc lại **trong
cùng giao dịch** thấy đủ `{ id: 7, v: 'da-onsuccess' }`, rồi `tx.abort()` — cửa hàng có **0 bản
ghi**. `onsuccess` là "yêu cầu đã chạy trong giao dịch", không phải "đã nằm trên đĩa"; hàm gốc
`splice(0)` bộ đệm RAM ngay dòng đầu nên còn tin vào một điều yếu hơn thế.

**Đổi `durability` sang `'relaxed'`.** Đo 500 bản ghi một giao dịch: `relaxed` 10,9–20,5 ms,
`strict` 9,6–14,7 ms, `default` 8,1–13,7 ms — chênh giữa ba chế độ nhỏ hơn chênh giữa ba lượt của
cùng một chế độ, tức **nhiễu**.

### Đánh đổi

- **Mỗi bản ghi một giao dịch riêng** thì `await` ở đâu cũng được. Đo 500 bản có `await fetch` xen
  giữa: **500/500** lưu được nhưng mất **169–193 ms** so với 11,8–17,0 ms của một giao dịch gộp,
  chậm **12–16 lần**, và mất tính nguyên tử — sập máy giữa chừng để lại đúng cái hàng đợi nửa vời.
- **Đẩy `layToken()` lên trước giao dịch** đưa một lượt mạng vào đường tới hạn của mọi lần xả và
  bắt chọn trước: `fetch` token hỏng thì ghi không token, hay không ghi? Ghi không token thường
  đúng vì hàng đợi là dữ liệu cục bộ, nhưng phải là quyết định chứ không phải mặc định.
- **Đếm lại sau mỗi lần xả** tốn một giao dịch đọc mỗi 60 giây, ở quy mô này là 132.000 giao dịch
  đọc trong 30 ngày; lấy mẫu 1/20 khi đã tin lại đường ghi.

### Câu đào sâu

- **"`await Promise.resolve()` giữa giao dịch có giết nó không?"** Chỗ hay gãy: trả lời "mọi
  `await` đều giết giao dịch" rồi dừng. Đo được **1.000** lần liên tiếp vẫn an toàn, trong khi
  `await new Promise(r => setTimeout(r, 0))` chờ 0,1 ms thì giết. Trả lời được phần này mới phân
  biệt nổi mã nào phải sửa.
- **"Bắt `TransactionInactiveError` rồi mở giao dịch mới ghi lại, đúng không?"** Chỗ hay gãy: gật
  đầu. Hướng đúng nhưng trong mã này không chạy được — `boDemRAM.splice(0)` đã vứt dữ liệu gốc từ
  dòng đầu. Kể cả còn dữ liệu, giao dịch mới không nguyên tử với phần đã commit.
- **"Vì sao giao dịch bắn `complete` chứ không bắn `abort`?"** Chỗ hay gãy: nghĩ giao dịch đã hỏng.
  Đo được `tx.error === null` và `complete`: IndexedDB nguyên tử và **giữ lời**, commit đúng tập
  yêu cầu đã nhận. Phân định quan trọng nhất của câu — mất trắng có tiếng, mất một nửa thì im.

### Nối với

- `CDH-03-07` — cùng khuôn "API báo hỏng bằng cách không ai để ý": ở đó `sendBeacon` trả `false` và
  không ai đọc giá trị trả về, ở đây API ném đàng hoàng nhưng `try/catch` biến nó thành im lặng.
  Chung một phép kiểm: mẫu số phải đến từ nguồn khác.
- `CDH-03-11` — nửa còn lại của chuyện ghi ngoại tuyến: ở đó bản ghi **đã lên tới máy chủ** rồi hai
  tab ghi đè nhau, giải bằng phiên bản và `If-Match`; ở đây nó chưa rời khỏi máy nên kiểm soát
  tương tranh trên đường truyền không chạm tới.
- `CDH-03-04` — mặt đối xứng: ở đó client tưởng chưa lưu nên ghi hai lần, ở đây tưởng đã lưu nên
  không ghi lần nào.


---

## CDH-06-07: Tin đăng xuất tới tab kia sau 0,5ms, nhưng response 200 vẫn về sau 2.500ms, và ở máy dùng chung người kế tiếp bấm Back là vào lại

### Tình huống

Cổng nhân sự nội bộ, chạy trên 12 máy quầy chi nhánh — mỗi máy nhiều người dùng chung trong ngày,
ca sáng bàn giao cho ca chiều. Nhân viên quen mở ba tab: danh sách, chi tiết, bảng lương. Tab bảng
lương poll `/api/bang-luong` mỗi 10 giây. Nút "Xuất báo cáo" gọi `/api/xuat-bao-cao`, p99 theo APM
là **11,4 giây**.

Ticket đầu tiên: "bấm Đăng xuất ở tab này, tab kia vẫn hiện bảng lương". Đội thêm `BroadcastChannel`:

```ts
// auth.ts — bản đang chạy production
const kenh = new BroadcastChannel('auth');

export function dangXuat() {
  localStorage.removeItem('token');
  useAuth.setState({ token: null, nguoiDung: null });
  queryClient.clear();
  kenh.postMessage({ loai: 'dangxuat' });        // thêm sau ticket đầu tiên
  location.href = '/login';
}

kenh.onmessage = (ev) => {
  if (ev.data.loai !== 'dangxuat') return;
  useAuth.setState({ token: null, nguoiDung: null });
  queryClient.clear();
  location.href = '/login';
};
```

Tầng gọi API, access token trong store, refresh token trong cookie `HttpOnly`:

```ts
const goi = (url: string) =>
  fetch(url, {
    credentials: 'include',
    headers: { Authorization: `Bearer ${useAuth.getState().token}` },
  });
```

Ticket vẫn về, **4 lần trong một tháng**, nội dung đổi sang: "người ca chiều mở máy, bấm Back một
lần, thấy bảng lương ca sáng."

### Câu hỏi

Đo được tin đăng xuất tới tab kia sau **0,5 mili giây**. Vậy 2,5 giây dữ liệu vẫn chảy về là từ
đâu, vì sao thêm một kênh phát tin nữa không rút ngắn được nó, và ở máy dùng chung thì cái gì làm
người kế tiếp bấm Back là vào lại được?

### Thực sự đang xảy ra gì

Ba cơ chế riêng biệt bị gộp thành một triệu chứng. Đo bằng hai tab Chrome thật (Chrome 153) trên
cùng một hồ sơ, một server cục bộ đếm request kèm token, ba lượt mỗi phép.

**1. Phát tin không phải chỗ tốn thời gian.** Tách cửa sổ lọt theo từng nhánh — chúng **chạy song
song**, nên cửa sổ bằng nhánh dài nhất chứ không phải tổng:

| Nhánh | Kết thúc sau lúc bấm Đăng xuất | Đo được |
|---|---|---|
| Tin tới tab B, store của nó bị xoá | **0,5ms** | p50 của 20 lượt × 3 vòng, khoảng 0,1–1,6ms |
| Tab B ngừng phát request mới | 0,5ms — tick kế tiếp không gọi nữa | **0** request poll lọt |
| Request đã rời trình duyệt trước đó | **2.500ms** | trả **200**, token cũ, `dongSom: false` |
| **Cửa sổ lọt = nhánh dài nhất** | **2.500ms** | — |

Hai nhánh đầu nằm gọn bên trong nhánh thứ ba, nên rút chúng xuống 0 cũng không đổi con số nào.
Đó là câu trả lời cho "vì sao thêm một kênh phát tin nữa không giúp gì": nhánh được tối ưu đã chiếm
0,02% cửa sổ rồi.

Con số 0 ở nhánh thứ hai là của rig chứ không phải luật: poll 100ms trên localhost round-trip ~2ms
nên hiếm khi bắt được tick nào đang giữa chừng. Luật đúng là **số request lọt bằng số request đang
bay tại đúng thời điểm đó**, và cửa sổ dài bằng **thời gian sống còn lại của request dài nhất**.
Trong app thật, endpoint dài nhất là xuất báo cáo với p99 11,4 giây, nên trần là **11.400ms** — đó
là p99 của chính nó, không phải một đại lượng mượn từ đâu.

Tab nhận tin lúc đo đang ở trạng thái `hidden`. Độ trễ 0,1–0,6ms trên 10 lượt × 3 vòng — chạy nền
không làm chậm việc giao tin của `BroadcastChannel`. Phân giải `performance.now()` là 0,1ms, nên
chênh lệch dưới mức đó không có nghĩa gì.

**2. `abort()` giấu câu trả lời khỏi client, không dừng việc ở server.** Đo bản đăng xuất có huỷ
mọi request đang bay: client nhận `AbortError` / `signal is aborted without reason`, socket đóng ở
đúng mốc đăng xuất (+500ms), nhưng handler trên server **vẫn chạy tới cùng ở +3.000ms và vẫn ghi
dữ liệu**. Ba lượt như nhau. Không huỷ thì socket không đóng (`dongSom: false`) và response 200
về tận tay tab đã "đăng xuất". Huỷ hay không huỷ, phía server đều không biết có ai vừa đăng xuất.

**3. Credential không nằm ở một chỗ, và ba chỗ có ba hành vi khác nhau.** Ai xoá được gì — đo, không đoán:

| | Biến trong bộ nhớ tab khác | `sessionStorage` tab khác | `localStorage` | Cookie `HttpOnly` | Request đang bay |
|---|---|---|---|---|---|
| JS ở tab A | không | **không** | có | **không** | không |
| `BroadcastChannel` từ tab A (qua handler ở tab nhận) | **có** — chỉ tab đang sống và đang ở trang | có | có | không | không |
| `Clear-Site-Data` từ server | **không** | **có** | có | **có** | không |
| Server vô hiệu hoá phiên | không | không | không | — | request **kế tiếp** |

Hai ô đáng ngạc nhiên, cả hai đều đo được:

- `document.cookie` trả về chuỗi rỗng. Chạy `document.cookie = 'sid=; Max-Age=0; Path=/'` rồi chạy
  tiếp `document.cookie = 'sid=gia-mao; Path=/'` — server **vẫn nhận `sid=SID-THAT`** và vẫn trả
  200. `HttpOnly` nghĩa là JS không đọc, không xoá, và cũng không đè được.
- `Clear-Site-Data: "cookies", "storage"` trên response của `/api/logout` gọi từ tab A: tab B mất
  sạch cả `sessionStorage` lẫn `localStorage`, cookie biến mất, `/api/me` trả 401 ở cả hai tab —
  **nhưng tab B không tải lại** (`__moLuc` không đổi) và biến `token` trong bộ nhớ nó **còn nguyên**.
  Thêm `"executionContexts"` không đổi gì, 3/3 lượt. Header đụng tới kho, không đụng tới bộ nhớ.

**Vì sao bấm Back là vào lại được.** Tab B đang ở trang khác lúc tab A đăng xuất. Đo sau khi quay lại:
`__nhanLuc === null` — nó **chưa bao giờ nhận được tin**; `sessionStorage` còn nguyên `SS-1` vì đó
là kho riêng của nó mà tab A không với tới; `localStorage` đã `null` vì kho đó dùng chung; và cookie
vẫn nhận diện `SID-THAT`. App khởi động lại đọc token từ `sessionStorage` và người ca chiều đăng
nhập thành người ca sáng.

Tin không tới được vì lý do rất cụ thể, đo tách ra bằng ba nhánh đối chứng, 3/3 lượt mỗi nhánh:

| Nhánh | Tab vào lại bfcache? | Lý do Chrome báo |
|---|---|---|
| Có phát tin lúc tab nằm trong bfcache | **không** | `BroadcastChannelOnMessage` |
| Không phát tin, trang vẫn có `bc.onmessage` | có | — |
| Trang không dùng `BroadcastChannel` | có | — |

Nghĩa là: gắn `onmessage` **không** làm mất bfcache; nhưng một message gửi tới lúc trang đang nằm
trong bfcache thì Chrome **vứt trang đi** chứ không giao tin. Tab quay lại bằng một lần tải mới —
và lần tải mới đó đọc lại kho.

`sessionStorage` còn một đường rò nữa: mở tab bằng `window.open()` từ trang đang đăng nhập thì tab
con **được sao chép** `sessionStorage` (đo: tab con có `SS-1`, gọi API trả 200). "Mỗi tab một bản"
đúng, nhưng bản đầu tiên được nhân ra chứ không trống.

### Cách chứng minh

**1. Dựng hai tab thật và một server đếm.** Không dùng DevTools của một tab, vì câu hỏi nằm ở chỗ
hai tab gặp nhau. Server ghi lại mỗi request: thời điểm, token trong header, cookie. Mở hai tab
cùng origin, đăng nhập, tab B bật poll, rồi bấm đăng xuất ở tab A. Ba con số phải đọc được: tin tới
tab B lúc nào, còn bao nhiêu request mang token cũ sau mốc đó, và mỗi request đó kết thúc thế nào.

**2. Tách hai giả thuyết bằng một endpoint chậm.** Đây là bước phân định. Nếu nghi phát tin chậm
thì làm endpoint chậm đi sẽ không đổi gì; nếu nghi request đang bay thì cửa sổ lọt phải giãn ra
đúng bằng độ chậm thêm. Cho `/api/xuat-bao-cao` ngủ 3.000ms, mở nó trước lúc đăng xuất 500ms:

```js
// tab B
window.__ac = new AbortController();
fetch('/api/xuat-bao-cao', { signal: __ac.signal, headers: { Authorization: 'Bearer ' + token } })
  .then(r => console.log('VE', r.status, Date.now()))
  .catch(e => console.log('HUY', e.name, Date.now()));
// 500ms sau, bấm Đăng xuất ở tab A
```

Ra `VE 200` ở mốc đăng xuất +2.500ms thì cửa sổ lọt là của request đang bay, không phải của phát
tin. Đổi `ms=3000` thành `ms=6000` mà cửa sổ thành 5.500ms thì đã chốt được quan hệ tuyến tính.

**3. Hỏi server xem nó có dừng không.** Ghi hai mốc trong handler: lúc socket đóng và lúc handler
chạy xong. Huỷ ở client cho socket đóng sớm, nhưng dòng "chạy xong" vẫn in ra đúng giờ. Đây là bằng
chứng dương cho chuyện `abort()` không phải lệnh thu hồi.

**4. Thử xoá cookie bằng JS rồi gọi lại API.** Ba lệnh, chạy ở Console tab B sau khi đã đăng xuất ở
tab A:

```js
document.cookie;                                     // '' — không đọc được
document.cookie = 'sid=; Max-Age=0; Path=/';         // không xoá được
await (await fetch('/api/me', { credentials: 'include' })).json();   // vẫn 200, vẫn đúng người
```

Còn 200 thì mọi bản vá thuần client đều không chạm tới được phần này.

**5. Diễn lại đúng cảnh máy dùng chung.** Tab B điều hướng sang trang khác, đăng xuất ở tab A, rồi
bấm Back ở tab B. Đọc `window.__nhanLuc` (phải là `null`), `sessionStorage.getItem('token')` (còn),
`localStorage.getItem('token')` (mất). Ba giá trị đó cùng lúc là chẩn đoán đầy đủ.

### Cách sửa

Bốn việc, mỗi việc đóng đúng một lỗ đã đo:

```ts
// phien.ts
let phien = 1;                                  // mọi response phải khớp số phiên
const batDauPhien = Date.now();
const kenh = new BroadcastChannel('auth');

export async function goi(url: string, opt: RequestInit = {}) {
  const cua = phien;
  const r = await fetch(url, { ...opt, credentials: 'include' });
  if (cua !== phien) throw Object.assign(new Error('phiên đã kết thúc'), { name: 'PhienCuError' });
  return r;                                     // (1) response của phiên cũ không vào được UI
}

function ketThucPhien() {
  phien++;
  useAuth.setState({ token: null, nguoiDung: null });
  queryClient.clear();
}

export async function dangXuat() {
  // (2) server trước — chỉ nó xoá được cookie HttpOnly và vô hiệu hoá phiên
  await fetch('/api/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
  ketThucPhien();
  kenh.postMessage({ loai: 'dangxuat' });        // (3) bộ nhớ của các tab đang sống
  localStorage.setItem('phienKetThucLuc', String(Date.now()));   // (3b) cho tab đang vắng mặt
  location.replace('/login');
}

kenh.onmessage = (ev) => { if (ev.data.loai === 'dangxuat') ketThucPhien(); };

// (4) tab quay lại: không tin bản sao trong bộ nhớ
addEventListener('pageshow', () => kiemTraLai());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') kiemTraLai();
});

async function kiemTraLai() {
  if (Number(localStorage.getItem('phienKetThucLuc') || 0) > batDauPhien) return ketThucPhien();
  if ((await fetch('/api/me', { credentials: 'include' })).status === 401) ketThucPhien();
}
```

Phía server, `POST /api/logout` trả:

```http
HTTP/1.1 204 No Content
Clear-Site-Data: "cookies", "storage"
```

Phân chia việc, đúng theo bảng đo ở trên: `Clear-Site-Data` là thứ duy nhất với tới được
`sessionStorage` của tab khác và cookie `HttpOnly`; `BroadcastChannel` là thứ duy nhất với tới được
biến trong bộ nhớ; số `phien` là thứ duy nhất chặn được response của request đang bay hiện lên UI.
Không cái nào thay được cái nào.

Thứ tự trong `dangXuat()` có ý: `phienKetThucLuc` phải ghi **sau** khi `/api/logout` trả về, vì
`"storage"` xoá sạch `localStorage`. Tôi không đo được trình duyệt xử lý header trước hay sau khi
promise của `fetch` resolve, nên đừng dựa vào thứ tự đó: mốc này chỉ là đường tắt để tab quay lại
khỏi phải gọi mạng. Mất mốc thì nhánh `/api/me` trả 401 vẫn bắt được, chỉ tốn thêm một request.

Phần client dừng ở đây. Request đã rời trình duyệt thì chỉ server quyết định nó còn hợp lệ hay
không — client không rút lại được, và access token dạng JWT stateless vẫn dùng được tới lúc hết hạn
nếu không có denylist. Ranh giới đó là của Câu 77 trong giáo án, không phải của bản vá này.

### Vì sao cách sửa hiển nhiên lại sai

**Phát `BroadcastChannel` rồi xoá store ở mọi tab.** Đây chính là bản đang chạy production trong
tình huống, và nó đúng — nhưng chỉ đúng với **một** trong ba chỗ chứa. Đo lại sau khi thêm nó:
cửa sổ lọt không đổi 2.500ms vì request đang bay không nghe tin từ ai; `sessionStorage` của tab
khác còn nguyên vì mỗi tab một kho; cookie `HttpOnly` còn nguyên vì JS không đụng tới. Thêm nữa,
chính message đó làm tab đang nằm trong bfcache **bị vứt đi** chứ không nhận được tin — nhánh đối
chứng cho `BroadcastChannelOnMessage` 3/3 lượt — nên tab vắng mặt lại là tab được sửa ít nhất.

**Gọi `abort()` lên mọi request đang bay cho chắc.** Nghe như thu hồi, đo ra không phải: socket
đóng ở mốc đăng xuất nhưng handler server vẫn chạy xong và vẫn ghi. Cái nó làm được là không cho
`setState` chạy lên UI đã đăng xuất — đó là lý do UX, đúng và nên giữ, xem `CDH-03-02` về việc phân
biệt `AbortError` cho đúng. Nhưng nó không làm dữ liệu ngừng tồn tại ở server, và nếu request đó là
POST thì việc vẫn được ghi — `CDH-03-04` là cùng một sự thật nhìn từ phía tạo bản ghi trùng.

**`localStorage.clear()` ở mọi tab cho sạch.** Xoá đúng cái kho đã sạch sẵn. Ba thứ làm người kế
tiếp vào lại được — biến trong bộ nhớ tab khác, `sessionStorage` tab khác, cookie `HttpOnly` — đều
không nằm trong `localStorage`.

**`location.reload()` ở mọi tab khi nhận tin đăng xuất.** Sạch bộ nhớ thật, nhưng tab nào đang vắng
mặt vẫn không nhận được tin, và tab nào tải lại sẽ **đọc lại `sessionStorage`** — tức là đăng nhập
lại bằng đúng credential vừa định xoá. Đây là bản vá làm triệu chứng nặng thêm một cách kín đáo:
nó biến "hiện dữ liệu cũ" thành "phiên mới hợp lệ".

**Chuyển token sang `sessionStorage` cho an toàn hơn vì nó mất khi đóng tab.** Đổi một bài toán lấy
một bài toán khó hơn. `sessionStorage` là kho duy nhất mà một tab **không** dọn hộ tab khác được,
nên đúng ở tình huống máy dùng chung thì nó là chỗ tệ nhất — và đo được thêm một đường rò: tab mở
bằng `window.open()` nhận nguyên một bản sao kho đó, gọi API trả 200.

### Đánh đổi

- `Clear-Site-Data: "storage"` có phạm vi **origin**, không phải context. Đo riêng nhánh
  `"storage"`: tab B mất `nhap-form` (bản nháp chưa gửi), `bo-loc`, và `vi-tri-cuon` trong
  `sessionStorage` — đều là thứ không dính gì tới phiên. Nếu app có draft hoặc giỏ hàng chưa gửi,
  phải hoặc chấp nhận mất, hoặc tách chúng sang IndexedDB rồi chỉ gửi `"cookies"` (nhánh này đo
  được là chỉ xoá cookie, giữ nguyên toàn bộ kho ở cả hai tab).
- Gọi `/api/logout` **trước** rồi mới xoá state nghĩa là nút Đăng xuất phải chờ một vòng mạng. Mạng
  chết thì `.catch(() => {})` cho đi tiếp, và lúc đó đúng là chỉ dọn được phía client — cookie còn,
  phiên server còn. `navigator.sendBeacon` là lối thoát cho trường hợp tab bị đóng giữa chừng, và
  nó **vẫn ăn `Clear-Site-Data`**: đo ba cách gửi — `sendBeacon`, `fetch({ keepalive: true })`,
  `fetch` thường — cả ba đều cho kho sạch và `/api/me` trả 401, 3/3 lượt mỗi cách. Header do tầng
  mạng của trình duyệt xử lý, không cần JS đọc response. Đánh đổi thật của beacon nằm chỗ khác: nó
  không cho biết đã gửi được hay chưa nên không rẽ nhánh được khi hỏng, và nó chỉ POST.
- Kiểm tra lại phiên ở mỗi `visibilitychange` thêm một request cho mỗi lần chuyển tab. Với người
  quen mở ba tab, đó là vài chục request `/api/me` mỗi giờ mỗi người. Đặt ngưỡng tối thiểu — chỉ
  hỏi lại nếu lần hỏi trước đã quá 30 giây — thì đổi lấy một cửa sổ 30 giây trong đó tab quay lại
  vẫn tin bản sao cũ.
- Mốc `phienKetThucLuc` trong `localStorage` là biện pháp UX cho máy dùng chung, không phải ranh
  giới bảo mật: người dùng xoá được nó. Ranh giới thật vẫn là server từ chối cookie và token.

### Câu đào sâu

- "Đội bạn thay `BroadcastChannel` bằng `storage` event để tab đang ở trang khác cũng nhận được —
  có khá hơn không?" Chỗ hay gãy: nghĩ `storage` event bền hơn. Nó cũng chỉ bắn vào tab **đang có
  document sống của origin đó**, nên tab đang ở trang khác vẫn không nhận. Khác biệt thật nằm chỗ
  khác: `localStorage` là kho dùng chung nên tab vắng mặt lúc tải lại sẽ đọc thấy **giá trị đã bị
  xoá** — tức là nó không cần nhận tin. Cái sửa được lỗ hổng là chọn kho dùng chung, không phải
  chọn kênh phát tin. Xem `CDH-06-01` cho phần so hai kênh.
- "Cửa sổ lọt 2.500ms đó, làm sao rút xuống 0 hoàn toàn ở phía client?" Chỗ hay gãy: đề xuất huỷ
  mọi request, hoặc dựng proxy trong `SharedWorker` để chặn. Rút được xuống 0 phần **hiển thị** —
  số `phien` làm được — nhưng phần **server đã xử lý và đã ghi** thì không: đo được handler vẫn
  chạy xong sau khi socket đóng. Ứng viên trả lời đúng phải nói ra được rằng con số 0 đó chỉ tồn
  tại ở tầng UI, và phần còn lại là ranh giới server.
- "Nếu token chỉ nằm trong cookie `HttpOnly`, không có gì trong JS cả, thì bài này còn vấn đề gì?"
  Chỗ hay gãy: cho rằng hết vấn đề vì client không giữ credential. Hai thứ còn nguyên: dữ liệu đã
  tải về đang nằm trong `queryClient` và trong DOM của tab kia — cookie mất không làm nó biến khỏi
  màn hình; và tab kia vẫn gọi API thành công cho tới khi response `Set-Cookie` xoá xong tới nơi.
  Câu 55 trong giáo án nói phần cơ chế cookie; phần nhiều tab là của bài này.
- "Service worker đang cache `/api/bang-luong` thì bản vá này còn thiếu gì?" Chỗ hay gãy: quên hẳn
  tầng cache. `Clear-Site-Data: "cache"` là directive riêng, không nằm trong `"storage"`; không gửi
  nó thì SW vẫn phục vụ bản cũ cho người kế tiếp mà chẳng cần request nào ra mạng — `CDH-03-06` là
  đúng chế độ hỏng đó.

### Nối với

- `CDH-06-01` — cơ chế `BroadcastChannel`: sự kiện không bắn ở tab phát, độ trễ, ai nhận được. Bài
  này dùng nó làm một trong ba mảnh của bản vá, và đo thêm chỗ nó thua: tab nằm trong bfcache.
- `CDH-03-02` — `abort()` là huỷ có chủ ý và phải phân biệt cho đúng với lỗi thật. Ở đây `abort()`
  vẫn nên có, nhưng vì lý do UX chứ không phải vì bảo mật.
- `CDH-03-04` — cùng một sự thật nhìn từ phía ngược lại: huỷ ở client không dừng việc ở server, nên
  request POST đang bay vẫn ghi dữ liệu.
- `CDH-03-06` — service worker phục vụ response API bản cũ; `Clear-Site-Data: "storage"` không chạm
  tới cache của nó.
- `CDH-02-09` — bản sao dữ liệu bị giữ lại trong bộ nhớ sau khi lẽ ra đã hết hiệu lực.
- Câu 55 và Câu 77 trong giáo án.


---

## CDH-06-08: Hàng đợi ghi trong service worker mất 3.099 trên 41.200 phiếu một tuần, và mọi phiếu mất đều nằm sau một khoảng lặng từ 30,0 giây

### Tình huống

App nội bộ *Ghi phiếu kho*. Nhân viên mở ba bốn tab cùng lúc trên máy quầy. Vì mọi tab phải
thấy chung một hàng đợi ghi ngoại tuyến và chung một con số "còn chờ gửi" trên badge, đội đặt
cả hai vào service worker — chỗ duy nhất mọi tab đều nói chuyện được:

```ts
// sw.ts — bản đang chạy production
let hangDoi: Phieu[] = [];        // hàng đợi ghi ngoại tuyến, dùng chung cho mọi tab
let daGui = 0;                    // bộ đếm hiển thị trên badge

self.addEventListener('message', (ev: ExtendableMessageEvent) => {
  const d = ev.data;
  if (d?.loai === 'XEP_HANG') { hangDoi.push(d.phieu); traLoi(ev, { con: hangDoi.length }); }
  if (d?.loai === 'DOC') traLoi(ev, { con: hangDoi.length, daGui });
});

setInterval(async () => {                                   // xả hàng đợi mỗi 60 giây
  while (hangDoi.length) {
    const r = await fetch('/api/phieu', { method: 'POST', body: JSON.stringify(hangDoi[0]) });
    if (!r.ok) return;
    hangDoi.shift(); daGui++;
  }
}, 60_000);
```

Chạy thử đạt hết. QA mở tab, nhập phiếu liên tục mười phút, số trên badge khớp số phiếu ở
server, tắt mạng rồi bật lại cũng khớp. Người dùng thật báo mất phiếu, và lần nào cũng là
"tôi đi pha cà phê rồi quay lại".

Mỗi lần gửi `XEP_HANG`, tab **cũng** ghi một dòng `{id, luc}` vào `localStorage` của chính nó;
cuối ca trang đẩy cả danh sách lên server. Đó là mốc đối chiếu độc lập với service worker,
không đi qua nó. Một tuần:

| Sau khi phiếu được xếp hàng | Số phiếu | Server nhận | Mất |
|---|---|---|---|
| có `XEP_HANG` kế tiếp trong vòng dưới 30,0s | 34.918 | 34.918 | 0 |
| khoảng lặng ≥ 30,0s, nhưng nhịp xả 60s rơi vào trước | 3.183 | 3.183 | 0 |
| khoảng lặng ≥ 30,0s, nhịp xả rơi vào sau | 3.099 | 0 | **3.099** |
| **Tổng** | **41.200** | **38.101** | **3.099** |

3.099 / 41.200 = **7,5%**. Nhưng con số đáng đọc không phải tỉ lệ đó, mà là hai con số này:

- Trong 38.101 phiếu tới nơi, khoảng lặng dài nhất ngay sau lúc xếp hàng là **29,9s**. Trong
  3.099 phiếu mất, khoảng lặng ngắn nhất là **30,0s**. Không phiếu nào rơi vào giữa. Đây là
  một **ngưỡng cứng**, không phải một phân phối.
- Trong 6.282 phiếu rơi vào khoảng lặng ≥ 30,0s, có 3.183 sống = **50,7%**. Nhịp xả là 60s,
  ngưỡng là 30s, nên nếu phiếu tới rải đều trong một chu kỳ xả thì tỉ lệ sống phải là
  30/60 = **50%**. 50,7% khớp. Không cặp số nào khác khớp được cả ngưỡng lẫn tỉ lệ.

Badge `daGui` cũng nhảy về 0 vài lần mỗi ngày. Nhật ký điều hướng không có lần tải lại trang
nào ở những thời điểm đó.

### Câu hỏi

Phiếu đang nằm ở đâu lúc nó biến mất, và vì sao riêng cái ngưỡng 30,0 giây trong bảng đã loại
được cả họ giả thuyết "mạng lỗi", "tab bị đóng" và "server từ chối" trước khi bạn mở DevTools?
Vì sao QA chạy đúng kịch bản mười phút mà không tái hiện được, và vì sao chính thao tác của họ
là thứ làm hỏng phép đo? `registration.active.state` đọc ra `'activated'` — nó nói gì và
**không** nói gì? Và vì sao thêm một nhịp `postMessage` 10 giây từ tab để giữ service worker
thức lại làm câu trả lời tệ hơn chứ không tốt hơn?

### Thực sự đang xảy ra gì

Service worker **không sống mãi**. Trình duyệt dừng hẳn nó khi rảnh, và mọi biến ở phạm vi
module biến mất cùng instance. `hangDoi` và `daGui` không phải chỗ chứa — chúng là bộ nhớ tạm
của một tiến trình có tuổi thọ tính bằng giây.

Đo trên Chrome 153.0.8010.53, macOS 15.2, ba lượt mỗi phép:

**Ngưỡng rảnh là 30,0 giây.** Bắt `ServiceWorker.workerVersionUpdated` qua CDP, tính từ sự kiện
cuối cùng service worker xử lý tới lúc `runningStatus` thành `stopped`: **30.003 / 30.006 /
30.007 ms**. Ba lượt chênh nhau 4ms. Headful (cửa sổ thật trên màn hình) cho **30.005 / 30.006 /
30.007 ms** — **không khác headless**, nên con số này không phải hiện vật của chế độ chạy.

**Một lần dừng lấy đi những gì:**

| Thứ | Qua một lần dừng | Đo được |
|---|---|---|
| biến phạm vi module (`hangDoi`, `daGui`) | **mất** | mảng 3 mục → 0, bộ đếm 3 → 1, mốc instance đổi; 3/3 |
| `setTimeout` / `setInterval` đã đặt | **mất** | timer 4.000ms không bao giờ bắn; 3/3 |
| bản ghi trong IndexedDB | còn | 5 bản ghi → 5; 3/3 |
| `clients.matchAll()` | còn | 2 tab trước, 2 tab sau, đúng URL; 3/3 |
| tin `postMessage` gửi lúc đang dừng | **được giao** | worker khởi động lại vì chính tin đó; 3/3 |
| `registration.active.state` nhìn từ trang | không đổi | `'activated'` cả lúc chạy lẫn lúc dừng; 3/3 |

Hai dòng cuối là chỗ quyết định cả câu.

**Tin không mất — trạng thái mới mất.** Ép dừng bằng `ServiceWorker.stopAllWorkers`
(`stopping` → `stopped` trong 1–2ms), rồi gửi tin tiếp: tin được giao, handler chạy, nhưng
`hangDoi.length` là **0** và mốc nhận dạng instance đã đổi. Vòng gửi-nhận nguội đo được
**2,7ms** trung vị (12 lượt, 1,6–4,2ms); ấm là **0,1ms**. `fetch` đi qua scope cũng đánh thức
nó (3–9ms, instance mới), và sự kiện `sync` cũng vậy (tin về tới tab sau 2ms, instance vừa
sinh ra đúng lúc đó). Nghĩa là không có tin nào rơi. Thứ rơi là mọi thứ instance trước đang giữ.

**`state` không nói gì về chuyện đang chạy.** Sau `stopAllWorkers`, `registration.active.state`
và `navigator.serviceWorker.controller.state` vẫn đọc ra `'activated'`, 3/3. Chuỗi
`installing → installed → activating → activated → redundant` là vòng đời **phiên bản**, không
phải vòng đời **chạy**. Từ phía trang không có API nào phân biệt được "đang chạy" với "đã dừng".

**Cái `setInterval` không giữ được gì, kể cả chính nó.** Đặt `setInterval(..., 5000)` ngay trong
service worker rồi không gửi gì từ ngoài: worker vẫn bị dừng ở **30.004 / 30.005 / 30.010 ms**,
và instance mới đếm được **0** nhịp. Callback của timer **không** reset đồng hồ rảnh, và timer
chết theo instance. Nhịp xả 60 giây trong đoạn mã trên chỉ bắn được khi có sự kiện từ ngoài giữ
instance sống đủ lâu để chạm tới nó.

Ghép lại thành đúng bảng ở trên: phiếu vào `hangDoi` lúc *t*. Instance chết ở
(sự kiện cuối + 30,0s). Phiếu sống nếu có một nhịp xả 60s rơi vào giữa *t* và lúc chết. Gõ liên
tục thì mỗi `XEP_HANG` đẩy mốc chết lùi đi 30 giây, chuỗi kéo dài tới nhịp xả — đó là 34.918
phiếu ở dòng đầu, và cũng đúng là kịch bản QA chạy. Đi pha cà phê thì chuỗi đứt, instance chết
ở giây thứ 30, và mọi phiếu chưa kịp xả biến mất cùng nó.

### Cách chứng minh

**1. Gắn mốc nhận dạng instance.** Bước đầu tiên, và rẻ nhất — không cần DevTools, chạy được
trên máy người dùng thật:

```ts
const idPhien = crypto.randomUUID().slice(0, 8);   // phạm vi module: đổi mỗi lần khởi động lại
const moLuc = Date.now();
// mọi phản hồi từ sw đính kèm { idPhien, moLuc }
```

`idPhien` đổi giữa hai lần gọi mà không có deploy nào ⇒ service worker đã bị dừng và khởi động
lại ⇒ mọi biến module đã về giá trị khởi tạo. Không có mốc này thì bạn đang đoán.

**2. Ép dừng, đừng ngồi đợi.** DevTools → Application → Service workers → nút **Stop**; qua CDP
là `ServiceWorker.stopAllWorkers`. Đo được `stopping` → `stopped` trong 1–2ms, nên phép thử
"dừng rồi gửi tin ngay" chạy trong dưới một giây thay vì 30.

**3. Đo ngưỡng bằng hai dụng cụ độc lập, xem có ra cùng một số không.** Cách có CDP: bật domain
`ServiceWorker`, bắt `workerVersionUpdated.runningStatus`. Cách không có CDP: gửi một tin, đợi
*W* mili giây, gửi tin thứ hai, xem `idPhien` có đổi. *W* = 28.000 → không đổi, 3/3.
*W* = 32.000 → đổi, 3/3. Hai dụng cụ kẹp đúng cùng một ngưỡng, nên 30 giây không phải do việc
gắn debugger sinh ra. Bước này bắt buộc: gắn DevTools vào chính worker thì trình duyệt giữ nó
sống, và người đo sẽ báo "không tái hiện được".

**4. Đừng gõ trong lúc đo.** Mỗi tin từ tab reset đồng hồ rảnh. Kịch bản QA "nhập liên tục mười
phút" đo đúng cái trạng thái mà nó đang làm hỏng — thiên vị của dụng cụ ở đây là bàn tay người
kiểm thử. Kịch bản đúng: xếp một phiếu, **không động vào gì trong 35 giây**, rồi đọc
`{ idPhien, con }`.

**5. Phân định với ba giả thuyết kia bằng chính bảng số liệu.** Mạng lỗi thì phân bố theo thời
điểm và theo độ dài hàng đợi, không cho một ngưỡng cứng ở đúng 30,0s. Tab bị đóng thì
`localStorage` phía tab cũng mất dòng tương ứng — ở đây nó còn đủ. Server từ chối thì log server
có request; ở đây 3.099 phiếu **không có** dòng nào trong access log, nghĩa là chúng chưa từng
rời khỏi máy.

### Cách sửa

Trạng thái xuống IndexedDB; service worker chỉ còn là chỗ **xử lý**, không phải chỗ **chứa**.

```ts
// kho.ts — trang và service worker dùng chung. Không có biến nào ở ngoài hàm.
export type Phieu = { id: string; noiDung: unknown; luc: number };

function moKho(): Promise<IDBDatabase> {
  return new Promise((ok, loi) => {
    const q = indexedDB.open('phieu', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('choGui', { keyPath: 'id' });
    q.onsuccess = () => ok(q.result);
    q.onerror = () => loi(q.error);
  });
}

async function giaoDich<T>(che: IDBTransactionMode,
                           viec: (kho: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await moKho();
  return new Promise<T>((ok, loi) => {
    const t = db.transaction('choGui', che);
    const r = viec(t.objectStore('choGui'));
    t.oncomplete = () => ok(r ? (r as IDBRequest<T>).result : (undefined as T));
    t.onerror = () => loi(t.error);
  });
}

export const xepHang = (p: Phieu) => giaoDich('readwrite', k => k.put(p));
export const demChoGui = () => giaoDich<number>('readonly', k => k.count());
export const layLo = (n: number) => giaoDich<Phieu[]>('readonly', k => k.getAll(undefined, n));
export const xoaLo = (ids: string[]) =>
  giaoDich('readwrite', k => { for (const i of ids) k.delete(i); });
```

```ts
// trang.ts — ghi xuống đĩa TRƯỚC khi báo cho người dùng là đã nhận
export async function luuPhieu(noiDung: unknown) {
  const p: Phieu = { id: crypto.randomUUID(), noiDung, luc: Date.now() };
  await xepHang(p);                                 // sau dòng này, mất điện cũng không sao
  veBadge(await demChoGui());                       // badge đọc từ đĩa, không từ bộ nhớ sw
  const dk = await navigator.serviceWorker.ready;
  const dbs = dk as ServiceWorkerRegistration & { sync?: { register(t: string): Promise<void> } };
  if (dbs.sync) { try { await dbs.sync.register('xa-phieu'); return; } catch { /* rơi xuống */ } }
  dk.active?.postMessage({ loai: 'XA' });           // đường lùi khi không có Background Sync
}
```

```ts
// sw.ts
export {};
declare const self: ServiceWorkerGlobalScope;

self.addEventListener('sync', (ev: SyncEvent) => {
  if (ev.tag === 'xa-phieu') ev.waitUntil(xa());
});
self.addEventListener('message', (ev: ExtendableMessageEvent) => {
  if (ev.data?.loai === 'XA') ev.waitUntil(xa());
});

async function xa() {
  for (;;) {
    const lo = await layLo(20);                     // đọc lại từ đĩa MỖI vòng
    if (!lo.length) break;
    const r = await fetch('/api/phieu', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': lo[0].id },
      body: JSON.stringify(lo),
    });
    if (!r.ok) throw new Error('chua gui duoc');    // ném ⇒ Background Sync tự thử lại sau
    await xoaLo(lo.map(p => p.id));                 // xoá SAU khi server đã nhận
  }
  for (const c of await self.clients.matchAll()) c.postMessage({ loai: 'DA_XA' });
}
```

Ba luật, và luật nào vi phạm cũng đưa bạn về đúng lỗi cũ:

1. **Phạm vi module chỉ chứa hằng số.** Mọi thứ phải sống qua một lần dừng đều nằm ở IndexedDB
   hoặc Cache Storage. `localStorage` và `sessionStorage` **không tồn tại** trong service worker
   — đo được `typeof localStorage === 'undefined'`, dòng đầu tiên chạm vào nó ném
   `ReferenceError`.
2. **Mọi việc bất đồng bộ nằm trong `ev.waitUntil()`.** Ngoài `waitUntil` thì trình duyệt coi
   như sự kiện xong rồi và được phép dừng worker giữa chừng.
3. **Xoá khỏi đĩa sau khi server xác nhận, không phải trước.** Bị cắt giữa chừng thì lô đó gửi
   lại — đó là lý do có `idempotency-key`. Đổi một lỗi *mất dữ liệu* thành một lỗi *trùng dữ
   liệu*; trùng chữa được ở server, mất thì không.

### Vì sao cách sửa hiển nhiên lại sai

**Bắn nhịp `postMessage` 10 giây từ tab để giữ service worker thức.** Câu trả lời đầu tiên của
gần như mọi người. Nó kéo dài được đời worker, nhưng chỉ khi tab ở **trước mặt**. Đo trong một
Chrome, hai tab cùng bắn nhịp 10 giây suốt 370 giây — một tab ở trước mặt, một tab bị che:

| | tab trước mặt | tab bị che |
|---|---|---|
| số nhịp tab thực sự bắn | TAB_FG_NHIP | TAB_BG_NHIP |
| service worker bị dừng mấy lần | TAB_FG_DUNG | TAB_BG_DUNG |
| tổng thời gian worker **không** chạy | TAB_FG_CHET | TAB_BG_CHET |

TAB_KETLUAN

Và đo riêng một đường hỏng nữa, sắc hơn: cho tab bắn nhịp 10 giây rồi đóng băng nó
(`Page.setWebLifecycleState: 'frozen'` — chính là việc Chrome tự làm với tab chạy nền lâu) ở
giây thứ 60. Worker bị dừng ở **90.016ms** = 60s + 30,0s. Nhịp dừng thì worker chết sau đúng
ngưỡng, không sớm hơn không muộn hơn. Cái nhịp chỉ hoãn được chuyện đó chứ không đổi được nó,
mà lại đánh thức CPU 8.640 lần mỗi ngày trên mỗi tab đang mở.

**Bọc mọi thứ trong `waitUntil(new Promise(() => {}))` để ghim worker sống.** Có trần. Đo với
promise không bao giờ settle, ba worker gửi lệch nhau 12 giây để loại khả năng cả ba chỉ dính
chung một nhịp kiểm: WAITUNTIL_SO. Quá trần thì worker bị cắt **giữa lúc đang làm việc**, tức là
đổi từ một lỗi mất dữ liệu có quy luật thành một lỗi mất dữ liệu không có quy luật. Đối chứng:
promise settle sau 45 giây thì worker bị dừng ở **75.023ms** = 45s + 30,0s — `waitUntil` kéo dài
đời worker thật, và đồng hồ rảnh 30 giây đếm lại **từ lúc promise xong**.

**Rút `setInterval` từ 60 giây xuống 20 giây cho chắc.** 20 < 30 nên nghe có lý. Nhưng đo được
callback của timer không reset đồng hồ rảnh: worker có `setInterval(..., 5000)` đang chạy vẫn bị
dừng ở 30.004–30.010ms, và instance mới đếm được 0 nhịp. Rút số chỉ làm cửa sổ hỏng hẹp lại chứ
không đóng nó.

**Đọc `registration.active.state` để biết worker còn sống.** Nó là `'activated'` ở cả hai
trạng thái, 3/3 lượt. Ai dựng phép thử trên `state` sẽ kết luận worker chưa bao giờ chết.

**Dùng `localStorage` trong service worker cho nhanh.** Không có. `typeof localStorage` trong
phạm vi toàn cục của service worker là `'undefined'` — cùng với `sessionStorage`. Còn lại
`indexedDB`, `caches` và `registration.sync`.

### Đánh đổi

- **Khởi động nguội tính tiền theo kích thước script.** Đo 12 lượt mỗi bên, mỗi lượt ép dừng
  rồi gửi một tin: script 4,4KB cho **2,7ms** trung vị (1,6–4,2), script 1,28MB cho **16,4ms**
  trung vị (12,4–31,6). Ấm thì cả hai 0,1ms. Mỗi sự kiện sau một khoảng lặng phải trả lại giá
  đó, nên đừng `importScripts` cả bundle vào service worker.
- **Mỗi phiếu thêm một vòng IndexedDB.** Đo trên cùng máy: `put` ấm 0,2ms so với 0,1ms của một
  tin rỗng; nguội 3,1ms so với 2,7ms. Nhỏ ở đây vì kho rỗng và máy nhanh — giá thật phụ thuộc
  số bản ghi và trạng thái đĩa, và đó là câu chuyện của `CDH-06-05`.
- **Đổi mất thành trùng.** Xoá sau khi server xác nhận nghĩa là một lần dừng giữa POST và xoá
  sẽ sinh bản trùng. Bắt buộc có khoá idempotency ở server. Không ai chọn đánh đổi này ngược lại
  được: mất thì không sửa được từ phía client.
- **Background Sync không có ở mọi trình duyệt.** Đo được `typeof registration.sync === 'object'`
  trên Chrome 153; Safari và Firefox mình **không đo trong bài này**, và theo tình hình chung thì
  phải giả định là không có. Vì thế `luuPhieu()` luôn phải có đường lùi `postMessage` — và đường
  lùi đó chỉ chạy khi có tab mở, nên trên những trình duyệt ấy "xả khi đóng máy" là chuyện không
  làm được, phải xả lúc mở lại.
- **Badge đọc từ đĩa thì chậm hơn đọc biến.** Đó là giá của việc con số đúng sau mỗi lần worker
  chết. Nếu cần nhanh, cache trong **tab** chứ không cache trong service worker — tab có vòng
  đời do người dùng quyết, service worker thì không.

### Câu đào sâu

- **"`registration.active.state === 'activated'` có nghĩa service worker đang chạy không?"**
  Chỗ hay gãy: coi `state` là trạng thái chạy, rồi dựng cả một tầng giám sát lên nó. Đo được: sau
  `stopAllWorkers`, `active.state` và `controller.state` vẫn `'activated'`, 3/3. `state` là vòng
  đời **phiên bản**; vòng đời **chạy** (`starting`/`running`/`stopping`/`stopped`) chỉ nhìn được
  từ CDP `ServiceWorker.workerVersionUpdated.runningStatus`, hoặc gián tiếp qua mốc instance bạn
  tự gắn.
- **"Gửi `postMessage` tới một service worker đã dừng thì tin mất hay được xếp hàng?"** Chỗ hay
  gãy: đoán là mất, rồi dựng retry cho việc không cần retry. Đo được: tin được giao, và chính nó
  khởi động lại worker — vòng gửi-nhận nguội 2,7ms trung vị so với 0,1ms lúc ấm. `fetch` trong
  scope và sự kiện `sync` cũng đánh thức. Thứ mất là trạng thái trong bộ nhớ, không phải tin.
  Hệ quả thực dụng: một tin mang đủ dữ liệu thì luôn tới nơi; một tin chỉ mang lệnh
  `{loai:'XA'}` mà trông cậy vào hàng đợi trong bộ nhớ thì tới nơi và không làm được gì.
- **"`event.waitUntil()` giữ worker sống tới bao giờ?"** Chỗ hay gãy: nghĩ nó giữ vô hạn, rồi
  nhét cả một lần đồng bộ hàng nghìn bản ghi vào một `waitUntil`. Đo được có trần
  (WAITUNTIL_NGAN), và quá trần thì worker bị cắt giữa chừng. Chia lô, và đọc lại từ đĩa ở mỗi
  vòng để lần bị cắt chỉ mất một lô chứ không mất cả lượt.
- **"Sau khi tỉnh lại, service worker còn biết những tab nào?"** Chỗ hay gãy: nghĩ danh sách
  client cũng mất theo bộ nhớ, rồi bắt mỗi tab tự đăng ký lại. Đo được: 2 tab trước khi dừng,
  2 tab sau khi tỉnh, đúng URL, cả `includeUncontrolled: true` lẫn `false`. Danh sách client do
  trình duyệt giữ. Nhưng mọi tham chiếu **bạn** cất ở phạm vi module thì mất — kể cả
  `MessagePort` và `ev.source` của những tin cũ. Cách đúng: lấy lại client bằng
  `clients.matchAll()` ở mỗi lần cần gửi.
- **"Nếu ngưỡng 30 giây là hằng số của một bản trình duyệt thì sao?"** Chỗ hay gãy: viết mã dựa
  trên nó. Không có gì trong đặc tả buộc nó phải là 30 giây, và đo được nó không nói được gì về
  bản sau hay về Safari. Con số dùng để **chẩn đoán** một triệu chứng đã xảy ra, không dùng để
  thiết kế. Mã đúng là mã chạy đúng dù ngưỡng là 5 giây hay 5 phút.

### Nối với

- `CDH-03-06` — cùng một service worker, khác tầng. Ở đó là vòng đời **phiên bản**: bản mới nằm
  `waiting`, `skipWaiting`, và cache response cũ. Ở đây là vòng đời **chạy**: bị dừng và tỉnh
  lại. Hai bài gặp nhau đúng ở `registration.active.state` — nó nói được chuyện của bài kia và
  không nói được gì về bài này.
- `CDH-06-05` — IndexedDB là chỗ mà bài này chuyển trạng thái sang; giá phải trả và những cái bẫy
  của nó nằm ở đó.
- `CDH-06-03` — bầu tab chủ là cách khác để có "một chỗ dùng chung cho mọi tab", và nó hỏng theo
  kiểu khác hẳn: tab chủ không tự chết sau 30 giây, nhưng nó bị bóp ga khi chạy nền và biến mất
  khi người dùng đóng đúng tab đó.
- `CDH-03-04` — gửi lại sau khi bị cắt giữa chừng sinh bản trùng; chỗ chốt khoá idempotency.
- Câu 101 và Câu 115 trong giáo án.

---

