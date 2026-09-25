# Mảng 2 — Bộ nhớ

Chín chế độ hỏng quanh việc thứ đáng lẽ phải được thu gom lại còn bị giữ, và cách chứng minh ai đang giữ nó.

---

## CDH-02-01: Đóng hộp thoại xuất báo cáo 10 lần, ô filter `Detached` còn đúng 10 hàng vàng

### Tình huống

Tool vận hành kho. Nút "Xuất báo cáo" mở hộp thoại có bảng xem trước 20 dòng × 10 cột, mỗi ô một
`<span>` bọc nội dung: 200 `<td>` + 200 `<span>` + 20 `<tr>` + `<tbody>` + `<table>` + nút +
`<div>` = **424 element**. Enter phải bấm nút chính, nên hộp thoại đăng ký phím tắt vào bộ điều
phối dùng chung:

```ts
// shortcuts.ts
const handlers: Handler[] = [];
window.addEventListener('keydown', (e) => handlers.forEach((h) => h(e)));
export const registerHotkey = (fn: Handler) => { handlers.push(fn); };
```

```tsx
function ExportDialog({ rows, onClose }) {        // rows: 2.000 dòng đã tải, ~4,1MB
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const panel = panelRef.current;               // sao node ra một biến cục bộ
    if (!panel) return;
    registerHotkey((e) => {
      if (e.key !== 'Enter' || rows.length === 0) return;
      panel.querySelector<HTMLButtonElement>('[data-primary]')?.click();
    });
  }, [rows]);

  return (
    <div className="export-panel" ref={panelRef}>
      <PreviewTable rows={rows.slice(0, 20)} />
      <button data-primary onClick={onClose}>Xuất</button>
    </div>
  );
}
```

QA mở rồi đóng đúng 10 lần, bấm **Collect garbage** trong Memory panel rồi chụp heap snapshot: ô
filter gõ `Detached` ra **10 hàng** `Detached <div class="export-panel">`. Chrome Task Manager
(macOS: thanh menu **Window → Task Manager**; Windows và Linux: menu ⋮ → More tools → Task
Manager, hoặc `Shift+Esc`): cột **JavaScript Memory** của tab đi từ 78MB lên 119MB và không tụt
lại. Elements panel sạch, không còn `.export-panel` nào. Không lỗi, không ai báo bug.

### Câu hỏi

Node đã rời `document` và React đã unmount component. Vậy mười cây con kia ai còn giữ, và vì sao
thêm `panelRef.current = null` vào cleanup không đổi được con số nào?

### Thực sự đang xảy ra gì

`shortcuts.ts` nạp một lần nên mảng `handlers` nằm trong scope module — reachable từ GC root cho
tới khi tab đóng. `registerHotkey` chỉ có `push` và effect không trả cleanup, nên mười lần mở là
mười closure được thêm vào.

Closure không phải hàm trơ. V8 cấp cho mỗi scope có biến bị closure bắt một object `Context`.
Thân handler nhắc `panel` (biến của lần chạy effect) và `rows` (biến của lần render component) —
hai scope, nên closure giữ context của effect và context đó giữ tiếp context của component qua
liên kết bao ngoài. Một đường tới `<div class="export-panel">`, một đường tới mảng 2.000 dòng, và
cả hai chỉ mất đường về GC root khi context của effect mất.

Giữ một node trong cây đã gỡ là giữ cả cây: từ `<div>` xuống `childNodes` tới mọi hậu duệ, từ hậu
duệ ngược `parentNode` về gốc — cả cụm là một thành phần liên thông trong heap graph, GC thấy đúng
một cạnh đi vào là giữ nguyên cả 424 element.

Gán `null` cho ref vô nghĩa vì React **đã** làm việc đó: ở commit phase, khi fiber bị xoá React
chạy `safelyDetachRef` — ref dạng object thì gán `current = null`, ref dạng callback thì gọi lại
với `null`. Hộp thoại đóng xong `panelRef.current` đã là `null` mà cây con vẫn còn, vì
`const panel = panelRef.current` **sao giá trị** ra một binding riêng trong scope của lần chạy
effect. Hai đường đi tới node, độc lập nhau; cắt đường qua ref không chạm đường qua context.

### Cách chứng minh

**1. Chụp, lọc, đọc màu.** DevTools → tab **Memory** → **Heap snapshot** → **Take snapshot**.
DevTools chạy GC trước khi chụp, nên mọi thứ còn trong ảnh là thứ thật sự còn reachable — khác con
số Task Manager, nơi trình duyệt có thể giữ lại vùng nhớ đã giải phóng để tái dùng.

Ô filter gõ `Detached`. Hàng tô **vàng** là node có tham chiếu **trực tiếp** từ JavaScript; hàng
tô **đỏ** là node detached không bị JS trỏ thẳng, sống nhờ nằm chung cây với một node vàng. Ở đây
có đúng **10 hàng vàng** `Detached <div class="export-panel">`: bằng số lần mở hộp thoại, mỗi
hàng một chỗ phải sửa.

**Đừng đếm tổng số hàng.** Cờ detached chỉ gắn cho element, không gắn cho node văn bản, và Chrome
chỉ lan nó xuống con cháu khi heap còn nhẹ: trên Chrome 153, cùng kịch bản ra **4.240** hàng lúc
heap gần rỗng nhưng **đúng 10** khi mỗi hộp giữ 4,1MB dữ liệu. Hàng vàng không đổi. Nhãn đổi theo
phiên bản, cách đọc thì không.

**2. Retainers cho biết ai giữ.** Chọn một hàng vàng → panel **Retainers** ở nửa dưới, đọc từ
trên xuống là đi ngược về GC root:

```
Detached <div class="export-panel"> @81723
 └─ panel in system / Context @81801
     └─ context in () @81845          ← chính closure đã push vào handlers
         └─ 4 in Array @79211
             └─ handlers in system / Context @79105   ← scope cấp module shortcuts.ts
```

Tên cạnh là tên biến thật trong mã, nên chuỗi này đọc thẳng ra chỗ phải sửa. Nó kết thúc ở một
`system / Context` không còn retainer phía trên → scope sống suốt phiên. Kết thúc ở `Window` thì
thủ phạm là listener gắn thẳng lên `window`, hỏng kiểu khác.

**3. Ba con số, ba ý nghĩa — và đọc trên đúng hàng.** **Shallow Size** của hàng `Detached <div>`
là **104 byte** vì nó không tính con cháu — kết luận "trăm byte, bỏ qua" từ con số đó là sai.
**Retained Size** của chính hàng div ấy **52KB**: 424 element của cây con, trong đồ thị là 626
node vì thêm node văn bản và chuỗi — đừng trộn hai phép đếm. Nó không gồm `rows`, thứ vẫn tới
được từ GC root qua `Context → handlers → scope module`.

Con số giải thích được +41MB nằm ở **hàng khác**: hàng `panel in system / Context` ở bước 2, tức
context của lần chạy effect, Retained Size ≈**4,15MB** — mảng `rows` 4,1MB cộng cây con 52KB, vì
cắt chính context đó thì cả hai cùng mất đường về GC root. Nhân 10 ra 41,5MB, trong đó 0,5MB là
DOM nên nằm ngoài cột **JavaScript Memory**: cột ấy tăng 41MB. Đừng đọc nhầm sang hàng
`handlers in system / Context` ở cuối chuỗi: nó giữ cả mười lần mở nên Retained Size của nó là
~41,5MB, đúng tổng chứ không phải chi phí một lần. Chỉ hàng của effect mới cho kết luận phần nặng
là dữ liệu, không phải DOM.

**4. Comparison để chắc nó tuyến tính theo thao tác.** Snapshot 1 → mở rồi đóng đúng **một** lần →
snapshot 2 → đổi dropdown **Summary** sang **Comparison**, lọc `export-panel`: `# Delta` **+1**,
`# Deleted` **0** — lọc tên class chứ không lọc `Detached`, vì lý do ở bước 1. `# Deleted` cũng
là 1 thì hộp thoại cũ có được thu, là bloat tạm thời. Lưu ý một `console.log(el)` trong lịch sử
Console cũng đủ giữ node lại.

### Cách sửa

Registry trả hàm gỡ, effect trả hàm đó ra làm cleanup:

```ts
const handlers = new Set<Handler>();
window.addEventListener('keydown', (e) => {
  for (const h of [...handlers]) h(e);       // sao chép: handler có thể tự gỡ mình khi đang chạy
});
export function registerHotkey(fn: Handler) {
  handlers.add(fn);
  return () => { handlers.delete(fn); };     // khớp theo danh tính, đúng luật removeEventListener
}
```

```tsx
useEffect(() => {
  const panel = panelRef.current;
  if (!panel) return;
  return registerHotkey((e) => { /* … */ }); // trả thẳng hàm gỡ
}, [rows]);
```

Hai chỗ nữa nên sửa cùng lúc, mỗi chỗ cắt một phần Retained Size. **Đừng sao node ra biến:** đọc
`panelRef.current` lúc handler chạy, React tự gán `null` khi unmount nên kể cả quên gỡ đăng ký
thì cây con 424 element vẫn được thu. **Đừng bắt cả `rows`:** bắt `rows.length > 0` thay vì cả
mảng.

### Vì sao cách sửa hiển nhiên lại sai

**`panelRef.current = null` trong cleanup.** Bản vá được đề xuất nhiều nhất, và nó không đổi con
số nào: chạy lại 10 lần vẫn đúng 10 hàng vàng, Task Manager vẫn +41MB. Bản vá hấp dẫn vì nó
*nghe* đúng với câu "ref giữ node", và vì không ai đo lại sau khi merge.

**`panel.innerHTML = ''` trong cleanup.** Nguy hiểm hơn vì nó *có* làm con số đẹp lại: gỡ hết con
cháu thì Retained Size mỗi hàng vàng tụt từ 52KB còn trăm byte, và người đo kết luận "hết rò rỉ".
Nhưng `handlers` vẫn dài thêm 1 mỗi lần mở, closure vẫn giữ `rows`, nên 41MB không giảm — bạn phá
**phép đo** chứ không phá **rò rỉ**. Biến thể `panel.remove()` trong `useLayoutEffect` — chạy
*trước* khi React gỡ node khỏi cha, còn có thể làm React ném `NotFoundError` khi tới lượt nó gỡ.

### Đánh đổi

- Registry trả hàm gỡ: mọi nơi gọi `registerHotkey` phải giữ và gọi hàm đó, quên thì im lặng y
  như cũ, và lint không bắt được việc bỏ quên một giá trị trả về.
- Chỉ bắt `rows.length` cắt được 4,1MB mỗi instance, đổi lại `rows` phải nằm trong deps để handler
  đọc được dữ liệu mới — tức đăng ký lại mỗi lần dữ liệu về.

### Câu đào sâu

- "Nếu thân closure chỉ nhắc `panel` thôi thì `rows` có được thu không?" Chỗ hay gãy: trả lời
  "closure luôn giữ toàn bộ scope cha" như một quy tắc cứng. V8 chỉ đưa vào `Context` những biến
  thật sự bị một closure nào đó trong scope bắt — nhưng mọi closure sinh trong **cùng một scope
  dùng chung một `Context`**, nên một handler nhỏ vẫn có thể giữ biến nó không nhắc tới, chỉ vì
  một closure anh em nhắc tới. Kiểm bằng cách đọc tên cạnh ở Retainers.
- "Dùng callback ref thay `useRef` thì có an toàn hơn không?" Chỗ hay gãy: nghĩ callback ref an
  toàn hơn theo bản chất. React gọi callback ref với `null` khi unmount đúng như nó gán
  `current = null` cho object ref. Nhưng callback ref mà *cất* node ra biến ngoài
  (`node => { saved = node }`) và không xử lý nhánh `null` thì tạo ra đúng chế độ hỏng này.

### Nối với

- `CDH-02-02` — cùng luật khớp theo danh tính hàm: ở đó là `removeEventListener`, ở đây là
  `Set.delete`, cả hai im lặng khi nhận một hàm khác.
- `CDH-02-05` — cùng hình dạng: registry bên ngoài React giữ thứ React tưởng đã bỏ.
- `CDH-01-08` — mặt kia của cùng cơ chế `Context`: ở đó closure giữ giá trị cũ gây sai dữ liệu.
- Câu 17 và Câu 18 trong giáo án.

## CDH-02-02: Chuyển route 30 lần, `getEventListeners(window).resize.length` trả về 30

### Tình huống

Bảng điều khiển vận hành chọn số cột theo bề rộng cửa sổ. Hook viết theo khuôn "ref luôn giữ bản
mới nhất":

```tsx
function useViewportWidth() {
  const [width, setWidth] = useState(() => window.innerWidth);
  const handleResize = () => setWidth(window.innerWidth);   // hàm mới ở mỗi lần render

  const handlerRef = useRef(handleResize);
  handlerRef.current = handleResize;                        // "luôn giữ bản mới nhất"

  useEffect(() => {
    window.addEventListener('resize', handlerRef.current);
    return () => window.removeEventListener('resize', handlerRef.current);
  }, []);

  return width;
}
```

Trang có polling 5 giây nên nó render lại đều đặn. Vào rồi rời trang 30 lần, đứng ở một route
khác, Console gõ `getEventListeners(window).resize.length` ra **30**; con số đúng phải là **0**.
Kéo cạnh cửa sổ một lần, Performance panel ghi một tác vụ `resize` dài **190ms** thay vì 6ms lúc
mới mở app. Console không có dòng đỏ nào — cảnh báo "Can't perform a React state update on an
unmounted component" đã bị gỡ từ React 18. Heap snapshot lọc `Detached` ra **0 hàng**, JS heap
trước và sau 30 lần chuyển route chênh dưới 1MB.

### Câu hỏi

Cleanup có tồn tại, có chạy, và gọi đúng `removeEventListener` với đúng `'resize'`. Vậy vì sao số
listener vẫn tăng 1 mỗi lần mount, và vì sao đây là rò rỉ mà heap snapshot không thấy?

### Thực sự đang xảy ra gì

`addEventListener` lưu listener theo bộ ba **`type` + danh tính hàm + cờ `capture`**.
`removeEventListener` duyệt danh sách tìm đúng bộ ba; không khớp thì nó **không làm gì và không
báo gì** — không ném lỗi, không trả giá trị, nên lỗi loại này không có triệu chứng tại chỗ.

Theo dấu `handlerRef.current`: render 1 tạo `f1`, effect gắn `f1` và vì deps rỗng nên nó chỉ chạy
một lần; mỗi lần render sau, dòng `handlerRef.current = handleResize` ghi đè ref bằng `f2`, `f3`,
… `fn`; lúc unmount cleanup đọc `handlerRef.current` **tại thời điểm đó** — là `fn` — nên
`removeEventListener('resize', fn)` không tìm thấy gì và `f1` ở lại vĩnh viễn.

Điểm mấu chốt dễ nói sai: "hàm tạo mới mỗi render" **tự nó không gây rò rỉ**. Hàm cleanup trả ra
là closure của *cùng lần chạy effect* với phần setup, nên nếu cả hai cùng đọc một biến cục bộ thì
danh tính luôn trùng. Rò rỉ chỉ xuất hiện khi setup và cleanup đọc hàm từ một **ô nhớ dùng chung
có thể bị ghi đè giữa hai thời điểm** — ở đây là `handlerRef.current`.

Hệ quả kiểm chứng được: rò rỉ chỉ xảy ra nếu component **render lại ít nhất một lần** sau khi
mount. Đó là lý do bug này qua được review: ở màn hình tĩnh nó "chạy đúng".

Vì sao heap không phình: `window` không bao giờ detach nên không node DOM nào bị giữ. Closure `f1`
giữ `setWidth`, mà `setWidth` là `dispatchSetState` đã `bind` vào fiber, nên về lý thuyết nó chạm
tới fiber — nhưng React 18 chủ động xoá gần hết các trường của fiber đã bị xoá sau khi commit xong
(`detachFiberAfterEffects`), nên phần thật sự bị giữ chỉ vài KB mỗi listener. Rò rỉ này nguy hiểm
vì **không có giới hạn trên**, không phải vì nó nặng.

### Cách chứng minh

**1. Đếm listener, đừng đo heap.** Console gõ `getEventListeners(window).resize?.length ?? 0`. Ghi
con số nền khi app vừa mở và chưa vào trang — ở app này là **0** — rồi vào–rời 10 lần và đọc lại:
**10**. Thứ cần theo dõi là *độ tăng*, không phải giá trị tuyệt đối: app có sẵn listener `resize`
của thư viện khác thì lấy con số nền đó làm mốc. Effect có deps rỗng nên mỗi lần mount gắn đúng một
listener; tăng đúng 1 mỗi vòng nghĩa là không lần gỡ nào ăn. `getEventListeners` là hàm tiện ích
**của Console DevTools**, không có trong mã trang, và chỉ đọc execution context đang chọn ở
dropdown trên cùng Console (mặc định `top`).

**2. Phân biệt "không có cleanup" với "cleanup gỡ nhầm hàm".** Hai giả thuyết cho cùng một triệu
chứng mà bước 1 không tách được. Chạy hai lần:

- Vào trang rồi **rời trong vòng 5 giây**, trước nhịp polling đầu tiên — component chưa render lại
  lần nào: số listener **không tăng**.
- Vào trang, đợi qua một nhịp polling rồi rời: số listener **+1**.

Cleanup không tồn tại thì cả hai trường hợp đều +1. Chênh lệch chỉ xuất hiện khi cleanup *có* chạy
nhưng thứ nó truyền vào phụ thuộc số lần render — trỏ thẳng vào `handlerRef.current`.

**3. Tìm chỗ đã gắn.** Hai bước trên nói *có* rò rỉ và *vì sao*, nhưng không chỉ ra dòng mã. Dán
vào Console trước khi điều hướng rồi đọc stack in ra:

```js
const _add = EventTarget.prototype.addEventListener;
EventTarget.prototype.addEventListener = function (t, fn, o) {
  if (this === window && t === 'resize') console.trace('+resize');
  return _add.call(this, t, fn, o);
};
```

Hữu ích nhất khi nhiều hook cùng gắn `resize`: stack tách được hook nào trong số đó bỏ lại
listener. Đoạn vá sống tới khi reload.

**4. Đừng lấy kích thước heap làm bằng chứng.** Hai con số ở mục Tình huống là hình dạng *bình
thường* của chế độ hỏng này, không phải dấu hiệu trang sạch.

### Cách sửa

Khai handler **bên trong** effect. Cleanup trả ra từ cùng lần chạy đó nên nó đóng trên đúng hàm
setup đã gắn, hai đầu không thể lệch nhau được nữa:

```tsx
useEffect(() => {
  const onResize = () => setWidth(window.innerWidth);
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}, []);
```

Gắn nhiều listener trong một effect thì truyền `{ signal: ac.signal }` của một `AbortController`
rồi `ac.abort()` trong cleanup — một lệnh gỡ hết (hỗ trợ từ Chrome 90, Firefox 86, Safari 15).

Handler thật sự cần đọc state mới nhất mà không muốn gắn lại listener thì khuôn ref vẫn dùng
được — nhưng phải gắn một hàm **ổn định** gọi *qua* ref, không gắn thẳng `ref.current`:

```tsx
const latest = useRef(onResize);
useEffect(() => { latest.current = onResize; });

useEffect(() => {
  const stable = (e) => latest.current(e);   // danh tính cố định suốt vòng đời effect
  window.addEventListener('resize', stable);
  return () => window.removeEventListener('resize', stable);
}, []);
```

### Vì sao cách sửa hiển nhiên lại sai

**Bọc `useCallback` với deps rỗng.** `useCallback(() => setWidth(window.innerWidth), [])` làm danh
tính ổn định, `handlerRef.current` luôn là cùng một hàm, cleanup gỡ trúng, số listener về 0 — bản
vá được merge sau ba phút. Ba vấn đề.

Một, nó không sửa cơ chế. Cái sai là *đọc hàm từ một ô nhớ dùng chung ở thời điểm cleanup*;
`useCallback([])` chỉ tình cờ làm hai đầu trùng nhau. Ngày nào có người thêm một dep thật —
`useCallback(() => setWidth(measure(breakpoints)), [breakpoints])` — danh tính lại đổi giữa mount
và unmount, rò rỉ quay lại, lần này chỉ với người dùng có `breakpoints` đổi giữa phiên nên không
lặp lại được ở máy dev.

Hai, phép đếm ở bước 1 **không phân biệt được** "cleanup gỡ đúng hàm" với "hàm tình cờ trùng danh
tính". Muốn phân biệt thì cho deps của `useCallback` một giá trị đổi được, đổi nó giữa lúc trang
mở rồi đếm lại — số lại tăng.

Ba, `useCallback` deps rỗng đúng là khuôn sinh ra stale closure: khuôn đó lan sang handler có đọc
`filters` hay `docId` thì giá trị đóng băng ở lần render đầu — chế độ hỏng của `CDH-01-08`. Trớ
trêu là `handlerRef` được thêm vào ban đầu chính để chống stale closure.

**Bọc debounce ngay tại chỗ gắn.** Biến thể cùng gốc, hay gặp hơn nhiều: gắn bằng
`addEventListener('resize', debounce(handleResize, 200))` rồi gỡ bằng
`removeEventListener('resize', debounce(handleResize, 200))`. `debounce` trả hàm **mới ở mỗi lần
gọi**, nên hai dòng thao tác trên hai hàm khác nhau và phép gỡ không gỡ gì, kể cả khi
`handleResize` hoàn toàn ổn định. Đây là lý do phải nói "danh tính hàm" chứ không nói "hàm giống
nhau".

### Đánh đổi

- Khai handler trong effect làm nó không dùng lại và không test riêng được. Muốn test thì tách
  phần logic ra một hàm thuần rồi gọi từ trong effect.
- Khuôn `latest.current` giữ handler luôn mới nhưng che một lớp phụ thuộc: đọc mã không còn thấy
  handler dùng những gì, và `react-hooks/exhaustive-deps` cũng không soi qua ref được.

### Câu đào sâu

- "Gỡ mà truyền thêm `{ passive: true }` hay thiếu `{ capture: true }` thì sao?" Chỗ hay gãy: coi
  cả ba cờ như nhau. `capture` nằm trong bộ ba so khớp nên thiếu nó là không gỡ được gì; `passive`
  và `once` không tham gia phép so nên truyền hay không cũng vậy.
- "StrictMode ở dev có bắt được lỗi này không?" Chỗ hay gãy: trả lời "có, StrictMode bắt mọi
  effect thiếu cleanup". Không bắt được cái này: StrictMode chạy setup → cleanup → setup mà
  **không render lại** giữa hai bước, nên `handlerRef.current` không kịp đổi và phép gỡ trùng
  khớp. StrictMode phát hiện effect *không có* cleanup, không phát hiện cleanup *gỡ nhầm*.

### Nối với

- `CDH-02-01` — cùng luật khớp theo danh tính; ở đó thứ không gỡ được nằm trong một mảng đăng ký
  tự viết, hậu quả 4,2MB mỗi lần thay vì vài KB.
- `CDH-02-03` — cùng gốc: thứ dùng để huỷ được đọc từ một ô nhớ đã bị ghi đè giữa lúc setup và
  cleanup. Ở đó là `id` của timer trong một biến cấp module.
- `CDH-01-04` — StrictMode gọi effect hai lần ở dev; câu này là ví dụ về loại lỗi nó *không* bắt.
- Câu 17 trong giáo án.

## CDH-02-03: Rời trang danh sách 10 phút rồi, Network vẫn đếm 240 request trong một phút

### Tình huống

Trang "Đơn đang xử lý" hiển thị ba bảng cạnh nhau — đang lấy hàng, đang giao, chờ đối soát — cùng
một component `OrderTable` với prop `team` khác nhau. Mỗi bảng tự polling:

```tsx
let timerId: number;                                   // biến cấp module

function OrderTable({ team }) {
  const [rows, setRows] = useState<Order[]>(() => seedFromCache(team));  // 2.800 đơn, ~3,2MB

  useEffect(() => {
    timerId = window.setInterval(async () => {
      const fresh = await fetchOpen(team);
      setRows(mergeById(rows, fresh));                 // callback nhắc `rows`
    }, 5000);
    return () => clearInterval(timerId);
  }, [team]);

  return <Table rows={rows} />;
}
```

Sau một buổi sáng vào rồi rời trang 10 lần: đứng yên ở trang Cài đặt 60 giây, Network lọc
`status=open` đếm **240 request**, đáng lẽ phải là 0. Chrome Task Manager (macOS: thanh menu
**Window → Task Manager**) cho thấy cột **JavaScript Memory** đi từ 96MB lên 160MB và không tụt
sau khi bấm **Collect garbage**. Heap snapshot lọc `Detached` ra **0 hàng**.

### Câu hỏi

Cleanup có `clearInterval` và nó có chạy. Vậy vì sao vẫn còn timer sống, vì sao số request là 240
chứ không phải 12, và 64MB kia nằm ở đâu khi không có node DOM nào bị giữ?

### Thực sự đang xảy ra gì

`setInterval` trả một **số nguyên**, không phải handle tới timer. `clearInterval(id)` tra số đó
trong bảng timer của document; không có trong bảng thì nó im lặng bỏ qua — cùng luật im lặng khi
thất bại như `removeEventListener`.

`timerId` là biến **cấp module**: một ô nhớ duy nhất dùng chung cho mọi instance của
`OrderTable`. Ba bảng mount lần lượt, ô nhớ lần lượt giữ `id₁`, `id₂`, `id₃`, và sau khi cả ba
mount xong nó giữ `id₃`. Rời trang: React chạy ba cleanup, cả ba đọc cùng một ô nhớ và cùng thấy
`id₃`, nên `clearInterval(id₃)` chạy ba lần còn `id₁` với `id₂` không bao giờ bị huỷ. Mỗi lần vào
rồi rời trang bỏ lại đúng **2 timer**. Mười lần là 20 timer, mỗi timer 12 nhịp một phút: 240
request.

Lỗi không lộ ra khi chỉ có một instance: ghi rồi đọc mà không ai chen vào giữa thì cleanup gỡ
đúng. Nó chỉ xuất hiện khi có **quá một instance sống cùng lúc**, và đó là lý do nó qua được
review.

Phần bộ nhớ đến từ chỗ timer sống. Timer không phải object JS bạn đang giữ: nó nằm trong hàng đợi
timer của renderer, một GC root ngoài heap JS. Callback của nó — và mọi thứ closure của callback
bắt — sống tới khi `clearInterval` gọi đúng id hoặc document bị huỷ. Thân callback nhắc `rows`,
nên mỗi timer mồ côi ghim nguyên mảng 3,2MB của lần render mà effect chạy: 20 timer là 64MB không
bao giờ thu được, và không có node DOM nào trong đó — đúng như `Detached` ra 0.

Ở dev con số còn xấu hơn: StrictMode chạy hết lượt cleanup của cả cây rồi mới chạy lại lượt setup,
nên ngay khi vào trang đã có `id₁`, `id₂` mồ côi trước cả khi người dùng rời đi.

### Cách chứng minh

**1. Đọc hình dạng ở Network, không chỉ đọc con số.** Network panel, ô filter gõ `status=open`,
đứng yên ở trang khác 60 giây rồi nhìn waterfall: request đến thành **từng cặp** cách nhau vài
mili giây, và có **10 cặp** ở 10 pha khác nhau, mỗi cặp lặp lại đúng 5.000ms. Số cặp bằng số lần
đã vào–rời trang, số request mỗi cụm bằng số timer bỏ lại mỗi vòng. Nếu chỉ có **một** timer bị
rút chu kỳ xuống 250ms thì request cách đều nhau và không gom cụm — đó là cách phân biệt "một
timer chạy nhanh" với "nhiều timer cùng chu kỳ".

**2. Đếm timer sống.** Dán vào Console rồi mới thao tác:

```js
window.__live = new Set();
const _si = window.setInterval, _ci = window.clearInterval;
window.setInterval = (...a) => { const id = _si(...a); window.__live.add(id); return id; };
window.clearInterval = (id) => { window.__live.delete(id); _ci(id); };
```

Vào rồi rời trang 3 lần, đọc `window.__live.size`: ra **6**, đáng lẽ là 0. Con số **tăng đúng 2
mỗi vòng** mới là phần kết luận được: cleanup không chạy thì nó phải tăng **3** mỗi vòng. Tăng 2
nghĩa là cleanup *có* chạy và huỷ trùng một id — hai chẩn đoán khác nhau, hai chỗ sửa khác nhau.
Đoạn vá này chỉ sống tới lần reload kế tiếp.

**3. Loại giả thuyết nguồn nằm ngoài trang.** Performance panel → Record 15 giây khi đang ở trang
khác: track **Main** trống mà Network vẫn có request thì nguồn là service worker hoặc retry của
thư viện, không phải timer của trang.

**4. Đọc chuỗi Retainers để biết vì sao 64MB không thu được.** Heap snapshot → sắp theo **Retained
Size**. Summary gom theo constructor nên `system / Context` lên đầu dưới dạng **một hàng nhóm**,
và nhóm đó có hàng trăm mục; bấm mở rộng rồi sắp theo Retained Size thì khoảng 20 mục ~3,2MB nổi
lên trên, bỏ xa phần còn lại. Mở Retainers của một mục: chuỗi
**không** dẫn về bất kỳ biến nào trong mã bạn viết, nó dừng ở một nút native. Đó chính là dấu hiệu
nhận dạng của timer mồ côi — Retained Size lớn mà không ai trong mã của bạn giữ nó, vì thứ giữ nó
là hàng đợi timer của renderer. Rò rỉ do biến cấp module thì ngược lại: chuỗi kết thúc ở một
`system / Context` đọc ra đúng tên biến.

### Cách sửa

Đưa id vào scope của chính lần chạy effect:

```tsx
useEffect(() => {
  const id = window.setInterval(tick, 5000);   // binding riêng của lần chạy này
  return () => window.clearInterval(id);
}, [team]);
```

Mỗi lần effect chạy có một `id` riêng và cleanup đóng trên đúng binding đó. Không còn ô nhớ dùng
chung thì không còn gì để ghi đè, bất kể bao nhiêu instance sống cùng lúc.

Rồi cắt phần bộ nhớ bằng dạng hàm của setter:

```tsx
const fresh = await fetchOpen(team);
setRows((prev) => mergeById(prev, fresh));     // không nhắc `rows`, không ghim 3,2MB
```

Sửa này trả luôn một lỗi dữ liệu có sẵn: `rows` trong closure là bản của lần render mà effect
chạy, nên mọi lần merge sau đó đều merge vào dữ liệu cũ.

### Vì sao cách sửa hiển nhiên lại sai

**Chuyển sang `setTimeout` đệ quy.** Được đề xuất ngay khi ai đó đọc được "`setInterval` chồng
nhịp nếu request lâu hơn chu kỳ":

```tsx
let timerId;                                   // vẫn là biến cấp module

// trong component, cạnh timerId cấp module:
const loop = async () => {
  const fresh = await fetchOpen(team);
  setRows((p) => mergeById(p, fresh));
  timerId = window.setTimeout(loop, 5000);
};
useEffect(() => { loop(); return () => clearTimeout(timerId); }, [team]);
```

Gốc không bị đụng tới: `timerId` vẫn là ô nhớ dùng chung, ba bảng vẫn ghi đè lẫn nhau, hai vòng
lặp vẫn sống. Đổi lại rò rỉ đổi hình dạng theo hướng xấu hơn hai bậc.

Một, vòng lặp tự hẹn lại **sau khi** response về, nên chu kỳ trôi theo độ trễ server: request thôi
gom cụm và thôi cách đều. Đúng cái hình dạng bạn vừa dùng ở bước 1 để phát hiện ra nó biến mất.

Hai, có một cửa sổ mà `clearTimeout` không huỷ được gì. Nếu cleanup chạy đúng lúc `fetchOpen` đang
bay thì **chưa có** timeout nào đang chờ, `clearTimeout` huỷ một id đã bắn xong, tức không huỷ gì;
khi response về, `loop` hẹn một timeout mới — sau khi component đã unmount. Vòng lặp tự hẹn lại và
chạy tiếp, kể cả với cái bảng mà cleanup đọc **đúng** id. `setInterval` không có cửa sổ này vì một
id huỷ cả chuỗi nhịp.

Ba, muốn `setTimeout` đệ quy đúng thì phải có cờ huỷ riêng cho từng lần chạy effect — và khi đã
viết `let cancelled = false` bên trong effect thì thứ sửa được lỗi là **cái binding cục bộ** đó,
không phải việc đổi API.

**Đổi `timerId` thành `useRef`.** Cái này thật sự chữa được phần ba bảng ghi đè nhau, và cũng
không lệch trong cùng một component vì React chạy cleanup của lần trước xong mới chạy setup của
lần sau. Nhưng nó chỉ **dời** ô nhớ dùng chung chứ không bỏ: thêm một interval thứ hai trong cùng
component mà dùng lại `idRef` là lỗi quay lại y nguyên. Và nó không chạm tới 64MB, vì phần đó đến
từ việc callback bắt `rows`.

### Đánh đổi

- Id cục bộ bắt mọi thứ cần huỷ phải nằm trong cùng effect. Muốn tạm dừng polling từ một nút bấm
  thì trạng thái đó phải vào deps, tức effect chạy lại và nhịp polling bị đặt lại từ đầu mỗi lần
  bật tắt.
- `setRows(prev => …)` bỏ được closure nặng nhưng hàm merge không đọc được state khác của
  component; cần thêm dữ liệu thì phải kéo vào deps và chấp nhận dựng lại timer.

### Câu đào sâu

- "Nếu React chạy ba cleanup theo thứ tự ngược — bảng thứ ba trước — thì timer nào sống sót?"
  Chỗ hay gãy: nghĩ thứ tự cleanup quyết định id nào bị bỏ lại. Không đổi gì: ô nhớ đã chốt ở
  `id₃` từ trước khi cleanup đầu tiên chạy, nên cả ba lượt đều đọc `id₃` bất kể thứ tự, và
  `id₁` với `id₂` vẫn sống. Thứ quyết định là **thời điểm ghi cuối cùng**, không phải thứ tự đọc.
- "Ở dev đếm được 5 timer sống ngay khi vừa vào trang, production đếm 3. Sửa theo con số nào?"
  Chỗ hay gãy: đổ cho StrictMode rồi tắt nó đi. Năm là con số đúng của mã hiện tại dưới một vòng
  mount–unmount–mount; ba chỉ là con số may mắn vì production chạy ít hơn một vòng. Sửa xong thì
  cả hai phải là 3.

### Nối với

- `CDH-02-02` — cùng gốc: thứ dùng để huỷ được đọc từ một ô nhớ có thể bị ghi đè. Ở đó là
  `handlerRef.current`, ở đây là `timerId` cấp module.
- `CDH-02-01` — đối chiếu hai chuỗi Retainers: kết thúc ở `system / Context` đọc ra tên biến, so
  với kết thúc ở nút native.
- `CDH-01-04` — StrictMode gọi effect hai lần ở dev; ở đây nó nhân đôi số timer mồ côi ngay lúc
  vào trang.
- Câu 17 và Câu 90 trong giáo án.

## CDH-02-04: Bộ nhớ tăng đúng 3,4MB mỗi lần mở một lô hàng, và không có node detached nào

### Tình huống

Tool tra cứu vận đơn của bộ phận chăm sóc khách hàng. Mỗi lần mở một lô, trang gọi
`getShipment(id)`:

```ts
// api/shipments.ts
const cache = new Map<string, Shipment>();      // khoá là id dạng chuỗi

export async function getShipment(id: string) {
  const hit = cache.get(id);
  if (hit) return hit;
  const data = await fetch(`/api/shipments/${id}`).then((r) => r.json());
  cache.set(id, data);                          // không có chỗ nào xoá
  return data;
}
```

Mỗi lô khoảng 1.500 kiện nên response JSON 2,1MB, parse ra object nặng ~3,4MB trong heap. Một ca
trực 4 tiếng mở 200 lô: **JavaScript Memory** trong Chrome Task Manager (macOS: thanh menu
**Window → Task Manager**) đi từ 110MB lên 790MB và không tụt sau khi bấm **Collect garbage**.
Heap snapshot lọc `Detached` ra **0 hàng**, `getEventListeners(window)` không mục nào dài bất
thường, và ngồi yên không thao tác 20 phút thì con số đứng im.

### Câu hỏi

Không node detached, không listener dư, không timer nào chạy — mà bộ nhớ vẫn nhích đúng 3,4MB mỗi
lần mở một lô mới. Đây có phải rò rỉ không, ai đang giữ, và vì sao `cache.size` chỉ là 200?

### Thực sự đang xảy ra gì

`cache` khai ở cấp module. Module nạp một lần và scope của nó sống tới khi tab đóng, nên `cache`
reachable từ GC root suốt phiên — GC không bao giờ có lý do xoá nó.

`Map` giữ tham chiếu **mạnh** tới cả khoá lẫn giá trị. Một entry chỉ biến mất khi có người gọi
`delete` hoặc `clear`, và trong mã không có lời gọi nào như vậy. Vì vậy số byte bị giữ là hàm của
**số khoá khác nhau đã gặp** — không phải hàm của thời gian, của số lần render, hay của số
request. Ngồi yên thì nó đứng; mở lại một lô đã mở thì nó cũng đứng; chỉ mở một lô **mới** nó mới
nhích.

`Detached` ra 0 không phải một con số vô nghĩa, nó là thông tin: thứ đang tích luỹ là dữ liệu
thuần từ `JSON.parse`, không có node DOM nào dính vào. Nếu cache giữ cả element đã render hay một
ref thì đã thấy detached node, và chẩn đoán sẽ đi hướng khác.

Đây là chỗ phải nói rõ ở vòng phỏng vấn. Theo định nghĩa hẹp — bộ nhớ bị giữ mà chương trình
không còn đường chạm tới — đây **không** phải leak: mọi entry vẫn tra được bằng id, không có gì bị
mất dấu. Theo hệ quả thì nó giống hệt leak: tăng đơn điệu, không có trần, kết thúc bằng renderer
chạm trần heap và tab chết với trang "Aw, Snap!". Hai cách gọi tên dẫn tới hai cách sửa khác nhau,
nên trả lời "có" hay "không" mà không nói đang dùng định nghĩa nào là trả lời hụt.

### Cách chứng minh

**1. Tăng theo thời gian hay tăng theo thao tác.** Performance panel → tick ô **Memory** →
Record 3 phút. Đường **JS Heap** răng cưa, nhưng thứ phải đọc là **đáy** sau mỗi lần GC:

- Ngồi yên 3 phút: đáy phẳng → không phải timer, không phải subscription.
- Mở 10 lô **khác nhau**: đáy nhích 10 bậc, mỗi bậc ~3,4MB.
- Mở đúng **một** lô đó 10 lần liên tiếp: đáy nhích **một** bậc rồi phẳng.

Bước thứ ba là bước quyết định. Nếu mỗi request đều rò rỉ thì mở lại cùng một lô cũng phải làm đáy
nhích. Đáy phẳng chứng minh thứ tích luỹ được đánh chỉ mục theo **khoá** — tức một cache không có
chính sách xoá, chứ không phải rò rỉ theo request.

**2. Comparison để biết cái gì tích luỹ.** Snapshot 1 → mở 20 lô chưa từng mở → snapshot 2 →
dropdown **Summary** đổi sang **Comparison**, so với Snapshot 1, sắp theo **Size Delta** giảm dần.
Hàng đầu là `Object` với `# Delta` là bội số của 20, `Size Delta` khoảng +68MB, `# Deleted` gần 0.
Chọn một object mới, mở **Retainers**:

```
Object @44219
 └─ 118 in (object elements) @44001
     └─ table in Map @43990
         └─ cache in system / Context @43902   ← scope cấp module api/shipments.ts
```

Tên hai hàng giữa là chi tiết cài đặt của `Map` trong V8 và có thể hiển thị khác nhau tuỳ phiên
bản; hàng cần đọc là hàng cuối, vì chỉ nó nêu tên biến trong mã của bạn.

**3. Đọc thẳng kích thước cache — và đừng đọc nhầm con số.** Chuột phải vào hàng `Map` →
**Store as global variable** → Console gõ `temp1.size` ra **200**, đúng bằng số lô đã mở trong ca.
Đây là chỗ hay kết luận sai: 200 là con số nhỏ và trông vô hại. Thứ quyết định là **Retained Size**
của chính hàng `Map` đó — 680MB. Đếm entry không đo được bộ nhớ, vì mỗi entry to nhỏ khác nhau tới
hai bậc độ lớn. Ở production không có Memory panel thì `performance.memory.usedJSHeapSize` (chỉ
Chromium, và là con số của cả tab) chỉ cho biết tổng — muốn theo dõi riêng cache phải tự cộng dồn
kích thước ước lượng lúc ghi.

**4. Loại ba giả thuyết khác trong ba thao tác rẻ.** Lọc `Detached` ra 0 → không cây DOM nào bị
giữ. `getEventListeners(window)` không mục nào dài bất thường → không phải listener tích luỹ. Đáy
heap phẳng khi ngồi yên → không phải timer. Ba phép loại này nên chạy **trước** khi đọc snapshot,
vì mỗi phép trỏ sang một chế độ hỏng hoàn toàn khác.

### Cách sửa

Cache phải có trần. `Map` duyệt khoá theo **thứ tự chèn**, nên xoá rồi chèn lại là cách đẩy một
khoá xuống cuối — và phải làm ở **cả đường đọc**, nếu không thì thứ bạn cài là FIFO chứ không phải
LRU: khoá được đọc liên tục vẫn già đi và vẫn bị đuổi.

```ts
const MAX = 20;
const cache = new Map<string, Shipment>();

const touch = (id: string, value: Shipment) => {
  cache.delete(id);                             // xoá rồi set lại để đẩy khoá xuống cuối
  cache.set(id, value);
};

export async function getShipment(id: string) {
  const hit = cache.get(id);
  if (hit) { touch(id, hit); return hit; }      // đọc cũng làm mới độ gần đây — đây mới là LRU
  const data = await fetch(`/api/shipments/${id}`).then((r) => r.json());
  touch(id, data);
  if (cache.size > MAX) {
    const oldest = cache.keys().next().value;    // khoá cũ nhất nằm ở đầu
    if (oldest) cache.delete(oldest);
  }
  return data;
}
```

Sửa thứ hai hiệu quả hơn nhiều: **đừng cache cả payload**. Màn hình danh sách chỉ hiển thị mã lô,
trạng thái và ngày, nên cache một object 200 byte thay vì 3,4MB — 200 khoá chỉ tốn 40KB, phần chi
tiết tải lại khi thật sự mở.

Đã dùng React Query hay SWR thì bỏ hẳn cache tự viết: cả hai đã có thời gian sống cho entry
(React Query gọi là `gcTime`, trước v5 là `cacheTime`) cùng cơ chế invalidation viết sẵn.

### Vì sao cách sửa hiển nhiên lại sai

**Đổi `Map` thành `WeakMap`.** Bản vá được nêu gần như ngay lập tức, và nó không chạy được:
`new WeakMap().set('SH-10293', data)` ném `TypeError: Invalid value used as weak map key` —
`WeakMap` chỉ nhận object (và symbol chưa đăng ký) làm khoá, không nhận chuỗi. Cách chữa cháy tiếp
theo còn sai sâu hơn: đổi khoá thành chính object lô hàng. Lúc đó muốn tra cache bạn phải **đang
cầm** object khoá — mà nếu đã cầm thì nó còn sống, không có gì để thu, và cache thành vô dụng.
`WeakMap` hợp với việc gắn dữ liệu phụ vào một object do nơi khác quản lý vòng đời; nó không phải
công cụ để giới hạn bộ nhớ của một cache tra theo id.

**`cache.clear()` khi rời trang.** Con số về đúng ngay, và đó là lý do nó hấp dẫn. Nhưng nó xoá
**tính năng** chứ không xoá **lỗi**: tỉ lệ trúng cache về 0, nhân viên quay lại lô vừa xem phải
chờ tải lại 2,1MB. Và nó không chạm tới trường hợp thật sự đau — một ca trực mở 200 lô mà không
rời trang lần nào vẫn tăng đúng 680MB.

**Đặt trần theo số entry mà không theo kích thước.** `MAX = 20` nghe như đã có trần, nhưng trần đó
tính theo *số khoá*, không theo *byte*. Hai mươi lô nhỏ là 4MB, hai mươi lô lớn là 70MB — chênh
gần 20 lần cho cùng một cấu hình, và chỗ nguy hiểm là con số cấu hình thì vẫn nhìn "an toàn".
Payload biến thiên mạnh thì phải cộng dồn kích thước ước lượng lúc ghi chứ không đếm entry.

### Đánh đổi

- LRU 20 khoá nghĩa là mở lô thứ 21 sẽ đuổi lô lâu nhất chưa động tới, và lô đó phải tải lại nếu
  quay về. Đặt trần theo nhu cầu thật — một ca xem bao nhiêu lô đan xen nhau — chứ không theo con
  số tròn.
- Cache chỉ giữ phần tóm tắt thì màn hình chi tiết luôn phải tải lại: đổi bộ nhớ lấy một request
  và một trạng thái loading.
- Bỏ cache tự viết để dùng thư viện thêm một phụ thuộc và một mô hình vòng đời phải học, đổi lại
  trần bộ nhớ và invalidation là thứ đã được viết và kiểm sẵn.

### Câu đào sâu

- "Hai chỗ trên màn hình cùng gọi `getShipment('SH-10293')` trong một tick thì sao?" Chỗ hay gãy:
  trả lời "`Map` đồng bộ nên không có race". Race nằm ở khoảng giữa `cache.get` (trượt) và
  `cache.set` (chạy sau `await`): cả hai lời gọi đều `fetch`, đều parse ra một object 3,4MB, rồi
  cái sau đè cái trước — gấp đôi băng thông và một lần cấp phát 3,4MB thành rác ngay lúc sinh ra.
  Cách sửa là cache **promise** thay vì cache giá trị.
- "Đưa cache vào một React Context thay vì để ở cấp module thì khác gì?" Chỗ hay gãy: nghĩ "nằm
  trong React thì React dọn hộ". Vòng đời context value là vòng đời Provider; Provider bọc toàn
  app thì nó sống đúng bằng biến cấp module, không đổi lấy một byte. Cái đổi là khả năng thay thế
  khi test và cho mỗi subtree một cache riêng — không phải trần bộ nhớ.

### Nối với

- `CDH-02-01` — đối lập có ích: cùng dạng chuỗi Retainers kết thúc ở `system / Context` cấp
  module, nhưng ở đó kèm mười cây DOM detached còn ở đây không node nào, vì thứ bị giữ là dữ liệu.
- `CDH-02-03` — bước 1 của câu này chính là thứ loại bỏ câu đó: đáy heap nhích theo thao tác chứ
  không theo thời gian.
- Câu 14 và Câu 15 trong giáo án.

## CDH-02-05: Vào dashboard 12 lần, heap còn 12 instance biểu đồ và tab tốn thêm 180MB

### Tình huống

Dashboard vận hành có một biểu đồ nhịp giao hàng dựng bằng ECharts trong một khung 1.200 × 600 CSS
pixel:

```tsx
function ThroughputChart({ series }) {
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const chart = echarts.init(boxRef.current!);
    chart.setOption(buildOption(series));
  }, [series]);                                    // không có cleanup

  return <div ref={boxRef} className="chart-box" style={{ width: 1200, height: 600 }} />;
}
```

Vào dashboard rồi rời 12 lần. Heap snapshot trên bản dev, ô filter gõ tên constructor của thư
viện: **12 hàng**, đáng lẽ là 0. Lọc `Detached` ra 12 hàng vàng `Detached <div class="chart-box">`.
Chrome Task Manager (macOS: thanh menu **Window → Task Manager**): cột **JavaScript Memory** chỉ
tăng **41MB**, trong khi **Memory Footprint** cộng **GPU Memory** tăng **180MB**.

### Câu hỏi

React đã unmount component, đã gỡ `<div>` khỏi `document` và đã gán `boxRef.current = null`. Vậy
vì sao còn 12 instance, vì sao heap snapshot lệch 139MB so với bộ nhớ thật của tab, và vì sao thêm
`dispose()` vào cleanup vẫn có thể làm lần vào tiếp theo hỏng?

### Thực sự đang xảy ra gì

Ba tầng giữ, và React chỉ chạm tới tầng đầu.

**Tầng 1 — React.** Unmount xong React gỡ `<div>` khỏi cha và gán `boxRef.current = null`. Hết
phần việc của nó. React không biết instance của thư viện tồn tại: nó chưa bao giờ được cho biết.

**Tầng 2 — registry của thư viện.** `echarts.init(el)` không chỉ trả một object. Nó gắn một thuộc
tính đánh dấu lên chính phần tử container (`_echarts_instance_`) rồi cất instance vào một map nội
bộ của module echarts, khoá theo dấu đó — đó là cách `echarts.getInstanceByDom(el)` tra ngược
được. Map ấy nằm trong scope module nên sống suốt phiên, và `dispose()` là đường duy nhất lấy
instance ra khỏi nó.

**Tầng 3 — instance giữ ngược lại DOM.** Instance giữ container, giữ `<canvas>` nó tạo bên trong,
giữ dữ liệu `series` và giữ các listener resize nó tự đăng ký. Vì vậy `<div>` React đã gỡ vẫn
không thu được: trong snapshot nó là một hàng `Detached <div>` **tô vàng** — có tham chiếu trực
tiếp từ JavaScript — với retainer là instance.

Vì sao con số ở heap snapshot lệch: vùng đệm ảnh của `<canvas>` **không nằm trong JS heap**. Một
canvas 1.200 × 600 CSS pixel ở `devicePixelRatio` 2 là 2.400 × 1.200 pixel × 4 byte ≈ 11,5MB, cấp
phát phía native. Nó rơi vào cột nào thì tuỳ: Chrome tăng tốc canvas 2D bằng GPU theo mặc định ở
kích thước này và khi đó vùng đệm nằm ở tiến trình GPU, hiện dưới **GPU Memory**; canvas chạy bằng
phần mềm thì nó nằm trong **Memory Footprint** của renderer. Nên phải cộng hai cột. Mười hai
instance là ~138MB riêng vùng đệm ảnh, cộng 41MB object JS, khớp 180MB đo được.

Còn một lỗi thứ hai trong cùng mấy dòng: deps là `[series]`, nên effect gọi `init` lại trên
**cùng một container** mỗi lần dữ liệu về. Thư viện hoặc trả lại instance đang có, hoặc dựng chồng
một instance mới. ECharts thuộc nhóm đầu ở **cả hai** bản build khi container còn thuộc tính
`_echarts_instance_`; chỉ riêng cảnh báo `There is a chart instance already initialized on the dom`
là bị chặn ngoài bản dev. Cả hai nhánh đều sai: cập nhật dữ liệu phải đi qua `setOption`.

### Cách chứng minh

**1. Đếm instance, và biết bản build đang đo.** Memory → Heap snapshot → ô filter gõ tên
constructor của thư viện: 12 hàng sau 12 lần vào–rời. **Cảnh báo:** trong bundle production đã
minify, tên constructor bị rút còn một hai ký tự nên lọc theo tên sẽ ra rỗng và bạn kết luận nhầm
là "không có instance nào". Trên production hãy đếm cách khác: lọc `Detached`, đếm số **hàng
vàng** mang tên class của container — 12 hàng vàng là 12 instance chưa được huỷ.

**2. Xác nhận instance vẫn nằm trong registry chứ không phải đã bị gỡ khỏi đó.** Chọn một hàng
`Detached <div class="chart-box">` → chuột phải → **Store as global variable** → Console:
`echarts.getInstanceByDom(temp1)`. Trả về một instance → registry vẫn đang giữ, và `dispose()` đúng
là chỗ phải sửa. Trả về `undefined` → instance đã ra khỏi registry và thứ giữ node là chỗ khác, đi
đọc Retainers. Lưu ý chính `temp1` giữ node, nên đo xong phải reload trước khi chụp lại.

**3. Phân biệt các cột bộ nhớ, và bật đủ cột.** Trong Chrome Task Manager, chuột phải vào hàng
tiêu đề để bật **JavaScript Memory** và **GPU Memory** bên cạnh **Memory Footprint** — phải có cả
hai cột sau, vì vùng đệm ảnh nằm ở cột nào là tuỳ canvas có được GPU tăng tốc hay không. Sau 12
vòng: JavaScript Memory +41MB, Memory Footprint cộng GPU Memory +180MB. Chênh lệch 139MB là vùng
đệm ảnh, thứ heap snapshot không đo — chỉ đọc snapshot thì quy mô bị báo thiếu hơn bốn lần.

**4. Xác nhận nguồn là mount chứ không phải cập nhật dữ liệu.** Vào–rời thêm 3 lần: số instance
thành 15, tức bằng **số lần vào trang** chứ không bằng số lần `series` đổi. Nếu nó bằng số lần dữ
liệu đổi thì thư viện đang dựng chồng instance mỗi lần `init`, và bạn có hai lỗi chứ không phải
một.

### Cách sửa

Tách hai việc: dựng và huỷ theo vòng đời component, cập nhật theo dữ liệu.

```tsx
const chartRef = useRef<echarts.ECharts>();

useEffect(() => {
  const chart = echarts.init(boxRef.current!);
  chartRef.current = chart;
  return () => { chart.dispose(); chartRef.current = undefined; };
}, []);

useEffect(() => {
  chartRef.current?.setOption(buildOption(series));
}, [series]);
```

Cleanup gọi `dispose()` trên `chart` — biến cục bộ của chính lần chạy effect đó, không đọc lại từ
ref — nên không có chuyện huỷ nhầm instance của một lần mount khác, cùng luật với `CDH-02-03`.

`dispose()` mới là thứ gỡ instance khỏi registry, xoá dấu trên container và trả lại bộ nhớ canvas.
Gỡ node DOM không làm việc đó, và `container.innerHTML = ''` cũng không: nó xoá `<canvas>` khỏi
DOM nhưng registry vẫn giữ instance, instance vẫn giữ canvas, và bạn mất luôn đường gọi `dispose()`
cho đúng.

### Vì sao cách sửa hiển nhiên lại sai

**Đặt `dispose()` trong cleanup của effect có deps `[series]`.** Đúng API, sai vòng đời: mỗi lần
dữ liệu về — ở dashboard này là 5 giây một lần — biểu đồ bị huỷ rồi dựng lại toàn bộ. Rò rỉ hết
thật và snapshot sạch, đổi lại người dùng mất vùng zoom và vùng brush đang chọn ngay giữa thao
tác, và mỗi nhịp tốn ~140ms dựng lại thay vì ~8ms cập nhật. Đây là kiểu bản vá đo thì đẹp mà dùng
thì tệ, và nó qua review dễ vì phần diff chỉ có một dòng `return`.

**Gọi `dispose()` ở hai nơi "cho chắc".** Sau sự cố, người ta hay thêm một effect dọn dẹp thứ hai
bên cạnh cleanup đã có. Lần gọi thứ hai chạy trên một instance đã huỷ: thư viện nào chịu được thì
im, thư viện nào không thì ném ngay trong cleanup — và React **không nuốt** lỗi đó, nó đẩy lên
error boundary gần nhất. Một dòng thêm "cho chắc" biến rò rỉ im lặng thành màn hình lỗi lúc rời
trang. Kiểm trước khi tin bản vá: trong Console gọi `dispose()` hai lần liên tiếp trên một instance
và xem có ném không — đây là thuộc tính của từng thư viện, phải thử chứ không đoán.

**Cất instance ở một biến cấp module thay vì `useRef`.** Hai biểu đồ trên cùng màn hình thì cleanup
của cái này huỷ instance của cái kia, còn cái kia sống mãi — chính là `CDH-02-03` ở dạng khác, và
triệu chứng lần này là một biểu đồ trắng chứ không phải một con số bộ nhớ.

**Coi "dev không cảnh báo gì" là bằng chứng đã sạch.** StrictMode chạy `init → dispose → init`
ngay lúc mount nên nó là chỗ rẻ nhất để lộ ra `dispose()` không chịu được gọi lặp. Nhưng chiều
ngược lại không đúng: bản vá quên hẳn `dispose()` vẫn chạy trơn tru, và production không in cảnh
báo nào. Vắng cảnh báo không chứng minh instance đã được huỷ — chỉ phép đếm ở bước 1 chứng minh
được.

### Đánh đổi

- Tách hai effect thêm một ref phải bảo trì và một thứ tự phải nhớ — effect dựng chạy trước effect
  cập nhật vì nó khai trước — đổi lại vòng đời instance khớp vòng đời component, không khớp dữ
  liệu.
- Huỷ rồi dựng lại là thao tác đắt: đổi theme hay đổi kích thước nên dùng API nhẹ hơn của thư viện
  (`resize()`, `setOption` với `notMerge`) trước khi nghĩ tới `dispose()`.
- Giữ instance sống suốt vòng đời component nghĩa là 11,5MB bộ nhớ canvas bị chiếm cả khi widget
  đã cuộn ra ngoài màn hình. Dashboard nhiều biểu đồ thì huỷ theo `IntersectionObserver` tiết kiệm
  đáng kể, đổi lại có một khoảng dựng lại khi cuộn trở vào.

### Câu đào sâu

- "Ngoài canvas, còn thứ gì của trang không xuất hiện trong heap snapshot?" Chỗ hay gãy: cho rằng
  heap snapshot đo được toàn bộ bộ nhớ của trang. Texture GPU, ảnh đã giải mã, bộ đệm audio và bộ
  nhớ của WebAssembly đều nằm ngoài JS heap, nên mọi kết luận "rò rỉ nhỏ, bỏ qua" rút ra từ riêng
  heap snapshot đều có thể thấp hơn thực tế nhiều lần.
- "Ngoài instance thư viện, còn loại tài nguyên nào React không tự dọn?" Chỗ hay gãy: trông chờ
  React dọn hộ mọi thứ nằm trong component. WebSocket, worker, object URL, `ResizeObserver` và
  đăng ký của thư viện state đều phải có cleanup do bạn viết — đó là lý do `useEffect` được thiết
  kế để trả về một hàm chứ không phải một giá trị.

### Nối với

- `CDH-02-01` — cùng hình dạng registry nằm ngoài React; ở đó registry do bạn viết nên sửa được
  trực tiếp, ở đây nó nằm trong thư viện và `dispose()` là đường ra duy nhất.
- `CDH-02-03` — cùng luật "đóng trên biến cục bộ của lần chạy effect": ở đó là `id` của timer, ở
  đây là `chart`.
- `CDH-01-04` — StrictMode gọi effect hai lần ở dev, thứ làm lộ ra những đường dựng–huỷ không chịu
  được gọi lặp.
- `CDH-01-12` — chỗ đặt boundary quyết định bao nhiêu component dựng lại cùng lúc, mỗi lần dựng
  lại là một instance nữa nếu cleanup thiếu `dispose()`.
- Câu 17 trong giáo án.

## CDH-02-06: Đóng hết ticket rồi, `chrome://blob-internals` còn 200 khối và Chrome tốn thêm 300MB

### Tình huống

Tool xử lý ticket của bộ phận hỗ trợ. Ảnh đính kèm nằm sau endpoint có kiểm quyền nên không gắn
thẳng vào `<img src>` được — phải tải bằng `fetch` kèm token rồi dựng object URL cho từng ảnh:

```tsx
function AttachmentGrid({ ticketId }: { ticketId: string }) {
  const [urls, setUrls] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const files = await fetchAttachments(ticketId);      // 8 ảnh, mỗi ảnh ~1,5MB
      const made = files.map((f) => URL.createObjectURL(f.blob));
      if (alive) setUrls(made);
    })();
    return () => { alive = false; };                       // không thu hồi gì
  }, [ticketId]);

  return (
    <div className="grid">
      {urls.map((u) => <img key={u} src={u} loading="lazy" />)}
    </div>
  );
}
```

Một ca trực mở 25 ticket rồi đóng hết. Bấm **Collect garbage** trong Memory panel rồi chụp heap
snapshot: lọc `Detached` ra **0 hàng**, `performance.memory.usedJSHeapSize` chênh chưa tới 2MB so
với lúc mới mở app. Nhưng Chrome Task Manager (macOS: thanh menu **Window → Task Manager**) cho
thấy hàng **Browser**, cột **Memory footprint**, đi từ 240MB lên **540MB** rồi đứng yên. Mở
`chrome://blob-internals`: **200 khối**, đúng bằng 25 × 8.

### Câu hỏi

React đã unmount component, đã gỡ mọi `<img>` khỏi `document`, `urls` đã mất mọi tham chiếu, heap
snapshot sạch. Vậy 300MB nằm ở đâu, ai giữ, và vì sao con số của tab đứng yên còn con số của Chrome
thì không?

### Thực sự đang xảy ra gì

`URL.createObjectURL(blob)` không phải một hàm định dạng chuỗi. Nó thêm một **mục vào blob URL
store** — bảng ánh xạ từ chuỗi `blob:https://…/<uuid>` sang chính Blob đó, gắn với environment của
tài liệu đang chạy. Mục ấy giữ Blob bằng tham chiếu **mạnh** và chỉ biến mất khi có người gọi
`URL.revokeObjectURL` với đúng chuỗi ấy, hoặc khi tài liệu bị huỷ. Mã trên không đi vào nhánh
nào.

**Chuỗi mới là chủ sở hữu, không phải `<img>`.** Gỡ `<img>` khỏi DOM không xoá mục nào; thả mảng
`urls` cũng không; thả luôn object `Blob` phía JS cũng không. Bảng ánh xạ là một GC root riêng.

**Tài liệu ở đây không bao giờ bị huỷ.** SPA điều hướng bằng History API, tài liệu sống từ lúc
đăng nhập tới lúc đóng tab, nên nhánh kia không chạy lần nào trong 4 tiếng.

Còn vì sao heap snapshot không thấy gì: nội dung Blob không nằm trong heap JS. Chrome giữ byte của
blob ở tiến trình **browser** — renderer chỉ cầm một handle qua Mojo — nên phần tăng rơi vào hàng
Browser của Task Manager, không vào hàng của tab. Object `Blob` phía JS cũng chỉ là một handle, mà
bảng ánh xạ giữ handle tới dữ liệu chứ không giữ object `Blob` ấy, nên wrapper có thể bị thu trong
khi dữ liệu vẫn sống — đếm `Blob` trong snapshot không phải phép đếm rò rỉ này.

### Cách chứng minh

**1. Đếm ở đúng chỗ.** Mở `chrome://blob-internals` trong một tab khác. Trang không phải bảng:
mỗi blob là một khối phẳng sáu dòng — UUID, rồi `Refcount`, `Status`, `Content Type`, `Type`,
`Length`; nhãn đổi theo phiên bản Chrome, cách đọc không đổi. Đếm số khối lúc mới đăng nhập, mở
rồi đóng **một** ticket, đọc lại: **+8**; thêm ticket nữa lại **+8**, và mở lại đúng ticket vừa
xem cũng **+8** vì `createObjectURL` sinh chuỗi mới ở mỗi lời gọi. Tăng đúng bằng số ảnh mỗi lần
mở và không bao giờ giảm — đó là toàn bộ chẩn đoán, và nó chỉ thẳng ra chỗ sửa. Nghiệm thu bản
vá cũng ở đây và không cãi được: sạch hẳn thì trang in đúng một dòng `No available blob data.`

**2. Phân biệt "chưa thu hồi" với "chưa huỷ tài liệu".** Sau 25 ticket, reload cứng
(`Cmd+Shift+R`) rồi mở lại `chrome://blob-internals`: sạch, Memory footprint hàng Browser tụt về
mốc cũ. Reload huỷ tài liệu nên trình duyệt xoá mọi mục thuộc environment đó; điều hướng SPA thì
không. Chênh lệch giữa hai thao tác chứng minh vòng đời của mục gắn với **tài liệu** chứ không
gắn với component — nếu điều hướng SPA cũng làm con số về 0 thì thủ phạm nằm chỗ khác.

**3. Bốn con số, bốn kết luận khác nhau.**

- `performance.memory.usedJSHeapSize` (chỉ Chromium, số của cả tab) không đổi → **chỉ** kết luận
  được "thứ tích luỹ không phải object JS", không kết luận được "không có rò rỉ".
- Heap snapshot lọc `Blob`: Shallow Size và Retained Size mỗi hàng đều không đáng kể so với
  300MB → kết luận được "snapshot không đo được phần này". Số hàng thì không nói gì, vì wrapper
  bị thu không có nghĩa là dữ liệu được thu.
- `chrome://blob-internals` 200 khối → số lần `revokeObjectURL` còn thiếu.
- Memory footprint hàng **Browser** +300MB → quy mô byte, nhưng chỉ sau khi ép GC: đo lúc
  `ArrayBuffer` dựng Blob còn nằm ở renderer thì con số ngược hẳn — hàng tab tăng, hàng Browser
  đứng yên. Ép GC rồi mà vẫn thế thì thứ tích luỹ đúng là `ArrayBuffer` hay ảnh đã giải mã, chế
  độ hỏng khác.

### Cách sửa

Ai tạo thì người đó thu hồi, ở cleanup:

```tsx
useEffect(() => {
  let alive = true;
  let made: string[] = [];

  (async () => {
    const files = await fetchAttachments(ticketId);
    made = files.map((f) => URL.createObjectURL(f.blob));
    if (alive) setUrls(made);
    else made.forEach((u) => URL.revokeObjectURL(u));   // cleanup đã chạy trước khi tải xong
  })();

  return () => {
    alive = false;
    made.forEach((u) => URL.revokeObjectURL(u));
  };
}, [ticketId]);
```

Nhánh `else` không phải cho đẹp: cleanup chạy trước khi `fetchAttachments` về là chuyện thường —
bấm qua hai ticket nhanh là đủ — và lúc đó `made` vẫn rỗng nên `forEach` trong cleanup không thu
hồi gì. Thiếu nhánh ấy thì mỗi lần đổi ticket dở chừng bỏ lại 8 mục.

Sửa thứ hai cắt gốc: ảnh phục vụ được qua URL thường — cookie phiên thay cho header token, hoặc
URL ký có hạn — thì không cần object URL lần nào.

### Vì sao cách sửa hiển nhiên lại sai

**Thu hồi trong `onLoad` của `<img>`.** Bản vá được đề xuất nhiều nhất, tài liệu cũng nêu, và
với một ảnh dùng một lần thì đúng. Ở lưới này nó hỏng hai đường.

Một, `loading="lazy"`: ảnh ngoài màn hình không được tải nên `onLoad` không bắn. Người dùng xem
hai ảnh đầu rồi đóng ticket — sáu mục còn lại không ai thu hồi. Rò rỉ chỉ giảm còn 75%, và phần
còn lại dồn vào những ticket người dùng ít cuộn nhất, nên khó lặp lại ở máy dev hơn bản gốc.

Hai, một chuỗi thường có nhiều nơi dùng: thumbnail, lightbox mở khi bấm vào nó, nút "Tải về" gắn
cùng chuỗi vào `<a href download>`. `onLoad` của thumbnail bắn trước, thu hồi chuỗi, hai tính năng
kia gãy — lightbox ra ảnh vỡ, nút tải về không ra file. Quy tắc đúng là **người tiêu thụ cuối cùng
thu hồi**, mà trong React thì đó là cleanup của chủ sở hữu.

**Gọi `revokeObjectURL` trong `beforeunload`.** Vô dụng theo đúng định nghĩa: nó chỉ chạy khi tài
liệu sắp bị huỷ, mà đúng lúc đó trình duyệt đã xoá sạch mọi mục của environment ấy — bản vá chạy
đúng ở tình huống duy nhất nó không cần thiết.

**Đổi sang `FileReader.readAsDataURL` cho khỏi phải thu hồi.** Data URL đúng là không có gì để
thu hồi, nhưng base64 phình khoảng 4/3 nên 12MB ảnh mỗi ticket thành 16MB chuỗi — và lần này nó
nằm **trong heap JS**, trong state React và trong thuộc tính `src` của DOM. Đổi một chỗ giữ ngoài
heap lấy một chỗ giữ to hơn trong heap; khá hơn mỗi ở chỗ snapshot nhìn thấy nó.

### Đánh đổi

- Thu hồi ở cleanup nghĩa là chuỗi chết ngay khi component unmount, nên mở lại ticket cũ phải tải
  lại 12MB. Giữ cho lần sau thì cần cache đứng trên vòng đời component — mà cache đó lại cần trần
  của chính nó, đúng bài toán của `CDH-02-04`.
- Nhiều nơi dùng chung một chuỗi thì phải có đúng một chủ sở hữu, mà mỗi lớp đếm tham chiếu tay
  là một chỗ sai mới; thường đáng hơn là cho mỗi nơi một chuỗi riêng.

### Câu đào sâu

- "`URL.revokeObjectURL` có giải phóng Blob không?" Chỗ hay gãy: coi thu hồi là "xoá dữ liệu". Nó
  chỉ xoá **một mục trong bảng ánh xạ**. JS còn giữ chính object `Blob` — trong state, trong một
  `File` lấy từ `<input type="file">` — thì byte vẫn sống: thu hồi là một điều kiện, thả tham
  chiếu JS là điều kiện còn lại.
- "Hai chuỗi cùng trỏ về một Blob thì thu hồi một chuỗi giải phóng được bao nhiêu byte?" Chỗ hay
  gãy: coi mỗi mục là một phần bộ nhớ riêng. Câu trả lời là **0** — Blob chỉ chết khi mục cuối
  cùng trỏ tới nó biến mất, và blob-internals cho đọc thẳng điều đó ở dòng `Refcount`. Vì vậy "số
  mục" và "số Blob" là hai con số khác nhau, và bản vá thu hồi gần đủ vẫn có thể không giảm được
  byte nào.

### Nối với

- `CDH-02-05` — "Câu đào sâu" ở đó liệt kê object URL là tài nguyên React không tự dọn; đây là
  câu khai triển nó. Cả hai đều có phần nặng ngoài heap JS: ở đó là vùng đệm canvas ở tiến trình
  GPU, ở đây là byte blob ở tiến trình browser.
- `CDH-02-01` — cùng hình dạng "bảng đăng ký ngoài tầm React giữ thứ React tưởng đã bỏ", khác ở
  chỗ bảng này do trình duyệt sở hữu: không sửa được cấu trúc, chỉ gọi đúng hàm thu hồi.
- Câu 14 và Câu 17 trong giáo án.

## CDH-02-07: Một dòng chat rời đi là cả danh sách ngừng đo lại, và `callbacks.size` lên 6.000

### Tình huống

Console hỗ trợ khách hàng, khung hội thoại ảo hoá: khoảng 40 dòng trong DOM cùng lúc, cao thấp
khác nhau nên bộ ảo hoá cần chiều cao thật của từng dòng. Một `ResizeObserver` cấp module dùng
chung cho mọi dòng:

```ts
// measure.ts
const callbacks = new Map<Element, (h: number) => void>();

const ro = new ResizeObserver((entries) => {
  for (const e of entries) callbacks.get(e.target)?.(e.contentRect.height);
});

export function measure(el: Element, onHeight: (h: number) => void) {
  callbacks.set(el, onHeight);
  ro.observe(el);
  return () => { ro.disconnect(); };          // cleanup của từng dòng
}
```

```tsx
function MessageRow({ msg, onHeight }: RowProps) {   // onHeight: bộ ảo hoá cấp cho từng dòng
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => measure(ref.current!, onHeight), [onHeight]);
  return <div ref={ref} className="msg-row">{renderBubble(msg)}</div>;   // ~35 element
}
```

Hai triệu chứng, được báo như hai bug riêng. Một: cuộn xuống vài dòng rồi cuộn lên, các dòng
chồng lên nhau và thanh cuộn nhảy — không dòng nào báo lại chiều cao nữa. Hai: sau một ca 4 tiếng,
Chrome Task Manager (macOS: thanh menu **Window → Task Manager**) cho thấy cột **Memory
footprint** của tab tăng **62MB** còn cột **JavaScript Memory** chỉ tăng **0,6MB**; heap snapshot
lọc `Detached` ra khoảng **210.000 hàng**.

### Câu hỏi

Cleanup có tồn tại, có chạy, và gọi đúng một API dọn dẹp của `ResizeObserver`. Vậy vì sao một
dòng rời đi làm mọi dòng còn lại ngừng cập nhật, vì sao 210.000 node vẫn bị giữ **sau khi**
observer đã ngắt hết, và vì sao hai cột bộ nhớ chênh hơn 100 lần?

### Thực sự đang xảy ra gì

`unobserve(el)` và `disconnect()` khác nhau về **phạm vi**: `unobserve` gỡ một target khỏi danh
sách quan sát, `disconnect()` xoá **toàn bộ** danh sách. Cả hai đều im lặng khi không có gì để gỡ
— cùng luật thất bại không báo của `removeEventListener` và `clearInterval`.

Observer ở đây chỉ có một, dùng chung cho 40 dòng đang hiển thị. Dòng đầu tiên cuộn ra khỏi vùng
ảo hoá sẽ unmount, cleanup của nó gọi `disconnect()`, danh sách quan sát rỗng ngay — 39 dòng còn
lại vẫn hiển thị, vẫn cần đo, và không còn được quan sát; không ai `observe` lại chúng vì effect
của chúng đã chạy xong từ lúc mount. Triệu chứng thứ nhất vì vậy xuất hiện **trọn vẹn ở lần cuộn
đầu tiên** chứ không tích luỹ dần — chi tiết dùng để nhận dạng.

Phần bộ nhớ đến từ `callbacks`: một `Map` cấp module, sống suốt phiên, không chỗ nào xoá khỏi nó.
Mỗi dòng từng mount để lại một entry giữ chính element ấy bằng tham chiếu mạnh, mà giữ element là
giữ cả cây con 35 element. Một ca trực cuộn qua khoảng 6.000 dòng, nên `callbacks.size` là 6.000.

Hai cột đo hai heap khác nhau, và khối lượng nằm gần hết ở cột ít người nhìn. Node DOM không nằm
trong heap V8: Blink cấp phát chúng trên heap Oilpan riêng, khoảng **10,3KB** một dòng 35 element
— 6.000 dòng là **62MB**. Phần rơi vào **JavaScript Memory** thì mỏng tới mức gần như không thấy:
mỗi entry chỉ để lại cỡ trăm byte ở heap V8, cả ca trực cộng lại chưa tới **0,6MB**. Thấy cột ấy
nhích hơn nửa MB sau bốn tiếng thì không ai đi tìm tiếp — mà **99%** khối lượng nằm ngoài tầm nó.

### Cách chứng minh

**1. Một thao tác phân biệt `disconnect` với `unobserve`.** Kéo hẹp cạnh cửa sổ vài chục pixel: mọi
dòng tính lại chiều cao. Giờ ép **đúng một** dòng unmount — cuộn vừa đủ để dòng trên cùng ra khỏi
vùng ảo hoá — rồi kéo lần nữa: 39 dòng cũ đứng im, chữ tràn ra ngoài khung, và **đúng một dòng vẫn
tính lại**: dòng vừa mount ở đáy, vì effect của nó gọi `measure()` sau lời `disconnect()`. Một lần
unmount làm tắt phép đo của mọi dòng có sẵn từ trước là dấu hiệu nhận dạng của `disconnect()`;
cleanup gọi `unobserve` thì ngược hẳn — chỉ dòng vừa rời đi im. Tìm chỗ gọi thì vá
`ResizeObserver.prototype.disconnect` để in `console.trace`.

**2. Đếm observer trước khi tìm thứ khác.** Heap snapshot → ô filter gõ `ResizeObserver`. **Một
hàng** nghĩa là observer dùng chung, và khi đó mọi API cấp observer gọi từ cleanup cấp dòng đều là
lỗi. **Nhiều hàng, tăng theo số dòng đã mount**, nghĩa là mã tạo observer riêng cho từng dòng —
hai kiến trúc ấy hỏng theo hai kiểu ngược nhau.

**3. Đọc Retainers, rồi đọc Retained Size ở đúng hàng.** Lọc `Detached`, chọn một hàng **vàng**
`Detached <div class="msg-row">` — vàng là node có tham chiếu trực tiếp từ JavaScript:

```
Detached <div class="msg-row"> @52107
 └─ key in Map @51880
     └─ callbacks in system / Context @51802     ← scope cấp module measure.ts
```

`ResizeObserver` không có mặt trong chuỗi — `disconnect()` đã gỡ nó khỏi mọi element.

Trên hàng div: **Shallow Size** khoảng 100 byte — ô của riêng element đó. **Retained Size** khoảng
**10,3KB**, tính cả khoảng 104 node chứ không phải 35, vì mỗi element còn kéo theo Text node và
chuỗi: `Detached` đếm element, Retained Size đo byte của cả đồ thị, đừng trộn hai con số. Con số
giải thích được tổng nằm ở hàng `Map`: Retained Size ≈ **62MB** = 6.000 × 10,3KB, **99% là DOM**.

**4. Đếm entry.** Chuột phải hàng `Map` → **Store as global variable** → Console `temp1.size` ra
**6.000**: *bao nhiêu chỗ chưa dọn*, không phải *bao nhiêu byte*. Nó có ích sau bản vá — không tụt
về xấp xỉ số dòng đang hiển thị nghĩa là bản vá chưa chạm tới `Map`.

### Cách sửa

Tách phạm vi: cleanup cấp dòng chỉ đụng tới dòng của chính nó.

```ts
export function measure(el: Element, onHeight: (h: number) => void) {
  callbacks.set(el, onHeight);
  ro.observe(el);
  return () => {
    ro.unobserve(el);        // gỡ đúng một target
    callbacks.delete(el);    // và gỡ cả entry — thiếu dòng này là còn nguyên 62MB
  };
}
```

Hai dòng, hai việc, bỏ dòng nào cũng còn một nửa lỗi: `unobserve` trả `el` về cho GC từ phía
observer, `callbacks.delete` trả nó về từ phía registry của bạn — hai đường giữ độc lập nhau.
`disconnect()` chỉ đúng khi chủ sở hữu observer biến mất, mà chủ sở hữu của một observer cấp
module là tài liệu, nên lúc ấy không bao giờ tới.

### Vì sao cách sửa hiển nhiên lại sai

**Đổi `disconnect()` thành `unobserve(el)` rồi dừng ở đó.** Bản vá đúng nghĩa đen là đổi tên một
hàm, và nó chữa triệu chứng ồn ào: danh sách đo lại bình thường, thanh cuộn hết nhảy, bug được
đóng. Chạy lại phép đo: `Detached` vẫn **210.000 hàng**, `callbacks.size` vẫn **6.000**, Memory
footprint vẫn +62MB — không con số nào đổi, vì `Map` chưa bao giờ là thứ observer giữ. Nó tệ hơn
không sửa gì: triệu chứng là thứ khiến người ta quay lại nhìn, mà bản vá lấy đi đúng triệu chứng và
giữ nguyên số byte.

**Đổi `callbacks` sang `WeakMap` cho "an toàn bộ nhớ".** Khoá yếu chỉ yếu khi không còn ai khác giữ
mạnh. Chừng nào `ro.observe(el)` chưa được gỡ, observer vẫn giữ `el`, nên khoá vẫn reachable và
`WeakMap` không nhả gì — nó chỉ có tác dụng sau khi bạn *đã* `unobserve`, không phải thứ thay cho
`unobserve`. Kèm mất mát: `WeakMap` không có `size`, mất luôn con số ở bước 4.

### Đánh đổi

- Observer dùng chung gom mọi thay đổi trong một khung hình vào **một** lần gọi callback với mảng
  `entries`, nên bộ ảo hoá gộp được một lượt cập nhật; đổi lại một lời gọi `disconnect()` sai chỗ
  làm hỏng tất cả. Cho mỗi dòng một observer riêng thì không có phạm vi để mà nhầm, đổi lại mất
  `callbacks.size` làm chỗ kiểm đếm và vẫn phải xoá entry khỏi `Map` như cũ.
- `measure` trả hàm gỡ là đúng hình dạng, nhưng nơi gọi quên dùng giá trị trả về thì vẫn im lặng
  — lint không bắt được việc bỏ quên một giá trị trả về, y như `CDH-02-01`.

### Câu đào sâu

- "Callback chạy lúc nào trong một khung hình, và nếu chính nó làm đổi kích thước target thì
  sao?" Chỗ hay gãy: coi nó như sự kiện bình thường, chạy lúc nào cũng được. Nó chạy **sau layout,
  trước paint**, trong cùng khung hình. Callback ghi DOM làm target đổi kích thước thì
  trình duyệt phải chạy thêm một lượt; quá giới hạn thì Chrome đẩy phần thông báo còn lại sang
  khung hình sau và in `ResizeObserver loop completed with undelivered notifications.` — chiều cao
  sai một khung hình, với bộ ảo hoá là một lần nhảy thanh cuộn.
- "Đã có `entry.contentRect` rồi thì gọi `getBoundingClientRect()` trong callback khác gì?" Chỗ
  hay gãy: coi hai thứ là hai cách đọc cùng một số. `contentRect` tính sẵn trong lượt layout vừa
  xong nên đọc không tốn gì thêm; `getBoundingClientRect()` đọc trạng thái *hiện tại*, nên nếu
  callback đã kịp ghi DOM trước đó — bộ ảo hoá hay ghi — trình duyệt phải chạy lại layout ngay
  tại chỗ: một lượt layout so với 40.

### Nối với

- `CDH-02-01` — cùng bài toán hai đường giữ độc lập phải cắt cả hai; ở đó là ref và context, ở
  đây là observer và `Map`.
- `CDH-02-05` — đối chiếu chỗ bộ nhớ không hiện ra trong phép đo quen dùng: ở đó là vùng đệm
  canvas, ngoài cả heap snapshot; ở đây là node DOM, trong snapshot nhưng ngoài cột JavaScript
  Memory.
- `CDH-02-03` — cùng luật "cleanup chỉ đụng thứ của lần chạy đó", ở đó là `id` của timer.
- Câu 17 trong giáo án.

## CDH-02-08: Ngồi yên không chạm chuột, đáy heap vẫn leo 7MB mỗi 10 phút

### Tình huống

Bảng điều phối giao vận. Để phục vụ nút "Xem lại 30 phút vừa rồi", một interceptor ghi mọi
response vào một slice trong store:

```ts
// store/audit.ts
export const useAudit = create<AuditState>((set) => ({
  events: [],
  push: (e) => set((s) => ({ events: [...s.events, e] })),
}));

api.interceptors.response.use((res) => {
  useAudit.getState().push({
    at: Date.now(), url: res.config.url, status: res.status,
    body: res.data,                  // nguyên payload đã parse
  });
  return res;
});
```

Bốn endpoint polling nhịp 12 giây, đúng **20 sự kiện mỗi phút** mà không cần ai chạm vào máy;
payload trung bình sau `JSON.parse` khoảng **35KB**. Sau một ca 4 tiếng, Chrome Task Manager
(macOS: thanh menu **Window → Task Manager**) cho thấy cột **JavaScript Memory** đi từ 105MB lên
**275MB**. Heap snapshot lọc `Detached` ra **0 hàng**, `getEventListeners(window)` không mục nào
dài bất thường, `chrome://blob-internals` rỗng. Để máy qua đêm thì sáng vào thấy trang tự tải lại
và mất hết bộ lọc — Chrome đã loại tab khỏi bộ nhớ vì máy thiếu RAM.

### Câu hỏi

Không node detached, không listener dư, không object URL, và người dùng không chạm vào gì trong
10 phút mà đáy heap vẫn leo 7MB. Ai đang giữ, và vì sao giới hạn panel "xem lại" xuống 100 dòng
không đổi được con số nào?

### Thực sự đang xảy ra gì

Slice `audit` chỉ thêm, không bao giờ bớt. Store nằm trong scope module nên `events` reachable từ
GC root tới khi tab đóng — cùng hình dạng với `cache` ở `CDH-02-04`, khác một điểm quyết định:
cache ở đó đánh chỉ mục theo **khoá** nên đứng im khi người dùng đứng im; log ở đây đánh chỉ mục
theo **thứ tự đến** nên tăng theo **thời lượng phiên**, mà polling thì làm thời lượng phiên thành
nguồn duy nhất cần thiết.

Thứ nặng không phải bản thân mảng: 4.800 con trỏ là 38KB. Nặng là trường `body` — nó trỏ **thẳng
vào object `JSON.parse` vừa dựng cho response**, tức chính object UI đang dùng. Khi UI thay dữ
liệu mới nó thả bản cũ, `events` thì không, nên mọi thế hệ dữ liệu của cả ca trực vẫn reachable.
Một dòng `body: res.data` biến log kiểm toán thành nơi cất giữ vĩnh viễn mọi byte từng đi qua
mạng: 4.800 × 35KB = **168MB**.

`Detached` ra 0 là thông tin chứ không phải nhiễu: thứ tích luỹ là object thuần từ `JSON.parse`,
không node DOM nào dính vào, nên nó nằm trọn trong heap V8 và cột **JavaScript Memory** phản ánh
đủ — ngược `CDH-02-07`, nơi 99% nằm ngoài cột đó.

### Cách chứng minh

**1. Tăng theo thời gian hay theo thao tác.** Performance panel → tick ô **Memory** → Record 10
phút, **không chạm vào gì**. Đường **JS Heap** răng cưa, nhưng đáy sau mỗi lần GC leo đều một
đường thẳng, +7MB sau 10 phút. Đáy leo khi không có thao tác nào loại nguyên một lớp giả thuyết:
mọi thứ đánh chỉ mục theo hành động người dùng đều không giải thích được nó.

**2. Ghép nhịp tăng với nhịp mạng.** Network panel đếm số request trong đúng 10 phút đó: **200**.
7MB / 200 ≈ 35KB một request, khớp kích thước payload trung bình. Tỉ lệ 1:1 giữa số request và số
mục tăng thêm trỏ vào một chỗ nằm trên đường đi của **mọi** response — interceptor, middleware hay
`fetch` wrapper — chứ không trỏ vào component nào.

**3. Comparison hai snapshot cách nhau 10 phút.** Snapshot 1 → đợi 10 phút không thao tác →
snapshot 2 → dropdown **Summary** sang **Comparison**, so với Snapshot 1, sắp theo **Size Delta**
giảm dần: tổng ≈ **+7MB**, `# Deleted` gần 0. `# Deleted` xấp xỉ `# New` thì dữ liệu cũ *có* được
thu và đó là bloat tạm thời, không phải tích luỹ.

**4. Đọc Retained Size ở hàng mảng, và biết nó không đếm gì.** Sắp theo **Retained Size** giảm
dần: hàng `Array` đầu bảng ≈ **168MB**. Mở **Retainers**:

```
Array @33912
 └─ events in Object @33840
     └─ state in ... @33702            ← state của store audit
```

Chuột phải hàng `Array` → **Store as global variable** → Console `temp1.length` ra **4.800**, và
`temp1.at(-1)` cho thấy `body` là nguyên response, không phải vài trường tóm tắt.

Chỗ phải cẩn thận: **Retained Size của mảng chỉ tính phần mà mảng là đường duy nhất đi tới**.
Payload của bốn nhịp polling gần nhất vẫn reachable từ state của component nên **không** nằm trong
168MB — khoảng 0,1MB, ở quy mô này không thấy, nhưng quy tắc mới là thứ dùng được: đó là **cận
dưới** của phần sẽ giải phóng được nếu cắt mảng.

### Cách sửa

Cắt ở **chỗ ghi**, và cắt cả nội dung từng mục chứ không chỉ số mục:

```ts
const MAX = 200;
type AuditRow = { at: number; url?: string; status: number; bytes: number };

const slim = (res: AxiosResponse): AuditRow => ({
  at: Date.now(), url: res.config.url, status: res.status,
  bytes: Number(res.headers['content-length'] ?? 0),      // số đo, không giữ payload
});

export const useAudit = create<{ events: AuditRow[]; push: (e: AuditRow) => void }>((set) => ({
  events: [],
  push: (e) => set((s) => ({ events: [...s.events.slice(-(MAX - 1)), e] })),
}));

api.interceptors.response.use((res) => { useAudit.getState().push(slim(res)); return res; });
```

`slim` chạy **trước** khi mục vào mảng nên object response không bao giờ có đường đi vào store.
Mỗi mục còn khoảng 200 byte, 200 mục là 40KB — trần cố định thay cho một hàm của thời lượng phiên.
Cần nguyên payload để dựng lại sự cố thì chỗ để nó là máy chủ log; buộc phải giữ trong tab thì
đặt trần theo **byte**: cộng dồn `bytes` lúc ghi, đẩy mục cũ ra tới khi tổng dưới ngưỡng.

### Vì sao cách sửa hiển nhiên lại sai

**Cắt ở chỗ đọc.** Bản vá gọn nhất, và sai hoàn toàn:

```ts
const recent = useAudit((s) => s.events.slice(-100));   // panel chỉ hiện 100 dòng
```

Panel "xem lại" nhẹ hẳn, mở từ 900ms xuống 20ms, và không ai đo lại bộ nhớ. Chạy lại
bước 3: vẫn **+7MB mỗi 10 phút**, không con số nào đổi — `events` vẫn 4.800 mục và vẫn giữ đủ
4.800 payload. Bạn sửa *cái nhìn thấy*, không sửa *cái bị giữ*. Tệ hơn, `slice` trả mảng mới ở mỗi
lần gọi nên phép so sánh danh tính của store không bao giờ khớp, và component đăng ký selector ấy
render lại ở **mọi** thay đổi của store, kể cả khi panel đóng.

**Sao chép sâu mục trước khi push** — `structuredClone(res.data)`, "để log không dính vào object
sống của UI". Nó đổi **ai sở hữu** byte, không đổi **bao nhiêu** byte: bản sao vẫn đủ 35KB và vẫn
sống vĩnh viễn trong mảng. Trong khoảng UI còn hiển thị response đó thì có hai bản, đỉnh cao gấp
đôi bản gốc — bản vá làm con số xấu đi trong khi cảm giác an toàn tăng lên.

**Gói `body` vào `WeakRef` cho GC tự lo.** Cái này *có* chữa bộ nhớ, và đó là chỗ nguy hiểm:
payload bị thu lúc nào là do lịch GC quyết định, không do bạn. "Xem lại" từ đó có dữ liệu ở một
phần số lần, khác nhau giữa máy dev và máy người dùng — đổi một lỗi bộ nhớ đo được lấy một lỗi
dữ liệu không đo được.

### Đánh đổi

- Trần 200 mục nghĩa là sự cố hơn 10 phút trước đã rơi khỏi log, đúng lúc cần nhất. Đặt trần theo
  khoảng thời gian thật cần nhìn lại, không theo một số tròn.
- `slim` cố định sẵn các trường, nên lần sau cần thêm một trường để chẩn đoán là phải sửa mã và
  chờ một lần phát hành — giá của việc không giữ nguyên payload.

### Câu đào sâu

- "`[...s.events, e]` dựng một mảng mới ở mỗi sự kiện. Chi phí đó đi đâu, và vì sao heap snapshot
  không thấy?" Chỗ hay gãy: nghĩ các mảng cũ cũng đang tích luỹ. Chúng thành rác và được thu ngay,
  nên snapshot — vốn chạy GC trước khi chụp — chỉ thấy mảng mới nhất. Chi phí hiện ở tốc độ cấp
  phát, đọc bằng hai chế độ còn lại của Memory panel: **Allocation instrumentation on timeline**
  và **Allocation sampling**. Ở 4.800 mục mỗi push copy 38KB con trỏ, không đáng kể; ở 100.000
  mục thì mỗi push copy 800KB, và chi phí sao chép mới là vấn đề.
- "Chuyển log sang IndexedDB thì heap có giảm thật không, và đo ở đâu?" Chỗ hay gãy: coi IndexedDB
  là bộ nhớ ngoài miễn phí. Heap có giảm thật, nhưng đường ghi vẫn giữ object trong heap tới khi
  transaction commit nên một đợt ghi dồn vẫn dựng đỉnh; và dữ liệu đã ghi thì biến khỏi heap
  snapshot mà sang **Application → Storage**, đọc bằng `navigator.storage.estimate()` — đổi con
  số đang theo dõi lấy con số chưa theo dõi cũng là một cách rò rỉ tiếp.

### Nối với

- `CDH-02-04` — cặp đối chiếu chặt nhất trong mảng: cùng một cấu trúc cấp module không có trần,
  nhưng ở đó tăng theo **số khoá khác nhau** còn ở đây theo **thời lượng phiên**; bước 1 của hai
  câu là cùng một phép đo cho hai kết quả ngược nhau.
- `CDH-02-07` — đối chiếu chỗ byte nằm: ở đó 99% khối lượng ngoài cột JavaScript Memory, ở đây
  gần như toàn bộ nằm trong.
- `CDH-01-07` — bản vá "cắt ở chỗ đọc" tạo giá trị mới ở mỗi lần gọi, đúng chế độ hỏng render
  của mảng 1.
- Câu 16 và Câu 90 trong giáo án.

## CDH-02-09: Bảng chỉ hiện 200 dòng, tab đứng yên ở 248MB và không phép đo nào thấy gì tăng

### Tình huống

Wallboard điều độ trên mini-PC 4GB treo tường, mở suốt ca. Trang cần bộ lọc phía client theo
khách hàng, tuyến và trạng thái, nên lúc mount nó tải một lượt toàn bộ đơn 90 ngày để dựng danh
sách giá trị lọc, rồi hiện 200 dòng đầu:

```tsx
function OrderBoard() {
  const [facets, setFacets] = useState<Facets | null>(null);
  const [rows, setRows] = useState<Order[]>([]);

  useEffect(() => {
    let onPatch: ((p: OrderPatch) => void) | null = null;

    fetchAllOrders().then((all) => {          // 180.000 đơn, ~1,1KB mỗi đơn sau JSON.parse
      setFacets(buildFacets(all));            // giữ lại vài nghìn chuỗi
      setRows(all.slice(0, 200));             // bảng chỉ hiện 200 dòng
      onPatch = (p) => {                        // thân hàm nhắc `all`
        const meta = all.find((o) => o.id === p.id);
        setRows((prev) => applyPatch(prev, p, meta?.route));
      };
      socket.on('order:update', onPatch);
    });

    return () => { if (onPatch) socket.off('order:update', onPatch); };
  }, []);

  return <Board facets={facets} rows={rows} />;
}
```

Chrome Task Manager (macOS: thanh menu **Window → Task Manager**) cho thấy cột **JavaScript
Memory** của tab đi từ 50MB lên **248MB** trong hai phút đầu rồi **đứng yên suốt 9 tiếng**. Heap
snapshot lọc `Detached` ra **0 hàng**, `getEventListeners(window)` sạch, không timer nào, hai
snapshot cách 30 phút có `Size Delta` gần **0**. Cùng mã ấy trên máy dev với 400 đơn thì mảng
chưa tới 0,5MB và tab không rời mốc 50MB.

### Câu hỏi

Mọi phép thử "có đang rò rỉ không" đều trả lời không. Vậy 198MB dôi ra là gì, thứ gì giữ, và vì
sao `setRows` với 200 dòng không làm nó giảm?

### Thực sự đang xảy ra gì

`fetchAllOrders()` trả một mảng 180.000 object. Hai việc làm với nó là thứ bạn muốn — dựng facet,
lấy 200 dòng đầu — và cả hai chỉ giữ lại phần nhỏ. Việc thứ ba là `onPatch` **nhắc** `all` trong
thân nó, mà nhắc một biến của scope ngoài là lệnh cho V8 đặt biến ấy vào một object `Context` thay
vì để trên stack. Scope ngoài là thân callback `.then`, biến là tham số `all`: `onPatch` giữ
`Context`, `Context` giữ mảng, mảng giữ 180.000 object, và `onPatch` nằm trong danh sách listener
của socket suốt vòng đời trang.

Chỗ ngược trực giác là `setState`. `setRows(all.slice(0, 200))` không đụng gì tới `all`: nó dựng
một mảng **mới** gồm 200 con trỏ rồi đưa vào state React, còn binding `all` trong `Context` vẫn
trỏ vào mảng cũ. State và closure là hai chỗ giữ khác nhau, đổi cái này không đổi cái kia — lý do
mọi bản vá dạng "thả state đi" ở mục dưới không ăn.

Hình dạng này **không tích luỹ**: handler đăng ký đúng một lần, gỡ đúng ở cleanup, component
không bao giờ unmount, số byte bị giữ là hằng số. Vì vậy nó vô hình với bộ công cụ của bốn câu
trước — `Detached` đếm node, `# Delta` đếm chênh lệch hai lần chụp, đáy heap đo độ dốc, cả ba đo
**tốc độ tăng**, mà ở đây tốc độ tăng bằng 0. Thứ sai không phải độ dốc mà là **mức**: 248MB cho
một bảng 200 dòng.

### Cách chứng minh

**1. Bắt đầu từ mức, không từ độ dốc.** Ước lượng thô từ những gì màn hình hiển thị — 200 dòng
cộng vài nghìn chuỗi facet, gọi là dưới 5MB — rồi so với 198MB dôi ra: chênh 40 lần, đủ để mở
snapshot.

**2. Sắp theo Retained Size, không theo số hàng.** Heap snapshot → Summary → bấm cột **Retained
Size** để sắp giảm dần. Hàng `Array` đầu bảng: Retained Size ≈ **198MB**. Mở **Retainers**:

```
Array @68411                               ← 180.000 phần tử
 └─ all in system / Context @68533         ← tên biến trong mã của bạn
     └─ context in () @68577               ← chính hàm onPatch
         └─ … danh sách listener của socket
```

**3. So Shallow Size với Retained Size trên hàng của chính hàm đó.** Chọn hàng `()` ở bước 2:
**Shallow Size** vài chục byte, **Retained Size 198MB**. Chênh lệch ấy là câu trả lời: hàm không
nặng, nhưng cắt đi thì 198MB mất đường về GC root.

Chỗ dễ đọc nhầm: Retained Size chỉ tính phần mà hàng đang chọn là **dominator** — đường duy nhất
đi tới. Mọi closure sinh trong **cùng một scope dùng chung một `Context`**, mà ở đây chỉ `onPatch`
được tạo trong thân `.then` nên nó một mình giữ `Context`. Thêm một closure nữa trong cùng thân
thì `Context` có hai chủ, không hàm nào là dominator, và 198MB **chuyển sang hàng
`system / Context`** còn hai hàm chỉ hiện vài chục byte. Quy tắc: đi ngược Retainers **từ object
nặng lên**, đừng đoán từ tên hàm xuống.

**4. Xác nhận mảng bị giữ là mảng *cũ*.** Chuột phải hàng `Array` → **Store as global variable**
→ Console `temp1.length` ra **180.000** trong khi bảng hiện 200 dòng, và `temp1[0].id` là một đơn
không còn trên màn hình. Bằng đúng số dòng hiển thị thì bộ nhớ ấy là chi phí thật của tính năng,
và câu hỏi thành "vì sao tải hết về client".

### Cách sửa

Đừng bắt tập dữ liệu. Bắt thứ nhỏ nhất đủ dùng:

```tsx
let stopped = false;

fetchAllOrders().then((all) => {
  if (stopped) return;    // cleanup đặt `stopped = true` trước khi gọi `socket.off`
  setFacets(buildFacets(all));
  setRows(all.slice(0, 200));

  const routeById = new Map(all.map((o) => [o.id, o.route] as const));   // bỏ phần còn lại

  onPatch = (p) => setRows((prev) => applyPatch(prev, p, routeById.get(p.id)));
  socket.on('order:update', onPatch);
});
```

Không closure nào nhắc `all` nữa nên V8 không đặt nó vào `Context`, và mảng 180.000 object mất
đường về GC root ngay khi callback chạy xong. Còn lại là `Map` 180.000 khoá cùng con trỏ tới chuỗi
tuyến — nhỏ hơn khoảng một bậc độ lớn; con số chính xác thì đọc Retained Size của `Map` ấy trong
snapshot. Dòng `if (stopped) return` đóng cuộc đua mà `CDH-02-06` đóng bằng nhánh `else`.

Dữ liệu handler cần lại đổi theo thời gian thì đọc lúc gọi chứ đừng bắt lúc đăng ký:
`useStore.getState().orders` trong thân handler, hoặc khuôn ref của `CDH-02-02`. Sửa gốc thì
180.000 đơn không nên đi qua client chỉ để dựng danh sách lọc.

### Vì sao cách sửa hiển nhiên lại sai

**Đưa dữ liệu vào deps cho closure luôn mới.** `all` không phải state nên bản vá viết ra là đưa
nó vào state rồi cho deps `[orders]`. Dạng trực tiếp chết ngay ở máy dev: **toàn bộ** thân effect
chạy lại, kể cả `fetchAllOrders()`, nên mỗi lần dữ liệu đổi lại tải 180.000 đơn — vòng lặp vô
hạn. Thứ qua được tới production là biến thể tách làm hai effect, và nó đổi rò rỉ bộ nhớ lấy
một lỗ hổng mất dữ liệu: mỗi bản tin làm `orders` đổi, effect đăng ký chạy lại, `socket.off` rồi
`socket.on`, và với subscription có trạng thái ở máy chủ thì giữa hai lời gọi ấy là cửa sổ mất
bản tin.

**`setRows([])` hoặc `setFacets(null)` để "React nhả ra".** Chụp lại snapshot: hàng `Array` vẫn
Retained Size **198MB** — đường giữ không đi qua state lần nào.

**Gán `all = []` ở cuối `.then`.** Cái này *thật sự* nhả được 198MB — `onPatch` và thân `.then`
dùng chung một ô nhớ, ghi đè ô đó là mảng cũ mất đường về GC root — và đó là lý do nó nguy hiểm
nhất. Con số đẹp lại ngay, còn `all.find(...)` từ đó luôn trả `undefined` nên bản tin về đơn
ngoài 200 dòng hiện hành được áp `route` rỗng: không lỗi, không cảnh báo, chỉ vài ô tuyến trống
mà không ai nối được với bản vá ba tuần trước.

### Đánh đổi

- `routeById` vẫn là 180.000 entry sống suốt phiên: đổi 198MB lấy con số nhỏ hơn nhiều, không
  phải lấy số 0. Chấp nhận được vì trần của nó là kích thước tập đơn, thứ biết trước.
- Đọc từ store lúc gọi làm handler phụ thuộc trạng thái lúc bản tin về chứ không phải lúc đăng
  ký — hành vi bạn muốn, đổi lại hàm không còn thuần.

### Câu đào sâu

- "Bộ nhớ phẳng mà cao thì khi nào thành sự cố, và theo dõi bằng gì?" Chỗ hay gãy: coi "không
  tăng" là "không sao". Ba mốc: chạm `performance.memory.jsHeapSizeLimit` thì renderer chết; trước
  đó nhiều, máy thiếu RAM thì Chrome loại tab khỏi bộ nhớ và trang tự tải lại; sớm nhất là Major
  GC quét heap lớn hơn nên khựng lâu hơn. Chỉ số đáng cảnh báo là **tỉ lệ `usedJSHeapSize` trên
  `jsHeapSizeLimit`**, không phải độ dốc.
- "Sửa xong thì 198MB tụt ngay chứ?" Chỗ hay gãy: kỳ vọng con số đổi ngay. Mất đường về GC root
  là điều kiện để *được phép* thu, không phải lệnh thu: V8 chỉ trả vùng nhớ sau một lượt Major GC,
  và cả khi đó bộ cấp phát vẫn giữ lại trang đã giải phóng để tái dùng, nên **Memory footprint**
  thường không tụt bằng — đo bằng **Collect garbage** rồi đọc lại Retained Size: snapshot chạy GC
  trước khi chụp, Task Manager thì không.

### Nối với

- `CDH-02-01` — cùng cơ chế `Context`, ngược nhau ở hình dạng: ở đó mỗi lần mở hộp thoại thêm
  một closure nên bộ nhớ tăng theo thao tác và phép đếm nào cũng thấy; ở đây đúng một closure,
  phẳng, và không phép đếm nào thấy.
- `CDH-01-08` — cùng khuôn "đăng ký một lần, bắt dữ liệu lúc đăng ký", khác ở cách phát hiện:
  bên đó nhìn tab **Payload** thấy nội dung cũ, bên này phải so Shallow với Retained.
- `CDH-02-04` — định nghĩa hẹp không tách được hai câu: `all` vẫn tra được qua `onPatch` y như
  cache kia tra được bằng id. Cái tách là tỉ lệ giữ-trên-dùng: ở đó mỗi entry rồi sẽ được tra lại
  nên bản vá là đặt trần, ở đây handler chỉ cần một trường của một đơn nên bản vá là đừng bắt cả
  tập — đặt trần cho `all` thì vô nghĩa.
- Câu 14 và Câu 95 trong giáo án.
