# Repro react-28: test bám chi tiết cài đặt vỡ khi refactor, và cảnh báo act

## Mục đích

Chạy component thật (React 19, React Testing Library, user-event, DOM của `jsdom`) để kiểm hai nhóm khẳng định.

**Phần A: độ bền của test qua refactor.** Một ô tìm người dùng (`<label>` "Tên người dùng", nút "Tìm", danh sách "Kết quả") có ba phiên bản:

- `v1`: dùng custom hook `hooks.useUsers` gọi `fetch` trong effect, class CSS `user-list`, `user-item`.
- `v2`: refactor không đổi hành vi: bỏ custom hook, gọi `fetch` trong handler submit, giữ state bằng `useReducer`, đổi class thành `results`, `row`. Người dùng thấy y hệt `v1`.
- `v3`: giống `v1` nhưng hook có lỗi: gửi `?name=` thay vì `?q=`, "máy chủ" bỏ qua tham số lạ và trả về mọi người dùng.

Hai kiểu test chạy trên cả ba phiên bản:

- `T1` (mock hook): thay `hooks.useUsers` bằng stub trả về sẵn một người dùng (tương đương `jest.mock` module hook), rồi đếm phần tử `.user-item` bằng `querySelectorAll`.
- `T2` (hành vi): stub ở tầng request (thay `globalThis.fetch` bằng một "máy chủ" lọc theo `q`), gõ "an" bằng `user.type`, bấm "Tìm" bằng `user.click`, tìm danh sách theo role và tên, đọc các `listitem`. Kỳ vọng thấy "An Nguyễn, Lan Anh".

**Phần B: act.**

- `B1`: giả lập test runner có `beforeAll`, `afterAll`, `afterEach` toàn cục (như Jest, hay Vitest bật `globals: true`). Kiểm RTL đăng ký hook khi được import, và `beforeAll` của nó đặt `IS_REACT_ACT_ENVIRONMENT = true`.
- `B2`: một `Counter`. Bấm bằng `dispatchEvent` thô (ngoài `act`) so với `fireEvent.click` của RTL: đếm cảnh báo "not wrapped in act" và đọc DOM ngay sau khi bấm.
- `B3`: test dừng ở trạng thái "Đang tải…" trong khi `fetch` chưa trả về; sau đó `fetch` mới xong và component cập nhật.
- `B4`: cùng luồng như `B3` nhưng test chờ kết quả bằng `await screen.findAllByRole('listitem')`.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-28 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom`, `@testing-library/react`, `@testing-library/user-event` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `T1` đạt ở `v1`, **vỡ** ở `v2` dù hành vi không đổi (âm tính giả), và **vẫn đạt** ở `v3` dù có lỗi (dương tính giả).
- `T2` đạt ở `v1` và `v2`, **vỡ** ở `v3` (bắt được lỗi gửi sai tham số).
- `B1`: `IS_REACT_ACT_ENVIRONMENT` là `undefined` trước `beforeAll`, là `true` sau đó.
- `B2`: `dispatchEvent` thô sinh ít nhất 1 cảnh báo act và DOM chưa đổi ngay sau khi bấm; `fireEvent.click` của RTL sinh 0 cảnh báo và DOM đã là "Đã bấm 1" ngay sau lời gọi.
- `B3`: ít nhất 1 cảnh báo "An update to UserSearch inside a test was not wrapped in act(...)".
- `B4`: thấy 2 mục, 0 cảnh báo act.
- Dòng cuối là `✓ Repro react-28 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1, @testing-library/react 16.3.3, @testing-library/dom 10.4.2, @testing-library/user-event 14.6.13:

```text
--- Phần A: test vỡ khi refactor ---
[v1] T1 mock hook + class CSS: đạt | T2 hành vi (role, label, stub request): đạt
[v2] T1 mock hook + class CSS: VỠ | T2 hành vi (role, label, stub request): đạt
[v3] T1 mock hook + class CSS: đạt | T2 hành vi (role, label, stub request): VỠ
--- Phần B: act ---
[B1] RTL đăng ký hook của runner: beforeAll 1, afterAll 2, afterEach 2 | IS_REACT_ACT_ENVIRONMENT trước beforeAll = undefined, sau beforeAll = true
[B2] dispatchEvent thô: ngay sau click thấy "Đã bấm 0", cảnh báo act = 1
[B2] fireEvent của RTL: ngay sau click thấy "Đã bấm 1", cảnh báo act = 0
[B3] test dừng ở "Đang tải…" (true), fetch xong sau đó: cảnh báo act = 1
     An update to UserSearch inside a test was not wrapped in act(...).
[B4] await findAllByRole: thấy 2 mục, cảnh báo act = 0
✓ Repro react-28 đạt kỳ vọng: test mock hook và đếm class vỡ khi refactor không đổi hành vi và bỏ lọt lỗi gửi sai tham số; test theo role, label với stub ở tầng request đứng vững qua refactor và bắt được lỗi; RTL tự bọc act, cảnh báo act xuất hiện khi cập nhật xảy ra sau lúc test đã dừng chờ
```

Khi sửa tạm cho `B2` bấm bằng `dispatchEvent` thô thay vì `fireEvent.click` và cho `v3` gửi đúng `?q=`, repro in `✗ v3: T2 phải bắt được lỗi`, `✗ B2: fireEvent của RTL không được sinh cảnh báo act`, `✗ B2: sau fireEvent của RTL, DOM phải cập nhật ngay` và thoát 1.

Ghi chú: stub `globalThis.fetch` ở đây chỉ là cách gọn nhất để chặn ở tầng request trong một script không cài thêm gói. Dự án thật nên dùng thư viện chặn request như Mock Service Worker, vốn không vá `fetch` của ứng dụng.
