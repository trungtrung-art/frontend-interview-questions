# Repro react-21: một Context ôm cả user, theme và giỏ hàng

## Mục đích

Đếm, bằng component thật (React 19, `react-dom/client` trên DOM của `jsdom`, dùng `act`), số lần bốn component đọc context render lại sau hai thao tác:

- **Đổi route**: state `route` của component gốc đổi, dữ liệu user, theme, giỏ hàng không đổi.
- **Thêm món vào giỏ**: chỉ giỏ hàng đổi.

Bốn consumer là `UserMenu` (đọc user), `ThemeSwitch` (đọc theme), `CartBadge` (đọc số món trong giỏ), `AddButton` (chỉ cần hàm `addToCart`). Cả bốn đều bọc `memo` và không nhận prop nào, nên mỗi lần chúng render lại thì lý do duy nhất là context hoặc store. `Page` nhận `route` làm prop, dùng làm đối chứng.

Bốn biến thể:

- `inline`: một context, `value={{ user, theme, cart, addToCart }}` viết inline.
- `memo-value`: một context, value bọc `useMemo`, `addToCart` bọc `useCallback`.
- `split`: tách `UserContext`, `ThemeContext`, `CartContext`, `CartActionsContext` (context hành động chỉ chứa hàm ổn định).
- `store`: store ngoài tự viết (`getState`, `subscribe`, `setState`), mỗi component gọi `useSyncExternalStore` với `getSnapshot` chỉ trả về đúng lát dữ liệu nó cần; `AddButton` không đăng ký nghe store.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-21 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- Mọi biến thể: `Page` render 1 lần khi đổi route, 0 lần khi thêm vào giỏ; badge hiện `1` sau khi thêm.
- `inline`: đổi route làm cả 4 consumer render (dù đã `memo`), thêm vào giỏ cũng 4.
- `memo-value`: đổi route 0 consumer render, thêm vào giỏ vẫn 4 (value thật sự đổi nên mọi consumer của context đó đều render, kể cả `UserMenu`, `ThemeSwitch`).
- `split` và `store`: đổi route 0, thêm vào giỏ chỉ `CartBadge` render (1/4).
- Dòng cuối là `✓ Repro react-21 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[inline] đổi route   -> UserMenu 1, ThemeSwitch 1, CartBadge 1, AddButton 1 | Page 1 (consumer render: 4/4)
[inline] thêm vào giỏ -> UserMenu 1, ThemeSwitch 1, CartBadge 1, AddButton 1 | Page 0 (consumer render: 4/4); badge = 1
[memo-value] đổi route   -> UserMenu 0, ThemeSwitch 0, CartBadge 0, AddButton 0 | Page 1 (consumer render: 0/4)
[memo-value] thêm vào giỏ -> UserMenu 1, ThemeSwitch 1, CartBadge 1, AddButton 1 | Page 0 (consumer render: 4/4); badge = 1
[split] đổi route   -> UserMenu 0, ThemeSwitch 0, CartBadge 0, AddButton 0 | Page 1 (consumer render: 0/4)
[split] thêm vào giỏ -> UserMenu 0, ThemeSwitch 0, CartBadge 1, AddButton 0 | Page 0 (consumer render: 1/4); badge = 1
[store] đổi route   -> UserMenu 0, ThemeSwitch 0, CartBadge 0, AddButton 0 | Page 1 (consumer render: 0/4)
[store] thêm vào giỏ -> UserMenu 0, ThemeSwitch 0, CartBadge 1, AddButton 0 | Page 0 (consumer render: 1/4); badge = 1
✓ Repro react-21 đạt kỳ vọng: value inline làm mọi consumer render lại dù đã memo; useMemo value chỉ cứu trường hợp gốc render mà dữ liệu không đổi; tách context hoặc store ngoài có chọn lát dữ liệu thì thêm vào giỏ chỉ render CartBadge
```

Khi sửa tạm biến thể `memo-value` cho value là object inline (bỏ `useMemo`), repro in `✗ memo-value: đổi route phải làm 0 consumer render, thấy 4` và thoát 1.
