# Mảng 4 — Tải trang và bundle

Chế độ hỏng quanh việc byte nào vào bundle, chunk nào tải lúc nào, và request nào rời khỏi máy
trước — cùng cách chứng minh bằng một bản build thật thay vì đoán từ tên thư viện. Mảng 4 của 7;
khuôn câu và cách dùng ở [README](./README.md).

---

## CDH-04-01: Thêm một dòng import icon, chunk chính to thêm 358KB, và `sideEffects: false` làm mọi icon phình ra bằng cả cột

### Tình huống

App quản lý kho nội bộ, webpack 5, `mode: 'production'`. Một PR thêm đúng một dòng:

```ts
import { Icon0042 } from 'bo-icon';
```

Chunk chính trước PR **812.440** byte, sau PR **1.179.049** byte — to thêm **366.609** byte, tức
358,0 KiB. Bundle analyzer chỉ gần trọn phần chênh ấy vào `bo-icon`.

`bo-icon` là bộ icon nội bộ, 1.200 icon, xuất bản dạng ESM, `package.json` **không** có trường
`sideEffects`. Hình dạng của nó:

```js
// bo-icon/index.js — barrel
import './dang-ky.js';
export { Icon0000 } from './icon/Icon0000.js';
// … 1.200 dòng như trên

// bo-icon/icon/Icon0042.js
import { taoIcon } from '../loi.js';
export const Icon0042 = taoIcon('Icon0042', 'M12.3 4.5L7.8 19.2c1.4…');

// bo-icon/dang-ky.js — chèn CSS dùng chung cho mọi icon
const the = document.createElement('style');
the.dataset.boIcon = '1';
the.textContent = '.bo-icon{width:1em;height:1em;fill:currentColor;vertical-align:-0.125em}';
document.head.appendChild(the);
```

Dựng lại trong một dự án tối thiểu chỉ có đúng dòng import ấy: **366.662** byte, gzip 108.498.
Cùng dự án ấy bỏ hẳn dòng import: **53** byte. Đếm trong file bundle ra **1.200** định danh
`Icon####`.

### Câu hỏi

`mode: 'production'` đã bật `usedExports` và terser. Vì sao 1.199 icon không ai dùng vẫn nằm
trong bundle? Vì sao thêm `"sideEffects": false` cắt bundle xuống 590 byte mà lại làm mọi icon
trên production hiện ra vuông 740×740 thay vì 16×16? Và vì sao khai
`"sideEffects": ["./dang-ky.js"]` — đúng cái file có tác dụng phụ — vẫn hỏng y như vậy?

### Thực sự đang xảy ra gì

Barrel không phải thủ phạm. Đo được: giữ nguyên barrel 1.201 dòng `export ... from`, chỉ đổi mỗi
module icon sang khai bằng object literal thuần, thì bundle từ 366.662 tụt xuống **406 byte** mà
không cần khai `sideEffects` gì cả — barrel ấy tree-shake sạch.

Thủ phạm là **hình dạng của biểu thức được gán**. Mỗi icon là kết quả một lời gọi hàm ở phạm vi
module: `taoIcon('Icon0042', '…')`. Bundler không chứng minh được một lời gọi hàm là thuần khiết
— `taoIcon` có thể ghi vào registry, có thể đụng `document` — nên nó phải giữ lời gọi, và giữ lời
gọi thì giữ luôn chuỗi path data đi kèm. Bộ icon thật nào cũng có hình dạng này.

Bốn biến thể dựng trên **đúng thư viện 1.200 icon ở trên** — cùng barrel 1.201 dòng, cùng
`dang-ky.js`, cùng webpack, cùng một dòng import — chỉ đổi thân biểu thức được gán:

| Thân của `export const IconXXXX =` | `sideEffects` | Byte | Số icon còn trong bundle |
|---|---|---|---|
| `taoIcon('IconXXXX', '…')` | (không khai) | **366.662** | 1.200 |
| `/*#__PURE__*/ taoIcon('IconXXXX', '…')` | (không khai) | 967 | 1 |
| `{ ten: 'IconXXXX', d: '…' }` | (không khai) | 406 | 0 |
| `taoIcon('IconXXXX', '…')` | `false` | 590 | 1 |

Dòng object literal ra 0 vì biểu thức thuần khiết tới mức bundler gấp được cả icon **đang dùng**
đi. Ba cách cùng chữa được, và chúng nói cho ta biết trường `sideEffects` làm gì: nó **không** dạy
bundler đọc mã. Nó chỉ là lời hứa của tác giả thư viện, cho phép webpack bỏ cả module đi mà
không cần đọc.

Con số 366.662 truy ra thế này. Dựng lại thư viện ở bốn cỡ, giữ nguyên mọi thứ khác, đo chunk:

| Số icon | 100 | 300 | 600 | 1.200 |
|---|---|---|---|---|
| Byte | 31.162 | 92.162 | 183.662 | 366.662 |

Hiệu chia cho hiệu số icon ra **305 byte mỗi icon** ở cả ba khoảng, và phần dư cũng không đổi:
100 × 305 + 662 = 31.162; 1.200 × 305 + 662 = 366.662.

Từ đó ra đúng con số app to thêm. Dự án tối thiểu không có dòng import nặng 53 byte, nên dòng
import ấy tốn 366.662 − 53 = **366.609** byte, và nó chia làm ba phần cộng đúng:

| Phần | Byte |
|---|---|
| 1.199 icon không ai dùng | 1.199 × 305 = **365.695** |
| icon thật sự dùng | 305 |
| `taoIcon` + `dang-ky.js` + phần nối | 662 − 53 = 609 |
| **cộng** | **366.609** |

1.199 icon thừa chiếm 99,75% chỗ app to thêm.

Còn chuyện `sideEffects: false` làm icon phình to. `dang-ky.js` có tác dụng phụ **thật**: nó chèn
`<style>` quy định `.bo-icon{width:1em;height:1em}`. Khai `false` là khai rằng cả gói không có
tác dụng phụ nào — webpack tin, bỏ luôn module ấy. Chuỗi `vertical-align:-0.125em` biến mất khỏi
bundle, và trong Chrome `document.querySelector('style[data-bo-icon]')` trả `null`.

Một `<svg viewBox="0 0 24 24">` không có width/height và không có CSS thì kéo giãn đúng bằng
chiều rộng khối chứa, rồi tỉ lệ 1:1 của viewBox làm nó vuông. Đo được: hộp 200/400/800px cho
svg 200/400/800px. Ở viewport 756px với `margin: 8px` mặc định của body, ra **740×740** thay vì
16×16. Triệu chứng không phải "bundle to" nữa mà là "layout vỡ", và nó chỉ hiện ở production.

Khai `["./dang-ky.js"]` không cứu được, vì nó vẫn ngầm khai rằng `index.js` **không** có tác dụng
phụ. Webpack thấy `index.js` sạch và chỉ có re-export, nên nó nối thẳng chỗ dùng tới
`icon/Icon0042.js` rồi bỏ hẳn `index.js` — bỏ cả dòng `import './dang-ky.js'` nằm trong đó. Đo
được 590 byte, không có CSS, đúng bằng trường hợp `false`.

### Cách chứng minh

**1. Đếm định danh trong file bundle, đừng tin tên chunk.** `grep -o 'Icon[0-9]\{4\}' main.js |
sort -u | wc -l` ra 1.200 là xong việc chẩn đoán: cả thư viện nằm trong đó. Bước này rẻ hơn mở
analyzer và không phụ thuộc cách analyzer quy byte cho module nào.

**2. Dựng lại ở một dự án tối thiểu.** Một file entry chỉ có đúng dòng import ấy, cùng phiên bản
webpack, cùng `mode: 'production'`. Ra 366.662 byte thì nguyên nhân nằm trong thư viện chứ không
phải ở cấu hình của app. Nếu dự án tối thiểu ra vài trăm byte mà app vẫn phình, đi tìm chỗ khác:
một `require` động, một `alias`, hay `mode` không phải `production`.

**3. Quét dốc theo số icon.** Sinh lại thư viện ở 100/300/600 icon rồi build lại từng cỡ. Đường
thẳng qua gốc cộng một hằng số nhỏ chứng minh chi phí tỉ lệ **với số module**, tức cả thư viện
vào bundle. Nếu đồ thị phẳng thì giả thuyết sai và byte đến từ chỗ khác.

**4. Kiểm bốn biến thể ở bảng trên.** Đây là bước phân định thật: nó tách "barrel" khỏi "lời gọi
không chứng minh được là thuần khiết". Đổi thân export sang object literal mà bundle tụt xuống
vài trăm byte thì barrel vô can.

**5. Sau khi sửa, kiểm tác dụng phụ còn sống không.** Mở trang production build, chạy
`document.querySelector('style[data-bo-icon]')`. Trả `null` là bản vá vừa cắt mất một thứ đang
chạy. Bước này bắt đúng cái mà cân bundle không bao giờ bắt được.

### Cách sửa

Sửa ở thư viện là sửa đúng chỗ. Chú thích `/*#__PURE__*/` vào từng lời gọi factory trong bước
build của `bo-icon` — đo được 967 byte, một icon, **và** `<style>` vẫn được chèn, vì không có lời
hứa `sideEffects` nào bị đem ra đánh đổi:

```js
// bước build của bo-icon sinh ra:
export const Icon0042 = /*#__PURE__*/ taoIcon('Icon0042', 'M12.3 4.5L7.8 19.2c1.4…');
```

Nếu không đụng được vào thư viện, khai `sideEffects` dạng **danh sách**, và danh sách phải có
`./index.js`:

```json
{ "sideEffects": ["./index.js", "./dang-ky.js"] }
```

Đo được 937 byte, gzip 583, giữ nguyên `<style>`. So với 366.662 byte ban đầu là còn **0,26%**.

Đường thứ ba, dùng được khi hai đường trên đều tắc: import theo đường dẫn con, nhưng phải tự gọi
phần tác dụng phụ ở chỗ khởi động app.

```ts
import 'bo-icon/dang-ky.js';        // một lần, ở entry
import { Icon0042 } from 'bo-icon/icon/Icon0042';
```

Đo được 937 byte và có CSS. Thiếu dòng đầu thì ra 590 byte và mất CSS — cùng một cái bẫy.

### Vì sao cách sửa hiển nhiên lại sai

**Thêm `"sideEffects": false` vào thư viện.** Cân bundle xác nhận ngay: 366.662 xuống 590 byte,
giảm 99,8%. Không phép kiểm nào trong CI kêu, vì `sideEffects` không phải thứ test đơn vị chạm
tới và bundle **nhỏ đi** thì không ai đi tìm hiểu thêm. Nó nói dối: `dang-ky.js` có tác dụng phụ
thật. Cái giá trả ở production, sau khi PR đã merge, dưới dạng một triệu chứng nhìn chẳng liên
quan gì tới bundle — icon vuông 740×740.

**Khai `["./dang-ky.js"]` cho đúng file có tác dụng phụ.** Có vẻ là bản vá cẩn thận của cách
trên, và nó vẫn hỏng: 590 byte, vẫn mất CSS. Lý do nằm ở vế ngầm — mọi file **không** trong danh
sách bị khai là sạch, kể cả `index.js`, mà `index.js` chính là nơi `import './dang-ky.js'` đang
đứng. Bỏ barrel là bỏ luôn dòng ấy.

**Chuyển hết sang import theo đường dẫn con rồi coi như xong.** Cắt được byte thật, nhưng vẫn mất
CSS, vì đường đi duy nhất tới `dang-ky.js` là qua barrel. Đo được 590 byte, không có `<style>` —
giống hệt hai cách trên. Khác biệt duy nhất: lần này không ai đổ lỗi cho trường `sideEffects` nên
sẽ mất lâu hơn để tìm ra.

### Đánh đổi

- `/*#__PURE__*/` là lời hứa của con người y như `sideEffects`, chỉ hẹp hơn: nó nói về **một lời
  gọi** chứ không phải cả gói. Gắn nhầm vào một factory thật sự có tác dụng phụ thì lỗi còn khó
  tìm hơn, vì phạm vi hẹp làm triệu chứng thưa và ngẫu nhiên.
- Danh sách `sideEffects` phải sửa lại mỗi khi thư viện thêm file có tác dụng phụ, và không có
  phép kiểm nào nhắc. Đây là nợ bảo trì, đổi lấy việc không phải đụng vào bước build.
- Import theo đường dẫn con khoá app vào bố cục thư mục nội bộ của thư viện; tác giả đổi
  `icon/X.js` thành `icons/X.js` ở bản minor là app gãy.
- Ở gzip, chỗ thừa chỉ còn 108.498 − 583 = 107.915 byte chứ không phải 366.609. Tỉ số nén
  khác nhau giữa hai bản nên phải nói rõ đang cân đại lượng nào; con số người dùng thật sự tải về
  là con số gzip.

### Câu đào sâu

- "Nếu bỏ hẳn barrel, mỗi icon một file, thì còn cần `sideEffects` nữa không?" Chỗ hay gãy: nghĩ
  barrel là nguyên nhân. Bỏ barrel chỉ đổi **đường đi** tới module; lời gọi factory ở phạm vi
  module vẫn ở đó, nên nếu app import 40 icon thì 40 module ấy vẫn vào bundle nguyên vẹn — đúng
  như mong muốn. Chỗ barrel thật sự gây hại là khi nó kéo theo module **không ai dùng**, và đó là
  hệ quả của việc bundler không bỏ được module chứ không phải của phép re-export.
- "Bundle nhỏ đi sau một PR thì có bao giờ là tin xấu không?" Chỗ hay gãy: coi cân bundle là phép
  kiểm đủ. Ở đây giảm 99,8% chính là dấu hiệu của sự cố. Phép kiểm đúng phải cặp đôi: một số đo
  kích thước và một khẳng định về hành vi còn sống — ví dụ một test dựng trang rồi đòi
  `style[data-bo-icon]` tồn tại.
- "Vì sao thư viện phát hành dạng CommonJS thì `sideEffects` không cứu được?" Chỗ hay gãy: nghĩ
  trường ấy là công tắc chung. Tối ưu bỏ module của webpack chạy trên đồ thị ESM tĩnh; với CJS,
  `exports.X = …` là phép gán lúc chạy nên không có gì để phân tích tĩnh. Cách duy nhất là dùng
  bản ESM của thư viện, hoặc import đường dẫn con trỏ thẳng vào file cần.

### Nối với

- `CDH-04-02` — cùng một lớp lỗi "cấu hình build nói dối về mã": ở đó chuỗi `NODE_ENV` không được
  thay, ở đây lời hứa `sideEffects` không đúng sự thật.
- `CDH-04-03` — cùng đo bằng một bản build thật, ngược chiều nhau: ở đây byte thừa nằm trong một
  chunk, ở đó byte thừa nằm rải ra nhiều chunk.
- Câu 87 và Câu 80 trong giáo án.

## CDH-04-02: Bản production render bảng 2.000 dòng trong 38ms, chậm hơn cả bản dev, và bundle chứa cả hai bản React

### Tình huống

App điều phối kho, React 18.3.1, webpack 5, `mode: 'production'`. Bảng 2.000 dòng, mỗi dòng ba ô
— 8.000 component một lượt mount. Đại lượng đo là `flushSync(() => root.render(<Bang n={2000} />))`:

| Bản | Byte chunk chính | Trung vị mount |
|---|---|---|
| Dev server (`mode: 'development'`) | 1.143.636 | 35,9ms |
| Production đang chạy | **441.397** | **38,1ms** |

Bản production **không nhanh hơn** bản dev — nó còn chậm hơn 2,2ms. File `main.js` đã minify, không xuống dòng, tên biến
một chữ cái — nhìn thì đúng là bản production. React DevTools mở lên báo đang chạy bản
**development**.

`webpack.config.js` có đoạn này, thêm từ một PR cần truyền `API_URL` vào bundle:

```js
mode: 'production',
optimization: { nodeEnv: false },
plugins: [new webpack.DefinePlugin({ 'process.env': JSON.stringify(process.env) })],
```

CI chạy `npm run build` và **không** đặt `NODE_ENV`.

### Câu hỏi

`mode: 'production'` vẫn đó và bundle vẫn được minify — vì sao React lại chạy bản development?
Vì sao 441.397 byte lớn hơn hẳn 139.882 byte của một bản build đúng, trong khi bản dev đầy đủ tới
1.143.636 byte? Và vì sao thêm `NODE_ENV=production` vào lệnh khởi động server không đổi được gì?

### Thực sự đang xảy ra gì

Entry của React là một nhánh rẽ được quyết định lúc **build**:

```js
// react/index.js, rút gọn
if (process.env.NODE_ENV === 'production') module.exports = require('./cjs/react.production.min.js');
else module.exports = require('./cjs/react.development.js');
```

`mode: 'production'` của webpack bình thường bật hai thứ khác nhau: minify, **và**
`optimization.nodeEnv: 'production'` — chính nó cài `DefinePlugin` thay chuỗi
`process.env.NODE_ENV` thành `"production"`. Dòng `nodeEnv: false` tắt vế thứ hai mà giữ nguyên
vế thứ nhất. Minify vẫn chạy, nên bundle **trông** đúng.

Vế `DefinePlugin` của PR kia thay khoá `process.env`, không phải `process.env.NODE_ENV`. Biểu
thức nằm nguyên trong file bundle, dạng này:

```
"production"!=={API_URL:"https://api.noi-bo.vn",PATH:"/usr/bin"}.NODE_ENV
```

Object literal ấy không có khoá `NODE_ENV` — CI không đặt biến này — nên phép tra ra `undefined`,
so với `"production"` là sai, và nhánh development thắng. Phép so diễn ra **lúc chạy**, trên một
object đã đóng băng vào file từ lúc build.

Vì đến lúc build webpack không quyết được nhánh nào, nó phải mang **cả hai** vào bundle. Đếm
trong `main.js`: chuỗi `Minified React error` (chỉ có ở bản production) xuất hiện 1 lần, chuỗi
`Each child in a list should have a unique` (chỉ có ở bản development) xuất hiện 2 lần. Đó là chỗ
301.515 byte chênh so với bản đúng đi ra — 441.397 so với 139.882, gấp 3,16 lần.

Còn vì sao bản dev đầy đủ (1.143.636 byte) lại **lớn hơn nhiều** bản hỏng này: nó không được
minify. Hai con số ấy đo hai thứ khác nhau, đừng xếp chúng lên cùng một trục.

Chi phí lúc chạy đến từ phần bookkeeping chỉ có trong bản development. Mỗi ô là trung vị của 9
lần mount 8.000 component, ba bản đo xen kẽ nhau trong cùng một phiên:

| | 1 | 2 | 3 | 4 | 5 | trung vị |
|---|---|---|---|---|---|---|
| bundleType 0 — build đúng | 21,6 | 19,7 | 20,2 | 20,9 | 20,8 | **20,8ms** |
| bundleType 1 — bản hỏng | 38,1 | 38,1 | 39,4 | 37,2 | 37,9 | **38,1ms** |
| bundleType 1 — `mode:'development'` | 35,7 | 35,0 | 38,1 | 35,9 | 36,0 | **35,9ms** |

Hai dòng `bundleType 1` nằm cạnh nhau, cách nhau 2,2ms, trong khi dòng `bundleType 0` cách cả hai
hơn 15ms. Đó là câu trả lời cho "vì sao production không nhanh hơn dev": chúng đang chạy **cùng
một bản** React.

Trung vị 38,1 so với 20,8 — chậm **1,83 lần**, tức mỗi component 4,8µs thay vì 2,6µs. Lấy hai đầu
của chính bảng trên thì tỉ số nằm giữa 1,72 và 2,00; đừng làm tròn thành "gấp đôi".

### Cách chứng minh

**1. Hỏi chính React nó là bản nào, đừng suy từ kích thước file.** React gọi `inject()` của
`__REACT_DEVTOOLS_GLOBAL_HOOK__` và truyền vào `bundleType`: `0` là production, `1` là
development. Đây đúng là chỗ React DevTools đọc. Không cài DevTools vẫn đo được — cài hook giả
**trước** thẻ script của bundle:

```html
<script>
  window.__tiem = null;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, renderers: new Map(), rendererInterfaces: new Map(),
    inject(r) { window.__tiem = { bundleType: r.bundleType, version: r.version }; return 1; },
    onCommitFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    checkDCE() {}, on() {}, off() {}, emit() {}, sub() { return () => {}; },
    getFiberRoots() { return new Set(); },
  };
</script>
<script src="/main.js"></script>
```

Đo được `{"bundleType":1,"version":"18.3.1"}` ở bản hỏng và `bundleType: 0` ở bản đúng.

**2. Grep chuỗi `NODE_ENV` trong bundle đã build.** Còn nó trong một file production là phép thay
đã không xảy ra:

```bash
grep -o '.\{40\}NODE_ENV.\{40\}' dist/main.js | head
```

**Quy tắc này chỉ đúng một chiều.** Không tìm thấy `NODE_ENV` **không** chứng minh nó đã thành
`"production"`: `mode: 'development'` cũng thay sạch chuỗi ấy, thành `"development"`. Đo được cả
bản build đúng lẫn bản `mode: 'development'` đều ra 0 kết quả. Grep chỉ bắt được đúng trường hợp
phép thay bị tắt. Bước 1 mới là phép kiểm hai chiều.

**3. Đếm dấu riêng của từng bản trong bundle.** `Minified React error` chỉ có ở bản production,
`Each child in a list should have a unique` chỉ có ở bản development. Có cả hai nghĩa là bundler
không quyết được nhánh và đã mang cả hai vào.

**4. Đo bằng `flushSync`, đừng đo bằng `requestAnimationFrame`.** Bọc `root.render` rồi chờ hai
nhịp rAF cho **33,3ms ở cả hai bản**, vì hai nhịp rAF ở 60Hz đã là 33ms và nuốt trọn chỗ chênh
15ms cần tìm. Kết luận "hai bản nhanh như nhau" rút ra từ dụng cụ ấy là kết luận về dụng cụ,
không phải về React. `flushSync` ép render chạy đồng bộ nên
`performance.now()` kẹp đúng phần việc cần đo.

**5. So ba bản build xen kẽ nhau trong cùng một phiên.** Chậm 1,83 lần chỉ có nghĩa khi cả ba số
đo cùng phần cứng, cùng phiên bản React và cùng mức tải máy. Đo bản đúng hôm nay rồi so với bản
hỏng đo hôm qua là so hai mức tải; đo trên máy dev rồi so với máy production là so hai CPU.

### Cách sửa

Bỏ `nodeEnv: false`, và khai `DefinePlugin` theo từng khoá cụ thể thay vì đổ cả `process.env`:

```js
mode: 'production',
plugins: [new webpack.DefinePlugin({
  'process.env.API_URL': JSON.stringify(process.env.API_URL ?? ''),
})],
```

Đo được **139.879** byte, không còn dấu của bản development, chuỗi `NODE_ENV` đã bị thay hết.
Chênh 3 byte so với 139.882 của một config `mode: 'production'` trần — dưới mức đáng đặt tên cho
một cơ chế. Khai từng khoá còn chặn được một tai nạn khác:
`JSON.stringify(process.env)` đổ **toàn bộ** biến môi trường của máy CI vào file JavaScript công
khai, kể cả token.

Thêm một phép kiểm chặn trong CI, chạy sau bước build:

```bash
grep -q 'Each child in a list should have a unique' dist/main.js \
  && { echo 'bundle chứa bản development của React'; exit 1; } || true
```

Nếu webpack config phải tự chọn `mode`, đọc từ một tham số CLI chứ đừng đọc từ `process.env`:
`webpack --mode production`. Biến môi trường vắng mặt thì im lặng rơi về `development`; tham số
CLI vắng mặt thì lệnh build hỏng ngay và người ta sửa.

### Vì sao cách sửa hiển nhiên lại sai

**Thêm `NODE_ENV=production` vào lệnh chạy server.** Đây là phản xạ đầu tiên và nó không đổi một
byte nào — theo đúng nghĩa đen: file `main.js` server gửi đi giống hệt nhau trong cả hai trường
hợp. Chạy lại đúng bundle ấy, ba cặp lượt, một nửa với server không đặt biến, một nửa với
`NODE_ENV=production node server.js`: cả sáu ra `bundleType 1`, trung vị 36,4–37,2ms so với
37,7–37,9ms — cùng nằm trong dải 37,2–39,4ms của chính bản hỏng ở bảng trên. Biến môi trường lúc
chạy sống trong tiến trình Node; chuỗi cần thay đã đông cứng trong file `.js` mà trình duyệt tải
về, và trình duyệt chưa bao giờ nhìn thấy `process` của server.

**Đặt `NODE_ENV=production` trong `.env` rồi build lại.** Gần đúng, nhưng chỉ đúng khi công cụ
thật sự đọc file đó ở bước build. Ở cấu hình trên, `optimization.nodeEnv: false` vẫn tắt phép
thay, nên biến có được nạp cũng không có ai dùng nó. Bản vá này hay "chạy được" trên máy người
sửa — nơi shell của họ tình cờ đã có `NODE_ENV` — rồi hỏng lại trên CI.

**Nâng cấu hình server, bật nén, thêm CDN.** Kích thước tải về giảm thật, mà 17,3ms mỗi lượt
mount vẫn còn nguyên: nó là thời gian CPU của trình duyệt chạy mã bookkeeping, không phải thời gian
truyền byte. Gzip không gỡ được nhánh development ra khỏi file.

### Đánh đổi

- Khai từng khoá trong `DefinePlugin` nghĩa là mỗi biến mới phải sửa config. Đổi lại không có
  biến nào rò vào bundle ngoài ý muốn.
- Phép kiểm CI grep theo chuỗi thông báo của React: nâng phiên bản React có thể đổi chuỗi ấy và
  phép kiểm lặng lẽ luôn xanh. Phải gắn kèm phiên bản React vào cùng chỗ và soi lại khi nâng.
- `bundleType` là API nội bộ của React, không có gì bảo đảm bền qua các bản lớn. Dùng để chẩn
  đoán thì tốt, dựng thành cổng chặn merge thì phải chấp nhận nó có ngày đổi.

### Câu đào sâu

- "Bundler nào cũng tự thay `process.env.NODE_ENV` chứ?" Chỗ hay gãy: đem thói quen của webpack
  sang công cụ khác. Đo được với esbuild: `minify: true` ra 142.750 byte và bản **production**;
  `minify: false` ra 1.060.294 byte và bản **development** — esbuild buộc mặc định ấy vào cờ
  minify, không vào một trường `mode`. Tắt minify để dễ đọc stack trace ở staging là lặng lẽ đổi
  sang bản dev của React.
- "Thêm `DefinePlugin({ 'process.env': … })` vào một config `mode: 'production'` bình thường thì
  có hỏng không?" Chỗ hay gãy: đoán là có, vì khoá rộng hơn. Đo được: **không** — 139.896 byte
  và `bundleType 0`, và thời gian mount không tách được khỏi bản đúng. Phép thay riêng cho
  `process.env.NODE_ENV` mà `mode: 'production'` cài vẫn thắng vì nó khớp biểu thức dài hơn. Sự
  cố ở đây cần **cả hai** vế: khoá rộng, và `nodeEnv: false`.
- "Bundle to gấp ba thì phần chậm đến từ việc tải 301KB hay từ việc chạy nó?" Chỗ hay gãy: gộp
  hai chi phí làm một. Tách được: phép đo 37,0 so với 20,0ms bắt đầu **sau** khi script đã tải và
  đã chạy xong, nên nó chỉ chứa chi phí CPU lúc render. Chi phí tải và parse 301KB là một khoản
  riêng, cộng thêm chứ không thay thế.

### Nối với

- `CDH-04-01` — cùng lớp lỗi "cấu hình build nói dối về mã", và cùng cách chứng minh: grep chuỗi
  trong file bundle đã build thay vì đọc config.
- `CDH-01-01` — chỗ đối chiếu khi bảng render chậm mà bundle đã đúng bản production; ở đó nguyên
  nhân nằm trong cây React chứ không nằm ở bước build.
- Câu 80 và Câu 87 trong giáo án.

## CDH-04-03: Tách 12 route xong, chunk lớn nhất còn 1/7,6 mà tổng byte mỗi phiên tăng 50,6%

### Tình huống

App quản trị nội bộ, 12 route, webpack 5, `mode: 'production'`. Trước khi tách, một file duy
nhất **218.692** byte. Một PR đổi 12 route sang `import()` động, không đụng vào
`optimization.splitChunks`:

```ts
const bang = {
  0: () => import('./route0'),
  1: () => import('./route1'),
  // … 12 route
};
```

Kết quả đúng như mong đợi ở lượt vào đầu tiên: `main.js` còn **3.063** byte, chunk route nặng
nhất **28.793** byte. Người dùng vào thẳng một route chỉ tải 27.964 byte thay vì 218.692.

Nhưng log CDN báo **tổng byte JS mỗi phiên tăng**. Cộng cả 12 chunk cộng `main.js`:
**329.307** byte, so với 218.692 byte của bản gộp — **hơn 110.615 byte, tăng 50,6%**. Ai đi qua
đủ 12 route trong một phiên thì tải nhiều hơn hẳn lúc chưa tách.

`thu-vien-chung` có 40 module tiện ích, mỗi module vài trăm byte, và 12 route dùng chồng lấn nhau
— module ít được dùng nhất có 4 route gọi, nhiều nhất có 12.

### Câu hỏi

Không dòng mã ứng dụng nào được thêm, vậy 110.615 byte ở đâu ra? Vì sao webpack không tự tách
`thu-vien-chung` thành một chunk riêng như nó vẫn làm với `node_modules`? Và vì sao hạ
`splitChunks.minSize` xuống 0 làm tổng byte giảm còn 242.660 mà route đầu tiên lại **chậm gấp
3,8 lần**?

### Thực sự đang xảy ra gì

`splitChunks` mặc định của webpack 5 có `minSize: 20000`. Một nhóm module dùng chung chỉ được
tách ra chunk riêng khi nhóm ấy **từ 20.000 byte trở lên**. `thu-vien-chung` gom lại chỉ
**13.003** byte — dưới ngưỡng — nên webpack không tách, và mỗi chunk route mang theo một bản sao
của đúng những module nó dùng.

Cộng 12 chunk route: bản có nhân bản **326.244** byte, bản đã gom chung **219.720** byte. Chênh
**106.524** byte chính là phần `thu-vien-chung` bị chép đi chép lại, trung bình 8.877 byte mỗi
chunk route. Đếm ở đầu kia khớp: tổng số lượt "module này được route kia dùng" là **330**, chia
cho 40 module ra **8,25 route mỗi module** — tức 68,8% thư viện nằm trong một chunk route trung
bình, và 8.877 / 13.003 = 68,3%. Hai đường tính độc lập gặp nhau.

Thu về một chunk thì 330 bản sao còn 40, và tổng còn **236.092** byte. So với 329.307 là bớt
93.215 byte:

| | gộp một bundle | tách, mặc định | tách, gom chunk chung |
|---|---|---|---|
| Tổng byte cả 12 route | 218.692 | **329.307** | 236.092 |
| Số file | 1 | 13 | 14 |
| Route đầu tiên tải (kèm `main.js`) | 218.692 | 27.964 | 34.494 |

Chú ý cột cuối: **236.092 vẫn nhiều hơn 218.692**, dư 17.400 byte tức 8,0%. Chia nhỏ không bao
giờ về lại được số byte của bản gộp — mỗi chunk có vỏ bọc riêng và mất phần scope hoisting vắt
qua ranh giới chunk. Cái đổi được là 218.692 xuống 34.494 ở lượt vào đầu tiên, và đó mới là lý do
không ai rollback PR này.

Còn `minSize: 0`. Hạ ngưỡng thì **mọi** nhóm module dùng chung thành chunk riêng, mà "nhóm" ở đây
là theo **tập route cùng dùng** — 40 module chia thành mười mấy tập khác nhau. Ra 52 file, trong
đó **39 file dưới 2.000 byte**, trung vị **415** byte. Tổng byte giảm thật, xuống 242.660, vì hết
nhân bản.

Cái giá nằm ở số lượt đi về. Đo trên HTTP/1.1, server trễ 40ms mỗi request, mỗi lượt một Chrome
mới vào thẳng route 0:

| Cấu hình | File phải tải | Byte | Đỉnh đồng thời đếm ở server | ms |
|---|---|---|---|---|
| mặc định | 1 | 24.901 | 1 | 48,0 · 48,7 · 49,7 |
| `minSize: 0` | **21** | 26.738 | **6** | 194,6 · 183,6 · 179,9 |
| gom chunk chung | 2 | 31.125 | 2 | 49,4 · 45,2 · 49,7 |

Hai cột giữa **không** kể `main.js` — nó đã nằm trong bộ nhớ trước khi route khởi động, nên
24.901 ở đây cộng 3.063 của `main.js` mới ra 27.964 của bảng byte phía trên. Cột ms đo từ lúc gọi
`import()` tới lúc module route chạy xong, ba lượt liệt kê đủ.

Đỉnh 6 là trần kết nối của `CDH-03-01`, đo ở phía server chứ không suy từ Network panel. 21 file
chia cho 6 chỗ ra ⌈21/6⌉ = **4 lượt đi về**, và 183,6 / 4 = 45,9ms mỗi lượt — khớp với 48,7ms đo
được của trường hợp một file. Trung vị 183,6 so với 48,7 là chậm **3,77 lần**; lấy hai đầu dải
thì 3,6–4,1 lần.

Chậm vì đi về chứ không vì byte: hạ độ trễ server xuống 0 thì cùng 21 file ấy chỉ còn 16,2–25,8ms,
so với 8,0–11,5ms của một file. Byte chỉ chênh 1.837.

### Cách chứng minh

**1. Cộng byte theo hành trình, đừng nhìn chunk lớn nhất.** Chỉ số hay dán lên dashboard là chunk
lớn nhất, và nó đúng: 218.692 xuống 28.793, bớt 86,8%. Đại lượng cần đo là tổng byte một phiên
tải: liệt kê file trong `dist/`, cộng lại, so với bản trước. 329.307 so với 218.692 là xong.

**2. Đếm bản sao, đừng đoán.** Grep một chuỗi chỉ có trong thư viện chung qua toàn bộ chunk:

```bash
grep -l 'chuoi-chi-co-trong-mot-module-chung' dist/*.js | wc -l
```

Số đếm ra phải bằng **số route dùng module ấy**, không phải 12 — chọn một module có 8 route dùng
thì đo được 8 file chứa nó ở bản mặc định và **1** ở bản đã gom chunk chung. Bước này phân định
"nhân bản" với "code mới": chỉ 1 file chứa nó ngay từ bản mặc định thì 110.615 byte đến từ chỗ
khác.

**3. So tổng chunk route giữa hai cấu hình build.** Build lại với một `cacheGroup` gom thư viện
chung, rồi cộng riêng 12 chunk route: 326.244 so với 219.720. Hiệu 106.524 byte là lượng bị nhân
bản, đo trực tiếp chứ không suy ra từ hiệu của hai tổng.

**4. Đếm số route dùng mỗi module, nhân lên, đối chiếu.** 330 lượt dùng trên 40 module ra 8,25
route mỗi module; 8.877 / 13.003 ra 68,3%; 8,25 / 12 ra 68,8%. Hai cách tính đi từ hai dữ liệu
khác nhau — một từ đồ thị phụ thuộc, một từ byte trên đĩa. Chúng gặp nhau thì mô hình đúng.

**5. Đo số file và đỉnh đồng thời ở phía server, mỗi lượt một trình duyệt sạch.** Đây là chỗ dễ
sai nhất. Đo bằng cách bấm lần lượt qua 12 route trong **một** tab thì route 0 hiện 21 file, route
1 chỉ 12, route 2 chỉ 9, còn lại 1 — vì các chunk chung đã nằm trong bộ nhớ. Con số ấy trả lời
câu hỏi khác ("một phiên tốn bao nhiêu"), không trả lời "vào thẳng route này tốn bao nhiêu". Đỉnh
đồng thời cũng phải đếm ở server: Network panel vẽ các thanh trông như song song cả khi chúng
đang xếp hàng.

### Cách sửa

Khai một `cacheGroup` riêng cho thư viện dùng chung, `minSize: 0` **chỉ trong nhóm đó**, và đặt
tên cố định để nó cache được qua các lần deploy:

```js
optimization: {
  splitChunks: {
    cacheGroups: {
      chung: {
        test: /node_modules[\\/]thu-vien-chung/,
        name: 'chung', chunks: 'all', minSize: 0, minChunks: 2,
      },
    },
  },
},
```

Đo được: 14 file, tổng 236.092 byte, route đầu tiên 2 file / 31.125 byte / 45,2–49,7ms — bằng
đúng cấu hình mặc định về thời gian, mà bớt 93.215 byte cho cả hành trình.

`minSize: 0` là dòng làm việc, không phải `test` hay `name`. Bỏ nó đi mà giữ nguyên phần còn lại:
13 file, **329.307** byte, không có chunk `chung` nào — vì `minSize` rơi về mặc định 20.000, và
13.003 vẫn dưới ngưỡng ấy.

Nếu có nhiều thư viện chung, gom chúng vào **một vài** nhóm đặt tên chứ đừng để webpack tự chia
theo tập route. Ngưỡng nên đặt là `maxAsyncRequests`: giữ số file mỗi route ở mức đi hết trong
một lượt kết nối, tức không quá 6 trên HTTP/1.1.

### Vì sao cách sửa hiển nhiên lại sai

**Hạ `minSize` xuống 0 cho toàn cục.** Đây là bản vá trông đúng nhất: nó chữa hẳn chuyện nhân
bản, và chỉ số byte xanh — tổng 242.660, thấp hơn cấu hình mặc định 86.647 byte, không có cảnh
báo nào. Cái nó đánh đổi không nằm trong bất kỳ số đo byte nào: route đầu tiên đi từ 1 file lên
21 file, đụng đúng trần 6 kết nối của `CDH-03-01`, và chậm 3,77 lần. Với 39 file dưới 2.000 byte,
phần lớn thời gian của người dùng là chờ lượt kết nối chứ không phải chờ byte. Nó cũng không phải
cấu hình byte thấp nhất — bản gom chunk chung còn thấp hơn nó 6.568 byte.

**Bật HTTP/2 rồi giữ nguyên 52 chunk.** Gỡ được trần 6 thật, và đây là chỗ phải cẩn thận: nó đổi
chế độ hỏng chứ không xoá. 21 request phát cùng một lúc là đúng điều kiện sinh ra `CDH-03-10`.
Bản vá này cũng không nằm trong tay frontend ở phần lớn tổ chức.

**Quay lại một bundle gộp.** Tổng byte về 218.692, thấp nhất trong mọi cấu hình, nên nhìn bảng số
thì đây có vẻ là lựa chọn đúng. Nó đổi lấy việc mọi người dùng tải 218.692 byte ở lượt vào đầu
tiên thay vì 34.494 — gấp 6,3 lần — và chỉ số ấy mới là thứ người dùng cảm thấy.

**Gộp 12 route thành 3 chunk cho "ít file đi".** Giảm nhân bản một phần vì các route trong cùng
chunk chia sẻ với nhau, nhưng route nào cũng kéo theo mã của ba route. Nó là lựa chọn được, không
phải bản vá — và phải đo lại cả hai cột, byte một phiên và byte lượt vào đầu.

### Đánh đổi

- Gom thư viện chung vào một chunk làm mỗi route tải cả phần nó không dùng: route 0 đi từ 24.901
  lên 31.125 byte, dư 6.224. Đổi lại bớt 93.215 byte cho cả hành trình. Đổi này chỉ có lời khi
  người dùng thật sự đi qua nhiều route — với trang landing một route thì nó lỗ.
- Chunk chung đặt tên cố định thì cache được qua deploy, nhưng sửa **một** module trong đó là đổi
  hash của cả chunk 13.003 byte.
- Chia nhỏ luôn phải trả phần vỏ: 236.092 so với 218.692, dư 8,0% và không lấy lại được.
- Trần "không quá 6 file mỗi route" gắn chặt vào HTTP/1.1. Hạ tầng lên h2 thì con số ấy hết nghĩa
  và phải tính lại từ đầu bằng số đo mới.

### Câu đào sâu

- "Tổng byte giảm mà trang chậm đi — số nào sai?" Chỗ hay gãy: coi tổng byte là đại lượng đích.
  Không số nào sai: 242.660 thật sự nhỏ hơn 329.307, và 183,6ms thật sự chậm hơn 48,7ms. Chúng đo
  hai chi phí khác nhau — byte truyền và số lượt đi về — và ở kích thước vài trăm byte mỗi file
  thì lượt đi về áp đảo. Bằng chứng tách được: hạ độ trễ server về 0 thì chênh lệch tụt từ
  134,9ms (183,6 so với 48,7) xuống 14,6ms (trung vị 23,0 so với 8,4).
- "Vì sao webpack mặc định để `minSize` tận 20.000?" Chỗ hay gãy: đọc thành "webpack chọn sai số".
  Ngưỡng ấy chính là phép đổi giữa hai chi phí ở trên: dưới 20KB thì một request riêng thường đắt
  hơn phần byte nhân bản tiết kiệm được. Con số đúng cho một app cụ thể phụ thuộc RTT thật và
  giao thức thật, nên nó phải đến từ một phép đo như bảng ba dòng ở trên.
- "Đo trong một tab, bấm lần lượt qua 12 route, thì thấy gì?" Chỗ hay gãy: tưởng đó là phép đo
  cùng đại lượng. Đo được 21, 12, 9 rồi 1 file cho các route sau — con số này đúng cho câu hỏi
  "một phiên tốn bao nhiêu" và sai cho câu hỏi "vào thẳng route này tốn bao nhiêu". Người dùng đến
  từ link ngoài luôn ở trường hợp thứ hai.

### Nối với

- `CDH-03-01` — trần 6 kết nối trên HTTP/1.1; ở đó nó là thứ gây nghẽn, ở đây nó là ràng buộc
  quyết định số chunk tối đa cho mỗi route. Đỉnh 6 trong bảng đo là chính nó.
- `CDH-03-10` — chế độ hỏng kế tiếp nếu gỡ trần 6 bằng HTTP/2 mà giữ 52 chunk.
- `CDH-04-01` — cùng đo bằng một bản build thật, ngược chiều nhau: ở đó byte thừa dồn trong một
  chunk, ở đây byte thừa rải ra nhiều chunk.
- Câu 88 và Câu 93 trong giáo án.

## CDH-04-04: LCP 3,28 giây vì ảnh hero mang `loading="lazy"`, và bỏ `lazy` khỏi cả 41 ảnh đẩy LCP lên 4,28 giây

### Tình huống

Trang thư viện ảnh nội bộ. Trên cùng là một ảnh hero, dưới màn hình là lưới 40 ảnh thu nhỏ. Ảnh
hero **43.358** byte; mỗi ảnh thu nhỏ **20.590** byte, cả lưới **823.600** byte. Server trả ngay
từ bộ nhớ — toàn bộ thời gian nằm ở đường truyền. Một PR dọn dẹp thêm `loading="lazy"` cho **mọi**
thẻ `img`, kể cả hero:

```html
<link rel="stylesheet" href="/app.css">
<img id="hero" class="hero" src="/anh/hero.png" width="390" height="520" loading="lazy">
<!-- 2.600px nội dung -->
<div class="luoi"><img class="thumb" src="/anh/t0.png" loading="lazy"> … 40 ảnh</div>
```

Đo trên hồ sơ di động — 50.000 byte/s, RTT 400ms, CPU ×4, viewport 390×844, file CSS chặn render
về sau 600ms — ba lượt, mỗi lượt một Chrome sạch. LCP lấy bằng `PerformanceObserver`, phần tử LCP
xác nhận là `#hero` ở mọi lượt:

| | LCP | hero phát request | hero tải mất | số ảnh thu nhỏ được tải |
|---|---|---|---|---|
| Có `lazy` ở hero | **3.276 · 3.272 · 3.288** | 1.091 · 1.092 · 1.111 | 2.179 · 2.173 · 2.168 | 2 / 40 |
| Bỏ `lazy` ở hero | 2.340 · 2.348 · 2.352 | 448 · 460 · 451 | 1.885 · 1.880 · 1.881 | 2 / 40 |

### Câu hỏi

Ảnh chỉ 43KB và server không chậm, vậy 928ms chênh lệch LCP đi đâu? Vì sao request của ảnh hero
đi muộn 641ms chỉ vì một thuộc tính, trong khi cùng thẻ `img` ấy bỏ `lazy` thì phát lúc 451ms
bất kể CSS về sớm hay muộn? Và vì sao bỏ `lazy` khỏi cả 41 ảnh lại đẩy LCP lên 4,28 giây — tệ
hơn cả lúc chưa sửa?

### Thực sự đang xảy ra gì

Trình duyệt có hai đường phát request cho một ảnh, và `loading="lazy"` chuyển ảnh từ đường nhanh
sang đường chậm.

Đường nhanh là **preload scanner**: một bộ quét chạy trên byte HTML thô, trước cả khi cây DOM
dựng xong và trước khi CSS về. Nó thấy `src` là phát request ngay. Đo được: bỏ `lazy` thì hero
phát lúc 448–460ms và con số ấy **không đổi** khi độ trễ của CSS chặn render đổi từ 0 lên
1.200ms.

Đường chậm là đường của `lazy`: trình duyệt phải biết ảnh nằm cách viewport bao xa mới quyết
được có tải hay không, mà muốn biết thì phải có bố cục, mà muốn có bố cục thì phải có CSS chặn
render. Ba mốc độ trễ CSS, mỗi mốc ba lượt:

| CSS chặn render trễ | hero có `lazy` phát lúc | hero không `lazy` phát lúc |
|---|---|---|
| 0ms | 873 · 876 · 877 | 436 · 450 · 463 |
| 600ms | 1.091 · 1.092 · 1.111 | 448 · 451 · 460 |
| 1.200ms | 1.700 · 1.708 · 1.717 | 445 · 454 · 460 |

Cột trái bám theo chuỗi chặn render, cột phải đứng yên. Tính theo trung vị: từ 600 lên 1.200ms,
cột trái cộng thêm 616ms cho 600ms trễ thêm — bám gần như một đổi một. Từ 0 lên 600ms chỉ cộng
216ms, vì ở mốc 0 đường tới hạn không phải CSS mà là dựng DOM và chạy lượt bố cục đầu dưới CPU
×4: 876ms là sàn, không phải một đại lượng tỉ lệ.

928ms chênh LCP tách được làm hai phần, cộng lại đúng:

- **641ms** phát muộn hơn: 1.092 so với 451.
- **292ms** tải lâu hơn: 2.173 so với 1.881. Vì hero khởi hành lúc 1.092ms, đúng lúc hai ảnh thu
  nhỏ cũng khởi hành, nên nó phải chia đường truyền ngay từ đầu; ở bản không `lazy` nó có riêng
  đường truyền suốt 670ms đầu.

641 + 292 = 933ms, so với 928ms đo được — lệch 5ms, dưới mức phân giải của phép đo.

Còn cái bẫy. Bỏ `lazy` khỏi **cả 41 ảnh**: hero vẫn phát đúng giờ, mà LCP lên **4.280 · 4.284 ·
4.264ms**.

| | LCP | hero phát | hero tải mất | ảnh thu nhỏ được tải |
|---|---|---|---|---|
| Bỏ `lazy` ở mọi ảnh | **4.280 · 4.284 · 4.264** | 462 · 458 · 447 | 3.811 · 3.807 · 3.809 | **40 / 40** |

Hero phát lúc 458ms, chênh 7ms so với bản đúng — tức bản vá đã làm đúng phần nó định làm. Toàn
bộ 1.932ms tệ đi nằm ở chỗ **tải lâu hơn**: 3.809 so với 1.881, chênh 1.928ms. Quy ra băng thông
hiệu dụng mà riêng ảnh hero nhận được: 43.358 / 1,881 = **23.050** byte/s, so với 43.358 / 3,809
= **11.383** byte/s — còn 49,4%. 40 ảnh thu nhỏ kéo thêm 40 × 20.590 = 823.600 byte vào cùng một
đường 50.000 byte/s, và hero chỉ còn một phần trong đó; cách chúng chia nhau chỗ là chuyện của
`CDH-03-01`.

### Cách chứng minh

**1. Xác nhận phần tử LCP trước khi đọc con số LCP.** Bố cục khác đi thì phần tử LCP có thể là
ảnh thu nhỏ đầu tiên chứ không phải hero — hero rộng hơn viewport bị cắt còn phần nhìn thấy, lưới
xếp bốn cột thì ô đầu lọt lên trên màn hình — và mọi kết luận rút ra khi ấy đều nói về nhầm ảnh.

```ts
new PerformanceObserver((ds: PerformanceObserverEntryList) => {
  for (const e of ds.getEntries() as LargestContentfulPaint[])
    console.log(Math.round(e.startTime), e.element?.id, e.url, Math.round(e.size));
}).observe({ type: 'largest-contentful-paint', buffered: true });
```

`buffered: true` là bắt buộc — LCP bắn sớm, observer đăng ký muộn sẽ không thấy gì và con số ra 0.

**2. Đọc thời điểm **phát** request, đừng đọc thời gian tải.** Hai đại lượng khác nhau và chỉ đại
lượng thứ nhất phân biệt được `lazy` với không `lazy`. Ở bảng trên, thời gian tải của hai cấu
hình gần bằng nhau (2.173 so với 1.881) trong khi thời điểm phát chênh 641ms. Nhìn cột "Time"
trong Network panel thì thấy hai con số gần nhau và kết luận ngược.

**3. Đổi độ trễ của CSS chặn render rồi đo lại.** Đây là phép thử nhân quả: nếu `lazy` thật sự
chờ bố cục thì thời điểm phát phải **bám theo** CSS, còn bản không `lazy` phải đứng yên. Bảng ba
mốc ở trên cho đúng hình đó. Không bám theo thì giả thuyết sai và phải đi tìm chỗ khác.

**4. Đếm số ảnh thật sự được tải.** Trong Network panel, lọc `Img`. Ở bản đúng: 2 trên 40 ảnh thu
nhỏ. Ở bản bỏ `lazy` toàn bộ: 40 trên 40. Con số này là cách duy nhất tách "hero phát muộn" khỏi
"hero bị tranh băng thông" — hai chế độ hỏng có cùng triệu chứng LCP cao.

**5. Chạy ba lượt, mỗi lượt một hồ sơ trình duyệt sạch.** Ảnh nằm trong cache HTTP là mọi số đo
vô nghĩa. Ba lượt ở đây chênh nhau dưới 20ms ở cả bốn cấu hình; nếu ba lượt chênh nhau hàng trăm
ms thì cache hoặc throttling chưa được đặt lại giữa các lượt.

### Cách sửa

Ảnh LCP không bao giờ mang `loading="lazy"`. Bỏ thuộc tính ấy **chỉ ở hero**, giữ nguyên ở 40 ảnh
dưới màn hình:

```html
<img id="hero" class="hero" src="/anh/hero.png" width="390" height="520" fetchpriority="high">
<div class="luoi"><img class="thumb" src="/anh/t0.png" loading="lazy"> …</div>
```

Đo được LCP 2.340 · 2.348 · 2.352ms, hero phát lúc 448–460ms, vẫn chỉ 2 trên 40 ảnh thu nhỏ được
tải. So với 3.276ms ban đầu là bớt **928ms**.

Về `fetchpriority="high"`: đo được 2.364 · 2.264 · 2.248ms. Trung vị nhích 84ms so với bản chỉ bỏ
`lazy`, nhưng hai dải số **chồng lên nhau** (2.248–2.364 so với 2.340–2.352), nên trên trang này
không tách được phần lợi của nó khỏi nhiễu đo. Giữ lại vì nó đúng về nguyên tắc và không tốn gì,
nhưng đừng ghi vào báo cáo như một khoản tiết kiệm đã đo được. Nó chỉ tách ra khỏi nhiễu khi có
nhiều request cùng tranh nhau ngay từ đầu.

Chặn lỗi tái diễn bằng một phép kiểm trên HTML đã dựng, chứ không bằng quy ước trong code review:
ảnh đầu tiên trong `<body>` không được có `loading="lazy"`.

### Vì sao cách sửa hiển nhiên lại sai

**Bỏ `loading="lazy"` khỏi mọi ảnh.** Trông như bản vá tổng quát của cùng một lỗi, và nó chữa
đúng phần đã hỏng — hero phát lúc 458ms, chênh 7ms so với bản đúng. Rồi 40 ảnh dưới màn hình,
823.600 byte, cùng khởi hành với hero và ăn mất hơn một nửa băng thông hiệu dụng của nó. LCP ra
**4.280ms**: tệ hơn bản đúng 1.932ms, và tệ hơn cả bản chưa sửa 1.004ms. Bản vá này đặc biệt khó
bắt vì mọi phép kiểm "hero có `lazy` không" đều xanh.

**Nén ảnh hero nhỏ hơn nữa.** Ảnh đã 43KB; giảm còn 20KB tiết kiệm phần tải, không đụng tới 641ms
phát muộn, mà 641ms mới là hơn hai phần ba chỗ chênh. Đây là lý do phải đọc thời điểm phát trước
khi tối ưu.

**Thêm `<link rel="preload">` cho ảnh hero mà giữ nguyên `lazy`.** Có cứu được, vì preload đi qua
preload scanner. Nhưng nó để lại một thẻ `img` mang `lazy` mâu thuẫn với một thẻ `link` nói
"tải ngay", và người sửa sau sẽ tin thẻ nào cũng được. Nó còn kéo theo đúng cái bẫy của
`CDH-04-05` nếu `as` khai sai. Bỏ `lazy` rẻ hơn và không thêm chỗ để sai.

**Dời `<link rel="stylesheet">` xuống cuối body cho hết chặn render.** Bố cục tính sớm hơn nên
request `lazy` đi sớm hơn thật — đo ở mốc CSS trễ 0ms thì hero phát lúc 876ms thay vì 1.092ms.
Vẫn muộn hơn 425ms so với bỏ `lazy`, vì sàn 876ms là chi phí dựng DOM và lượt bố cục đầu chứ
không phải chi phí của CSS. Đổi lại trang nháy nội dung chưa có style.

### Đánh đổi

- Bỏ `lazy` ở hero là đánh đổi có lợi một chiều ở trang này, nhưng nó chỉ đúng khi biết chắc ảnh
  nào là LCP. Trang có hero đổi theo A/B test hoặc theo kích thước màn hình thì "ảnh đầu tiên"
  không còn là ảnh LCP, và phép kiểm trong CI sẽ giữ đúng một quy ước đã sai.
- `fetchpriority="high"` là tài nguyên có hạn: đánh dấu nhiều thứ là ưu tiên cao thì không thứ
  nào được ưu tiên. Ở đây phần lợi chưa tách được khỏi nhiễu, nên đừng lấy nó làm lý do dán thêm
  thuộc tính này lên các ảnh khác.
- Giữ `lazy` cho 40 ảnh thu nhỏ đổi LCP lấy trải nghiệm cuộn: người cuộn nhanh sẽ thấy ô trống.
  Muốn cả hai thì phải đặt chỗ sẵn bằng `width`/`height` và một nền giữ chỗ.

### Câu đào sâu

- "`loading="lazy"` có nghĩa là ảnh ngoài màn hình thì không tải, đúng không?" Chỗ hay gãy: coi nó
  là công tắc nhị phân. Đo được trên cùng trang ấy: mạng 5MB/s RTT 20ms thì **0 trên 40** ảnh thu
  nhỏ được tải; mạng 50KB/s RTT 400ms thì **2 trên 40**. Ngưỡng khoảng cách của trình duyệt **nới
  rộng ra khi mạng chậm**, để bù độ trễ. Hệ quả thực tế: không tái hiện được hành vi `lazy` trên
  đường truyền của máy dev, và một phép kiểm đếm số ảnh tải về sẽ cho kết quả khác nhau giữa CI
  và máy thật.
- "LCP đo được 2,3 giây mà người dùng vẫn kêu chậm thì đọc tiếp chỗ nào?" Chỗ hay gãy: dừng ở
  con số LCP. Tách LCP thành ba khúc bằng chính các mốc ở trên: phát request lúc nào, tải mất bao
  lâu, và vẽ lúc nào. Ở bảng đo này khúc "tải" chiếm 1.881 trên 2.348ms; ảnh nhỏ đi sẽ giúp.
  Ở bản có `lazy` thì khúc "phát muộn" chiếm 641ms và nén ảnh không giúp gì.
- "Vì sao thêm `lazy` cho ảnh hero lại là thay đổi *duy nhất* mà LCP vẫn tệ đi đúng 928ms, trong
  khi kích thước file không đổi?" Chỗ hay gãy: nghĩ LCP là hàm của byte. LCP là mốc thời gian của
  lần vẽ cuối cùng cho phần tử lớn nhất, nên nó cộng cả quãng **trước khi** byte đầu tiên rời
  server. Thuộc tính này không đổi byte nào, nó đổi thời điểm bắt đầu.

### Nối với

- `CDH-04-05` — cùng chỗ trong chuỗi tải: ở đây một thuộc tính làm request đi muộn, ở đó một thẻ
  `preload` sai làm cùng một file đi hai lần.
- `CDH-03-10` — cái bẫy của câu này chính là tình huống của câu kia: 40 ảnh cùng phát một lúc.
- `CDH-03-01` — cách 41 request chia nhau đường truyền; phần băng thông hiệu dụng của hero giảm
  một nửa là hệ quả trực tiếp của trần kết nối ở đó.
- Câu 85, Câu 86, Câu 89 và Câu 93 trong giáo án.

## CDH-04-05: Thêm `preload` cho font, Network hiện hai dòng cùng một file, và font tới muộn hơn cả lúc chưa preload

### Tình huống

Bảng điều phối kho, font riêng **138.848** byte, nạp qua `@font-face` trong file CSS chặn render.
Một PR thêm preload cho font để nó đi sớm:

```html
<link rel="preload" href="/kho.ttf" as="font">
<link rel="stylesheet" href="/app.css">
```

```css
@font-face { font-family: Kho; src: url('/kho.ttf') format('truetype'); font-display: swap; }
```

Network panel hiện **hai dòng** `kho.ttf`, cả hai đều ghi 139.148 byte. Access log của server cũng
ghi hai lượt. Console có cảnh báo, nguyên văn:

```
A preload for 'http://kho.noi-bo.vn/kho.ttf' is found, but is not used because the request
credentials mode does not match. Consider taking a look at crossorigin attribute.
```

Font ở đây đi qua một middleware đặt `Cache-Control: no-store` cho mọi response.

Đo trên hồ sơ 50.000 byte/s, RTT 400ms, ba lượt mỗi cấu hình, lấy `document.fonts.ready`:

| | Dòng ở Network | Server nhận | `fonts.ready` |
|---|---|---|---|
| Có preload thiếu `crossorigin` | **2** | **2** | **6.431 · 6.423 · 6.429** |
| Preload đúng (`as="font" crossorigin`) | 1 | 1 | 3.642 · 3.666 · 3.669 |
| Không preload gì cả | 1 | 1 | 4.057 · 4.063 · 4.121 |

### Câu hỏi

Cùng một URL, cùng một file, vì sao trình duyệt tải hai lần? Vì sao 2.763ms tệ đi so với bản
preload đúng lại gần đúng bằng thời gian tải **một** lần cái font ấy? Và nếu gỡ thẻ `preload` đi
cho hết cảnh báo thì `fonts.ready` thành bao nhiêu?

### Thực sự đang xảy ra gì

Một request font do `@font-face` phát ra **luôn** đi ở chế độ CORS, kể cả cùng origin. Đo được ở
header mà server nhận: `Sec-Fetch-Mode: cors`, `Sec-Fetch-Dest: font`, và có `Origin`.

`<link rel="preload" as="font">` **không** kèm `crossorigin` phát ra một request khác hẳn:
`Sec-Fetch-Mode: no-cors`, không có `Origin`. Trình duyệt giữ kết quả preload trong một danh sách
riêng và khớp nó với request sau theo nhiều tiêu chí, trong đó có chế độ credentials. Hai chế độ
không khớp thì bản preload bị bỏ, request font đi lại từ đầu — đúng câu mà Console nói.

Khai sai `as` cũng ra hai dòng, vì cùng một lý do: thứ được ghim không cùng loại với thứ được
hỏi. Đo được ba biến thể hỏng, cả ba đều ra 2 dòng:

| `<link rel="preload" …>` | Header mà server nhận | Số dòng |
|---|---|---|
| `as="font"` (thiếu `crossorigin`) | `mode=no-cors dest=font`, không `Origin` | 2 |
| `as="fetch" crossorigin` | `mode=cors dest=empty` | 2 |
| `as="style"` | `mode=no-cors dest=style`, không `Origin` | 2 |
| `as="font" type="font/ttf" crossorigin` | `mode=cors dest=font`, có `Origin` | **1** |

Chỉ biến thể thiếu `crossorigin` sinh cảnh báo về credentials mode. Cả ba biến thể hỏng đều sinh
cảnh báo thứ hai, nguyên văn:

```
The resource http://kho.noi-bo.vn/kho.ttf was preloaded using link preload but not used within
a few seconds from the window's load event. Please make sure it has an appropriate `as` value
and it is preloaded intentionally.
```

Về 2.763ms. Tải 139.148 byte ở 50.000 byte/s mất 2.783ms. Chênh lệch giữa trung vị hai cấu hình
là 6.429 − 3.666 = **2.763ms** — tức đúng bằng một lần tải nữa, lệch 20ms, tức 0,7%. Bản preload
về xong rồi bị vứt, và font phải tải lại từ đầu.

**Chỗ này phụ thuộc `Cache-Control`, và đây là phần dễ kết luận sai nhất.** Đo lại cùng kịch bản
với font trả `Cache-Control: public, max-age=31536000`:

| `Cache-Control` của font | Preload | Dòng ở Network | Server nhận | `transferSize` | `fonts.ready` |
|---|---|---|---|---|---|
| `no-store` | thiếu `crossorigin` | 2 | **2** | 139.148 + **139.148** | 6.423–6.431 |
| `max-age=31536000` | thiếu `crossorigin` | 2 | **1** | 139.148 + **0** | 3.639–3.642 |
| `max-age=31536000` | đúng | 1 | 1 | 139.148 | 3.632–3.633 |

Cache được thì dòng thứ hai lấy từ disk cache, `transferSize` bằng **0**, và server chỉ thấy một
lượt. Hai dòng ở Network vẫn còn, cảnh báo vẫn còn, mà thiệt hại thật chỉ còn 9ms so với bản
preload đúng (3.641 so với 3.632) — dưới mức đáng đặt tên cho một cơ chế. Nói cách khác: **"hai
dòng ở Network" không phải "tải hai lần"**. Cột quyết định là Size, hoặc `transferSize`.

### Cách chứng minh

**1. Đọc cột Size, đừng đếm số dòng.** Hai dòng mà dòng thứ hai ghi "(disk cache)" hoặc
`transferSize` 0 thì không có byte nào bị tải lại và toàn bộ thiệt hại chỉ là một bản preload bị
phí. Hai dòng mà cả hai đều ghi 139.148 byte mới là tải hai lần.

```ts
const ds = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
for (const e of ds.filter((x) => x.name.endsWith('/kho.ttf')))
  console.log(e.initiatorType, e.transferSize, e.decodedBodySize);
```

Ra `link 139148 138848` rồi `css 0 138848` là dòng thứ hai lấy từ cache.

**2. Đối chiếu với access log của server.** Đây là phép kiểm hai chiều cho bước 1: cache được thì
server thấy 1 lượt, không cache được thì thấy 2.

**3. So header của hai request.** Chỗ lệch nằm ở `Sec-Fetch-Mode` và sự có mặt của `Origin`, chứ
không nằm ở URL. Request preload `no-cors`, request font `cors`. Nhìn hai dòng trong Network thấy
cùng một URL thì không phân biệt được gì; mở tab Headers của từng dòng mới thấy.

**4. Đọc nguyên văn cảnh báo ở Console, đừng đọc lướt.** Hai câu cảnh báo nói hai chuyện khác
nhau: câu về "credentials mode" chỉ đúng chỗ thiếu `crossorigin`; câu về "not used within a few
seconds" chung cho mọi kiểu không khớp, kể cả trường hợp preload một file thật sự không ai dùng.
Lẫn hai câu này là đi sửa nhầm thuộc tính.

**5. Đo `document.fonts.ready` với mạng bị chặn, ba lượt.** Không chặn mạng thì mọi cấu hình ra
12–27ms và không phân biệt được gì — chỗ chênh nằm trong thời gian truyền, mà trên localhost thì
thời gian truyền gần bằng 0. Đây là lý do lỗi này sống sót qua mọi lần kiểm trên máy dev.

### Cách sửa

`crossorigin` là thứ bắt buộc, kể cả khi font cùng origin:

```html
<link rel="preload" href="/kho.ttf" as="font" type="font/ttf" crossorigin>
<link rel="stylesheet" href="/app.css">
```

Đo được: 1 dòng ở Network, server nhận 1 lượt, `fonts.ready` 3.642 · 3.666 · 3.669ms — bớt
2.763ms so với bản hỏng, và bớt 397ms so với không preload gì.

Trong ba thuộc tính ấy, chỉ `crossorigin` quyết định phép khớp. Bỏ từng cái một rồi đếm lại:

| Bỏ thuộc tính nào | Dòng ở Network | Server nhận |
|---|---|---|
| không bỏ gì | 1 | 1 |
| bỏ `type` | 1 | 1 |
| bỏ `crossorigin` | **2** | **2** |

`type` vẫn nên có, nhưng việc của nó là cho trình duyệt bỏ qua preload khi không hỗ trợ định
dạng, không phải để khớp — thiếu nó vẫn một dòng.

Sửa luôn `Cache-Control` của font. `no-store` cho một file bất biến có tên cố định là sai độc
lập với chuyện preload, và nó chính là thứ biến "một bản preload bị phí" thành "tải hai lần".
Đặt `public, max-age=31536000, immutable` và gắn hash vào tên file.

Muốn chặn tái diễn thì kiểm trên HTML đã dựng, không kiểm bằng quy ước: mọi
`<link rel="preload" as="font">` phải có `crossorigin`. Đây là quy tắc viết được thành một dòng
grep và không có ngoại lệ.

### Vì sao cách sửa hiển nhiên lại sai

**Gỡ thẻ `preload` đi cho hết cảnh báo.** Console sạch, Network còn một dòng, mọi dấu hiệu của sự
cố biến mất. Đo được `fonts.ready` **4.057 · 4.063 · 4.121ms**, so với 3.642 · 3.666 · 3.669ms
của bản preload đúng — muộn hơn **397ms** tính theo trung vị. Cảnh báo đang chỉ vào một thuộc
tính thiếu, không chỉ vào thẻ `preload`; gỡ thẻ là chữa triệu chứng bằng cách vứt luôn thứ đang
cần sửa.

**Thêm `crossorigin` cho mọi thẻ `preload` trong trang.** Đúng cho font, sai cho phần còn lại:
một `<link rel="preload" as="script" crossorigin>` trỏ tới script cùng origin sẽ phát request
CORS trong khi thẻ `<script>` thường phát no-cors — cùng cơ chế không khớp, chỉ đảo chiều, và
lần này chính bản vá tạo ra hai dòng. Quy tắc đúng hẹp hơn: `crossorigin` là bắt buộc cho font,
còn với các loại khác nó phải khớp với cách tài nguyên được dùng.

**Chỉ sửa `Cache-Control` thành `max-age` dài rồi coi như xong.** Nó xoá được phần tốn byte:
dòng thứ hai còn 0 byte, server chỉ nhận một lượt, `fonts.ready` về 3.641ms. Nhưng bản preload
vẫn bị vứt ở mọi lượt tải đầu tiên của mỗi người dùng — lượt duy nhất mà preload sinh ra để phục
vụ — và hai dòng cùng cảnh báo vẫn còn nguyên để làm rối người đọc sau. Nó che sự cố chứ không
sửa.

**Đổi sang `font-display: block` cho "font hiện đúng ngay từ đầu".** Không liên quan tới hai
dòng ở Network, và đổi một trang hiện chữ bằng font dự phòng thành một trang hiện **ô trống**
suốt quãng chờ — ở bản hỏng là hơn 6 giây.

### Đánh đổi

- Preload font đẩy font lên tranh chỗ với những thứ khác trong chuỗi tải. Trang này chỉ có một
  font nên không thấy; trang có bốn font mà preload cả bốn thì 4 × 138KB chen vào trước CSS và
  ảnh, và mỗi file chiếm một trong sáu kết nối của `CDH-03-01`.
- `crossorigin` bắt font phải có `Access-Control-Allow-Origin`, kể cả cùng origin. CDN thiếu
  header ấy thì font **hỏng hẳn** chứ không phải chậm — đắt hơn hẳn lỗi đang sửa, nên phải kiểm
  header trước khi thêm thuộc tính.
- `font-display: swap` giữ cho chữ hiện ngay bằng font dự phòng, nên 6,4 giây ở trên **không**
  chặn nội dung; cái giá là một lần nhảy chữ khi font về. Số đo ở đây là `document.fonts.ready`,
  không phải LCP — đừng đem nó đi báo cáo như một khoản LCP.

### Câu đào sâu

- "Network hiện hai dòng cùng một URL thì luôn là tải hai lần chứ?" Chỗ hay gãy: đếm dòng thay vì
  đọc byte. Đo được: cùng một lỗi, font `no-store` cho 139.148 + 139.148 byte và server nhận 2
  lượt; font `max-age` một năm cho 139.148 + 0 byte và server nhận 1 lượt. Hai dòng là dấu hiệu
  preload không được dùng; nó chưa nói gì về byte.
- "Font cùng origin thì cần `crossorigin` làm gì?" Chỗ hay gãy: nghĩ CORS chỉ liên quan tới khác
  origin. Request font do `@font-face` phát ra luôn ở chế độ CORS — đo được `Sec-Fetch-Mode: cors`
  và có `Origin` ngay trên cùng một origin. Thẻ preload phải khớp chế độ ấy, nên `crossorigin` ở
  đây là để **khớp**, không phải để xin quyền.
- "Vì sao lỗi này không bao giờ lộ ra trên máy dev?" Chỗ hay gãy: tin rằng đã kiểm. Đo được trên
  localhost không chặn mạng: mọi cấu hình cho `fonts.ready` 12–27ms, và ba lượt của cùng một cấu
  hình chênh nhau tới 10ms — dải nhiễu nuốt trọn chỗ chênh. Hai dòng ở Network thì vẫn hiện, nên
  dấu hiệu duy nhất bắt được trên máy dev là **đếm dòng và đọc Console**, không phải đo thời gian.

### Nối với

- `CDH-04-04` — cùng chuỗi tải và ngược chiều nhau: ở đó một thuộc tính làm request đi muộn, ở
  đây một thẻ `preload` sai làm request đi hai lần mà không sớm hơn.
- `CDH-03-01` — mỗi file preload chiếm một trong sáu kết nối; preload nhiều font một lúc là tự
  dựng lại cảnh nghẽn ở đó.
- `CDH-03-06` — cùng chủ đề khoá cache quyết định request có đi tới server hay không; ở đó service
  worker trả, ở đây disk cache trả.
- Câu 57 và Câu 85 trong giáo án.

## CDH-04-06: Tab lazy đứng nguyên số liệu cũ suốt 3 giây, Network chỉ có đúng một request cho chunk, và `startTransition` biến 110ms thành vĩnh viễn

### Tình huống

Dashboard theo dõi, React 18.3.1, esbuild `--splitting`. Bảng điều khiển có ba tab, tab chi tiết
tách chunk riêng:

```tsx
function BangDieuKhien({ nguon }: { nguon: NguonSoLieu }) {
  const [tab, setTab] = useState('tong-quan');
  const [soLieu, setSoLieu] = useState(nguon.hienTai());
  const TabChiTiet = lazy(() => import('./tab-chi-tiet'));

  useEffect(() => nguon.dangKy(setSoLieu), [nguon]);   // socket đẩy ~10 bản tin/giây

  return (
    <>
      <Header soLieu={soLieu} />
      {tab === 'chi-tiet'
        ? <Suspense fallback={<DangTai />}><TabChiTiet soLieu={soLieu} /></Suspense>
        : <TabTongQuan soLieu={soLieu} />}
    </>
  );
}
```

Bản build: bundle chính **135.528** byte, chunk chung **7.376** byte, chunk `tab-chi-tiet`
**31.112** byte.

Người dùng báo: mở tab chi tiết thì số liệu trong tab **đứng im**, còn `Header` cùng trang vẫn
chạy. Ngắt socket thì tab nhảy thẳng tới bản tin mới nhất. Máy nóng, quạt chạy.

Người sửa mở Network trước, nghi chunk 31.112 byte bị tải lại mỗi bản tin. Network có **đúng
một** request cho chunk ấy, từ lúc mở tab tới lúc đóng trang; đếm ba lượt vẫn là 1. Thân module
chunk ấy chạy **1** lần. Long task ≥50ms: **0** cái. Khung hình **61,3** fps, `setTimeout(0)` trễ
trung vị **4,0ms** — bằng đúng bản không hỏng.

### Câu hỏi

Không request nào lặp, không long task, không tụt khung, mà tab vẫn đứng — vậy cái gì đứng? Vì
sao bấm nút trên trang thì tab cập nhật ngay, còn bản tin từ socket thì không? Và vì sao bọc cập
nhật vào `startTransition` lại làm cả trang ngừng cập nhật hẳn?

### Thực sự đang xảy ra gì

`lazy()` trả về một object mới mỗi lần gọi, `_status = -1`. Gọi trong thân render nghĩa là mỗi
lần `BangDieuKhien` render lại, `TabChiTiet` là một object khác chưa khởi tạo. React render nó →
`lazyInitializer` gọi `import()` → module đã nằm trong module map của trình duyệt nên promise
resolve ở microtask kế tiếp, nhưng **vẫn là promise** → boundary treo.

Chỗ quyết định nằm ngay sau đó. Boundary đã có nội dung sống trên màn và cập nhật này không gấp,
nên React đi nhánh `RootSuspendedWithDelay`: hoãn commit fallback thêm `jnd(đã trôi) - đã trôi`
ms. `jnd` trả **120** cho mọi giá trị dưới 120.

Trước khi hẹn giờ ấy nổ thì promise của `import()` resolve, `pingSuspendedRoot` chạy, và ở đó:

```js
if (workInProgressRootExitStatus === RootSuspendedWithDelay || /* … */ false) {
  prepareFreshStack(root, NoLanes);   // Restart from the root.
}
```

Khởi động lại **từ gốc**. `BangDieuKhien` render lại, sinh một `TabChiTiet` mới, treo lại, ping
lại, khởi động lại. Hẹn giờ không phải thứ kết thúc vòng này: `prepareFreshStack` **huỷ**
`root.timeoutHandle` ở đầu mỗi lượt (`// … cancel the timeout.`), nên nó không bao giờ nổ. Vòng
dừng ở ngưỡng bên cạnh: React chỉ đi nhánh hoãn khi `_msUntilTimeout = jnd(đã trôi) − đã trôi`
còn **> 10**. Đã trôi chạm 110ms thì 120 − 110 = 10, nhánh hoãn bị bỏ và React `commitRoot` thẳng.

| đại lượng | đo được | nhân ra từ |
|---|---|---|
| cửa sổ khởi động lại, mỗi lần đổi state | 109,5 · 109,7 · 109,8ms | ngưỡng `_msUntilTimeout > 10`: `jnd` trả 120, nên 120 − đã trôi tụt xuống 10 ở mốc 110ms |
| số lần cha render trong một cửa sổ | 6.241–7.333 | 109,7ms chia ~16µs mỗi vòng |
| cùng thế, mỗi render đắt thêm 0,2ms | 428 · 428 · 433 lần, **vẫn 109,5ms** | cửa sổ chặn theo thời gian, không theo số vòng |
| 7 lần đổi state cách nhau 400ms | 50.916 render · CPU task **742ms** | 7 × 109,7 = 768ms cửa sổ → 742/768 = 97% CPU |
| 30 lần đổi state cách nhau 100ms | 264.717 render · CPU task **2.778ms** | cửa sổ nối liền 3.000 + 110 = 3.110ms → 89% CPU |
| giá trị prop con hiển thị được | 8/8 ở nhịp 400ms · **1/30** ở nhịp 100ms | 100ms < 109,7ms |
| request cho chunk 31.112 byte | 1, ở mọi biến thể và mọi kịch bản | module map khoá theo URL đã phân giải |

Hai nhịp cập nhật đi từ hai bộ số khác nhau mà cho cùng một tỉ lệ chiếm CPU, 97% và 89%. Cửa sổ
là thật.

Dòng áp chót là chỗ người dùng nhìn thấy. Bản tin cách nhau 100ms, cửa sổ 109,7ms — "đã trôi" đếm
từ event time của cập nhật mới nhất, nên bản tin sau đặt lại mốc trước khi nó kịp chạm 110ms và
boundary **không bao giờ commit** nội dung mới. Con thấy đúng một giá trị trong 30 bản tin; ngắt
socket thì cửa sổ cuối chạy hết và con nhảy tới bản tin thứ 30. Không unmount, không mất state: đo
`mount 1 / unmount 0` và ô nhập của con giữ nguyên chữ người dùng đã gõ suốt cả kịch bản.

Vì sao bấm nút thì không hỏng: `setState` trong `onClick` đi `SyncLane`, React buộc phải commit
đồng bộ nên nó commit fallback luôn thay vì đi nhánh hoãn. Đo 8 lần bấm: cha render thêm **8**
lần. Cùng bản build, gọi `setState` trong `setTimeout` — ngoài hệ sự kiện, `DefaultLane` —
**50.916**.

### Cách chứng minh

**1. Đếm request cho chunk, rồi đếm số lần thân module chunk chạy** — một biến đếm ở đầu file
module lazy là đủ. Hai số này phân định "tải lại chunk" với "dựng lại component": cả hai ra **1**,
nên mọi giả thuyết về byte và về cache bị loại ngay từ bước đầu. `import()` lần thứ hai cùng một
URL trả về từ module map, không có request nào.

**2. Đếm số lần thân component cha chạy** bằng một biến đếm trong thân render. 7 lần đổi state ra
50.916 là xong — không cần Profiler, không cần flame chart.

**3. Đổi đường kích hoạt, giữ nguyên build.** Cùng một bundle, đổi state từ `onClick` rồi từ
`setTimeout`: 8 so với 50.916. Bước này phân định "lazy trong thân render" với "lane của cập
nhật" — hai điều kiện đều cần, thiếu một thì không tái hiện được.

**4. Làm mỗi render đắt lên để biết cửa sổ chặn theo cái gì.** Thêm 0,2ms công việc vào thân
render: số vòng tụt từ ~6.800 xuống 428–433, mà cửa sổ vẫn 109,5ms trong cả ba lượt. Chặn theo
thời gian. Nếu chặn theo số vòng thì thời gian phải giãn ra ~15 lần.

**5. Đối chiếu CPU với tổng thời gian cửa sổ.** `Performance.getMetrics` cho
`TaskDuration`. 742ms so với 768ms tính ra từ cửa sổ, và 2.778ms so với 3.110ms ở nhịp còn
lại. Hai đường độc lập gặp nhau.

**6. Ở câu này, đừng tin long task, fps hay trễ lịch.** Đo được 0 long task, 61,3 fps và
`setTimeout(0)` trễ 4,0ms — **giống hệt** bản đối chứng, trong cùng phép đo mà cha render 112.644
lần trong 1,5 giây. Mỗi vòng khởi động lại đi qua một ranh giới task nên không vòng nào chạm 50ms,
và trình duyệt vẫn xen được rAF với timer vào giữa. Ba kết quả âm ấy không phải bằng chứng trang
lành — nó là lý do chế độ hỏng này sống được nhiều tháng.

### Cách sửa

Đưa `lazy()` ra phạm vi module. Một dòng, đổi chỗ.

```tsx
const TabChiTiet = lazy(() => import('./tab-chi-tiet'));

export function BangDieuKhien({ nguon }: { nguon: NguonSoLieu }) {
  // … phần còn lại không đổi
}
```

Đo lại đúng kịch bản: 7 lần đổi state → cha render thêm **7** lần, CPU task **0,029s** thay vì
0,742s (bớt 25,6 lần), đủ 8/8 giá trị. Nhịp 100ms: 30 lần đổi state → 30 render, 0,054s, đủ 30/30.

Nếu đường import phụ thuộc biến, giữ bảng tra ở phạm vi module:

```tsx
const TAB = {
  'chi-tiet': lazy(() => import('./tab-chi-tiet')),
  'lich-su': lazy(() => import('./tab-lich-su')),
} as const;
```

Luật chung: đừng **tạo** component trong thân render. `lazy`, `memo`, `forwardRef`,
`styled(...)`, một `function` viết lồng — tất cả sinh danh tính mới mỗi render, và `lazy` là cái
duy nhất trong nhóm vừa sinh danh tính mới vừa treo boundary.

### Vì sao cách sửa hiển nhiên lại sai

**Bọc cập nhật vào `startTransition`.** Đây là bản vá được khuyên đúng cho triệu chứng "Suspense
thay nội dung sống bằng spinner", và nó làm hỏng nặng hơn hẳn. Với transition, React không hẹn
giờ nữa — nó hoãn **vô hạn** để chờ dữ liệu, còn ping vẫn khởi động lại từ gốc. Đo: **đúng một**
lần đổi state rồi để yên 12 giây cho **1.144.735** lần render và vẫn đang chạy, CPU task 2,85s
trong 3,5s, và cả cha lẫn con đứng ở giá trị cũ mãi mãi. Không có transition thì cùng phép đo cho
6.241 render rồi dừng, cả cha lẫn con cập nhật xong.

**Bọc `useMemo` quanh `lazy()`.** Với `[]` thì đúng: fallback render 1 lần thay vì 11 qua 10 lần
đổi state. Nhưng nó không phải hợp đồng — `useMemo` là gợi ý, React được phép bỏ cache — và nó vỡ
ngay khi có ai thêm một dependency. Đo với `[boLoc]`: **9.008** lần render fallback mỗi lần đổi
state, đúng cùng bậc với 8.824 của bản gọi thẳng trong thân render. Cùng một vòng lặp, chỉ chuyển
điều kiện kích hoạt từ "mỗi lần render" sang "mỗi lần dependency đổi".

**Bọc `React.memo` cho tab chi tiết.** Không chạm được vào chỗ hỏng: vòng lặp nằm ở thân
`BangDieuKhien`, và trong cửa sổ ấy thì con còn không được render — cái render là fallback.

**Thêm `key` vào `Suspense` cho nó dựng lại dứt điểm.** Khoá hằng thì không đổi gì; chỉ khi khoá
lấy từ dữ liệu đang đổi nó mới cắn, và khi ấy nó đổi chế độ hỏng chứ không xoá: con **thật sự**
unmount mỗi lần đổi state, nên mất state của cây con — đúng thứ bản hiện tại tình cờ không mất.

### Đánh đổi

- Cửa sổ 120ms là hằng số nội bộ của React 18, không phải hợp đồng công bố. 109,7ms dùng để nhận
  ra chế độ hỏng, không dùng để thiết kế bản vá. Hằng số đổi thì **triệu chứng** đổi theo: vòng
  lặp ngắn hơn nhịp cập nhật thì con chỉ trễ chứ không đứng, nên cả "1/30 ở nhịp 100ms" lẫn "đứng
  nguyên 3 giây" ở tiêu đề đều treo vào 120. Dấu hiệu bền là **số lần thân component chạy** —
  50.916 cho 7 lần đổi state thì hằng số nào cũng là hỏng.
- Hai điều kiện phải gặp nhau mới hỏng: `lazy` trong thân render, **và** cập nhật đến từ ngoài hệ
  sự kiện. Nên bấm tay qua giao diện sẽ không tái hiện được. Kịch bản kiểm phải đẩy state từ
  timer, socket hoặc store, không phải từ `click()`.
- Bảng `lazy` ở phạm vi module không nhận khoá tính lúc chạy. Cần đường import động thật thì phải
  có một `Map` cache ở phạm vi module, và chính cái `Map` ấy là thứ phải xoá khi deploy.

### Câu đào sâu

- "Network chỉ một request, long task 0, fps 61,3 — ba dụng cụ đều sạch. Phát hiện bằng gì?" Chỗ
  hay gãy: coi ba kết quả âm ấy là bằng chứng trang lành. Đại lượng phát hiện được là số lần thân
  component chạy — phải tự đặt biến đếm, hoặc xem cột render count của React Profiler. Đường thứ
  hai là `TaskDuration` của `Performance.getMetrics`: 2,778s trong 3,5s thì không lời giải thích
  lành nào đứng được.
- "Vì sao bấm nút không tái hiện được, mà socket thì có?" Chỗ hay gãy: kết luận "hiện tượng thất
  thường". Nó tất định: `onClick` cho `SyncLane`, React phải commit đồng bộ nên commit fallback
  ngay và không vào nhánh hoãn; `setTimeout`, promise, socket, store bên ngoài đều cho
  `DefaultLane`, và chỉ nhánh hoãn mới sinh vòng khởi động lại. 8 so với 50.916, cùng một bundle.
- "Bọc `startTransition` thì đỡ hay nặng thêm?" Chỗ hay gãy: suy từ mục đích của API. Đo thì
  ngược hẳn — `includesOnlyTransitions` cho React thoát trước cả nhánh hẹn giờ, nên cái ngưỡng
  10ms vốn đang chấm dứt vòng lặp không còn được xét, và 110ms thành vĩnh viễn.

### Nối với

- `CDH-04-03` — cùng đứng trên `import()` động và chunk tách rời, ngược chiều nhau: ở đó chunk
  tải thật và nhiều hơn cần thiết, ở đây chunk tải đúng một lần và chỗ hỏng nằm hẳn trong React.
- `CDH-01-07` — `memo` không cứu được re-render; ở đây `useMemo` cũng không, và vì cùng một lý do:
  bọc cache quanh một giá trị không sửa được chuyện danh tính của nó là thứ điều khiển cây.
- `CDH-04-08` — cùng luật "danh tính theo đường dẫn đã phân giải", ở hai tầng. Ở đây trình duyệt
  khoá module map theo URL nên `import()` lần hai không phát request; ở đó bundler khoá theo đường
  dẫn trong `node_modules` nên hai bản `chart.js` thành hai bản ghi module, và trạng thái phạm vi
  module tách đôi theo.
- `CDH-03-06` — chế độ hỏng kế tiếp nếu chuyển sang `Map` cache ở phạm vi module cho đường import
  động.
- Câu 88 và Câu 31 trong giáo án.

## CDH-04-07: Di chuột qua 3 dòng, Network có 60 request chưa ai bấm, và dữ liệu người dùng đang chờ nằm im 933ms trên một API có TTFB 42ms

### Tình huống

Bảng điều phối đơn hàng, React 18.3.1, bộ định tuyến tự viết. Mọi liên kết đi qua một component
tải trước chunk của route khi liên kết vào tầm nhìn:

```tsx
export function LienKet({ toi, chunk, children }: Props) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const qs = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      qs.disconnect();
      import(chunk);                           // tải trước chunk của route
    }, { rootMargin: '2000px' });              // cả phần sắp cuộn tới
    qs.observe(ref.current!);
    return () => qs.disconnect();
  }, [chunk]);
  return <a ref={ref} href={toi}>{children}</a>;
}
```

Danh sách **60** dòng cao 44px, tổng 2.640px; khung nhìn 1.280×900. `rootMargin: '2000px'` nới
vùng quan sát thành −2.000…2.900px, **trùm hết** 2.640px ấy — đo được bộ quan sát bắn **60** lần
trong 1,2ms ngay khi trang dựng xong. Chunk mỗi route **2.950** byte trên dây, server trả sau
**150ms**; `/api/chi-tiet/7` trả sau **40ms** — ở trình duyệt thành TTFB **42,4–43,7ms** và tổng
**45,1–45,6ms**. Cột **Protocol**: `http/1.1`.

Người điều phối rê chuột qua 3 dòng rồi bấm dòng thứ tư. Network có **60** dòng `/chunk/…`
không ai bấm, panel chi tiết đứng **973,8 · 977,0 · 989,7ms** — tắt tải trước thì cùng API ấy mất
**45,1 · 45,5 · 45,6ms**.

### Câu hỏi

60 request mà chỉ 3 dòng được di chuột — cái gì phát chúng? 177.000 byte qua loopback không cách
nào mất 930ms, vậy 930ms ấy nằm ở đại lượng nào của tab Timing và ra từ phép nhân nào? Và vì sao
đổi đúng một chỗ — `import()` thành `<link rel="prefetch">`, vẫn 60 cái, vẫn trần 6 — lại kéo
`Stalled` trung vị từ **933ms** (dải 929,5–944,3) xuống **20ms** (dải 12,6–24,2)?

### Thực sự đang xảy ra gì

Di chuột không phát request nào. `rootMargin` 2.000px làm cả 60 liên kết vào tầm nhìn
cùng lúc, nên 60 `import()` vào hàng đợi trong 1,2ms. Ba dòng được rê chuột chỉ là thứ
người sửa nhớ mình đã làm.

Chi phí không phải byte — 177.000 byte qua loopback là vài mili giây. Chi phí là
**giây-kết-nối**. Một lượt đi về của chunk đo được **152,6ms** (150ms server + 2,6ms đường
truyền, đo ở chunk-0: phát 17,4 → xong 170,0), nên 60 lượt là 60 × 152,6 = **9.156ms** chiếm
chỗ. Ngân sách mỗi origin trên `http/1.1` là trần **6** của `CDH-03-01` — đếm ở phía server thì
đỉnh đồng thời đúng 6 ở cả ba lượt. 9.156 / 6 = **1.526ms** pool đầy liên tục, mà trong 60 chunk
ấy nhiều nhất 1 cái được bấm. Phép chia ấy có tiền đề: 60 chunk cùng cỡ và cùng trễ 150ms nên 6
kết nối đi theo lượt. Chunk lệch nhau thì 1.526 đổi, cơ chế thì không.

Request `/api/chi-tiet/7` phát ở mili giây **612,2–617,6**, rơi trọn vào 1.526ms ấy. Chrome ghi
`import()` ở ưu tiên **High** — đúng bằng ưu tiên `fetch` của panel chi tiết. Cùng ưu tiên thì
pool phục vụ theo thứ tự vào, nên API là request **thứ 61**, phải chờ hết 60 cái trước nó:

| thành phần | lượt 1 | lượt 2 | lượt 3 |
|---|---|---|---|
| mốc 60 chunk vào hàng đợi (`requestWillBeSent` của chunk-0) | 22,1 | 13,2 | 18,0 |
| 60 chunk chia 6 kết nối = 10 lượt đầy × 152,6 | +1.526 | +1.526 | +1.526 |
| = request thứ 61 nhận được chỗ ở | 1.548,1 | 1.539,2 | 1.544,0 |
| thời điểm API được phát | −617,6 | −612,2 | −615,4 |
| **quãng nằm chờ tính ra** | **930,5** | **927,0** | **928,6** |
| quãng nằm chờ **đo được** (`timing.sendStart`) | 944,3 | 933,2 | 929,5 |

Chênh 13,8 · 6,2 · 0,9ms trên nền 930 — dưới 1,5%, không đủ quy cơ chế.

Đường thứ hai, đồng hồ khác hẳn: nhật ký server. Chunk thứ 60 nhả chỗ ở 1.564,3 · 1.548,7 ·
1.547,3 (giờ server), request API tới nơi chậm hơn đúng **3,0 · 1,5 · 2,2ms**. Hai đường không
dùng chung đồng hồ nào mà gặp nhau.

Cùng 60 request ấy phát bằng `<link rel="prefetch">` thì Chrome ghi ưu tiên **VeryLow**, nên
request High tới sau được xếp **trước** đám đang nằm chờ và chỉ phải đợi một trong 6 cái đang bay
xong. Thứ đổi không phải số lượng mà là **vị trí trong hàng đợi** — `http/1.1`, ba lượt mỗi ô xếp
tăng dần (bảng trên mới xếp theo thứ tự lượt):

| 60 liên kết tải trước bằng | ưu tiên Chrome ghi | đỉnh ở server | `Stalled` của request người dùng | trang thấy request mất |
|---|---|---|---|---|
| không tải trước (0 cái) | — | 1 | 0,3 · 0,3 · 0,4 | 45,1 · 45,5 · 45,6 |
| `import()` khi vào tầm nhìn | High | 6 | **929,5 · 933,2 · 944,3** | 973,8 · 977,0 · 989,7 |
| `fetch(url, { priority: 'low' })` | Low | 6 | 15,2 · 16,3 · 18,6 | 58,5 · 59,1 · 61,9 |
| `<link rel="prefetch">` | VeryLow | 6 | 12,6 · 19,9 · 24,2 | 55,5 · 64,0 · 68,8 |
| `prefetch` khi di chuột, trần 2 (3 cái) | VeryLow | 2 | 0,2 · 0,3 · 0,3 | 42,8 · 43,8 · 44,4 |

### Cách chứng minh

**1. Đọc cột Protocol trước mọi thứ khác.** Giao thức ở đây không phải chi tiết phụ mà là **điều
kiện**. Đo lại đúng kịch bản trên HTTP/2: 60 `import()` tải trước, `Stalled` của API **0,3 · 0,4
· 0,4ms**, panel chi tiết 43,1–44,8ms — bằng đúng bản không tải trước, vì h2 ghép stream nên "6
kết nối" không còn là trần của gì. Đổi lại, cùng phép đo ấy cho đỉnh đồng thời ở server là **60**
— đúng điều kiện của `CDH-03-10`.

**2. Đếm request, rồi đếm số dòng đã di chuột.** 60 so với 3. Một biến đếm trong callback của bộ
quan sát là đủ để chốt: thứ phát request là tầm nhìn, không phải con trỏ.

**3. Đọc cột Priority, đừng chỉ đọc cột Time.** Đại lượng phân định, không suy ra được từ số
lượng: giữ nguyên 60 request, chỉ hạ ưu tiên, `Stalled` tụt từ dải 929–944 xuống 13–24ms — hàng
đợi chặn theo **thứ tự**, không theo số lượng — chỉ đếm request thì hai trường hợp ấy trông y hệt
nhau.

**4. Đọc `Stalled`, không đọc TTFB** — cùng luật với `CDH-03-01`: `Stalled` 929,5–944,3 còn TTFB
42,4–43,7, chênh hơn hai bậc, và một mình chỗ chênh ấy loại giả thuyết "API chậm". Rồi **đếm ở
đầu kia**: nếu server nhận API ngay lúc trình duyệt phát ra thì mọi suy luận trên sai từ đầu.

**5. Đừng đo hai kịch bản nối đuôi nhau.** Lượt đo đầu cho đỉnh đồng thời **6 · 9 · 11** ở
server, suýt thành kết luận về "pool riêng cho prefetch". Không có pool riêng nào: tải trước của
trang **trước** vẫn đang rút khi trang sau bắt đầu. Chèn `about:blank` rồi chờ 2,5 giây thì cả ba
lượt ra đúng **6**.

### Cách sửa

Tải trước **có điều kiện**, và điều kiện phải gọi tên được: tín hiệu ý định thay cho tầm nhìn,
ưu tiên không tranh với request thật, trần đồng thời.

```tsx
type Mang = { saveData?: boolean; effectiveType?: string };
const dangBay = { n: 0 };
const hangCho: (() => void)[] = [];
const daNhan = new Set<string>();

export function LienKet({ toi, chunk, children }: Props) {
  const taiTruoc = useCallback(() => {
    const m = (navigator as Navigator & { connection?: Mang }).connection;
    if (m?.saveData || /2g/.test(m?.effectiveType ?? '')) return;   // điều kiện mạng
    if (daNhan.has(chunk)) return;                                  // rê qua lại không cộng dồn
    daNhan.add(chunk);
    const chay = () => {
      dangBay.n++;
      const l = document.createElement('link');
      l.rel = 'prefetch'; l.as = 'script'; l.href = chunk;          // VeryLow
      l.onload = l.onerror = () => { dangBay.n--; hangCho.shift()?.(); };
      document.head.appendChild(l);
    };
    dangBay.n < 2 ? chay() : hangCho.push(chay);                    // trần đồng thời
  }, [chunk]);
  return <a href={toi} onPointerEnter={taiTruoc}>{children}</a>;   // ý định, không phải tầm nhìn
}
```

Đo lại: **3** lượt tải trước thay vì 60, đỉnh ở server **2**, `Stalled` của API **0,2 · 0,3 ·
0,3ms**, panel chi tiết **42,8 · 43,8 · 44,4ms** — bằng bản tắt hẳn tải trước. Mà lợi ích vẫn
còn: lấy lại chunk của dòng đã rê chuột mất **1,0 · 1,9 · 5,1ms** so với **153,6 · 154,0 ·
153,8ms** khi không tải trước, đúng 150ms cho mỗi lần điều hướng. Lợi ích ấy đứng trên một điều
kiện: `prefetch` đổ chunk vào **bộ nhớ đệm HTTP**, không vào module map, nên `import(chunk)` lúc
điều hướng vẫn phát request và chỉ nhanh khi chunk quay về từ đệm — đo ở đây với `Cache-Control:
public, max-age=60`. Không đổi được chỗ phát request thì riêng hạ ưu tiên đã là bản vá một dòng —
xem dòng `priority: 'low'` ở bảng trên.

### Vì sao cách sửa hiển nhiên lại sai

**Tắt tải trước toàn cục.** Con số đẹp ngay: `Stalled` 0,3–0,4ms, API 45,1–45,6ms. Nhưng nó trả
tiền ở chỗ không ai mở Network ra xem — mọi lần điều hướng nay mất thêm **150ms** chờ chunk
(153,6–154,0 so với 1,0–5,1): đổi một sự cố hiếm lấy một khoản thuế thường trực.

**Hạ `rootMargin` xuống 0.** Đo: **21** liên kết vào tầm nhìn thay vì 60, `Stalled` **0,2 · 0,3 ·
0,3ms**. Trông như đã khỏi, và đó mới là chỗ nguy. 21 chunk qua 6 kết nối là 3 lượt đầy rồi một
lượt lẻ 3 cái, nên pool đầy từ mili giây 20 tới 478 rồi mới còn 3 chỗ trống — mà phép đo này bấm
ở mili giây 615, **sau** cửa sổ ấy. Bấm sớm hơn 200ms thì triệu chứng quay lại: một sự cố chắc
chắn vừa thành một sự cố phụ thuộc thời điểm bấm, khó tái hiện hơn nhiều.

**Chỉ đặt trần đồng thời, vẫn `import()` cho cả 60 liên kết.** Đo: `Stalled` **0,5 · 0,6 ·
0,6ms**, đỉnh ở server 3 — chữa được chỗ tranh chấp thật. Nhưng 60 chunk qua trần 2 là 30 lượt ×
152,6 = **4.578ms** mới rút hết; đo được sau 950ms mới phát nổi **14** cái, nên dòng người dùng
bấm sau đó vẫn chưa tải trước. Trần là điều kiện thứ ba, không phải điều kiện duy nhất.

### Đánh đổi

- Toàn bộ chẩn đoán đứng trên `http/1.1`. Trên `h2` thì 60 lượt tải trước không lấy mất gì của
  request người dùng (0,3–0,4ms) — nhưng tới server thành **60 request đồng thời**: chỗ vỡ dời
  sang gateway.
- Bản vá đứng thêm trên header cache. `prefetch` chỉ nạp vào bộ nhớ đệm HTTP, nên máy chủ trả
  `no-store` — hay một proxy gỡ header — thì 60 request vẫn đi mà 1,0–5,1ms kia thành 153,6–154,0.
  Đây cũng là chỗ khác với `CDH-04-06`: ở đó `import()` lần hai không phát request vì module map
  khoá theo URL, ở đây lượt tải trước và lượt điều hướng là hai request khác nhau.
- `pointerEnter` không có trên thiết bị cảm ứng; ở đó phải quay về tầm nhìn với trần chặt hơn,
  hoặc bỏ hẳn.
- 12,6–24,2ms là số đo được, không phải bảo đảm. Chặn trên đúng của `<link rel="prefetch">` là
  một lượt đi về đầy đủ — **152,6ms** ở đây — và đó mới là con số để thiết kế.
- Hàng đợi trong bản vá đứng trên `onload`/`onerror` của thẻ `<link>`. Trình duyệt nào không bắn
  hai sự kiện ấy cho `rel=prefetch` thì `dangBay.n` không bao giờ giảm và hàng đợi tắc sau hai
  lượt đầu; cần thì kèm một hẹn giờ nhả chỗ.

### Câu đào sâu

- "60 request tải trước nhưng chỉ 177KB — vì sao vẫn giết được một request 42ms?" Chỗ hay gãy:
  quy ra băng thông. Đại lượng đúng là giây-kết-nối: 60 × 152,6 = 9.156ms chia 6 chỗ ra 1.526ms
  pool đầy. Byte không tham gia phép tính nào.
- "Cùng 60 cái, cùng trần 6, vì sao `<link rel=prefetch>` tốn trung vị 20ms còn `import()` tốn
  933ms?" Chỗ hay gãy: nghĩ vấn đề là **số lượng**. Vấn đề là **ưu tiên** — VeryLow so với High
  quyết định request người dùng đứng trước hay sau hàng đợi. Cột Priority phân định, đếm request
  thì không.
- "Hạ `rootMargin` xuống 0, đo ra 0,3ms — sửa xong chưa?" Chỗ hay gãy: nhận kết quả âm làm bằng
  chứng. 21 chunk vẫn lấp đủ 6 chỗ từ mili giây 20 tới 478, phép đo chỉ bấm sau cửa sổ đó. Muốn
  kết luận thì phải bấm **trong** cửa sổ, hoặc chỉ ra cơ chế dương nào đã biến mất.

### Nối với

- `CDH-03-01` — cùng trần 6 kết nối, cùng luật đọc `Stalled` chứ không đọc TTFB. Ở đó sáu vòng
  long-poll giữ chỗ 30 giây, ở đây 60 lượt tải trước giữ chỗ 1,5 giây.
- `CDH-04-03` — tách chunk nhiều rồi đụng đúng trần ấy, cùng đỉnh 6 đo ở phía server. Cộng hai
  câu lại thì 21 chunk route nhân tải trước hàng loạt là một ngân sách bị tiêu hai lần.
- `CDH-03-10` — bản vá của câu này là điều kiện của câu kia: bật `h2` thì `Stalled` về 0,3ms
  nhưng server nhận đủ 60 request đồng thời, đo ở bước 1 **Cách chứng minh**.
- `CDH-04-09` — cùng câu hỏi "byte tới lúc nào", hai hướng ngược nhau: ở đây byte được kéo về
  trước khi ai cần và lấy mất chỗ trong pool, ở đó byte bị đẩy ra khỏi entry và câu hỏi thành "khi
  cần thì nó tới kịp không". Bước 3 "Cách sửa" của câu đó khởi động request sớm được đúng vì chỉ
  có một request, không phải 60.
- `CDH-04-04` — ảnh LCP nằm trong đúng sáu chỗ ấy, nên tải trước hàng loạt lúc trang đang tải
  đẩy nó xuống cuối hàng đợi; khác ở thứ tranh nhau: bên đó băng thông, bên này chỗ trong pool.
- Câu 57 và Câu 88 trong giáo án.

---

## CDH-04-08: Analyzer hiện `chart.js` hai lần và 173.735 byte thừa, nhưng thứ làm trắng trang là bản `react-redux` trùng lặp nặng 2.421 byte

### Tình huống

Bảng điều khiển kho, React 18.3.1, esbuild 0.25.12, build
`--bundle --minify --format=esm --platform=browser` với `NODE_ENV=production`. Hai thư viện nội bộ:

```jsonc
// @kho/luoi@3.2.0 — lưới đơn hàng, có widget biểu đồ cột
"dependencies": { "react-redux": "^7.2.0", "chart.js": "^3.9.0" }

// @kho/bieu-do@1.0.4 — biểu đồ doanh thu
"dependencies": { "react-redux": "^8.0.0", "chart.js": "^4.0.0" }
```

`package.json` của app ghim `"chart.js": "4.4.1"` và `"react-redux": "8.1.3"`.

Analyzer đọc metafile của esbuild cho ra ba gói nằm ở nhiều đường dẫn: `chart.js` (4.4.1 ở gốc,
3.9.1 lồng trong `@kho/luoi`), `react-redux` (8.1.3 và 7.2.9), `react-is` (ba bản). Bundle
**473.524** byte.

Ticket gửi lên không nói gì về byte:

- "Biểu đồ cột trong lưới đơn hàng trống, console báo `"bar" is not a registered controller.`"
- "Trang đơn hàng trắng hẳn, console báo `Cannot read properties of null (reading 'store')`."

### Câu hỏi

Vì sao hai dải `^3.9.0` và `^4.0.0` làm bundler coi đó là **hai module khác nhau**, trong khi cả hai
chỉ viết `import { Chart } from 'chart.js'`? Trong 169.805 byte thừa, bản `react-redux` trùng lặp
chiếm 2.421 byte — vì sao chính nó làm trắng trang, còn 173.735 byte của `chart.js` chỉ hỏng một
widget? Và vì sao `overrides` sửa được cả hai con số mà vẫn có thể làm hỏng app kiểu khác?

### Thực sự đang xảy ra gì

`^3.9.0` và `^4.0.0` **không giao nhau**, nên không có phiên bản nào thoả cả hai. npm cài bản hợp
với app lên `node_modules/chart.js` rồi cài bản còn lại **lồng vào**
`node_modules/@kho/luoi/node_modules/chart.js`.

Bundler định danh module bằng **đường dẫn đã phân giải**, không bằng tên gói. Hai đường dẫn là hai
bản ghi module, nên thân mỗi file chạy **hai lần** và mọi biến ở phạm vi module có **hai bản
riêng**. Đó là chỗ tách ra thành hai chế độ hỏng khác hẳn nhau:

- `chart.js` giữ một `registry` singleton. `@kho/luoi` gọi `Chart.register(BarController, …)` trên
  bản 3.9.1, `@kho/bieu-do` gọi `Chart.register(LineController, …)` trên bản 4.4.1. Đo trong chính
  bundle đã build: registry bản trong `@kho/luoi` là `["bar"]`, registry bản ở gốc là `["line"]`, và
  `Chart.registry.getController("bar")` gọi từ bản gốc ném `"bar" is not a registered controller.`
  còn `"line"` trả về `LineController`. Hỏng đúng một loại biểu đồ.
- `react-redux` giữ `ReactReduxContext = React.createContext(null)` ở phạm vi module. `Provider` đến
  từ bản 8.1.3, `useSelector` trong `@kho/luoi` đọc **context object khác** của bản 7.2.9 nên nhận
  giá trị mặc định `null`. Render ném ngay, cả cây con chết theo.

Phần byte, lấy `bytesInOutput` trong metafile gộp theo gói. A là bundle còn trùng lặp, B là bundle
sau khi gộp về một bản; ba lượt build cho **cùng một con số byte** ở cả hai cột:

| nhóm | A | B | A − B |
|---|---|---|---|
| `chart.js` 3.9.1 — bản lồng trong `@kho/luoi` | 173.735 | 0 | **+173.735** |
| `chart.js` 4.4.1 — bản ở gốc | 130.236 | 139.559 | −9.323 |
| `react-redux` 7.2.9 — bản lồng | 2.421 | 0 | **+2.421** |
| `react-redux` 8.1.3 — bản ở gốc | 2.760 | 2.771 | −11 |
| `react-is` — ba bản ở A, hai bản ở B | 6.424 | 4.292 | +2.132 |
| `react-dom` | 130.539 | 130.376 | +163 |
| `react` · `scheduler` · `redux` · `@kurkle/color` · `hoist-non-react-statics` · `use-sync-external-store` | 22.854 | 22.854 | 0 |
| mã app và `@kho/*` | 680 | 685 | −5 |
| phần esbuild tự sinh, không thuộc file nguồn nào | 3.875 | 3.182 | +693 |
| **tổng file** | **473.524** | **303.719** | **+169.805** |

Ba con số −11, +163 và −5 là minifier đổi tên định danh khi số module thay đổi — nhỏ hơn mức phân
giải của phép đo này, đừng đặt tên cơ chế cho chúng.

Hai chỗ dễ đọc sai. Bản 3.9.1 tốn 173.735 byte còn bản 4.4.1 tốn 130.236 — hai major thì hai kích
thước, đừng nhân đôi con số analyzer hiện cho một bản. Và gộp lại **không** tiết kiệm trọn 173.735:
bản 4.4.1 còn lại phải gánh thêm `BarController` với `BarElement` nên phình 9.323 byte. Tiết kiệm
thật là 169.805 byte, hay 57.254 byte sau `gzip -9` (158.866 so với 101.612).

### Cách chứng minh

**1. Hỏi npm trước, đừng đọc `package.json`.** `npm why chart.js` in ra ai yêu cầu dải nào:

```
chart.js@3.9.1
node_modules/@kho/luoi/node_modules/chart.js
  chart.js@"^3.9.0" from @kho/luoi@3.2.0
```

**2. Tìm dấu vết phiên bản trong chính file đã build.** Bằng chứng nằm trong sản phẩm, không trong
cấu hình:

```bash
grep -o 'Chart\.js v[0-9.]*' dist/bundle.js | sort | uniq -c
#    1 Chart.js v3.9.1
#    1 Chart.js v4.4.1
```

Bundle đã gộp chỉ còn một dòng `1 Chart.js v4.4.1`.

**3. Liệt kê mọi gói xuất hiện ở nhiều đường dẫn, từ metafile.** Bắt cả gói trùng không ai ngờ:

```js
const m = require('./dist/meta.json'), d = {};
for (const k of Object.keys(Object.values(m.outputs)[0].inputs)) {
  const i = k.lastIndexOf('node_modules/'); if (i < 0) continue;
  const s = k.slice(i + 13).split('/');
  (d[s[0][0] === '@' ? s[0] + '/' + s[1] : s[0]] ??= new Set()).add(k.slice(0, i));
}
for (const [ten, noi] of Object.entries(d)) if (noi.size > 1) console.log(noi.size, ten, [...noi]);
// 3 react-is · 2 react-redux · 2 chart.js
```

**4. Hỏi từng bản xem nó giữ trạng thái gì.** Byte không nói được bản nào hỏng, trạng thái thì có:
in registry của từng bản rồi gọi thử `getController('bar')`. Phép đo này tách "trùng lặp tốn tiền"
khỏi "trùng lặp làm hỏng tính năng".

**5. Build một lượt ở `NODE_ENV=development` để lấy thông báo có tên.** Cùng bundle, cùng lỗi: bản
production ném `Cannot read properties of null (reading 'store')`, bản development ném
`could not find react-redux context value; please ensure the component is wrapped in a <Provider>`
— câu sau chỉ thẳng vào context bị tách.

### Cách sửa

Thư viện giữ trạng thái ở phạm vi module — context, singleton, registry, bộ đếm id — phải được khai
là **`peerDependencies`** trong thư viện bọc, không phải `dependencies`. Sửa `@kho/luoi`:

```jsonc
"peerDependencies": { "react": ">=17", "react-redux": "^7.2.0", "chart.js": "^3.9.0" }
```

Cài lại thì npm **từ chối** thay vì lặng lẽ cài lồng:

```
npm error code ERESOLVE
npm error Found: chart.js@4.4.1
npm error peer chart.js@"^3.9.0" from @kho/luoi@3.2.0
```

Xung đột chuyển từ "một dòng trong analyzer ba tuần sau" thành "lệnh cài hỏng ngay bây giờ". Sau đó
mới gỡ xung đột thật: nâng `@kho/luoi` lên bản dựng trên `chart.js` ^4 và `react-redux` ^8, rồi chạy
bộ test của chính nó trên đó. Thêm cổng chặn trong CI: chạy đoạn ở bước 3 sau khi build, thoát khác
0 khi có gói nằm ở nhiều đường dẫn, kèm danh sách miễn trừ ghi rõ lý do từng dòng.

### Vì sao cách sửa hiển nhiên lại sai

**Thêm `overrides` ép cả cây về một phiên bản.** Byte thì đúng — 473.524 xuống 303.719, trang chạy
lại. Rủi ro là `@kho/luoi` chưa bao giờ được test trên `react-redux` 8, và **lúc nào hỏng thì phụ
thuộc vào cách nó viết câu `import`**. `connectAdvanced` có ở bản 7, bị bỏ ở bản 8; đo bốn ô trên
một biến thể `@kho/luoi` gọi `connectAdvanced` — ở "Tình huống" nó gọi `useSelector`, và cái đó
thì bản 8 vẫn có:

| cách `@kho/luoi` gọi | entry CJS (`--platform=node`) | entry ESM (`--platform=browser`) |
|---|---|---|
| `import { connectAdvanced } from 'react-redux'` | build xong, chạy mới ném `TypeError: (0 , import_react_redux.connectAdvanced) is not a function` | **build hỏng ngay**: `✘ [ERROR] No matching export in "node_modules/react-redux/es/index.js" for import "connectAdvanced"` |
| `import * as ReactRedux` rồi `ReactRedux.connectAdvanced(…)` | build xong, chạy mới ném `TypeError: ReactRedux.connectAdvanced is not a function` | build xong, chạy mới ném `TypeError: (void 0) is not a function` |

Ba trong bốn ô nổ lúc chạy, nhưng ô còn lại — import có tên, entry ESM — là **cấu hình thường gặp
nhất của một build cho trình duyệt**, và nó bắt lỗi ngay lúc build. Nói gọn "overrides thì lỗi chỉ
nổ lúc chạy" là sai một phần tư trường hợp, đúng cái phần tư an toàn nhất. Ô tệ nhất là ô dưới bên
phải: esbuild biết export không tồn tại nên gập thành `void 0`, và lỗi lúc chạy **không còn tên gì**
để tra.

**Ưu tiên gỡ bản trùng lớn trước.** `chart.js` chiếm 173.735 byte và hỏng một widget; `react-redux`
chiếm 2.421 byte và làm trắng cả trang. Xếp hạng theo byte là xếp sai trục — trục đúng là "bản này
có giữ trạng thái ở phạm vi module không".

**Trông chờ gzip nuốt bản trùng.** Hai major khác nhau không phải văn bản lặp: `gzip -9` vẫn chênh
57.254 byte, tỉ lệ nén của phần thừa (0,337) không khác tỉ lệ nén cả file (0,335).

### Đánh đổi

- `peerDependencies` đẩy xung đột ra lúc cài, nhưng `npm install --legacy-peer-deps` đi vòng qua
  được: đo thấy nó cài xong, chỉ để lại dấu `invalid: "^3.9.0"` trong `npm ls`. Cờ đó hay nằm sẵn
  trong script CI từ sự cố cũ.
- `overrides` **không** với tới phụ thuộc kiểu `file:` trỏ vào thư mục — đo được bản 7.2.9 vẫn nằm
  nguyên trong `node_modules` của gói được link. Monorepo dùng link nội bộ thì `overrides` xanh mà
  cây vẫn trùng.
- Khai `"overrides": { "react-redux": "8.1.3" }` trong khi dependency trực tiếp ghi `^8.0.0` thì
  npm báo `EOVERRIDE … conflicts with direct dependency`; phải dùng dạng `"$react-redux"` hoặc ghim
  luôn.
- Cổng CI chặn mọi gói trùng sẽ chặn cả bản trùng vô hại — `react-is` trùng ba bản ở đây tốn 2.132
  byte và không hỏng gì.

### Câu đào sâu

- "Gộp về một bản thì tiết kiệm đúng bằng kích thước bản thừa chứ?" Chỗ hay gãy: lấy thẳng con số
  analyzer hiện cho bản thừa. Đo được 178.288 byte biến mất (173.735 + 2.421 + 2.132 của ba bản
  lồng), nhưng bản 4.4.1 còn lại phình thêm 9.323 byte vì nay phải gánh cả `BarController`: 178.288
  trừ 9.323 ra 168.965, cộng 840 byte của bốn dòng nhỏ còn lại trong bảng (−11 · +163 · −5 · +693)
  mới ra tiết kiệm thật **169.805**.
- "Thư viện trùng lặp mà không giữ trạng thái thì sao?" Chỗ hay gãy: cho rằng trùng lặp nào cũng là
  sự cố. `react-is` trùng ba bản, tốn 2.132 byte, không triệu chứng — nó chẳng có gì ở phạm vi
  module để tách đôi.
- "Bundler dựa vào đâu để nói hai file là hai module?" Chỗ hay gãy: nghĩ nó so theo tên gói hoặc số
  phiên bản. Nó so theo đường dẫn đã phân giải, nên hai bản **cùng phiên bản** ở hai đường dẫn cũng
  tách đôi trạng thái y hệt — mà analyzer khi đó hiện đúng một số, nhìn qua không thấy gì.
- "Cờ `platform` của bundler liên quan gì tới lỗi phiên bản?" Chỗ hay gãy: coi đó là chuyện của môi
  trường chạy. Cùng một mã nguồn, `--platform=node` lấy trường `main` (CJS) nên lỗi thiếu export chỉ
  lộ lúc chạy; `--platform=browser` lấy trường `module` (ESM) nên esbuild bắt được ngay lúc build.

### Nối với

- `CDH-04-01` — cùng gốc "mã chạy ở phạm vi module": ở đó một lời gọi factory lúc nạp module chặn
  tree-shaking, ở đây trạng thái tạo ra lúc nạp module bị nhân đôi.
- `CDH-04-03` — chỗ đối chiếu khi một thư viện xuất hiện nhiều lần mà `npm ls` chỉ có một bản: ở đó
  là tách chunk nhân bản phụ thuộc dùng chung, không phải cây `node_modules`.
- `CDH-04-06` — cùng một luật danh tính ở tầng trình duyệt: ở đó module map khoá theo URL nên chunk
  chỉ tải một lần dù `lazy()` sinh danh tính mới mỗi render. Hai tầng, một câu hỏi — "cái gì quyết
  định đây là một module hay hai".
- Câu 87 trong giáo án.

---

## CDH-04-09: Entry chunk 1.931.778 byte vì một JSON 1,86MB, nhưng chuyển sang `fetch` chỉ bớt 1.727 byte trên dây — cái đắt là 58,5ms V8 dựng 10.395 object

### Tình huống

App quản lý đơn hàng. React 18.3.1, react-router-dom 6.30.3, esbuild 0.25.12,
`--bundle --minify --format=esm --platform=browser`, `NODE_ENV=production`. Một module mọi màn hình
đều chạm:

```js
// app/du-lieu-chung.js
import danhMuc from '../du-lieu.json';        // 1.855.977 byte trên đĩa

export function dinhDangDiaChi(dc) {          // mọi màn hình gọi
  return [dc.duong, dc.phuong, dc.quan, dc.tinh].filter(Boolean).join(', ');
}

export function phuongTheoTinh(maTinh) {      // chỉ màn hình địa chỉ gọi
  const t = danhMuc.tinh.find(x => x.ma === maTinh);
  return t ? t.quan.flatMap(q => q.phuong) : [];
}
```

`du-lieu.json` là danh mục hành chính: 63 tỉnh · 693 quận · 10.395 phường, mỗi phường 9 trường.
Metafile gộp theo file nguồn:

| nguồn | byte trong entry |
|---|---|
| `du-lieu.json` | **1.770.995** |
| `react-dom` | 130.238 |
| `react-router` · `@remix-run/router` · `react` · `scheduler` · `react-router-dom` | 27.250 |
| mã app (4 file) và phần esbuild tự sinh | 3.295 |
| **tổng file** | **1.931.778** |

Ticket: "Trang đơn hàng đứng hình gần một giây rồi mới hiện gì — mà nó có dùng danh mục phường
đâu." PM đọc analyzer: "gỡ JSON ra, bớt 1,9MB."

### Câu hỏi

Vì sao phần `du-lieu.json` **trong bundle** (1.770.995 byte) lại **nhỏ hơn** chính file trên đĩa
(1.855.977)? Chuyển sang `fetch` thì bớt được bao nhiêu byte thật? Và nếu byte gần như không đổi thì
1,9MB kia đang làm hỏng cái gì?

### Thực sự đang xảy ra gì

Hai tầng, và tầng thứ hai mới là tầng đắt.

**Tầng chỗ đặt.** Mọi màn hình gọi `dinhDangDiaChi` nên mọi màn hình kéo theo `du-lieu-chung.js`.
Câu `import` ở đầu file là của cả module chứ không của riêng `phuongTheoTinh`, nên màn hình đơn hàng
kéo theo trọn danh mục nó không dùng.

**Tầng dạng dữ liệu.** esbuild **không** sinh `JSON.parse` — `grep -c 'JSON\.parse' dist/entry.js`
ra `0`. Nó nội tuyến JSON thành **object literal**:

```js
var i={phien_ban:"2026.09",cap_nhat:"2026-09-01",tinh:[{ma:"01",ten:"An Giang",/* … */}]};
```

Minify bỏ nháy quanh khoá, nên phần trong bundle nhỏ hơn file nguồn đúng 84.982 byte — con số
analyzer **nhỏ đi** chính là dấu hiệu dữ liệu đã thành mã. Ba dạng chứa cùng dữ liệu, ba lượt mỗi
dạng, Chrome 153.0.8010.53:

| dạng | byte | `gzip -9` | chặn luồng chính | heap giữ lại |
|---|---|---|---|---|
| object literal — `import` qua esbuild | 1.771.066 | 203.350 | 61,8 / 49,7 / 64,0 → **58,5ms** | **1.389.904** |
| `JSON.parse('…')` — Vite 6.4.2 | 1.856.069 | 201.742 | 16,9 / 19,0 / 12,9 → **16,3ms** | **2.157.620** |
| `fetch` rồi `.json()` | 0 trong bundle | 201.623 | 0,5 / 0,9 / 1,2 | 2.157.620 |

Ba chỗ đọc kỹ.

**Byte trên dây gần như không đổi.** gzip của bundle chứa literal là 203.350, của chính file JSON là
201.623 — chênh **1.727 byte, 0,85%**. Dữ liệu vẫn đi qua dây dù nằm ở đâu, nên "gỡ ra cho nhẹ
bundle" không đứng được bằng byte.

**Thời gian chênh 3,6 lần.** V8 phải compile 1,77MB **nguồn JavaScript** rồi chạy nó để dựng 10.395
object; `JSON.parse` có bộ phân tích riêng chỉ hiểu ngữ pháp JSON. Hai nhóm **số đo** không chồng
lấn.

**Heap thì ngược.** Literal giữ 1.389.904 byte, `JSON.parse` giữ 2.157.620 — literal **rẻ hơn
767.716 byte**, lặp tới từng byte qua ba lượt. Cơ chế đo bằng hai bộ cùng cỡ, một bộ giá trị chuỗi
lặp lại, một bộ giá trị chuỗi duy nhất:

| bộ 10.000 bản ghi | literal giữ | `JSON.parse` giữ | literal chặn |
|---|---|---|---|
| chuỗi lặp lại | 480.312 | 1.040.256 | 16,2 / 15,8 / 13,3ms |
| chuỗi duy nhất | 1.079.856 | 1.079.856 | 60,6 / 53,0 / 71,5ms |

Chuỗi duy nhất thì hai dạng giữ **đúng cùng một con số**: V8 gộp chung hằng chuỗi giống nhau trong
nguồn, `JSON.parse` tạo chuỗi mới mỗi lần xuất hiện. Danh mục hành chính lặp rất nhiều (`loai` chỉ
có 3 giá trị) nên literal thắng bộ nhớ — và cột cuối cho thấy cái thua về thời gian cũng do chuỗi:
cùng số bản ghi, chuỗi duy nhất làm literal chậm gấp bốn.

### Cách chứng minh

**1. Hỏi bundle chọn dạng nào**, trước suy đoán:

```bash
grep -c 'JSON\.parse' dist/entry.js
#  esbuild 0.25.12 → 0   (object literal)
#  Vite 6.4.2      → 1   (JSON.parse một chuỗi)
```

**2. Lấy số từ `bytesInOutput` trong metafile, đừng lấy kích thước file trên đĩa** — hai đại lượng
lệch nhau 84.982 byte ở đây. Và `gzip -9` cả ba dạng trước khi hứa với ai: analyzer hiện byte thô,
người dùng tải byte nén, hai đại lượng ấy dẫn tới hai kết luận ngược nhau.

**3. Kẹp script giữa hai mốc `performance.now()` để biết luồng chính chặn bao lâu.**

```html
<script>window.__t0 = performance.now()</script>
<script src="/dist/entry.js"></script>
<script>window.__khoi = performance.now() - window.__t0</script>
```

Phải là `<script>` **thường**: `type=module` bị hoãn tới sau khi phân tích HTML nên hai mốc không
còn kẹp nó, con số ra là thời gian của một thứ khác.

**4. Đo heap: ép GC — đọc — thả tham chiếu — ép GC — đọc lại.** Hiệu hai số là phần dữ liệu giữ.

```js
await c.epGC();  const a = (await c.goi('Runtime.getHeapUsage')).usedSize;
await c.chay(`globalThis.__du_lieu = null`);
await c.epGC();  const b = (await c.goi('Runtime.getHeapUsage')).usedSize;   // a-b
```

Bỏ bước ép GC thì số đọc được tuỳ vào lúc GC vừa chạy hay chưa, ba lượt ra ba kết quả.

### Cách sửa

**1. Bỏ câu `import` khỏi module dùng chung.** `dinhDangDiaChi` là hàm thuần; chuyển
`phuongTheoTinh` sang module riêng của màn hình địa chỉ. Riêng việc này đưa entry từ **1.931.778
xuống 153.156 byte**.

**2. Ở màn hình địa chỉ, `fetch` file có tên gắn phiên bản** — không phải `import()` động.

```js
let dangCho = null;                                    // danh-muc.js
export function taiDanhMuc() {
  dangCho ??= fetch('/danh-muc-2026.09.json')
    .then(r => { if (!r.ok) throw new Error(`danh mục ${r.status}`); return r.json(); })
    .catch(e => { dangCho = null; throw e; });          // nhả ô nhớ, đừng giữ lần hỏng
  return dangCho;
}
```

Hai lý do đo được. `import()` động vẫn cho ra object literal — chunk tách ra nặng 1.771.095 byte,
`grep -c 'JSON\.parse'` vẫn ra `0` — nên 58,5ms chỉ dời sang lúc bấm. Và chunk ấy mang băm của
bundle: sửa **một chuỗi** trong mã app là `index-35II6WO2.js` thành `index-SBVGI3GM.js`, tức 1,77MB
tải lại sau mỗi deploy. File JSON tên gắn phiên bản, `max-age=31536000, immutable`, thì không.

**3. Khởi động request ở `<head>`, đừng đợi `useEffect`** — bảng ở mục dưới, đo trên máy chủ
**không nén**: chờ effect làm màn hình địa chỉ chậm thêm 736ms trên 3G, khởi động sớm còn 418ms.
Máy chủ có gzip thì phần dôi byte đổi dấu nên 418ms không còn; 736ms thì còn lại phần request nối
tiếp — đoạn dưới bảng tính cả hai.

**4. Cổng CI đọc metafile.** Thoát khác 0 khi một file nguồn đơn lẻ vượt ngưỡng byte **trong
entry**, không phải trong tổng output.

### Vì sao cách sửa hiển nhiên lại sai

**Chuyển sang `fetch` rồi báo đã bớt 1,9MB.** Bớt được **1.727 byte gzip** — và với đúng màn hình
cần dữ liệu thì nó **chậm đi**, trên máy chủ không nén ở cả hai bản tách. Ba bản dựng thật, ba
lượt mỗi bản, mốc là lúc `<select>` đủ 165 ô:

| điều kiện mạng · máy chủ **không nén** | dữ liệu trong entry | `fetch` trong `useEffect` | `fetch` khởi động ở `<head>` |
|---|---|---|---|
| không giới hạn | 74 / 62 / 72ms | 32 / 34 / 23ms | 41 / 36 / 35ms |
| 4G 100ms · 1,5MB/s | 1544 / 1549 / 1552ms | 1719 / 1686 / 1687ms | 1577 / 1587 / 1593ms |
| 3G 300ms · 200KB/s | 10324 / 10318 / 10332ms | 11064 / 11052 / 11066ms | 10747 / 10737 / 10744ms |

Truy ngược 418ms ở hàng 3G — ba bản dựng này rút còn một route, nên entry gộp nặng 1.931.330 byte:
bản tách tải 160.558 byte mã cộng 1.855.977 byte JSON, **85.205 byte nhiều hơn**, đúng phần nháy
quanh khoá mà minify đã bỏ. 85.205 chia 200.000 byte/giây ra 426ms, khớp 418ms đo được — trên máy
chủ **không nén**, và điều kiện ấy đổi cả dấu của kết luận. `gzip -9` chính ba bản dựng ấy: bản
gộp 255.679 byte, bản tách 52.080 byte mã cộng 201.623 byte JSON bằng 253.703 — bản tách **nhẹ
hơn 1.976 byte**, tức ~10ms theo chiều ngược lại ở 200.000 byte/giây. Với máy chủ có nén thì 418ms
không còn; vế "chậm đi" chỉ giữ được ở bản `useEffect`, nơi request chỉ bắt đầu sau khi entry chạy
xong. 1.727 byte ở mục trên là chênh của **cặp khác** — bundle chứa literal so với chính file
JSON.

Cái được nằm ở mọi màn hình khác, vốn đang trả **58,5ms** luồng chính cho dữ liệu chúng không đụng
tới. Đó mới là lý lẽ chính vì nó không đổi theo nén: gzip không làm V8 bớt phải compile 1,77MB
nguồn. Phần tải thì đổi — 1.931.330 byte chia 1,5MB/s là 1,29 giây trên 4G khi máy chủ không nén,
còn 255.679 byte sau `gzip -9` chỉ còn 0,17 giây.

**Trông chờ tree-shaking.** Bốn ô, cùng file JSON 1,86MB, mã chỉ đọc trường `phien_ban`:

| cách viết | esbuild 0.25.12 | Vite 6.4.2 / rollup 4.60.1 |
|---|---|---|
| `import d from './x.json'` rồi đọc `d.phien_ban` | **1.771.135 byte** — không bỏ gì | 171 byte |
| `import { phien_ban } from './x.json'` | 147 byte | 145 byte |

Ba trong bốn ô rụng sạch, nên "tree-shaking lo được" nghe có vẻ đúng. Nhưng mã thật không đọc một
trường hằng — nó gọi `danhMuc.tinh.find(x => x.ma === maTinh)`. Truy cập động thì **không bundler
nào bỏ được gì**: đo mã ấy, esbuild giữ 1.771.095 và Vite giữ 1.856.520 byte.

**Đổi cấu hình bundler cho nó sinh `JSON.parse`.** Được 42,2ms, trả bằng 767.716 byte heap sống suốt
phiên. Trên máy để bàn là món hời; trên điện thoại 2GB mở sẵn bốn tab thì không — mà đó đúng chỗ
58,5ms kia đau nhất.

### Đánh đổi

- `fetch` thêm một lớp lỗi vào màn hình địa chỉ: trong bundle thì dữ liệu luôn có, qua mạng thì có
  404, timeout, phản hồi cắt dở. Chỗ giữ chỗ phải cao bằng `<select>` thật, không thì đổi vấn đề
  tải lấy vấn đề CLS.
- File JSON tách khỏi vòng đời deploy: được sống qua deploy, mất chỗ đảm bảo nó khớp mã đang chạy.
  Tên gắn phiên bản chỉ cứu được khi mã và tên file cùng đổi trong một release.
- Service worker cache-first cho `/danh-muc-*.json` làm lần vào sau gần như tức thì, đổi lại danh
  mục có thể cũ hơn máy chủ mà không ai hay.
- Cổng CI phải đếm byte của **một file nguồn trong entry**, không phải tổng output: sau bản vá
  entry còn 153.156 byte, nên một file nguồn 1,77MB quay lại là vượt ngay, còn một tính năng thêm
  20KB thì không chạm ngưỡng. Đặt theo tổng output thì ngược — nó kêu ở mọi lần thêm tính năng, và
  đội học cách thêm dòng miễn trừ.

### Câu đào sâu

- "Gỡ JSON khỏi bundle thì người dùng bớt tải bao nhiêu byte?" Chỗ hay gãy: đọc con số thô trong
  analyzer. Sau `gzip -9` chênh 1.727 byte, 0,85%. Cái bớt được là thời gian luồng chính của màn
  hình không dùng nó.
- "`import` JSON và `fetch` rồi `JSON.parse`, cái nào tốn bộ nhớ hơn?" Chỗ hay gãy: cho rằng nằm
  trong bundle thì tốn hơn. Ngược lại — 1.389.904 so với 2.157.620 byte, vì hằng chuỗi lặp trong
  nguồn được V8 gộp chung. Dữ liệu ít lặp thì hai dạng bằng nhau tới từng byte.
- "Vì sao analyzer báo file JSON nhỏ hơn chính nó trên đĩa?" Chỗ hay gãy: nghĩ bundler chép nguyên
  văn. Nó biến JSON thành mã JS rồi minify bỏ nháy quanh khoá — 84.982 byte, và đúng phần ấy quay
  lại thành 418ms khi dữ liệu được tải rời không nén.
- "`dangCho ??= fetch(...)` nhớ được gì?" Chỗ hay gãy: chỉ nghĩ tới lần gọi thành công. `??=` nhớ
  cả promise bị **từ chối**, nên một 404 hay một timeout khoá màn hình địa chỉ suốt phiên: mọi lần
  gọi lại `taiDanhMuc()` nhận đúng promise hỏng ấy và không request nào được phát nữa. Ô nhớ phải
  được nhả trong `.catch` rồi ném tiếp — thử lại là quyền của chỗ gọi, không phải của ô nhớ.
- "Tách thành chunk lazy thì 58,5ms đi đâu?" Chỗ hay gãy: coi tách chunk là xoá chi phí. Nó dời chi
  phí sang lúc bấm, sang một chỉ số đo lúc tương tác.

### Nối với

- `CDH-04-01` — cùng câu hỏi "bundler có bỏ được phần không dùng không": ở đó một lời gọi ở phạm vi
  module vô hiệu hoá tree-shaking, ở đây truy cập động vào object literal cũng vô hiệu hoá nó.
- `CDH-04-03` — chỗ đối chiếu khi đã quyết tách: ở đó tách 12 route làm tổng byte mỗi phiên tăng, ở
  đây tách không đổi byte mà dời một khối 58,5ms sang lúc người dùng bấm.
- `CDH-04-07` — mặt kia của "byte tới lúc nào": ở đó 60 lượt tải trước kéo byte về sớm và chiếm
  hết 6 chỗ kết nối. Khởi động `fetch` danh mục ở `<head>` chỉ an toàn khi trang không đồng thời
  làm việc ấy — một request thì đứng đầu hàng đợi, 61 request thì không.
- `CDH-03-06` — phục vụ danh mục qua service worker cache-first thì cơ chế lệch phiên bản ở câu đó
  áp nguyên vào file JSON này.
- Câu 93 trong giáo án.
