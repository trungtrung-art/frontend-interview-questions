// Repro react-02: chuyển hồ sơ A sang B, ô bình luận vẫn giữ chữ đang gõ cho A.
// Code hiện tại reset state bằng useEffect theo userId ở component cha, nhưng chữ nằm trong
// state của CommentBox, mà CommentBox vẫn là cùng component ở cùng vị trí nên React giữ state.
// So sánh 7 cách viết. Mỗi CommentBox có autosave bản nháp theo userId (ghi lại mọi lần lưu)
// để thấy cái giá thật của "render với giá trị cũ": chữ của A bị lưu vào bản nháp của B.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
// Phần 2 thêm autosave debounce 1000 ms với đồng hồ giả, so 4 cách viết timer và flush.
// Không cần mạng, không phụ thuộc thời gian máy.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, useEffect, useLayoutEffect, useRef, useState, createElement: h, Fragment, Profiler } = React;

const TEXT_A = 'Chào anh A, bài viết hay quá';

// Một lần chạy kịch bản: gõ chữ cho người 1, (đổi tab), chuyển sang người 2, rồi quay lại người 1.
function makeHarness(variant) {
  const log = {
    saves: [], // mọi lần autosave: { userId, text }
    commits: [], // mỗi lần CommentBox commit: { userId, text, domValue }
    renderCalls: 0, // số lần React gọi hàm CommentBox
    profiler: [], // phase của Profiler bao quanh CommentBox (mỗi phần tử là một commit)
    mounts: 0, // số lần CommentBox được mount (state được tạo mới)
    cleanups: [], // cleanup của effect autosave: { userId, text } mà closure của nó giữ
  };
  const api = {}; // repro gọi api.type / api.setTab thay cho thao tác người dùng

  function CommentBox({ userId, initialText = '', onTextChange, value, onValueChange }) {
    log.renderCalls++;
    const controlled = variant === 'nang-state';
    const [ownText, setOwnText] = useState(initialText);
    const [prevUserId, setPrevUserId] = useState(userId);
    const ref = useRef(null);
    useEffect(() => {
      log.mounts++;
    }, []);

    if (variant === 'dieu-chinh-trong-render' && userId !== prevUserId) {
      // Điều chỉnh state ngay trong lúc render, có điều kiện, như react.dev mô tả.
      setPrevUserId(userId);
      setOwnText('');
    }

    // Bẫy: "đồng bộ" state con theo userId bằng một effect nữa.
    useEffect(() => {
      if (variant === 'effect-trong-con') setOwnText('');
    }, [userId]);
    // Biến thể của bẫy: đổi sang useLayoutEffect để chặn nháy.
    useLayoutEffect(() => {
      if (variant === 'layout-effect-trong-con') setOwnText('');
    }, [userId]);

    const text = controlled ? value : ownText;
    api.type = (t) => {
      if (controlled) onValueChange(t);
      else {
        setOwnText(t);
        onTextChange?.(t);
      }
    };

    // Autosave bản nháp theo userId (trong app thật là gọi API, có debounce).
    useEffect(() => {
      log.saves.push({ userId, text });
      // Cleanup thấy userId và text của đúng lần render đã tạo ra nó: chỗ để flush bản nháp cũ.
      return () => log.cleanups.push({ userId, text });
    }, [userId, text]);

    useLayoutEffect(() => {
      log.commits.push({ userId, text, domValue: ref.current.value });
    });

    return h('textarea', { ref, value: text, onChange: (e) => api.type(e.target.value) });
  }

  const onRender = (id, phase) => log.profiler.push(phase);

  function ProfilePage({ userId }) {
    const [tab, setTab] = useState('bai-viet'); // product muốn giữ tab khi chuyển hồ sơ
    const [draft, setDraft] = useState('');
    const [drafts, setDrafts] = useState({}); // chỉ dùng cho biến thể nang-state
    api.setTab = setTab;
    api.parentDraft = draft;

    // Code hiện tại: reset bản nháp theo userId bằng effect ở component cha.
    useEffect(() => {
      if (variant === 'hien-tai' || variant === 'effect-trong-con') setDraft('');
    }, [userId]);

    let box;
    if (variant === 'nang-state') {
      box = h(CommentBox, {
        userId,
        value: drafts[userId] ?? '',
        onValueChange: (t) => setDrafts((d) => ({ ...d, [userId]: t })),
      });
    } else if (variant === 'key-commentbox') {
      box = h(CommentBox, { key: userId, userId });
    } else if (variant === 'hien-tai' || variant === 'effect-trong-con') {
      // Code hiện tại: cha giữ một bản sao bản nháp và truyền xuống làm giá trị khởi tạo.
      box = h(CommentBox, { userId, initialText: draft, onTextChange: setDraft });
    } else {
      box = h(CommentBox, { userId });
    }
    return h(Fragment, null, h('p', { id: 'tab' }, tab), h(Profiler, { id: 'comment', onRender }, box));
  }

  function App({ userId }) {
    if (variant === 'key-ca-trang') return h(ProfilePage, { key: userId, userId });
    return h(ProfilePage, { userId });
  }

  return { log, api, App };
}

async function scenario(variant) {
  const { log, api, App } = makeHarness(variant);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const textarea = () => container.querySelector('textarea').value;
  const tab = () => container.querySelector('#tab').textContent;

  await act(async () => root.render(h(App, { userId: 1 })));
  await act(async () => api.type(TEXT_A));
  await act(async () => api.setTab('gioi-thieu'));

  // Chuyển sang hồ sơ người 2.
  const savesBefore = log.saves.length;
  const commitsBefore = log.commits.length;
  const renderBefore = log.renderCalls;
  const mountsBefore = log.mounts;
  const cleanupsBefore = log.cleanups.length;
  log.profiler.length = 0;
  await act(async () => root.render(h(App, { userId: 2 })));

  const result = {
    variant,
    textOn2: textarea(),
    tabOn2: tab(),
    parentDraft: api.parentDraft,
    switchSaves: log.saves.slice(savesBefore),
    switchCommits: log.commits.slice(commitsBefore),
    switchRenderCalls: log.renderCalls - renderBefore,
    switchProfiler: [...log.profiler],
    switchMounts: log.mounts - mountsBefore,
    switchCleanups: log.cleanups.slice(cleanupsBefore),
  };
  result.leakedSaves = result.switchSaves.filter((s) => s.userId === 2 && s.text === TEXT_A).length;
  result.staleCommits = result.switchCommits.filter((c) => c.userId === 2 && c.domValue === TEXT_A).length;

  // Quay lại hồ sơ người 1: bản nháp còn không?
  await act(async () => root.render(h(App, { userId: 1 })));
  result.textBackOn1 = textarea();

  await act(async () => root.unmount());
  container.remove();
  return result;
}

const failures = [];
const expect = (cond, msg) => {
  if (!cond) failures.push(msg);
};

const variants = ['hien-tai', 'effect-trong-con', 'layout-effect-trong-con', 'key-commentbox', 'key-ca-trang', 'dieu-chinh-trong-render', 'nang-state'];
const r = {};
for (const v of variants) {
  r[v] = await scenario(v);
  const x = r[v];
  console.log(
    `[${v}] ô ở hồ sơ 2: "${x.textOn2}"; tab: ${x.tabOn2}; commit có userId=2 mà ô còn chữ của A: ${x.staleCommits}; ` +
      `lần autosave chữ của A vào bản nháp người 2: ${x.leakedSaves}; ` +
      `Profiler khi chuyển: [${x.switchProfiler.join(', ')}]; CommentBox mount mới: ${x.switchMounts}; lần gọi hàm CommentBox: ${x.switchRenderCalls}; ` +
      `quay lại hồ sơ 1: "${x.textBackOn1}"; cleanup autosave khi chuyển: ${JSON.stringify(x.switchCleanups)}`,
  );
}

// 1. Code hiện tại: effect ở cha có chạy (bản nháp ở cha về ''), nhưng ô vẫn giữ chữ của A
//    vì state nằm trong CommentBox, cùng component ở cùng vị trí. Autosave ghi chữ A cho người 2.
const cur = r['hien-tai'];
expect(cur.parentDraft === '', `hien-tai: effect ở cha phải đã reset bản nháp của cha về "", thấy "${cur.parentDraft}"`);
expect(cur.textOn2 === TEXT_A, `hien-tai: ô ở hồ sơ 2 phải còn chữ của A, thấy "${cur.textOn2}"`);
expect(cur.leakedSaves >= 1, 'hien-tai: autosave phải đã lưu chữ của A vào bản nháp người 2');
expect(cur.switchMounts === 0, `hien-tai: CommentBox không được mount lại (cùng vị trí, giữ state), thấy ${cur.switchMounts}`);

// 2. Bẫy: thêm effect trong con. Cuối cùng ô trống, nhưng có một commit với giá trị cũ,
//    autosave vẫn lưu chữ A cho người 2, và tốn thêm một lần commit.
const trap = r['effect-trong-con'];
expect(trap.textOn2 === '', `effect-trong-con: cuối cùng ô phải trống, thấy "${trap.textOn2}"`);
expect(trap.staleCommits === 1, `effect-trong-con: phải có đúng 1 commit userId=2 với chữ của A, thấy ${trap.staleCommits}`);
expect(trap.leakedSaves === 1, `effect-trong-con: autosave phải lưu chữ A cho người 2 đúng 1 lần, thấy ${trap.leakedSaves}`);
expect(trap.switchProfiler.length === 2, `effect-trong-con: phải có 2 commit khi chuyển, thấy ${trap.switchProfiler.length}`);

// 2b. Đổi sang useLayoutEffect: hết nháy (chưa kịp vẽ) nhưng vẫn có 1 commit với chữ của A trong DOM,
//     và autosave (useEffect) của commit đó vẫn chạy với chữ của A cho người 2.
const lay = r['layout-effect-trong-con'];
expect(lay.textOn2 === '', `layout-effect-trong-con: cuối cùng ô phải trống, thấy "${lay.textOn2}"`);
expect(lay.staleCommits === 1, `layout-effect-trong-con: phải còn 1 commit userId=2 với chữ của A, thấy ${lay.staleCommits}`);
expect(lay.leakedSaves === 1, `layout-effect-trong-con: autosave vẫn phải lưu chữ A cho người 2 đúng 1 lần, thấy ${lay.leakedSaves}`);

// 3. key trên CommentBox: mount mới, không có commit cũ, không rò bản nháp, tab vẫn giữ.
const kb = r['key-commentbox'];
expect(kb.textOn2 === '', `key-commentbox: ô phải trống, thấy "${kb.textOn2}"`);
expect(kb.staleCommits === 0 && kb.leakedSaves === 0, 'key-commentbox: không được có commit cũ hay autosave rò');
expect(kb.tabOn2 === 'gioi-thieu', `key-commentbox: tab phải được giữ "gioi-thieu", thấy "${kb.tabOn2}"`);
expect(kb.switchProfiler.length === 1, `key-commentbox: phải là 1 commit khi chuyển, thấy [${kb.switchProfiler}]`);
expect(kb.switchMounts === 1, `key-commentbox: CommentBox phải được mount mới 1 lần, thấy ${kb.switchMounts}`);
expect(
  kb.switchCleanups.some((c) => c.userId === 1 && c.text === TEXT_A),
  'key-commentbox: cleanup của CommentBox cũ phải thấy đúng userId=1 và chữ của A (chỗ flush bản nháp A)',
);

// 4. key trên cả trang: ô trống nhưng mất luôn tab người dùng đã chọn.
const kp = r['key-ca-trang'];
expect(kp.textOn2 === '' && kp.leakedSaves === 0, 'key-ca-trang: ô phải trống và không rò bản nháp');
expect(kp.tabOn2 === 'bai-viet', `key-ca-trang: tab phải bị reset về "bai-viet", thấy "${kp.tabOn2}"`);

// 5. Điều chỉnh state trong render: hàm CommentBox bị gọi 2 lần nhưng chỉ 1 commit, không có giá trị cũ.
const adj = r['dieu-chinh-trong-render'];
expect(adj.textOn2 === '' && adj.staleCommits === 0 && adj.leakedSaves === 0, 'dieu-chinh-trong-render: ô phải trống, không commit cũ, không rò');
expect(adj.switchProfiler.length === 1 && adj.switchMounts === 0, `dieu-chinh-trong-render: phải là 1 commit và không mount lại, thấy [${adj.switchProfiler}], mount ${adj.switchMounts}`);
expect(adj.switchRenderCalls === 2, `dieu-chinh-trong-render: hàm CommentBox phải được gọi 2 lần, thấy ${adj.switchRenderCalls}`);
expect(adj.tabOn2 === 'gioi-thieu', 'dieu-chinh-trong-render: tab phải được giữ');

// 6. Nâng state lên cha, giữ bản nháp theo userId: ô trống ở người 2, quay lại người 1 còn bản nháp.
const lift = r['nang-state'];
expect(lift.textOn2 === '' && lift.leakedSaves === 0, 'nang-state: ô phải trống ở người 2 và không rò');
expect(lift.textBackOn1 === TEXT_A, `nang-state: quay lại người 1 phải thấy lại bản nháp, thấy "${lift.textBackOn1}"`);
expect(kb.textBackOn1 === '', `key-commentbox: quay lại người 1 bản nháp đã mất (state bị hủy), thấy "${kb.textBackOn1}"`);

// ---------------------------------------------------------------------------------------------
// Phần 2: autosave có debounce 1000 ms, như ràng buộc của đề. Đồng hồ giả (không dùng thời gian máy)
// nên kết quả tất định. "Server" ghi lại mọi request lưu nháp: { userId, text, at }.
// Kịch bản: gõ 5 phím cách nhau 100 ms (t = 0..400), rồi
//   - chuyen: chuyển sang hồ sơ 2 lúc t = 500 (trước khi debounce kịp bắn), chờ thêm 3000 ms;
//   - dung-go: không chuyển, chờ 1500 ms để debounce bắn (đo số request khi người dùng ngừng gõ).
// ---------------------------------------------------------------------------------------------
const DEBOUNCE_MS = 1000;
const KEYS = ['C', 'Ch', 'Chào', 'Chào anh A,', TEXT_A];

function makeClock() {
  let now = 0;
  let seq = 0;
  const timers = new Map();
  return {
    get now() {
      return now;
    },
    setTimeout(fn, ms) {
      const id = ++seq;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next[1].at)) next = [id, t];
        if (!next) break;
        timers.delete(next[0]);
        now = next[1].at;
        next[1].fn();
      }
      now = end;
    },
  };
}

function makeDebounceHarness(variant, clock, router, requests) {
  const api = {};
  // Request mang userId lấy từ closure lúc gõ (đúng) ...
  const saveWithUserId = (userId, text) => requests.push({ userId, text, at: clock.now });
  // ... hoặc dựng URL từ route hiện tại lúc request được gửi đi (sai: route đã là người 2).
  const saveByRoute = (text) => requests.push({ userId: router.userId, text, at: clock.now });

  function CommentBox({ userId }) {
    const [text, setText] = useState('');
    const textRef = useRef(''); // chữ mới nhất, ghi trong event handler, không ghi trong lúc render
    const lastSaved = useRef('');
    const debounced = useRef(null);
    api.type = (t) => {
      textRef.current = t;
      setText(t);
    };

    // Bẫy cũ: reset bằng effect trong con (không có key), autosave debounce hủy timer trong cleanup.
    useEffect(() => {
      if (variant === 'effect-reset-debounce') setText('');
    }, [userId]);

    if (variant === 'effect-reset-debounce') {
      useEffect(() => {
        if (text === lastSaved.current) return;
        const id = clock.setTimeout(() => {
          saveWithUserId(userId, text);
          lastSaved.current = text;
        }, DEBOUNCE_MS);
        return () => clock.clearTimeout(id);
      }, [userId, text]);
    }

    // Key + hàm debounce tạo một lần, không hủy khi unmount, URL lấy từ route lúc bắn.
    if (variant === 'key-debounce-khong-huy') {
      if (debounced.current === null) {
        let timer = 0;
        debounced.current = (t) => {
          clock.clearTimeout(timer);
          timer = clock.setTimeout(() => saveByRoute(t), DEBOUNCE_MS);
        };
      }
      useEffect(() => {
        if (text !== '') debounced.current(text);
      }, [text]);
    }

    // Key + flush trong cleanup của effect [userId, text]: cleanup chạy mỗi lần text đổi.
    if (variant === 'key-flush-moi-phim') {
      useEffect(() => {
        if (text === lastSaved.current) return;
        const id = clock.setTimeout(() => {
          saveWithUserId(userId, text);
          lastSaved.current = text;
        }, DEBOUNCE_MS);
        return () => {
          clock.clearTimeout(id);
          if (text !== lastSaved.current) {
            saveWithUserId(userId, text); // "flush" — nhưng chạy ở mọi phím gõ
            lastSaved.current = text;
          }
        };
      }, [userId, text]);
    }

    // Đúng: key + debounce hủy timer khi text đổi, flush riêng trong cleanup của effect chỉ phụ thuộc
    // userId (với key, userId không đổi trong một instance, nên cleanup này chỉ chạy khi unmount).
    if (variant === 'key-flush-khi-unmount') {
      useEffect(() => {
        if (text === lastSaved.current) return;
        const id = clock.setTimeout(() => {
          saveWithUserId(userId, text);
          lastSaved.current = text;
        }, DEBOUNCE_MS);
        return () => clock.clearTimeout(id);
      }, [userId, text]);
      useEffect(() => {
        return () => {
          if (textRef.current !== lastSaved.current) {
            saveWithUserId(userId, textRef.current); // userId của chính instance này (người 1)
            lastSaved.current = textRef.current;
          }
        };
      }, [userId]);
    }

    return h('textarea', { value: text, onChange: (e) => api.type(e.target.value) });
  }

  function App({ userId }) {
    if (variant === 'effect-reset-debounce') return h(CommentBox, { userId });
    return h(CommentBox, { key: userId, userId });
  }
  return { api, App };
}

async function debounceScenario(variant, mode) {
  const clock = makeClock();
  const router = { userId: 1 };
  const requests = [];
  const { api, App } = makeDebounceHarness(variant, clock, router, requests);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => root.render(h(App, { userId: 1 })));
  for (let i = 0; i < KEYS.length; i++) {
    if (i > 0) await act(async () => clock.advance(100));
    await act(async () => api.type(KEYS[i]));
  }
  const whileTyping = requests.length; // t = 400, ngay sau phím cuối

  if (mode === 'chuyen') {
    await act(async () => clock.advance(100)); // t = 500
    router.userId = 2;
    await act(async () => root.render(h(App, { userId: 2 })));
    await act(async () => clock.advance(3000));
  } else {
    await act(async () => clock.advance(1500));
  }
  await act(async () => root.unmount());
  container.remove();
  return {
    whileTyping,
    requests,
    leaked: requests.filter((q) => q.userId === 2 && q.text === TEXT_A).length,
    savedForA: requests.filter((q) => q.userId === 1 && q.text === TEXT_A).length,
  };
}

const dVariants = ['effect-reset-debounce', 'key-debounce-khong-huy', 'key-flush-moi-phim', 'key-flush-khi-unmount'];
const d = {};
for (const v of dVariants) {
  d[v] = { chuyen: await debounceScenario(v, 'chuyen'), dungGo: await debounceScenario(v, 'dung-go') };
  const { chuyen: c, dungGo: s } = d[v];
  console.log(
    `[debounce ${v}] request trong lúc gõ 5 phím: ${c.whileTyping}; ngừng gõ 1500 ms: ${s.requests.length} request; ` +
      `chuyển hồ sơ lúc t=500: request chữ của A cho người 2: ${c.leaked}, request chữ của A cho người 1: ${c.savedForA}; ` +
      `mọi request khi chuyển: ${JSON.stringify(c.requests)}`,
  );
}

// 7. Bẫy cũ + debounce hủy timer: lần lưu rỗng thay lần lưu chữ cũ nên không rò, nhưng bản nháp của A mất luôn.
const er = d['effect-reset-debounce'].chuyen;
expect(er.leaked === 0, `effect-reset-debounce: debounce hủy timer phải che được lần lưu chữ A cho người 2, thấy ${er.leaked}`);
expect(er.savedForA === 0, `effect-reset-debounce: bản nháp của A phải không được lưu (mất), thấy ${er.savedForA}`);

// 8. Key không chặn được timer cũ: timer không hủy khi unmount, URL dựng từ route lúc bắn → rò cho người 2.
const kn = d['key-debounce-khong-huy'].chuyen;
expect(kn.leaked === 1, `key-debounce-khong-huy: dù có key, timer cũ phải gửi chữ A dưới người 2 đúng 1 lần, thấy ${kn.leaked}`);

// 9. Flush trong cleanup của effect [userId, text]: cleanup chạy ở mỗi phím gõ, debounce mất tác dụng.
const fm = d['key-flush-moi-phim'];
expect(fm.chuyen.whileTyping === KEYS.length - 1, `key-flush-moi-phim: phải có ${KEYS.length - 1} request trong lúc gõ, thấy ${fm.chuyen.whileTyping}`);
expect(fm.chuyen.leaked === 0, 'key-flush-moi-phim: không được rò cho người 2');

// 10. Đúng: 0 request trong lúc gõ, 1 request khi ngừng gõ, chuyển hồ sơ thì flush đúng 1 lần dưới người 1, 0 rò.
const fu = d['key-flush-khi-unmount'];
expect(fu.chuyen.whileTyping === 0, `key-flush-khi-unmount: không được có request trong lúc gõ, thấy ${fu.chuyen.whileTyping}`);
expect(fu.dungGo.requests.length === 1 && fu.dungGo.requests[0].text === TEXT_A, `key-flush-khi-unmount: ngừng gõ phải có đúng 1 request mang chữ cuối, thấy ${JSON.stringify(fu.dungGo.requests)}`);
expect(fu.chuyen.leaked === 0, `key-flush-khi-unmount: không được rò cho người 2, thấy ${fu.chuyen.leaked}`);
expect(fu.chuyen.savedForA === 1 && fu.chuyen.requests.length === 1, `key-flush-khi-unmount: phải flush đúng 1 request chữ A dưới người 1, thấy ${JSON.stringify(fu.chuyen.requests)}`);

if (failures.length) {
  for (const f of failures) console.log(`✗ ${f}`);
  process.exit(1);
}
console.log(
  '✓ Repro react-02 đạt kỳ vọng: effect ở cha không reset state của con cùng vị trí; effect hay layout effect trong con vẫn để lại 1 commit cũ và rò bản nháp; key trên CommentBox reset sạch mà giữ tab; key cả trang mất tab; điều chỉnh trong render 1 commit; nâng state giữ được bản nháp theo người; debounce: key không chặn timer cũ dựng URL từ route, flush trong cleanup theo text phá debounce, flush khi unmount với userId của A thì 0 rò',
);
