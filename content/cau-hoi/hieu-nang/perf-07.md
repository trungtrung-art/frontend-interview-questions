---
id: perf-07
mang: hieu-nang
tang: sau
tags: [responsive-images, srcset, lazy-loading, lcp, cls]
lien-quan: [perf-03, web-03]
cap-nhat: 2026-12-14
---

:::vi
# Có srcset mà điện thoại vẫn tải ảnh sản phẩm 1600px: thiếu sizes, lazy nhầm hàng đầu, ảnh không có width và height
## Tình huống
Đề bài: trang danh sách sản phẩm trên mobile tải khoảng 4 MB ảnh mỗi lần mở, LCP và CLS ở dữ liệu thật đều xấu {e8}. Lưới có 2 cột trên điện thoại, mỗi thẻ rộng khoảng 180 CSS px {e8}. Component `ProductCard` dùng chung trong cả app trông như sau:

```html
<img src="/p/123-800.jpg"
     srcset="/p/123-200.jpg 200w, /p/123-400.jpg 400w,
             /p/123-800.jpg 800w, /p/123-1600.jpg 1600w"
     loading="lazy" alt="...">
```

Một bạn trong team nói: "Mình đã có `srcset` rồi, giờ chỉ cần nén ảnh mạnh hơn và chuyển sang AVIF là xong."
## Câu hỏi
Vì sao có `srcset` mà điện thoại vẫn tải bản 1600w? Bạn đo, khoanh vùng và sửa theo thứ tự nào, và vì sao "nén mạnh hơn" chưa phải câu trả lời?
## Sơ đồ
Trình duyệt chọn ảnh từ `srcset` dựa vào độ rộng ô trong `sizes`, không dựa vào kích thước CSS thật của thẻ {e1} {e2}:

```mermaid
flowchart TD
  S["img có srcset với mô tả w"] --> Q{"Có sizes không?"}
  Q -->|"Không"| D["Ô mặc định 100vw = cả màn hình"]
  Q -->|"Có"| M["Lấy media condition đầu tiên khớp"]
  D --> P["Nhân với mật độ điểm ảnh, chọn ảnh đầu tiên lớn hơn ô"]
  M --> P
  P --> T["Tải sớm qua preload scanner, trước khi CSS và JS chạy"]
```

Ảnh nào lazy, ảnh nào không:

```mermaid
flowchart TD
  I["Ảnh này nằm đâu?"] --> V{"Trong viewport đầu tiên?"}
  V -->|"Là ảnh LCP"| L["Không lazy, ưu tiên cao"]
  V -->|"Có, không phải LCP"| N["Không lazy"]
  V -->|"Không"| Z["loading lazy"]
  L --> W["Luôn có width và height"]
  N --> W
  Z --> W
```
## Cách xử lý
**1. Đo.** Mở tab Network của DevTools ở chế độ thiết bị di động, lọc theo loại Img để chỉ thấy request ảnh {e6}. So tên biến thể được tải (`-1600.jpg`) với độ rộng mà thẻ thật sự chiếm trên màn hình. Lighthouse 13 gom các audit cũ về ảnh như `uses-responsive-images` và `modern-image-formats` vào một insight là `image-delivery-insight` {e10}. Ở dữ liệu thật, phần attribution của thư viện `web-vitals` cho LCP có `resourceLoadDelay` và `elementRenderDelay`, còn CLS có `largestShiftTarget`, đủ để biết ảnh nào là thủ phạm {e11}.

**2. Khoanh vùng: ba lỗi trong một component.**

- **Thiếu `sizes`.** Không có `sizes` thì giá trị mặc định là `100vw`, tức cả chiều rộng viewport {e1}. Trình duyệt xét kích thước màn hình và mật độ điểm ảnh, rồi chọn ảnh đầu tiên lớn hơn ô nếu không có ảnh khớp đúng {e2}. Ví dụ với viewport 390 CSS px và mật độ 3x, ô 100vw cần khoảng 1170 điểm ảnh thật nên trình duyệt lấy bản 1600w, dù thẻ chỉ rộng khoảng 180 CSS px {e9}. `srcset` không sai, nó chỉ đang được trả lời một câu hỏi sai về độ rộng ô.
- **Lazy cho cả hàng đầu.** web.dev khuyên dùng tải mặc định (eager) cho ảnh thấy được ngay khi mở trang, nhất là ảnh LCP, và chỉ dùng `loading=lazy` cho ảnh ngoài viewport đầu tiên {e3}. Lý do là trình duyệt không thể lazy-load một ảnh trước khi biết ảnh đó nằm đâu trên trang, nên ảnh lazy trong viewport bị tải muộn hơn {e3}. Tài liệu tối ưu LCP còn ghi thẳng: đừng bao giờ lazy-load ảnh LCP {e4}.
- **Thiếu `width` và `height`.** Hai thuộc tính này cho trình duyệt tỉ lệ khung để giữ chỗ trước khi ảnh về, giảm hoặc tránh xê dịch bố cục {e1}. Với ảnh lazy còn có cái bẫy riêng: không có kích thước thì ảnh mặc định 0×0, trình duyệt có thể tưởng cả gallery đều nằm trong viewport và tải hết một lượt {e3}.

**3. Sửa.**

```html
<img src="/p/123-400.jpg"
     srcset="/p/123-200.jpg 200w, /p/123-400.jpg 400w,
             /p/123-800.jpg 800w, /p/123-1600.jpg 1600w"
     sizes="(width >= 1024px) 25vw, 50vw"
     width="400" height="400"
     loading="lazy" alt="...">
```

- `sizes` khớp bố cục lưới: trình duyệt dừng ở media condition đầu tiên đúng, nên điều kiện rộng hơn phải đứng trước {e2}. Với ví dụ trên, ô 50vw cần khoảng 585 điểm ảnh thật nên bản 800w là đủ {e9}.
- `ProductCard` nhận prop kiểu `priority`: hàng đầu bỏ `loading="lazy"`, các hàng sau giữ lazy {e3}.
- Thêm định dạng mới qua `<picture>`: `<source type="image/avif">` bị bỏ qua nếu trình duyệt không hỗ trợ kiểu đó, và `<img>` cuối cùng là bản dự phòng {e5}.

**4. Kiểm lại.** Lọc Img trong Network lần nữa để thấy biến thể 800w hoặc nhỏ hơn, tổng byte ảnh giảm {e6}. Theo dõi LCP và CLS ở dữ liệu thật, và kiểm `largestShiftTarget` không còn trỏ vào lưới sản phẩm {e11}.
## Bẫy: cách sửa hiển nhiên mà sai
**Bẫy 1: "Nén mạnh hơn, đổi sang AVIF là xong".** Giảm dung lượng ảnh LCP rút ngắn thời gian tải tài nguyên, nhưng web.dev chỉ ra nếu ảnh vẫn bị phát hiện muộn hay render muộn thì phần thời gian đó chỉ dồn sang độ trễ render, LCP không giảm {e4}. web.dev cũng ghi rằng thời gian tải thường không phải nút thắt chính của LCP ở đa số site {e4}. Ở đề bài, ảnh hàng đầu bị lazy và tải bản 1600w: nén bản 1600w vẫn là tải sai bản, và ảnh vẫn chờ layout mới được tải {e3}.

**Bẫy 2: "Đo viewport bằng JS rồi đổi `src`".** Trình duyệt tải trước ảnh trước khi parser chính kịp tải và chạy CSS, JavaScript của trang {e2}. Đến lúc JS đo xong và đổi sang ảnh nhỏ thì ảnh gốc đã được tải rồi, nên bạn tải hai lần {e2}.
## Đánh đổi
- **`sizes` phải đi theo bố cục.** Đổi lưới từ 2 lên 3 cột mà quên sửa `sizes` thì trình duyệt lại chọn sai, vì `sizes` là bản sao thứ hai của bố cục CSS. MDN có giá trị `sizes="auto"` để trình duyệt dùng độ rộng sau layout, nhưng nó chỉ hợp lệ khi đi cùng `loading="lazy"` {e1}. Ảnh hàng đầu không lazy vẫn phải viết `sizes` bằng tay.
- **Nhiều biến thể tốn hạ tầng.** Mỗi ảnh cần vài bản cỡ và vài định dạng. CDN ảnh tự làm việc này, nhưng nếu nằm ở domain khác thì tốn thêm một kết nối {e4}.
- **Lazy-load không miễn phí.** Ngưỡng tải trước của Chromium là 1250px trên mạng nhanh và 2500px trên 3G trở xuống {e3}. Cuộn nhanh trên mạng chậm vẫn có thể thấy ô trống, nên ảnh ngoài màn hình vẫn cần `width` và `height` để không xê dịch khi về muộn {e3}.
## Câu đào sâu
- **Mật độ 1x thì sao, có cần `sizes` không?** Vẫn cần nếu dùng mô tả `w`: `sizes` là độ rộng ô, mật độ điểm ảnh chỉ là một yếu tố khác trình duyệt nhân vào {e2}. Với ảnh có kích thước CSS cố định như avatar, dùng mô tả `x` (`1x`, `2x`) và bỏ `sizes`, cú pháp đơn giản hơn {e2}.
- **Ảnh mobile cần cắt khung khác desktop thì dùng gì?** Đó là bài toán [[Art direction]], dùng `<picture>` với `media` trên từng `<source>` {e2}. MDN khuyên chỉ dùng `media` cho art direction, và khi đã dùng `media` thì đừng đặt thêm media condition trong `sizes` {e2}.
- **Vì sao ảnh hàng đầu lazy lại chậm, trong khi trình duyệt vẫn tải nó?** Ảnh thường được [[Preload scanner]] phát hiện từ HTML và tải sớm {e2}. Ảnh lazy thì phải chờ layout xác nhận nó nằm trong viewport mới được tải, nên bắt đầu muộn hơn {e4}.
- **Font cũng gây CLS ở trang này thì chọn `font-display` nào?** `optional` chặn hiển thị chữ không quá 100ms và không có xê dịch do đổi font, đổi lại font web không được dùng nếu về muộn {e7}. `swap` hiện chữ nhanh bằng font dự phòng nhưng có thể xê dịch khi font về muộn {e7}. web.dev gợi ý kết hợp: `swap` cho chữ thương hiệu, `optional` cho chữ thân bài {e7}.
- **Mạng chậm và người dùng bật tiết kiệm dữ liệu thì sao?** MDN liệt kê tốc độ mạng trong các yếu tố trình duyệt có thể xét khi chọn ảnh từ `srcset` {e2}. Vì vậy đừng giả định trình duyệt luôn chọn cùng một bản: đo trên thiết bị và mạng thật rồi mới kết luận.
## Trả lời mẫu 60 giây
`srcset` chỉ đúng khi trình duyệt biết ô ảnh rộng bao nhiêu. Thiếu `sizes` thì ô mặc định là 100vw {e1}, nên trên điện thoại mật độ 3x trình duyệt lấy bản 1600w cho một thẻ rộng khoảng 180 CSS px {e9}. Tôi đo bằng tab Network lọc Img và attribution LCP, CLS của `web-vitals` {e6} {e11}. Rồi sửa ba chỗ: thêm `sizes` khớp lưới, bỏ lazy cho hàng đầu vì ảnh lazy phải chờ layout và ảnh LCP không bao giờ được lazy {e4}, thêm `width` và `height` để giữ chỗ {e1}. AVIF thì đưa vào qua `<picture>` có bản dự phòng {e5}. Nén ảnh riêng lẻ chưa đủ: nếu ảnh vẫn được phát hiện muộn, thời gian chỉ dồn sang độ trễ render {e4}. Đánh đổi là `sizes` phải sửa theo mỗi lần đổi bố cục, và cần hạ tầng sinh nhiều biến thể.
:::

:::en
# The page has srcset, yet phones still download the 1600px product image: missing sizes, lazy on the first row, images without width and height
## Scenario
The setup: on mobile, the product listing page downloads about 4 MB of images per visit, and both LCP and CLS are poor in field data {e8}. The grid has 2 columns on phones, and each card is about 180 CSS px wide {e8}. The `ProductCard` component shared across the app looks like this:

```html
<img src="/p/123-800.jpg"
     srcset="/p/123-200.jpg 200w, /p/123-400.jpg 400w,
             /p/123-800.jpg 800w, /p/123-1600.jpg 1600w"
     loading="lazy" alt="...">
```

A teammate says: "We already have `srcset`, we just need stronger compression and a switch to AVIF."
## Question
Why do phones still download the 1600w file when `srcset` is there? In what order do you measure, isolate and fix it, and why is "compress harder" not the answer yet?
## Diagram
The browser picks from `srcset` based on the slot width in `sizes`, not on the card's real CSS width {e1} {e2}:

```mermaid
flowchart TD
  S["img with srcset and w descriptors"] --> Q{"Is there a sizes attribute?"}
  Q -->|"No"| D["Slot defaults to 100vw = full screen"]
  Q -->|"Yes"| M["Take the first matching media condition"]
  D --> P["Multiply by pixel density, pick the first image larger than the slot"]
  M --> P
  P --> T["Fetched early by the preload scanner, before CSS and JS run"]
```

Which images are lazy and which are not:

```mermaid
flowchart TD
  I["Where is this image?"] --> V{"In the initial viewport?"}
  V -->|"It is the LCP image"| L["Not lazy, high priority"]
  V -->|"Yes, not LCP"| N["Not lazy"]
  V -->|"No"| Z["loading lazy"]
  L --> W["Always set width and height"]
  N --> W
  Z --> W
```
## How to approach it
**1. Measure.** Open the DevTools Network panel in mobile device mode and filter by the Img resource type so you see only image requests {e6}. Compare the variant that was fetched (`-1600.jpg`) with the width the card actually takes on screen. Lighthouse 13 folds the old image audits, such as `uses-responsive-images` and `modern-image-formats`, into a single `image-delivery-insight` {e10}. In the field, the `web-vitals` library's attribution exposes `resourceLoadDelay` and `elementRenderDelay` for LCP and `largestShiftTarget` for CLS, which is enough to know which image is the culprit {e11}.

**2. Isolate: three bugs in one component.**

- **Missing `sizes`.** Without `sizes`, the default value is `100vw`, the full viewport width {e1}. The browser looks at screen size and pixel density, and if there is no exact match it picks the first image bigger than the slot {e2}. For example, with a 390 CSS px viewport at 3x density, a 100vw slot needs about 1170 device pixels, so the browser takes the 1600w file even though the card is only about 180 CSS px wide {e9}. `srcset` is not wrong; it is just answering the wrong question about the slot width.
- **Lazy on the first row too.** web.dev recommends the default eager loading for images visible when the page first loads, especially LCP images, and `loading=lazy` only for images outside the initial viewport {e3}. The reason is that the browser cannot lazy-load an image until it knows where the image is on the page, so lazy images in the viewport load later {e3}. The LCP optimization guide says it outright: never lazy-load your LCP image {e4}.
- **Missing `width` and `height`.** These attributes give the browser the aspect ratio to reserve space before the image arrives, reducing or preventing layout shift {e1}. Lazy images have their own trap: without dimensions they default to 0×0, so the browser may decide the whole gallery fits in the viewport and load everything at once {e3}.

**3. Fix.**

```html
<img src="/p/123-400.jpg"
     srcset="/p/123-200.jpg 200w, /p/123-400.jpg 400w,
             /p/123-800.jpg 800w, /p/123-1600.jpg 1600w"
     sizes="(width >= 1024px) 25vw, 50vw"
     width="400" height="400"
     loading="lazy" alt="...">
```

- `sizes` matches the grid layout: the browser stops at the first media condition that is true, so the wider condition must come first {e2}. In the example above, a 50vw slot needs about 585 device pixels, so the 800w file is enough {e9}.
- `ProductCard` takes a prop such as `priority`: the first row drops `loading="lazy"`, later rows keep it {e3}.
- Add newer formats through `<picture>`: a `<source type="image/avif">` is skipped if the browser does not support that type, and the final `<img>` is the fallback {e5}.

**4. Verify.** Filter by Img in Network again to see the 800w variant or smaller and a lower total image byte count {e6}. Watch LCP and CLS in field data, and check that `largestShiftTarget` no longer points at the product grid {e11}.
## Trap: the obvious fix that is wrong
**Trap 1: "Compress harder and switch to AVIF".** Shrinking the LCP image shortens the resource load duration, but web.dev points out that if the image is still discovered or rendered late, that time just shifts into the element render delay and LCP does not improve {e4}. web.dev also notes that load duration tends not to be the main LCP bottleneck for most sites {e4}. In this setup the first-row image is lazy and fetched at 1600w: compressing the 1600w file still fetches the wrong file, and the image still waits for layout before it starts loading {e3}.

**Trap 2: "Measure the viewport in JS, then swap `src`".** The browser preloads images before the main parser has started to load and interpret the page's CSS and JavaScript {e2}. By the time your JS has measured and swapped in a smaller image, the original has already been downloaded, so you pay twice {e2}.
## Trade-offs
- **`sizes` has to follow the layout.** Move the grid from 2 to 3 columns and forget to update `sizes`, and the browser picks the wrong file again, because `sizes` is a second copy of your CSS layout. MDN documents `sizes="auto"`, which lets the browser use the width after layout, but it is only valid together with `loading="lazy"` {e1}. First-row images that are not lazy still need a hand-written `sizes`.
- **Many variants cost infrastructure.** Every image needs several sizes and formats. An image CDN does this for you, but if it lives on another domain it costs an extra connection {e4}.
- **Lazy loading is not free.** Chromium's load-ahead distance is 1250px on fast connections and 2500px on 3G or slower {e3}. Fast scrolling on a slow network can still show empty boxes, so offscreen images still need `width` and `height` so they don't shift when they arrive late {e3}.
## Follow-up questions
- **On a 1x screen, do you still need `sizes`?** Yes, if you use `w` descriptors: `sizes` is the slot width, and pixel density is just another factor the browser applies {e2}. For images with a fixed CSS size, such as avatars, use `x` descriptors (`1x`, `2x`) and drop `sizes`, which is simpler {e2}.
- **What if mobile needs a different crop than desktop?** That is the [[Art direction]] problem, solved with `<picture>` and a `media` attribute on each `<source>` {e2}. MDN says to use `media` only for art direction, and when you do, not to also put media conditions in `sizes` {e2}.
- **Why is a lazy first-row image slower when the browser fetches it anyway?** Images are normally found in the HTML by the [[Preload scanner]] and fetched early {e2}. A lazy image has to wait until layout confirms it is in the viewport, so it starts later {e4}.
- **Fonts also cause CLS on this page: which `font-display`?** `optional` delays text render for no longer than 100ms and avoids font-swap layout shifts, but the web font is not used if it arrives late {e7}. `swap` shows text quickly in the fallback font but can shift when the font arrives late {e7}. web.dev suggests combining them: `swap` for branding, `optional` for body text {e7}.
- **What about slow networks and users in data-saver mode?** MDN lists network speed among the factors a browser may weigh when picking from `srcset` {e2}. So don't assume the browser always picks the same file: measure on real devices and networks before you conclude.
## 60-second model answer
`srcset` only works when the browser knows how wide the slot is. Without `sizes`, the slot defaults to 100vw {e1}, so on a 3x phone the browser fetches the 1600w file for a card about 180 CSS px wide {e9}. I measure with the Network panel filtered to Img and with `web-vitals` attribution for LCP and CLS {e6} {e11}. Then I fix three things: add `sizes` that matches the grid, remove lazy loading from the first row, because lazy images wait for layout and the LCP image must never be lazy {e4}, and add `width` and `height` to reserve space {e1}. AVIF comes in through `<picture>` with a fallback {e5}. Compression alone is not enough: if the image is still discovered late, the time just moves into render delay {e4}. The trade-off is that `sizes` must change with every layout change, and you need infrastructure to generate variants.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/img
  ghi-chu: "Nguyên văn: \"If the sizes attribute is not provided, it has a default value of 100vw (the viewport width).\"; \"This aspect ratio is used to reserve the space needed to display the image, reducing or even preventing a layout shift\"; với sizes auto: \"This is only valid when combined with loading=\\\"lazy\\\"\"."
- id: e2
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Responsive_images
  ghi-chu: "Nguyên văn: \"Look at screen size, pixel density, zoom level, screen orientation, and network speed.\"; \"Work out which media condition in the sizes list is the first one to be true.\"; \"the browser will choose the first image that is bigger than the chosen slot size and scale it down to fit\"; \"it starts to download (preload) any images before the main parser has started to load and interpret the page's CSS and JavaScript\"; \"You should use the media attribute only in art direction scenarios\"."
- id: e3
  loai: nguon
  url: https://web.dev/articles/browser-level-image-lazy-loading
  ghi-chu: "Nguyên văn: \"from 3000px to 1250px and on slower connections (3G or lower), changed the threshold from 4000px to 2500px\"; \"Use loading=lazy only for images outside the initial viewport.\"; \"specified, image dimensions default to 0×0 pixels\"; \"the browser decides to load everything\"."
- id: e4
  loai: nguon
  url: https://web.dev/articles/optimize-lcp
  ghi-chu: "Nguyên văn: \"Never lazy-load your LCP image\"; \"the resource won't be loaded until after layout confirms the image is in the viewport\"; \"Shortening the resource load duration increases the element render delay without reducing LCP.\"; \"the load duration portion of LCP tends not to be a significant bottleneck for most sites\"; \"using a third-party domain to host your images comes with an additional connection cost\"."
- id: e5
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/picture
  ghi-chu: "Nguyên văn: \"If the user agent does not support the given type, the <source> element is skipped.\"; \"It provides a fallback in case none of the offered <source> elements are able to provide a usable image.\""
- id: e6
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/network/reference
  ghi-chu: "Nguyên văn: \"To filter requests by resource type, click the All, Fetch/XHR, JS, CSS, Img, Media,\"."
- id: e7
  loai: nguon
  url: https://web.dev/articles/font-best-practices
  ghi-chu: "Nguyên văn: \"text render is delayed for no longer than 100ms\"; \"The downside is that the web font won't be used if it arrives late.\"; \"font-display: swap for branding and other visually distinctive page elements\"; \"Use font-display: optional for fonts used in body text.\""
- id: e8
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e9
  loai: chua-kiem
  ghi-chu: "Phép tính minh họa (độ rộng ô nhân mật độ điểm ảnh, rồi lấy ảnh đầu tiên lớn hơn), suy ra từ cách chọn ảnh MDN mô tả ở e2. Thuật toán chọn thật tùy trình duyệt và có thể xét thêm zoom, mạng; viewport 390 CSS px và mật độ 3x là giả định."
- id: e10
  loai: nguon
  url: https://developer.chrome.com/blog/lighthouse-13-0
  ghi-chu: "Bảng thay thế audit trong Lighthouse 13: image-delivery-insight thay cho modern-image-formats, uses-optimized-images, efficient-animated-content, uses-responsive-images."
- id: e11
  loai: nguon
  url: https://github.com/GoogleChrome/web-vitals
  ghi-chu: "README của thư viện web-vitals liệt kê trường attribution resourceLoadDelay, elementRenderDelay (LCP) và largestShiftTarget (CLS)."
:::
