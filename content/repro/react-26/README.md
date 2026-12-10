# Repro react-26: thông báo kết quả tìm kiếm và chuyển route cho trình đọc màn hình

## Mục đích

Kiểm, bằng component thật (React 19, `react-dom/client` trên DOM của `jsdom`, dùng `act`), những sự thật về DOM mà trình đọc màn hình dựa vào. `jsdom` **không** có trình đọc màn hình hay cây accessibility, nên repro này không chứng minh câu nào sẽ được đọc lên. Nó chỉ chứng minh vùng live có sẵn trong DOM trước khi nội dung đổi hay không, và focus nằm ở đâu sau khi đổi route. Việc nghe thật vẫn phải làm bằng NVDA, VoiceOver.

**Phần A, trang tìm kiếm.** Kết quả về bất đồng bộ (promise do repro tự resolve, nên tất định). Một `MutationObserver` ghi lại mọi thay đổi trong lượt cập nhật lúc kết quả về, rồi phân loại: thay đổi nằm trong một vùng live đã có từ trước, hay vùng live được thiết lập ngay trong lượt đó (chèn node mới, hoặc thêm `role`/`aria-live` vào node đang có). Ba biến thể:

- `thay-the`: `loading ? <p>Đang tìm…</p> : <p role="status">N kết quả</p>`. React tái dùng cùng node `<p>` (cùng loại, cùng vị trí) và chỉ thêm `role="status"` cùng lúc với chữ mới.
- `ca-danh-sach`: `aria-live="polite"` đặt trên cả `<ul>` kết quả.
- `luon-co`: `<p role="status">` luôn render từ lần đầu (rỗng), chỉ đổi chữ: `Đang tìm…` rồi `N kết quả cho “q”`. Danh sách nằm ngoài vùng này.

**Phần B, chuyển route phía client.** Router tối giản bằng state. Người dùng bàn phím focus vào link rồi kích hoạt nó, một lần với link trên `<nav>` (vẫn còn sau khi đổi trang), một lần với link nằm trong nội dung trang (bị gỡ khỏi DOM sau khi đổi trang). Hai biến thể:

- `mac-dinh`: không quản lý focus, không đặt title.
- `quan-ly`: mỗi trang render `<title>` (React 19 tự đưa vào `<head>`), `<h1 tabIndex={-1}>` được `focus()` trong effect khi `route` đổi, bỏ qua lần mount đầu để không cướp focus lúc tải trang.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-26 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `thay-the`: lúc đang tải không có vùng live nào; khi kết quả về, vùng `role="status"` được thiết lập trong cùng lượt với nội dung, không có thay đổi nào nằm trong vùng live có sẵn.
- `ca-danh-sach`: vùng live có sẵn và đổi bên trong, nhưng nó chứa toàn bộ danh sách (20 `<li>`, 451 ký tự ở lần tìm đầu).
- `luon-co`: cùng một node `role="status"` có sẵn từ trước, thay đổi nằm bên trong nó, không có vùng live mới, chữ trong vùng chỉ là `20 kết quả cho “react”` (22 ký tự), không chứa `<li>`.
- `mac-dinh`: bấm link nav thì focus kẹt lại ở link đó, `document.title` không đổi; bấm link trong nội dung thì link bị gỡ và `document.activeElement` là `<body>`.
- `quan-ly`: lúc tải trang focus vẫn ở `<body>`; sau mỗi lần đổi route focus nằm ở `<h1>` của trang mới và `document.title` là `<tên trang> – Shop`; unmount xong `<title>` bị gỡ khỏi `<head>`.
- Dòng cuối là `✓ Repro react-26 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[A thay-the] tìm “react”: vùng live có sẵn trước khi kết quả về = 0, cùng một node sau khi về = false, thay đổi bên trong vùng có sẵn = 0, vùng live mới thiết lập cùng lượt với nội dung = 1 (React tái dùng node <p>, chỉ thêm role=status), chữ trong vùng = 22 ký tự, số <li> trong vùng = 0
[A thay-the] tìm “hook”: vùng live có sẵn trước khi kết quả về = 0, cùng một node sau khi về = false, thay đổi bên trong vùng có sẵn = 0, vùng live mới thiết lập cùng lượt với nội dung = 1 (React tái dùng node <p>, chỉ thêm role=status), chữ trong vùng = 20 ký tự, số <li> trong vùng = 0
[A ca-danh-sach] tìm “react”: vùng live có sẵn trước khi kết quả về = 1, cùng một node sau khi về = true, thay đổi bên trong vùng có sẵn = 20, vùng live mới thiết lập cùng lượt với nội dung = 0, chữ trong vùng = 451 ký tự, số <li> trong vùng = 20
[A ca-danh-sach] tìm “hook”: vùng live có sẵn trước khi kết quả về = 1, cùng một node sau khi về = true, thay đổi bên trong vùng có sẵn = 17, vùng live mới thiết lập cùng lượt với nội dung = 0, chữ trong vùng = 66 ký tự, số <li> trong vùng = 3
[A luon-co] tìm “react”: vùng live có sẵn trước khi kết quả về = 1, cùng một node sau khi về = true, thay đổi bên trong vùng có sẵn = 1, vùng live mới thiết lập cùng lượt với nội dung = 0, chữ trong vùng = 22 ký tự, số <li> trong vùng = 0
[A luon-co] tìm “hook”: vùng live có sẵn trước khi kết quả về = 1, cùng một node sau khi về = true, thay đổi bên trong vùng có sẵn = 1, vùng live mới thiết lập cùng lượt với nội dung = 0, chữ trong vùng = 20 ký tự, số <li> trong vùng = 0
[B mac-dinh] tải trang: focus = body, title = “” | bấm link nav: focus = a#nav-search “Tìm kiếm”, title = “” | bấm link trong nội dung: focus = body, title = “”, link còn trong DOM = false
[B quan-ly] tải trang: focus = body, title = “Trang chủ – Shop” | bấm link nav: focus = h1 “Tìm kiếm”, title = “Tìm kiếm – Shop” | bấm link trong nội dung: focus = h1 “Bài viết số 1”, title = “Bài viết số 1 – Shop”, link còn trong DOM = false
✓ Repro react-26 đạt kỳ vọng: spinner thay chỗ role=status làm vùng live được thiết lập cùng lượt với nội dung; aria-live trên cả danh sách đẩy toàn bộ kết quả vào vùng thông báo; role=status luôn có chỉ đổi chữ; không quản lý focus thì focus kẹt ở link hoặc rơi về body, có quản lý thì focus vào h1 và title đổi theo trang
```

Khi sửa tạm biến thể `luon-co` thành `loading ? <p>Đang tìm…</p> : <p role="status">…</p>`, repro in `✗ luon-co (react): role=status phải là cùng một node có sẵn từ trước` (cùng các dòng `✗` khác của `luon-co`) và thoát 1.
