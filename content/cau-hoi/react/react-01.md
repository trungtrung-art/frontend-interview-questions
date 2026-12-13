---
id: react-01
mang: react
tang: sau
tags: [react, key, reconciliation, virtualization, drag-and-drop]
lien-quan: [react-02, react-03]
cap-nhat: 2026-12-04
---

:::vi
# Kéo-thả trong danh sách ảo hóa làm ghi chú đang gõ nhảy sang dòng khác: chọn key khi dữ liệu không có id
## Tình huống
Giả sử bạn có một danh sách công việc dùng [[Virtualization]], chỉ render các dòng đang nằm trong khung nhìn, và cho người dùng kéo-thả để sắp xếp lại. Dữ liệu nhập từ file CSV, không có cột id. Mỗi dòng có một checkbox "xong" và một ô ghi chú để gõ nhanh.

Code hiện tại dùng index làm `key`. Sau khi kéo một dòng lên trên, ô ghi chú đang gõ dở và dấu tích nằm ở dòng khác. Một bạn trong nhóm thử sửa bằng `key={Math.random()}`, và lần này mọi nội dung đang nhập đều mất. Đề bài cho thêm: file CSV có khoảng 5.000 dòng, khung nhìn hiện khoảng 30 dòng, có những dòng trùng nhau hoàn toàn, và người dùng sửa được tên việc ngay trong dòng {e7}.
## Câu hỏi
Vì sao dùng index thì state nằm sai dòng còn `Math.random()` thì mất hết, bạn đo hậu quả thế nào, sinh `key` ra sao khi dữ liệu không có id, và state của dòng nên nằm trong dòng hay nâng lên store theo id?
## Sơ đồ
Với `key` là index, React ghép component theo vị trí. Kéo "Gửi báo giá" lên đầu thì component ở vị trí 1 vẫn giữ state và DOM cũ, chỉ nhận props của dòng khác {e2} {e6}.

```mermaid
flowchart LR
  subgraph T["Trước kéo-thả"]
    P0["key 0: Gọi khách A"]
    P1["key 1: Gửi báo giá, đã tích, ghi chú đang gõ"]
  end
  subgraph S["Sau kéo-thả, key là index"]
    Q0["key 0: Gửi báo giá, state trống"]
    Q1["key 1: Gọi khách A, nhận dấu tích và ghi chú"]
  end
  P0 -->|"cùng key 0, giữ component"| Q0
  P1 -->|"cùng key 1, giữ state và DOM"| Q1
```

Chọn cách sinh `key` và chỗ đặt state:

```mermaid
flowchart TD
  A{"Dữ liệu có id ổn định?"} -->|Có| K["key là id của dữ liệu"]
  A -->|Không| B["Gán id một lần lúc nhập CSV"]
  B --> C["crypto.randomUUID hoặc bộ đếm, lưu kèm dữ liệu"]
  C --> D["Truyền id cho getItemKey và cho thư viện kéo-thả"]
  D --> E{"Dòng bị gỡ khi cuộn ra khỏi khung nhìn?"}
  E -->|Có| F["Nâng state lên store theo id"]
  E -->|Không| G["State trong dòng vẫn được"]
  X["Băm nội dung"] -.->|"trùng khi hai dòng giống nhau, đổi khi sửa"| B
  Y["Index hoặc Math.random"] -.->|"sai khi sắp lại, hoặc mount lại mỗi lần render"| B
```
## Cách xử lý
**1. Đo.** React DevTools có panel Components và panel Profiler {e12}. Ở panel Components, chọn dòng "Gửi báo giá" trước và sau khi kéo để xem state của nó có đi theo dòng không. Để đếm chính xác, bọc mỗi dòng trong `<Profiler>` và đếm số lần `onRender` nhận `phase` là `"mount"`, vì tham số này cho biết cây vừa mount lần đầu hay chỉ render lại {e3}. `<Profiler>` mặc định bị tắt ở bản build production, nên đo ở development hoặc ở bản build production có bật profiling {e3}. Repro đi kèm làm đúng việc này với React 19: với index, kéo-thả mount lại 0/4 dòng nhưng dấu tích và ghi chú nằm ở "Gọi khách A"; với `Math.random()`, kéo-thả mount lại 4/4 dòng, và chỉ cần component cha render lại mà không đổi dữ liệu cũng mount lại 4/4 dòng {e6}. Hai con số này là chẩn đoán: 0 lần mount mà state sai dòng nghĩa là danh tính đang theo vị trí, còn mount lại toàn bộ nghĩa là `key` không ổn định.

**2. Khoanh vùng.** `key` cho React biết mỗi component ứng với phần tử nào trong mảng để ghép lại ở lần render sau, và điều đó quan trọng khi phần tử bị di chuyển, chèn hay xóa {e1}. Với index, sau kéo-thả `key` 1 trỏ sang dòng khác, nhưng React vẫn giữ component ở `key` 1 vì state gắn với vị trí của component trong cây {e2}. Cả hai loại state đều ở lại theo vị trí: state React (checkbox) và giá trị nằm trong DOM của [[Uncontrolled input]] (ô ghi chú) {e6}. Với `Math.random()`, `key` không bao giờ khớp giữa hai lần render, nên mọi component và DOM bị tạo lại và mất mọi thứ người dùng đang nhập {e1}. Repro cho thấy thêm một hậu quả: ô ghi chú đang có focus bị gỡ, focus rơi về `BODY` {e6}.

Tiếp theo, kiểm tra `key` thật sự đến từ đâu. Thư viện ảo hóa thường tự sinh `key` cho từng dòng: TanStack Virtual có `getItemKey`, và mặc định hàm này trả về index của phần tử {e5}. Nếu bạn render bằng `key` của virtualizer mà không truyền `getItemKey`, bạn vẫn đang dùng index dù code không viết chữ index nào. Repro có biến thể ảo hóa với `key` là index, và state vẫn nằm sai dòng sau kéo-thả {e6}. Thư viện kéo-thả cũng cần id: `SortableContext` của dnd-kit nhận mảng định danh duy nhất của các phần tử, sắp đúng thứ tự đang render {e9}.

**3. Sửa.** Với dữ liệu tạo hoặc lưu cục bộ, react.dev khuyên dùng bộ đếm tăng dần, `crypto.randomUUID()` hoặc gói `uuid` lúc tạo phần tử {e1}. Ở đây "lúc tạo" là lúc parse CSV: gán id một lần, lưu kèm dữ liệu, rồi dùng cùng id đó cho `key`, cho `getItemKey` và cho `SortableContext`.

```js
// Chạy MỘT LẦN khi nhập file, không chạy trong render.
let seq = 0;
const newId = () => (globalThis.crypto?.randomUUID?.() ?? `row-${Date.now()}-${seq++}`);
const rows = parseCsv(text).map((row) => ({ ...row, id: newId() }));

const virtualizer = useVirtualizer({
  count: rows.length,
  getScrollElement: () => scrollRef.current,
  estimateSize: () => 40,
  getItemKey: (index) => rows[index].id, // mặc định là index
});
```

Có nhánh dự phòng vì `crypto.randomUUID()` chỉ có trong secure context (HTTPS) ở một số hoặc mọi trình duyệt hỗ trợ {e4}. App nội bộ chỉ phục vụ qua HTTP thì có thể không có hàm này.

Còn chỗ đặt state: khi ảo hóa, dòng cuộn ra khỏi khung nhìn bị gỡ khỏi cây, và React hủy state của component bị gỡ {e2}. Vì vậy `key` đúng vẫn chưa đủ. Repro cho thấy với `key` là id và state trong dòng, cuộn đi rồi cuộn lại thì dấu tích và ghi chú mất; nâng state lên store theo id ở component cha thì còn {e6}. react.dev gọi việc nâng state lên cha để giữ thông tin khi component con bị gỡ là cách phổ biến nhất {e2}.

**4. Kiểm lại.** Đo lại bằng `<Profiler>`: kéo-thả phải mount lại 0 dòng và state phải đi theo dòng. Repro với `key` là id cho 0 lần mount lại khi kéo-thả, khi cha render lại và khi sửa tên dòng {e6}. Mở console và kiểm tra không còn cảnh báo key trùng. Viết một test tự động giống repro (tích, gõ, kéo, rồi đọc lại đúng dòng theo tên) để lỗi không quay lại.

Bản sửa store có cái giá riêng, nên phải đo riêng. Ở Profiler, ghi lại lúc gõ một phím vào ô ghi chú và xem những dòng nào render lại trong commit đó. Repro đếm được: store ở cha, dòng không bọc `memo`, một phím gõ render lại 4/4 dòng; dòng bọc `memo`, chỉ nhận entry của chính nó và callback từ `useCallback`, thì còn 1/4 dòng {e6}. Ngưỡng để quyết là độ trễ phản hồi: web.dev coi INP từ 200 ms trở xuống là tốt {e15}. Repro chạy 4 dòng trên jsdom, nên phép đo quyết định phải làm trên trình duyệt thật với dữ liệu 5.000 dòng: ghi trace ở Performance panel khi gõ liên tục, có bật CPU throttling. Nếu tương tác gõ phím vượt ngưỡng đó và Profiler cho thấy phần lớn thời gian commit là render lại các dòng, thêm `memo` trước, rồi mới tính tới store ngoài có selector theo id {e11}.
## Bẫy: cách sửa hiển nhiên mà sai
**Băm nội dung dòng làm `key`.** Khi không có id, cách hay được chọn là băm các cột của dòng thành chuỗi, vì nó trông ổn định và không cần lưu thêm gì {e8}. Nó sai ở hai chỗ. Hai dòng CSV giống hệt nhau cho ra cùng `key`, React cảnh báo key trùng và nói hành vi đó không được hỗ trợ {e6}. Sửa tên việc thì `key` đổi, dòng bị mount lại và mất ghi chú đang gõ {e6}. Cả hai vi phạm quy tắc của react.dev: `key` phải duy nhất giữa các phần tử anh em và không được đổi {e1}.

**Gán id ngay trong render.** Viết `rows.map(r => ({ ...r, id: crypto.randomUUID() }))` trong thân component, hoặc trong `useMemo` mà dependency đổi mỗi lần, thì chỉ là `Math.random()` đổi tên. react.dev nói rõ không được sinh `key` trong lúc render {e1}. Kể cả khi dependency ổn định, `useMemo` vẫn không phải chỗ giữ id: react.dev nói chỉ nên dựa vào `useMemo` như một tối ưu hiệu năng {e14}. Trang đó còn nói React bỏ cache khi component suspend lúc mount lần đầu, và sau này có thể bỏ cache cho các phần tử cuộn ra khỏi khung nhìn của danh sách ảo hóa {e14}. Mỗi lần cache bị bỏ là một bộ id mới, `key` không khớp với lần render trước và mọi dòng bị tạo lại {e1}.

**Bỏ hẳn `key`.** Bỏ `key` không thoát được vấn đề, vì khi không có `key` React dùng chính index {e1}.
## Đánh đổi
- **Store theo id so với state trong dòng.** Store ở cha sống sót khi dòng bị ảo hóa gỡ đi {e2}. Cái giá là mỗi phím gõ cập nhật cha, và React mặc định render lại một component mỗi khi cha của nó render lại {e13}. Repro đếm được 4/4 dòng render lại mỗi phím gõ, còn 1/4 khi dòng bọc `memo` và chỉ nhận props ổn định {e6}. `memo` lại đòi mọi prop truyền xuống phải giữ nguyên tham chiếu, nên callback phải qua `useCallback` và dòng chỉ nhận entry của chính nó {e13}. Chọn `memo` hay store ngoài có selector theo id thì dựa vào số đo ở bước kiểm lại {e11}.
- **`<Activity>` thay cho store.** `<Activity mode="hidden">` giữ state của cây con, ẩn nó bằng `display: "none"` và hủy các Effect của nó {e10}. DOM của dòng vẫn còn, nên dùng nó cho mọi dòng đã cuộn qua là bỏ mất lợi ích của ảo hóa. Nó hợp với vài panel, không hợp với hàng nghìn dòng.
- **`crypto.randomUUID()` so với bộ đếm.** UUID v4 sinh từ bộ sinh số ngẫu nhiên an toàn mật mã {e4}, nên không lo trùng khi gộp dữ liệu từ nhiều lần nhập hay nhiều máy. Cái giá là cần secure context {e4}. Bộ đếm đơn giản và đọc được khi debug, nhưng chỉ duy nhất trong phạm vi nơi nó đếm, nên id đã lưu rồi gộp lại có thể trùng {e11}. Cả hai đều cho id mới mỗi lần nhập lại cùng một file, nên ghi chú gắn với id cũ không tự khớp với dòng vừa nhập. Nếu ghi chú phải sống qua lần nhập lại, hãy lưu id kèm dữ liệu, hoặc dùng khóa tự nhiên từ nội dung kèm số thứ tự cho các dòng trùng {e16}. Khóa tự nhiên là ưu điểm duy nhất của băm so với UUID, và nó vẫn đổi khi người dùng sửa tên {e6}.
- **Khi nào index vẫn ổn.** Index chỉ sai khi thứ tự render thay đổi, tức có chèn, xóa hay sắp lại {e1}. Danh sách tĩnh, không sắp lại và dòng không giữ state thì index không gây lỗi này, và không cần thêm trường id.
## Câu đào sâu
- **Vì sao index không làm mount lại mà vẫn sai?** Vì `key` ở mỗi vị trí không đổi, React giữ nguyên component và state ở vị trí đó, chỉ truyền props mới {e2}. Repro đo được 0/4 lần mount lại khi kéo-thả với index {e6}.
- **Sau này server trả về id thật thì đổi `key` sang id server được không?** Đổi `key` của một dòng làm dòng đó mount lại, giống trường hợp sửa tên trong biến thể băm của repro {e6}. An toàn hơn là giữ id phía client làm `key` và lưu id server thành một trường riêng.
- **Muốn đo trên production thì sao?** `<Profiler>` mặc định tắt ở bản build production, muốn đo phải dùng bản build production có bật profiling {e3}.
- **Thư viện kéo-thả có tự lo phần id không?** Không. `SortableContext` của dnd-kit cần mảng định danh duy nhất sắp đúng thứ tự render, nếu không có thể ra kết quả không mong đợi {e9}.
- **Kéo một dòng xuống xa, danh sách tự cuộn và dòng đang kéo ra khỏi cửa sổ ảo hóa thì sao?** Dòng nguồn có thể bị virtualizer gỡ ngay giữa lúc kéo. Tài liệu dnd-kit nói phần tử kéo được nằm trong danh sách ảo hóa thì nên dùng `<DragOverlay>`, vì nguồn kéo gốc có thể bị unmount khi container ảo hóa được cuộn {e17}. Overlay vẽ bản sao của dòng bên ngoài danh sách, còn dấu tích và ghi chú nằm trong store theo id ở cha nên không mất khi dòng nguồn bị gỡ {e2}.
- **Giữ state của dòng đã cuộn qua bằng `<Activity>` được không?** Được về mặt state, vì cây con bị ẩn chứ không bị gỡ, nhưng DOM vẫn còn và Effect bị hủy {e10}. Với danh sách ảo hóa, store theo id rẻ hơn.
## Trả lời mẫu 60 giây
Key cho React biết mỗi component ứng với phần tử nào, nên dùng index thì sau kéo-thả component ở vị trí đó giữ nguyên state và DOM nhưng nhận dòng khác, còn Math.random làm mọi thứ mount lại và mất dữ liệu đang nhập {e1}. Tôi đo bằng Profiler, đếm số lần mount mỗi lần kéo: 0 lần với index nhưng state sai dòng, mount lại toàn bộ với Math.random {e6}. Tôi cũng kiểm tra virtualizer, vì getItemKey của TanStack Virtual mặc định là index {e5}. Cách sửa là gán id một lần lúc nhập CSV bằng crypto.randomUUID hoặc bộ đếm, rồi dùng nó cho mọi key {e1}. Băm nội dung thì trùng khi hai dòng giống nhau và đổi khi sửa {e6}. Dòng cuộn ra khỏi khung nhìn bị gỡ và mất state, nên tôi nâng state lên store theo id và bọc dòng trong memo để một phím gõ không render lại mọi dòng {e2} {e13}.
:::

:::en
# Drag-and-drop in a virtualized list moves a half-typed note to another row: choosing keys when data has no id
## Scenario
Suppose you have a task list that uses [[Virtualization]], rendering only the rows inside the viewport, and lets users reorder rows by drag-and-drop. The data is imported from a CSV file with no id column. Each row has a "done" checkbox and a note field for quick typing.

The current code uses the index as the `key`. After dragging a row up, the half-typed note and the check mark end up on a different row. A teammate tried `key={Math.random()}`, and this time all in-progress input was lost. The problem statement adds: the CSV file has about 5,000 rows, the viewport shows about 30 rows, some rows are exact duplicates, and users can edit the task name inline {e7}.
## Question
Why does the index put state on the wrong row while `Math.random()` wipes it, how do you measure the impact, how do you generate a `key` when the data has no id, and should row state live in the row or be lifted into a store keyed by id?
## Diagram
With the index as `key`, React matches components by position. Dragging "Gửi báo giá" (send the quote) to the top leaves the component at position 1 with its old state and DOM, only receiving another row's props {e2} {e6}.

```mermaid
flowchart LR
  subgraph T["Before the drag"]
    P0["key 0: Call customer A"]
    P1["key 1: Send the quote, checked, half-typed note"]
  end
  subgraph S["After the drag, key is the index"]
    Q0["key 0: Send the quote, empty state"]
    Q1["key 1: Call customer A, gets the check and the note"]
  end
  P0 -->|"same key 0, component kept"| Q0
  P1 -->|"same key 1, state and DOM kept"| Q1
```

Choosing how to generate the `key` and where to keep state:

```mermaid
flowchart TD
  A{"Does the data have a stable id?"} -->|Yes| K["key is the data's id"]
  A -->|No| B["Assign an id once when importing the CSV"]
  B --> C["crypto.randomUUID or a counter, stored with the data"]
  C --> D["Pass the id to getItemKey and to the drag-and-drop library"]
  D --> E{"Are rows removed when scrolled out of view?"}
  E -->|Yes| F["Lift state into a store keyed by id"]
  E -->|No| G["State inside the row is fine"]
  X["Content hash"] -.->|"collides for identical rows, changes on edit"| B
  Y["Index or Math.random"] -.->|"wrong after reorder, or remounts every render"| B
```
## How to approach it
**1. Measure.** React DevTools adds a Components panel and a Profiler panel {e12}. In the Components panel, select the "Gửi báo giá" row before and after the drag to see whether its state follows the row. To count precisely, wrap each row in a `<Profiler>` and count how often `onRender` receives a `phase` of `"mount"`, because that parameter tells you whether the tree has just mounted for the first time or re-rendered {e3}. `<Profiler>` is disabled in the production build by default, so measure in development or in a production build with profiling enabled {e3}. The accompanying repro does exactly this with React 19: with the index, a drag remounts 0/4 rows but the check mark and note end up on "Gọi khách A" (call customer A); with `Math.random()`, a drag remounts 4/4 rows, and merely re-rendering the parent without changing data also remounts 4/4 rows {e6}. These two numbers are the diagnosis: 0 mounts with state on the wrong row means identity follows position, while remounting everything means the `key` is unstable.

**2. Narrow it down.** A `key` tells React which array item each component corresponds to so it can match them up on the next render, and that matters when items move, get inserted or get deleted {e1}. With the index, after the drag `key` 1 points to a different row, but React keeps the component at `key` 1 because state is tied to a component's position in the tree {e2}. Both kinds of state stay with the position: React state (the checkbox) and the value held in the DOM of an [[Uncontrolled input]] (the note field) {e6}. With `Math.random()`, keys never match between renders, so every component and its DOM are recreated and all user input is lost {e1}. The repro shows one more consequence: the focused note field is removed and focus falls back to `BODY` {e6}.

Next, check where the `key` actually comes from. Virtualization libraries often generate a `key` per row themselves: TanStack Virtual has `getItemKey`, and by default it returns the item's index {e5}. If you render with the virtualizer's `key` without passing `getItemKey`, you are still using the index even though your code never says index. The repro has a virtualized variant with the index as `key`, and state still lands on the wrong row after the drag {e6}. The drag-and-drop library needs ids too: dnd-kit's `SortableContext` takes an array of the items' unique identifiers, sorted in the order they are rendered {e9}.

**3. Fix it.** For data generated or persisted locally, react.dev recommends an incrementing counter, `crypto.randomUUID()` or the `uuid` package when creating items {e1}. Here "when creating" means when parsing the CSV: assign an id once, store it with the data, and use that same id for the `key`, for `getItemKey` and for `SortableContext`.

```js
// Runs ONCE on import, never during render.
let seq = 0;
const newId = () => (globalThis.crypto?.randomUUID?.() ?? `row-${Date.now()}-${seq++}`);
const rows = parseCsv(text).map((row) => ({ ...row, id: newId() }));

const virtualizer = useVirtualizer({
  count: rows.length,
  getScrollElement: () => scrollRef.current,
  estimateSize: () => 40,
  getItemKey: (index) => rows[index].id, // defaults to the index
});
```

The fallback exists because `crypto.randomUUID()` is only available in secure contexts (HTTPS) in some or all supporting browsers {e4}. An internal app served only over HTTP may not have it.

As for where state lives: with virtualization, a row scrolled out of view is removed from the tree, and React destroys the state of a removed component {e2}. So a correct `key` is not enough. The repro shows that with the id as `key` and state inside the row, scrolling away and back loses the check mark and the note, while state lifted into a store keyed by id in the parent survives {e6}. react.dev calls lifting state up to the parent, so the information survives when children are removed, the most common solution {e2}.

**4. Verify.** Measure again with `<Profiler>`: a drag must remount 0 rows and state must follow the row. The repro with the id as `key` shows 0 remounts on drag, on a parent re-render and on renaming a row {e6}. Open the console and check that the duplicate key warning is gone. Add an automated test like the repro (check, type, drag, then read back the right row by its name) so the bug does not come back.

The store fix has its own cost, so measure it separately. In the Profiler, record a single keystroke in the note field and look at which rows re-render in that commit. The repro counts it: with the store in the parent and rows not wrapped in `memo`, one keystroke re-renders 4/4 rows; with rows wrapped in `memo`, receiving only their own entry and a callback from `useCallback`, it drops to 1/4 rows {e6}. The threshold for deciding is response latency: web.dev rates an INP of 200 ms or less as good {e15}. The repro runs 4 rows on jsdom, so the deciding measurement must happen in a real browser with the 5,000-row data: record a trace in the Performance panel while typing continuously, with CPU throttling on. If the typing interaction exceeds that threshold and the Profiler shows most of the commit time is spent re-rendering rows, add `memo` first, and only then consider an external store with per-id selectors {e11}.
## Trap: the obvious fix that is wrong
**Hashing the row's content as the `key`.** With no id, a common choice is to hash the row's columns into a string, because it looks stable and needs nothing extra stored {e8}. It fails in two places. Two identical CSV rows produce the same `key`, and React warns about duplicate keys and says that behavior is unsupported {e6}. Editing the task name changes the `key`, so the row remounts and loses the half-typed note {e6}. Both break react.dev's rules: a `key` must be unique among siblings and must not change {e1}.

**Assigning ids during render.** Writing `rows.map(r => ({ ...r, id: crypto.randomUUID() }))` in the component body, or in a `useMemo` whose dependencies change every time, is just `Math.random()` under another name. react.dev says plainly not to generate keys while rendering {e1}. Even with stable dependencies, `useMemo` is not a place to keep ids: react.dev says to rely on `useMemo` only as a performance optimization {e14}. The same page says React throws away the cache when a component suspends during its initial mount, and may in the future throw it away for items that scroll out of a virtualized list's viewport {e14}. Each discarded cache means a fresh set of ids, so keys no longer match the previous render and every row is recreated {e1}.

**Dropping the `key` entirely.** Leaving out the `key` does not escape the problem, because without a `key` React uses the index itself {e1}.
## Trade-offs
- **A store keyed by id versus state inside the row.** A store in the parent survives rows being removed by virtualization {e2}. The cost is that every keystroke updates the parent, and React by default re-renders a component whenever its parent re-renders {e13}. The repro counts 4/4 rows re-rendering per keystroke, and 1/4 when rows are wrapped in `memo` and receive only stable props {e6}. `memo` in turn requires every prop passed down to keep its reference, so callbacks go through `useCallback` and each row receives only its own entry {e13}. Choosing between `memo` and an external store with per-id selectors rests on the numbers from the verify step {e11}.
- **`<Activity>` instead of a store.** `<Activity mode="hidden">` keeps the subtree's state, hides it with `display: "none"` and destroys its Effects {e10}. The rows' DOM stays, so using it for every row scrolled past throws away the benefit of virtualization. It suits a few panels, not thousands of rows.
- **`crypto.randomUUID()` versus a counter.** A v4 UUID comes from a cryptographically secure random number generator {e4}, so merging data from several imports or several machines does not risk collisions. The cost is needing a secure context {e4}. A counter is simple and readable while debugging, but it is only unique within the scope where it counts, so stored ids merged later can collide {e11}. Both give new ids every time the same file is re-imported, so notes tied to the old ids do not match the freshly imported rows on their own. If notes must survive a re-import, store the id with the data, or use a natural key from the content plus an ordinal for duplicate rows {e16}. A natural key is the one advantage hashing has over a UUID, and it still changes when the user renames a row {e6}.
- **When the index is still fine.** The index only goes wrong when the render order changes, that is, on insertion, deletion or reordering {e1}. A static list that is never reordered, with rows that hold no state, does not hit this bug and needs no id field.
## Follow-up questions
- **Why does the index not remount anything yet still go wrong?** Because the `key` at each position does not change, React keeps the component and state at that position and only passes new props {e2}. The repro measures 0/4 remounts on a drag with the index {e6}.
- **If the server later returns real ids, can you switch the `key` to the server id?** Changing a row's `key` remounts that row, as with renaming in the repro's hash variant {e6}. It is safer to keep the client id as the `key` and store the server id as a separate field.
- **What if you want to measure in production?** `<Profiler>` is disabled in the production build by default, so you need a production build with profiling enabled {e3}.
- **Does the drag-and-drop library handle ids for you?** No. dnd-kit's `SortableContext` needs an array of unique identifiers sorted in render order, otherwise you may see unexpected results {e9}.
- **When you drag a row far down, the list auto-scrolls and the dragged row leaves the virtualization window. What then?** The source row can be removed by the virtualizer in the middle of the drag. The dnd-kit docs say draggable items inside a virtualized list should use a `<DragOverlay>`, because the original drag source can unmount while the virtualized container is scrolled {e17}. The overlay draws a copy of the row outside the list, while the check mark and note live in the store keyed by id in the parent, so they survive the source row being removed {e2}.
- **Can you keep scrolled-past rows' state with `<Activity>`?** For state, yes, because the subtree is hidden rather than removed, but its DOM stays and its Effects are destroyed {e10}. For a virtualized list, a store keyed by id is cheaper.
## 60-second model answer
A key tells React which item each component belongs to, so with the index, after a drag the component at that position keeps its state and DOM but gets another row, while Math.random remounts everything and loses input {e1}. I measure with the Profiler by counting mounts per drag: zero with the index yet state on the wrong row, a full remount with Math.random {e6}. I also check the virtualizer, since TanStack Virtual's getItemKey defaults to the index {e5}. The fix is to assign an id once when importing the CSV, with crypto.randomUUID or a counter, and use it for every key {e1}. A content hash collides for identical rows and changes on edit {e6}. Rows scrolled out of view lose state, so I lift it into a store keyed by id and memoize rows so one keystroke doesn't re-render them all {e2} {e13}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/learn/rendering-lists
  ghi-chu: Trang Rendering Lists. Viết rằng key cho React biết mỗi component ứng với phần tử nào trong mảng, quan trọng khi phần tử bị di chuyển, chèn, xóa. Pitfall nói không có key thì React dùng index, và "Index as a key often leads to subtle and confusing bugs", còn key={Math.random()} làm mọi component và DOM bị tạo lại mỗi lần và mất dữ liệu người dùng nhập. Quy tắc key phải duy nhất giữa các phần tử anh em, không được đổi, không sinh trong lúc render. Dữ liệu tạo cục bộ thì dùng bộ đếm tăng dần, crypto.randomUUID() hoặc gói uuid.
- id: e2
  loai: nguon
  url: https://react.dev/learn/preserving-and-resetting-state
  ghi-chu: Trang nói React giữ state của component chừng nào nó còn được render ở cùng vị trí trong cây, và khi React gỡ một component thì state của nó bị hủy. Deep dive về giữ state cho component đã bị gỡ gọi việc nâng state lên cha là cách phổ biến nhất.
- id: e3
  loai: nguon
  url: https://react.dev/reference/react/Profiler
  ghi-chu: Tham số phase của onRender là "mount", "update" hoặc "nested-update", cho biết cây vừa mount lần đầu hay render lại. Profiling mặc định bị tắt ở bản build production, muốn đo phải dùng bản build production có bật profiling.
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Crypto/randomUUID
  ghi-chu: MDN nói randomUUID() sinh UUID v4 bằng bộ sinh số ngẫu nhiên an toàn mật mã, và chỉ có trong secure context (HTTPS) ở một số hoặc mọi trình duyệt hỗ trợ.
- id: e5
  loai: nguon
  url: https://tanstack.com/virtual/latest/docs/api/virtualizer
  ghi-chu: Tài liệu API Virtualizer của TanStack Virtual. Mục getItemKey nói hàm mặc định trả về index của phần tử và nên ghi đè để trả về định danh duy nhất cho mỗi phần tử.
- id: e6
  loai: chay
  repro: repro/react-01/
- id: e7
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e8
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng băm nội dung là cách sửa hay được chọn khi không có id, chưa có nguồn thống kê. Việc cách này sai (key trùng, key đổi khi sửa) đã có repro ở e6.
- id: e9
  loai: nguon
  url: https://docs.dndkit.com/presets/sortable
  ghi-chu: Tài liệu Sortable của dnd-kit. SortableContext cần mảng định danh duy nhất của các phần tử sắp xếp được, và mảng items phải sắp đúng thứ tự render, nếu không có thể ra kết quả không mong đợi.
- id: e10
  loai: nguon
  url: https://react.dev/reference/react/Activity
  ghi-chu: Khi Activity ở chế độ hidden, React ẩn các con bằng display none và hủy Effect của chúng, đồng thời giữ và khôi phục được UI và state bên trong.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về thứ tự chọn giữa memo và store ngoài có selector, và rủi ro trùng id của bộ đếm khi gộp dữ liệu. Repro e6 đếm số dòng render lại mỗi phím gõ nhưng không đo thời gian, không chạy store ngoài và không gộp id.
- id: e12
  loai: nguon
  url: https://react.dev/learn/react-developer-tools
  ghi-chu: Trang React Developer Tools nói khi mở một trang web dựng bằng React sẽ thấy panel Components và Profiler.
- id: e13
  loai: nguon
  url: https://react.dev/reference/react/memo
  ghi-chu: Trang memo nói React thường render lại một component mỗi khi cha của nó render lại, memo bỏ qua lần render đó khi props mới bằng props cũ, so sánh nông từng prop, và hàm truyền cho component đã memo phải khai báo ngoài component hoặc qua useCallback.
- id: e14
  loai: nguon
  url: https://react.dev/reference/react/useMemo
  ghi-chu: Trang useMemo nói chỉ nên dựa vào useMemo như một tối ưu hiệu năng; React bỏ cache khi component suspend lúc mount lần đầu, và sau này có thể bỏ cache cho phần tử cuộn ra khỏi khung nhìn của danh sách ảo hóa.
- id: e15
  loai: nguon
  url: https://web.dev/articles/inp
  ghi-chu: Trang INP của web.dev nói giá trị INP tốt là 200 mili giây trở xuống, kém là trên 500 mili giây.
- id: e16
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về cách giữ ghi chú qua lần nhập lại (lưu id kèm dữ liệu, hoặc khóa tự nhiên kèm số thứ tự cho dòng trùng). Chưa có nguồn hay repro cho việc nhập lại.
- id: e17
  loai: nguon
  url: https://docs.dndkit.com/api-documentation/draggable/drag-overlay
  ghi-chu: Tài liệu DragOverlay của dnd-kit nói phần tử useDraggable nằm trong danh sách ảo hóa thì nên dùng drag overlay, vì nguồn kéo gốc có thể bị unmount khi container ảo hóa được cuộn.
:::
