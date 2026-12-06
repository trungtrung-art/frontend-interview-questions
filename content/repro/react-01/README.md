# Repro react-01: chọn key cho danh sách kéo-thả khi dữ liệu không có id

## Mục đích

Cho thấy cách chọn `key` quyết định state của từng dòng đi theo **dữ liệu** hay ở lại theo **vị trí**, trong một danh sách nhập từ CSV không có id, có kéo-thả sắp xếp lại và có ảo hóa.

Repro render component thật bằng React 19 (`react-dom/client`) trên DOM của `jsdom`, dùng `act` của React. Mỗi dòng có hai loại state: checkbox "xong" là state React trong dòng (`useState`), ô ghi chú là `<input>` không kiểm soát nên giá trị nằm trong DOM. Mỗi dòng được bọc trong `<Profiler>`, và repro đếm số lần `onRender` báo `phase === "mount"` để biết dòng nào bị mount lại.

Người dùng luôn làm cùng một việc: tích "xong" và gõ dở ghi chú `gọi lại lúc 15h` ở dòng "Gửi báo giá" (vị trí 1 trong 4 dòng), rồi:

- Kịch bản 1, với `key` là index, `Math.random()` và id gán một lần lúc nhập CSV: kéo "Gửi báo giá" lên đầu, rồi cho component cha render lại mà không đổi dữ liệu.
- Kịch bản 2: `key={Math.random()}`, focus vào ô ghi chú, cho cha render lại, xem focus còn ở ô đó không.
- Kịch bản 3, `key` là chuỗi băm nội dung dòng: (a) CSV có hai dòng "Gửi báo giá" giống hệt nhau; (b) sửa tên dòng thành "Gửi báo giá v2". Đối chứng (b) với `key` là id.
- Kịch bản 4, ảo hóa với cửa sổ 2 dòng, `key` là id: cuộn để "Gửi báo giá" ra khỏi khung nhìn rồi cuộn lại. Một biến thể giữ state trong dòng, một biến thể nâng state lên store (object theo id) ở component cha, ô nhập là controlled.
- Kịch bản 5, ảo hóa với `key` là index (giống giá trị mặc định của `getItemKey` trong TanStack Virtual): kéo "Gửi báo giá" lên đầu.
- Kịch bản 6, cái giá của store ở cha: 4 dòng, ghi chú controlled nằm trong store theo id ở cha, gõ **một** phím vào ô ghi chú của "Gửi báo giá" và đếm số dòng có hàm component chạy lại. Biến thể "không memo": dòng nhận cả store và callback tạo mới mỗi lần render. Biến thể "memo + props ổn định": dòng bọc `memo`, chỉ nhận entry của chính nó và callback từ `useCallback`.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-01 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `key=index`: sau kéo-thả, "Gửi báo giá" mất dấu tích và ghi chú, còn "Gọi khách A" (giờ ở vị trí 1) nhận dấu tích và ghi chú `gọi lại lúc 15h`. Không dòng nào bị mount lại (0/4): React giữ nguyên component và DOM ở từng vị trí, chỉ đổi props.
- `key=random`: kéo-thả mount lại 4/4 dòng, và chỉ cần cha render lại cũng mount lại 4/4 dòng; mọi dấu tích, ghi chú mất hết. Focus đang ở ô ghi chú rơi về `BODY`.
- `key=id`: state đi theo "Gửi báo giá"; 0 dòng mount lại khi kéo-thả, khi cha render lại, và khi sửa tên dòng.
- `key=hash`: CSV có hai dòng giống nhau thì React cảnh báo `Encountered two children with the same key…`. Sửa tên dòng thì `key` đổi, đúng 1 dòng bị mount lại và mất dấu tích, ghi chú.
- Ảo hóa, `key=id`: DOM chỉ có 2/4 `<li>`. Cuộn đi rồi cuộn lại mount lại 2 dòng. State trong dòng thì mất; state nâng lên store theo id thì còn.
- Ảo hóa, `key=index`: state nằm nhầm dòng sau kéo-thả, giống danh sách thường.
- Store ở cha, gõ 1 phím: không memo thì render lại 4/4 dòng; memo + props ổn định thì chỉ 1/4 dòng (đúng dòng đang gõ). Cả hai ô đều nhận đúng phím vừa gõ.
- Dòng cuối là `✓ Repro react-01 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[key=index] sau kéo-thả: "Gửi báo giá" xong=false ghi chú=""; "Gọi khách A" xong=true ghi chú="gọi lại lúc 15h"; mount lại khi kéo-thả: 0/4; mount lại khi cha render lại: 0/4
[key=random] sau kéo-thả: "Gửi báo giá" xong=false ghi chú=""; "Gọi khách A" xong=false ghi chú=""; mount lại khi kéo-thả: 4/4; mount lại khi cha render lại: 4/4
[key=id] sau kéo-thả: "Gửi báo giá" xong=true ghi chú="gọi lại lúc 15h"; "Gọi khách A" xong=false ghi chú=""; mount lại khi kéo-thả: 0/4; mount lại khi cha render lại: 0/4
[key=random] đang gõ ở ô ghi chú (focus: .note), cha render lại: focus về BODY
[key=hash] CSV có hai dòng "Gửi báo giá": cảnh báo của React: "Encountered two children with the same key…"
[key=hash] sửa tên dòng thành "Gửi báo giá v2": mount lại 1 dòng; xong=false ghi chú=""
[key=id] sửa tên dòng thành "Gửi báo giá v2": mount lại 0 dòng; xong=true ghi chú="gọi lại lúc 15h"
[ao-hoa + key=id + state trong dòng] số <li> trong DOM: 2/4; cuộn đi rồi cuộn lại: mount lại 2 dòng; "Gửi báo giá" xong=false ghi chú=""
[ao-hoa + key=id + store theo id] số <li> trong DOM: 2/4; cuộn đi rồi cuộn lại: mount lại 2 dòng; "Gửi báo giá" xong=true ghi chú="gọi lại lúc 15h"
[ao-hoa + key=index] sau kéo-thả: "Gửi báo giá" xong=false ghi chú=""; "Gọi khách A" xong=true ghi chú="gọi lại lúc 15h"
[store theo id, không memo] gõ 1 phím ở "Gửi báo giá": số dòng render lại 4/4; giá trị ô="g"
[store theo id, memo + props ổn định] gõ 1 phím ở "Gửi báo giá": số dòng render lại 1/4; giá trị ô="g"
✓ Repro react-01 đạt kỳ vọng: key=index để state ở lại theo vị trí nên nằm nhầm dòng sau kéo-thả; key=Math.random() mount lại mọi dòng ở mỗi lần render và mất focus; băm nội dung trùng key khi hai dòng giống nhau và mount lại khi sửa nội dung; id gán lúc nhập giữ đúng state; khi ảo hóa, dòng ra khỏi khung nhìn bị gỡ nên state phải nâng lên store theo id; store ở cha làm mỗi phím gõ render lại mọi dòng, memo kèm props ổn định còn 1 dòng
```

Cảnh báo đầy đủ React in ra ở kịch bản 3a:

```text
Encountered two children with the same key, `h-1591381454`. Keys should be unique so that components maintain their identity across updates. Non-unique keys may cause children to be duplicated and/or omitted — the behavior is unsupported and could change in a future version.
```

Khi sửa tạm `KEY_STRATEGIES.id` thành trả về index, repro in `✗ key=id: state phải đi theo dòng "Gửi báo giá"` và `✗ key=id: dòng "Gọi khách A" không được nhận state` rồi thoát 1. Khi sửa tạm `MemoRow` cho bỏ `memo`, repro in `✗ store + memo: gõ 1 phím lẽ ra chỉ render lại 1/4 dòng, thấy 4` rồi thoát 1.
