# Repro js-29: hàm generic tạo state machine suy luận từ trạng thái ban đầu gõ sai

## Mục đích

Đo bằng TypeScript compiler API của repo (không suy đoán) TypeScript suy ra tham số kiểu `S` của một hàm `createMachine({ states, initial })` thế nào, và mỗi cách viết chữ ký có bắt được `initial: 'idel'` (gõ sai `'idle'`) hay không. Kiểu được đọc bằng `checker.typeToString` trên một biến `probe`, lỗi được đọc bằng mã chẩn đoán.

- **A. Chữ ký ngây thơ** `createMachine<S extends string>(cfg: { states: S[]; initial: S })`: `'idel'` trở thành một ứng viên suy luận, `S` thành union 5 phần tử và không có lỗi nào. Bỏ ràng buộc `extends string` thì `S` là `string`. Thêm `as const` vào `states` (với tham số `S[]` hay `readonly S[]`) vẫn không bắt được. Đối số kiểu tường minh `createMachine<St>(…)` thì bắt được (2322).
- **B. Chặn `initial` khỏi việc suy luận:** `states: readonly S[]`, `initial: NoInfer<S>` báo 2322 với thông điệp nêu đúng union 4 trạng thái; cách cũ dùng tham số thứ hai `I extends S` cũng báo 2322. Bọc `NoInfer` ở **mọi** vị trí thì không còn chỗ suy luận và `S` rơi về ràng buộc `string`. Với `transitions: Partial<Record<S, S[]>>`, đích gõ sai `'sucess'` lọt vào `S`; bọc `NoInfer<…>` quanh cả kiểu thì đích sai báo 2820 và khóa sai `'lodaing'` báo 2561.
- **C. Generic trên cả mảng** `T extends readonly string[]`, `initial: NoInfer<T[number]>`: không có `const` thì `T` là `string[]` và `'idel'` lọt; có `const` thì `T` là tuple `readonly [...]` và `'idel'` báo 2322. Ràng buộc mutable `string[]` kèm `const` cho tuple mutable (không rơi về `string[]`). Mảng khai báo ở biến ngoài lời gọi thì `const` không có tác dụng, `T` là `string[]`.
- **D. JS và `.d.ts` sinh ra** của chữ ký khuyến nghị: JS không còn `NoInfer` hay `readonly`; `.d.ts` giữ nguyên `<S extends string>`, `readonly S[]` và `NoInfer<S>`. Biến thể `<const T extends readonly string[]>` kèm `NoInfer<T[number]>`: JS sinh ra không còn `const T`, `NoInfer` hay tham số kiểu nào.
- **H. Test kiểu bằng `// @ts-expect-error`:** đặt chỉ thị trên dòng gõ sai tên thuộc tính (`inital`, lỗi 2561, không phải 2322) thì chỉ thị vẫn nuốt lỗi và không còn chẩn đoán nào, tức test xanh vì lý do sai. Chỉ thị trên lời gọi đúng báo 2578 (`Unused '@ts-expect-error' directive.`). Ghim mã bằng compiler API (biên dịch dòng test không có chỉ thị, đòi đúng `[2322]`) thì qua với `'idel'` và trượt với `inital`.
- **F. `states` ở biến ngoài lời gọi:** biến không `as const` cho `S = string` và `'idel'` lọt; tham số `S[]` từ chối biến `as const` (4104); `readonly S[]` với biến `as const` báo 2322 cho `'idel'`. Khai báo `initial: NoInfer<string extends S ? never : S>` làm nơi gọi truyền `string[]` báo 2322 (`Type 'string' is not assignable to type 'never'`), lời gọi đúng vẫn không lỗi.
- **G. Đếm lỗi mới trên ba nơi gọi** (inline đúng, inline `'idel'`, biến không `as const` kèm `'idel'`): chữ ký cũ 0 lỗi, chữ ký `NoInfer` 1 lỗi, thêm chặn `string` 2 lỗi.
- **I. Callback `onEnter: (s: S) => void`:** callback chú thích `(s: string)` không làm rộng `S` (vẫn là union 4 trạng thái, `'idel'` vẫn báo 2322); callback chú thích `(s: 'idle')` kéo `S` về `"idle"` và lỗi 2322 hiện ở các phần tử của `states`; bọc tham số callback bằng `NoInfer<S>` thì `S` giữ union 4 và lỗi 2322 nằm ở callback.
- **E. Chạy thật:** bản JS nhận `initial: 'idel'`, `states.includes(current)` là `false` và `send('loading')` ném `TypeError` vì không có bảng chuyển cho `'idel'`.

Mọi đoạn mã TypeScript được kiểm trong bộ nhớ (compiler host ảo), không ghi file nào. `run.mjs` tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Không cần mạng, không cài gói mới (dùng `typescript` có sẵn trong `package.json` của repo).

## Lệnh chạy

```bash
cd content/repro/js-29
node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Chạy khoảng ba giây.

## Kết quả kỳ vọng

- A1 `[]`, `S` = `"idle" | "loading" | "success" | "error" | "idel"`; A2 `[]`, `S` = `string`; A3 `[]` cả hai biến thể, `S` vẫn có `"idel"`; A4 `[2322]`.
- B1 `[2322]`, thông điệp `Type '"idel"' is not assignable to type '"idle" | "loading" | "success" | "error"'`, lời gọi đúng `[]` với `S` là union 4 trạng thái; B2 `[2322]`; B3 `[]`, `S` = `string`; B4 không `NoInfer` `[]` và `S` có `"sucess"`, bọc `NoInfer` `[2820]`; B5 `[2561]`.
- C1 `[]`, `T` = `string[]`; C2 `[2322]`, `T` = `readonly ["idle", "loading", "success", "error"]`; C3 `[2322]`, `T` = `["idle", "loading", "success", "error"]`; C4 `[]`, `T` = `string[]`.
- D1 JS không có `NoInfer`, `readonly`; D2 `.d.ts` có `<S extends string>`, `readonly S[]`, `NoInfer<S>`; D3 JS không có `const T`, `NoInfer`, `<`.
- H1 không chỉ thị `[2561]`, có chỉ thị `[]`; H2 `[2578]`; H3 `'idel'` qua, `inital` trượt.
- F1 `[]`, `S` = `string`; F2 `[4104]`; F3 `[2322]`, lời gọi đúng `[]` với `S` là union 4 trạng thái; F4 `[2322]` với thông điệp `Type 'string' is not assignable to type 'never'`, lời gọi đúng `[]`, inline `'idel'` `[2322]`.
- G1 chữ ký cũ 0 lỗi, `NoInfer` 1 lỗi `[2322]`, thêm chặn `string` 2 lỗi `[2322, 2322]`.
- I1 `[]`, `S` là union 4 trạng thái, `'idel'` `[2322]`; I2 `[2322, 2322, 2322]`, `S` = `"idle"`; I3 `[2322]`, `S` là union 4 trạng thái.
- E1 `states.includes(current) = false`, `send('loading')` ném `TypeError`.
- Dòng cuối là `✓ Repro js-29 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, TypeScript 5.9.3, Windows 11:

```text
Node v22.15.1, TypeScript 5.9.3
--- A. Chữ ký ngây thơ: S suy ra từ cả states lẫn initial ---
[A1] <S extends string>, initial: 'idel': chẩn đoán = []; S = "idle" | "loading" | "success" | "error" | "idel"; m.send('idel') cũng qua
[A2] <S> không ràng buộc: chẩn đoán = []; S = string; send nhận chuỗi bất kỳ
[A3] thêm as const vào states, tham số S[]: chẩn đoán = [], S = "idle" | "loading" | "success" | "error" | "idel"; đổi tham số thành readonly S[]: chẩn đoán = [], S = "idle" | "loading" | "success" | "error" | "idel"
[A4] đối số kiểu tường minh createMachine<St>(…): chẩn đoán = [2322]
--- B. Chặn initial khỏi việc suy luận ---
[B1] states: readonly S[], initial: NoInfer<S>, initial 'idel': chẩn đoán = [2322]; thông điệp: Type '"idel"' is not assignable to type '"idle" | "loading" | "success" | "error"'.
[B1] cùng chữ ký, initial 'idle': chẩn đoán = []; S = "idle" | "loading" | "success" | "error"
[B2] tham số thứ hai <S, I extends S>: chẩn đoán = [2322]
[B3] NoInfer bọc cả states lẫn initial: chẩn đoán = []; S = string (rơi về ràng buộc)
[B4] transitions đích gõ sai 'sucess': không NoInfer chẩn đoán = [], S = "idle" | "loading" | "success" | "error" | "sucess"; bọc NoInfer chẩn đoán = [2820]
[B5] transitions bọc NoInfer, khóa gõ sai 'lodaing': chẩn đoán = [2561]
--- C. Generic trên cả mảng: const type parameter ---
[C1] <T extends readonly string[]> không const, initial 'idel': chẩn đoán = []; T = string[]
[C2] <const T extends readonly string[]>, initial 'idel': chẩn đoán = [2322]; lời gọi đúng: T = readonly ["idle", "loading", "success", "error"]
[C3] <const T extends string[]> (ràng buộc mutable), initial 'idel': chẩn đoán = [2322]; T = ["idle", "loading", "success", "error"] (tuple mutable, không rơi về string[])
[C4] <const T extends readonly string[]> nhưng states là biến khai báo ngoài lời gọi: chẩn đoán = []; T = string[]
--- D. JS và .d.ts sinh ra ---
[D1] JS sinh ra:
export function createMachine(cfg) {
    return { current: cfg.initial };
}
[D2] .d.ts sinh ra:
export interface Machine<S> {
    current: S;
}
export declare function createMachine<S extends string>(cfg: {
    states: readonly S[];
    initial: NoInfer<S>;
}): Machine<S>;
[D3] <const T extends readonly string[]> + NoInfer<T[number]>, JS sinh ra:
export function createMachine(cfg) {
    return { states: cfg.states, current: cfg.initial };
}
--- H. @ts-expect-error nuốt mọi lỗi trên dòng kế tiếp ---
[H1] dòng gõ sai tên thuộc tính inital: không chỉ thị chẩn đoán = [2561]; có // @ts-expect-error chẩn đoán = [] (test xanh dù không phải lỗi 2322)
[H2] // @ts-expect-error trên lời gọi đúng: chẩn đoán = [2578]; thông điệp: Unused '@ts-expect-error' directive.
[H3] ghim mã bằng compiler API, đòi đúng [2322]: dòng 'idel' [2322] -> qua; dòng inital [2561] -> trượt
--- F. states ở biến ngoài lời gọi ---
[F1] readonly S[] + NoInfer, biến không as const, initial 'idel': chẩn đoán = []; S = string
[F2] tham số S[] (mutable) + NoInfer, biến as const, initial 'idle': chẩn đoán = [4104]
[F3] readonly S[] + NoInfer, biến as const, initial 'idel': chẩn đoán = [2322]; initial 'idle': chẩn đoán = [], S = "idle" | "loading" | "success" | "error"
[F4] initial: NoInfer<string extends S ? never : S>, biến không as const: chẩn đoán = [2322]; thông điệp: Type 'string' is not assignable to type 'never'.
[F4] cùng chữ ký, lời gọi inline đúng và biến as const đúng: chẩn đoán = [], S = "idle" | "loading" | "success" | "error"; inline 'idel': chẩn đoán = [2322]
--- G. Đếm lỗi mới trên các nơi gọi hiện có ---
[G1] 3 nơi gọi (inline đúng, inline 'idel', biến không as const + 'idel'): chữ ký cũ 0 lỗi; readonly S[] + NoInfer<S> 1 lỗi [2322]; thêm chặn string 2 lỗi [2322, 2322]
--- I. Callback onEnter: (s: S) => void ---
[I1] onEnter: (s: string) => …, initial 'idle': chẩn đoán = []; S = "idle" | "loading" | "success" | "error"; initial 'idel': [2322]
[I2] onEnter: (s: 'idle') => …: chẩn đoán = [2322, 2322, 2322]; S = "idle"; lỗi đầu: Type '"loading"' is not assignable to type '"idle"'.
[I3] tham số callback bọc NoInfer<S>, onEnter: (s: 'idle') => …: chẩn đoán = [2322]; S = "idle" | "loading" | "success" | "error"
--- E. Chạy thật: initial không nằm trong states ---
[E1] states.includes(current) = false; send('loading'): TypeError: Cannot read properties of undefined (reading 'includes')
✓ Repro js-29 đạt kỳ vọng (Node v22.15.1, TypeScript 5.9.3): chữ ký ngây thơ suy S từ cả initial gõ sai nên không báo lỗi; as const không cứu được; NoInfer, tham số I extends S hay đối số kiểu tường minh đều báo 2322; NoInfer ở mọi vị trí làm S rơi về string; const type parameter suy ra tuple (readonly hay mutable theo ràng buộc) chỉ khi mảng viết ngay trong lời gọi; NoInfer bị xóa khỏi JS nhưng giữ trong .d.ts; initial sai làm send ném TypeError lúc chạy; states ở biến không as const làm S = string, tham số S[] từ chối biến as const (4104), readonly S[] thì nhận; chặn string extends S làm nơi gọi đó hiện lỗi khi đếm bằng tsc
```

Repro chạy bằng TypeScript 5.9.3 của repo. Bản ổn định mới nhất trên npm là 7.0.2, nhưng TypeScript 7.0 không kèm API lập trình nên repro không gọi được nó, và repro không được cài gói mới. Kết quả chưa được chạy lại trên TypeScript 7.0.2.
