# Repro js-12: closure sống lâu giữ mảng lớn qua Context dùng chung với closure anh em

## Mục đích

Kiểm bằng code chạy thật các khẳng định hành vi của câu js-12 trên V8 (Node). Hàm khởi tạo "widget" tạo một đối tượng `MangLon` (một `Float64Array` 1 000 000 phần tử, khoảng 8 MB), dùng nó qua một closure ngắn hạn `tinhTong`, rồi đăng ký một callback sống lâu `onTick` vào một `Set` ("bus"). `onTick` không đọc mảng lớn.

Cách đo: giữ một `WeakRef` trỏ tới `MangLon`, chờ qua một macrotask (WeakRef giữ chắc đối tượng tới hết job hiện tại), gọi `gc()` toàn phần (bật bằng `v8.setFlagsFromString('--expose-gc')`), rồi xem `deref()` còn trả về đối tượng không. Phần A3 chụp heap snapshot bằng `v8.writeHeapSnapshot()` vào thư mục tạm, đọc JSON và lần ngược retainer của `MangLon`.

- **A0.** Mảng chỉ dùng trực tiếp trong thân hàm, không closure nào đọc: được thu gom dù `onTick` còn đăng ký.
- **A1.** Closure anh em `tinhTong` đọc mảng (đã chạy xong, không ai giữ), `onTick` sống lâu: mảng còn sống.
- **A2.** 20 widget kiểu A1: còn 20/20 mảng; xóa hết callback khỏi bus thì còn 0/20.
- **A3.** Heap snapshot: `MangLon` bị giữ bởi `system / Context` qua cạnh tên `duLieu`; Context đó bị giữ bởi `closure` tên `onTick` qua cạnh `context`; `tinhTong` không xuất hiện.
- **B1–B3 (cách sửa).** Gán `duLieu = null` sau khi dùng; tạo `onTick` trong một hàm không chứa mảng (tách phạm vi); hoặc hủy đăng ký `onTick`. Cả ba: mảng được thu gom.
- **C1–C2 (bẫy).** Đổi callback thành function khai báo rồi `.bind(null, 1)`, hoặc tạo `onTick` trong một hàm lồng bên trong cùng hàm: mảng vẫn còn sống.

`run.mjs` tự kiểm tra. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-12 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Chỉ dùng module có sẵn của Node (`node:v8`, `node:vm`, `node:fs`, `node:os`, `node:path`, `node:timers/promises`), không cần mạng, không phụ thuộc thời gian máy. Chạy dưới một giây. File heap snapshot tạm được xóa ngay sau khi đọc.

## Kết quả kỳ vọng

- `A0` = `false`, `A1` = `true`.
- `A2`: `20/20` khi còn callback, `0/20` sau khi xóa callback.
- `A3`: retainer của `MangLon` là `system / Context --duLieu-->`, retainer của Context đó là `closure:onTick --context-->`.
- `B1`, `B2`, `B3` = `false`.
- `C1`, `C2` = `true`.
- Dòng cuối là `✓ Repro js-12 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1 (V8 12.4.254.21-node.24), Windows 11:

```text
Node v22.15.1, V8 12.4.254.21-node.24
--- A. Closure sống lâu và closure anh em ---
[A0] không closure nào đọc duLieu, onTick vẫn đăng ký: mảng lớn còn sống sau gc = false
[A1] tinhTong (đã xong) đọc duLieu, onTick (sống lâu) không đọc: mảng lớn còn sống sau gc = true
[A2] tạo 20 widget kiểu A1 và giữ 20 onTick: số mảng lớn còn sống = 20/20
[A2] sau khi xóa hết callback khỏi bus: số mảng lớn còn sống = 0/20
--- A3. Heap snapshot: chuỗi retainer của MangLon ---
[A3] retainer của MangLon: system / Context --duLieu-->
[A3] retainer của Context đó: closure:onTick --context-->
--- B. Cách sửa ---
[B1] gán duLieu = null sau khi dùng: mảng lớn còn sống sau gc = false
[B2] tạo onTick trong hàm không chứa duLieu: mảng lớn còn sống sau gc = false
[B3] giữ code A1 nhưng hủy đăng ký onTick: mảng lớn còn sống sau gc = false
--- C. Bẫy: đổi hình thức callback nhưng vẫn tạo trong cùng phạm vi ---
[C1] function khai báo + .bind trong cùng hàm: mảng lớn còn sống sau gc = true
[C2] onTick tạo trong hàm lồng bên trong cùng hàm: mảng lớn còn sống sau gc = true
✓ Repro js-12 đạt kỳ vọng: closure sống lâu giữ mảng lớn qua Context chung khi một closure anh em đọc mảng đó; gán null, tách phạm vi hoặc hủy đăng ký thì mảng được thu gom; .bind hay hàm lồng trong cùng phạm vi không cứu được
```

Chạy 5 lần liên tiếp cho cùng kết quả. Khi sửa tạm kỳ vọng của A1 thành `false`, repro in `✗ A1: closure anh em đọc duLieu thì onTick sống lâu phải giữ mảng qua Context chung` và thoát 1.

Ghi chú: đây là hành vi cấp phát Context của V8 (Chrome, Edge, Node). Repro chỉ chạy trên Node 22.15.1; định dạng JSON của heap snapshot không được tài liệu hóa và có thể đổi giữa các bản V8, nên nếu phần A3 lỗi trên bản Node khác thì kiểm lại tên trường trước khi kết luận hành vi đã đổi. Engine khác (SpiderMonkey, JavaScriptCore) chưa được kiểm.
