# Repro react-17: promise cho `use()` được tạo ở đâu

## Mục đích

Cho thấy bằng React 19 thật (`react-dom/client` trên DOM của `jsdom`, dùng `act`):

1. `use(fetch(...))` tạo promise ngay trong render thì kẹt ở fallback mãi: mỗi lần response về, React render lại từ đầu, gọi lại hàm fetch và tạo request mới. Bọc bằng `useMemo(..., [])` ngay trong component đang suspend cũng không cứu được, vì component chưa mount lần nào nên React không giữ giá trị memo.
2. Cache promise theo key (như thư viện cache tối giản, một `Map` ở module) thì cùng key luôn trả cùng promise, chỉ có 1 request và nội dung hiện ra.
3. Khi trang chi tiết là một chunk JS riêng (`React.lazy`), tạo promise bên trong component thì request dữ liệu chỉ bắt đầu sau khi tải xong code; tạo promise lúc điều hướng (như loader của router) thì tải code và tải dữ liệu chạy song song.
4. Hai `use()` trong cùng một component với promise tạo lười thì request thứ hai chỉ bắt đầu khi promise thứ nhất xong; tạo cả hai promise trước khi render thì chạy song song.
5. Cache không tự biết dữ liệu trên server đã đổi: render lại vẫn đọc promise cũ với giá cũ. Phải xóa entry và tạo promise mới. Làm việc đó trong `startTransition` thì React giữ nội dung cũ trong lúc chờ; không có transition thì React ẩn nội dung cũ và hiện fallback.

Mạng là giả và có **đồng hồ ảo**: mỗi request có độ trễ cố định, repro luôn cho request xong sớm nhất "về" trước và đẩy đồng hồ tới thời điểm đó. Mọi thời gian in ra là ms ảo, nên kết quả tất định, không phụ thuộc tốc độ máy.

Độ trễ giả định: chunk JS `code` 400, API `product` 300, API `reviews` 500 (ms ảo).

Các biến thể:

- `promise-trong-render`: `Product` gọi `use(net.request('product'))` trong render, bọc trong `<Suspense>`. Repro cho mạng chạy 10 bước.
- `usememo-trong-component`: như trên nhưng promise được tạo bằng `useMemo(() => net.request('product'), [])` trong chính `Product`.
- `cache-theo-key`: `Product` gọi `use(cache.get('product'))`, cache là một `Map` theo key.
- `tao-trong-component-lazy`: `ProductPage` được tải bằng `React.lazy` (request `code`), và chỉ gọi `cache.get('product')` khi đã render.
- `loader-song-song-code`: trước khi render, gọi `cache.get('product')` (vai trò loader của router), truyền promise xuống `ProductPage` lười tải qua props.
- `hai-use-tao-luoi`: một component gọi `use(cache.get('product'))` rồi `use(cache.get('reviews'))`.
- `hai-use-preload`: như trên nhưng gọi `cache.get` cho cả hai trước khi render.
- `invalidate-trong-transition` và `invalidate-khong-transition`: sản phẩm hiện "giá 100", rồi giá trên server đổi thành "giá 120". Repro render lại một lần không invalidate, rồi xóa entry trong cache, tạo promise mới và đưa vào state, có hoặc không bọc bằng `startTransition`.

Giới hạn:

- Repro không chạy Server Components (repo không có gói `react-server-dom-*`), nên phần Server Component trong bài dựa trên tài liệu react.dev, không dựa trên repro này.
- Repro không đo tới cơ chế gom lần hiện nội dung theo thời gian thật của trình duyệt; nó chỉ khẳng định thứ tự và thời điểm ảo.
- Repro không kiểm cảnh báo "A component was suspended by an uncached promise" mà tài liệu `use` nhắc tới; trong lần chạy với `act` ở Node, repro không bắt được cảnh báo này qua `console.error`, nên bài không dựa vào cảnh báo đó.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-17 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `promise-trong-render` và `usememo-trong-component`: sau 10 lần response về vẫn chỉ thấy fallback, và số request ít nhất 10 (mỗi lần render lại tạo request mới).
- `cache-theo-key`: hiện lúc 300, đúng 1 request.
- `tao-trong-component-lazy`: request `product` bắt đầu lúc 400 (khi code về), hiện lúc 700 = 400 + 300.
- `loader-song-song-code`: `code` và `product` cùng bắt đầu lúc 0, hiện lúc 400 = max(400, 300).
- `hai-use-tao-luoi`: `reviews` bắt đầu lúc 300 (khi `product` về), đủ dữ liệu lúc 800 = 300 + 500.
- `hai-use-preload`: cả hai bắt đầu lúc 0, đủ dữ liệu lúc 500.
- Hai biến thể invalidate: render lại khi chưa invalidate vẫn thấy "giá 100", `cache.get` vẫn trả "giá 100"; sau invalidate thấy "giá 120" với đúng 2 request. Trong lúc chờ promise mới, biến thể có transition vẫn hiện "giá 100" (không ẩn), biến thể không transition hiện fallback và ẩn nội dung cũ (`display: none`).
- Dòng cuối là `✓ Repro react-17 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[promise-trong-render] sau 10 lần response về: số request 12, vẫn chỉ thấy fallback: true
[usememo-trong-component] sau 10 lần response về: số request 12, vẫn chỉ thấy fallback: true
[cache-theo-key] hiện lúc 300 ms ảo, số request 1
[tao-trong-component-lazy] hiện lúc 700 ms ảo; bắt đầu: code@0, product@400
[loader-song-song-code] hiện lúc 400 ms ảo; bắt đầu: product@0, code@0
[hai-use-tao-luoi] đủ dữ liệu lúc 800 ms ảo; bắt đầu: product@0, reviews@300
[hai-use-preload] đủ dữ liệu lúc 500 ms ảo; bắt đầu: product@0, reviews@0
[invalidate-trong-transition] render lại sau khi server đổi giá: "giá 100"; cache.get trả: "giá 100"; trong lúc chờ promise mới: "giá 100" (nội dung cũ bị ẩn: false); cuối cùng: "giá 120"; số request 2
[invalidate-khong-transition] render lại sau khi server đổi giá: "giá 100"; cache.get trả: "giá 100"; trong lúc chờ promise mới: "giá 100fallback" (nội dung cũ bị ẩn: true); cuối cùng: "giá 120"; số request 2
✓ Repro react-17 đạt kỳ vọng: promise tạo trong render (kể cả bọc useMemo) kẹt ở fallback và gửi request liên tục; cache theo key chỉ gửi 1 request; loader chạy song song với tải code; hai use() tạo lười thì nối đuôi; cache không tự biết dữ liệu đổi, phải invalidate, và invalidate trong transition thì giữ nội dung cũ
```

Ở biến thể không transition, `textContent` vẫn chứa "giá 100" vì React giữ nút cũ trong DOM nhưng đặt `display: none`; repro kiểm thuộc tính đó.

Khi sửa tạm `promise-trong-render` để luôn dùng lại một promise (`globalThis.__p ??= net.request('product')`), repro in `✗ promise-trong-render: nội dung không được hiện, phải kẹt ở fallback` và `✗ promise-trong-render: mỗi lần response về phải tạo request mới (>= 10), thấy 1`, rồi thoát 1.
