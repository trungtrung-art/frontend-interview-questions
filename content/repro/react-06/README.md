# Repro react-06: bộ đếm setInterval trong useEffect

## Mục đích

Cho thấy bằng số đo vì sao bộ đếm `setInterval` trong `useEffect(…, [])` đứng ở 1, vì sao thêm `count` vào dependency thì interval bị hủy và tạo lại sau mỗi lần đếm, và ba cách sửa (updater function, `useEffectEvent`, ref giữ callback mới nhất) khác nhau ở đâu.

Repro render component thật bằng React 19 (`react-dom/client`) trên DOM của `jsdom`, dùng `act` của React. Đồng hồ là giả: component gọi `clock.setInterval` / `clock.clearInterval` thay cho hàm của trình duyệt, repro tự đẩy thời gian và đếm số interval được tạo, bị hủy, còn chạy. Vì vậy kết quả tất định, không phụ thuộc tốc độ máy.

Các biến thể, tất cả dùng `setInterval(…, 1000)`:

- `deps-rong`: `setCount(count + step)` trong effect có dependency `[]` (bẫy stale closure).
- `them-count`: cùng callback, nhưng effect có dependency `[count, step]`.
- `updater`: `setCount((c) => c + step)` trong effect `[]`.
- `effect-event`: interval gọi một Effect Event tạo bằng `useEffectEvent`, bên trong là `setCount(count + step)`.
- `ref`: interval gọi `savedTick.current()`, ref được cập nhật trong một effect chạy sau mỗi render.
- `thieu-cleanup`: effect `[]` tạo interval nhưng không trả về hàm cleanup.

Bốn kịch bản:

1. Chạy 5 giây, không ai bấm gì.
2. Người dùng bấm nút `+10` (đổi `count` từ event handler) ở mốc 900 ms, xem lần tăng tự động đầu tiên rơi vào lúc nào.
3. Đổi `step` từ 1 lên 5 ở mốc 2 giây, chạy thêm 2 giây.
4. Bọc trong `<StrictMode>` (bản development của React), chạy 5 giây.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Khi sửa tạm biến thể `updater` thành `setCount(count + step)`, repro in `✗ updater phải ra 5, thấy 1` (cùng hai dòng `✗` khác) và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-06 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- Kịch bản 1: `deps-rong` đứng ở 1 với đúng 1 interval. `them-count` ra 5 nhưng tạo 6 interval và hủy 5. `updater`, `effect-event`, `ref` ra 5 và chỉ tạo 1 interval.
- Kịch bản 2: `updater` tăng lần đầu lúc 1000 ms. `them-count` bị lùi nhịp tới 1900 ms vì lần bấm ở 900 ms làm effect hủy và tạo lại interval.
- Kịch bản 3: `deps-rong` vẫn là 1. `updater` ra 4 vì `step` trong closure vẫn là 1. `effect-event` và `ref` ra 12 (1 + 1 + 5 + 5) với 1 interval.
- Kịch bản 4: `updater` ra 5, interval được tạo 2 lần, còn 1 chạy. `thieu-cleanup` đếm gấp đôi (10) vì còn 2 interval chạy.
- Dòng cuối là `✓ Repro react-06 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, React 19.3.1, jsdom 31, Windows 11:

```text
[5 giây] deps-rong    count = 1, interval tạo 1, hủy 0
[5 giây] them-count   count = 5, interval tạo 6, hủy 5
[5 giây] updater      count = 5, interval tạo 1, hủy 0
[5 giây] effect-event count = 5, interval tạo 1, hủy 0
[5 giây] ref          count = 5, interval tạo 1, hủy 0
[bấm +10 lúc 900 ms] them-count   lần tăng tự động đầu tiên lúc 1900 ms, count = 11
[bấm +10 lúc 900 ms] updater      lần tăng tự động đầu tiên lúc 1000 ms, count = 12
[đổi step lúc 2 giây] deps-rong    count = 1, interval tạo 1
[đổi step lúc 2 giây] updater      count = 4, interval tạo 1
[đổi step lúc 2 giây] effect-event count = 12, interval tạo 1
[đổi step lúc 2 giây] ref          count = 12, interval tạo 1
[Strict Mode, 5 giây] updater       count = 5, interval tạo 2, còn chạy 1
[Strict Mode, 5 giây] thieu-cleanup count = 10, interval tạo 2, còn chạy 2
✓ Repro react-06 đạt kỳ vọng: deps rỗng kẹt ở 1, thêm count tạo lại interval và lùi nhịp, updater/Effect Event/ref giữ một interval
```
