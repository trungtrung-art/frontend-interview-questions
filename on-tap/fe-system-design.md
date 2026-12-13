# Ôn phỏng vấn Senior Frontend: Frontend system design

> **Cách dùng trang này.** Vòng system design frontend là một buổi thiết kế mở 45–60 phút, không có đáp án đúng duy nhất. Người phỏng vấn chấm cách bạn hỏi yêu cầu, chia hệ thống, chọn đánh đổi và nói ra lý do. Vì vậy trang này gồm ba phần: **mục 1** là khung trả lời dùng cho mọi đề, **mục 2–8** là bảy bài thiết kế mẫu, **mục 9–16** là các chủ đề nền hay bị hỏi dồn. Mỗi mục có cốt lõi, sơ đồ, một tình huống theo nhịp *đo → khoanh vùng → sửa → kiểm lại*, câu hỏi kèm câu hỏi dồn, rồi bẫy và đánh đổi. Trước buổi phỏng vấn, đọc lại mục 1 và bảng **Ôn nhanh 1 trang** ở cuối.
>
> Phần lớn lời khuyên kiến trúc là kinh nghiệm chứ không phải sự thật kiểm được. Chỗ nào có dấu 💭 là lời khuyên thiết kế suy từ kinh nghiệm, chưa có nguồn trực tiếp: coi là gợi ý để bàn, không phải chân lý. Hành vi kỹ thuật cụ thể (SSE tự kết nối lại, giới hạn kết nối HTTP/1.1, thuộc tính ARIA, tiêu chí WCAG…) đều có link nguồn chính thức ngay tại chỗ hoặc ở mục "Đọc sâu". Code trong trang là minh họa rút gọn, chưa chạy nguyên văn.
>
> Trang này không lặp lại cơ chế đã có ở trang khác mà dẫn chéo: render và state trong React ở [react.md](react.md), event loop và hủy request ở [js-runtime.md](js-runtime.md), Core Web Vitals và cache HTTP ở [hieu-nang.md](hieu-nang.md), storage, Service Worker và Observer ở [trinh-duyet.md](trinh-duyet.md), ARIA và form ở [html-css-a11y.md](html-css-a11y.md). Ở đây chỉ tập trung vào **quyết định kiến trúc và đánh đổi**.

## Mục lục

0. [Bức tranh tổng: các tầng của một ứng dụng frontend](#0-bức-tranh-tổng-các-tầng-của-một-ứng-dụng-frontend)
1. [Khung trả lời một buổi system design frontend](#1-khung-trả-lời-một-buổi-system-design-frontend)
2. [Bài mẫu: news feed và infinite scroll](#2-bài-mẫu-news-feed-và-infinite-scroll)
3. [Bài mẫu: autocomplete và typeahead](#3-bài-mẫu-autocomplete-và-typeahead)
4. [Bài mẫu: chat realtime](#4-bài-mẫu-chat-realtime)
5. [Bài mẫu: trình soạn thảo cộng tác, OT và CRDT](#5-bài-mẫu-trình-soạn-thảo-cộng-tác-ot-và-crdt)
6. [Bài mẫu: dashboard dữ liệu lớn và bảng virtualized](#6-bài-mẫu-dashboard-dữ-liệu-lớn-và-bảng-virtualized)
7. [Bài mẫu: checkout và form nhiều bước](#7-bài-mẫu-checkout-và-form-nhiều-bước)
8. [Bài mẫu: image carousel và media gallery](#8-bài-mẫu-image-carousel-và-media-gallery)
9. [API layer và caching: REST, GraphQL, BFF](#9-api-layer-và-caching-rest-graphql-bff)
10. [Realtime: polling, SSE, WebSocket](#10-realtime-polling-sse-websocket)
11. [Offline-first](#11-offline-first)
12. [Micro-frontend: khi nào nên, khi nào không](#12-micro-frontend-khi-nào-nên-khi-nào-không)
13. [Monorepo](#13-monorepo)
14. [Design system](#14-design-system)
15. [Feature flag](#15-feature-flag)
16. [Observability: logging, RUM, error tracking](#16-observability-logging-rum-error-tracking)
17. [Ôn nhanh 1 trang](#17-ôn-nhanh-1-trang)
18. [Thuật ngữ Anh–Việt](#18-thuật-ngữ-anhviệt)

---

## 0. Bức tranh tổng: các tầng của một ứng dụng frontend

Đề system design frontend thường chỉ có một câu: "Thiết kế news feed", "Thiết kế Google Docs". Khác vòng backend, người phỏng vấn không chờ bạn vẽ database sharding hay load balancer. Họ muốn thấy bạn chia **phía client** thành các tầng có trách nhiệm rõ, và biết mỗi tầng giao tiếp với server ra sao. 💭

Một cách chia hay dùng gồm năm tầng 💭:
- **View** (giao diện): component, layout, a11y, i18n.
- **Client state** (state phía client): state của UI như tab đang mở, ô đang gõ, bản nháp.
- **Data layer** (tầng dữ liệu): cache của server state theo key, chuẩn hóa, optimistic update, hàng đợi gửi lại.
- **Transport** (tầng vận chuyển): REST, GraphQL, SSE, WebSocket, kèm retry và hủy request.
- **Biên mạng**: CDN, BFF (Backend For Frontend, backend riêng cho một trải nghiệm), rồi mới tới các service.

Cắt ngang mọi tầng là các mối quan tâm phi chức năng: hiệu năng, accessibility, i18n, bảo mật, khả năng quan sát. Một câu trả lời senior là câu trả lời nhắc tới chúng **đúng tầng** chứ không liệt kê ở cuối cho đủ. 💭

```mermaid
flowchart TD
  subgraph CLIENT["Trình duyệt"]
    V["View: component, layout, a11y, i18n"]
    CS["Client state: UI, bản nháp, lựa chọn"]
    DL["Data layer: cache theo key, chuẩn hóa, optimistic, hàng đợi offline"]
    TR["Transport: fetch, SSE, WebSocket, retry, hủy"]
    SW["Service Worker và storage: Cache API, IndexedDB"]
  end
  subgraph EDGE["Biên mạng"]
    CDN["CDN: HTML, asset tĩnh, ảnh"]
    BFF["BFF hoặc API gateway"]
  end
  SVC["Các service backend"]
  V --> CS
  V --> DL
  DL --> TR
  TR --> SW
  SW --> CDN
  SW --> BFF
  BFF --> SVC
  X["Cắt ngang: hiệu năng, a11y, i18n, bảo mật, observability"] -.-> V
  X -.-> DL
  X -.-> TR
```

**Ba câu then chốt để nói trong phỏng vấn:**
- Tách **server state** (dữ liệu thuộc server, client chỉ giữ bản sao có hạn dùng) khỏi **client state** (chỉ tồn tại ở client). Phần lớn độ phức tạp của frontend nằm ở tầng dữ liệu, không ở component. Cơ chế React xem [react, mục 8](react.md#8-quản-lý-state-context-store-ngoài-server-state). 💭
- Mọi quyết định đều là đánh đổi có điều kiện: "Tôi chọn X **vì** yêu cầu Y, **nếu** Y đổi thì tôi đổi sang Z." 💭
- Đo trước khi tối ưu, và đặt chỉ số đo ngay trong thiết kế (Core Web Vitals, tỉ lệ lỗi, độ trễ tin nhắn), không để tới lúc có sự cố. 💭

---

## 1. Khung trả lời một buổi system design frontend

### Cốt lõi

Khung dưới đây không phải công thức bắt buộc. Nó giúp bạn không quên phần nào khi bị áp lực thời gian, và giúp người phỏng vấn theo được mạch. Nói trước khung ở phút đầu ("Tôi sẽ đi qua yêu cầu, kiến trúc, data model, state, rendering, rồi các mối quan tâm phi chức năng và đánh đổi") là cách cho thấy bạn có cấu trúc. 💭

**1. Làm rõ yêu cầu.** Đừng vẽ gì trước khi hỏi. 💭
- *Chức năng*: người dùng làm được gì? Chọn 3–4 luồng chính, nói rõ cái gì để ngoài phạm vi. Ví dụ feed: xem, đăng, thích, bình luận; ngoài phạm vi: quảng cáo, chỉnh sửa ảnh.
- *Phi chức năng*: thiết bị nào (mobile yếu, desktop), mạng nào (3G, offline), quy mô (bao nhiêu item, bao nhiêu người cùng sửa), độ tươi dữ liệu (realtime hay vài phút cũng được), SEO có cần không, a11y ở mức nào (WCAG 2.2 AA là mức hay được đặt 💭), bao nhiêu ngôn ngữ, có RTL không.
- Ghi yêu cầu lên bảng thành danh sách ngắn. Về sau mỗi quyết định nên trỏ ngược về một dòng trong danh sách đó. 💭

**2. Kiến trúc tổng quan.** Vẽ một sơ đồ khối: server và API ở một bên, client chia thành các component lớn và tầng dữ liệu ở bên kia. Nói luồng dữ liệu một chiều: sự kiện người dùng → hành động → tầng dữ liệu → view.

**3. Data model và API.**
- *Data model*: entity nào, quan hệ ra sao, client có cần chuẩn hóa (normalize, lưu mỗi entity một lần theo id) không. Feed có `Post`, `User`, `Comment`; cùng một `User` hiện ở nhiều post thì chuẩn hóa để đổi avatar một chỗ là đổi khắp nơi. 💭
- *API*: endpoint hay query nào, phân trang kiểu gì (cursor hay offset), realtime đi kênh nào, lỗi trả về ra sao, có idempotency key cho thao tác ghi không.

**4. State và data flow.** Phân loại từng mẩu state: server state (vào cache theo key), client state toàn cục (người dùng hiện tại, theme), client state cục bộ (ô đang gõ), state trên URL (bộ lọc, trang, tab, để chia sẻ link và nút Back chạy đúng). Nói rõ ai là nguồn sự thật cho mỗi mẩu. 💭

**5. Rendering strategy.** CSR, SSR, SSG, streaming, hay trộn theo route. Câu hỏi quyết định: có cần SEO không, nội dung có cá nhân hóa không, bao lâu đổi một lần. Cái giá hiệu năng của từng kiểu xem [hieu-nang, mục 9](hieu-nang.md#9-rendering-strategies-và-cái-giá-hiệu-năng); Server Components và hydration xem [react, mục 7](react.md#7-server-components-ssr-và-hydration).

**6. Các mối quan tâm phi chức năng.** Đi lần lượt, mỗi mục một hai câu gắn với đề:
- *Hiệu năng*: ngân sách LCP, INP, CLS ([hieu-nang, mục 1](hieu-nang.md#1-core-web-vitals-ngưỡng-field-và-lab)), code splitting, virtualization, ảnh responsive.
- *A11y*: pattern ARIA nào (combobox, feed, grid, carousel), focus đi đâu sau mỗi thao tác, thông báo qua live region.
- *I18n*: chuỗi tách khỏi code, định dạng số, ngày, tiền bằng `Intl`, RTL bằng thuộc tính `dir` và CSS logical properties, chừa chỗ cho chuỗi dài hơn tiếng Anh.
- *Bảo mật*: XSS khi hiển thị nội dung người dùng, CSP, token không để trong `localStorage` ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)), CSRF, idempotency cho thanh toán.
- *Observability*: đo gì từ người dùng thật (RUM), lỗi đi đâu, cảnh báo khi nào (mục 16).

**7. Đánh đổi.** Chủ động nói ít nhất hai quyết định có phương án thay thế, và điều kiện để đổi phương án. Đây thường là phần phân biệt senior với mid. 💭

### Sơ đồ

```mermaid
flowchart LR
  R["1. Yêu cầu: chức năng và phi chức năng"] --> A["2. Kiến trúc tổng quan"]
  A --> D["3. Data model và API"]
  D --> S["4. State và data flow"]
  S --> RS["5. Rendering strategy"]
  RS --> NF["6. Hiệu năng, a11y, i18n, bảo mật, observability"]
  NF --> T["7. Đánh đổi và hướng mở rộng"]
  T -. "người phỏng vấn đổi giả định" .-> R
```

**Phân bổ thời gian gợi ý cho buổi 45–60 phút** (💭 toàn bộ bảng này là kinh nghiệm, điều chỉnh theo tín hiệu của người phỏng vấn):

| Phần | Buổi 45 phút | Buổi 60 phút | Dấu hiệu nên chuyển phần |
|---|---|---|---|
| Làm rõ yêu cầu | 5 phút | 5–8 phút | Đã có danh sách chức năng và 4–6 yêu cầu phi chức năng được xác nhận |
| Kiến trúc tổng quan | 5–7 phút | 8–10 phút | Sơ đồ khối có client, data layer, API, kênh realtime |
| Data model và API | 7–8 phút | 10 phút | Có entity, endpoint chính, kiểu phân trang |
| State, data flow, rendering | 8–10 phút | 10–12 phút | Mỗi loại state có chỗ ở, đã chọn chiến lược render |
| Đi sâu 1–2 điểm khó | 10 phút | 15 phút | Người phỏng vấn thường chọn chỗ này, theo họ |
| Phi chức năng, đánh đổi, tổng kết | 5 phút | 5 phút | Tóm tắt bằng 3–4 câu |

### Tình huống thực chiến

**Buổi phỏng vấn trôi: 25 phút đã qua mà mới vẽ xong component tree.**

- **Đo.** Đặt mốc trong đầu: phút 10 phải có sơ đồ kiến trúc, phút 20 phải có API và state. Lỡ mốc nào thì nói ra: "Tôi sẽ đi nhanh phần component để còn thời gian cho data layer." 💭
- **Khoanh vùng.** Nguyên nhân hay gặp là đi sâu vào chi tiết component (props, CSS) trước khi có bức tranh tổng. Người phỏng vấn senior quan tâm ranh giới và luồng dữ liệu hơn tên prop. 💭
- **Sửa.** Gom component tree thành 4–6 khối lớn. Hỏi thẳng: "Anh muốn tôi đi sâu phần nào: phân trang và cache, hay realtime?" Câu hỏi này vừa tiết kiệm thời gian vừa cho thấy bạn biết ưu tiên. 💭
- **Kiểm lại.** Cuối buổi, tóm tắt theo khung: yêu cầu nào dẫn tới quyết định nào, đánh đổi nào đã chấp nhận, nếu có thêm thời gian sẽ làm gì. 💭

### Câu hỏi hay gặp

**H1. Vì sao không nhảy vào vẽ component ngay?**
Vì cùng một đề có thể ra thiết kế rất khác nhau tùy yêu cầu: feed cho 100 người dùng nội bộ khác feed công khai cần SEO và chạy trên điện thoại yếu. Hỏi yêu cầu trước thì mọi quyết định sau đều có lý do để trỏ về. 💭
- *Hỏi dồn:* "Người phỏng vấn bảo 'tùy bạn giả định'?" → Nói giả định thành lời và ghi lên bảng ("Giả định: 10 triệu người dùng, đa số mobile, cần SEO cho trang post công khai"), rồi đi tiếp. Giả định nói ra thì sửa được; giả định ngầm thì người nghe không biết bạn đang thiết kế cho cái gì. 💭

**H2. Nên chuẩn hóa dữ liệu ở client khi nào?**
Khi cùng một entity xuất hiện ở nhiều chỗ và đổi được: tác giả trên nhiều post, sản phẩm vừa trong giỏ vừa trong danh sách. Không cần khi dữ liệu chỉ đọc và hiện một chỗ: chuẩn hóa thêm code ghép lại khi render. 💭
- *Hỏi dồn:* "Thư viện cache theo key như TanStack Query không chuẩn hóa, vậy đổi tên người dùng thì sao?" → Invalidate các key liên quan sau mutation, hoặc sửa thẳng cache của các key đó. Chấp nhận một lần tải lại để đổi lấy cấu trúc đơn giản. Nếu entity dùng chung quá nhiều thì cân nhắc client có cache chuẩn hóa (ví dụ client GraphQL). 💭

**H3. Bị hỏi "Nếu số người dùng tăng 100 lần thì sao?" ở một đề frontend?**
Tách hai phía: phía server (CDN, cache HTTP, rate limit, phân trang bắt buộc) và phía client (quy mô dữ liệu trên một máy không đổi theo số người dùng, nhưng tần suất sự kiện realtime có thể tăng: gộp, throttle, bỏ bớt cập nhật không thấy trên màn hình). 💭
- *Hỏi dồn:* "Server trả 429?" → `429 Too Many Requests` là rate limiting, có thể kèm `Retry-After` cho biết bao lâu mới gửi lại ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/429)). Client tôn trọng `Retry-After`, nếu không có thì backoff lũy thừa có jitter.

### Bẫy và đánh đổi

- Liệt kê công nghệ thay cho lý do ("dùng Redux, GraphQL, Next.js") mà không nói yêu cầu nào dẫn tới chúng. 💭
- Bỏ qua phi chức năng tới phút cuối: a11y, i18n nói trong 30 giây cuối nghe như danh sách kiểm cho đủ. 💭
- Vẽ backend quá sâu (sharding, queue) trong vòng frontend: tốn thời gian ở chỗ người phỏng vấn không chấm. Chỉ cần nói hợp đồng API bạn cần. 💭
- Không đổi thiết kế khi người phỏng vấn đổi giả định: họ đổi giả định chính là để xem bạn có đổi theo được không. 💭

### Đọc sâu

- [web.dev: Rendering on the Web](https://web.dev/articles/rendering-on-the-web)
- [web.dev: Web Vitals](https://web.dev/articles/vitals)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

---

## 2. Bài mẫu: news feed và infinite scroll

### Cốt lõi

**Yêu cầu mẫu.** Chức năng: xem feed cá nhân hóa, cuộn vô tận, đăng bài, thích, bình luận, thấy có bài mới. Phi chức năng: đa số người dùng mobile, trang post công khai cần SEO, cuộn mượt trên máy yếu, quay lại từ trang chi tiết phải về đúng chỗ, a11y cho người dùng trình đọc màn hình.

**Kiến trúc.** `FeedPage` gồm `Composer`, `NewPostsBanner`, `FeedList` và `PostItem`. Tầng dữ liệu giữ một *infinite query* (truy vấn nhiều trang) theo key `["feed", userId]`, mỗi trang là một mảng id kèm `nextCursor`. Entity `Post` và `User` được chuẩn hóa để thích một bài ở feed thì trang chi tiết cũng thấy. 💭

**Ba quyết định chính:**
- **Phân trang bằng cursor, không bằng offset.** Feed liên tục có bài mới chèn lên đầu. Với `?offset=20`, khi có 3 bài mới thì trang 2 trả lại 3 bài cuối của trang 1 (trùng), còn nếu bài bị xóa thì có bài bị bỏ sót. Cursor (`?after=<id hoặc mốc thời gian của bài cuối>`) neo vào phần tử chứ không neo vào vị trí, nên không bị lệch. Đổi lại cursor không nhảy thẳng tới "trang 50" được, điều feed cũng không cần. 💭
- **Bài mới không tự chèn lên đầu.** Chèn khi người dùng đang đọc sẽ đẩy nội dung xuống (layout shift, xem [hieu-nang, mục 4](hieu-nang.md#4-cls-session-window-và-giữ-chỗ)) và làm mất chỗ đang đọc. Thay vào đó hiện banner "Có 5 bài mới", bấm mới chèn và cuộn lên. Kênh báo bài mới có thể là polling thưa hoặc SSE, không cần WebSocket vì luồng chỉ một chiều (mục 10). 💭
- **Tải trang tiếp bằng sentinel** (phần tử canh) quan sát bởi `IntersectionObserver` với `rootMargin` dương để bắt đầu tải trước khi người dùng chạm đáy. MDN liệt kê infinite scrolling là một use case chính của API này, và `rootMargin` dương nới hộp root để phần tử "giao" trước khi thực sự hiện ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API)). Cơ chế observer xem [trinh-duyet, mục 9](trinh-duyet.md#9-observer-apis-intersection-resize-mutation).

**Rendering.** Trang post công khai SSR hoặc SSG để có SEO và LCP tốt. Feed cá nhân: SSR trang đầu nếu cần LCP nhanh, các trang sau tải ở client. 💭 Danh sách vài trăm item thì DOM còn chịu được; nghìn item trở lên trên máy yếu thì cân nhắc virtualization (chỉ render phần trong khung nhìn), chấp nhận độ phức tạp đo chiều cao item động. 💭

**A11y.** APG có pattern **feed**: container `role="feed"`, mỗi bài là `article`, đặt `aria-busy="true"` trong lúc thêm bài và **bắt buộc** trả về `false` khi xong, mỗi bài có `aria-posinset`, `aria-setsize` là `-1` khi không biết tổng ([APG Feed](https://www.w3.org/WAI/ARIA/apg/patterns/feed/)).

### Sơ đồ

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant L as FeedList
  participant C as Cache infinite query
  participant A as API
  U->>L: cuộn gần đáy, sentinel giao rootMargin
  L->>C: fetchNextPage
  C->>A: GET /feed?after=cursor_trang_cuoi
  A-->>C: 20 bài và nextCursor
  C-->>L: nối trang mới, giữ tham chiếu các trang cũ
  Note over A,C: Có bài mới ở server
  A-->>C: SSE báo có 5 bài mới
  C-->>L: hiện banner, không chèn vào danh sách
  U->>L: bấm banner
  L->>C: tải trang đầu mới, chèn lên đầu, cuộn lên
```

### Tình huống thực chiến

**Người dùng phàn nàn: bấm vào một bài rồi Back thì feed nhảy về đầu, thỉnh thoảng thấy bài trùng.**

- **Đo.** Thêm sự kiện RUM khi Back về feed: vị trí cuộn trước khi rời, vị trí sau khi về, số trang đang có trong cache. Đếm id trùng trong danh sách đã render và gửi lên làm chỉ số. 💭
- **Khoanh vùng.** Bài trùng chỉ xảy ra khi có bài mới giữa hai lần tải trang: dấu hiệu của phân trang offset. Nhảy về đầu khi Back: cache của query bị dọn hoặc trang đầu được tải lại, danh sách ngắn hơn vị trí cuộn cũ nên trình duyệt không khôi phục được.
- **Sửa.** Đổi sang cursor. Giữ cache feed lâu hơn thời gian người dùng hay ở trang chi tiết. Với danh sách ảo hóa, trình duyệt không tự khôi phục đúng vì chiều cao thật chỉ có sau khi đo: đặt `history.scrollRestoration = "manual"` (giá trị `manual` nghĩa là trình duyệt không khôi phục vị trí, [MDN](https://developer.mozilla.org/en-US/docs/Web/API/History/scrollRestoration)), lưu id bài đầu đang thấy cùng độ lệch, khi về thì cuộn tới đó. Cơ chế history và bfcache xem [trinh-duyet, mục 10](trinh-duyet.md#10-history-navigation-api-và-bfcache).
- **Kiểm lại.** Chỉ số id trùng về 0. Độ lệch vị trí trước và sau Back nằm trong một ngưỡng nhỏ. CLS của trang feed không tăng.

### Câu hỏi hay gặp

**H1. Infinite scroll hay nút "Tải thêm" hay phân trang số?**
Infinite scroll hợp nội dung lướt, không có mục tiêu tìm. Nó làm footer không bao giờ tới được và khó quay lại đúng chỗ. Nút "Tải thêm" giữ quyền kiểm soát cho người dùng và tốt cho bàn phím. Phân trang số hợp kết quả tìm kiếm cần chia sẻ link "trang 3". 💭
- *Hỏi dồn:* "Người dùng bàn phím trong infinite scroll?" → Pattern feed của APG gợi ý Page Down và Page Up để chuyển giữa các bài, và nói rõ đây là khuyến nghị chứ chưa phải quy ước phổ biến ([APG Feed](https://www.w3.org/WAI/ARIA/apg/patterns/feed/)). Vẫn nên có cách nhảy qua feed tới nội dung sau.

**H2. Thích một bài: làm optimistic thế nào?**
Cập nhật cache ngay (tăng số thích, đổi màu nút), gửi request, lỗi thì hoàn tác và báo. Thích là thao tác rẻ, hoàn tác được, nên lạc quan hợp lý. Cơ chế React xem [react, mục 9](react.md#9-form-actions-và-optimistic-update). 💭
- *Hỏi dồn:* "Bấm thích rồi bỏ thích liên tục năm lần?" → Đừng gửi năm request đua nhau: gửi trạng thái cuối (`PUT /posts/1/like {liked: true}`) thay vì toggle, để thứ tự về không quan trọng, hoặc debounce theo bài. 💭

**H3. Ảnh trong feed làm LCP và CLS xấu?**
Ảnh bài đầu không lazy-load (web.dev ghi nhận lazy-load ảnh trên màn hình đầu làm LCP xấu đi, [web.dev](https://web.dev/articles/lcp-lazy-loading)), các ảnh sau thì lazy. Mọi ảnh có `width`, `height` hoặc `aspect-ratio` để giữ chỗ. Chi tiết xem [hieu-nang, mục 7](hieu-nang.md#7-ảnh-và-font).
- *Hỏi dồn:* "Server không biết kích thước ảnh người dùng tải lên?" → Đo lúc upload và lưu vào data model. Đây là ví dụ yêu cầu frontend đẩy ngược lên API. 💭

### Bẫy và đánh đổi

- Virtualization làm `Ctrl+F` của trình duyệt không tìm được bài ngoài khung nhìn, và trình đọc màn hình chỉ thấy phần đã render. Chỉ dùng khi đo thấy DOM lớn gây chậm. 💭
- Không giới hạn số trang giữ trong bộ nhớ: cuộn một giờ là vài nghìn bài kèm ảnh. Có thể bỏ trang xa ra khỏi cache và tải lại khi cuộn ngược. 💭
- Quên `aria-busy="false"` khi tải xong: trình đọc màn hình có thể không đọc nội dung mới ([APG Feed](https://www.w3.org/WAI/ARIA/apg/patterns/feed/)).
- Sentinel đặt sai chỗ trong container cuộn riêng: `root` của observer phải là container đó, không phải viewport. 💭

### Đọc sâu

- [MDN: Intersection Observer API](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API)
- [APG: Feed Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/feed/)
- [GraphQL Cursor Connections Specification](https://relay.dev/graphql/connections.htm)

---

## 3. Bài mẫu: autocomplete và typeahead

### Cốt lõi

**Yêu cầu mẫu.** Gõ vào ô tìm kiếm thì hiện gợi ý từ server, chọn bằng chuột hoặc bàn phím, làm nổi phần khớp. Phi chức năng: cảm giác tức thì, không spam server, đúng thứ tự kết quả, dùng được với trình đọc màn hình.

**Kiến trúc.** Một component `Combobox` gồm ô nhập và listbox, một hook dữ liệu `useSuggestions(query)` gồm ba lớp: **debounce** (chờ người dùng ngừng gõ một chút), **cache theo query** (Map giới hạn kích thước, bỏ mục cũ nhất), **request có hủy** (`AbortController`). 💭

**Bốn quyết định chính:**
- **Debounce và độ dài tối thiểu.** Chờ khoảng vài trăm mili giây sau phím cuối và chỉ gọi khi có từ 1–2 ký tự trở lên. Giá trị cụ thể chỉnh theo đo đạc, không có con số chuẩn. 💭
- **Chống kết quả cũ đè kết quả mới.** Gõ "re" rồi "rea": nếu response của "re" về sau "rea" thì listbox hiện sai. Hủy request cũ bằng `AbortController`, và chỉ nhận response khớp query hiện tại. Cơ chế hủy xem [js-runtime, mục 4](js-runtime.md#4-async-hủy-và-giới-hạn-đồng-thời).
- **Cache.** Xóa ký tự rồi gõ lại thì lấy từ cache ngay. Nếu server trả trọn bộ kết quả cho một tiền tố ngắn thì lọc tiếp ở client cho tiền tố dài hơn, khỏi gọi mạng. 💭
- **Server hay client.** Tập dữ liệu nhỏ, ít đổi (danh sách quốc gia) thì tải một lần và lọc ở client. Tập lớn hoặc cá nhân hóa thì gọi server. 💭

**A11y.** Theo pattern combobox của APG: ô nhập có `role="combobox"`, `aria-expanded` phản ánh listbox đang mở hay đóng, `aria-controls` trỏ tới listbox khi nó hiện, `aria-activedescendant` trỏ tới option đang được chọn bằng phím mũi tên, `aria-autocomplete` là `none`, `list` hoặc `both`. **Focus DOM ở lại ô nhập** trong khi người dùng di chuyển giữa các option ([APG Combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)). Số kết quả nên được báo qua một live region. 💭 Chi tiết ARIA xem [html-css-a11y, mục 9](html-css-a11y.md#9-wcag-22-accessible-name-và-aria).

### Sơ đồ

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant I as Combobox
  participant H as useSuggestions
  participant A as API
  U->>I: gõ r, e
  I->>H: query re, chờ debounce
  H->>A: GET /suggest?q=re, signal 1
  U->>I: gõ a
  I->>H: query rea
  H->>H: abort signal 1
  H->>A: GET /suggest?q=rea, signal 2
  A-->>H: kết quả rea
  H-->>I: cập nhật listbox, lưu cache rea
  U->>I: xóa a
  I->>H: query re
  H-->>I: không có trong cache thì gọi lại, có thì trả ngay
```

### Tình huống thực chiến

**Gợi ý thỉnh thoảng hiện kết quả của từ trước đó, và log server cho thấy số request gấp nhiều lần số lần tìm thật.**

- **Đo.** Ở DevTools Network, gõ nhanh một từ: đếm request và xem response nào về sau cùng. Trong RUM, ghi query đang hiển thị và query của response vừa áp, gửi sự kiện khi hai cái lệch. 💭
- **Khoanh vùng.** Không debounce nên mỗi phím một request. Không hủy hay kiểm query nên response chậm về sau đè lên.
- **Sửa.**

```js
// Minh họa: debounce, cache, hủy request cũ.
const cache = new Map(); // giới hạn kích thước ở bản thật
let controller;

async function suggest(q) {
  if (cache.has(q)) return cache.get(q);
  controller?.abort();
  controller = new AbortController();
  const res = await fetch(`/suggest?q=${encodeURIComponent(q)}`, { signal: controller.signal });
  const data = await res.json();
  cache.set(q, data);
  return data;
}
```

  Khi render phần khớp, tách chuỗi thành các đoạn text và bọc phần khớp bằng `<mark>`, không ghép HTML rồi gán `innerHTML`: chuỗi gợi ý đến từ dữ liệu người dùng khác có thể chứa mã độc. 💭
- **Kiểm lại.** Số request mỗi lần tìm giảm mạnh, chỉ số lệch query về 0. Kiểm bằng trình đọc màn hình rằng option đang chọn được đọc khi nhấn mũi tên.

### Câu hỏi hay gặp

**H1. Debounce hay throttle?**
Debounce chờ người dùng dừng rồi mới gọi một lần, hợp gợi ý tìm kiếm. Throttle gọi đều đặn trong lúc gõ, hợp khi cần phản hồi liên tục (ví dụ cập nhật bản đồ khi kéo). 💭
- *Hỏi dồn:* "Debounce làm chậm cảm giác?" → Hiện ngay kết quả từ cache hoặc lọc client, gọi server sau. Hoặc trong React dùng `useDeferredValue` để render danh sách không chặn ô nhập ([react, mục 5](react.md#5-concurrent-rendering-và-transition)).

**H2. Vì sao focus DOM ở lại ô nhập thay vì chuyển vào option?**
Để người dùng vẫn gõ tiếp được. `aria-activedescendant` báo cho công nghệ hỗ trợ biết option nào đang "được focus" mà không dời focus thật ([APG Combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)).
- *Hỏi dồn:* "Option đang chọn bị cuộn khỏi listbox?" → Tự cuộn option đó vào khung nhìn khi đổi `aria-activedescendant`, vì focus thật không dời nên trình duyệt không tự cuộn. 💭

**H3. Cache nên sống bao lâu?**
Gợi ý ít đổi (tên sản phẩm) thì giữ cả phiên. Gợi ý cá nhân hóa hay theo thời gian thực (tin nóng) thì vài phút. Giới hạn kích thước để không phình bộ nhớ trong phiên dài. 💭
- *Hỏi dồn:* "Có dùng HTTP cache thay cho Map?" → Được, nếu server đặt `Cache-Control` hợp lý cho endpoint gợi ý. Map trong bộ nhớ vẫn nhanh hơn vì không qua tầng mạng ([hieu-nang, mục 8](hieu-nang.md#8-http-caching-cdn-và-bfcache)). 💭

### Bẫy và đánh đổi

- Debounce quá dài thì chậm, quá ngắn thì không giảm request. Đo rồi chỉnh. 💭
- Listbox đóng khi blur ngay lập tức làm click chuột vào option không kịp ăn: xử lý chọn ở `pointerdown` hoặc hoãn đóng. 💭
- Chỉ hủy ở client không giảm tải server nếu server không dừng xử lý khi kết nối đóng. 💭
- `aria-controls` chỉ cần khi popup hiện ([APG Combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)); để nó trỏ tới phần tử không tồn tại là lỗi tham chiếu.

### Đọc sâu

- [APG: Combobox Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)
- [MDN: AbortController](https://developer.mozilla.org/en-US/docs/Web/API/AbortController)

---

## 4. Bài mẫu: chat realtime

### Cốt lõi

**Yêu cầu mẫu.** Chat 1–1 và nhóm, nhận tin tức thì, trạng thái gửi (đang gửi, đã gửi, đã đọc), "đang gõ", tải lịch sử khi cuộn lên, gửi được lúc mạng chập chờn. Phi chức năng: không mất tin, không trùng tin, đúng thứ tự trong một cuộc trò chuyện, nhiều tab cùng mở.

**Transport.** Chat là hai chiều với tần suất cao, nên WebSocket là lựa chọn tự nhiên. Phương án khác: SSE để nhận, `POST` để gửi; đơn giản hơn với hạ tầng HTTP và có sẵn cơ chế tự kết nối lại (mục 10). 💭 Dù chọn gì, API `WebSocket` không tự kết nối lại: spec không định nghĩa retry, ứng dụng phải tự viết; và không có phương thức gửi ping frame từ JavaScript, spec ghi rõ Ping và Pong "are not currently exposed in the API" ([WHATWG WebSockets](https://websockets.spec.whatwg.org/)). Vì vậy heartbeat (nhịp kiểm kết nối) phải làm ở tầng ứng dụng: gửi tin `ping` của riêng mình và coi mất kết nối nếu không thấy trả lời trong một khoảng. 💭

**Mô hình tin nhắn.** Mỗi tin có:
- `clientId`: client tự sinh khi bấm gửi. Dùng để khử trùng khi gửi lại, và để thay tin tạm bằng tin thật khi server xác nhận.
- `seq`: số thứ tự server gán trong từng cuộc trò chuyện. Client sắp xếp theo `seq` chứ không theo giờ máy, vì giờ máy các thiết bị lệch nhau. Thấy `seq` nhảy cóc (nhận 41 rồi 44) thì biết thiếu 42, 43 và tải bù. 💭

**Kết nối lại.** Backoff lũy thừa có **jitter** (độ ngẫu nhiên): nếu mọi client cùng lùi về một mốc thời gian thì lúc thử lại chúng lại cùng làm quá tải server ([AWS Builders' Library](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter)). Sau khi nối lại, gửi `seq` cuối đã thấy để server trả phần thiếu. 💭

**Nhiều tab.** Mỗi tab một WebSocket thì tốn kết nối và dễ lệch trạng thái "đã đọc". Có thể bầu một tab làm leader giữ kết nối và phát tin cho tab khác qua `BroadcastChannel`, dùng Web Locks để bầu ([trinh-duyet, mục 8](trinh-duyet.md#8-giao-tiếp-giữa-các-tab-broadcastchannel-storage-event-web-locks)). Đánh đổi là thêm độ phức tạp khi tab leader đóng. 💭

**A11y.** Khung tin nhắn dùng `role="log"`: role này có `aria-live` ngầm định là `polite`, MDN lấy chính chat log làm ví dụ, và log cần tên truy cập qua `aria-label` hoặc `aria-labelledby` ([MDN log role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/log_role)).

### Sơ đồ

```mermaid
stateDiagram-v2
  [*] --> Pending: bấm gửi, sinh clientId, hiện tin tạm
  Pending --> Sent: server ack kèm seq
  Pending --> Failed: hết thời gian hoặc lỗi
  Failed --> Pending: thử lại cùng clientId
  Sent --> Delivered: người nhận đã nhận
  Delivered --> Read: người nhận đã xem
  Read --> [*]
```

```mermaid
sequenceDiagram
  participant T as Tab
  participant Q as Hàng đợi gửi
  participant W as WebSocket
  participant S as Server
  T->>Q: tin mới, clientId c1
  Q->>W: gửi c1
  W--xS: mất kết nối
  W->>W: backoff có jitter rồi nối lại
  W->>S: resume, seq cuối đã thấy là 40
  S-->>W: tin 41 đến 43 bị lỡ
  Q->>W: gửi lại c1
  S-->>W: ack c1 thành seq 44, không tạo trùng
  W-->>T: thay tin tạm c1 bằng tin seq 44
```

### Tình huống thực chiến

**Người dùng báo thỉnh thoảng thấy một tin hai lần, và đôi khi tin đến sai thứ tự sau khi mở lại laptop.**

- **Đo.** Ghi log ở client mỗi lần nối lại: lý do đóng, thời gian mất kết nối, `seq` cuối, số tin nhận bù. Đếm tin trùng theo `clientId` và theo `seq` trong store. 💭
- **Khoanh vùng.** Tin trùng: client gửi lại sau timeout nhưng server đã xử lý lần đầu, và server không khử trùng theo `clientId`. Sai thứ tự: tin nhận bù qua REST và tin mới qua socket được nối vào mảng theo thứ tự về, không theo `seq`.
- **Sửa.** Server coi `clientId` là idempotency key cho tin gửi. Store ở client là map theo `seq`, render theo `seq` tăng dần, tin tạm (chưa có `seq`) luôn ở cuối. Khi tab ẩn lâu, kiểm kết nối ngay lúc tab hiện lại thay vì chờ heartbeat tiếp theo ([trinh-duyet, mục 11](trinh-duyet.md#11-page-lifecycle-và-visibility)). 💭
- **Kiểm lại.** Thử bằng DevTools: chuyển Network sang Offline giữa lúc gửi, bật lại, kiểm không trùng, không mất, đúng thứ tự. Theo dõi chỉ số tin trùng trên RUM về 0.

### Câu hỏi hay gặp

**H1. "Đang gõ" gửi thế nào cho rẻ?**
Không gửi mỗi phím. Gửi `typing:start` khi bắt đầu, lặp lại thưa (vài giây một lần) khi còn gõ, và để phía nhận tự tắt chỉ báo sau một khoảng không thấy cập nhật. Sự kiện này không cần lưu, không cần đảm bảo tới. 💭
- *Hỏi dồn:* "Nhóm 500 người?" → Gộp thành "Nhiều người đang gõ", và server có thể chỉ phát cho người đang mở cuộc trò chuyện. 💭

**H2. Tin nhắn có thể bị mất ở đâu?**
Ở khoảng giữa lúc mất kết nối và lúc client nhận ra. Vì thế cần ack từ server cho tin gửi đi, và cơ chế nhận bù theo `seq` cho tin đến. Tin chưa ack nằm trong hàng đợi, có thể lưu vào IndexedDB để sống qua lần tải lại trang (mục 11). 💭
- *Hỏi dồn:* "Có nên giữ WebSocket mở khi người dùng rời trang?" → Web.dev khuyên đóng kết nối ở `pagehide` hoặc `freeze` và mở lại ở `pageshow` hoặc `resume`; một số trình duyệt không đưa trang có WebSocket đang mở vào bfcache ([web.dev bfcache](https://web.dev/articles/bfcache)).

**H3. Lịch sử dài hàng nghìn tin, cuộn lên tải thêm thì màn hình nhảy?**
Khi chèn tin cũ lên đầu, nội dung đang xem bị đẩy xuống. Giữ vị trí bằng cách đo chiều cao trước và sau khi chèn rồi bù `scrollTop`, hoặc dùng thư viện virtualization có hỗ trợ danh sách đảo chiều. 💭
- *Hỏi dồn:* "Tin mới đến khi người dùng đang đọc tin cũ?" → Không tự cuộn xuống; hiện nút "Có tin mới". Chỉ tự cuộn khi người dùng đang ở đáy. 💭

### Bẫy và đánh đổi

- Sắp xếp theo `Date.now()` của client: giờ máy lệch, tin trả lời có thể hiện trước tin được trả lời. 💭
- Reconnect ngay lập tức không backoff: khi server vừa khởi động lại, mọi client cùng đổ vào ([AWS](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter)).
- API `WebSocket` không có backpressure: tin đến nhanh hơn xử lý thì hoặc đầy bộ nhớ, hoặc treo CPU; MDN gợi ý `WebSocketStream` nếu cần backpressure tự động ([MDN WebSocket](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket)).
- `role="log"` mức `polite` với nhóm sôi động có thể đọc liên tục: cho người dùng tắt thông báo, hoặc chỉ thông báo tin của cuộc trò chuyện đang mở. 💭

### Đọc sâu

- [WHATWG: WebSockets Standard](https://websockets.spec.whatwg.org/)
- [MDN: WebSocket](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket)
- [MDN: ARIA log role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/log_role)

---

## 5. Bài mẫu: trình soạn thảo cộng tác, OT và CRDT

### Cốt lõi

**Yêu cầu mẫu.** Nhiều người sửa cùng một tài liệu, thấy con trỏ của nhau, sửa được khi mất mạng và gộp lại khi có mạng, undo chỉ hoàn tác thao tác của mình. Phi chức năng: độ trễ thấp khi gõ (gõ phải áp ngay ở máy mình), mọi người cuối cùng thấy cùng một nội dung.

**Vấn đề gốc.** Hai người cùng sửa một bản sao. Nếu mỗi bên gửi thao tác theo vị trí ("chèn ở vị trí 0", "xóa ở vị trí 2") thì khi áp thao tác của bên kia, vị trí đã lệch. Ví dụ Wikipedia: tài liệu "abc", một người chèn "x" ở vị trí 0, người kia xóa "c" ở vị trí 2. Áp nguyên văn thao tác xóa sau thao tác chèn thì xóa nhầm "b" ([Wikipedia OT](https://en.wikipedia.org/wiki/Operational_transformation)).

**Hai họ giải pháp, ở mức khái niệm:**
- **OT (Operational Transformation, biến đổi thao tác).** Điều chỉnh tham số của thao tác dựa trên các thao tác đồng thời đã áp, để thao tác vẫn đúng ý người viết. Trong ví dụ trên, xóa ở vị trí 2 được biến thành xóa ở vị trí 3, kết quả "xab". OT do Ellis và Gibbs khởi xướng năm 1989; năm 2009 được dùng làm kỹ thuật lõi cho cộng tác trong Google Wave và Google Docs. Các thiết kế như Jupiter và Google Wave dùng một **server trung tâm** để biến đổi và sắp thứ tự ([Wikipedia OT](https://en.wikipedia.org/wiki/Operational_transformation)).
- **CRDT (Conflict-free Replicated Data Type, kiểu dữ liệu nhân bản không xung đột).** Cấu trúc dữ liệu được thiết kế để các bản sao sửa độc lập, kể cả khi offline, rồi luôn gộp được về cùng một trạng thái mà không cần code giải quyết xung đột riêng; không giả định có một server duy nhất, chạy được cả kiểu peer-to-peer ([crdt.tech](https://crdt.tech/)). Thư viện tiêu biểu là Yjs, tự mô tả là "a high-performance CRDT", có provider cho WebSocket, WebRTC và lưu vào IndexedDB, hỗ trợ sửa offline ([Yjs](https://github.com/yjs/yjs)).

**Đánh đổi để nói trong phỏng vấn** 💭:
- OT: dữ liệu gọn, nhưng cần server trung tâm làm trọng tài và logic biến đổi khó viết đúng cho mọi cặp thao tác. Hợp khi luôn có server và đã có thư viện chín muồi.
- CRDT: offline và peer-to-peer tự nhiên, server có thể chỉ làm trạm chuyển tiếp; đổi lại mỗi phần tử mang metadata (định danh, thông tin nhân quả) nên tài liệu phình hơn và cần dọn dẹp. Hợp khi offline-first là yêu cầu chính.
- Ở vòng phỏng vấn frontend, nói rõ: "Tôi sẽ không tự viết thuật toán, tôi dùng thư viện (Yjs hoặc tương đương) và tập trung vào kiến trúc quanh nó."

**Kiến trúc client.** Editor (ProseMirror, CodeMirror…) gắn với mô hình tài liệu dùng chung qua *binding*. Một *provider* đồng bộ qua WebSocket. Một provider khác lưu vào IndexedDB để mở nhanh và sửa offline. Kênh *awareness* (trạng thái tạm như con trỏ, vùng chọn, ai đang online) tách khỏi nội dung, không lưu vĩnh viễn. 💭 Phân quyền vẫn phải kiểm ở server: người chỉ có quyền xem không được để server nhận thao tác của họ. 💭

### Sơ đồ

```mermaid
flowchart LR
  subgraph A["Máy người A"]
    EA["Editor"] --> DA["Tài liệu CRDT"]
    DA --> IA["IndexedDB: sửa offline"]
    AWA["Awareness: con trỏ, vùng chọn"]
  end
  subgraph B["Máy người B"]
    EB["Editor"] --> DB["Tài liệu CRDT"]
  end
  R["Server đồng bộ: chuyển tiếp, lưu snapshot, kiểm quyền"]
  DA <-->|"cập nhật nhỏ"| R
  DB <-->|"cập nhật nhỏ"| R
  AWA <-->|"tạm thời, không lưu"| R
```

```mermaid
sequenceDiagram
  participant A as Người A
  participant S as Server OT
  participant B as Người B
  Note over A,B: Cả hai có abc, phiên bản 1
  A->>S: chèn x tại 0, dựa trên phiên bản 1
  B->>S: xóa tại 2, dựa trên phiên bản 1
  S->>S: áp chèn của A, thành phiên bản 2
  S->>S: biến đổi xóa của B thành xóa tại 3
  S-->>A: xóa tại 3
  S-->>B: chèn x tại 0
  Note over A,B: Cả hai có xab
```

### Tình huống thực chiến

**Tài liệu lớn mở chậm dần theo thời gian, và sau khi một người sửa offline cả buổi rồi kết nối lại thì cả phòng giật.**

- **Đo.** Đo thời gian từ lúc mở tới lúc editor sửa được, kích thước dữ liệu tải về, kích thước bản cập nhật khi nối lại. Performance panel cho thấy long task lúc áp cập nhật ([hieu-nang, mục 3](hieu-nang.md#3-inp-ba-pha-long-task-và-nhường-luồng)).
- **Khoanh vùng.** Client tải toàn bộ lịch sử thao tác thay vì snapshot. Bản cập nhật offline lớn được áp một lần trên main thread.
- **Sửa.** Server định kỳ lưu snapshot đã nén; client tải snapshot cộng phần cập nhật sau đó. Mở từ IndexedDB trước, đồng bộ phần chênh sau. Bản cập nhật lớn có thể áp trong Web Worker rồi chuyển kết quả, nếu thư viện cho phép ([trinh-duyet, mục 7](trinh-duyet.md#7-web-workers-sharedarraybuffer-và-cross-origin-isolation)). 💭
- **Kiểm lại.** Thời gian mở và long task khi nối lại giảm; tất cả bản sao có cùng nội dung sau khi đồng bộ (so hash nội dung ở client trong môi trường test). 💭

### Câu hỏi hay gặp

**H1. Có thể dùng "last write wins" (bản ghi sau thắng) cho cả tài liệu không?**
Được cho trường đơn giản như tiêu đề, không được cho nội dung văn bản: hai người gõ hai đoạn khác nhau thì một người mất hết. Cộng tác văn bản cần gộp ở mức ký tự, đó là lý do có OT và CRDT. 💭
- *Hỏi dồn:* "Form cấu hình nhiều trường?" → Gộp theo từng trường (mỗi trường last write wins) thường đủ, rẻ hơn nhiều so với CRDT. 💭

**H2. Undo trong tài liệu cộng tác?**
Undo phải chỉ hoàn tác thao tác của chính người dùng, không hoàn tác thứ người khác vừa gõ. Thư viện cộng tác thường có undo manager theo nguồn thao tác; đừng dùng undo mặc định của editor khi đã bật cộng tác. 💭
- *Hỏi dồn:* "Undo sau khi người khác đã sửa chỗ đó?" → Thao tác nghịch đảo phải được biến đổi hoặc gộp như mọi thao tác khác, nên kết quả có thể không trả về đúng chữ cũ. Nói rõ đây là đánh đổi chấp nhận được. 💭

**H3. Con trỏ của người khác gửi qua đâu?**
Qua kênh awareness riêng, tần suất cao nhưng không lưu. Throttle cập nhật con trỏ, và xóa trạng thái khi người dùng rời. Không trộn vào lịch sử tài liệu. 💭
- *Hỏi dồn:* "A11y cho con trỏ của người khác?" → Con trỏ là trang trí thị giác; cung cấp danh sách người đang sửa có tên truy cập, và không đọc mỗi lần con trỏ người khác di chuyển. 💭

### Bẫy và đánh đổi

- Tự viết OT hoặc CRDT trong phỏng vấn: dễ sa vào chi tiết thuật toán, mất thời gian cho kiến trúc. 💭
- Coi CRDT là "không cần server": vẫn cần server để lưu bền, kiểm quyền, phân phối khi các máy không online cùng lúc. 💭
- Lưu awareness vào tài liệu: con trỏ cũ của người đã rời ở lại mãi. 💭
- Sửa offline lâu rồi gộp: kết quả hội tụ về mặt dữ liệu nhưng có thể vô nghĩa về mặt nội dung (hai người cùng viết lại một đoạn). Cần UI cho thấy ai đã sửa gì. 💭

### Đọc sâu

- [crdt.tech: About CRDTs](https://crdt.tech/)
- [Yjs](https://github.com/yjs/yjs)
- [Wikipedia: Operational transformation](https://en.wikipedia.org/wiki/Operational_transformation)

---

## 6. Bài mẫu: dashboard dữ liệu lớn và bảng virtualized

### Cốt lõi

**Yêu cầu mẫu.** Bảng 100.000 dòng, sắp xếp, lọc, cột cố định, cập nhật giá theo thời gian thực, vài biểu đồ tổng hợp. Phi chức năng: cuộn mượt, gõ bộ lọc không giật, chia sẻ link giữ nguyên bộ lọc, dùng được bằng bàn phím và trình đọc màn hình.

**Quyết định đầu tiên: tính ở đâu.** Đây là câu hỏi người phỏng vấn chờ nghe. 💭
- **Server**: phân trang, sắp xếp, lọc, tổng hợp đều ở server; client chỉ giữ trang đang xem. Hợp khi dữ liệu rất lớn, cần quyền truy cập theo dòng, hoặc dữ liệu đổi liên tục.
- **Client**: tải hết một lần rồi thao tác cục bộ, phản hồi tức thì, làm được offline. Hợp khi dữ liệu vừa bộ nhớ thiết bị yếu nhất mà bạn hỗ trợ.
- **Lai**: server lọc thô và tổng hợp, client sắp xếp, lọc tinh trong tập đã tải.

**Render.** Virtualization: chỉ render dòng (và khi cần, cột) trong khung nhìn cộng một ít dư ra hai đầu. Số node DOM gần như không đổi theo số dòng. 💭 Việc nặng không cần DOM (sắp xếp, lọc, tổng hợp 100.000 dòng) đưa vào Web Worker để không chặn main thread; đổi lại phải trả chi phí chuyển dữ liệu qua lại ([trinh-duyet, mục 7](trinh-duyet.md#7-web-workers-sharedarraybuffer-và-cross-origin-isolation)). Biểu đồ rất nhiều điểm thì vẽ bằng canvas thay vì một node SVG cho mỗi điểm. 💭

**Cập nhật realtime.** Nhận cập nhật giá qua WebSocket hoặc SSE (mục 10), gộp các cập nhật đến trong cùng một khung hình rồi áp một lần, và bỏ qua render cho dòng ngoài khung nhìn (chỉ cập nhật dữ liệu). 💭

**State trên URL.** Bộ lọc, cột sắp xếp, trang đặt trên query string để chia sẻ link và để nút Back hoạt động. Lựa chọn dòng, độ rộng cột tạm thì để state cục bộ. 💭

**A11y.** Bảng tương tác dùng `role="grid"`. Khi không phải mọi dòng có trong DOM, `aria-rowcount` khai tổng số dòng (hoặc `-1` nếu chưa biết tổng) và mỗi dòng có `aria-rowindex` theo vị trí trong toàn bảng, để trình đọc màn hình đọc đúng "dòng 7 trên 24" dù chỉ vài dòng được render ([MDN aria-rowcount](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-rowcount)).

### Sơ đồ

```mermaid
flowchart TD
  Q{"Dữ liệu có vừa bộ nhớ thiết bị yếu nhất không?"} -->|"Không"| SV["Server: phân trang, sắp xếp, lọc, tổng hợp"]
  Q -->|"Có"| Q2{"Có phân quyền theo dòng hoặc đổi liên tục?"}
  Q2 -->|"Có"| SV
  Q2 -->|"Không"| CL["Client: tải một lần"]
  CL --> WK["Web Worker: sắp xếp, lọc, tổng hợp"]
  SV --> VT["Bảng virtualized: chỉ render dòng trong khung nhìn"]
  WK --> VT
  RT["Cập nhật realtime"] --> BT["Gộp theo khung hình, áp một lần"]
  BT --> VT
  VT --> A11Y["role grid, aria-rowcount, aria-rowindex"]
```

### Tình huống thực chiến

**Gõ vào ô lọc bị khựng, INP ở trang dashboard trên RUM vượt ngưỡng.**

- **Đo.** RUM cho thấy INP p75 cao ở tương tác `keydown` của ô lọc. Tái hiện bằng Performance panel với CPU throttling: mỗi phím là một long task gồm lọc 100.000 dòng và render lại ([hieu-nang, mục 3](hieu-nang.md#3-inp-ba-pha-long-task-và-nhường-luồng)).
- **Khoanh vùng.** Hai phần: tính toán (lọc, sắp xếp) và render (bảng không virtualized, hoặc virtualized nhưng mọi dòng đều render lại vì prop đổi tham chiếu, xem [react, mục 2](react.md#2-render-memo-và-react-compiler)).
- **Sửa.** Ô nhập giữ state khẩn, kết quả lọc là giá trị trì hoãn (`useDeferredValue`) hoặc debounce. Lọc chuyển sang Web Worker. Dòng bọc `memo`, nhận dữ liệu ổn định theo id.
- **Kiểm lại.** INP p75 của tương tác đó về dưới 200 ms (ngưỡng "tốt", [hieu-nang, mục 1](hieu-nang.md#1-core-web-vitals-ngưỡng-field-và-lab)). Không còn long task gắn với phím bấm.

### Câu hỏi hay gặp

**H1. Virtualization có nhược điểm gì?**
Tìm bằng `Ctrl+F` không thấy dòng ngoài khung nhìn, in ấn chỉ có phần đã render, chiều cao dòng động phải đo nên có thể nhảy khi cuộn, và a11y cần `aria-rowcount`, `aria-rowindex` khai bù ([MDN](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-rowcount)). 💭
- *Hỏi dồn:* "Người dùng cần tìm trong bảng?" → Cung cấp ô tìm riêng chạy trên dữ liệu, cuộn tới kết quả. 💭

**H2. Giá cập nhật 50 lần mỗi giây, làm sao không giật?**
Gộp cập nhật vào một buffer, áp mỗi khung hình hoặc mỗi vài trăm mili giây; chỉ render dòng đang thấy; không animation cho mỗi lần đổi giá. Nếu server gửi nhanh hơn client xử lý thì cần server gộp hoặc giảm tần suất theo client. 💭
- *Hỏi dồn:* "Tab ẩn thì sao?" → Tạm ngừng render khi tab ẩn, khi hiện lại thì lấy snapshot mới thay vì phát lại hàng nghìn cập nhật cũ ([trinh-duyet, mục 11](trinh-duyet.md#11-page-lifecycle-và-visibility)). 💭

**H3. Xuất CSV 100.000 dòng?**
Nếu dữ liệu ở server thì để server sinh file và client tải xuống; nếu ở client thì sinh trong Web Worker và tải bằng Blob. Không sinh trên main thread. 💭
- *Hỏi dồn:* "File quá lớn cho bộ nhớ?" → Để server stream file, client chỉ là một link tải. 💭

### Bẫy và đánh đổi

- Virtualize khi chỉ có 200 dòng: thêm độ phức tạp mà không đo thấy lợi. 💭
- Đặt toàn bộ dữ liệu bảng vào một store toàn cục rồi mọi dòng subscribe cả store: mỗi cập nhật giá render lại cả bảng. Subscribe theo id dòng. 💭
- Lọc ở client trên dữ liệu đã phân quyền ở server thì an toàn; tải hết rồi "ẩn" dòng không có quyền ở client thì không an toàn. 💭
- Worker không giúp được nếu phần chậm là render DOM.

### Đọc sâu

- [MDN: aria-rowcount](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-rowcount)
- [APG: Grid Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/)
- [web.dev: Interaction to Next Paint](https://web.dev/articles/inp)

---

## 7. Bài mẫu: checkout và form nhiều bước

### Cốt lõi

**Yêu cầu mẫu.** Checkout gồm địa chỉ giao hàng, phương thức giao, thanh toán, xác nhận. Phi chức năng: không trừ tiền hai lần, không mất dữ liệu khi tải lại trang, Back của trình duyệt hoạt động, a11y cho lỗi form, chuyển đổi cao trên mobile.

**Mô hình: máy trạng thái.** Các bước và điều kiện chuyển bước được mô tả rõ ràng (state machine) thay vì một loạt cờ boolean. Mỗi bước có URL riêng (`/checkout/shipping`) để Back và tải lại chạy đúng; vào thẳng bước 3 khi chưa xong bước 1 thì điều hướng về bước còn thiếu. 💭

**Dữ liệu giữa các bước.** Lưu nháp ở server (giỏ hàng, phiên checkout) là nguồn sự thật, client chỉ giữ state của bước đang mở. Lưu nháp ở client (`sessionStorage`) đơn giản hơn nhưng đừng lưu dữ liệu nhạy cảm như số thẻ. 💭 WCAG 2.2 có tiêu chí 3.3.7 Redundant Entry (mức A): thông tin người dùng đã nhập trong cùng quy trình mà phải nhập lại thì phải được điền sẵn hoặc cho chọn lại, ví dụ "địa chỉ thanh toán giống địa chỉ giao hàng" ([WCAG 3.3.7](https://www.w3.org/WAI/WCAG22/Understanding/redundant-entry.html)).

**Thanh toán.** Không để số thẻ đi qua code của mình nếu tránh được: dùng trường nhập do nhà cung cấp thanh toán nhúng (iframe) để giảm phạm vi tuân thủ và rủi ro. 💭 Chống trừ tiền hai lần bằng **idempotency key**: client sinh một khóa cho mỗi lần đặt hàng và gửi kèm, server nhận ra lần gửi lại. Stripe gợi ý dùng UUID v4, và ở API v1 thì so tham số của request gửi lại với request gốc, báo lỗi nếu khác ([Stripe docs](https://docs.stripe.com/api/idempotent_requests)). Nút đặt hàng khóa lại trong lúc gửi, nhưng khóa nút chỉ là lớp ngoài; lớp thật là idempotency ở server. Cơ chế React cho form và chống submit hai lần xem [react, mục 9](react.md#9-form-actions-và-optimistic-update).

**Validation và a11y.** Kiểm ở client để phản hồi nhanh, kiểm lại ở server vì client không đáng tin. Dùng `autocomplete` đúng giá trị để trình duyệt điền sẵn, ví dụ `cc-number`, `cc-name`, `cc-exp`, `cc-csc` cho trường thẻ ([web.dev](https://web.dev/articles/payment-and-address-form-best-practices)). Khi chuyển bước, đưa focus về tiêu đề bước mới; khi submit lỗi, hiện bảng tóm tắt lỗi có link tới từng ô. Chi tiết form xem [html-css-a11y, mục 2](html-css-a11y.md#2-form-và-validation). 💭

### Sơ đồ

```mermaid
stateDiagram-v2
  [*] --> Shipping
  Shipping --> Delivery: địa chỉ hợp lệ
  Delivery --> Payment: đã chọn phương thức
  Payment --> Review: thông tin thanh toán hợp lệ
  Review --> Submitting: bấm đặt hàng, sinh idempotency key
  Submitting --> Confirmed: server xác nhận
  Submitting --> PaymentFailed: thẻ bị từ chối
  Submitting --> Unknown: mất mạng, chưa rõ kết quả
  Unknown --> Submitting: gửi lại cùng key
  PaymentFailed --> Payment: sửa thanh toán
  Delivery --> Shipping: quay lại
  Payment --> Delivery: quay lại
  Confirmed --> [*]
```

### Tình huống thực chiến

**Bộ phận hỗ trợ báo vài đơn bị trừ tiền hai lần, đều từ mạng di động yếu.**

- **Đo.** Ghép log: hai đơn cùng giỏ hàng, cách nhau vài giây, request thứ hai đến sau khi request đầu timeout ở client. Ghi ở client thời điểm bấm, thời điểm timeout, có tự retry không.
- **Khoanh vùng.** Client tự retry khi timeout (hoặc người dùng tải lại và bấm lần nữa) với một request mới hoàn toàn; server không có cách biết hai request là một thao tác.
- **Sửa.** Sinh idempotency key khi vào bước Review, lưu cùng phiên checkout để tải lại trang vẫn dùng khóa cũ, gửi kèm mọi lần thử. Thêm trạng thái "chưa rõ kết quả": khi timeout thì hỏi server trạng thái đơn theo khóa trước khi cho bấm lại. 💭
- **Kiểm lại.** Test e2e với mạng giả lập chậm và ngắt giữa chừng: bấm, ngắt mạng, bật lại, gửi lại, chỉ có một đơn. Theo dõi số đơn trùng trên hệ thống về 0.

### Câu hỏi hay gặp

**H1. Có nên làm optimistic cho bước đặt hàng?**
Không. Thanh toán không hoàn tác được phía người dùng, và hiện "Đặt hàng thành công" rồi rút lại là trải nghiệm tệ. Hiện trạng thái đang xử lý rõ ràng. Optimistic chỉ cho thao tác rẻ, hoàn tác được. 💭
- *Hỏi dồn:* "Thêm vào giỏ hàng thì sao?" → Có thể lạc quan: rẻ, hoàn tác được, lỗi thì báo và gỡ. 💭

**H2. Một trang dài hay nhiều bước?**
Nhiều bước giảm tải nhận thức và cho phép lưu theo bước; một trang dài cho người dùng thấy toàn bộ và sửa nhanh. Quyết định bằng thử nghiệm A/B trên chuyển đổi, không bằng ý kiến. 💭
- *Hỏi dồn:* "Đo chuyển đổi theo bước?" → Ghi sự kiện vào và rời mỗi bước, lỗi validation theo trường; phễu cho biết bước nào rơi nhiều. 💭

**H3. Người dùng mở checkout ở hai tab?**
Phiên checkout ở server là nguồn sự thật: tab nào submit trước thắng, tab kia khi submit nhận lỗi "giỏ hàng đã thay đổi" và tải lại. Có thể báo giữa các tab qua `BroadcastChannel` ([trinh-duyet, mục 8](trinh-duyet.md#8-giao-tiếp-giữa-các-tab-broadcastchannel-storage-event-web-locks)). 💭
- *Hỏi dồn:* "Giá đổi giữa lúc xem và lúc đặt?" → Server gửi giá cuối ở bước Review và kiểm lại khi đặt; lệch thì yêu cầu xác nhận lại. 💭

### Bẫy và đánh đổi

- Chỉ khóa nút để chống submit hai lần: không chặn được retry tự động hay tải lại trang. 💭
- Sinh idempotency key mới mỗi lần thử: mất ý nghĩa. Một thao tác, một khóa.
- Không dùng email hay thông tin cá nhân làm idempotency key ([Stripe docs](https://docs.stripe.com/api/idempotent_requests)).
- Lưu nháp có dữ liệu thẻ vào `localStorage`: mọi script trên trang đọc được, một lỗi XSS là lộ hết ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)).
- Script bên thứ ba (analytics, chat) trên trang thanh toán làm tăng bề mặt tấn công; giới hạn bằng CSP ([MDN CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy)). 💭

### Đọc sâu

- [Stripe: Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [WCAG 2.2: Understanding Redundant Entry](https://www.w3.org/WAI/WCAG22/Understanding/redundant-entry.html)
- [web.dev: Payment and address form best practices](https://web.dev/articles/payment-and-address-form-best-practices)

---

## 8. Bài mẫu: image carousel và media gallery

### Cốt lõi

**Yêu cầu mẫu.** Carousel ảnh ở trang chủ (có thể tự chạy), gallery hàng nghìn ảnh dạng lưới, bấm ảnh mở lightbox phóng to, vuốt trên mobile. Phi chức năng: LCP tốt khi carousel ở đầu trang, không layout shift, tiết kiệm băng thông trên mobile, a11y.

**Ảnh.** Đây là phần quyết định hiệu năng. 💭
- Ảnh đầu tiên của carousel thường là phần tử LCP: có sẵn trong HTML, không lazy-load, `fetchpriority="high"`; các slide sau thì lazy. Chi tiết và lý do xem [hieu-nang, mục 2](hieu-nang.md#2-lcp-bốn-phần-và-ưu-tiên-tải-ảnh).
- `srcset` và `sizes` để trình duyệt chọn kích thước hợp màn hình; định dạng AVIF hoặc WebP qua CDN ảnh ([hieu-nang, mục 7](hieu-nang.md#7-ảnh-và-font)).
- Mọi ảnh có `width`/`height` hoặc `aspect-ratio` để giữ chỗ, tránh CLS ([hieu-nang, mục 4](hieu-nang.md#4-cls-session-window-và-giữ-chỗ)).
- Tải trước slide kế tiếp khi người dùng đang ở slide hiện tại, không tải trước tất cả. 💭

**Cơ chế cuộn.** CSS scroll snap (`scroll-snap-type`, Baseline "Widely available" từ tháng 4/2022 theo [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/scroll-snap-type)) cho vuốt tự nhiên, quán tính của hệ điều hành, ít JavaScript. Tự viết bằng `transform` và pointer event cho toàn quyền kiểm soát hiệu ứng nhưng phải tự làm quán tính, vuốt dọc lẫn ngang, và dễ giật. 💭

**A11y và tự chạy.** Theo pattern carousel của APG: container có `aria-roledescription="carousel"` (nên nhãn không lặp chữ "carousel"), mỗi slide là `role="group"` với `aria-roledescription="slide"`; tự chạy thì **dừng khi focus bàn phím vào carousel và khi rê chuột lên**, và phải có nút dừng/chạy lại; live region của khung slide là `off` khi đang tự chạy và `polite` khi không ([APG Carousel](https://www.w3.org/WAI/ARIA/apg/patterns/carousel/)). WCAG 2.2.2 Pause, Stop, Hide (mức A): nội dung chuyển động tự bắt đầu, kéo dài quá 5 giây và hiện song song với nội dung khác thì phải có cách tạm dừng, dừng hoặc ẩn ([WCAG 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)).

**Gallery lớn.** Lưới hàng nghìn ảnh: virtualize theo hàng, lazy-load ảnh, thumbnail nhỏ riêng chứ không thu nhỏ ảnh gốc bằng CSS. Lightbox là một dialog modal: focus vào trong, Esc để đóng, đóng thì trả focus về ảnh đã bấm ([html-css-a11y, mục 10](html-css-a11y.md#10-bàn-phím-focus-dialog-và-contrast)). Mở lightbox nên đổi URL (`?photo=123`) để chia sẻ và để Back đóng lightbox. 💭

### Sơ đồ

```mermaid
flowchart TD
  P["Trang có carousel ở đầu"] --> S1["Slide 1: img trong HTML, srcset, fetchpriority high, không lazy"]
  P --> SN["Slide 2 trở đi: loading lazy"]
  S1 --> LCP["LCP tốt"]
  SN --> PF["Đang ở slide k thì tải trước slide k cộng 1"]
  P --> AR["width, height hoặc aspect-ratio: không CLS"]
  P --> AUTO{"Có tự chạy?"}
  AUTO -->|"Có"| CTRL["Nút dừng, dừng khi hover hoặc focus, aria-live off"]
  AUTO -->|"Không"| LIVE["aria-live polite trên khung slide"]
  G["Gallery nghìn ảnh"] --> VG["Virtualize theo hàng, thumbnail riêng"]
  G --> LB["Lightbox: dialog modal, đổi URL, trả focus khi đóng"]
```

### Tình huống thực chiến

**Trang chủ có carousel lớn, LCP p75 trên mobile kém, và một số người dùng bàn phím phàn nàn slide tự đổi khi đang đọc.**

- **Đo.** CrUX hoặc RUM cho LCP p75; thư viện `web-vitals` bản attribution chỉ ra phần tử LCP và phần thời gian nào lớn (mục 16). Kiểm bằng bàn phím: Tab vào carousel, xem slide có tiếp tục đổi không.
- **Khoanh vùng.** Slide đầu được JavaScript chèn sau khi tải thư viện carousel, và có `loading="lazy"`. Tự chạy không dừng khi focus.
- **Sửa.** Slide đầu render trong HTML, bỏ lazy, thêm `fetchpriority="high"`; thư viện carousel tải sau. Dừng tự chạy khi focus vào hoặc hover, thêm nút dừng, live region `off` khi chạy ([APG Carousel](https://www.w3.org/WAI/ARIA/apg/patterns/carousel/)).
- **Kiểm lại.** LCP p75 cải thiện trên RUM sau khi đủ dữ liệu. Kiểm lại bằng bàn phím và trình đọc màn hình.

### Câu hỏi hay gặp

**H1. Có nên dùng carousel tự chạy không?**
Nếu yêu cầu sản phẩm bắt buộc thì làm đúng APG và WCAG 2.2.2 như trên. Còn có quyền đề xuất thì nói rằng tự chạy thêm gánh nặng a11y và người dùng hiếm khi thấy slide sau, một lưới nội dung tĩnh thường đơn giản hơn. 💭
- *Hỏi dồn:* "Người dùng bật `prefers-reduced-motion`?" → Tắt hiệu ứng trượt, chuyển slide tức thì, và không tự chạy. 💭

**H2. Lightbox xem ảnh 50 MP?**
Không tải ảnh gốc ngay: hiện bản vừa màn hình, khi phóng to mới tải bản lớn hơn hoặc dùng ảnh chia ô (tile) theo vùng đang xem. Gỡ ảnh lớn khỏi DOM khi đóng để trả bộ nhớ. 💭
- *Hỏi dồn:* "Ảnh tạo từ file người dùng chọn (`URL.createObjectURL`)?" → Gọi `URL.revokeObjectURL` khi dùng xong, để trình duyệt thôi giữ tham chiếu tới file ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static)). Rò rỉ bộ nhớ SPA xem [hieu-nang, mục 11](hieu-nang.md#11-memory-leak-ở-spa).

**H3. Video trong gallery?**
Không tự tải video: dùng ảnh poster và chỉ tải khi bấm phát. Phát tự động (nếu có) phải tắt tiếng và có nút dừng. 💭
- *Hỏi dồn:* "Video cuộn ra khỏi khung nhìn?" → Dừng bằng `IntersectionObserver` để tiết kiệm CPU và pin. 💭

### Bẫy và đánh đổi

- Lazy-load cả slide đầu: LCP xấu đi ([web.dev](https://web.dev/articles/lcp-lazy-loading)).
- `fetchpriority="high"` cho mọi slide: hết tác dụng và lấy băng thông của tài nguyên khác ([hieu-nang, mục 2](hieu-nang.md#2-lcp-bốn-phần-và-ưu-tiên-tải-ảnh)).
- Thư viện carousel nặng cho một chức năng CSS scroll snap làm được phần lớn: đo bundle trước khi chọn ([hieu-nang, mục 6](hieu-nang.md#6-bundle-javascript-code-splitting-tree-shaking-analyzer)). 💭
- Ẩn slide không hiện bằng `opacity: 0` mà không `inert` hoặc `aria-hidden`: người dùng bàn phím Tab vào link trong slide vô hình. 💭

### Đọc sâu

- [APG: Carousel Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/carousel/)
- [WCAG 2.2: Understanding Pause, Stop, Hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)
- [web.dev: Optimize LCP](https://web.dev/articles/optimize-lcp)

---

## 9. API layer và caching: REST, GraphQL, BFF

### Cốt lõi

Câu hỏi thật không phải "REST hay GraphQL" mà là: **ai quyết định hình dạng dữ liệu màn hình cần**, và **cache nằm ở tầng nào**. 💭

**Ba kiểu hợp đồng API:**
- **REST**: mỗi tài nguyên một URL, tận dụng ngữ nghĩa HTTP và cache HTTP/CDN tự nhiên với `GET`. Màn hình phức tạp dễ phải gọi nhiều endpoint (nhiều vòng mạng) hoặc nhận thừa trường. 💭
- **GraphQL**: client mô tả đúng trường cần trong một request. Server **phải** nhận `POST` cho query và mutation, **có thể** nhận `GET` cho query; mutation không được đi bằng `GET`. `GET` giúp cache HTTP hoặc CDN, nhưng document dài có thể vượt giới hạn độ dài URL của trình duyệt và CDN, nên có cách lưu document ở server và client chỉ gửi mã định danh: persisted documents, automatic persisted queries, trusted documents ([graphql.org](https://graphql.org/learn/serving-over-http/)). Spec GraphQL over HTTP vẫn đang là bản nháp.
- **BFF (Backend For Frontend)**: một tầng server gắn chặt với một trải nghiệm người dùng, thường do chính team làm UI giữ, để API tiến hóa cùng UI. Hướng dẫn hay được trích là "một trải nghiệm, một BFF"; nhiều BFF có thể lặp logic gộp dữ liệu, còn dùng chung một BFF cho nhiều client thì dễ phình ([Sam Newman](https://samnewman.io/patterns/architectural/bff/)). BFF cũng là chỗ tự nhiên để giữ token ở server và chỉ đưa cookie `HttpOnly` cho trình duyệt. 💭

**Các tầng cache, từ xa tới gần:**
1. **CDN và cache HTTP**: `Cache-Control`, `ETag`, `stale-while-revalidate`, xem [hieu-nang, mục 8](hieu-nang.md#8-http-caching-cdn-và-bfcache).
2. **Service Worker** (Cache API): cho offline và tải nhanh lần sau, xem [trinh-duyet, mục 6](trinh-duyet.md#6-service-worker-vòng-đời-chiến-lược-cache-cập-nhật).
3. **Cache dữ liệu ở client** theo key: khử trùng request cùng key, làm mới nền, invalidate sau mutation. Ví dụ mặc định của TanStack Query: dữ liệu cache coi là cũ ngay, tự làm mới khi có instance mới mount, khi cửa sổ được focus lại, khi mạng nối lại; query không còn dùng bị dọn sau 5 phút; lỗi thử lại 3 lần với backoff lũy thừa ([TanStack Query](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults)).
4. **Cache chuẩn hóa** (normalized): mỗi entity lưu một lần theo id, nhiều query cùng trỏ tới. Hay gặp ở client GraphQL.

### Sơ đồ

```mermaid
flowchart LR
  UI["Component"] --> QC["Cache client theo key: dedupe, stale, invalidate"]
  QC -->|"miss hoặc stale"| SWC["Service Worker: Cache API"]
  SWC -->|"miss"| CDN["CDN: cache HTTP chung"]
  CDN -->|"miss hoặc private"| BFF["BFF: gộp, đổi hình dữ liệu, giữ token"]
  BFF --> S1["Service A"]
  BFF --> S2["Service B"]
  BFF --> S3["Service C"]
```

### Tình huống thực chiến

**Trang tổng quan trên mobile mất vài giây mới hiện đủ: 12 request, nhiều request chờ nhau.**

- **Đo.** DevTools Network, throttling mobile: thấy waterfall (request B chỉ bắt đầu sau khi A về vì cần id từ A). RUM cho LCP p75 của route đó.
- **Khoanh vùng.** Mỗi widget tự gọi service của mình; vài widget phụ thuộc dữ liệu của widget khác. Trên mạng di động, mỗi vòng mạng tốn đáng kể.
- **Sửa.** Hai hướng, chọn theo bối cảnh: thêm endpoint ở BFF trả đúng dữ liệu màn hình cần trong một request (gộp ở server, gần các service); hoặc dùng GraphQL nếu tổ chức đã có. Ở client, đưa việc tải dữ liệu lên mức route để các request chạy song song thay vì nối đuôi ([react, mục 6](react.md#6-suspense-và-chỗ-tạo-promise)). 💭
- **Kiểm lại.** Số request và độ sâu waterfall giảm; LCP p75 route đó cải thiện trên RUM.

### Câu hỏi hay gặp

**H1. GraphQL có làm mất cache HTTP không?**
Không bắt buộc mất: query có thể đi bằng `GET` để CDN cache, và persisted documents giữ URL ngắn ([graphql.org](https://graphql.org/learn/serving-over-http/)). Nhưng mặc định nhiều client gửi `POST` cho mọi thứ, nên cache thường dời về client (cache chuẩn hóa).
- *Hỏi dồn:* "Persisted documents còn lợi gì?" → Server chỉ chạy các document đã đăng ký trước, nên chặn được query tùy ý từ bên ngoài. Đây là lý do có tên "trusted documents". 💭

**H2. Khi nào không cần BFF?**
Khi chỉ có một client và API sẵn có đã khớp màn hình, hoặc team frontend không có năng lực vận hành một service. BFF là thêm một thứ phải deploy, giám sát, trực sự cố. 💭
- *Hỏi dồn:* "Server Components hay route handler của framework có phải là BFF?" → Về vai trò thì gần giống: code server do team frontend viết, gộp dữ liệu cho một UI. Khác ở chỗ nó gắn vào framework render. 💭

**H3. Invalidate cache sau mutation thế nào cho đúng?**
Theo key có cấu trúc (`["todos", {status}]`) để invalidate cả nhóm. Hoặc dùng response của mutation cập nhật thẳng cache để khỏi tải lại. Sai lầm hay gặp là chép dữ liệu server vào store toàn cục rồi quên đồng bộ ([react, mục 8](react.md#8-quản-lý-state-context-store-ngoài-server-state)). 💭
- *Hỏi dồn:* "Người khác sửa dữ liệu?" → Làm mới khi focus lại cửa sổ (TanStack Query làm mặc định), hoặc nhận sự kiện realtime để invalidate (mục 10).

### Bẫy và đánh đổi

- GraphQL không tự giải quyết N+1 ở server: một query lồng có thể sinh hàng trăm lời gọi xuống database nếu resolver không gộp. 💭
- Cache dữ liệu cá nhân ở CDN chung: lộ dữ liệu người này cho người khác. Dữ liệu cá nhân dùng `Cache-Control: private` hoặc không cache ở CDN ([hieu-nang, mục 8](hieu-nang.md#8-http-caching-cdn-và-bfcache)).
- BFF thành "monolith thứ hai" chứa logic nghiệp vụ: giữ nó mỏng, chỉ gộp và đổi hình dữ liệu. 💭
- Retry mọi lỗi: lỗi `4xx` do request sai thì thử lại vô ích; chỉ retry lỗi mạng, `5xx`, `429` có tôn trọng `Retry-After` ([MDN 429](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/429)). 💭

### Đọc sâu

- [graphql.org: Serving over HTTP](https://graphql.org/learn/serving-over-http/)
- [Sam Newman: Backends For Frontends](https://samnewman.io/patterns/architectural/bff/)
- [TanStack Query: Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults)

---

## 10. Realtime: polling, SSE, WebSocket

### Cốt lõi

**Bốn lựa chọn, từ đơn giản tới phức tạp:**
- **Short polling** (hỏi định kỳ): gọi `GET` mỗi N giây. Đơn giản nhất, chạy qua mọi hạ tầng HTTP, cache được; nhưng trễ tới N giây và tốn request khi không có gì mới. Hợp khi độ tươi vài chục giây là đủ. 💭
- **Long polling**: server giữ request tới khi có dữ liệu hoặc hết thời gian, client gọi lại ngay. Ít trễ hơn, nhưng mỗi lần nhận là một request mới. 💭
- **SSE (Server-Sent Events)**: một kết nối HTTP mà server đẩy sự kiện một chiều xuống, API `EventSource`.
- **WebSocket**: kênh hai chiều, full-duplex, qua một kết nối.

**Hành vi SSE cần biết (đã kiểm spec):**
- Client **tự kết nối lại** khi kết nối đóng. Server có thể đặt thời gian chờ kết nối lại bằng trường `retry`. Khi kết nối lại, trình duyệt gửi header `Last-Event-ID` với id sự kiện cuối, để server gửi tiếp từ đó ([WHATWG HTML, SSE](https://html.spec.whatwg.org/multipage/server-sent-events.html)).
- Server bảo client **ngừng** kết nối lại bằng `204 No Content`. Response có mã khác 200 hoặc sai `Content-Type` thì kết nối thất bại và không thử lại (cùng nguồn).
- Spec khuyên gửi một dòng comment (bắt đầu bằng `:`) khoảng 15 giây một lần vì một số proxy cũ cắt kết nối HTTP rảnh (cùng nguồn).
- Constructor `EventSource` chỉ nhận URL và tùy chọn `withCredentials`, nên không gắn header tùy ý như `Authorization`; xác thực thường dựa vào cookie ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/EventSource/EventSource)).
- **Giới hạn kết nối HTTP/1.1**: khi không chạy trên HTTP/2, số kết nối mở bị giới hạn ở 6 cho mỗi trình duyệt cộng tên miền, tính chung mọi tab; Chrome và Firefox đánh dấu "Won't fix". Trên HTTP/2, số stream đồng thời do hai bên thương lượng, mặc định 100 ([MDN EventSource](https://developer.mozilla.org/en-US/docs/Web/API/EventSource)). Mở 7 tab dùng SSE trên HTTP/1.1 là tab thứ 7 treo, kéo theo cả request khác tới cùng tên miền.

**Hành vi WebSocket cần biết:** API chỉ có `send()` và `close()`; không có reconnect tự động, không gửi được ping frame từ JavaScript ([WHATWG WebSockets](https://websockets.spec.whatwg.org/)); không có backpressure, MDN gợi ý `WebSocketStream` khi cần ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket)). Reconnect, heartbeat, resume theo `seq`, khử trùng đều là việc của ứng dụng (xem mục 4).

### Sơ đồ

```mermaid
flowchart TD
  Q1{"Độ tươi vài chục giây là đủ?"} -->|"Có"| P["Short polling, có thể kèm ETag"]
  Q1 -->|"Không"| Q2{"Client cần gửi nhiều và thường xuyên?"}
  Q2 -->|"Không, chủ yếu server đẩy xuống"| SSE["SSE: tự reconnect, Last-Event-ID, chạy trên HTTP"]
  Q2 -->|"Có: chat, game, cộng tác"| WS["WebSocket: tự viết reconnect, heartbeat, resume"]
  SSE --> H2{"Server có HTTP/2?"}
  H2 -->|"Không"| LIM["Coi chừng giới hạn 6 kết nối mỗi trình duyệt cộng tên miền"]
  H2 -->|"Có"| OK["Stream ghép trên một kết nối"]
```

```mermaid
sequenceDiagram
  participant B as EventSource
  participant S as Server
  B->>S: GET /events
  S-->>B: id 41, data giá mới
  S-->>B: comment giữ kết nối sau 15 giây
  S--xB: kết nối đứt
  B->>B: chờ theo retry
  B->>S: GET /events kèm Last-Event-ID 41
  S-->>B: id 42 và tiếp theo
  S-->>B: 204 No Content khi muốn client dừng hẳn
```

### Tình huống thực chiến

**Người dùng mở nhiều tab dashboard; từ tab thứ bảy trở đi trang treo, kể cả API thường cũng không về.**

- **Đo.** DevTools Network ở tab treo: request ở trạng thái chờ (stalled), cột Protocol là `http/1.1`.
- **Khoanh vùng.** Mỗi tab giữ một SSE; trên HTTP/1.1, 6 kết nối tới cùng tên miền đã bị SSE chiếm hết ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/EventSource)).
- **Sửa.** Bật HTTP/2 hoặc HTTP/3 cho endpoint. Nếu chưa được: một tab giữ SSE và phát lại cho tab khác qua `BroadcastChannel`, chọn tab bằng Web Locks ([trinh-duyet, mục 8](trinh-duyet.md#8-giao-tiếp-giữa-các-tab-broadcastchannel-storage-event-web-locks)); hoặc đặt SSE ở tên miền con riêng để không chiếm suất kết nối của API. Đóng SSE khi tab ẩn lâu cũng giảm tải. 💭
- **Kiểm lại.** Mở 10 tab, mọi tab nhận sự kiện và API thường vẫn về; cột Protocol là `h2` hoặc `h3`.

### Câu hỏi hay gặp

**H1. Thông báo kiểu "có 3 bình luận mới": SSE hay WebSocket?**
SSE: luồng một chiều, tự reconnect và resume bằng `Last-Event-ID` có sẵn, chạy trên HTTP nên đi qua proxy, xác thực bằng cookie như request thường. Thao tác gửi lên vẫn dùng `POST`. 💭
- *Hỏi dồn:* "Cần gửi token trong header?" → `EventSource` không cho đặt header ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/EventSource/EventSource)). Dùng cookie, hoặc tự đọc stream bằng `fetch()` và parse định dạng `text/event-stream`, đổi lại mất reconnect tự động.

**H2. WebSocket mất kết nối mà không có sự kiện `close` ngay?**
Kết nối có thể "chết im" (mạng di động đổi trạm, laptop ngủ). Vì JavaScript không gửi được ping frame, dùng heartbeat ở tầng ứng dụng: không nhận được gì trong một khoảng thì tự đóng và nối lại. Kiểm lại ngay khi tab hiện lại hoặc sự kiện `online`. 💭
- *Hỏi dồn:* "Nối lại thế nào cho khỏi dồn server?" → Backoff lũy thừa có jitter ([AWS](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter)), có trần, và reset khi nối thành công.

**H3. Polling có bao giờ là lựa chọn đúng?**
Có: khi độ tươi không gắt, hạ tầng không hỗ trợ kết nối dài, hoặc số người dùng ít. Polling kèm `ETag` để server trả `304` khi không đổi, và giãn chu kỳ khi tab ẩn. 💭
- *Hỏi dồn:* "Nhiều client poll cùng lúc làm server quá tải theo nhịp?" → Thêm jitter cho chu kỳ để các client không đồng bộ. 💭

### Bẫy và đánh đổi

- Chọn WebSocket theo phản xạ cho luồng một chiều: phải tự viết reconnect, resume, và kết nối dài qua load balancer cần cấu hình riêng. 💭
- Quên `id` cho mỗi sự kiện SSE: reconnect không resume được, mất sự kiện trong lúc đứt.
- Kết nối dài và bfcache: web.dev khuyên đóng ở `pagehide`/`freeze` và mở lại ở `pageshow`/`resume`, tránh mở trùng ([web.dev bfcache](https://web.dev/articles/bfcache)).
- Không giới hạn tần suất xử lý ở client: tin đến dồn dập làm main thread bận; gộp theo khung hình (mục 6). 💭

### Đọc sâu

- [WHATWG HTML: Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html)
- [MDN: EventSource](https://developer.mozilla.org/en-US/docs/Web/API/EventSource)
- [WHATWG: WebSockets Standard](https://websockets.spec.whatwg.org/)

---

## 11. Offline-first

### Cốt lõi

**Offline-first** nghĩa là UI đọc và ghi vào **dữ liệu cục bộ trước**, mạng chỉ là kênh đồng bộ nền. Khác với "có trang offline" (Service Worker trả một trang báo lỗi khi mất mạng). Chỉ chọn offline-first khi yêu cầu thật sự cần (nhân viên hiện trường, ứng dụng ghi chú, vùng mạng kém), vì chi phí lớn nhất nằm ở đồng bộ và xung đột. 💭

**Các khối:**
- **Vỏ ứng dụng** (app shell) và asset tĩnh do Service Worker cache, xem chiến lược ở [trinh-duyet, mục 6](trinh-duyet.md#6-service-worker-vòng-đời-chiến-lược-cache-cập-nhật).
- **Dữ liệu** trong IndexedDB, quota và cách bị dọn xem [trinh-duyet, mục 5](trinh-duyet.md#5-lưu-trữ-phía-client-cookie-web-storage-indexeddb-cache-api-quota). Mặc định storage ở chế độ best-effort, có thể bị trình duyệt xóa khi thiếu dung lượng. `navigator.storage.persist()` là một **yêu cầu** chuyển sang persistent, trình duyệt có thể không chấp nhận ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist)).
- **Outbox** (hàng đợi gửi đi): mỗi thao tác ghi thành một bản ghi có id, gửi lần lượt khi có mạng, xóa khi server xác nhận. Mỗi thao tác mang idempotency key để gửi lại an toàn. 💭
- **Đồng bộ nền**: Background Sync API cho Service Worker chạy tác vụ khi mạng ổn định, nhưng MDN đánh dấu **Limited availability**, không phải Baseline ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API)). Phải có đường dự phòng: đồng bộ khi mở app, khi sự kiện `online`, khi tab hiện lại.
- **Phát hiện mất mạng**: `navigator.onLine` "inherently unreliable"; MDN khuyên không tắt chức năng dựa trên nó mà chỉ dùng làm gợi ý ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/onLine)). Nguồn sự thật là request thật thành công hay thất bại.

**Xung đột.** Hai thiết bị sửa cùng bản ghi khi offline. Các mức, từ rẻ tới đắt: last write wins theo bản ghi, gộp theo từng trường, hỏi người dùng chọn, CRDT (mục 5). Chọn theo dữ liệu: ghi chú văn bản khác danh sách việc khác số dư tài khoản. 💭

### Sơ đồ

```mermaid
flowchart LR
  UI["UI"] -->|"đọc"| IDB["IndexedDB: dữ liệu cục bộ"]
  UI -->|"ghi"| TX["Giao dịch: cập nhật dữ liệu cục bộ và thêm vào outbox"]
  TX --> IDB
  TX --> OB["Outbox: thao tác chờ gửi, có idempotency key"]
  OB -->|"có mạng: khi mở app, online, tab hiện lại, Background Sync nếu có"| API["Server"]
  API -->|"ack: xóa khỏi outbox"| OB
  API -->|"thay đổi từ thiết bị khác"| MG["Gộp, giải xung đột"]
  MG --> IDB
```

### Tình huống thực chiến

**Ứng dụng kiểm kê cho nhân viên kho: sau một ngày offline, một số phiếu "biến mất", một số bị tạo hai lần.**

- **Đo.** Ghi log cục bộ (cũng vào IndexedDB) mỗi lần đồng bộ: số thao tác trong outbox, kết quả từng thao tác. Khi có mạng, gửi log này lên. 💭
- **Khoanh vùng.** Phiếu biến mất: trình duyệt dọn storage best-effort khi máy đầy, hoặc thao tác bị xóa khỏi outbox trước khi server xác nhận. Phiếu trùng: gửi lại sau timeout mà không có idempotency key.
- **Sửa.** Gọi `navigator.storage.persist()` và hiển thị cảnh báo nếu bị từ chối; chỉ xóa khỏi outbox khi có ack; mỗi thao tác có id sinh lúc tạo làm idempotency key; ghi dữ liệu và outbox trong cùng một transaction IndexedDB để không lệch nhau. 💭
- **Kiểm lại.** Test e2e: chuyển offline, tạo phiếu, tải lại trang, đóng mở trình duyệt, bật mạng, kiểm số phiếu ở server đúng bằng số đã tạo.

### Câu hỏi hay gặp

**H1. Offline-first khác PWA cache trang thế nào?**
PWA cache trang giúp mở app khi mất mạng; offline-first còn cho **ghi** khi mất mạng và đồng bộ sau. Phần thứ hai mới tốn công: outbox, idempotency, xung đột, di trú schema IndexedDB. 💭
- *Hỏi dồn:* "Đổi schema dữ liệu khi người dùng còn outbox cũ?" → Có phiên bản cho schema cục bộ và cho định dạng thao tác; server chấp nhận cả định dạng cũ trong một thời gian. 💭

**H2. Đăng xuất trên máy dùng chung thì dữ liệu offline sao?**
Xóa IndexedDB, Cache API của người dùng đó khi đăng xuất; nếu outbox còn thao tác chưa gửi thì cảnh báo trước khi xóa. Dữ liệu nhạy cảm không nên lưu offline nếu không bắt buộc. 💭
- *Hỏi dồn:* "Server có thể bảo trình duyệt xóa?" → Có: response của trang đăng xuất gửi header `Clear-Site-Data` với `"storage"` (gồm `localStorage`, IndexedDB, đăng ký Service Worker…), `"cache"`, `"cookies"`; chỉ chạy trên HTTPS ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Clear-Site-Data)).

### Bẫy và đánh đổi

- Dựa vào Background Sync như cơ chế duy nhất: không có trên mọi trình duyệt ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API)).
- Dựa vào `navigator.onLine` để chặn thao tác: có thể báo online khi chỉ có LAN không ra Internet ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/onLine)).
- Cache Service Worker giữ bản app cũ: dữ liệu cục bộ theo schema mới mà code cũ không hiểu. Cần chiến lược cập nhật SW rõ ràng ([trinh-duyet, mục 6](trinh-duyet.md#6-service-worker-vòng-đời-chiến-lược-cache-cập-nhật)). 💭
- Offline-first cho ứng dụng cần dữ liệu tức thời và chính xác (giao dịch tài chính): hiện số dư cũ còn nguy hiểm hơn hiện "mất mạng". 💭

### Đọc sâu

- [MDN: StorageManager.persist()](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist)
- [MDN: Background Synchronization API](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API)
- [web.dev: Learn PWA](https://web.dev/learn/pwa/)

---

## 12. Micro-frontend: khi nào nên, khi nào không

### Cốt lõi

Martin Fowler (bài của Cam Jackson) định nghĩa micro-frontend là "một kiểu kiến trúc trong đó các ứng dụng frontend **giao hàng độc lập** được ghép thành một tổng thể lớn hơn" ([martinfowler.com](https://martinfowler.com/articles/micro-frontends.html)). Từ khóa là *giao hàng độc lập*: mỗi team build, test, deploy phần của mình mà không chờ team khác. Nếu mọi phần vẫn phải release cùng lúc thì bạn chỉ có thêm độ phức tạp mà không được lợi ích. 💭

**Các cách ghép** theo cùng bài viết:
- *Ghép template ở server*: server lắp trang từ các mảnh HTML của từng team.
- *Ghép lúc build*: mỗi phần là một package, container cài và bundle chung. Bài viết **không khuyến khích** vì mỗi thay đổi lại phải build và release tất cả, đưa coupling trở lại.
- *Ghép lúc chạy bằng iframe*: cô lập mạnh, nhưng routing, deep link, layout responsive khó.
- *Ghép lúc chạy bằng JavaScript*: mỗi phần tải qua script và lộ một hàm mount; tác giả gọi đây là cách linh hoạt nhất.
- *Ghép lúc chạy bằng Web Components*: mỗi phần đăng ký một custom element.

**Công cụ ghép lúc chạy hay gặp:** Module Federation của webpack ("nhiều build riêng tạo thành một ứng dụng", mỗi build vừa có thể lộ module vừa dùng module của build khác, chia sẻ dependency như React với tùy chọn `singleton` và `requiredVersion`, [webpack](https://webpack.js.org/concepts/module-federation/)); import maps của trình duyệt ánh xạ tên module sang URL, Baseline "Widely available" từ tháng 3/2023 ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap)).

**Cái giá**, cũng theo bài của Fowler: bundle phình vì mỗi phần có thể kéo lại React và thư viện chung, chia sẻ thì quay lại coupling phiên bản; môi trường dev độc lập khác production nên lỗi như CSS toàn cục chỉ lộ sau deploy; nhiều repo, pipeline, domain hơn nên cần tự động hóa và quản trị chặt.

**Nên khi** 💭: nhiều team (thường từ vài team trở lên) cùng sửa một sản phẩm lớn, release bị nghẽn vì phải phối hợp; các vùng sản phẩm tách được theo nghiệp vụ; cần di trú dần từ framework cũ sang mới theo từng phần.
**Không nên khi** 💭: một hai team; vấn đề thật là build chậm (giải bằng monorepo và cache build, mục 13); các phần chia sẻ nhiều state và tương tác chặt trên cùng màn hình.

### Sơ đồ

```mermaid
flowchart TD
  Q1{"Có nhiều team bị nghẽn release vì phải deploy chung?"} -->|"Không"| MONO["Một ứng dụng, tổ chức theo module hoặc monorepo"]
  Q1 -->|"Có"| Q2{"Chia được theo vùng nghiệp vụ, ít state chung?"}
  Q2 -->|"Không"| MONO
  Q2 -->|"Có"| Q3{"Cần cô lập mạnh, kể cả công nghệ khác nhau?"}
  Q3 -->|"Có"| IF["Iframe hoặc ghép ở server theo route"]
  Q3 -->|"Không"| RT["Ghép lúc chạy: Module Federation, import maps, Web Components"]
  RT --> GOV["Bắt buộc: design system chung, hợp đồng sự kiện, ngân sách bundle"]
```

### Tình huống thực chiến

**Sau khi chuyển sang micro-frontend, LCP trang chủ xấu đi rõ và thỉnh thoảng nút bấm của team A mang style của team B.**

- **Đo.** Bundle analyzer cho từng remote: thấy hai bản React và hai bản thư viện UI ([hieu-nang, mục 6](hieu-nang.md#6-bundle-javascript-code-splitting-tree-shaking-analyzer)). Performance panel: chuỗi tải remote nối đuôi (container tải xong mới biết cần remote nào).
- **Khoanh vùng.** `shared` không khai React làm singleton với khoảng phiên bản tương thích. CSS của các team dùng class toàn cục trùng tên.
- **Sửa.** Khai báo dependency chung ở cấu hình chia sẻ, thống nhất khoảng phiên bản. Preload entry của remote cần cho route đầu. CSS theo module hoặc tiền tố theo team, token từ design system chung ([html-css-a11y, mục 7](html-css-a11y.md#7-kiến-trúc-css-ở-quy-mô-lớn)). Thêm ngân sách bundle trong CI cho từng remote ([hieu-nang, mục 10](hieu-nang.md#10-performance-budget-trong-ci)). 💭
- **Kiểm lại.** Analyzer chỉ còn một bản React; LCP p75 trở lại mức trước; test hồi quy giao diện không còn lẫn style.

### Câu hỏi hay gặp

**H1. Micro-frontend giải quyết vấn đề kỹ thuật hay tổ chức?**
Chủ yếu là tổ chức: cho các team giao hàng độc lập. Về kỹ thuật nó thường làm mọi thứ khó hơn (bundle, nhất quán UI, debug). Nếu không có vấn đề tổ chức thì đừng dùng. 💭
- *Hỏi dồn:* "Các micro-frontend giao tiếp thế nào?" → Qua URL, qua sự kiện có hợp đồng rõ (custom event), tránh chia sẻ store toàn cục vì đó lại là coupling. 💭

**H2. Hai team dùng hai phiên bản React khác nhau được không?**
Được về kỹ thuật nếu không chia sẻ React (mỗi phần mang bản riêng, mount vào node riêng), đổi lại bundle lớn và context không đi qua ranh giới. Khi dùng Module Federation, một consumer nhận phiên bản cao nhất trong share scope thỏa `requiredVersion` của nó, và phiên bản đã nạp không bị thay ([webpack](https://webpack.js.org/concepts/module-federation/)).
- *Hỏi dồn:* "Vậy nên làm gì?" → Thống nhất phiên bản chính qua governance, nâng cấp theo lịch chung. 💭

### Bẫy và đánh đổi

- Ghép lúc build rồi gọi là micro-frontend: vẫn phải release chung ([martinfowler.com](https://martinfowler.com/articles/micro-frontends.html)).
- Chia theo lớp kỹ thuật (team header, team footer) thay vì theo nghiệp vụ: mỗi tính năng lại cần nhiều team phối hợp. 💭
- Thiếu design system chung: sản phẩm trông như năm website ghép lại. 💭
- A11y và focus giữa các phần: chuyển route giữa hai micro-frontend vẫn phải quản lý focus và tiêu đề trang nhất quán. 💭

### Đọc sâu

- [Martin Fowler: Micro Frontends](https://martinfowler.com/articles/micro-frontends.html)
- [webpack: Module Federation](https://webpack.js.org/concepts/module-federation/)
- [MDN: Import maps](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap)

---

## 13. Monorepo

### Cốt lõi

**Monorepo** là nhiều project (app, thư viện, design system, BFF) trong một repo. Nó không phải monolith: các project vẫn build và deploy riêng được. 💭 Lợi ích chính: thay đổi xuyên project nằm trong một PR (đổi API của thư viện và sửa mọi chỗ dùng cùng lúc), một bộ công cụ chung (lint, TypeScript, test), dễ tìm code. Cái giá: CI phải đủ thông minh để không build tất cả mỗi lần, quyền truy cập chi tiết khó hơn, repo lớn làm công cụ chậm. 💭

**Công cụ ở mức khái niệm:**
- **Workspace của package manager**: ví dụ pnpm cần file `pnpm-workspace.yaml` ở gốc; giao thức `workspace:` buộc phụ thuộc chỉ phân giải về package cục bộ trong workspace, và khi publish được thay bằng phiên bản thật (`workspace:*` thành `1.5.0`, `workspace:~` thành `~1.5.0`) ([pnpm](https://pnpm.io/workspaces)).
- **Chạy theo phần bị ảnh hưởng**: ví dụ `nx affected` dùng Git để tìm file đổi giữa base và head rồi chỉ chạy các task có đầu vào bị chạm, phần còn lại lấy từ cache ([Nx](https://nx.dev/docs/features/ci-features/affected)).
- **Cache build** (cục bộ và từ xa): kết quả của task với cùng đầu vào được tái dùng giữa máy dev và CI. 💭
- **Sở hữu code**: file `CODEOWNERS` của GitHub tự yêu cầu review từ người sở hữu khi PR sửa code của họ, và có thể bắt buộc duyệt qua branch protection ([GitHub Docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)).

**Ranh giới** quan trọng hơn công cụ: quy định package nào được import package nào (app không import nội bộ của app khác, thư viện UI không import code nghiệp vụ), và chặn bằng lint thay vì quy ước miệng. 💭

### Sơ đồ

```mermaid
flowchart TD
  subgraph REPO["Monorepo"]
    APP1["apps/web"]
    APP2["apps/admin"]
    BFF["apps/bff"]
    UI["packages/ui: design system"]
    API["packages/api-client: kiểu và client sinh từ schema"]
    CFG["packages/config: lint, tsconfig"]
  end
  APP1 --> UI
  APP1 --> API
  APP2 --> UI
  APP2 --> API
  BFF --> API
  UI --> CFG
  PR["PR sửa packages/ui"] --> AFF["Chỉ chạy task bị ảnh hưởng: ui, web, admin"]
  AFF --> CACHE["Phần không đổi lấy từ cache"]
```

### Tình huống thực chiến

**CI của monorepo mất gần một giờ cho mỗi PR, dev bắt đầu gộp nhiều thay đổi vào một PR để đỡ chờ.**

- **Đo.** Thời gian từng job trong CI, tỉ lệ cache hit, số project được build mỗi PR so với số project thật sự bị đổi.
- **Khoanh vùng.** CI build và test toàn bộ mỗi lần; không có cache dùng chung giữa các lần chạy; một package `utils` khổng lồ được mọi project phụ thuộc nên đổi một dòng là mọi thứ bị coi là ảnh hưởng.
- **Sửa.** Chỉ chạy task bị ảnh hưởng theo base và head của PR; bật cache từ xa; tách `utils` thành các package nhỏ theo chủ đề để đồ thị phụ thuộc hẹp lại. 💭
- **Kiểm lại.** Thời gian CI trung vị cho PR nhỏ giảm rõ; tỉ lệ cache hit tăng; kích thước PR trung bình giảm lại.

### Câu hỏi hay gặp

**H1. Monorepo hay polyrepo?**
Monorepo khi các project thay đổi cùng nhau thường xuyên và chung một bộ công cụ; polyrepo khi các team, vòng đời, quyền truy cập rất khác nhau. Có thể kết hợp: monorepo cho frontend và các thư viện chung, repo riêng cho hệ thống khác. 💭
- *Hỏi dồn:* "Monorepo có ép mọi app dùng chung một phiên bản React?" → Không bắt buộc, nhưng thường nên làm như chính sách để tránh nhiều bản; cho phép ngoại lệ có thời hạn khi nâng cấp dần. 💭

**H2. Monorepo và micro-frontend có mâu thuẫn không?**
Không. Monorepo nói về nơi để code; micro-frontend nói về cách deploy và ghép lúc chạy. Có thể có micro-frontend trong monorepo, mỗi app deploy riêng. 💭
- *Hỏi dồn:* "Vậy lợi gì?" → Hợp đồng giữa các phần (kiểu TypeScript, sự kiện) được kiểm cùng lúc trong CI thay vì phát hiện khi chạy. 💭

### Bẫy và đánh đổi

- Package "shared" hay "utils" làm bãi rác: ai cũng phụ thuộc, đổi gì cũng build lại tất cả. 💭
- Import đường dẫn tương đối xuyên package (`../../other-app/src`): phá ranh giới, công cụ không thấy phụ thuộc. 💭
- Phụ thuộc vào package cục bộ nhưng quên `workspace:`: có thể cài nhầm bản trên registry trùng tên ([pnpm](https://pnpm.io/workspaces)). 💭
- Không có sở hữu rõ: code chung không ai chịu trách nhiệm nâng cấp. 💭

### Đọc sâu

- [pnpm: Workspace](https://pnpm.io/workspaces)
- [Nx: Run Only Tasks Affected by a PR](https://nx.dev/docs/features/ci-features/affected)
- [GitHub Docs: About code owners](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)

---

## 14. Design system

### Cốt lõi

Design system không chỉ là thư viện component. Nó gồm ba lớp 💭:
- **Design tokens**: các quyết định thiết kế nhỏ nhất được đặt tên (màu, khoảng cách, cỡ chữ, bo góc, thời lượng animation). Nhóm Design Tokens Community Group của W3C công bố bản đặc tả ổn định đầu tiên **2025.10** vào ngày 28/10/2025, gồm các module Format, Color, Resolver; đây là báo cáo cuối của Community Group, **không** phải W3C Standard ([designtokens.org](https://www.designtokens.org/tr/2025.10/), [W3C](https://w3.org/community/design-tokens/2025/10/28/design-tokens-specification-reaches-first-stable-version/)).
- **Component**: nút, ô nhập, dialog, combobox… đã có sẵn a11y (bàn phím, focus, ARIA) để team sản phẩm không phải làm lại.
- **Hướng dẫn và quy trình**: khi nào dùng component nào, cách đóng góp, cách báo lỗi, chính sách phiên bản.

**Quyết định kiến trúc chính** 💭:
- *Token tầng*: token nguyên thủy (`blue-600`) và token ngữ nghĩa (`color-action-primary`). Component chỉ dùng token ngữ nghĩa, nên đổi theme (sáng, tối, thương hiệu) là đổi ánh xạ, không sửa component. Ở runtime, token ngữ nghĩa thường thành CSS custom properties.
- *Headless hay có style*: headless (chỉ hành vi và a11y, không CSS) cho team sản phẩm tự do giao diện; có style cho nhất quán nhanh. Nhiều tổ chức làm cả hai lớp: lớp headless bên dưới, lớp có style của thương hiệu bên trên.
- *API component*: ưu tiên composition (`<Dialog><Dialog.Title/>…`) hơn hàng chục prop boolean; prop "thoát hiểm" như `className` cần giới hạn để không phá nhất quán.
- *Phân phối và phiên bản*: package có semver, changelog, codemod cho thay đổi phá vỡ; hoặc nằm chung monorepo (mục 13) để đổi một chỗ, sửa mọi chỗ dùng trong một PR.

Kiến trúc CSS ở quy mô lớn (`@layer`, scoping) xem [html-css-a11y, mục 7](html-css-a11y.md#7-kiến-trúc-css-ở-quy-mô-lớn).

### Sơ đồ

```mermaid
flowchart LR
  FIG["Nguồn thiết kế: Figma hoặc file token"] --> TK["Token nguyên thủy: blue-600, space-4"]
  TK --> SEM["Token ngữ nghĩa: color-action-primary, theo theme"]
  SEM --> CSSV["CSS custom properties"]
  CSSV --> HL["Component headless: hành vi, bàn phím, ARIA"]
  HL --> STY["Component có style của thương hiệu"]
  STY --> APP["Ứng dụng sản phẩm"]
  DOC["Tài liệu, ví dụ, test a11y và hồi quy giao diện"] -.-> STY
```

### Tình huống thực chiến

**Đổi màu thương hiệu mất ba tuần vì phải sửa hàng trăm chỗ, và mỗi team có một dialog riêng, vài cái không bẫy được focus.**

- **Đo.** Tìm trong code số mã màu viết cứng, số component dialog tự viết; chạy axe trên các trang có dialog ([html-css-a11y, mục 11](html-css-a11y.md#11-kiểm-thử-accessibility)). 💭
- **Khoanh vùng.** Không có token ngữ nghĩa, component dùng màu trực tiếp. Design system thiếu dialog nên team tự viết.
- **Sửa.** Đưa token ngữ nghĩa vào, thay mã màu viết cứng bằng codemod và lint chặn mã màu mới. Thêm `Dialog` dựa trên `<dialog>` và `showModal()` vào design system, kèm test bàn phím ([html-css-a11y, mục 10](html-css-a11y.md#10-bàn-phím-focus-dialog-và-contrast)). Đo mức chấp nhận bằng số chỗ dùng component của design system so với tự viết. 💭
- **Kiểm lại.** Đổi màu thương hiệu thử trong một nhánh chỉ còn sửa file token; số lỗi a11y của dialog về 0 trên axe.

### Câu hỏi hay gặp

**H1. Làm sao để team sản phẩm thật sự dùng design system?**
Làm nó là con đường dễ nhất: component tốt hơn tự viết (a11y, test, tài liệu), đóng góp ngược dễ, phản hồi nhanh. Đo mức dùng và hỏi lý do khi team tự viết. Ép bằng lint chỉ hiệu quả sau khi đã có lựa chọn tốt. 💭
- *Hỏi dồn:* "Team cần biến thể mà design system không có?" → Cho phép mở rộng qua composition, ghi nhận nhu cầu; biến thể dùng ở nhiều nơi thì đưa vào hệ thống. 💭

**H2. Thay đổi phá vỡ trong design system xử lý thế nào?**
Semver và changelog rõ, đánh dấu deprecated trước một hoặc vài phiên bản, cung cấp codemod. Nếu ở cùng monorepo, người đổi sửa luôn mọi chỗ dùng trong một PR. 💭
- *Hỏi dồn:* "Kiểm hồi quy giao diện thế nào?" → Test ảnh chụp (visual regression) trên tài liệu component, cộng test a11y tự động; vẫn cần kiểm tay bằng bàn phím và trình đọc màn hình. 💭

### Bẫy và đánh đổi

- Design system chỉ có trong Figma, code không theo: hai nguồn sự thật lệch nhau. Token dùng chung là cầu nối. 💭
- Component quá linh hoạt (hàng chục prop): khó bảo trì, khó nhất quán. Quá cứng: team bỏ đi tự viết. 💭
- Coi a11y là việc của team sản phẩm: design system chính là chỗ rẻ nhất để làm đúng một lần. 💭
- Token chỉ ở mức nguyên thủy: đổi theme vẫn phải sửa component. 💭

### Đọc sâu

- [Design Tokens Technical Reports 2025.10](https://www.designtokens.org/tr/2025.10/)
- [MDN: Using CSS custom properties](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Cascading_variables/Using_custom_properties)
- [APG: Patterns](https://www.w3.org/WAI/ARIA/apg/patterns/)

---

## 15. Feature flag

### Cốt lõi

**Feature flag** (cờ tính năng, còn gọi feature toggle) cho phép bật tắt hành vi mà không cần deploy lại. Bài "Feature Toggles" trên martinfowler.com (Pete Hodgson) chia bốn loại theo tuổi thọ và mức động ([martinfowler.com](https://martinfowler.com/articles/feature-toggles.html)):

| Loại | Tuổi thọ | Mức động |
|---|---|---|
| Release toggle: giấu tính năng chưa xong | Ngắn, thường một hai tuần | Rất tĩnh |
| Experiment toggle: A/B test | Đủ lâu để có kết quả, từ vài giờ tới vài tuần | Rất động, quyết định theo từng request, theo nhóm người dùng |
| Ops toggle: kill switch, giảm tải | Phần lớn ngắn, một số kill switch sống lâu | Phải đổi được rất nhanh, thường trong sự cố |
| Permissioning toggle: tính năng trả phí, beta | Có thể nhiều năm | Rất động, theo danh tính người dùng |

Cùng bài viết: coi flag là **hàng tồn kho có chi phí giữ**, phải chủ động gỡ flag hết dùng; có team thêm việc gỡ flag vào backlog ngay khi tạo, đặt ngày hết hạn, thậm chí làm test thất bại khi flag quá hạn, hoặc giới hạn tổng số flag.

**Quyết định kiến trúc cho frontend** 💭:
- *Đánh giá ở đâu*: ở server hoặc edge rồi gửi kết quả kèm HTML (không nháy, không lộ quy tắc nhắm mục tiêu), hay ở client qua SDK (linh hoạt, nhưng lần tải đầu có thể hiện biến thể sai rồi đổi). Cách hay dùng: server đánh giá và nhúng kết quả vào trang, client chỉ đọc.
- *Flag không phải cơ chế bảo mật*: code của tính năng ẩn vẫn nằm trong bundle nếu không tách chunk; quyền thật phải kiểm ở server.
- *Ổn định theo người dùng*: cùng người dùng phải thấy cùng biến thể giữa các lần tải và các thiết bị, nếu không thì A/B test vô nghĩa.
- *Chuẩn hóa API*: OpenFeature là đặc tả API trung lập nhà cung cấp cho feature flag, là dự án incubating của CNCF, có SDK cho web và React ([OpenFeature](https://openfeature.dev/docs/reference/intro)). Dùng một lớp trừu tượng như vậy giúp đổi nhà cung cấp mà không sửa chỗ gọi.

### Sơ đồ

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant E as Server hoặc edge
  participant F as Dịch vụ flag
  B->>E: GET /trang, cookie người dùng
  E->>F: đánh giá flag theo userId, quốc gia, gói
  F-->>E: newCheckout bật, biến thể B
  E-->>B: HTML render theo biến thể B, kèm bảng flag đã đánh giá
  B->>B: client đọc bảng flag, không gọi lại, không nháy
  B->>E: sự kiện exposure biến thể B, để phân tích A/B
```

### Tình huống thực chiến

**Bật flag giao diện checkout mới cho 10% người dùng, tỉ lệ lỗi tăng và CLS trang chủ tăng ngay cả với người không thuộc 10%.**

- **Đo.** Gắn biến thể flag vào mọi sự kiện RUM và lỗi (mục 16), so sánh theo biến thể. Xem filmstrip trang chủ.
- **Khoanh vùng.** Lỗi chỉ ở biến thể mới: bug thật. CLS tăng với mọi người: SDK flag chạy ở client, trang render biến thể mặc định rồi đổi khi SDK trả lời, khối giao diện nhảy.
- **Sửa.** Tắt flag (ops toggle chính là để dùng lúc này), sửa bug. Chuyển đánh giá flag lên server và nhúng vào HTML; nếu buộc phải ở client thì giữ chỗ cố định kích thước cho khối phụ thuộc flag. 💭
- **Kiểm lại.** CLS về mức cũ; bật lại 10% và theo dõi tỉ lệ lỗi theo biến thể trước khi tăng dần. 💭

### Câu hỏi hay gặp

**H1. Feature flag khác deploy và release thế nào?**
Flag tách *deploy* (đưa code lên production) khỏi *release* (cho người dùng thấy). Nhờ đó merge sớm vào nhánh chính (trunk-based), release dần theo phần trăm, và tắt nhanh khi lỗi mà không rollback deploy. 💭
- *Hỏi dồn:* "Test khi có nhiều flag?" → Không test mọi tổ hợp; test cấu hình sẽ lên production kế tiếp, cộng trường hợp mọi flag tắt. Đây là lý do phải giữ số flag ít ([martinfowler.com](https://martinfowler.com/articles/feature-toggles.html)).

**H2. Vì sao flag tồn đọng nguy hiểm?**
Mỗi flag nhân đôi số nhánh code cần hiểu và test; flag cũ không ai dám gỡ vì không biết còn ai dựa vào. Bài viết của Fowler gọi đây là chi phí giữ hàng tồn kho và gợi ý ngày hết hạn, giới hạn số flag ([martinfowler.com](https://martinfowler.com/articles/feature-toggles.html)).
- *Hỏi dồn:* "Phát hiện flag chết thế nào?" → Dịch vụ flag thường cho biết flag nào lâu không đổi trạng thái hay không được đánh giá; lint tìm flag trong code không còn tồn tại trong cấu hình. 💭

### Bẫy và đánh đổi

- Dùng flag để giấu tính năng chưa công bố khỏi đối thủ: code vẫn tải về được nếu nằm trong bundle chung. 💭
- Đánh giá flag ở client trong đường render đầu: nháy giao diện, CLS. 💭
- Flag lồng flag: tổ hợp bùng nổ, khó hiểu hành vi. 💭
- Không ghi biến thể vào log và RUM: có sự cố không biết do biến thể nào. 💭

### Đọc sâu

- [Martin Fowler: Feature Toggles](https://martinfowler.com/articles/feature-toggles.html)
- [OpenFeature](https://openfeature.dev/docs/reference/intro)

---

## 16. Observability: logging, RUM, error tracking

### Cốt lõi

Observability (khả năng quan sát) ở frontend trả lời ba câu: người dùng thật đang trải nghiệm thế nào (**RUM**, Real User Monitoring), cái gì đang hỏng (**error tracking**), và chuyện gì đã xảy ra trước khi hỏng (**logging** và **tracing**). Khác backend, code chạy trên hàng triệu thiết bị bạn không kiểm soát, nên phải gửi dữ liệu về, và phải gửi tiết kiệm. 💭

**RUM.** Thư viện `web-vitals` đo LCP, INP, CLS (`onLCP`, `onINP`, `onCLS`) và thêm FCP, TTFB; bản `web-vitals/attribution` thêm dữ liệu chẩn đoán (phần tử LCP, tương tác gây INP) với giá khoảng 1.5K dung lượng ([web-vitals](https://github.com/GoogleChrome/web-vitals)). Ngưỡng và cách đọc p75 xem [hieu-nang, mục 1](hieu-nang.md#1-core-web-vitals-ngưỡng-field-và-lab). Ngoài Web Vitals, đo cả chỉ số nghiệp vụ: thời gian tới khi tin nhắn hiện, tỉ lệ hoàn tất checkout. 💭

**Gửi dữ liệu.** `navigator.sendBeacon()` gửi `POST` bất đồng bộ mà không làm chậm việc rời trang; MDN khuyên gửi ở sự kiện `visibilitychange` khi trang thành `hidden`, vì `unload`, `beforeunload`, `pagehide` không đáng tin, nhất là trên mobile; tổng dữ liệu xếp hàng giới hạn 64 KiB ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/sendBeacon)). Cần nhiều hơn thì dùng `fetch()` với `keepalive: true`.

**Error tracking.** Bắt lỗi ở các điểm: `window` `error` và `unhandledrejection` ([js-runtime, mục 7](js-runtime.md#7-xử-lý-lỗi-unhandled-rejection-lỗi-client-bọc-lỗi)), Error Boundary và `onCaughtError`/`onUncaughtError` của React ([react, mục 12](react.md#12-kiến-trúc-component-và-xử-lý-lỗi)), lỗi tải chunk sau deploy ([js-runtime, mục 8](js-runtime.md#8-module-esm-dual-package-tree-shaking-chunk-lỗi-import-vòng)). Code production bị minify nên cần source map tải lên dịch vụ theo dõi lỗi, không nhất thiết công khai. 💭 Vi phạm CSP cũng là một nguồn tín hiệu: `Content-Security-Policy-Report-Only` báo vi phạm mà không chặn, hữu ích trước khi siết chính sách ([MDN CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy)).

**Ngữ cảnh và tương quan.** Mỗi sự kiện mang phiên bản build, route, biến thể flag (mục 15), loại thiết bị, mạng. Để nối một thao tác ở frontend với log backend, gắn trace id vào request; chuẩn W3C Trace Context (Recommendation) định nghĩa header `traceparent` mang version, trace-id, parent-id và trace-flags ([W3C](https://www.w3.org/TR/trace-context/)).

**Chi phí.** Lấy mẫu (sampling) cho dữ liệu chi tiết, nhưng giữ một luồng không lấy mẫu cho chỉ số tỉ lệ (phiên có lỗi). Gộp lỗi trùng ở client. Không gửi dữ liệu cá nhân (nội dung ô nhập, token) trong log. 💭

### Sơ đồ

```mermaid
flowchart LR
  subgraph B["Trình duyệt"]
    WV["web-vitals: LCP, INP, CLS kèm attribution"]
    ER["error, unhandledrejection, Error Boundary, lỗi chunk"]
    BZ["Sự kiện nghiệp vụ, biến thể flag"]
    Q["Hàng đợi: gộp trùng, lấy mẫu, bỏ dữ liệu cá nhân"]
  end
  WV --> Q
  ER --> Q
  BZ --> Q
  Q -->|"sendBeacon khi visibilitychange hidden"| COL["Collector"]
  ER -->|"stack đã minify"| SM["Dịch ngược bằng source map đã tải lên"]
  SM --> COL
  COL --> DASH["Dashboard p75 theo route, phiên bản, thiết bị"]
  COL --> ALERT["Cảnh báo khi tỉ lệ lỗi hoặc p75 vượt ngưỡng"]
  REQ["fetch kèm traceparent"] --> BE["Log và trace backend"]
  BE --> DASH
```

### Tình huống thực chiến

**Sau một lần deploy, hỗ trợ khách hàng nhận nhiều phàn nàn "bấm không được", nhưng dashboard lỗi không có gì bất thường.**

- **Đo.** Kiểm chính hệ thống quan sát trước: số sự kiện nhận được theo phiên bản build. Phiên bản mới gửi rất ít sự kiện so với lượng truy cập.
- **Khoanh vùng.** Script theo dõi lỗi nằm trong chunk chính; phiên bản mới lỗi ngay khi khởi tạo nên script chưa kịp chạy. Ngoài ra dữ liệu chỉ gửi ở `beforeunload`, mất nhiều trên mobile ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/sendBeacon)).
- **Sửa.** Bộ bắt lỗi tối thiểu chạy sớm nhất có thể (script nhỏ đầu trang) và xếp hàng lỗi tới khi SDK đầy đủ tải xong. Gửi ở `visibilitychange`. Thêm cảnh báo khi lượng sự kiện theo phiên bản tụt bất thường, vì "không có lỗi" cũng có thể là "không gửi được lỗi". 💭
- **Kiểm lại.** Cố ý deploy bản lỗi lên môi trường staging: lỗi khởi tạo xuất hiện trên dashboard kèm stack đã dịch bằng source map.

### Câu hỏi hay gặp

**H1. Lab (Lighthouse) đẹp mà RUM xấu, tin cái nào?**
RUM là trải nghiệm thật của người dùng thật, với thiết bị, mạng, dữ liệu thật; lab là một lần chạy có kiểm soát, dùng để tái hiện và gỡ lỗi. Mục tiêu đặt trên RUM, công cụ chẩn đoán dùng lab ([hieu-nang, mục 1](hieu-nang.md#1-core-web-vitals-ngưỡng-field-và-lab)). 💭
- *Hỏi dồn:* "RUM xấu nhưng không biết vì đâu?" → Bản attribution của `web-vitals` cho biết phần tử LCP và tương tác gây INP ([web-vitals](https://github.com/GoogleChrome/web-vitals)); cắt theo route, thiết bị, phiên bản.

**H2. Nên log gì ở frontend?**
Sự kiện có ý nghĩa nghiệp vụ và chuyển trạng thái quan trọng (vào bước checkout, gửi tin thất bại, nối lại socket), có cấu trúc (JSON với trường cố định), kèm phiên bản và trace id. Không log mọi click, không log dữ liệu cá nhân. 💭
- *Hỏi dồn:* "Breadcrumb trước lỗi?" → Giữ vòng đệm vài chục sự kiện gần nhất trong bộ nhớ, chỉ gửi kèm khi có lỗi: đủ ngữ cảnh mà không tốn băng thông. 💭

**H3. Cảnh báo dựa trên cái gì?**
Tỉ lệ chứ không phải số tuyệt đối (lỗi trên số phiên), cắt theo phiên bản để biết deploy nào gây ra, và có ngưỡng cho p75 của chỉ số quan trọng. Gắn cảnh báo với rollback hoặc tắt flag. 💭
- *Hỏi dồn:* "Lỗi từ extension trình duyệt làm nhiễu?" → Lọc theo nguồn script (chỉ giữ stack có file của mình), và theo dõi xu hướng thay vì từng lỗi lẻ. 💭

### Bẫy và đánh đổi

- Gửi ở `unload`/`beforeunload`: mất dữ liệu trên mobile và hại bfcache ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/sendBeacon)).
- Source map công khai: lộ mã nguồn gốc; tải lên dịch vụ theo dõi và không phục vụ ra ngoài nếu đó là yêu cầu. 💭
- Lấy mẫu cả chỉ số tỉ lệ: con số "phần trăm phiên có lỗi" bị lệch. 💭
- SDK theo dõi nặng làm xấu chính chỉ số nó đo: tải bất đồng bộ, đo kích thước nó trong ngân sách bundle. 💭

### Đọc sâu

- [GoogleChrome/web-vitals](https://github.com/GoogleChrome/web-vitals)
- [MDN: Navigator.sendBeacon()](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/sendBeacon)
- [W3C: Trace Context](https://www.w3.org/TR/trace-context/)

---

## 17. Ôn nhanh 1 trang

| # | Câu hỏi | Một dòng trả lời |
|---|---|---|
| 1 | Bảy bước của khung trả lời? | Yêu cầu → kiến trúc → data model và API → state và data flow → rendering → phi chức năng → đánh đổi. 💭 |
| 2 | Phút đầu nên làm gì? | Hỏi yêu cầu chức năng và phi chức năng, ghi giả định lên bảng, nói trước khung sẽ đi. 💭 |
| 3 | Phân bổ 45 phút? | Khoảng 5 yêu cầu, 5–7 kiến trúc, 7–8 API, 8–10 state và rendering, 10 đi sâu, 5 tổng kết. 💭 |
| 4 | Năm tầng phía client? | View, client state, data layer, transport, Service Worker và storage; cắt ngang là hiệu năng, a11y, i18n, bảo mật, observability. 💭 |
| 5 | Server state khác client state? | Server state là bản sao có hạn dùng, để trong cache theo key; client state chỉ tồn tại ở client. |
| 6 | Khi nào chuẩn hóa dữ liệu ở client? | Khi một entity hiện nhiều chỗ và đổi được. 💭 |
| 7 | Feed phân trang kiểu gì? | Cursor, vì offset trùng hoặc sót khi có bài mới chèn lên đầu. 💭 |
| 8 | Bài mới trong feed? | Banner "Có N bài mới", không tự chèn để tránh layout shift. 💭 |
| 9 | Infinite scroll tải trang tiếp? | Sentinel với `IntersectionObserver`, `rootMargin` dương để tải trước. |
| 10 | A11y cho feed? | `role="feed"`, `article`, `aria-busy` bật khi tải và tắt khi xong, `aria-setsize="-1"` nếu chưa biết tổng. |
| 11 | Autocomplete ba lớp? | Debounce, cache theo query, hủy request cũ bằng `AbortController`. |
| 12 | Combobox ARIA? | `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`; focus DOM ở lại ô nhập. |
| 13 | Làm nổi phần khớp an toàn? | Tách text và bọc `<mark>`, không ghép HTML vào `innerHTML`. 💭 |
| 14 | WebSocket có tự reconnect? | Không. Spec không định nghĩa retry; tự viết backoff có jitter. |
| 15 | Heartbeat WebSocket? | Ở tầng ứng dụng, vì ping frame không lộ ra API JavaScript. |
| 16 | Chống trùng và sai thứ tự tin nhắn? | `clientId` làm idempotency key, sắp theo `seq` của server, thấy nhảy cóc thì tải bù. 💭 |
| 17 | Role cho khung chat? | `role="log"`, ngầm định `aria-live="polite"`, cần tên truy cập. |
| 18 | OT là gì? | Biến đổi thao tác theo thao tác đồng thời; Jupiter và Google Wave dùng server trung tâm. |
| 19 | CRDT là gì? | Cấu trúc dữ liệu cho các bản sao sửa độc lập, kể cả offline, rồi luôn gộp được về cùng trạng thái. |
| 20 | OT hay CRDT? | OT gọn nhưng cần server trọng tài; CRDT hợp offline và P2P nhưng tốn metadata. Dùng thư viện, không tự viết. 💭 |
| 21 | Bảng 100.000 dòng tính ở đâu? | Không vừa bộ nhớ hoặc cần phân quyền theo dòng thì server; vừa thì client trong Web Worker. 💭 |
| 22 | A11y bảng virtualized? | `role="grid"`, `aria-rowcount` (hoặc `-1`), `aria-rowindex` theo vị trí trong toàn bảng. |
| 23 | Cập nhật realtime dồn dập? | Gộp theo khung hình, chỉ render dòng đang thấy, tab ẩn thì lấy snapshot khi hiện lại. 💭 |
| 24 | Chống trừ tiền hai lần? | Idempotency key sinh một lần cho mỗi đơn, gửi kèm mọi lần thử; khóa nút chỉ là lớp ngoài. |
| 25 | WCAG 3.3.7? | Redundant Entry, mức A: thông tin đã nhập trong cùng quy trình phải được điền sẵn hoặc cho chọn lại. |
| 26 | Optimistic cho đặt hàng? | Không; chỉ cho thao tác rẻ, hoàn tác được. 💭 |
| 27 | Slide đầu carousel? | Có trong HTML, không lazy, `fetchpriority="high"`; các slide sau lazy. |
| 28 | Carousel tự chạy? | Dừng khi hover và khi focus vào, có nút dừng, live region `off` khi chạy; WCAG 2.2.2 với chuyển động quá 5 giây. |
| 29 | GraphQL qua GET? | Được cho query, không cho mutation; URL dài thì dùng persisted documents. |
| 30 | BFF là gì? | Backend gắn với một trải nghiệm, do team UI giữ; "một trải nghiệm, một BFF". |
| 31 | SSE tự làm gì? | Tự reconnect, `retry` đặt thời gian chờ, gửi `Last-Event-ID`; `204` bảo dừng hẳn. |
| 32 | Giới hạn 6 kết nối? | Không dùng HTTP/2 thì SSE bị giới hạn 6 kết nối mỗi trình duyệt cộng tên miền, chung mọi tab. |
| 33 | SSE đặt header `Authorization`? | Không được; `EventSource` chỉ có `withCredentials`, dùng cookie hoặc tự đọc stream bằng `fetch`. |
| 34 | `navigator.onLine` tin được không? | Không; chỉ dùng làm gợi ý, sự thật là request thành công hay thất bại. |
| 35 | Background Sync? | Limited availability, không Baseline; phải có đường dự phòng. |
| 36 | `storage.persist()`? | Chỉ là yêu cầu, trình duyệt có thể từ chối; mặc định là best-effort. |
| 37 | Micro-frontend khi nào? | Nhiều team nghẽn release, chia được theo nghiệp vụ; không dùng cho một hai team. 💭 |
| 38 | Ghép micro-frontend lúc build? | Bị khuyên tránh vì mỗi thay đổi lại phải release tất cả. |
| 39 | Monorepo CI nhanh? | Chỉ chạy task bị ảnh hưởng theo Git, cache từ xa, đồ thị phụ thuộc hẹp. 💭 |
| 40 | Design token chuẩn? | DTCG 2025.10, ổn định từ 28/10/2025, không phải W3C Standard. |
| 41 | Bốn loại feature flag? | Release, experiment, ops, permissioning; gỡ flag chủ động, coi là hàng tồn kho. |
| 42 | Gửi RUM lúc nào? | `sendBeacon` khi `visibilitychange` thành `hidden`; giới hạn 64 KiB. |
| 43 | Nối frontend với trace backend? | Header `traceparent` của W3C Trace Context. |

---

## 18. Thuật ngữ Anh–Việt

| Thuật ngữ | Nghĩa ngắn |
|---|---|
| Functional / Non-functional requirements | Yêu cầu chức năng (làm được gì) / phi chức năng (nhanh, an toàn, dễ tiếp cận…) |
| Server state / Client state | Dữ liệu thuộc server, client giữ bản sao / dữ liệu chỉ tồn tại ở client |
| Normalization | Chuẩn hóa: lưu mỗi entity một lần theo id |
| Cursor pagination / Offset pagination | Phân trang neo vào phần tử / neo vào vị trí |
| Infinite scroll | Cuộn vô tận, tự tải thêm khi gần đáy |
| Sentinel | Phần tử canh ở cuối danh sách để biết lúc cần tải thêm |
| Virtualization | Chỉ render phần danh sách đang nằm trong khung nhìn |
| Debounce / Throttle | Chờ ngừng rồi gọi một lần / gọi đều đặn tối đa N lần mỗi khoảng |
| Race condition | Kết quả phụ thuộc thứ tự response về, không phải thứ tự gửi |
| Optimistic update | Cập nhật giao diện trước khi server xác nhận |
| Idempotency key | Khóa giúp server nhận ra request gửi lại của cùng một thao tác |
| Backoff with jitter | Chờ tăng dần có thêm độ ngẫu nhiên trước khi thử lại |
| Heartbeat | Tin định kỳ để kiểm kết nối còn sống |
| Polling / Long polling | Hỏi định kỳ / server giữ request tới khi có dữ liệu |
| SSE (Server-Sent Events) | Server đẩy sự kiện một chiều qua một kết nối HTTP |
| WebSocket | Kênh hai chiều qua một kết nối |
| Backpressure | Cơ chế làm chậm bên gửi khi bên nhận xử lý không kịp |
| OT (Operational Transformation) | Biến đổi thao tác theo thao tác đồng thời để giữ ý định |
| CRDT | Kiểu dữ liệu nhân bản tự gộp được mà không xung đột |
| Awareness / Presence | Trạng thái tạm như con trỏ, ai đang online, không lưu vĩnh viễn |
| Last write wins | Bản ghi sau cùng thắng khi xung đột |
| State machine | Máy trạng thái: tập trạng thái và điều kiện chuyển rõ ràng |
| BFF (Backend For Frontend) | Backend riêng cho một trải nghiệm, do team UI giữ |
| Persisted documents / queries | Query GraphQL lưu sẵn ở server, client gửi mã định danh |
| Stale / Invalidate | Dữ liệu cache đã cũ / đánh dấu cache cũ để tải lại |
| Offline-first | UI đọc ghi dữ liệu cục bộ trước, mạng chỉ để đồng bộ nền |
| Outbox | Hàng đợi thao tác chờ gửi lên server |
| Best-effort / Persistent storage | Storage có thể bị trình duyệt dọn / chỉ bị xóa khi người dùng xóa |
| Micro-frontend | Các ứng dụng frontend giao hàng độc lập ghép thành một tổng thể |
| Module Federation | Cơ chế của webpack cho nhiều build chia sẻ module lúc chạy |
| Import map | JSON ánh xạ tên module sang URL cho trình duyệt |
| Monorepo / Polyrepo | Nhiều project trong một repo / mỗi project một repo |
| Affected tasks | Các task bị ảnh hưởng bởi thay đổi trong một PR |
| Code owners | Người sở hữu một vùng code, được tự động yêu cầu review |
| Design token | Quyết định thiết kế nhỏ nhất được đặt tên (màu, khoảng cách…) |
| Headless component | Component chỉ có hành vi và a11y, không có style |
| Feature flag / toggle | Cờ bật tắt hành vi mà không cần deploy |
| Kill switch | Flag tắt nhanh một chức năng khi có sự cố |
| Observability | Khả năng quan sát: hiểu hệ thống từ dữ liệu nó phát ra |
| RUM (Real User Monitoring) | Đo trải nghiệm từ người dùng thật |
| Error tracking | Thu thập và gom nhóm lỗi từ client |
| Source map | Bản đồ từ code đã minify về code gốc |
| Sampling | Lấy mẫu: chỉ gửi một phần dữ liệu |
| Trace context | Thông tin nối các bước của một thao tác qua nhiều hệ thống |
| Breadcrumb | Chuỗi sự kiện gần nhất trước một lỗi |
