import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import MiniSearch from 'minisearch';
import { describe, expect, it } from 'vitest';
import { SEARCH_OPTIONS } from '../../shared/search-options';
import { buildContent, formatError } from './build';
import { buildOnTap, doiLink, idMuc, slugGithub, type NguCanhOnTap } from './on-tap';
import type { Area } from './types';

const AREAS: Area[] = [
  { id: 'react', vi: 'React và framework', en: 'React & frameworks', nhom: 'loi-frontend', tang: 'sau', 'thu-tu': 4 },
  {
    id: 'js-runtime',
    vi: 'JavaScript và runtime',
    en: 'JavaScript & runtime',
    nhom: 'loi-frontend',
    tang: 'sau',
    'thu-tu': 1,
  },
];

function thuMuc(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'on-tap-'));
  for (const [f, s] of Object.entries(files)) writeFileSync(join(dir, f), s);
  return dir;
}

const REACT = `# Ôn React

Mở đầu, xem [mục cuối](#14-thuật-ngữ-anhviệt).

## Mục lục

1. [Quản lý state](#8-quản-lý-state-context-store-ngoài-server-state)

## 8. Quản lý state: Context, store ngoài, server state

### Cốt lõi

Đoạn đầu của mục cốt lõi.

Đoạn thứ hai không vào tìm kiếm.

### Sơ đồ

\`\`\`mermaid
flowchart LR
  A["a < b"] --> B
\`\`\`

## 14. Thuật ngữ Anh–Việt

### Cốt lõi

| Thuật ngữ | Nghĩa |
| --- | --- |
| \`useEffect\` | Effect |

Xem [event loop](js-runtime.md#1-event-loop), [trang JS](on-tap/js-runtime.md), [câu](../content/cau-hoi/react/react-01.md) và [react.dev](https://react.dev).
`;

const JS = `# Ôn JS

## 1. Event loop

Nội dung.
`;

describe('slugGithub và idMuc', () => {
  it('giống slug của GitHub: bỏ dấu câu, giữ chữ có dấu, khoảng trắng thành -', () => {
    expect(slugGithub('8. Quản lý state: Context, store ngoài, server state')).toBe(
      '8-quản-lý-state-context-store-ngoài-server-state',
    );
    expect(slugGithub('14. Thuật ngữ Anh–Việt')).toBe('14-thuật-ngữ-anhviệt');
    expect(slugGithub('Trình duyệt: task → microtask → rendering')).toBe('trình-duyệt-task--microtask--rendering');
  });

  it('id là ASCII, ổn định: heading và neo GitHub (kể cả dạng NFD hay đã mã hoá URL) ra cùng id', () => {
    expect(idMuc('14. Thuật ngữ Anh–Việt')).toBe('14-thuat-ngu-anhviet');
    expect(idMuc('14-thuật-ngữ-anhviệt')).toBe('14-thuat-ngu-anhviet');
    expect(idMuc('14-thuật-ngữ-anhviệt'.normalize('NFD'))).toBe('14-thuat-ngu-anhviet');
    expect(idMuc('Đọc sâu')).toBe('doc-sau');
    expect(idMuc('useEffect và cleanup')).toBe('useeffect-va-cleanup');
  });
});

describe('doiLink', () => {
  const ctx: NguCanhOnTap = {
    cauIds: new Set(['react-01']),
    idTheoMang: new Map([
      ['react', new Set(['muc-a'])],
      ['js-runtime', new Set(['1-event-loop'])],
    ]),
  };

  it.each([
    ['#muc-a', '#/on-tap/react?muc=muc-a'],
    ['js-runtime.md', '#/on-tap/js-runtime'],
    ['./js-runtime.md', '#/on-tap/js-runtime'],
    ['on-tap/js-runtime.md', '#/on-tap/js-runtime'],
    ['../on-tap/js-runtime.md#1-event-loop', '#/on-tap/js-runtime?muc=1-event-loop'],
    ['../content/cau-hoi/react/react-01.md', '#/cau/react-01'],
    ['https://react.dev/learn', 'https://react.dev/learn'],
    ['mailto:a@b.c', 'mailto:a@b.c'],
  ])('%s → %s', (href, dich) => {
    expect(doiLink(href, 'react', ctx)).toEqual({ href: dich });
  });

  it.each([
    ['#khong-co', 'không có mục "#khong-co"'],
    ['backend.md', 'không có trang ôn on-tap/backend.md'],
    ['js-runtime.md#sai', 'trang ôn "js-runtime" không có mục "#sai"'],
    ['../content/cau-hoi/react/khong-co.md', 'không có câu hỏi id "khong-co"'],
    ['javascript:alert(1)', 'giao thức không được phép'],
    ['../docs/x.txt', 'không đổi được'],
  ])('%s là lỗi', (href, loi) => {
    const r = doiLink(href, 'react', ctx);
    expect('loi' in r && r.loi).toContain(loi);
  });
});

describe('buildOnTap', () => {
  it('render HTML, lập mục lục ##/###, id trùng thì thêm hậu tố, đổi mọi loại link', () => {
    const dir = thuMuc({ 'react.md': REACT, 'js-runtime.md': JS });
    const { trang, errors } = buildOnTap(dir, AREAS, new Set(['react-01']));
    expect(errors.map(formatError)).toEqual([]);
    // Theo thứ tự mảng (thu-tu), không theo tên file.
    expect(trang.map((t) => t.meta.mang)).toEqual(['js-runtime', 'react']);

    const r = trang[1];
    expect(r.meta.tieuDe).toBe('Ôn React');
    expect(r.meta.mucLuc).toEqual([
      {
        cap: 2,
        id: '8-quan-ly-state-context-store-ngoai-server-state',
        tieuDe: '8. Quản lý state: Context, store ngoài, server state',
      },
      { cap: 3, id: 'cot-loi', tieuDe: 'Cốt lõi' },
      { cap: 3, id: 'so-do', tieuDe: 'Sơ đồ' },
      { cap: 2, id: '14-thuat-ngu-anhviet', tieuDe: '14. Thuật ngữ Anh–Việt' },
      { cap: 3, id: 'cot-loi-1', tieuDe: 'Cốt lõi' },
    ]);

    // # không vào HTML (app tự hiện h1); heading có id; "## Mục lục" viết tay vẫn ở trong bài.
    expect(r.html).not.toContain('<h1');
    expect(r.html).toContain('<h2 id="muc-luc">Mục lục</h2>');
    expect(r.html).toContain('<h3 id="cot-loi-1">Cốt lõi</h3>');
    expect(r.html).toContain('<a href="#/on-tap/react?muc=14-thuat-ngu-anhviet">mục cuối</a>');
    expect(r.html).toContain('<a href="#/on-tap/react?muc=8-quan-ly-state-context-store-ngoai-server-state">');
    expect(r.html).toContain('<a href="#/on-tap/js-runtime?muc=1-event-loop">event loop</a>');
    expect(r.html).toContain('<a href="#/on-tap/js-runtime">trang JS</a>');
    expect(r.html).toContain('<a href="#/cau/react-01">câu</a>');
    expect(r.html).toContain('<a href="https://react.dev">react.dev</a>');
    // Khối mermaid như câu hỏi: mã nguồn được escape.
    expect(r.html).toContain('<pre class="mermaid">flowchart LR\n  A[&quot;a &lt; b&quot;] --&gt; B</pre>');
    // Bảng nằm trong khung cuộn ngang.
    expect(r.html).toMatch(/<div class="bang-cuon"><table>[\s\S]*<\/table><\/div>/);

    expect(r.doanDau['cot-loi']).toBe('Đoạn đầu của mục cốt lõi.');
    expect(r.doanDau['8-quan-ly-state-context-store-ngoai-server-state']).toBeUndefined();
  });

  it('file không trùng id mảng: báo lỗi rõ ràng, kèm danh sách id hợp lệ', () => {
    const dir = thuMuc({ 'reactt.md': JS, 'ghi-chu.txt': 'bỏ qua' });
    const { trang, errors } = buildOnTap(dir, AREAS, new Set());
    expect(trang).toEqual([]);
    expect(errors.map(formatError)).toEqual([
      'on-tap/reactt.md [on-tap] "reactt" không phải id mảng trong mang.yaml. Đặt tên file là on-tap/<id mảng>.md, id hợp lệ: react, js-runtime',
    ]);
  });

  it('link hỏng và HTML thô là lỗi kèm số dòng; HTML thô không bao giờ thành phần tử', () => {
    const dir = thuMuc({ 'react.md': '# T\n\n## A\n\nXem [x](#khong-co).\n\n<script>alert(1)</script>\n' });
    const { trang, errors } = buildOnTap(dir, AREAS, new Set());
    expect(errors.map(formatError)).toEqual([
      'on-tap/react.md:5 [on-tap] Link "#khong-co": trang ôn "react" không có mục "#khong-co"',
      'on-tap/react.md:7 [html-tho] Thẻ HTML "<script" trong văn xuôi sẽ thành phần tử thật — hãy đặt trong backtick, vd. `<input>`',
    ]);
    expect(trang[0].html).not.toContain('<script');
    expect(trang[0].html).toContain('&lt;script&gt;');
  });

  it('không có # thì tiêu đề là tên mảng; thư mục không tồn tại thì không có trang', () => {
    const { trang } = buildOnTap(thuMuc({ 'react.md': '## A\n\nx\n' }), AREAS, new Set());
    expect(trang[0].meta.tieuDe).toBe('React và framework');
    expect(buildOnTap(join(tmpdir(), 'khong-co-thu-muc-nay'), AREAS, new Set())).toEqual({ trang: [], errors: [] });
  });

  it('file thật trong on-tap/ của repo hợp lệ với content/', () => {
    const root = fileURLToPath(new URL('../../', import.meta.url));
    const r = buildContent(join(root, 'content'), undefined, { onTapDir: join(root, 'on-tap') });
    expect(r.errors.map(formatError)).toEqual([]);
    expect(r.bundle!.onTap.map((t) => t.mang)).toEqual(expect.arrayContaining(['react', 'js-runtime']));
  });
});

describe('buildContent với trang ôn', () => {
  const MANG = '- { id: react, vi: React, en: React, nhom: loi-frontend, tang: sau, thu-tu: 4 }\n';

  function content(): string {
    const dir = mkdtempSync(join(tmpdir(), 'content-'));
    writeFileSync(join(dir, 'mang.yaml'), MANG);
    writeFileSync(join(dir, 'tu-vung.yaml'), '{}\n');
    mkdirSync(join(dir, 'on-tap'));
    writeFileSync(
      join(dir, 'on-tap', 'react.md'),
      '# Ôn React\n\n## Hydration mismatch\n\nLượt render đầu ở client khác HTML server.\n',
    );
    return dir;
  }

  it('ghi on-tap.json (chỉ mục) và on-tap/<mang>.json (HTML), mục vào chỉ mục tìm kiếm', () => {
    const dir = content();
    const out = join(dir, 'out');
    mkdirSync(join(out, 'on-tap'), { recursive: true });
    writeFileSync(join(out, 'on-tap', 'cu.json'), '{}');
    const r = buildContent(dir, out, { onTapDir: join(dir, 'on-tap') });
    expect(r.errors).toEqual([]);
    expect(JSON.parse(readFileSync(join(out, 'on-tap.json'), 'utf8'))).toEqual([
      {
        mang: 'react',
        tieuDe: 'Ôn React',
        mucLuc: [{ cap: 2, id: 'hydration-mismatch', tieuDe: 'Hydration mismatch' }],
      },
    ]);
    const noiDung = JSON.parse(readFileSync(join(out, 'on-tap', 'react.json'), 'utf8'));
    expect(noiDung.html).toContain('<h2 id="hydration-mismatch">');
    // File của lần build trước bị dọn.
    expect(existsSync(join(out, 'on-tap', 'cu.json'))).toBe(false);

    const mini = MiniSearch.loadJSON(readFileSync(join(out, 'search-index.json'), 'utf8'), SEARCH_OPTIONS);
    expect(mini.search('hydration').map((h) => h.id)).toEqual(['on-tap/react#hydration-mismatch']);
    expect(mini.search('client khac').map((h) => h.id)).toEqual(['on-tap/react#hydration-mismatch']);
  });

  it('không truyền onTapDir: on-tap.json rỗng', () => {
    const dir = content();
    const out = join(dir, 'out');
    expect(buildContent(dir, out).ok).toBe(true);
    expect(JSON.parse(readFileSync(join(out, 'on-tap.json'), 'utf8'))).toEqual([]);
  });
});
