# Ôn phỏng vấn Senior Frontend: Hiệu năng web

> **Cách dùng trang này.** Mỗi mục là một nhóm chủ đề. Đọc theo thứ tự **Cốt lõi → Sơ đồ → Tình huống → Câu hỏi**. Gặp câu hỏi thì tự trả lời thành tiếng trước khi đọc đáp án. Phần "Bẫy và đánh đổi" là chỗ nhà tuyển dụng hay hỏi dồn. Trước buổi phỏng vấn, chỉ cần đọc lại bảng **Ôn nhanh 1 trang** ở cuối.
>
> Mọi khẳng định trong trang lấy từ bài đã qua kiểm sự thật (`content/cau-hoi/hieu-nang/perf-03.md`), từ nguồn chính thức có link ngay tại chỗ (web.dev, developer.chrome.com, MDN, RFC, tài liệu của công cụ), hoặc từ dữ liệu tương thích trình duyệt `@mdn/browser-compat-data` bản 8.1.13 (ngày 2026-12-10). Code mẫu trong trang là **minh họa, chưa chạy**: đọc để hiểu hình dạng lời giải, đừng chép nguyên vào production. Con số trong các tình huống là **số giả định** để dựng bối cảnh, chỉ ngưỡng của chỉ số mới là số có nguồn. Riêng chỗ có dấu 💭 là lời khuyên suy ra từ kinh nghiệm, chưa có nguồn trực tiếp: hãy coi là gợi ý để bàn, không phải sự thật đã kiểm.
>
> Trang này không lặp lại hai phần đã có ở trang khác: cơ chế event loop, microtask và cách chia long task nằm ở [js-runtime, mục 1](js-runtime.md#1-event-loop-trình-duyệt-microtask-long-task-rendering); re-render, `memo`, React Compiler và Profiler nằm ở [react, mục 2](react.md#2-render-memo-và-react-compiler) và [react, mục 5](react.md#5-concurrent-rendering-và-transition).

## Mục lục

0. [Bức tranh tổng quan: từ request tới ba chỉ số](#0-bức-tranh-tổng-quan-từ-request-tới-ba-chỉ-số)
1. [Core Web Vitals: ngưỡng, field và lab](#1-core-web-vitals-ngưỡng-field-và-lab)
2. [LCP: bốn phần và ưu tiên tải ảnh](#2-lcp-bốn-phần-và-ưu-tiên-tải-ảnh)
3. [INP: ba pha, long task và nhường luồng](#3-inp-ba-pha-long-task-và-nhường-luồng)
4. [CLS: session window và giữ chỗ](#4-cls-session-window-và-giữ-chỗ)
5. [Công cụ chẩn đoán: Performance panel, LoAF, Lighthouse](#5-công-cụ-chẩn-đoán-performance-panel-loaf-lighthouse)
6. [Bundle JavaScript: code splitting, tree shaking, analyzer](#6-bundle-javascript-code-splitting-tree-shaking-analyzer)
7. [Ảnh và font](#7-ảnh-và-font)
8. [HTTP caching, CDN và bfcache](#8-http-caching-cdn-và-bfcache)
9. [Rendering strategies và cái giá hiệu năng](#9-rendering-strategies-và-cái-giá-hiệu-năng)
10. [Performance budget trong CI](#10-performance-budget-trong-ci)
11. [Memory leak ở SPA](#11-memory-leak-ở-spa)
12. [Ôn nhanh 1 trang](#12-ôn-nhanh-1-trang)
13. [Thuật ngữ Anh–Việt](#13-thuật-ngữ-anhviệt)

---

## 0. Bức tranh tổng quan: từ request tới ba chỉ số

Câu hỏi hiệu năng ở vòng Senior hiếm khi là "kể tên kỹ thuật tối ưu". Người phỏng vấn muốn nghe ba điều:

- **Đo cái gì:** ba **Core Web Vitals** (bộ chỉ số trải nghiệm cốt lõi của Google) hiện hành là **LCP** (tải), **INP** (phản hồi), **CLS** (ổn định bố cục). Cả ba ở giai đoạn Stable ([web.dev, Web Vitals](https://web.dev/articles/vitals)).
- **Đo ở đâu:** số từ người dùng thật (**field**) quyết định ưu tiên, số trên máy thử (**lab**) dùng để gỡ lỗi ([web.dev, lab và field khác nhau](https://web.dev/articles/lab-and-field-data-differences)).
- **Sửa theo nhịp nào:** đo → khoanh vùng phần nào của chỉ số phình ra → sửa đúng phần đó → đo lại cả lab lẫn field.

Sơ đồ dưới nối các khâu của một lượt tải và tương tác với chỉ số mà chúng ảnh hưởng, kèm mục của trang này:

```mermaid
flowchart LR
  subgraph TAI["Tải trang"]
    N["Request HTML: DNS, TLS, server, CDN"] --> H["HTML về: TTFB"]
    H --> D["Phát hiện tài nguyên: CSS, JS, ảnh, font"]
    D --> R["Render lần đầu: FCP"]
    R --> L["Phần tử nội dung lớn nhất hiện: LCP"]
  end
  subgraph SONG["Suốt vòng đời trang"]
    I["Click, chạm, phím: INP"]
    S["Bố cục xê dịch bất ngờ: CLS"]
  end
  L --> I
  L --> S
  C8["Mục 8: cache, CDN"] -.-> N
  C9["Mục 9: CSR, SSR, SSG, streaming"] -.-> H
  C6["Mục 6: bundle"] -.-> D
  C7["Mục 7: ảnh, font"] -.-> L
  C6 -.-> I
  C7 -.-> S
```

Bản đồ chẩn đoán dùng xuyên suốt trang:

```mermaid
flowchart TD
  F["Field: CrUX hoặc RUM báo p75 xấu"] --> W{"Chỉ số nào?"}
  W -->|"LCP"| L1["Tách 4 phần: TTFB, load delay, load duration, render delay"]
  W -->|"INP"| I1["Tách 3 pha: input delay, processing, presentation"]
  W -->|"CLS"| C1["Tìm phần tử xê dịch lớn nhất: largestShiftTarget"]
  L1 --> LAB["Tái hiện ở lab: Performance panel, Lighthouse"]
  I1 --> LAB
  C1 --> LAB
  LAB --> FIX["Sửa đúng phần phình"]
  FIX --> CI["Chốt bằng budget trong CI"]
  CI --> F
```

---

## 1. Core Web Vitals: ngưỡng, field và lab

### Cốt lõi

**Ngưỡng** (đánh giá ở **p75**, tức phân vị 75 của các lượt tải trang, tách riêng mobile và desktop):

| Chỉ số | Đo gì | Tốt | Kém |
|---|---|---|---|
| LCP (Largest Contentful Paint) | Thời điểm phần tử nội dung lớn nhất trong viewport được vẽ | ≤ 2,5 s | > 4,0 s |
| INP (Interaction to Next Paint) | Độ trễ từ tương tác tới khung hình kế tiếp, lấy tương tác gần như chậm nhất | ≤ 200 ms | > 500 ms |
| CLS (Cumulative Layout Shift) | Đợt xê dịch bố cục bất ngờ lớn nhất | ≤ 0,1 | > 0,25 |

Nguồn: [web.dev LCP](https://web.dev/articles/lcp), [web.dev INP](https://web.dev/articles/inp), [web.dev CLS](https://web.dev/articles/cls). Khoảng giữa hai ngưỡng là "cần cải thiện". Hai chỉ số phụ hay đi kèm nhưng **không phải** Core Web Vital: **TTFB** (Time to First Byte, thời điểm nhận byte đầu của HTML) tốt khi ≤ 0,8 s, kém khi > 1,8 s ([web.dev TTFB](https://web.dev/articles/ttfb)); **FCP** (First Contentful Paint, lần vẽ nội dung đầu tiên) tốt khi ≤ 1,8 s, kém khi > 3,0 s ([web.dev FCP](https://web.dev/articles/fcp)).

INP thay **FID** (First Input Delay) làm Core Web Vital từ **12/3/2024** ([web.dev blog](https://web.dev/blog/inp-cwv-march-12)). Khác biệt cốt lõi: FID chỉ đo độ trễ đầu vào của tương tác **đầu tiên**; INP theo dõi mọi click, chạm, phím trong suốt lượt xem trang và đo tới lúc khung hình kế tiếp được vẽ. Hover, zoom, cuộn **không** tính. Giá trị cuối là tương tác chậm nhất, bỏ một giá trị cao nhất cho mỗi 50 tương tác. Trang không có tương tác nào thì không có INP ([web.dev INP](https://web.dev/articles/inp)).

**Field và lab** là hai loại dữ liệu khác bản chất:

- **Field** (dữ liệu hiện trường) gồm hai nguồn:
  - **CrUX** (Chrome User Experience Report): dữ liệu của người dùng Chrome đã bật đồng bộ lịch sử và gửi thống kê sử dụng, trên desktop và Android. Chrome trên iOS, WebView trong app Android và các trình duyệt Chromium khác như Edge không góp dữ liệu. Trang và origin phải công khai, index được và đủ lượt truy cập ([CrUX methodology](https://developer.chrome.com/docs/crux/methodology)). CrUX API trả trung bình trượt 28 ngày, cập nhật hằng ngày, chia theo `PHONE`, `TABLET`, `DESKTOP` ([CrUX API](https://developer.chrome.com/docs/crux/api)). CrUX cấp dữ liệu cho PageSpeed Insights, Search Console và DevTools ([web.dev Web Vitals](https://web.dev/articles/vitals)).
  - **RUM** (Real User Monitoring, tự đo người dùng thật): gắn thư viện `web-vitals` hoặc nhà cung cấp RUM vào chính trang của bạn.
- **Lab** (dữ liệu phòng thí nghiệm): Lighthouse, Performance panel của DevTools. Lab chạy một thiết bị, một mạng, thường là cache lạnh và không ai click. Lighthouse không đo được INP vì không có tương tác, nên dùng **TBT** (Total Blocking Time) làm chỉ số thay thế ([web.dev Web Vitals](https://web.dev/articles/vitals)).

Vì sao hai loại số lệch nhau ([web.dev](https://web.dev/articles/lab-and-field-data-differences)):

- Lab dùng cache lạnh, còn người dùng quay lại có cache ấm.
- Màn hình khác nhau thì phần tử LCP cũng khác nhau.
- Ở field, LCP ngừng ghi nhận khi người dùng cuộn hoặc tương tác.
- CLS ở lab chỉ tính xê dịch trên màn hình đầu và trong lúc tải, còn field tính suốt vòng đời trang.

Kết luận của web.dev: **dùng field để chọn ưu tiên, dùng lab để gỡ lỗi**.

### Sơ đồ

```mermaid
flowchart TD
  U["Người dùng thật"] --> CR["CrUX: chỉ người dùng Chrome đủ điều kiện, trượt 28 ngày, p75"]
  U --> RUM["RUM: web-vitals trên trang của bạn, mọi trình duyệt hỗ trợ API"]
  CR --> PSI["PageSpeed Insights, Search Console, DevTools"]
  RUM --> DASH["Dashboard riêng: lọc theo route, thiết bị, bản deploy"]
  LAB["Lab: Lighthouse, Performance panel"] --> DBG["Gỡ lỗi: trace, flame chart, insight"]
  PSI --> P{"Chỉ số nào xấu ở p75?"}
  DASH --> P
  P --> DBG
  DBG --> V["Sửa rồi đối chiếu lại với field"]
```

### Tình huống thực chiến

Search Console báo nhóm URL trang sản phẩm "cần cải thiện" vì LCP trên mobile. Lighthouse trên máy dev lại cho điểm hiệu năng xanh. Team cãi nhau xem số nào đúng.

1. **Đo:** mở PageSpeed Insights cho một URL tiêu biểu. Phần trên là CrUX (field, p75 trong 28 ngày), phần dưới là Lighthouse (lab, một lần chạy). Ghi lại LCP p75 field của mobile.
2. **Khoanh vùng:** field xấu mà lab đẹp thì nghi điều kiện thật khác lab: mạng chậm hơn, máy yếu hơn, phần tử LCP khác (banner khuyến mãi chỉ hiện ở mobile), hoặc nhiều người vào trang qua redirect. Không suy đoán thêm được từ CrUX vì nó chỉ có số tổng hợp, nên cần RUM có attribution.
3. **Sửa đo lường trước:** gắn `web-vitals` bản attribution, gửi kèm route và loại thiết bị.
4. **Kiểm lại:** sau một tuần có đủ dữ liệu RUM, xem phần nào của LCP phình ra (mục 2). Sửa xong thì theo dõi CrUX. Vì CrUX là trung bình trượt 28 ngày, hiệu quả hiện dần chứ không ngay hôm sau.

```js
// RUM tối thiểu với web-vitals bản attribution (minh họa)
import { onLCP, onINP, onCLS } from 'web-vitals/attribution';

const queue = new Set();
function addToQueue(metric) { queue.add(metric); }
function flush() {
  if (queue.size === 0) return;
  const body = JSON.stringify([...queue].map((m) => ({
    name: m.name, value: m.value, rating: m.rating, id: m.id,
    navigationType: m.navigationType,          // có 'back-forward-cache'
    route: location.pathname,
    attribution: m.attribution,                // nên lọc bớt trường trước khi gửi
  })));
  navigator.sendBeacon('/rum', body);
  queue.clear();
}
onLCP(addToQueue); onINP(addToQueue); onCLS(addToQueue);
addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flush();
});
```

README của `web-vitals` khuyên gom vào hàng đợi rồi gửi khi trang bị ẩn hoặc gỡ. Nên nghe sự kiện `visibilitychange` thay cho `beforeunload` và `unload`, và dùng `navigator.sendBeacon()` vì nó gửi được cả lúc trang đang đóng ([web-vitals README](https://github.com/GoogleChrome/web-vitals)).

### Câu hỏi hay gặp

**Q1. Vì sao lấy p75 chứ không lấy trung bình hay p50?**
Web.dev chọn p75 của lượt tải trang, tách mobile và desktop. Nghĩa là ít nhất 3/4 lượt truy cập đạt ngưỡng ([web.dev Web Vitals](https://web.dev/articles/vitals)). Trung bình bị vài lượt cực xấu kéo lệch, còn p50 bỏ qua cả nửa số người dùng chậm hơn.
- *Hỏi dồn:* "Vậy có nên theo dõi p95, p99 không?" → Có, cho dashboard nội bộ, vì đuôi phân phối là nơi máy yếu và mạng tệ nằm 💭. Nhưng đánh giá đạt hay không đạt CWV thì dùng p75.

**Q2. Lighthouse 100 điểm mà Search Console vẫn báo LCP kém, vì sao?**
Search Console dùng CrUX, tức field. Lighthouse là lab: một máy, một mạng, cache lạnh, không tương tác. Phần tử LCP trong lab có thể khác phần tử người dùng thấy ([web.dev](https://web.dev/articles/lab-and-field-data-differences)). Điểm Lighthouse còn là tổng có trọng số của nhiều chỉ số, không phải CWV.
- *Hỏi dồn:* "Điểm Lighthouse tính thế nào?" → Trọng số hiện hành: TBT 30%, LCP 25%, CLS 25%, FCP 10%, Speed Index 10%. Xanh từ 90 trở lên ([Lighthouse scoring](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring)).

**Q3. Người dùng Safari có nằm trong CrUX không? Đo họ thế nào?**
Không, CrUX chỉ lấy Chrome đủ điều kiện ([methodology](https://developer.chrome.com/docs/crux/methodology)). Muốn thấy Safari và Firefox thì phải tự đo RUM. Theo README của `web-vitals`, `onLCP`, `onINP`, `onFCP`, `onTTFB` chạy trên Chromium, Firefox và Safari, còn `onCLS` chỉ chạy trên Chromium ([web-vitals](https://github.com/GoogleChrome/web-vitals)).
- *Hỏi dồn:* "Vậy CLS của người dùng Safari thì sao?" → Không đo trực tiếp bằng API được: dữ liệu tương thích MDN ghi `LayoutShift` chưa có ở Firefox và Safari. Sửa CLS dựa trên dữ liệu Chromium và lab, vì nguyên nhân CLS (ảnh thiếu kích thước, nội dung chèn muộn) thường không phụ thuộc trình duyệt 💭.

**Q4. SPA chuyển route bằng `pushState` thì CWV tính thế nào?**
INP và CLS được tính suốt vòng đời của một lượt xem trang, nên mọi tương tác và xê dịch sau nhiều lần chuyển route đều cộng vào **một** lượt đó ([web.dev INP](https://web.dev/articles/inp), [web.dev CLS](https://web.dev/articles/cls)). LCP ngừng ghi nhận khi người dùng tương tác ([web.dev LCP](https://web.dev/articles/lcp)), nên route sau không có LCP riêng. Đo CWV cho **soft navigation** (chuyển route không tải lại trang) mới là tính năng riêng: README `web-vitals` ghi chỉ hỗ trợ trên Chromium 151+.
- *Hỏi dồn:* "Hệ quả cho dashboard?" → Gắn route vào từng sự kiện INP qua attribution `interactionTarget`, đừng gán INP cho URL lúc trang mới tải 💭.

### Bẫy và đánh đổi

- Bẫy: tối ưu cho điểm Lighthouse thay vì cho p75 field. Điểm Lighthouse dao động theo A/B test, quảng cáo, extension, mạng; nên coi nó là một phân phối chứ không phải một con số ([Lighthouse scoring](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring)).
- Bẫy: dùng `reportAllChanges: true` ở production. README ghi việc đó không cần và không được khuyên dùng ([web-vitals](https://github.com/GoogleChrome/web-vitals)).
- Bẫy: gửi số đo trong `unload`. Vừa dễ mất dữ liệu, vừa làm trang mất bfcache (mục 8).
- Bẫy: không lọc trang tải ở tab nền. Công cụ của Google không báo LCP cho trang tải ở nền ([web.dev LCP](https://web.dev/articles/lcp)); `web-vitals` tự xử lý việc này, còn code tự viết bằng `PerformanceObserver` thì phải tự lọc.
- Bẫy: iframe. API của `web-vitals` không thấy nội dung bên trong `<iframe>`, kể cả iframe cùng origin, nên số RUM có thể lệch CrUX ([web-vitals](https://github.com/GoogleChrome/web-vitals)).
- Đánh đổi RUM tự làm và mua dịch vụ: tự làm thì rẻ và kiểm soát dữ liệu, nhưng phải tự lo lấy mẫu, lưu trữ, tính phân vị và dashboard 💭.

### Đọc sâu

- [web.dev: Web Vitals](https://web.dev/articles/vitals)
- [web.dev: Why lab and field data can be different](https://web.dev/articles/lab-and-field-data-differences)
- [GoogleChrome/web-vitals](https://github.com/GoogleChrome/web-vitals)

---

## 2. LCP: bốn phần và ưu tiên tải ảnh

### Cốt lõi

**Phần tử ứng viên LCP:** `<img>`, `<image>` trong `<svg>`, `<video>` (ảnh poster hoặc khung đầu), phần tử có ảnh nền nạp bằng `url()`, và khối chứa text. Chromium loại phần tử có `opacity: 0` và ảnh "entropy thấp" như placeholder. Trình duyệt ngừng báo ứng viên mới ngay khi người dùng chạm, cuộn hoặc bấm phím ([web.dev LCP](https://web.dev/articles/lcp)).

**Bốn phần của LCP** là xương sống của mọi câu trả lời về LCP ([web.dev, Optimize LCP](https://web.dev/articles/optimize-lcp)):

| Phần | Định nghĩa | Tỉ lệ gợi ý |
|---|---|---|
| TTFB | Từ lúc bắt đầu tải tới byte đầu của HTML | khoảng 40% |
| Resource load delay | Từ TTFB tới lúc **bắt đầu** tải tài nguyên LCP | dưới 10% |
| Resource load duration | Thời gian tải chính tài nguyên LCP | khoảng 40% |
| Element render delay | Từ lúc tải xong tới lúc phần tử LCP được vẽ | dưới 10% |

Web.dev nói rõ đây là hướng dẫn tương đối, đừng đổi thành mục tiêu mili giây tuyệt đối. Ý nghĩa thực tế: hai phần "delay" lẽ ra gần bằng 0. Nếu chúng lớn thì đó là **thời gian chết**: trình duyệt chưa biết phải tải ảnh, hoặc tải xong mà chưa vẽ được.

Nguyên nhân hay gặp của từng phần:

- **Load delay lớn** vì trình duyệt không thấy ảnh trong HTML ban đầu: `<img>` được JavaScript thêm vào, thư viện lazy-load giấu `src`/`srcset` trong thuộc tính `data-*`, hoặc ảnh là `background-image` trong CSS ([optimize LCP](https://web.dev/articles/optimize-lcp)). Ảnh LCP bị gắn `loading="lazy"` cũng thuộc nhóm này: trình duyệt phải chờ layout để biết ảnh có nằm trong viewport không. Web.dev viết thẳng: "Never lazy-load your LCP image".
- **Load duration lớn** vì ảnh quá nặng so với ô hiển thị, định dạng cũ, không qua CDN, hoặc phải tranh băng thông với nhiều tài nguyên khác (mục 7).
- **Render delay lớn** vì stylesheet hay script đồng bộ trong `<head>` chặn render, phần tử LCP còn chờ JavaScript mới được chèn vào DOM (CSR, thư viện A/B test giấu trang), hoặc main thread đang bận long task ([optimize LCP](https://web.dev/articles/optimize-lcp)).
- **TTFB lớn** vì redirect nhiều lần, cache CDN trượt (ví dụ do tham số URL độc nhất), server render chậm. TTFB cao có thể khiến LCP 2,5 s "khó hoặc không thể" đạt (cùng nguồn).

**Ưu tiên tải:**

- `fetchpriority="high"` trên `<img>` gần chắc là LCP. Đánh dấu ưu tiên cao cho quá một hai ảnh thì mất tác dụng ([optimize LCP](https://web.dev/articles/optimize-lcp)).
- Ngược lại, hạ ưu tiên ảnh ngoài màn hình như slide carousel bị ẩn để nhường băng thông.
- Ảnh LCP chỉ được tham chiếu từ CSS hay JS thì thêm `<link rel="preload">` có ưu tiên cao trong HTML.
- Hỗ trợ trình duyệt: `fetchpriority` trên `<img>` có ở Chrome 101, Firefox 132, Safari 17.2. `imagesrcset` trên `<link>` để preload ảnh responsive có ở Chrome 73, Firefox 78, Safari 17.2 (BCD).

### Sơ đồ

```mermaid
flowchart LR
  A["Bắt đầu điều hướng"] --> T["TTFB"]
  T --> LD["Load delay: chưa biết phải tải ảnh"]
  LD --> LU["Load duration: đang tải ảnh"]
  LU --> RD["Render delay: tải xong, chưa vẽ"]
  RD --> E["LCP"]
  T -.- F1["Sửa: CDN, cache HTML, bớt redirect, streaming"]
  LD -.- F2["Sửa: ảnh có trong HTML, preload, không lazy, fetchpriority"]
  LU -.- F3["Sửa: srcset, AVIF hoặc WebP, nén, CDN ảnh"]
  RD -.- F4["Sửa: bớt CSS và JS chặn render, SSR, chia long task"]
```

Cây quyết định khi gặp LCP xấu:

```mermaid
flowchart TD
  S["LCP p75 kém"] --> Q1{"Phần tử LCP là gì?"}
  Q1 -->|"Text"| TX["Thường do TTFB, CSS chặn render, font"]
  Q1 -->|"Ảnh"| Q2{"Phần nào lớn nhất?"}
  Q2 -->|"TTFB"| X1["Xem cache CDN, redirect, server"]
  Q2 -->|"Load delay"| X2{"Ảnh có trong HTML ban đầu?"}
  X2 -->|"Không"| X3["Đưa vào HTML hoặc preload"]
  X2 -->|"Có"| X4["Bỏ lazy, thêm fetchpriority high"]
  Q2 -->|"Load duration"| X5["Giảm byte: kích thước đúng ô, định dạng mới"]
  Q2 -->|"Render delay"| X6["Tìm CSS và JS chặn, long task, A/B test"]
```

### Tình huống thực chiến

Trang chủ có ảnh hero lớn. RUM báo LCP p75 mobile 3,8 s (số giả định). Attribution của `web-vitals` cho thấy `resourceLoadDelay` chiếm phần lớn.

1. **Đo:** bản attribution của `onLCP` trả `timeToFirstByte`, `resourceLoadDelay`, `resourceLoadDuration`, `elementRenderDelay`, kèm `target` và `url` của phần tử LCP ([web-vitals](https://github.com/GoogleChrome/web-vitals)). Gom theo route và thiết bị để biết phần nào phình.
2. **Khoanh vùng:** tái hiện trong Performance panel với throttling mạng và CPU. Insight "LCP request discovery" chỉ ra khi nào ảnh được phát hiện ([DevTools reference](https://developer.chrome.com/docs/devtools/performance/reference)). Ở đây hero là component carousel do JavaScript render, ảnh đầu dùng thư viện lazy-load với `data-src`: trình duyệt chỉ biết có ảnh sau khi bundle chạy xong.
3. **Sửa:**
   - Render slide đầu ngay trong HTML (SSR hoặc HTML tĩnh), bằng `<img>` thật có `src`/`srcset`.
   - Bỏ lazy-load cho slide đầu, thêm `fetchpriority="high"`.
   - Các slide sau giữ `loading="lazy"` và hạ ưu tiên.
4. **Kiểm lại:** trong trace, request ảnh hero phải bắt đầu ngay sau HTML, không còn chờ JavaScript. Ở field, `resourceLoadDelay` p75 giảm, rồi LCP p75 giảm theo trong vài tuần CrUX.

```html
<!-- Slide đầu: có trong HTML, ưu tiên cao, không lazy -->
<img src="/hero-800.avif"
     srcset="/hero-480.avif 480w, /hero-800.avif 800w, /hero-1600.avif 1600w"
     sizes="100vw" width="1600" height="900"
     fetchpriority="high" alt="...">

<!-- Ảnh LCP chỉ nằm trong CSS: báo sớm bằng preload -->
<link rel="preload" as="image" href="/banner.avif" fetchpriority="high">
```

### Câu hỏi hay gặp

**Q1. Có nên preload mọi ảnh trên màn hình đầu?**
Không. Preload và `fetchpriority="high"` lấy băng thông của tài nguyên khác. Web.dev nói đặt ưu tiên cao cho quá một hai ảnh thì không còn giúp giảm LCP ([optimize LCP](https://web.dev/articles/optimize-lcp)). Chỉ dùng cho tài nguyên LCP, và chỉ preload khi ảnh không tự hiện trong HTML.
- *Hỏi dồn:* "Phần tử LCP khác nhau giữa mobile và desktop thì sao?" → Preload có thuộc tính `media`, hoặc dùng `imagesrcset`/`imagesizes` để preload đúng biến thể. Tốt hơn hết là để ảnh LCP nằm sẵn trong HTML với `srcset`, vì preload scanner tự phát hiện 💭.

**Q2. LCP là text thì tối ưu gì?**
Không có resource load delay và load duration của ảnh, nên LCP gần như bằng TTFB cộng render delay. Thủ phạm thường là CSS chặn render, script đồng bộ trong `<head>` ([optimize LCP](https://web.dev/articles/optimize-lcp)), và font web làm chữ vô hình trong thời gian chặn (mục 7).
- *Hỏi dồn:* "Font với `font-display: swap` có làm LCP đổi phần tử không?" → Khối chữ được vẽ ngay bằng font dự phòng nên đã có ứng viên LCP. Khi font thật về và chữ vẽ lại, có thể sinh thêm entry; chi tiết tùy trình duyệt, cần đo 💭.

**Q3. SSR có tự động cải thiện LCP không?**
Không tự động. SSR đưa nội dung vào HTML nên giảm load delay và render delay cho phần tử LCP. Nhưng render trên server tốn thời gian, có thể làm TTFB tăng ([rendering on the web](https://web.dev/articles/rendering-on-the-web)). Phải xem phần nào đang lớn.
- *Hỏi dồn:* "Streaming có giúp không?" → Có, cho TTFB và FCP: server gửi `<head>` và khung trang sớm. Web.dev ghi lần flush sớm như vậy được tính là TTFB ([web.dev TTFB](https://web.dev/articles/ttfb)), nên trình duyệt bắt đầu tải CSS và ảnh LCP sớm hơn.

### Bẫy và đánh đổi

- Bẫy: `loading="lazy"` áp đại trà cho mọi `<img>` qua component dùng chung, kể cả ảnh hero.
- Bẫy: ảnh LCP là `background-image` trong CSS. Trình duyệt chỉ thấy nó sau khi tải và áp CSS.
- Bẫy: thư viện A/B test giấu trang (anti-flicker) cho tới khi chạy xong. Phần tử LCP đã tải nhưng render delay phình ra ([optimize LCP](https://web.dev/articles/optimize-lcp)).
- Bẫy: URL có tham số độc nhất (tracking) làm cache CDN trượt, TTFB tăng (cùng nguồn).
- Đánh đổi `fetchpriority="high"`: lợi cho ảnh LCP, nhưng nếu đoán sai phần tử LCP (bố cục khác nhau theo màn hình) thì lại lấy băng thông của ảnh thật 💭.
- Đánh đổi ảnh placeholder mờ: trông "có gì đó" sớm, nhưng Chromium bỏ qua ảnh entropy thấp khi chọn LCP ([web.dev LCP](https://web.dev/articles/lcp)), nên LCP vẫn tính theo ảnh thật.

### Đọc sâu

- [web.dev: Optimize Largest Contentful Paint](https://web.dev/articles/optimize-lcp)
- [web.dev: Largest Contentful Paint](https://web.dev/articles/lcp)

---

## 3. INP: ba pha, long task và nhường luồng

*Câu đã qua kiểm: [perf-03](../content/cau-hoi/hieu-nang/perf-03.md). Cơ chế event loop và cách chia lát bằng `scheduler.yield()` xem [js-runtime, mục 1](js-runtime.md#1-event-loop-trình-duyệt-microtask-long-task-rendering); `useDeferredValue`, `startTransition` xem [react, mục 5](react.md#5-concurrent-rendering-và-transition).*

### Cốt lõi

Mỗi tương tác có **ba pha** ([web.dev INP](https://web.dev/articles/inp), [optimize INP](https://web.dev/articles/optimize-inp)):

1. **Input delay** (độ trễ đầu vào): từ lúc người dùng tương tác tới khi event callback đầu tiên chạy. Pha này dài vì lúc đó main thread đang bận việc khác:
   - script đang tải và đánh giá trong lúc trang load,
   - timer,
   - tương tác trước chưa xong, khi người dùng bấm liên tiếp.
2. **Processing duration** (thời gian xử lý): chạy hết các event callback, ví dụ setState, lọc dữ liệu, render của framework.
3. **Presentation delay** (độ trễ hiển thị): từ khi callback xong tới khi khung hình kế tiếp hiện ra. Gồm style, layout, paint. DOM càng lớn thì pha này càng dài.

Mỗi pha có cách sửa riêng, nên câu trả lời Senior phải bắt đầu bằng "pha nào phình". Theo web.dev:

- **Input delay:** giảm việc trên main thread, nhất là long task lúc tải trang.
- **Processing:** trong callback chỉ làm phần cần cho khung hình kế tiếp, phần còn lại hoãn sang task khác. Mẫu web.dev đưa ra là cập nhật UI xong thì đặt `setTimeout` bên trong callback của `requestAnimationFrame`, để việc còn lại chạy sau khung hình kế tiếp.
- **Presentation:** giữ DOM nhỏ, dùng `content-visibility` cho phần ngoài màn hình. Tránh **layout thrashing**, tức ghi style rồi đọc kích thước ngay trong cùng task, làm trình duyệt phải layout đồng bộ.

Web.dev còn nêu một điểm hay bị bỏ qua: HTML do server stream về được parse từng phần và trình duyệt nhường luồng giữa chừng. HTML do JavaScript dựng ra, như ở nhiều SPA, thì có thể chặn main thread tới khi parse và render xong ([optimize INP](https://web.dev/articles/optimize-inp)).

**Long task** là task chiếm main thread từ 50 ms trở lên. Cách chia việc ([optimize long tasks](https://web.dev/articles/optimize-long-tasks)):

- Nhường bằng `scheduler.yield()`: phần tiếp theo được ưu tiên chạy trước các task cùng loại đang chờ.
- Fallback là `setTimeout`: phần còn lại bị xếp ra cuối hàng đợi.
- Chỉ nhường khi đã chạy quá một hạn, thường là 50 ms.
- Web.dev không còn khuyên dùng `isInputPending()`.

Theo BCD, `scheduler.yield()` có từ Chrome 129 và Firefox 142, Safari chưa có. Vì vậy vẫn phải phát hiện tính năng và có fallback.

### Sơ đồ

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant M as Main thread
  participant R as Rendering
  U->>M: bấm nút
  Note over M: Input delay: còn đang chạy task khác
  M->>M: event callback: cập nhật state, chỉ việc cần cho khung hình
  Note over M: Processing duration
  M->>R: style, layout, paint
  Note over R: Presentation delay
  R-->>U: khung hình kế tiếp, INP dừng đếm ở đây
  M->>M: việc không gấp: analytics, đồng bộ, đã hoãn sang task sau
```

Chọn cách sửa theo pha:

```mermaid
flowchart TD
  S["INP kém ở p75"] --> A["Attribution: interactionTarget, 3 pha, longAnimationFrameEntries"]
  A --> Q{"Pha nào lớn nhất?"}
  Q -->|"Input delay"| I1{"Xảy ra lúc tải trang?"}
  I1 -->|"Có"| I2["Bớt và chia script lúc load, hoãn third-party, hydration nhỏ hơn"]
  I1 -->|"Không"| I3["Tìm task nền: timer, polling, tương tác trước"]
  Q -->|"Processing"| P1["Chỉ làm việc cho khung hình kế tiếp, phần còn lại yield"]
  P1 --> P2["Framework: xem React Profiler, transition, memo"]
  Q -->|"Presentation"| R1["DOM nhỏ lại, content-visibility, tránh layout thrashing"]
```

### Tình huống thực chiến

Trang tìm kiếm có INP p75 là 480 ms (số giả định của [perf-03](../content/cau-hoi/hieu-nang/perf-03.md)). Mỗi phím gõ lọc lại danh sách hàng nghìn dòng.

1. **Đo:** gom RUM theo `interactionTarget` của attribution INP để biết đúng phần tử gây chậm. Ở đây là ô tìm kiếm. Xem ba pha `inputDelay`, `processingDuration`, `presentationDelay` ([web-vitals](https://github.com/GoogleChrome/web-vitals)).
2. **Khoanh vùng:** tái hiện trong Performance panel với CPU throttling 4x. Mỗi phím ứng với một long task có tam giác đỏ ([DevTools reference](https://developer.chrome.com/docs/devtools/performance/reference)). Mở ra thấy hàm lọc và render cả danh sách. Dùng React Profiler để biết component nào render ([react, mục 2](react.md#2-render-memo-và-react-compiler)).
3. **Sửa:** ô nhập cập nhật ngay. Danh sách bọc `memo` và render từ `useDeferredValue`. Request mạng thì debounce. Danh sách dài thì virtualize để bớt node DOM. Repro của perf-03 bằng JavaScript thuần cho thấy chỉ cần đẩy việc lọc ra khỏi trình xử lý sự kiện (debounce bằng `setTimeout`) là INP đã chuyển từ nhóm kém sang nhóm tốt khi CPU chậm 4 lần.
4. **Kiểm lại:** profile lại với cùng mức throttle. Sau deploy theo dõi INP p75 field của route đó.

Mẫu "vẽ trước, làm sau" trong một handler không dùng framework:

```js
// Minh họa: phản hồi thị giác trước, việc nặng sau khung hình kế tiếp
button.addEventListener('click', () => {
  button.classList.add('is-loading');        // việc cần cho khung hình kế tiếp
  requestAnimationFrame(() => {
    setTimeout(() => {                       // chạy sau khi khung hình đã vẽ
      recalculateEverything();               // nếu vẫn dài: chia lát + scheduler.yield()
      sendAnalytics();
    }, 0);
  });
});
```

### Câu hỏi hay gặp

**Q1. TBT thấp trong Lighthouse có đảm bảo INP tốt không?**
Không. TBT chỉ là chỉ số thay thế trong lab, vì Lighthouse không có tương tác ([web.dev Web Vitals](https://web.dev/articles/vitals)). TBT đo main thread bị chặn lúc tải. INP đo những tương tác thật trong suốt phiên, kể cả lúc mở dropdown ở phút thứ năm. Một handler chậm sau khi tải xong không làm TBT đổi chút nào.
- *Hỏi dồn:* "Vậy đo INP ở lab thế nào?" → Tự tương tác trong Performance panel. Panel hiện INP cục bộ và liệt kê từng tương tác kèm các pha ([Performance overview](https://developer.chrome.com/docs/devtools/performance/overview)). Trong CI thì dùng Lighthouse user flow hoặc Playwright kèm `web-vitals` 💭.

**Q2. `await` trong handler có giúp INP không?**
Chỉ khi nó tạo ranh giới task thật. `await` một Promise đã sẵn sàng chỉ xếp microtask, vẫn nằm trong cùng task ([js-runtime, mục 1](js-runtime.md#1-event-loop-trình-duyệt-microtask-long-task-rendering)). Cần `scheduler.yield()` hoặc `setTimeout` để trình duyệt có cơ hội vẽ.
- *Hỏi dồn:* "Nhường sau mỗi phần tử có tốt hơn không?" → Không, mỗi lần nhường có chi phí. Gom việc và chỉ nhường khi đã chạy quá hạn khoảng 50 ms ([optimize long tasks](https://web.dev/articles/optimize-long-tasks)).

**Q3. INP xấu nhưng chỉ ở vài giây đầu sau khi tải. Nguyên nhân thường là gì?**
Input delay: người dùng bấm lúc main thread còn parse, compile và chạy bundle lớn, hoặc đang hydrate. Script lớn có thể tạo long task làm chậm phản hồi trong lúc tải ([optimize INP](https://web.dev/articles/optimize-inp)). Hydration có thể ảnh hưởng xấu đáng kể tới TBT và INP ([rendering on the web](https://web.dev/articles/rendering-on-the-web)).
- *Hỏi dồn:* "Sửa thế nào?" → Bớt JavaScript lúc đầu bằng code splitting (mục 6). Đẩy script bên thứ ba ra sau. Với React, Server Components giúp code của component chỉ hiển thị không xuống trình duyệt ([react, mục 7](react.md#7-server-components-ssr-và-hydration)).

**Q4. Khi nào đưa việc sang Web Worker?**
Khi việc nặng không cần DOM, như parse, lọc hay tính toán. Đừng quên chi phí sao chép dữ liệu khi gửi qua lại ([js-runtime, mục 1](js-runtime.md#1-event-loop-trình-duyệt-microtask-long-task-rendering)). Nếu phần chậm là render DOM (pha presentation) thì worker không giúp gì.

### Bẫy và đánh đổi

- Bẫy: tối ưu JavaScript trong khi pha lớn nhất là presentation delay. DOM 20 000 node thì handler nhanh mấy cũng chậm 💭.
- Bẫy: layout thrashing trong vòng lặp, tức đọc `offsetHeight` ngay sau khi đổi style. Gom phần đọc riêng, phần ghi riêng ([optimize INP](https://web.dev/articles/optimize-inp)). LoAF có trường `forcedStyleAndLayoutDuration` để bắt lỗi này ở field (mục 5).
- Bẫy: chỉ nhìn INP tổng của trang. Một ô tìm kiếm chậm đủ kéo INP cả trang lên ([perf-03](../content/cau-hoi/hieu-nang/perf-03.md)). Phải nhìn theo phần tử.
- Đánh đổi `scheduler.yield()` và `setTimeout`: `yield()` giữ thứ tự ưu tiên tốt hơn nhưng Safari chưa có. Fallback `setTimeout` thì phần còn lại có thể bị task khác chen trước ([optimize long tasks](https://web.dev/articles/optimize-long-tasks)).
- Đánh đổi hoãn việc: UI phản hồi nhanh hơn nhưng dữ liệu "chạy theo sau". Cần chỉ báo "đang cập nhật" và xử lý trường hợp người dùng bấm tiếp khi lượt trước chưa xong 💭.

### Đọc sâu

- [web.dev: Optimize INP](https://web.dev/articles/optimize-inp)
- [web.dev: Optimize long tasks](https://web.dev/articles/optimize-long-tasks)
- [web.dev: Interaction to Next Paint](https://web.dev/articles/inp)

---

## 4. CLS: session window và giữ chỗ

### Cốt lõi

Theo [web.dev CLS](https://web.dev/articles/cls):

- **Điểm mỗi lần xê dịch** = *impact fraction* (tỉ lệ viewport bị ảnh hưởng) × *distance fraction* (quãng dịch chuyển so với viewport).
- **CLS** không còn là tổng mọi xê dịch suốt đời trang như cách tính cũ. Nó là **đợt (session window)** có tổng điểm lớn nhất. Một đợt gồm các xê dịch cách nhau dưới 1 giây, cả đợt dài tối đa 5 giây. Nhờ vậy trang mở lâu như SPA không bị phạt dồn.
- **Xê dịch do người dùng chủ động không tính.** Xê dịch trong vòng 500 ms sau một input rời rạc (chạm, click, bấm phím) có cờ `hadRecentInput` và bị loại. Cuộn, kéo, pinch-zoom không được coi là input gần đây.
- **Animation bằng `transform`** (`scale`, `translate`) không gây layout shift. Đổi `top`, `left`, `width`, `height` thì có.

Nguyên nhân phổ biến ([optimize CLS](https://web.dev/articles/optimize-cls)):

- ảnh, video thiếu kích thước,
- quảng cáo, embed, iframe không giữ chỗ,
- nội dung chèn động như banner cookie hay "có bản mới",
- font web đổi metric khi tải xong,
- animation đổi thuộc tính bố cục.

Cách sửa chung là **giữ chỗ trước**:

- ảnh có thuộc tính `width`/`height` hoặc CSS `aspect-ratio`,
- vùng quảng cáo có `min-height`, và không thu gọn khi quảng cáo không về,
- banner phủ lên nội dung thay vì đẩy nội dung xuống,
- font dùng `size-adjust` hoặc `font-display: optional`.

Trang được khôi phục từ bfcache không lặp lại các xê dịch lúc tải (cùng nguồn).

### Sơ đồ

```mermaid
stateDiagram-v2
  [*] --> ChoXeDich
  ChoXeDich --> TrongDot: có layout shift, không có input gần đây
  ChoXeDich --> ChoXeDich: shift trong 500 ms sau click hoặc phím, bị loại
  TrongDot --> TrongDot: shift tiếp, cách lần trước dưới 1 s, đợt chưa quá 5 s
  TrongDot --> DongDot: im lặng từ 1 s hoặc đợt đã đủ 5 s
  DongDot --> ChoXeDich: so tổng điểm đợt với đợt lớn nhất
  ChoXeDich --> [*]: trang ẩn, báo CLS là đợt lớn nhất
```

### Tình huống thực chiến

Trang bài viết có CLS p75 0,28, kém (số giả định). Lighthouse lại báo CLS gần 0.

1. **Đo:** PageSpeed Insights cho thấy CrUX cao mà Lighthouse thấp. Web.dev nói khoảng cách lớn như vậy gợi ý xê dịch xảy ra **sau** khi tải, như khi cuộn hay khi nội dung về muộn ([optimize CLS](https://web.dev/articles/optimize-cls)). Attribution `largestShiftTarget` của `onCLS` chỉ ra phần tử dịch nhiều nhất ([web-vitals](https://github.com/GoogleChrome/web-vitals)). Ở đây đó là khối nội dung ngay dưới quảng cáo giữa bài.
2. **Khoanh vùng:** tái hiện trong Performance panel và **cuộn qua** vùng quảng cáo. Track Layout shifts và insight "layout shift culprits" chỉ ra quảng cáo chèn vào có chiều cao 0 rồi nở ra ([optimize CLS](https://web.dev/articles/optimize-cls)).
3. **Sửa:**
   - Slot quảng cáo có `min-height` bằng kích thước phổ biến nhất.
   - Không có quảng cáo thì hiện placeholder chứ không thu slot về 0.
   - Ảnh trong bài từ CMS được bổ sung `width`/`height`.
4. **Kiểm lại:** cuộn lại trong DevTools, track Layout shifts không còn cụm lớn. Theo dõi CLS field theo `largestShiftTarget`.

```css
/* Giữ chỗ cho slot quảng cáo và ảnh nhúng */
.ad-slot { min-height: 250px; }
.embed  { aspect-ratio: 16 / 9; width: 100%; }
img     { max-width: 100%; height: auto; } /* kèm width/height trong HTML để trình duyệt tính tỉ lệ */
```

### Câu hỏi hay gặp

**Q1. Bấm "Xem thêm" làm nội dung đẩy xuống, có bị tính CLS không?**
Không, nếu xê dịch xảy ra trong 500 ms sau cú click: nó có `hadRecentInput` và bị loại ([web.dev CLS](https://web.dev/articles/cls)). Nhưng nếu click gọi API rồi 2 giây sau nội dung mới chèn vào thì đã quá 500 ms và **có** tính.
- *Hỏi dồn:* "Sửa thế nào?" → Phản hồi ngay trong 500 ms bằng skeleton có chiều cao xấp xỉ, rồi thay nội dung vào đúng chỗ đó 💭.

**Q2. Vì sao animation `transform` không tính CLS mà `top` thì có?**
`transform` không làm đổi vị trí bố cục của phần tử, nên không sinh layout shift ([web.dev CLS](https://web.dev/articles/cls)). Animation `top`/`left` thay đổi layout ở mỗi khung hình. Đổi `box-shadow` hay `box-sizing` cũng có thể gây layout ([optimize CLS](https://web.dev/articles/optimize-cls)).

**Q3. Ảnh responsive với `width: 100%` thì `width`/`height` trong HTML có còn ý nghĩa không?**
Có. Trình duyệt dùng hai thuộc tính đó để tính tỉ lệ khung trước khi ảnh về, kết hợp với CSS `height: auto` để giữ đúng chỗ. Đây là lời khuyên đầu tiên của web.dev ([optimize CLS](https://web.dev/articles/optimize-cls)). BCD có mục riêng `aspect_ratio_computed_from_attributes` cho hành vi này của `<img>`.

### Bẫy và đánh đổi

- Bẫy: chỉ đo CLS bằng Lighthouse. Lab chỉ tính xê dịch trên màn hình đầu và trong lúc tải ([web.dev](https://web.dev/articles/lab-and-field-data-differences)).
- Bẫy: banner cookie, thông báo "có bản mới" chèn ở đầu trang và đẩy mọi thứ xuống. Nên phủ lên (overlay) hoặc giữ chỗ từ đầu ([optimize CLS](https://web.dev/articles/optimize-cls)).
- Bẫy: icon font. Web.dev nói icon font dễ gây xê dịch hơn, nên thay bằng SVG ([font best practices](https://web.dev/articles/font-best-practices)).
- Đánh đổi giữ chỗ cố định: an toàn cho CLS, nhưng khi nội dung thật ngắn hơn thì để lại khoảng trống. Chọn kích thước phổ biến nhất và chấp nhận 💭.
- Đánh đổi `font-display: optional` (mục 7): gần như không xê dịch, nhưng font thương hiệu có thể không hiện ở lần đầu.

### Đọc sâu

- [web.dev: Cumulative Layout Shift](https://web.dev/articles/cls)
- [web.dev: Optimize CLS](https://web.dev/articles/optimize-cls)

---

## 5. Công cụ chẩn đoán: Performance panel, LoAF, Lighthouse

### Cốt lõi

**Performance panel** của Chrome DevTools ([overview](https://developer.chrome.com/docs/devtools/performance/overview), [reference](https://developer.chrome.com/docs/devtools/performance/reference)):

- **Live metrics:** vừa mở panel là thấy LCP và CLS cục bộ. INP hiện sau khi bạn tương tác. Có thể lấy dữ liệu CrUX để so số máy mình với số field, và ánh xạ origin dev sang origin production.
- **Hai tab liệt kê:** tab Interactions liệt kê từng tương tác kèm các pha, tab Layout shifts liệt kê từng xê dịch kèm điểm.
- **Insights:** sidebar liệt kê vấn đề tìm thấy trong trace, ví dụ các phần của LCP và INP, LCP request discovery, third parties, JavaScript cũ hoặc trùng lặp. Bấm vào một insight thì sự kiện liên quan được tô sáng trong trace.
- **Main track:** flame chart, trục ngang là thời gian, trục dọc là call stack. Long task có tam giác đỏ, phần vượt 50 ms tô đỏ.
- **Lọc nhiễu:** "Dim 3rd parties" làm mờ script bên thứ ba. Ignore list thu gọn script thư viện.
- **Throttling:** tính tương đối theo máy bạn. DevTools nói không thể giả lập đúng CPU điện thoại. Có preset **Calibrate** để gần với máy tầm thấp và tầm trung hơn.

**Long Animation Frames API (LoAF)** đo **khung hình** bị trễ, không đo từng task:

- Một long animation frame là khung hình mà lần cập nhật render bị trễ quá 50 ms. Có từ Chrome 123. Đăng ký qua `PerformanceObserver` với type `long-animation-frame` ([LoAF](https://developer.chrome.com/docs/web-platform/long-animation-frames)).
- **Khác Long Tasks API:** Long Tasks chỉ cho `startTime` và `duration` của từng task trên 50 ms. LoAF bắt được cả trường hợp nhiều task nhỏ cộng lại làm trễ khung hình.
- **Trường của entry:** `blockingDuration`, `renderStart`, `styleAndLayoutStart`, và mảng `scripts` cho các script chạy trên 5 ms.
- **Trường của mỗi script:** `invoker`, `invokerType` (ví dụ `event-listener`), `sourceURL`, `sourceFunctionName`, `forcedStyleAndLayoutDuration`. Attribution chỉ có cho script trên main thread của trang, kể cả iframe cùng origin.

Chưa có API nối trực tiếp một entry INP với LoAF của nó. `web-vitals` từ v4 gắn các LoAF giao với tương tác vào `longAnimationFrameEntries` của attribution INP. Theo BCD, LoAF và Long Tasks hiện chỉ có trên Chromium, nên dữ liệu chẩn đoán này chỉ đại diện người dùng Chromium.

**Lighthouse** là công cụ lab, chấm điểm theo trọng số TBT 30%, LCP 25%, CLS 25%, FCP 10%, Speed Index 10% ([scoring](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring)). Lighthouse 12 chuyển báo cáo sang hiển thị "insight" giống Performance panel. Lighthouse 13 bỏ các audit cũ khỏi báo cáo và JSON, như `uses-rel-preload` hay `offscreen-images`, và ánh xạ một số audit sang audit insight mới, ví dụ `layout-shifts` thành `cls-culprits-insight` ([Lighthouse 13](https://developer.chrome.com/blog/lighthouse-13-0)). Script CI nào đọc ID audit cũ cần cập nhật.

### Sơ đồ

```mermaid
flowchart TD
  Q{"Đang ở đâu?"} -->|"Máy dev"| P["Performance panel: live metrics, ghi trace"]
  Q -->|"CI"| LH["Lighthouse hoặc LHCI: lab, số ổn định hơn nếu chạy nhiều lần"]
  Q -->|"Production"| RUM["web-vitals attribution + LoAF"]
  P --> P1["Insights: LCP và INP theo phần, request discovery, third parties"]
  P --> P2["Main track: long task tam giác đỏ, flame chart"]
  RUM --> R1["INP: interactionTarget, 3 pha"]
  RUM --> R2["LoAF: scripts, sourceURL, invokerType, forced layout"]
  R2 --> P
  LH --> B["Budget và assertion: chặn hồi quy"]
```

### Tình huống thực chiến

INP p75 xấu dần sau mỗi bản phát hành. Không ai tái hiện được trên máy dev.

1. **Đo:** thêm LoAF vào RUM, chỉ gửi những khung hình dài nhất để giữ payload nhỏ.
2. **Khoanh vùng:** gom theo `sourceURL` và `invokerType`. Kết quả cho thấy phần lớn thời gian nằm trong một script chat bên thứ ba chạy theo `event-listener` cho mọi click (giả định). `forcedStyleAndLayoutDuration` cao gợi ý script đó đọc layout sau khi ghi.
3. **Sửa:**
   - Tải widget chat khi người dùng mở chat, thay vì lúc tải trang.
   - Với script nội bộ, tách đọc và ghi layout.
4. **Kiểm lại:** trong Performance panel bật "Dim 3rd parties" để thấy phần của mình. Ở field, tỉ lệ LoAF có `sourceURL` của script chat giảm, INP p75 giảm.

```js
// Minh họa: ghi lại khung hình dài và script đóng góp nhiều nhất
const observer = new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.blockingDuration < 100) continue;           // chỉ giữ khung hình rất dài
    const top = [...entry.scripts]
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 3)
      .map((s) => ({
        src: s.sourceURL, fn: s.sourceFunctionName, type: s.invokerType,
        dur: Math.round(s.duration), forcedLayout: Math.round(s.forcedStyleAndLayoutDuration),
      }));
    addToQueue({ name: 'LoAF', blocking: entry.blockingDuration, top });
  }
});
if (PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame')) {
  observer.observe({ type: 'long-animation-frame', buffered: true });
}
```

### Câu hỏi hay gặp

**Q1. LoAF khác Long Tasks API thế nào? Vì sao cần cả hai?**
Long Tasks báo từng task trên 50 ms, attribution sơ sài. LoAF đo cả khung hình, nên thấy được nhiều task nhỏ cộng lại làm trễ việc vẽ. LoAF có thêm mốc `renderStart`, `styleAndLayoutStart` và danh sách script kèm nguồn. Chrome không có kế hoạch bỏ Long Tasks ([LoAF](https://developer.chrome.com/docs/web-platform/long-animation-frames)).
- *Hỏi dồn:* "LoAF có cho biết script nào gây INP không?" → Không nối trực tiếp. Phải ghép theo thời gian. `web-vitals` v4 trở lên làm sẵn việc này qua `longAnimationFrameEntries` (cùng nguồn).

**Q2. Profile trên MacBook không thấy long task, có nghĩa là ổn?**
Không. Throttling tính theo máy bạn và không giả lập đúng CPU điện thoại. Dùng preset Calibrate để gần máy tầm thấp hơn ([reference](https://developer.chrome.com/docs/devtools/performance/reference), [overview](https://developer.chrome.com/docs/devtools/performance/overview)). Số lab chỉ dùng để so trước và sau, field mới là thước đo thật.

**Q3. Điểm Lighthouse dao động 10 điểm giữa hai lần chạy, có phải Lighthouse lỗi?**
Phần lớn dao động đến từ điều kiện chạy: A/B test, quảng cáo, định tuyến mạng, extension, antivirus ([scoring](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring)). Trong CI, chạy nhiều lần rồi lấy median (mục 10).

### Bẫy và đánh đổi

- Bẫy: profile ở bản dev. React dev build chậm hơn nhiều, và Profiler mặc định tắt ở production ([react, mục 2](react.md#2-render-memo-và-react-compiler)). Đo hiệu năng trên bản build production.
- Bẫy: profile có extension của trình duyệt. Nên dùng profile Chrome sạch hoặc cửa sổ ẩn danh 💭.
- Bẫy: script CI đọc audit cũ của Lighthouse đã bị bỏ ở bản 13 ([Lighthouse 13](https://developer.chrome.com/blog/lighthouse-13-0)).
- Đánh đổi gửi LoAF lên RUM: có attribution theo script ở field, đổi lại payload lớn hơn. Bộ đệm `long-animation-frame` giới hạn 200 entry, nên dùng observer thay vì đọc `getEntriesByType` ([LoAF](https://developer.chrome.com/docs/web-platform/long-animation-frames)).
- `sourceURL` của script khác origin vẫn có, nhưng chi tiết bên trong bị hạn chế. LoAF chỉ attribution script trên main thread và iframe cùng origin.

### Đọc sâu

- [Chrome DevTools: Performance features reference](https://developer.chrome.com/docs/devtools/performance/reference)
- [Chrome: Long Animation Frames API](https://developer.chrome.com/docs/web-platform/long-animation-frames)
- [Lighthouse performance scoring](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring)

---

## 6. Bundle JavaScript: code splitting, tree shaking, analyzer

*Điều kiện để tree shaking chạy (ESM, `sideEffects`, barrel file) và lỗi chunk sau deploy đã có ở [js-runtime, mục 8](js-runtime.md#8-module-esm-dual-package-tree-shaking-chunk-lỗi-import-vòng). Mục này nói về cái giá hiệu năng và cách đo.*

### Cốt lõi

JavaScript tốn hai lần: **byte trên mạng** và **thời gian trên main thread** để parse, compile, chạy. Script lớn có thể tạo long task làm chậm phản hồi trong lúc tải ([optimize INP](https://web.dev/articles/optimize-inp)). Vì vậy giảm bundle giúp cả LCP (bớt cạnh tranh băng thông, bớt render delay khi trang render bằng JS) lẫn INP (bớt input delay lúc tải).

**Code splitting** (tách bundle) dựa trên `import()` động:

- Bundler tách module được import động ra chunk riêng.
- Vite tự viết lại lời gọi `import()` kèm bước preload các chunk chung, để chúng tải song song thay vì thêm một vòng mạng. CSS dùng trong chunk async cũng được tách ra file riêng ([Vite features](https://vite.dev/guide/features)).
- Ở React, `lazy(() => import('./X'))` phải khai báo ở cấp module, không khai báo trong component (nếu không state bị reset mỗi lần render). Bọc trong `<Suspense>` để có fallback. Promise và kết quả được cache nên `load` chỉ gọi một lần ([react.dev lazy](https://react.dev/reference/react/lazy)).

Ranh giới tách hợp lý nhất thường là **route**, rồi tới các khối nặng hiếm dùng như editor, biểu đồ hay dialog 💭.

**Đo bundle:**

- **Analyzer** dạng treemap (`webpack-bundle-analyzer`, `rollup-plugin-visualizer`) cho biết module nào chiếm chỗ trong chunk nào.
- **Tab Coverage** của DevTools cho biết bao nhiêu byte đã tải mà không chạy.
- Insight "legacy and duplicated JavaScript" trong Performance panel bắt polyfill thừa và thư viện bị gộp trùng ([reference](https://developer.chrome.com/docs/devtools/performance/reference)).
- webpack có `performance.hints`, mặc định `'warning'` ở mode production. Ngưỡng `maxAssetSize` và `maxEntrypointSize` mặc định đều là 250 000 byte ([webpack performance](https://webpack.js.org/configuration/performance/)).

**Script bên thứ ba** ([MDN `<script>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script)):

- `async`: tải song song với parse, chạy ngay khi tải xong, không đảm bảo thứ tự.
- `defer`: chạy theo thứ tự trong tài liệu, sau khi parse xong và trước `DOMContentLoaded`.
- Script `type="module"` mặc định đã defer.
- `defer` không có tác dụng với script inline.

### Sơ đồ

```mermaid
flowchart LR
  E["Entry: main.js"] --> V["vendor chung: react, router"]
  E --> R1["route Trang chủ"]
  E -.->|"import() khi vào route"| R2["route Báo cáo"]
  R2 -.->|"import() khi bấm Xuất file"| X["thư viện xuất Excel"]
  R2 -.->|"import() khi mở tab"| C["thư viện biểu đồ"]
  E -.->|"sau khi tải xong, khi mở chat"| T["widget chat bên thứ ba"]
```

Quy trình giảm bundle:

```mermaid
flowchart TD
  A["Đo: analyzer trên build production, Coverage"] --> B{"Thứ gì to?"}
  B -->|"Thư viện chỉ dùng ở vài route"| S1["import() theo route hoặc theo hành động"]
  B -->|"Thư viện kéo cả gói"| S2["Import theo đường con, kiểm sideEffects, bỏ barrel"]
  B -->|"Trùng phiên bản"| S3["Dedupe lockfile, bỏ polyfill thừa"]
  B -->|"Third-party"| S4["Hoãn tới khi cần, defer hoặc async"]
  S1 --> V["Đo lại và đặt budget trong CI"]
  S2 --> V
  S3 --> V
  S4 --> V
```

### Tình huống thực chiến

Sau ba tháng, JavaScript ban đầu của dashboard tăng gấp đôi. INP lúc tải xấu đi (số giả định).

1. **Đo:** build production, mở analyzer. Thấy thư viện biểu đồ và thư viện xử lý ngày tháng đầy đủ locale nằm trong entry chunk. Tab Coverage cho thấy phần lớn byte của entry không chạy ở trang chủ.
2. **Khoanh vùng:**
   - Thư viện biểu đồ bị import tĩnh trong một component dùng chung ở layout.
   - Toàn bộ locale bị kéo vào qua một barrel file.
3. **Sửa:**
   - Component biểu đồ chuyển sang `lazy()` ở cấp route.
   - Thư viện ngày tháng import đúng locale cần.
   - Barrel file thay bằng import trực tiếp.
4. **Kiểm lại:** chạy lại analyzer, entry chunk nhỏ đi. Thêm `size-limit` vào CI (mục 10) để lần sau PR thêm import tĩnh bị chặn ngay.

```js
// Tách theo hành động: thư viện chỉ tải khi người dùng thật sự bấm
exportButton.addEventListener('click', async () => {
  exportButton.disabled = true;                      // phản hồi ngay cho INP
  const { exportToXlsx } = await import('./export-xlsx.js');
  await exportToXlsx(currentRows);
  exportButton.disabled = false;
});
```

### Câu hỏi hay gặp

**Q1. Tách càng nhiều chunk càng tốt?**
Không. Mỗi chunk là một request và một bước chờ. Chunk tải khi cần thì người dùng phải chờ mạng đúng lúc bấm. Vite giảm bớt việc này bằng cách preload chunk chung song song ([Vite](https://vite.dev/guide/features)). Tách theo route và theo khối nặng hiếm dùng, đừng tách từng component nhỏ 💭.
- *Hỏi dồn:* "Làm sao bớt độ trễ khi vào route lazy?" → Prefetch khi rê chuột hoặc khi link vào viewport, hoặc khi trình duyệt rảnh 💭.

**Q2. Tree shaking không bỏ được code, kiểm tra gì?**
Kiểm tra module có phải ESM không, `sideEffects` khai đúng chưa, có barrel file không, và có đang xem bản build production không ([js-runtime, mục 8](js-runtime.md#8-module-esm-dual-package-tree-shaking-chunk-lỗi-import-vòng)).

**Q3. `async` hay `defer` cho script analytics?**
Script độc lập, không phụ thuộc thứ tự thì `async` được. Script cần DOM đã parse xong hoặc phụ thuộc script khác thì dùng `defer` ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script)). Lưu ý `async` vẫn có thể chạy giữa lúc parse và chiếm main thread đúng lúc trang đang render. Script không cần cho lần tải đầu thì tốt nhất nạp sau sự kiện `load` hoặc khi người dùng cần 💭.

### Bẫy và đánh đổi

- Bẫy: đo bundle ở bản dev, nơi tree shaking và minify chưa chạy đầy đủ.
- Bẫy: chỉ nhìn kích thước nén. Thời gian parse và compile phụ thuộc kích thước **sau giải nén**. Đặt budget cho cả hai 💭.
- Bẫy: `lazy()` khai trong component, state bị reset mỗi lần render ([react.dev lazy](https://react.dev/reference/react/lazy)).
- Bẫy: chunk lỗi sau deploy khi tab cũ xin chunk đã bị xóa ([js-runtime, mục 8](js-runtime.md#8-module-esm-dual-package-tree-shaking-chunk-lỗi-import-vòng)).
- Đánh đổi ít chunk và nhiều chunk: ít chunk thì nén tốt hơn và ít request, nhưng một thay đổi nhỏ làm mất cache cả chunk to. Nhiều chunk thì cache bền hơn nhưng nhiều vòng chờ hơn 💭.

### Đọc sâu

- [Vite: Features, async chunk loading](https://vite.dev/guide/features)
- [react.dev: lazy](https://react.dev/reference/react/lazy)
- [webpack: performance hints](https://webpack.js.org/configuration/performance/)

---

## 7. Ảnh và font

### Cốt lõi

**Ảnh responsive** ([MDN Responsive images](https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Responsive_images)):

- `srcset` với mô tả `w` khai báo chiều rộng thật của từng biến thể. `sizes` khai báo **độ rộng ô** ảnh sẽ chiếm theo media condition. Trình duyệt chọn biến thể dựa vào ô đó, mật độ điểm ảnh, zoom.
- Trình duyệt dừng ở media condition **đầu tiên** khớp, nên thứ tự trong `sizes` quan trọng.
- Thiếu `sizes` thì mặc định là `100vw`. Ảnh nhỏ trong lưới sẽ tải bản quá to.
- Mô tả `x` (`1.5x`, `2x`) dành cho ảnh có kích thước CSS cố định.
- `<picture>` với `media` dùng khi cần cắt khung khác nhau theo bố cục (art direction). `<source type="image/avif">` cho phép thử định dạng mới, có fallback về `<img>`.
- Trình duyệt chọn ảnh **trước** khi CSS và JS chạy, vì preload scanner tải ảnh sớm. Nên đừng "đo viewport bằng JS rồi đổi `src`": ảnh gốc đã tải rồi.

**Định dạng** (BCD):

| Định dạng | Chrome | Firefox | Safari |
|---|---|---|---|
| AVIF | 85 | 93 | 16.4 |
| WebP | 17 | 65 | 14 |

Cả hai đã dùng rộng rãi. Giữ `<picture>` có fallback JPEG hoặc PNG cho môi trường cũ.

**Lazy loading:**

- `loading="lazy"` hoãn ảnh và iframe ngoài màn hình.
- Chromium bắt đầu tải khi ảnh còn cách viewport khoảng 1250 px trên mạng nhanh, 2500 px trên 3G trở xuống. Ngưỡng này không chỉnh được ([web.dev lazy loading](https://web.dev/articles/browser-level-image-lazy-loading)).
- Ảnh lazy nằm sẵn trong viewport vẫn bị chậm vì phải chờ layout.
- Thiếu `width`/`height` thì ảnh lazy mặc định 0×0, có thể làm cả gallery tải một lượt.

**Font** ([web.dev font best practices](https://web.dev/articles/font-best-practices)):

- Mặc định Chromium và Firefox giấu chữ tối đa 3 giây trong lúc chờ font web. Theo bài này, Safari giấu vô thời hạn.
- `font-display: swap` hiện chữ ngay bằng font dự phòng, đổi font khi tải xong. Có thể gây xê dịch nếu font về muộn.
- `optional`: chờ khoảng 100 ms, không đổi về sau. Gần như hết xê dịch, nhưng font web có thể không hiện ở lần này.
- `block`: giấu chữ khoảng 2–3 giây.
- **Giảm xê dịch khi đổi font:** dùng `size-adjust` (cùng các override metric) để font dự phòng có kích thước gần với font web. BCD ghi `size-adjust` có ở Chrome 92, Firefox 92, Safari 17.
- **Tải font nhanh hơn:**
  - `preconnect` tới origin chứa font, có `crossorigin` vì font tải qua CORS.
  - Dùng WOFF2.
  - Subset font và dùng `unicode-range` để chỉ tải phần ký tự cần.
- Preload font chỉ khi font nằm sâu trong CSS. Preload bỏ qua `unicode-range` và lấy băng thông của tài nguyên khác.

### Sơ đồ

```mermaid
flowchart TD
  I["Ảnh này nằm đâu?"] --> Q{"Trong màn hình đầu?"}
  Q -->|"Là ảnh LCP"| L["Có trong HTML, fetchpriority high, không lazy"]
  Q -->|"Có, không phải LCP"| N["Tải bình thường, không lazy"]
  Q -->|"Không"| Z["loading lazy"]
  L --> S["srcset + sizes đúng ô, AVIF hoặc WebP, width và height"]
  N --> S
  Z --> S
```

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant F as Server font
  participant U as Người dùng thấy
  B->>F: tải font WOFF2 qua kết nối đã preconnect
  Note over B,U: swap: chữ hiện ngay bằng font dự phòng
  B-->>U: chữ font dự phòng
  F-->>B: font về
  B-->>U: vẽ lại bằng font web, có thể xê dịch nếu metric khác
  Note over B,U: optional: chờ ngắn, font về muộn thì giữ font dự phòng cho lần xem này
```

### Tình huống thực chiến

Trang danh sách sản phẩm trên mobile tải 4 MB ảnh, LCP và CLS đều xấu (số giả định).

1. **Đo:** tab Network của DevTools ở viewport mobile, lọc Img, so kích thước tải với kích thước hiển thị (rê chuột lên ảnh trong tab Elements để thấy kích thước hiển thị và kích thước gốc 💭). Thấy ảnh thẻ sản phẩm rộng 1600 px nhưng chỉ hiển thị khoảng 180 px.
2. **Khoanh vùng:**
   - Component `ProductCard` có `srcset` nhưng thiếu `sizes`, nên trình duyệt coi ô là `100vw`.
   - Ảnh thiếu `width`/`height`.
   - Ảnh đầu tiên trong lưới bị `loading="lazy"`.
3. **Sửa:**
   - Thêm `sizes` khớp bố cục lưới, thêm `width`/`height`.
   - Bỏ lazy cho hàng đầu.
   - Phục vụ AVIF qua `<picture>` hoặc CDN ảnh có thương lượng định dạng.
4. **Kiểm lại:** tổng byte ảnh giảm. CLS field theo `largestShiftTarget` không còn trỏ vào lưới sản phẩm.

```html
<!-- Lưới 2 cột trên mobile, 4 cột từ 1024px -->
<img src="/p/123-400.jpg"
     srcset="/p/123-200.jpg 200w, /p/123-400.jpg 400w, /p/123-800.jpg 800w"
     sizes="(width >= 1024px) 25vw, 50vw"
     width="400" height="400" loading="lazy" alt="...">

<style>
  @font-face {
    font-family: "Brand";
    src: url("/fonts/brand.woff2") format("woff2");
    font-display: optional;            /* hoặc swap + fallback đã chỉnh size-adjust */
    unicode-range: U+0000-00FF, U+0100-024F, U+1EA0-1EF9;  /* Latin + tiếng Việt, minh họa */
  }
</style>
```

### Câu hỏi hay gặp

**Q1. Có `srcset` rồi, vì sao vẫn tải ảnh to?**
Thiếu `sizes` thì độ rộng ô mặc định là `100vw`. Trên điện thoại 2x, trình duyệt chọn biến thể rộng gấp đôi viewport, dù ảnh chỉ chiếm 1/4 màn hình. Thứ tự media condition sai trong `sizes` cũng cho kết quả tương tự ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Responsive_images)).
- *Hỏi dồn:* "Sao không dùng JS đo rồi đổi `src`?" → Trình duyệt đã tải ảnh trước khi JS chạy, nên đo xong thì ảnh gốc đã tải rồi.

**Q2. `swap` hay `optional`?**
`swap` đảm bảo font thương hiệu luôn hiện, đổi lại có thể xê dịch và đổi kiểu chữ giữa chừng. `optional` gần như không xê dịch nhưng font có thể không hiện ở lượt đầu ([font best practices](https://web.dev/articles/font-best-practices)). Chọn `swap` kèm `size-adjust` cho font dự phòng nếu thương hiệu quan trọng. Chọn `optional` nếu ổn định bố cục quan trọng hơn 💭.

**Q3. Tự host font hay dùng Google Fonts?**
Web.dev nói tự host chỉ có lợi khi có CDN và HTTP/2. Phải đo thời gian truyền, kể cả thiết lập kết nối, so với dùng bên thứ ba ([font best practices](https://web.dev/articles/font-best-practices)). Tự host bỏ được một kết nối tới origin khác, còn dùng Google Fonts cần preconnect tới hai origin.

### Bẫy và đánh đổi

- Bẫy: một component `<Image>` dùng chung gắn mặc định `loading="lazy"`, kể cả ảnh hero và hàng đầu.
- Bẫy: icon font, dễ gây xê dịch. Thay bằng SVG ([font best practices](https://web.dev/articles/font-best-practices)).
- Bẫy: preload cả bộ font (nhiều weight, nhiều định dạng). Mỗi file preload tranh băng thông với ảnh LCP.
- Bẫy: subset font bỏ mất dấu tiếng Việt. Kiểm tra `unicode-range` có các khối ký tự Latin mở rộng mà tiếng Việt dùng 💭. Cũng kiểm tra license trước khi subset hay tự host (cùng nguồn).
- Đánh đổi AVIF và WebP: AVIF thường nhỏ hơn ở cùng chất lượng, nhưng mã hóa chậm hơn, điều này quan trọng với ảnh do người dùng tải lên và phải xử lý ngay 💭.
- Đánh đổi CDN ảnh: tự động resize và chọn định dạng theo `Accept`, đổi lại phụ thuộc nhà cung cấp và cần `Vary` hoặc cache key đúng (mục 8) 💭.

### Đọc sâu

- [MDN: Responsive images](https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Responsive_images)
- [web.dev: Browser-level image lazy loading](https://web.dev/articles/browser-level-image-lazy-loading)
- [web.dev: Best practices for fonts](https://web.dev/articles/font-best-practices)

---

## 8. HTTP caching, CDN và bfcache

### Cốt lõi

Lần truy cập nhanh nhất là lần không phải đi mạng. Các directive cần nói được chính xác ([MDN HTTP caching](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching), [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111.html)):

| Directive | Ý nghĩa |
|---|---|
| `max-age=N` | Tươi (fresh) trong N giây, dùng lại không cần hỏi server |
| `no-cache` | **Được lưu**, nhưng phải xác thực lại (revalidate) trước mỗi lần dùng |
| `no-store` | Không lưu. Không xóa bản đã lưu trước đó của cùng URL |
| `private` | Cache dùng chung (CDN, proxy) không được lưu. Dành cho nội dung cá nhân hóa |
| `s-maxage=N` | Với cache dùng chung, ghi đè `max-age` |
| `immutable` | Nội dung không bao giờ đổi khi còn tươi, khỏi xác thực lại kể cả khi người dùng reload |
| `stale-while-revalidate=N` | Hết hạn rồi vẫn trả bản cũ trong N giây, đồng thời xác thực lại ở nền |

**Xác thực lại:**

- Khi bản lưu đã cũ, trình duyệt gửi `If-None-Match` kèm giá trị `ETag` của bản đó.
- Server trả `304 Not Modified` nếu không đổi (không có body), hoặc `200` kèm bản mới.
- Không có `Cache-Control` thì trình duyệt vẫn có thể cache theo **heuristic**. Spec gợi ý khoảng 10% thời gian kể từ `Last-Modified` ([RFC 9111 §4.2.2](https://www.rfc-editor.org/rfc/rfc9111.html)). Đây là nguồn của nhiều lỗi "deploy rồi mà người dùng vẫn thấy bản cũ".

**Chiến lược chuẩn** (MDN):

- Asset có hash trong tên file: `Cache-Control: public, max-age=31536000, immutable`.
- HTML: `no-cache` kèm `ETag`/`Last-Modified`, để luôn kiểm tra bản mới mà vẫn được 304.
- HTML cá nhân hóa sau đăng nhập: `no-cache, private`.

Ví dụ của web.dev cho `stale-while-revalidate`: `max-age=1, stale-while-revalidate=59` nghĩa là trong giây đầu dùng thẳng, từ giây 1 tới 60 trả bản cũ và làm mới ở nền, sau 60 giây phải chờ mạng ([web.dev SWR](https://web.dev/articles/stale-while-revalidate)).

Hỗ trợ trình duyệt (BCD):

- `stale-while-revalidate`: Chrome 75, Firefox 68, Safari 14.
- `immutable`: Firefox 49, Safari 11, Chrome **không** hỗ trợ. MDN giải thích Chrome đã đổi cách reload để không xác thực lại subresource, thay vì cài directive này.

**CDN** là cache dùng chung đặt gần người dùng. Nó giảm TTFB, nhưng chỉ khi trúng cache. Web.dev nêu cache CDN trượt (ví dụ do tham số URL độc nhất) là nguyên nhân TTFB cao ([optimize LCP](https://web.dev/articles/optimize-lcp)). Muốn cache HTML ở CDN mạnh tay hơn thì cần khả năng **purge** qua API khi nội dung đổi ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching)). `Vary` thêm header của request vào cache key, ví dụ `Vary: Accept-Language`. Với nội dung theo cookie thì MDN khuyên dùng `private` thay vì `Vary: Cookie`.

**bfcache** (back/forward cache) giữ **toàn bộ trang trong bộ nhớ** khi người dùng rời đi. Nhờ vậy Back và Forward gần như tức thì ([web.dev bfcache](https://web.dev/articles/bfcache)). Những thứ hay làm mất bfcache:

- listener `unload` (Firefox coi là không đủ điều kiện, Chrome đã deprecate `unload`; dùng `pagehide`),
- `Cache-Control: no-store` trên trang (trước đây trình duyệt loại, Chrome đang thay đổi việc này),
- kết nối đang mở: `fetch` đang chạy, IndexedDB, WebSocket,
- tham chiếu `window.opener`.

Phát hiện trang được khôi phục bằng `pageshow` với `event.persisted === true`. Tìm lý do không được khôi phục bằng API `notRestoredReasons` (Chrome 125 theo BCD) hoặc panel Back-forward cache trong DevTools.

### Sơ đồ

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant C as Cache trình duyệt
  participant E as CDN edge
  participant O as Origin
  B->>C: GET /assets/app.3f9a.js
  C-->>B: còn tươi, immutable, không đi mạng
  B->>C: GET /index.html
  C-->>B: no-cache, phải xác thực lại
  B->>E: GET /index.html, If-None-Match etag cũ
  alt Edge có bản còn tươi theo s-maxage
    E-->>B: 304 Not Modified
  else Edge trượt
    E->>O: chuyển request
    O-->>E: 200 HTML mới, ETag mới
    E-->>B: 200, trỏ tới app.7c1d.js
  end
```

```mermaid
flowchart TD
  R["Loại response?"] --> A{"Tên file có hash nội dung?"}
  A -->|"Có: JS, CSS, ảnh build"| A1["public, max-age=31536000, immutable"]
  A -->|"Không"| H{"HTML hoặc API?"}
  H -->|"HTML công khai"| H1["no-cache + ETag, CDN dùng s-maxage ngắn và purge khi deploy"]
  H -->|"HTML hoặc API cá nhân hóa"| H2["no-cache, private"]
  H -->|"Dữ liệu nhạy cảm"| H3["no-store, chấp nhận mất bfcache ở một số trình duyệt"]
  H -->|"Dữ liệu chấp nhận hơi cũ"| H4["max-age ngắn + stale-while-revalidate"]
```

### Tình huống thực chiến

Sau deploy, một phần người dùng thấy trang trắng. Số khác vẫn thấy giao diện cũ cả ngày (bối cảnh giả định).

1. **Đo:** DevTools Network, xem header của `index.html` và của chunk JS. Cột Size cho biết response lấy từ disk cache, memory cache hay mạng. Xem header cache của CDN (tên header tùy nhà cung cấp).
2. **Khoanh vùng:**
   - `index.html` không có `Cache-Control` nên bị cache theo heuristic. Người dùng giữ HTML cũ trỏ tới chunk cũ.
   - Pipeline deploy xóa chunk cũ, nên ai còn HTML cũ thì nhận 404 cho chunk. Đây cũng là lỗi chunk sau deploy ở [js-runtime, mục 8](js-runtime.md#8-module-esm-dual-package-tree-shaking-chunk-lỗi-import-vòng).
3. **Sửa:**
   - HTML: `Cache-Control: no-cache` kèm `ETag`.
   - Asset có hash: `max-age=31536000, immutable`.
   - Giữ asset của vài bản deploy trước thay vì xóa ngay.
   - Purge HTML trên CDN mỗi lần deploy.
4. **Kiểm lại:** reload thấy HTML trả 304 khi không đổi, 200 khi có bản mới. Chunk lấy từ cache. Theo dõi số lỗi tải chunk trong log lỗi client sau mỗi lần deploy.

```http
# Asset có hash
Cache-Control: public, max-age=31536000, immutable

# HTML công khai
Cache-Control: no-cache
ETag: "v2026-12-13-abc"

# Trang sau đăng nhập
Cache-Control: no-cache, private
```

### Câu hỏi hay gặp

**Q1. `no-cache` khác `no-store` thế nào?**
`no-cache` vẫn lưu, nhưng trước khi dùng phải hỏi server, và thường nhận 304 rất nhẹ. `no-store` không lưu gì ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching)). Dùng `no-store` cho HTML thường là sai: mất 304, và ở một số trình duyệt còn mất bfcache ([web.dev bfcache](https://web.dev/articles/bfcache)).
- *Hỏi dồn:* "Muốn xóa cache ở máy người dùng ngay?" → `Clear-Site-Data: cache` xóa cache trình duyệt nhưng không tác động cache trung gian. Nếu không, bản đã lưu tồn tại tới khi hết `max-age`. Đó là lý do asset dài hạn phải đổi URL ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching)).

**Q2. Vì sao cache một năm cho JS mà vẫn cập nhật được?**
Vì URL đổi theo nội dung (cache busting). Bản mới là URL mới, còn HTML (luôn xác thực lại) trỏ sang URL mới ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching)). Vite thêm hash vào URL chunk ([Vite](https://vite.dev/guide/features)).

**Q3. bfcache liên quan gì tới Core Web Vitals?**
Trang khôi phục từ bfcache không lặp lại xê dịch lúc tải, nên tốt cho CLS ([optimize CLS](https://web.dev/articles/optimize-cls)). Với LCP, web.dev gợi ý đo từ `pageshow` tới khung hình kế tiếp. INP và CLS reset về 0 sau khi khôi phục ([web.dev bfcache](https://web.dev/articles/bfcache)). `web-vitals` hỗ trợ sẵn, với `navigationType` là `'back-forward-cache'`.
- *Hỏi dồn:* "Trang của tôi bị loại khỏi bfcache, tìm lý do?" → Panel Back-forward cache trong DevTools, audit bfcache của Lighthouse, và `notRestoredReasons` ở field (cùng nguồn).

### Bẫy và đánh đổi

- Bẫy: HTML không có `Cache-Control`. Heuristic caching làm người dùng kẹt ở bản cũ.
- Bẫy: cache HTML cá nhân hóa ở CDN vì thiếu `private`, làm lộ dữ liệu người này cho người khác ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching)).
- Bẫy: thêm `unload` để gửi analytics, làm mất bfcache. Dùng `pagehide` hoặc `visibilitychange` ([web.dev bfcache](https://web.dev/articles/bfcache)).
- Bẫy: query string ngẫu nhiên phá cache key của CDN.
- Đánh đổi `stale-while-revalidate`: nhanh, nhưng người dùng có thể thấy dữ liệu cũ trong cửa sổ đó. Không dùng cho giá, tồn kho hay quyền truy cập 💭.
- Đánh đổi cache HTML ở CDN: TTFB tốt hơn nhiều, đổi lại phải có quy trình purge tin cậy, và không áp được cho trang cá nhân hóa 💭.

### Đọc sâu

- [MDN: HTTP caching](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching)
- [RFC 9111: HTTP Caching](https://www.rfc-editor.org/rfc/rfc9111.html)
- [web.dev: Back/forward cache](https://web.dev/articles/bfcache)

---

## 9. Rendering strategies và cái giá hiệu năng

*Cơ chế hydration, Server Components và lỗi hydration mismatch đã có ở [react, mục 7](react.md#7-server-components-ssr-và-hydration). Mục này so sánh chiến lược theo chỉ số.*

### Cốt lõi

Định nghĩa theo [web.dev, Rendering on the Web](https://web.dev/articles/rendering-on-the-web):

- **CSR** (client-side rendering): trình duyệt chạy JavaScript để dựng DOM.
- **SSR** (server-side rendering): server render HTML cho mỗi request.
- **Static rendering / SSG**: render lúc build, mỗi URL một file HTML.
- **Hydration**: chạy script phía client để gắn state và tương tác vào HTML server đã render.
- **Streaming SSR**: gửi HTML theo từng khúc để trình duyệt render dần.

Cái giá theo từng chỉ số (cùng nguồn):

| Chiến lược | TTFB | FCP và LCP | INP và TBT | Ghi chú |
|---|---|---|---|---|
| CSR | Nhanh (HTML rỗng) | Chậm: nội dung chờ JS tải và chạy | JS lớn dần theo app, hại INP | Cần code splitting mạnh |
| SSR | Có thể tăng do render trên server | Thường nhanh | Hydration có thể hại TBT và INP | Tốn chi phí tính toán ở server |
| SSG | Nhanh và ổn định | Nhanh | Tốt nếu ít JS phía client | Phải sinh trước mọi URL |
| Streaming SSR | Byte đầu về sớm | FCP nhanh hơn | Vẫn còn việc phía client | Lần flush sớm được tính là TTFB |

Điểm mà Senior phải nói được là **"trông xong mà chưa dùng được"**. Trang SSR có thể trông như đã tải và tương tác được, nhưng không phản hồi input cho tới khi script client chạy xong. Web.dev gọi hydration là "One app for the price of two": dữ liệu và công việc bị làm hai lần, một ở server, một ở client.

**ISR** (Incremental Static Regeneration) của Next.js là dạng lai ([Next.js ISR](https://nextjs.org/docs/app/guides/incremental-static-regeneration)):

- Trang tĩnh được phục vụ từ cache.
- Hết thời gian `revalidate` thì request tiếp theo **vẫn nhận bản cũ**, đồng thời bản mới được sinh ở nền.
- `revalidatePath`, `revalidateTag` cho phép làm mới theo yêu cầu.
- Hạn chế được ghi rõ: cần Node.js runtime, không dùng được với static export. Khi chạy nhiều instance, cache file-system mặc định là riêng từng instance.

### Sơ đồ

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant S as Server
  Note over B,S: CSR
  S-->>B: HTML gần rỗng + link bundle
  B->>S: tải bundle
  B->>B: chạy JS, fetch dữ liệu, dựng DOM, lúc này mới có LCP
  Note over B,S: SSR có hydration
  S->>S: render HTML, TTFB phụ thuộc thời gian này
  S-->>B: HTML đầy đủ, LCP sớm
  B->>B: tải và chạy JS hydrate, trông xong mà chưa bấm được
  Note over B,S: Streaming SSR
  S-->>B: head + khung trang ngay
  B->>S: tải CSS, ảnh LCP sớm
  S-->>B: các khúc HTML tiếp theo khi dữ liệu sẵn sàng
```

```mermaid
flowchart TD
  Q{"Nội dung đổi theo người dùng hoặc mỗi request?"} -->|"Không, đổi theo lần deploy"| SSG["SSG, CDN cache"]
  Q -->|"Đổi định kỳ, giống nhau cho mọi người"| ISR["ISR hoặc SSG + revalidate"]
  Q -->|"Có, cần SEO hoặc LCP nhanh"| SSR["SSR streaming, giảm JS client"]
  Q -->|"App sau đăng nhập, tương tác dày"| CSR["CSR + code splitting theo route"]
  SSR --> H["Kiểm hydration: TBT, INP lúc tải"]
  CSR --> L["Kiểm LCP: nội dung chờ JS"]
```

### Tình huống thực chiến

Trang danh mục thương mại điện tử viết bằng CSR. LCP p75 mobile kém. Đề xuất chuyển sang SSR (bối cảnh giả định).

1. **Đo:** attribution LCP cho thấy `elementRenderDelay` lớn và `resourceLoadDelay` lớn. Ảnh sản phẩm chỉ có sau khi JS chạy và gọi API.
2. **Khoanh vùng:** nội dung trang giống nhau cho mọi người, chỉ khác giỏ hàng và giá theo khu vực. Không cần SSR toàn bộ cho mỗi request.
3. **Sửa:**
   - Phần danh mục dùng SSG hoặc ISR, phục vụ từ CDN.
   - Phần cá nhân hóa (giỏ hàng) render ở client sau khi tải, có giữ chỗ để tránh CLS.
   - Với React, dùng Server Components cho phần chỉ hiển thị để bớt JS hydrate ([react, mục 7](react.md#7-server-components-ssr-và-hydration)).
4. **Kiểm lại:** so LCP và INP p75 trước và sau theo route. Kiểm tra TTFB không tăng, vì HTML tĩnh phải trúng cache CDN. Kiểm tra INP lúc tải không xấu đi do hydration.

### Câu hỏi hay gặp

**Q1. Chuyển CSR sang SSR thì chỉ số nào tốt lên, chỉ số nào có thể xấu đi?**
FCP và LCP thường tốt lên vì nội dung nằm trong HTML. TTFB có thể tăng vì server phải render. INP và TBT lúc tải có thể xấu đi vì hydration ([rendering on the web](https://web.dev/articles/rendering-on-the-web)). Phải đo cả ba, không chỉ LCP.
- *Hỏi dồn:* "Giảm cái giá hydration thế nào?" → Bớt JS client: Server Components, hydrate từng phần (progressive hydration), code splitting. Web.dev nhận xét hydrate từng phần khó triển khai trong thực tế (cùng nguồn).

**Q2. Streaming SSR giúp gì so với SSR thường?**
Server không phải chờ dữ liệu chậm nhất mới gửi. `<head>` và khung trang đi trước, nên trình duyệt tải CSS và ảnh LCP sớm hơn, FCP nhanh hơn ([rendering on the web](https://web.dev/articles/rendering-on-the-web)). HTML stream về còn được parse từng phần và nhường luồng giữa chừng, khác với HTML dựng bằng JS ([optimize INP](https://web.dev/articles/optimize-inp)).
- *Hỏi dồn:* "So sánh TTFB giữa hai hệ thống, một bên streaming, có công bằng không?" → Không hẳn. Flush sớm được tính là TTFB, nên TTFB của bên streaming trông tốt hơn trong khi nội dung thật chưa về ([web.dev TTFB](https://web.dev/articles/ttfb)).

**Q3. ISR có gì phải cẩn thận?**
Người dùng ngay sau thời điểm hết hạn vẫn nhận bản cũ. Bản mới chỉ có ở request sau. Nếu chạy nhiều instance với cache mặc định thì `revalidatePath` chỉ làm mới instance nhận lời gọi ([Next.js ISR](https://nextjs.org/docs/app/guides/incremental-static-regeneration)).

### Bẫy và đánh đổi

- Bẫy: chọn SSR chỉ vì "SSR nhanh hơn" mà không đo TTFB và INP.
- Bẫy: SSR rồi vẫn để thư viện A/B test giấu trang, mất hết lợi ích LCP ([optimize LCP](https://web.dev/articles/optimize-lcp)).
- Bẫy: HTML do SSR quá lớn, có cả JSON state nhúng để hydrate, làm tăng byte và thời gian parse 💭.
- Đánh đổi SSG: nhanh nhất và rẻ nhất để phục vụ, nhưng không hợp với số URL lớn hoặc không đoán trước được ([rendering on the web](https://web.dev/articles/rendering-on-the-web)).
- Đánh đổi SSR: nội dung tươi và cá nhân hóa được, nhưng tốn chi phí tính toán ở server và khó cache ở CDN (cùng nguồn).

### Đọc sâu

- [web.dev: Rendering on the Web](https://web.dev/articles/rendering-on-the-web)
- [Next.js: Incremental Static Regeneration](https://nextjs.org/docs/app/guides/incremental-static-regeneration)

---

## 10. Performance budget trong CI

### Cốt lõi

Tối ưu một lần thì dễ, giữ được mới khó. **Performance budget** (ngân sách hiệu năng) là ngưỡng cụ thể mà mỗi thay đổi không được vượt. Ngưỡng có thể là byte (JS ban đầu, tổng ảnh), là chỉ số lab (LCP, TBT, CLS trong Lighthouse), hoặc là chỉ số field (INP p75 theo route). Budget có ích khi nó **chặn được PR**, không chỉ nằm trong tài liệu 💭.

Ba tầng, từ rẻ tới đắt:

1. **Kích thước bundle:** nhanh, ổn định, chạy mỗi PR.
   - `size-limit` tính kích thước sau khi bundle, minify và nén (mặc định Brotli), rồi ném lỗi khi vượt `limit`. GitHub Action của nó bình luận và chặn PR. Plugin `@size-limit/time` đo thời gian chạy trong Chrome headless, nhưng README cảnh báo con số này có thể không ổn định ([size-limit](https://github.com/ai/size-limit)).
   - webpack có `performance.hints: 'error'` để fail build khi vượt `maxAssetSize` hoặc `maxEntrypointSize` ([webpack](https://webpack.js.org/configuration/performance/)).
2. **Lighthouse CI (LHCI):** chạy Lighthouse nhiều lần rồi kiểm assertion ([LHCI configuration](https://github.com/GoogleChrome/lighthouse-ci/blob/main/docs/configuration.md)).
   - Cú pháp kiểu eslint: `"audit-id": ["error", { maxNumericValue: ... }]`.
   - Mức `warn` chỉ in ra. Mức `error` trả exit code khác 0.
   - `aggregationMethod` có `median`, `optimistic`, `pessimistic`, `median-run`. Mặc định là `optimistic`, tức lấy lần chạy dễ đạt nhất.
   - Lệnh `collect` mặc định chạy 3 lần.
3. **Field:** theo dõi INP, LCP, CLS p75 theo route và theo bản deploy trên dashboard RUM, cảnh báo khi xấu đi. Đây là tầng duy nhất thấy được INP thật.

### Sơ đồ

```mermaid
flowchart LR
  PR["Pull request"] --> B["Build production"]
  B --> SL["size-limit: JS ban đầu, chunk route"]
  SL -->|"vượt"| X["Chặn PR, bình luận kích thước"]
  SL -->|"đạt"| LH["LHCI: 3 tới 5 lần, median, LCP, TBT, CLS"]
  LH -->|"vượt mức error"| X
  LH -->|"đạt"| M["Merge và deploy"]
  M --> RUM["RUM: p75 theo route và theo bản"]
  RUM -->|"xấu đi"| AL["Cảnh báo, so với bản trước, rollback hoặc sửa"]
```

### Tình huống thực chiến

Team đã sửa LCP xuống mức tốt. Hai tháng sau nó quay lại mức cũ, không ai biết PR nào gây ra (bối cảnh giả định).

1. **Đo:** đối chiếu dashboard RUM theo bản deploy để tìm khoảng thời gian chỉ số đổi. Dùng `git log` trong khoảng đó.
2. **Khoanh vùng:** tìm ra một PR thêm ảnh banner bằng CSS background, và một PR import tĩnh thư viện vào layout.
3. **Sửa quy trình:**
   - `size-limit` cho entry chunk, với ngưỡng bằng kích thước hiện tại cộng một khoảng nhỏ.
   - LHCI chạy trên vài URL tiêu biểu, `numberOfRuns` 5, `aggregationMethod: "median"`. Mức `error` cho LCP và CLS, mức `warn` cho TBT.
   - Cảnh báo RUM theo bản deploy.
4. **Kiểm lại:** cố ý tạo một PR thêm import tĩnh thư viện lớn và kiểm tra CI chặn đúng.

```json
// .size-limit.json (minh họa)
[
  { "path": "dist/assets/index-*.js", "limit": "170 kB" },
  { "path": "dist/assets/report-*.js", "limit": "120 kB" }
]
```

```js
// lighthouserc.js (minh họa)
module.exports = {
  ci: {
    collect: { url: ['http://localhost:4173/', 'http://localhost:4173/products'], numberOfRuns: 5 },
    assert: {
      assertions: {
        'largest-contentful-paint': ['error', { maxNumericValue: 2500, aggregationMethod: 'median' }],
        'cumulative-layout-shift':  ['error', { maxNumericValue: 0.1,  aggregationMethod: 'median' }],
        'total-blocking-time':      ['warn',  { maxNumericValue: 300,  aggregationMethod: 'median' }],
      },
    },
  },
};
```

Ngưỡng LCP 2500 ms và CLS 0,1 lấy theo ngưỡng "tốt" của CWV. Ngưỡng TBT 300 ms trong ví dụ là con số tự chọn, không có nguồn: tự đặt theo baseline của bạn 💭.

### Câu hỏi hay gặp

**Q1. Lighthouse trong CI dao động, làm sao không bị fail ngẫu nhiên?**
Chạy nhiều lần và gộp bằng `median` hoặc `median-run` ([LHCI](https://github.com/GoogleChrome/lighthouse-ci/blob/main/docs/configuration.md)). Chạy trên runner ổn định, tránh máy dùng chung đang tải nặng. Đặt `error` cho chỉ số ổn định (LCP, CLS) và `warn` cho chỉ số nhạy với CPU như TBT 💭. Lưu ý mặc định `optimistic` chọn lần chạy dễ đạt nhất, dễ bỏ lọt hồi quy.
- *Hỏi dồn:* "Vì sao không dùng điểm hiệu năng tổng làm budget?" → Điểm là tổng có trọng số ([scoring](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring)). Một chỉ số xấu đi có thể bị chỉ số khác che. Đặt assertion trên từng chỉ số thì rõ nguyên nhân hơn 💭.

**Q2. Budget theo byte hay theo thời gian?**
Theo byte thì ổn định, tất định và chạy rẻ ở mỗi PR. Theo thời gian (Lighthouse, `@size-limit/time`) thì gần trải nghiệm hơn nhưng dao động ([size-limit](https://github.com/ai/size-limit)). Thường dùng cả hai: byte để chặn cứng, thời gian để cảnh báo, field để xác nhận 💭.

**Q3. CI không đo được INP, thì chống hồi quy INP thế nào?**
Lighthouse chế độ thường không có tương tác nên không đo INP ([web.dev Web Vitals](https://web.dev/articles/vitals)). Trong CI có thể dùng TBT làm tín hiệu gián tiếp và giới hạn kích thước JS. Còn tín hiệu chính là RUM: INP p75 theo route, so giữa các bản deploy, cảnh báo khi xấu đi 💭.

### Bẫy và đánh đổi

- Bẫy: budget quá lỏng, đặt sẵn khoảng trống lớn, không bao giờ fail. Hoặc quá chặt, fail liên tục nên team tắt nó đi 💭.
- Bẫy: chạy Lighthouse trên bản dev server thay vì bản build production.
- Bẫy: chỉ kiểm tra trang chủ, trong khi hồi quy nằm ở trang nặng nhất 💭.
- Bẫy: dựa vào audit "budget" kiểu cũ của Lighthouse mà không kiểm tra phiên bản. Lighthouse 13 đã bỏ một loạt audit ([Lighthouse 13](https://developer.chrome.com/blog/lighthouse-13-0)). Ghim phiên bản Lighthouse và LHCI trong CI 💭.
- Đánh đổi: thêm mỗi tầng kiểm tra là thêm thời gian CI. Bundle size chạy mỗi PR, LHCI có thể chỉ chạy cho PR chạm tới phần frontend 💭.

### Đọc sâu

- [Lighthouse CI: configuration](https://github.com/GoogleChrome/lighthouse-ci/blob/main/docs/configuration.md)
- [size-limit](https://github.com/ai/size-limit)
- [webpack: performance](https://webpack.js.org/configuration/performance/)

---

## 11. Memory leak ở SPA

*Cơ chế GC, closure giữ dữ liệu, detached DOM, heap snapshot, `WeakMap`/`WeakRef` và đo bộ nhớ ở production đã có ở [js-runtime, mục 5](js-runtime.md#5-closure-và-rò-rỉ-bộ-nhớ) và [js-runtime, mục 6](js-runtime.md#6-gc-weakmap-weakref-và-đo-bộ-nhớ-production). Mục này chỉ gom lại góc nhìn hiệu năng của SPA.*

### Cốt lõi

Trang truyền thống được dọn sạch mỗi lần điều hướng. SPA thì **không bao giờ tải lại**. Mỗi lần vào một route, mọi thứ nó đăng ký phải được gỡ khi rời route, nếu không thì tích lũy theo **tuổi phiên**. Các nguồn rò điển hình ([js-runtime, mục 5](js-runtime.md#5-closure-và-rò-rỉ-bộ-nhớ)):

- listener trên `window`/`document` không gỡ,
- `setInterval` không `clearInterval`,
- subscription (store, WebSocket, observer) không hủy,
- cache module-level tăng không giới hạn,
- node DOM đã gỡ khỏi cây nhưng JS vẫn tham chiếu (detached DOM).

Ở React, cleanup của effect là nơi gỡ các thứ này ([react, mục 4](react.md#4-effect-và-cleanup)).

Rò bộ nhớ ảnh hưởng hiệu năng theo hai đường:

- heap lớn thì GC chạy lâu và thường hơn, chiếm main thread,
- listener nhân bản thì mỗi sự kiện chạy N lần handler, làm INP xấu dần theo thời gian phiên.

Triệu chứng đặc trưng: **app chậm dần sau nửa giờ dùng**, reload thì hết 💭.

### Sơ đồ

```mermaid
stateDiagram-v2
  [*] --> VaoRoute
  VaoRoute --> DangKy: addEventListener, setInterval, subscribe
  DangKy --> RoiRoute: người dùng chuyển route
  RoiRoute --> SachSe: cleanup gỡ hết đăng ký
  RoiRoute --> Ro: thiếu cleanup, closure còn giữ state và DOM cũ
  SachSe --> VaoRoute
  Ro --> VaoRoute: lần vào sau đăng ký thêm một bản nữa
  Ro --> ChamDan: heap tăng theo tuổi phiên, handler chạy N lần
```

### Tình huống thực chiến

Người dùng nội bộ để dashboard mở cả ngày. Chiều thì gõ phím bị trễ, tab chiếm nhiều GB (bối cảnh giả định).

1. **Đo:** mở Performance monitor (JS heap size, DOM nodes, JS event listeners). Đi qua lại giữa hai route 10 lần. Nếu ba đường này tăng theo bậc thang mà không về lại sau khi bấm Collect garbage thì là rò ([js-runtime, mục 5](js-runtime.md#5-closure-và-rò-rỉ-bộ-nhớ)).
2. **Khoanh vùng:**
   - Chụp heap snapshot A, đi qua lại vài lần, chụp B, rồi so sánh (Comparison).
   - Lọc "Detached" để tìm node DOM bị giữ, xem chuỗi Retainers để biết ai giữ.
   - Ở đây là listener `resize` của một biểu đồ, đăng ký trong effect mà không có cleanup.
3. **Sửa:** trả cleanup trong effect. Gom các đăng ký vào một `AbortController` để gỡ một lần.
4. **Kiểm lại:**
   - Lặp lại 10 lần đi qua lại: heap và số listener quay về mức nền.
   - Viết test E2E đi qua lại N lần và kiểm số listener hoặc số node DOM 💭.
   - Ở field, theo dõi độ dốc bộ nhớ theo tuổi phiên ([js-runtime, mục 6](js-runtime.md#6-gc-weakmap-weakref-và-đo-bộ-nhớ-production)).

```js
// Minh họa: gom mọi đăng ký của một màn hình vào một AbortController
useEffect(() => {
  const ac = new AbortController();
  window.addEventListener('resize', onResize, { signal: ac.signal });
  socket.addEventListener('message', onMessage, { signal: ac.signal });
  const id = setInterval(poll, 30_000);
  ac.signal.addEventListener('abort', () => clearInterval(id));  // signal không tự dọn timer
  return () => ac.abort();
}, []);
```

### Câu hỏi hay gặp

**Q1. Làm sao phân biệt rò thật với heap chỉ tăng vì cache hợp lệ?**
Rò thật thì tăng theo **số lần lặp lại cùng một thao tác** và không về sau khi ép GC. Cache hợp lệ thì có trần. So snapshot sau khi ép GC, xem nhóm object nào tăng đúng N lần sau N vòng 💭.
- *Hỏi dồn:* "Đo ở production thế nào?" → `performance.measureUserAgentSpecificMemory()` cần cross-origin isolation, chỉ có trên Chromium. Lấy mẫu theo khoảng ngẫu nhiên và phân tích theo tuổi phiên ([js-runtime, mục 6](js-runtime.md#6-gc-weakmap-weakref-và-đo-bộ-nhớ-production)).

**Q2. Rò bộ nhớ liên quan gì tới INP?**
Listener bị đăng ký nhiều lần thì mỗi click chạy handler nhiều lần, processing duration tăng dần theo phiên. Heap lớn thì GC chiếm main thread lâu hơn. Cả hai làm INP xấu dần ở những phiên dài, khó tái hiện trên máy dev vì dev thường reload liên tục 💭.

### Bẫy và đánh đổi

- Bẫy: tin rằng `abort()` dọn cả timer. Không: phải tự `clearInterval` trong listener `abort` ([js-runtime, mục 5](js-runtime.md#5-closure-và-rò-rỉ-bộ-nhớ)).
- Bẫy: cache module-level (`Map` toàn cục) theo id không có giới hạn. Dùng LRU có trần.
- Bẫy: đo bộ nhớ lúc vừa tải xong. Rò của SPA chỉ lộ ra sau nhiều lần điều hướng 💭.
- Đánh đổi virtualization và giữ DOM: virtualization giảm node DOM. Giữ màn hình cũ trong DOM để quay lại nhanh thì phải chấp nhận bộ nhớ cao hơn và phải có giới hạn 💭.

### Đọc sâu

- [Chrome DevTools: Fix memory problems](https://developer.chrome.com/docs/devtools/memory-problems)
- [web.dev: Monitor total page memory usage](https://web.dev/articles/monitor-total-page-memory-usage)

---

## 12. Ôn nhanh 1 trang

| # | Câu then chốt | Trả lời một dòng |
|---|---|---|
| 1 | Ba Core Web Vitals hiện hành? | LCP (tải), INP (phản hồi), CLS (ổn định bố cục); đều Stable. |
| 2 | Ngưỡng tốt và kém? | LCP ≤ 2,5 s / > 4 s; INP ≤ 200 ms / > 500 ms; CLS ≤ 0,1 / > 0,25. |
| 3 | Đánh giá theo phân vị nào? | p75 lượt tải trang, tách mobile và desktop. |
| 4 | INP thay FID khi nào, khác gì? | 12/3/2024; FID chỉ đo input delay của tương tác đầu, INP đo mọi tương tác tới khung hình kế tiếp. |
| 5 | INP chọn giá trị nào? | Tương tác chậm nhất, bỏ một giá trị cao nhất cho mỗi 50 tương tác; hover, cuộn không tính. |
| 6 | Field và lab khác gì? | Field là người dùng thật (CrUX, RUM) để chọn ưu tiên; lab (Lighthouse, DevTools) để gỡ lỗi. |
| 7 | CrUX gồm ai? | Người dùng Chrome desktop và Android đủ điều kiện; không có iOS, WebView, Edge; trượt 28 ngày. |
| 8 | Lighthouse đo INP được không? | Không, không có tương tác; dùng TBT làm chỉ số thay thế. |
| 9 | Trọng số điểm Lighthouse? | TBT 30, LCP 25, CLS 25, FCP 10, Speed Index 10. |
| 10 | `web-vitals` trên Safari? | LCP, INP, FCP, TTFB có; `onCLS` chỉ Chromium. |
| 11 | Gửi số đo RUM lúc nào? | Gom hàng đợi, gửi bằng `sendBeacon` khi `visibilitychange` sang `hidden`; không dùng `unload`. |
| 12 | Bốn phần của LCP? | TTFB, resource load delay, resource load duration, element render delay. |
| 13 | Tỉ lệ gợi ý? | Khoảng 40% TTFB, dưới 10% load delay, khoảng 40% load duration, dưới 10% render delay. |
| 14 | Vì sao load delay lớn? | Ảnh không có trong HTML: JS chèn, `data-src`, CSS background, hoặc bị lazy. |
| 15 | Có lazy-load ảnh LCP không? | Không bao giờ; dùng `fetchpriority="high"`, preload nếu chỉ có trong CSS hoặc JS. |
| 16 | `fetchpriority="high"` cho bao nhiêu ảnh? | Một hai ảnh; nhiều hơn thì mất tác dụng. |
| 17 | Ba pha của INP? | Input delay, processing duration, presentation delay. |
| 18 | Long task? | Task chiếm main thread từ 50 ms; tam giác đỏ trong Performance panel. |
| 19 | `scheduler.yield()` hỗ trợ ra sao? | Chrome 129, Firefox 142, Safari chưa; cần fallback `setTimeout`. |
| 20 | Mẫu "vẽ trước, làm sau"? | Cập nhật UI trong handler, việc còn lại trong `setTimeout` bên trong `requestAnimationFrame`. |
| 21 | Layout thrashing? | Ghi style rồi đọc layout trong cùng task, ép layout đồng bộ; tách đọc và ghi. |
| 22 | CLS tính thế nào? | Đợt lớn nhất; đợt gồm shift cách nhau dưới 1 s, tối đa 5 s; điểm = impact × distance. |
| 23 | Shift nào không tính? | Trong 500 ms sau tap, click, phím (`hadRecentInput`); animation `transform`. |
| 24 | Sửa CLS chung? | Giữ chỗ: `width`/`height`, `aspect-ratio`, `min-height` cho quảng cáo, overlay cho banner. |
| 25 | LoAF là gì? | Khung hình trễ render trên 50 ms; type `long-animation-frame`, có `scripts` với `sourceURL`, `invokerType`; Chrome 123. |
| 26 | LoAF hơn Long Tasks ở đâu? | Thấy nhiều task nhỏ cộng lại, có mốc render và attribution theo script. |
| 27 | Code splitting ở React? | `lazy(() => import())` ở cấp module + `<Suspense>`; tách theo route và khối nặng. |
| 28 | webpack budget mặc định? | `hints: 'warning'` ở production, `maxAssetSize` và `maxEntrypointSize` 250 000 byte. |
| 29 | `async` và `defer`? | `async` chạy khi tải xong, không theo thứ tự; `defer` theo thứ tự, trước `DOMContentLoaded`; module mặc định defer. |
| 30 | Thiếu `sizes` thì sao? | Mặc định `100vw`, tải ảnh quá to cho ô nhỏ. |
| 31 | Lazy loading của Chromium? | Tải khi cách viewport khoảng 1250 px (mạng nhanh) hoặc 2500 px (3G trở xuống). |
| 32 | `swap` và `optional`? | `swap` luôn hiện font nhưng có thể xê dịch; `optional` chờ khoảng 100 ms, không đổi về sau. |
| 33 | `no-cache` và `no-store`? | `no-cache` lưu nhưng phải xác thực lại; `no-store` không lưu. |
| 34 | Cache asset và HTML? | Asset có hash: `max-age=31536000, immutable`; HTML: `no-cache` + `ETag`; cá nhân hóa thêm `private`. |
| 35 | `stale-while-revalidate`? | Hết hạn vẫn trả bản cũ trong cửa sổ, làm mới ở nền. |
| 36 | Cái gì làm mất bfcache? | `unload`, kết nối đang mở, `window.opener`, `no-store` (ở một số trình duyệt). |
| 37 | CSR, SSR, SSG theo chỉ số? | CSR: LCP chờ JS; SSR: LCP sớm, TTFB và hydration có giá; SSG: nhanh nhất, phải sinh trước URL. |
| 38 | ISR? | Phục vụ bản tĩnh; hết `revalidate` thì vẫn trả bản cũ và sinh bản mới ở nền. |
| 39 | Budget trong CI? | `size-limit` cho byte, LHCI nhiều lần + median cho LCP, CLS; RUM theo bản deploy cho INP. |
| 40 | Memory leak SPA? | Đăng ký không gỡ khi rời route; Performance monitor, so heap snapshot, lọc Detached. |

---

## 13. Thuật ngữ Anh–Việt

| Thuật ngữ | Nghĩa tiếng Việt |
|---|---|
| Core Web Vitals | Bộ chỉ số trải nghiệm cốt lõi: LCP, INP, CLS |
| LCP (Largest Contentful Paint) | Thời điểm vẽ phần tử nội dung lớn nhất trong viewport |
| INP (Interaction to Next Paint) | Độ trễ từ tương tác tới khung hình kế tiếp |
| CLS (Cumulative Layout Shift) | Mức xê dịch bố cục bất ngờ, theo đợt lớn nhất |
| FID (First Input Delay) | Độ trễ đầu vào của tương tác đầu tiên, chỉ số cũ đã bị INP thay |
| TTFB (Time to First Byte) | Thời điểm nhận byte đầu tiên của HTML |
| FCP (First Contentful Paint) | Lần vẽ nội dung đầu tiên |
| TBT (Total Blocking Time) | Tổng thời gian main thread bị chặn lúc tải, đo ở lab |
| p75 | Phân vị 75: 75% số lượt đạt giá trị bằng hoặc tốt hơn |
| Field data / RUM | Dữ liệu từ người dùng thật / tự đo người dùng thật |
| Lab data | Dữ liệu đo trên môi trường thử có kiểm soát |
| CrUX | Kho dữ liệu trải nghiệm người dùng Chrome |
| Attribution | Thông tin quy nguyên: phần tử, pha, script gây ra con số |
| Resource load delay / duration | Thời gian chờ trước khi tải / thời gian tải tài nguyên LCP |
| Element render delay | Thời gian từ tải xong tới lúc vẽ phần tử LCP |
| Preload scanner | Bộ quét sớm HTML để tải tài nguyên trước khi parser chính tới |
| Fetch priority | Mức ưu tiên tải tài nguyên |
| Input delay / processing duration / presentation delay | Độ trễ đầu vào / thời gian xử lý / độ trễ hiển thị |
| Long task | Task chiếm main thread từ 50 ms |
| Long Animation Frame (LoAF) | Khung hình bị trễ render quá 50 ms |
| Yield to main thread | Nhường luồng chính cho trình duyệt xử lý input và vẽ |
| Layout thrashing / forced reflow | Ép trình duyệt tính layout đồng bộ do đọc sau khi ghi |
| Layout shift / session window | Xê dịch bố cục / đợt xê dịch liên tiếp |
| Impact fraction / distance fraction | Tỉ lệ vùng bị ảnh hưởng / tỉ lệ quãng dịch chuyển |
| Flame chart | Biểu đồ ngọn lửa: thời gian theo trục ngang, call stack theo trục dọc |
| CPU throttling | Làm chậm CPU để giả lập máy yếu |
| Code splitting | Tách bundle thành nhiều chunk tải khi cần |
| Chunk | Một file JS đầu ra của bundler |
| Tree shaking | Loại bỏ export không dùng |
| Bundle analyzer | Công cụ trực quan hóa thành phần bundle |
| Coverage | Đo phần code đã tải mà chưa chạy |
| Third-party script | Script bên thứ ba: analytics, quảng cáo, chat |
| Responsive image | Ảnh đáp ứng: nhiều biến thể theo màn hình |
| Art direction | Cắt khung ảnh khác nhau theo bố cục |
| Lazy loading | Tải chậm: hoãn tài nguyên ngoài màn hình |
| FOIT / FOUT | Chữ vô hình khi chờ font / chữ hiện bằng font dự phòng rồi đổi |
| Font subsetting | Cắt font chỉ giữ ký tự cần dùng |
| Cache busting | Đổi URL khi nội dung đổi để cache dài hạn an toàn |
| Revalidation / conditional request | Xác thực lại / request có điều kiện (`If-None-Match`) |
| Heuristic caching | Cache theo suy đoán khi không có `Cache-Control` |
| Shared cache / private cache | Cache dùng chung (CDN, proxy) / cache riêng của trình duyệt |
| Cache purge | Xóa chủ động bản lưu trên CDN |
| bfcache | Bộ nhớ đệm quay lại và tiến tới: giữ cả trang trong bộ nhớ |
| CSR / SSR / SSG / ISR | Render phía client / phía server mỗi request / lúc build / tái sinh tĩnh dần |
| Hydration | Gắn state và tương tác vào HTML do server render |
| Streaming SSR | Gửi HTML theo từng khúc |
| Soft navigation | Chuyển route trong SPA không tải lại trang |
| Performance budget | Ngân sách hiệu năng: ngưỡng không được vượt |
| Assertion / aggregation | Điều kiện kiểm / cách gộp kết quả nhiều lần chạy |
| Regression | Hồi quy: chỉ số xấu đi sau thay đổi |
| Memory leak | Rò bộ nhớ: object không còn dùng nhưng vẫn bị giữ |
| Detached DOM node | Node đã gỡ khỏi cây DOM mà JS còn tham chiếu |
