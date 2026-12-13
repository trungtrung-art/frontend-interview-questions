# Repro react-03: component khai báo trong thân component cha bị mount lại

## Mục đích

Cho thấy một component khai báo bên trong thân component cha (để dùng chung closure) bị React gỡ và mount lại mỗi khi cha render: ô `<input>` bị thay bằng node DOM mới, mất focus, và state của khối con trắng lại. Đồng thời so sánh các cách sửa hay được đề xuất, để thấy cách nào sửa đúng và cái giá của từng cách.

Repro render component thật bằng React 19 (`react-dom/client`, bản development) trên DOM của `jsdom`, dùng `act` của React. Gõ phím được giả lập bằng cách đặt `value` qua setter gốc của `HTMLInputElement` rồi bắn sự kiện `input`. Đo bằng năm cách:

- `phase` của một `<Profiler id="address">` đặt **bên trong** khối địa chỉ: `mount` nghĩa là cây đó vừa được mount, `update` là render lại.
- Ở hai biến thể `long-nhau` và biến thể `boc-dieu-kien`, thêm một `<Profiler id="address-ngoai">` đặt **ở cha**, bọc quanh `<AddressBlock />`, để so với Profiler bên trong: đây là chỗ đặt sai mà người đo hay chọn.
- Đếm số lần effect `[]` của khối địa chỉ chạy và cleanup (mount, unmount).
- So node `<input>` trước và sau, và đọc `document.activeElement`.
- Đếm số giá trị khác nhau của biến component khối địa chỉ qua các lần render của cha (định danh component).

Kịch bản giống nhau cho mọi biến thể: render form, focus vào ô địa chỉ, gõ "12 Lê Lợi", focus lại ô hiện tại, cho cha render lại bằng cách đổi trạng thái autosave thành "đã lưu nháp" (không đụng tới địa chỉ), rồi đổi quốc gia từ VN sang US (khối địa chỉ hiển thị quốc gia trong `<legend>`).

- `long-nhau`: lỗi gốc. `AddressBlock` khai báo trong thân `ProfileForm`, đọc `country` qua closure, giữ state địa chỉ của riêng nó.
- `long-nhau + key`: như trên, thêm `key="address"` cố định.
- `dua-state-len-cha`: bẫy. State địa chỉ đưa lên `ProfileForm`, nhưng `AddressBlock` vẫn khai báo lồng.
- `useMemo-boc-component`: bẫy. `AddressBlock` vẫn khai báo lồng nhưng bọc trong `useMemo(() => …, [])` để giữ định danh.
- `ham-tra-jsx`: giữ closure nhưng viết thành hàm `renderAddress()` trả JSX, không có hook bên trong, state ở cha. `<Profiler>` đặt ở cha bọc kết quả của hàm.
- `boc-dieu-kien`: khối địa chỉ khai báo đúng ở mức module, giữ state riêng, có `key` cố định, và một `<Profiler id="address-ngoai">` ở cha. Khi trạng thái là "đã lưu nháp", cha bọc khối trong một `<div>` nằm giữa Profiler ở cha và khối, tức cấu trúc đổi ngay dưới Profiler ở cha.
- `tach-ra-ngoai`: cách sửa. Khối địa chỉ khai báo ở mức module, bọc `memo`, nhận `value`, `onChange` (ổn định nhờ `useCallback`) và `country` qua props.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-03 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `long-nhau`: gõ xong chữ vẫn còn và còn focus, vì gõ chỉ làm khối con render (phase `update`). Autosave làm cha render: ô địa chỉ trắng, `<input>` là node mới, `activeElement` về `BODY`, phase là `mount`. Đổi quốc gia cũng mount lại. Tổng cộng 3 lần mount, 3 định danh component cho 3 lần render của cha. Profiler đặt ở cha bọc quanh khối thì báo `mount,update,update,update`: chính nó không bị mount lại nên không thấy lần mount lại của khối.
- `long-nhau + key`: y hệt `long-nhau`, kể cả Profiler đặt ở cha. Key cố định không giữ được state khi bản thân component là một hàm mới.
- `dua-state-len-cha`: chữ còn, nhưng mỗi phím gõ làm cha render, nên ngay sau khi gõ `<input>` đã bị thay và focus về `BODY`. Mọi phase đều là `mount`, mount 4 lần.
- `useMemo-boc-component`: giữ chữ, node và focus, chỉ 1 định danh và 1 lần mount. Nhưng sau khi đổi quốc gia sang US, `<legend>` vẫn hiện "Địa chỉ (VN)": closure bị đóng băng ở lần render đầu.
- `ham-tra-jsx`: giữ chữ, node, focus, hiện đúng US, phase `mount` rồi `update`. Hàm vẫn chạy lại ở mọi lần cha render, kể cả lần chỉ đổi trạng thái autosave.
- `boc-dieu-kien`: chỉ 1 định danh component, key không đổi, Profiler ở cha báo `mount,update,update,update`, nhưng Profiler trong khối báo `mount,update,mount,update`: khi thẻ bọc xuất hiện, ô địa chỉ trắng, `<input>` là node mới, mất focus. Mount 2 lần.
- `tach-ra-ngoai`: giữ chữ, node, focus, hiện đúng US, mount 1 lần. Lần render do autosave bị `memo` bỏ qua: khối không render lại, nên Profiler chỉ ghi 3 phase (`mount,update,update`).
- Dòng cuối là `✓ Repro react-03 đạt kỳ vọng…`, mã thoát 0.

Lưu ý: việc focus về `BODY` khi node đang focus bị gỡ khỏi DOM được đo trên `jsdom`, repro này không chạy trong trình duyệt thật. Trong trình duyệt, hành vi này do HTML Standard quy định ở "removing steps" (https://html.spec.whatwg.org/multipage/infrastructure.html): vùng focus của document chuyển về viewport, không bắn sự kiện blur, và `document.activeElement` khi đó trả về `body`.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[long-nhau] sau khi gõ: value="12 Lê Lợi", cùng node: true, còn focus: true (activeElement: INPUT); sau khi autosave: value="", cùng node: false, còn focus: false (activeElement: BODY), khối render lại: true; legend sau khi đổi quốc gia: "Địa chỉ (US)"; Profiler phase: mount,update,mount,mount; Profiler đặt ở cha: mount,update,update,update; mount: 3, unmount: 3; số định danh component: 3
[long-nhau + key] sau khi gõ: value="12 Lê Lợi", cùng node: true, còn focus: true (activeElement: INPUT); sau khi autosave: value="", cùng node: false, còn focus: false (activeElement: BODY), khối render lại: true; legend sau khi đổi quốc gia: "Địa chỉ (US)"; Profiler phase: mount,update,mount,mount; Profiler đặt ở cha: mount,update,update,update; mount: 3, unmount: 3; số định danh component: 3
[dua-state-len-cha] sau khi gõ: value="12 Lê Lợi", cùng node: false, còn focus: false (activeElement: BODY); sau khi autosave: value="12 Lê Lợi", cùng node: false, còn focus: false (activeElement: BODY), khối render lại: true; legend sau khi đổi quốc gia: "Địa chỉ (US)"; Profiler phase: mount,mount,mount,mount; mount: 4, unmount: 4; số định danh component: 4
[useMemo-boc-component] sau khi gõ: value="12 Lê Lợi", cùng node: true, còn focus: true (activeElement: INPUT); sau khi autosave: value="12 Lê Lợi", cùng node: true, còn focus: true (activeElement: INPUT), khối render lại: true; legend sau khi đổi quốc gia: "Địa chỉ (VN)"; Profiler phase: mount,update,update,update; mount: 1, unmount: 1; số định danh component: 1
[ham-tra-jsx] sau khi gõ: value="12 Lê Lợi", cùng node: true, còn focus: true (activeElement: INPUT); sau khi autosave: value="12 Lê Lợi", cùng node: true, còn focus: true (activeElement: INPUT), khối render lại: true; legend sau khi đổi quốc gia: "Địa chỉ (US)"; Profiler phase: mount,update,update,update; mount: 0, unmount: 0; số định danh component: 1
[boc-dieu-kien] sau khi gõ: value="12 Lê Lợi", cùng node: true, còn focus: true (activeElement: INPUT); sau khi autosave: value="", cùng node: false, còn focus: false (activeElement: BODY), khối render lại: true; legend sau khi đổi quốc gia: "Địa chỉ (US)"; Profiler phase: mount,update,mount,update; Profiler đặt ở cha: mount,update,update,update; mount: 2, unmount: 2; số định danh component: 1
[tach-ra-ngoai] sau khi gõ: value="12 Lê Lợi", cùng node: true, còn focus: true (activeElement: INPUT); sau khi autosave: value="12 Lê Lợi", cùng node: true, còn focus: true (activeElement: INPUT), khối render lại: false; legend sau khi đổi quốc gia: "Địa chỉ (US)"; Profiler phase: mount,update,update; mount: 1, unmount: 1; số định danh component: 1
✓ Repro react-03 đạt kỳ vọng: component khai báo lồng bị mount lại mỗi lần cha render (key không cứu được, Profiler đặt ở cha không thấy được); thẻ bọc theo điều kiện dưới Profiler ở cha cũng làm mount lại dù định danh không đổi; đưa state lên cha giữ chữ nhưng vẫn mất focus; useMemo giữ định danh nhưng đóng băng closure; hàm trả JSX và tách ra ngoài đều giữ state, chỉ tách ra ngoài + memo bỏ qua được render
```

Ở `ham-tra-jsx`, "mount: 0" là vì không có component khối địa chỉ nào (không có effect để đếm), và "số định danh component: 1" chỉ là giá trị giữ chỗ, không có biến component nào đổi.

Khi sửa tạm biến thể `tach-ra-ngoai` thành không bọc `memo`, repro in `✗ tach-ra-ngoai: memo phải bỏ qua render khối địa chỉ khi chỉ trạng thái autosave đổi` và thoát 1. Khi sửa tạm kỳ vọng phase của `boc-dieu-kien` thành `mount,update,update,update`, repro in `✗ boc-dieu-kien: …` và thoát 1.
