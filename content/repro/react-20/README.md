# Repro react-20: Server Function là endpoint công khai

## Mục đích

Cho thấy, bằng một mô hình chạy được, ba điều mà bài react-20 dựa vào:

1. Ẩn nút Xóa ở giao diện không chặn được ai: một request POST gửi thẳng tới endpoint không đi qua giao diện, nên hàm không tự kiểm tra thì người chưa đăng nhập vẫn xóa được bài.
2. Chỉ kiểm "đã đăng nhập" (xác thực) chưa đủ: một user thường xóa được bài của user khác (IDOR) nếu hàm không kiểm quyền trên đúng bài viết.
3. Hàm kiểm đủ (validate đối số bằng `zod`, xác thực, rồi phân quyền admin hoặc chủ bài) chặn đúng: người lạ nhận 401, user khác nhận 403, đối số là object `{"$ne":null}` hoặc chuỗi 10000 ký tự nhận 400, và không bài nào bị xóa sai.

Phần B đối chiếu phiên bản `react-server-dom-*` với bốn advisory: hai bài trên react.dev (2025-12-03 và 2025-12-11, cập nhật 2026-01-26) và hai advisory trên GitHub Advisory Database (GHSA-wx67-qw84-cm4g ngày 2026-07-24, GHSA-xqc2-xf4c-x3h3 ngày 2026-11-10). Mỗi phiên bản được đánh giá theo các advisory đã công bố tới một mốc ngày (2026-01-26 và 2026-12-07), để thấy bản "an toàn" của tháng 1/2026 (19.2.4) đã thành bị ảnh hưởng tại 2026-12-07. Repro cũng quét một lockfile mẫu dạng `package-lock.json` v3 có bản sao lồng nhau.

Giới hạn, cần đọc trước khi dẫn repro này:

- Phần A là **mô hình** theo tài liệu, dựng bằng `node:http` (chỉ nghe trên `127.0.0.1`), không phải code của React hay của framework nào. Repo không có gói `react-server-dom-*`, nên repro không chạy Server Function thật và không tái hiện lỗ hổng CVE nào. Việc Server Function nhận request mạng với đối số do client gửi là khẳng định của react.dev, không phải của repro.
- Mô hình giả định kẻ gọi đã biết id của action. Repro không khẳng định gì về cách framework sinh hay giấu id.
- Phần B chỉ mã hóa lại danh sách phiên bản của bốn advisory (bản an toàn đầu tiên của từng dòng). Dòng chưa có trong advisory nào tính tới mốc ngày (ví dụ `19.4.0`, hoặc `19.3.0` tính tới 2026-01-26) được đánh dấu `can-kiem-tay`: repro không tự suy ra là an toàn. Advisory công bố sau 2026-12-07 không có trong repro.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-20 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần gói `zod` đã có trong `package.json` của repo (`npm install`). Không cần mạng ngoài.

## Kết quả kỳ vọng

- Trang quản trị của user thường không có nút Xóa, của admin thì có.
- Biến thể không kiểm: người chưa đăng nhập gửi POST thẳng, nhận status 200 và bài bị xóa.
- Biến thể chỉ xác thực: người chưa đăng nhập nhận 401; Bình xóa bài của An nhận 200 và bài bị xóa (IDOR).
- Biến thể kiểm đủ: người lạ 401, Bình xóa bài của An 403, đối số object 400, đối số chuỗi 10000 ký tự 400, bài vẫn còn trong cả bốn trường hợp; An xóa bài của chính mình 200, admin xóa bài của Bình 200.
- Phần B, tính tới 2026-01-26: `19.2.1` là `bi-anh-huong`, `19.2.4` là `da-va`, `19.3.0` là `can-kiem-tay`.
- Phần B, tính tới 2026-12-07: `19.2.1`, `19.2.3`, `19.2.4`, `19.1.5`, `19.2.8`, `19.3.0` là `bi-anh-huong`; `19.0.9`, `19.1.10`, `19.2.9`, `19.3.1` là `da-va`; `19.4.0` là `can-kiem-tay`.
- Trong lockfile mẫu, bản ở gốc `19.2.9` đã vá nhưng bản lồng trong `plugin-rsc-cu` là `19.2.1` và bị ảnh hưởng.
- Dòng cuối là `✓ Repro react-20 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Chạy trên Node v22.15.1, Windows 11:

```
Phần A (mô hình endpoint):
  giao diện: user thường thấy nút Xóa = false, admin thấy = true
  không kiểm, người lạ xóa p2: status 200, p2 còn = false
  chỉ xác thực, người lạ xóa p1: status 401, p1 còn = true
  chỉ xác thực, Bình xóa bài của An: status 200, p1 còn = false
  kiểm đủ, người lạ xóa p1: status 401, p1 còn = true
  kiểm đủ, Bình xóa bài của An: status 403, p1 còn = true
  kiểm đủ, đối số là object {"$ne":null}: status 400, p1 còn = true
  kiểm đủ, đối số là chuỗi 10000 ký tự: status 400, p1 còn = true
  kiểm đủ, An xóa bài của chính mình: status 200, p1 còn = false
  kiểm đủ, admin xóa bài của Bình: status 200, p2 còn = false
Phần B (phiên bản):
  19.2.1 (tới 2026-01-26) -> bi-anh-huong
  19.2.4 (tới 2026-01-26) -> da-va
  19.3.0 (tới 2026-01-26) -> can-kiem-tay
  19.2.1 (tới 2026-12-07) -> bi-anh-huong
  19.2.3 (tới 2026-12-07) -> bi-anh-huong
  19.2.4 (tới 2026-12-07) -> bi-anh-huong
  19.1.5 (tới 2026-12-07) -> bi-anh-huong
  19.2.8 (tới 2026-12-07) -> bi-anh-huong
  19.3.0 (tới 2026-12-07) -> bi-anh-huong
  19.0.9 (tới 2026-12-07) -> da-va
  19.1.10 (tới 2026-12-07) -> da-va
  19.2.9 (tới 2026-12-07) -> da-va
  19.3.1 (tới 2026-12-07) -> da-va
  19.4.0 (tới 2026-12-07) -> can-kiem-tay
  lockfile node_modules/react-server-dom-webpack@19.2.9 -> da-va
  lockfile node_modules/plugin-rsc-cu/node_modules/react-server-dom-webpack@19.2.1 -> bi-anh-huong
✓ Repro react-20 đạt kỳ vọng: nút ẩn không chặn được POST gửi thẳng, chỉ xác thực vẫn để lọt IDOR, kiểm đủ chặn đúng; 19.2.4 an toàn theo advisory tới 2026-01-26 nhưng bị ảnh hưởng tại 2026-12-07, bản vá hiện hành 19.2.9; bản lồng 19.2.1 trong lockfile bị bắt.
```

Khi sửa tạm biến thể kiểm đủ cho bỏ bước phân quyền, repro in các dòng `✗ Biến thể kiểm đủ, …` và thoát 1. Khi tạm bỏ advisory 2026-11-10 khỏi danh sách, repro in `✗ Phiên bản 19.2.8 tính tới 2026-12-07: cần bi-anh-huong, nhận da-va` (cùng hai dòng về 19.3.0, 19.3.1) và thoát 1.
