// Repro react-25: nút thích cập nhật lạc quan bằng useOptimistic, và chuyện gì xảy ra khi request lỗi
// hoặc nhiều request chồng nhau.
// Render component thật bằng React 19 trên DOM của jsdom. "Server" là các Promise do test tự resolve/reject,
// nên thứ tự trả lời hoàn toàn do test quyết định: tất định, không cần mạng, không phụ thuộc đồng hồ.
// Bảy kịch bản:
//   A thanh-cong      : giao diện đổi ngay khi bấm, server trả lời xong thì state thật và state lạc quan trùng nhau
//   B loi-co-catch    : Action ném lỗi, có try/catch -> giao diện tự quay về state thật và hiện thông báo
//   C loi-khong-catch : Action ném lỗi, không catch
//                       C1 startTransition của useTransition -> Error Boundary gần nhất thay cả nút bằng fallback
//                       C2 startTransition độc lập import từ 'react' -> không có Error Boundary nào hiện,
//                          giao diện quay về, lỗi chỉ ra console.error, người dùng không được báo gì
//   D nen-doi-giua-chung: số lượt thích thật đổi trong lúc request đang chờ (người khác vừa thích)
//                       setter giá trị tuyệt đối tính lúc bấm (count + 1) vs reducer cộng tương đối
//   E tra-loi-sai-thu-tu: bấm thích rồi bỏ thích, request 2 trả lời trước request 1
//                       ghi kết quả server sau mỗi await (ngây thơ) vs bỏ qua phản hồi cũ bằng số thứ tự
//   G moi-nhat-loi    : bấm thích (request 1 thành công) rồi bỏ thích (request 2 lỗi), server cuối cùng: thích, 11
//                       'guarded' (chỉ ghi phản hồi của lần bấm mới nhất) vs 'monotonic' (ghi phản hồi thành công
//                       nếu mới hơn phản hồi thành công đã ghi), với hai thứ tự về của phản hồi
//   F rollback-tay    : cách hay gặp, chép props vào useState, đổi ngay, lỗi thì set lại ảnh chụp lúc bấm
//                       so với useOptimistic khi count thật đổi giữa chừng rồi request lỗi
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useState, useOptimistic, useTransition, startTransition, Component, createElement: h } = React;

// Gom console.error (React in lỗi đã bị Error Boundary bắt, hoặc báo lỗi toàn cục) để output gọn.
// Cuối file kiểm rằng không có console.error nào ngoài lỗi cố ý của kịch bản C.
const originalError = console.error;
const loggedErrors = [];
console.error = (...args) => {
  loggedErrors.push(args.map(String).join(' '));
};

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// "Server" giả: mỗi lần gọi trả về một deferred để test tự quyết định lúc nào trả lời và trả lời gì.
function makeServer() {
  const calls = [];
  return {
    calls,
    setLiked(liked) {
      const d = deferred();
      calls.push({ liked, d });
      return d.promise;
    },
  };
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) return h('p', { id: 'fallback' }, 'Đã có lỗi');
    return this.props.children;
  }
}

// Nút thích. Nguồn sự thật là { liked, count } do cha giữ, chỉ đổi khi server xác nhận.
// useOptimistic dùng reducer cộng tương đối, nên nếu nền đổi trong lúc chờ, React chạy lại reducer trên nền mới.
function LikeButton({ post, onSaved, server, api, catchErrors, mode, seqRef, starter }) {
  const [error, setError] = useState(null);
  const [, startFromHook] = useTransition();
  // starter 'hook': startTransition của useTransition (mặc định); 'standalone': startTransition import từ 'react'.
  const startTx = starter === 'standalone' ? startTransition : startFromHook;
  const [optimistic, applyLike] = useOptimistic(post, (current, liked) => ({
    liked,
    count: current.count + (liked === current.liked ? 0 : liked ? 1 : -1),
  }));
  // Biến thể sai cho kịch bản D: giá trị tuyệt đối tính sẵn lúc bấm.
  const [optimisticAbs, setOptimisticAbs] = useOptimistic(post);

  api.click = (liked) => {
    setError(null);
    const mySeq = ++seqRef.current;
    startTx(async () => {
      if (mode === 'absolute') setOptimisticAbs({ liked, count: post.count + (liked ? 1 : -1) });
      else applyLike(liked);
      const run = async () => {
        const saved = await server.setLiked(liked);
        // mode 'guarded': chỉ ghi phản hồi của request mới nhất, bỏ qua phản hồi đến muộn của request cũ.
        if (mode === 'guarded' && mySeq !== seqRef.current) return;
        // mode 'monotonic': ghi phản hồi thành công nếu nó mới hơn phản hồi thành công đã ghi gần nhất.
        if (mode === 'monotonic') {
          if (mySeq < seqRef.applied) return;
          seqRef.applied = mySeq;
        }
        startTransition(() => onSaved(saved));
      };
      if (catchErrors) {
        try {
          await run();
        } catch (e) {
          startTransition(() => setError(e.message));
        }
      } else {
        await run();
      }
    });
  };

  const shown = mode === 'absolute' ? optimisticAbs : optimistic;
  return h(
    'div',
    null,
    h('button', { id: 'like' }, `${shown.liked ? 'Bỏ thích' : 'Thích'} ${shown.count}`),
    error ? h('p', { id: 'error' }, error) : null,
  );
}

// Cách hay gặp (kịch bản F): chép props vào state cục bộ, đổi ngay khi bấm, lỗi thì set lại ảnh chụp lúc bấm.
function ManualLikeButton({ post, server, api }) {
  const [liked, setLiked] = useState(post.liked);
  const [count, setCount] = useState(post.count);
  const [error, setError] = useState(null);
  api.click = (next) => {
    const snapshot = { liked, count };
    setLiked(next);
    setCount(count + (next ? 1 : -1));
    server.setLiked(next).catch((e) => {
      setLiked(snapshot.liked);
      setCount(snapshot.count);
      setError(e.message);
    });
  };
  return h(
    'div',
    null,
    h('button', { id: 'like' }, `${liked ? 'Bỏ thích' : 'Thích'} ${count}`),
    error ? h('p', { id: 'error' }, error) : null,
  );
}

async function setup({ initial = { liked: false, count: 10 }, catchErrors = true, mode = 'reducer', starter = 'hook' } = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const server = makeServer();
  const api = {};
  const seqRef = { current: 0, applied: 0 };
  function App() {
    const [post, setPost] = useState(initial);
    api.setPost = setPost;
    return h(
      ErrorBoundary,
      null,
      mode === 'manual'
        ? h(ManualLikeButton, { post, server, api })
        : h(LikeButton, { post, onSaved: setPost, server, api, catchErrors, mode, seqRef, starter }),
    );
  }
  await act(async () => root.render(h(App)));
  const text = (sel) => container.querySelector(sel)?.textContent ?? null;
  return {
    server,
    api,
    label: () => text('#like'),
    error: () => text('#error'),
    fallback: () => text('#fallback'),
    unmount: () => act(async () => root.unmount()),
  };
}

const failures = [];
const expect = (cond, msg) => {
  if (!cond) failures.push(msg);
};

// ---------- A: thành công ----------
{
  const t = await setup();
  await act(async () => t.api.click(true));
  const pending = t.label();
  await act(async () => t.server.calls[0].d.resolve({ liked: true, count: 11 }));
  const after = t.label();
  console.log(`[A thanh-cong] lúc chờ server: "${pending}" | server xác nhận: "${after}"`);
  expect(pending === 'Bỏ thích 11', `A: lúc chờ server phải hiện "Bỏ thích 11", thấy "${pending}"`);
  expect(after === 'Bỏ thích 11', `A: sau khi server xác nhận phải hiện "Bỏ thích 11", thấy "${after}"`);
  await t.unmount();
}

// ---------- B: lỗi, có catch ----------
{
  const t = await setup();
  await act(async () => t.api.click(true));
  const pending = t.label();
  await act(async () => t.server.calls[0].d.reject(new Error('Không lưu được lượt thích')));
  const after = t.label();
  console.log(`[B loi-co-catch] lúc chờ: "${pending}" | sau lỗi: "${after}", thông báo: "${t.error()}", fallback: ${t.fallback()}`);
  expect(pending === 'Bỏ thích 11', `B: lúc chờ phải hiện "Bỏ thích 11", thấy "${pending}"`);
  expect(after === 'Thích 10', `B: sau lỗi phải tự quay về "Thích 10", thấy "${after}"`);
  expect(t.error() === 'Không lưu được lượt thích', `B: phải hiện thông báo lỗi, thấy "${t.error()}"`);
  expect(t.fallback() === null, 'B: có catch thì Error Boundary không được hiện');
  await t.unmount();
}

// ---------- C: lỗi, không catch ----------
const resultC = {};
for (const starter of ['hook', 'standalone']) {
  const t = await setup({ catchErrors: false, starter });
  await act(async () => t.api.click(true));
  const pending = t.label();
  const errorsBefore = loggedErrors.length;
  await act(async () => t.server.calls[0].d.reject(new Error('Không lưu được lượt thích')));
  const consoleErrors = loggedErrors.length - errorsBefore;
  resultC[starter] = { pending, label: t.label(), fallback: t.fallback(), error: t.error(), consoleErrors };
  console.log(
    `[C loi-khong-catch, ${starter === 'hook' ? 'C1 useTransition' : 'C2 startTransition độc lập'}] lúc chờ: "${pending}" | ` +
      `sau lỗi: nút = ${JSON.stringify(t.label())}, fallback = ${JSON.stringify(t.fallback())}, thông báo = ${JSON.stringify(t.error())}, ` +
      `console.error: ${consoleErrors}`,
  );
  await t.unmount();
}
expect(resultC.hook.pending === 'Bỏ thích 11', `C1: lúc chờ phải hiện "Bỏ thích 11", thấy "${resultC.hook.pending}"`);
expect(resultC.hook.fallback === 'Đã có lỗi', `C1: lỗi không catch phải làm Error Boundary hiện fallback, thấy "${resultC.hook.fallback}"`);
expect(resultC.hook.label === null, 'C1: nút thích phải bị fallback thay thế');
expect(resultC.standalone.fallback === null, `C2: startTransition độc lập không đưa lỗi tới Error Boundary, thấy fallback "${resultC.standalone.fallback}"`);
expect(resultC.standalone.label === 'Thích 10', `C2: giao diện phải quay về "Thích 10", thấy "${resultC.standalone.label}"`);
expect(resultC.standalone.error === null, 'C2: không catch thì không có thông báo nào cho người dùng');
expect(resultC.standalone.consoleErrors >= 1, 'C2: lỗi vẫn phải được báo ra console.error');

// ---------- D: nền đổi trong lúc chờ ----------
const resultD = {};
for (const mode of ['absolute', 'reducer']) {
  const t = await setup({ mode });
  await act(async () => t.api.click(true));
  const pending = t.label();
  // Trong lúc request còn chờ, cha nhận cập nhật từ server: người khác vừa thích, count thật 10 -> 11.
  await act(async () => t.api.setPost({ liked: false, count: 11 }));
  const afterPush = t.label();
  await act(async () => t.server.calls[0].d.resolve({ liked: true, count: 12 }));
  const after = t.label();
  resultD[mode] = { pending, afterPush, after };
  console.log(`[D ${mode}] lúc chờ: "${pending}" | người khác thích (nền 10 -> 11): "${afterPush}" | server xác nhận: "${after}"`);
  await t.unmount();
}
expect(resultD.absolute.afterPush === 'Bỏ thích 11', `D absolute: giá trị tính lúc bấm phải đứng yên ở 11 (cũ), thấy "${resultD.absolute.afterPush}"`);
expect(resultD.reducer.afterPush === 'Bỏ thích 12', `D reducer: reducer chạy lại trên nền mới phải ra 12, thấy "${resultD.reducer.afterPush}"`);
expect(resultD.reducer.after === 'Bỏ thích 12', `D reducer: sau xác nhận phải là 12, thấy "${resultD.reducer.after}"`);

// ---------- E: phản hồi về sai thứ tự ----------
const resultE = {};
for (const mode of ['naive', 'guarded']) {
  const t = await setup({ mode });
  await act(async () => t.api.click(true)); // request 1: thích
  await act(async () => t.api.click(false)); // request 2: bỏ thích
  const pending = t.label();
  // Server xử lý theo thứ tự đến: trạng thái cuối trên server là "không thích", count 10.
  // Nhưng phản hồi về client ngược thứ tự: request 2 về trước, request 1 về sau.
  await act(async () => t.server.calls[1].d.resolve({ liked: false, count: 10 }));
  const afterSecond = t.label();
  await act(async () => t.server.calls[0].d.resolve({ liked: true, count: 11 }));
  const after = t.label();
  resultE[mode] = { pending, afterSecond, after };
  console.log(`[E ${mode}] sau 2 lần bấm: "${pending}" | request 2 về: "${afterSecond}" | request 1 về muộn: "${after}" (server: không thích, 10)`);
  await t.unmount();
}
expect(resultE.naive.pending === 'Thích 10', `E: sau thích rồi bỏ thích phải hiện "Thích 10", thấy "${resultE.naive.pending}"`);
expect(resultE.naive.after === 'Bỏ thích 11', `E naive: phản hồi cũ về muộn phải ghi đè thành "Bỏ thích 11" (lệch server), thấy "${resultE.naive.after}"`);
expect(resultE.guarded.after === 'Thích 10', `E guarded: bỏ qua phản hồi cũ thì phải khớp server "Thích 10", thấy "${resultE.guarded.after}"`);

// E với 'monotonic': phản hồi 1 về muộn cũ hơn phản hồi 2 đã ghi nên vẫn bị bỏ qua.
{
  const t = await setup({ mode: 'monotonic' });
  await act(async () => t.api.click(true));
  await act(async () => t.api.click(false));
  await act(async () => t.server.calls[1].d.resolve({ liked: false, count: 10 }));
  await act(async () => t.server.calls[0].d.resolve({ liked: true, count: 11 }));
  const after = t.label();
  resultE.monotonic = { after };
  console.log(`[E monotonic] request 1 về muộn: "${after}" (server: không thích, 10)`);
  await t.unmount();
}
expect(resultE.monotonic.after === 'Thích 10', `E monotonic: phản hồi cũ hơn phản hồi đã ghi phải bị bỏ qua, thấy "${resultE.monotonic.after}"`);

// ---------- G: lần bấm mới nhất lỗi, lần bấm cũ đã thành công ----------
const resultG = {};
for (const mode of ['guarded', 'monotonic']) {
  for (const order of ['loi-truoc', 'thanh-cong-truoc']) {
    const t = await setup({ mode });
    await act(async () => t.api.click(true)); // request 1: thích -> server lưu được
    await act(async () => t.api.click(false)); // request 2: bỏ thích -> server lỗi
    // Sự thật trên server: thích, 11 (request 2 không được lưu).
    const ok = () => t.server.calls[0].d.resolve({ liked: true, count: 11 });
    const fail = () => t.server.calls[1].d.reject(new Error('Không lưu được lượt thích'));
    if (order === 'loi-truoc') {
      await act(async () => fail());
      await act(async () => ok());
    } else {
      await act(async () => ok());
      await act(async () => fail());
    }
    const after = t.label();
    resultG[`${mode}/${order}`] = after;
    console.log(`[G ${mode}, ${order}] sau cả hai phản hồi: "${after}", thông báo: "${t.error()}" (server: thích, 11)`);
    await t.unmount();
  }
}
for (const order of ['loi-truoc', 'thanh-cong-truoc']) {
  expect(resultG[`guarded/${order}`] === 'Thích 10', `G guarded ${order}: chỉ ghi lần bấm mới nhất phải bỏ mất lượt thích đã lưu ("Thích 10"), thấy "${resultG[`guarded/${order}`]}"`);
  expect(resultG[`monotonic/${order}`] === 'Bỏ thích 11', `G monotonic ${order}: phải khớp server "Bỏ thích 11", thấy "${resultG[`monotonic/${order}`]}"`);
}

// ---------- F: rollback tay so với useOptimistic ----------
const resultF = {};
for (const mode of ['manual', 'reducer']) {
  const t = await setup({ mode });
  await act(async () => t.api.click(true));
  const pending = t.label();
  // Trong lúc chờ, người khác thích: count thật trên server 10 -> 11, cha nhận dữ liệu mới.
  await act(async () => t.api.setPost({ liked: false, count: 11 }));
  const afterPush = t.label();
  // Request của người dùng này lỗi. Sự thật lúc này: chưa thích, 11 lượt.
  await act(async () => t.server.calls[0].d.reject(new Error('Không lưu được lượt thích')));
  const after = t.label();
  resultF[mode] = { pending, afterPush, after, error: t.error() };
  console.log(
    `[F ${mode === 'manual' ? 'rollback-tay' : 'useOptimistic'}] lúc chờ: "${pending}" | người khác thích (nền 10 -> 11): "${afterPush}" | ` +
      `sau lỗi: "${after}" (sự thật: Thích 11), thông báo: "${t.error()}"`,
  );
  await t.unmount();
}
expect(resultF.manual.afterPush === 'Bỏ thích 11', `F rollback-tay: state chép từ props không nhận nền mới, phải đứng ở "Bỏ thích 11", thấy "${resultF.manual.afterPush}"`);
expect(resultF.manual.after === 'Thích 10', `F rollback-tay: set lại ảnh chụp lúc bấm phải ra "Thích 10" (lệch sự thật), thấy "${resultF.manual.after}"`);
expect(resultF.reducer.after === 'Thích 11', `F useOptimistic: sau lỗi phải hiện đúng nền mới "Thích 11", thấy "${resultF.reducer.after}"`);

console.error = originalError;
const unexpected = loggedErrors.filter((m) => !m.includes('Không lưu được lượt thích'));
if (unexpected.length) {
  for (const m of unexpected) console.log(`  (console.error) ${m.slice(0, 200)}`);
  failures.push(`có ${unexpected.length} console.error ngoài lỗi cố ý của kịch bản C`);
}

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-25 đạt kỳ vọng: useOptimistic hiện ngay khi bấm và tự quay về state thật khi Action lỗi; ' +
    'không catch thì Error Boundary thay cả nút (useTransition) hoặc chỉ báo ra console, người dùng không thấy gì (startTransition độc lập); reducer tương đối theo kịp nền mới còn giá trị tuyệt đối thì không; ' +
    'phản hồi về sai thứ tự ghi đè state nếu không chặn bằng số thứ tự; chỉ ghi lần bấm mới nhất thì lệch server khi lần bấm mới nhất lỗi, ghi phản hồi thành công mới hơn phản hồi đã ghi thì khớp; rollback tay về ảnh chụp lúc bấm làm mất thay đổi của người khác',
);
