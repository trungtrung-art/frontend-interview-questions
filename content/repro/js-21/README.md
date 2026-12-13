# Repro js-21: một gói bị nạp hai bản qua import và require (dual package hazard)

## Mục đích

Cho thấy bằng số liệu chạy thật trên Node, không cần mạng và không cài gói. Các gói giả nằm trong `goi/`, mỗi gói có `package.json` riêng với trường `"exports"`, và được nạp **theo tên gói** (self-reference) từ file `noi.mjs` nằm trong gói: `import()` đi theo điều kiện `"import"`, còn `createRequire(...)` đi theo điều kiện `"require"`. Mô phỏng: ứng dụng ESM import gói, một plugin CommonJS require gói và ném lỗi của thư viện, ứng dụng bắt lỗi rồi kiểm `instanceof`.

- **`goi/hai-ban`** (`"import"` → `esm/index.mjs`, `"require"` → `cjs/index.cjs`): hai file cùng nằm trong một thư mục gói (một `package.json`, một phiên bản) nhưng thư viện bị đánh giá 2 lần. Class lỗi của hai bản khác nhau, nên lỗi do plugin ném `instanceof LoiThuVien` (class ứng dụng import) là `false`, dù `err.name` vẫn là `LoiThuVien`. Hai store tách rời: dữ liệu plugin ghi, ứng dụng không thấy. Đường require đi qua `plugin-log.cjs` (đóng vai plugin CommonJS); `cjs/index.cjs` ghi `new Error().stack` lúc được đánh giá, và stack đó chỉ ra `plugin-log.cjs` là chỗ gọi `require()`.
- **`goi/wrapper`** (wrapper ESM bọc CommonJS): import và require vẫn trỏ hai file khác nhau (`wrapper.mjs`, `index.cjs`) nhưng chỉ bản CommonJS được đánh giá, đúng 1 lần, nên cùng class, cùng store.
- **`goi/module-sync`** (`"module-sync"` → `index.mjs`, `"default"` → `index.cjs`): trên Node có require(esm), cả import lẫn require đều nạp `index.mjs`, đánh giá 1 lần. `require()` trả về module namespace object, và đó là cùng object với namespace mà `import()` trả về.
- **`goi/module-sync` khi tắt require(esm)**: `kiem-tat-require-esm.mjs` chạy trong tiến trình con với cờ `--no-experimental-require-module` (tên mới `--no-require-module`), mô phỏng Node chưa có require(esm). Khi đó điều kiện `"module-sync"` không khớp, cả import lẫn require rơi vào `"default"` và nạp `index.cjs`, đánh giá 1 lần, cùng class, cùng store.
- **`goi/thuong-hieu`** (vẫn hai bản đầy đủ, có giảm thiểu): `LoiThuVien` có `static [Symbol.hasInstance]` kiểm một "thương hiệu" `Symbol.for(...)`, store đặt trên `globalThis[Symbol.for(...)]`. `instanceof` thành `true` và store dùng chung, nhưng vẫn là hai class khác nhau và mã vẫn bị đánh giá 2 lần. Một `Error` thường không bị nhận nhầm.
- **`goi/co-tla`** (chỉ ESM, có top-level await): `require()` ném `ERR_REQUIRE_ASYNC_MODULE`, còn `import()` nạp được.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Không có ngưỡng thời gian. Số lần đánh giá được đếm bằng một mảng nhật ký trên `globalThis` mà mỗi file vào của gói ghi thêm một dòng khi được đánh giá.

## Lệnh chạy

```bash
cd content/repro/js-21
node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node có require(esm) bật sẵn, tức `process.features.require_module` là `true` (v20.19+, v22.12+ hoặc mới hơn; đã chạy với Node 22.15.1). Không cần mạng. Chạy dưới một giây.

## Kết quả kỳ vọng

- `hai-ban`: import nạp `goi/hai-ban/esm/index.mjs`, require nạp `goi/hai-ban/cjs/index.cjs`, 2 lần đánh giá, cùng class `false`, `instanceof` `false`, `err.name` `LoiThuVien`, cùng store `false`, hai file thuộc cùng thư mục gói `true`, stack lúc đánh giá `cjs/index.cjs` chứa `plugin-log.cjs`.
- `wrapper`: hai file khác nhau, 1 lần đánh giá (`wrapper:cjs`), cùng class, `instanceof`, cùng store đều `true`.
- `module-sync`: cả hai nạp `goi/module-sync/index.mjs`, 1 lần đánh giá (`module-sync:esm`), require trả về namespace object, cùng namespace với import, cùng class, `instanceof`, cùng store đều `true`.
- `tắt require(esm)`: `process.features.require_module` là `false`, cả hai nạp `goi/module-sync/index.cjs`, 1 lần đánh giá (`module-sync:cjs`), cùng class, `instanceof`, cùng store đều `true`.
- `thuong-hieu`: 2 lần đánh giá, cùng class `false`, nhưng `instanceof` và cùng store `true`; `Error` thường không bị nhận nhầm.
- `co-tla`: require ném `ERR_REQUIRE_ASYNC_MODULE`, `import()` nạp được.
- Dòng cuối là `✓ Repro js-21 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11:

```text
[môi trường] Node 22.15.1; process.features.require_module: true
[hai bản] import nạp goi/hai-ban/esm/index.mjs, require nạp goi/hai-ban/cjs/index.cjs; số lần đánh giá: 2 (hai-ban:esm, hai-ban:cjs)
[hai bản] cùng class: false; lỗi từ plugin instanceof LoiThuVien của app: false; err.name: LoiThuVien; cùng store: false; app thấy dữ liệu plugin ghi: false
[hai bản] hai file thuộc cùng một thư mục gói (một package.json, một phiên bản): true
[hai bản] stack lúc đánh giá cjs/index.cjs có chỉ ra plugin-log.cjs (chỗ gọi require): true
[wrapper ESM] import nạp goi/wrapper/wrapper.mjs, require nạp goi/wrapper/index.cjs; số lần đánh giá: 1 (wrapper:cjs); cùng class: true; instanceof: true; cùng store: true
[module-sync] import nạp goi/module-sync/index.mjs, require nạp goi/module-sync/index.mjs; số lần đánh giá: 1 (module-sync:esm); require trả về namespace object: true; cùng namespace với import: true; cùng class: true; instanceof: true; cùng store: true
[tắt require(esm)] process.features.require_module: false; import nạp goi/module-sync/index.cjs, require nạp goi/module-sync/index.cjs; số lần đánh giá: 1 (module-sync:cjs); cùng class: true; instanceof: true; cùng store: true
[thương hiệu] số lần đánh giá: 2 (thuong-hieu:esm, thuong-hieu:cjs); cùng class: false; instanceof qua Symbol.hasInstance: true; cùng store qua globalThis[Symbol.for]: true
[thương hiệu] Error thường bị nhận nhầm là LoiThuVien: false
[top-level await] require gói có top-level await: ERR_REQUIRE_ASYNC_MODULE; import() vẫn nạp được: true
✓ Repro js-21 đạt kỳ vọng (Node 22.15): gói hai bản bị đánh giá 2 lần, instanceof false, store tách rời dù cùng một thư mục gói; wrapper ESM và module-sync chỉ đánh giá 1 lần và dùng chung class, store; thương hiệu Symbol.for sửa được instanceof và store nhưng vẫn nạp hai bản mã; require gói có top-level await ném ERR_REQUIRE_ASYNC_MODULE
```
