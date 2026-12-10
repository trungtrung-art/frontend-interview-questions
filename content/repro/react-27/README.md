# Repro react-27: modal tự làm bằng div làm mất focus

## Mục đích

Cho thấy bằng code chạy thật những gì xảy ra với focus của bàn phím khi mở và đóng modal, ở hai tầng:

**`run.mjs` (React 19 trên DOM của `jsdom`, bọc `StrictMode`, dùng `act`, được `npm run repro` chạy):**

- `naive`: `{open && <DivModal/>}`, chỉ focus nút đầu khi mở. Đóng xong focus rơi về `<body>` thay vì nút đã mở modal.
- `fixed`: hook `useModalFocus` lưu `document.activeElement` khi mở, bẫy Tab ở phần tử cuối và Shift+Tab ở phần tử đầu, Esc để đóng, cleanup trả focus về nút đã mở. Nếu nút mở đã bị gỡ khỏi DOM thì đưa focus về một tiêu đề dự phòng (`tabIndex={-1}`).
- `thu-tu`: khi component bị gỡ, cleanup của `useLayoutEffect` chạy lúc node còn trong DOM, cleanup của `useEffect` chạy khi node đã rời DOM.
- `closedby`: render `<dialog closedby="any">` bằng `react-dom/server`. Viết chữ thường thì thuộc tính ra đúng và không có cảnh báo; viết `closedBy` thì React cảnh báo không nhận ra prop.

`jsdom` không có `HTMLDialogElement.showModal()`, không có thuộc tính `inert`, và không tự di chuyển focus khi nhấn Tab. Vì vậy `run.mjs` chỉ kiểm logic của hook (sự kiện `keydown` giả lập), còn hành vi của trình duyệt được kiểm ở tầng dưới.

**`index.html` + `do-tu-dong.mjs` (trình duyệt thật, mở qua `file://`, JavaScript thuần):**

- A. Modal div có `role="dialog"`, `aria-modal="true"`, focus nút đầu, nhưng không bẫy Tab, không inert, không trả focus.
- B. Phần tử `<dialog>` luôn nằm trong DOM, mở bằng `showModal()`, đóng bằng `close()` hoặc Esc.
- C. `<dialog>` đang mở bị gỡ khỏi DOM rồi mới gọi `close()` (giống unmount rồi mới đóng trong cleanup của `useEffect`).
- D. Gọi `close()` khi còn trong DOM rồi mới gỡ (giống cleanup của `useLayoutEffect`).
- E. `<dialog>` luôn nằm trong DOM, có hiệu ứng mờ dần khi đóng bằng CSS transition (`display` và `overlay` với `allow-discrete`, `@starting-style`), theo mục "Transitioning dialog elements" của MDN.
- F, G. Bấm vào lớp phủ (`::backdrop`): G là dialog mặc định, F có `closedby="any"`.
- H. Đọc cây trợ năng của Chromium qua CDP (`Accessibility.getFullAXTree`) để xem nút phía sau có còn với công nghệ hỗ trợ khi modal div (A) hay dialog gốc (B) đang mở.

`run.mjs` tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. `do-tu-dong.mjs` cũng vậy.

## Lệnh chạy

```bash
cd content/repro/react-27 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` (`npm install`). Không cần mạng.

Trang trình duyệt, chạy tay: mở `content/repro/react-27/index.html` bằng Chrome, chỉ dùng bàn phím (Tab, Enter, Esc) và đọc dòng `focus: …` ở đầu trang.

Trang trình duyệt, chạy tự động từ gốc repo (cần `npx playwright install chromium`, `npm run repro` không chạy file này):

```bash
node content/repro/react-27/do-tu-dong.mjs
```

## Kết quả kỳ vọng

- `naive`: sau khi đóng, `document.activeElement` là `BODY`.
- `fixed`: Tab ở phần tử cuối quay về phần tử đầu (có `preventDefault`), Shift+Tab ở phần tử đầu sang phần tử cuối, Tab ở giữa không bị chặn (và `jsdom` để focus đứng yên, không tự đi tiếp); đóng bằng nút hoặc Esc thì focus về nút mở; nút mở đã bị gỡ thì focus về tiêu đề dự phòng.
- `thu-tu`: `layout:true, effect:false`.
- `closedby`: chữ thường ra `<dialog closedby="any"></dialog>` không cảnh báo; `closedBy` có cảnh báo "does not recognize".
- Dòng cuối của `run.mjs` là `✓ Repro react-27 đạt kỳ vọng…`, mã thoát 0.
- Trình duyệt: A để Tab đi ra nội dung phía sau và đóng xong focus về `BODY`; B đưa focus vào phần tử focus được đầu tiên, Tab và Shift+Tab không bao giờ tới phần tử phía sau (sau phần tử cuối, focus rời tài liệu rồi quay lại phần tử đầu), gọi `.focus()` vào nút phía sau không có tác dụng, Esc và `close()` trả focus về nút mở; C để focus rơi về `BODY`; D trả focus về nút mở; E: ngay sau `close()` thì `open = false` và focus đã về nút mở, trong khi dialog vẫn hiển thị để chạy hiệu ứng, xong hiệu ứng thì `display: none`; G: bấm lớp phủ không đóng, sự kiện `click` có đích là chính phần tử dialog; F: bấm lớp phủ thì đóng, bắn `close` và trả focus về nút mở; H: nút phía sau còn trong cây trợ năng khi modal div mở, không còn khi `showModal()` mở.

## Output mẫu

`run.mjs`, Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
✓ [naive] mở modal, focus vào #n-ok (thấy #n-ok)
✓ [naive] đóng modal, focus rơi về BODY thay vì nút mở #n-mo (thấy BODY)
✓ [fixed] mở modal (StrictMode), focus vào #f-ok (thấy #f-ok)
✓ [fixed] Tab ở phần tử cuối quay về #f-ok, preventDefault = true (thấy #f-ok)
✓ [fixed] Shift+Tab ở phần tử đầu sang #f-dong (thấy #f-dong)
✓ [fixed] Tab ở giữa không bị chặn, để trình duyệt tự đi tiếp
✓ [jsdom] Tab không bị chặn nhưng jsdom không tự di chuyển focus, vẫn ở #f-ok (thấy #f-ok), nên phải kiểm Tab trên trình duyệt thật
✓ [fixed] đóng bằng nút, focus trả về #f-mo (thấy #f-mo)
✓ [fixed] Esc đóng modal và trả focus về #f-mo (thấy #f-mo)
✓ [fixed] nút mở đã bị gỡ, focus về chỗ dự phòng #f-du-phong thay vì BODY (thấy #f-du-phong)
  [thu-tu] layout:true, effect:false
✓ [thu-tu] cleanup của useLayoutEffect chạy khi node còn trong DOM
✓ [thu-tu] cleanup của useEffect chạy khi node đã rời DOM
✓ [closedby] closedby="any" chữ thường ra đúng thuộc tính (thấy <dialog closedby="any"></dialog>)
✓ [closedby] viết closedBy thì React cảnh báo không nhận ra prop (ra <dialog closedBy="any"></dialog>)
✓ Repro react-27 đạt kỳ vọng: modal div chỉ focus nút đầu thì đóng xong focus rơi về BODY; hook lưu nút mở, bẫy Tab, Esc và trả focus (kể cả khi nút mở đã bị gỡ) thì đúng; cleanup của useLayoutEffect chạy trước khi node rời DOM, của useEffect chạy sau
```

Khi sửa tạm cleanup của `useModalFocus` để không trả focus về nút mở, `run.mjs` in `✗ [fixed] đóng bằng nút, focus trả về #f-mo (thấy #f-du-phong)` và thoát 1.

`do-tu-dong.mjs`, Chromium 159.0.8154.6 của Playwright 1.65.1, Windows 11:

```text
Chromium 159.0.8154.6
✓ A: mở modal div, focus vào #div-ok (thấy #div-ok)
  A: Tab 3 lần -> #div-dong -> #mo-goc -> #mo-go
✓ A: Tab đưa focus ra nội dung phía sau modal div
✓ A: đóng modal div, focus rơi về BODY thay vì #mo-div (thấy BODY)
✓ B: showModal() đưa focus vào phần tử focus được đầu tiên #goc-ok (thấy #goc-ok)
  B: Tab 8 lần -> #goc-dong -> BODY -> #goc-ok -> #goc-dong -> BODY -> #goc-ok -> #goc-dong -> BODY
✓ B: Tab không bao giờ tới phần tử phía sau dialog
  B: Shift+Tab 4 lần -> #goc-dong -> #goc-ok -> BODY -> #goc-dong
✓ B: Shift+Tab không tới phần tử phía sau dialog
✓ B: gọi .focus() vào nút phía sau không có tác dụng vì nó inert (focus vẫn ở #goc-ok, :modal = true)
✓ B: Esc đóng dialog và trả focus về #mo-goc (open = false, focus #mo-goc)
✓ B: close() trả focus về #mo-goc (thấy #mo-goc)
✓ C: mở, focus vào #go-ok (thấy #go-ok)
✓ C: gỡ dialog khỏi DOM khi còn mở rồi mới close(), focus rơi về BODY (thấy BODY)
✓ D: close() khi còn trong DOM rồi mới gỡ, focus về #mo-dong-go (thấy #mo-dong-go)
✓ E: ngay sau close(), open = false và focus đã về #mo-hieu-ung
✓ E: dialog vẫn hiển thị trong lúc mờ dần (display = block, opacity = 1.00)
✓ E: hiệu ứng xong thì dialog ẩn hẳn (display = none)
✓ G: dialog mặc định không đóng khi bấm lớp phủ, sự kiện click có đích là chính dialog (open = true, sự kiện: md:click:md)
✓ F: closedby="any" đóng khi bấm lớp phủ, bắn close và trả focus (open = false, sự kiện: cb:close, focus #mo-closedby)
✓ H: modal div đang mở, nút phía sau vẫn có trong cây trợ năng
✓ H: showModal() đang mở, nút phía sau không còn trong cây trợ năng
✓ Trang index.html đạt kỳ vọng trên Chromium
```

Ở B, `BODY` giữa các vòng Tab là lúc focus rời tài liệu (sang giao diện của trình duyệt) trước khi quay lại phần tử đầu của dialog. Sự kiện `close` được trình duyệt xếp hàng chứ không bắn ngay trong lúc gọi, nên F chờ 200 ms trước khi đọc. Khi chưa có lượt chờ đó, lần chạy đầu in `✗ F: … (open = false, sự kiện: md:close, …)` (sự kiện `close` của dialog G bắn muộn) và thoát 1. Chỉ kiểm trên Chromium; Firefox và Safari chưa được chạy.
