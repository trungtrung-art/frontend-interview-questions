# Số đo thật từ Chrome — giải quyết lo ngại 3 và 4 của Task 2

Đo ngày 2026-09-25 trên Chrome cài sẵn của máy (`/Applications/Google Chrome.app`),
headless, điều khiển qua CDP bằng `WebSocket` dựng sẵn của Node 25. Không cài gói nào.

Script: `<scratchpad>/heap/probe.mjs`, `retained.mjs`, `jsheap.mjs`.

## Kịch bản dựng

Đúng hình dạng của CDH-02-07: một `Map` cấp module giữ 500 dòng chat đã `remove()`,
mỗi dòng **35 element** (div.msg-row + img.avatar + div.msg-body + head/author/time +
msg-text + 3 button + 24 span), có class, có `data-id`, có chữ tiếng Việt thật.
Value của `Map` là closure bắt chính element đó.

## Kết quả 1 — heap snapshot CÓ tính byte của node DOM native

```
=== node detached: 7200 node, tổng self_size 748800 byte ===
    7000 × native · <span> — 728000 byte (tb 104.0)
     200 × native · <div class="msg-row"> — 20800 byte (tb 104.0)
```

Node DOM vào snapshot với `type = native` và `self_size` thật (104 byte/element ở
bản Chrome này). **Lo ngại 4 của Task 2 được giải quyết theo hướng có lợi cho bài:**
Retained Size của `Map` có gồm phần DOM.

Lưu ý phụ: cờ `detachedness == 2` chỉ gắn cho **element**, không gắn cho Text node.
Nên "6.000 dòng × 35 node = 210.000 hàng `Detached`" là đếm đúng cách DevTools đếm.

## Kết quả 2 — Retained Size thật

Đo theo đúng định nghĩa DevTools dùng: `retained(X)` = tổng self_size của những node
mất đường về root khi bỏ X đi. BFS hai lượt, bỏ cạnh `weak`. Không dựng cây dominator.

```
toàn heap: 5.87MB (JS 0.34MB · native 5.53MB)

Retained Size của Map  : 5.05MB — 53025 node
  trong đó native (DOM): 5.01MB  = 99%
  trong đó JS          : 0.03MB  =  1%
  mỗi dòng             : 10.33KB

Retained Size của MỘT <div class="msg-row"> : 10.27KB — 104 node
  native 10.27KB · JS 0.00KB
```

Một dòng 35 element giữ **10,27KB**. Con số 104 node là node trong đồ thị (gồm cả
Text node và chuỗi), khác với 35 element — hai phép đếm khác nhau, đừng lẫn.

## Kết quả 3 — cột JavaScript Memory KHÔNG gồm DOM

`performance.memory.usedJSHeapSize` (cùng nguồn với cột **JavaScript Memory** của
Chrome Task Manager), chạy với `--enable-precise-memory-info`:

```
  trước: 0.46MB
  sau  : 0.86MB
  chênh: 0.40MB cho 500 dòng
```

DOM tăng 5,01MB thì heap V8 chỉ tăng 0,40MB. **Lo ngại 3 được giải quyết:** node DOM
nằm ở heap Oilpan của Blink, không nằm ở heap V8, và Task Manager tách hai thứ đó.

## Hệ quả cho CDH-02-07 — ba con số trong bài phải sửa

Quy về 6.000 dòng:

| Đại lượng | Bài đang viết | Số đo quy ra | Kết luận |
|---|---|---|---|
| Retained Size một dòng | 8KB | **10,3KB** | 8KB thấp hơn thực tế, nên nâng |
| Memory footprint | +60MB | 6.000 × 10,3KB = **60MB** | **đúng, giữ nguyên** |
| JavaScript Memory | +12MB | 6.000 × 0,82KB ≈ **5MB** | 12MB quá cao |
| Tách 60MB | 48MB DOM + 12MB closure | **~60MB gần như toàn bộ là DOM** | phép tách sai |
| Phần ngoài cột JS | 80% | **~92%** | phải sửa |

Chỗ hỏng gốc: bài gán 2KB cho mỗi closure (6.000 × 2KB = 12MB), nhưng mã đã viết
cho `Map` giữ `onHeight` — một callback **bộ ảo hoá cấp**, không bắt `msg`. Closure
bắt mỗi element đo được khoảng 60 byte, không phải 2KB. Con số 12MB không suy ra
được từ mã trong bài.

Cách sửa rẻ nhất và đúng nhất là **đảo chiều cái bẫy**, không phải vá con số: hiện
bài viết "nhân 6.000 × 8KB ra 48MB, bỏ sót 12MB closure". Thực tế ngược lại —
60MB gần như toàn bộ là DOM, và cái bẫy thật là **nhìn cột JavaScript Memory thấy
+5MB rồi kết luận không có rò rỉ**, trong khi tab đã nặng thêm 60MB. Chênh 12 lần,
không phải 5 lần.

CDH-02-08 có nhắc chéo "ngược `CDH-02-07`, nơi 80% nằm ngoài cột đó" — sửa theo.

## Dùng lại cho mảng sau

Bộ script này chạy được Chrome thật để kiểm mọi khẳng định về DevTools, heap, và
bộ nhớ. Mảng 3 (mạng) và mảng 5 (dựng hình) nên dùng lại thay vì suy luận.

---

# Lượt đo 2 — lo ngại 1 và 2 của CDH-02-06

Script: `<scratchpad>/heap/blob.mjs`. Tạo 200 Blob × 1,5MB = 300MB, `createObjectURL`
không thu hồi, rồi ép GC, rồi thu hồi hết và ép GC lần nữa. Đo RSS từng tiến trình
Chrome bằng `ps`, phân loại theo `--type=` trên dòng lệnh.

```
RSS trước            : BROWSER 179.9  renderer 598.8  gpu 73.2  utility 124.9
RSS sau khi tạo + GC : BROWSER 393.3  renderer 731.6  gpu 72.3  utility 126.1
RSS sau khi thu hồi  : BROWSER 196.2  renderer 731.7  gpu 72.3  utility 126.2

tiến trình     tạo blob      thu hồi
  BROWSER       213.4MB     -197.1MB
  renderer      132.8MB        0.2MB
```

## Kết quả 1 — byte của Blob nằm ở tiến trình browser. Bài viết ĐÚNG.

Phép quyết định là lượt thu hồi: `revokeObjectURL` làm **tiến trình browser nhả
197MB**, còn renderer không nhúc nhích (0,2MB). Nếu byte nằm ở renderer thì con số
phải tụt ở đó.

Cảnh báo về phép đo: lượt chạy đầu tiên **không** ép GC và cho kết quả ngược hẳn —
renderer +229MB, browser +10MB — vì `Uint8Array` dùng để dựng Blob còn nằm lại trong
renderer. Phải ép GC trước khi đọc, nếu không kết luận sẽ ngược. Phần +132,8MB còn
lại ở renderer là rác của chính script, không phải blob: chứng cứ là thu hồi không
làm nó đổi.

## Kết quả 2 — bố cục `chrome://blob-internals`. Bài tả gần đúng, sai một chữ.

Trang **không phải bảng**: `document.querySelectorAll('th')` trả mảng rỗng. Mỗi blob
là một khối phẳng, đúng sáu dòng theo thứ tự này:

```
b3d9e14c-674c-476b-a64e-e9b88ba28fc6
Refcount: 1
Status: BlobStatus::DONE: Blob built with no errors.
Content Type: image/jpeg
Type: data
Length: 1,572,864
```

Nên **không được gọi là "nhãn cột"** — không có cột nào. Và:

- `Length` in kèm dấu phân cách hàng nghìn.
- `Type: data` là chỗ gần nhất với ý "nơi lưu"; lượt đo này mọi blob đều `data`.
  Chưa quan sát được giá trị khi blob bị đẩy xuống đĩa, nên **đừng khẳng định** có
  giá trị `file`.
- `Refcount` là trường bài chưa nhắc, mà nó hữu dụng: hai chuỗi trỏ cùng một Blob
  thì thấy ngay ở đây — đúng chỗ cho gạch Câu đào sâu đã viết về chuyện thu hồi một
  chuỗi giải phóng 0 byte.
- Sau khi thu hồi sạch, trang in đúng chuỗi **`No available blob data.`** — dùng làm
  phép nghiệm thu bản vá thì rẻ và không thể cãi.

---

# Lượt đo 3 — chuỗi thông báo ResizeObserver

Script: `<scratchpad>/heap/ro.mjs`. Dựng vòng lặp thật (callback ghi lại chiều rộng
của chính element đang quan sát), bắt bằng `addEventListener('error', …)`.

```
window "error" event: [
 "ResizeObserver loop completed with undelivered notifications.",
 "ResizeObserver loop completed with undelivered notifications.",
 "ResizeObserver loop completed with undelivered notifications."
]

CDP events:            (rỗng)

Chrome/153.0.8010.53
```

Chuỗi trong bài **đúng nguyên văn, kể cả dấu chấm cuối**. Lo ngại 5 của Task 2 đóng.

Thêm một điều không nằm trong câu hỏi ban đầu nhưng đáng giá: thông báo này đến qua
**sự kiện `error` của `window`**, không qua `console.error` — `Log.entryAdded` và
`Runtime.exceptionThrown` của CDP đều không bắt được gì. Nghĩa là công cụ theo dõi
lỗi nào chỉ móc vào `console.error` sẽ **không bao giờ thấy nó**, còn công cụ móc
`window.onerror` thì thấy và thường đếm nó thành lỗi nghiêm trọng. Đây là lý do thật
khiến chuỗi này vừa hay bị bỏ sót vừa hay bị báo ồn.

## Phiên bản đã đo

Mọi số trong tài liệu này đo trên **Chrome 153.0.8010.53**, macOS, `--headless=new`.
Con số 104 byte/element phụ thuộc phiên bản; các kết luận về hướng (DOM có trong
snapshot, DOM không nằm trong cột JavaScript Memory, byte Blob ở tiến trình browser)
là kiến trúc, bền hơn.

---

# Đính chính lượt đo 2 — dụng cụ sai, kết luận vẫn đúng

Mục "Lượt đo 2" ở trên kết luận byte Blob nằm ở tiến trình browser, dựa trên **một**
lượt chạy đo bằng `ps -o rss`. Kết luận đúng, nhưng **bằng chứng thì không đứng**.

Chạy lại kịch bản đó nhiều lượt, RSS cho bốn kết quả mâu thuẫn nhau:

| lượt | cách đo | tạo blob | thu hồi |
|---|---|---|---|
| 1 | RSS, không ép GC | renderer +229 · browser +10 | — |
| 2 | RSS, có ép GC | browser +213 · renderer +133 | browser **−197** · renderer +0,2 |
| 3 | RSS, chờ ngắn | browser +53 · renderer +112 | browser −66 · renderer **−80** |
| 4 | RSS, chờ dài | browser −12 · renderer +115 | browser +17 · renderer **−172** |

Lượt 2 là lượt tôi lấy làm bằng chứng. Ba lượt còn lại chỉ sang chỗ khác, có lượt
chỉ thẳng vào renderer. Nói cách khác: kết quả sạch ở lượt 2 là may, không phải phép đo.

## Dụng cụ đúng: physical footprint, không phải RSS

Cột **Memory footprint** của Chrome Task Manager trên macOS hiển thị *physical
footprint*, đọc được bằng `vmmap --summary <pid> | grep 'Physical footprint:'`.
`ps -o rss` là đại lượng khác và nhiễu hơn hẳn.

Đo lại bằng footprint, ba lượt liên tiếp, cùng kịch bản 200 Blob × 1,5MB = 300MB:

```
lượt 1 (200 blob = 300MB)   tạo → thu hồi
   BROWSER       310.4   -306.2
   renderer      -68.1    -27.0
lượt 2
   BROWSER       310.0   -306.3
   renderer      -70.3    -43.6
lượt 3
   BROWSER       310.1   -306.4
   renderer      -72.6     -6.4
```

Chênh giữa ba lượt **dưới 0,5MB**. 300MB dữ liệu vào thì tiến trình browser nặng
thêm 310MB và nhả lại 306MB khi thu hồi; renderer đi xuống.

**Kết luận của CDH-02-06 giữ nguyên và nay mới thật sự có bằng chứng.** Con số
"+300MB ở hàng Browser" khớp với 310MB đo được.

## Rút ra cho các mảng sau

Một kết quả sạch từ **một** lượt chạy không phải bằng chứng. Chạy lại ba lượt trước
khi tin; ba lượt không giống nhau thì dụng cụ sai chứ không phải hiện tượng thất
thường. Cả hai bài học này đã ghi vào đầu `tools/do-chrome.mjs`, và hàm `boNho()`
của công cụ nay dùng footprint chứ không dùng RSS.
