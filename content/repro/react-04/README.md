# Repro react-04: memo vẫn render lại vì prop đổi tham chiếu

## Mục đích

Cho thấy `memo` không chặn được lần render lại khi cha truyền một object `style` và một hàm `onSelect` viết inline, vì mỗi lần cha render hai prop này là tham chiếu mới, và phép so mặc định của `memo` là `Object.is` trên từng prop. Đồng thời so sánh các cách sửa và hai cái bẫy.

Repro render component thật bằng React 19 (`react-dom/client`) trên DOM của `jsdom`, dùng `act` của React. Cha có một ô tìm kiếm, mỗi lần "gõ" một ký tự là một lần cha cập nhật state. `ProductList` render 300 dòng. Repro không đo thời gian, chỉ đếm số lần `ProductList` và các dòng render, và ghi prop nào đổi tham chiếu so với lần render trước (so bằng `Object.is`, giống mục "Props changed" của React DevTools). Vì vậy kết quả tất định.

Kịch bản chung: mount, rồi gõ 3 ký tự `a`, `b`, `c`.

- `memo + props inline`: đúng đề bài, `memo(ProductList)`, `style={{ padding: 8 }}`, `onSelect={(id) => setSelected(id)}`.
- `memo + chỉ useCallback`: bọc `onSelect` bằng `useCallback`, `style` vẫn inline.
- `memo + useMemo + useCallback`: `style` qua `useMemo`, `onSelect` qua `useCallback`.
- `arePropsEqual bỏ qua hàm`: bẫy, hàm so tự viết chỉ so `items` và `style`, bỏ qua `onSelect`. `onSelect` inline gửi analytics kèm `query` hiện tại. Sau khi gõ `abc`, repro bấm nút của dòng 5.
- `memo so mặc định, onSelect đọc query`: cùng `onSelect` như trên nhưng dùng phép so mặc định, để đối chiếu.
- `useCallback phụ thuộc [query]`: `onSelect` cần `query` nên `useCallback` khai đúng dependency `[query]`.
- `ref giữ query mới nhất`: `query` được chép vào một ref trong `useLayoutEffect` (sau commit, không ghi ref trong lúc render), `onSelect` là `useCallback` với dependency rỗng và đọc `queryRef.current` khi được bấm.
- `tách state xuống, không memo`: `query` nằm trong component `SearchBox` riêng, `ProductList` không có `memo`, props vẫn inline.
- `tách state xuống + ref do cha sở hữu`: cha (`CatalogPage`) tạo `draftRef = useRef('')` và truyền xuống `SearchBox`. `SearchBox` ghi từ khóa vào `draftRef.current` ngay trong event handler gõ phím, rồi mới cập nhật state của riêng nó. `onSelect` inline ở cha đọc `draftRef.current` khi được bấm. `ProductList` không có `memo`. Sau khi gõ `abc`, repro bấm nút của dòng 5 và đếm số lần cha render.
- `memo + children JSX`: component được `memo` nhận `children` là phần tử JSX tạo trong cha.
- `memo + context đổi`: props ổn định nhưng component đọc một context, cha đổi giá trị context 3 lần.
- `tô sáng dòng`: cha giữ `selectedId`, `onSelect` ổn định qua `useCallback`, mỗi dòng là `ProductRow` bọc `memo`. Hai biến thể: truyền `selectedId` cho mọi dòng, hoặc truyền `isSelected` (boolean `item.id === selectedId`). Repro bấm dòng 5 rồi dòng 7 và đếm số lượt render dòng sau mỗi lần bấm.
- `Profiler` ở ba bản build: `run.mjs` chạy `profiler-build.mjs` trong tiến trình con với `NODE_ENV` khác nhau, render một `<Profiler>` hai lần và đếm số lần `onRender` được gọi: `react-dom/client` ở development, `react-dom/client` ở production, `react-dom/profiling` ở production.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-04 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `memo + props inline`: render lại 3 lần sau 3 lần gõ, tổng 1200 lượt render dòng (300 dòng × 4 lần), prop đổi là `onSelect` và `style`.
- `memo + chỉ useCallback`: vẫn render lại 3 lần, prop đổi chỉ còn `style`. Một prop luôn mới là đủ phá `memo`.
- `memo + useMemo + useCallback`: không render lại lần nào, chỉ 300 lượt render dòng khi mount.
- `arePropsEqual bỏ qua hàm`: không render lại, nhưng bấm dòng 5 sau khi gõ `abc` thì `onSelect` thấy `query = ""`: dòng vẫn giữ hàm của lần render đầu (stale closure).
- `memo so mặc định, onSelect đọc query`: render lại 3 lần, và `onSelect` thấy `query = "abc"`.
- `useCallback phụ thuộc [query]`: vẫn render lại 3 lần (prop đổi là `onSelect`, vì `query` đổi mỗi lần gõ), `onSelect` thấy `"abc"`.
- `ref giữ query mới nhất`: không render lại, và `onSelect` vẫn thấy `"abc"`.
- `tách state xuống, không memo`: `ProductList` không render lại dù không có `memo` và props vẫn inline, vì cha của nó không còn render khi gõ.
- `tách state xuống + ref do cha sở hữu`: `ProductList` không render lại, `CatalogPage` chỉ render 1 lần (lúc mount), và `onSelect` vẫn thấy `query = "abc"`.
- `memo + children JSX`: render lại 3 lần, prop đổi là `children`.
- `memo + context đổi`: render lại 3 lần dù không prop nào đổi tham chiếu.
- `tô sáng dòng, truyền selectedId`: mỗi lần bấm render lại 300 dòng, vì prop `selectedId` của mọi dòng đều đổi.
- `tô sáng dòng, truyền isSelected`: lần bấm đầu render 1 dòng (dòng 5), lần bấm sau render 2 dòng (dòng 5 bỏ chọn, dòng 7 được chọn). Cả hai biến thể đều tô sáng đúng dòng 7.
- `Profiler`: development gọi `onRender` 2 lần; production với `react-dom/client` gọi 0 lần (cây vẫn render đủ 3 dòng); production với `react-dom/profiling` gọi 2 lần.
- Dòng cuối là `✓ Repro react-04 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[memo + props inline] component con render khi mount: 1, render lại sau 3 lần gõ: 3; tổng lượt render dòng: 1200; prop đổi tham chiếu: onSelect,style
[memo + chỉ useCallback] component con render khi mount: 1, render lại sau 3 lần gõ: 3; tổng lượt render dòng: 1200; prop đổi tham chiếu: style
[memo + useMemo + useCallback] component con render khi mount: 1, render lại sau 3 lần gõ: 0; tổng lượt render dòng: 300; prop đổi tham chiếu: (không)
[arePropsEqual bỏ qua hàm] component con render khi mount: 1, render lại sau 3 lần gõ: 0; tổng lượt render dòng: 300; prop đổi tham chiếu: (không)
[arePropsEqual bỏ qua hàm] bấm dòng 5 sau khi gõ "abc": onSelect thấy query = ""
[memo so mặc định, onSelect đọc query] component con render khi mount: 1, render lại sau 3 lần gõ: 3; tổng lượt render dòng: 1200; prop đổi tham chiếu: onSelect
[memo so mặc định, onSelect đọc query] bấm dòng 5 sau khi gõ "abc": onSelect thấy query = "abc"
[useCallback phụ thuộc [query]] component con render khi mount: 1, render lại sau 3 lần gõ: 3; tổng lượt render dòng: 1200; prop đổi tham chiếu: onSelect
[useCallback phụ thuộc [query]] bấm dòng 5 sau khi gõ "abc": onSelect thấy query = "abc"
[ref giữ query mới nhất] component con render khi mount: 1, render lại sau 3 lần gõ: 0; tổng lượt render dòng: 300; prop đổi tham chiếu: (không)
[ref giữ query mới nhất] bấm dòng 5 sau khi gõ "abc": onSelect thấy query = "abc"
[tách state xuống, không memo] component con render khi mount: 1, render lại sau 3 lần gõ: 0; tổng lượt render dòng: 300; prop đổi tham chiếu: (không)
[tách state xuống + ref do cha sở hữu] component con render khi mount: 1, render lại sau 3 lần gõ: 0; tổng lượt render dòng: 300; prop đổi tham chiếu: (không)
[tách state xuống + ref do cha sở hữu] bấm dòng 5 sau khi gõ "abc": onSelect thấy query = "abc"; CatalogPage render tổng cộng: 1 lần
[memo + children JSX] component con render khi mount: 1, render lại sau 3 lần gõ: 3; tổng lượt render dòng: 0; prop đổi tham chiếu: children
[memo + context đổi] component con render khi mount: 1, render lại sau 3 lần gõ: 3; tổng lượt render dòng: 1200; prop đổi tham chiếu: (không)
[tô sáng dòng, truyền selectedId] bấm dòng 5 rồi dòng 7: số lượt render dòng sau mỗi lần bấm: 300, 300; dòng đang tô sáng: Sản phẩm 7
[tô sáng dòng, truyền isSelected] bấm dòng 5 rồi dòng 7: số lượt render dòng sau mỗi lần bấm: 1, 2; dòng đang tô sáng: Sản phẩm 7
[Profiler development, react-dom/client] onRender được gọi 2 lần sau 2 commit; số dòng đã render: 3
[Profiler production, react-dom/client] onRender được gọi 0 lần sau 2 commit; số dòng đã render: 3
[Profiler production, react-dom/profiling] onRender được gọi 2 lần sau 2 commit; số dòng đã render: 3
✓ Repro react-04 đạt kỳ vọng: object/hàm inline làm memo vô dụng; một prop luôn mới là đủ; useMemo + useCallback hoặc tách state xuống thì ProductList không render lại, tách state xuống kèm ref do cha sở hữu vẫn gửi đúng từ khóa; arePropsEqual bỏ qua hàm làm onSelect đọc state cũ; useCallback phụ thuộc [query] vẫn render lại, ref giữ giá trị mới nhất thì không; children JSX và context vẫn làm memo render lại; onRender của Profiler tắt ở production, bật ở react-dom/profiling
```

Với `memo + children JSX`, "tổng lượt render dòng: 0" là đúng: component đó không render dòng sản phẩm nào.

Khi sửa tạm biến thể `memo + useMemo + useCallback` cho `style` thành object inline, repro in `✗ memo + useMemo + useCallback phải không render lại, thấy 3` và `✗ memo + useMemo + useCallback phải chỉ render 300 lượt dòng khi mount, thấy 1200`, rồi thoát 1. Khi sửa tạm `SearchBox` của biến thể `tách state xuống + ref do cha sở hữu` cho không ghi `draftRef.current`, repro in `✗ tách state xuống + ref: onSelect phải thấy "abc", thấy ""` và thoát 1. Khi sửa tạm biến thể `truyền isSelected` cho truyền thêm `selectedId` xuống mọi dòng, repro in `✗ truyền isSelected: lần bấm đầu phải render 1 dòng, lần sau 2 dòng, thấy 300, 300` và thoát 1.
