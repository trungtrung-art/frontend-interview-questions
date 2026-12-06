# Repro react-05: memo để tối ưu khác memo để che lỗi logic

## Mục đích

Cho thấy bằng component thật (React 19, `react-dom/client` trên DOM của `jsdom`, dùng `act`) ba điều mà kế hoạch bật React Compiler phải tính tới:

- **A. Memo che lỗi logic.** `ChatRoom` có effect phụ thuộc object `options`. Người dùng gõ 5 ký tự (5 lần re-render, `roomId` không đổi), rồi đổi phòng.
  - `co-useMemo`: `options` bọc `useMemo([roomId])`, effect chỉ connect khi mount và khi đổi phòng.
  - `bo-useMemo`: bỏ `useMemo`, object mới mỗi lần render nên effect connect lại sau **mỗi** lần gõ. Code này đúng hay sai phụ thuộc vào memo.
  - `sua-goc`: tạo object bên trong effect, dependency là `roomId`. Đúng mà không cần memo.
- **B. Code vi phạm Rules of React chạy được khi không có memo, gãy khi có memo.** Memo thủ công (`memo`, `useMemo`) ở đây đứng thay cho memo tự động của React Compiler: gói `babel-plugin-react-compiler` không có trong `package.json` của repo nên repro không chạy Compiler thật.
  - B1: cha `push` thẳng vào mảng state rồi ép render lại. Không có `memo` thì con render theo cha và tình cờ thấy mục mới. Có `memo` thì prop `items` vẫn là tham chiếu cũ, con bị bỏ qua và kẹt ở 3 mục trong khi cha hiện "tổng 4". Bản `bat-bien + memo` tạo mảng mới nên đúng.
  - B2: một store giữ cùng tham chiếu nhưng giá trị bên trong đổi (interior mutability, giống `watch` của thư viện form). `useMemo(() => store.get(), [store])` làm UI kẹt ở giá trị cũ.
- **C. Memo đúng nghĩa tối ưu.** Cha render 6 lần (mount + 5 lần cập nhật). Đếm số lần `Row` render: không `memo`, `memo` + `useCallback`, và `memo` + arrow function viết inline (tạo function mới mỗi lần render nên phá memo).

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-05 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- A `co-useMemo`: 1 lần connect khi gõ, tổng 2 sau khi đổi phòng.
- A `bo-useMemo`: 6 lần connect khi gõ (mount + 5 lần gõ), tổng 7.
- A `sua-goc`: 1 lần connect khi gõ, tổng 2, phòng cuối là `travel`.
- B1 `mutate + khong-memo`: con hiện 4 mục. `mutate + memo`: cha hiện "tổng 4" nhưng con chỉ có 3 mục. `bat-bien + memo`: con hiện 4 mục.
- B2 `store khong-memo`: hiện "Xin chào Bình". `store + useMemo`: kẹt ở "Xin chào An".
- C: `khong-memo` 6 lần render, `memo + useCallback` 1 lần, `memo + arrow-inline` 6 lần.
- Dòng cuối là `✓ Repro react-05 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[A co-useMemo] connect khi gõ 5 ký tự (gồm lần mount): 1; sau khi đổi phòng: 2; phòng cuối: travel
[A bo-useMemo] connect khi gõ 5 ký tự (gồm lần mount): 6; sau khi đổi phòng: 7; phòng cuối: travel
[A sua-goc] connect khi gõ 5 ký tự (gồm lần mount): 1; sau khi đổi phòng: 2; phòng cuối: travel
[B1 mutate + khong-memo] cha hiện "tổng 4"; danh sách con có 4 mục
[B1 mutate + memo] cha hiện "tổng 4"; danh sách con có 3 mục
[B1 bat-bien + memo] cha hiện "tổng 4"; danh sách con có 4 mục
[B2 store khong-memo] hiển thị "Xin chào Bình"
[B2 store + useMemo] hiển thị "Xin chào An"
[C khong-memo] Row render 6 lần qua 6 lần render của cha
[C memo + useCallback] Row render 1 lần qua 6 lần render của cha
[C memo + arrow-inline] Row render 6 lần qua 6 lần render của cha
✓ Repro react-05 đạt kỳ vọng: bỏ useMemo thì effect phụ thuộc object chạy lại mỗi render, sửa gốc thì không cần memo; mutate state và object tự đổi ruột chạy được khi không memo nhưng kẹt UI khi có memo; memo chỉ giảm render khi mọi prop giữ tham chiếu
```

Khi sửa tạm dependency của biến thể `sua-goc` từ `[roomId]` thành `[{ roomId }]`, repro in `✗ A sua-goc: phải connect 1 lần khi gõ, thấy 6` cùng `✗ A sua-goc: đổi phòng phải kết nối lại đúng 1 lần tới travel` và thoát 1.
