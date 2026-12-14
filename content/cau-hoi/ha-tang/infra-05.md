---
id: infra-05
mang: ha-tang
tang: vung
tags: [rollback, canary, blue-green, expand-contract, deploy]
lien-quan: [js-23, fsd-09, infra-04]
cap-nhat: 2026-12-14
---

:::vi
# Rollback bản frontend lỗi về bản trước, nhưng bản trước cũng nổ: rollback không quay lui được dữ liệu, thiết kế thay đổi để lùi được
## Tình huống
Đề bài: SPA bán hàng nằm trên CDN, mỗi release là một bộ asset có hash và một `index.html` trỏ tới bộ đó. Release v42 làm hai việc cùng lúc: đổi cấu trúc giỏ hàng lưu trong `localStorage` từ một mảng thành `{ version: 2, items: [...] }`, và dùng API mới mà team backend đã đổi tên trường `price` thành `unitPrice` trong cùng đợt deploy.

Sau khi lên v42, lỗi thanh toán tăng. Team "rollback" bằng cách trỏ `index.html` về v41. Kết quả tệ hơn: khoảng 30% người dùng đã từng mở v42 thì v41 nổ ngay khi đọc giỏ hàng, và mọi người dùng v41 đều thấy giá trống vì API không còn trả `price` {e5}.
## Câu hỏi
Vì sao rollback không cứu được, và bạn thiết kế thay đổi và cách tung ra thế nào để lần sau lùi được thật?
## Sơ đồ
Rollback chỉ lùi code, không lùi dữ liệu và hợp đồng API:

```mermaid
flowchart LR
  V41["v41 đọc giỏ dạng mảng, đọc price"] --> V42["v42 ghi giỏ dạng version 2, đọc unitPrice"]
  V42 --> LS["localStorage đã ở dạng mới"]
  V42 --> API["API đã bỏ price"]
  V42 -->|"rollback HTML"| V41B["v41 chạy lại"]
  LS --> V41B
  API --> V41B
  V41B --> BOOM["Nổ khi đọc giỏ, giá trống"]
```

Mở rộng rồi thu hẹp, mỗi bước đều lùi được:

```mermaid
flowchart TD
  E["Mở rộng: API trả cả price và unitPrice, client đọc được cả hai dạng giỏ"] --> D["Deploy client mới, canary cho nhóm nhỏ"]
  D --> M["Di chuyển: mọi client đã dùng dạng mới"]
  M --> C["Thu hẹp: bỏ price và code đọc dạng cũ"]
  D -->|"lỗi"| R["Rollback client: bản cũ vẫn chạy vì dữ liệu cũ còn hợp lệ"]
```
## Cách xử lý
**1. Đo.** Lọc lỗi theo release trên công cụ theo dõi lỗi, rồi tách nhóm người dùng v41 từng mở v42 với nhóm chưa từng mở. Lỗi đọc giỏ chỉ có ở nhóm đầu, còn lỗi giá trống có ở mọi người: đó là hai nguyên nhân khác nhau.

**2. Khoanh vùng.** Rollback của frontend tĩnh chỉ đổi code đang chạy. Nó không đổi được những gì bản mới đã ghi ra ngoài: dữ liệu trong `localStorage` và hợp đồng API mà backend đã đổi cùng lúc. Fowler nêu đúng điểm khó này khi bàn về blue-green: bản cũ và bản mới phải cùng làm việc được với một database, nên trước hết đổi schema để hỗ trợ cả hai phiên bản, deploy phần đó, rồi mới deploy bản app mới {e1}.

**3. Sửa.**
- **Ngay lập tức: [[Roll forward]] thay vì lùi tiếp.** Phát hành v41.1 đọc được cả hai dạng giỏ, và nhờ backend trả lại `price` song song với `unitPrice`; đây là gợi ý xử lý sự cố {e6}.
- **Về lâu dài: [[Expand and contract]].** Fowler mô tả parallel change, còn gọi là expand and contract, là cách làm thay đổi không tương thích ngược một cách an toàn qua ba pha: mở rộng, di chuyển, thu hẹp {e3}. Pha mở rộng làm giao diện hỗ trợ cả bản cũ và bản mới {e3}. Chỉ khi mọi nơi dùng đã chuyển sang bản mới mới thu hẹp, bỏ bản cũ {e3}. Với giỏ hàng: dữ liệu lưu phía client mang số phiên bản, code đọc chấp nhận cả dạng cũ, và chỉ bắt đầu ghi dạng mới khi bản trước đó đã đọc được nó.
- **Tung ra bằng canary.** Canary đưa thay đổi tới một nhóm nhỏ người dùng trước khi mở cho tất cả, và nếu có vấn đề thì đưa người dùng về bản cũ {e2}. Nhóm phải ổn định theo người dùng: Fowler mô tả cohort là nhóm người dùng luôn thấy tính năng ở cùng một trạng thái bật hoặc tắt {e4}.
- **Tách deploy khỏi release.** Đặt thay đổi sau một flag, với quy ước flag tắt là hành vi cũ, flag bật là hành vi mới {e4}. Fowler khuyên test cả cấu hình dự phòng, khi các flag sắp release bị tắt {e4}.

**4. Kiểm lại.** Diễn tập rollback trên staging trước mỗi thay đổi có ghi dữ liệu: mở bản N+1, thao tác để nó ghi dữ liệu, trỏ về bản N, và xác nhận bản N vẫn chạy; đây là gợi ý quy trình {e6}.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa hay gặp là "làm rollback nhanh hơn": chuyển sang blue-green để quay về chỉ bằng một lần chuyển router. Blue-green đúng là cho cách rollback nhanh, chuyển router về môi trường cũ {e1}. Nhưng nó chỉ chuyển code. Dữ liệu bản mới đã ghi vẫn còn, và Fowler nói rõ phải đổi schema để hỗ trợ cả hai phiên bản trước khi deploy bản mới {e1}. Lùi nhanh hơn một bản không đọc được dữ liệu thì chỉ nổ nhanh hơn.

Cách sai thứ hai là xóa `localStorage` của mọi người dùng khi rollback. Giỏ hàng chưa thanh toán mất sạch, đó là mất doanh thu thật; và nó không sửa được việc API đã bỏ `price`. Đây là nhận định kinh nghiệm {e6}.
## Đánh đổi
- **Expand and contract tốn nhiều release hơn.** Một thay đổi tên trường thành ba lần phát hành, và trong lúc chuyển, code phải đọc hai dạng. Fowler ghi nhận pha di chuyển có thể ngắn, và đổi lại rủi ro giảm vì có thể chuyển dần và test bản mới từng bước {e3}.
- **Canary nghĩa là chạy nhiều phiên bản cùng lúc.** Fowler gọi đây là nhược điểm chính của canary {e2}. Với frontend còn có [[Version skew]]: tab mở từ hôm qua vẫn chạy bundle hôm qua, nên API phải tương thích với ít nhất bản client trước; đây là nhận định kinh nghiệm {e6}.
- **Khi nào không cần.** Thay đổi không ghi dữ liệu và không đổi hợp đồng API, ví dụ sửa giao diện thuần, thì rollback bằng cách trỏ HTML về bản trước là đủ và rẻ, miễn asset cũ chưa bị xóa khỏi CDN; đây là nhận định kinh nghiệm {e6}.
## Câu đào sâu
- **Canary và A/B test dùng chung một cơ chế được không?** Về kỹ thuật thì giống nhau, nhưng Fowler khuyên đừng trộn hai mục đích: canary để phát hiện lỗi và hồi quy, A/B để kiểm một giả thuyết {e2}. A/B có thể cần nhiều ngày để có ý nghĩa thống kê, còn canary nên xong trong vài phút hay vài giờ {e2}.
- **Có flag rồi thì tắt flag thay cho rollback được không?** Tắt flag nhanh hơn deploy: ops toggle được dùng để người vận hành tắt hoặc giảm một tính năng nhanh chóng trên production {e4}. Nhưng tắt flag cũng chỉ đổi code chạy, dữ liệu đã ghi theo dạng mới vẫn còn, nên vẫn cần expand and contract; đây là suy luận {e6}.
- **Khi nào thì được thu hẹp, xóa code đọc dạng cũ?** Fowler nói thu hẹp khi mọi nơi dùng đã chuyển sang bản mới {e3}. Với frontend, "mọi nơi dùng" gồm cả tab cũ chưa tải lại và dữ liệu cũ nằm trong trình duyệt của người dùng lâu không quay lại, nên phải đo trước khi xóa; đây là nhận định kinh nghiệm {e6}.
- **Database phía backend đổi schema thì thứ tự deploy thế nào?** Đổi schema để hỗ trợ cả bản cũ và mới, deploy, kiểm để có điểm rollback, rồi mới deploy bản app mới; khi ổn định mới gỡ phần hỗ trợ bản cũ {e1}.
- **Sau rollback, tab đang mở bản v42 gọi chunk không còn thì sao?** Đó là bài toán version skew và chunk bị xóa sau deploy, xem câu js-23; ở đây chỉ cần nhớ đừng xóa asset của bản trước khi còn có thể rollback hoặc còn tab cũ; đây là nhận định kinh nghiệm {e6}.
## Trả lời mẫu 60 giây
Rollback không cứu được vì nó chỉ lùi code. v42 đã ghi giỏ hàng theo dạng mới vào `localStorage`, và backend đã bỏ trường `price` cùng đợt, nên v41 chạy lại trên dữ liệu và API nó không hiểu. Tôi đo bằng lỗi theo release và tách nhóm từng mở v42, để thấy hai nguyên nhân riêng. Trước mắt tôi roll forward một bản đọc được cả hai dạng, và nhờ backend trả lại `price` {e6}. Về lâu dài, thay đổi không tương thích đi theo expand and contract: mở rộng để hỗ trợ cả cũ và mới, chuyển dần, rồi mới thu hẹp {e3}, giống cách Fowler dặn đổi schema trước khi deploy app với blue-green {e1}. Bản mới tung ra bằng canary cho một nhóm nhỏ ổn định theo người dùng {e2} {e4}. Cái giá là thêm release và phải chạy nhiều phiên bản cùng lúc {e2}. Thay đổi không ghi dữ liệu thì rollback thường là đủ {e6}.
:::

:::en
# Rolling a broken frontend back to the previous release, and the previous release crashes too: rollback cannot undo data, so design changes that can be undone
## Scenario
The setup: a shop SPA lives on a CDN; each release is a set of hashed assets plus an `index.html` pointing at them. Release v42 does two things at once: it changes the cart stored in `localStorage` from an array to `{ version: 2, items: [...] }`, and it uses a new API where the backend team renamed the `price` field to `unitPrice` in the same deploy.

After v42 goes out, checkout errors rise. The team "rolls back" by pointing `index.html` at v41. The result is worse: for about 30% of users who had opened v42, v41 crashes as soon as it reads the cart, and every v41 user sees empty prices because the API no longer returns `price` {e5}.
## Question
Why did the rollback not help, and how would you design the change and the rollout so that next time you can really go back?
## Diagram
Rollback only reverts code, not data or the API contract:

```mermaid
flowchart LR
  V41["v41 reads cart as array, reads price"] --> V42["v42 writes cart as version 2, reads unitPrice"]
  V42 --> LS["localStorage already in the new shape"]
  V42 --> API["API has dropped price"]
  V42 -->|"roll back HTML"| V41B["v41 runs again"]
  LS --> V41B
  API --> V41B
  V41B --> BOOM["Crashes reading the cart, empty prices"]
```

Expand then contract, where every step can be undone:

```mermaid
flowchart TD
  E["Expand: API returns both price and unitPrice, client reads both cart shapes"] --> D["Deploy the new client, canary to a small group"]
  D --> M["Migrate: every client uses the new shape"]
  M --> C["Contract: drop price and the code reading the old shape"]
  D -->|"error"| R["Roll back the client: the old version still works because old data is still valid"]
```
## How to approach it
**1. Measure.** Filter errors by release in the error tracker, then split v41 users who had opened v42 from those who never did. Cart read errors only appear in the first group, while empty prices hit everyone: two separate causes.

**2. Narrow it down.** Rolling back a static frontend only changes the code that runs. It cannot change what the new release wrote elsewhere: data in `localStorage` and the API contract the backend changed at the same time. Fowler names exactly this hard part when discussing blue-green: the old and new versions must both work with one database, so you first change the schema to support both versions, deploy that, and only then deploy the new app {e1}.

**3. Fix.**
- **Right now: [[Roll forward]] instead of going further back.** Ship v41.1 that reads both cart shapes, and ask the backend to return `price` alongside `unitPrice` again; this is an incident-handling suggestion {e6}.
- **Long term: [[Expand and contract]].** Fowler describes parallel change, also known as expand and contract, as a way to make backward-incompatible changes safely in three phases: expand, migrate, contract {e3}. The expand phase makes the interface support both the old and new versions {e3}. Only once every usage has moved to the new version do you contract and remove the old one {e3}. For the cart: client-side stored data carries a version number, the reading code accepts the old shape too, and you only start writing the new shape once the previous release can already read it.
- **Roll out with a canary.** A canary sends the change to a small subset of users before everyone, and if there is a problem you reroute users back to the old version {e2}. The group must be stable per user: Fowler describes cohorts as groups of users who consistently experience a feature as always on or off {e4}.
- **Separate deploy from release.** Put the change behind a flag, with the convention that off means the legacy behaviour and on means the new behaviour {e4}. Fowler also advises testing the fall-back configuration, with the flags you intend to release flipped off {e4}.

**4. Verify.** Rehearse the rollback on staging before any change that writes data: open release N+1, use it so it writes data, point back to release N, and confirm N still works; this is a process suggestion {e6}.
## Trap: the obvious fix that is wrong
The common fix is "make rollback faster": move to blue-green so going back is one router switch. Blue-green does give you a fast rollback, by switching the router back to the old environment {e1}. But it only switches code. The data the new version wrote is still there, and Fowler says plainly that you must change the schema to support both versions before deploying the new one {e1}. Rolling back faster to a version that cannot read the data only crashes faster.

The second wrong fix is wiping every user's `localStorage` on rollback. Unpaid carts vanish, which is real lost revenue, and it does nothing about the API dropping `price`. This is an experience-based judgement {e6}.
## Trade-offs
- **Expand and contract costs more releases.** Renaming one field becomes three releases, and during the transition code must read two shapes. Fowler notes the migrate phase can be short, and in return risk drops because you can migrate clients and test the new version incrementally {e3}.
- **A canary means running several versions at once.** Fowler calls this the main drawback of canary releases {e2}. Frontends also have [[Version skew]]: a tab opened yesterday still runs yesterday's bundle, so the API must stay compatible with at least the previous client; this is an experience-based judgement {e6}.
- **When you do not need it.** A change that writes no data and does not change an API contract, such as a pure UI fix, can be rolled back by pointing HTML at the previous release, cheaply, as long as the old assets are still on the CDN; this is an experience-based judgement {e6}.
## Follow-up questions
- **Can a canary and an A/B test share one mechanism?** Technically they are similar, but Fowler advises against conflating the two: canaries detect problems and regressions, A/B tests check a hypothesis {e2}. An A/B test can take days to reach statistical significance, while a canary rollout should finish in minutes or hours {e2}.
- **With a flag, can turning it off replace a rollback?** Turning off a flag is faster than a deploy: ops toggles exist so operators can disable or degrade a feature quickly in production {e4}. But turning off a flag also only changes the running code; data already written in the new shape remains, so you still need expand and contract; this is reasoning {e6}.
- **When is it safe to contract and delete the code that reads the old shape?** Fowler says to contract once all usages have migrated to the new version {e3}. For a frontend, "all usages" includes old tabs that have not reloaded and old data sitting in the browsers of users who have not come back for a while, so measure before deleting; this is an experience-based judgement {e6}.
- **If the backend database schema changes, what is the deploy order?** Change the schema to support both old and new versions, deploy it, check it so you have a rollback point, then deploy the new app; once it has bedded down, remove the support for the old version {e1}.
- **After the rollback, what about a tab still on v42 requesting a chunk that no longer exists?** That is the version skew and deleted-chunk problem covered in js-23; here just remember not to delete the previous release's assets while you might still roll back or old tabs still exist; this is an experience-based judgement {e6}.
## 60-second model answer
The rollback did not help because it only reverts code. v42 had already written the cart in a new shape to `localStorage`, and the backend dropped the `price` field in the same deploy, so v41 ran again on data and an API it did not understand. I measure by filtering errors by release and splitting out users who had opened v42, which shows two separate causes. Right away I roll forward with a release that reads both shapes, and ask the backend to return `price` again {e6}. Long term, incompatible changes follow expand and contract: expand to support old and new, migrate gradually, and only then contract {e3}, the same way Fowler says to change the schema before deploying the app with blue-green {e1}. The new version goes out as a canary to a small group that is stable per user {e2} {e4}. The cost is more releases and running several versions at once {e2}. For changes that write no data, a plain rollback is usually enough {e6}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://martinfowler.com/bliki/BlueGreenDeployment.html
  ghi-chu: "Trang nói you switch the router so that all incoming requests go to the green environment; Blue-green deployment also gives you a rapid way to rollback - if anything goes wrong you switch the router back to your blue environment; về database: first apply a database refactoring to change the schema to support both the new and old version of the application, deploy that, check everything is working fine so you have a rollback point, then deploy the new version of the application, và when the upgrade has bedded down remove the database support for the old version."
- id: e2
  loai: nguon
  url: https://martinfowler.com/bliki/CanaryRelease.html
  ghi-chu: "Trang nói canary rolling out the change to a small subset of users before rolling it out to the entire infrastructure; the rollback strategy is simply to reroute users back to the old version; it is preferable to avoid conflating these two concerns (canary để detect problems and regressions, A/B để test a hypothesis); A/B can take days to gather enough data to demonstrate statistical significance, canary rollout to complete in minutes or hours; One drawback of using canary releases is that you have to manage multiple versions of your software at once."
- id: e3
  loai: nguon
  url: https://martinfowler.com/bliki/ParallelChange.html
  ghi-chu: "Trang nói Parallel change, also known as expand and contract, is a pattern to implement backward-incompatible changes to an interface in a safe manner, by breaking the change into three distinct phases: expand, migrate, and contract; expand phase you augment the interface to support both the old and the new versions; Once all usages have been migrated to the new version, you perform the contract phase; The migrate phase can be short; It also lowers the risk of change by allowing you to migrate clients and to test the new version incrementally."
- id: e4
  loai: nguon
  url: https://martinfowler.com/articles/feature-toggles.html
  ghi-chu: "Bài nói user cohorts - groups of users who consistently experience a feature as always being On or Off; Ops Toggle để system operators can disable or degrade that feature quickly in production; a good convention is to enable existing or legacy behavior when a Feature Flag is Off and new or future behavior when it's On; It's also wise to test the fall-back configuration where those toggles you intend to release are also flipped Off."
- id: e5
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e6
  loai: chua-kiem
  ghi-chu: Nhận định kinh nghiệm và suy luận chưa đối chiếu nguồn - roll forward thay vì lùi tiếp; diễn tập rollback trên staging; xóa localStorage làm mất giỏ hàng; version skew khiến API phải tương thích với bản client trước; rollback bằng trỏ HTML đủ cho thay đổi không ghi dữ liệu nếu asset cũ còn; tắt flag không lùi được dữ liệu; đo tab cũ và dữ liệu cũ trước khi thu hẹp; giữ asset bản trước trên CDN.
:::
