# Repro react-18: hydration mismatch do giờ "cập nhật lúc" và khối chỉ render khi có window

## Mục đích

Đo xem React 19 làm gì khi HTML từ server không khớp lượt render đầu tiên ở trình duyệt, và so các cách sửa thường gặp. Hai nguồn lệch của đề bài:

- Dòng "Cập nhật lúc HH:mm" định dạng giờ bằng `Intl.DateTimeFormat` theo múi giờ mặc định của runtime. Server chạy UTC, trình duyệt ở Asia/Ho_Chi_Minh, nên cùng một mốc thời gian (07:05 UTC) cho ra `07:05` ở server và `14:05` ở trình duyệt.
- Khối widget "Chế độ tối" chỉ render khi `typeof window !== 'undefined'`.

Cách dựng: `renderToString` của `react-dom/server` chạy lúc **không** có `globalThis.window` và múi giờ giả lập là UTC; sau đó HTML được gắn vào DOM của `jsdom` và `hydrateRoot` của `react-dom/client` chạy với múi giờ giả lập Asia/Ho_Chi_Minh. Múi giờ được truyền thẳng vào `Intl.DateTimeFormat` (tùy chọn `timeZone`) để kết quả tất định, không phụ thuộc múi giờ của máy chạy repro. Mỗi biến thể đăng ký `onRecoverableError` và đo:

- số lỗi React báo qua `onRecoverableError` và dòng đầu của thông điệp;
- node `<main>` (nằm ngoài vùng lệch) có còn là đúng node từ HTML server sau khi hydrate không; nếu không, React đã vứt DOM đó và dựng lại;
- chữ của dòng giờ sau khi hydrate xong;
- HTML server có chứa widget hay fallback của `<Suspense>` không, và widget có hiện sau hydrate không;
- số lần component dòng giờ được gọi ở phía trình duyệt;
- với `ngay-tho`: `errorInfo.componentStack` mà React truyền vào tham số thứ hai của `onRecoverableError`, rút gọn thành chuỗi `p < GioTheoRuntime < …`.

Các biến thể:

- `ngay-tho`: giờ theo múi giờ runtime, widget dùng `typeof window`, không có `<Suspense>`.
- `bao-suspense`: như trên nhưng bọc dòng giờ và widget, mỗi thứ một `<Suspense>`.
- `suppress`: thêm `suppressHydrationWarning` vào chính `<p>` chứa giờ; widget dùng `use(browser())` trong `<Suspense>`.
- `suppress-o-header`: đặt `suppressHydrationWarning` ở `<header>` (cha của `<p>` chứa giờ).
- `suppress-cha-widget`: đặt `suppressHydrationWarning` ở `<section>` bọc widget `typeof window` (giờ đã sửa bằng múi giờ ghi rõ).
- `hai-luot`: dòng giờ đọc `useSyncExternalStore(subscribe, () => true, () => false)`; lượt hydrate hiện giờ UTC có nhãn "UTC" giống HTML server, rồi render lại với giờ địa phương.
- `mui-gio-co-dinh`: giờ định dạng với `timeZone: 'Asia/Ho_Chi_Minh'` ghi rõ kèm nhãn "(giờ Việt Nam)"; widget dùng `use(browser())` trong `<Suspense>`.
- `extension-trong-root`: như `mui-gio-co-dinh`, nhưng trước khi hydrate chèn một `<div class="extension-banner">` vào trong `<main>`, giống một extension sửa DOM.
- `extension-o-body`: hydrate cả document (`hydrateRoot(document, …)`), trước đó chèn một `<div id="grammar-ext">` vào cuối `<body>`, ngoài phần React render.
- `theme-khong-suppress`: hydrate cả document, React render `<html className="light">`; trước khi hydrate, class của `<html>` bị đổi thành `dark`, giả lập một script nội tuyến trong `<head>` đọc theme đã lưu (jsdom không chạy script nên repro gán thẳng `className`). Đo số lỗi, số `console.error` (cảnh báo thuộc tính lệch) và class của `<html>` sau hydrate.
- `theme-suppress-html`: như trên, thêm `suppressHydrationWarning` vào đúng `<html>`.

Repro chạy hai lần: bản development ở tiến trình chính (dùng `act`), bản production ở tiến trình con với `NODE_ENV=production` (bản production không có `act`, nên repro nhường event loop 40 lượt × 5 ms cho React làm xong, biên rộng).

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Khi sửa tạm cho `GioSuppress` bỏ `suppressHydrationWarning`, repro in `✗ development: suppress: không được có recoverable error, thấy 1` (và ba dòng tương tự) rồi thoát 1. Khi sửa tạm cho biến thể `theme-suppress-html` bỏ `suppressHydrationWarning`, repro in `✗ development: theme-suppress-html: … thấy 0 lỗi, 1 console.error, class "dark"` rồi thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-18 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng. Mất khoảng 15 giây.

## Kết quả kỳ vọng

Giống nhau ở cả development và production (trừ thông điệp: production là mã rút gọn `Minified React error #418`):

- `ngay-tho`: 1 lỗi `Hydration failed because the server rendered text didn't match the client…`; node `<main>` bị thay (cả root bị dựng lại ở client dù `<main>` không lệch); sau cùng hiện `14:05` và có widget.
- `bao-suspense`: 2 lỗi (mỗi boundary một); node `<main>` được giữ, chỉ phần trong boundary bị dựng lại.
- `suppress`: 0 lỗi, nhưng chữ giờ **vẫn là `07:05`** của server: React không vá chữ lệch.
- `suppress-o-header`: vẫn 1 lỗi và dựng lại cả root, vì `suppressHydrationWarning` chỉ có tác dụng một cấp.
- `suppress-cha-widget`: vẫn 1 lỗi (`…server rendered HTML didn't match…`): suppress ở phần tử cha không che được phần tử con thừa.
- `hai-luot`: 0 lỗi, giữ node `<main>`, sau cùng hiện `14:05`; component dòng giờ chạy 2 lần.
- `mui-gio-co-dinh`: 0 lỗi, dòng giờ chạy 1 lần; HTML server chứa fallback "Đang tải…" thay cho widget, widget hiện sau hydrate.
- `extension-trong-root`: 1 lỗi, dựng lại cả root, phần tử extension bị xóa.
- `extension-o-body`: 0 lỗi, giữ node `<main>`, thẻ extension ở cuối `<body>` còn nguyên.
- `ngay-tho`: `componentStack` bắt đầu bằng `p < GioTheoRuntime`, tức chỉ ra đúng component lệch, ở cả production. (Repro không qua bundler nên tên component còn nguyên; bản build thật đã minify thì tên bị rút gọn.)
- `theme-khong-suppress`: 0 lỗi, không dựng lại cây, class của `<html>` vẫn là `dark` (React không vá thuộc tính lệch); development có 1 `console.error` cảnh báo thuộc tính lệch, production không có.
- `theme-suppress-html`: 0 lỗi, 0 `console.error` ở cả hai bản, class vẫn là `dark`.
- Dòng cuối là `✓ Repro react-18 đạt kỳ vọng…`, mã thoát 0.

Giới hạn: jsdom không vẽ màn hình nên repro không đo được nhịp nháy hay thời gian hydrate thật; "dựng lại" được suy ra từ việc node DOM bị thay. Số lần render ở các biến thể có lỗi (3–4) không được kiểm vì phụ thuộc chi tiết nội bộ của React.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[development] ngay-tho: recoverable 1 ("Hydration failed because the server rendered text didn't match the client. As a result thi…"); giữ node <main>: không; chữ giờ sau hydrate: "Cập nhật lúc 14:05"; HTML server có widget: không, có fallback: không; widget sau hydrate: có; số lần render khối giờ: 3; componentStack: p < GioTheoRuntime < header < div < Khung
[development] bao-suspense: recoverable 2 ("Hydration failed because the server rendered text didn't match the client. As a result thi…"); giữ node <main>: có; chữ giờ sau hydrate: "Cập nhật lúc 14:05"; HTML server có widget: không, có fallback: không; widget sau hydrate: có; số lần render khối giờ: 2
[development] suppress: recoverable 0; giữ node <main>: có; chữ giờ sau hydrate: "Cập nhật lúc 07:05"; HTML server có widget: không, có fallback: có; widget sau hydrate: có; số lần render khối giờ: 1
[development] suppress-o-header: recoverable 1 ("Hydration failed because the server rendered text didn't match the client. As a result thi…"); giữ node <main>: không; chữ giờ sau hydrate: "Cập nhật lúc 14:05"; HTML server có widget: không, có fallback: có; widget sau hydrate: có; số lần render khối giờ: 2
[development] suppress-cha-widget: recoverable 1 ("Hydration failed because the server rendered HTML didn't match the client. As a result thi…"); giữ node <main>: không; chữ giờ sau hydrate: "Cập nhật lúc 14:05 (giờ Việt Nam)"; HTML server có widget: không, có fallback: không; widget sau hydrate: có; số lần render khối giờ: 2
[development] hai-luot: recoverable 0; giữ node <main>: có; chữ giờ sau hydrate: "Cập nhật lúc 14:05"; HTML server có widget: không, có fallback: có; widget sau hydrate: có; số lần render khối giờ: 2
[development] mui-gio-co-dinh: recoverable 0; giữ node <main>: có; chữ giờ sau hydrate: "Cập nhật lúc 14:05 (giờ Việt Nam)"; HTML server có widget: không, có fallback: có; widget sau hydrate: có; số lần render khối giờ: 1
[development] extension-trong-root: recoverable 1 ("Hydration failed because the server rendered HTML didn't match the client. As a result thi…"); giữ node <main>: không; chữ giờ sau hydrate: "Cập nhật lúc 14:05 (giờ Việt Nam)"; HTML server có widget: không, có fallback: có; widget sau hydrate: có; số lần render khối giờ: 2; phần tử extension còn: không
[development] extension-o-body: recoverable 0; giữ node <main>: có; thẻ extension còn: có
[development] theme-khong-suppress: recoverable 0; console.error 1 (cảnh báo thuộc tính lệch: có); class của <html> sau hydrate: "dark"
[development] theme-suppress-html: recoverable 0; console.error 0 (cảnh báo thuộc tính lệch: không); class của <html> sau hydrate: "dark"
[production] ngay-tho: recoverable 1 ("Minified React error #418; visit https://react.dev/errors/418?args[]=text&args[]= for the …"); giữ node <main>: không; chữ giờ sau hydrate: "Cập nhật lúc 14:05"; HTML server có widget: không, có fallback: không; widget sau hydrate: có; số lần render khối giờ: 4; componentStack: p < GioTheoRuntime < header < div < Khung
[production] bao-suspense: recoverable 2 ("Minified React error #418; visit https://react.dev/errors/418?args[]=text&args[]= for the …"); giữ node <main>: có; chữ giờ sau hydrate: "Cập nhật lúc 14:05"; HTML server có widget: không, có fallback: không; widget sau hydrate: có; số lần render khối giờ: 3
[production] suppress: recoverable 0; giữ node <main>: có; chữ giờ sau hydrate: "Cập nhật lúc 07:05"; HTML server có widget: không, có fallback: có; widget sau hydrate: có; số lần render khối giờ: 1
[production] suppress-o-header: recoverable 1 ("Minified React error #418; visit https://react.dev/errors/418?args[]=text&args[]= for the …"); giữ node <main>: không; chữ giờ sau hydrate: "Cập nhật lúc 14:05"; HTML server có widget: không, có fallback: có; widget sau hydrate: có; số lần render khối giờ: 3
[production] suppress-cha-widget: recoverable 1 ("Minified React error #418; visit https://react.dev/errors/418?args[]=HTML&args[]= for the …"); giữ node <main>: không; chữ giờ sau hydrate: "Cập nhật lúc 14:05 (giờ Việt Nam)"; HTML server có widget: không, có fallback: không; widget sau hydrate: có; số lần render khối giờ: 2
[production] hai-luot: recoverable 0; giữ node <main>: có; chữ giờ sau hydrate: "Cập nhật lúc 14:05"; HTML server có widget: không, có fallback: có; widget sau hydrate: có; số lần render khối giờ: 2
[production] mui-gio-co-dinh: recoverable 0; giữ node <main>: có; chữ giờ sau hydrate: "Cập nhật lúc 14:05 (giờ Việt Nam)"; HTML server có widget: không, có fallback: có; widget sau hydrate: có; số lần render khối giờ: 1
[production] extension-trong-root: recoverable 1 ("Minified React error #418; visit https://react.dev/errors/418?args[]=HTML&args[]= for the …"); giữ node <main>: không; chữ giờ sau hydrate: "Cập nhật lúc 14:05 (giờ Việt Nam)"; HTML server có widget: không, có fallback: có; widget sau hydrate: có; số lần render khối giờ: 2; phần tử extension còn: không
[production] extension-o-body: recoverable 0; giữ node <main>: có; thẻ extension còn: có
[production] theme-khong-suppress: recoverable 0; console.error 0 (cảnh báo thuộc tính lệch: không); class của <html> sau hydrate: "dark"
[production] theme-suppress-html: recoverable 0; console.error 0 (cảnh báo thuộc tính lệch: không); class của <html> sau hydrate: "dark"
✓ Repro react-18 đạt kỳ vọng ở cả development và production: giờ theo múi giờ runtime và nhánh typeof window làm dựng lại cả root; suppressHydrationWarning chỉ che một cấp và giữ nguyên chữ sai của server; render hai lượt, múi giờ ghi rõ và use(browser()) hydrate không lỗi; componentStack trong onRecoverableError chỉ ra component lệch; class theme do script đặt trên <html> được giữ.
```
