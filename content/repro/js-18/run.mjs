// Repro js-18: promise bị reject mà không ai bắt làm Node tự thoát.
// Mỗi kịch bản chạy trong một process con riêng (process.execPath), nên process của repro không bị ảnh hưởng.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in "✗ ..." và thoát 1.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('./app.mjs', import.meta.url));
const loi = [];
const kiem = (dieuKien, moTa) => {
  if (!dieuKien) loi.push(moTa);
};

// ---------- tiện ích ----------
function chayCon(args, { timeoutMs = 15000 } = {}) {
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  const choStdout = [];
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    stdout += d;
    for (const w of [...choStdout]) {
      const m = stdout.match(w.re);
      if (m) {
        choStdout.splice(choStdout.indexOf(w), 1);
        w.resolve(m);
      }
    }
  });
  child.stderr.on('data', (d) => (stderr += d));
  const killer = setTimeout(() => child.kill(), timeoutMs);
  const thoat = new Promise((resolve) =>
    child.on('exit', (code, signal) => {
      clearTimeout(killer);
      resolve({ code, signal });
    }),
  );
  return {
    child,
    thoat,
    get stdout() {
      return stdout;
    },
    get stderr() {
      return stderr;
    },
    cho(re) {
      const m = stdout.match(re);
      if (m) return Promise.resolve(m);
      return new Promise((resolve) => choStdout.push({ re, resolve }));
    },
  };
}

async function goi(port, path) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`);
    return { status: res.status, body: await res.text() };
  } catch (err) {
    return { loi: err.cause?.code ?? err.name };
  }
}

// Một đoạn code nhỏ chạy bằng node -e, giữ process sống 300 ms để thấy nó có bị giết sớm hay không.
async function chayDoan(code, flags = []) {
  const p = chayCon([...flags, '-e', code]);
  const { code: exitCode } = await p.thoat;
  return { exitCode, stdout: p.stdout, stderr: p.stderr };
}
const giuSong = "setTimeout(() => console.log('van-song'), 300);";
const hamLoi = "async function ghiAudit() { await null; throw new Error('audit service down'); }";

// ---------- 1. Server: mặc định, chỉ log, tắt êm ----------
async function kichBanServer(cheDo) {
  const p = chayCon([APP, cheDo]);
  const [, port] = await p.cho(/port (\d+)/);
  const slow = goi(port, '/slow'); // request chậm đang chạy dở
  await p.cho(/slow-started/);
  const boom = await goi(port, '/boom'); // kích hoạt promise trôi nổi
  const ketQua = { boom, slow: await slow };
  if (cheDo === 'chi-log') {
    await new Promise((r) => setTimeout(r, 100));
    ketQua.state = await goi(port, '/state');
    ketQua.sauDo = await goi(port, '/slow');
    p.child.kill();
  } else {
    ketQua.sauKhiTat = await goi(port, '/state');
  }
  const t = await p.thoat;
  ketQua.exitCode = t.code;
  ketQua.stdout = p.stdout;
  ketQua.stderr = p.stderr;
  return ketQua;
}

const md = await kichBanServer('mac-dinh');
console.log(
  `[mặc định] /boom trả ${md.boom.status}; request /slow đang chạy dở: ${md.slow.loi ?? md.slow.status}; ` +
    `mã thoát ${md.exitCode}; stderr có "audit service down": ${md.stderr.includes('audit service down')}`,
);
kiem(md.boom.status === 202, 'mặc định: /boom phải trả 202 trước khi promise reject');
kiem(md.exitCode === 1, `mặc định: process phải thoát mã 1, thấy ${md.exitCode}`);
kiem(md.slow.loi !== undefined, 'mặc định: request /slow đang chạy dở phải bị cắt khi process chết');
kiem(md.stderr.includes('audit service down'), 'mặc định: stderr phải có thông điệp lỗi');
kiem(md.sauKhiTat.loi !== undefined, 'mặc định: sau khi process chết, request mới phải lỗi kết nối');

const cl = await kichBanServer('chi-log');
console.log(
  `[chỉ log] /slow: ${cl.slow.status}; process vẫn phục vụ request mới: ${cl.sauDo.status}; ` +
    `cờ dangGhiAudit còn kẹt: ${cl.state.body}; log: ${cl.stderr.includes('[chi-log] unhandled rejection: audit service down')}`,
);
kiem(cl.slow.status === 200, 'chỉ log: /slow phải xong');
kiem(cl.sauDo.status === 200, 'chỉ log: process phải còn phục vụ request mới');
kiem(cl.state.body === 'true', 'chỉ log: cờ trạng thái phải bị kẹt ở true (trạng thái không chắc chắn)');
kiem(cl.stderr.includes('[chi-log] unhandled rejection: audit service down'), 'chỉ log: phải có dòng log');

const te = await kichBanServer('tat-em');
console.log(
  `[tắt êm] /slow đang chạy dở: ${te.slow.status} "${te.slow.body}"; request mới sau khi tắt: ${te.sauKhiTat.loi ?? te.sauKhiTat.status}; ` +
    `mã thoát ${te.exitCode}; đóng êm: ${te.stdout.includes('closed-gracefully')}; buộc thoát: ${te.stderr.includes('forced-exit')}`,
);
kiem(te.slow.status === 200 && te.slow.body === 'slow ok', 'tắt êm: request /slow đang chạy dở phải xong bình thường');
kiem(te.exitCode === 1, `tắt êm: mã thoát phải là 1, thấy ${te.exitCode}`);
kiem(te.stdout.includes('closed-gracefully'), 'tắt êm: server.close() phải gọi callback');
kiem(!te.stderr.includes('forced-exit'), 'tắt êm: không được phải dùng tới lưới an toàn process.exit');
kiem(te.sauKhiTat.loi !== undefined, 'tắt êm: request mới sau khi tắt phải bị từ chối');

// ---------- 2. Những cách "sửa" sai ----------
const tc = await chayDoan(
  `${hamLoi} try { ghiAudit(); } catch (e) { console.log('da-bat'); } ${giuSong}`,
);
console.log(`[try/catch quanh lời gọi không await] mã thoát ${tc.exitCode}; catch chạy: ${tc.stdout.includes('da-bat')}`);
kiem(tc.exitCode === 1 && !tc.stdout.includes('da-bat'), 'try/catch không await: catch không được chạy, process phải thoát 1');

const vd = await chayDoan(`${hamLoi} void ghiAudit(); ${giuSong}`);
console.log(`[void ghiAudit()] mã thoát ${vd.exitCode}; còn sống tới 300 ms: ${vd.stdout.includes('van-song')}`);
kiem(vd.exitCode === 1 && !vd.stdout.includes('van-song'), 'void: phải vẫn là unhandled rejection, thoát 1');

const aw = await chayDoan(
  `${hamLoi} (async () => { try { await ghiAudit(); } catch (e) { console.log('da-bat'); } })(); ${giuSong}`,
);
console.log(`[try/catch + await] mã thoát ${aw.exitCode}; catch chạy: ${aw.stdout.includes('da-bat')}`);
kiem(aw.exitCode === 0 && aw.stdout.includes('da-bat'), 'await trong try: catch phải chạy, thoát 0');

// ---------- 3. Gắn handler muộn ----------
const muonMicro = await chayDoan(
  `const p = Promise.reject(new Error('x')); queueMicrotask(() => p.catch(() => console.log('da-bat'))); ${giuSong}`,
);
const muonTimer = await chayDoan(
  `const p = Promise.reject(new Error('x')); setTimeout(() => p.catch(() => console.log('da-bat')), 0); ${giuSong}`,
);
console.log(
  `[gắn .catch trong microtask] mã thoát ${muonMicro.exitCode}; [gắn .catch trong setTimeout 0] mã thoát ${muonTimer.exitCode}, catch chạy: ${muonTimer.stdout.includes('da-bat')}`,
);
kiem(muonMicro.exitCode === 0, 'gắn handler trong microtask cùng lượt: không được tính là unhandled');
kiem(muonTimer.exitCode === 1 && !muonTimer.stdout.includes('da-bat'), 'gắn handler ở setTimeout 0: đã quá muộn, process phải chết trước');

// ---------- 3b. Stack trace có chỉ ra nơi gọi không? ----------
// Stack trace async của V8 chỉ dựng lại được qua các điểm await: lời gọi không await không để lại khung "at async <nơi gọi>".
const stTroi = await chayDoan(`${hamLoi} async function xuLyDonHang() { ghiAudit(); } xuLyDonHang(); ${giuSong}`);
const stAwait = await chayDoan(`${hamLoi} async function xuLyDonHang() { await ghiAudit(); } xuLyDonHang(); ${giuSong}`);
console.log(
  `[stack trace] gọi không await có khung "at async xuLyDonHang": ${stTroi.stderr.includes('at async xuLyDonHang')}; ` +
    `gọi có await: ${stAwait.stderr.includes('at async xuLyDonHang')}`,
);
kiem(stTroi.exitCode === 1 && !/at (async )?xuLyDonHang/.test(stTroi.stderr),'stack trace của promise trôi nổi không được nhắc tới nơi gọi');
kiem(stAwait.exitCode === 1 && stAwait.stderr.includes('at async xuLyDonHang'), 'stack trace khi có await phải có khung at async xuLyDonHang');

// ---------- 4. Các chế độ --unhandled-rejections ----------
const doanLoi = `${hamLoi} ghiAudit(); ${giuSong}`;
const hook = "process.on('unhandledRejection', (r) => console.log('hook:' + r.message));";
const che = {};
for (const [ten, flags, code] of [
  ['throw (mặc định), không hook', [], doanLoi],
  ['throw (mặc định), có hook', [], hook + doanLoi],
  ['strict, có hook', ['--unhandled-rejections=strict'], hook + doanLoi],
  ['warn, không hook', ['--unhandled-rejections=warn'], doanLoi],
  ['warn-with-error-code, không hook', ['--unhandled-rejections=warn-with-error-code'], doanLoi],
]) {
  const r = await chayDoan(code, flags);
  che[ten] = r;
  console.log(
    `[${ten}] mã thoát ${r.exitCode}; còn sống tới 300 ms: ${r.stdout.includes('van-song')}; hook chạy: ${r.stdout.includes('hook:')}`,
  );
}
kiem(che['throw (mặc định), không hook'].exitCode === 1, 'throw không hook: thoát 1');
kiem(
  che['throw (mặc định), có hook'].exitCode === 0 && che['throw (mặc định), có hook'].stdout.includes('van-song'),
  'throw có hook: hook nuốt lỗi, process sống tiếp, thoát 0',
);
kiem(
  che['strict, có hook'].exitCode === 1 && !che['strict, có hook'].stdout.includes('van-song'),
  'strict có hook: vẫn thành uncaught exception, thoát 1',
);
kiem(
  che['warn, không hook'].exitCode === 0 && che['warn, không hook'].stdout.includes('van-song'),
  'warn: chỉ cảnh báo, sống tiếp, thoát 0',
);
kiem(
  che['warn-with-error-code, không hook'].exitCode === 1 && che['warn-with-error-code, không hook'].stdout.includes('van-song'),
  'warn-with-error-code: sống tiếp tới hết nhưng thoát 1',
);

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log(
  `✓ Repro js-18 đạt kỳ vọng (Node ${process.version}): mặc định process chết và cắt request đang chạy; chỉ log thì sống tiếp với trạng thái kẹt; ` +
    'tắt êm cho request đang chạy xong rồi thoát 1; try/catch không await và void không bắt được; gắn handler ở setTimeout 0 là quá muộn; ' +
    'stack trace của promise trôi nổi không có nơi gọi; ' +
    'strict vẫn chết dù có hook; warn sống tiếp, warn-with-error-code sống tiếp nhưng thoát 1',
);
