# Repro react-08: useEffectEvent tách theme khỏi dependency của effect kết nối chat

## Mục đích

Kiểm bằng React 19 thật (render trong jsdom) các khẳng định của câu react-08:

- Khai `theme` làm dependency, hoặc bọc hàm log bằng `useCallback` rồi đưa vào dependency, thì mỗi lần đổi theme là ngắt và kết nối lại phòng chat.
- Tắt lint, chỉ để `[roomId]`, thì không kết nối lại nhưng callback gửi analytics với theme cũ (stale closure) nếu theme đổi trong lúc đang kết nối.
- Đọc theme trong Effect Event (`useEffectEvent`) thì không kết nối lại, analytics nhận theme mới nhất, còn đổi `roomId` vẫn kết nối lại.
- Đưa Effect Event vào dependency thì effect chạy lại ở mọi lần render, vì identity của nó đổi mỗi lần render.
- Gọi Effect Event trong lúc render thì React ném lỗi.
- Với logic bất đồng bộ, giá trị đọc bên trong Effect Event là giá trị mới nhất, còn tham số truyền vào giữ giá trị của lần effect đã chạy.

Kết nối chat là đối tượng giả: repro tự quyết lúc nào sự kiện `connected` tới, nên kết quả tất định và không cần mạng.

## Lệnh chạy

```bash
cd content/repro/react-08
node run.mjs
```

Hoặc từ gốc repo: `npm run repro`.

## Kết quả kỳ vọng

- Kịch bản 1 (đổi theme 3 lần sau khi đã kết nối): `theo-deps` và `use-callback` có 4 lần connect, `effect-event` có 1 lần.
- Kịch bản 2 (đổi theme trong lúc đang kết nối): `tat-lint` gửi `light` (theme cũ), `effect-event` gửi `dark` (theme mới nhất), cả hai chỉ 1 lần connect.
- Kịch bản 3: `effect-event` đổi phòng `general` → `travel` thì kết nối lại (2 lần connect).
- Kịch bản 4: Effect Event nằm trong dependency, render lại 2 lần với cùng props thì có 3 lần connect.
- Kịch bản 5: identity của Effect Event khác nhau giữa hai lần render.
- Kịch bản 6: gọi Effect Event lúc render ném lỗi "A function wrapped in useEffectEvent can't be called during rendering."
- Kịch bản 7: tham số là `general`, giá trị đọc bên trong là `travel`.
- In `✓ Mọi kỳ vọng đều đúng` và thoát 0. Sai kỳ vọng nào thì in `✗ …` và thoát 1.

## Output mẫu

Node v22.15.1, React 19.3.1:

```text
Kịch bản 1: kết nối phòng general, rồi đổi theme 3 lần
  theo-deps      connect=4 (gồm cả lần unmount cuối: disconnect=4)
  use-callback   connect=4 (gồm cả lần unmount cuối: disconnect=4)
  effect-event   connect=1 (gồm cả lần unmount cuối: disconnect=1)
Kịch bản 2: đổi theme light → dark trong lúc đang kết nối, rồi connected tới
  tat-lint       connect=1 theme gửi analytics=light
  effect-event   connect=1 theme gửi analytics=dark
Kịch bản 3: effect-event, đổi phòng general → travel: connect=2 (general,travel), log cuối={"roomId":"travel","theme":"dark"}
Kịch bản 4: event-trong-deps, render lại 2 lần với cùng props: connect=3
Kịch bản 5: identity của Effect Event giữa hai lần render giống nhau? false
Kịch bản 6: gọi Effect Event lúc render → lỗi: "A function wrapped in useEffectEvent can't be called during rendering."
Kịch bản 7: timer của phòng general chạy sau khi đã sang travel → tham số=general, đọc bên trong=travel
React 19.3.1, Node v22.15.1
✓ Mọi kỳ vọng đều đúng
```
