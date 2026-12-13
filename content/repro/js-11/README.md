# Repro js-11: panel đã đóng nhưng DOM của nó vẫn nằm trong heap

## Mục đích

Làm lại bằng code đúng quy trình người ta làm trong Memory panel của Chrome DevTools: chụp heap snapshot, mở rồi đóng panel nhiều lần, chụp lại, so số object, rồi đọc đường giữ (retainers) để biết ai đang giữ panel đã đóng.

Repro dùng `jsdom` làm DOM và heap snapshot thật của V8 (`v8.writeHeapSnapshot`). Mỗi panel là một `<details>` chứa 50 thẻ `<li>`; phần còn lại của trang không dùng hai thẻ này, nên đếm object `HTMLDetailsElementImpl` và `HTMLLIElementImpl` trong snapshot là đếm số panel và số dòng còn sống. V8 chạy GC đầy đủ trước khi chụp, nên object không còn đường tới gốc không có trong snapshot. Mỗi kịch bản mở/đóng một lần để khởi động rồi mới chụp snapshot nền.

Các kịch bản:

- **Rò rỉ:** mở panel thì đăng ký `resize` trên `window` với một closure `onResize` đọc biến `el` (chính panel); đóng panel chỉ gọi `panel.remove()`. Repro tìm đường giữ ngắn nhất từ gốc snapshot tới một panel đã đóng và kiểm nó đi qua closure `onResize` và biến `el` trong context của closure.
- **Có `removeEventListener` nhưng truyền hàm `.bind()` mới:** `mount()` đăng ký `this.onResize.bind(this)`, `unmount()` gỡ bằng một `this.onResize.bind(this)` khác. Hai hàm khác nhau, nên không listener nào bị gỡ.
- **Đã sửa bằng `AbortController`:** listener đăng ký kèm `{ signal }`, đóng panel thì gọi `controller.abort()`.
- **Giữ một `<li>`:** listener đã gỡ đúng, nhưng một biến còn giữ một dòng của panel đã đóng. Kiểm rằng cả cây panel còn sống, và bỏ tham chiếu đó thì cả cây được thu hồi.
- **Rò rỉ thật hay cache có chủ đích:** một `Map` theo id panel không bao giờ xóa, so với một cache LRU giữ tối đa 3 panel đã tách khỏi trang để mở lại nhanh. Cả hai đều giữ DOM đã tách; chụp snapshot ở hai mốc (sau 10 và sau 20 lần mở/đóng) để xem cái nào tăng theo số lần thao tác.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-11
node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và `jsdom` đã có trong `devDependencies` của repo (`npm install`). Không cần mạng. Repro ghi tạm file `.heapsnapshot` vào thư mục tạm của hệ điều hành rồi xóa ngay; chạy khoảng 20–30 giây vì mỗi snapshot phải ghi và parse lại.

## Kết quả kỳ vọng

- Rò rỉ: sau 20 lần mở/đóng còn thêm đúng 20 panel và 1000 dòng; đường giữ đi qua closure `onResize` và biến `el` của nó.
- `removeEventListener` với hàm `.bind()` mới: vẫn thêm đúng 20 panel.
- `AbortController`: thêm 0 panel, 0 dòng.
- Giữ một `<li>`: còn thêm 1 panel và đủ 50 dòng; bỏ tham chiếu thì còn 0.
- `Map` không xóa: tăng thêm 10 panel giữa hai mốc. Cache LRU: dừng ở +2 so với nền ở cả hai mốc (nền chụp khi cache đã có 1 panel, giới hạn là 3).
- Dòng cuối là `✓ Repro js-11 đạt kỳ vọng…`, mã thoát 0.

Số object trong snapshot là tất định với cùng phiên bản Node và `jsdom`. Đường giữ cụ thể (tên object nội bộ như `EventTargetImpl`, `callTheUserObjectsOperation`) là của `jsdom`; trong Chrome tên các nút trung gian khác, nhưng chuỗi "listener trên `window` → closure → biến của closure → node DOM" là cùng một hình.

## Output mẫu

Node 22.15.1, `jsdom` 31, Windows 11:

```text
[rò rỉ: listener resize không gỡ] sau 20 lần: +20 panel, +1000 dòng
[rò rỉ: đường giữ ngắn nhất tới panel đã đóng] property:window → Window (object)  |  property:#impl → EventTargetImpl (object)  |  property:_eventListeners → Object (object)  |  property:resize → Array (object)  |  property:callback → callTheUserObjectsOperation (closure)  |  property:<symbol wrapper> → onResize (closure)  |  context:el → HTMLDetailsElement (object)  |  property:#impl → HTMLDetailsElementImpl (object)
[có removeEventListener nhưng truyền hàm .bind() mới] sau 20 lần: +20 panel, +1000 dòng
[đã sửa: listener gỡ bằng AbortController] sau 20 lần: +0 panel, +0 dòng
[giữ một <li> sau khi đóng] còn giữ: +1 panel, +50 dòng (li.parentNode.parentNode là <details>); bỏ tham chiếu: +0 panel, +0 dòng
[Map theo id panel, không bao giờ xóa] sau 10 lần: +10 panel, +500 dòng; sau 20 lần: +20 panel, +1000 dòng
[cache LRU giữ tối đa 3 panel để mở lại nhanh] sau 10 lần: +2 panel, +100 dòng; sau 20 lần: +2 panel, +100 dòng
✓ Repro js-11 đạt kỳ vọng: listener không gỡ (kể cả gỡ bằng hàm .bind() mới) giữ mọi panel đã đóng qua closure onResize; AbortController gỡ listener thì không còn panel nào; giữ một dòng là giữ cả cây; rò rỉ tăng theo số lần thao tác còn cache LRU dừng ở giới hạn
```
