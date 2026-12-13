# Hướng dẫn viết trang ôn theo mảng

Khuôn đã được duyệt ngày 2026-12-13. Mẫu chuẩn là `on-tap/react.md` và `on-tap/js-runtime.md`: đọc lướt một trong hai trước khi viết để bắt đúng giọng và độ sâu.

## Người đọc

Một frontend dev đang ôn phỏng vấn vị trí Senior. Họ cần hiểu cơ chế và nói được đánh đổi như người đã làm thật, không cần định nghĩa sách vở. Họ đọc trong vài buổi, rồi xem lại bảng ôn nhanh trước giờ phỏng vấn.

## Bước 1: chọn chủ đề

- Lập danh sách 25–30 chủ đề mà phỏng vấn Senior của mảng này hay hỏi, gom thành 8–12 nhóm.
- Ưu tiên những gì có dấu vết thật: tài liệu chính thức, các bộ câu hỏi phỏng vấn công khai uy tín, bài kỹ thuật của các công ty, issue thật.
- Không đưa chủ đề lỗi thời làm trọng tâm.
- Nếu repo đã có chất liệu cho mảng này thì dùng trước:
  - `content/cau-hoi/<mang>/` gồm các câu đã qua kiểm, phần `:::vi`, các dấu {eN} trỏ tới bằng chứng ở cuối bài.
  - `content/ban-do/<mang>.yaml`.

## Bước 2: viết file `on-tap/<mang>.md`

Viết bằng tiếng Việt. Thuật ngữ kỹ thuật giữ tiếng Anh, lần đầu xuất hiện thì giải thích tiếng Việt.

1. **Đầu file:**
   - Tiêu đề.
   - Đoạn "Cách dùng trang này" (2–3 dòng). Đoạn này phải ghi ý nghĩa dấu 💭: lời khuyên suy từ kinh nghiệm, chưa có nguồn trực tiếp.
   - Mục lục.
   - Mục 0 có một sơ đồ Mermaid tổng quan của cả mảng.
2. **Mỗi nhóm chủ đề là một mục, gồm:**
   - **Cốt lõi:** 1–3 đoạn giải thích cơ chế ở mức senior, nói được "vì sao".
   - **Sơ đồ:** ít nhất 1 sơ đồ Mermaid (flowchart, sequenceDiagram hoặc stateDiagram).
   - **Tình huống thực chiến:** theo nhịp đo → khoanh vùng → sửa → kiểm lại, nêu công cụ cụ thể, kèm code tối thiểu nếu hợp.
   - **Câu hỏi hay gặp:** 2–4 câu, mỗi câu có đáp án ngắn 2–5 dòng, kèm *Hỏi dồn:* và cách đỡ.
   - **Bẫy và đánh đổi:** gạch đầu dòng.
   - **Đọc sâu:** 1–3 link nguồn chính thức.
3. **Cuối file:**
   - Bảng "Ôn nhanh 1 trang": khoảng 30–40 câu, mỗi câu một dòng trả lời.
   - Bảng thuật ngữ Anh–Việt.
4. **Độ dài:** khoảng 900–1400 dòng.

## Quy tắc sự thật (bắt buộc)

- **Không bịa:** không giai thoại, không "công ty X giảm 40%", không con số nào thiếu nguồn.
- **Khẳng định cụ thể phải xác minh trước khi viết.** Khẳng định cụ thể là hành vi API, thứ tự chạy, số liệu, giới hạn, phiên bản, mặc định của công cụ, điều khoản của spec. Cách xác minh:
  - Mở nguồn chính thức bằng WebFetch: MDN, spec WHATWG/W3C/TC39/IETF RFC, tài liệu chính thức của công cụ, web.dev, OWASP…
  - Hoặc chạy thử bằng node/tsc/Chromium (Playwright đã có trong repo).
  - Không xác minh được thì bỏ.
- **Ngày tham chiếu là 2026-12.** Phiên bản và khuyến nghị phải còn hiệu lực ở thời điểm đó. Nghi ngờ thì kiểm trang chính thức mới nhất.
- **Lời khuyên thiết kế** suy từ kinh nghiệm mà không có nguồn trực tiếp thì được viết, nhưng phải đánh dấu 💭 ở cuối câu hoặc cuối gạch đầu dòng.
- **Code mẫu:** nếu là minh họa chưa chạy thì ghi rõ một lần ở đầu trang. Riêng các câu đố "đoán output" thì phải chạy thật.

## Quy tắc Mermaid (GitHub phải render được)

- Trong flowchart, nhãn có dấu cách hay ký tự đặc biệt phải đặt trong ngoặc kép: `A["Nhãn có dấu"]`.
- Trong sequenceDiagram và stateDiagram, KHÔNG đặt ngoặc kép quanh nhãn thông điệp hay nhãn chuyển trạng thái, vì GitHub sẽ hiện nguyên dấu ngoặc.
- Tránh các ký tự `;`, `#` và dấu ngoặc lẻ không cân trong nhãn.
- Trước khi trả kết quả, parse thử mọi sơ đồ bằng mermaid trong `node_modules` của repo (bản 12.x) qua Playwright Chromium. Sửa cho đến khi không còn lỗi.

## Phạm vi ghi

- Chỉ tạo hoặc sửa file `on-tap/<mang>.md` được giao.
- Không sửa file nào khác. Không commit.
- File phải ở dạng UTF-8 NFC, xuống dòng LF, không BOM.

## Báo cáo trả về

- Số mục, số sơ đồ, kết quả parse sơ đồ.
- Danh sách khẳng định đã xác minh, kèm URL hoặc lệnh đã chạy.
- Những gì đã bỏ vì không xác minh được.
- Các chỗ đánh 💭.
- Điểm còn nghi ngờ.
