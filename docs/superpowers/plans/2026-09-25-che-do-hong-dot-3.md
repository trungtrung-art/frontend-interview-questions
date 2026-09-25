# Chế độ hỏng đợt 3 — Mạng và bất đồng bộ

> **Cho người thực thi:** BẮT BUỘC dùng superpowers:subagent-driven-development để chạy plan này theo từng task.

**Mục tiêu:** Viết `che-do-hong/03-mang-bat-dong-bo.md` — 11 câu chế độ hỏng về mạng và bất đồng bộ, đạt cả 7 tiêu chí "Thế nào là xong" của spec.

**Cách làm:** Ba task. Task 1 viết 5 câu đầu, Task 2 viết 6 câu sau, Task 3 cập nhật mục lục và dựng lại trang. Mỗi task xong thì review, sửa, rồi mới sang task kế.

**Spec:** `docs/superpowers/specs/2026-09-23-che-do-hong-design.md` — đây là thẩm quyền ràng buộc.

---

## Ràng buộc toàn cục

Mọi task đều phải theo. Sao nguyên văn từ spec và từ bài học hai đợt trước.

1. **Chín mục, đúng tên, đúng thứ tự:** Tình huống · Câu hỏi · Thực sự đang xảy ra gì · Cách chứng minh · Cách sửa · Vì sao cách sửa hiển nhiên lại sai · Đánh đổi · Câu đào sâu · Nối với
2. **Định danh `CDH-03-NN`**, hai chữ số, khớp số file.
3. **Độ sâu 6.000–9.500 ký tự mỗi câu.** Đây là ngưỡng chặn độn chữ, **không phải giới hạn cứng**, và **không được đặt trần chặt hơn**. Ở đợt 2 một trần cứng 8.500 đã ép bốn câu mất nội dung ở mười một chỗ và tốn hai vòng sửa để trả lại. Câu vượt 9.500 thì checker chỉ cảnh báo chứ không chặn — đọc lại xem có chỗ nào độn chữ, đừng hỏi cắt sao cho vừa số.
4. **Mỗi câu ít nhất 2 gạch "Câu đào sâu"**, kèm chỗ ứng viên hay gãy.
5. **Mục "Vì sao cách sửa hiển nhiên lại sai" phải có cái bẫy thật** — bản vá mà một người giỏi nghĩ ra đầu tiên, và nó hỏng theo cách cụ thể kiểm chứng được. Không phải lời khuyên chung.
6. **Dòng tối đa 100 ký tự.** Đếm bằng Python/ICU, `awk length()` đếm byte nên báo nhầm ở tiếng Việt. Chèn chữ vào giữa đoạn thì phải gấp lại **cả đoạn** — checker có phép kiểm gấp dòng hỏng.
7. **Giọng văn:** cấm ví von, ẩn dụ, thuật ngữ tự chế viết hoa, câu in đậm thay tiêu đề, kể lể quá trình làm, chồng từ giảm nhẹ, chữ độn. Viết phẳng và kiểm chứng được.

### 8. Truy ngược con số — mục kiểm bắt buộc

Cả ba lỗi số của đợt 2 cùng một hình: **con số không truy ngược được về dòng mã hay hằng số trong chính bài**. Trước khi báo xong, với **mỗi** con số trong bài phải chỉ ra được thứ nhân ra nó.

Ba dấu hiệu không đạt:

- phải mượn một đại lượng **không có trong bài** mới giải thích được con số
- quy con số cho một thành phần mà **mã trong bài mâu thuẫn** (ví dụ gán 2KB cho mỗi closure trong khi mã cho thấy closure không bắt gì)
- dùng **chênh lệch của một phép đo** như thể nó là lượng bị giữ lại

Mục kiểm này chạy được **mà không cần trình duyệt** — chỉ đọc bài và làm phép nhân.

### 9. Đo thay vì đoán

`tools/do-chrome.mjs` điều khiển Chrome thật qua CDP, không cần cài gì. Dùng nó cho **mọi** khẳng định về hành vi trình duyệt: thứ tự sự kiện, nội dung panel Network, hành vi `AbortController`, giới hạn kết nối, chuỗi thông báo lỗi.

Ở đợt 2, **năm** khẳng định được đo và **ba** trong số đó lật ngược thứ đang viết trong bài. Đừng viết ra thứ chưa đo khi đo được.

Hai cái bẫy khi đo, đã ghi ở đầu `tools/do-chrome.mjs`: phải ép GC trước khi đọc số bộ nhớ, và **một kết quả sạch từ một lượt chạy không phải bằng chứng** — chạy ba lượt, ba lượt khác nhau thì dụng cụ sai chứ không phải hiện tượng thất thường.

### 10. Không trùng

Đã có trong repo, **không viết lại**:

| Đã có ở | Nội dung |
|---|---|
| `CDH-01-03` | Gõ nhanh ra nhiều request, kết quả cũ đè kết quả mới (debounce) |
| `CDH-01-08` | Closure bắt state cũ nên payload gửi đi là nội dung lúc mở |
| `CDH-02-03` | `setInterval` sống sót sau khi rời trang, 240 request mỗi phút |
| `CDH-02-08` | Mảng log chỉ thêm, nuôi bằng polling |
| `CDH-02-09` | Handler WebSocket bắt trọn tập dữ liệu lúc đăng ký |
| Giáo án Câu 10–13 | Promise, async/await, race condition, cancel request, debounce/throttle |
| Giáo án Câu 56, 58 | CORS, preflight, same-origin/same-site, ETag, 304 |
| Giáo án Câu 61–62 | React Query staleTime/gcTime, optimistic update, dedup |
| Giáo án Câu 78–79 | 20 request cùng trả 401, hàng đợi refresh token |
| Giáo án Câu 100, 102 | WebSocket reconnect, backoff, heartbeat |
| Giáo án Câu 114 | Double-click Submit tạo hai payment request |

Mục "Nối với" **trích dẫn** sang chúng thì tốt; **viết lại** chúng là trùng.

### 11. Ranh giới với hai mảng chưa làm

Hai câu của đợt này đứng sát mảng sau. Phán quyết trước khi viết, để đợt 6 và 7 còn chỗ:

- **CDH-03-11 so với mảng 6 (Realtime và nhiều tab).** Hai tab chỉ là kịch bản làm lộ ra vấn
  đề. Nguyên nhân gốc và bản vá phải nằm ở **kiểm soát tương tranh trên đường truyền** — phiên
  bản, `If-Match`, 412 Precondition Failed. Mảng 6 sẽ lo việc các tab tự dàn xếp với nhau bên
  trong trình duyệt (BroadcastChannel, `storage` event, bầu tab chủ). Câu này **không** được đề
  xuất bất kỳ cơ chế nào trong số đó làm bản vá chính.
- **CDH-03-06 so với mảng 7 (Build và deploy).** Trọng tâm là **chiến lược cache cho response
  API** và vòng đời service worker. Mảng 7 sẽ lo băm tên file, cache-busting cho tài nguyên
  tĩnh, và chuyện bản cũ bản mới lẫn nhau lúc triển khai. Câu này bám vào dữ liệu API, không
  bám vào tài nguyên tĩnh.

---

## Task 1: CDH-03-01 đến CDH-03-05

**Files:** Create `che-do-hong/03-mang-bat-dong-bo.md`

**Interfaces:** Produces 5 câu để Task 2 nối "Nối với" sang.

- [ ] **Step 1: Tạo file với tiêu đề mảng**

```markdown
# Chế độ hỏng — Mạng và bất đồng bộ

Mảng 3 của 7. Xem [README](./README.md) để biết khuôn câu và cách dùng.
```

- [ ] **Step 2: Viết năm câu**

Mỗi câu đủ 9 mục. Triệu chứng, nguyên nhân gốc và cái bẫy đã định sẵn dưới đây — con số cụ thể thì tự chọn sao cho **truy ngược được** theo ràng buộc 8.

| Mã | Triệu chứng | Nguyên nhân gốc | Cái bẫy |
|---|---|---|---|
| CDH-03-01 | Trang chi tiết mở bình thường, nhưng mở từ tab thứ bảy trở đi thì treo ở skeleton 30 giây rồi mới hiện | Một request long-poll chiếm giữ kết nối; HTTP/1.1 giới hạn 6 kết nối mỗi origin nên request sau nằm ở trạng thái **Queued/Stalled** chứ không phải chậm mạng | Tăng timeout hoặc thêm retry — cả hai đều đo nhầm chỗ và làm tệ hơn vì giữ kết nối lâu hơn nữa |
| CDH-03-02 | Rời trang giữa chừng thì Sentry đầy lỗi `AbortError`, và người dùng thấy toast "Tải thất bại" khi bấm nút Back | Cleanup gọi `abort()` là đúng, nhưng nhánh `catch` không phân biệt huỷ có chủ ý với lỗi thật | Bọc `try/catch` rỗng nuốt luôn lỗi mạng thật; hoặc kiểm `err.message` thay vì `err.name === 'AbortError'`, mà thông điệp khác nhau giữa các trình duyệt |
| CDH-03-03 | Dashboard 8 thẻ, một thẻ lỗi là cả tám ô trống, dù bảy endpoint kia trả 200 | `Promise.all` reject ở lần reject đầu tiên và vứt luôn bảy kết quả đã về | Đổi sang `allSettled` rồi render hết — nhưng nay không phân biệt "chưa có dữ liệu" với "số 0", và ô lỗi hiện `0` trông như dữ liệu thật |
| CDH-03-04 | Bấm Lưu một lần, server ghi hai bản; chỉ xảy ra trên mạng chậm | Retry tự động gắn ở tầng interceptor áp cho **mọi** phương thức, kể cả `POST` không idempotent; timeout phía client ngắn hơn thời gian xử lý phía server | Tăng timeout để hết retry — che triệu chứng mà không đụng nguyên nhân, và hỏng lại khi tải cao. Nút disable sau khi bấm cũng không cứu vì retry nằm dưới nút |
| CDH-03-05 | Cùng một `useQuery` ở hai chỗ trong trang, một chỗ hiện dữ liệu của chỗ kia | Khoá cache dựng bằng nối chuỗi nên hai bộ tham số khác nhau ra cùng một khoá (ví dụ `['user', id, role]` nối thành `user-7-admin` trùng với `['user', '7-admin']`) | Thêm dấu phân cách vào chuỗi nối — vẫn vỡ khi giá trị chứa đúng dấu đó. Chuyện này khác Câu 62 của giáo án: đó là dedup cố ý, đây là **va chạm khoá ngoài ý muốn** |

- [ ] **Step 3: Chạy phép kiểm**

```bash
node tools/check-che-do-hong.mjs --stats
```

Kỳ vọng: `3 file · 26 câu`, `Tất cả đạt yêu cầu.`

Rồi parse mọi khối `ts`/`tsx`/`js` bằng `@babel/parser` ở
`/Users/trungtran/Data-Skylab/FE/cortex/frontend/node_modules/@babel/parser`, và chạy
`--strict` bằng `tsc` ở `/Users/trungtran/Data-Skylab/FE/cosap/backend/node_modules/.bin/tsc`.
Script kiểm đặt ngoài repo, đừng thêm vào `tools/`.

**Phép kiểm tự viết phải tự chứng minh nó bắt được lỗi.** Ở đợt 1, hai phép kiểm tự viết báo đạt trong khi lỗi còn nguyên. Chèn lỗi giả vào bản sao rồi xác nhận phép kiểm kêu, trước khi tin nó.

- [ ] **Step 4: Commit**

```bash
git add che-do-hong/03-mang-bat-dong-bo.md
git commit -m "chế độ hỏng mạng: năm câu đầu về kết nối, huỷ request và khoá cache"
```

---

## Task 2: CDH-03-06 đến CDH-03-11

**Files:** Modify `che-do-hong/03-mang-bat-dong-bo.md`

**Interfaces:** Consumes CDH-03-01..05 để nối "Nối với".

- [ ] **Step 1: Viết sáu câu**

| Mã | Triệu chứng | Nguyên nhân gốc | Cái bẫy |
|---|---|---|---|
| CDH-03-06 | Deploy xong, một phần người dùng vẫn thấy dữ liệu của bản cũ suốt nhiều giờ, xoá cache trình duyệt không hết | Service worker phục vụ response API từ cache theo chiến lược cache-first, và bản thân file service worker cũng được cache | Gọi `skipWaiting()` trong `install` — nay tab đang mở bị đổi bản giữa chừng, nửa giao diện gọi API bản mới nửa kia bản cũ |
| CDH-03-07 | Đóng tab thì mất 30–40% sự kiện phân tích, nhưng trong DevTools thì thấy request đã gửi | `fetch` thường bị huỷ khi tài liệu bị huỷ; DevTools vẫn hiện dòng request vì nó ghi lúc phát, không phải lúc hoàn tất | Chuyển sang `sendBeacon` rồi coi như xong — nhưng nó bỏ qua giá trị trả về, có trần kích thước, và không gửi được header tuỳ ý, nên tầng xác thực dựa vào header sẽ im lặng rớt |
| CDH-03-08 | Bảng cập nhật tức thì rồi 400ms sau nhảy về giá trị cũ, chỉ khi người dùng thao tác nhanh | Optimistic update bị một refetch đang bay đè lên: refetch phát **trước** khi mutation xong nhưng về **sau** | Chờ `await refetch()` sau mutation — mất luôn cảm giác tức thì, và vẫn vỡ khi có hai mutation chồng nhau |
| CDH-03-09 | Timeout đặt 5 giây và giao diện báo lỗi đúng 5 giây, nhưng tab vẫn ngày càng ì và Network đếm request đang bay tăng dần | Timeout làm bằng `Promise.race` — nó chỉ bỏ **chờ**, không huỷ request; kết nối vẫn chiếm chỗ tới khi server trả | Thay bằng `AbortSignal.timeout()` là đúng hướng, nhưng dùng chung một signal cho nhiều request khiến một cái quá hạn huỷ cả chùm |
| CDH-03-10 | Trang tải 40 ảnh thu nhỏ, `Promise.all` phát hết cùng lúc, server trả 429 và giao diện trống | Không có giới hạn đồng thời; `map` + `Promise.all` phát đúng bằng số phần tử | Phát tuần tự cho an toàn — 40 request nối đuôi làm thời gian tải gấp nhiều lần. Chỗ đúng là giới hạn đồng thời, và phải nói rõ vì sao con số cụ thể |
| CDH-03-11 | Hai tab cùng mở một biểu mẫu, tab đóng sau ghi đè hết thay đổi của tab kia, không cảnh báo gì | Ghi cả object nên trường nào cũng bị gửi lại giá trị lúc tải; không có phiên bản hay `If-Match` | Chỉ gửi trường đã đổi — giảm va chạm chứ không hết, và vẫn thua khi hai tab đổi **cùng** một trường. Khác Câu 114 giáo án: đó là double-click một người, đây là hai phiên song song |

- [ ] **Step 2: Kiểm và commit** — như Task 1. Kỳ vọng `3 file · 32 câu`.

---

## Task 3: Mục lục và dựng lại trang

**Files:** Modify `che-do-hong/README.md`, `docs/index.html`

- [ ] **Step 1: Thêm dòng vào bảng mảng**

```markdown
| [03-mang-bat-dong-bo.md](./03-mang-bat-dong-bo.md) | Mạng và bất đồng bộ | 11 |
```

Rồi sửa đoạn dưới bảng: còn **bốn** mảng — tải trang và bundle, pipeline dựng hình, realtime và nhiều tab, build và deploy.

- [ ] **Step 2: Dựng lại**

```bash
node build.mjs
```

Kỳ vọng: `chế độ hỏng    32 câu`

- [ ] **Step 3: Chạy đủ ba phép kiểm**

```bash
node tools/check-che-do-hong.mjs
node tools/check-script-safety.mjs
node tools/e2e.mjs
```

Kỳ vọng: `3 file · 32 câu`; `0 chuỗi nguy hiểm, 0 lỗi cú pháp`; e2e đạt hết. Phép kiểm đếm câu trong e2e lấy số từ chính thư mục nguồn nên tự khớp 32. Nếu lệch thì có câu bị rơi — điều tra, **đừng sửa con số**.

- [ ] **Step 4: Commit**

```bash
git add che-do-hong/README.md docs/index.html
git commit -m "mục lục chế độ hỏng và trang ôn luyện nhận mảng 3"
```

---

## Sau đợt 3

Đợt 4 là mảng **Tải trang và bundle**, 8–10 câu. Chỉ thay bảng câu và các số câu kỳ vọng trong phần kiểm.
