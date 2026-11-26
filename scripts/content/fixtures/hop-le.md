---
id: mau-01
mang: hieu-nang
tang: sau
tags: [inp]
lien-quan: [mau-02]
cap-nhat: 2026-11-26
---

:::vi
# Tiêu đề mẫu
## Tình huống
Chỉ số [[INP]] ở p75 là 480ms {e1}.
## Câu hỏi
Bạn làm gì?
## Sơ đồ
```mermaid
flowchart LR
  A --> B
```
## Cách xử lý
Đo trước.
## Bẫy: cách sửa hiển nhiên mà sai
Thêm useMemo khắp nơi.
## Đánh đổi
Tốn công.
## Câu đào sâu
- Vì sao?
## Trả lời mẫu 60 giây
Tôi đo trước {e1}.
:::

:::en
# Sample title
## Scenario
The p75 [[INP]] is 480ms {e1}.
## Question
What do you do?
## Diagram
```mermaid
flowchart LR
  A --> B
```
## How to approach it
Measure first.
## Trap: the obvious fix that is wrong
Adding useMemo everywhere.
## Trade-offs
Costs effort.
## Follow-up questions
- Why?
## 60-second model answer
I measure first {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/articles/inp
:::
