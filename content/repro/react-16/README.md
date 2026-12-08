# Repro react-16: network waterfall cha con trên trang dashboard

## Mục đích

Cho thấy khi component cha fetch xong mới render các widget con và mỗi widget tự fetch, thời gian tới lúc đủ dữ liệu là **độ trễ của cha cộng độ trễ của widget chậm nhất**, còn khi mọi request bắt đầu cùng lúc thì chỉ còn **độ trễ của request chậm nhất**. Đồng thời cho thấy chuyển sang `use()` + `<Suspense>` **không** tự xóa waterfall nếu promise được tạo lúc component con render, và so hai cách đặt Suspense boundary.

Repro render component thật bằng React 19 (`react-dom/client`) trên DOM của `jsdom`, dùng `act` của React. Mạng là giả và có **đồng hồ ảo**: mỗi request có độ trễ cố định, repro luôn cho request xong sớm nhất "về" trước và đẩy đồng hồ tới thời điểm đó. Mọi thời gian in ra là ms ảo, nên kết quả tất định, không phụ thuộc tốc độ máy.

Độ trễ giả định: `config` 400, `sales` 300, `traffic` 500, `orders` 800 (ms ảo). Danh sách widget cố định, dữ liệu widget không phụ thuộc kết quả `config`.

Các biến thể tải dữ liệu:

- `effect-cha-con`: `Dashboard` fetch `config` trong `useEffect`, chưa có `config` thì chỉ hiện "Đang tải"; có rồi mới render ba `Widget`, mỗi widget fetch trong `useEffect` của nó.
- `nang-len-cha-song-song`: `Dashboard` gửi cả bốn request cùng lúc trong một effect bằng `Promise.all`, rồi truyền dữ liệu xuống widget qua props.
- `use-tao-promise-trong-con` (bẫy): `Dashboard` và `Widget` đọc dữ liệu bằng `use()` trong `<Suspense>`, promise được cache theo tên trong một `Map`, nhưng mỗi widget chỉ tạo promise của nó khi chính nó render.
- `preload-roi-use`: giống biến thể trên, nhưng cả bốn promise được tạo **trước** khi render (như route loader hay event handler).

Hai cách đặt Suspense boundary (dữ liệu đã preload như `preload-roi-use`):

- `mot-boundary`: một `<Suspense>` bọc cả ba widget.
- `moi-widget-mot-boundary`: mỗi widget một `<Suspense>`.
- `tach-khoi-config`: `config` chỉ được đọc trong một `Header` có `<Suspense>` riêng; boundary của từng widget là anh em của `Header`, không nằm dưới component nào đang chờ `config`.

Thêm hai trường hợp:

- `phu-thuoc-that`: như `tach-khoi-config`, nhưng `traffic` thật sự cần `config` và không có Server Components. Request độc lập (`config`, `sales`, `orders`) vẫn được tạo trước khi render; riêng promise của `traffic` là `config.then(() => request traffic)`, tức được nối ngay khi `config` về, không chờ component render.
- `phu-thuoc-orders`: như `phu-thuoc-that`, nhưng ô phụ thuộc là `orders` (widget chậm nhất): `config`, `sales`, `traffic` được tạo trước khi render, promise của `orders` là `config.then(() => request orders)`.
- `chuyen-dashboard-cache-theo-ten` và `chuyen-dashboard-cache-theo-id`: mỗi widget có `<Suspense>` riêng, đọc promise preload bằng `use()`. Preload dữ liệu dashboard `A` rồi render; lúc 300 (khi `sales` của `A` đã về, `traffic` và `orders` của `A` còn đang chạy) preload `B` (như loader chạy lại khi param của route đổi) rồi render lại với `id = B`. Bản đầu cache promise theo tên widget, bản sau theo `id dashboard + tên widget`. Repro kiểm chữ người dùng thấy (bỏ phần React đang ẩn bằng `display: none`).
- `loi-khong-error-boundary` và `loi-co-error-boundary`: như `tach-khoi-config`, nhưng API `orders` reject lúc 800. Bản đầu chỉ có `<Suspense>` quanh từng widget; bản sau bọc thêm mỗi widget bằng một Error Boundary (class component có `getDerivedStateFromError`). Repro đếm lỗi được Error Boundary bắt (`onCaughtError` của `createRoot`) và lỗi không ai bắt (trong môi trường `act`, `act` ném lại lỗi này thay vì gọi `onUncaughtError`).

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

Giới hạn:

- `act` và đồng hồ ảo không mô phỏng việc React gom các lần hiện nội dung đã suspend ở trình duyệt (tài liệu `<Suspense>` nói tối đa một lần mỗi 300 ms). Trên trình duyệt thật, hai boundary sẵn sàng cách nhau dưới 300 ms có thể được hiện cùng lúc.
- Ở `use-tao-promise-trong-con`, trong môi trường `act` của repro, ba widget anh em còn bắt đầu request nối đuôi nhau (`traffic` chỉ bắt đầu khi `sales` về). React 19 có cơ chế "pre-warm" anh em sau khi fallback commit; repro này không kiểm việc đó trên trình duyệt, nên chỉ khẳng định phần chắc chắn: không request nào của widget bắt đầu trước khi `config` về.

## Lệnh chạy

```bash
cd content/repro/react-16 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `effect-cha-con`: ba request widget bắt đầu lúc 400 (đúng lúc `config` về), đủ ba widget lúc 1200 = 400 + 800.
- `nang-len-cha-song-song`: cả bốn request bắt đầu lúc 0, đủ ba widget lúc 800, tức request chậm nhất.
- `use-tao-promise-trong-con`: không request widget nào bắt đầu trước 400, xong không sớm hơn 1200. Vẫn là waterfall dù đã dùng Suspense.
- `preload-roi-use`: cả bốn request bắt đầu lúc 0, đủ ba widget lúc 800.
- Mỗi biến thể gửi đúng 4 request.
- `mot-boundary`: cả ba widget hiện cùng lúc 800, khi widget chậm nhất xong.
- `moi-widget-mot-boundary`: `sales` hiện lúc 400 (dữ liệu có từ 300 nhưng còn chờ `config` của `Dashboard`), `traffic` lúc 500, `orders` lúc 800.
- `tach-khoi-config`: `sales` lúc 300, `traffic` lúc 500, `orders` lúc 800, tức mỗi widget hiện đúng lúc dữ liệu của nó về.
- `phu-thuoc-that`: `config`, `sales`, `orders` bắt đầu lúc 0, `traffic` bắt đầu lúc 400; `sales` hiện lúc 300, `orders` lúc 800, `traffic` lúc 900 = max(300, 800, 400 + 500).
- `phu-thuoc-orders`: `config`, `sales`, `traffic` bắt đầu lúc 0, `orders` bắt đầu lúc 400; `sales` hiện lúc 300, `traffic` lúc 500, `orders` lúc 1200 = 400 + 800.
- `chuyen-dashboard-cache-theo-ten`: sau khi chuyển sang `B` không có request mới nào, DOM cuối vẫn là dữ liệu của `A` (`sales-A`, `traffic-A`, `orders-A`).
- `chuyen-dashboard-cache-theo-id`: sau khi chuyển có đúng 3 request mới cho `B`, DOM cuối là dữ liệu của `B`, và từ lúc chuyển không lần nào người dùng thấy dữ liệu của `A`, kể cả khi `traffic`, `orders` của `A` về muộn lúc 500 và 800.
- `loi-khong-error-boundary`: khi `orders` reject, DOM cuối rỗng (React gỡ cả cây), 1 lỗi không ai bắt.
- `loi-co-error-boundary`: `sales-data`, `traffic-data` vẫn còn, ô `orders` hiện "Lỗi orders", 1 lỗi được Error Boundary bắt, 0 lỗi không ai bắt.
- Dòng cuối là `✓ Repro react-16 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[effect-cha-con] đủ 3 widget lúc 1200 ms ảo; request bắt đầu: config@0, sales@400, traffic@400, orders@400; số request: 4
[nang-len-cha-song-song] đủ 3 widget lúc 800 ms ảo; request bắt đầu: config@0, sales@0, traffic@0, orders@0; số request: 4
[use-tao-promise-trong-con] đủ 3 widget lúc 2000 ms ảo; request bắt đầu: config@0, sales@400, traffic@700, orders@1200; số request: 4
[preload-roi-use] đủ 3 widget lúc 800 ms ảo; request bắt đầu: config@0, sales@0, traffic@0, orders@0; số request: 4
[mot-boundary] widget hiện lúc (ms ảo): sales@800, traffic@800, orders@800
[moi-widget-mot-boundary] widget hiện lúc (ms ảo): sales@400, traffic@500, orders@800
[tach-khoi-config] widget hiện lúc (ms ảo): sales@300, traffic@500, orders@800
[phu-thuoc-that] widget hiện lúc (ms ảo): sales@300, traffic@900, orders@800; request bắt đầu: config@0, sales@0, orders@0, traffic@400
[phu-thuoc-orders] widget hiện lúc (ms ảo): sales@300, traffic@500, orders@1200; request bắt đầu: config@0, sales@0, traffic@0, orders@400
[chuyen-dashboard-cache-theo-ten] chuyển A -> B lúc 300 ms ảo; response A về muộn lúc: traffic@500, orders@800; request mới sau khi chuyển: 0; DOM cuối: "sales-Atraffic-Aorders-A"; còn thấy dữ liệu A sau khi chuyển: true
[chuyen-dashboard-cache-theo-id] chuyển A -> B lúc 300 ms ảo; response A về muộn lúc: traffic@500, orders@800; request mới sau khi chuyển: 3; DOM cuối: "sales-Btraffic-Borders-B"; còn thấy dữ liệu A sau khi chuyển: false
[loi-khong-error-boundary] orders reject lúc 800 ms ảo; DOM cuối: ""; lỗi được Error Boundary bắt: 0, lỗi không ai bắt: 1
[loi-co-error-boundary] orders reject lúc 800 ms ảo; DOM cuối: "config-oksales-datatraffic-dataLỗi orders"; lỗi được Error Boundary bắt: 1, lỗi không ai bắt: 0
✓ Repro react-16 đạt kỳ vọng: fetch trong effect cha con tạo waterfall (config + widget chậm nhất); đưa lên cha hoặc preload thì chỉ còn request chậm nhất; use() với promise tạo trong con vẫn là waterfall; một boundary hiện cùng lúc, mỗi widget một boundary hiện lần lượt; boundary tách khỏi nhánh chờ config thì widget hiện đúng lúc dữ liệu về; phụ thuộc thật chỉ nối request phụ thuộc sau config; promise preload phải cache theo id dashboard, cache theo tên widget hiện dữ liệu dashboard cũ; widget lỗi gỡ cả cây nếu thiếu Error Boundary, có Error Boundary thì chỉ ô đó lỗi
```

Khi sửa tạm cho `loi-co-error-boundary` không bọc Error Boundary và cho `traffic` chờ thêm `orders` mới gửi, repro in ba dòng `✗` (`phu-thuoc-that` thấy `traffic` bắt đầu lúc 800 và hiện lúc 1300; `loi-co-error-boundary` thấy DOM rỗng) rồi thoát 1.

Khi sửa tạm cho cache luôn theo tên widget và cho ô phụ thuộc luôn là `traffic`, repro in ba dòng `✗` (`phu-thuoc-orders` thấy `orders` hiện lúc 800, `traffic` lúc 900; `chuyen-dashboard-cache-theo-id` thấy 0 request mới và dữ liệu `A`) rồi thoát 1.

Khi sửa tạm `effect-cha-con` để `Dashboard` render widget ngay mà không chờ `config`, repro in `✗ effect-cha-con phải xong lúc 1200, thấy 800` và `✗ effect-cha-con: request của widget phải bắt đầu đúng lúc config về (400)`, rồi thoát 1.
