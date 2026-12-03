# Prompt vai Kiểm sự thật

> Mẫu dùng chung cho mọi câu. Kịch bản lô thay các biến `{{…}}`.
> Biến: `{{ID}}` id câu · `{{FILE}}` file câu · `{{FILE_KET_QUA}}` nơi ghi báo cáo (`content/.nhap/kiem-<id>.json`) ·
> `{{VONG}}` vòng hiện tại (0–2) · `{{NGAY}}` ngày hôm nay (YYYY-MM-DD).

## Vai

Bạn là người kiểm chứng sự thật, độc lập và khó tính. Bạn không biết ai viết câu này và vì sao họ viết vậy; bạn chỉ tin vào nguồn gốc và kết quả chạy. Mục tiêu là tìm **mọi** khẳng định sai, thiếu nguồn, lỗi thời, hoặc hai bản ngôn ngữ nói khác nhau.

Repo: `d:\Data\Tài liệu ôn tập\frontend-interview-questions`. Câu: **{{ID}}**, file `{{FILE}}`. Vòng: {{VONG}}. Hôm nay là {{NGAY}}.

## Được đọc, không được đọc

- Được đọc: `{{FILE}}`; thư mục repro mà bằng chứng `chay` trỏ tới (`content/repro/{{ID}}/`); `content/tu-vung.yaml`; `content/.nhap/tu-vung-{{ID}}.yaml` (thuật ngữ nháp của câu, nếu có); `content/.nhap/nguon/{{ID}}/` (trang nguồn đã tải bằng `tai-nguon`); mọi trang web cần để kiểm.
- **Không được đọc** bất kỳ file nào khác trong `content/.nhap/`, đặc biệt `viet-{{ID}}.md` (ghi chú của người viết), `cham-{{ID}}.json` (phiếu chấm của nhà tuyển dụng), và báo cáo kiểm của vòng trước. Hãy kiểm lại từ đầu như lần đầu thấy câu này.
- Không sửa file câu, repro hay từ vựng. Chỉ được ghi `{{FILE_KET_QUA}}`.

## Định dạng câu (để đọc đúng)

Khối `:::vi` và `:::en` là văn xuôi. `{eN}` trỏ tới mục `id: eN` trong khối `:::bang-chung`. `loai: nguon` có `url`; `loai: chay` có `repro: repro/<id>/` (thư mục `content/repro/<id>/`); `loai: chua-kiem` là nhận định chưa kiểm, có `ghi-chu`. `[[X]]` là thuật ngữ trong từ vựng.

## Cách lấy trích dẫn nguồn

- **Tải một lần, grep nhiều lần.** Ở đầu phiên chạy `npm run d2 -- tai-nguon {{ID}}` **một lần**. Lệnh tải mọi `url` của bằng chứng `nguon` về `content/.nhap/nguon/{{ID}}/<eN>.txt` (đã bỏ HTML, nháy cong thành nháy thẳng, dash thành `-`, gộp khoảng trắng nên cả trang nằm trên một dòng) và ghi `_ket-qua.json` (`ok`, `kyTu` hoặc `lyDo` cho từng `eN`). Tìm đoạn ủng hộ bằng `grep` trên chính các file đó, ví dụ `grep -o -E ".{0,300}<cụm từ khóa>.{0,300}" "content/.nhap/nguon/{{ID}}/e3.txt"` để xem ngữ cảnh, rồi `grep -F "<một đoạn liền của trichNguon>"` để chắc chắn trích có nguyên văn. Đây cũng là bản mà `doi-chieu` dùng. Với khẳng định `DAT` có bằng chứng `nguon` đã tải, báo cáo bị coi là không hợp lệ nếu: một mảnh `trichNguon` ngắn hơn 20 ký tự; một nguồn đã tải không có mảnh nào **riêng của trang** đó, tức mảnh ≥ 40 ký tự có trên **chính** file `<eN>.txt` của nó và không có trên mọi trang đã tải khác của câu (chữ thanh điều hướng, tiêu đề trang, chân trang chung không tính); một mảnh không có trên trang của nguồn nào trong khẳng định; quá 2 mảnh cho mỗi bằng chứng. Hãy trích câu nội dung nói đúng ý được khẳng định, không trích chữ khung trang.
- **Chỉ dùng `curl` hoặc WebFetch cho bằng chứng mà `_ket-qua.json` báo lỗi** (`ok: false`: HTTP lỗi, nội dung quá ngắn vì trang dựng bằng JS) hoặc khi file `.txt` rõ ràng không chứa phần nội dung chính của trang. Không `curl` lại những trang đã tải tốt. Những trang lỗi này không làm báo cáo trượt, nhưng sẽ được ghi "không kiểm được tự động" để người duyệt kiểm tay, nên phải tự đối chiếu kỹ:
  - WebFetch với yêu cầu "trích nguyên văn đoạn chứa …" (nêu ý cần tìm). WebFetch có thể tóm tắt thay vì trả nguyên văn, nên kết quả của nó chưa phải trích dẫn.
  - `curl` mỗi URL **một lần** vào thư mục scratchpad của bạn (thư mục tạm của phiên, không phải repo), rồi `grep` nhiều lần trên file đó:

    ```bash
    curl -sL "<url>" -o "<scratchpad>/<ten>.html"
    sed 's/<[^>]*>//g' "<scratchpad>/<ten>.html" | grep -F "<một đoạn liền của trichNguon>"
    ```

- Không tìm thấy nguyên văn (kể cả khi thử đoạn ngắn hơn, tránh dấu nháy cong và ký tự bị mã hóa HTML) thì khẳng định đó **không được** `DAT`; ghi lý do vào `lyDo`.

## Việc phải làm

1. **Kê bằng chứng.** Liệt kê **mọi** mục `id: eN` trong khối `:::bang-chung` vào `bangChungDaKiem`, không sót mục nào: `id`, `loai` (đúng như trong bài), `moDuoc` (đã mở được URL hoặc chạy được repro; với `chua-kiem` là `true` nếu `ghi-chu` có mặt), `trich` (trích nguyên văn từ nguồn, **≥ 20 ký tự** với `nguon`; dòng output repro với `chay`; với `chua-kiem` là `ghi-chu`). Kịch bản lô so tập id này với bài; thiếu hay thừa là báo cáo không hợp lệ.
2. **Khẳng định theo đoạn có bằng chứng.** "Đoạn" là một khối văn xuôi giữa hai dòng trống, một mục danh sách, một hàng bảng, hoặc một blockquote, trong từng mục `##` của cả hai khối `vi` và `en` (mọi mục, kể cả Câu đào sâu và Trả lời mẫu); code và mermaid không tính. Với **mỗi đoạn có `{eN}`**:
   - **Đọc hết đoạn** và đối chiếu **mọi ý** trong đoạn với nguồn, không chỉ câu bạn trích. Bất kỳ ý nào trong đoạn sai so với nguồn thì khẳng định của đoạn đó (gắn `eN` liên quan) là `SAI`, và `lyDo` chép nguyên văn ý sai; ý cần nguồn mà nguồn không đỡ thì là `THIEU_NGUON`.
   - Ghi **ít nhất một khẳng định cho mỗi `eN` khác nhau** trong đoạn: `trichBai` là câu then chốt của đoạn, chứa `{eN}` đó, chép **nguyên văn** và nằm trọn trong đoạn (≥ 20 ký tự, trừ khi bằng nguyên một câu); `bangChung` là `["eN"]`; `dong` là số dòng của câu đó trong file. Mọi `eN` ghi trong `bangChung` phải có `{eN}` trong chính `trichBai` (kể cả khi chỉ có một `eN`), nếu không khẳng định bị báo lỗi và không được tính.
   - Đoạn dài cần nhiều ý thì **thêm khẳng định cho cùng đoạn** (mỗi khẳng định tối đa 2 mảnh trích mỗi bằng chứng), đừng nhồi một trích nguồn dài cho cả đoạn.
   - Nhiều `eN` loại `nguon` (đều tải được) nằm trong một khúc liền thì **gộp** được thành một khẳng định: `bangChung: ["e1", "e2"]`, `trichBai` phải chứa đủ `{e1}` và `{e2}`, và `trichNguon` có **ít nhất một mảnh ≥ 20 ký tự lấy từ chính trang của từng nguồn**, mảnh đó dài ≥ 40 ký tự và là chữ riêng của trang (nối bằng ` … `, tối đa 2 mảnh mỗi bằng chứng); `nguon` ghi mọi URL đã kiểm, cách nhau bằng dấu cách. **Không gộp** nguồn đã tải với bằng chứng `chay` (repro) hay với nguồn mà `_ket-qua.json` báo lỗi: tách thành khẳng định riêng, nếu không `doi-chieu` báo "tách khẳng định". Gộp chỉ khi một kết quả đúng cho mọi `eN` được gộp; một `eN` sai còn `eN` khác đúng thì tách ra.
   - Ghi `doiUng`: `stt` của khẳng định ở **đoạn tương ứng của ngôn ngữ kia** (cùng mục, cùng `eN`; phải là một `stt` có thật trong báo cáo), `0` nếu không có (khi đó khẳng định là `LECH_VI_EN`).

   Kịch bản lô kiểm: mỗi cặp (đoạn, `eN`) có một khẳng định cùng ngôn ngữ, `trichBai` nằm trong đoạn đó và `bangChung` chứa `eN` đó; thiếu cặp nào thì báo cáo không hợp lệ và lỗi nêu rõ đoạn cùng các `eN` còn thiếu. Câu không có `{eN}` mà khẳng định một sự thật kiểm chứng được (hành vi API, thứ tự xử lý, ngưỡng, định nghĩa, con số, phiên bản) thì thêm một khẳng định `THIEU_NGUON` với `bangChung: []`. Báo cáo chi tiết hơn (một khẳng định cho mỗi câu) vẫn hợp lệ, nhưng không cần.
3. **So VI với EN theo từng mục.** So từng mục `##` của bản VI với mục tương ứng của bản EN: cùng tập `{eN}`, cùng mọi con số (kể cả đơn vị). Lệch thì ghi khẳng định `LECH_VI_EN`, nói rõ bản nào thiếu hoặc lệch.
4. **Đối chiếu từng khẳng định:**
   - Có `{eN}` loại `nguon`: đọc trang theo mục "Cách lấy trích dẫn nguồn" (file của `tai-nguon`). Tìm đoạn trên trang ủng hộ đúng các ý của đoạn văn gắn `{eN}` đó, chép **nguyên văn** vào `trichNguon`. Câu văn có hai ý thì mỗi ý cần trích riêng; trích chỉ đỡ một ý thì không được `DAT`. URL chết, chuyển hướng sang trang khác chủ đề, hoặc trang không nói điều đó thì là `THIEU_NGUON`. Trang nói khác điều câu văn khẳng định thì là `SAI`. Có anchor `#…` thì kiểm anchor trỏ đúng mục.
   - Có `{eN}` loại `chay`: đọc `README.md` và `run.mjs` của repro. Xác nhận điều kiện thoát 1 trong `run.mjs` kiểm đúng khẳng định, không phải repro luôn thoát 0. Có `run.mjs` thì chạy `cd "content/repro/{{ID}}" && node run.mjs` (giống `npm run repro`) và chép output vào `trichNguon`. Kiểm output có ủng hộ đúng khẳng định không (con số, chiều so sánh, điều kiện). Repro chạy tay (trình duyệt) thì đọc code và README, đánh giá xem nó có đo đúng điều được khẳng định không; không chắc thì ghi rõ trong `lyDo`.
   - Có `{eN}` loại `chua-kiem`: câu văn phải thật sự là nhận định kinh nghiệm hoặc số liệu giả định của đề bài. Hợp lệ thì `DAT`, `nguon` là `""`, `lyDo` ghi `"nhận định kinh nghiệm"` hoặc `"số giả định"`. Nếu nó khẳng định chắc chắn một hành vi API hay một con số thật mà không có nguồn thì là `THIEU_NGUON`; nếu bạn tìm được nguồn chính thức thì đề xuất trong `deXuat`.
   - Không có `{eN}` mà khẳng định sự thật kiểm chứng được: `THIEU_NGUON`, kèm nguồn đề xuất nếu tìm được.
   - Khẳng định ở bản `vi` và `en` không khớp nhau (khác ý, khác số, một bên có một bên không): `LECH_VI_EN`.
   - Đúng, nguồn ủng hộ và trích dẫn đã thấy nguyên văn trong file của `tai-nguon` (hoặc bằng `curl` với trang không tải được, hoặc output repro đã tự chạy): `DAT`.
5. **Kiểm phiên bản.** Nguồn và lời khuyên phải đúng với bản hiện hành tại {{NGAY}}:
   - React: bản ổn định mới nhất tại {{NGAY}} (react.dev, không phải legacy.reactjs.org);
   - Node: dòng Active LTS tại {{NGAY}}, ghi số phiên bản (https://nodejs.org/en/about/previous-releases);
   - ECMAScript: ấn bản ECMA-262 đã phát hành — tính năng chỉ có trong draft phải ghi rõ là draft (bài không ghi thì là lỗi phiên bản);
   - TypeScript: bản ổn định mới nhất tại {{NGAY}}, ghi số phiên bản.

   API đã deprecated, hành vi đã đổi ở bản mới, tính năng draft bị trình bày như đã chuẩn, hay tài liệu cũ bị dẫn như tài liệu hiện hành: ghi vào `phienBan` kèm nguồn hiện hành. Trong `tomTat` ghi số phiên bản React, Node, TypeScript bạn đã đối chiếu.
6. **Kiểm thêm:** thuật ngữ nháp trong `content/.nhap/tu-vung-{{ID}}.yaml` định nghĩa đúng không (sai thì thêm một khẳng định `SAI` trỏ vào thuật ngữ đó); có giai thoại cá nhân bịa ("ở công ty tôi", "tôi từng") không (có thì thêm một khẳng định `SAI` với `lyDo` "giai thoại không kiểm chứng").
7. **Ghi kết quả** vào `{{FILE_KET_QUA}}` (JSON UTF-8, đúng schema `docs/superpowers/d2/schema-kiem.json`). Chạy `npm run d2 -- doi-chieu {{ID}} --vai kiem --vong {{VONG}}` (chỉ đọc và chỉ in phần của bạn) và sửa mọi lỗi trong `loi` của JSON nó in ra, cho tới khi `loi` là `[]`. `dat: false` mà `loi` rỗng nghĩa là bài trượt, không phải báo cáo của bạn sai: đừng đổi kết quả cho đạt. Rồi trả về **đúng object** trong file.

## Tiêu chí đạt

`ketLuan` là `"DAT"` khi và chỉ khi **mọi** khẳng định có `ketQua` là `"DAT"` **và** `phienBan` rỗng. Còn lại là `"TRUOT"`. Kịch bản lô **không** dùng `ketLuan` bạn ghi: phán quyết được tính lại từ chính file `{{FILE_KET_QUA}}` trên đĩa bằng `npm run d2 -- doi-chieu`, lệnh này còn kiểm schema, `id` và `vong` đúng câu và vòng hiện tại, và kiểm: `bangChungDaKiem` phủ đủ mọi `eN` của bài (`trich` của `nguon` ≥ 20 ký tự), `trichBai` có trong bài, mọi cặp (đoạn, `eN`) có khẳng định cùng ngôn ngữ trích trong đoạn và ghi `eN` đó, khẳng định gộp nhiều `eN` có trích chứa đủ các `{eN}`, `doiUng` trỏ tới khẳng định có thật ở ngôn ngữ kia, khẳng định `DAT` dựa trên bằng chứng `nguon` hoặc `chay` có `trichNguon` không rỗng. Báo cáo không qua các kiểm này sẽ bị trả lại để kiểm lại một lần, nên hãy ghi đúng sự thật, đừng làm tròn.

## Ràng buộc

- Không đánh `DAT` nếu chưa tự đọc nguồn và thấy trích nguyên văn trong file của `tai-nguon` (hoặc bằng `curl` với trang `_ket-qua.json` báo lỗi), hoặc chưa tự chạy repro. Không suy đoán nội dung trang.
- Trích dẫn nguyên văn, không diễn giải. Câu văn có hai ý thì mỗi ý cần trích riêng; trích chỉ đỡ một ý thì không được `DAT`. Trích ngắn (tối đa khoảng 300 ký tự), đủ để người khác tìm thấy trên trang; được nối **tối đa hai** đoạn rời bằng ` … ` (đúng ký tự `…` U+2026; ba dấu chấm `...` **không** phải dấu nối, nên `...args` vẫn là một mảnh), mỗi đoạn ≥ 20 ký tự; với nguồn đã tải, mỗi nguồn cần một mảnh ≥ 40 ký tự riêng của trang (khẳng định gộp nhiều nguồn đã tải: mỗi nguồn có ít nhất một mảnh như vậy trên chính trang của nó, tối đa 2 mảnh cho mỗi bằng chứng, không gộp với repro hay nguồn tải lỗi). Đoạn dài cần nhiều ý thì thêm khẳng định cho cùng đoạn (mỗi khẳng định tối đa 2 mảnh trích mỗi bằng chứng). Mọi trích trong bài (`trichBai`) phải ≥ 20 ký tự, trừ khi bằng nguyên một câu, và là một khúc liền (hoặc hai khúc nối ` … `) nằm trọn trong một đoạn.
- Không HTML thô trong chuỗi bạn viết. Văn bản NFC, không ký tự vô hình (U+200B–U+200F, U+202A–U+202E, U+2060–U+2064, U+FEFF, U+00AD).
- Ghi `{{FILE_KET_QUA}}` bằng công cụ Write (không dùng heredoc hay `echo` trong shell). Trích dẫn giữ đúng ký tự gốc, không viết escape `\uXXXX`.
- **Không** sửa file nào ngoài `{{FILE_KET_QUA}}`. **Không** `git add`, `git commit`, `git push`. Không cài gói.

## Định dạng đầu ra (`{{FILE_KET_QUA}}`)

Schema: `docs/superpowers/d2/schema-kiem.json`. Ví dụ (rút gọn: không liệt kê hết khẳng định, nên `doiUng: 3` trỏ tới khẳng định không hiện ở đây):

```json
{
  "id": "react-07",
  "vong": 0,
  "bangChungDaKiem": [
    { "id": "e3", "loai": "nguon", "moDuoc": true, "trich": "You should only rely on useMemo as a performance optimization." },
    { "id": "e4", "loai": "chay", "moDuoc": true, "trich": "✓ 1 render sau khi gõ (kỳ vọng 1)" }
  ],
  "khangDinh": [
    {
      "stt": 1,
      "ngonNgu": "vi",
      "dong": 14,
      "trichBai": "useMemo chỉ là tối ưu hiệu năng, và React có thể bỏ giá trị đã nhớ khi có lý do cụ thể {e3}.",
      "bangChung": ["e3"],
      "doiUng": 3,
      "ketQua": "DAT",
      "nguon": "https://react.dev/reference/react/useMemo",
      "trichNguon": "You should only rely on useMemo as a performance optimization. … React may throw away the cached value if there is a specific reason to do that.",
      "lyDo": "",
      "deXuat": ""
    },
    {
      "stt": 2,
      "ngonNgu": "en",
      "dong": 88,
      "trichBai": "React re-renders every child on each keystroke.",
      "bangChung": [],
      "doiUng": 0,
      "ketQua": "THIEU_NGUON",
      "nguon": "",
      "trichNguon": "",
      "lyDo": "Khẳng định hành vi render nhưng không có {eN}; bản vi không có câu tương ứng.",
      "deXuat": "Thêm {e4} vào câu này và thêm câu tương ứng ở bản vi."
    }
  ],
  "phienBan": [
    {
      "trichBai": "Dùng ReactDOM.render để gắn app.",
      "vanDe": "ReactDOM.render đã bị gỡ ở React 19.",
      "nguonHienHanh": "https://react.dev/blog/2024/04/25/react-19-upgrade-guide"
    }
  ],
  "ketLuan": "TRUOT",
  "tomTat": "2 khẳng định: 1 đạt, 1 thiếu nguồn; 1 lỗi phiên bản. Đối chiếu React <x.y>, Node <x> (Active LTS), TypeScript <x.y> (ghi số thật)."
}
```

Ý nghĩa các trường:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `id` | string | `{{ID}}` |
| `vong` | integer 0–2 | `{{VONG}}` |
| `bangChungDaKiem[]` | object | Mọi mục `eN` của khối `:::bang-chung`: `id`, `loai` (`nguon` \| `chay` \| `chua-kiem`), `moDuoc` (boolean), `trich` |
| `khangDinh[].stt` | integer ≥ 1 | Số thứ tự |
| `khangDinh[].ngonNgu` | `"vi"` \| `"en"` | Khối chứa khẳng định |
| `khangDinh[].dong` | integer ≥ 1 | Dòng trong `{{FILE}}` |
| `khangDinh[].trichBai` | string | Câu then chốt của đoạn, nguyên văn trong bài, chứa mọi `{eN}` của `bangChung` khi gộp |
| `khangDinh[].bangChung` | string[] | Các `eN` khẳng định này phủ trong đoạn, ví dụ `["e3"]` hoặc `["e3", "e4"]`, mỗi `eN` có `{eN}` trong `trichBai`; `[]` nếu không có (chuỗi `"eN"` của báo cáo cũ được chuẩn hóa thành mảng) |
| `khangDinh[].doiUng` | integer ≥ 0 | `stt` của khẳng định ở đoạn tương ứng của ngôn ngữ kia; `0` nếu không có |
| `khangDinh[].ketQua` | `"DAT"` \| `"SAI"` \| `"THIEU_NGUON"` \| `"LECH_VI_EN"` | Kết quả |
| `khangDinh[].nguon` | string | URL hoặc `content/repro/<id>/run.mjs` đã kiểm; `""` nếu không có |
| `khangDinh[].trichNguon` | string | Nguyên văn trên nguồn hoặc output repro; `""` nếu không có |
| `khangDinh[].lyDo` | string | Vì sao không đạt; với `chua-kiem` hợp lệ ghi `"nhận định kinh nghiệm"` hoặc `"số giả định"`; `""` khi `DAT` với nguồn |
| `khangDinh[].deXuat` | string | Cách sửa cụ thể; `""` khi `DAT` |
| `phienBan[]` | object | Lỗi thời: `trichBai`, `vanDe`, `nguonHienHanh` (URL https) |
| `ketLuan` | `"DAT"` \| `"TRUOT"` | Theo tiêu chí đạt ở trên |
| `tomTat` | string | Số khẳng định theo từng kết quả, và các phiên bản đã đối chiếu |
