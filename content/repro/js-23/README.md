# Repro js-23: tab cũ gọi `import()` tới chunk đã bị xóa sau deploy

## Mục đích

Cho thấy bằng bản build Vite thật vì sao chỉ tab mở trước lần deploy bị lỗi tải module động, và vì sao xử lý bằng "lỗi là reload" có thể thành vòng reload vô hạn.

`run.mjs` làm ba việc:

1. Build cùng một app nhỏ bằng Vite (gói `vite` đã có trong repo) hai lần vào thư mục tạm. App có file entry `main.js` và một module `bao-cao.js` được tải bằng `import()`. Bản v2 chỉ sửa `bao-cao.js`.
2. Chạy một server tĩnh trên `127.0.0.1` đóng vai hosting, đổi giữa các kiểu deploy: xóa asset cũ, giữ asset cũ, và trường hợp `index.html` cũ vẫn được trả từ cache.
3. Giả lập trình duyệt trong Node: tải `index.html`, `import()` **file entry thật do Vite sinh ra** qua hook nạp module (`hooks.mjs`), rồi gọi hàm mở trang báo cáo, tức `import()` chunk lazy. Hook tải module bằng `fetch` và reject bằng `TypeError` khi gặp lỗi HTTP, giống cách trình duyệt reject `import()`. Mỗi lần "tải lại trang" dùng một module map mới.

Bộ xử lý `vite:preloadError` có chặn vòng nằm ở `chan-vong-reload.mjs`: ghi mốc thời gian vào một storage giữ được qua lần tải lại (trong trình duyệt là `sessionStorage`), chỉ reload khi chưa reload vì lỗi chunk trong 60 giây gần nhất, còn không thì để lỗi gốc đi tiếp tới app.

Giới hạn: đây không phải trình duyệt thật. Hook của Node đóng vai bộ nạp module của trình duyệt, và HTTP cache của trình duyệt được mô phỏng bằng việc server trả hộ file entry cũ.

## Lệnh chạy

```bash
cd content/repro/js-23
node run.mjs
```

Hoặc `npm run repro` từ gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên và đã `npm install` (dùng gói `vite` của repo). Không cần mạng.

## Kết quả kỳ vọng

- Tên chunk `bao-cao-*.js` và tên file entry `index-*.js` đổi giữa v1 và v2; entry v1 chứa sẵn tên chunk v1; bản build v2 không có chunk v1; entry do Vite sinh có mã phát `vite:preloadError`.
- **A. Hosting xóa asset cũ, có chặn vòng:** tab cũ nhận `vite:preloadError` với `payload` là `TypeError`, đúng một request 404, reload một lần rồi chạy được bản v2.
- **B. Hosting giữ asset cũ:** tab cũ tải được chunk v1, không lỗi, không reload.
- **C. `index.html` cũ bị cache, handler "lỗi là reload":** reload tới giới hạn 10 lần mà vẫn đòi reload tiếp, tức vòng vô hạn.
- **D. Như C nhưng có chặn vòng:** reload đúng một lần; lần lỗi thứ hai đi tới app, đúng là object lỗi gốc trong `payload`.
- Dòng cuối là `✓ Repro js-23 đạt kỳ vọng…`, mã thoát 0. Sai một điều kiện thì in `✗ …` và thoát 1.

## Output mẫu

Node 22.15.1, Vite 8.3.8, Windows 11 (hash trong tên file có thể khác nếu phiên bản Vite khác):

```text
[build] v1: index-CEFjolOP.js, bao-cao-Bo8MA57O.js
[build] v2: index-Bn03AKUt.js, bao-cao-fVnyDeJl.js
[A xóa asset cũ, có chặn vòng] reload 1 lần, kết quả "v2", 404: 1, lỗi trong payload: TypeError
[B giữ asset cũ] reload 0 lần, kết quả "v1", số sự kiện lỗi: 0
[C HTML bị cache, reload ngây thơ] reload 10 lần, vẫn còn đòi reload: true
[D HTML bị cache, có chặn vòng] reload 1 lần, lỗi cuối tới tay app: TypeError, cùng object với payload: true
✓ Repro js-23 đạt kỳ vọng: chunk cũ bị xóa làm import() của tab cũ lỗi, reload có chặn vòng dừng sau một lần, reload ngây thơ lặp mãi khi HTML bị cache
```
