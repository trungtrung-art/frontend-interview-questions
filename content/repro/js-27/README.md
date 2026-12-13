# Repro js-27: nâng TypeScript, strict bật mặc định, bật dần thay vì một phát

## Mục đích

Kiểm bằng compiler API của TypeScript trong repo (gói `typescript`, project ảo trong bộ nhớ; riêng bước [11] ghi project ra một thư mục tạm rồi xóa) các khẳng định của câu js-27:

- **[0]** Họ cờ `strict` gồm 9 cờ (đọc từ `ts.optionDeclarations`, cờ có `strictFlag`), trong đó có `strictNullChecks` và `noImplicitAny`; `noUncheckedIndexedAccess` **không** thuộc họ này.
- **[1]** Ghi `"strict": false` tường minh: code cũ biên dịch sạch (0 lỗi).
- **[2]** Bật `strict: true`: 4 lỗi, 3 trong số đó là null/undefined (TS18047 `'name' is possibly 'null'`, TS18048 `'item.coupon' is possibly 'undefined'`, TS2532 sau `users.find(...)`), còn lại TS7006 (`noImplicitAny`).
- **[3]** `strict: true` nhưng tắt riêng `strictNullChecks: false`: chỉ còn lỗi TS7006.
- **[4]** Thêm `noUncheckedIndexedAccess`: thêm đúng 3 lỗi TS2532, tất cả nằm trên dòng `prices[items[i].sku] * items[i].qty` của vòng `for` có kiểm biên; bản `for...of` có kiểm `undefined` không lỗi.
- **[5]** "tsconfig.strict.json" chỉ đưa `src/checkout/cart.ts` vào root: file `src/legacy/format.ts` được import vẫn vào program và vẫn báo TS18047.
- **[6]** Ratchet: baseline đếm lỗi strict theo file; PR thêm một chỗ đọc `items[0].coupon.trim()` làm tăng số lỗi của `cart.ts` và bị chặn; PR sửa `item.coupon` bằng `?? ''` làm giảm lỗi và được cho qua.
- **[7]** Bẫy dấu `!`: `users.find(...)!.name` qua `strict` với 0 lỗi, JS sinh ra (`ts.transpileModule`) không còn dấu `!`, gọi với id không tồn tại vẫn ném `TypeError`.
- **[8]** Gom lỗi null theo mã và theo thư mục: thêm file `src/legacy/parse.ts` đọc `text.match(...)[0]` (biểu thức không có tên) thì tsc báo TS2531 `Object is possibly 'null'`; lỗi null rơi vào 4 mã 18047, 18048, 2531, 2532; gom theo thư mục được `src/checkout` 2, `src/legacy` 2.
- **[9]** Lỗ hổng "sửa một, thêm một": PR sửa `item.coupon` nhưng thêm `items[0].coupon.trim()` trong cùng `cart.ts` giữ nguyên số lỗi (3 → 3) nên baseline đếm số cho qua; baseline theo dấu vân tay (file + mã lỗi + nội dung thông báo, đếm số lần, không có số dòng) chặn được. PR chỉ thêm 2 dòng ở đầu `cart.ts` làm số dòng của lỗi dịch đi nhưng baseline dấu vân tay không vỡ.
- **[10]** Bật `noUncheckedIndexedAccess` cho riêng vùng `src/checkout/`: cờ áp cho cả program (thêm file `src/legacy/list.ts` đọc `names[0].trim()` thì legacy cũng báo lỗi), nên chạy thêm một lượt có cờ bật và chỉ giữ lỗi của file dưới `src/checkout/`, rồi áp baseline dấu vân tay cho lượt đó. PR thêm `items[0].sku` trong checkout: lượt `strict` thường cho qua, lượt có cờ đã lọc chặn. PR thêm `names[1].trim()` ở legacy: lượt đã lọc không chặn.
- **[11]** Script baseline không cần compiler API: ghi project ra thư mục tạm, chạy CLI `tsc --noEmit --pretty false`, mỗi dòng lỗi có dạng `file(dòng,cột): error TSxxxx: thông báo`; dấu vân tay đọc từ đầu ra CLI trùng với dấu vân tay đọc qua compiler API. Thư mục tạm bị xóa sau khi chạy.
- **[12]** Codemod lách ratchet: PR thêm `!` vào `item.coupon` và `users.find(...)`, thêm `// @ts-ignore` trên dòng lỗi của `format.ts`: lỗi strict giảm 4 → 1 nên baseline dấu vân tay cho qua (và còn siết baseline). Baseline thứ hai đếm theo file số dấu `!` hậu tố (node `NonNullExpression` trong AST) cộng số directive `// @ts-ignore`, `// @ts-expect-error` thì chặn PR đó; PR sửa thật bằng `?? ''` không làm tăng số này nên vẫn qua.

Repro chạy TypeScript 5.9.3 của repo và đặt cờ tường minh, vì TypeScript 7.0 không kèm API lập trình. Mặc định `strict: true` của 6.0/7.0 lấy từ bài công bố chính thức, không kiểm ở đây.

`run.mjs` tự kiểm tra. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-27 && node run.mjs
```

## Kết quả kỳ vọng

Mọi dòng bắt đầu bằng `✓`, dòng cuối `✓ Mọi kỳ vọng đều đạt`, mã thoát 0. Không cần mạng, chạy dưới vài giây.

## Output mẫu

Node v22.15.1, TypeScript 5.9.3:

```text
TypeScript 5.9.3, Node v22.15.1

[0] Các cờ thuộc họ strict (9): noImplicitAny, strictNullChecks, strictFunctionTypes, strictBindCallApply, strictPropertyInitialization, strictBuiltinIteratorReturn, noImplicitThis, useUnknownInCatchVariables, alwaysStrict
✓ strict bao gồm strictNullChecks và noImplicitAny
✓ noUncheckedIndexedAccess KHÔNG nằm trong strict, phải bật riêng

[1] strict: false -> 0 lỗi
✓ Giữ "strict": false tường minh: code cũ biên dịch sạch như trước

[2] strict: true -> 4 lỗi, trong đó 3 lỗi null/undefined
    src/checkout/cart.ts:7 TS18048 'item.coupon' is possibly 'undefined'.
    src/checkout/cart.ts:10 TS2532 Object is possibly 'undefined'.
    src/checkout/cart.ts:12 TS7006 Parameter 'u' implicitly has an 'any' type.
    src/legacy/format.ts:3 TS18047 'name' is possibly 'null'.
✓ TS18047: 'name' is possibly 'null' ở legacy/format.ts
✓ TS18048: 'item.coupon' is possibly 'undefined'
✓ TS7006 (noImplicitAny): tham số u ngầm định any
✓ Đa số lỗi là null/undefined

[3] strict: true + strictNullChecks: false -> 1 lỗi
    src/checkout/cart.ts:12 TS7006 Parameter 'u' implicitly has an 'any' type.
✓ Tắt riêng strictNullChecks thì chỉ còn lỗi không liên quan null

[4] strict + noUncheckedIndexedAccess -> 7 lỗi, thêm 3 lỗi mới
    src/checkout/cart.ts:18 TS2532 Object is possibly 'undefined'.
    src/checkout/cart.ts:18 TS2532 Object is possibly 'undefined'.
    src/checkout/cart.ts:18 TS2532 Object is possibly 'undefined'.
✓ Lỗi mới đều nằm trong vòng for có kiểm biên (items[i], prices[...])
✓ Bản for...of có kiểm undefined: không lỗi
✓ items[i] (2 chỗ) và prices[...] bị coi là có thể undefined dù i < items.length: 3 lỗi TS2532

[5] tsconfig.strict.json chỉ include src/checkout -> 4 lỗi
✓ File legacy được import vẫn vào program và vẫn báo lỗi strict

[6] Baseline: {"src/checkout/cart.ts":3,"src/legacy/format.ts":1}
    PR thêm lỗi -> ok=false [["src/checkout/cart.ts",4]]
✓ Ratchet chặn PR làm tăng số lỗi strict của một file
    PR sửa lỗi -> ok=true, cart.ts 3 -> 2
✓ PR giảm lỗi được cho qua, baseline siết xuống

[7] users.find(...)!.name với strict -> 0 lỗi
✓ Dấu ! làm tsc im lặng
✓ JS sinh ra đã xóa dấu !, không có kiểm tra nào lúc chạy
    Gọi với id không tồn tại -> TypeError: Cannot read properties of undefined (reading 'name')
✓ Runtime vẫn ném TypeError khi không tìm thấy user

[8] Lỗi null gom theo mã: {"2531":1,"2532":1,"18047":1,"18048":1}
    Gom theo thư mục: {"src/checkout":2,"src/legacy":2}
    src/legacy/parse.ts:3 TS2531 Object is possibly 'null'.
✓ Lỗi null rơi vào 4 mã 18047, 18048, 2531, 2532
✓ TS2531 Object is possibly 'null' trên text.match(...)
✓ Gom theo thư mục: src/checkout 2, src/legacy 2

[9] PR sửa một lỗi, thêm một lỗi cùng file -> cart.ts 3 -> 3
    Baseline đếm số: ok=true
    Baseline dấu vân tay: ok=false ["src/checkout/cart.ts|TS2532|Object is possibly 'undefined'."]
✓ Baseline đếm số theo file bỏ lọt: số lỗi không đổi nên CI cho qua
✓ Baseline dấu vân tay (file + mã + thông báo) bắt được lỗi mới
    PR chỉ thêm 2 dòng đầu cart.ts -> số dòng lỗi đổi: true, baseline dấu vân tay ok=true
✓ Dòng lỗi dịch đi nhưng dấu vân tay không chứa số dòng nên baseline không vỡ

[10] Lượt noUncheckedIndexedAccess: toàn program 8 lỗi, lọc src/checkout/ -> 6 lỗi
✓ Cờ báo lỗi cả ở legacy, lọc theo đường dẫn chỉ giữ lỗi vùng checkout
    PR thêm items[0].sku ở checkout -> lượt strict ok=true, lượt cờ lọc checkout ok=false
✓ Lỗi chỉ có khi bật cờ: lượt strict cho qua, lượt có cờ lọc theo vùng chặn
    PR thêm names[1] ở legacy -> lượt cờ lọc checkout ok=true
✓ Lỗi ngoài vùng không làm lượt đã lọc vỡ

[11] tsc --noEmit --pretty false (CLI) -> 4 dòng lỗi, ví dụ:
    src/checkout/cart.ts(7,10): error TS18048: 'item.coupon' is possibly 'undefined'.
✓ Mỗi dòng đầu ra có dạng file(dòng,cột): error TSxxxx: thông báo
✓ Dấu vân tay đọc từ đầu ra CLI trùng với dấu vân tay đọc qua compiler API

[12] PR codemod rải ! và @ts-ignore -> lỗi strict 4 -> 1, baseline dấu vân tay ok=true
    Baseline chỗ tắt lỗi: trước {}, PR {"src/legacy/format.ts":1,"src/checkout/cart.ts":2} -> ok=false
✓ Ratchet lỗi chỉ đi xuống nên cho qua PR rải ! và @ts-ignore, còn siết baseline
✓ Baseline thứ hai đếm ! và @ts-ignore/@ts-expect-error theo file chặn được PR đó
✓ PR sửa thật bằng ?? '' không làm tăng số chỗ tắt lỗi nên vẫn qua

✓ Mọi kỳ vọng đều đạt
```
