# Ôn phỏng vấn Senior Frontend: React (React 19.x)

**Cách dùng trang này.** Mỗi mục gồm cơ chế, sơ đồ, một tình huống thực chiến theo nhịp *đo → khoanh vùng → sửa → kiểm lại*, câu hỏi kèm câu hỏi dồn, rồi bẫy và đánh đổi. Lần đầu nên đọc tuần tự, mỗi buổi 3–4 mục. Trước buổi phỏng vấn chỉ cần đọc bảng "Ôn nhanh 1 trang" ở cuối. Mọi khẳng định đều lấy từ bộ bài đã kiểm trong `content/cau-hoi/react/` hoặc từ tài liệu chính thức có link ở mục "Đọc sâu". Câu nào có chữ "trong repro" là kết quả đo của bản tái hiện đi kèm bài gốc, không phải số liệu chung. Code mẫu trong các tình huống là minh họa rút gọn, chưa chạy nguyên văn; hành vi React mà chúng minh họa thì đã có nguồn hoặc repro.

Phiên bản tham chiếu: React 19.3 ([react.dev/blog/2026/09/09/react-19-3](https://react.dev/blog/2026/09/09/react-19-3)).

## Mục lục

0. [Bức tranh tổng: vòng đời một lần cập nhật](#0-bức-tranh-tổng-vòng-đời-một-lần-cập-nhật)
1. [Reconciliation, key và danh tính component](#1-reconciliation-key-và-danh-tính-component)
2. [Render, memo và React Compiler](#2-render-memo-và-react-compiler)
3. [Hooks và stale closure](#3-hooks-và-stale-closure)
4. [Effect và cleanup](#4-effect-và-cleanup)
5. [Concurrent rendering và Transition](#5-concurrent-rendering-và-transition)
6. [Suspense và chỗ tạo promise](#6-suspense-và-chỗ-tạo-promise)
7. [Server Components, SSR và hydration](#7-server-components-ssr-và-hydration)
8. [Quản lý state: Context, store ngoài, server state](#8-quản-lý-state-context-store-ngoài-server-state)
9. [Form, Actions và optimistic update](#9-form-actions-và-optimistic-update)
10. [Accessibility: thông báo, focus, dialog](#10-accessibility-thông-báo-focus-dialog)
11. [Testing](#11-testing)
12. [Kiến trúc component và xử lý lỗi](#12-kiến-trúc-component-và-xử-lý-lỗi)
13. [Ôn nhanh 1 trang](#13-ôn-nhanh-1-trang)
14. [Thuật ngữ Anh–Việt](#14-thuật-ngữ-anhviệt)

---

## 0. Bức tranh tổng: vòng đời một lần cập nhật

Một lần cập nhật đi qua ba bước react.dev gọi là **trigger** (kích hoạt), **render** (gọi component để tính JSX mới) và **commit** (áp thay đổi vào DOM). Render chỉ xảy ra vì hai lý do: lần render đầu, hoặc state của component hay của một tổ tiên vừa đổi. Render là đệ quy: component trả về component khác thì React render tiếp component đó. Render phải là phép tính thuần: cùng đầu vào cho cùng JSX, không sửa object đã tồn tại trước khi render. Strict Mode gọi component hai lần ở development chính để lộ chỗ không thuần.

Sau render là **reconciliation** (đối chiếu): React so cây mới với cây cũ theo vị trí, type và `key`, và chỉ đổi DOM node khi hai lần render khác nhau. Sau commit, trình duyệt **paint** (vẽ lại màn hình). `useLayoutEffect` chạy trước paint và chặn paint. `useEffect` thường chạy sau paint, nhưng nếu effect sinh ra từ một tương tác như click thì React có thể chạy nó trước paint.

Ba cơ chế chen vào vòng này:
- **Concurrent rendering** (render đồng thời): cập nhật đánh dấu là Transition hoặc qua `useDeferredValue` được render ở mức ưu tiên thấp, bị cập nhật khẩn hơn (gõ phím, click) ngắt rồi làm lại.
- **Suspense**: component đọc dữ liệu chưa sẵn thì "suspend". Cập nhật khẩn làm boundary gần nhất hiện fallback. Trong Transition, React giữ nội dung đã hiện.
- **Hydration**: `hydrateRoot` không tạo DOM mới mà gắn logic vào HTML server. Lượt render đầu ở client phải khớp HTML đó.

```mermaid
flowchart TD
  T["Trigger: render đầu, setState, dispatch, hydrateRoot"] --> P{"Loại cập nhật?"}
  P -->|"Khẩn: click, gõ phím"| R1["Render đồng bộ, không ngắt"]
  P -->|"Transition hoặc useDeferredValue"| R2["Render concurrent: nhường luồng, ngắt được, có thể bỏ"]
  R1 --> REC["Reconcile: so cây mới với cây cũ theo vị trí, type, key"]
  R2 --> REC
  R2 -. "cập nhật khẩn chen vào" .-> R1
  REC --> S{"Có component suspend?"}
  S -->|"Có, cập nhật khẩn"| FB["Suspense gần nhất hiện fallback"]
  S -->|"Có, trong Transition"| KEEP["Giữ UI cũ, isPending là true, chờ dữ liệu"]
  KEEP --> REC
  S -->|"Không"| C["Commit: áp thay đổi DOM"]
  H["Hydration: lượt render đầu phải khớp HTML server"] -.-> REC
  H -. "lệch" .-> MM["Dựng lại ở client tới Suspense gần nhất, hoặc cả root"]
  C --> LE["useLayoutEffect: chạy trước paint, chặn paint"]
  LE --> PAINT["Trình duyệt paint"]
  PAINT --> E["useEffect: thường sau paint"]
  E -. "setState trong effect: thêm một vòng" .-> T
```

**Ba câu then chốt để nói trong phỏng vấn:**
- State gắn với **vị trí trong cây**, không gắn với biến hay với component function. Đây là gốc của mọi lỗi key, reset state, mất focus.
- Mỗi lần render là một **ảnh chụp**: props, state, hàm định nghĩa trong lần render đó nhìn thấy giá trị của lần đó. Đây là gốc của stale closure.
- Concurrent không làm render **nhanh hơn**, chỉ làm nó **không chặn**. Muốn nhanh hơn thì phải giảm việc (memo, virtualization, tách state).

Đọc sâu: [Render and Commit](https://react.dev/learn/render-and-commit) · [useEffect, Caveats](https://react.dev/reference/react/useEffect) · [useLayoutEffect](https://react.dev/reference/react/useLayoutEffect)

---

## 1. Reconciliation, key và danh tính component

### Cốt lõi

React giữ state của một component chừng nào nó còn được render **ở cùng vị trí trong cây với cùng type**. Gỡ component khỏi cây thì state bị hủy. Vì vậy "danh tính" của một component do ba thứ quyết định: vị trí, type và `key`. `key` là cách bạn nói cho React biết phần tử nào trong mảng ứng với component nào, để khi phần tử bị chèn, xóa hay sắp lại thì state đi theo phần tử chứ không ở lại vị trí.

Hệ quả có ba dạng:
- **Key là index**: kéo dòng 2 lên đầu thì component ở vị trí 1 vẫn giữ state và DOM cũ, chỉ nhận props của dòng khác. Checkbox và ô ghi chú (cả state React lẫn giá trị trong DOM của uncontrolled input) nằm sai dòng. Không truyền `key` thì React cũng dùng index.
- **Key không ổn định** (`Math.random()`, id sinh trong render): key không bao giờ khớp giữa hai lần render, mọi component và DOM bị tạo lại, mất dữ liệu đang nhập và mất focus.
- **Type không ổn định**: khai báo component *bên trong* thân component cha thì mỗi lần cha render là một hàm component mới. React thấy một type khác ở cùng vị trí nên gỡ cây cũ, mount cây mới, hủy state và DOM node. react.dev có Pitfall riêng: không lồng định nghĩa component.

Chiều ngược lại cũng dùng được: đổi `key` là cách **chủ động reset** một cây con, ví dụ `<CommentBox key={userId} />` khi chuyển hồ sơ.

### Sơ đồ

```mermaid
flowchart TD
  A["Cha render lại"] --> B{"Cùng vị trí, cùng type?"}
  B -->|"Không: type là hàm mới, hoặc cấu trúc bọc quanh đổi"| U["Gỡ cây cũ, mount cây mới: mất state, DOM, focus"]
  B -->|"Có"| K{"Cùng key?"}
  K -->|"Không"| U
  K -->|"Có"| KEEP["Giữ instance: state và DOM ở lại, nhận props mới"]
  KEEP --> W{"Key là index và danh sách vừa sắp lại?"}
  W -->|"Có"| BUG["State nằm sai dòng"]
  W -->|"Không"| OK["Đúng"]
```

```mermaid
flowchart LR
  subgraph T["Trước kéo-thả, key là index"]
    P0["key 0: Gọi khách A"]
    P1["key 1: Gửi báo giá, đã tích, ghi chú đang gõ"]
  end
  subgraph S["Sau kéo-thả"]
    Q0["key 0: Gửi báo giá, state trống"]
    Q1["key 1: Gọi khách A, nhận dấu tích và ghi chú"]
  end
  P0 -->|"cùng key 0"| Q0
  P1 -->|"cùng key 1, giữ state và DOM"| Q1
```

### Tình huống thực chiến

**Danh sách ảo hóa kéo-thả, dữ liệu CSV không có id, ghi chú nhảy dòng.**

- **Đo.** Bọc mỗi dòng trong `<Profiler>` và đếm số lần `onRender` nhận `phase === "mount"`. Profiler mặc định tắt ở bản production, nên đo ở development hoặc bản build có profiling. Hai chẩn đoán: *0 lần mount mà state sai dòng* nghĩa là danh tính đang theo vị trí (key là index). *Mount lại toàn bộ* nghĩa là key không ổn định.
- **Khoanh vùng.** Kiểm key thật sự đến từ đâu. `getItemKey` của TanStack Virtual mặc định trả index, nên render bằng key của virtualizer mà không truyền `getItemKey` vẫn là dùng index dù code không có chữ index. Thư viện kéo-thả cũng cần id: `SortableContext` của dnd-kit nhận mảng id duy nhất theo đúng thứ tự render.
- **Sửa.** Gán id **một lần lúc nhập dữ liệu**, không trong render:

```js
// Chạy MỘT LẦN khi parse file, không chạy trong render.
let seq = 0;
const newId = () => globalThis.crypto?.randomUUID?.() ?? `row-${Date.now()}-${seq++}`;
const rows = parseCsv(text).map((row) => ({ ...row, id: newId() }));

const virtualizer = useVirtualizer({
  count: rows.length,
  getScrollElement: () => scrollRef.current,
  estimateSize: () => 40,
  getItemKey: (index) => rows[index].id, // mặc định là index
});
```

  Có nhánh dự phòng vì `crypto.randomUUID()` chỉ có trong secure context (HTTPS). Thêm nữa, dòng cuộn ra khỏi khung nhìn bị virtualizer gỡ khỏi cây, nên key đúng vẫn chưa đủ: state của dòng phải nâng lên store theo id ở cha.
- **Kiểm lại.** Kéo-thả phải cho 0 lần mount và state đi theo dòng. Rồi đo cái giá của store ở cha: ghi Profiler khi gõ một phím xem bao nhiêu dòng render lại. Nếu gõ chậm (INP vượt 200 ms, ngưỡng "tốt" của web.dev) thì bọc dòng bằng `memo` và giữ callback ổn định trước, sau đó mới tính tới store ngoài có selector theo id.

**Biến thể: form nhiều bước mất focus khi gõ, thỉnh thoảng trắng một khối.** Nguyên nhân là `AddressBlock` được khai báo bên trong `ProfileForm`. Có một bẫy khi đo: đặt `<Profiler>` ở cha bọc quanh `<AddressBlock />` thì Profiler đó là cùng type, cùng vị trí nên được giữ và báo `update`, dù khối bên trong vừa bị gỡ rồi tạo lại. Phải đặt Profiler *bên trong* khối. Để tách nguyên nhân key với type, log `Object.is(prevAddressBlock, AddressBlock)` giữa hai lần render. Luôn ra `false` nghĩa là mỗi lần render tạo một type mới. Cách sửa là đưa component ra mức module, truyền qua props, và bật lint `static-components` (có trong preset recommended của `eslint-plugin-react-hooks`) để chặn tái phát.

### Câu hỏi hay gặp

**H1. Vì sao dùng index làm key thì không mount lại mà state vẫn sai dòng?**
Vì key ở mỗi vị trí không đổi, React giữ nguyên component và state ở vị trí đó và chỉ truyền props mới. Index chỉ sai khi thứ tự render đổi (chèn, xóa, sắp lại). Danh sách tĩnh, dòng không giữ state thì index vẫn ổn.
- *Hỏi dồn:* "Sau này server trả id thật, đổi key sang id server được không?" → Đổi key làm dòng đó mount lại. An toàn hơn là giữ id phía client làm key, id server lưu thành một trường riêng.

**H2. Chuyển từ hồ sơ A sang B mà ô bình luận vẫn giữ chữ của A. Sửa thế nào?**
React giữ state theo vị trí, và `useState` bỏ qua `initialState` sau lần render đầu, nên `CommentBox` của B vẫn là instance của A. Đặt `key={userId}` lên **đúng cây con cần reset** (không phải cả trang, nếu cần giữ tab). Reset bằng `useEffect` thì vẫn có một lần render với giá trị cũ rồi mới render lại, và autosave có thể lưu chữ của A cho B.
- *Hỏi dồn:* "Đổi sang `useLayoutEffect` cho hết nháy?" → Hết nháy vì chạy trước paint, nhưng commit mang chữ của A vẫn xảy ra và effect autosave vẫn thấy nó. Thêm vào đó `useLayoutEffect` có thể làm chậm.

**H3. Có cách nào khỏi phải reset không?**
Có: lưu thứ khác rồi tính trong render. react.dev lấy ví dụ lưu id của mục đang chọn thay vì chính mục đó. Ở đây có thể lưu `{ userId, text }` và chỉ hiển thị `text` khi `userId` khớp hồ sơ hiện tại.
- *Hỏi dồn:* "Key có chặn được request lưu nháp của A gửi đi khi đã sang B không?" → Không. Key chỉ tạo lại state phía client. Chặn ở tầng dữ liệu: `userId` đi trong body lấy từ closure lúc gõ, server từ chối khi nó lệch với hồ sơ trong URL.

**H4. Bật React Compiler có tự sửa lỗi component lồng không?**
Không nên trông vào nó. `static-components` là lint lấy từ chẩn đoán của Compiler, và khi gặp vi phạm thì Compiler bỏ qua component đó thay vì tối ưu.
- *Hỏi dồn:* "Hai nhánh điều kiện cùng render `<AddressBlock />` khai báo đúng ở mức module, nhưng một nhánh bọc thêm `<div>`, có bị reset không?" → Có. Cấu trúc cây khác thì React gỡ component và hủy state.

### Bẫy và đánh đổi

- **Băm nội dung dòng làm key**: trùng khi hai dòng giống hệt (React cảnh báo key trùng), đổi khi người dùng sửa nội dung (mount lại, mất ghi chú).
- **Gán id trong render hoặc trong `useMemo`**: react.dev cấm sinh key trong lúc render. `useMemo` chỉ là tối ưu, React có thể bỏ cache (ví dụ khi component suspend lúc mount lần đầu), mỗi lần bỏ là một bộ id mới.
- **Thêm `key` cố định cho component lồng**: vô ích, type vẫn là hàm mới mỗi lần.
- **Bọc component lồng bằng `useMemo` để giữ định danh**: closure đóng băng ở lần render đầu, và vẫn dựa vào một cache có thể bị bỏ.
- **`<Activity mode="hidden">`** giữ state của cây bị ẩn (ẩn bằng `display: none`, hủy các Effect). Hợp với vài panel hay vài bước form, không hợp với hàng nghìn dòng ảo hóa vì DOM vẫn còn.
- **`key` để reset** hủy cả cây con: effect bên trong chạy cleanup rồi setup lại, cây nặng phải mount lại thật.
- **UUID hay bộ đếm**: UUID không trùng khi gộp dữ liệu nhưng cần secure context. Bộ đếm dễ đọc khi debug nhưng chỉ duy nhất trong phạm vi nơi nó đếm.

### Đọc sâu

- [Rendering Lists, mục key](https://react.dev/learn/rendering-lists)
- [Preserving and Resetting State](https://react.dev/learn/preserving-and-resetting-state)
- [You Might Not Need an Effect: resetting state](https://react.dev/learn/you-might-not-need-an-effect)

---

## 2. Render, memo và React Compiler

### Cốt lõi

Mặc định, component render lại mỗi khi cha của nó render lại. `memo` cho phép bỏ qua lần render đó nếu props không đổi, và nó so **từng prop bằng `Object.is`** (referential equality, so tham chiếu chứ không so nội dung). Vì thế object hay hàm tạo trong lúc render là tham chiếu mới mỗi lần, và react.dev nói thẳng: khi đó `memo` hoàn toàn vô dụng. Chỉ cần một prop "luôn mới" (kể cả `children` là JSX tạo trong cha) là đủ phá memo của cả component.

`useMemo` và `useCallback` là **tối ưu, không phải bảo đảm ngữ nghĩa**: React có thể bỏ cache. react.dev viết: nếu code không chạy đúng khi thiếu memo thì phải tìm và sửa vấn đề gốc trước. Cần phân biệt hai loại memo trong codebase: memo để tối ưu (gỡ đi thì chỉ chậm hơn) và memo che lỗi logic (gỡ đi thì effect chạy lại, vòng lặp, mất cập nhật).

**React Compiler** tự áp dụng memo lúc build cho component và hook. Mức an toàn khi bật phụ thuộc codebase tuân thủ **Rules of React** tới đâu. Compiler bỏ qua code nó thấy có thể vi phạm. Nó giữ nguyên `useMemo`, `useCallback`, `memo` viết tay, và có thể memo khác cách bạn viết tay, nên code dựa vào memo để đúng sẽ gặp effect chạy thừa hoặc thiếu.

Cách hiệu quả nhất thường **không phải thêm hook** mà là đổi cấu trúc: đưa state xuống thấp (component gõ phím tự giữ state), hoặc truyền phần không đổi qua `children`.

### Sơ đồ

```mermaid
flowchart TD
  A["Cha render lại"] --> M{"Con bọc memo?"}
  M -->|"Không"| R["Con render lại"]
  M -->|"Có"| C{"Mọi prop Object.is bằng lần trước?"}
  C -->|"Không: object, hàm, children tạo trong render"| R
  C -->|"Có"| X{"State riêng hoặc context đang đọc đổi?"}
  X -->|"Có"| R
  X -->|"Không"| SKIP["Bỏ qua render"]
```

```mermaid
flowchart LR
  S1["1. Đo baseline: Profiler bản profiling, INP p75 từ RUM"] --> S2["2. Bật lint react-hooks recommended"]
  S2 --> S3["3. Sửa vi phạm Rules of React, sửa memo che lỗi"]
  S3 --> S4["4. Bật Compiler theo thư mục, gating A/B"]
  S4 --> S5["5. So INP và tỷ lệ lỗi theo nhóm gate"]
  S5 -->|"không xấu đi"| S4
  S5 -->|"xấu đi"| S6["Tắt cổng thư mục đó, dùng use no memo để cô lập"]
```

### Tình huống thực chiến

**Đã bọc `ProductList` bằng `memo` mà vẫn render lại mỗi phím gõ.** Cha giữ state `draft` của ô tìm kiếm và truyền `style={{ padding: 8 }}`, `onSelect={(id) => ...}` inline.

- **Đo.** React DevTools Profiler, bật tùy chọn ghi lý do render, ghi ba lần gõ. Chọn `ProductList`: mục "Props changed" liệt kê `onSelect`, `style`. Muốn đo ở production thì dùng bản build profiling (`react-dom/profiling` thay cho `react-dom/client`, thường đặt qua alias của bundler). So `actualDuration` với `baseDuration` trong `onRender` để biết memo có tác dụng không.
- **Khoanh vùng.** Bọc riêng `onSelect` bằng `useCallback` mà để `style` inline thì vẫn render lại. Bọc `onSelect` với dependency `[draft]` thì hàm vẫn mới mỗi phím. Đây là chỗ phải đổi thiết kế, không phải thêm hook.
- **Sửa.** `style` hằng thì đưa ra mức module. Tách state gõ phím xuống component riêng. Nếu cha vẫn cần từ khóa cho analytics thì đọc qua ref, ghi ref trong event handler (không ghi trong render):

```jsx
const STYLE = { padding: 8 }; // cùng tham chiếu mọi lần render

function SearchBox({ draftRef }) {
  const [draft, setDraft] = useState('');
  return (
    <input
      value={draft}
      onChange={(e) => {
        draftRef.current = e.target.value; // ghi ref trong handler
        setDraft(e.target.value);
      }}
    />
  );
}

function CatalogPage() {
  const draftRef = useRef('');
  const onSelect = useCallback((id) => {
    track('select_product', { id, query: draftRef.current });
  }, []);
  return (
    <>
      <SearchBox draftRef={draftRef} />
      <ProductList items={items} style={STYLE} onSelect={onSelect} />
    </>
  );
}
```

- **Kiểm lại.** Ghi lại Profiler: `ProductList` không còn xuất hiện trong các commit lúc gõ. Thêm test đếm số lần render của `ProductList` sau vài lần gõ để một prop inline mới không phá memo lại. Sau deploy theo dõi INP p75. Nếu vẫn chậm thì tách INP thành input delay, processing duration, presentation delay rồi tìm long task bằng Performance panel.

### Câu hỏi hay gặp

**H1. `memo` + `useCallback` đã đủ chưa?**
Chưa, nếu vẫn còn một prop tạo mới mỗi lần: arrow function inline, object literal, `children` là JSX. `memo` cũng không chặn render do state riêng hay context của component đổi.
- *Hỏi dồn:* "Viết `arePropsEqual` bỏ qua các prop là hàm được không?" → react.dev cảnh báo: hàm so tự viết phải so mọi prop, kể cả hàm, vì hàm giữ props và state của cha. Bỏ qua thì con gọi hàm cũ, tức stale closure, và analytics gửi từ khóa cũ mà không ai thấy.

**H2. Mỗi dòng cần `onSelect(item.id)` riêng, gọi `useCallback` trong vòng lặp được không?**
Không, Hook không được gọi trong vòng lặp. Tách component `ProductRow` và đặt hook ở đó, hoặc truyền một `onSelect(id)` ổn định để dòng tự gọi với id. Để tô sáng dòng đang chọn, truyền `isSelected` (boolean) thay vì `selectedId`. Khi đó chỉ dòng đổi trạng thái render lại.
- *Hỏi dồn:* "Dùng `useEffectEvent` cho `onSelect` thì sao?" → Sai luật. Effect Event chỉ gọi từ Effect, không truyền cho component khác, và danh tính của nó cố ý đổi mỗi lần render.

**H3. Codebase đầy `useMemo`, bật React Compiler thế nào?**
Đo baseline trước. Bật lint `eslint-plugin-react-hooks` preset recommended (bắt vi phạm Rules of React cả khi chưa có Compiler). Sửa gốc những chỗ memo che lỗi, rồi bật dần theo thư mục có gating để A/B. Nếu test end-to-end còn mỏng thì ghim đúng phiên bản Compiler. Bằng chứng công khai: Meta Quest Store ghi nhận tải trang và chuyển trang nhanh hơn tới 12%, nhưng react.dev cũng nói kết quả của bạn có thể khác, nên phải tự đo.
- *Hỏi dồn:* "Có xóa hết `useMemo` cho gọn không?" → Không. Với code hiện có, react.dev khuyên giữ memo đang có hoặc test kỹ trước khi xóa, vì xóa có thể đổi output biên dịch.

**H4. Code vi phạm Rules of React mà lint không bắt, Compiler lỡ biên dịch thì sao?**
Cô lập bằng directive `"use no memo"` cho component nghi ngờ. Lỗi biến mất thì nhiều khả năng do vi phạm Rules of React. Directive là lối thoát tạm thời, phải có ticket và kế hoạch gỡ.
- *Hỏi dồn:* "Lỗi 'mất cập nhật' không ném exception, phát hiện thế nào?" → `onCaughtError` và `onUncaughtError` chỉ bắt lỗi được ném. Lỗi im lặng thì so tín hiệu nghiệp vụ giữa hai nhóm gate (tỷ lệ hoàn tất luồng, tải lại trang ngay sau thao tác).

### Bẫy và đánh đổi

- `memo` chỉ đáng khi component render lại thường xuyên với **đúng props cũ** và render tốn kém. Không thấy giật thì không cần.
- `useCallback` chỉ có ích trong vài trường hợp, chủ yếu là truyền cho component bọc `memo` hoặc làm dependency của effect.
- So sâu trong `arePropsEqual` có thể rất chậm và làm treo app khi dữ liệu lớn lên.
- Compiler chỉ memo component và hook, không dùng chung kết quả giữa các component. Hàm tính nặng dùng nhiều nơi vẫn cần cache riêng.
- Gating cho bật dần nghĩa là cả hai bản code nằm trong bundle trong thời gian A/B, và build thêm bước Babel.
- Lint `incompatible-library` chỉ nhận ra API trong danh sách thư viện đã biết. Store tự viết có interior mutability nằm ngoài danh sách thì không được bảo vệ.

### Đọc sâu

- [memo](https://react.dev/reference/react/memo)
- [useMemo](https://react.dev/reference/react/useMemo)
- [React Compiler: Incremental Adoption](https://react.dev/learn/react-compiler/incremental-adoption)

---

## 3. Hooks và stale closure

### Cốt lõi

Mỗi lần render là một lần gọi hàm component, nên mọi hàm định nghĩa trong lần đó (handler, callback của `setInterval`, listener của socket) là **closure** giữ props và state **của chính lần render đó**. Closure sống lâu hơn lần render tạo ra nó (interval, subscription) thì nó đọc giá trị cũ. Đó là **stale closure**.

Linter `exhaustive-deps` là người canh: mọi **reactive value** (giá trị phản ứng: props, state, biến tính trong thân component) dùng trong effect phải nằm trong dependency. Tắt lint là "nói dối" React. react.dev viết rằng tắt linter dẫn tới lỗi rất khó tìm và sửa.

Bốn lối thoát, mỗi lối cho một loại nhu cầu:
1. **Updater function** `setCount(c => c + 1)`: chỉ khi giá trị mới tính từ chính state đó.
2. **Đưa object vào trong effect / tách giá trị nguyên thủy**: khi dependency là object tạo trong render.
3. **`useEffectEvent`** (React 19.2+): tách phần "chỉ cần đọc giá trị mới nhất" khỏi phần phản ứng. Effect Event luôn thấy props và state mới nhất mà không đồng bộ lại effect, nên không nằm trong dependency.
4. **Ref** cập nhật trong effect: bản cũ hơn 19.2.

Câu hỏi thiết kế đúng là: *đổi giá trị này có nên làm effect chạy lại không?* Có thì nó phải ở dependency. Không thì tách nó ra.

### Sơ đồ

```mermaid
sequenceDiagram
  participant R1 as "Render 1 (count = 0)"
  participant FX as "Effect với deps rỗng"
  participant IV as "setInterval"
  participant R2 as "Render 2 (count = 1)"
  R1->>FX: commit, chạy effect
  FX->>IV: đăng ký callback, closure giữ count = 0
  IV->>R2: tick: setCount(0 + 1)
  IV->>R2: tick tiếp: vẫn setCount(0 + 1)
  Note over IV,R2: Callback không bao giờ thấy count mới, nên đứng ở 1
```

```mermaid
flowchart TD
  Q{"Giá trị đọc trong effect: đổi nó có nên đồng bộ lại không?"}
  Q -->|"Có, ví dụ roomId"| D["Giữ trong dependency"]
  Q -->|"Không, chỉ cần đọc mới nhất, ví dụ theme, isMuted"| E{"React 19.2 trở lên?"}
  E -->|"Có"| EE["useEffectEvent, gọi từ trong effect"]
  E -->|"Không"| REF["Ref, gán trong effect, đọc trong callback"]
  Q -->|"Chỉ là state trước đó"| UP["Updater function"]
  Q -->|"Object tạo trong render"| OBJ["Tạo object trong effect, hoặc tách giá trị nguyên thủy"]
```

### Tình huống thực chiến

**Effect WebSocket nối lại sau mỗi phím gõ vì dependency là `options` tạo trong thân component.** Có người đề xuất thêm dòng tắt `exhaustive-deps`.

- **Đo.** Network panel, lọc WS: mỗi lần nối lại là một dòng WS mới. Thêm `console.count('connect')` trong setup và `console.count('disconnect')` trong cleanup.
- **Khoanh vùng.** Tài liệu `useEffect` gợi ý log mảng deps ở hai lần render, "Store as a global variable", rồi so `Object.is(temp1[0], temp2[0])` cho từng phần tử. `options` cho `false`, `roomId` cho `true`.
- **Sửa.**

```jsx
function ChatRoom({ roomId, isMuted }) {
  const onMessage = useEffectEvent((msg) => {
    if (!isMuted) playSound(msg); // đọc isMuted mới nhất, không làm nối lại
  });
  useEffect(() => {
    const options = { serverUrl, roomId }; // tạo trong effect, không còn là dependency
    const conn = createConnection(options);
    conn.on('message', (msg) => onMessage(msg));
    conn.connect();
    return () => conn.disconnect();
  }, [roomId]); // serverUrl là hằng ngoài component
}
```

  Nếu `options` đến từ props thì destructure `serverUrl`, `roomId` ra ngoài effect và để deps là hai giá trị nguyên thủy đó.
- **Kiểm lại.** Gõ phím không tạo dòng WS mới. Đổi phòng thì đúng một lần ngắt và một lần nối. Ở development với Strict Mode, lúc mount sẽ thấy nối, ngắt, nối. react.dev gọi đó là hành vi đúng ở development. Bật `react-hooks/exhaustive-deps` ở mức error trong CI.

### Câu hỏi hay gặp

**H1. Bộ đếm `setInterval` với deps rỗng đứng ở 1. Thêm `count` vào deps thì sao?**
Giá trị đúng, nhưng react.dev gọi là không lý tưởng: interval bị hủy và tạo lại mỗi lần `count` đổi, nhịp đếm bị lùi khi có cập nhật từ chỗ khác. Callback chỉ cần state trước thì dùng updater. Callback cần đọc thêm prop như `step` mà không khởi động lại timer thì dùng `useEffectEvent`.
- *Hỏi dồn:* "Đổi sang updater là hết stale closure chưa?" → Chưa. Updater chỉ làm `count` mới. Mọi giá trị khác callback đọc (như `step`) vẫn là của lần render tạo closure.

**H2. Đổi theme làm phòng chat ngắt và kết nối lại. Sửa thế nào?**
Log analytics kèm theme là một *sự kiện* lúc kết nối xong, không phải thứ cần đồng bộ lại. Bọc phần đọc theme trong `useEffectEvent`, gọi từ callback `connected`, deps chỉ còn `roomId`.
- *Hỏi dồn:* "Bọc callback bằng `useCallback` rồi đưa vào deps?" → `useCallback` phụ thuộc `theme` nên đổi identity khi theme đổi, effect vẫn chạy lại.

**H3. Giới hạn của `useEffectEvent`?**
Chỉ gọi trong Effect hoặc Effect Event khác của cùng component (gọi từ listener mà effect đăng ký vẫn hợp lệ). Không gọi khi render (React ném lỗi). Không truyền cho component hay Hook khác. Không đưa vào deps: danh tính của nó cố ý đổi mỗi lần render, đưa vào deps thì effect chạy lại sau mỗi render. Không dùng để giấu một dependency thật như `roomId`.
- *Hỏi dồn:* "Với logic bất đồng bộ, đọc `roomId` bên trong Effect Event hay truyền vào làm tham số?" → Truyền vào. Đọc bên trong là giá trị mới nhất (có thể đã đổi phòng), còn tham số là giá trị đã khiến effect chạy.

**H4. Dự án còn React 18, làm sao đọc giá trị mới nhất?**
Giữ giá trị trong ref và gán ref trong effect (không trong render, vì react.dev cấm đọc hay ghi `ref.current` lúc render, trừ khởi tạo). Callback đọc `ref.current`. Cái giá: lint không biết ref đó mang gì nên không nhắc khi quên gán, và giữa lúc render xong với lúc effect gán ref có một khoảng ngắn mà callback có thể thấy giá trị cũ.
- *Hỏi dồn:* "Gán `ref.current = cb` ngay trong thân component cho gọn?" → Không được, component phải thuần trong lúc render.

### Bẫy và đánh đổi

- **Tắt lint với `[]`**: hết nối lại nhưng sinh stale closure (đổi phòng mà kết nối kẹt ở phòng cũ), và lint im lặng mãi về sau.
- **`useMemo` cho `options`**: chạy được nhưng biến một tối ưu thành điều kiện đúng. Tạo object trong effect gọn hơn và đúng dù có Compiler hay không.
- **`useEffectEvent` để né deps**: react.dev cảnh báo đúng lỗi này, giá trị phải làm effect chạy lại thì giữ trong deps.
- Updater phải thuần: Strict Mode gọi updater hai lần ở development.
- Thời gian thực (đếm ngược phiên thanh toán) thì đừng cộng dồn theo tick: trình duyệt giãn timer ở tab nền. Lưu mốc thời gian rồi tính từ `Date.now()` hoặc `performance.now()` mỗi lần vẽ.
- Có lúc sửa thiết kế tốt hơn: analytics không gắn với lúc kết nối thì gửi từ event handler của nút đổi theme.

### Đọc sâu

- [Removing Effect Dependencies](https://react.dev/learn/removing-effect-dependencies)
- [Separating Events from Effects](https://react.dev/learn/separating-events-from-effects)
- [useEffectEvent](https://react.dev/reference/react/useEffectEvent)

---

## 4. Effect và cleanup

### Cốt lõi

Effect dùng để **đồng bộ với hệ thống bên ngoài** (socket, DOM ngoài React, widget, subscription), và chỉ cho code phải chạy *vì component được hiển thị*. Sau mỗi commit có dependency đổi, React chạy cleanup với giá trị cũ rồi setup với giá trị mới. Khi component rời DOM, React chạy cleanup lần cuối.

Ba lỗi lớn:
- **Thiếu cleanup** → race condition khi fetch, kết nối rò. Response mạng có thể về khác thứ tự gửi.
- **Đặt thao tác nghiệp vụ vào effect** (mua hàng, trừ điểm). react.dev viết: bạn không muốn mua khi người dùng *mở trang*, mà khi người dùng *bấm nút*. Chỗ của nó là event handler.
- **Dùng effect cho state dẫn xuất** (derived state: giá trị tính được từ props, state khác). Mỗi effect set state là thêm một lượt render với giá trị cũ rồi render lại. Chuỗi effect thì thành nhiều commit sai.

**Strict Mode** ở development mount, unmount, mount lại mỗi component một lần (state và DOM được giữ) để kiểm cleanup có đối xứng không. Mục tiêu: người dùng không phân biệt được effect chạy một lần với chuỗi setup → cleanup → setup. Cơ chế này không chỉ là chuyện development: rời trang rồi bấm Back hay `<Activity>` ẩn rồi hiện đều chạy lại effect ở production.

### Sơ đồ

```mermaid
sequenceDiagram
  participant U as "Người dùng"
  participant C as "ProductPage"
  participant S as "Server"
  U->>C: chọn sản phẩm 1
  C->>S: fetch 1 (chậm)
  U->>C: chọn sản phẩm 2
  Note over C: cleanup của effect 1: ignore = true hoặc abort()
  C->>S: fetch 2
  S-->>C: response 2
  C->>C: setProduct(2)
  S-->>C: response 1 về muộn
  Note over C: Có cleanup: bỏ qua. Không cleanup: ghi đè thành sản phẩm 1
```

```mermaid
flowchart TD
  A{"Vì sao code này chạy?"} -->|"Vì màn hình đang hiển thị"| E["Effect"]
  A -->|"Vì người dùng làm một hành động"| H["Event handler"]
  A -->|"Tính được từ props, state"| R["Tính trong render, useMemo nếu đắt"]
  E --> E1{"Có mở kết nối, đăng ký, timer?"}
  E1 -->|"Có"| CL["Cleanup đối xứng: close, unsubscribe, clear"]
  E1 -->|"Fetch"| IG["Cờ ignore hoặc AbortController"]
  H --> ID["Thao tác ghi: idempotency key, server chống trùng"]
```

### Tình huống thực chiến

**Màn hình xác nhận đơn có một effect làm ba việc: mở WebSocket, gửi analytics, gọi API trừ điểm. Ở dev thấy chạy hai lần. Một người đề xuất tắt Strict Mode, người khác đề xuất ref cờ "đã chạy".**

- **Đo.** Network panel bật Preserve log, lọc Fetch/XHR để đếm `POST /api/points/redeem`, lọc WS để đếm kết nối. Cột Initiator cho stack dẫn tới request. Câu cần trả lời không phải "vì sao dev chạy hai lần" mà là "production có chạy lại không": trên staging chạy chế độ production, mở trang, sang trang khác rồi bấm Back, request trừ điểm xuất hiện lần nữa.
- **Khoanh vùng.** Phân loại theo lý do chạy. Kết nối là đồng bộ trong lúc màn hình hiện, nên ở lại effect. Analytics xem trang chạy vì màn hình được hiển thị, có thể ở lại effect (production không trùng), hoặc gửi từ event đổi route. Trừ điểm thì không do việc hiển thị gây ra.
- **Sửa.**

```jsx
function OrderConfirmation({ orderId }) {
  useEffect(() => {
    const socket = connectOrderStatus(orderId);
    return () => socket.close(); // cleanup đối xứng
  }, [orderId]);

  useEffect(() => {
    trackPageView('order_confirmation', { orderId });
  }, [orderId]);

  async function handleRedeem() { // từ nút "Dùng điểm", không từ effect
    const res = await fetch('/api/points/redeem', {
      method: 'POST',
      headers: { 'Idempotency-Key': `redeem-points:${orderId}` }, // gắn với đơn, không sinh mới mỗi lần bấm
      body: JSON.stringify({ orderId }),
    });
    if (!res.ok) { /* fetch chỉ reject khi lỗi mạng; mã 4xx, 5xx vẫn resolve */ }
  }
  return <button onClick={handleRedeem}>Dùng điểm</button>;
}
```

- **Kiểm lại.** Ở dev với Strict Mode, kết nối thứ nhất bị đóng, chỉ còn một kết nối mở, và không có request trừ điểm khi mount. Trên staging, rời trang rồi Back không còn request trừ điểm. Phía server, đếm số đơn bị trừ điểm hơn một lần sau thời điểm deploy, phải bằng 0.

### Câu hỏi hay gặp

**H1. Trang chi tiết đôi khi hiện dữ liệu sản phẩm trước khi bấm chuyển nhanh. Vì sao, sửa thế nào?**
Race condition: mỗi lần `productId` đổi có một request mới, và response về không theo thứ tự gửi. Cleanup đặt cờ `ignore = true` chặn hiển thị (request vẫn chạy). `AbortController` hủy luôn request nếu API nhận `signal`, và phải bỏ qua `AbortError`. Tái hiện bằng throttle request trong Network panel.
- *Hỏi dồn:* "So `p.id === productId` trong `.then` có được không?" → Không. `productId` trong callback là của lần render đã gửi request (stale closure), phép so luôn đúng. Ref `isMounted` cũng vô ích vì đổi `productId` không gỡ component.

**H2. Vì sao ref cờ "đã chạy" là sai?**
Ref sống theo instance. Strict Mode giữ nguyên instance khi remount nên ref vẫn `true` và trông như đã sửa. Nhưng rời trang thì kết nối không được đóng (không có cleanup), bấm Back tạo instance mới với ref `false`, và điểm bị trừ lần nữa. Ref cờ cũng phá `<Activity>`: phần bị ẩn vẫn giữ kết nối.
- *Hỏi dồn:* "Có idempotency key rồi, còn cần chuyển trừ điểm ra handler không?" → Còn. Key chặn trừ trùng, nhưng effect vẫn gửi request mỗi lần mở trang dù người dùng chưa bấm gì.

**H3. Giỏ hàng nháy tổng tiền cũ rồi mới đúng. Code có chuỗi `useEffect` set state nối nhau.**
Mỗi effect set state làm React render lại, commit, rồi chạy effect kế, nên một thao tác thành nhiều commit và commit đầu vẫn chứa tổng cũ. Tổng, giảm giá, trạng thái nút đều tính được từ `items` và mã coupon, nên chúng **không phải state**: tính trong render. Thông báo "vừa đạt ngưỡng giảm giá" đưa vào event handler. Widget thanh toán ngoài vẫn đồng bộ bằng effect theo `total`.
- *Hỏi dồn:* "Đổi sang `useLayoutEffect` cho hết nháy?" → Chỉ chặn paint, không bỏ được commit thừa: vẫn đủ số commit sai và widget vẫn nhận số lai. Bật lint `set-state-in-effect` để chặn mẫu này.

**H4. Khi nào chuỗi effect là đúng?**
Khi đang đồng bộ với mạng: form nhiều dropdown, lựa chọn của dropdown sau tải từ server theo dropdown trước. Lúc đó state là dữ liệu tải về, còn giá trị dẫn xuất vẫn tính trong render.
- *Hỏi dồn:* "Phép tính giá 2 ms có cần memo không?" → Đo bằng `console.time` với CPU throttling. react.dev gợi ý từ khoảng 1 ms trở lên mới đáng memo. Memo xong phải đo lại.

### Bẫy và đánh đổi

- **Tắt Strict Mode**: đổi một cảnh báo sớm ở dev lấy lỗi thật ở production. react.dev chỉ gợi ý tạm tắt khi debug analytics.
- **Debounce hoặc khóa nút để "chữa" race condition**: giảm request chồng nhưng không bảo đảm thứ tự response, và không chặn trường hợp `productId` đổi do nút Back.
- **Hủy request không hoàn tác thao tác ghi** ở server. Thao tác ghi cần idempotency ở server.
- **Cờ `ignore` hay `AbortController`**: cờ đơn giản, dùng được với mọi promise nhưng request vẫn tốn băng thông. Abort hủy thật nhưng cần API nhận `signal`. Có lúc nên để request cũ chạy hết để cache phục vụ lần bấm Back.
- **Màn hình thật** thì react.dev khuyên dùng cơ chế fetch của framework hoặc client cache (TanStack Query, SWR, React Router), vì còn cache, preload và tránh waterfall.
- **Logic chạy một lần mỗi lần tải app** (khởi tạo SDK) có thể dùng biến ở mức module, nhưng không dùng cho thứ gắn với một màn hình.
- **Idempotency key** cần chỗ lưu và chính sách hết hạn. Đặc tả `Idempotency-Key` hiện là Internet-Draft của IETF, chưa phải RFC.

### Đọc sâu

- [Synchronizing with Effects](https://react.dev/learn/synchronizing-with-effects)
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect)
- [useEffect: fetching data](https://react.dev/reference/react/useEffect)

---

## 5. Concurrent rendering và Transition

### Cốt lõi

Cập nhật được chia hai loại. **Cập nhật khẩn** (gõ phím, click) phải phản hồi ngay. **Cập nhật không khẩn** (nội dung tab, danh sách lọc) được phép chạy sau một nhịp. Đánh dấu cập nhật không khẩn bằng `startTransition` (khi bạn có hàm `set` của state đó) hoặc `useDeferredValue` (khi giá trị đến từ prop hay custom Hook). Cập nhật Transition **bị cập nhật khác ngắt**: đang render biểu đồ mà người dùng gõ, React xử lý phím gõ trước rồi render lại biểu đồ từ đầu. Long task không còn là một khối liền, luồng chính được trả lại giữa các phần.

Bốn giới hạn phải nhớ:
1. **Transition không điều khiển được text input.** State gắn với `value` phải cập nhật khẩn, nếu không React trả ô về giá trị cũ sau mỗi phím.
2. **`useDeferredValue` vô dụng nếu danh sách không bọc `memo`**: danh sách vẫn render lại với giá trị cũ ngay trong lượt khẩn.
3. **Sau `await`, cập nhật không còn là Transition.** React chỉ đánh dấu những cập nhật xảy ra *đồng bộ* trong hàm truyền vào `startTransition`. Phải bọc lại `startTransition` sau mỗi `await`. react.dev nói đây là giới hạn của JavaScript, sẽ được gỡ khi có AsyncContext (đề xuất TC39 đang ở Stage 2).
4. **Transition không bảo đảm thứ tự** giữa các request. Nhiều Transition đang chạy hiện được React gộp lại.

`useDeferredValue` khác debounce: không có độ trễ cố định, React bắt đầu render nền ngay sau lượt khẩn theo tốc độ của máy, và phím gõ mới bỏ lượt render dở. Debounce chỉ dời thời điểm. Khi timer bắn, lần render vẫn chạy một mạch và chặn phím tiếp theo. Nhưng `useDeferredValue` **không giảm request mạng**: gọi API theo ô lọc vẫn nên debounce.

Các hàm truyền vào `startTransition` được gọi là **Actions**. `isPending` là `true` từ lần gọi `startTransition` đầu tiên tới khi mọi Action xong và trạng thái cuối được hiện.

### Sơ đồ

```mermaid
sequenceDiagram
  participant K as "Bàn phím"
  participant U as "Lượt khẩn"
  participant B as "Render nền (deferred)"
  K->>U: gõ a
  U->>U: input hiện a, danh sách memo giữ kết quả cũ
  U->>B: bắt đầu render danh sách với a
  K->>U: gõ b, chen vào giữa chừng
  B--xB: bỏ lượt render dở
  U->>U: input hiện ab
  U->>B: render danh sách với ab
  B->>B: xong, commit kết quả ab
```

```mermaid
flowchart TD
  A{"Chỗ chậm nằm ở đâu?"} -->|"Request mạng"| DB["Debounce hoặc throttle phần gọi mạng"]
  A -->|"Render nặng"| B{"Có hàm set của state?"}
  B -->|"Có, và không phải text input"| ST["startTransition, isPending cho chỉ báo"]
  B -->|"Không, giá trị từ prop hoặc hook"| DV["useDeferredValue và memo cho phần nặng"]
  ST --> V{"Một lượt render vẫn quá đắt?"}
  DV --> V
  V -->|"Có"| VI["Giảm việc: virtualization, tách state"]
  A -->|"Thao tác ghi bấm liên tiếp"| AS["useActionState xếp hàng, kèm useOptimistic"]
```

### Tình huống thực chiến

**Gõ vào ô lọc danh sách lớn bị khựng, bấm sang tab nặng thì cả giao diện đứng.**

- **Đo.** Performance panel có CPU throttling. React Performance Tracks cho thấy render tab nằm ở track Blocking thành một long task. Đọc input delay trên track Interactions.
- **Khoanh vùng.** Ô input và danh sách cùng dùng một state, nên mỗi phím gõ kéo theo cả lần render danh sách.
- **Sửa.**

```jsx
function Filter({ items }) {
  const [text, setText] = useState('');        // khẩn: điều khiển input
  const deferredText = useDeferredValue(text);  // nền: cho danh sách
  const stale = text !== deferredText;
  return (
    <>
      <input value={text} onChange={(e) => setText(e.target.value)} />
      <div style={{ opacity: stale ? 0.6 : 1 }}>
        <SlowList query={deferredText} items={items} /> {/* phải bọc memo */}
      </div>
    </>
  );
}

// Tab nặng:
const [isPending, startTransition] = useTransition();
const selectTab = (t) => startTransition(() => setTab(t));
```

- **Kiểm lại.** Trace không còn long task chặn phím gõ, cú bấm tab thứ hai được xử lý ngay. Ngoài hiện trường, theo dõi INP p75. Bản attribution của thư viện `web-vitals` cho `interactionTarget` để lọc đúng ô lọc, và chia INP thành `inputDelay`, `processingDuration`, `presentationDelay`.

### Câu hỏi hay gặp

**H1. Debounce hay `useDeferredValue`?**
Chúng giải hai việc khác nhau. Debounce giảm *số lần làm* với độ trễ cố định, nhưng việc nặng vẫn chặn khi timer bắn. `useDeferredValue` cho render nền ngắt được, theo tốc độ máy, nhưng không giảm request. Có gọi mạng thì dùng cả hai: debounce trên `query` cho request, `deferredQuery` chỉ để render.
- *Hỏi dồn:* "Effect gọi API đặt trong danh sách theo `deferredQuery` thì sao?" → Mỗi lần render nền commit sẽ chạy effect, vẫn một request mỗi phím. Đặt effect gọi API theo giá trị đã debounce ở component giữ `query`.

**H2. Bọc `setText` của ô input trong `startTransition` thì sao?**
Ô mất ký tự. Ô có kiểm soát luôn mang đúng `value` đã truyền. State không đổi đồng bộ trong `onChange` thì React trả ô về giá trị cũ. Tách hai state: một khẩn cho ô, một trong Transition cho danh sách (có `isPending`), hoặc dùng `useDeferredValue`.
- *Hỏi dồn:* "Đã có React Compiler thì còn cần `memo` tay cho danh sách không?" → Compiler tự memo, nhưng memo là tối ưu chứ không phải cam kết. Vẫn kiểm bằng trace rằng lượt khẩn không còn render danh sách.

**H3. Hàm async trong `startTransition`: bảng bị thay bằng spinner và kết quả hiện lẫn thứ tự.**
Có hai lỗi chồng nhau. Thứ nhất, `setState` sau `await` là cập nhật khẩn, nên Suspense boundary đã hiện quay về fallback. Sửa bằng cách bọc lại `startTransition` sau mỗi `await`. Thứ hai, Transition không bảo đảm thứ tự. Với thao tác đọc (bộ lọc), hủy request cũ bằng `AbortController` và bỏ kết quả không phải của lần bấm mới nhất. Với thao tác ghi (số lượng), dùng `useActionState` để React xếp hàng.
- *Hỏi dồn:* "Mẹo 'bỏ kết quả cũ' dùng cho ô số lượng được không?" → Màn hình hiện đúng giá trị cuối client gửi, nhưng server vẫn nhận các request song song và lưu theo thứ tự xử lý xong.

**H4. `startTransition` import thẳng từ `react` khác gì bản từ `useTransition`?**
Bản độc lập vẫn đánh dấu được Transition nhưng không có `isPending`, và Error Boundary không bắt được lỗi từ Transition của nó.
- *Hỏi dồn:* "Hai Transition chồng nhau thì `isPending` ra sao?" → React hiện gộp chúng, `isPending` vẫn `true` và kết quả mới chưa commit cho tới khi request cũ cũng xong.

### Bẫy và đánh đổi

- Concurrent không giảm tổng việc. Việc bị bỏ dở vẫn là CPU đã tốn. Một lượt render đủ vẫn quá đắt thì phải virtualization.
- Người dùng thấy nội dung cũ một lúc, nên cần chỉ báo (`isPending`, hoặc làm mờ khi `text !== deferredText`).
- Truyền object tạo trong render vào `useDeferredValue` gây render nền thừa, nên truyền giá trị nguyên thủy.
- `useActionState` chạy tuần tự: các lần bấm cộng dồn thời gian chờ. Muốn song song thì dùng thẳng `useState` + `useTransition` và tự lo thứ tự.
- Nếu một Action trong `useActionState` ném lỗi, React hủy mọi Action đang xếp hàng. Lỗi nghiệp vụ dự kiến được thì trả về trong state.
- Virtualization có cái giá riêng: cuộn nhanh có thể chớp khoảng trống, cần overscan.

### Đọc sâu

- [useTransition](https://react.dev/reference/react/useTransition)
- [useDeferredValue](https://react.dev/reference/react/useDeferredValue)
- [web.dev: Interaction to Next Paint](https://web.dev/articles/inp)

---

## 6. Suspense và chỗ tạo promise

### Cốt lõi

Suspense chỉ quyết định **hiện gì trong lúc chờ**. Request bắt đầu **khi nào** là do nơi tạo promise. Suspense chỉ "thấy" những nguồn hỗ trợ Suspense: `lazy`, đọc promise bằng `use` (kể cả dữ liệu stream từ Server Components hay từ framework hỗ trợ Suspense). Nó **không** phát hiện dữ liệu fetch trong Effect hay event handler.

Hai quy tắc quyết định hành vi:
- **Boundary đã hiện nội dung mà suspend lại thì quay về fallback, trừ khi cập nhật đó là Transition hoặc `useDeferredValue`.** Trong Transition, React chờ đủ dữ liệu để tránh fallback không mong muốn. Boundary *mới* (vừa mount, hoặc bị đổi `key`) thì luôn hiện fallback ngay.
- **Promise phải sống ngoài component đang suspend.** React không giữ state nào cho lần render bị suspend trước khi mount lần đầu, và khi dữ liệu về thì render lại cây từ đầu. Vì thế `use(fetch(url))` trong render tạo promise mới mỗi lần, fallback nhấp nháy mãi. Bọc `useMemo` trong chính component đó cũng không cứu được.

Nơi tạo promise: Server Component (tải sớm, nhưng giá trị phải serialize được và cần framework hỗ trợ RSC), loader của router (chạy lúc điều hướng, song song với tải code, React Router tự tải lại sau action), hoặc thư viện cache (dedupe, invalidate theo key, nhưng đọc lười trong component thì request vẫn chờ component render).

**Network waterfall** (thác request): cha fetch xong mới render con, con mới fetch. Suspense không tự gỡ waterfall. Phải đưa yêu cầu dữ liệu lên route, hoặc preload.

### Sơ đồ

```mermaid
stateDiagram-v2
  [*] --> Fallback: mount, con suspend
  Fallback --> Content: promise resolve
  Content --> Fallback: cập nhật khẩn làm con suspend
  Content --> ContentPending: cập nhật trong Transition làm con suspend
  ContentPending --> Content: dữ liệu mới về, commit
  Content --> Fallback: đổi key của boundary, boundary mới
  Content --> ErrorUI: promise reject, Error Boundary gần nhất
```

```mermaid
flowchart LR
  subgraph W["Waterfall"]
    A1["Dashboard fetch cấu hình"] --> A2["render widget"] --> A3["widget tự fetch"]
  end
  subgraph P["Song song"]
    B0["Route hoặc preload bắt đầu mọi request"] --> B1["cấu hình"]
    B0 --> B2["Sales"]
    B0 --> B3["Traffic"]
    B1 --> B4["Orders: chỉ nối sau cấu hình nếu thật sự phụ thuộc"]
  end
```

### Tình huống thực chiến

**Dashboard tải chậm: cha fetch cấu hình xong mới render widget, mỗi widget tự fetch.**

- **Đo.** Network panel có throttling: cột Waterfall hiện bậc thang, cột Initiator chỉ vào effect của widget.
- **Khoanh vùng.** Câu then chốt: widget có thật sự cần dữ liệu của cha không? Thời gian chờ hiện tại là cha *cộng* widget chậm nhất.
- **Sửa.** Bắt đầu mọi request độc lập cùng lúc ở route hoặc preload, mỗi widget đọc promise của mình bằng `use` trong boundary riêng. Request thật sự phụ thuộc (Orders cần một trường cấu hình) thì chỉ nối sau cấu hình bằng `configPromise.then(...)`. Mỗi widget cần **Error Boundary cạnh Suspense boundary**, vì Suspense không bắt lỗi: promise reject đi tới Error Boundary gần nhất, không có Error Boundary nào thì React gỡ cả giao diện.

```jsx
// Bắt đầu sớm, ngoài render (loader hoặc khi vào route); cache theo id dashboard + tên widget
const sales = getCached(`${dashId}:sales`, () => fetchSales(dashId));

<ErrorBoundary fallback={<WidgetError />}>
  <Suspense fallback={<WidgetSkeleton />}>
    <Sales promise={sales} />  {/* bên trong: const data = use(promise) */}
  </Suspense>
</ErrorBoundary>
```

- **Kiểm lại.** Cột Waterfall thành các thanh song song. Thời gian tối thiểu là max(request độc lập chậm nhất, cấu hình + request phụ thuộc). Muốn thấp hơn nữa thì bỏ hẳn lượt khứ hồi thứ hai bằng một endpoint gộp ở server (BFF) hoặc Server Components.

**Biến thể: bấm trang 2 thì cả bảng thành spinner.** Lần chuyển trang là cập nhật khẩn. Bọc `setPage` trong `startTransition` để giữ bảng cũ, dùng `isPending` làm mờ bảng. Đừng thêm `key={page}` vào boundary: nó tạo boundary mới nên vẫn hiện fallback.

### Câu hỏi hay gặp

**H1. Vì sao `use(fetch(url))` trong Client Component làm fallback nhấp nháy mãi?**
Promise tạo trong render được tạo lại mỗi lần render, và component suspend trước khi mount thì React không giữ state, nên mỗi lần thử lại là một promise mới. Promise phải được cache để cùng một instance được dùng lại: cache ở module, state của cha đã mount, loader, hoặc Server Component.
- *Hỏi dồn:* "Tự viết một `Map` ở module là xong?" → Hết vòng lặp nhưng không có invalidation thì người dùng thấy dữ liệu cũ mãi. Còn phải lo dọn entry (TanStack Query dọn query không còn ai dùng sau `gcTime`, mặc định 5 phút).

**H2. Khi nào nên để fallback hiện?**
Khi chuyển sang nội dung khác hẳn (bảng của khách hàng khác, dashboard khác): hiện dữ liệu cũ dễ gây hiểu nhầm. Đặt `key` bằng id lên boundary để React coi đó là nội dung mới. Phân trang cùng một bảng thì giữ nội dung cũ bằng Transition.
- *Hỏi dồn:* "Trang về trong khoảng 50 ms nên bảng mờ rồi sáng liên tục?" → Thêm CSS transition có độ trễ cho opacity, như react.dev gợi ý.

**H3. Server Components có tự hết waterfall không?**
Không. Component async lồng nhau vẫn tải sau component cha. Muốn không chặn thì tạo promise ở server mà không `await`, truyền xuống Client Component, rồi đọc bằng `use`.
- *Hỏi dồn:* "Hai `use()` trong cùng một component có chạy song song không?" → Không, nếu promise được tạo lười: request thứ hai chỉ bắt đầu khi promise thứ nhất xong. Tạo cả hai trước khi render.

**H4. Promise preload cache theo tên widget, chuyển từ dashboard A sang B thì sao?**
Không có request mới, màn hình vẫn là dữ liệu của A. Đưa id dashboard vào key cache. Id đổi thì component đọc promise khác, không ai phải chủ động xóa promise cũ. Đổi lại, entry của dashboard cũ vẫn nằm trong cache nên cần giới hạn.
- *Hỏi dồn:* "Admin sửa giá từ máy khác thì ai cập nhật màn hình?" → Loader chỉ chạy lại khi điều hướng hoặc sau action. Thay đổi từ máy khác cần polling (`useRevalidator` của React Router), `invalidateQueries`, hoặc `revalidatePath` trong Next.js. Giá đúng vẫn phải được server kiểm lại lúc đặt hàng.

### Bẫy và đánh đổi

- Thêm skeleton cho từng widget làm trang trông bận rộn hơn nhưng không làm request nào bắt đầu sớm hơn.
- `Promise.all` ở cha chờ widget chậm nhất, và một widget lỗi kéo cả trang lỗi. Cần từng phần thì dùng `Promise.allSettled` hoặc mỗi widget một promise.
- Một boundary hiện cả nhóm cùng lúc nhưng chờ phần chậm nhất. Nhiều boundary hiện sớm hơn nhưng giao diện nhảy nhiều lần, nên fallback phải giữ đúng kích thước ô. Chỗ đặt trạng thái tải lấy từ thiết kế, đừng bọc từng component.
- Preload quá tay tốn băng thông cho phần người dùng không bao giờ xem.
- Transition giữ *cả* lần cập nhật: mọi thứ đọc `page` giữ giá trị cũ. Số trang phải đổi ngay thì dùng `useDeferredValue` cho phần bảng.
- `cache` của React chỉ dùng cho Server Components và bị làm mới mỗi request, không thay được cache phía client.
- Các API bên dưới để dựng bundler hay framework cho Server Components không theo semver, có thể vỡ giữa các bản minor của 19.x.

### Đọc sâu

- [Suspense](https://react.dev/reference/react/Suspense)
- [use](https://react.dev/reference/react/use)
- [React Router: Data Loading](https://reactrouter.com/start/data/data-loading)

---

## 7. Server Components, SSR và hydration

### Cốt lõi

Ba khái niệm hay bị trộn:
- **SSR** (server-side rendering): render cây React thành HTML trên server để người dùng thấy nội dung sớm. Code của mọi component vẫn tải xuống trình duyệt để **hydrate**: `hydrateRoot` gắn logic vào HTML có sẵn thay vì tạo DOM mới.
- **Server Components**: render trước khi bundle, trong môi trường tách khỏi app client. Code của chúng **không** được gửi xuống trình duyệt, nên thư viện nặng chỉ dùng để render nội dung tĩnh không vào bundle. Đổi lại, chúng không dùng được `useState` hay API tương tác.
- **Server Functions** (`'use server'`): hàm client gọi được qua request mạng, với đối số do client kiểm soát hoàn toàn.

`'use client'` đánh dấu **ranh giới module**, không phải từng component: module đó và mọi phụ thuộc bắc cầu của nó thành code client. Một component không có directive là Server hay Client tùy *chỗ nó được import*. Props qua ranh giới server → client phải **serialize được**: object thường, `Date`, `Map`, promise, JSX đều được. Hàm thường và instance class tự định nghĩa thì không. Muốn giữ phần server bên trong một component client thì truyền nó qua `children` hoặc props JSX.

**Hydration** đòi lượt render đầu ở client giống hệt HTML server. react.dev viết "treat mismatches as bugs". Lệch thì React dựng lại cây đó ở client: không có `<Suspense>` thì cả root, có thì chỉ tới boundary gần nhất. Nguồn lệch thường gặp: thời gian, locale và múi giờ, API chỉ có ở trình duyệt (`window`, `localStorage`), extension chèn phần tử. Streaming SSR và Selective Hydration được tích hợp với Suspense: server gửi shell kèm fallback trước, rồi stream HTML của từng boundary.

### Sơ đồ

```mermaid
flowchart TD
  L["Layout.jsx (server)"] --> P["ProductPage (server): đọc DB"]
  P --> K["KhungThuGon.jsx có 'use client': chỉ giữ state mở và đóng"]
  P -->|"truyền qua children"| B["BaiViet (server): dùng thư viện markdown nặng"]
  K -.->|"render children, không import BaiViet"| B
  X["Sai: KhungThuGon tự import BaiViet"] -.-> Y["BaiViet và thư viện nặng thành code client"]
```

```mermaid
sequenceDiagram
  participant S as "Server"
  participant B as "Trình duyệt"
  participant R as "React (client)"
  S->>B: HTML: shell và fallback, rồi stream từng boundary
  B->>B: người dùng thấy HTML, JS chưa tải xong
  B->>R: tải JS, gọi hydrateRoot
  R->>R: render lượt đầu, so với HTML có sẵn
  alt khớp
    R->>B: gắn event handler, không tạo DOM mới
  else lệch
    R->>B: dựng lại ở client tới Suspense gần nhất, gọi onRecoverableError
  end
```

### Tình huống thực chiến

**Bật SSR xong, console báo hydration mismatch ở dòng "cập nhật lúc HH:mm" và ở một widget chỉ render khi có `window`.**

- **Đo.** Development có diff trong console. Production chỉ còn `Minified React error #418`, nên gắn `onRecoverableError` vào `hydrateRoot` để gửi về hệ thống giám sát kèm `errorInfo.componentStack`, rồi dịch bằng source map.
- **Khoanh vùng.** Dòng giờ lệch vì `Intl.DateTimeFormat` không truyền `timeZone` thì dùng múi giờ của runtime: server chạy UTC, trình duyệt chạy giờ Việt Nam. Widget lệch vì nhánh `typeof window` cho kết quả khác nhau ở hai phía.
- **Sửa.** Dòng giờ: ghi rõ `timeZone` nếu dữ liệu thuộc về một múi giờ, hoặc render hai lượt (lượt đầu giống server, đổi sau khi mount) nếu cần giờ địa phương. Widget chỉ có ở trình duyệt: đặt trong `<Suspense>` để server gửi fallback và client render. Theme đọc từ `localStorage`: script nội tuyến trong `<head>` gán class cho `<html>` trước khi body được parse, kèm `suppressHydrationWarning` đặt đúng trên `<html>`.
- **Kiểm lại.** Không còn lỗi trong console development, số sự kiện `onRecoverableError` ở production về 0.

**Biến thể RSC: thêm `'use client'` vào layout làm bundle client phình.** Đo bằng Coverage panel và danh sách module trong chunk client. Đẩy ranh giới xuống lá: chỉ khung cần state là client, phần server đi qua `children`.

### Câu hỏi hay gặp

**H1. `suppressHydrationWarning` có phải cách sửa không?**
Chỉ là lối thoát cho đúng một phần tử mà giá trị không thể khớp (timestamp). Nó chỉ có tác dụng một cấp, đặt ở cha không che được lỗi ở con. Và React **không vá** chữ lệch: trang vẫn hiện giờ UTC. Thuộc tính lệch cũng không được bảo đảm sẽ được vá, nên có thể sai lặng lẽ ở production.
- *Hỏi dồn:* "Lỗi do extension thì sao?" → React 19 bỏ qua thẻ lạ trong `<head>` và `<body>`, nhưng phần tử chèn vào trong root vẫn gây lỗi. Nhóm lỗi theo trình duyệt và thử lại ở cửa sổ không extension trước khi kết luận.

**H2. Vì sao truyền hàm từ Server Component xuống Client Component báo lỗi? Thêm `'use client'` cho trang để hết lỗi được không?**
Props qua ranh giới phải serialize được. Thêm `'use client'` cho trang thì hết lỗi nhưng cả trang và mọi phụ thuộc thành code client, lặp lại đúng lỗi phình bundle, và component không còn đọc DB được. Hành vi UI viết trong Client Component, việc cần server thì dùng Server Function có kiểm quyền.
- *Hỏi dồn:* "Thêm `'use server'` vào layout để ép nó về server?" → react.dev gọi đây là hiểu lầm phổ biến. Không có directive nào cho Server Component, `'use server'` dành cho Server Function.

**H3. Truyền nguyên object `user` lấy từ DB xuống Client Component có sao không?**
Mọi field serialize được của object đi theo xuống client. react.dev dặn cẩn thận khi môi trường server có dữ liệu nhạy cảm. `experimental_taintObjectReference` chặn được trường hợp này nhưng mới là API thử nghiệm. Cách chắc là chỉ chọn field cần.
- *Hỏi dồn:* "SSR đã cho HTML rồi thì Server Component hơn ở đâu?" → Code của Server Component không vào bundle. Client Component dù được SSR vẫn phải tải JS để hydrate.

**H4. Server Function xóa bài không kiểm quyền vì "chỉ admin thấy nút". Có vấn đề gì?**
Server Function được export là một **endpoint công khai**. react.dev viết: "Always treat arguments to Server Functions as untrusted input and authorize any mutations." Ẩn nút hay kiểm ở cấp trang không bảo vệ nó: tài liệu Next.js nói kiểm tra xác thực ở trang không áp dụng cho Server Action định nghĩa trong trang đó. Trong từng hàm phải validate đối số bằng schema, xác thực người gọi, rồi phân quyền trên đúng tài nguyên. Chỉ kiểm "đã đăng nhập" thì user B vẫn xóa được bài của user A (IDOR). Tái hiện bằng cách Copy as cURL request của admin rồi gửi lại với cookie của user thường.
- *Hỏi dồn:* "App không viết Server Function nào thì có bị lỗ hổng RSC công bố tháng 12/2025 không?" → Có thể. Thông báo của react.dev nói app hỗ trợ React Server Components vẫn có thể bị ảnh hưởng dù không có endpoint Server Function nào, vì lỗi nằm trong gói `react-server-dom-*` mà framework cài hoặc đóng gói kèm. App React không dùng server thì không bị.

### Bẫy và đánh đổi

- Dời `'use client'` xuống component nhỏ hơn mà component đó vẫn *import* phần server: module được import từ module client vẫn là code client. Phải nhận qua `children`.
- Đẩy ranh giới xuống lá làm nhiều thứ phải đi qua ranh giới hơn, nhiều file hơn, phải nghĩ mỗi file chạy ở đâu.
- Server Function tốn một request mỗi lần gọi, dành cho mutation, không dùng để đọc dữ liệu. Framework thường xử lý từng action một.
- Render hai lượt làm hydrate chậm hơn, và nội dung đổi ngay sau hydrate trông giật. Fallback làm HTML server mất nội dung đó, không hợp với SEO.
- `getServerSnapshot` của `useSyncExternalStore` phải trả đúng dữ liệu đã dùng ở server trong lần render đầu ở client.
- **Vá lỗ hổng**: xác định phiên bản bằng `npm ls react-server-dom-webpack react-server-dom-parcel react-server-dom-turbopack`, đối chiếu cả phiên bản framework (có framework đóng gói kèm các gói này), và lấy bản vá từ **advisory mới nhất** chứ không theo trí nhớ: đợt lỗ hổng tháng 12/2025 có các thông báo tiếp theo, trong đó một số bản vá đầu được ghi là chưa đủ. Bản sao lồng nhau thì nâng gói cha hoặc dùng `overrides` ở `package.json` gốc. Biện pháp tạm của nhà cung cấp hosting không thay được việc nâng cấp.

### Đọc sâu

- [hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot)
- ['use client'](https://react.dev/reference/rsc/use-client) · ['use server'](https://react.dev/reference/rsc/use-server)
- [Critical Security Vulnerability in React Server Components (2025-12-03)](https://react.dev/blog/2025/12/03/critical-security-vulnerability-in-react-server-components)

---

## 8. Quản lý state: Context, store ngoài, server state

### Cốt lõi

Ba loại state cần ba công cụ khác nhau:
- **Client state hiếm đổi, nhiều nhánh xa cần** (theme, user đang đăng nhập): **Context**. react.dev liệt kê đúng hai use case này.
- **Client state đổi thường, nhiều component chỉ cần một lát**: **store ngoài** đọc bằng `useSyncExternalStore` với selector.
- **Server state** (dữ liệu thuộc về server, ta chỉ giữ bản sao): **lớp cache theo key** (cơ chế dữ liệu của framework, TanStack Query, SWR, RTK Query). Lớp này lo khử trùng request, cache, làm mới nền, invalidate sau mutation.

**Context** render lại *mọi* component đọc nó khi `value` đổi theo `Object.is`, và `memo` **không chặn** được việc này. Lỗi render lan rộng có hai gốc khác nhau. Một: `value` là object inline, đổi tham chiếu mỗi lần provider render dù dữ liệu không đổi (sửa bằng `useMemo`). Hai: một context ôm nhiều thứ đổi với tần suất khác nhau, nên thêm món vào giỏ là cả component chỉ đọc theme cũng render (sửa bằng tách context hoặc store ngoài).

**`useSyncExternalStore`** tồn tại vì đọc store ngoài qua `useEffect` + `useState` có thể gây **tearing** (xé hình: cùng dữ liệu hiển thị hai giá trị) trong render đồng thời: React nhường luồng giữa chừng, store đổi chen vào, các component đọc ở hai thời điểm khác nhau. Với `useSyncExternalStore`, React gọi lại `getSnapshot` trước khi commit, thấy khác thì render lại kiểu chặn. Điều kiện bắt buộc: `getSnapshot` trả **cùng giá trị** khi store chưa đổi. Trả object mới mỗi lần thì render vô hạn ("Maximum update depth exceeded").

### Sơ đồ

```mermaid
flowchart TD
  D{"Dữ liệu thuộc về ai?"} -->|"Server"| SC["Lớp cache theo key: loader của framework, TanStack Query, SWR, RTK Query"]
  D -->|"Client"| F{"Đổi thường? Nhiều component chỉ cần một lát?"}
  F -->|"Hiếm đổi: theme, user"| CTX["Context, value memo hóa"]
  F -->|"Thường đổi, cần lát nhỏ"| ST["Store ngoài và useSyncExternalStore với selector"]
  F -->|"Cục bộ một cây con"| LS["useState hoặc useReducer, nâng lên cha gần nhất"]
  CTX --> SPLIT["Tách context theo tần suất đổi, tách dữ liệu và hàm cập nhật"]
```

```mermaid
sequenceDiagram
  participant A as "Component A"
  participant B as "Component B"
  participant S as "Store ngoài"
  Note over A,B: Render concurrent, đọc store qua effect
  A->>S: đọc giá = 100
  Note over A,B: React nhường luồng
  S->>S: giá đổi thành 120
  B->>S: đọc giá = 120
  Note over A,B: Commit: A hiện 100, B hiện 120, đó là tearing
  Note over A,B: useSyncExternalStore: kiểm snapshot trước commit, lệch thì render lại kiểu chặn
```

### Tình huống thực chiến

**Một Context ở gốc ôm user, theme và giỏ hàng. Đổi route hay thêm món vào giỏ, nhiều component không liên quan render lại.**

- **Đo.** DevTools Profiler, bật ghi lý do render, xem component nào render vì context đổi. `onRender` cho `actualDuration`, `baseDuration` để so trước và sau.
- **Khoanh vùng.** Đổi route mà consumer render là do `value` inline. Thêm vào giỏ mà component chỉ đọc theme cũng render là do gộp.
- **Sửa.**

```jsx
const CartContext = createContext(null);
const CartDispatchContext = createContext(null); // dispatch có identity ổn định

function CartProvider({ children }) {
  const [cart, dispatch] = useReducer(cartReducer, []);
  return (
    <CartContext value={cart}>
      <CartDispatchContext value={dispatch}>{children}</CartDispatchContext>
    </CartContext>
  );
}
// ThemeContext, UserContext tách riêng: đổi hiếm, không bị giỏ hàng kéo theo
```

  Provider nhận `children` thì các tầng giữa không render lại khi state của provider đổi, chỉ consumer render. Giỏ hàng đổi rất thường mà nhiều chỗ chỉ cần số món thì chuyển sang store ngoài với selector.
- **Kiểm lại.** Profiler: thêm vào giỏ chỉ render các consumer của giỏ. Và đừng sửa khi chưa đo: react.dev nói ở app nhỏ việc render lại này không phải vấn đề.

### Câu hỏi hay gặp

**H1. Vì sao `memo` không chặn được render do context?**
`memo` chỉ so props. Component đã memo vẫn render khi context nó đọc đổi. Muốn chỉ render khi một phần context đổi: tách component làm hai, phần ngoài đọc context rồi truyền đúng phần cần xuống con bọc `memo` qua prop.
- *Hỏi dồn:* "Bật React Compiler thì còn phải tách không?" → Còn. Compiler tương đương memo hóa `value`, nhưng khi giỏ đổi thì `value` thật sự đổi và mọi consumer vẫn render.

**H2. Chuyển store tự viết sang `useSyncExternalStore` thì render vô hạn. Vì sao?**
`getSnapshot` trả object mới mỗi lần, React so bằng `Object.is` nên luôn thấy khác. Bọc `getSnapshot` bằng `useCallback` không đủ: điều React đòi là *giá trị trả về* ổn định, không phải identity của hàm. Sửa: trả state bất biến, trả lát nguyên thủy, hoặc cache snapshot (ví dụ theo số phiên bản). Hàm cần ổn định là `subscribe`, vì đổi `subscribe` thì React đăng ký lại.
- *Hỏi dồn:* "Để store sửa tại chỗ rồi trả thẳng object cho tham chiếu không đổi?" → Hết vòng lặp nhưng React không render lại khi dữ liệu đổi. Đó là lý do snapshot phải bất biến. Selector kiểu `prices.filter(...)` cũng trả mảng mới mỗi lần.

**H3. Dữ liệu API fetch trong effect rồi chép vào store toàn cục. Quay lại trang phải tải lại, hai màn hình lệch nhau sau khi sửa.**
Server state đang bị coi như client state: không cache, không khử trùng, hai bản sao của cùng một bản ghi. Giao cho lớp cache theo key: hiện dữ liệu cũ rồi làm mới nền, sau mutation thì invalidate theo tiền tố (`['products']` trúng mọi query bắt đầu bằng tiền tố đó). Store toàn cục chỉ giữ client state.
- *Hỏi dồn:* "Chuyển sang TanStack Query xong thấy request tự bắn khi quay lại tab?" → Đó là mặc định: dữ liệu bị coi là stale ngay, và query stale tự tải lại khi mount instance mới, khi focus lại cửa sổ, khi có mạng lại. Chỉnh `staleTime` hoặc `refetchOnWindowFocus`.

**H4. Đang dùng Redux thì sao?**
Không cần bỏ Redux. Tài liệu Redux nói tải và cache dữ liệu là nhóm việc khác với quản lý state, và giới thiệu RTK Query cho đúng việc này.
- *Hỏi dồn:* "Thấy hai `GET /products/42` ở dev, có phải do Strict Mode?" → Strict Mode chỉ nhân đôi ở development, nên đo lại trên bản production. Có lớp cache khử trùng thì lần chạy thứ hai dùng lại request cùng key đang bay.

### Bẫy và đánh đổi

- Tách context là thêm provider lồng nhau. Component cần cả `user` lẫn `cart` vẫn render khi giỏ đổi.
- Store ngoài: react.dev khuyên dùng `useState`, `useReducer` khi có thể. Store bị đổi trong một Transition thì React lùi về cập nhật kiểu chặn, và react.dev không khuyến khích suspend dựa trên giá trị lấy từ `useSyncExternalStore`.
- Có render ở server thì cần `getServerSnapshot`, thiếu nó thì render ở server ném lỗi.
- Thư viện server state không thay client state manager (ví dụ trình thiết kế hình ảnh có nhiều state chỉ ở client).
- Đã có framework với loader (React Router tự revalidate sau action) thì thêm một thư viện cache nữa là có hai nơi phải invalidate.
- `staleTime` dài bớt request nhưng hiện dữ liệu cũ lâu hơn. Dữ liệu cần đúng tuyệt đối (giá lúc thanh toán) vẫn phải được server kiểm lại.
- TanStack Query mặc định thử lại query lỗi 3 lần với backoff lũy thừa. Mutation không idempotent thì đừng dựa vào retry phía client.

### Đọc sâu

- [useContext: Optimizing re-renders](https://react.dev/reference/react/useContext)
- [useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore)
- [TanStack Query: Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults)

---

## 9. Form, Actions và optimistic update

### Cốt lõi

React 19 có **Actions**: hàm (có thể async) chạy trong Transition, truyền thẳng vào `<form action={fn}>` hoặc dùng qua `useActionState`. Lợi ích chính là **trạng thái pending đáng tin** do React quản lý, thay cho cờ `disabled` tự viết, thứ thường cập nhật trễ một nhịp.

- **`useActionState`** trả `[state, dispatchAction, isPending]`. React **xếp hàng** các lần dispatch và chạy lần lượt, mỗi lần nhận state của lần trước. Xếp hàng *không bỏ bớt* lần nào. Nếu action ném lỗi, React hủy mọi action đang xếp hàng và hiện Error Boundary gần nhất.
- **`useFormStatus`** phải gọi từ component **render bên trong** `<form>`. Gọi ngay trong component render form thì `pending` không bao giờ là `true`.
- **`useOptimistic`** hiện giá trị lạc quan **chỉ trong lúc Action chạy**. Khi Transition kết thúc, kể cả do lỗi, React render với `value` thật. Vì vậy không cần tự viết rollback.

Client không bao giờ đủ để chống trùng: request hết thời gian chờ mà server vẫn đang xử lý thì client không biết có nên gửi lại hay không. Thao tác ghi quan trọng cần **idempotency key** ở server.

### Sơ đồ

```mermaid
sequenceDiagram
  participant U as "Người dùng"
  participant F as "Form và useActionState"
  participant S as "Server"
  U->>F: bấm Gửi
  F->>F: nút con đọc useFormStatus, pending nên tự khóa
  F->>S: POST /orders, Idempotency-Key k1
  U->>F: bấm Gửi lần nữa (lọt qua)
  Note over F: React xếp hàng, chờ lần 1 xong
  S-->>F: 201, orderId 42
  F->>F: reducer: đã có orderId thì trả state cũ
  F->>S: nếu vẫn gửi lại thì mang cùng k1
  S-->>F: trả lại đơn 42, không tạo đơn mới
```

```mermaid
stateDiagram-v2
  [*] --> Idle: value thật từ server hoặc cache
  Idle --> Optimistic: bấm thích, setOptimistic trong Action
  Optimistic --> Optimistic: nền đổi, React chạy lại reducer trên value mới
  Optimistic --> Idle: Action xong, render với value mới
  Optimistic --> Idle: Action lỗi, Transition kết thúc, về value chưa đổi
```

### Tình huống thực chiến

**Người dùng bấm Gửi của form thanh toán hai lần, server nhận hai đơn.**

- **Đo.** Network panel: hai `POST /orders` sát nhau. Phía server: số đơn trùng theo giỏ hàng trong cùng khoảng thời gian.
- **Khoanh vùng.** Nút `disabled` tự quản lý chỉ bị khóa sau một bước async (mã hóa thẻ), nên lần bấm thứ hai lọt qua. Tách hai loại lặp: bấm đúp trong một tab, và client gửi lại khi hết thời gian chờ.
- **Sửa.**

```jsx
function SubmitButton() {
  const { pending } = useFormStatus(); // phải nằm TRONG form
  return <button disabled={pending}>Gửi</button>;
}

function Checkout({ idemKey }) { // key sinh MỘT lần khi bắt đầu lượt thanh toán
  const [state, formAction] = useActionState(async (prev, formData) => {
    if (prev.orderId) return prev;              // đã có đơn thì không gửi nữa
    const res = await placeOrder(formData, idemKey);
    return res.ok ? { orderId: res.id } : { error: res.message }; // lỗi dự kiến: trả về, không ném
  }, {});
  return (
    <form action={formAction}>
      {/* các ô nhập */}
      <SubmitButton />
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
```

  Server lưu key: gửi lại cùng key thì trả lại đơn cũ. Bản nháp IETF khuyên trả 409 khi request gốc còn đang xử lý, 422 khi cùng key mà payload khác.
- **Kiểm lại.** Bấm đúp trong một tab chỉ ra một request khi đang pending. Gửi lại cùng key thì server trả lại đơn cũ. Số đơn trùng ở server về 0.

**Biến thể optimistic: nút thích.** Nguồn sự thật là trạng thái đã được server xác nhận, do cha hoặc cache giữ. `useOptimistic` với reducer tính *tương đối* (`+1`, đảo trạng thái) phủ lên đó. Request lỗi thì chỉ cần bắt lỗi và báo cho người dùng, React tự về giá trị thật. Tái hiện bằng throttle và Block request của DevTools.

### Câu hỏi hay gặp

**H1. "Chuyển sang `useActionState` là hết trùng" đúng không?**
Không. Nó biến hai request song song thành hai request nối tiếp, server vẫn tạo hai đơn nếu reducer không tự chặn. Cần đủ ba lớp: reducer tự chặn (đã có `orderId` thì trả state cũ), nút khóa bằng `useFormStatus`, idempotency key ở server.
- *Hỏi dồn:* "Key sinh ở đâu để tải lại trang vẫn dùng đúng key cũ?" → Sinh một lần khi bắt đầu lượt thanh toán, không sinh trong handler mỗi lần bấm. `sessionStorage` giữ qua tải lại trang nhưng tab mới có phiên riêng. Muốn hai tab dùng chung thì server cấp key theo giỏ hàng.

**H2. Vì sao không tự viết rollback cho optimistic update?**
Chép props vào `useState` rồi `catch` thì set lại ảnh chụp lúc bấm là sai hai lẽ. Một: đối số của `useState` bị bỏ qua sau lần render đầu, nên dữ liệu mới từ server không tới được nút. Hai: ảnh chụp đã cũ, người khác vừa thích giữa chừng thì rollback đưa số về sai. `useOptimistic` hội tụ về `value` thật khi Transition kết thúc.
- *Hỏi dồn:* "Biết đang chờ để hiện chỉ báo nhỏ bằng gì?" → So `optimistic !== value`, hoặc thêm cờ `pending` vào từng mục trong reducer.

**H3. Bấm thích rồi bỏ thích, request đầu thành công, request sau lỗi. Nút hiện gì?**
Phản hồi có thể về sai thứ tự và React để bạn tự xử lý. Gửi *trạng thái mong muốn* một cách idempotent (không gửi "đảo"), chỉ ghi phản hồi thành công nếu nó không cũ hơn phản hồi đã ghi (số thứ tự theo lúc bấm), và refetch khi có lỗi mà không còn request nào chờ.
- *Hỏi dồn:* "Dùng `AbortController` hủy request cũ thay cho số thứ tự?" → Hủy ở client không hoàn tác việc server đã ghi.

**H4. Khi nào không nên lạc quan?**
Khi hiện "đã xong" rồi rút lại sẽ gây hại: thanh toán, chuyển tiền, gửi thông báo cho người khác, xóa không khôi phục được. Hiện trạng thái đang chờ và chờ server xác nhận. Thao tác rẻ, dễ đảo như thích, theo dõi, đánh dấu thì hợp với optimistic.
- *Hỏi dồn:* "Gọi setter của `useOptimistic` ngoài Action thì sao?" → Giá trị lạc quan hiện thoáng qua rồi quay về ngay, vì không có Transition nào giữ nó.

### Bẫy và đánh đổi

- Debounce nút hoặc khóa bằng `useRef` chỉ chặn trong một tab, không chặn retry sau timeout hay hai tab.
- `useActionState` buộc các lần submit chạy nối tiếp, bấm nhiều thì thời gian chờ cộng dồn, nên thường đi kèm `useOptimistic`. Muốn song song thì dùng `useState` + `useTransition`.
- Khóa nút khi pending: request treo thì người dùng bị kẹt. Cần timeout ở client và cho thử lại với **cùng** key.
- Form dùng `action` là hàm thì React tự reset các ô uncontrolled khi Action thành công. Khi lỗi, phải trả giá trị đã nhập trong state.
- `useFormStatus` vẫn chạy với `onSubmit` nếu handler gọi `preventDefault()` và bắt đầu một Transition.
- Idempotency key tốn chỗ lưu và cần chính sách hết hạn. Thao tác vốn idempotent (PUT, DELETE theo ngữ nghĩa HTTP) không cần key riêng.
- Với TanStack Query: chỉ một chỗ hiện kết quả lạc quan thì dùng `variables` của mutation. Nhiều chỗ cần biết thì sửa cache trong `onMutate`, nhớ `cancelQueries` và refetch trong `onSettled`.

### Đọc sâu

- [useActionState](https://react.dev/reference/react/useActionState)
- [useFormStatus](https://react.dev/reference/react-dom/hooks/useFormStatus)
- [useOptimistic](https://react.dev/reference/react/useOptimistic)

---

## 10. Accessibility: thông báo, focus, dialog

### Cốt lõi

Trong SPA, hai việc trình duyệt vốn tự làm thì giờ không còn ai làm: **báo trang mới** (đổi route phía client không có lần tải trang) và **báo nội dung đổi** (kết quả tìm kiếm cập nhật bất đồng bộ). Người dùng screen reader (trình đọc màn hình) không biết gì đã đổi.

**Live region** (`aria-live`, `role="status"`, `role="alert"`) là vùng mà công nghệ hỗ trợ đọc khi nội dung bên trong đổi. Điểm then chốt: vùng phải **có sẵn trong DOM trước**, rồi mới đổi nội dung. Tạo vùng cùng lượt với nội dung thì thường không được đọc. React chỉ đổi DOM khi có khác biệt, nên hai thông báo giống hệt nhau liên tiếp sẽ không được đọc lại. `polite` chờ người dùng nghe xong. `assertive` ngắt lời, chỉ dùng cho thông báo khẩn.

**Dialog**: thuộc tính ARIA (`role="dialog"`, `aria-modal`) chỉ *báo* cho công nghệ hỗ trợ, không *làm* phần tử thành modal. `<dialog>` mở bằng `showModal()` cho sẵn top layer, làm phần còn lại của trang **inert** (không nhận focus, không tương tác được), đóng bằng Esc, và trả focus về phần tử đã mở khi đóng.

### Sơ đồ

```mermaid
flowchart TD
  R["Đổi route phía client"] --> T["Cập nhật title"]
  T --> F{"Đổi cả trang hay chỉ một phần?"}
  F -->|"Cả trang"| H["Focus vào h1 có tabIndex âm, gắn bằng ref callback khi h1 vào DOM"]
  F -->|"Một phần: tab, bộ lọc trên URL"| S["Giữ focus ở control, đổi chữ trong vùng role status có sẵn"]
  R --> B{"Quay lại bằng Back?"}
  B -->|"Có"| BK["Khôi phục focus về đúng link kết quả đã bấm"]
  Q["Kết quả tìm kiếm đổi"] --> LR["Live region rỗng render sẵn, chỉ đổi câu tóm tắt, mức polite"]
```

```mermaid
sequenceDiagram
  participant B as "Nút mở"
  participant D as "dialog mở bằng showModal"
  participant P as "Trang phía sau"
  B->>D: showModal()
  D->>P: trang thành inert
  Note over D: Tab không tới nội dung phía sau
  D->>D: Esc: sự kiện cancel rồi close
  D->>B: close() khi node còn trong DOM: focus về nút mở
  Note over D,B: Gỡ node đang mở rồi mới close(): focus rơi về body
```

### Tình huống thực chiến

**Modal tự làm bằng `div`: Tab chạy ra nội dung phía sau, đóng xong focus không về nút đã mở.**

- **Đo.** Chỉ dùng bàn phím. Theo dõi `document.activeElement` bằng Live Expression trong Console của DevTools. Kiểm cây accessibility trong panel Accessibility.
- **Khoanh vùng.** `aria-modal` không chặn Tab. Modal bị gỡ khỏi DOM mà không ai nhớ nút mở, nên focus rơi về `<body>`.
- **Sửa.**

```jsx
function Modal({ onClose, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close(); // cleanup của useLayoutEffect chạy TRƯỚC khi node rời DOM
  }, []);
  // onClose: đồng bộ state khi người dùng đóng bằng Esc
  return <dialog ref={ref} onClose={onClose}>{children}</dialog>;
}
```

  Cleanup của `useEffect` chạy *sau* khi node đã rời DOM. Theo HTML spec, gỡ một dialog đang mở không trả focus, nên lúc đó gọi `close()` là đã muộn.
- **Kiểm lại.** Mở, nhấn Tab không ra ngoài, Esc đóng, focus về nút mở. Chạy trong `StrictMode` vẫn đúng. Kiểm trên trình duyệt thật, vì jsdom không tự di chuyển focus khi nhấn Tab.

### Câu hỏi hay gặp

**H1. Kết quả tìm kiếm đổi mà trình đọc màn hình im lặng. Sửa thế nào?**
Render sẵn một vùng `role="status"` rỗng, chỉ đổi câu tóm tắt ("20 kết quả cho 'react'") khi kết quả đã ổn định, giữ mức polite. Đưa truy vấn vào câu để chữ luôn khác giữa hai lần tìm. Kiểm bằng NVDA, VoiceOver thật, không chỉ dựa vào lint.
- *Hỏi dồn:* "Đặt `aria-live` lên cả danh sách kết quả?" → Nó đọc cả danh sách. WCAG ghi danh sách kết quả không phải status message, và cảnh báo nguy cơ quá "lắm lời" với người dùng trình đọc màn hình.

**H2. Đổi route phía client thì làm gì?**
Cập nhật title và chuyển focus vào `h1` có `tabIndex={-1}`. Trang dùng Suspense thì lúc route đổi `h1` có thể chưa render khi effect ở layout chạy. Gắn việc focus vào chính `h1` bằng ref callback (React gọi nó khi node được thêm vào DOM, nhớ dùng callback ổn định).
- *Hỏi dồn:* "Bấm Back về trang kết quả, focus nên ở đâu?" → Về đúng link kết quả vừa bấm. Với Navigation API: lưu id bằng `navigation.updateCurrentEntry()`, khi `navigationType` là `"traverse"` thì đặt `focusReset: "manual"` rồi focus link đó. Router dùng History API thì nghe `popstate` và áp cùng quy tắc.

**H3. `role="alert"` khác `role="status"` thế nào?**
Alert mặc định là assertive và `aria-atomic` true, thường được đọc ngay kể cả khi chèn động. Status là polite, `aria-atomic` ngầm định true. Kết quả về thành nhiều đợt thì đặt `aria-busy="true"` trong lúc cập nhật để công nghệ hỗ trợ xử lý thành một lần.
- *Hỏi dồn:* "Sao không assertive cho mọi thông báo?" → Nó ngắt câu đang đọc. MDN bảo chỉ dùng cho thông báo khẩn.

**H4. Đóng modal bằng Esc hay bấm lớp phủ, state React đồng bộ thế nào?**
Esc đóng ở tầng trình duyệt, nên nghe `onClose` để `setOpen(false)`. Muốn chặn đóng (form chưa lưu) thì xử lý `onCancel`. Bấm lớp phủ mặc định không đóng. Thuộc tính `closedby="any"` bật "light dismiss", và trong JSX phải viết đúng chữ thường `closedby`.
- *Hỏi dồn:* "Muốn modal mờ dần khi đóng thì phải bỏ `<dialog>` gốc?" → Không. MDN hướng dẫn CSS transition với `@starting-style`, `overlay` và `transition-behavior: allow-discrete`. Focus vẫn về nút mở ngay khi `close()`, không chờ hiệu ứng.

### Bẫy và đánh đổi

- Đặt `role="status"` trong nhánh điều kiện (thay chỗ spinner): vùng ra đời cùng lượt với nội dung.
- Focus vào wrapper bọc cả app sau mỗi lần đổi route: Gatsby đã thử và ghi nhận nội dung không được đọc nhất quán trên một số tổ hợp trình đọc màn hình và trình duyệt. Họ đề xuất focus vào heading.
- Chuyển focus giúp người dùng bàn phím, nhưng viền focus trên phần tử không bấm được có thể làm người nhìn bối rối. Kiểm với người dùng thật.
- `<dialog>` không quay vòng Tab hẳn trong trang (focus có thể sang giao diện trình duyệt rồi quay lại). Tự viết focus trap thì phải lo mọi trường hợp biên: nút mở bị gỡ, phần tử bị `disabled` giữa chừng, modal lồng nhau.
- Nút mở bị gỡ trong lúc modal mở: kiểm `isConnected` rồi focus vào một tiêu đề `tabIndex={-1}` thay vì để rơi về `<body>`.
- Sự kiện từ portal lan theo cây React, không theo cây DOM: `onKeyDown` ở cha có thể bắt cả Esc của modal.
- Không dùng `showModal()` cho panel phụ không chặn trang, vì modal làm cả trang inert.

### Đọc sâu

- [MDN: ARIA live regions](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions)
- [MDN: `<dialog>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog)
- [WAI-ARIA APG: Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)

---

## 11. Testing

### Cốt lõi

Test nên giống cách phần mềm được dùng. Testing Library viết: "The more your tests resemble the way your software is used, the more confidence they can give you." Test bám **implementation detail** (chi tiết cài đặt: tên hook, state nội bộ, class CSS) thì vỡ khi refactor không đổi hành vi, và còn che lỗi thật: mock một hook thì test vẫn xanh khi hook gửi sai tham số.

**`act`** bảo đảm mọi cập nhật (render, effect, state) đã được áp vào DOM trước khi bạn kiểm, để test "chạy gần với cách React chạy trong trình duyệt". `render`, `fireEvent` và user-event của React Testing Library (RTL) đã bọc `act` sẵn. Vì vậy cảnh báo "not wrapped in act" thường nghĩa là **state đổi sau khi test đã thôi chờ**, ví dụ fetch trả về sau khi test kết thúc. Cách sửa là chờ đúng trạng thái cuối bằng `await findBy…`, không phải bọc thêm `act` hay chặn log.

Mock mạng ở **tầng request** bằng MSW thay vì mock hook. Trong trình duyệt MSW chặn ở tầng mạng bằng Service Worker, trong Node nó không vá module của ứng dụng. Một bộ handler dùng được cho mọi client.

### Sơ đồ

```mermaid
flowchart TD
  T["Test: render, user.type, user.click"] --> A["RTL đã bọc act: cập nhật đồng bộ đã áp vào DOM"]
  A --> F{"Còn việc async: fetch, timer?"}
  F -->|"Không"| G["getByRole, getByLabelText rồi expect"]
  F -->|"Có"| W["await findByRole: chờ trạng thái cuối"]
  W --> G
  F -->|"Bỏ qua, test kết thúc sớm"| WARN["State đổi sau test: cảnh báo act"]
  WARN -.->|"đừng bọc thêm act, đừng chặn console"| W
```

### Tình huống thực chiến

**Refactor không đổi hành vi mà hàng chục test vỡ, test khác in cảnh báo act.**

- **Đo.** Phân loại test vỡ theo lý do: mock theo tên hook, selector theo class, kiểm state nội bộ. Đếm cảnh báo act trong log CI.
- **Khoanh vùng.** Cảnh báo act nằm ở các test có fetch mà assertion chạy trước khi response về.
- **Sửa.**

```jsx
test('tìm thấy sản phẩm', async () => {
  server.use(http.get('/api/products', () => HttpResponse.json([{ id: 1, name: 'Ghế' }]))); // MSW
  const user = userEvent.setup();
  render(<Search />);
  await user.type(screen.getByRole('searchbox', { name: /tìm/i }), 'ghế');
  expect(await screen.findByRole('link', { name: 'Ghế' })).toBeInTheDocument(); // chờ trạng thái cuối
});
```

- **Kiểm lại.** Đổi tên hook, đổi class: test vẫn xanh. Vitest không tự làm đỏ test khi có `console.error`, nên dùng `vitest-fail-on-console` (gọi `failOnConsole()` trong một file `setupFiles`) để cảnh báo act không lặng lẽ quay lại.

### Câu hỏi hay gặp

**H1. Vì sao `findBy…` không gây cảnh báo act dù state đổi trong lúc chờ?**
`findBy…` là `getBy…` cộng `waitFor`. RTL tắt cờ môi trường act trong lúc chờ rồi bật lại sau đó, và React chỉ cảnh báo khi cờ này bật.
- *Hỏi dồn:* "Khi nào cần tự gọi `act`?" → Khi cập nhật đến từ chỗ RTL không bọc, ví dụ tự `dispatchEvent`. Dùng dạng `await act(async () => …)`.

**H2. Nên dùng truy vấn nào?**
`getByRole` (kèm `name`) trước tiên, rồi `getByLabelText`, `getByText`. `data-testid` chỉ khi không khớp được theo role hay text, hoặc text động.
- *Hỏi dồn:* "`getByRole` chậm trên cây DOM lớn?" → Đúng, phép tính của nó tốn kém. Có thể đặt `hidden: true` để bỏ bước kiểm hiển thị, hoặc dùng truy vấn nhanh hơn ở chỗ nóng, đổi lại kém chắc hơn.

**H3. Ô tìm kiếm có debounce, test dùng fake timers thì `user.type` bị treo.**
user-event chèn độ trễ giữa các thao tác, nên phải truyền hàm tiến thời gian của test runner vào `advanceTimers`, ví dụ `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`. Tài liệu user-event không khuyên đặt `delay: null`.
- *Hỏi dồn:* "Vitest không bật `globals` thì sao?" → RTL chỉ tự cleanup khi có `afterEach` toàn cục. Bật `globals` hoặc tự gọi `cleanup()` trong `afterEach`.

### Bẫy và đánh đổi

- Sửa test cho khớp code mới (đổi mock sang hook mới): xanh lại nhưng vẫn bám chi tiết, lần refactor sau lại vỡ.
- Bọc thêm `act` quanh `render` là vô ích. Chặn `console.error` là giấu đúng tín hiệu báo test kết thúc sớm.
- jsdom không tính layout: hành vi phụ thuộc kích thước, cuộn, vị trí, focus bằng Tab phải kiểm trên trình duyệt thật.
- Mock hook vẫn hợp lý khi hook bọc một SDK bên thứ ba không đi qua mạng, nơi không có tầng request để chặn.
- MSW cần giữ handler cho từng endpoint, là thêm hạ tầng phải bảo trì.

### Đọc sâu

- [react.dev: act](https://react.dev/reference/react/act)
- [Testing Library: Guiding Principles](https://testing-library.com/docs/guiding-principles)
- [Testing Library: About Queries](https://testing-library.com/docs/queries/about)

---

## 12. Kiến trúc component và xử lý lỗi

### Cốt lõi

**Chia sẻ dữ liệu.** Thứ tự react.dev khuyên: props trước, rồi composition (truyền JSX qua `children`), cuối cùng mới Context: "Before you use context, try passing props or passing JSX as children." Prop drilling rõ ràng vì mỗi component nói ra nó cần gì, và chỉ thành vấn đề khi dài dòng qua nhiều tầng hoặc nhiều nhánh xa cùng cần. Composition gỡ các tầng chỉ làm khung mà không thêm phụ thuộc ẩn. Context hợp với dữ liệu nhiều nhánh xa cùng cần, nhưng ẩn luồng dữ liệu: component đọc context ở ngoài provider lặng lẽ nhận `defaultValue`.

**Compound component** (nhóm component phối hợp như `Tabs`/`Tab`) nên dùng Context chứ không `Children.map` + `cloneElement`. Cách sau chỉ bơm prop vào con trực tiếp, nên vỡ ngay khi ai đó bọc `Tab` trong component khác. react.dev nói thao tác trên `children` thường dẫn tới code mong manh.

**Error Boundary** bắt lỗi khi render, trong lifecycle và trong effect của cây con. Nó **không** bắt lỗi trong event handler, code bất đồng bộ (`setTimeout`, promise), lỗi khi render ở server, và lỗi của chính nó. Hiện chưa viết được Error Boundary bằng function component: dùng một class dùng chung hoặc gói `react-error-boundary`. Ở root, `createRoot` có `onCaughtError` (lỗi bị boundary bắt) và `onUncaughtError` (lỗi không ai bắt) để nối vào hệ thống giám sát kèm `componentStack`. Từ React 19, lỗi khi render bị boundary bắt không còn bị ném lại.

### Sơ đồ

```mermaid
flowchart TD
  A{"Dữ liệu cần đi xuống sâu"} --> B{"Tầng giữa chỉ là khung bố cục?"}
  B -->|"Có, chỉ một nhánh dùng"| C["Composition: truyền JSX qua children"]
  B -->|"Không"| D{"Nhiều nhánh xa cùng cần, đổi hiếm?"}
  D -->|"Có: theme, user"| E["Context, provider nhận children, hook tự ném lỗi khi thiếu provider"]
  D -->|"Không"| F["Giữ props, chấp nhận vài tầng"]
  E --> G["Tách context dữ liệu và context hàm cập nhật"]
```

```mermaid
flowchart TD
  ERR["Lỗi xảy ra"] --> W{"Ở đâu?"}
  W -->|"Render, effect, lifecycle"| EB{"Có Error Boundary phía trên?"}
  EB -->|"Có"| FB["Fallback của boundary gần nhất, gọi onCaughtError"]
  EB -->|"Không"| WS["React gỡ cả cây: trang trắng, gọi onUncaughtError"]
  W -->|"onClick, setTimeout, promise"| NB["Boundary không bắt"]
  NB --> T1["Lỗi dự kiến: try/catch, thông báo tại chỗ"]
  NB --> T2["Lỗi làm hỏng UI: set state rồi ném lại khi render, hoặc chạy trong startTransition của useTransition"]
  NB --> T3["Không ai catch: tới sự kiện error hoặc unhandledrejection của window"]
```

### Tình huống thực chiến

**Trang quản trị: một biểu đồ lỗi làm trắng cả trang, còn lỗi lưu trong `onClick` và trong `setTimeout` không lên hệ thống giám sát.**

- **Đo.** Truyền `onCaughtError` và `onUncaughtError` vào `createRoot`, nghe thêm `error` và `unhandledrejection` của `window`.
- **Khoanh vùng.** Biểu đồ ném lỗi khi render mà không có boundary, nên React gỡ cả cây. Lỗi `onClick` và `setTimeout` nằm ngoài phạm vi của boundary.
- **Sửa.**

```jsx
const root = createRoot(el, {
  onCaughtError: (error, info) => log('caught', error, info.componentStack),
  onUncaughtError: (error, info) => report('uncaught', error, info.componentStack),
});

// Boundary theo widget, reset khi đổi route
<ErrorBoundary FallbackComponent={WidgetError} resetKeys={[routeKey]}>
  <Chart />
</ErrorBoundary>

// Lỗi async muốn boundary hiện: chạy trong startTransition của useTransition
const [isPending, startTransition] = useTransition();
const onSave = () => startTransition(async () => { await save(); });
```

  Đặt boundary ở ba mức: gốc, route, widget. Phục hồi bằng `key` hoặc `resetKeys` theo route và nút "Thử lại".
- **Kiểm lại.** Một widget lỗi chỉ thay ô của nó. Mỗi loại lỗi tới đúng một chỗ báo cáo. Ở production tên component bị minify, nên bật xuất source map và tải lên hệ thống giám sát để dịch vị trí trong `componentStack`. `captureOwnerStack` chỉ có ở development.

### Câu hỏi hay gặp

**H1. Prop `user` đi qua năm tầng. Tạo Context ngay hay dùng composition?**
Đo trước xem ai đọc `user` và ai render. Bốn tầng giữa chỉ là khung thì cho chúng nhận `children` và để `App` ghép `Avatar`. Nhưng composition không giảm render khi chính chủ dữ liệu đổi state, vì chủ tạo mọi element. Nhiều nhánh xa cùng đọc thì dùng Context, đặt state trong provider nhận `children` để chỉ consumer render.
- *Hỏi dồn:* "Nút đăng xuất chỉ cần `logout` mà vẫn render khi `user` đổi?" → Tách context dữ liệu và context hàm (như `TasksContext` và `TasksDispatchContext` trên react.dev), bọc `logout` bằng `useCallback`. `memo` trên nút không cứu được.

**H2. Cùng một lỗi bị báo hai lần lên giám sát, vì sao?**
Gửi ở cả `onCaughtError` lẫn `componentDidCatch`: cùng một lỗi gọi cả hai, mỗi cái một lần. Chọn một chỗ gửi lỗi caught: cần ngữ cảnh của widget thì gửi ở boundary và để root chỉ ghi log. `onUncaughtError` vẫn gửi lỗi không ai bắt.
- *Hỏi dồn:* "Lỗi trong `useEffect` có bị boundary bắt không? Còn `setTimeout` đặt trong `useEffect`?" → Effect thì có. Callback `setTimeout` là code bất đồng bộ nên không, dù được đặt trong effect.

**H3. Boundary theo route mà sang route khác vẫn kẹt ở fallback?**
Boundary giữ state lỗi. Đặt `key` theo route (reset cả cây con) hoặc `resetKeys` của `react-error-boundary` (chỉ reset khi đang lỗi và key đổi), và dọn dữ liệu hỏng trong `onReset` để nút Thử lại không ném lặp.
- *Hỏi dồn:* "Lỗi lặp ở nhiều phiên làm tràn quota giám sát?" → Gộp trùng ở client theo `message` cộng dòng đầu của `componentStack`. Tách luồng "phiên này có lỗi" (không lấy mẫu) khỏi luồng chi tiết (gộp trùng và lấy mẫu) để tỉ lệ phiên lỗi không bị lệch.

### Bẫy và đánh đổi

- Một boundary quanh `<App />` chặn trang trắng nhưng một widget lỗi vẫn thay cả trang, và tạo ảo giác lỗi trong event đã được bắt.
- Boundary càng nhỏ càng nhiều fallback phải thiết kế (chữ, nút thử lại, cách báo cáo). Không bọc từng avatar. Widget phụ thuộc nhau (bảng và bộ lọc chung state) thì dùng chung một boundary.
- Ném lại vào boundary cho trải nghiệm thống nhất nhưng mất cả vùng giao diện. Lỗi dự kiến như lưu thất bại thì thông báo tại chỗ để người dùng thử lại.
- `startTransition` import thẳng từ `react` không gắn với component nào, nên Error Boundary không xử lý được lỗi từ Transition của nó.
- Context ẩn phụ thuộc và bắt test phải bọc provider. Tách một `Avatar` thuần nhận prop và một component mỏng đọc context giúp phần lớn test không cần provider.
- Compound component qua Context: `Tab` chỉ dùng được trong `Tabs`, cần hook tự kiểm để báo lỗi rõ.

### Đọc sâu

- [Passing Data Deeply with Context](https://react.dev/learn/passing-data-deeply-with-context)
- [Component: Error Boundaries](https://react.dev/reference/react/Component)
- [createRoot: onCaughtError, onUncaughtError](https://react.dev/reference/react-dom/client/createRoot)

---

## 13. Ôn nhanh 1 trang

| # | Câu hỏi | Một dòng trả lời |
|---|---|---|
| 1 | Ba bước của một lần cập nhật? | Trigger → render (thuần, có thể chạy nhiều lần) → commit DOM. Sau đó layout effect, paint, rồi effect. |
| 2 | State gắn với cái gì? | Vị trí trong cây, type và key. Đổi một trong ba là mount lại, mất state. |
| 3 | Index làm key sai khi nào? | Khi danh sách chèn, xóa, sắp lại: state ở lại vị trí, không đi theo phần tử. |
| 4 | Sinh key khi dữ liệu không có id? | Gán id một lần lúc nhập dữ liệu (`crypto.randomUUID`, bộ đếm). Không sinh trong render, không băm nội dung. |
| 5 | Reset state khi đổi hồ sơ? | `key={userId}` trên đúng cây con cần reset. Không reset trong `useEffect`. |
| 6 | Vì sao ô mất focus khi gõ? | Component khai báo trong component: type mới mỗi lần render. Đưa ra mức module, bật lint `static-components`. |
| 7 | Vì sao `memo` vô dụng? | Có prop là object, hàm hay children tạo trong render. `memo` so bằng `Object.is`. |
| 8 | Cách bỏ render rẻ nhất? | Đưa state xuống thấp, truyền phần tĩnh qua `children`, trước khi thêm `useMemo`/`useCallback`. |
| 9 | Bật React Compiler an toàn? | Lint Rules of React trước, sửa memo che lỗi, bật theo thư mục có gating, đo INP và tỷ lệ lỗi. `"use no memo"` để cô lập. |
| 10 | Stale closure là gì? | Callback sống lâu giữ props, state của lần render tạo ra nó. |
| 11 | Khi nào dùng `useEffectEvent`? | Phần trong effect chỉ cần đọc giá trị mới nhất, không nên làm effect chạy lại. Từ React 19.2. |
| 12 | Có được tắt `exhaustive-deps`? | Không. Chứng minh giá trị không phải dependency: tạo trong effect, tách giá trị nguyên thủy, dùng Effect Event. |
| 13 | Race condition khi fetch trong effect? | Cleanup bằng cờ `ignore` hoặc `AbortController`. Màn hình thật thì dùng framework hoặc thư viện cache. |
| 14 | Effect chạy hai lần ở dev? | Strict Mode kiểm cleanup. Sửa cho cleanup đối xứng, không tắt Strict Mode, không dùng ref cờ. |
| 15 | Mua hàng, trừ điểm đặt ở đâu? | Event handler, kèm idempotency key ở server. Không đặt trong effect. |
| 16 | Chuỗi effect set state? | Đó là state dẫn xuất: tính trong render. Mỗi effect set state là thêm một commit với giá trị cũ. |
| 17 | Debounce hay `useDeferredValue`? | Debounce giảm request. Deferred cho render nền ngắt được, cần `memo`. Có gọi mạng thì dùng cả hai. |
| 18 | Transition cho text input? | Không được. State của ô phải khẩn, tách state thứ hai hoặc dùng `useDeferredValue`. |
| 19 | `setState` sau `await` trong Transition? | Không còn là Transition. Bọc lại `startTransition` sau mỗi `await`. |
| 20 | Bảng thành spinner khi sang trang? | Cập nhật khẩn làm boundary đã hiện quay về fallback. Bọc `setPage` trong `startTransition`. |
| 21 | `use(fetch())` nhấp nháy mãi? | Promise tạo trong render bị tạo lại. Cache ngoài component đang suspend: loader, Server Component, thư viện cache. |
| 22 | Suspense có gỡ waterfall không? | Không. Request bắt đầu ở nơi tạo promise. Đưa lên route hoặc preload. |
| 23 | Suspense có bắt lỗi không? | Không. Cần Error Boundary cạnh mỗi Suspense boundary. |
| 24 | `'use client'` đánh dấu gì? | Ranh giới module và mọi phụ thuộc bắc cầu. Đẩy xuống lá, phần server đi qua `children`. |
| 25 | Props qua ranh giới server → client? | Phải serialize được. Hàm thường và instance class tự định nghĩa thì không. |
| 26 | Hydration mismatch? | Lệch là bug. Sửa nguồn lệch (múi giờ, `window`). `suppressHydrationWarning` chỉ một cấp và không vá chữ. |
| 27 | Server Function an toàn? | Là endpoint công khai: validate đối số, xác thực, phân quyền trên đúng tài nguyên. |
| 28 | Context làm render lan rộng? | `value` inline thì `useMemo`. Gộp nhiều thứ thì tách context hoặc store ngoài. `memo` không chặn context. |
| 29 | `useSyncExternalStore` render vô hạn? | `getSnapshot` trả object mới. Phải trả cùng giá trị khi store chưa đổi. |
| 30 | Server state đặt ở đâu? | Lớp cache theo key: khử trùng, cache, làm mới nền, invalidate. Không chép vào store toàn cục. |
| 31 | Chống submit hai lần? | `useFormStatus` khóa nút, reducer tự chặn, idempotency key ở server. `useActionState` chỉ xếp hàng. |
| 32 | Optimistic update lỗi thì sao? | `useOptimistic` tự về giá trị thật khi Transition kết thúc, chỉ cần báo lỗi. Không lạc quan với thanh toán. |
| 33 | Thông báo cho screen reader? | Live region có sẵn trong DOM, chỉ đổi chữ, mức polite. Đổi route thì đổi title và focus `h1`. |
| 34 | Modal đúng chuẩn? | `<dialog>` + `showModal()`, `close()` trong cleanup của `useLayoutEffect`, `onClose` đồng bộ state. |
| 35 | Cảnh báo act? | State đổi sau khi test thôi chờ. `await findBy…`, không bọc thêm act. |
| 36 | Error Boundary không bắt gì? | Event handler, code async, render ở server, lỗi của chính nó. Dùng try/catch, ném lại khi render, hoặc Transition. |
| 37 | Báo lỗi lên giám sát? | `onCaughtError`, `onUncaughtError` của `createRoot`, `onRecoverableError` của `hydrateRoot`, kèm source map. |
| 38 | Đo trên production? | `<Profiler>` tắt ở bản production, dùng bản profiling (`react-dom/profiling`). RUM cho INP p75, tốt khi ≤ 200 ms. |

---

## 14. Thuật ngữ Anh–Việt

| Thuật ngữ | Nghĩa ngắn |
|---|---|
| Render | React gọi component để tính JSX mới, chưa đụng DOM |
| Commit | Áp thay đổi vào DOM |
| Paint | Trình duyệt vẽ lại màn hình |
| Reconciliation | Đối chiếu cây mới với cây cũ để biết giữ hay thay node |
| Key | Định danh phần tử anh em trong danh sách, quyết định danh tính component |
| Mount / Unmount | Component được thêm vào / gỡ khỏi cây (state được tạo / bị hủy) |
| Referential equality, `Object.is` | So tham chiếu, không so nội dung |
| Memoization | Ghi nhớ kết quả để bỏ qua việc tính lại |
| Rules of React | Quy tắc: component và hook thuần, không sửa props hay state, gọi Hook đúng chỗ |
| React Compiler | Công cụ build tự memo component và hook |
| Closure / Stale closure | Hàm giữ biến của lần render tạo ra nó / giữ giá trị đã cũ |
| Reactive value | Giá trị có thể đổi giữa các lần render: props, state, biến trong thân component |
| Dependency array | Mảng giá trị quyết định khi nào effect chạy lại |
| Effect Event | Hàm từ `useEffectEvent`, đọc giá trị mới nhất mà không làm effect chạy lại |
| Cleanup | Hàm effect trả về, hoàn tác việc setup đã làm |
| Strict Mode | Chế độ development chạy thêm render và effect để lộ code không thuần, thiếu cleanup |
| Race condition | Kết quả phụ thuộc thứ tự response về, không phải thứ tự gửi |
| Derived state | Giá trị tính được từ props, state khác, không nên lưu thành state |
| Concurrent rendering | Render có thể nhường luồng, bỏ dở rồi làm lại |
| Transition | Cập nhật không khẩn, bị cập nhật khẩn ngắt |
| Action | Hàm (có thể async) chạy trong Transition, dùng cho form và mutation |
| Suspend / Fallback | Component tạm dừng vì chờ dữ liệu / UI thay thế trong lúc chờ |
| Network waterfall | Request nối đuôi nhau thay vì song song |
| Preload | Bắt đầu tải dữ liệu trước khi component cần |
| SSR | Server-side rendering: render HTML trên server |
| Hydration | Gắn logic React vào HTML có sẵn từ server |
| Hydration mismatch | Lượt render đầu ở client khác HTML server |
| Streaming SSR | Server gửi HTML từng phần theo Suspense boundary |
| Server Components (RSC) | Component chỉ chạy trên server, code không vào bundle client |
| Server Function | Hàm server mà client gọi được qua mạng (`'use server'`) |
| Serializable | Chuyển được thành dữ liệu để gửi qua mạng |
| IDOR | Truy cập tài nguyên của người khác vì chỉ kiểm đăng nhập, không kiểm quyền trên tài nguyên |
| Tearing | Cùng dữ liệu hiển thị hai giá trị khác nhau trong một lần cập nhật |
| Snapshot | Giá trị bất biến của store tại một thời điểm |
| Server state / Client state | Dữ liệu thuộc về server, ta giữ bản sao / dữ liệu chỉ tồn tại ở client |
| Invalidate | Đánh dấu cache lỗi thời để tải lại |
| Optimistic update | Cập nhật giao diện trước khi server xác nhận |
| Idempotency key | Khóa giúp server nhận ra request gửi lại của cùng một thao tác |
| Live region | Vùng DOM mà trình đọc màn hình đọc khi nội dung đổi |
| Inert | Phần tử không nhận focus, không tương tác được |
| Focus trap | Giữ focus bàn phím bên trong một vùng (modal) |
| Implementation detail | Chi tiết cài đặt người dùng không thấy (tên hook, state nội bộ) |
| Error Boundary | Component bắt lỗi render của cây con và hiện fallback |
| Profiler / Profiling build | Công cụ đo render / bản build production có bật đo |
| INP | Interaction to Next Paint: độ trễ từ tương tác tới lần vẽ kế tiếp, tốt khi ≤ 200 ms |
| Long task | Tác vụ chiếm luồng chính lâu, chặn phản hồi |
| Virtualization | Chỉ render phần danh sách đang nằm trong khung nhìn |
