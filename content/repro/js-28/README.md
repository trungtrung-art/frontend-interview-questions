# Repro js-28: chú thích kiểu, `as` và `satisfies` trên file cấu hình feature flag

## Mục đích

Đo bằng TypeScript compiler API của repo (không suy luận) mỗi cách khai báo một file cấu hình flag bắt được lỗi nào và giữ lại kiểu gì. Kiểu chung là `FlagConfig = { owner: string; rollout: number; killSwitch: boolean; expires?: string }` và `FlagName = 'checkout_v2' | 'search_ai'`.

- **A. Chú thích kiểu `const FLAGS: Record<string, FlagConfig>`:** gõ sai tên flag (`FLAGS.chekout_v2`) không lỗi; `noUncheckedIndexedAccess` báo 18048 ("có thể undefined") cho cả tên sai lẫn tên đúng; `keyof typeof FLAGS` nhận chuỗi bất kỳ; `rollout` thành `number`; thiếu `owner` thì bắt được (2741).
- **B. Ép kiểu bằng `as`, một mục thiếu `owner`:** `as const as Record<FlagName, FlagConfig>`, `as Record<FlagName, FlagConfig>` và `as FlagConfig` trên từng mục đều không báo gì. `as Record<string, FlagConfig>` lại báo 2352, và `as FlagConfig` với `rollout: '10'` cũng báo 2352: `as` chỉ báo khi hai kiểu không đủ chồng lấn, nên có báo hay không tùy hình dạng kiểu đích.
- **C. `{ … } as const satisfies Record<string, FlagConfig>`:** giữ literal (`rollout` là `50`, `owner` là `'team-search'`), `keyof typeof FLAGS` là union tên flag; bắt sai tên flag (2551), thiếu trường (2741), trường thừa gõ sai `rollot` (2561); đổi tên `checkout_v2` thành `checkout_v3` thì 3 nơi dùng tên cũ báo đúng 3 lỗi, còn bản `Record<string>` báo 0. Thiếu `as const` thì `rollout` vẫn bị làm rộng thành `number`. `satisfies Record<FlagName, …>` bắt cả khóa ngoài union (2561) lẫn thiếu khóa (1360). Một test kiểu `// @ts-expect-error` đặt trên `FLAGS.chekout_v2` qua với bản `satisfies`, còn với bản `Record<string>` thì `tsc` báo 2578 (chỉ thị thừa vì dòng đó không lỗi).
- **D. JS sinh ra:** `satisfies`, `as const` và kiểu bị xóa hẳn, không có `Object.freeze` hay kiểm tra nào. Tự gọi `Object.freeze` lúc chạy (module ESM ở strict mode): thêm khóa ở tầng ngoài ném `TypeError`, nhưng ghi `FLAGS.checkout_v2.rollout` vẫn được vì object lồng không bị đóng băng.
- **E. Cấu hình 300 mục (số mục là giả định của tình huống):** đếm `Types`/`Instantiations` qua `program.getTypeCount()`/`getInstantiationCount()`, đo thời gian kiểm (chỉ in, không khẳng định), so kích thước `.d.ts` sinh ra (E4; E7 giữ `FLAGS` nội bộ nhưng vẫn export `type FlagName = keyof typeof FLAGS` thì `.d.ts` vẫn có `declare const FLAGS` liệt kê đủ 300 flag; E8 chỉ export `isOn(name: string): boolean` thì `.d.ts` không liệt kê flag nào), và chạy `tsc --extendedDiagnostics` thật cho cả bản `as const satisfies` (E5) lẫn bản chú thích kiểu (E6) trên file tạm trong thư mục tạm của hệ điều hành (xóa sau khi chạy).
- **F. Chạy thật:** đọc `FLAGS.chekout_v2.rollout` trên object JS ném `TypeError`. **Cấu hình đến từ server:** `JSON.parse(text) as Record<string, FlagConfig>` không lỗi biên dịch; chạy với JSON thiếu `owner` thì ném `TypeError`; schema Zod `safeParse` từ chối với `path` `["search_ai","owner"]`; kiểu `z.infer` của schema khớp `FlagConfig` hai chiều.

- **G. Tên flag là chuỗi động (`name: string`):** `FLAGS[name]` trên bản `as const satisfies` báo 7053; `name in FLAGS ? FLAGS[name] : …` vẫn báo 7053 vì `in` không thu hẹp `name`; hàm `isFlagName(s: string): s is FlagName` dùng `Object.hasOwn` thì hết lỗi; `FLAGS[name as FlagName]` cũng im lặng nhưng không kiểm gì. Lúc chạy, `'toString' in FLAGS` là `true` (đi theo chuỗi prototype) còn `Object.hasOwn(FLAGS, 'toString')` là `false`; sau khi đổi tên `checkout_v2` thành `checkout_v3`, chuỗi tên cũ đến từ dữ liệu chỉ lộ ra lúc chạy (`Object.hasOwn` trả về `false`).
- **H. `isolatedDeclarations` (cùng `declaration`):** `export const FLAGS = { … } as const satisfies …` báo 9010, `isOn` không khai kiểu trả về báo 9007; khai `: boolean` thì hết 9007; giữ `FLAGS` nội bộ mà vẫn `export type FlagName = keyof typeof FLAGS` thì vẫn 9010. Tách thành `export const FLAGS = { … } as const;` và câu lệnh riêng `FLAGS satisfies Record<string, FlagConfig>;` thì qua, vẫn bắt thiếu trường (1360) nhưng mất kiểm thuộc tính thừa (trường `rollot` không bị báo). Chú thích `Record<string, FlagConfig>` qua.
- **I. Editor (language service, cùng API tsserver dùng) trên cấu hình 300 mục:** hover `FLAGS` của bản chú thích kiểu chỉ là `const FLAGS: Record<string, FlagConfig>`; hover `FLAGS` của bản `as const satisfies` bị cắt `... 294 more ...`, kể cả khi truyền `maximumLength` rất lớn vào `getQuickInfoAtPosition`; hover `FlagName` (union 300 literal) bị cắt; hover `isOn` hiện `(name: FlagName) => boolean`; gợi ý sau `FLAGS.` có 0 tên flag với chú thích kiểu và đủ 300 tên với `as const satisfies` (số mili giây chỉ in, không khẳng định).
- **J. Ràng buộc giá trị:** `rollout: 150` và `expires: 'tomorrow'` qua `as const satisfies` với 0 lỗi; schema Zod `z.int().min(0).max(100)` và `z.iso.date()` chạy trên chính object báo `too_big` ở `["checkout_v2","rollout"]` và `invalid_format` ở `["search_ai","expires"]`; giá trị hợp lệ thì qua.

Mọi đoạn mã TypeScript được kiểm trong bộ nhớ (compiler host ảo), không ghi file vào repo. `run.mjs` tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Không cần mạng, không cài gói mới (dùng `typescript` và `zod` có sẵn trong `package.json` của repo).

## Lệnh chạy

```bash
cd content/repro/js-28
node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Chạy khoảng năm giây.

## Kết quả kỳ vọng

- A1 `[]`, có `noUncheckedIndexedAccess` thì `[18048]` cho cả tên sai và tên đúng; A2 `[]`; A3 `[2322]`; A4 `[2741]`.
- B1, B2, B3 `[]`; B4 `[2352]`; B5 `[2352]`.
- C0 `[]`; C1 `[2551]` và `[2322]`; C3 `[2741]`; C4 `[2561]`; C6 `[2322]`; C7 `Record<string>` 0 lỗi, `satisfies` 3 lỗi; C8 `[2561]` và `[1360]`; C9 `Record<string>` `[2578]`, `as const satisfies` `[]`.
- D1 JS không còn `satisfies`, `as const`, `FlagConfig`; D2 thêm khóa ngoài ném `TypeError`, ghi vào object lồng được (`rollout = 99`).
- E: cả ba cách khai báo 300 mục đều 0 lỗi; số `Types` của `satisfies` lớn hơn của chú thích kiểu; `.d.ts` của chú thích kiểu không liệt kê flag nào, của `as const satisfies` liệt kê đủ 300 flag và lớn hơn 20 lần; E7 vẫn liệt kê đủ 300 flag và có `declare const FLAGS`; E8 không liệt kê flag nào; `tsc --extendedDiagnostics` thoát 0 và in `Types`, `Check time` cho cả E5 và E6.
- F0 `TypeError`; F1 `[]`; F2 `TypeError`; F3 `success = false`, `path` `["search_ai","owner"]`; F4 `[]`.
- G1, G2 `[7053]`; G3, G4 `[]`; G5 `true`, `false`, `false`.
- H1 `[9010, 9007]`; H2, H3 `[9010]`; H4 `[]`; H5 `[1360]`; H6 `[]`; H7 `[]`.
- E5, E6: `Check time` dưới 1 s (biên rộng; thực tế chỉ vài phần trăm giây).
- I1 không bị cắt; I2, I3 bị cắt `... N more ...` (I2 kể cả với `maximumLength` = 1000000); hover `isOn` có `(name: FlagName) => boolean`; I4 0 và 300 tên flag.
- J1 `[]`; J2 `success = false` với `too_big` ở `["checkout_v2","rollout"]` và `invalid_format` ở `["search_ai","expires"]`; J3 `success = true`.
- Dòng cuối là `✓ Repro js-28 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, TypeScript 5.9.3, Zod 4.6.7, Windows 11. Số mili giây, `Check time` và `Memory used` thay đổi theo máy và theo lần chạy, chỉ để tham khảo. Năm lần chạy trên cùng máy cho `Check time` của E5 là 0.05–0.06s và của E6 là 0.05–0.06s; chênh lệch giữa hai bản không lớn hơn dao động giữa các lần chạy:

```text
Node v22.15.1, TypeScript 5.9.3, Zod 4.6.7
--- A. Chú thích kiểu: const FLAGS: Record<string, FlagConfig> ---
[A1] gõ sai tên flag FLAGS.chekout_v2: chẩn đoán = []; bật noUncheckedIndexedAccess: [18048]; cùng cờ, tên ĐÚNG FLAGS.checkout_v2: [18048]
[A2] keyof typeof FLAGS nhận chuỗi bất kỳ: chẩn đoán = []
[A3] gán FLAGS.checkout_v2.rollout vào kiểu literal 50: chẩn đoán = [2322] (đã thành number)
[A4] chú thích kiểu, search_ai thiếu owner: chẩn đoán = [2741] (bắt được)
--- B. Ép kiểu bằng as, search_ai thiếu owner ---
[B1] as const as Record<FlagName, FlagConfig>: chẩn đoán = []
[B2] as Record<FlagName, FlagConfig>: chẩn đoán = []
[B3] từng mục ép as FlagConfig: chẩn đoán = []
[B4] as Record<string, FlagConfig> (không có khóa cụ thể): chẩn đoán = [2352] (lần này as lại báo 2352)
[B5] as FlagConfig với rollout là chuỗi '10': chẩn đoán = [2352] (sai kiểu trường thì as vẫn báo)
--- C. { … } as const satisfies Record<string, FlagConfig> ---
[C0] rollout giữ literal 50, owner giữ 'team-search', keyof nhận 'search_ai': chẩn đoán = []
[C1] gõ sai tên flag FLAGS.chekout_v2: chẩn đoán = [2551]; Key = 'khong-co-flag-nay': [2322]
[C3] satisfies, search_ai thiếu owner: chẩn đoán = [2741]
[C4] satisfies, mục có thêm trường gõ sai rollot: chẩn đoán = [2561] (kiểm thuộc tính thừa)
[C6] satisfies KHÔNG kèm as const, gán rollout vào literal 50: chẩn đoán = [2322] (rollout là number)
[C7] đổi tên checkout_v2 thành checkout_v3, 3 nơi còn dùng tên cũ: Record<string> báo 0 lỗi, satisfies báo 3 lỗi [2551, 2551, 2551]
[C8] satisfies Record<FlagName, …>: thêm khóa ngoài union: [2561]; thiếu khóa search_ai: [1360]
[C9] test kiểu "// @ts-expect-error" trên FLAGS.chekout_v2: với Record<string> [2578]; với as const satisfies []
--- D. JS sinh ra ---
[D1] JS sinh ra:
export const FLAGS = {
    search_ai: { owner: 'x', rollout: 10, killSwitch: true },
};
[D2] Object.freeze(FLAGS): thêm khóa ở tầng ngoài: TypeError; ghi FLAGS.checkout_v2.rollout = 99: ghi được, rollout = 99
--- E. Cấu hình 300 mục ---
[E1] chú thích Record<string>:  lỗi 0, Types 943, Instantiations 6, kiểm 26 ms (nhanh nhất 3 lần, chỉ tham khảo)
[E2] satisfies không as const: lỗi 0, Types 1244, Instantiations 6, kiểm 18 ms (nhanh nhất 3 lần, chỉ tham khảo)
[E3] as const satisfies:       lỗi 0, Types 1244, Instantiations 6, kiểm 17 ms (nhanh nhất 3 lần, chỉ tham khảo)
[E4] .d.ts sinh ra: chú thích Record<string> 177 byte, 0 dòng nhắc tới flag_; as const satisfies 51395 byte, 300 dòng nhắc tới flag_
[E7] FLAGS nội bộ, vẫn export type FlagName = keyof typeof FLAGS: .d.ts 51498 byte, 300 dòng nhắc tới flag_, có "declare const FLAGS": true
[E8] FLAGS nội bộ, chỉ export isOn(name: string): boolean: .d.ts 54 byte, 0 dòng nhắc tới flag_
[E5] tsc --extendedDiagnostics, flags-satisfies.ts (mã thoát 0):
  Types:                        1248
  Instantiations:                  6
  Memory used:               101996K
  Check time:                  0.05s
[E6] tsc --extendedDiagnostics, flags-chu-thich.ts (mã thoát 0):
  Types:                         947
  Instantiations:                  6
  Memory used:               100216K
  Check time:                  0.05s
--- F. Cấu hình lấy từ server lúc chạy ---
[F1] JSON.parse(text) as Record<string, FlagConfig>: chẩn đoán = []
[F0] chạy FLAGS.chekout_v2.rollout: TypeError: Cannot read properties of undefined (reading 'rollout')
[F2] chạy với JSON thiếu owner: TypeError: Cannot read properties of undefined (reading 'toUpperCase')
[F3] Zod safeParse cùng JSON: success = false; issue đầu: path = ["search_ai","owner"], code = invalid_type
[F4] kiểu z.infer từ schema và FlagConfig gán qua lại được: chẩn đoán = []
--- G. Đọc flag bằng chuỗi động: FLAGS[name] với name: string ---
[G1] FLAGS[name] với name: string: chẩn đoán = [7053]
[G2] name in FLAGS ? FLAGS[name] : …: chẩn đoán = [7053] (in không thu hẹp name)
[G3] hàm isFlagName(s): s is FlagName dùng Object.hasOwn: chẩn đoán = []
[G4] FLAGS[name as FlagName]: chẩn đoán = [] (ép kiểu, không kiểm gì)
[G5] chạy: 'toString' in FLAGS = true; Object.hasOwn(FLAGS, 'toString') = false; sau khi đổi tên thành checkout_v3, Object.hasOwn(FLAGS, 'checkout_v2') = false
--- H. Bật isolatedDeclarations (cùng declaration) ---
[H1] export const FLAGS = { … } as const satisfies …, isOn không khai kiểu trả về: [9010, 9007]
[H2] như H1 nhưng isOn(): boolean: [9010]
[H3] FLAGS không export, vẫn export type FlagName = keyof typeof FLAGS: [9010]
[H4] tách: export const FLAGS = { … } as const; rồi câu lệnh FLAGS satisfies Record<string, FlagConfig>: []
[H5] cách tách, search_ai thiếu owner: [1360]; [H6] cách tách, trường thừa rollot: [] (mất kiểm thuộc tính thừa)
[H7] chú thích Record<string, FlagConfig> và isOn(name: string): boolean: []
--- I. Language service: hover và gợi ý trên cấu hình 300 mục ---
[I1] hover FLAGS, chú thích Record<string>: 39 ký tự: "const FLAGS: Record<string, FlagConfig>"
[I2] hover FLAGS, as const satisfies: 925 ký tự, bị cắt "... 294 more ..."; truyền maximumLength = 1000000: 925 ký tự, vẫn "... 294 more ..."
[I3] hover FlagName: 599 ký tự, bị cắt "... 252 more ..."; hover isOn: "const isOn: (name: FlagName) => boolean"
[I4] gợi ý sau "FLAGS.": chú thích Record<string> 0 tên flag; as const satisfies 300 tên flag (15 ms, chỉ tham khảo)
--- J. Ràng buộc giá trị (rollout 0–100, expires dạng YYYY-MM-DD) ---
[J1] as const satisfies với rollout: 150 và expires: 'tomorrow': chẩn đoán = []
[J2] schema Zod (rollout z.int().min(0).max(100), expires z.iso.date()) chạy trên chính FLAGS: success = false; issues = ["checkout_v2","rollout"] too_big; ["search_ai","expires"] invalid_format
[J3] cùng schema, rollout 50 và expires '2027-01-01': success = true
✓ Repro js-28 đạt kỳ vọng (Node v22.15.1, TypeScript 5.9.3): chú thích Record<string> bắt thiếu trường nhưng không bắt sai tên flag và mất literal; as che lỗi thiếu trường khi kiểu đích có khóa cụ thể; as const satisfies bắt thiếu trường, trường thừa, sai tên flag, báo 3 lỗi khi đổi tên và giữ literal; satisfies bị xóa khỏi JS; cấu hình 300 mục với satisfies tạo nhiều kiểu hơn; cấu hình từ server chỉ bắt được bằng schema lúc chạy; Object.freeze chỉ đóng băng tầng ngoài; chuỗi tên flag động cần hàm kiểm kiểu dùng Object.hasOwn; isolatedDeclarations báo 9010 với as const satisfies
```

Repro chạy bằng TypeScript 5.9.3 của repo. Bản ổn định mới nhất trên npm là 7.0.2, nhưng TypeScript 7.0 không kèm API lập trình nên repro không gọi được nó, và repro không được cài gói mới. Kết quả chưa được chạy lại trên TypeScript 7.0.2.
