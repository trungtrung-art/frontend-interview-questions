# Mảng 1 — React render và cập nhật

Mười hai chế độ hỏng quanh việc React quyết định render lại cái gì và khi nào.

---

## CDH-01-01: Bọc `Provider` xong, 38 consumer vẫn render lại mỗi 5 giây

### Tình huống

Dashboard nội bộ. `AuthProvider` bọc toàn cây, dưới nó 240 component, 38 trong số đó gọi
`useContext(AuthContext)`. Provider giữ thêm state `lastPing` cho chấm "đang kết nối".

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

Profiler ghi 60 giây: 12 commit cách nhau đúng 5.000ms, mỗi commit 34ms, render lại đúng 38
component, trong khi `user` giữ nguyên một tham chiếu suốt phiên đo. Bật CPU throttling 4x thì
commit lên 140ms và gõ trùng nhịp ping là thấy ký tự hiện trễ.

### Câu hỏi

Vì sao 38 consumer render lại khi `user` không đổi? Truy tới chỗ React quyết định consumer nào
phải cập nhật, rồi nói rõ `useMemo` cho `value` sửa được gì, không sửa được gì.

### Thực sự đang xảy ra gì

`value={{ user, setUser }}` là object literal trong thân hàm render. Mỗi lần Provider render — 12
lần mỗi phút vì `setLastPing` — JavaScript tạo một object mới: ruột y hệt, tham chiếu khác.

React so context value cũ với mới bằng `Object.is`. Khác tham chiếu thì trả `false`, không quan
tâm ruột giống nhau. Khi khác, React gọi `propagateContextChange`: duyệt cây fiber dưới Provider,
tìm mọi fiber có context đó trong danh sách `dependencies` (do `readContext` ghi vào lúc consumer
render), đánh lane cập nhật thẳng lên fiber consumer, rồi cộng lane đó vào `childLanes` của các
fiber cha trên đường về. Cha vẫn bailout được nhưng buộc phải đi xuống tới consumer; consumer thì
không.

Hai chỗ hay bị bỏ sót. Một, việc đánh dấu diễn ra thẳng trên fiber consumer, không đi qua props —
nên `React.memo` bọc consumer không chặn được. Hai, React so cả object value chứ không so từng
field, nên component chỉ đọc `setUser` bị đánh dấu y hệt component đọc `user`.

`children` ở đây là prop, nên khi Provider render vì `lastPing` thì element `children` vẫn cùng
tham chiếu và React bailout được cả nhánh. Tức 38 lần render này đến **chỉ** từ context — đó là lý
do số component render đúng bằng số consumer chứ không bằng 240.

### Cách chứng minh

React DevTools → tab **Profiler** → ⚙ → mục **Profiler** → bật **Record why each component
rendered while profiling**. Ghi qua hai nhịp ping, chọn một consumer trong flamegraph, đọc mục
**Why did this render?** ở panel phải:

- **"Context changed"** mà không kèm "Props changed" → nguyên nhân là context, `useMemo` cho value
  sẽ có tác dụng. Đây là bằng chứng cần.
- **"The parent component rendered"** → cây bị render từ trên xuống, không phải context. `useMemo`
  cho value không đổi được gì, đang sửa nhầm chỗ.

Thanh commit cho con số thứ hai: cứ 5.000ms một commit, và số component render trong commit bằng
đúng số consumer → nguồn phát là Provider, không phải sự kiện người dùng.

### Cách sửa

`useMemo` cho value — `setUser` có tham chiếu ổn định suốt vòng đời component nên không cần vào deps:

```tsx
const value = useMemo(() => ({ user, setUser }), [user]);
```

Provider vẫn render mỗi 5 giây nhưng value giữ nguyên tham chiếu, `Object.is` trả `true`, React bỏ
qua `propagateContextChange`.

Hướng thứ hai: tách `UserContext` (giá trị) khỏi `UserActionsContext` (hàm cập nhật, memo hoá với
deps rỗng). Nút Đăng xuất chỉ cần `setUser` sẽ không render lại khi `user` đổi.

Và đưa `lastPing` ra khỏi `AuthProvider`: nó mới là thứ làm Provider render 12 lần mỗi phút.

### Vì sao cách sửa hiển nhiên lại sai

**`useMemo` với deps chứa hàm tạo inline.** Viết `const login = (email) => ...` trong thân
component rồi `useMemo(() => ({ user, login }), [user, login])`: `login` mới mỗi render nên deps
đổi mỗi render, `useMemo` không bao giờ trúng cache. Diff trông như đã sửa, Profiler vẫn báo
"Context changed" y hệt. Phải `useCallback` cho `login` trước. Cách chữa cháy kế tiếp còn tệ hơn:
bỏ `login` khỏi deps cho `useMemo` trúng — `login` đóng băng ở closure lần render đầu, đổi một lỗi
hiệu năng nhìn thấy được lấy một lỗi dữ liệu cũ im lặng.

**`useMemo` vô nghĩa nếu cây con viết inline trong cùng component.** Nếu `App` vừa giữ state vừa
viết `<Provider value={value}><Dashboard /></Provider>` thì `<Dashboard />` là element mới mỗi lần
`App` render, `Dashboard` render lại bất kể value ổn định hay không — memo hoá value không đổi một
con số nào trên Profiler. Phải nhận `children` làm prop trước.

**Tách context không phải lúc nào cũng lời.** Hai provider, hai hook, hai chỗ phải nhớ; với 3
consumer thì chi phí đọc code lớn hơn 34ms tiết kiệm được. Nó chỉ đáng khi số consumer lớn và
`user` đổi thường xuyên — đúng lúc `useMemo` hết tác dụng vì value đổi thật.

### Đánh đổi

- `useMemo` thêm mảng deps phải bảo trì. Thêm field vào value mà quên deps thì consumer đọc giá
  trị cũ — lỗi im lặng, khó tìm hơn hẳn lỗi render thừa.
- Không sửa gì cũng hợp lệ: 34ms mỗi 5 giây chỉ thành vấn đề nếu rơi trúng lúc người dùng tương
  tác — đo INP trước khi đổi kiến trúc context.

### Câu đào sâu

- "`React.memo` bọc consumer có chặn được render do context không?" Chỗ hay gãy: trả lời "có" vì
  quen nghĩ `memo` chặn mọi render. Không chặn — `readContext` ghi fiber vào danh sách phụ thuộc,
  React đánh lane thẳng lên fiber đó, không qua đường so props mà `memo` kiểm. Hỏi tiếp: vậy `memo`
  còn tác dụng gì? Có, nó chặn phần render đến từ cha.
- "Hạ Provider xuống gần nơi dùng có giảm được ảnh hưởng không?" Chỗ hay gãy: nói "đặt gần nơi
  dùng" như câu thần chú mà không nêu điều kiện — chỉ có tác dụng nếu không consumer nào nằm ngoài
  nhánh mới.

### Nối với

- `CDH-01-03` — cùng gốc: giá trị tạo mới mỗi render làm React kết luận "đã đổi". Ở đó là deps của
  `useEffect`, ở đây là context value.
- `CDH-01-02` — cùng câu hỏi "React dùng gì để quyết định giữ lại hay làm mới": `Object.is` cho
  context value, `key` cộng `type` cho phần tử danh sách.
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
props:

- State checkbox nằm trong `memoizedState` của fiber.
- Chữ người dùng gõ nằm trong thuộc tính `value` của node DOM thật. Vì input không controlled,
  React không viết lại nó — `defaultValue` chỉ được đặt vào node một lần lúc mount.

Tên nhân viên đúng vì nó đọc từ `props.row.name`, mà props được thay mới. Đó là dấu hiệu nhận
dạng: thứ đến từ props thì đúng, thứ nằm trong instance thì lệch, lệch đúng bằng số phần tử đã bị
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

**2. Highlight updates.** ⚙ → **General** → bật **Highlight updates when components render**. Xoá
dòng 2: với `key={index}`, 10 dòng từ vị trí 2 trở xuống đều nháy viền vì props đổi. Đổi sang
`key={row.id}` rồi làm lại: 0 dòng nháy. Chênh lệch 10 với 0 là bằng chứng React ghép cặp theo vị
trí chứ không theo dữ liệu.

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
unmount cả 12 fiber rồi mount 12 fiber mới và tạo lại 12 node DOM. Hậu quả đo được: mọi state
trong dòng về mặc định kể cả khi người dùng chỉ gõ ở ô khác, ô đang nhập mất focus, Highlight
updates nháy toàn bảng sau mỗi ký tự. Nó "hết lệch" chỉ vì không còn giữ gì để mà lệch.
`key={Math.random()}` y hệt.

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
trước rồi chạy effect mới. 8 ký tự là 8 lần deps đổi, 8 lần `fetch` — đúng hành vi của `useEffect`,
không phải lỗi React.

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

**Chứng minh sai thứ tự.** Bật cột **Time** trong Network rồi so thời điểm bắt đầu cộng thời lượng
của hai dòng: `q=ngu` gửi ở t=0 với Time 1.200ms thì kết thúc ở t=1.200, còn `q=nguyen+v` gửi ở
t=700 với Time 180ms thì kết thúc ở t=880. Gửi sớm hơn mà kết thúc muộn hơn là bằng chứng trực
tiếp response về không theo thứ tự gửi. Mạng nội bộ quá nhanh để tái hiện thì bật throttling trong
Network panel (preset chậm, ví dụ `Slow 4G`) hoặc thêm độ trễ ngẫu nhiên ở API giả.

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
- Câu 11 và Câu 12 trong giáo án.
