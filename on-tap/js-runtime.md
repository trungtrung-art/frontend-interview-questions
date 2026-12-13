# Ôn phỏng vấn Senior Frontend: JavaScript và runtime (trình duyệt, Node)

> **Cách dùng trang này.** Mỗi mục là một nhóm chủ đề. Đọc theo thứ tự **Cốt lõi → Sơ đồ → Tình huống → Câu hỏi**. Gặp câu hỏi thì tự trả lời thành tiếng trước khi đọc đáp án. Phần "Bẫy và đánh đổi" là chỗ phân biệt senior với mid-level: nhà tuyển dụng hay hỏi dồn vào đó. Trước buổi phỏng vấn, chỉ cần đọc lại bảng **Ôn nhanh 1 trang** ở cuối.
>
> Mọi khẳng định trong trang lấy từ các bài đã qua kiểm sự thật (thư mục `content/cau-hoi/js-runtime/`), từ nguồn trong bản đồ `content/ban-do/js-runtime.yaml`, hoặc đã tự chạy lại bằng Node 22.15.1, Chromium 159 (headless, qua Playwright) và `tsc` 5.9.3. Con số đo trong repro chỉ là số đo trên máy lúc viết, không phải hằng số. Riêng chỗ có dấu 💭 là lời khuyên thiết kế suy ra từ kinh nghiệm, chưa có nguồn trực tiếp: hãy coi là gợi ý để bàn, không phải sự thật đã kiểm.

## Mục lục

0. [Bức tranh tổng quan: hai event loop](#0-bức-tranh-tổng-quan-hai-event-loop)
1. [Event loop trình duyệt: microtask, long task, rendering](#1-event-loop-trình-duyệt-microtask-long-task-rendering)
2. [Event loop Node: phase, nextTick, chặn event loop](#2-event-loop-node-phase-nexttick-chặn-event-loop)
3. [this, class field và prototype](#3-this-class-field-và-prototype)
4. [Async, hủy và giới hạn đồng thời](#4-async-hủy-và-giới-hạn-đồng-thời)
5. [Closure và rò rỉ bộ nhớ](#5-closure-và-rò-rỉ-bộ-nhớ)
6. [GC, WeakMap, WeakRef và đo bộ nhớ production](#6-gc-weakmap-weakref-và-đo-bộ-nhớ-production)
7. [Xử lý lỗi: unhandled rejection, lỗi client, bọc lỗi](#7-xử-lý-lỗi-unhandled-rejection-lỗi-client-bọc-lỗi)
8. [Module ESM: dual package, tree shaking, chunk lỗi, import vòng](#8-module-esm-dual-package-tree-shaking-chunk-lỗi-import-vòng)
9. [TypeScript nâng cao: runtime validation, union, strict, satisfies](#9-typescript-nâng-cao-runtime-validation-union-strict-satisfies)
10. [Generic và hiệu năng trình biên dịch](#10-generic-và-hiệu-năng-trình-biên-dịch)
11. [Ôn nhanh 1 trang](#11-ôn-nhanh-1-trang)
12. [Thuật ngữ Anh–Việt](#12-thuật-ngữ-anhviệt)

---

## 0. Bức tranh tổng quan: hai event loop

**Event loop** (vòng lặp sự kiện) là cơ chế cho một luồng JavaScript lần lượt lấy việc ra chạy. Hai ý phải nói được ngay:

- JavaScript chạy **run-to-completion** (chạy trọn vẹn): một job đã bắt đầu thì chạy xong mới tới job khác. Job quá dài thì trang không xử lý được click hay cuộn ([MDN Event loop](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Event_loop)).
- **Microtask** (việc nhỏ ưu tiên: callback của Promise, phần sau `await`, `queueMicrotask`) được chạy **hết hàng đợi** sau mỗi task, kể cả microtask mới sinh ra trong lúc đó, rồi trình duyệt mới có thể vẽ lại ([MDN Microtask guide](https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide)).

### Trình duyệt: task → microtask → rendering

Theo đặc tả HTML (mục Event loops, Processing model): event loop lấy task cũ nhất từ một hàng đợi task, chạy nó, rồi làm **microtask checkpoint**. Việc **update the rendering** là một task riêng xếp vào hàng khi tài liệu có **rendering opportunity** (cơ hội vẽ). Trong bước đó, thứ tự là: resize, scroll, media query, animation, **callback của `requestAnimationFrame`**, rồi **tính style và layout** (lặp cùng `ResizeObserver`), rồi `IntersectionObserver`, rồi cập nhật hiển thị (paint). Đặc tả không ép một nhịp cụ thể: ví dụ nếu trình duyệt nhắm 60Hz thì tối đa khoảng 16,7 ms một lần, có thể hạ xuống 30 lần/giây nếu trang không theo kịp, và tab ẩn có thể bị hạ rất thấp ([HTML spec, webappapis](https://html.spec.whatwg.org/multipage/webappapis.html#event-loop-processing-model)).

```mermaid
flowchart TD
  T["Lấy 1 task: script, click, setTimeout, message"] --> RUN["Chạy task tới hết (run-to-completion)"]
  RUN --> MC["Microtask checkpoint: chạy hết hàng microtask, kể cả microtask mới sinh"]
  MC --> Q{"Có rendering opportunity?"}
  Q -->|"Không"| T
  Q -->|"Có: task update the rendering"| RS["resize, scroll, media query, animation"]
  RS --> RAF["Callback requestAnimationFrame"]
  RAF --> SL["Style và layout (vòng ResizeObserver)"]
  SL --> IO["IntersectionObserver"]
  IO --> P["Paint: cập nhật hiển thị"]
  P --> T
```

### Node: các phase của libuv, cộng hàng nextTick và microtask

Node có các phase: **timers** (`setTimeout`, `setInterval`), **pending callbacks**, idle/prepare (nội bộ), **poll** (nhận I/O mới, chạy callback I/O), **check** (`setImmediate`), **close callbacks**. Từ libuv 1.45.0 (Node 20), timer chạy **sau** phase poll trong mỗi vòng thay vì trước, và vẫn chạy một lần trước khi vào vòng lặp để giữ tương thích ([nodejs.org, event loop](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick)). Sau mỗi tác vụ JavaScript, Node xả hết hàng `nextTick` rồi xả hết hàng microtask, trước khi event loop đi tiếp.

```mermaid
flowchart LR
  TM["timers: setTimeout, setInterval"] --> PC["pending callbacks"]
  PC --> IP["idle, prepare (nội bộ)"]
  IP --> PO["poll: nhận I/O, chạy callback I/O"]
  PO --> CK["check: setImmediate"]
  CK --> CL["close callbacks"]
  CL --> TM
  Q["Sau MỖI tác vụ JS: xả hết nextTick, rồi xả hết microtask"]
  Q -.->|"chen giữa mọi phase"| PO
  Q -.-> CK
  Q -.-> TM
```

> Ghi chú: hai cách vẽ (timers ở đầu hay ở cuối vòng) cho cùng một thứ tự vòng tròn. Điều thay đổi ở libuv 1.45 là vị trí bắt đầu mỗi lượt, có thể ảnh hưởng tới thời điểm `setImmediate` so với timer trong vài kịch bản.

---

## 1. Event loop trình duyệt: microtask, long task, rendering

*Chủ đề bản đồ: js-01, js-02.*

### Cốt lõi

Mỗi task chạy trọn vẹn, và trình duyệt chỉ có cơ hội vẽ lại sau khi task cùng toàn bộ microtask đã xong. Vì vậy **"async" không đồng nghĩa với "không chặn"**. Đổi một vòng lặp 20 000 bước sang chuỗi `.then()` hay `await` từng phần tử chỉ biến nó thành 20 000 microtask chạy liền trong cùng một task: không có khung hình nào được vẽ ở giữa, click nằm chờ. Phần sau `await` được xếp thành một microtask khi giá trị được chờ đã resolve ([MDN await](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/await)), nên `await Promise.resolve()` không nhường gì cho trình duyệt.

**Long task** là task chiếm luồng chính từ 50 ms trở lên ([web.dev, optimize long tasks](https://web.dev/articles/optimize-long-tasks)). Muốn trang phản hồi, phải tạo ra **ranh giới task** thật: chia việc thành lát và nhường bằng `scheduler.yield()` (phần còn lại được xếp như một task có ưu tiên) hoặc fallback `setTimeout` (xếp ra cuối hàng đợi). `scheduler.yield()` chưa phải Baseline nên luôn cần fallback ([MDN Scheduler.yield](https://developer.mozilla.org/en-US/docs/Web/API/Scheduler/yield)). Việc nặng không cần DOM thì đưa sang **Web Worker** (luồng nền): worker không chạm DOM được, và dữ liệu qua `postMessage` bị **sao chép** bằng structured clone, trừ khi dùng **transferable object** như `ArrayBuffer` để chuyển quyền sở hữu mà không sao chép ([MDN Transferable objects](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects)).

Chi phí sao chép không biến mất: mỗi message nhận về là một task ở luồng chính, và chính task đó chạy bước deserialize. Gửi trả 500 000 object từ worker là tạo ra một long task mới đúng lúc nhận kết quả.

### Sơ đồ

Vì sao "chuỗi Promise" vẫn đứng hình, và sửa bằng ranh giới task:

```mermaid
sequenceDiagram
  participant M as Main thread
  participant MQ as Hàng microtask
  participant R as Rendering
  participant U as Click người dùng
  Note over M,U: Trước: chuỗi .then() 20 000 bước
  M->>MQ: then 1, then 2, ... then 20 000
  MQ-->>M: chạy liền, không rỗng lúc nào
  U-->>M: click chờ trong hàng task
  M->>R: chỉ vẽ khi tất cả xong
  Note over M,U: Sau: chia lát, await scheduler.yield() sau mỗi lát
  M->>M: lát 1 (dưới 50 ms)
  M->>R: có thể vẽ
  U->>M: click được xử lý
  M->>M: lát 2 (continuation được ưu tiên)
```

Chọn hướng xử lý:

```mermaid
flowchart TD
  S["Long task trong Performance panel"] --> D{"Việc cần DOM?"}
  D -->|"Có"| C["Chia lát, await scheduler.yield(), fallback setTimeout"]
  D -->|"Không"| W{"Dữ liệu vào và ra lớn?"}
  W -->|"Ra nhỏ: preview, thống kê"| WK["Web Worker, chỉ trả kết quả gọn"]
  W -->|"Ra lớn"| TR["Worker + ArrayBuffer transfer (zero-copy)"]
  C --> V["Đo lại: không còn task từ 50 ms trở lên"]
  WK --> V
  TR --> V
```

### Tình huống thực chiến

Người dùng nhập file CSV vài chục MB để xem trước, thanh tiến trình đứng ở 0, nút Hủy không bấm được (js-02).

1. **Đo:** tab Performance, ghi lúc chọn file. Long task được đánh dấu tam giác đỏ; ở đây là một khối `parseCsv` liền, không khung hình nào ở giữa. Bọc `performance.now()` quanh hàm để có số so trước và sau.
2. **Khoanh vùng:** gán `progress.value` trong vòng lặp có đổi DOM nhưng không vẽ được giữa task. Click Hủy là task khác nên phải chờ.
3. **Sửa:** gửi chính đối tượng `File` sang worker (`File` clone được), đọc bằng `file.stream()` để parse theo khối, gửi tiến trình đã gộp thay vì mỗi dòng một message, chỉ trả 1 000 dòng xem trước. Giải mã bằng `TextDecoderStream` hoặc một `TextDecoder` với `{ stream: true }` để không cắt đôi ký tự UTF-8 ở biên khối. Hủy bằng `worker.terminate()`.
4. **Kiểm lại:** không còn task nào từ 50 ms trở lên trên main thread, kể cả task nhận message.

```js
// Hướng ở lại main thread: chia lát và nhường bằng task thật
const yieldToMain = () =>
  globalThis.scheduler?.yield ? scheduler.yield() : new Promise((r) => setTimeout(r, 0));

async function processAll(items, signal) {
  let last = performance.now();
  for (const item of items) {
    process(item);
    if (performance.now() - last > 50) {   // gom việc, nhường khoảng mỗi 50 ms
      await yieldToMain();
      signal.throwIfAborted();              // nút Hủy chạy được trong lúc nhường
      last = performance.now();
    }
  }
}
```

### Câu hỏi hay gặp

**Q1. Đổi vòng lặp sang `async/await` có làm trang hết đứng không?**
Không. `await` một giá trị đã sẵn sàng chỉ xếp microtask, mà microtask chạy hết trước khi trình duyệt vẽ và trước task kế tiếp. Repro trong bài đã kiểm cho thấy chuỗi `.then()` vẫn là một task liền với 0 khung hình. Cần ranh giới task: `scheduler.yield()` hoặc `setTimeout`, hoặc chuyển sang worker.
- *Hỏi dồn:* "`scheduler.yield()` khác `setTimeout(0)` ở đâu?" → Continuation của `yield()` được xếp như task có ưu tiên, còn `setTimeout` đưa phần còn lại ra cuối hàng đợi. Thêm nữa, sau 5 lần `setTimeout` lồng nhau trình duyệt áp độ trễ tối thiểu 4 ms ([MDN setTimeout](https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout)).

**Q2. Worker có miễn phí không? Khi nào không nên dùng?**
Không. Dữ liệu bị serialize khi gửi và deserialize ở đầu kia; worker không chạm DOM; tạo worker cũng có chi phí. Nếu parse trên main thread đã dưới 50 ms thì nó không phải long task, chưa cần worker. Buffer lớn thì transfer, nhưng bên gửi mất quyền dùng (repro: `byteLength` về 0).
- *Hỏi dồn:* "Gửi `postMessage({type:'cancel'})` vào worker đang chạy vòng lặp đồng bộ có dừng được không?" → Không, message nằm chờ trong event loop của worker cho tới khi vòng lặp xong. Dùng `terminate()` hoặc cờ trong `SharedArrayBuffer` đọc bằng `Atomics.load`, mà `SharedArrayBuffer` đòi trang cross-origin isolated.

**Q3. Đoán thứ tự in (đã chạy trên Chromium 159 headless qua Playwright):**

```js
button.addEventListener('click', () => { log('L1'); Promise.resolve().then(() => log('M1')); });
button.addEventListener('click', () => { log('L2'); Promise.resolve().then(() => log('M2')); });
// (a) người dùng click thật     (b) gọi button.click() trong script
```
Đáp án: (a) `L1 M1 L2 M2`; (b) `L1 L2 M1 M2` (in "sau click()" trước cả M1). Lý do: đặc tả HTML chỉ làm microtask checkpoint sau một callback khi **JavaScript execution context stack rỗng**. Click thật gọi từng listener từ stack rỗng; `button.click()` gọi listener khi script của bạn vẫn đang trên stack.
- *Hỏi dồn:* "Vậy test tự động bằng `el.click()` có thể khác hành vi người dùng thật không?" → Có, nếu logic phụ thuộc microtask chạy giữa hai listener. Test bằng công cụ phát sự kiện đầu vào thật (Playwright `page.click`) gần thực tế hơn.

**Q4. `setTimeout(0)` hay `requestAnimationFrame` chạy trước?**
Không có đảm bảo trong đặc tả: rAF chạy trong bước update the rendering, mà thời điểm có rendering opportunity do trình duyệt chọn. Trong lần chạy thử trên Chromium headless, thứ tự là `sync promise timeout raf raf-micro`, nhưng đừng viết code dựa vào đó. Dùng rAF khi cần đọc/ghi ngay trước khi vẽ; microtask sinh ra trong callback rAF chạy ngay sau callback đó.

### Bẫy và đánh đổi

- Bẫy: bọc vòng lặp bằng `new Promise`, `async`, `queueMicrotask` rồi tin "đã bất đồng bộ". Executor của `new Promise` chạy đồng bộ ngay khi tạo.
- Bẫy: nhường sau **mỗi** phần tử. Mỗi lần nhường có chi phí; gom việc theo ngưỡng thời gian.
- Bẫy: đã chuyển sang worker nhưng gửi trả toàn bộ mảng kết quả. Task nhận message chạy deserialize, thành long task mới.
- Đánh đổi chia lát: tổng thời gian có thể dài hơn (đặc biệt với `setTimeout`), dữ liệu có thể đổi giữa hai lát nên phải hủy được lượt cũ.
- `requestIdleCallback` dành cho việc ưu tiên thấp, không đặt `timeout` thì có thể chờ rất lâu; không hợp cho kết quả người dùng đang chờ xem.
- `terminate()` chắc chắn nhưng mất kết quả dở; cờ `SharedArrayBuffer` dừng mềm được nhưng đòi đổi header cả trang.
- Đo ngoài production: `PerformanceObserver` kiểu `longtask` chỉ cho `startTime`/`duration`; Long Animation Frames (`long-animation-frame`) có thông tin script góp vào khung hình dài, hữu ích để chẩn đoán INP.

### Đọc sâu

- [MDN: Microtask guide](https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide)
- [web.dev: Optimize long tasks](https://web.dev/articles/optimize-long-tasks)
- [MDN: Using Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers)

---

## 2. Event loop Node: phase, nextTick, chặn event loop

*Chủ đề bản đồ: js-03, js-04.*

### Cốt lõi

Node phục vụ mọi request bằng một event loop. Một callback đồng bộ chạy lâu thì **mọi** request khác chờ, kể cả `/health`, nên triệu chứng điển hình là **p99 tăng vọt trong khi p50 gần như đứng yên**: chỉ request rơi đúng vào quãng chặn mới chịu trễ ([Don't Block the Event Loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)).

Hàng `process.nextTick` được xả **hết** sau tác vụ hiện tại, trước khi event loop đi tiếp. Gọi `nextTick` đệ quy thì event loop không bao giờ tới phase poll để đọc request mới: tài liệu Node gọi đây là **I/O starvation** (bỏ đói I/O). Đổi sang `queueMicrotask` hay `await null` không khác gì, vì hàng microtask cũng được xả hết trước I/O. Nhường thật cho I/O là `setImmediate` (chạy ở phase check, ngay sau poll), tốt nhất theo lô. `await` một I/O thật (`await db.save()`) thì có đi qua poll, nên không làm đói.

Hai thủ phạm chặn event loop hay gặp: **regex có catastrophic backtracking** (lượng từ lồng nhau như `(a+)*`, chạy theo hàm mũ khi input **không khớp**) mở đường cho **ReDoS**, và `JSON.parse`/`JSON.stringify` payload lớn (O(n) nhưng n lớn vẫn lâu). Một lần `re.test()` hay `JSON.parse()` là lời gọi nguyên khối, không có chỗ chèn `setImmediate`.

### Sơ đồ

```mermaid
sequenceDiagram
  participant L as Event loop
  participant N as Hàng nextTick
  participant S as Socket /health
  Note over L,S: nextTick đệ quy
  L->>N: phần tử 1, xếp nextTick
  N->>N: phần tử 2 ... phần tử cuối, không rời hàng
  N-->>L: hàng rỗng
  L->>S: poll mới đọc được /health, quá muộn
  Note over L,S: setImmediate theo lô
  L->>L: check, xử lý lô 1, xếp setImmediate
  L->>S: poll, đọc và trả lời /health
  L->>L: check, xử lý lô 2
```

Quy trình chẩn đoán p99 tăng theo đợt:

```mermaid
flowchart TD
  S["p99 mọi endpoint tăng theo đợt, p50 đứng yên"] --> D1["Đo: monitorEventLoopDelay p99, max và ELU"]
  D1 -->|"delay cao, ELU gần 1"| K["Khoanh vùng: node --cpu-prof, flame graph"]
  K --> R["Hàm nóng: regex"]
  K --> J["Hàm nóng: JSON.parse"]
  K --> T["Hàm nóng: vòng nextTick hoặc microtask"]
  R --> R1["Viết lại regex tuyến tính, giới hạn độ dài input trước"]
  J --> J1["Giới hạn body theo route, payload lớn: stream hoặc worker"]
  T --> T1["setImmediate theo lô, CPU nặng: worker_threads"]
  R1 --> V["Kiểm lại dưới tải có input độc (autocannon)"]
  J1 --> V
  T1 --> V
```

### Tình huống thực chiến

BFF Node có p99 nhảy từ cỡ 80 ms lên hơn 2 giây theo đợt (số liệu giả định của tình huống js-04).

1. **Đo:** `perf_hooks.monitorEventLoopDelay()` cho histogram độ trễ event loop (đơn vị nano giây); `performance.eventLoopUtilization()` (ELU) cho tỉ lệ event loop bận. Delay cao + ELU gần 1 = JavaScript đồng bộ chiếm thread, không phải DB chậm.
2. **Khoanh vùng:** `node --cpu-prof` ghi `.cpuprofile`, mở bằng DevTools xem flame graph; với process chạy lâu thì `node --inspect` rồi gắn `chrome://inspect`. CPU profile chỉ ra hàm, không chỉ ra request: ghép thêm log theo request (route, độ dài trường, thời gian xử lý) để tìm input độc.
3. **Sửa:** viết lại `^([a-zA-Z0-9]+\s?)*$` thành dạng không mơ hồ như `^(?:[a-zA-Z0-9]+(?:\s[a-zA-Z0-9]+)*\s?)?$`; giới hạn độ dài trường trước khi chạy regex; `body-parser` có `limit` (mặc định `'100kb'`), đặt theo từng route thay vì nâng toàn cục. Việc buộc phải chạy trên input không tin cậy thì đưa vào pool worker có hạn giờ, vì `worker.terminate()` cắt được JavaScript đang chạy.
4. **Kiểm lại:** tải bằng `autocannon` trộn input độc; theo dõi `percentile(99)` của event loop delay và p99 `/health`. Thêm test CI gửi đúng chuỗi độc và khẳng định thời gian dưới ngưỡng.

```js
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
const h = monitorEventLoopDelay({ resolution: 10 });
h.enable();
let elu = performance.eventLoopUtilization();
setInterval(() => {
  const now = performance.eventLoopUtilization(elu); elu = performance.eventLoopUtilization();
  metrics.gauge('loop_delay_p99_ms', h.percentile(99) / 1e6);  // nano giây -> ms
  metrics.gauge('loop_elu', now.utilization);
  h.reset();
}, 10_000).unref();
```

### Câu hỏi hay gặp

**Q1. Đoán thứ tự in (đã chạy bằng Node 22.15.1):**

```js
console.log('1 sync');
setTimeout(() => console.log('timeout'), 0);
setImmediate(() => console.log('immediate'));
Promise.resolve().then(() => console.log('promise'));
queueMicrotask(() => console.log('microtask'));
process.nextTick(() => console.log('nextTick'));
(async () => { console.log('async body'); await null; console.log('after await'); })();
```
File `.cjs`: `1 sync, async body, nextTick, promise, microtask, after await, timeout, immediate`.
File `.mjs`: `1 sync, async body, promise, microtask, after await, nextTick`, rồi `timeout`/`immediate` theo thứ tự **không chắc chắn**.
Giải thích: trong ESM, module được đánh giá như một phần của hàng microtask nên microtask chạy trước nextTick; trong CJS thì ngược lại. Ngoài một chu kỳ I/O, thứ tự `setTimeout(0)` và `setImmediate` phụ thuộc hiệu năng process; bên trong callback I/O thì `setImmediate` luôn trước (đã chạy 3 lần trong `fs.readFile`: `nextTick promise immediate timeout`).
- *Hỏi dồn:* "Vì sao thứ tự timeout/immediate ở main module không chắc chắn?" → Tài liệu Node nói nó bị ràng buộc bởi hiệu năng của process; trong chu kỳ I/O thì sau poll là check nên immediate chắc chắn trước.

**Q2. Health check timeout dù CPU tổng của máy không cao. Vì sao?**
Event loop chạy trên một luồng: một core bị giữ kín vẫn trông nhỏ trên biểu đồ CPU tổng của máy nhiều core. ELU mới là số đúng. Nếu nguyên nhân là `nextTick` đệ quy, `monitorEventLoopDelay` cho max xấp xỉ cả thời gian chạy hàng đợi.
- *Hỏi dồn:* "Tăng timeout health check được không?" → Che triệu chứng, mọi request thật vẫn chờ. Với liveness probe của Kubernetes, probe thất bại quá số lần thì kubelet khởi động lại container, mất luôn hàng đợi trong bộ nhớ.

**Q3. Bọc regex vào `new Promise` hay `async` có hết chặn không?**
Không. Executor chạy đồng bộ, `re.test()` vẫn chạy trên event loop. Giao diện bất đồng bộ không nói gì về thời gian nó chiếm event loop. Thêm instance cũng không bịt được ReDoS: kẻ tấn công chỉ cần gửi nhiều input độc hơn số instance.
- *Hỏi dồn:* "Có công cụ quét regex nào bắt hết không?" → Hướng dẫn Node nêu `safe-regex` nhưng nói rõ không công cụ nào bắt được mọi regex dễ tổn thương. V8 có engine regex không backtracking nhưng vẫn là thử nghiệm sau cờ.

**Q4. Worker thread khác `cluster`/`child_process` ở đâu?**
Worker thread chia sẻ được bộ nhớ (transfer `ArrayBuffer`, dùng chung `SharedArrayBuffer`), hợp cho việc tốn CPU, không giúp nhiều cho I/O. `cluster` thêm process để tăng thông lượng nhưng không chặn được một request độc làm treo process nhận nó.
- *Hỏi dồn:* "`terminate()` có giải phóng ngay không?" → Trả về Promise, hoàn tất khi `'exit'` phát ra; pool chỉ coi slot trống sau đó.

### Bẫy và đánh đổi

- Bẫy: thay `nextTick` bằng `queueMicrotask` vì tài liệu Node xếp `nextTick` vào Legacy. Lời khuyên đó là về tính khả chuyển, không về nhường I/O.
- Bẫy: "chèn `setImmediate` vào giữa" một lời gọi nguyên khối. Không có chỗ để chèn.
- Bẫy: nâng `limit` body toàn cục lên vài chục MB cho một route nhập dữ liệu.
- `setImmediate` từng phần tử phản hồi nhanh nhất nhưng tốn một vòng mỗi phần tử; chọn kích thước lô bằng số đo sao cho một lô nhỏ hơn hẳn ngân sách độ trễ.
- `setTimeout(next, 0)` cũng nhường được nhưng delay dưới 1 bị đặt thành 1 ms và không đảm bảo đúng giờ.
- Offload sang worker tốn serialize/deserialize; `JSON.parse` trong worker rồi clone ngược object lớn về có thể chẳng lợi gì. Chỉ đáng khi worker làm luôn phần việc sau và trả kết quả nhỏ.
- Pool worker cần kích thước và hàng đợi có trần; đầy thì trả 503 thay vì dời chỗ nghẽn.

### Đọc sâu

- [Node.js: The Event Loop, Timers, and process.nextTick()](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick)
- [Node.js: Don't Block the Event Loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)
- [Node.js perf_hooks: monitorEventLoopDelay](https://nodejs.org/api/perf_hooks.html#perf_hooksmonitoreventloopdelayoptions)

---

## 3. this, class field và prototype

*Chủ đề bản đồ: js-05, js-06, js-07.*

### Cốt lõi

`this` không gắn với hàm mà do **cách gọi** quyết định. Truyền `cell.onClick` vào `addEventListener` thì `this` là phần tử gắn listener (`event.currentTarget`); tách method ra rồi gọi trơn thì `this` là `undefined` vì thân class luôn ở strict mode ([MDN this](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/this)). Arrow function dạng **class field** và `bind` trong constructor đều sửa được, nhưng **mỗi instance có một hàm riêng** (MDN nói thẳng cái giá bộ nhớ này), trong khi method thường nằm trên prototype và mọi instance dùng chung qua **prototype chain** (chuỗi nguyên mẫu).

Class field theo chuẩn dùng **define semantics** (về cơ bản là `Object.defineProperty` lên instance), không phải phép gán. Hệ quả: field khai báo ở lớp con **không gọi setter** của lớp cha mà che accessor trên prototype; field chỉ khai báo lại để thu hẹp kiểu bị ghi thành `undefined` ([MDN Public class fields](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Classes/Public_class_fields)). Trong TypeScript, `useDefineForClassFields` mặc định `true` khi `target` từ ES2022 trở lên, nên **chỉ đổi `target` là đổi hành vi runtime**.

Sửa built-in (`Array.prototype.x = ...`, monkey patching) là sửa cho mọi mảng trong trang, và là quả bom hẹn giờ: khi ngôn ngữ thêm method cùng tên khác ngữ nghĩa, code hỏng chỉ trên trình duyệt mới. TC39 từng phải đổi `flatten` thành `flat` vì MooTools ([Chrome blog: SmooshGate](https://developer.chrome.com/blog/smooshgate)).

### Sơ đồ

```mermaid
flowchart TD
  M["CellController.prototype.onClick"]
  M -->|"cell.onClick()"| I["this = instance"]
  M -->|"addEventListener('click', cell.onClick)"| E["this = phần tử DOM"]
  M -->|"const f = cell.onClick, rồi f()"| U["this = undefined, TypeError"]
  A["Arrow field: 1 hàm mỗi instance, không có trên prototype"] --> I
  B["bind trong constructor: 1 hàm mỗi instance, gốc vẫn trên prototype"] --> I
  H["addEventListener('click', cell) với handleEvent trên prototype"] --> I
  D["Event delegation: 1 listener ở lưới, tra WeakMap phần tử sang instance"] --> I
```

Define semantics làm lớp con che setter của lớp cha:

```mermaid
sequenceDiagram
  participant N as new PriceModel()
  participant P as Model.prototype (setter value)
  participant O as Instance
  N->>O: super() chạy xong
  N->>O: defineProperty value = 0 (field lớp con)
  Note over O: value giờ là data property riêng
  O-->>P: gán value = -5 về sau
  Note over P: setter KHÔNG chạy, requestUpdate 0 lần
```

### Tình huống thực chiến

**A. Lưới 20 000 ô, method truyền vào `addEventListener` mất `this` (js-05).**
1. **Đo:** event listener breakpoint cho `click` trong Sources, thêm `this` vào Watch. Rồi đo bộ nhớ từng phương án bằng heap snapshot trước/sau dựng lưới, Comparison view, lọc theo tên lớp. Repro trên Node 22.15.1 với 50 000 instance: khoảng 48 byte/instance với method trên prototype, 104 với bind, 152 với arrow field (tùy phiên bản V8).
2. **Sửa:** một listener ủy quyền ở lưới, tìm ô bằng `event.target.closest('[data-cell]')`, tra instance qua `WeakMap`. Hoặc truyền chính instance làm listener với `handleEvent` trên prototype. Gỡ listener bằng `{ signal }`.
3. **Kiểm lại:** dựng/hủy lưới nhiều vòng, Comparison view không còn `CellController` dư; nếu còn, đọc Retainers.

**B. Nâng `target` lên ES2022, setter lớp cha thôi chạy (js-06).**
`tsc --showConfig` thấy `"useDefineForClassFields": true` dù không ai viết. Sửa: field chỉ để thu hẹp kiểu thì `declare resident: Dog`; giá trị mặc định cần qua setter thì gán trong constructor sau `super()`. Cờ `false` chỉ là hotfix có hạn. Viết test chạy qua **mọi** lớp con: gán `value` phải gọi `requestUpdate` đúng 1 lần, và giá trị lớp cha gán vẫn còn.

**C. Polyfill tự viết trên `Array.prototype` hỏng trên trình duyệt mới (js-07).**
Kiểm kê so với một realm sạch (một `<iframe>` mới): tên không có ở realm sạch là tự thêm, tên có mà `Function.prototype.toString` không ra `[native code]` là bị đè. `Object.keys(Array.prototype)` không đủ, vì gán đè lên method native vẫn non-enumerable. Kiểm kê tĩnh thêm, vì polyfill có guard đã nhường cho native sẽ không lộ lúc chạy. Sửa: hành vi riêng thành hàm tiện ích, polyfill đúng chuẩn (core-js), bật ESLint `no-extend-native`.

### Câu hỏi hay gặp

**Q1. Đoán kết quả (đã chạy bằng Node 22.15.1):**

```js
'use strict';
class C { name = 'c'; m() { return this?.name; } arrow = () => this.name; }
const c = new C(); const { m, arrow } = c;
console.log(c.m(), m(), arrow(), m.call({ name: 'x' }), arrow.call({ name: 'x' }));
```
Đáp án: `c undefined c x c`. Method tách ra mất `this`; arrow field giữ `this` của instance và **không đổi được** bằng `call`/`apply`/`bind`.
- *Hỏi dồn:* "Vậy sao không đổi mọi method thành arrow field?" → Mỗi instance thêm một hàm; lớp con không gọi được `super.onClick()` vì `super` trỏ tới prototype cha, nơi không có instance field; lớp con override bằng method thường bị field cha che; `vi.spyOn(C.prototype, ...)` không bắt được.

**Q2. `removeEventListener('click', this.onClick.bind(this))` có gỡ được không?**
Không. `bind()` tạo hàm mới mỗi lần, `removeEventListener` nhận diện listener bằng loại sự kiện + đúng hàm + tùy chọn, không khớp thì im lặng không làm gì. Giữ tham chiếu, hoặc gỡ hàng loạt bằng `{ signal }` + `abort()`.
- *Hỏi dồn:* "Delegation có giá gì?" → `focus` không nổi bọt (dùng `focusin`); con gọi `stopPropagation()` làm listener ở cha im lặng (đăng ký `{ capture: true }`, nhưng khi đó chạy trước con nên chưa biết `defaultPrevented`); Shadow DOM retarget `event.target` về host, phải duyệt `event.composedPath()`.

**Q3. Vì sao `tsc` không báo lỗi khi field lớp con che accessor lớp cha?**
Từ TS 4.0 có lỗi cho trường hợp này, nhưng chỉ khi accessor nằm trong **kiểu** của lớp cha. Accessor cài lúc chạy bằng `Object.defineProperty` thì kiểu chỉ thấy property thường. Thêm dấu `!` cũng vô ích: `resident!: Dog` vẫn sinh field; chỉ `declare` mới không sinh code.
- *Hỏi dồn:* "Nâng TypeScript mà không đụng `target` có dính không?" → Có thể: TS 6.0 đổi `target` mặc định thành ECMAScript mới nhất được hỗ trợ (es2025), TS 7.0 giữ mặc định đó, nên dự án không ghi `target` sẽ bật define semantics.

**Q4. Polyfill có guard `if (!Array.prototype.x)` là an toàn chứ?**
Chỉ an toàn khi bản tự viết giống hệt chuẩn. Guard chính là nguyên nhân lỗi khi bản tự viết khác ngữ nghĩa: trình duyệt mới bỏ qua bản tự viết, code dựa vào hành vi riêng nhận hành vi chuẩn (thư viện Sugar với `groupBy` là ví dụ thật). Bỏ guard để bản tự viết luôn thắng thì làm hỏng mọi code viết theo chuẩn, kể cả thư viện bên thứ ba.
- *Hỏi dồn:* "Kiểm `[native code]` có bị lừa không?" → Có: hàm tạo bằng `bind()` cũng trả chuỗi native, core-js còn chủ động giả chuỗi native. Dùng để sàng lọc rồi xác nhận bằng `inspect(fn)`.

### Bẫy và đánh đổi

- Arrow field đổi bộ nhớ và khả năng kế thừa lấy sự tiện; lớp để kế thừa hoặc bị spy trong test thì giữ method trên prototype.
- `handleEvent` gom mọi loại sự kiện vào một method, thường thành `switch (event.type)` dài.
- Delegation không đáng khi chỉ có vài chục instance hoặc widget độc lập gắn ở bất kỳ đâu.
- `useDefineForClassFields: false` làm TypeScript chạy khác JavaScript chuẩn và phụ thuộc từng công cụ build (esbuild đọc cờ từ `tsconfig`, mặc định suy ra từ `target`); ghi tường minh.
- `accessor` (auto-accessor) ở lớp con **không** cứu setter của lớp cha: nó đặt cặp get/set mới trên prototype lớp con và che setter cha.
- Gỡ polyfill: codemod đụng nhiều file, chỗ gọi dựa vào ngữ nghĩa riêng phải soát tay. `Object.freeze(Array.prototype)` có thể làm hỏng script bên thứ ba ngay trên production.

### Đọc sâu

- [MDN: this](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/this)
- [TS: useDefineForClassFields](https://www.typescriptlang.org/tsconfig/useDefineForClassFields.html)
- [Chrome: SmooshGate](https://developer.chrome.com/blog/smooshgate)

---

## 4. Async, hủy và giới hạn đồng thời

*Chủ đề bản đồ: js-08, js-09, js-10.*

### Cốt lõi

**Promise không có cơ chế hủy.** `Promise.race` chỉ chọn ai settle trước; nó không hủy bên thua, không xóa timer. `Promise.all` reject sớm với lý do đầu tiên, nhưng các request còn lại vẫn chạy tới hết. Hủy thật phải đi qua **AbortSignal** truyền xuống thao tác bên dưới (`fetch(url, { signal })`).

Hai nguồn hủy hay gặp được gộp bằng `AbortSignal.any([pageSignal, AbortSignal.timeout(ms)])`: signal gộp bị hủy khi bất kỳ đầu vào nào bị hủy, và `reason` là lý do của signal bị hủy **đầu tiên**. Hết giờ thì reason là `DOMException` tên `TimeoutError`; `abort()` không truyền lý do thì là `AbortError`. Khi lỗi đi qua nhiều tầng, phân loại theo `signal.reason` của signal gộp, không theo `err.name`: API riêng của Node (ví dụ `setTimeout` của `node:timers/promises`) ném `AbortError` của Node ngay cả khi lý do thật là timeout.

**Race condition** (tranh chấp thứ tự) giữa các request là chuyện thường: response của "iph" có thể về sau "iphone". Debounce chỉ giảm số request, không bảo đảm thứ tự. Sửa đúng là "cancel" (abort request cũ) hoặc "ignore" (đánh số, chỉ render số mới nhất), hai lựa chọn mà react.dev nêu cho cleanup của effect. Và **hủy ở client không làm server dừng**: server phải tự nghe `'close'` của response rồi hủy phần việc bên dưới.

### Sơ đồ

Một signal gộp đi xuống mọi tầng:

```mermaid
flowchart LR
  PG["AbortController của trang: abort khi rời trang"] --> ANY["AbortSignal.any"]
  TO["AbortSignal.timeout(8000)"] --> ANY
  ANY --> SV["Service: retry, chờ backoff cũng nghe signal"]
  SV --> FJ["fetchJson(url, signal)"]
  FJ --> NET["fetch: request bị hủy thật"]
  ANY --> CL{"Lỗi: s.aborted?"}
  CL -->|"reason TimeoutError"| RT["Báo lỗi timeout, ghi metric"]
  CL -->|"reason AbortError"| UC["Người dùng hủy: im lặng"]
  CL -->|"không aborted"| OE["Lỗi mạng hoặc lỗi khác"]
```

Vòng đời một request trong ô tìm kiếm:

```mermaid
stateDiagram-v2
  [*] --> ChoGo: input
  ChoGo --> DangGui: hết khoảng debounce
  DangGui --> BiHuy: gõ tiếp, abort request cũ
  DangGui --> CoKetQua: response về
  CoKetQua --> BiHuy: signal đã aborted sau await
  CoKetQua --> HienThi: throwIfAborted qua
  BiHuy --> [*]: bỏ qua AbortError
  HienThi --> [*]
```

### Tình huống thực chiến

**Trang tổng quan gọi 20 API bằng một `Promise.all` (js-09).**
1. **Đo:** tab Network, cột Waterfall: 20 thanh bắt đầu cùng chỗ là bắn cùng lúc. Pha Queueing cho thấy request chờ trong trình duyệt (giới hạn 6 kết nối/origin chỉ áp dụng cho HTTP/1.x, không áp dụng HTTP/2). Phía server: số request đồng thời, p95/p99 và tỉ lệ 5xx theo endpoint.
2. **Khoanh vùng theo nghiệp vụ:** nhóm bắt buộc (`Promise.all`, fail-fast) và khối phụ (`Promise.allSettled`, hiển thị một phần).
3. **Sửa:** hàng đợi giới hạn đồng thời (tự viết hoặc `p-limit`), nhóm bắt buộc vào hàng trước; mỗi request mang `AbortSignal.any([page.signal, AbortSignal.timeout(ms)])` **tạo bên trong hàm chạy khi ra khỏi hàng**, nếu không thì thời gian xếp hàng bị tính vào timeout; hàng đợi kiểm signal trước khi khởi động việc tiếp theo.
4. **Kiểm lại:** Waterfall thành bậc thang; `performance.mark/measure` cho mốc "nhóm bắt buộc hiển thị"; Block request một khối phụ để thấy chỉ khối đó lỗi; rời trang khi đang tải thì request trong hàng không được gửi.

```js
const page = new AbortController();               // tạo mới mỗi lần effect chạy
const limit = createLimiter(4);
const call = (path) =>
  limit(() => getJSON(path, AbortSignal.any([page.signal, AbortSignal.timeout(8000)])), page.signal);

const required = Promise.all([call('/me'), call('/kpi')]);   // vào hàng trước
const widgets = Promise.allSettled(widgetPaths.map(call));    // gọi luôn, không chờ
try {
  const [me, kpi] = await required;
} catch (err) {
  if (err.name === 'AbortError') return;          // người dùng rời trang
  page.abort();                                   // Promise.all không tự hủy phần còn lại
  throw err;
}
```

Repro trong bài đã kiểm (mỗi API 100 ms): giới hạn 4 làm tổng thời gian từ khoảng 120 ms lên 550 ms, nhưng mốc nhóm bắt buộc hiển thị giữ ở khoảng 100 ms nếu chúng vào hàng trước (so với khoảng 540 ms nếu vào sau).

### Câu hỏi hay gặp

**Q1. Đoán kết quả (đã chạy bằng Node 22.15.1):**

```js
const t0 = Date.now();
Promise.race([
  new Promise((r) => setTimeout(() => r('slow'), 300)),
  new Promise((_, j) => setTimeout(() => j(new Error('timeout')), 50)),
]).catch((e) => console.log(e.message));
process.on('exit', () => console.log(Date.now() - t0 >= 290));
```
In `timeout` sau khoảng 50 ms, nhưng process chỉ thoát sau khoảng 300 ms (`true`): việc "chậm" vẫn chạy và timer vẫn giữ event loop. Trên Node, timer mặc định được ref; `process.getActiveResourcesInfo()` cho thấy mục `'Timeout'` còn sót.
- *Hỏi dồn:* "Thêm `clearTimeout` là xong?" → Chỉ dọn timer, request vẫn chạy tới cùng; người dùng rời trang vẫn không có gì để hủy.

**Q2. Debounce có sửa được việc hiển thị kết quả cũ không?**
Không. Người dùng dừng lâu hơn khoảng chờ rồi gõ tiếp thì vẫn có hai request cùng bay, thứ tự response vẫn không đảm bảo. Cần abort request cũ (bỏ qua `AbortError`) và `signal.throwIfAborted()` sau mọi `await` không nhận signal trước khi render. Trong `catch`, kiểm `signal.aborted` trước khi hiện lỗi, để lỗi thật của request đã bị thay thế không hiện ra.
- *Hỏi dồn:* "Khi nào không nên abort?" → Khi cache kết quả theo từ khóa để xóa ngược thấy ngay: để request cũ chạy hết và ghi cache, dùng đánh số để chặn hiển thị.

**Q3. Phân biệt timeout với người dùng hủy qua nhiều tầng thế nào?**
Đọc `reason` của signal gộp: `TimeoutError` hay `AbortError`. Một khi đã bị hủy, signal giữ nguyên lý do đầu tiên. Lỗi mạng không làm signal aborted nên đi nhánh "lỗi khác".
- *Hỏi dồn:* "Mỗi lần thử 3 giây nhưng cả hàm tối đa 8 giây?" → Lồng hai tầng: `tong = any([signal, timeout(8000)])`, mỗi lần thử `any([tong, timeout(3000)])`; khi lỗi kiểm `tong.aborted` trước: đúng thì bỏ cuộc, sai thì thử lại.

**Q4. `AbortSignal.timeout` có rò gì không?**
Không hủy được timer của nó: xong việc sớm hay hủy signal khác đã gộp đều không hủy timeout, và signal có listener `abort` được giữ sống tới khi hết giờ. Timer tính theo thời gian "hoạt động", tạm dừng trong bfcache. Cần hủy timer chắc chắn thì dùng `AbortController` + `setTimeout`/`clearTimeout` (MDN gợi ý), tự gán lý do `TimeoutError`.
- *Hỏi dồn:* "Tự `addEventListener('abort')` lên signal trang mỗi lần gọi?" → Listener tích lại trên signal sống lâu (repro: 20 lần gọi để lại 20 listener). Gỡ trong `finally`, hoặc dùng `AbortSignal.any`, hoặc `events.addAbortListener()` của Node.

### Bẫy và đánh đổi

- Bẫy: `.catch(() => null)` cho mọi promise trong `Promise.all` hoặc đổi tất cả sang `allSettled`: nuốt luôn lỗi của API bắt buộc.
- Bẫy: `Promise.race([request, pageLeavePromise])` lặp lại với một promise sống lâu: handler tích lại trên promise đó (MDN cảnh báo).
- Bẫy: một `AbortController` tạo một lần cho effect React: dev mode mount lại ngay, lần thứ hai mọi request reject `AbortError`.
- Giới hạn đồng thời đổi tải backend lấy tổng thời gian tải; chọn mức bằng cách thử vài mức và đo, đừng chép hằng số. Chia lô 4 rồi `Promise.all` từng lô tệ hơn hàng đợi kiểu `p-limit`.
- Retry chỉ cho lỗi tạm thời (timeout, 503, 429), vài lần, backoff tăng dần kèm jitter, theo `Retry-After` nếu có, vẫn mang signal của trang.
- Với thao tác có tác dụng phụ (thanh toán), "đã hủy ở client" không có nghĩa "chưa xảy ra ở server". Hạn chót theo giờ thực để server kiểm.

### Đọc sâu

- [MDN: AbortSignal.any()](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/any_static)
- [MDN: AbortSignal.timeout()](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/timeout_static)
- [MDN: Promise.allSettled()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled)

---

## 5. Closure và rò rỉ bộ nhớ

*Chủ đề bản đồ: js-11, js-12, js-13, js-14.*

### Cốt lõi

**GC** (garbage collection, thu gom rác) chỉ giải phóng object **không còn với tới được từ gốc**. "Rò rỉ" trong JavaScript gần như luôn là: còn một đường tham chiếu mạnh mà bạn quên. Ba nguồn kinh điển:

1. **Listener, timer, socket không được dọn**: listener trên `window`, callback `setInterval`, listener `message` của WebSocket giữ closure, closure giữ DOM và dữ liệu. `el.remove()` chỉ cắt đường từ cây DOM; node đã gỡ mà JavaScript còn trỏ tới là **detached DOM node**, nguyên nhân rò phổ biến theo Chrome DevTools. Giữ một `<li>` là giữ cả cây, vì mỗi node giữ `parentNode`.
2. **Closure dùng chung Context** (chi tiết cấp phát của V8): các closure tạo trong cùng một phạm vi trỏ tới **cùng một Context**, chứa mọi biến mà *bất kỳ* closure nào trong đó dùng. Một callback nhỏ sống lâu giữ luôn mảng lớn mà chỉ closure anh em đọc. DevTools có bộ lọc riêng "Objects retained by contexts". `bind` hay bọc thêm hàm lồng không chữa được, vì hàm đích vẫn trỏ Context cũ.
3. **Cache không trần ở cấp module** (thường gặp ở server Node): `Map` key theo URL có query string (`utm_id`...) phình mãi. TTL đơn thuần không đặt trần nếu mục hết hạn chỉ bị xóa khi có người đọc lại đúng key.

Cách nghĩ senior: **thiết kế vòng đời có hủy** (một `AbortController` cho mỗi instance, `{ signal }` cho mọi listener, nối `clearInterval`/`socket.close()`/`observer.disconnect()` vào sự kiện `abort`), và **đo bằng so sánh snapshot** chứ không nhìn một con số.

### Sơ đồ

Chuỗi retainer điển hình của một panel đã đóng:

```mermaid
flowchart LR
  W["window (gốc)"] --> LS["Danh sách listener resize"]
  LS --> CL["Closure onResize"]
  CL --> CX["system / Context"]
  CX --> EL["Biến el"]
  EL --> D["details đã gỡ: detached"]
  D --> LI["50 li con, cùng bị giữ"]
  MAP["Map cấp module theo id panel"] -.-> D
  SEL["Biến 'dòng vừa chọn'"] -.-> LI
```

Vòng đời widget có hủy:

```mermaid
stateDiagram-v2
  [*] --> TaoMoi: createWidget
  TaoMoi --> DangChay: addEventListener với signal, setInterval, WebSocket
  DangChay --> DangHuy: destroy gọi controller.abort()
  DangHuy --> DaDon: listener tự gỡ, sự kiện abort gọi clearInterval và socket.close
  DaDon --> [*]: GC thu hồi widget
  DangChay --> RoRi: đổi route mà không destroy
  RoRi --> RoRi: mỗi lần đổi route thêm 1 bộ listener, interval, socket
```

### Tình huống thực chiến

**Dashboard mở cả ngày, mỗi lần mở/đóng panel heap tăng (js-11, js-13).**

1. **Đo xu hướng:** Performance monitor (JS heap, DOM nodes, JS event listeners) khi đi lại giữa route; hoặc Performance panel bật Memory, bấm Collect garbage ở đầu và cuối bản ghi. Trong Console, `getEventListeners(window).scroll.length` tăng một sau mỗi lần vào route là dấu hiệu rõ nhất.
2. **Biến lỗi thành thao tác lặp:** mở/đóng một lần (khởi tạo lười), chụp heap snapshot A, mở/đóng **20** lần, chụp B, Comparison view. Rò thật cho số object dư là bội của N. Xóa console trước khi chụp, vì DevTools console cũng giữ object.
3. **Khoanh vùng:** gõ `Detached` vào Class filter hoặc dùng profile Detached elements; chọn node, đọc **Retainers**, dùng "Ignore this retainer" để xem còn ai giữ. Đặt tên hàm (`function onResize`) cho dễ đọc. Bộ lọc Detached trống mà heap vẫn tăng: dùng Allocations on timeline và Allocation sampling.
4. **Sửa:**

```js
export function createTicker(el, wsUrl, apiUrl) {
  const controller = new AbortController();      // mỗi instance một controller riêng
  const { signal } = controller;
  window.addEventListener('scroll', onScroll, { signal, passive: true });
  const timer = setInterval(refresh, 5000);
  const socket = new WebSocket(wsUrl);
  socket.addEventListener('message', (e) => render(el, e.data), { signal });
  signal.addEventListener('abort', () => { clearInterval(timer); socket.close(); }, { once: true });
  async function refresh() {
    try {
      const data = await (await fetch(apiUrl, { signal })).json();
      if (!signal.aborted) render(el, data);
    } catch (err) { if (err.name !== 'AbortError') throw err; }
  }
  function onScroll() { /* đọc el */ }
  return { destroy: () => controller.abort() };
}
```

5. **Kiểm lại:** repro trong bài đã kiểm: 20 lần đổi route không hủy để lại 20 listener mỗi loại, 20 interval, 20 socket và 0/19 widget cũ được thu hồi; có thiết kế trên thì còn đúng 1 bộ và 19/19 được thu hồi. Biến thành test: tạo/hủy N lần, đếm listener, timer, socket, và `WeakRef` tới widget cũ phải `deref()` ra `undefined` sau GC (chờ qua một macrotask rồi mới `gc()`).

**Server SSR bị OOM sau vài ngày (js-14).** Xuất `heapUsed` và `cache.size` ra metrics: tăng cùng nhịp là nghi phạm rõ. Chụp heap snapshot trên production **có giá**: chặn event loop suốt lúc chụp và cần bộ nhớ khoảng gấp đôi heap, nên rút một instance khỏi load balancer (hoặc canary) và chụp **sớm**. Cách lấy: `--heapsnapshot-signal=SIGUSR2`, hoặc `v8.writeHeapSnapshot()` qua endpoint nội bộ. So A/B trong Comparison, Retainers dẫn tới `Map` cấp module. Sửa: không cache HTML đã cá nhân hóa (lỗi lộ dữ liệu giữa request, Vue gọi là cross-request state pollution), chuẩn hóa key (`URLSearchParams.sort()`, bỏ `utm_*`), LRU có `max`.

### Câu hỏi hay gặp

**Q1. Một closure không hề đọc mảng lớn có giữ được mảng đó không?**
Có, trong V8: các closure cùng phạm vi dùng chung Context. Callback sống lâu giữ Context, Context giữ biến mà closure anh em dùng. Nếu mảng chỉ dùng trong thân hàm (không closure nào dùng) thì nó không vào Context và được thu gom. Sửa: tạo callback sống lâu trong hàm không chứa dữ liệu lớn, gán `null` sau khi dùng, hoặc hủy đăng ký.
- *Hỏi dồn:* "Trong React, `useCallback` có cứu không?" → Không: hàm được cache vẫn trỏ Context của lần render tạo ra nó. Trả cleanup để hủy đăng ký. `eval` trực tiếp hay `with` còn đẩy mọi biến vào Context.

**Q2. `abort()` có dừng `setInterval` hay đóng WebSocket không?**
Không. Tùy chọn `signal` chỉ gỡ listener. Phải nghe sự kiện `abort` của signal rồi gọi `clearInterval`, `socket.close()`, `ResizeObserver.disconnect()`, `cancelAnimationFrame()`. Chuẩn WebSocket cấm GC một socket OPEN còn listener `message`/`error`/`close`, nên socket bị bỏ quên vừa giữ kết nối vừa giữ closure.
- *Hỏi dồn:* "Dùng chung một controller cấp module cho mọi widget?" → Sau lần abort đầu, `addEventListener` với signal đã hủy bị bỏ qua im lặng: widget mới không nhận sự kiện nào.

**Q3. Shallow size và retained size khác gì? Vì sao `Map` nhỏ mà là thủ phạm?**
Shallow là bộ nhớ object tự giữ; retained là bộ nhớ giải phóng được nếu xóa object cùng những object chỉ nó giữ (nó là **dominator** của chúng). `Map` tự nhỏ nhưng giữ hàng nghìn chuỗi HTML. Khi dữ liệu bị giữ qua hai đường, retained size của từng đường nhỏ hơn mức rò thật; lấy mức tăng từ Comparison và gỡ cả hai đường.
- *Hỏi dồn:* "`rss` tăng mà `heapUsed` đi ngang?" → Rò ngoài heap V8 (`external`, `arrayBuffers`), heap snapshot sẽ không thấy.

**Q4. Có nên tăng `--max-old-space-size`?**
Với rò không giới hạn, chỉ dời ngày crash; gần giới hạn V8 tốn nhiều thời gian hơn cho GC nên những ngày cuối còn chậm. `--heapsnapshot-near-heap-limit` ghi snapshot khi gần chạm giới hạn, nhưng tốn thời gian, bộ nhớ, và process vẫn có thể bị giết.
- *Hỏi dồn:* "Đổi sang `WeakMap`?" → Key là chuỗi URL nên không dùng được; bọc vào object thì mỗi request một object, cache không bao giờ trúng.

### Bẫy và đánh đổi

- Bẫy: "đã có `removeEventListener`" nhưng truyền một hàm `bind` mới; "đã `remove()` khỏi DOM là xong"; xóa mọi thứ có chữ Detached (cache có giới hạn cũng giữ DOM đã tách nhưng không tăng: phân biệt bằng ba snapshot).
- Bẫy: bọc dữ liệu lớn trong `WeakRef` "cho chắc": không cắt đường giữ thật, lại thêm trường hợp dữ liệu biến mất.
- Một controller mỗi instance không hủy riêng được một listener; cần vậy thì vẫn giữ tham chiếu.
- Đóng socket khi rời route nghĩa là quay lại phải kết nối lại; chuyển qua lại liên tục thì kết nối dùng chung cấp app + đăng ký theo widget có thể hợp hơn.
- Tách phạm vi closure làm code rời hơn; chỉ đáng khi callback buộc phải sống lâu và giữ dữ liệu lớn.
- Cache trong process nhân theo số instance và mất khi deploy; tỉ lệ trúng thấp thì cache ở CDN hoặc tầng dữ liệu rẻ hơn. LRU theo số entry không bảo đảm số byte (`lru-cache` có `maxSize`).

### Đọc sâu

- [Chrome DevTools: Fix memory problems](https://developer.chrome.com/docs/devtools/memory-problems)
- [Chrome DevTools: Heap snapshots](https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots)
- [Node.js: Using heap snapshot](https://nodejs.org/en/learn/diagnostics/memory/using-heap-snapshot)

---

## 6. GC, WeakMap, WeakRef và đo bộ nhớ production

*Chủ đề bản đồ: js-15, js-16, js-17.*

### Cốt lõi

`WeakMap` giữ key **yếu**: là key trong `WeakMap` không ngăn object bị thu gom, và entry là **ephemeron** (key quyết định value sống hay không; value trỏ ngược key cũng không tạo vòng giữ). Cái giá: không có `size`, `keys()`, `clear()`, iterator, vì danh sách đó sẽ phụ thuộc lúc GC chạy; key phải là object hoặc symbol chưa đăng ký ([MDN WeakMap](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/WeakMap)). Và `WeakMap` chỉ gỡ **một** đường giữ: phần tử còn bị listener trên `window` giữ thì entry vẫn sống.

`WeakRef` và `FinalizationRegistry` **không phải công cụ giải phóng tài nguyên**. Callback dọn dẹp không bao giờ chạy đồng bộ, có thể chạy muộn hoặc không chạy (đặc biệt khi đóng tab), và engine hợp chuẩn không bắt buộc phải gọi ([MDN FinalizationRegistry](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/FinalizationRegistry)). `WeakRef` có thể không bao giờ trả `undefined`. Cache `Map` bọc giá trị bằng `WeakRef` vẫn rò các entry rỗng. Đóng kết nối, `bitmap.close()`, giới hạn bộ nhớ phải làm **tường minh**: LRU theo ngân sách byte, đẩy ra là đóng ngay.

Đo bộ nhớ ngoài production: `performance.measureUserAgentSpecificMemory()` ước lượng bộ nhớ cả trang (gồm iframe, worker cùng tiến trình), nhưng còn experimental, chỉ có trên Chromium, đòi secure context và **cross-origin isolation** (COOP `same-origin` + COEP `require-corp` hoặc `credentialless`), và con số không so được giữa trình duyệt hay giữa phiên bản ([web.dev](https://web.dev/articles/monitor-total-page-memory-usage)). `performance.memory` là API cũ, không chuẩn, chỉ có trên Chromium và có thể đo thừa hoặc thiếu.

### Sơ đồ

Chọn cấu trúc cho dữ liệu gắn với object:

```mermaid
flowchart TD
  S["Cần gắn dữ liệu hoặc cache"] --> K{"Key là object có vòng đời riêng?"}
  K -->|"Không: chuỗi URL, id"| LRU["Map + LRU có trần (max hoặc ngân sách byte)"]
  K -->|"Có: phần tử DOM"| V{"Vòng đời rõ: cleanup, disconnectedCallback?"}
  V -->|"Có"| DES["Map + destroy tường minh: đếm được, giải phóng tất định"]
  V -->|"Không"| WM["WeakMap làm lưới an toàn"]
  WM --> CHK["Vẫn phải gỡ listener và tài nguyên ngoài heap, đo lại bằng snapshot"]
  LRU --> TR["Tài nguyên ngoài (bitmap, kết nối): close khi bị đẩy ra"]
  X["FinalizationRegistry"] -.->|"chỉ để ghi log rò rỉ"| TR
```

Đo bộ nhớ production như một thí nghiệm:

```mermaid
sequenceDiagram
  participant P as Trang (cross-origin isolated)
  participant B as Trình duyệt
  participant S as Server phân tích
  P->>B: measureUserAgentSpecificMemory() theo lịch ngẫu nhiên kiểu Poisson
  B-->>P: resolve sau lần GC kế tiếp, bytes và breakdown
  P->>S: sendBeacon kèm bản app, bản trình duyệt, tuổi phiên
  Note over S: So canary với đối chứng chạy cùng lúc, cùng bản trình duyệt
  Note over S: So độ dốc theo tuổi phiên, không so trung bình gộp
  B-->>S: crash report reason oom qua Reporting-Endpoints
```

### Tình huống thực chiến

**Thư viện tooltip lưu metadata theo phần tử trong `Map`, SPA phình dần (js-15).**
1. **Đo:** Performance có Memory, ép GC đầu và cuối; heap cuối cao hơn mức sau lần ép đầu là dấu hiệu.
2. **Khoanh vùng:** snapshot trước/sau chuyển trang nhiều lần, lọc Detached, Retainers đi qua entry của `Map meta`.
3. **Sửa:** `Map` → `WeakMap` **và** gỡ listener `scroll` trên `window` bằng signal theo trang. Repro trong bài đã kiểm: 5 lần chuyển trang × 200 nút, `Map` còn 1 000 metadata sống sau full GC, `WeakMap` còn 200; nhưng `WeakMap` mà listener vẫn giữ phần tử thì vẫn 1 000.
4. **Kiểm lại + chống tái phát:** profile Detached elements không còn `button` của thư viện; test Node dùng `v8.queryObjects(TooltipMeta)` (đếm sau full GC, có từ Node 22).

**Cache ảnh bằng `WeakRef`, đóng kết nối trong `FinalizationRegistry` (js-16).** Task Manager của Chrome (Shift+Esc) báo Memory footprint lớn trong khi cột JavaScript Memory nhỏ: phần phình nằm ngoài JS heap (bitmap đã giải mã), heap snapshot không đo được nó mà chỉ chỉ ra ai giữ. Repro Node: tiến trình thoát ngay sau `gc()` thì callback "đóng kết nối" chạy 0 lần; cache WeakRef trúng 10/10 trước GC và 0/10 sau. Sửa bằng LRU theo byte (ước lượng rộng × cao × 4) gọi `bitmap.close()` khi đẩy ra, `clear()` khi `visibilitychange` sang `hidden`.

```js
class CacheAnh {
  #map = new Map(); #tong = 0;
  constructor(nganSachByte) { this.nganSach = nganSachByte; }
  get(url) { const a = this.#map.get(url); if (a) { this.#map.delete(url); this.#map.set(url, a); } return a; }
  set(url, bm) {
    this.#xoa(url); this.#map.set(url, bm); this.#tong += bm.width * bm.height * 4;
    while (this.#tong > this.nganSach) this.#xoa(this.#map.keys().next().value);
  }
  #xoa(url) {
    const bm = this.#map.get(url); if (!bm) return;
    this.#map.delete(url); this.#tong -= bm.width * bm.height * 4;  // đọc kích thước trước close()
    bm.close();
  }
}
```

### Câu hỏi hay gặp

**Q1. Đổi `Map` sang `WeakMap` là hết rò?**
Chỉ gỡ đường giữ qua map. Còn đường mạnh nào khác (listener, biến cấp module) thì phần tử và entry vẫn sống. Luôn chụp lại snapshot sau khi sửa. Nếu thư viện dùng id chuỗi làm key, `WeakMap` ném `TypeError`.
- *Hỏi dồn:* "Vậy đếm tooltip đang sống thế nào?" → Không đếm được từ `WeakMap`; giữ bộ đếm tăng/giảm trong `attach`/`destroy`, hoặc dùng `Map` + dọn tường minh. `FinalizationRegistry` không hợp làm bộ đếm chính xác.

**Q2. Vì sao không đóng kết nối trong `FinalizationRegistry`?**
Không có thời điểm, có lúc chắc chắn không chạy (đóng tab, registry không còn được tham chiếu), số kênh mở do lịch GC quyết định. Đưa bitmap vào held value thì registry giữ mạnh nó, bitmap không bao giờ bị thu gom. Registry nếu dùng thì chỉ để **ghi log** đối tượng bị thu gom mà chưa đóng.
- *Hỏi dồn:* "Ép GC trong code?" → JavaScript không cho phép; Node chỉ có `gc()` khi bật `--expose-gc`, và kể cả khi đó callback vẫn không chạy đồng bộ.

**Q3. Đo bộ nhớ production để bắt bản phát hành làm tăng bộ nhớ thế nào?**
`measureUserAgentSpecificMemory()` trên trang cross-origin isolated, lấy mẫu theo khoảng ngẫu nhiên (web.dev khuyên Poisson, trung bình 5 phút) vì lấy mẫu đều bỏ lỡ đỉnh; gửi bằng `sendBeacon` kèm bản app, bản trình duyệt, tuổi phiên. Phân tích: canary so với nhóm đối chứng chạy cùng lúc, cùng bản trình duyệt, theo **độ dốc bộ nhớ theo tuổi phiên**. Repro mô phỏng cho thấy trung bình gộp có thể cho kết luận ngược chiều vì phiên của bản mới còn trẻ.
- *Hỏi dồn:* "Bật COOP/COEP có giá gì?" → Ảnh/iframe khác origin thiếu CORP hoặc CORS bị chặn (với `require-corp`); popup khác origin mất `window.opener` (gãy OAuth). Bật bản `-Report-Only` trước. `credentialless` dễ hơn nhưng bỏ cookie ở request no-cors. Trên Chrome 137+ có `Document-Isolation-Policy` để cách ly theo từng tài liệu.

**Q4. Viết test chống tái phát rò bộ nhớ thế nào?**
Node: `node --expose-gc`, tạo `WeakRef` tới object, **nhường event loop** (object vừa tạo `WeakRef` hay vừa `deref()` không bị thu gom tới hết job hiện tại), gọi `gc()`, kiểm `deref() === undefined`; hoặc `v8.queryObjects(Ctor)`.
- *Hỏi dồn:* "Tab đã chết vì OOM thì mẫu cuối không gửi được?" → Thu crash report qua Reporting API (`Reporting-Endpoints`), bản nháp đặc tả có `reason: "oom"`; ghép tỉ lệ crash OOM với độ dốc bộ nhớ theo bản app.

### Bẫy và đánh đổi

- Bẫy: `cache.delete(url)` trong callback dọn dẹp: chạy muộn, có thể xóa nhầm mục mới nạp lại cùng `url`.
- Bẫy: `setInterval` đọc `performance.memory.usedJSHeapSize`, lấy trung bình, so với tuần trước: API không chuẩn, khoảng đều bỏ lỡ đỉnh, trung bình bị tuổi phiên làm nhiễu, tuần trước khác bản trình duyệt.
- Bẫy: bật COOP + COEP `require-corp` toàn site trong một lần deploy.
- WeakRef/FinalizationRegistry chỉ hợp khi dùng dè dặt: cache mà trượt chỉ tốn tính lại, hoặc ghi log rò rỉ.
- Giải phóng tường minh đòi quy tắc sở hữu: bitmap đã `close()` có `width/height` bằng 0, `drawImage()` với nó ném `InvalidStateError`.
- `using` (Explicit Resource Management) giải phóng khi thoát khối, không hợp cho mục cache sống lâu, và chưa có trong ấn bản ECMAScript đã phát hành.
- Số liệu `measureUserAgentSpecificMemory()` chỉ đại diện người dùng Chromium trên trang đã cách ly; trang thanh toán, đăng nhập không cách ly có thể là điểm mù.

### Đọc sâu

- [MDN: WeakMap](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/WeakMap)
- [MDN: WeakRef (mục Avoid where possible)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/WeakRef)
- [web.dev: Monitor total page memory usage](https://web.dev/articles/monitor-total-page-memory-usage)

---

## 7. Xử lý lỗi: unhandled rejection, lỗi client, bọc lỗi

*Chủ đề bản đồ: js-18, js-19, js-20.*

### Cốt lõi

**Node:** từ v15.0.0, chế độ mặc định của `--unhandled-rejections` là `throw`: không có hook thì rejection không ai bắt thành uncaught exception, Node in stack và **thoát mã 1** ([Node CLI](https://nodejs.org/api/cli.html)). Gốc rễ là **floating promise** (promise trôi nổi: gọi hàm async mà không `await`, không `.catch`). Stack trace async của V8 chỉ dựng lại qua các điểm `await`, `Promise.all()`, `Promise.any()`, nên stack không chỉ ra nơi gọi; tìm bằng lint `@typescript-eslint/no-floating-promises` và `no-misused-promises`. Lưới toàn cục chỉ để **ghi log rồi tắt có kiểm soát**: sau uncaught exception, trạng thái ứng dụng không xác định.

**Trình duyệt:** sự kiện `error` của `window` chỉ cho lỗi ném **đồng bộ**; promise bị reject không handler phát `unhandledrejection` ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/unhandledrejection_event)). Script khác origin tải không qua CORS bị "ẩn lỗi" (**muted error**): `Script error.`, `filename` rỗng, `lineno` 0, `error` là `null`, và promise reject từ script đó **không** phát `unhandledrejection`. Sửa bằng `crossorigin="anonymous"` + header `Access-Control-Allow-Origin` ở CDN (triển khai header trước). Lỗi tải tài nguyên (ảnh 404) không nổi bọt, chỉ bắt được ở pha capture.

**Bọc lỗi:** `throw new Error('msg', { cause: err })` giữ nguyên lỗi gốc (stack, kiểu, `status`). `JSON.stringify(err)` ra `{}` vì `message`, `stack`, `cause` không enumerable và `name` nằm ở prototype. `structuredClone` giữ được Error nhưng chỉ bắt buộc giữ `name` (trong danh sách lỗi chuẩn) và `message`: lớp con mất class và thuộc tính riêng.

### Sơ đồ

Lỗi đi đường nào:

```mermaid
flowchart TD
  E["Lỗi xảy ra"] --> T{"Loại"}
  T -->|"throw đồng bộ, script cùng origin hoặc có CORS"| ER["window error: message, filename, stack"]
  T -->|"async không ai bắt"| UR["window unhandledrejection: event.reason"]
  T -->|"script khác origin không CORS"| MU["Script error. (muted), async: không sự kiện nào"]
  T -->|"ảnh, script tải hỏng"| RL["error trên phần tử, không nổi bọt: bắt ở capture"]
  T -->|"import() chunk 404"| IM["Promise reject TypeError: chỉ thấy qua unhandledrejection"]
  MU --> FIX["crossorigin anonymous + Access-Control-Allow-Origin + Vary: Origin"]
```

Tắt có kiểm soát trên Node:

```mermaid
sequenceDiagram
  participant H as Route handler
  participant P as Promise trôi nổi
  participant N as process
  participant S as HTTP server
  participant O as Orchestrator
  H->>P: ghiAudit() không await
  H-->>S: 202 trả về
  P--xN: reject, không handler
  N->>N: unhandledRejection: log đủ reason, exitCode = 1
  N->>S: server.close(), request đang chạy được làm xong
  N->>N: timer buộc thoát có unref()
  N-->>O: thoát mã 1
  O->>O: khởi động lại, health check chặn traffic
```

### Tình huống thực chiến

**Nâng Node, server thỉnh thoảng tự thoát (js-18).**
1. **Đo:** log orchestrator có mã thoát 1 kèm stack ngay trước. Xác nhận là thay đổi mặc định của runtime.
2. **Khoanh vùng:** bật `no-floating-promises` + `no-misused-promises` (callback `setInterval`, listener emitter, prop `onClick` nhận hàm trả Promise). Express 5 chuyển promise bị reject *được handler trả về* cho error middleware; handler không trả promise ra thì Express không biết.
3. **Sửa:** cần kết quả thì `await` trong `try/catch`; chạy nền có chủ đích thì `.catch(log)` ngay tại chỗ; lưới toàn cục: log, `process.exitCode = 1`, `server.close()`, timer buộc thoát `unref()`. Không tự khởi động lại trong process.
4. **Kiểm lại:** test khẳng định mã thoát, request đang chạy hoàn tất; CI chặn `no-floating-promises` ở mức `error`; số dòng log của handler toàn cục về 0.

**Gửi lỗi lên server chỉ nhận `{}` (js-20):**

```js
function serializeError(value, depth = 0, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return '[Circular]';
  if (depth > 5) return '[Too deep]';
  seen.add(value);
  const out = value instanceof Error ? { name: value.name, message: value.message, stack: value.stack } : {};
  for (const k of Object.keys(value)) if (k !== 'cause' && k !== 'errors') out[k] = serializeError(value[k], depth + 1, seen);
  if ('cause' in value) out.cause = serializeError(value.cause, depth + 1, seen);
  if (Array.isArray(value.errors)) out.errors = value.errors.map((e) => serializeError(e, depth + 1, seen));
  seen.delete(value);
  return out;
}
```
Kiểm bằng tab Payload của request `/log`. Lọc khóa nhạy cảm (token, thân request) trong `cause` trước khi gửi.

### Câu hỏi hay gặp

**Q1. Đoán kết quả (đã chạy bằng Node 22.15.1):**

```js
process.on('unhandledRejection', (r) => console.log('unhandledRejection:', r.message));
async function boom() { throw new Error('boom'); }
try { boom(); } catch { console.log('caught sync'); }
(async () => { try { await boom(); } catch { console.log('caught with await'); } })();
```
In `caught with await` rồi `unhandledRejection: boom`. `try/catch` không `await` kết thúc trước khi promise reject. `void boom()` cũng chỉ làm lint im, rejection vẫn unhandled.
- *Hỏi dồn:* "Gắn `.catch` trễ một chút có sao?" → Node phát `unhandledRejection` nếu không có handler trong vòng một lượt event loop. Đã chạy thử: `Promise.reject()` rồi gắn `.catch` trong `setTimeout(0)` thì process chết mã 1 trước khi `.catch` chạy; gắn trong một microtask thì không sao.

**Q2. Thêm `process.on('unhandledRejection', log)` rồi để process chạy tiếp được không?**
Server hết chết nhưng đang ở trạng thái không xác định: repro trong bài đã kiểm có cờ `dangGhiAudit` kẹt ở `true` mãi. Với khóa, pool kết nối, transaction thì là treo hoặc sai dữ liệu. `--unhandled-rejections=warn` còn tệ hơn: thoát mã 0. Đúng: log, tắt êm, để process manager khởi động lại (cần nhiều instance).
- *Hỏi dồn:* "Gọi `process.exit(1)` ngay trong handler?" → Thoát ngay cả khi stdout/stderr chưa ghi xong, mất log và cắt request. Đặt `exitCode` và để process tự thoát. Chỉ muốn ghi log mà không đổi hành vi chết: `uncaughtExceptionMonitor`.

**Q3. Dashboard chỉ thấy `Script error.` từ script CDN. Sửa thế nào, theo thứ tự nào?**
CDN trả `Access-Control-Allow-Origin` trước (kèm `Vary: Origin` nếu trả origin cụ thể), rồi mới thêm `crossorigin="anonymous"`. Có thuộc tính mà thiếu header thì là lỗi CORS: script **không chạy** và không có `ErrorEvent` nào. Kiểm tab Network: request phải mang `Sec-Fetch-Mode: cors`.
- *Hỏi dồn:* "Đã thêm header mà vài vùng vẫn hỏng?" → Cache CDN trả bản response `no-cors` cũ thiếu header CORS cho request `cors`; cần `Vary: Origin` hoặc purge. Header `Age` cho biết response nằm trong cache bao lâu. `<script type="module">` khác origin luôn cần CORS.

**Q4. Bọc lỗi qua nhiều tầng mà không mất gốc?**
`new Error('Không tải được đơn hàng', { cause: err })`. Nối chuỗi `'...: ' + err.message` vẫn tạo lỗi mới, mất stack, kiểu và `status`. Nhiều lỗi thì `AggregateError` (chính là thứ `Promise.any` reject khi mọi promise reject; thứ tự `errors` theo thứ tự đầu vào). Lưu ý `fetch` không reject với 404/5xx: tầng API phải tự kiểm `response.ok` và ném `HttpError`.
- *Hỏi dồn:* "Gửi lỗi từ Worker về bằng `postMessage(err)`?" → Đã chạy thử `structuredClone(new HttpError('x', 503))`: ra `Error`, `status` mất, không còn `instanceof HttpError`. Gửi `serializeError(err)` rồi dựng lại.

### Bẫy và đánh đổi

- Bẫy: `JSON.stringify(err, Object.getOwnPropertyNames(err))`: chỉ tầng trên cùng, mất `name`, `cause` object thường thành `{}`, gặp vòng thì ném ngay trong hàm báo lỗi.
- Bẫy: lọc bỏ hết `Script error.` khỏi dashboard: mất tín hiệu có script đang lỗi.
- Bẫy: thêm `toJSON` vào `Error.prototype`: sửa built-in dùng chung; đặt trên lớp lỗi riêng của app.
- `--unhandled-rejections=strict` chắc chắn chết kể cả khi thư viện gắn hook; đổi lại muốn tắt êm phải làm trong `uncaughtException`.
- Lint có kiểu chậm hơn lint thường và khó bật trên codebase cũ; dọn dần theo thư mục.
- Error Boundary của React không bắt lỗi trong event handler và code async: xử lý ở handler, báo bằng `reportError()` để tới cùng listener `error`.
- `unhandledrejection` ồn nếu không đối trừ bằng `rejectionhandled`; `preventDefault()` giấu lỗi khỏi console, chỉ gọi khi đã gửi lỗi đi được.
- Stack V8 mặc định 10 khung (`Error.stackTraceLimit`); bundle minify cần source map, giữ `.map` ở phía mình chứ không công khai trên CDN.

### Đọc sâu

- [Node.js CLI: --unhandled-rejections](https://nodejs.org/api/cli.html)
- [MDN: Window unhandledrejection event](https://developer.mozilla.org/en-US/docs/Web/API/Window/unhandledrejection_event)
- [MDN: Error cause](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Error/cause)

---

## 8. Module ESM: dual package, tree shaking, chunk lỗi, import vòng

*Chủ đề bản đồ: js-21, js-22, js-23, js-24. Phần này chỉ dựa trên tình huống và lý do của bản đồ, cộng nguồn chính thức và repro tự chạy, không dùng bản nháp chưa kiểm.*

### Cốt lõi

**ESM** (ECMAScript modules) có cấu trúc **tĩnh**: `import`/`export` nằm ở cấp cao nhất, công cụ biết trước module nào dùng export nào. Đây là nền của **tree shaking** (loại bỏ export không dùng), vốn "dựa vào cấu trúc tĩnh của cú pháp module ES2015" theo tài liệu webpack. Tree shaking bị chặn khi: code bị biên dịch sang CommonJS (`@babel/preset-env` mặc định làm vậy), module có **side effect** khi đánh giá, hoặc **barrel file** (`index.ts` re-export tất cả) kéo cả cây vào vì bundler không chắc các module kia vô hại. `"sideEffects": false` trong `package.json` báo cho bundler rằng có thể bỏ qua đánh giá module nếu không dùng export nào của nó; file CSS import chỉ để lấy side effect phải nằm trong danh sách mảng, nếu không sẽ bị rơi mất ở production ([webpack tree shaking](https://webpack.js.org/guides/tree-shaking/)).

**Dual package hazard** (nguy cơ gói kép): một package phát hành cả ESM và CommonJS qua điều kiện `exports` `"import"`/`"require"` có thể bị nạp **hai bản** trong cùng ứng dụng: một nhánh `import`, một nhánh `require`. Hai bản là hai lớp `LibError` khác nhau và hai store singleton khác nhau. Ở Node hiện hành, `require()` một module ESM đã không còn sau cờ từ v22.12.0/v20.19.0 và hết experimental từ v25.4.0; nó trả về **module namespace object**, và ném `ERR_REQUIRE_ASYNC_MODULE` nếu đồ thị module có top-level `await` ([Node modules](https://nodejs.org/api/modules.html)). Điều này mở đường cho "chỉ phát hành ESM".

**Import vòng**: ESM liên kết binding trước rồi mới đánh giá theo thứ tự duyệt sâu. Khi có vòng, module được vào trước có thể chưa đánh giá xong, nên binding nó export vẫn trong **TDZ** (temporal dead zone, vùng chưa khởi tạo) và truy cập sẽ ném `ReferenceError` ([MDN import](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/import)). Thứ tự đánh giá phụ thuộc **điểm vào**, nên lỗi chỉ hiện ở một route.

**Chunk lỗi sau deploy**: tab cũ vẫn giữ HTML/manifest cũ, bấm sang trang lazy-load thì `import()` xin chunk đã bị xóa. Vite nói thẳng nguyên nhân: dịch vụ hosting có thể xóa asset của bản deploy trước ([Vite build](https://vite.dev/guide/build)).

### Sơ đồ

Dual package hazard:

```mermaid
flowchart LR
  APP["Ứng dụng"] -->|"import"| ESM["lib/index.mjs: LibError A, store A"]
  DEP["Dependency CJS"] -->|"require"| CJS["lib/index.cjs: LibError B, store B"]
  CJS --> ERR["throw new LibError B"]
  ERR --> CHK{"err instanceof LibError A?"}
  CHK -->|"false"| BUG["Nhánh xử lý lỗi bị bỏ qua, store khởi tạo 2 lần"]
```

Import vòng qua barrel, phụ thuộc điểm vào:

```mermaid
sequenceDiagram
  participant E as entry import a.mjs
  participant A as a.mjs
  participant I as index.mjs (barrel)
  participant B as b.mjs
  E->>A: nạp a.mjs
  A->>I: a import B từ index
  I->>A: index re-export A, a đang dở nên bỏ qua
  I->>B: index re-export B
  B->>I: b import A từ index
  Note over B: B extends A chạy ngay khi đánh giá b
  B--xB: ReferenceError, chưa khởi tạo A
  Note over E,B: Vào từ b.mjs hay index.mjs thì chạy bình thường
```

Xử lý chunk lỗi sau deploy:

```mermaid
stateDiagram-v2
  [*] --> TaiChunk: import() lazy route
  TaiChunk --> ThanhCong: chunk còn
  TaiChunk --> Loi: 404 vì asset cũ đã xóa
  Loi --> KiemCo: bắt lỗi (vite preloadError hoặc try catch quanh import)
  KiemCo --> Reload: chưa reload trong phiên này, đặt cờ rồi reload
  KiemCo --> BaoLoi: đã reload rồi, hiện thông báo phiên bản mới
  Reload --> [*]
  BaoLoi --> [*]
  ThanhCong --> [*]
```

### Tình huống thực chiến

**A. `instanceof` lớp lỗi của thư viện trả về `false` (js-21).** Tự dựng package có `exports: { import: './index.mjs', require: './index.cjs' }`, nạp bằng cả hai đường trong Node 22.15.1: log in `init esm` rồi `init cjs`, `instanceof` ra `false`, hai store khác nhau.
1. **Đo/khoanh vùng:** log khởi tạo ở cấp module của thư viện (in hai lần là dính); kiểm bundle analyzer xem có hai bản; tìm ai `require` thư viện.
2. **Sửa (chọn cách đóng gói):** chỉ phát hành ESM (Node hiện hành `require(esm)` được, trừ module có top-level `await`); hoặc giữ một bản thực thi duy nhất: bản CJS là nguồn, ESM chỉ là wrapper re-export từ nó (hoặc ngược lại), để chỉ có một trạng thái.
3. **Kiểm lại:** test nạp cả hai đường và khẳng định cùng một lớp, cùng một store. Không dựa vào `instanceof` qua ranh giới package; dùng `err.name`/`code` cho kiểm tra lỗi.

**B. Bundle phình vì barrel file (js-22).**
1. **Đo:** bundle analyzer trước khi sửa, ghi kích thước của thư viện.
2. **Khoanh vùng:** thư viện có bản ESM không, có `sideEffects` không, có bị Babel biên dịch sang CJS không, barrel có module nào chạy code khi import không.
3. **Sửa:** import trực tiếp từ đường dẫn con; khai báo `"sideEffects"` chính xác (mảng nếu có CSS hoặc polyfill); đánh dấu lời gọi thuần bằng `/*#__PURE__*/` khi cần.
4. **Kiểm lại:** chạy lại analyzer ở build production (tree shaking của webpack thường chỉ kích hoạt đầy đủ ở production mode).

**C. Lỗi tải module động ngay sau deploy (js-23).** Vite phát sự kiện `vite:preloadError` khi tải dynamic import thất bại; `event.preventDefault()` chặn lỗi bị ném; ví dụ của Vite gọi `window.location.reload()`. Tài liệu Vite **không** bàn chuyện vòng reload, nên tự thêm cờ (ví dụ trong `sessionStorage`) để chỉ reload một lần; lần hai thì hiện thông báo. Vite cũng khuyên đặt `Cache-Control: no-cache` cho file HTML để người dùng không giữ tham chiếu tới asset cũ. Phía hạ tầng: giữ asset của vài bản deploy trước một thời gian. 💭

```js
window.addEventListener('vite:preloadError', (event) => {
  if (sessionStorage.getItem('reloaded-for-chunk')) return;   // đã thử: để lỗi đi tiếp tới Error Boundary
  sessionStorage.setItem('reloaded-for-chunk', '1');
  event.preventDefault();
  window.location.reload();
});
```

**D. `ReferenceError` chỉ ở một route (js-24).** Repro tự chạy: `a.mjs` import `B` từ `index.mjs`, `b.mjs` có `class B extends A` và import `A` từ `index.mjs`. Vào từ `a.mjs`: `ReferenceError: Cannot access 'A' before initialization`; vào từ `b.mjs` hoặc `index.mjs`: chạy bình thường. Phát hiện vòng bằng công cụ phân tích phụ thuộc (ví dụ rule `import/no-cycle` của eslint-plugin-import, rule bảo đảm không có đường phụ thuộc nào dẫn ngược về module đang xét) trong CI. Phá vòng: tách phần dùng chung ra module riêng, đảo hướng phụ thuộc, module nội bộ import trực tiếp nhau thay vì qua barrel, hoặc `import()` động ở chỗ chỉ cần lúc chạy.

### Câu hỏi hay gặp

**Q1. Vì sao CommonJS khó tree shake hơn ESM?**
`require` là lời gọi hàm lúc chạy, có thể nằm trong điều kiện, tên có thể tính động; `module.exports` có thể bị gán lại. ESM tĩnh nên bundler biết chính xác export nào được dùng. (Webpack 5.113+ có ngoại lệ cho module CJS chỉ gán giá trị thuần vào `exports`, nhưng đừng dựa vào nó làm chiến lược.)
- *Hỏi dồn:* "Đặt `sideEffects: false` cho cả package có rủi ro gì?" → Module import chỉ để lấy side effect (CSS, polyfill, đăng ký custom element) bị loại im lặng ở production. Dùng dạng mảng liệt kê các file đó.

**Q2. `require(esm)` đã ổn định, vậy còn cần dual package không?**
Với Node hiện hành, phát hành chỉ ESM thường đủ và xóa hẳn dual hazard. Giới hạn: module có top-level `await` (hoặc import module có nó) không `require` được, phải `import()`. `require` trả namespace object, export mặc định nằm ở `.default`, trừ khi module export tên `"module.exports"`.
- *Hỏi dồn:* "Người dùng còn chạy Node cũ thì sao?" → Phải giữ bản CJS cho họ; khi đó cho một bản là nguồn thật, bản kia chỉ bọc, để không có hai trạng thái.

**Q3. Live binding của ESM khác CommonJS ở đâu và liên quan gì tới import vòng?**
ESM import là **binding sống** trỏ tới biến của module export, không phải bản sao giá trị. Vì vậy trong vòng, binding tồn tại nhưng có thể chưa khởi tạo (TDZ) lúc module kia đọc nó ngay khi đánh giá. Đọc trong thân hàm gọi về sau thì thường ổn, vì lúc đó module đã đánh giá xong; đọc ở cấp module (như `extends A`) thì nổ.
- *Hỏi dồn:* "Đổi thứ tự import cho chạy được có ổn không?" → Không: thứ tự đánh giá phụ thuộc điểm vào, đổi route hay tách bundle là lỗi quay lại. Phá vòng thật.

**Q4. Sau deploy, tab cũ gặp lỗi tải chunk. Xử lý ở đâu?**
Ba lớp: hạ tầng (giữ asset cũ một thời gian, HTML `no-cache`), ứng dụng (bắt lỗi tải, reload có kiểm soát một lần, hoặc báo có phiên bản mới), giám sát (gắn nhãn riêng để không lẫn với lỗi thật). Lỗi `import()` bị reject đi đường lỗi async: chỉ `unhandledrejection` thấy, listener `error` ở `window` không thấy; với `React.lazy` thì lỗi tới Error Boundary gần nhất. 💭
- *Hỏi dồn:* "Gọi lại `import()` cùng URL có tải lại không?" → Trình duyệt hỗ trợ retriable module loading thì thử lại được sau lỗi mạng/HTTP; trình duyệt cũ cache lỗi trong module map nên phải reload. Chunk đã bị xóa thì thử lại vẫn 404.

### Bẫy và đánh đổi

- Bẫy: sửa `instanceof` bằng cách so `constructor.name`: che triệu chứng, vẫn còn hai store.
- Bẫy: reload vô điều kiện mỗi lần lỗi chunk: vòng reload nếu lỗi không phải do deploy (mạng hỏng, CDN lỗi).
- Bẫy: barrel file tiện cho import nhưng làm vòng phụ thuộc dễ xuất hiện và cản tree shaking; trong nội bộ package nên import trực tiếp.
- Chỉ phát hành ESM: đơn giản nhất, đổi lại bỏ rơi người dùng Node cũ và công cụ chỉ hiểu CJS.
- Giữ asset cũ: tốn dung lượng lưu trữ, cần chính sách dọn theo số bản deploy. 💭
- `import()` động để phá vòng: thêm một request và một điểm async ở chỗ trước đây đồng bộ.

### Đọc sâu

- [Node.js: Loading ECMAScript modules using require()](https://nodejs.org/api/modules.html)
- [nodejs/package-examples: Dual packages](https://github.com/nodejs/package-examples/blob/main/guide/07-dual-packages/README.md)
- [webpack: Tree Shaking](https://webpack.js.org/guides/tree-shaking/)

---

## 9. TypeScript nâng cao: runtime validation, union, strict, satisfies

*Chủ đề bản đồ: js-25, js-26, js-27, js-28. Phần này chỉ dựa trên bản đồ, nguồn chính thức và `tsc` 5.9.3 tự chạy.*

### Cốt lõi

Kiểu của TypeScript **bị xóa lúc chạy**. `as` là **type assertion** (khẳng định kiểu): "không có kiểm tra runtime nào đi kèm" ([TS Handbook, Everyday Types](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html)). Ép response API bằng `as User` thì khi backend đổi một trường thành nullable, `tsc` vẫn im và app crash ở runtime. Muốn tin dữ liệu từ ngoài (API, `localStorage`, `postMessage`) phải **validate lúc chạy** ở ranh giới, bằng thư viện schema hoặc type predicate tự viết (mà predicate tự viết cũng có thể nói dối nếu viết sai).

**Discriminated union** (union có trường phân biệt): mọi thành viên có chung một trường kiểu literal như `status`, nên các trạng thái bất khả (vừa loading vừa error) **không biểu diễn được**. Kết hợp **exhaustiveness check** với `never`: không kiểu nào gán được cho `never`, nên khi thêm trạng thái mới mà quên xử lý, `const _: never = s` báo lỗi ở đúng chỗ ([TS Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)).

`satisfies` (từ TS 4.9) kiểm một biểu thức khớp một kiểu **mà không đổi kiểu suy ra** của biểu thức đó. So với chú thích kiểu (kiểm nhưng làm rộng kiểu, mất literal) và `as` (tắt kiểm), `as const satisfies T` cho cả kiểm tra cấu trúc lẫn giữ literal ([TS 4.9 release notes](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html)).

TypeScript 7.0 bật `strict` mặc định. `strict` tương đương bật cả **họ strict** (ví dụ `strictNullChecks`, `noImplicitAny`), có thể tắt riêng từng cờ, và bản TS mới có thể thêm kiểm tra dưới cờ này ([tsconfig strict](https://www.typescriptlang.org/tsconfig/strict.html)). `noUncheckedIndexedAccess` không nằm trong `strict`; nó thêm `undefined` cho truy cập theo index chưa khai báo.

### Sơ đồ

Chọn nơi validate dữ liệu API:

```mermaid
flowchart TD
  SRC["Dữ liệu từ backend"] --> Q{"Có BFF do đội kiểm soát?"}
  Q -->|"Có"| BFF["Validate ở BFF: một chỗ, không tốn bundle"]
  Q -->|"Không"| CL["Validate ở client: bắt mọi nguồn"]
  BFF --> T["Client vẫn phải tin BFF: sinh kiểu từ hợp đồng, kiểm trong CI"]
  CL --> COST["Đo: kích thước bundle, thời gian parse payload thật"]
  COST --> OPT["Biến thể thư viện nhẹ (ví dụ Zod Mini) hoặc chỉ validate phần dùng tới"]
```

Store đặt hàng dạng union, không còn trạng thái bất khả:

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> submitting: gửi đơn
  submitting --> success: 200
  submitting --> error: lỗi
  error --> submitting: thử lại
  submitting --> cancelled: người dùng hủy (trạng thái mới)
  success --> [*]
  cancelled --> [*]
```

### Tình huống thực chiến

**A. Store dùng cờ `isLoading/isError/isSubmitting/isSuccess` rời rạc, UI hiện cả spinner lẫn lỗi (js-26).** Không sửa hết một lần được.
1. Định nghĩa union có `status`. Giữ **selector cũ suy ra từ `status`** (`isLoading = s.status === 'submitting'`) cho code chưa chuyển, để chỉ có một nguồn sự thật.
2. Chuyển từng màn hình sang `switch (s.status)` có nhánh `default` gán `never`.
3. Thêm trạng thái `cancelled`: `tsc` chỉ ra mọi chỗ sót. Đã chạy thử với `tsc` 5.9.3: thiếu `case 'cancelled'` thì dòng `const never_: never = s` báo lỗi.

```ts
type OrderState =
  | { status: 'idle' }
  | { status: 'submitting' }
  | { status: 'success'; orderId: string }
  | { status: 'error'; error: Error }
  | { status: 'cancelled' };

function view(s: OrderState) {
  switch (s.status) {
    case 'idle': return 'Sẵn sàng';
    case 'submitting': return 'Đang gửi';
    case 'success': return `Đơn ${s.orderId}`;      // s đã được thu hẹp
    case 'error': return s.error.message;
    case 'cancelled': return 'Đã hủy';
    default: { const _exhaustive: never = s; return _exhaustive; }
  }
}
// Selector tương thích ngược trong giai đoạn chuyển
export const isLoading = (s: OrderState) => s.status === 'submitting';
```

**B. Nâng lên TS 7.0, hàng nghìn lỗi null/undefined (js-27).** Kế hoạch (thiết kế, không phải quy trình chuẩn có nguồn):
1. Ghi **tường minh** mọi cờ trong `tsconfig` (`strict`, `target`, `useDefineForClassFields`...) thay vì dựa vào mặc định; tạm thời có thể đặt `strict: true` nhưng tắt riêng cờ gây nhiều lỗi nhất.
2. Bật từng cờ, khoanh theo thư mục: package chưa sửa xong `extends` cấu hình gốc và ghi đè cờ; `tsc --showConfig` xác nhận giá trị cuối. 💭
3. Chặn lỗi **mới** trong CI: số lỗi theo thư mục không được tăng.
4. Ưu tiên chỗ có rủi ro runtime thật: dữ liệu từ API, truy cập mảng/map, kết quả `find`.
5. Cân nhắc `noUncheckedIndexedAccess` sau cùng: bắt `arr[0]` có thể `undefined`, đổi lại rất nhiều kiểm tra hoặc `!` ở chỗ index chắc chắn hợp lệ.

**C. File cấu hình feature flag dùng chung (js-28).** Đã chạy thử với `tsc` 5.9.3:

```ts
type Flag = { enabled: boolean; owner: string };

const a: Record<string, Flag> = { newCheckout: { enabled: true, owner: 'pay' } };
a.typo;                    // KHÔNG lỗi: Record<string, ...> nhận mọi key, mất literal

type Flags = { newCheckout: Flag; darkMode: Flag };
const b = { newCheckout: { enabled: true } } as Flags;  // KHÔNG lỗi dù thiếu owner và darkMode

const c = { newCheckout: { enabled: true, owner: 'pay' } } as const satisfies Record<string, Flag>;
c.typo;                    // lỗi: key không tồn tại
const on: true = c.newCheckout.enabled;  // giữ literal true
```
Khi đổi tên một flag: với `satisfies`, lỗi hiện ở mọi chỗ dùng tên cũ. Đo chi phí kiểu suy ra từ object lớn bằng `tsc --extendedDiagnostics` (dòng Check time). Nếu cấu hình đến từ server lúc chạy thì kiểu tĩnh không còn đủ: chuyển sang schema runtime.

### Câu hỏi hay gặp

**Q1. `as` khác chú thích kiểu và `satisfies` thế nào?**
Chú thích kiểu: kiểm và **đổi** kiểu của biến thành kiểu khai báo (mất literal, `Record<string,...>` nhận key bất kỳ). `as`: bảo trình biên dịch tin bạn; chỉ báo lỗi khi hai kiểu không đủ chồng lấn (đã thử: `as Record<string, Flag>` với object thiếu `owner` vẫn bị báo TS2352, nhưng `as Flags` với kiểu có tên trường cụ thể thì lọt). `satisfies`: kiểm mà giữ kiểu suy ra.
- *Hỏi dồn:* "`as unknown as T` thì sao?" → Tắt hẳn kiểm tra; chỉ dùng ở ranh giới đã validate lúc chạy.

**Q2. Validate response ở BFF hay ở client?**
BFF: một chỗ, không tốn bundle, nhưng client vẫn phải tin BFF. Client: bắt mọi nguồn, đổi lại kích thước bundle và thời gian parse. Hoặc sinh kiểu từ hợp đồng API (OpenAPI...) và kiểm trong CI. Đo bằng payload thật trước khi chọn; ghi chú phát hành Zod 4 gợi ý Zod Mini cho ràng buộc bundle chặt ([zod.dev/v4](https://zod.dev/v4)).
- *Hỏi dồn:* "Type predicate `isUser(x): x is User` tự viết có an toàn không?" → Trình biên dịch tin predicate tuyệt đối; viết sai là nói dối y như `as`. Cần test cho predicate.

**Q3. Exhaustive check bằng `never` có chỗ nào không giúp được?**
Nhánh `default` trả về giá trị chung (nuốt trạng thái mới mà không lỗi); dữ liệu từ server chưa validate có `status` lạ lúc chạy (kiểu nói một đằng, dữ liệu một nẻo). Thêm `throw` hoặc log trong `default` để bắt lúc chạy.
- *Hỏi dồn:* "Giai đoạn chuyển có rủi ro gì?" → Hai nguồn sự thật nếu giữ cả cờ cũ lẫn `status`. Giữ cờ cũ dưới dạng selector suy ra từ `status`, không phải state riêng.

**Q4. Bật `strict` cho dự án lớn thế nào để không chặn cả đội?**
Từng cờ, từng thư mục, chặn lỗi mới trong CI, ưu tiên chỗ có rủi ro runtime. Đừng rải `!` hay `as` để "xanh" CI: đó là xóa bằng chứng. 💭
- *Hỏi dồn:* "`noUncheckedIndexedAccess` có đáng không?" → Bắt lỗi thật ở truy cập mảng/record, nhưng thêm nhiều kiểm tra ở chỗ index chắc chắn hợp lệ (vòng `for` theo độ dài). Bật khi codebase đã sạch `strict`, đo số lỗi trước.

### Bẫy và đánh đổi

- Bẫy: `JSON.parse(text) as T` ở mọi nơi; đặt validate ở một ranh giới duy nhất rồi phần còn lại tin kiểu.
- Bẫy: thêm `default: return null` cho "an toàn": tắt exhaustive check.
- Bẫy: sửa lỗi strict bằng `!` hàng loạt: lỗi runtime vẫn đó, chỉ mất tín hiệu.
- Thư viện schema: đổi lấy bundle và thời gian parse; chỉ validate phần dữ liệu dùng tới nếu payload lớn.
- `as const satisfies`: kiểu suy ra từ object vài trăm mục có thể làm `tsc` và gợi ý editor chậm hơn; đo bằng `--extendedDiagnostics`.
- Nâng TS major: mặc định có thể đổi (TS 6.0 đổi `target` mặc định, kéo theo `useDefineForClassFields`), xem mục 3.

### Đọc sâu

- [TS Handbook: Narrowing (discriminated unions, exhaustiveness)](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
- [TS 4.9: satisfies](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html)
- [TSConfig: noUncheckedIndexedAccess](https://www.typescriptlang.org/tsconfig/noUncheckedIndexedAccess.html)

---

## 10. Generic và hiệu năng trình biên dịch

*Chủ đề bản đồ: js-29, js-30. Phần này chỉ dựa trên bản đồ, nguồn chính thức và `tsc` 5.9.3 tự chạy.*

### Cốt lõi

Khi gọi hàm generic, TypeScript **gom ứng viên suy luận** cho tham số kiểu từ mọi vị trí đối số có dùng nó, rồi chọn kiểu chung. Hệ quả khó chịu: với `machine<S extends string>(states: S[], initial: S)`, truyền `initial: 'lodaing'` (gõ sai) **không lỗi**, vì `'lodaing'` trở thành một ứng viên và `S` nở ra thành `'idle' | 'loading' | 'lodaing'`. `NoInfer<T>` (từ TS 5.4) báo TypeScript **không** lấy ứng viên từ vị trí đó, nên `initial` bị kiểm theo `S` đã suy ra từ `states` ([TS 5.4 release notes](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-4.html)). `const` type parameter (`<const T extends readonly string[]>`) giữ literal và tuple mà không bắt người gọi viết `as const`.

Hiệu năng trình biên dịch là chi phí thật: mapped type và conditional type lồng nhau sinh trên một map route lớn có thể làm gợi ý editor và CI typecheck chậm dần. Wiki hiệu năng của TypeScript nêu: conditional type đặt trong chữ ký bị **tính lại mỗi lần gọi**, đưa ra thành type alias có tên giúp trình biên dịch cache; **interface** tạo một kiểu object phẳng và quan hệ giữa interface được cache, khác với intersection; chú thích kiểu, nhất là kiểu trả về, giảm nhiều việc cho trình biên dịch ([TypeScript wiki: Performance](https://github.com/microsoft/TypeScript/wiki/Performance)).

### Sơ đồ

Suy luận generic và `NoInfer`:

```mermaid
flowchart LR
  ST["states: ['idle', 'loading']"] -->|"ứng viên"| S["Tham số kiểu S"]
  IN["initial: 'lodaing'"] -->|"ứng viên (không có NoInfer)"| S
  S --> R1["S = 'idle' | 'loading' | 'lodaing', không lỗi"]
  IN2["initial: NoInfer S"] -.->|"không góp ứng viên, chỉ bị kiểm"| S2["S = 'idle' | 'loading'"]
  ST --> S2
  S2 --> R2["'lodaing' báo lỗi"]
```

Quy trình đo khi typecheck chậm:

```mermaid
flowchart TD
  A["Editor chậm, CI typecheck tăng theo số route"] --> B["tsc --extendedDiagnostics: Check time, số kiểu, bộ nhớ"]
  B --> C["tsc --generateTrace thư mục"]
  C --> D["Phân tích bằng @typescript/analyze-trace hoặc about://tracing"]
  D --> E{"Điểm nóng"}
  E -->|"conditional type trong chữ ký"| F["Tách thành type alias có tên"]
  E -->|"intersection lớn"| G["Đổi sang interface extends"]
  E -->|"suy luận kiểu trả về phức tạp"| H["Chú thích kiểu trả về tường minh"]
  E -->|"kiểu sinh quá lớn"| I["Sinh code kiểu sẵn (codegen) thay vì tính lúc check"]
  F --> V["Đo lại cùng lệnh, so Check time"]
  G --> V
  H --> V
  I --> V
```

### Tình huống thực chiến

**A. State machine nhận trạng thái ban đầu sai mà không lỗi (js-29).** Đã chạy thử với `tsc` 5.9.3 (`--strict`):

```ts
function machineBad<S extends string>(states: S[], initial: S) { return { states, initial }; }
machineBad(['idle', 'loading'], 'lodaing');      // không lỗi: S nở ra gồm cả 'lodaing'

function machine<S extends string>(states: S[], initial: NoInfer<S>) { return { states, initial }; }
machine(['idle', 'loading'], 'lodaing');          // lỗi: 'lodaing' không thuộc 'idle' | 'loading'

function keys<const T extends readonly string[]>(k: T) { return k; }
const k = keys(['a', 'b']);                       // kiểu readonly ['a', 'b'], không cần as const
```
Giữ API dễ dùng: người gọi không phải viết tham số kiểu tay hay `as const`. Viết test kiểu (`// @ts-expect-error` ở ca sai) để khóa hành vi.

**B. API client sinh kiểu từ map route, editor chậm dần (js-30).**
1. **Đo:** `tsc --extendedDiagnostics` lấy Check time làm mốc (lưu ý Total time không phải tổng các dòng trên nó). Đo theo số route để thấy độ dốc.
2. **Khoanh vùng:** `tsc --generateTrace <dir>`, phân tích bằng `@typescript/analyze-trace` hoặc mở trong `about://tracing` của Chrome/Edge, tìm kiểu được kiểm lâu nhất.
3. **Sửa:** tách conditional type thành alias có tên; đổi intersection sang `interface extends`; chú thích kiểu trả về cho hàm public; nếu kiểu vẫn quá lớn, sinh sẵn kiểu cho từng route bằng codegen.
4. **Kiểm lại:** cùng lệnh, so Check time trước/sau; đưa số này vào CI để thấy hồi quy khi thêm route.

```ts
// Trước: conditional type tính lại ở mỗi lời gọi
declare function get<P extends keyof Routes>(p: P): Routes[P] extends { res: infer R } ? R : never;

// Sau: alias có tên, trình biên dịch cache được
type ResOf<P extends keyof Routes> = Routes[P] extends { res: infer R } ? R : never;
declare function get<P extends keyof Routes>(p: P): ResOf<P>;
```

### Câu hỏi hay gặp

**Q1. Vì sao TypeScript không báo lỗi khi truyền trạng thái ban đầu sai?**
Vì `initial` cũng là vị trí suy luận: giá trị sai trở thành ứng viên và `S` nở rộng ra để chứa nó. Ràng buộc `extends string` không giúp vì `'lodaing'` vẫn là string. Sửa bằng `NoInfer<S>` (TS 5.4+).
- *Hỏi dồn:* "Trước 5.4 làm thế nào?" → Tách tham số kiểu thứ hai: `<S extends string, I extends S>(states: S[], initial: I)` (đã thử với `tsc` 5.9.3: `'lodaing'` bị báo lỗi). Đổi lại chữ ký rối hơn; `NoInfer` nói thẳng ý định.

**Q2. `const` type parameter dùng khi nào?**
Khi muốn suy luận literal/tuple từ đối số mà không bắt người gọi viết `as const`, ví dụ danh sách trạng thái, danh sách key. Ràng buộc nên là `readonly` mảng để chấp nhận tuple readonly.
- *Hỏi dồn:* "Có nhược điểm gì?" → Kiểu trả về readonly có thể không gán được cho chỗ cần mảng mutable; cân nhắc API. 💭

**Q3. Đo typecheck chậm thế nào, sửa gì trước?**
`--extendedDiagnostics` cho con số, `--generateTrace` cho vị trí. Sửa theo điểm nóng: alias có tên cho conditional type, interface thay intersection, chú thích kiểu trả về. Đánh đổi giữa độ chính xác của kiểu và tốc độ: đôi khi kiểu kém "thông minh" hơn một chút nhưng nhanh hơn nhiều là lựa chọn đúng cho đội.
- *Hỏi dồn:* "`skipLibCheck` có nên bật để nhanh?" → Wiki nói nó bỏ kiểm mọi `.d.ts` và có thể che xung đột cấu hình trong `.d.ts`; là đánh đổi có ý thức, không phải cách sửa gốc.

### Bẫy và đánh đổi

- Bẫy: thêm tham số kiểu tường minh ở mọi lời gọi để "sửa" suy luận: chuyển gánh nặng sang người gọi.
- Bẫy: kiểu "thông minh" dùng conditional type đệ quy cho mọi route: đẹp ở demo, chậm ở 500 route.
- Interface thay intersection: nhanh hơn và báo xung đột thuộc tính, nhưng không biểu diễn được mọi phép kết hợp kiểu.
- Codegen: nhanh và đơn giản cho trình biên dịch, đổi lại thêm bước build và file sinh phải giữ đồng bộ.
- `--incremental` và project references (bật `composite`) giảm thời gian build lại, đổi lại cấu trúc dự án phức tạp hơn.

### Đọc sâu

- [TS 5.4: NoInfer](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-4.html)
- [TypeScript wiki: Performance](https://github.com/microsoft/TypeScript/wiki/Performance)

---

## 11. Ôn nhanh 1 trang

| # | Câu then chốt | Trả lời một dòng |
|---|---|---|
| 1 | Microtask chạy khi nào trong trình duyệt? | Sau mỗi task, chạy hết hàng (kể cả microtask mới sinh) rồi trình duyệt mới có thể vẽ. |
| 2 | Vì sao đổi vòng lặp sang Promise vẫn đứng hình? | `.then`/`await` chỉ tạo microtask, vẫn nằm trong cùng một task; cần ranh giới task. |
| 3 | Long task là gì, đo bằng gì? | Task chiếm main thread từ 50 ms; Performance panel (tam giác đỏ), `PerformanceObserver` `longtask`, LoAF. |
| 4 | `scheduler.yield()` hơn `setTimeout(0)` ở đâu? | Continuation được ưu tiên thay vì xếp cuối hàng; cần fallback vì chưa Baseline. |
| 5 | rAF chạy ở đâu trong vòng lặp? | Trong bước update the rendering, trước style/layout và paint. |
| 6 | Worker tốn gì? | Sao chép qua structured clone, không chạm DOM, chi phí tạo; buffer lớn thì transfer. |
| 7 | Các phase event loop Node? | timers, pending, idle/prepare, poll, check (`setImmediate`), close; từ libuv 1.45 timer chạy sau poll. |
| 8 | `nextTick` đệ quy gây gì? | Bỏ đói I/O: hàng được xả hết trước khi tới poll; `queueMicrotask` cũng vậy; dùng `setImmediate` theo lô. |
| 9 | p99 tăng vọt, p50 đứng yên ở Node? | Event loop bị chặn từng quãng; đo `monitorEventLoopDelay` + ELU, khoanh bằng `--cpu-prof`. |
| 10 | ReDoS là gì? | Regex lượng từ lồng nhau backtrack theo hàm mũ khi input không khớp; viết lại, giới hạn độ dài. |
| 11 | `this` do gì quyết định? | Cách gọi; callback của `addEventListener` có `this` là phần tử. |
| 12 | Arrow field vs bind vs prototype method? | Hai cách đầu tạo hàm mỗi instance; arrow field còn mất `super` và spy trên prototype. |
| 13 | Class field chuẩn dùng ngữ nghĩa gì? | Define (như `defineProperty`), không gọi setter lớp cha; `declare` cho field chỉ đổi kiểu. |
| 14 | Vì sao không sửa `Array.prototype`? | Va chạm tên với chuẩn mới (SmooshGate); dùng hàm tiện ích, polyfill đúng chuẩn, `no-extend-native`. |
| 15 | `Promise.all` reject có hủy phần còn lại? | Không; Promise không có hủy, phải `abort()` qua AbortSignal. |
| 16 | Timeout + hủy khi rời trang? | `AbortSignal.any([page, AbortSignal.timeout(ms)])`, phân loại theo `signal.reason`. |
| 17 | Debounce có sửa race condition? | Không; abort request cũ hoặc đánh số và chỉ render số mới nhất. |
| 18 | Hủy fetch có làm server dừng? | Không tự dừng; server nghe `'close'` rồi hủy việc bên dưới. |
| 19 | Detached DOM là gì? | Node đã gỡ khỏi cây mà JS còn trỏ tới; tìm bằng filter Detached + Retainers. |
| 20 | Closure nhỏ giữ mảng lớn không đọc tới? | V8: closure cùng phạm vi dùng chung Context; tách phạm vi hoặc hủy đăng ký. |
| 21 | `abort()` có dọn timer, socket? | Không; nghe sự kiện `abort` để `clearInterval`, `close()`, `disconnect()`. |
| 22 | Chụp heap snapshot trên production? | Chặn event loop, cần khoảng gấp đôi heap: rút instance, chụp sớm, so A/B. |
| 23 | `WeakMap` sửa hết rò? | Chỉ gỡ một đường giữ; key phải là object; không đếm, không duyệt được. |
| 24 | FinalizationRegistry để đóng kết nối? | Không; callback không đồng bộ, có thể không chạy; chỉ để ghi log rò. |
| 25 | Đo bộ nhớ production? | `measureUserAgentSpecificMemory()` cần cross-origin isolation, lấy mẫu ngẫu nhiên, so độ dốc theo tuổi phiên. |
| 26 | Node 15+ gặp unhandled rejection? | Mặc định `throw`: thoát mã 1; sửa floating promise, lưới toàn cục log rồi tắt êm. |
| 27 | Vì sao chỉ thấy "Script error."? | Script khác origin không CORS bị ẩn lỗi; `crossorigin` + `Access-Control-Allow-Origin` (header trước). |
| 28 | `error` vs `unhandledrejection`? | `error` chỉ cho lỗi đồng bộ; promise reject không handler phát `unhandledrejection`. |
| 29 | Gửi lỗi bằng JSON ra `{}`? | `message`, `stack`, `cause` không enumerable; tự `serializeError`, bọc bằng `cause`. |
| 30 | Dual package hazard? | Nạp hai bản ESM và CJS: `instanceof` sai, singleton đôi; chỉ ESM hoặc một bản là nguồn. |
| 31 | `require(esm)` hiện ra sao? | Không còn sau cờ từ 22.12/20.19, hết experimental từ 25.4; lỗi nếu có top-level await. |
| 32 | Tree shaking bị chặn bởi gì? | CommonJS, side effect, barrel file; khai `sideEffects` chính xác, CSS vào danh sách. |
| 33 | Lỗi chunk sau deploy? | Tab cũ xin chunk đã xóa; `vite:preloadError` reload một lần, HTML `no-cache`, giữ asset cũ. |
| 34 | Import vòng gây `ReferenceError`? | Binding còn trong TDZ vì module kia chưa đánh giá xong; phụ thuộc điểm vào; phá vòng thật. |
| 35 | `as` có kiểm runtime? | Không; validate ở ranh giới (BFF hoặc client) bằng schema. |
| 36 | Exhaustive check? | Union có `status` + `default` gán `never`; thêm trạng thái là `tsc` chỉ chỗ sót. |
| 37 | `satisfies` vs chú thích vs `as`? | `satisfies` kiểm mà giữ kiểu suy ra; chú thích làm rộng kiểu; `as` tắt kiểm. |
| 38 | Generic suy luận từ đối số sai? | Vị trí đó góp ứng viên; dùng `NoInfer<T>` (TS 5.4+). |
| 39 | Typecheck chậm? | `--extendedDiagnostics`, `--generateTrace`; alias có tên, interface thay intersection, chú thích kiểu trả về. |

---

## 12. Thuật ngữ Anh–Việt

| Thuật ngữ | Nghĩa tiếng Việt |
|---|---|
| Event loop | Vòng lặp sự kiện: lần lượt lấy việc ra chạy trên một luồng |
| Task (macrotask) | Đơn vị việc lớn: script, sự kiện, timer, message |
| Microtask | Việc nhỏ ưu tiên: callback Promise, phần sau `await`, `queueMicrotask` |
| Microtask checkpoint | Điểm xả hết hàng microtask |
| Run-to-completion | Chạy trọn vẹn: job đã bắt đầu thì chạy xong mới tới job khác |
| Rendering opportunity | Cơ hội vẽ khung hình mới |
| Long task | Task chiếm luồng chính từ 50 ms trở lên |
| Main thread | Luồng chính, nơi chạy JS và dựng giao diện |
| Web Worker / worker thread | Luồng nền chạy JavaScript |
| Structured clone | Thuật toán sao chép dữ liệu giữa các ngữ cảnh |
| Transferable object | Đối tượng chuyển quyền sở hữu không sao chép |
| I/O starvation | Bỏ đói I/O: event loop không tới được phase đọc I/O |
| Event loop delay / ELU | Độ trễ event loop / tỉ lệ thời gian event loop bận |
| ReDoS, catastrophic backtracking | Từ chối dịch vụ bằng regex; backtrack bùng nổ hàm mũ |
| Prototype chain | Chuỗi nguyên mẫu dùng để tra thuộc tính |
| Class field, define semantics | Trường lớp; ngữ nghĩa định nghĩa thuộc tính (không phải gán) |
| Monkey patching | Sửa đè object/built-in không thuộc về mình |
| Polyfill | Code bù tính năng chuẩn cho môi trường cũ |
| Event delegation | Ủy quyền sự kiện: một listener ở phần tử cha |
| AbortController / AbortSignal | Bộ điều khiển hủy / tín hiệu hủy |
| Race condition | Tranh chấp thứ tự giữa các thao tác bất đồng bộ |
| Debounce | Gộp nhiều lần gọi sát nhau thành một sau khoảng chờ |
| Concurrency limit | Giới hạn số việc chạy đồng thời |
| Fail-fast | Thất bại sớm |
| Garbage collection (GC) | Thu gom rác |
| Heap snapshot | Ảnh chụp bộ nhớ heap |
| Retainer / dominator | Đối tượng đang giữ / đối tượng mà mọi đường tới object khác đều đi qua |
| Shallow size / retained size | Bộ nhớ tự giữ / bộ nhớ giải phóng được nếu xóa object |
| Detached DOM node | Node đã gỡ khỏi cây DOM mà JS còn tham chiếu |
| Ephemeron | Cặp key-value mà key quyết định value sống |
| Cross-origin isolation (COOP, COEP, CORP) | Cách ly khác origin bằng các header chính sách |
| Floating promise | Promise trôi nổi, không ai `await` hay `.catch` |
| Unhandled rejection | Promise bị reject không có handler |
| Graceful shutdown | Tắt có kiểm soát |
| Muted error | Lỗi bị trình duyệt ẩn chi tiết (script khác origin) |
| Error cause / AggregateError | Nguyên nhân gốc của lỗi / lỗi gộp nhiều lỗi |
| Source map | Bản đồ ánh xạ code đã minify về mã gốc |
| ESM / CommonJS | Hệ module chuẩn ECMAScript / hệ module `require` của Node |
| Tree shaking | Loại bỏ export không dùng khi bundle |
| Side effect | Tác dụng phụ khi đánh giá module |
| Barrel file | File `index` re-export nhiều module |
| Dual package hazard | Nguy cơ một package bị nạp hai bản ESM và CJS |
| TDZ (temporal dead zone) | Vùng binding đã khai báo nhưng chưa khởi tạo |
| Live binding | Binding sống: import trỏ tới biến của module export |
| Type assertion (`as`) | Khẳng định kiểu, không kiểm lúc chạy |
| Discriminated union | Union có trường phân biệt kiểu literal |
| Exhaustiveness checking | Kiểm đã xử lý hết mọi trường hợp |
| Type parameter inference | Suy luận tham số kiểu của generic |
| Conditional type / mapped type | Kiểu điều kiện / kiểu ánh xạ qua các key |
