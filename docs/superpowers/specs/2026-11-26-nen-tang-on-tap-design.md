# Thiết kế: Nền tảng ôn phỏng vấn Senior Frontend (dự án con 1)

Ngày: 2026-11-26 · Trạng thái: đã duyệt từng phần qua brainstorming, chờ duyệt bản viết

## 1. Bối cảnh và mục tiêu

Repo cũ đã được xóa (commit `a07c929`, bản cuối trước khi xóa là `0a13bf5`). Repo cũ có ba vấn đề:
ba bản ngôn ngữ lệch nhau, phần lớn là trắc nghiệm thuộc lòng, và nhiều khẳng định không có nguồn.

Người dùng nhắm vị trí **Senior Frontend**. Họ muốn kiến thức tổng quan, chủ yếu frontend nhưng
phủ cả backend và hạ tầng. Tài liệu cần song ngữ Việt và Anh, bản tiếng Anh có từ vựng chuyên
ngành, và có giao diện để ôn.

Ba yêu cầu bắt buộc về nội dung:

- **Có sơ đồ:** mỗi câu có ít nhất một sơ đồ.
- **Viết theo tình huống thực chiến:** mở bằng một sự cố production có số liệu, rồi đi theo cách
  người có kinh nghiệm debug. Không bịa giai thoại cá nhân; tình huống được trình bày là tình huống.
- **Tin được vì kiểm được:** mỗi khẳng định gắn một trong ba nhãn bằng chứng:
  🧪 đã chạy (có repro), 📖 có nguồn (link tài liệu gốc), 💭 kinh nghiệm chung, chưa kiểm.

## 2. Phân rã dự án

| Dự án con | Phạm vi |
|---|---|
| **1 (spec này)** | Khuôn nội dung, bước build và kiểm tra, web app đợt 1, 3 câu mẫu hoàn chỉnh |
| 2..N | Nội dung theo đợt, mỗi đợt 1–2 mảng, mỗi đợt có spec và kế hoạch riêng |
| Web app đợt 2 | Ghi chú, phỏng vấn thử, trắc nghiệm nhanh, ghi âm luyện nói |

### Bản đồ kiến thức: 14 mảng và tầng độ sâu

| # | Mảng | Tầng |
|---|---|---|
| 1 | JavaScript và runtime (gồm TypeScript) | Sâu |
| 2 | Trình duyệt và nền tảng web | Sâu |
| 3 | HTML, CSS, Accessibility | Sâu |
| 4 | React và framework | Sâu |
| 5 | Hiệu năng | Sâu |
| 6 | Testing và chất lượng | Sâu |
| 7 | Frontend system design | Sâu |
| 8 | Mạng và bảo mật web | Sâu |
| 9 | Backend cho frontend dev (Node, API, DB, cache, queue, Kafka) | Vững; Kafka ở mức Khái niệm |
| 10 | Build, deploy, hạ tầng (Docker, CI/CD, CDN, Kubernetes) | Khái niệm |
| 11 | System design full-stack | Vững |
| 12 | Làm việc cùng AI | Sâu |
| 13 | Xây tính năng AI | Sâu |
| 14 | Senior và behavioral | Sâu |

Ý nghĩa các tầng:

- **Sâu:** đủ để bị đào 3–4 câu liên tiếp.
- **Vững:** đủ để thiết kế và tranh luận.
- **Khái niệm:** đủ để trao đổi với team backend hoặc DevOps.

Một mảng có thể được nâng tầng sau này mà không phải viết lại.

## 3. Kiến trúc

```mermaid
flowchart LR
  subgraph C[content/]
    Q[cau-hoi/&lt;mang&gt;/*.md]
    G[tu-vung.yaml]
    R[repro/&lt;id&gt;/]
    M[mang.yaml]
  end
  B[scripts/build-content<br/>1. kiểm tra, lỗi là dừng<br/>2. sinh JSON]
  subgraph A[app/ Vite + React + TS]
    UI[6 trang]
    DB[(IndexedDB)]
  end
  C --> B --> J[questions.json<br/>glossary.json<br/>search-index.json] --> A
```

```
content/            nội dung: Markdown, YAML, repro
scripts/            build-content: kiểm tra và sinh JSON
app/                web app React
docs/superpowers/   spec và kế hoạch
.github/workflows/  CI
```

- App **không có server**. App chỉ đọc JSON tĩnh; tiến độ người dùng nằm trong IndexedDB.
- Phát hành hai bản:
  - GitHub Pages. Chỉ bật sau khi người dùng xác nhận, vì nội dung sẽ công khai.
  - Bản **một file HTML** chạy offline bằng `file://`.

## 4. Định dạng nội dung

### 4.1 File câu hỏi: `content/cau-hoi/<mang>/<id>.md`

Mỗi file gồm frontmatter và ba khối `:::vi`, `:::en`, `:::bang-chung`.

````markdown
---
id: perf-03
mang: hieu-nang
tang: sau                 # sau | vung | khai-niem
tags: [inp, react-render]
lien-quan: [react-05, browser-02]
cap-nhat: 2026-11-25
---

:::vi
# Gõ vào ô tìm kiếm thấy khựng, INP 480ms
## Tình huống
Chỉ số [[INP]] ở p75 là 480ms {e1}, ngưỡng tốt là ≤ 200ms {e2}.
## Câu hỏi
## Sơ đồ
```mermaid
flowchart LR ...
```
## Cách xử lý
## Bẫy: cách sửa hiển nhiên mà sai
## Đánh đổi
## Câu đào sâu
## Trả lời mẫu 60 giây
:::

:::en
# Typing in the search box feels janky, INP 480ms
## Scenario
## Question
## Diagram
## How to approach it
## Trap: the obvious fix that is wrong
## Trade-offs
## Follow-up questions
## 60-second model answer
:::

:::bang-chung
- id: e1
  loai: chay              # chay | nguon | chua-kiem
  repro: repro/perf-03/
- id: e2
  loai: nguon
  url: https://web.dev/articles/inp
:::
````

- **8 mục bắt buộc**, đúng thứ tự, có mặt ở cả hai khối ngôn ngữ.
- Sơ đồ viết riêng trong từng ngôn ngữ để nhãn trên sơ đồ đúng ngôn ngữ; số sơ đồ của hai khối phải bằng nhau.
- `{eN}` là tham chiếu tới bằng chứng. `[[Thuật ngữ]]` là tham chiếu tới `tu-vung.yaml`.
- Câu tiếng Anh trong mục "60-second model answer" là câu mẫu cho tính năng luyện nói ở đợt 2.

### 4.2 Từ vựng: `content/tu-vung.yaml`

```yaml
INP:
  day-du: Interaction to Next Paint
  vi: Độ trễ từ lúc tương tác tới khi khung hình kế tiếp được vẽ
  en: Measures responsiveness across all interactions on a page
  phat-am: /aɪ ɛn ˈpiː/      # đọc từng chữ cái
  vi-du: "We brought p75 INP down from 480ms to 150ms."
```

Các trường `day-du` và `vi-du` là tùy chọn, các trường còn lại bắt buộc. Danh sách từ vựng trong
app được sinh từ file này; mỗi từ kèm danh sách các câu hỏi có dùng nó.

### 4.3 Repro: `content/repro/<id>/`

Mỗi thư mục có `README.md` gồm ba mục: mục đích, lệnh chạy, kết quả kỳ vọng. Thư mục có
`run.mjs` (chạy bằng Node) thì CI tự chạy và so kết quả. Repro cần trình duyệt hoặc DevTools thì
người dùng chạy tay theo README. CI chỉ kiểm tra README có đủ ba mục.

### 4.4 Danh mục mảng: `content/mang.yaml`

Liệt kê 14 mảng theo bảng ở mục 2. Mỗi mảng có `id` (ví dụ `hieu-nang`), tên tiếng Việt, tên
tiếng Anh, nhóm (lõi frontend / ngoài frontend / thời AI và senior), tầng mặc định và thứ tự hiển thị.

## 5. Bước build: `scripts/build-content`

Bước này viết bằng TypeScript và chạy bằng `npm run content`. Lệnh `npm run build` của app gọi nó trước.

**Kiểm tra.** Có lỗi là dừng build. Thông báo lỗi ghi rõ file, dòng và lý do.

1. Frontmatter hợp lệ: `id` khớp tên file và là duy nhất; `mang` có trong `mang.yaml`; `tang` hợp lệ.
2. Có đủ hai khối `vi` và `en`. Mỗi khối có đủ 8 mục, đúng thứ tự. Số sơ đồ Mermaid ở hai khối bằng nhau, và mỗi khối có ít nhất một sơ đồ. Không được có nội dung giữa tiêu đề # và mục ## đầu tiên.
3. Mọi `[[thuật ngữ]]` đều có trong `tu-vung.yaml`.
4. Mọi `{eN}` đều trỏ tới một bằng chứng có thật, và mọi bằng chứng đều được dùng ít nhất một lần.
5. Bằng chứng `chay` phải có thư mục repro tồn tại, với README đủ ba mục. Bằng chứng `nguon` phải có `url` dạng `https://`.
6. Mọi id trong `lien-quan` đều tồn tại.
7. **Quy tắc con số:** câu nào có số kèm đơn vị (ms, s, giây, phút, milliseconds, seconds, minutes, KB/MB/GB, KiB/MiB/GiB, %, phần trăm, percent, req/s, fps — không phân biệt hoa thường) thì phải có `{eN}` trong cùng câu. Câu được ngắt tại `.` `!` `?` (khi theo sau là khoảng trắng) hoặc xuống dòng, nên hãy đặt `{eN}` trước dấu chấm và trước các chữ viết tắt như v.v., e.g. Ngoại lệ là frontmatter, dòng tiêu đề (#, ##) và các khối code (gồm cả sơ đồ Mermaid). Quy tắc này là heuristic: nó chặn loại khẳng định dễ bịa nhất là số liệu, chứ không bắt được mọi khẳng định.
8. Thẻ HTML trong văn xuôi (ngoài code) bị cấm — viết trong backtick.

Kiểm tra link chết bằng request mạng **không** nằm trong build. Việc này chạy thành job CI riêng
mỗi tuần và chỉ cảnh báo, không chặn build.

**Sinh dữ liệu.** Build sinh ba file:

- `questions.json`: frontmatter, HTML đã render của mỗi ngôn ngữ, danh sách bằng chứng, mã băm nội dung.
- `glossary.json`: danh sách thuật ngữ, mỗi thuật ngữ kèm các câu dùng nó.
- `search-index.json`: chỉ mục MiniSearch dựng sẵn, đã bỏ dấu tiếng Việt.

## 6. Web app (đợt 1)

### 6.1 Các trang (hash routing)

Lý do dùng hash routing: bản một file mở bằng `file://` không dùng được History API.

| Route | Nội dung |
|---|---|
| `#/` | Hôm nay: số câu đến hạn, tiến độ theo mảng, nút "Bắt đầu ôn" |
| `#/mang/:mang` | Danh sách câu của mảng, lọc theo tầng và trạng thái (chưa học / đến hạn / chắc) |
| `#/cau/:id` | Đọc câu, ẩn và hiện đáp án, tự chấm, xem bằng chứng, câu liên quan |
| `#/tu-vung` | Danh sách thuật ngữ và chế độ flashcard |
| `#/tim?q=` | Tìm kiếm cả hai ngôn ngữ. Mặc định chỉ tìm trong đề bài (tiêu đề, "Tình huống", "Câu hỏi", tags) để không lộ đáp án; có nút "Tìm cả trong đáp án" để mở rộng ra mọi mục. Trạng thái nút nằm trên URL (`&dapAn=1`) |
| `#/cai-dat` | Ngôn ngữ, sáng/tối, xuất và nhập sao lưu |

### 6.2 Hành vi chính

- **Bố cục:** thanh trên cùng (tìm kiếm, Hôm nay, Từ vựng, VI/EN, cài đặt), thanh bên liệt kê 14 mảng có tiến độ và bộ lọc tầng. Trên màn hình hẹp, thanh bên thu lại thành menu.
- **Phần được hiện trước khi bấm "Hiện đáp án":** tiêu đề, "Tình huống", "Câu hỏi". Các mục còn lại ẩn tới khi bấm.
- **Thuật ngữ:** rê chuột hoặc focus vào thuật ngữ sẽ hiện tên đầy đủ, nghĩa và phiên âm. Nhãn bằng chứng bấm được để xem chi tiết.
- **Tự chấm 3 mức** ngay sau khi hiện đáp án.
- **Phím tắt:** `Space` hiện đáp án; `1`, `2`, `3` để chấm.
- **Câu đã cập nhật:** nếu mã băm nội dung khác lần ôn gần nhất, câu hiện nhãn "Đã cập nhật, nên ôn lại".

### 6.3 Thuật toán lịch ôn

Đây là hàm thuần `lenLich(trangThaiCu, diem, homNay)`.

| Điểm | Khoảng ôn lại |
|---|---|
| Chưa | 1 ngày |
| Tạm | 3 ngày |
| Chắc | lấy khoảng trước nhân 2, tối thiểu 7 ngày, tối đa 60 ngày |

Ngày đến hạn tính theo ngày lịch giờ địa phương. Flashcard từ vựng dùng cùng thuật toán này,
nhưng lưu ở kho riêng.

### 6.4 Lưu trữ

Lưu trữ dùng IndexedDB qua thư viện `idb`, gồm ba kho:

- `tien-do`, khóa là id câu, giá trị gồm: `soLanOn`, `diemGanNhat`, `khoangNgay`, `hanOn`, `lichSu[]`, `maBamDaOn`.
- `the-tu-vung`, khóa là thuật ngữ, cùng cấu trúc với `tien-do`.
- `cai-dat`.

### 6.5 Xử lý lỗi

- **IndexedDB không dùng được:** app chuyển sang lưu trong bộ nhớ và hiện băng cảnh báo cố định "Tiến độ sẽ không được lưu, hãy xuất file sao lưu".
- **Sao lưu:** file JSON có trường `phienBan`. Khi nhập, dữ liệu được kiểm tra cấu trúc trước; file sai thì bị từ chối kèm lý do, và dữ liệu hiện có không bị đụng tới. Người dùng chọn chế độ:
  - **gộp:** với mỗi khóa, giữ bản có `lichSu` mới hơn;
  - **ghi đè:** thay toàn bộ.
- **Câu bị xóa khỏi nội dung:** tiến độ của câu đó được giữ nhưng ẩn, không gây lỗi.
- **Sơ đồ Mermaid lỗi cú pháp:** build bắt được bằng cách parse thử từng sơ đồ. Nếu lỗi vẫn lọt qua, app hiện mã nguồn sơ đồ kèm thông báo, thay vì làm trắng cả trang.

### 6.6 Hiệu năng

- Thư viện Mermaid chỉ tải khi mở trang có sơ đồ.
- Bản một file nhúng mọi thứ nên dung lượng chấp nhận được ở mức vài MB.
- Bản Pages tách chunk theo route.

## 7. Kiểm thử và CI

| Tầng | Công cụ | Phạm vi |
|---|---|---|
| Unit | Vitest | Thuật toán lịch ôn; trình kiểm tra nội dung (bộ fixture đúng và sai cho từng quy tắc ở mục 5); bỏ dấu khi tìm kiếm; kiểm tra file sao lưu |
| Component | Vitest + Testing Library | Ẩn và hiện đáp án; chấm cập nhật hạn ôn; chuyển VI/EN; hiện nghĩa thuật ngữ; phím tắt |
| E2E | Playwright | Mở câu, hiện đáp án, chấm, tải lại trang thấy tiến độ còn; xuất rồi nhập lại; bản một file mở được bằng `file://`; quét accessibility bằng axe trên 6 trang |

- **Accessibility:** điều khiển được hoàn toàn bằng bàn phím, độ tương phản đạt WCAG AA, tôn trọng `prefers-reduced-motion`.
- **CI** (GitHub Actions). Mỗi lần push:
  1. `npm run content`;
  2. chạy các repro có `run.mjs`;
  3. chạy unit và component test;
  4. build;
  5. chạy E2E.
- Job kiểm tra link chạy hằng tuần.
- Job deploy Pages để ở trạng thái tắt cho tới khi người dùng xác nhận.

## 8. Bàn giao của dự án con 1

1. `content/` có `mang.yaml` đủ 14 mảng, và `tu-vung.yaml` chứa các thuật ngữ mà 3 câu mẫu dùng.
2. `scripts/build-content` đủ 7 quy tắc kiểm tra, mỗi quy tắc có test.
3. Web app đợt 1 đủ 6 trang và các hành vi ở mục 6.
4. Ba câu mẫu hoàn chỉnh, cả hai ngôn ngữ:
   - `perf-03`: INP 480ms khi gõ tìm kiếm. Tầng Sâu, có repro chạy trong trình duyệt.
   - `ai-01`: hủy giữa chừng luồng chat AI đang stream (AbortController, SSE). Tầng Sâu, có repro Node mà CI chạy.
   - `be-01`: khi nào cần Kafka thay vì một hàng đợi đơn giản. Tầng Khái niệm, bằng chứng 📖 từ tài liệu chính thức.
5. README gốc (song ngữ) gồm ba phần: cách chạy app, cách viết một câu mới, và ý nghĩa ba nhãn bằng chứng.
6. CI chạy xanh.

## 9. Ngoài phạm vi

- Nội dung các mảng ngoài 3 câu mẫu.
- Tính năng đợt 2.
- Đồng bộ tiến độ giữa nhiều thiết bị (ngoài cách xuất và nhập file).
- Tài khoản người dùng và server.
