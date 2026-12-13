# Repro js-26: từ cờ boolean rời sang discriminated union theo `status`, và chỗ kiểm tra exhaustive không giúp được

## Mục đích

Kiểm bằng code chạy thật các khẳng định của câu js-26:

- **A. Mô hình cũ** (bốn cờ `isLoading`, `isError`, `isSubmitting`, `isSuccess` cùng `data?`, `error?`):
  - `A1`: `tsc` (strict, TypeScript của repo) không báo gì khi gán cả bốn cờ bằng `true`.
  - `A2`: bốn cờ cho 16 tổ hợp, chỉ 5 tổ hợp có nghĩa nghiệp vụ (không cờ nào hoặc đúng một cờ), 11 tổ hợp bất khả.
  - `A3`: reducer có nhánh `fetchFail` quên tắt `isLoading` làm UI hiện cả spinner lẫn lỗi; một bộ đếm bất biến "tối đa một cờ bật" bắt được đúng 1 trạng thái bất khả.
- **B. Mô hình mới** (5 giá trị `status`, 6 nhánh: `submitting` và `success` mang `data`; `error` tách theo `phase` thành lỗi tải không có `data` và lỗi đặt hàng còn `data`):
  - `B1`: `{ status: 'loading', error: 'x' }` báo 2353. `B2`: đọc `s.data` khi chưa thu hẹp báo 2339. `B3`: sau `if (s.status === 'success')` thì đọc được.
  - `B5`: đọc `s.data` khi `status === 'submitting'` thì được. `B6`: khi chỉ biết `status === 'error'` thì báo 2339. `B7`: thêm `phase === 'submit'` thì đọc được. `B8`: gán `data` cho lỗi tải báo 2353.
  - `B4`: 5 giá trị `status`, không nhánh nào hiện hai thứ trong spinner/lỗi/xong cùng lúc.
- **C. Thêm `{ status: 'cancelled'; reason: string }`** vào union, không sửa hàm nào, xem `tsc` báo ở đâu:
  - `nhan` (`default: const _x: never = s`): 2322, thông điệp nêu nhánh `cancelled` không gán được cho `never`.
  - `choSua` (`default: return assertNever(s)`): 2345.
  - `icon` (kiểu trả về `string`, `switch` không có `default`): 2366.
  - `NHAN_NGAN` (`Record<OrderState['status'], string>`): 2741.
  - `mauNut` (`default: return 'gray'`): **không** báo gì, nhánh `default` nuốt trạng thái mới.
  - `C3` (kiểm riêng): `nhanKhach` có `default` gọi `baoTrangThaiLa(x: never): void` (ghi log, không ném) rồi trả giá trị trung tính: đủ case không lỗi, thêm `cancelled` thì báo 2345.
- **D. Dữ liệu server chưa validate** (JS sinh bằng `ts.transpileModule`, nạp lại rồi gọi với `{ status: 'cancelled' }`):
  - `D1`: `const _x: never = s; return _x` không ném, trả lại chính object dù kiểu là `string`.
  - `D2`: `assertNever` ném `Error`. `D3`: `default` trả `'gray'`.
  - `D5`: `nhanKhach` không ném, trả `"Đang cập nhật trạng thái"` và ghi đúng 1 dòng log.
  - `D4b`: schema Zod lồng (`discriminatedUnion('phase', …)` bên trong `discriminatedUnion('status', …)`) nhận lỗi đặt hàng còn đơn.
  - `D4`: schema đó từ chối `cancelled`, issue `invalid_union` tại path `["status"]`.
- **E. Chuyển dần**:
  - `E1`: selector cũ (`isLoading`, `isError`…) suy ra từ `status` không bao giờ có hơn một cờ `true`.
  - `E2`: lưu song song `status` và cờ cũ, code mới chỉ đổi `status` thì hai nguồn lệch nhau; selector suy ra thì không lệch.
  - `E3`: selector tương thích `data` (`'data' in s ? s.data : undefined`) và `error` (`status === 'error' ? s.error : undefined`) cho code cũ đọc phẳng: 6 nhánh cho đúng 6 bộ giá trị cũ khác nhau (kiểu cũ biểu diễn được 64), không bộ nào có `isLoading` kèm `error`, `error` có khi và chỉ khi `isError`, bộ duy nhất có cả `data` lẫn `error` là lỗi đặt hàng.
  - `E4`: gọi `selectData` hai lần trên cùng state trả cùng tham chiếu `s.data`.
- **F. Response cũ về muộn** (request giả, tất định: request 1 lỗi về sau request 2 thành công):
  - `F1`: không chặn thì status cuối là `error`, union không ngăn được.
  - `F2`: so `requestId`, bỏ response không khớp request hiện tại thì giữ `success`.
  - `F3`: `AbortController` hủy request cũ và bỏ qua `AbortError` thì giữ `success`; `abort()` không truyền lý do cho `DOMException` tên `AbortError`.

`run.mjs` tự kiểm tra. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-26 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần `npm install` để có `typescript` và `zod` của repo. Không cần mạng, không ghi file nào.

## Kết quả kỳ vọng

- `A1`: `[]`. `A2`: `16`, `5`, `11`. `A3`: UI hiện `[spinner,lỗi]`, vi phạm `1` lần.
- `B1`: `[2353]`. `B2`: `[2339]`. `B3`: `[]`. `B5`: `[]`. `B6`: `[2339]`. `B7`: `[]`. `B8`: `[2353]`. `B4`: `true`.
- `C1`: `[]`. `C2`: tổng 4 lỗi: `nhan` `[2322]`, `choSua` `[2345]`, `icon` `[2366]`, `NHAN_NGAN` `[2741]`, `mauNut` `[]`. `C3`: `[]` rồi `[2345]` tại `nhanKhach`.
- `D1`: trả chính object, chuỗi ghép thành `[object Object]`. `D2`: `Error: Trạng thái chưa xử lý: …`. `D3`: `"gray"`. `D5`: `"Đang cập nhật trạng thái"`, 1 dòng log. `D4b`: `true`. `D4`: `success = false`, path `["status"]`.
- `E1`: `true`. `E2`: lệch `= true`, selector suy ra `= false`. `E3`: `6` bộ, `64`, `false`, `true`, `[error/submit]`. `E4`: `true`.
- `F1`: `error`. `F2`: `success`. `F3`: `success`, `DOMException AbortError`.
- Dòng cuối là `✓ Repro js-26 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node v22.15.1 trên Windows 11, TypeScript 5.9.3, Zod 4.6.7:

```text
Node v22.15.1, TypeScript 5.9.3, Zod 4.6.7
--- A. Mô hình cũ: isLoading, isError, isSubmitting, isSuccess rời nhau ---
[A1] gán cả bốn cờ = true cho LegacyState: chẩn đoán = []
[A2] số tổ hợp cờ biểu diễn được = 16; tổ hợp có nghĩa nghiệp vụ (tối đa một cờ bật) = 5; bất khả = 11
[A3] fetch rồi fetchFail với reducer quên tắt isLoading: UI hiện = [spinner,lỗi]; bất biến "tối đa một cờ" bị vi phạm 1 lần
--- B. Mô hình mới: discriminated union theo trường status ---
[B1] { status: 'loading', error: 'x' }: chẩn đoán = [2353]
[B2] đọc s.data khi chưa thu hẹp: chẩn đoán = [2339]
[B3] đọc s.data sau if (s.status === 'success'): chẩn đoán = []
[B5] đọc s.data khi status === 'submitting': chẩn đoán = []
[B6] đọc s.data khi chỉ biết status === 'error': chẩn đoán = [2339]
[B7] đọc s.data khi status === 'error' && phase === 'submit': chẩn đoán = []
[B8] gán data cho lỗi tải { status: 'error', phase: 'load', data }: chẩn đoán = [2353]
[B4] 5 giá trị status (6 nhánh của union); mỗi nhánh hiện tối đa một thứ trong spinner/lỗi/xong = true
--- C. Thêm { status: 'cancelled' }: trình biên dịch chỉ ra chỗ nào ---
[C1] năm trạng thái, đủ case: chẩn đoán = []
[C2] thêm cancelled vào union, không sửa hàm nào: tổng 4 lỗi
     nhan       → [2322]
     choSua     → [2345]
     icon       → [2366]
     NHAN_NGAN  → [2741]
     mauNut     → []
     thông điệp ở nhan: Type '{ status: "cancelled"; reason: string; }' is not assignable to type 'never'.
[C3] default gọi baoTrangThaiLa(s: never) rồi trả giá trị trung tính: đủ case = []; thêm cancelled = [2345] tại nhanKhach
--- D. Server trả status mới khi frontend chưa cập nhật ---
[D1] nhan() với const _x: never: không ném, trả về chính object {"status":"cancelled","reason":"Khách hủy"} dù kiểu khai báo là string; ghép vào chuỗi thành "Trạng thái: [object Object]"
[D2] choSua() với assertNever ném lỗi: Error: Trạng thái chưa xử lý: {"status":"cancelled","reason":"Khách hủy"}
[D3] mauNut() với default: trả về "gray" (coi đơn đã hủy như đơn bình thường)
[D5] nhanKhach() với baoTrangThaiLa: trả về "Đang cập nhật trạng thái", nhật ký = 1 dòng: Trạng thái chưa xử lý: {"status":"cancelled","reason":"Khách hủy"}
[D4b] schema lồng nhận lỗi đặt hàng còn đơn: success = true
[D4] z.discriminatedUnion('status').safeParse: success = false, issue = invalid_union, path = ["status"]
--- E. Chuyển dần: selector cũ suy ra từ status ---
[E1] selector cũ suy ra từ status: với cả 5 trạng thái (6 nhánh), tối đa một cờ true = true
[E2] lưu song song status và cờ cũ, code mới chỉ đổi status: status = error, isLoading lưu = true, selector suy ra = false → lệch = true
[E3] selector tương thích data/error: 6 nhánh → 6 bộ giá trị cũ khác nhau (kiểu cũ biểu diễn được 64); isLoading kèm error = false; error có ⇔ isError = true; bộ có cả data lẫn error = [error/submit]
[E4] gọi selectData hai lần trên cùng state: cùng tham chiếu = true
--- F. Thử lại: response lỗi của request cũ về sau response thành công của request mới ---
[F1] không chặn: status cuối = error (response cũ ghi đè)
[F2] so requestId, bỏ response không khớp request hiện tại: status cuối = success
[F3] AbortController hủy request cũ, bỏ qua AbortError: status cuối = success; abort() không truyền lý do → DOMException AbortError
✓ Repro js-26 đạt kỳ vọng: cờ rời cho phép trạng thái bất khả, union theo status loại bỏ chúng, never chỉ ra chỗ sót trừ nhánh default và dữ liệu chưa validate, union không chặn response cũ về muộn.
```
