---
id: css-01
mang: html-css-a11y
tang: sau
tags: [form, validation, constraint-validation, aria-describedby, wcag]
lien-quan: [react-27]
cap-nhat: 2026-12-14
---

:::vi
# Form đăng ký chỉ báo lỗi bằng viền đỏ: người dùng trình đọc màn hình bấm submit mà không biết sai ở đâu
## Tình huống
Đề bài: form "Tạo tài khoản" có ô email, mật khẩu và số điện thoại. Khi dữ liệu sai, code hiện tại chỉ đổi `border-color` của ô thành đỏ, và in một `<span class="loi">` nằm cạnh ô nhưng không nối với ô bằng quan hệ nào. Focus đứng yên ở nút submit.

Người dùng [[Screen reader]] báo: bấm "Tạo tài khoản" thì không có gì xảy ra. Người dùng nhìn thấy thì thấy viền đỏ nhưng không biết sai gì. Một bạn trong team đề xuất: "Khóa nút submit cho tới khi form hợp lệ là xong."
## Câu hỏi
Bạn sửa form này thế nào để mọi người dùng biết ô nào sai, sai gì và sửa ra sao? Vì sao khóa nút submit không phải cách sửa đúng?
## Sơ đồ
Luồng submit sau khi sửa: tự hiển thị lỗi trong DOM nhưng vẫn dùng logic kiểm gốc của trình duyệt {e2}.

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant F as form novalidate
  participant I as Ô nhập
  participant E as Đoạn lời lỗi
  U->>F: bấm Tạo tài khoản
  F->>I: checkValidity cho từng ô
  I-->>F: false, bắn sự kiện invalid
  F->>E: ghi lời lỗi bằng chữ
  F->>I: aria-invalid true, aria-describedby trỏ tới lời lỗi
  F->>I: focus ô sai đầu tiên
  Note over I,E: Trình đọc màn hình đọc tên ô, trạng thái invalid và lời lỗi
```

Chọn thời điểm báo lỗi:

```mermaid
flowchart TD
  T{"Người dùng đang ở bước nào?"} -->|"Mới tải trang, chưa đụng ô"| N["Không báo lỗi, không đặt aria-invalid"]
  T -->|"Đã gõ rồi rời ô"| B["Báo lỗi theo :user-invalid"]
  T -->|"Bấm submit"| S["Báo mọi ô sai, focus ô sai đầu tiên"]
  B --> G["Sửa đúng thì xóa lỗi ngay khi gõ"]
  S --> G
```
## Cách xử lý
**1. Đo.** Chỉ dùng bàn phím, bật NVDA hoặc VoiceOver, điền sai rồi submit. Ghi lại focus đi đâu và trình đọc màn hình có đọc câu nào không. Mở panel Accessibility của DevTools trên ô sai: xem ô có trạng thái invalid không và phần description có chứa lời lỗi không. Đây là cách kiểm theo kinh nghiệm, không phải quy trình chuẩn {e8}.

**2. Khoanh vùng.** Có ba lỗi tách biệt. Thứ nhất, lỗi chỉ báo bằng màu, trong khi WCAG 1.4.1 yêu cầu màu không phải phương tiện thị giác duy nhất để truyền thông tin {e1}. Thứ hai, WCAG 3.3.1 yêu cầu ô có lỗi phải được chỉ ra và lỗi phải được mô tả cho người dùng bằng chữ {e1}. `<span>` cạnh ô nhìn thì có chữ, nhưng không có quan hệ nào nối nó với ô, nên trình đọc màn hình đứng ở ô không biết tới nó; `aria-describedby` là thuộc tính tạo quan hệ giữa một phần tử và đoạn chữ mô tả nó {e5}. Thứ ba, focus đứng yên nên người dùng bàn phím không biết có lỗi xảy ra.

**3. Sửa.** Đặt `novalidate` lên `<form>` để tắt phần kiểm tương tác (bong bóng lỗi của trình duyệt) {e2}. `novalidate` chỉ tắt việc trình duyệt kiểm khi submit {e12}. Phần kiểm "tĩnh" bằng `checkValidity()` vẫn gọi được từ script và trả về boolean {e2}. Nếu ô sai, `checkValidity()` còn bắn sự kiện `invalid` lên ô đó {e3}. Vậy các ràng buộc `required`, `type="email"`, `pattern` vẫn là nguồn sự thật, bạn chỉ tự hiển thị lỗi.

```html
<form novalidate>
  <label for="email">Email</label>
  <input id="email" type="email" required autocomplete="email"
         aria-describedby="email-loi">
  <p id="email-loi" class="loi"></p>
  <button>Tạo tài khoản</button>
</form>
```

```js
form.addEventListener("submit", (e) => {
  const sai = [...form.elements].filter((el) => el.willValidate && !el.checkValidity());
  for (const el of sai) {
    el.setAttribute("aria-invalid", "true");
    document.getElementById(`${el.id}-loi`).textContent = loiCho(el.validity);
  }
  if (sai.length) {
    e.preventDefault();
    sai[0].focus();
  }
});
```

Lời lỗi phải nói cách sửa khi biết cách sửa, ví dụ "Email thiếu @", vì WCAG 3.3.3 yêu cầu đưa gợi ý sửa khi lỗi được phát hiện tự động và gợi ý đã biết {e1}. Đặt `aria-invalid="true"` trên ô sai và kèm lời lỗi để người dùng biết chỗ sai và cách sửa {e6}. Đưa focus vào ô sai đầu tiên, và với form dài thì thêm khối tóm tắt lỗi ở đầu form, mỗi dòng là link tới ô tương ứng; hai việc này là thực hành theo kinh nghiệm {e8}.

**4. Kiểm lại.** Lặp lại phép đo ở bước 1: submit sai thì focus nhảy vào ô email, trình đọc màn hình đọc tên ô, trạng thái invalid và lời lỗi (câu chữ cụ thể tùy tổ hợp trình đọc và trình duyệt) {e8}. Panel Accessibility cho thấy lời lỗi nằm trong description của ô {e5}. Viền đỏ giờ đi kèm icon và chữ, đạt 1.4.1 {e1}.
## Bẫy: cách sửa hiển nhiên mà sai
**Khóa nút submit cho tới khi form hợp lệ.** Nút có `disabled` không bấm được và không nhận focus {e10}. Người dùng bàn phím Tab qua form mà không gặp nút, còn người nhìn thấy nút xám thì không biết vì sao; không có lời lỗi nào được hiện, nên yêu cầu mô tả lỗi bằng chữ của 3.3.1 vẫn không được đáp ứng {e1}. Việc Mid-level hay chọn cách này là nhận định kinh nghiệm {e11}.

**Đặt `aria-invalid="true"` ngay từ đầu cho mọi ô `required`.** MDN dặn không đặt `aria-invalid="true"` lên ô bắt buộc còn trống cho tới khi người dùng thử submit, vì họ có thể vẫn đang điền {e6}. Làm vậy thì ô chưa ai đụng đã bị đọc là sai.

**Thêm đỏ viền rồi thôi.** Màu là phương tiện duy nhất thì vi phạm 1.4.1, và không có chữ mô tả thì vi phạm 3.3.1 {e1}.
## Đánh đổi
- **Tự hiển thị lỗi thay bong bóng mặc định** cho bạn kiểm soát câu chữ, vị trí và kiểu dáng; bong bóng gốc thì có câu chữ khác nhau theo trình duyệt và không đổi kiểu được {e6}. Cái giá là bạn tự lo toàn bộ phần thông báo, quản lý focus và xóa lỗi; quên một bước là người dùng trình đọc màn hình lại "không thấy gì" {e8}.
- **Khi nào không cần tự làm.** Form rất ngắn (một ô tìm kiếm, một ô email đăng ký bản tin) có thể để trình duyệt kiểm tương tác như mặc định, vì `novalidate` chỉ cần khi bạn muốn tắt phần đó {e12}. Đây là nhận định kinh nghiệm về chi phí so với lợi ích {e8}.
- **`aria-describedby` hay `aria-errormessage`.** MDN có nhắc `aria-errormessage` cho lời lỗi {e6}. Trang ôn của repo này ghi lại một lần thử trên Chromium thấy `aria-describedby` đưa lời lỗi vào description còn `aria-errormessage` thì không, nên câu này chọn `aria-describedby`; mức hỗ trợ trên các tổ hợp trình đọc màn hình khác chưa được kiểm {e9}.
## Câu đào sâu
- **Đã validate ở client rồi thì server có cần kiểm không?** Có. MDN nói constraint validation không thay được việc kiểm ở server, và luôn phải kiểm dữ liệu form ở server {e2}. Validation ở client quá dễ vượt qua nên không phải biện pháp bảo mật {e3}. Lỗi từ server như "email đã được dùng" có thể đưa về ô bằng `setCustomValidity("…")`: chuỗi khác rỗng là có lỗi {e2}. Phải gọi `setCustomValidity("")` khi hết lỗi, vì chừng nào thông điệp còn khác rỗng thì form không qua được validation và không submit được {e4}.
- **Code gọi `form.submit()` từ JS thì ràng buộc có được kiểm không?** Không. Gọi `submit()` trên form không kích hoạt constraint validation, dữ liệu được gửi đi dù sai; MDN khuyên gọi `click()` trên nút submit thay thế {e2}.
- **Báo lỗi khi gõ, khi rời ô hay khi submit?** `:user-invalid` chỉ khớp ô sai sau khi người dùng đã tương tác với nó {e7}. Nó cũng khớp ô sai từ lúc người dùng thử submit cho tới khi họ tương tác lại với ô đó {e7}. `:user-invalid` có trên các trình duyệt chính từ tháng 11-2023 {e7}. Quy ước phổ biến là kiểm khi rời ô và xóa lỗi ngay khi gõ đúng, đây là kinh nghiệm {e8}.
- **Lời lỗi hiện ra lúc rời ô có được trình đọc màn hình đọc ngay không?** Thường là không, vì focus đã sang ô khác; lời lỗi được nghe khi người dùng quay lại ô, qua quan hệ `aria-describedby` {e5}. Muốn đọc ngay thì cần một [[Live region]], và phải cân nhắc độ ồn; nhận định về cách đọc là kinh nghiệm, chưa kiểm trên các tổ hợp {e8}.
- **Nút "Thêm số điện thoại" trong form lại làm submit form, vì sao?** `<button>` trong form không khai báo `type` thì mặc định là `submit` {e10}. Nút không dùng để gửi form phải có `type="button"`.
## Trả lời mẫu 60 giây
Lỗi chỉ báo bằng viền đỏ vi phạm hai tiêu chí WCAG: màu không được là phương tiện duy nhất, và lỗi phải được mô tả bằng chữ {e1}. Tôi đo bằng cách submit sai chỉ với bàn phím và trình đọc màn hình, rồi xem ô đó trong panel Accessibility {e8}. Cách sửa là đặt novalidate để tắt bong bóng của trình duyệt nhưng vẫn gọi checkValidity để dùng ràng buộc gốc {e2}. Ô sai được đặt aria-invalid, lời lỗi nối vào ô bằng aria-describedby, và focus nhảy vào ô sai đầu tiên {e5} {e6}. Tôi không khóa nút submit, vì nút disabled không nhận focus và người dùng không biết sai ở đâu {e10}. Server vẫn phải kiểm lại, lỗi từ server đưa về ô bằng setCustomValidity và nhớ xóa bằng chuỗi rỗng {e4}. Đánh đổi là phải tự lo thông báo và focus, đổi lại câu chữ và giao diện lỗi nằm trong tay mình {e6}.
:::

:::en
# A sign-up form that signals errors only with a red border: screen reader users press submit and never learn what is wrong
## Scenario
Problem statement: a "Create account" form has email, password and phone fields. When data is invalid, the current code only turns the field's `border-color` red and prints a `<span class="loi">` next to the field that is not connected to the field by any relationship. Focus stays on the submit button.

[[Screen reader]] users report that pressing "Create account" does nothing. Sighted users see a red border but do not know what is wrong. A teammate proposes: "Just disable the submit button until the form is valid."
## Question
How do you fix this form so every user knows which field is wrong, what is wrong and how to fix it? Why is disabling the submit button not the right fix?
## Diagram
The submit flow after the fix: errors are rendered in the DOM, but the browser's native validation logic is still used {e2}.

```mermaid
sequenceDiagram
  participant U as User
  participant F as form novalidate
  participant I as Field
  participant E as Error text
  U->>F: presses Create account
  F->>I: checkValidity on each field
  I-->>F: false, fires the invalid event
  F->>E: writes the error as text
  F->>I: aria-invalid true, aria-describedby points to the error
  F->>I: focuses the first invalid field
  Note over I,E: The screen reader reads the field name, the invalid state and the error
```

Choosing when to report errors:

```mermaid
flowchart TD
  T{"Where is the user?"} -->|"Page just loaded, field untouched"| N["No error, no aria-invalid"]
  T -->|"Typed and left the field"| B["Report the error via :user-invalid"]
  T -->|"Pressed submit"| S["Report every invalid field, focus the first one"]
  B --> G["Clear the error as soon as the input becomes valid"]
  S --> G
```
## How to approach it
**1. Measure.** Using only the keyboard, with NVDA or VoiceOver on, fill in bad data and submit. Note where focus goes and whether the screen reader announces anything. Open the DevTools Accessibility panel on the invalid field: check whether it has an invalid state and whether its description contains the error. This is an experience-based check, not a standard procedure {e8}.

**2. Narrow it down.** There are three separate problems. First, the error is signalled only by colour, while WCAG 1.4.1 requires that colour is not the only visual means of conveying information {e1}. Second, WCAG 3.3.1 requires that the item in error is identified and the error is described to the user in text {e1}. The `<span>` next to the field has visible text, but nothing connects it to the field, so a screen reader on the field does not know about it; `aria-describedby` is the attribute that creates a relationship between an element and the text that describes it {e5}. Third, focus does not move, so keyboard users do not know an error happened.

**3. Fix it.** Put `novalidate` on the `<form>` to turn off interactive validation (the browser's error bubbles) {e2}. `novalidate` only stops the browser from validating on submit {e12}. Static validation with `checkValidity()` can still be called from script and returns a boolean {e2}. If the field is invalid, `checkValidity()` also fires an `invalid` event on it {e3}. So the `required`, `type="email"` and `pattern` constraints remain the source of truth, and you only take over how errors are shown.

```html
<form novalidate>
  <label for="email">Email</label>
  <input id="email" type="email" required autocomplete="email"
         aria-describedby="email-loi">
  <p id="email-loi" class="loi"></p>
  <button>Tạo tài khoản</button>
</form>
```

```js
form.addEventListener("submit", (e) => {
  const sai = [...form.elements].filter((el) => el.willValidate && !el.checkValidity());
  for (const el of sai) {
    el.setAttribute("aria-invalid", "true");
    document.getElementById(`${el.id}-loi`).textContent = loiCho(el.validity);
  }
  if (sai.length) {
    e.preventDefault();
    sai[0].focus();
  }
});
```

When you know how to fix the error, the message must say so, for example "Email is missing @", because WCAG 3.3.3 requires correction suggestions when an error is detected automatically and suggestions are known {e1}. Set `aria-invalid="true"` on the invalid field and pair it with an error message so users understand where the mistake is and how to fix it {e6}. Move focus to the first invalid field, and for long forms add an error summary at the top where each line links to its field; both are experience-based practices {e8}.

**4. Verify.** Repeat the measurement from step 1: on an invalid submit, focus jumps to the email field and the screen reader reads the field name, the invalid state and the error (exact wording depends on the screen reader and browser combination) {e8}. The Accessibility panel shows the error inside the field's description {e5}. The red border now comes with an icon and text, which meets 1.4.1 {e1}.
## Trap: the obvious fix that is wrong
**Disabling the submit button until the form is valid.** A `disabled` button cannot be pressed or focused {e10}. Keyboard users Tab through the form without ever reaching the button, sighted users see a grey button with no explanation, and since no error text is shown, the 3.3.1 requirement to describe the error in text is still not met {e1}. That Mid-level developers often pick this fix is an experience-based observation {e11}.

**Setting `aria-invalid="true"` on every `required` field from the start.** MDN says not to set `aria-invalid="true"` on empty required fields until the user attempts to submit, because they may still be filling the form in {e6}. Otherwise untouched fields are announced as invalid.

**Adding a red border and stopping there.** Colour as the only means breaks 1.4.1, and no descriptive text breaks 3.3.1 {e1}.
## Trade-offs
- **Rendering your own errors instead of the default bubbles** gives you control over wording, placement and styling; native bubbles vary in wording between browsers and cannot be styled {e6}. The cost is that you own all the messaging, focus management and error clearing; miss one step and screen reader users are back to "nothing happens" {e8}.
- **When you do not need to build it yourself.** A very short form (a single search box, a newsletter email field) can keep the browser's default interactive validation, because `novalidate` is only needed when you want to turn that off {e12}. This is an experience-based cost/benefit judgement {e8}.
- **`aria-describedby` or `aria-errormessage`.** MDN mentions `aria-errormessage` for error messages {e6}. This repo's study page records a Chromium test in which `aria-describedby` put the error into the description while `aria-errormessage` did not, so this answer picks `aria-describedby`; support in other screen reader combinations has not been checked {e9}.
## Follow-up questions
- **If the client validates, does the server still need to?** Yes. MDN says constraint validation does not remove the need for server-side validation, and you should always validate form data on the server {e2}. Client-side validation is too easy to bypass to count as a security measure {e3}. A server error such as "email already in use" can be put back on the field with `setCustomValidity("…")`: a non-empty string means there is an error {e2}. You must call `setCustomValidity("")` once the error is gone, because as long as the message is not empty the form will not pass validation and will not submit {e4}.
- **If code calls `form.submit()` from JS, are the constraints checked?** No. Calling `submit()` on the form does not trigger constraint validation, so the data is sent even if invalid; MDN recommends calling `click()` on a submit button instead {e2}.
- **Report errors while typing, on blur, or on submit?** `:user-invalid` only matches an invalid field after the user has interacted with it {e7}. It also matches invalid fields from the moment the user attempts to submit until they interact with that field again {e7}. `:user-invalid` has been available across major browsers since November 2023 {e7}. A common convention is to validate on blur and clear the error as soon as the input becomes valid, which is experience {e8}.
- **Is an error that appears on blur announced right away?** Usually not, because focus has already moved to another field; the error is heard when the user returns to the field, through the `aria-describedby` relationship {e5}. To announce it immediately you need a [[Live region]], weighed against how noisy that gets; the claim about announcement behaviour is experience and was not tested across combinations {e8}.
- **An "Add phone number" button inside the form submits it. Why?** A `<button>` in a form without a `type` defaults to `submit` {e10}. Buttons that do not send the form need `type="button"`.
## 60-second model answer
Signalling errors only with a red border breaks two WCAG criteria: colour must not be the only means, and the error must be described in text {e1}. I measure by submitting bad data using only the keyboard and a screen reader, then inspecting the field in the Accessibility panel {e8}. The fix is novalidate to turn off the browser bubbles, while still calling checkValidity so native constraints do the checking {e2}. Invalid fields get aria-invalid, the error text is tied to the field with aria-describedby, and focus moves to the first invalid field {e5} {e6}. I do not disable the submit button, because a disabled button cannot be focused and users never learn what is wrong {e10}. The server still validates, and its errors return through setCustomValidity, cleared later with an empty string {e4}. The trade-off: I own messaging and focus, but control wording and styling {e6}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://www.w3.org/TR/WCAG22/
  ghi-chu: "WCAG 2.2. 1.4.1 Use of Color: \"Color is not used as the only visual means of conveying information, indicating an\" action... 3.3.1 Error Identification: \"If an input error is automatically detected, the item that is in error is identified and the error\" is described to the user in text. 3.3.3 Error Suggestion: \"If an input error is automatically detected and suggestions for correction are known, then the suggestions\" are provided to the user."
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Constraint_validation
  ghi-chu: "MDN Constraint validation: \"If the novalidate attribute is set on the <form> element, interactive validation of the constraints doesn't happen.\" checkValidity() trả boolean (static validation), reportValidity() hoặc submit là interactive validation. setCustomValidity: chuỗi rỗng là ràng buộc thỏa, chuỗi khác là thông điệp lỗi. \"you should always validate form data on the server side\". \"Calling the submit() method on the HTMLFormElement interface doesn't trigger a constraint validation\", nên gọi click() trên nút submit."
- id: e3
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Form_validation
  ghi-chu: "MDN Learn, Client-side form validation: checkValidity() \"If the element is invalid, this method also fires an invalid event on the element.\" và \"client-side validation should not be considered an exhaustive security measure\"."
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/setCustomValidity
  ghi-chu: "MDN setCustomValidity(): \"It's vital to set the message to an empty string if there are no errors.\" Chừng nào thông điệp còn khác rỗng thì form không qua validation và không được submit."
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-describedby
  ghi-chu: "MDN aria-describedby: \"The aria-describedby attribute lists the ids of the elements that describe the object. It is used to establish a relationship between widgets or groups and the text that describes them.\""
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-invalid
  ghi-chu: "MDN aria-invalid: \"Do not set aria-invalid=\"true\" on empty required elements until after the user attempts to submit the form.\"; khuyên kèm aria-invalid với styling và messaging (nhắc aria-errormessage) \"to help users understand where the mistake is and how they can fix it\"; thông điệp lỗi gốc \"varies depending on the browser, and cannot be styled\"."
- id: e7
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Selectors/:user-invalid
  ghi-chu: "MDN :user-invalid: khớp phần tử form sai \"after the user has interacted with it\", và khớp \"between the time the user has attempted to submit the form and before the user has interacted again with the form element\". Baseline: \"available across browsers since November 2023\"."
- id: e8
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách đo bằng bàn phím và trình đọc màn hình, cách đọc của trình đọc màn hình (phụ thuộc tổ hợp trình đọc và trình duyệt), việc focus ô sai đầu tiên, khối tóm tắt lỗi, thời điểm báo lỗi và chi phí tự làm. Chưa đối chiếu với một nguồn chính thức hay chạy thử trên các tổ hợp.
- id: e9
  loai: chua-kiem
  ghi-chu: Dựa trên ghi chép trong on-tap/html-css-a11y.md mục 2 (thử trên Chromium 159 bằng Playwright, tháng 12-2026). Câu này không tự chạy lại phép thử và chưa kiểm trên trình duyệt hay trình đọc màn hình khác.
- id: e10
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/button
  ghi-chu: "MDN <button>: disabled \"prevents the user from interacting with the button: it cannot be pressed or focused.\" type submit: \"This is the default if the attribute is not specified for buttons associated with a <form>\"."
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng khóa nút submit là phản xạ hay gặp, chưa có nguồn thống kê.
- id: e12
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/form
  ghi-chu: "MDN <form>: novalidate \"indicates that the form shouldn't be validated when submitted\"."
:::
