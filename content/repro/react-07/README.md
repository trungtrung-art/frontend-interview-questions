# Repro react-07: object options trong dependency của effect WebSocket, và cái giá của việc tắt exhaustive-deps

## Mục đích

Cho thấy một effect kết nối WebSocket có dependency là object `options` tạo trong thân component sẽ ngắt và nối lại sau **mỗi** lần re-render, kể cả re-render không liên quan (gõ vào ô soạn tin). Cho thấy cách "sửa" bằng tắt `react-hooks/exhaustive-deps` và để `[]` hết nối lại nhưng sinh lỗi stale closure: UI đã sang phòng khác mà kết nối vẫn kẹt ở phòng cũ, và handler tin nhắn đọc `isMuted` cũ. Cuối cùng so các cách bỏ dependency đúng.

Repro render component thật bằng React 19 (`react-dom/client`) trên DOM của `jsdom`, dùng `act` của React. Server WebSocket là giả: nó đếm số lần `connect`, `disconnect`, ghi phòng đang nối và cho repro đẩy tin vào mọi kết nối đang mở. Repro không bọc `<StrictMode>`, nên khi mount chỉ có 1 kết nối (có Strict Mode thì development sẽ thêm một vòng setup và cleanup).

Kịch bản giống nhau cho mọi biến thể:

1. Mount phòng `general`.
2. Ba lần re-render không liên quan tới kết nối (gõ 3 ký tự vào state `draft`; với `primitive-tu-props` là cha re-render 3 lần).
3. Bật `isMuted`, server đẩy tin `a`.
4. Đổi sang phòng `travel`.
5. Unmount.

Các biến thể:

- `object-trong-than`: `const options = { serverUrl, roomId }` trong thân component, deps `[options]`.
- `tat-lint`: như trên nhưng `// eslint-disable-next-line react-hooks/exhaustive-deps` và deps `[]`; handler tin nhắn đọc `isMuted`.
- `object-trong-effect`: tạo `options` bên trong effect, deps `[roomId]`.
- `use-memo`: `useMemo(() => ({ serverUrl, roomId }), [roomId])`, deps `[options]`.
- `primitive-tu-props`: cha truyền object `options` mới ở mỗi lần render, con tách `serverUrl`, `roomId` ra ngoài effect, deps `[serverUrl, room]`.
- `effect-event`: handler tin nhắn bọc trong `useEffectEvent`, đọc `isMuted` mới nhất, deps `[roomId]`.
- `effect-event-trong-deps`: bẫy, đưa hàm trả về từ `useEffectEvent` vào deps.
- `ref-moi-nhat`: mẫu cho dự án chưa có `useEffectEvent`: một effect không có deps gán `isMutedRef.current = isMuted` sau mỗi render, handler tin nhắn đọc `isMutedRef.current`, effect kết nối có deps `[roomId]`.

Phần race chạy riêng, với component `RaceRoom` có handler đẩy tin vào state `messages`: mount phòng `general`, đổi sang `travel`, rồi gọi listener của kết nối `general` cũ (đã `disconnect()`) với tin `cu`, mô phỏng một thư viện vẫn gọi listener cho tin đang trên đường sau khi đã ngắt; sau đó server đẩy tin `moi` vào kết nối đang mở. Hai biến thể:

- `race-chi-disconnect`: cleanup chỉ gọi `disconnect()`.
- `race-co-ignore`: effect có `let ignore = false`, cleanup đặt `ignore = true` trước khi `disconnect()`, handler bỏ qua tin khi `ignore` là `true`.

Server giả không chứng minh thư viện thật nào có hành vi gọi listener sau khi ngắt; repro chỉ cho thấy hậu quả nếu nó xảy ra và cờ `ignore` chặn được.

Ngoài ra, biến thể `object-trong-than` và `object-trong-effect` ghi mảng deps ở mỗi lần render. Repro so `Object.is` dependency đầu tiên giữa mỗi lần re-render do gõ phím và lần render ngay trước, giống cách tài liệu `useEffect` gợi ý để khoanh vùng (log deps rồi so `Object.is(temp1[0], temp2[0])`).

## Lệnh chạy

```bash
cd content/repro/react-07 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `object-trong-than`: sau 3 lần re-render đã có 4 kết nối (nối lại mỗi lần), bật mute thêm 1, đổi phòng thêm 1, tổng 6.
- `tat-lint`: chỉ 1 kết nối suốt kịch bản. Màn hình hiện `travel` nhưng kết nối đang mở vẫn là `general`. Đã mute mà tin `a` vẫn phát âm thanh, vì handler đọc `isMuted = false` của lần render đầu.
- `object-trong-effect`, `use-memo`, `primitive-tu-props`, `effect-event`: re-render và bật mute không nối lại; đổi phòng thì nối `travel`; tổng đúng 2 kết nối, 2 lần ngắt.
- `effect-event`: đã mute thì không phát âm thanh.
- `effect-event-trong-deps`: nối lại sau mỗi lần render như `object-trong-than`, vì hàm trả về từ `useEffectEvent` không giữ danh tính giữa các lần render.
- `ref-moi-nhat`: như `effect-event`: re-render và bật mute không nối lại, tổng 2 kết nối, đã mute thì không phát âm thanh.
- `race-chi-disconnect`: màn hình là `travel | general:cu,travel:moi`, tức tin cũ của phòng `general` lọt vào UI phòng `travel`.
- `race-co-ignore`: màn hình là `travel | travel:moi`, tin cũ bị bỏ.
- Mọi biến thể: sau unmount không còn kết nối mở.
- Dòng `[do-dependency]`: `Object.is` của `options` tạo trong thân component là `false` ở cả 3 lần gõ; của `roomId` (khi object tạo trong effect) là `true` ở cả 3 lần.
- Dòng cuối là `✓ Repro react-07 đạt kỳ vọng…`, mã thoát 0. Sai kỳ vọng thì in `✗ …` và thoát 1.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1:

```text
[object-trong-than] kết nối sau mount: 1, sau 3 lần re-render: 4, sau bật mute: 5, tổng kết nối: 6; phòng đang nối sau khi UI đổi sang "travel": [travel]; màn hình: "travel | xyz"; âm thanh đã phát khi đã mute: []; kết nối còn mở sau unmount: 0
[tat-lint] kết nối sau mount: 1, sau 3 lần re-render: 1, sau bật mute: 1, tổng kết nối: 1; phòng đang nối sau khi UI đổi sang "travel": [general]; màn hình: "travel | xyz"; âm thanh đã phát khi đã mute: [a]; kết nối còn mở sau unmount: 0
[object-trong-effect] kết nối sau mount: 1, sau 3 lần re-render: 1, sau bật mute: 1, tổng kết nối: 2; phòng đang nối sau khi UI đổi sang "travel": [travel]; màn hình: "travel | xyz"; âm thanh đã phát khi đã mute: []; kết nối còn mở sau unmount: 0
[use-memo] kết nối sau mount: 1, sau 3 lần re-render: 1, sau bật mute: 1, tổng kết nối: 2; phòng đang nối sau khi UI đổi sang "travel": [travel]; màn hình: "travel | xyz"; âm thanh đã phát khi đã mute: []; kết nối còn mở sau unmount: 0
[primitive-tu-props] kết nối sau mount: 1, sau 3 lần re-render: 1, sau bật mute: 1, tổng kết nối: 2; phòng đang nối sau khi UI đổi sang "travel": [travel]; màn hình: "travel | "; âm thanh đã phát khi đã mute: []; kết nối còn mở sau unmount: 0
[effect-event] kết nối sau mount: 1, sau 3 lần re-render: 1, sau bật mute: 1, tổng kết nối: 2; phòng đang nối sau khi UI đổi sang "travel": [travel]; màn hình: "travel | xyz"; âm thanh đã phát khi đã mute: []; kết nối còn mở sau unmount: 0
[effect-event-trong-deps] kết nối sau mount: 1, sau 3 lần re-render: 4, sau bật mute: 5, tổng kết nối: 6; phòng đang nối sau khi UI đổi sang "travel": [travel]; màn hình: "travel | xyz"; âm thanh đã phát khi đã mute: []; kết nối còn mở sau unmount: 0
[ref-moi-nhat] kết nối sau mount: 1, sau 3 lần re-render: 1, sau bật mute: 1, tổng kết nối: 2; phòng đang nối sau khi UI đổi sang "travel": [travel]; màn hình: "travel | xyz"; âm thanh đã phát khi đã mute: []; kết nối còn mở sau unmount: 0
[do-dependency] Object.is(dependency lần render trước, lần sau) qua 3 lần gõ: options tạo trong thân component: [false, false, false]; roomId (object tạo trong effect): [true, true, true]
[race-chi-disconnect] tin của general tới kết nối cũ sau khi đổi sang travel; màn hình: "travel | general:cu,travel:moi"
[race-co-ignore] tin của general tới kết nối cũ sau khi đổi sang travel; màn hình: "travel | travel:moi"
✓ Repro react-07 đạt kỳ vọng: object tạo trong thân component làm effect nối lại sau mỗi re-render; tắt lint với [] hết nối lại nhưng kẹt ở phòng cũ và đọc isMuted cũ; tạo object trong effect, useMemo, tách giá trị nguyên thủy hay useEffectEvent đều chỉ nối lại khi đổi phòng; đưa Effect Event vào deps thì nối lại mỗi lần render
```

Khi sửa tạm deps của biến thể `object-trong-effect` từ `[roomId]` thành `[]`, repro in `✗ object-trong-effect: phải có đúng 2 kết nối (general, travel) và 2 lần ngắt, thấy 1/1` và `✗ object-trong-effect: phải nối phòng travel, thấy general`, rồi thoát 1. Khi sửa tạm dòng ghi deps của `object-trong-effect` thành một object mới mỗi lần render, repro in `✗ object-trong-effect: roomId phải giữ nguyên qua các lần gõ (Object.is true), thấy [false,false,false]` và thoát 1. Khi sửa tạm handler của `race-co-ignore` cho không kiểm `ignore` và handler của `ref-moi-nhat` cho luôn phát âm thanh, repro in `✗ ref-moi-nhat: handler đọc ref đã cập nhật nên đã mute thì không phát âm thanh, thấy [a]` và `✗ race-co-ignore: cờ ignore phải chặn tin cũ của general, thấy "travel | general:cu,travel:moi"`, rồi thoát 1.
