# Repro react-19: "use client" là ranh giới module

## Mục đích

Cho thấy bằng một build thật (Vite có trong `package.json` của repo) rằng `'use client'` đánh dấu cả module và mọi phụ thuộc bắc cầu của nó là code client, không chỉ một component, và cách đặt ranh giới quyết định những gì vào bundle client.

Repro dựng một app nhỏ trong thư mục tạm, gồm: `page.jsx` (điểm vào phía server), `Layout.jsx`, `BaiViet.jsx` (không có directive, dùng thư viện nặng), `MenuDieuHuong.jsx` (không có directive) và `lib/markdown-nang.js` (thư viện "nặng" giả lập: một bảng 1500 mục được dùng thật). Ba biến thể:

- `use-client-o-layout`: `Layout.jsx` có `'use client'` vì cần một `useState` cho nút thu gọn sidebar, và import `BaiViet`, `MenuDieuHuong`.
- `day-ranh-gioi-xuong-la`: `Layout.jsx` không có directive; chỉ `KhungThuGon.jsx` có `'use client'` và giữ `useState`. Layout truyền `<MenuDieuHuong />` qua prop `sidebar` và `<BaiViet />` qua `children`.
- `client-import-component-server`: `KhungThuGon.jsx` có `'use client'` nhưng tự import `BaiViet` và `MenuDieuHuong`.

Cách tìm module client theo đúng quy tắc của react.dev (trang `'use client'`): đi từ `page.jsx` theo các `import` tương đối; gặp module có `'use client'` ở đầu file thì đó là ranh giới, ghi nhận làm điểm vào client và không đi tiếp ở phía server. Sau đó build các điểm vào client bằng Vite (`write: false`, `minify: true`, `react` để external) và đọc `moduleIds` của từng chunk để biết module nào nằm trong bundle client. Phần "tìm ranh giới" là mô hình của repro theo tài liệu, không phải code của một framework cụ thể; phần "phụ thuộc bắc cầu vào bundle" là kết quả build thật.

Phần 2 chạy `node --conditions=react-server` (điều kiện export mà gói `react` khai báo cho môi trường Server Components) và in kiểu của vài API trong `react`, so với khi chạy không có điều kiện đó.

Giới hạn:

- Repro không chạy Server Components hay serialize props thật (repo không có gói `react-server-dom-*`). Phần "hàm không qua được ranh giới" trong bài dựa trên tài liệu react.dev và mã nguồn `ReactFlightServer.js`, không dựa trên repro này.
- Kích thước là byte của code đã minify, chưa gzip, không tính `react`. Con số tuyệt đối phụ thuộc thư viện giả lập; repro chỉ khẳng định tỉ lệ lớn hơn 20 lần và danh sách module.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-19 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần các gói `vite` và `react` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `use-client-o-layout`: điểm vào client là `Layout.jsx`; bundle client chứa `Layout.jsx`, `BaiViet.jsx`, `MenuDieuHuong.jsx` và `lib/markdown-nang.js`, dù ba file sau không có directive.
- `day-ranh-gioi-xuong-la`: điểm vào client là `KhungThuGon.jsx`; bundle client chỉ chứa `KhungThuGon.jsx`. `BaiViet` và thư viện nặng ở lại phía server.
- `client-import-component-server`: bundle client lại chứa `BaiViet.jsx`, `MenuDieuHuong.jsx` và thư viện nặng.
- Bundle của hai biến thể sai lớn hơn 20 lần bundle của `day-ranh-gioi-xuong-la`.
- Với `--conditions=react-server`: `useState`, `useEffect`, `useContext`, `createContext`, `useReducer` là `undefined`; `use`, `cache`, `useId` là `function`. Không có điều kiện đó thì cả tám đều là `function`.
- Dòng cuối là `✓ Repro react-19 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, vite 8.3.8:

```text
[use-client-o-layout] điểm vào client: Layout.jsx; module trong bundle client: BaiViet.jsx, Layout.jsx, MenuDieuHuong.jsx, lib/markdown-nang.js; 83820 byte (đã minify, chưa gzip, không tính react)
[day-ranh-gioi-xuong-la] điểm vào client: KhungThuGon.jsx; module trong bundle client: KhungThuGon.jsx; 256 byte (đã minify, chưa gzip, không tính react)
[client-import-component-server] điểm vào client: KhungThuGon.jsx; module trong bundle client: BaiViet.jsx, KhungThuGon.jsx, MenuDieuHuong.jsx, lib/markdown-nang.js; 83820 byte (đã minify, chưa gzip, không tính react)
[react-server] {"useState":"undefined","useEffect":"undefined","useContext":"undefined","createContext":"undefined","useReducer":"undefined","use":"function","cache":"function","useId":"function"}
[mặc định]    {"useState":"function","useEffect":"function","useContext":"function","createContext":"function","useReducer":"function","use":"function","cache":"function","useId":"function"}
✓ Repro react-19 đạt kỳ vọng: "use client" ở layout kéo cả BaiViet, MenuDieuHuong và thư viện nặng vào bundle client (83820 byte); đẩy ranh giới xuống KhungThuGon và truyền phần server qua children chỉ còn 256 byte; module client tự import component server thì kéo lại tất cả (83820 byte); dưới điều kiện react-server, React không export useState, useEffect, useContext, createContext, useReducer
```

Khi sửa tạm `KhungThuGon.jsx` của biến thể `day-ranh-gioi-xuong-la` để import `BaiViet.jsx`, repro in `✗ day-ranh-gioi-xuong-la: bundle client chỉ được có KhungThuGon.jsx, thấy BaiViet.jsx,KhungThuGon.jsx,lib/markdown-nang.js` cùng hai dòng `✗` về tỉ lệ kích thước, rồi thoát 1.
