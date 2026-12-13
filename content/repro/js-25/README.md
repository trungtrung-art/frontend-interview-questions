# Repro js-25: `as` không kiểm gì lúc chạy, validate response bằng schema và cái giá của nó

## Mục đích

Kiểm bằng code chạy thật các khẳng định của câu js-25:

- **A. Kiểm kiểu bằng TypeScript của repo** (`ts.createProgram`, `strict`, lib `es2022` + `dom`):
  - `A1`: `(await res.json()) as Order[]` rồi đọc `o.customer.name` không có chẩn đoán nào.
  - `A2`: `lib.dom.d.ts` khai báo `json(): Promise<any>`, nên `const orders: Order[] = await res.json()` (không `as`) cũng không lỗi.
  - `A3`: `"abc" as Order` báo 2352; `"abc" as unknown as Order` không lỗi.
  - `A4`: `ts.transpileModule` cho thấy dòng có `as` thành `const orders = (await res.json());`, không còn dấu vết kiểu.
  - `A5`: type predicate `x is Order` chỉ kiểm `'id' in x` không bị báo lỗi.
  - `A6`: kiểu `customer: Customer | null` và kiểu `z.infer` từ schema `.nullable()` đều báo 18047 khi đọc thẳng `o.customer.name`; xử lý bằng `?.` và `??` thì hết lỗi.
- **B. Runtime**: 5.000 đơn, đơn 4321 có `customer: null`, đọc qua `new Response(body).json()` như `fetch`. `B1`: crash `TypeError`. `B2`: predicate tự viết cho qua 5000/5000 đơn, code phía sau vẫn crash.
- **C. Zod 4** (gói `zod` của repo):
  - `C1`: `safeParse` báo đúng 1 issue `invalid_type` tại path `[4321, "customer"]`. `C2`: `parse` ném `ZodError`.
  - `C3`: dữ liệu hợp lệ thì kết quả là bản sao sâu (mảng, phần tử, object con đều là tham chiếu mới).
  - `C4`: schema chỉ gồm trường dùng tới (`customer` là `.nullable()`) cho qua; `z.object` bỏ `notes` và `customer.email`, `z.looseObject` giữ lại.
  - `C5`: `zod/mini` cùng schema báo cùng lỗi, cùng path. `C6`: `z.compile` báo cùng lỗi, cho qua dữ liệu hợp lệ, `validate()` trả `false`.
- **D. Kích thước bundle**: build hai entry ảo (cùng schema đơn hàng, một bằng `zod`, một bằng `zod/mini`) bằng `build()` của Vite trong repo, `minify: true`, không ghi file; đo kích thước minify và gzip (`zlib.gzipSync`).
- **E. Thời gian** trên 5.000 đơn, trung vị 7 lần: `JSON.parse`, `zod` đầy đủ, `zod/mini` đầy đủ, `zod` chỉ trường dùng tới, `z.compile` (`safeParse` và `validate`), `zod` với `{ jitless: true }`. Chỉ kiểm thứ tự với biên rộng: `zod` có JIT nhanh hơn gấp 2 trở lên so với jitless và so với `zod/mini`.
- **F. Môi trường chặn `new Function`**: chạy `khong-eval.mjs` trong tiến trình con với `node --disallow-code-generation-from-strings` (mô phỏng CSP thiếu `'unsafe-eval'`): `new Function` bị chặn, `z.compile` lùi về parser thường mà vẫn báo đúng lỗi; in thời gian.

`run.mjs` tự kiểm tra. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-25 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần `npm install` để có `typescript`, `zod`, `vite` của repo. Không cần mạng, không ghi file nào.

## Kết quả kỳ vọng

- `A1`, `A2`, `A5`: chẩn đoán `[]`. `A3`: `[2352]` rồi `[]`. `A4`: `const orders = (await res.json());`. `A6`: `[18047]`, `[18047]`, `[]`.
- `B1`: `TypeError: Cannot read properties of null (reading 'name')`. `B2`: `5000/5000`, rồi `TypeError`.
- `C1`: `success = false`, 1 issue, `invalid_type`, path `[4321,"customer"]`. `C2`: `true`. `C3`: `true`. `C4`: `customer = null`, `notes = undefined`, `customer.email = undefined`, looseObject giữ `notes`. `C5`, `C6`: cùng path `[4321,"customer"]`.
- `D`: `zod/mini` nhỏ hơn `zod` sau gzip.
- `E`: số đo phụ thuộc máy; `zod` có JIT nhanh hơn rõ so với jitless và `zod/mini`.
- `F`: `new Function bị chặn = true`, `z.compile vẫn cho kết quả đúng = true`.
- Dòng cuối là `✓ Repro js-25 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node v22.15.1 trên Windows 11, TypeScript 5.9.3, Zod 4.6.7, Vite 8.3.8:

```text
Node v22.15.1, TypeScript 5.9.3, Zod 4.6.7
--- A. TypeScript: as và type predicate không sinh kiểm tra runtime ---
[A1] (await res.json()) as Order[] rồi đọc o.customer.name: chẩn đoán = []
[A2] lib.dom.d.ts khai báo Body.json(): Promise<any> = true; gán thẳng vào Order[] không cần as: chẩn đoán = []
[A3] "abc" as Order: chẩn đoán = [2352]; "abc" as unknown as Order: chẩn đoán = []
[A4] JS sinh ra cho dòng có as: const orders = (await res.json());
[A5] type predicate chỉ kiểm 'id' in x mà khai x is Order: chẩn đoán = []
[A6] customer: Customer | null rồi đọc o.customer.name: [18047]; kiểu z.infer từ schema .nullable(): [18047]; xử lý null bằng ?. và ??: []
--- B. Runtime: dữ liệu thật không khớp kiểu ---
[B1] map qua 5000 đơn, đơn 4321 có customer = null: TypeError: Cannot read properties of null (reading 'name')
[B2] predicate tự viết cho qua 5000/5000 đơn, dùng xong vẫn: TypeError
--- C. Zod 4: bắt lỗi ở biên, kèm đường dẫn ---
[C1] safeParse: success = false, số issue = 1, issue đầu: code = invalid_type, path = [4321,"customer"], expected = object
[C2] parse() ném ZodError = true
[C3] dữ liệu hợp lệ: kết quả là bản sao sâu (mảng, phần tử, object con đều khác tham chiếu) = true
[C4] schema chỉ gồm trường dùng tới (.nullable() cho customer): qua = true, đơn 4321.customer = null; trường không khai báo bị bỏ: notes = undefined, customer.email = undefined; z.looseObject giữ lại: notes = "ghi chú 0"
[C5] zod/mini cùng schema: success = false, path = [4321,"customer"]
[C6] z.compile: dữ liệu hỏng success = false, path = [4321,"customer"]; dữ liệu hợp lệ success = true; validate() trả boolean = false
--- D. Kích thước bundle (vite build, minify, gzip) ---
[D] zod: minify 107.90 KiB, gzip 26.06 KiB
[D] zod/mini: minify 20.63 KiB, gzip 6.08 KiB
--- E. Thời gian trên 5000 đơn (1834.55 KiB JSON), trung vị 7 lần ---
[E] JSON.parse                                     7.91 ms
[E] zod, schema đầy đủ, safeParse                  0.90 ms
[E] zod/mini, schema đầy đủ, safeParse             10.20 ms
[E] zod, chỉ trường dùng tới, safeParse            0.25 ms
[E] z.compile, schema đầy đủ, safeParse            0.23 ms
[E] z.compile, schema đầy đủ, validate (boolean)   0.11 ms
[E] zod, schema đầy đủ, safeParse jitless          10.86 ms
--- F. node --disallow-code-generation-from-strings (new Function bị chặn) ---
[F] new Function bị chặn = true; zod safeParse 9.69 ms; z.compile safeParse 9.17 ms; z.compile vẫn cho kết quả đúng (lùi về parser thường) = true
✓ Repro js-25 đạt kỳ vọng: as và type predicate không kiểm gì lúc chạy, schema bắt đúng chỗ hỏng, zod/mini nhỏ hơn zod.
```
