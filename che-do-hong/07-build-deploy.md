# Chế độ hỏng — Build và deploy

Mảng 7 của 7. Xem [README](./README.md) để biết khuôn câu và cách dùng.

---

## CDH-07-01: Đổi một chuỗi 25 byte phải chờ CI 12 phút, 535 giây trong đó cho ra byte giống hệt, và tạo phẩm staging lớn hơn prod đúng 3 byte

### Tình huống

SPA quản lý đơn hàng, bundler esbuild, tạo phẩm là một file `app.<hash>.js` đẩy lên S3 sau CDN.
Trang wiki của đội ghi "build một lần, chạy mọi môi trường". Địa chỉ API vào bundle qua `define`:

```js
// build.mjs
await esbuild.build({
  entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'iife',
  define: {
    'process.env.API_URL':     JSON.stringify(process.env.API_URL),
    'process.env.APP_VERSION': JSON.stringify(process.env.APP_VERSION),
  },
  outfile: 'out/app.js',
});
```

```js
// src/app.js
const API = process.env.API_URL;                    // "https://api.prod.vidu.com" — 25 byte
fetch(API + '/ping');
```

QA cần trỏ môi trường thử nghiệm sang một backend khác. Đổi một biến trong cấu hình CI rồi chạy
lại pipeline; **12 phút 00 giây** sau mới có tạo phẩm. Đọc thời gian từng bước trong log của chính
pipeline này:

| Bước | Thời gian | Kết quả có đổi khi `API_URL` đổi không |
|---|---|---|
| checkout | 0:18 | không |
| `npm ci` | 2:41 | không |
| `tsc --noEmit` | 1:54 | không |
| `vitest run` | 4:02 | không |
| bundler | 0:47 | **có** |
| build image + push | 1:36 | **có** (vì chứa tạo phẩm) |
| deploy + chờ health check | 0:42 | **có** |
| **tổng** | **12:00** | |

Bốn bước đầu cộng lại **535 giây**, tức 74,3% pipeline, cho ra byte giống hệt nhau dù `API_URL`
là gì. Ba bước sau cộng lại 185 giây và chỉ bước bundler thật sự **đọc** giá trị ấy.

### Câu hỏi

Tạo phẩm được hứa chạy mọi môi trường, nhưng đổi địa chỉ API lại phải dựng lại toàn bộ. Giá trị
ấy đang nằm ở đâu trong tạo phẩm, và vì sao vị trí đó làm lời hứa "build một lần" thành không thể
đúng — kể cả khi CI chỉ mất 30 giây? Nếu chuyển sang đọc cấu hình lúc chạy thì có bao nhiêu cách,
mỗi cách đẩy thời điểm app dùng được lên bao nhiêu mili giây, và cách nào làm HTML mất khả năng
cache?

### Thực sự đang xảy ra gì

`define` không phải là "truyền biến vào bundle". Nó là **thay chuỗi trước khi phân tích cú pháp**:
`process.env.API_URL` bị đổi thành một literal, rồi trình tối ưu gấp hằng số và cắt nhánh chết
trên literal ấy. Sau bước đó, giá trị không còn là cấu hình — nó là một hằng số nằm giữa 246.090
byte đã minify.

Dựng thật một app 401 module, 1,6MB nguồn, esbuild 0.25.12, cùng một mã nguồn, chỉ đổi `API_URL`:

| Lượt build | Thời gian | Kích thước tạo phẩm | sha256 (8 ký tự đầu) | `grep` thấy chuỗi |
|---|---|---|---|---|
| prod lần 1 | 78,8ms | 246.090 B | `24e0e8d2` | có |
| prod lần 2 | 33,5ms | 246.090 B | `24e0e8d2` | có |
| prod lần 3 | 34,2ms | 246.090 B | `24e0e8d2` | có |
| staging lần 1 | 32,7ms | 246.093 B | `9753d3f4` | có |
| staging lần 2 | 33,0ms | 246.093 B | `9753d3f4` | có |
| staging lần 3 | 38,8ms | 246.093 B | `9753d3f4` | có |

Lượt đầu 78,8ms tính cả lúc esbuild khởi động tiến trình con; giá build thật là 32,7–38,8ms. Hai
môi trường ra **hai sha khác nhau**, kích thước chênh đúng **3 byte** — hiệu độ dài của hai chuỗi.
Chuỗi nằm ở byte 245.903:

```
...return a+=Ni(o)%7,a}var Bi="https://api.prod.vidu.com",Ri="4.8.1";functio...
```

Lời hứa gãy ở **định danh tạo phẩm**, không phải ở thời gian chờ. sha đổi thì tên file băm
`app.<hash>.js` đổi, HTML trỏ tới tên đó cũng đổi. Kết quả: không có **một** tạo phẩm được thăng
cấp qua các môi trường, mà có N tạo phẩm khác byte, nên thứ QA kiểm trên staging chỉ chung commit
với thứ chạy ở production chứ không chung byte. Rút CI xuống 30 giây cũng không lấy lại được điều
đó.

Đổi cùng mã nguồn ấy sang đọc `globalThis.__CONFIG__.apiUrl` rồi build lại: 36,6ms, 246.113 B
(hơn bản prod 23 byte), và `grep` cả `api.prod.vidu.com` lẫn `api.staging.vidu.com` trong tạo phẩm
đều **không** ra dòng nào. Một tạo phẩm cho mọi môi trường, giá 23 byte.

12 phút cũng không phải giá của việc bundle: bước đọc `API_URL` tốn 33–39ms với esbuild và
203–262ms với rollup trên cùng 401 module ấy. 12 phút là giá của việc pipeline không phân biệt
được thay đổi nào cần chạy lại cái gì.

### Cách chứng minh

**1. `grep` tạo phẩm đã build — một lệnh, không cãi được.** Đây là phép phân định duy nhất cần
cho câu hỏi "cấu hình hay hằng số":

```
$ grep -c 'api.prod.vidu.com' out/app.js     # bản define
1
$ grep -c 'api.prod.vidu.com' out/runtime.js # bản đọc lúc chạy
0
```

Ra ≥ 1 nghĩa là mỗi môi trường phải có một tạo phẩm riêng, bất kể tài liệu nội bộ viết gì.

**2. Build hai lần với hai giá trị rồi so sha, đừng so kích thước.** Hai môi trường có URL **cùng
độ dài** cho hai tạo phẩm cùng kích thước nhưng khác sha; dừng ở `ls -l` sẽ kết luận ngược. Ba
lượt mỗi bên cho thấy cùng giá trị luôn ra cùng sha, nên chênh lệch sha là do giá trị chứ không
phải do build không tất định.

**3. Đọc thời gian từng bước trong log CI, đừng đọc tổng.** Tổng 12:00 không nói được bước nào phụ
thuộc giá trị; tách ra mới thấy 535 giây cho ra byte giống hệt.

**4. Trong trình duyệt, đo "thời điểm cấu hình sẵn sàng", không đo `load`** — khoảng từ lúc điều
hướng tới lúc mã ứng dụng cầm được giá trị:

```js
function xong(cfg) {
  window.__tCfg = performance.now();     // ms kể từ lúc bắt đầu điều hướng
  khoiDong(cfg);
}
```

Đo trên Chrome 153 headless, `Network.emulateNetworkConditions` đặt độ trễ 0 / 50 / 150ms,
`Network.setCacheDisabled` bật để mọi lượt đều lạnh, ba lượt mỗi ô.

### Cách sửa

Chuyển giá trị ra khỏi tạo phẩm. Có bốn cách đưa nó vào lúc chạy, cộng một cách ít người biết —
cùng một app 246KB, cùng một máy chủ:

| Cách | Số lượt đi–về trước khi cấu hình sẵn sàng | @0ms | @50ms | @150ms | HTML còn cache ở CDN được không |
|---|---|---|---|---|---|
| A. Chèn `window.__CONFIG__` vào HTML lúc phục vụ | 2 (HTML → JS) | 13/6/5 | 111/110/112 | 315/310/309 | **không** |
| B. `fetch('/config.json')` trong mã app | 3 (HTML → JS → JSON) | 12/12/12 | 171/170/173 | 465/467/465 | có |
| B2. Như B, thêm `<link rel=preload as=fetch>` trong HTML | 2 (JSON song song với JS) | 12/13/10 | 117/123/112 | 315/312/312 | có |
| C. Suy từ `location.hostname` | 2 (HTML → JS) | 5/8/8 | 112/115/113 | 309/310/310 | có |
| D. Đọc header của một lượt gọi bootstrap cùng origin | 3 (HTML → JS → bootstrap) | 12/26/21 | 170/171/171 | 460/462/465 | có |
| E. Header `Server-Timing` của chính response HTML | 2 (HTML → JS) | — | — | — | **không** |

Ba con số mỗi ô là ba lượt đo, đơn vị ms kể từ lúc bắt đầu điều hướng.

**Cái đắt duy nhất là số lượt đi–về**, và nó nhân thẳng với độ trễ đường truyền: B đắt hơn A
**155ms** ở độ trễ 150ms và **60ms** ở độ trễ 50ms — mỗi lần đúng bằng một lượt đi–về cộng 5–10ms
chi phí của lớp giả lập. Ở độ trễ 0ms, chênh lệch 4ms nhỏ hơn dao động của chính hàng A (5–13ms
qua ba lượt), nên đó là nhiễu, đừng đặt tên cơ chế cho nó.

Chỗ đáng giá nhất là **B2**: một dòng `<link rel=preload as=fetch>` đẩy lượt tải `config.json`
song song với lượt tải JS, chuỗi 3 lượt co lại còn 2, và kết quả 315/312/312ms **bằng A trong sai
số** trong khi HTML vẫn giữ được `max-age` dài. Đây là mặc định nên dùng:

```html
<link rel="preload" as="fetch" crossorigin href="/config.json">
<script src="/app.f3a91c.js"></script>
```

```js
// config.json phục vụ với Cache-Control: no-store; tạo phẩm chứa giá trị dự phòng
const MAC_DINH = { apiUrl: 'https://api.prod.vidu.com' };
const cfg = await fetch('/config.json').then(r => r.json()).catch(() => MAC_DINH);
```

Giá trị dự phòng vẫn thay lúc build, và đó là chủ ý: nhánh hỏng cần một giá trị không phụ thuộc
mạng. Nó không kéo lại chế độ hỏng cũ vì chỉ nhánh thất bại mới rơi về hằng số.

Cách E cần nói rõ vì ít người biết: JS **không** đọc được header thường của response HTML —
`performance.getEntriesByType('navigation')[0].responseHeaders` trả `undefined`, không có API nào
khác. Riêng `Server-Timing` thì đọc được:

```js
performance.getEntriesByType('navigation')[0].serverTiming
// [{ name: 'cfg', description: 'https://api.staging.vidu.com' }]   ← đo thật, Chrome 153
```

E không thêm lượt đi–về nào và **thân HTML giữ nguyên byte** giữa các môi trường — khác A ở chỗ
đó. Đổi lại response HTML vẫn khác theo môi trường nên vẫn dính đúng vấn đề cache của A, trừ khi
edge thêm header sau khi lấy object từ cache; chuyện đó tuỳ CDN, phải kiểm.

### Vì sao cách sửa hiển nhiên lại sai

**Chèn `window.__CONFIG__` vào HTML lúc phục vụ.** Cách đầu tiên ai cũng nghĩ ra, và nó giải đúng
chuyện dựng lại: một tạo phẩm JS cho mọi môi trường, 0 lượt đi–về thêm. Cái nó đổi lấy là **HTML
không còn cache được**, vì nội dung HTML giờ khác theo môi trường và theo lần deploy. Đo với độ
trễ client↔edge 50ms, origin nằm sau edge 120ms:

| HTML phục vụ với | Lượt 1 | Lượt 2 | Lượt 3 | Số lượt origin nhận trên 3 lượt tải |
|---|---|---|---|---|
| `max-age=300` | 254ms (edge MISS) | 108ms (HIT) | 111ms (HIT) | 1 |
| `no-store` | 179ms | 179ms | 182ms | 3 |

**+69ms cho mọi lượt điều hướng** (179 so với 110 ở trạng thái ổn định), mãi mãi, và origin nhận
đủ lưu lượng điều hướng thay vì 1/3 như ví dụ này. Con số 69 bằng khoảng cách từ edge về origin,
nên đội có origin một vùng và người dùng nhiều châu lục trả nhiều hơn hẳn.

**Giữ `max-age` trên HTML mà vẫn chèn cấu hình vào đó.** Đây mới là chế độ hỏng nặng, vì nó im
lặng. Vẫn kịch bản trên, deploy đổi `API_URL` sang staging rồi tải lại với cache trình duyệt tắt:

| Bước | Giá trị app nhận được | Ghi chú |
|---|---|---|
| Sau deploy, HTML `max-age=300` | `api.prod.vidu.com` | **cũ** — edge HIT, 110ms |
| Sau deploy, HTML `no-store` | `api.staging.vidu.com` | mới, 177ms |
| Purge edge rồi tải lại | `api.staging.vidu.com` | mới, 250ms (MISS) |
| Deploy tiếp, purge edge, **bật cache trình duyệt** | `api.staging.vidu.com` | **cũ** — bản trong disk cache |
| Tải lại bỏ qua cache (Ctrl+Shift+R) | giá trị mới | |

Deploy mất vài giây, nhưng giá trị cũ sống thêm tới **300 giây ở edge cộng 300 giây trong disk
cache của từng trình duyệt** — cửa sổ xấu nhất 600 giây, và hai đồng hồ đó không bắt đầu cùng lúc.
Purge CDN chỉ dọn tầng thứ nhất; bản trong máy người dùng không với tới được. Bạn vừa đổi 12 phút
chờ xác định được lấy 0–10 phút không quan sát được. Đặt `max-age=3600` thì con số ấy là 2 giờ.
Xem thêm câu về `Cache-Control` của `index.html` (chưa viết).

**Vá thẳng chuỗi trong tạo phẩm sau build bằng `sed`.** Không dựng lại, không đổi mã, và nó chạy
được thật: thay `https://api.prod.vidu.com` bằng `https://api.stag.vidu.com` (cùng 25 byte) tại
byte 245.903 rồi chạy tạo phẩm đã vá, app in ra `API=https://api.stag.vidu.com v=4.8.1`. Chỗ hỏng
nằm sau đó: sha đổi từ `24e0e8d2` sang `033a4a22`. Tên file băm theo nội dung phải đổi theo, HTML
trỏ tới nó phải đổi theo, `integrity` trong `<script>` không khớp nữa nên trình duyệt từ chối
chạy file, và chuỗi khác độ dài thì mọi offset sourcemap lệch. Bạn vừa làm một tạo phẩm duy nhất
thành nhiều tạo phẩm khác sha — đúng chỗ đã đi để tránh.

**Suy môi trường từ `location.hostname`.** Rẻ nhất trong bảng (309/310/310ms, 0 lượt đi–về thêm).
Hai chỗ hỏng, cả hai đo được. Thứ nhất, bảng ánh xạ nằm **trong tạo phẩm** — `grep` ra nguyên văn:

```
var Ih={"prod.vidu.com":"https://api.prod.vidu.com","staging.vidu.com":"https://api.staging.v...
```

Thêm một môi trường là sửa bảng, là build lại, là quay về chỗ xuất phát: đây không phải cấu hình
lúc chạy, mà là cấu hình lúc build có thêm một khoá tra cứu. Thứ hai, hostname lạ rơi vào nhánh
mặc định **không báo gì** — tải cùng tạo phẩm ấy từ hai hostname không có trong bảng:

```
hostname=127.0.0.1    -> apiUrl=https://api.prod.vidu.com
hostname=localhost    -> apiUrl=https://api.prod.vidu.com
```

Preview deploy (`pr-1482.preview.vidu.app`) và tên miền tuỳ biến của khách
(`donhang.khachhang.com`) đều là hostname lạ, nên mỗi PR preview mặc định ghi thẳng vào backend
production — và nó chạy đúng, nên không ai phát hiện cho tới khi có người bấm Xoá. Nhánh không tra
được cấu hình phải **dừng lại báo lỗi**, không được rơi về production.

### Đánh đổi

- Bỏ `define` đi thì mất luôn khả năng cắt nhánh chết theo môi trường, nên đừng gộp hai thứ:
  `NODE_ENV` **phải** được thay lúc build vì nó quyết định nhánh nào bị xoá khỏi tạo phẩm
  (`CDH-04-02`). Phép phân định là "giá trị này có quyết định byte nào ra khỏi tạo phẩm không" —
  có thì để lúc build, không thì đẩy ra lúc chạy.
- `config.json` thành một tạo phẩm riêng có vòng đời riêng: phải `no-store` (không thì quay lại
  đúng bảng staleness ở trên), không bao giờ được 404, và phải lên trước HTML mới. Đổi lại
  `app.<hash>.js` giữ được `max-age=31536000, immutable`.
- Preload lấy lại được lượt đi–về nhưng buộc HTML phải nhắc tên `config.json`. Nếu sau này bạn băm
  tên file cấu hình theo nội dung để cache nó, HTML lại đổi theo mỗi deploy — mất đúng thứ vừa giữ
  được.
- Một lượt đi–về thêm (cách B không preload, cách D) là 60ms ở độ trễ 50ms và 155ms ở độ trễ 150ms
  **cho mọi lượt tải trang nguội**, kể cả những trang không gọi API nào. Đó là giá phải trả bằng
  thời gian người dùng, không phải bằng thời gian CI.
- Cách D có một ràng buộc bảng không thể hiện: muốn gọi bootstrap thì phải biết gọi vào đâu, nên
  nó bắt buộc cùng origin — nó không tự mang được địa chỉ của chính backend mà nó dùng để hỏi.

### Câu đào sâu

- "Nếu cấu hình có bí mật thì để `config.json` hay để `define`?" Chỗ hay gãy: nghĩ rằng đẩy ra lúc
  chạy thì bí mật an toàn hơn vì "không nằm trong bundle". Sai hướng: `config.json` phục vụ cho
  trình duyệt thì ai mở tab cũng tải được, y hệt bundle — chỉ khác chỗ nó còn dễ đọc hơn vì không
  bị minify. Cả hai đều công khai. Phép phân định không phải build hay runtime, mà là giá trị ấy
  có được gửi tới trình duyệt hay không; nếu có thì nó không còn là bí mật, và chỗ sửa nằm ở việc
  dời lời gọi ấy sang một tầng server.
- "Sao không đặt `max-age=0, must-revalidate` cho HTML thay vì `no-store`?" Chỗ hay gãy: coi 304
  là miễn phí. 304 tiết kiệm phần thân response, nhưng vẫn là một lượt đi–về đầy đủ, và nếu edge
  không được phép phục vụ bản cũ thì lượt đi–về đó đi tới tận origin — tức vẫn là +69ms trong phép
  đo ở trên, chỉ ít byte hơn. Với HTML vài KB thì phần byte gần như không đáng kể; thứ đắt là
  khoảng cách, không phải kích thước.
- "Làm sao chứng minh tạo phẩm ở staging và ở production là **một**?" Chỗ hay gãy: so tên file băm
  và dừng ở đó. Tên băm chỉ chứng minh nội dung khớp với cái tên, không chứng minh hai môi trường
  dùng chung một đối tượng. Phép kiểm đúng là tải file từ cả hai URL rồi so sha256 của byte nhận
  được; nếu khác nhau thì mọi kết quả QA trên staging chỉ nói về commit, không nói về tạo phẩm.

### Nối với

- `CDH-04-02` — mặt kia của cùng một cơ chế `define`. Ở đó giá trị **phải** được thay lúc build và
  tai nạn là nó không được thay; ở đây giá trị **không nên** được thay lúc build và tai nạn là nó
  bị thay.
- câu về `Cache-Control` của `index.html` (chưa viết) — cửa sổ 600 giây ở trên là cùng một cơ chế nhìn từ phía cache HTML.
- `CDH-03-06` — cùng hình dạng "bản cũ sống lâu hơn deploy", nhưng ở tầng service worker và với dữ
  liệu API thay vì cấu hình.
- Câu 117 và Câu 116 trong giáo án — HTML cũ trỏ bundle cũ, và bản cũ bản mới sống lẫn nhau.
- Câu 58 trong giáo án — `Cache-Control`, ETag và 304, phần nền cho bảng staleness ở trên.


---

## CDH-07-02: 70 biến môi trường của máy build nằm trong chunk chính vì một dòng `process.env[ten]`, và đổi tên biến xong khoá vẫn tải được từ bản cũ

### Tình huống

SPA dựng bằng Vite 6.4.2. `.env.production` có 6 biến, hai biến mang tiền tố `VITE_`:

```
VITE_API_URL=https://api.vidu.com
VITE_SENTRY_DSN=https://pub1234@o11.ingest.sentry.io/42
API_SECRET_KEY=sk_live_…
STRIPE_SECRET_KEY=sk_live_…
DATABASE_URL=postgres://app:…@db.noi-bo:5432/prod
APP_INTERNAL_TOKEN=tok_noi_bo_…
```

`vite.config.js` chép từ một câu trả lời trên diễn đàn, để mã cũ viết `process.env.X` khỏi phải sửa
khi chuyển từ Webpack sang:

```js
import { loadEnv } from 'vite';
export default ({ mode }) => ({
  define: { 'process.env': JSON.stringify(loadEnv(mode, process.cwd(), '')) },
});
```

Đoạn cấu hình ấy đứng yên 14 tháng, không ai báo gì. Ba tuần trước có người thêm một hàm tiện ích
để đọc cấu hình theo tên:

```ts
const lay = (ten: string) => process.env[ten];
export const cauHinh = { apiUrl: lay('VITE_API_URL') };
```

Hôm nay một báo cáo bảo mật gửi kèm ảnh chụp DevTools: `STRIPE_SECRET_KEY` nằm nguyên chuỗi trong
`assets/index-*.js`, ai mở tab Sources cũng đọc được. `grep -r sk_live src/` trả **0** dòng — bí mật
chưa bao giờ nằm trong mã nguồn, nó chỉ nằm trong `.env`, và `.env` thì đã ở `.gitignore` từ ngày
đầu. Phép quét bí mật trong CI, vốn tìm **tên** biến `STRIPE_SECRET_KEY` trong repo, báo sạch suốt
14 tháng và vẫn báo sạch sáng nay.

### Câu hỏi

Luật tiền tố `VITE_` vẫn đang đúng — `import.meta.env.API_SECRET_KEY` vẫn ra `undefined` — vậy khoá
vào bundle bằng đường nào? Một hàm ba mươi ký tự đổi được gì mà cấu hình 14 tháng không đổi? Và vì
sao đổi tên biến cho hết tiền tố rồi dựng lại vẫn không thu hồi được khoá?

### Thực sự đang xảy ra gì

Có ba đường lọt khác nhau trong cùng một dự án, và chỉ một trong ba nằm ở chỗ mọi người đang nhìn.

**Luật tiền tố vẫn đúng, đúng đến mức nó che mất chỗ hỏng.** Dựng thật với sáu biến trên, Vite 6.4.2:

| Cách viết | `API_SECRET_KEY` trong bundle |
|---|---|
| `import.meta.env.API_SECRET_KEY` | không — dịch thẳng thành `void 0` |
| dùng cả object `import.meta.env` (`{...}`, `Object.keys`, gán biến) | không — Vite thay bằng một object gồm **đúng 2 biến `VITE_`** cộng 5 biến dựng sẵn `BASE_URL MODE DEV PROD SSR` |
| `envPrefix: ''` | Vite **từ chối dựng**: `envPrefix option contains value '', which could lead unexpected exposure of sensitive information` |
| `envPrefix: ['VITE_', 'API_']` | **có** — `khoa: "sk_live_…"`, không một dòng cảnh báo |

Nên đường lọt không phải `import.meta.env`. Đường lọt là `define`, và nó nguy hiểm đúng vì nó có vẻ
đã an toàn 14 tháng.

**`define: { 'process.env': … }` thay cả cụm, rồi Rollup xén bớt — và phép xén ấy không phải một
ranh giới bảo mật.** esbuild thay `process.env` bằng một object literal đặt tên
`define_process_env_default`. Rollup sau đó **xoá được những thuộc tính không ai đọc**, với điều kiện
nó chứng minh được object không thoát ra ngoài. Đo cùng một `vite.config.js`, chỉ đổi cách mã đọc:

| Mã đọc `process.env` | byte bundle | số key còn trong object | 4 bí mật |
|---|---|---|---|
| `process.env.VITE_API_URL` | 843 | 1 | 0/4 |
| hai key tĩnh | 921 | 2 | 0/4 |
| `const e = process.env; e.VITE_API_URL` | 847 | 1 | 0/4 |
| `f(process.env)` với `f` nội tuyến được | 853 | 1 | 0/4 |
| `process.env.KHONG_CO ?? 'md'` | 815 | 1 | 0/4 |
| **`process.env[ten]`** | **5.235** | **70** | **4/4** |
| `{ ...process.env }` | 5.210 | 70 | 4/4 |
| `Object.keys(process.env)` | 5.229 | 70 | 4/4 |
| `JSON.stringify(process.env)` | 5.232 | 70 | 4/4 |

Bốn dòng cuối có chung một tính chất: Rollup không biết **key nào** sẽ bị đọc, nên phải giữ cả 70.
Đó là toàn bộ chỗ đổi. Cấu hình không đổi, danh sách biến không đổi, chỉ có một cặp ngoặc vuông.

70 biến ấy đến từ đâu, cộng đúng:

| Phần | Số biến |
|---|---|
| `process.env` của chính tiến trình `vite build` | 64 |
| thêm vào từ `.env.production` | 6 |
| `loadEnv(mode, cwd, '')` trả về | **70** |

Con số 64 đáng dừng lại: máy này chạy `vite build` từ một terminal tích hợp trong trình soạn thảo,
và 64 = 62 biến của shell + `NODE_ENV` do Vite đặt + 1 biến do một tiện ích của trình soạn thảo gắn
vào tiến trình build. Tập biến bị nướng vào tạo phẩm là **bất cứ thứ gì tiến trình build tình cờ
đang có**, không phải thứ ai đó viết ra trong một file.

Và 4.416 byte object ấy cộng đúng như sau. Bốn bí mật trong `.env` chỉ chiếm 200 byte, tức 4,5%;
95,5% còn lại là môi trường của máy build:

| Phần | Số biến | Byte |
|---|---|---|
| 2 biến `VITE_` — thứ thật sự định đưa ra client | 2 | 92 |
| 4 bí mật trong `.env` | 4 | 200 |
| `PATH` và `FPATH` của máy build | 2 | 1.179 |
| các biến còn lại của tiến trình build | 62 | 2.874 |
| cộng 70 cặp `key:value` | 70 | **4.345** |
| 69 dấu phẩy | | 69 |
| hai dấu ngoặc nhọn | | 2 |
| object trong bundle | | **4.416** |
| phần mã còn lại | | 819 |
| cả bundle đã minify | | **5.235** |

`HOME`, `USER`, `PWD`, `LOGNAME`, `SHELL`, `SSH_AUTH_SOCK` đều nằm trong đó, kèm đường dẫn tuyệt đối
của thư mục dự án. Trên CI thì tập ấy là tập biến của runner, tức là mọi secret đã `export` cho bước
build.

**Bản dựng bằng esbuild trần không hề có phép xén ấy.** Cùng `define`, cùng một lần đọc key tĩnh duy
nhất, gọi thẳng esbuild 0.25.12 không qua Rollup: **4.278 byte đã minify, đủ 68 biến, bí mật có
mặt** — 68 chứ không phải 70 vì phép đo này chạy ngoài tiến trình `vite build` nên thiếu 2 biến do
chính tiến trình ấy đặt. Đổi sang `define` theo từng key — `define: { 'process.env.VITE_API_URL': '"https://…"' }` —
ra **37 byte**, không bí mật nào. Cùng một ý định, hai hình dạng khác nhau, chênh nhau cả tập biến
môi trường của máy.

**Đường lọt thứ hai: source map giữ lại thứ bundle đã vứt đi.** File `cauhinh.ts` có một khoá dự
phòng cho lúc chạy máy lập trình viên:

```ts
const KHOA_DEV = 'sk_live_51DEVFALLBACK…';
export function layKhoa() {
  if (import.meta.env.DEV) return KHOA_DEV;
  return lay('API_SECRET_KEY');
}
```

Dựng production, `import.meta.env.DEV` thành `false`, cả nhánh bị loại. Đo:
`grep` trong `.js` → **0**; `grep` trong `.js.map` → **1**. Source map mang `sourcesContent`, tức là
**toàn văn mã nguồn gốc**, không phải mã sau khi loại nhánh chết. Bí mật chưa bao giờ ở trong file
JS và vẫn tải về được.

Đặt `sourcemap: 'hidden'` **không** đóng đường này. Đo: bundle không còn dòng `//# sourceMappingURL`
(kiểm bằng `fetch` trong Chrome: `false`), nhưng file `.map` vẫn được ghi ra `dist/` và vẫn được
đẩy lên. Tên nó là tên bundle cộng `.map` — ai đọc được tên bundle thì đoán được tên map.

**Đường lọt thứ ba: bí mật rơi vào chunk mà `index.html` không nhắc tới.** Khi màn hình thanh toán
được `import()` động, đo được hai file: `index-CM9PMA_p.js` (2.015 byte, 0 bí mật) và
`thanhtoan-tp1q1Sho.js` (4.514 byte, **có** bí mật). `index.html` chỉ trỏ tới file thứ nhất; chunk
thứ hai chỉ tải khi người dùng bấm. Mở trang chủ rồi nhìn tab Network sẽ không bao giờ thấy nó.

### Cách chứng minh

**1. Phân biệt ba câu hỏi khác nhau, đừng gộp.** "Biến có tiền tố không", "tên biến có trong tạo
phẩm không", "giá trị biến có trong tạo phẩm không" là ba phép đo cho ba kết quả khác nhau. Đo được
trên đúng một dự án:

| Phép quét | Bản `envPrefix: ['VITE_','API_']` | Bản `define` cả object |
|---|---|---|
| `grep 'API_SECRET_KEY'` trong bundle | **0** | 1 |
| `grep` giá trị `sk_live_…` trong bundle | **1** | 1 |

Cột trái là lý do phép quét CI báo sạch: khi giá trị được nội tuyến thẳng vào chỗ dùng, **tên biến
biến mất khỏi tạo phẩm**, chỉ còn giá trị. Quét theo tên là quét thứ không còn ở đó.

**2. Quét theo giá trị, trên `dist/`, không phải trên `src/`.** Lấy từng giá trị trong
`loadEnv(mode, cwd, '')` rồi tìm chuỗi đó trong mọi file của `dist/`. Đo trên bản hỏng: **41 trong
42 biến có giá trị dài từ 8 ký tự trở lên đều nằm trong bundle**; biến duy nhất trượt là `_`, biến
mang đường dẫn của chính chương trình đang chạy nên khác nhau giữa lần build và lần quét. Quét
`src/` không bao giờ ra gì: bí mật không đi qua mã nguồn.

**3. Đếm key trong `define_process_env_default`, đừng đếm byte bundle.** Byte bundle của một ứng
dụng thật lớn tới mức 4.416 byte biến mất trong nhiễu. Số key trong object ấy thì không:
1 key là lành, 70 key là hỏng, không có vùng xám ở giữa.

**4. Đo cả `.map` như đo `.js`.** Phép quét phải chạy trên **mọi file sẽ được tải lên**, kể cả
`.map`, `.json`, `.css`. Chỉ quét `*.js` là bỏ sót đúng cái đường lọt mà không ai nghĩ tới.

**5. Quét từng file, đừng quét thư mục.** Với bản tách chunk, `grep -r` trên `dist/` vẫn ra kết quả,
nhưng câu trả lời "có bí mật trong dist" khác câu trả lời "bí mật ở file nào". Chỉ khi in ra tên
file mới thấy nó ở `thanhtoan-*.js` chứ không ở entry — và biết rằng nhìn Network của trang chủ sẽ
không phát hiện được.

### Cách sửa

Việc đầu tiên không phải sửa build. **Thu hồi và cấp lại `STRIPE_SECRET_KEY`, `API_SECRET_KEY`,
`APP_INTERNAL_TOKEN`, và đổi mật khẩu trong `DATABASE_URL`.** Khoá đã ở trên Internet; mọi việc sau
đó chỉ là chặn lần sau.

Sau đó, `define` theo **từng key trong danh sách trắng viết tay**, không bao giờ thay cả cụm:

```js
// vite.config.js
import { loadEnv } from 'vite';

/** Đúng những biến được phép ra client. Thêm biến vào đây là một quyết định, không phải một thao tác. */
const DUOC_PHEP = ['VITE_API_URL', 'VITE_SENTRY_DSN'];

export default ({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const thieu = DUOC_PHEP.filter((k) => !env[k]);
  if (thieu.length) throw new Error(`thiếu biến bắt buộc: ${thieu.join(', ')}`);
  return {
    define: Object.fromEntries(
      DUOC_PHEP.map((k) => [`process.env.${k}`, JSON.stringify(env[k])]),
    ),
  };
};
```

Đo được với esbuild gọi trực tiếp: hình dạng này ra **37 byte**, và kết quả không phụ thuộc vào việc
mã đọc bằng key tĩnh hay key động — vì không có object nào để mà đọc động.

Rồi một phép quét chạy sau mỗi lần build, so **giá trị**, trên **mọi file**:

```js
// quet-bi-mat.mjs — chạy sau `vite build`, exit 1 nếu có
import { loadEnv } from 'vite';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DUOC_PHEP = new Set(['VITE_API_URL', 'VITE_SENTRY_DSN']);
const env = loadEnv('production', process.cwd(), '');

const tep = [];
(function di(d) {
  for (const t of readdirSync(d)) {
    const p = join(d, t);
    statSync(p).isDirectory() ? di(p) : tep.push(p);      // .js, .css, .map, .json — tất cả
  }
})('dist');

const loi = [];
for (const [ten, giaTri] of Object.entries(env)) {
  if (DUOC_PHEP.has(ten) || giaTri.length < 8) continue;  // giá trị quá ngắn sẽ trùng ngẫu nhiên
  for (const p of tep) if (readFileSync(p, 'utf8').includes(giaTri)) loi.push(`${ten} → ${p}`);
}
if (loi.length) { console.error('bí mật nằm trong tạo phẩm:\n' + loi.join('\n')); process.exit(1); }
```

Và source map thì sinh ra rồi **xoá khỏi thư mục sẽ tải lên**, chứ không giấu:

```bash
# vite.config.js đặt build.sourcemap: true — KHÔNG dùng 'hidden'
sentry-cli sourcemaps upload ./dist && find ./dist -name '*.map' -delete
```

Những biến thật sự đổi theo môi trường triển khai mà không đáng dựng lại thì không đi qua `define`
nữa: để chúng trong một `/cau-hinh.json` đặt cạnh `index.html`, không băm tên, `Cache-Control:
no-store`, và fetch một lần lúc khởi động.

### Vì sao cách sửa hiển nhiên lại sai

**Đổi tên biến cho hết tiền tố rồi dựng lại.** Đây là chỗ hỏng nặng nhất, vì nó *trông như* đã xong:
bundle mới sạch thật. Dựng hai bản rồi đặt cạnh nhau trong một thư mục phục vụ tĩnh — đúng hình dạng
của CDN, nơi tạo phẩm băm tên chồng lên nhau chứ không thay thế nhau — rồi đo bằng Chrome
153.0.8010.53 qua CDP:

| Yêu cầu | Mã HTTP | Byte máy chủ trả | Khoá server | Khoá dự phòng dev | Đường dẫn máy build |
|---|---|---|---|---|---|
| `index.html` → `/assets/index-B7COUA11.js` (bản mới) | 200 | 811 | không | không | không |
| `/assets/index-OFyxUIan.js` (bản cũ) | **200** | 5.264 | **có** | không | **có** |
| `/assets/index-OFyxUIan.js.map` (bản cũ) | **200** | 641 | không | **có** | không |

Bản cũ vẫn trả 200. Ai từng mở trang trước hôm sửa đều có URL ấy trong lịch sử, trong HAR, trong log
CDN, trong mọi bộ thu thập. Đổi tên biến làm bundle **mới** sạch; nó không chạm được vào bundle
**cũ**, và cũng không làm khoá hết hiệu lực. Đổi tên không phải thu hồi.

**Xoá `.env` khỏi repo, thêm vào `.gitignore`.** Nó đã ở `.gitignore` từ đầu. Đó chính là lý do
`git grep` và phép quét repo báo sạch suốt 14 tháng, trong khi tạo phẩm thì không sạch. Hai thứ được
quét là hai thứ khác nhau.

**Thêm một bước `grep` bí mật vào CI rồi coi như đã chặn.** Phụ thuộc vào việc grep cái gì và grep ở
đâu. Đo trên esbuild 0.25.12, cùng một khoá viết theo sáu cách khác nhau, sau `--minify`:

| Bí mật nằm trong mã dưới dạng | Sau minify | `grep` chuỗi gốc |
|---|---|---|
| `"sk_live_51AAAA…"` | nguyên vẹn | **thấy** |
| `"sk_live_" + "51BBBB…"` | **gộp lại thành một chuỗi** | **thấy** |
| `["sk","live","51CCCC…"].join("_")` | không gộp, giữ nguyên mảng | không thấy |
| `"sk_live_…mậtKhẩu…"` (có ký tự ngoài ASCII) | `\u1EAD`, `\u1EA9` — esbuild gọi trực tiếp mặc định `charset=ascii` | không thấy |
| cùng chuỗi ấy dựng qua Vite | nguyên vẹn — Vite đặt `charset: 'utf8'` | **thấy** |
| `atob("c2tfbGl2…")` | nguyên | không thấy |

Minify **không** tách chuỗi ra; ngược lại, nó còn gộp `"a" + "b"` thành một chuỗi, tức là làm `grep`
dễ thấy hơn. Chỗ `grep` trượt là khác: giá trị bị mã hoá, hoặc bị escape theo bảng mã, hoặc — thường
gặp nhất — phép quét đi tìm **tên** biến trong khi tạo phẩm chỉ còn **giá trị**.

**Tắt source map cho production.** Chữa được đúng đường lọt thứ hai và đổi lấy việc không đọc được
stack trace nào trong Sentry. `sourcemap: 'hidden'` nghe như là lối giữa — đo được nó chỉ bỏ dòng
`//# sourceMappingURL`, file `.map` vẫn nằm trong `dist/` và vẫn trả 200 ở tên đoán được. Cái cần bỏ
là **file**, không phải cái con trỏ tới file.

**Xáo giá trị khoá trước khi nhúng.** `atob`, `.join()`, XOR đều làm `grep` trượt — và không làm gì
khác. Mã chạy trên máy người dùng thì máy người dùng phải khôi phục được giá trị, nên giá trị vẫn
lấy ra được trong một dòng ở console. Kết quả duy nhất là phép quét của chính đội mình cũng trượt
theo.

### Đánh đổi

- Danh sách trắng viết tay nghĩa là thêm một biến client phải sửa `vite.config.js`, và quên sửa thì
  build **ném lỗi** chứ không âm thầm ra `undefined`. Đổi một bước thủ công lấy việc không bao giờ
  phải hỏi "lần này trong bundle có gì".
- Phép quét theo giá trị chỉ thấy được những giá trị mà nó đang cầm. Bí mật chỉ tồn tại trong kho
  secret của CI mà không `export` vào bước quét thì nó không thấy — nên bước quét phải chạy **cùng
  môi trường** với bước build, và như vậy nó cũng kế thừa đúng rủi ro ấy.
- Ngưỡng 8 ký tự bỏ qua 26 biến: 25 biến có giá trị dài 1–7 ký tự và 1 biến rỗng. Hạ ngưỡng xuống thì `LANG=vi_VN` hay `SHLVL=1` khớp bừa và
  phép quét trở thành tiếng ồn. Ngưỡng nào cũng là đánh đổi giữa bỏ sót và báo nhầm; con số 8 ở đây
  đến từ việc đo, không phải từ nguyên tắc.
- Chuyển sang `/cau-hinh.json` lúc chạy tốn thêm một round-trip trước khi ứng dụng khởi động được, và
  thêm một file không được cache. Đổi lại đổi cấu hình không cần dựng lại, và giá trị không bao giờ
  nằm trong một tạo phẩm băm tên sống mãi trên CDN.
- Xoá `.map` sau khi tải lên Sentry nghĩa là mất khả năng tự mở source map bằng DevTools trên
  production. Đó là mất thật, và là cái giá của việc `sourcesContent` chứa toàn văn mã nguồn.

### Câu đào sâu

- "Cùng một `vite.config.js` mà bản này lọt bản kia không — cái gì quyết định?" Chỗ hay gãy: trả lời
  "Vite lọc theo tiền tố". Không phải. `define` không lọc gì cả; thứ quyết định là Rollup có chứng
  minh được object literal ấy không thoát ra ngoài hay không. Ứng viên khá sẽ nói được ranh giới:
  key tĩnh thì xén, key động hoặc trải object thì giữ cả 70. Ứng viên giỏi sẽ nói thêm rằng đó là
  một phép tối ưu, không phải một bảo đảm — bản esbuild trần cùng cấu hình ấy giữ nguyên cả tập biến
  ngay cả khi chỉ đọc một key tĩnh, và một lần nâng phiên bản công cụ build có thể đổi kết quả mà
  không đổi dòng mã nào.
- "Đã đổi tên biến và bundle mới sạch. Còn phải làm gì nữa?" Chỗ hay gãy: coi bundle sạch là xong.
  Phải thu hồi khoá, vì tạo phẩm cũ vẫn trả 200 trên CDN — đo được — và vì khoá đã nằm trong lịch sử
  trình duyệt của mọi người dùng cũ. Ứng viên giỏi sẽ hỏi ngược: khoá ấy ký được những thao tác nào,
  và trong khoảng từ lần deploy hỏng đến bây giờ có thao tác nào lạ không.
- "Bí mật không có trong `.js` mà có trong `.map` thì mức nghiêm trọng khác gì?" Chỗ hay gãy: nghĩ
  không có `//# sourceMappingURL` thì không ai tìm được. Tên `.map` suy ra từ tên bundle; đo được
  `fetch` thẳng tên đoán ra trả 200. Khác biệt thật nằm ở chỗ khác: `.map` chứa **toàn văn mã nguồn
  gốc**, nên nó lộ cả những thứ đã bị loại khỏi bundle — nhánh chết, mã chưa bật, tên nội bộ — tức
  là nhiều hơn chứ không phải ít hơn `.js`.
- "Vì sao quét `src/` không bao giờ ra?" Chỗ hay gãy: nghĩ `.gitignore` là một lớp bảo vệ. Nó chỉ
  quyết định file có vào Git hay không, không quyết định giá trị có vào tạo phẩm hay không. Ranh giới
  cần quét là ranh giới **đi lên máy người dùng**, và ranh giới ấy là `dist/`.

### Nối với

- `CDH-07-01` — cùng cơ chế nướng cấu hình vào lúc build; ở đó cái nướng vào là giá trị sai, ở đây là
  giá trị không được phép ra ngoài.
- câu về file tĩnh không băm tên (chưa viết) — mặt còn lại của cái bẫy: tạo phẩm cũ sống trên CDN sau khi bản mới đã lên. Ở đó nó
  làm hỏng hành vi, ở đây nó làm cho việc sửa không phải là việc thu hồi.
- `CDH-04-02` — cũng là một biến môi trường bị thay lúc build và không ai nhìn kết quả; ở đó
  `NODE_ENV` không được thay nên bản dev của React ra production, ở đây cả 70 biến được thay và
  không ai đếm.
- `CDH-04-03` — tách route làm đổi **file nào chứa gì**; đây là lý do phép quét chỉ nhìn entry chunk
  bỏ sót bí mật nằm trong `thanhtoan-*.js`.
- Câu 77 (CSP, refresh token rotation, access token lifetime và logout thực sự invalidate cái gì) —
  cùng một phân định: đổi thứ mình cầm không bằng làm thứ đã phát ra hết hiệu lực.
- Câu 117 (dynamic import chunk trả 404 sau deployment vì HTML cũ tham chiếu bundle cũ) — cùng sự
  thật về vòng đời tạo phẩm băm tên, nhìn từ phía chúng **còn sống quá lâu** thay vì phía chúng
  **chết quá sớm**.
- Không có liên kết sang giáo án cho phần source map: `ly-thuyet/` chưa có câu nào về source map,
  `sourcesContent`, hay `sourcemap: 'hidden'`. Ghi ra để biết chỗ trống này là cố ý.


---

## CDH-07-04: Lockfile ghim đủ 109 gói, `npm ci` dựng 62 trên máy lập trình viên và 60 trên CI, cả hai đều thoát 0

### Tình huống

Bảng điều khiển nội bộ. `package.json` ghim **cả bốn** phụ thuộc trực tiếp về con số chính xác,
không một dấu `^`:

```jsonc
"dependencies":    { "react": "18.3.1", "react-dom": "18.3.1" },
"devDependencies": { "vite": "5.4.11", "@vitejs/plugin-react": "4.3.4" }
```

`package-lock.json` (`lockfileVersion: 3`) nằm trong repo, đã commit. Job build của CI chạy trên
ảnh Linux, một dòng: `npm install && npm run build`.

Ticket:

- "Job build đỏ ở commit chỉ sửa một dòng CSS. Log: `Error: Cannot find module
  @rollup/rollup-linux-x64-gnu`."
- "Chạy lại lần ba thì xanh, lần bốn lại đỏ."
- "Máy mình `npm run build` chạy ngon. Không ai đụng vào rollup, vite hay `package.json` cả."

Người trực đề xuất hai việc: đổi `npm install` thành `npm ci`, và ghim thêm vài phiên bản nữa cho
chắc. Cả hai đều có lý do đúng lẫn lý do sai, và chúng không nằm ở chỗ người ta nghĩ.

### Câu hỏi

Lockfile có 109 mục, **105** trong đó là phụ thuộc gián tiếp, mỗi mục một số phiên bản chính xác
kèm một chuỗi `integrity` sha512. Vậy còn chỗ nào để trôi? Trên đúng lần lấy mã ấy, `npm install`
và `npm ci` có ra hai cây khác nhau không — đo, đừng suy từ tên lệnh. Và vì sao `npm ci`, lệnh
được gọi là "cài theo đúng khoá", vẫn dựng ra một cây **không có `@rollup/*` nào cả** rồi thoát 0
mà không in một dòng cảnh báo?

### Thực sự đang xảy ra gì

**Lockfile không mỏng như ta tưởng.** Đếm chính file trong repo:

| đo trên `package-lock.json` của dự án ở "Tình huống" | số mục |
|---|---|
| tổng mục | 109 |
| phụ thuộc **trực tiếp** (`react` · `react-dom` · `vite` · `@vitejs/plugin-react`) | 4 |
| phụ thuộc **gián tiếp** | 105 |
| mục có `version` là con số chính xác | 109 |
| mục có `integrity` sha512 | 109 |
| mục mang `os` hoặc `cpu` | 50 |
| trong số đó mang cả `libc` | 14 |

Mọi phụ thuộc gián tiếp đều đã bị ghim, kèm chữ ký nội dung. Nên giả thuyết "npm install giải lại
đồ thị nên một bản vá gián tiếp lọt vào" phải đo mới tin được. Đo: dựng một registry npm cục bộ để
điều khiển đúng lúc bản vá xuất hiện. `ltop@1.0.0` phụ thuộc `ldeep: "^1.0.0"`; app ghim
`"ltop": "1.0.0"`; lockfile commit vào repo ghi `ldeep@1.0.0`; **sau đó** `ldeep@1.0.1` lên
registry. Ba lượt mỗi ô, kết quả giống nhau cả ba:

| lần lấy mã | `npm install` | `npm ci` |
|---|---|---|
| **có** lockfile | exit 0, `ldeep@1.0.0` | exit 0, `ldeep@1.0.0` |
| **vắng** lockfile | exit 0, `ldeep@`**`1.0.1`** | **exit 1** · `EUSAGE`, không cài gì |
| `package.json` đổi sang `^1.2.0`, lockfile còn `1.0.0` | exit 0, `ltop@1.2.0` + `lnew@1.0.2` | **exit 1** · `Invalid: lock file's ltop@1.0.0 does not satisfy ltop@1.2.0` |

Làm lại trên chính dự án 109 mục ở trên, ba lượt mỗi lệnh: cả `npm install` lẫn `npm ci` đều ra
**62 gói, băm danh sách `đường-dẫn@phiên-bản` bằng nhau ở cả sáu lượt** (`bf2042bf3ef0b7b8`), và
không lượt nào ghi lại lockfile.

Vậy **hàng đầu của bảng là chỗ trực giác sai**: có lockfile trong lần lấy mã thì hai lệnh ra cùng
một cây. Từ npm 7, `npm install` đọc lockfile trước và chỉ đụng tới phần nào lockfile **không thoả
được** `package.json`. Nó trôi đúng hai điều kiện, và cả hai đều nhìn thấy được:

1. **Lockfile không có mặt trong lần lấy mã.** Ở CI, chuyện này xảy ra vì `.dockerignore`, vì một
   `COPY package.json ./` thiếu vế thứ hai, hoặc vì `package-lock.json` bị đưa vào `.gitignore` từ
   một sự cố cũ. Khi ấy npm giải lại toàn bộ 105 mục gián tiếp về **bản mới nhất trong dải, tại
   đúng thời điểm chạy** — và lần chạy trước với lần chạy sau một đợt publish cho hai cây khác nhau.
2. **Lockfile lệch với `package.json`.** Một lần merge lấy `package.json` từ nhánh này và
   `package-lock.json` từ nhánh kia là đủ. Đo ở hàng thứ ba: npm giải lại nhánh cây bị lệch, và
   phụ thuộc gián tiếp **mới** đi kèm thì không có gì ghim — `ltop@1.2.0` kéo theo `lnew: "^1.0.0"`,
   registry có 1.0.0 · 1.0.1 · 1.0.2, npm lấy **1.0.2**. Tất cả những gì nó in ra là
   `added 3 packages in 233ms`. Không một chữ nói rằng lockfile vừa bị viết lại.

**Nhưng triệu chứng ở "Tình huống" không phải do cái nào trong hai cái đó**, và đây là chỗ thứ hai
trực giác sai: `npm ci` cũng **không** dựng ra 109 mục. Cùng một lockfile, chỉ đổi nền tảng đích:

| `npm ci`, **cùng một** `package-lock.json` | gói dựng ra | exit | công cụ build nhận được | số dòng `warn` |
|---|---|---|---|---|
| darwin/arm64 — máy lập trình viên | 62/109 | 0 | `@esbuild/darwin-arm64` `@rollup/rollup-darwin-arm64` `esbuild` `vite` | 0 |
| `--os=linux --cpu=x64`, **không nói `libc`** | **60**/109 | 0 | `@esbuild/linux-x64` `esbuild` `vite` — **không `@rollup/*` nào** | 0 |
| `--os=linux --cpu=x64 --libc=glibc` | 62/109 | 0 | `@esbuild/linux-x64` `@rollup/rollup-linux-x64-gnu` `esbuild` `vite` | 0 |
| `--os=linux --cpu=x64 --libc=musl` | 61/109 | 0 | `@esbuild/linux-x64` `@rollup/rollup-linux-x64-musl` `esbuild` `vite` | 0 |
| darwin/arm64, `NODE_ENV=production` | **5**/109 | 0 | `—` (cả `vite` lẫn `esbuild` đều vắng) | 0 |

Năm cây khác nhau, một lockfile, năm lần exit 0, không dòng cảnh báo nào. `optionalDependencies`
được lockfile ghi **đầy đủ cả 50 biến thể** kèm `os`/`cpu`/`libc`, nhưng npm chỉ trải xuống đĩa
những biến thể khớp nền tảng đang chạy — và khi `libc` không xác định được, **không** biến thể
`@rollup/*` nào khớp, nên nhánh ấy trống. Gỡ `@rollup/*` khỏi một cây chạy được rồi `vite build`
cho đúng lỗi trong ticket:

```
Error: Cannot find module @rollup/rollup-darwin-arm64. npm has a bug related to optional
dependencies (https://github.com/npm/cli/issues/4828). Please try `npm i` again after
removing both package-lock.json and node_modules directory.
```

Còn cái bẫy trong ticket ("ghim thêm cho chắc") thì đo được thẳng. Giữ nguyên `package.json` với cả
bốn phụ thuộc trực tiếp đã ghim con số chính xác, xoá lockfile rồi `npm i` ở hai mốc cách nhau mười
tháng (`--before=2024-12-01` so với hôm nay):

| | |
|---|---|
| mục lockfile | 101 → 109 |
| mục **đổi phiên bản** | **51** |
| trong 51 mục ấy, số là phụ thuộc **trực tiếp** | **0** |
| mục thêm mới · mục biến mất | 12 · 4 |

Ghim trực tiếp không chạm được vào chỗ trôi. Chỗ trôi là 105 mục còn lại.

### Cách chứng minh

**1. Đếm lockfile trước khi tranh luận về nó.** Một lệnh, trả lời luôn câu "lockfile có ghi phụ
thuộc gián tiếp không":

```js
const j = require('./package-lock.json'), p = j.packages[''];
const truc = new Set([...Object.keys(p.dependencies ?? {}), ...Object.keys(p.devDependencies ?? {})]);
const k = Object.keys(j.packages).filter(Boolean);
const ten = x => x.slice(x.lastIndexOf('node_modules/') + 13);
console.log('tổng', k.length, '· trực tiếp', k.filter(x => truc.has(ten(x))).length,
  '· có integrity', k.filter(x => j.packages[x].integrity).length,
  '· gắn os/cpu/libc', k.filter(x => j.packages[x].os || j.packages[x].cpu || j.packages[x].libc).length);
// tổng 109 · trực tiếp 4 · có integrity 109 · gắn os/cpu/libc 50
```

**2. Dựng lại cây của CI trên máy mình, không cần máy Linux.** `npm ci` nhận `--os`, `--cpu`,
`--libc` từ npm 10.4. Đây là phép đo tách "CI hỏng" khỏi "máy CI hỏng":

```bash
rm -rf node_modules && npm ci --os=linux --cpu=x64          # 60 gói, @rollup/* trống
rm -rf node_modules && npm ci --os=linux --cpu=x64 --libc=glibc   # 62 gói, có rollup-linux-x64-gnu
```

**3. So hai cây bằng băm, không bằng mắt.** `npm ls` in ra cây đã thu gọn; cái cần so là thứ thật
nằm trên đĩa:

```bash
find node_modules -name package.json -maxdepth 4 \
  | xargs -I{} node -p "const j=require('{}');j.name+'@'+j.version" \
  | sort | shasum -a 256
```

Sáu lượt `npm install`/`npm ci` trên cùng lockfile cho cùng một băm `bf2042bf…`; đổi sang đích
Linux thì băm đổi. Một con số so được, thay cho việc đọc 62 dòng.

**4. Băm tạo phẩm — đừng so kích thước.** Build cùng mã nguồn trên hai cây cách nhau 51 phiên bản
gián tiếp:

| cây | `@babel/core` | tên file vite đặt | byte | sha256 (24 ký tự đầu) |
|---|---|---|---|---|
| mốc 2024-12 | 7.26.0 | `index-I3gND_u3.js` | 142.425 | `30bd8a0e0d8688cb47b952c2` |
| hôm nay | 7.29.7 | `index-But8Nh4B.js` | 142.425 | `f6a456415b3cc22f21e7592f` |
| mốc 2024-12, dựng lại lần hai | 7.26.0 | `index-I3gND_u3.js` | 142.425 | `30bd8a0e0d8688cb47b952c2` |

Kích thước **bằng nhau tuyệt đối**, gzip cũng bằng (45,70 kB). Băm khác. 5.663 byte khác nhau trên
142.425 (4,0%), chỗ lệch đầu tiên ở offset 18 và là minifier đổi tên định danh. Hàng thứ ba nói
điều quan trọng nhất: cùng một cây thì build ra đúng cùng một băm, nên **biến duy nhất là cây**.
Vite đã đặt băm nội dung vào tên file sẵn rồi — chỉ cần ghi lại tên file ấy sau mỗi lần build là có
cổng phát hiện, không tốn thêm bước nào.

**5. Đổi `npm install` thành `npm ci` để biến trôi thầm thành exit 1 có tên gói.** Đây vừa là cách
sửa vừa là phép đo: nếu lockfile đang lệch, `npm ci` nói ra đúng gói nào lệch và lệch kiểu gì —
`Invalid: lock file's ltop@1.0.0 does not satisfy ltop@1.2.0`, `Missing: lnew@1.0.2 from lock
file`. `npm install` ở đúng chỗ ấy in `added 3 packages`.

### Cách sửa

Ba việc, theo thứ tự lợi ích trên công sức.

**`npm ci` ở mọi job CI.** Nó không làm cây "đúng hơn" khi lockfile khoẻ — đo rồi, cùng băm
`bf2042bf…`. Cái nó mua là: hai điều kiện trôi ở trên chuyển từ "exit 0, ba tuần sau mới biết"
thành **exit 1 ngay ở bước cài, kèm tên gói**. Và nó xoá sạch `node_modules` trước khi dựng, nên
không lần chạy nào thừa hưởng trạng thái của lần trước.

**Chốt nền tảng của bước cài.** Lỗi `@rollup/*` không đến từ lệnh cài mà từ việc cây được dựng cho
một nền tảng không phải nền tảng chạy build. Chạy `npm ci` trong **chính ảnh** sẽ chạy `npm run
build`, đừng cài ở một ảnh rồi mang `node_modules` sang ảnh khác — đó là chỗ `libc` trượt. Nếu vẫn
phải mang qua, thêm một dòng kiểm sau bước cài, thoát khác 0 khi thiếu:

```bash
node -e 'require("rollup/dist/native.js")' || { echo "cây thiếu gói nhị phân của rollup"; exit 1; }
```

**Đừng đặt `NODE_ENV=production` trước bước cài.** Đo được 5/109 gói, exit 0, không cảnh báo — cả
`vite` lẫn `esbuild` biến mất, và lỗi nổ ở bước sau dưới dạng "không tìm thấy lệnh". Đặt nó ở bước
build, không đặt ở bước cài.

### Vì sao cách sửa hiển nhiên lại sai

**Ghim mọi phụ thuộc trực tiếp về con số chính xác.** Ở "Tình huống" cả bốn đã ghim sẵn rồi. Đo:
51 mục đổi phiên bản, **0** trong số đó là trực tiếp. Ghim trực tiếp khoá 4 mục và bỏ ngỏ 105 mục.
Nó còn chặn cả bản vá an ninh của chính 4 mục ấy, nên trả giá thật để mua một thứ không tồn tại.

**Làm theo đúng lời rollup bảo.** Thông báo lỗi khuyên `removing both package-lock.json and
node_modules directory` rồi `npm i`. Trên máy đang hỏng thì đúng — cây được dựng lại cho nền tảng
đang chạy. Nhưng nó cũng là **đúng cái thao tác duy nhất** giải lại 105 mục gián tiếp về bản mới
nhất trong dải: đo ở mục trên là 51 mục đổi, 12 thêm, 4 mất. Lời khuyên này chữa máy của bạn và
đưa cho bạn một cây khác với cây trong repo. Cách đúng là xoá `node_modules` thôi, giữ lockfile,
rồi `npm ci`.

**Tin rằng `npm ci` dựng đúng cây trong lockfile.** Bảng năm hàng ở trên: 62 · 60 · 62 · 61 · 5,
cùng một lockfile, cùng exit 0. `npm ci` dựng đúng **tập con của lockfile khớp với nền tảng và với
`--omit` đang có hiệu lực**. Lockfile ghi cả 50 biến thể nền tảng cho bạn; nó không hứa cái nào
được trải ra đĩa.

**So kích thước tạo phẩm giữa hai lần build để phát hiện trôi.** Đo: 51 phiên bản gián tiếp đổi,
bundle lệch **0 byte** (142.425 cả hai), gzip cũng lệch 0. Kích thước mù ở đây. Băm thì không —
nhưng băm mù theo chiều ngược lại: dựng một dự án có gói trôi mà **không được import**, cây khác
nhau mà bundle ra đúng 743 byte và đúng `sha256 2394b40f…` ở cả hai cây. Băm tạo phẩm là phép thử
một chiều: băm đổi thì cây chắc chắn đã đổi; băm không đổi thì không kết luận được gì.

### Đánh đổi

- `npm ci` xoá sạch `node_modules` mỗi lần: đo được cả `node_modules/.cache/` lẫn một file lạ đặt
  thẳng trong `node_modules/` đều biến mất. Cache của vite, babel hay eslint sống ở đó thì chết
  theo mỗi lần chạy. Đưa cache ra ngoài `node_modules` trước khi đổi lệnh.
- `npm ci` đỏ khi lockfile lệch — đó chính là thứ ta mua, nhưng nó cũng đỏ ở PR sửa `package.json`
  một cách hoàn toàn đúng mà tác giả quên chạy `npm install` để cập nhật lockfile. Chi phí là một
  vòng CI và một commit; đổi lại là không bao giờ có lần cài thầm.
- `--os` · `--cpu` · `--libc` dựng lại được cây của nền tảng khác nhưng **không chạy được mã của
  nó**: gói nhị phân linux nằm trên đĩa macOS thì `require` vẫn ném. Chúng dùng để trả lời "CI nhận
  được những gói nào", không trả lời "CI chạy có đúng không".
- `integrity` được **cả hai** lệnh thực thi: đổi nội dung tarball mà giữ nguyên số phiên bản thì cả
  `npm ci` lẫn `npm install` đều exit 1 với `EINTEGRITY` và in ra cả băm mong đợi lẫn băm nhận được.
  Nhưng nó chỉ bảo vệ những mục lockfile **đã biết** — mục được giải mới ở lần cài lệch thì lấy
  `integrity` từ chính registry lúc đó, không có gì để đối chiếu.
- Ghim phụ thuộc gián tiếp bằng `overrides` thì với tới được 105 mục, nhưng đó là công cụ giải xung
  đột chứ không phải công cụ tái lập — xem `CDH-04-08` cho phần nó làm hỏng app kiểu khác.

### Câu đào sâu

- **"Lockfile có ghim phụ thuộc gián tiếp không?"** Chỗ hay gãy: trả lời "không, nên mới trôi" —
  đó là cách `npm-shrinkwrap` thời npm 5 được kể lại, không phải `lockfileVersion: 3`. Đo được
  105/109 mục là gián tiếp, 109/109 có phiên bản chính xác và `integrity`. Ai trả lời "có" rồi
  dừng cũng chưa xong: câu tiếp theo là "vậy chỗ nào còn trôi", và đáp án là 50 mục mang
  `os`/`cpu`/`libc`, nơi lockfile ghi đủ mà cây chỉ nhận một phần.
- **"`npm install` và `npm ci` khác nhau ở cây ra hay ở chỗ khác?"** Chỗ hay gãy: nói `npm install`
  giải lại đồ thị nên ra cây mới. Đo trên dự án thật: sáu lượt, cùng băm cây `bf2042bf…`. Khác
  nhau ở **cái chúng làm khi lockfile không dùng được** — một bên im lặng viết lại lockfile, một
  bên exit 1 kèm tên gói. Câu hỏi nối tiếp: kể **hai** điều kiện làm `npm install` trôi, và điều
  kiện nào trong hai cái đó `npm ci` phát hiện được ở CI mà `npm install` thì không.
- **"Hai người cùng `npm install` trên hai máy có ra hai cây không?"** Chỗ hay gãy: quy cho
  `node_modules` cũ trên máy một người. Đo: có lockfile thì `npm install` hoà giải `node_modules`
  cũ về đúng lockfile và in `changed 1 package` — cây cũ không sống sót. Hai cây khác nhau thật khi
  hai máy khác **nền tảng**: 62 gói trên darwin/arm64, 60 trên linux/x64 không xác định được `libc`,
  cùng một lockfile.
- **"Làm sao phát hiện rẻ nhất rằng cây đã trôi?"** Chỗ hay gãy: đề xuất so kích thước bundle. Đo:
  51 phiên bản đổi, lệch 0 byte. Băm tạo phẩm bắt được, nhưng phải nói rõ nó chỉ đúng một chiều —
  cây đổi ở gói không được import thì băm đứng yên. Muốn hai chiều thì băm **cây**, không băm tạo
  phẩm.
- **"Chạy lại CI vài lần lúc qua lúc không — đó là gì?"** Chỗ hay gãy: gọi là ngẫu nhiên rồi đi tìm
  race condition. Không lệnh cài nào ở đây bất định: ba lượt mỗi ô trong mọi bảng đều ra cùng kết
  quả. Thứ đổi giữa các lần chạy là **đầu vào** — ảnh runner khác trong một matrix, `libc` xác định
  được hay không, hoặc một đợt publish rơi vào giữa hai lần chạy khi lockfile vắng mặt. Hỏi tiếp:
  hai lần chạy ấy khác nhau ở đâu, và đo bằng cách in băm cây ra log ở mỗi lần chạy.

### Nối với

- `CDH-04-08` — cùng nói về `node_modules`, nhưng khác trục: ở đó cây **đúng như lockfile** mà vẫn
  hỏng vì hai phiên bản một thư viện cùng nằm trong một bundle; ở đây cây **không đúng như
  lockfile**, và bundle không có gì trùng lặp. Đó cũng là chỗ đọc về `overrides` nếu bạn định dùng
  nó để ghim 105 mục gián tiếp.
- `CDH-04-02` — cùng một chữ `NODE_ENV`, hai thời điểm: ở đó nó bị thay lúc **build** nên bản dev
  của React ra production; ở đây nó được đọc lúc **cài** nên `npm ci` bỏ `devDependencies` và trả
  về 5/109 gói. Hai lỗi khác hẳn nhau từ cùng một biến, và bước gây ra chúng cách nhau trong
  pipeline.
- `CDH-07-07` — câu anh em về build không tái lập được. Ở đây đã chốt phần "cây phụ thuộc là biến";
  bảng ba hàng ở mục "Cách chứng minh" cho thấy cùng một cây thì tạo phẩm ra đúng cùng một băm, nên
  mọi nguồn bất định còn lại nằm ngoài phạm vi câu này.
- Câu 111 trong giáo án — tiêu chí review PR frontend. Phần diff của `package-lock.json` là chỗ áp
  được trực tiếp: một PR sửa `package.json` mà không sửa lockfile chính là điều kiện thứ hai ở mục
  "Thực sự đang xảy ra gì".


---

## CDH-07-05: Bốn kiểu import lệch hoa thường, `vite build` xanh cả bốn trên máy dev và hỏng cả bốn trên máy chủ

### Tình huống

Trang quản trị build sạch trên máy lập trình viên, build sạch trên CI, deploy xong người dùng
thấy trang trắng và console có `Failed to fetch dynamically imported module`. Rollback về bản
trước thì hết. Không ai dựng lại được lỗi trên máy mình.

Cây nguồn, tên **thật** trên đĩa:

```
src/components/forms/input.tsx
```

Bốn chỗ đang import nó, mỗi chỗ lệch hoa thường một kiểu:

```ts
import { X } from './components/forms/Input';   // b: lệch tên file
import { X } from './Components/forms/input';   // c: lệch thư mục cấp 1
import { X } from './components/Forms/input';   // d: lệch thư mục cấp 2
import { X } from './Components/Forms/Input';   // e: lệch cả ba
```

Trong `tsconfig.json` đã có `"forceConsistentCasingInFileNames": true`. CI chạy `tsc --noEmit`
rồi `vite build`, cả hai bước đều xanh.

### Câu hỏi

Vì sao chuỗi công cụ này để lọt, `forceConsistentCasingInFileNames` đang bật mà không kêu, và
làm sao đo được **ngay trên máy macOS** rằng một import sẽ hỏng trên Linux?

### Thực sự đang xảy ra gì

Hệ tệp mặc định của macOS **giữ hoa thường nhưng không phân biệt hoa thường**. Đo trực tiếp:

```
$ echo A > Button.tsx ; echo b > button.tsx ; ls
Button.tsx                    ← 1 file, không phải 2
$ cat Button.tsx
b                             ← tên của lần tạo trước, nội dung của lần ghi sau
$ diskutil info / | grep Personality
   File System Personality:   APFS
```

Ánh xạ tên → file không đơn ánh: nhiều chuỗi khác nhau trỏ về cùng một inode. Trên Linux ánh xạ
ấy đơn ánh, nên đúng những chuỗi vừa "trỏ được" bây giờ không trỏ vào đâu cả.

Phần làm câu này khó không phải chỗ đó. Phần khó là **các công cụ bất đồng ý kiến về việc kiểm
cái gì**, và chỗ chúng bất đồng chính là chỗ lỗi sống sót. Đo cùng một cây nguồn, cùng một máy:

| Công cụ | b: tên file | c,d: thư mục | Lodash‑ES: tên gói | `/img/Hero.png` (chuỗi) | đĩa ≠ git |
|---|---|---|---|---|---|
| esbuild 0.25.12 | cảnh báo, exit **0** | **im lặng** | **im lặng** | **im lặng** | **im lặng** |
| rollup 4.60.1, resolver mặc định | lỗi | **im lặng** | — | **im lặng** | **im lặng** |
| **vite 6.4.2 `build`** | **im lặng** | **im lặng** | — | **im lặng** | **im lặng** |
| tsc 5.9.3, `fCCiFN` bật | TS1261 ¹ | TS1261 ¹ | **im lặng** | **im lặng** | **im lặng** |
| eslint‑plugin‑import 2.31 `no-unresolved` | lỗi | lỗi | lỗi | **im lặng** | **im lặng** |
| `fs.realpathSync.native` | bắt | bắt | bắt | — | **im lặng** |
| đối chiếu từng đoạn bằng `readdir` | bắt | bắt | bắt | — | **im lặng** |
| `git ls-files` | bắt | bắt | — ² | bắt | **bắt** |
| ổ APFS phân biệt hoa thường | lỗi build | lỗi build | lỗi build | **404 lúc chạy** | bắt |

¹ chỉ khi file **cũng** vào program dưới tên đúng — xem dưới.  ² `node_modules` không nằm trong git.

**esbuild có phép kiểm, và phép kiểm ấy dừng ở tên file.** Nó kêu `different-path-case` cho b,
im lặng hoàn toàn cho c và d — cùng cây nguồn, cùng lệnh, exit 0 cả ba lần. Với e (lệch cả ba)
nó kêu **một** cảnh báo và gợi ý:

```
Use "src/Components/Forms/input.tsx" instead of "src/Components/Forms/Input.tsx"
```

Gợi ý ấy **chép lại hai thư mục sai**. Ai sửa đúng theo gợi ý sẽ có một import vẫn hỏng trên
Linux, và từ lúc đó esbuild báo **không** cảnh báo nào. Công cụ vừa biến một lỗi có dấu hiệu
thành một lỗi không dấu hiệu.

**Rollup kiểm đúng một đoạn cuối**, và chuyện đó nằm thẳng trong nguồn
(`rollup/dist/shared/rollup.js`, hàm `findFile`):

```
if (... stats.isFile()) {
    // check case
    const name = path.basename(file);          // ← chỉ basename
    const files = await fs.readdir(path.dirname(file));
    if (files.includes(name)) return file;
}
```

Không có vòng lặp nào đi ngược lên các đoạn thư mục. Khớp với số đo: rollup báo
`Could not resolve "./components/Input.js"` nhưng dựng xong `./Components/input.js`.

**Vite không dùng phép kiểm nào trong hai cái trên.** `vite:resolve` trả lời trước khi resolver
mặc định của rollup chạy, còn esbuild trong đường build chỉ làm transform từng file chứ không
resolve. Kết quả đo: `vite build` exit 0 cho cả b, d và e, `dist` chứa module thật, và cùng thư
mục ấy đặt lên ổ phân biệt hoa thường thì exit 1, `Could not resolve "./Components/Forms/Input.js"`.
Đây là công cụ phổ biến nhất trong chuỗi và nó bỏ sót cả bốn kiểu.

**`forceConsistentCasingInFileNames` là phép kiểm nhất quán, không phải phép kiểm đối chiếu đĩa.**
Tên nó nói đúng điều nó làm. Mặc định của nó là `true` (tsc 5.9.3, `optionDeclarations` ghi
`defaultValueDescription: true`), và nó bắt b, c, d, e — nhưng lý do nó bắt được nằm ở nội dung
thông báo:

```
error TS1261: Already included file name '.../Components/forms/input.ts'
  differs from file name '.../components/forms/input.ts' only in casing.
```

**Already included.** Nó phát hiện khi program giữ **hai cách viết** của cùng một file: một cách
đến từ glob `include` (đọc bằng `readdir` nên là tên thật), một cách đến từ import sai. Bỏ cách
viết đúng ra khỏi program là nó câm:

```
include mặc định  **/*         -> TS1261, exit 2
"files": ["src/main.ts"]       -> 0 lỗi,  exit 0
"include": ["src/main.ts"]     -> 0 lỗi,  exit 0
```

Cùng một import sai, cùng một cờ đang bật. Hai chỗ khác làm cách viết đúng biến mất khỏi program:
import tài nguyên (`import './components/Button.css'` khi có `declare module '*.css'` — đo được
0 lỗi, exit 0, vì khai báo ký tự đại diện chặn luôn bước resolve file), và import tên gói
(`from 'Lodash-ES'` — 0 lỗi, exit 0).

**Git là nơi lỗi được sinh ra và cũng là nơi nó tàng hình.** Trên macOS `git config core.ignorecase`
trả `true`. Đổi tên chỉ khác hoa thường bằng `mv`:

```
$ mv src/Button.ts src/button.ts
$ ls src            -> button.ts
$ git status --porcelain
                    ← rỗng
$ git ls-files      -> src/Button.ts
```

Đĩa cục bộ nói `button.ts`, git nói `Button.ts`, và thứ lên Linux là thứ git nói. Từ lúc này mọi
phép kiểm đối chiếu **đĩa cục bộ** — kể cả `realpath.native` — đều báo sạch, trong khi CI checkout
ra `Button.ts` và esbuild ở đó trả `Cannot read file: .../src/button.ts`. Đây là lý do "không tái
hiện được trên máy mình" đúng theo nghĩa đen: máy ấy có một file mà repo không có.

### Cách chứng minh

**1. Xác nhận hệ tệp trước, đừng giả định.** Không phải máy macOS nào cũng không phân biệt hoa
thường, và một thư mục có thể nằm trên ổ khác:

```
$ echo A > Aa ; echo b > aA ; ls | wc -l
1           ← không phân biệt.  Ra 2 là phân biệt, và giả thuyết này sai từ đầu
```

Chạy ngay trong thư mục dự án, không phải `~`. Ra 2 thì dừng, đi tìm nguyên nhân khác.

**2. Dựng một ổ phân biệt hoa thường rồi build lại ở đó.** Đây là bước phân định, và macOS làm
được mà không cần Docker — đo 3 lượt: 1169ms, 1179ms, 1210ms cho cả tạo lẫn gắn:

```bash
hdiutil create -size 200m -fs "Case-sensitive APFS" -volname CSVOL -type SPARSE /tmp/cs
hdiutil attach /tmp/cs.sparseimage          # -> /Volumes/CSVOL
git clone . /Volumes/CSVOL/ci && cd /Volumes/CSVOL/ci && npm ci && npm run build
```

`git clone` chứ không `cp -R`: clone lấy tên từ git, tức đúng tên CI sẽ có. Kết quả trên cây
nguồn ở trên, cùng esbuild, cùng lệnh:

```
              macOS (không phân biệt)     /Volumes/CSVOL (phân biệt)
a (đúng)      build OK, 0 cảnh báo        build OK
b, c, d, e    build OK                    Could not resolve  ×4
```

Build hỏng ở đây và chạy được ở kia thì đã chốt. Build hỏng **cả hai nơi** nghĩa là lỗi không
phải hoa thường — ví dụ `import 'lodash-es/Chunk'` khi `exports` map ghi `"./chunk"`: đó là so
chuỗi thuần trong JSON, không đụng hệ tệp, nên đo được là lỗi ở **cả hai** ổ. Loại nó ra sớm.

**3. Dùng `git clone` lên ổ ấy để tách "đĩa sai" khỏi "git sai".** Nếu clone lên ổ phân biệt hoa
thường mà build **vẫn** xanh trong khi production hỏng, thì cái sai không ở tên file trong repo —
đi soi bước build hoặc tầng phân phối. Nếu clone xuống máy macOS mà git kêu

```
warning: the following paths have collided ... only one from the same colliding group
is in the working tree
```

thì repo đang giữ **hai** file khác nhau mỗi hoa thường (commit từ Linux hoặc CI). Đo được: clone
như vậy cho ra **1** file trên đĩa, và `git status` trên bản clone sạch hiện ngay
` M src/Button.ts`. Commit cái "sửa" đó là xoá nội dung file kia khỏi repo.

**4. Đối chiếu đường dẫn bundler **thật sự** resolve với tên thật trên đĩa.** Đừng quét import
bằng regex — alias, `exports`, `extensions` đều làm lệch. Lấy danh sách từ `--metafile`, nó ghi
lại đúng cách viết trong import:

```
$ esbuild src/b.ts --bundle --metafile=meta.json --outfile=/dev/null
$ node -e 'console.log(Object.keys(require("./meta.json").inputs))'
[ 'src/Components/forms/input.tsx', 'src/b.ts' ]       ← giữ nguyên chữ hoa sai
```

Rồi kiểm **từng đoạn**, không kiểm cả chuỗi:

```js
const boNho = new Map();
const docThuMuc = (d) => { let s = boNho.get(d);
  if (!s) { try { s = new Set(fs.readdirSync(d)); } catch { s = new Set(); } boNho.set(d, s); }
  return s; };

function lechHoaThuong(duongDan, goc) {
  const tuongDoi = path.relative(goc, path.resolve(goc, duongDan));
  if (tuongDoi.startsWith('..')) return null;              // ngoài dự án, bỏ qua
  let cha = goc;
  for (const doan of tuongDoi.split(path.sep)) {
    const co = docThuMuc(cha);
    if (!co.has(doan)) {
      const that = [...co].find((x) => x.toLowerCase() === doan.toLowerCase());
      return that ? { doanSai: doan, doanThat: that } : null;   // không có = lỗi khác
    }
    cha = path.join(cha, doan);
  }
  return null;
}
```

Chạy trên ma trận năm import: bắt cả bốn, nêu đúng đoạn sai (`"Components" -> "components"`).

**5. Kiểm tài nguyên tĩnh bằng HTTP, vì không công cụ build nào nhìn thấy chúng.** Đường dẫn
dạng chuỗi (`/img/Hero-Banner.png`, `fetch('/api/Users/list')`) được copy nguyên văn — esbuild
báo 0 cảnh báo. Đo bằng cùng một máy chủ tĩnh trên hai hệ tệp:

```
macOS (không phân biệt)   /img/hero-banner.png -> 200    /img/Hero-Banner.png -> 200
ổ phân biệt hoa thường    /img/hero-banner.png -> 200    /img/Hero-Banner.png -> 404
```

Cùng một dòng code máy chủ. Đây là biến thể ảnh vỡ / 404 của cùng một nguyên nhân, và nó không
bao giờ xuất hiện trong log build.

### Cách sửa

Bốn lớp, xếp theo thứ tự "bắt được nhiều nhất" chứ không theo thứ tự "rẻ nhất".

**1. Một job CI dựng trên ổ phân biệt hoa thường — phép đo duy nhất phủ hết.** Nếu runner là
Linux thì đã xong, không cần gì thêm. Nếu runner là macOS, hoặc là Docker gắn bind mount từ ổ
macOS, thì thêm bước tạo ổ như ở bước 2 rồi `git clone` và build trong đó. Chi phí đo được:
~1,2 giây cho ổ, cộng thời gian `npm ci` trên ổ mới.

**2. `git ls-files` làm nguồn sự thật cho những gì sẽ lên máy chủ.** Đây là lớp duy nhất bắt được
trường hợp đĩa cục bộ và git bất đồng:

```js
const git = new Set(execSync('git ls-files', { encoding: 'utf8' }).trim().split('\n'));
for (const p of Object.keys(meta.inputs)) {
  if (p.startsWith('node_modules/')) continue;
  if (!git.has(p)) {
    const that = [...git].find((x) => x.toLowerCase() === p.toLowerCase());
    if (that) throw new Error(`"${p}" không có trong git; git giữ "${that}"`);
  }
}
```

Đo trên đúng kho đã `mv` ở trên: kiểm bằng `readdir` báo **OK** (bỏ sót), kiểm bằng
`git ls-files` báo `"src/button.ts" không có trong git; git giữ "src/Button.ts"`, và clone lên ổ
phân biệt hoa thường xác nhận build hỏng. Ba phép đo cùng chỉ một chỗ.

**3. `import/no-unresolved` của eslint‑plugin‑import, bật mặc định.** Rẻ nhất, chạy ngay trong
editor, và là công cụ duy nhất trong bảng bắt đủ tên file, cả hai cấp thư mục **và** tên gói:

```jsonc
{ "rules": { "import/no-unresolved": ["error", {}] } }   // caseSensitive mặc định đã là true
```

Đo với bản 2.31.0: cả b, c, d và `from 'React'` đều ra
`Casing of ... does not match the underlying filesystem`. `caseSensitiveStrict: true` không đổi
kết quả nào trong bộ đo này. Lớp này vẫn kiểm theo đĩa cục bộ nên **không** thay được lớp 2.

**4. Đổi tên cho git thấy.** `mv` thường không đủ — phải đi qua một tên trung gian:

```
$ git mv -f src/Button.ts src/__tam__.ts && git mv -f src/__tam__.ts src/button.ts
$ git status --porcelain
R  src/Button.ts -> src/button.ts          ← giờ mới có gì để commit
```

### Vì sao cách sửa hiển nhiên lại sai

**Thêm bước kiểm hoa thường vào CI, nhưng CI chạy trên cùng loại hệ tệp.** Đúng hướng và vô
dụng. Bất kỳ phép kiểm nào hỏi hệ tệp "file này có không" đều nhận `có` trên macOS runner, và
trên Docker gắn bind mount từ ổ macOS thì độ không phân biệt hoa thường là của ổ chủ, container
Linux không đổi được. Số đo: cùng esbuild, cùng nguồn, ổ macOS cho 5/5 build xong, ổ phân biệt
hoa thường cho 4/5 `Could not resolve`. Phép kiểm ấy ở ổ thứ nhất không bao giờ kêu.

Biến thể tinh vi hơn của cùng cái bẫy: dựng ổ phân biệt hoa thường nhưng `ln -s` `node_modules`
sang ổ cũ cho khỏi `npm ci` lại. Đo được: `import { noop } from 'Lodash-ES'` build **qua** trong
cấu hình ấy. Ổ mới chỉ phủ phần nằm trên nó.

**Bật `forceConsistentCasingInFileNames`.** Câu trả lời phỏng vấn hay gặp nhất, và ở tsc 5.9.3
nó **đã bật sẵn** — bật lại không đổi gì. Nó kiểm hai tham chiếu trong program có khớp nhau
không, không kiểm tham chiếu có khớp đĩa không, nên nó câm đúng lúc cách viết sai là cách viết
**duy nhất**: `"files": ["src/main.ts"]` → 0 lỗi exit 0; `declare module '*.css'` → 0 lỗi exit 0;
`from 'Lodash-ES'` → 0 lỗi exit 0. Ba lần im lặng ấy đúng là ba chỗ hay hỏng nhất.

**Tin cảnh báo của esbuild.** Nó là cảnh báo, exit **0**, nên CI vẫn xanh — phải
`--log-override:different-path-case=error` mới ra exit 1, và đo được là có ra. Nhưng dù bật lên
thì nó vẫn chỉ phủ đoạn cuối: c và d không tạo ra dòng log nào để mà nâng cấp. Tệ hơn, với e nó
gợi ý một đường dẫn còn nguyên hai thư mục sai, nên sửa theo gợi ý là chuyển lỗi từ "có cảnh báo"
sang "không cảnh báo". Và nếu chuỗi build là Vite thì cảnh báo ấy không tồn tại: `vite build`
exit 0 cho cả bốn.

**So `fs.realpathSync.native(p)` với `p`.** Đúng ý tưởng, sai ở chỗ nó gỡ cả symlink. Đo trên bố
cục kiểu pnpm/monorepo:

```
viết            : app/node_modules/@org-ui/src/button.ts
realpath.native : packages/ui/src/button.ts        ← lệch, nhưng không phải lỗi hoa thường
```

Toàn bộ `node_modules` của pnpm thành báo động giả. Kiểm từng đoạn bằng `readdir` cho `OK` trên
đúng đường dẫn đó và vẫn bắt đủ bốn ca lệch, lại nhanh hơn: cùng 2.399 đường dẫn, 3 lượt là
14,3ms / 7,9ms / 7,2ms so với 51,9ms / 22,3ms / 21,7ms.

**Đổi tên file bằng `mv` rồi coi như xong.** `core.ignorecase=true`, `git status` rỗng, không có
gì để commit. Sửa xong trên máy mình, repo không đổi một byte, production hỏng y nguyên.

### Đánh đổi

- Ổ phân biệt hoa thường phủ hết nhưng phải `npm ci` lại trên nó; symlink `node_modules` sang ổ
  cũ làm mất đúng phần mà không công cụ nào khác bắt được (tên gói). Chi phí thật là thời gian
  cài, không phải 1,2 giây dựng ổ.
- Kiểm bằng `git ls-files` không thấy `node_modules`, nên nó và lớp ổ phân biệt hoa thường bù cho
  nhau chứ không thay nhau. Hai lớp hay một lớp là lựa chọn, một lớp rưỡi thì không.
- `import/no-unresolved` phải resolve được **đúng như bundler**: alias `@/`, `exports` có điều
  kiện, `extensions` tuỳ chỉnh. Resolver khác bundler thì nó bỏ qua trong im lặng — thành lớp bảo
  vệ có cảm giác an toàn mà không có phạm vi. Kiểm bằng cách cố tình viết sai một import qua alias
  rồi xem nó có kêu không.
- Không lớp nào trong bốn lớp thấy đường dẫn dạng chuỗi. `/img/Hero-Banner.png` chỉ lộ khi có ai
  đó thật sự gọi nó trên hệ tệp phân biệt hoa thường — nên bước 5 (kiểm HTTP) là bước riêng, và
  ổ phân biệt hoa thường chỉ giúp nếu chạy luôn máy chủ tĩnh ở trên đó.
- Đặt `core.ignorecase=false` trên macOS làm git thấy đổi tên, đổi lại git sẽ coi mọi va chạm
  hoa thường là file riêng trên một hệ tệp không giữ nổi hai file như vậy — `git status` bắt đầu
  báo file bị xoá mà không ai xoá. Đo trước trên một bản clone trước khi bật cho cả máy.

### Câu đào sâu

- "CI của bạn chạy trên runner nào, và nếu là macOS thì phép kiểm hoa thường của bạn đã bao giờ
  kêu chưa?" Chỗ hay gãy: trả lời "đã thêm kiểm vào CI" rồi dừng, không hỏi phép kiểm ấy có bao
  giờ **thất bại** chưa. Một phép kiểm chưa từng đỏ trong sáu tháng hoặc là mã sạch, hoặc là phép
  kiểm chết — phân biệt bằng cách cố ý đẩy một import sai và xem nó có bắt không. Chưa làm bước
  đó thì chưa biết mình có lớp bảo vệ nào.
- "`forceConsistentCasingInFileNames` bắt được gì mà `import/no-unresolved` không bắt, và ngược
  lại?" Chỗ hay gãy: coi hai cái là một, bật cái nào cũng được. Cờ của tsc so **hai tham chiếu
  trong program** nên nó bắt được cả trường hợp file nằm ngoài đĩa hiện tại (dự án ảo, bản đồ
  nguồn), nhưng câm khi chỉ có một tham chiếu; luật của eslint so **với hệ tệp** nên bắt được
  tham chiếu đơn độc và bắt cả tên gói, nhưng câm khi resolver của nó khác bundler. Chúng phủ hai
  tập khác nhau, giao nhau chứ không chứa nhau.
- "Máy bạn báo sạch nhưng production hỏng — làm sao phân biệt 'đĩa của tôi sai' với 'git sai'?"
  Chỗ hay gãy: chỉ nhìn `ls` rồi kết luận mã đúng. Phải so `ls` với `git ls-files`; hai cái lệch
  nhau là lệch lặng lẽ vì `core.ignorecase`, và thứ deploy là thứ git giữ.
- "Nếu repo đã có sẵn cả `Button.ts` và `button.ts` thì máy macOS nào cũng chỉ checkout ra một
  file. Chuyện gì xảy ra tiếp?" Chỗ hay gãy: nghĩ chỉ là phiền. Đo được: git in warning
  `paths have collided`, đĩa có 1 file, và `git status` trên bản clone **sạch** hiện ` M` ngay —
  ai không đọc warning mà commit "cho sạch status" là xoá nội dung file kia khỏi repo.

### Nối với

- `CDH-07-04` — cùng hình dạng "máy dev và máy chủ khác nhau ở một chỗ không ai đo", ở đó là hai
  lần cài lệch nhau, ở đây là hai hệ tệp lệch nhau.
- `CDH-03-05` — cùng gốc toán học: một ánh xạ **không đơn ánh** làm hai thứ khác nhau trỏ về một
  chỗ. Ở đó là `join('-')` cho khoá cache, ở đây là tên file trên hệ tệp không phân biệt hoa
  thường. Cả hai đều đổi hình theo thứ tự đến trước, và cả hai đều không sửa được bằng cách đổi
  ký tự.
- `CDH-01-02` — cũng là định danh không đơn ánh, nhưng ở tầng React `key` và lộ ngay trên màn
  hình thay vì chỉ lộ ở một hệ tệp khác.
- `CDH-04-02` — cùng chỗ "bản production khác bản dev ở một thứ quyết định lúc build mà không ai
  đo lại sau khi build".
- `CDH-04-08` — cùng tầng resolve module: ở đó hai bản cùng thư viện cùng vào bundle, ở đây một
  đường dẫn vào được ở máy này và không vào được ở máy kia.
- Câu 117 trong giáo án — biến thể tài nguyên tĩnh của câu này cho ra đúng triệu chứng 404 sau
  deploy ở đó, nhưng nguyên nhân khác hẳn: ở đó là HTML cũ trỏ bundle cũ, ở đây là URL viết sai
  hoa thường mà máy chủ Linux không tha.
- Câu 113 trong giáo án — quy trình xử lý sự cố production, trong đó bước "tái hiện trên máy" là
  bước câu này chứng minh là không đủ.


---

## CDH-07-07: Build lại đúng commit đang chạy, 14 trên 15 cặp ra tạo phẩm khác tên; mỗi lần deploy đẩy 145.947 byte qua dây để chở 188 byte thay đổi

### Tình huống

Cổng quản trị nội bộ, React 18.3.1, gói bằng esbuild 0.25.12. Tạo phẩm đẩy lên CDN: mọi file
`.js` phục vụ với `Cache-Control: max-age=31536000, immutable`, riêng `index.html` để `no-cache`.
Tên file có băm nội dung, đúng khuôn để bản cũ bản mới sống chung.

Cấu hình build:

```js
// build.mjs
await esbuild.build({
  entryPoints: ['src/main.tsx'], bundle: true, splitting: true, format: 'esm', minify: true,
  outdir: 'dist', entryNames: '[name]-[hash]', chunkNames: 'chunk-[hash]',
  plugins: [cssModules()],
});

// plugin css-modules tự viết, sinh tên lớp ngắn cho .module.css
function cssModules() {
  let dem = 0;                                   // bộ đếm dùng chung cho cả lần build
  return { name: 'css-modules', setup(build) {
    build.onLoad({ filter: /\.module\.css$/ }, async (args) => {
      const css = await fs.promises.readFile(args.path, 'utf8');
      const ten = [...css.matchAll(/\.([A-Za-z][\w-]*)\s*\{/g)].map(m => m[1]);
      const map = {};
      for (const t of ten) map[t] = 'x' + (dem++).toString(36);   // x0, x1, x2, ...
      return { contents: `export default ${JSON.stringify(map)}`, loader: 'js' };
    });
  }};
}
```

Đầu ra: một entry, sáu chunk, tổng **145.947 byte** thô / **48.403 byte** gzip.

| file | byte thô | byte gzip |
|---|---|---|
| `main-XXXXXXXX.js` | 135.510 | 43.594 |
| `chunk-XXXXXXXX.js` (dùng chung: react + `ui/`) | 7.610 | 3.115 |
| 4 chunk route (`.module.css` + component) | 643 / 637 / 634 / 634 | ~371 mỗi cái |
| 1 chunk nhỏ | 279 | 211 |

Thứ Sáu deploy hỏng, rollback bằng cách checkout lại **đúng commit đang chạy hôm thứ Tư**, build,
đẩy lên. Sau rollback, RUM cho thấy mọi phiên đều tải lại toàn bộ JS. Trong giờ đầu có 12.400
phiên, nhân với 145.947 byte ra **1,81 GB** egress cho một bản không đổi một dòng mã.

Chạy lại trên máy của một người khác cũng thế. Chạy lại trên **cùng một máy, cùng một thư mục**:
20 lần build liên tiếp ra **15 tên entry khác nhau**; 15 cặp build liên tiếp chỉ **1 cặp** ra tạo
phẩm giống hệt.

`esbuild --metafile` cho biết đầu vào giống hệt: **19 input, cùng danh sách, cùng số byte từng
file, tổng 149.857 byte** ở cả hai lần. Tổng byte đầu ra cũng bằng nhau — **145.947 byte** cả hai
lần. Chỉ **tên** đầu ra là khác.

Ghép hai lần build theo kích thước rồi so từng byte:

| file (lần 1) | byte | số byte lệch | trong đó nằm trong chuỗi `./chunk-XXXXXXXX.js` |
|---|---|---|---|
| `main-WRZFXMIV.js` | 135.510 | 40 | **40** |
| `chunk-ARM27LM3.js` | 7.610 | 3 | 0 |
| `chunk-7DXBL5DI.js` | 643 | 22 | 16 |
| `chunk-4E7ZER55.js` | 637 | 19 | 16 |
| `chunk-AF7IBS7U.js` | 634 | 48 | 16 |
| `chunk-ZVGSGAML.js` | 634 | 48 | 16 |
| `chunk-CVQQZYAC.js` | 279 | 8 | 8 |
| **tổng** | **145.947** | **188** (0,129%) | 112 |

### Câu hỏi

188 byte lệch trên 145.947 byte, và 112 trong 188 byte ấy chỉ là **tên của các chunk khác**. Vậy
76 byte còn lại từ đâu ra, vì sao entry 135.510 byte phải đổi tên trong khi mã của chính nó không
đổi lấy một ký tự, và vì sao đổi `onLoad` từ `async` sang đồng bộ — bỏ `await`, dùng
`readFileSync` — lại **không** sửa được?

### Thực sự đang xảy ra gì

esbuild chạy phần lõi bằng Go và gọi plugin JavaScript qua một kênh liên tiến trình. Phía Go duyệt
đồ thị mô-đun bằng nhiều luồng và phát yêu cầu `onLoad` **song song**; phía JS chỉ trả lời theo
thứ tự yêu cầu tới. Thứ tự đó không có bảo đảm nào.

In thứ tự `onLoad` thật của sáu lần build liên tiếp, cùng nguồn, cùng thư mục:

```
run 1  tokens, caiDat, baoCao, donHang, dashboard
run 2  caiDat, tokens, baoCao, dashboard, donHang
run 3  tokens, caiDat, dashboard, donHang, baoCao
run 4  tokens, caiDat, dashboard, donHang, baoCao
run 5  tokens, caiDat, dashboard, baoCao, donHang
run 6  caiDat, tokens, baoCao, dashboard, donHang
```

Bộ đếm `dem` chạy theo thứ tự đến chứ không theo thứ tự nào khác, nên mỗi file CSS nhận một bộ ba
tên lớp khác nhau giữa các lần build. Đo trên hai lần build cụ thể: chunk dùng chung giữ
`x0,x1,x2` ở lần 1 và `x3,x4,x5` ở lần 2; một chunk route giữ `xc,xd,xe` ở lần 1 và `x9,xa,xb` ở
lần 2. Đó chính là **76 byte** không phải tên chunk trong bảng trên — tên lớp, cộng vài ký tự
định danh bị minifier đặt lại theo.

Từ 76 byte đó đến 145.947 byte là một chuỗi khuếch đại ba bậc, và phải tách đúng ba bậc mới truy
ngược được con số:

**Bậc 1 — nội dung chunk lá đổi.** Chunk route `chunk-7DXBL5DI.js` chứa tên lớp của
`caiDat.module.css`. Ba tên lớp đổi thì nội dung chunk đổi, mà `[hash]` tính trên nội dung, nên
tên chunk đổi. Bốn chunk route đều dính, cộng chunk dùng chung.

**Bậc 2 — chunk cha nhắc tên chunk con.** Entry gọi bốn route bằng `import()` động và nhập chunk
dùng chung bằng `import` tĩnh, nên trong mã của entry có đúng năm chuỗi `./chunk-XXXXXXXX.js`.
Tên chunk đổi thì năm chuỗi ấy đổi. Đây là toàn bộ 40 byte lệch của entry: đo bằng cách đánh dấu
vị trí năm chuỗi ấy rồi đếm xem byte lệch nào rơi vào trong, kết quả **40/40**. Mã do lập trình
viên viết trong entry không đổi một ký tự.

**Bậc 3 — entry chiếm 92,8% payload.** 135.510 trên 145.947 byte nằm ở entry. Entry đổi tên thì
sàn của mọi lần deploy là 92,8%, bất kể chỉ một chunk 634 byte thật sự đổi nội dung. Đo lại năm
lần build so với lần đầu: 3/7 đến 7/7 file đổi tên, tức **136.787 đến 145.947 byte**, tức
**93,7% đến 100,0%** payload phải tải lại.

Tỉ số cuối cùng: 145.947 chia 188 bằng **776**. Mỗi byte thay đổi thật kéo theo 776 byte qua dây.
Và toàn bộ 188 byte ấy là rác — không byte nào mang thông tin nào cho người dùng.

`immutable` không có lỗi ở đây; nó đang làm đúng việc của nó. Tên đổi nghĩa là URL đổi, URL đổi
nghĩa là cache miss, và cache miss trên một file `immutable` là một lần tải đủ 135.510 byte chứ
không phải một lần `304`.

Còn `async` thì không liên quan. Cuộc đua nằm ở **phía Go quyết định phát yêu cầu nào trước**,
không nằm ở chỗ callback JS có `await` hay không. Đổi sang `readFileSync` chỉ làm callback trả lời
nhanh hơn, thứ tự đến vẫn do bên kia định. Đo: sáu lần build với `onLoad` đồng bộ hoàn toàn ra
**bốn tên entry khác nhau** — xem phần dưới.

### Cách chứng minh

**1. Build hai lần vào CÙNG một `outdir`, rồi mới đổi tên thư mục.** Đây là chỗ dễ ra kết luận
sai nhất. Build vào `out1` rồi `out2` và so `metafile` thì `metafile` luôn khác, vì khoá trong
`outputs` là đường dẫn có chứa tên thư mục đích (`out1/main-....js` so với `out2/main-....js`).
Đó là chênh lệch của dụng cụ, không phải của tạo phẩm. Đúng cách:

```sh
b() { rm -rf dist; node build.mjs; mv dist "$1"; }
b lan1; b lan2
diff <(cd lan1 && shasum -a 256 * | sort -k2) <(cd lan2 && shasum -a 256 * | sort -k2)
```

**2. Đọc `metafile.inputs` trước khi nghi ngờ bước build.** Nếu danh sách input hoặc số byte của
bất kỳ input nào lệch thì nguồn đã khác — đi tìm ở `node_modules`, ở file sinh tự động, ở
`.env`, đừng đi tìm cuộc đua. Ở đây 19 input, cùng tên, cùng byte, tổng 149.857 byte hai lần: đầu
vào đồng nhất, nên chênh lệch chắc chắn sinh ra **trong** bước build.

**3. Chuẩn hoá tên băm rồi băm lại.** Bước này phân định hai chuyện hoàn toàn khác nhau:

```sh
chuanhoa() { cat "$1"/*.js | LC_ALL=C sed -E 's/(main|chunk)-[A-Z0-9]{8}\.js/\1-X.js/g' \
             | shasum -a 256 | cut -c1-12; }
chuanhoa lan1; chuanhoa lan2
```

Nếu sau chuẩn hoá mà **giống nhau** thì nội dung thật sự không đổi, chỉ tên đổi — nguồn nằm ở thứ
đi vào phép băm mà không đi vào nội dung. Nếu **vẫn khác** thì có thứ không tất định nằm trong
chính mã sinh ra, và bước 4 chỉ ra nó là gì. Ở câu này, sau chuẩn hoá vẫn khác.

**4. Đếm byte lệch theo từng file và hỏi byte đó là gì.** Ghép hai lần build theo kích thước, so
từng byte, rồi đánh dấu vị trí các chuỗi `./chunk-XXXXXXXX.js` và đếm xem byte lệch nào rơi vào
trong. Bảng ở phần Tình huống ra đúng hai nhóm: 112 byte là tên chunk (hệ quả), 76 byte không phải
(nguyên nhân). Nhóm thứ hai là chỗ phải đi tiếp. `grep -o '"x[0-9a-z]\{1,2\}"'` trên từng chunk ra
ngay `x0,x1,x2` so với `x3,x4,x5` — tên lớp CSS đã đổi chỗ cho nhau.

**5. In thứ tự `onLoad` để xác nhận cuộc đua.** Thêm `build.onEnd(() => console.log(thuTu))` vào
plugin và chạy sáu lần. Thứ tự khác nhau giữa các lần là bằng chứng dương. Không có bước này thì
"do plugin" vẫn chỉ là giả thuyết.

**6. Phân định hai họ nguyên nhân bằng một câu hỏi.** Hai lần build **trong cùng một thư mục**
khác nhau hay không?

- **Khác** → cuộc đua nằm trong tiến trình build. Nhìn vào plugin có trạng thái dùng chung: bộ
  đếm, `Map` được duyệt bằng `for...of` sau khi ghi song song, `Math.random`, `Date.now`, id tăng
  dần.
- **Giống, nhưng máy dev khác máy CI** → không phải cuộc đua. Đo tiếp bằng cách dựng cùng một
  nguồn ở hai **độ sâu thư mục** khác nhau. Đo được: với `node_modules` là symlink ra ngoài dự án,
  build ở độ sâu 2 và độ sâu 4 ra **7/7 tên băm khác nhau**, trong khi nội dung sau chuẩn hoá lệch
  **0 byte trên 146.179 byte**. Đổi **tên** thư mục mà giữ nguyên độ sâu thì băm giống hệt. Copy
  `node_modules` vào trong dự án thì độ sâu hết ảnh hưởng, hai độ sâu ra cùng băm. Nghĩa là
  esbuild trộn đường dẫn input **tương đối so với `outbase`** vào phép băm chunk — đường dẫn tuyệt
  đối không lọt ra, nhưng mọi phụ thuộc phải với tới bằng `../` ra ngoài gốc dự án thì làm phép
  băm phụ thuộc vào chỗ đặt bản checkout. Đây là chế độ hỏng của monorepo hoist, của pnpm store
  đặt ngoài, và của Docker mount vào `/app` trong khi dev để ở `~/work/ten-du-an`.

### Cách sửa

Tên lớp phải là **hàm của mô-đun**, không phải hàm của thứ tự đến:

```js
function cssModules() {
  return { name: 'css-modules', setup(build) {
    build.onLoad({ filter: /\.module\.css$/ }, async (args) => {
      const css = await fs.promises.readFile(args.path, 'utf8');
      const khoa = path.relative(process.cwd(), args.path);   // ổn định trong một repo
      const ten = [...css.matchAll(/\.([A-Za-z][\w-]*)\s*\{/g)].map(m => m[1]);
      const map = {};
      for (const t of ten) map[t] = 'x' + bam(khoa + '\0' + t);   // băm ổn định
      return { contents: `export default ${JSON.stringify(map)}`, loader: 'js' };
    });
  }};
}
```

Đo sau khi vá: năm lần build liên tiếp ra **7/7 file giống hệt byte**, cùng tên, cùng nội dung.

Hai điều kiện dễ bỏ sót của bản vá này. `path.relative(process.cwd(), ...)` đòi build luôn chạy
từ gốc repo — gọi `node build.mjs` từ thư mục con thì khoá đổi và băm đổi. Và khoá phải gồm cả tên
lớp (`khoa + '\0' + t`), không chỉ đường dẫn, nếu không hai lớp trong cùng một file đụng tên nhau.

Chốt bằng một cổng trong CI, vì bug này tự nó không bao giờ làm build đỏ:

```sh
node build.mjs && mv dist a
node build.mjs && mv dist b
diff <(cd a && shasum -a 256 * | sort -k2) <(cd b && shasum -a 256 * | sort -k2) \
  || { echo "build không tất định"; exit 1; }
```

Cổng này tốn đúng một lần build thêm, và nó bắt được cả họ nguyên nhân thứ nhất. Muốn bắt họ thứ
hai — đường dẫn, biến môi trường — thì build lần thứ hai ở một độ sâu thư mục khác.

### Vì sao cách sửa hiển nhiên lại sai

**Bỏ băm tên file.** Đây là phản xạ đầu tiên và nó làm mất đúng thứ đang cần giữ. Không băm thì
phải hạ `max-age` xuống ngắn và bật revalidate, nên mỗi lần vào trang là bảy request có điều kiện
thay vì không request nào; và một người dùng đang mở bản cũ sẽ nạp `chunk-caiDat.js` của bản mới —
đúng bài toán của câu về file tĩnh không băm tên (chưa viết) và của Câu 117 trong giáo án. Phép đo ở trên nói rõ băm tên **không
phải** nguyên nhân: nó chỉ đang báo cáo trung thực rằng nội dung đã khác.

**Đổi `onLoad` sang đồng bộ.** Nghe rất hợp lý — bỏ `async`, bỏ `await`, dùng `readFileSync`, hết
đua. Đo: sáu lần build ra **bốn tên entry khác nhau**, thứ tự `onLoad` vẫn nhảy loạn giữa các lần.
Cuộc đua nằm ở phía Go quyết định phát yêu cầu nào trước; callback JS đồng bộ hay không chỉ đổi
tốc độ trả lời, không đổi thứ tự nhận. Ai nghĩ `async` là thủ phạm sẽ vá xong, thấy hai lần build
đầu trùng nhau, và đóng vé — 1 trên 15 cặp vẫn trùng nhau kể cả khi chưa vá.

**Ghi bộ đếm ra file để lần sau dùng lại.** Bản đồ tên lớp ổn định qua các lần build, nhưng nó chỉ
ghi lại kết quả của cuộc đua gần nhất. Thêm một file CSS mới thì nó chen vào giữa và đổi tên của
mọi lớp sau nó; file bản đồ trở thành tạo phẩm phải commit, phải trộn khi merge, và một lần
`rm -rf` là mất.

**Đổi `entryNames` thành `[name]-[hash:8]` cho tên ngắn lại.** Không liên quan. Độ dài băm không
phải vấn đề, giá trị băm mới là.

### Đánh đổi

**Băm nội dung khuếch đại ngược lên cây nhập, kể cả khi build đã tất định.** Đo trên bản đã vá:

| thay đổi | file đổi tên | byte tải lại | % payload |
|---|---|---|---|
| không sửa gì | 0/7 | 0 | 0% |
| sửa 1 dòng trong một route lá (`caiDat.tsx`) | 2/7 | 136.164 | 93,2% |
| sửa 1 dòng trong module dùng chung (`ui/dinhDang.ts`) | 7/7 | 146.026 | 100% |
| **chưa vá**, build lại không sửa gì | 7/7 | 145.947 | 99,9% |

Hàng đầu là thứ băm tên mua được, và nó chỉ về đúng 0% khi build tất định. Hàng thứ hai là giá
phải trả kể cả khi mọi thứ đúng: sửa một route lá vẫn kéo 93,2% payload, vì entry nhắc tên chunk
route trong `import()` nên entry đổi theo, mà entry là 92,8% payload. Cắt bậc này bằng một tầng
gián tiếp — entry đọc bản đồ tên chunk từ một manifest thay vì nhúng thẳng tên — thì entry hết
phụ thuộc vào tên chunk, đổi lại manifest trở thành file phải tải trước mọi `import()` động, và
nó chính là file đổi mỗi lần deploy.

**Cổng "build hai lần" tốn một lần build.** Với dự án này là vài giây, với dự án thật là vài phút
nhân mọi commit. Đánh đổi thật: chạy cổng trên mọi commit vào nhánh chính thì tốn gấp đôi; chạy
theo lịch mỗi đêm thì rẻ nhưng để lọt bug giữa hai lần chạy.

**Tên lớp băm từ đường dẫn khó đọc hơn khi debug.** `x1a4f` không cho biết nó từ file nào, trong
khi `caiDat_khung_1a4f` thì có. Đánh đổi là vài chục byte gzip mỗi lớp lấy lại khả năng đọc
DevTools; với một app có 15 tên lớp thì không đáng bàn, với 3.000 tên lớp thì đáng đo trước.

### Câu đào sâu

- **"Đầu vào giống hệt mà đầu ra khác — làm sao biết chênh lệch sinh ra trong bước build chứ không
  phải nguồn đã khác?"** Chỗ hay gãy: so `git status` rồi kết luận nguồn giống nhau. `git status`
  không nhìn thấy `node_modules`, không nhìn thấy file sinh tự động, không nhìn thấy `.env`. Câu
  trả lời phải chỉ ra `metafile.inputs`: danh sách input cộng số byte từng input là thứ chứng minh
  được, và ở đây nó khớp trên cả 19 file, tổng 149.857 byte hai lần. Ứng viên khá sẽ nói thêm vế
  ngược: nếu `inputs` lệch thì mọi suy luận về cuộc đua là vô nghĩa, đi tìm chỗ khác.

- **"112 trong 188 byte lệch là tên chunk. Vì sao đó là hệ quả chứ không phải nguyên nhân?"** Chỗ
  hay gãy: thấy tên chunk đổi thì đổ cho `chunkNames: '[hash]'` và đề nghị bỏ băm. Phân định được
  bằng cách hỏi thứ tự nhân quả: tên chunk là hàm của nội dung chunk, nên nó chỉ đổi **sau khi**
  nội dung đã đổi. Nhóm 76 byte còn lại — tên lớp CSS — là nhóm không giải thích được bằng bất kỳ
  tên file nào, nên nó phải là gốc. Ai không tách hai nhóm này sẽ vá vào chỗ đang báo cáo trung
  thực.

- **"Vì sao entry 135.510 byte đổi tên khi mã của nó không đổi một ký tự?"** Chỗ hay gãy: cho rằng
  chỉ file nào có mã thay đổi mới đổi băm. Entry chứa năm chuỗi `./chunk-XXXXXXXX.js`, và 40/40
  byte lệch của nó nằm trọn trong năm chuỗi ấy. Băm nội dung không phân biệt được "mã của tôi đổi"
  với "tên hàng xóm của tôi đổi" — cả hai đều là byte trong file. Đây cũng là lý do sửa một route
  lá vẫn kéo 93,2% payload sau khi đã vá.

- **"Hai lần build trong cùng thư mục giống nhau, nhưng dev và CI khác nhau. Đo tiếp thế nào?"**
  Chỗ hay gãy: kết luận "CI có đường dẫn tuyệt đối khác nên lọt vào tạo phẩm" rồi đi tìm chuỗi
  `/Users/` trong bundle — `grep` sẽ không ra gì và điều tra dừng ở đó. Đo được: đổi **tên** thư
  mục mà giữ độ sâu thì băm giống hệt; đổi **độ sâu** thì 7/7 băm khác trong khi nội dung sau
  chuẩn hoá lệch 0 byte. Thứ lọt vào phép băm là đường dẫn input tương đối so với `outbase`, nên
  chỉ những phụ thuộc với tới bằng `../` ra ngoài gốc dự án mới dính. Bản vá là đưa `node_modules`
  vào trong dự án, hoặc đặt `outbase` cố định, hoặc cho CI checkout đúng độ sâu như dev.

- **"Cổng CI build hai lần — nó bỏ sót chế độ hỏng nào?"** Chỗ hay gãy: coi cổng này là đủ. Hai
  lần build liên tiếp trên cùng một runner, cùng thư mục, cùng `node_modules` chỉ bắt được cuộc
  đua trong tiến trình. Nó không bắt được đường dẫn (cùng thư mục), không bắt được lệch phiên bản
  giữa hai lần cài (cùng `node_modules`), không bắt được biến môi trường (cùng tiến trình cha).
  Muốn phủ ba thứ đó thì lần build thứ hai phải ở thư mục khác độ sâu, sau một lần cài sạch, và
  với môi trường tối thiểu.

### Nối với

- câu về file tĩnh không băm tên (chưa viết) — mặt kia của cùng một đánh đổi: ở đó file không băm tên nên bản cũ bản mới đè nhau,
  ở đây file có băm tên nhưng băm sai nên mọi thứ đổi tên cùng lúc. Bản vá của câu này là điều
  kiện để bản vá của câu kia có nghĩa: băm nội dung chỉ đáng tin khi build tất định.
- `CDH-07-04` — cùng họ "hai lần chạy ra hai kết quả", phân định bằng `metafile.inputs`: lệch cài
  đặt thì `inputs` khác tên hoặc khác byte, cuộc đua trong build thì `inputs` khớp hoàn toàn.
- `CDH-04-08` — hai phiên bản của cùng một thư viện lọt vào một bundle cũng làm băm đổi mà mã
  không đổi; phân định bằng tổng byte output, ở đó tổng tăng, ở đây tổng đứng yên đúng 145.947
  byte cả hai lần.
- `CDH-04-02` — cùng kiểu "một giá trị bị thay lúc build quyết định toàn bộ tạo phẩm"; ở đó giá
  trị sai làm bundle phình, ở đây giá trị không ổn định làm tên đổi.
- `CDH-03-06` — service worker giữ tạo phẩm cũ làm chẩn đoán này khó hơn một bậc: tên file đổi
  đúng mỗi lần deploy mà người dùng vẫn chạy mã cũ, nên RUM và `shasum` nói hai chuyện khác nhau.
- Câu 117 và Câu 57 trong giáo án.


---

