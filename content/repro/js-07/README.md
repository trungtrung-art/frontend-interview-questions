# Repro js-07: polyfill tự viết trên Array.prototype va chạm với method chuẩn cùng tên

## Mục đích

Kiểm bằng code chạy thật các khẳng định của câu js-07. Mỗi "trình duyệt" là một realm riêng tạo bằng `node:vm` (mỗi context có bộ built-in riêng). Realm "cũ" xóa `Array.prototype.toSorted` và `Array.prototype.findLast` để giả lập engine trước ES2023; realm "mới" giữ nguyên method chuẩn. Cùng một file polyfill cũ và cùng code màn hình chạy trên cả hai realm.

- **A.** Polyfill `toSorted` có guard `if (!Array.prototype.toSorted)` nhưng tự viết theo kiểu sắp xếp tại chỗ: realm cũ render đúng thứ tự, realm mới (native không sửa mảng gốc) render sai thứ tự. Polyfill `findLast` gán đè vô điều kiện, lớp `RowList` chép method của `Array.prototype` bằng `for...in`: realm cũ chạy được, realm mới ném `TypeError`.
- **B.** Vì sao: gán tạo thuộc tính mới thì enumerable; gán đè lên thuộc tính native non-enumerable thì vẫn non-enumerable. `Object.keys(Array.prototype)` và `for...in` trên một mảng cho thấy khác biệt đó.
- **C.** Nhận diện: `Function.prototype.toString` có `[native code]` hay không; kiểm kê lúc chạy so với một realm sạch chỉ thấy method bị đè (`findLast`), không thấy method có guard đã nhường cho native (`toSorted`); kiểm kê tĩnh mã nguồn (tên gán vào `Array.prototype` giao với tên đã có trong chuẩn) bắt được cả hai.
- **D.** Bẫy: bỏ guard để bản tự viết luôn đè lên native. Một thư viện viết theo chuẩn gọi `toSorted` thì mảng gốc của người gọi bị sắp xếp lại.
- **E.** Cách sửa: hàm tiện ích thuần cho hành vi riêng (`timCuoi` trả `null`), gọi thẳng `sort` khi cần sắp xếp tại chỗ, polyfill `toSorted` đúng ngữ nghĩa chuẩn, có guard và cài bằng `Object.defineProperty` với `enumerable: false`. Hai realm cho cùng kết quả, `Object.keys(Array.prototype)` rỗng ở cả hai. Chạy lại kiểm kê so với realm sạch sau khi sửa: realm mới rỗng hoàn toàn; realm cũ còn `toSorted` ở nhóm "đè lên native", vì polyfill đúng chuẩn không phải `[native code]`. Trừ danh sách trắng các polyfill đúng chuẩn (`toSorted`) thì kiểm kê rỗng ở cả hai realm. Polyfill dùng `Array.from(this)` chứ không dùng `slice`, vì `slice` đi qua `Symbol.species` còn `toSorted` chuẩn luôn tạo Array thường.
- **F.** Phương án `class RowList extends Array`: không phải chép method, không đụng `Array.prototype`; `toSorted` trên subclass trả Array thường (không có method của `RowList`), còn `filter` trả `RowList`. Realm mới (native) và realm cũ (polyfill đúng chuẩn ở E) cho cùng kết quả.

`run.mjs` tự kiểm tra. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-07 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 20 trở lên (có sẵn `toSorted`, `findLast`). Chỉ dùng module có sẵn `node:vm`, không cần mạng, không phụ thuộc thời gian.

## Kết quả kỳ vọng

- `A1`: realm cũ `1,2,3`, realm mới `3,1,2`. `A2`: realm cũ tìm được `d=5`, realm mới `TypeError`.
- `B1`: realm cũ `[toSorted,findLast]`, realm mới `[]`. `B2`: `true` ở realm cũ, `false` ở realm mới. `B3`: realm cũ `0,1,toSorted,findLast`, realm mới `0,1`.
- `C1`: ở realm mới `toSorted` là native, `findLast` không. `C2`: chỉ thấy `findLast`. `C3`: thấy `toSorted,findLast`.
- `D1`: với native, mảng gốc giữ `5,9,1,7`; với bản tự viết đè lên, mảng gốc thành `9,7,5,1`. `D2`: `false`.
- `E1`: hai realm cho cùng kết quả, `keysProto` rỗng.
- `E2`: realm cũ `deNative` = `["toSorted"]`, realm mới `deNative` = `[]`, `themMoi` rỗng ở cả hai; `conLai` (sau khi trừ danh sách trắng) rỗng ở cả hai.
- `F1`: `toSortedLaRowList` = `false`, `toSortedCoTimCuoi` = `"undefined"`, `filterLaRowList` = `true`, mảng gốc giữ `3,1,2`; realm cũ và realm mới cho cùng kết quả.
- Dòng cuối là `✓ Repro js-07 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11:

```text
--- A. Cùng polyfill cũ, cùng code màn hình, chạy trên realm cũ và realm mới ---
[A1] màn hình A (thứ tự render): realm cũ = 1,2,3, realm mới = 3,1,2
[A2] màn hình B: realm cũ = "tìm được d=5", realm mới = "TypeError: (intermediate value).findLast is not a function"
--- B. Thuộc tính enumerable của Array.prototype ---
[B1] Object.keys(Array.prototype): realm cũ = [toSorted,findLast], realm mới = []
[B2] findLast sau khi gán đè: enumerable ở realm cũ = true, ở realm mới = false
[B3] for...in trên [10, 20]: realm cũ = 0,1,toSorted,findLast, realm mới = 0,1
--- C. Nhận diện bản native hay bản tự viết ---
[C1] realm mới: toSorted là native = true, findLast là native = false
[C2] kiểm kê lúc chạy ở realm mới so với realm sạch: thêm mới = [], đè lên native = [findLast]
[C3] kiểm kê tĩnh mã nguồn: tên gán vào Array.prototype trùng tên chuẩn = [toSorted,findLast]
--- D. Bẫy: ép bản tự viết đè lên native ở mọi trình duyệt ---
[D1] thư viện gọi toSorted theo chuẩn: native → mảng gốc = 5,9,1,7; bản tự viết đè lên → mảng gốc = 9,7,5,1
[D2] toSorted sau khi gán đè ở realm mới: enumerable = false
--- E. Sau khi sửa: hàm tiện ích thuần, polyfill đúng chuẩn và non-enumerable ---
[E1] realm cũ = {"manHinhA":"1,2,3","toSorted":"1,2,3","manHinhB":"tìm được d=5","khongThay":"null","keysProto":[]}
[E1] realm mới = {"manHinhA":"1,2,3","toSorted":"1,2,3","manHinhB":"tìm được d=5","khongThay":"null","keysProto":[]}
[E2] kiểm kê sau khi sửa: realm cũ = {"themMoi":[],"deNative":["toSorted"],"conLai":[]}, realm mới = {"themMoi":[],"deNative":[],"conLai":[]}, danh sách trắng = [toSorted]
--- F. Phương án class RowList extends Array: toSorted trả Array thường, filter trả RowList ---
[F1] realm mới (native) = {"toSortedLaRowList":false,"toSortedLaMang":true,"toSortedCoTimCuoi":"undefined","filterLaRowList":true,"filterCoTimCuoi":"function","goc":"3,1,2","daSap":"1,2,3","keysProto":[]}
[F1] realm cũ (polyfill đúng chuẩn) = {"toSortedLaRowList":false,"toSortedLaMang":true,"toSortedCoTimCuoi":"undefined","filterLaRowList":true,"filterCoTimCuoi":"function","goc":"3,1,2","daSap":"1,2,3","keysProto":[]}
✓ Repro js-07 đạt kỳ vọng: cùng polyfill cũ cho kết quả khác nhau giữa realm cũ và realm mới (toSorted có guard nhường cho native khác ngữ nghĩa; findLast gán đè vẫn non-enumerable nên for...in không chép được); bỏ guard thì làm hỏng code viết theo chuẩn; hàm tiện ích thuần cộng polyfill đúng chuẩn cho cùng kết quả ở cả hai realm; class extends Array: toSorted trả Array thường, filter trả RowList
```

Khi sửa tạm polyfill đúng chuẩn thành `enumerable: true` và cho `toSorted` tự viết sắp xếp trên bản sao, repro in `✗ A1: realm cũ phải sắp xếp tại chỗ thành 1,2,3`, `✗ E1: sau khi sửa, hai realm phải cho cùng kết quả`, `✗ E1: Object.keys(Array.prototype) phải rỗng ở cả hai realm` và thoát 1. Khi sửa tạm danh sách trắng thành mảng rỗng, repro in `✗ E2: trừ danh sách trắng thì kiểm kê rỗng ở cả hai realm` và thoát 1. Khi sửa tạm polyfill ở E về `Array.prototype.slice.call(this).sort(cmp)`, repro in `✗ F1: polyfill đúng chuẩn phải cho cùng kết quả với native trên subclass` và thoát 1.

Ghi chú: realm của `node:vm` giả lập "trình duyệt cũ" bằng cách xóa method chuẩn, không phải chạy trên trình duyệt thật. Cơ chế (tra cứu theo chuỗi prototype, thuộc tính enumerable khi gán) là của ngôn ngữ nên giống nhau trên mọi engine; trong ứng dụng thật, kiểm lại bằng bộ test chạy trên trình duyệt cũ nhất và mới nhất trong danh sách hỗ trợ.
