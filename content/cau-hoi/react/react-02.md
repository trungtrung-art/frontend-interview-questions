---
id: react-02
mang: react
tang: sau
tags: [react, state, key, use-effect, reconciliation]
lien-quan: [react-01, react-11]
cap-nhat: 2026-12-04
---

:::vi
# Chuyển hồ sơ A sang B mà ô bình luận vẫn giữ chữ của A: reset state bằng key thay vì useEffect
## Tình huống
Giả sử trang `ProfilePage` nhận `userId` từ route. Ô bình luận là component `CommentBox` tự giữ chữ đang gõ trong `useState(initialText)`. Để xóa ô khi chuyển hồ sơ, code hiện tại có `useEffect(() => { setDraft('') }, [userId])` trong `ProfilePage`, và `draft` được truyền xuống làm `initialText`. Vậy mà người dùng chuyển từ hồ sơ A sang hồ sơ B vẫn thấy chữ đang gõ cho A trong ô.

Đề bài cho thêm ba ràng buộc production. Một: `CommentBox` autosave bản nháp lên server theo `userId`, có debounce 1 giây {e8}. Hai: product muốn giữ tab người dùng đang chọn trên trang hồ sơ khi chuyển người. Ba: một bản nháp của A bị lưu hoặc gửi dưới hồ sơ B được coi là sự cố quyền riêng tư, không chỉ là lỗi giao diện.
## Câu hỏi
Vì sao effect reset đã chạy mà ô vẫn giữ chữ của A, bạn chứng minh nguyên nhân thế nào, và chọn cách nào giữa đặt `key`, điều chỉnh state trong lúc render và nâng state lên cha, biết rằng không được để chữ của A lọt vào bản nháp của B?
## Sơ đồ
State gắn với vị trí trong cây, không gắn với props {e2}. Không có `key`, `CommentBox` của B vẫn là `CommentBox` của A: repro thấy nó không được mount lại khi chuyển hồ sơ {e4}.

```mermaid
flowchart LR
  subgraph K1["Không có key"]
    P1["ProfilePage userId=A"] --> C1["CommentBox ở vị trí cũ, text = chữ của A"]
    C1 -->|"chuyển sang B"| C2["Vẫn instance đó, React giữ state, text = chữ của A"]
  end
  subgraph K2["key={userId}"]
    P2["ProfilePage userId=A"] --> C3["CommentBox key=A"]
    C3 -->|"chuyển sang B"| C4["CommentBox key=B là component mới, state tạo lại"]
  end
```

Cách sửa hiển nhiên là thêm effect reset trong `CommentBox`. Ô có trống, nhưng commit đầu tiên vẫn mang chữ của A, và autosave chạy đúng ở commit đó {e4}:

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant R as React
  participant E as Effect của CommentBox
  participant S as Server bản nháp
  U->>R: Chuyển sang hồ sơ B
  R->>R: "Render 1: userId=B, text vẫn là chữ của A"
  R->>E: Commit 1, chạy effect
  E->>S: "saveDraft(B, chữ của A)"
  E->>R: "setText('')"
  R->>R: "Render 2: userId=B, text rỗng"
  R->>E: Commit 2
  E->>S: "saveDraft(B, rỗng)"
```
## Cách xử lý
**1. Đo: chứng minh state nằm ở đâu.** Mở React DevTools, tab Components, chọn `CommentBox`: công cụ này cho xem props và state của từng component {e7}. Sau khi chuyển sang B, props đã là `userId = B` nhưng state của hook vẫn chứa chữ của A, nghĩa là đây vẫn là instance cũ. Muốn có con số, bọc `CommentBox` trong `<Profiler>`: React gọi `onRender` mỗi khi component trong cây được đo cập nhật {e6}. Repro đi kèm làm đúng việc này với React 19: với code hiện tại, `CommentBox` không được mount lại, có 2 commit khi chuyển hồ sơ, cả 2 đều có `userId = 2` mà ô vẫn chứa chữ của A, và autosave lưu chữ của A vào bản nháp của người 2 {e4}. Trên production, `<Profiler>` mặc định bị tắt trong bản build production {e6}. Vì vậy hãy đo bằng dữ liệu, và đếm ở server chứ không ở client: mỗi request lưu nháp mang trong body `userId` của hồ sơ lúc người dùng gõ, còn URL chỉ ra hồ sơ đang được lưu. Khi hai giá trị lệch nhau, endpoint từ chối request và ghi một sự kiện có tên cố định (kèm phiên bản client) vào log hoặc công cụ error tracking phía server. Đếm ở server vì đó là chỗ thấy mọi request, kể cả từ bản client cũ hay client có lỗi mà code đếm phía client bỏ sót. Số sự kiện đó cho biết sự cố quyền riêng tư đã suýt xảy ra bao nhiêu lần.

**2. Khoanh vùng.** Effect trong `ProfilePage` có chạy: repro cho thấy `draft` ở cha đã về chuỗi rỗng {e4}. Nhưng chữ không nằm trong `draft` của cha mà nằm trong state của `CommentBox`, và tham số `initialState` của `useState` bị bỏ qua sau lần render đầu {e3}. `CommentBox` vẫn được render ở cùng vị trí trong [[UI tree]], nên React giữ state của nó {e2}. react.dev mô tả đúng chỗ hở này: reset bằng effect thì phải làm ở mọi component có state bên trong `ProfilePage`, và nếu UI bình luận lồng bên trong thì phải xóa cả state bình luận lồng đó {e1}.

**3. Sửa bằng `key` trên đúng cây con cần reset.** Đặt `key={userId}` để React coi hai `CommentBox` có `userId` khác nhau là hai component khác nhau, không dùng chung state; khi key đổi, React tạo lại DOM và reset state của component đó cùng mọi component con {e1}. Đặt key lên `CommentBox` chứ không lên cả trang, vì ràng buộc thứ hai đòi giữ tab.

```jsx
function ProfilePage({ userId }) {
  const [tab, setTab] = useState('posts'); // giữ khi chuyển hồ sơ
  return (
    <>
      <Tabs value={tab} onChange={setTab} />
      <CommentBox key={userId} userId={userId} />
    </>
  );
}
```

Repro so hai chỗ đặt key. Key trên `CommentBox`: 0 commit mang chữ cũ, 0 lần autosave rò, `CommentBox` được mount mới 1 lần, chỉ 1 commit, tab vẫn giữ {e4}. Key trên cả `ProfilePage`: ô cũng trống và không rò, nhưng tab bị reset về mặc định {e4}.

Nếu chỉ một phần state cần reset (ví dụ giữ chế độ soạn thảo người dùng đã chọn), lưu `prevUserId` trong state và điều chỉnh ngay trong lúc render. Lời gọi set state đó phải nằm trong điều kiện kiểu `userId !== prevUserId`, nếu không component render lặp tới khi crash {e3}. React bỏ kết quả của lần render đó và render lại ngay {e3}, trước khi render các component con hay cập nhật DOM {e1}. Repro cho thấy cách này chỉ có 1 commit, không có commit mang chữ cũ, dù hàm `CommentBox` bị gọi 2 lần {e4}.

Nếu product muốn quay lại hồ sơ A thì thấy lại bản nháp, nâng state lên cha và giữ bản nháp theo từng người, cách mà react.dev gọi là phổ biến nhất {e2}. Repro cho thấy quay lại người 1 thì bản nháp còn nguyên {e4}. Muốn bản nháp sống qua cả lần đóng trang thì thêm `localStorage` {e2}. Dù chọn cách nào, react.dev vẫn khuyên đặt key theo người nhận, vì cuộc trò chuyện với hai người là hai thứ khác nhau {e2}.

**Key chỉ sửa state phía client, không chạm tới timer hay request của A.** Repro thêm autosave có debounce 1000 ms với đồng hồ giả {e4}. Nếu hàm debounce được tạo một lần, không hủy timer khi unmount, và URL lưu nháp dựng từ route lúc timer bắn, thì dù có key, timer của A vẫn bắn sau khi đã sang B và gửi chữ của A dưới người 2 đúng 1 lần {e4}. Vì vậy phải chặn thêm ở tầng dữ liệu: request lưu nháp mang `userId` lấy từ closure của đúng instance đã nhận chữ, không đọc route lúc gửi, và server từ chối bản nháp có `userId` trong body khác hồ sơ trong URL. Có thể hủy request đang bay bằng `AbortController` trong cleanup để client không xử lý response của hồ sơ cũ. Nhưng `abort()` hủy một thao tác bất đồng bộ trước khi nó hoàn tất {e14}, còn request có thể đã tới server trước lúc hủy {e15}, nên chốt chặn cuối là kiểm `userId` ở server.

**4. Kiểm lại.** Chạy lại repro: mọi biến thể sửa phải có 0 lần autosave chữ của A cho người 2 {e4}. Với autosave có debounce, biến thể đúng phải có 0 request trong lúc gõ, 1 request khi ngừng gõ và 0 request chữ của A dưới người 2 {e4}. Trong DevTools, sau khi chuyển hồ sơ, `CommentBox` phải có state rỗng {e7}. Bật luật `set-state-in-effect` của `eslint-plugin-react-hooks` trong CI, luật này bắt việc gọi setState đồng bộ trong effect, kể cả mẫu suy state từ props trong effect {e9}. Sau khi deploy, sự kiện lệch `userId` ở bước 1 phải về 0.
## Bẫy: cách sửa hiển nhiên mà sai
**Thêm một `useEffect` reset trong `CommentBox`.** Đây đúng là mẫu react.dev cảnh báo: `ProfilePage` và các con sẽ render một lần với giá trị cũ rồi mới render lại {e1}. Ô cuối cùng có trống, nên nhìn bằng mắt tưởng đã sửa xong. Nhưng repro cho thấy vẫn còn đúng 1 commit có `userId = 2` mà ô chứa chữ của A, autosave lưu chữ đó cho người 2 đúng 1 lần, và mỗi lần chuyển tốn 2 commit {e4}. Effect này còn có thể để người dùng thấy chữ cũ nháy lên, vì React có thể cho trình duyệt vẽ lại màn hình trước khi xử lý state update trong effect {e5}.

**Đổi sang `useLayoutEffect` để hết nháy.** `useLayoutEffect` chạy trước khi trình duyệt vẽ lại {e11}, nên hết nháy. Nhưng commit với chữ của A vẫn xảy ra, DOM vẫn chứa chữ đó trong commit ấy, và autosave viết bằng `useEffect` vẫn chạy với chữ của A cho người 2 đúng 1 lần {e4}. Lại thêm cái giá là `useLayoutEffect` có thể làm chậm, react.dev khuyên dùng `useEffect` khi được {e11}.

**Trông vào debounce của autosave.** Repro gắn autosave debounce 1000 ms, hủy timer trong cleanup, vào đúng bẫy effect reset trong con {e4}. Khi chữ về rỗng, effect autosave chạy lại: cleanup của nó hủy timer mang chữ cũ, còn lần chạy mới không đặt timer nào vì không có gì mới để lưu, nên server nhận 0 request chữ của A dưới người 2, nhưng cũng 0 request chữ của A dưới người 1: bản nháp của A mất luôn {e4}. Debounce không sửa lỗi mà chỉ che nó: ô trống, không có request rò, nên không ai thấy commit mang chữ của A vẫn xảy ra. Một lỗi quyền riêng tư không nên được che bởi thời điểm của bộ đếm.
## Đánh đổi
- **`key` hủy toàn bộ cây con.** Khi key đổi, React tạo lại DOM và reset state của component cùng mọi component con {e1}. Effect trong cây con chạy cleanup rồi chạy lại từ đầu, vì React chạy cleanup sau khi component bị gỡ khỏi DOM {e5}. Với một editor nặng hay cây con tự fetch dữ liệu, đó là chi phí mount lại thật. Bản nháp chưa lưu của A cũng mất: repro cho thấy quay lại người 1 thì ô trống {e4}. Đừng flush bản nháp trong cleanup của chính effect autosave có deps `[userId, text]`: cleanup đó chạy cả trước mỗi lần chạy lại vì deps đổi, không chỉ khi unmount {e5}, nên repro thấy 4 request trong lúc gõ 5 phím và debounce mất tác dụng {e4}. Đặt flush trong cleanup của một effect riêng chỉ phụ thuộc `userId`; với key, `userId` không đổi trong một instance nên cleanup này chỉ chạy khi unmount. Chữ mới nhất đọc qua ref, và ref được ghi trong event handler chứ không trong lúc render {e13}. Repro cho thấy cách này có 0 request trong lúc gõ, 1 request khi ngừng gõ, và khi chuyển hồ sơ thì flush đúng 1 request chữ của A dưới người 1, 0 rò {e4}. Timer debounce của A còn chờ thì hủy rồi flush với `userId` của A như vậy, hoặc chỉ hủy nếu product không cần giữ bản nháp; không được để nó bắn sau khi đã sang B.
- **Điều chỉnh state trong lúc render.** Cách này hiệu quả hơn effect, nhưng react.dev nói phần lớn component không cần nó, và điều chỉnh state theo props làm luồng dữ liệu khó hiểu, khó debug hơn {e1}. Nó chỉ set được state của chính component đang render; set state của component khác trong lúc render là lỗi {e3}.
- **Nâng state lên cha.** Giữ được bản nháp theo từng người {e2}. Cái giá là mỗi phím gõ cập nhật state ở cha, và React render tiếp mọi component mà cha trả về {e10}, kể cả tab và danh sách bài viết nếu chúng không được tách hay memo.
- **Render mọi hồ sơ rồi ẩn bằng CSS.** Giữ được state cục bộ, nhưng react.dev cảnh báo cách này rất chậm khi cây bị ẩn lớn và có nhiều DOM node {e2}.
- **Bọc mỗi hồ sơ trong `<Activity>` thay vì ẩn bằng CSS.** `<Activity>` cho ẩn rồi khôi phục UI và state bên trong của cây con, đồng thời hủy các effect của nó {e16}. Khi hiện lại, React khôi phục state cũ và tạo lại các effect {e16}. Với autosave, điều này nghĩa là ẩn hồ sơ A thì cleanup của effect autosave của A chạy, nên timer debounce của A bị hủy, và cleanup flush chỉ phụ thuộc `userId` ở trên cũng chạy và gửi bản nháp với `userId` của A {e16}. Cái giá: `<Activity>` ẩn bằng `display: none` nên DOM của cây bị ẩn vẫn được giữ {e16}, và cây bị ẩn vẫn render lại khi nhận props mới, dù ưu tiên thấp hơn {e16}. Giữ mười hồ sơ là giữ mười cây DOM và mười bộ state trong bộ nhớ, nên chỉ hợp khi số hồ sơ người dùng qua lại ít và có giới hạn. Ràng buộc quyền riêng tư vẫn cần chốt ở server như bước 3.
## Câu đào sâu
- **Sao không đặt key lên cả `ProfilePage` như ví dụ trên react.dev?** Ví dụ đó tách component làm hai và đặt key lên phần bên trong để reset toàn bộ {e1}. Ở đây có ràng buộc giữ tab, và repro cho thấy key trên cả trang làm tab về mặc định {e4}. Đặt key đúng cây con cần reset.
- **Có cách nào khỏi reset không?** Có: thay vì lưu rồi reset, lưu thứ khác rồi tính trong lúc render. react.dev ví dụ lưu id của mục đang chọn thay vì lưu chính mục đó {e1}. Áp vào đây là lưu `{ userId, text }` và hiển thị `text` chỉ khi `userId` khớp hồ sơ hiện tại.
- **Effect autosave có deps `[userId, text]`. Flush bản nháp trong cleanup của nó được không, và timer debounce của A đang chờ khi key đổi thì làm gì?** Không: cleanup chạy trước mỗi lần chạy lại vì deps đổi chứ không chỉ khi unmount {e5}, và repro đo được 4 request trong lúc gõ 5 phím {e4}. Flush trong cleanup của một effect riêng chỉ phụ thuộc `userId`, đọc chữ mới nhất qua ref {e13}. Timer của A thì hủy, rồi flush ngay với `userId` của A: repro cho đúng 1 request dưới người 1 và 0 rò {e4}.
- **Request lưu nháp của A gửi đi khi đã sang B, hoặc URL dựng từ route hiện tại. Key có chặn được rò không?** Không, key chỉ tạo lại state phía client: repro có key mà timer không hủy khi unmount, URL dựng từ route lúc bắn, vẫn gửi chữ của A dưới người 2 đúng 1 lần {e4}. Chặn ở tầng dữ liệu: `userId` đi trong body, lấy từ closure lúc gõ, và server từ chối khi nó khác hồ sơ trong URL. `abort()` của `AbortController` hủy thao tác bất đồng bộ trước khi nó hoàn tất {e14}, nhưng request có thể đã tới server trước lúc hủy {e15}.
- **Làm sao chặn lỗi này quay lại?** Bật luật `set-state-in-effect`, luật này bắt mẫu suy state từ props trong effect {e9}. Viết thêm test giống repro: gõ, chuyển hồ sơ, rồi khẳng định không có lần lưu nào mang chữ của A cho người B.
## Trả lời mẫu 60 giây
React giữ state theo vị trí trong cây, nên CommentBox của hồ sơ B vẫn là instance của A {e2}. Effect ở cha chỉ reset bản sao trong cha, còn useState bỏ qua initialState sau lần render đầu {e3}. Tôi chứng minh bằng tab Components của React DevTools: props đã là B, nhưng state vẫn là chữ của A {e7}. Bẫy là thêm effect reset trong con: ô có trống, nhưng commit đầu vẫn mang chữ của A và autosave lưu chữ đó vào bản nháp của B {e4}. Tôi đặt key bằng userId lên đúng CommentBox, để nó mount lại mà trang vẫn giữ tab {e4}. Key chỉ sửa state phía client, nên tôi flush bản nháp đang chờ của A với userId của A trong một cleanup chỉ chạy khi unmount {e4}, và server từ chối bản nháp có userId lệch với URL. Trên production tôi đếm các sự kiện lệch đó, và chúng phải về 0.
:::

:::en
# Switching from profile A to B keeps A's comment text: resetting state with a key instead of useEffect
## Scenario
Suppose a `ProfilePage` gets `userId` from the route. The comment box is a `CommentBox` component that keeps the text being typed in `useState(initialText)`. To clear the box when switching profiles, the current code has `useEffect(() => { setDraft('') }, [userId])` in `ProfilePage`, and `draft` is passed down as `initialText`. Yet a user who switches from profile A to profile B still sees the text they were typing for A in the box.

The problem statement adds three production constraints. First: `CommentBox` autosaves the draft to the server per `userId`, debounced by 1 second {e8}. Second: product wants to keep the tab the user selected on the profile page when switching people. Third: a draft for A that gets saved or sent under profile B counts as a privacy incident, not just a UI bug.
## Question
Why does the box keep A's text even though the reset effect ran, how do you prove the cause, and how do you choose between setting a `key`, adjusting state during render and lifting state up, given that A's text must never leak into B's draft?
## Diagram
State is tied to a position in the tree, not to props {e2}. Without a `key`, B's `CommentBox` is still A's `CommentBox`: the repro sees it is not remounted when switching profiles {e4}.

```mermaid
flowchart LR
  subgraph K1["No key"]
    P1["ProfilePage userId=A"] --> C1["CommentBox at the same position, text = A's text"]
    C1 -->|"switch to B"| C2["Same instance, React keeps state, text = A's text"]
  end
  subgraph K2["key={userId}"]
    P2["ProfilePage userId=A"] --> C3["CommentBox key=A"]
    C3 -->|"switch to B"| C4["CommentBox key=B is a new component, state recreated"]
  end
```

The obvious fix is adding a reset effect inside `CommentBox`. The box does end up empty, but the first commit still carries A's text, and the autosave runs on exactly that commit {e4}:

```mermaid
sequenceDiagram
  participant U as User
  participant R as React
  participant E as CommentBox effects
  participant S as Draft server
  U->>R: Switches to profile B
  R->>R: "Render 1: userId=B, text is still A's text"
  R->>E: Commit 1, run effects
  E->>S: "saveDraft(B, A's text)"
  E->>R: "setText('')"
  R->>R: "Render 2: userId=B, empty text"
  R->>E: Commit 2
  E->>S: "saveDraft(B, empty)"
```
## How to approach it
**1. Measure: prove where the state lives.** Open React DevTools, the Components tab, and select `CommentBox`: the tool lets you inspect the props and state of each component {e7}. After switching to B, the props already say `userId = B` but the hook state still holds A's text, which means this is still the old instance. To get numbers, wrap `CommentBox` in a `<Profiler>`: React calls `onRender` every time components within the profiled tree update {e6}. The accompanying repro does exactly this with React 19: with the current code, `CommentBox` is not remounted, switching profiles takes 2 commits, both have `userId = 2` while the box still holds A's text, and the autosave writes A's text into user 2's draft {e4}. In production, `<Profiler>` is disabled in the production build by default {e6}. So measure with data, and count on the server rather than the client: every draft request carries in its body the `userId` of the profile the user was typing for, while the URL names the profile being saved. When the two differ, the endpoint rejects the request and records an event with a fixed name (plus the client version) in the server-side log or error tracking tool. Count on the server because that is where every request arrives, including those from old or buggy clients that client-side counting code would miss. That event count tells you how many times the privacy incident nearly happened.

**2. Narrow it down.** The effect in `ProfilePage` does run: the repro shows that the parent's `draft` is back to an empty string {e4}. But the text does not live in the parent's `draft`, it lives in `CommentBox` state, and the `initialState` argument of `useState` is ignored after the initial render {e3}. `CommentBox` is still rendered at the same position in the [[UI tree]], so React keeps its state {e2}. react.dev describes this exact gap: resetting in an effect means doing it in every component that has state inside `ProfilePage`, and if the comment UI is nested you would also have to clear the nested comment state {e1}.

**3. Fix it with a `key` on exactly the subtree that must reset.** Set `key={userId}` so React treats two `CommentBox` components with different `userId` as two different components that do not share state; when the key changes, React recreates the DOM and resets the state of that component and all of its children {e1}. Put the key on `CommentBox`, not on the whole page, because the second constraint requires keeping the tab.

```jsx
function ProfilePage({ userId }) {
  const [tab, setTab] = useState('posts'); // kept across profile switches
  return (
    <>
      <Tabs value={tab} onChange={setTab} />
      <CommentBox key={userId} userId={userId} />
    </>
  );
}
```

The repro compares the two key placements. Key on `CommentBox`: 0 commits carrying the old text, 0 leaked autosaves, `CommentBox` mounted fresh once, a single commit, and the tab is kept {e4}. Key on the whole `ProfilePage`: the box is also empty with no leak, but the tab resets to the default {e4}.

If only part of the state should reset (for example, keeping the editing mode the user picked), store `prevUserId` in state and adjust during render. That set state call must sit inside a condition like `userId !== prevUserId`, otherwise the component re-renders in a loop until it crashes {e3}. React discards that render's output and immediately renders again {e3}, before rendering the children or updating the DOM {e1}. The repro shows this takes a single commit with no commit carrying the old text, even though the `CommentBox` function is called 2 times {e4}.

If product wants A's draft back when the user returns to profile A, lift the state up and keep a draft per person, which react.dev calls the most common solution {e2}. The repro shows that returning to user 1 brings the draft back intact {e4}. If the draft should survive closing the page, add `localStorage` {e2}. Whichever you pick, react.dev still recommends a key based on the recipient, because a conversation with two people is two distinct things {e2}.

**A key only fixes client state, it does not touch A's timers or requests.** The repro adds an autosave debounced by 1000 ms with a fake clock {e4}. If the debounced function is created once, its timer is not cancelled on unmount, and the draft URL is built from the route when the timer fires, then even with a key, A's timer fires after the switch to B and sends A's text under user 2 exactly once {e4}. So you also guard at the data layer: the draft request carries the `userId` from the closure of the instance that received the text, never reads the route at send time, and the server rejects a draft whose body `userId` differs from the profile in the URL. You can cancel the in-flight request with an `AbortController` in the cleanup so the client does not handle a response for the old profile. But `abort()` aborts an asynchronous operation before it has completed {e14}, and the request may already have reached the server before that {e15}, so the last line of defense is the `userId` check on the server.

**4. Verify.** Rerun the repro: every fixed variant must have 0 autosaves of A's text for user 2 {e4}. With the debounced autosave, the correct variant must have 0 requests while typing, 1 request after typing stops and 0 requests with A's text under user 2 {e4}. In DevTools, after switching profiles, `CommentBox` must have empty state {e7}. Turn on the `set-state-in-effect` rule of `eslint-plugin-react-hooks` in CI, which flags calling setState synchronously in an effect, including the pattern of deriving state from props in an effect {e9}. After deploying, the `userId` mismatch event from step 1 must drop to 0.
## Trap: the obvious fix that is wrong
**Adding a reset `useEffect` inside `CommentBox`.** This is exactly the pattern react.dev warns about: `ProfilePage` and its children first render with the stale value and then render again {e1}. The box does end up empty, so by eye it looks fixed. But the repro shows there is still exactly 1 commit with `userId = 2` while the box holds A's text, the autosave saves that text for user 2 exactly once, and each switch costs 2 commits {e4}. This effect can also let the user see the old text flash, because React may let the browser repaint the screen before processing the state updates inside the effect {e5}.

**Switching to `useLayoutEffect` to stop the flash.** `useLayoutEffect` fires before the browser repaints {e11}, so the flash is gone. But the commit with A's text still happens, the DOM still holds that text during that commit, and an autosave written with `useEffect` still runs with A's text for user 2 exactly once {e4}. On top of that, `useLayoutEffect` can hurt performance, and react.dev recommends `useEffect` when possible {e11}.

**Relying on the autosave debounce.** The repro attaches an autosave debounced by 1000 ms, cancelling its timer in the cleanup, to exactly the reset-effect-in-the-child trap {e4}. When the text goes empty, the autosave effect re-runs: its cleanup cancels the timer carrying the old text, and the new run sets no timer because there is nothing new to save, so the server receives 0 requests with A's text under user 2, but also 0 requests with A's text under user 1: A's draft is simply lost {e4}. The debounce does not fix the bug, it hides it: the box is empty and no request leaks, so nobody notices that the commit carrying A's text still happens. A privacy bug should not be hidden by timer timing.
## Trade-offs
- **A `key` destroys the whole subtree.** When the key changes, React recreates the DOM and resets the state of the component and all of its children {e1}. Effects in the subtree run their cleanup and start over, because React runs the cleanup after the component is removed from the DOM {e5}. For a heavy editor or a subtree that fetches its own data, that is a real remount cost. A's unsaved draft is lost too: the repro shows the box is empty when returning to user 1 {e4}. Do not flush the draft in the cleanup of the autosave effect itself with deps `[userId, text]`: that cleanup also runs before every re-run caused by changed dependencies, not only on unmount {e5}, so the repro sees 4 requests while typing 5 keys and the debounce stops working {e4}. Put the flush in the cleanup of a separate effect that depends only on `userId`; with a key, `userId` never changes within one instance, so this cleanup only runs on unmount. Read the latest text through a ref, written in the event handler and not during rendering {e13}. The repro shows this gives 0 requests while typing, 1 request after typing stops, and on a profile switch exactly 1 flushed request with A's text under user 1, with 0 leaks {e4}. If A's debounce timer is still pending, cancel it and flush with A's `userId` like this, or just cancel it if product does not need to keep the draft; never let it fire after the switch to B.
- **Adjusting state during render.** This is more efficient than an effect, but react.dev says most components should not need it, and adjusting state based on props makes data flow harder to understand and debug {e1}. It can only set the state of the component currently rendering; setting another component's state during render is an error {e3}.
- **Lifting state up.** Keeps a draft per person {e2}. The cost is that every keystroke updates state in the parent, and React goes on to render every component the parent returns {e10}, including the tabs and the post list unless they are split out or memoized.
- **Rendering every profile and hiding the others with CSS.** Keeps local state, but react.dev warns this can get very slow if the hidden trees are large and contain a lot of DOM nodes {e2}.
- **Wrapping each profile in `<Activity>` instead of hiding with CSS.** `<Activity>` lets you hide and restore the UI and internal state of its children, and it also destroys their effects {e16}. When it becomes visible again, React restores the previous state and re-creates the effects {e16}. For the autosave, this means hiding profile A runs the cleanup of A's autosave effect, so A's debounce timer is cancelled, and the `userId`-only flush cleanup above also runs and sends the draft with A's `userId` {e16}. The cost: `<Activity>` hides with `display: none`, so the hidden tree's DOM is preserved {e16}, and the hidden tree still re-renders when it gets new props, albeit at a lower priority {e16}. Keeping ten profiles means keeping ten DOM trees and ten sets of state in memory, so it only fits when users move between a small, bounded number of profiles. The privacy constraint still needs the server-side check from step 3.
## Follow-up questions
- **Why not put the key on the whole `ProfilePage` like the react.dev example?** That example splits the component in two and puts the key on the inner part to reset everything {e1}. Here there is a constraint to keep the tab, and the repro shows a key on the whole page resets the tab to the default {e4}. Put the key on exactly the subtree that must reset.
- **Is there a way to avoid resetting at all?** Yes: instead of storing and then resetting, store something else and compute during render. react.dev's example stores the selected item's id instead of the item itself {e1}. Applied here, store `{ userId, text }` and display `text` only when `userId` matches the current profile.
- **The autosave effect has deps `[userId, text]`. Can you flush the draft in its cleanup, and what happens to A's pending debounce timer when the key changes?** No: the cleanup runs before every re-run caused by changed dependencies, not only on unmount {e5}, and the repro measures 4 requests while typing 5 keys {e4}. Flush in the cleanup of a separate effect that depends only on `userId`, reading the latest text through a ref {e13}. Cancel A's timer, then flush right away with A's `userId`: the repro gets exactly 1 request under user 1 and 0 leaks {e4}.
- **A's draft request goes out after the switch to B, or its URL is built from the current route. Does the key stop the leak?** No, a key only recreates client state: in the repro, with a key but a timer not cancelled on unmount and a URL built from the route when it fires, A's text is still sent under user 2 exactly once {e4}. Guard at the data layer: the `userId` travels in the body, taken from the closure at typing time, and the server rejects it when it differs from the profile in the URL. `abort()` on an `AbortController` aborts an asynchronous operation before it has completed {e14}, but the request may already have reached the server before that {e15}.
- **How do you stop this bug from coming back?** Turn on the `set-state-in-effect` rule, which flags deriving state from props in an effect {e9}. Add a test like the repro: type, switch profiles, then assert that no save carries A's text for user B.
## 60-second model answer
React keeps state by position in the tree, so profile B's CommentBox is still A's instance {e2}. The parent's effect only resets the parent's copy, and useState ignores initialState after the first render {e3}. I prove it in the Components tab of React DevTools: props say B, but state still holds A's text {e7}. The trap is a reset effect in the child: the box ends up empty, but the first commit still carries A's text and the autosave writes it into B's draft {e4}. I put a key equal to userId on just the CommentBox, so it remounts while the page keeps its tab {e4}. A key only fixes client state, so I flush A's pending draft with A's userId in an unmount-only cleanup {e4}, and the server rejects drafts whose userId mismatches the URL. In production I count those mismatch events, which must drop to zero.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/learn/you-might-not-need-an-effect
  ghi-chu: Mục Resetting all state when a prop changes nói reset bằng effect làm ProfilePage và các con render một lần với giá trị cũ rồi render lại, phải làm ở mọi component có state (kể cả state bình luận lồng bên trong), và khuyên dùng key để React tạo lại DOM và reset state của component cùng mọi con. Mục Adjusting some state when a prop changes nói set state trong render làm React render lại ngay trước khi render con hay cập nhật DOM, hiệu quả hơn effect nhưng phần lớn component không cần, và ví dụ lưu id mục đang chọn thay vì lưu chính mục đó.
- id: e2
  loai: nguon
  url: https://react.dev/learn/preserving-and-resetting-state
  ghi-chu: Trang nói React giữ state của component chừng nào nó còn được render ở cùng vị trí trong UI tree. Mục Preserving state for removed components liệt kê ẩn bằng CSS (chậm khi cây ẩn lớn), nâng state lên cha giữ bản nháp theo từng người nhận (cách phổ biến nhất), dùng thêm localStorage, và vẫn nên đặt key theo người nhận.
- id: e3
  loai: nguon
  url: https://react.dev/reference/react/useState
  ghi-chu: initialState bị bỏ qua sau lần render đầu. Gọi set function trong lúc render chỉ được với component đang render, React bỏ kết quả và render lại ngay; lời gọi phải nằm trong điều kiện, nếu không component render lặp tới khi crash; set state của component khác trong lúc render là lỗi.
- id: e4
  loai: chay
  repro: repro/react-02/
- id: e5
  loai: nguon
  url: https://react.dev/reference/react/useEffect
  ghi-chu: Caveat nói kể cả khi effect do tương tác gây ra, React có thể cho trình duyệt vẽ lại màn hình trước khi xử lý state update trong effect. Mục tham số nói sau mỗi commit có deps đổi, React chạy cleanup với giá trị cũ rồi chạy setup với giá trị mới, và sau khi component bị gỡ khỏi DOM, React chạy cleanup; trang cũng nói cleanup chạy không chỉ khi unmount mà trước mỗi lần render lại có deps đổi.
- id: e6
  loai: nguon
  url: https://react.dev/reference/react/Profiler
  ghi-chu: onRender được React gọi mỗi khi component trong cây được đo cập nhật; phase là "mount", "update" hoặc "nested-update"; profiling mặc định bị tắt trong bản build production.
- id: e7
  loai: nguon
  url: https://react.dev/learn/react-developer-tools
  ghi-chu: React Developer Tools dùng để xem component, sửa props và state, và tìm vấn đề hiệu năng; có hai panel Components và Profiler.
- id: e8
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e9
  loai: nguon
  url: https://react.dev/reference/eslint-plugin-react-hooks/lints/set-state-in-effect
  ghi-chu: Luật set-state-in-effect của eslint-plugin-react-hooks bắt việc gọi setState đồng bộ trong effect, trong đó có mẫu suy state từ props trong effect.
- id: e10
  loai: nguon
  url: https://react.dev/learn/render-and-commit
  ghi-chu: Render là đệ quy, component được cập nhật trả về component nào thì React render tiếp component đó.
- id: e11
  loai: nguon
  url: https://react.dev/reference/react/useLayoutEffect
  ghi-chu: useLayoutEffect là phiên bản của useEffect chạy trước khi trình duyệt vẽ lại màn hình; Pitfall nói nó có thể làm chậm, nên ưu tiên useEffect khi được.
- id: e13
  loai: nguon
  url: https://react.dev/reference/react/useRef
  ghi-chu: Không ghi hay đọc ref.current trong lúc render, trừ lúc khởi tạo; đọc hoặc ghi ref trong event handler hay effect. Đổi ref không làm render lại.
- id: e14
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/API/AbortController/abort
  ghi-chu: abort() của AbortController hủy một thao tác bất đồng bộ trước khi nó hoàn tất, dùng được để hủy fetch request.
- id: e15
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về mạng. Trang MDN không nói server có nhận được request trước lúc hủy hay không, và repro không mô phỏng mạng, nên chưa kiểm.
- id: e16
  loai: nguon
  url: https://react.dev/reference/react/Activity
  ghi-chu: Activity cho ẩn và khôi phục UI cùng state bên trong của cây con, đồng thời hủy các effect của nó; khi hiện lại thì khôi phục state cũ và tạo lại effect. Activity ẩn bằng display none nên DOM của cây con được giữ khi ẩn; cây bị ẩn vẫn render lại khi nhận props mới, với ưu tiên thấp hơn.
:::
