---
id: react-15
mang: react
tang: sau
tags: [react, suspense, use-transition, use-deferred-value, pagination]
lien-quan: [react-13, react-16, react-17]
cap-nhat: 2026-12-07
---

:::vi
# Bấm trang kế tiếp thì cả bảng biến thành spinner: vì sao Suspense quay về fallback và cách giữ nội dung cũ
## Tình huống
Giả sử trang Đơn hàng hiển thị một bảng 50 dòng. Bảng đọc dữ liệu bằng `use(getOrders(page))`, promise được cache theo số trang, và cả khu vực gồm thanh công cụ, bảng, nút phân trang được bọc trong một `<Suspense fallback={<Spinner />}>`. Nút "Trang sau" gọi `setPage(page + 1)`.

Đề bài cho thêm: API trả một trang trong khoảng 400–900 ms {e10}. Mỗi lần bấm "Trang sau", toàn bộ bảng và thanh phân trang biến mất, spinner hiện ra, rồi bảng mới mới hiện, và người dùng mất vị trí cuộn lẫn nút vừa bấm {e10}.
## Câu hỏi
Vì sao một [[Suspense boundary]] đã hiện bảng lại quay về [[Fallback]] khi chuyển trang, bạn đo và sửa thế nào để giữ bảng cũ trong lúc tải trang mới, và khi nào thì hiện fallback mới là đúng?
## Sơ đồ
React quyết định ẩn bảng hay giữ bảng cũ dựa trên loại cập nhật và việc boundary đã hiện nội dung hay chưa:

```mermaid
flowchart TD
  A["Bấm Trang sau: setPage(2)"] --> B{"Bảng suspend vì trang 2 chưa có?"}
  B -->|"Không, promise đã có trong cache"| C["Hiện trang 2 ngay"]
  B -->|Có| D{"Cập nhật là Transition?"}
  D -->|"Không, cập nhật khẩn"| F["Boundary gần nhất ẩn bảng, hiện fallback"]
  D -->|Có| G{"Boundary đã hiện nội dung từ trước?"}
  G -->|Có| H["Giữ bảng cũ, isPending bật"]
  G -->|"Không, boundary mới vì key đổi"| F
  H --> I["Trang 2 về, hiện bảng mới"]
  F --> I
```
## Cách xử lý
**1. Đo: xác nhận đây là fallback của Suspense và cập nhật nào gây ra nó.** Ghi một bản trace trong Performance panel của Chrome rồi bấm "Trang sau". React Performance tracks hiện ngay trên timeline đó, track Scheduler chia việc thành Blocking (cập nhật đồng bộ, có thể do tương tác của người dùng) và Transition (việc không chặn, thường khởi tạo bằng `startTransition`), còn track Suspense ghi việc hiện fallback hay hiện nội dung {e9}. Nếu lần bấm nằm ở Blocking và track Suspense có fallback, giả thuyết đúng hướng. Cũng phải chắc spinner đến từ Suspense chứ không từ một biến `isLoading`: Suspense không phát hiện được dữ liệu fetch trong Effect hay event handler, về phía dữ liệu, nó chỉ được kích hoạt khi component đọc promise bằng `use`, trực tiếp hoặc qua framework hỗ trợ Suspense {e12}.

**2. Khoanh vùng.** Tài liệu của Suspense nói rõ: nếu boundary đang hiện nội dung mà cây con suspend lại, fallback sẽ hiện lại, trừ khi cập nhật gây ra nó đến từ `startTransition` hoặc `useDeferredValue` {e2}. React chỉ ngăn fallback không mong muốn ở cập nhật không khẩn, và không trì hoãn render của một [[Urgent update]] {e1}. Vậy cần tìm ba chỗ: `setPage` có nằm trong `startTransition` không, boundary có `key` đổi theo trang không, và `setPage` có nằm sau một `await` không. Trace giúp tách các nguyên nhân: track Transition chỉ chứa việc được đánh dấu là Transition {e9}. Nếu lần cập nhật gây fallback không nằm ở track Transition thì nó chưa được đánh dấu là Transition, do thiếu `startTransition` hoặc do `setPage` nằm sau `await` {e7}. Nếu lần bấm đã nằm ở track Transition mà track Suspense vẫn ghi fallback cho bảng thì nghi boundary mới do `key` đổi, vì boundary mới không được Transition chờ {e3}. Repro đi kèm render bảng thật bằng React 19 và cho thấy cả ba trường hợp đều thay bảng bằng fallback trong lúc trang 2 chưa về {e8}.

**3. Sửa bằng [[Transition]].** Bọc cập nhật trong `startTransition` lấy từ `useTransition`. Trong một Transition, React đợi tới khi đủ dữ liệu để không phải hiện fallback không mong muốn {e1}. Thay `startTransition` bằng `useTransition` để có `isPending` làm chỉ báo đang tải {e5}.

```js
const [isPending, startTransition] = useTransition();
function handleNextPage() {
  startTransition(() => {
    setPage(page + 1); // nếu trang mới suspend, giữ bảng đang hiện
  });
}
// <div style={{ opacity: isPending ? 0.6 : 1 }}><OrdersTable page={page} /></div>
```

Repro cho thấy với cách này bảng trang 1 vẫn hiện, không có fallback, chỉ báo bật, rồi trang 2 thay vào khi dữ liệu về {e8}. Ba trường hợp đi kèm:

- `page` nằm trên URL và do router đổi: router hỗ trợ Suspense được kỳ vọng tự bọc cập nhật điều hướng trong Transition {e7}. Khi đó hãy kiểm API điều hướng của router thay vì tự bọc.
- Có `await` trước `setPage` trong `startTransition`: cập nhật state sau `await` không được đánh dấu là Transition, phải bọc lại trong một `startTransition` nữa {e7}. Repro có cả bản sai lẫn bản bọc lại {e8}.
- Bạn không giữ chỗ gọi `setPage` (giá trị đến từ prop): dùng `useDeferredValue(page)` cho bảng, giá trị trì hoãn giữ giá trị cũ cho tới khi dữ liệu về, và so `page !== deferredPage` để làm mờ bảng {e6}.

Cũng đặt lại boundary: bọc riêng bảng, để thanh công cụ và phân trang nằm ngoài, vì một boundary chỉ ẩn phần nằm trong nó và React thay fallback của nó khi phần đó sẵn sàng {e3}.

**4. Kiểm lại.** Ghi lại trace: lần bấm giờ phải nằm ở track Transition và track Suspense không còn fallback cho bảng {e9}. Giữ repro như một test hồi quy: nó kiểm sáu cách chuyển trang và thoát 1 nếu biến thể `startTransition` lại hiện fallback {e8}.
## Bẫy: cách sửa hiển nhiên mà sai
**Thêm `key={page}` cho boundary hoặc cho bảng "để reset cho sạch".** `key` reset boundary nên fallback hiện thay cho nội dung trước, đúng như ví dụ đổi hồ sơ người dùng của react.dev {e4}. Boundary mới không được Transition chờ, vì boundary mới render luôn hiện fallback ngay {e3}. Repro cho thấy `startTransition` cộng `key={page}` vẫn thay bảng bằng fallback {e8}. Đây là lỗi hay gặp vì `key` thường được dùng để reset state theo trang, nhưng đây là nhận định kinh nghiệm {e11}.

**Bọc `startTransition` nhưng `setPage` nằm sau `await`.** Ví dụ `startTransition(async () => { await saveFilter(); setPage(2); })`. Tưởng đã có Transition, nhưng cập nhật sau `await` không còn được đánh dấu là Transition {e7}. Repro cho thấy bản này vẫn hiện fallback, còn bản bọc lại `setPage` trong `startTransition` thì giữ bảng {e8}.

**Bỏ Suspense, quay về `useEffect` cộng `isLoading` tự giữ dữ liệu cũ.** Cách này giấu được spinner nhưng bỏ mất cơ chế của Suspense, vì Suspense không phát hiện dữ liệu fetch trong Effect {e12}. Bạn lại phải tự lo race condition và cache mà Suspense với lớp cache promise đang làm hộ {e11}.
## Đánh đổi
- **Transition giữ cả lần cập nhật.** Mọi thứ đọc `page` đều giữ giá trị cũ cho tới khi trang mới sẵn sàng: repro cho thấy nhãn "Trang 1" vẫn hiện trong lúc tải {e8}. Không có `isPending`, nút bấm trông như không phản hồi, nên chỉ báo là bắt buộc {e5}. Để chỉ báo không nhấp nháy khi trang về rất nhanh, react.dev gợi ý thêm CSS transition để trì hoãn việc làm mờ {e15}. Nếu số trang phải đổi ngay, dùng `useDeferredValue`: repro cho thấy nhãn đổi thành "Trang 2" ngay trong khi bảng vẫn là trang 1 {e8}.
- **Khi nào nên hiện fallback.** Khi chuyển sang nội dung khác hẳn (bảng của một khách hàng khác), hiện bảng cũ dễ gây hiểu nhầm, và react.dev khuyên khi đó cho boundary hiện fallback bằng `key` {e4}. Phân trang của cùng một bảng thì giữ nội dung cũ.
- **Transition không dùng cho ô nhập.** Cập nhật Transition không điều khiển được text input {e7}. Ô lọc hay tìm kiếm trên bảng thì để state của ô là cập nhật khẩn và đưa `useDeferredValue` vào phần kết quả {e6}.
- **Request cũ không bị hủy.** Repro bấm liên tiếp trang 2 rồi trang 3: request trang 2 vẫn được gửi, chỉ không được hiện {e8}. Muốn hủy thì phải làm ở lớp tạo promise, đây là nhận định kinh nghiệm {e11}. react.dev khuyên dùng giải pháp fetch của framework thay cho cache tự viết {e13}.
- **Prefetch trang kế tiếp.** Vì promise được cache, dữ liệu có thể đã sẵn khi người dùng bấm {e13}. Cái giá là tải cả những trang người dùng không mở, nên chỉ đáng khi xác suất bấm cao {e14}.
## Câu đào sâu
- **Vì sao React không mặc định giữ nội dung cũ?** React chỉ ngăn fallback không mong muốn ở cập nhật không khẩn, không trì hoãn render của cập nhật khẩn, và bạn phải tự chọn bằng `startTransition` hoặc `useDeferredValue` {e1}.
- **Người dùng bấm trang 2 rồi trang 3 khi chưa trang nào về?** Cập nhật Transition bị ngắt bởi cập nhật state khác {e7}. Repro cho thấy bảng giữ trang 1, trang 3 hiện khi về, và trang 2 về sau không ghi đè {e8}.
- **Trong bảng có một boundary con mới, ví dụ cột chi tiết, Transition có chờ nó không?** Không, Transition chỉ chờ đủ để không ẩn nội dung đã hiện, còn boundary mới vẫn hiện fallback ngay {e3}.
- **Bảng có `useLayoutEffect` đo kích thước hoặc giữ vị trí cuộn thì sao khi bị ẩn?** Khi phải ẩn nội dung đã hiện, React dọn layout Effect của cây đó và chạy lại khi nội dung hiện lại {e2}. Repro xác nhận layout Effect của trang 1 bị dọn khi fallback hiện, và không bị dọn khi dùng Transition {e8}.
- **Quay lại trang 1 đã xem có hiện spinner không?** Không, nếu promise được cache: component đọc giá trị đồng bộ thay vì hiện fallback lần nữa {e13}. Repro quay lại trang 1 bằng cập nhật khẩn và không có fallback {e8}.
- **Giả sử phần lớn trang về trong 50 ms {e10}, nên bảng mờ rồi sáng lại liên tục, xử lý thế nào mà không bỏ chỉ báo cho các lần chậm?** Thêm CSS transition có độ trễ cho opacity, để việc làm mờ chỉ hiện khi chờ đủ lâu, như react.dev gợi ý {e15}.
- **Trang 2 trả lỗi thì sao?** Khi promise bị reject, fallback của Error Boundary gần nhất được hiện {e16}. Vì vậy cần một Error Boundary quanh bảng, nằm cạnh Suspense boundary, để lỗi không làm mất cả trang {e11}.
## Trả lời mẫu 60 giây
Bảng biến mất vì lần chuyển trang là cập nhật khẩn: bảng suspend để chờ dữ liệu trang mới, và Suspense boundary gần nhất, dù đã hiện nội dung, quay về fallback {e1}. React Performance tracks trong Performance panel xác nhận điều đó: lần bấm nằm ở track Blocking và track Suspense có fallback {e9}. Cách sửa là bọc setPage trong startTransition, React giữ bảng cũ và cho tôi isPending để làm mờ bảng {e5}. Có hai bẫy làm spinner quay lại: key đổi theo trang tạo boundary mới, và setState sau await không còn là Transition {e8}. Fallback chỉ đúng với nội dung khác hẳn, như bảng của khách hàng khác, khi đó tôi reset boundary bằng key {e4}. Đánh đổi là cả lần cập nhật phải chờ, nên nếu số trang phải đổi ngay thì tôi dùng useDeferredValue {e6}.
:::

:::en
# Clicking the next page turns the whole table into a spinner: why Suspense falls back and how to keep the old content
## Scenario
Suppose an Orders page shows a 50-row table. The table reads data with `use(getOrders(page))`, the promise is cached per page number, and the whole area, toolbar, table and pagination buttons, is wrapped in one `<Suspense fallback={<Spinner />}>`. The "Next page" button calls `setPage(page + 1)`.

The problem statement adds: the API returns a page in about 400–900 ms {e10}. Every time "Next page" is clicked, the entire table and pagination bar disappear, a spinner shows, then the new table appears, and the user loses both the scroll position and the button they just clicked {e10}.
## Question
Why does a [[Suspense boundary]] that already shows the table go back to its [[Fallback]] on a page change, how do you measure and fix it so the old table stays while the new page loads, and when is showing the fallback actually right?
## Diagram
React decides whether to hide the table or keep the old one based on the kind of update and on whether the boundary has already shown content:

```mermaid
flowchart TD
  A["Click Next page: setPage(2)"] --> B{"Does the table suspend because page 2 is missing?"}
  B -->|"No, the promise is already cached"| C["Show page 2 immediately"]
  B -->|Yes| D{"Is the update a Transition?"}
  D -->|"No, urgent update"| F["Nearest boundary hides the table, shows the fallback"]
  D -->|Yes| G{"Has the boundary already shown content?"}
  G -->|Yes| H["Keep the old table, isPending is on"]
  G -->|"No, new boundary because the key changed"| F
  H --> I["Page 2 arrives, show the new table"]
  F --> I
```
## How to approach it
**1. Measure: confirm this is a Suspense fallback and find the update that causes it.** Record a trace in Chrome's Performance panel and click "Next page". React Performance tracks appear on that same timeline: the Scheduler track splits work into Blocking (synchronous updates, which could have been initiated by user interactions) and Transition (non-blocking work, usually initiated via `startTransition`), and the Suspense track records showing fallbacks or revealing content {e9}. If the click lands in Blocking and the Suspense track shows a fallback, the hypothesis is on track. Also make sure the spinner comes from Suspense and not from an `isLoading` variable: Suspense does not detect data fetched inside an Effect or event handler, for data, it is only activated when a component reads a promise with `use`, directly or through a Suspense-enabled framework {e12}.

**2. Narrow it down.** The Suspense docs say it plainly: if the boundary was displaying content and the tree suspends again, the fallback is shown again unless the update causing it came from `startTransition` or `useDeferredValue` {e2}. React only prevents unwanted fallbacks during non-urgent updates and will not delay the render of an [[Urgent update]] {e1}. So look in three places: whether `setPage` is inside `startTransition`, whether the boundary has a `key` that changes per page, and whether `setPage` comes after an `await`. The trace separates these causes: the Transition track only contains work marked as a Transition {e9}. If the update that causes the fallback is not in the Transition track, it was not marked as a Transition, either because `startTransition` is missing or because `setPage` comes after an `await` {e7}. If the click is already in the Transition track and the Suspense track still records a fallback for the table, suspect a new boundary caused by a changing `key`, because the Transition does not wait for a new boundary {e3}. The accompanying repro renders a real table with React 19 and shows that all three cases replace the table with the fallback while page 2 is still loading {e8}.

**3. Fix it with a [[Transition]].** Wrap the update in `startTransition` from `useTransition`. During a Transition, React waits until enough data has loaded to avoid showing an unwanted fallback {e1}. Use `useTransition` instead of plain `startTransition` to get `isPending` as a loading indicator {e5}.

```js
const [isPending, startTransition] = useTransition();
function handleNextPage() {
  startTransition(() => {
    setPage(page + 1); // if the new page suspends, keep the table that is showing
  });
}
// <div style={{ opacity: isPending ? 0.6 : 1 }}><OrdersTable page={page} /></div>
```

The repro shows that with this change the page 1 table stays visible, no fallback appears, the indicator turns on, and page 2 replaces it when the data arrives {e8}. Three related cases:

- `page` lives in the URL and the router changes it: Suspense-enabled routers are expected to wrap navigation updates in Transitions by default {e7}. In that case check the router's navigation API instead of wrapping it yourself.
- There is an `await` before `setPage` inside `startTransition`: state updates after the `await` are not marked as Transitions and must be wrapped in another `startTransition` {e7}. The repro has both the broken version and the re-wrapped one {e8}.
- You do not own the `setPage` call (the value comes from a prop): use `useDeferredValue(page)` for the table, the deferred value keeps its previous value until the data has loaded, and compare `page !== deferredPage` to dim the table {e6}.

Also move the boundary: wrap only the table and leave the toolbar and pagination outside it, because a boundary only hides what is inside it and React replaces its fallback when that part is ready {e3}.

**4. Verify.** Record the trace again: the click must now land in the Transition track and the Suspense track must no longer show a fallback for the table {e9}. Keep the repro as a regression test: it checks six ways of changing page and exits with 1 if the `startTransition` variant shows the fallback again {e8}.
## Trap: the obvious fix that is wrong
**Adding `key={page}` to the boundary or the table "to reset it cleanly".** A `key` resets the boundary so the fallback shows instead of the previous content, exactly like react.dev's example of switching user profiles {e4}. The Transition does not wait for a new boundary, because newly rendered boundaries still show their fallback immediately {e3}. The repro shows that `startTransition` plus `key={page}` still replaces the table with the fallback {e8}. This is a common mistake because `key` is often used to reset state per page, but that is an experience-based judgement {e11}.

**Wrapping in `startTransition` but calling `setPage` after an `await`.** For example `startTransition(async () => { await saveFilter(); setPage(2); })`. It looks like a Transition, but the update after the `await` is no longer marked as a Transition {e7}. The repro shows this version still shows the fallback, while the version that re-wraps `setPage` in `startTransition` keeps the table {e8}.

**Dropping Suspense and going back to `useEffect` plus `isLoading` that keeps the old data by hand.** This hides the spinner but throws away the Suspense mechanism, because Suspense does not detect data fetched inside an Effect {e12}. You are back to handling race conditions and caching yourself, which Suspense and the promise cache layer were doing for you {e11}.
## Trade-offs
- **A Transition holds the whole update.** Everything that reads `page` keeps the old value until the new page is ready: the repro shows the "Trang 1" (page 1) label still displayed while loading {e8}. Without `isPending` the button looks unresponsive, so an indicator is mandatory {e5}. To keep the indicator from flickering when a page arrives very quickly, react.dev suggests adding a CSS transition that delays the dimming {e15}. If the page number must change immediately, use `useDeferredValue`: the repro shows the label switching to "Trang 2" (page 2) right away while the table is still page 1 {e8}.
- **When the fallback is right.** When switching to genuinely different content (another customer's table), showing the old table is misleading, and react.dev recommends letting the boundary show the fallback with a `key` {e4}. Paginating the same table should keep the old content.
- **Transitions are not for inputs.** Transition updates can't be used to control text inputs {e7}. For a filter or search box on the table, keep the input state as an urgent update and put `useDeferredValue` on the results {e6}.
- **The old request is not cancelled.** The repro clicks page 2 and then page 3: the page 2 request is still sent, it is just never shown {e8}. Cancelling has to happen in the layer that creates the promise, which is an experience-based judgement {e11}. react.dev recommends a framework's data fetching solution over a hand-written cache {e13}.
- **Prefetching the next page.** Because the promise is cached, the data may already be available when the user clicks {e13}. The cost is loading pages the user never opens, so it only pays off when a click is likely {e14}.
## Follow-up questions
- **Why doesn't React keep the old content by default?** React only prevents unwanted fallbacks during non-urgent updates, does not delay the render of an urgent update, and you must opt in with `startTransition` or `useDeferredValue` {e1}.
- **The user clicks page 2 and then page 3 before either has loaded?** A Transition update is interrupted by other state updates {e7}. The repro shows the table keeping page 1, page 3 appearing when it arrives, and page 2 arriving later without overwriting it {e8}.
- **There is a new nested boundary inside the table, say a details column. Does the Transition wait for it?** No, a Transition only waits long enough to avoid hiding already revealed content, and a new boundary still shows its fallback immediately {e3}.
- **The table has a `useLayoutEffect` that measures size or keeps the scroll position. What happens when it is hidden?** When React has to hide already visible content, it cleans up the layout Effects in that tree and fires them again when the content is shown again {e2}. The repro confirms the page 1 layout Effect is cleaned up when the fallback shows, and not cleaned up with a Transition {e8}.
- **Does going back to page 1, already seen, show the spinner?** No, if the promise is cached: the component reads the value synchronously instead of showing the fallback again {e13}. The repro goes back to page 1 with an urgent update and there is no fallback {e8}.
- **Suppose most pages arrive within 50 ms {e10}, so the table keeps dimming and brightening, how do you handle that without dropping the indicator for slow loads?** Add a CSS transition with a delay on the opacity, so the dimming only shows after a long enough wait, as react.dev suggests {e15}.
- **What if page 2 returns an error?** When the promise is rejected, the fallback of the nearest Error Boundary is displayed {e16}. So put an Error Boundary around the table, next to the Suspense boundary, so an error does not take down the whole page {e11}.
## 60-second model answer
The table disappears because the page change is an urgent update: the table suspends waiting for the new page's data, and the nearest Suspense boundary, even though it already shows content, falls back to the spinner {e1}. React Performance tracks in the Performance panel confirm it: the click lands in the Blocking track and the Suspense track shows a fallback {e9}. The fix is to wrap setPage in startTransition, so React keeps the old table and gives me isPending to dim it {e5}. Two traps bring the spinner back: a per-page key creates a new boundary, and a setState after an await is no longer a Transition {e8}. The fallback is right only for genuinely different content, like another customer's table, where I reset the boundary with a key {e4}. The trade-off is that the whole update waits, so if the page number must change instantly, I use useDeferredValue {e6}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/Suspense
  ghi-chu: Mục Troubleshooting "How do I prevent the UI from being replaced by a fallback during an update?" viết rằng thay UI đang hiện bằng fallback gây trải nghiệm giật, việc này xảy ra khi một cập nhật làm component suspend mà boundary gần nhất đang hiện nội dung, rằng trong Transition React đợi đủ dữ liệu để không hiện fallback không mong muốn, và rằng React chỉ ngăn fallback ở cập nhật không khẩn, không trì hoãn render do cập nhật khẩn, phải tự chọn bằng startTransition hoặc useDeferredValue.
- id: e2
  loai: nguon
  url: https://react.dev/reference/react/Suspense
  ghi-chu: Mục Caveats viết rằng nếu Suspense đang hiện nội dung mà cây con suspend lại thì fallback hiện lại trừ khi cập nhật đến từ startTransition hoặc useDeferredValue, và rằng khi phải ẩn nội dung đã hiện React dọn layout Effects trong cây đó, rồi chạy lại khi nội dung sẵn sàng hiện lại.
- id: e3
  loai: nguon
  url: https://react.dev/reference/react/Suspense
  ghi-chu: Mục "Revealing nested content as it loads" nói mỗi boundary có fallback riêng, được thay khi nội dung của nó sẵn sàng. Mục "Preventing already revealed content from hiding" nói Transition chỉ đợi đủ để không ẩn nội dung đã hiện, còn boundary mới render vẫn hiện fallback ngay, boundary lồng mới không được Transition chờ.
- id: e4
  loai: nguon
  url: https://react.dev/reference/react/Suspense
  ghi-chu: Mục "Resetting Suspense boundaries on navigation" nói khi chuyển sang nội dung khác (hồ sơ người dùng khác) thì nên cho boundary hiện fallback thay cho nội dung trước, dùng key để reset boundary, key đặt trên boundary hoặc component phía trên.
- id: e5
  loai: nguon
  url: https://react.dev/reference/react/Suspense
  ghi-chu: Mục "Indicating that a Transition is happening" nói có thể thay startTransition bằng useTransition để có giá trị boolean isPending làm chỉ báo.
- id: e6
  loai: nguon
  url: https://react.dev/reference/react/Suspense
  ghi-chu: Mục "Showing stale content while fresh content is loading" dùng useDeferredValue, viết rằng deferredQuery giữ giá trị cũ cho tới khi dữ liệu về, so query với deferredQuery để làm mờ danh sách cũ, và rằng cả giá trị trì hoãn lẫn Transition đều tránh được fallback để dùng chỉ báo tại chỗ.
- id: e7
  loai: nguon
  url: https://react.dev/reference/react/useTransition
  ghi-chu: Tài liệu useTransition viết rằng cập nhật state sau await trong startTransition không được đánh dấu là Transition và phải bọc thêm startTransition, rằng cập nhật Transition không dùng để điều khiển text input, rằng cập nhật Transition bị ngắt bởi cập nhật state khác, và rằng router hỗ trợ Suspense được kỳ vọng tự bọc cập nhật điều hướng trong Transition.
- id: e8
  loai: chay
  repro: repro/react-15/
- id: e9
  loai: nguon
  url: https://react.dev/reference/dev-tools/react-performance-tracks
  ghi-chu: React Performance tracks hiện trên timeline của Performance panel. Track Scheduler có Blocking (cập nhật đồng bộ, có thể do tương tác của người dùng) và Transition (việc không chặn, thường khởi tạo bằng startTransition), track Suspense ghi việc liên quan tới Suspense boundary như hiện fallback hay hiện nội dung.
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách sửa hay gặp, chưa có nguồn thống kê. Việc các cách sửa này sai hoặc chưa đủ thì đã dẫn nguồn và repro ở các câu bên cạnh.
- id: e12
  loai: nguon
  url: https://react.dev/reference/react/Suspense
  ghi-chu: Trang viết rằng Suspense không phát hiện dữ liệu fetch trong Effect hay event handler, chỉ các nguồn hỗ trợ Suspense mới kích hoạt nó (đọc promise bằng use, dữ liệu từ Server Components, framework hỗ trợ Suspense), và framework hỗ trợ Suspense giữ cache promise rồi gọi use để suspend.
- id: e13
  loai: nguon
  url: https://react.dev/reference/react/use
  ghi-chu: Tài liệu use viết rằng promise phải được cache để cùng một instance được dùng lại qua các lần render, rằng với promise đã cache component đọc giá trị đồng bộ thay vì hiện lại fallback, rằng vì promise được cache nên dữ liệu có thể đã sẵn khi người dùng bấm, và rằng trong thực tế nên ưu tiên giải pháp fetch của framework thay cho cache tự viết.
- id: e14
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về chi phí prefetch, chưa đo.
- id: e15
  loai: nguon
  url: https://react.dev/reference/react/useDeferredValue
  ghi-chu: Mục "Indicating that the content is stale" viết rằng có thể thêm CSS transition để trì hoãn việc làm mờ danh sách cũ cho cảm giác từ từ (You can also add a CSS transition to delay dimming so that it feels gradual).
- id: e16
  loai: nguon
  url: https://react.dev/reference/react/use
  ghi-chu: Tài liệu use viết rằng nếu promise bị reject thì fallback của Error Boundary gần nhất được hiện (If the Promise is rejected, the fallback of the nearest Error Boundary will be displayed).
:::
