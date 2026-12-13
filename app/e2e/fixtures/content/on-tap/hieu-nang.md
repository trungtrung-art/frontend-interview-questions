# Ôn nhanh: Hiệu năng

Trang ôn nhỏ cho test. Đọc mục [Đo trước khi sửa](#2-đo-trước-khi-sửa) trước khi tối ưu. Xem thêm [trang ôn Backend](backend.md).

## Mục lục

1. [INP và long task](#1-inp-và-long-task)
2. [Đo trước khi sửa](#2-đo-trước-khi-sửa)

## 1. INP và long task

### Cốt lõi

INP đo độ trễ từ tương tác tới lần vẽ kế tiếp. Một long task chặn luồng chính làm INP xấu đi.

### Sơ đồ

```mermaid
flowchart LR
  Click[Click] --> Task[Long task]
  Task --> Ve[Vẽ khung hình]
```

## 2. Đo trước khi sửa

### Cốt lõi

Ghi profile trước, sửa sau. Bài gốc: [câu fx-01](../content/cau-hoi/hieu-nang/fx-01.md).

| Công cụ | Đo gì | Khi nào dùng | Ghi chú dài để bảng phải cuộn ngang trên màn hình hẹp |
| --- | --- | --- | --- |
| Performance panel | Long task, layout, paint | Khi tái hiện được ở máy mình | Bật CPU throttling 4x để gần máy người dùng thật hơn |
| web-vitals | INP ở người dùng thật | Khi cần p75 theo trang | Gửi kèm attribution để biết phần tử nào chậm |

### Cốt lõi

Mục trùng tên để kiểm id có hậu tố. Quay lại [mục INP](#1-inp-và-long-task).
