---
id: react-03
mang: react
tang: sau
tags: [react, reconciliation, component-identity, profiler, form]
lien-quan: [react-01, react-04]
cap-nhat: 2026-12-14
---

:::vi
# Form nhiều bước mất focus khi gõ và thỉnh thoảng trắng dữ liệu: component khai báo bên trong component cha
## Tình huống
Giả sử form hồ sơ nhiều bước trên production nhận báo lỗi không đều: đang gõ thì ô mất focus, và một khối địa chỉ thỉnh thoảng trắng lại dữ liệu đã nhập. Code review không thấy `key` nào sai. Trong `ProfileForm` có nhiều component con như `AddressBlock`, `ContactBlock` được khai báo ngay trong thân component cha để dùng chung closure (quốc gia đang chọn, hàm validate).

Đề bài cho thêm: form tự lưu nháp mỗi 5 giây và hiện dòng "đã lưu nháp", khoảng 3% phiên điền form có báo lỗi kiểu này {e9}. `ContactBlock` đọc state đặt ở `ProfileForm`, còn `AddressBlock` giữ state địa chỉ của riêng nó.
## Câu hỏi
Bạn chứng minh bằng công cụ thế nào rằng khối con đang bị mount lại chứ không phải key đổi hay vị trí đổi, và chọn cách sửa nào giữa tách component ra ngoài, gọi như hàm trả JSX, hay đưa state lên cha, với cái giá của từng cách?
## Sơ đồ
Mỗi lần `ProfileForm` render, dòng `function AddressBlock() {…}` tạo ra một hàm mới, tức một component type mới ở cùng vị trí {e1}.

```mermaid
flowchart TD
  R["ProfileForm render lại (autosave, gõ ở ô có state ở cha)"] --> F["Tạo hàm AddressBlock mới"]
  F --> T{"Cùng type với lần trước?"}
  T -->|"Không, hàm khác"| U["Unmount AddressBlock cũ"]
  U --> M["Mount AddressBlock mới"]
  M --> D["input cũ bị gỡ, input mới được tạo"]
  D --> X["Mất focus, state con về giá trị đầu"]
  T -->|"Có (khai báo ở mức module)"| K["Giữ state và node DOM"]
```

Khoanh vùng nguyên nhân của một lần mount không mong muốn:

```mermaid
flowchart TD
  P{"Profiler trong khối báo phase mount sau khi cha render?"} -->|Không| N["Không phải mount lại, tìm chỗ khác"]
  P -->|Có| V{"Profiler đặt ở cha, bọc quanh khối, cũng báo mount?"}
  V -->|Có| VV["Cấu trúc phía trên đổi: nhánh điều kiện, bọc thêm thẻ"]
  V -->|"Không, báo update"| K1{"Log key truyền cho khối có đổi?"}
  K1 -->|Có| KK["Key đổi: React coi là khối khác"]
  K1 -->|Không| I{"Log Object.is giữa hai lần render ra false?"}
  I -->|Có| II["Component khai báo lồng trong cha"]
  I -->|"Không, ra true"| W["Cấu trúc đổi giữa Profiler ở cha và khối: thẻ bọc theo điều kiện"]
  W --> WW["Dời Profiler ở cha xuống sát khối, hoặc so cây trong panel Components"]
```
## Cách xử lý
**1. Đo.** Cách nhanh nhất khi chưa muốn sửa code là React DevTools: panel Components cho xem cây component, xem và sửa props, state {e20}, khung bên phải hiện key của phần tử đang chọn, và extension trình duyệt có tính năng Highlight updates {e21}. Theo kinh nghiệm, màu tô sáng của Highlight updates không cho biết đó là mount hay update, nên vẫn phải đo `phase` {e22}. Bọc nội dung bên trong `AddressBlock` bằng `<Profiler id="address">` và ghi `phase` của `onRender`: `phase` cho biết cây vừa được mount lần đầu hay render lại do props, state, Hooks đổi {e3}. Repro đi kèm làm đúng việc này: gõ vào ô địa chỉ cho phase `update`, nhưng ngay khi cha render vì autosave thì phase là `mount`, ô địa chỉ trắng, `<input>` là node mới, và `document.activeElement` về `BODY` {e5}. Profiler phải nằm **bên trong** khối. Đặt nó ở `ProfileForm`, bọc quanh `<AddressBlock />`, thì chính Profiler là cùng type ở cùng vị trí nên được giữ lại {e1}, và nó báo `update` dù khối bên trong vừa bị gỡ rồi tạo lại. Repro đặt cả hai chỗ: Profiler ở cha báo `mount,update,update,update`, còn Profiler trong khối báo `mount,update,mount,mount` {e5}. Trên trình duyệt, ghi một trace bằng Performance panel: React Performance tracks có sự kiện Mount và Unmount cho cây con vừa được mount hay gỡ {e4}. Nếu cần đo trên production, nhớ rằng `<Profiler>` bị tắt ở bản production theo mặc định, và phải dùng bản build profiling {e3}, tức đổi `react-dom/client` thành `react-dom/profiling` {e4}.

**2. Khoanh vùng.** Có phase `mount` mới chỉ nói khối bị mount lại, chưa nói vì sao. Đi theo sơ đồ thứ hai, dùng cặp Profiler ở bước 1 làm công cụ. Nếu cấu trúc cây phía trên Profiler ở cha đổi (một nhánh điều kiện bọc thêm thẻ), chính Profiler ở cha cũng bị gỡ và mount lại, vì React hủy state khi gỡ component khỏi cây {e1}. Vậy Profiler ở cha báo `update` trong khi Profiler trong khối báo `mount` nghĩa là thay đổi nằm bên dưới Profiler ở cha: key, type, hoặc cấu trúc ngay quanh khối. Để tách key với type, tạm thêm vào `ProfileForm` một `console.log` in giá trị key truyền cho khối ở mỗi lần render. Key đổi thì React coi là khối khác, vì key là một phần của vị trí {e1}. Key không đổi thì xét type: thêm một ref giữ giá trị `AddressBlock` của lần render trước rồi log `Object.is(prev, AddressBlock)`. Kết quả luôn là `false` nghĩa là mỗi lần render tạo một component mới. Repro đếm được 3 định danh khác nhau cho 3 lần render của cha {e5}. Đây chính là Pitfall react.dev cảnh báo: mỗi lần render tạo một hàm component khác, React thấy một component khác ở cùng vị trí nên reset toàn bộ state bên dưới {e1}. Lint `static-components` mô tả đúng hệ quả: React gỡ component cũ, mount component mới, hủy toàn bộ state và node DOM {e2}. Khi node đang focus bị gỡ khỏi DOM, HTML Standard chuyển vùng focus của document về viewport mà không bắn sự kiện blur {e14}. Lúc đó `document.activeElement` trả về `body`, hoặc `documentElement` nếu trang không có `body` {e8}.

Còn nhánh cuối của sơ đồ: Profiler ở cha báo `update`, key không đổi, `Object.is` ra `true` mà Profiler trong khối vẫn báo `mount`. Khi đó cấu trúc đổi ở đoạn giữa Profiler ở cha và khối, ví dụ một thẻ bọc theo điều kiện nằm dưới Profiler ở cha: phần phía trên Profiler không đổi nên nó được giữ, còn cấu trúc quanh khối khác đi nên React gỡ khối và hủy state {e1}. Repro có biến thể này: một `<div>` chỉ bọc khối khi trạng thái là "đã lưu nháp", định danh và key không đổi, Profiler ở cha báo `mount,update,update,update`, còn Profiler trong khối báo `mount,update,mount,update` và ô địa chỉ trắng {e5}. Để tìm thẻ bọc, dời Profiler ở cha xuống sát `<AddressBlock />` rồi đo lại, hoặc so cây quanh khối trong panel Components giữa hai lần render {e20}.

Điều này cũng giải thích vì sao lỗi "không đều". `AddressBlock` giữ state riêng, nên gõ địa chỉ chỉ làm khối con render, và khối chỉ trắng khi cha render vì lý do khác như autosave {e5}. `ContactBlock` đọc state ở cha, nên mỗi phím gõ làm cha render và ô mất focus ngay {e5}. Đây là một lỗi [[Reconciliation]], không phải lỗi key.

**3. Sửa.** Khai báo component ở mức module và truyền dữ liệu qua props, đúng lời khuyên của react.dev {e1} và của lint `static-components` {e2}. Với form, `AddressBlock` nhận `value`, `onChange`, `country` qua props. Bọc `memo` để lần render do autosave không chạm tới khối, vì `memo` bỏ qua render khi props không đổi {e11}. Muốn vậy `onChange` phải giữ cùng tham chiếu, vì `memo` so từng prop với giá trị cũ bằng `Object.is` {e11}. Hàm set của `useState` có định danh ổn định {e15}, nên truyền thẳng nó, hoặc bọc hàm xử lý bằng `useCallback` như tài liệu `memo` hướng dẫn {e11}. Repro cho thấy bản này giữ chữ, giữ node, giữ focus, chỉ mount 1 lần, và lần render do autosave bị bỏ qua hẳn {e5}.

**4. Kiểm lại và chặn tái phát.** Chạy lại kịch bản: gõ ở cả hai khối, chờ autosave, đổi quốc gia. Profiler trong khối chỉ được báo `mount` một lần rồi toàn `update` {e5}. Bật lint `static-components`, rule này nằm trong preset recommended của `eslint-plugin-react-hooks` {e7}. Nó bắt được chính lỗi mà code review đã bỏ sót. Trên production, đo tự động thay vì chờ người dùng báo lỗi. Đặt trong khối một effect với dependency rỗng, effect này chạy khi khối được mount {e16}. Effect tăng một bộ đếm số lần mount của khối trong phiên điền form, và bộ đếm được gửi về hệ thống analytics bằng `navigator.sendBeacon` khi người dùng rời trang {e17}. Chỉ tính số đo từ bản production, vì ở development có Strict Mode React chạy thêm một vòng setup và cleanup {e16}. Repro dùng đúng bộ đếm này: bản lỗi mount 3 lần trong một lần điền, bản sửa mount 1 lần {e5}. Ngưỡng so trước và sau deploy: số phiên có hơn một lần mount cho mỗi lần vào bước địa chỉ phải về 0, trừ các lần reset có chủ đích bằng `key`.
## Bẫy: cách sửa hiển nhiên mà sai
Ba cách dưới đây hay được thử vì trông như sửa được lỗi {e12}. Thật ra key cố định không có tác dụng gì, đưa state lên cha chỉ giữ được chữ, còn `useMemo` giữ được chữ và focus nhưng sinh ra lỗi mới {e5}.

**Thêm `key` cố định.** Thêm `key="address"` vào `<AddressBlock />` cho chắc. Key chỉ thay thứ tự trong cha bằng chính nó khi xác định vị trí {e1}. Type vẫn là một hàm mới mỗi lần, nên React vẫn thấy một component khác. Repro có biến thể này, và nó trắng dữ liệu, mất focus y như bản gốc {e5}.

**Đưa state lên cha nhưng vẫn khai báo lồng.** Dữ liệu không mất nữa vì state nằm ở `ProfileForm`. Nhưng component vẫn bị gỡ rồi mount lại {e2}. Tệ hơn, mỗi phím gõ giờ làm cha render, nên ô bị thay và mất focus ngay sau phím đầu tiên. Repro cho thấy chữ còn nhưng `<input>` là node mới và `activeElement` là `BODY` sau mỗi lần gõ {e5}. Đây chính là triệu chứng của `ContactBlock`.

**Bọc component lồng bằng `useMemo` để giữ định danh.** `const AddressBlock = useMemo(() => function AddressBlock() {…}, [])` giữ được focus, nhưng closure bị đóng băng ở lần render đầu. Repro đổi quốc gia sang US mà khối vẫn hiện VN {e5}. Thêm `country` vào dependency thì khối lại mount mỗi lần đổi quốc gia. Và `useMemo` chỉ là tối ưu: react.dev nói không được dựa vào nó để code chạy đúng, React có thể bỏ cache, ví dụ khi component suspend lúc mount lần đầu {e13}. Bỏ cache là component mới, là mount lại.
## Đánh đổi
- **Tách ra ngoài và truyền props.** Đây là cách sửa đúng, nhưng danh sách props dài ra và bạn phải truyền qua nhiều tầng, một dạng [[Prop drilling]] {e10}. react.dev vẫn khuyên bắt đầu bằng props, vì luồng dữ liệu rõ ràng, còn Context dùng khi nhiều component ở sâu cần cùng dữ liệu {e10}.
- **Gọi như hàm trả JSX.** Giữ closure bằng `renderAddress()` viết thường, không có Hook bên trong: không còn component type nào để đổi, nên không mount lại {e5}. Cái giá là mất ranh giới component: hàm chạy lại theo mọi lần cha render {e5}, và không bọc được bằng `memo` vì `memo` nhận một component {e23}. Nếu sau này ai đó thêm Hook vào rồi gọi nó trong điều kiện hay vòng lặp thì vi phạm Rules of Hooks, và React nói component chỉ được dùng trong JSX, không gọi như hàm thường {e6}. Hợp với mảnh JSX nhỏ, không state, chỉ dùng ở một chỗ.
- **Đưa state lên cha.** Form nhiều bước thường cần việc này để gửi dữ liệu của mọi bước và để khối bị ẩn không mất dữ liệu. Nhưng nó không sửa được việc mount lại {e5}. Mỗi phím gõ làm cả form render, nên phải đi kèm tách component và `memo` để các khối khác bỏ qua render {e11}.
- **Giữ dữ liệu của bước bị ẩn bằng `<Activity>`.** Trên React 19.2 trở lên, `<Activity>` có hai chế độ `visible` và `hidden` {e19}. Bước bị ẩn được che bằng `display: none`, giữ state và DOM, rồi được khôi phục khi hiện lại {e18}. Cái giá: DOM và state của mọi bước ẩn vẫn nằm trong trang, khối ẩn vẫn render lại khi props đổi dù ở độ ưu tiên thấp hơn, và effect của nó bị cleanup khi ẩn rồi tạo lại khi hiện {e18}. Tự ẩn bằng CSS cũng giữ state vì component không bị gỡ khỏi cây, nhưng react.dev nói cách này có thể rất chậm khi cây bị ẩn lớn và nhiều node DOM {e1}. State vẫn nằm trong từng bước, nên nếu lúc submit cần dữ liệu của mọi bước thì vẫn phải đưa state lên cha hoặc một store chung.
- **Bọc `memo` cho khối.** Chỉ đáng khi khối render lại thường xuyên với đúng props cũ và phần render tốn kém {e11}. Nếu một prop luôn khác ở mỗi lần render, ví dụ object hay hàm viết ngay trong lúc render, thì `memo` hoàn toàn vô ích {e11}. Khối nhỏ, render rẻ thì chỉ cần tách ra ngoài, không cần `memo` và `useCallback`.
- **Khi nào muốn reset.** Có lúc reset là đúng ý, ví dụ form chuyển sang hồ sơ khác. Khi đó dùng `key` có chủ đích theo id hồ sơ {e1}, đừng dựa vào một component bị tạo lại.
## Câu đào sâu
- **Một đồng nghiệp đặt `<Profiler id="address">` trong `ProfileForm`, bọc quanh `<AddressBlock />`, thấy phase `update` khi autosave chạy và kết luận khối không bị mount lại. Sai ở đâu?** Profiler ở cha là cùng type ở cùng vị trí nên React giữ nó {e1}. React gọi `onRender` mỗi khi component trong cây được đo cập nhật {e3}, nên Profiler này báo `update` dù bản thân khối vừa bị gỡ rồi tạo lại. Repro đo đúng tình huống này: Profiler ở cha báo `mount,update,update,update`, Profiler trong khối báo `mount,update,mount,mount` {e5}. Phải đặt Profiler bên trong khối, hoặc dùng cặp hai Profiler để khoanh vùng.
- **Lỗi chỉ ở khoảng 3% phiên và người dùng ít khi báo {e9}. Sau khi deploy, bạn thu số đo tự động nào để chứng minh số lần mount lại đã về 0?** Bộ đếm mount bằng effect dependency rỗng trong khối, chạy mỗi lần khối mount {e16}, gửi về analytics bằng `navigator.sendBeacon` khi rời trang {e17}. Bộ đếm này chạy ở bản production thường, không cần bản profiling. Nếu muốn có `<Profiler>` và Performance tracks trên production cho một nhóm nhỏ người dùng, dùng bản build profiling bằng cách đổi `react-dom/client` thành `react-dom/profiling`, thường qua alias của bundler {e4}, chấp nhận thêm overhead {e3}.
- **Bật React Compiler có tự sửa lỗi này không?** Không nên trông vào nó. `static-components` là một lint lấy từ chẩn đoán của Compiler, và khi phát hiện vi phạm, Compiler bỏ qua component đó thay vì tối ưu nó {e7}. Phải sửa code theo lint.
- **Hai nhánh điều kiện cùng render `<AddressBlock />` khai báo đúng ở mức module, nhưng một nhánh bọc thêm `<div>`, có bị reset không?** Có. Cấu trúc cây phải khớp giữa hai lần render, khác cấu trúc thì React gỡ component và hủy state {e1}.
- **Form chỉ render bước hiện tại. Người dùng sang bước 3 rồi quay lại bước 2 thì `AddressBlock`, dù đã khai báo đúng ở mức module, mất dữ liệu. Ngoài đưa state lên cha, trên React 19.2 có cách nào, và nó ảnh hưởng gì tới bộ đếm mount?** Bỏ render có điều kiện, bọc từng bước trong một `<Activity>` có `mode` là `visible` cho bước hiện tại và `hidden` cho các bước khác: bước bị ẩn giữ state và DOM {e18}. Khi ẩn, React cleanup effect của các con, khi hiện lại thì khôi phục state và tạo lại effect {e18}. Vì vậy bộ đếm bằng effect dependency rỗng tăng mỗi lần người dùng quay lại bước, dù khối không mất state. react.dev khuyên coi Activity bị ẩn như đã unmount {e18}, nên ngưỡng ở bước 4 tính theo mỗi lần vào bước địa chỉ vẫn đúng nghĩa.
## Trả lời mẫu 60 giây
Triệu chứng mất focus và trắng dữ liệu không đều cho thấy khối con bị mount lại, nên tôi đo trước. Tôi đặt Profiler bên trong khối, không phải ở cha, và xem phase: sau khi cha render mà phase là mount thì khối đã bị gỡ và tạo lại {e3}. Một Profiler ở cha vẫn báo update thì cấu trúc phía trên không đổi. Tiếp theo tôi log key và định danh hàm component. Hàm đổi mỗi lần render, nên React thấy một type mới và hủy cả state lẫn node DOM {e2}. Cách sửa là đưa component ra mức module và truyền qua props, chấp nhận danh sách props dài hơn, chỉ thêm memo cho khối nặng {e11}. Key cố định hay đưa state lên cha vẫn mất focus {e5}. Hàm trả JSX chỉ hợp với mảnh nhỏ không state, vì không memo được. Cuối cùng tôi bật lint static-components {e7} và đếm số lần mount mỗi phiên trên production.
:::

:::en
# A multi-step form loses focus while typing and sometimes wipes data: components declared inside a parent component
## Scenario
Suppose a multi-step profile form in production receives inconsistent bug reports: an input loses focus while the user is typing, and an address block sometimes wipes the data already entered. Code review finds no wrong `key`. Inside `ProfileForm` there are several child components such as `AddressBlock` and `ContactBlock` declared right in the parent's body so they can share its closure (the selected country, the validation function).

The problem statement adds: the form autosaves a draft every 5 seconds and shows a "draft saved" line, and about 3% of form sessions report this kind of bug {e9}. `ContactBlock` reads state held in `ProfileForm`, while `AddressBlock` keeps its own address state.
## Question
How do you prove with tools that the child block is being remounted rather than its key or position changing, and which fix do you choose between moving the component out, calling it as a function that returns JSX, or lifting state to the parent, with the cost of each?
## Diagram
Every time `ProfileForm` renders, the line `function AddressBlock() {…}` creates a new function, which is a new component type at the same position {e1}.

```mermaid
flowchart TD
  R["ProfileForm re-renders (autosave, typing in a field whose state is in the parent)"] --> F["Creates a new AddressBlock function"]
  F --> T{"Same type as last time?"}
  T -->|"No, a different function"| U["Unmount the old AddressBlock"]
  U --> M["Mount the new AddressBlock"]
  M --> D["Old input removed, new input created"]
  D --> X["Focus lost, child state back to its initial value"]
  T -->|"Yes (declared at module level)"| K["Keeps state and DOM node"]
```

Narrowing down the cause of an unexpected mount:

```mermaid
flowchart TD
  P{"Profiler inside the block reports phase mount after the parent renders?"} -->|No| N["Not a remount, look elsewhere"]
  P -->|Yes| V{"Does a Profiler in the parent, wrapped around the block, also report mount?"}
  V -->|Yes| VV["Structure above changed: conditional branch, extra wrapper"]
  V -->|"No, it reports update"| K1{"Does the logged key passed to the block change?"}
  K1 -->|Yes| KK["Key changed: React treats it as a different block"]
  K1 -->|No| I{"Does the logged Object.is between two renders give false?"}
  I -->|Yes| II["Component declared inside the parent"]
  I -->|"No, it gives true"| W["Structure changed between the parent Profiler and the block: conditional wrapper"]
  W --> WW["Move the parent Profiler down next to the block, or compare the tree in the Components panel"]
```
## How to approach it
**1. Measure.** The quickest check before changing any code is React DevTools: the Components panel lets you inspect the component tree and view and edit props and state {e20}, the right-hand pane shows the key of the selected element, and the browser extension has a Highlight updates feature {e21}. In my experience, the Highlight updates flash does not tell you whether it was a mount or an update, so you still need to measure `phase` {e22}. Wrap the content inside `AddressBlock` with `<Profiler id="address">` and record the `phase` from `onRender`: `phase` tells you whether the tree has just been mounted for the first time or re-rendered due to a change in props, state or Hooks {e3}. The accompanying repro does exactly this: typing into the address field gives phase `update`, but as soon as the parent renders because of autosave the phase is `mount`, the address field is empty, the `<input>` is a new node, and `document.activeElement` falls back to `BODY` {e5}. The Profiler must sit **inside** the block. Put it in `ProfileForm`, wrapped around `<AddressBlock />`, and the Profiler itself is the same type at the same position, so it is kept {e1}, and it reports `update` even though the block inside was just torn down and recreated. The repro places it in both spots: the Profiler in the parent reports `mount,update,update,update`, while the Profiler inside the block reports `mount,update,mount,mount` {e5}. In the browser, record a trace with the Performance panel: React Performance tracks have Mount and Unmount events for a subtree that was just mounted or unmounted {e4}. If you need to measure in production, remember that `<Profiler>` is disabled in the production build by default and you need a profiling build {e3}, which means replacing `react-dom/client` with `react-dom/profiling` {e4}.

**2. Narrow it down.** A `mount` phase only says the block was remounted, not why. Follow the second diagram, using the pair of Profilers from step 1 as the tool. If the tree structure above the parent Profiler changed (a conditional branch adds a wrapper), the Profiler in the parent is itself removed and mounted again, because React destroys state when it removes a component from the tree {e1}. So a Profiler in the parent reporting `update` while the Profiler inside the block reports `mount` means the change is below the parent Profiler: the key, the type, or the structure right around the block. To separate key from type, temporarily add a `console.log` to `ProfileForm` that prints the key passed to the block on every render. If the key changed, React treats it as a different block, because the key is part of the position {e1}. If the key is unchanged, look at the type: add a ref that holds the previous render's `AddressBlock` and log `Object.is(prev, AddressBlock)`. If it is always `false`, every render creates a new component. The repro counts 3 distinct identities for 3 renders of the parent {e5}. This is exactly the Pitfall react.dev warns about: each render creates a different component function, React sees a different component at the same position and resets all state below {e1}. The `static-components` lint describes the consequence precisely: React unmounts the old component and mounts the new one, destroying all state and DOM nodes {e2}. When the focused node is removed from the DOM, the HTML Standard moves the document's focused area to the viewport without firing a blur event {e14}. At that point `document.activeElement` returns `body`, or `documentElement` if the page has no `body` {e8}.

Then the last branch of the diagram: the Profiler in the parent reports `update`, the key is unchanged, `Object.is` gives `true`, yet the Profiler inside the block still reports `mount`. In that case the structure changed between the parent Profiler and the block, for example a conditional wrapper placed below the parent Profiler: the part above the Profiler is unchanged so it is kept, while the structure around the block differs, so React removes the block and destroys its state {e1}. The repro has this variant: a `<div>` wraps the block only when the status is "draft saved", the identity and key are unchanged, the Profiler in the parent reports `mount,update,update,update`, while the Profiler inside the block reports `mount,update,mount,update` and the address field is empty {e5}. To find the wrapper, move the parent Profiler down right next to `<AddressBlock />` and measure again, or compare the tree around the block in the Components panel between two renders {e20}.

This also explains why the bug is "inconsistent". `AddressBlock` keeps its own state, so typing an address only re-renders the child, and the block is only wiped when the parent renders for another reason such as autosave {e5}. `ContactBlock` reads state in the parent, so every keystroke re-renders the parent and the field loses focus immediately {e5}. This is a [[Reconciliation]] bug, not a key bug.

**3. Fix.** Declare components at module level and pass data through props, as both react.dev {e1} and the `static-components` lint {e2} advise. For the form, `AddressBlock` receives `value`, `onChange` and `country` as props. Wrap it in `memo` so the autosave render does not touch the block, because `memo` skips re-rendering when props are unchanged {e11}. For that, `onChange` must keep the same reference, because `memo` compares each prop with its previous value using `Object.is` {e11}. The `useState` set function has a stable identity {e15}, so pass it directly, or wrap the handler in `useCallback` as the `memo` docs suggest {e11}. The repro shows this version keeps the text, the node and the focus, mounts only 1 time, and the autosave render is skipped entirely {e5}.

**4. Verify and prevent regressions.** Rerun the scenario: type in both blocks, wait for autosave, change the country. The Profiler inside the block must report `mount` once and only `update` afterwards {e5}. Turn on the `static-components` lint, which is part of the recommended preset of `eslint-plugin-react-hooks` {e7}. It catches exactly the bug code review missed. In production, measure automatically instead of waiting for user reports. Put an Effect with empty dependencies inside the block, which runs when the block mounts {e16}. The Effect increments a counter of how many times the block mounted during the form session, and the counter is sent to the analytics system with `navigator.sendBeacon` when the user leaves the page {e17}. Count only production data, because in development Strict Mode makes React run one extra setup and cleanup cycle {e16}. The repro uses exactly this counter: the buggy version mounts 3 times in one fill, the fixed version mounts 1 time {e5}. The before/after threshold: the number of sessions with more than one mount per visit to the address step must drop to 0, except deliberate resets with a `key`.
## Trap: the obvious fix that is wrong
The three fixes below are often tried because they look like they fix the bug {e12}. In fact a fixed key does nothing, lifting state only keeps the text, and `useMemo` keeps the text and the focus but introduces a new bug {e5}.

**Adding a fixed `key`.** Adding `key="address"` to `<AddressBlock />` just to be safe. A key only replaces the order within the parent with itself when determining position {e1}. The type is still a new function every time, so React still sees a different component. The repro has this variant, and it wipes data and loses focus exactly like the original {e5}.

**Lifting state to the parent but still declaring the component inside.** Data is no longer lost because state lives in `ProfileForm`. But the component is still unmounted and mounted again {e2}. Worse, every keystroke now re-renders the parent, so the field is replaced and loses focus right after the first keystroke. The repro shows the text survives but the `<input>` is a new node and `activeElement` is `BODY` after each keystroke {e5}. This is exactly the `ContactBlock` symptom.

**Wrapping the nested component in `useMemo` to keep its identity.** `const AddressBlock = useMemo(() => function AddressBlock() {…}, [])` keeps focus, but the closure is frozen at the first render. The repro switches the country to US and the block still shows VN {e5}. Add `country` to the dependencies and the block remounts every time the country changes. And `useMemo` is only an optimization: react.dev says not to rely on it for correctness, and React may throw away the cache, for example when the component suspends during the initial mount {e13}. A dropped cache means a new component, which means a remount.
## Trade-offs
- **Moving the component out and passing props.** This is the correct fix, but the props list grows and you have to pass it through several levels, a form of [[Prop drilling]] {e10}. react.dev still recommends starting with props because the data flow is explicit, and using Context when many deep components need the same data {e10}.
- **Calling it as a function that returns JSX.** Keep the closure with a lowercase `renderAddress()` that has no Hooks inside: there is no component type left to change, so nothing remounts {e5}. The cost is losing the component boundary: the function runs again on every parent render {e5}, and it cannot be wrapped in `memo` because `memo` takes a component {e23}. If someone later adds a Hook and calls it in a condition or a loop, that violates the Rules of Hooks, and React says components should only be used in JSX, not called as regular functions {e6}. It suits a small, stateless JSX fragment used in one place.
- **Lifting state to the parent.** Multi-step forms usually need this anyway, to submit every step's data and so a hidden block does not lose its data. But it does not fix the remount {e5}. Every keystroke re-renders the whole form, so it must come with moving components out and `memo` so other blocks skip rendering {e11}.
- **Keeping a hidden step's data with `<Activity>`.** On React 19.2 and later, `<Activity>` has two modes, `visible` and `hidden` {e19}. A hidden step is hidden with `display: none`, keeps its state and DOM, and is restored when shown again {e18}. The cost: the DOM and state of every hidden step stay in the page, a hidden block still re-renders when its props change, albeit at a lower priority, and its Effects are cleaned up when hidden and re-created when shown {e18}. Hiding it yourself with CSS also keeps state because the component is not removed from the tree, but react.dev says this can get very slow when the hidden trees are large and contain many DOM nodes {e1}. State still lives inside each step, so if submit needs every step's data you still have to lift state to the parent or a shared store.
- **Wrapping the block in `memo`.** It is only worth it when the block re-renders often with the same exact props and its rendering is expensive {e11}. If a prop is always different on every render, such as an object or a function defined during rendering, `memo` is completely useless {e11}. A small block that is cheap to render only needs to be moved out, without `memo` or `useCallback`.
- **When you want a reset.** Sometimes a reset is the intent, for example when the form switches to a different profile. Then use a deliberate `key` based on the profile id {e1}, and do not rely on a component being recreated.
## Follow-up questions
- **A colleague puts `<Profiler id="address">` in `ProfileForm`, wrapped around `<AddressBlock />`, sees phase `update` when autosave runs and concludes the block is not remounted. What is wrong?** The Profiler in the parent is the same type at the same position, so React keeps it {e1}. React calls `onRender` every time components within the profiled tree update {e3}, so this Profiler reports `update` even though the block itself was just torn down and recreated. The repro measures exactly this: the Profiler in the parent reports `mount,update,update,update`, the Profiler inside the block reports `mount,update,mount,mount` {e5}. Put the Profiler inside the block, or use the pair of Profilers to narrow things down.
- **The bug affects only about 3% of sessions and users rarely report it {e9}. After deploying, what automatic measurement do you collect to prove remounts dropped to 0?** A mount counter using an Effect with empty dependencies inside the block, which runs every time the block mounts {e16}, sent to analytics with `navigator.sendBeacon` when the user leaves the page {e17}. This counter works in the regular production build, no profiling build needed. If you want `<Profiler>` and the Performance tracks in production for a small group of users, use the profiling build by replacing `react-dom/client` with `react-dom/profiling`, usually through a bundler alias {e4}, and accept the extra overhead {e3}.
- **Does turning on React Compiler fix this by itself?** Do not count on it. `static-components` is a lint taken from Compiler diagnostics, and when it detects a violation the Compiler skips that component instead of optimizing it {e7}. You have to fix the code as the lint says.
- **Two conditional branches both render an `<AddressBlock />` correctly declared at module level, but one branch adds a `<div>` wrapper. Is state reset?** Yes. The tree structure must match between renders, and when it differs React removes the component and destroys its state {e1}.
- **The form only renders the current step. The user goes to step 3 and back to step 2, and `AddressBlock`, although correctly declared at module level, has lost its data. Besides lifting state, what option do you have on React 19.2, and how does it affect the mount counter?** Drop the conditional rendering and wrap each step in an `<Activity>` whose `mode` is `visible` for the current step and `hidden` for the others: a hidden step keeps its state and DOM {e18}. When hidden, React cleans up the children's Effects, and when shown again it restores their state and re-creates their Effects {e18}. So the counter based on an Effect with empty dependencies goes up every time the user returns to the step, even though the block keeps its state. react.dev advises thinking of hidden Activities as being unmounted {e18}, so the step 4 threshold, counted per visit to the address step, still holds.
## 60-second model answer
Inconsistent focus loss and data wiping suggest the child block is being remounted, so I measure first. I put a Profiler inside the block, not in the parent, and check the phase: mount after the parent renders means the block was torn down and recreated {e3}. A parent-level Profiler still reporting update means the structure above is unchanged. Next I log the key and the component function's identity. The function changes every render, so React sees a new type and destroys both state and DOM nodes {e2}. The fix is to move the component to module level and pass props, accepting a longer props list, with memo only for heavy blocks {e11}. A fixed key or lifting state still loses focus {e5}. A JSX-returning function only suits small stateless fragments, since it cannot be memoized. Finally I enable the static-components lint {e7} and count mounts per session in production.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/learn/preserving-and-resetting-state
  ghi-chu: Pitfall "you should not nest component function definitions" nói mỗi lần render tạo một hàm component khác, React thấy component khác ở cùng vị trí nên reset toàn bộ state bên dưới, khuyên khai báo component ở mức trên cùng. Trang cũng nói React giữ state khi cùng component ở cùng vị trí, key là một phần của vị trí, cấu trúc cây khác thì state bị hủy, và dùng key để reset form có chủ đích.
- id: e2
  loai: nguon
  url: https://react.dev/reference/eslint-plugin-react-hooks/lints/static-components
  ghi-chu: Lint static-components nói component khai báo trong component khác được tạo lại mỗi lần render, React coi là component type mới, gỡ cái cũ, mount cái mới, hủy toàn bộ state và node DOM, và khuyên truyền props thay vì khai báo lồng để đọc biến cục bộ.
- id: e3
  loai: nguon
  url: https://react.dev/reference/react/Profiler
  ghi-chu: React gọi onRender mỗi khi component trong cây được đo cập nhật. Tham số phase của onRender cho biết cây vừa được mount lần đầu hay render lại do props, state, Hooks đổi. Profiling bị tắt ở bản production theo mặc định, muốn đo phải dùng bản build production có bật profiling.
- id: e4
  loai: nguon
  url: https://react.dev/reference/dev-tools/react-performance-tracks
  ghi-chu: React Performance tracks chỉ có ở bản development và bản profiling. Track Components có sự kiện Mount và Unmount cho cây con vừa được mount hay gỡ. Muốn dùng bản profiling thì đổi react-dom/client thành react-dom/profiling, nên làm qua alias của bundler.
- id: e5
  loai: chay
  repro: repro/react-03/
- id: e6
  loai: nguon
  url: https://react.dev/reference/rules/react-calls-components-and-hooks
  ghi-chu: Rules of React nói component chỉ được dùng trong JSX, không gọi như hàm thường, và nếu component có Hook thì gọi trực tiếp trong vòng lặp hay điều kiện dễ vi phạm Rules of Hooks.
- id: e7
  loai: nguon
  url: https://react.dev/reference/eslint-plugin-react-hooks
  ghi-chu: Trang liệt kê static-components trong các rule của preset recommended của eslint-plugin-react-hooks, nói các lint gồm cả vấn đề do React Compiler phát hiện, và khi phát hiện vi phạm thì Compiler bỏ qua component đó.
- id: e8
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Document/activeElement
  ghi-chu: MDN nói khi không có phần tử nào focus thì document.activeElement là Document.body hoặc Document.documentElement.
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: nguon
  url: https://react.dev/learn/passing-data-deeply-with-context
  ghi-chu: Trang nói truyền props có thể dài dòng và bất tiện khi phải đi qua nhiều component ở giữa, nhưng vẫn khuyên bắt đầu bằng props vì luồng dữ liệu rõ ràng, và Context cho component ở sâu đọc dữ liệu mà không cần truyền props.
- id: e11
  loai: nguon
  url: https://react.dev/reference/react/memo
  ghi-chu: Tài liệu memo nói memo cho phép bỏ qua render lại component khi props không đổi, React so từng prop với giá trị cũ bằng Object.is, hàm truyền cho component memo thì khai báo ngoài component hoặc dùng useCallback. Trang cũng nói memo chỉ đáng khi component render lại thường xuyên với đúng props cũ và render tốn kém, và memo hoàn toàn vô ích nếu props luôn khác, như object hay hàm định nghĩa trong lúc render.
- id: e12
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm rằng ba cách sửa này hay được thử vì trông như sửa được lỗi, chưa có nguồn thống kê. Mỗi cách làm mất triệu chứng nào (key cố định không có tác dụng, đưa state lên cha chỉ giữ chữ, useMemo giữ chữ và focus nhưng đóng băng closure) thì đã có repro ở e5 và nguồn ở e1, e2, e13.
- id: e13
  loai: nguon
  url: https://react.dev/reference/react/useMemo
  ghi-chu: Tài liệu useMemo nói chỉ được dựa vào useMemo như một tối ưu hiệu năng, code không chạy đúng khi bỏ nó thì phải sửa gốc, và React có thể bỏ cache, ví dụ khi component suspend lúc mount lần đầu.
- id: e14
  loai: nguon
  url: https://html.spec.whatwg.org/multipage/infrastructure.html
  ghi-chu: HTML Standard, removing steps. Nếu vùng focus của document là node vừa bị gỡ thì đặt vùng focus về viewport của document, và bước này không chạy các bước unfocus hay focus nên không bắn sự kiện blur hay change.
- id: e15
  loai: nguon
  url: https://react.dev/reference/react/useState
  ghi-chu: Tài liệu useState nói hàm set có định danh ổn định, nên thường được bỏ khỏi dependency của Effect.
- id: e16
  loai: nguon
  url: https://react.dev/reference/react/useEffect
  ghi-chu: Tài liệu useEffect nói code setup chạy khi component được thêm vào trang (mount), Effect với dependency rỗng không chạy lại khi props hay state đổi, và khi bật Strict Mode ở development React chạy thêm một vòng setup và cleanup trước lần setup thật.
- id: e17
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/Navigator/sendBeacon
  ghi-chu: MDN nói sendBeacon gửi bất đồng bộ một request HTTP POST chứa ít dữ liệu tới server, dành cho code analytics và chẩn đoán, thường dùng khi người dùng rời trang.
- id: e18
  loai: nguon
  url: https://react.dev/reference/react/Activity
  ghi-chu: Activity ẩn và khôi phục UI cùng state của các con. Khi hidden, React ẩn con bằng display none, hủy Effect của chúng, con vẫn render lại theo props mới ở độ ưu tiên thấp hơn, DOM của con được giữ. Khi visible lại, React khôi phục state cũ và tạo lại Effect. Trang khuyên coi Activity bị ẩn như đã unmount.
- id: e19
  loai: nguon
  url: https://react.dev/blog/2025/10/01/react-19-2
  ghi-chu: Bài phát hành React 19.2 giới thiệu Activity và nói ở React 19.2, Activity có hai chế độ visible và hidden.
- id: e20
  loai: nguon
  url: https://react.dev/learn/react-developer-tools
  ghi-chu: Trang React Developer Tools nói công cụ này dùng để xem component React, sửa props và state, tìm vấn đề hiệu năng, và có hai panel Components, Profiler.
- id: e21
  loai: nguon
  url: https://github.com/facebook/react/blob/main/packages/react-devtools/CHANGELOG.md
  ghi-chu: Changelog của React DevTools ghi bản 4.2.0 thêm tính năng Highlight updates cho extension trình duyệt, và một bản sau thêm badge key cho phần tử đang xem ở khung bên phải.
- id: e22
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm khi dùng React DevTools. Changelog (e21) chỉ ghi tính năng Highlight updates được thêm vào, không có tài liệu chính thức mô tả chi tiết nó tô sáng gì, nên việc nó không phân biệt mount với update chưa được kiểm bằng nguồn.
- id: e23
  loai: nguon
  url: https://react.dev/reference/react/memo
  ghi-chu: "Chữ ký memo(SomeComponent, arePropsEqual?) nhận một component và trả về component đã memo hóa."
:::
