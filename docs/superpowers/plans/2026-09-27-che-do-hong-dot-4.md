# Chế độ hỏng đợt 4 — Tải trang và bundle

> **Cho người thực thi:** BẮT BUỘC dùng superpowers:subagent-driven-development để chạy plan này theo từng task.

**Mục tiêu:** Viết `che-do-hong/04-tai-trang-bundle.md` — 9 câu chế độ hỏng về tải trang và bundle, đạt cả 7 tiêu chí "Thế nào là xong" của spec.

**Cách làm:** Ba task. Task 1 viết 5 câu đầu, Task 2 viết 4 câu sau, Task 3 cập nhật mục lục và dựng lại trang.

**Spec:** `docs/superpowers/specs/2026-09-23-che-do-hong-design.md` — thẩm quyền ràng buộc.

---

## Ràng buộc toàn cục

1. **Chín mục, đúng tên, đúng thứ tự:** Tình huống · Câu hỏi · Thực sự đang xảy ra gì · Cách chứng minh · Cách sửa · Vì sao cách sửa hiển nhiên lại sai · Đánh đổi · Câu đào sâu · Nối với
2. **Định danh `CDH-04-NN`**, hai chữ số, khớp số file.
3. **Độ sâu 6.000–9.500 ký tự mỗi câu.** Ngưỡng chặn độn chữ, **không phải giới hạn cứng**, và **không được đặt trần chặt hơn**. Vượt thì checker chỉ cảnh báo. Câu hỏi đúng là "có chỗ nào độn chữ không", không phải "cắt sao cho vừa".
4. **Mỗi câu ít nhất 2 gạch "Câu đào sâu"**, kèm chỗ ứng viên hay gãy.
5. **"Vì sao cách sửa hiển nhiên lại sai" phải có cái bẫy thật** — bản vá một người giỏi nghĩ ra đầu tiên, hỏng theo cách cụ thể kiểm chứng được.
6. **Dòng tối đa 100 ký tự**, đếm bằng Python/ICU. Chèn chữ giữa đoạn thì gấp lại **cả đoạn**.
7. **Giọng văn:** cấm ví von, ẩn dụ, thuật ngữ tự chế viết hoa, câu in đậm thay tiêu đề, kể lể quá trình đo, chữ độn. Số lượt đo thuộc báo cáo, không thuộc bài.

### 8. Truy ngược con số — bắt buộc

Với **mỗi** con số, chỉ ra thứ nhân ra nó. Ba dấu hiệu không đạt:

- mượn một đại lượng **không có trong bài**
- quy cho thành phần mà **mã trong bài mâu thuẫn**
- dùng **chênh lệch của một phép đo** như thể là lượng bị giữ lại

Chạy được **không cần trình duyệt** — chỉ đọc bài và làm phép nhân. Ở đợt 3 mục này bắt lỗi nặng nhất, và một vòng sửa còn đẻ thêm hai phép chia sai. **Soi cả phép chia và tỉ số**, đừng chỉ soi phép nhân.

### 9. Đo thay vì đoán

`tools/do-chrome.mjs` điều khiển Chrome thật qua CDP. Mảng này **bắt buộc đo**: thứ tự và thời điểm request trong panel Network, `PerformanceObserver` cho LCP, kích thước chunk thật sau khi build, hành vi `<link rel="preload">` và `loading="lazy"`.

Hai cái bẫy ghi ở đầu công cụ: ép GC trước khi đọc số bộ nhớ, và **một lượt chạy sạch không phải bằng chứng** — chạy ba lượt; ba lượt khác nhau thì dụng cụ sai. Ở đợt 3, hai bên đo cùng một đại lượng ra hai kết quả khác nhau **chỉ vì cách dựng kịch bản khác nhau**.

Đừng đặt tên cơ chế cho nhiễu: nếu chênh lệch nhỏ hơn ngưỡng phân giải của dụng cụ, nói thẳng đó là nhiễu.

### 10. Phép kiểm mã

`node tools/check-ma-nguon.mjs` chạy bốn tầng. Đọc chú thích đầu file để biết **hai chỗ nó không phủ**: trích đoạn hỏng khi dán vào file script, và khối nhắc tên ngoài trích đoạn thì tsc dừng kiểm nhánh phụ thuộc. Biết mình không được bảo vệ ở đâu thì đọc tay kỹ chỗ đó.

### 11. Không trùng

Đã có trong repo, **không viết lại**:

| Đã có ở | Nội dung |
|---|---|
| Giáo án Câu 85, 86 | LCP/INP/CLS là gì, debug LCP cao theo thứ tự nào |
| Giáo án Câu 87, 88 | Bundle tăng 300KB sau một PR; trade-off của code splitting |
| Giáo án Câu 89 | Tối ưu ảnh trong production |
| Giáo án Câu 93 | Bundle 4MB xuống 1MB mà LCP không cải thiện |
| Giáo án Câu 117 | Chunk 404 sau deploy vì HTML cũ trỏ bundle cũ |
| Giáo án Câu 47, 65, 66 | SSR/SSG/ISR/CSR, hydration mismatch, streaming |
| Giáo án Câu 57, 58 | CDN, caching, prefetching, ETag, 304 |
| `CDH-03-01` | Trần 6 kết nối HTTP/1.1, Queueing khác Stalled |
| `CDH-03-06` | Service worker phục vụ response API bản cũ |
| `CDH-03-10` | Thiếu giới hạn đồng thời, 429 |

Mục "Nối với" **trích dẫn** sang chúng thì tốt; viết lại là trùng.

### 12. Ranh giới với mảng 5

Mảng 4 sở hữu **byte nào tới, tới lúc nào**. Mảng 5 (Pipeline dựng hình) sở hữu **trình duyệt làm gì với chúng để vẽ ra màn hình** — layout, paint, compositing, dịch chuyển bố cục.

Câu nào của đợt này chạm tới dịch chuyển bố cục hay thời điểm vẽ thì chỉ được dùng nó làm **triệu chứng**; nguyên nhân gốc và bản vá phải nằm ở tầng tải.

---

## Task 1: CDH-04-01 đến CDH-04-05

**Files:** Create `che-do-hong/04-tai-trang-bundle.md`

- [ ] **Step 1: Tạo file với tiêu đề mảng**

```markdown
# Chế độ hỏng — Tải trang và bundle

Mảng 4 của 7. Xem [README](./README.md) để biết khuôn câu và cách dùng.
```

- [ ] **Step 2: Viết năm câu**

Triệu chứng, nguyên nhân gốc và cái bẫy định sẵn; con số tự chọn nhưng **phải truy ngược được**.

| Mã | Triệu chứng | Nguyên nhân gốc | Cái bẫy |
|---|---|---|---|
| CDH-04-01 | Import đúng một icon, bundle phình thêm vài trăm KB, và bundle analyzer cho thấy cả thư viện nằm trong chunk chính | File barrel `index.ts` tái xuất mọi thứ; một `import { X } from 'thu-vien'` kéo theo cả đồ thị vì bundler không chứng minh được phần còn lại không có tác dụng phụ | Bật `sideEffects: false` cho xong — nó **nói dối** nếu thư viện có tác dụng phụ thật (đăng ký polyfill, chèn CSS), và triệu chứng mới là thiếu style ở production chứ không phải bundle to |
| CDH-04-02 | Production chậm hơn hẳn máy dev ở cùng thao tác, và React DevTools báo đang chạy bản development | `process.env.NODE_ENV` không được thay ở bước build nên nhánh dev của React và của vài thư viện khác đi thẳng vào bundle | Thêm `NODE_ENV=production` vào lệnh chạy — biến môi trường lúc **chạy** không thay được chuỗi đã nằm trong bundle lúc **build** |
| CDH-04-03 | Tách route bằng dynamic import xong, tổng số byte tải về **tăng**, dù mỗi chunk nhỏ đi | Một phụ thuộc dùng chung bị nhân bản vào nhiều chunk vì nó không đạt ngưỡng tách của bundler; người dùng đi qua ba route thì tải nó ba lần | Hạ ngưỡng tách để mọi thứ dùng chung thành chunk riêng — sinh ra hàng chục chunk nhỏ, và trên HTTP/1.1 thì đụng đúng trần kết nối của `CDH-03-01` |
| CDH-04-04 | LCP 4,1 giây trên di động dù ảnh chỉ 45KB và server trả trong 80ms | Ảnh LCP mang `loading="lazy"`: trình duyệt hoãn phát request tới khi tính xong bố cục, nên nó không nằm trong nhóm tải sớm | Bỏ `lazy` khỏi **mọi** ảnh — nay 40 ảnh ngoài màn hình cùng tranh băng thông với chính ảnh LCP, và LCP tệ hơn lúc đầu |
| CDH-04-05 | `<link rel="preload">` thêm vào cho font, DevTools báo tải **hai lần** cùng một file và có cảnh báo ở Console | `as` khai sai (hoặc thiếu `crossorigin` cho font) nên request preload và request thật khác nhau ở khoá cache, thành hai lượt tải riêng | Bỏ `preload` đi cho hết cảnh báo — mất luôn phần lợi thật của preload, và font vẫn tới muộn |

- [ ] **Step 3: Phép kiểm**

```bash
node tools/check-che-do-hong.mjs --stats
node tools/check-che-do-hong.mjs --links
node tools/check-ma-nguon.mjs
```

Kỳ vọng: `4 file · 37 câu`, đạt.

- [ ] **Step 4: Commit**

```bash
git add che-do-hong/04-tai-trang-bundle.md
git commit -m "chế độ hỏng tải trang: năm câu đầu về tree-shaking, bản dev, tách chunk và preload"
```

---

## Task 2: CDH-04-06 đến CDH-04-09

**Files:** Modify `che-do-hong/04-tai-trang-bundle.md`

- [ ] **Step 1: Viết bốn câu**

| Mã | Triệu chứng | Nguyên nhân gốc | Cái bẫy |
|---|---|---|---|
| CDH-04-06 | Mở một tab con trong trang, Network tải lại đúng chunk ấy **mỗi lần** mở, dù trình duyệt đã có nó trong bộ nhớ | `React.lazy(() => import(...))` gọi **trong thân render** nên mỗi lần render sinh một component lazy mới, và React coi đó là loại component khác | Bọc `useMemo` — chữa được số lần tải nhưng vẫn mất state của cây con mỗi khi dependency đổi, mà đó mới là thứ người dùng thấy |
| CDH-04-07 | Trang danh sách 60 mục, di chuột qua vài dòng là Network đầy request chưa ai bấm, và thao tác thật bị chậm hẳn | Bộ định tuyến tự động tải trước mọi liên kết vào tầm nhìn; 60 liên kết nghĩa là 60 lượt tải trước tranh cùng ngân sách kết nối với dữ liệu người dùng đang chờ | Tắt tải trước toàn cục — mất lợi ích ở đúng những chỗ nó đáng giá; chỗ đúng là tải trước **có điều kiện** và nói rõ điều kiện nào |
| CDH-04-08 | Bundle analyzer cho thấy cùng một thư viện xuất hiện hai lần với hai số phiên bản, tổng thêm vài trăm KB | Hai phụ thuộc khoá hai phiên bản không tương thích semver nên trình quản lý gói cài lồng nhau, và bundler coi chúng là hai module khác nhau | Thêm `resolutions`/`overrides` ép về một phiên bản — chạy được cho tới khi một trong hai bên dùng API chỉ có ở phiên bản kia, và lỗi nổ lúc chạy chứ không lúc build |
| CDH-04-09 | Entry chunk 2,3MB, trong đó 1,9MB là một file JSON được `import` ở đầu một module dùng chung | Dữ liệu tĩnh lớn được nhập lúc build nên nằm trong bundle; nó chỉ cần ở một màn hình nhưng được nhập ở module mọi màn hình đều chạm | Chuyển sang `fetch` lúc chạy — nay màn hình ấy có một khoảng trống chờ mạng, và nếu không xử lý trạng thái chờ thì đổi một vấn đề tải thành một vấn đề giao diện |

- [ ] **Step 2: Kiểm và commit** — như Task 1. Kỳ vọng `4 file · 41 câu`.

---

## Task 3: Mục lục và dựng lại trang

**Files:** Modify `che-do-hong/README.md`, `docs/index.html`

- [ ] **Step 1: Thêm dòng vào bảng mảng**

```markdown
| [04-tai-trang-bundle.md](./04-tai-trang-bundle.md) | Tải trang và bundle | 9 |
```

Rồi sửa đoạn dưới bảng: còn **ba** mảng — pipeline dựng hình, realtime và nhiều tab, build và deploy.

- [ ] **Step 2: Dựng lại**

```bash
node build.mjs
```

Kỳ vọng: `chế độ hỏng    41 câu`

- [ ] **Step 3: Chạy đủ phép kiểm**

```bash
node tools/check-che-do-hong.mjs
node tools/check-ma-nguon.mjs
node tools/check-script-safety.mjs
node tools/e2e.mjs
```

Phép kiểm đếm câu trong e2e lấy số từ chính thư mục nguồn nên tự khớp 41. Lệch thì có câu bị rơi — điều tra, **đừng sửa con số**.

- [ ] **Step 4: Commit**

```bash
git add che-do-hong/README.md docs/index.html
git commit -m "mục lục chế độ hỏng và trang ôn luyện nhận mảng 4"
```

---

## Sau đợt 4

Đợt 5 là mảng **Pipeline dựng hình**, 8–10 câu.
