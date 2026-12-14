---
id: sec-07
mang: mang-bao-mat
tang: sau
tags: [prototype-pollution, deep-merge, query-string, gadget, xss]
lien-quan: [js-07, sec-09]
cap-nhat: 2026-12-14
---

:::vi
# Link ?__proto__[innerHTML]=… làm widget ghi chú hiện HTML lạ: truy prototype pollution từ parser query tới gadget và chặn cho đủ đường
## Tình huống
Đề bài: trang tìm kiếm đọc bộ lọc từ query string bằng một parser hỗ trợ khóa lồng nhau (`filters[price][max]=100` thành object lồng), rồi gộp vào cấu hình mặc định bằng một hàm `deepMerge` tự viết. Một báo cáo bug bounty gửi link `https://shop.example/search?__proto__[innerHTML]=<img src=x onerror=alert(1)>`: mở link là widget ghi chú ở góc trang hiện thẻ ảnh hỏng và chạy `alert`. Widget này nhận một object tùy chọn và đọc `opts.innerHTML ?? ''` để cho phép tùy biến nội dung, nhưng không trang nào đặt tùy chọn đó.

Trong buổi họp, một bạn đề xuất: "Thêm `if (key === '__proto__') continue` vào `deepMerge` là xong."
## Câu hỏi
Cơ chế nào biến một tham số query thành nội dung HTML của một widget không liên quan? Đề xuất chặn `__proto__` trong `deepMerge` thiếu ở đâu, và bạn sửa thế nào cho đủ?
## Sơ đồ
Ba thành phần của một lần khai thác: nguồn ghi được vào prototype, thuộc tính bị kế thừa, và [[Gadget]] đưa nó vào chỗ nguy hiểm {e2}:

```mermaid
flowchart LR
  IN["?__proto__[innerHTML]=img onerror"] --> P["Parser query lồng nhau"]
  P -->|"đi theo khóa __proto__"| OP["Object.prototype.innerHTML = payload"]
  M["deepMerge với for...in"] -->|"cũng có thể đi vào __proto__"| OP
  OP --> W["Widget: opts.innerHTML ?? '' đọc giá trị kế thừa"]
  W --> X["Gán vào innerHTML: XSS"]
```

Chặn theo nhiều lớp, mỗi lớp đóng một đường {e1} {e3}:

```mermaid
flowchart TD
  D["Dữ liệu từ URL, JSON, postMessage"] --> V["Parse phẳng bằng URLSearchParams, chỉ nhận khóa có trong schema"]
  V --> MG["Merge chỉ duyệt khóa riêng, bỏ __proto__, constructor, prototype"]
  MG --> NP["Cấu hình là null-prototype object hoặc Map"]
  NP --> SK["Widget dùng textContent, không đọc tùy chọn HTML kế thừa"]
  SK --> FZ["Phòng thủ thêm: freeze Object.prototype nếu thư viện tương thích"]
```
## Cách xử lý
**1. Đo.** Mở link của báo cáo rồi gõ vào console `({}).innerHTML` và `Object.prototype.hasOwnProperty('innerHTML')`: có giá trị nghĩa là [[Prototype pollution]] đã xảy ra, vì một object rỗng mới tạo không thể tự có thuộc tính đó {e3}. Thử thêm các nguồn khác mà PortSwigger liệt kê là phổ biến: query, fragment, JSON và web message {e2}. Với thư viện bên thứ ba, PortSwigger khuyên dùng tính năng prototype pollution của DOM Invader để tìm nguồn và gadget {e4}.

**2. Khoanh vùng.** Có hai câu hỏi: bước nào ghi vào prototype, và ai đọc ra.

- *Bước nào ghi.* Đặt breakpoint có điều kiện ở parser và ở `deepMerge` khi khóa là `__proto__`. Đừng đoán là `deepMerge`: trong repro, chính parser query lồng nhau đã ô nhiễm `Object.prototype` ngay ở bước parse, chưa cần merge {e3}. Parser đi theo đường dẫn `__proto__` rồi gán `cur['__proto__']['innerHTML']`, và với phép gán này engine coi `__proto__` là getter trả về prototype, nên thuộc tính rơi vào `Object.prototype` {e2}. `deepMerge` dùng `for...in` là đường thứ hai: nhận object từ `JSON.parse` có khóa `__proto__` thì cũng ô nhiễm {e3}.
- *Ai đọc ra.* `opts.innerHTML ?? ''` là gadget: một thuộc tính ứng dụng dùng không an toàn, và object có thể kế thừa nó từ prototype {e2}. Thuộc tính đặt thẳng trên object thì không thể là gadget, vì bản riêng của object được ưu tiên {e2}. Repro cho widget nhận đúng chuỗi `<img ...>` khi prototype bị ô nhiễm, và chuỗi rỗng khi đã dọn {e3}.

**3. Sửa, mỗi lớp một đường.**

- **Nguồn.** Parse query bằng `URLSearchParams`, chỉ nhận tham số có trong schema bộ lọc. `URLSearchParams` cho khóa phẳng `__proto__[innerHTML]`, không ô nhiễm {e3}.
- **Merge.** Chỉ duyệt khóa riêng bằng `Object.keys`, bỏ qua `__proto__`, `constructor` và `prototype`, nhánh con tạo bằng `Object.create(null)`. Repro cho `safeMerge` không bị ô nhiễm bởi cả ba payload và vẫn merge đúng `filters.price.max = 100` {e3}. `for...in` duyệt cả thuộc tính enumerable kế thừa, nên không dùng nó trong merge {e5}.
- **Cấu trúc dữ liệu.** OWASP khuyên dùng `Map` hoặc `Set` thay object literal, và nếu phải dùng object thì tạo bằng `Object.create(null)` để không kế thừa `Object.prototype` {e1}. MDN ghi rằng object không kế thừa `Object.prototype` cũng chặn được prototype pollution, vì thuộc tính bị thêm vào `Object.prototype` có mặt trên mọi object trừ [[Null-prototype object]] {e6}.
- **Gadget.** Widget hiển thị nội dung bằng `textContent`, và tùy chọn nào cũng được đọc bằng `Object.hasOwn(opts, 'innerHTML')` thay vì đọc thẳng. Đây là cách sửa ở phía đọc, gỡ được gadget này nhưng không gỡ được gadget khác trong thư viện; nhận định này chưa kiểm trên thư viện thật {e7}.

```js
const BLOCKED = new Set(['__proto__', 'constructor', 'prototype']);
function safeMerge(target, source) {
  for (const key of Object.keys(source)) {      // chỉ khóa riêng
    if (BLOCKED.has(key)) continue;
    const v = source[key];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if (!Object.hasOwn(target, key)) target[key] = Object.create(null);
      safeMerge(target[key], v);
    } else target[key] = v;
  }
  return target;
}
```

**4. Kiểm lại.** Viết test đơn vị với ba loại payload: `__proto__` từ query, `__proto__` từ `JSON.parse`, và `constructor.prototype`, rồi assert `({}).innerHTML === undefined` và `({}).isAdmin === undefined` sau mỗi lần; repro làm đúng các phép kiểm này {e3}. Quét dependency bằng `npm audit` để tìm thư viện parse hay merge có cảnh báo prototype pollution đã được công bố; `npm audit` chỉ biết lỗ hổng đã có trong cơ sở dữ liệu, đây là nhận định kinh nghiệm {e7}.
## Bẫy: cách sửa hiển nhiên mà sai
**Chỉ chặn `__proto__` trong `deepMerge`.** Thiếu hai đường. Thứ nhất, nếu parser query đã ô nhiễm thì sửa `deepMerge` không có tác dụng, và repro cho thấy parser lồng nhau tự ô nhiễm trước khi merge chạy {e3}. Thứ hai, `myObject.constructor.prototype` tương đương `myObject.__proto__`, nên là một đường ô nhiễm khác {e4}. Repro: merge chỉ chặn `__proto__` vẫn bị payload `{"constructor": {"prototype": {"isAdmin": true}}}` làm `({}).isAdmin` thành `true` {e3}.

**Lọc chuỗi `__proto__` khỏi input.** PortSwigger nêu lỗi hay gặp là không lọc đệ quy: xóa `__proto__` một lần khỏi `__pro__proto__to__` thì còn lại đúng `__proto__` {e4}. Repro cho đúng kết quả đó, và prototype vẫn bị ô nhiễm {e3}.

**Đổ lỗi cho `JSON.parse`.** Trong JSON, `"__proto__"` là một khóa bình thường, còn trong object literal nó đặt prototype {e8}. `JSON.parse` một mình chỉ tạo khóa riêng tên `__proto__`, không ô nhiễm gì; ô nhiễm xảy ra ở bước gán sau đó {e3}. Spread và `structuredClone` cũng giữ `__proto__` như khóa riêng, không ô nhiễm {e3}.
## Đánh đổi
- **`Object.create(null)`** không có `toString`, `hasOwnProperty`, `valueOf`, nên chèn vào template string là ném lỗi, và MDN cảnh báo nó làm việc debug khó hơn {e6}. Dùng `Object.hasOwn` thay `obj.hasOwnProperty`.
- **`Object.freeze(Object.prototype)`** là lớp chặn mạnh: repro cho thấy sau khi freeze, merge độc không ô nhiễm được {e3}. Nhưng freeze chỉ nông, và OWASP dặn kiểm tương thích trước vì thư viện sửa prototype built-in có thể vỡ {e1}. Repro cho thấy thêm một cái giá: code hợp lệ gán `o.toString = ...` cho một object thường cũng thất bại, lặng lẽ ở script thường và ném `TypeError` ở ES module {e3}. Với ES module, merge độc cũng ném `TypeError` thay vì lặng lẽ bỏ qua, nên phải có chỗ bắt lỗi {e3}.
- **`Object.seal`** không đủ, vì giá trị của thuộc tính writable sẵn có vẫn đổi được {e1}.
- **Schema chặt** cho bộ lọc là lớp gọn nhất nhưng mỗi bộ lọc mới phải khai báo vào schema; đây là chi phí bảo trì, nhận định kinh nghiệm {e7}.
## Câu đào sâu
- **Ở server Node có cờ nào chặn không?** Có `--disable-proto=delete` để gỡ hẳn `__proto__`; OWASP gọi đây là phòng thủ chiều sâu, vì `constructor.prototype` vẫn là đường ô nhiễm {e1}. Tài liệu Node ghi chế độ `delete` gỡ hẳn thuộc tính, chế độ `throw` làm truy cập ném lỗi mã `ERR_PROTO_ACCESS` {e9}. Repro chạy `node --disable-proto=delete`: payload `__proto__` không ô nhiễm nữa, nhưng payload `constructor.prototype` vẫn ô nhiễm {e3}.
- **Vì sao frontend phải quan tâm, đây không phải lỗi server à?** PortSwigger liệt kê nguồn phổ biến là URL (query hay fragment), JSON và web message, đều có ở client {e2}. Ví dụ gadget của PortSwigger là một thư viện đọc `config.transport_url` rồi gắn vào `src` của thẻ `script`, nên trình duyệt nạp script từ domain kẻ tấn công {e2}. Hậu quả theo OWASP có thể là truy cập trái phép dữ liệu, leo thang quyền, thậm chí thực thi code từ xa {e1}.
- **Không tìm được hết gadget trong thư viện thì sao?** Vì thế phải chặn ở nguồn và ở merge, không chỉ gỡ từng gadget: một khi prototype không bị ô nhiễm thì mọi gadget đều vô hại {e2}. Website chặt chẽ có thể đặt prototype của object cấu hình là null để nó không kế thừa gì cả {e2}.
- **`Map` khác gì object khi làm từ điển khóa do người dùng đặt?** OWASP khuyên `new Map()` hay `new Set()` thay object literal {e1}. Với object thường, đếm `counts[userInput]++` mà `userInput` là `__proto__` thì đụng vào prototype; `Map` lưu khóa như dữ liệu, không đi qua prototype chain; nhận định này chưa có repro riêng {e7}.
## Trả lời mẫu 60 giây
Prototype pollution xảy ra khi dữ liệu từ ngoài được gán theo đường dẫn chứa __proto__, và engine coi __proto__ là getter trả về Object.prototype, nên mọi object đều kế thừa thuộc tính đó {e2}. Tôi đo bằng console: object rỗng mới tạo mà có innerHTML là đã bị ô nhiễm {e3}. Rồi khoanh vùng bước ghi: trong repro chính parser query lồng nhau đã ô nhiễm trước khi merge chạy {e3}. Widget đọc opts.innerHTML là gadget {e2}. Chỉ chặn __proto__ trong merge là thiếu, vì constructor.prototype là đường khác {e4}. Tôi sửa nhiều lớp: parse phẳng với schema, merge chỉ duyệt khóa riêng và chặn ba khóa đặc biệt, cấu hình dùng Map hoặc Object.create(null), widget dùng textContent {e1} {e3}. Freeze Object.prototype là lớp thêm, nhưng phải kiểm tương thích vì nó làm vỡ code gán toString {e1} {e3}.
:::

:::en
# A ?__proto__[innerHTML]=… link makes a note widget render strange HTML: tracing prototype pollution from the query parser to the gadget and closing every path
## Scenario
The setup: a search page reads filters from the query string with a parser that supports nested keys (`filters[price][max]=100` becomes a nested object), then merges them into the default config with a hand-written `deepMerge`. A bug bounty report sends the link `https://shop.example/search?__proto__[innerHTML]=<img src=x onerror=alert(1)>`: opening it makes the note widget in the corner show a broken image and run `alert`. The widget takes an options object and reads `opts.innerHTML ?? ''` to allow custom content, but no page ever sets that option.

In the meeting, a teammate proposes: "Just add `if (key === '__proto__') continue` to `deepMerge`."
## Question
What mechanism turns a query parameter into the HTML content of an unrelated widget? Where does the proposal to block `__proto__` in `deepMerge` fall short, and how do you fix it fully?
## Diagram
The three parts of an exploit: a source that can write to the prototype, the inherited property, and a [[Gadget]] that passes it to a dangerous place {e2}:

```mermaid
flowchart LR
  IN["?__proto__[innerHTML]=img onerror"] --> P["Nested query parser"]
  P -->|"follows the __proto__ key"| OP["Object.prototype.innerHTML = payload"]
  M["deepMerge with for...in"] -->|"can also walk into __proto__"| OP
  OP --> W["Widget: opts.innerHTML ?? '' reads the inherited value"]
  W --> X["Assigned to innerHTML: XSS"]
```

Block it in layers, each closing one path {e1} {e3}:

```mermaid
flowchart TD
  D["Data from URL, JSON, postMessage"] --> V["Flat parsing with URLSearchParams, accept only keys in the schema"]
  V --> MG["Merge walks own keys only, skips __proto__, constructor, prototype"]
  MG --> NP["Config is a null-prototype object or a Map"]
  NP --> SK["Widget uses textContent, does not read inherited HTML options"]
  SK --> FZ["Extra layer: freeze Object.prototype if libraries are compatible"]
```
## How to approach it
**1. Measure.** Open the reported link and type `({}).innerHTML` and `Object.prototype.hasOwnProperty('innerHTML')` in the console: a value means [[Prototype pollution]] has happened, because a freshly created empty object cannot have that property on its own {e3}. Also try the other sources PortSwigger lists as common: the query, the fragment, JSON and web messages {e2}. For third-party libraries, PortSwigger recommends DOM Invader's prototype pollution features to identify sources and gadgets {e4}.

**2. Narrow it down.** There are two questions: which step writes to the prototype, and who reads it back.

- *Which step writes.* Set conditional breakpoints in the parser and in `deepMerge` for when the key is `__proto__`. Do not assume it is `deepMerge`: in the repro, the nested query parser itself pollutes `Object.prototype` during parsing, before any merge runs {e3}. The parser follows the `__proto__` path and assigns `cur['__proto__']['innerHTML']`, and for that assignment the engine treats `__proto__` as a getter for the prototype, so the property lands on `Object.prototype` {e2}. A `deepMerge` using `for...in` is a second path: given an object from `JSON.parse` with a `__proto__` key, it pollutes too {e3}.
- *Who reads it.* `opts.innerHTML ?? ''` is a gadget: a property the application uses unsafely, which the object can inherit from the prototype {e2}. A property defined directly on the object cannot be a gadget, because the object's own version takes precedence {e2}. In the repro, the widget gets exactly the `<img ...>` string while the prototype is polluted, and an empty string once it is cleaned {e3}.

**3. Fix it, one layer per path.**

- **Source.** Parse the query with `URLSearchParams` and accept only parameters in the filter schema. `URLSearchParams` gives the flat key `__proto__[innerHTML]` and pollutes nothing {e3}.
- **Merge.** Walk own keys only with `Object.keys`, skip `__proto__`, `constructor` and `prototype`, and create child branches with `Object.create(null)`. In the repro, `safeMerge` is not polluted by any of the three payloads and still merges `filters.price.max = 100` correctly {e3}. `for...in` also iterates inherited enumerable properties, so do not use it in a merge {e5}.
- **Data structure.** OWASP recommends `Map` or `Set` instead of object literals, and if objects are required, creating them with `Object.create(null)` so they do not inherit from `Object.prototype` {e1}. MDN notes that not inheriting from `Object.prototype` also prevents prototype pollution, because a property added to `Object.prototype` is visible on every object except a [[Null-prototype object]] {e6}.
- **Gadget.** The widget renders content with `textContent`, and any option is read with `Object.hasOwn(opts, 'innerHTML')` instead of directly. This fixes the reading side and removes this gadget, but not other gadgets in libraries; this observation has not been checked against a real library {e7}.

```js
const BLOCKED = new Set(['__proto__', 'constructor', 'prototype']);
function safeMerge(target, source) {
  for (const key of Object.keys(source)) {      // own keys only
    if (BLOCKED.has(key)) continue;
    const v = source[key];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if (!Object.hasOwn(target, key)) target[key] = Object.create(null);
      safeMerge(target[key], v);
    } else target[key] = v;
  }
  return target;
}
```

**4. Verify.** Write unit tests with three kinds of payload: `__proto__` from the query, `__proto__` from `JSON.parse`, and `constructor.prototype`, and assert `({}).innerHTML === undefined` and `({}).isAdmin === undefined` after each; the repro runs exactly these checks {e3}. Scan dependencies with `npm audit` for parsing or merging libraries with published prototype pollution advisories; `npm audit` only knows vulnerabilities already in its database, which is an experience-based observation {e7}.
## Trap: the obvious fix that is wrong
**Only blocking `__proto__` in `deepMerge`.** It misses two paths. First, if the query parser already polluted the prototype, fixing `deepMerge` does nothing, and the repro shows the nested parser polluting before the merge runs {e3}. Second, `myObject.constructor.prototype` is equivalent to `myObject.__proto__`, so it is another pollution path {e4}. Repro: a merge that only blocks `__proto__` is still polluted by the payload `{"constructor": {"prototype": {"isAdmin": true}}}`, making `({}).isAdmin` equal `true` {e3}.

**Stripping the `__proto__` string from input.** PortSwigger names failing to sanitize recursively as a common mistake: stripping `__proto__` once from `__pro__proto__to__` leaves exactly `__proto__` {e4}. The repro gives exactly that result, and the prototype is still polluted {e3}.

**Blaming `JSON.parse`.** In JSON, `"__proto__"` is a normal property key, while in an object literal it sets the prototype {e8}. `JSON.parse` on its own only creates an own key named `__proto__` and pollutes nothing; the pollution happens in the assignment step afterwards {e3}. Spread and `structuredClone` also keep `__proto__` as an own key and pollute nothing {e3}.
## Trade-offs
- **`Object.create(null)`** has no `toString`, `hasOwnProperty` or `valueOf`, so putting it in a template string throws, and MDN warns it makes debugging harder {e6}. Use `Object.hasOwn` instead of `obj.hasOwnProperty`.
- **`Object.freeze(Object.prototype)`** is a strong layer: the repro shows that after freezing, a malicious merge cannot pollute {e3}. But freezing is shallow, and OWASP says to test compatibility first because libraries that modify built-in prototypes can break {e1}. The repro shows one more cost: legitimate code assigning `o.toString = ...` on an ordinary object also fails, silently in a classic script and with a `TypeError` in an ES module {e3}. In an ES module, a malicious merge also throws `TypeError` instead of silently doing nothing, so you need somewhere to catch it {e3}.
- **`Object.seal`** is not enough, because existing writable property values can still change {e1}.
- **A strict schema** for filters is the tidiest layer, but every new filter has to be declared in the schema; that is a maintenance cost, an experience-based observation {e7}.
## Follow-up questions
- **Is there a flag for this on a Node server?** `--disable-proto=delete` removes `__proto__` entirely; OWASP calls it defense in depth, because `constructor.prototype` is still a pollution path {e1}. The Node docs say `delete` mode removes the property entirely, and `throw` mode makes accesses throw an exception with the code `ERR_PROTO_ACCESS` {e9}. The repro runs `node --disable-proto=delete`: the `__proto__` payload no longer pollutes, but the `constructor.prototype` payload still does {e3}.
- **Why should the frontend care, isn't this a server bug?** PortSwigger lists the common sources as the URL (query or fragment), JSON and web messages, all present on the client {e2}. PortSwigger's gadget example is a library that reads `config.transport_url` and puts it into a `script` tag's `src`, so the browser loads a script from the attacker's domain {e2}. According to OWASP, the impact can include unauthorized access to data, privilege escalation, and even remote code execution {e1}.
- **What if you cannot find every gadget in your libraries?** That is why you block at the source and at the merge, not just remove gadgets one by one: once the prototype is not polluted, every gadget is harmless {e2}. Robust websites may also set the config object's prototype to null so it inherits nothing at all {e2}.
- **How does `Map` differ from an object as a dictionary of user-chosen keys?** OWASP recommends `new Map()` or `new Set()` instead of object literals {e1}. With a plain object, counting `counts[userInput]++` where `userInput` is `__proto__` touches the prototype; a `Map` stores keys as data without going through the prototype chain; this observation has no dedicated repro {e7}.
## 60-second model answer
Prototype pollution happens when external data is assigned along a path containing __proto__, and the engine treats __proto__ as a getter for Object.prototype, so every object inherits that property {e2}. I measure it in the console: if a fresh empty object has innerHTML, the prototype is polluted {e3}. Then I find the writing step: in the repro, the nested query parser itself pollutes before any merge runs {e3}. The widget reading opts.innerHTML is the gadget {e2}. Blocking only __proto__ in the merge is not enough, because constructor.prototype is another path {e4}. I fix it in layers: flat parsing with a schema, a merge that walks own keys and skips the three special keys, a Map or Object.create(null) for config, and textContent in the widget {e1} {e3}. Freezing Object.prototype is an extra layer, but test compatibility, because it breaks code that assigns toString {e1} {e3}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://cheatsheetseries.owasp.org/cheatsheets/Prototype_Pollution_Prevention_Cheat_Sheet.html
  ghi-chu: OWASP nói prototype pollution có thể dẫn tới truy cập trái phép dữ liệu, leo thang quyền, thậm chí thực thi code từ xa; khuyên dùng new Set() hoặc new Map() thay object literal, tạo object bằng Object.create(null); Object.freeze() là nông và cần kiểm tương thích trước vì thư viện sửa prototype built-in có thể vỡ; Object.seal() không đủ; Node có cờ --disable-proto=delete là phòng thủ chiều sâu, constructor.prototype vẫn là đường ô nhiễm.
- id: e2
  loai: nguon
  url: https://portswigger.net/web-security/prototype-pollution
  ghi-chu: PortSwigger định nghĩa source, sink, gadget; nguồn phổ biến là URL (query hoặc fragment), JSON, web message; khi gán targetObject.__proto__.evilProperty engine coi __proto__ là getter trả về prototype; thuộc tính đặt thẳng trên object không thể là gadget, website chặt chẽ có thể đặt prototype của object là null; ví dụ gadget config.transport_url đưa vào src của script.
- id: e3
  loai: chay
  repro: repro/sec-07/
- id: e4
  loai: nguon
  url: https://portswigger.net/web-security/prototype-pollution/client-side
  ghi-chu: PortSwigger (client-side) nói myObject.constructor.prototype tương đương myObject.__proto__ nên là đường ô nhiễm khác; lỗi hay gặp là không lọc khóa đệ quy (__pro__proto__to__ sau khi xóa một lần còn __proto__); khuyên dùng tính năng prototype pollution của DOM Invader để tìm nguồn và gadget trong thư viện bên ngoài.
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/for...in
  ghi-chu: MDN nói for...in duyệt mọi thuộc tính chuỗi enumerable của object, kể cả thuộc tính enumerable kế thừa.
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object
  ghi-chu: MDN mục null-prototype objects - tạo bằng Object.create(null) hoặc __proto__ null trong object literal; không có toString, valueOf, hasOwnProperty nên debug khó hơn; không kế thừa Object.prototype cũng chặn prototype pollution vì thuộc tính thêm vào Object.prototype có trên mọi object trừ object null prototype.
- id: e7
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm (đọc tùy chọn bằng Object.hasOwn chỉ gỡ gadget ở code của mình, npm audit chỉ biết lỗ hổng đã công bố, chi phí bảo trì schema, Map làm từ điển khóa người dùng), chưa có repro hay nguồn riêng.
- id: e8
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Object_initializer
  ghi-chu: "MDN mục Object literal syntax vs. JSON: trong JSON, \"__proto__\" là khóa bình thường; trong object literal nó đặt prototype của object."
- id: e9
  loai: nguon
  url: https://nodejs.org/api/cli.html
  ghi-chu: Tài liệu CLI của Node mô tả --disable-proto=mode, chế độ delete gỡ hẳn Object.prototype.__proto__, chế độ throw làm truy cập ném lỗi mã ERR_PROTO_ACCESS.
:::
