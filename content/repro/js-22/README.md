# Repro js-22: barrel file, side effect và CommonJS chặn tree shaking

## Mục đích

Dùng đúng Vite của repo (Vite 8, bundler bên dưới là Rolldown) để build một app chỉ dùng **một** hàm `formatMoney` từ các thư viện tiện ích giả lập, rồi xem module nào còn trong bundle và bundle có chạy đúng không. Các thư viện được sinh ra trong một thư mục tạm (`os.tmpdir()`) và bị xóa khi chạy xong.

Thư viện ESM giả lập có barrel `index.js`:

```js
import './polyfill.js';      // gắn Number.prototype.toMoney, không export gì
export * from './format.js'; // formatMoney dùng ngầm n.toMoney()
export * from './chart.js';  // const palette = buildPalette(); ở top-level
export * from './date.js';   // chỉ khai báo hàm
```

Các trường hợp được build và kiểm:

- **Barrel, không khai báo `sideEffects`:** `date.js` (chỉ khai báo hàm) bị bỏ; `chart.js` vẫn để lại code vì lệnh gọi `buildPalette()` ở top-level không chứng minh được là thuần; polyfill được giữ. Bundle chạy đúng.
- **Thêm `/* @__PURE__ */` trước lời gọi `buildPalette()`:** `chart.js` bị bỏ, polyfill vẫn giữ.
- **`"sideEffects": false`:** chỉ còn `format.js`, polyfill bị bỏ, bundle ném `TypeError: n.toMoney is not a function` khi chạy.
- **`"sideEffects": ["./polyfill.js"]`:** vẫn mất polyfill và vẫn ném `TypeError`, vì barrel `index.js` (nơi có lệnh `import './polyfill.js'`) bị coi là không có side effect.
- **`"sideEffects": ["./index.js", "./polyfill.js"]`:** giữ polyfill, bỏ `chart.js` và `date.js`, bundle chạy đúng.
- **Import sâu `util-a/format.js` (bỏ qua barrel):** bundle nhỏ nhưng không đi qua polyfill nên ném `TypeError`.
- **CommonJS:** `module.exports = { formatMoney, drawChart, formatDate }` giữ cả ba hàm; `exports.x = …` khi app dùng `import { formatMoney }` thì Rolldown bỏ được hàm không dùng; app dùng `require()` thì giữ cả ba.
- **Namespace import:** `U.formatMoney` (khóa tĩnh) chỉ giữ `format.js`; `U[ten]` (khóa động) giữ mọi export.
- **CSS:** thư viện khai báo `"sideEffects": false` và app `import 'ui-css/theme.css'`: Vite 8 vẫn phát ra file CSS.

Bundle được chạy thử trong `node:vm` (một context mới, có `Number.prototype` riêng) để thấy lỗi lúc chạy. `run.mjs` tự kiểm tra: đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Kích thước là số byte của chunk JavaScript không minify, chỉ dùng để so sánh giữa các trường hợp.

## Lệnh chạy

```bash
cd content/repro/js-22
node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần đã `npm install` (dùng gói `vite` trong `devDependencies`). Không cần mạng. Chạy dưới một giây.

## Kết quả kỳ vọng

- Barrel không `sideEffects`: có `polyfill`, `format`, `chart`, không có `date`; còn dòng `buildPalette();` ở top-level; chạy ra `MARK_FORMAT 1.00 đ`.
- `/* @__PURE__ */`: có `polyfill`, `format`; nhỏ hơn bản barrel.
- `sideEffects: false`: chỉ có `format`; chạy ném `TypeError` về `toMoney`.
- `sideEffects: ["./polyfill.js"]`: không có `polyfill`; chạy ném `TypeError`.
- `sideEffects: ["./index.js", "./polyfill.js"]`: có `polyfill`, `format`; chạy đúng; nhỏ hơn bản barrel.
- Import sâu: chỉ có `format`; chạy ném `TypeError`.
- CommonJS `module.exports = {…}` và `require()`: có cả `format`, `chart`, `date`. CommonJS `exports.x` với `import`: chỉ có `format`.
- Namespace khóa tĩnh: không có `chart`, `date`. Khóa động: có tất cả.
- CSS với `sideEffects: false`: vẫn có một file CSS.
- Dòng cuối là `✓ Repro js-22 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Vite 8.3.8, Windows 11:

```text
[barrel, không sideEffects] 2548 byte; có: polyfill, format, chart; lệnh gọi buildPalette() còn ở top-level: true; chạy: MARK_FORMAT 1.00 đ
[barrel + /* @__PURE__ */] 443 byte; có: polyfill, format
[sideEffects: false] 258 byte; có: format; chạy: TypeError: n.toMoney is not a function
[sideEffects: ["./polyfill.js"]] 264 byte; có: format; chạy: TypeError: n.toMoney is not a function
[sideEffects: ["./index.js", "./polyfill.js"]] 455 byte; có: polyfill, format; chạy: MARK_FORMAT 1.00 đ
[import sâu util-a/format.js] 250 byte; có: format; chạy: TypeError: n.toMoney is not a function
[CommonJS module.exports = {…}] 596 byte; có: format, chart, date
[CommonJS exports.x = …, import] 429 byte; có: format
[CommonJS exports.x = …, require()] 528 byte; có: format, chart, date
[import * as U, U.formatMoney] 453 byte; có: polyfill, format
[import * as U, U[ten]] 3524 byte; có: polyfill, format, chart, date
[CSS, sideEffects: false] file CSS phát ra: 1; nội dung: .btn { color: rebeccapurple; }
(Vite 8.3.8, Node v22.15.1)
✓ Repro js-22 đạt kỳ vọng: side effect ở top-level và polyfill giữ module lại; /* @__PURE__ */ và sideEffects dạng mảng (liệt kê cả barrel lẫn polyfill) bỏ được chart; sideEffects: false, mảng chỉ có polyfill và import sâu đều làm mất polyfill nên bundle ném TypeError; CommonJS dạng module.exports = {…} và require() giữ cả thư viện; truy cập namespace bằng khóa động giữ mọi export
```
