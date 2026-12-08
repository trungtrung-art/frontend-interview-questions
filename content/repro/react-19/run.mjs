// Repro react-19: "use client" là ranh giới module, không phải ranh giới component.
// Phần 1 dựng một app nhỏ theo ba cách đặt "use client", tìm module client theo quy tắc của react.dev
// (module có "use client" được import từ code server là ranh giới; nó và mọi phụ thuộc bắc cầu là code client),
// rồi build các module client bằng Vite thật (có trong package.json của repo) để đo bundle client.
// Phần 2 chạy Node với điều kiện export "react-server" (môi trường của Server Components) để xem
// React export những gì ở đó.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát 0, sai thì in ✗ và thoát 1.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, relative, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const loi = [];
const kiem = (dk, msg) => { if (!dk) loi.push(msg); };

// ---------- Mã nguồn app mẫu ----------
// Thư viện "nặng" giả lập (vai trò thư viện render markdown/tô màu code): một bảng lớn được dùng thật.
function taoThuVienNang() {
  const dong = [];
  for (let i = 0; i < 1500; i++) dong.push(`  ['tu-khoa-${i}', 'quy-tac-thay-the-so-${i}-cho-markdown']`);
  return `const BANG = new Map([\n${dong.join(',\n')}\n]);\n` +
    `export function renderMarkdown(src) {\n` +
    `  return src.split(' ').map((w) => BANG.get(w) ?? w).join(' ');\n}\n`;
}

const CHUNG = {
  'lib/markdown-nang.js': taoThuVienNang(),
  // Không có directive: là Server Component nếu chỉ được import từ code server.
  'BaiViet.jsx': `import { renderMarkdown } from './lib/markdown-nang.js';
export default function BaiViet({ src }) {
  return <article>{renderMarkdown(src)}</article>;
}
`,
  'MenuDieuHuong.jsx': `export default function MenuDieuHuong() {
  return <nav><a href="/">Trang chủ</a><a href="/bai-viet">Bài viết</a></nav>;
}
`,
  // Điểm vào phía server (vai trò page/route của framework).
  'page.jsx': `import Layout from './Layout.jsx';
export default function Page() {
  return <Layout />;
}
`,
};

const BIEN_THE = {
  // Bẫy: thêm "use client" vào cả layout vì cần một useState cho nút thu gọn sidebar.
  'use-client-o-layout': {
    'Layout.jsx': `'use client';
import { useState } from 'react';
import BaiViet from './BaiViet.jsx';
import MenuDieuHuong from './MenuDieuHuong.jsx';
export default function Layout() {
  const [mo, setMo] = useState(true);
  return (
    <div>
      <button onClick={() => setMo(!mo)}>Thu gọn</button>
      {mo && <MenuDieuHuong />}
      <BaiViet src="tu-khoa-1 tu-khoa-2" />
    </div>
  );
}
`,
  },
  // Cách đúng: đẩy ranh giới xuống lá. Layout vẫn là server, chỉ khung thu gọn là client,
  // phần server truyền vào qua children và một prop JSX.
  'day-ranh-gioi-xuong-la': {
    'Layout.jsx': `import KhungThuGon from './KhungThuGon.jsx';
import BaiViet from './BaiViet.jsx';
import MenuDieuHuong from './MenuDieuHuong.jsx';
export default function Layout() {
  return (
    <KhungThuGon sidebar={<MenuDieuHuong />}>
      <BaiViet src="tu-khoa-1 tu-khoa-2" />
    </KhungThuGon>
  );
}
`,
    'KhungThuGon.jsx': `'use client';
import { useState } from 'react';
export default function KhungThuGon({ sidebar, children }) {
  const [mo, setMo] = useState(true);
  return (
    <div>
      <button onClick={() => setMo(!mo)}>Thu gọn</button>
      {mo && sidebar}
      {children}
    </div>
  );
}
`,
  },
  // Sai kiểu khác: khung client nhỏ nhưng tự import component server thay vì nhận qua children.
  'client-import-component-server': {
    'Layout.jsx': `import KhungThuGon from './KhungThuGon.jsx';
export default function Layout() {
  return <KhungThuGon />;
}
`,
    'KhungThuGon.jsx': `'use client';
import { useState } from 'react';
import BaiViet from './BaiViet.jsx';
import MenuDieuHuong from './MenuDieuHuong.jsx';
export default function KhungThuGon() {
  const [mo, setMo] = useState(true);
  return (
    <div>
      <button onClick={() => setMo(!mo)}>Thu gọn</button>
      {mo && <MenuDieuHuong />}
      <BaiViet src="tu-khoa-1 tu-khoa-2" />
    </div>
  );
}
`,
  },
};

// ---------- Tìm module client theo quy tắc của react.dev ----------
const RE_DIRECTIVE = /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*(['"])use client\1/;
const RE_IMPORT = /^\s*import\s+[^'"]*?from\s+['"](\.{1,2}\/[^'"]+)['"]/gm;

function timDiemVaoClient(root, entry) {
  const daXem = new Set();
  const diemVaoClient = [];
  const duyet = (file) => {
    if (daXem.has(file)) return;
    daXem.add(file);
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(RE_IMPORT)) {
      const dich = resolve(dirname(file), m[1]);
      const srcDich = readFileSync(dich, 'utf8');
      // Module có "use client" được import từ code server: ranh giới. Không duyệt tiếp ở phía server.
      if (RE_DIRECTIVE.test(srcDich)) { if (!diemVaoClient.includes(dich)) diemVaoClient.push(dich); }
      else duyet(dich);
    }
  };
  duyet(join(root, entry));
  return diemVaoClient;
}

// ---------- Build bundle client bằng Vite thật ----------
const { build } = await import('vite');

async function buildClient(root, entries) {
  const input = Object.fromEntries(entries.map((f, i) => [`client-${i}`, f]));
  const out = await build({
    configFile: false,
    root,
    logLevel: 'silent',
    build: {
      write: false,
      minify: true,
      modulePreload: false,
      rollupOptions: {
        input,
        preserveEntrySignatures: 'strict',
        external: (id) => id === 'react' || id.startsWith('react/'),
      },
    },
  });
  const outputs = Array.isArray(out) ? out : [out];
  let bytes = 0;
  const modules = new Set();
  for (const o of outputs) {
    for (const item of o.output) {
      if (item.type !== 'chunk') continue;
      bytes += Buffer.byteLength(item.code, 'utf8');
      for (const id of item.moduleIds) {
        const rel = relative(root, id.split('?')[0]).split(sep).join('/');
        if (!rel.startsWith('..')) modules.add(rel);
      }
    }
  }
  return { bytes, modules: [...modules].sort() };
}

const ketQua = {};
const goc = mkdtempSync(join(tmpdir(), 'repro-react-19-'));
try {
  for (const [ten, rieng] of Object.entries(BIEN_THE)) {
    const root = join(goc, ten);
    for (const [file, src] of Object.entries({ ...CHUNG, ...rieng })) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), src);
    }
    const entries = timDiemVaoClient(root, 'page.jsx');
    const { bytes, modules } = await buildClient(root, entries);
    const diemVao = entries.map((f) => relative(root, f).split(sep).join('/'));
    ketQua[ten] = { diemVao, modules, bytes };
    console.log(`[${ten}] điểm vào client: ${diemVao.join(', ')}; module trong bundle client: ${modules.join(', ')}; ${bytes} byte (đã minify, chưa gzip, không tính react)`);
  }
} finally {
  rmSync(goc, { recursive: true, force: true });
}

const A = ketQua['use-client-o-layout'];
const C = ketQua['day-ranh-gioi-xuong-la'];
const D = ketQua['client-import-component-server'];
const NANG = 'lib/markdown-nang.js';

kiem(A.diemVao.join() === 'Layout.jsx', `use-client-o-layout: điểm vào client phải là Layout.jsx, thấy ${A.diemVao.join()}`);
for (const m of ['Layout.jsx', 'BaiViet.jsx', 'MenuDieuHuong.jsx', NANG]) {
  kiem(A.modules.includes(m), `use-client-o-layout: ${m} (phụ thuộc bắc cầu, không có directive) phải nằm trong bundle client`);
}
kiem(C.diemVao.join() === 'KhungThuGon.jsx', `day-ranh-gioi-xuong-la: điểm vào client phải là KhungThuGon.jsx, thấy ${C.diemVao.join()}`);
kiem(C.modules.join() === 'KhungThuGon.jsx', `day-ranh-gioi-xuong-la: bundle client chỉ được có KhungThuGon.jsx, thấy ${C.modules.join()}`);
for (const m of ['BaiViet.jsx', 'MenuDieuHuong.jsx']) {
  kiem(D.modules.includes(m), `client-import-component-server: ${m} bị import từ module client nên phải thành code client`);
}
kiem(D.modules.includes(NANG), `client-import-component-server: ${NANG} phải bị kéo vào bundle client`);
kiem(A.bytes > 20 * C.bytes, `use-client-o-layout phải lớn hơn 20 lần day-ranh-gioi-xuong-la, thấy ${A.bytes} so với ${C.bytes} byte`);
kiem(D.bytes > 20 * C.bytes, `client-import-component-server phải lớn hơn 20 lần day-ranh-gioi-xuong-la, thấy ${D.bytes} so với ${C.bytes} byte`);

// ---------- Phần 2: React dưới điều kiện "react-server" ----------
const doc = (dieuKien) => {
  const args = [...(dieuKien ? [`--conditions=${dieuKien}`] : []), '--input-type=module', '-e',
    "const m = await import('react'); const R = m.default ?? m; " +
    "console.log(JSON.stringify(Object.fromEntries(['useState','useEffect','useContext','createContext','useReducer','use','cache','useId'].map(k => [k, typeof R[k]]))));"];
  const r = spawnSync(process.execPath, args, { cwd: here, encoding: 'utf8' });
  if (r.status !== 0) { loi.push(`Node với điều kiện ${dieuKien ?? 'mặc định'} lỗi: ${r.stderr}`); return {}; }
  return JSON.parse(r.stdout.trim());
};
const server = doc('react-server');
const client = doc(null);
console.log(`[react-server] ${JSON.stringify(server)}`);
console.log(`[mặc định]    ${JSON.stringify(client)}`);
for (const k of ['useState', 'useEffect', 'useContext', 'createContext', 'useReducer']) {
  kiem(server[k] === 'undefined', `react-server: ${k} phải không được export, thấy ${server[k]}`);
  kiem(client[k] === 'function', `mặc định: ${k} phải là function, thấy ${client[k]}`);
}
for (const k of ['use', 'cache', 'useId']) kiem(server[k] === 'function', `react-server: ${k} phải có, thấy ${server[k]}`);

if (loi.length) {
  for (const l of loi) console.log(`✗ ${l}`);
  process.exit(1);
}
console.log(`✓ Repro react-19 đạt kỳ vọng: "use client" ở layout kéo cả BaiViet, MenuDieuHuong và thư viện nặng vào bundle client (${A.bytes} byte); đẩy ranh giới xuống KhungThuGon và truyền phần server qua children chỉ còn ${C.bytes} byte; module client tự import component server thì kéo lại tất cả (${D.bytes} byte); dưới điều kiện react-server, React không export useState, useEffect, useContext, createContext, useReducer`);
