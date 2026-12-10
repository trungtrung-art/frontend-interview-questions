---
id: react-26
mang: react
tang: sau
tags: [a11y, aria-live, focus, routing, screen-reader]
lien-quan: [react-27]
cap-nhat: 2026-12-08
---

:::vi
# Kết quả tìm kiếm đổi, route đổi, mà trình đọc màn hình vẫn im lặng
## Tình huống
Đề bài: một trang tìm kiếm viết bằng React gọi API mỗi khi người dùng gửi truy vấn, rồi vẽ lại danh sách kết quả mà không tải lại trang. Ứng dụng cũng điều hướng phía client: bấm một kết quả thì router chuyển sang trang chi tiết, không có lần tải trang nào. Khi thử bằng [[Screen reader]], người dùng không nghe thấy gì lúc kết quả về, và sau khi bấm sang trang chi tiết thì không biết mình đã ở trang mới. Lint a11y của dự án vẫn báo sạch.

Thay đổi nội dung bằng JavaScript thường dễ thấy bằng mắt nhưng có thể không rõ với người dùng [[Assistive technology]], và [[Live region]] của ARIA sinh ra để lấp khoảng trống này {e1}. Với ứng dụng điều hướng phía client, không có lần tải lại trang nên người dùng trình đọc màn hình có thể không được báo là trang đã đổi, và focus bàn phím có thể nằm nguyên ở chỗ vừa bấm {e4}.
## Câu hỏi
Bạn thiết kế thông báo cho hai chỗ này thế nào: dùng live region nào, mức polite hay assertive, focus đi đâu khi đổi route? Và bạn kiểm chứng ra sao, khi lint đã báo sạch?
## Sơ đồ
Kết quả tìm kiếm: vùng `role="status"` phải có sẵn trong DOM từ trước, lúc kết quả về chỉ đổi chữ bên trong nó {e1}. Mức polite nghĩa là công nghệ hỗ trợ đọc ở cơ hội thích hợp kế tiếp, ví dụ khi người dùng ngừng gõ {e2}.

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant R as React
  participant S as Vùng role=status có sẵn, rỗng
  participant A as Trình đọc màn hình
  U->>R: Gửi truy vấn "react"
  R->>S: Đổi chữ thành "Đang tìm…"
  Note over R: Chờ API
  R->>S: Đổi chữ thành "20 kết quả cho react"
  S-->>A: Thay đổi bên trong vùng live có sẵn
  A-->>U: Đọc khi người dùng ngừng gõ (polite)
```

Đổi route phía client: không có lần tải trang nên phải tự đưa focus và tên trang mới tới người dùng {e4}.

```mermaid
flowchart TD
  C[Bấm link, router đổi route] --> Q{Có quản lý focus không?}
  Q -->|Không, link vẫn còn| K[Focus kẹt ở link cũ, không ai báo trang đổi]
  Q -->|Không, link bị gỡ khỏi DOM| B["Focus rơi về body"]
  Q -->|Có| T["Đổi title + focus h1 có tabIndex=-1"]
  T --> N[Trình đọc màn hình đọc tiêu đề trang mới]
```
## Cách xử lý
**1. Đo bằng cách nghe thật.** Tái hiện bằng trình đọc màn hình trên các tổ hợp chính, ví dụ VoiceOver với Safari và NVDA với Firefox, vì nghiên cứu năm 2019 của Gatsby ghi rằng với cách routing của họ lúc đó, nội dung không được đọc nhất quán trên Safari với VoiceOver và NVDA với Firefox, hai tổ hợp quan trọng với người dùng công nghệ hỗ trợ {e4}. MDN cũng ghi hành vi live region có thể khác nhau tùy tổ hợp trình duyệt và công nghệ hỗ trợ {e1}. Song song, mở tab Accessibility của Chrome DevTools để xem [[Accessibility tree]], thuộc tính ARIA và computed properties của node {e10}. Cây accessibility là tập con của DOM, chỉ gồm những gì có ích cho trình đọc màn hình {e10}.

**2. Khoanh vùng.** Công nghệ hỗ trợ thường chỉ đọc thay đổi trong nội dung của một live region, nên vùng phải được thiết lập trước khi nội dung đổi, bắt đầu từ rỗng {e1}. Nếu tạo vùng bằng JavaScript, bằng cách chèn phần tử mới hay thêm `aria-live` vào phần tử đang có, thì phải hoãn việc cập nhật nội dung sang một task sau, và cách chắc nhất là có sẵn vùng trong markup ban đầu {e1}. Repro đi kèm ghi lại mutation bằng `MutationObserver`: với `loading ? <p>Đang tìm…</p> : <p role="status">…</p>`, React tái dùng cùng node `<p>` và thêm `role="status"` trong cùng lượt cập nhật với chữ mới, nên lúc kết quả về không có vùng live nào có sẵn {e12}. Ở phía route, repro cho thấy nếu không quản lý focus thì focus kẹt ở link trên nav, còn nếu link nằm trong nội dung bị gỡ khỏi DOM thì `document.activeElement` là `<body>` {e12}. Đó là đúng chuẩn HTML: phần tử đang có focus bị gỡ thì vùng focus của document chuyển về viewport, và không có sự kiện blur nào được bắn {e7}.

**3. Sửa phần tìm kiếm.**
- Render một `<p role="status">` rỗng ngay từ lần render đầu, đặt ngoài danh sách, và chỉ đổi chữ bên trong: "Đang tìm…" rồi "20 kết quả cho “react”" {e12}. Phần tử có role `status` mặc định có `aria-live` là polite và `aria-atomic` là true {e2}. MDN khuyên thêm `aria-live="polite"` dư thừa cho tương thích rộng hơn {e1}.
- Chỉ đưa câu tóm tắt vào vùng thông báo, không đưa danh sách: theo WCAG, danh sách kết quả tìm kiếm không phải [[Status message]], còn câu như "18 results returned" hay "No results returned" thì có {e3}.
- Giữ mức polite. Với polite, công nghệ hỗ trợ nên đọc ở cơ hội thích hợp kế tiếp, như cuối câu đang đọc hoặc khi người dùng ngừng gõ {e2}. Chuẩn ARIA nói tác giả không nên dùng assertive trừ khi việc ngắt lời là bắt buộc {e2}.
- Lỗi gọi API thì dùng `role="alert"`: theo MDN, nội dung trong `role="alert"` thường được đọc kể cả khi vùng được chèn động vào trang {e1}.

**4. Sửa phần đổi route.**
- Mỗi trang render `<title>` của mình. React 19 luôn đặt phần tử `<title>` vào `<head>` dù nó được render ở đâu trong cây, và chỉ nên có một `<title>` tại một thời điểm {e6}.
- Sau khi route đổi, chuyển focus vào `<h1>` của trang mới. Gatsby ghi focus vào heading cho thông báo ngắn hơn focus vào wrapper, và thường cần `tabindex="-1"` để focus bằng JavaScript ổn định giữa các trình duyệt {e4}. `tabindex="-1"` làm phần tử không nằm trong thứ tự Tab nhưng vẫn nhận focus được bằng script {e5}.
- Không cướp focus ở lần tải trang đầu: repro bỏ qua lần mount đầu tiên, nên lúc tải trang focus vẫn ở `<body>` {e12}.
- Một cách khác là giữ focus và đọc tên trang qua live region, như route announcer mặc định của Next.js: nó lấy `document.title`, rồi tới `<h1>`, cuối cùng là đường dẫn URL {e8}.

**5. Kiểm lại.** Nghe lại trên cùng các tổ hợp trình đọc màn hình và trình duyệt {e4}. Tiêu chí đạt khi nghe: sau khi kết quả về, nghe đúng một câu tóm tắt và không nghe danh sách, vì câu tóm tắt là status message còn danh sách kết quả thì không {e3}; sau khi đổi route, nghe tiêu đề trang mới, và repro kiểm `document.activeElement` là `h1` của trang mới {e12}. Lint và công cụ quét tự động chỉ hỗ trợ: W3C ghi công cụ không thể kiểm mọi khía cạnh accessibility và vẫn cần con người phán đoán {e11}. Repro có thể giữ làm test hồi quy, vì nó kiểm vùng live có sẵn trước khi chữ đổi và focus nằm ở đâu sau khi đổi route {e12}. Trong bộ test của ứng dụng thật, Gatsby khuyên lập trình viên tự quản lý focus và khẳng định hành vi đó bằng test tự động {e19}. Test component có thể chạy React trên jsdom như repro: kiểm node `role="status"` có trong DOM trước khi kết quả về và vẫn là cùng node sau đó, và kiểm `document.activeElement` là `h1` sau khi điều hướng {e12}.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa hiển nhiên là lint đã sạch thì coi như xong, rồi thêm ARIA "cho có" ở chỗ dễ nhất. Đây là nhận định kinh nghiệm về lỗi hay gặp {e13}. Có ba dạng:

- **Đặt `role="status"` trong nhánh điều kiện**, ví dụ thay chỗ cho spinner. Code nhìn đúng và DevTools sau đó cũng thấy role đúng, nhưng repro cho thấy vùng live được thiết lập cùng lượt với nội dung {e12}. MDN yêu cầu thiết lập vùng trước rồi mới cập nhật nội dung {e1}.
- **Đặt `aria-live` lên cả danh sách kết quả.** Vùng có sẵn thật, nhưng repro cho thấy nó chứa đủ 20 mục, 451 ký tự ở lần tìm đầu {e12}. WCAG ghi danh sách kết quả không phải status message và cảnh báo nguy cơ làm ứng dụng quá "lắm lời" với người dùng trình đọc màn hình {e3}.
- **Dùng assertive cho mọi thông báo.** Thay đổi trong vùng assertive thường ngắt câu trình đọc màn hình đang đọc, nên MDN bảo chỉ dùng cho thông báo khẩn {e1}.

Ở phía route, bẫy là tin router "tự lo". Không có lần tải lại trang thì không có gì báo trang đã đổi, trừ khi bạn tự quản lý focus và thông báo {e4}. Một dạng sửa cụ thể mà vẫn chưa đủ là focus vào phần tử bọc cả ứng dụng sau mỗi lần đổi route: đó là cách Gatsby làm năm 2019, và họ ghi nội dung trang không được đọc nhất quán trên Safari với VoiceOver và NVDA với Firefox {e4}. Năm 2020 Gatsby ghi rằng khi chỉ dùng @reach/router, hai tổ hợp NVDA với Firefox và VoiceOver với Safari không đọc gì khi đổi route phía client, và giải pháp của họ là thêm `RouteAnnouncer`, một ARIA live region đặt cạnh wrapper nhận focus {e19}. Gatsby đề xuất focus vào heading thay vì wrapper để thông báo ngắn hơn {e4}.
## Đánh đổi
- Chuyển focus khi đổi route giúp người dùng bàn phím và trình đọc màn hình, nhưng Gatsby ghi rằng cái lý tưởng cho người dùng này có thể không lý tưởng cho người khác, và viền focus trên phần tử không bấm được có thể làm người nhìn bối rối {e4}. Năm 2020 Gatsby ghi thêm rằng người dùng phóng to màn hình, điều khiển bằng giọng nói hay bằng switch khó định hướng trên trang mới nếu focus đặt vào phần tử quá lớn hoặc không thao tác được {e19}.
- Không nên chuyển focus vào `h1` khi đổi route chỉ đổi một phần trang, như chuyển tab hay bộ lọc ghi trên URL: người dùng đang thao tác ở chính control đó, kéo focus lên `h1` làm họ mất chỗ {e22}. Khi đó giữ focus ở control và đổi chữ trong vùng `role="status"` có sẵn, vì công nghệ hỗ trợ thường chỉ đọc thay đổi trong vùng live đã có {e1}.
- Giữ focus và chỉ thông báo bằng live region là một lựa chọn Gatsby cũng liệt kê {e4}. Cái giá là focus vẫn ở chỗ cũ, và nếu chỗ đó bị gỡ khỏi DOM thì focus rơi về `<body>` {e12}.
- Thông báo càng nhiều càng dễ "lắm lời", nên WCAG khuyên kiểm với người dùng thật để chọn mức phản hồi vừa đủ {e3}.
- Với tìm kiếm theo từng phím gõ, đổi chữ trạng thái mỗi phím sẽ đẩy nhiều thông báo vào hàng đợi; nên chỉ đổi câu tóm tắt khi kết quả đã ổn định, đổi lại người dùng nghe muộn hơn một chút {e14}.
## Câu đào sâu
- **Hai lần tìm liên tiếp cùng ra "20 kết quả", lần hai không được đọc, vì sao?** React chỉ đổi DOM khi có khác biệt giữa hai lần render {e15}. Chữ giống hệt thì không có thay đổi nào trong vùng live để công nghệ hỗ trợ đọc {e1}. Đưa truy vấn vào câu thông báo, như repro làm, để chữ luôn khác {e12}.
- **`role="alert"` khác `role="status"` ở đâu?** Alert mặc định có `aria-live` là assertive và `aria-atomic` là true {e2}. MDN ghi nội dung alert thường được đọc kể cả khi chèn động, nhưng tùy tổ hợp có thể bị đọc kèm chữ "Alert" ở đầu {e1}.
- **`aria-atomic` làm gì?** Nó quyết định trình đọc màn hình có luôn đọc cả vùng hay chỉ phần vừa đổi, mặc định là false {e1}. Với `role="status"` thì giá trị ngầm định đã là true {e2}.
- **Kết quả về thành nhiều đợt, làm sao để chỉ đọc một lần?** Đặt `aria-busy="true"` trong lúc cập nhật: khi đó công nghệ hỗ trợ có thể bỏ qua các thay đổi và xử lý tất cả thành một cập nhật khi `aria-busy` về false {e2}.
- **Dùng Navigation API thì focus sau điều hướng thế nào?** Mặc định, sau điều hướng xử lý bằng `intercept()`, focus về phần tử đầu tiên có `autofocus`, không có thì về `<body>`; đặt `focusReset: "manual"` để tự focus vào heading mới {e9}.
- **Trang chi tiết dùng Suspense: lúc route đổi chỉ có fallback, `h1` chưa render khi effect focus chạy. Focus đi đâu, và xử lý thế nào?** React hiện fallback cho tới khi toàn bộ code và dữ liệu của phần con đã tải xong {e16}. Effect đặt ở layout chạy khi layout được thêm vào trang {e17}, lúc đó `h1` của trang chi tiết chưa có để focus, nên không có gì quản lý focus: repro cho thấy khi đó focus kẹt ở link cũ, hoặc rơi về `<body>` nếu link bị gỡ khỏi DOM {e12}. Cách xử lý là gắn việc focus vào chính `h1`, ví dụ bằng ref callback: React gọi ref callback khi node DOM được thêm vào màn hình {e18}. Dùng một callback ổn định, vì React cũng gọi lại ref callback mỗi khi bạn truyền một callback khác {e18}. Trong lúc chờ, đổi chữ trong vùng `role="status"` có sẵn ở layout thành "Đang tải trang…", vì công nghệ hỗ trợ chỉ đọc thay đổi trong vùng live đã có {e1}.
- **Router bọc điều hướng trong `startTransition` thì sao?** Trong một Transition, React tránh ẩn nội dung đã hiện, nên trang cũ vẫn nằm trên màn hình cho tới khi trang mới sẵn sàng {e16}. Vì vậy focus nên gắn với lúc node `h1` mới được thêm vào DOM, như ref callback ở trên, không gắn với lúc URL đổi {e18}.
- **Người dùng bấm Back từ trang chi tiết về trang kết quả. Focus nên nằm ở đâu, và làm thế nào?** Back là điều hướng kiểu `traverse`, tức trình duyệt đi từ một history entry đã có sang một entry đã có khác {e20}. Nếu xử lý bằng `intercept()` mà không làm gì thêm thì focus về phần tử đầu tiên có `autofocus`, không có thì về `<body>` {e9}. Nên đưa focus về đúng link kết quả vừa bấm, vì Gatsby ghi đưa focus thẳng tới một control nhỏ, thao tác được là lý tưởng {e19}. Cách làm: lúc bấm kết quả, lưu id của nó vào state của entry hiện tại bằng `navigation.updateCurrentEntry()`, API mà MDN mô tả để lưu trạng thái UI và khôi phục khi quay lại, đọc lại bằng `getState()` {e21}. Khi `navigationType` là `"traverse"` thì đặt `focusReset: "manual"` và focus link đó, còn điều hướng tới trang mới thì focus `h1` {e9}. Nếu kết quả đó không còn trong danh sách thì focus `h1` như trang mới {e22}.
- **Router dùng History API, không dùng Navigation API thì sao?** Nghe sự kiện `popstate`, sự kiện bắn khi history entry đang hoạt động đổi lúc người dùng điều hướng lịch sử phiên {e23}. Sau đó áp dụng cùng quy tắc: quay lại thì khôi phục focus về kết quả cũ, điều hướng mới thì focus `h1` {e22}.
## Trả lời mẫu 60 giây
Có hai vấn đề: kết quả đổi mà công nghệ hỗ trợ không được báo, và đổi route phía client không có lần tải trang nên không ai báo trang mới {e4}. Tôi đo bằng cách nghe thật với NVDA, VoiceOver và xem cây accessibility, không dựa vào lint, vì công cụ tự động không kiểm được mọi thứ {e11}. Lỗi hay gặp là vùng thông báo được tạo cùng lúc với nội dung, trong khi trình đọc màn hình thường chỉ đọc thay đổi trong vùng live đã có sẵn {e1}. Cách sửa là render sẵn một vùng `role="status"` rỗng, chỉ đổi câu tóm tắt như "20 kết quả", giữ mức polite {e2}. Khi đổi route, tôi cập nhật title {e6} và chuyển focus vào `h1` có `tabIndex` âm {e4}. Đánh đổi là cách hợp với người dùng này có thể không hợp với người khác, nên phải kiểm với người dùng thật {e4} {e3}.
:::

:::en
# Search results change, the route changes, and the screen reader stays silent
## Scenario
The problem: a React search page calls an API whenever the user submits a query, then redraws the result list without reloading the page. The app also navigates on the client: clicking a result makes the router switch to a detail page, with no page load at all. When tested with a [[Screen reader]], the user hears nothing when results arrive, and after clicking through to the detail page they do not know they are on a new page. The project's a11y lint still reports clean.

Content changed with JavaScript is usually visually apparent but may not be obvious to users of [[Assistive technology]], and ARIA [[Live region]]s exist to fill that gap {e1}. In a client-side routed app there is no page reload, so screen reader users may not be informed that the page has changed, and keyboard focus may stay where they clicked {e4}.
## Question
How do you design announcements for these two places: which live region, polite or assertive, and where does focus go on a route change? And how do you verify it when lint already reports clean?
## Diagram
Search results: the `role="status"` region must already be in the DOM, and when results arrive only the text inside it changes {e1}. Polite means assistive technology announces at the next graceful opportunity, for example when the user pauses typing {e2}.

```mermaid
sequenceDiagram
  participant U as User
  participant R as React
  participant S as role=status region, present and empty
  participant A as Screen reader
  U->>R: Submit query "react"
  R->>S: Change text to "Searching…"
  Note over R: Wait for the API
  R->>S: Change text to "20 results for react"
  S-->>A: Change inside an existing live region
  A-->>U: Announced when the user pauses (polite)
```

Client-side route change: there is no page load, so you have to bring focus and the new page name to the user yourself {e4}.

```mermaid
flowchart TD
  C[Click a link, router changes route] --> Q{Is focus managed?}
  Q -->|No, link still present| K[Focus stuck on the old link, nothing says the page changed]
  Q -->|No, link removed from the DOM| B["Focus falls back to body"]
  Q -->|Yes| T["Update title + focus h1 with tabIndex=-1"]
  T --> N[Screen reader announces the new page heading]
```
## How to approach it
**1. Measure by actually listening.** Reproduce with a screen reader on the main combinations, for example VoiceOver with Safari and NVDA with Firefox, because Gatsby's 2019 research notes that with its routing approach at the time, page content isn't announced consistently in Safari with VoiceOver or NVDA with Firefox, two critical combinations for assistive technology users {e4}. MDN also notes that live region behavior can vary across browser and assistive technology combinations {e1}. In parallel, open the Accessibility tab in Chrome DevTools to view the [[Accessibility tree]], the ARIA attributes and the computed properties of a node {e10}. The accessibility tree is a subset of the DOM containing only what is useful to a screen reader {e10}.

**2. Narrow it down.** Assistive technology generally only announces changes in the content of a live region, so the region must be established before the content changes, starting empty {e1}. If you create the region with JavaScript, by inserting a new element or adding `aria-live` to an existing one, defer the content update to a later task, and the most reliable option is to have the region in the initial markup {e1}. The accompanying repro records mutations with a `MutationObserver`: with `loading ? <p>Searching…</p> : <p role="status">…</p>`, React reuses the same `<p>` node and adds `role="status"` in the same update as the new text, so when results arrive no live region exists beforehand {e12}. On the routing side, the repro shows that without focus management focus stays on the nav link, and if the link sat in page content that gets removed, `document.activeElement` is `<body>` {e12}. That follows the HTML standard: when the focused element is removed, the document's focused area becomes the viewport, and no blur event fires {e7}.

**3. Fix the search.**
- Render an empty `<p role="status">` from the very first render, outside the list, and only change the text inside it: "Searching…" then "20 results for “react”" {e12}. An element with role `status` has an implicit `aria-live` of polite and an implicit `aria-atomic` of true {e2}. MDN recommends adding a redundant `aria-live="polite"` for wider compatibility {e1}.
- Put only the summary sentence in the region, not the list: per WCAG, the list of search results is not a [[Status message]], while text such as "18 results returned" or "No results returned" is {e3}.
- Keep it polite. With polite, assistive technology should announce at the next graceful opportunity, such as the end of the current sentence or when the user pauses typing {e2}. The ARIA spec says authors should not use assertive unless the interruption is imperative {e2}.
- For an API error, use `role="alert"`: per MDN, content inside `role="alert"` is in most cases announced even when the region is injected dynamically {e1}.

**4. Fix the route change.**
- Each page renders its own `<title>`. React 19 always places the `<title>` element in `<head>` wherever it is rendered in the tree, and only one `<title>` should be rendered at a time {e6}.
- After the route changes, move focus to the new page's `<h1>`. Gatsby notes that focusing a heading gives a shorter announcement than focusing a wrapper, and typically requires `tabindex="-1"` to focus it with JavaScript in a cross-browser way {e4}. `tabindex="-1"` keeps an element out of the Tab order while still letting script focus it {e5}.
- Do not steal focus on the initial page load: the repro skips the first mount, so focus stays on `<body>` at load {e12}.
- An alternative is to keep focus and announce the page name through a live region, like the default Next.js route announcer: it uses `document.title`, then the `<h1>`, and finally the URL pathname {e8}.

**5. Verify again.** Listen again on the same screen reader and browser combinations {e4}. Pass criteria when listening: after results arrive you hear exactly one summary sentence and not the list, because the summary is a status message while the result list is not {e3}; after a route change you hear the new page heading, and the repro checks that `document.activeElement` is the new page's `h1` {e12}. Lint and automated scanners only assist: W3C states that tools cannot check all accessibility aspects automatically and human judgement is required {e11}. The repro can stay as a regression test, since it checks that the live region exists before the text changes and where focus lands after a route change {e12}. In the real app's test suite, Gatsby recommends that developers take control of focus themselves and assert that behavior in automated tests {e19}. A component test can run React on jsdom like the repro does: check that the `role="status"` node is in the DOM before results arrive and is still the same node afterwards, and check that `document.activeElement` is the `h1` after navigating {e12}.
## Trap: the obvious fix that is wrong
The obvious fix is to treat clean lint as done, then add ARIA "for show" wherever it is easiest. This is an experience-based judgement about a frequent mistake {e13}. It comes in three forms:

- **Putting `role="status"` in a conditional branch**, for example swapping it with the spinner. The code looks right and DevTools afterwards shows the right role, but the repro shows the live region being established in the same update as the content {e12}. MDN requires establishing the region first and updating the content afterwards {e1}.
- **Putting `aria-live` on the whole result list.** The region does exist beforehand, but the repro shows it holding all 20 items, 451 characters on the first search {e12}. WCAG says the result list is not a status message and warns about making an application too "chatty" for screen reader users {e3}.
- **Using assertive for every message.** A change in an assertive region generally interrupts whatever the screen reader is announcing, so MDN says to use it only for time-critical notifications {e1}.

On the routing side, the trap is trusting the router to "handle it". Without a page reload nothing says the page changed, unless you manage focus and announcements yourself {e4}. A concrete fix that still falls short is focusing an element that wraps the whole app after every route change: that is what Gatsby did in 2019, and it noted that page content isn't announced consistently in Safari with VoiceOver or NVDA with Firefox {e4}. In 2020 Gatsby noted that with @reach/router alone, NVDA with Firefox and VoiceOver with Safari announced nothing at all on client-side route changes, and its fix was to add `RouteAnnouncer`, an ARIA live region placed next to the focus wrapper {e19}. Gatsby suggests focusing a heading instead of a wrapper for a shorter announcement {e4}.
## Trade-offs
- Moving focus on a route change helps keyboard and screen reader users, but Gatsby notes that what is ideal for one user may not be for another, and focus outlines on inoperable elements can confuse sighted users {e4}. In 2020 Gatsby added that users of magnification, voice navigation or switches have a hard time orienting themselves on a new page if focus is set on too large an element or an inoperable one {e19}.
- Do not move focus to the `h1` when a route change only updates part of the page, such as switching a tab or a filter stored in the URL: the user is operating that very control, and pulling focus up to the `h1` makes them lose their place {e22}. Instead keep focus on the control and change the text in the existing `role="status"` region, because assistive technology generally only announces changes inside a live region that already exists {e1}.
- Keeping focus in place and announcing only through a live region is an option Gatsby also lists {e4}. The cost is that focus stays at the old spot, and if that spot is removed from the DOM, focus falls back to `<body>` {e12}.
- The more you announce, the chattier it gets, so WCAG recommends user testing to find the right level of feedback {e3}.
- With search-as-you-type, changing the status text on every keystroke queues many announcements; it is better to change the summary only once results have settled, at the cost of users hearing it slightly later {e14}.
## Follow-up questions
- **Two consecutive searches both return "20 results", and the second is not announced. Why?** React only changes DOM nodes if there is a difference between renders {e15}. Identical text means there is no change inside the live region for assistive technology to announce {e1}. Include the query in the message, as the repro does, so the text always differs {e12}.
- **How does `role="alert"` differ from `role="status"`?** Alert has an implicit `aria-live` of assertive and an implicit `aria-atomic` of true {e2}. MDN notes alert content is usually announced even when injected dynamically, but depending on the combination it may be prefixed with "Alert" {e1}.
- **What does `aria-atomic` do?** It decides whether the screen reader always presents the whole region or only the changed part, and it defaults to false {e1}. For `role="status"` the implicit value is already true {e2}.
- **Results arrive in several batches. How do you get a single announcement?** Set `aria-busy="true"` while updating: assistive technology may then ignore the changes and process them all as one update when `aria-busy` goes back to false {e2}.
- **With the Navigation API, where does focus go after navigation?** By default, after a navigation handled with `intercept()`, focus resets to the first element with `autofocus`, otherwise to `<body>`; set `focusReset: "manual"` to focus the new heading yourself {e9}.
- **The detail page uses Suspense: right after the route change only the fallback is shown, and the `h1` has not rendered when the focus effect runs. Where does focus go, and how do you handle it?** React displays the fallback until all the code and data needed by the children has loaded {e16}. An effect in the layout runs when the layout is added to the page {e17}, when the detail page's `h1` does not exist yet to be focused, so nothing manages focus: the repro shows focus then stays on the old link, or falls back to `<body>` if the link is removed from the DOM {e12}. The fix is to tie focusing to the `h1` itself, for example with a ref callback: React calls the ref callback when the DOM node is added to the screen {e18}. Use a stable callback, because React also calls the ref callback again whenever you pass a different one {e18}. While waiting, change the text of the `role="status"` region already in the layout to "Loading page…", because assistive technology only announces changes inside an existing live region {e1}.
- **What if the router wraps navigation in `startTransition`?** During a Transition, React avoids hiding already revealed content, so the old page stays on screen until the new one is ready {e16}. So focus should be tied to the moment the new `h1` node is added to the DOM, as with the ref callback above, not to the moment the URL changes {e18}.
- **The user presses Back from the detail page to the results page. Where should focus go, and how?** Back is a `traverse` navigation, meaning the browser moves from one existing history entry to another existing one {e20}. If you handle it with `intercept()` and do nothing else, focus resets to the first element with `autofocus`, otherwise to `<body>` {e9}. Focus should return to the exact result link that was clicked, because Gatsby notes that sending focus directly to a smaller, interactive control is ideal {e19}. How: when a result is clicked, store its id in the current entry's state with `navigation.updateCurrentEntry()`, which MDN describes for storing UI state so the view can be restored when navigating back, read back with `getState()` {e21}. When `navigationType` is `"traverse"`, set `focusReset: "manual"` and focus that link, while a navigation to a new page focuses the `h1` {e9}. If that result is no longer in the list, focus the `h1` as for a new page {e22}.
- **What if the router uses the History API rather than the Navigation API?** Listen for the `popstate` event, which fires when the active history entry changes while the user navigates the session history {e23}. Then apply the same rule: going back restores focus to the old result, a new navigation focuses the `h1` {e22}.
## 60-second model answer
There are two problems: results change without assistive technology being told, and a client-side route change has no page load, so nothing announces the new page {e4}. I measure by listening with NVDA and VoiceOver and checking the accessibility tree, not by trusting lint, because automated tools cannot check everything {e11}. The usual bug is a status region created at the same moment as its content, while screen readers generally only announce changes inside a live region that already exists {e1}. The fix is to render an empty role status region up front, change only a summary such as "20 results", and keep it polite {e2}. On a route change I update the title {e6} and move focus to the h1 with a negative tabIndex {e4}. The trade-off is that what suits one user may not suit another, so it needs testing with real users {e4} {e3}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions
  ghi-chu: "MDN về live region: polite và assertive, phải thiết lập vùng trước khi cập nhật nội dung (bắt đầu rỗng, cách chắc nhất là có trong markup ban đầu), hành vi khác nhau tùy tổ hợp, role=alert được xử lý đặc biệt, aria-atomic mặc định false."
- id: e2
  loai: nguon
  url: https://www.w3.org/TR/wai-aria-1.2/
  ghi-chu: "WAI-ARIA 1.2: role status ngầm định aria-live polite và aria-atomic true; role alert ngầm định assertive và atomic true; polite đọc ở cơ hội thích hợp kế tiếp như khi người dùng ngừng gõ; không nên dùng assertive trừ khi ngắt lời là bắt buộc; aria-busy."
- id: e3
  loai: nguon
  url: https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
  ghi-chu: "Understanding SC 4.1.3: danh sách kết quả tìm kiếm không phải status message, câu như '18 results returned' thì có; cảnh báo ứng dụng quá 'chatty', nên kiểm với người dùng."
- id: e4
  loai: nguon
  url: https://www.gatsbyjs.com/blog/2019-07-11-user-testing-accessible-client-routing/
  ghi-chu: "Nghiên cứu người dùng của Gatsby về điều hướng phía client: không tải lại trang thì người dùng trình đọc màn hình có thể không biết trang đổi, focus nằm chỗ vừa bấm; các phương án focus (heading cần tabindex=-1) hoặc live region; với cách routing của Gatsby năm 2019 (focus vào wrapper bao cả ứng dụng), nội dung trang không được đọc nhất quán trên Safari + VoiceOver và NVDA + Firefox; viền focus trên phần tử không bấm được gây bối rối."
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/tabindex
  ghi-chu: "MDN: tabindex âm làm phần tử không tới được bằng điều hướng tuần tự (Tab); tabindex=-1 dùng cho phần tử cần được đặt focus bằng script."
- id: e6
  loai: nguon
  url: https://react.dev/reference/react-dom/components/title
  ghi-chu: "react.dev: React luôn đặt phần tử title vào head dù render ở đâu trong cây; chỉ render một title tại một thời điểm."
- id: e7
  loai: nguon
  url: https://html.spec.whatwg.org/multipage/infrastructure.html
  ghi-chu: "Chuẩn HTML, removing steps: nếu focused area của document là node bị gỡ thì đặt focused area thành viewport của document; không chạy unfocusing steps nên không bắn blur hay change."
- id: e8
  loai: nguon
  url: https://nextjs.org/docs/architecture/accessibility
  ghi-chu: "Next.js có route announcer mặc định cho chuyển trang phía client, lấy tên trang từ document.title, rồi h1, rồi URL pathname."
- id: e9
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/NavigateEvent/intercept
  ghi-chu: "MDN: sau điều hướng xử lý bằng intercept(), focus mặc định về phần tử đầu tiên có autofocus, không có thì về body; đặt focusReset manual để tự đặt focus, ví dụ vào heading mới."
- id: e10
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/accessibility/reference
  ghi-chu: "Chrome DevTools: tab Accessibility xem cây accessibility, thuộc tính ARIA và computed accessibility properties; cây accessibility là tập con của DOM gồm phần có ích cho trình đọc màn hình."
- id: e11
  loai: nguon
  url: https://www.w3.org/WAI/test-evaluate/tools/selecting/
  ghi-chu: "W3C WAI: công cụ không thể kiểm mọi khía cạnh accessibility tự động, cần con người phán đoán; công cụ chỉ hỗ trợ, không quyết định được trang có accessible hay không."
- id: e12
  loai: chay
  repro: repro/react-26/
- id: e13
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng ba dạng này là lỗi hay gặp. Từng dạng thì tài liệu chính thức cảnh báo đúng lỗi đó (MDN e1, WCAG e3, ARIA e2) và repro e12 tái hiện hai dạng đầu, nhưng chưa có số liệu về mức độ phổ biến.
- id: e14
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm. Chuẩn ARIA (e2) chỉ nói polite đọc ở cơ hội thích hợp kế tiếp như khi người dùng ngừng gõ; việc dồn hàng đợi khi đổi chữ mỗi phím và cách chỉ đổi khi kết quả ổn định chưa được kiểm bằng trình đọc màn hình thật.
- id: e15
  loai: nguon
  url: https://react.dev/learn/render-and-commit
  ghi-chu: "react.dev: React only changes the DOM nodes if there's a difference between renders."
- id: e16
  loai: nguon
  url: https://react.dev/reference/react/Suspense
  ghi-chu: "react.dev Suspense: React will display your loading fallback until all the code and data needed by the children has been loaded. During a Transition, React avoids hiding already revealed content."
- id: e17
  loai: nguon
  url: https://react.dev/reference/react/useEffect
  ghi-chu: "react.dev useEffect: Your setup code runs when your component is added to the page (mounts)."
- id: e18
  loai: nguon
  url: https://react.dev/reference/react-dom/components/common
  ghi-chu: "react.dev common components: When the DOM node is added to the screen, React will call your ref callback with the DOM node as the argument. React will also call your ref callback whenever you pass a different ref callback."
- id: e19
  loai: nguon
  url: https://www.gatsbyjs.com/blog/2020-02-10-accessible-client-side-routing-improvements/
  ghi-chu: "Gatsby 2020: chỉ dùng @reach/router thì NVDA + Firefox và VoiceOver + Safari không đọc gì khi đổi route phía client; giải pháp thêm RouteAnnouncer (ARIA live region) cạnh focus wrapper; người dùng phóng to, giọng nói, switch khó định hướng nếu focus vào phần tử quá lớn hoặc không thao tác được; đưa focus thẳng tới control nhỏ, tương tác được là lý tưởng; khuyên tự quản lý focus và khẳng định bằng test tự động."
- id: e20
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/NavigateEvent/navigationType
  ghi-chu: "MDN: navigationType là push, reload, replace hoặc traverse; traverse là trình duyệt đi từ một history entry đã có sang một entry đã có khác."
- id: e21
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Navigation/updateCurrentEntry
  ghi-chu: "MDN: updateCurrentEntry() cập nhật state của currentEntry, đọc lại bằng getState(); dùng để lưu chi tiết trạng thái UI để khôi phục khi tải lại hoặc quay lại từ trang khác."
- id: e22
  loai: chua-kiem
  ghi-chu: "Nhận định kinh nghiệm về chọn chỗ đặt focus: đổi route chỉ đổi một phần trang (tab, bộ lọc trên URL) thì giữ focus ở control; Back thì khôi phục focus về kết quả vừa bấm, kết quả không còn thì focus h1. Chưa có tài liệu chính thức nói đúng các quy tắc này và chưa kiểm với người dùng thật."
- id: e23
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Window/popstate_event
  ghi-chu: "MDN: popstate bắn khi history entry đang hoạt động đổi lúc người dùng điều hướng lịch sử phiên."
:::
