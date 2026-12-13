# Repro js-30: API client sinh kiểu từ map route làm typecheck chậm dần khi thêm route

## Mục đích

Đo bằng TypeScript compiler API của repo (không suy đoán) trình biên dịch tốn bao nhiêu công cho một API client có kiểu, và công đó tăng thế nào khi số route tăng. Thước đo là các bộ đếm tất định `Instantiations`, `Types`, `Assignability cache size` (đọc bằng `program.getInstantiationCount()`, `getTypeCount()`, `getRelationCacheSizes()`), cũng là các dòng mà `tsc --extendedDiagnostics` in ra. Giờ máy chỉ được in để tham khảo, không dùng để kết luận.

- **A. Hai thiết kế, 50 / 100 / 200 route, mỗi route một chỗ gọi.** Thiết kế 1: mỗi route là một phần tử của union `Routes`, lời gọi tìm route bằng `Extract<Routes, { method: M; path: P }>`, kiểu response là conditional type `infer` ghép `& Meta`, kiểu `params` là mapped type trên các đoạn `:id` của path (template literal type đệ quy). Thiết kế 2: cùng dữ liệu, generator sinh thẳng bảng tra `interface RouteTable { GET: GetRoutes }`, giữ nguyên `Params<P>` và conditional type `infer`. So bộ đếm, kiểu response của cùng một lời gọi, và lỗi cho hai lời gọi sai (thiếu `itemId`, route không tồn tại).
- **B. Khoanh vùng:** bỏ phần phân tích tham số path (thay bằng `Record<string, string>`) mà giữ `Extract` trên union, xem `Extract` chiếm bao nhiêu phần.
- **C. Intersection so với interface:** gán 100 rồi 200 biến vào `A & B & C & { d: string }` so với `interface Target extends A, B, C`, đếm số quan hệ thêm vào Assignability cache cho mỗi phép gán.
- **D. Biến thể của ví dụ Naming Complex Types trong wiki** (không phải bản nguyên văn, vì ví dụ wiki dùng `TypeA<T>`, `ProcessTypeA<U, T>` không định nghĩa): conditional type phụ thuộc cả `U` và `T`, viết inline trong chữ ký method so với tách ra alias `FooResult<U, T>`; 200 lời gọi `foo` và 200 phép gán `SomeType<'k…'>` vào `SomeType<string>` (so hai instance của `SomeType`).
- **E. skipLibCheck:** kiểu nằm trong `client.d.ts`, 100 chỗ gọi nằm trong `app.ts`, so `skipLibCheck` false và true, có và không có chỗ gọi.
- **F. CLI:** ghi project vào thư mục tạm của hệ điều hành, chạy `tsc --extendedDiagnostics` và so các con số với số đo qua API; chạy `tsc --generateTrace` với kiểu ở `client.ts` (200 route) và chỗ gọi ở `app.ts`, kiểm có `trace.json`, `types.json` và sự kiện nhóm `check` dồn vào `app.ts`. Thư mục tạm bị xóa sau khi chạy.
- **G. Không sửa được generator, chỉ có union `Routes`:** dựng bảng tra một lần từ union bằng mapped type với key remapping `{ [R in Routes as R['path']]: R }`, so hai cách: để nguyên là alias, và gói vào `interface GetRoutes extends ByPath {}`. Đo 50 / 100 / 200 route, kiểu response và hai lời gọi sai như ở A.
- **H. Phía editor:** dựng language service (`ts.createLanguageService`) cho file có 200 route và 200 chỗ gọi, chẩn đoán một lần, rồi gõ thêm một lời gọi dở `api.request('GET', '` và đếm `Instantiations` của yêu cầu completion tại vị trí đó, rồi của yêu cầu chẩn đoán ngữ nghĩa cả file ngay sau lần gõ, cho hai thiết kế.

Mọi đoạn mã ở A–E được kiểm trong bộ nhớ (compiler host ảo), không ghi file nào. `run.mjs` tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Không cần mạng, không cài gói mới (dùng `typescript` có sẵn trong `package.json` của repo).

## Lệnh chạy

```bash
cd content/repro/js-30
node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Chạy khoảng 11 giây.

## Kết quả kỳ vọng

- A: không lời gọi đúng nào có lỗi. Union+Extract: số instantiation thêm cho mỗi route ở khoảng 100->200 lớn hơn 1,5 lần ở khoảng 50->100 (tăng bậc hai), gấp đôi route làm `Instantiations` và `Assignability cache size` tăng hơn 3 lần. Bảng tra: số instantiation thêm cho mỗi route ở hai khoảng lệch nhau không quá 10% (tuyến tính). Ở 200 route union+Extract tốn hơn 20 lần bảng tra. Kiểu của `c0` giống nhau ở hai thiết kế và có `v0: number`. Hai lời gọi sai cho đúng 2 lỗi ở mỗi thiết kế.
- B: chỉ giữ `Extract` còn hơn 85% `Instantiations` của bản đầy đủ.
- C: intersection 4 thành phần thêm đúng 5 quan hệ mỗi phép gán, interface thêm đúng 1.
- D: không lỗi; bản alias có tên không có `Instantiations` thấp hơn bản inline.
- E: `skipLibCheck` giảm dưới 5% `Instantiations` khi có chỗ gọi; `skipLibCheck` true và không có chỗ gọi thì `Instantiations` = 0.
- F: `tsc` thoát 0, `Instantiations`, `Types`, `Assignability cache size` trùng số đo qua API ở A (100 route); `--generateTrace` tạo `trace.json` và `types.json`, số sự kiện nhóm `check` ở `app.ts` ít nhất 10 và ít nhất 10 lần số ở `client.ts`.
- G: cả hai cách cho cùng kiểu `c0` như bảng tra ở A và đúng 2 lỗi cho 2 lời gọi sai. Để nguyên là alias: số instantiation thêm cho mỗi route ở khoảng 100->200 lớn hơn 1,5 lần ở khoảng 50->100 (vẫn bậc hai). Gói vào interface: hai khoảng lệch nhau không quá 10% (tuyến tính), và ở 200 route tốn chưa tới 2 lần bảng tra do generator sinh.
- H: cả hai thiết kế gợi ý đủ 200 path; union+Extract tốn hơn 20 lần `Instantiations` của bảng tra cho completion và cho chẩn đoán ngay sau lần gõ.
- Dòng cuối là `✓ Repro js-30 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, TypeScript 5.9.3, Windows 11:

```text
Node v22.15.1, TypeScript 5.9.3
--- A. Bộ đếm khi số route tăng (mỗi route một chỗ gọi) ---
[A] 50 route: union+Extract Instantiations = 24060, Assignability = 3330, Types = 4681 | bảng tra Instantiations = 3484, Assignability = 835, Types = 3976
[A] 100 route: union+Extract Instantiations = 76760, Assignability = 11430, Types = 5981 | bảng tra Instantiations = 5634, Assignability = 1435, Types = 4576
[A] 200 route: union+Extract Instantiations = 272160, Assignability = 42630, Types = 8581 | bảng tra Instantiations = 9934, Assignability = 2635, Types = 5776
[A] Instantiations thêm cho mỗi route: union+Extract 1054 (50->100) rồi 1954 (100->200); bảng tra 43 rồi 43
[A] Tỉ lệ khi gấp đôi route 100->200: union+Extract Instantiations x3.55, Assignability x3.73; bảng tra Instantiations x1.76
[A] 200 route: union+Extract gấp 27.4 lần bảng tra về Instantiations
[A] Kiểu của c0: union+Extract = Promise<{ id: string; v0: number; } & Meta> | bảng tra = Promise<{ id: string; v0: number; } & Meta>
[A] Gọi thiếu itemId và gọi route không tồn tại: union+Extract chẩn đoán = [2345,2345] | bảng tra chẩn đoán = [2345,2345]
--- B. Khoanh vùng: bỏ từng phần của kiểu ---
[B] 200 route, chỉ giữ Extract trên union (bỏ phân tích tham số path): Instantiations = 255629 (94% của bản đầy đủ)
[B] 200 route, giữ phân tích tham số path nhưng tra bảng (thiết kế 2): Instantiations = 9934
--- C. Gán vào kiểu đích: intersection so với interface ---
[C] intersection: mỗi phép gán thêm 5 quan hệ vào Assignability cache (100 phép gán 709, 200 phép gán 1209)
[C] interface: mỗi phép gán thêm 1 quan hệ vào Assignability cache (100 phép gán 312, 200 phép gán 412)
--- D. Conditional type inline so với alias có tên (biến thể của ví dụ wiki) ---
[D] 200 lời gọi foo và 200 phép gán giữa hai instance SomeType: inline Instantiations = 8631, Assignability = 1015; alias có tên Instantiations = 9446 (+9%), Assignability = 1015
--- E. Kiểu nằm trong client.d.ts sinh ra, chỗ gọi nằm trong app.ts ---
[E] skipLibCheck false: có 100 chỗ gọi Instantiations = 76760; không chỗ gọi Instantiations = 5104
[E] skipLibCheck true: có 100 chỗ gọi Instantiations = 75582; không chỗ gọi Instantiations = 0
[E] skipLibCheck chỉ giảm 1.5% Instantiations khi có chỗ gọi
--- F. tsc --extendedDiagnostics và --generateTrace trên thư mục tạm ---
[F] --extendedDiagnostics: Instantiations = 76760, Types = 5981, Assignability cache size = 11430; Check time: 0.38s (giờ máy, chỉ để tham khảo)
[F] --generateTrace tạo: trace.json, types.json; sự kiện nhóm check: app.ts 92, client.ts 1; 5 sự kiện lâu nhất: checkVariableDeclaration@app.ts, checkExpression@app.ts, checkVariableDeclaration@client.ts, checkExpression@app.ts, checkVariableDeclaration@app.ts
[F] tsc --generateTrace thoát 0
--- G. Chỉ có union Routes: dựng bảng tra từ union bằng mapped type với key remapping (as) ---
[G] mapped type để nguyên là alias: Instantiations 50/100/200 route = 9036/26736/92136, thêm mỗi route 354 rồi 654; kiểu c0 = Promise<{ id: string; v0: number; } & Meta>; lời gọi sai = [2345,2345]
[G] mapped type gói vào interface extends: Instantiations 50/100/200 route = 3636/5936/10536, thêm mỗi route 46 rồi 46; kiểu c0 = Promise<{ id: string; v0: number; } & Meta>; lời gọi sai = [2345,2345]
[G] 200 route: gói vào interface 10536 so với bảng tra do generator sinh 9934 Instantiations
--- H. Language service: completion và chẩn đoán ngay sau một lần gõ (200 route, 200 chỗ gọi) ---
[H] union+Extract: 200 gợi ý, completion 9939 Instantiations, chẩn đoán cả file sau đó 275623 | bảng tra: 200 gợi ý, completion 97, chẩn đoán 9998
[Giờ máy] 200 route: union+Extract 557 ms, bảng tra 255 ms (gồm cả tạo Program và đọc lib, không dùng để kết luận)
✓ Repro js-30 đạt kỳ vọng (Node v22.15.1, TypeScript 5.9.3): union+Extract tăng bậc hai theo số route còn bảng tra tăng tuyến tính với cùng kiểu response và cùng lỗi bắt được; Extract trên union chiếm phần lớn chi phí; intersection tốn 5 quan hệ mỗi phép gán so với 1 của interface; đặt tên alias không làm giảm Instantiations ở biến thể ví dụ wiki; bảng tra dựng từ union bằng key remapping chỉ tuyến tính khi gói vào interface; completion và chẩn đoán trong language service cũng tốn hơn 20 lần với union+Extract; skipLibCheck gần như không giúp vì chi phí nằm ở chỗ gọi; số của tsc --extendedDiagnostics trùng số đo qua API; trace của --generateTrace dồn sự kiện check vào file chứa chỗ gọi
```

Số sự kiện trong trace và các dòng giờ máy thay đổi giữa các lần chạy (trace chỉ ghi sự kiện đủ lâu, các lần chạy khác cho `app.ts` từ 80 tới 113); mọi bộ đếm còn lại tất định. Repro chạy bằng TypeScript 5.9.3 của repo. Bản ổn định mới nhất trên npm là 7.0.2, nhưng TypeScript 7.0 không kèm API lập trình nên repro không gọi được nó, và repro không được cài gói mới. Kết quả chưa được chạy lại trên TypeScript 7.0.2.
