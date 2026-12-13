# Ôn phỏng vấn Senior Frontend: Senior và behavioral

**Cách dùng trang này.** Trang này dành cho vòng behavioral (hỏi về hành vi trong quá khứ), vòng nói chuyện với hiring manager và vòng về kỹ năng lãnh đạo kỹ thuật. Mỗi mục gồm phần cốt lõi, một sơ đồ khung tư duy, phần **khung trả lời** có chỗ trống `[…]` để bạn tự điền trải nghiệm thật, các câu hỏi hay gặp kèm câu hỏi dồn, rồi bẫy và đánh đổi. Lần đầu nên đọc tuần tự, mỗi buổi 3–4 mục, và vừa đọc vừa điền ngân hàng câu chuyện ở [§2](#2-khung-star-car-và-ngân-hàng-câu-chuyện). Trước giờ phỏng vấn chỉ cần đọc bảng "Ôn nhanh 1 trang" ở cuối.

**Dấu 💭** đánh dấu lời khuyên suy từ kinh nghiệm, chưa có nguồn trực tiếp. Mảng này phần lớn là kinh nghiệm, nên 💭 xuất hiện nhiều. Các khẳng định có thể kiểm (định nghĩa STAR, blameless postmortem, khung leveling, nguyên tắc code review của Google…) đều có link nguồn ở mục "Đọc sâu" và đã được mở để đối chiếu.

**Về ví dụ.** Trang này không kể câu chuyện nào như thể có thật. Mọi ví dụ đều là khung câu có chỗ trống, hoặc được ghi rõ *ví dụ giả định*. Câu chuyện trong phòng phỏng vấn phải là của bạn: người phỏng vấn giỏi sẽ hỏi dồn tới chi tiết mà chỉ người trong cuộc mới trả lời được 💭.

## Mục lục

0. [Bức tranh tổng: các vòng behavioral chấm gì](#0-bức-tranh-tổng-các-vòng-behavioral-chấm-gì)
1. [Senior khác mid ở đâu](#1-senior-khác-mid-ở-đâu)
2. [Khung STAR, CAR và ngân hàng câu chuyện](#2-khung-star-car-và-ngân-hàng-câu-chuyện)
3. [Xung đột và bất đồng kỹ thuật](#3-xung-đột-và-bất-đồng-kỹ-thuật)
4. [Thất bại, sự cố và blameless postmortem](#4-thất-bại-sự-cố-và-blameless-postmortem)
5. [Ra quyết định khi thiếu dữ liệu](#5-ra-quyết-định-khi-thiếu-dữ-liệu)
6. [Dẫn dắt dự án, ước lượng và trễ hạn](#6-dẫn-dắt-dự-án-ước-lượng-và-trễ-hạn)
7. [Mentoring và nâng đội](#7-mentoring-và-nâng-đội)
8. [Làm việc với PM, designer và backend](#8-làm-việc-với-pm-designer-và-backend)
9. [Nợ kỹ thuật và thuyết phục ưu tiên](#9-nợ-kỹ-thuật-và-thuyết-phục-ưu-tiên)
10. [RFC, design doc và ADR](#10-rfc-design-doc-và-adr)
11. [Văn hóa code review](#11-văn-hóa-code-review)
12. [Nhận và cho feedback](#12-nhận-và-cho-feedback)
13. [Vì sao rời công ty cũ, vì sao chọn chúng tôi](#13-vì-sao-rời-công-ty-cũ-vì-sao-chọn-chúng-tôi)
14. [Câu hỏi ngược cho nhà tuyển dụng](#14-câu-hỏi-ngược-cho-nhà-tuyển-dụng)
15. [Đàm phán offer](#15-đàm-phán-offer)
16. [Phỏng vấn bằng tiếng Anh](#16-phỏng-vấn-bằng-tiếng-anh)
17. [Ôn nhanh 1 trang](#17-ôn-nhanh-1-trang)
18. [Thuật ngữ Anh–Việt](#18-thuật-ngữ-anhviệt)

---

## 0. Bức tranh tổng: các vòng behavioral chấm gì

Vòng kỹ thuật hỏi "bạn có làm được không". Vòng behavioral hỏi "bạn **đã** làm thế nào, trong hoàn cảnh thật, với con người thật". Câu hỏi behavioral thường mở đầu bằng *"Tell me about a time when…"* (kể về một lần bạn…). Giả định phía sau là hành vi trong quá khứ là chỉ báo tốt cho hành vi tương lai, nên người phỏng vấn muốn nghe chuyện đã xảy ra, không muốn nghe bạn *sẽ* làm gì 💭.

Ở mức Senior, ba vòng thường gặp chấm ba thứ hơi khác nhau 💭:
- **Vòng behavioral** (thường với kỹ sư khác hoặc người phỏng vấn được đào tạo riêng): xung đột, thất bại, feedback, cách làm việc. Họ có rubric (bảng tiêu chí) và ghi lại bằng chứng cho từng tiêu chí.
- **Vòng hiring manager**: động lực, độ khớp với đội, kỳ vọng về vai trò, bạn cần gì để làm tốt. Họ cũng đánh giá xem bạn có giải được vấn đề *đội họ đang có* không.
- **Vòng lãnh đạo kỹ thuật** (technical leadership): dẫn dự án, ra quyết định có đánh đổi, viết design doc, nâng chất lượng của cả đội. Đây là vòng phân biệt Senior với mid rõ nhất.

Ba thứ người phỏng vấn ghi lại trong mọi câu trả lời 💭:
1. **Phạm vi** (scope): câu chuyện ảnh hưởng tới một ticket, một tính năng, một đội hay nhiều đội?
2. **Vai trò của chính bạn**: bạn làm gì, quyết gì, khác gì nếu bạn không có mặt?
3. **Tự nhìn lại** (self-awareness): bạn rút ra gì, lần sau làm khác gì?

```mermaid
flowchart TD
  Q["Câu hỏi: Tell me about a time when..."] --> P{"Chọn chuyện từ ngân hàng câu chuyện"}
  P --> S["Situation và Task: bối cảnh ngắn, mục tiêu, vì sao khó"]
  S --> A["Action: việc CHÍNH BẠN làm, quyết định và đánh đổi"]
  A --> R["Result: kết quả đo được hoặc quan sát được"]
  R --> L["Reflect: bài học, lần sau làm khác gì"]
  L --> F["Người phỏng vấn hỏi dồn"]
  F --> D["Đào sâu chi tiết: số liệu, phản đối, phương án bị loại"]
  D --> E{"Rubric chấm"}
  E --> E1["Phạm vi ảnh hưởng"]
  E --> E2["Vai trò cá nhân rõ"]
  E --> E3["Đánh đổi có lý do"]
  E --> E4["Tự nhìn lại thật"]
```

**Ba câu then chốt cần nhớ:**
- Trả lời bằng **một câu chuyện cụ thể**, không bằng nguyên tắc chung chung kiểu "tôi luôn lắng nghe" 💭.
- Dành phần lớn thời gian cho **Action**: trang hướng nghiệp MIT gợi ý khoảng 60% thời lượng cho phần này.
- Câu chuyện thật thì chịu được hỏi dồn, câu chuyện bịa thì không. Chuẩn bị chi tiết, không chuẩn bị kịch bản thuộc lòng 💭.

Đọc sâu: [MIT CAPD: Using the STAR method](https://capd.mit.edu/resources/the-star-method-for-behavioral-interviews) · [UK Government Digital and Data: STAR(R) and CAR techniques](https://governmentdigitalanddatahub.campaign.gov.uk/join/government-digital-and-data-careers/prepare-for-your-interview/starr-and-car-techniques)

---

## 1. Senior khác mid ở đâu

### Cốt lõi

Không có định nghĩa chung cho "Senior": mỗi công ty có bậc (level) riêng, tên riêng. Cách an toàn là đọc một **khung leveling công khai** (career framework, mô tả kỳ vọng từng bậc) rồi tự đối chiếu. Một ví dụ có thật là khung của Dropbox, công bố tại `dropbox.github.io/dbx-career-framework`. Khung này mô tả bằng các câu ngôi thứ nhất "I …", và nói rõ mục đích là định nghĩa "the scope, collaborative reach, and levers for impact at every level" (phạm vi, tầm hợp tác và đòn bẩy tạo ảnh hưởng ở mỗi bậc).

So hai bậc IC2 và IC3 trong khung đó (trích nguyên văn):

| Khía cạnh | IC2 Software Engineer | IC3 Software Engineer |
|---|---|---|
| Phạm vi | "I execute on defined projects to achieve team-level goals." | "I own and deliver projects in service of quarterly goals on the team" |
| Mơ hồ | "I work with my manager to navigate complex and ambiguous situations" | "I independently identify the right solutions to solve ambiguous, open-ended problems" |
| Mức tự chủ | "I work primarily within the scope of my team with high level guidance from my manager/TL" | "I define and deliver well-scoped milestones for a project" |
| Nâng người khác | (không phải kỳ vọng trọng tâm) | "I actively level up less-experienced members of my team by helping them with their craft" |
| Dẫn dắt | | "I may be a technical lead for projects on my team" |

Lưu ý: Dropbox gọi IC3 là "Software Engineer", không ghi chữ "Senior" trên trang. Bậc nào ứng với "Senior" ở công ty bạn đang ứng tuyển thì phải hỏi chính họ 💭.

Đọc từ bảng trên, có bốn trục mà câu chuyện của bạn cần thể hiện 💭:
1. **Phạm vi ảnh hưởng:** từ "hoàn thành việc được giao" sang "sở hữu kết quả của một dự án", và đôi khi vượt khỏi đội mình.
2. **Sự mơ hồ:** mid nhận bài toán đã định nghĩa. Senior nhận bài toán mơ hồ và tự biến nó thành bài toán định nghĩa được.
3. **Quyết định có đánh đổi:** Senior nói được phương án nào đã bị loại và vì sao, chứ không chỉ "tôi chọn X".
4. **Nâng đội:** thành quả của Senior đo một phần bằng việc người khác giỏi lên và quy trình tốt lên.

### Sơ đồ

```mermaid
flowchart LR
  subgraph MID["Mid: thực thi tốt"]
    M1["Nhận bài toán đã rõ"] --> M2["Làm đúng, đúng hạn"]
    M2 --> M3["Hỏi lead khi gặp mơ hồ"]
  end
  subgraph SENIOR["Senior: định hình và nhân rộng"]
    S1["Nhận vấn đề mơ hồ"] --> S2["Làm rõ mục tiêu, chia mốc"]
    S2 --> S3["Chọn phương án, nói rõ đánh đổi"]
    S3 --> S4["Dẫn người khác cùng làm"]
    S4 --> S5["Để lại quy trình, tài liệu, người giỏi hơn"]
  end
  MID -->|"mở rộng phạm vi"| SENIOR
```

### Khung trả lời và ví dụ cấu trúc

Khi được hỏi thẳng *"Theo bạn Senior khác mid ở đâu?"* hoặc *"Vì sao bạn nghĩ mình ở mức Senior?"*, dùng khung "nguyên tắc → bằng chứng":

> Với tôi khác biệt lớn nhất là `[trục: phạm vi / mơ hồ / đánh đổi / nâng đội]`. Ví dụ gần nhất là `[dự án]`: lúc nhận, yêu cầu chỉ là `[mô tả mơ hồ ban đầu]`. Tôi đã `[làm rõ bằng cách nào: nói chuyện với ai, đo gì]`, chia thành `[số]` mốc, và `[quyết định chính kèm phương án bị loại]`. Kết quả là `[kết quả]`, và sau đó `[thứ còn lại cho đội: tài liệu, quy trình, người được kèm]`.

Bảng tự kiểm: với mỗi câu chuyện trong ngân hàng, đánh dấu nó thể hiện trục nào. Nếu cả ngân hàng không có câu chuyện nào ở trục "nâng đội" thì đó là lỗ hổng cần lấp trước khi phỏng vấn 💭.

| Câu chuyện | Phạm vi | Mơ hồ | Đánh đổi | Nâng đội |
|---|---|---|---|---|
| `[chuyện 1]` | | | | |
| `[chuyện 2]` | | | | |

### Câu hỏi hay gặp

**H1. "What does a senior engineer mean to you?" (Với bạn, Senior là gì?)**
- *Tín hiệu họ tìm:* bạn hiểu kỳ vọng của bậc, không đánh đồng Senior với "code giỏi nhất" hay "nhiều năm nhất".
- *Trả lời tốt:* nêu 2–3 trục cụ thể, mỗi trục gắn một bằng chứng ngắn từ công việc thật. *Trả lời kém:* liệt kê kỹ năng kỹ thuật, hoặc "Senior là người có 5 năm kinh nghiệm" 💭.
- *Hỏi dồn:* "Vậy bạn còn yếu ở trục nào?" → Chọn một trục thật, nói bạn đang làm gì để cải thiện, kèm bằng chứng đang tiến bộ. Đừng chọn điểm yếu giả kiểu "tôi quá cầu toàn" 💭.

**H2. "Tell me about the most complex project you've led." (Dự án phức tạp nhất bạn từng dẫn.)**
- *Tín hiệu họ tìm:* phạm vi, độ mơ hồ lúc bắt đầu, và vai trò thật của bạn trong đó.
- *Trả lời tốt:* nói rõ "phức tạp" ở đâu (nhiều đội, rủi ro di chuyển dữ liệu, ràng buộc thời gian…), quyết định nào là của bạn. *Trả lời kém:* kể toàn bộ kiến trúc hệ thống mà không biết bạn đóng góp phần nào 💭.
- *Hỏi dồn:* "Nếu làm lại, bạn thay đổi gì?" → Phải có câu trả lời cụ thể. "Không thay đổi gì" là tín hiệu thiếu tự nhìn lại 💭.

**H3. "Describe a time you went beyond your role." (Lần bạn làm vượt phạm vi vai trò.)**
- *Tín hiệu họ tìm:* tinh thần sở hữu (ownership). Nguyên tắc Ownership của Amazon có câu "They never say 'that's not my job.'"
- *Trả lời tốt:* việc vượt vai trò có lý do (không ai sở hữu, rủi ro cho người dùng) và bạn phối hợp với người có trách nhiệm. *Trả lời kém:* tự ý làm việc của đội khác mà không báo ai 💭.
- *Hỏi dồn:* "Việc chính của bạn có bị ảnh hưởng không?" → Nói thật về cái giá và cách bạn cân 💭.

### Bẫy và đánh đổi

- **Dùng "we" suốt câu chuyện:** MIT CAPD khuyên dùng câu "I" để thể hiện phần đóng góp của bạn, vì câu "we" làm nhà tuyển dụng khó thấy kỹ năng riêng.
- **Ngược lại, dùng "I" cho cả việc của đội:** bị hỏi dồn là lộ. Cân bằng: "đội làm X, phần của tôi là Y" 💭.
- **Đánh đồng Senior với kỹ năng kỹ thuật thuần:** vòng leadership chấm ảnh hưởng và phán đoán, không chấm số framework bạn biết 💭.
- **Tự xưng bậc theo tên chức danh cũ:** chức danh giữa các công ty không tương đương. Nói bằng phạm vi và kết quả, không bằng tên chức danh 💭.

### Đọc sâu

- [Dropbox Engineering Career Framework](https://dropbox.github.io/dbx-career-framework/) (xem trang IC2 và IC3 Software Engineer)
- [Amazon Leadership Principles](https://atoz.amazon/en-us/discover/leadership-principles)

---

## 2. Khung STAR, CAR và ngân hàng câu chuyện

### Cốt lõi

**STAR** là khung trả lời câu hỏi behavioral gồm bốn phần. Theo trang hướng nghiệp MIT CAPD:
- **Situation**: giải thích bối cảnh để người nghe hiểu ví dụ, "they do not need to know every detail!" (họ không cần mọi chi tiết).
- **Task**: nhiệm vụ bạn nhận trách nhiệm, hoặc mục tiêu của nỗ lực.
- **Action**: những hành động **chính bạn** đã làm.
- **Result**: kết quả tích cực mà hành động của bạn tạo ra.

MIT gợi ý phân bổ khoảng Situation 20%, Task 10%, Action 60%, Result 10%, và nói đây là hướng dẫn, không phải tỷ lệ chính xác. Trang này cũng khuyên chuẩn bị 3–5 câu chuyện dạng dàn ý thay vì học thuộc, vì câu trả lời học thuộc khó điều chỉnh và nghe thiếu tự nhiên.

Hai biến thể hay gặp, cả hai đều được trang tuyển dụng của khối Digital and Data thuộc chính phủ Anh mô tả:
- **STAR(R)**: thêm **Reflect** ở cuối, "share what you learned, what you might do differently next time" (bạn học được gì, lần sau làm khác gì).
- **CAR** (Challenge, Action, Result): giống STAR(R) nhưng tập trung vào thử thách.

Với Senior, phần Reflect gần như bắt buộc: nó là chỗ thể hiện tự nhìn lại, một trong những thứ rubric chấm 💭. Phiên bản bỏ túi nên dùng là **STAR + R**: bối cảnh ngắn, hành động dài, kết quả có số hoặc quan sát cụ thể, bài học một câu 💭.

**Ngân hàng câu chuyện** (story bank). MIT gợi ý 3–5 câu chuyện, phù hợp một buổi phỏng vấn. Vòng Senior thường có nhiều buổi, mỗi buổi hỏi nhiều câu, nên 6–8 câu chuyện bao được nhiều loại câu hỏi mà không phải kể lặp một chuyện cho cùng một người 💭. Một câu chuyện tốt dùng được cho 2–4 loại câu hỏi bằng cách đổi góc nhìn: cùng một dự án di chuyển hệ thống có thể kể thành chuyện "dẫn dự án", "bất đồng kỹ thuật" hoặc "trễ hạn" 💭.

### Sơ đồ

```mermaid
flowchart LR
  subgraph BANK["Ngân hàng 6 đến 8 câu chuyện"]
    C1["Chuyện 1: dẫn dự án lớn"]
    C2["Chuyện 2: sự cố production"]
    C3["Chuyện 3: bất đồng kỹ thuật"]
    C4["Chuyện 4: kèm người mới"]
    C5["Chuyện 5: quyết định thiếu dữ liệu"]
    C6["Chuyện 6: thất bại thật"]
  end
  C1 --> Q1["Leadership"]
  C1 --> Q2["Trễ hạn"]
  C2 --> Q3["Thất bại và sự cố"]
  C2 --> Q5["Áp lực"]
  C3 --> Q4["Xung đột"]
  C3 --> Q6["Thuyết phục"]
  C4 --> Q7["Mentoring"]
  C5 --> Q8["Mơ hồ"]
  C6 --> Q3
  C6 --> Q9["Feedback nhận được"]
```

### Khung trả lời và ví dụ cấu trúc

**Phiếu chuẩn bị cho mỗi câu chuyện** (điền dàn ý, không viết thành văn):

| Mục | Nội dung |
|---|---|
| Tên gợi nhớ | `[3–5 từ]` |
| Situation | `[đội, sản phẩm, thời điểm, vì sao quan trọng]` (2 câu) |
| Task | `[mục tiêu, ràng buộc, vai trò của bạn]` |
| Action | `[3–4 hành động chính, mỗi hành động có "vì sao"]` |
| Phương án bị loại | `[phương án B, lý do loại]` |
| Result | `[số liệu hoặc kết quả quan sát được, nguồn của số đó]` |
| Reflect | `[làm khác gì nếu làm lại]` |
| Dùng cho loại câu hỏi | `[leadership / xung đột / thất bại / …]` |
| Chi tiết chịu hỏi dồn | `[tên công cụ, mốc thời gian, ai phản đối, phản đối gì]` |

**Khung câu nói** (đọc to vài lần để quen nhịp, không học thuộc):

> **S:** Lúc đó tôi đang ở đội `[…]`, phụ trách `[…]`. Vấn đề là `[…]`, và nó quan trọng vì `[ảnh hưởng tới người dùng hoặc doanh nghiệp]`.
> **T:** Tôi nhận `[nhiệm vụ]`, với ràng buộc `[thời gian, nhân lực, rủi ro]`.
> **A:** Đầu tiên tôi `[…]` vì `[…]`. Sau đó tôi `[…]`. Chỗ khó nhất là `[…]`: tôi cân giữa `[A]` và `[B]`, và chọn `[A]` vì `[…]`.
> **R:** Kết quả là `[số hoặc quan sát]`. `[Ai đó]` sau này dùng lại `[…]`.
> **R (Reflect):** Nhìn lại, tôi sẽ `[làm khác gì]` sớm hơn.

**Về số liệu ở phần Result:** chỉ đưa số bạn biết rõ nguồn (dashboard nào, đo lúc nào). Nếu không có số, mô tả kết quả quan sát được ("hết ticket hỗ trợ về lỗi X", "đội khác dùng lại component") còn hơn bịa số 💭.

### Câu hỏi hay gặp

**H1. "Tell me about yourself." (Giới thiệu bản thân.)**
- *Tín hiệu họ tìm:* bạn tóm tắt được hành trình thành một mạch, và mạch đó dẫn tới vị trí này.
- *Trả lời tốt:* 60–90 giây theo nhịp hiện tại → điểm nổi bật gần đây → vì sao vị trí này là bước tiếp theo 💭. *Trả lời kém:* đọc lại CV theo thứ tự thời gian từ năm đầu đại học 💭.
- *Hỏi dồn:* "Trong đó, việc gì bạn tự hào nhất?" → Chuyển sang một câu chuyện trong ngân hàng.

**H2. Người phỏng vấn ngắt giữa chừng và hỏi "Cụ thể thì bạn đã làm gì?"**
- *Tín hiệu họ tìm:* họ chưa thấy vai trò của bạn, thường vì phần Situation quá dài hoặc dùng "we" quá nhiều 💭.
- *Trả lời tốt:* nhảy thẳng vào Action, dùng "tôi", nêu quyết định và lý do. *Trả lời kém:* quay lại kể bối cảnh tiếp.
- *Hỏi dồn:* "Nếu bạn không có mặt thì kết quả khác gì?" → Câu này đo phần đóng góp riêng. Chuẩn bị sẵn cho mỗi câu chuyện 💭.

**H3. "Do you have another example?" (Còn ví dụ khác không?)**
- *Tín hiệu họ tìm:* chuyện đầu chưa đủ tín hiệu, hoặc họ muốn kiểm xem đó có phải ngẫu nhiên.
- *Trả lời tốt:* có ngay chuyện thứ hai cùng chủ đề nhưng khác bối cảnh. Đây là lý do ngân hàng cần nhiều hơn số câu hỏi 💭.

### Bẫy và đánh đổi

- **Situation dài 3 phút:** người nghe mất kiên nhẫn trước khi tới phần chấm điểm. MIT gợi ý Situation khoảng 20% thời lượng.
- **Học thuộc nguyên văn:** MIT cảnh báo câu trả lời học thuộc khó điều chỉnh và nghe không tự nhiên.
- **Kể chuyện quá cũ:** chuyện từ nhiều năm trước, ở vai trò thấp hơn, khó chứng minh mức Senior hiện tại 💭.
- **Chuyện "thất bại" thực ra là thành công đội lốt:** người phỏng vấn nhận ra ngay 💭.
- **Tái dùng một chuyện cho mọi câu:** cùng một người phỏng vấn nghe chuyện đó lần thứ ba sẽ nghĩ bạn có ít trải nghiệm 💭.

### Đọc sâu

- [MIT CAPD: Using the STAR method for your next behavioral interview](https://capd.mit.edu/resources/the-star-method-for-behavioral-interviews)
- [UK Government Digital and Data: STAR(R) and CAR techniques](https://governmentdigitalanddatahub.campaign.gov.uk/join/government-digital-and-data-careers/prepare-for-your-interview/starr-and-car-techniques)

---

## 3. Xung đột và bất đồng kỹ thuật

### Cốt lõi

Câu hỏi về xung đột không nhằm tìm người "thắng tranh luận". Nó đo ba thứ: bạn có dám nêu bất đồng không, bạn tách vấn đề khỏi con người thế nào, và khi quyết định đã chốt (kể cả không theo ý bạn) bạn có làm hết sức không 💭.

Nguyên tắc **"Have Backbone; Disagree and Commit"** của Amazon nói gọn tinh thần này: "Leaders are obligated to respectfully challenge decisions when they disagree, even when doing so is uncomfortable or exhausting." và "Once a decision is determined, they commit wholly." (Người lãnh đạo có nghĩa vụ phản biện một cách tôn trọng khi bất đồng, kể cả khi điều đó khó chịu. Khi quyết định đã chốt, họ cam kết trọn vẹn.) Trong thư cổ đông năm 2016, Jeff Bezos kể chính ông cũng làm vậy với tư cách người có quyền quyết: "If you're the boss, you should do this too. I disagree and commit all the time."

Với bất đồng kỹ thuật, cách hạ nhiệt hiệu quả là chuyển từ "ý kiến của ai" sang "tiêu chí nào": thống nhất tiêu chí trước (hiệu năng, thời gian giao, chi phí bảo trì, rủi ro), rồi mới so phương án. Nếu vẫn hòa, dùng bằng chứng (prototype nhỏ, benchmark, số liệu) hoặc đưa lên người có quyền quyết với một bản tóm tắt công bằng cho cả hai phía 💭.

### Sơ đồ

```mermaid
flowchart TD
  D["Bất đồng kỹ thuật"] --> U["Hiểu quan điểm bên kia, nhắc lại cho họ xác nhận"]
  U --> C["Thống nhất tiêu chí: hiệu năng, thời gian, bảo trì, rủi ro"]
  C --> E{"Có bằng chứng phân định không?"}
  E -->|"chưa có"| P["Spike hoặc prototype nhỏ, có hạn thời gian"]
  P --> E
  E -->|"có"| R{"Đã đồng thuận?"}
  R -->|"có"| G["Chốt, ghi lại quyết định và lý do"]
  R -->|"không"| X["Đưa lên người quyết, kèm tóm tắt công bằng hai phía"]
  X --> G
  G --> K["Disagree and commit: làm hết sức theo quyết định"]
  K --> M["Đặt điểm kiểm lại: số liệu nào sẽ cho thấy cần đổi"]
```

### Khung trả lời và ví dụ cấu trúc

> **S/T:** Trong `[dự án]`, tôi và `[vai trò người kia, không cần tên]` bất đồng về `[vấn đề kỹ thuật]`. Tôi đề xuất `[A]`, họ đề xuất `[B]`.
> **A:** Trước khi tranh luận tiếp, tôi `[nhắc lại quan điểm của họ / hỏi họ lo ngại điều gì nhất]`. Hóa ra lo ngại chính của họ là `[…]`, điều tôi đã đánh giá thấp. Chúng tôi thống nhất tiêu chí là `[…]`. Tôi `[làm prototype / đo / tìm tài liệu]` trong `[thời gian]`. Kết quả cho thấy `[…]`.
> **R:** Cuối cùng chúng tôi chọn `[A, B hoặc phương án lai]`. `[Nếu không theo ý bạn:]` Tôi vẫn `[cách bạn commit cụ thể]`.
> **Reflect:** Tôi học được `[…]`, và giờ tôi `[thói quen mới]` ngay từ đầu.

*Ví dụ giả định* để thấy nhịp: hai kỹ sư bất đồng giữa việc tự viết state management hay dùng một thư viện server-state. Thay vì tranh luận về "thư viện nào hay hơn", hai bên thống nhất tiêu chí (số chỗ phải tự xử lý cache và invalidation, chi phí học cho người mới, kích thước bundle), mỗi bên viết thử một màn hình trong một ngày, rồi so theo tiêu chí. Ví dụ này chỉ minh họa cấu trúc, không phải chuyện có thật.

### Câu hỏi hay gặp

**H1. "Tell me about a time you disagreed with a teammate on a technical decision."**
- *Tín hiệu họ tìm:* tôn trọng, dựa trên dữ liệu, tách người khỏi vấn đề, và cam kết sau khi chốt.
- *Trả lời tốt:* có lúc bạn **sai hoặc chưa thấy hết**, và bạn nói được bên kia đúng ở điểm nào. *Trả lời kém:* câu chuyện mà bạn đúng hoàn toàn, người kia sai hoàn toàn và "cuối cùng họ cũng hiểu" 💭.
- *Hỏi dồn:* "Nếu quyết định cuối cùng ngược ý bạn và sau đó gây sự cố thì sao?" → Không nói "tôi đã bảo mà". Nói cách bạn cùng sửa và đưa bài học vào quy trình (xem §4) 💭.

**H2. "Tell me about a time you disagreed with your manager."**
- *Tín hiệu họ tìm:* dám nói với người có quyền lực hơn, nhưng đúng kênh, đúng lúc.
- *Trả lời tốt:* nói riêng trước, nói bằng dữ liệu và rủi ro, đề xuất phương án, chấp nhận quyết định cuối. *Trả lời kém:* "tôi chưa bao giờ bất đồng với sếp" hoặc phản đối công khai trước đội 💭.
- *Hỏi dồn:* "Bạn làm gì nếu vẫn tin quyết định đó sai về đạo đức hoặc an toàn?" → Phân biệt bất đồng về đánh đổi (commit được) với vấn đề pháp lý, bảo mật, an toàn người dùng (leo thang qua kênh chính thức) 💭.

**H3. "How do you handle a teammate who keeps blocking your PRs?"**
- *Tín hiệu họ tìm:* bạn tìm nguyên nhân gốc thay vì đi vòng.
- *Trả lời tốt:* nói chuyện trực tiếp, tìm hiểu tiêu chuẩn họ đang giữ, đề xuất đưa tiêu chuẩn đó thành quy ước chung (lint rule, guideline) để bớt tranh luận lặp 💭. *Trả lời kém:* "tôi nhờ người khác approve".
- *Hỏi dồn:* "Nếu họ vẫn không đổi?" → Đưa lên lead với dữ liệu cụ thể (thời gian chờ review, các comment lặp), tập trung vào quy trình, không vào tính cách 💭.

### Bẫy và đánh đổi

- **Kể xung đột về tính cách thay vì về vấn đề:** người nghe sẽ nghĩ bạn khó làm việc cùng 💭.
- **"Disagree and commit" không có nghĩa là im lặng:** nguyên tắc của Amazon yêu cầu phản biện trước rồi mới commit. Im từ đầu rồi than sau là ngược lại.
- **Leo thang quá sớm:** đưa lên manager trước khi nói chuyện trực tiếp làm mất lòng tin 💭.
- **Đồng thuận giả:** gật đầu trong họp rồi làm theo cách riêng. Đây là tín hiệu xấu nhất trong câu hỏi xung đột 💭.

### Đọc sâu

- [Amazon Leadership Principles: Have Backbone; Disagree and Commit](https://atoz.amazon/en-us/discover/leadership-principles)
- [Jeff Bezos: 2016 Letter to Shareholders](https://www.aboutamazon.com/news/company-news/2016-letter-to-shareholders)

---

## 4. Thất bại, sự cố và blameless postmortem

### Cốt lõi

Câu "kể về một thất bại" đo hai thứ: bạn có nhận trách nhiệm không, và bạn biến thất bại thành cải tiến hệ thống thế nào. Ngôn ngữ chuẩn để nói về việc này trong ngành là **blameless postmortem** (bản phân tích sau sự cố không đổ lỗi).

Sách *Site Reliability Engineering* của Google, chương "Postmortem Culture", định nghĩa postmortem là "a written record of an incident, its impact, the actions taken to mitigate or resolve it, the root cause(s), and the follow-up actions to prevent the incident from recurring" (bản ghi về sự cố, tác động, hành động giảm thiểu hoặc khắc phục, nguyên nhân gốc và việc cần làm để không tái diễn). Một postmortem blameless "must focus on identifying the contributing causes of the incident without indicting any individual or team for bad or inappropriate behavior" (tập trung tìm các nguyên nhân góp phần, không buộc tội cá nhân hay đội nào), và "assumes that everyone involved in an incident had good intentions and did the right thing with the information they had" (giả định mọi người đều có ý tốt và làm đúng với thông tin họ có lúc đó). Sách cũng viết: "Writing a postmortem is not punishment—it is a learning opportunity for the entire company."

Các điều kiện kích hoạt postmortem mà sách liệt kê gồm: downtime hoặc suy giảm mà người dùng thấy vượt ngưỡng, mất dữ liệu bất kỳ loại nào, on-call phải can thiệp (rollback, chuyển traffic…), thời gian khắc phục vượt ngưỡng, và lỗi giám sát (thường nghĩa là sự cố được phát hiện thủ công).

Áp vào câu trả lời phỏng vấn: nhận phần trách nhiệm của mình một cách thẳng thắn, rồi chuyển sang câu hỏi "hệ thống nào đã cho phép lỗi này lọt qua" và "ta đã sửa hệ thống thế nào". Câu trả lời dừng ở "tôi sẽ cẩn thận hơn" là câu trả lời yếu, vì "cẩn thận hơn" không phải là cải tiến kiểm chứng được 💭.

### Sơ đồ

```mermaid
flowchart TD
  I["Sự cố được phát hiện"] --> M["Giảm thiểu trước: rollback, feature flag, thông báo"]
  M --> T["Dựng dòng thời gian: ai biết gì, lúc nào"]
  T --> C["Tìm các nguyên nhân góp phần, không tìm người có lỗi"]
  C --> Q{"Vì sao hệ thống cho phép lỗi lọt qua?"}
  Q --> A1["Thiếu test hoặc kiểm tra tự động"]
  Q --> A2["Thiếu giám sát, cảnh báo"]
  Q --> A3["Quy trình deploy hoặc review có lỗ hổng"]
  A1 --> F["Việc cần làm: có chủ, có hạn"]
  A2 --> F
  A3 --> F
  F --> S["Chia sẻ rộng: cả công ty cùng học"]
  S --> V["Kiểm lại: việc cần làm đã xong và có tác dụng chưa"]
```

### Khung trả lời và ví dụ cấu trúc

**Cho câu "thất bại của bạn":**

> **S/T:** `[Bối cảnh]`. Tôi chịu trách nhiệm `[phần việc]`.
> **Sai lầm:** Tôi đã `[quyết định hoặc thiếu sót cụ thể, nói thẳng]`. Lý do lúc đó tôi làm vậy là `[thông tin bạn có khi ấy]`.
> **Hậu quả:** `[ảnh hưởng tới người dùng, đội, thời gian]`.
> **A:** Việc đầu tiên tôi làm là `[giảm thiểu]`. Sau đó tôi `[báo cho ai, thế nào]`. Khi đã ổn, tôi `[dẫn hoặc tham gia postmortem]`, và chúng tôi tìm ra `[nguyên nhân hệ thống]`.
> **R:** Chúng tôi đã `[cải tiến hệ thống cụ thể: test, cảnh báo, checklist, guard trong CI]`. Từ đó `[kết quả quan sát được]`.
> **Reflect:** Thói quen tôi giữ đến giờ là `[…]`.

**Cho câu "sự cố production bạn từng xử lý":** thêm phần vai trò trong lúc xảy ra sự cố (người chỉ huy, người điều tra, người liên lạc) và cách bạn giao tiếp với các bên trong lúc chưa rõ nguyên nhân 💭.

Chọn thất bại **thật và có hậu quả vừa phải**: đủ thật để có bài học, không đến mức làm người nghe lo về phán đoán cơ bản của bạn 💭.

### Câu hỏi hay gặp

**H1. "Tell me about a time you failed."**
- *Tín hiệu họ tìm:* nhận trách nhiệm, không đổ lỗi, và cải tiến mang tính hệ thống.
- *Trả lời tốt:* nói rõ quyết định sai của chính mình, không biện hộ dài, rồi dành phần lớn thời gian cho cách khắc phục và cải tiến 💭. *Trả lời kém:* thất bại là lỗi của người khác, hoặc "thất bại" thực ra là "tôi làm việc quá chăm".
- *Hỏi dồn:* "Có ai bị ảnh hưởng không, bạn nói với họ thế nào?" → Chuẩn bị phần giao tiếp với người bị ảnh hưởng: PM, hỗ trợ khách hàng, người dùng 💭.

**H2. "Walk me through the worst production incident you were involved in."**
- *Tín hiệu họ tìm:* bình tĩnh dưới áp lực, ưu tiên giảm thiểu trước khi tìm nguyên nhân, giao tiếp rõ.
- *Trả lời tốt:* có dòng thời gian, có quyết định rollback hay fix-forward kèm lý do, có postmortem và việc cần làm. *Trả lời kém:* kể chi tiết kỹ thuật lúc debug mà không nhắc tới người dùng hay giao tiếp 💭.
- *Hỏi dồn:* "Postmortem có tìm ra một cá nhân gây lỗi không?" → Theo tinh thần blameless của Google SRE, câu hỏi đúng là hệ thống nào cho phép một người làm sai mà không bị chặn.

**H3. "How do you run a postmortem?"**
- *Tín hiệu họ tìm:* bạn biết quy trình và văn hóa, không chỉ biết sửa bug.
- *Trả lời tốt:* nêu các thành phần trong định nghĩa của Google SRE (tác động, hành động giảm thiểu, nguyên nhân gốc, việc cần làm), nhấn mạnh blameless, và nhắc việc theo dõi các việc cần làm cho tới khi xong 💭.
- *Hỏi dồn:* "Nếu việc cần làm sau postmortem không bao giờ được ưu tiên?" → Nối sang §9: gắn nó với rủi ro tái diễn và chi phí của lần sự cố vừa rồi 💭.

### Bẫy và đánh đổi

- **Đổ lỗi tinh vi:** "QA không bắt được", "backend đổi API không báo". Dù đúng, hãy nói về lỗ hổng quy trình giữa hai đội, không về lỗi của người khác 💭.
- **Tự trách quá mức:** biến câu trả lời thành lời xin lỗi kéo dài. Người phỏng vấn cần nghe cải tiến, không cần nghe ăn năn 💭.
- **Blameless không có nghĩa là không ai chịu trách nhiệm:** việc cần làm vẫn có chủ và có hạn 💭.
- **Chọn thất bại quá nhỏ:** "tôi quên viết test cho một hàm" không đủ chất liệu cho bài học ở mức Senior 💭.

### Đọc sâu

- [Google SRE Book: Postmortem Culture: Learning from Failure](https://sre.google/sre-book/postmortem-culture/)

---

## 5. Ra quyết định khi thiếu dữ liệu

### Cốt lõi

Senior thường phải quyết khi chưa có đủ thông tin: chọn kiến trúc khi yêu cầu còn đổi, chọn thư viện khi chưa ai trong đội dùng, quyết rollback khi chưa rõ nguyên nhân. Câu hỏi đo khả năng **cân rủi ro theo khả năng đảo ngược**, chứ không đo việc bạn luôn đúng.

Thư cổ đông năm 2016 của Jeff Bezos có ba ý hay được nhắc tới:
- "Many decisions are reversible, two-way doors. Those decisions can use a light-weight process." (Nhiều quyết định đảo ngược được, là "cửa hai chiều", nên dùng quy trình nhẹ.)
- "most decisions should probably be made with somewhere around 70% of the information you wish you had. If you wait for 90%, in most cases, you're probably being slow." (Phần lớn quyết định nên đưa ra khi có khoảng 70% thông tin bạn muốn có. Chờ tới 90% thì thường là chậm.)
- "If you're good at course correcting, being wrong may be less costly than you think" (Nếu bạn giỏi điều chỉnh hướng, sai có thể rẻ hơn bạn nghĩ.)

Nguyên tắc "Bias for Action" của Amazon cũng viết: "Many decisions and actions are reversible and do not need extensive study. We value calculated risk taking."

Trong frontend, phần lớn quyết định có thể làm thành "cửa hai chiều" bằng kỹ thuật: feature flag, rollout theo phần trăm, lớp adapter bao thư viện bên thứ ba, A/B test 💭. Một câu trả lời Senior thường gồm: phân loại quyết định (đảo ngược được hay không), thu thêm dữ liệu rẻ nhất có thể trong thời gian cho phép, quyết, rồi đặt sẵn tín hiệu để biết khi nào phải đổi 💭.

### Sơ đồ

```mermaid
flowchart TD
  D["Cần quyết, thiếu dữ liệu"] --> R{"Đảo ngược được không, chi phí đảo ngược bao nhiêu?"}
  R -->|"cửa hai chiều"| L["Quy trình nhẹ: quyết nhanh"]
  R -->|"khó đảo ngược"| H["Quy trình kỹ: design doc, review rộng"]
  L --> G["Giảm rủi ro: feature flag, rollout từng phần, adapter"]
  H --> S["Thu dữ liệu rẻ nhất: spike, hỏi người đã làm, số liệu sẵn có"]
  S --> Q["Quyết với thông tin đang có"]
  G --> Q
  Q --> W["Ghi giả định và tín hiệu sẽ khiến đổi hướng"]
  W --> M["Theo dõi tín hiệu"]
  M -->|"giả định sai"| C["Điều chỉnh hướng sớm"]
  M -->|"giả định đúng"| K["Tiếp tục"]
```

### Khung trả lời và ví dụ cấu trúc

> **S/T:** Chúng tôi phải quyết `[quyết định]` trước `[hạn]`, nhưng chưa biết `[thông tin thiếu]`.
> **A:** Tôi phân loại đây là quyết định `[dễ hay khó đảo ngược]` vì `[…]`. Để giảm rủi ro, tôi `[thu dữ liệu nhanh: spike một ngày, hỏi đội đã dùng, xem số liệu sẵn có]`. Tôi ghi rõ các giả định: `[giả định 1, 2]`. Tôi chọn `[phương án]` và thiết kế để `[có thể đổi lại: flag, adapter, rollout từng phần]`.
> **R:** `[Kết quả]`. Giả định `[…]` hóa ra `[đúng hay sai]`, và nhờ `[tín hiệu đặt sẵn]` chúng tôi `[điều chỉnh / tiếp tục]`.
> **Reflect:** `[…]`

### Câu hỏi hay gặp

**H1. "Tell me about a time you had to make a decision without all the information."**
- *Tín hiệu họ tìm:* không tê liệt, không liều. Biết cân tốc độ với rủi ro.
- *Trả lời tốt:* nêu rõ thông tin thiếu, cách bạn giảm rủi ro, giả định được ghi lại và kết quả. *Trả lời kém:* "tôi đi theo cảm giác và may mắn đúng", hoặc "tôi chờ tới khi có đủ dữ liệu" 💭.
- *Hỏi dồn:* "Nếu được làm lại, bạn có cần thêm dữ liệu nào không, và có đáng chờ không?" → Nói thật về giá trị của thông tin đó so với chi phí chờ 💭.

**H2. "Tell me about a decision you made that turned out wrong."**
- *Tín hiệu họ tìm:* tách được "quyết định tồi" khỏi "kết quả tồi". Một quyết định hợp lý với thông tin lúc đó vẫn có thể ra kết quả xấu 💭.
- *Trả lời tốt:* bạn phát hiện sai nhờ tín hiệu nào, điều chỉnh nhanh ra sao, và thay đổi gì trong cách ra quyết định. *Trả lời kém:* chỉ nói kết quả xấu mà không phân tích quá trình.
- *Hỏi dồn:* "Bạn mất bao lâu để nhận ra mình sai?" → Đây là chỗ thể hiện bạn có đặt tín hiệu theo dõi hay không 💭.

**H3. "How do you choose between two frameworks or libraries for a new project?"**
- *Tín hiệu họ tìm:* tiêu chí rõ, có tính tới đội và vòng đời bảo trì, không chạy theo xu hướng.
- *Trả lời tốt:* tiêu chí (độ trưởng thành, cộng đồng, chi phí học cho đội, khả năng thoát ra), spike có hạn thời gian, viết ADR (xem §10) 💭. *Trả lời kém:* "tôi chọn cái mới nhất" hoặc "cái tôi quen nhất" mà không cân.

### Bẫy và đánh đổi

- **Coi mọi quyết định là cửa một chiều:** quy trình nặng cho việc nhỏ làm cả đội chậm. Bezos cảnh báo chính điều này trong thư 2016.
- **Coi mọi quyết định là cửa hai chiều:** chọn định dạng dữ liệu lưu lâu dài, public API, cấu trúc URL ảnh hưởng SEO thì rất tốn để đổi lại 💭.
- **Quên ghi giả định:** không có giả định thì không biết lúc nào nên đổi hướng 💭.
- **Con số 70% là kinh nghiệm của một người:** Bezos viết "probably" và "somewhere around". Đừng trích như một định luật.

### Đọc sâu

- [Jeff Bezos: 2016 Letter to Shareholders](https://www.aboutamazon.com/news/company-news/2016-letter-to-shareholders)
- [Amazon Leadership Principles: Bias for Action](https://atoz.amazon/en-us/discover/leadership-principles)

---

## 6. Dẫn dắt dự án, ước lượng và trễ hạn

### Cốt lõi

"Dẫn dự án" ở mức Senior thường không có quyền quản lý con người. Bạn dẫn bằng sự rõ ràng: mục tiêu rõ, mốc rõ, rủi ro được nói ra sớm, ai làm gì rõ 💭. Khung Dropbox mô tả kỳ vọng ở IC3 là "I define and deliver well-scoped milestones for a project" (định nghĩa và giao các mốc có phạm vi rõ cho một dự án).

**Ước lượng** luôn sai ở một mức nào đó. Điều phân biệt Senior không phải ước lượng đúng, mà là 💭:
- Ước lượng theo **khoảng** và nói rõ độ tin cậy, thay vì một con số.
- Tách phần đã hiểu rõ khỏi phần còn mơ hồ, và làm phần mơ hồ trước (spike) để thu hẹp khoảng.
- Cập nhật ước lượng ngay khi có thông tin mới và **báo sớm** khi có nguy cơ trễ.

**Trễ hạn**: khi trễ là khó tránh, người quyết định cần có lựa chọn sớm. Ba cần gạt kinh điển là phạm vi, thời gian và nguồn lực. Với frontend, cắt phạm vi thường khả thi nhất: giao bản tối thiểu sau feature flag, đẩy phần đánh bóng sang bản sau 💭. Báo trễ một tuần trước hạn khác hẳn báo trễ một ngày trước hạn 💭.

### Sơ đồ

```mermaid
flowchart TD
  K["Nhận dự án"] --> G["Làm rõ mục tiêu và tiêu chí thành công"]
  G --> U["Liệt kê ẩn số, làm spike cho phần rủi ro nhất trước"]
  U --> E["Ước lượng theo khoảng, nêu độ tin cậy"]
  E --> M["Chia mốc nhỏ, mỗi mốc giao được giá trị"]
  M --> T["Theo dõi hàng tuần: tiến độ so với mốc"]
  T --> R{"Có nguy cơ trễ?"}
  R -->|"không"| T
  R -->|"có"| O["Báo sớm kèm lựa chọn"]
  O --> O1["Cắt phạm vi"]
  O --> O2["Dời hạn"]
  O --> O3["Thêm người, nếu còn kịp"]
  O1 --> D["Người quyết chọn, cập nhật kế hoạch"]
  O2 --> D
  O3 --> D
  D --> T
```

### Khung trả lời và ví dụ cấu trúc

**Cho câu "dự án bạn đã dẫn":**

> **S/T:** `[Dự án]` có mục tiêu `[…]`, liên quan `[số đội, vai trò]`. Vai trò của tôi là `[tech lead / người dẫn phần frontend]`.
> **A:** Tôi bắt đầu bằng `[làm rõ mục tiêu với ai]`. Phần rủi ro nhất là `[…]`, nên tôi `[spike / prototype]` trước. Tôi chia thành `[số]` mốc: `[mốc 1]`, `[mốc 2]`… Hàng tuần tôi `[cách theo dõi và báo cáo]`. Khi `[sự cố giữa chừng]`, tôi `[…]`.
> **R:** `[Giao lúc nào so với kế hoạch, kết quả kinh doanh hoặc kỹ thuật]`.
> **Reflect:** `[…]`

**Cho câu "dự án bị trễ":**

> Tôi nhận ra nguy cơ trễ khi `[tín hiệu: mốc trượt, ẩn số mới]`, tức khoảng `[thời gian]` trước hạn. Tôi báo cho `[ai]` kèm `[số]` lựa chọn: `[cắt X, dời Y, …]` và đánh đổi của từng cái. `[Người quyết]` chọn `[…]`. Sau đó tôi `[…]`. Bài học là `[ví dụ: làm spike sớm hơn cho phần tích hợp]`.

### Câu hỏi hay gặp

**H1. "Tell me about a project that was late. What happened?"**
- *Tín hiệu họ tìm:* minh bạch, báo sớm, đưa lựa chọn, và học được điều gì về ước lượng.
- *Trả lời tốt:* có thời điểm phát hiện, có lựa chọn đưa ra, có bài học quy trình. *Trả lời kém:* "chúng tôi làm thêm giờ và kịp hạn" như một chiến thắng. Người nghe có thể hiểu là kế hoạch tồi được bù bằng sức người 💭.
- *Hỏi dồn:* "Vì sao không phát hiện sớm hơn?" → Trả lời thật, rồi nói tín hiệu nào giờ bạn theo dõi từ đầu 💭.

**H2. "How do you estimate a feature you've never built before?"**
- *Tín hiệu họ tìm:* xử lý bất định có phương pháp.
- *Trả lời tốt:* chia nhỏ, tách phần biết và chưa biết, spike có hạn thời gian cho phần chưa biết, đưa khoảng và cập nhật. *Trả lời kém:* một con số chính xác, hoặc "tôi nhân đôi ước lượng" mà không có lý do 💭.
- *Hỏi dồn:* "PM cần một con số duy nhất cho roadmap thì sao?" → Đưa con số kèm độ tin cậy và ngày bạn sẽ cập nhật lại sau spike 💭.

**H3. "How do you keep stakeholders informed?"**
- *Tín hiệu họ tìm:* bạn biết ai cần biết gì, lúc nào.
- *Trả lời tốt:* cập nhật đều đặn, ngắn, theo mốc, nói rủi ro trước khi nó thành vấn đề 💭. *Trả lời kém:* "tôi cập nhật khi có người hỏi".

### Bẫy và đánh đổi

- **Thêm người vào dự án đang trễ** có thể làm trễ thêm vì chi phí làm quen và phối hợp. Nói nó như một đánh đổi, không phải giải pháp mặc định 💭.
- **Báo trễ kèm lời xin lỗi nhưng không kèm lựa chọn:** người quyết định không có gì để quyết 💭.
- **Ước lượng thay cho người làm:** ước lượng nên đến từ người sẽ làm, Senior giúp chia nhỏ và chỉ ra ẩn số 💭.
- **Kể dự án thành công mà không có trở ngại nào:** thiếu chất liệu, người nghe không thấy kỹ năng dẫn dắt 💭.

### Đọc sâu

- [Dropbox Engineering Career Framework: IC3 Software Engineer](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html)

---

## 7. Mentoring và nâng đội

### Cốt lõi

Khung Dropbox ghi kỳ vọng ở IC3: "I actively level up less-experienced members of my team by helping them with their craft" và "I leverage this to influence and establish best practices". Tức là nâng người khác và biến hiểu biết thành chuẩn chung, không chỉ trả lời câu hỏi khi được hỏi.

Mentoring tốt điều chỉnh theo người được kèm 💭:
- Người mới với nhiệm vụ mới: chỉ dẫn cụ thể, ví dụ, pair programming.
- Người đã có nền: hỏi gợi mở, để họ tự tìm, review kết quả.
- Người gần đạt bậc tiếp theo: giao phần việc có độ mơ hồ cao hơn, đứng sau đỡ, đưa họ ra trước người khác (trình bày design doc, dẫn một mốc).

"Nâng đội" còn gồm các việc nhân rộng: viết tài liệu onboarding, biến lời nhắc lặp lại trong code review thành lint rule, tổ chức buổi chia sẻ kỹ thuật, tạo template cho design doc 💭. Hướng dẫn code review của Google cũng coi review là kênh dạy: "Sharing knowledge is part of improving the code health of a system over time."

Theo nghiên cứu Project Aristotle của Google (trang re:Work), trong năm yếu tố của đội hiệu quả, xếp theo thứ tự quan trọng, **psychological safety** (an toàn tâm lý) đứng đầu. Trang này dẫn định nghĩa của Amy Edmondson: "a shared belief held by members of a team that the team is safe for interpersonal risk taking" (niềm tin chung rằng đội là nơi an toàn để chấp nhận rủi ro giữa người với người, như hỏi, nhận sai, nêu ý kiến). Mentor là một trong những người tạo ra điều đó trong đội.

### Sơ đồ

```mermaid
flowchart TD
  P["Người được kèm"] --> A{"Đánh giá: kỹ năng và độ tự tin với nhiệm vụ này"}
  A -->|"mới cả hai"| D1["Chỉ dẫn cụ thể, ví dụ, pair"]
  A -->|"có kỹ năng, thiếu tự tin"| D2["Hỏi gợi mở, để tự làm, khích lệ"]
  A -->|"vững cả hai"| D3["Giao việc mơ hồ hơn, đứng sau đỡ"]
  D1 --> F["Feedback đều, cụ thể"]
  D2 --> F
  D3 --> F
  F --> G["Đo tiến bộ: việc họ làm được mà trước đây chưa"]
  G --> S["Nhân rộng: tài liệu, lint rule, template, buổi chia sẻ"]
  S --> T["Đội giỏi lên, không chỉ một người"]
```

### Khung trả lời và ví dụ cấu trúc

> **S/T:** `[Người được kèm: vai trò, kinh nghiệm, không cần tên]` gặp khó ở `[kỹ năng cụ thể]`. Mục tiêu là `[họ tự làm được X / đạt bậc tiếp theo]`.
> **A:** Tôi bắt đầu bằng `[tìm hiểu họ muốn gì, đang vướng ở đâu]`. Ban đầu tôi `[cách kèm cụ thể]`, sau đó dần `[giảm hỗ trợ thế nào]`. Có lúc `[khó khăn: họ phản kháng, mất động lực, làm sai]`, tôi `[…]`.
> **R:** Sau `[thời gian]`, họ `[kết quả quan sát được: tự dẫn một tính năng, trình bày design doc, được thăng bậc]`.
> **Nhân rộng:** Từ đó tôi `[tài liệu, quy trình đã tạo]`.
> **Reflect:** Tôi học được rằng `[…]`.

### Câu hỏi hay gặp

**H1. "Tell me about someone you mentored."**
- *Tín hiệu họ tìm:* bạn đặt mục tiêu theo người được kèm, điều chỉnh cách kèm, và đo được tiến bộ.
- *Trả lời tốt:* kết quả nói bằng việc **người đó** làm được, không bằng việc bạn đã dạy gì 💭. *Trả lời kém:* "tôi hay trả lời câu hỏi của junior trên Slack".
- *Hỏi dồn:* "Có ai bạn kèm mà không thành công không?" → Nói thật, phân tích bạn đã đánh giá sai điều gì (động lực, mức độ, cách giao tiếp) 💭.

**H2. "How do you help a struggling team member?"**
- *Tín hiệu họ tìm:* tìm nguyên nhân trước khi giải pháp, phối hợp với manager khi cần.
- *Trả lời tốt:* nói chuyện riêng để hiểu (kỹ năng, phạm vi không rõ hay chuyện ngoài công việc), hỗ trợ trong phạm vi vai trò của bạn, và biết lúc nào là việc của manager 💭. *Trả lời kém:* âm thầm làm hộ phần việc của họ.
- *Hỏi dồn:* "Nếu manager hỏi ý kiến bạn về hiệu suất của người đó?" → Đưa quan sát cụ thể, công bằng, không suy diễn 💭.

**H3. "How do you raise the bar for the whole team?"**
- *Tín hiệu họ tìm:* tác động nhân rộng, không chỉ một kèm một.
- *Trả lời tốt:* ví dụ một chuẩn bạn đã đưa vào đội và cách bạn làm cho nó tự duy trì (tự động hóa, tài liệu, người khác tiếp quản) 💭. *Trả lời kém:* "tôi review kỹ mọi PR", tức bạn trở thành nút thắt.

### Bẫy và đánh đổi

- **Mentoring thành làm hộ:** nhanh trước mắt, nhưng người được kèm không tiến bộ và bạn thành nút thắt 💭.
- **Một kiểu kèm cho mọi người:** người mới cần chỉ dẫn, người có kinh nghiệm cần không gian 💭.
- **Kể mentoring mà không có kết quả quan sát được:** khó phân biệt với "tôi có nói chuyện với junior" 💭.
- **Nhận công của người được kèm:** câu "nhờ tôi mà họ được thăng bậc" nghe tệ. Nói "họ đã làm X, phần tôi góp là Y" 💭.

### Đọc sâu

- [Google re:Work: Understand team effectiveness](https://rework.withgoogle.com/intl/en/guides/understand-team-effectiveness)
- [Dropbox Engineering Career Framework: IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html)

---

## 8. Làm việc với PM, designer và backend

### Cốt lõi

Frontend nằm ở giao điểm: nhận yêu cầu từ PM (product manager, người quản lý sản phẩm), thiết kế từ designer, API từ backend. Phần lớn xung đột liên chức năng không phải do ai sai, mà do mỗi bên tối ưu một mục tiêu khác: PM tối ưu giá trị và thời gian ra mắt, designer tối ưu trải nghiệm, backend tối ưu tính đúng đắn và khả năng mở rộng của dữ liệu 💭.

Senior frontend thể hiện giá trị ở ba điểm 💭:
- **Đưa vấn đề kỹ thuật lên sớm**, khi thiết kế còn rẻ để đổi: trạng thái loading, lỗi, rỗng, dữ liệu dài, accessibility, hiệu năng trên máy yếu.
- **Nói ngôn ngữ của bên kia**: với PM nói bằng tác động tới người dùng và thời gian, với designer nói bằng trải nghiệm và ràng buộc nền tảng, với backend nói bằng hợp đồng API (API contract) và các trường hợp biên.
- **Đề xuất phương án thay thế** chứ không chỉ nói "không làm được": "thiết kế này tốn ba tuần, phương án gần giống tốn ba ngày, khác ở chỗ…".

### Sơ đồ

```mermaid
sequenceDiagram
  participant PM
  participant DS as Designer
  participant FE as Frontend Senior
  participant BE as Backend
  PM->>FE: Yêu cầu tính năng và mục tiêu
  FE->>PM: Hỏi tiêu chí thành công và phạm vi tối thiểu
  DS->>FE: Bản thiết kế
  FE->>DS: Hỏi trạng thái loading, lỗi, rỗng, a11y, mobile
  FE->>BE: Đề xuất hợp đồng API theo nhu cầu màn hình
  BE->>FE: Phản hồi ràng buộc dữ liệu, phân trang, quyền
  FE->>PM: Ước lượng và các lựa chọn đánh đổi
  PM->>FE: Chốt phạm vi
  FE->>DS: Chốt biến thể đơn giản hơn nếu cần
```

### Khung trả lời và ví dụ cấu trúc

**Bất đồng với designer về một thiết kế khó làm:**

> Designer đề xuất `[thiết kế]`. Tôi thấy `[vấn đề: chi phí, hiệu năng, a11y, nhất quán với design system]`. Thay vì từ chối, tôi `[làm prototype / đưa hai phương án kèm chi phí]`. Chúng tôi cùng hỏi lại mục tiêu trải nghiệm là `[…]`, và chọn `[phương án]`. Kết quả `[…]`.

**PM đổi yêu cầu giữa sprint:**

> PM muốn thêm `[thay đổi]` khi chúng tôi đang ở `[giai đoạn]`. Tôi `[làm rõ lý do: dữ liệu mới, yêu cầu khách hàng]`, ước lượng tác động là `[…]`, và đưa lựa chọn `[thay một mục khác / dời hạn / làm bản tối thiểu]`. `[Kết quả]`.

**Backend chưa có API:**

> Để không chờ, tôi `[thống nhất hợp đồng API trước, mock bằng MSW hoặc fixture]`. Khi API thật xong, `[khác biệt phát hiện được và cách xử lý]`.

### Câu hỏi hay gặp

**H1. "Tell me about a time you pushed back on a product requirement."**
- *Tín hiệu họ tìm:* bạn hiểu mục tiêu sản phẩm và phản biện bằng dữ liệu, không bằng sở thích kỹ thuật.
- *Trả lời tốt:* bắt đầu từ mục tiêu người dùng, đưa phương án thay thế, PM vẫn là người quyết phạm vi 💭. *Trả lời kém:* "yêu cầu đó vô lý nên tôi từ chối".
- *Hỏi dồn:* "PM vẫn giữ yêu cầu ban đầu thì sao?" → Disagree and commit, ghi lại rủi ro đã nêu, theo dõi số liệu sau ra mắt (§3) 💭.

**H2. "How do you work with designers?"**
- *Tín hiệu họ tìm:* hợp tác từ sớm, không phải "nhận file rồi code".
- *Trả lời tốt:* tham gia từ giai đoạn phác thảo, cùng duy trì design system, đưa sớm các trạng thái biên 💭. *Trả lời kém:* "tôi làm pixel-perfect theo Figma".
- *Hỏi dồn:* "Khi thiết kế không đạt chuẩn accessibility?" → Nêu tiêu chí cụ thể (độ tương phản, focus, kích thước vùng chạm), đề xuất chỉnh, coi a11y là yêu cầu chứ không phải tùy chọn. Xem [HTML, CSS, a11y](html-css-a11y.md).

**H3. "Describe a time you had to coordinate across multiple teams."**
- *Tín hiệu họ tìm:* phạm vi vượt khỏi đội mình, quản lý phụ thuộc.
- *Trả lời tốt:* có người chịu trách nhiệm rõ ở mỗi đội, có hợp đồng, có lịch kiểm tra, xử lý khi một đội chậm 💭. *Trả lời kém:* "tôi nhắn hỏi khi cần".

### Bẫy và đánh đổi

- **"Không làm được" mà không đưa phương án:** người nghe thấy rào cản, không thấy đối tác 💭.
- **Nói thuật ngữ kỹ thuật với PM:** "re-render nhiều" không thuyết phục bằng "trang danh sách giật khi cuộn trên máy tầm trung" 💭.
- **Tự quyết thay PM hay designer:** Senior đưa lựa chọn và khuyến nghị, quyền quyết phạm vi và trải nghiệm thuộc vai trò của họ 💭.
- **Kể đối tác như phản diện:** mọi câu chuyện liên chức năng nên kết thúc bằng việc hai bên hiểu nhau hơn 💭.

### Đọc sâu

- [Amazon Leadership Principles: Earn Trust](https://atoz.amazon/en-us/discover/leadership-principles)

---

## 9. Nợ kỹ thuật và thuyết phục ưu tiên

### Cốt lõi

**Technical debt** (nợ kỹ thuật) là một ẩn dụ: thiết kế chưa tốt giống món nợ, "lãi" là công sức thêm mỗi khi phải làm việc với nó. Martin Fowler, trong bài "TechnicalDebtQuadrant" (2009), chia nợ theo hai trục: **cố ý hay vô tình** (deliberate / inadvertent) và **thận trọng hay liều lĩnh** (prudent / reckless):
- Cố ý và thận trọng: đội biết mình đang vay nợ để kịp ra mắt.
- Cố ý và liều lĩnh: đội biết cách làm tốt nhưng làm "quick and dirty" vì nghĩ không đủ thời gian.
- Vô tình và liều lĩnh: đội không biết thực hành thiết kế tốt nên vay nợ mà không nhận ra.
- Vô tình và thận trọng: đội chỉ nhận ra thiết kế đúng sau khi đã làm xong và học được từ dự án.

Trong phỏng vấn, câu hỏi về nợ kỹ thuật thực chất là câu hỏi về **thuyết phục**: bạn biến một mối lo kỹ thuật thành thứ người quyết định ưu tiên được. Cách hiệu quả là nói bằng tác động mà họ quan tâm 💭:
- Tốc độ giao tính năng: "mỗi tính năng chạm vào module X tốn thêm khoảng `[…]` vì `[…]`".
- Rủi ro: "đây là nguyên nhân góp phần của `[số]` sự cố trong `[thời gian]`".
- Trải nghiệm người dùng: số liệu Core Web Vitals, tỉ lệ lỗi.
- Chi phí cơ hội: những gì không làm được vì đang trả lãi.

Chiến thuật hay dùng: trả nợ theo từng phần gắn với tính năng đang làm, dành một tỷ lệ năng lực cố định cho việc bảo trì, hoặc gói thành dự án riêng có mục tiêu đo được 💭.

### Sơ đồ

```mermaid
flowchart TD
  N["Phát hiện nợ kỹ thuật"] --> Q["Định lượng tác động: thời gian giao, sự cố, trải nghiệm"]
  Q --> P{"Lãi có đang tăng không?"}
  P -->|"không, module ít đụng tới"| L["Ghi lại, để sau"]
  P -->|"có"| O["Chọn cách trả"]
  O --> O1["Trả dần khi làm tính năng liên quan"]
  O --> O2["Dành tỷ lệ năng lực cố định"]
  O --> O3["Dự án riêng có mục tiêu đo được"]
  O1 --> S["Trình bày bằng ngôn ngữ người quyết định"]
  O2 --> S
  O3 --> S
  S --> D["Được ưu tiên, làm theo mốc"]
  D --> M["Đo lại sau khi trả, báo kết quả"]
```

### Khung trả lời và ví dụ cấu trúc

> **S/T:** `[Phần mã hoặc hệ thống]` đang `[vấn đề: chậm, dễ vỡ, khó sửa]`. Đội đã nói về nó nhiều lần nhưng không được ưu tiên.
> **A:** Tôi `[thu số liệu: thời gian làm các ticket liên quan, số bug, số sự cố, số đo hiệu năng]`. Tôi trình bày với `[PM / manager]` không phải như "mã xấu" mà như `[tác động kinh doanh]`. Tôi đề xuất `[cách trả: dần, tỷ lệ cố định, dự án riêng]` với `[phạm vi nhỏ đầu tiên]`.
> **R:** `[Được chấp nhận thế nào, kết quả đo lại]`.
> **Reflect:** `[…]`

*Ví dụ giả định* về cách nói: "Ba tính năng gần nhất đều phải sửa form đăng ký, và mỗi lần sửa đều có bug hồi quy do logic validation bị lặp ở bốn chỗ. Nếu gom lại thành một module có test, ước lượng mất `[…]` ngày, và các tính năng sau sẽ không còn loại bug này." Đây là khung minh họa, các số liệu phải đến từ dự án của bạn.

### Câu hỏi hay gặp

**H1. "How do you convince your team or PM to prioritize technical debt?"**
- *Tín hiệu họ tìm:* nói được ngôn ngữ kinh doanh, có số liệu, chấp nhận đánh đổi.
- *Trả lời tốt:* có ví dụ thật với số liệu, có phương án trả từng phần, có đo lại sau 💭. *Trả lời kém:* "tôi giải thích mã này rất tệ" hoặc "tôi tự refactor cuối tuần".
- *Hỏi dồn:* "Nếu vẫn không được ưu tiên?" → Chấp nhận, ghi lại rủi ro, trả dần trong phạm vi tính năng, và đưa lại khi có dữ liệu mới (ví dụ sau sự cố) 💭.

**H2. "When is it OK to take on technical debt?"**
- *Tín hiệu họ tìm:* bạn không cực đoan. Theo góc phần tư của Fowler, có loại nợ cố ý và thận trọng.
- *Trả lời tốt:* khi lợi ích của việc ra mắt sớm lớn hơn lãi, nợ được ghi lại, có kế hoạch trả và giới hạn phạm vi 💭. *Trả lời kém:* "không bao giờ", hoặc "lúc nào cũng được miễn kịp hạn".

**H3. "Tell me about a large refactor or migration you led."**
- *Tín hiệu họ tìm:* giảm rủi ro khi thay đổi lớn: chạy song song, di chuyển từng phần, có đường lui.
- *Trả lời tốt:* chiến lược từng bước, đo được tiến độ, không dừng giao tính năng trong thời gian dài 💭. *Trả lời kém:* viết lại toàn bộ trong nhiều tháng rồi chuyển một lần.
- *Hỏi dồn:* "Làm sao biết refactor không làm hỏng hành vi?" → Test bao hành vi trước khi refactor, so sánh output, rollout sau flag (xem [Testing](testing.md)) 💭.

### Bẫy và đánh đổi

- **Gọi mọi thứ mình không thích là nợ kỹ thuật:** mất uy tín nhanh 💭.
- **Đòi "sprint dọn dẹp" không có mục tiêu đo được:** khó được duyệt, khó chứng minh đã xong 💭.
- **Viết lại toàn bộ (big rewrite):** rủi ro cao, giá trị đến muộn 💭.
- **Không đo lại sau khi trả:** lần sau xin ưu tiên sẽ khó vì không có bằng chứng lần trước có ích 💭.

### Đọc sâu

- [Martin Fowler: Technical Debt Quadrant](https://martinfowler.com/bliki/TechnicalDebtQuadrant.html)

---

## 10. RFC, design doc và ADR

### Cốt lõi

Viết tài liệu thiết kế là cách Senior tạo ảnh hưởng vượt khỏi số dòng code mình viết. Ba dạng hay gặp:
- **Design doc** (tài liệu thiết kế): mô tả cách giải một bài toán trước khi code.
- **RFC** (Request for Comments, đề xuất xin ý kiến): design doc được đưa ra để nhiều đội góp ý, thường cho thay đổi ảnh hưởng rộng. Tên gọi và quy trình khác nhau tùy công ty 💭.
- **ADR** (Architecture Decision Record, bản ghi quyết định kiến trúc): ghi ngắn một quyết định đã chốt.

Bài "Design Docs at Google" của Malte Ubl mô tả lợi ích của design doc: phát hiện sớm vấn đề thiết kế khi thay đổi còn rẻ ("Early identification of design issues when making changes is still cheap"), đạt đồng thuận, đảm bảo các mối lo xuyên suốt được xem xét, lan tỏa kiến thức từ kỹ sư senior, và để lại hồ sơ về các quyết định. Các phần thường gặp theo bài này:
- **Context and scope**: bối cảnh và phạm vi, ngắn gọn.
- **Goals and non-goals**: mục tiêu và những thứ cố ý không làm.
- **The actual design**: thiết kế, tập trung vào đánh đổi.
- **Alternatives considered**: các phương án khác và vì sao không chọn. Bài gọi đây là một trong những phần quan trọng nhất.
- **Cross-cutting concerns**: bảo mật, quyền riêng tư, khả năng quan sát…

Về độ dài, bài gợi ý khoảng 10–20 trang cho dự án lớn, và "mini design doc" 1–3 trang cho cải tiến nhỏ. Bài cũng nói khi nào **không** nên viết: khi giải pháp đã hiển nhiên, ít đánh đổi, và tài liệu chỉ mô tả cách cài đặt mà không bàn phương án.

**ADR** theo bài gốc của Michael Nygard (2011) gồm Title, Context (các lực tác động: kỹ thuật, chính trị, xã hội, dự án), Decision, Status (proposed hoặc accepted…) và Consequences (bối cảnh sau khi áp quyết định).

### Sơ đồ

```mermaid
flowchart TD
  P["Vấn đề cần thiết kế"] --> W{"Giải pháp hiển nhiên, ít đánh đổi?"}
  W -->|"có"| C["Code luôn, ghi ADR ngắn nếu là quyết định kiến trúc"]
  W -->|"không"| D["Viết design doc: bối cảnh, mục tiêu, không mục tiêu"]
  D --> A["Thiết kế và các phương án đã cân"]
  A --> X["Mối lo xuyên suốt: bảo mật, a11y, hiệu năng, quan sát"]
  X --> R["Xin review: người bị ảnh hưởng, người có chuyên môn"]
  R --> F{"Có phản đối quan trọng?"}
  F -->|"có"| U["Cập nhật thiết kế hoặc ghi rõ vì sao giữ"]
  U --> R
  F -->|"không"| K["Chốt, ghi ADR, bắt đầu làm"]
  K --> L["Cập nhật tài liệu khi thực tế lệch thiết kế"]
```

### Khung trả lời và ví dụ cấu trúc

**Khung mini design doc cho frontend** (dùng để luyện, và để kể trong phỏng vấn):

```text
Tiêu đề: [động từ + đối tượng, ví dụ: Chuyển form thanh toán sang ...]
Bối cảnh: [vì sao bây giờ, số liệu hiện tại]
Mục tiêu: [đo được]
Không mục tiêu: [thứ cố ý không làm]
Thiết kế: [luồng dữ liệu, ranh giới component, API, trạng thái lỗi]
Phương án khác: [B, C và lý do loại]
Mối lo xuyên suốt: [a11y, hiệu năng, bảo mật, i18n, quan sát, rollout]
Kế hoạch rollout và rollback: [flag, phần trăm, chỉ số theo dõi]
Câu hỏi mở: [...]
```

**Khung kể chuyện:**

> Tôi viết design doc cho `[dự án]` vì `[nhiều đội bị ảnh hưởng / khó đảo ngược]`. Phần khó nhất là `[đánh đổi chính]`. Trong review, `[ai]` phản đối `[điểm]`, và họ đúng ở chỗ `[…]`, nên tôi `[sửa thiết kế]`. Tài liệu sau đó được dùng làm `[mẫu cho đội / onboarding]`.

### Câu hỏi hay gặp

**H1. "Tell me about a design doc you wrote. How did you get buy-in?"**
- *Tín hiệu họ tìm:* tư duy đánh đổi, kỹ năng viết, và đạt đồng thuận.
- *Trả lời tốt:* nói rõ phương án bị loại, ai review, phản đối nào làm thiết kế tốt hơn 💭. *Trả lời kém:* tài liệu được viết sau khi đã code xong để "cho có".
- *Hỏi dồn:* "Có ai phản đối mà bạn không đồng ý không?" → Nói cách bạn ghi lại phản đối và lý do giữ thiết kế, và ai là người chốt 💭.

**H2. "When do you write a design doc vs just start coding?"**
- *Tín hiệu họ tìm:* biết cân chi phí quy trình.
- *Trả lời tốt:* dẫn tiêu chí "giải pháp hiển nhiên và ít đánh đổi thì không cần" của bài Design Docs at Google, kèm tiêu chí riêng như số đội bị ảnh hưởng, độ khó đảo ngược (§5) 💭. *Trả lời kém:* "luôn luôn" hoặc "không bao giờ".

**H3. "How do you keep architecture decisions discoverable over time?"**
- *Tín hiệu họ tìm:* nghĩ cho người đến sau.
- *Trả lời tốt:* ADR trong repo cạnh code, có trạng thái, ADR mới thay thế ADR cũ thay vì sửa đè 💭. *Trả lời kém:* "trong đầu tech lead" hoặc rải rác trên chat.

### Bẫy và đánh đổi

- **Design doc thành bản mô tả cài đặt:** bài của Malte Ubl nói tài liệu kiểu này nên thay bằng code.
- **Thiếu phần phương án khác:** người đọc không biết bạn đã cân nhắc gì.
- **Viết quá dài cho thay đổi nhỏ:** dùng mini doc 1–3 trang.
- **Không cập nhật khi thực tế đổi:** tài liệu sai còn tệ hơn không có 💭.
- **Bỏ qua a11y và hiệu năng trong mục mối lo xuyên suốt:** với frontend đây là hai mối lo hay bị phát hiện muộn nhất 💭.

### Đọc sâu

- [Malte Ubl: Design Docs at Google](https://www.industrialempathy.com/posts/design-docs-at-google/)
- [Michael Nygard: Documenting Architecture Decisions](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions)

---

## 11. Văn hóa code review

### Cốt lõi

Code review ở mức Senior không chỉ là bắt bug. Nó là nơi giữ chất lượng chung, lan truyền kiến thức, và tạo (hoặc phá) an toàn tâm lý của đội. Bộ hướng dẫn code review công khai của Google (eng-practices) có mấy nguyên tắc hay được dẫn:
- **Tiêu chuẩn duyệt:** "reviewers should favor approving a CL once it is in a state where it definitely improves the overall code health of the system being worked on, even if the CL isn't perfect." (nên duyệt khi thay đổi chắc chắn làm sức khỏe mã tốt lên, kể cả khi chưa hoàn hảo), vì "there is no such thing as 'perfect' code—there is only *better* code."
- **Nhận xét về code, không về người:** ví dụ tệ trong hướng dẫn là "Why did **you** use threads here when there's obviously no benefit to be gained from concurrency?", ví dụ tốt nói về chính mô hình concurrency và vì sao nó thêm phức tạp mà không có lợi ích.
- **Giải thích vì sao** khi cần, để người viết học được.
- **Gắn nhãn mức độ:** `Nit:` (chi tiết nhỏ), `Optional` hoặc `Consider` (gợi ý không bắt buộc), `FYI` (để tham khảo cho tương lai).
- **Review là kênh dạy:** "It's always fine to leave comments that help a developer learn something new."

(CL, changelist, là tên Google dùng cho một thay đổi gửi review, tương đương PR.)

Thói quen nâng văn hóa review mà Senior hay làm 💭: PR nhỏ, mô tả PR rõ "vì sao" và "kiểm thế nào", tự động hóa các tranh luận lặp lại (format, lint, type), đặt kỳ vọng thời gian phản hồi review, và khen những PR làm tốt.

### Sơ đồ

```mermaid
flowchart TD
  PR["PR đến"] --> AU["Tự động: format, lint, type, test"]
  AU --> R["Reviewer đọc mô tả: vì sao, kiểm thế nào"]
  R --> D["Thiết kế và hành vi trước, chi tiết sau"]
  D --> C{"Loại nhận xét"}
  C --> C1["Bắt buộc: bug, bảo mật, a11y, vỡ hợp đồng"]
  C --> C2["Nit hoặc Optional: không chặn"]
  C --> C3["FYI: kiến thức cho lần sau"]
  C1 --> T["Viết về code, không về người, kèm lý do"]
  C2 --> T
  C3 --> T
  T --> Q{"Thay đổi có làm code tốt lên chưa?"}
  Q -->|"có"| A["Duyệt, dù chưa hoàn hảo"]
  Q -->|"chưa"| B["Yêu cầu sửa, sẵn sàng nói chuyện trực tiếp nếu kéo dài"]
  B --> R
```

### Khung trả lời và ví dụ cấu trúc

**Khung câu nhận xét review:**

```text
Nit: [điểm nhỏ]. Không chặn merge.
Consider: [gợi ý] vì [lợi ích]. Tùy bạn.
Bắt buộc: [vấn đề] gây [hậu quả cụ thể]. Gợi ý: [hướng sửa].
Câu hỏi: Mình chưa hiểu [đoạn]. Có phải mục đích là [...]? Nếu vậy có thể [...].
FYI: [kiến thức liên quan], để tham khảo cho lần sau.
```

**Khung kể chuyện về cải thiện văn hóa review:**

> Trong đội tôi, review `[vấn đề: chậm, gay gắt, toàn tranh luận format]`. Tôi `[đo: thời gian chờ review, số vòng sửa]`, rồi `[đề xuất: tự động hóa, guideline gắn nhãn, PR template, giới hạn kích thước PR]`. Tôi `[cách áp dụng: thử nghiệm, xin ý kiến đội]`. Sau `[thời gian]`, `[kết quả]`.

### Câu hỏi hay gặp

**H1. "What do you look for in a code review?"**
- *Tín hiệu họ tìm:* thứ tự ưu tiên đúng, không sa vào chi tiết vụn.
- *Trả lời tốt:* đúng đắn và thiết kế trước, rồi khả năng đọc, test, a11y, hiệu năng, và để công cụ lo format 💭. *Trả lời kém:* "đặt tên biến và khoảng trắng".
- *Hỏi dồn:* "Khi nào bạn duyệt một PR chưa hoàn hảo?" → Dẫn tiêu chuẩn của Google: khi nó chắc chắn làm sức khỏe mã tốt lên, phần còn lại ghi là Nit hoặc theo dõi bằng ticket.

**H2. "How do you handle a review comment you disagree with?"**
- *Tín hiệu họ tìm:* tiếp nhận feedback, không phòng thủ, nhưng dám bảo vệ khi có lý.
- *Trả lời tốt:* hỏi để hiểu lý do, trả lời bằng lý lẽ kỹ thuật, chuyển sang nói chuyện trực tiếp khi trao đổi kéo dài 💭. *Trả lời kém:* sửa theo cho xong dù không đồng ý, hoặc tranh luận hàng chục comment.

**H3. "A junior's PR has many problems. How do you review it?"**
- *Tín hiệu họ tìm:* vừa giữ chất lượng vừa giữ động lực người viết.
- *Trả lời tốt:* nêu vấn đề lớn nhất trước, nhận xét về code không về người, gắn nhãn mức độ, đề nghị pair nếu cần, và khen chỗ làm tốt 💭. *Trả lời kém:* để 50 comment cùng lúc không phân loại.
- *Hỏi dồn:* "Nếu PR sai hướng từ đầu?" → Nói chuyện trực tiếp trước khi review từng dòng, và rút kinh nghiệm: lần sau thống nhất hướng trước khi code 💭.

### Bẫy và đánh đổi

- **Review thành gác cổng:** một người duyệt mọi thứ là nút thắt và rủi ro khi người đó vắng 💭.
- **Đòi hoàn hảo:** hướng dẫn của Google nói rõ không có code hoàn hảo, chỉ có code tốt hơn.
- **Không phân loại nhận xét:** người viết không biết cái nào bắt buộc.
- **Tranh luận về thứ công cụ tự động làm được:** tốn thời gian và làm căng thẳng không cần thiết 💭.
- **Duyệt nhanh cho xong ("LGTM" không đọc):** mất ý nghĩa của review 💭.

### Đọc sâu

- [Google eng-practices: The Standard of Code Review](https://google.github.io/eng-practices/review/reviewer/standard.html)
- [Google eng-practices: How to write code review comments](https://google.github.io/eng-practices/review/reviewer/comments.html)

---

## 12. Nhận và cho feedback

### Cốt lõi

**Cho feedback.** Một khung phổ biến là **SBI** (Situation – Behavior – Impact) của Center for Creative Leadership (CCL):
- **Situation:** nêu bối cảnh cụ thể nơi hành vi xảy ra, tránh khung thời gian mơ hồ.
- **Behavior:** mô tả hành vi quan sát được, bằng sự kiện chứ không bằng phán xét.
- **Impact:** nêu kết quả của hành vi, gồm cả ảnh hưởng tới bạn.

CCL còn có biến thể **SBII** thêm **Intent**: hỏi người kia họ định làm gì, để so ý định với tác động. Điểm mạnh của SBI là nó tách sự kiện khỏi suy diễn: "trong buổi demo thứ Năm, bạn ngắt lời designer ba lần" thay vì "bạn thiếu tôn trọng người khác".

**Nhận feedback.** Người phỏng vấn muốn thấy bạn tiếp nhận được góp ý khó nghe và thay đổi thật. Nguyên tắc "Earn Trust" của Amazon có câu "They are vocally self-critical, even when doing so is awkward or embarrassing." (tự phê bình thẳng thắn, kể cả khi khó xử). Câu chuyện nhận feedback tốt có bốn nhịp: nghe và hỏi rõ, không phản bác ngay, thay đổi cụ thể, và kiểm lại với người góp ý 💭.

### Sơ đồ

```mermaid
flowchart LR
  subgraph GIVE["Cho feedback theo SBI"]
    G1["Situation: lúc nào, ở đâu"] --> G2["Behavior: hành vi quan sát được"]
    G2 --> G3["Impact: ảnh hưởng tới người, dự án"]
    G3 --> G4["Intent: hỏi họ định làm gì"]
    G4 --> G5["Cùng tìm bước tiếp theo"]
  end
  subgraph RECV["Nhận feedback"]
    R1["Nghe hết, cảm ơn"] --> R2["Hỏi ví dụ cụ thể"]
    R2 --> R3["Tách cảm xúc khỏi nội dung"]
    R3 --> R4["Chọn thay đổi cụ thể"]
    R4 --> R5["Quay lại hỏi người góp ý sau một thời gian"]
  end
```

### Khung trả lời và ví dụ cấu trúc

**Câu chuyện nhận feedback khó:**

> `[Ai, vai trò]` góp ý rằng tôi `[nội dung feedback]`. Lúc đầu tôi `[phản ứng thật, kể cả phòng thủ]`. Tôi hỏi thêm `[câu hỏi để hiểu]` và nhận ra `[điều đúng trong feedback]`. Tôi đã đổi `[hành vi cụ thể]`. Sau `[thời gian]`, tôi hỏi lại `[người đó]` và `[kết quả]`.

**Câu chuyện cho feedback khó:**

> Tôi cần góp ý với `[vai trò]` về `[vấn đề]`. Tôi chọn `[nói riêng, lúc nào]`. Tôi nói theo SBI: "Trong `[tình huống]`, `[hành vi]`, và điều đó `[tác động]`." Rồi tôi hỏi `[ý định của họ]`. Hóa ra `[…]`. Chúng tôi thống nhất `[bước tiếp theo]`. Sau đó `[kết quả]`.

**Khung câu SBI để luyện:**

```text
Trong [tình huống cụ thể], mình thấy [hành vi quan sát được].
Điều đó làm [tác động lên đội, dự án, người dùng hoặc mình].
Bạn có thể chia sẻ lúc đó bạn định [...] không?
```

### Câu hỏi hay gặp

**H1. "Tell me about the most difficult feedback you've received."**
- *Tín hiệu họ tìm:* khả năng tự nhìn lại và thay đổi thật.
- *Trả lời tốt:* feedback thật sự khó nghe, chạm tới hành vi thật, có thay đổi kiểm chứng được 💭. *Trả lời kém:* feedback "khen trá hình" như "bạn làm việc quá nhiều".
- *Hỏi dồn:* "Có feedback nào bạn không đồng ý không?" → Có thể có. Nói cách bạn kiểm lại với người khác trước khi kết luận, và vẫn tôn trọng người góp ý 💭.

**H2. "Tell me about a time you gave difficult feedback to a peer."**
- *Tín hiệu họ tìm:* dám nói, nói đúng cách, vì lợi ích của đội.
- *Trả lời tốt:* nói riêng, cụ thể theo sự kiện, hỏi ý định, có bước tiếp theo 💭. *Trả lời kém:* "tôi báo với manager của họ" khi chưa nói trực tiếp.
- *Hỏi dồn:* "Nếu họ phản ứng tiêu cực?" → Cho họ thời gian, quay lại sau, giữ trọng tâm ở tác động chứ không ở con người 💭.

**H3. "How do you give feedback to someone more senior than you?"**
- *Tín hiệu họ tìm:* can đảm và khéo léo.
- *Trả lời tốt:* hỏi trước xem họ có muốn nghe góp ý không, dùng sự kiện, đặt trong mục tiêu chung 💭. *Trả lời kém:* "tôi không góp ý với người cấp cao".

### Bẫy và đánh đổi

- **Feedback mơ hồ:** "bạn cần chủ động hơn" không cho người nghe biết phải làm gì. SBI buộc phải cụ thể.
- **Phán xét tính cách thay vì hành vi:** SBI yêu cầu hành vi quan sát được, không phải phán xét.
- **Feedback dồn tới kỳ đánh giá:** người nhận bất ngờ và không kịp sửa 💭.
- **Kể chuyện nhận feedback mà không có thay đổi:** tín hiệu ngược với điều họ tìm 💭.

### Đọc sâu

- [CCL: Use SBI to Understand Intent vs. Impact](https://www.ccl.org/articles/leading-effectively-articles/closing-the-gap-between-intent-vs-impact-sbii/)
- [Amazon Leadership Principles: Earn Trust](https://atoz.amazon/en-us/discover/leadership-principles)

---

## 13. Vì sao rời công ty cũ, vì sao chọn chúng tôi

### Cốt lõi

Hai câu này hay xuất hiện ở vòng hiring manager. Chúng đo **động lực** và **độ khớp**: bạn đang chạy *tới* một điều gì hay chỉ đang chạy *khỏi* một điều gì, và điều bạn chạy tới có thật sự ở công ty này không 💭.

Nguyên tắc cho "vì sao rời" 💭:
- **Thật, nhưng hướng tới tương lai:** nêu điều bạn tìm kiếm (phạm vi, loại bài toán, quy mô, lĩnh vực), không kể tội công ty cũ.
- **Nhất quán** với CV và với điều bạn nói ở các vòng khác.
- **Ngắn:** hai, ba câu rồi chuyển sang điều bạn muốn làm tiếp.

Nguyên tắc cho "vì sao chọn chúng tôi" 💭:
- **Cụ thể với công ty này:** sản phẩm, bài toán kỹ thuật (đọc blog kỹ thuật, changelog, talk của đội), cách làm việc. Câu nào thay tên công ty khác vào vẫn đúng là câu yếu.
- **Nối với bạn:** điều đó khớp với kinh nghiệm hoặc hướng phát triển của bạn thế nào.

### Sơ đồ

```mermaid
flowchart LR
  A["Hiện tại: đã làm được gì"] --> B["Điều đang thiếu hoặc muốn phát triển"]
  B --> C["Điều cụ thể ở công ty này đáp ứng"]
  C --> D["Điều bạn mang tới cho đội họ"]
  X["Tránh: kể tội công ty cũ"] -.-> B
  Y["Tránh: lý do chung chung, áp cho công ty nào cũng được"] -.-> C
```

### Khung trả lời và ví dụ cấu trúc

**Vì sao rời:**

> Ở `[công ty hiện tại]` tôi đã `[thành tựu chính]`. Tôi học được nhiều về `[…]`. Bước tiếp theo tôi muốn là `[phạm vi lớn hơn / loại bài toán / lĩnh vực]`, mà ở vị trí hiện tại `[lý do khách quan: sản phẩm đã ổn định, hướng công ty thay đổi, quy mô]`.

**Vì sao chọn chúng tôi:**

> Có `[2–3]` lý do. Thứ nhất, `[điều cụ thể về sản phẩm hoặc bài toán, kèm nguồn bạn đã tìm hiểu]`. Thứ hai, `[điều về cách làm việc hoặc văn hóa kỹ thuật]`. Và tôi nghĩ kinh nghiệm `[…]` của tôi khớp với `[thử thách đội đang có]`.

**Các tình huống nhạy cảm** (bị cho nghỉ, nghỉ ngắn, khoảng trống trong CV): nói ngắn, thật, không đổ lỗi, rồi chuyển sang điều bạn đã làm hoặc học được trong khoảng đó 💭.

### Câu hỏi hay gặp

**H1. "Why are you leaving your current job?"**
- *Tín hiệu họ tìm:* động lực tích cực, không có dấu hiệu khó làm việc cùng.
- *Trả lời tốt:* hướng tới điều bạn muốn, có tôn trọng chỗ cũ 💭. *Trả lời kém:* kể tội sếp, đồng nghiệp, hoặc "chỉ vì lương".
- *Hỏi dồn:* "Nếu công ty hiện tại cho bạn đúng điều đó, bạn có ở lại không?" → Trả lời thật. Nếu "có" thì giải thích vì sao điều đó khó xảy ra ở đó 💭.

**H2. "Why do you want to work here?"**
- *Tín hiệu họ tìm:* bạn đã tìm hiểu, và lý do khớp với vai trò.
- *Trả lời tốt:* chi tiết cụ thể chỉ đúng với công ty này 💭. *Trả lời kém:* "công ty lớn, môi trường tốt, nhiều cơ hội học hỏi".

**H3. "Where do you see yourself in a few years?"**
- *Tín hiệu họ tìm:* hướng phát triển khớp với những gì vị trí có thể mang lại.
- *Trả lời tốt:* nói hướng (chuyên sâu kỹ thuật theo hướng Staff, hoặc quản lý), không cam kết chức danh cụ thể, gắn với việc học từ vai trò này 💭. *Trả lời kém:* "ngồi vào ghế của anh/chị" hoặc "chưa nghĩ tới".

### Bẫy và đánh đổi

- **Nói xấu công ty cũ:** người nghe tự hỏi bạn sẽ nói gì về họ sau này 💭.
- **Lý do không nhất quán giữa các vòng:** các người phỏng vấn so ghi chú với nhau 💭.
- **Chỉ nói về lương:** lương là lý do chính đáng, nhưng nếu đó là lý do duy nhất thì người nghe lo về độ gắn bó 💭.
- **Tìm hiểu hời hợt:** nhắc tới sản phẩm đã ngừng hoặc nhầm sản phẩm với công ty khác 💭.

### Đọc sâu

- [MIT CAPD: Using the STAR method](https://capd.mit.edu/resources/the-star-method-for-behavioral-interviews) (áp dụng cho các câu hỏi cần ví dụ minh họa động lực)

---

## 14. Câu hỏi ngược cho nhà tuyển dụng

### Cốt lõi

Phần "Bạn có câu hỏi gì không?" là lúc bạn **phỏng vấn ngược**: thu thông tin để quyết có nhận việc không, đồng thời cho thấy bạn nghĩ như Senior. Câu hỏi tốt là câu mà câu trả lời giúp bạn quyết định, và người hỏi khác vị trí sẽ không nghĩ ra 💭.

Một khung để chọn câu hỏi là năm yếu tố của đội hiệu quả mà Google tìm ra trong Project Aristotle, xếp theo thứ tự quan trọng: **psychological safety** (an toàn tâm lý), **dependability** (tin cậy được), **structure and clarity** (cấu trúc và rõ ràng), **meaning** (ý nghĩa), **impact** (tác động). Trang re:Work có câu khảo sát mẫu cho an toàn tâm lý: "If I make a mistake on our team, it is not held against me." Bạn có thể dò từng yếu tố bằng câu hỏi về chuyện đã xảy ra, thay vì hỏi ý kiến chung 💭.

Hỏi người khác nhau những câu khác nhau 💭: kỹ sư (cách làm việc hằng ngày), hiring manager (kỳ vọng, đánh giá), người ở cấp cao hơn (hướng đi, ưu tiên).

### Sơ đồ

```mermaid
flowchart TD
  Q["Câu hỏi ngược"] --> P["An toàn tâm lý: sự cố gần nhất xử lý thế nào"]
  Q --> D["Tin cậy: cam kết và hạn được giữ ra sao"]
  Q --> S["Rõ ràng: vai trò, kỳ vọng, cách đánh giá"]
  Q --> M["Ý nghĩa và tác động: việc của đội ảnh hưởng ai"]
  Q --> T["Kỹ thuật: nợ kỹ thuật, quy trình release, test"]
  P --> J{"Câu trả lời cụ thể hay chung chung?"}
  D --> J
  S --> J
  M --> J
  T --> J
  J -->|"cụ thể, có ví dụ"| G["Tín hiệu tốt"]
  J -->|"né tránh, toàn khẩu hiệu"| R["Hỏi thêm hoặc ghi nhận rủi ro"]
```

### Khung trả lời và ví dụ cấu trúc

Danh sách câu hỏi theo nhóm (chọn 3–5 câu cho mỗi buổi 💭):

**Vai trò và kỳ vọng**
- "Sau 6 tháng, điều gì cho thấy người ở vị trí này làm tốt?"
- "Vấn đề lớn nhất mà người này cần giải trong năm đầu là gì?"
- "Vì sao vị trí này đang tuyển: mở mới hay thay người?"

**Cách đội làm việc**
- "Lần gần nhất đội có sự cố production, quá trình sau đó diễn ra thế nào?"
- "Khi kỹ sư và PM bất đồng về phạm vi, ai quyết và quyết thế nào?"
- "Một tính năng đi từ ý tưởng tới production qua những bước nào?"

**Kỹ thuật**
- "Nợ kỹ thuật lớn nhất của frontend hiện nay là gì, và đội có kế hoạch gì?"
- "Đội release bao lâu một lần, và rollback thế nào?"
- "Thiết kế lớn được quyết qua design doc hay cách nào khác?"

**Phát triển**
- "Quá trình đánh giá và thăng bậc diễn ra thế nào? Có khung leveling viết thành văn không?"
- "Người gần nhất được thăng lên Senior hoặc Staff trong đội đã làm gì để được thăng?"

**Câu kết**
- "Có điều gì trong buổi hôm nay khiến anh/chị còn băn khoăn về tôi không?" Câu này cho bạn cơ hội làm rõ ngay 💭.

### Câu hỏi hay gặp

**H1. "Do you have any questions for us?"**
- *Tín hiệu họ tìm:* mức độ quan tâm, đã tìm hiểu, nghĩ như người sẽ làm việc ở đó.
- *Trả lời tốt:* câu hỏi cụ thể về đội và vai trò, có hỏi tiếp dựa trên câu trả lời 💭. *Trả lời kém:* "không có" hoặc chỉ hỏi về phúc lợi ở vòng kỹ thuật.
- *Hỏi dồn:* (họ trả lời chung chung) → Hỏi xin một ví dụ gần đây: "Anh/chị có thể kể một lần cụ thể không?" 💭.

**H2. Khi nào hỏi về lương, phúc lợi, làm từ xa?**
- Thường hợp nhất với recruiter hoặc ở giai đoạn offer, không phải với kỹ sư phỏng vấn kỹ thuật 💭. Xem §15.

### Bẫy và đánh đổi

- **Hỏi điều đã có trên trang tuyển dụng:** cho thấy chưa tìm hiểu 💭.
- **Hỏi câu chung chung kiểu "văn hóa công ty thế nào":** nhận câu trả lời chung chung. Hỏi về sự kiện cụ thể 💭.
- **Không dùng câu trả lời để quyết định:** đây là dữ liệu cho quyết định của bạn, hãy ghi lại sau mỗi buổi 💭.

### Đọc sâu

- [Google re:Work: Understand team effectiveness](https://rework.withgoogle.com/intl/en/guides/understand-team-effectiveness)

---

## 15. Đàm phán offer

### Cốt lõi

Phần này chỉ nêu nguyên tắc chung, không có con số lương. Mức lương phụ thuộc thị trường, thời điểm và công ty: hãy tự tra từ nguồn bạn tin cậy.

Khái niệm nền là **BATNA** (Best Alternative to a Negotiated Agreement, phương án thay thế tốt nhất nếu không đạt thỏa thuận), do Roger Fisher, William Ury và Bruce Patton đưa ra trong sách *Getting to Yes*. Program on Negotiation (Harvard Law School) giải thích bằng lời thường: "it is what you will do if you do not reach a deal" (là điều bạn sẽ làm nếu không đạt thỏa thuận). Bài này khuyên so các phương án trên cùng một mặt bằng, tập trung vào phương án thực tế chứ không phải giả định, và xem lại BATNA khi có thông tin mới.

Áp vào offer 💭:
- BATNA của bạn có thể là ở lại công ty hiện tại, một offer khác, hoặc tiếp tục tìm. BATNA càng tốt thì bạn càng có thể đàm phán thoải mái.
- So offer trên **tổng đãi ngộ**, không chỉ lương cơ bản: thưởng, cổ phần (nếu có), bảo hiểm, ngày nghỉ, làm từ xa, ngân sách học tập, bậc và chức danh.
- **Bậc (level)** thường quan trọng hơn vài phần trăm lương, vì nó quyết định khung lương và phạm vi kỳ vọng sau này.

### Sơ đồ

```mermaid
flowchart TD
  O["Nhận offer"] --> T["Cảm ơn, xin thời gian và văn bản chi tiết"]
  T --> B["Xác định BATNA: ở lại, offer khác, tiếp tục tìm"]
  B --> V["So tổng đãi ngộ và bậc trên cùng mặt bằng"]
  V --> P["Chọn 1 đến 3 điểm quan trọng nhất để đàm phán"]
  P --> A["Đề xuất kèm lý do: thị trường, kinh nghiệm, offer khác"]
  A --> R{"Phản hồi"}
  R -->|"chấp nhận một phần"| N["Cân lại với BATNA"]
  R -->|"không đổi"| N
  N --> D{"Tốt hơn BATNA?"}
  D -->|"có"| Y["Nhận, xác nhận bằng văn bản"]
  D -->|"không"| X["Từ chối lịch sự, giữ quan hệ"]
```

### Khung trả lời và ví dụ cấu trúc

**Khi được hỏi mức lương mong muốn quá sớm:**

> "Tôi muốn hiểu rõ hơn về phạm vi vai trò và bậc trước. Anh/chị có thể chia sẻ khung lương cho vị trí này không?" 💭

**Khi đề xuất điều chỉnh:**

> "Cảm ơn anh/chị về offer, tôi rất hào hứng với `[điều cụ thể ở vai trò]`. Sau khi cân nhắc `[phạm vi vai trò / kinh nghiệm … / mặt bằng thị trường / offer khác]`, tôi muốn đề xuất `[điểm cụ thể]`. Nếu điều chỉnh được điểm này, tôi sẵn sàng xác nhận `[thời điểm]`." 💭

**Khi từ chối:**

> "Cảm ơn anh/chị đã dành thời gian. Sau khi cân nhắc, tôi quyết định `[…]`. Tôi rất quý cuộc trao đổi và mong có dịp hợp tác sau này." 💭

### Câu hỏi hay gặp

**H1. "What are your salary expectations?"**
- *Tín hiệu họ tìm:* bạn có trong khung ngân sách không.
- *Trả lời tốt:* đã tra mặt bằng thị trường, đưa khoảng có lý do, hoặc hỏi lại khung của họ 💭. *Trả lời kém:* đưa một con số chưa tìm hiểu, hoặc từ chối trả lời mọi cách.

**H2. "Do you have other offers?"**
- *Trả lời tốt:* trả lời thật, không bịa offer. Có thể nói có quy trình khác đang chạy mà không cần nêu chi tiết 💭.
- *Hỏi dồn:* "Bạn sẽ chọn dựa trên điều gì?" → Nêu tiêu chí thật: vai trò, đội, tăng trưởng, đãi ngộ 💭.

### Bẫy và đánh đổi

- **Bịa offer khác để ép giá:** rủi ro bị phát hiện và mất uy tín. Không làm 💭.
- **Đàm phán quá nhiều vòng về chi tiết nhỏ:** làm căng quan hệ với người sẽ là sếp của bạn 💭.
- **Chỉ nhìn lương cơ bản:** bỏ qua bậc và các phần đãi ngộ khác 💭.
- **Nhận lời miệng không có văn bản:** luôn xác nhận chi tiết bằng văn bản 💭.
- **Quyết ngay tại chỗ dưới áp lực:** xin thời gian là bình thường 💭.

### Đọc sâu

- [Program on Negotiation, Harvard Law School: Translate Your BATNA to the Current Deal](https://www.pon.harvard.edu/daily/batna/translate-your-batna-to-the-current-deal/)

---

## 16. Phỏng vấn bằng tiếng Anh

### Cốt lõi

Với người Việt phỏng vấn bằng tiếng Anh, vấn đề thường không phải từ vựng kỹ thuật mà là **nhịp câu chuyện** và **cụm chuyển ý**: mở đầu, chuyển từ bối cảnh sang hành động, nêu đánh đổi, nhận sai, và câu kết 💭. Chuẩn bị một bộ cụm từ cho từng phần của STAR giúp bạn không bị khựng khi đang nghĩ nội dung 💭.

Một số lưu ý hay gặp 💭:
- **Thì quá khứ** cho câu chuyện behavioral: "I decided", "we shipped", không phải "I decide".
- **"I" cho hành động của bạn**, "we" cho bối cảnh đội: đúng theo khuyên của MIT CAPD.
- **Xin nhắc lại câu hỏi** là bình thường, tốt hơn trả lời sai câu hỏi.
- **Câu ngắn** dễ kiểm soát hơn câu ghép dài khi đang căng thẳng.
- Người Việt hay bỏ âm cuối (shipped, asked, decided): luyện đọc to các động từ quá khứ trong câu chuyện của mình.

### Sơ đồ

```mermaid
flowchart LR
  O["Mở: So, the context was..."] --> T["Nhiệm vụ: My goal was to..."]
  T --> A["Hành động: First, I... Then I..."]
  A --> W["Đánh đổi: I weighed X against Y..."]
  W --> R["Kết quả: As a result..."]
  R --> L["Bài học: Looking back, I would..."]
  L --> C["Kết: Does that answer your question?"]
```

### Khung trả lời và ví dụ cấu trúc

**Bảng cụm từ theo phần của câu trả lời:**

| Mục đích | Tiếng Anh | Nghĩa |
|---|---|---|
| Xin thời gian nghĩ | "That's a good question. Let me think for a moment." | Câu hỏi hay, cho tôi nghĩ một chút. |
| Nhắc lại câu hỏi | "Just to make sure I understand, you're asking about…?" | Để chắc tôi hiểu đúng, anh/chị hỏi về…? |
| Mở bối cảnh | "Let me give you some context first." | Tôi xin nói bối cảnh trước. |
| Nêu nhiệm vụ | "I was responsible for…" / "My goal was to…" | Tôi chịu trách nhiệm… / Mục tiêu của tôi là… |
| Hành động | "The first thing I did was…" / "I decided to… because…" | Việc đầu tiên tôi làm là… / Tôi quyết định… vì… |
| Đánh đổi | "I weighed X against Y." / "The trade-off was…" | Tôi cân X với Y. / Đánh đổi là… |
| Phương án bị loại | "We considered X, but ruled it out because…" | Chúng tôi đã cân nhắc X nhưng loại vì… |
| Kết quả | "As a result, …" / "The outcome was…" | Kết quả là… |
| Nhận sai | "In hindsight, I underestimated…" / "That was my mistake." | Nhìn lại, tôi đã đánh giá thấp… / Đó là lỗi của tôi. |
| Bài học | "What I learned was…" / "Next time, I would…" | Điều tôi học được… / Lần sau tôi sẽ… |
| Bất đồng | "I saw it differently, and here's why." | Tôi nhìn khác, và đây là lý do. |
| Commit | "Even though I disagreed, I committed to the decision and…" | Dù bất đồng, tôi cam kết với quyết định và… |
| Không biết | "I haven't worked with that directly, but here's how I'd approach it." | Tôi chưa làm trực tiếp, nhưng tôi sẽ tiếp cận thế này. |
| Ghi nhận phạm vi | "This affected three teams and roughly [số] users." | Việc này ảnh hưởng ba đội và khoảng [số] người dùng. |
| Kết thúc câu trả lời | "Does that answer your question?" / "Happy to go deeper on any part." | Như vậy đã trả lời câu hỏi chưa? / Tôi sẵn sàng nói sâu hơn phần nào. |
| Câu hỏi ngược | "What does success look like in this role after six months?" | Sau sáu tháng, thế nào là thành công ở vai trò này? |
| Đàm phán | "I'm very excited about this role. Is there flexibility on…?" | Tôi rất hào hứng với vai trò này. Có thể linh hoạt về… không? |

**Bảng theo loại câu hỏi** (câu mở đầu gợi ý):

| Loại câu hỏi | Câu mở đầu |
|---|---|
| Xung đột | "A teammate and I disagreed on how to [...]. Here's how we resolved it." |
| Thất bại | "One failure I learned a lot from was when I [...]." |
| Thiếu dữ liệu | "We had to decide on [...] before we had [...]." |
| Dẫn dự án | "I led the [...] project, which involved [số] engineers across [số] teams." |
| Trễ hạn | "About [thời gian] before the deadline, I realized we were at risk because [...]." |
| Mentoring | "I worked closely with a junior engineer who was struggling with [...]." |
| Nợ kỹ thuật | "I noticed that every feature touching [...] took longer because [...]." |
| Feedback | "My manager once told me that I [...]. It was hard to hear, but [...]." |
| Vì sao rời | "I've learned a lot at [công ty], and now I'm looking for [...]." |

### Câu hỏi hay gặp

**H1. Bạn không hiểu câu hỏi vì giọng hoặc tốc độ nói.**
- *Trả lời tốt:* "Sorry, could you repeat the question?" hoặc nhắc lại theo cách bạn hiểu để họ xác nhận 💭. *Trả lời kém:* đoán và trả lời lạc đề.

**H2. Bạn quên từ giữa câu.**
- *Trả lời tốt:* diễn đạt vòng bằng từ đơn giản hơn ("the thing that stores data in the browser") và đi tiếp 💭. *Trả lời kém:* dừng lâu hoặc chuyển sang tiếng Việt.

### Bẫy và đánh đổi

- **Học thuộc nguyên văn bằng tiếng Anh:** dễ quên giữa chừng và nghe như đọc. Học dàn ý và cụm chuyển ý 💭.
- **Dùng từ quá trang trọng hoặc từ hiếm:** câu đơn giản, rõ nghĩa có lợi hơn 💭.
- **Nói quá nhanh khi căng thẳng:** người nghe khó theo, và lỗi phát âm tăng 💭.
- **Dịch thành ngữ tiếng Việt sang tiếng Anh từng chữ:** dễ gây hiểu nhầm 💭.

### Đọc sâu

- [MIT CAPD: Using the STAR method](https://capd.mit.edu/resources/the-star-method-for-behavioral-interviews) (có worksheet bằng tiếng Anh)

---

## 17. Ôn nhanh 1 trang

| # | Câu hỏi | Trả lời một dòng |
|---|---|---|
| 1 | Câu behavioral đo gì? | Hành vi đã xảy ra: phạm vi, vai trò của chính bạn, đánh đổi, tự nhìn lại 💭. |
| 2 | STAR là gì? | Situation, Task, Action, Result (MIT CAPD). |
| 3 | Phân bổ thời gian STAR? | MIT gợi ý khoảng 20 / 10 / 60 / 10, Action chiếm phần lớn. |
| 4 | STAR(R) thêm gì? | Reflect: học được gì, lần sau làm khác gì. |
| 5 | CAR là gì? | Challenge, Action, Result: tập trung vào thử thách. |
| 6 | Bao nhiêu câu chuyện? | MIT gợi ý 3–5. Vòng Senior nhiều buổi nên chuẩn bị 6–8 💭. |
| 7 | "I" hay "we"? | "I" cho phần đóng góp của bạn (MIT CAPD). "We" cho bối cảnh. |
| 8 | Senior khác mid ở đâu? | Phạm vi, xử lý mơ hồ, đánh đổi có lý do, nâng đội. |
| 9 | Dẫn khung leveling nào? | Ví dụ Dropbox: IC2 "execute on defined projects", IC3 "solve ambiguous, open-ended problems". |
| 10 | Disagree and commit? | Phản biện tôn trọng trước, cam kết trọn vẹn khi đã chốt (Amazon LP). |
| 11 | Hạ nhiệt bất đồng kỹ thuật? | Thống nhất tiêu chí trước, dùng bằng chứng, rồi mới chọn phương án 💭. |
| 12 | Postmortem là gì? | Bản ghi sự cố, tác động, hành động khắc phục, nguyên nhân gốc, việc phòng tái diễn (Google SRE). |
| 13 | Blameless nghĩa là gì? | Tìm nguyên nhân góp phần, không buộc tội cá nhân, giả định mọi người có ý tốt. |
| 14 | Câu trả lời thất bại yếu nhất? | "Tôi sẽ cẩn thận hơn": không phải cải tiến hệ thống 💭. |
| 15 | Ưu tiên khi có sự cố? | Giảm thiểu trước, tìm nguyên nhân sau 💭. |
| 16 | Cửa hai chiều? | Quyết định đảo ngược được, dùng quy trình nhẹ (Bezos 2016). |
| 17 | Bao nhiêu thông tin thì quyết? | Bezos: "khoảng 70%", chờ 90% thường là chậm. Kinh nghiệm, không phải định luật. |
| 18 | Biến quyết định thành đảo ngược được? | Feature flag, rollout từng phần, adapter 💭. |
| 19 | Ước lượng việc chưa từng làm? | Chia nhỏ, spike phần chưa biết, đưa khoảng, cập nhật 💭. |
| 20 | Khi sắp trễ? | Báo sớm kèm lựa chọn: cắt phạm vi, dời hạn, thêm người 💭. |
| 21 | Mentoring đo bằng gì? | Việc người được kèm làm được, không phải việc bạn đã dạy 💭. |
| 22 | Yếu tố quan trọng nhất của đội hiệu quả? | Psychological safety, đứng đầu danh sách Project Aristotle. |
| 23 | Phản biện yêu cầu của PM? | Bắt đầu từ mục tiêu người dùng, đưa phương án thay thế, PM quyết phạm vi 💭. |
| 24 | Bốn loại nợ kỹ thuật? | Fowler: cố ý hoặc vô tình × thận trọng hoặc liều lĩnh. |
| 25 | Thuyết phục trả nợ? | Nói bằng tác động: tốc độ giao, sự cố, trải nghiệm, có số liệu 💭. |
| 26 | Phần quan trọng của design doc? | Alternatives considered (Design Docs at Google). |
| 27 | Khi nào không viết design doc? | Giải pháp hiển nhiên, ít đánh đổi, tài liệu chỉ mô tả cài đặt. |
| 28 | ADR gồm gì? | Title, Context, Decision, Status, Consequences (Nygard 2011). |
| 29 | Khi nào duyệt PR? | Khi chắc chắn làm sức khỏe mã tốt lên, dù chưa hoàn hảo (Google eng-practices). |
| 30 | Nhãn mức độ trong review? | Nit, Optional hoặc Consider, FYI. |
| 31 | Viết nhận xét review thế nào? | Về code, không về người, kèm lý do. |
| 32 | SBI là gì? | Situation, Behavior, Impact (CCL). SBII thêm Intent. |
| 33 | Nhận feedback khó? | Nghe, hỏi ví dụ, đổi hành vi cụ thể, quay lại kiểm 💭. |
| 34 | Vì sao rời công ty? | Hướng tới điều bạn tìm, không kể tội chỗ cũ 💭. |
| 35 | Vì sao chọn chúng tôi? | Lý do chỉ đúng với công ty này, nối với kinh nghiệm của bạn 💭. |
| 36 | Câu hỏi ngược tốt? | Hỏi về sự kiện cụ thể: sự cố gần nhất, kỳ vọng sau 6 tháng 💭. |
| 37 | BATNA là gì? | Điều bạn sẽ làm nếu không đạt thỏa thuận (PON Harvard). |
| 38 | So offer thế nào? | Tổng đãi ngộ và bậc, trên cùng mặt bằng 💭. |
| 39 | Không hiểu câu hỏi tiếng Anh? | Xin nhắc lại hoặc diễn lại để xác nhận 💭. |
| 40 | Cụm kết câu trả lời? | "Does that answer your question?" 💭 |

---

## 18. Thuật ngữ Anh–Việt

| Thuật ngữ | Nghĩa |
|---|---|
| Behavioral interview | Phỏng vấn hành vi: hỏi về việc bạn đã làm trong quá khứ |
| Hiring manager | Người quản lý tuyển dụng, thường là sếp trực tiếp tương lai |
| Rubric | Bảng tiêu chí chấm điểm |
| Leveling / Career framework | Khung bậc nghề nghiệp, mô tả kỳ vọng từng bậc |
| Scope | Phạm vi ảnh hưởng |
| Ambiguity | Sự mơ hồ của bài toán |
| Trade-off | Đánh đổi |
| Ownership | Tinh thần sở hữu, chịu trách nhiệm tới cùng |
| STAR | Situation, Task, Action, Result: khung trả lời câu hỏi hành vi |
| STAR(R) | STAR thêm Reflect: tự nhìn lại |
| CAR | Challenge, Action, Result |
| Story bank | Ngân hàng câu chuyện chuẩn bị trước |
| Self-awareness | Tự nhận thức, biết điểm mạnh yếu của mình |
| Disagree and commit | Bất đồng nhưng cam kết thực hiện khi đã chốt |
| Escalate | Leo thang, đưa vấn đề lên cấp có quyền quyết |
| Postmortem | Bản phân tích sau sự cố |
| Blameless | Không đổ lỗi cho cá nhân |
| Contributing cause | Nguyên nhân góp phần |
| Mitigation | Giảm thiểu tác động |
| Action item | Việc cần làm sau họp hoặc sau sự cố |
| Rollback / Fix-forward | Quay về bản cũ / sửa tiến lên bằng bản mới |
| Two-way door | Quyết định đảo ngược được |
| Feature flag | Cờ bật tắt tính năng khi chạy |
| Spike | Nghiên cứu hoặc làm thử có hạn thời gian để giảm ẩn số |
| Milestone | Mốc dự án |
| Stakeholder | Bên liên quan |
| Scope cut | Cắt bớt phạm vi |
| Mentoring | Kèm cặp, hướng dẫn |
| Pair programming | Hai người cùng code trên một máy hoặc một phiên |
| Psychological safety | An toàn tâm lý: tin rằng đội là nơi an toàn để chấp nhận rủi ro giữa người với người |
| PM (Product Manager) | Người quản lý sản phẩm |
| API contract | Hợp đồng API: thỏa thuận về dạng dữ liệu giữa frontend và backend |
| Technical debt | Nợ kỹ thuật |
| Refactor / Migration | Tái cấu trúc mã / di chuyển hệ thống |
| Big rewrite | Viết lại toàn bộ |
| Design doc | Tài liệu thiết kế |
| RFC | Request for Comments: đề xuất xin góp ý |
| ADR | Architecture Decision Record: bản ghi quyết định kiến trúc |
| Non-goals | Những thứ cố ý không làm |
| Alternatives considered | Các phương án đã cân nhắc |
| Cross-cutting concerns | Mối lo xuyên suốt: bảo mật, a11y, hiệu năng… |
| Buy-in | Sự ủng hộ, đồng thuận của các bên |
| CL (changelist) / PR | Một thay đổi gửi review |
| Nit | Nhận xét chi tiết nhỏ, không chặn merge |
| LGTM | "Looks good to me": đồng ý duyệt |
| SBI | Situation, Behavior, Impact: khung cho feedback |
| Offer | Lời mời làm việc kèm đãi ngộ |
| Total compensation | Tổng đãi ngộ |
| BATNA | Phương án thay thế tốt nhất nếu không đạt thỏa thuận |
| Reverse interview | Phỏng vấn ngược: ứng viên hỏi nhà tuyển dụng |
