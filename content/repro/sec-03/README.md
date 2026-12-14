# Repro sec-03: React tự escape tới đâu, cửa thoát nào lọt, và DOMPurify xử lý ra sao

## Mục đích

Kiểm bằng code thật những khẳng định mà câu sec-03 dựa vào:

1. Giá trị nhúng trong JSX (nội dung và thuộc tính) được React escape thành chữ.
2. React 19 thay URL `javascript:` trong `href`, kể cả viết hoa lẫn lộn và có khoảng trắng đầu.
3. URL `data:text/html,...` trong `href` thì React **không** chặn.
4. `dangerouslySetInnerHTML` đưa chuỗi ra nguyên văn.
5. DOMPurify với allowlist hẹp loại các vector thường gặp: thuộc tính sự kiện, `javascript:` và `data:` trong `href`, `<svg><script>`, `<iframe srcdoc>`.
6. Sửa chuỗi **sau** khi sanitize (ở đây là "giải mã entity cho đẹp") sinh lại một thẻ `<img onerror>` sống: lý do không được sửa đầu ra của sanitizer.
7. Hàm kiểm URL bằng `new URL()` và allowlist scheme `http:`/`https:` chặn `javascript:` (kể cả viết hoa, có khoảng trắng) và `data:`, vẫn nhận đường dẫn tương đối.

## Giới hạn

- Phần React dùng `renderToString` của `react-dom/server` (đường render phía server). Repro không chạy React phía client trong trình duyệt.
- DOMPurify chạy trên `jsdom`, không phải trình duyệt thật. Repro không thử các bypass dạng mutation XSS phụ thuộc parser của từng trình duyệt.
- Repro không kiểm CSP hay Trusted Types.

## Lệnh chạy

```bash
cd content/repro/sec-03 && node run.mjs
```

Dùng `react`, `react-dom`, `jsdom`, `dompurify` có sẵn trong `node_modules` ở gốc repo.

## Kết quả kỳ vọng

- JSX text: `<div>&lt;img src=x onerror=alert(1)&gt;</div>`.
- Thuộc tính `title` chứa `" onmouseover="x` ra `&quot; onmouseover=&quot;x`, không thoát khỏi thuộc tính.
- `href` `javascript:alert(1)` và ` JaVaScRiPt:alert(1)` bị React thay bằng `javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')`.
- `href` `data:text/html,...` được giữ nguyên.
- `dangerouslySetInnerHTML` ra nguyên văn `<img src=x onerror=alert(1)>`.
- DOMPurify: `<img onerror>`, `<svg><script>`, `<iframe srcdoc>` bị bỏ hẳn; `<a href="javascript:...">` và `<a href="data:...">` thành `<a>x</a>`; `<p onclick>` thành `<p>ok</p>`; `<b>` và link `https:` được giữ.
- Thay `&lt;`/`&gt;` sau sanitize sinh lại một thẻ `img` có `onerror="alert(1)"`.
- `safeHref` trả `null` cho `javascript:` (mọi cách viết) và `data:`, trả URL đầy đủ cho `https:` và đường dẫn tương đối.
- Dòng cuối là `Tổng: 19 OK, 0 SAI`, mã thoát 0. Sai kỳ vọng thì in `SAI` ở dòng tương ứng và thoát 1.

## Output mẫu

React 19.3.1, DOMPurify 3.5.0, Node v22.15.1: `Tổng: 19 OK, 0 SAI`. Trích:

```
OK   href " JaVaScRiPt:alert(1)": bị chặn
      <a href="javascript:throw new Error(&#x27;React has blocked a javascript: URL as a security precaution.&#x27;)">x</a>
OK   href data:text/html: React giữ nguyên (không chặn)
      <a href="data:text/html,&lt;script&gt;alert(1)&lt;/script&gt;">x</a>
OK   dangerouslySetInnerHTML: payload lọt nguyên văn
      <div><img src=x onerror=alert(1)></div>
OK   DOMPurify: <a href="data:text/html,<script>alert(1)</script>">x</a>
      => <a>x</a>
OK   Sửa sau sanitize: sinh lại thẻ img có onerror
      sanitize => <p>&lt;img src=x onerror=alert(1)&gt;</p> ; sau replace => <p><img src=x onerror=alert(1)></p>
```
