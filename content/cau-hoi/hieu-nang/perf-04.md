---
id: perf-04
mang: hieu-nang
tang: sau
tags: [cls, layout-shift, session-window, ads, field-data]
lien-quan: [perf-01, perf-05, web-09]
cap-nhat: 2026-12-14
---

:::vi
# CLS ở field là 0,28 mà Lighthouse báo gần 0: xê dịch sau khi tải, session window và vì sao thu slot quảng cáo về 0 là sai
## Tình huống
Đề bài: trang bài viết có [[CLS]] [[p75]] trên mobile là 0,28 theo CrUX, trong khi Lighthouse chạy trên cùng URL cho CLS gần 0 {e9}. Trang có một slot quảng cáo giữa bài được tải khi người dùng cuộn tới, ảnh trong bài lấy từ CMS không có `width` và `height`, và nút "Xem thêm bình luận" gọi API rồi chèn bình luận mới vào sau khoảng 1,5 s {e9}.

Một bạn trong team đề xuất: "Lighthouse đã xanh thì CrUX sai. Muốn chắc thì khi không có quảng cáo, thu slot về 0 cho gọn."
## Câu hỏi
Vì sao lab và field lệch nhau xa vậy, CLS thật ra được tính thế nào, và bạn tìm và sửa nguồn xê dịch ra sao?
## Sơ đồ
CLS lấy đợt (session window) có tổng điểm lớn nhất trong suốt vòng đời trang {e1}:

```mermaid
stateDiagram-v2
  [*] --> ChoXeDich
  ChoXeDich --> TrongDot: có layout shift, không có input gần đây
  ChoXeDich --> ChoXeDich: shift trong 500 ms sau click hoặc phím, bị loại
  TrongDot --> TrongDot: shift tiếp, cách lần trước dưới 1 giây, đợt chưa quá 5 giây
  TrongDot --> DongDot: im lặng từ 1 giây hoặc đợt đã đủ 5 giây
  DongDot --> ChoXeDich: so tổng điểm đợt với đợt lớn nhất
  ChoXeDich --> [*]: trang ẩn, CLS là đợt lớn nhất
```

Vì sao Lighthouse không thấy:

```mermaid
flowchart LR
  L["Lighthouse: tải trang cơ bản, không cuộn, không bấm"] --> M["Chỉ thấy xê dịch lúc tải ở màn hình đầu"]
  F["Người dùng thật: cuộn, bấm Xem thêm"] --> A["Quảng cáo nở ra khi cuộn tới"]
  F --> B["Bình luận chèn vào sau hơn 500 ms"]
  F --> C["Ảnh CMS thiếu kích thước"]
  A --> X["CLS field cao"]
  B --> X
  C --> X
```
## Cách xử lý
**1. Hiểu CLS đo gì.** Điểm của một lần xê dịch bằng impact fraction nhân distance fraction {e1}. CLS là đợt xê dịch có tổng điểm lớn nhất trong suốt vòng đời trang; một đợt gồm các xê dịch cách nhau dưới 1 giây và dài tối đa 5 giây {e1}. CLS tốt khi từ 0,1 trở xuống và kém khi trên 0,25, nên 0,28 là nhóm kém {e1} {e9}.

**2. Đo: đọc khoảng cách giữa CrUX và Lighthouse.** Lighthouse thường chỉ làm một lần tải trang cơ bản, còn CrUX đo CLS suốt vòng đời trang {e2}. Khoảng cách giữa hai con số nhiều khả năng là do CLS sau khi tải {e2}. Lab chỉ tính xê dịch trên màn hình đầu và trong lúc tải {e3}. Để biết phần tử nào, gắn `onCLS` bản attribution của `web-vitals`: nó trả `largestShiftTarget`, `largestShiftTime` và `loadState` lúc xảy ra xê dịch lớn nhất {e4}. Gom theo `largestShiftTarget` cho biết phần tử nào bị dịch nhiều nhất ở field {e4} {e10}.

**3. Khoanh vùng trong DevTools.** Dùng live metrics của Performance panel để theo dõi CLS trong lúc bạn tự cuộn và bấm, tìm tương tác gây xê dịch lớn {e2}. Ghi trace rồi xem track Layout shifts, nơi các cụm xê dịch hiện thành thanh tím, và insight Layout shift culprits liệt kê nguyên nhân có thể {e2}. Ở đề bài sẽ thấy ba nguồn: nội dung lazy-load tải xong khi cuộn mà không được giữ chỗ, ảnh thiếu kích thước, và bình luận chèn vào quá 500 ms sau cú bấm {e2}.

**4. Sửa từng nguồn bằng cách giữ chỗ trước.**

- **Slot quảng cáo.** Đặt `min-height` để giữ chỗ, thay vì để phần tử rỗng có kích thước mặc định 0px {e2}. Chọn kích thước slot theo cỡ quảng cáo có khả năng xuất hiện nhất dựa trên dữ liệu lịch sử {e2}. Không có quảng cáo thì hiện placeholder, đừng thu chỗ đã giữ {e2}.
- **Ảnh từ CMS.** Luôn có thuộc tính `width` và `height` trên ảnh và video, hoặc giữ chỗ bằng CSS `aspect-ratio` {e2}.
- **"Xem thêm bình luận".** Xê dịch trong vòng 500 ms sau một input rời rạc (chạm, click, bấm phím) có cờ `hadRecentInput` và bị loại khỏi CLS {e1}. Bình luận chèn vào sau 1,5 s thì đã quá mốc đó nên vẫn bị tính {e2}. Cách sửa: hiện skeleton giữ đủ chỗ ngay khi bấm, hoặc tải trước nội dung trước khi người dùng bấm để nó hiện ngay {e2}.
- **Animation.** Dùng `transform: scale()` và `translate()` thay vì đổi `width`, `height`, `top`, `left`, vì `transform` không gây layout shift {e1}.

**5. Kiểm lại.** Cuộn lại qua vùng quảng cáo và bấm "Xem thêm" trong Performance panel: track Layout shifts không còn cụm lớn {e2}. Ở field, theo dõi p75 CLS theo `largestShiftTarget` để chắc phần tử cũ không còn đứng đầu {e4} {e10}.
## Bẫy: cách sửa hiển nhiên mà sai
**"Lighthouse xanh nên CrUX sai".** web.dev viết riêng về chuyện này: nhiều developer nghĩ CLS của CrUX sai vì không khớp số đo trong lab, nhưng CrUX đo CLS suốt vòng đời trang chứ không chỉ lúc tải {e2}. Chỉ sửa những gì Lighthouse thấy thì bỏ sót đúng những xê dịch xảy ra khi người dùng cuộn và bấm {e2} {e3}.

**Thu slot quảng cáo về 0 khi không có quảng cáo.** Chỗ đã giữ biến mất làm nội dung bên dưới nhảy lên, tức lại là một layout shift; web.dev khuyên hiện placeholder thay vì thu chỗ {e2}.

**Nghĩ rằng "người dùng bấm thì không tính".** Chỉ xê dịch trong 500 ms sau input rời rạc mới bị loại {e1}. Những chuyển cảnh dài hơn mốc 500 ms, như trong SPA, vẫn là nguồn CLS sau khi tải thường gặp {e2}.
## Đánh đổi
- **Giữ chỗ cố định** an toàn cho CLS, nhưng khi nội dung thật ngắn hơn thì để lại khoảng trống. web.dev gợi ý một cách khác là đặt kích thước ban đầu bằng cỡ nhỏ nhất sẽ dùng và chấp nhận một chút xê dịch cho nội dung lớn hơn {e2}.
- **Phủ lên thay vì đẩy xuống.** Banner hay thông báo có thể nằm ngoài luồng tài liệu bằng cách phủ lên nội dung, đổi lại nó che một phần nội dung {e2} {e10}.
- **Font.** `font-display: optional` tránh layout lại vì font web chỉ được dùng nếu có sẵn lúc layout đầu tiên {e2}. Cái giá là font thương hiệu có thể không hiện ở lần tải đó {e10}.
- **Skeleton cho "Xem thêm"** cần ước lượng chiều cao; ước lượng sai thì vẫn còn một xê dịch nhỏ khi nội dung thật về {e10}.
## Câu đào sâu
- **Cuộn trang có được coi là "input gần đây" không?** Không. Cờ `hadRecentInput` chỉ bật cho input rời rạc như chạm, click, bấm phím; cuộn, kéo hay pinch-zoom không được coi là input gần đây {e1}. Nên quảng cáo nở ra khi đang cuộn vẫn bị tính {e2}.
- **SPA mở cả ngày, CLS có bị cộng dồn tới vô cùng không?** Không. Cách tính cũ là tổng mọi xê dịch suốt đời trang, cách hiện tại chỉ lấy đợt lớn nhất {e1}. Đợt dài tối đa 5 giây nên trang mở lâu không bị phạt dồn {e1}.
- **Người dùng Safari thì đo CLS thế nào?** Không đo được bằng `web-vitals`, vì `onCLS` chỉ chạy trên Chromium {e4}. Sửa dựa trên dữ liệu Chromium và lab, vì các nguyên nhân như ảnh thiếu kích thước hay quảng cáo không giữ chỗ thường không phụ thuộc trình duyệt; đây là nhận định kinh nghiệm {e10}.
- **Quảng cáo nằm trong `<iframe>`: RUM có thấy xê dịch bên trong không?** API trên trang không nhìn vào nội dung iframe, kể cả iframe cùng origin, nên khi trang có iframe, `onCLS` thực chất đo DCLS (Document Cumulative Layout Shift) {e4}. CrUX do Chrome đo nên có tính nội dung iframe, vì vậy RUM có thể thấp hơn CrUX {e5}.
- **Người dùng bấm Back quay lại trang: CLS tính thế nào?** Trang khôi phục từ bfcache được coi là một lượt xem riêng và CLS đặt lại về 0 {e1}. Giữ trang đủ điều kiện vào bfcache là một cách hiệu quả để giữ CLS thấp, vì trang được khôi phục đúng như lúc rời đi {e2}.
## Trả lời mẫu 60 giây
CLS là đợt xê dịch có tổng điểm lớn nhất trong suốt vòng đời trang, mỗi đợt gồm các xê dịch cách nhau dưới 1 giây và dài tối đa 5 giây {e1}. Lighthouse chỉ làm một lần tải cơ bản, còn CrUX đo suốt vòng đời trang, nên khoảng cách lớn thường là do xê dịch sau khi tải {e2}. Tôi gắn onCLS bản attribution để có largestShiftTarget ở field, rồi tái hiện bằng cách cuộn và bấm trong Performance panel, xem track Layout shifts và insight Layout shift culprits {e4} {e2}. Sửa bằng cách giữ chỗ trước: slot quảng cáo có min-height theo cỡ phổ biến nhất, không thu về 0 mà hiện placeholder, ảnh có width và height {e2}. Bình luận chèn vào quá 500 ms sau cú bấm vẫn bị tính, nên hiện skeleton ngay khi bấm {e1} {e2}. Đánh đổi là giữ chỗ cố định có thể để lại khoảng trống khi nội dung thật ngắn hơn {e2}.
:::

:::en
# Field CLS is 0.28 but Lighthouse reports almost 0: post-load shifts, session windows, and why collapsing the ad slot to zero is wrong
## Scenario
The setup: an article page has a mobile [[p75]] [[CLS]] of 0.28 according to CrUX, while Lighthouse on the same URL reports a CLS close to 0 {e9}. The page has a mid-article ad slot loaded when the user scrolls to it, images from the CMS without `width` and `height`, and a "Load more comments" button that calls an API and inserts new comments after about 1.5 s {e9}.

A teammate proposes: "Lighthouse is green, so CrUX is wrong. And to be safe, collapse the slot to zero when there is no ad."
## Question
Why are lab and field so far apart, how is CLS actually calculated, and how do you find and fix the sources of shifts?
## Diagram
CLS takes the session window with the largest total score over the whole life of the page {e1}:

```mermaid
stateDiagram-v2
  [*] --> Waiting
  Waiting --> InWindow: layout shift with no recent input
  Waiting --> Waiting: shift within 500 ms of a click or key, excluded
  InWindow --> InWindow: another shift, under 1 second after the last, window under 5 seconds
  InWindow --> Closed: 1 second of silence or the window reached 5 seconds
  Closed --> Waiting: compare window total with the largest so far
  Waiting --> [*]: page hidden, CLS is the largest window
```

Why Lighthouse does not see it:

```mermaid
flowchart LR
  L["Lighthouse: basic page load, no scrolling, no clicks"] --> M["Only sees load-time shifts above the fold"]
  F["Real users: scroll, press Load more"] --> A["Ad expands when scrolled into view"]
  F --> B["Comments inserted after more than 500 ms"]
  F --> C["CMS images without dimensions"]
  A --> X["High field CLS"]
  B --> X
  C --> X
```
## How to approach it
**1. Understand what CLS measures.** The score of one layout shift is the impact fraction multiplied by the distance fraction {e1}. CLS is the burst of layout shifts with the largest total score over the whole life of the page; a burst groups shifts less than 1 second apart and lasts at most 5 seconds {e1}. CLS is good at 0.1 or less and poor above 0.25, so 0.28 is in the poor band {e1} {e9}.

**2. Measure: read the gap between CrUX and Lighthouse.** Lighthouse typically does a basic page load, while CrUX measures CLS over the full life of the page {e2}. A gap between the two numbers is likely the result of post-load CLS {e2}. The lab only counts shifts above the fold and during load {e3}. To find the element, add the attribution build of `onCLS` from `web-vitals`: it reports `largestShiftTarget`, `largestShiftTime` and the `loadState` at the time of the largest shift {e4}. Grouping by `largestShiftTarget` tells you which element shifts the most in the field {e4} {e10}.

**3. Narrow it down in DevTools.** Use the Performance panel's live metrics to watch CLS while you scroll and click yourself, and find the interactions that cause large shifts {e2}. Record a trace and look at the Layout shifts track, where shift clusters show up as purple bars, and the Layout shift culprits insight lists possible reasons {e2}. In this scenario you will find three sources: lazy-loaded content that finishes loading during scroll without reserved space, images without dimensions, and comments inserted more than 500 ms after the click {e2}.

**4. Fix each source by reserving space up front.**

- **The ad slot.** Set a `min-height` to reserve space, instead of leaving an empty element at its default 0px size {e2}. Size the slot for the most likely ad size based on historical data {e2}. When no ad is returned, show a placeholder rather than collapsing the reserved space {e2}.
- **CMS images.** Always include `width` and `height` attributes on images and video, or reserve the space with CSS `aspect-ratio` {e2}.
- **"Load more comments".** Shifts within 500 ms of a discrete input (tap, click, keypress) get the `hadRecentInput` flag and are excluded from CLS {e1}. Comments inserted after 1.5 s are past that mark, so they still count {e2}. The fix: show a skeleton that reserves enough space as soon as the user clicks, or prefetch the content before the interaction so it shows up immediately {e2}.
- **Animations.** Use `transform: scale()` and `translate()` instead of changing `width`, `height`, `top` or `left`, because `transform` does not trigger layout shifts {e1}.

**5. Verify.** Scroll past the ad again and press "Load more" in the Performance panel: the Layout shifts track no longer shows large clusters {e2}. In the field, track p75 CLS by `largestShiftTarget` to make sure the old element is no longer at the top {e4} {e10}.
## Trap: the obvious fix that is wrong
**"Lighthouse is green, so CrUX is wrong".** web.dev addresses this directly: many developers think CrUX CLS is incorrect because it does not match lab tools, but CrUX measures CLS over the full life of the page, not just during the initial load {e2}. Fixing only what Lighthouse sees misses exactly the shifts that happen when users scroll and click {e2} {e3}.

**Collapsing the ad slot to zero when there is no ad.** The reserved space disappears and the content below jumps up, which is itself a layout shift; web.dev recommends showing a placeholder instead of collapsing the space {e2}.

**Assuming "if the user clicked, it doesn't count".** Only shifts within 500 ms of a discrete input are excluded {e1}. Transitions that take longer than the 500 ms grace period, as in SPAs, are a common cause of post-load CLS {e2}.
## Trade-offs
- **Fixed reserved space** is safe for CLS, but leaves a gap when the real content is shorter. web.dev suggests an alternative: set the initial size to the smallest size that will be used and accept some shift for larger content {e2}.
- **Overlay instead of pushing down.** A banner or notice can be kept out of the document flow by overlaying the content, at the cost of covering part of it {e2} {e10}.
- **Fonts.** `font-display: optional` avoids a re-layout because the web font is only used if it is available at initial layout {e2}. The cost is that the brand font may not show on that load {e10}.
- **A skeleton for "Load more"** needs an estimated height; a wrong estimate still leaves a small shift when the real content arrives {e10}.
## Follow-up questions
- **Does scrolling count as "recent input"?** No. The `hadRecentInput` flag is only set for discrete input such as tap, click or keypress; scrolls, drags and pinch-zoom are not considered recent input {e1}. So an ad expanding while the user scrolls still counts {e2}.
- **An SPA stays open all day: does CLS grow without limit?** No. The old definition summed every shift over the page's lifetime; the current one only takes the largest burst {e1}. A burst lasts at most 5 seconds, so long-lived pages are not penalized cumulatively {e1}.
- **How do you measure CLS for Safari users?** Not with `web-vitals`, because `onCLS` only runs on Chromium {e4}. Fix based on Chromium and lab data, since causes like images without dimensions or ads without reserved space usually do not depend on the browser; this is an experience-based observation {e10}.
- **The ad lives in an `<iframe>`: does RUM see shifts inside it?** Page APIs have no visibility into iframe content, not even same-origin iframes, so when the page has iframes, `onCLS` technically measures DCLS (Document Cumulative Layout Shift) {e4}. CrUX is measured by Chrome and does include iframe content, so RUM may read lower than CrUX {e5}.
- **The user presses Back to return to the page: how is CLS counted?** A page restored from the bfcache is treated as a distinct visit and its CLS is reset to zero {e1}. Keeping the page eligible for the bfcache is an effective way to keep CLS low, because the page is restored exactly as the user left it {e2}.
## 60-second model answer
CLS is the burst of layout shifts with the largest total score over the life of the page, where a burst groups shifts less than 1 second apart and lasts at most 5 seconds {e1}. Lighthouse only does a basic load, while CrUX measures over the whole life of the page, so a big gap usually means post-load shifts {e2}. I add the onCLS attribution build to get largestShiftTarget in the field, then reproduce by scrolling and clicking in the Performance panel and check the Layout shifts track and the Layout shift culprits insight {e4} {e2}. The fix is reserving space up front: the ad slot gets a min-height for the most likely size, shows a placeholder instead of collapsing to zero, and images get width and height {e2}. Comments inserted more than 500 ms after the click still count, so I show a skeleton right away {e1} {e2}. The trade-off is that fixed space can leave a gap when the real content is shorter {e2}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/articles/cls
  ghi-chu: "Điểm = impact fraction x distance fraction; CLS is a measure of the largest burst of layout shift scores ... during the entire lifecycle of a page; session window: less than 1-second in between each shift and a maximum of 5 seconds; tốt 0.1 or less, Poor values are greater than 0.25; Layout shifts that occur within 500 milliseconds of user input will have the hadRecentInput flag set; chỉ cho discrete input events (tap, click, keypress), Continuous interactions such as scrolls, drags, or pinch and zoom gestures are not considered recent input; transform scale và translate không gây layout shift; cách cũ là sum total over the entire lifespan; restored from the back/forward cache thì CLS reset to zero."
- id: e2
  loai: nguon
  url: https://web.dev/articles/optimize-cls
  ghi-chu: "CrUX đo CLS throughout the full life of the page, Lighthouse typically do a basic load; developers think the CLS measured by CrUX is incorrect; Differences between these values are likely the result of post-load CLS; lazy-loaded content khi cuộn, transitions on SPA longer than the 500 millisecond grace period; live metrics, Layout Shifts track màu tím, Layout shift culprits insight; min-height thay cho 0px default size of an empty element; most likely size for the ad slot based on historical data; avoid collapsing the reserved space by showing a placeholder; width and height trên ảnh và video hoặc aspect-ratio; placeholder or skeleton UI, prefetch the content before the user interaction; set the initial size to the smallest size; overlaying the content; font-display: optional; bfcache giữ CLS thấp."
- id: e3
  loai: nguon
  url: https://web.dev/articles/lab-and-field-data-differences
  ghi-chu: "CLS measured in the lab only considers layout shifts that occur above the fold and during load."
- id: e4
  loai: nguon
  url: https://github.com/GoogleChrome/web-vitals
  ghi-chu: "Attribution của onCLS có largestShiftTarget, largestShiftTime, loadState; onCLS(): Chromium; API không thấy iframe content (not even same-origin iframes), onCLS() technically measures DCLS (Document Cumulative Layout Shift) nếu trang có iframe."
- id: e5
  loai: nguon
  url: https://web.dev/articles/crux-and-rum-differences
  ghi-chu: "CrUX, being measured by the Chrome browser itself, does measure metrics within iframes; RUM không thấy nội dung iframe."
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật. Ngưỡng CLS có nguồn ở e1.
- id: e10
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm (gom RUM theo largestShiftTarget, overlay che nội dung, font thương hiệu không hiện, skeleton ước lượng sai chiều cao, nguyên nhân CLS ít phụ thuộc trình duyệt). Chưa đối chiếu với trang nói thẳng.
:::
