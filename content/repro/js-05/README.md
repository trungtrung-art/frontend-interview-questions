# Repro js-05: method truyền vào addEventListener mất this, và cái giá của từng cách sửa

## Mục đích

Kiểm bằng code chạy thật (Node, `EventTarget` có sẵn của Node, DOM của `jsdom`) các khẳng định của câu js-05:

- **A.** Truyền thẳng `cell.onClick` vào `addEventListener` thì `this` trong method là `EventTarget` (tức `currentTarget`), không phải instance. Gọi method đã tách khỏi object thì `this` là `undefined` vì thân class luôn ở strict mode.
- **B.** Method trên prototype được mọi instance dùng chung một hàm. Arrow function dạng class field và `bind` trong constructor tạo một hàm riêng cho mỗi instance. Đo phần heap tăng thêm trên mỗi instance với 50 000 instance mỗi loại, sau khi gọi `gc()` (bật bằng `v8.setFlagsFromString('--expose-gc')`), bằng `process.memoryUsage().heapUsed`.
- **C.** Khi lớp cha dùng arrow field: lớp con gọi `super.onClick()` bị `TypeError`; lớp con override bằng method thường thì method đó bị field của lớp cha trên instance che mất; spy đặt bằng cách thay hàm trên prototype (cách `vi.spyOn(Class.prototype, 'method')` làm) không bắt được lời gọi.
- **D.** Gỡ listener bằng một lần `bind` mới không gỡ được; gỡ bằng đúng tham chiếu đã giữ thì gỡ được; đăng ký với `{ signal }` rồi `abort()` cũng gỡ được mà không cần giữ tham chiếu hàm.
- **E.** Truyền chính instance làm listener (object có `handleEvent`): `this` trong `handleEvent` là instance, và hai instance dùng chung một `handleEvent` trên prototype.
- **F.** Lưới 100 × 50 ô trong `jsdom`, một listener duy nhất ở phần tử lưới: bấm vào `span` bên trong ô 42:7 thì `event.target` là `SPAN`, `this` là phần tử lưới, và `closest('[data-cell]')` cộng `WeakMap` tìm đúng instance của ô. Bấm vào khoảng trống của lưới thì bỏ qua an toàn.
- **G.** Shadow DOM trong `jsdom`: lưới nằm trong shadow root (mode `open`) của một host, listener ủy quyền đặt ở `document`. Bấm vào `span` trong ô thì `event.target` là host (bị retarget), `target.closest('[data-cell]')` ra `null`, còn `event.composedPath()` vẫn chứa ô. Với shadow root mode `closed`, `composedPath()` nhìn từ ngoài không chứa ô. Sự kiện tự phát có `bubbles: true` nhưng thiếu `composed: true` thì không ra khỏi shadow root.
- **H.** Một span "thư viện tooltip" trong ô gọi `stopPropagation()` và `preventDefault()` trên click. Listener nổi bọt ở lưới không nhận được; listener đăng ký với `{ capture: true }` ở lưới vẫn nhận, chạy trước handler của con, nên lúc đó `event.defaultPrevented` còn là `false`.

`run.mjs` tự kiểm tra. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-05 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và gói `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `A1`: `this` là `EventTarget` (true), không phải instance. `A2`: `this` là `undefined`.
- `B1`: prototype dùng chung một hàm; arrow field và `bind` cho mỗi instance một hàm riêng; arrow field không có trên prototype.
- `B2`: phần heap trên mỗi instance của arrow field và của `bind` đều lớn hơn của prototype ít nhất 16 byte (biên rộng có chủ ý; con số cụ thể tùy phiên bản V8).
- `C1`: `TypeError`. `C2`: kết quả là `"base"`, không phải `"sub"`. `C3`: spy trên prototype bắt 1 lần gọi với method thường, 0 lần với arrow field.
- `D1`: listener vẫn chạy (`n = 1`). `D2`, `D3`: `n = 0`.
- `E1`: `this` là instance, `handleEvent` dùng chung.
- `F1`: instance 42:7 nhận đúng 1 click, `this` là lưới. `F2`: không tăng.
- `G1`: target là host, `closest` ra `null`, `composedPath()` tìm ra ô 3:4. `G2`: `false`. `G3`: 0 lần khi thiếu `composed`, 1 lần khi có.
- `H1`: listener nổi bọt 0 lần, listener capture 1 lần. `H2`: thứ tự `lưới-capture → con`, `defaultPrevented` lúc capture là `false`, sau đó là `true`.
- Dòng cuối là `✓ Repro js-05 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1 (V8 12.4), Windows 11, jsdom 31.0.1:

```text
--- A. this của method truyền làm listener ---
[A1] addEventListener('ping', cell.onClick): this là EventTarget = true, là instance = false
[A2] gọi method đã tách khỏi object: this = undefined
--- B. Hàm riêng mỗi instance hay một bản trên prototype ---
[B1] prototype: hai instance dùng chung một hàm = true
[B1] arrow field: mỗi instance một hàm riêng, nằm trên instance, không có trên prototype = true
[B1] bind trong constructor: mỗi instance một hàm riêng = true
[B2] heap tăng thêm trên mỗi instance (N = 50000): prototype ≈ 48 byte, arrow field ≈ 152 byte, bind ≈ 104 byte
--- C. Arrow field với lớp con và spy trên prototype ---
[C1] lớp con gọi super.onClick() khi lớp cha dùng arrow field: TypeError: (intermediate value).onClick is not a function
[C2] lớp con override bằng method thường, gọi instance.onClick() ra: "base"
[C3] spy trên prototype: method thường bắt được 1 lần gọi; arrow field có trên prototype = false, spy bắt được 0 lần
--- D. removeEventListener ---
[D1] gỡ bằng một lần bind mới: listener vẫn chạy, n = 1
[D2] gỡ bằng đúng tham chiếu đã giữ: n = 0
[D3] gỡ bằng AbortSignal, không cần giữ tham chiếu hàm: n = 0
--- E. handleEvent ---
[E1] truyền instance làm listener: this trong handleEvent là instance = true, hai instance dùng chung handleEvent = true
--- F. Một listener ủy quyền ở cấp lưới ---
[F1] 5000 ô, 1 listener ở lưới; bấm vào span bên trong ô 42:7: target là SPAN = true, this là lưới = true, instance 42:7 nhận 1 click
[F2] bấm vào khoảng trống của lưới (target là lưới): bỏ qua an toàn, tổng click ô 42:7 vẫn = 1
--- G. Ủy quyền khi có shadow DOM ---
[G1] lưới trong shadow root open, listener ở document: target là host = true, target.closest('[data-cell]') = null, tìm qua composedPath() ra ô 3:4
[G2] shadow root closed: composedPath() thấy ô bên trong = false
[G3] sự kiện tự phát bubbles: true nhưng thiếu composed: document nhận 0 lần; có composed: true: nhận 1 lần
--- H. Con gọi stopPropagation() ---
[H1] con gọi stopPropagation(): listener nổi bọt ở lưới nhận 0 lần; listener capture: true ở lưới nhận 1 lần
[H2] thứ tự chạy: lưới-capture → con; lúc listener capture chạy, defaultPrevented = false, sau khi xong = true
✓ Repro js-05 đạt kỳ vọng: this của listener do cách gọi quyết định; arrow field và bind tạo một hàm cho mỗi instance còn method trên prototype dùng chung một bản; arrow field không gọi được qua super, che method của lớp con và không bị spy trên prototype bắt; gỡ listener cần đúng tham chiếu hoặc AbortSignal; một listener ủy quyền tìm đúng instance qua closest; khi lưới nằm trong shadow root, target bị retarget về host và phải tìm ô qua composedPath()
```

Chạy thêm ba lần, dòng `B2` cho cùng số. Khi sửa tạm cho `ArrowCell` dùng method thường thay vì arrow field và bỏ dòng `removeEventListener('ping', giu)`, repro in `✗ B1: arrow field phải là hàm riêng trên từng instance`, `✗ B2: arrow field phải tốn nhiều hơn prototype rõ rệt (48 so với 48)`, `✗ D2: gỡ bằng đúng tham chiếu phải gỡ được listener` và thoát 1. Khi sửa tạm cho host thứ hai dùng `attachShadow({ mode: 'open' })` thay vì `closed`, repro in `✗ G2: với shadow root closed, composedPath() nhìn từ ngoài không được chứa node bên trong` và thoát 1. Khi sửa tạm listener capture ở lưới thành `{ capture: false }`, repro in `✗ H1: …` và hai dòng `✗ H2: …` rồi thoát 1.

Ghi chú: số byte đo trong Node, không phải trong trình duyệt, và chỉ tính object JavaScript (instance cộng hàm riêng), chưa tính bản ghi listener mà DOM giữ cho mỗi lần `addEventListener`. Trong ứng dụng thật, đo bằng heap snapshot của DevTools.
