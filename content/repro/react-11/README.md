# Repro react-11: chuỗi useEffect nuôi state dẫn xuất ở màn giỏ hàng

## Mục đích

Cho thấy vì sao một chuỗi `useEffect` (tạm tính → giảm giá → tổng → trạng thái nút thanh toán), mỗi effect set state để kích hoạt effect sau, làm màn hình commit với giá trị cũ, render thừa cây con, và gửi một số tiền "lai" sai sang widget thanh toán bên ngoài React.

Repro render component thật bằng React 19 (`react-dom/client`, bản development) trên DOM của `jsdom`, dùng `act` của React. Thao tác của người dùng được gọi thẳng qua hàm mà component đưa ra (`api.setQty`, `api.restore`), không giả lập sự kiện chuột.

Luật giá (giả định của đề bài): đơn giá 200 000 đ, tạm tính từ 500 000 đ được giảm 10%, tổng dưới 300 000 đ thì khóa nút. Kịch bản: giỏ có 1 sản phẩm, người dùng đổi số lượng 1 → 3 (tổng đúng 540 000). Sau đó giỏ được khôi phục từ bản lưu (về 1 sản phẩm rồi lại 3 sản phẩm), đây không phải thao tác của người dùng.

Đo trên mỗi biến thể:

- Mỗi commit của component hiển thị tổng (một `useLayoutEffect` không deps ghi lại tổng, trạng thái nút, chữ trong DOM, và so với giá trị tính lại từ `items` của chính commit đó).
- `phase` của `<Profiler>` bao quanh giỏ hàng.
- Số lần render của `ItemList` (cây con không memo).
- Mọi số tiền gửi sang widget thanh toán (một `useEffect` theo `total`, đóng vai iframe bên thứ ba).
- Số lần hiện thông báo "Đơn đủ điều kiện giảm 10%" khi người dùng bấm và khi giỏ được khôi phục.

Các biến thể:

- `chuoi-effect`: bốn `useEffect` nối nhau, thông báo đặt trong effect theo `discount`.
- `gop-mot-effect`: gom cả chuỗi vào một `useEffect` set một object state dẫn xuất; thông báo vẫn trong effect.
- `chuoi-layout-effect`: như `chuoi-effect` nhưng đổi sang `useLayoutEffect` để "hết nháy".
- `tinh-trong-render`: không có state dẫn xuất, tính thẳng trong lúc render; thông báo nằm trong event handler (so giá của giỏ cũ và giỏ mới).
- `use-memo`: như trên nhưng bọc phép tính trong `useMemo`.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Khi sửa tạm cho event handler không gửi thông báo, repro in `✗ tinh-trong-render: bấm đổi số lượng phải hiện thông báo 1 lần, thấy 0` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-11 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `chuoi-effect`: 4 commit cho một lần đổi số lượng, 3 commit hiện tổng hoặc nút sai; commit đầu hiện số lượng 3 với tổng cũ 200 000; có commit hiện tổng lai 600 000 (tạm tính mới trừ giảm giá cũ); `ItemList` render 4 lần; widget nhận `[600000, 540000]`; khôi phục giỏ làm thông báo bắn thừa 1 lần.
- `gop-mot-effect`: 2 commit, 1 sai; widget nhận đúng `[540000]`; khôi phục giỏ vẫn bắn thông báo thừa 1 lần.
- `chuoi-layout-effect`: vẫn 4 commit, 3 sai; DOM ở commit đầu vẫn chứa 200 000; các commit sau có phase `nested-update`; widget vẫn nhận số lai `[600000, 540000]`.
- `tinh-trong-render` và `use-memo`: 1 commit, 0 sai; `ItemList` render 1 lần; widget nhận đúng `[540000]`; bấm đổi số lượng hiện thông báo 1 lần; khôi phục giỏ 0 lần.
- Mọi biến thể: cuối cùng tổng là 540 000 và nút bật.
- Dòng cuối là `✓ Repro react-11 đạt kỳ vọng…`, mã thoát 0.

jsdom không vẽ màn hình, nên repro đếm commit có giá trị sai chứ không đo được nhịp nháy. Việc commit do `useEffect` có thể được vẽ ra trước khi state update trong effect được xử lý là theo tài liệu `useEffect` của react.dev, không phải theo repro này.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[chuoi-effect] commit khi đổi số lượng: 4 (sai: 3); tổng qua các commit: [200000, 200000, 600000, 540000]; nút thanh toán qua các commit: [tắt, tắt, tắt, bật]; Profiler: [update, update, update, update]; ItemList render: 4; widget nhận: [600000, 540000]; thông báo khi bấm: 1; thông báo khi khôi phục giỏ: 1; tổng cuối: 540000; nút cuối: bật
[gop-mot-effect] commit khi đổi số lượng: 2 (sai: 1); tổng qua các commit: [200000, 540000]; nút thanh toán qua các commit: [tắt, bật]; Profiler: [update, update]; ItemList render: 2; widget nhận: [540000]; thông báo khi bấm: 1; thông báo khi khôi phục giỏ: 1; tổng cuối: 540000; nút cuối: bật
[chuoi-layout-effect] commit khi đổi số lượng: 4 (sai: 3); tổng qua các commit: [200000, 200000, 600000, 540000]; nút thanh toán qua các commit: [tắt, tắt, tắt, bật]; Profiler: [update, nested-update, nested-update, nested-update]; ItemList render: 4; widget nhận: [600000, 540000]; thông báo khi bấm: 1; thông báo khi khôi phục giỏ: 1; tổng cuối: 540000; nút cuối: bật
[tinh-trong-render] commit khi đổi số lượng: 1 (sai: 0); tổng qua các commit: [540000]; nút thanh toán qua các commit: [bật]; Profiler: [update]; ItemList render: 1; widget nhận: [540000]; thông báo khi bấm: 1; thông báo khi khôi phục giỏ: 0; tổng cuối: 540000; nút cuối: bật
[use-memo] commit khi đổi số lượng: 1 (sai: 0); tổng qua các commit: [540000]; nút thanh toán qua các commit: [bật]; Profiler: [update]; ItemList render: 1; widget nhận: [540000]; thông báo khi bấm: 1; thông báo khi khôi phục giỏ: 0; tổng cuối: 540000; nút cuối: bật
✓ Repro react-11 đạt kỳ vọng: chuỗi effect tốn 4 commit (3 sai) và gửi số lai 600000 cho widget; tính trong render chỉ 1 commit đúng và widget nhận đúng 540000.
```
