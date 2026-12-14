# Repro sec-06: kiểm tham số returnTo bằng so chuỗi thô và bằng URL parser

## Mục đích

Cho thấy bằng code chạy thật bốn cách kiểm tham số `returnTo` sau khi đăng nhập, với cùng một bộ 11 payload:

- `startsWith("/")`: chỉ nhận chuỗi bắt đầu bằng `/`.
- `startsWith(origin)`: nhận chuỗi bắt đầu bằng `/` hoặc bằng `https://app.example.com`.
- `parse rồi ghép pathname`: `new URL(raw, APP_ORIGIN)`, so `url.origin` với origin của app, rồi trả về `url.pathname + url.search + url.hash`.
- `parse rồi dùng url.href`: như trên nhưng trả về chính URL tuyệt đối đã kiểm (`url.href`), không ghép lại chuỗi.

Với mỗi chuỗi trả về, repro giải nó như trình duyệt giải header `Location` tương đối, theo URL hiện tại `https://app.example.com/login`, rồi ghi trình duyệt sẽ tới origin nào. Payload "lọt" là payload đưa người dùng ra khỏi `https://app.example.com`.

Repro dùng lớp `URL` của Node, cài đặt theo WHATWG URL Standard, cùng chuẩn với trình duyệt. Repro không chạy trình duyệt thật và không gửi request mạng.

## Lệnh chạy

```bash
cd content/repro/sec-06 && node run.mjs
```

Hoặc `npm run repro` ở gốc repo. Cần Node 22 trở lên. Không cần gói nào, không cần mạng.

## Kết quả kỳ vọng

- `startsWith("/")` để lọt 2/11: `//evil.com` và `/\evil.com`.
- `startsWith(origin)` để lọt 4/11: hai payload trên, cộng `https://app.example.com.evil.com/` và `https://app.example.com@evil.com/`.
- `parse rồi ghép pathname` chặn được cả sáu payload trên nhưng để lọt 2/11: `/.//evil.com` và `https://app.example.com//evil.com`. Cả hai có origin đúng là app, nhưng `pathname` là `//evil.com`; trả chuỗi đó làm `Location` thì trình duyệt hiểu là URL không scheme và đi tới `https://evil.com`.
- `parse rồi dùng url.href` để lọt 0/11. `/.//evil.com` thành `https://app.example.com//evil.com`, vẫn trong app.
- Dòng cuối là `✓ Repro sec-06 đạt kỳ vọng…`, mã thoát 0. Sai kỳ vọng thì in `✗ …` và thoát 1.

## Output mẫu

Node 22.15.1, Windows 11 (chỉ các dòng tóm tắt):

```text
[tom-tat] startsWith("/"): 2/11 payload đưa ra ngoài app: "//evil.com", "/\\evil.com"
[tom-tat] startsWith(origin): 4/11 payload đưa ra ngoài app: "//evil.com", "/\\evil.com", "https://app.example.com.evil.com/", "https://app.example.com@evil.com/"
[tom-tat] parse rồi ghép pathname: 2/11 payload đưa ra ngoài app: "/.//evil.com", "https://app.example.com//evil.com"
[tom-tat] parse rồi dùng url.href: 0/11 payload đưa ra ngoài app
✓ Repro sec-06 đạt kỳ vọng: startsWith("/") để lọt 2 payload, startsWith(origin) để lọt 4; parse và so origin đúng nhưng ghép lại pathname vẫn để lọt 2 payload có đường dẫn bắt đầu bằng //; redirect bằng url.href đã kiểm thì không lọt payload nào
```
