# Repro js-15: Map giữ phần tử DOM đã gỡ, WeakMap thì không, nhưng WeakMap không gỡ được mọi đường giữ

## Mục đích

Cho thấy một thư viện tooltip lưu metadata theo phần tử DOM trong `Map` sẽ giữ lại mọi phần tử đã bị gỡ khỏi trang, còn `WeakMap` thì để GC thu gom chúng. Repro cũng cho thấy đổi sang `WeakMap` là chưa đủ khi còn một đường giữ khác: listener `scroll` gắn lên `window` có closure trỏ tới phần tử.

DOM giả lập bằng `jsdom` (đã có trong `package.json`). Mỗi kịch bản "chuyển trang" 5 lần, mỗi trang có 200 nút có tooltip, trang mới thay trang cũ bằng `document.body.replaceChildren()`. Metadata là một instance của class `TooltipMeta` riêng cho từng kịch bản, có trường `el` trỏ ngược lại phần tử (value tham chiếu key) và một mảng 2 500 phần tử để thấy chênh lệch trên `heapUsed`.

Số đối tượng còn sống được đếm bằng `v8.queryObjects(TooltipMeta)`. Theo tài liệu Node, API này tìm đối tượng trong heap sau một lần full GC, nên không cần cờ `--expose-gc`.

Năm kịch bản:

- **`Map`, không bao giờ xóa entry.**
- **`WeakMap`.**
- **`WeakMap` + listener `scroll` trên `window` không gỡ:** closure của listener giữ phần tử.
- **`WeakMap` + listener gắn `AbortSignal` của trang:** gọi `abort()` khi gỡ trang.
- **`Map` + dọn tường minh:** gọi `huy(el)` (xóa entry) cho mọi nút khi gỡ trang.

Cuối cùng repro kiểm hai giới hạn của `WeakMap`: không có `size`, `keys()`, `clear()` hay iterator; và `set` với key là chuỗi ném `TypeError`.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-15
node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên (có `v8.queryObjects()`, thêm ở v22.0.0). Trên Node 22, API này còn experimental nên Node in một dòng `ExperimentalWarning`; đó không phải lỗi. Không cần mạng, chạy khoảng 2 giây.

## Kết quả kỳ vọng

- `Map`: còn 200 nút trong DOM nhưng 1 000 metadata còn sống sau full GC, `map.size` là 1 000. Phần tử của 4 trang đã gỡ bị `Map` giữ lại.
- `WeakMap`: chỉ còn 200 metadata, đúng bằng số nút đang hiển thị, dù mỗi value trỏ ngược lại key.
- `WeakMap` + listener không gỡ: vẫn 1 000 metadata, vì closure của listener trên `window` giữ phần tử, và phần tử còn sống thì entry của nó trong `WeakMap` còn sống.
- `WeakMap` + abort listener khi gỡ trang: còn 200.
- `Map` + dọn tường minh: còn 200, `map.size` là 200.
- Giới hạn `WeakMap`: không có `size`, `keys()`, `clear()`, iterator; key chuỗi ném `TypeError`.
- Dòng cuối là `✓ Repro js-15 đạt kỳ vọng…`, mã thoát 0.

Số `heapUsed` được in để tham khảo, không được kiểm vì phụ thuộc máy và phiên bản `jsdom`.

## Output mẫu

Node 22.15.1, Windows 11:

```text
[Map, 5 lần chuyển trang × 200 nút] nút còn trong DOM: 200; metadata còn sống sau full GC: 1000; map.size: 1000; heapUsed ≈ 48.4 MB
(node:38648) ExperimentalWarning: v8.queryObjects() is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
[WeakMap] nút còn trong DOM: 200; metadata còn sống sau full GC: 200; WeakMap không có size; heapUsed ≈ 32.5 MB
[WeakMap + listener scroll trên window không gỡ] nút còn trong DOM: 200; metadata còn sống sau full GC: 1000; WeakMap không có size; heapUsed ≈ 49.1 MB
[WeakMap + listener gắn AbortSignal, abort khi gỡ trang] nút còn trong DOM: 200; metadata còn sống sau full GC: 200; WeakMap không có size; heapUsed ≈ 32.8 MB
[Map + destroy() tường minh khi gỡ trang] nút còn trong DOM: 200; metadata còn sống sau full GC: 200; map.size: 200; heapUsed ≈ 32.8 MB
[giới hạn WeakMap] không có size, keys(), clear(), iterator: true; set với key là chuỗi ném: TypeError
✓ Repro js-15 đạt kỳ vọng: Map giữ 1000 metadata của phần tử đã gỡ, WeakMap chỉ còn 200; listener chưa gỡ vẫn làm rò dù đã dùng WeakMap; abort listener hoặc dọn tường minh thì hết rò
```
