---
id: infra-07
mang: ha-tang
tang: khai-niem
tags: [docker, kubernetes, sigterm, graceful-shutdown, rolling-update]
lien-quan: [infra-06]
cap-nhat: 2026-12-14
---

:::vi
# Mỗi lần rolling deploy app Next.js trong container, vài phần trăm request trả 502: SIGTERM không tới Node, và vì sao bắt được SIGTERM rồi vẫn chưa đủ
## Tình huống
Đề bài: app Next.js build với `output: 'standalone'`, đóng gói bằng Dockerfile multi-stage, chạy trên Kubernetes phía sau một load balancer. Stage cuối của Dockerfile kết thúc bằng `CMD ["npm", "start"]`. Mỗi lần [[Rolling update]], khoảng 2% request trả 502 trong khoảng nửa phút {e9}. Log của app không có dòng nào báo đang tắt, và pod cũ tồn tại đúng khoảng nửa phút sau khi bị yêu cầu dừng {e9}.
## Câu hỏi
Vì sao rolling deploy làm rơi request? Bạn khoanh vùng thế nào, và cần sửa những gì ở Dockerfile, ở code server và ở cấu hình Kubernetes để tắt pod cũ mà không mất request nào?
## Sơ đồ
Điều đang xảy ra: tín hiệu dừng không tới tiến trình Node.

```mermaid
sequenceDiagram
  participant K as Kubelet
  participant N as npm, tiến trình chính
  participant A as Node server.js
  participant LB as Load balancer
  K->>N: SIGTERM
  Note over N,A: npm không chuyển tín hiệu, Node không biết phải tắt
  LB->>A: Vẫn còn request đang chạy và request mới
  Note over K: Hết grace period mặc định
  K->>N: SIGKILL
  A--xLB: Kết nối bị cắt, load balancer trả 502
```

Trình tự tắt đúng: chờ ngừng nhận traffic, rồi mới đóng server.

```mermaid
flowchart TD
  DEL["Pod bị yêu cầu dừng"] --> EP["Control plane gỡ pod khỏi EndpointSlice"]
  DEL --> PRE["preStop sleep vài giây"]
  PRE --> TERM["SIGTERM tới Node qua tini"]
  EP -.->|"cùng lúc, cần thời gian lan tới load balancer"| TERM
  TERM --> CLOSE["Ngừng nhận kết nối mới, xử lý xong request đang dở"]
  CLOSE --> EXIT["Thoát trước khi hết grace period"]
```
## Cách xử lý
**Đo.** Đặt log load balancer cạnh dòng thời gian của pod: 502 rơi đúng vào lúc pod cũ ở trạng thái `Terminating`. Đo khoảng từ lúc pod bị yêu cầu dừng tới lúc container thoát: nếu bằng đúng [[Grace period]], thường là pod bị giết chứ không tự thoát. Mặc định `terminationGracePeriodSeconds` là 30 giây {e3}. Hết grace period mà container còn chạy thì kubelet buộc dừng bằng tín hiệu KILL {e4}.

**Khoanh vùng.** Có hai lỗi chồng lên nhau.

1. **SIGTERM không tới Node.** Kubernetes gửi SIGTERM tới tiến trình chính của mỗi container {e4}. Với `CMD ["npm", "start"]`, tiến trình chính là npm; hướng dẫn của image Node chính thức khuyên gọi thẳng `node` để SIGTERM và SIGINT tới tiến trình Node thay vì bị npm nuốt mất {e1}. Dạng shell (`CMD npm start` không có ngoặc vuông) còn tệ hơn: lệnh chạy dưới `/bin/sh -c`, không chuyển tín hiệu, nên chương trình không phải [[PID 1]] và không nhận SIGTERM {e2}. Ngược lại, Node chạy làm PID 1 cũng không ổn: Node không được thiết kế cho vai trò đó, và tiến trình Node làm PID 1 không phản hồi SIGINT và các tín hiệu tương tự {e1}.
2. **Tắt quá sớm.** Kể cả khi Node nhận được SIGTERM, Kubernetes bắt đầu tắt pod cùng lúc với việc xem xét gỡ pod khỏi EndpointSlice của Service {e3}. Nếu server đóng cổng ngay khi nhận SIGTERM, những request được định tuyến tới trước khi thay đổi lan tới load balancer sẽ gặp kết nối bị từ chối. Độ trễ lan truyền này là nhận định kinh nghiệm, phụ thuộc loại load balancer {e10}.

**Sửa.**

1. **Dockerfile:** dùng dạng exec `CMD ["node", "server.js"]` {e1}. Thêm một init nhẹ như Tini: `docker run --init` bọc tiến trình Node bằng init xử lý đúng vai trò PID 1, và có thể đưa Tini thẳng vào Dockerfile để luôn chạy kèm init {e1}. Trên Kubernetes không có cờ `--init` của `docker run`, nên cách đưa Tini vào `ENTRYPOINT` của image là cách dùng được; đây là kinh nghiệm {e10}. Init mặc định của `docker run --init` là `docker-init`, dựa trên tini {e5}.
2. **Code server:** server của Next.js khi nhận SIGINT hoặc SIGTERM sẽ xử lý xong request đang dở và các callback `after()` còn chờ rồi mới thoát {e6}. Nếu dùng server Node tự viết, `server.close()` ngừng nhận kết nối mới và đóng các kết nối đang rảnh {e7}. Hết hạn chót thì gọi `server.closeAllConnections()` sau `server.close()` để cắt nốt {e7}. Đó là [[Graceful shutdown]].
3. **Kubernetes:** thêm `preStop` dạng `sleep` vài giây. Hook `preStop` phải chạy xong thì kubelet mới gửi SIGTERM {e8}. Kubernetes có sẵn hành động `sleep` cho hook, do kubelet thực thi {e8}. Thời gian đó cho load balancer kịp ngừng gửi request mới tới pod đang tắt. Nhớ rằng grace period bắt đầu đếm trước khi `preStop` chạy {e8}. Vậy `terminationGracePeriodSeconds` phải đủ cho cả thời gian sleep lẫn thời gian xử lý nốt request {e3}.

**Kiểm lại.** Chạy tải đều liên tục (ví dụ bằng k6) trong lúc `kubectl rollout restart`, đếm số 502 về 0. Log app phải có dòng "nhận SIGTERM" và "đã đóng server", và pod phải thoát trước khi hết grace period.
## Bẫy: cách sửa hiển nhiên mà sai
Cách sửa hiển nhiên thứ nhất là thêm `process.on('SIGTERM', ...)` vào code mà vẫn giữ `CMD ["npm", "start"]`. Handler không bao giờ chạy, vì tín hiệu dừng ở npm và không tới tiến trình Node {e1}. Cách thứ hai là tăng `terminationGracePeriodSeconds` lên 120. Node vẫn không biết phải tắt, nên pod chỉ chờ lâu hơn rồi vẫn bị KILL khi hết hạn {e4}. Deploy chậm hơn mà lỗi vẫn còn.

Cách thứ ba, khi đã nhận được SIGTERM, là gọi `process.exit()` ngay. Kubernetes gỡ pod khỏi endpoint đồng thời với lúc gửi tín hiệu chứ không phải trước đó {e3}. Thoát ngay thì request đang dở bị cắt và request mới vẫn có thể tới một pod đã chết.
## Đánh đổi
- **preStop sleep:** mỗi pod tắt chậm thêm vài giây, rollout và scale-down lâu hơn. Grace period tính cả thời gian `preStop` {e8}.
- **Grace period dài:** cho request dài kịp xong, nhưng một pod treo cũng chiếm chỗ lâu hơn trước khi bị KILL {e4}.
- **Kết nối sống lâu:** WebSocket và kết nối đã nâng cấp không bị `server.closeAllConnections()` hủy {e7}. App phải tự đóng chúng và client phải biết kết nối lại; với ứng dụng có nhiều kết nối như vậy, mỗi lần deploy là một đợt kết nối lại. Đây là nhận định kinh nghiệm {e10}.
- **Thêm Tini:** thêm một thành phần trong image, đổi lại xử lý tín hiệu đúng và thu dọn tiến trình zombie {e5}.
## Câu đào sâu
- **Container thoát với mã 137 nghĩa là gì?** Theo quy ước của shell Linux, mã thoát 128 cộng số hiệu tín hiệu, 137 là 128 cộng 9 tức SIGKILL: tiến trình bị giết chứ không tự thoát. Đây là quy ước chung, chưa đối chiếu nguồn trong bài này {e10}.
- **Một request mất lâu hơn grace period thì sao?** Hết grace period, kubelet gửi KILL cho mọi tiến trình còn lại {e4}. Nên đặt timeout của request ngắn hơn grace period trừ thời gian preStop; đây là kinh nghiệm {e10}.
- **Không chạy Kubernetes, chỉ `docker stop` thì có khác không?** Cùng vấn đề: tài liệu Dockerfile nói ở dạng shell, chương trình không nhận SIGTERM từ `docker stop` {e2}. Dạng exec cộng `--init` vẫn là cách sửa {e1}.
- **Có cần tự làm readiness probe báo "không sẵn sàng" khi nhận SIGTERM không?** Endpoint của pod đang tắt luôn có trạng thái ready là false, nên load balancer không dùng nó cho traffic thường {e3}. Cái còn thiếu là thời gian để thay đổi đó lan tới mọi nơi định tuyến, nên preStop sleep vẫn cần; đây là kinh nghiệm {e10}.
- **Sao không chạy luôn bằng user root cho đỡ phiền quyền file?** Image Node có sẵn user `node` với uid 1000 để chạy không cần quyền root, theo nguyên tắc ít quyền nhất {e1}.
## Trả lời mẫu 60 giây
Rolling deploy rơi request vì hai lỗi chồng nhau. Một, Dockerfile dùng `npm start`, nên SIGTERM dừng ở npm, Node không biết phải tắt, và pod bị KILL khi hết grace period mặc định 30 giây {e3}. Log load balancer cho thấy 502 rơi đúng lúc pod ở trạng thái Terminating. Sửa bằng `CMD ["node", "server.js"]` dạng exec cộng Tini {e1}. Next.js khi nhận SIGTERM sẽ xử lý xong request đang dở {e6}. Hai, Kubernetes gỡ pod khỏi endpoint cùng lúc với gửi SIGTERM {e3}. Vì vậy tôi thêm preStop sleep vài giây, vì hook phải xong thì SIGTERM mới được gửi {e8}. Kiểm lại bằng tải đều trong lúc rollout, 502 phải về 0. Đánh đổi là mỗi lần deploy chậm thêm vài giây và grace period phải đủ cho cả sleep lẫn request dài {e8}.
:::

:::en
# Every rolling deploy of a containerised Next.js app returns 502 for a few percent of requests: SIGTERM never reaches Node, and why catching SIGTERM is still not enough
## Scenario
The setup: a Next.js app built with `output: 'standalone'`, packaged with a multi-stage Dockerfile, running on Kubernetes behind a load balancer. The Dockerfile's final stage ends with `CMD ["npm", "start"]`. On every [[Rolling update]], about 2% of requests return 502 for roughly half a minute {e9}. The app logs show no shutdown line at all, and the old pod lives for exactly about half a minute after it is asked to stop {e9}.
## Question
Why does a rolling deploy drop requests? How do you narrow it down, and what do you change in the Dockerfile, the server code and the Kubernetes config so the old pod shuts down without losing a single request?
## Diagram
What is happening: the stop signal never reaches the Node process.

```mermaid
sequenceDiagram
  participant K as Kubelet
  participant N as npm, the main process
  participant A as Node server.js
  participant LB as Load balancer
  K->>N: SIGTERM
  Note over N,A: npm does not forward the signal, Node never learns it should stop
  LB->>A: In-flight requests and new requests keep coming
  Note over K: The default grace period runs out
  K->>N: SIGKILL
  A--xLB: Connections are cut, the load balancer returns 502
```

The right shutdown order: wait for traffic to stop, then close the server.

```mermaid
flowchart TD
  DEL["Pod is asked to stop"] --> EP["Control plane removes the pod from the EndpointSlice"]
  DEL --> PRE["preStop sleeps a few seconds"]
  PRE --> TERM["SIGTERM reaches Node through tini"]
  EP -.->|"at the same time, takes a while to reach the load balancer"| TERM
  TERM --> CLOSE["Stop accepting new connections, finish in-flight requests"]
  CLOSE --> EXIT["Exit before the grace period ends"]
```
## How to approach it
**Measure.** Line up the load balancer logs with the pod timeline: the 502 errors fall exactly while the old pod is `Terminating`. Measure the time from the stop request to the container exiting: if it equals the [[Grace period]], the pod is usually being killed rather than exiting on its own. The default `terminationGracePeriodSeconds` is 30 seconds {e3}. Once the grace period expires with the container still running, the kubelet forces it down with the KILL signal {e4}.

**Narrow it down.** Two bugs are stacked on top of each other.

1. **SIGTERM never reaches Node.** Kubernetes sends SIGTERM to the main process in each container {e4}. With `CMD ["npm", "start"]`, the main process is npm; the official Node image's best practices recommend calling `node` directly so that SIGTERM and SIGINT reach the Node process instead of npm swallowing them {e1}. The shell form (`CMD npm start` without brackets) is worse: the command runs under `/bin/sh -c`, which does not pass signals, so the program is not [[PID 1]] and does not receive SIGTERM {e2}. Running Node as PID 1 is not fine either: Node was not designed for that role, and a Node process running as PID 1 does not respond to SIGINT and similar signals {e1}.
2. **Shutting down too early.** Even when Node does receive SIGTERM, Kubernetes starts shutting the pod down at the same time as it evaluates removing the pod from the Service's EndpointSlice {e3}. If the server closes its port as soon as SIGTERM arrives, requests routed to it before the change reaches the load balancer hit a refused connection. That propagation delay is an experience-based view and depends on the load balancer {e10}.

**Fix.**

1. **Dockerfile:** use the exec form `CMD ["node", "server.js"]` {e1}. Add a lightweight init such as Tini: `docker run --init` wraps the Node process with an init that handles the PID 1 role properly, and Tini can be put directly in the Dockerfile so the process always starts with an init {e1}. Kubernetes has no `docker run --init` flag, so putting Tini in the image's `ENTRYPOINT` is the approach that works there; this is experience {e10}. The default init for `docker run --init` is `docker-init`, backed by tini {e5}.
2. **Server code:** the Next.js server, on SIGINT or SIGTERM, finishes in-flight requests and any pending `after()` callbacks before exiting {e6}. With a hand-written Node server, `server.close()` stops accepting new connections and closes idle ones {e7}. At the deadline, call `server.closeAllConnections()` after `server.close()` to cut the rest {e7}. That is [[Graceful shutdown]].
3. **Kubernetes:** add a `preStop` hook of type `sleep` for a few seconds. The `preStop` hook must complete before the kubelet sends SIGTERM {e8}. Kubernetes has a built-in `sleep` action for hooks, executed by the kubelet {e8}. That time lets the load balancer stop sending new requests to the stopping pod. Remember that the grace period countdown starts before `preStop` runs {e8}. So `terminationGracePeriodSeconds` must cover both the sleep and the time to finish requests {e3}.

**Verify.** Run steady load (with k6, for example) during `kubectl rollout restart` and count 502 errors down to 0. App logs must show "received SIGTERM" and "server closed", and the pod must exit before the grace period ends.
## Trap: the obvious fix that is wrong
The first obvious fix is adding `process.on('SIGTERM', ...)` to the code while keeping `CMD ["npm", "start"]`. The handler never runs, because the signal stops at npm and never reaches the Node process {e1}. The second is raising `terminationGracePeriodSeconds` to 120. Node still does not know it should stop, so the pod just waits longer and is still KILLed when the time is up {e4}. Deploys get slower and the bug stays.

The third, once SIGTERM does arrive, is calling `process.exit()` immediately. Kubernetes removes the pod from endpoints at the same time as it sends the signal, not before {e3}. Exiting at once cuts in-flight requests, and new requests can still reach a dead pod.
## Trade-offs
- **preStop sleep:** every pod takes a few more seconds to stop, so rollouts and scale-downs take longer. The grace period includes the `preStop` time {e8}.
- **A long grace period:** gives long requests time to finish, but a hung pod also holds its slot longer before it is KILLed {e4}.
- **Long-lived connections:** WebSockets and upgraded connections are not destroyed by `server.closeAllConnections()` {e7}. The app has to close them itself and clients must reconnect; for apps with many such connections, every deploy becomes a reconnect wave. This is an experience-based view {e10}.
- **Adding Tini:** one more component in the image, in exchange for correct signal handling and zombie process reaping {e5}.
## Follow-up questions
- **What does a container exiting with code 137 mean?** By Linux shell convention, the exit code is 128 plus the signal number, and 137 is 128 plus 9, SIGKILL: the process was killed rather than exiting on its own. This is a general convention, not checked against a source in this answer {e10}.
- **What if a request takes longer than the grace period?** When the grace period expires, the kubelet sends KILL to any remaining processes {e4}. Set the request timeout shorter than the grace period minus the preStop time; this is experience {e10}.
- **Without Kubernetes, just `docker stop`, is it any different?** Same problem: the Dockerfile reference says that in shell form the program does not receive a SIGTERM from `docker stop` {e2}. The exec form plus `--init` is still the fix {e1}.
- **Should the app make its readiness probe report "not ready" on SIGTERM?** Endpoints of a terminating pod always have ready set to false, so load balancers do not use them for regular traffic {e3}. What is missing is the time for that change to reach everything that routes traffic, so the preStop sleep is still needed; this is experience {e10}.
- **Why not just run as root to avoid file permission hassles?** The Node image ships a `node` user with uid 1000 for running without root privileges, following the principle of least privilege {e1}.
## 60-second model answer
The rolling deploy drops requests because of two stacked bugs. First, the Dockerfile uses `npm start`, so SIGTERM stops at npm, Node never learns it should stop, and the pod is KILLed when the default 30-second grace period runs out {e3}. The load balancer logs show 502 errors exactly while the pod is Terminating. The fix is the exec form `CMD ["node", "server.js"]` plus Tini {e1}. On SIGTERM, Next.js then finishes in-flight requests {e6}. Second, Kubernetes removes the pod from endpoints at the same time as it sends SIGTERM {e3}. So I add a preStop sleep of a few seconds, because the hook must finish before SIGTERM is sent {e8}. I verify with steady load during a rollout, and 502 errors must drop to 0. The trade-off is slower deploys and a grace period that must cover the sleep and long requests {e8}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://github.com/nodejs/docker-node/blob/main/docs/BestPractices.md
  ghi-chu: "Best practices của image Node chính thức: Node không được thiết kế để chạy làm PID 1, tiến trình Node làm PID 1 không phản hồi SIGINT và tín hiệu tương tự; dùng --init để bọc bằng init nhẹ (tini), hoặc đưa Tini thẳng vào Dockerfile; dùng CMD [\"node\",\"index.js\"] để SIGTERM và SIGINT tới tiến trình Node thay vì bị npm nuốt; image có user node uid 1000 để chạy không cần root theo nguyên tắc ít quyền nhất."
- id: e2
  loai: nguon
  url: https://docs.docker.com/reference/dockerfile/
  ghi-chu: "Tài liệu Dockerfile: dạng shell của ENTRYPOINT chạy dưới /bin/sh -c, không chuyển tín hiệu, nên chương trình không phải PID 1 của container, không nhận Unix signal và không nhận SIGTERM từ docker stop."
- id: e3
  loai: nguon
  url: https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/
  ghi-chu: "Kubernetes: terminationGracePeriodSeconds mặc định là 30 giây; cùng lúc kubelet bắt đầu tắt pod, control plane xem xét gỡ pod khỏi EndpointSlice; endpoint của pod đang tắt luôn có ready là false nên load balancer không dùng nó cho traffic thường; nếu preStop cần lâu hơn grace period mặc định thì phải chỉnh terminationGracePeriodSeconds."
- id: e4
  loai: nguon
  url: https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/
  ghi-chu: "Kubernetes: khi tắt êm, kubelet yêu cầu container runtime gửi TERM (SIGTERM) kèm grace period tới tiến trình chính của mỗi container; hết grace period thì gửi KILL cho mọi tiến trình còn lại."
- id: e5
  loai: nguon
  url: https://docs.docker.com/reference/cli/docker/container/run/
  ghi-chu: "Cờ --init của docker run dùng một init process làm PID 1, lo các việc của init như thu dọn tiến trình zombie; init mặc định là docker-init, dựa trên tini."
- id: e6
  loai: nguon
  url: https://nextjs.org/docs/app/guides/self-hosting
  ghi-chu: "Hướng dẫn self-hosting của Next.js: khi dừng server, gửi SIGINT hoặc SIGTERM và chờ; server Next.js xử lý xong request đang dở và chạy các callback after() còn chờ rồi mới thoát."
- id: e7
  loai: nguon
  url: https://nodejs.org/api/http.html
  ghi-chu: "Node http: server.close() ngừng nhận kết nối mới và đóng các kết nối không đang gửi request hay chờ response; server.closeAllConnections() đóng mọi kết nối HTTP kể cả đang hoạt động, nên gọi sau server.close(), và không hủy socket đã nâng cấp sang giao thức khác như WebSocket hay HTTP/2."
- id: e8
  loai: nguon
  url: https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/
  ghi-chu: "Kubernetes: hook PreStop phải chạy xong thì tín hiệu TERM mới được gửi; grace period bắt đầu đếm trước khi PreStop chạy; có hành động Sleep tạm dừng container một khoảng, do kubelet thực thi."
- id: e9
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e10
  loai: chua-kiem
  ghi-chu: "Nhận định kinh nghiệm chưa đối chiếu nguồn: độ trễ lan truyền thay đổi endpoint tới load balancer, đưa Tini vào ENTRYPOINT trên Kubernetes, kết nối WebSocket gây đợt kết nối lại mỗi lần deploy, quy ước mã thoát 137 = 128 + 9, đặt timeout request ngắn hơn grace period, và vẫn cần preStop sleep dù endpoint đang tắt có ready là false."
:::
