---
id: test-06
mang: testing
tang: sau
tags: [playwright, visual-regression, to-have-screenshot, baseline, ci]
lien-quan: [test-01, test-09, test-10]
cap-nhat: 2026-12-14
---

:::vi
# Visual test đỏ trên CI sau khi dev cập nhật baseline trên máy Mac: vì sao nới threshold không phải cách sửa
## Tình huống
Đề bài: dự án dùng `expect(locator).toHaveScreenshot()` của Playwright để chụp 14 component quan trọng (thẻ đơn hàng, bảng giá, header). Để "đỡ nhân đôi file ảnh", config đặt `snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}'`, tức tên ảnh không còn phần nền tảng. CI chạy trên Linux.

Tuần trước một dev đổi padding của nút, chạy `npx playwright test --update-snapshots` trên MacBook rồi commit ảnh mới. Từ đó cả 14 ảnh đỏ trên CI, vùng đỏ trong ảnh diff nằm dọc viền chữ. Riêng thẻ đơn hàng còn đỏ ở ô "Dự kiến giao lúc …", và ô này thỉnh thoảng đỏ từ trước khi có thay đổi trên {e6}. Một thành viên đề xuất đặt `threshold: 0.5` và `maxDiffPixelRatio: 0.1` trong config chung "cho CI xanh".
## Câu hỏi
Vì sao test đỏ, vì sao nới ngưỡng là sai, và bạn tổ chức [[Visual regression]] thế nào để nó ổn định mà vẫn bắt được lỗi giao diện thật?
## Sơ đồ
Đường đi của lỗi: [[Baseline]] sinh trên macOS bị đem so với ảnh render trên Linux, vì template đã bỏ phần nền tảng khỏi tên file {e1} {e9}:

```mermaid
flowchart LR
  MAC["Máy Mac: --update-snapshots"] --> BL["order-card.png, font render của macOS"]
  BL --> REPO["Commit vào repo"]
  REPO --> CI["CI Linux: chụp lại cùng component"]
  CI --> ST["Chụp lặp tới khi hai ảnh liên tiếp giống nhau"]
  ST --> CMP{"So với baseline"}
  CMP -->|"Viền chữ khác"| RED["Fail ở cả 14 ảnh"]
  CMP -->|"Ô giờ giao khác"| RED2["Fail ở thẻ đơn hàng"]
```

Cách tổ chức lại: một môi trường duy nhất sinh và so ảnh, nội dung động được cố định hoặc che:

```mermaid
flowchart TD
  IMG["Docker image Playwright ghim phiên bản"] --> LOCAL["Dev cập nhật baseline trong container"]
  IMG --> CIJOB["CI chạy test trong cùng image"]
  LOCAL --> PR["PR kèm ảnh mới"]
  PR --> REV{"Người review xem ảnh diff"}
  REV -->|"Thay đổi có chủ ý"| MERGE["Merge baseline mới"]
  REV -->|"Không có chủ ý"| FIX["Sửa CSS"]
  CIJOB --> FIXED["clock.setFixedTime, mask, stylePath cho vùng động"]
```
## Cách xử lý
**1. Đo.** Mở báo cáo HTML của lần chạy đỏ và xem ba ảnh expected, actual, diff của từng test. Ghi lại vùng đỏ nằm ở đâu và có ở bao nhiêu test: đỏ dọc viền chữ ở mọi ảnh là dấu hiệu môi trường, đỏ ở một ô cố định của một test là dấu hiệu nội dung động; cách đọc này là nhận định kinh nghiệm {e7}.

**2. Khoanh vùng.** Có hai nguồn lệch khác nhau.

- **Môi trường.** Tài liệu Playwright cảnh báo kết quả render của trình duyệt có thể khác theo hệ điều hành, phiên bản, cài đặt, phần cứng, nguồn điện và chế độ headless {e1}. Vì vậy tên ảnh mặc định chứa tên trình duyệt và nền tảng, ví dụ `chromium-darwin`, để mỗi nền tảng có ảnh riêng {e1}. Token `{platform}` trong `snapshotPathTemplate` mang giá trị `process.platform` {e9}. Template của đề bài bỏ token này, nên ảnh sinh trên Mac ghi đè đúng file mà CI Linux đem ra so {e9}.
- **Nội dung động.** Trước khi so, `toHaveScreenshot` chụp lặp tới khi hai ảnh liên tiếp giống nhau rồi mới so ảnh cuối với baseline {e2}. Bước này chỉ chống thay đổi trong lúc chụp, nó không làm ô giờ giao hàng giống với giờ trong baseline. Animation và con trỏ nhập liệu thì không phải thủ phạm, vì mặc định `animations` là `"disabled"` và `caret` là `"hide"` {e2}.

**3. Sửa.**

- **Một môi trường cho mọi baseline.** Tài liệu yêu cầu chạy test trong cùng môi trường đã sinh baseline {e1}. Dùng Docker image chính thức của Playwright, như `mcr.microsoft.com/playwright:v1.66.0-noble`, cho cả lệnh cập nhật ở máy dev lẫn job CI {e5}. Tài liệu Docker khuyên ghim image vào một phiên bản cụ thể {e5}. Tài liệu Vitest về visual regression cũng khuyên mạnh dùng Docker, quy trình chỉ chụp trên CI, hoặc dịch vụ đám mây {e10}.
- **Trả `{platform}` về template**, hoặc giữ template mặc định, để ảnh sinh nhầm trên Mac thành file riêng chứ không ghi đè ảnh Linux {e1} {e9}.
- **Cố định hoặc che nội dung động.** `page.clock.setFixedTime()` đặt thời gian cố định cho `Date.now()` và `new Date()` {e3}. Vùng không cố định được thì dùng `mask`: phần tử bị phủ một hộp màu hồng `#FF00FF` kín khung bao của nó {e2}. `stylePath` áp một stylesheet lúc chụp để ẩn phần tử động, và stylesheet này xuyên cả Shadow DOM {e2}.
- **Chụp theo component.** `expect(locator).toHaveScreenshot()` cũng chụp lặp tới khi hai ảnh liên tiếp giống nhau rồi mới so {e8}. Ảnh nhỏ theo component giúp một thay đổi padding không làm đỏ cả chục ảnh trang, đây là nhận định kinh nghiệm {e7}.

```ts
test('thẻ đơn hàng', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T08:00:00'));
  await page.goto('/orders/DH-1024');
  const card = page.getByRole('article', { name: 'Đơn DH-1024' });
  await expect(card).toHaveScreenshot('order-card.png', {
    mask: [page.getByTestId('live-eta')], // vùng còn động sau khi cố định giờ
  });
});
```

**4. Kiểm lại.** Chạy cả bộ visual nhiều lần liền trong CI bằng `--repeat-each`, cờ chạy mỗi test N lần {e4}. Không lần nào được đỏ. Sau đó mở một PR cố ý đổi màu nút: ảnh diff phải đỏ đúng vùng nút và không đỏ ở chỗ khác. Thư mục snapshot phải được commit và mọi thay đổi trong đó được review {e1}.
## Bẫy: cách sửa hiển nhiên mà sai
**Nới `threshold` và `maxDiffPixelRatio` cho xanh.** `threshold` là độ lệch màu cảm nhận được của từng pixel trong không gian màu YIQ, từ 0 (chặt) tới 1 (lỏng), mặc định 0.2 {e2}. `maxDiffPixelRatio` là tỉ lệ pixel được phép khác trên tổng số pixel {e2}. Nâng cả hai lên là bảo test bỏ qua đúng loại lỗi nó sinh ra để bắt: nút đổi sang màu gần giống, một dòng chữ bị cắt, icon lệch vài pixel. Một ảnh component nhỏ có thể có cả dòng chữ bị cắt mà vẫn nằm dưới ngưỡng một phần mười số pixel, đây là suy luận chưa đo trên ảnh thật {e7}. Nới ngưỡng cũng không chạm vào nguyên nhân: lần sau có người cập nhật trên Mac, ảnh lại lệch theo font.

**Cho CI tự cập nhật baseline mỗi lần chạy.** Cờ `--update-snapshots` nhận các giá trị `all`, `changed`, `missing`, `none`, và dùng cờ không kèm giá trị thì mặc định là `changed` {e4}. Chạy `changed` ở mỗi lần CI thì ảnh khác baseline sẽ được ghi đè thay vì báo lỗi, tức test không bao giờ đỏ vì thay đổi giao diện; đây là suy luận từ định nghĩa cờ, chưa thử {e7}.

**Bấm cập nhật hàng loạt mà không xem ảnh.** Visual test khi đó thành nghi thức: ảnh sai được duyệt thành chuẩn mới, đây là nhận định kinh nghiệm {e7}.
## Đánh đổi
- **Docker cho mọi lần cập nhật** làm vòng lặp ở máy dev chậm hơn và cần Docker trên máy mọi người; cái giá cụ thể tùy máy, chưa đo {e7}. Tag image gắn với phiên bản Playwright, nên nâng Playwright là phải đổi tag image cùng lúc {e5}.
- **`mask` và `stylePath`** làm test ổn định, nhưng vùng bị phủ hay bị ẩn thì không còn được kiểm {e2}. Chỉ che vùng thật sự không cố định được, còn giờ và dữ liệu thì cố định bằng clock và dữ liệu test.
- **Chụp theo component** ít nhiễu, nhưng bỏ sót lỗi do các component ghép với nhau, như header dính che nội dung; nên giữ vài ảnh trang cho màn hình quan trọng, đây là nhận định kinh nghiệm {e7}.
- **Khi nào không nên dùng visual regression.** Giao diện còn đổi liên tục (giai đoạn prototype) thì mỗi PR đều kèm cập nhật ảnh và người review chỉ bấm duyệt, đây là nhận định kinh nghiệm {e7}. Visual test cũng không thay được test hành vi: tài liệu Vitest nói ảnh chụp chỉ ghi lại trạng thái hiện tại, không cho biết người dùng có tương tác được với nút hay không {e10}.
## Câu đào sâu
- **Test visual mới, chưa có baseline, chạy lần đầu trên CI thì sao?** Test fail với thông báo "A snapshot doesn't exist at …, writing actual." và ghi ảnh vừa chụp làm baseline {e1}. Nên sinh ảnh đầu tiên trong cùng Docker image, mở ra xem bằng mắt, rồi mới commit. Muốn chỉ ghi ảnh còn thiếu mà không động vào ảnh đã có thì dùng `--update-snapshots=missing` {e4}.
- **Trang có spinner quay vô hạn thì bước "hai ảnh liên tiếp giống nhau" có bao giờ xong?** Với `animations: "disabled"`, animation vô hạn bị đưa về trạng thái đầu khi chụp, animation hữu hạn được tua tới cuối {e2}. Nếu ảnh vẫn không ổn định thì assertion thử lại tới hết `timeout`, mặc định lấy từ `expect` trong config {e2}.
- **Chạy cùng bộ test trên Chromium, Firefox và WebKit thì baseline tổ chức thế nào?** Mỗi trình duyệt và nền tảng cần ảnh riêng vì render và font khác nhau {e1}. Khi config có nhiều project, tên project thay cho tên trình duyệt trong tên file {e1}. Template tùy biến thì giữ `{projectName}` và `{platform}` {e9}.
- **Thư viện component dùng Vitest, có nên chụp ở đó thay vì E2E?** Vitest Browser Mode có `toMatchScreenshot` cho visual regression ở mức component {e10}. Hợp cho thư viện UI vì nhanh và ít nhiễu hơn chụp cả trang, còn E2E giữ vài màn hình quan trọng; cách chia này là nhận định kinh nghiệm {e7}.
## Trả lời mẫu 60 giây
Test đỏ vì hai nguồn lệch. Thứ nhất là môi trường: render khác theo hệ điều hành và font, nên Playwright đặt tên ảnh theo nền tảng, mà template của dự án bỏ phần đó nên ảnh Mac ghi đè ảnh Linux {e1} {e9}. Thứ hai là ô giờ giao hàng dùng giờ thật. Tôi đo bằng ảnh diff trong báo cáo HTML: đỏ dọc viền chữ ở mọi ảnh là môi trường, đỏ một ô cố định là dữ liệu động. Cách sửa là sinh và so baseline trong cùng một Docker image ghim phiên bản, cố định giờ bằng clock, che vùng còn động bằng mask, và chụp theo component {e1} {e3} {e5}. Tôi không nới threshold, vì nó làm test bỏ qua đúng loại lỗi màu và chữ cần bắt {e2}. Đánh đổi là vòng lặp ở máy dev chậm hơn và vùng bị che không còn được kiểm.
:::

:::en
# Visual tests fail on CI after a developer updated baselines on a Mac: why loosening the threshold is not the fix
## Scenario
The problem statement: the project uses Playwright's `expect(locator).toHaveScreenshot()` to capture 14 key components (order card, price table, header). To "avoid duplicate image files", the config sets `snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}'`, so image names no longer contain the platform. CI runs on Linux.

Last week a developer changed a button's padding, ran `npx playwright test --update-snapshots` on a MacBook and committed the new images. Since then all 14 images fail on CI, and the red areas in the diff images run along text edges. The order card also fails on the "Estimated delivery at …" box, and this box occasionally failed even before the change above {e6}. A teammate proposes setting `threshold: 0.5` and `maxDiffPixelRatio: 0.1` in the shared config "to get CI green".
## Question
Why are the tests failing, why is loosening the thresholds wrong, and how do you organize [[Visual regression]] so it is stable but still catches real UI bugs?
## Diagram
The failure path: a [[Baseline]] produced on macOS is compared with an image rendered on Linux, because the template dropped the platform from the file name {e1} {e9}:

```mermaid
flowchart LR
  MAC["Mac: --update-snapshots"] --> BL["order-card.png, macOS font rendering"]
  BL --> REPO["Committed to the repo"]
  REPO --> CI["Linux CI: captures the same component"]
  CI --> ST["Capture until two consecutive screenshots match"]
  ST --> CMP{"Compare with the baseline"}
  CMP -->|"Text edges differ"| RED["Fails on all 14 images"]
  CMP -->|"Delivery time box differs"| RED2["Fails on the order card"]
```

The reorganized setup: a single environment produces and compares images, and dynamic content is frozen or masked:

```mermaid
flowchart TD
  IMG["Version-pinned Playwright Docker image"] --> LOCAL["Developers update baselines inside the container"]
  IMG --> CIJOB["CI runs tests in the same image"]
  LOCAL --> PR["PR includes the new images"]
  PR --> REV{"Reviewer checks the diff images"}
  REV -->|"Intended change"| MERGE["Merge the new baseline"]
  REV -->|"Unintended"| FIX["Fix the CSS"]
  CIJOB --> FIXED["clock.setFixedTime, mask, stylePath for dynamic areas"]
```
## How to approach it
**1. Measure.** Open the HTML report of the failing run and look at the expected, actual and diff images for each test. Note where the red areas are and in how many tests: red along text edges in every image points to the environment, red in one fixed box of one test points to dynamic content; this reading is an experience-based observation {e7}.

**2. Narrow it down.** There are two different sources of difference.

- **Environment.** The Playwright docs warn that browser rendering can vary based on the host OS, version, settings, hardware, power source and headless mode {e1}. That is why the default image name contains the browser and the platform, for example `chromium-darwin`, so each platform gets its own images {e1}. The `{platform}` token in `snapshotPathTemplate` holds the value of `process.platform` {e9}. The template in the problem statement dropped that token, so images produced on the Mac overwrite exactly the files that Linux CI compares against {e9}.
- **Dynamic content.** Before comparing, `toHaveScreenshot` keeps taking screenshots until two consecutive ones match, then compares the last one with the baseline {e2}. That step only guards against changes during capture; it does not make the delivery time box match the time in the baseline. Animations and the text caret are not the culprits, because `animations` defaults to `"disabled"` and `caret` defaults to `"hide"` {e2}.

**3. Fix it.**

- **One environment for every baseline.** The docs require running tests in the same environment where the baselines were generated {e1}. Use Playwright's official Docker image, such as `mcr.microsoft.com/playwright:v1.66.0-noble`, both for the update command on developer machines and for the CI job {e5}. The Docker docs recommend pinning the image to a specific version {e5}. The Vitest visual regression docs also strongly recommend Docker, CI-only visual testing workflows, or cloud services {e10}.
- **Put `{platform}` back into the template**, or keep the default template, so an image accidentally produced on a Mac becomes a separate file instead of overwriting the Linux image {e1} {e9}.
- **Freeze or mask dynamic content.** `page.clock.setFixedTime()` sets a fixed time for `Date.now()` and `new Date()` {e3}. For areas that cannot be frozen, use `mask`: the element is covered by a pink `#FF00FF` box that completely covers its bounding box {e2}. `stylePath` applies a stylesheet while taking the screenshot to hide dynamic elements, and that stylesheet pierces the Shadow DOM {e2}.
- **Capture per component.** `expect(locator).toHaveScreenshot()` also waits until two consecutive screenshots match before comparing {e8}. Small per-component images keep one padding change from turning a dozen page images red, an experience-based observation {e7}.

```ts
test('order card', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T08:00:00'));
  await page.goto('/orders/DH-1024');
  const card = page.getByRole('article', { name: 'Order DH-1024' });
  await expect(card).toHaveScreenshot('order-card.png', {
    mask: [page.getByTestId('live-eta')], // still dynamic after freezing the clock
  });
});
```

**4. Verify.** Run the whole visual suite several times in a row on CI with `--repeat-each`, the flag that runs each test N times {e4}. None of the runs may fail. Then open a PR that deliberately changes a button colour: the diff must be red exactly over the button and nowhere else. The snapshot directory must be committed and every change to it reviewed {e1}.
## Trap: the obvious fix that is wrong
**Loosening `threshold` and `maxDiffPixelRatio` until it passes.** `threshold` is the acceptable perceived colour difference of each pixel in the YIQ colour space, from 0 (strict) to 1 (lax), defaulting to 0.2 {e2}. `maxDiffPixelRatio` is the acceptable ratio of differing pixels to the total number of pixels {e2}. Raising both tells the test to ignore exactly the bugs it exists to catch: a button switched to a similar colour, a clipped line of text, an icon a few pixels off. A small component image can contain a whole clipped line of text and still stay under one tenth of its pixels, an inference not measured on real images {e7}. Loosening the thresholds also does not touch the cause: the next time someone updates on a Mac, the images drift with the fonts again.

**Letting CI update baselines on every run.** The `--update-snapshots` flag takes the values `all`, `changed`, `missing`, `none`, and using the flag without a value defaults to `changed` {e4}. Running `changed` on every CI run overwrites images that differ from the baseline instead of failing, so the test never fails on a UI change; this is an inference from the flag's definition, not tried {e7}.

**Bulk-updating without looking at the images.** Visual tests then become a ritual: wrong images get approved as the new standard, an experience-based observation {e7}.
## Trade-offs
- **Docker for every update** slows the developer loop and requires Docker on everyone's machine; the exact cost depends on the machine and has not been measured {e7}. The image tag is tied to the Playwright version, so upgrading Playwright means changing the image tag at the same time {e5}.
- **`mask` and `stylePath`** make tests stable, but the covered or hidden area is no longer checked {e2}. Only mask areas that truly cannot be frozen, and freeze time and data with the clock and test data.
- **Per-component capture** is less noisy, but misses bugs caused by components combining, such as a sticky header covering content; keep a few page images for key screens, an experience-based observation {e7}.
- **When not to use visual regression.** If the UI still changes constantly (the prototype phase), every PR ships image updates and reviewers just click approve, an experience-based observation {e7}. Visual tests also do not replace behaviour tests: the Vitest docs say a screenshot only documents the current state and cannot tell whether users can interact with the button {e10}.
## Follow-up questions
- **What happens when a new visual test without a baseline runs on CI for the first time?** The test fails with "A snapshot doesn't exist at …, writing actual." and saves the captured image as the baseline {e1}. Generate the first image in the same Docker image, look at it, and only then commit it. To write only missing images without touching existing ones, use `--update-snapshots=missing` {e4}.
- **If the page has an infinite spinner, does the "two consecutive screenshots match" step ever finish?** With `animations: "disabled"`, infinite animations are cancelled to their initial state for the capture, and finite animations are fast-forwarded to completion {e2}. If the image still does not stabilize, the assertion retries until its `timeout`, which defaults to the `expect` setting in the config {e2}.
- **How do you organize baselines when the same suite runs on Chromium, Firefox and WebKit?** Each browser and platform needs its own images because rendering and fonts differ {e1}. When the config has several projects, the project name replaces the browser name in the file name {e1}. With a custom template, keep `{projectName}` and `{platform}` {e9}.
- **The component library uses Vitest: should screenshots live there instead of in E2E?** Vitest Browser Mode has `toMatchScreenshot` for component-level visual regression {e10}. It suits a UI library because it is faster and less noisy than full-page captures, while E2E keeps a few key screens; this split is an experience-based observation {e7}.
## 60-second model answer
The tests fail for two reasons. First, the environment: rendering differs by operating system and fonts, so Playwright names images by platform, but our template dropped that, so Mac images overwrote the Linux ones {e1} {e9}. Second, the delivery time box uses the real clock. I measure with the diff images in the HTML report: red along text edges in every image means environment, red in one fixed box means dynamic data. The fix is to produce and compare baselines in one version-pinned Docker image, freeze time with the clock API, mask whatever is still dynamic, and capture per component {e1} {e3} {e5}. I would not loosen the threshold, because that makes the test ignore exactly the colour and text bugs it should catch {e2}. The trade-off is a slower local loop, and masked areas are no longer checked.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://playwright.dev/docs/test-snapshots
  ghi-chu: "Trang Visual comparisons nói render của trình duyệt có thể khác theo host OS, version, settings, hardware, power source, headless mode, và phải chạy test trong cùng môi trường đã sinh baseline. Lần đầu chạy báo \"A snapshot doesn't exist at ..., writing actual.\" và lưu ảnh. Tên ảnh chứa tên trình duyệt và nền tảng (chromium-darwin), có nhiều project thì dùng tên project. threshold mặc định 0.2, maxDiffPixels mặc định không đặt, có stylePath, cờ --update-snapshots, và nên commit thư mục snapshot rồi review mọi thay đổi."
- id: e2
  loai: nguon
  url: https://playwright.dev/docs/api/class-pageassertions
  ghi-chu: "Mục toHaveScreenshot nói hàm chờ tới khi hai ảnh liên tiếp giống nhau rồi so ảnh cuối với expectation. animations mặc định disabled (hữu hạn tua tới cuối, vô hạn đưa về trạng thái đầu), caret mặc định hide, fullPage mặc định false, mask phủ hộp hồng #FF00FF, maxDiffPixelRatio là tỉ lệ pixel khác trên tổng, stylePath xuyên Shadow DOM, threshold là độ lệch màu trong không gian YIQ từ 0 (strict) tới 1 (lax) mặc định 0.2, timeout mặc định lấy từ TestConfig.expect."
- id: e3
  loai: nguon
  url: https://playwright.dev/docs/clock
  ghi-chu: "Trang Clock nói setFixedTime đặt thời gian cố định cho Date.now() và new Date()."
- id: e4
  loai: nguon
  url: https://playwright.dev/docs/test-cli
  ghi-chu: "Trang Command line mô tả --update-snapshots nhận all, changed, missing, none, default; không cờ thì là default, có cờ mà không giá trị thì là changed. --repeat-each chạy mỗi test N lần."
- id: e5
  loai: nguon
  url: https://playwright.dev/docs/docker
  ghi-chu: "Trang Docker đưa image mcr.microsoft.com/playwright:v1.66.0-noble (tag chứa phiên bản Playwright) và ghi chú nên luôn ghim image vào một phiên bản cụ thể nếu có thể."
- id: e6
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e7
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và suy luận về cách đọc ảnh diff, độ nhạy khi nới ngưỡng, hậu quả của việc tự cập nhật baseline trên CI, chi phí Docker ở máy dev và cách chia ảnh giữa component với trang. Chưa có repro hay số đo.
- id: e8
  loai: nguon
  url: https://playwright.dev/docs/api/class-locatorassertions
  ghi-chu: "Mục toHaveScreenshot của LocatorAssertions nói hàm chờ tới khi hai ảnh chụp locator liên tiếp giống nhau rồi so ảnh cuối với expectation."
- id: e9
  loai: nguon
  url: https://playwright.dev/docs/api/class-testconfig
  ghi-chu: "Mục snapshotPathTemplate nói template điều khiển vị trí ảnh của toHaveScreenshot, liệt kê token {platform} (giá trị process.platform) và {projectName}, có ví dụ template '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}' không chứa nền tảng."
- id: e10
  loai: nguon
  url: https://vitest.dev/guide/browser/visual-regression-testing
  ghi-chu: "Trang Visual Regression Testing của Vitest giới thiệu toMatchScreenshot trong Browser Mode, nói toMatchScreenshot không thay được assertion thật vì ảnh chỉ ghi lại trạng thái hiện tại và không cho biết người dùng tương tác được với nút hay không, và nói Docker containers, CI-only visual testing workflows hoặc cloud services được khuyên mạnh vì render không tất định giữa các môi trường."
:::
