# Repro sec-07: prototype pollution qua parser query lồng nhau và merge đệ quy, cùng các cách chặn

## Mục đích

Kiểm bằng code chạy thật các khẳng định của câu sec-07:

- **A.** `JSON.parse('{"__proto__": {...}}')` tạo khóa riêng tên `__proto__`, không ô nhiễm. Object literal `{ __proto__: {...} }` thì đặt prototype của chính object đó, không tạo khóa riêng.
- **B.** Hàm merge đệ quy tự viết (`for...in`, gán `target[key]`) nhận object từ `JSON.parse` thì ô nhiễm `Object.prototype`.
- **C.** Một parser query lồng nhau tối giản (`a[b]=v` thành `{ a: { b: v } }`) tự ô nhiễm `Object.prototype` khi gặp `?__proto__[innerHTML]=...`, ngay ở bước parse, chưa cần merge. Một widget đọc `opts.innerHTML ?? ''` như cấu hình tùy chọn (gadget) nhận đúng chuỗi HTML độc.
- **D.** `URLSearchParams` + `Object.fromEntries` cho khóa phẳng `__proto__[innerHTML]`, không ô nhiễm.
- **E.** Spread `{ ...obj }` và `structuredClone(obj)` giữ `__proto__` như khóa riêng, không ô nhiễm.
- **F.** Merge chỉ chặn đúng chuỗi `__proto__` vẫn bị payload `{"constructor": {"prototype": {...}}}` ô nhiễm.
- **G.** Lọc chuỗi `__proto__` khỏi khóa đúng một lần biến `__pro__proto__to__` thành `__proto__`.
- **H.** `safeMerge` (chỉ duyệt `Object.keys`, chặn `__proto__`, `constructor`, `prototype`, nhánh con tạo bằng `Object.create(null)`) không bị ô nhiễm bởi cả ba payload và vẫn merge dữ liệu hợp lệ.
- **I.** Trong process con: sau `Object.freeze(Object.prototype)`, merge độc không ô nhiễm được. Ở script thường (sloppy) lệnh gán lặng lẽ thất bại; ở ES module (strict) nó ném `TypeError`. Code hợp lệ gán `o.toString = ...` cho một object thường cũng thất bại theo cùng cách.
- **J.** Trong process con chạy `node --disable-proto=delete`: `({}).__proto__` là `undefined`, payload `__proto__` không ô nhiễm, nhưng payload `constructor.prototype` vẫn ô nhiễm.

Parser query trong repro là bản tối giản để minh họa, không phải một thư viện thật; repro không khẳng định thư viện cụ thể nào có lỗi này. Repro chạy trên Node, không chạy trình duyệt và không có DOM: "widget render" là chuỗi mà widget sẽ đưa vào `innerHTML`.

## Lệnh chạy

```bash
cd content/repro/sec-07 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên. Không cần gói nào, không cần mạng. Phần I và J chạy `node` con bằng `execFileSync`.

## Kết quả kỳ vọng

- `A`: `JSON.parse` cho `Object.keys = ["__proto__"]`; literal cho `[]`; `({}).isAdmin` vẫn `undefined`.
- `B`: `({}).isAdmin = true`.
- `C`: chỉ sau bước parse đã có `({}).innerHTML` là chuỗi `<img ...>`, widget render đúng chuỗi đó; dọn prototype xong widget render chuỗi rỗng.
- `D`, `E`: không ô nhiễm.
- `F`: payload `__proto__` bị chặn, payload `constructor.prototype` cho `({}).isAdmin = true`.
- `G`: khóa còn lại là `__proto__[innerHTML]`, `({}).innerHTML = "x"`.
- `H`: không ô nhiễm, giữ khóa `filters`, `filters.price.max = 100`.
- `I`: sloppy không lỗi, strict ném `TypeError`, cả hai không ô nhiễm; gán `o.toString` ở sloppy lặng lẽ không có tác dụng, ở strict ném `TypeError`.
- `J`: `({}).__proto__ = undefined`, payload `__proto__` không ô nhiễm, payload `constructor.prototype` ô nhiễm.
- Dòng cuối là `✓ Repro sec-07 đạt kỳ vọng…`, mã thoát 0. Sai kỳ vọng thì in `✗ …` và thoát 1.

## Output mẫu

Node 22.15.1, Windows 11:

```text
[A] JSON.parse: Object.keys = ["__proto__"], khóa riêng __proto__ = true, ({}).isAdmin = undefined
[A] object literal: Object.keys = [], literal.isAdmin (kế thừa) = true, ({}).isAdmin = undefined
[B] naiveMerge(config, JSON.parse(payload)): ({}).isAdmin = true
[C] ?__proto__[innerHTML]=<img src=x onerror=alert(1)> chỉ qua parser lồng nhau, chưa merge: ({}).innerHTML = "<img src=x onerror=alert(1)>"; widget render = "<img src=x onerror=alert(1)>"
[C] sau khi dọn prototype: widget render = ""
[D] URLSearchParams + Object.fromEntries: khóa = ["__proto__[innerHTML]"], ({}).innerHTML = undefined
[E] spread: khóa riêng __proto__ = true; structuredClone: khóa riêng __proto__ = true; ({}).isAdmin = undefined
[F] merge chỉ chặn "__proto__": payload __proto__ -> ({}).isAdmin = undefined; payload constructor.prototype -> ({}).isAdmin = true
[G] xóa chuỗi "__proto__" một lần: khóa còn lại = "__proto__[innerHTML]", ({}).innerHTML = "x"
[H] safeMerge với cả ba payload: ({}).isAdmin = undefined, ({}).innerHTML = undefined; khóa giữ lại = ["filters"], filters.price.max = 100
[I] freeze Object.prototype, script thường (sloppy): merge không lỗi, ({}).isAdmin = undefined; ES module (strict): merge ném TypeError, ({}).isAdmin = undefined
[I] code hợp lệ gán o.toString = ... cho một object thường sau khi freeze: sloppy -> lặng lẽ không gán, String(o) = "[object Object]"; strict -> ném TypeError
[J] --disable-proto=delete: ({}).__proto__ = undefined; payload __proto__ -> isAdmin = undefined; payload constructor.prototype -> isAdmin = true
✓ Repro sec-07 đạt kỳ vọng: JSON.parse chỉ tạo khóa riêng, merge đệ quy và parser query lồng nhau mới ô nhiễm; gadget đọc innerHTML kế thừa; chặn mỗi __proto__ hoặc lọc chuỗi một lần vẫn lọt; safeMerge, freeze chặn được; --disable-proto=delete không chặn constructor.prototype
```
