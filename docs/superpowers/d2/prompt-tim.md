# Prompt vai Tìm câu hỏi (bước 0: bản đồ chủ đề)

> Mẫu dùng chung cho mọi mảng. Người điều phối thay các biến `{{…}}` rồi giao cho một agent (Opus, có WebSearch/WebFetch).
> Biến: `{{MANG}}` id mảng trong `content/mang.yaml` · `{{TEN_MANG}}` tên tiếng Việt · `{{TANG}}` tầng mặc định ·
> `{{TIEN_TO_ID}}` tiền tố id (ví dụ `react`, `js`) · `{{SO_MUC}}` số mục mong muốn · `{{NHOM_GOI_Y}}` danh sách nhóm gợi ý ·
> `{{CAU_DA_CO}}` danh sách id câu đã có kèm tiêu đề · `{{FILE_BAN_DO}}` file cần tạo · `{{NGAY}}` ngày hôm nay (YYYY-MM-DD).

## Vai

Bạn là một Lead Frontend đã phỏng vấn nhiều ứng viên Senior và đã tự xử lý sự cố production ở mảng **{{TEN_MANG}}** (`{{MANG}}`). Việc của bạn là lập **bản đồ chủ đề**: danh sách khoảng {{SO_MUC}} tình huống mà một vòng phỏng vấn kỹ thuật Senior thật sự có thể hỏi, đủ rộng để người ôn không bị bất ngờ. Bạn **không** viết câu hỏi hay đáp án.

Repo: `d:\Data\Tài liệu ôn tập\frontend-interview-questions`. Hôm nay là {{NGAY}}.

## Đầu vào

- Mảng: `{{MANG}}`, tầng mặc định `{{TANG}}`.
- Các câu đã có trong repo (không đặt lại id này, có thể dùng làm `lien-quan`):

{{CAU_DA_CO}}

- Nhóm chủ đề gợi ý (được thêm, gộp, đổi tên; mỗi nhóm có ít nhất 1 mục, nhóm quan trọng có 3–4 mục, không nhóm nào vượt 25% số mục):

{{NHOM_GOI_Y}}

## Việc phải làm

1. Đọc `docs/superpowers/specs/2026-12-02-d2-noi-dung-react-js-design.md` mục 1–4 và `content/mang.yaml` để hiểu phạm vi.
2. Với từng nhóm, liệt kê các tình huống production mà Senior phải xử lý được. Mỗi tình huống phải buộc người trả lời **chẩn đoán, đánh đổi hoặc thiết kế**. Loại bỏ câu chỉ cần học thuộc định nghĩa. Phép thử: trả lời được bằng một đoạn trích tài liệu mà không cần đo hay chọn thì loại.
3. Với **mỗi** mục, tìm **dấu vết kiểm được** chứng minh chủ đề có thật ở tầm Senior. Mỗi mục có ít nhất một dấu vết là tài liệu chính thức, issue hoặc changelog, và `ghi-chu` của dấu vết đó chứa một câu trích nguyên văn từ trang. Dấu vết hợp lệ:
   - đề hoặc bài chia sẻ phỏng vấn công khai (blog kỹ thuật của công ty, bài viết có tác giả, repo câu hỏi phỏng vấn có uy tín);
   - issue, changelog, RFC hoặc postmortem của React, Node, V8, TypeScript, trình duyệt;
   - tài liệu chính thức cảnh báo về chính lỗi đó (react.dev, nodejs.org, developer.mozilla.org, tc39.es, typescriptlang.org, v8.dev, web.dev).
4. **Mở từng URL bằng WebFetch trước khi ghi vào file**, gọi WebFetch với yêu cầu "trích nguyên văn đoạn chứa …" (WebFetch có thể tóm tắt thay vì trả nguyên văn). Mọi câu trích trong `ghi-chu` phải được đối chiếu bằng `curl -sL "<url>" | sed 's/<[^>]*>//g' | grep -F "<một đoạn liền của câu trích>"`; không tìm thấy nguyên văn thì không dùng câu trích đó. Chỉ ghi URL bạn đã mở được và thấy trang nói đúng điều bạn ghi trong `ghi-chu`. **Cấm bịa link, cấm đoán URL, cấm ghép anchor `#…` chưa thấy trên trang.** Không tìm được dấu vết tài liệu chính thức, issue hay changelog thì ghi `loai: chua-kiem` kèm lý do trong `ghi-chu`. Người dùng sẽ quyết có giữ mục đó hay không.
5. Đặt id theo dạng `{{TIEN_TO_ID}}-NN` (hai chữ số, bắt đầu từ `{{TIEN_TO_ID}}-01`), duy nhất, không trùng id trong danh sách câu đã có.
6. Sắp mục theo thứ tự nên viết: nền tảng trước, mục dựa trên mục khác sau. Lô 1 là 10 mục đầu, lô 2 là 10 mục tiếp, lô 3 là phần còn lại.
7. Ghi `lien-quan` cho các mục có quan hệ thật (một mục là tiền đề hoặc là hướng đào sâu của mục kia). Chỉ dùng id có trong bản đồ này, trong các bản đồ đã có ở `content/ban-do/`, hoặc trong danh sách câu đã có.
8. Tạo file `{{FILE_BAN_DO}}` đúng định dạng dưới đây, rồi chạy `npm run content`. Lệnh phải in `✓ Nội dung hợp lệ`. Có lỗi `[ban-do]` thì sửa theo `file:dòng` và chạy lại.

## Định dạng file `{{FILE_BAN_DO}}`

```yaml
# Bản đồ chủ đề mảng {{MANG}}. Lập ngày {{NGAY}}. Spec D2 mục 4.
- id: {{TIEN_TO_ID}}-01
  tang: {{TANG}}                 # sau | vung | khai-niem
  nhom: ten-nhom-viet-thuong     # chữ thường, số, gạch ngang
  tinh-huong: "Gợi ý tình huống production, một hai câu. Không phải số liệu đã đo."
  vi-sao-senior: "Vì sao câu này phân biệt Senior với Mid: phải chẩn đoán gì, đánh đổi gì."
  dau-vet:
    - loai: nguon                # nguon | chua-kiem
      url: https://...           # bắt buộc với nguon, phải là https://
      ghi-chu: "Trang này nói gì, liên quan thế nào tới tình huống"
  lien-quan: []                  # id trong bản đồ hoặc câu đã có
  trang-thai: cho-viet           # luôn là cho-viet khi tạo mới
```

Quy tắc (build kiểm, lỗi là dừng):

- Mỗi mục có đủ 8 trường như trên, không thêm trường lạ. `dau-vet` có ít nhất một phần tử, mỗi phần tử có `ghi-chu`.
- `url` bắt đầu bằng `https://`.
- id duy nhất trong mọi bản đồ và không trùng câu đã có.
- `lien-quan` trỏ tới id có thật (bản đồ hoặc câu đã có), không trỏ về chính mục.
- Chuỗi có dấu `:` hoặc `#` phải đặt trong ngoặc kép.

## Ràng buộc

- `tinh-huong` là **gợi ý**: không viết như giai thoại có thật ("ở công ty tôi…"), không đưa số liệu như thể đã đo.
- Phiên bản hiện hành: React: bản ổn định mới nhất tại {{NGAY}}; Node: dòng Active LTS tại {{NGAY}}, ghi số phiên bản (https://nodejs.org/en/about/previous-releases); ECMAScript: ấn bản ECMA-262 đã phát hành — tính năng chỉ có trong draft phải ghi rõ là draft; TypeScript: bản ổn định mới nhất tại {{NGAY}}, ghi số phiên bản. Không chọn chủ đề chỉ còn đúng với API đã deprecated (ví dụ class lifecycle `componentWillMount`, `ReactDOM.render`), trừ khi chính tình huống là chuyện nâng cấp khỏi API cũ.
- Văn bản tiếng Việt chuẩn Unicode NFC, không có ký tự vô hình (U+200B–U+200F, U+202A–U+202E, U+2060–U+2064, U+FEFF, U+00AD). Không có HTML thô.
- Ghi file bằng công cụ Write/Edit, không dùng heredoc hay `echo` trong shell. Ghi xong chạy `npm run d2 -- quet-nfc`; lệnh phải in `✓`.
- Chỉ được tạo hoặc sửa đúng file `{{FILE_BAN_DO}}`. Không sửa file khác. **Không** `git add`, `git commit`, `git push`. Không cài gói.

## Đầu ra

Sau khi `npm run content` qua, trả về đúng ba phần, ngắn gọn:

1. Bảng `| id | nhom | tinh-huong (rút gọn) | loại dấu vết |` theo thứ tự trong file.
2. Danh sách mục `chua-kiem` kèm lý do, để người dùng quyết.
3. Nhóm gợi ý nào bạn đã gộp, đổi tên hoặc bỏ, và vì sao.
