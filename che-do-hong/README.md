# Câu hỏi chế độ hỏng

Bộ câu hỏi tổ chức theo **chế độ hỏng trong production**, không theo chủ đề. Mỗi câu bắt đầu từ
một triệu chứng có số liệu cụ thể rồi truy ngược về cơ chế.

Khác với phần trắc nghiệm, những câu này không học thuộc được: muốn trả lời phải có mô hình
nhân quả đúng.

## Các mảng

| File | Mảng | Số câu |
|---|---|---|
| [01-react-render.md](./01-react-render.md) | React render và cập nhật | 12 |
| [02-bo-nho.md](./02-bo-nho.md) | Bộ nhớ | 9 |
| [03-mang-bat-dong-bo.md](./03-mang-bat-dong-bo.md) | Mạng và bất đồng bộ | 11 |
| [04-tai-trang-bundle.md](./04-tai-trang-bundle.md) | Tải trang và bundle | 5 |

Ba mảng còn lại — pipeline dựng hình, realtime và nhiều tab, build và deploy — sẽ thêm
theo từng đợt. Mảng 4 đang viết dở.

## Mở Chrome Task Manager

Nhiều câu bảo đọc một cột trong Chrome Task Manager. Cách mở:

- **macOS** — thanh menu **Window → Task Manager**. Không phải `Shift+Esc`, và không nằm trong
  menu More tools.
- **Windows và Linux** — menu ⋮ → **More tools → Task Manager**, hoặc `Shift+Esc`.

Cột **Memory footprint** và cột **JavaScript Memory** đo hai thứ khác nhau: footprint là bộ nhớ
của cả tiến trình, JavaScript Memory chỉ là heap V8. Node DOM nằm ở heap Oilpan của Blink nên
**không** vào cột JavaScript Memory — đo được chênh 5,01MB so với 0,40MB, xem
[số đo](../docs/superpowers/2026-09-25-so-do-chrome-mang-2.md).

Nếu cột cần đọc không hiện, chuột phải vào hàng tiêu đề để bật thêm cột.

## Khuôn một câu

Đúng 9 mục, đúng thứ tự: Tình huống · Câu hỏi · Thực sự đang xảy ra gì · Cách chứng minh ·
Cách sửa · Vì sao cách sửa hiển nhiên lại sai · Đánh đổi · Câu đào sâu · Nối với

Mục **"Vì sao cách sửa hiển nhiên lại sai"** là phần quan trọng nhất — nó chặn câu trả lời
học thuộc và là chỗ người phỏng vấn đào sâu.

## Kiểm tra

```bash
node tools/check-che-do-hong.mjs
```

Soi đủ 9 mục và đúng thứ tự, định danh không trùng, độ dài tối thiểu 2.500 ký tự, mục
"Câu đào sâu" có ít nhất 2 ý, và mọi link trong "Nối với" trỏ tới định danh có thật.
