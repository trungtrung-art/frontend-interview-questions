---
id: react-27
mang: react
tang: sau
tags: [a11y, dialog, focus, modal, aria]
lien-quan: [react-26, react-29]
cap-nhat: 2026-12-08
---

:::vi
# Modal tự làm bằng div: Tab chạy ra nội dung phía sau, đóng xong focus không về nút đã mở
## Tình huống
Đề bài: một ứng dụng React có modal "Sửa địa chỉ" tự làm bằng `<div>` render qua portal vào `<body>`, kèm lớp phủ tối màu. Modal đã có `role="dialog"` và `aria-modal="true"`, khi mở thì focus vào ô nhập đầu tiên qua ref. Component cha render nó theo kiểu `{open && <AddressModal />}`.

Người dùng chỉ dùng bàn phím báo hai lỗi: bấm Tab vài lần thì focus chạy sang các nút của trang phía sau lớp phủ, và đóng modal xong thì phải Tab lại từ đầu trang mới tới được chỗ đang làm. Một người trong nhóm đề xuất chuyển sang phần tử `<dialog>` gốc, người khác muốn tự viết [[Focus trap]].
## Câu hỏi
Vì sao modal bằng div có hai lỗi này dù đã có `aria-modal`, bạn đo và khoanh vùng thế nào, và chọn giữa `<dialog>` với `showModal()`, thư viện có sẵn hay tự viết focus trap ra sao, kể cả cách nối nó với vòng đời component của React?
## Sơ đồ
Vòng đời focus của một modal đúng:

```mermaid
flowchart TD
  O["Nút mở giữ focus"] --> S["Mở: lưu phần tử đang focus"]
  S --> F["Focus vào phần tử đầu trong modal"]
  F --> T{"Người dùng nhấn phím"}
  T -->|"Tab ở phần tử cuối"| W["Quay về phần tử đầu"]
  T -->|"Esc"| C["Đóng"]
  W --> T
  C --> R{"Nút mở còn trong DOM?"}
  R -->|"Còn"| B["Trả focus về nút mở"]
  R -->|"Không"| D["Focus về chỗ dự phòng hợp lý"]
```

Vì sao đóng `<dialog>` trong cleanup của `useEffect` vẫn mất focus:

```mermaid
sequenceDiagram
  participant P as Component cha
  participant R as React
  participant D as Phần tử dialog
  P->>R: "open = false, gỡ Modal"
  R->>R: "Cleanup của useLayoutEffect, node còn trong DOM"
  R->>D: "Gỡ node khỏi DOM, không trả focus"
  R->>R: "Cleanup của useEffect, node đã rời DOM"
  R->>D: "close() lúc này không trả focus về nút mở"
```
## Cách xử lý
**1. Đo.** Rút chuột, đi hết luồng chỉ bằng Tab, Shift+Tab, Enter và Esc. Trong Chrome DevTools, tạo một Live Expression `document.activeElement` để thấy phần tử đang giữ focus theo thời gian thực, đây đúng là ví dụ Chrome đưa ra cho tính năng này {e15}. Chuẩn để so là mẫu dialog modal của WAI-ARIA APG: Tab và Shift+Tab không đưa focus ra ngoài dialog, Tab ở phần tử cuối quay về phần tử đầu {e4}, và khi dialog đóng thì focus về phần tử đã mở nó {e4}.

**2. Khoanh vùng.** Hai lỗi có hai gốc khác nhau:

- Tab chạy ra ngoài: `aria-modal="true"` chỉ báo cho công nghệ hỗ trợ rằng có modal, nó không thật sự làm phần tử thành modal {e5}. Giống mọi thuộc tính ARIA, nó không đổi chức năng của trang, việc quản lý focus và chặn tương tác với nội dung phía sau phải làm bằng JavaScript {e5}. Repro dựng đúng modal div này trên Chromium: Tab từ nút cuối đi thẳng sang các nút của trang phía sau {e11}.
- Mất focus khi đóng: với `{open && <AddressModal />}`, phần tử đang giữ focus nằm trong modal bị gỡ khỏi DOM, nên `document.activeElement` rơi về `<body>` {e11}. Không có dòng code nào nhớ nút đã mở modal.

Nội dung phía sau còn một lỗ nữa: dù bàn phím bị chặn, người dùng trình đọc màn hình vẫn có thể đi tới nội dung đó bằng con trỏ ảo {e13}. Cách chặn cả hai đường là [[Inert]]: phần tử inert cùng con cháu bị gỡ khỏi thứ tự Tab và cây trợ năng {e3}. Để đo lỗ này, trong Elements panel mở tab Accessibility và bật "Show accessibility tree" để xem cây trợ năng toàn trang mà công nghệ hỗ trợ nhận được {e17}. Repro đọc cây trợ năng của Chromium: khi modal div đang mở, nút phía sau vẫn có trong cây {e11}.

**3. Sửa.** Ưu tiên phần tử `<dialog>` gốc mở bằng `showModal()`:

- Dialog modal nằm trên [[Top layer]] cùng pseudo-element `::backdrop` {e2}, mọi thứ ngoài nó thành inert {e1}. Trình duyệt đưa focus vào phần tử focus được đầu tiên trong dialog {e1}, Esc đóng được dialog theo mặc định {e1}, và dialog mở bằng `showModal()` ngầm có `aria-modal="true"` {e1}.
- Theo HTML spec, `showModal()` lưu "previously focused element", còn bước đóng chạy lại focus cho phần tử đó khi dialog là modal {e6}. Repro xác nhận trên Chromium: Esc và `close()` đều trả focus về nút mở {e11}.
- Nối với React: để `<dialog>` luôn được render và đồng bộ prop `open` bằng một effect gọi `showModal()` khi mở và `close()` trong cleanup. Dùng `useLayoutEffect` cho effect này, vì React chạy cleanup của nó **trước** khi component bị gỡ khỏi DOM {e9}, còn cleanup của `useEffect` chạy **sau** {e8}. Gắn `onClose` để đồng bộ state khi người dùng đóng bằng Esc, React có sự kiện `onClose` và `onCancel` cho `<dialog>` {e10}. Gắn `aria-labelledby` trỏ tới tiêu đề nhìn thấy được {e4}. Thêm `autofocus` cho phần tử người dùng sẽ tương tác ngay khi mở {e1}. Không thêm `tabindex` cho `<dialog>` {e1}.

```jsx
function AddressModal({ open, onClose }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close(); // chạy khi node còn trong DOM
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="addr-title">
      <h2 id="addr-title">Sửa địa chỉ</h2>
      …
    </dialog>
  );
}
```

Nếu buộc giữ modal div qua portal (ví dụ hệ thống thiết kế cũ), phải tự làm đủ bốn việc mà repro kiểm: lưu `document.activeElement` khi mở, focus phần tử đầu qua ref {e14}, bắt `keydown` để Tab ở phần tử cuối về phần tử đầu và Shift+Tab ngược lại, Esc để đóng, và trong [[Cleanup]] trả focus về nút mở, kèm chỗ dự phòng khi nút mở đã bị gỡ {e11}. Thêm `inert` cho phần còn lại của trang trong lúc modal mở, đây là cách MDN khuyên cho modal {e1}. react.dev cũng nhắc khi dùng portal cho modal phải theo WAI-ARIA Modal Authoring Practices {e7}.

**4. Kiểm lại.** Lặp lại đúng luồng bàn phím ở bước 1 và nhìn Live Expression {e15}. Chặn hồi quy bằng test trình duyệt thật chỉ dùng bàn phím như `do-tu-dong.mjs` của repro, kiểm phần tử đang focus sau từng phím {e11}. Mở lại cây trợ năng ở bước 2: repro thấy khi `showModal()` đang mở, nút phía sau không còn trong cây {e11}.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa hay gặp đầu tiên là thêm `role="dialog"`, `aria-modal="true"` và một hàm bắt Tab vào modal div rồi coi như xong. Thuộc tính ARIA không làm phần tử thành modal {e5}, nội dung phía sau vẫn tới được bằng con trỏ ảo của trình đọc màn hình {e13}, và nếu không ai lưu nút mở thì đóng xong focus vẫn rơi về `<body>` {e11}. APG còn cảnh báo: đánh dấu modal mà không hành xử như modal gây hậu quả nặng cho người dùng công nghệ hỗ trợ, vì họ có thể không nhận ra nội dung bên ngoài dialog {e4}.

Cách sửa thứ hai là chuyển sang `<dialog>` nhưng giữ `{open && <Modal />}` và gọi `close()` trong cleanup của `useEffect`. Cleanup này chạy khi node đã rời DOM {e8}. Theo HTML spec, bước gỡ một dialog đang mở khỏi DOM chỉ lấy nó khỏi top layer và tắt cờ modal, không trả focus {e6}, nên lúc `close()` chạy thì đã muộn. Repro trên Chromium cho đúng kết quả đó: gỡ trước rồi mới `close()` thì focus về `<body>`, `close()` trước rồi mới gỡ thì focus về nút mở {e11}.

Việc hai cách này là phản xạ đầu tiên của nhiều người là nhận định kinh nghiệm {e12}.
## Đánh đổi
- **`<dialog>` gốc** cho sẵn top layer, inert, Esc và trả focus {e6}, nhưng nó không quay vòng Tab hẳn trong trang như APG mô tả {e4}. Trong repro trên Chromium, sau phần tử cuối focus rời tài liệu sang giao diện trình duyệt rồi mới về phần tử đầu, không bao giờ tới nội dung phía sau {e11}. Repro chỉ chạy trên Chromium, các trình duyệt khác cần tự kiểm {e11}.
- **Hiệu ứng khi đóng** không phải lý do để bỏ `<dialog>` gốc: MDN hướng dẫn làm hiệu ứng cho dialog bằng CSS transition với `@starting-style`, `display`, `overlay` và `transition-behavior: allow-discrete` {e1}. Thêm `overlay` vào danh sách transition để việc gỡ dialog khỏi top layer được hoãn tới khi transition xong {e1}. Repro trên Chromium cho thấy sau `close()` dialog vẫn hiển thị trong lúc mờ dần rồi mới ẩn hẳn, với `<dialog>` vẫn nằm trong DOM như mẫu ở trên {e11}. Cái giá là nếu cha render kiểu `{open && <Modal />}` thì phải tự hoãn unmount tới khi hiệu ứng xong, thêm một state và thêm chỗ sai {e18}.
- **Không dùng `showModal()`** khi giao diện không chặn trang (bảng nổi, panel phụ cho người dùng vẫn thao tác trang chính): modal làm cả trang inert {e1}. Lúc đó cần dialog không modal, và theo MDN cần có phím tắt để chuyển focus giữa dialog và trang chính {e13}.
- **Thư viện dialog có sẵn** tiết kiệm công viết và test, nhưng react.dev nhắc phải chắc gói cộng đồng đó có trợ năng và theo hướng dẫn của APG {e7}. Đó là thêm một phụ thuộc phải theo dõi.
- **Tự viết focus trap** kiểm soát được hết, nhưng mỗi trường hợp biên là một lỗi tiềm năng: nút mở bị gỡ (repro kiểm trường hợp này {e11}), phần tử bị `disabled` giữa chừng, modal lồng nhau {e16}. Cái giá là phải có test bàn phím trên trình duyệt thật vì `jsdom` không tự di chuyển focus khi nhấn Tab {e11}.
- **Portal và sự kiện**: sự kiện từ portal lan theo cây React chứ không theo cây DOM {e7}, nên một `onKeyDown` ở component cha có thể bắt cả phím Esc của modal.
## Câu đào sâu
1. **Vì sao gọi `close()` trong `useLayoutEffect` thay vì `useEffect`?** Cleanup của `useLayoutEffect` chạy trước khi component bị gỡ khỏi DOM {e9}, còn của `useEffect` chạy sau {e8}. Repro ghi đúng `layout:true, effect:false` cho trạng thái node còn trong DOM {e11}. Gỡ dialog đang mở không trả focus {e6}.
2. **[[Strict Mode]] chạy setup và cleanup thêm một lần, hook có bị vỡ không?** Ở dev, React chạy thêm một vòng setup rồi cleanup trước setup thật {e9}. Vì cleanup trả focus về nút mở, lần setup thứ hai lại lưu đúng nút mở, repro chạy trong `StrictMode` vẫn trả focus đúng {e11}.
3. **Nút mở bị gỡ trong lúc modal mở (ví dụ xóa dòng trong bảng) thì trả focus về đâu?** APG cho phép trả focus về chỗ khác khi phần tử đã mở dialog không còn {e4}. Repro kiểm `isConnected` rồi đưa focus về một tiêu đề `tabIndex={-1}` thay vì để rơi về `<body>` {e11}.
4. **Thiết kế muốn modal mờ dần khi đóng. Gọi `close()` trong cleanup có cắt hiệu ứng không, focus về nút mở lúc nào, và có phải bỏ `<dialog>` gốc không?** Không phải bỏ: MDN hướng dẫn làm hiệu ứng cho dialog bằng CSS transition, thêm `overlay` vào danh sách transition để việc gỡ khỏi top layer được hoãn tới khi transition xong {e1}. Với `<dialog>` luôn được render, `close()` không cắt hiệu ứng: repro trên Chromium thấy ngay sau `close()` thì `open` là `false` và focus đã về nút mở, trong khi dialog vẫn hiển thị cho tới hết hiệu ứng {e11}. Theo HTML spec, bước đóng chạy focus cho phần tử đã lưu ngay trong lúc đóng {e6}, nên người dùng bàn phím không phải chờ hiệu ứng.
5. **Đóng bằng Esc hoặc sản phẩm muốn bấm lớp phủ thì đóng, state React đồng bộ thế nào?** Esc đóng dialog ở tầng trình duyệt {e1}, nên phải nghe `onClose` để gọi `setOpen(false)` {e10}. Muốn chặn đóng (ví dụ form chưa lưu) thì xử lý `onCancel`, vì sự kiện `cancel` bắn trước khi đóng bằng Esc {e1}. Bấm lớp phủ thì mặc định không đóng: dialog mở bằng `showModal()` mà không có `closedby` hợp lệ thì hành xử như `closedby="closerequest"` {e1}. Đặt `closedby="any"` để bật "light dismiss", đóng khi bấm ra ngoài dialog {e1}. Trong JSX viết đúng chữ thường `closedby`, vì repro thấy React 19.3 cảnh báo không nhận ra prop `closedBy` {e11}. Repro trên Chromium: bấm lớp phủ của dialog mặc định thì không đóng và sự kiện `click` có đích là chính phần tử dialog, còn với `closedby="any"` thì dialog đóng, bắn `close` và trả focus về nút mở {e11}. Trình duyệt chưa hỗ trợ `closedby` thì bắt `onClick` có `e.target` là chính dialog rồi gọi `close()` (repro thấy bấm lớp phủ cho đích là chính dialog {e11}), state vẫn đồng bộ qua cùng `onClose` {e10}. Nếu mở nhiều modal chồng nhau, Esc chỉ nên đóng dialog mở sau cùng, và `<dialog>` có sẵn hành vi này {e1}.
## Trả lời mẫu 60 giây
Hai lỗi có hai gốc. `aria-modal` chỉ báo cho công nghệ hỗ trợ, không làm phần tử thành modal, nên Tab vẫn ra nội dung phía sau {e5}. Khi đóng, modal bị gỡ khỏi DOM mà không ai nhớ nút đã mở nó, nên focus rơi về `<body>` {e11}. Tôi đo chỉ bằng bàn phím, theo dõi `document.activeElement` bằng Live Expression {e15}. Cách sửa tôi chọn là `<dialog>` mở bằng `showModal()`: trình duyệt làm inert phần còn lại, Esc đóng được {e1}, và đóng thì focus về nút mở {e6}. Trong React, tôi gọi `close()` trong cleanup của `useLayoutEffect` vì nó chạy trước khi node rời DOM {e9}. Bẫy là đóng trong cleanup của `useEffect` với `{open && <Modal />}`: nó chạy khi node đã rời DOM, đã muộn {e8}. Đánh đổi: trình duyệt cho focus ra giao diện của nó thay vì quay vòng hẳn trong dialog {e11}, còn tự viết focus trap thì phải tự lo mọi trường hợp biên.
:::

:::en
# A div-based modal: Tab escapes to the content behind it, and closing does not return focus to the opening button
## Scenario
The brief: a React app has an "Edit address" modal built from a `<div>` rendered through a portal into `<body>`, with a dark overlay. The modal already has `role="dialog"` and `aria-modal="true"`, and on open it focuses the first input through a ref. The parent renders it as `{open && <AddressModal />}`.

Keyboard-only users report two bugs: after a few presses of Tab, focus moves onto the page buttons behind the overlay, and after closing the modal they have to Tab again from the top of the page to get back to where they were. One teammate proposes switching to the native `<dialog>` element, another wants to write a [[Focus trap]] by hand.
## Question
Why does the div modal have these two bugs even with `aria-modal`, how do you measure and narrow them down, and how do you choose between `<dialog>` with `showModal()`, an existing library, or a hand-written focus trap, including how to wire it to the React component lifecycle?
## Diagram
The focus lifecycle of a correct modal:

```mermaid
flowchart TD
  O["Opening button has focus"] --> S["Open: save the focused element"]
  S --> F["Focus the first element in the modal"]
  F --> T{"User presses a key"}
  T -->|"Tab on the last element"| W["Wrap to the first element"]
  T -->|"Esc"| C["Close"]
  W --> T
  C --> R{"Is the opening button still in the DOM?"}
  R -->|"Yes"| B["Return focus to the opening button"]
  R -->|"No"| D["Focus a sensible fallback"]
```

Why closing a `<dialog>` in a `useEffect` cleanup still loses focus:

```mermaid
sequenceDiagram
  participant P as Parent component
  participant R as React
  participant D as Dialog element
  P->>R: "open = false, remove Modal"
  R->>R: "useLayoutEffect cleanup, node still in the DOM"
  R->>D: "Remove the node from the DOM, focus is not returned"
  R->>R: "useEffect cleanup, node already out of the DOM"
  R->>D: "close() now does not return focus to the opening button"
```
## How to approach it
**1. Measure.** Unplug the mouse and walk the whole flow with Tab, Shift+Tab, Enter and Esc only. In Chrome DevTools, create a Live Expression `document.activeElement` to see the focused element in real time, which is exactly the example Chrome gives for this feature {e15}. The yardstick is the WAI-ARIA APG modal dialog pattern: Tab and Shift+Tab do not move focus outside the dialog, Tab on the last element wraps to the first {e4}, and when the dialog closes, focus returns to the element that opened it {e4}.

**2. Narrow it down.** The two bugs have two different roots:

- Tab escaping: `aria-modal="true"` only tells assistive technology that a modal is present, it does not actually make the element modal {e5}. Like every ARIA attribute, it does not change how the page works, and focus management and blocking interaction with the content behind must be done in JavaScript {e5}. The repro builds exactly this div modal on Chromium: Tab from the last button goes straight onto the page buttons behind it {e11}.
- Focus lost on close: with `{open && <AddressModal />}`, the focused element inside the modal is removed from the DOM, so `document.activeElement` falls back to `<body>` {e11}. No line of code remembers which button opened the modal.

The content behind has one more hole: even with the keyboard blocked, screen reader users may still reach that content with the virtual cursor {e13}. The way to close both paths is to make it [[Inert]]: an inert element and its descendants are removed from the tab order and the accessibility tree {e3}. To measure this hole, open the Accessibility tab in the Elements panel and turn on "Show accessibility tree" to see the full-page accessibility tree that assistive technology receives {e17}. The repro reads Chromium's accessibility tree: while the div modal is open, the button behind it is still in the tree {e11}.

**3. Fix.** Prefer the native `<dialog>` element opened with `showModal()`:

- A modal dialog is displayed in the [[Top layer]] with a `::backdrop` pseudo-element {e2}, and everything outside it becomes inert {e1}. The browser focuses the first focusable element in the dialog {e1}, Esc closes the dialog by default {e1}, and a dialog opened with `showModal()` implicitly has `aria-modal="true"` {e1}.
- Per the HTML spec, `showModal()` saves the "previously focused element", and the closing steps run focus on that element again when the dialog was modal {e6}. The repro confirms it on Chromium: both Esc and `close()` return focus to the opening button {e11}.
- Wiring it into React: keep `<dialog>` always rendered and sync the `open` prop with an effect that calls `showModal()` when opening and `close()` in its cleanup. Use `useLayoutEffect` for this effect, because React runs its cleanup **before** the component is removed from the DOM {e9}, while the `useEffect` cleanup runs **after** {e8}. Attach `onClose` to sync state when the user closes with Esc, since React has `onClose` and `onCancel` events for `<dialog>` {e10}. Set `aria-labelledby` to a visible title {e4}. Add `autofocus` to the element the user will interact with right after opening {e1}. Do not add `tabindex` to `<dialog>` {e1}.

```jsx
function AddressModal({ open, onClose }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close(); // runs while the node is still in the DOM
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="addr-title">
      <h2 id="addr-title">Edit address</h2>
      …
    </dialog>
  );
}
```

If you must keep the div modal in a portal (for example a legacy design system), you have to do all four things the repro checks yourself: save `document.activeElement` on open, focus the first element through a ref {e14}, handle `keydown` so Tab on the last element goes to the first and Shift+Tab the other way, close on Esc, and in the [[Cleanup]] return focus to the opening button, with a fallback when that button has been removed {e11}. Add `inert` to the rest of the page while the modal is open, which is what MDN recommends for modals {e1}. react.dev also reminds you to follow the WAI-ARIA Modal Authoring Practices when using a portal for a modal {e7}.

**4. Verify.** Repeat the exact keyboard flow from step 1 and watch the Live Expression {e15}. Guard against regressions with a real-browser, keyboard-only test like the repro's `do-tu-dong.mjs`, which checks the focused element after every key press {e11}. Open the accessibility tree from step 2 again: the repro sees that while `showModal()` is open, the button behind is no longer in the tree {e11}.
## Trap: the obvious fix that is wrong
The first common fix is to add `role="dialog"`, `aria-modal="true"` and a Tab handler to the div modal and call it done. ARIA attributes do not make an element modal {e5}, the content behind is still reachable with a screen reader's virtual cursor {e13}, and if nobody saves the opening button, focus still falls to `<body>` after closing {e11}. The APG also warns that marking a dialog modal when it does not behave as a modal has severe consequences for assistive technology users, because they may not perceive the content outside the dialog {e4}.

The second fix is to switch to `<dialog>` but keep `{open && <Modal />}` and call `close()` in a `useEffect` cleanup. That cleanup runs after the node has left the DOM {e8}. Per the HTML spec, removing an open dialog from the DOM only takes it out of the top layer and clears the modal flag, without returning focus {e6}, so by the time `close()` runs it is too late. The repro on Chromium gives exactly that result: remove first and then `close()`, and focus goes to `<body>`; `close()` first and then remove, and focus goes back to the opening button {e11}.

That these two fixes are many people's first reflex is an experience-based judgment {e12}.
## Trade-offs
- **The native `<dialog>`** gives you the top layer, inertness, Esc and focus return out of the box {e6}, but it does not wrap Tab strictly inside the page the way the APG describes {e4}. In the repro on Chromium, after the last element focus leaves the document for the browser UI and then comes back to the first element, and it never reaches the content behind {e11}. The repro only ran on Chromium, so other browsers need their own check {e11}.
- **A closing animation** is not a reason to drop the native `<dialog>`: MDN shows how to animate dialogs with CSS transitions using `@starting-style`, `display`, `overlay` and `transition-behavior: allow-discrete` {e1}. Including `overlay` in the transition list defers removing the dialog from the top layer until the transition completes {e1}. The repro on Chromium shows that after `close()` the dialog stays visible while it fades out and only then is fully hidden, with the `<dialog>` still in the DOM as in the example above {e11}. The cost is that if the parent renders `{open && <Modal />}`, you have to delay the unmount yourself until the animation ends, which is one more piece of state and one more place to get wrong {e18}.
- **Do not use `showModal()`** when the UI should not block the page (a floating panel, a side panel while the user keeps working on the main page): a modal makes the whole page inert {e1}. In that case you need a non-modal dialog, and per MDN a keyboard shortcut to move focus between the dialog and the main page {e13}.
- **An existing dialog library** saves writing and testing effort, but react.dev reminds you to make sure a community package is accessible and follows the APG guidelines {e7}. It is also one more dependency to track.
- **A hand-written focus trap** gives full control, but every edge case is a potential bug: the opening button removed (the repro checks this case {e11}), an element becoming `disabled` mid-way, nested modals {e16}. The cost is needing keyboard tests in a real browser, because `jsdom` does not move focus on Tab by itself {e11}.
- **Portals and events**: events from portals propagate according to the React tree, not the DOM tree {e7}, so an `onKeyDown` on a parent component can also catch the modal's Esc key.
## Follow-up questions
1. **Why call `close()` in `useLayoutEffect` instead of `useEffect`?** The `useLayoutEffect` cleanup runs before the component is removed from the DOM {e9}, while the `useEffect` one runs after {e8}. The repro records exactly `layout:true, effect:false` for whether the node is still in the DOM {e11}. Removing an open dialog does not return focus {e6}.
2. **[[Strict Mode]] runs setup and cleanup one extra time, does the hook break?** In development, React runs one extra setup and cleanup cycle before the real setup {e9}. Because the cleanup returns focus to the opening button, the second setup saves the right button again, and the repro running inside `StrictMode` still returns focus correctly {e11}.
3. **The opening button is removed while the modal is open (for example a table row is deleted), where does focus go?** The APG allows returning focus elsewhere when the element that opened the dialog no longer exists {e4}. The repro checks `isConnected` and moves focus to a `tabIndex={-1}` heading instead of letting it fall to `<body>` {e11}.
4. **Design wants the modal to fade out on close. Does calling `close()` in the cleanup cut the animation, when does focus go back to the opening button, and do you have to drop the native `<dialog>`?** No need to drop it: MDN shows how to animate dialogs with CSS transitions, including `overlay` in the transition list so removal from the top layer is deferred until the transition completes {e1}. With an always-rendered `<dialog>`, `close()` does not cut the animation: the repro on Chromium sees that right after `close()`, `open` is `false` and focus is already back on the opening button, while the dialog stays visible until the animation ends {e11}. Per the HTML spec, the closing steps run focus on the saved element during the close itself {e6}, so keyboard users do not wait for the animation.
5. **The user closes with Esc, or product wants a click on the overlay to close it, how does React state stay in sync?** Esc closes the dialog at the browser level {e1}, so you must listen to `onClose` to call `setOpen(false)` {e10}. To prevent closing (for example an unsaved form), handle `onCancel`, because the `cancel` event fires before a close via Esc {e1}. Clicking the overlay does not close it by default: a dialog opened with `showModal()` without a valid `closedby` behaves as if it were `closedby="closerequest"` {e1}. Set `closedby="any"` to enable "light dismiss", closing when the user clicks outside the dialog {e1}. In JSX write it in lowercase as `closedby`, because the repro sees React 19.3 warn that it does not recognize a `closedBy` prop {e11}. The repro on Chromium: clicking the overlay of a default dialog does not close it and the `click` event targets the dialog element itself, while with `closedby="any"` the dialog closes, fires `close` and returns focus to the opening button {e11}. If a browser does not support `closedby`, handle `onClick` where `e.target` is the dialog itself and call `close()` (the repro sees an overlay click target the dialog itself {e11}), and state still syncs through the same `onClose` {e10}. If several modals are stacked, Esc should close only the last one shown, and `<dialog>` provides this behavior {e1}.
## 60-second model answer
Two bugs, two roots. `aria-modal` only informs assistive technology, it does not make the element modal, so Tab still reaches the content behind {e5}. On close, the modal leaves the DOM and nothing remembers the opener, so focus falls to `<body>` {e11}. I measure keyboard-only, watching `document.activeElement` in a Live Expression {e15}. My fix is a `<dialog>` opened with `showModal()`: the browser makes the rest of the page inert, Esc closes it {e1}, and closing returns focus to the opener {e6}. In React, I call `close()` in a `useLayoutEffect` cleanup because it runs before the node leaves the DOM {e9}. The trap is closing in a `useEffect` cleanup with `{open && <Modal />}`: it runs after the node left the DOM, too late {e8}. Trade-off: the browser lets focus go to its own UI instead of wrapping inside the dialog {e11}, while a hand-written trap means owning every edge case.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog
  ghi-chu: MDN về phần tử dialog. Viết rằng modal dialog chặn tương tác và làm phần còn lại của trang inert; khi mở, trình duyệt mặc định focus phần tử focus được đầu tiên; dialog mở bằng showModal() đóng được bằng Esc theo mặc định; dialog mở bằng showModal() ngầm có aria-modal="true"; khi làm modal, mọi thứ ngoài dialog nên được làm inert bằng thuộc tính inert; nên thêm autofocus cho phần tử người dùng sẽ tương tác ngay; không thêm tabindex cho dialog; đóng bằng Esc thì sự kiện cancel bắn trước; nhiều modal mở chồng thì Esc chỉ nên đóng dialog mở sau cùng và dialog có sẵn hành vi này; thuộc tính closedby có ba giá trị any, closerequest, none, any bật light dismiss (đóng khi bấm ra ngoài), không có closedby hợp lệ thì dialog mở bằng showModal() hành xử như closerequest; mục Animating dialogs hướng dẫn transition với @starting-style, display, overlay và transition-behavior allow-discrete, thêm overlay để hoãn việc gỡ khỏi top layer tới khi transition xong.
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/showModal
  ghi-chu: MDN về showModal(). Viết rằng modal dialog hiển thị trên top layer cùng pseudo-element ::backdrop.
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/inert
  ghi-chu: MDN về thuộc tính inert. Viết rằng phần tử inert cùng con cháu bị gỡ khỏi thứ tự Tab và cây trợ năng.
- id: e4
  loai: nguon
  url: https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
  ghi-chu: Mẫu Dialog (Modal) của WAI-ARIA APG. Tab và Shift+Tab không đưa focus ra ngoài dialog; Tab ở phần tử cuối về phần tử đầu và ngược lại; khi đóng, focus về phần tử đã mở dialog trừ khi phần tử đó không còn hoặc luồng công việc cần chỗ khác; container có role dialog, aria-modal true, aria-labelledby trỏ tới tiêu đề nhìn thấy được; cảnh báo hậu quả nặng nếu đánh dấu modal mà không hành xử như modal.
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-modal
  ghi-chu: MDN về aria-modal. Viết rằng aria-modal="true" báo cho công nghệ hỗ trợ có modal nhưng không thật sự làm phần tử thành modal; như mọi thuộc tính ARIA nó không có tác dụng lên chức năng của trang, quản lý focus và chặn tương tác nền phải làm bằng JavaScript.
- id: e6
  loai: nguon
  url: https://html.spec.whatwg.org/multipage/interactive-elements.html
  ghi-chu: HTML Living Standard, phần tử dialog. Bước show a modal dialog đặt previously focused element là phần tử đang focus; bước đóng chạy focusing steps cho phần tử đó nếu focus đang ở trong dialog hoặc wasModal là true; bước gỡ dialog khỏi DOM (removing steps) chỉ chạy dialog cleanup steps, lấy khỏi top layer và đặt is modal về false, không có bước trả focus.
- id: e7
  loai: nguon
  url: https://react.dev/reference/react-dom/createPortal
  ghi-chu: Tài liệu createPortal. Sự kiện từ portal lan theo cây React chứ không theo cây DOM; mục Pitfall nhắc phải quản lý focus bàn phím khi dùng portal, theo WAI-ARIA Modal Authoring Practices khi làm modal, và nếu dùng gói cộng đồng thì phải chắc nó có trợ năng.
- id: e8
  loai: nguon
  url: https://react.dev/reference/react/useEffect
  ghi-chu: Tài liệu useEffect. Viết rằng sau khi component bị gỡ khỏi DOM, React chạy cleanup.
- id: e9
  loai: nguon
  url: https://react.dev/reference/react/useLayoutEffect
  ghi-chu: Tài liệu useLayoutEffect. Viết rằng trước khi component bị gỡ khỏi DOM, React chạy cleanup; khi bật Strict Mode, React chạy thêm một vòng setup và cleanup chỉ ở dev trước setup thật.
- id: e10
  loai: nguon
  url: https://react.dev/reference/react-dom/components/common
  ghi-chu: Tài liệu các component chung của React DOM. Liệt kê onCancel (bắn khi người dùng cố đóng dialog) và onClose (bắn khi dialog đã đóng), chỉ cho phần tử dialog.
- id: e11
  loai: chay
  repro: repro/react-27/
- id: e12
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng đây là phản xạ hay gặp, chưa có nguồn thống kê. Việc hai cách này không đủ thì đã có nguồn ở e5, e6, e8, e13 và repro e11.
- id: e13
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/dialog_role
  ghi-chu: MDN về role dialog. Viết rằng dù chặn được bàn phím, người dùng trình đọc màn hình vẫn có thể tới nội dung ngoài dialog bằng con trỏ ảo; với dialog không modal cần phím tắt toàn cục để chuyển focus giữa các dialog và trang chính; đóng xong thì focus về chỗ trước khi vào dialog.
- id: e14
  loai: nguon
  url: https://react.dev/learn/manipulating-the-dom-with-refs
  ghi-chu: Bài Manipulating the DOM with Refs. Ví dụ dùng ref để gọi focus() lên phần tử input.
- id: e15
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/console/live-expressions
  ghi-chu: Tài liệu Chrome DevTools về Live Expressions. Viết rằng Live Expression theo dõi giá trị JavaScript theo thời gian thực, ví dụ dùng để theo dõi phần tử đang focus.
- id: e16
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về các trường hợp biên của focus trap tự viết (phần tử bị disabled giữa chừng, modal lồng nhau), repro không dựng hai trường hợp này.
- id: e17
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/accessibility/reference
  ghi-chu: Tài liệu Chrome DevTools về tab Accessibility. Viết rằng bật Show accessibility tree thì Elements panel hiện cây trợ năng toàn trang, giúp hiểu nội dung được đưa tới công nghệ hỗ trợ ra sao.
- id: e18
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cái giá của việc tự hoãn unmount để chạy hiệu ứng đóng khi cha render có điều kiện, repro không dựng cách này.
:::
