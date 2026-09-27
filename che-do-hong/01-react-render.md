# Mảng 1 — React render và cập nhật

Mười hai chế độ hỏng quanh việc React quyết định render lại cái gì và khi nào.

---

## CDH-01-01: Bọc `Provider` xong, 38 consumer vẫn render lại mỗi 5 giây

### Tình huống

Dashboard nội bộ. `AuthProvider` bọc toàn cây, dưới nó 240 component, 38 trong số đó gọi
`useContext(AuthContext)`. Provider giữ thêm state `lastPing` cho chấm "đang kết nối":

```tsx
function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [lastPing, setLastPing] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setLastPing(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);
  return <AuthContext.Provider value={{ user, setUser }}>{children}</AuthContext.Provider>;
}
```

Profiler ghi 60 giây: 12 commit cách nhau đúng 5.000ms, mỗi commit 34ms và 96 component render
lại, trong đó có đủ cả 38 consumer, còn `user` giữ nguyên một tham chiếu suốt phiên đo. Bật CPU
throttling 4x thì commit lên 140ms và gõ trùng nhịp ping là thấy ký tự hiện trễ.

### Câu hỏi

Vì sao các consumer render lại khi `user` không đổi? Truy tới chỗ React quyết định consumer nào
phải cập nhật, rồi nói rõ `useMemo` cho `value` sửa được gì, không sửa được gì.

### Thực sự đang xảy ra gì

`value={{ user, setUser }}` là object literal trong thân hàm render. Mỗi lần Provider render — 12
lần mỗi phút vì `setLastPing` — JavaScript tạo một object mới: ruột y hệt, tham chiếu khác.

React so context value cũ với mới bằng `Object.is`. Khác tham chiếu thì trả `false`, không quan
tâm ruột giống nhau. Khi khác, React gọi `propagateContextChange`: duyệt cây fiber dưới Provider,
tìm mọi fiber có context đó trong danh sách `dependencies` (do `readContext` ghi vào lúc consumer
render), đánh lane cập nhật thẳng lên fiber consumer, rồi cộng lane đó vào `childLanes` của các
fiber cha trên đường về. Cha vẫn bailout được nhưng buộc phải đi xuống tới consumer.

Hai chỗ hay bị bỏ sót. Một, việc đánh dấu diễn ra thẳng trên fiber consumer, không đi qua `props`
nên `React.memo` bọc consumer không chặn được. Hai, React so cả object value chứ không so từng
field, nên component chỉ đọc `setUser` bị đánh dấu y hệt component đọc `user`.

`children` ở đây là prop, nên khi Provider render vì `lastPing` thì element `children` vẫn cùng
tham chiếu và React bailout được, đi thẳng xuống các consumer. Đừng trông chờ Profiler hiện đúng
38: consumer render lại thì con cháu cũng render theo, vì chúng nhận element mới và không có gì
memo hoá. Dấu hiệu cần tìm là hình dạng chứ không phải con số — ngoài chính `AuthProvider` (nó
render vì `lastPing`), mọi component render lại đều là consumer hoặc nằm trong cây con của một
consumer.

### Cách chứng minh

React DevTools → tab **Profiler** → ⚙ → mục **Profiler** → bật **Record why each component
rendered while profiling**. Ghi qua hai nhịp ping, chọn một consumer, đọc mục **Why did this
render?** ở panel phải:

- **"Context changed"** mà không kèm "Props changed" → nguyên nhân là context và `useMemo` cho
  value sẽ có tác dụng. Đây là bằng chứng cần.
- **"The parent component rendered"** → cây bị render từ trên xuống, không phải context; `useMemo`
  cho value sẽ không đổi được gì.

Thanh commit cho bằng chứng thứ hai: cứ 5.000ms một commit, và trừ chính `AuthProvider`, không
component nào trong commit nằm ngoài các nhánh bắt đầu từ một consumer → nguồn phát là Provider,
không phải sự kiện người dùng.

### Cách sửa

`useMemo` cho value — `setUser` có tham chiếu ổn định suốt vòng đời component, không cần vào deps:

```tsx
const value = useMemo(() => ({ user, setUser }), [user]);
```

Provider vẫn render mỗi 5 giây nhưng value giữ nguyên tham chiếu, `Object.is` trả `true`, React
bỏ qua `propagateContextChange`.

Hướng thứ hai: tách `UserContext` (giá trị) khỏi `UserActionsContext` (hàm cập nhật, memo hoá deps
rỗng). Nút Đăng xuất chỉ cần `setUser` sẽ không render lại khi `user` đổi.

Và đưa `lastPing` ra khỏi `AuthProvider` — nó mới là thứ làm Provider render 12 lần mỗi phút.

### Vì sao cách sửa hiển nhiên lại sai

**`useMemo` với deps chứa hàm tạo inline.** Viết `const login = (email) => ...` trong thân
component rồi `useMemo(() => ({ user, login }), [user, login])`: `login` mới mỗi render nên deps
đổi mỗi render, `useMemo` không bao giờ trúng cache. Diff trông như đã sửa, Profiler vẫn báo
"Context changed" y hệt. Phải `useCallback` cho `login` trước. Cách chữa cháy kế tiếp còn tệ hơn:
bỏ `login` khỏi deps cho `useMemo` trúng — nó đóng băng ở closure lần render đầu, đổi một lỗi hiệu
năng nhìn thấy được lấy một lỗi dữ liệu cũ im lặng.

**`useMemo` vô nghĩa nếu cây con viết inline trong cùng component.** Nếu `App` vừa giữ state vừa
viết `<Provider value={value}><Dashboard /></Provider>` thì `<Dashboard />` là element mới mỗi lần
`App` render và render lại bất kể value ổn định hay không — memo hoá value không đổi một con số
nào trên Profiler. Phải nhận `children` làm prop trước.

**Tách context không phải lúc nào cũng lời.** Với 3 consumer thì chi phí đọc code lớn hơn 34ms
tiết kiệm được. Nó chỉ đáng khi số consumer lớn và `user` đổi thường xuyên.

### Đánh đổi

- `useMemo` thêm mảng deps phải bảo trì. Thêm field vào value mà quên deps thì consumer đọc giá
  trị cũ — lỗi im lặng, khó tìm hơn lỗi thừa render.
- Không sửa gì cũng hợp lệ: 34ms mỗi 5 giây chỉ thành vấn đề nếu rơi trúng lúc người dùng tương
  tác — đo INP trước.

### Câu đào sâu

- "`React.memo` bọc consumer có chặn được render do context không?" Chỗ hay gãy: trả lời "có" vì
  quen nghĩ `memo` chặn mọi render. Không chặn — `readContext` ghi fiber vào danh sách phụ thuộc,
  React đánh lane thẳng lên fiber đó, không qua đường so `props` mà `memo` kiểm. Hỏi tiếp: vậy `memo`
  còn tác dụng gì? Chặn phần render đến từ cha.
- "Hạ Provider xuống gần nơi dùng có giảm được ảnh hưởng không?" Chỗ hay gãy: nói "đặt gần nơi
  dùng" như câu thần chú mà không nêu điều kiện — chỉ có tác dụng nếu không consumer nào nằm ngoài
  nhánh mới.

### Nối với

- `CDH-01-03` — cùng gốc: giá trị tạo mới mỗi render làm React kết luận "đã đổi". Ở đó là deps
  của `useEffect`, ở đây là context value.
- `CDH-01-02` — cùng câu hỏi "React dùng gì để quyết định giữ lại hay làm mới": `Object.is` cho
  context value, `key` cộng `type` cho phần tử mảng.
- Câu 24 và Câu 26 trong giáo án.

## CDH-01-02: Xoá dòng thứ hai, ô ghi chú của dòng thứ ba hiện nội dung vừa xoá

### Tình huống

Màn hình nhập bảng lương, 12 dòng nhân viên. Mỗi dòng có một `<input>` ghi chú không controlled
(`defaultValue`), một checkbox "đã duyệt" giữ bằng `useState` trong dòng, và nút xoá.

```tsx
{rows.map((row, index) => (
  <PayrollRow key={index} row={row} onDelete={() => remove(row.id)} />
))}
```

QA ghi lại: gõ "tạm ứng 2 triệu" vào ô ghi chú của dòng 3 (Trần B), rồi xoá dòng 2 (Lê A). Danh
sách còn 11 dòng. Trần B lên vị trí 2 với ô ghi chú trống, còn Phạm C ở vị trí 3 lại hiện "tạm ứng
2 triệu". Checkbox "đã duyệt" lệch đúng một vị trí như vậy. Tên nhân viên mọi dòng đều đúng.
Reload thì mọi thứ trở lại đúng.

### Câu hỏi

Vì sao tên nhân viên đúng mà ô ghi chú và checkbox lệch đúng một dòng? Nói rõ React dựa vào cái gì
để quyết định giữ lại hay bỏ một instance, và vì sao `key={row.id}` sửa được.

### Thực sự đang xảy ra gì

Khi render một mảng con, React chạy `reconcileChildrenArray`. Nó không so nội dung; nó ghép cặp
fiber cũ với element mới theo **`key` cộng `type`**. Khớp cả hai thì fiber cũ được dùng lại: cùng
danh sách hook trong `memoizedState`, cùng node DOM thật trong `stateNode`. Chỉ `props` bị ghi đè.

Với `key={index}`, key mô tả **vị trí trong mảng**, không mô tả nhân viên nào. Xoá dòng 2 làm mọi
phần tử phía sau lùi một bậc, nhưng key vẫn là 0, 1, 2… liên tục. React thấy key `2` có ở cả cây cũ
lẫn cây mới, cùng `type` là `PayrollRow`, nên dùng lại fiber đó. Fiber đó giữ hai thứ không đi theo
`props`:

- State checkbox nằm trong `memoizedState` của fiber.
- Chữ người dùng gõ nằm trong `value` của node DOM thật. Ở các lần cập nhật React chỉ ghi lại
  thuộc tính `defaultValue`, không ghi đè `node.value` một khi người dùng đã gõ (cờ dirty value
  của input).

Tên nhân viên đúng vì nó đọc từ `props.row.name`, mà `props` được thay mới. Đó là dấu hiệu nhận
dạng: thứ đến từ `props` thì đúng, thứ nằm trong instance thì lệch, lệch đúng bằng số phần tử đã bị
xoá phía trên.

Ghép hết 11 cặp theo key xong, React đánh dấu xoá fiber còn thừa: fiber ở vị trí 12. Dòng thật sự
bị gỡ khỏi DOM là dòng cuối bảng, không phải dòng người dùng bấm xoá.

### Cách chứng minh

**1. Đọc state của instance trước và sau.** React DevTools → tab **Components** → chọn
`PayrollRow` ở vị trí 3 → panel phải hiện `props.row.id` (`emp-003`) và mục `hooks` với
`State: false`. Bấm checkbox cho nó thành `true`. Xoá dòng 2, chọn lại `PayrollRow` ở vị trí 3.

- `row.id` đã là `emp-004` nhưng `State` vẫn `true` — giá trị vừa ghi cho `emp-003` → fiber bị dùng
  lại cho dữ liệu khác. Kết luận xong, không cần đo thêm.
- `State` trở về `false` → nguyên nhân không phải key, đi tìm chỗ khác.

**2. Xem node DOM nào thật sự bị gỡ.** Elements panel → chuột phải vào phần tử gốc của dòng
**cuối bảng** → "Store as global variable", được `temp1`. Xoá dòng 2 rồi gõ
`document.contains(temp1)` trong Console.

- `false` → node bị gỡ là node của dòng cuối chứ không phải dòng vừa bấm xoá, đúng với việc React
  ghép cặp hết theo key rồi bỏ fiber thừa ở đuôi.
- Đổi sang `key={row.id}` và làm lại: `true` → lần này node bị gỡ đúng là node của dòng đã xoá.

"Highlight updates when components render" **không** phân biệt được hai cách đặt key ở đây:
`PayrollRow` không bọc `memo` và `onDelete` là arrow inline, nên mỗi lần cha render là cả 11 dòng
đều render lại và đều nháy viền, dù key là gì.

**3. Chạy lại kịch bản QA sau khi đổi key**, chỉ đổi một chỗ. Hai bước trên cho thấy cơ chế, bước
này cho thấy đã sửa đúng cái gây ra triệu chứng.

### Cách sửa

`key` phải là định danh ổn định của **dữ liệu**, không phải của vị trí:

```tsx
{rows.map((row) => (
  <PayrollRow key={row.id} row={row} onDelete={() => remove(row.id)} />
))}
```

Dòng chưa lưu thì sinh id một lần lúc tạo dòng và cất vào chính dữ liệu, không sinh trong `map`:

```tsx
const addRow = () => setRows((r) => [...r, { id: crypto.randomUUID(), note: '' }]);
```

Không có id ổn định thì ghép key từ các field bất biến, ví dụ `${row.employeeCode}-${row.period}`,
miễn cặp đó duy nhất và không đổi khi sửa dòng.

### Vì sao cách sửa hiển nhiên lại sai

**`key={crypto.randomUUID()}` ngay trong `map`.** Triệu chứng biến mất ngay, kết quả tệ hơn hẳn
ban đầu. Key mới ở **mỗi lần render** nên không key cũ nào khớp key mới: mỗi lần cha render, React
unmount cả 12 fiber rồi mount 12 fiber mới và tạo lại 12 node DOM. Hậu quả đo được: gõ ghi chú
vào vài dòng rồi xoá một dòng bất kỳ — 11 dòng còn lại mất sạch ghi chú và checkbox về mặc định,
vì tất cả vừa bị unmount rồi mount lại chứ không riêng dòng bị xoá. Thêm một dòng mới cũng vậy.
Nó hết lệch vì không còn state nào được giữ lại để mà lệch, không phải vì lỗi đã được sửa. `key={Math.random()}` y hệt.

**`key={JSON.stringify(row)}`** khó thấy hơn: key ổn định cho tới khi người dùng sửa một field bất
kỳ, lúc đó dòng bị unmount và mount lại ngay giữa thao tác gõ.

**"Đừng bao giờ dùng index làm key"** cũng sai. Index hợp lệ khi danh sách không bao giờ chèn, xoá
hay sắp xếp lại và phần tử không giữ state nội bộ — ví dụ danh sách bước tĩnh của wizard. Vấn đề
không nằm ở index, mà ở chỗ key không còn trỏ đúng dữ liệu sau khi mảng đổi.

### Đánh đổi

- `key={row.id}` bắt dữ liệu phải có id. Dòng tạo ở client phải sinh id và đồng bộ với id server
  trả về khi lưu — thêm một trường phải bảo trì.
- Input không controlled rẻ hơn vì không render lại mỗi ký tự, nhưng giá trị nằm ngoài React nên
  loại lỗi này vô hình với Components panel, phải đọc DOM mới thấy.

### Câu đào sâu

- "Nếu mọi ô nhập đều controlled, lấy giá trị từ `rows[i].note`, thì `key={index}` còn sai không?"
  Chỗ hay gãy: trả lời "hết sai". Ô nhập thì đúng, nhưng checkbox, trạng thái mở rộng và timer
  trong `useEffect` vẫn đi theo vị trí — controlled chỉ che một phần triệu chứng.
- "Thêm một dòng vào **cuối** danh sách với `key={index}` có gây lỗi không?" Chỗ hay gãy: trả lời
  "có, index luôn sai". Thêm vào cuối không làm index của phần tử nào đổi nên không lỗi — trả lời
  sai ở đây là dấu hiệu học thuộc "index xấu" thay vì hiểu điều kiện.
- "Với `key={row.id}`, React biết dòng nào bị xoá bằng cách nào?" Chỗ hay gãy: chỉ nói "React so
  sánh". Cần nói được React dựng map từ key sang fiber cũ; fiber không có key tương ứng trong cây
  mới thì vào danh sách xoá của fiber cha và chạy cleanup.

### Nối với

- `CDH-01-04` — cùng chỗ: state và effect gắn với instance chứ không gắn với dữ liệu. Ở đó instance
  bị mount lại có chủ đích, ở đây bị dùng lại ngoài ý muốn.
- `CDH-01-01` — cùng câu hỏi React dùng gì để quyết định giữ lại hay làm mới.
- Câu 20 và Câu 22 trong giáo án.

## CDH-01-03: Gõ 8 ký tự ra 8 request, và ô kết quả dừng ở đáp án của ký tự thứ 3

### Tình huống

Ô tìm kiếm khách hàng trong CRM:

```tsx
useEffect(() => {
  if (!query) return;
  fetch(`/api/customers?q=${query}`)
    .then((r) => r.json())
    .then(setResults);
}, [query]);
```

Network panel lọc `Fetch/XHR`: gõ liên tục 8 ký tự "nguyen v" cho ra đúng 8 request; QA lặp kịch
bản đó 5 lần trong 12 giây, tổng 40 request. Khoảng 1 trong 4 lượt, ô nhập hiện `nguyen v` nhưng
danh sách bên dưới là 240 kết quả của `ngu`, và đứng yên như vậy cho tới khi gõ thêm ký tự.

### Câu hỏi

Vì sao kết quả hiển thị không khớp nội dung ô nhập, và vì sao thêm debounce làm số request đẹp lại
nhưng không sửa được việc đó?

### Thực sự đang xảy ra gì

Hai vấn đề chồng lên nhau, gốc khác nhau.

**Số request.** `query` nằm trong deps. Mỗi ký tự làm `query` đổi, React chạy cleanup của lần
trước — ở đây không có gì để chạy — rồi chạy effect mới. 8 ký tự là 8 lần deps đổi, 8 lần `fetch`,
đúng hành vi của `useEffect`.

**Thứ tự kết quả.** Effect cũ chỉ bị bỏ ở phía React. `fetch` thì đã bay ra mạng, và chuỗi
`.then(setResults)` vẫn giữ tham chiếu tới `setResults` nên vẫn chạy khi response về. React không
huỷ giúp và cũng không biết request đó tồn tại: `useEffect` không theo dõi promise, nó chỉ gọi hàm
cleanup mà bạn trả về.

Thời gian một request phụ thuộc server, không phụ thuộc thứ tự gửi. `ngu` khớp nhiều bản ghi nên
server quét lâu, về sau 1.200ms; `nguyen v` khớp ít, về sau 180ms. Gửi trước mà về sau, nên
`setResults` của request thứ 3 chạy **sau** `setResults` của request thứ 8 và state cuối cùng là
kết quả của `ngu`.

Đây là cuộc đua ghi đè: state giữ giá trị của lần ghi cuối **theo thời gian**, không phải lần ghi
ứng với `query` hiện tại.

### Cách chứng minh

**Đếm request.** Network panel → lọc **Fetch/XHR** → xoá log → gõ đúng 8 ký tự → đọc dòng tóm tắt
dưới cùng ("N requests"). 8 request cho 8 ký tự → không debounce, không huỷ. 2–3 request → đã có
debounce, và con số này không nói gì về thứ tự, đừng dừng ở đây.

**Chứng minh sai thứ tự.** Đọc cột **Waterfall** — rê chuột lên một thanh để thấy "Started at" và
tổng thời lượng — rồi cộng hai số đó cho từng dòng: `q=ngu` bắt đầu ở t=0 và mất 1.200ms nên kết
thúc ở t=1.200, còn `q=nguyen+v` bắt đầu ở t=700 và mất 180ms nên kết thúc ở t=880. Gửi sớm hơn mà
kết thúc muộn hơn là bằng chứng trực tiếp response về không theo thứ tự gửi. Mạng nội bộ quá nhanh
để tái hiện thì bật throttling trong Network panel (preset chậm, ví dụ `Slow 4G`) hoặc thêm độ trễ
ngẫu nhiên ở API giả.

**Chứng minh state bị ghi đè.** Log `'gửi', query` ở đầu effect và `'về', query, data.length`
trong `.then`. `query` ở đây là biến đóng băng theo từng lần chạy effect nên nó cho biết response
thuộc truy vấn nào. Dòng log cuối là `về ngu 240` trong khi ô nhập đang là `nguyen v` →
`setResults` cuối cùng thuộc về query cũ. Ghép với số ở Network là đủ kết luận.

### Cách sửa

Cleanup phải huỷ việc mà effect đã khởi động:

```tsx
useEffect(() => {
  if (!query) return;
  const ac = new AbortController();
  fetch(`/api/customers?q=${query}`, { signal: ac.signal })
    .then((r) => r.json())
    .then(setResults)
    .catch((err) => {
      if (err.name === 'AbortError') return;
      setError(err);
    });
  return () => ac.abort();
}, [query]);
```

React chạy toàn bộ cleanup của lần trước rồi mới chạy effect mới, nên `ac.abort()` của ký tự thứ 3
chạy trước `fetch` của ký tự thứ 4. Request bị huỷ thì promise reject bằng `AbortError` và
`.then(setResults)` không chạy — chỉ còn đúng một request có quyền ghi state.

Không muốn huỷ request thì dùng cờ bỏ qua: `let ignore = false` trong effect,
`return () => { ignore = true }`, chỉ `setResults` khi `!ignore` — sửa được thứ tự nhưng không tiết
kiệm băng thông. Debounce vẫn nên có, nhưng đặt **thêm** chứ không thay.

### Vì sao cách sửa hiển nhiên lại sai

**Chỉ thêm debounce.** Phản xạ đầu tiên, và nó sửa nhầm vấn đề. Debounce 300ms hạ 8 request xuống
2, con số ở Network đẹp hẳn, PR được duyệt, lỗi vẫn nguyên. Debounce chỉ làm thưa thời điểm
**gửi**, không ràng buộc gì về thời điểm **về**: hai request cách nhau 300ms, cái đầu mất 1.200ms,
cái sau mất 180ms — vẫn về ngược thứ tự, vẫn ghi đè. Nó hạ xác suất chứ không đưa về 0, và hạ mạnh
nhất đúng lúc mạng nhanh, tức đúng lúc khó tái hiện nhất khi kiểm thử. Số request và thứ tự
response là hai vấn đề riêng, cần hai cách sửa riêng.

**Thêm `AbortController` nhưng quên bắt `AbortError`.** `abort()` làm promise reject; nếu `.catch`
chung gọi `setError` thì mỗi ký tự gõ sẽ nháy một lần "Lỗi mạng" — lỗi mới do chính bản sửa tạo ra.

**Đặt `AbortController` vào `useRef` cho "khỏi tạo mới mỗi lần".** Gọi `abort()` một lần thì signal
đó huỷ vĩnh viễn, mọi `fetch` sau dùng lại nó bị huỷ ngay: ô tìm kiếm im hẳn từ ký tự thứ hai.

### Đánh đổi

- Huỷ request nghĩa là công server đã bỏ ra bị vứt. Endpoint đắt mà người dùng gõ chậm thì cờ
  `ignore` cộng cache tốt hơn.
- `AbortController` cần mọi lớp gọi mạng nhận và truyền `signal`; với wrapper `apiClient` tự viết
  thì phải sửa cả chữ ký hàm.
- Debounce làm kết quả xuất hiện chậm hơn 250–300ms so với lúc gõ xong.

### Câu đào sâu

- "Đã debounce 300ms rồi, còn cần huỷ không? Chứng minh đi." Chỗ hay gãy: trả lời "không cần vì
  chỉ còn một request tại một thời điểm". Sai — dừng 300ms rồi gõ tiếp là có hai request cùng bay.
  Bắt ứng viên vẽ trục thời gian hai request chồng nhau; vẽ được là hiểu thật.
- "`ac.abort()` trong cleanup chạy trước hay sau `fetch` của lần render kế tiếp?" Chỗ hay gãy:
  không chắc thứ tự nên không nói được vì sao cách này an toàn. React chạy hết cleanup của cả cây
  rồi mới chạy các effect mới trong cùng một commit.
- "StrictMode làm effect này chạy hai lần ở dev; bản sửa có chịu được không?" Chỗ hay gãy: chưa
  nghĩ tới. Chịu được — lần chạy đầu bị cleanup gọi `abort()`, chỉ lần thứ hai ghi state.

### Nối với

- `CDH-01-04` — StrictMode chạy effect hai lần chính là bài kiểm cho cleanup ở đây.
- `CDH-01-01` — cùng chủ đề deps: ở đó object mới làm React tưởng đã đổi, ở đây deps đổi thật và
  vấn đề nằm ở phần dọn dẹp.
- `CDH-03-02` — chỗ hỏng tiếp theo sau khi vá xong ở đây: `abort()` sinh `AbortError`, và nhánh
  `catch` chung đọc nó thành lỗi thật rồi báo cho người dùng.
- Câu 11 và Câu 12 trong giáo án.

## CDH-01-04: Bộ đếm lượt xem tăng 2 mỗi lần mở bài, nhưng chỉ ở máy dev

### Tình huống

Trang chi tiết bài viết của blog nội bộ:

```tsx
useEffect(() => {
  fetch(`/api/posts/${postId}/views`, { method: 'POST' });
}, [postId]);
```

Ở máy dev, mở bài 17 thì bảng `post_views` thêm 2 dòng, `views` nhảy từ 41 lên 43, và Network
panel thấy 2 request `POST /api/posts/17/views` cùng payload cách nhau 3ms. Trên bản production đã
deploy, mở đúng bài đó thì thêm đúng 1 dòng. Một tuần sau, log production cho thấy tổng `views`
cao hơn số phiên trong analytics khoảng 1,8 lần, tập trung ở nhóm hay bấm nút Back.

### Câu hỏi

Vì sao dev tăng 2 mà production tăng 1, và vì sao gỡ `<StrictMode>` là cách sửa sai kể cả khi nó
làm con số ở dev đúng ngay?

### Thực sự đang xảy ra gì

Từ React 18, `<StrictMode>` ở **môi trường phát triển** cố tình mount hai lần: chạy effect, chạy
cleanup, rồi chạy effect lại. Production build không làm việc này, nên chênh lệch dev/production
ở đây là đúng theo thiết kế.

Lần chạy lại là để React kiểm xem effect có chịu được việc bị gỡ rồi gắn lại không. Effect viết
đúng thì cleanup hoàn tác hết những gì nó đã làm, nên chạy hai lần cho cùng kết quả như chạy một
lần. Effect này không có cleanup và cũng **không thể** có — một `POST` đã tới server thì không
rút lại được.

Nên "+2 ở dev" không phải lỗi của StrictMode. Nó chỉ làm lộ một điều đã đúng từ trước: component
ghi một tác dụng phụ không hoàn tác được vào mỗi lần effect chạy, mà số lần chạy do React quyết
định chứ không do lập trình viên.

Ở production, số lần đó bằng 1 cho **mỗi lần mount**, và mount không chỉ xảy ra một lần: Back rồi
Forward với client-side routing làm component unmount rồi mount lại, `key` ở cha đổi cũng vậy.
React 19.2 còn thêm `<Activity>` — cây bị ẩn thì cleanup chạy, hiện lại thì effect chạy lại, ở
production chứ không riêng dev. Tỉ lệ 1,8 lần trong log là tổng của những lần đó.

### Cách chứng minh

**1. Xác nhận đúng là StrictMode, không phải gọi hai chỗ.** Network panel → lọc `Fetch/XHR` → mở
bài → đọc hai dòng `POST .../views` kèm cột **Initiator**.

- Cùng URL, cùng body, cách nhau dưới 10ms, cùng một Initiator → StrictMode.
- Cách nhau hàng trăm ms, hoặc khác `postId`, hoặc khác Initiator → **không** phải StrictMode:
  component render ở hai chỗ, hoặc một effect khác cũng gọi. Kiểm chéo ở Components panel, chỉ được
  có một node `PostDetail`.

**2. Đo trên production build.** `npm run build` rồi `npm run preview`, mở cùng bài: còn 1 request
→ phần "+1 ở dev" đúng là do StrictMode.

**3. Đo phần lỗi thật.** Vẫn ở production build: mở bài → Back → Forward, đếm số `POST`. Ra 2 cho
một bài thì lỗi còn nguyên — mỗi lần mount là một lần đếm, trong khi bài chỉ được xem một lần.
StrictMode chạy lại effect có sẵn hai lần, không tự sinh ra lỗi mới. Đây là phép đo quan trọng nhất: nó tách "triệu chứng ở dev" khỏi
"lỗi ở production".

### Cách sửa

Gốc vấn đề: đếm lượt xem không phải việc của vòng đời render.

**Đưa tác dụng phụ ra khỏi client** là hướng sạch nhất — đếm ở server khi phục vụ request trang.
Không có effect thì không có chuyện chạy lại.

**Hoặc làm nó idempotent**, bằng khoá khử trùng mô tả *lượt xem* chứ không mô tả lần chạy effect:

```tsx
headers: { 'Idempotency-Key': `${sessionId}:${postId}` }
```

`sessionId` sinh một lần mỗi phiên, cất ngoài component. Server thấy khoá đã ghi thì bỏ qua, nên
StrictMode chạy hai lần cũng chỉ ra một dòng, Back/Forward trong cùng phiên cũng vậy.

**Hoặc gắn vào sự kiện thật:** nếu "lượt xem" nghĩa là người dùng có đọc, bắn nó từ
`IntersectionObserver` khi thân bài hiện trên màn hình quá 2 giây — sự kiện do người dùng gây ra,
không do React quyết định.

### Vì sao cách sửa hiển nhiên lại sai

**Gỡ `<StrictMode>` khỏi `main.tsx`.** Con số ở dev đúng ngay, và đó là toàn bộ thứ nhận được.
Mất đúng công cụ phát hiện loại lỗi này: mọi effect thiếu cleanup viết sau đó — listener không gỡ,
`setInterval` không clear, subscription không huỷ — đều chạy êm ở dev cho tới khi rò rỉ ở
production. Lỗi thật thì không đụng tới: tỉ lệ 1,8 lần trong log production không đổi chút nào, vì
production chưa bao giờ chạy StrictMode.

**Chặn bằng cờ `useRef`** — bản chép đi chép lại nhiều nhất:

```tsx
const done = useRef(false);
useEffect(() => {
  if (done.current) return;
  done.current = true;
  fetch(`/api/posts/${postId}/views`, { method: 'POST' });
}, [postId]);
```

Sai ở hai tầng. Một, `ref` sống qua cả cleanup lẫn lần chạy lại của StrictMode nên nó chỉ bịt
miệng bài kiểm — y như tắt StrictMode nhưng khó nhận ra hơn vì StrictMode vẫn còn bật. Hai, nó phá
hành vi đúng của deps: `postId` đổi mà component không unmount (bài mở trong modal, layout giữ
nguyên khi đổi route) thì effect chạy lại, `done.current` đã là `true`, bài thứ hai không bao giờ
được đếm. Lỗi đếm thừa còn thấy được trên số liệu; lỗi đếm thiếu thì không ai báo, nên bản sửa này nặng hơn lỗi ban đầu.

### Đánh đổi

- Khử trùng bằng `Idempotency-Key` cần server lưu khoá đã thấy: thêm một bảng hoặc key Redis có
  TTL. Đổi độ phức tạp hạ tầng lấy tính đúng.
- Khoá theo `(phiên, bài)` còn đổi cả định nghĩa sản phẩm: mở lại bài 5 lần trong phiên tính 1 lượt
  thay vì 5 — phải chốt với người đặt yêu cầu.
- Đếm ở server chính xác nhất nhưng bỏ lỡ điều hướng phía client.

### Câu đào sâu

- "StrictMode còn gọi hai lần những gì ngoài effect?" Chỗ hay gãy: chỉ nhớ effect. Còn hàm render,
  hàm khởi tạo của `useState`, hàm updater truyền vào `setState` và hàm tính của `useMemo` — để lộ
  code không thuần trong lúc render.
- "Effect này đã idempotent rồi thì còn cần cleanup không?" Chỗ hay gãy: gộp hai khái niệm làm một.
  Idempotent là chạy nhiều lần cho cùng kết quả, cleanup là hoàn tác. `fetch` đang bay vẫn nên huỷ
  trong cleanup.
- "Bỏ `<StrictMode>` rồi thì ở production React có bao giờ tự chạy lại effect không?" Chỗ hay gãy:
  trả lời chắc nịch "không bao giờ". Có — `<Activity>` ẩn một cây thì cleanup chạy, hiện lại thì
  effect chạy lại; và mọi lần mount lại do điều hướng đều là một lần chạy nữa.

### Nối với

- `CDH-01-03` — effect ở đó có cleanup đúng nên StrictMode không gây triệu chứng.
- `CDH-01-02` — cùng chuyện instance: ở đó bị dùng lại ngoài ý muốn, ở đây bị mount lại nhiều hơn
  ứng viên tưởng.
- `CDH-02-03` — mặt bộ nhớ của cùng lượt chạy đôi này: ở đó nó nhân đôi số timer mồ côi ngay lúc
  vào trang, trước cả khi người dùng rời đi.
- `CDH-02-06` — cũng lượt chạy đôi ấy, nhưng thứ bị nhân đôi là mục trong blob URL store; cleanup
  không thu hồi thì mỗi lần mount ở dev bỏ lại gấp đôi.
- `CDH-03-04` — cùng khoá khử trùng dùng ở đây, nhìn từ phía mạng: ở đó nó là bản vá chính cho
  bản ghi trùng, kèm cái bẫy sinh khoá mới cho mỗi lần thử làm khoá thành vô nghĩa.
- Câu 35 và Câu 40 trong giáo án.

## CDH-01-05: Không ai chạm vào trang, tab vẫn ăn 70% CPU và Profiler đếm 412 commit trong 3 giây

### Tình huống

Trang "Đơn hàng" của tool nội bộ. Người dùng báo laptop nóng và quạt chạy liên tục khi để tab này
mở, dù trang vẫn cuộn được và nút vẫn bấm được.

```tsx
function OrderPanel({ orders }) {
  const [totals, setTotals] = useState({ amount: 0, count: 0 });

  useEffect(() => {
    setTotals({ amount: sumAmount(orders), count: orders.length });
  }, [orders, totals]);

  return <Summary totals={totals} />;
}
```

Chrome Task Manager: cột **CPU** của tab đứng quanh 70 trong khi không ai chạm vào trang. Profiler
ghi 3 giây: **412 commit** cách đều nhau, mỗi commit 2–4ms và chỉ chứa đúng `OrderPanel` cùng
`Summary`. Bản production không in gì ra Console.

### Câu hỏi

Cái gì lên lịch 412 commit khi không timer, không sự kiện, không request? Vì sao tab không đứng
hình và vì sao Console im?

### Thực sự đang xảy ra gì

Vòng lặp khép bằng hai mắt xích, cả hai đều là hành vi bình thường của React.

**`setTotals` luôn lên lịch render.** `dispatchSetState` có đường tắt: hàng đợi của hook đang rỗng
và giá trị mới `Object.is` bằng giá trị hiện tại thì React bỏ qua, không lên lịch gì. Giá trị mới ở
đây là object literal — tham chiếu mới tinh — nên `Object.is` trả `false` dù `amount` và `count` y
hệt lần trước. Đường tắt không bao giờ ăn.

**Deps của effect luôn khác.** `areHookInputsEqual` duyệt từng phần tử mảng deps, so bằng
`Object.is`, hỏng ngay ở `totals` vừa bị thay. React chạy cleanup (ở đây không có) rồi chạy lại
effect — quay về mắt xích trên. Gốc của cả hai: `totals` là hàm của `orders`, và đưa đầu ra của
effect vào deps của chính effect đó là nối đầu ra ngược về đầu vào.

Tab không đứng hình vì passive effect do Scheduler của React lên lịch, và cập nhật sinh trong đó
lại đi qua Scheduler lần nữa — mà Scheduler nhường luồng chính giữa các mẩu việc. Vòng lặp đốt CPU
chứ không treo tab. Console im vì không có exception: ở **bản dev** React in một `console.error`
"Maximum update depth exceeded…" sau khoảng 50 lần cập nhật lồng nhau, nhưng đó là cảnh báo và
nhánh kiểm này chỉ biên dịch cho dev nên **production im hoàn toàn**. Lỗi *ném* ra cùng tên chỉ
xảy ra khi vòng lặp chạy đồng bộ, qua `useLayoutEffect`.

### Cách chứng minh

**1. React tự nuôi vòng lặp, hay có timer bắn state?** Performance panel → Record 3 giây, không
chạm gì → bấm một task trên track **Main**, đọc dòng trên cùng. Dòng đó là `Event: message` gọi
`performWorkUntilDeadline` → Scheduler của React tự lên lịch vòng tiếp theo. Dòng đó là
`Timer Fired` → đi tìm `setInterval`, không phải bài này.

**2. Component nào là nguồn.** Profiler → ⚙ → **Record why each component rendered while
profiling** → chọn một commit → chọn `OrderPanel` → mục **Why did this render?**. Thấy
**"Hooks 1 and 2 changed"** — DevTools đánh số hook từ 1 theo thứ tự khai báo, ở đây hook 1 là
`totals`, hook 2 là chính effect — thì một hook state của component tự đổi, nguồn nằm ngay trong
nó. Thấy **"The parent component rendered"** thì cha mới là nguồn, lên một tầng rồi lặp lại.

**3. Dep nào đổi.** Thêm tạm một effect không mảng deps, chỉ để so tham chiếu qua từng lần render:

```tsx
const prev = useRef(null);
useEffect(() => {
  const p = prev.current;
  console.log({ orders: p?.orders !== orders, totals: p?.totals !== totals });
  prev.current = { orders, totals };
});
```

Từ dòng thứ hai trở đi, `{orders: false, totals: true}` lặp mãi → `orders` vô can, `totals` là dep
tự đổi. `orders` cũng `true` thì có thêm một lỗi nữa ở cha, phải sửa cả hai.

### Cách sửa

**Bỏ hẳn state.** `totals` là giá trị dẫn xuất, nên tính thẳng trong render:

```tsx
const totals = useMemo(() => ({ amount: sumAmount(orders), count: orders.length }), [orders]);
```

Không còn state thì không còn gì để vòng lặp bấu vào, và `totals` khớp `orders` ngay trong cùng một
lần render — bản dùng effect luôn có một khoảnh khắc màn hình hiện tổng cũ.

**Nếu buộc phải giữ state:** bỏ `totals` khỏi deps — deps mô tả **đầu vào**, `totals` là đầu ra —
rồi chặn ghi thừa bằng dạng hàm của setter:

```tsx
useEffect(() => {
  const next = { amount: sumAmount(orders), count: orders.length };
  setTotals((p) => (p.amount === next.amount && p.count === next.count ? p : next));
}, [orders]);
```

Trả lại chính `p` làm `Object.is` đúng, đường tắt ở `dispatchSetState` ăn, không render nào được
lên lịch — và vì tham chiếu không đổi, cách này chịu được cả khi `totals` bị thêm vào deps lần nữa.

### Vì sao cách sửa hiển nhiên lại sai

**Thêm một guard `if`.** Bản vá được chép nhiều nhất:

```tsx
useEffect(() => {
  const next = { amount: sumAmount(orders), count: orders.length };
  if (totals !== next) setTotals(next);
}, [orders, totals]);
```

`next` vừa tạo ở dòng trên, nên `totals !== next` là `true` ở **mọi** lần chạy, không phụ thuộc dữ
liệu một chút nào — điều kiện không chặn gì. Nhưng trong diff nó đọc đúng như một guard hợp lệ và
người duyệt không có cách nào thấy nó vô hiệu: CPU sau khi merge vẫn đúng 70. Bản
`JSON.stringify(totals) !== JSON.stringify(next)` cắt được vòng lặp thật, đổi lại âm thầm sai với
field `undefined` — bị bỏ khỏi chuỗi, nên hai object khác nhau ra cùng một chuỗi.

**Đổi sang `[]` để "chỉ chạy một lần".** Vòng lặp hết thật, và đó là lý do nó hay được chọn. Nhưng
`totals` đóng băng theo `orders` của lần render đầu: đơn mới về, bảng cập nhật, ô tổng tiền vẫn số
cũ — đổi một lỗi đo được bằng CPU lấy một lỗi dữ liệu sai không ai báo.

### Đánh đổi

- Tính dẫn xuất trong render nghĩa là `sumAmount(orders)` chạy mỗi lần render — rẻ hơn hẳn một
  commit thừa, nhưng phép tính đắt thì phải `useMemo`, lại thêm một mảng deps phải bảo trì.
- Khuôn `p => … ? p : next` đòi so từng field bằng tay. Thêm field mà quên thêm vào phép so thì cập
  nhật bị nuốt — đúng loại lỗi im lặng mà bản sửa này định tránh.

### Câu đào sâu

- "Đổi `useEffect` thành `useLayoutEffect`, triệu chứng đổi thế nào?" Chỗ hay gãy: nghĩ hai hook
  chỉ khác thời điểm chạy. Layout effect flush đồng bộ ngay trong commit nên vòng lặp không nhường
  luồng chính: tab đứng hình, React đếm quá giới hạn lồng nhau rồi **ném** lỗi và dừng cây. Vòng lặp
  qua `useEffect` không làm treo tab vì nó nhường luồng chính, nên nó dễ sống sót qua QA hơn: không ai thấy gì để báo lỗi.
- "`setTotals({ amount: 0, count: 0 })` với đúng con số cũ có gây render không?" Chỗ hay gãy: trả
  lời "không, React so state rồi bỏ qua". React so bằng `Object.is` trên chính giá trị truyền vào,
  nên hai object khác tham chiếu là render — và cả khi bỏ qua được, React vẫn có thể render
  component ấy thêm một lần trước khi dừng.

### Nối với

- `CDH-01-06` — cùng phép so `Object.is` trên mảng deps; ở đó cache không bao giờ trúng.
- `CDH-01-01` — cũng là object tạo mới mỗi render, nhưng nguồn phát ở đó là `setInterval`; bước 1
  của mục chứng minh phân biệt đúng hai trường hợp đó.
- `CDH-01-08` — hướng ngược lại: thiếu dep thì sinh dữ liệu cũ thay vì vòng lặp.
- Câu 40 và Câu 30 trong giáo án.

## CDH-01-06: `useMemo` bọc đúng hàm đắt nhất màn hình, rê chuột vẫn tính lại 31 lần trong 2 giây

### Tình huống

Màn hình báo cáo doanh thu. `buildSeries` gộp 4.200 dòng theo ngày rồi sắp xếp; tooltip của biểu
đồ giữ bằng state trong chính component.

```tsx
function RevenueReport({ rows, from, to }) {
  const [hovered, setHovered] = useState(null);
  const options = { from, to, currency: 'VND', includeRefunds: true };
  const series = useMemo(() => buildSeries(rows, options), [rows, options]);

  return <Chart series={series} tooltip={hovered} onHover={setHovered} />;
}
```

Rê chuột ngang biểu đồ 2 giây: Profiler ghi 31 commit, `RevenueReport` self-time 41–46ms mỗi
commit, tooltip bám trễ thấy rõ sau con trỏ. Track **Frames** của Performance panel cho thấy khung
hình dài 60–70ms suốt thao tác, tức khoảng 15 khung mỗi giây thay vì 60. Suốt 2 giây đó `rows`,
`from`, `to` không đổi — không refetch, không ai chạm vào bộ lọc ngày.

### Câu hỏi

`useMemo` đã bọc đúng hàm đắt nhất màn hình, vì sao nó vẫn chạy mỗi lần rê chuột? Và vì sao ở trạng
thái này `useMemo` còn đắt hơn là không có nó?

### Thực sự đang xảy ra gì

`updateMemo` đọc `hook.memoizedState` — một cặp `[giá trị đã tính, deps lần trước]` — rồi gọi
`areHookInputsEqual`: duyệt từng phần tử mảng deps, so bằng `Object.is`, lệch một phần tử là chạy
lại hàm tính.

`options` là object literal viết trong thân component, nên mỗi lần `RevenueReport` render,
JavaScript tạo một object mới. `Object.is(options mới, options cũ)` trả `false` ở **mọi** lần so,
dù `from`, `to`, `'VND'`, `true` bằng nhau từng cái một. Tỉ lệ trúng cache không phải "thỉnh thoảng
trượt" mà đúng bằng 0.

Đến đây `useMemo` đắt hơn hẳn việc không dùng nó: mỗi render vẫn cấp phát mảng deps, vẫn chạy vòng
`Object.is`, vẫn đọc ghi ô `memoizedState`, rồi vẫn chạy trọn 43ms của `buildSeries`. Fiber còn giữ
bản `series` cũ sống cho tới khi bản mới thay chỗ, nên đỉnh bộ nhớ ôm hai bản.

Nguồn phát render cũng không phải dữ liệu: `setHovered` là state của chính `RevenueReport`, đổi
theo từng `mousemove`, trong khi đầu vào thật của `buildSeries` đứng yên suốt 31 commit.

### Cách chứng minh

**1. Hai bộ đếm.** `console.count('render')` ở dòng đầu thân component và `console.count('series')`
ở dòng đầu hàm tính trong `useMemo`. Rê chuột 2 giây rồi đọc Console:

- Hai số bám sát nhau (`render: 62` / `series: 62`) → cache trúng 0 lần, đúng bài này.
- `series` đứng yên trong khi `render` tăng → memo đang làm việc, phần đắt nằm chỗ khác.

Ở dev có `<StrictMode>`, React gọi thân component hai lần mỗi render nên số tuyệt đối không khớp số
commit — đọc **tỉ lệ** giữa hai bộ đếm.

**2. Xác nhận đầu vào thật không đổi.** Profiler → ⚙ → **Record why each component rendered while
profiling** → rê chuột → chọn một commit → chọn `RevenueReport` → mục **Why did this render?** chỉ
có **"Hooks 1 and 2 changed"** (hook 1 là `hovered`, hook 2 là `useMemo`), không có dòng
**"Props changed"** → `rows`, `from`, `to` giữ nguyên tham chiếu qua cả 31 commit, nên 43ms mỗi
commit là công lặp lại nguyên vẹn. Thấy **"Props changed: (rows)"** thì cha đang tạo lại mảng
`rows`; sửa ở cha trước, chưa đụng `useMemo`.

**3. Phần đắt có đúng nằm trong `buildSeries` không.** Performance panel → Record trong lúc rê
chuột → tab **Bottom-Up**, sắp theo **Self Time**. `buildSeries` đứng nhóm đầu → đúng chỗ. Không
thấy nó ở nhóm đầu → phần đắt nằm trong `Chart`, memo hoá `series` không cứu gì.

### Cách sửa

Đưa vào deps đúng những thứ quyết định kết quả, và tạo `options` **bên trong** hàm tính để nó không
còn là dep:

```tsx
const series = useMemo(
  () => buildSeries(rows, { from, to, currency: 'VND', includeRefunds: true }),
  [rows, from, to]
);
```

`'VND'` và `true` là hằng viết thẳng trong hàm, không cần vào deps.

Nhưng bản sửa đúng tầng là bỏ nguyên nhân: `hovered` chỉ dùng cho tooltip, không liên quan tới
chuỗi dữ liệu. Đẩy nó xuống component con giữ tooltip thì `RevenueReport` không còn render theo
chuột, và `useMemo` gần như không còn việc để làm — đó là dấu hiệu đã sửa đúng tầng.

`options` thật sự đến từ ngoài (prop, store) thì phải ổn định ở **nơi sinh ra**: cha `useMemo` nó,
hoặc selector trả cùng tham chiếu khi dữ liệu không đổi.

### Vì sao cách sửa hiển nhiên lại sai

**Bọc `options` bằng một `useMemo` nữa.** Đúng trong ví dụ này, nhưng nó chỉ đẩy vấn đề lên một
tầng. Thêm một field tạo mới mỗi render — `formatter: new Intl.NumberFormat(locale)` hay một hàm
inline — thì field đó phải vào deps của `useMemo` mới, mà nó lại đổi mỗi render: tầng trên trượt,
tầng dưới trượt theo, số liệu y nguyên, còn diff thì trông kỹ lưỡng hơn bản hỏng. Cách kiểm: đặt
`console.count` ở hàm tính **trong cùng**, đặt ở tầng ngoài sẽ không thấy tầng nào đang trượt.

**"Memo hoá hết cho chắc".** Mỗi `useMemo` là một ô hook: một mảng deps cấp phát mỗi render, một
vòng `Object.is`, một lần đọc ghi `memoizedState`. Với component render 31 lần trong 2 giây thì chi
phí đó có thật, lợi ích thì bằng 0 chừng nào deps vẫn đổi — và nó giấu mất nguyên nhân thật là
`hovered` đặt sai chỗ.

**Coi `useMemo` là một bảo đảm.** Tài liệu React nói rõ đây là gợi ý tối ưu chứ không phải bảo đảm
ngữ nghĩa: React được phép vứt cache. Nên đừng tạo tài nguyên có vòng đời trong đó —
`new WebSocket(url)` với deps rỗng rồi tin rằng nó chỉ chạy một lần. Chỗ của những thứ đó là
`useRef`, `useState` với hàm khởi tạo, hoặc effect. Đây là bẫy im lặng nhất: nó chạy đúng cho tới
ngày React đổi cách quản cache.

### Đánh đổi

- Đưa từng primitive vào deps làm mảng deps dài và phải bảo trì. Thêm field vào `options` mà quên
  thêm dep thì biểu đồ hiện số cũ — lỗi im lặng, khó tìm hơn hẳn lỗi tính thừa.
- Ổn định `options` ở nơi sinh ra đẩy việc lên cha, mà cha không phải lúc nào cũng thuộc quyền mình
  sửa — ví dụ nó là component của thư viện.

### Câu đào sâu

- "`useMemo` có bảo đảm hàm tính chỉ chạy khi deps đổi không?" Chỗ hay gãy: trả lời "có". Ngoài
  việc React được phép vứt cache, ở dev có `<StrictMode>` nó còn cố tình gọi hàm tính thêm lần nữa
  để lộ code không thuần. Code dựa vào "chỉ chạy một lần" là sai kể cả khi hôm nay chạy đúng.
- "`rows` đến từ React Query — nó có giữ nguyên tham chiếu qua các lần refetch không?" Chỗ hay gãy:
  đoán bừa một trong hai chiều. Có một cơ chế cụ thể quyết định: `structuralSharing`, mặc định bật,
  giữ nguyên tham chiếu khi dữ liệu mới bằng dữ liệu cũ. Tắt nó, hoặc `select` trả object mới mỗi
  lần, thì mỗi lần refetch là một tham chiếu mới và mọi `useMemo` phụ thuộc `rows` trượt theo.

### Nối với

- `CDH-01-05` — cùng `areHookInputsEqual`; ở đó deps đổi làm effect chạy lại vô tận.
- `CDH-01-07` — cùng gốc "tham chiếu mới mỗi render", nạn nhân ở đó là `memo` chứ không phải cache.
- `CDH-01-01` — object literal ở vị trí context value, cũng so bằng `Object.is`.
- Câu 31 và Câu 23 trong giáo án.

## CDH-01-07: Mở một thông báo làm cả 800 mục render lại, dù đã bọc `memo` từ ba tháng trước

### Tình huống

Trung tâm thông báo, 800 mục, mỗi mục dựng một khối nội dung giàu định dạng. Ba tháng trước có một
commit "tối ưu danh sách thông báo" bọc `memo` cho mục.

```tsx
const NotificationItem = memo(function NotificationItem({ item, isOpen, onToggle }) { /* … */ });

function NotificationList({ items }) {
  const [openId, setOpenId] = useState(null);

  return items.map((item) => (
    <NotificationItem
      key={item.id}
      item={item}
      isOpen={item.id === openId}
      onToggle={() => setOpenId(item.id)}
    />
  ));
}
```

Đang mở mục A, bấm mở mục B — kỳ vọng đúng 2 mục render lại. Profiler ghi commit đó: **800 mục đều
render**, commit 340ms, mỗi mục self-time khoảng 0,4ms; CPU throttling 4x đẩy commit lên 1,3s. Dữ
liệu `items` không đổi trong suốt thao tác.

### Câu hỏi

`memo` vẫn nằm đúng chỗ, vì sao nó không chặn được 798 mục còn lại? Và vì sao lúc này `memo` làm
mọi thứ chậm hơn là bỏ hẳn nó đi?

### Thực sự đang xảy ra gì

`memo(Component)` không kèm hàm so sánh cho ra fiber `SimpleMemoComponent`. Khi cha render, React
chạy `updateSimpleMemoComponent`: `props` cũ và mới `shallowEqual`, fiber không có lane cập nhật nào
thì gọi `bailoutOnAlreadyFinishedWork` — bỏ qua cả cây con.

`shallowEqual` đòi `Object.keys` hai bên cùng độ dài rồi so từng khoá bằng `Object.is`; lệch một
khoá là trả `false` ngay, không so sâu.

`onToggle={() => setOpenId(item.id)}` là biểu thức hàm nằm trong thân `NotificationList`, nên mỗi
lần `NotificationList` render, JavaScript tạo **800 đối tượng hàm mới**. Hai hàm cùng thân, cùng
biến bắt được, vẫn là hai đối tượng khác nhau — `(() => {}) === (() => {})` là `false`.
`shallowEqual` hỏng ở khoá `onToggle` cho cả 800 mục, kể cả 798 mục có `item` giữ nguyên tham chiếu
và `isOpen` giữ nguyên giá trị.

Đến đây `memo` đắt hơn là không có `memo`: 800 lượt `shallowEqual` là chi phí thuần cộng thêm rồi
vẫn render đủ 800. Chi tiết hay bị bỏ sót: `key` không nằm trong `props` — React tách nó ra lúc tạo
element — nên `key={item.id}` đặt đúng cũng không tham gia phép so này.

### Cách chứng minh

**1. Profiler chỉ thẳng tên prop.** Profiler → ⚙ → **Record why each component rendered while
profiling** → ghi → bấm mở mục B → chọn commit → chọn một `NotificationItem` **không phải** A hay
B → mục **Why did this render?** ghi **"Props changed: (onToggle)"**, và chỉ mình `onToggle`. Thấy
kèm `item` trong ngoặc thì `items` đang bị tạo lại ở cha, sửa chỗ đó trước. Lưu ý: dòng này cho
biết prop nào đổi tham chiếu nhưng **không** chứng minh `memo` đang được áp dụng — DevTools in
**"Props changed"** cho cả component không bọc `memo`.

**2. Thí nghiệm tách hai khả năng.** Sửa đúng hai chỗ rồi ghi lại Profiler với **cùng** thao tác
(đang mở A, bấm mở B): ở cha truyền `onToggle={setOpenId}` — tham chiếu ổn định — và trong mục gọi
`onToggle(item.id)` từ `onClick`. Đừng thay bằng một hàm rỗng: mục bấm vào sẽ không còn gọi
`setOpenId` nữa, cha không render, và không có commit nào để đo.

- Số mục render tụt từ 800 xuống 2 → `memo` **có** hoạt động và `onToggle` chính là thứ phá nó.
  Đây là bằng chứng quyết định vì nó loại được khả năng còn lại.
- Vẫn 800 → bản đang render không đi qua `memo` (file có hai export, JSX dùng nhầm bản chưa bọc),
  hoặc còn prop khác cũng đổi tham chiếu.

**3. Nối số liệu với triệu chứng.** Vẫn commit đó, đổi **Flamegraph chart** sang **Ranked
chart**: 800 × 0,4ms ≈ 320ms, khớp gần hết 340ms của commit — gần như toàn bộ thời gian nằm ở
những mục lẽ ra không phải render.

### Cách sửa

Đừng tạo closure ở cha. `setOpenId` ổn định suốt vòng đời component, nên truyền thẳng nó xuống và
để mục tự dựng lời gọi:

```tsx
<NotificationItem key={item.id} item={item} isOpen={item.id === openId} onToggle={setOpenId} />
```

Trong `NotificationItem`: `<button onClick={() => onToggle(item.id)}>`. Arrow inline giờ nằm bên
trong mục và là handler của phần tử host, nên nó **không** đi qua `shallowEqual` nào — React ghi
`props` mới lên fiber, bộ điều phối sự kiện ở gốc đọc handler mới nhất lúc sự kiện xảy ra, không gắn
gỡ listener trên từng node. Chi phí đúng bằng một lần cấp phát hàm.

Cần gói thêm logic thì `useCallback` một lần ở cha với deps rỗng. Nếu chữ ký bắt buộc là
`() => void` thì memo hoá một bảng hàm theo id bằng `useMemo` với deps `[items]`.

### Vì sao cách sửa hiển nhiên lại sai

**Gọi `useCallback` ngay trong `map`.** Phản xạ tự nhiên: cần hàm ổn định cho mỗi mục thì gọi
`useCallback` cho mỗi mục. Hook phải được gọi đúng số lần và đúng thứ tự ở mọi lần render, mà danh
sách 800 mục lọc xuống 12 mục là số hook đổi giữa hai lần render — React ném "Rendered fewer hooks
than expected". Số mục tạm thời cố định cũng chỉ là lỗi chờ ngày xảy ra.

Và giả sử vượt được quy tắc hook — chẳng hạn chuyển `useCallback` vào trong chính
`NotificationItem` — thì `useCallback(() => onToggle(item.id), [onToggle, item.id])` vẫn cho **mỗi
mục một hàm riêng**: 800 ô hook, 800 mảng deps, 800 closure phải giữ sống, chỉ để khỏi tạo lại 800
hàm. Trong khi arrow inline đặt bên trong một mục đã bọc `memo` vốn không tốn gì, vì mục chỉ render
khi `props` của nó đổi thật.

**Bọc thêm `memo` cho `NotificationList`.** Nó render vì state `openId` của **chính nó**, mà `memo`
chỉ chặn phần render đến từ cha — thêm `memo` ở đây là trả phí `shallowEqual` cho một lần bailout
không bao giờ tới.

**Truyền hàm so sánh tuỳ biến để bỏ qua prop hàm.**

```tsx
memo(NotificationItem, (a, b) => a.item === b.item && a.isOpen === b.isOpen)
```

Số mục render tụt từ 800 xuống 2 ngay, Profiler đẹp hẳn. Cải thiện đó có thật, nhưng nó gây ra một lỗi chỉ lộ ra sau này. Hàm so sánh
tuyên bố `onToggle` không quan trọng, nên mỗi lần bailout React giữ nguyên `props` cũ trên fiber:
mục đó dùng mãi bản `onToggle` của lần render cuối cùng mà nó **thật sự chạy**, tức lần ngay
trước khi chuỗi bailout bắt đầu. Hôm nay `onToggle` chỉ gọi `setOpenId` nên không ai thấy gì; ngày
nó cần đọc thêm một state khác — bộ lọc đang bật, quyền của người đăng nhập — mục đã bailout sẽ
chạy bản cũ và ghi sai. Profiler không chỉ ra được lỗi này vì nó chỉ đo render.

### Đánh đổi

- `memo` chỉ lãi khi phần render tiết kiệm được lớn hơn phí `shallowEqual`. Mục là một dòng chữ
  thì bọc `memo` lỗ, 800 mục nội dung giàu định dạng thì lời — phải đo, đừng bọc mặc định.
- Bảng hàm theo id giữ 800 closure sống và tạo lại cả bảng mỗi lần `items` đổi; chỉ đáng khi không
  sửa được chữ ký bên nhận.

### Câu đào sâu

- "Arrow inline trên `<button onClick={…}>` có cùng vấn đề không?" Chỗ hay gãy: trả lời "có, arrow
  inline nào cũng xấu". Không, vì lý do đã nêu ở mục Cách sửa. Quy tắc đúng: arrow inline chỉ tốn
  khi nó là prop của component bọc `memo`, hoặc nằm trong mảng deps.
- "Sau khi sửa, mở một mục vẫn thấy 2 mục render — giảm xuống 1 được không?" Chỗ hay gãy: nghĩ 2 là
  còn thừa. Hai là đúng: mục đang mở phải đóng lại, mục mới phải mở ra, `isOpen` đổi thật ở cả hai.
  Xuống 1 nghĩa là một mục hiển thị sai trạng thái.

### Nối với

- `CDH-01-06` — cùng gốc "tham chiếu mới mỗi render", nạn nhân ở đó là cache của `useMemo`.
- `CDH-01-08` — hàm so sánh tuỳ biến ở đây tạo ra đúng lỗi closure cũ của câu đó, có chủ đích.
- `CDH-01-02` — `key` so với `props`: một cái quyết định giữ hay thay fiber, một cái quyết định
  render hay bailout.
- `CDH-02-08` — cùng lỗi danh tính, nạn nhân là selector của store: một bản vá bộ nhớ trả mảng
  mới ở mỗi lần gọi nên component đăng ký nó render lại ở mọi thay đổi.
- Câu 94 và Câu 31 trong giáo án.

## CDH-01-08: Cmd+S trả 200 và hiện "Đã lưu", nhưng payload đúng bằng nội dung lúc mở tài liệu

### Tình huống

Trình soạn bản nháp, phím tắt lưu đăng ký trên `window`.

```tsx
function DraftEditor({ docId, initialContent }) {
  const [content, setContent] = useState(initialContent);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const save = useCallback(() => api.saveDraft(docId, content), []);

  useEffect(() => {
    const onKey = (e) => { if (isSaveShortcut(e)) { e.preventDefault(); save(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save]);

  return <textarea value={content} onChange={(e) => setContent(e.target.value)} />;
}
```

Mở tài liệu dài 4.102 ký tự, sửa lên 5.630, bấm Cmd+S. Toast "Đã lưu nháp" hiện,
`POST /api/drafts/94` trả 200, nhưng tab **Payload** cho thấy `content` dài đúng **4.102** ký tự,
bằng đúng nội dung lúc mở. Console không dòng đỏ nào, lỗi lặp lại 100% số lần thử.

### Câu hỏi

Request trả 200, payload đúng định dạng, không exception. Giá trị `content` trong `save` đến từ
đâu, và vì sao khai đủ deps lại làm `useCallback` mất hẳn tác dụng?

### Thực sự đang xảy ra gì

Mỗi lần React render một function component, nó gọi lại thân hàm, nên mọi biến khai trong thân —
kể cả `content` mà `useState` trả về — là biến cục bộ của **lần gọi đó**. Không có "biến `content`
của component": 40 lần render là 40 biến `content` riêng, và `save` đóng gói đúng biến của lần gọi
đã tạo ra nó.

`useCallback(fn, deps)` không làm hàm biết đọc state mới nhất; nó chỉ quyết định **trả về đối tượng
hàm nào**. `updateCallback` so deps với deps lần trước bằng `Object.is`, giống nhau thì trả lại
đúng đối tượng đã lưu trong `memoizedState` và **vứt** hàm vừa tạo ở lần render này. Với `[]` thì
deps không bao giờ khác, nên thứ trả về mãi mãi là hàm của lần render đầu cùng scope nó bắt được.
Chỗ hay hiểu ngược: hàm mới **vẫn được tạo** ở mỗi render, chỉ là bị bỏ đi — đó là phần chi phí
`useCallback` luôn phải trả. Và vì `save` ổn định, effect deps `[save]` cũng không bao giờ chạy
lại: listener `keydown` gắn đúng một lần, trỏ vào hàm của lần render đầu.

Con số 4.102 chứ không phải 0 là vì `useState(initialContent)`. Nhờ thế lỗi đi qua được mọi phép
kiểm "có lưu được không" — nội dung *có* được lưu, chỉ là bản cũ — và không exception nào vì chuỗi
cũ vẫn hợp lệ, server trả 200.

### Cách chứng minh

**1. Đọc Payload, đừng đọc status.** Network panel → lọc **Fetch/XHR** → gõ thêm vài đoạn → Cmd+S
→ chọn `POST /api/drafts/94` → tab **Payload**, so độ dài `content` ở đó với
`document.querySelector('textarea').value.length` gõ trong Console. Ngắn hơn và đúng bằng số ký tự
lúc mở tài liệu → client gửi giá trị bị đóng băng; bằng giá trị hiện tại mà bản lưu vẫn sai → lỗi ở
server. Làm bước này đầu tiên: nó tách "client gửi sai" khỏi "server lưu sai".

**2. Chỉ ra lần render nào bị đóng băng.** Hai dòng log, một ở thân component, một trong `save`:

```tsx
console.log('render, content dài', content.length);
const save = useCallback(() => {
  console.log('save thấy content dài', content.length);
  return api.saveDraft(docId, content);
}, []);
```

Gõ thêm rồi bấm Cmd+S: Console ra một loạt `render, content dài …` tăng dần tới 5630, dòng cuối là
`save thấy content dài 4102`. Hàm chạy **bây giờ** mà đọc giá trị của lần render **đầu tiên** —
bằng chứng trực tiếp. In ra 5630 thì closure không cũ, đi tìm chỗ khác.

**3. Lớp đóng băng thứ hai.** So **danh tính** hàm listener, đừng đếm số listener: effect có
cleanup gỡ bản cũ nên số đếm là 1 dù effect chạy lại hay không. Trong Console:

```js
window.__l = getEventListeners(window).keydown[0].listener;
// gõ thêm 50 ký tự vào ô soạn thảo, rồi:
getEventListeners(window).keydown[0].listener === window.__l;
```

`true` → effect chưa từng chạy lại, listener vẫn đúng là hàm của lần render đầu. `false` → effect
có chạy lại, tầng này không phải chỗ giá trị bị đóng băng. Nếu thư viện khác cũng nghe `keydown`
trên `window` thì bung mảng ra, chọn đúng entry có thân hàm là `onKey` thay vì lấy phần tử `[0]`.

### Cách sửa

**Khai đủ deps** — `useCallback(() => api.saveDraft(docId, content), [docId, content])` — là cách
đúng và ngắn nhất. Hệ quả: `save` đổi tham chiếu mỗi ký tự nên effect gỡ và gắn lại listener mỗi
ký tự — đó là dấu hiệu nên đi tiếp.

**Giữ bản mới nhất trong một ô nhớ.** `save` vẫn ổn định nhưng đọc ô nhớ thay vì biến đóng băng:

```tsx
const contentRef = useRef(content);
useEffect(() => { contentRef.current = content; });
const save = useCallback(() => api.saveDraft(docId, contentRef.current), [docId]);
```

Đây là khuôn chuẩn cho hàm gắn vào hệ thống bên ngoài và sống lâu hơn một lần render. React 19.2
thêm `useEffectEvent` cho đúng khuôn này — luôn đọc `props`/state mới nhất mà không phải dependency
của effect — nhưng nó chỉ được gọi từ trong effect, nên nút "Lưu" bấm từ `onClick` vẫn phải dùng
một trong hai cách trên.

### Vì sao cách sửa hiển nhiên lại sai

**Dùng dạng hàm của setter để "đọc state mới nhất":**
`setContent((latest) => { api.saveDraft(docId, latest); return latest; })`.

Chạy đúng ngay lần thử đầu nên rất dễ được giữ lại. Nhưng updater phải thuần vì React được phép gọi
nó nhiều lần — `<StrictMode>` ở dev gọi hai lần là đủ ra hai request — nên đặt `fetch` trong đó là
tự tạo lỗi gửi trùng. Dạng hàm giải bài "tính state mới từ state cũ", không giải bài "đọc state cho
tác dụng phụ".

**Nhồi mọi thứ vào deps rồi coi như xong.** Đúng về tính đúng đắn, nhưng `useCallback` lúc này
không còn ổn định gì: hàm mới mỗi ký tự, vẫn tốn cấp phát và một vòng so deps mỗi render, và kéo
theo mọi thứ nhận nó làm dep chạy lại. Câu hỏi đúng không phải "deps nào" mà "`useCallback` này còn
lý do tồn tại không". `save` không phải prop của component bọc `memo` thì bỏ hẳn `useCallback`,
rồi xử lý riêng chuyện effect gắn lại listener bằng ô nhớ ở trên.

**Để nguyên dòng `eslint-disable`.** Đây là đường lỗi này vào codebase. Dòng disable gần như luôn
được thêm vì "khai đủ deps thì effect chạy quá nhiều"; triệu chứng có thật, nhưng nó nói rằng
effect đang trộn phần phản ứng theo dữ liệu với phần không phản ứng — tắt rule là chọn lấy dữ liệu
sai thay vì tách hai phần đó ra.

### Đánh đổi

- Khuôn ô nhớ đánh đổi tính tường minh: đọc code không thấy `save` phụ thuộc `content`, nên người
  sau dễ quên cập nhật ref khi thêm giá trị mới — và nó cố ý đứng ngoài luồng dữ liệu của React nên
  không rule lint nào kiểm giúp.
- Chi phí gắn lại listener mỗi ký tự không đáng kể với một listener trên `window`, nhưng đáng kể
  với một `IntersectionObserver` quan sát 200 node.

### Câu đào sâu

- "Đổi `useCallback(fn, [])` thành hàm thường khai trong thân component thì lỗi còn không?" Chỗ
  hay gãy: trả lời "còn, vì vẫn là closure". Hết — hàm thường tạo lại mỗi render nên đọc `content`
  mới nhất; đổi lại effect `[save]` chạy lại mỗi render. Lỗi chuyển từ "dữ liệu sai" sang "công
  thừa": hai đánh đổi khác nhau, không phải một đúng một sai.
- "Một `setInterval` đăng ký một lần luôn thấy `count` bằng 0 — cùng lỗi này hay lỗi khác?" Chỗ
  hay gãy: coi đó là tật riêng của `setInterval`. Cùng một cơ chế — callback đăng ký một lần đóng
  gói scope của lần render tạo ra nó — và nhận ra hai triệu chứng khác hẳn nhau mà cùng gốc là dấu
  hiệu hiểu thật.

### Nối với

- `CDH-01-07` — hàm so sánh tuỳ biến cho `memo` tạo ra đúng lỗi này, chỉ khác là có chủ đích.
- `CDH-01-05` — cùng mảng deps, hai hướng ngược nhau: thừa dep gây vòng lặp, thiếu dep gây dữ
  liệu cũ.
- `CDH-01-01` — bẫy "bỏ hàm khỏi deps cho `useMemo` trúng cache" ở đó dẫn thẳng tới lỗi này.
- `CDH-02-09` — cùng khuôn "đăng ký một lần, bắt dữ liệu lúc đăng ký", nhưng hậu quả đo bằng MB
  chứ không phải bằng payload sai, và phải so Shallow Size với Retained Size mới thấy.
- `CDH-02-01` — cùng object `Context` của V8: ở đó closure không giữ giá trị cũ mà giữ nguyên một
  cây DOM đã gỡ.
- `CDH-03-11` — cùng hình dạng "gửi đi trạng thái lúc mở tài liệu", hai nguyên nhân khác hẳn: ở
  đây closure bắt mất giá trị cũ, ở đó payload đủ trường nhưng không mang phiên bản nào.
- Câu 40 và Câu 6 trong giáo án.

## CDH-01-09: Gõ một ký tự vào ô lọc, Ranked chart đếm 312 component trong một commit

### Tình huống

Trang "Hợp đồng" của tool nội bộ. Ô lọc theo tên nằm ở đầu trang, state giữ ở component gốc của
route:

```tsx
function ContractsPage() {
  const { data: contracts } = useContracts();      // giữ nguyên tham chiếu khi chưa refetch
  const [filter, setFilter] = useState('');
  const visible = contracts.filter((c) => c.name.includes(filter));

  return (
    <>
      <FilterBar value={filter} onChange={setFilter} />
      <SummaryChart contracts={contracts} />
      <ContractTable rows={visible} />
      <SideNotes />
    </>
  );
}
```

Gõ 7 ký tự: Profiler ghi 7 commit, mỗi commit 180ms. Ranked chart của một commit liệt kê **312
component**: 128 thuộc cây `SummaryChart` — biểu đồ doanh thu theo tháng, không đọc `filter`, dữ
liệu không đổi suốt thao tác — và 2 nữa là `SideNotes`. Track **Interactions** của Performance
panel cho mỗi lần gõ một thanh 210ms, trên ngưỡng 200ms của INP "tốt".

### Câu hỏi

Ba trong bốn nhánh con không đọc `filter`, vì sao chúng vẫn render? Truy tới điều kiện React dùng
để bỏ qua một cây con, rồi nói rõ vì sao khuôn nhận `children` thoả được điều kiện đó còn viết
`<SummaryChart />` thẳng trong thân hàm thì không.

### Thực sự đang xảy ra gì

`setFilter` đánh lane cập nhật lên fiber `ContractsPage`, React đi xuống tới đó và chạy lại thân
hàm. Chỗ quyết định nằm ở `beginWork` của **từng con**. React so `current.memoizedProps` với
`workInProgress.pendingProps` bằng `!==` — so **tham chiếu của object `props`**, không so từng khoá.
Bằng nhau, fiber không có lane nào và `childLanes` rỗng thì `bailoutOnAlreadyFinishedWork` trả
`null` và React bỏ qua trọn cây con. Khác nhau thì `didReceiveUpdate` bật và thân hàm của con chạy.

Mỗi lời gọi `jsx()` trong thân `ContractsPage` tạo một element mới kèm một object `props` mới. Sau
khi `ContractsPage` chạy lại, cả bốn con đều có `pendingProps` khác `memoizedProps` — kể cả
`SideNotes` không nhận prop nào, vì `{}` vẫn là hai object khác nhau. Không con nào bailout được,
mỗi con lại tạo element mới cho cháu, tầng dưới lặp lại tới lá. 312 là chính `ContractsPage` cộng
toàn bộ cây dưới nó; 180ms gần như toàn bộ là 312 lượt chạy thân hàm và tạo element, phần ghi vào
DOM nhỏ vì diff kết luận hầu hết node không đổi.

`memo` tồn tại để chen một phép `shallowEqual` vào trước điều kiện đó. Nhưng khuôn `children`
không cần `memo` mà vẫn bailout được, vì nó thoả thẳng vế `oldProps === newProps`: element
`<SummaryChart contracts={contracts} />` do một component **không render lần này** tạo ra rồi
truyền xuống qua prop `children` thì `pendingProps` của nó đúng là object `props` cũ.

### Cách chứng minh

**1. Đếm và khoanh vùng.** Profiler → ghi một lần gõ → chọn một commit → đổi **Flamegraph chart**
sang **Ranked chart**. Danh sách chỉ chứa component đã render: 312 dòng, nhóm `SummaryChart` cộng
lại khoảng 62ms. Chỉ thấy `FilterBar` và `ContractTable` → cây đã bị chặn đúng chỗ, bài này không
xảy ra.

**2. Phân biệt render lan với dữ liệu đổi.** Profiler → ⚙ → mục **Profiler** → bật **Record why
each component rendered while profiling** → ghi lại → chọn `SummaryChart` → mục **Why did this
render?**.

- Chỉ có **"The parent component rendered"**, không dòng nào khác → không prop nào đổi tham chiếu,
  không hook nào đổi; nó render thuần tuý vì cha render. Đây là bằng chứng cần: chặn ở ranh giới
  này sẽ xoá hẳn 128 component khỏi commit.
- **"Props changed: (contracts)"** → hook dữ liệu đang trả mảng mới mỗi lần render. Sửa chỗ đó
  trước; chừng nào còn thế thì cả `memo` lẫn `children` đều vô hiệu.

**3. Nối với thứ người dùng thấy.** Performance panel → Record → gõ 7 ký tự → track
**Interactions**: 7 thanh 210ms, mỗi thanh nằm chồng lên một task dài trên track **Main**. Thanh
dưới 200ms mà vẫn bị kêu trễ thì phần trễ nằm chỗ khác, không phải commit.

### Cách sửa

Hạ `filter` xuống tổ tiên chung gần nhất của **những nơi thật sự dùng nó** — ô nhập và bảng. Nếu
bố cục bắt ô lọc phải ở trên cùng, tách phần giữ state ra và nhận phần còn lại làm `children`:

```tsx
function ContractsPage() {
  const { data: contracts } = useContracts();
  return (
    <FilterShell contracts={contracts}>
      <SummaryChart contracts={contracts} />
      <SideNotes />
    </FilterShell>
  );
}

function FilterShell({ contracts, children }) {
  const [filter, setFilter] = useState('');
  return (
    <>
      <FilterBar value={filter} onChange={setFilter} />
      <ContractTable rows={contracts.filter((c) => c.name.includes(filter))} />
      {children}
    </>
  );
}
```

`setFilter` giờ chỉ render lại `FilterShell`. `ContractsPage` không chạy, nên hai element trong
`children` vẫn đúng là hai đối tượng cũ: `oldProps === newProps`, React bỏ qua cả hai cây con.
Ranked chart tụt từ 312 xuống 182 — mất 128 của `SummaryChart` và 2 của `SideNotes`, còn
`FilterShell` thế đúng chỗ `ContractsPage` trong danh sách — mà không thêm `memo` nào.

### Vì sao cách sửa hiển nhiên lại sai

**Bọc `memo` cho bốn con thay vì hạ state.** Nó có tác dụng thật — `SummaryChart` và `SideNotes`
biến khỏi commit — nên rất dễ dừng ở đây. Hai vấn đề. Một, nó bảo vệ đúng những con rẻ: `rows` là
mảng mới mỗi lần lọc nên `shallowEqual` hỏng ở đúng `ContractTable`, con đắt nhất; 180ms xuống
118ms rồi dừng. Hai, nó là điều kiện ngầm trên mọi prop và không có gì canh giữ: ngày ai đó thêm
`onExport={() => exportCsv(visible)}` vào `<SummaryChart>`, 128 component quay lại commit, không
test nào đỏ.

**Tách `FilterBar` thành component riêng nhưng vẫn để `useState` ở `ContractsPage`.** Nước đi nửa
vời hay gặp nhất, vì "tách component" nghe đúng như việc cần làm. Ranked chart không đổi một dòng:
phạm vi render do chỗ đặt `useState` quyết định, không phải chỗ đặt JSX.

**Debounce `setFilter` 300ms.** Profiler đẹp ngay, 7 commit còn 1. Nhưng `<input value={filter}>`
là ô nhập controlled, mà `filter` giờ đi sau người dùng 300ms. Chừng nào không có gì khác render
thì DOM giữ nguyên chữ đã gõ; nhưng một lần render khác chen vào cửa sổ 300ms đó — query
refetch, widget cạnh bên cập nhật — là React ghi lại `node.value` theo prop `value` đang cũ và
nuốt mất mấy ký tự. Lỗi mất chữ không tái hiện đều, gây ra bởi một dòng trông vô hại. Công cụ đúng
cho ý định này là `useDeferredValue`.

### Đánh đổi

- Hạ state xuống làm nó khó với tới từ ngoài: nút "Xoá bộ lọc" ở thanh công cụ trên cùng không đọc
  được `filter` nữa — hoặc nâng lại, hoặc đưa giá trị lọc lên URL.
- Khuôn `children` chỉ đứng vững chừng nào component bọc không tự dựng lại `children`. Một dòng
  `React.cloneElement(children, …)` là hết tác dụng, mà không lint nào cảnh báo.
- Sửa xong thì `ContractTable` vẫn render mỗi ký tự — đó là phần việc thật, và là bài đo tiếp theo.

### Câu đào sâu

- "Vì sao `{children}` bailout được còn `<SummaryChart />` viết thẳng thì không, khi cả hai đều
  là prop?" Chỗ hay gãy: trả lời "vì `children` đặc biệt". Khác ở chỗ **ai tạo ra element**: cái
  trong `children` do một component không render lần này tạo ra, nên React thấy đúng object `props`
  cũ và bỏ qua cả cây con.
- "`useDeferredValue` khác debounce chỗ nào?" Chỗ hay gãy: coi hai cái là một. Debounce hoãn việc
  **đặt** state nên ô nhập trễ theo; `useDeferredValue` đặt state ngay và chỉ render bản cũ của
  phần đắt ở lane thấp, mà lane đó bị ngắt được khi người dùng gõ tiếp.

### Nối với

- `CDH-01-07` — cùng ranh giới bailout, ở đó `memo` bọc đúng chỗ nhưng bị một prop hàm vô hiệu.
- `CDH-01-01` — cũng dựa vào `children` để bailout, ở đó phục vụ việc chặn render từ Provider.
- Câu 28 và Câu 82 trong giáo án.

## CDH-01-10: Nâng lên React 18 xong, khung chat cuộn thiếu đúng 64px sau mỗi tin nhắn

### Tình huống

App hỗ trợ khách hàng. PR "nâng React 17 lên 18" đổi `ReactDOM.render` sang `createRoot`, không
sửa dòng nào trong màn hình chat.

```tsx
async function onSend(text) {
  const saved = await api.send(text);
  setMessages((m) => [...m, saved]);
  setDraft('');
  const el = listRef.current;
  el.scrollTop = el.scrollHeight;     // cuộn xuống tin mới nhất
}
```

Từ hôm merge, gửi tin xong khung chat dừng cách đáy đúng **64px** — bằng chiều cao một dòng tin —
nên tin vừa gửi bị khuất. Lặp lại 100% số lần thử, cả dev lẫn production; nút "Cuộn xuống cuối"
bấm tay vẫn đúng. Profiler ghi một lần gửi: trước PR **2 commit**, sau PR **1 commit**.

### Câu hỏi

Không dòng nào trong file này bị sửa, vì sao hành vi đổi? Nói rõ `setState` dựa vào cái gì để
quyết định render ngay hay render sau, và vì sao con số thiếu đúng bằng một dòng.

### Thực sự đang xảy ra gì

`setState` không render. Nó ghi một `update` vào hàng đợi của hook rồi gọi `scheduleUpdateOnFiber`.
Việc render xảy ra **khi nào** do lane của cập nhật và ngữ cảnh lúc gọi quyết định.

**React 17, root cũ.** React chỉ bọc `batchedUpdates` quanh bộ điều phối sự kiện tổng hợp của
chính nó. Phần hàm chạy sau `await` nằm ngoài vùng bọc đó, nên cập nhật vào `SyncLane` và cuối
`scheduleUpdateOnFiber` React flush thẳng hàng đợi đồng bộ: render và commit xong **trước khi**
`setMessages` trả về. Hai lời gọi liên tiếp là hai commit — con số 2 trên Profiler — và tới dòng
`el.scrollHeight` thì DOM đã có dòng tin mới.

**React 18, `createRoot`.** Gom cập nhật không còn phụ thuộc "đang trong event handler hay không".
Cập nhật phát sinh ngoài sự kiện nhận `DefaultLane`, và `ensureRootIsScheduled` đăng ký một task
với Scheduler thay vì flush ngay. Scheduler chạy task đó ở lượt sau của vòng lặp sự kiện, qua
`MessageChannel`. Nên phần còn lại của hàm async chạy hết trước khi React chạm vào DOM, hai
`setState` gom vào một commit, và `el.scrollHeight` đọc DOM của lần commit **trước** — 41 dòng
thay vì 42. Thiếu đúng một chiều cao dòng, mọi lần, không phụ thuộc máy hay mạng: đây không phải
điều kiện đua.

Chi tiết quyết định cách sửa: đoạn code này **vốn đã sai từ trước**. Ngay trên React 17, nếu hai
`setState` đó nằm trong một `onClick` đồng bộ thì chúng đã được gom và dòng đọc DOM ngay sau vẫn
đọc bản cũ. Cái mất khi nâng cấp không phải một bảo đảm, mà là một sự tình cờ: nhánh `await` khi
đó lọt ra ngoài vùng gom.

### Cách chứng minh

**1. Đếm commit để biết root đang chạy chế độ nào.** Profiler → ghi một lần gửi tin. **2 commit**
→ cập nhật đang flush đồng bộ từng cái, tức root cũ. **1 commit** → `createRoot` và gom tự động.
Phép kiểm này đúng với chính đoạn code trên vì có đúng hai `setState` liên tiếp và cả hai đổi giá
trị thật: `draft` đang là chuỗi người dùng vừa gõ nên không rơi vào đường tắt bỏ qua của
`dispatchSetState`.

**2. In đúng thứ đang bị đọc sai.** Hai dòng log, một trong handler, một sau khi commit xong:

```tsx
setDraft('');
console.log('ngay sau setState:', listRef.current.children.length, listRef.current.scrollHeight);
// và trong thân component:
useEffect(() => {
  console.log('sau commit:', listRef.current.children.length, listRef.current.scrollHeight);
}, [messages]);
```

`ngay sau setState: 41 2624` rồi `sau commit: 42 2688` → handler đang đo một DOM thiếu một dòng, và
hiệu 64 khớp đúng khoảng cuộn thiếu. Hai dòng in ra cùng số → React đã commit trước dòng đó, nguyên
nhân nằm chỗ khác.

**3. Tách "bất đồng bộ" khỏi "gom cập nhật".** Vẫn trên React 18, chép hai `setState` và dòng đọc
DOM vào một `onClick` đồng bộ, bỏ `await`. Vẫn in `41` → vấn đề không phải `await`, mà là
`setState` chưa bao giờ hứa cập nhật DOM trước dòng tiếp theo. Bước này quyết định cách sửa: đổ
cho `await` thì bản sửa sẽ là chờ một nhịp, và đó là bẫy ở dưới.

### Cách sửa

Đọc DOM ở chỗ React bảo đảm đã commit xong, tức trong effect:

```tsx
useLayoutEffect(() => {
  const el = listRef.current;
  el.scrollTop = el.scrollHeight;
}, [messages]);
```

`useLayoutEffect` chứ không phải `useEffect`, vì việc cuộn phải xong trước khi trình duyệt vẽ; đặt
vào `useEffect` thì có một khung hình danh sách đứng ở vị trí cũ rồi nhảy.

Khi thật sự phải đọc DOM ngay trong handler — ví dụ cần cả chiều cao trước và sau để tính quãng
dịch — thì `flushSync`, và chỉ bọc đúng cập nhật liên quan:

```tsx
flushSync(() => setMessages((m) => [...m, saved]));
listRef.current.scrollTop = listRef.current.scrollHeight;
setDraft('');
```

`setDraft` để ngoài: nó không tham gia phép đo, không có lý do trả thêm một commit cho nó.

### Vì sao cách sửa hiển nhiên lại sai

**Rải `flushSync` quanh mọi `setState`.** Ba chỗ hỏng. Một, nó tiêu đúng phần vừa tiết kiệm: bọc
riêng từng cập nhật là quay lại 2 commit, đúng hành vi React 17 mà bản nâng cấp vừa bỏ. Hai, cập
nhật bên trong `flushSync` chạy ở `SyncLane` và không bị ngắt, nên một `flushSync` đặt trong
handler cuộn hoặc `mousemove` là một lần render chặn luồng chính cho mỗi sự kiện. Ba, và đây là
chỗ im lặng nhất: gọi `flushSync` trong lúc React đang render hoặc đang commit — kể cả từ trong
một `useEffect` hay `useLayoutEffect` — thì React chạy hàm truyền vào rồi **bỏ qua phần flush**, vì
flush lồng trong chính vòng render là không hợp lệ. Dòng đọc DOM ngay sau vẫn đọc bản cũ và không
exception nào ném ra. Có một dấu hiệu, nhưng chỉ nửa vời: bản dev in một `console.error` chứa
`flushSync was called from inside a lifecycle method`, nhưng nhánh kiểm đó không có trong bản
production, nên trên production bản vá này đi qua hoàn toàn im lặng. Diff thì trông như đã sửa.

**Quay lại `ReactDOM.render` để giữ hành vi cũ.** Nó khôi phục đúng triệu chứng nên rất dễ được
chọn khi deadline gần. Cái giá: root cũ tắt toàn bộ phần React 18 thêm vào — `useTransition`,
`useDeferredValue`, Suspense khi SSR streaming — và React 19 đã gỡ hẳn `ReactDOM.render`. Quan
trọng hơn, nó chỉ vá nhánh `await`: cùng đoạn code đặt trong một `onClick` đồng bộ vẫn đọc DOM cũ
trên root cũ, vì gom cập nhật trong event handler có từ rất lâu trước React 18.

**Chờ một nhịp trước khi đọc.** Hai biến thể, và cái tệ hơn lại là cái qua được QA.
`await Promise.resolve()` rồi đọc thì vẫn `41`, mọi lần: microtask luôn chạy trước macrotask, mà
task của Scheduler đăng ký qua `MessageChannel`. Còn `setTimeout(…, 0)` thì thường kịp, vì task
của Scheduler đã nằm sẵn trong hàng đợi trước khi timer tới hạn. "Thường" mới là vấn đề: nó biến
một lỗi tái hiện 100% thành một lỗi phụ thuộc máy và tải.

### Đánh đổi

- Cuộn trong effect theo `[messages]` sẽ cuộn cả khi tin đến từ người khác, kéo người đang đọc
  tin cũ xuống đáy. Phải thêm điều kiện "chỉ cuộn nếu đang ở gần đáy", mà điều kiện đó lại cần
  một phép đo DOM nữa.
- Phần tốn công nhất của bản nâng cấp là tìm những chỗ đang dựa vào hành vi cũ. Không lint nào bắt
  được "đọc DOM ngay sau `setState`"; phải tự rà các handler có `scrollHeight` hay
  `getBoundingClientRect` đứng sau một lời gọi `setState`.

### Câu đào sâu

- "Trên React 18, hai `setState` trong `onClick`, trong `setTimeout`, trong `.then` — trường hợp
  nào được gom?" Chỗ hay gãy: trả lời "chỉ trong event handler", đó là React 17. Với `createRoot`
  thì cả ba đều gom; thứ đổi không phải `setState` mà là chỗ React quyết định flush.
- "Gom rồi thì `setDraft('')` có bị bỏ không?" Chỗ hay gãy: hiểu gom là bỏ bớt cập nhật. Không —
  mỗi `setState` vẫn vào hàng đợi của hook tương ứng và được áp dụng theo đúng thứ tự gọi lúc
  render; gom chỉ giảm **số lần render**, không gộp giá trị.

### Nối với

- `CDH-01-11` — cùng `useLayoutEffect`: ở đây nó là chỗ đúng, ở đó lời hứa chặn paint của nó
  không còn nghĩa gì.
- `CDH-01-05` — cũng là Scheduler quyết định lúc nào React chạy: ở đó nó nhường luồng chính nên
  tab không đứng hình, ở đây nó hoãn commit nên dòng kế tiếp đọc DOM cũ.
- Câu 30 và Câu 21 trong giáo án.

## CDH-01-11: Gạch chân tab đứng sai chỗ trong 22 khung hình đầu tiên của trang SSR

### Tình huống

Trang danh mục của một site Next.js, thanh tab 5 mục, gạch chân chạy theo tab đang chọn, vị trí
đo bằng DOM:

```tsx
function TabBar({ tabs, active }) {
  const ref = useRef(null);
  const [bar, setBar] = useState({ left: 0, width: 96 });   // đoán tạm theo tab đầu

  useLayoutEffect(() => {
    const el = ref.current.querySelector('[data-active="true"]');
    setBar({ left: el.offsetLeft, width: el.offsetWidth });
  }, [active]);

  return (
    <div ref={ref}>
      {tabs.map((t) => <button key={t.id} data-active={t.id === active}>{t.label}</button>)}
      <span className="underline" style={{ translate: `${bar.left}px`, width: bar.width }} />
    </div>
  );
}
```

Vào thẳng URL `/danh-muc/giay?tab=danh-gia` (tab thứ tư): gạch chân hiện dưới tab **đầu tiên** rồi
nhảy sang tab thứ tư. Quay màn hình 60fps đếm được **22 khung hình** sai vị trí, khoảng 370ms;
throttle CPU 4x thì lên 1,4 giây. Terminal chạy `next dev` in một dòng có
`useLayoutEffect does nothing on the server` kèm tên `TabBar`.

### Câu hỏi

`useLayoutEffect` sinh ra để chạy trước khi trình duyệt vẽ, vì sao nó lại là thứ gây ra 22 khung
hình sai? Lời hứa "chạy trước khi vẽ" tính từ mốc nào, và vì sao đổi sang `useEffect` xoá được
cảnh báo mà không xoá được vết nháy?

### Thực sự đang xảy ra gì

Trên trang này có hai vấn đề riêng, gốc khác nhau, và chúng hay bị gộp làm một.

**Cảnh báo.** HTML không mã hoá được một hàm sẽ chạy sau, nên bộ render phía server bỏ qua
`useLayoutEffect` và in cảnh báo rằng HTML nó trả về sẽ khác giao diện đáng lẽ phải có. Dòng đó do
**server** in, tức nằm ở terminal chạy `next dev`, không ở Console trình duyệt.

**Vết nháy.** `useLayoutEffect` hứa: chạy sau khi React ghi DOM và trước khi trình duyệt vẽ
**commit đó** — mốc là một commit của React, không phải lần vẽ đầu tiên của trang. Trình tự thật:

1. Server trả HTML với `bar = { left: 0, width: 96 }`, tức gạch chân dưới tab đầu.
2. Trình duyệt dựng cây, tính layout, **vẽ**. React chưa tải xong, chưa chạy dòng nào.
3. Bundle tải xong, `hydrateRoot` render và commit. Đến đây `useLayoutEffect` mới chạy, đo
   `offsetLeft` của tab thứ tư, gọi `setBar`; React flush luôn lần render sinh ra từ layout effect
   đó trước khi nhường cho trình duyệt vẽ, nên bước 3 không tự thêm khung hình sai nào.

22 khung hình sai nằm gọn giữa bước 2 và bước 3, tức trước khi React tồn tại trên trang. Không hook
nào rút ngắn được khoảng đó; độ dài của nó do kích thước bundle và thời điểm tải quyết định. Nên
đổi sang `useEffect` chỉ dời phép đo sang sau lần vẽ của commit hydrate: thêm một khung hình vào 22
khung đã có, và xoá cảnh báo vì phép kiểm in nó nằm trong chính `useLayoutEffect` của server.

### Cách chứng minh

**1. Đọc cảnh báo ở đúng chỗ.** Nó do bộ render phía server in ra, nên chỗ chắc chắn thấy là
terminal chạy `next dev`; App Router ở chế độ dev còn dội lỗi phía server sang trình duyệt nên có
thể thấy cả ở đó. Có dòng `useLayoutEffect does nothing on the server` kèm tên component → hook
nằm trong một component được render ở server. Không có dòng nào → component đã là client-only và
vết nháy đến từ chỗ khác.

**2. Đặt vết nháy vào trục thời gian.** Thêm một mốc ngay trong effect để đọc được trên cùng một
timeline:

```tsx
useLayoutEffect(() => {
  /* … đo và setBar … */
  performance.mark('da-do-gach-chan');
}, [active]);
```

Performance panel → Record → reload, không throttle, để số đọc được khớp với 370ms ở mục Tình
huống → đọc track **Timings**: mốc **FCP** ở 640ms, mốc `da-do-gach-chan` ở 1.010ms.

- `da-do-gach-chan` **sau** FCP → khoảng nháy 370ms nằm ngoài tầm với của mọi hook vì nó xảy ra
  trước khi React chạy. Đây là bằng chứng quyết định: nó loại mọi bản sửa dạng đổi hook.
- `da-do-gach-chan` **trước** FCP → hook chạy kịp, phần nháy đến từ chỗ khác, ví dụ phông chữ tải
  muộn làm `offsetWidth` đo lúc đầu bị sai.

**3. Chứng minh đổi hook không đổi được gì.** Đổi sang `useEffect`, dựng lại, đo lại đúng cách
trên: cảnh báo ở terminal biến mất, còn khoảng FCP → `da-do-gach-chan` vẫn 370ms, chỉ dịch thêm
một khung. Hai số đó cạnh nhau là bằng chứng cảnh báo và vết nháy là hai vấn đề khác nhau.

### Cách sửa

**Làm HTML từ server đã đúng.** Tab đang chọn biết được từ URL, nên vị trí gạch chân không cần đo
DOM: render bằng CSS, ví dụ `::after` của chính nút có `data-active="true"`. Không còn phép đo thì
không còn khung hình sai và không còn hook để cảnh báo. Đây là bản sửa duy nhất đưa 22 khung về 0.

**Nếu buộc phải đo** — chiều rộng phụ thuộc phông chữ chưa tải xong chẳng hạn — thì giữ
`useLayoutEffect`, nhưng làm trạng thái trước khi đo **không sai mà chỉ chưa có**: khởi tạo `bar`
bằng `null` và không render `<span className="underline">` khi `bar === null`. Server không render
gạch chân, lần hydrate đầu cũng không, nên không mismatch; người dùng thấy thiếu một chi tiết
trong 370ms thay vì thấy nó sai chỗ.

**`useEffect` là bản sửa đúng cho phần cảnh báo** khi kết quả của effect không quyết định thứ
người dùng nhìn thấy — ví dụ đo kích thước để gửi cho analytics.

### Vì sao cách sửa hiển nhiên lại sai

**`useIsomorphicLayoutEffect`.** Bản vá được chép nhiều nhất:

```tsx
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
```

Trên client `typeof window !== 'undefined'` luôn đúng nên nó chọn `useLayoutEffect` — đúng hook
đang có; trên server thì cả hai đều không chạy. Hành vi không đổi một chút nào và đo lại vẫn đúng
22 khung hình; thứ duy nhất đổi là phép kiểm in cảnh báo, vốn nằm trong `useLayoutEffect` của bộ
render server, giờ không còn được gọi tới. Không lint nào bắt, không lỗi nào ném ra; đó là lý do
nó qua review.

**Đổi thẳng sang `useEffect` rồi đóng ticket.** Ngoài việc không đụng tới 22 khung hình, nó còn
tạo một lỗi mới ở nhánh không liên quan gì tới SSR: điều hướng phía client từ `/danh-muc/ao` sang
`/danh-muc/giay`. Ở nhánh đó không có HTML nào từ server và `useLayoutEffect` đang làm đúng việc
của nó — đo và đặt gạch chân xong trước khung hình đầu tiên. Đổi sang `useEffect` là thêm một
khung gạch chân đứng ở chỗ cũ, mỗi lần đổi trang.

**Chặn render tới khi đã mount** — `useEffect(() => setMounted(true), [])` rồi
`if (!mounted) return null`. Mismatch hết, gạch chân sai cũng hết — vì `mounted` là `false` ở cả
server, nên HTML trả về không còn thanh tab nào. Nó chỉ xuất hiện sau khi hydrate xong, đẩy nội
dung bên dưới xuống 48px đúng vào lúc người dùng có thể đang đọc. Kiểm ngay được: Cmd+Shift+P →
"Show Rendering" → bật **Layout Shift Regions**, vùng xanh nháy đúng chỗ đó. Đổi một lỗi thẩm mỹ
lấy một lần dịch layout, mà dịch layout thì tính vào CLS còn nháy gạch chân thì không.

### Đánh đổi

- Bản CSS thuần ràng buộc bố cục: gạch chân thành con của từng nút nên hiệu ứng trượt ngang giữa
  hai tab phải làm bằng cách khác, hoặc bỏ.
- Ẩn cho tới khi đo xong đổi "sai" lấy "thiếu" — tốt hơn cho người dùng, nhưng nếu phần bị ẩn là
  phần tử LCP thì LCP xấu đi.
- Không cách nào ở đây rút ngắn khoảng FCP → hydrate; thứ rút ngắn nó là kích thước bundle và
  thời điểm tải.

### Câu đào sâu

- "`useIsomorphicLayoutEffect` có vi phạm quy tắc hook không?" Chỗ hay gãy: trả lời "có, số hook
  khác nhau giữa server và client". Không — trên client cả hai hook đều cấp đúng một ô qua
  `mountWorkInProgressHook`, chỉ khác cờ effect đặt lên fiber; trên server thì không cái nào cấp ô,
  vì `useEffect` là `noop` còn `useLayoutEffect` chỉ in cảnh báo. Số ô bằng nhau trong mỗi môi
  trường, không gì ném ra. Nó chỉ tắt một cảnh báo.
- "`setState` gọi trong `useLayoutEffect` có thêm một khung hình không?" Chỗ hay gãy: trả lời
  "có, đó là một render nữa". Không — React flush đồng bộ phần render sinh ra từ layout effect
  trước khi nhường cho trình duyệt vẽ, nên hai commit rơi vào cùng một khung; gọi trong `useEffect`
  thì mới thêm một khung.

### Nối với

- `CDH-01-10` — cùng hook, dùng đúng chỗ: ở đó `useLayoutEffect` chính là bản sửa.
- `CDH-01-04` — cùng kiểu "hai môi trường chạy khác nhau": ở đó là dev với production, ở đây là
  server với client.
- Câu 39 và Câu 65 trong giáo án.

## CDH-01-12: Đổi khoảng thời gian ở một widget, cả 7 widget biến mất trong 900ms

### Tình huống

Bảng điều khiển vận hành, 7 widget, mỗi widget tự tải dữ liệu bằng `useSuspenseQuery` của TanStack
Query v5. Toàn trang nằm dưới một boundary duy nhất:

```tsx
<Suspense fallback={<PageSkeleton />}>
  <DashboardGrid />       {/* 7 widget */}
</Suspense>
```

Widget "Doanh thu" có ô chọn khoảng thời gian:

```tsx
const { data } = useSuspenseQuery({
  queryKey: ['doanh-thu', range],
  queryFn: () => fetchRevenue(range),
});
```

Đổi `range` từ `7d` sang `30d`: cả 7 widget biến mất, khung xương toàn trang hiện **900ms** rồi
trang dựng lại từ đầu. Network panel trong khoảng đó có đúng **1 request**. Sáu widget kia không
refetch gì.

### Câu hỏi

Một widget chờ dữ liệu, vì sao sáu widget đang có đủ dữ liệu cũng biến mất? Nói rõ React chọn
boundary nào và nó làm gì với cây bên dưới, rồi giải thích vì sao đặt boundary hẹp lại không đủ để
sửa triệu chứng này.

### Thực sự đang xảy ra gì

`range` đổi làm `queryKey` đổi. Chưa có cache cho khoá mới nên `useSuspenseQuery` suspend: trong
lúc render nó ném ra một promise chưa resolve.

React bắt ở `throwException`, đi ngược chuỗi `return` của fiber để tìm fiber `SuspenseComponent`
**gần nhất**, đánh cờ lên nó rồi bỏ dở cây con. Khi hoàn thành boundary đó, React render nhánh
`fallback` thay cho nhánh children. Nhánh children không bị xoá: nó nằm dưới một fiber `Offscreen`
chuyển sang chế độ ẩn — React đặt `display: none` lên các node DOM ở tầng trên cùng của cây và chạy
cleanup của mọi layout effect bên dưới, còn state thì giữ nguyên.

Hai điểm quyết định. Một, đơn vị nhỏ nhất React biết là **boundary**, không phải component đang
chờ: `Offscreen` bọc trọn nhánh children nên ẩn là ẩn hết, mà ở đây boundary gần nhất phía trên
widget Doanh thu cũng chính là boundary bọc cả trang.

Hai, cùng một hành vi đúng cho lần tải đầu và sai cho lần cập nhật. Lần đầu chưa có gì trên màn
hình, fallback là thứ duy nhất hiện được; lần này cây cũ đang hiển thị và vẫn dùng được, vứt đi để
hiện khung xương là đi lùi. React phân biệt hai trường hợp bằng lane của cập nhật đã gây ra việc
suspend: lane transition thì giữ cây cũ trên màn hình và chờ, lane gấp thì chuyển boundary sang
fallback. `onChange` của ô chọn là sự kiện rời rạc nên mặc định rơi vào vế thứ hai.

### Cách chứng minh

**1. Ẩn hay unmount.** Elements panel → chọn node bọc một widget **khác** (ví dụ "Tồn kho") → đổi
khoảng thời gian ở widget Doanh thu → nhìn cây DOM.

- Node vẫn còn, và một node tổ tiên của nó vừa nhận thêm `style="display: none !important"` → React ẩn cả cây
  dưới boundary. Xác nhận thêm: gõ vào ô lọc của widget Tồn kho trước khi đổi khoảng thời gian,
  chữ vẫn còn nguyên sau khi fallback tắt — state được giữ, đúng với việc ẩn chứ không phải unmount.
- Node biến mất khỏi cây DOM → không phải Suspense: cây đang bị unmount thật, đi tìm chỗ đổi `key`
  hoặc render có điều kiện ở cha.

**2. Tìm boundary đang bắt.** Components panel → chọn `RevenueWidget` → lần ngược lên tổ tiên tới
`Suspense` **đầu tiên** gặp được. Đó là boundary sẽ bắt, và chỉ mình nó — boundary bao ngoài không
tham gia. Thấy `Suspense` đó nằm ngay trên widget mà cả trang vẫn biến mất thì nguyên nhân khác,
xem tiếp bước 3.

**3. Đếm request để tách "boundary rộng" khỏi "cả bảy cùng tải lại".** Network panel → lọc
**Fetch/XHR** → xoá log → đổi khoảng thời gian.

- **1 request**, cột **Time** khoảng 900ms khớp đúng khoảng khung xương → một widget chờ, bảy
  widget chịu. Đây là bài này.
- **7 request** → cả bảy suspend thật, ví dụ chúng dùng chung một phần `queryKey` vừa đổi. Thu hẹp
  boundary sẽ không giúp gì; phải sửa chỗ làm cả bảy cùng tải lại trước.

### Cách sửa

Hai việc khác nhau, thường làm cả hai.

**Boundary sát từng vùng** quyết định *ai* chịu ảnh hưởng khi thật sự phải hiện fallback — tức lần
tải đầu. Mỗi widget một `Suspense` với khung xương đúng kích thước của chính nó:

```tsx
{widgets.map((w) => (
  <Suspense key={w.id} fallback={<WidgetSkeleton height={w.height} />}>
    <Widget id={w.id} />
  </Suspense>
))}
```

**`useTransition`** quyết định *có* hiện fallback hay không khi cây đã có nội dung:

```tsx
const [isPending, startTransition] = useTransition();
const onChange = (e) => startTransition(() => setRange(e.target.value));   // gắn vào <select>
```

Cập nhật vào lane transition nên React giữ nguyên nội dung cũ và chờ. Không widget nào biến mất,
kể cả widget Doanh thu: nó tiếp tục hiện số của `7d` cho tới khi số của `30d` sẵn sàng. `isPending`
dùng để làm mờ vùng đó hoặc hiện một chỉ báo nhỏ.

### Vì sao cách sửa hiển nhiên lại sai

**Chia boundary tới từng thẻ, từng dòng.** Phản xạ đầu tiên sau khi hiểu cơ chế, và nó hỏng ở cả
hai đầu. Với lần tải đầu: bảy khung xương sáng lên rồi tắt lệch nhau trong 900ms, mỗi cái đổi chiều
cao khi nội dung thật vào chỗ, nên một lần dịch layout thành bảy — bật **Layout Shift Regions**
trong drawer Rendering (Cmd+Shift+P → "Show Rendering") là thấy vùng xanh nháy bảy lần thay vì một.
Với chính triệu chứng đang sửa: nó **không** giải được. Boundary hẹp vẫn là boundary; widget Doanh
thu vẫn rơi vào fallback của chính nó và người dùng vẫn mất đúng cái biểu đồ đang xem. Chỉ
`startTransition` mới giữ được nó.

**Bọc `startTransition` quanh mọi `setState` cho mượt.** Cập nhật trong transition chạy ở lane
thấp và bị ngắt được, nên đặt giá trị của ô nhập controlled vào đó là ô nhập trễ theo người gõ:
phần người dùng đang điều khiển phải ở cập nhật gấp, chỉ phần dẫn xuất đắt mới vào transition. Bỏ
qua `isPending` thì người dùng đổi bộ lọc và màn hình **không đổi gì** trong 900ms rồi số mới nhảy
vào — trông như trang bị đơ, và không ai báo lỗi. Thêm một chỗ hay sai:
`startTransition(async () => { await load(); setRange(v); })` trên React 18 không có tác dụng, vì
chỉ phần chạy đồng bộ trong callback mới được đánh lane transition; `setRange` sau `await` rơi lại
vào lane mặc định và fallback hiện y như cũ.

**Tăng `staleTime` hoặc tắt refetch cho hết nháy.** Triệu chứng biến mất vì không còn lần tải nào,
nên nó rất hay được chọn. Nhưng lần đầu vào trang, lần đổi bộ lọc thật sự, và lần
`invalidateQueries` sau khi ghi dữ liệu vẫn làm cả bảy widget biến mất y hệt. Đổi một lỗi nhìn thấy
lấy dữ liệu cũ hơn, và giấu nó khỏi QA.

### Đánh đổi

- Boundary hẹp cần khung xương riêng cho từng vùng, đúng kích thước nội dung thật; nếu không thì
  thu hẹp boundary chỉ đổi một lần dịch layout lấy bảy.
- Giữ nội dung cũ nghĩa là người dùng nhìn số liệu **cũ** trong 900ms trong khi ô lọc đã hiện giá
  trị mới — với bảng điều khiển vận hành thì đó có thể là sai lệch không chấp nhận được.
- Một boundary rộng có cái lợi thật ở lần tải đầu: cả trang hiện cùng lúc thay vì bảy mảnh vào chỗ
  lệch nhau. Giữ nó cho lần tải đầu, dùng transition cho cập nhật.

### Câu đào sâu

- "Vì sao lần tải đầu hiện khung xương còn lần đổi bộ lọc trong `startTransition` thì không?" Chỗ
  hay gãy: nghĩ `startTransition` làm nó không suspend nữa. Nó vẫn suspend y hệt, khác ở lane của
  cập nhật gây ra việc đó; và lần tải đầu thì bọc transition cũng vô ích vì không có cây cũ để giữ.
- "Widget nằm dưới hai `Suspense` lồng nhau thì cái nào bắt?" Chỗ hay gãy: trả lời "cái ngoài" hoặc
  "cả hai". Cái **gần nhất** trên đường về gốc, và chỉ một cái — nên thêm một boundary bên trong là
  đủ để boundary trang không còn bắt nữa, không cần gỡ nó đi.

### Nối với

- `CDH-01-04` — cùng cơ chế ẩn/hiện cả một cây: ở đó là `<Activity>` làm effect chạy lại, ở đây là
  nhánh children của `Suspense` bị `Offscreen` ẩn đi.
- `CDH-01-09` — cùng câu hỏi "một thay đổi lan tới đâu": ở đó phạm vi do chỗ đặt `useState` quyết
  định, ở đây do chỗ đặt boundary.
- Câu 66 và Câu 42 trong giáo án.
