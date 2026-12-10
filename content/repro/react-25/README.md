# Repro react-25: nút thích cập nhật lạc quan bằng useOptimistic

## Mục đích

Kiểm, bằng component thật (React 19, `react-dom/client` trên DOM của `jsdom`, dùng `act`), một nút thích có `{ liked, count }` do component cha giữ làm nguồn sự thật, còn nút dùng `useOptimistic(post, reducer)` để hiện kết quả ngay khi bấm. "Server" là các Promise do test tự resolve hoặc reject, nên thứ tự trả lời do test quyết định, không phụ thuộc mạng hay đồng hồ.

Bảy kịch bản:

- **A thành công**: lúc chờ server, nút đã hiện trạng thái mới; server xác nhận xong, state thật và state lạc quan trùng nhau.
- **B lỗi, có `try/catch`**: Action ném lỗi, giao diện tự quay về state thật và hiện thông báo lỗi.
- **C lỗi, không catch**:
  - C1: Action chạy bằng `startTransition` lấy từ `useTransition` thì Error Boundary gần nhất thay cả nút bằng fallback.
  - C2: Action chạy bằng `startTransition` độc lập import từ `react` thì không Error Boundary nào hiện, giao diện quay về, lỗi chỉ ra `console.error`, người dùng không được báo gì.
- **D nền đổi trong lúc chờ**: count thật đổi 10 → 11 (người khác vừa thích, cha nhận dữ liệu mới bằng một cập nhật thường) khi request còn chờ. So setter giá trị tuyệt đối tính lúc bấm (`count + 1`) với reducer cộng tương đối.
- **E phản hồi về sai thứ tự**: bấm thích rồi bỏ thích; server xử lý theo thứ tự đến (cuối cùng: không thích, 10) nhưng phản hồi của request 2 về trước request 1. So cách ghi kết quả server sau mỗi `await` (ngây thơ) với cách bỏ qua phản hồi của request cũ bằng số thứ tự.
- **G lần bấm mới nhất lỗi**: bấm thích (request 1, server lưu được) rồi bỏ thích (request 2, server lỗi); sự thật trên server là thích, 11. So chính sách `guarded` (chỉ ghi phản hồi của lần bấm mới nhất) với `monotonic` (ghi phản hồi thành công nếu số thứ tự của nó không nhỏ hơn phản hồi thành công đã ghi gần nhất), với cả hai thứ tự về: lỗi về trước, hoặc thành công về trước. Kịch bản E cũng chạy thêm với `monotonic` để chắc nó vẫn bỏ qua phản hồi cũ.
- **F rollback tay**: cách hay gặp là chép props vào `useState`, đổi ngay khi bấm, lỗi thì set lại ảnh chụp lúc bấm. So với `useOptimistic` khi count thật đổi giữa chừng rồi request lỗi.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-25 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- A: lúc chờ `Bỏ thích 11`, sau xác nhận `Bỏ thích 11`.
- B: lúc chờ `Bỏ thích 11`, sau lỗi `Thích 10` và có thông báo lỗi, không có fallback.
- C1: sau lỗi nút biến mất, fallback `Đã có lỗi` hiện ra.
- C2: sau lỗi nút về `Thích 10`, không fallback, không thông báo, có một `console.error`.
- D: setter tuyệt đối đứng ở `Bỏ thích 11` sau khi nền thành 11 (con số cũ); reducer chạy lại trên nền mới ra `Bỏ thích 12`.
- E: ngây thơ thì phản hồi cũ về muộn ghi đè thành `Bỏ thích 11`, lệch server; có số thứ tự thì giữ `Thích 10`, khớp server.
- E monotonic: request 1 về muộn vẫn bị bỏ qua, giữ `Thích 10`.
- G: `guarded` ra `Thích 10` ở cả hai thứ tự, lệch server (thích, 11); `monotonic` ra `Bỏ thích 11` ở cả hai thứ tự, khớp server. Cả hai đều hiện thông báo lỗi của request 2.
- F: rollback tay không nhận nền mới (`Bỏ thích 11`) và sau lỗi về `Thích 10`, mất lượt thích của người khác; `useOptimistic` sau lỗi hiện `Thích 11`, đúng sự thật.
- Dòng cuối là `✓ Repro react-25 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[A thanh-cong] lúc chờ server: "Bỏ thích 11" | server xác nhận: "Bỏ thích 11"
[B loi-co-catch] lúc chờ: "Bỏ thích 11" | sau lỗi: "Thích 10", thông báo: "Không lưu được lượt thích", fallback: null
[C loi-khong-catch, C1 useTransition] lúc chờ: "Bỏ thích 11" | sau lỗi: nút = null, fallback = "Đã có lỗi", thông báo = null, console.error: 1
[C loi-khong-catch, C2 startTransition độc lập] lúc chờ: "Bỏ thích 11" | sau lỗi: nút = "Thích 10", fallback = null, thông báo = null, console.error: 1
[D absolute] lúc chờ: "Bỏ thích 11" | người khác thích (nền 10 -> 11): "Bỏ thích 11" | server xác nhận: "Bỏ thích 12"
[D reducer] lúc chờ: "Bỏ thích 11" | người khác thích (nền 10 -> 11): "Bỏ thích 12" | server xác nhận: "Bỏ thích 12"
[E naive] sau 2 lần bấm: "Thích 10" | request 2 về: "Thích 10" | request 1 về muộn: "Bỏ thích 11" (server: không thích, 10)
[E guarded] sau 2 lần bấm: "Thích 10" | request 2 về: "Thích 10" | request 1 về muộn: "Thích 10" (server: không thích, 10)
[E monotonic] request 1 về muộn: "Thích 10" (server: không thích, 10)
[G guarded, loi-truoc] sau cả hai phản hồi: "Thích 10", thông báo: "Không lưu được lượt thích" (server: thích, 11)
[G guarded, thanh-cong-truoc] sau cả hai phản hồi: "Thích 10", thông báo: "Không lưu được lượt thích" (server: thích, 11)
[G monotonic, loi-truoc] sau cả hai phản hồi: "Bỏ thích 11", thông báo: "Không lưu được lượt thích" (server: thích, 11)
[G monotonic, thanh-cong-truoc] sau cả hai phản hồi: "Bỏ thích 11", thông báo: "Không lưu được lượt thích" (server: thích, 11)
[F rollback-tay] lúc chờ: "Bỏ thích 11" | người khác thích (nền 10 -> 11): "Bỏ thích 11" | sau lỗi: "Thích 10" (sự thật: Thích 11), thông báo: "Không lưu được lượt thích"
[F useOptimistic] lúc chờ: "Bỏ thích 11" | người khác thích (nền 10 -> 11): "Bỏ thích 12" | sau lỗi: "Thích 11" (sự thật: Thích 11), thông báo: "Không lưu được lượt thích"
✓ Repro react-25 đạt kỳ vọng: useOptimistic hiện ngay khi bấm và tự quay về state thật khi Action lỗi; không catch thì Error Boundary thay cả nút (useTransition) hoặc chỉ báo ra console, người dùng không thấy gì (startTransition độc lập); reducer tương đối theo kịp nền mới còn giá trị tuyệt đối thì không; phản hồi về sai thứ tự ghi đè state nếu không chặn bằng số thứ tự; chỉ ghi lần bấm mới nhất thì lệch server khi lần bấm mới nhất lỗi, ghi phản hồi thành công mới hơn phản hồi đã ghi thì khớp; rollback tay về ảnh chụp lúc bấm làm mất thay đổi của người khác
```

Khi sửa tạm biến thể `guarded` cho bỏ phép so số thứ tự, repro in `✗ E guarded: bỏ qua phản hồi cũ thì phải khớp server "Thích 10", thấy "Bỏ thích 11"` và thoát 1.

Khi sửa tạm biến thể `monotonic` thành chỉ ghi phản hồi của lần bấm mới nhất, repro in `✗ G monotonic loi-truoc: phải khớp server "Bỏ thích 11", thấy "Thích 10"` (và dòng tương tự cho `thanh-cong-truoc`) rồi thoát 1.
