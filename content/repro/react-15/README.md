# Repro react-15: bấm trang kế tiếp thì cả bảng bị thay bằng fallback của Suspense

## Mục đích

Cho thấy khi một `<Suspense>` boundary đã hiện bảng dữ liệu, một lần chuyển trang làm component bên trong suspend sẽ thay **cả bảng** bằng fallback nếu cập nhật đó là cập nhật khẩn, và cho thấy cách nào giữ được bảng cũ.

Repro render component thật bằng React 19 (`react-dom/client`) trên DOM của `jsdom`, dùng `act` của React. Bảng đọc dữ liệu bằng `use(api.getPage(page))`; promise của mỗi trang được cache theo số trang bằng một `Map` (cùng trang thì cùng một promise, như react.dev hướng dẫn cho `use`). Repro tự quyết khi nào promise của trang về, nên kết quả tất định, không cần mạng, không phụ thuộc tốc độ máy. Bảng có một `useLayoutEffect` (giả lập đo bảng, giữ vị trí cuộn) để xem nó có bị dọn khi bảng bị ẩn không.

Kịch bản chung: hiện trang 1, bấm sang trang 2, chụp DOM **trong lúc trang 2 chưa về**, rồi cho trang 2 về, rồi quay lại trang 1 bằng cập nhật khẩn (trang 1 đã có trong cache). Sáu cách chuyển trang:

- `cap-nhat-khan`: `setPage(2)` trực tiếp trong handler.
- `transition`: `startTransition(() => setPage(2))` lấy từ `useTransition`, `isPending` làm chỉ báo.
- `transition + key`: như trên nhưng `<Suspense key={page}>`, tức boundary mới cho mỗi trang.
- `transition + await`: `startTransition(async () => { await luuBoLoc(); setPage(2); })`.
- `transition + await + boc-lai`: như trên nhưng `setPage(2)` sau `await` được bọc lại trong `startTransition`.
- `useDeferredValue`: `setPage(2)` khẩn, nhưng bảng đọc `useDeferredValue(page)`, chỉ báo là `page !== deferredPage`.

Kịch bản phụ `transition, bấm liên tiếp`: chuyển sang trang 2 rồi trang 3 bằng `startTransition` khi cả hai chưa về, cho trang 3 về trước, trang 2 về sau.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-15 && node run.mjs
```

Hoặc từ gốc repo: `npm run repro`.

## Kết quả kỳ vọng

- `cap-nhat-khan`, `transition + key`, `transition + await`: trong lúc tải trang 2, bảng bị ẩn, fallback "Đang tải…" hiện ra, không có chỉ báo đang tải, và layout Effect của trang 1 bị dọn.
- `transition`, `transition + await + boc-lai`, `useDeferredValue`: trong lúc tải trang 2, bảng trang 1 (Đơn 1, Đơn 2, Đơn 3) vẫn hiện, không có fallback, chỉ báo "đang tải trang mới" bật, layout Effect của trang 1 không bị dọn.
- Nhãn "Trang N" (đọc `page`): với `transition` vẫn là "Trang 1" trong lúc tải, vì cả lần cập nhật được giữ lại; với `useDeferredValue` đổi ngay thành "Trang 2"; với ba biến thể hiện fallback cũng là "Trang 2".
- `transition, bấm liên tiếp`: khi chưa trang nào về, bảng trang 1 vẫn hiện, không fallback; trang 3 về thì hiện Đơn 7, Đơn 8, Đơn 9; trang 2 về sau không ghi đè; cả ba trang đều đã được yêu cầu (request trang 2 không bị hủy).
- Mọi biến thể: khi trang 2 về thì hiện Đơn 4, Đơn 5, Đơn 6; quay lại trang 1 bằng cập nhật khẩn thì **không** có fallback, vì promise trang 1 đã resolve và còn trong cache.
- Dòng cuối là `✓ Repro react-15 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[cap-nhat-khan] trong lúc tải trang 2: fallback=true, bảng còn hiện=false (—), nhãn "Trang 2", chỉ báo="", layout Effect của trang 1 bị dọn=true | sau khi về: Đơn 4, Đơn 5, Đơn 6 | quay lại trang 1 (khẩn, đã cache): fallback=false
[transition] trong lúc tải trang 2: fallback=false, bảng còn hiện=true (Đơn 1, Đơn 2, Đơn 3), nhãn "Trang 1", chỉ báo="đang tải trang mới", layout Effect của trang 1 bị dọn=false | sau khi về: Đơn 4, Đơn 5, Đơn 6 | quay lại trang 1 (khẩn, đã cache): fallback=false
[transition + key] trong lúc tải trang 2: fallback=true, bảng còn hiện=false (—), nhãn "Trang 2", chỉ báo="", layout Effect của trang 1 bị dọn=true | sau khi về: Đơn 4, Đơn 5, Đơn 6 | quay lại trang 1 (khẩn, đã cache): fallback=false
[transition + await] trong lúc tải trang 2: fallback=true, bảng còn hiện=false (—), nhãn "Trang 2", chỉ báo="", layout Effect của trang 1 bị dọn=true | sau khi về: Đơn 4, Đơn 5, Đơn 6 | quay lại trang 1 (khẩn, đã cache): fallback=false
[transition + await + boc-lai] trong lúc tải trang 2: fallback=false, bảng còn hiện=true (Đơn 1, Đơn 2, Đơn 3), nhãn "Trang 1", chỉ báo="đang tải trang mới", layout Effect của trang 1 bị dọn=false | sau khi về: Đơn 4, Đơn 5, Đơn 6 | quay lại trang 1 (khẩn, đã cache): fallback=false
[useDeferredValue] trong lúc tải trang 2: fallback=false, bảng còn hiện=true (Đơn 1, Đơn 2, Đơn 3), nhãn "Trang 2", chỉ báo="đang tải trang mới", layout Effect của trang 1 bị dọn=false | sau khi về: Đơn 4, Đơn 5, Đơn 6 | quay lại trang 1 (khẩn, đã cache): fallback=false
[transition, bấm liên tiếp 2 rồi 3] khi cả hai chưa về: Đơn 1, Đơn 2, Đơn 3, nhãn "Trang 1", fallback=false | trang 3 về: Đơn 7, Đơn 8, Đơn 9 | trang 2 về sau: Đơn 7, Đơn 8, Đơn 9 | trang đã yêu cầu: 1, 2, 3
✓ Repro react-15 đạt kỳ vọng: cập nhật khẩn, key đổi theo trang và setState sau await đều thay bảng bằng fallback; startTransition (bọc lại sau await) và useDeferredValue giữ bảng cũ kèm chỉ báo đang tải; quay lại trang đã cache thì không có fallback; bấm liên tiếp thì trang về sau cùng không ghi đè
```

Khi sửa tạm biến thể `transition` thành `setPage(next)` không bọc `startTransition`, repro in `✗ transition phải giữ bảng trang 1 trong lúc tải, thấy fallback=true` cùng hai dòng `✗` về chỉ báo và layout Effect, rồi thoát 1.
