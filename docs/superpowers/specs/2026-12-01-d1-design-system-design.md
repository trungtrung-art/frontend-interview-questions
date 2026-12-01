# Thiết kế: D1 — Design system và giao diện mới

Ngày: 2026-12-01 · Trạng thái: đã duyệt từng phần qua brainstorming, chờ duyệt bản viết

## 1. Bối cảnh và mục tiêu

Web app đợt 1 (spec `2026-11-26-nen-tang-on-tap-design.md`, mục 6) đã đủ chức năng và đạt WCAG AA,
nhưng giao diện chỉ là CSS tối thiểu (`app/src/styles.css`, khoảng 180 dòng). Người dùng đánh giá là
xấu và muốn áp một design system.

Công việc được chia thành hai dự án con nối tiếp:

| Dự án con | Phạm vi |
|---|---|
| **D1 (spec này)** | Design system và giao diện mới cho cả 6 trang, có chừa chỗ cho game hóa |
| D2 | Logic game hóa: chuỗi ngày ôn, XP, mục tiêu ngày, hiệu ứng khi chấm. Spec riêng |

Những gì đã chốt khi brainstorming (mockup lưu ở `.superpowers/brainstorm/`, không commit):

- **Phong cách C, "năng động, kiểu app học":** thẻ bo tròn, màu rực, nút chấm điểm to.
- **Màu theo 3 nhóm mảng:** tím cho lõi frontend, xanh ngọc cho ngoài frontend, hồng cho AI và senior. Mỗi mảng có icon riêng.
- **Màu thương hiệu:** tím.
- **Công cụ:** Tailwind CSS v4 cộng một bộ component riêng theo kiểu shadcn.

## 2. Ràng buộc

1. **Giữ nguyên hành vi.** Mọi hành vi ở spec đợt 1, mục 6.2, giữ nguyên, trừ các thay đổi ghi ở mục 7.
2. **Chạy offline hoàn toàn.** Bản một file chạy bằng `file://`, nên font, icon và CSS đều nằm trong bundle, không tải từ CDN.
3. **Chế độ sáng và tối.** Cả hai đạt WCAG AA: chữ thường có độ tương phản ≥ 4.5:1, thành phần giao diện và chữ lớn ≥ 3:1.
4. **Giữ cơ chế chọn giao diện hiện có.** `data-theme="sang"` hoặc `"toi"` trên `:root`; không đặt thì theo `prefers-color-scheme`.
5. **Tôn trọng `prefers-reduced-motion`.**

## 3. Thư viện

| Gói | Vai trò | Ghi chú |
|---|---|---|
| `tailwindcss` v4, `@tailwindcss/vite` | Token và class tiện ích | Chỉ chạy lúc build, sinh ra CSS tĩnh |
| `lucide-react` | Icon SVG | Import từng icon nên tree-shaking được |
| `@fontsource/be-vietnam-pro` | Font | Chỉ import 3 độ đậm 400, 600, 800 và hai subset `latin`, `vietnamese` |

Không dùng Radix, shadcn CLI, `tailwind-merge` hay `@tailwindcss/typography`. Thay vào đó có một hàm
`cn()` vài dòng để nối class có điều kiện.

Dung lượng tăng thêm của bản offline được đo khi build. Con số này được ghi vào kết quả bàn giao
và báo cho người dùng.

## 4. Token: `app/src/styles/tokens.css`

Token khai báo bằng `@theme` và đặt tên theo **ý nghĩa**, không theo màu.

| Nhóm | Token |
|---|---|
| Nền, chữ | `--color-nen`, `--color-be-mat`, `--color-be-mat-2`, `--color-chu`, `--color-chu-phu`, `--color-vien` |
| Thương hiệu | `--color-thuong-hieu`, `--color-thuong-hieu-nhat`, `--color-tren-thuong-hieu` |
| Nhóm mảng | `--color-nhom-loi`, `--color-nhom-ngoai`, `--color-nhom-ai`, mỗi token có thêm biến thể `-nhat` (nền nhạt) và `-dam` (chữ trên nền nhạt) |
| Chấm điểm | `--color-diem-chua`, `--color-diem-tam`, `--color-diem-chac`, mỗi token có thêm `-nhat` và `-dam` |
| Bằng chứng | `--color-bc-chay` (xanh lá), `--color-bc-nguon` (xanh dương), `--color-bc-chua-kiem` (xám), mỗi token có thêm `-nhat` và `-dam` |
| Trạng thái | `--color-canh-bao`, `--color-loi`, `--color-on` |
| Hình khối | Bo góc `--radius-sm/md/lg/xl`, đổ bóng `--shadow-the`, `--shadow-noi`, font `--font-sans` (Be Vietnam Pro), `--font-mono` (font monospace có sẵn của hệ thống) |

Chế độ tối được làm bằng cách **ghi đè giá trị biến CSS**, giữ đúng các selector đang dùng trong
`styles.css`. Component chỉ gọi tên token, không viết `dark:`.

Gợi ý giá trị cho chế độ sáng, lấy từ mockup đã duyệt:

- nền `#f5f3ff`, bề mặt `#ffffff`, chữ `#1e1b4b`, thương hiệu `#6d28d9`;
- nhóm: lõi `#7c3aed`, ngoài `#0d9488`, AI `#db2777`;
- chấm điểm: chưa `#991b1b` trên `#fee2e2`, tạm `#92400e` trên `#fef3c7`, chắc `#166534` trên `#dcfce7`.

Gợi ý cho chế độ tối: nền `#13111c`, bề mặt `#1f1b2e`, thương hiệu `#a78bfa`. Giá trị cuối cùng
là giá trị qua được test tương phản ở mục 8.

## 5. Bảng tra mảng: `app/src/ui/mang-giao-dien.ts`

Đây là bảng tra `mangId → { icon }`. Màu lấy theo `nhom`, vốn đã có trong `mang.yaml`, nên không sửa
`mang.yaml` hay pipeline nội dung. Mảng không có trong bảng dùng icon mặc định. Có một test kiểm tra
rằng cả 14 id trong `content/mang.yaml` đều có trong bảng.

## 6. Bộ component: `app/src/ui/`

Mỗi component bọc **phần tử HTML gốc** và chỉ đổi cách hiển thị. Role và tên truy cập giữ nguyên.

| Component | Phần tử gốc | Ghi chú |
|---|---|---|
| `Button` | `<button>` hoặc `<a>` | Biến thể `primary`, `secondary`, `ghost`; kích thước `sm`, `md`, `lg` |
| `GradeButton` | `<button>` | Có 3 mức, mỗi nút hiện khoảng ôn lại và một `Kbd` |
| `Card` | `<div>` hoặc `<article>` hoặc `<section>` | Thuộc tính `nhom` để có viền màu nhóm |
| `Badge`, `Chip` | `<span>` | `Chip` có thể mang màu nhóm hoặc màu trạng thái |
| `ProgressBar` | `<progress>` | Thanh mảnh, màu theo nhóm |
| `Kbd` | `<kbd>` | |
| `PillGroup` | `<fieldset>` chứa các `<input type="radio">` | Có `<legend>`. Radio ẩn khỏi mắt nhưng vẫn focus được; vòng focus hiện trên viên thuốc |
| `Switch` | `<input type="checkbox">` | Hiển thị dạng công tắc. Role vẫn là `checkbox` |
| `AreaIcon` | SVG từ lucide | `aria-hidden` |
| `EvidenceTag` | Nút `button.ev` hiện có | Màu theo loại bằng chứng |
| `Callout` | `<section>` hoặc `<div>` | Biến thể `bay` và `tra-loi-mau` |

### 6.1 Bố cục chung

- **Thanh trên:**
  - tên app có icon;
  - ô tìm kiếm lớn có gợi ý phím `/`;
  - huy hiệu "Hôm nay · N", với N là số câu đến hạn, dữ liệu đã có sẵn;
  - Từ vựng;
  - công tắc VI/EN dạng viên thuốc;
  - nút Cài đặt;
  - một ô trống `data-slot="gamification"` dành cho D2. Ô này không có nội dung và không chiếm chỗ.
- **Thanh bên:**
  - nhãn 3 nhóm, mỗi nhãn có chấm màu;
  - mỗi mảng có icon, đếm số câu và một `ProgressBar` mỏng;
  - mảng đang xem nổi lên thành thẻ và có `aria-current`;
  - bộ lọc tầng dùng `PillGroup`.
- **Màn hình hẹp (≤ 48rem):** thanh bên thành ngăn kéo mở từ bên trái, giữ nguyên hành vi focus của nút menu.

### 6.2 Trang câu hỏi

- **Câu hỏi nằm trong một `Card` lớn:**
  - hàng chip gồm mảng (màu nhóm), tầng, tags và nhãn "Đã cập nhật";
  - tiêu đề lớn, đậm.
- **Mục `##`:** mỗi mục có icon đứng trước tiêu đề, theo key của mục. Icon có `aria-hidden`, nên tên mục không đổi.
- **Mục "Bẫy" và "Trả lời mẫu 60 giây"** được bọc trong `Callout`, nhận diện theo key mục mà QuestionPage đã có.
- **Sơ đồ Mermaid:**
  - nằm trong khung bề mặt nhạt;
  - `themeVariables` lấy từ token đã tính sẵn;
  - vẽ lại khi đổi sáng/tối.
- **Thanh chấm điểm** dính đáy màn hình (`position: sticky`). Nó chỉ xuất hiện sau khi hiện đáp án, như hiện nay.
- **Bằng chứng và câu liên quan** được xếp thành danh sách có `EvidenceTag`.

### 6.3 Các trang khác

- **Hôm nay:**
  - Thẻ hero gradient tím gồm:
    - số câu đến hạn;
    - dòng "X câu mới · Y câu ôn lại";
    - nút "Bắt đầu ôn".
  - Một ô `data-slot="gamification"` cho D2.
  - Lưới thẻ tiến độ theo mảng, mỗi thẻ có viền màu nhóm.
  - Không có lời chào theo buổi.
- **Mảng:**
  - tiêu đề có icon mảng;
  - bộ lọc tầng và trạng thái dùng `PillGroup`;
  - mỗi câu là một thẻ hàng có chip trạng thái.
- **Từ vựng:**
  - chuyển giữa Danh sách và Flashcard bằng hai link dạng viên thuốc, giữ `aria-current`;
  - flashcard là thẻ lớn gồm thuật ngữ, phiên âm, tên đầy đủ, nghĩa và ví dụ;
  - có thanh tiến độ "Thẻ i / n" và 3 `GradeButton`.
- **Tìm kiếm:**
  - ô tìm kiếm lớn;
  - `Switch` "Tìm cả trong đáp án" kèm ghi chú có thể lộ đáp án;
  - mỗi kết quả là một thẻ có viền màu nhóm, chip mảng, tầng và trạng thái;
  - từ khớp được tô bằng `<mark>`.
- **Cài đặt:** ngôn ngữ, giao diện và chế độ nhập dùng `PillGroup`; phím tắt dùng `Switch`; nút Xuất và Nhập có icon.
- **Băng cảnh báo lưu trữ:** tô màu cảnh báo theo token, có icon, và vẫn giữ `role="alert"`.

## 7. Thay đổi hành vi (có test đi kèm)

1. **Bộ lọc dùng chip thay cho dropdown.** Bộ lọc tầng ở thanh bên và bộ lọc tầng, trạng thái ở trang Mảng chuyển từ `<select>` sang `PillGroup` gồm các radio. Test đang dùng `selectOptions` hoặc role `combobox` được sửa để dùng role `radio`.
2. **Thanh chấm điểm dính ở đáy màn hình.** Logic hiện và ẩn không đổi.
3. **Phím `/` đưa focus vào ô tìm kiếm.** Phím này chỉ hoạt động khi cài đặt `phimTat` đang bật, và bị bỏ qua khi người dùng đang gõ trong ô nhập. Cách này tuân theo WCAG 2.1.4.
4. **Trang Hôm nay tách số câu mới và số câu ôn lại.** Hàm thuần `demHomNay(questions, progress, homNay)` trả về `{ moi, onLai }`:
   - câu chưa có tiến độ tính là câu mới;
   - câu đã có tiến độ và đã đến hạn tính là câu ôn lại.

   Hàm có unit test.

## 8. Kiểm thử

| Tầng | Nội dung |
|---|---|
| Hiện có | Toàn bộ unit test, component test và E2E phải xanh. Test chỉ được sửa ở các chỗ nêu trong mục 7 |
| Unit mới | Test tương phản: đọc `tokens.css`, tính tỉ lệ tương phản cho danh sách cặp chữ/nền đã khai báo, ở cả chế độ sáng và tối. Chữ thường cần ≥ 4.5:1, viền và thành phần giao diện cần ≥ 3:1 |
| Unit mới | `demHomNay`, bảng tra mảng đủ 14 id, `cn()` |
| Component mới | `PillGroup` (đổi lựa chọn bằng phím mũi tên, có legend), `Switch` (role checkbox), phím `/` (bật và tắt theo `phimTat`, bỏ qua khi đang gõ) |
| E2E | Quét axe trên 6 trang ở **cả chế độ sáng lẫn tối**; hiện chỉ quét chế độ sáng |
| E2E | Bản một file vẫn mở được bằng `file://`, font có trong bundle (không có request mạng ra ngoài) |

Không thêm test chụp ảnh so sánh giao diện (visual regression), vì ảnh chụp lệch giữa các hệ điều hành
và dễ gây báo lỗi giả trên CI.

## 9. Thứ tự làm việc

D1 được làm trên nhánh mới tách từ `main` **sau khi** nhánh `c-noi-dung-ci` (kế hoạch C) đã gộp vào `main`.

## 10. Ngoài phạm vi

- Mọi logic game hóa thuộc D2. D1 chỉ chừa ô trống `data-slot="gamification"`.
- Không thay đổi nội dung câu hỏi, pipeline nội dung hay định dạng dữ liệu.
- Không thêm trang mới, không đổi route.
- Không thêm hoạt ảnh lớn. Chỉ có transition ngắn khi hover, khi focus và khi mở ngăn kéo, và tất cả đều tắt khi bật `prefers-reduced-motion`.
