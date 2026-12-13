---
id: react-20
mang: react
tang: sau
tags: [react, server-functions, security, authorization, cve]
lien-quan: [react-19, react-04, react-24]
cap-nhat: 2026-12-14
---

:::vi
# Server Function xóa bài không kiểm quyền vì "chỉ admin thấy nút", đúng lúc React công bố lỗ hổng nghiêm trọng ở Server Components
## Tình huống
Giả sử app dùng React Server Components qua một framework. File `actions.ts` có `'use server'` ở đầu và export `deletePost(postId)`, hàm này gọi thẳng `db.post.delete`. Nút Xóa chỉ được render ở trang `/admin`, và trang đó đã kiểm người dùng là admin, nên khi review có người nói "hàm này chỉ gọi từ nút admin, không cần kiểm quyền".

Cùng tuần đó, nhóm React công bố một lỗ hổng thực thi mã từ xa không cần xác thực trong React Server Components {e2}. Đề bài cho thêm: [[Lockfile]] của app có `react-server-dom-webpack@19.2.1`, vì đội đã nâng cấp ngay sau thông báo đầu tiên, và log đêm qua có khoảng 40 request POST tới endpoint của action từ một tài khoản user thường {e9}.
## Câu hỏi
Bạn sửa `deletePost` thế nào để nó an toàn khi bị gọi thẳng, và bạn phản ứng với thông báo lỗ hổng ra sao: xác định app có bị ảnh hưởng không, nâng lên phiên bản nào, kiểm lại bằng cách nào?
## Sơ đồ
Nút bị ẩn không phải là lớp bảo vệ. Request đi thẳng tới endpoint, nên mọi kiểm tra phải nằm trong hàm.

```mermaid
sequenceDiagram
  participant A as Admin (giao diện)
  participant K as Kẻ gọi trực tiếp
  participant E as Endpoint Server Function
  participant F as deletePost
  participant D as Data Access Layer
  A->>E: "POST (bấm nút Xóa)"
  K->>E: "POST tự dựng, đối số tùy ý"
  E->>F: Giải mã đối số, gọi hàm
  F->>F: Validate đối số
  F->>F: Xác thực: ai đang gọi?
  F->>D: "Phân quyền: được xóa bài này không?"
  D-->>F: Cho phép hoặc từ chối
  Note over K,F: Thiếu ba bước kiểm thì kẻ gọi trực tiếp xóa được như admin
```

Quy trình phản ứng khi có thông báo lỗ hổng ở framework:

```mermaid
flowchart TD
  A["Đọc thông báo bảo mật"] --> B{"App có dùng React Server Components?"}
  B -->|Không| C["Ghi nhận không bị ảnh hưởng"]
  B -->|Có| D["Tìm phiên bản: npm ls react-server-dom-*, phiên bản framework"]
  D --> E{"Nằm trong danh sách bị ảnh hưởng?"}
  E -->|Có| F["Nâng lên bản an toàn mới nhất của dòng đang dùng"]
  E -->|Ngoài danh sách| G["Đọc advisory mới nhất, không tự suy ra"]
  F --> H["Kiểm lại lockfile, chạy test, deploy"]
  G --> H
  H --> I["Theo dõi bài cập nhật, CVE tiếp theo"]
  I --> A
```
## Cách xử lý
**1. Đo.** Có hai việc chạy song song.

- Tái hiện lỗ hổng phân quyền: đăng nhập bằng admin, bấm Xóa, trong Network panel của Chrome DevTools chuột phải vào request đó và chọn Copy as cURL {e11}. Đổi cookie sang của một user thường rồi gửi lại. Nếu bài bị xóa thì lỗi đã được chứng minh, không còn là phỏng đoán. Repro đi kèm làm đúng việc này trên một mô hình endpoint: user thường không thấy nút Xóa, nhưng request POST gửi thẳng vẫn xóa được bài {e8}.
- Xác định phiên bản: chạy `npm ls react-server-dom-webpack react-server-dom-parcel react-server-dom-turbopack`, lệnh này in mọi đường dẫn tới đúng các gói được nêu tên trong cây phụ thuộc {e6}. Ghi lại cả phiên bản framework, vì thông báo nói một số framework và bundler phụ thuộc, khai báo peer dependency, hoặc đóng gói kèm các gói bị ảnh hưởng {e2}. `npm audit` gửi mô tả các phụ thuộc lên registry và nhận báo cáo lỗ hổng đã biết {e7}.
- Đo thiệt hại từ khoảng 40 request POST trong log {e9}: lấy id bài trong từng request, đối chiếu với bảng bài viết hoặc audit log để biết bài nào đã mất, của ai, lúc nào {e17}.

**2. Khoanh vùng.** Tìm mọi chỗ có `'use server'` bằng `grep -rnE "['\"]use server['\"]" src` hoặc tìm toàn project trong IDE. Phải tìm cả hai dạng: directive ở đầu thân một hàm async cũng đánh dấu hàm đó là hàm client gọi được, nên Server Function khai báo inline trong component cũng là endpoint {e1}. Đặt directive ở đầu file thì mọi export trong file đó thành [[Server Function]], dùng được ở bất cứ đâu, kể cả được import vào code client {e1}. Gọi một Server Function nghĩa là gửi request mạng chứa bản serialize của đối số {e1}. React viết rằng đối số của Server Function hoàn toàn do client kiểm soát {e1}. Tài liệu Next.js nói thẳng rằng kiểm tra xác thực ở cấp trang không áp dụng cho Server Action định nghĩa trong trang đó {e4}. Vậy kiểm admin ở `/admin` không bảo vệ `deletePost`.

Về lỗ hổng, thông báo đầu tiên (CVE-2025-55182, CVSS 10.0) liệt kê các bản 19.0, 19.1.0, 19.1.1, 19.2.0 của `react-server-dom-webpack`, `react-server-dom-parcel`, `react-server-dom-turbopack` {e2}. Thông báo thứ hai về DoS và lộ mã nguồn mở rộng danh sách tới 19.0.3, 19.1.3, 19.2.3 {e3}. Danh sách đó dừng ở 19.1.3, nhưng cùng bài ghi 19.1.4 là bản vá chưa đủ và chỉ 19.0.4, 19.1.5, 19.2.4 là an toàn {e3}. Vậy với dòng 19.1, tính an toàn từ 19.1.5, không phải 19.1.4. App có 19.2.1 nên vẫn bị ảnh hưởng, dù 19.2.1 từng là bản vá của đợt đầu {e2}{e3}. Chưa hết: advisory tháng 7/2026 (CVE-2026-44907, DoS) ghi bị ảnh hưởng tới 19.0.7, 19.1.8, 19.2.7 {e14}, và advisory tháng 11/2026 (CVE-2026-126187, RCE không cần xác thực) ghi bị ảnh hưởng 19.0.0–19.0.8, 19.1.0–19.1.9, 19.2.0–19.2.8 và 19.3.0 {e13}. Repro mã hóa cả bốn advisory và đánh giá 19.2.1 là bị ảnh hưởng {e8}.

**3. Sửa hàm.** Trong `deletePost` làm ba bước theo thứ tự: validate đối số, xác thực người gọi, rồi phân quyền trên đúng bài viết. React yêu cầu validate đối số và kiểm người dùng đang đăng nhập có được làm hành động đó {e1}. Next.js nhắc thêm rằng ngoài xác thực phải kiểm quyền trên đúng tài nguyên để tránh [[IDOR]] {e4}. Gom phần này vào một [[Data Access Layer]] chỉ chạy trên server để Server Function mỏng đi {e4}.

```ts
'use server';
import { z } from 'zod';
import { deletePostAsUser } from '@/data/posts'; // Data Access Layer, import 'server-only'

const PostId = z.string().regex(/^p\d{1,12}$/);

export async function deletePost(rawId: unknown) {
  const parsed = PostId.safeParse(rawId);           // 1. validate: không tin đối số
  if (!parsed.success) return { error: 'invalid' };
  return deletePostAsUser(parsed.data);             // 2-3. DAL: auth() rồi kiểm admin hoặc chủ bài
}
```

`safeParse` trả về một object kết quả chứa dữ liệu đã parse hoặc `ZodError`, không ném lỗi {e12}. Chỉ trả về những gì giao diện cần, không trả nguyên bản ghi trong database {e4}. Với thao tác tốn kém như ghi database, Next.js khuyên cân nhắc giới hạn tần suất gọi {e4}. Kiểm quyền trong hàm không phân biệt được request do admin chủ động gửi với request mà một trang khác dụ trình duyệt của admin gửi kèm cookie, tức [[CSRF]]. Next.js chỉ cho gọi Server Action bằng phương thức POST, và tài liệu viết điều này chặn phần lớn lỗ hổng CSRF trên trình duyệt hiện đại, nhất là khi cookie SameSite là mặc định {e4}. Next.js còn so header `Origin` với `Host` (hoặc `X-Forwarded-Host`) và hủy request nếu không khớp {e4}. Chạy sau reverse proxy mà domain khác với server thì khai báo host tin cậy trong `experimental.serverActions.allowedOrigins` {e4}.

**4. Sửa phiên bản.** Lấy bản vá từ advisory mới nhất, không lấy từ trí nhớ. Bài cập nhật 2026-01-26 ghi 19.0.4, 19.1.5, 19.2.4 là an toàn {e3}, nhưng các bản đó nằm trong danh sách bị ảnh hưởng của advisory tháng 11/2026 {e13}. Tại 2026-12-07, nâng lên 19.0.9, 19.1.10, 19.2.9 hoặc 19.3.1 tùy dòng đang dùng {e13}. Dùng framework thì theo bản vá mới nhất của dòng framework đang dùng, không theo bảng cũ: thông báo 2025-12-03 ghi Next.js 15.5.x nâng lên 15.5.10 {e2}, còn đợt bảo mật tháng 11/2026 của Next.js đã phát hành v16.4.5 và v15.5.29 {e15}. Bản sao lồng nhau mà `npm ls` tìm ra thì nâng gói cha lên bản đã kéo bản vá; gói cha chưa có bản mới thì dùng trường `overrides` trong `package.json`, trường này thay một gói trong cây phụ thuộc bằng phiên bản khác {e16}. `overrides` chỉ có hiệu lực ở `package.json` gốc của project {e16}. Đừng dựa vào biện pháp tạm của nhà cung cấp hosting, vì thông báo viết rằng không nên phụ thuộc vào chúng để bảo vệ app {e2}. Nếu dòng phiên bản đang dùng chưa có bản vá thì vẫn nâng lên một bản đã vá ở dòng khác, vì thông báo yêu cầu nâng lên bất kỳ bản đã vá nào ngay lập tức {e2}; với framework như Next.js thì lấy bản vá mới nhất trong đúng dòng phát hành mà thông báo liệt kê {e2}. Còn câu "app đã bị khai thác chưa" thì phải trả lời riêng, vá xong không có nghĩa là sạch: rà log các POST bất thường tới endpoint Server Function trong khoảng từ lúc lỗ hổng công bố tới lúc vá, xem tiến trình và file lạ trên server, và vì đây là lỗ hổng thực thi mã từ xa nên xoay vòng các secret mà tiến trình server đọc được; đây là nhận định kinh nghiệm về ứng phó sự cố, không phải hướng dẫn trong thông báo {e18}. Thông báo thứ hai cũng nói secret viết cứng trong mã nguồn có thể bị lộ, còn secret lúc chạy như `process.env.SECRET` thì không {e3}. Vậy tiện thể rà các Server Function có hằng số bí mật và chuyển sang biến môi trường.

**5. Kiểm lại.** Gửi lại đúng lệnh cURL bằng cookie user thường: phải bị từ chối và bài còn nguyên. Repro kiểm các trường hợp này trên mô hình: người lạ nhận 401, user khác nhận 403, đối số là object `{"$ne":null}` hoặc chuỗi 10000 ký tự nhận 400, bài không bị xóa {e8}. Viết test tích hợp để lỗi không quay lại, dựng giống repro: chạy server thật trên 127.0.0.1 bằng `node:http`, tạo sẵn bảng session với token cho chủ bài, user khác và admin, gửi POST bằng `fetch` không kèm cookie cho người lạ và kèm cookie `sid=` cho từng vai còn lại, rồi kiểm cả mã trạng thái lẫn việc bài còn trong database {e8}. Với các bài đã mất ở bước 1, khôi phục từ backup hoặc bỏ cờ soft delete nếu bảng có, báo cho chủ bài và ghi biên bản sự cố {e17}. Chạy lại `npm ls` và soát cả bản sao lồng nhau: repro có một [[Lockfile]] mẫu mà bản ở gốc là 19.2.9 nhưng một gói khác vẫn kéo theo bản 19.2.1 {e8}. Sau khi nâng gói cha hoặc thêm `overrides`, `npm ls` chỉ được còn bản đã vá. Cuối cùng, theo dõi tiếp vì thông báo thứ hai viết rằng sau một lỗ hổng nghiêm trọng, các nhà nghiên cứu soi các nhánh code lân cận để tìm cách vượt qua bản vá {e3}.
## Bẫy: cách sửa hiển nhiên mà sai
**"Ẩn nút, kiểm ở trang, hoặc chặn ở Proxy là đủ."** Next.js cảnh báo đúng lỗi này: Server Action gọi được bằng request POST trực tiếp, không chỉ qua giao diện, và phải kiểm xác thực, phân quyền bên trong từng action {e4}. Tài liệu xác thực của Next.js cũng viết Proxy hữu ích cho kiểm tra ban đầu nhưng không nên là lớp phòng thủ duy nhất {e5}. Repro cho thấy trên mô hình: user thường không thấy nút, vẫn xóa được bài {e8}.

**"Chỉ cần kiểm đã đăng nhập."** Xác thực trả lời "ai đang gọi", không trả lời "người đó có được xóa bài này không". Repro cho thấy hàm chỉ kiểm đăng nhập vẫn để user Bình xóa bài của user An, tức [[IDOR]] {e8}.

**"Đã vá hôm thông báo đầu, xong rồi."** Bản 19.2.1 là bản vá của [[CVE]] đầu tiên nhưng nằm trong danh sách bị ảnh hưởng của đợt sau, và các bản 19.0.3, 19.1.4, 19.2.3 cũng được ghi là chưa đủ {e2}{e3}. Cả bản 19.2.4, bản an toàn của tháng 1/2026, cũng nằm trong danh sách bị ảnh hưởng của advisory tháng 11/2026 {e13}. Repro cho thấy cùng bản 19.2.4 là đã vá khi tính tới 2026-01-26 và bị ảnh hưởng khi tính tới 2026-12-07 {e8}.

**"App không viết Server Function nào nên không bị."** Thông báo viết rằng app không có endpoint Server Function nào vẫn có thể bị ảnh hưởng nếu app hỗ trợ React Server Components {e2}. Lý do là lỗi nằm ở cách React giải mã payload gửi tới endpoint Server Function, tức nằm trong gói `react-server-dom-*` mà framework cài hoặc đóng gói kèm, không nằm trong code app tự viết {e2}. Ngược lại, thông báo viết rằng app có code React không dùng server thì không bị ảnh hưởng {e2}.
## Đánh đổi
Kiểm đủ trong mọi Server Function có giá: mỗi lần gọi thêm bước đọc session và thường thêm một truy vấn để biết chủ tài nguyên, schema validate phải giữ đồng bộ với kiểu dữ liệu, và [[Data Access Layer]] là thêm một tầng phải bảo trì {e10}.

Không nên dùng Server Function cho đọc dữ liệu: React viết chúng được thiết kế cho mutation, không khuyên dùng để fetch dữ liệu, và framework thường xử lý từng action một, không cache giá trị trả về {e1}. API cần cho bên thứ ba gọi, có phiên bản và tài liệu ổn định, thì một route handler hay API riêng rõ ràng hơn một endpoint do framework sinh {e10}.

Nâng cấp khẩn cấp cũng có rủi ro: chỉ nâng bản vá trong cùng dòng (19.2.x lên 19.2.9 tại 2026-12-07) để giảm thay đổi, vì advisory có bản vá riêng cho từng dòng {e13}{e10}. Nhưng có dòng phải nhảy xa hơn: Next.js 13.3 tới 13.5 được hướng dẫn nâng lên 14.2.35 {e2}. Giới hạn tần suất chặn được lạm dụng nhưng có thể chặn nhầm người dùng thật nếu đặt ngưỡng quá chặt {e10}.
## Câu đào sâu
- **Next.js đã mã hóa id của action và bỏ action không dùng khỏi bundle, vậy còn cần kiểm quyền không?** Có. Tài liệu nói các tính năng này giảm rủi ro khi thiếu lớp xác thực, nhưng vẫn phải coi Server Action là gọi được bằng POST trực tiếp và kiểm xác thực, phân quyền trong từng action {e4}.
- **Log có khoảng 40 request POST từ một user thường. Sau khi vá, làm sao biết đã có bài bị xóa thật, khôi phục thế nào, báo cho ai?** Con số là giả định của đề {e9}. Lấy id bài trong từng request, đối chiếu với bảng bài viết hoặc audit log để ra danh sách bài đã mất, khôi phục từ backup hoặc soft delete, báo chủ bài và người phụ trách bảo mật, rồi khóa hoặc xem lại tài khoản đã gửi request {e17}.
- **Bản ở gốc đã vá nhưng một plugin cũ kéo theo `react-server-dom-webpack` 19.2.1 lồng bên trong. Ép bản lồng đó thế nào, kiểm lại ra sao?** Nâng plugin nếu đã có bản mới; chưa có thì thêm `overrides` để thay gói đó trong cây phụ thuộc bằng phiên bản đã vá {e16}. Đặt `overrides` ở `package.json` gốc, vì npm không xét `overrides` trong gói đã cài hay trong workspace {e16}. Rồi chạy lại `npm ls react-server-dom-webpack`, lệnh này in mọi đường dẫn tới gói đó, phải chỉ còn bản đã vá {e6}.
- **Làm sao biết khi có advisory mới?** Chạy `npm audit` định kỳ, lệnh này gửi mô tả phụ thuộc lên registry và nhận báo cáo lỗ hổng đã biết {e7}. Đừng chỉ chờ blog react.dev: advisory RCE tháng 11/2026 được công bố trên GitHub Advisory Database {e13}.
- **Lockfile không có `react-server-dom-*` thì có chắc an toàn không?** Chưa chắc. Thông báo nói có framework đóng gói kèm các gói bị ảnh hưởng, và có bảng phiên bản riêng cho từng framework {e2}. Phải đối chiếu cả phiên bản framework.
- **`deletePost` đã kiểm session và quyền. Một trang khác dựng form tự submit tới endpoint action khi admin đang đăng nhập, cookie gửi kèm. Hàm có chặn được không?** Kiểm quyền trong hàm không chặn được, vì request mang đúng cookie của admin. Lớp chặn là của framework: Next.js chỉ nhận Server Action qua POST, điều tài liệu nói chặn phần lớn CSRF khi cookie SameSite là mặc định, và so `Origin` với `Host` rồi hủy request lệch host {e4}. Việc của đội là không tắt các lớp này và không thêm host lạ vào `allowedOrigins` {e4}.
- **Deploy sau reverse proxy thì mọi Server Action bị hủy vì `Origin` khác `Host`. Sửa thế nào?** Tài liệu khuyên dùng `experimental.serverActions.allowedOrigins` để khai báo thêm host tin cậy khi server API khác domain production {e4}. Chỉ thêm đúng domain của mình, vì mỗi host thêm vào là một nguồn được phép gọi action {e4}.
## Trả lời mẫu 60 giây
Một Server Function được export là một endpoint công khai: client gọi nó bằng request mạng với đối số do client kiểm soát hoàn toàn {e1}, nên ẩn nút hay kiểm ở cấp trang không bảo vệ được nó {e4}. Tôi tái hiện bằng cách gửi lại request của admin dưới dạng cURL với cookie của user thường, và soát log để biết bài nào đã thật sự bị xóa. Cách sửa nằm trong từng hàm: validate đối số bằng schema, xác thực người gọi, rồi phân quyền trên đúng tài nguyên để tránh IDOR, trong một data access layer chỉ chạy trên server. Với thông báo lỗ hổng, tôi dùng npm ls tìm phiên bản react-server-dom và phiên bản framework, kể cả bản sao lồng nhau, rồi nâng lên bản vá của advisory mới nhất, hôm nay là 19.2.9 cho dòng của chúng tôi, không phải bản vá tháng 1 {e13}. Biện pháp tạm của hosting không thay được việc nâng cấp. Cái giá là thêm truy vấn mỗi lần gọi và rủi ro của lần nâng cấp gấp.
:::

:::en
# A delete Server Function skips permission checks because "only admins see the button", right as React discloses a critical vulnerability in Server Components
## Scenario
Suppose an app uses React Server Components through a framework. The file `actions.ts` starts with `'use server'` and exports `deletePost(postId)`, which calls `db.post.delete` directly. The Delete button is only rendered on the `/admin` page, and that page already checks that the user is an admin, so in code review someone says "this function is only called from the admin button, it does not need a permission check".

The same week, the React team discloses an unauthenticated remote code execution vulnerability in React Server Components {e2}. The problem also states: the app's [[Lockfile]] has `react-server-dom-webpack@19.2.1`, because the team upgraded right after the first announcement, and last night's logs show about 40 POST requests to the action endpoint from a regular user account {e9}.
## Question
How do you fix `deletePost` so it is safe when called directly, and how do you respond to the vulnerability announcement: decide whether the app is affected, which version to upgrade to, and how to verify?
## Diagram
A hidden button is not a layer of protection. Requests go straight to the endpoint, so every check has to live inside the function.

```mermaid
sequenceDiagram
  participant A as Admin (UI)
  participant K as Direct caller
  participant E as Server Function endpoint
  participant F as deletePost
  participant D as Data Access Layer
  A->>E: "POST (clicks Delete)"
  K->>E: "Hand-crafted POST, arbitrary arguments"
  E->>F: Decode arguments, call function
  F->>F: Validate arguments
  F->>F: "Authenticate: who is calling?"
  F->>D: "Authorize: may they delete this post?"
  D-->>F: Allow or deny
  Note over K,F: Without the three checks the direct caller deletes like an admin
```

The response process when a framework vulnerability is announced:

```mermaid
flowchart TD
  A["Read the security advisory"] --> B{"Does the app use React Server Components?"}
  B -->|No| C["Record as not affected"]
  B -->|Yes| D["Find versions: npm ls react-server-dom-*, framework version"]
  D --> E{"In the affected list?"}
  E -->|Yes| F["Upgrade to the latest safe version of the current line"]
  E -->|Not listed| G["Read the latest advisory, do not guess"]
  F --> H["Recheck the lockfile, run tests, deploy"]
  G --> H
  H --> I["Watch for updates and follow-up CVEs"]
  I --> A
```
## How to approach it
**1. Measure.** Two tracks run in parallel.

- Reproduce the authorization hole: log in as an admin, click Delete, and in the Chrome DevTools Network panel right-click that request and choose Copy as cURL {e11}. Swap the cookie for a regular user's and send it again. If the post is deleted, the bug is proven rather than guessed. The bundled repro does exactly this against a model endpoint: the regular user does not see the Delete button, yet a POST sent directly still deletes the post {e8}.
- Identify versions: run `npm ls react-server-dom-webpack react-server-dom-parcel react-server-dom-turbopack`, which prints every path to the named packages in the dependency tree {e6}. Record the framework version too, because the advisory says some frameworks and bundlers depended on, had peer dependencies for, or included the affected packages {e2}. `npm audit` sends a description of your dependencies to the registry and gets back a report of known vulnerabilities {e7}.
- Measure the damage from the roughly 40 POST requests in the logs {e9}: take the post id from each request and match it against the posts table or the audit log to learn which posts are gone, whose they were, and when {e17}.

**2. Narrow it down.** Find every `'use server'` with `grep -rnE "['\"]use server['\"]" src` or a project-wide search in the IDE. Look for both forms: the directive at the top of an async function body also marks that function as callable by the client, so a Server Function declared inline in a component is an endpoint too {e1}. With the directive at the top of a file, every export in that file becomes a [[Server Function]] that can be used anywhere, including imported in client code {e1}. Calling a Server Function means sending a network request that includes a serialized copy of the arguments {e1}. React states that arguments to Server Functions are fully client-controlled {e1}. The Next.js docs state plainly that a page-level authentication check does not extend to the Server Actions defined within that page {e4}. So the admin check on `/admin` does not protect `deletePost`.

On the vulnerability, the first advisory (CVE-2025-55182, CVSS 10.0) lists versions 19.0, 19.1.0, 19.1.1, 19.2.0 of `react-server-dom-webpack`, `react-server-dom-parcel`, `react-server-dom-turbopack` {e2}. The second advisory, on DoS and source code exposure, extends the list up to 19.0.3, 19.1.3, 19.2.3 {e3}. That list stops at 19.1.3, but the same post says 19.1.4 is an incomplete fix and only 19.0.4, 19.1.5, 19.2.4 are safe {e3}. So for the 19.1 line, safety starts at 19.1.5, not 19.1.4. The app has 19.2.1, so it is still affected, even though 19.2.1 was the fix for the first round {e2}{e3}. And it does not end there: the July 2026 advisory (CVE-2026-44907, DoS) lists versions up to 19.0.7, 19.1.8, 19.2.7 as affected {e14}, and the November 2026 advisory (CVE-2026-126187, unauthenticated RCE) lists 19.0.0–19.0.8, 19.1.0–19.1.9, 19.2.0–19.2.8 and 19.3.0 {e13}. The repro encodes all four advisories and classifies 19.2.1 as affected {e8}.

**3. Fix the function.** Inside `deletePost`, do three steps in order: validate the arguments, authenticate the caller, then authorize against that specific post. React asks you to validate arguments and to check that the logged-in user is allowed to perform the action {e1}. Next.js adds that beyond authentication you must check permission on the specific resource to prevent [[IDOR]] {e4}. Put this in a server-only [[Data Access Layer]] so the Server Function stays thin {e4}.

```ts
'use server';
import { z } from 'zod';
import { deletePostAsUser } from '@/data/posts'; // Data Access Layer, import 'server-only'

const PostId = z.string().regex(/^p\d{1,12}$/);

export async function deletePost(rawId: unknown) {
  const parsed = PostId.safeParse(rawId);           // 1. validate: never trust arguments
  if (!parsed.success) return { error: 'invalid' };
  return deletePostAsUser(parsed.data);             // 2-3. DAL: auth(), then admin or owner check
}
```

`safeParse` returns a result object containing either the parsed data or a `ZodError`, instead of throwing {e12}. Return only what the UI needs, not raw database records {e4}. For expensive operations such as database writes, Next.js recommends considering rate limiting {e4}. A permission check inside the function cannot tell a request the admin meant to send from one that another page tricks the admin's browser into sending with the cookie attached, which is [[CSRF]]. Next.js only lets Server Actions be invoked with the POST method, and the docs say this prevents most CSRF vulnerabilities in modern browsers, particularly with SameSite cookies being the default {e4}. Next.js also compares the `Origin` header to the `Host` header (or `X-Forwarded-Host`) and aborts the request if they do not match {e4}. Behind a reverse proxy whose domain differs from the server, declare the trusted hosts in `experimental.serverActions.allowedOrigins` {e4}.

**4. Fix the version.** Take the fixed version from the newest advisory, not from memory. The 2026-01-26 update calls 19.0.4, 19.1.5, 19.2.4 safe {e3}, but those versions are in the affected list of the November 2026 advisory {e13}. As of 2026-12-07, upgrade to 19.0.9, 19.1.10, 19.2.9 or 19.3.1 depending on your line {e13}. If you use a framework, take the latest patch of your framework line, not an old table: the 2025-12-03 advisory says Next.js 15.5.x goes to 15.5.10 {e2}, while the Next.js November 2026 security release shipped v16.4.5 and v15.5.29 {e15}. For a nested copy that `npm ls` finds, upgrade the parent package to a release that pulls in the fix; if the parent has no new release, use the `overrides` field in `package.json`, which replaces a package in the dependency tree with another version {e16}. `overrides` only takes effect in the project's root `package.json` {e16}. Do not rely on hosting provider mitigations, because the advisory says you should not depend on them to secure your app {e2}. If your release line has no patch yet, still move to a patched version in another line, because the advisory says to upgrade to any of the fixed versions immediately {e2}; for a framework like Next.js, take the latest patched version in your release line as the advisory lists {e2}. Whether the app was already exploited is a separate question, and patching does not make it clean: review logs for unusual POSTs to Server Function endpoints between disclosure and the patch, check the server for unknown processes and files, and since this is remote code execution, rotate the secrets the server process could read; this is an experience-based incident-response observation, not guidance from the advisory {e18}. The second advisory also says secrets hardcoded in source code may be exposed, while runtime secrets such as `process.env.SECRET` are not {e3}. So while you are at it, review Server Functions for hardcoded secrets and move them to environment variables.

**5. Verify.** Resend the same cURL command with the regular user's cookie: it must be rejected and the post must remain. The repro checks these cases on the model: an anonymous caller gets 401, another user gets 403, an argument that is the object `{"$ne":null}` or a 10000-character string gets 400, and no post is deleted {e8}. Write an integration test so the bug does not come back, built like the repro: run a real server on 127.0.0.1 with `node:http`, seed a session table with tokens for the owner, another user and an admin, send a POST with `fetch` with no cookie for the anonymous caller and carrying each other role's `sid=` cookie, then check both the status code and whether the post is still in the database {e8}. For the posts lost in step 1, restore them from backup or clear the soft delete flag if the table has one, tell the owners, and write an incident record {e17}. Rerun `npm ls` and check nested copies too: the repro has a sample [[Lockfile]] where the root copy is 19.2.9 but another package still pulls in 19.2.1 {e8}. After upgrading the parent or adding `overrides`, `npm ls` must show only fixed versions. Finally, keep watching, because the second advisory says that after a critical vulnerability researchers scrutinize adjacent code paths looking for ways to bypass the fix {e3}.
## Trap: the obvious fix that is wrong
**"Hiding the button, checking on the page, or blocking in Proxy is enough."** Next.js warns about exactly this: a Server Action is reachable via a direct POST request, not just through the UI, and you must verify authentication and authorization inside each action {e4}. The Next.js authentication docs also say Proxy is useful for initial checks but should not be your only line of defense {e5}. The repro shows it on the model: the regular user does not see the button and still deletes the post {e8}.

**"Just check that the user is logged in."** Authentication answers "who is calling", not "may this person delete this post". The repro shows that a function that only checks login still lets user Binh delete user An's post, which is [[IDOR]] {e8}.

**"We patched on the day of the first announcement, we are done."** Version 19.2.1 was the fix for the first [[CVE]] but is in the affected list of the later round, and versions 19.0.3, 19.1.4, 19.2.3 are also described as incomplete {e2}{e3}. Even 19.2.4, the safe version of January 2026, is in the affected list of the November 2026 advisory {e13}. The repro shows the same 19.2.4 as fixed when counting up to 2026-01-26 and as affected when counting up to 2026-12-07 {e8}.

**"The app has no Server Functions, so it is not affected."** The advisory says an app that does not implement any Server Function endpoints may still be vulnerable if it supports React Server Components {e2}. The reason is that the flaw is in how React decodes payloads sent to Server Function endpoints, so it lives in the `react-server-dom-*` packages that the framework installs or bundles, not in code the app wrote {e2}. Conversely, the advisory says an app whose React code does not use a server is not affected {e2}.
## Trade-offs
Full checks in every Server Function have a cost: each call adds a session read and usually a query to find the resource owner, the validation schema has to stay in sync with the types, and a [[Data Access Layer]] is one more layer to maintain {e10}.

Do not use Server Functions for reading data: React says they are designed for mutations, are not recommended for data fetching, and frameworks typically process one action at a time without caching the return value {e1}. An API that third parties call, with versioning and stable documentation, is clearer as a route handler or a dedicated API than as a framework-generated endpoint {e10}.

An emergency upgrade carries risk too: only take the patch release within the same line (19.2.x to 19.2.9 as of 2026-12-07) to limit change, since the advisory ships a fix for each line {e13}{e10}. But some lines must jump further: Next.js 13.3 to 13.5 are told to upgrade to 14.2.35 {e2}. Rate limiting stops abuse but can block real users if the threshold is too strict {e10}.
## Follow-up questions
- **Next.js already encrypts action IDs and drops unused actions from the bundle, so is a permission check still needed?** Yes. The docs say these features reduce risk when an authentication layer is missing, but you should still treat Server Actions as reachable via direct POST requests and verify authentication and authorization inside each one {e4}.
- **The logs show about 40 POST requests from a regular user. After the fix, how do you find out whether posts were actually deleted, how do you restore them, and whom do you tell?** The number is an assumption of the problem {e9}. Take the post id from each request, match it against the posts table or the audit log to list the lost posts, restore from backup or soft delete, tell the owners and whoever owns security, then lock or review the account that sent the requests {e17}.
- **The root copy is fixed but an old plugin pulls in a nested `react-server-dom-webpack` 19.2.1. How do you force that nested copy up, and how do you verify?** Upgrade the plugin if a new release exists; otherwise add `overrides` to replace that package in the dependency tree with a fixed version {e16}. Put `overrides` in the root `package.json`, because npm does not consider `overrides` in installed dependencies or workspaces {e16}. Then rerun `npm ls react-server-dom-webpack`, which prints every path to that package, and only fixed versions may remain {e6}.
- **How do you learn about new advisories?** Run `npm audit` regularly; it sends a description of your dependencies to the registry and gets back a report of known vulnerabilities {e7}. Do not just wait for the react.dev blog: the November 2026 RCE advisory was published in the GitHub Advisory Database {e13}.
- **If the lockfile has no `react-server-dom-*`, are we definitely safe?** Not necessarily. The advisory says some frameworks included the affected packages, and it gives a separate version table per framework {e2}. You must check the framework version too.
- **`deletePost` already checks the session and permission. Another page builds a form that auto-submits to the action endpoint while the admin is logged in, cookie attached. Does the function stop it?** The permission check inside the function does not, because the request carries the admin's real cookie. The protection is the framework's: Next.js only accepts Server Actions over POST, which the docs say prevents most CSRF with SameSite cookies as the default, and it compares `Origin` with `Host` and aborts requests from a mismatched host {e4}. The team's job is to keep those layers on and not add unknown hosts to `allowedOrigins` {e4}.
- **After deploying behind a reverse proxy, every Server Action is aborted because `Origin` differs from `Host`. How do you fix it?** The docs recommend `experimental.serverActions.allowedOrigins` to specify additional trusted hosts when the server API differs from the production domain {e4}. Add only your own domains, because each host you add is an origin allowed to invoke actions {e4}.
## 60-second model answer
An exported Server Function is a public endpoint: the client calls it over the network with fully client-controlled arguments {e1}, so hiding a button or checking on the page does not protect it {e4}. I reproduce it by replaying the admin's request as cURL with a regular user's cookie, and check the logs to see which posts were really deleted. The fix lives in each function: validate arguments with a schema, authenticate the caller, then authorize against the specific resource to prevent IDOR, in a server-only data access layer. For the advisory, I find the react-server-dom and framework versions with npm ls, nested copies included, and upgrade to the fix from the newest advisory, 19.2.9 for our line today, not the January fix {e13}. Hosting mitigations do not replace the upgrade. The cost is an extra query per call and the risk of a rushed upgrade.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/rsc/use-server
  ghi-chu: "Tài liệu 'use server'. Trích: Add 'use server' at the top of an async function body to mark the function as callable by the client. Viết rằng gọi Server Function sẽ gửi request mạng chứa bản serialize của đối số; directive ở đầu file biến mọi export thành Server Function dùng được ở bất cứ đâu, kể cả import vào code client; Caveats: Always treat arguments to Server Functions as untrusted input and authorize any mutations; Server Function được thiết kế cho mutation, không khuyên dùng để fetch dữ liệu, framework thường xử lý từng action một và không cache giá trị trả về. Mục Security considerations: Arguments to Server Functions are fully client-controlled; validate and escape arguments; kiểm người dùng đăng nhập có được làm hành động đó; taint API thử nghiệm."
- id: e2
  loai: nguon
  url: https://react.dev/blog/2025/12/03/critical-security-vulnerability-in-react-server-components
  ghi-chu: "Thông báo ngày 2025-12-03: lỗ hổng RCE không cần xác thực, CVE-2025-55182, CVSS 10.0, ở bản 19.0, 19.1.0, 19.1.1, 19.2.0 của react-server-dom-webpack, -parcel, -turbopack; bản vá 19.0.1, 19.1.2, 19.2.1. App không có endpoint Server Function vẫn có thể bị nếu hỗ trợ RSC; app không dùng server hoặc framework hỗ trợ RSC thì không bị. Framework và bundler 'depended on, had peer dependencies for, or included' các gói này. Không nên phụ thuộc biện pháp tạm của hosting. Bảng nâng cấp Next.js (15.5.x lên 15.5.10; 13.3 tới 13.5 lên 14.2.35)."
- id: e3
  loai: nguon
  url: https://react.dev/blog/2025/12/11/denial-of-service-and-source-code-exposure-in-react-server-components
  ghi-chu: "Thông báo ngày 2025-12-11, cập nhật 2026-01-26: DoS (CVE-2025-55184, CVE-2025-67779, CVE-2026-23864) và lộ mã nguồn (CVE-2025-55183). Bị ảnh hưởng 19.0.0 tới 19.0.3, 19.1.0 tới 19.1.3, 19.2.0 tới 19.2.3; bản an toàn 19.0.4, 19.1.5, 19.2.4 (trích: This left previous versions vulnerable. Versions 19.0.4, 19.1.5, 19.2.4 are safe.); ai đã nâng lên 19.0.3, 19.1.4, 19.2.3 thì bản đó chưa đủ. Secret viết cứng trong mã nguồn có thể lộ, secret lúc chạy như process.env.SECRET thì không. Sau lỗ hổng nghiêm trọng, nhà nghiên cứu soi nhánh code lân cận để tìm cách vượt bản vá."
- id: e4
  loai: nguon
  url: https://nextjs.org/docs/app/guides/data-security
  ghi-chu: "Hướng dẫn bảo mật dữ liệu của Next.js. Server Action gọi được bằng POST trực tiếp, không chỉ qua giao diện; id mã hóa và loại bỏ action không dùng giảm rủi ro nhưng vẫn phải kiểm xác thực và phân quyền trong từng action; kiểm ở cấp trang không áp dụng cho Server Action trong trang; kiểm quyền trên tài nguyên để tránh IDOR; Data Access Layer cho mutation; chỉ trả những gì UI cần; cân nhắc rate limiting; chỉ cho gọi bằng POST và so header Origin với Host để chống CSRF."
- id: e5
  loai: nguon
  url: https://nextjs.org/docs/app/guides/authentication
  ghi-chu: "Hướng dẫn xác thực của Next.js. Trích: While Proxy can be useful for initial checks, it should not be your only line of defense in protecting your data."
- id: e6
  loai: nguon
  url: https://docs.npmjs.com/cli/v11/commands/npm-ls
  ghi-chu: "Tài liệu npm ls: in các phiên bản gói đã cài theo dạng cây; tham số vị trí giới hạn kết quả vào các đường dẫn tới đúng gói được nêu tên."
- id: e7
  loai: nguon
  url: https://docs.npmjs.com/cli/v11/commands/npm-audit
  ghi-chu: "Tài liệu npm audit: gửi mô tả các phụ thuộc lên registry mặc định và nhận báo cáo lỗ hổng đã biết."
- id: e8
  loai: chay
  repro: repro/react-20/
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về chi phí và lựa chọn thiết kế (truy vấn thêm mỗi lần gọi, bảo trì schema và Data Access Layer, khi nào dùng route handler, rủi ro chặn nhầm của rate limiting). Chưa có nguồn hay số đo.
- id: e11
  loai: nguon
  url: https://developer.chrome.com/docs/devtools/network/reference
  ghi-chu: "Tài liệu Network panel của Chrome DevTools: chuột phải vào một request, chọn Copy rồi Copy as cURL để chép request thành lệnh cURL."
- id: e12
  loai: nguon
  url: https://zod.dev/basics
  ghi-chu: "Tài liệu Zod: safeParse() trả về object kết quả chứa dữ liệu đã parse hoặc ZodError thay vì ném lỗi."
- id: e13
  loai: nguon
  url: https://github.com/advisories/GHSA-xqc2-xf4c-x3h3
  ghi-chu: "Advisory GHSA-xqc2-xf4c-x3h3 (CVE-2026-126187, critical), công bố trên GitHub Advisory Database ngày 2026-11-10: React: Unauthenticated Remote Code Execution in React Server Components. Trích: The vulnerability exists in versions 19.0.0 through 19.0.8, 19.1.0 through 19.1.9, 19.2.0 through 19.2.8 and 19.3.0 of react-server-dom-webpack, -parcel, -turbopack. Bản vá: 19.0.9, 19.1.10, 19.2.9, 19.3.1 (trang ghi 19.0.09; first patched version của dòng 19.0 là 19.0.9)."
- id: e14
  loai: nguon
  url: https://github.com/advisories/GHSA-wx67-qw84-cm4g
  ghi-chu: "Advisory GHSA-wx67-qw84-cm4g (CVE-2026-44907, high), ngày 2026-07-24: DoS ở Server Functions. Trích: The vulnerability exists in versions 19.0.0 through 19.0.7, 19.1.0 through 19.1.8, and 19.2.0 through 19.2.7. Fixes were back ported to versions 19.0.8, 19.1.9, and 19.2.8."
- id: e15
  loai: nguon
  url: https://nextjs.org/blog/november-2026-security-release
  ghi-chu: "Bài đợt bảo mật tháng 11/2026 của Next.js. Trích: Updates are now available in v16.4.5 (Active LTS) and v15.5.29 (Maintenance LTS) to address these issues."
- id: e16
  loai: nguon
  url: https://docs.npmjs.com/cli/v11/configuring-npm/package-json
  ghi-chu: "Tài liệu package.json của npm, mục overrides. Trích: Overrides provide a way to replace a package in your dependency tree with another version, or another package entirely. Overrides are only considered in the root package.json file for a project. Overrides in installed dependencies (including workspaces) are not considered in dependency tree resolution."
- id: e17
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về điều tra và khôi phục sau sự cố (đối chiếu id trong log với bảng bài viết hoặc audit log, khôi phục từ backup hoặc soft delete, báo chủ bài và người phụ trách bảo mật, xem lại tài khoản đã gửi request). Quy trình phụ thuộc hệ thống log và database của từng app, chưa có nguồn chính thức.
- id: e18
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm về ứng phó sự cố, chưa có nguồn hay repro - thông báo (e2) chỉ yêu cầu nâng bản vá và không hướng dẫn đánh giá đã bị khai thác hay chưa.
:::
