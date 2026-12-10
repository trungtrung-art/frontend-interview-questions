# Repro react-29: prop drilling, composition, Context và compound component

## Mục đích

Render component thật bằng React 19 (`react-dom/client` trên DOM của `jsdom`, dùng `act`) để kiểm ba điều mà câu react-29 dựa vào.

**Phần 1.** Đưa `user` xuống tầng thứ năm (`Page → Sidebar → Panel → Profile → Avatar`) theo bốn cách, rồi đếm số lần mỗi tầng render sau hai thao tác: đổi user (state ở chủ sở hữu dữ liệu đổi) và `Sidebar` tự đổi state riêng (thu gọn).

- `drilling`: mỗi tầng nhận prop `user` và chuyển tiếp xuống.
- `composition`: `App` tạo `<Avatar user={user} />` rồi truyền qua `children` của các tầng bố cục, các tầng giữa không biết `user`.
- `context`: `UserProvider` giữ state `user` và nhận `children`; `Avatar` đọc `useContext(UserContext)`, các tầng giữa không nhận prop.
- `context tự tạo cây`: giống `context`, nhưng `App` giữ state `user` rồi tự tạo `<Page />` bên trong `<UserContext value={user}>` thay vì nhận `children`.

Không component nào bọc `memo`.

**Phần 2.** Component đọc context nhưng render ngoài provider: `useContext` trả về gì, và một hook `useUser` tự kiểm `null` rồi ném lỗi có thông báo rõ.

**Phần 3.** Compound component `Tabs` làm theo hai cách, với một tab bị người dùng bọc trong component riêng `IconTab` (thêm icon):

- `cloneElement`: `Tabs` dùng `Children.map` + `cloneElement` bơm `selected`, `onSelect` vào con trực tiếp.
- `context`: `Tabs` cung cấp `active`, `setActive` qua context, `Tab` tự đọc.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-29 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `drilling`: đổi user làm cả 5 tầng render; `Sidebar` thu gọn làm `Sidebar`, `Panel`, `Profile`, `Avatar` render (4).
- `composition`: đổi user vẫn làm cả 5 tầng render (vì `App` tạo mọi element); `Sidebar` thu gọn chỉ render `Sidebar` (1), `children` được giữ nguyên.
- `context`: đổi user chỉ render `Avatar` (1/5) vì `Page` là `children` của provider; `Sidebar` thu gọn vẫn render 4 tầng dưới nó.
- `context tự tạo cây`: đổi user làm cả 5 tầng render, vì `App` render lại và tạo element `Page` mới, dù chỉ `Avatar` đọc context.
- Ngoài provider: `useContext` trả về `defaultValue` là `null`; `useUser` ném `useUser phải nằm trong <UserProvider>`.
- `Tabs` bằng `cloneElement`: không tab nào được chọn, vì `IconTab` nhận prop bơm vào nhưng không chuyển tiếp. `Tabs` bằng context: tab `★ Hóa đơn` được chọn đúng.
- Dòng cuối là `✓ Repro react-29 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[drilling] đổi user        -> Page 1, Sidebar 1, Panel 1, Profile 1, Avatar 1; avatar = Bình
[drilling] Sidebar thu gọn -> Page 0, Sidebar 1, Panel 1, Profile 1, Avatar 1
[composition] đổi user        -> Page 1, Sidebar 1, Panel 1, Profile 1, Avatar 1; avatar = Bình
[composition] Sidebar thu gọn -> Page 0, Sidebar 1, Panel 0, Profile 0, Avatar 0
[context] đổi user        -> Page 0, Sidebar 0, Panel 0, Profile 0, Avatar 1; avatar = Bình
[context] Sidebar thu gọn -> Page 0, Sidebar 1, Panel 1, Profile 1, Avatar 1
[context tự tạo cây] đổi user        -> Page 1, Sidebar 1, Panel 1, Profile 1, Avatar 1; avatar = Bình
[context tự tạo cây] Sidebar thu gọn -> Page 0, Sidebar 1, Panel 1, Profile 1, Avatar 1
[ngoài provider] useContext trả về: null
[ngoài provider] hook useUser có kiểm: useUser phải nằm trong <UserProvider>
[tabs cloneElement] tab đang chọn (mặc định b): []
[tabs context]      tab đang chọn (mặc định b): ["★ Hóa đơn"]
✓ Repro react-29 đạt kỳ vọng: drilling và composition đều render lại 5/5 tầng khi chủ dữ liệu đổi user; composition giữ nguyên children khi Sidebar tự đổi state (1 tầng); context có provider nhận children chỉ render Avatar (1/5), còn provider tự tạo cây thì 5/5; ngoài provider useContext trả về defaultValue null; Tabs bằng cloneElement hỏng khi Tab bị bọc, Tabs bằng context vẫn đúng
```

Kiểm chiều ngược: khi sửa tạm hai kỳ vọng "5 tầng" (composition và context tự tạo cây) thành giá trị sai, repro in hai dòng `✗ composition: …` và `✗ context tự tạo cây: …` rồi thoát 1; trả lại như cũ thì thoát 0.
