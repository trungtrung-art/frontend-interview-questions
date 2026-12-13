# Ôn phỏng vấn Senior Frontend: Trình duyệt và nền tảng web

> **Cách dùng trang này.** Mỗi mục là một nhóm chủ đề. Đọc theo thứ tự **Cốt lõi → Sơ đồ → Tình huống → Câu hỏi**. Gặp câu hỏi thì tự trả lời thành tiếng trước khi đọc đáp án. Phần "Bẫy và đánh đổi" là chỗ nhà tuyển dụng hay hỏi dồn. Trước buổi phỏng vấn, chỉ cần đọc lại bảng **Ôn nhanh 1 trang** ở cuối.
>
> Mọi khẳng định cụ thể trong trang lấy từ nguồn chính thức (MDN, web.dev, developer.chrome.com, đặc tả) có link ngay tại chỗ, hoặc đã tự chạy lại bằng Chromium 159 headless qua Playwright (ghi rõ "đã chạy"). Số đo thời gian trong repro chỉ là số trên máy lúc viết, không phải hằng số. Code không ghi "đã chạy" là code minh họa, chưa chạy. Riêng chỗ có dấu 💭 là lời khuyên thiết kế suy ra từ kinh nghiệm, chưa có nguồn trực tiếp: coi là gợi ý để bàn, không phải sự thật đã kiểm.
>
> Event loop (task, microtask, `requestAnimationFrame`, long task, `scheduler.yield()`) đã nói kỹ ở [trang JS runtime](js-runtime.md#1-event-loop-trình-duyệt-microtask-long-task-rendering); trang này không lặp lại mà chỉ dẫn chéo.

## Mục lục

0. [Bức tranh tổng quan: từ URL tới pixel và vòng đời trang](#0-bức-tranh-tổng-quan-từ-url-tới-pixel-và-vòng-đời-trang)
1. [Critical rendering path và cách tải script](#1-critical-rendering-path-và-cách-tải-script)
2. [Layout, paint, composite: reflow, layout thrashing, layer](#2-layout-paint-composite-reflow-layout-thrashing-layer)
3. [Ưu tiên tải tài nguyên: preload, prefetch, preconnect, fetchpriority](#3-ưu-tiên-tải-tài-nguyên-preload-prefetch-preconnect-fetchpriority)
4. [DOM events: capture, bubble, delegation, passive](#4-dom-events-capture-bubble-delegation-passive)
5. [Lưu trữ phía client: cookie, Web Storage, IndexedDB, Cache API, quota](#5-lưu-trữ-phía-client-cookie-web-storage-indexeddb-cache-api-quota)
6. [Service Worker: vòng đời, chiến lược cache, cập nhật](#6-service-worker-vòng-đời-chiến-lược-cache-cập-nhật)
7. [Web Workers, SharedArrayBuffer và cross-origin isolation](#7-web-workers-sharedarraybuffer-và-cross-origin-isolation)
8. [Giao tiếp giữa các tab: BroadcastChannel, storage event, Web Locks](#8-giao-tiếp-giữa-các-tab-broadcastchannel-storage-event-web-locks)
9. [Observer APIs: Intersection, Resize, Mutation](#9-observer-apis-intersection-resize-mutation)
10. [History, Navigation API và bfcache](#10-history-navigation-api-và-bfcache)
11. [Page Lifecycle và visibility](#11-page-lifecycle-và-visibility)
12. [Ôn nhanh 1 trang](#12-ôn-nhanh-1-trang)
13. [Thuật ngữ Anh–Việt](#13-thuật-ngữ-anhviệt)

---

## 0. Bức tranh tổng quan: từ URL tới pixel và vòng đời trang

Câu "gõ URL rồi chuyện gì xảy ra" là câu mở màn kinh điển. Ở mức senior, người phỏng vấn không cần nghe DNS là gì; họ muốn nghe **cái gì chặn cái gì** và **bạn can thiệp được ở đâu**:

- **Tải và parse:** HTML được parse dần thành **DOM** (cây đối tượng tài liệu). **Preload scanner** (bộ quét tải trước) đọc trước phần HTML chưa parse để xin sớm CSS, JS, font ([MDN, How browsers work](https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work)).
- **Chặn:** CSS mặc định **chặn render** (render-blocking); script cổ điển không `async`/`defer` **chặn parse** (parser-blocking); script cũng phải chờ CSS đã gặp trước nó.
- **Dựng hình:** DOM + **CSSOM** (cây style) → **render tree** → **layout** (tính kích thước, vị trí) → **paint** (vẽ thành pixel) → **composite** (ghép các layer).
- **Sống và chết:** sau khi tải xong, trang đi qua các trạng thái của **Page Lifecycle** (active, passive, hidden, frozen, terminated, discarded), có thể được đưa vào **bfcache** khi người dùng rời đi.
- **Bên cạnh luồng chính:** Service Worker chặn request mạng, Web Worker gánh việc nặng, storage giữ dữ liệu, các tab nói chuyện qua BroadcastChannel.

```mermaid
flowchart TD
  NAV["Điều hướng: request HTML"] --> SW{"Có Service Worker kiểm soát scope?"}
  SW -->|"Có"| FE["SW nhận sự kiện fetch: cache hay mạng"]
  SW -->|"Không"| NET["Mạng: DNS, TCP, TLS, HTTP"]
  FE --> HTML["Nhận HTML theo luồng"]
  NET --> HTML
  HTML --> PARSE["Parser dựng DOM"]
  HTML --> PS["Preload scanner xin sớm CSS, JS, font"]
  PARSE --> CSS["CSSOM: chặn render"]
  PARSE --> JS["Script cổ điển: chặn parse, chờ CSS trước nó"]
  CSS --> RT["Render tree"]
  JS --> PARSE
  RT --> L["Layout"]
  L --> P["Paint"]
  P --> C["Composite: ghép layer, có thể trên GPU"]
  C --> LIFE["Trang sống: Page Lifecycle"]
  LIFE --> HID["hidden: lưu trạng thái, gửi analytics"]
  HID --> BF["Rời trang: bfcache hoặc hủy"]
```

Bản đồ chủ đề của trang này:

```mermaid
flowchart LR
  subgraph LOAD["Tải và vẽ"]
    A1["1. CRP, async, defer"]
    A2["2. Layout, paint, layer"]
    A3["3. Resource hints"]
  end
  subgraph INTER["Tương tác"]
    B1["4. DOM events"]
    B2["9. Observer APIs"]
  end
  subgraph DATA["Dữ liệu và luồng"]
    C1["5. Storage"]
    C2["6. Service Worker"]
    C3["7. Worker, SAB"]
    C4["8. Đa tab"]
  end
  subgraph NAVG["Điều hướng và vòng đời"]
    D1["10. History, bfcache"]
    D2["11. Page Lifecycle"]
  end
  LOAD --> INTER
  INTER --> DATA
  DATA --> NAVG
```

---

## 1. Critical rendering path và cách tải script

### Cốt lõi

**Critical rendering path** (đường dựng hình then chốt) là chuỗi bước từ byte HTML đầu tiên tới khung hình đầu tiên. Hai loại chặn phải tách bạch:

- **CSS chặn render, không chặn parse.** MDN viết: chờ CSS "không chặn việc parse hay tải HTML, nhưng chặn JavaScript", vì script hay đọc style đã tính của phần tử ([MDN, How browsers work](https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work)). Stylesheet có `media` không khớp (ví dụ `media="print"`) thì không chặn render lần đầu, nhưng vẫn được tải với ưu tiên thấp hơn ([web.dev, render-blocking CSS](https://web.dev/articles/critical-rendering-path/render-blocking-css)).
- **Script cổ điển chặn parse.** `<script src>` không `async`/`defer` làm parser dừng để tải và chạy. MDN nói rõ: script như vậy chặn **parse**, không phải **render**; chỉ script trong `<head>` mới có thể chặn render, và muốn chặn render có chủ đích thì dùng `blocking="render"` ([MDN, `<script>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script)).

Ba kiểu tải script, theo MDN `<script>` và [MDN DOMContentLoaded](https://developer.mozilla.org/en-US/docs/Web/API/Document/DOMContentLoaded_event):

| Kiểu | Tải | Chạy khi nào | Thứ tự | `DOMContentLoaded` |
|---|---|---|---|---|
| `<script src>` | chặn parse | ngay khi tải xong, sau CSS đã gặp | theo tài liệu | chờ |
| `defer` | song song với parse | sau khi parse xong | **theo thứ tự xuất hiện** | chờ (sự kiện xếp sau các script defer) |
| `async` | song song với parse | **ngay khi tải xong** | không đảm bảo | **không** chờ |
| `type="module"` | song song | mặc định như `defer` | theo tài liệu | chờ |
| `type="module" async` | song song, kèm toàn bộ phụ thuộc | ngay khi sẵn sàng | không đảm bảo | không chờ |

Hai chi tiết hay bị hỏi: `defer` **không có tác dụng** với script inline (không có `src`); và với module script thì `defer` vô nghĩa vì module đã defer sẵn ([MDN, `<script>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script)).

### Sơ đồ

```mermaid
sequenceDiagram
  participant P as HTML parser
  participant N as Mạng
  participant E as Thực thi JS
  Note over P,E: script cổ điển
  P->>N: gặp script src, dừng parse
  N-->>E: tải xong
  E-->>P: chạy xong mới parse tiếp
  Note over P,E: defer
  P->>N: tải song song, parse tiếp
  P->>P: parse xong
  E->>E: chạy các script defer theo thứ tự
  E->>P: rồi mới phát DOMContentLoaded
  Note over P,E: async
  P->>N: tải song song, parse tiếp
  N-->>E: tải xong lúc nào chạy lúc đó, có thể ngắt parse
```

Chọn kiểu tải:

```mermaid
flowchart TD
  S["Script mới"] --> Q1{"Cần chạy trước khi vẽ lần đầu?"}
  Q1 -->|"Có, rất nhỏ"| IN["Inline trong head, hoặc blocking render"]
  Q1 -->|"Không"| Q2{"Phụ thuộc DOM hay script khác theo thứ tự?"}
  Q2 -->|"Có"| D["defer hoặc type module"]
  Q2 -->|"Không, độc lập: analytics, quảng cáo"| AS["async"]
  D --> V["Kiểm: Lighthouse, mục render-blocking và Performance panel"]
  AS --> V
  IN --> V
```

### Tình huống thực chiến

Trang sản phẩm có FCP chậm trên mobile; HTML trả về nhanh nhưng màn hình trắng lâu.

1. **Đo:** Lighthouse hoặc PageSpeed Insights, xem gợi ý về tài nguyên chặn render. Tab Performance trong Chrome DevTools: tìm khoảng giữa lúc nhận HTML và First Contentful Paint, xem tài nguyên nào nằm trên đường găng. Tab Network bật throttling để thấy rõ thứ tự.
2. **Khoanh vùng:** thấy ba thứ: một file CSS lớn gộp cả style trang khác, một `<script src="vendor.js">` trong `<head>` không `defer`, một script A/B test đồng bộ.
3. **Sửa:**
   - `vendor.js` → `defer` (hoặc chuyển sang module).
   - Script A/B test: nếu buộc chạy trước khi vẽ để tránh nháy nội dung thì giữ nhưng đo chi phí; nếu không thì `async` 💭.
   - CSS: tách phần dùng cho in ra `media="print"`; style trang khác tách file riêng.
4. **Kiểm lại:** chạy lại Lighthouse cùng cấu hình throttling, so FCP/LCP; đảm bảo không có lỗi "biến chưa định nghĩa" do đổi thứ tự chạy.

```html
<head>
  <link rel="stylesheet" href="/app.css">
  <link rel="stylesheet" href="/print.css" media="print">  <!-- không chặn render lần đầu -->
  <script src="/vendor.js" defer></script>                 <!-- giữ thứ tự với app.js -->
  <script src="/app.js" defer></script>
  <script src="https://analytics.example/a.js" async></script>
</head>
```

### Câu hỏi hay gặp

**Q1. `async` và `defer` khác nhau thế nào? Khi nào dùng cái nào?**
Cả hai tải song song với parse. `defer` chạy sau khi parse xong, đúng thứ tự xuất hiện, trước `DOMContentLoaded`. `async` chạy ngay khi tải xong, không theo thứ tự, `DOMContentLoaded` không chờ. Script phụ thuộc nhau hoặc cần DOM đầy đủ thì `defer`; script độc lập như analytics thì `async`.
- *Hỏi dồn:* "Đặt `defer` lên `<script>` inline được không?" → Không có tác dụng; `defer` chỉ áp cho script có `src`. Muốn trì hoãn code inline thì dùng `type="module"` (module defer sẵn, kể cả inline) hoặc chuyển ra file.

**Q2. CSS có chặn parse HTML không?**
Không chặn parse, nhưng chặn render và chặn chạy script đứng sau nó: script cổ điển phải chờ stylesheet đã gặp tải xong, vì script có thể đọc style đã tính. Nên một file CSS chậm vẫn gián tiếp làm parser đứng nếu ngay sau nó có script đồng bộ.
- *Hỏi dồn:* "Vậy đặt script ở cuối `<body>` có còn ý nghĩa?" → Là cách cũ để không chặn parse phần trên; `defer` trong `<head>` đạt cùng mục tiêu mà script được bắt đầu tải sớm hơn 💭.

**Q3. Module script có gì khác script cổ điển khi tải?**
Mặc định defer, `async` áp được và khi đó tải cả cây phụ thuộc song song rồi chạy ngay khi sẵn sàng. Mỗi `import` là một request có thể nối đuôi nhau (waterfall), nên cây sâu cần `modulepreload` (mục 3).

### Bẫy và đánh đổi

- Bẫy: đặt mọi script `async` cho "nhanh". Script phụ thuộc nhau (thư viện rồi code dùng thư viện) sẽ chạy sai thứ tự theo tốc độ mạng.
- Bẫy: tin rằng `DOMContentLoaded` nghĩa là "trang đã có ảnh, CSS". Nó không chờ stylesheet, ảnh, iframe, script `async`; cần trang tải hết thì dùng `load` ([MDN DOMContentLoaded](https://developer.mozilla.org/en-US/docs/Web/API/Document/DOMContentLoaded_event)).
- Inline CSS quan trọng (critical CSS) bỏ được một vòng request, đổi lại HTML to hơn và không được cache riêng 💭.
- Script chèn động bằng `document.createElement('script')` muốn chặn render thì phải đặt `blocking = "render"` ([MDN, `<script>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script)).

### Đọc sâu

- [MDN: Populating the page: how browsers work](https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work)
- [MDN: `<script>` element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script)
- [web.dev: Render-blocking CSS](https://web.dev/articles/critical-rendering-path/render-blocking-css)

---

## 2. Layout, paint, composite: reflow, layout thrashing, layer

### Cốt lõi

Sau khi có render tree, trình duyệt chạy **style** (tính style cho từng phần tử), **layout** (tính kích thước, vị trí), **paint** (vẽ thành pixel), **composite** (ghép các layer theo đúng thứ tự). Lần tính layout đầu gọi là layout; các lần tính lại sau đó gọi là **reflow**. MDN ghi: một reflow kéo theo repaint và composite lại; và để cuộn, animation mượt thì mọi việc trên main thread (style, reflow, paint) phải dưới khoảng 16,67 ms mỗi khung ([MDN, How browsers work](https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work)).

Cái đắt nhất trong thực tế là **forced synchronous layout** (layout đồng bộ bị ép): ghi style rồi ngay sau đó đọc một giá trị hình học như `offsetWidth`, trình duyệt buộc phải áp thay đổi và tính layout ngay để trả lời. Làm việc đó lặp đi lặp lại trong vòng lặp là **layout thrashing**. Layout "gần như luôn" có phạm vi toàn tài liệu, nên DOM càng lớn càng đắt ([web.dev, avoid layout thrashing](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing)).

Tầng cuối là **compositing**. Chỉ hai thuộc tính có thể animate mà bỏ qua layout và paint: `transform` và `opacity` ([web.dev, compositor-only properties](https://web.dev/articles/stick-to-compositor-only-properties-and-manage-layer-count)). Phần tử được đưa lên layer riêng (bằng `will-change: transform`, hoặc `transform: translateZ(0)` cho trình duyệt cũ) thì compositor chỉ việc dịch layer. Nhưng mỗi layer tốn bộ nhớ và chi phí quản lý; MDN gọi `will-change` là **phương án cuối** để xử lý vấn đề hiệu năng đang có, không dùng để phòng xa, và nên bật/tắt bằng script quanh lúc thay đổi ([MDN will-change](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/will-change)).

Với trang dài, `content-visibility: auto` cho phép trình duyệt bỏ qua việc dựng hình (gồm layout và paint) phần nội dung chưa liên quan tới người dùng, trong khi nội dung vẫn nằm trong DOM, cây accessibility và vẫn tìm được bằng find-in-page. Đi kèm `contain-intrinsic-size: auto 500px` để giữ chỗ, tránh thanh cuộn nhảy. Tính năng là Baseline 2024 ([MDN content-visibility](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/content-visibility)).

### Sơ đồ

Mỗi loại thay đổi đi qua bao nhiêu bước:

```mermaid
flowchart LR
  JS["JS hoặc CSS đổi"] --> ST["Style"]
  ST --> LY["Layout"]
  LY --> PT["Paint"]
  PT --> CP["Composite"]
  G["width, top, font-size: đổi hình học"] -.->|"đi hết 4 bước"| ST
  C["color, background: chỉ đổi màu"] -.->|"bỏ qua layout"| PT
  T["transform, opacity trên layer riêng"] -.->|"chỉ composite"| CP
```

Layout thrashing so với gom đọc rồi ghi:

```mermaid
sequenceDiagram
  participant JS as Vòng lặp JS
  participant R as Rendering engine
  Note over JS,R: Đọc xen ghi trong vòng lặp
  JS->>R: ghi p1.style.width
  JS->>R: đọc box.offsetWidth
  R-->>JS: ép layout ngay rồi trả số
  JS->>R: ghi p2.style.width
  JS->>R: đọc box.offsetWidth
  R-->>JS: lại ép layout
  Note over JS,R: Gom: đọc 1 lần, ghi hàng loạt
  JS->>R: đọc box.offsetWidth 1 lần
  JS->>R: ghi p1 ... pN
  R->>R: layout 1 lần ở khung kế tiếp
```

### Tình huống thực chiến

Danh sách 2 000 dòng giật khi resize cửa sổ; INP của thao tác mở rộng hàng xấu.

1. **Đo:** tab Performance, ghi lúc thao tác. Chrome DevTools có insight **Forced reflow** chỉ ra hàm gây layout ép ([web.dev](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing)). Trong trace, các khối Layout tím nối đuôi nhau trong cùng một task là dấu hiệu thrashing. Ngoài production, Long Animation Frames API có trường `forcedStyleAndLayoutDuration` cho biết thời gian bị ép style/layout ở người dùng thật (cùng nguồn).
2. **Khoanh vùng:** tìm vòng lặp đọc `offsetWidth`, `getBoundingClientRect()`, `scrollTop`... sau khi ghi style.
3. **Sửa:** tách pha đọc và pha ghi; ghi gom lại trong `requestAnimationFrame` nếu cần đồng bộ với khung hình; animation đổi `top/left` sang `transform`; cân nhắc `content-visibility: auto` cho các khối ngoài màn hình.
4. **Kiểm lại:** không còn cảnh báo Forced reflow; số khối Layout mỗi thao tác giảm.

Repro (đã chạy, Chromium 159 headless, 2 000 thẻ `<p>`): đọc `box.offsetWidth` trong vòng lặp ghi `style.width` mất khoảng **1 176 ms**; đọc một lần rồi ghi hàng loạt mất khoảng **8 ms**. Con số chỉ để thấy bậc độ lớn.

```js
// Xấu: mỗi vòng ép layout
for (const p of ps) p.style.width = `${box.offsetWidth}px`;

// Tốt: đọc một lần, ghi hàng loạt
const w = box.offsetWidth;
for (const p of ps) p.style.width = `${w}px`;
```

### Câu hỏi hay gặp

**Q1. Reflow và repaint khác gì? Cái nào đắt hơn?**
Reflow là tính lại kích thước, vị trí; repaint là vẽ lại pixel. Reflow kéo theo repaint và composite, nên đắt hơn. Đổi màu nền chỉ cần repaint; đổi `width` cần cả hai; đổi `transform` trên layer riêng chỉ cần composite.
- *Hỏi dồn:* "Đọc `offsetHeight` có gây reflow không?" → Bản thân đọc không gây nếu layout đang sạch. Nó chỉ ép layout khi trước đó có thay đổi chưa được áp. Vì vậy vấn đề là **xen kẽ** đọc và ghi.

**Q2. Vì sao animate `transform` mượt hơn animate `left`?**
`left` đổi hình học nên mỗi khung phải layout và paint trên main thread. `transform` và `opacity` là hai thuộc tính compositor xử lý được mà không cần layout, paint; main thread bận thì animation vẫn chạy được trên compositor.
- *Hỏi dồn:* "Vậy gắn `will-change: transform` cho mọi thứ?" → Không. Mỗi layer tốn bộ nhớ; MDN cảnh báo lạm dụng làm trang chậm hơn. Chỉ dùng cho phần tử sắp animate, bật trước và tắt sau.

**Q3. `content-visibility: auto` khác lazy-render bằng JavaScript (virtualization) thế nào?**
`content-visibility` để DOM nguyên vẹn, chỉ bỏ qua layout và paint của khối ngoài màn hình; find-in-page, tab, accessibility vẫn hoạt động. Virtualization gỡ hẳn node khỏi DOM nên tiết kiệm cả bộ nhớ DOM và chi phí style, nhưng mất find-in-page và phải tự lo focus, accessibility. Danh sách vài nghìn dòng có thể thử `content-visibility` trước; hàng trăm nghìn dòng vẫn cần virtualization 💭.

### Bẫy và đánh đổi

- Bẫy: thư viện đo kích thước trong mỗi lần render component (đọc `getBoundingClientRect` trong vòng lặp map) gây thrashing ẩn; dùng `ResizeObserver` (mục 9) để nhận kích thước thay vì đọc chủ động 💭.
- Bẫy: `will-change` trong stylesheet cho cả trăm phần tử: trình duyệt giữ tối ưu lâu, tốn bộ nhớ; `will-change: opacity` còn tạo stacking context ngay từ đầu, có thể đổi `z-index` hiển thị ([MDN will-change](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/will-change)).
- Bẫy: quên `contain-intrinsic-size` khi dùng `content-visibility: auto`: khối chưa render có chiều cao bằng 0, thanh cuộn nhảy khi cuộn.
- `<video>`, `<canvas>`, phần tử có `opacity`, 3D transform, `will-change` có thể tạo layer ([MDN](https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work)); xem layer thật bằng panel Layers trong DevTools thay vì đoán.

### Đọc sâu

- [web.dev: Avoid large, complex layouts and layout thrashing](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing)
- [web.dev: Stick to compositor-only properties and manage layer count](https://web.dev/articles/stick-to-compositor-only-properties-and-manage-layer-count)
- [MDN: content-visibility](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/content-visibility)

---

## 3. Ưu tiên tải tài nguyên: preload, prefetch, preconnect, fetchpriority

### Cốt lõi

**Resource hint** (gợi ý tài nguyên) là cách nói với trình duyệt điều nó chưa tự biết sớm. Mỗi loại trả lời một câu hỏi khác:

| Gợi ý | Dùng cho | Ghi chú đã kiểm |
|---|---|---|
| `preload` | tài nguyên **trang hiện tại** cần sớm mà preload scanner không thấy (font trong CSS, ảnh nền LCP) | chỉ tải và cache, không chạy; cần `as` đúng để cache, CSP và header `Accept` đúng; `font` và `fetch` cần `crossorigin` ([MDN preload](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/preload)) |
| `modulepreload` | cây ES module | tải, parse, compile, đưa vào module map; phụ thuộc chỉ chắc được tải nếu tự liệt kê; Baseline rộng rãi từ 9/2023 ([MDN modulepreload](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/modulepreload)) |
| `prefetch` | tài nguyên cho **điều hướng tương lai** | ưu tiên thấp nhất, lưu HTTP cache; vô dụng khi khác top-level site do cache phân vùng; chưa Baseline ([MDN prefetch](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/prefetch)) |
| `preconnect` | origin khác sẽ dùng sớm | làm trước DNS + TCP + TLS; không có lợi cho cùng origin; chỉ dùng cho vài origin quan trọng nhất, còn lại `dns-prefetch` ([MDN preconnect](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/preconnect)) |
| `fetchpriority` | chỉnh ưu tiên tương đối | `high`, `low`, `auto`; là gợi ý, không phải lệnh ([web.dev, Fetch Priority](https://web.dev/articles/fetch-priority)) |
| Speculation Rules | prefetch hoặc **prerender** cả tài liệu, hợp MPA | chưa Baseline; prerender chạy cả JavaScript ([MDN Speculation Rules](https://developer.mozilla.org/en-US/docs/Web/API/Speculation_Rules_API)) |

`fetchpriority` có trên `<img>`, `<link>`, `<script>`, và trong `fetch()` dưới dạng tùy chọn `priority` ([MDN RequestInit](https://developer.mozilla.org/en-US/docs/Web/API/RequestInit)). web.dev liệt kê hỗ trợ từ Chrome 102, Firefox 132, Safari 17.2. Ứng dụng điển hình: `fetchpriority="high"` cho ảnh LCP, `low` cho ảnh carousel chưa hiện.

Nguyên tắc nền: mọi thứ được ưu tiên thì không còn gì được ưu tiên. Preload quá nhiều làm tài nguyên khác bị bỏ đói; MDN `modulepreload` cũng cảnh báo cân nhắc với các thao tác khác.

### Sơ đồ

```mermaid
flowchart TD
  Q["Tài nguyên cần tải sớm hơn"] --> A{"Dùng ở trang hiện tại?"}
  A -->|"Không, trang kế tiếp"| B{"Là cả tài liệu HTML?"}
  B -->|"Có"| SR["Speculation Rules: prefetch hoặc prerender"]
  B -->|"Không, subresource cùng site"| PF["link rel prefetch"]
  A -->|"Có"| C{"Preload scanner đã thấy trong HTML?"}
  C -->|"Có, chỉ sai ưu tiên"| FP["fetchpriority high hoặc low"]
  C -->|"Không: font trong CSS, ảnh nền, URL do JS tạo"| D{"Biết URL chính xác?"}
  D -->|"Có"| PL["link rel preload, as đúng, crossorigin nếu là font"]
  D -->|"Chỉ biết origin"| PC["preconnect, phần còn lại dns-prefetch"]
  C -->|"Là cây module"| MP["modulepreload từng module"]
```

### Tình huống thực chiến

LCP của trang chủ 3,8 s (số giả định của tình huống). Ảnh hero là `background-image` trong CSS, font tự host, có SDK chat từ origin bên thứ ba.

1. **Đo:** Lighthouse, mục LCP breakdown; tab Network xem cột Priority và Waterfall: ảnh hero chỉ bắt đầu tải sau khi CSS tải và parse xong, vì preload scanner không đọc được URL trong CSS.
2. **Khoanh vùng:** độ trễ tải tài nguyên LCP (resource load delay) lớn; font cũng tới muộn vì nằm trong CSS.
3. **Sửa:**

```html
<link rel="preload" href="/hero.avif" as="image" fetchpriority="high">
<link rel="preload" href="/fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preconnect" href="https://cdn.example">
<link rel="dns-prefetch" href="https://chat.vendor.example">
```

   Tốt hơn nữa: đổi ảnh hero thành `<img fetchpriority="high">` trong HTML để preload scanner tự thấy, không cần preload 💭.
4. **Kiểm lại:** Network cho thấy ảnh hero bắt đầu cùng lúc với CSS; so LCP trước và sau bằng cùng cấu hình.

### Câu hỏi hay gặp

**Q1. `preload` và `prefetch` khác gì?**
`preload` là tài nguyên trang **hiện tại** cần sớm, ưu tiên cao. `prefetch` là đoán cho điều hướng **sau**, ưu tiên thấp nhất, lưu trong HTTP cache. MDN nói trình duyệt cho prefetch ưu tiên thấp hơn preload vì "trang hiện tại quan trọng hơn trang kế tiếp".
- *Hỏi dồn:* "Prefetch trang của site khác có ích không?" → Gần như không: nhiều trình duyệt phân vùng HTTP cache theo top-level site, tài nguyên prefetch từ site A không dùng được khi đang ở site B. Với tài liệu HTML, MDN khuyên dùng Speculation Rules nơi hỗ trợ.

**Q2. Vì sao preload font phải có `crossorigin`, kể cả font cùng origin?**
Font được tải ở chế độ CORS ẩn danh. MDN ghi `crossorigin` phải khớp chế độ CORS và credentials của request thật, "kể cả khi không cross-origin". Thiếu nó, request preload không khớp request thật nên bản đã preload không được dùng lại, font có thể bị tải hai lần 💭.

**Q3. Khi nào dùng `fetchpriority` thay vì `preload`?**
Khi tài nguyên đã nằm trong HTML (preload scanner đã thấy) nhưng ưu tiên mặc định chưa đúng, ví dụ ảnh LCP. `preload` giải quyết bài toán "phát hiện muộn"; `fetchpriority` giải quyết "phát hiện đúng lúc nhưng xếp sai hàng". Hai thứ kết hợp được: preload ảnh nền kèm `fetchpriority="high"`.
- *Hỏi dồn:* "`loading="lazy"` cho ảnh carousel là đủ chưa?" → web.dev lưu ý lazy một mình có thể chưa ngăn ảnh được nâng ưu tiên; đặt thêm `fetchpriority="low"` cho ảnh chưa hiện.

**Q4. Prerender bằng Speculation Rules có rủi ro gì?**
Trang prerender chạy toàn bộ JavaScript trong tab ẩn: analytics, impression quảng cáo có thể bị tính trước khi người dùng xem. Dùng `document.prerendering` và sự kiện `prerenderingchange` để hoãn; không prerender URL có tác dụng phụ như đăng xuất, thêm giỏ hàng ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Speculation_Rules_API)).

### Bẫy và đánh đổi

- Bẫy: preload thiếu `as` hoặc `as` sai: mất lợi ích về cache, CSP, header `Accept` ([MDN preload](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/preload)).
- Bẫy: preload tài nguyên không thật sự cần sớm: chiếm băng thông của tài nguyên quan trọng hơn 💭.
- Bẫy: `preconnect` tới cả chục origin: MDN nói có thể phản tác dụng.
- `fetchpriority` là gợi ý: CDN có thể không tôn trọng ưu tiên HTTP/2, HTTP/3 ([web.dev](https://web.dev/articles/fetch-priority)).
- Preload responsive: `<link rel="preload" as="image" media="(width <= 600px)">` để không tải ảnh sai kích thước.
- Prerender tốn bộ nhớ và mạng xấp xỉ một iframe; đoán sai là lãng phí.

### Đọc sâu

- [MDN: rel=preload](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/preload)
- [web.dev: Optimize resource loading with the Fetch Priority API](https://web.dev/articles/fetch-priority)
- [MDN: Speculation Rules API](https://developer.mozilla.org/en-US/docs/Web/API/Speculation_Rules_API)

---

## 4. DOM events: capture, bubble, delegation, passive

### Cốt lõi

Một sự kiện DOM đi ba pha: **capture** (từ `window` xuống tới cha của target), **target**, rồi **bubble** (nổi ngược lên). Listener mặc định nghe ở pha bubble; `{ capture: true }` để nghe ở pha capture. Repro (đã chạy, Chromium 159) với listener ở `window`, `#outer`, `button`, `document`:

```
window-capture > outer-capture > btn-capture-listener > btn-bubble-listener > outer-bubble > document-bubble
```

Chú ý: tại chính target, listener capture chạy **trước** listener bubble dù được đăng ký **sau**. Đây là hành vi hiện tại của Chromium; tài liệu cũ hay nói "ở target chạy theo thứ tự đăng ký", không còn đúng ở bản Chromium đã chạy thử.

**Event delegation** (ủy quyền sự kiện): gắn một listener ở phần tử cha, dùng `event.target.closest(selector)` để biết phần tử con nào được tác động. Lợi: ít listener, tự áp cho phần tử thêm sau. Giới hạn: chỉ dùng được với sự kiện có bubble. `focus`/`blur` không bubble; `focusin`/`focusout` thì có (đã chạy: listener `focus`, `blur` ở cha không nhận gì, `focusin`, `focusout` thì nhận).

`stopPropagation()` chặn sự kiện đi tiếp sang phần tử khác nhưng các listener còn lại **trên cùng phần tử** vẫn chạy; `stopImmediatePropagation()` chặn cả chúng (đã chạy: `L1 L2` so với chỉ `M1`).

**Passive listener:** `{ passive: true }` hứa listener không gọi `preventDefault()`, để trình duyệt bắt đầu hành vi mặc định (cuộn) ngay mà không phải chờ listener chạy xong. Theo đặc tả, `passive` mặc định là `true` với `wheel`, `mousewheel`, `touchstart`, `touchmove` khi gắn trên `Window`, `Document`, `document.documentElement`, `document.body`; nơi khác mặc định `false`. Gọi `preventDefault()` trong listener passive thì không có tác dụng, có thể kèm cảnh báo console ([MDN addEventListener](https://developer.mozilla.org/en-US/docs/Web/API/EventTarget/addEventListener)). Repro (đã chạy): `wheel` trên `window` gọi `preventDefault()` → `defaultPrevented === false`; cùng việc đó trên một `div` → `true`.

Các tùy chọn khác đáng nói: `once` (tự gỡ sau lần chạy đầu), `signal` (gỡ khi `AbortController.abort()`), và việc thêm **cùng một tham chiếu hàm** hai lần chỉ đăng ký một lần, còn hàm ẩn danh mỗi lần là một listener mới (cùng nguồn).

### Sơ đồ

```mermaid
sequenceDiagram
  participant W as window
  participant D as document
  participant O as div outer
  participant B as button target
  Note over W,B: Pha capture: đi xuống
  W->>D: capture
  D->>O: capture
  O->>B: tới target
  Note over B: Pha target: capture listener trước, bubble listener sau
  Note over W,B: Pha bubble: đi lên
  B->>O: bubble
  O->>D: bubble
  D->>W: bubble
```

Delegation cho danh sách động:

```mermaid
flowchart TD
  CL["Click vào icon bên trong nút Xóa của dòng 37"] --> BU["Sự kiện bubble lên ul"]
  BU --> L["Listener duy nhất ở ul"]
  L --> CO{"event.target.closest('button[data-action]')"}
  CO -->|"null"| IG["Bỏ qua"]
  CO -->|"tìm thấy"| IN{"Nút nằm trong ul này?"}
  IN -->|"Có"| ACT["Đọc data-action và data-id, xử lý"]
  IN -->|"Không"| IG
```

### Tình huống thực chiến

Trang feed cuộn giật trên điện thoại tầm trung; Lighthouse có cảnh báo về listener không passive.

1. **Đo:** tab Performance khi cuộn (bật CPU throttling): thấy các task `touchmove` trên main thread trước khi khung cuộn được vẽ.
2. **Khoanh vùng:** một thư viện carousel gắn `touchstart`/`touchmove` vào chính phần tử carousel (không phải `window`/`document`), nên mặc định không passive. Ngoài ra code analytics gắn `wheel` trên một `div` bọc toàn trang.
3. **Sửa:** listener nào không cần chặn cuộn thì thêm `{ passive: true }`. Carousel cần chặn cuộn ngang thì dùng CSS `touch-action: pan-y` để khai báo trước cho trình duyệt, thay vì `preventDefault()` trong JS 💭.
4. **Kiểm lại:** console không còn cảnh báo về `preventDefault` trong listener passive hay listener chặn cuộn; trace cuộn không còn task chặn trước khung cuộn.

```js
const ac = new AbortController();
list.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn || !list.contains(btn)) return;
  handle(btn.dataset.action, btn.closest('li').dataset.id);
}, { signal: ac.signal });
el.addEventListener('touchmove', onMove, { passive: true, signal: ac.signal });
// khi component unmount
ac.abort(); // gỡ mọi listener gắn với signal này
```

### Câu hỏi hay gặp

**Q1. Vì sao dùng `closest()` mà không dùng thẳng `event.target`?**
`target` là phần tử sâu nhất được click, có thể là `<svg>` hay `<span>` bên trong nút. `closest()` đi ngược lên tìm phần tử khớp selector. Kiểm thêm `list.contains(btn)` để không bắt nhầm phần tử khớp nằm ngoài vùng ủy quyền.
- *Hỏi dồn:* "Delegation qua Shadow DOM thì sao?" → Khi sự kiện ra khỏi shadow root, `target` bị đổi thành host (đã chạy: click nút trong shadow root mở, listener ở `document` thấy `target` là phần tử host). Dùng `event.composedPath()` để thấy đường đi thật; với shadow root `mode: "closed"`, path không chứa các node bên trong ([MDN composedPath](https://developer.mozilla.org/en-US/docs/Web/API/Event/composedPath)).

**Q2. `passive: true` để làm gì? Vì sao trình duyệt mặc định passive cho một số sự kiện?**
Nếu listener có thể gọi `preventDefault()`, trình duyệt phải chờ nó chạy xong mới biết có được cuộn không. Passive bỏ được lần chờ đó. Mặc định `true` cho `wheel`/`touchstart`/`touchmove` trên window, document, html, body vì đó là chỗ thư viện hay gắn mà không có ý chặn cuộn.
- *Hỏi dồn:* "Tôi cần chặn cuộn trong modal thì sao?" → Gắn listener vào phần tử cụ thể với `passive: false` tường minh, hoặc khóa cuộn bằng CSS (`overflow: hidden` ở body, `overscroll-behavior: contain` cho vùng cuộn) 💭.

**Q3. Đoán output (đã chạy):** listener 1 trên `span` gọi `stopPropagation()`, listener 2 trên cùng `span`, listener ở cha.
Đáp án: `L1 L2`, cha không nhận. Nếu listener 1 gọi `stopImmediatePropagation()` thì chỉ `L1`.

### Bẫy và đánh đổi

- Bẫy: `removeEventListener` với một arrow function viết lại: là hàm khác, không gỡ được. Dùng tham chiếu đã lưu hoặc `signal`.
- Bẫy: `removeEventListener(type, fn)` không gỡ được listener đã thêm với `capture: true` nếu khi gỡ không truyền `capture: true` (đã chạy: listener vẫn chạy sau khi gỡ).
- Bẫy: `stopPropagation()` ở component con để "chặn đóng dropdown" làm vỡ mọi delegation và analytics ở tầng trên. Ưu tiên kiểm `event.composedPath().includes(el)` ở listener ngoài 💭.
- Delegation một listener ở gốc cho mọi thứ: ít listener, nhưng mỗi click phải chạy logic định tuyến; listener trực tiếp dễ đọc hơn khi số phần tử nhỏ 💭.
- `mouseenter`/`mouseleave` không bubble (đã chạy: `new MouseEvent('mouseenter').bubbles === false`); cần delegation thì dùng `mouseover`/`mouseout` hoặc `pointerover`/`pointerout` 💭.

### Đọc sâu

- [MDN: EventTarget.addEventListener()](https://developer.mozilla.org/en-US/docs/Web/API/EventTarget/addEventListener)
- [MDN: Event.composedPath()](https://developer.mozilla.org/en-US/docs/Web/API/Event/composedPath)
- [DOM Standard: Dispatching events](https://dom.spec.whatwg.org/#dispatching-events)

---

## 5. Lưu trữ phía client: cookie, Web Storage, IndexedDB, Cache API, quota

### Cốt lõi

Mỗi kho có một vai trò; chọn sai là nguồn của cả lỗi bảo mật lẫn lỗi hiệu năng:

| Kho | Đặc điểm chính | Dùng cho |
|---|---|---|
| Cookie | gửi kèm request HTTP; `HttpOnly` thì JS không đọc được | phiên đăng nhập, thứ server cần đọc |
| `localStorage` | **đồng bộ**, chỉ chuỗi, giới hạn khoảng 5 MiB mỗi origin, sống mãi tới khi xóa | cờ nhỏ, tùy chọn giao diện |
| `sessionStorage` | như trên nhưng theo từng tab, mất khi đóng tab | trạng thái tạm theo tab |
| IndexedDB | bất đồng bộ, có transaction, lưu object qua structured clone, dung lượng lớn | dữ liệu offline, cache dữ liệu có cấu trúc |
| Cache API | cặp `Request`/`Response`, dùng trong window và worker | asset và response cho Service Worker |

Nguồn: [MDN Storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) (Web Storage: 5 MiB local + 5 MiB session mỗi origin, quá thì ném `QuotaExceededError`), [MDN Cache](https://developer.mozilla.org/en-US/docs/Web/API/Cache).

**Cookie ở mức senior** là nói được các thuộc tính ([MDN Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)):

- `HttpOnly`: JS không đọc được qua `document.cookie`, nhưng cookie **vẫn được gửi** cùng `fetch()`. Giảm thiệt hại của XSS (không đánh cắp được token), không chặn được XSS gửi request thay người dùng.
- `SameSite=Strict` chỉ gửi trong request cùng site; `Lax` gửi thêm cho điều hướng top-level bằng phương thức an toàn; `None` gửi mọi nơi và **bắt buộc kèm `Secure`**. MDN viết "một số trình duyệt" dùng `Lax` làm mặc định khi không khai báo, nên đừng dựa vào mặc định.
- `Partitioned` (CHIPS): cookie được khóa kép theo origin đặt nó **và** top-level site đang xem, bắt buộc `Secure`. Dùng cho widget nhúng (chat, bản đồ) cần trạng thái mà không theo dõi chéo site. MDN ghi Baseline 2025, trên mọi trình duyệt chính từ tháng 12/2025 ([MDN Partitioned cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Privacy_sandbox/Partitioned_cookies)).
- Tiền tố `__Host-`: bắt buộc `Secure`, không có `Domain`, `Path=/`. Bỏ `Domain` thì cookie là host-only, không gửi cho subdomain. Có cả `Max-Age` và `Expires` thì `Max-Age` thắng.

**Quota và eviction** ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)):

- Chromium: mỗi origin tới 60% tổng dung lượng đĩa. Firefox chế độ best-effort: nhỏ hơn giữa 10% đĩa và 10 GiB (group limit); persistent tới 50% đĩa. Safari (ứng dụng trình duyệt): khoảng 60% đĩa mỗi origin.
- Mặc định là **best-effort**: khi đĩa đầy, trình duyệt xóa theo LRU từng origin, và xóa **toàn bộ** dữ liệu của origin cùng lúc, không xóa từng phần. `navigator.storage.persist()` xin chế độ persistent (chỉ bị xóa khi người dùng chủ động); Firefox hỏi người dùng, Chromium và Safari tự quyết theo mức tương tác.
- Safari, khi bật chống theo dõi chéo site: origin không có tương tác người dùng trong 7 ngày dùng trình duyệt thì dữ liệu do script tạo bị xóa; cookie do server đặt được miễn.
- `navigator.storage.estimate()` chỉ trả số **ước lượng**.

### Sơ đồ

```mermaid
flowchart TD
  Q["Cần lưu dữ liệu ở client"] --> S{"Server cần đọc trong mỗi request?"}
  S -->|"Có: phiên đăng nhập"| CK["Cookie: HttpOnly, Secure, SameSite, tiền tố __Host-"]
  S -->|"Không"| SZ{"Nhỏ, kiểu chuỗi, đọc lúc khởi động?"}
  SZ -->|"Có, theo tab"| SS["sessionStorage"]
  SZ -->|"Có, lâu dài"| LS["localStorage, bọc try catch QuotaExceededError"]
  SZ -->|"Không: lớn, có cấu trúc, cần truy vấn"| IDB["IndexedDB"]
  Q --> R{"Là Request và Response HTTP?"}
  R -->|"Có"| CA["Cache API, tự đặt phiên bản và tự dọn"]
  IDB --> P["Quan trọng: navigator.storage.persist"]
  CA --> P
```

Vòng đời transaction IndexedDB:

```mermaid
stateDiagram-v2
  [*] --> Active: db.transaction
  Active --> Active: gửi request mới trong callback
  Active --> Inactive: quay về event loop mà không có request chờ
  Inactive --> Committed: không còn request chờ
  Inactive --> Error: gọi put hoặc get lúc này
  Error --> [*]: TransactionInactiveError
  Committed --> [*]: sự kiện complete
```

### Tình huống thực chiến

Người dùng báo bản nháp soạn offline "tự mất" trên iPhone sau vài ngày không mở app; trên desktop đôi khi mất sau khi đĩa gần đầy.

1. **Đo:** gửi về telemetry `await navigator.storage.estimate()` và `await navigator.storage.persisted()` lúc khởi động; ghi lại lần mở app gần nhất. Trên desktop, Application > Storage trong DevTools xem usage và quota.
2. **Khoanh vùng:** máy mất dữ liệu đều có `persisted() === false`. Trên Safari khớp quy tắc xóa sau 7 ngày không tương tác; trên desktop khớp eviction LRU khi đĩa đầy.
3. **Sửa:** sau khi người dùng tạo bản nháp đầu tiên, gọi `navigator.storage.persist()`; đồng bộ bản nháp lên server khi có mạng thay vì coi client là nơi lưu cuối cùng; bọc mọi lệnh ghi bằng `try/catch` cho `QuotaExceededError` và báo người dùng 💭.
4. **Kiểm lại:** theo dõi tỉ lệ `persisted` trong telemetry; test nhánh `QuotaExceededError` bằng cách giả lỗi ở lớp lưu trữ 💭.

Repro (đã chạy, Chromium 159): mở transaction IndexedDB, `put` một lần, `await` một `setTimeout` 10 ms, rồi `put` lần nữa → `TransactionInactiveError`. Cũng trong lần chạy này, `await navigator.storage.persisted()` trả `false` khi chưa xin.

```js
// Bẫy: await thứ không phải IndexedDB giữa chừng transaction
const tx = db.transaction('drafts', 'readwrite');
const store = tx.objectStore('drafts');
store.put(draft, id);
await fetch('/sync');        // quay về event loop, transaction tự commit
store.put(meta, 'meta');     // TransactionInactiveError
```

### Câu hỏi hay gặp

**Q1. Lưu access token ở đâu: `localStorage` hay cookie `HttpOnly`?**
`localStorage` đọc được bằng mọi script trên origin, XSS là lấy được token mang đi dùng nơi khác. Cookie `HttpOnly; Secure; SameSite=Lax` (hoặc `Strict`) thì script không đọc được; đổi lại phải lo CSRF cho các request thay đổi dữ liệu (SameSite là một lớp, cộng thêm token chống CSRF hoặc kiểm `Origin`) 💭.
- *Hỏi dồn:* "Vậy `HttpOnly` chặn được XSS?" → Không. Nó chỉ chặn đọc cookie. XSS vẫn gửi request kèm cookie thay người dùng được, vì cookie `HttpOnly` vẫn đi cùng `fetch()`.

**Q2. `localStorage` có vấn đề hiệu năng gì?**
API đồng bộ: mỗi lần đọc, ghi chạy trên main thread. Đọc `JSON.parse` một object vài MB lúc khởi động là một long task. Dữ liệu lớn chuyển sang IndexedDB (bất đồng bộ) 💭. Ngoài ra chỉ lưu chuỗi và giới hạn khoảng 5 MiB mỗi origin.

**Q3. Cache API có tôn trọng `Cache-Control` không?**
Không. MDN: Cache API "không tôn trọng header HTTP caching", mục không tự hết hạn, bạn tự xóa. Repro (đã chạy): `cache.put('/y', new Response('cached', { headers: { 'Cache-Control': 'no-store' } }))` rồi `match` vẫn trả `'cached'`; `put` một `Request` POST bị từ chối với `TypeError`.
- *Hỏi dồn:* "Vậy dọn cache thế nào?" → Đặt tên theo phiên bản (`static-v7`), trong sự kiện `activate` của Service Worker xóa mọi cache không thuộc danh sách hiện hành (ví dụ trong trang MDN Cache).

**Q4. Khi nào cookie `Partitioned` cần thiết?**
Khi bạn là bên thứ ba nhúng vào site khác (widget chat, bản đồ, CMS headless) và cần giữ trạng thái trong khi trình duyệt chặn hoặc hạn chế cookie bên thứ ba. Cookie được tách theo top-level site, nên widget trên `a.example` và `b.example` có hai hũ cookie riêng, không theo dõi chéo được.

### Bẫy và đánh đổi

- Bẫy: `SameSite=None` mà quên `Secure`: cookie bị từ chối.
- Bẫy: đặt `Domain=example.com` "cho chắc": cookie lộ sang mọi subdomain, kể cả subdomain do bên khác vận hành. Mặc định host-only an toàn hơn; `__Host-` khóa luôn điều đó.
- Bẫy: thiếu `onversionchange` để đóng kết nối IndexedDB cũ: tab mới mở với version cao hơn bị `blocked`, nâng cấp schema treo tới khi người dùng đóng tab cũ ([MDN Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)).
- Bẫy: coi IndexedDB là nơi lưu vĩnh viễn. Best-effort có thể bị xóa toàn bộ theo origin.
- Ở chế độ duyệt riêng tư, quota có thể khác và dữ liệu thường bị xóa khi kết thúc phiên.
- Bọc IndexedDB bằng thư viện nhỏ (ví dụ `idb`) dễ đọc hơn, nhưng quy tắc transaction tự commit vẫn áp dụng 💭.

### Đọc sâu

- [MDN: Storage quotas and eviction criteria](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- [MDN: Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)
- [MDN: Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)

---

## 6. Service Worker: vòng đời, chiến lược cache, cập nhật

### Cốt lõi

**Service Worker** (SW) là một worker đứng giữa trang và mạng, nhận sự kiện `fetch` cho mọi request trong **scope** (phạm vi URL) của nó. Chỉ chạy trong secure context (HTTPS hoặc `localhost`). Scope mặc định là thư mục chứa file SW; muốn rộng hơn thì server phải gửi header `Service-Worker-Allowed` khi trả file SW, nếu không đăng ký thất bại ([MDN register](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register)).

Vòng đời là phần hay hỏi nhất ([web.dev, Service worker lifecycle](https://web.dev/articles/service-worker-lifecycle)):

- SW đầu tiên **không kiểm soát** trang đã đăng ký nó; trang phải tải lại (hoặc SW gọi `clients.claim()`).
- Bản mới cài xong thì **chờ** (waiting) cho tới khi không còn client nào do bản cũ kiểm soát. **Tải lại trang không đủ**, vì điều hướng chồng lên nhau; phải đóng hoặc rời mọi tab đang dùng bản cũ.
- `skipWaiting()` cho bản mới đá bản cũ và kích hoạt ngay, đổi lại một trang có thể có request do bản cũ phục vụ trước và bản mới phục vụ sau.
- Trình duyệt kiểm tra cập nhật khi điều hướng tới trang trong scope và khi có sự kiện chức năng (`push`, `sync`), trừ khi đã kiểm trong 24 giờ trước. Bản mới được nhận nếu script khác byte. Mặc định HTTP cache bị bỏ qua cho file SW chính (theo `updateViaCache`, giá trị `'imports'`: file chính luôn lấy từ mạng, file import vẫn theo HTTP cache) ([MDN register](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register)).

**Chiến lược cache** ([Workbox, caching strategies](https://developer.chrome.com/docs/workbox/caching-strategies-overview)):

| Chiến lược | Hành vi | Hợp với |
|---|---|---|
| Cache only | chỉ cache, phải precache | asset biết trước, cập nhật cùng SW |
| Network only | chỉ mạng | thứ phải mới tuyệt đối; offline thì hỏng |
| Cache first | cache, trượt thì mạng rồi lưu | asset tĩnh có hash trong tên |
| Network first | mạng, lỗi thì bản cache mới nhất | HTML, API |
| Stale-while-revalidate | trả cache ngay, cập nhật nền cho lần sau | thứ cần khá mới nhưng không cần tuyệt đối (avatar) |

**Navigation preload** giải quyết chi phí khởi động SW: khi SW đang ngủ, request điều hướng phải chờ SW thức dậy. Bật `registration.navigationPreload.enable()` trong `activate`, rồi dùng `event.preloadResponse` trong `fetch`; request preload có header `Service-Worker-Navigation-Preload: true`. Nếu bật mà vẫn tự `fetch(event.request)`, điều hướng bị gửi hai lần ([web.dev, navigation preload](https://web.dev/blog/navigation-preload)).

### Sơ đồ

```mermaid
stateDiagram-v2
  [*] --> Installing: register hoặc phát hiện script khác byte
  Installing --> Installed: install xong, precache thành công
  Installing --> Redundant: install lỗi
  Installed --> Activating: không còn client của bản cũ, hoặc skipWaiting
  Installed --> Installed: chờ, tải lại trang chưa đủ
  Activating --> Activated: activate xong, dọn cache cũ
  Activated --> Redundant: bị bản mới thay thế
  Redundant --> [*]
```

Luồng cập nhật có hỏi người dùng:

```mermaid
sequenceDiagram
  participant P as Trang
  participant B as Trình duyệt
  participant N as SW mới
  participant O as SW cũ
  P->>B: điều hướng hoặc gọi registration.update
  B->>N: tải sw.js, khác byte, install
  N-->>B: installed, trạng thái waiting
  B-->>P: registration.waiting có giá trị
  P->>P: hiện thông báo có bản mới
  P->>N: postMessage SKIP_WAITING khi người dùng bấm
  N->>N: self.skipWaiting
  N-->>O: thay thế, O thành redundant
  B-->>P: sự kiện controllerchange
  P->>P: location.reload một lần
```

### Tình huống thực chiến

Sau deploy, một số người dùng vẫn thấy giao diện cũ nhiều ngày; số khác gặp lỗi tải chunk JS.

1. **Đo:** DevTools > Application > Service Workers xem có SW ở trạng thái "waiting to activate"; log phiên bản SW và phiên bản bundle vào telemetry.
2. **Khoanh vùng:** SW dùng cache first cho cả HTML; người dùng giữ tab mở liên tục nên bản mới mãi ở trạng thái waiting. Ở nhóm khác, đã thêm `skipWaiting()` nhưng HTML cũ đang chạy xin chunk cũ mà cache mới đã xóa.
3. **Sửa:**
   - HTML dùng network first; asset có hash dùng cache first.
   - Không tự `skipWaiting()`; hiện banner "Có bản mới", bấm thì gửi message để SW `skipWaiting()`, nghe `controllerchange` để reload một lần 💭.
   - Giữ asset của bản trước thêm một thời gian khi dọn cache 💭.
   - Gọi `registration.update()` định kỳ (web.dev gợi ý ví dụ mỗi giờ) cho phiên dài.
4. **Kiểm lại:** Playwright test: cài bản 1, deploy bản 2, kiểm banner xuất hiện, bấm, trang chạy bản 2 mà không lỗi chunk.

```js
// sw.js
self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
  const keep = new Set(['static-v8', 'pages-v8']);
  for (const k of await caches.keys()) if (!keep.has(k)) await caches.delete(k);
})()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith((async () => {
    try { return (await e.preloadResponse) || (await fetch(e.request)); }
    catch { return (await caches.match(e.request)) || caches.match('/offline.html'); }
  })());
});

// trang
let reloaded = false;
navigator.serviceWorker.addEventListener('controllerchange', () => {
  if (!reloaded) { reloaded = true; location.reload(); }
});
```

### Câu hỏi hay gặp

**Q1. Vì sao deploy SW mới mà người dùng vẫn chạy bản cũ dù đã F5?**
Bản mới vào trạng thái waiting và chỉ kích hoạt khi không còn client của bản cũ. Tải lại một tab không đủ vì trang mới được tạo trước khi trang cũ đóng. Cần đóng hết tab, hoặc dùng `skipWaiting()` có kiểm soát.
- *Hỏi dồn:* "Sao không luôn `skipWaiting()` + `clients.claim()`?" → Trang đang chạy code bản cũ sẽ được SW mới phục vụ: chunk cũ không còn trong cache mới, API format mới. Chỉ an toàn khi bản cũ và mới tương thích, hoặc khi reload ngay sau đó.

**Q2. HTML nên dùng chiến lược nào?**
Thường là network first (có timeout) với fallback cache hoặc trang offline: người dùng có mạng luôn nhận bản mới, mất mạng vẫn có nội dung. Cache first cho HTML làm người dùng kẹt bản cũ tới khi SW cập nhật.
- *Hỏi dồn:* "Network first làm chậm khi mạng yếu?" → Có. Thêm timeout ngắn rồi trả cache, hoặc dùng stale-while-revalidate nếu chấp nhận người dùng thấy bản cũ một lần 💭.

**Q3. Đặt `sw.js` trong `/static/js/` được không?**
Scope mặc định là `/static/js/`, nên không kiểm soát được `/`. Muốn scope `/` thì server phải gửi `Service-Worker-Allowed: /` khi trả `sw.js`; nếu không, `register` với `{ scope: '/' }` thất bại. Thường đặt `sw.js` ở gốc cho đơn giản.

**Q4. Cache HTTP cho chính `sw.js` có làm chậm cập nhật?**
Với mặc định `updateViaCache: 'imports'`, file SW chính luôn được lấy từ mạng khi kiểm cập nhật; chỉ các file `importScripts()` vẫn theo HTTP cache. Đặt `'none'` nếu muốn cả file import cũng luôn lấy từ mạng.

### Bẫy và đánh đổi

- Bẫy: đổi URL của SW (`sw-v2.js`) để "ép cập nhật": web.dev khuyên không đổi URL SW.
- Bẫy: precache quá nhiều trong `install`: promise trong `waitUntil` reject thì lần cài thất bại và trình duyệt bỏ SW đó ([web.dev](https://web.dev/articles/service-worker-lifecycle)); một file lỗi là hỏng cả lần cài, chưa kể tốn băng thông người dùng ngay lần đầu.
- Bẫy: cache response lỗi (404, 500) hoặc response opaque không kiểm được trạng thái 💭.
- Bẫy: bật navigation preload mà không dùng `preloadResponse`: request điều hướng bị gửi hai lần.
- SW là nguồn lỗi khó gỡ nhất trong production; luôn có đường thoát: một bản SW "tự hủy" (`registration.unregister()` và xóa cache) sẵn sàng deploy 💭.
- Workbox giảm code mẫu và lỗi, đổi lại thêm phụ thuộc và lớp trừu tượng cần hiểu khi gỡ lỗi 💭.

### Đọc sâu

- [web.dev: The service worker lifecycle](https://web.dev/articles/service-worker-lifecycle)
- [Chrome for Developers: Workbox caching strategies](https://developer.chrome.com/docs/workbox/caching-strategies-overview)
- [web.dev: Speed up service worker with navigation preloads](https://web.dev/blog/navigation-preload)

---

## 7. Web Workers, SharedArrayBuffer và cross-origin isolation

### Cốt lõi

Phần "khi nào dùng worker, chi phí structured clone, transferable" đã có ở [trang JS runtime, mục 1](js-runtime.md#1-event-loop-trình-duyệt-microtask-long-task-rendering). Ở đây tập trung vào ba loại worker và bộ nhớ chia sẻ.

- **Dedicated Worker:** một trang một worker, giao tiếp `postMessage`.
- **SharedWorker:** một worker dùng chung cho nhiều tab, iframe cùng origin; mỗi trang kết nối qua một `MessagePort` riêng nhận trong sự kiện `connect`. MDN ghi Baseline 2026, chạy trên các trình duyệt chính từ tháng 5/2026 ([MDN SharedWorker](https://developer.mozilla.org/en-US/docs/Web/API/SharedWorker)).
- **Service Worker:** proxy mạng (mục 6), không phải chỗ để tính toán nặng.

**SharedArrayBuffer** (SAB) cho nhiều luồng đọc, ghi **cùng một vùng nhớ**: khi gửi qua `postMessage`, mỗi bên có một đối tượng SAB riêng nhưng trỏ tới cùng khối dữ liệu ([MDN SharedArrayBuffer](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer)). Đồng bộ bằng `Atomics`. `Atomics.wait()` chặn luồng nên **không dùng được trên main thread** (ném `TypeError`); main thread dùng `Atomics.waitAsync()` ([MDN Atomics.wait](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Atomics/wait)).

Vì Spectre, SAB chỉ có khi trang **cross-origin isolated** (cách ly khác origin), cần hai header trên tài liệu ([web.dev, COOP và COEP](https://web.dev/articles/coop-coep)):

- `Cross-Origin-Opener-Policy: same-origin`: tách cửa sổ mở ra sang nhóm ngữ cảnh riêng; mất `window.opener` giữa trang và popup khác origin.
- `Cross-Origin-Embedder-Policy: require-corp` (chỉ nạp tài nguyên `no-cors` khác origin nếu nó có header `Cross-Origin-Resource-Policy` cho phép) hoặc `credentialless` (nạp được không cần CORP nhưng request không mang cookie) ([MDN COEP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy)).

Thiếu header thì constructor `SharedArrayBuffer` bị ẩn khỏi global và `postMessage` một SAB sẽ ném lỗi. Repro (đã chạy, Chromium 159): trang thường có `crossOriginIsolated === false`, `typeof SharedArrayBuffer === 'undefined'`; cùng trang với COOP `same-origin` + COEP `require-corp` thì `true` và `'function'`. Cách ly cũng mở khóa `performance.measureUserAgentSpecificMemory()` và độ phân giải `performance.now()` cao hơn (web.dev).

### Sơ đồ

```mermaid
flowchart TD
  NEED["Cần SharedArrayBuffer: WASM threads, ffmpeg.wasm, cờ hủy giữa luồng"] --> H["Đặt COOP same-origin và COEP"]
  H --> RO["Bước 1: COEP Report-Only, thu báo cáo"]
  RO --> FIX{"Tài nguyên khác origin bị chặn?"}
  FIX -->|"CDN của mình"| CORP["Thêm Cross-Origin-Resource-Policy"]
  FIX -->|"Bên thứ ba hỗ trợ CORS"| CO["Thêm thuộc tính crossorigin"]
  FIX -->|"Bên thứ ba không hợp tác"| CL["Cân nhắc COEP credentialless"]
  FIX -->|"Popup OAuth cần opener"| POP["Tách luồng đăng nhập sang trang không cách ly"]
  CORP --> EN["Bước 2: bật COEP thật"]
  CO --> EN
  CL --> EN
  POP --> EN
  EN --> CHK["Kiểm self.crossOriginIsolated === true"]
```

```mermaid
sequenceDiagram
  participant M as Main thread
  participant W as Worker
  participant S as Vùng nhớ SAB
  M->>W: postMessage SAB, không sao chép dữ liệu
  W->>S: ghi kết quả từng phần
  W->>S: Atomics.store cờ xong, Atomics.notify
  M->>S: Atomics.waitAsync, không chặn UI
  S-->>M: resolve ok, đọc kết quả
  M->>S: Atomics.store cờ hủy
  W->>S: Atomics.load cờ trong vòng lặp, thấy hủy thì dừng
```

### Tình huống thực chiến

Tính năng cắt video trong trình duyệt dùng một thư viện WASM đa luồng; trên production báo `SharedArrayBuffer is not defined`.

1. **Đo:** console `self.crossOriginIsolated` trả `false`; tab Network xem header của tài liệu chính: thiếu COOP/COEP.
2. **Khoanh vùng:** thêm header ở môi trường staging với `Cross-Origin-Embedder-Policy-Report-Only` trước; báo cáo cho thấy ảnh từ CDN ảnh, script analytics và iframe YouTube sẽ bị chặn.
3. **Sửa:** CDN của mình thêm `Cross-Origin-Resource-Policy: cross-origin`; script hỗ trợ CORS thêm `crossorigin`; chỉ bật cách ly trên route editor thay vì toàn site để không vỡ popup đăng nhập và iframe nhúng 💭.
4. **Kiểm lại:** `crossOriginIsolated === true` trên route editor; các trang khác không đổi hành vi; test E2E cho luồng đăng nhập popup.

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

### Câu hỏi hay gặp

**Q1. Vì sao `SharedArrayBuffer` cần COOP và COEP?**
Bộ nhớ chia sẻ cho phép dựng bộ đếm thời gian rất chính xác, công cụ cho tấn công kiểu Spectre đọc dữ liệu khác origin trong cùng tiến trình. COOP và COEP đảm bảo trang không chung nhóm ngữ cảnh với cửa sổ khác origin và không nạp tài nguyên khác origin chưa đồng ý, nên trình duyệt có thể đặt nó vào tiến trình riêng.
- *Hỏi dồn:* "`credentialless` khác `require-corp` thế nào?" → `credentialless` cho nạp tài nguyên `no-cors` khác origin không cần CORP nhưng bỏ cookie khỏi request và bỏ qua cookie trong response; tài nguyên cần cookie (ảnh riêng tư) sẽ hỏng.

**Q2. SharedWorker dùng làm gì? Khác BroadcastChannel ra sao?**
SharedWorker là **một** tiến trình logic dùng chung: giữ một kết nối WebSocket cho mọi tab, gom cache. BroadcastChannel chỉ phát tin, không có "ai giữ trạng thái". Đánh đổi: SharedWorker mới Baseline từ 2026, trình duyệt cũ có thể chưa có, cần fallback 💭.

**Q3. Hủy một worker đang chạy vòng lặp đồng bộ dài?**
Message `cancel` không được xử lý vì event loop của worker đang bận. Hai cách: `worker.terminate()` (chắc chắn, mất kết quả dở) hoặc cờ trong SAB đọc bằng `Atomics.load` trong vòng lặp (dừng mềm, nhưng đòi cách ly cả trang). Xem thêm ở trang JS runtime, mục 1, Q2.

### Bẫy và đánh đổi

- Bẫy: bật COEP `require-corp` toàn site: ảnh, iframe bên thứ ba không có CORP bị chặn im lặng trong production. Luôn chạy Report-Only trước.
- Bẫy: COOP `same-origin` làm hỏng luồng đăng nhập popup cần `window.opener` để báo kết quả 💭.
- Bẫy: gọi `Atomics.wait()` trên main thread: ném `TypeError`.
- Đọc, ghi SAB không qua `Atomics` không có đảm bảo thứ tự thấy giữa các luồng; MDN nói thay đổi "cuối cùng sẽ" thấy được ở luồng kia.

### Đọc sâu

- [web.dev: Making your website cross-origin isolated using COOP and COEP](https://web.dev/articles/coop-coep)
- [MDN: SharedArrayBuffer](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer)
- [MDN: SharedWorker](https://developer.mozilla.org/en-US/docs/Web/API/SharedWorker)

---

## 8. Giao tiếp giữa các tab: BroadcastChannel, storage event, Web Locks

### Cốt lõi

Ba công cụ, ba vai trò:

- **BroadcastChannel:** phát tin tới mọi ngữ cảnh (tab, iframe, worker) **cùng origin và cùng storage partition** đang mở cùng tên kênh. Dữ liệu đi qua structured clone. Baseline rộng rãi từ 3/2022 ([MDN Broadcast Channel API](https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API)). Đối tượng gửi **không** nhận lại tin của chính nó (đã chạy: tab gửi không nhận, tab kia nhận).
- **Sự kiện `storage`:** phát ở các cửa sổ **khác** cùng origin khi `localStorage` đổi; **không** phát ở cửa sổ gây ra thay đổi. Với `sessionStorage`, chỉ phát trong cùng tab (iframe cùng origin), không sang tab khác ([MDN storage event](https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event)). Repro (đã chạy): `setItem('token','abc')` → tab kia nhận `key=token old=null new=abc`; gọi lại `setItem` cùng giá trị → không phát sự kiện thêm; `clear()` → tab kia nhận sự kiện với `key=null`.
- **Web Locks API:** `navigator.locks.request(name, cb)` giữ khóa tới khi promise của callback xong; trong lúc đó không script nào khác cùng origin lấy được khóa cùng tên. Có chế độ `exclusive` (mặc định) và `shared`, tùy chọn `ifAvailable` (không chờ, callback nhận `null`), `steal`. Baseline rộng rãi từ 3/2022, cần secure context ([MDN Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API)).

Ghép lại: BroadcastChannel để **báo**, Web Locks để **chỉ một tab làm**, `storage` event là đường cũ khi dữ liệu vốn đã nằm trong `localStorage`.

### Sơ đồ

Đăng xuất đồng bộ mọi tab và chỉ một tab làm mới token:

```mermaid
sequenceDiagram
  participant A as Tab A
  participant L as navigator.locks
  participant C as BroadcastChannel auth
  participant B as Tab B
  participant S as Server
  Note over A,B: Token sắp hết hạn ở cả hai tab
  A->>L: request refresh-token
  B->>L: request refresh-token, phải chờ
  L-->>A: cấp khóa
  A->>S: POST /refresh
  S-->>A: token mới
  A->>C: postMessage token-refreshed
  A-->>L: callback xong, nhả khóa
  C-->>B: nhận token-refreshed
  L-->>B: cấp khóa, thấy token đã mới, không gọi lại
  Note over A,B: Đăng xuất
  B->>C: postMessage logout
  C-->>A: nhận logout, xóa state, chuyển trang login
```

```mermaid
flowchart TD
  Q["Cần phối hợp nhiều tab"] --> T{"Mục đích?"}
  T -->|"Báo sự kiện: logout, đổi theme"| BC["BroadcastChannel"]
  T -->|"Chỉ một tab làm việc: refresh token, sync"| WL["Web Locks"]
  T -->|"Một tài nguyên dùng chung: 1 WebSocket"| SH["SharedWorker hoặc leader giữ khóa"]
  T -->|"Dữ liệu vốn trong localStorage"| SE["Sự kiện storage"]
```

### Tình huống thực chiến

Người dùng mở 5 tab; khi access token hết hạn, server thấy 5 request `/refresh` cùng lúc, refresh token xoay vòng nên 4 tab bị đăng xuất.

1. **Đo:** log server theo phiên: các request `/refresh` cách nhau vài ms, cùng refresh token cũ; client log tab id.
2. **Khoanh vùng:** mỗi tab tự refresh độc lập khi gặp 401.
3. **Sửa:** bọc refresh trong `navigator.locks.request('refresh-token', ...)`; trong khóa, kiểm lại token hiện tại (đọc từ storage dùng chung) xem tab khác đã làm mới chưa; xong thì phát `token-refreshed` qua BroadcastChannel.
4. **Kiểm lại:** test Playwright mở nhiều page trong cùng context, giả 401 đồng thời, khẳng định server chỉ nhận một `/refresh`.

```js
const bc = new BroadcastChannel('auth');
async function refreshOnce() {
  return navigator.locks.request('refresh-token', async () => {
    const current = await readToken();             // từ IndexedDB hoặc cookie
    if (!isExpired(current)) return current;        // tab khác đã làm mới
    const fresh = await fetch('/refresh', { method: 'POST' }).then((r) => r.json());
    await saveToken(fresh);
    bc.postMessage({ type: 'token-refreshed' });
    return fresh;
  });
}
bc.onmessage = (e) => { if (e.data.type === 'logout') location.assign('/login'); };
```

### Câu hỏi hay gặp

**Q1. Đồng bộ đăng xuất giữa các tab thế nào?**
BroadcastChannel phát `logout`, các tab khác xóa state và chuyển trang. Fallback cho môi trường cũ là ghi một khóa vào `localStorage` và nghe sự kiện `storage` ở tab khác. Tab gây ra hành động tự xử lý trực tiếp, vì nó không nhận lại tin của chính mình.
- *Hỏi dồn:* "Iframe `b.com` nhúng trong `a.com` có nghe được kênh của tab `b.com` mở trực tiếp?" → Không: BroadcastChannel giới hạn trong cùng storage partition, mà partition tính theo top-level site.

**Q2. Vì sao tab tự ghi `localStorage` không nhận sự kiện `storage`?**
Theo đặc tả, sự kiện chỉ báo cho các document **khác** cùng storage area; tab ghi đã biết mình ghi gì. Hệ quả: nếu dùng `storage` để đồng bộ state, tab ghi phải tự cập nhật UI của nó.

**Q3. Web Locks khác một cờ trong `localStorage`?**
Cờ trong `localStorage` không nguyên tử: hai tab đọc "chưa ai giữ" rồi cùng ghi. Tab giữ cờ mà bị đóng đột ngột thì cờ kẹt mãi. Web Locks do trình duyệt quản lý: cấp khóa tuần tự, khóa tự nhả khi callback xong và khi tab đóng 💭.

### Bẫy và đánh đổi

- Bẫy: gửi qua BroadcastChannel object chứa hàm: structured clone ném `DataCloneError` (đã chạy).
- Bẫy: quên `close()` kênh khi component gỡ: rò listener; MDN nói `close()` để ngắt kết nối và cho GC thu hồi.
- Bẫy: giữ khóa Web Locks trong khi chờ thao tác người dùng: mọi tab khác bị treo chờ khóa. Giữ khóa trong khoảng ngắn nhất 💭.
- Sự kiện `storage` không phát khi `setItem` cùng giá trị cũ (đã chạy); đừng dùng để "ping".
- Một tab bị frozen (mục 11) không xử lý message cho tới khi resume; đừng giả định mọi tab nhận tin ngay 💭.

### Đọc sâu

- [MDN: Broadcast Channel API](https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API)
- [MDN: Web Locks API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API)
- [MDN: Window storage event](https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event)

---

## 9. Observer APIs: Intersection, Resize, Mutation

### Cốt lõi

Ba observer thay cho việc **hỏi liên tục** (polling) bằng việc **được báo**:

- **IntersectionObserver:** báo bất đồng bộ khi phần tử giao với viewport hoặc phần tử gốc theo các ngưỡng `threshold` (mặc định `0`: chạm là báo; `1.0`: mọi pixel phải hiện). `rootMargin` mở rộng hoặc thu hẹp vùng gốc (chỉ nhận `px` hoặc `%`), dùng số dương để tải trước. Không cho biết chính xác bao nhiêu pixel giao nhau. Dùng cho lazy-load, infinite scroll, đo hiển thị quảng cáo. Callback chạy trên main thread nên phải nhanh. Baseline rộng rãi từ 3/2019 ([MDN Intersection Observer](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API)).
- **ResizeObserver:** báo khi content box hoặc border box của phần tử đổi kích thước, chạy **trước paint**. Nếu callback lại đổi kích thước, trình duyệt tính lại style, layout và chỉ xử lý phần tử sâu hơn trong DOM ở vòng kế; phần còn lại dời sang khung sau, kèm lỗi trên `window`: **"ResizeObserver loop completed with undelivered notifications."** Cơ chế này chỉ chống treo, không chặn vòng lặp ([MDN ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver)). Repro (đã chạy): callback tăng `width` thêm 10 px mỗi lần → đúng thông báo lỗi đó.
- **MutationObserver:** báo thay đổi cây DOM (`childList`, `attributes`, `characterData`, `subtree`), thay cho Mutation Events cũ ([MDN MutationObserver](https://developer.mozilla.org/en-US/docs/Web/API/MutationObserver)). Repro (đã chạy): ba thay đổi liên tiếp trong cùng task cho **một** lần gọi callback với 3 record, chạy sau code đồng bộ và **trước** `setTimeout` (`sync-end > MO(3 records) > promise > timeout`): callback chạy như microtask, gộp record.

Vị trí của ResizeObserver và IntersectionObserver trong bước update the rendering đã vẽ ở [trang JS runtime, mục 0](js-runtime.md#0-bức-tranh-tổng-quan-hai-event-loop).

### Sơ đồ

```mermaid
flowchart TD
  Q["Muốn phản ứng khi..."] --> A{"Điều gì đổi?"}
  A -->|"Phần tử vào hoặc ra khỏi màn hình"| IO["IntersectionObserver: rootMargin để tải trước"]
  A -->|"Kích thước một phần tử, không phải cửa sổ"| RO["ResizeObserver"]
  A -->|"Cây DOM do code khác sửa"| MO["MutationObserver: lọc bằng attributeFilter"]
  A -->|"Cuộn tới vị trí chính xác từng pixel"| SC["Sự kiện scroll passive, hoặc CSS scroll-driven animation"]
  IO --> CLEAN["Luôn unobserve hoặc disconnect khi xong"]
  RO --> CLEAN
  MO --> CLEAN
```

```mermaid
sequenceDiagram
  participant JS as Code của bạn
  participant MQ as Hàng microtask
  participant TQ as Hàng task
  JS->>JS: setAttribute data-a
  JS->>MQ: xếp 1 lần gọi MutationObserver
  JS->>JS: appendChild, setAttribute data-b, gộp vào cùng lần gọi
  JS->>MQ: Promise.then
  JS->>TQ: setTimeout
  JS-->>JS: hết code đồng bộ
  MQ->>JS: MO callback với 3 record
  MQ->>JS: promise
  TQ->>JS: timeout
```

### Tình huống thực chiến

Trang danh sách sản phẩm cuộn giật; code cũ lazy-load ảnh bằng `scroll` listener gọi `getBoundingClientRect()` cho 500 ảnh.

1. **Đo:** Performance panel khi cuộn: mỗi sự kiện scroll là một task dài với nhiều khối Layout (đọc hình học sau khi ảnh trước vừa đổi `src`, xem mục 2).
2. **Khoanh vùng:** handler `scroll` và chuỗi đọc hình học.
3. **Sửa:** với ảnh đơn thuần, dùng `loading="lazy"` có sẵn 💭. Với khối nội dung cần tải dữ liệu, dùng một IntersectionObserver chung cho mọi phần tử, `rootMargin: '0px 0px 300px 0px'` để tải trước, `unobserve` ngay sau khi tải.
4. **Kiểm lại:** cuộn không còn task dài do scroll; số request ảnh ban đầu giảm.

```js
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    loadSection(e.target);
    io.unobserve(e.target);           // không theo dõi nữa sau khi tải
  }
}, { rootMargin: '0px 0px 300px 0px' });
document.querySelectorAll('[data-lazy]').forEach((el) => io.observe(el));
```

### Câu hỏi hay gặp

**Q1. Vì sao IntersectionObserver tốt hơn `scroll` + `getBoundingClientRect()`?**
`scroll` bắn dày đặc, handler chạy trên main thread, và đọc hình học có thể ép layout. IntersectionObserver để trình duyệt tự tính giao cắt và báo bất đồng bộ, chỉ khi vượt ngưỡng; không còn poll vị trí trong handler cuộn.
- *Hỏi dồn:* "Muốn biết phần tử thực sự được nhìn thấy (không bị che)?" → Tùy chọn `trackVisibility: true` kèm `delay` (tối thiểu 100 ms) kiểm phần tử có bị che, mờ, biến dạng không; MDN nói nó tốn kém.

**Q2. Lỗi "ResizeObserver loop completed with undelivered notifications" nghĩa là gì, có nguy hiểm?**
Callback đổi kích thước làm phát sinh thông báo resize mới trong cùng khung; trình duyệt dời phần còn lại sang khung sau để không treo, và báo lỗi. Người dùng có thể thấy layout chập chờn qua vài khung. Sửa gốc: đừng đổi kích thước chính phần tử đang quan sát theo kích thước của nó; nếu cố ý thì dời việc ghi vào `requestAnimationFrame` như ví dụ MDN.
- *Hỏi dồn:* "Sentry báo lỗi này hàng nghìn lần, lọc đi được không?" → Lọc ở công cụ giám sát được nếu đã xác nhận vô hại, nhưng nên tìm observer gây ra trước, vì nó có thể là dấu hiệu layout nhảy thật 💭.

**Q3. MutationObserver callback chạy khi nào?**
Như một microtask sau code đồng bộ hiện tại, gộp mọi record phát sinh trước đó vào một lần gọi (đã chạy). Vì vậy trong callback, DOM đã ở trạng thái sau cùng; muốn giá trị cũ của thuộc tính thì bật `attributeOldValue`.

### Bẫy và đánh đổi

- Bẫy: tạo một IntersectionObserver cho mỗi phần tử: dùng một observer chung, `observe` nhiều target 💭.
- Bẫy: quên `disconnect()` khi component gỡ: observer giữ tham chiếu tới callback và closure; với bfcache, nên ngắt trong `pagehide` (mục 10).
- Bẫy: MutationObserver `subtree: true` ở `document.body` mà callback nặng: mọi thay đổi DOM của framework đều kích hoạt nó. Thu hẹp phạm vi, dùng `attributeFilter` 💭.
- Bẫy: sửa DOM trong callback MutationObserver chính phần đang quan sát: tạo vòng lặp microtask, trang treo 💭.
- `rootMargin` chỉ có tác dụng với root là viewport hoặc phần tử cuộn; với khung cuộn lồng nhau có `scrollMargin` (MDN).

### Đọc sâu

- [MDN: Intersection Observer API](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API)
- [MDN: ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver)
- [MDN: MutationObserver](https://developer.mozilla.org/en-US/docs/Web/API/MutationObserver)

---

## 10. History, Navigation API và bfcache

### Cốt lõi

**History API** là nền của router SPA: `history.pushState()`/`replaceState()` đổi URL và mục lịch sử mà không tải trang. Hai sự thật phải nhớ ([MDN popstate](https://developer.mozilla.org/en-US/docs/Web/API/Window/popstate_event)):

- `pushState`/`replaceState` **không** phát `popstate`. `popstate` chỉ phát khi duyệt lịch sử: nút Back/Forward, `history.back()`, `history.forward()`, `history.go()`.
- `event.state` là bản sao state của mục được kích hoạt, `null` nếu mục đó không do `pushState`/`replaceState` tạo. Repro (đã chạy): `pushState({p:1})` không in gì; `history.back()` → `popstate state=null`.

Vấn đề của History API: router phải tự chặn click `<a>`, form submit, rồi gọi `pushState`, mà vẫn sót những điều hướng khác. **Navigation API** gom mọi điều hướng vào một sự kiện `navigate` trên `navigation`; gọi `event.intercept({ handler })` để biến nó thành điều hướng cùng tài liệu. `navigation.navigate()` trả `{ committed, finished }`; `finished` resolve khi các handler xong, kèm sự kiện `navigatesuccess` hoặc `navigateerror`. Không chặn được một số điều hướng (khác origin): kiểm `event.canIntercept`. Sự kiện không phát ở lần tải đầu. MDN ghi Baseline 2026, chạy trên các trình duyệt chính từ tháng 1/2026 ([MDN Navigation API](https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API)).

**bfcache** (back/forward cache) giữ nguyên trang trong bộ nhớ, kể cả trạng thái JS, để Back/Forward hiện tức thì ([web.dev bfcache](https://web.dev/articles/bfcache)):

- `pageshow` với `event.persisted === true` nghĩa là trang được khôi phục từ bfcache; `pagehide` với `persisted === true` chỉ là ý định, không bảo đảm.
- Listener `unload`: Firefox desktop coi trang không đủ điều kiện; Chrome đã bỏ (deprecate) `unload`, sự kiện không còn phát trong Chrome (trừ iOS). Dùng `pagehide` thay.
- `Cache-Control: no-store` trên tài liệu: lịch sử là trình duyệt không đưa vào bfcache; Chrome đang thay đổi chỗ này.
- Kết nối IndexedDB đang mở, WebSocket/WebRTC có thể chặn (Chrome từ bản 149 và Safari không chặn vì WebSocket); `window.opener` khác null cũng chặn.
- Chrome có API `NotRestoredReasons` cho biết lý do không dùng được bfcache; DevTools > Application > Back/forward cache > "Run Test".

### Sơ đồ

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant N as navigation
  participant R as Router của app
  participant S as Server
  U->>N: click link cùng origin
  N->>R: sự kiện navigate, canIntercept true
  R->>N: event.intercept với handler
  N-->>U: URL đổi, committed
  R->>S: tải dữ liệu trang mới
  S-->>R: dữ liệu
  R-->>N: handler resolve
  N-->>R: finished, navigatesuccess
  U->>N: bấm Back
  N->>R: lại là navigate, cùng một chỗ xử lý
```

```mermaid
stateDiagram-v2
  [*] --> Active: tải trang
  Active --> InBfcache: rời trang, pagehide persisted true, đủ điều kiện
  Active --> Destroyed: rời trang, không đủ điều kiện
  InBfcache --> Active: Back hoặc Forward, pageshow persisted true
  InBfcache --> Destroyed: hết hạn hoặc thiếu bộ nhớ
  Destroyed --> Active: Back tải lại từ đầu, pageshow persisted false
```

### Tình huống thực chiến

Nút Back từ trang chi tiết về trang danh sách mất 1,5 s và mất vị trí cuộn; đối thủ thì Back tức thì (số giả định).

1. **Đo:** DevTools > Application > Back/forward cache > Run Test trên trang danh sách: báo lý do không đủ điều kiện. Ở production, đọc `performance.getEntriesByType('navigation')[0].notRestoredReasons` (Chrome) và gửi về analytics.
2. **Khoanh vùng:** hai lý do: một SDK analytics gắn `unload`; trang danh sách giữ kết nối IndexedDB mở.
3. **Sửa:** thay `unload` bằng `pagehide`/`visibilitychange`; đóng kết nối IndexedDB trong `pagehide` và mở lại trong `pageshow` khi `persisted`; nâng SDK lên bản không dùng `unload`.
4. **Kiểm lại:** Run Test báo khôi phục thành công; tỉ lệ `pageshow` có `persisted === true` trong analytics tăng.

```js
addEventListener('pagehide', (e) => {
  db?.close(); socket?.close();
  if (e.persisted) { /* có thể vào bfcache: đừng phá state */ }
});
addEventListener('pageshow', (e) => {
  if (e.persisted) {          // khôi phục từ bfcache: JS state còn nguyên
    reopenDb(); reconnect();
    refreshStaleData();       // ví dụ giỏ hàng, số dư có thể đã đổi
  }
});
```

### Câu hỏi hay gặp

**Q1. `pushState` có phát `popstate` không? Router SPA biết URL đổi bằng cách nào?**
Không. Router tự gọi `pushState` nên tự biết; `popstate` chỉ dành cho Back/Forward. Đây là lý do router phải bọc mọi chỗ điều hướng; Navigation API bỏ được việc đó vì mọi điều hướng đều qua `navigate`.
- *Hỏi dồn:* "Navigation API đã dùng được trên production chưa?" → MDN ghi Baseline 2026 (tháng 1/2026), nghĩa là bản mới của các trình duyệt chính đều có; người dùng trình duyệt cũ hơn vẫn cần fallback History API.

**Q2. bfcache khôi phục trang thì code cần làm gì?**
Trang được giữ nguyên trong bộ nhớ nên JS state còn nguyên, code khởi tạo không tự chạy lại 💭. Nghe `pageshow` với `persisted`: mở lại kết nối đã đóng, làm mới dữ liệu có thể đã cũ (giỏ hàng, thông báo), gửi lại page view nếu analytics cần đếm.
- *Hỏi dồn:* "Trang có dữ liệu nhạy cảm, có nên chặn bfcache?" → Có thể dùng `Cache-Control: no-store` (hiện vẫn chặn ở nhiều trình duyệt), nhưng web.dev lưu ý Chrome đang thay đổi hành vi này; cách chắc hơn là xóa dữ liệu nhạy cảm khỏi DOM khi đăng xuất và kiểm phiên trong `pageshow` 💭.

**Q3. Vì sao không dùng `unload` để gửi analytics?**
Không tin cậy trên mobile, làm trang mất bfcache ở Firefox, và Chrome đã bỏ hẳn. Dùng `visibilitychange` khi chuyển sang `hidden` (mục 11) kết hợp `sendBeacon` hoặc `fetch` `keepalive`.

### Bẫy và đánh đổi

- Bẫy: SPA tự lưu, khôi phục vị trí cuộn mà quên `history.scrollRestoration = 'manual'`: trình duyệt và code cùng cuộn, nhảy hai lần 💭.
- Bẫy: thư viện bên thứ ba gắn `unload` làm hỏng bfcache cho cả trang; kiểm bằng Run Test sau mỗi lần thêm SDK.
- Bẫy: mở popup bằng `window.open` không `noopener`: `window.opener` khác null, cả hai trang mất bfcache.
- `beforeunload` chỉ gắn khi có thay đổi chưa lưu, gỡ khi đã lưu (mục 11).
- Navigation API chỉ thấy các mục lịch sử cùng origin trong ngữ cảnh hiện tại, và chưa sửa, sắp xếp lại được danh sách lịch sử.

### Đọc sâu

- [MDN: Navigation API](https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API)
- [web.dev: Back/forward cache](https://web.dev/articles/bfcache)
- [MDN: popstate event](https://developer.mozilla.org/en-US/docs/Web/API/Window/popstate_event)

---

## 11. Page Lifecycle và visibility

### Cốt lõi

Theo [Page Lifecycle API](https://developer.chrome.com/docs/web-platform/page-lifecycle-api), một trang ở đúng một trong sáu trạng thái: **active** (hiện, có focus), **passive** (hiện, không focus), **hidden** (không hiện), **frozen** (trình duyệt treo các task có thể treo như timer, callback fetch), **terminated** (đang bị gỡ), **discarded** (bị trình duyệt gỡ vì thiếu tài nguyên, không JS nào chạy; tab vẫn còn trên thanh tab).

Điều quan trọng nhất: chuyển sang `hidden` là **sự kiện cuối cùng quan sát được một cách tin cậy**. MDN viết nên coi đó là khả năng kết thúc phiên, thời điểm gửi analytics; `visibilitychange` phát khi chuyển tab, điều hướng đi, đóng tab, thu nhỏ trình duyệt, hay trên mobile chuyển sang app khác ([MDN visibilitychange](https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event)). Sự kiện `freeze`/`resume` chỉ có trên Chromium (từ Chrome 68); `document.wasDiscarded` cho biết trang được tải lại sau khi bị discard.

Gửi dữ liệu lúc rời trang:

- `navigator.sendBeacon(url, data)`: POST không chờ phản hồi, trình duyệt cố gửi kể cả khi trang đóng.
- `fetch(url, { keepalive: true })`: request không bị hủy khi trang gỡ; tổng body của các request keepalive giới hạn **64 KiB** ([MDN RequestInit](https://developer.mozilla.org/en-US/docs/Web/API/RequestInit)).

Tab ẩn còn bị **hạn chế timer**. Theo [MDN setTimeout](https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout): Firefox desktop tối thiểu 1 giây cho tab không hoạt động; Chrome có mức "throttling" (timer kiểm mỗi giây) và "intensive throttling" từ Chrome 88: khi trang ẩn hơn 5 phút, im lặng hơn 30 giây, chuỗi timer lồng từ 5 cấp trở lên, không có WebRTC thì timer chỉ được kiểm mỗi phút một lần. Trang đang phát âm thanh qua `AudioContext` có thể được miễn.

### Sơ đồ

```mermaid
stateDiagram-v2
  [*] --> Active: tải xong, có focus
  Active --> Passive: mất focus
  Passive --> Active: có focus
  Passive --> Hidden: visibilitychange hidden
  Hidden --> Passive: visibilitychange visible
  Hidden --> Frozen: freeze, chỉ Chromium
  Frozen --> Hidden: resume
  Hidden --> Terminated: đóng tab, pagehide
  Frozen --> Discarded: thiếu bộ nhớ, không có sự kiện
  Discarded --> Active: người dùng quay lại, tải lại, wasDiscarded true
  Terminated --> [*]
```

```mermaid
flowchart TD
  E["Sự kiện vòng đời"] --> V{"visibilityState chuyển sang hidden?"}
  V -->|"Có"| SAVE["Lưu bản nháp vào IndexedDB, gửi analytics bằng sendBeacon"]
  SAVE --> STOP["Dừng polling, animation, video không cần thiết"]
  V -->|"Không, chuyển sang visible"| RES["Làm mới dữ liệu cũ, nối lại kết nối"]
  E --> PH{"pagehide?"}
  PH -->|"Có"| CL["Đóng IndexedDB, WebSocket để đủ điều kiện bfcache"]
  E --> BU{"Có thay đổi chưa lưu?"}
  BU -->|"Có"| ADD["Gắn beforeunload"]
  BU -->|"Đã lưu"| REM["Gỡ beforeunload"]
```

### Tình huống thực chiến

Dashboard thiếu khoảng một phần dữ liệu "thời gian trên trang" ở người dùng mobile; đồng hồ đếm ngược trong tab ẩn chạy sai.

1. **Đo:** so số phiên có sự kiện "kết thúc" với số phiên bắt đầu, tách theo nền tảng: mobile thiếu nhiều hơn hẳn. Đọc code: gửi bằng `fetch` thường trong `beforeunload`/`unload`.
2. **Khoanh vùng:** trên mobile, người dùng chuyển app rồi hệ điều hành đóng trình duyệt; `unload` không phát. Đồng hồ dùng `setInterval(tick, 1000)` cộng dồn, bị throttle khi tab ẩn.
3. **Sửa:** gửi analytics khi `visibilitychange` sang `hidden` bằng `sendBeacon` (gộp sự kiện, nhỏ gọn); đồng hồ tính theo hiệu thời gian thật (`Date.now()` so với mốc), không đếm tick; khi `visible` thì tính lại ngay.
4. **Kiểm lại:** tỉ lệ phiên có sự kiện kết thúc tăng; test Playwright chuyển tab ẩn rồi hiện, kiểm đồng hồ đúng.

```js
const queue = [];
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && queue.length) {
    navigator.sendBeacon('/analytics', JSON.stringify(queue.splice(0)));
  }
});
// Đồng hồ không phụ thuộc số lần tick
const deadline = Date.now() + 10 * 60_000;
setInterval(() => render(Math.max(0, deadline - Date.now())), 1000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') render(Math.max(0, deadline - Date.now()));
});
```

### Câu hỏi hay gặp

**Q1. Sự kiện nào đáng tin nhất để lưu trạng thái trước khi người dùng rời trang?**
`visibilitychange` khi `visibilityState` thành `hidden`. Trên mobile, người dùng thường chuyển app rồi hệ thống đóng trình duyệt mà không phát `pagehide`/`unload`. Coi `hidden` là có thể là lần cuối.
- *Hỏi dồn:* "`sendBeacon` và `fetch` `keepalive` chọn cái nào?" → `sendBeacon` đơn giản, chỉ POST, không đọc được phản hồi. `fetch` `keepalive` linh hoạt hơn (method, header) nhưng tổng body giới hạn 64 KiB. Cả hai đều không đảm bảo 100% tới server 💭.

**Q2. Vì sao `setInterval` 1 giây trong tab ẩn chạy chậm?**
Trình duyệt hạn chế timer ở tab ẩn để tiết kiệm pin: Firefox desktop tối thiểu 1 giây; Chrome có intensive throttling kiểm timer mỗi phút khi trang ẩn hơn 5 phút với chuỗi timer lồng nhau. Code phải tính theo thời gian thật, không đếm số lần callback.
- *Hỏi dồn:* "Cần chạy định kỳ trong nền thật thì sao?" → Trang web không có đảm bảo đó; việc nền đáng tin để server làm hoặc dùng push notification 💭.

**Q3. Khi nào dùng `beforeunload`?**
Chỉ để hỏi xác nhận khi có thay đổi chưa lưu, gắn khi có thay đổi và gỡ ngay khi đã lưu. Listener gắn vô điều kiện làm giảm hiệu năng, theo Page Lifecycle API.

### Bẫy và đánh đổi

- Bẫy: gửi analytics trong `unload`: Chrome đã bỏ sự kiện này, mobile không phát, còn làm mất bfcache ở Firefox.
- Bẫy: gửi một beacon cho mỗi sự kiện nhỏ: gộp lại, gửi khi `hidden` 💭.
- Bẫy: tab bị discard rồi tải lại làm mất form dở: lưu bản nháp khi `hidden`, khôi phục khi `document.wasDiscarded` (Chrome desktop) hoặc đơn giản là luôn khôi phục từ IndexedDB 💭.
- `freeze`/`resume` chỉ có trên Chromium; không xây logic bắt buộc dựa trên chúng.
- Dừng polling, video, animation khi `hidden` tiết kiệm pin và băng thông; nhớ làm mới dữ liệu khi quay lại 💭.

### Đọc sâu

- [Chrome for Developers: Page Lifecycle API](https://developer.chrome.com/docs/web-platform/page-lifecycle-api)
- [MDN: visibilitychange](https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event)
- [MDN: setTimeout, mục Timeouts in inactive tabs](https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout)

---

## 12. Ôn nhanh 1 trang

| # | Câu then chốt | Trả lời một dòng |
|---|---|---|
| 1 | CSS chặn gì? | Chặn render và chặn chạy script đứng sau; không chặn parse HTML. |
| 2 | Script cổ điển chặn gì? | Chặn parse; chỉ script trong `<head>` có thể chặn render. |
| 3 | `async` vs `defer`? | Cả hai tải song song; `defer` chạy theo thứ tự sau parse, trước `DOMContentLoaded`; `async` chạy ngay khi tải xong, không thứ tự. |
| 4 | Module script tải thế nào? | Mặc định như `defer`; thêm `async` thì chạy ngay khi cả cây phụ thuộc sẵn sàng. |
| 5 | `DOMContentLoaded` chờ gì? | Parse xong và script defer, module; không chờ stylesheet, ảnh, script `async`. |
| 6 | Reflow vs repaint? | Reflow tính lại kích thước, vị trí, kéo theo repaint và composite; repaint chỉ vẽ lại. |
| 7 | Layout thrashing? | Xen đọc hình học và ghi style trong vòng lặp, mỗi lần đọc ép layout; đọc một lần rồi ghi hàng loạt. |
| 8 | Thuộc tính compositor-only? | `transform` và `opacity`. |
| 9 | `will-change` dùng sao? | Phương án cuối, ít phần tử, bật trước và tắt sau thay đổi; mỗi layer tốn bộ nhớ. |
| 10 | `content-visibility: auto`? | Bỏ qua layout, paint khối ngoài màn hình, vẫn tìm được, vẫn accessible; kèm `contain-intrinsic-size`. |
| 11 | `preload` vs `prefetch`? | Preload cho trang hiện tại, ưu tiên cao; prefetch cho điều hướng sau, ưu tiên thấp nhất, HTTP cache. |
| 12 | Preload font cần gì? | `as="font"`, `type`, `crossorigin` kể cả cùng origin. |
| 13 | `modulepreload` hơn `preload` ở đâu? | Tải, parse, compile, đưa vào module map; phải tự liệt kê phụ thuộc. |
| 14 | `preconnect` dùng khi nào? | Biết origin, chưa biết URL; chỉ vài origin quan trọng, còn lại `dns-prefetch`. |
| 15 | `fetchpriority` để làm gì? | Chỉnh ưu tiên tài nguyên đã được phát hiện: `high` cho ảnh LCP, `low` cho ảnh ẩn. |
| 16 | Rủi ro prerender? | Chạy JS trước khi người dùng xem; hoãn analytics bằng `document.prerendering`. |
| 17 | Ba pha sự kiện? | Capture xuống, target, bubble lên; tại target capture listener chạy trước (đã chạy, Chromium 159). |
| 18 | Delegation dùng gì? | Một listener ở cha, `target.closest()`, kiểm `contains`; chỉ với sự kiện có bubble. |
| 19 | `focus` có bubble? | Không; dùng `focusin`/`focusout`. |
| 20 | `stopPropagation` vs `stopImmediatePropagation`? | Cái đầu vẫn cho listener khác trên cùng phần tử chạy; cái sau chặn cả chúng. |
| 21 | Passive mặc định ở đâu? | `wheel`, `mousewheel`, `touchstart`, `touchmove` trên window, document, html, body. |
| 22 | `HttpOnly` chặn được XSS? | Không; chỉ chặn JS đọc cookie, cookie vẫn đi cùng `fetch()`. |
| 23 | `SameSite=None` cần gì? | `Secure`. |
| 24 | Cookie `Partitioned`? | Khóa kép theo origin và top-level site, cần `Secure`, cho widget nhúng. |
| 25 | `localStorage` giới hạn? | Đồng bộ, chỉ chuỗi, khoảng 5 MiB mỗi origin, quá thì `QuotaExceededError`. |
| 26 | Eviction hoạt động sao? | Best-effort, LRU theo origin, xóa toàn bộ origin; `navigator.storage.persist()` để tránh. |
| 27 | Transaction IndexedDB tự commit khi nào? | Quay về event loop mà không có request chờ; `await` thứ khác giữa chừng gây `TransactionInactiveError`. |
| 28 | Cache API và `Cache-Control`? | Không tôn trọng; không tự hết hạn; tự đặt phiên bản và tự dọn. |
| 29 | Vì sao SW mới không chạy sau F5? | Chờ tới khi không còn client của bản cũ; tải lại không đủ. |
| 30 | `skipWaiting` rủi ro gì? | Trang đang chạy code cũ được SW mới phục vụ: lệch phiên bản, lỗi chunk. |
| 31 | Chiến lược cho HTML và asset hash? | HTML network first; asset có hash cache first. |
| 32 | Navigation preload? | Tải song song lúc SW khởi động; dùng `event.preloadResponse`, nếu không sẽ tải hai lần. |
| 33 | SAB cần gì? | Cross-origin isolated: COOP `same-origin` + COEP `require-corp` hoặc `credentialless`. |
| 34 | `Atomics.wait` trên main thread? | Ném `TypeError`; dùng `Atomics.waitAsync`. |
| 35 | BroadcastChannel có gửi lại cho chính mình? | Không; cùng origin và cùng storage partition. |
| 36 | Sự kiện `storage` phát ở đâu? | Ở các cửa sổ khác cùng origin, không ở cửa sổ ghi; `clear()` cho `key=null`. |
| 37 | Chỉ một tab refresh token? | Web Locks `navigator.locks.request`, kiểm lại trong khóa, báo qua BroadcastChannel. |
| 38 | MutationObserver chạy khi nào? | Như microtask, gộp mọi record trong task vào một lần gọi. |
| 39 | Lỗi ResizeObserver loop? | Callback đổi kích thước gây vòng; phần dư dời sang khung sau; dời việc ghi vào rAF. |
| 40 | `pushState` phát `popstate`? | Không; `popstate` chỉ khi duyệt lịch sử. |
| 41 | Navigation API? | Một sự kiện `navigate` cho mọi điều hướng, `intercept()`; Baseline 1/2026. |
| 42 | Cái gì chặn bfcache? | `unload`, `window.opener`, kết nối IndexedDB mở, thường cả `Cache-Control: no-store`. |
| 43 | Sự kiện cuối đáng tin? | `visibilitychange` sang `hidden`; gửi bằng `sendBeacon` hoặc `fetch` `keepalive` (tối đa 64 KiB). |
| 44 | Timer trong tab ẩn? | Bị hạn chế: Firefox tối thiểu 1 s; Chrome intensive throttling mỗi phút sau 5 phút ẩn. |

---

## 13. Thuật ngữ Anh–Việt

| Thuật ngữ | Nghĩa tiếng Việt |
|---|---|
| Critical rendering path | Đường dựng hình then chốt: chuỗi bước từ byte HTML tới khung hình đầu |
| DOM / CSSOM | Cây đối tượng tài liệu / cây đối tượng style |
| Render tree | Cây dựng hình: các node hiển thị kèm style đã tính |
| Preload scanner | Bộ quét tải trước, xin sớm tài nguyên trong HTML chưa parse |
| Render-blocking / parser-blocking | Chặn vẽ / chặn parse |
| Layout / reflow | Tính kích thước, vị trí lần đầu / tính lại sau đó |
| Paint / repaint | Vẽ thành pixel / vẽ lại |
| Composite, compositor layer | Ghép các layer; layer được compositor xử lý riêng |
| Forced synchronous layout | Layout đồng bộ bị ép khi đọc hình học sau khi ghi style |
| Layout thrashing | Ép layout lặp lại liên tục trong vòng lặp |
| Stacking context | Ngữ cảnh xếp chồng, quyết định thứ tự `z-index` |
| Resource hint | Gợi ý tài nguyên: preload, prefetch, preconnect, dns-prefetch |
| Fetch priority | Ưu tiên tải |
| Speculation Rules, prerender | Luật suy đoán; dựng sẵn trang kế tiếp trong nền |
| Event propagation: capture, target, bubble | Lan truyền sự kiện: đi xuống, tại đích, nổi lên |
| Event delegation | Ủy quyền sự kiện cho phần tử cha |
| Passive listener | Listener hứa không gọi `preventDefault()` |
| Shadow DOM, composed path | Cây DOM ẩn của web component; đường đi thật của sự kiện |
| SameSite, HttpOnly, Secure | Thuộc tính cookie: giới hạn gửi chéo site, cấm JS đọc, chỉ gửi qua HTTPS |
| Partitioned cookie (CHIPS) | Cookie phân vùng theo top-level site |
| Host-only cookie | Cookie chỉ gửi về đúng host đã đặt, không gửi subdomain |
| Storage partition | Phân vùng lưu trữ theo top-level site |
| Quota, eviction | Hạn mức dung lượng; trình duyệt tự xóa dữ liệu |
| Best-effort / persistent storage | Lưu trữ có thể bị xóa / chỉ xóa khi người dùng chủ động |
| Transaction (IndexedDB) | Giao dịch, tự commit khi không còn request chờ |
| Service Worker, scope | Worker làm proxy mạng; phạm vi URL nó kiểm soát |
| Install, waiting, activate | Các bước vòng đời Service Worker |
| Precache | Cache sẵn tài nguyên lúc cài |
| Cache first, network first, stale-while-revalidate | Các chiến lược cache |
| Navigation preload | Tải trước điều hướng song song lúc SW khởi động |
| Dedicated / Shared Worker | Worker riêng một trang / dùng chung nhiều trang |
| SharedArrayBuffer, Atomics | Bộ nhớ chia sẻ giữa luồng; thao tác nguyên tử trên nó |
| Cross-origin isolation (COOP, COEP, CORP) | Cách ly khác origin bằng header chính sách |
| BroadcastChannel | Kênh phát tin giữa các ngữ cảnh cùng origin |
| Web Locks | Khóa phối hợp giữa tab và worker cùng origin |
| IntersectionObserver, rootMargin, threshold | Quan sát giao cắt; lề vùng gốc; ngưỡng tỉ lệ hiển thị |
| ResizeObserver | Quan sát thay đổi kích thước phần tử |
| MutationObserver | Quan sát thay đổi cây DOM |
| History API, popstate | API lịch sử; sự kiện khi duyệt lịch sử |
| Navigation API, intercept | API điều hướng; chặn điều hướng để xử lý trong trang |
| bfcache | Bộ nhớ đệm Back/Forward giữ nguyên trang |
| Page Lifecycle: active, passive, hidden, frozen, terminated, discarded | Các trạng thái vòng đời trang |
| Beacon, keepalive | Gửi dữ liệu không chờ phản hồi; request sống qua lúc trang đóng |
| Timer throttling | Hạn chế tần suất timer ở tab ẩn |
