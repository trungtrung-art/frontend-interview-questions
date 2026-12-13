# Repro js-24: ReferenceError chỉ khi vào từ một route, do hai module import lẫn nhau qua barrel

## Mục đích

Cho thấy bằng số liệu chạy thật (không cần mạng, không cần bundler) cách ES module được đánh giá khi có vòng phụ thuộc, và vì sao lỗi phụ thuộc vào route mà người dùng vào đầu tiên.

Ứng dụng mẫu `app-loi/`:

- `models/index.mjs` là barrel file: `export * from './user.mjs'` rồi `export * from './admin.mjs'`.
- `models/user.mjs` lấy `Admin` qua barrel (`import { Admin } from './index.mjs'`) để viết hàm `laAdmin`.
- `models/admin.mjs` lấy `User` qua barrel và khai `class Admin extends User {}`; `extends` chạy ngay khi thân module được đánh giá.
- Route `/danh-sach` (`routes/danh-sach.mjs`) import qua barrel. Route `/ho-so` (`routes/ho-so.mjs`) import thẳng `models/user.mjs`.

Mỗi kịch bản chạy `chay.mjs` trong một tiến trình Node mới (một module map mới, giống mở tab mới hoặc tải lại trang). `chay.mjs` import lần lượt các route được truyền vào (giống chuyển route trong cùng một SPA), ghi lại thứ tự thân module bắt đầu chạy và file `.mjs` ở dòng stack đầu tiên của lỗi.

Các kịch bản:

1. **Vào thẳng `/danh-sach`:** chạy được. Thứ tự thân module chạy là `user.mjs → admin.mjs → index.mjs`.
2. **Vào thẳng `/ho-so`:** `ReferenceError: Cannot access 'User' before initialization`, ném trong `admin.mjs`. Chỉ thân `admin.mjs` kịp chạy; thân `user.mjs` chưa chạy nên binding `User` chưa khởi tạo.
3. **Cùng tab, `/danh-sach` rồi `/ho-so`:** cả hai chạy, vì các module đã đánh giá xong ở lần đầu.
4. **Cùng tab, `/ho-so` (lỗi) rồi `/danh-sach`:** `/danh-sach` cũng ném lại đúng ReferenceError đó, vì lỗi đánh giá được giữ lại cho các module trong vòng.
5. **Bẫy "đổi thứ tự import":** `routes/ho-so-doi-thu-tu.mjs` thêm một import qua barrel lên trước import thẳng `user.mjs` thì chạy được; nhưng một entry khác import thẳng `user.mjs` (`routes/kiem-thu-user.mjs`, mô phỏng file test đơn vị) vẫn ném ReferenceError.
6. **Bẫy "đổi sang `var`":** `app-var/` đổi `export class User` thành `export var User = class …`. Lỗi đổi thành `TypeError: Class extends value undefined is not a constructor or null`, vì `var` được khởi tạo bằng `undefined` lúc liên kết.
7. **Sửa bằng đảo hướng phụ thuộc (`app-sua/`):** `user.mjs` không import gì; `Admin` tự khai `vaiTro`, `laAdmin` chuyển sang `admin.mjs`, và `admin.mjs` import thẳng `./user.mjs` thay vì qua barrel. Ba entry `/ho-so`, `/danh-sach` và file test đều chạy khi mở riêng từng cái trong một tiến trình mới, và chạy được với cả 6 thứ tự của ba entry đó trong cùng một tiến trình.
8. **Sửa bằng import động (`app-dong/`):** `laAdmin` dùng `await import('./admin.mjs')`. Vào thẳng `/ho-so` chạy được, đổi lại `laAdmin` thành hàm bất đồng bộ.
9. **Phát hiện vòng tĩnh:** một bộ dò nhỏ đọc các câu `import … from` và `export … from` (bỏ qua `import()`), tìm thấy hai vòng `admin ↔ index` và `index ↔ user` trong `app-loi/`, không còn vòng nào trong `app-sua/` và `app-dong/`. Đây là cùng ý tưởng với `madge --circular` hay luật ESLint `import/no-cycle`, nhưng không cần cài gói.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Không có ngưỡng thời gian.

## Lệnh chạy

```bash
cd content/repro/js-24
node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node hỗ trợ ES module, top-level await và `??=` (đã chạy với Node 22.15.1). Không cần mạng. Chạy dưới vài giây (mười bảy tiến trình con).

## Kết quả kỳ vọng

- `/danh-sach` vào thẳng: chạy, thứ tự `user.mjs → admin.mjs → index.mjs`.
- `/ho-so` vào thẳng: `ReferenceError: Cannot access 'User' before initialization`, ném ở `admin.mjs`, chỉ `admin.mjs` kịp chạy.
- Cùng tab `/danh-sach` rồi `/ho-so`: cả hai chạy. Cùng tab `/ho-so` rồi `/danh-sach`: cả hai ném cùng ReferenceError.
- Bẫy đổi thứ tự import: route đã vá chạy, file test import thẳng `user.mjs` vẫn ReferenceError.
- Bẫy `export var`: `TypeError: Class extends value undefined is not a constructor or null`.
- `app-sua/`: mỗi entry mở riêng trong tab mới đều chạy, và `6/6` thứ tự của ba entry trong cùng tab đều chạy. `app-dong/`: vào thẳng `/ho-so` chạy.
- Bộ dò không thấy vòng tĩnh nào trong `app-sua/` và `app-dong/`. `app-loi/` có hai vòng.
- Dòng cuối là `✓ Repro js-24 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11:

```text
[tab mới, vào /danh-sach] OK "danh-sach: An (admin), Binh (user)"; thứ tự thân module chạy: user.mjs → admin.mjs → index.mjs
[tab mới, vào /ho-so] ReferenceError: Cannot access 'User' before initialization (ném ở admin.mjs); thứ tự thân module chạy: admin.mjs
[cùng tab, /danh-sach rồi /ho-so] OK "danh-sach: An (admin), Binh (user)" | OK "ho-so: Binh (user)"
[cùng tab, /ho-so rồi /danh-sach] ReferenceError: Cannot access 'User' before initialization (ném ở admin.mjs) | ReferenceError: Cannot access 'User' before initialization (ném ở admin.mjs)
[bẫy: thêm import barrel lên trước trong /ho-so] OK "ho-so: Binh (user), laAdmin=false"
[bẫy: file test import thẳng user.mjs] ReferenceError: Cannot access 'User' before initialization (ném ở admin.mjs)
[bẫy: export var User] TypeError: Class extends value undefined is not a constructor or null (ném ở admin.mjs)
[sửa: tab mới, chỉ ho-so] OK "ho-so: Binh (user)"
[sửa: tab mới, chỉ danh-sach] OK "danh-sach: An (admin), Binh (user)"
[sửa: tab mới, chỉ kiem-thu-user] OK "test: Chi (user)"
[sửa: cùng tab, cả 6 thứ tự của ho-so, danh-sach, kiem-thu-user] 6/6 thứ tự chạy được
[sửa: import() trong laAdmin] OK "ho-so: Binh, laAdmin=false"
[tìm vòng app-loi] models/admin.mjs → models/index.mjs → models/admin.mjs ; models/index.mjs → models/user.mjs → models/index.mjs
[tìm vòng app-sua] không có
[tìm vòng app-dong] không có
✓ Repro js-24 đạt kỳ vọng: vào thẳng /ho-so ném ReferenceError trong admin.mjs vì user.mjs chưa chạy; vào /danh-sach trước thì chạy; lỗi được giữ cho route khác trong cùng tab; đổi thứ tự import chỉ vá một entry; export var đổi thành TypeError; đảo hướng phụ thuộc và import() phá được vòng
```
