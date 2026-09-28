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
| [04-tai-trang-bundle.md](./04-tai-trang-bundle.md) | Tải trang và bundle | 9 |
| [05-pipeline-dung-hinh.md](./05-pipeline-dung-hinh.md) | Pipeline dựng hình | 9 |
| [06-realtime-nhieu-tab.md](./06-realtime-nhieu-tab.md) | Realtime và nhiều tab | 5 |
| [07-build-deploy.md](./07-build-deploy.md) | Build và deploy | 5 |

Mảng 6 và mảng 7 **đang viết dở**: mỗi mảng còn thiếu vài câu, và định danh có chỗ ngắt quãng
vì câu đã viết giữ số cũ để đợt sau điền vào đúng chỗ. Chỗ nào trỏ tới câu chưa có thì ghi thẳng
là "(chưa viết)" kèm tên đề tài.

Năm câu còn thiếu: `BroadcastChannel`; bóp ga timer ở tab nền; cả loạt tab reconnect cùng lúc;
`Cache-Control` của `index.html`; file tĩnh không băm tên.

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
