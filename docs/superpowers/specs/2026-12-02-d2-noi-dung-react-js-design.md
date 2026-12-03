# Thiết kế: D2 — Đợt nội dung React và JS runtime, quy trình nhiều agent

Ngày: 2026-12-02 · Trạng thái: đã duyệt từng phần qua brainstorming, chờ duyệt bản viết

## 1. Bối cảnh và mục tiêu

Hiện repo chỉ có 3 câu mẫu (`perf-03`, `ai-01`, `be-01`), viết theo khuôn ở spec
`2026-11-26-nen-tang-on-tap-design.md` mục 4, và giao diện đã làm xong ở D1. D2 là đợt nội dung
đầu tiên, nhắm hai mảng tầng Sâu được hỏi nhiều nhất trong phỏng vấn Senior Frontend:

| Mảng | `mang` | Số câu |
|---|---|---|
| React và framework | `react` | khoảng 30 |
| JavaScript và runtime (gồm TypeScript) | `js-runtime` | khoảng 30 |

Lý do chọn khoảng 30 câu mỗi mảng:

- Mỗi câu gồm tình huống, câu hỏi chính và 3–5 câu đào sâu, tương đương 8–15 phút phỏng vấn thật.
- Một vòng technical kéo dài 2 tiếng trở lên đi qua nhiều chủ đề rút từ nhiều mảng.
- Vì vậy mỗi mảng tầng Sâu cần một bản đồ chủ đề đủ rộng để người ôn không bị bất ngờ.

Đổi tên: game hóa trước đây là D2, nay đổi thành **D3**. D3 chưa có spec.

## 2. Nguyên tắc nội dung (không đổi)

Giữ nguyên toàn bộ khuôn và quy tắc ở spec nền mục 4–5:

- 8 mục song ngữ, có sơ đồ.
- `{eN}` và `[[thuật ngữ]]`.
- 3 nhãn bằng chứng.
- Quy tắc con số: có số liệu thì phải có nguồn.
- Không có HTML thô.
- Không bịa giai thoại; tình huống được trình bày là tình huống.

Phong cách: viết như người đã thực chiến, không viết kiểu sách vở.

## 3. Bốn vai agent

| Vai | Đầu vào | Đầu ra | Không được thấy |
|---|---|---|---|
| **Tìm câu hỏi** | Mảng, tầng, các câu đã có | Bản đồ chủ đề (mục 4) | — |
| **Viết** | Một mục trong bản đồ, khuôn nội dung, câu mẫu | File câu `.md`, repro nếu có, file thuật ngữ nháp | — |
| **Kiểm sự thật** | File câu | Báo cáo từng khẳng định (mục 6) | Lý do của người viết, báo cáo của nhà tuyển dụng |
| **Nhà tuyển dụng** | File câu, mục bản đồ | Phiếu chấm (mục 7) | Lý do của người viết, báo cáo kiểm sự thật |

Hai vai kiểm làm việc độc lập để không dẫn dắt nhau. Mọi agent dùng model mạnh nhất (Opus).

## 4. Bước 0: Bản đồ chủ đề

Agent tìm câu hỏi tạo hai file:

- `content/ban-do/react.yaml`
- `content/ban-do/js-runtime.yaml`

Mỗi mục trong file có dạng:

```yaml
- id: react-07                # đặt trước, duy nhất, không trùng id câu đã có
  tang: sau
  nhom: render-va-memo        # nhóm chủ đề trong mảng
  tinh-huong: "Danh sách 5.000 dòng render lại toàn bộ mỗi khi gõ vào ô lọc."
  vi-sao-senior: "Phải đọc được Profiler và chọn giữa memo, tách state, virtualize, không rải useMemo."
  dau-vet:                    # chứng minh chủ đề có thật ở tầm senior
    - loai: nguon             # nguon | chua-kiem
      url: https://...
      ghi-chu: "Tài liệu react.dev cảnh báo ..."
  lien-quan: [react-03, perf-03]
  trang-thai: cho-viet        # cho-viet | dang-viet | xong | bo
```

Quy tắc của trường `dau-vet`:

- Mỗi mục có ít nhất một dấu vết kiểm được. Dấu vết có thể là:
  - đề hoặc bài chia sẻ phỏng vấn công khai;
  - issue, changelog hoặc postmortem của React, Node hay trình duyệt;
  - tài liệu chính thức cảnh báo về chính lỗi đó.
- Mục không tìm được dấu vết thì ghi `loai: chua-kiem` kèm lý do, và người dùng quyết có giữ mục đó hay không.

Một agent riêng mở từng link trong bản đồ để xác nhận link sống và đúng nội dung. Link chết hoặc lạc đề thì bị gỡ.

Mục `tinh-huong` là **gợi ý tình huống**, không phải số liệu đã đo. Khi viết câu, mọi con số trong tình huống vẫn phải theo quy tắc con số.

**Cổng duyệt:** người dùng duyệt bản đồ (thêm, bớt, sắp lại) trước khi viết câu nào. Bản đồ được commit vào repo để các đợt sau dùng tiếp.

Bản đồ không được build vào app. Kiểm tra định dạng bản đồ nằm trong `npm run content`, gồm:

- schema;
- id duy nhất;
- `lien-quan` trỏ tới id có trong bản đồ hoặc trong câu đã có;
- `url` dạng https.

## 5. Bước 1: Viết

Mỗi câu được viết từ một mục bản đồ có `trang-thai: cho-viet`, theo câu mẫu `perf-03` và `ai-01`.

- **Repro 🧪.** Câu nào khẳng định hành vi đo hoặc chạy được (thứ tự event loop, số lần render, rò rỉ bộ nhớ…) thì ưu tiên làm repro:
  - repro Node `run.mjs` để CI tự chạy;
  - repro trình duyệt kèm README đủ 3 mục.
- **`lien-quan` trong câu.** Chỉ được chứa id của câu đã viết hoặc của câu cùng lô. Các liên kết còn lại nằm trong bản đồ, và được thêm vào câu khi câu kia được viết xong ở bước gộp của lô sau. Quy tắc 6 (mọi `lien-quan` phải tồn tại) vì vậy luôn đúng khi build.
- **Thuật ngữ mới.** Agent viết **không** sửa `content/tu-vung.yaml`. Thuật ngữ mới ghi vào `content/.nhap/tu-vung-<id>.yaml`. Thư mục `content/.nhap/` được `.gitignore`. Bước gộp (mục 8) đưa thuật ngữ vào `tu-vung.yaml` và xử lý trùng lặp.
- **Kiểm tra trước khi nộp.** Agent chạy `npm run kiem-cau -- <file câu> <file thuật ngữ nháp>` (mục 9). Lệnh này chạy đủ 8 quy tắc cho một câu, coi thuật ngữ nháp như đã có trong `tu-vung.yaml`, và **không ghi gì** ra `generated/`. Nhờ vậy nhiều agent chạy song song không đè lên nhau, và câu nộp lên đã qua kiểm tra định dạng.

## 6. Bước 2: Kiểm sự thật

Cách làm giống các lần kiểm chứng ở dự án con 1:

- Tách bài thành từng khẳng định, ở cả bản VI lẫn bản EN.
- Với mỗi khẳng định, mở nguồn được dẫn (hoặc chạy repro) và đối chiếu.
- Gán kết quả cho từng khẳng định: **ĐẠT**, **SAI**, **THIẾU NGUỒN** hoặc **LỆCH VI/EN**, kèm trích dẫn nguyên văn từ nguồn.
- Kiểm thêm: nguồn có đúng phiên bản hiện hành không (React 19, Node hiện tại, chuẩn ECMAScript và TypeScript hiện hành), và có API nào đã deprecated không.

Đầu ra là `content/.nhap/kiem-<id>.json`. Câu chỉ đạt khi không còn mục nào SAI, THIẾU NGUỒN hay LỆCH.

Điều chỉnh sau câu thử react-09 (khoảng 1,16 triệu token, khoảng 5 giờ cho một câu): khẳng định được kê theo **đoạn có bằng chứng** chứ không theo từng câu, tức mỗi cặp (đoạn, `eN`) cần một khẳng định trích câu then chốt của đoạn (gộp được nhiều `eN` khi trích chứa đủ các `{eN}`), vai kiểm vẫn đọc hết đoạn và báo SAI nếu bất kỳ ý nào sai, và đối chiếu nguồn bằng bản `tai-nguon` thay vì `curl` lại từng trích; các lớp chặn còn giữ: phủ đủ mọi `eN`, trích bài nguyên văn, đối ứng VI/EN, trích nguồn bắt buộc và phải có trên trang đã tải, schema, đúng câu và vòng.

## 7. Bước 3: Nhà tuyển dụng

Agent đóng vai một Lead Frontend đang phỏng vấn ứng viên Senior. Người này đã tự xử lý những sự cố như trong đề.

Mỗi tiêu chí chấm từ 1 đến 4:

| # | Tiêu chí | 4 điểm | 1–2 điểm |
|---|---|---|---|
| 1 | Đúng tầm senior | Buộc phải suy xét đánh đổi, chẩn đoán hoặc thiết kế | Học thuộc định nghĩa là trả lời được |
| 2 | Thực chiến | Đi theo trình tự đo → khoanh vùng → sửa → kiểm lại, có công cụ cụ thể | Chỉ liệt kê kiến thức |
| 3 | Đánh đổi | Nêu khi nào không nên dùng và cái giá phải trả | Chỉ có một giải pháp "đúng" |
| 4 | Bẫy có thật | Lỗi mà mid-level hay mắc, kèm lý do sai | Bẫy hiển nhiên hoặc là người rơm |
| 5 | Chịu được hỏi dồn | Agent đặt 3 câu hỏi dồn; nội dung đủ để trả lời cả ba | Hỏi thêm một câu là hết |
| 6 | Trả lời mẫu 60 giây | Nói thành lời nghe tự nhiên, có cấu trúc, không quá 60 giây | Nghe như giáo trình hoặc quá dài |

**Đạt khi:** tổng ≥ 20/24 và không tiêu chí nào dưới 3.

**Cờ đỏ**, dính một cái là trượt, bất kể điểm:

- Bịa giai thoại hoặc số liệu không có nguồn.
- Lời khuyên lỗi thời hoặc trái với tài liệu chính thức hiện hành.
- Đáp án không trả lời đúng câu hỏi.
- Hai bản VI và EN nói khác nhau.

Đầu ra là `content/.nhap/cham-<id>.json`, gồm:

- điểm từng tiêu chí, mỗi điểm kèm trích dẫn nguyên văn câu trong bài làm căn cứ;
- 3 câu hỏi dồn, mỗi câu ghi đoạn trả lời được hoặc "không trả lời được";
- cờ đỏ, nếu có;
- danh sách việc cần sửa, cụ thể tới từng đoạn.

## 8. Lô, vòng sửa và gộp

- **Kích thước lô.** Mỗi lô gồm 10 câu, tối đa 5 câu chạy song song. Có 6 lô: lô 1–3 cho `react`, lô 4–6 cho `js-runtime`. Người dùng có thể đổi thứ tự lô khi duyệt bản đồ.
- **Vòng sửa.** Câu trượt bất kỳ bước kiểm nào thì quay lại agent viết, kèm hai báo cáo. Sau khi sửa, cả hai bước kiểm chạy lại từ đầu. Tối đa **2 vòng sửa**. Sau 2 vòng vẫn trượt thì câu được đánh dấu `can-nguoi-quyet` và để người dùng xử lý.
- **Điều phối.** Mỗi lô chạy bằng một Workflow (kịch bản điều phối agent chạy nền). Agent chỉ ghi file, không commit.
- **Gộp cuối lô** (controller làm):
  1. Gộp các file thuật ngữ nháp vào `tu-vung.yaml`, bỏ trùng, giữ thứ tự chữ cái.
  2. Cập nhật `trang-thai` trong bản đồ.
  3. Chạy `npm run content`, `npm run repro`, `npm test`, `npm run build` và `npm run e2e:noi-dung`.
  4. Quét NFC và ký tự vô hình.
  5. Commit lên nhánh `d2-lo-<n>`.
- **Cổng duyệt lô.** Người dùng đọc từng câu, kèm phiếu chấm và báo cáo kiểm. Chỉ khi người dùng duyệt thì lô mới được gộp vào `main`, và lô sau mới bắt đầu.

## 9. Thay đổi về code

Chỉ có những thay đổi nhỏ để hỗ trợ quy trình:

1. **Schema và kiểm tra bản đồ** trong `scripts/content/`, chạy cùng `npm run content`, có test fixture đúng và sai.
2. **`content/.nhap/`** được thêm vào `.gitignore`.
3. **Script gộp thuật ngữ nháp:** `npm run gop-tu-vung`, có test.
4. **Lệnh kiểm một câu:** `npm run kiem-cau -- <file câu> [file thuật ngữ nháp]`, có test. Lệnh dùng lại các quy tắc hiện có. Với `lien-quan`, nó chấp nhận cả id có trong bản đồ, không chỉ id câu đã viết. Lệnh chỉ đọc, không ghi file.
5. **Mẫu prompt cho 4 vai** đặt ở `docs/superpowers/d2/prompt-*.md`, để mọi lô dùng cùng một mẫu và có thể review.

Không đổi app, khuôn câu hỏi hay pipeline build.

## 10. Chi phí và điểm dừng

| Giai đoạn | Số lượt agent ước tính |
|---|---|
| Bản đồ (2 mảng + kiểm link) | khoảng 4 |
| Mỗi lô 10 câu | khoảng 40–60 |
| Cả đợt (6 lô) | khoảng 250–350 |

Mỗi lô chỉ chạy sau khi lô trước được duyệt. Người dùng có thể dừng ở bất kỳ lô nào.

## 11. Kiểm thử

- Test unit cho schema bản đồ và cho script gộp thuật ngữ.
- Mỗi lô phải qua toàn bộ kiểm tra nội dung hiện có: 8 quy tắc, repro, build, và E2E vẽ sơ đồ trên nội dung thật.
- CI xanh trên nhánh lô trước khi gộp.

## 12. Ngoài phạm vi

- Các mảng khác ngoài `react` và `js-runtime`.
- Game hóa (D3).
- Thay đổi giao diện hay khuôn câu hỏi.
- Tự động gộp vào `main` khi người dùng chưa duyệt.
