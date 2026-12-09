# Repro react-14: hàm async trong startTransition, set state sau await và kết quả lệch thứ tự

## Mục đích

Cho thấy ba hành vi của Action async trong `startTransition` trên React 19:

- **Phần A.** Set state sau `await` mà không bọc lại `startTransition` là cập nhật thường, không phải Transition: khi hàng mới của bảng suspend (đọc tên khách bằng `use`), bảng đang hiện bị ẩn và thay bằng fallback của `<Suspense>`. Bọc lại `startTransition` sau `await` thì bảng cũ được giữ, `isPending` là `true` cho tới khi dữ liệu mới sẵn sàng.
- **Phần B.** Bấm lọc "Đang giao" rồi "Đã hủy"; phản hồi của "Đã hủy" về trước, "Đang giao" về sau. Chỉ bọc lại `startTransition` thì bảng cuối cùng là kết quả "Đang giao" trong khi nút lọc là "Đã hủy". Khi request cũ còn bay, kết quả "Đã hủy" cũng chưa được commit vì các Transition đang chạy bị gộp lại. Hủy request cũ bằng `AbortController`, bắt `AbortError` và chỉ nhận kết quả của lần bấm mới nhất thì bảng khớp nút lọc và hiện ngay khi phản hồi mới về.
- **Phần C.** Ba lần bấm "+1" từ số lượng 1, mỗi lần ghi số lượng mới lên server. Dùng `useTransition` gửi song song, server xử lý xong theo thứ tự 3, 4, 2 thì màn hình và server đều dừng ở 2. Dùng `useActionState` thì React xếp hàng: mỗi lúc chỉ một request, gửi lần lượt 2, 3, 4, màn hình và server đều là 4.

Repro render component thật bằng React 19 (`react-dom/client`, bản development) trên DOM của `jsdom`, dùng `act` của React. Mọi "request" là promise do repro tự resolve theo thứ tự định sẵn, nên kết quả không phụ thuộc thời gian máy và không cần mạng. Server giả lập lưu giá trị theo thứ tự request được xử lý xong.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Khi sửa tạm nhánh `khong-boc` cho bọc lại `startTransition`, repro in `✗ A khong-boc: set state sau await (không bọc) phải làm bảng đã hiện bị thay bằng fallback, …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-14 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `A khong-boc`: khi danh sách mới đã về và hàng mới đang chờ tên khách, bảng bị ẩn (`display: none`) và fallback "Đang tải bảng…" hiện ra; `isPending` đã về `false`.
- `A boc-lai`: cùng thời điểm đó bảng cũ "A1: Khách cũ" vẫn hiện, không có fallback, `isPending` là `true`.
- `B boc-lai`: sau khi phản hồi "Đã hủy" về, bảng vẫn là kết quả ban đầu và `isPending` vẫn `true`; cuối cùng nút lọc là `da-huy` nhưng bảng là "D1: Khách đang giao" (kết quả của lần bấm cũ).
- `B bo-ket-qua-cu`: 1 request bị hủy; bảng là "H1: Khách đã hủy" ngay khi phản hồi "Đã hủy" về, khớp nút lọc; không có lỗi ở Error Boundary.
- `C song-song`: tối đa 3 request cùng lúc; màn hình hiện 2, server lưu 2 (đúng ra là 4).
- `C use-action-state`: tối đa 1 request cùng lúc; gửi lần lượt `[2,3,4]`; màn hình và server đều là 4.
- Dòng cuối là `✓ Repro react-14 đạt kỳ vọng…`, mã thoát 0.

jsdom không vẽ màn hình, nên repro xét DOM (phần tử bị ẩn bằng `display: none` coi như không hiện) chứ không đo nhịp nháy. Thứ tự phản hồi do repro chọn để dựng đúng ca lệch thứ tự; ngoài thực tế thứ tự này phụ thuộc mạng và server.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[A khong-boc] danh sách mới đã về, hàng mới đang chờ tên khách: lọc=dang-giao, isPending=idle, kết quả của=dang-giao, bảng=(không có), fallback=có
[A khong-boc] tên khách đã về: lọc=dang-giao, isPending=idle, kết quả của=dang-giao, bảng=D1: Khách đang giao, fallback=không
[A boc-lai] danh sách mới đã về, hàng mới đang chờ tên khách: lọc=dang-giao, isPending=pending, kết quả của=tat-ca, bảng=A1: Khách cũ, fallback=không
[A boc-lai] tên khách đã về: lọc=dang-giao, isPending=idle, kết quả của=dang-giao, bảng=D1: Khách đang giao, fallback=không
[B boc-lai] sau khi phản hồi "da-huy" về: lọc=da-huy, isPending=pending, kết quả của=tat-ca, bảng=A1: Khách cũ, fallback=không
[B boc-lai] cuối cùng: lọc=da-huy, isPending=idle, kết quả của=dang-giao, bảng=D1: Khách đang giao, fallback=không; request bị hủy: 0; kết quả bị bỏ qua: 0
[B bo-ket-qua-cu] sau khi phản hồi "da-huy" về: lọc=da-huy, isPending=idle, kết quả của=da-huy, bảng=H1: Khách đã hủy, fallback=không
[B bo-ket-qua-cu] cuối cùng: lọc=da-huy, isPending=idle, kết quả của=da-huy, bảng=H1: Khách đã hủy, fallback=không; request bị hủy: 1; kết quả bị bỏ qua: 0
[C song-song] 3 lần bấm +1 từ 1: giá trị gửi lên [2,3,4]; tối đa 3 request cùng lúc; màn hình hiện 2; server lưu 2
[C use-action-state] 3 lần bấm +1 từ 1: giá trị gửi lên [2,3,4]; tối đa 1 request cùng lúc; màn hình hiện 4; server lưu 4
✓ Repro react-14 đạt kỳ vọng: set state sau await không bọc làm bảng bị thay bằng fallback; bọc lại thì giữ bảng cũ nhưng vẫn lệch thứ tự; hủy request cũ và bỏ kết quả cũ thì bảng khớp nút lọc; useActionState xếp hàng nên màn hình và server đều là 4.
```
