---
id: fsd-03
mang: fe-system-design
tang: sau
tags: [collaborative-editing, crdt, operational-transformation, yjs, offline]
lien-quan: [web-04, fsd-02]
cap-nhat: 2026-12-14
---

:::vi
# Thiết kế trình soạn thảo cộng tác có sửa offline: OT hay CRDT, và vì sao "bản lưu sau thắng" làm mất chữ
## Tình huống
Đề bài: team đang làm một ứng dụng ghi chú cho nhóm. Nhiều người cùng sửa một tài liệu, thấy con trỏ của nhau, và người dùng hay sửa trên tàu khi mất mạng rồi đồng bộ lại khi có mạng. Mỗi tài liệu có tối đa khoảng 20 người cùng mở, và tài liệu lớn nhất dài khoảng 200 trang {e4}.

Để kịp hạn, tech lead đề xuất bản đầu: mỗi lần người dùng dừng gõ thì `PUT /docs/:id` toàn bộ nội dung, server giữ bản nhận sau cùng. Một kỹ sư khác đề xuất tự viết thuật toán gộp theo vị trí ký tự.
## Câu hỏi
Bạn thiết kế phần cộng tác thời gian thực cho trình soạn thảo này thế nào? Chọn OT hay CRDT, với lý do gắn vào yêu cầu nào, và kiến trúc client quanh nó ra sao?
## Sơ đồ
Vì sao không thể áp nguyên văn thao tác theo vị trí của người khác, và OT sửa thế nào {e1}:

```mermaid
sequenceDiagram
  participant A as Người A
  participant S as Server OT
  participant B as Người B
  Note over A,B: Cả hai có abc
  A->>S: chèn x tại 0
  B->>S: xóa tại 2, tức xóa c
  S->>S: áp chèn của A, thành xabc
  S->>S: biến đổi xóa của B thành xóa tại 3
  S-->>A: xóa tại 3
  S-->>B: chèn x tại 0
  Note over A,B: Cả hai có xab. Không biến đổi thì xóa nhầm b
```

Kiến trúc client với một thư viện CRDT:

```mermaid
flowchart LR
  subgraph A["Máy người A"]
    EA["Editor"] -->|"binding"| DA["Tài liệu CRDT"]
    DA --> IA["IndexedDB: mở nhanh, sửa offline"]
    AWA["Awareness: con trỏ, ai đang online"]
  end
  subgraph B["Máy người B"]
    EB["Editor"] -->|"binding"| DB["Tài liệu CRDT"]
  end
  R["Server: chuyển tiếp, lưu snapshot, kiểm quyền"]
  DA <-->|"cập nhật nhỏ"| R
  DB <-->|"cập nhật nhỏ"| R
  AWA <-->|"tạm thời, không lưu"| R
```
## Cách xử lý
**1. Làm rõ yêu cầu.** Hỏi bao nhiêu người cùng sửa một lúc, tài liệu dài tới đâu, sửa offline lâu cỡ nào, có cần undo theo từng người không, và có bắt buộc đi qua server không (ví dụ để kiểm quyền). Yêu cầu quyết định ở đề này là **sửa offline rồi gộp lại**; các câu hỏi này là khung kinh nghiệm {e5}.

**2. Vì sao "bản lưu sau thắng" và gộp theo vị trí đều sai.** Với `PUT` cả tài liệu, hai người gõ hai đoạn khác nhau thì bản đến sau ghi đè, người kia mất toàn bộ phần mình viết; đây là suy luận trực tiếp từ cách ghi đè {e5}. Gộp theo vị trí cũng hỏng: Wikipedia lấy ví dụ tài liệu "abc", một người chèn "x" ở đầu, người kia xóa "c" ở vị trí 2. Nếu áp nguyên văn thao tác xóa sau thao tác chèn thì nó xóa nhầm "b" thay vì "c" {e1}.

**3. Phương án.** Có hai họ giải pháp.
- **[[OT]]** biến đổi tham số của một thao tác theo tác động của các thao tác đồng thời đã áp trước đó {e1}. Trong ví dụ trên, thao tác xóa được biến thành xóa ở vị trí 3 và cả hai bên ra "xab" {e1}. OT do Ellis và Gibbs khởi xướng năm 1989, và năm 2009 được dùng làm kỹ thuật lõi cho tính năng cộng tác của Google Wave và Google Docs {e1}. Bảng so sánh trên Wikipedia ghi nhiều hệ thống OT dựa vào một "central transformation server" {e1}.
- **[[CRDT]]** là cấu trúc dữ liệu cho phép sửa trên từng bản sao độc lập, kể cả khi bản sao đang offline {e2}. Dữ liệu luôn gộp được về một trạng thái nhất quán, việc gộp do CRDT tự làm, không cần code giải quyết xung đột riêng hay người dùng can thiệp {e2}. CRDT không giả định chỉ có một server, nên chạy được cả kiểu peer-to-peer {e2}. crdt.tech nói rõ đây là điểm khác với thuật toán của Google Docs, Trello và Figma, vốn đòi mọi giao tiếp giữa người dùng phải đi qua server {e2}.

**4. Quyết định.** Yêu cầu sửa offline lâu rồi gộp nghiêng hẳn về CRDT {e2}. Tôi **không tự viết thuật toán** mà dùng thư viện, ví dụ Yjs, một bản cài đặt CRDT {e3}. README của Yjs liệt kê sẵn sửa offline, version snapshot, undo/redo và con trỏ dùng chung {e3}. Một kỹ sư từng làm Google Wave viết rằng tự cài đặt OT rất khổ và Wave mất 2 năm để viết {e1}. Kiến trúc client:
- Editor gắn vào tài liệu dùng chung qua binding. Một network provider (như y-websocket) đồng bộ qua mạng, kết hợp một persistence provider là y-indexeddb trong trình duyệt {e3}. y-indexeddb lưu các cập nhật vào IndexedDB nên tài liệu có ngay khi mở, và chỉ phần chênh cần đồng bộ qua mạng {e3}.
- Con trỏ, vùng chọn, ai đang online đi qua kênh awareness riêng, không lưu vào tài liệu. README của Yjs coi việc quản lý awareness là một trong những thứ provider lo giúp {e3}.
- Undo chỉ hoàn tác thao tác của chính người dùng: `Y.UndoManager` cho chọn thay đổi nào được theo dõi qua `trackedOrigins` {e3}.
- Server vẫn cần: chuyển tiếp cập nhật, lưu snapshot, và **kiểm quyền**, để người chỉ có quyền xem không đẩy được thao tác lên; đây là nhận định thiết kế {e5}.

**5. Kiểm chứng.** Trong môi trường test, cho hai client sửa đồng thời và sửa offline rồi nối lại, sau đó so hash nội dung giữa các bản sao: phải bằng nhau. Đo thời gian từ lúc mở tới lúc sửa được, và long task khi áp một bản cập nhật offline lớn trong Performance panel. Các phép kiểm này là đề xuất, chưa chạy trên hệ thống thật {e5}.
## Bẫy: cách sửa hiển nhiên mà sai
**"Bản lưu sau thắng" cho cả tài liệu.** Nhanh để ship, nhưng mất chữ mỗi khi hai người sửa gần cùng lúc, và với yêu cầu sửa offline thì gần như chắc chắn xảy ra {e5}. Nó vẫn dùng được cho trường đơn giản như tiêu đề, hoặc gộp theo từng trường cho form cấu hình {e5}.

**Tự viết gộp theo vị trí.** Đây chính là chỗ OT ra đời để sửa: áp nguyên văn thao tác theo vị trí sẽ xóa nhầm ký tự {e1}. Viết OT đúng cho mọi cặp thao tác rất khó; một kỹ sư Google Wave nói có hàng triệu thuật toán với các đánh đổi khác nhau, phần lớn nằm trong bài báo học thuật {e1}. Trong phỏng vấn, sa vào thuật toán còn làm mất thời gian cho phần kiến trúc người phỏng vấn muốn nghe {e5}.

**Coi CRDT là "không cần server".** CRDT không *đòi* một server trung tâm để gộp {e2}, nhưng sản phẩm vẫn cần server để lưu bền, kiểm quyền và chuyển cập nhật khi các máy không online cùng lúc {e5}.
## Đánh đổi
- **CRDT phình metadata.** Mỗi phần tử mang thông tin để gộp được, nên tài liệu nặng hơn văn bản thuần. Yjs phải gộp các struct liền nhau để giảm metadata và dọn [[Tombstone]] của phần đã xóa bằng garbage collection {e3}. Muốn giữ lịch sử để khôi phục nội dung cũ thì phải tắt gc bằng `doc.gc = false`, đổi lại tài liệu lớn dần {e3}.
- **OT gọn hơn nhưng cần trọng tài.** Hợp khi luôn có server và có sẵn thư viện chín muồi; khó hơn khi offline là yêu cầu chính {e1} {e2}.
- **Hội tụ không có nghĩa là hợp lý.** Hai người cùng viết lại một đoạn khi offline thì CRDT gộp ra một kết quả nhất quán, nhưng nội dung có thể lủng củng. Cần UI cho thấy ai đã sửa gì; đây là nhận định thiết kế {e5}.
## Câu đào sâu
- **Tài liệu lớn mở chậm dần theo thời gian: sửa ở đâu?** Đừng để client tải toàn bộ lịch sử thao tác; server định kỳ lưu snapshot, client tải snapshot rồi chỉ đồng bộ phần sau đó {e5}. Mở từ IndexedDB trước để tài liệu có ngay, rồi chỉ đồng bộ phần chênh qua mạng {e3}.
- **Một người sửa offline cả buổi rồi nối lại, cả phòng bị giật?** Bản cập nhật lớn được áp một lần trên main thread thành long task. Có thể áp trong Web Worker rồi chuyển kết quả nếu thư viện cho phép; đây là nhận định chưa kiểm trên thư viện cụ thể {e5}.
- **Undo sau khi người khác đã sửa chỗ đó?** `Y.UndoManager` chỉ theo dõi các thay đổi có origin nằm trong `trackedOrigins`, nên undo không đụng vào thứ người khác gõ {e3}. Thao tác nghịch đảo vẫn được gộp như mọi thao tác khác, nên kết quả có thể không trả về đúng chữ cũ; đây là đánh đổi chấp nhận được {e5}.
- **Con trỏ người khác gửi thế nào, và a11y ra sao?** Qua kênh awareness mà provider lo giúp, không trộn vào lịch sử tài liệu {e3}. Nên throttle cập nhật con trỏ và xóa trạng thái khi người dùng rời {e5}. Với trình đọc màn hình, cung cấp danh sách người đang sửa có tên, không đọc mỗi lần con trỏ người khác di chuyển {e5}.
- **Người chỉ có quyền xem sửa được bản sao CRDT của mình thì sao?** Bản sao ở máy họ sửa được vì CRDT cho sửa trên mọi bản sao {e2}. Vì thế server phải từ chối cập nhật từ họ, không chuyển tiếp và không lưu {e5}.
## Trả lời mẫu 60 giây
Tôi bắt đầu từ yêu cầu then chốt: nhiều người cùng sửa và sửa offline rồi gộp lại. Bản lưu sau thắng làm mất chữ, còn áp nguyên văn thao tác theo vị trí thì xóa nhầm ký tự khi có thao tác đồng thời {e1}. Có hai họ giải pháp. OT biến đổi thao tác theo các thao tác đồng thời và thường cần server trung tâm làm trọng tài {e1}. CRDT cho sửa độc lập trên từng bản sao, kể cả offline, và luôn gộp về cùng một trạng thái mà không cần code giải quyết xung đột {e2}. Vì offline là yêu cầu chính, tôi chọn CRDT qua một thư viện như Yjs chứ không tự viết {e3}. Client gồm editor gắn vào tài liệu dùng chung, provider WebSocket, IndexedDB để mở nhanh, kênh awareness cho con trỏ, và undo chỉ theo dõi thao tác của mình {e3}. Server vẫn lưu snapshot và kiểm quyền. Đánh đổi là metadata và tombstone làm tài liệu phình, cần gc và snapshot {e3}.
:::

:::en
# Designing a collaborative editor with offline editing: OT or CRDT, and why "last save wins" loses text
## Scenario
The setup: the team is building a notes app for groups. Several people edit the same document, see each other's cursors, and users often edit on the train while offline and sync when they are back online. Each document has at most about 20 people open at once, and the largest document is about 200 pages long {e4}.

To hit the deadline, the tech lead proposes a first version: whenever the user stops typing, `PUT /docs/:id` with the whole content, and the server keeps the last version it received. Another engineer proposes writing their own merge algorithm based on character positions.
## Question
How do you design the realtime collaboration part of this editor? Do you pick OT or CRDT, with reasons tied to which requirement, and what does the client architecture around it look like?
## Diagram
Why you cannot apply another user's position-based operation as is, and how OT fixes it {e1}:

```mermaid
sequenceDiagram
  participant A as User A
  participant S as OT server
  participant B as User B
  Note over A,B: Both have abc
  A->>S: insert x at 0
  B->>S: delete at 2, meaning delete c
  S->>S: apply A's insert, giving xabc
  S->>S: transform B's delete into delete at 3
  S-->>A: delete at 3
  S-->>B: insert x at 0
  Note over A,B: Both have xab. Without transforming, b is deleted by mistake
```

Client architecture with a CRDT library:

```mermaid
flowchart LR
  subgraph A["User A's machine"]
    EA["Editor"] -->|"binding"| DA["CRDT document"]
    DA --> IA["IndexedDB: fast open, offline edits"]
    AWA["Awareness: cursors, who is online"]
  end
  subgraph B["User B's machine"]
    EB["Editor"] -->|"binding"| DB["CRDT document"]
  end
  R["Server: relays, stores snapshots, checks permissions"]
  DA <-->|"small updates"| R
  DB <-->|"small updates"| R
  AWA <-->|"ephemeral, not stored"| R
```
## How to approach it
**1. Clarify requirements.** Ask how many people edit at once, how long documents get, how long offline editing lasts, whether undo must be per user, and whether everything must go through a server (for example to check permissions). The deciding requirement here is **edit offline, then merge**; these questions are an experience-based framework {e5}.

**2. Why "last save wins" and position-based merging are both wrong.** With a `PUT` of the whole document, when two people type two different paragraphs the later save overwrites the earlier one and the other person loses everything they wrote; this follows directly from overwriting {e5}. Position-based merging also breaks: Wikipedia's example is a document "abc" where one user inserts "x" at the start and the other deletes "c" at position 2. If the delete is applied as is after the insert, it deletes "b" instead of "c" {e1}.

**3. Options.** There are two families of solutions.
- **[[OT]]** transforms the parameters of an operation according to the effects of previously executed concurrent operations {e1}. In the example above, the delete becomes a delete at position 3 and both sides end with "xab" {e1}. OT was pioneered by Ellis and Gibbs in 1989, and in 2009 it was adopted as a core technique behind the collaboration features of Google Wave and Google Docs {e1}. The comparison table on Wikipedia lists many OT systems that rely on a "central transformation server" {e1}.
- **[[CRDT]]**s are data structures that let each replica be modified independently, even while it is offline {e2}. The data can always be merged into a consistent state, and the merge is done automatically by the CRDT without special conflict resolution code or user intervention {e2}. CRDTs do not assume a single server, so they also work peer-to-peer {e2}. crdt.tech states that this is how they differ from the algorithms used by Google Docs, Trello and Figma, which require all communication between users to flow via a server {e2}.

**4. Decision.** The requirement to edit offline for long periods and then merge points clearly to CRDTs {e2}. I **do not write the algorithm myself**; I use a library such as Yjs, a CRDT implementation {e3}. The Yjs README lists offline editing, version snapshots, undo/redo and shared cursors out of the box {e3}. A former Google Wave engineer wrote that implementing OT is painful and that Wave took 2 years to write {e1}. The client architecture:
- The editor is attached to the shared document through a binding. A network provider (such as y-websocket) syncs over the network, combined with y-indexeddb as the persistence provider in the browser {e3}. y-indexeddb persists updates to IndexedDB so the document is available immediately and only the diffs need to sync over the network {e3}.
- Cursors, selections and who is online go through a separate awareness channel and are not stored in the document. The Yjs README counts managing awareness information among the things providers handle for you {e3}.
- Undo only reverts the user's own changes: `Y.UndoManager` lets you choose which changes are tracked through `trackedOrigins` {e3}.
- The server is still needed: it relays updates, stores snapshots, and **checks permissions**, so that a view-only user cannot push changes; this is a design observation {e5}.

**5. Verify.** In a test environment, have two clients edit concurrently and edit offline then reconnect, and compare a content hash across replicas: they must match. Measure the time from opening to being able to edit, and the long task when applying a large offline update, in the Performance panel. These checks are a proposal and have not been run on a real system {e5}.
## Trap: the obvious fix that is wrong
**"Last save wins" for the whole document.** Quick to ship, but text is lost whenever two people edit at nearly the same time, and with offline editing as a requirement that is almost guaranteed {e5}. It is still fine for a simple field like a title, or per-field merging for a settings form {e5}.

**Writing your own position-based merge.** This is exactly what OT was invented to fix: applying position-based operations as is deletes the wrong character {e1}. Getting OT right for every pair of operations is hard; a Google Wave engineer said there are a million algorithms with different trade-offs, mostly trapped in academic papers {e1}. In an interview, diving into the algorithm also eats the time the interviewer wants to spend on architecture {e5}.

**Treating CRDT as "no server needed".** A CRDT does not *require* a central server to merge {e2}, but the product still needs a server for durable storage, permission checks and relaying updates when machines are not online at the same time {e5}.
## Trade-offs
- **CRDT metadata grows.** Each element carries information so it can be merged, so the document is heavier than plain text. Yjs has to merge adjacent structs to reduce metadata and clean up [[Tombstone]]s of deleted content through garbage collection {e3}. To keep history and restore old content you must disable gc with `doc.gc = false`, at the cost of a document that keeps growing {e3}.
- **OT is more compact but needs an arbiter.** It fits when a server is always present and a mature library exists; it is harder when offline is the main requirement {e1} {e2}.
- **Converged does not mean sensible.** When two people rewrite the same paragraph offline, the CRDT merges into a consistent result, but the text may read badly. You need UI that shows who changed what; this is a design observation {e5}.
## Follow-up questions
- **Large documents open more slowly over time: where do you fix it?** Do not let the client download the whole operation history; the server stores snapshots periodically, and the client loads a snapshot and then syncs only what came after {e5}. Open from IndexedDB first so the document is available immediately, then sync only the diffs over the network {e3}.
- **Someone edits offline all afternoon, reconnects, and the whole room stutters?** A large update applied in one go on the main thread becomes a long task. You may be able to apply it in a Web Worker and pass the result back if the library allows; this is not checked against a specific library {e5}.
- **Undo after someone else has edited the same spot?** `Y.UndoManager` only tracks changes whose origin is in `trackedOrigins`, so undo does not touch what others typed {e3}. The inverse operation is still merged like any other, so the result may not restore the exact old text; this is an acceptable trade-off {e5}.
- **How are other people's cursors sent, and what about accessibility?** Through the awareness channel that providers handle for you, never mixed into document history {e3}. Throttle cursor updates and clear the state when the user leaves {e5}. For screen readers, provide a named list of who is editing, and do not announce every time someone else's cursor moves {e5}.
- **A view-only user can still edit their own CRDT replica: then what?** The replica on their machine is editable because a CRDT allows edits on any replica {e2}. So the server must reject their updates, neither relaying nor storing them {e5}.
## 60-second model answer
I start from the key requirement: several people edit at once, and edits made offline must merge later. Last save wins loses text, and applying position-based operations as is deletes the wrong character when edits are concurrent {e1}. There are two families. OT transforms operations against concurrent ones and usually needs a central server as arbiter {e1}. CRDTs let each replica be edited independently, even offline, and always merge to the same state without conflict resolution code {e2}. Because offline is the main requirement, I pick a CRDT through a library like Yjs rather than writing one {e3}. The client has the editor bound to a shared document, a WebSocket provider, IndexedDB for fast opening, an awareness channel for cursors, and undo that only tracks the user's own changes {e3}. The server still stores snapshots and checks permissions. The trade-off is that metadata and tombstones make documents grow, so you need gc and snapshots {e3}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://en.wikipedia.org/wiki/Operational_transformation
  ghi-chu: "Wikipedia Operational transformation: ví dụ tài liệu \"abc\" với chèn x và xóa c, không biến đổi thì \"incorrectly deletes character b rather than c\", biến đổi thành Delete[3] cho \"xab\"; ý tưởng là biến đổi tham số theo các thao tác đồng thời đã áp; Ellis và Gibbs khởi xướng năm 1989; năm 2009 dùng cho Google Wave và Google Docs; bảng so sánh ghi \"Central transformation server\"; trích Joseph Gentle \"implementing OT sucks\", \"There's a million algorithms with different trade-offs, mostly trapped in academic papers\", \"Wave took 2 years to write\"."
- id: e2
  loai: nguon
  url: https://crdt.tech/
  ghi-chu: "crdt.tech About CRDTs: người dùng sửa trên bất kỳ bản sao nào độc lập, kể cả khi offline; dữ liệu \"can always be merged into a consistent state\", gộp tự động \"without requiring any special conflict resolution code or user intervention\"; \"they do not assume the use of a single server\", khác thuật toán của Google Docs, Trello, Figma \"which require all communication between users to flow via a server\"."
- id: e3
  loai: nguon
  url: https://github.com/yjs/yjs
  ghi-chu: "README Yjs: \"Yjs is a CRDT implementation\"; hỗ trợ offline editing, version snapshots, undo/redo, shared cursors; provider lo awareness; dùng network provider kết hợp y-indexeddb, y-indexeddb \"Efficiently persists document updates to the browsers indexeddb database. The document is immediately available and only diffs need to be synced\"; Y.UndoManager với trackedOrigins; gộp struct để giảm meta information, garbage collect tombstones; doc.gc = false để khôi phục nội dung cũ."
- id: e4
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e5
  loai: chua-kiem
  ghi-chu: "Nhận định kinh nghiệm thiết kế (khung câu hỏi yêu cầu, last write wins làm mất chữ, server vẫn cần lưu bền và kiểm quyền, snapshot, áp cập nhật lớn trong Worker, a11y cho con trỏ, hội tụ nhưng nội dung lủng củng, cách kiểm bằng hash), chưa kiểm bằng repro hay nguồn chính thức."
:::
