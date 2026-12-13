---
id: react-04
mang: react
tang: sau
tags: [react, memo, use-callback, profiler, re-render]
lien-quan: [react-05, react-08, perf-03, react-20, react-21]
cap-nhat: 2026-12-14
---

:::vi
# Đã bọc memo mà danh sách vẫn render lại mỗi lần gõ phím: prop object và hàm inline đổi tham chiếu
## Tình huống
Giả sử trang danh mục có ô tìm kiếm gợi ý ở component cha `CatalogPage`, state `draft` của ô này nằm ở cha. Bên dưới là `ProductList` render 300 dòng sản phẩm, đã bọc `memo`. Trong lúc gõ, danh sách không đổi, kết quả chỉ áp dụng khi nhấn Enter. Cha truyền xuống `style={{ padding: 8 }}` và `onSelect={(id) => { setSelectedId(id); track('select_product', { id, query: draft }) }}`, vì đội phân tích yêu cầu mỗi lần chọn sản phẩm phải gửi kèm từ khóa đang gõ.

Đề bài cho thêm: dữ liệu người dùng thật cho thấy [[INP]] ở [[p75]] của trang này là 320 ms trên Android tầm trung {e9}. React DevTools Profiler cho thấy mỗi lần gõ, `ProductList` vẫn render lại và tốn khoảng 45 ms {e9}. Sprint này đội chưa bật được React Compiler, nên phải sửa bằng tay.
## Câu hỏi
Vì sao `memo` không có tác dụng, bạn đo và chứng minh nguyên nhân thế nào, sửa ra sao mà analytics vẫn gửi đúng từ khóa, và khi nào không nên dùng `memo`?
## Sơ đồ
Mỗi lần gõ, cha render lại và tạo object `style` và hàm `onSelect` mới. `memo` so từng prop bằng `Object.is` và thấy khác {e1}. Repro cho thấy khi đó cả 300 dòng render lại sau mỗi lần gõ {e4}.

```mermaid
flowchart TD
  K["Gõ một phím"] --> S["setDraft ở CatalogPage"]
  S --> P["CatalogPage render lại"]
  P --> N["Tạo style mới và onSelect mới"]
  N --> M{"memo so từng prop bằng Object.is"}
  M -->|"Khác tham chiếu"| R["ProductList render lại 300 dòng"]
  M -->|"Giống hết"| B["Bỏ qua ProductList"]
```

Chọn cách sửa theo prop nào đổi tham chiếu, mà Profiler đã chỉ ra:

```mermaid
flowchart TD
  Q{"Profiler báo prop nào đổi?"} -->|"Object hằng số"| A["Đưa ra ngoài component"]
  Q -->|"Object phụ thuộc state"| U["useMemo"]
  Q -->|"Hàm"| C["useCallback"]
  C --> D{"Hàm cần state đổi mỗi lần gõ?"}
  D -->|"Có"| T["Tách state xuống, hoặc ref giữ giá trị mới nhất"]
  D -->|"Không"| OK["Xong, kiểm lại bằng Profiler"]
  Q -->|"Không prop nào"| X["Xem context hoặc state của chính nó"]
```
## Cách xử lý
**1. Đo, và đo đúng bản build.** Trong React DevTools, mục cài đặt Profiler có tùy chọn "Record why each component rendered while profiling" {e6}. Bật nó, bấm ghi, gõ ba ký tự rồi dừng. Chọn `ProductList` trên flamegraph: bảng bên phải liệt kê "Props changed:" kèm tên prop, còn khi không có prop, state, hook hay context nào đổi thì ghi "The parent component rendered." {e7}. Với component đã bọc `memo`, React không render lại khi cha render nếu props mới giống props cũ {e19}. Nên nếu một component bạn tin là đã bọc `memo` mà Profiler vẫn ghi lý do này, hãy nghi `memo` không có hiệu lực, ví dụ file khác import nhầm bản chưa bọc, hoặc `memo` bọc một component khác với component đang render; đây là nhận định kinh nghiệm {e20}. Ở đây nó liệt kê `onSelect` và `style`. Tài liệu `memo` dặn khi đo hiệu năng phải chạy React ở production mode {e1}. Nhưng `<Profiler>` mặc định bị tắt ở bản production vì tốn thêm chi phí, muốn đo phải dùng một [[Profiling build]] {e2}. Cụ thể là dùng `react-dom/profiling` thay cho `react-dom/client`, và react.dev khuyên đặt alias ở bundler thay vì sửa từng import {e3}. Repro kiểm điều này: cùng một `<Profiler>` render hai lần, `onRender` được gọi 0 lần với `react-dom/client` ở production, và 2 lần với `react-dom/profiling` {e4}. Với `<Profiler onRender>`, hãy so `actualDuration` với `baseDuration` để biết memo có đang có tác dụng không {e2}. Ở phần người dùng đang chạy bản profiling, gửi hai số này lên công cụ RUM kèm `commitTime`, mốc thời gian React commit lần cập nhật đó mà `onRender` cũng trả về {e2}. Phía trình duyệt, Event Timing API cho mọi event của cùng một tương tác chung một `interactionId` {e17}. Dùng `PerformanceObserver` lấy các entry `PerformanceEventTiming` của lần gõ phím, rồi ghép commit có `commitTime` rơi vào khoảng thời gian của entry đó với `interactionId` của nó, để đặt số Profiler cạnh INP của chính tương tác ấy.

**2. Khoanh vùng.** Mặc định `memo` so từng prop bằng `Object.is` {e1}. Object hay hàm tạo trong lúc render là tham chiếu mới mỗi lần, nên react.dev nói thẳng rằng khi đó `memo` hoàn toàn vô dụng {e1}. Đây là [[Shallow comparison]]: React chỉ xem prop mới có cùng tham chiếu với prop cũ hay không, chứ không so nội dung {e1}. Repro dựng đúng đề bài: sau 3 lần gõ, `ProductList` render lại 3 lần, tổng 1200 lượt render dòng (300 × 4), và prop đổi là `onSelect`, `style` {e4}. Chỉ cần một giá trị "luôn mới" là đủ phá [[Memoization]] của cả component {e1}. Repro cho thấy bọc riêng `onSelect` bằng `useCallback` mà để `style` inline thì vẫn render lại 3 lần {e4}.

**3. Sửa, theo thứ tự ít xâm lấn nhất.**

- `style` là hằng số, nên đưa ra ngoài component thành một hằng ở mức module. Nếu nó phụ thuộc state hay props thì dùng `useMemo`. Repro với `useMemo` cho `style` và `useCallback` cho `onSelect` cho thấy 0 lần render lại {e4}.
- `onSelect` đọc `draft`, nên `useCallback` phải khai `[draft]`. Vì `draft` đổi mỗi lần gõ, hàm vẫn mới mỗi lần, và repro cho thấy vẫn render lại 3 lần {e4}. Đây là chỗ phải đổi thiết kế, không phải thêm hook.
- Cách gọn nhất là tách state xuống: đưa `draft` vào một component `SearchBox` riêng, react.dev khuyên không đẩy state lên cao hơn mức cần {e1}. Khi đó `CatalogPage` không render lại lúc gõ, và repro cho thấy `ProductList` không render lại dù không có `memo` và props vẫn inline {e4}. Nếu cha chỉ cần gói giao diện quanh danh sách, nhận danh sách qua `children` cũng cho kết quả tương tự {e1}. Cái giá là `onSelect` ở cha không còn đọc được `draft`. Để analytics vẫn có từ khóa, cha tạo `draftRef = useRef('')` rồi truyền xuống `SearchBox`, và `SearchBox` ghi từ khóa vào `draftRef.current` ngay trong handler `onChange`, việc mà react.dev cho phép vì ref được đọc, ghi trong event handler hoặc Effect {e12}. `onSelect` ở cha đọc `draftRef.current` khi được bấm. Repro cho thấy với cách này `CatalogPage` chỉ render 1 lần lúc mount, `ProductList` không render lại, và bấm dòng 5 sau khi gõ `abc` thì `onSelect` thấy `"abc"` {e4}.
- Nếu cha bắt buộc giữ `draft` làm state, chẳng hạn vì cần nó để render, thì giữ giá trị mới nhất trong một ref. Chép `draft` vào ref trong `useLayoutEffect`, vì không được ghi hay đọc `ref.current` trong lúc render {e12}. Chọn `useLayoutEffect` chứ không phải `useEffect` vì React bảo đảm code trong `useLayoutEffect` chạy xong trước khi trình duyệt vẽ lại màn hình {e18}, nên ref đã mang `draft` mới trước khi người dùng thấy và bấm vào giao diện mới. Cái giá là nó chặn việc vẽ {e18}, nên thân effect chỉ được gán một dòng, không làm gì nặng. `onSelect` dùng `useCallback` với dependency rỗng và đọc ref khi được bấm. Repro cho thấy cách này không render lại lần nào mà `onSelect` vẫn thấy `"abc"` {e4}.

```js
const STYLE = { padding: 8 }; // hằng ở mức module, cùng tham chiếu mọi lần render

function SearchBox({ draftRef }) {
  const [draft, setDraft] = useState(''); // state gõ phím nằm ở đây, cha không render lại
  return (
    <input
      value={draft}
      onChange={(e) => {
        draftRef.current = e.target.value; // ghi ref trong event handler, không trong render
        setDraft(e.target.value);
      }}
    />
  );
}

function CatalogPage() {
  const [selectedId, setSelectedId] = useState(null);
  const draftRef = useRef(''); // cha sở hữu ref, đối tượng ref giữ nguyên qua mọi lần render
  const onSelect = useCallback((id) => {
    setSelectedId(id);
    track('select_product', { id, query: draftRef.current }); // đọc từ khóa mới nhất lúc bấm
  }, []);
  return (
    <>
      <SearchBox draftRef={draftRef} />
      <ProductList items={items} style={STYLE} onSelect={onSelect} />
    </>
  );
}
```

**4. Kiểm lại.** Ghi lại Profiler với đúng ba lần gõ: `ProductList` không còn xuất hiện trong các commit lúc gõ. `baseDuration` là tổng thời gian render gần nhất của từng component trong cây, tức ước tính khi không có tối ưu nào, còn `actualDuration` chỉ tính phần thật sự render trong lần cập nhật đó {e2}. Vì vậy tiêu chí đạt là: ở commit của mỗi lần gõ, `actualDuration` nhỏ hơn `baseDuration` ít nhất bằng phần của `ProductList`, khoảng 45 ms theo đề {e9}. Thêm một test giống repro, đếm số lần render của `ProductList` sau vài lần gõ, để một prop inline mới thêm vào không phá lại memo. Sau khi deploy, theo dõi INP ở p75 trên RUM, mục tiêu là về mức tốt, tức từ 200 ms trở xuống {e8}. Kiểm luôn sự kiện analytics bằng một assertion trong test giống repro: gõ `abc`, bấm dòng 5, rồi khẳng định `onSelect` nhận `query = "abc"`, đúng như repro in ra {e4}. Trên trình duyệt, mở tab Network của DevTools, lọc request analytics và xem payload có đúng từ khóa đang gõ.

**Nếu INP vẫn trên mức tốt.** Theo đề, 45 ms của `ProductList` không giải thích hết 320 ms {e9}. Một tương tác gồm ba phần là input delay, processing duration và presentation delay, và tổng ba phần là độ trễ của tương tác {e13}. Ghi Performance panel của Chrome DevTools cho đúng một lần gõ, bật giảm tốc CPU cho gần máy Android tầm trung, rồi xem phần nào dài. Input delay kéo dài cho tới khi handler bắt đầu chạy, và có thể do các [[Long task]] trên main thread {e13}. Processing dài thì xem handler và phần render còn lại: với phần giao diện chậm render mà không tối ưu dễ được, `useDeferredValue` cho phép render lại phần đó ở nền, và lần render nền bị ngắt khi có cập nhật mới từ gõ phím {e14}. Cách này cũng chỉ có tác dụng khi component chậm được bọc `memo` {e14}.
## Bẫy: cách sửa hiển nhiên mà sai
**Viết `arePropsEqual` bỏ qua hàm.** Thấy `onSelect` làm memo vô dụng, nhiều người viết hàm so riêng chỉ so `items` và `style` {e10}. Profiler đẹp ngay, nhưng react.dev cảnh báo đúng lỗi này: hàm so tự viết phải so mọi prop, kể cả hàm, vì hàm thường giữ props và state của cha, bỏ qua nó thì component con cứ "thấy" props và state của lần render trước {e1}. Repro cho thấy với hàm so như vậy, `ProductList` không render lại, nhưng bấm dòng 5 sau khi gõ `abc` thì `onSelect` gửi `query = ""` {e4}. Đây là một [[Stale closure]]: analytics sai dữ liệu một cách im lặng, khó phát hiện hơn nhiều so với chậm.

**Chỉ thêm `useCallback`.** Bọc `onSelect` mà quên `style`, hoặc bọc `onSelect` với `[draft]`, thì Profiler vẫn y như cũ {e4}. Một prop luôn mới là đủ phá memo {e1}.

**Dùng `useEffectEvent` cho `onSelect`.** Nghe như đúng bài "đọc giá trị mới nhất", nhưng Effect Event chỉ được gọi từ trong Effect, không được truyền cho component khác, và danh tính của nó cố ý đổi mỗi lần render {e11}. Truyền nó xuống `ProductList` vừa sai luật vừa không giữ được memo.

**So sâu trong `arePropsEqual`.** So sâu có thể rất chậm và làm treo app nhiều giây nếu cấu trúc dữ liệu đổi về sau {e1}.
## Đánh đổi
- **Khi nào không nên dùng `memo`.** `memo` chỉ có giá trị khi component render lại thường xuyên với đúng các props cũ và việc render tốn kém {e1}. Nếu không thấy giật khi render lại thì không cần `memo` {e1}. Nó cũng chỉ là tối ưu, không phải bảo đảm, nên code không được dựa vào việc nó chặn render để chạy đúng {e1}.
- **Cái giá của `useMemo`, `useCallback`.** Code khó đọc hơn và mỗi hook là một mảng dependency phải giữ đúng. `useCallback` chỉ có ích trong vài trường hợp, chẳng hạn truyền hàm cho component bọc `memo`, ngoài ra không có lợi gì {e5}.
- **Tách state xuống so với ref.** Tách state xuống bỏ được cả memo nhưng phải đổi cấu trúc component, cha mất quyền đọc `draft` trực tiếp nên analytics phải lấy từ khóa qua ref do cha sở hữu, và không làm được nếu cha thật sự cần state đó để render. Ref giữ giá trị mới nhất không gây render, nhưng giá trị đó nằm ngoài luồng phản ứng của React: chỉ đọc được trong event handler hoặc Effect, không đọc trong render {e12}.
- **React Compiler.** Compiler tự áp dụng phần tương đương `memo` cho mọi component, và khi đã bật thì thường không cần `React.memo` nữa {e1}. Cái giá thật không chỉ là thêm bước build: đưa compiler lên production phụ thuộc vào việc codebase tuân thủ Rules of React tới đâu {e15}. react.dev hướng dẫn bật dần từng phần, và bật dần cũng giúp xử lý từng vi phạm Rules of React mà compiler tìm ra {e16}. Nên bật theo thư mục, đo Profiler và INP trước và sau mỗi đợt. Đề bài đang có ràng buộc chưa bật được trong sprint này.
- **memo không chặn context.** Dù có `memo`, component vẫn render lại khi state của nó hoặc context nó đọc thay đổi {e1}. Repro cho thấy context đổi 3 lần thì component được memo render lại 3 lần dù không prop nào đổi {e4}.
## Câu đào sâu
- **Mỗi dòng cần `onSelect(item.id)` riêng, gọi `useCallback` trong vòng lặp được không?** Không, react.dev nói gọi `useCallback` trong vòng lặp là không được phép {e5}. react.dev khuyên tách component cho từng dòng và đặt `useCallback` ở đó {e5}. Cách khác là truyền một `onSelect(id)` ổn định và để dòng tự gọi với id của nó.
- **`ProductList` nhận `children` là JSX tạo trong cha thì sao?** Phần tử JSX là object mới mỗi lần cha render, nên `children` luôn đổi. Repro cho thấy component được memo render lại 3 lần với prop đổi là `children` {e4}. react.dev nói object tạo mới mỗi lần render đều bị xem là đã đổi, dù nội dung y hệt {e1}.
- **Sau khi sửa, gõ phím đã mượt, nhưng mỗi lần bấm chọn thì `selectedId` đổi để tô sáng dòng, và Profiler lại thấy cả 300 dòng render. Xử lý thế nào?** Tách mỗi dòng thành `ProductRow` bọc `memo`, giữ `onSelect` ổn định, và truyền `isSelected` là boolean thay cho `selectedId`. react.dev gợi ý chiếu một giá trị thành giá trị ít đổi hơn, ví dụ nhận một boolean thay vì chính giá trị đó {e1}. Repro bấm dòng 5 rồi dòng 7: truyền `selectedId` cho mọi dòng thì mỗi lần bấm render lại 300 dòng, truyền `isSelected` thì chỉ 1 dòng rồi 2 dòng, và cả hai đều tô sáng đúng dòng 7 {e4}. `ProductList` vẫn render lại vì `selectedId` của nó đổi, nhưng các dòng có props không đổi được bỏ qua.
- **`ProductList` đã biến khỏi các commit lúc gõ mà INP p75 vẫn khoảng 280 ms {e9}, đo tiếp bằng gì?** Con số này là giả định để hỏi dồn. Tách độ trễ thành input delay, processing duration và presentation delay, vì tổng ba phần là độ trễ của tương tác {e13}. Ghi Performance panel cho một lần gõ để tìm [[Long task]] chạy trước handler, nguyên nhân có thể của input delay {e13}. Nếu phần còn lại là render chậm khó tối ưu, dùng `useDeferredValue` để render phần đó ở nền, ngắt được khi có phím mới {e14}.
- **Bật React Compiler thì còn cần những cách trên không?** Compiler tự memo nên thường không cần `React.memo` nữa {e1}. Nhưng tách state xuống vẫn đáng làm, vì react.dev xem đó là một nguyên tắc giúp bỏ được nhiều chỗ phải memo {e1}.
## Trả lời mẫu 60 giây
Memo không có tác dụng vì nó so từng prop bằng Object.is, mà cha tạo object style và hàm onSelect mới mỗi lần gõ {e1}. Tôi chứng minh bằng React DevTools Profiler, bật ghi lý do render: nó báo đúng hai prop đó đổi {e7}. Trên production tôi đo bằng bản build profiling {e3}. Cách sửa: đưa style thành hằng ở mức module, và tách state của ô tìm kiếm xuống component riêng. Component đó ghi từ khóa vào một ref của cha để onSelect đọc lúc bấm, nên cha thôi render lại khi gõ mà analytics vẫn đúng {e4}. Tôi tránh hàm so bỏ qua hàm, vì analytics sẽ gửi từ khóa cũ {e4}. Sau đó kiểm lại bằng Profiler và INP ở p75 {e8}. Memo chỉ đáng dùng khi render tốn kém và lặp lại với cùng props {e1}.
:::

:::en
# The list is wrapped in memo but still re-renders on every keystroke: inline object and function props change identity
## Scenario
Suppose a catalog page has a search-suggestion box in the parent component `CatalogPage`, and the box's `draft` state lives in the parent. Below it, `ProductList` renders 300 product rows and is already wrapped in `memo`. While typing, the list does not change, the results only apply when Enter is pressed. The parent passes down `style={{ padding: 8 }}` and `onSelect={(id) => { setSelectedId(id); track('select_product', { id, query: draft }) }}`, because the analytics team requires every product selection to carry the keyword being typed.

The problem statement adds: real-user data shows [[INP]] at [[p75]] on this page is 320 ms on mid-range Android devices {e9}. React DevTools Profiler shows that on each keystroke `ProductList` still re-renders and takes about 45 ms {e9}. The team cannot enable React Compiler this sprint, so the fix has to be manual.
## Question
Why does `memo` have no effect, how do you measure and prove the cause, how do you fix it while analytics still sends the right keyword, and when should you not use `memo`?
## Diagram
On every keystroke the parent re-renders and creates a new `style` object and a new `onSelect` function. `memo` compares each prop with `Object.is` and sees a difference {e1}. The repro shows that all 300 rows then re-render on every keystroke {e4}.

```mermaid
flowchart TD
  K["A key is pressed"] --> S["setDraft in CatalogPage"]
  S --> P["CatalogPage re-renders"]
  P --> N["New style and new onSelect are created"]
  N --> M{"memo compares each prop with Object.is"}
  M -->|"Different reference"| R["ProductList re-renders 300 rows"]
  M -->|"All the same"| B["ProductList is skipped"]
```

Pick the fix by which prop changed identity, as the Profiler reported:

```mermaid
flowchart TD
  Q{"Which prop does the Profiler report as changed?"} -->|"Constant object"| A["Move it outside the component"]
  Q -->|"Object that depends on state"| U["useMemo"]
  Q -->|"Function"| C["useCallback"]
  C --> D{"Does the function need state that changes on every keystroke?"}
  D -->|"Yes"| T["Move state down, or keep the latest value in a ref"]
  D -->|"No"| OK["Done, verify with the Profiler"]
  Q -->|"No prop"| X["Look at context or its own state"]
```
## How to approach it
**1. Measure, and measure the right build.** In React DevTools, the Profiler settings have a "Record why each component rendered while profiling" option {e6}. Turn it on, start recording, type three characters and stop. Select `ProductList` in the flamegraph: the right panel lists "Props changed:" with the prop names, and when no props, state, hooks or context changed it shows "The parent component rendered." {e7}. With `memo`, React does not re-render the component when its parent re-renders as long as the new props are the same as the old ones {e19}. So if a component you believe is wrapped in `memo` still shows this reason in the Profiler, suspect that `memo` is not in effect, for example another file imports the unwrapped version, or `memo` wraps a different component from the one being rendered; this is an experience-based observation {e20}. Here it lists `onSelect` and `style`. The `memo` docs say to run React in production mode when you measure performance {e1}. But `<Profiler>` is disabled in the production build by default because of its overhead, so to measure you need a [[Profiling build]] {e2}. Concretely, you use `react-dom/profiling` instead of `react-dom/client`, and react.dev recommends a bundler alias instead of editing each import {e3}. The repro checks this: the same `<Profiler>` rendered twice calls `onRender` 0 times with `react-dom/client` in production, and 2 times with `react-dom/profiling` {e4}. With `<Profiler onRender>`, compare `actualDuration` against `baseDuration` to see whether memoization is working {e2}. For the share of users running the profiling build, send both numbers to your RUM tool together with `commitTime`, the timestamp of when React committed that update, which `onRender` also passes {e2}. On the browser side, the Event Timing API gives every event of the same interaction the same `interactionId` {e17}. Use a `PerformanceObserver` to collect the `PerformanceEventTiming` entries of the keystroke, then match the commit whose `commitTime` falls within that entry's time span to its `interactionId`, so the Profiler numbers sit next to the INP of that same interaction.

**2. Narrow it down.** By default `memo` compares each prop with `Object.is` {e1}. An object or function created during rendering is a new reference every time, so react.dev says plainly that `memo` is then completely useless {e1}. This is a [[Shallow comparison]]: React only checks whether the new prop is the same reference as the old one, it does not compare contents {e1}. The repro builds exactly this scenario: after 3 keystrokes `ProductList` re-renders 3 times, 1200 row renders in total (300 × 4), and the changed props are `onSelect` and `style` {e4}. A single "always new" value is enough to break [[Memoization]] for the whole component {e1}. The repro shows that wrapping only `onSelect` in `useCallback` while leaving `style` inline still re-renders 3 times {e4}.

**3. Fix it, least invasive first.**

- `style` is a constant, so move it outside the component as a module-level constant. If it depends on state or props, use `useMemo`. The repro with `useMemo` for `style` and `useCallback` for `onSelect` shows 0 re-renders {e4}.
- `onSelect` reads `draft`, so `useCallback` must declare `[draft]`. Because `draft` changes on every keystroke, the function is still new every time, and the repro shows it still re-renders 3 times {e4}. This is where the design has to change, not where you add another hook.
- The cleanest fix is to move state down: put `draft` in its own `SearchBox` component, as react.dev advises not lifting state higher than necessary {e1}. Then `CatalogPage` does not re-render while typing, and the repro shows `ProductList` does not re-render even without `memo` and with inline props {e4}. If the parent only needs to wrap UI around the list, receiving the list as `children` gives a similar result {e1}. The cost is that `onSelect` in the parent can no longer read `draft`. To keep the keyword for analytics, the parent creates `draftRef = useRef('')` and passes it down to `SearchBox`, and `SearchBox` writes the keyword into `draftRef.current` right in its `onChange` handler, which react.dev allows because refs may be read and written in event handlers or Effects {e12}. `onSelect` in the parent reads `draftRef.current` when clicked. The repro shows that with this approach `CatalogPage` renders only once at mount, `ProductList` does not re-render, and clicking row 5 after typing `abc` makes `onSelect` see `"abc"` {e4}.
- If the parent really has to keep `draft` as state, for example because it needs it to render, keep the latest value in a ref. Copy `draft` into the ref in `useLayoutEffect`, because you must not write or read `ref.current` during rendering {e12}. Pick `useLayoutEffect` rather than `useEffect` because React guarantees the code inside `useLayoutEffect` is processed before the browser repaints the screen {e18}, so the ref already holds the new `draft` before the user can see and click the new UI. The cost is that it blocks painting {e18}, so the effect body must be a single assignment, nothing heavy. `onSelect` uses `useCallback` with empty dependencies and reads the ref when clicked. The repro shows this never re-renders and `onSelect` still sees `"abc"` {e4}.

```js
const STYLE = { padding: 8 }; // module-level constant, same reference on every render

function SearchBox({ draftRef }) {
  const [draft, setDraft] = useState(''); // typing state lives here, the parent does not re-render
  return (
    <input
      value={draft}
      onChange={(e) => {
        draftRef.current = e.target.value; // write the ref in an event handler, not during render
        setDraft(e.target.value);
      }}
    />
  );
}

function CatalogPage() {
  const [selectedId, setSelectedId] = useState(null);
  const draftRef = useRef(''); // the parent owns the ref, the ref object stays the same across renders
  const onSelect = useCallback((id) => {
    setSelectedId(id);
    track('select_product', { id, query: draftRef.current }); // read the latest keyword at click time
  }, []);
  return (
    <>
      <SearchBox draftRef={draftRef} />
      <ProductList items={items} style={STYLE} onSelect={onSelect} />
    </>
  );
}
```

**4. Verify.** Record the Profiler again with the same three keystrokes: `ProductList` no longer appears in the commits while typing. `baseDuration` is the sum of the most recent render durations of each component in the tree, an estimate without any optimizations, while `actualDuration` only counts what actually rendered in that update {e2}. So the pass criterion is: in the commit of each keystroke, `actualDuration` is lower than `baseDuration` by at least the `ProductList` share, about 45 ms in the scenario {e9}. Add a test like the repro that counts `ProductList` renders after a few keystrokes, so a newly added inline prop does not break memo again. After deploying, watch INP at p75 in RUM, aiming for the good range, which is 200 ms or less {e8}. Check the analytics events too, with an assertion in a test like the repro: type `abc`, click row 5, then assert that `onSelect` receives `query = "abc"`, exactly as the repro prints {e4}. In the browser, open the DevTools Network tab, filter for the analytics request and check that its payload carries the typed keyword.

**If INP is still above the good range.** In the scenario, the 45 ms of `ProductList` does not explain all of the 320 ms {e9}. An interaction has three parts, input delay, processing duration and presentation delay, and the sum of the three is the interaction latency {e13}. Record the Chrome DevTools Performance panel for a single keystroke, with CPU throttling on to approximate a mid-range Android device, and see which part is long. Input delay lasts until the handlers start running and can be caused by a [[Long task]] on the main thread {e13}. If processing is long, look at the handler and the remaining rendering: for a part of the UI that is slow to re-render and has no easy optimization, `useDeferredValue` lets that part re-render in the background, and the background render is interrupted by new keystroke updates {e14}. This also only works when the slow component is wrapped in `memo` {e14}.
## Trap: the obvious fix that is wrong
**Writing an `arePropsEqual` that skips functions.** Seeing that `onSelect` makes memo useless, many people write a custom comparison that only compares `items` and `style` {e10}. The Profiler looks good at once, but react.dev warns about exactly this bug: a custom comparison must compare every prop, including functions, because functions often close over the parent's props and state, and if you skip them the child keeps "seeing" the props and state from a previous render {e1}. The repro shows that with such a comparison `ProductList` does not re-render, but clicking row 5 after typing `abc` makes `onSelect` send `query = ""` {e4}. This is a [[Stale closure]]: analytics gets wrong data silently, which is much harder to notice than slowness.

**Only adding `useCallback`.** Wrapping `onSelect` but forgetting `style`, or wrapping `onSelect` with `[draft]`, leaves the Profiler exactly as before {e4}. One always-new prop is enough to break memo {e1}.

**Using `useEffectEvent` for `onSelect`.** It sounds like the textbook way to "read the latest value", but Effect Events can only be called from inside Effects, must not be passed to other components, and their identity intentionally changes on every render {e11}. Passing one down to `ProductList` both breaks the rules and fails to keep memo working.

**Deep comparison in `arePropsEqual`.** Deep comparison can be very slow and can freeze the app for many seconds if the data structure changes later {e1}.
## Trade-offs
- **When not to use `memo`.** `memo` is only valuable when the component re-renders often with the same exact props and its rendering is expensive {e1}. If there is no perceptible lag when it re-renders, `memo` is unnecessary {e1}. It is also only an optimization, not a guarantee, so code must not rely on it skipping renders to be correct {e1}.
- **The cost of `useMemo` and `useCallback`.** Code gets harder to read and every hook is one more dependency array to keep correct. `useCallback` only helps in a few cases, such as passing a function to a component wrapped in `memo`, and has no benefit otherwise {e5}.
- **Moving state down versus a ref.** Moving state down removes the need for memo entirely but changes the component structure, the parent loses direct access to `draft` so analytics has to get the keyword through a parent-owned ref, and it does not work if the parent really needs that state to render. A ref holding the latest value causes no render, but that value sits outside React's reactive flow: you can only read it in event handlers or Effects, not during rendering {e12}.
- **React Compiler.** The compiler automatically applies the equivalent of `memo` to all components, and once it is on you typically do not need `React.memo` anymore {e1}. The real cost is more than an extra build step: rolling it out to production depends on how well the codebase follows the Rules of React {e15}. react.dev describes adopting it incrementally, which also makes it easier to address the Rules of React violations the compiler finds {e16}. Enable it directory by directory and measure Profiler and INP before and after each step. The scenario says it cannot be enabled this sprint.
- **memo does not block context.** Even with `memo`, a component re-renders when its own state or a context it reads changes {e1}. The repro shows that changing context 3 times re-renders the memoized component 3 times although no prop changed {e4}.
## Follow-up questions
- **Each row needs its own `onSelect(item.id)`. Can you call `useCallback` in the loop?** No, react.dev says calling `useCallback` in a loop is not allowed {e5}. react.dev recommends extracting a component for each row and putting `useCallback` there {e5}. Another option is to pass one stable `onSelect(id)` and let the row call it with its own id.
- **What if `ProductList` receives `children` as JSX created in the parent?** A JSX element is a new object every time the parent renders, so `children` always changes. The repro shows the memoized component re-rendering 3 times with `children` as the changed prop {e4}. react.dev says an object created anew on every render is considered changed even if its contents are identical {e1}.
- **After the fix typing is smooth, but every click changes `selectedId` to highlight a row, and the Profiler again shows all 300 rows rendering. How do you handle it?** Extract each row into a `ProductRow` wrapped in `memo`, keep `onSelect` stable, and pass `isSelected` as a boolean instead of `selectedId`. react.dev suggests projecting a value to one that changes less often, for example accepting a boolean instead of the value itself {e1}. The repro clicks row 5 then row 7: passing `selectedId` to every row re-renders 300 rows on each click, passing `isSelected` re-renders only 1 row and then 2 rows, and both highlight row 7 correctly {e4}. `ProductList` still re-renders because its `selectedId` changes, but rows whose props did not change are skipped.
- **`ProductList` is gone from the typing commits but INP p75 is still about 280 ms {e9}, what do you measure next?** This number is assumed for the follow-up. Split the latency into input delay, processing duration and presentation delay, because the sum of the three is the interaction latency {e13}. Record the Performance panel for one keystroke to find a [[Long task]] running before the handler, a possible cause of input delay {e13}. If what remains is slow rendering that is hard to optimize, use `useDeferredValue` to render that part in the background, interruptible by new keystrokes {e14}.
- **With React Compiler on, do you still need all this?** The compiler memoizes automatically, so you typically do not need `React.memo` anymore {e1}. Moving state down is still worth doing, because react.dev lists it as a principle that makes a lot of memoization unnecessary {e1}.
## 60-second model answer
Memo has no effect because it compares each prop with Object.is, and the parent creates a new style object and onSelect function on every keystroke {e1}. I prove it with the React DevTools Profiler, recording why each component rendered: it reports exactly those two props as changed {e7}. In production I measure with the profiling build {e3}. The fix: make style a module constant, and move the search box state into its own component. That component writes the keyword into a parent-owned ref that onSelect reads on click, so the parent stops re-rendering while typing and analytics stays correct {e4}. I avoid a comparison that skips functions, because analytics would send a stale keyword {e4}. Then I verify with the Profiler and INP at p75 {e8}. Memo is only worth it when rendering is expensive and repeats with the same props {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/memo
  ghi-chu: Tài liệu memo. Viết rằng mặc định React so từng prop bằng Object.is, memo hoàn toàn vô dụng khi props luôn khác như object hay hàm tạo trong lúc render, một giá trị luôn mới đủ phá memoization của cả component, memo chỉ có giá trị khi component render lại thường xuyên với cùng props và render tốn kém, memo là tối ưu chứ không phải bảo đảm, vẫn render lại khi state riêng hoặc context đổi, nên nhận JSX qua children và không đẩy state lên cao hơn mức cần, hàm so tự viết phải so mọi prop kể cả hàm, so sâu có thể làm treo app nhiều giây, phải đo ở production mode, React Compiler tự áp dụng phần tương đương memo nên thường không cần React.memo, và để giảm số lần props đổi có thể chiếu một giá trị thành giá trị ít đổi hơn, như nhận một boolean thay cho chính giá trị đó.
- id: e2
  loai: nguon
  url: https://react.dev/reference/react/Profiler
  ghi-chu: Tài liệu Profiler. Viết rằng profiling tốn thêm chi phí nên bị tắt mặc định ở bản production, muốn đo phải dùng bản build có profiling, so actualDuration với baseDuration để biết memoization có tác dụng không, và tham số commitTime của onRender là mốc thời gian React commit lần cập nhật hiện tại.
- id: e3
  loai: nguon
  url: https://react.dev/reference/dev-tools/react-performance-tracks
  ghi-chu: Mục Using profiling builds viết rằng phải dùng react-dom/profiling thay cho react-dom/client, và khuyên đặt alias ở bundler thay vì sửa từng import.
- id: e4
  loai: chay
  repro: repro/react-04/
- id: e5
  loai: nguon
  url: https://react.dev/reference/react/useCallback
  ghi-chu: Tài liệu useCallback. Viết rằng cache hàm bằng useCallback chỉ có giá trị trong vài trường hợp như truyền hàm cho component bọc memo, và khi cần useCallback cho từng phần tử trong vòng lặp thì tách component cho từng phần tử.
- id: e6
  loai: nguon
  url: https://github.com/facebook/react/blob/main/packages/react-devtools-shared/src/devtools/views/Settings/ProfilerSettings.js
  ghi-chu: Mã nguồn React DevTools, phần cài đặt Profiler có tùy chọn "Record why each component rendered while profiling".
- id: e7
  loai: nguon
  url: https://github.com/facebook/react/blob/main/packages/react-devtools-shared/src/devtools/views/Profiler/WhatChanged.js
  ghi-chu: Mã nguồn React DevTools, bảng lý do render của Profiler hiện "Props changed:" kèm tên prop, hoặc "The parent component rendered." khi không có prop, state, hook hay context nào đổi.
- id: e8
  loai: nguon
  url: https://web.dev/articles/inp
  ghi-chu: web.dev viết rằng INP từ 200 mili giây trở xuống là phản hồi tốt, đo ở bách phân vị 75 của số liệu thực địa.
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng đây là cách sửa hay gặp, chưa có nguồn thống kê. Việc cách sửa này sai thì react.dev cảnh báo ở e1 và repro e4 tái hiện.
- id: e11
  loai: nguon
  url: https://react.dev/reference/react/useEffectEvent
  ghi-chu: Mục Caveats viết rằng Effect Event chỉ được gọi từ trong Effect hoặc Effect Event khác, không được gọi trong render hay truyền cho component hoặc Hook khác, và hàm Effect Event không có danh tính ổn định.
- id: e12
  loai: nguon
  url: https://react.dev/reference/react/useRef
  ghi-chu: Tài liệu useRef viết rằng không được ghi hay đọc ref.current trong lúc render, trừ lúc khởi tạo, và có thể đọc hoặc ghi ref trong event handler hoặc Effect.
- id: e13
  loai: nguon
  url: https://web.dev/articles/optimize-inp
  ghi-chu: web.dev chia một tương tác thành input delay, processing duration và presentation delay, tổng ba phần là độ trễ của tương tác, và input delay kéo dài tới khi event handler bắt đầu chạy, có thể do long task trên main thread.
- id: e14
  loai: nguon
  url: https://react.dev/reference/react/useDeferredValue
  ghi-chu: Tài liệu useDeferredValue viết rằng nó hữu ích khi một phần giao diện chậm render và không dễ tối ưu, lần render nền bị ngắt khi có cập nhật từ sự kiện như gõ phím, và tối ưu này đòi component chậm phải được bọc memo.
- id: e15
  loai: nguon
  url: https://react.dev/learn/react-compiler/introduction
  ghi-chu: Trang giới thiệu React Compiler viết rằng đưa compiler lên production phụ thuộc vào sức khỏe codebase và mức tuân thủ Rules of React.
- id: e16
  loai: nguon
  url: https://react.dev/learn/react-compiler/incremental-adoption
  ghi-chu: Trang Incremental Adoption viết rằng React Compiler có thể bật dần, và bật dần giúp xử lý các vi phạm Rules of React mà compiler tìm ra.
- id: e17
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/PerformanceEventTiming/interactionId
  ghi-chu: MDN viết rằng interactionId của PerformanceEventTiming là ID xác định duy nhất một tương tác của người dùng, và các event của cùng tương tác dùng chung interactionId để đo độ trễ của chuỗi event đó.
- id: e18
  loai: nguon
  url: https://react.dev/reference/react/useLayoutEffect
  ghi-chu: Tài liệu useLayoutEffect viết "React guarantees that the code inside useLayoutEffect and any state updates scheduled inside it will be processed before the browser repaints the screen" và "useLayoutEffect blocks the browser from painting".
- id: e19
  loai: nguon
  url: https://react.dev/reference/react/memo
  ghi-chu: Tài liệu memo viết "With memo, you can create a component that React will not re-render when its parent re-renders so long as its new props are the same as the old props."
- id: e20
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm khi đọc Profiler, chưa có repro - suy từ e7 và e19, các nguyên nhân cụ thể (import nhầm bản chưa bọc, memo bọc nhầm component) là ví dụ hay gặp.
:::
