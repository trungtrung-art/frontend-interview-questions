# Chế độ hỏng — Pipeline dựng hình

Mảng 5 của 7. Xem [README](./README.md) để biết khuôn câu và cách dùng.

---

## CDH-05-01: Danh sách ảo hoá chỉ vẽ 20 dòng, vòng đo chiều cao vẫn tốn 70ms mỗi lần cuộn, và tách đọc khỏi ghi chỉ hạ xuống 5ms

### Tình huống

Bảng nhật ký 25.000 dòng, chiều cao mỗi dòng phụ thuộc nội dung nên phải đo. Bản ảo hoá dựng đủ
25.000 chỗ giữ chỗ lúc mount, mỗi lần cuộn chỉ đổ nội dung cho 20 dòng trong khung nhìn:

```html
<div class="khung">        <!-- height:600px; overflow-y:auto -->
  <div id="ds"></div>      <!-- 25.000 con, mỗi mục một <div class="dong"> -->
</div>
```

```ts
// dựng một lần lúc mount: 25.000 div rỗng, mỗi cái cao 34px
for (const _ of muc) ds.append(Object.assign(document.createElement('div'), { className: 'dong' }));

// chạy mỗi lần scroll
function veKhungNhin(dau: number) {
  for (let i = dau; i < dau + 20; i++) {
    const d = ds.children[i] as HTMLElement;
    d.textContent = muc[i].noiDung;      // ghi
    cao[i] = d.offsetHeight;             // đọc — ngay sau khi ghi
  }
  capNhatBangOffset(cao);
}
```

Performance panel: một tác vụ **70ms** lặp lại mỗi lần cuộn, gần như toàn bộ là các khối `Layout`
xếp sát nhau. Paint chỉ chạm đúng 20 dòng — ảo hoá đang làm việc của nó. Cùng vòng lặp ấy, cùng
20 lần đọc, trên container chỉ có 20 con: **0,40ms**.

### Câu hỏi

Hai bên đều đúng 20 lần đọc. Vì sao một bên 0,40ms còn bên kia 70ms — 3,5ms cho **một** lần đọc
`offsetHeight`? Và vì sao bản vá sách giáo khoa, gộp hết lệnh ghi ra trước rồi mới đọc, chỉ hạ
70ms xuống 5ms chứ không xuống 0,4ms?

### Thực sự đang xảy ra gì

**Bốn bước của một khung hình.** Trình duyệt không vẽ lại khi bạn ghi vào DOM. Nó đánh dấu bẩn,
rồi cuối tác vụ chạy một lượt bốn bước, mỗi bước ăn kết quả của bước trước:

1. **Tính style** — CSS và DOM ra `ComputedStyle`.
2. **Layout** — style và nội dung ra hộp: vị trí, kích thước. Kết quả là **cây bố cục**, không
   phải cây DOM.
3. **Paint** — hộp ra danh sách lệnh vẽ, theo lớp.
4. **Composite** — ghép lớp, đẩy lên GPU.

Ghi rẻ vì nó chỉ đặt cờ. Đọc một thuộc tính bố cục phá được sự hoãn ấy: `offsetHeight` phải trả
giá trị đúng **ngay bây giờ**, nên Chrome chạy luôn bước 1 và 2 giữa chừng tác vụ — **buộc layout
đồng bộ**. Bước 3 và 4 vẫn đợi cuối khung hình.

Ghi gì thì bẩn tới bước nào — đo bằng `Performance.getMetrics`, mỗi vòng 20 bước:

| vòng lặp 20 bước | `RecalcStyleCount` | `LayoutCount` |
|---|---|---|
| chỉ đọc `offsetHeight`, không ghi gì | 0 | 0 |
| chỉ ghi `textContent`, không đọc gì | 0 | 0 |
| ghi `textContent` → đọc `offsetHeight` | 20 | **20** |
| ghi `style.color` → đọc `getComputedStyle().color` | 20 | 0 |
| ghi `style.opacity` → đọc `offsetHeight` | 20 | 0 |
| ghi `style.transform` khi đã có sẵn transform → đọc `offsetHeight` | 16 | 0 ¹ |
| ghi `style.transform` từ `none` → đọc `offsetHeight` | 20 | **20** |
| ghi `style.top` (`position:relative`) → đọc `offsetHeight` | 20 | **20** ¹ |

¹ máy đếm ra 1 và 21; lượt dư là của dòng chuẩn bị chạy trước khi bấm giờ.

Hai dòng đầu hay bị bỏ qua nhất: **đọc không đắt, ghi không đắt**, chỉ xen kẽ mới đắt — ai bảo
"`getBoundingClientRect` là hàm chậm" thì chúng bác bỏ thẳng. Hai dòng transform thì phân biệt
**thêm** transform lần đầu (phần tử thành containing block, là thay đổi hình học thật) với đổi
giá trị của transform đã có (không chạm layout).

**Vì sao một lần buộc layout tốn 3,5ms.** Nó không tính riêng phần tử bạn vừa đọc mà chạy từ
**gốc layout** — tổ tiên gần nhất bao hết chỗ bẩn, ở đây là `#ds` — rồi đi qua danh sách con của
gốc đó. Con sạch dùng lại kết quả cũ, nhưng vẫn phải **ghé qua**. `#ds` có 25.000 con.

Giữ nguyên 20 lần đọc, chỉ đổi số con của `#ds`:

| số con của `#ds` | cả vòng (ms) | `LayoutCount` | `LayoutDuration` (ms) | mỗi lần buộc layout (ms) |
|---|---|---|---|---|
| 20 | 0,40 | 20 | 0,30 | 0,0149 |
| 5.000 | 12,37 | 20 | 12,26 | 0,613 |
| 10.000 | 23,73 | 20 | 23,54 | 1,177 |
| 25.000 | 70,30 | 20 | 70,04 | 3,502 |

Tách 70ms thành các phần cộng đúng:

| phần cộng | ms | truy ngược |
|---|---|---|
| chính dòng vừa bị ghi, mỗi lần | 0,015 | đo thẳng ở điều kiện 20 con: 0,30 ÷ 20 lần |
| đi qua 24.980 anh em sạch, mỗi lần | 3,487 | 3,502 − 0,015 |
| **một lần buộc layout** | **3,502** | cộng hai dòng trên |
| × 20 lần đọc | **70,0** | đối chiếu `LayoutDuration` đo được: 70,04 |

Chia tiếp: 3,487 ÷ 24.980 = **0,00014ms**, chừng 140ns mỗi anh em sạch mỗi lượt. Cùng phép chia ở
5.000 con cho 120ns, ở 10.000 con cho 116ns — hằng số không phẳng hẳn, ở 25.000 cao hơn chừng 20%.

```
thời gian vòng lặp ≈ số lần đọc × (0,015ms + 0,00013ms × số con của gốc layout)
```

Hai thừa số, không phải một. Vòng lặp chạm thừa số trái — 20 lần đọc — còn 70ms nằm gần hết ở
thừa số phải, thứ không liên quan tới 20 dòng đang vẽ.

### Cách chứng minh

**1. Đếm lượt layout, đừng nhìn ngọn lửa trong Performance panel.**

```js
await goi('Performance.enable');
const met = async () => Object.fromEntries(
  (await goi('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));

const a = await met();  veKhungNhin(dau);  const b = await met();
console.log(b.LayoutCount - a.LayoutCount, (b.LayoutDuration - a.LayoutDuration) * 1000);
```

`LayoutCount` bằng **đúng số lần đọc** thì chẩn đoán đọc-sau-ghi đã xong. Bằng 1 thì vòng lặp gộp
sẵn rồi, 70ms đến từ chỗ khác — đừng sửa cái không hỏng. Đếm ở đây, đừng trông vào
cảnh báo `[Violation] Forced reflow`: vòng 2.000 lần đọc-sau-ghi không đẩy ra dòng nào qua
`Log.entryAdded`.

**2. Hai phép đối chứng.** Một vòng chỉ đọc, một vòng chỉ ghi; cả hai phải cho `LayoutCount` bằng
0. Vòng **chỉ đọc** ra khác 0 nghĩa là có thứ khác đánh bẩn bố cục giữa các bước — chế độ hỏng
khác hẳn.

**3. Chia `LayoutDuration` cho `LayoutCount`.** 3,5ms một lượt là con số của một **container**,
không phải của dòng chữ cao 34px.

**4. Phép phân định: giữ nguyên số lần đọc, đổi số con.** Thiếu bước này thì không tách được "đọc
quá nhiều lần" khỏi "mỗi lần đọc quá đắt", hai nguyên nhân cần hai bản vá khác nhau. Cắt container
xuống 20 con rồi chạy lại đúng vòng lặp cũ: 70ms tụt về 0,40ms thì số lần đọc chưa bao giờ là vấn
đề.

12 lượt ở 25.000 con nằm trong 60,8–94,3ms, trung vị 67,1. Phân giải `performance.now()` đo được
là 0,1ms, nên ±20% ấy là dao động thật chứ không phải nhiễu dụng cụ — đừng đặt tên cơ chế cho nó.
Thứ đáng tin là **tỉ số** 14 lần.

### Cách sửa

Hai lớp, **thứ tự** là phần đáng học.

**1. Gỡ anh em khỏi cây bố cục.** Đo ở 25.000 chỗ giữ chỗ, 20 lần đọc, vòng lặp xen kẽ không sửa
dòng nào:

| chỗ giữ chỗ để thế nào | cả vòng (ms) | so với rẻ nhất | vì sao |
|---|---|---|---|
| `display:none` | 0,33 | 1× | không sinh hộp, không có gì để ghé qua |
| `display:inline-block` | 0,33 | 1× | 24.980 phần tử inline gộp vào **một** hộp block ẩn danh |
| block thường (bản trong bài) | 64,4 | 195× | 25.000 hộp, ghé qua từng cái |
| `visibility:hidden` | 80,0 | 242× | vẫn sinh đủ hộp, chỉ giấu pixel |
| `height:0; overflow:hidden` | 82,0 | 248× | vẫn sinh đủ hộp |

Dòng `inline-block` dạy được nhiều nhất: cùng số node DOM với dòng block, lệch 195 lần, vì `#ds`
thấy 21 con trong cây bố cục thay vì 25.001. Đơn vị đếm là **con của gốc layout trong cây bố
cục** — DevTools Elements không cho bạn con số đó. Bản vá thật là ảo hoá cho ra ảo hoá: gỡ hẳn
dòng ngoài khung nhìn khỏi DOM, giữ chiều cao cuộn bằng thẻ đệm; buộc phải giữ chỗ giữ chỗ thì
`display:none` chúng.

**2. Tách đọc khỏi ghi.** Vẫn phải làm, nhưng hãy biết nó mua được gì:

```ts
function veKhungNhin(dau: number) {
  for (let i = dau; i < dau + 20; i++)
    (ds.children[i] as HTMLElement).textContent = muc[i].noiDung;     // ghi hết
  for (let i = dau; i < dau + 20; i++)
    cao[i] = (ds.children[i] as HTMLElement).offsetHeight;            // rồi mới đọc
  capNhatBangOffset(cao);
}
```

`LayoutCount` từ 20 xuống 1, thời gian từ 70,30ms xuống **5,03ms**. Nhưng 5,03ms ấy là một lượt
đi qua 25.000 con: chi phí không biến mất, chỉ thôi bị nhân với 20.

| | 20 con | 25.000 con |
|---|---|---|
| vòng xen kẽ ("sai") | **0,40ms** | 70,30ms |
| vòng đã tách ("đúng") | 0,27ms | **5,03ms** |

Vòng lặp **sai** trên cây đúng nhanh hơn vòng lặp **đúng** trên cây sai 12,6 lần. Chỉ kịp sửa
một chỗ thì đó không phải vòng lặp. Cả hai: 0,2ms.

### Vì sao cách sửa hiển nhiên lại sai

**Nhớ lại chiều cao đã đo.** Đề xuất sớm nhất, và chính là ô "Dynamic row height → Fixed height
hoặc cache measurement" của Câu 84: bỏ hẳn phép đo nên rẻ nhất trên giấy. Nhưng chiều cao là hàm
của **bề rộng**, và bề rộng đổi. Đo 20 dòng thật:

| bề rộng khung | tổng chiều cao 20 dòng | lệch so với lúc đo |
|---|---|---|
| 760px (lúc đo) | 785px | — |
| 380px | 1.142px | **+357px (+45%)** |
| 1.200px | 680px | −105px |

Từng dòng: 34px thành 55px, 55px thành 76px — bảng offset sai trung bình 17,9px mỗi dòng, nên
trên 25.000 dòng chiều cao cuộn sai vài trăm nghìn pixel. Mỗi lần người dùng cuộn tới một dòng
được đo lại, bảng tự chữa giữa chừng nên **danh sách nhảy dưới tay họ**: bạn đổi 70ms đo được và
sửa được lấy một lỗi đúng-sai không ai dựng lại được. Cache không sai; cache **không có khoá vô
hiệu hoá** mới sai — khoá theo bề rộng content-box, bỏ trong `ResizeObserver`. Giá là đợt đo lại:
2.000 mục mất 12,3ms bằng vòng đã tách, 417ms bằng vòng xen kẽ.

**Chuyển vòng đo sang `requestAnimationFrame`.** Nghe rất đúng: đừng chặn scroll handler. Nhưng
rAF không gộp gì cả — nó đổi **lúc nào** chạy, không đổi **bao nhiêu** lượt buộc layout. Bốn bản
vá dưới đây cùng một lỗi tư duy: nhắm vào bước khác của khung hình, không phải bước 2.

| bản vá | đo được | vì sao trượt |
|---|---|---|
| chuyển vòng đo vào `requestAnimationFrame` | 68,4 / 65,5 / 70,9ms so với 74,0 / 64,2 / 65,1ms, `LayoutCount` vẫn đúng 20 | đổi lúc chạy, không đổi số lượt |
| `will-change: transform` lên container | 76,2ms so với 79,9ms — nằm gọn trong mức tản 60–94ms của chính điều kiện ấy, tức không đo được tác dụng nào | lớp là chuyện bước 4; bước 2 không biết lớp là gì |
| `contain: strict` lên chỗ giữ chỗ | 101,3ms | cắt việc **bên trong** một hộp, không cắt việc **ghé qua** nó |
| `contain: layout` lên chỗ giữ chỗ | 89,6ms | như trên |
| `content-visibility: auto` (ở 5.000 con) | 10,1ms so với 11,4ms | bớt 11%, trong khi `display:none` bớt 195 lần |

Nhầm ở đây tốn kém vì nó ra bản vá trông hiện đại, chặn mọi người đi tìm tiếp.

### Đánh đổi

- Gỡ dòng ngoài khung nhìn khỏi DOM thì mất Ctrl+F, mất ô đang focus khi nó cuộn ra ngoài, và
  trình đọc màn hình mất vị trí; `display:none` mất đúng bấy nhiêu. Bù bằng `aria-setsize`,
  `aria-posinset` và ô tìm kiếm riêng — việc thật, không phải một dòng CSS.
- Tách đọc khỏi ghi cần chỗ chứa kết quả trung gian và chỉ làm được khi lệnh ghi **không phụ
  thuộc** kết quả đọc; nội dung phải cắt theo chiều cao vừa đo thì cần hai lượt đọc–ghi thật, tức
  2 lượt layout — vẫn xa 20. Chiều cao cố định xoá sạch vòng đo nhưng cắt mất nội dung: đánh đổi
  sản phẩm, không phải kỹ thuật.
- Đo bằng một node thăm dò dùng lại thì không tách được đọc khỏi ghi, nhưng thăm dò nằm trong
  container một con nên số hạng anh em bằng 0: 5.000 mục tốn 39,9ms xen kẽ so với 31,5ms khi dựng
  sẵn rồi đọc một lượt, chỉ 1,3 lần. Cùng một lỗi hình thức, hai mức phạt chênh 150 lần, tuỳ cây.

### Câu đào sâu

- **"Vòng lặp có 20 lần đọc. Tôi không đụng vào nó, chỉ cắt container từ 25.000 con xuống 20.
  70ms còn bao nhiêu?"** Chỗ hay gãy: "vẫn khoảng 70ms vì vòng lặp không đổi". Đo được **0,40ms**.
  Người trả lời sai hình dung chi phí layout thuộc về phần tử bị đọc; nó thuộc về danh sách con
  của gốc layout. Hỏi tiếp: "phần tử bị đọc đóng góp bao nhiêu trong 3,5ms?" — 0,4%. Rồi: "lên
  50.000 mục, bản đã gộp còn 5ms không?" — không, số hạng anh em gấp đôi theo.
- **"Cùng 25.000 con trong cùng container, một lần để là `div` block, một lần thêm
  `display:inline-block`. Số nào đổi?"** Chỗ hay gãy: "không đổi, vẫn 25.000 node". Đo được 64,4ms
  so với 0,33ms: phần tử inline liên tiếp gộp vào một hộp block ẩn danh nên gốc layout thấy 21 con.
- **"`visibility:hidden` và `display:none` đều làm dòng biến mất. Cái nào cứu được vòng đo?"** Chỗ
  hay gãy: thuộc lý thuyết "một cái giữ chỗ, một cái không" mà không nối được sang chi phí. Đo:
  80,0ms so với 0,33ms — giữ chỗ là giữ hộp, giữ hộp là vẫn phải ghé qua mỗi lượt.

### Nối với

- `CDH-01-06` — cùng hình dạng ở tầng React: `useMemo` bọc đúng hàm đắt nhất mà con số không
  giảm, vì thứ nhân ra con số không nằm trong hàm được bọc. Ở đây vòng lặp được sửa đúng sách và
  99,6% chi phí vẫn ở chỗ nó không chạm tới.
- `CDH-02-09` — "Bảng chỉ hiện 200 dòng" ở đó và "chỉ vẽ 20 dòng" ở đây là cùng cái bẫy: con số
  trên màn hình không phải con số trình duyệt đang làm việc cùng. Ở đó lệch về bộ nhớ, ở đây về
  bố cục.
- Câu 53 cho hình dạng chung của layout thrashing và lời khuyên gộp đọc–ghi; câu này đo xem lời
  khuyên ấy mua được bao nhiêu. Câu 84 liệt kê đúng hiện tượng, câu này đưa số cho hai dòng của
  bảng ấy và bác bỏ một ô đề xuất trong đó. Câu 45 cho nền của bốn bước ở trên.


---

## CDH-05-02: Đổi hoạt ảnh ngăn kéo từ `left` sang `transform`, `LayoutCount` về 0, Layers panel báo có lớp riêng, mà luồng chính vẫn tốn 147ms trong mỗi giây hoạt ảnh

### Tình huống

App quản lý kho. Ngăn kéo chi tiết rộng 360px trượt vào trong 300ms — ở 60fps là 18 khung. Trên
MacBook của đội phát triển thì mượt; ở kho người dùng báo giật, Performance panel trên máy họ cho
thấy luồng chính kín đặc suốt hoạt ảnh.

```css
.ngan-keo {
  position: fixed; top: 0; bottom: 0; width: 360px;
  left: -360px;
  box-shadow: 0 0 0 rgba(0, 0, 0, 0);
  transition: left 300ms ease-out, box-shadow 300ms ease-out;
}
.ngan-keo.mo { left: 0; box-shadow: 8px 0 24px rgba(0, 0, 0, .35); }
```

Sửa theo đúng bài học ai cũng thuộc — `left` gây layout, `transform` thì không:

```css
.ngan-keo {
  transform: translateX(-360px);
  transition: transform 300ms ease-out, box-shadow 300ms ease-out;   /* box-shadow giữ nguyên */
}
.ngan-keo.mo { transform: translateX(0); box-shadow: 8px 0 24px rgba(0, 0, 0, .35); }
```

Hai bằng chứng đều nói đã xong: `LayoutCount` trong một giây hoạt ảnh **61 → 0**, và Layers panel
hiện `div.ngan-keo` có lớp compositor riêng, lý do `ActiveTransformAnimation`. Người dùng vẫn báo
giật, vẫn đúng một chỗ: khách "Kho Miền Tây" có **2.000 dòng** trong ngăn kéo, các khách khác
khoảng 400 dòng và không ai kêu.

### Câu hỏi

`LayoutCount` bằng 0 và phần tử đã có lớp compositor riêng. Vậy mỗi khung luồng chính còn làm gì?
Vì sao hai dấu hiệu ấy **không** chứng minh được hoạt ảnh chạy trên compositor, và bạn nhìn vào đâu
để biết? Vì sao chỉ khách 2.000 dòng kêu?

### Thực sự đang xảy ra gì

`box-shadow` nằm cùng `transition` với `transform`, và Chrome ghép hoạt ảnh lên compositor theo
**cả cụm**: một thuộc tính mà compositor không tự tính được là cả cụm rơi về luồng chính.
`transform` vẫn không gây layout nên `LayoutCount` bằng 0 một cách trung thực, nhưng mỗi khung vẫn
phải tính lại style, vẽ lại bóng đổ 24px và raster lại vùng đó.

Chrome 153 headless, panel 400 mục, nền 1.200 dòng, hoạt ảnh 1000ms (≈61 khung), **không có
`requestAnimationFrame` nào của trang chạy**, ba lượt mỗi biến thể:

| Biến thể | `LayoutCount` | `RecalcStyleCount` | `LayoutDuration` | Luồng chính CPU 1x | CPU 4x |
|---|---|---|---|---|---|
| `left` (panel rộng cố định) | 61 | 62 | 1,5ms | 98,3ms | 189,5ms |
| `left` (panel neo cả hai cạnh) | 61 | 62 | 53,7ms | 143,5ms | 479,9ms |
| `margin-left` | 60 | 61 | 5,6ms | 64,7ms | 229,0ms |
| **`transform` thuần** | **0** | **7** | **0** | **4,1ms** | **9,2ms** |
| `transform` + `box-shadow` | 0 | 62 | 0 | 51,7ms | 147,1ms |
| `transform` + `width` | 62 | 62 | 85,9ms | 241,1ms | 544,0ms |
| `transform` + `opacity` | 0 | 5 | 0 | 5,7ms | 9,7ms |
| `transform`, cha `overflow: hidden` | 0 | 6 | 0 | 3,2ms | 11,8ms |
| rAF tự gán `style.transform` | 0 | 62 | 0 | 32,6ms | 82,8ms |

Hai cột đếm lặp lại y hệt qua ba lượt; cột mili-giây dao động rộng (`left` ở 1x cho 89,3 / 98,3 /
157,7) nên chỉ đọc theo bậc độ lớn. Ranh giới nằm ở `RecalcStyleCount`, không ở `LayoutCount`:
**5–7** là hoạt ảnh đã sang compositor; **61–62** là luồng chính nhích hoạt ảnh từng khung.
`transform + box-shadow` nằm ở nhóm 62, ngang `left`.

Chrome nói thẳng lý do: trong trace, sự kiện `Animation` mang hai trường.

```
// Tracing.start categories: 'disabled-by-default-devtools.timeline,blink.animations,cc'
// sự kiện name === 'Animation'
{ data: { compositeFailed: 8192, unsupportedProperties: ['box-shadow'] } }
```

Chạy một loạt `transform + X` trong cùng keyframes, ba lượt mỗi cái. `Commit` là số lần luồng chính
bàn giao khung cho compositor trong 600ms: 6–8 là compositor tự chạy một mình, ~108 là luồng chính
phải tham gia liên tục.

| X thêm vào cùng keyframes | Ghép lên compositor | `compositeFailed` | `Commit` |
|---|---|---|---|
| `opacity`, `rotate`, `backdrop-filter` | có | 0 | 6–8 |
| `background-color` | **có** | 0 | 6 |
| `filter: brightness()`, `filter: grayscale()` | có | 0 | 8 |
| `filter: blur()`, `filter: drop-shadow()` | không | 4096, không nêu thuộc tính | 108 |
| `box-shadow`, `border-radius`, `color`, `clip-path` | không | 8192 | 108–112 |
| `width`, `height`, `margin-left`, `background-position` | không | 8192 | 106–108 |
| `outline-offset`, `visibility` | không | 8192 | 108 |

`background-color` **được** ghép — danh sách "chỉ `transform` và `opacity`" đã cũ. `filter` tách
đôi: `brightness`, `grayscale` ghép được, còn `blur` và `drop-shadow` thì không và mã lỗi cũng khác
(4096) vì chúng **làm pixel tràn ra ngoài biên lớp**.

Còn 2.000 dòng. Giữ nguyên mọi thứ, chỉ đổi số mục trong ngăn kéo từ 50 lên 2.000:

| Biến thể | Số mục | `LayoutCount` | `LayoutDuration` | `UpdateLayoutTree.elementCount` |
|---|---|---|---|---|
| `left` (rộng cố định) | 50 | 61 | 3,8ms | 62 tổng / 62 lượt |
| `left` (rộng cố định) | 2.000 | 61 | 7,9ms | 62 tổng / 62 lượt |
| `transform` + `width` | 50 | 62 | 18,2ms | 62 tổng / 62 lượt |
| `transform` + `width` | 2.000 | 62 | **250,9ms** | 62 tổng / 62 lượt |

Mỗi khung chỉ **một** phần tử bị tính lại style. Chi phí ở chỗ đổi `width` buộc 2.000 con sắp lại:
cùng 62 lượt layout, thời gian layout nhân **13,8 lần** khi số mục nhân 40 lần, còn `left` trên hộp
rộng cố định chỉ nhân 2,1 lần. Đó là chỗ tách máy yếu khỏi dữ liệu nhiều: chia hai cột cuối bảng
đầu cho nhau thì CPU chậm 4 lần nhân mọi biến thể lên 1,7–3,7 lần, còn 2.000 dòng chỉ nhân những
biến thể **đổi kích thước hộp**.

Cùng CPU 4x, ngăn kéo 2.000 mục, app tự tiêu 6ms mỗi khung cho việc khác:

| Biến thể | ms luồng chính / 1000ms | Khung dựng được | ms/khung | Khung rớt | fps |
|---|---|---|---|---|---|
| `transform` thuần | 446,8 | 61 | 7,3 | 1 | 59,8 |
| `transform` + `box-shadow` | 891,4 | 61 | 14,6 | 1 | 59,3 |
| `left` (rộng cố định) | 786,0 | 62 | 12,7 | 0 | 60,5 |
| `margin-left` | 983,0 | 62 | 15,9 | 0 | 60,2 |
| `left` (neo hai cạnh) | 1047,8 | 32 | 32,7 | **30** | 30,5 |
| `transform` + `width` | 1069,5 | 24 | 44,6 | **23** | 22,4 |

Bỏ 6ms của app ra thì cộng khớp: `transform` thuần 0,9 → 7,3; `+box-shadow` 9,0 → 14,6; `left`
6,6 → 12,7. Ngân sách một khung là 16,7ms nên ba dòng đầu vẫn kịp, nhưng chỗ trống còn lại cho app
là 9,4ms với `transform` thuần và **2,1ms** với `+box-shadow`. Ở 1x cả sáu dòng rớt 0 khung.

Nhìn lại bản gốc: `left` tốn 786ms mỗi giây mà `LayoutDuration` chỉ **3,5ms**. Bản vá bỏ đúng 0,4%
ấy; con số 61 → 0 là thật, và nó đo thứ gần như không tốn gì.

### Cách chứng minh

**1. Đếm `RecalcStyleCount`, và tắt mọi `rAF` của trang khi đếm** — chỗ dụng cụ tự phá dụng cụ.
Cũng phép đo ấy, thêm một vòng `requestAnimationFrame` rỗng đếm khung:

| | `transform` thuần | `transform` + `box-shadow` |
|---|---|---|
| Không có rAF nào của trang | `RecalcStyleCount` **6** | 62 |
| Có vòng rAF đếm khung chạy song song | `RecalcStyleCount` **62** | 62 |

Vòng rAF ép luồng chính chạy trọn một nhịp dựng hình mỗi khung, nhân tiện nhích luôn hoạt ảnh đã
ghép — hai cột bằng nhau, và bạn kết luận ngược.

**2. Đọc `compositeFailed` trong trace, đừng đọc Layers panel** — nó trả lời "phần tử có lớp riêng
không", không trả lời "hoạt ảnh có chạy trên compositor không":

| Biến thể | Lý do tách lớp | Ghép lên compositor thật? |
|---|---|---|
| `transform` thuần | `ActiveTransformAnimation` | có |
| `transform` + `box-shadow` | `ActiveTransformAnimation` | **không** |
| `transform` + `width` | `ActiveTransformAnimation` | **không** |
| `transform`, cha `overflow: hidden` | `ActiveTransformAnimation` | có |
| `left` / rAF tự gán transform | *(không có lý do này)* | — |

Lớp có thật, lý do đúng; cái sai là suy từ "có lớp" ra "chạy trên compositor".

**3. Ba đại lượng, ba câu hỏi, đừng lấy cái này trả lời cái kia.** `LayoutCount` và
`RecalcStyleCount` đếm **lượt**, không đếm phần tử — `LayoutCount` bằng 61 cho `left` ở cả ngăn kéo
50 mục lẫn 2.000 mục. Chúng chỉ trả lời "luồng chính có nhích hoạt ảnh mỗi khung không";
"biến thể nào nặng hơn" thì đọc `LayoutDuration` và `RecalcStyleDuration`, "chạm bao nhiêu phần tử"
thì đọc `args.elementCount` của `UpdateLayoutTree`. Và so trên cùng một trang: thứ tự `left` với
`+box-shadow` **đảo chiều** khi panel đi từ 400 lên 2.000 mục.

### Cách sửa

Giữ keyframes của `transform` **chỉ có transform**, đẩy bóng đổ sang phần tử khác, chạy bằng `opacity`:

```css
.ngan-keo {
  transform: translateX(-360px);
  transition: transform 300ms ease-out;        /* đúng một thuộc tính */
}
.ngan-keo.mo { transform: translateX(0); }

.ngan-keo::before {                            /* bóng đổ tĩnh, bật tắt bằng opacity */
  content: ''; position: absolute; inset: 0 -24px 0 auto; width: 24px;
  box-shadow: 8px 0 24px rgba(0, 0, 0, .35);
  opacity: 0; transition: opacity 300ms ease-out;
}
.ngan-keo.mo::before { opacity: 1; }
```

`box-shadow` không đổi giá trị nữa nên không còn gì để vẽ lại từng khung, và `opacity` ghép được
nên hoạt ảnh thứ hai cũng ở trên compositor.

Hai việc còn lại. Một, **thêm phép kiểm vào CI** thay vì nhớ danh sách thuộc tính: chạy hoạt ảnh,
đọc `RecalcStyleCount`, hơn 10 trong một giây là hỏng. Chính nó bắt luôn kiểu tự viết vòng rAF gán
`style.transform` — 32,6ms so với 4,1ms ở 1x, và `LayerTree` không tách lớp cho phần tử.

Hai, **rà `position: fixed` bên trong ngăn kéo.** `transform` biến phần tử thành containing block
cho mọi con `position: fixed`. Đo trên `div` con `position: fixed; top: 0; left: 0`, cha ở
`margin: 80px 0 0 40px`:

| Trạng thái của cha | `getBoundingClientRect()` của con |
|---|---|
| không `transform` | top 0, left 0 |
| `transform: translateX(0px)` — không đổi gì hình học | top **80**, left **48** |
| giữa hoạt ảnh, `translateX(-360px)` | top 80, left **−312** |
| cuộn trang 500px, không `transform` | top 0, left 0 |
| cuộn trang 500px, có `transform` | top **−420**, left 48 |
| `will-change: transform`, **không** có `transform` | top −420, left 48 |
| `filter: blur(0px)` | top −420, left 48 |

Header dính, dropdown, tooltip, portal trong ngăn kéo sẽ trượt theo panel rồi cuộn mất theo trang.
Ba dòng cuối hay bị bỏ sót: `translateX(0px)`, `will-change` và `filter` đều đủ để đổi hành vi dù
không dời gì.

### Vì sao cách sửa hiển nhiên lại sai

**Đổi sang `transform`, thấy `LayoutCount` = 0 rồi đóng ticket** — đúng chuyện đã xảy ra trong
tình huống. Nó loại được layout và **chỉ** layout: bản `+box-shadow` có `LayoutCount` 0 mà luồng
chính vẫn tốn 147ms mỗi giây ở CPU 4x, gấp 16 lần bản sạch.

**Mở Layers panel, thấy có lớp riêng rồi đóng ticket.** Cả `+box-shadow` lẫn `+width` đều hiện
`ActiveTransformAnimation`; Layers panel không sai, nó trả lời một câu khác.

**Thêm `will-change: transform` cho chắc.** Nó ép tách lớp sớm, nhưng hoạt ảnh bị chặn vì một thuộc
tính không ghép được thì tách lớp không gỡ được gì — `compositeFailed` vẫn 8192. Đổi lại nó tự tạo
containing block cho `position: fixed` và tốn bộ nhớ lớp: `CDH-05-05`.

**Bọc lại cây cha để "giúp" tách lớp.** Chín biến thể cấu trúc với `transform` thuần:

| Cấu trúc | Ghép lên compositor | `compositeFailed` |
|---|---|---|
| chuẩn (`div` khối) | có | 0 |
| cha `overflow: hidden` (đã kiểm là cắt thật) | có | 0 |
| cha `overflow: hidden` + `border-radius: 24px` | có | 0 |
| cha `opacity: .99` / cha `filter: blur(0px)` | có | 0 |
| cha đang chạy hoạt ảnh `left` của riêng nó | có (nhưng cha vẫn dựng 108 khung) | 0 |
| keyframes dùng `translateX(-100%)` thay px | có | 0 |
| `animation-timing-function: steps(4)` | có | 0 |
| **phần tử `display: inline`** | **không** | 1056 |

Cây cha gần như không phá được compositing trong Chrome 153, kể cả cắt bo góc. Thứ phá được là
**hình dạng của chính phần tử**: `display: inline` không có hộp để đặt transform lên, nên `<span>`
hay `<a>` chưa đặt `display` rơi vào đây.

### Đánh đổi

- `transform` không chạy lại layout, nên nội dung trong ngăn kéo **không** được sắp lại lúc trượt.
  Panel mà chiều rộng thật sự phải đổi giữa chừng thì hoặc chịu `width` với 85,9ms layout mỗi giây,
  hoặc `scaleX` rồi khử tỉ lệ ở con, mà khử tỉ lệ thì chữ méo.
- Tách bóng đổ ra `::before` thêm một phần tử và một hoạt ảnh cho mỗi ngăn kéo; danh sách 200 thẻ
  mỗi thẻ một bóng thì phải cân lại. Lớp riêng cũng tốn bộ nhớ texture theo diện tích, mà ngăn kéo
  2.000 mục là lớp lớn: `CDH-05-05`.
- Bảng thuộc tính trên là của Chrome 153 và sẽ đổi. Chép phép đo vào CI, đừng chép bảng.

### Câu đào sâu

- **"`LayoutCount` đã 0 rồi thì còn gì nữa?"** Chỗ hay gãy: coi layout là chi phí duy nhất của một
  hoạt ảnh sai. Muốn nghe kể tiếp style → paint → raster → composite, và chỉ ra `+box-shadow` có
  `LayoutCount` 0 mà tốn 147ms luồng chính mỗi giây.
- **"Làm sao biết hoạt ảnh có thật sự chạy trên compositor?"** Chỗ hay gãy: "mở Layers panel xem có
  lớp riêng không". Ba biến thể trong bài đều có lớp và lý do giống hệt nhau, hai trong số đó chạy
  trên luồng chính. Đứng được: `compositeFailed`, `Commit` (6–8 so ~108), hoặc `RecalcStyleCount`.
- **"Vì sao `filter: blur()` chặn mà `filter: brightness()` không?"** Chỗ hay gãy: nhớ "filter là
  thuộc tính compositor-only" nên đoán cả hai đều chạy. `blur` và `drop-shadow` làm pixel tràn ra
  ngoài biên lớp nên biên phải tính lại từng khung, và mã lỗi cũng khác (4096).
- **"Đổi `left` thành `transform` xong, có gì trong ngăn kéo hỏng không?"** Chỗ hay gãy: chỉ nghĩ
  tới hiệu năng. Mọi con `position: fixed` mất neo theo viewport, kể cả khi transform là
  `translateX(0px)`; `will-change` một mình cũng vậy.

### Nối với

- `CDH-05-01` — cùng luồng chính, ngược chiều kích hoạt: ở đó JS đọc hình học ép layout chạy ngay,
  ở đây CSS ép nó chạy mỗi khung.
- `CDH-05-05` — `will-change` ở đây là bản vá không gỡ được gì, ở đó nó là nguyên nhân.
- `CDH-05-09` — cùng hai đại lượng đếm lượt, ở đó chúng nói dối về số phần tử.
- `CDH-04-09` — cùng kiểu sai: chỉ số nghiệm thu cải thiện rõ mà người dùng không thấy gì.
- Câu 92 và Câu 80 trong giáo án.


---

## CDH-05-03: Lighthouse trên máy dev cho CLS 0,000 còn dữ liệu thật báo p75 0,21, và 59,1% lượt xem có điểm đúng bằng 0

### Tình huống

Cổng tin nội bộ, trang bài viết có lượng truy cập lớn nhất. SDK `web-vitals` gửi điểm CLS cuối
phiên về kho phân tích: **128.400 lượt xem trong 7 ngày**, p50 = **0,00**, p75 = **0,21**,
p95 = **0,33** — **59,1%** số lượt có điểm **đúng bằng 0**, phần còn lại trải từ 0,16 tới 0,33.
Chạy Lighthouse trên máy người viết code, ba lần: CLS **0,000**; bấm Reload vài chục lần trong
DevTools cũng không thấy trang nhảy lần nào.

```tsx
// BaiViet.tsx — bản đang chạy production
<article>
  <ThanhThongBao />                                  {/* xem bên dưới */}
  <h1>{bai.tieuDe}</h1>
  <img className="hero" src={bai.anhBia} alt="" />   {/* CSS: .hero { width: 100% } */}
  <div dangerouslySetInnerHTML={{ __html: bai.noiDung }} />
</article>

function ThanhThongBao() {
  const { data } = useQuery(['thong-bao'], layThongBao);   // API trả sau ~600ms
  if (!data?.dang) return null;                            // chưa về thì không chiếm chỗ nào
  return <div className="tb">{data.noiDung}</div>;         // khi hiện thì cao 90px
}
```

`bai.anhBia` là ảnh biên tập viên tải lên, không qua tầng xử lý ảnh nào, kích thước thật khác
nhau theo từng bài.

### Câu hỏi

Máy dev cho 0,000 còn dữ liệu thật cho p75 = 0,21 — chênh lệch ấy đến từ đâu, và chứng minh bằng
cách nào chứ không phải đoán? 59,1% lượt xem có điểm đúng bằng 0 có nghĩa là 59,1% người dùng
không gặp lỗi không? Và vì sao đặt `height: 90px` cho ô thông báo kéo điểm xuống thật mà phàn nàn
"bấm nhầm nút" không giảm?

### Thực sự đang xảy ra gì

Điểm một lần dịch là **phần ảnh hưởng** (diện tích hợp của các hộp bị dịch, lấy cả vị trí trước
lẫn sau, cắt theo khung nhìn, chia cho diện tích khung nhìn) nhân **phần quãng** (quãng dịch lớn
nhất chia cho **cạnh dài** khung nhìn). Đo trên sáu hình học biết trước:

| khung nhìn | khối | dịch | hợp hai hộp (px²) | phần ảnh hưởng | phần quãng | tích | Chrome báo |
|---|---|---|---|---|---|---|---|
| 1280×800 | 100×100 | 50px | 15.000 | 0,01465 | 0,03906 | 0,00057 | **0,00057** |
| 1280×800 | 100×100 | 500px | 20.000 | 0,01953 | 0,39063 | 0,00763 | **0,00763** |
| 1280×800 | 400×200 | 50px | 100.000 | 0,09766 | 0,03906 | 0,00381 | **0,00381** |
| 600×800 | 100×100 | 50px | 15.000 | 0,03125 | 0,06250 | 0,00195 | **0,00195** |
| 1400×600 | 100×100 | 50px | 15.000 | 0,01786 | 0,03571 | 0,00064 | **0,00064** |
| 1280×800 | 800×300 | 450px | 480.000 | 0,46875 | 0,35156 | 0,16479 | **0,16479** |

Hai dòng dịch xa dễ tính sai: hộp trước và hộp sau **rời nhau** nên hợp là tổng hai hộp, không
phải hộp bao — lấy hộp bao ra 0,02289 và 0,20599, sai 3,0 và 1,25 lần.

Dựng lại trang bài viết với ảnh bìa 800×450, bóp về **4 Mbps / 150ms**, cache rỗng, khung nhìn
1280×800:

| thành phần | mốc | giá trị | nguồn Chrome chỉ ra |
|---|---|---|---|
| ảnh bìa vào khung sau khi văn bản đã vẽ | 328ms | 0,16315 | `P#d0` y 126→576 |
| thanh thông báo 90px chèn vào đầu trang | 773ms | 0,07031 | `BODY` y 24→0 |
| **hai mốc cách nhau 445ms → cùng một cửa sổ** | | **0,23346** | |

Đo riêng từng lỗi trên đúng trang đó: chỉ ảnh **0,1631**, chỉ banner **0,0703** — cộng đúng bằng
số đo khi để cả hai. Tách tiếp 0,16315:

| đại lượng | số | lấy từ đâu |
|---|---|---|
| diện tích khung nhìn | 1.024.000 px² | 1280 × 800 |
| số hộp góp vào vùng ảnh hưởng | 10 | 7 đoạn thấy trước khi dịch + 3 đoạn thấy sau |
| diện tích **hợp** của 10 hộp | 474.800 px² | quét theo hàng 0,5px; hộp bao là 538.888 |
| phần ảnh hưởng | 0,46367 | 474.800 / 1.024.000 |
| quãng dịch lớn nhất | 450 px | chiều cao ảnh bìa khi bề ngang là 800px |
| phần quãng | 0,35156 | 450 / **max**(1280, 800) |
| tích | 0,16301 | |
| Chrome báo | 0,16315 | lệch 0,09% — Chrome làm tròn mỗi hộp ra pixel nguyên |

Trên loopback không bóp băng thông, cả ba bản — không khai gì, khai `width`/`height`, khai
`aspect-ratio` — đều cho **0,0000** qua ba lượt: byte ảnh về trước khi khung hình đầu được vẽ nên
**không có gì dịch cả**. Lỗi vẫn nằm nguyên trong mã, máy dev chỉ không có điều kiện kích hoạt.

**59,1% lượt xem có điểm đúng bằng 0** vì ba cơ chế khác hẳn nhau, mỗi cái tạo ra một số 0 thật:

| cơ chế | đo được gì | người dùng có thấy nhảy không |
|---|---|---|
| cache ấm | 4 Mbps, ảnh có `Cache-Control: max-age=3600`: lượt 1 = 0,1631, lượt 2–4 = **0,0000** | không |
| neo cuộn | đã cuộn tới y=2000 rồi mới chèn banner 300px ở đầu: **0 entry**, `scrollY` tự nhảy 2000→2300 | không |
| nằm ngoài khung nhìn | chèn banner 300px ngay trên đoạn ở y=1268 — màn 1280×800: **0,0000**; màn 1280×1400: **0,0346**; điện thoại 390×844 (đoạn ấy ở y=2036): **0,0000** | không |

Hai cơ chế đầu là số 0 đúng: người quay lại và người đang cuộn thật sự không thấy gì nhảy. Cơ
chế thứ ba cho 0 chỉ vì màn ngắn nên chỗ dịch nằm dưới nếp gấp.

### Cách chứng minh

**1. Đọc entry thô, đừng đọc điểm tổng.** Đặt trên trang thật, trước mọi thứ khác:

```js
new PerformanceObserver(ds => {
  for (const e of ds.getEntries()) {
    // KHÔNG lọc hadRecentInput khi đang đi tìm lỗi — chỉ lọc khi tính điểm
    console.log(Math.round(e.startTime), e.value.toFixed(5), e.hadRecentInput,
      [...e.sources].map(s => `${s.node?.nodeName}#${s.node?.id} y ` +
        `${Math.round(s.previousRect.y)}→${Math.round(s.currentRect.y)}`));
  }
}).observe({ type: 'layout-shift', buffered: true });
```

`sources` chỉ thẳng phần tử nào dịch, từ đâu tới đâu, tối đa 5 phần tử lớn nhất.

**2. Bóp băng thông rồi đo lại.** Cùng trang, cùng bản Chrome, chỉ đổi mạng:

| cách khai kích thước ảnh | loopback, không bóp | 4 Mbps / 150ms | LCP |
|---|---|---|---|
| không khai gì | 0,0000 · 0,0000 · 0,0000 | **0,1631** ba lượt giống nhau | 20–72ms → ~2,49s |
| `width="800" height="450"` | 0,0000 | **0,0000** | 2,48s |
| CSS `aspect-ratio: 16/9` | 0,0000 | **0,0000** | 2,48s |

Cột trái giống nhau ở cả ba bản, cột phải tách hẳn: băng thông là biến duy nhất đã đổi, CPU thì
không.

**3. Tự tính lại điểm theo luật cửa sổ phiên.** Cửa sổ mới mở khi entry cách entry trước **hơn 1
giây**, hoặc cửa sổ hiện tại đã dài **quá 5 giây**. Điểm là cửa sổ **lớn nhất**:

```js
let max = 0, tong = 0, dau = -1, cuoi = -1;
for (const e of ds.filter(x => !x.hadRecentInput).sort((a, b) => a.startTime - b.startTime)) {
  if (dau < 0 || e.startTime - dau > 5000 || e.startTime - cuoi > 1000) { dau = e.startTime; tong = 0; }
  cuoi = e.startTime; tong += e.value; max = Math.max(max, tong);
}
```

Sáu lần dịch giống hệt nhau, mỗi lần 0,0357, chỉ đổi nhịp:

| kiểu rải | tổng thô | số cửa sổ | CLS |
|---|---|---|---|
| 6 nhịp cách nhau 200ms | 0,2142 | 1 | **0,2142** |
| 6 nhịp cách nhau 1500ms | 0,2142 | 6 | **0,0357** |
| 10 nhịp cách nhau 900ms (mốc 911…9011ms) | 0,3569 | 2 | **0,2142** |

Dòng cuối là trần 5 giây: khe 900ms không đủ mở cửa sổ mới, nhưng tới mốc 5411ms cửa sổ đầu đã
quá 5 giây nên bị cắt — sáu nhịp đầu thành điểm.

**4. Kiểm `hadRecentInput` trước khi kết luận "đã hết".** Bấm chuột thật qua CDP rồi gây dịch
chuyển sau N ms:

| N | 50ms | 200ms | 400ms | 480ms | 520ms | 700ms | 1200ms |
|---|---|---|---|---|---|---|---|
| `hadRecentInput` | true | true | true | true | **false** | false | false |
| CLS ghi được | 0,0000 | 0,0000 | 0,0000 | 0,0000 | **0,1194** | 0,1194 | 0,1194 |

Ngưỡng là **500ms**. Thao tác nào bật được cờ, ba lượt mỗi dòng: bấm chuột thật và gõ phím thật
**true**; di chuột không bấm, `element.click()` từ JS, `dispatchEvent(new PointerEvent(...))` đều
**false** — không dựng lại tình trạng này bằng script test được, và một lỗi thật ngay sau cú bấm
của người dùng thì **vô hình với phép đo**.

**5. Đối chứng cache.** Cùng URL, bốn lượt liên tiếp, cache bật, mạng 4 Mbps: 0,1631 rồi 0,0000 ·
0,0000 · 0,0000 — bấm Reload để đo thì từ lượt thứ hai bạn đang đo một trang khác.

### Cách sửa

Gốc là khoảng trống không ai giữ trước khi nội dung về, nên bản vá phải giữ đúng chỗ đó bằng
đúng kích thước thật.

```
// 1. Ảnh: khai kích thước THẬT của file — đọc lúc tải lên, lưu cùng bản ghi.
<img className="hero" src={bai.anhBia} width={bai.anhRong} height={bai.anhCao} alt="" />
// .hero { width: 100%; height: auto; }

// 2. Ô thông báo: giữ chỗ ngay trong HTML đầu tiên, kể cả khi chưa biết có banner hay không.
<div className="tb-o">{data?.dang ? <div className="tb">{data.noiDung}</div> : null}</div>
// .tb-o { min-height: 90px }
```

`width`/`height` cho trình duyệt suy ra tỉ lệ khung hình và giữ chỗ từ khung hình đầu, nhưng chỉ
co giãn đúng khi CSS để chiều cao tự tính:

| CSS trên `.hero` | khung nhìn 1280 | khung nhìn 500 | CLS |
|---|---|---|---|
| `width:100%; height:auto` | ô ảnh 800×450, đúng 16:9 | ô ảnh 468×263, đúng 16:9 | 0,0000 |
| `width:100%` (thiếu `height:auto`) | ô ảnh 800×450, đúng 16:9 | ô ảnh 468×**450**, thành 1,04:1 | 0,0000 |

Thiếu `height:auto` thì chỗ vẫn được giữ nên CLS vẫn 0 — cái hỏng là hình dạng ô, và nó chỉ lộ
ra ở bề ngang khác 800px.

Đo trang đã sửa, cùng 4 Mbps: sửa ảnh còn 0,0703; sửa banner còn 0,1384; sửa cả hai còn
**0,0000**, ba lượt. Con số 0,1384 **không** bằng 0,2335 − 0,0703 = 0,1632: giữ chỗ 90px cho
banner đẩy cả bài xuống 90px nên khi ảnh vào khung, phần văn bản còn trong khung nhìn ít hơn,
vùng ảnh hưởng nhỏ đi. Hai phần không độc lập, và chênh lệch hai phép đo không phải lượng một
bản vá gỡ ra.

### Vì sao cách sửa hiển nhiên lại sai

**Đặt `height` cố định cho ô chứa.** Điểm về 0 thật, và hỏng ở hai đầu:

| cách giữ chỗ | banner đúng 90px | banner 140px | banner không về |
|---|---|---|---|
| không đặt gì | 0,0422 | 0,0516 | 0,0000 |
| `height: 90px` | **0,0000** | **0,0000** nhưng cắt mất 50px | **0,0000**, chừa ô trống 90px |
| `min-height: 90px` | **0,0000** | **0,0217**, không cắt gì | **0,0000**, chừa ô trống 90px |

`height` cố định mua điểm 0 bằng cách giấu 50px nội dung; `min-height` giữ nội dung nguyên vẹn
nhưng trả lại 0,0217 — bằng phần dôi 50px, không phải 140px. Cả hai chừa ô trống 90px ở mọi lượt
không có banner.

**Khai kích thước cho có, không khớp file thật.** Ảnh thật 800×600 mà khai `width="800"
height="450"`: giữ 450px lúc đầu, tải xong thì tỉ lệ thật thắng và ô cao lên 600px — dịch chuyển
quay lại, **0,0187** thay vì 0,2029. Nhỏ đi 10,8 lần nên bảng điều khiển trông như đã khỏi trong
khi người dùng vẫn thấy giật: khai sai làm phép đo ngừng báo động.

**Ép `aspect-ratio: 16/9` trong CSS cho chắc.** Ghi đè cứng, tỉ lệ thật không thắng được: ảnh
800×600 bị nhét vào ô 450px — méo nếu thiếu `object-fit`, mất 25% chiều cao nếu có
`object-fit: cover`. Đổi một lỗi đo được lấy một lỗi không đo được.

**Rải các lần dịch ra xa hơn 1 giây,** hoặc **đẩy phần dựng lại xuống sau một cú bấm.** Cả hai
sửa chỉ số chứ không sửa trang: mục 3 hạ điểm 6 lần, mục 4 rơi vào vùng 500ms không tính. Người
dùng gặp ngần ấy lần nhảy như cũ, cách thứ hai còn nhảy đúng lúc tay họ ở trên chuột.

**"Lighthouse đã 0,000 rồi."** Chạy tay trên máy dev rất dễ rơi vào cấu hình không bóp băng thông,
và bảng mục 2 cho thấy bản hỏng cũng ra 0,0000 ở đó. Một số 0 từ phòng lab không bác bỏ được
p75 = 0,21 từ dữ liệu thật.

### Đánh đổi

- `width`/`height` bám file thật nên ảnh không méo, giá là phải có kích thước thật ở tầng dữ
  liệu; chưa có thì sửa đường tải lên trước, frontend không tự làm được.
- `aspect-ratio` trong CSS luôn cho 0 điểm vì bỏ qua tỉ lệ thật — giá là chấp nhận cắt hoặc méo,
  và quyết định điều đó thay biên tập viên.
- `min-height` cho ô banner giữ nội dung nguyên vẹn, giá là phần dôi vẫn tính điểm (0,0217 với
  banner 140px) cộng ô trống 90px ở mọi lượt không có banner. Dựng banner ngay trong HTML đầu
  tiên xoá cả hai, nhưng khoá HTML theo trạng thái banner nên hết cache chung ở CDN.
- Cùng banner 90px ấy cho **0,0703** khi hộp `body` dịch theo (phần ảnh hưởng đạt trần 1,0) và
  **0,0438** khi ô chứa có `min-height: 1px` nên `body` đứng yên (0,63) — chênh 1,61 lần vì một
  chi tiết gộp lề. Sắp lại DOM cho hộp gốc khỏi dịch là hạ điểm mà không sửa gì; biết nó tồn tại
  để **không** nhầm với bản vá thật.

### Câu đào sâu

- "Hai trang cùng tổng dịch chuyển, vì sao điểm chênh sáu lần?" Chỗ hay gãy: đọc chữ *Cumulative*
  thành cộng dồn cả phiên. Trả lời đủ phải nói được luật cửa sổ: khe hơn 1 giây mở cửa sổ mới,
  cửa sổ quá 5 giây bị cắt, điểm là cửa sổ lớn nhất. Gãy tiếp ở vế hai — hiểu luật rồi thì phải
  nhận ra "rải thưa" là sửa chỉ số, và từ chối nó.
- "59,1% lượt xem có CLS đúng bằng 0 — có phải 59,1% người dùng không gặp lỗi?" Chỗ hay gãy: kết
  luận lỗi chỉ chạm 41% rồi hạ ưu tiên. Ba cơ chế phải tách ra: cache ấm, neo cuộn (trình duyệt
  đã bù `scrollTop` — 0 entry, `scrollY` nhảy 2000→2300), và nằm ngoài khung nhìn (0,0000 trên
  màn cao 800 so với 0,0346 trên màn cao 1400, **cùng một trang**). Chỉ cơ chế đầu là tin tốt.
- "Dịch chuyển ngay sau khi người dùng bấm nút có bị tính không?" Chỗ hay gãy: trả lời "không"
  rồi dừng. Phải nói tiếp: ngưỡng 500ms (480ms bị bỏ, 520ms bị tính), và chỉ thao tác rời rạc
  thật mới bật cờ — `element.click()` từ JS thì không — nên lỗi thật ngay sau cú bấm không bao
  giờ lên bảng điều khiển. Hỏi ngược được "vậy giám sát bằng cách nào" là điểm cộng; đáp: ghi cả
  entry có `hadRecentInput` vào luồng riêng.
- "Vì sao máy dev đo 0,000 còn dữ liệu thật 0,21?" Chỗ hay gãy: quy cho "máy dev mạnh hơn" rồi
  dừng — đó là kết quả âm, chưa phải cơ chế. Phải chỉ ra biến điều khiển được: bóp còn 4 Mbps thì
  cùng mã ấy cho 0,1631 ba lượt liền, loopback thì cả ba bản đều 0,0000.

### Nối với

- `CDH-05-04` — cùng chế độ hỏng, nguồn dịch là font thay vào sau khi đã vẽ; cộng vào đây thì hai
  lần dịch rơi chung một cửa sổ phiên và điểm cộng thẳng.
- `CDH-01-11` — gạch chân tab sai chỗ trong 22 khung hình đầu của trang SSR: cùng gốc "vẽ trước,
  đo sau", nhưng ở đó phần tử tự dịch chứ không đẩy phần dưới nên CLS không bắt được.
- `CDH-01-10` — khung chat cuộn thiếu 64px: mặt kia của neo cuộn, ở đó việc trình duyệt tự chỉnh
  `scrollTop` là thứ gây lỗi chứ không phải thứ che lỗi.
- `CDH-04-04` — ảnh hero mang `loading="lazy"`: cùng thẻ `<img>`, mảng 4 hỏi byte tới lúc nào,
  câu này hỏi sau khi byte đã tới.
- Câu 85 (LCP, INP, CLS là gì), Câu 92 (nhanh trên máy developer, chậm trên điện thoại user),
  Câu 89 (image optimization).


---

## CDH-05-04: Chữ nhảy 29px lúc font riêng tới, đổi `font-display` sang `optional` thì CLS về 0 và font thương hiệu biến mất

### Tình huống

Trang chi tiết hợp đồng của một cổng khách hàng: tiêu đề, một đoạn tóm tắt rộng 640px, rồi bảng
kỳ thanh toán. Font riêng 186.188 byte trên CDN, về tới máy khách khoảng **1.200ms**.

```css
@font-face {
  font-family: Nhan;
  src: url('https://cdn.example/nhan.woff2') format('woff2');
  font-display: swap;
}
body    { font-family: Nhan, Arial, sans-serif; }
#tieude { font-size: 32px; line-height: normal; }      /* h1 */
#doan   { width: 640px; font-size: 18px; line-height: 1.5; }
```

Người dùng báo chữ hiện ngay, đọc được một nhịp, rồi cả bảng bên dưới **tụt xuống**. CLS phân vị
75 ở field data là 0,02. Đo trên trang thật, khung nhìn 1280×800, font bị giữ 1.200ms ở server, ba
lượt mỗi giá trị. Cột "font thật" so bề rộng một chuỗi mẫu đặt `Nhan, Arial` với chính chuỗi ấy ép
về `Arial`:

| `font-display` | CLS | `fonts.ready` (ms) | Δy của bảng | cao h1 | dòng của đoạn | font thật | `fonts.check()` |
|---|---|---|---|---|---|---|---|
| `auto` | **0,017021** ×3 | 1.207 · 1.207 · 1.211 | +29px | 37→39 | 6→7 | có | `true` |
| `swap` | **0,017021** ×3 | 1.207 · 1.255 · 1.208 | +29px | 37→39 | 6→7 | có | `true` |
| `fallback` | **0,017021** ×3 | 1.211 · 1.208 · 1.207 | +29px | 37→39 | 6→7 | có | `true` |
| `optional` | **0** ×3 | 1.207 · 1.209 · 1.207 | 0 | 37→37 | 6→6 | **KHÔNG** | `true` |

Một PR đổi `swap` thành `optional`. CLS về 0, field data hạ xuống, merge.

### Câu hỏi

29px cộng từ những phần nào, và 0,017021 ra từ đâu? Vì sao đổi đúng một giá trị `font-display` —
không đụng vào font, không đụng vào CSS chữ — lại xoá sạch con số ấy? Và đo thế nào để biết
`optional` đang giấu vấn đề chứ không sửa nó?

### Thực sự đang xảy ra gì

Font dự phòng và font riêng có **số đo khác nhau**, nên cùng một đoạn chiếm chỗ khác nhau. Ép cả
đoạn về một dòng rồi đọc bề rộng:

| | bề rộng cả đoạn trên một dòng | chia cho cột 640px |
|---|---|---|
| Arial (dự phòng) | 3.673,50px | 5,74 |
| Nhan (font riêng) | 4.189,08px | 6,55 |
| tỉ số | **1,1404** | |

5,74 lần chiều rộng cột ngắt thành 6 dòng, 6,55 lần thành 7 dòng. 29px tách thành hai phần cộng
từ hai cơ chế khác nhau:

| phần | bao nhiêu | vì sao |
|---|---|---|
| đoạn văn thêm một dòng | **+27px** | 1 dòng × `line-height: 1.5` × `font-size: 18px` |
| h1 cao lên | **+2px** | `line-height: normal` — Arial cho 37px, Nhan cho 39px ở 32px |
| **Δy của bảng** | **+29px** | |

Đoạn văn có `line-height: 1.5`, một số không đơn vị, nên chiều cao **một dòng** không đổi khi font
đổi — 27px trước và sau. Cái đổi là **số dòng**. Chiều cao dòng chỉ đổi ở h1, nơi
`line-height: normal` lấy số đo dọc từ chính file font.

`LayoutShift` không phải số pixel đã dịch, nó là tích hai tỉ lệ. Đọc `sources` của entry:

| nguồn | rect trước (y · cao) | rect sau (y · cao) | rộng |
|---|---|---|---|
| `#moc` (bảng) | 199 · 36 | 228 · 36 | 1280 |
| `#than` (12 dòng bảng) | 235 · 565 | 264 · 536 | 1280 |

Vùng bất ổn là hợp rect trước và rect sau, cắt theo khung nhìn: y 199 tới 800, rộng 1280.

```
impact   = (800 − 199) × 1280 / (1280 × 800) = 601 / 800 = 0,75125
distance = 29 / max(1280, 800) = 29 / 1280             = 0,02265625
CLS      = 0,75125 × 0,02265625                        = 0,017021
```

Khớp tới chữ số thứ sáu với số Chrome báo, ba lượt như nhau.

Bốn giá trị `font-display` khác nhau ở hai khoảng: **khoảng chặn** (chưa có font thì chữ vô hình)
và **khoảng đổi** (có font thì đổi). Đo lại với font giữ **4.000ms**, chờ đủ 7 giây:

| `font-display` | font tới 1.200ms | font tới 4.000ms |
|---|---|---|
| `auto` | đổi, CLS 0,017021 | đổi, CLS 0,017021 |
| `swap` | đổi, CLS 0,017021 | đổi, CLS 0,017021 |
| `fallback` | đổi, CLS 0,017021 | **bỏ font**, CLS 0 |
| `optional` | **bỏ font**, CLS 0 | **bỏ font**, CLS 0 |

`optional` cho font khoảng 100ms; quá thì trang dùng dự phòng tới lúc đóng tab. Không có lần đổi
font thì không có dịch chuyển — CLS 0 không phải vì bố cục đúng, mà vì **font thương hiệu không
lên màn hình ở lượt ấy**.

`auto` thì khác hẳn. Chụp màn hình lúc 800ms với font tới ở 4.000ms rồi đếm điểm ảnh tối:

| `font-display` | điểm tối ở dải h1 | điểm tối ở dải đoạn văn |
|---|---|---|
| `auto` | **0 · 0 · 0** | **0 · 0 · 0** |
| `swap` · `optional` · `fallback` | 4.749 ×3 mỗi giá trị | 15.864 ×3 mỗi giá trị |

`auto` ở Chrome chặn chữ khoảng 3 giây, nhưng bố cục **vẫn dùng số đo của Arial** trong lúc ấy —
đo được 6 dòng ngay khi phân tích xong DOM — nên tới 4.000ms bảng vẫn tụt 29px và CLS vẫn đúng
0,017021. Chặn chữ không chống dịch chuyển, nó chỉ giấu chữ trong lúc bố cục đang sai.

### Cách chứng minh

**1. So bề rộng, đừng hỏi `document.fonts.check()`.** Ở cả ba lượt `optional` bỏ font,
`check('18px Nhan')` trả **`true`** và `FontFace.status` là **`loaded`**: font tải xong thật, chỉ
là trang không dùng. Hai API ấy nói về việc tải, không nói việc vẽ:

```html
<span id="p-brand" style="font-family: Nhan, Arial">Bảng kỳ thanh toán 0123456789</span>
<span id="p-dp"    style="font-family: Arial">Bảng kỳ thanh toán 0123456789</span>
```

```js
const r = id => document.getElementById(id).getBoundingClientRect().width;
console.log(r('p-brand') === r('p-dp') ? 'đang dùng dự phòng' : 'đang dùng font riêng');
// optional bỏ font: 340,28 === 340,28  → dự phòng
// swap đã đổi:      392,05 !== 340,28  → font riêng
```

**2. Đọc `sources`, đừng đọc mỗi `value`.** `value` cho biết có chuyện, `sources` cho biết cái gì
dịch và đi đâu. `buffered: true` là bắt buộc — dịch chuyển do font xảy ra ở giây đầu:

```js
new PerformanceObserver(l => { for (const e of l.getEntries())
  console.log(e.value, e.startTime, e.hadRecentInput, e.sources.map(s => ({
    tag: s.node?.id ?? s.node?.nodeName,
    truoc: [s.previousRect.y, s.previousRect.height],
    sau:   [s.currentRect.y,  s.currentRect.height] })));
}).observe({ type: 'layout-shift', buffered: true });
```

**3. Đừng chụp trạng thái "trước" trong `document.fonts.ready.then()`.** Đo thứ tự, ba lượt:

| | entry `layout-shift` lúc | `.then()` chạy lúc | số entry đã có lúc `.then()` chạy |
|---|---|---|---|
| lượt 1 | 1.233,5ms | 1.234,1ms | 1 |
| lượt 2 | 1.211,7ms | 1.212,4ms | 1 |
| lượt 3 | 1.210,3ms | 1.210,8ms | 1 |

Dịch chuyển được ghi trước callback 0,5–0,7ms. Cả ba lượt đo trong `.then()` đều ra 7 dòng và
`yMoc` 228 — số của trạng thái **sau**. Muốn trạng thái trước thì đo lúc phân tích xong DOM, hoặc
lấy từ `previousRect`.

**4. Trang thử phải có nội dung lấp khung nhìn.** Bản thử đầu của tôi chỉ có khoảng 100px nội dung
dưới đoạn văn: cùng cơ chế, chữ dịch 28px, mà CLS ra **0,004515**; thêm bảng lấp tới đáy khung
nhìn thì cùng lỗi ấy cho **0,017021**. Phần đổi nằm hết ở `impact`, tỉ lệ **diện tích**.

**5. Ba lượt, và phải chặn mạng.** Trên localhost không bóp băng thông, font về trong vài mili
giây, kịp trước lượt bố cục đầu, và **mọi** giá trị `font-display` cho CLS 0 — lý do lỗi này sống
sót qua mọi lần kiểm trên máy dev. Giữ font 1.200ms ở server thì ba lượt mỗi cấu hình trùng nhau
tới sáu chữ số.

### Cách sửa

Giữ `swap`, dựng một dự phòng có **cùng số đo** với font riêng:

```css
@font-face {
  font-family: Nhan;
  src: url('https://cdn.example/nhan.woff2') format('woff2');
  font-display: swap;
}

/* Arial, bị ép về đúng số đo của Nhan */
@font-face {
  font-family: 'Nhan dự phòng';
  src: local('Arial');
  size-adjust:        115.14%;
  ascent-override:     87.29%;
  descent-override:    18.24%;
  line-gap-override:       0%;
}

body { font-family: Nhan, 'Nhan dự phòng', Arial, sans-serif; }
```

Ba con số ấy đo ra, không đoán:

```js
await document.fonts.load('1000px Nhan');
const cv = document.createElement('canvas').getContext('2d');
const mau = 'Bảng kỳ thanh toán 0123456789 abcdefghijklmnopqrstuvwxyz';
const do_ = ho => { cv.font = '1000px ' + ho; const m = cv.measureText(mau);
  return { rong: m.width, tren: m.fontBoundingBoxAscent, duoi: m.fontBoundingBoxDescent }; };

const a = do_('Nhan'), b = do_('Arial');
const S = a.rong / b.rong;                                                 // 36739,7 / 31909,7
console.log(`size-adjust: ${(S * 100).toFixed(2)}%`);                      // 115.14%
console.log(`ascent-override: ${(a.tren / 1000 / S * 100).toFixed(2)}%`);  // 87.29%
console.log(`descent-override: ${(a.duoi / 1000 / S * 100).toFixed(2)}%`); // 18.24%
```

Chia cho `S` ở hai dòng cuối không phải chi tiết vụn: `size-adjust` co giãn **cả** phần ghi đè,
nên phần trăm khai báo phải là phần trăm **trước** khi co giãn. Kiểm bằng số học:
(87,29 + 18,24 + 0) × 115,14% = **121,51%**, nhân 32px ra 38,9px — đúng 39px mà font riêng cho.

| font vẫn tới ở 1.200ms | CLS | Δy của bảng | cao h1 | dòng |
|---|---|---|---|---|
| dự phòng thường | 0,017021 ×3 | +29px | 37→39 | 6→7 |
| **dự phòng đã chỉnh, giữ `swap`** | **0 ×3** | **0** | **39→39** | **7→7** |

Không còn entry `layout-shift` nào. Chữ hiện ngay bằng Arial đã ép số đo, tới 1.200ms đổi sang
Nhan mà không pixel nào dịch: cách sửa này xoá **nguyên nhân** chứ không xoá lần đổi font.

### Vì sao cách sửa hiển nhiên lại sai

**Đổi `swap` sang `optional`.** Một dòng, CLS về 0 ngay, field data đi xuống trong tuần. Cái nó
thật sự làm là bỏ font thương hiệu. Đo với `Cache-Control: no-store` — phổ biến khi font đi qua
middleware đặt header chung — ba lượt tải liên tiếp cùng một URL font:

| | lượt 1 | lượt 2 | lượt 3 | server nhận |
|---|---|---|---|---|
| bộ 0 · 1 · 2 | dự phòng | dự phòng | dự phòng | **3** request, mỗi lần gửi đủ 186.188 byte |

558.564 byte tải về, không lần nào vẽ ra màn hình. Cho font cache được thì hình dạng đổi chứ chưa
hết lỗi — đo với `max-age=3600`, mạng bóp 20.000 byte/s (font mất khoảng 9,3 giây):

| `font-display` | lượt 1 | lượt 2 |
|---|---|---|
| `optional` | dự phòng, CLS 0 (`fonts.ready` 9.606 · 9.592 · 9.577ms) | font riêng, CLS 0 |
| `swap` | font riêng, CLS 0,017021 — **dịch lúc 9,6 giây** | font riêng, CLS 0 |

Nên câu đúng về `optional` là: **mọi lượt tải đầu** của người chưa có font trong cache đều thấy dự
phòng, và với font không cache được thì là mọi lượt, mãi mãi. Dòng `swap` cho thấy giá thật của
nó: trên mạng chậm, cú nhảy rơi vào giây 9,6, lúc người ta đang đọc dở.

**Chỉ thêm `ascent-override` và `descent-override`, bỏ `size-adjust`.** Hay gặp khi chép một cấu
hình có sẵn rồi cắt dòng trông thừa. Đo được nó **tệ hơn** bản không sửa gì:

| biến thể | cao h1 trước→sau | dòng | Δy | CLS |
|---|---|---|---|---|
| không chỉnh gì | 37→39 | 6→7 | +29px | 0,017021 |
| đủ ba nhóm thuộc tính | 39→39 | 7→7 | 0 | **0** |
| chỉ `size-adjust` | 42→39 | 7→7 | **−3px** | 0,001953 |
| chỉ `ascent`/`descent-override` | **34→39** | 6→7 | **+32px** | **0,021406** |

Truy được từng số. Bỏ `size-adjust` thì hai phần trăm kia không được nhân lên: 105,53% × 32px =
33,8px, ra h1 cao 34px thay vì 37px của Arial thường — dọc lệch **thêm** 3px, ngang vẫn nguyên,
nên 27 + 5 = 32px. Ngược lại, chỉ giữ `size-adjust` thì số dòng đứng yên ở 7 nhưng Arial bị phóng
115,14% làm h1 cao 42px rồi tụt về 39px: dịch **ngược lên**.

**Đổi sang `auto` hoặc `block`.** Không nhảy vì ba giây đầu không có chữ nào để nhảy — 0 điểm ảnh
tối. Tới lúc font về, bảng vẫn tụt đúng 29px và CLS vẫn đúng 0,017021: đổi một cú nhảy lấy ba giây
trang trống.

**Dùng `fallback` làm bản dung hoà.** Đo được nó là **hai chế độ tuỳ mạng**: font tới 1.200ms thì
y hệt `swap`, tới 4.000ms thì y hệt `optional` — người mạng nhanh lãnh cú nhảy, người mạng chậm
mất font, ngược với thứ người ta tưởng mình đang chọn.

### Đánh đổi

- `size-adjust` khớp theo **trung bình**. Tỉ số đo trên chuỗi mẫu là 1,1514, đo trên chính đoạn
  tiếng Việt của trang là **1,1404** — lệch gần 1%, đủ để một đoạn dài gần mép ngắt dòng vẫn lệch
  một dòng. Lấy `S` từ chuỗi mẫu rồi kiểm trên nội dung thật.
- Dự phòng đã chỉnh **không còn giống font hệ thống**: lượt tải đầu là một Arial bị phóng 115%
  với khoảng dòng bị ép.
- `line-height` không đơn vị đặt toàn cục làm phần số đo dọc biến mất khỏi bài toán: 27 trong 29px
  ở đây là do ngắt dòng. Ai đặt `line-height: 1.5` cho mọi thứ thì chỉ cần `size-adjust` — đổi
  lại, trang mất khoảng dòng riêng của font.
- Mỗi font riêng cần một `@font-face` dự phòng riêng, đo lại mỗi lần đổi font hoặc đổi stack dự
  phòng. Bốn kiểu chữ × hai stack là tám khối cần đồng bộ, nên sinh ở bước build.

### Câu đào sâu

- **"CLS đã về 0 thì hết chuyện chứ?"** Chỗ hay gãy: coi CLS là số đo của dịch chuyển, trong khi
  nó là số đo của dịch chuyển **không do người dùng gây ra**. Đo được: bấm chuột ở mốc 1.000ms,
  tức 200ms trước khi font tới. Entry vẫn được ghi, `value` vẫn đúng **0,017021**, nhưng
  `hadRecentInput` là `true` cả ba lượt nên CLS cộng ra **0**. Bấm ở mốc 5.000ms — sau lúc dịch —
  thì cờ ấy là `false` và CLS trở lại 0,017021. Trang nào có người bấm sớm (nút đóng cookie
  banner, ô tìm kiếm tự focus) sẽ báo CLS thấp hơn thật. Đi tìm nguyên nhân thì cộng cả entry có
  cờ này.
- **"Vì sao `sources` có `#moc` và `#than` mà không có `#doan`, trong khi `#doan` cũng dịch?"**
  Chỗ hay gãy: nghĩ `sources` liệt kê đủ mọi thứ đã dịch. Bản không chỉnh gì: `#doan` dịch **2px**
  và **không** có trong `sources`. Bản chỉ `size-adjust`: `#doan` dịch **3px** và **có**. Cùng
  trang, cùng phần tử — Chrome bỏ qua dịch chuyển nhỏ, ngưỡng nằm giữa 2 và 3px. "Không có trong
  `sources`" không đồng nghĩa "không dịch": 2px ấy vẫn đẩy mọi thứ bên dưới đi 2px, phần đó được
  tính vào entry của **các phần tử bên dưới**.

### Nối với

- `CDH-04-05` — cùng một file font, hai câu hỏi khác nhau: ở đó là byte nào tới và tới lúc nào, ở
  đây là byte đã tới rồi thì bố cục đổi ra sao. Gặp nhau ở một chỗ: `preload` đúng cách là cách
  duy nhất làm `optional` thật sự dùng được font ngay ở lượt tải đầu.
- `CDH-05-03` — cùng triệu chứng "mọi thứ bên dưới tụt xuống", khác nguyên nhân: ở đó một phần tử
  được chèn muộn, ở đây không phần tử nào được chèn. Phân định bằng phép đo hai mẫu ở bước 1 —
  đổi font thì bề rộng chuỗi mẫu đổi đúng vào `startTime` của entry, chèn phần tử muộn thì không.
- `CDH-04-04` — cùng cái bẫy: mạng nhanh thì không tái hiện được.
- Câu 85 và Câu 92 trong giáo án.


---

## CDH-05-05: Thêm `will-change: transform` cho 132 phần tử, tab tốn thêm 245MB, và 84 trong 100 dòng danh sách không hề có lớp riêng

### Tình huống

Trang bảng điều khiển có băng chuyền 32 tấm cỡ đúng khung nhìn (đều `position: absolute`, chỉ một
tấm lộ ra, các tấm kia dịch sang bằng `transform`), bên dưới là danh sách 100 dòng cao 242px. Cả
hai đều khựng, nên có người thêm một dòng CSS:

```css
.tam, .the { will-change: transform; }
```

Chuyển tấm mượt hơn thật. Nhưng cột **Memory footprint** của Chrome Task Manager cho tab này tăng
từ 323MB lên 568MB, còn danh sách vẫn khựng y như cũ.

Khung nhìn 1200×900, ba lượt, mỗi lượt một Chrome sạch:

| | không `will-change` | có `will-change` |
|---|---|---|
| footprint tiến trình renderer | 323,1 / 326,5 / 321,0 MB | 567,1 / 573,6 / 565,7 MB |
| `cc/tile_memory` (renderer) | 16,5 / 18,5 / 15,5 MB | 161,5 / 161,5 / 161,5 MB |
| `cc/resource_memory` (tiến trình GPU) | 6,90 / 6,90 / 6,90 MB | 162,15 / 161,87 / 162,15 MB |
| số lớp hợp thành | 5 | 53 |

Chênh footprint ba lượt: **+244,0 / +247,1 / +244,7 MB**.

### Câu hỏi

132 phần tử mang `will-change` mà chỉ có 53 lớp. Số nào đẻ ra 245MB, và phần tử nào bị bỏ qua?
Nếu bộ nhớ đi theo diện tích thì vì sao dời chúng xuống dưới nếp gấp lại làm nó về gần 0? Và vì
sao "bật lúc sắp chạy rồi gỡ ngay" không phải câu trả lời miễn phí?

### Thực sự đang xảy ra gì

**Không phải mỗi phần tử một lớp.** Kê qua CDP `LayerTree`, ba lượt giống hệt nhau:

| lớp | số lượng | là gì |
|---|---|---|
| 0×0 · 1200×26324 · 16×900 | 1 + 1 + 1 | gốc, nội dung cuộn, thanh cuộn |
| **1234×934** | **32** | đủ 32 tấm băng chuyền |
| **1186×252** | **16** | 16 dòng đầu — *không phải 100* |

84 trong 100 dòng không có lớp nào, dù `getComputedStyle(d).willChange` vẫn trả `"transform"` ở
cả dòng thứ 0, thứ 40 lẫn thứ 99.

**Ngưỡng là 4000px, đo tới từng pixel.** Đặt một hộp có `will-change: transform` rồi đẩy dần
xuống, xem lớp có sinh ra không:

| khoảng cách từ đáy khung nhìn xuống mép trên hộp | 3900 | 3990 | **3999** | **4000** | 4001 | 4050 |
|---|---|---|---|---|---|---|
| có lớp riêng, khung nhìn cao 900 | có | có | **có** | **không** | không | không |
| có lớp riêng, khung nhìn cao 600 | có | có | **có** | **không** | không | không |

Mép trên phải nằm **dưới 4000px tính từ đáy vùng đang nhìn thấy**, đúng 4000, không phụ thuộc
chiều cao khung nhìn. Áp vào trang: danh sách bắt đầu ở y=912, mỗi dòng chiếm 254px, nên
`912 + 254i < 4900` ra `i < 15,70`, tức 16 dòng — đúng 16 lớp đo được. Dòng xa hơn chỉ được cấp
lớp khi người dùng cuộn tới, giữa lúc đang cuộn.

**Vùng đệm theo phần được raster, không theo diện tích phần tử.** `cc` cắt lớp thành ô 256×256
pixel, mỗi ô 256×256×4 = 262.144 byte. Tách 161,5MB ra:

| phần | số ô | byte |
|---|---|---|
| một tấm 1234×934 | ⌈1234/256⌉ × ⌈934/256⌉ = 5 × 4 = 20 | 20 × 262.144 = 5.242.880 = **5,00MB** |
| 32 tấm, tất cả chồng lên khung nhìn | 640 | **160,0MB** |
| 16 lớp dòng, nằm dưới nếp gấp | **0** | **0MB** |
| phần còn lại của lớp cuộn | 6 | 1,5MB |
| **tổng** | | **161,5MB** — khớp số đo |

Dòng thứ ba là chỗ quyết định: 16 lớp dòng **có tồn tại** nhưng **không được cấp ô nào**. Dựng
lại bằng 16 hộp cỡ khung nhìn rồi đẩy dần xuống:

| đẩy xuống | 0 | 500 | 1000 | 2000 | 4000 | 6000 |
|---|---|---|---|---|---|---|
| số lớp | 22 | 22 | 22 | 22 | 22 | **6** |
| `cc/tile_memory` | 160MB | 100MB | 28MB | 21,5MB | 2,86MB | 2,86MB |
| `cc/resource_memory` GPU | 81,9MB | 41,9MB | 1,9MB | 1,9MB | 1,86MB | 1,86MB |

Cùng 16 lớp, cùng diện tích, đẩy xuống 2000px thì từ 160MB còn 21,5MB. Thứ nhân ra bộ nhớ là
**diện tích được raster của những lớp đang ở gần khung nhìn**, và 32 tấm chồng khít nhau nên mỗi
tấm trả tiền đầy đủ: 32 lần khung nhìn.

**Còn 245MB footprint?** `cc/tile_memory` tăng 145MB, `cc/resource_memory` ở tiến trình GPU tăng
155MB, còn footprint của chính tiến trình GPU không nhúc nhích — số byte ấy nằm trong footprint
renderer hai lần, tỉ số **1,99 / 2,03 / 2,03** ở ba cỡ lớp.

### Cách chứng minh

**1. Đếm lớp qua CDP `LayerTree`, đừng đếm bằng số phần tử có `will-change`.** Đọc `width`,
`height`, `drawsContent` trong `layers` của `layerTreeDidChange`. Một bẫy đã dính: **sự kiện chỉ
bắn khi cây lớp đổi**, bật domain xong ngồi đợi thì không bao giờ có gì. Chèn một `div` 1×1 có
`will-change` rồi gỡ đi để ép nó bắn, và trừ cái 1×1 ra.

**2. Lấy byte thật bằng memory-infra, đừng ước lượng bằng `rộng × cao × 4`.** `Tracing.start` với
`disabled-by-default-memory-infra`, `Tracing.requestMemoryDump` mức `detailed`, rồi đọc
`cc/tile_memory` ở renderer và `cc/resource_memory` ở tiến trình GPU. Mức `detailed` liệt kê từng
ô con, và chính chỗ đó cho thấy ô là 262.144 byte. Ba lượt ra `161,5 / 161,5 / 161,5` — lặp lại
được, khác hẳn footprint (lệch 3,1MB).

**3. Ép GC rồi mới đọc footprint, và chờ cây lớp lắng.** Đo ngay khi vừa chuyển trang cho 10,0MB
mỗi lớp cỡ khung nhìn; chờ thêm một giây rưỡi rồi đo lại thì ổn định ở 5,0MB — lúc đầu có hai bản
lát cùng sống, đó không phải giá thật.

**4. Tách diện tích khỏi số phần tử bằng hai phép đo bắt chéo.** Giữ **tổng** diện tích ở
8,64 triệu pixel, đổi cách chia:

| cách chia | `cc/tile_memory`, 3 lượt |
|---|---|
| 2 lớp 2400×1800 | 15 / 15 / 15 MB |
| 8 lớp 1200×900 | 40 / 40 / 40 MB |
| 32 lớp 600×450 | 48 / 48 / 48 MB |

Cùng một tổng diện tích cho ra 15, 40 và 48MB — chênh 3,2 lần. Giữ số lớp ở 8 mà đổi cỡ thì ra
2,5 → 12 → 40 → 60MB (300×225 → 2400×1800): tăng theo diện tích nhưng chậm dần, vì lớp to hơn
khung nhìn chỉ được raster phần trong tầm nhìn.

**5. Đối chứng âm cho thao tác gỡ.** Gỡ `will-change` khỏi 60 thẻ, so với gỡ một lớp CSS **không
tồn tại** trên đúng 60 thẻ ấy. Thiếu nó thì không tách được giá gỡ lớp hợp thành khỏi giá đụng
vào `classList` 60 lần.

### Cách sửa

Đặt lên **phần tử thật sự dịch chuyển**, không đặt lên cả lớp CSS:

```css
#bang { will-change: transform; }   /* đúng một lớp, 5,00MB — cái dịch là khung chứa */
.tam  { content-visibility: auto; contain-intrinsic-size: 1200px 900px; }
.the  { /* để nguyên: 84/100 dòng vốn đã không được lớp nào */ }
```

Khi buộc phải bật theo từng phần tử, bật trước ít nhất một khung và chỉ gỡ sau khi hoạt ảnh xong
hẳn, thêm một khung nữa cho chắc:

```ts
/** Bật will-change một khung trước, gỡ một khung sau khi hoạt ảnh kết thúc. */
async function chayHoatAnh(el: HTMLElement, khung: Keyframe[], tuyChon: KeyframeAnimationOptions) {
  el.style.willChange = 'transform';
  await new Promise(requestAnimationFrame);          // cho trình duyệt kịp dựng lớp
  try {
    await el.animate(khung, tuyChon).finished;
  } finally {
    await new Promise(requestAnimationFrame);        // đừng gỡ ngay trong khung cuối
    el.style.willChange = '';
  }
}
```

### Vì sao cách sửa hiển nhiên lại sai

**"Bật lúc sắp chạy rồi gỡ ngay sau."** Đúng hướng, nhưng gỡ không miễn phí. Đo trên 60 thẻ, 25
trong số đó có lớp, cửa sổ 300ms quanh thao tác:

| thao tác | `RasterTask` | `Paint` | tác vụ luồng chính |
|---|---|---|---|
| bật `will-change` | 12,4 / 12,5 ms | 1,2 / 1,4 ms | 4,6 / 4,7 ms |
| **gỡ `will-change`** | **10,1 / 10,6 / 13,2 ms** | 0,6 / 0,8 / 1,1 ms | 4,8 / 4,9 / 6,2 ms |
| đối chứng: gỡ lớp CSS không tồn tại | **0 ms** | **0 ms** | 0,8 / 1,7 / 2,5 ms |

Gỡ tốn đúng cỡ bật: cả hai đều bắt raster lại vùng ấy, còn đối chứng bằng 0. Mỗi lần bật-rồi-gỡ
mua hai lượt raster, nên gắn cặp đó vào `mouseenter`/`mouseleave` là biến chi phí trả một lần
thành chi phí trả mỗi lần rê chuột. Bẫy cụ thể là gỡ **trong khung cuối** — khung đó vừa vẽ vị
trí cuối vừa gộp lớp về; đợi thêm một khung là hết.

**"Gỡ để tiết kiệm bộ nhớ."** Phần ngoài khung nhìn không có gì để tiết kiệm: `cc/tile_memory`
của trang chỉ-có-danh-sách là 2,09MB so với nền 1,8MB. Trả 10ms raster để lấy lại 0,3MB.

**"Đặt lên cả một lớp CSS cũng chẳng sao, phần ngoài tầm đằng nào cũng miễn phí."** Đúng cho danh
sách, nên bảng Memory nhìn vẫn ổn — cho tới khi có một thành phần như băng chuyền, nơi mọi phần
tử đều chồng lên khung nhìn. Lúc đó cùng một dòng CSS nhảy từ 0 lên 160MB. Tiền không theo số
phần tử, nên đếm phần tử không cảnh báo được gì. (`translateZ(0)` cùng cơ chế, cùng ngưỡng
4000px, chỉ khác là trình duyệt không được phép bỏ qua nó.)

### Đánh đổi

- `will-change` **có** đáng tiền khi dùng đúng chỗ: trong 120ms chạy hoạt ảnh `transform` bằng JS
  trên 60 thẻ, `RasterTask` đo được 84,5 / 55,2 / 68,0 ms khi không có nó, tụt xuống
  9,1 / 7,8 / 6,8 ms khi bật, rồi về 59,2 / 61,7 / 79,3 ms ngay khi gỡ. Đổi vùng đệm lấy raster.
- Gom lên khung chứa cho một vùng đệm duy nhất, nhưng đổi một con thì raster lại cả khối; tách ra
  thì đổi lẻ rẻ mà bộ nhớ nhân theo số lớp.
- Ngưỡng 4000px không API nào đọc được; nó để **giải thích** số đo, không phải để thiết kế dựa lên.
- `content-visibility: auto` bỏ cả layout lẫn paint của tấm ngoài màn hình, nhưng chiều cao tài
  liệu thành phụ thuộc `contain-intrinsic-size`, đặt sai thì thanh cuộn nhảy.

### Câu đào sâu

- **"Giá trị nào của `will-change` thì tách lớp?"** Chỗ hay gãy: chép lại danh sách
  "chỉ `transform` và `opacity`". Đo trên Chrome 153 — 4 hộp 300×225, nền 5 lớp, ba lượt giống
  hệt nhau:

  | giá trị `will-change` | có tách lớp hợp thành không |
  |---|---|
  | `transform` · `opacity` · `filter` · **`left`** · **`top`** | **có** |
  | `width` · `background-color` · `box-shadow` · `clip-path` | không |
  | `color` · `contents` · `scroll-position` · `z-index` | không |

  `left` và `top` là chỗ đau: **có** tách lớp nên trả đủ tiền vùng đệm, mà hoạt ảnh `left` vẫn
  chạy layout mỗi khung.

- **"Trang có 500 phần tử `will-change` mà Memory không tăng. Kết luận gì?"** Chỗ hay gãy: kết
  luận `will-change` rẻ. Đúng ra là chưa biết gì — nhiều khả năng phần lớn nằm ngoài 4000px nên
  chưa có lớp, và sẽ được cấp lớp **trong lúc người dùng cuộn tới**, tức dồn việc vào đúng lúc
  bận nhất. Cuộn tới rồi đo lại, đừng đo một lần ở đỉnh trang.

- **"Byte này nằm ở tiến trình nào?"** Chỗ hay gãy: đi tìm ở tiến trình GPU vì "lớp là chuyện của
  GPU". Đo được: footprint tiến trình GPU không đổi, toàn bộ chênh lệch nằm ở renderer và nằm ở
  đó **hai lần** — ô cc raster vào, và tài nguyên GPU chia sẻ ánh xạ vào.

### Nối với

- `CDH-05-02` — mặt đối xứng: ở đó hoạt ảnh không được compositor lo nên phải vẽ lại mỗi khung, ở
  đây compositor lo rồi nhưng trả bằng vùng đệm. Cùng một cán cân, hai đầu.
- `CDH-02-05` — cũng là tab phình thêm hàng trăm MB, nhưng ở đó byte nằm trong heap JS và heap
  snapshot chỉ ra được chủ; ở đây byte ngoài heap nên snapshot không thấy gì.
- Câu 45 (thứ tự render) và Câu 53 (layout thrashing) dựng nền style → layout → paint → composite.
  Giáo án chưa có câu nào về lớp hợp thành hay `will-change`; ghi ra để biết chỗ trống là cố ý.


---

## CDH-05-06: Listener `wheel` thân rỗng đẩy mỗi nấc cuộn từ 16,1ms lên 32,8ms, và `longtask` đếm đúng 0

### Tình huống

Bảng phân tích 40.000 dòng, đã ảo hoá, nằm trong khung cuộn riêng. Người dùng báo "cuộn nặng tay".
Performance panel không có tác vụ nào ≥50ms; `longtask` đếm **0** suốt lượt cuộn.

Thứ duy nhất chạm vào cuộn là hook ghi hướng cuộn cho thanh công cụ ẩn-hiện. Phần tính toán đã dời
sang `requestAnimationFrame` từ lâu, nên thân hàm nay chỉ còn một phép gán:

```ts
useEffect(() => {
  const el = khungRef.current!;
  const ghiHuong = (e: WheelEvent) => { huong.current = e.deltaY > 0 ? 'xuong' : 'len'; };
  el.addEventListener('wheel', ghiHuong);          // thiếu tham số thứ ba
  return () => el.removeEventListener('wheel', ghiHuong);
}, []);
```

Đo trên Chrome 153.0.8010.53 headless. Nhịp khung hình đo bằng `requestAnimationFrame`: trung vị
**16,7ms** trên 40 khung (16,6–16,8). Mỗi ô dưới là trung bình 40 nấc `wheel` bắn qua CDP vào
khung cuộn, ba lượt, luồng chính rảnh:

| Biến thể listener trên khung cuộn | ms mỗi nấc, ba lượt |
|---|---|
| không gắn listener nào | 16,1 / 16,1 / 16,1 |
| `{ passive: true }`, thân rỗng | 16,1 / 16,1 / 16,1 |
| không khai `passive`, thân rỗng | 32,8 / 32,8 / 32,8 |

### Câu hỏi

Thân hàm rỗng mà vẫn đắt thêm 16,7ms, vậy cái gì đang bị tính tiền? Vì sao `longtask` im? Và nếu
Chrome đã tự đặt `passive: true` cho `wheel` trên `window`, `document`, `document.body`, thì còn
chỗ nào để chế độ hỏng này xảy ra?

### Thực sự đang xảy ra gì

Trình duyệt không đọc được thân hàm. Khi một phần tử trên đường hit-test có listener `wheel` chưa
khai `passive`, listener đó **được phép** gọi `preventDefault()`, nên compositor chưa có quyền
cuộn: phải gửi sự kiện sang luồng chính, chờ listener chạy xong, đọc `defaultPrevented`, rồi mới
biết được cuộn hay không. Cái bị tính tiền là **quyền** gọi `preventDefault()`, không phải việc
gọi nó. Bảng sau chốt điều đó — cùng listener, chỉ đổi cờ và thân hàm. Mô hình:
`số khung = 1 + floor(thân / 16,7) + (chặn ? 1 : 0)`.

| thân hàm | passive: tính ra | passive: đo được | chặn: tính ra | chặn: đo được |
|---|---|---|---|---|
| 0ms | 1 khung = 16,7 | 16,2 / 15,9 / 15,9 | 2 khung = 33,4 | 32,9 / 32,5 / 33,0 |
| 4ms | 1 khung = 16,7 | 16,4 / 16,3 / 16,3 | 2 khung = 33,4 | 33,0 / 33,0 / 33,0 |
| 12ms | 1 khung = 16,7 | 16,5 / 16,3 / 16,3 | 2 khung = 33,4 | 33,0 / 33,4 / 33,0 |
| 20ms | 2 khung = 33,4 | 32,3 / 32,5 / 32,6 | 3 khung = 50,1 | 49,6 / 49,6 / 49,6 |
| 40ms | 3 khung = 50,1 | 48,8 / 48,8 / 48,8 | 4 khung = 66,8 | 66,3 / 66,3 / 66,2 |

Mười ô, sai số 0,3–1,3ms, luôn lệch một phía — gốc thời gian của dụng cụ, không phải cơ chế thứ
hai. Đọc ngang: cờ `passive` cộng **đúng một khung** vào mọi hàng. Đọc dọc: thân 0ms, 4ms, 12ms
tốn như nhau vì cả ba lọt trong một khung; qua 16,7ms mới ăn thêm khung. Hai chi phí **cộng nhau
chứ không nhân nhau**, và ở đây thân hàm là một phép gán.

`longtask` im vì không có gì dài: nấc chặn tốn 32,8ms đầu-cuối nhưng tác vụ JS bên trong gần bằng
0, còn ngưỡng 50ms đặt trên **thời lượng tác vụ**. Còn chỗ nào hỏng được? Bắn `wheel` thật vào
từng đích, listener gọi `preventDefault()` rồi đọc lại:

| đích gắn listener | không truyền tuỳ chọn | `{ passive: false }` |
|---|---|---|
| `window` | `cancelable=false`, chặn hụt | `cancelable=true`, chặn được |
| `document` | `cancelable=false`, chặn hụt | `cancelable=true`, chặn được |
| `document.body` | `cancelable=false`, chặn hụt | `cancelable=true`, chặn được |
| `document.documentElement` | `cancelable=false`, chặn hụt | `cancelable=true`, chặn được |
| `<div>` thường | **`cancelable=true`, chặn được** | `cancelable=true`, chặn được |

Hai lối vào. Một: `{ passive: false }` tường minh vẫn được tôn trọng ở cả bốn đích cấp tài liệu —
ép mặc định chỉ áp dụng khi **không** truyền gì. Hai: mọi phần tử khác. Danh sách được ép có cả
`document.documentElement`, thứ hay bị bỏ sót; còn khung cuộn bảng ảo hoá, thân modal, canvas thư
viện biểu đồ thì không — đúng chỗ code ứng dụng gắn listener. Và nó lan theo đường hit-test:

| Nơi gắn listener `{ passive: false }` | ms mỗi nấc khi cuộn trong khung |
|---|---|
| không gắn | 16,1 / 16,1 / 16,1 |
| chính khung cuộn | 32,8 / 32,8 / 32,8 |
| `div` bọc ngoài khung cuộn | 32,8 / 32,8 / 32,8 |
| `document.body` | 32,8 / 32,8 / 32,8 |

Một dòng trên `body` làm chậm **mọi** khung cuộn trong trang. Thêm tải thì hình phạt không dừng ở
một khung — cùng phép đo, kèm `setInterval` chạy 30ms mỗi 40ms, tức 75% bận:

| Biến thể | ms mỗi nấc, ba lượt | nấc chậm nhất | số `longtask` |
|---|---|---|---|
| không listener | 24,8 / 26,5 / 26,4 | 41,3 / 40,9 / 53,6 | 0 / 0 / 0 |
| `{ passive: true }` | 24,7 / 24,8 / 24,8 | 40,6 / 41,7 / 40,9 | 0 / 0 / 0 |
| không khai `passive` | 49,0 / 48,5 / 48,8 | 78,4 / 75,2 / 77,8 | 0 / 0 / 0 |
| `{ passive: false }` | 49,0 / 54,5 / 48,5 | 77,6 / 80,4 / 78,8 | 0 / 0 / 0 |

Gấp đôi ở giá trị điển hình lẫn nấc chậm nhất, `longtask` vẫn 0 ở cả mười hai lượt.

### Cách chứng minh

**1. Đổi đúng một tham số.** Thêm `{ passive: true }`, không động vào thân hàm. Số rơi từ 32,8 về
16,1 thì cờ là nguyên nhân; không rơi thì xem `CDH-05-01` hoặc `CDH-05-02`.

**2. Liệt kê listener kèm cờ, đừng đọc mã.** `getEventListeners($0)` trong Console trả `passive:
false` cho listener chặn. Quét cả trang thì dùng CDP, cùng nguồn dữ liệu:

```js
const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId, depth: -1, pierce: true });
// đo được: [{ type: 'wheel', passive: false, once: false, lineNumber: 0, columnNumber: 9 }]
```

Có `lineNumber`/`columnNumber` nên chỉ thẳng được dòng đăng ký — cần khi listener do thư viện gắn.

**3. Chuỗi Chrome in ra, nguyên văn.** Cảnh báo đúng chủ đề có tồn tại, nhưng ở mức **verbose**,
tức bộ lọc mặc định của Console giấu nó:

```
[Violation] Handling of 'wheel' input event was delayed for 962 ms due to main thread being busy. Consider marking event handler as 'passive' to make the page more responsive.
```

Ba chuỗi còn lại ở mức error nên hiện mặc định, và chỉ in khi listener **gọi** `preventDefault()`:

```
Unable to preventDefault inside passive event listener due to target being treated as passive. See https://www.chromestatus.com/feature/6662647093133312
Unable to preventDefault inside passive event listener due to target being treated as passive. See https://www.chromestatus.com/feature/5093566007214080
Unable to preventDefault inside passive event listener invocation.
```

Hai chuỗi đầu là `wheel` và `touchstart`/`touchmove` bị ép passive vì đích cấp tài liệu — DevTools
in kèm tiền tố `[Intervention]`. Chuỗi ba là khi tự khai `{ passive: true }`.

**4. Đừng chờ cảnh báo lúc đăng ký.** Bật `Log.startViolationsReport` cả bảy hạng mục, gắn listener
chặn trên `window`, `document`, khung cuộn: Chrome 153 **không in gì** — chuỗi "Added non-passive
event listener..." của bản cũ không còn.

### Cách sửa

Chỗ hỏng là một tham số: `el.addEventListener('wheel', ghiHuong, { passive: true })`. Chặn tái
diễn thì cần lưới, vì thư viện cũng gắn listener — bản dev, cài đúng luật ở bảng đích trên:

```ts
declare global {
  interface ImportMeta { env: { DEV: boolean } }   // Vite cấp; khai để trích đoạn tự đứng
}

if (import.meta.env.DEV) {
  const CHAN_CUON = new Set(['wheel', 'mousewheel', 'touchstart', 'touchmove']);
  const goc = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (loai, fn, tuyChon) {
    if (CHAN_CUON.has(loai)) {
      const passive = typeof tuyChon === 'object' && tuyChon ? tuyChon.passive : undefined;
      const capTaiLieu = this === window || this === document
        || this === document.body || this === document.documentElement;
      if (passive === false || (passive === undefined && !capTaiLieu))
        console.warn(`[chặn cuộn] ${loai} trên`, this, new Error().stack);
    }
    return goc.call(this, loai, fn, tuyChon);
  };
}
```

Chỗ **thật sự** cần `preventDefault()` thì khai tường minh, phạm vi nhỏ nhất có thể:

```ts
const zoom = (e: WheelEvent) => {
  if (!e.ctrlKey) return;              // cuộn thường vẫn đi đường compositor
  e.preventDefault();
  datTyLe(t => t * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
};
el.addEventListener('wheel', zoom, { passive: false });
```

`onWheel` của JSX **không** làm được việc này: React 18.3.1 đăng ký `wheel`, `touchstart`,
`touchmove` ở gốc render với `passive: true`. Đo trực tiếp — `nativeEvent.cancelable === false`,
`preventDefault()` bị bỏ qua, console in `Unable to preventDefault inside passive event listener
invocation.` Cần chặn thì phải `ref` + `addEventListener`. Còn nhóm dùng `preventDefault()` chỉ để
chặn nối chuỗi cuộn thì có đường khai báo — cuộn 12 nấc 200px khi khung con đã chạm đáy:

| `overscroll-behavior` của khung con | cuộn khung con | cuộn tài liệu |
|---|---|---|
| mặc định | 1000 / 1000 / 1000 | 2420 / 2400 / 2400 |
| `contain` | 1000 / 1000 / 1000 | 0 / 0 / 0 |

`touch-action` là đường tương ứng cho phía chạm, không đo trong lượt này — lý do ở cuối file.

### Vì sao cách sửa hiển nhiên lại sai

**Rắc `{ passive: true }` lên tất cả.** Chỗ cần `preventDefault()` hỏng ngay, và hỏng lặng ở đúng
một mẫu: `if (e.cancelable) e.preventDefault()`. Listener passive có `cancelable === false` nên
nhánh không chạy, `preventDefault()` không được gọi, nên **không chuỗi nào được in** — Chrome chỉ
lên tiếng khi bạn gọi nó thật.

**Debounce, throttle, hoặc dời việc vào `requestAnimationFrame`.** Thân 0ms, 4ms, 12ms tốn y hệt
nhau: handler trả về ngay vẫn là listener có quyền `preventDefault()`, compositor vẫn phải chờ —
vẫn 32,8ms. Đây đúng là chuyện đã xảy ra: thân hàm rỗng từ lâu mà triệu chứng vẫn còn.

**Đẩy khung cuộn lên layer riêng.** Không chạm đường đi của input.

| Khung cuộn, listener `{ passive: false }` | ms mỗi nấc |
|---|---|
| không thêm gì | 32,8 / 32,8 / 32,8 |
| `will-change: transform` | 32,8 / 32,7 / 32,8 |
| `transform: translateZ(0)` | 32,8 / 32,8 / 32,8 |

Chênh 0,1ms. Layer hoá chữa chuyện paint, không chữa chuyện ai có quyền quyết định có cuộn hay
không.

**Bỏ listener, chuyển sang `scroll`.** Với handler ghi hướng thì đây là cách đúng và về đúng
16,1ms. Nhưng `scroll` báo việc đã rồi, không có `deltaY`, không phân biệt lăn chuột với
`scrollIntoView`, và vẫn giao trên luồng chính — ở tải 30ms/40ms, nấc chậm nhất 41ms.

### Đánh đổi

- `{ passive: true }` là lời hứa không rút lại được trong listener đó: sau cần chặn cuộn thì phải
  gỡ và gắn lại.
- Luật "cấp tài liệu thì mặc định passive" là đặc thù trình duyệt, không phải đặc tả DOM — đừng
  dựa vào nó để khỏi viết `{ passive: true }`.
- Listener chặn tường minh vẫn tính tiền cả nấc nó không quan tâm: handler zoom thoát sớm khi
  `!e.ctrlKey`, mọi nấc cuộn thường trên khung đó vẫn mất một khung. Muốn hết thì gắn lúc
  `pointerdown`, gỡ lúc `pointerup`.
- `overscroll-behavior: contain` chặn nối chuỗi cuộn nhưng chặn luôn pull-to-refresh và overscroll
  của hệ điều hành trong vùng đó.

### Câu đào sâu

- "Thân hàm rỗng thì trình duyệt tối ưu đi được không?" Chỗ hay gãy: nghĩ đây là chuyện engine
  lười. Không tĩnh hoá được — thân hàm có thể gọi một hàm nhận `e` rồi mới `preventDefault()`, hoặc
  chặn trong nhánh phụ thuộc dữ liệu chạy. `passive` sinh ra để hứa trước điều đó.
- "Vì sao hình phạt đúng một khung chứ không bằng thời gian chạy listener?" Chỗ hay gãy: lấy hiệu
  32,8 − 16,1 = 16,7 rồi gán cho "thời gian gửi sự kiện qua luồng chính" — chênh lệch của một phép
  đo không phải lượng bị giữ lại. Hàng 20ms cho thấy đúng: thân 20ms không làm số tăng 20ms mà
  nhảy lên bội số khung kế tiếp. Cái bị lượng tử hoá là **khung hình**, nên thân dưới 16,7ms miễn
  phí còn cờ `passive` luôn mất trọn một khung.
- "Viết test bắt được chuyện này không?" Chỗ hay gãy: khẳng định trên `cancelable`. jsdom thi hành
  `passive` đúng đặc tả cho `preventDefault()` nhưng **không** đặt `cancelable = false` — cùng
  listener `{ passive: true }`, jsdom trả `cancelable: true`, Chrome trả `cancelable: false`, cả
  hai cùng `defaultPrevented: false`. Nên khẳng định trên `defaultPrevented`, không trên
  `cancelable`.

### Nối với

- `CDH-05-01` — buộc layout đồng bộ: ở đó luồng chính tự làm mình bận, ở đây nó rảnh mà cuộn vẫn
  phải xếp hàng qua nó. Cộng dồn thì một khung thành 78ms.
- `CDH-05-02` — hoạt ảnh không được compositor lo: cùng ranh giới, hai phía.
- `CDH-01-09` — nguồn của "việc nhỏ mà liên tục" trong bảng tải: một ký tự gõ vào ô lọc làm 312
  component render trong một commit.
- Câu 8 trong giáo án — event loop ảnh hưởng rendering frame thế nào.
- Câu 84 trong giáo án — bảng 100k dòng đã ảo hoá mà vẫn lag.


---

## CDH-05-07: Cuộn 300px, thanh tiêu đề `sticky` dịch 0px ở `/don-hang` và 299px ở `/bao-cao`, Console sạch, khác nhau đúng một class `overflow-hidden`

### Tình huống

Bảng đơn hàng dùng lại component tiêu đề của trang báo cáo:

```tsx
export function TieuDeBang({ cot }: { cot: Cot[] }) {
  return (
    <div className="sticky top-0 z-20 flex h-10 bg-white border-b">
      {cot.map((c) => <span key={c.khoa} className="px-3">{c.ten}</span>)}
    </div>
  );
}
```

Ở `/bao-cao` nó dính, ở `/don-hang` nó cuộn mất. Cùng component, cùng bản build. Console không in
gì, tab **Styles** cho thấy `position: sticky` và `top: 0px` có hiệu lực, không gạch ngang. Khác
biệt duy nhất ở lớp bọc ngoài bảng của `/don-hang`:

```diff
- <section className="rounded-xl border">
+ <section className="rounded-xl border overflow-hidden">
```

Class ấy thêm để bo góc cắt đúng viền bảng, cách phần tử `sticky` **ba tầng DOM**. Cuộn 300px rồi
đo khoảng cách từ thanh tiêu đề tới hàng đầu: `/bao-cao` tăng **299px**, `/don-hang` tăng **0px**.

### Câu hỏi

`position: sticky` vẫn đang áp dụng, vậy cái gì tắt nó? Vì sao một class cách ba tầng quyết định
được, còn `z-index: 20` thì không? Và đổi sang `position: fixed` hỏng thêm chỗ nào mà QA không
bắt được trong một ngày?

### Thực sự đang xảy ra gì

`sticky` cần đủ **ba** điều kiện, cả ba đều im lặng khi thiếu:

1. Đặt ít nhất một cạnh (`top`/`right`/`bottom`/`left`) cho trục muốn dính.
2. Khối chứa cao hơn phần tử — hiệu số ấy là **quãng dính**, số pixel tối đa nó trượt được.
3. **Vùng cuộn gần nhất** phải thật sự cuộn.

Điều 3 là chỗ commit kia can thiệp. `sticky` dính theo tổ tiên cuộn gần nhất chứ không theo cửa
sổ, và mọi tổ tiên có `overflow` khác `visible` **và khác `clip`** đều thành vùng cuộn, kể cả
`overflow: hidden`. Vùng cuộn gần nhất giờ là `<section>` — mà `<section>` cao `auto` nên
`scrollHeight` bằng `clientHeight`, đo được **1140px** cả hai, tầm cuộn **0**.

Cho vẫn `<section>` ấy `height: 300px` để nội dung tràn thật thì `scrollHeight − clientHeight` ra
**842px**, và `section.scrollTop = 300` làm thanh tiêu đề dịch đúng **299px**. Vậy phát biểu đúng
là: `overflow: hidden` không phá `sticky`, nó **dời cái mốc để dính** sang một hộp không bao giờ
nhúc nhích. `z-index` vì thế cũng vô can.

#### Bảng phân định — tổ tiên nào cướp vùng cuộn

Mỗi biến thể một khối cao 1140px, cuộn cho đỉnh khối lên −300px rồi đọc `getBoundingClientRect()`.
Cột **dịch** là độ dịch của `sticky` so với nội dung liền sau: 299 là dính (1px hụt do viền), 0 là
không. Ba lượt ra cùng một con số.

| Đặt trên tổ tiên | `overflow-x`/`-y` tính ra | Dịch sau 300px, 3 lượt | Dính? |
|---|---|---|---|
| không đặt gì (nền) | `visible`/`visible` | 299 / 299 / 299 | có |
| `overflow: hidden` | `hidden`/`hidden` | 0 / 0 / 0 | **không** |
| `overflow: auto` | `auto`/`auto` | 0 / 0 / 0 | **không** |
| `overflow: scroll` | `scroll`/`scroll` | 0 / 0 / 0 | **không** |
| `overflow-x: hidden` | `hidden`/**`auto`** | 0 / 0 / 0 | **không** |
| `overflow-y: hidden` | **`auto`**/`hidden` | 0 / 0 / 0 | **không** |
| `overflow: clip` | `clip`/`clip` | 299 / 299 / 299 | có |
| `overflow-x: clip` | `clip`/**`visible`** | 299 / 299 / 299 | có |
| `overflow: hidden` cách 1 tầng | — | 0 / 0 / 0 | **không** |
| `overflow: hidden` cách 2 tầng | — | 0 / 0 / 0 | **không** |
| `position: relative` | `visible`/`visible` | 299 / 299 / 299 | có |
| `transform: translateZ(0)` | `visible`/`visible` | 299 / 299 / 299 | có |
| `will-change: transform` | `visible`/`visible` | 299 / 299 / 299 | có |
| `filter: blur(0px)` | `visible`/`visible` | 299 / 299 / 299 | có |
| `contain: paint` | `visible`/`visible` | 299 / 299 / 299 | có |
| `contain: layout` | `visible`/`visible` | 299 / 299 / 299 | có |
| `content-visibility: auto` | `visible`/`visible` | 299 / 299 / 299 | có |

Hai dòng `clip` quan trọng nhất: nó cắt nội dung mà không tạo vùng cuộn. Cột giữa cũng giải thích
vì sao `overflow-x: hidden` giết `sticky` theo chiều dọc — một trục khác `visible` thì trục kia bị
đổi từ `visible` thành `auto`, và `clip` là ngoại lệ duy nhất.

`html` và `body` đo riêng, vì có luật truyền `overflow` lên viewport:

| Đặt `overflow-x: hidden` ở | `html` tính ra | `body` tính ra | Dịch, 3 lượt | Dính? |
|---|---|---|---|---|
| không đâu | `visible`/`visible` | `visible`/`visible` | 299 / 299 / 299 | có |
| chỉ `html` | `hidden`/`auto` | `visible`/`visible` | 299 / 299 / 299 | có |
| chỉ `body` | `visible`/`visible` | `hidden`/`auto` | 299 / 299 / 299 | có |
| **cả hai** | `hidden`/`auto` | `hidden`/`auto` | **0 / 0 / 0** | **không** |

Chỉ phần tử **đầu tiên** trong cặp được truyền `overflow` lên viewport, và nó thì tự coi như
`visible`. Nên `html, body { overflow-x: hidden }` — dòng ai cũng dán vào để dẹp thanh cuộn
ngang — làm `body` giữ `hidden`/`auto` của chính nó và thành vùng cuộn tầm 0: `body.scrollHeight`
bằng `body.clientHeight` ở 3393px, còn `html` vẫn cuộn 2924px (= 3393 − 469 cao cửa sổ).

#### Bảng phân định — quãng dính

| Biến thể | Cao khối chứa | Cao phần tử | Quãng dính | Dịch khi cuộn 300 / 500 / 900 | Dính? |
|---|---|---|---|---|---|
| khối chứa 1140px, phần tử 40px | 1140 | 40 | 1100 | 299 / 499 / 899 | có |
| khối chứa 340px, phần tử 40px | 340 | 40 | 300 | 298 / 298 / 298 | dính rồi bị đẩy |
| khối chứa cao đúng bằng phần tử | 40 | 40 | 0 | 0 / 0 / 0 | **không** |
| flex, phần tử không đặt `height` | 1102 | **1100** | **2** | 0 / 0 / 0 | **không** |
| flex + `align-items: flex-start` | 1102 | 18 | 1084 | 299 / 499 / 899 | có |
| flex + `align-self: flex-start` | 1102 | 18 | 1084 | 299 / 499 / 899 | có |
| grid, phần tử không đặt `height` | 1102 | **1100** | **2** | 0 / 0 / 0 | **không** |
| grid + `align-items: start` | 1102 | 18 | 1084 | 299 / 499 / 899 | có |

Dòng 340px cho thấy `sticky` khác `fixed`: dính tối đa 298px (300 trừ 2px viền) rồi bị khối chứa
đẩy đi, cuộn thêm 600px vẫn đứng nguyên. Hai dòng flex và grid đáng chú ý hơn — không ai đặt
`height` ở đâu, vậy mà `sticky` cao 1100px trong khối chứa 1102px, vì `align-items` mặc định là
`stretch` kéo nó cao bằng cả hàng. Đây là con bọ "sidebar `sticky` không chịu dính" kinh điển, và
không dòng CSS nào trông giống nguyên nhân.

### Cách chứng minh

**1. Đừng tìm trong Elements.** Chrome 153 đăng ký đúng 17 huy hiệu cho cây DOM: `ad`,
`container`, `custom-element`, `flex`, `grid`, `grid-lanes`, `interest`, `media`, `popover`,
`reveal`, `scroll`, `scroll-snap`, `slot`, `view-source`, `starting-style`, `subgrid`,
`top-layer`. **Không có huy hiệu `sticky`.** Có huy hiệu `scroll` (nhãn trợ năng nguyên văn
*"This element has a scrollable overflow"*), nhưng nó bám cờ `DOM.isScrollable` nên đòi vừa tràn
thật vừa cuộn được bằng chuột: trên trang 27 biến thể, **0/27** vùng cuộn phá `sticky` được gắn,
còn chứng dương `overflow: auto; height: 100px` chứa 900px nội dung thì **có**. Chỗ duy nhất biết
về `sticky` là panel **Layers** — *"Sticky box W × H (at X, Y)"*, *"Containing block W × H (at X,
Y)"*, *"Nearest layer shifting sticky box"*, *"Nearest layer shifting containing block"* — và nó
chỉ hiện khi phần tử có layer riêng.

**2. Hỏi thẳng DOM.** Ba điều kiện, một hàm dán vào Console:

```js
window.viSaoKhongDinh = function (el) {
  const s = getComputedStyle(el);
  if (s.position !== 'sticky') return 'position là ' + s.position + ', không phải sticky';
  const canh = ['top', 'right', 'bottom', 'left'].filter((k) => s[k] !== 'auto');
  if (!canh.length) return 'chưa đặt cạnh nào trong top/right/bottom/left';

  const de = document.documentElement;
  const deAn = getComputedStyle(de).overflowY !== 'visible';
  const chan = (o) => o !== 'visible' && o !== 'clip';      // clip KHÔNG tạo vùng cuộn
  let vung = null;
  for (let p = el.parentElement; p && p !== de; p = p.parentElement) {
    if (p === document.body && !deAn) continue;             // body nhường cuộn cho viewport
    const ps = getComputedStyle(p);
    if (chan(ps.overflowX) || chan(ps.overflowY)) { vung = p; break; }
  }
  const quang = Math.round(
    el.parentElement.getBoundingClientRect().height - el.getBoundingClientRect().height);

  if (vung) {
    const ps = getComputedStyle(vung);
    return `vùng cuộn gần nhất: ${vung.tagName.toLowerCase()}.${vung.className}` +
      ` (overflow ${ps.overflowX}/${ps.overflowY}), tầm cuộn ${vung.scrollHeight - vung.clientHeight}px`;
  }
  return `dính theo viewport, quãng dính ${quang}px, cạnh đã đặt: ${canh.join(',')}`;
};
```

Chạy trên 27 biến thể, kết quả khớp bảng phân định; ở `/don-hang` nó in `vùng cuộn gần
nhất: section.rounded-xl border overflow-hidden (overflow hidden/hidden), tầm cuộn 0px`. Chốt
bằng `vung.scrollTop = 300` rồi đọc lại rect: dịch 299px nghĩa là `sticky` vẫn chạy đúng, vấn đề
chỉ ở vùng cuộn.

**3. Đếm cái nào hay gặp.** Quét 1.682 file `.tsx/.ts/.css` của một sản phẩm thật:
`overflow: hidden` trong CSS **141** lần, class `overflow-hidden` của Tailwind **116** — tổng
**257**; `overflow: auto|scroll` **42**; `overflow-x: hidden` **3**; `overflow: clip` **0**;
`position: sticky` **15** — nhiều gấp **6,1 lần** `overflow` dạng cuộn được, gấp **17 lần** số chỗ
dùng `sticky`. Số một repo không phải luật, nhưng khớp bảng phân định: nguyên nhân hay gặp nhất
**không** phải `overflow: auto` mà là `overflow: hidden` viết cho việc khác hẳn — bo góc, cắt ảnh,
dẹp thanh cuộn ngang.

### Cách sửa

**Lớp bọc chỉ cần cắt thì đổi sang `clip`.** Đo ba dạng — `overflow: clip` trên cha,
`overflow-x: clip` trên cha, và một lớp `clip` nằm trong hộp cuộn thật — đều dịch đủ 299px.

```diff
- <section className="rounded-xl border overflow-hidden">
+ <section className="rounded-xl border overflow-clip">
```

**Lớp bọc thật sự cần cuộn** thì đưa thanh tiêu đề vào trong, để nó dính theo hộp — đo trên
`overflow: auto; height: 300px`, con trực tiếp dịch đủ 299px. **Nguyên nhân là quãng dính** thì
gỡ `stretch` chứ đừng đặt `height`: `align-self: flex-start` cho flex item, `align-items: start`
cho lưới — đo được 1084px thay vì 2px.

Chốt bằng một phép kiểm chạy được, vì bug này tái phát mỗi lần ai đó thêm một class bo góc:

```ts
test('thanh tiêu đề bảng không bị tổ tiên nào cướp vùng cuộn', async ({ page }) => {
  await page.goto('/don-hang');
  const truoc = await page.locator('[data-test=tieu-de-bang]').boundingBox();
  await page.mouse.wheel(0, 300);
  const sau = await page.locator('[data-test=tieu-de-bang]').boundingBox();
  expect(sau!.y).toBeCloseTo(truoc!.y, 0);     // dính thì y giữ nguyên trong cửa sổ
});
```

### Vì sao cách sửa hiển nhiên lại sai

**Đổi sang `position: fixed`.** Dính ngay, và hỏng bốn chỗ:

| Cùng một thanh tiêu đề, cha rộng 600px | `sticky` | `fixed` |
|---|---|---|
| bề rộng khi không khai `width` | 598px (đầy cha) | **50px** (co theo chữ) |
| còn chiếm chỗ trong dòng chảy | có | **không** — hàng dưới nhảy lên 40px |
| khi đáy cha đã trôi lên −280px | bị đẩy theo, ở −299px | **vẫn đứng ở 0**, đè lên phần sau |
| trong tổ tiên `transform: translateZ(0)` | 0 (dính) | **−500 (trôi theo trang)** |

Ba dòng đầu là giá trả ngay: tự khai `width`, tự chừa `padding-top` bù 40px biến mất (chừa sai
là một cú dịch bố cục cộng vào CLS), mất chỗ dừng ở cuối vùng cha.

Dòng thứ tư mới là chỗ phản bội. `fixed` có bẫy riêng, đối xứng với `sticky`: bảy thuộc tính trên
tổ tiên — `transform`, `filter`, `will-change: transform`, `backdrop-filter`, `perspective`,
`contain: paint`, `contain: layout` — đều biến tổ tiên thành khối chứa của `fixed`, và phần tử
trôi theo trang đúng 500px thay vì đứng ở 0. Bảy thứ ấy rải khắp một design system bình thường:
kính mờ của modal, `will-change` của ngăn kéo trượt. Mà tổ tiên `overflow: hidden` kia lại
**không** kích hoạt bẫy ấy — `fixed` vẫn ở 0 còn `sticky` trôi về −499. Hai cơ chế không giao
nhau, nên mỗi lần chuyển qua lại là một lần trang khác hỏng.

**Tăng `z-index`.** Không đổi gì, vì phần tử không bị che — và tốn thời gian nhất, đúng vì nó
không bao giờ *làm hỏng* thứ gì nên không có tín hiệu bảo ta dừng.

**Gỡ `overflow: hidden`** mở lại đúng thứ commit kia vá. **Nghe `scroll` rồi tự bật/tắt `fixed`
bằng JavaScript** làm lại việc trình duyệt đã làm sẵn trên compositor, và vẫn dính cả bốn hàng
trên.

### Đánh đổi

- `overflow: clip` **không cuộn được bằng bất cứ cách nào**, kể cả `scrollTop` hay
  `scrollIntoView`. Lúc cần cuộn hộp ấy bằng mã, nó im lặng không làm gì.
- Dính theo cửa sổ là dính theo **toàn trang**. Muốn dừng ở đáy một khối thì khối ấy phải là khối
  chứa, và quãng dính bị chặn theo chiều cao khối — như dòng 340px, dính 298px rồi thôi.
- Gỡ `stretch` làm phần tử co theo nội dung, nên nền, viền, chia cột đang dựa vào việc nó cao
  bằng cả hàng phải dựng lại. Và không có cách kiểm tĩnh: nguyên nhân là quan hệ lúc chạy, nên
  phép kiểm cần trình duyệt thật.

### Câu đào sâu

- **"Hộp bọc chỉ cuộn ngang. `sticky top` bên trong có dính không?"** Chỗ hay gãy: trả lời "mỗi
  trục xét riêng nên có" rồi dừng. `overflow` tính ra của **cả hai** trục mới quyết định hộp đó
  có phải vùng cuộn — `overflow-y: hidden` một mình vẫn giết `sticky` dọc, vì `overflow-x` bị đổi
  từ `visible` thành `auto`.
- **"Vì sao `transform` trên tổ tiên phá `fixed` mà không phá `sticky`?"** Chỗ hay gãy: gom hai
  thứ vào câu "tạo stacking context nên hỏng". Stacking context vô can. `fixed` hỏng vì
  `transform` tạo **khối chứa** mới, mà khối chứa ấy cuộn theo trang; `sticky` tính vị trí dính
  theo **vùng cuộn**, thứ `transform` không tạo ra.

### Nối với

- `CDH-05-01` — các bước của một khung hình; `sticky` xử lý ở bước compositing nên không tốn gì
  khi cuộn, còn bản vá nghe `scroll` thì tốn.
- `CDH-02-09` — cùng chế độ hỏng của **dụng cụ**: phép đo có sẵn trả "không có gì" trong khi hiện
  tượng vẫn xảy ra. `CDH-01-11` — "nhìn thì đúng, đo rect mới thấy sai".
- Câu 53 (layout thrashing — đoạn chẩn đoán trên leo tổ tiên và đọc rect, đừng chạy mỗi frame) và
  Câu 45.1 (Critical Rendering Path) trong giáo án.


---

## CDH-05-08: Thêm `content-visibility: auto` cắt layout từ 73ms còn 17ms, trang co từ 368.680px xuống 90.528px, và CLS vẫn báo 0,00

### Tình huống

Trang nhật ký kiểm toán, 400 mục, mỗi mục một tiêu đề và 2–29 đoạn văn. Chiều cao thật của
mục chạy từ 165px tới 1.677px, trung bình 921,7px; cả trang cao **368.680px**. Trang dựng
sẵn trên server, không phân trang, không ảo hoá.

Một MR thêm đúng một dòng CSS:

```css
.muc-nhat-ky {
  border-bottom: 1px solid #ccc;
  padding: 12px;
  content-visibility: auto;      /* dòng được thêm */
}
```

Số đo trước/sau trên máy CI đẹp: thời gian layout lúc tải giảm từ 73ms xuống 17ms. MR được
merge. Ba ngày sau bộ phận hỗ trợ chuyển lên hai loại phiếu: *"bấm link trong email vào
đúng mục thì thấy đúng, cuộn lên một chút là nội dung trôi đi đâu mất"*, và *"kéo thanh
cuộn đến giữa trang thì nó tự nhảy"*. Bảng theo dõi RUM không có gì: CLS trung vị 0,00,
phân vị 75 cũng 0,00, y như trước khi merge.

Một lượt đo trong phòng, Chrome 153 headless, khung nhìn 1280×900, ba lượt mỗi biến thể,
ba lượt trùng khít tới từng pixel. `layout` và `recalc` lấy từ CDP `Performance.getMetrics`
(`LayoutDuration`, `RecalcStyleDuration`) ngay sau `load`; cột "khối dựng thật" đếm số khối
có `getBoundingClientRect().height` khác chiều cao giữ chỗ.

| biến thể | `scrollHeight` sau tải | khối dựng thật | `LayoutDuration` | `RecalcStyleDuration` | `LayoutCount` |
|---|---|---|---|---|---|
| A — không `content-visibility` | 368.680 | 400 / 400 | 71,2 / 73,2 / 73,6 ms | 3,3–3,4 ms | 1 |
| B — `content-visibility: auto` | **90.528** | **90 / 400** | 17,2 / 17,5 / 18,3 ms | 1,5–1,6 ms | 3 |
| C — thêm `contain-intrinsic-size: 900px` | 369.984 | 4 / 400 | 1,1 / 1,2 / 1,2 ms | 0,6–0,7 ms | 3 |
| D — `contain-intrinsic-size` đúng từng khối | 378.580 | 4 / 400 | 1,0 / 1,0 / 1,1 ms | 0,7 ms | 2 |
| E — `contain-intrinsic-size: auto 900px` | 369.984 | 4 / 400 | 1,0 / 1,2 / 1,2 ms | 0,6–0,7 ms | 3 |

Cuộn hết trang một lượt, bước 800px, đọc `scrollHeight` sau mỗi bước. `LayoutShift` thu
bằng `PerformanceObserver` cài từ trước khi tài liệu chạy, `buffered: true`:

| biến thể | tổng \|Δ`scrollHeight`\| | số bước có nhảy | nhảy lớn nhất một bước | sai số vị trí con trỏ thanh cuộn | CLS |
|---|---|---|---|---|---|
| A | 0 | 0 / 461 | 0 | 0 % | **0,00** (0 entry) |
| B | **278.152** | 20 / 461 | **28.224** | **67,5 %** | **0,00** (0 entry) |
| C | 141.432 | 350 / 461 | 760 | 0,3 % | **0,00** (0 entry) |
| D | 9.900 | 333 / 461 | 50 | 0,7 % | **0,00** (0 entry) |
| E | 141.432 | 350 / 461 | 760 | 0,3 % | **0,00** (0 entry) |

Còn Ctrl+F, đo bằng `window.find()` từ đỉnh trang, chuỗi cần tìm nằm trong mục 380:

| biến thể | `window.find()` trả | tốn | `scrollY` sau khi tìm | `scrollHeight` lúc đó |
|---|---|---|---|---|
| A | `true` | 19,9–34,9 ms | 351.262 | 368.680 |
| B | `true` | 85,7–104,4 ms | **138.798** | **158.988** |
| C, E | `true` | 118,3–131,3 ms | 351.446 | 370.496 |
| D | `true` | 122,9–131,2 ms | 360.662 | 378.480 |

### Câu hỏi

90.528px gồm những gì, và vì sao biến thể B chỉ bỏ qua được 310 khối trong khi biến thể C
bỏ qua được 396? CLS bằng 0,00 trong khi chiều cao tài liệu đổi 278.152px — dụng cụ hỏng
hay hiện tượng không phải dịch bố cục? Ctrl+F tìm thấy chữ ở cả năm biến thể, vậy phiếu hỗ
trợ đang tả cái gì? Và nếu `contain-intrinsic-size: 900px` sai tổng chỉ 1.304px trên
368.680px thì vì sao nó vẫn còn 141.432px dịch?

### Thực sự đang xảy ra gì

**90.528px không phải một ước lượng, nó là số không cộng với lề.** Khi một khối
`content-visibility: auto` bị bỏ qua và không có `contain-intrinsic-size`, hộp nội dung của
nó là **0**; thứ còn lại chỉ là padding và viền. Ở trang này padding 12+12 và viền 1, ra
đúng 25px mỗi khối. Phép cộng khớp tới từng pixel:

| phần | số khối | mỗi khối | cộng |
|---|---|---|---|
| khối được dựng thật (mục 0–89) | 90 | chiều cao thật | 82.778 |
| khối bị bỏ qua | 310 | 25 (padding 24 + viền 1) | 7.750 |
| | 400 | | **90.528** |

**Vì sao 90 khối được dựng thật mà không phải 4.** Chrome dựng phần nằm trong khung nhìn
cộng một vùng đệm quanh nó. Khi khối bị bỏ qua chỉ còn 25px, 310 khối như thế chỉ chiếm
7.750px tài liệu — cả một vùng lẽ ra dài 285.902px bị nén vào chưa tới 8.000px, nên hàng
chục khối rơi vào vùng đệm và bị dựng thật. Đây là vòng tự nuôi: giữ chỗ càng hụt thì càng
nhiều khối lọt vào vùng đệm. Đo được ngay ở cột "khối dựng thật": **B dựng 90, C dựng 4**.
Chính chỗ này giải thích cột `LayoutDuration`: 17,2ms của B so với 1,1ms của C, chênh **15
lần**, và cả hai đều đã bật `content-visibility: auto`. Nói cách khác, phần lớn cái lợi mà
MR tưởng là của `content-visibility` thật ra chưa được lấy.

| | dựng thật | `LayoutDuration` | so với A (73,2ms) |
|---|---|---|---|
| A | 400 khối | 73,2 ms | — |
| B | 90 khối | 17,2 ms | 4,3 × |
| C | 4 khối | 1,1 ms | **67 ×** |

**CLS 0,00 không phải dụng cụ hỏng — nó đang đo đúng thứ nó định nghĩa.** `layout-shift`
đếm phần tử **đang hiển thị trong khung nhìn** đổi vị trí. Ở đây mọi thay đổi xảy ra **dưới
khung nhìn**: khối chưa tới lượt nở ra, đẩy chiều cao tài liệu lên, không phần tử nào đang
nhìn thấy đổi chỗ. Ba lượt, cả năm biến thể, **0 entry**, kể cả biến thể B với 278.152px
trôi. Thứ đổi là **mẫu số** của thanh cuộn: ở `y = 89.600`, con trỏ đang ở 100 % quãng
đường của một tài liệu cao 90.528px, trong khi vị trí đúng trên tài liệu 368.680px là
24,4 % — lệch **75,6 điểm phần trăm**, và giá trị lớn nhất đo được qua cả lượt cuộn là
**67,5 %**. Người dùng thấy con trỏ thanh cuộn tự co lại và nhảy lên; CLS không có ô nào để
ghi chuyện đó. Nếu cổng chất lượng của bạn chỉ có CLS thì chế độ hỏng này đi qua được.

**Ctrl+F vẫn tìm thấy chữ. Cái hỏng là chỗ nó đáp xuống.** `window.find()` trả `true` ở cả
năm biến thể, ba lượt, và `getSelection()` đúng chuỗi cần tìm. Nhưng ở biến thể B nó dừng ở
`scrollY = 138.798` trong khi vị trí thật của mục đó là **351.262** — lệch **212.464px** —
vì lúc ấy tài liệu mới cao 158.988px chứ chưa phải 368.680px. Cùng chuyện với liên kết sâu:
mở thẳng `#s380` thì B đáp xuống `y = 58.444` trên một tài liệu cao 75.800px, còn vị trí
đúng là 351.324 — lệch **292.880px**. Trong cả hai trường hợp mục cần tìm **đang nằm đúng
đỉnh khung nhìn**, nên người dùng thấy đúng thứ họ muốn; chỉ cần cuộn tiếp là phần phía
trên nở ra và mọi thứ trôi. Đúng câu trong phiếu hỗ trợ: "thấy đúng, cuộn lên một chút là
trôi đi đâu mất". Giá phải trả thêm: tìm tốn 19,9–34,9ms ở A so với 85,7–131,3ms ở bốn biến
thể còn lại, **3–6 lần**.

**Ba thứ khác gãy theo, mỗi thứ một triệu chứng riêng.** Đo trên mục 380, cao thật 445px:

| phép đọc | A | B (bỏ qua) | kết luận |
|---|---|---|---|
| `el.innerText.length` | 1.162 | **0** | mã dùng `innerText` thấy chuỗi rỗng |
| `el.textContent.length` | 1.146 | 1.146 | `textContent` không đụng tới bố cục nên vẫn đủ |
| `el.getBoundingClientRect().height` | 445 | 25 | giữ chỗ, không phải chiều cao thật |
| `el.querySelector('h2')` `.height` / `.top` | 28 / 351.336 | 28 / **90.040** | cao thì đúng, vị trí lệch 261.296px |
| `IntersectionObserver` `boundingClientRect.height` | 445 | **25** | sentinel/analytics đọc phải hộp giữ chỗ |
| `Accessibility.getPartialAXTree` | `heading` + 7 `paragraph` + `link` | **không node con nào** | cây trợ năng rỗng tại thời điểm chụp |
| `a.focus()` bên trong | được | **được** | tiêu điểm vẫn vào được |
| `el.scrollIntoView()` → `rect.top` | 0 | 0 | đưa đúng lên đỉnh, chỉ sai vị trí tài liệu |

Dòng thứ tư đáng chú ý: đọc hình học của **con** bên trong khối bị bỏ qua không ném lỗi,
không ép khối cha dựng (cha vẫn 25px, `scrollHeight` không đổi), mà trả về một con số trông
hợp lý nhưng sai — chiều cao đúng, toạ độ tính trên trang đã co. Một hàm đo đạc chạy trong
lúc cuộn sẽ ghi nhận toàn số rác mà không có dấu hiệu nào.

### Cách chứng minh

**1. So `scrollHeight` lúc tải với tổng chiều cao thật.** Một dòng, phân định ngay:
`document.documentElement.scrollHeight` sau `load` là 90.528 trong khi trang thật cao
368.680. Tỉ số 24,6 % là thứ không nhầm với gì khác. Nếu con số này khớp thì phần giữ chỗ
đúng và vấn đề nằm chỗ khác.

**2. Đếm số khối thật sự được dựng, đừng đếm số khối có `content-visibility`.**

```js
const ds = [...document.querySelectorAll('.muc-nhat-ky')];
const gom = new Map();
for (const e of ds) {
  const h = Math.round(e.getBoundingClientRect().height);
  gom.set(h, (gom.get(h) ?? 0) + 1);
}
// chiều cao nào xuất hiện hàng trăm lần thì đó là hộp giữ chỗ
console.table([...gom].sort((a, b) => b[1] - a[1]).slice(0, 5));
```

B cho `[[25, 310], …]`, C cho `[[925, 396], …]`, A cho 28 nhóm gần bằng nhau. Số khối bị bỏ
qua chính là số ở nhóm đầu, và **400 trừ đi nó** là số khối bạn vẫn đang trả tiền layout.

**3. Ghi `scrollHeight` theo từng bước cuộn, không đợi `LayoutShift`.** `LayoutShift` sẽ
không bắn — đã đo, 0 entry ở cả năm biến thể. Dụng cụ đúng là chuỗi `scrollHeight`:

```js
const moc = [];
for (let y = 0; y < document.documentElement.scrollHeight; y += 200) {
  window.scrollTo(0, y);
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  moc.push(document.documentElement.scrollHeight);
}
const tong = moc.reduce((s, h, i) => i ? s + Math.abs(h - moc[i - 1]) : 0, 0);
```

**4. Chạy ngược.** Gỡ đúng dòng `content-visibility` thì `tong` về 0 và `scrollHeight` lúc
tải bằng chiều cao thật. Còn nhảy thì nguồn nằm chỗ khác — ảnh không `aspect-ratio`, phông
chữ đổi số đo, hoặc nội dung chèn thêm; xem `CDH-05-03`.

**5. Bước cuộn phải đủ mịn, nếu không phép cộng không khớp.** Ở bước 800px biến thể C cho
tổng 141.432. Ở bước 200px cho **155.176**, và 155.176 đúng bằng Σ|925 − hᵢ| trên 396 khối
giữ chỗ, với đúng **396 bước có nhảy** — mỗi khối một bước. Chênh 13.744px giữa hai lần đo
là do trong cùng một bước 800px có khi hai khối cùng được dựng, một cái dài hơn chỗ giữ,
một cái ngắn hơn, nên bù trừ nhau trước khi đọc. Cùng phép đo đó với biến thể B cho
**278.152 ở cả hai bước** vì `scrollHeight` của B chỉ tăng, không có gì để bù trừ. Bài học
chung: khi đại lượng có dấu, độ mịn của phép lấy mẫu là một phần của kết quả.

### Cách sửa

```css
.muc-nhat-ky {
  border-bottom: 1px solid #ccc;
  padding: 12px;
  content-visibility: auto;
  /* 900px chỉ là giá trị cho lần đầu; `auto` bảo trình duyệt nhớ số thật sau đó */
  contain-intrinsic-size: auto 900px;
}
```

Và đặt số thật cho từng mục khi server biết nó, thay vì để cả 400 mục chung một số:

```tsx
/** Chiều cao HỘP NỘI DUNG, không phải chiều cao hộp viền. */
function caoNoiDung(muc: MucNhatKy): number {
  return 28 + muc.soDoan * 32;     // tiêu đề 28px + mỗi đoạn 24px chữ + 8px lề
}

export function OMucNhatKy({ muc }: { muc: MucNhatKy }) {
  return (
    <section
      className="muc-nhat-ky"
      style={{ containIntrinsicSize: `auto ${caoNoiDung(muc)}px` }}
    >
      <h2>{muc.tieuDe}</h2>
      {muc.doan.map((d, i) => <p key={i}>{d}</p>)}
    </section>
  );
}
```

Hai điểm bắt buộc đúng, cả hai đều đo được:

**`contain-intrinsic-size` đặt hộp NỘI DUNG.** Biến thể D nạp cho mỗi khối đúng
`getBoundingClientRect().height` của nó — tức hộp **viền** — và vì `.muc-nhat-ky` có
`box-sizing: border-box` nên mỗi khối giữ chỗ **thừa 25px**. 396 khối × 25 = **9.900px**,
đúng bằng 378.580 − 368.680. "Số đúng" mà lấy sai hộp thì vẫn còn 9.900px dịch.

**`auto` là phần làm nên khác biệt, và nó không giúp gì cho lượt cuộn đầu.** Biến thể C và
E trùng khít nhau ở mọi cột: 369.984, 1,1ms, 141.432, 760, 0,3 %. Cái `auto` thêm vào là
**kích thước nhớ lại**. Đo trực tiếp trên mục 200 (giữ chỗ 925px, cao thật 613px): cho nó
dựng thật một lần rồi ép bỏ qua trở lại bằng `content-visibility: hidden` —

| | sau khi bị bỏ qua lại | khối chưa từng dựng |
|---|---|---|
| `contain-intrinsic-size: 900px` | **925** | 925 |
| `contain-intrinsic-size: auto 900px` | **613** | 925 |

Ba lượt như nhau. Từ lần dựng thứ hai trở đi, `auto` không còn dùng số bạn đoán nữa. Với
mục chưa ai cuộn tới thì hai cách vẫn y hệt — nên con số ban đầu vẫn phải đặt cho tử tế.

### Vì sao cách sửa hiển nhiên lại sai

**Đoán một con số rồi kiểm bằng tổng chiều cao.** `contain-intrinsic-size: 900px` là trung
bình gần như hoàn hảo: tổng ra 369.984 so với 368.680, **sai 1.304px, tức 0,35 %**. Bất cứ
phép kiểm nào nhìn vào tổng chiều cao trang cũng cho qua. Nhưng dịch tích luỹ vẫn là
**155.176px, bằng 42 % chiều cao trang**, vì **257 trong 400 khối lệch quá 300px** so với
900 và **142 khối lệch quá 500px** — chỗ hụt và chỗ thừa triệt tiêu nhau trên tổng mà không
triệt tiêu nhau trên đường cuộn. Đây là chỗ hay bị hiểu ngược: con số đoán **không** làm
khối lệch nhiều nhảy mạnh hơn. Đo được điều ngược lại — nhảy lớn nhất một bước rơi từ
**28.224px (B) xuống 760px (C)**, và 760 chính là 925 − 165, đúng khối ngắn nhất trang. Cái
đổi chiều xấu đi là **số lần**: 20 bước có nhảy ở B thành 350 bước ở C. B là hai chục cú
giật lớn, C là ba trăm rưỡi cú rung nhỏ. Tổng giảm một nửa, cảm giác thì khác hẳn chứ không
hẳn tốt hơn.

**Gỡ `content-visibility` cho xong chuyện.** Triệu chứng hết sạch — bảng đo cho A: 0 dịch,
0 sai số thanh cuộn, Ctrl+F về 19,9ms và đáp đúng chỗ. Đổi lại `LayoutDuration` quay về
73,2ms, gấp **67 lần** so với 1,1ms. Bạn vứt đi thứ MR đó lấy được, trong khi cách sửa đúng
giữ nguyên nó.

**Thêm `content-visibility` nhưng quên `contain-intrinsic-size` vì "để trình duyệt tự lo".**
Đây đúng là biến thể B, và nó là biến thể tệ nhất trong bảng ở **cả hai** phía: dịch
278.152px, thanh cuộn lệch 67,5 %, đồng thời layout 17,2ms — gấp 15 lần biến thể C. Không
có sự đánh đổi nào ở đây cả, chỉ có một ô bị bỏ trống.

**Lấy `innerText` để dựng chỉ mục tìm kiếm trong trang, hoặc để cắt chuỗi.** Đo được:
`innerText` của khối bị bỏ qua trả **0 ký tự**, `textContent` trả đủ 1.146. Mã không ném
lỗi, chỉ lặng lẽ bỏ sót đúng những mục người dùng chưa cuộn tới. Đổi sang `textContent` là
xong.

**Đặt cổng CI bằng CLS.** Đã đo: **0,00 ở cả năm biến thể, 0 entry**, kể cả biến thể trôi
278.152px. Cổng dựa trên CLS cho biến thể B đi qua. Đại lượng đúng để chặn là chênh giữa
`scrollHeight` lúc tải và tổng chiều cao thật, hoặc chuỗi `scrollHeight` theo bước cuộn.

**Chuyển sang ảo hoá bằng JavaScript cho chắc.** Giải được đúng một nửa và tự sinh nửa còn
lại: `react-window` bỏ phần tử khỏi DOM hẳn, nên Ctrl+F **thật sự** không tìm thấy — khác
hẳn `content-visibility`, nơi `window.find()` trả `true` ở cả năm biến thể. Bạn đổi một lỗi
sai toạ độ lấy một lỗi mất nội dung. Xem Câu 84 trong giáo án về chuyện ảo hoá không phải
lúc nào cũng là câu trả lời.

### Đánh đổi

- `contain-intrinsic-size: auto <length>` chỉ nhớ trong **cùng một tài liệu**. Tải lại
  trang là quên. Với trang người dùng mở rồi cuộn lên cuộn xuống thì đáng; với trang mở một
  lần rồi đi thì `auto` không đóng góp gì ngoài việc không gây hại.
- Trong phép đo này tôi **không** ép được Chrome khoá lại một khối đã dựng: cuộn hết trang
  rồi quay về đỉnh và bơm 400 khung hình, `scrollHeight` vẫn 368.680 và mục 380 vẫn 445px ở
  cả năm biến thể. Nghĩa là cái lợi của `auto` chứng minh được bằng đường ép
  `content-visibility: hidden`, còn đường khoá lại tự nhiên thì phép đo của tôi không chạm
  tới. Đừng hứa với ai về số bộ nhớ tiết kiệm được mà chưa đo trên chính trang của mình.
- Tính chiều cao từng mục ở server là thêm một chỗ có thể lệch với thực tế: đổi phông, đổi
  `line-height`, đổi chiều rộng khung nhìn đều làm công thức sai. Sai theo kiểu có hệ thống
  (luôn hụt 25px) thì dễ thấy; sai theo kiểu tuỳ nội dung thì quay lại đúng biến thể C.
- `content-visibility: auto` bắt buộc kéo theo `contain: layout style paint` trên khối. Nếu
  trong mục có phần tử `position: fixed`, `position: absolute` neo ra ngoài, hay bóng đổ
  tràn ra khỏi biên, nó sẽ bị cắt hoặc đổi gốc toạ độ. Chỗ này không có cách sửa mềm, phải
  đổi bố cục.
- Ctrl+F đắt hơn: 19,9–34,9ms thành 85,7–131,3ms, gấp 3–6 lần, và con số này tăng theo số
  khối bị bỏ qua. Trên trang dài hơn nhiều thì đây có thể thành triệu chứng chính.

### Câu đào sâu

- **"CLS bằng 0 mà người dùng vẫn kêu nhảy — vậy chúng ta đo sai chỗ nào?"** Chỗ hay gãy:
  ứng viên khẳng định `layout-shift` bị lỗi, hoặc đi tìm `hadRecentInput`. Cả hai đều trượt.
  `layout-shift` chỉ tính phần tử **đang hiển thị** đổi vị trí; ở đây thứ đổi nằm dưới khung
  nhìn và thứ nhảy là **mẫu số của thanh cuộn**, không phải phần tử nào. Câu trả lời tốt
  gọi tên được đại lượng thay thế — chuỗi `scrollHeight` theo bước cuộn — và nói thêm rằng
  một chỉ số bằng 0 hoàn hảo trên một trang có 278.152px trôi là dấu hiệu chỉ số đó không
  bao phủ, chứ không phải dấu hiệu trang tốt.
- **"Nếu `contain-intrinsic-size: 900px` sai tổng chỉ 0,35 % thì vì sao chưa đủ?"** Chỗ hay
  gãy: nhầm sai số **tổng** với sai số **từng cái**. Dựng bảng hai cột là ra ngay: tổng lệch
  1.304px, tích luỹ lệch 155.176px, tỉ số 119 lần. Ứng viên khá sẽ tự hỏi con số nào mới
  đúng là thứ người dùng cảm thấy, và trả lời được: từng khối một, vì mỗi lần cuộn qua một
  khối là một lần mẫu số thanh cuộn đổi.
- **"`window.find()` trả `true` nhưng người dùng vẫn báo không tìm được — giải thích thế
  nào?"** Chỗ hay gãy: dừng ở "trình duyệt mới nên giờ nó tìm được rồi" và coi phiếu hỗ trợ
  là mô tả sai. Bằng chứng nằm ở `scrollY`: tìm thấy ở 138.798 trong khi vị trí thật là
  351.262. Người dùng thấy đúng mục, cuộn một chút thì phần trên nở ra và mục trôi đi — họ
  mô tả đúng cái họ thấy, chỉ dùng sai từ. Câu trả lời tốt phân biệt "không tìm thấy" với
  "tìm thấy rồi trôi mất", và chỉ ra rằng hai cái này cần hai cách sửa khác nhau.
- **"Vì sao thêm `contain-intrinsic-size` lại làm layout lúc tải nhanh thêm 15 lần, khi nó
  chỉ là một con số giữ chỗ?"** Chỗ hay gãy: nghĩ nó thuần tuý là chuyện dịch bố cục. Đếm
  khối được dựng là thấy: 90 so với 4. Giữ chỗ hụt làm 285.902px tài liệu nén còn 7.750px,
  nên hàng chục khối rơi vào vùng đệm quanh khung nhìn và bị dựng thật.

### Nối với

- `CDH-05-03` — cùng chuyện dịch bố cục, khác chỗ đo được: ở đó `LayoutShift` bắt được nên
  CLS là dụng cụ đúng; ở đây nó bằng 0 và dụng cụ đúng là `scrollHeight`. Hai câu đọc liền
  nhau cho thấy ranh giới của chỉ số.
- `CDH-05-01` — các bước của một khung hình. `content-visibility` cắt bớt bước layout và
  paint cho phần ngoài màn hình, và cột `LayoutCount` (1 so với 3) là dấu vết của chuyện đó
  trong một khung hình.
- `CDH-04-04` — cùng hình dạng chế độ hỏng: một thuộc tính một dòng đổi thời điểm trình
  duyệt làm việc, số đo cải thiện thật, và cái hỏng nằm ở một đại lượng khác mà bảng theo
  dõi không có cột.
- Câu 84 trong giáo án — vì sao ảo hoá không phải lúc nào cũng là câu trả lời; đây đúng là
  chỗ `content-visibility` và `react-window` đánh đổi khác nhau.
- Câu 53 trong giáo án — đọc hình học ép dựng lại bố cục; ở đây phép đọc `getBoundingClientRect()`
  trên con của khối bị bỏ qua trả số sai chứ không ném lỗi.
- Câu 85 trong giáo án — CLS là gì; bài này là trường hợp biên nơi định nghĩa của nó không
  phủ tới triệu chứng.


---

## CDH-05-09: Bật "chế độ gọn" đổi đúng một lớp trên một thẻ, Recalculate Style ghi 36,8ms và "Elements Affected" 76.001 trong khi chỉ 400 ô đổi hình thức

### Tình huống

Bảng quản trị đơn hàng, 2.000 dòng × 12 ô, không ảo hoá, DOM **76.005** phần tử. Nút "Chế độ
gọn" chỉ làm một việc:

```js
document.getElementById('app').classList.toggle('dense');
```

Kết quả nhìn thấy: **400** ô mang lớp `.cell-dirty` đổi màu chữ sang đỏ, không ô nào đổi kích
thước. Performance panel một lần bấm:

| Mục | Số đo |
| --- | --- |
| Recalculate Style | **36,8ms** |
| Elements Affected | **76.001** |
| Layout | 0ms |
| Paint | 0,8ms |

CSS liên quan, gom từ hai file:

```css
/* bang.css */
.dense .cell-dirty { color: crimson; }

/* ds-preflight.css — reset của design system, bị bọc dưới .dense
   hồi nhúng vào app cũ để "không rò rỉ ra ngoài widget" */
.dense *,
.dense *::before,
.dense *::after { border-color: #e5e7eb; }
```

Người trực đã rút `.dense .grid .row .cell-dirty` xuống `.dense .cell-dirty`: trước sau đều
36,8ms. Đo bằng `Performance.getMetrics` thì `RecalcStyleCount` trả về **1** ở cả hai bản, nên
báo cáo ghi "không tái hiện được".

### Câu hỏi

Chỉ 400 phần tử đổi hình thức mà 76.001 phần tử phải tính lại style. Con số 76.001 từ đâu ra, vì
sao rút gọn bộ chọn không bớt được mili giây nào, và vì sao `RecalcStyleCount` trả về 1 cho cả
hai trường hợp?

### Thực sự đang xảy ra gì

Chrome không tính lại style cho "những phần tử đổi hình thức". Nó tính lại cho những phần tử bị
**đánh dấu là cần kiểm lại**, và tập đó được suy ra lúc lớp đổi, trước khi biết kết quả ra gì.

Từ stylesheet, Blink dựng sẵn một bảng tra: với mọi quy tắc nhắc tới `.dense`, nó ghi **đặc
trưng của hợp tố tận cùng bên phải**. Với `.dense .cell-dirty` đặc trưng là `.cell-dirty`, nên
Chrome đi qua cây con của `#app` và chỉ đánh dấu phần tử mang lớp đó — đúng 400. Hợp tố tận cùng
của `.dense *` thì là bộ chọn phổ dụng: không có đặc trưng nào để lọc, nên Blink gắn cờ "cả cây
con không hợp lệ" và tập bị đánh dấu nhảy lên 76.001. Quy tắc gây hại **không phải quy tắc bạn
đang nhìn** — nó ở file khác, chạm một thuộc tính không ai thấy, chỉ trùng tên lớp.

Ba biến thể cùng trang, cùng lớp bật ở cùng chỗ, cùng 400 ô đổi màu, khác đúng một quy tắc:

| Biến thể | Quy tắc thêm vào | Elements Affected | Recalc Style (trung vị 5 lượt) | Dải |
| --- | --- | --- | --- | --- |
| p1 | không có | 400 | **1,37ms** | 1,29–2,32 |
| p4 | `.p4 div, .p4 div::before { border-color }` | 28.400 | **15,22ms** | 14,52–17,60 |
| p2 | `.p2 *, .p2 *::before, .p2 *::after { border-color }` | 76.001 | **36,75ms** | 36,57–40,26 |

Layout 0ms, Paint 0,8ms, 400 ô đổi màu ở cả ba (đếm bằng `getComputedStyle`). Phạm vi gấp 190
lần, thời gian gấp 26,8 lần. Tách 36,75ms ra chỉ cần hai hằng số:

| Hằng số | Lấy từ đâu | Giá trị |
| --- | --- | --- |
| A — phần tử có computed style đổi thật | p1: 1,37ms ÷ 400 | 3,4 µs |
| B — phần tử tính lại rồi ra kết quả như cũ | p2: (36,75 − 1,37) ÷ 75.601 | 0,468 µs |

| Phần | Phép tính | ms |
| --- | --- | --- |
| 400 ô đổi màu | 400 × 3,4 µs | 1,37 |
| 75.601 phần tử còn lại | 75.601 × 0,468 µs | 35,38 |
| **Tổng dự đoán** | | **36,75** |

Kiểm chéo bằng p4, không dùng số liệu của chính p4: 1,37 + 28.000 × 0,468 µs = **14,47ms**, đo
được **15,22ms**, lệch 5% (28.000 phần tử ấy là `div`, nằm trong ba bucket lớp nên xét nhiều quy
tắc hơn span). Chi phí là **số phần tử bị đánh dấu × chi phí mỗi phần tử**; bộ chọn chỉ chạm được
thừa số thứ hai.

### Cách chứng minh

**1. Đọc "Elements Affected", đừng đọc mỗi thời gian.** Dòng ấy nằm trong Summary của mục
Recalculate Style, và là trường `elementCount` của trace event `UpdateLayoutTree`:

```js
await c.goi('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline', 'blink'] } });
// ... bấm nút ...
await c.goi('Tracing.end');
// nhặt ev.name === 'UpdateLayoutTree' && ev.ph === 'X' -> ev.args.elementCount
```

So với số phần tử bạn *muốn* đổi: lệch một bậc độ lớn là đủ chẩn đoán.

**2. Đừng dùng `RecalcStyleCount`.** Nó đếm số **lượt** tính lại style, không đếm phần tử: tăng
đúng 1 ở mọi biến thể đã đo. Dùng được trong cùng API là `RecalcStyleDuration` (giây, cộng dồn) —
hiệu hai lần đọc quanh thao tác cho đúng phần style, tách khỏi layout và paint.

**3. Phép đo phân định: giữ nguyên kết quả nhìn thấy, chỉ đổi phạm vi.** Hai stylesheet khác
nhau đúng một quy tắc, cùng DOM, cùng lớp bật, `getComputedStyle` xác nhận cả hai làm đúng 400 ô
đổi màu. Thiếu bước này thì "ở gốc nhiều thứ đổi hơn" vẫn là giải thích cạnh tranh.

**4. Bác bỏ giả thuyết "bộ chọn phức tạp".** Chín hình dạng cùng khớp đúng 100 ô, trang 19.005
phần tử, 7 lượt mỗi biến thể:

| Bộ chọn | Trung vị | Dải | Elements Affected |
| --- | --- | --- | --- |
| `.m1 .target` | 0,31ms | 0,29–0,35 | 100 |
| `.m2 .sec .item .target` | 0,29ms | 0,29–0,33 | 100 |
| `.m4 :not(.khong-co) .target` | 0,33ms | 0,30–0,40 | 100 |
| `.m5 [data-khong-co] .target` + `.m5 .target` | 0,31ms | 0,28–0,48 | 100 |
| `.m6 .target:nth-child(2)` | 0,32ms | 0,29–0,37 | 100 |
| `.m7 .sec:has(.target) .target` | 0,40ms | 0,38–0,96 | 100 |
| `.m9 .target` + `.m9 .sec .lab ~ .val { orphans: 2 }` | 2,97ms | 2,82–3,49 | 6.000 |
| `.m8 .target` + `.m8 div { orphans: 2 }` | 2,74ms | 2,65–3,39 | 7.100 |
| `.m3 .target` + `.m3 * { z-index: auto }` | 5,94ms | 5,89–6,12 | 19.001 |

Sáu hàng đầu nằm trong 0,29–0,40ms: hậu duệ bốn tầng **không** chậm hơn một tầng. Thứ chung của
ba hàng cuối là **hợp tố tận cùng rộng**, và con số truy ngược được: 500 × 12 = 6.000 span `.val`;
500 `.sec` + 500 `.hd` + 6.000 `.item` = 7.000 div, cộng 100 ô đích thành 7.100.

**5. Kiểm số quy tắc.** 500 quy tắc rác, 7 lượt:

| Stylesheet | `.m1 .target` (100 phần tử) | `.m3` (19.001 phần tử) |
| --- | --- | --- |
| 17 quy tắc | 0,31ms | 5,82ms |
| +500 quy tắc kết thúc bằng `.val` | 0,36ms (+16%) | 8,02ms (+38%) |
| +500 quy tắc không phần tử nào chạm tới | 0,33ms (trong nhiễu) | 7,0ms (trong nhiễu, 3 lượt) |

Blink chia quy tắc theo hợp tố tận cùng nên quy tắc khác bucket không bao giờ được xét. Cùng
bucket thì đắt thêm 16–38% — thật, nhưng so với 19 lần.

### Cách sửa

**Gỡ reset ra khỏi lớp chủ đề.** Quy tắc `*` không được mang tiền tố là lớp bị bật tắt lúc chạy:

```css
/* trước: mỗi lần bật .dense là 76.001 phần tử bị đánh dấu */
.dense *, .dense *::before, .dense *::after { border-color: #e5e7eb; }

/* sau: vẫn áp cho mọi phần tử, nhưng áp một lần lúc dựng trang */
*, *::before, *::after { border-color: #e5e7eb; }
```

Đo: 36,75ms → 1,37ms, Elements Affected 76.001 → 400. Trạng thái bật nhìn y hệt; trạng thái tắt
thì reset bây giờ cũng áp, nên phải xem lại — ở đây `border-color` trên phần tử không viền nên
không đổi gì. Buộc phải giới hạn phạm vi thì dùng `@scope` hoặc Shadow DOM: ranh giới ở đó tĩnh,
không phải lớp bật tắt mỗi lần bấm nút.

**Bật `content-visibility: auto` cho hàng.** Phần tử bị bỏ qua thì không bị tính lại:

```css
.sec { content-visibility: auto; contain-intrinsic-size: auto 220px; }
```

| Trang | Elements Affected | Recalc Style |
| --- | --- | --- |
| không `content-visibility` | 76.001 | 38,48ms |
| `.sec { content-visibility: auto }` | 2.408 | **2,04ms** |

Phép này cứu được cả trường hợp chưa tìm ra quy tắc thủ phạm: nó hạ thừa số thứ nhất bất kể
nguyên nhân gốc.

**Kiểm được bằng máy.** `elementCount` đọc qua CDP nên gắn được vào CI: khẳng định
`elementCount < 5 × số phần tử định đổi`, ngưỡng theo tỉ lệ nên không phụ thuộc máy test.

### Vì sao cách sửa hiển nhiên lại sai

**Rút gọn bộ chọn.** Bản vá thử đầu tiên gần như mọi lần, và nó sửa nhầm thừa số. Cả
`.dense .grid .row .cell-dirty` lẫn `.dense .cell-dirty` đều có hợp tố tận cùng là `.cell-dirty`
nên invalidation set y hệt — bảng bước 4 đo thẳng chuyện này. `.dense *` vẫn nguyên vẹn ở file
khác và vẫn kéo 76.001 phần tử.

**Đổi lớp thành biến CSS ở gốc.** Trông như một chiến thắng, cho tới lúc đọc cột thứ hai:

```css
.cell-dirty { color: var(--ds-accent, #111); }
.dense      { --ds-accent: crimson; }
```

| Cách bật | Elements Affected | Recalc Style |
| --- | --- | --- |
| bật lớp, có quy tắc `.dense *` | 76.001 | 38,48ms |
| đổi biến CSS ở gốc | **401** | **22,05ms** |

Elements Affected giảm 190 lần, thời gian giảm 1,7 lần. Giá trị của một custom property kế thừa
xuống toàn bộ cây con nên Chrome vẫn đi qua 76.000 phần tử để cập nhật bản đồ biến; chỉ 401 trong
số đó cần chạy lại bộ khớp bộ chọn, nên bộ đếm không tăng. **Bộ đếm đếm số lần phân giải style
đầy đủ, không đếm số phần tử bị chạm.**

**Tin "Elements Affected nhỏ nghĩa là rẻ".** Bốn thao tác đặt lớp ở gốc:

| Thao tác ở gốc | DOM | Elements Affected | Recalc Style |
| --- | --- | --- | --- |
| `{ color: crimson }` | 19.005 | **1** | 3,40ms |
| `{ background-color }` | 19.005 | **1** | 0,09ms |
| `{ letter-spacing }` | 19.005 | 19.001 | 9,06ms |
| `{ color: crimson }` | 76.005 | **1** | 18,37ms |

Hai hàng đầu cùng cây, cùng con số 1, chênh nhau 38 lần: `color` kế thừa nên mọi hậu duệ phải
nhận giá trị mới. `letter-spacing` cũng kế thừa nhưng báo 19.001 vì đi đường phân giải đầy đủ chứ
không đi đường tuyên truyền nhanh. Quy tắc đọc bảng: **`elementCount` lớn thì chắc chắn có vấn
đề; `elementCount` nhỏ không chứng minh được gì.**

**Nghi `:has()` trước khi đo.** `.m7 .sec:has(.target) .target` cho 0,40ms so với 0,31ms, cùng
100 phần tử. Chỗ `:has()` đổi bức tranh là hướng lan: thêm `.item:has(.hot)` rồi bật `.hot` lên
100 span làm `elementCount` nhảy lên **200** vì 100 thẻ cha bị kéo vào — phạm vi lan **lên trên**.

### Đánh đổi

- Bỏ tiền tố `.dense` khỏi reset làm reset áp cho cả trang chứ không riêng widget. Widget nhúng
  vào DOM người khác thì phải trả bằng `@scope` (đòi trình duyệt mới) hoặc Shadow DOM (chặn cả
  style toàn cục lẫn bộ chọn ngoài vào).
- `content-visibility: auto` hạ 38,48ms xuống 2,04ms, nhưng `contain-intrinsic-size` đoán sai
  thì thanh cuộn nhảy. Ảo hoá cắt sâu hơn nữa, đổi lại in trang và Ctrl+F đều hỏng.
- Kiểm `elementCount` trong CI chỉ đúng với thao tác đi đường phân giải đầy đủ; đường kế thừa
  nhanh cho bộ đếm nhỏ giả tạo, nên phải kèm ngưỡng `RecalcStyleDuration`.

### Câu đào sâu

- **"Layout 0ms — vì sao đổi `color` không gây layout còn `font-size` thì gây?"** Chỗ hay gãy:
  trả lời "vì `color` là thuộc tính compositor". Không phải — `color` vẫn phải paint lại, Paint
  0,8ms nằm ngay trong bảng đầu; nó không gây layout vì không thuộc tính hình học nào đổi. Chạy
  trên compositor mà không cần paint chỉ có `transform` và `opacity`. Người nhầm chỗ này thường
  đem `will-change` ra sửa một vấn đề nằm ở style recalc.
- **"Đồng nghiệp bảo bộ chọn hậu duệ chậm vì trình duyệt khớp từ trái sang phải. Đúng không?"**
  Chỗ hay gãy: gật đầu, vì câu này có trong rất nhiều tài liệu. Chrome khớp **từ phải sang trái**.
  Nhưng đầy đủ hơn một chữ "sai": ngay cả khớp phải-sang-trái cũng không phải chỗ tốn, vì phần lớn
  phần tử không bao giờ được đem ra khớp — chúng bị loại từ vòng phân loại theo bucket.
- **"Tìm quy tắc thủ phạm trong stylesheet 8.000 dòng bằng cách nào?"** Chỗ hay gãy: đi đọc từng
  file. Nhanh hơn: `elementCount` thường truy ngược sang một loại phần tử — 7.100 khớp số div,
  6.000 khớp số `.val`. Đếm `querySelectorAll('div').length` rồi so; khớp thì chỉ còn `grep` quy
  tắc có tiền tố lớp ấy và hợp tố tận cùng là `div`.

### Nối với

- `CDH-05-01` — Recalculate Style là bước đầu của một khung hình; ở đây nó ăn 36,8ms một mình
  trong ngân sách 16,7ms, nên khung hình rớt trước cả khi layout bắt đầu.
- `CDH-01-07` — cùng hình dạng sai ở tầng trên: một thay đổi ở gốc kéo 800 mục render lại. React
  có `memo` để chặn, CSS không có thứ tương đương.
- Câu 49 trong giáo án (cascade, specificity, inheritance) — giải thích vì sao `color` ở gốc tốn
  3,40ms còn `background-color` ở gốc tốn 0,09ms.
- Câu 84 trong giáo án (bảng 100k dòng ảo hoá vẫn lag) — cùng câu hỏi, trả lời từ phía style.


---

