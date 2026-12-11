# Repro js-06: class field của lớp con không gọi setter của lớp cha sau khi nâng target TypeScript

## Mục đích

Kiểm bằng code chạy thật các khẳng định của câu js-06:

- **A.** JavaScript thuần chạy trong Node (không qua TypeScript):
  - `A1`, `A2`: lớp cha có cặp `get value()` / `set value(v)` (setter kẹp giá âm về 0); lớp con khai báo field `value = -5`. Setter không chạy, instance có data property `value` riêng che accessor trên prototype, nên mọi lần gán sau đó cũng bỏ qua setter.
  - `A3`: cùng lớp cha, lớp con gán `this.value = -5` trong constructor thì setter chạy.
  - `A4`: lớp cha gán `this.resident` trong constructor, lớp con khai báo lại `resident;` không initializer thì giá trị bị ghi đè thành `undefined`.
  - `A5`: accessor do "thư viện" cài lên prototype lúc chạy bằng `Object.defineProperty` (kiểu reactive property), lớp con có field cùng tên thì `requestUpdate()` không bao giờ chạy.
- **B.** Cùng một đoạn TypeScript, biên dịch bằng `ts.transpileModule` (TypeScript có trong `package.json` của repo) với bốn cấu hình rồi chạy trong `vm`: `target` ES2017 và ES2022 khi không đặt `useDefineForClassFields`, ES2022 với `useDefineForClassFields: false`, ES2017 với `useDefineForClassFields: true`. In dòng JS sinh ra cho field và đo setter, giá trị, `resident: Dog`, `resident!: Dog` và `declare resident: Dog` (ba cách lớp con khai báo lại `resident` để thu hẹp kiểu).
- **C.** Kiểm kiểu bằng `ts.createProgram`: lớp con khai báo field ghi đè accessor thấy được trong kiểu thì có lỗi 2610; accessor được cài lúc chạy còn kiểu chỉ thấy một property thì không có lỗi nào.
- **D.** `tsc --showConfig` với `target` ES2017 và ES2022 cho thấy giá trị `useDefineForClassFields` mà TypeScript suy ra.
- **E.** Test chạy qua mọi lớp con, viết như sẽ đặt trong CI. Danh sách lớp con lấy từ một object giả lập `import * as models from './models/index.ts'` (barrel), lọc bằng `v.prototype instanceof Model`. Mỗi lớp con cần một fixture: hàm tạo instance (kể cả khi constructor cần tham số) và các giá trị lớp cha phải giữ. Lớp không có fixture thì trượt test. Hai kiểm tra: gán `value` phải gọi `requestUpdate` đúng 1 lần (bắt field hoặc accessor che setter), và giá trị lớp cha gán phải còn (bắt `resident` bị ghi đè thành `undefined`). `E3` cho thấy `Object.hasOwn(instance, 'resident')` là `true` ở cả bản hỏng lẫn bản đã sửa, nên không dùng được để bắt kiểu hỏng thứ hai.
- **F.** Lớp con dùng `accessor value = 0` khi `reactive()` chỉ cài accessor trên `Model.prototype`, biên dịch bằng TypeScript với `target` ES2022 và ES2017 rồi chạy: `PriceModel.prototype` có cặp get/set riêng che setter của `Model`, `requestUpdate` chạy 0 lần, và `Object.hasOwn(m, 'value')` là `false`.

`run.mjs` tự kiểm tra. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-06 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần `npm install` để có gói `typescript` của repo. Không cần mạng. Phần D ghi một `tsconfig.json` tạm vào thư mục tạm của hệ điều hành rồi xóa.

## Kết quả kỳ vọng

- `A1`: setter chạy 0 lần, `p.value = -5`, data property riêng = true. `A2`: vẫn 0 lần, `p.value = -9`.
- `A3`: setter chạy 1 lần, `q.value = 0`, không có `value` riêng.
- `A4`: `h.resident = undefined`. `A5`: `requestUpdate` chạy 0 lần.
- `B1`, `B3` (ngữ nghĩa gán): JS sinh ra là `this.value = -5;`, setter chạy 1 lần, `value = 0`, `DogHouse.resident` và `DogHouseBang.resident` giữ giá trị.
- `B2`, `B4` (ngữ nghĩa define): JS sinh ra là field gốc `value = -5;` (ES2022) hoặc `Object.defineProperty(this, "value", …)` (ES2017), setter chạy 0 lần, `value = -5`, `DogHouse.resident` và `DogHouseBang.resident` (`resident!: Dog`) đều là `undefined`.
- Ở cả bốn cấu hình, `DogHouseDeclare.resident` giữ giá trị vì `declare` không sinh code.
- `C1`: mã lỗi `[2610]`. `C2`: `[]`.
- `D`: ES2017 không có `useDefineForClassFields` trong cấu hình cuối (tức false), ES2022 có `true`.
- `E1`: tìm được 6 lớp con. `E2`: trượt đúng ba lớp `PriceModel` (gán `value` không gọi `requestUpdate`), `DogHouse` (`resident` thành `undefined`), `CatHouse` (thiếu fixture). `E3`: `Object.hasOwn` là `true` ở cả `DogHouse` và `DogHouseDaSua`.
- `F`: ở cả hai `target`, `requestUpdate` chạy 0 lần, `value = 20`, `Object.hasOwn(m, 'value') = false`, `PriceModel.prototype` có setter riêng.
- Dòng cuối là `✓ Repro js-06 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, TypeScript 5.9.3 (bản trong `package.json` của repo):

```text
--- A. Class field chạy thẳng trong Node v22.15.1 (không qua TypeScript) ---
[A1] field "value = -5" ở lớp con: setter chạy 0 lần, p.value = -5, "value" là data property riêng trên instance = true
[A2] gán p.value = -9 sau khi tạo: setter chạy 0 lần, p.value = -9
[A3] gán "this.value = -5" trong constructor: setter chạy 1 lần, q.value = 0, có "value" riêng = false
[A4] lớp con khai báo lại "resident;" không initializer: h.resident = undefined
[A5] accessor cài lên prototype lúc chạy, lớp con có field "value = 0", gán 2 lần: requestUpdate chạy 0 lần
--- B. Cùng mã TypeScript, biên dịch với các cấu hình khác nhau rồi chạy ---
[B1] target ES2017, không đặt useDefineForClassFields (TypeScript 5.9.3):
      JS sinh ra cho field "value": this.value = -5;
      setter chạy 1 lần, value = 0, DogHouse.resident = Mực, DogHouseBang.resident = Mực, DogHouseDeclare.resident = Mực
[B2] target ES2022, không đặt useDefineForClassFields (TypeScript 5.9.3):
      JS sinh ra cho field "value": value = -5;
      setter chạy 0 lần, value = -5, DogHouse.resident = undefined, DogHouseBang.resident = undefined, DogHouseDeclare.resident = Mực
[B3] target ES2022, useDefineForClassFields: false (TypeScript 5.9.3):
      JS sinh ra cho field "value": this.value = -5;
      setter chạy 1 lần, value = 0, DogHouse.resident = Mực, DogHouseBang.resident = Mực, DogHouseDeclare.resident = Mực
[B4] target ES2017, useDefineForClassFields: true (TypeScript 5.9.3):
      JS sinh ra cho field "value": Object.defineProperty(this, "value", {
      setter chạy 0 lần, value = -5, DogHouse.resident = undefined, DogHouseBang.resident = undefined, DogHouseDeclare.resident = Mực
--- C. Kiểm kiểu bằng TypeScript ---
[C1] accessor khai báo trong class cha, lớp con khai báo field: mã lỗi = [2610]
[C2] accessor cài lúc chạy, kiểu chỉ thấy property, lớp con khai báo field: mã lỗi = []
--- D. tsc --showConfig ---
[D] target ES2017: useDefineForClassFields trong cấu hình cuối = (không có, tức mặc định false)
[D] target ES2022: useDefineForClassFields trong cấu hình cuối = true
--- E. Test qua mọi lớp con (giả lập "import * as models" từ một barrel) ---
[E1] lớp con tìm được bằng "prototype instanceof Model": AnimalHouse, PriceModel, PriceModelDaSua, DogHouse, DogHouseDaSua, CatHouse
[E2] lớp con trượt test: {"PriceModel":["gán value không gọi requestUpdate"],"DogHouse":["resident bị đổi thành undefined"],"CatHouse":["thiếu fixture"]}
[E3] Object.hasOwn(instance, 'resident'): DogHouse (hỏng) = true, DogHouseDaSua = true
--- F. "accessor value = 0" ở lớp con (biên dịch bằng TypeScript rồi chạy) ---
[F] target ES2022: requestUpdate chạy 0 lần, value = 20, Object.hasOwn(m, 'value') = false, PriceModel.prototype có setter "value" riêng = true
[F] target ES2017: requestUpdate chạy 0 lần, value = 20, Object.hasOwn(m, 'value') = false, PriceModel.prototype có setter "value" riêng = true
✓ Repro js-06 đạt kỳ vọng: field của lớp con tạo data property riêng và không gọi setter của lớp cha; field không initializer ghi đè thành undefined; với TypeScript, target ES2022 bật ngữ nghĩa define mặc định và đổi hành vi runtime của cùng một file; dấu ! không ngăn sinh field còn declare và gán trong constructor thì giữ hành vi cũ; lỗi 2610 chỉ bắt được accessor thấy trong kiểu; test hành vi và giá trị qua mọi lớp con bắt được cả hai kiểu hỏng còn Object.hasOwn thì không; accessor ở lớp con vẫn che setter cài trên Model
```

Khi sửa tạm `DogHouseDaSua` ở phần E thành `class DogHouseDaSua extends AnimalHouse { resident; }`, repro in `✗ E2: test phải bắt đúng PriceModel (che setter), DogHouse (resident = undefined) và CatHouse (thiếu fixture)` và thoát 1.

Khi sửa tạm field `value = -5` của `PriceField` ở phần A thành gán trong constructor, repro in `✗ A1: field của lớp con không được gọi setter của lớp cha`, `✗ A1: giá trị phải là -5 vì không qua setter kẹp giá`, `✗ A1: field phải tạo data property riêng trên instance, che accessor trên prototype`, `✗ A2: sau khi bị che, mọi lần gán sau cũng bỏ qua setter` và thoát 1.

Ghi chú về phiên bản: repro dùng TypeScript 5.9.3 trong `package.json` của repo, trong khi bản ổn định mới nhất trên npm ngày 2026-12-10 là 7.0.2. Không chạy lại phần B, C, F trên 7.0 được vì bài công bố TypeScript 7.0 nói thẳng «it does not ship with an API» (API lập trình hẹn ở 7.1), còn repro dùng `ts.transpileModule` và `ts.createProgram`. Phần D cần binary `tsc` 7.0, mà repro không được cài gói mới. Kết quả runtime ở phần A, E không phụ thuộc TypeScript. Với phần B và D, những gì bài dựa vào là quy tắc mặc định «true if target is ES2022 or higher, including ESNext; false otherwise» của trang TSConfig Reference hiện hành, và bài công bố 7.0 nói 7.0 giữ các mặc định của 6.0; repro chỉ minh họa quy tắc đó trên 5.9.3.
