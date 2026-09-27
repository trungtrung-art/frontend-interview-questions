# Mảng 4 — Tải trang và bundle

Chế độ hỏng quanh việc byte nào vào bundle, chunk nào tải lúc nào, và request nào rời khỏi máy
trước — cùng cách chứng minh bằng một bản build thật thay vì đoán từ tên thư viện. Mảng 4 của 7;
khuôn câu và cách dùng ở [README](./README.md).

---

## CDH-04-01: Thêm một dòng import icon, chunk chính to thêm 357KB, và `sideEffects: false` làm mọi icon phình ra bằng cả cột

### Tình huống

App quản lý kho nội bộ, webpack 5, `mode: 'production'`. Một PR thêm đúng một dòng:

```ts
import { IconLuu } from 'bo-icon';
```

Chunk chính trước PR **812.440** byte, sau PR **1.178.165** byte — to thêm **365.725** byte, tức
357,2 KiB. Bundle analyzer chỉ gần trọn phần chênh ấy vào `bo-icon`.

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
Đếm trong file bundle ra **1.200** định danh `Icon####`.

### Câu hỏi

`mode: 'production'` đã bật `usedExports` và terser. Vì sao 1.199 icon không ai dùng vẫn nằm
trong bundle? Vì sao thêm `"sideEffects": false` cắt bundle xuống 590 byte mà lại làm mọi icon
trên production hiện ra vuông 740×740 thay vì 16×16? Và vì sao khai
`"sideEffects": ["./dang-ky.js"]` — đúng cái file có tác dụng phụ — vẫn hỏng y như vậy?

### Thực sự đang xảy ra gì

Barrel không phải thủ phạm. Đo được: cùng một barrel 600 dòng `export ... from`, nếu mỗi module
icon khai bằng object literal thuần thì bundle ra **356 byte** và chỉ còn 1 icon, không cần khai
`sideEffects` gì cả — barrel ấy tree-shake sạch.

Thủ phạm là **hình dạng của biểu thức được gán**. Mỗi icon là kết quả một lời gọi hàm ở phạm vi
module: `taoIcon('Icon0042', '…')`. Bundler không chứng minh được một lời gọi hàm là thuần khiết
— `taoIcon` có thể ghi vào registry, có thể đụng `document` — nên nó phải giữ lời gọi, và giữ lời
gọi thì giữ luôn chuỗi path data đi kèm. Bộ icon thật nào cũng có hình dạng này.

Bốn biến thể của cùng một thư viện 600 icon, cùng một webpack, cùng import một icon:

| Thân của `export const IconXXXX =` | `sideEffects` | Byte | Số icon trong bundle |
|---|---|---|---|
| `taoIcon('IconXXXX', '…')` | (không khai) | **183.088** | 600 |
| `/*#__PURE__*/ taoIcon('IconXXXX', '…')` | (không khai) | 393 | 1 |
| `{ ten: 'IconXXXX', d: '…' }` | (không khai) | 356 | 1 |
| `taoIcon('IconXXXX', '…')` | `false` | 354 | 1 |

Ba cách cùng chữa được, và chúng nói cho ta biết trường `sideEffects` làm gì: nó **không** dạy
bundler đọc mã. Nó chỉ là lời hứa của tác giả thư viện, cho phép webpack bỏ cả module đi mà
không cần đọc.

Con số 366.662 truy ra thế này. Dựng lại thư viện ở bốn cỡ, giữ nguyên mọi thứ khác, đo chunk:

| Số icon | 100 | 300 | 600 | 1.200 |
|---|---|---|---|---|
| Byte | 31.162 | 92.162 | 183.662 | 366.662 |

Hiệu chia cho hiệu số icon ra **305 byte mỗi icon** ở cả ba khoảng, và phần dư cũng không đổi:
100 × 305 + 662 = 31.162; 1.200 × 305 + 662 = 366.662. Một icon thật sự dùng tốn 305, còn
1.199 icon thừa tốn 365.695 byte. Đó là 357,1 KiB, khớp với 365.725 byte chênh đo ở app thật.

Còn chuyện `sideEffects: false` làm icon phình to. `dang-ky.js` có tác dụng phụ **thật**: nó chèn
`<style>` quy định `.bo-icon{width:1em;height:1em}`. Khai `false` là khai rằng cả gói không có
tác dụng phụ nào — webpack tin, bỏ luôn module ấy. Chuỗi `vertical-align:-0.125em` biến mất khỏi
bundle, và trong Chrome `document.querySelector('style[data-bo-icon]')` trả `null`, ba lượt đo
như nhau.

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
- Ở gzip, 1.199 icon thừa tốn 108.498 − 583 = 107.915 byte chứ không phải 365.725. Tỉ số nén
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

## CDH-04-02: Bản production render bảng 2.000 dòng trong 37ms, đúng bằng bản dev, và bundle chứa cả hai bản React

### Tình huống

App điều phối kho, React 18.3.1, webpack 5, `mode: 'production'`. Bảng 2.000 dòng, mỗi dòng ba ô
— 8.000 component một lượt mount. Đo `flushSync(() => root.render(<Bang n={2000} />))`, trung vị
của 9 lượt:

| Bản | Byte chunk chính | Trung vị mount |
|---|---|---|
| Dev server (`mode: 'development'`) | 1.143.636 | 34,4ms |
| Production đang chạy | **441.397** | **36,9ms** |

Bản production **không nhanh hơn** bản dev. File `main.js` đã minify, không xuống dòng, tên biến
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

Vế `DefinePlugin` của PR kia thay khoá `process.env`, không phải `process.env.NODE_ENV`. Kết quả
nằm nguyên trong file bundle, grep ra được:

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

Chi phí lúc chạy đến từ phần bookkeeping chỉ có trong bản development. Ba lượt đo, mỗi lượt lấy
trung vị của 9 lần mount 8.000 component:

| | lượt 1 | lượt 2 | lượt 3 |
|---|---|---|---|
| bundleType 0 (production) | 19,6ms | 20,1ms | 20,2ms |
| bundleType 1 (bản hỏng) | 36,7ms | 37,3ms | 36,9ms |

Trung vị 37,0 so với 20,0 — chậm **1,85 lần**, tức mỗi component 4,6µs thay vì 2,5µs. Lấy hai
đầu của dải đo được thì tỉ số nằm trong khoảng 1,80–1,90; đừng làm tròn thành "gấp đôi".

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

Đo được `{"bundleType":1,"version":"18.3.1"}` ở bản hỏng và `bundleType: 0` ở bản đúng, ba lượt
như nhau.

**2. Grep chuỗi `NODE_ENV` trong bundle đã build.** Còn nó trong một file production là phép thay
đã không xảy ra:

```bash
grep -o '.\{40\}NODE_ENV.\{40\}' dist/main.js | head
```

**Quy tắc này chỉ đúng một chiều.** Không tìm thấy `NODE_ENV` **không** chứng minh nó đã thành
`"production"`: `mode: 'development'` cũng thay sạch chuỗi ấy, thành `"development"`. Đo được cả
`prod-dung` lẫn `dev-mode` đều ra 0 kết quả. Grep chỉ bắt được đúng trường hợp phép thay bị tắt.
Bước 1 mới là phép kiểm hai chiều.

**3. Đếm dấu riêng của từng bản trong bundle.** `Minified React error` chỉ có ở bản production,
`Each child in a list should have a unique` chỉ có ở bản development. Có cả hai nghĩa là bundler
không quyết được nhánh và đã mang cả hai vào.

**4. Đo bằng `flushSync`, đừng đo bằng `requestAnimationFrame`.** Dụng cụ đầu tiên của phép đo
này bọc `root.render` rồi chờ hai nhịp rAF: nó cho **33,3ms cho cả hai bản**, ba lượt như nhau, vì
hai nhịp rAF ở 60Hz đã là 33ms và nó nuốt trọn chỗ chênh. Kết luận "hai bản nhanh như nhau" khi
ấy là kết luận về dụng cụ, không phải về React. `flushSync` ép render chạy đồng bộ nên
`performance.now()` kẹp đúng phần việc cần đo.

**5. So hai bản build trên cùng một máy, cùng một lượt.** Chậm 1,85 lần chỉ có nghĩa khi cả hai
số đo cùng phần cứng và cùng phiên bản React. So máy dev với máy production là so hai CPU.

### Cách sửa

Bỏ `nodeEnv: false`, và khai `DefinePlugin` theo từng khoá cụ thể thay vì đổ cả `process.env`:

```js
mode: 'production',
plugins: [new webpack.DefinePlugin({
  'process.env.API_URL': JSON.stringify(process.env.API_URL ?? ''),
})],
```

Đo được 139.882 byte, `bundleType: 0`, trung vị 19,6–20,2ms. Khai từng khoá còn chặn được một
tai nạn khác: `JSON.stringify(process.env)` đổ **toàn bộ** biến môi trường của máy CI vào file
JavaScript công khai, kể cả token.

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
byte nào. Chạy lại đúng bundle hỏng, một lần với server không đặt biến, một lần với
`NODE_ENV=production node server.js`: cả hai ra `bundleType 1` và trung vị **36,4ms**, giống nhau
tới chữ số thập phân. Biến môi trường lúc chạy sống trong tiến trình Node; chuỗi cần thay đã đông
cứng trong file `.js` mà trình duyệt tải về, và trình duyệt chưa bao giờ nhìn thấy `process` của
server.

**Đặt `NODE_ENV=production` trong `.env` rồi build lại.** Gần đúng, nhưng chỉ đúng khi công cụ
thật sự đọc file đó ở bước build. Ở cấu hình trên, `optimization.nodeEnv: false` vẫn tắt phép
thay, nên biến có được nạp cũng không có ai dùng nó. Bản vá này hay "chạy được" trên máy người
sửa — nơi shell của họ tình cờ đã có `NODE_ENV` — rồi hỏng lại trên CI.

**Nâng cấu hình server, bật nén, thêm CDN.** Kích thước tải về giảm thật, mà 17ms mỗi lượt mount
vẫn còn nguyên: nó là thời gian CPU của trình duyệt chạy mã bookkeeping, không phải thời gian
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
  có hỏng không?" Chỗ hay gãy: đoán là có, vì khoá rộng hơn. Đo được: **không** — 139.896 byte,
  `bundleType 0`, trung vị 19,4–21,3ms, y như bản đúng. Phép thay riêng cho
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

| Cấu hình | File phải tải | Byte | Đỉnh đồng thời đếm ở server | ms (3 lượt) |
|---|---|---|---|---|
| mặc định | 1 | 24.901 | 1 | 48,0 · 48,7 · 49,7 |
| `minSize: 0` | **21** | 26.738 | **6** | 194,6 · 183,6 · 179,9 |
| gom chunk chung | 2 | 31.125 | 2 | 49,4 · 45,2 · 49,7 |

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
grep -lc 'chuoi-chi-co-trong-thu-vien-chung' dist/*.js | wc -l
```

Ra 12 nghĩa là 12 bản. Bước này phân định "nhân bản" với "code mới": nếu chỉ 1 file chứa nó thì
110.615 byte đến từ chỗ khác.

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
        name: 'chung', chunks: 'all', minSize: 0, minChunks: 2, enforce: true,
      },
    },
  },
},
```

Đo được: 14 file, tổng 236.092 byte, route đầu tiên 2 file / 31.125 byte / 45,2–49,7ms — bằng
đúng cấu hình mặc định về thời gian, mà bớt 93.215 byte cho cả hành trình.

Nếu có nhiều thư viện chung, gom chúng vào **một vài** nhóm đặt tên chứ đừng để webpack tự chia
theo tập route. Ngưỡng nên đặt là `maxAsyncRequests`: giữ số file mỗi route ở mức đi hết trong
một lượt kết nối, tức không quá 6 trên HTTP/1.1.

### Vì sao cách sửa hiển nhiên lại sai

**Hạ `minSize` xuống 0 cho toàn cục.** Đây là bản vá trông đúng nhất: nó chữa hẳn chuyện nhân
bản, và mọi chỉ số byte đều xanh — tổng 242.660, thấp hơn cả cấu hình mặc định lẫn bản gom chung.
Không có cảnh báo nào. Cái nó đánh đổi không nằm trong bất kỳ số đo byte nào: route đầu tiên đi
từ 1 file lên 21 file, đụng đúng trần 6 kết nối của `CDH-03-01`, và chậm 3,77 lần. Với 39 file
dưới 2.000 byte, phần lớn thời gian của người dùng là chờ lượt kết nối chứ không phải chờ byte.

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
