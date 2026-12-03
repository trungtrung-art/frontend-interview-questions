# Repro react-09: race condition khi fetch trong useEffect

## Mục đích

Cho thấy fetch trong `useEffect` theo `productId` mà không có cleanup sẽ hiện dữ liệu của sản phẩm trước, khi response về không theo thứ tự gửi. Đồng thời cho thấy cờ `ignore` chỉ sửa phần hiển thị, còn `AbortController` sửa hiển thị **và** hủy luôn request cũ.

Repro render component thật bằng React 19 (`react-dom/client`) trên DOM của `jsdom`, dùng `act` của React. Mạng là giả: mỗi request được ghi lại và repro tự quyết khi nào response "về", nên kết quả tất định, không phụ thuộc tốc độ máy. Request giả tôn trọng `signal`: bị abort thì reject với `signal.reason` (một `AbortError`), giống `fetch`.

Kịch bản giống nhau cho mọi biến thể: render `productId = 1`, đổi sang `productId = 2` trước khi sản phẩm 1 về, rồi cho response của sản phẩm 2 về **trước**, response của sản phẩm 1 về **sau**.

- `ngay-tho`: effect không có cleanup.
- `so-trong-closure`: bẫy, so `p.id === productId` với `productId` trong closure của effect.
- `co-ignore`: cờ `ignore` đặt `true` trong cleanup, như ví dụ trên react.dev.
- `abort`: `AbortController` cho mỗi lần chạy effect, cleanup gọi `abort()`, `catch` bỏ qua `AbortError`.
- `abort` + `StrictMode`: như trên, bọc trong `<StrictMode>` (bản development của React).

Hai kịch bản phụ:

- `abort + buoc-phu` và `abort + buoc-phu + kiem-aborted`: fetch của sản phẩm 1 về **trước** khi người dùng chuyển trang, nhưng sau fetch còn một bước bất đồng bộ không nhận `signal` (giả lập bước biến đổi dữ liệu). Người dùng chuyển sang sản phẩm 2, cleanup gọi `abort()`, sản phẩm 2 xong, rồi bước phụ của sản phẩm 1 xong sau cùng. Biến thể thứ nhất gọi `setProduct` ngay; biến thể thứ hai kiểm `controller.signal.aborted` trước.
- `use + Suspense`: component đọc dữ liệu bằng `use(promise)` của React 19 trong `<Suspense>`, promise được cache theo `productId` bằng một `Map` ở mức module như react.dev hướng dẫn. Đổi sang sản phẩm 2, promise 2 resolve trước, promise 1 resolve sau. Request giả ở đây không nhận `signal`.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Khi sửa tạm biến thể `kiem-aborted` thành không kiểm `signal.aborted`, repro in `✗ abort + buoc-phu + kiem-aborted phải hiện "Sản phẩm 2", thấy "Sản phẩm 1"` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-09 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `ngay-tho` hiện "Sản phẩm 1" dù đang xem sản phẩm 2: response về sau cùng ghi đè.
- `so-trong-closure` cũng hiện "Sản phẩm 1": `productId` trong closure là của lần render đã gửi request, nên phép so luôn khớp.
- `co-ignore` hiện "Sản phẩm 2", nhưng request của sản phẩm 1 **không** bị hủy (vẫn chạy tới khi có response, chỉ bị bỏ qua).
- `abort` hiện "Sản phẩm 2", request của sản phẩm 1 bị abort, đúng 1 `AbortError` bị nuốt, không có trạng thái lỗi trên UI.
- `abort` + `StrictMode`: khi mount gửi 2 request (React chạy thêm một vòng setup + cleanup ở development), request đầu bị abort ngay; tổng cộng 2 `AbortError` bị nuốt; vẫn hiện "Sản phẩm 2".
- `abort + buoc-phu` hiện "Sản phẩm 1": fetch 1 đã xong nên `abort()` không reject được gì (0 `AbortError`), bước phụ không nhận signal chạy xong và ghi đè state.
- `abort + buoc-phu + kiem-aborted` hiện "Sản phẩm 2": dòng kiểm `signal.aborted` chặn lần ghi đó.
- `use + Suspense` hiện "Sản phẩm 2", nhưng request của sản phẩm 1 không bị abort, nó chạy tới khi có response.
- Dòng cuối là `✓ Repro react-09 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[ngay-tho] hiển thị "Sản phẩm 1"; request khi mount: 1, tổng request: 2; request của sản phẩm 1 bị abort: false; AbortError đã nuốt: 0
[so-trong-closure] hiển thị "Sản phẩm 1"; request khi mount: 1, tổng request: 2; request của sản phẩm 1 bị abort: false; AbortError đã nuốt: 0
[co-ignore] hiển thị "Sản phẩm 2"; request khi mount: 1, tổng request: 2; request của sản phẩm 1 bị abort: false; AbortError đã nuốt: 0
[abort] hiển thị "Sản phẩm 2"; request khi mount: 1, tổng request: 2; request của sản phẩm 1 bị abort: true; AbortError đã nuốt: 1
[abort + StrictMode] hiển thị "Sản phẩm 2"; request khi mount: 2, tổng request: 3; request của sản phẩm 1 bị abort: true; AbortError đã nuốt: 2
[abort + buoc-phu] hiển thị "Sản phẩm 1"; request của sản phẩm 1 bị abort: false; AbortError đã nuốt: 0
[abort + buoc-phu + kiem-aborted] hiển thị "Sản phẩm 2"; request của sản phẩm 1 bị abort: false; AbortError đã nuốt: 0
[use + Suspense] hiển thị "Sản phẩm 2"; tổng request: 2; request của sản phẩm 1 bị abort: false, chạy tới khi có response: true
✓ Repro react-09 đạt kỳ vọng: không cleanup thì response về sau ghi đè; cờ ignore sửa hiển thị nhưng không hủy request; AbortController sửa cả hai; bước phụ không nhận signal cần kiểm signal.aborted; use() hiện đúng nhưng không hủy request
```

Khi sửa tạm cleanup của biến thể `abort` thành không làm gì, repro in các dòng `✗ abort phải hiện "Sản phẩm 2", thấy "Sản phẩm 1"`… và thoát 1. Khi sửa tạm biến thể `kiem-aborted` thành không kiểm `signal.aborted`, repro in `✗ abort + buoc-phu + kiem-aborted phải hiện "Sản phẩm 2", thấy "Sản phẩm 1"` và thoát 1.
