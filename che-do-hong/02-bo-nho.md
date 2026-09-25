# Mảng 2 — Bộ nhớ

Chín chế độ hỏng quanh việc thứ đáng lẽ phải được thu gom lại còn bị giữ, và cách chứng minh ai đang giữ nó.

---

## CDH-02-01: Đóng hộp thoại xuất báo cáo 10 lần, heap snapshot đếm 4.200 node `Detached`

### Tình huống

Tool vận hành kho. Nút "Xuất báo cáo" mở hộp thoại có bảng xem trước 20 dòng × 10 cột — khoảng
420 node DOM kể cả `<tr>`, `<td>` và node văn bản. Enter phải bấm nút chính, nên hộp thoại đăng ký
phím tắt vào bộ điều phối dùng chung:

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
filter gõ `Detached` ra **4.200 hàng**. Chrome Task Manager (macOS: thanh menu **Window → Task
Manager**; Windows và Linux: menu ⋮ → More tools → Task Manager, hoặc `Shift+Esc`): cột
**JavaScript Memory** của tab đi từ 78MB lên 121MB và không tụt lại. Elements panel sạch, không
còn `.export-panel` nào. Không lỗi, không cảnh báo, không ai báo bug.

### Câu hỏi

Node đã rời `document` và React đã unmount component. Vậy 4.200 node kia ai còn giữ, và vì sao
thêm `panelRef.current = null` vào cleanup không đổi được con số nào?

### Thực sự đang xảy ra gì

`shortcuts.ts` nạp một lần nên mảng `handlers` nằm trong scope module — reachable từ GC root cho
tới khi tab đóng. `registerHotkey` chỉ có `push` và effect không trả cleanup, nên mười lần mở là
mười closure được thêm vào.

Closure không phải hàm trơ. V8 cấp cho mỗi scope có biến bị closure bắt một object `Context`, và
closure giữ tham chiếu tới context đó. Thân handler nhắc `panel` và `rows`, nên context giữ hai
slot: một trỏ vào `<div class="export-panel">`, một trỏ vào mảng 2.000 dòng.

Giữ một node trong cây đã gỡ là giữ cả cây: từ `<div>` xuống `childNodes` tới mọi hậu duệ, từ hậu
duệ ngược `parentNode` về gốc — cả cụm là một thành phần liên thông trong heap graph, GC thấy đúng
một cạnh đi vào là giữ nguyên 420 node.

Gán `null` cho ref vô nghĩa vì React **đã** làm việc đó: ở commit phase, khi fiber bị xoá React
chạy `safelyDetachRef` — ref dạng object thì gán `current = null`, ref dạng callback thì gọi lại
với `null`. Hộp thoại đóng xong `panelRef.current` đã là `null` mà 420 node vẫn còn, vì
`const panel = panelRef.current` **sao giá trị** ra một binding riêng trong scope của lần chạy
effect. Hai đường đi tới node, độc lập nhau; cắt đường qua ref không chạm đường qua context.

### Cách chứng minh

**1. Chụp, lọc, đọc màu.** DevTools → tab **Memory** → **Heap snapshot** → **Take snapshot**.
DevTools chạy GC trước khi chụp, nên mọi thứ còn trong ảnh là thứ thật sự còn reachable — khác con
số Task Manager, nơi trình duyệt có thể giữ lại vùng nhớ đã giải phóng để tái dùng.

Ô filter gõ `Detached`. Hàng tô **vàng** là node có tham chiếu **trực tiếp** từ JavaScript; hàng
tô **đỏ** là node detached không bị JS trỏ thẳng, sống nhờ nằm chung cây với một node vàng. Ở đây
có đúng **10 hàng vàng** `Detached <div class="export-panel">` và khoảng 4.190 hàng đỏ. Số hàng
vàng bằng số lần mở hộp thoại và mỗi hàng vàng là một chỗ phải sửa; tổng 4.200 chỉ nói quy mô.Nhãn hàng đổi theo phiên bản Chrome, cách đọc không đổi.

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
thủ phạm là listener gắn thẳng lên `window`, chế độ hỏng khác.

**3. Ba con số, ba ý nghĩa; chọn nhầm là kết luận sai.** Số hàng `Detached` nói *có* rò rỉ và quy
mô theo node, không nói ai giữ. **Shallow Size** của hàng `Detached <div>` chỉ vài chục byte vì
nó không tính con cháu — kết luận "vài chục byte, bỏ qua" từ con số đó là sai. **Retained Size**
mới là thứ GC thu lại được nếu cắt đường giữ: ≈4,3MB, gồm 420 node cộng mảng `rows` 4,1MB mà cùng
context giữ. Nhân 10 ra 43MB, khớp phần tăng ở cột JavaScript Memory — phần nặng không phải DOM
mà là dữ liệu đi kèm.

**4. Comparison để chắc nó tuyến tính theo thao tác.** Snapshot 1 → mở rồi đóng đúng **một** lần →
snapshot 2 → đổi dropdown **Summary** sang **Comparison**, lọc `Detached`: `# Delta` **+420**,
`# Deleted` **0**. `# Deleted` cũng xấp xỉ 420 thì node cũ có được thu, là bloat tạm thời. Lưu ý
một `console.log(el)` còn trong lịch sử Console cũng đủ để DevTools tự giữ node.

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
thì 420 node vẫn được thu. **Đừng bắt cả `rows`:** bắt `rows.length > 0` thay vì cả mảng.

### Vì sao cách sửa hiển nhiên lại sai

**`panelRef.current = null` trong cleanup.** Bản vá được đề xuất nhiều nhất, và nó không đổi con
số nào: chạy lại 10 lần vẫn đúng 4.200 hàng `Detached`, Task Manager vẫn +43MB. React đã gán
`null` cho ref ở commit phase rồi nên dòng thêm vào thừa theo nghĩa đen, còn thứ đang giữ node là
biến `panel` trong context của closure. Bản vá hấp dẫn vì nó *nghe* đúng với câu "ref giữ node",
và vì không ai đo lại sau khi merge.

**`panel.innerHTML = ''` trong cleanup.** Nguy hiểm hơn vì nó *có* làm con số đẹp lại: gỡ hết con
cháu thì 4.200 tụt còn 10 và người đo kết luận "hết rò rỉ". Nhưng `handlers` vẫn dài thêm 1 mỗi
lần mở, closure vẫn giữ `rows`, nên 43MB không giảm — bạn phá **phép đo** chứ không phá **rò rỉ**,
và người tiếp theo cầm con số 10 sẽ đi tìm chỗ khác. Biến thể `panel.remove()` trong `useLayoutEffect` — chạy
*trước* khi React gỡ node khỏi cha — còn có thể làm React ném `NotFoundError` khi tới lượt nó gỡ.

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
mount — rời trang trước nhịp polling đầu tiên thì ref vẫn giữ `f1` và cleanup gỡ đúng. Đó là lý
do bug này qua được review: ở màn hình tĩnh nó "chạy đúng".

Vì sao heap không phình: `window` không bao giờ detach nên không node DOM nào bị giữ. Closure `f1`
giữ `setWidth`, mà `setWidth` là `dispatchSetState` đã `bind` vào fiber, nên về lý thuyết nó chạm
tới fiber — nhưng React 18 chủ động xoá gần hết các trường của fiber đã bị xoá sau khi commit xong
(`detachFiberAfterEffects`), nên phần thật sự bị giữ chỉ vài KB mỗi listener. Rò rỉ này nguy hiểm
vì **không có giới hạn trên**, không phải vì nó nặng.

### Cách chứng minh

**1. Đếm, đừng cân.** Console gõ `getEventListeners(window).resize?.length ?? 0`. Ghi con số nền
khi app vừa mở và chưa vào trang (ví dụ 2, do thư viện khác gắn), rồi vào–rời 10 lần và đọc lại:
12. `getEventListeners` là hàm tiện ích **của Console DevTools**, không có trong mã trang, và chỉ
đọc execution context đang chọn ở dropdown trên cùng Console (mặc định `top`).

**2. Phân biệt "không có cleanup" với "cleanup gỡ nhầm hàm".** Hai giả thuyết cho cùng một triệu
chứng mà bước 1 không tách được. Chạy hai lần:

- Vào trang rồi **rời trong vòng 5 giây**, trước nhịp polling đầu tiên — component chưa render lại
  lần nào: số listener **không tăng**.
- Vào trang, đợi qua một nhịp polling rồi rời: số listener **+1**.

Cleanup không tồn tại thì cả hai trường hợp đều +1. Chênh lệch chỉ xuất hiện khi cleanup *có* chạy
nhưng thứ nó truyền vào phụ thuộc số lần render — trỏ thẳng vào `handlerRef.current`.

**3. Đếm số lần gắn để biết bao nhiêu lần gỡ đã ăn.** Dán vào Console *trước* khi điều hướng:

```js
window.__added = 0;
const _add = EventTarget.prototype.addEventListener;
EventTarget.prototype.addEventListener = function (t, fn, o) {
  if (this === window && t === 'resize') { window.__added++; console.trace('+resize'); }
  return _add.call(this, t, fn, o);
};
```

Sau 30 vòng, `window.__added` là 30 và `getEventListeners(window).resize.length` cũng là 30 →
**không lần gỡ nào ăn**; cleanup đúng thì con số thứ hai phải là 0. `console.trace` cho luôn stack
trỏ về file và dòng đã gắn. Đoạn vá này sống tới khi reload, nhớ reload trước khi đo lại.

**4. Đừng lấy kích thước heap làm bằng chứng.** Hai snapshot cách nhau 30 lần chuyển route chênh
dưới 1MB và `Detached` ra 0 — nhìn hai con số đó rồi kết luận "không có rò rỉ" là sai. Công cụ
đúng cho chế độ hỏng này là **số đếm**, không phải **kích thước**.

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

Khuôn này biến một bất biến phải nhớ thành một bất biến do cấu trúc mã bảo đảm. Gắn nhiều listener
trong một effect thì truyền `{ signal: ac.signal }` của một `AbortController` rồi `ac.abort()`
trong cleanup — một lệnh gỡ hết (hỗ trợ từ Chrome 90, Firefox 86, Safari 15).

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

Ref chỉ để **gọi**, không để **đăng ký**.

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

- "`removeEventListener` so cái gì để biết gỡ listener nào?" Chỗ hay gãy: chỉ nói "so hàm". Phải
  nêu đủ bộ ba `type` + danh tính hàm + cờ `capture`, và nói thêm rằng không khớp thì nó im lặng
  bỏ qua chứ không báo lỗi — chính sự im lặng đó làm chế độ hỏng này sống lâu.
- "StrictMode ở dev có bắt được lỗi này không?" Chỗ hay gãy: trả lời "có, StrictMode bắt mọi
  effect thiếu cleanup". Không bắt được cái này: StrictMode chạy setup → cleanup → setup mà
  **không render lại** giữa hai bước, nên `handlerRef.current` không kịp đổi và phép gỡ trùng
  khớp. StrictMode phát hiện effect *không có* cleanup, không phát hiện cleanup *gỡ nhầm*.

### Nối với

- `CDH-02-01` — cùng luật khớp theo danh tính; ở đó thứ không gỡ được nằm trong một mảng đăng ký
  tự viết, hậu quả 4,3MB mỗi lần thay vì vài KB.
- `CDH-02-03` — cùng gốc: thứ dùng để huỷ được đọc từ một ô nhớ đã bị ghi đè giữa lúc setup và
  cleanup. Ở đó là `id` của timer trong một biến cấp module.
- `CDH-01-04` — StrictMode gọi effect hai lần ở dev; câu này là ví dụ về loại lỗi nó *không* bắt.
- Câu 17 trong giáo án.
