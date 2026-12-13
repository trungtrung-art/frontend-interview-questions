# Repro react-10: effect chạy hai lần ở dev, và vì sao ref cờ không sửa được

## Mục đích

Màn hình xác nhận đơn hàng có một effect khi mount làm ba việc: mở kết nối theo dõi trạng thái đơn, gửi page view cho analytics, và gọi API trừ điểm thưởng. Repro so sánh ba cách viết:

- `gop-trong-effect`: cả ba việc trong một effect, không cleanup.
- `ref-co`: như trên, thêm `useRef` làm cờ "đã chạy" để chặn lần chạy thứ hai.
- `thiet-ke-dung`: phân loại từng việc. Kết nối nằm trong effect có cleanup đối xứng (`connect` ở setup, `disconnect` ở cleanup). Page view vẫn ở effect, vì lý do gửi là màn hình được hiển thị. Trừ điểm chuyển sang event handler của nút, gửi kèm idempotency key gắn với đơn (`redeem-points:<orderId>`), và server giả không trừ lần nữa với key đã thấy.

Mỗi cách chạy hai lần, có và không có `<StrictMode>`, qua cùng một chuỗi: mount, bấm nút "Dùng điểm" hai lần liên tiếp (chỉ cách 3 có nút), bọc trong `<Activity>` rồi chuyển `mode` sang `"hidden"` và về `"visible"`, rời trang (unmount), bấm Back (mount component mới).

Phần thứ hai đo message trễ khi `orderId` đổi. Component `OrderStatus` mở kết nối theo `orderId`; handler của message tải chi tiết đơn (async) rồi `setStatus`. Kết nối giả làm như đặc tả WebSocket: đã `close()` thì message đến sau bị bỏ. Chuỗi: mount đơn `A1`, server đẩy một message của `A1` (handler bắt đầu tải chi tiết, chưa xong), chuyển sang đơn `B2` (cleanup đóng kết nối `A1`), server đẩy thêm một message của `A1` (bị bỏ), rồi lần tải chi tiết của message `A1` đầu tiên xong. Hai biến thể: `khong-active` (handler luôn `setStatus`) và `co-active` (effect có biến cục bộ `active`, cleanup đặt `false`, handler bỏ kết quả khi `active` là `false`).

Repro render component thật bằng React 19 (`react-dom/client`) trên DOM của `jsdom`, dùng `act` của React. Kết nối, analytics và server đều là đồ giả chỉ đếm số lần gọi, nên kết quả tất định, không cần mạng. Bản React chạy ở đây là bản development (không đặt `NODE_ENV=production`); "không StrictMode" là cách gần nhất để xem số lần chạy như production, không phải bản build production thật.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-10 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `gop-trong-effect` + `StrictMode`: sau mount có 2 kết nối đang mở, 2 page view, điểm bị trừ 2 lần.
- `gop-trong-effect` không `StrictMode`: mount chỉ trừ điểm 1 lần, nhưng `<Activity>` hiện lại thì trừ thêm 1 lần, bấm Back trừ thêm 1 lần nữa (tổng 3), và rời trang mà kết nối vẫn mở.
- `ref-co` + `StrictMode`: sau mount trông như chạy đúng một lần (1 kết nối, 1 page view, trừ 1 lần). Nhưng `<Activity>` ẩn mà kết nối vẫn mở, rời trang kết nối vẫn mở, và bấm Back thì mở kết nối thứ 2 và trừ điểm lần 2. Không `StrictMode` cũng trừ điểm lần 2 khi bấm Back.
- `thiet-ke-dung` + `StrictMode`: sau mount connect 2, disconnect 1, còn đúng 1 kết nối mở; page view trùng (2) ở dev; không gọi API trừ điểm. Bấm nút 2 lần gửi 2 request nhưng điểm chỉ bị trừ 1 lần. `<Activity>` ẩn thì 0 kết nối mở, hiện lại thì 1. Rời trang còn 0 kết nối, bấm Back còn 1, điểm vẫn chỉ bị trừ 1 lần.
- `thiet-ke-dung` không `StrictMode`: sau mount 1 kết nối, 1 page view; `<Activity>` hiện lại và bấm Back mỗi lần thêm 1 page view (tổng 3); điểm chỉ bị trừ 1 lần.
- Message trễ, cả hai biến thể: sau khi chuyển màn hình hiện `B2: đang chờ`; 1 message nhận trước khi đóng, 1 message bị bỏ sau khi đóng.
- `khong-active`: khi lần tải chi tiết của `A1` xong, màn hình `B2` hiện `A1: đã giao` (trạng thái đơn cũ ghi đè đơn mới).
- `co-active`: màn hình `B2` vẫn hiện `B2: đang chờ`.
- Dòng cuối là `✓ Repro react-10 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[gop-trong-effect + StrictMode]
  sau mount:          kết nối mở 2 (connect 2, disconnect 0), page view 2, request trừ điểm 2, điểm bị trừ 2 lần
  sau 2 lần bấm:      kết nối mở 2 (connect 2, disconnect 0), page view 2, request trừ điểm 2, điểm bị trừ 2 lần
  Activity đang ẩn:   kết nối mở 2 (connect 2, disconnect 0), page view 2, request trừ điểm 2, điểm bị trừ 2 lần
  Activity hiện lại:  kết nối mở 4 (connect 4, disconnect 0), page view 4, request trừ điểm 4, điểm bị trừ 4 lần
  sau khi rời trang:  kết nối mở 4 (connect 4, disconnect 0), page view 4, request trừ điểm 4, điểm bị trừ 4 lần
  sau khi bấm Back:   kết nối mở 6 (connect 6, disconnect 0), page view 6, request trừ điểm 6, điểm bị trừ 6 lần
[gop-trong-effect]
  sau mount:          kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 1, điểm bị trừ 1 lần
  sau 2 lần bấm:      kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 1, điểm bị trừ 1 lần
  Activity đang ẩn:   kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 1, điểm bị trừ 1 lần
  Activity hiện lại:  kết nối mở 2 (connect 2, disconnect 0), page view 2, request trừ điểm 2, điểm bị trừ 2 lần
  sau khi rời trang:  kết nối mở 2 (connect 2, disconnect 0), page view 2, request trừ điểm 2, điểm bị trừ 2 lần
  sau khi bấm Back:   kết nối mở 3 (connect 3, disconnect 0), page view 3, request trừ điểm 3, điểm bị trừ 3 lần
[ref-co + StrictMode]
  sau mount:          kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 1, điểm bị trừ 1 lần
  sau 2 lần bấm:      kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 1, điểm bị trừ 1 lần
  Activity đang ẩn:   kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 1, điểm bị trừ 1 lần
  Activity hiện lại:  kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 1, điểm bị trừ 1 lần
  sau khi rời trang:  kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 1, điểm bị trừ 1 lần
  sau khi bấm Back:   kết nối mở 2 (connect 2, disconnect 0), page view 2, request trừ điểm 2, điểm bị trừ 2 lần
[ref-co]
  sau mount:          kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 1, điểm bị trừ 1 lần
  sau 2 lần bấm:      kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 1, điểm bị trừ 1 lần
  Activity đang ẩn:   kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 1, điểm bị trừ 1 lần
  Activity hiện lại:  kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 1, điểm bị trừ 1 lần
  sau khi rời trang:  kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 1, điểm bị trừ 1 lần
  sau khi bấm Back:   kết nối mở 2 (connect 2, disconnect 0), page view 2, request trừ điểm 2, điểm bị trừ 2 lần
[thiet-ke-dung + StrictMode]
  sau mount:          kết nối mở 1 (connect 2, disconnect 1), page view 2, request trừ điểm 0, điểm bị trừ 0 lần
  sau 2 lần bấm:      kết nối mở 1 (connect 2, disconnect 1), page view 2, request trừ điểm 2, điểm bị trừ 1 lần
  Activity đang ẩn:   kết nối mở 0 (connect 2, disconnect 2), page view 2, request trừ điểm 2, điểm bị trừ 1 lần
  Activity hiện lại:  kết nối mở 1 (connect 4, disconnect 3), page view 4, request trừ điểm 2, điểm bị trừ 1 lần
  sau khi rời trang:  kết nối mở 0 (connect 4, disconnect 4), page view 4, request trừ điểm 2, điểm bị trừ 1 lần
  sau khi bấm Back:   kết nối mở 1 (connect 6, disconnect 5), page view 6, request trừ điểm 2, điểm bị trừ 1 lần
[thiet-ke-dung]
  sau mount:          kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 0, điểm bị trừ 0 lần
  sau 2 lần bấm:      kết nối mở 1 (connect 1, disconnect 0), page view 1, request trừ điểm 2, điểm bị trừ 1 lần
  Activity đang ẩn:   kết nối mở 0 (connect 1, disconnect 1), page view 1, request trừ điểm 2, điểm bị trừ 1 lần
  Activity hiện lại:  kết nối mở 1 (connect 2, disconnect 1), page view 2, request trừ điểm 2, điểm bị trừ 1 lần
  sau khi rời trang:  kết nối mở 0 (connect 2, disconnect 2), page view 2, request trừ điểm 2, điểm bị trừ 1 lần
  sau khi bấm Back:   kết nối mở 1 (connect 3, disconnect 2), page view 3, request trừ điểm 2, điểm bị trừ 1 lần
[message trễ: khong-active]
  sau khi chuyển sang B2: "B2: đang chờ"
  message nhận trước khi đóng 1, message bị bỏ sau khi đóng 1
  sau khi lần tải chi tiết của A1 xong: "A1: đã giao"
[message trễ: co-active]
  sau khi chuyển sang B2: "B2: đang chờ"
  message nhận trước khi đóng 1, message bị bỏ sau khi đóng 1
  sau khi lần tải chi tiết của A1 xong: "B2: đang chờ"
✓ Repro react-10 đạt kỳ vọng: gộp trong effect thì trừ điểm lại mỗi lần effect chạy lại (StrictMode, Activity, Back); ref cờ chỉ che lần chạy thứ hai ở dev, vẫn rò kết nối và trừ điểm khi Back; thiết kế phân loại giữ đúng một kết nối và chỉ trừ điểm một lần; cờ active trong effect chặn kết quả trễ của đơn cũ ghi đè đơn mới
```

Khi sửa tạm handler của `co-active` cho bỏ kiểm `active`, repro in `✗ message trễ co-active: màn hình B2 phải giữ trạng thái của B2, thấy "A1: đã giao"` và thoát 1. Khi sửa tạm cleanup của kết nối trong `thiet-ke-dung` thành không làm gì, repro in các dòng `✗ thiet-ke-dung + StrictMode: phải connect 2, disconnect 1, mở 1, thấy kết nối mở 2 (connect 2, disconnect 0)…`, `✗ thiet-ke-dung: rời trang phải đóng hết kết nối, thấy 4`… và thoát 1.
