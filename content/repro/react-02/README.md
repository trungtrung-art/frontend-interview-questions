# Repro react-02: reset state khi chuyển hồ sơ, key so với useEffect

## Mục đích

Cho thấy vì sao chuyển từ hồ sơ người 1 sang người 2 mà ô bình luận vẫn giữ chữ đang gõ cho người 1, dù code đã có `useEffect` reset theo `userId`. Chữ nằm trong state của `CommentBox`; `CommentBox` vẫn là cùng component ở cùng vị trí trong cây, nên React giữ state của nó. Effect ở component cha chỉ reset bản sao bản nháp của cha, còn `useState(initialText)` của con bỏ qua giá trị mới sau lần render đầu.

Mỗi `CommentBox` có một effect autosave bản nháp theo `userId` (repro ghi lại mọi lần lưu, không debounce) để đo cái giá thật của một lần commit với giá trị cũ: chữ của người 1 bị lưu vào bản nháp của người 2.

Repro render component thật bằng React 19 (`react-dom/client`, bản development) trên DOM của `jsdom`, dùng `act` của React. Thao tác gõ chữ và đổi tab được gọi thẳng qua hàm set state mà component đưa ra (`api.type`, `api.setTab`), không giả lập sự kiện bàn phím.

Kịch bản giống nhau cho mọi biến thể: mở hồ sơ 1, gõ "Chào anh A, bài viết hay quá", đổi tab sang `gioi-thieu`, chuyển sang hồ sơ 2, rồi quay lại hồ sơ 1. Một `<Profiler>` bao quanh `CommentBox` đếm số commit khi chuyển.

- `hien-tai`: code hiện tại. Cha giữ `draft`, có `useEffect(() => setDraft(''), [userId])`, truyền `initialText={draft}` xuống `CommentBox`.
- `effect-trong-con`: bẫy. Như trên, thêm trong `CommentBox` `useEffect(() => setText(''), [userId])`.
- `layout-effect-trong-con`: bẫy, đổi effect reset trong con sang `useLayoutEffect`.
- `key-commentbox`: `<CommentBox key={userId} />`, cha không giữ bản sao bản nháp.
- `key-ca-trang`: đặt `key={userId}` lên cả `ProfilePage`.
- `dieu-chinh-trong-render`: lưu `prevUserId` trong state, khi khác `userId` thì gọi `setPrevUserId` và `setText('')` ngay trong lúc render, có điều kiện.
- `nang-state`: cha giữ bản nháp theo từng `userId` (`drafts[userId]`), `CommentBox` là controlled.

Phần 2 thêm autosave có debounce 1000 ms như đề bài, dùng đồng hồ giả (không phụ thuộc thời gian máy). Một "server" giả ghi lại mọi request lưu nháp `{ userId, text, at }`. Kịch bản: gõ 5 phím cách nhau 100 ms (t = 0 tới 400), rồi hoặc chuyển sang hồ sơ 2 lúc t = 500 và chờ thêm 3000 ms (`chuyen`), hoặc không chuyển và chờ 1500 ms (`dung-go`).

- `effect-reset-debounce`: bẫy cũ (effect reset trong con, không có key), autosave debounce hủy timer trong cleanup của effect `[userId, text]`, request mang `userId` từ closure.
- `key-debounce-khong-huy`: có key trên `CommentBox`, nhưng hàm debounce tạo một lần, không hủy timer khi unmount, và URL lưu nháp dựng từ route hiện tại lúc timer bắn.
- `key-flush-moi-phim`: có key, "flush" bản nháp trong cleanup của effect `[userId, text]`.
- `key-flush-khi-unmount`: có key, debounce hủy timer khi text đổi; flush nằm riêng trong cleanup của effect chỉ phụ thuộc `userId` (với key thì chỉ chạy khi unmount), đọc chữ mới nhất qua ref được ghi trong event handler, gửi kèm `userId` của chính instance.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Khi sửa tạm biến thể `key-flush-khi-unmount` cho không chạy, repro in `✗ key-flush-khi-unmount: ngừng gõ phải có đúng 1 request mang chữ cuối, thấy []` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-02 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `hien-tai`: bản nháp ở cha đã về `""` (effect có chạy) nhưng ô ở hồ sơ 2 vẫn còn chữ của người 1; `CommentBox` không được mount lại; autosave lưu chữ của người 1 vào bản nháp người 2.
- `effect-trong-con`: cuối cùng ô trống, nhưng có đúng 1 commit với `userId = 2` mà ô còn chữ của người 1, autosave lưu chữ đó cho người 2 đúng 1 lần, và tốn 2 commit khi chuyển.
- `layout-effect-trong-con`: giống trên. Commit thứ hai có phase `nested-update`. Vẫn có 1 commit mà DOM còn chữ của người 1, và autosave (một `useEffect`) vẫn lưu chữ đó cho người 2 đúng 1 lần.
- `key-commentbox`: ô trống, 0 commit cũ, 0 lần autosave rò, `CommentBox` được mount mới 1 lần, 1 commit, tab vẫn là `gioi-thieu`. Cleanup của effect autosave trong `CommentBox` cũ thấy đúng `userId = 1` và chữ của người 1. Quay lại hồ sơ 1 thì bản nháp đã mất.
- `key-ca-trang`: ô trống, không rò, nhưng tab bị reset về `bai-viet`.
- `dieu-chinh-trong-render`: ô trống, 0 commit cũ, 0 lần rò, 1 commit, không mount lại; hàm `CommentBox` bị gọi 2 lần (React bỏ kết quả lần đầu và render lại ngay).
- `nang-state`: ô trống ở hồ sơ 2, không rò; quay lại hồ sơ 1 thấy lại bản nháp.
- `debounce effect-reset-debounce`: khi chuyển, 0 request chữ của A cho người 2 (khi chữ về rỗng, cleanup của effect autosave hủy timer mang chữ cũ và lần chạy mới không gửi gì), nhưng cũng 0 request chữ của A cho người 1: bản nháp của A mất.
- `debounce key-debounce-khong-huy`: dù có key, timer cũ vẫn bắn lúc t = 1400 và gửi chữ của A dưới người 2 đúng 1 lần.
- `debounce key-flush-moi-phim`: 4 request trong lúc gõ 5 phím (cleanup chạy ở mỗi lần text đổi), debounce mất tác dụng; không rò.
- `debounce key-flush-khi-unmount`: 0 request trong lúc gõ, 1 request khi ngừng gõ; chuyển hồ sơ thì flush đúng 1 request chữ của A dưới người 1 lúc t = 500, 0 rò.
- Dòng cuối là `✓ Repro react-02 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[hien-tai] ô ở hồ sơ 2: "Chào anh A, bài viết hay quá"; tab: gioi-thieu; commit có userId=2 mà ô còn chữ của A: 2; lần autosave chữ của A vào bản nháp người 2: 1; Profiler khi chuyển: [update, update]; CommentBox mount mới: 0; lần gọi hàm CommentBox: 2; quay lại hồ sơ 1: "Chào anh A, bài viết hay quá"; cleanup autosave khi chuyển: [{"userId":1,"text":"Chào anh A, bài viết hay quá"}]
[effect-trong-con] ô ở hồ sơ 2: ""; tab: gioi-thieu; commit có userId=2 mà ô còn chữ của A: 1; lần autosave chữ của A vào bản nháp người 2: 1; Profiler khi chuyển: [update, update]; CommentBox mount mới: 0; lần gọi hàm CommentBox: 2; quay lại hồ sơ 1: ""; cleanup autosave khi chuyển: [{"userId":1,"text":"Chào anh A, bài viết hay quá"},{"userId":2,"text":"Chào anh A, bài viết hay quá"}]
[layout-effect-trong-con] ô ở hồ sơ 2: ""; tab: gioi-thieu; commit có userId=2 mà ô còn chữ của A: 1; lần autosave chữ của A vào bản nháp người 2: 1; Profiler khi chuyển: [update, nested-update]; CommentBox mount mới: 0; lần gọi hàm CommentBox: 2; quay lại hồ sơ 1: ""; cleanup autosave khi chuyển: [{"userId":1,"text":"Chào anh A, bài viết hay quá"},{"userId":2,"text":"Chào anh A, bài viết hay quá"}]
[key-commentbox] ô ở hồ sơ 2: ""; tab: gioi-thieu; commit có userId=2 mà ô còn chữ của A: 0; lần autosave chữ của A vào bản nháp người 2: 0; Profiler khi chuyển: [update]; CommentBox mount mới: 1; lần gọi hàm CommentBox: 1; quay lại hồ sơ 1: ""; cleanup autosave khi chuyển: [{"userId":1,"text":"Chào anh A, bài viết hay quá"}]
[key-ca-trang] ô ở hồ sơ 2: ""; tab: bai-viet; commit có userId=2 mà ô còn chữ của A: 0; lần autosave chữ của A vào bản nháp người 2: 0; Profiler khi chuyển: [mount]; CommentBox mount mới: 1; lần gọi hàm CommentBox: 1; quay lại hồ sơ 1: ""; cleanup autosave khi chuyển: [{"userId":1,"text":"Chào anh A, bài viết hay quá"}]
[dieu-chinh-trong-render] ô ở hồ sơ 2: ""; tab: gioi-thieu; commit có userId=2 mà ô còn chữ của A: 0; lần autosave chữ của A vào bản nháp người 2: 0; Profiler khi chuyển: [update]; CommentBox mount mới: 0; lần gọi hàm CommentBox: 2; quay lại hồ sơ 1: ""; cleanup autosave khi chuyển: [{"userId":1,"text":"Chào anh A, bài viết hay quá"}]
[nang-state] ô ở hồ sơ 2: ""; tab: gioi-thieu; commit có userId=2 mà ô còn chữ của A: 0; lần autosave chữ của A vào bản nháp người 2: 0; Profiler khi chuyển: [update]; CommentBox mount mới: 0; lần gọi hàm CommentBox: 1; quay lại hồ sơ 1: "Chào anh A, bài viết hay quá"; cleanup autosave khi chuyển: [{"userId":1,"text":"Chào anh A, bài viết hay quá"}]
[debounce effect-reset-debounce] request trong lúc gõ 5 phím: 0; ngừng gõ 1500 ms: 1 request; chuyển hồ sơ lúc t=500: request chữ của A cho người 2: 0, request chữ của A cho người 1: 0; mọi request khi chuyển: []
[debounce key-debounce-khong-huy] request trong lúc gõ 5 phím: 0; ngừng gõ 1500 ms: 1 request; chuyển hồ sơ lúc t=500: request chữ của A cho người 2: 1, request chữ của A cho người 1: 0; mọi request khi chuyển: [{"userId":2,"text":"Chào anh A, bài viết hay quá","at":1400}]
[debounce key-flush-moi-phim] request trong lúc gõ 5 phím: 4; ngừng gõ 1500 ms: 5 request; chuyển hồ sơ lúc t=500: request chữ của A cho người 2: 0, request chữ của A cho người 1: 1; mọi request khi chuyển: [{"userId":1,"text":"C","at":100},{"userId":1,"text":"Ch","at":200},{"userId":1,"text":"Chào","at":300},{"userId":1,"text":"Chào anh A,","at":400},{"userId":1,"text":"Chào anh A, bài viết hay quá","at":500}]
[debounce key-flush-khi-unmount] request trong lúc gõ 5 phím: 0; ngừng gõ 1500 ms: 1 request; chuyển hồ sơ lúc t=500: request chữ của A cho người 2: 0, request chữ của A cho người 1: 1; mọi request khi chuyển: [{"userId":1,"text":"Chào anh A, bài viết hay quá","at":500}]
✓ Repro react-02 đạt kỳ vọng: effect ở cha không reset state của con cùng vị trí; effect hay layout effect trong con vẫn để lại 1 commit cũ và rò bản nháp; key trên CommentBox reset sạch mà giữ tab; key cả trang mất tab; điều chỉnh trong render 1 commit; nâng state giữ được bản nháp theo người; debounce: key không chặn timer cũ dựng URL từ route, flush trong cleanup theo text phá debounce, flush khi unmount với userId của A thì 0 rò
```

Khi sửa tạm biến thể `key-commentbox` thành không có `key`, repro in các dòng `✗ key-commentbox: ô phải trống, thấy "Chào anh A, bài viết hay quá"`, `✗ key-commentbox: CommentBox phải được mount mới 1 lần, thấy 0`… và thoát 1. Khi sửa tạm biến thể `key-flush-khi-unmount` cho không chạy, repro in `✗ key-flush-khi-unmount: ngừng gõ phải có đúng 1 request mang chữ cuối, thấy []` và thoát 1.
