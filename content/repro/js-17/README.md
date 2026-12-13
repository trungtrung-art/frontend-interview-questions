# Repro js-17: đo bộ nhớ ngoài production để bắt hồi quy

## Mục đích

Repro có hai phần.

**`run.mjs` (Node, `npm run repro` chạy file này).** Mô phỏng tất định (PRNG có seed) dữ liệu bộ nhớ gửi về từ người dùng thật, để cho thấy hai cái bẫy khi phân tích:

1. **Thiên lệch tuổi phiên.** Bản cũ v1 rò 0,05 MB mỗi phút, bản mới v2 rò 0,15 MB mỗi phút (gấp ba). Trong giờ đầu rollout, phiên v1 đã mở tới 480 phút còn phiên v2 mới mở nhiều nhất 60 phút. Mỗi phiên có phần nền 40 MB, phần riêng của máy 0–20 MB, răng cưa GC 0–8 MB, và được lấy mẫu theo quá trình Poisson trung bình 5 phút một mẫu. Gộp mọi mẫu rồi lấy trung bình thì v2 trông *thấp hơn* v1. So cùng cửa sổ tuổi phiên 0–60 phút thì v2 cao hơn, và độ dốc theo tuổi phiên (hồi quy tuyến tính) ra khoảng 3 MB/giờ cho v1 và 9 MB/giờ cho v2, đúng như giá trị đặt vào mô phỏng.
2. **Lấy mẫu đều đặn bị lệch pha.** Bộ nhớ có đỉnh 30 giây mỗi 300 giây (10% thời gian). Lấy mẫu đều mỗi 300 giây thì tùy pha mà không bao giờ thấy đỉnh (0%) hoặc luôn thấy đỉnh (100%). Lấy mẫu Poisson với khoảng cách trung bình 300 giây thì thấy đỉnh ở khoảng 10% số mẫu.
3. **Canary nhỏ: bootstrap theo phiên, không theo mẫu.** Mỗi nhóm 300 phiên (tuổi phiên 0–60 phút), mỗi người dùng rò với hệ số riêng 0,5–1,5 lần tốc độ của phiên bản, nên các mẫu trong cùng phiên tương quan. Phép thử A/A (hai nhóm rò như nhau) vẫn ra chênh độ dốc khác 0; khoảng tin cậy 95% bootstrap theo phiên chứa 0, còn bootstrap theo mẫu hẹp hơn hẳn (dễ báo động nhầm). Khi canary rò gấp ba, khoảng tin cậy theo phiên nằm hẳn trên 0.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

**`trinh-duyet.mjs` (tùy chọn, cần Chromium của Playwright, `npm run repro` không chạy).** Dựng hai origin trên `127.0.0.1` (hai cổng) và mở trang bằng Chromium headless:

- Không có COOP/COEP: `crossOriginIsolated` là `false` và không có `performance.measureUserAgentSpecificMemory`.
- `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp`: `crossOriginIsolated` là `true`, API trả về object có `bytes` và `breakdown`. Ảnh khác origin không có header `Cross-Origin-Resource-Policy` bị chặn, ảnh có `Cross-Origin-Resource-Policy: cross-origin` thì tải được.
- `Cross-Origin-Embedder-Policy: credentialless`: vẫn isolated, ảnh khác origin không có CORP vẫn tải được.
- Trang có COOP `same-origin` mở popup khác origin: trong popup `window.opener` là `null`.
- Trang chỉ có `Document-Isolation-Policy: isolate-and-credentialless` (không COOP/COEP): vẫn `crossOriginIsolated`, gọi được API, và popup khác origin vẫn giữ `window.opener`.
- Quan sát phụ (in ra, không kiểm): với `chromium_headless_shell` mặc định của Playwright, trang đã `crossOriginIsolated` nhưng lời gọi API vẫn ném `SecurityError`. Phần kiểm chính dùng `channel: 'chromium'`.

Chromium được chạy với cờ `--enable-blink-features=ForceEagerMeasureMemory` để API trả kết quả ngay thay vì chờ lần GC kế tiếp.

## Lệnh chạy

```bash
cd content/repro/js-17
node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Không cần mạng, không cần trình duyệt, chạy dưới một giây.

Phần trình duyệt (tùy chọn, chạy từ gốc repo, cần đã cài Chromium cho Playwright):

```bash
node content/repro/js-17/trinh-duyet.mjs
```

## Kết quả kỳ vọng

`run.mjs`:

- Trung bình gộp: v2 thấp hơn v1.
- Cùng tuổi phiên 0–60 phút: v2 cao hơn v1.
- Độ dốc: v1 trong khoảng 3 ± 1 MB/giờ, v2 trong khoảng 9 ± 1 MB/giờ, v2 lớn hơn gấp đôi v1.
- Lấy mẫu đều: 0% (lệch pha 100 giây) và 100% (lệch pha 10 giây). Lấy mẫu Poisson: trong khoảng 10 ± 2%.
- Canary nhỏ: A/A có khoảng tin cậy theo phiên chứa 0 và rộng hơn 1,3 lần khoảng theo mẫu; canary rò gấp ba có khoảng tin cậy theo phiên nằm hẳn trên 0.
- Dòng cuối bắt đầu bằng `✓ Repro js-17 đạt kỳ vọng`, mã thoát 0.

`trinh-duyet.mjs`: dòng cuối `✓ Phần trình duyệt của repro js-17 đạt kỳ vọng`, mã thoát 0.

## Output mẫu

`run.mjs`, Node 22.15.1, Windows 11:

```text
[gộp mọi mẫu] trung bình v1 = 62.1 MB (95877 mẫu), v2 = 56.9 MB (12160 mẫu) → nhìn một con số thì tưởng v2 tốn ít bộ nhớ hơn
[cùng tuổi phiên 0–60 phút] trung bình v1 = 55.5 MB, v2 = 56.9 MB → v2 cao hơn 1.4 MB
[độ dốc theo tuổi phiên, cùng cửa sổ 0–60 phút] v1 = 3.2 MB/giờ, v2 = 9.1 MB/giờ (đặt vào mô phỏng: 3 và 9)
[đỉnh 30 giây mỗi 300 giây = 10% thời gian] lấy mẫu đều 300 giây: thấy đỉnh ở 0% hoặc 100% số mẫu tùy pha; lấy mẫu Poisson trung bình 300 giây: 10.1%
[canary nhỏ, 300 phiên mỗi nhóm] A/A cùng tốc độ rò: chênh độ dốc 1.5 MB/giờ, khoảng tin cậy 95% bootstrap theo phiên [-1.7; 4.4], theo mẫu [-0.5; 3.4] (hẹp hơn 1.6 lần)
[canary nhỏ, 300 phiên mỗi nhóm] canary rò gấp ba: chênh độ dốc 7.4 MB/giờ, khoảng tin cậy 95% theo phiên [4.9; 10.2]
✓ Repro js-17 đạt kỳ vọng: gộp mọi mẫu che mất hồi quy, so cùng tuổi phiên và độ dốc thì thấy; lấy mẫu đều bị lệch pha, Poisson thì không
```

`trinh-duyet.mjs`, Node 22.15.1, Playwright Chromium 159.0.8154.6, Windows 11 (số `bytes` dao động giữa các lần chạy):

```text
[quan sát phụ, headless shell] crossOriginIsolated=true, bytes=undefined, lỗi=SecurityError
[/khong-co-header] {"crossOriginIsolated":false,"coApi":false,"anhKhongCorp":true,"anhCoCorp":true}
[/require-corp] {"crossOriginIsolated":true,"coApi":true,"anhKhongCorp":false,"anhCoCorp":true,"bytes":472215,"coBreakdown":true}
[/credentialless] {"crossOriginIsolated":true,"coApi":true,"anhKhongCorp":true,"anhCoCorp":true,"bytes":471837,"coBreakdown":true}
[/dip] {"crossOriginIsolated":true,"coApi":true,"anhKhongCorp":true,"anhCoCorp":true,"bytes":519961,"coBreakdown":true}
[popup khác origin mở từ trang COOP same-origin] window.opener === null: true
[popup khác origin mở từ trang chỉ có Document-Isolation-Policy] window.opener !== null: true
Chromium 159.0.8154.6
✓ Phần trình duyệt của repro js-17 đạt kỳ vọng
```
