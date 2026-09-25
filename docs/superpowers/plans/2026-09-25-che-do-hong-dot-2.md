# Bộ câu hỏi chế độ hỏng — Đợt 2: Bộ nhớ

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Viết 9 câu chế độ hỏng cho mảng Bộ nhớ vào `che-do-hong/02-bo-nho.md` và cập nhật mục lục.

**Architecture:** Hạ tầng đã có từ đợt 1 — `tools/check-che-do-hong.mjs` gác cấu trúc, `build.mjs` quét cả thư mục nên file mới tự được nhận, trang ôn luyện đã có chế độ "Chế độ hỏng" điều hướng theo mảng. Đợt này chỉ thêm nội dung cộng một dòng mục lục. Không đụng code.

**Tech Stack:** Markdown, Node 18+ (chỉ để chạy các script kiểm đã có), jsdom cho e2e.

**Spec:** `docs/superpowers/specs/2026-09-23-che-do-hong-design.md`
**Plan mẫu:** `docs/superpowers/plans/2026-09-23-che-do-hong-dot-1.md` — đợt 1 đã dựng hạ tầng; đợt này bỏ Task 1 và Task 5 của plan đó vì chúng chỉ chạy một lần.

## Global Constraints

- Định danh: `CDH-02-01` đến `CDH-02-09`
- Nhắm 6.000–8.500 ký tự mỗi câu, đo bằng `node tools/check-che-do-hong.mjs --stats`. Khoảng này là ngưỡng chặn độn chữ, không phải giới hạn cứng: khi bảy tiêu chí "Thế nào là xong" đòi nhiều hơn thì tiêu chí được ưu tiên.
- Đúng 9 mục, đúng tên, đúng thứ tự, dùng `###`: Tình huống · Câu hỏi · Thực sự đang xảy ra gì · Cách chứng minh · Cách sửa · Vì sao cách sửa hiển nhiên lại sai · Đánh đổi · Câu đào sâu · Nối với
- Mục "Câu đào sâu" ít nhất 2 gạch đầu dòng, mỗi gạch nêu cả câu hỏi lẫn chỗ ứng viên hay gãy
- Tiếng Việt; thuật ngữ kỹ thuật giữ nguyên tiếng Anh trong dấu nháy ngược
- Người đọc dùng **macOS** — mọi phím tắt và đường vào công cụ phải đúng trên macOS, nêu thêm Windows/Linux trong ngoặc nếu khác
- Không sửa `ly-thuyet/`, 8 file trắc nghiệm gốc, `che-do-hong/01-react-render.md`, hay bất cứ gì trong `tools/`
- Không trùng nội dung với giáo án Câu 14, 15, 16, 17, 18, 90, 95 (đã phủ: cơ chế GC, `WeakMap`, sao chép nông sâu, nguồn leak trong SPA, cách debug bằng DevTools, app chậm dần sau 2 tiếng, cách chứng minh đâu là leak)

## File Structure

| Đường dẫn | Trách nhiệm |
|---|---|
| `che-do-hong/02-bo-nho.md` | 9 câu mảng Bộ nhớ (tạo mới) |
| `che-do-hong/README.md` | Thêm một dòng vào bảng mảng |

## 9 câu của đợt 2

Cột "gốc rễ" là điều câu trả lời phải dẫn tới. Cột "bẫy" là nội dung bắt buộc của mục "Vì sao cách sửa hiển nhiên lại sai" — đây là mục phân biệt bộ này với mọi tài liệu khác, không được viết thành lời khuyên chung.

| ID | Triệu chứng | Gốc rễ | Bẫy |
|---|---|---|---|
| CDH-02-01 | Mở rồi đóng hộp thoại 10 lần, heap snapshot đếm 4.200 detached node | Closure trong handler còn giữ tham chiếu tới cây DOM đã gỡ | Gán `ref.current = null` không giải phóng được, vì listener mới là thứ đang giữ |
| CDH-02-02 | Sau 30 lần chuyển route, `getEventListeners(window).resize.length` bằng 30 | Cleanup gỡ một hàm khác với hàm đã gắn, vì hàm tạo mới mỗi render | Bọc `useCallback` làm số dừng tăng nhưng che mất việc effect vẫn chạy lại mỗi lần deps đổi |
| CDH-02-03 | Rời trang danh sách rồi, Network vẫn thấy request 5 giây một lần và số request tăng dần | `setInterval` không bị huỷ, và mỗi lần mount lại tạo thêm một cái | `clearInterval` trong cleanup nhưng id đọc từ biến ngoài đã bị ghi đè |
| CDH-02-04 | Bộ nhớ tăng tuyến tính theo số lần điều hướng, không có detached node nào | Cache dạng `Map` theo id không bao giờ bị dọn | Đổi sang `WeakMap` không giải quyết gì khi khoá là chuỗi |
| CDH-02-05 | Vào dashboard 12 lần, heap còn 12 instance của thư viện biểu đồ | Thư viện giữ instance trong registry nội bộ, unmount React không chạm tới | Gỡ node DOM không gọi `destroy()` của thư viện; và gọi `destroy()` sai thời điểm làm hỏng lần mount kế tiếp |
| CDH-02-06 | Chọn 40 ảnh xem trước, bộ nhớ tăng 900MB và không tụt sau khi đóng | `URL.createObjectURL` không được `revokeObjectURL` | Revoke ngay sau khi gán `src` làm ảnh chưa tải xong bị hỏng |
| CDH-02-07 | Danh sách ảo hoá chạy mượt nhưng sau 20 phút cuộn, tab ăn 1,2GB | `ResizeObserver` quan sát từng dòng, `unobserve` dòng đã gỡ nhưng observer vẫn sống | `disconnect()` trong cleanup của từng dòng làm hỏng các dòng còn lại dùng chung observer |
| CDH-02-08 | Slice sự kiện trong store phình lên 180MB sau một phiên làm việc | Mảng log chỉ thêm không bao giờ cắt | Cắt mảng còn 100 phần tử nhưng vẫn giữ tham chiếu tới payload lớn trong từng phần tử |
| CDH-02-09 | Một handler WebSocket có retained size 90MB | Closure bắt trọn tập dữ liệu ban đầu và sống suốt phiên | Đưa dữ liệu ra ngoài closure làm subscription bị tạo lại mỗi lần dữ liệu đổi |

---

## Task 1: Năm câu đầu (CDH-02-01 đến 02-05)

**Files:**
- Create: `che-do-hong/02-bo-nho.md`

**Interfaces:**
- Consumes: khuôn 9 mục và `tools/check-che-do-hong.mjs` đã có từ đợt 1
- Produces: `CDH-02-01` đến `CDH-02-05`

> Các gạch đầu dòng dưới đây mô tả **điều câu trả lời bắt buộc phải dẫn tới** — tiêu chí nghiệm thu, không phải gợi ý. Nội dung 6.000–8.500 ký tự là phần phải viết ra, và phải thoả cả bảy tiêu chí "Thế nào là xong" trong spec.

- [ ] **Step 1: Tạo file và viết CDH-02-01 — detached node bị closure giữ**

Tiêu đề file: `# Mảng 2 — Bộ nhớ`, một câu mô tả, rồi `---`.

Câu này phải dẫn tới: handler gắn cho một nút bên trong hộp thoại bắt được biến trỏ tới phần tử gốc của hộp thoại; khi đóng, React gỡ node khỏi cây nhưng handler vẫn nằm trong một mảng đăng ký bên ngoài, nên cả cây con không được thu gom. Phần chứng minh: Memory panel → Heap snapshot → lọc `Detached`, đọc cột Retained Size và mở Retainers để thấy chuỗi giữ; chụp hai snapshot cách nhau một lần mở-đóng và dùng Comparison để thấy delta. Bẫy: gán `ref.current = null` không giải phóng, vì thứ đang giữ là closure trong mảng đăng ký chứ không phải ref.

- [ ] **Step 2: Viết CDH-02-02 — listener gỡ nhầm hàm**

Phải dẫn tới: `addEventListener` so khớp theo danh tính hàm, nên gỡ một hàm khác dù cùng thân là không gỡ được gì. Hàm tạo mới mỗi render nên hàm truyền cho `removeEventListener` trong cleanup khác hàm đã gắn. Chứng minh: `getEventListeners(window)` trong Console đếm số listener sau mỗi lần chuyển route. Bẫy: bọc `useCallback` với deps rỗng làm số dừng tăng, nhưng nếu deps thật sự cần đổi thì effect vẫn chạy lại và vấn đề quay lại — và lúc đó `useCallback` còn che mất stale closure.

- [ ] **Step 3: Viết CDH-02-03 — interval chồng chất**

Phải dẫn tới: mỗi lần mount tạo một interval mới; cleanup gọi `clearInterval` với id đọc từ một biến ở scope ngoài đã bị lần mount sau ghi đè, nên id cũ không bao giờ bị huỷ. Chứng minh: Network lọc theo tên endpoint, đếm nhịp request; Performance panel track Timings thấy nhiều `Timer Fired` cùng chu kỳ. Bẫy: chuyển sang `setTimeout` đệ quy không sửa được gốc, chỉ đổi hình dạng của rò rỉ.

- [ ] **Step 4: Viết CDH-02-04 — cache không giới hạn**

Phải dẫn tới: một `Map` cấp module làm cache theo id, không có chính sách xoá; bộ nhớ tăng tuyến tính theo số khoá đã gặp, và vì không có node DOM nào bị giữ nên không xuất hiện detached node. Chứng minh: hai heap snapshot cách nhau 20 lần điều hướng, Comparison sắp theo Size Delta, tìm constructor `Map` hoặc `Object` có delta lớn nhất và đọc Retainers. Bẫy: đổi `Map` thành `WeakMap` không giải quyết gì, vì `WeakMap` chỉ giữ yếu khi khoá là object — khoá chuỗi thì không hợp lệ.

- [ ] **Step 5: Viết CDH-02-05 — instance thư viện không được huỷ**

Phải dẫn tới: thư viện giữ instance trong một registry nội bộ của chính nó, nên React unmount và gỡ node DOM không làm instance biến mất. Chứng minh: heap snapshot tìm theo tên constructor của thư viện, đếm số instance so với số lần vào trang. Bẫy: gọi `destroy()` trong cleanup là đúng, nhưng gọi trong `useEffect` không có cleanup hoặc gọi hai lần dưới StrictMode làm lần mount kế tiếp hỏng — phải kiểm thư viện có chịu được `destroy()` gọi lặp không.

- [ ] **Step 6: Chạy script kiểm**

Run: `node tools/check-che-do-hong.mjs`
Expected: `2 file · 17 câu` và `Tất cả đạt yêu cầu.`

Run: `node tools/check-che-do-hong.mjs --stats`
Expected: 5 câu mới đều trong khoảng 6.000–8.500 ký tự.

Nếu báo dưới 2.500 ký tự thì câu đó viết hụt: bổ sung phần truy vết cơ chế và phần chứng minh, **đừng nhồi chữ**.

- [ ] **Step 7: Commit**

```bash
git add che-do-hong/02-bo-nho.md
git commit -m "chế độ hỏng bộ nhớ: 5 câu đầu về detached node, listener, interval, cache và instance thư viện"
```

---

## Task 2: Bốn câu cuối (CDH-02-06 đến 02-09)

**Files:**
- Modify: `che-do-hong/02-bo-nho.md`

**Interfaces:**
- Consumes: `CDH-02-01` đến `CDH-02-05` để trích dẫn trong "Nối với"
- Produces: `CDH-02-06` đến `CDH-02-09`, hoàn tất mảng 2

> Cùng lưu ý như Task 1: các gạch đầu dòng là tiêu chí nghiệm thu.

- [ ] **Step 1: Viết CDH-02-06 — object URL không được thu hồi**

Phải dẫn tới: `URL.createObjectURL` tạo một mục trong bảng ánh xạ của tài liệu, giữ Blob sống cho tới khi `revokeObjectURL` hoặc tài liệu bị huỷ; đóng thành phần xem trước không thu hồi gì. Chứng minh: `performance.memory.usedJSHeapSize` không phản ánh Blob vì Blob nằm ngoài heap JS — phải đọc Chrome Task Manager cột Memory footprint, và đếm mục trong `chrome://blob-internals`. Bẫy: thu hồi ngay sau khi gán `src` làm ảnh chưa tải xong bị hỏng; đúng chỗ thu hồi là trong `onload` hoặc lúc dọn dẹp.

- [ ] **Step 2: Viết CDH-02-07 — observer dùng chung bị ngắt sớm**

Phải dẫn tới: một `ResizeObserver` dùng chung cho mọi dòng; `unobserve` một dòng đã gỡ là đúng, nhưng gọi `disconnect()` trong cleanup của từng dòng ngắt luôn phần quan sát của các dòng khác. Ngược lại nếu chỉ tạo observer riêng cho từng dòng mà không ngắt thì observer tích luỹ. Chứng minh: heap snapshot đếm số `ResizeObserver`; và quan sát hành vi hỏng khi một dòng unmount làm các dòng khác ngừng cập nhật chiều cao. Bẫy: `disconnect()` đặt ở cleanup từng dòng là lỗi phổ biến vì nó "trông giống dọn dẹp đúng đắn".

- [ ] **Step 3: Viết CDH-02-08 — mảng log chỉ thêm**

Phải dẫn tới: một slice trong store gom mọi sự kiện để phục vụ tính năng xem lại; không có giới hạn nên nó phình theo thời lượng phiên. Chứng minh: heap snapshot đọc Retained Size của chính object store, và so hai snapshot cách nhau mười phút thao tác. Bẫy: cắt mảng còn 100 phần tử gần nhất nhưng mỗi phần tử vẫn giữ nguyên payload response đầy đủ, nên bộ nhớ chỉ giảm chút ít — phải cắt cả nội dung từng phần tử, hoặc chỉ lưu những trường thật sự dùng để hiển thị.

- [ ] **Step 4: Viết CDH-02-09 — closure bắt trọn tập dữ liệu**

Phải dẫn tới: handler đăng ký một lần lúc mount, bắt trọn mảng dữ liệu ban đầu qua closure; dữ liệu đó sống suốt phiên dù giao diện đã thay bằng dữ liệu mới. Chứng minh: heap snapshot chọn chính hàm handler, đọc Retained Size và mở Retainers để thấy nó giữ mảng; so với Shallow Size để thấy chênh lệch. Bẫy: đưa dữ liệu vào deps để closure luôn mới làm subscription bị huỷ và tạo lại mỗi lần dữ liệu đổi — hình dạng đúng là giữ dữ liệu trong `useRef` hoặc đọc từ store lúc gọi.

- [ ] **Step 5: Chạy script kiểm và xác nhận đủ 9 câu**

Run: `node tools/check-che-do-hong.mjs`
Expected: `2 file · 21 câu` và `Tất cả đạt yêu cầu.`

Run: `node tools/check-che-do-hong.mjs --stats`
Expected: 9 câu của mảng 2 đều trong khoảng 6.000–8.500 ký tự.

- [ ] **Step 6: Commit**

```bash
git add che-do-hong/02-bo-nho.md
git commit -m "chế độ hỏng bộ nhớ: hoàn tất 9 câu của mảng 2"
```

---

## Task 3: Cập nhật mục lục và dựng lại trang

**Files:**
- Modify: `che-do-hong/README.md`
- Modify: `docs/index.html` (kết quả build)

**Interfaces:**
- Consumes: 9 câu của mảng 2
- Produces: không có

- [ ] **Step 1: Thêm dòng vào bảng mảng trong `che-do-hong/README.md`**

Bảng hiện có một dòng cho `01-react-render.md`. Thêm ngay dưới:

```markdown
| [02-bo-nho.md](./02-bo-nho.md) | Bộ nhớ | 9 |
```

Rồi sửa đoạn văn bên dưới bảng — nó đang liệt kê sáu mảng còn lại gồm cả "bộ nhớ", phải bỏ "bộ nhớ" khỏi danh sách đó và còn năm mảng.

- [ ] **Step 2: Dựng lại trang**

Run: `node build.mjs`
Expected: dòng `chế độ hỏng    21 câu`

- [ ] **Step 3: Chạy đủ bốn phép kiểm**

```bash
node tools/check-che-do-hong.mjs
node tools/check-script-safety.mjs
node tools/e2e.mjs
```

Expected: `2 file · 21 câu`; `0 chuỗi nguy hiểm`; e2e đạt hết. Phép kiểm đếm câu trong e2e đã được sửa ở đợt 1 để lấy số từ chính thư mục nguồn, nên nó tự khớp 21 mà không cần sửa tay. Nếu nó báo lệch thì có câu bị rơi — điều tra, đừng sửa con số.

- [ ] **Step 4: Commit**

```bash
git add che-do-hong/README.md docs/index.html
git commit -m "mục lục chế độ hỏng và trang ôn luyện nhận mảng 2"
```

---

## Sau đợt 2

Đợt 3 là mảng **Mạng và bất đồng bộ**, 10–12 câu, theo đúng plan này. Chỉ thay bảng 9 câu ở đầu và các số câu kỳ vọng trong phần kiểm.
