# Repro react-24: bấm Gửi hai lần ở form thanh toán

## Mục đích

Cho thấy vì sao một form thanh toán tạo hai đơn khi bị bấm Gửi hai lần, và từng lớp chặn làm được gì, trên React 19:

- **Phần A.** Nút `disabled` điều khiển bằng state tự quản lý. Nếu handler `await` mã hóa thẻ rồi mới `setSubmitting(true)`, lần bấm thứ hai rơi vào lúc nút chưa bị khóa nên cả hai lần đều gửi đơn. Khóa ngay đầu handler thì lần bấm thứ hai bị chặn.
- **Phần B.** `useActionState` với `<form action={formAction}>` mà nút không bị khóa: React xếp hàng hai lần submit và chạy lần lượt (mỗi lúc một request), nhưng vẫn chạy cả hai, nên server vẫn tạo hai đơn. Xếp hàng không phải chống trùng.
- **Phần C.** Nút Gửi là component con của form, gọi `useFormStatus` và đặt `disabled={pending}`: nút bị khóa ngay sau lần bấm đầu, server tạo một đơn. Gọi `useFormStatus` ngay trong component render `<form>` thì `pending` luôn `false`, nút không bao giờ bị khóa, server tạo hai đơn.
- **Phần D.** Submit không đi qua nút (gọi `form.requestSubmit()` hai lần, như phím tắt hay code tự submit) thì nút bị khóa cũng không chặn được: hai đơn. Cho `reducerAction` tự trả lại state cũ khi state trước đã có mã đơn thì lần thứ hai thành no-op: một đơn.
- **Phần E.** Server giả lập có và không có `Idempotency-Key`. Client gửi một request, hết thời gian chờ nên gửi lại khi request gốc còn đang xử lý, rồi gửi lại lần nữa sau khi request gốc xong. Không có khóa: ba đơn. Có cùng một khóa: một đơn; lần gửi lại khi đang xử lý nhận 409, lần gửi lại sau khi xong nhận lại đúng đơn cũ.

Repro render component thật bằng React 19 (`react-dom/client`, bản development) trên DOM của `jsdom`, dùng `act` của React. Mỗi lần bấm là một lời gọi `act` riêng, nên React đã render xong và chạy hết microtask giữa hai lần bấm, giống hai task riêng của trình duyệt. Mọi "request" là promise do repro tự resolve, nên kết quả không phụ thuộc thời gian máy và không cần mạng. Phần E là JavaScript thuần, không dùng React.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1. Khi sửa tạm điều kiện chặn trong reducer của phần D thành `false`, repro in `✗ D chặn: reducer nhận state lần trước nên chỉ tạo 1 đơn (thấy 2)` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/react-24 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên và các gói `react`, `react-dom`, `jsdom` đã có trong `package.json` của repo (`npm install`). Không cần mạng.

## Kết quả kỳ vọng

- `A khoa-sau-await`: sau lần bấm đầu nút chưa bị khóa; mã hóa thẻ được gọi 2 lần; server tạo 2 đơn.
- `A khoa-ngay`: sau lần bấm đầu nút đã bị khóa; mã hóa thẻ được gọi 1 lần; server tạo 1 đơn.
- `B`: reducer chạy 2 lần, tối đa 1 request cùng lúc (lần 2 chờ trong hàng đợi), `isPending` là `true` khi đang gửi; server tạo 2 đơn.
- `C useFormStatus trong component con`: nút bị khóa sau lần bấm đầu; reducer chạy 1 lần; server tạo 1 đơn.
- `C useFormStatus cùng component với form`: `pending` chưa từng là `true`; nút không bị khóa; server tạo 2 đơn.
- `D không chặn trong reducer`: dù nút đã bị khóa, `requestSubmit()` hai lần vẫn làm reducer chạy 2 lần và server tạo 2 đơn.
- `D reducer bỏ lần thừa`: reducer vẫn chạy 2 lần nhưng server chỉ tạo 1 đơn; state cuối là `DH-1`.
- `E không Idempotency-Key`: server tạo 3 đơn.
- `E có Idempotency-Key`: server tạo 1 đơn; gửi lại khi request gốc đang xử lý nhận 409; gửi lại sau khi xong nhận lại `DH-1`.
- Dòng cuối là `✓ Repro react-24 đạt kỳ vọng…`, mã thoát 0.

jsdom không vẽ màn hình và không có người bấm thật, nên repro xét thuộc tính `disabled` của nút và số đơn server giả lập đã tạo. Trên jsdom, `click()` vào nút đang `disabled` không phát sự kiện submit, còn `requestSubmit()` thì vẫn phát. Server giả lập ở phần E chỉ là một `Map` trong bộ nhớ; server thật cần ghi khóa một cách nguyên tử (ví dụ ràng buộc unique trong database) để hai request đồng thời không cùng lọt qua.

## Output mẫu

Node 22.15.1, Windows 11, react 19.3.1, react-dom 19.3.1, jsdom 31.0.1:

```text
[A khoa-sau-await] bấm 2 lần: nút disabled sau lần 1=false; gọi mã hóa thẻ 2 lần; server tạo 2 đơn
[A khoa-ngay] bấm 2 lần: nút disabled sau lần 1=true; gọi mã hóa thẻ 1 lần; server tạo 1 đơn
[B use-action-state, nút không khóa] bấm 2 lần: reducer chạy 2 lần; request cùng lúc tối đa 1; lúc đang chờ: pending|-; server tạo 2 đơn; cuối: idle|DH-2
[C useFormStatus trong component con] bấm 2 lần: nút disabled sau lần 1=true; reducer chạy 1 lần; server tạo 1 đơn
[C useFormStatus cùng component với form] bấm 2 lần: pending từng là true=false; nút disabled sau lần 1=false; server tạo 2 đơn
[D requestSubmit 2 lần, không chặn trong reducer] nút disabled sau lần 1=true; reducer chạy 2 lần; server tạo 2 đơn
[D requestSubmit 2 lần, reducer bỏ lần thừa] reducer chạy 2 lần; server tạo 1 đơn; cuối: idle|DH-1
[E không Idempotency-Key] gửi 3 lần (1 gốc + 2 lần gửi lại): server tạo 3 đơn; log khong-khoa:201, khong-khoa:201, khong-khoa:201
[E có Idempotency-Key] gửi 3 lần cùng khóa: server tạo 1 đơn; gửi lại khi đang xử lý → 409; gửi lại sau khi xong → 201 DH-1 (replay=true)
✓ Repro react-24 đạt kỳ vọng: khóa sau await thì tạo 2 đơn; useActionState xếp hàng chứ không bỏ bớt; useFormStatus chỉ khóa được nút khi gọi trong component con của form; reducer dựa vào state trước để bỏ lần thừa; Idempotency-Key làm server chỉ tạo 1 đơn.
```
