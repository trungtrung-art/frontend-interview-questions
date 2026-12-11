# Repro js-08: response cũ về sau ghi đè kết quả gợi ý

## Mục đích

Cho thấy vì sao ô gợi ý tìm kiếm hiện kết quả của từ khóa cũ, và so sánh các cách xử lý: không làm gì, debounce, đánh số request, `AbortController`. Repro cũng cho thấy hủy ở client không làm server ngừng phần việc đang chạy.

Repro chạy một server HTTP thật trên `127.0.0.1`. Server giữ response của từng từ khóa cho tới khi repro "thả" nó, nên thứ tự response về do repro quyết định, không phụ thuộc tốc độ máy. Client dùng `fetch` có sẵn của Node.

Kịch bản chung: gõ `a`, server nhận request `a`; gõ thêm thành `ab`, server nhận request `ab`; response `ab` được thả trước, response `a` được thả sau.

- **Không xử lý:** mỗi response về là hiển thị. Kỳ vọng: ô nhập là `ab` nhưng danh sách là kết quả của `a`.
- **Debounce (200 ms):** gõ `a`, `ab`, `abc` cách nhau 10 ms thì chỉ một request `abc` được gửi. Nhưng khi người dùng ngừng gõ sau `a` lâu hơn khoảng chờ, vẫn có hai request và lỗi y như cũ.
- **Đánh số request:** mỗi request lấy một số tăng dần, response chỉ được hiển thị nếu số của nó vẫn là số mới nhất. Hiển thị đúng `ab`, nhưng request `a` không bị hủy và server chạy hết việc cho nó.
- **`AbortController`:** mỗi lần gõ thì `abort()` request trước rồi tạo controller mới. Hiển thị đúng `ab`, request `a` bị reject với `AbortError` và được bỏ qua (không hiện như lỗi). Server thấy sự kiện `'close'` của response `a` khi `writableEnded` vẫn là `false` (kết nối bị cắt trước khi response xong), nhưng handler không nghe sự kiện đó nên vẫn chạy hết phần việc của `a`.
- **Abort, có một bước `await` không nhận signal sau `fetch`:** response `a` đã về và JSON đã đọc xong, client đang chờ một bước phụ thì người dùng gõ `ab`. `abort()` lúc này không còn thao tác nào để reject. Không kiểm lại signal thì kết quả `a` vẫn được hiển thị. Gọi `signal.throwIfAborted()` sau bước phụ thì hiển thị đúng `ab`.
- **Bước phụ của request đã bị thay thế ném lỗi thật:** như kịch bản trên, nhưng bước phụ của `a` ném `TypeError` (không phải `AbortError`) sau khi `a` đã bị `ab` thay thế. Lỗi này đi thẳng vào `catch`, không qua `throwIfAborted()`. Nếu `catch` chỉ lọc `AbortError` thì người dùng thấy lỗi của một request lỗi thời. Kiểm `signal.aborted` (với `AbortController`) hoặc so số thứ tự (với đánh số request) trong `catch` trước khi hiện lỗi thì lỗi đó bị bỏ qua.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1.

## Lệnh chạy

```bash
cd content/repro/js-08
node run.mjs
```

Hoặc `npm run repro` ở gốc repo (chạy mọi repro có `run.mjs`). Cần Node 22 trở lên (có sẵn `fetch`, `AbortSignal.throwIfAborted`). Không cần mạng: server nghe trên cổng ngẫu nhiên của `127.0.0.1`. Chạy khoảng hơn một giây.

## Kết quả kỳ vọng

- Không xử lý: hiển thị kết quả của `a` khi ô nhập là `ab`.
- Debounce gõ nhanh: server nhận đúng một request `abc`. Debounce khi ngừng gõ giữa chừng: server nhận 2 request, vẫn hiển thị kết quả của `a`.
- Đánh số request: hiển thị `ab`; request `a` không bị cắt; server chạy hết việc cho cả `ab` và `a`.
- `AbortController`: hiển thị `ab`; đúng 1 `AbortError` được bỏ qua, 0 lỗi hiện cho người dùng; server thấy kết nối `a` bị cắt nhưng vẫn chạy hết việc cho `a`.
- Abort không kiểm signal sau bước phụ: hiển thị `a`, không có `AbortError` nào. Có `throwIfAborted()`: hiển thị `ab`.
- Bước phụ của `a` ném `TypeError` sau khi bị thay thế: với cả `AbortController` và đánh số request, `catch` không kiểm thì 1 lỗi `TypeError` hiện cho người dùng; `catch` kiểm `signal.aborted` hoặc số thứ tự thì 0 lỗi hiện, 1 lỗi lỗi thời bị bỏ qua. Danh sách vẫn đúng `ab` trong cả bốn trường hợp.
- Dòng cuối là `✓ Repro js-08 đạt kỳ vọng…`, mã thoát 0.

## Output mẫu

Node 22.15.1, Windows 11:

```text
[không xử lý] ô nhập "ab", danh sách hiển thị kết quả của "a"
[debounce, gõ nhanh] gõ a, ab, abc cách nhau 10 ms: server nhận ["abc"]
[debounce, ngừng gõ lâu hơn khoảng chờ] ô nhập "ab", danh sách hiển thị kết quả của "a"; server nhận ["a","ab"]
[đánh số request] ô nhập "ab", danh sách hiển thị kết quả của "ab"; server chạy hết việc cho ["ab","a"], kết nối bị cắt sớm: []
[AbortController] ô nhập "ab", danh sách hiển thị kết quả của "ab"; AbortError đã nuốt: 1; lỗi hiện cho người dùng: 0; server thấy kết nối "a" bị cắt: true; server vẫn chạy hết việc cho ["ab","a"]
[abort, không kiểm signal sau bước await phụ] ô nhập "ab", danh sách hiển thị kết quả của "a"; AbortError: 0
[abort, có signal.throwIfAborted() sau bước await phụ] ô nhập "ab", danh sách hiển thị kết quả của "ab"; AbortError: 1
[abort + throwIfAborted, bước phụ của "a" ném TypeError sau khi bị thay thế, catch không kiểm signal.aborted] ô nhập "ab", danh sách hiển thị kết quả của "ab"; lỗi hiện cho người dùng: ["TypeError"]
[abort + throwIfAborted, bước phụ của "a" ném TypeError sau khi bị thay thế, catch kiểm signal.aborted trước khi hiện lỗi] ô nhập "ab", danh sách hiển thị kết quả của "ab"; lỗi hiện cho người dùng: []; lỗi lỗi thời đã bỏ qua: 1
[đánh số request, bước phụ của "a" ném TypeError sau khi bị thay thế, catch không kiểm số thứ tự] ô nhập "ab", danh sách hiển thị kết quả của "ab"; lỗi hiện cho người dùng: ["TypeError"]
[đánh số request, bước phụ của "a" ném TypeError sau khi bị thay thế, catch kiểm số thứ tự trước khi hiện lỗi] ô nhập "ab", danh sách hiển thị kết quả của "ab"; lỗi hiện cho người dùng: []; lỗi lỗi thời đã bỏ qua: 1
✓ Repro js-08 đạt kỳ vọng: không xử lý và debounce đều hiện kết quả cũ; đánh số và AbortController hiện đúng; server vẫn chạy hết việc của request đã bị hủy; lỗi thật của request đã bị thay thế chỉ bị chặn khi catch kiểm lại
```
