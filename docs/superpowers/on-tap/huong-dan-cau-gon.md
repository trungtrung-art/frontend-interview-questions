# Hướng dẫn viết câu hỏi gọn từ trang ôn

> Dùng khi lấp câu hỏi cho các mảng chưa có bộ câu D2 (quyết định ngày 2026-12-14: "bản gọn từ trang ôn").
> Khác quy trình D2 (`docs/superpowers/d2/prompt-viet.md`): **không** có vai kiểm sự thật và vai chấm độc lập, **không** bắt buộc repro.
> Bù lại, người viết tự đối chiếu nguyên văn mọi nguồn bằng `curl`, và `kiem-cau` phải đạt.

## Người đọc

Một Frontend dev sắp phỏng vấn vị trí Senior, đọc trong app ôn tập (song ngữ Việt/Anh). Họ cần một tình huống thực chiến, cách đo và sửa theo trình tự, cái bẫy mà Mid-level hay mắc, câu hỏi dồn, và một câu trả lời nói được trong 60 giây.

## Đầu vào

- Trang ôn của mảng: `on-tap/<mang>.md`. Đây là **nguồn chính**: chủ đề, cơ chế, bẫy và link nguồn đã được kiểm khi viết trang ôn. Mỗi câu bám một mục (`## N.`) của trang ôn.
- Khuôn và quy tắc: `README.md` phần "Viết một câu hỏi mới", và spec `docs/superpowers/specs/2026-11-26-nen-tang-on-tap-design.md` mục 4–5.
- Câu mẫu đúng khuôn: `content/cau-hoi/backend/be-01.md` (không repro), `content/cau-hoi/react/react-07.md` (bằng chứng dày, hỏi dồn tốt).
- Thuật ngữ đã có: `content/tu-vung.yaml`.

## Chọn câu

- Mỗi câu ứng với **một** mục của trang ôn, chọn ý đáng hỏi nhất ở tầm Senior (thường là câu trong phần "Câu hỏi" hoặc "Tình huống" của mục đó).
- Không viết hai câu cùng chủ đề. Không trùng câu đã có trong `content/cau-hoi/` (đọc tiêu đề `#` của các câu cùng mảng trước khi viết).
- Bỏ qua mục 0 (bức tranh tổng) và mục "Ôn nhanh", "Thuật ngữ".

## Khuôn file

Frontmatter:

```yaml
---
id: <id được giao>
mang: <mang>
tang: <tang của mảng trong content/mang.yaml, hoặc sâu hơn nếu câu đi sâu>
tags: [3–6 từ khóa chữ thường, nối bằng gạch ngang]
lien-quan: [chỉ id câu ĐÃ CÓ file trong content/cau-hoi/, hoặc id trong danh sách được giao cho chính bạn]
cap-nhat: <ngày được giao>
---
```

Rồi ba khối `:::vi`, `:::en`, `:::bang-chung` (đóng bằng `:::`). Mỗi khối ngôn ngữ có đúng một tiêu đề `#`, rồi đúng 8 mục `##`, đúng tên và đúng thứ tự:

- VI: Tình huống · Câu hỏi · Sơ đồ · Cách xử lý · Bẫy: cách sửa hiển nhiên mà sai · Đánh đổi · Câu đào sâu · Trả lời mẫu 60 giây
- EN: Scenario · Question · Diagram · How to approach it · Trap: the obvious fix that is wrong · Trade-offs · Follow-up questions · 60-second model answer

Không có chữ nào giữa `#` và `##` đầu tiên. Tiêu đề không chứa `{eN}` hay `[[…]]`.

## Nội dung từng mục

- **Tình huống:** dựng như đề bài ("Đề bài:", "Giả sử…"). Số liệu giả định gắn một bằng chứng `chua-kiem` có `ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.`
- **Câu hỏi:** một hai câu, đúng câu người phỏng vấn sẽ hỏi.
- **Sơ đồ:** ít nhất một khối mermaid mỗi ngôn ngữ, số sơ đồ hai bản bằng nhau, nhãn đúng ngôn ngữ của khối.
- **Cách xử lý:** trình tự **đo → khoanh vùng → sửa → kiểm lại**, nêu công cụ cụ thể. Với câu thiết kế hay behavioral thì đi theo trình tự **làm rõ yêu cầu → phương án → quyết định → kiểm chứng**.
- **Bẫy:** cách sửa mà Mid-level hay chọn và **vì sao** nó sai hoặc không đủ. Nếu nói đây là lỗi phổ biến mà không có nguồn thì gắn `chua-kiem` ghi rõ là nhận định kinh nghiệm.
- **Đánh đổi:** khi nào **không** nên dùng giải pháp chính, và cái giá.
- **Câu đào sâu:** 3–5 câu hỏi dồn. Mỗi câu kèm ý trả lời ngắn có nguồn. Đoán trước các hướng hỏi dồn hiển nhiên: cơ chế bên dưới, trường hợp đồng thời hay race, trường hợp lỗi giữa chừng, trường hợp không có điều kiện thường gặp (ví dụ không có cú bấm, không có mạng, chưa có bản vá).
- **Trả lời mẫu 60 giây:** một đoạn văn nói được thành lời, bản EN 120–150 từ, không gạch đầu dòng, không code, theo mạch vấn đề → cách đo → cách sửa → đánh đổi.
- Hai bản VI và EN nói **cùng một nội dung**, cùng con số, cùng các `{eN}`.

### Riêng mảng behavioral

- **Không bịa câu chuyện.** Không viết "ở công ty tôi", "tôi từng". Tình huống là đề bài người phỏng vấn đưa ra.
- Trả lời mẫu là **khung có chỗ trống** để người đọc điền chuyện thật của mình, ví dụ "[bối cảnh dự án]", "[con số tác động]". Dùng ngoặc vuông đơn, không dùng `[[…]]` cho chỗ trống.
- Nhận định về cách người phỏng vấn đánh giá thì gắn nguồn (bài viết công khai của công ty tuyển dụng, có trong trang ôn) hoặc gắn `chua-kiem` ghi rõ là kinh nghiệm.

## Bằng chứng (`:::bang-chung`)

- Mỗi khẳng định kỹ thuật kiểm chứng được (hành vi API, giao thức, ngưỡng, định nghĩa, phiên bản) có `{eN}` **trong câu, trước dấu chấm**. Câu có hai ý thì mỗi ý cần nguồn đỡ, hoặc tách thành hai câu.
- Ba loại:
  - `nguon`: có `url:` và `ghi-chu:` nói trang đó khẳng định gì.
  - `chua-kiem`: bắt buộc có `ghi-chu:` nêu vì sao chưa kiểm.
  - `chay`: chỉ dùng khi bạn thật sự viết repro trong `content/repro/<id>/`. Không bắt buộc.
- **Đối chiếu nguyên văn.** Ưu tiên link đã có trong trang ôn. Với mọi URL `nguon`, tải trang về và tìm đúng một đoạn liền của ý bạn dựa vào:

  ```bash
  curl -sL -A "Mozilla/5.0" "<url>" | sed 's/<[^>]*>//g' | grep -F "<đoạn nguyên văn>"
  ```

  Không tìm thấy nguyên văn thì đổi nguồn khác, viết lại câu cho đúng mức nguồn nói, hoặc hạ xuống `chua-kiem`. Không dẫn URL chưa mở được, không tự ghép anchor `#…`.
- Nhận định kinh nghiệm chung thì dùng `chua-kiem`, và câu văn phải nói rõ đó là kinh nghiệm.
- Mọi bằng chứng phải được dùng ít nhất một lần.
- Giá trị YAML có `: ` hoặc `#` thì đặt trong ngoặc kép.
- **Quy tắc con số:** câu có số kèm đơn vị (ms, s, giây, phút, %, KB, MB, GB, KiB, MiB, GiB, fps, req/s, millisecond(s), second(s), minute(s), percent, phần trăm) phải có `{eN}` trong cùng câu, trước dấu chấm. Mỗi dòng gạch đầu dòng tính là một câu.

## Thuật ngữ

- `[[Thuật ngữ]]` cho từ cần giải nghĩa, phân biệt hoa thường. Đã có trong `content/tu-vung.yaml` (tìm không phân biệt hoa thường) thì dùng **đúng tên đó**, không định nghĩa lại.
- Thuật ngữ mới ghi vào `content/.nhap/tu-vung-<id>.yaml` (mỗi câu một file). Bắt buộc có `vi`, `en`, `phat-am` (IPA); tùy chọn `day-du`, `vi-du`. Mỗi thuật ngữ trong file nháp phải được dùng bằng `[[…]]`.

## Mermaid

- Nhãn có `()`, `{}`, `/`, `:` thì đặt trong ngoặc kép, ví dụ `A["fetch(url)"]`.
- Không dùng `;` trong nhãn. Không đặt id node là `end`.
- Trong `sequenceDiagram` và `stateDiagram`, không dùng ngoặc kép trong nhãn.

## Kiểm trước khi nộp

Chạy từ gốc repo, lặp tới khi in `✓ Câu hợp lệ`:

```bash
npm run kiem-cau -- "content/cau-hoi/<mang>/<id>.md" "content/.nhap/tu-vung-<id>.yaml"
```

Không có thuật ngữ mới thì bỏ tham số thứ hai. Nếu lệnh báo thuật ngữ nháp "đã có ở tu-vung.yaml nhưng khác …" hoặc "chỉ khác hoa thường": xóa thuật ngữ đó khỏi file nháp và dùng đúng tên đã có.

Sau đó chạy hai lệnh sau. Chỉ xử lý những dòng `✗` nói về file của bạn, vì các agent khác đang viết song song:

```bash
npm run d2 -- quet-nfc
D2_CONTENT_DIR=content/.nhap npm run d2 -- quet-nfc
```

## Ràng buộc

- Ghi file bằng công cụ Write/Edit, không dùng heredoc hay `echo` trong shell.
- Văn bản là Unicode NFC, xuống dòng LF, không BOM, không có ký tự vô hình.
- Không HTML thô trong văn xuôi: thẻ HTML phải nằm trong backtick.
- Chỉ tạo hoặc sửa các file của câu được giao: `content/cau-hoi/<mang>/<id>.md`, `content/.nhap/tu-vung-<id>.yaml` và (nếu có) `content/repro/<id>/`.
- **Không** sửa `content/tu-vung.yaml`, `on-tap/`, câu khác, `package.json`. Không `git add`, không `git commit`, không cài gói.
- Phiên bản hiện hành tính tại ngày được giao. Không khuyên dùng API đã deprecated.
