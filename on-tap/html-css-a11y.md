# Ôn phỏng vấn Senior Frontend: HTML, CSS, Accessibility

**Cách dùng trang này.** Mỗi mục gồm cơ chế, sơ đồ, một tình huống thực chiến theo nhịp *đo → khoanh vùng → sửa → kiểm lại*, câu hỏi kèm câu hỏi dồn, rồi bẫy và đánh đổi. Lần đầu nên đọc tuần tự, mỗi buổi 3–4 mục. Trước buổi phỏng vấn chỉ cần đọc bảng "Ôn nhanh 1 trang" ở cuối. Câu nào kết thúc bằng 💭 là lời khuyên suy từ kinh nghiệm, chưa có nguồn trực tiếp. Mọi khẳng định khác đều lấy từ tài liệu chính thức có link ở mục "Đọc sâu", hoặc đã chạy thử: chữ "thử trên Chromium" nghĩa là kết quả chạy thật bằng Playwright với Chromium 159 (tháng 12-2026), không phải hành vi đã kiểm trên mọi trình duyệt. Code mẫu trong các tình huống là minh họa rút gọn, chưa chạy nguyên văn.

Mốc tham chiếu: WCAG 2.2 (bản W3C Recommendation đề ngày 12-12-2024). "Baseline" là nhãn của MDN cho biết tính năng đã chạy trên các trình duyệt chính từ khi nào.

Phần accessibility gắn với React (live region khi kết quả đổi, focus khi đổi route, `<dialog>` trong `useLayoutEffect`) đã có ở [react.md, mục 10](react.md#10-accessibility-thông-báo-focus-dialog). Trang này không nhắc lại, chỉ dẫn chéo.

## Mục lục

0. [Bức tranh tổng: từ markup tới pixel và tới trình đọc màn hình](#0-bức-tranh-tổng-từ-markup-tới-pixel-và-tới-trình-đọc-màn-hình)
1. [HTML ngữ nghĩa và landmark](#1-html-ngữ-nghĩa-và-landmark)
2. [Form và validation](#2-form-và-validation)
3. [Cascade, specificity và @layer](#3-cascade-specificity-và-layer)
4. [Stacking context, z-index, top layer và containing block](#4-stacking-context-z-index-top-layer-và-containing-block)
5. [Layout: flexbox, grid, container queries, :has()](#5-layout-flexbox-grid-container-queries-has)
6. [Responsive: viewport units, clamp, reflow](#6-responsive-viewport-units-clamp-reflow)
7. [Kiến trúc CSS ở quy mô lớn](#7-kiến-trúc-css-ở-quy-mô-lớn)
8. [Hiệu năng render và animation](#8-hiệu-năng-render-và-animation)
9. [WCAG 2.2, accessible name và ARIA](#9-wcag-22-accessible-name-và-aria)
10. [Bàn phím, focus, dialog và contrast](#10-bàn-phím-focus-dialog-và-contrast)
11. [Kiểm thử accessibility](#11-kiểm-thử-accessibility)
12. [Ôn nhanh 1 trang](#12-ôn-nhanh-1-trang)
13. [Thuật ngữ Anh–Việt](#13-thuật-ngữ-anhviệt)

---

## 0. Bức tranh tổng: từ markup tới pixel và tới trình đọc màn hình

Một trang HTML đi ra hai ngả. Ngả thứ nhất là **hình ảnh**: trình duyệt dựng DOM, ghép với CSS qua **cascade** (thác ghép: chọn ra một giá trị cho mỗi thuộc tính của mỗi phần tử), tính **layout** (kích thước, vị trí), **paint** (vẽ) rồi **composite** (ghép các lớp). Ngả thứ hai là **ngữ nghĩa**: từ DOM cộng một phần CSS (`display: none` chẳng hạn), trình duyệt dựng **accessibility tree** (cây trợ năng), mỗi nút có **role** (vai trò), **name** (tên truy cập được) và **state** (trạng thái). Trình đọc màn hình, phần mềm điều khiển bằng giọng nói, công cụ phóng to đều đọc cây này chứ không nhìn pixel.

Phần lớn câu hỏi senior trong mảng này là chuyện *hai ngả lệch nhau*:
- CSS đổi thứ tự hiển thị (`order`, grid placement) nhưng thứ tự Tab và thứ tự đọc vẫn theo DOM.
- Một `div` trông như nút nhưng trong cây trợ năng không phải nút, không nhận Enter hay Space.
- Một phần tử `opacity: 0` vô hình với mắt nhưng vẫn nằm trong cây trợ năng và vẫn nhận Tab (thử trên Chromium).
- Một modal tự làm che kín màn hình nhưng cây trợ năng vẫn cho đi ra nội dung phía sau.

```mermaid
flowchart TD
  HTML["HTML"] --> DOM["DOM"]
  CSS["CSS: UA, user, author"] --> CAS["Cascade: origin, layer, specificity, thứ tự"]
  DOM --> CAS
  CAS --> STY["Computed style"]
  STY --> LAY["Layout: containing block, flex, grid"]
  LAY --> PAI["Paint theo stacking context"]
  PAI --> COM["Composite: ghép lớp, transform và opacity"]
  COM --> PX["Pixel trên màn hình"]
  DOM --> AXT["Accessibility tree: role, name, state"]
  STY -. "display none, visibility hidden, inert loại khỏi cây" .-> AXT
  AXT --> AT["Công nghệ hỗ trợ: screen reader, voice control"]
  PX -. "lệch thứ tự hoặc ngữ nghĩa là lỗi a11y" .- AT
```

**Ba câu then chốt để nói trong phỏng vấn:**
- HTML đúng ngữ nghĩa là **accessibility miễn phí**: `<button>` có sẵn role, focus, Enter và Space. ARIA chỉ *khai báo*, không *cấp hành vi*.
- `z-index` chỉ so sánh **trong cùng một stacking context**. Hầu hết lỗi "z-index 9999 vẫn bị che" là do ancestor đã tạo stacking context.
- CSS ở quy mô lớn là bài toán **kiểm soát cascade**: layer, phạm vi, token. Không phải bài toán "đặt tên class cho khéo".

Đọc sâu: [MDN: Cascade](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_cascade/Cascade) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [WAI-ARIA APG: Read Me First](https://www.w3.org/WAI/ARIA/apg/practices/read-me-first/)

---

## 1. HTML ngữ nghĩa và landmark

### Cốt lõi

Mỗi phần tử HTML có **ngữ nghĩa ngầm định** được ánh xạ sang role trong cây trợ năng theo spec HTML-AAM. Người dùng trình đọc màn hình duyệt trang bằng các role đó: nhảy giữa các heading, các **landmark** (vùng mốc: `banner`, `navigation`, `main`, `complementary`, `contentinfo`, `region`, `form`, `search`), liệt kê link. Dùng đúng phần tử là cho họ một mục lục, dùng `div` là bắt họ nghe cả trang từ đầu.

Điểm senior cần nắm là ánh xạ **có điều kiện**, không phải một-một:
- `<header>` là `banner` chỉ khi nó thuộc phạm vi `body`. Nằm trong `main` hoặc một phần tử sectioning (`article`, `aside`, `nav`, `section`) thì HTML-AAM ánh xạ sang `sectionheader`, không phải landmark. `<footer>` tương tự với `contentinfo`.
- `<section>` chỉ thành landmark `region` khi có **accessible name** (tên truy cập được, ví dụ qua `aria-labelledby` trỏ vào heading của nó). Không có tên thì chỉ là `generic`.
- `<form>` không có accessible name thì không được hiện thành landmark.
- `<aside>` trong `body` hoặc `main` là `complementary`. Nằm trong phần tử sectioning thì chỉ là `complementary` khi có tên.
- Tài liệu không được có quá một `<main>` không mang thuộc tính `hidden`.

Thử trên Chromium (Playwright `ariaSnapshot`): `<section>` không tên ra dạng text thường, `<section aria-labelledby="h">` ra `region "Bình luận"`, `<form>` không tên không thành landmark, `<form aria-label="Tìm kiếm">` thành `form "Tìm kiếm"`, `<header>` trong `<article>` không thành `banner`.

Heading là cách điều hướng phổ biến thứ hai. Cấp heading phản ánh cấu trúc nội dung, không phản ánh cỡ chữ: cần chữ to thì dùng CSS, không nhảy từ `h2` lên `h4` cho vừa mắt 💭.

### Sơ đồ

```mermaid
flowchart TD
  H["header"] --> HQ{"Nằm trong main hoặc article, aside, nav, section?"}
  HQ -->|"Không, thuộc body"| BAN["Landmark banner"]
  HQ -->|"Có"| SH["sectionheader, không phải landmark"]
  S["section"] --> SQ{"Có accessible name?"}
  SQ -->|"Có: aria-labelledby trỏ heading"| REG["Landmark region"]
  SQ -->|"Không"| GEN["generic: không vào danh sách landmark"]
  F["form"] --> FQ{"Có accessible name?"}
  FQ -->|"Có"| FL["Landmark form"]
  FQ -->|"Không"| FN["Không hiện thành landmark"]
  M["main"] --> MQ["Chỉ một main không hidden trong tài liệu"]
```

### Tình huống thực chiến

**Trang dashboard: người dùng NVDA phàn nàn "không biết đâu là nội dung chính", phải Tab qua 40 link menu mới tới bảng số liệu.**

- **Đo.** Mở panel Accessibility trong Chrome DevTools, bật "full-page accessibility tree" xem cây thật. Dùng chức năng liệt kê landmark và heading của trình đọc màn hình. Chạy axe xem các rule `region`, `landmark-one-main` (hai rule thuộc nhóm best-practice) và `bypass` (WCAG 2.4.1).
- **Khoanh vùng.** Toàn bộ layout là `div` lồng nhau, menu là `div onClick`. Không có `main`, không có heading cấp 1. Thêm nữa, 4 widget được bọc `<section>` không tên nên không thành landmark dù dev tưởng là có.
- **Sửa.**

```html
<a class="skip-link" href="#noi-dung">Tới nội dung chính</a>
<header>…logo, tài khoản…</header>
<nav aria-label="Điều hướng chính">…</nav>
<main id="noi-dung">
  <h1>Tổng quan doanh thu</h1>
  <section aria-labelledby="h-thang">
    <h2 id="h-thang">Doanh thu theo tháng</h2>
    …
  </section>
</main>
<footer>…</footer>
```

  Skip link (link bỏ qua khối lặp lại) phục vụ WCAG 2.4.1 Bypass Blocks (mức A). Có hai `nav` thì đặt tên khác nhau để danh sách landmark phân biệt được.
- **Kiểm lại.** Danh sách landmark của trình đọc màn hình ra đúng: banner, navigation "Điều hướng chính", main, 4 region có tên, contentinfo. Tab lần đầu vào skip link, Enter nhảy thẳng vào `main`. Rule `region` và `landmark-one-main` của axe hết báo.

### Câu hỏi hay gặp

**H1. `<section>` khác `<div>` thế nào với người dùng trình đọc màn hình?**
Không có tên thì gần như không khác: cả hai là `generic`. `<section>` chỉ thành landmark `region` khi có accessible name. Bọc mọi thứ trong `<section>` vô danh không cải thiện gì.
- *Hỏi dồn:* "Vậy đặt tên cho mọi section?" → Không. Quá nhiều landmark làm danh sách landmark loãng như không có. Chỉ đặt tên cho vùng người dùng muốn nhảy tới 💭.

**H2. Khi nào dùng `<article>`?**
Khi khối nội dung tự đứng được nếu tách ra: một bài viết, một bình luận, một thẻ sản phẩm trong feed. Lợi ích đi kèm: `header`/`footer` bên trong nó không bị hiểu là banner hay contentinfo của trang.
- *Hỏi dồn:* "Feed vô hạn thì sao?" → APG có pattern Feed (`role="feed"` chứa các `article`). Đọc kỹ pattern trước khi dùng vì nó kéo theo `aria-posinset`, `aria-setsize` trên mỗi article, `aria-busy` khi đang nạp thêm, và phím Page Down/Page Up được khuyến nghị.

**H3. Có nên thêm `role="main"` lên `<main>`?**
Không cần. MDN khuyên dùng `<main>` thay cho `role="main"`, trừ khi phải hỗ trợ trình duyệt rất cũ. Thêm role trùng với ngữ nghĩa sẵn có là thừa.
- *Hỏi dồn:* "SPA có nhiều view, mỗi view một `<main>`?" → Được nếu các `main` không hiển thị mang thuộc tính `hidden`. Spec cấm quá một `main` không `hidden`.

### Bẫy và đánh đổi

- `list-style: none` (và Preflight của Tailwind) có thể làm VoiceOver/Safari không đọc danh sách là list. Tài liệu Tailwind khuyên thêm `role="list"` nếu nội dung thật sự là danh sách.
- Heading chọn theo cỡ chữ thay vì cấu trúc: danh sách heading của trình đọc màn hình thành vô nghĩa.
- Dùng `<a>` không có `href` làm nút, hoặc `<button>` để điều hướng sang URL: sai cả ngữ nghĩa lẫn hành vi (link mở tab mới được, nút thì không) 💭.
- Ngữ nghĩa đúng không thay cho kiểm thử: CSS như `display: contents` hay `list-style` từng làm mất ngữ nghĩa ở một số tổ hợp trình duyệt. Luôn kiểm cây trợ năng thật.

### Đọc sâu

- [HTML-AAM: ánh xạ phần tử sang role](https://www.w3.org/TR/html-aam-1.0/)
- [MDN: `<main>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/main)
- [WAI: Landmark Regions (APG)](https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/)

---

## 2. Form và validation

### Cốt lõi

Form là nơi tập trung nhiều tiêu chí WCAG nhất: 1.3.1 Info and Relationships (A), 3.3.1 Error Identification (A: lỗi phải được chỉ ra và mô tả bằng chữ), 3.3.2 Labels or Instructions (A), 3.3.3 Error Suggestion (AA: biết cách sửa thì phải gợi ý), 1.3.5 Identify Input Purpose (AA: khai báo mục đích ô nhập, tức thuộc tính `autocomplete`), và từ WCAG 2.2 thêm 3.3.7 Redundant Entry (A: thông tin đã nhập trong cùng quy trình phải được điền sẵn hoặc cho chọn lại) và 3.3.8 Accessible Authentication (Minimum) (AA: không bắt người dùng qua bài kiểm tra nhận thức như nhớ mật khẩu hay giải đố mà không có cách thay thế).

**Label** là nền. `<label for>` vừa cho accessible name vừa mở rộng vùng bấm. Placeholder không thay được label: thử trên Chromium, ô chỉ có placeholder vẫn được lấy placeholder làm tên, nhưng chữ biến mất khi gõ, thường có contrast thấp, và không còn gì nhắc người dùng ô này là gì.

**Constraint validation API** (API kiểm ràng buộc gốc của trình duyệt) có sẵn: `required`, `type="email"`, `pattern`, `min`/`max`, `minlength`/`maxlength` sinh ra các cờ trong `element.validity` (`valueMissing`, `typeMismatch`, `patternMismatch`, `tooShort`, `rangeOverflow`, `customError`…). `checkValidity()` trả boolean và bắn sự kiện `invalid`. `reportValidity()` hiện lỗi cho người dùng. `setCustomValidity("…")` đánh dấu phần tử invalid với thông điệp riêng, và phải gọi `setCustomValidity("")` để xóa (thử trên Chromium: sau khi đặt thì `checkValidity()` là `false`, xóa xong là `true`).

`<form novalidate>` tắt bong bóng lỗi của trình duyệt, nhưng **không** tắt API và không tắt các pseudo-class `:valid`/`:invalid`. Đây là cấu hình hay dùng: tự hiển thị lỗi trong DOM, vẫn tận dụng logic kiểm gốc.

`:invalid` khớp ngay khi trang tải (ô `required` trống là invalid). `:user-invalid` chỉ khớp sau khi người dùng đã tương tác hoặc thử submit (Baseline từ 11-2023). Thử trên Chromium: ô email `required` lúc đầu khớp `:invalid` nhưng không khớp `:user-invalid`; gõ "abc" rồi rời ô thì khớp.

### Sơ đồ

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant F as form novalidate
  participant I as input
  participant E as Vùng lỗi
  U->>I: gõ rồi rời ô
  I->>I: validity cập nhật, :user-invalid khớp
  U->>F: submit
  F->>F: handler gọi checkValidity
  F->>I: sự kiện invalid cho từng ô sai
  F->>E: điền tóm tắt lỗi, mỗi lỗi link tới ô
  F->>I: aria-invalid true, aria-describedby trỏ lời lỗi
  F->>I: focus ô sai đầu tiên
  Note over E,I: Lỗi phải mô tả bằng chữ, không chỉ bằng màu đỏ
```

### Tình huống thực chiến

**Form đăng ký: người dùng trình đọc màn hình bấm "Tạo tài khoản", không có gì xảy ra. Người dùng thường thì thấy viền đỏ nhưng không biết sai gì.**

- **Đo.** Chỉ dùng bàn phím, bật NVDA hoặc VoiceOver, submit form sai. Ghi lại: focus đi đâu, có câu nào được đọc không. Kiểm panel Accessibility: ô sai có `invalid` không, `description` có lời lỗi không.
- **Khoanh vùng.** Lỗi chỉ được báo bằng `border-color: red` (vi phạm 1.4.1 Use of Color, mức A, và 3.3.1). Lời lỗi là `<span>` nằm cạnh ô nhưng không nối với ô bằng quan hệ nào. Focus đứng yên ở nút submit.
- **Sửa.**

```html
<form novalidate>
  <div role="alert" id="tom-tat" hidden></div>
  <label for="email">Email</label>
  <input id="email" name="email" type="email" required autocomplete="email"
         aria-describedby="email-loi">
  <p id="email-loi" class="loi"></p>
  <button>Tạo tài khoản</button>
</form>
```

```js
form.addEventListener("submit", (e) => {
  const sai = [...form.elements].filter((el) => el.willValidate && !el.checkValidity());
  sai.forEach((el) => {
    el.setAttribute("aria-invalid", "true");
    document.getElementById(`${el.id}-loi`).textContent = loiCho(el.validity); // "Email thiếu @"
  });
  if (sai.length) {
    e.preventDefault();
    sai[0].focus(); // focus vào ô sai đầu tiên
  }
});
```

  Chọn `aria-describedby` thay vì `aria-errormessage`: thử trên Chromium, `aria-describedby` đưa lời lỗi vào `description` của ô, còn `aria-errormessage` thì không. Với form dài, thêm khối tóm tắt lỗi ở đầu form, mỗi dòng là link tới ô tương ứng 💭.
- **Kiểm lại.** Submit sai: focus nhảy vào ô email, trình đọc màn hình đọc "Email, invalid, Email thiếu @" (cách đọc cụ thể tùy tổ hợp). Viền đỏ đi kèm icon và chữ. Chạy axe không báo `label`. Kiểm `autocomplete` bằng cách để trình duyệt tự điền.

### Câu hỏi hay gặp

**H1. Vì sao không dùng bong bóng lỗi mặc định của trình duyệt cho xong?**
Không kiểm soát được câu chữ, vị trí, kiểu dáng và chỉ hiện từng lỗi một. `novalidate` cộng constraint validation API giữ logic gốc mà để bạn hiển thị lỗi trong DOM, nối với ô bằng `aria-describedby`.
- *Hỏi dồn:* "Validate ở client rồi thì server khỏi validate?" → Không. Client validation là UX. Server luôn phải kiểm, và lỗi từ server (email đã tồn tại) đưa về ô bằng `setCustomValidity` hoặc state lỗi riêng.

**H2. Khi nào báo lỗi: khi gõ, khi rời ô hay khi submit?**
Báo khi đang gõ làm người dùng bị mắng trước khi kịp gõ xong. `:user-invalid` mã hóa đúng quy ước "sau tương tác". Phổ biến: kiểm khi rời ô, sửa lỗi thì xóa lỗi ngay khi gõ 💭.
- *Hỏi dồn:* "Lời lỗi xuất hiện khi rời ô có được trình đọc màn hình đọc không?" → Không tự đọc vì focus đã sang ô khác. Nó được đọc khi quay lại ô (qua `aria-describedby`). Muốn đọc ngay thì cần live region, cân nhắc độ "lắm lời". Xem [react.md mục 10](react.md#10-accessibility-thông-báo-focus-dialog) về live region.

**H3. `autocomplete` liên quan gì tới accessibility?**
WCAG 1.3.5 (AA) yêu cầu ô thu thập thông tin người dùng khai báo được mục đích. `autocomplete="email"`, `"given-name"`, `"one-time-code"` cho trình duyệt tự điền, giảm việc phải gõ và nhớ. Nó cũng hỗ trợ 3.3.8: cho trình quản lý mật khẩu điền là một "cơ chế hỗ trợ".
- *Hỏi dồn:* "Chặn dán vào ô mật khẩu cho an toàn?" → Đi ngược 3.3.8: chặn dán là chặn trình quản lý mật khẩu, buộc người dùng nhớ mật khẩu.

**H4. Nút trong form không có `type` thì sao?**
Mặc định là `submit`. Nút "Thêm dòng" hay "Hiện mật khẩu" quên `type="button"` sẽ submit form.
- *Hỏi dồn:* "Enter trong ô text submit form không?" → Có, đó là implicit submission. Thử trên Chromium: Enter trong ô text submit form có nút submit, và submit form không có nút nếu chỉ có một ô text. Form hai ô text không có nút thì Enter không submit. Đây là lý do dùng `<form>` thật thay vì `div` + `onClick`: bàn phím chạy đúng mà không cần code.

### Bẫy và đánh đổi

- Placeholder thay label: mất nhãn khi gõ, contrast thấp, khó với người có vấn đề trí nhớ ngắn hạn.
- Chỉ đỏ viền: vi phạm 1.4.1. Thêm chữ và icon.
- `aria-invalid="true"` ngay khi tải trang: ô trống chưa ai đụng đã bị đọc là sai.
- Vô hiệu hóa nút submit cho tới khi form hợp lệ: người dùng không biết vì sao không bấm được, và nút `disabled` không nhận focus nên có thể không được phát hiện bằng bàn phím 💭.
- `setCustomValidity` quên xóa bằng chuỗi rỗng: ô bị kẹt invalid vĩnh viễn.
- Bài kiểm tra nhận thức ở bước đăng nhập (CAPTCHA chữ méo, chặn dán) cần cách thay thế theo 3.3.8.

### Đọc sâu

- [MDN: Constraint validation](https://developer.mozilla.org/en-US/docs/Web/API/Constraint_validation)
- [MDN: `:user-invalid`](https://developer.mozilla.org/en-US/docs/Web/CSS/:user-invalid)
- [WCAG 2.2: 3.3 Input Assistance](https://www.w3.org/TR/WCAG22/#input-assistance)

---

## 3. Cascade, specificity và @layer

### Cốt lõi

Khi nhiều khai báo tranh nhau một thuộc tính, cascade xét theo thứ tự (theo MDN):
1. **Relevance:** chỉ giữ khai báo áp được cho phần tử.
2. **Origin và importance:** user-agent, user, author; `!important` hay không. Bên trong mỗi origin, **cascade layer** được xếp theo thứ tự khai báo.
3. **Specificity** (độ đặc hiệu).
4. **Scoping proximity:** với `@scope`, root gần phần tử hơn thì thắng.
5. **Order of appearance:** khai báo sau thắng.

Hệ quả quan trọng nhất: **layer đứng trước specificity**. Một khi thứ tự layer đã định, selector `.t` ở layer sau thắng `#x.y.z` ở layer trước. Và style **không thuộc layer nào** được coi như layer cuối cùng, nên thắng mọi style trong layer (với khai báo thường). Thử trên Chromium: `.t { color: green }` ngoài layer thắng `@layer comp { #x.y.z { color: red } }`.

Với `!important` thì **thứ tự đảo ngược**: `!important` trong layer khai báo *trước* thắng `!important` ở layer sau, và thắng cả `!important` không thuộc layer. Thử trên Chromium: `@layer base` (khai báo trước) với `#imp { color: blue !important }` thắng cả `@layer comp` lẫn `#imp { color: black !important }` ngoài layer. Logic: layer nền (reset, thư viện) dùng `!important` để *bảo vệ* giá trị khỏi bị ghi đè.

Style inline (`style="…"`) thường thắng mọi khai báo author thường, bất kể specificity hay layer. Animation (`@keyframes`) thắng mọi khai báo thường. Transition thắng cả `!important`.

**Specificity** là bộ ba (id, class/attribute/pseudo-class, type/pseudo-element), so từ trái sang phải. Ba ngoại lệ hay bị hỏi:
- `:where(…)` luôn có specificity 0. Dùng cho style mặc định của thư viện để ai cũng ghi đè được.
- `:is(…)`, `:not(…)`, `:has(…)` lấy specificity của **đối số đặc hiệu nhất**. Thử trên Chromium: `.x:not(#nope)` thắng `.x.y.z` vì mang một id.
- `@scope` không cộng specificity: selector trần trong `@scope` coi như có `:where(:scope)` phía trước. `@scope` là Baseline từ 03-2026.

### Sơ đồ

```mermaid
flowchart TD
  D["Nhiều khai báo cho cùng thuộc tính"] --> O{"Origin và importance khác nhau?"}
  O -->|"Có"| OW["Bên ưu tiên hơn thắng. Transition, rồi important, rồi animation, rồi normal"]
  O -->|"Không"| L{"Khác layer?"}
  L -->|"Có, khai báo thường"| LN["Layer sau thắng. Ngoài layer thắng mọi layer"]
  L -->|"Có, important"| LI["Đảo ngược: layer trước thắng, ngoài layer thua"]
  L -->|"Không"| SP{"Specificity khác nhau?"}
  SP -->|"Có"| SW["Specificity cao thắng. where là 0. is, not, has lấy đối số cao nhất"]
  SP -->|"Không"| SC{"Cùng scope?"}
  SC -->|"Khác scope root"| PX["Root gần phần tử hơn thắng"]
  SC -->|"Như nhau"| ORD["Khai báo sau thắng"]
```

### Tình huống thực chiến

**Dự án ghép CSS từ thư viện component, reset, CSS Modules của team và vài utility. Ghi đè style thư viện phải leo specificity, cuối cùng đầy `!important`.**

- **Đo.** Chrome DevTools, tab Styles: xem khai báo bị gạch và nguồn của khai báo thắng. DevTools hiện tên layer trên mỗi rule. Đếm `!important` trong codebase bằng grep làm chỉ số nợ kỹ thuật 💭.
- **Khoanh vùng.** Thư viện viết selector kiểu `.lib-btn.lib-btn--primary:not(:disabled)` (specificity 0,3,0). Team phải viết `.page .card .btn` để thắng. Thứ tự import CSS khác nhau giữa các route (code splitting) nên "khai báo sau thắng" không ổn định.
- **Sửa.** Khai báo thứ tự layer **một lần, ở đầu** stylesheet gốc, đưa thư viện vào layer bằng `@import … layer()`:

```css
/* File được tải đầu tiên. Thứ tự này là hợp đồng của cả dự án. */
@layer reset, vendor, base, components, utilities;

@import url("normalize.css") layer(reset);
@import url("lib/button.css") layer(vendor);

@layer components {
  .btn { background: var(--color-primary); }   /* thắng vendor dù specificity thấp */
}
@layer utilities {
  .mt-0 { margin-top: 0; }
}
```

  Thứ tự layer do **lần xuất hiện đầu tiên** của tên layer quyết định. Câu `@layer reset, vendor, …;` đứng đầu giúp thứ tự không phụ thuộc file nào tải trước. `@import` phải đứng trước mọi rule khác (trừ `@charset` và câu lệnh `@layer`).
- **Kiểm lại.** Xóa dần `!important` và selector leo thang, chạy visual regression (ảnh chụp so sánh) trên các trang chính. Kiểm route tải CSS theo thứ tự khác vẫn cho cùng kết quả.

### Câu hỏi hay gặp

**H1. Vì sao CSS ngoài layer luôn thắng CSS trong layer?**
Spec coi style không có layer như layer cuối cùng ngầm định. Ý đồ: khi đưa code cũ vào hệ thống layer dần dần, phần chưa chuyển vẫn giữ quyền ưu tiên cao nhất, không vỡ.
- *Hỏi dồn:* "Thư viện bên thứ ba không dùng layer thì sao, nó sẽ thắng hết?" → Đúng, nên đưa nó vào layer bằng `@import url(…) layer(vendor)`. Nếu bundler không giữ `@import`, bọc nội dung bằng `@layer vendor { … }` lúc build 💭.

**H2. `!important` trong layer hoạt động thế nào?**
Đảo ngược: layer khai báo trước thắng. Reset đặt `[hidden] { display: none !important }` trong layer `reset` thì không utility nào ở layer sau (kể cả có `!important`) ghi đè được.
- *Hỏi dồn:* "Có cách nào thắng nó?" → Inline `!important`, hoặc style ở origin user. Hoặc sửa layer `reset`. Đó là chủ ý.

**H3. Tính specificity của `#nav .item:hover > a::before`?**
id 1, class/pseudo-class 2 (`.item`, `:hover`), type/pseudo-element 2 (`a`, `::before`): (1,2,2).
- *Hỏi dồn:* "`:where(#nav) .item`?" → (0,1,0). `:where` xóa trọng số. "`:is(#nav, .x) .item`?" → (1,1,0), vì lấy đối số cao nhất dù phần tử khớp qua `.x`.

**H4. `@scope` giải quyết gì mà BEM không giải quyết?**
Giới hạn phạm vi bằng selector thật (`@scope (.card) to (.card-content)` tạo "donut scope", không lan vào nội dung lồng bên trong), và proximity: theme sáng lồng trong theme tối thì root gần hơn thắng, không phụ thuộc thứ tự file.
- *Hỏi dồn:* "Dùng production được chưa?" → Baseline từ 03-2026, mới "newly available". Kiểm số liệu trình duyệt thật của người dùng trước khi dựa vào nó 💭.

### Bẫy và đánh đổi

- Tên layer khai báo rải rác: file nào tải trước quyết định thứ tự. Luôn có một câu `@layer a, b, c;` ở đầu.
- Layer ẩn danh (`@layer { … }`) không thêm rule vào sau được.
- Inline style và animation đứng ngoài trò chơi layer: thắng mọi khai báo author thường.
- `:is()` làm specificity tăng ngầm khi một đối số là id. Muốn trung tính thì dùng `:where()`.
- Layer không thay được quy ước đặt tên: nó xử lý *thứ tự ưu tiên*, không xử lý *va chạm tên* 💭.

### Đọc sâu

- [MDN: `@layer`](https://developer.mozilla.org/en-US/docs/Web/CSS/@layer)
- [MDN: Cascade, bảng thứ tự đầy đủ](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_cascade/Cascade)
- [MDN: `@scope`](https://developer.mozilla.org/en-US/docs/Web/CSS/@scope)

---

## 4. Stacking context, z-index, top layer và containing block

### Cốt lõi

**Stacking context** (ngữ cảnh xếp chồng) là một nhóm phần tử được xếp lớp như một khối duy nhất trong ngữ cảnh cha. `z-index` của con chỉ có nghĩa **bên trong** ngữ cảnh của cha. MDN ví như số phiên bản: con `z-index: 6` trong cha `z-index: 4` là "4.6", thua "5.0" ở cấp ngoài.

Những thứ tạo stacking context mà người ta hay quên (theo MDN):
- `position: fixed` hoặc `sticky` (luôn tạo, không cần `z-index`).
- Flex item hoặc grid item có `z-index` khác `auto` (không cần `position`).
- `opacity` nhỏ hơn 1, `transform`/`scale`/`rotate`/`translate`, `filter`, `backdrop-filter`, `clip-path`, `mask`, `mix-blend-mode` khác `normal`.
- `isolation: isolate`, `will-change` với thuộc tính kể trên, `contain: layout` hoặc `paint`, `container-type: size` hoặc `inline-size`.

Thử trên Chromium: con `z-index: 9999` trong cha `opacity: .99` bị một phần tử anh em của cha có `z-index: 1` che. Flex item `z-index: 5` không có `position` vẫn đè lên phần tử `position: absolute; z-index: 1`.

**Top layer** (lớp trên cùng) nằm ngoài mọi stacking context: `<dialog>` mở bằng `showModal()`, phần tử `popover` đang mở, phần tử fullscreen. Popover đang mở không bị ảnh hưởng bởi `position` hay `overflow` của ancestor. Thử trên Chromium: popover đè lên phần tử `position: fixed; z-index: 2147483647`.

**Containing block** (khối chứa) quyết định phần trăm và vị trí của một phần tử tính theo đâu:
- `static`/`relative`/`sticky`: content box của ancestor block gần nhất.
- `absolute`: padding box của ancestor gần nhất có `position` khác `static`.
- `fixed`: viewport. **Trừ khi** có ancestor mang `transform`, `perspective`, `filter`, `backdrop-filter`, `contain: layout`/`paint`, `content-visibility: auto`, hoặc `will-change` với các thuộc tính đó. Khi ấy ancestor đó thành containing block.

Thử trên Chromium: phần tử `position: fixed; top: 0; left: 0` trong một `div` có `transform: translateX(0)` nằm ở góc của `div` đó (300, 100), không phải góc viewport. Đây là gốc của lỗi "modal fixed chạy theo cuộn" khi một thư viện animation gắn `transform` lên wrapper.

`height`, `top`, `bottom` theo phần trăm tính theo **chiều cao** containing block. `width`, `left`, `right`, `padding`, `margin` theo phần trăm tính theo **chiều rộng**. Đó là lý do `padding-top: 56.25%` từng là mẹo giữ tỷ lệ 16:9 trước khi có `aspect-ratio`.

### Sơ đồ

```mermaid
flowchart TD
  Z["z-index 9999 vẫn bị che"] --> Q1{"Ancestor tạo stacking context?"}
  Q1 -->|"Có: opacity, transform, filter, fixed, sticky, will-change, container-type"| A1["z-index chỉ so trong context đó. Context cha đứng sau là con đứng sau"]
  Q1 -->|"Không"| Q2{"Phần tử có tham gia xếp lớp?"}
  Q2 -->|"static, không phải flex hay grid item"| A2["z-index không có tác dụng"]
  Q2 -->|"Có"| Q3{"Bị cắt bởi overflow?"}
  Q3 -->|"Có"| A3["Không phải lỗi z-index: ancestor overflow cắt phần tràn"]
  Q3 -->|"Không"| A4["So z-index với anh em cùng context"]
  A1 --> FIX["Sửa: đưa lên top layer bằng dialog hoặc popover, portal ra body, hoặc isolation isolate ở đúng chỗ"]
  A3 --> FIX
```

```mermaid
flowchart LR
  subgraph ROOT["Stacking context gốc: html"]
    B["Header sticky, z-index 10"]
    subgraph CARD["Card có transform: một context riêng"]
      M["Menu z-index 9999"]
    end
  end
  TL["Top layer: dialog showModal, popover"]
  B -->|"10 so với card auto"| CARD
  M -. "chỉ so trong card" .-> CARD
  TL -->|"luôn trên cùng"| ROOT
```

### Tình huống thực chiến

**Dropdown trong card bị header sticky che, và bị cắt ở mép card. Dev tăng `z-index` lên 99999 không ăn thua.**

- **Đo.** DevTools, panel Layers (hoặc Rendering, bật "Layer borders") xem phần tử nào là lớp riêng. Trong Elements, đi ngược từ dropdown lên ancestor, tìm thuộc tính trong danh sách tạo stacking context. Kiểm thêm `overflow` của các ancestor.
- **Khoanh vùng.** Card có `transform: translateY(0)` do hiệu ứng hover, nên tạo stacking context mới với `z-index: auto` ở cấp gốc. Header sticky có `z-index: 10` ở cấp gốc nên đè lên cả card. Card còn có `overflow: hidden` để bo góc ảnh, cắt phần dropdown tràn ra.
- **Sửa.** Hai hướng:
  - Nâng dropdown lên **top layer** bằng `popover`. Không cần `z-index`, không bị `overflow` cắt:

```html
<button popovertarget="menu-1">Tùy chọn</button>
<div id="menu-1" popover>…</div>
```

  - Nếu phải giữ cấu trúc: bỏ `transform` khỏi trạng thái mặc định (chỉ đặt khi hover), dùng `overflow: clip` trên đúng phần tử ảnh thay vì cả card, và đặt `isolation: isolate` lên card để chủ động nhốt `z-index` nội bộ 💭.

  Popover cần tự định vị cạnh nút mở (JS hoặc CSS anchor positioning, kiểm hỗ trợ trình duyệt trước). Popover không phải modal: thử trên Chromium, khi popover mở thì phần trang phía sau vẫn bấm được và Tab vẫn đi qua được.
- **Kiểm lại.** Dropdown hiện trên header ở mọi vị trí cuộn, không bị cắt. Esc đóng (popover `auto` có light dismiss). Nút mở được Chromium gắn trạng thái `expanded` trong cây trợ năng (thử trên Chromium).

### Câu hỏi hay gặp

**H1. Vì sao `position: fixed` không còn bám viewport?**
Một ancestor có `transform`, `filter`, `perspective`, `contain: paint`, `will-change: transform`… đã thành containing block của nó. Hay gặp nhất: thư viện animation để lại `transform` trên wrapper của trang.
- *Hỏi dồn:* "Sửa sao khi không bỏ được `transform`?" → Render modal ra ngoài wrapper (portal vào `body`), hoặc dùng `<dialog>` với `showModal()` để lên top layer.

**H2. Kể những cách tạo stacking context không cần `z-index`.**
`opacity < 1`, `transform`, `filter`, `position: fixed`/`sticky`, `isolation: isolate`, `will-change: transform`, `contain: paint`, `container-type: inline-size`, `mix-blend-mode`.
- *Hỏi dồn:* "`isolation: isolate` để làm gì nếu nó không đổi gì về hình ảnh?" → Chính vì nó không có tác dụng phụ: tạo stacking context có chủ đích để nhốt `z-index` của một component, không đụng opacity hay transform.

**H3. Top layer khác `z-index` cực lớn thế nào?**
Top layer nằm ngoài cây stacking context, nên không ancestor nào nhốt được nó và không bị `overflow` của ancestor cắt. Thứ tự giữa các phần tử trong top layer theo thứ tự được đưa vào.
- *Hỏi dồn:* "Toast thông báo muốn nằm trên modal đang mở thì sao?" → Toast cũng phải vào top layer (ví dụ `popover="manual"`) và được mở *sau* modal 💭.

### Bẫy và đánh đổi

- `will-change: transform` đặt sẵn trong CSS để "tối ưu" đồng thời tạo stacking context và containing block: tác dụng phụ về layout.
- `container-type: inline-size` cũng tạo stacking context: bật container query cho card có thể làm menu bên trong bị che.
- Portal giải quyết z-index nhưng tách phần tử khỏi vị trí trong DOM: thứ tự Tab và thứ tự đọc không còn cạnh nút mở. Cần quản lý focus 💭.
- `overflow: hidden` cắt cả outline focus của con nằm sát mép: viền focus biến mất, có thể vi phạm 2.4.7 Focus Visible (AA) 💭.
- Một thang `z-index` dùng chung (token như `--z-dropdown`, `--z-sticky`) chỉ có ý nghĩa trong cùng stacking context. Không thay được hiểu biết về context 💭.

### Đọc sâu

- [MDN: Stacking context](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_positioned_layout/Stacking_context)
- [MDN: Containing block](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_display/Containing_block)
- [MDN: `popover`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/popover)

---

## 5. Layout: flexbox, grid, container queries, :has()

### Cốt lõi

MDN tóm lại khác biệt cơ bản: flexbox là layout **một chiều** (hàng *hoặc* cột), grid là layout **hai chiều** (hàng *và* cột cùng lúc). Cách nghĩ thứ hai: flexbox đi **từ nội dung ra** (kích thước nội dung quyết định mỗi item chiếm bao nhiêu), grid đi **từ layout vào** (vẽ lưới trước, đặt item vào sau). Dấu hiệu nên chuyển sang grid theo MDN: bạn đang tắt bớt độ "flex" của flexbox, ví dụ đặt `width` cố định cho item để thẳng hàng với hàng phía trên.

**Subgrid** (Baseline từ 09-2023) cho lưới con dùng track của lưới cha. Bài toán kinh điển: các card trong một hàng có tiêu đề dài ngắn khác nhau, muốn phần nút bấm thẳng hàng. Card là grid item, đặt `grid-template-rows: subgrid` và `grid-row: span 3`, các hàng bên trong card thẳng với card bên cạnh.

**Container queries** (Baseline từ 02-2023) cho component phản ứng theo kích thước **container** thay vì viewport. Một card nằm ở sidebar hẹp và ở vùng chính rộng tự đổi bố cục mà không cần biết mình ở đâu.
- `container-type: inline-size` áp layout, style và inline-size containment. Phần tử không lấy chiều rộng từ nội dung nữa.
- `container-type: size` áp size containment cả hai chiều: không có chiều cao từ ngữ cảnh hoặc khai báo rõ thì **sụp về 0**. Thử trên Chromium: `div` có `container-type: size` chứa một đoạn chữ cao 0px.
- Query áp cho **hậu duệ** của container, không áp cho chính container. Thử trên Chromium: `@container (min-width: 400px) { .self { … } }` không khớp lên chính `.self` dù nó rộng 500px.
- Đơn vị `cqi`, `cqw` là phần trăm kích thước container. Không có container hợp lệ thì quay về đơn vị small viewport (`svi`, `svw`…).

**`:has()`** (Baseline từ 12-2023) là "selector cha": `.card:has(img)` chọn card có ảnh, `form:has(:user-invalid)` chọn form có ô sai. Specificity lấy theo đối số cao nhất. Không lồng `:has()` trong `:has()`, không dùng pseudo-element bên trong. MDN khuyên tránh neo vào `body`, `:root` hay `*` và giới hạn bằng `>` hoặc `+`, vì mọi thay đổi DOM trong cây con rộng có thể buộc trình duyệt kiểm lại.

Layout có hệ quả a11y: `order`, `flex-direction: row-reverse`, grid placement chỉ đổi thứ tự **hiển thị**. Thử trên Chromium: hai link với `order: 2` và `order: 1` hiện "Một" trước "Hai", nhưng Tab vẫn đi "Hai" trước. WCAG 1.3.2 Meaningful Sequence (A) và 2.4.3 Focus Order (A) liên quan trực tiếp. Thuộc tính `reading-flow` để thứ tự đọc theo thứ tự hiển thị đang là thử nghiệm, chưa Baseline.

### Sơ đồ

```mermaid
flowchart TD
  Q["Cần layout gì?"] --> D{"Kiểm soát một chiều hay hai chiều?"}
  D -->|"Một chiều: thanh công cụ, hàng tag, căn giữa"| FX["Flexbox: nội dung quyết định kích thước"]
  D -->|"Hai chiều: khung trang, bảng card thẳng hàng"| GR["Grid: vẽ lưới trước, đặt item sau"]
  GR --> SG{"Phần bên trong item cần thẳng hàng với item bên cạnh?"}
  SG -->|"Có"| SUB["Subgrid"]
  Q --> R{"Đổi bố cục theo cái gì?"}
  R -->|"Theo màn hình: khung trang, điều hướng"| MQ["Media query"]
  R -->|"Theo chỗ component được đặt"| CQ["Container query, container-type inline-size"]
  R -->|"Theo nội dung bên trong"| HAS["has: card có ảnh, form có ô sai"]
  FX -. "order, row-reverse: thứ tự Tab vẫn theo DOM" .-> A11Y["Kiểm thứ tự đọc"]
  GR -. "grid placement: thứ tự Tab vẫn theo DOM" .-> A11Y
```

### Tình huống thực chiến

**Component `ProductCard` dùng ở 3 nơi: lưới 4 cột, sidebar 280px, modal so sánh. Hiện có 3 biến thể prop `variant` và 9 media query, và vẫn vỡ khi sidebar thu gọn.**

- **Đo.** DevTools, bật overlay Grid và Flex để thấy track và khoảng trống. Kéo kích thước vùng chứa (không phải viewport) bằng cách sửa `width` của sidebar trong Elements, ghi lại ở bề rộng nào card vỡ.
- **Khoanh vùng.** Media query phản ứng theo viewport, nhưng chỗ card nằm (sidebar thu gọn hay không) đổi độc lập với viewport. Ba biến thể prop thật ra là ba khoảng bề rộng của container.
- **Sửa.**

```css
.product-slot { container-type: inline-size; container-name: product; }

.product-card { display: grid; gap: 0.75rem; }

@container product (min-width: 420px) {
  .product-card { grid-template-columns: 8rem 1fr; }
}

.product-card:has(.badge-sale) { border-color: var(--color-sale); }
```

  `container-type` đặt trên **wrapper** chứ không đặt lên chính card, vì card không query được chính nó. Bỏ prop `variant`. Đặt tên container để query không vô tình bắt nhầm container gần hơn.
- **Kiểm lại.** Kéo sidebar từ 200px tới 600px, card chuyển bố cục đúng ngưỡng 420px. Kiểm container mới không làm menu bên trong card bị che (vì `container-type` tạo stacking context, xem mục 4). Kiểm thứ tự Tab trong card không đổi giữa các bố cục.

### Câu hỏi hay gặp

**H1. Flexbox hay grid cho khung trang có header, sidebar, nội dung, footer?**
Grid: hai chiều, đặt vùng bằng `grid-template-areas`. Bên trong header, thanh điều hướng một hàng thì flexbox. Hai cái kết hợp, không loại trừ nhau.
- *Hỏi dồn:* "Dùng `grid-template-areas` đổi chỗ sidebar sang phải trên mobile có vấn đề gì?" → Thứ tự hiển thị lệch với thứ tự DOM, nên thứ tự Tab và thứ tự đọc lệch (1.3.2, 2.4.3). Chỉ đổi chỗ khi thứ tự không mang nghĩa, hoặc đổi luôn thứ tự DOM.

**H2. Container query có thay được media query không?**
Không hoàn toàn. Component thì dùng container query. Khung trang, thứ tự điều hướng, `prefers-reduced-motion`, `prefers-color-scheme` vẫn là media query vì chúng gắn với thiết bị và người dùng.
- *Hỏi dồn:* "Vì sao không có `container-type: size` cho mọi thứ?" → Size containment cả hai chiều làm phần tử mất chiều cao từ nội dung, sụp về 0 nếu không có chiều cao từ ngữ cảnh.

**H3. `:has()` có chậm không?**
Có thể, khi neo rộng (`body:has(…)`) với đối số không giới hạn, vì mỗi thay đổi DOM trong cây con có thể buộc kiểm lại. MDN khuyên neo vào container cụ thể và giới hạn bằng `>` hoặc `+`.
- *Hỏi dồn:* "Dùng `:has()` để khóa cuộn trang khi modal mở được không?" → `html:has(dialog[open])` là cách phổ biến. Đó là một selector neo vào gốc, nên đo bằng Performance panel trên trang có DOM lớn trước khi chọn 💭.

### Bẫy và đánh đổi

- `order`, `row-reverse`, `grid-auto-flow: dense` tạo lệch thứ tự hiển thị với thứ tự Tab.
- Flex item có `min-width: auto` mặc định nên không co nhỏ hơn nội dung (chuỗi dài, bảng): thêm `min-width: 0` khi item cần co 💭.
- Container query lồng nhau: query khớp container *gần nhất* có kiểu phù hợp. Đặt tên để chắc chắn.
- `container-type` tạo stacking context: tác dụng phụ với `z-index` bên trong.
- `:has()` trong selector không được hỗ trợ làm hỏng cả rule, trừ khi đặt trong `:is()`/`:where()` (danh sách "forgiving").

### Đọc sâu

- [MDN: Quan hệ của grid với các phương pháp layout khác](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout/Relationship_of_grid_layout_with_other_layout_methods)
- [MDN: Container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries)
- [MDN: `:has()`](https://developer.mozilla.org/en-US/docs/Web/CSS/:has)

---

## 6. Responsive: viewport units, clamp, reflow

### Cốt lõi

Trên mobile, thanh địa chỉ và thanh công cụ co giãn khi cuộn. `100vh` không đổi theo chúng: `vh` tương đương `lvh` (viewport lớn, khi thanh công cụ thu lại), nên phần tử `100vh` tràn khỏi màn hình lúc mới tải. Bộ đơn vị mới (Chrome 108, Firefox 101, Safari 15.4):
- `svh` (small viewport): như khi thanh công cụ đang hiện. Ổn định.
- `lvh` (large viewport): như khi thanh công cụ thu lại. Ổn định.
- `dvh` (dynamic viewport): đổi theo trạng thái thanh công cụ, nằm giữa `svh` và `lvh`. web.dev ghi rằng giá trị này không cập nhật ở 60fps mà được điều tiết, và có trình duyệt bỏ qua cập nhật tùy cử chỉ.

**`clamp(min, ưu tiên, max)`** cho cỡ chữ "lỏng" theo bề rộng. Bẫy a11y: chữ tính hoàn toàn bằng `vw` không lớn lên khi người dùng zoom chữ. MDN khuyên khi dùng `clamp()` cho cỡ chữ thì giá trị max là đơn vị tương đối và không nhỏ hơn hai lần min, ví dụ `clamp(1rem, 2.5vw, 2rem)`, để chữ phóng được ít nhất 200% khi zoom. Liên quan WCAG 1.4.4 Resize Text (AA: phóng chữ tới 200% không mất nội dung).

**Reflow** (WCAG 1.4.10, AA): nội dung phải dùng được ở bề rộng tương đương 320 CSS px mà không cần cuộn hai chiều (trừ bảng, bản đồ… cần bố cục hai chiều). Zoom 400% trên màn hình 1280px rơi đúng vào mức đó, nên kiểm reflow là zoom trình duyệt lên 400% 💭. **Text Spacing** (1.4.12, AA): người dùng tăng line-height lên 1.5 lần cỡ chữ, khoảng cách đoạn 2 lần, letter-spacing 0.12 lần, word-spacing 0.16 lần mà không mất nội dung. Hộp có chiều cao cố định cộng `overflow: hidden` là thứ hay vỡ.

### Sơ đồ

```mermaid
stateDiagram-v2
  [*] --> ThanhHien: tải trang
  ThanhHien --> ThanhThu: cuộn xuống
  ThanhThu --> ThanhHien: cuộn lên
  note right of ThanhHien
    svh bằng chiều cao nhìn thấy
    dvh bằng svh
    vh và lvh lớn hơn phần nhìn thấy, tràn
  end note
  note right of ThanhThu
    lvh bằng chiều cao nhìn thấy
    dvh bằng lvh
    svh nhỏ hơn, hở một khoảng
  end note
```

```mermaid
flowchart LR
  Z["Người dùng zoom hoặc tăng cỡ chữ"] --> V{"Cỡ chữ tính bằng gì?"}
  V -->|"Chỉ vw"| BAD["Không lớn theo zoom chữ: rủi ro 1.4.4"]
  V -->|"rem"| OK1["Theo cỡ chữ người dùng chọn"]
  V -->|"clamp với min, max bằng rem, max không nhỏ hơn 2 lần min"| OK2["Lỏng theo bề rộng, vẫn phóng được 200 phần trăm"]
```

### Tình huống thực chiến

**Màn hình checkout trên mobile: nút "Thanh toán" dính đáy nằm dưới thanh công cụ của Safari lúc mới mở. Zoom 200% trên desktop thì tiêu đề không lớn thêm.**

- **Đo.** Mở trên máy thật (iOS Safari, Chrome Android) hoặc Remote Debugging. Đo `window.innerHeight` so với `document.documentElement.clientHeight` và chiều cao của khối `100vh`. Trên desktop, zoom 200% và đặt cỡ chữ mặc định trình duyệt lên "Very large", chụp so sánh.
- **Khoanh vùng.** Khối checkout cao `100vh` nên lúc thanh công cụ hiện, đáy khối (chứa nút) nằm dưới phần nhìn thấy. Tiêu đề dùng `font-size: 4vw`.
- **Sửa.**

```css
.checkout {
  min-height: 100svh;            /* luôn vừa phần nhìn thấy nhỏ nhất */
}
.checkout h1 {
  font-size: clamp(1.5rem, 1rem + 2vw, 3rem); /* max = 2 lần min, theo rem */
}
```

  Chọn `svh` thay vì `dvh` để nút không nhảy khi cuộn 💭. Nếu cần chiều cao bám chính xác phần nhìn thấy (trình phát video toàn màn hình), dùng `dvh` và chấp nhận thay đổi layout khi thanh công cụ co giãn.
- **Kiểm lại.** Mở trên máy thật: nút nhìn thấy ngay khi tải. Zoom 200% và đổi cỡ chữ mặc định: tiêu đề lớn theo. Zoom 400% ở cửa sổ 1280px: không cuộn ngang (1.4.10). Chạy bookmarklet Text Spacing (áp các giá trị 1.4.12) không bị cắt chữ.

### Câu hỏi hay gặp

**H1. `svh`, `lvh`, `dvh` khác nhau thế nào? `vh` là cái nào?**
Small viewport là lúc thanh công cụ hiện, large là lúc thu lại, dynamic đổi theo trạng thái hiện tại. `vh` tương đương `lvh`, nên `100vh` tràn khi thanh công cụ đang hiện.
- *Hỏi dồn:* "Sao không dùng `dvh` cho mọi thứ?" → Nó đổi khi người dùng cuộn, nên phần tử phụ thuộc nó đổi kích thước, đẩy nội dung khác. Dùng cho thứ thật sự cần bám chiều cao nhìn thấy.

**H2. Viết cỡ chữ lỏng thế nào cho an toàn với zoom?**
`clamp()` với min và max bằng `rem`, phần giữa có thành phần `rem` cộng `vw`, max không nhỏ hơn hai lần min (MDN).
- *Hỏi dồn:* "Vì sao `rem` mà không phải `px`?" → `rem` theo cỡ chữ gốc, mà cỡ chữ gốc theo thiết lập cỡ chữ của người dùng trong trình duyệt. `px` bỏ qua thiết lập đó (zoom trang vẫn phóng `px`, nhưng chỉnh cỡ chữ mặc định thì không) 💭.

**H3. Kiểm 1.4.10 Reflow thế nào?**
Đặt bề rộng tương đương 320 CSS px (zoom 400% ở cửa sổ 1280px, hoặc thu cửa sổ), kiểm không cần cuộn ngang để đọc nội dung dạng dòng. Bảng dữ liệu, bản đồ được miễn.
- *Hỏi dồn:* "Thanh điều hướng 8 mục ở 320px?" → Thu thành nút menu. Nút đó phải có accessible name, có `aria-expanded`, và nhận bàn phím.

### Bẫy và đánh đổi

- `height: 100vh` cố định thay vì `min-height`: nội dung dài bị cắt khi tăng cỡ chữ.
- Chiều cao cố định cộng `overflow: hidden` trên hộp chữ: vỡ 1.4.12 Text Spacing.
- Chặn zoom bằng `maximum-scale=1` hoặc `user-scalable=no` trong meta viewport: cản người cần phóng to 💭.
- Media query theo `px` cứng cho mọi thứ: khi người dùng tăng cỡ chữ, ngưỡng không dịch theo. Một số team đặt breakpoint bằng `em` vì lý do này 💭.
- `dvh` làm layout đổi khi cuộn, có thể góp vào layout shift.

### Đọc sâu

- [web.dev: The large, small, and dynamic viewport units](https://web.dev/blog/viewport-units)
- [MDN: `clamp()`, mục Accessibility](https://developer.mozilla.org/en-US/docs/Web/CSS/clamp)
- [WCAG 2.2: 1.4.10 Reflow](https://www.w3.org/TR/WCAG22/#reflow)

---

## 7. Kiến trúc CSS ở quy mô lớn

### Cốt lõi

CSS có một namespace toàn cục và một cascade toàn cục. Ở quy mô hàng trăm dev, ba vấn đề lặp lại: **va chạm tên** (hai team cùng viết `.card`), **xung đột ưu tiên** (ai thắng phụ thuộc thứ tự file và specificity), và **CSS chết** (không ai dám xóa vì không biết còn dùng không). Các trường phái trả lời khác nhau:

- **CSS Modules**: theo định nghĩa của dự án, mỗi file CSS có class name và animation name **phạm vi cục bộ mặc định**. Build sinh tên duy nhất. Giải va chạm tên và CSS chết (xóa component là xóa file CSS). Không tự giải xung đột ưu tiên khi ghi đè giữa các module.
- **Utility-first** (Tailwind): class nhỏ, một việc. Tailwind v4 (phát hành 22-01-2025) cấu hình bằng CSS qua `@theme`, đưa design token thành CSS custom property, và tự tổ chức output bằng cascade layer `theme, base, components, utilities`. Lợi thế: CSS gần như không tăng theo số component, ít quyết định đặt tên. Chi phí: markup dài, cần quy ước trích component, và dễ trôi khỏi token nếu dùng giá trị tùy ý.
- **CSS-in-JS runtime** (chèn thẻ `<style>` lúc chạy): tài liệu React (trang `useInsertionEffect`) **không khuyên** cách này, vì hai lý do: chèn lúc runtime buộc trình duyệt tính lại style thường xuyên hơn nhiều, và có thể rất chậm nếu chèn sai thời điểm trong vòng đời React. React khuyên nếu dùng CSS-in-JS thì kết hợp file CSS cho style tĩnh và inline style cho style động. Hướng thay thế phổ biến là **zero-runtime**: viết bằng TypeScript, build ra CSS tĩnh (vanilla-extract tự mô tả "Zero-runtime Stylesheets in TypeScript", mọi style sinh lúc build).
- **Design token**: giá trị thiết kế có tên (`color.primary`, `space.4`) là nguồn chung cho Figma, web, mobile. Nhóm W3C Design Tokens Community Group có định dạng JSON: token là object có `$value`, kiểu ở `$type`, alias bằng `{group.token}`, khuyến nghị đuôi `.tokens` hoặc `.tokens.json`. Bản đã công bố là 2025.10. Ở web, token thường được xuất thành CSS custom property.

Lớp theme thật sự nằm ở **custom property**: đổi `--color-surface` trên `[data-theme="dark"]` là đổi cả ứng dụng mà không cần build lại. `@property` (Baseline 2024) đăng ký kiểu cho custom property, nhờ đó trình duyệt nội suy được nó trong animation và transition.

### Sơ đồ

```mermaid
flowchart TD
  TOK["Design token JSON: value, type, alias"] --> BUILD["Công cụ build token"]
  BUILD --> CP["CSS custom properties: color, space, radius, z"]
  BUILD --> NATIVE["iOS, Android"]
  CP --> L1["layer base: reset, typography"]
  CP --> L2["layer components: CSS Modules hoặc trích từ utility"]
  CP --> L3["layer utilities"]
  L1 --> APP["Ứng dụng"]
  L2 --> APP
  L3 --> APP
  TH["data-theme dark: đổi giá trị custom property"] -.-> CP
  RT["CSS-in-JS runtime: chèn style lúc chạy"] -. "React không khuyên: tính lại style nhiều, chậm nếu sai thời điểm" .-> APP
```

### Tình huống thực chiến

**App lớn dùng CSS-in-JS runtime. Profile thấy "Recalculate Style" dài trên mỗi lần mở danh sách. Đang chuyển sang React Server Components và thư viện style đòi thêm cấu hình riêng.**

- **Đo.** Chrome DevTools Performance: ghi thao tác mở danh sách, xem tổng thời gian "Recalculate Style" và số lần. Trong Elements, đếm thẻ `<style>` được chèn sau khi tải. Đo INP bằng RUM hoặc extension Web Vitals.
- **Khoanh vùng.** Mỗi component với prop động sinh một class mới, thư viện chèn rule mới vào `<style>` lúc render. Mỗi lần chèn làm style của trang bị tính lại. Với RSC: styled-components (bản 7 prerelease) ghi "registry is required for server component styles", tức cần cấu hình thêm để style chạy với Server Components.
- **Sửa.** Chuyển dần, theo đúng khuyến nghị của React:
  1. Đưa token thành CSS custom property, theme đổi bằng attribute.
  2. Style tĩnh chuyển sang CSS Modules (hoặc thư viện zero-runtime), bắt đầu từ component lá được dùng nhiều nhất.
  3. Giá trị thật sự động (tọa độ kéo-thả, phần trăm tiến độ) truyền bằng custom property inline: `style={{ "--progress": `${p}%` }}`, CSS đọc `var(--progress)`. Không sinh class mới.
  4. Tất cả nằm trong thứ tự layer đã định (mục 3).
- **Kiểm lại.** Ghi lại Performance cùng thao tác: số thẻ `<style>` không tăng sau khi tải, thời gian Recalculate Style giảm. So INP p75 trước và sau trên RUM. Kích thước CSS tải về có thể tăng, đổi lại JS giảm, nên đo cả hai 💭.

### Câu hỏi hay gặp

**H1. CSS Modules, Tailwind, CSS-in-JS: chọn thế nào?**
Tiêu chí: chi phí runtime, tương thích Server Components, khả năng xóa CSS chết, đường đi của token, đội ngũ quen gì. Runtime CSS-in-JS bị chính React không khuyên. CSS Modules và utility-first đều ra CSS tĩnh. Chọn giữa hai cái là chọn giữa "đặt tên và file riêng" và "class trong markup" 💭.
- *Hỏi dồn:* "Tailwind có làm HTML phình không?" → Có, markup dài hơn. Đổi lại CSS gần như không tăng theo số trang, và gzip/brotli nén tốt chuỗi lặp. Cái giá thật là đọc code và rủi ro trôi khỏi token 💭.

**H2. Design token khác biến Sass thế nào?**
Biến Sass mất đi sau khi build và chỉ sống trong CSS. Token là dữ liệu độc lập nền tảng (JSON theo định dạng DTCG), được build ra CSS custom property, Swift, Kotlin… CSS custom property sống lúc runtime, đổi theme không cần build lại.
- *Hỏi dồn:* "Tổ chức tầng token?" → Thường có tầng gốc (bảng màu `blue.600`) và tầng ngữ nghĩa (`color.action.primary` alias tới `{blue.600}`). Component chỉ dùng tầng ngữ nghĩa, để đổi theme là đổi alias 💭.

**H3. Giá trị động trong CSS Modules xử lý thế nào?**
Custom property inline: `style={{ "--x": value }}`, CSS dùng `var(--x)`. Không sinh class mới, không chèn rule mới.
- *Hỏi dồn:* "Animate custom property mượt được không?" → Phải đăng ký kiểu bằng `@property` (`syntax: "<percentage>"`). Chưa đăng ký thì trình duyệt không biết kiểu, không nội suy được.

### Bẫy và đánh đổi

- CSS Modules không chặn ghi đè leo thang specificity giữa module: vẫn cần layer.
- Utility với giá trị tùy ý (`mt-[13px]`) phá design token: cần lint hoặc review 💭.
- Thứ tự CSS khi code splitting: chunk tải sau thắng nếu cùng specificity và cùng layer. Khai báo thứ tự layer ở đầu để không phụ thuộc thứ tự tải.
- Token đổi tên là breaking change cho mọi nền tảng: cần version và changelog như một package 💭.
- Theme tối không chỉ là đảo màu: phải kiểm lại contrast cho từng cặp màu chữ và nền (mục 10).

### Đọc sâu

- [react.dev: `useInsertionEffect`, mục CSS-in-JS](https://react.dev/reference/react/useInsertionEffect)
- [Tailwind CSS v4.0](https://tailwindcss.com/blog/tailwindcss-v4)
- [Design Tokens Format Module 2025.10](https://www.designtokens.org/TR/2025.10/format/)

---

## 8. Hiệu năng render và animation

### Cốt lõi

Mỗi khung hình có thể đi qua style → layout → paint → composite. Đổi thuộc tính hình học (`width`, `top`, `margin`) kéo theo layout lại. Đổi màu, bóng kéo theo paint lại. web.dev khuyên tránh thuộc tính kích hoạt layout hoặc paint trừ khi thật cần, và giới hạn animation vào `transform` và `opacity` để ở lại giai đoạn compositing.

**Containment** cho trình duyệt biết một cây con độc lập, để giới hạn phạm vi tính toán:
- `contain: layout`: layout bên trong không ảnh hưởng bên ngoài và ngược lại.
- `contain: paint`: con không vẽ ra ngoài biên, hộp nằm ngoài màn hình thì không cần vẽ con.
- `contain: size` / `inline-size`: kích thước tính được mà không cần nhìn con.
- `contain: style`: counter và quote không thoát ra ngoài.
- `contain: content` = `layout paint style`. `contain: strict` = cả bốn.

**`content-visibility: auto`** (Baseline từ 09-2024) áp layout, style, paint containment, và khi phần tử không liên quan tới người dùng (ví dụ nằm ngoài màn hình) thì **bỏ qua render** nội dung bên trong. Cần đi kèm `contain-intrinsic-size` để giữ chỗ, vì nội dung bị bỏ qua không có kích thước thật. Từ khóa `auto` trong `contain-intrinsic-size: auto 500px` cho phép nhớ kích thước đã render. MDN nêu rõ: với `auto`, nội dung ngoài màn hình **vẫn trong DOM và cây trợ năng**, vẫn tìm thấy bằng find-in-page, vẫn Tab tới được. Còn `content-visibility: hidden` thì giống `display: none` về mặt này.

**`will-change`** là phương án cuối. MDN cảnh báo: không dùng để đón đầu vấn đề, không áp cho quá nhiều phần tử vì tốn bộ nhớ và có thể làm chậm hơn, nên bật bằng script trước khi đổi và tắt sau khi xong.

**Chuyển động và người dùng:** `prefers-reduced-motion: reduce` khớp khi người dùng bật giảm chuyển động trong hệ điều hành (Windows, macOS, iOS, Android đều có). Chuyển động lớn (phóng to, lia khung) có thể gây khó chịu cho người có rối loạn tiền đình. WCAG liên quan: 2.2.2 Pause, Stop, Hide (A: nội dung tự chuyển động, nhấp nháy, cuộn phải có cách dừng, tạm ngưng hoặc ẩn), 2.3.3 Animation from Interactions (AAA: tắt được animation do tương tác gây ra).

### Sơ đồ

```mermaid
flowchart LR
  JS["JS hoặc đổi style"] --> S["Style"]
  S --> L["Layout"]
  L --> P["Paint"]
  P --> C["Composite"]
  W["width, top, margin"] -->|"chạy cả chuỗi"| L
  CO["color, box-shadow"] -->|"bỏ layout"| P
  TO["transform, opacity"] -->|"chỉ ghép lớp"| C
  CV["content-visibility auto ngoài màn hình"] -. "bỏ qua layout và paint của cây con" .-> L
```

### Tình huống thực chiến

**Trang tài liệu dài 3000 mục, mở chậm, cuộn giật. Accordion animate `height`.**

- **Đo.** Chrome DevTools Performance, ghi lúc tải và lúc cuộn. Xem thời gian "Layout" và "Paint" trong khung đầu, và khung bị đánh dấu dài khi mở accordion. Bật Rendering → "Paint flashing" để thấy vùng vẽ lại.
- **Khoanh vùng.** Lần layout đầu xử lý toàn bộ 3000 mục dù chỉ vài mục nhìn thấy. Accordion animate `height` nên mỗi khung là một lần layout cả trang bên dưới.
- **Sửa.**

```css
.doc-section {
  content-visibility: auto;
  contain-intrinsic-size: auto 600px; /* chỗ giữ, nhớ kích thước thật khi đã render */
}

.accordion-panel {
  transition: opacity 200ms, transform 200ms;
}
@media (prefers-reduced-motion: reduce) {
  .accordion-panel { transition: none; }
}
```

  Chuyển hiệu ứng mở sang `opacity` cộng `transform`. Nếu buộc phải animate chiều cao thì giới hạn trong một vùng có `contain: layout` 💭. Thử trên Chromium với giả lập `reducedMotion: 'reduce'`: `transition` thành `none 0s`.
- **Kiểm lại.** Ghi Performance lại, so thời gian Layout lần đầu. Kiểm thanh cuộn không nhảy nhiều (nếu nhảy, chỉnh `contain-intrinsic-size` gần kích thước thật hơn). Kiểm find-in-page vẫn tìm được chữ ở mục chưa render, Tab vẫn tới được link trong mục xa. Bật giảm chuyển động trong hệ điều hành, accordion mở không có chuyển động.

### Câu hỏi hay gặp

**H1. Vì sao animate `transform` rẻ hơn `left`?**
`left` đổi hình học, kéo theo layout và paint mỗi khung. `transform` không đổi layout của phần tử khác, nên có thể chỉ cần bước composite.
- *Hỏi dồn:* "Thêm `will-change: transform` cho mọi phần tử động?" → Không. MDN gọi nó là phương án cuối, dùng quá nhiều tốn bộ nhớ và có thể chậm hơn. Nó còn tạo stacking context và containing block (mục 4).

**H2. `content-visibility: auto` có làm hại accessibility không?**
Với `auto`: MDN nói nội dung ngoài màn hình vẫn trong DOM và cây trợ năng, vẫn tìm thấy và Tab tới được. Với `hidden` thì giống `display: none`.
- *Hỏi dồn:* "Rủi ro khác?" → Thanh cuộn nhảy khi kích thước giữ chỗ khác xa kích thước thật. Dùng `contain-intrinsic-size: auto <ước lượng>`.

**H3. `prefers-reduced-motion` là "tắt hết animation"?**
Không nhất thiết. "Reduce" là giảm chuyển động không cần thiết: thay trượt và phóng bằng mờ dần, bỏ parallax, bỏ tự cuộn. Phản hồi trạng thái (nút đổi màu) vẫn nên có 💭.
- *Hỏi dồn:* "Animation chạy bằng JS?" → Đọc `matchMedia("(prefers-reduced-motion: reduce)")` và nghe sự kiện `change` của nó.

### Bẫy và đánh đổi

- `contain: paint` cắt con tràn ra ngoài: tooltip, outline focus bị cắt.
- `content-visibility: auto` không có `contain-intrinsic-size`: phần tử ngoài màn hình cao 0, thanh cuộn nhảy liên tục.
- `content-visibility: auto` làm phần tử thành containing block cho con `fixed`/`absolute` (MDN): tác dụng phụ với popup bên trong.
- Carousel tự chạy không có nút dừng: vi phạm 2.2.2 (A).
- Virtualization (chỉ render phần nhìn thấy) mạnh hơn `content-visibility` về bộ nhớ, nhưng gỡ DOM ngoài màn hình: mất find-in-page và có thể mất ngữ cảnh với trình đọc màn hình 💭.

### Đọc sâu

- [MDN: `content-visibility`](https://developer.mozilla.org/en-US/docs/Web/CSS/content-visibility)
- [web.dev: Animations guide](https://web.dev/articles/animations-guide)
- [MDN: `prefers-reduced-motion`](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)

---

## 9. WCAG 2.2, accessible name và ARIA

### Cốt lõi

**WCAG 2.2** có ba mức A, AA, AAA. Đạt AA nghĩa là thỏa **mọi** tiêu chí A và AA (hoặc có phiên bản thay thế đạt AA). AA là mức hợp đồng và luật hay đòi. Ví dụ ở EU, Đạo luật Trợ năng châu Âu (European Accessibility Act, Directive 2019/882) áp dụng từ 28-06-2025 cho các dịch vụ gồm thương mại điện tử, ngân hàng, sách điện tử. axe-core có tag `EN-301-549` cho các rule thuộc tiêu chuẩn châu Âu tương ứng.

Tiêu chí **mới ở 2.2**: 2.4.11 Focus Not Obscured (Minimum) (AA), 2.4.12 (AAA), 2.4.13 Focus Appearance (AAA), 2.5.7 Dragging Movements (AA), 2.5.8 Target Size (Minimum) (AA), 3.2.6 Consistent Help (A), 3.3.7 Redundant Entry (A), 3.3.8 Accessible Authentication (Minimum) (AA), 3.3.9 (AAA). WCAG 2.2 **bỏ** 4.1.1 Parsing.

Một thước đo thực tế: báo cáo WebAIM Million 2026 (dữ liệu 02-2026, một triệu trang chủ) phát hiện lỗi WCAG 2 tự động trên 95,9% trang. Lỗi phổ biến nhất: contrast chữ thấp (83,9% trang), thiếu alt (53,1%), thiếu label form (51%), link rỗng (46,3%), nút rỗng (30,6%).

**Accessible name** là cái trình đọc màn hình đọc và phần mềm điều khiển giọng nói khớp lệnh. Thứ tự tính (spec accname, rút gọn):
1. Phần tử ẩn thì tên rỗng (trừ khi được trỏ tới qua `aria-labelledby`).
2. `aria-labelledby`: ghép chữ của các phần tử được trỏ tới.
3. `aria-label`.
4. Nhãn gốc của ngôn ngữ: `<label>`, `alt`, `<caption>`, `<legend>`.
5. Tên từ nội dung (với role cho phép: button, link, heading…).
6. Thuộc tính tooltip (`title`), chỉ khi các bước trên không cho gì.

Thử trên Chromium: `<button aria-labelledby="l1" aria-label="bị bỏ qua">Y</button>` có tên là chữ của `#l1`. `<button aria-label="Đóng hộp thoại">X</button>` có tên "Đóng hộp thoại", chữ "X" bị bỏ. `<input title="Chỉ có title">` lấy title làm tên. Nút chỉ có SVG `aria-hidden` cộng `<span>` ẩn bằng class visually-hidden có tên là chữ trong span.

**WCAG 2.5.3 Label in Name** (A): tên truy cập được phải chứa chữ của nhãn nhìn thấy, tốt nhất là đứng đầu. Nút hiện "Tìm" mà `aria-label="Tra cứu sản phẩm"` thì người dùng nói "bấm Tìm" không khớp.

**ARIA**: tài liệu "Using ARIA" của W3C (nay là Discontinued Draft từ 02-2026, giữ lại các luật vì lý do lịch sử, trỏ người đọc sang APG) nêu **luật đầu tiên**: nếu có phần tử hoặc thuộc tính HTML gốc với ngữ nghĩa và hành vi bạn cần, hãy dùng nó, thay vì dùng lại một phần tử khác rồi thêm role, state, property ARIA. Các luật tiếp: đừng đổi ngữ nghĩa gốc trừ khi thật cần; mọi control ARIA tương tác phải dùng được bằng bàn phím; không đặt `role="presentation"` hay `aria-hidden="true"` lên phần tử focus được. APG viết thẳng: khác với phần tử input của HTML, role ARIA **không** khiến trình duyệt cấp hành vi bàn phím hay style.

Thử trên Chromium: `<button>` nhận cả Enter lẫn Space (2 lần `click`). `<div role="button" tabindex="0" onclick>` nhận 0 lần với cả hai phím. Role chỉ là lời hứa, hành vi phải tự viết. WebAIM Million 2026: trang có ARIA trung bình 59,1 lỗi, trang không có là 42. Đây là tương quan, không chứng minh ARIA gây lỗi, nhưng khớp với cảnh báo "No ARIA is better than bad ARIA" của APG.

### Sơ đồ

```mermaid
flowchart TD
  E["Phần tử cần tên"] --> H{"Bị ẩn: display none, visibility hidden, aria-hidden, inert?"}
  H -->|"Có, và không được labelledby trỏ tới"| EMPTY["Tên rỗng, không có trong cây"]
  H -->|"Không"| LB{"Có aria-labelledby?"}
  LB -->|"Có"| N1["Ghép chữ các phần tử được trỏ, kể cả phần tử ẩn"]
  LB -->|"Không"| AL{"Có aria-label?"}
  AL -->|"Có"| N2["Dùng aria-label, bỏ qua chữ bên trong"]
  AL -->|"Không"| NAT{"Có nhãn gốc: label, alt, legend, caption?"}
  NAT -->|"Có"| N3["Dùng nhãn gốc"]
  NAT -->|"Không"| CT{"Role lấy tên từ nội dung: button, link, heading?"}
  CT -->|"Có"| N4["Chữ bên trong, kể cả chữ visually-hidden"]
  CT -->|"Không"| T{"Có title hoặc placeholder?"}
  T -->|"Có"| N5["Dùng làm tên dự phòng"]
  T -->|"Không"| NONE["Không có tên: lỗi 4.1.2"]
```

### Tình huống thực chiến

**Thư viện component nội bộ có `IconButton`, `Select` tự làm bằng `div`, `Tooltip`. Đợt kiểm thử theo hợp đồng báo hàng chục lỗi 4.1.2 Name, Role, Value (A) và 2.5.3.**

- **Đo.** Chạy axe trên Storybook của thư viện (mỗi story một trang). Rồi kiểm tay: panel Accessibility của DevTools xem role và name của từng control. Dùng NVDA hoặc VoiceOver duyệt một màn hình mẫu.
- **Khoanh vùng.**
  - `IconButton` chỉ chứa SVG: không có tên.
  - `Select` là `div` có `role="listbox"` nhưng không nhận phím mũi tên, không có `aria-activedescendant`, không có tên.
  - Nút "Lưu" có `aria-label="Lưu thay đổi hồ sơ người dùng"`: tên không bắt đầu bằng chữ nhìn thấy (2.5.3).
- **Sửa.**

```html
<!-- IconButton: tên từ chữ ẩn bằng CSS, SVG không bị đọc -->
<button type="button">
  <svg aria-hidden="true" focusable="false">…</svg>
  <span class="visually-hidden">Xóa</span>
</button>

<!-- Select: dùng phần tử gốc trước khi tự làm -->
<label for="tinh">Tỉnh</label>
<select id="tinh">…</select>
```

```css
.visually-hidden {
  position: absolute; width: 1px; height: 1px; overflow: hidden;
  clip-path: inset(50%); white-space: nowrap;
}
```

  Với `Select`: luật đầu tiên của ARIA, dùng `<select>` gốc. Chỉ tự làm khi có yêu cầu mà `<select>` không đáp ứng, và khi đó theo đúng pattern Listbox hoặc Combobox trong APG, kể cả phần bàn phím. Với nút "Lưu": bỏ `aria-label`, để chữ nhìn thấy làm tên. Nếu cần thêm ngữ cảnh thì dùng `aria-describedby`.
- **Kiểm lại.** axe hết `button-name`, `aria-input-field-name`. Panel Accessibility hiện đúng role và name. Thử phần mềm điều khiển giọng nói (Voice Control trên macOS, Voice Access trên Windows) nói "bấm Lưu" là trúng 💭.

### Câu hỏi hay gặp

**H1. Luật đầu tiên của ARIA là gì và vì sao?**
Có phần tử HTML gốc với ngữ nghĩa và hành vi cần thiết thì dùng nó. Vì ARIA chỉ đổi những gì công nghệ hỗ trợ *được báo*, không đổi hành vi: `role="button"` không cho Enter, Space, không cho focus, không submit form.
- *Hỏi dồn:* "Khi nào buộc phải dùng ARIA?" → Widget HTML không có sẵn (tabs, tree, combobox có gợi ý), trạng thái động (`aria-expanded`, `aria-current`, `aria-pressed`), quan hệ (`aria-controls`, `aria-describedby`), và live region.

**H2. `aria-label` và `aria-labelledby` khác gì, cái nào thắng?**
`aria-labelledby` thắng `aria-label`. `aria-labelledby` trỏ vào chữ có sẵn trên trang (dịch theo trang, đồng bộ với chữ nhìn thấy), còn `aria-label` là chuỗi riêng, dễ lệch với chữ nhìn thấy và bị bỏ sót khi dịch 💭.
- *Hỏi dồn:* "`aria-label` trên `div` thường có tác dụng không?" → Role `generic` nằm trong nhóm "Name prohibited" của WAI-ARIA 1.2: không được đặt tên. Tên dành cho control, landmark, và các role cho phép đặt tên.

**H3. Ẩn nội dung: `display: none`, `visibility: hidden`, `aria-hidden`, visually-hidden, `opacity: 0` khác nhau thế nào?**
Thử trên Chromium (cây trợ năng qua CDP):
- `display: none`, `visibility: hidden`: ẩn với cả mắt lẫn cây trợ năng.
- `aria-hidden="true"`: chỉ ẩn với cây trợ năng.
- Class visually-hidden: chỉ ẩn với mắt.
- `opacity: 0`: vô hình nhưng vẫn trong cây và vẫn nhận Tab, là cái bẫy.
- *Hỏi dồn:* "Đặt `aria-hidden` lên vùng chứa nút?" → Luật thứ tư: không đặt lên phần tử focus được. Nút vẫn nhận Tab nhưng không có tên, không có role. Muốn vô hiệu cả vùng thì dùng `inert`.

**H4. WCAG 2.2 thêm gì đáng chú ý với frontend?**
2.4.11 Focus Not Obscured (header dính không được che kín phần tử đang focus), 2.5.8 Target Size tối thiểu 24×24 CSS px (có ngoại lệ khoảng cách), 2.5.7 Dragging (mọi thao tác kéo phải làm được bằng một con trỏ không kéo), 3.3.8 Accessible Authentication, 3.3.7 Redundant Entry. Và bỏ 4.1.1 Parsing.
- *Hỏi dồn:* "Target 24px nghĩa là icon 16px là vi phạm?" → Không nhất thiết. Ngoại lệ Spacing: vòng tròn đường kính 24px đặt ở tâm target không giao target khác hoặc vòng tròn của target nhỏ khác thì đạt. Link trong câu văn được miễn (Inline).

### Bẫy và đánh đổi

- Thêm ARIA để "chắc ăn" (`role="button"` lên `<button>`, `aria-label` trùng chữ): thừa trong trường hợp tốt, sai trong trường hợp xấu.
- `aria-label` đè chữ nhìn thấy: vi phạm 2.5.3 nếu không chứa chữ đó.
- `title` làm tên chính: chỉ là dự phòng cuối, không hiện với người dùng bàn phím hay cảm ứng 💭.
- `alt=""` cho ảnh trang trí là đúng (thử trên Chromium: ảnh `alt=""` không xuất hiện trong cây). Thiếu hẳn `alt` thì trình đọc màn hình có thể đọc tên file.
- Đạt checklist WCAG không có nghĩa là dùng được. Kiểm với người dùng thật khi có thể 💭.

### Đọc sâu

- [WCAG 2.2](https://www.w3.org/TR/WCAG22/) và [What's New in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- [Accessible Name and Description Computation 1.2](https://www.w3.org/TR/accname-1.2/)
- [Using ARIA: các luật ARIA](https://www.w3.org/TR/using-aria/) · [APG: Read Me First](https://www.w3.org/WAI/ARIA/apg/practices/read-me-first/)

---

## 10. Bàn phím, focus, dialog và contrast

### Cốt lõi

**Bàn phím:** WCAG 2.1.1 Keyboard (A) yêu cầu mọi chức năng dùng được bằng bàn phím. 2.1.2 No Keyboard Trap (A) yêu cầu focus vào được thì ra được. 2.4.3 Focus Order (A): thứ tự focus giữ được ý nghĩa. 2.4.7 Focus Visible (AA): thấy được đang focus ở đâu. 2.4.11 (AA, mới ở 2.2): phần tử đang focus không bị nội dung do tác giả đặt (header dính, banner cookie) che **hoàn toàn**.

**Thứ tự Tab** theo DOM. `tabindex="0"` đưa phần tử vào thứ tự Tab tự nhiên. `tabindex="-1"` cho focus bằng script nhưng không nằm trong Tab. `tabindex` dương ép thứ tự riêng, gần như luôn làm hỏng thứ tự 💭. Widget phức hợp (tabs, menu, listbox, grid) dùng **roving tabindex** (một phần tử con `tabindex="0"`, các con khác `-1`, phím mũi tên di chuyển) hoặc `aria-activedescendant`: Tab vào widget một lần, mũi tên di chuyển bên trong. Đây là quy ước bàn phím của APG.

**Chỉ báo focus:** `:focus-visible` (Baseline từ 03-2022) để trình duyệt quyết định khi nào hiện viền: điều hướng bằng bàn phím hoặc focus bằng script thì hiện, click chuột lên nút thì thường không, ô nhập chữ thì có. MDN: đừng `outline: none` trên `:focus`, hãy style `:focus-visible`.

**Modal và vùng bất hoạt:** `<dialog>` mở bằng `showModal()` đưa dialog lên top layer, làm phần còn lại inert, Esc đóng và trả focus về phần tử đã mở. Thử trên Chromium: khi modal mở, cây trợ năng chỉ còn dialog và con của nó. Tab đi vòng giữa nút trong dialog và giao diện trình duyệt, không ra nội dung phía sau. Esc đóng xong, focus về nút "Mở". Thuộc tính **`inert`** (Baseline từ 04-2023) áp cùng hiệu ứng cho bất kỳ cây con nào: không click, không focus, không find-in-page, không chọn chữ, loại khỏi cây trợ năng. MDN lưu ý: inert không có dấu hiệu nhìn thấy, phải tự thể hiện vùng nào đang bất hoạt. Chi tiết `<dialog>` trong React (`useLayoutEffect`, `onClose`, `closedby`) và live region xem [react.md mục 10](react.md#10-accessibility-thông-báo-focus-dialog).

**Contrast:** 1.4.3 (AA): chữ thường tối thiểu 4.5:1, chữ lớn (từ 18pt, hoặc 14pt đậm) 3:1. 1.4.11 Non-text Contrast (AA): thành phần giao diện và đồ họa cần thiết (viền ô nhập, icon, chỉ báo focus) tối thiểu 3:1 với màu kề bên. 1.4.1 Use of Color (A): không truyền thông tin chỉ bằng màu.

### Sơ đồ

```mermaid
stateDiagram-v2
  [*] --> Trang
  Trang --> ModalMo: showModal
  state ModalMo {
    [*] --> PhanTuDau
    PhanTuDau --> PhanTuKe: Tab
    PhanTuKe --> PhanTuDau: Tab vòng qua giao diện trình duyệt
  }
  ModalMo --> Trang: Esc hoặc close, focus về nút mở
  note right of ModalMo
    Phần còn lại inert
    không click, không focus
    không có trong cây trợ năng
  end note
```

```mermaid
flowchart TD
  F["Phần tử nhận focus"] --> V{"Thấy được viền focus?"}
  V -->|"Không: outline none, bị overflow cắt"| F1["Lỗi 2.4.7"]
  V -->|"Có"| O{"Bị header dính hoặc banner che kín?"}
  O -->|"Có"| F2["Lỗi 2.4.11: thêm scroll-padding"]
  O -->|"Không"| C{"Viền đạt 3:1 với màu kề bên?"}
  C -->|"Không"| F3["Rủi ro 1.4.11"]
  C -->|"Có"| OK["Đạt"]
```

### Tình huống thực chiến

**Trang danh sách sản phẩm: người dùng bàn phím mất dấu focus khi Tab xuống, banner cookie che các link cuối trang, nút "Bỏ lọc" màu xám nhạt.**

- **Đo.**
  - Chỉ dùng bàn phím. Trong Console của DevTools, thêm Live Expression `document.activeElement` để thấy focus đang ở đâu khi không nhìn thấy viền.
  - Chạy axe (rule `color-contrast`). Kiểm contrast thành phần không phải chữ bằng color picker của DevTools (có hiển thị tỷ lệ contrast).
  - Dùng tab "Accessibility" hoặc Lighthouse để xem tổng quan.
- **Khoanh vùng.**
  - CSS reset có `*:focus { outline: none }`.
  - Header `position: sticky` cao 80px: khi Tab ngược lên, phần tử focus nằm khuất dưới header (2.4.11).
  - Banner cookie `position: fixed` ở đáy che kín link cuối.
  - Chữ nút "Bỏ lọc" là #A0A0A0 trên nền trắng, axe báo dưới 4.5:1.
- **Sửa.**

```css
:focus-visible {
  outline: 3px solid var(--color-focus);
  outline-offset: 2px;
}
html {
  scroll-padding-top: 88px;    /* trình duyệt cuộn phần tử focus ra khỏi vùng header dính */
  scroll-padding-bottom: 120px; /* chừa chỗ cho banner cookie */
}
```

  `scroll-padding` là kỹ thuật C43 mà tài liệu Understanding của 2.4.11 nêu là đủ cho tiêu chí này. Banner cookie còn có cách khác: làm thành modal hoặc đóng khi mất focus. Màu chữ nút lấy từ token đã kiểm contrast.
- **Kiểm lại.** Tab hết trang: luôn thấy viền focus, không phần tử nào khuất hoàn toàn dưới header hoặc banner. axe hết `color-contrast`. Kiểm viền focus đạt 3:1 trên cả nền sáng lẫn nền tối.

### Câu hỏi hay gặp

**H1. Tự làm tabs thì bàn phím hoạt động thế nào?**
Theo APG: Tab vào danh sách tab một lần (tab đang chọn có `tabindex="0"`, các tab khác `-1`), mũi tên trái phải chuyển tab (quay vòng ở hai đầu), Home/End về đầu cuối (tùy chọn), Tab tiếp theo rời danh sách tab. Role `tablist`, `tab`, `tabpanel`, cộng `aria-selected` và `aria-controls`.
- *Hỏi dồn:* "Sao không cho Tab qua từng tab?" → Được, nhưng trang có nhiều widget sẽ bắt người dùng nhấn Tab rất nhiều lần. Roving tabindex là quy ước chung nên người dùng trình đọc màn hình đã quen 💭.

**H2. Focus trap tự viết hay `<dialog>`/`inert`?**
`<dialog>` với `showModal()` cho sẵn inert phần còn lại, Esc, trả focus. Không có `<dialog>` (ví dụ drawer không phải modal chuẩn) thì đặt `inert` lên phần còn lại của trang thay vì tự chặn Tab bằng JS.
- *Hỏi dồn:* "`aria-modal="true"` có đủ không?" → Không. Nó chỉ báo cho công nghệ hỗ trợ, không chặn Tab, không chặn click. Thử trên Chromium với `<dialog>` modal thật thì phần còn lại bị loại khỏi cây trợ năng.

**H3. Popover khác dialog modal thế nào về a11y?**
Popover (Baseline từ 04-2024) lên top layer, có light dismiss với `popover="auto"`, nhưng không làm trang inert. Thử trên Chromium: khi popover mở, nút phía sau vẫn bấm được, Tab vẫn đi tiếp ra ngoài. Popover cũng không gán role widget nào, MDN khuyên dùng phần tử ngữ nghĩa hoặc role ARIA phù hợp và đặt popover gần nút mở trong DOM để thứ tự đọc khớp thứ tự focus.
- *Hỏi dồn:* "Menu thả xuống dùng popover được không?" → Được cho phần hiển thị và đóng. Phần bàn phím của pattern Menu (mũi tên, Esc, trả focus) vẫn phải tự làm hoặc dùng thư viện 💭.

**H4. Contrast 4.5:1 áp cho cái gì, không áp cho cái gì?**
Áp cho chữ và ảnh chứa chữ (chữ lớn chỉ cần 3:1). Thành phần giao diện và đồ họa cần thiết theo 1.4.11 cần 3:1. WCAG miễn cho chữ trang trí, logo, và control bị vô hiệu hóa.
- *Hỏi dồn:* "Chữ trên ảnh nền?" → Đo ở vùng contrast kém nhất. Thêm lớp phủ tối hoặc nền chữ để đảm bảo 💭.

### Bẫy và đánh đổi

- `outline: none` trong reset: phá 2.4.7 cho cả trang. Dùng `:focus-visible`.
- `tabindex` dương: thứ tự Tab không còn theo DOM, khó bảo trì.
- `tabindex="0"` lên mọi `div` cho "dễ Tab": thêm điểm dừng không có chức năng 💭.
- Cuộn mượt và header dính: phần tử focus có thể dừng ngay dưới header. `scroll-padding` chữa được.
- Đổi màu theme tối không kiểm contrast lại: cặp màu đạt ở theme sáng có thể trượt ở theme tối.
- `inert` không có dấu hiệu nhìn thấy: tự làm mờ hoặc phủ vùng bất hoạt.

### Đọc sâu

- [WAI-ARIA APG: Keyboard Interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/)
- [Understanding 2.4.11 Focus Not Obscured (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html)
- [MDN: `inert`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/inert)

---

## 11. Kiểm thử accessibility

### Cốt lõi

Kiểm thử a11y có ba tầng, không tầng nào thay được tầng khác:
1. **Tự động** (axe-core, Lighthouse, lint). README của axe-core ghi trung bình tìm được **57%** vấn đề WCAG một cách tự động, và cam kết "zero false positives" (không tính bug). Phần không chắc chắn được trả vào nhóm `incomplete`, cần người kiểm. Rule phủ WCAG 2.0, 2.1, 2.2 ở các mức A, AA, AAA, cộng best practice. Lighthouse tính điểm Accessibility là trung bình có trọng số của các audit chạy bằng axe, mỗi audit đỗ hoặc trượt (không có điểm một phần), và các audit thủ công không tính vào điểm. Nên điểm 100 không có nghĩa là trang dùng được.
2. **Thủ công có checklist**: chỉ dùng bàn phím, zoom 200% và 400%, Text Spacing, giảm chuyển động, chế độ tương phản cao, kiểm thứ tự đọc.
3. **Trình đọc màn hình và người dùng thật**: NVDA hoặc JAWS trên Windows, VoiceOver trên macOS và iOS, TalkBack trên Android. Các tổ hợp trình đọc màn hình và trình duyệt xử lý khác nhau, nên kiểm trên tổ hợp người dùng thật sự dùng 💭.

Cái máy **không** kiểm được: alt có đúng nghĩa không, thứ tự focus có hợp lý không, thông báo có quá lắm lời không, nhãn có dễ hiểu không, quy trình có làm được bằng bàn phím từ đầu tới cuối không.

### Sơ đồ

```mermaid
flowchart LR
  DEV["Viết code"] --> LINT["Lint: jsx-a11y, rule Rules of ARIA"]
  LINT --> UNIT["Test component: query theo role và name"]
  UNIT --> E2E["E2E với axe: AxeBuilder, tag wcag2a đến wcag22aa"]
  E2E --> CI{"Vi phạm mới?"}
  CI -->|"Có"| BLOCK["Chặn merge"]
  CI -->|"Không"| MAN["Kiểm thủ công theo checklist mỗi tính năng"]
  MAN --> SR["Screen reader trên tổ hợp chính, trước release lớn"]
  SR --> USER["Phản hồi người dùng thật, kênh báo lỗi a11y"]
  USER -.-> DEV
```

### Tình huống thực chiến

**Công ty phải đạt WCAG 2.2 AA theo hợp đồng. Lighthouse báo 100 nhưng đợt audit bên ngoài vẫn trả về 37 lỗi.**

- **Đo.** Phân loại 37 lỗi theo tiêu chí WCAG và theo "máy bắt được hay không". Chạy axe với đủ tag tương ứng AA của 2.2 (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) trên các trang chính, ở **nhiều trạng thái** (menu mở, modal mở, form lỗi), không chỉ lúc mới tải.
- **Khoanh vùng.** Lighthouse ở chế độ mặc định chỉ kiểm trang sau khi tải xong, và điểm chỉ tính các audit tự động. Phần lớn lỗi audit nằm ở tầng máy không bắt được: thứ tự focus trong modal, thông báo lỗi form không được đọc, alt không đúng nghĩa, kéo-thả không có cách thay thế (2.5.7).
- **Sửa.** Đưa axe vào E2E, chạy ở từng trạng thái:

```ts
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("checkout, form lỗi không có vi phạm WCAG 2.2 AA tự động", async ({ page }) => {
  await page.goto("/checkout");
  await page.getByRole("button", { name: "Thanh toán" }).click(); // đưa form vào trạng thái lỗi
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveAttribute("aria-invalid", "true");

  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(result.violations).toEqual([]);
});
```

  Tài liệu Playwright nhấn mạnh phải chờ trang về đúng trạng thái *trước* khi gọi `analyze()`. Tag `wcag22aa` là bắt buộc nếu muốn kiểm tiêu chí của 2.2: tài liệu axe-core ghi rule WCAG 2.2 tắt mặc định, và thử với axe-core 4.14.1 trên một trang có hai nút 10×10px sát nhau, `analyze()` mặc định không báo `target-size`, còn có `withTags([..., "wcag22aa"])` thì báo. Query bằng `getByRole` với `name` vừa là test hành vi vừa là test accessible name. Thêm checklist thủ công vào định nghĩa "xong" của mỗi tính năng, và một vòng kiểm bằng trình đọc màn hình trước release lớn 💭.
- **Kiểm lại.** Audit lần sau: lỗi tự động về 0 và không quay lại (CI chặn). Lỗi thủ công giảm theo checklist. Theo dõi số lỗi a11y mở theo tiêu chí WCAG như một chỉ số chất lượng 💭.

### Câu hỏi hay gặp

**H1. Lighthouse 100 điểm accessibility nghĩa là gì?**
Nghĩa là các audit tự động được tính điểm đều đỗ, trên trạng thái được kiểm. Điểm không gồm audit thủ công. axe-core tự nhận chỉ tìm được trung bình 57% vấn đề.
- *Hỏi dồn:* "Vậy chạy tự động có ích gì?" → Bắt nhanh, rẻ, không báo sai các lỗi phổ biến nhất (contrast, thiếu tên, thiếu label: đúng nhóm lỗi đứng đầu WebAIM Million), và chặn tái phát trong CI.

**H2. Test component thế nào để bắt lỗi a11y sớm?**
Query theo role và accessible name (`getByRole("button", { name: "Lưu" })`). Test hỏng khi nút mất tên hoặc mất role. Thêm kiểm axe ở mức component. Bàn phím thì kiểm trên trình duyệt thật, vì jsdom không tự di chuyển focus khi nhấn Tab (xem [react.md mục 10](react.md#10-accessibility-thông-báo-focus-dialog)).
- *Hỏi dồn:* "Có cần snapshot cây trợ năng?" → Playwright có `toMatchAriaSnapshot` để chốt cấu trúc role và name của một vùng. Hợp cho component ổn định, dễ vỡ với giao diện hay đổi 💭.

**H3. Kiểm bằng trình đọc màn hình thế nào khi team không ai dùng thường xuyên?**
Chọn một tổ hợp chính (ví dụ NVDA với Chrome hoặc Firefox trên Windows, VoiceOver với Safari trên macOS), học khoảng chục phím tắt cơ bản (đọc tiếp, nhảy heading, liệt kê landmark, chế độ form), kiểm theo kịch bản của từng luồng chính 💭.
- *Hỏi dồn:* "Có thay được người dùng thật?" → Không. Dev dùng trình đọc màn hình theo cách khác hẳn người dùng hằng ngày. Kiểm thử với người dùng khuyết tật là tầng cao nhất 💭.

### Bẫy và đánh đổi

- Chỉ chạy axe lúc tải trang: bỏ sót modal, menu, form lỗi.
- `exclude()` một phần tử có lỗi đã biết trong AxeBuilder: bỏ luôn mọi phần tử con. Ghi lý do và hạn xử lý 💭.
- Overlay a11y "một dòng script" không thay được sửa mã nguồn 💭.
- Kiểm trên một trình đọc màn hình rồi kết luận cho mọi trình đọc màn hình.
- Xem điểm Lighthouse là KPI: team tối ưu điểm thay vì tối ưu trải nghiệm 💭.

### Đọc sâu

- [axe-core trên GitHub](https://github.com/dequelabs/axe-core) · [axe-core API, bảng tag](https://github.com/dequelabs/axe-core/blob/develop/doc/API.md)
- [Playwright: Accessibility testing](https://playwright.dev/docs/accessibility-testing)
- [Lighthouse: Accessibility scoring](https://developer.chrome.com/docs/lighthouse/accessibility/scoring)

---

## 12. Ôn nhanh 1 trang

| # | Câu hỏi | Một dòng trả lời |
|---|---|---|
| 1 | `<header>` luôn là landmark banner? | Không. Chỉ khi thuộc `body`. Trong `main` hoặc `article`/`section`/`aside`/`nav` thì không phải landmark. |
| 2 | `<section>` thành landmark khi nào? | Khi có accessible name (thường `aria-labelledby` trỏ heading). Không tên là `generic`. |
| 3 | Bao nhiêu `<main>`? | Không quá một `<main>` không mang `hidden`. |
| 4 | Skip link phục vụ tiêu chí nào? | 2.4.1 Bypass Blocks (A): bỏ qua khối lặp lại để tới nội dung chính. |
| 5 | Placeholder thay label được không? | Không. Mất khi gõ, contrast thấp. Dùng `<label for>`. |
| 6 | `novalidate` tắt gì? | Chỉ tắt bong bóng lỗi và chặn submit tự động. API constraint validation và `:invalid` vẫn chạy. |
| 7 | `:invalid` khác `:user-invalid`? | `:invalid` khớp ngay lúc tải. `:user-invalid` chỉ sau khi người dùng tương tác hoặc submit. |
| 8 | Nối lời lỗi với ô nhập? | `aria-invalid="true"` + `aria-describedby` trỏ lời lỗi, focus ô sai đầu tiên. |
| 9 | Nút không có `type` trong form? | Mặc định `submit`. Nút phụ ghi `type="button"`. |
| 10 | Layer hay specificity xét trước? | Layer. Layer sau thắng dù selector yếu hơn. Style ngoài layer thắng mọi layer. |
| 11 | `!important` giữa các layer? | Đảo ngược: layer khai báo trước thắng, và thắng cả `!important` ngoài layer. |
| 12 | Thứ tự layer do đâu quyết định? | Lần xuất hiện đầu tiên của tên. Đặt `@layer a, b, c;` ở đầu. |
| 13 | Specificity của `:where()` và `:is()`? | `:where` luôn 0. `:is`, `:not`, `:has` lấy đối số cao nhất. |
| 14 | Inline style so với layer? | Inline thường thắng mọi khai báo author thường, bất kể layer và specificity. |
| 15 | `z-index: 9999` vẫn bị che? | Ancestor tạo stacking context (opacity, transform, filter, sticky…). z-index chỉ so trong context. |
| 16 | Flex item cần `position` để `z-index` có tác dụng? | Không. Flex hoặc grid item có `z-index` khác `auto` đã tạo stacking context. |
| 17 | `position: fixed` không bám viewport? | Ancestor có `transform`, `filter`, `perspective`, `contain: paint`, `will-change`… thành containing block. |
| 18 | Top layer là gì? | Lớp ngoài mọi stacking context: dialog `showModal`, popover mở, fullscreen. Không bị `overflow` cắt. |
| 19 | Flexbox hay grid? | Một chiều, nội dung quyết định: flexbox. Hai chiều, lưới quyết định: grid. |
| 20 | Container có query chính nó được không? | Không. Query áp cho hậu duệ. Đặt `container-type` lên wrapper. |
| 21 | `container-type: size` cẩn thận gì? | Mất chiều cao từ nội dung, sụp về 0 nếu không có chiều cao từ ngữ cảnh. |
| 22 | `order` và a11y? | Chỉ đổi thứ tự hiển thị. Tab và trình đọc màn hình vẫn theo DOM (1.3.2, 2.4.3). |
| 23 | `100vh` trên mobile? | `vh` = `lvh`, tràn khi thanh công cụ hiện. Dùng `svh` (ổn định) hoặc `dvh` (đổi theo). |
| 24 | `clamp()` cho cỡ chữ an toàn? | Min, max bằng `rem`, max không nhỏ hơn 2 lần min, để zoom được 200%. |
| 25 | Kiểm Reflow 1.4.10? | Bề rộng tương đương 320 CSS px, không cuộn ngang với nội dung dạng dòng. |
| 26 | React nói gì về CSS-in-JS runtime? | Không khuyên chèn `<style>` lúc runtime: tính lại style nhiều, chậm nếu sai thời điểm. |
| 27 | Giá trị động khi dùng CSS tĩnh? | Custom property inline (`--x`), CSS đọc `var(--x)`. Animate thì đăng ký `@property`. |
| 28 | Design token chuẩn W3C? | Định dạng DTCG 2025.10: `$value`, `$type`, alias `{group.token}`. |
| 29 | Animate rẻ nhất? | `transform` và `opacity`. Tránh thuộc tính gây layout hoặc paint. |
| 30 | `content-visibility: auto` làm gì? | Bỏ render cây con ngoài màn hình. Kèm `contain-intrinsic-size: auto …`. Vẫn trong cây trợ năng. |
| 31 | `will-change` khi nào? | Phương án cuối, bật trước và tắt sau khi đổi. Nó còn tạo stacking context. |
| 32 | Giảm chuyển động? | `@media (prefers-reduced-motion: reduce)`: thay trượt, phóng bằng mờ dần hoặc bỏ. |
| 33 | WCAG 2.2 thêm gì cho AA? | 2.4.11 Focus Not Obscured, 2.5.7 Dragging, 2.5.8 Target Size 24px, 3.3.8 Accessible Authentication. Bỏ 4.1.1. |
| 34 | Thứ tự tính accessible name? | `aria-labelledby` → `aria-label` → nhãn gốc (label, alt) → nội dung → `title`. |
| 35 | Luật đầu tiên của ARIA? | Có HTML gốc với ngữ nghĩa và hành vi cần thì dùng nó. Role không cấp hành vi bàn phím. |
| 36 | Label in Name 2.5.3? | Tên truy cập được phải chứa chữ nhìn thấy, tốt nhất ở đầu. |
| 37 | `aria-hidden` lên nút? | Cấm. Nút vẫn nhận Tab mà không có tên. Vô hiệu cả vùng thì dùng `inert`. |
| 38 | `opacity: 0` có ẩn với trình đọc màn hình? | Không. Vẫn trong cây trợ năng và vẫn nhận Tab. |
| 39 | Focus bị header dính che? | Vi phạm 2.4.11. Sửa bằng `scroll-padding-top`. |
| 40 | Contrast AA? | Chữ 4.5:1, chữ lớn 3:1, thành phần giao diện và viền focus 3:1. Không chỉ dùng màu. |
| 41 | axe tự động bắt được bao nhiêu? | Trung bình 57% vấn đề WCAG (README axe-core). Phần còn lại cần người. |
| 42 | Lighthouse 100 nghĩa là? | Các audit tự động được tính điểm đều đỗ. Không gồm audit thủ công. |

---

## 13. Thuật ngữ Anh–Việt

| Thuật ngữ | Nghĩa ngắn |
|---|---|
| Semantic HTML | HTML dùng phần tử theo đúng ý nghĩa (nút là `button`, điều hướng là `nav`) |
| Accessibility tree | Cây trợ năng: bản ngữ nghĩa của trang mà công nghệ hỗ trợ đọc |
| Assistive technology (AT) | Công nghệ hỗ trợ: trình đọc màn hình, điều khiển giọng nói, phóng to |
| Screen reader | Trình đọc màn hình (NVDA, JAWS, VoiceOver, TalkBack) |
| Role / Name / State | Vai trò / tên truy cập được / trạng thái của một nút trong cây trợ năng |
| Accessible name | Tên mà công nghệ hỗ trợ đọc và khớp lệnh |
| Landmark | Vùng mốc của trang (banner, navigation, main…) để nhảy nhanh |
| Skip link | Link bỏ qua khối lặp lại, tới thẳng nội dung chính |
| Constraint validation | Kiểm ràng buộc gốc của trình duyệt cho form |
| Cascade | Thác ghép: thuật toán chọn giá trị thắng cho mỗi thuộc tính |
| Origin | Nguồn style: user-agent, user, author |
| Cascade layer | Lớp ưu tiên khai báo bằng `@layer`, xét trước specificity |
| Specificity | Độ đặc hiệu của selector: bộ ba (id, class, type) |
| Scoping proximity | Ưu tiên theo khoảng cách tới scope root của `@scope` |
| Stacking context | Ngữ cảnh xếp chồng: nhóm phần tử xếp lớp như một khối |
| Top layer | Lớp trên cùng, ngoài mọi stacking context |
| Containing block | Khối chứa: hộp dùng để tính vị trí và phần trăm của phần tử |
| Container query | Truy vấn theo kích thước container thay vì viewport |
| Subgrid | Lưới con dùng track của lưới cha |
| Viewport units (sv, lv, dv) | Đơn vị theo viewport nhỏ, lớn, động trên mobile |
| Reflow (WCAG) | Nội dung dùng được ở bề rộng 320 CSS px không cuộn ngang |
| CSS Modules | File CSS có tên class phạm vi cục bộ mặc định |
| Utility-first | Phong cách CSS dùng class nhỏ một việc ghép trong markup |
| CSS-in-JS (runtime / zero-runtime) | Viết style trong JS, chèn lúc chạy / build ra CSS tĩnh |
| Design token | Giá trị thiết kế có tên, dùng chung cho nhiều nền tảng |
| Custom property | Biến CSS (`--x`), sống lúc runtime |
| Containment | Khai báo cây con độc lập để giới hạn phạm vi tính toán |
| Composite | Ghép các lớp đã vẽ thành khung hình |
| Reduced motion | Thiết lập người dùng yêu cầu giảm chuyển động |
| WCAG | Web Content Accessibility Guidelines, mức A, AA, AAA |
| Success criterion (SC) | Tiêu chí thành công đo được của WCAG |
| ARIA | Thuộc tính khai báo role, state, property cho công nghệ hỗ trợ |
| APG | ARIA Authoring Practices Guide: pattern và quy ước bàn phím |
| Live region | Vùng mà trình đọc màn hình đọc khi nội dung đổi |
| Inert | Bất hoạt: không focus, không click, không có trong cây trợ năng |
| Focus trap | Giữ focus bàn phím trong một vùng (modal) |
| Roving tabindex | Một con `tabindex="0"`, các con khác `-1`, mũi tên di chuyển |
| Focus indicator | Chỉ báo focus (viền) cho biết phần tử đang nhận bàn phím |
| Contrast ratio | Tỷ lệ tương phản giữa màu chữ hoặc thành phần và nền |
| Target size | Kích thước vùng bấm của control |
| Light dismiss | Đóng khi bấm ra ngoài hoặc nhấn Esc |
| Baseline | Nhãn MDN: tính năng đã chạy trên các trình duyệt chính từ một thời điểm |
| Visual regression | Kiểm thử so ảnh chụp giao diện trước và sau thay đổi |
