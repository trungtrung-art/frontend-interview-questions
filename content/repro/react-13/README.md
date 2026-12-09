# Repro react-13: tab nặng làm đứng giao diện, và ô input bị mất ký tự khi bọc setState trong transition

## Mục đích

Cho thấy bằng số đếm (không bằng cảm giác) ba điều:

1. Chuyển sang một tab nặng bằng `setState` thường chặn luồng chính: cú bấm sang tab khác chỉ được xử lý sau khi tab nặng render và commit xong. Bọc `setTab` trong `startTransition` thì cú bấm thứ hai ngắt được lượt render dở, tab nặng không bao giờ được commit.
2. Bọc `setText` của một ô input có kiểm soát trong `startTransition` làm React trả ô input về giá trị cũ sau mỗi phím, nên người dùng gõ "a", "b", "c" mà ô chỉ còn "c".
3. Cách đúng là giữ `setText` khẩn cấp và tách phần nặng ra: `useDeferredValue` hoặc hai state (một state cho input, một state cập nhật trong transition). Cả hai chỉ hết chặn khi danh sách nặng được bọc `memo`.

Repro render component thật bằng React 19 (`react-dom/client`, bản development, concurrent root) trên DOM của `jsdom`, **không** dùng `act` để scheduler thật của React được phép nhường luồng chính. Sự kiện được bắn thật qua DOM (`click`, `input`), nên đi qua hệ thống sự kiện của React như trên trình duyệt. Mỗi phần tử nặng tự đốt 1 ms CPU; một lượt render đủ 250 phần tử tốn khoảng 250 ms. Cú bấm thứ hai và các phím cách nhau 30 ms.

Các kiểm tra chỉ dựa trên thứ tự commit và số lần render, không dựa trên thời gian tuyệt đối. Con số "cú bấm chạy trễ khoảng … ms" trong output chỉ để tham khảo và phụ thuộc tốc độ máy.

Phần A (tab, 250 `SlowPost`):

- `tab-dong-bo`: `setTab` thường.
- `tab-transition`: `startTransition(() => setTab(...))` từ `useTransition`.

Phần B (ô tìm kiếm lọc danh sách 250 `SlowItem`, gõ lần lượt "a", "b", "c"):

- `dong-bo`: `setText` khẩn cấp, danh sách nhận `text`.
- `input-transition`: `startTransition(() => setText(v))` (cách sai), danh sách nhận `text`.
- `deferred-khong-memo`: `setText` khẩn cấp, danh sách nhận `useDeferredValue(text)` nhưng không bọc `memo`.
- `deferred-memo`: như trên, danh sách bọc `memo`.
- `hai-state`: `setText` khẩn cấp cho input, `startTransition(() => setQuery(v))` cho danh sách bọc `memo`.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Khi sửa tạm cho `MemoList` không còn bọc `memo`, repro in `✗ deferred-memo: không SlowItem nào được render trong sự kiện gõ phím` (và tương tự cho `hai-state`) rồi thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-13 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng. Chạy hết trong khoảng 10 giây.

## Kết quả kỳ vọng

- `tab-dong-bo`: lúc cú bấm Contact được xử lý, Posts đã commit và đã render đủ 250/250 `SlowPost`; commit theo thứ tự `about, posts, contact`.
- `tab-transition`: lúc cú bấm Contact được xử lý, Posts chưa commit, mới render một phần (0 < x < 250); có một commit khẩn cấp `about(pending)` (isPending = true); Posts không bao giờ được commit; màn hình cuối là contact.
- `dong-bo`: ô hiện đúng chữ vừa gõ, nhưng mỗi phím render đủ 250 `SlowItem` và commit danh sách ngay trong sự kiện (chặn luồng chính).
- `input-transition`: ngay sau mỗi phím ô bị trả về "" (giá trị đã commit), ô cuối là "c" thay vì "abc".
- `deferred-khong-memo`: ô hiện đúng chữ, nhưng mỗi phím vẫn render lại đủ 250 `SlowItem` với chữ cũ ngay trong sự kiện, tức vẫn chặn như `dong-bo`.
- `deferred-memo` và `hai-state`: ô hiện đúng chữ, 0 `SlowItem` render trong sự kiện gõ phím, các lượt render dở cho "a", "ab" bị bỏ, danh sách chỉ commit một lần với "abc"; tổng số lần gọi `SlowItem` sau khi gõ lớn hơn 250 (phần dư là lượt render nền bị bỏ dở).
- Dòng cuối là `✓ Repro react-13 đạt kỳ vọng…`, mã thoát 0.

jsdom không vẽ màn hình nên repro không đo khung hình hay INP; nó đo việc luồng chính có bị giữ trong lúc render hay không (cú bấm và phím được xử lý trước hay sau commit nặng).

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[tab-dong-bo] lúc bấm Contact (sau 30 ms): Posts đã commit = true, SlowPost đã render 250/250, cú bấm chạy trễ khoảng 247 ms (tham khảo); commit: [about, posts, contact]; tổng SlowPost render: 250; màn hình cuối: "contact"
[tab-transition] lúc bấm Contact (sau 30 ms): Posts đã commit = false, SlowPost đã render 28/250, cú bấm chạy trễ khoảng 8 ms (tham khảo); commit: [about, about(pending), contact]; tổng SlowPost render: 28; màn hình cuối: "contact"
[dong-bo] gõ "a" → ô hiện "a", 250 SlowItem render ngay trong sự kiện (0 với chữ cũ), danh sách commit ngay; gõ "ab" → ô hiện "ab", 250 SlowItem render ngay trong sự kiện (0 với chữ cũ), danh sách commit ngay; gõ "abc" → ô hiện "abc", 250 SlowItem render ngay trong sự kiện (0 với chữ cũ), danh sách commit ngay; ô cuối: "abc"; danh sách commit: ["a", "ab", "abc"]; tổng SlowItem render: 750
[input-transition] gõ "a" → ô hiện "", 0 SlowItem render ngay trong sự kiện (0 với chữ cũ); gõ "b" → ô hiện "", 0 SlowItem render ngay trong sự kiện (0 với chữ cũ); gõ "c" → ô hiện "", 0 SlowItem render ngay trong sự kiện (0 với chữ cũ); ô cuối: "c"; danh sách commit: ["a", "c"]; tổng SlowItem render: 500
[deferred-khong-memo] gõ "a" → ô hiện "a", 250 SlowItem render ngay trong sự kiện (250 với chữ cũ); gõ "ab" → ô hiện "ab", 250 SlowItem render ngay trong sự kiện (250 với chữ cũ); gõ "abc" → ô hiện "abc", 250 SlowItem render ngay trong sự kiện (250 với chữ cũ); ô cuối: "abc"; danh sách commit: ["", "", "", "abc"]; tổng SlowItem render: 1053
[deferred-memo] gõ "a" → ô hiện "a", 0 SlowItem render ngay trong sự kiện (0 với chữ cũ); gõ "ab" → ô hiện "ab", 0 SlowItem render ngay trong sự kiện (0 với chữ cũ); gõ "abc" → ô hiện "abc", 0 SlowItem render ngay trong sự kiện (0 với chữ cũ); ô cuối: "abc"; danh sách commit: ["abc"]; tổng SlowItem render: 301
[hai-state] gõ "a" → ô hiện "a", 0 SlowItem render ngay trong sự kiện (0 với chữ cũ); gõ "ab" → ô hiện "ab", 0 SlowItem render ngay trong sự kiện (0 với chữ cũ); gõ "abc" → ô hiện "abc", 0 SlowItem render ngay trong sự kiện (0 với chữ cũ); ô cuối: "abc"; danh sách commit: ["abc"]; tổng SlowItem render: 302
✓ Repro react-13 đạt kỳ vọng: transition cho tab nặng bị ngắt được, setState của input trong transition làm mất ký tự, useDeferredValue chỉ hết chặn khi danh sách được memo.
```

Ghi chú về `input-transition`: danh sách commit `"a"` rồi `"c"` (hai lượt render đủ, 500 `SlowItem`) nhưng ô input đã mất chữ "b" vì lúc gõ "b" và "c" ô vẫn đang hiện "". Các số "tổng SlowItem render" lẻ (301, 302, 1053) gồm các lượt render nền bị bỏ dở; số lẻ chính xác thay đổi theo máy; repro chỉ kiểm rằng ở `deferred-memo` và `hai-state` tổng này lớn hơn 250.
