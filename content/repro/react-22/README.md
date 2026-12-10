# Repro react-22: store tự viết, đọc qua useEffect + useState so với useSyncExternalStore

## Mục đích

Kiểm, bằng component thật (React 19, `react-dom/client` trên DOM của `jsdom`, `react-dom/server` cho phần render ở server), năm điều về việc đọc một external store tự viết:

- **A.** `getSnapshot` trả object mới mỗi lần gọi (hàm khai báo ngoài component nên identity ổn định, giống bọc `useCallback`) thì React cảnh báo "The result of getSnapshot should be cached to avoid an infinite loop" rồi ném lỗi "Maximum update depth exceeded".
- **B.** Store bất biến (mỗi lần đổi thay cả object state): `getSnapshot` trả thẳng state, hoặc trả một giá trị nguyên thủy như `count`, thì component chỉ render lại khi giá trị đó đổi. Store báo cho listener mà dữ liệu không đổi thì không component nào render lại.
- **C.** Store khả biến (sửa mảng tại chỗ): `getSnapshot` trả thẳng mảng đó thì tham chiếu không đổi nên React không render lại, DOM giữ dữ liệu cũ. Cache một snapshot bất biến theo số phiên bản thì render đúng, không cảnh báo.
- **D.** Render đồng thời: bảng 12 dòng render trong `startTransition`, mỗi dòng render chậm 8 ms để React nhường luồng giữa các dòng, store đổi giá từ 100 sang 120 ở task kế tiếp (đúng lúc React nhường luồng). So hai cách đọc store:
  - `useEffect` + `useState` (chép giá vào state, đăng ký nghe trong effect).
  - `useSyncExternalStore`.
  Một `useLayoutEffect` ở component bảng chụp giá của mọi dòng ngay lúc commit.
- **E.** `renderToString` với component dùng `useSyncExternalStore` thiếu `getServerSnapshot` thì lỗi, có thì HTML dùng giá trị của `getServerSnapshot`.

Phần D không dùng `act`, vì trong `act` React render đồng bộ, không nhường luồng. Thời gian chờ là 1500 ms, biên rộng so với khoảng 100 ms render thật.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-22 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- A: có cảnh báo cache, lỗi bắt đầu bằng `Maximum update depth exceeded`, component render lặp nhiều hơn 10 lần trước khi React dừng.
- B: mount mỗi component 1 lần; báo không đổi thì +0; đổi `user` chỉ `Whole` +1; đổi `count` cả hai +1; không có cảnh báo.
- C: trả mảng sửa tại chỗ thì chỉ render 1 lần (lúc mount), DOM vẫn rỗng sau khi thêm phần tử; cache theo phiên bản thì render 3 lần (1 mount + 2 lần thêm), DOM `a,b`, không cảnh báo.
- D: cách `useEffect` + `useState` commit một bảng có cả giá 100 lẫn 120, và sau khi effect chạy vẫn còn dòng giá 100 (store đổi trước khi effect kịp đăng ký nghe). Cách `useSyncExternalStore` commit cả 12 dòng giá 120.
- E: thiếu `getServerSnapshot` thì lỗi bắt đầu bằng `Missing getServerSnapshot`; có thì HTML là `<b>server</b>`.
- Dòng cuối là `✓ Repro react-22 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[A] getSnapshot trả object mới -> cảnh báo cache: có; lỗi: "Maximum update depth exceeded. Th…"; số lần render trước khi React dừng: 55
[B] mount: Whole 1, CountOnly 1; báo không đổi: Whole +0, CountOnly +0; đổi user: Whole +1, CountOnly +0; đổi count: Whole +1, CountOnly +1; DOM "binh:11"
[C] trả thẳng mảng sửa tại chỗ -> render: 1 (1 mount, thêm 'x' không render lại); DOM "" trong khi store có 1 phần tử
[C] store khả biến + cache theo phiên bản -> cảnh báo: 0; render: 3 (1 mount + 2 lần thêm); DOM "a,b"
[D] useEffect + useState: commit đầu hiện giá 1 dòng 100, 11 dòng 120; sau khi effect chạy vẫn hiện 1 dòng 100, 11 dòng 120; store = 120
[D] useSyncExternalStore: commit đầu hiện giá 12 dòng 120; cuối cùng 12 dòng 120; store = 120
[E] renderToString thiếu getServerSnapshot -> lỗi "Missing getServerSnapshot, which is required for server-rendered content. Will revert to client rendering."; có getServerSnapshot -> <b>server</b>
✓ Repro react-22 đạt kỳ vọng: getSnapshot trả object mới gây vòng lặp vô hạn; snapshot bất biến hoặc cache theo phiên bản thì render đúng; useEffect + useState commit giao diện lệch khi render đồng thời còn useSyncExternalStore thì không; thiếu getServerSnapshot thì render ở server lỗi
```

Số dòng giữ giá 100 ở phần D phụ thuộc lúc React nhường luồng lần đầu (trên máy thử là sau dòng đầu tiên), nên repro chỉ kiểm có ít nhất hai giá khác nhau. Khi sửa tạm cách `useSyncExternalStore` ở phần D cho dùng lại `useEffect` + `useState`, repro in `✗ D: useSyncExternalStore phải commit cả 12 dòng giá 120, thấy 1 dòng 100, 11 dòng 120` và thoát 1.
