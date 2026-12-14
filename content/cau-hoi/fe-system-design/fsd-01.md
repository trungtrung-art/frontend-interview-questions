---
id: fsd-01
mang: fe-system-design
tang: sau
tags: [news-feed, infinite-scroll, cursor-pagination, intersection-observer, aria-feed]
lien-quan: [web-08, web-09, react-25]
cap-nhat: 2026-12-14
---

:::vi
# Thiết kế news feed cuộn vô tận: bài trùng khi có bài mới, chèn bài mới làm mất chỗ đang đọc, và feed cho người dùng trình đọc màn hình
## Tình huống
Đề bài: thiết kế phía frontend cho news feed của một mạng xã hội. Bản hiện tại tải trang bằng `GET /feed?offset=40&limit=20`, mỗi lần người dùng cuộn chạm đáy thì tải thêm 20 bài. Dữ liệu RUM cho thấy khoảng 4% phiên có ít nhất một bài hiện hai lần trong feed, và đa số người dùng ở trên điện thoại tầm trung {e7}.

Product muốn thêm một tính năng: cứ 30 giây kiểm tra bài mới một lần, có bài mới thì chèn ngay lên đầu feed để "luôn tươi" {e7}. Team cũng nhận phản hồi rằng người dùng trình đọc màn hình không biết feed đang tải thêm hay đã hết.
## Câu hỏi
Bạn thiết kế lớp dữ liệu, cách phân trang, cách xử lý bài mới và a11y cho feed này thế nào? Vì sao bài bị trùng, và vì sao chèn bài mới ngay lên đầu là ý tưởng tồi?
## Sơ đồ
Phân trang offset neo theo vị trí, nên khi có bài mới chèn lên đầu thì trang sau trả lại bài đã thấy {e8}:

```mermaid
flowchart LR
  P1["Trang 1: offset 0, bài 1 đến 20"] --> N["3 bài mới được đăng"]
  N --> P2["Trang 2: offset 20"]
  P2 --> D["Nhận lại bài 18, 19, 20: trùng"]
  P1 --> C["Cursor: after bằng mã bài 20"]
  C --> C2["Trang 2: bài 21 đến 40, không trùng"]
```

Luồng tải trang và báo bài mới:

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant L as FeedList
  participant C as Cache infinite query
  participant A as API
  U->>L: cuộn gần đáy, sentinel giao vùng rootMargin
  L->>C: fetchNextPage
  C->>A: GET feed after cursor cuối
  A-->>C: 20 bài và nextCursor
  C-->>L: nối trang mới, aria-busy về false
  A-->>C: SSE báo có 5 bài mới
  C-->>L: hiện banner, không chèn vào danh sách
  U->>L: bấm banner
  L->>C: tải trang đầu mới, chèn lên đầu, cuộn lên
```
## Cách xử lý
**1. Làm rõ yêu cầu.** Trước khi vẽ, chốt vài điều: feed có cá nhân hóa không (có, nên trang đầu không cache chung ở CDN), người dùng có cần nhảy tới "trang 50" không (không, feed là để lướt), quay lại từ trang chi tiết có phải về đúng chỗ không (có), và mức a11y mong muốn. Đây là các câu hỏi rút từ kinh nghiệm phỏng vấn, không phải danh sách chuẩn {e9}. Ghi chúng lên bảng để mỗi quyết định sau trỏ ngược về một dòng.

**2. Phương án phân trang.** Có hai họ. *Offset* (`?offset=40`) neo vào vị trí trong danh sách: nếu giữa hai lần tải có 3 bài mới chèn lên đầu, mọi bài bị đẩy xuống 3 vị trí và trang 2 trả lại 3 bài cuối của trang 1; nếu có bài bị xóa thì ngược lại, có bài bị bỏ sót {e8}. Đó đúng là triệu chứng 4% phiên thấy bài trùng {e7}. *[[Cursor pagination]]* neo vào phần tử: client gửi lại cursor của bài cuối đã thấy, server trả các bài đứng sau nó. Đặc tả Connections của Relay mô tả cursor là một chuỗi mờ (opaque) mà client chỉ việc truyền lại vào tham số `after` để lấy các phần tử sau cạnh đó {e2}. Client không được tự giải mã hay tự ghép cursor, vì kết quả của trường cursor phải được coi là mờ với client {e2}.

**3. Quyết định về dữ liệu.** Chọn cursor. Ở client, giữ một infinite query theo key `["feed", userId]`, mỗi trang gồm danh sách bài và `nextCursor`. Với TanStack Query, `getNextPageParam` trả `null` hoặc `undefined` thì `hasNextPage` là `false`, đó là tín hiệu "đã hết feed" {e4}. Một chi tiết hay bị hỏi: khi infinite query bị coi là cũ và phải tải lại, các trang được tải lại **tuần tự từ trang đầu**, để không dùng cursor cũ rồi nhận bài trùng hay bỏ sót bài {e4}. Vì vậy phải giới hạn số trang giữ trong bộ nhớ bằng `maxPages`: tài liệu nêu đúng hai lý do là bộ nhớ khi người dùng tải rất nhiều trang và lượng mạng khi phải tải lại tuần tự hàng chục trang {e4}.

**4. Quyết định về tải trang tiếp.** Đặt một phần tử canh ở cuối danh sách và quan sát bằng `IntersectionObserver`; MDN liệt kê "infinite scrolling" là một trường hợp dùng chính của API này {e1}. Đặt `rootMargin` dương để bắt đầu tải trước khi người dùng chạm đáy, vì giá trị dương nới rộng hình chữ nhật cắt của root, cho phần tử "giao" trước khi thực sự hiện {e1}. Nếu feed nằm trong một container cuộn riêng thì `root` của observer phải là container đó; đây là nhận định từ kinh nghiệm {e9}.

**5. Quyết định về bài mới: banner, không chèn tự động.** Chèn bài lên đầu khi người dùng đang đọc là một layout shift không do họ gây ra. web.dev mô tả layout shift bất ngờ làm người dùng mất chỗ đang đọc khi chữ đột ngột dịch đi, hoặc bấm nhầm link hay nút {e5}. Thay vào đó hiện banner "Có 5 bài mới". Người dùng bấm thì mới chèn và cuộn lên: layout shift xảy ra trong vòng 500 mili giây sau thao tác của người dùng được đánh dấu `hadRecentInput` để loại khỏi CLS {e5}. Kênh báo bài mới chỉ cần một chiều từ server xuống, nên SSE là đủ; MDN nói SSE là một chiều, phù hợp khi client không cần gửi dữ liệu lên server dưới dạng tin nhắn {e6}. Polling thưa cũng được nếu hạ tầng chưa hỗ trợ kết nối giữ lâu {e9}.

**6. Quyết định về a11y.** Dùng pattern feed của APG: container `role="feed"`, mỗi bài là `article` có `aria-posinset` là vị trí của bài trong feed {e3}. `aria-setsize` là tổng số bài đã tải hoặc tổng của cả feed, và là `-1` nếu chưa biết tổng {e3}. Trong lúc thêm bài, đặt `aria-busy="true"` trên feed. APG nhấn mạnh việc trả `aria-busy` về `false` khi xong là cực kỳ quan trọng, nếu không một số người dùng công nghệ hỗ trợ có thể không thấy thay đổi {e3}. Đó chính là phản hồi "không biết feed đang tải hay đã hết".

**7. Kiểm chứng.** Gửi lên RUM số id bài trùng trong danh sách đã render: sau khi đổi sang cursor, chỉ số này phải về 0. Theo dõi CLS của trang feed trước và sau khi bỏ chèn tự động. Kiểm bằng trình đọc màn hình: nghe được bài mới sau khi tải thêm, và Page Down chuyển sang bài kế tiếp như APG gợi ý {e3}. Các phép đo này là đề xuất thiết kế, chưa chạy trên hệ thống thật {e9}.
## Bẫy: cách sửa hiển nhiên mà sai
**Lọc trùng ở client rồi giữ offset.** Lọc theo id che được bài trùng, nhưng không cứu được trường hợp ngược lại: có bài bị xóa giữa hai lần tải thì offset nhảy qua một bài mà client không hề biết {e8}. Lỗi đã đổi từ "thấy" sang "không thấy", khó phát hiện hơn. Cách sửa gốc là đổi neo từ vị trí sang phần tử, tức cursor {e2}.

**Chèn bài mới lên đầu vì product muốn "luôn tươi".** Chèn tự động đẩy nội dung đang đọc xuống, đúng loại layout shift bất ngờ mà CLS đo {e5}. Banner giữ được độ tươi (người dùng biết có bài mới) mà để họ quyết định lúc nào nội dung dịch chuyển {e5}.

**Dùng WebSocket cho kênh bài mới "cho chắc".** Luồng ở đây chỉ một chiều, server báo xuống; SSE đã đủ và đơn giản hơn {e6}. Chọn WebSocket chỉ vì quen là dấu hiệu chọn công nghệ trước yêu cầu, một lỗi hay gặp ở buổi system design; đây là nhận định kinh nghiệm {e9}.
## Đánh đổi
- **Cursor không nhảy trang được.** Cursor chỉ cho "trang sau cạnh này" {e2}. Kết quả tìm kiếm cần chia sẻ link "trang 3" thì phân trang số vẫn hợp hơn; feed để lướt thì không cần {e9}.
- **Infinite scroll và footer.** Cuộn vô tận làm footer gần như không tới được và khó quay lại đúng chỗ; nút "Tải thêm" trả quyền kiểm soát cho người dùng. Đây là nhận định thiết kế, không có ngưỡng chuẩn {e9}.
- **Giới hạn số trang.** `maxPages` giảm bộ nhớ và giảm số trang phải tải lại tuần tự, đổi lại cuộn ngược lên xa thì phải tải lại các trang đã bỏ {e4}.
- **Banner thay vì chèn.** Người dùng phải bấm thêm một lần, đổi lại không mất chỗ đang đọc {e5}.
## Câu đào sâu
- **Bấm vào một bài rồi Back, feed nhảy về đầu: vì sao, và sửa thế nào?** Nếu cache của feed đã bị dọn hoặc danh sách được tải lại ngắn hơn vị trí cuộn cũ, trình duyệt không khôi phục được vị trí; nhận định này là suy luận cơ chế {e9}. Với danh sách ảo hóa, có thể đặt `history.scrollRestoration = "manual"` để trình duyệt không tự khôi phục, rồi tự lưu id bài đầu đang thấy cùng độ lệch và cuộn tới đó khi quay về {e10}.
- **Đang tải trang 5 thì người dùng kéo để làm mới: hai việc đua nhau thì sao?** Khi làm mới, TanStack Query tải lại tuần tự từ trang đầu để không dùng cursor cũ {e4}. Phía UI, đừng cho `fetchNextPage` chạy khi đang tải, đúng mẫu `hasNextPage && !isFetching && fetchNextPage()` trong tài liệu {e4}.
- **Mất mạng giữa chừng khi đang tải trang tiếp?** Cursor của trang cuối vẫn nằm trong cache, nên khi có mạng lại chỉ cần thử lại đúng request đó, không tạo trùng {e2}. Trong lúc lỗi, giữ `aria-busy` về `false` và hiện nút thử lại, vì `aria-busy` kẹt ở `true` làm công nghệ hỗ trợ không thấy nội dung {e3}.
- **Người dùng bàn phím trong feed cuộn vô tận?** APG gợi ý Page Down và Page Up để chuyển giữa các bài, và nói rõ feed không gắn với quy ước bàn phím nào đã phổ biến {e3}. Vẫn nên có cách nhảy qua feed tới nội dung phía sau {e9}.
- **Feed vài nghìn bài trên máy yếu?** Khi đo thấy DOM lớn gây chậm thì cân nhắc virtualization, chấp nhận cái giá là `Ctrl+F` và trình đọc màn hình chỉ thấy phần đã render; đây là nhận định kinh nghiệm {e9}.
## Trả lời mẫu 60 giây
Tôi bắt đầu bằng yêu cầu: feed cá nhân hóa, để lướt, đa số mobile, quay lại phải đúng chỗ. Bài trùng là dấu hiệu của phân trang offset: có bài mới chèn lên đầu thì trang sau trả lại bài đã thấy {e8}. Tôi đổi sang cursor: client gửi lại cursor mờ của bài cuối, server trả các bài sau nó {e2}. Trang tiếp được tải bằng IntersectionObserver với rootMargin dương để tải trước khi chạm đáy {e1}, và giới hạn số trang giữ trong cache {e4}. Bài mới không chèn tự động vì đó là layout shift làm người dùng mất chỗ đang đọc; tôi hiện banner qua SSE và chỉ chèn khi người dùng bấm {e5} {e6}. Về a11y, tôi dùng pattern feed của APG với aria-busy và nhất định trả nó về false khi tải xong {e3}. Đánh đổi là cursor không nhảy trang được, điều feed không cần. Tôi kiểm bằng số id trùng trên RUM về 0 và CLS không tăng.
:::

:::en
# Designing an infinite-scroll news feed: duplicate posts when new ones arrive, inserted posts that lose the reader's place, and a feed for screen reader users
## Scenario
The setup: design the frontend for a social network's news feed. The current version loads pages with `GET /feed?offset=40&limit=20`, and each time the user scrolls to the bottom it loads 20 more posts. RUM data shows about 4% of sessions see at least one post twice in the feed, and most users are on mid-range phones {e7}.

Product wants a new feature: check for new posts every 30 seconds and insert them at the top of the feed right away so it is "always fresh" {e7}. The team has also heard from screen reader users that they cannot tell whether the feed is loading more or has ended.
## Question
How do you design the data layer, pagination, new-post handling and accessibility for this feed? Why do posts get duplicated, and why is inserting new posts at the top right away a bad idea?
## Diagram
Offset pagination is anchored to positions, so when new posts are inserted at the top the next page returns posts already seen {e8}:

```mermaid
flowchart LR
  P1["Page 1: offset 0, posts 1 to 20"] --> N["3 new posts published"]
  N --> P2["Page 2: offset 20"]
  P2 --> D["Gets posts 18, 19, 20 again: duplicates"]
  P1 --> C["Cursor: after the id of post 20"]
  C --> C2["Page 2: posts 21 to 40, no duplicates"]
```

The flow for loading pages and announcing new posts:

```mermaid
sequenceDiagram
  participant U as User
  participant L as FeedList
  participant C as Infinite query cache
  participant A as API
  U->>L: scrolls near the bottom, sentinel enters rootMargin
  L->>C: fetchNextPage
  C->>A: GET feed after the last cursor
  A-->>C: 20 posts and nextCursor
  C-->>L: append the new page, aria-busy back to false
  A-->>C: SSE says there are 5 new posts
  C-->>L: show a banner, do not insert into the list
  U->>L: clicks the banner
  L->>C: load the new first page, insert at the top, scroll up
```
## How to approach it
**1. Clarify requirements.** Before drawing, settle a few things: is the feed personalized (yes, so the first page cannot be cached for everyone on a CDN), do users need to jump to "page 50" (no, a feed is for browsing), must returning from a post detail page land in the same place (yes), and what accessibility level is expected. These questions come from interview experience, not from a standard list {e9}. Write them on the board so every later decision points back to a line.

**2. Pagination options.** There are two families. *Offset* (`?offset=40`) is anchored to a position in the list: if 3 new posts are inserted at the top between two loads, every post shifts down 3 positions and page 2 returns the last 3 posts of page 1; if a post is deleted, the opposite happens and a post is skipped {e8}. That is exactly the 4% of sessions seeing duplicates {e7}. *[[Cursor pagination]]* is anchored to an item: the client sends back the cursor of the last post it saw, and the server returns the posts after it. Relay's Connections specification describes the cursor as an opaque string that the client simply passes back in the `after` argument to paginate starting after that edge {e2}. The client must not decode or build cursors itself, because the result of the cursor field should be considered opaque by the client {e2}.

**3. Data decision.** Pick cursors. On the client, keep an infinite query under the key `["feed", userId]`, where each page holds a list of posts and a `nextCursor`. In TanStack Query, when `getNextPageParam` returns `null` or `undefined`, `hasNextPage` is `false`, which is the "end of feed" signal {e4}. A detail interviewers like to probe: when an infinite query becomes stale and must be refetched, the pages are fetched **sequentially, starting from the first one**, so stale cursors do not produce duplicates or skipped records {e4}. That is why you cap the number of pages kept in memory with `maxPages`: the docs give exactly two reasons, memory use when the user can load many pages and network use when dozens of pages must be refetched sequentially {e4}.

**4. Loading the next page.** Put a sentinel element at the end of the list and watch it with `IntersectionObserver`; MDN lists "infinite scrolling" as a main use case for this API {e1}. Use a positive `rootMargin` to start loading before the user reaches the bottom, because positive values grow the root's clipping rectangle and let the target intersect before it becomes visible {e1}. If the feed lives in its own scroll container, the observer's `root` must be that container; this is an observation from experience {e9}.

**5. New posts: a banner, not automatic insertion.** Inserting posts at the top while the user is reading is a layout shift they did not cause. web.dev describes unexpected layout shifts as making users lose their place while reading when text moves suddenly, or click the wrong link or button {e5}. Instead, show a "5 new posts" banner. Only when the user clicks it do you insert and scroll up: layout shifts within 500 milliseconds of user input get the `hadRecentInput` flag so they can be excluded from CLS {e5}. The new-post channel only needs to go one way, server to client, so SSE is enough; MDN says server-sent events are unidirectional and a good fit when the client does not need to send messages to the server {e6}. Sparse polling also works if the infrastructure does not yet support long-lived connections {e9}.

**6. Accessibility decision.** Use the APG feed pattern: a `role="feed"` container, each post an `article` with `aria-posinset` giving its position in the feed {e3}. `aria-setsize` is the number of posts loaded or the total in the feed, and `-1` if the total is unknown {e3}. While posts are being added, set `aria-busy="true"` on the feed. APG stresses that setting `aria-busy` back to `false` when the operation completes is extremely important, otherwise some assistive technology users may not see the changes {e3}. That is precisely the "can't tell whether it is loading or done" complaint.

**7. Verify.** Report to RUM the number of duplicate post ids in the rendered list: after switching to cursors it must drop to 0. Track CLS on the feed page before and after removing automatic insertion. Test with a screen reader: new posts are heard after loading more, and Page Down moves to the next post as APG suggests {e3}. These measurements are a design proposal and have not been run on a real system {e9}.
## Trap: the obvious fix that is wrong
**Deduplicating on the client while keeping offset.** Filtering by id hides duplicates, but it cannot fix the opposite case: if a post is deleted between two loads, the offset skips a post and the client never knows {e8}. The bug changes from "seen" to "never seen", which is harder to notice. The root fix is to change the anchor from a position to an item, that is, cursors {e2}.

**Inserting new posts at the top because product wants it "always fresh".** Automatic insertion pushes the content being read downwards, exactly the kind of unexpected layout shift CLS measures {e5}. A banner keeps the freshness (users know new posts exist) while letting them decide when content moves {e5}.

**Using a WebSocket for the new-post channel "to be safe".** The flow here is one-way, server to client; SSE is enough and simpler {e6}. Picking WebSocket just out of habit is a sign of choosing technology before requirements, a common mistake in system design rounds; this is an experience-based observation {e9}.
## Trade-offs
- **Cursors cannot jump to a page.** A cursor only gives "the page after this edge" {e2}. Search results that need a shareable "page 3" link still suit numbered pages; a feed for browsing does not need them {e9}.
- **Infinite scroll and the footer.** Infinite scroll makes the footer nearly unreachable and returning to the same place harder; a "Load more" button gives control back to the user. This is a design observation with no standard threshold {e9}.
- **Capping pages.** `maxPages` reduces memory and the number of pages refetched sequentially, at the cost of refetching dropped pages when the user scrolls far back up {e4}.
- **Banner instead of insertion.** Users have to click once more, in exchange for not losing their place {e5}.
## Follow-up questions
- **The user opens a post and presses Back, and the feed jumps to the top: why, and how do you fix it?** If the feed cache was cleared or the reloaded list is shorter than the old scroll position, the browser cannot restore the position; this is a reasoning about the mechanism {e9}. With a virtualized list, you can set `history.scrollRestoration = "manual"` so the browser does not restore the position, then store the id of the first visible post plus its offset yourself and scroll there on return {e10}.
- **Page 5 is loading when the user pulls to refresh: what happens when the two race?** On refresh, TanStack Query refetches sequentially from the first page so it does not use stale cursors {e4}. On the UI side, do not let `fetchNextPage` run while a fetch is in progress, the `hasNextPage && !isFetching && fetchNextPage()` pattern from the docs {e4}.
- **The network drops while the next page is loading?** The last page's cursor is still in the cache, so once the network is back you just retry that same request without creating duplicates {e2}. While in the error state, set `aria-busy` back to `false` and show a retry button, because `aria-busy` stuck at `true` keeps assistive technology from seeing the content {e3}.
- **Keyboard users in an infinite feed?** APG suggests Page Down and Page Up to move between posts, and says plainly that the feed role is not associated with any well-established keyboard conventions {e3}. You should still provide a way to skip past the feed to the content after it {e9}.
- **A feed of several thousand posts on a weak device?** When measurements show the large DOM is slow, consider virtualization, accepting that `Ctrl+F` and screen readers only see what is rendered; this is an experience-based observation {e9}.
## 60-second model answer
I start with requirements: a personalized feed for browsing, mostly mobile, and Back must land in the same place. Duplicate posts are a symptom of offset pagination: when new posts are inserted at the top, the next page returns posts already seen {e8}. I switch to cursors: the client sends back the opaque cursor of the last post and the server returns the posts after it {e2}. The next page loads through an IntersectionObserver with a positive rootMargin so it starts before the user hits the bottom {e1}, and I cap the pages kept in the cache {e4}. New posts are not inserted automatically, because that layout shift makes users lose their place; I show a banner driven by SSE and insert only when the user clicks {e5} {e6}. For accessibility I use the APG feed pattern with aria-busy, and always set it back to false after loading {e3}. The trade-off is that cursors cannot jump to a page, which a feed does not need. I verify by watching duplicate ids drop to zero in RUM and CLS not rising.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API
  ghi-chu: "MDN liệt kê \"Implementing infinite scrolling websites\" là một trường hợp dùng của Intersection Observer, và nói rootMargin dương nới hình chữ nhật cắt của container (\"Positive values grow the clipping rectangle of the container, allowing targets to intersect before they becomes visible\")."
- id: e2
  loai: nguon
  url: https://relay.dev/graphql/connections.htm
  ghi-chu: "Đặc tả GraphQL Cursor Connections: \"This cursor is an opaque string, and is precisely what we would pass to the after arg to paginate starting after this edge\"; và kết quả trường cursor \"should be considered opaque by the client\"."
- id: e3
  loai: nguon
  url: https://www.w3.org/WAI/ARIA/apg/patterns/feed/
  ghi-chu: "APG Feed Pattern: aria-busy true khi thêm hoặc bớt article, \"it is extremely important that aria-busy is set to false when the operation is complete\"; aria-posinset là vị trí, aria-setsize là số đã tải hoặc tổng, -1 nếu chưa biết; Page Down chuyển focus sang article kế; feed \"is not associated with any well-established keyboard conventions\"."
- id: e4
  loai: nguon
  url: https://tanstack.com/query/latest/docs/framework/react/guides/infinite-queries
  ghi-chu: "Tài liệu Infinite Queries của TanStack Query: hasNextPage là true nếu getNextPageParam trả giá trị khác null hoặc undefined; khi infinite query cũ và cần refetch, \"each group is fetched sequentially, starting from the first one\" để không dùng cursor cũ gây trùng hay bỏ sót; maxPages giới hạn số trang vì bộ nhớ và vì phải refetch tuần tự; ví dụ hasNextPage && !isFetching && fetchNextPage()."
- id: e5
  loai: nguon
  url: https://web.dev/articles/cls
  ghi-chu: "web.dev CLS: layout shift bất ngờ làm người dùng \"lose their place while reading if the text moves suddenly\" hoặc bấm nhầm; \"Layout shifts that occur within 500 milliseconds of user input will have the hadRecentInput flag set, so they can be excluded from calculations\"."
- id: e6
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/EventSource
  ghi-chu: "MDN EventSource: \"Unlike WebSockets, server-sent events are unidirectional\", phù hợp khi không cần gửi dữ liệu từ client lên server dưới dạng tin nhắn."
- id: e7
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e8
  loai: chua-kiem
  ghi-chu: "Suy luận số học về phân trang offset (chèn N bài lên đầu thì trang sau lặp N bài, xóa bài thì bỏ sót), chưa đối chiếu với một trang tài liệu cụ thể. Phần cursor neo vào phần tử có nguồn ở e2."
- id: e9
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm thiết kế và phỏng vấn (danh sách câu hỏi làm rõ yêu cầu, root của observer trong container cuộn riêng, polling thay SSE, infinite scroll và footer, virtualization, cách đo trên RUM, lý do mất vị trí cuộn), chưa kiểm bằng repro hay nguồn chính thức.
- id: e10
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/History/scrollRestoration
  ghi-chu: "MDN History.scrollRestoration: giá trị manual nghĩa là \"The location on the page is not restored\", có ví dụ history.scrollRestoration = \"manual\" để ngăn tự khôi phục vị trí."
:::
