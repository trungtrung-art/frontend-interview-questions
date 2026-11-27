# Kế hoạch C: nội dung mẫu, CI, README

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Mục tiêu:** Hoàn tất dự án con 1 theo spec mục 8, phần 4–6. Cụ thể: có ba câu mẫu thật (`perf-03`, `ai-01`, `be-01`) đủ hai ngôn ngữ và có bằng chứng; CI trên GitHub Actions chạy đủ các bước ở spec mục 7, thêm job kiểm tra link hằng tuần; có README song ngữ. Kế hoạch này cũng làm nốt các việc còn lại sau review kế hoạch B: thêm bốn tình huống quét axe và một error boundary bọc các trang tải lười.

**Kiến trúc:** Có hai script Node mới, mỗi script có unit test. `scripts/repro/` tìm và chạy mọi `content/repro/*/run.mjs`. `scripts/links/` lấy mọi `url` trong bằng chứng rồi gửi HEAD hoặc GET để kiểm tra. Test Mermaid của kế hoạch B được dùng lại cho nội dung thật qua một cấu hình Playwright thứ hai. Cấu hình này đặt biến `E2E_DU_LIEU=generated/data` và phục vụ `dist/` bằng `vite preview` ở cổng 4174. CI chỉ có một job, chạy tuần tự. Mỗi câu hỏi được viết theo tiêu chí chấp nhận ghi trong kế hoạch, không chép sẵn văn xuôi. Sau đó một reviewer độc lập kiểm chứng từng nguồn và từng repro trước khi commit, và người dùng duyệt câu trước khi merge.

**Công nghệ:** Node 22, `tsx`, Vitest 4, Playwright 1.65 với `@axe-core/playwright`, React 19 (dùng class component cho error boundary), GitHub Actions.

**Spec:** [docs/superpowers/specs/2026-11-26-nen-tang-on-tap-design.md](../specs/2026-11-26-nen-tang-on-tap-design.md)

**Nhánh làm việc:** `ke-hoach-c-noi-dung-ci`, tách từ `main`. Chỉ merge sau khi người dùng duyệt xong ba câu hỏi (Task 11).

**Chênh lệch so với spec, ghi rõ ở đây:**

- **Kiểm tra Mermaid trên nội dung thật dùng cấu hình Playwright thứ hai** là `playwright.noi-dung.config.ts`. Cấu hình này chỉ chạy `mermaid.spec.ts` trên `dist/` (cổng 4174). File cấu hình đặt `process.env.E2E_DU_LIEU`, và các worker kế thừa biến này (đã thử: worker đọc được biến do config đặt). Ở Task 3 `content/` chưa có câu nào, nên script `e2e:noi-dung` tạm có cờ `--pass-with-no-tests`. Task 7 bỏ cờ này ngay khi có `perf-03`.
- **Job kiểm tra link luôn thoát 0 khi nội dung hợp lệ.** Link hỏng hiện ở ba chỗ: dòng `::warning file=…` gắn với file câu hỏi, bảng trong trang tóm tắt của lần chạy, và log. Job chỉ đỏ khi chính nội dung sai, vì lúc đó không lấy được danh sách link. Job không chặn workflow nào khác.
- **Repro `perf-03` viết bằng JavaScript thuần, không dùng React.** Nhờ vậy trang mở thẳng được qua `file://`, không cần build hay CDN. Repro chứng minh cơ chế: việc nặng chạy đồng bộ trong trình xử lý sự kiện làm tương tác chậm, còn hoãn việc và vẽ ít dòng thì tương tác nhanh. Các khẳng định riêng của React (`useMemo`, `useDeferredValue`, `startTransition`) lấy bằng chứng 📖 từ react.dev. Thư mục repro có thêm `do-tu-dong.mjs` để đo tự động bằng Chromium của Playwright. CI không chạy file này, vì bộ chạy repro chỉ tìm `run.mjs`. File có để reviewer kiểm chứng (Task 7) và cho người muốn đo lại.
- **Repro `ai-01` nghe sự kiện `'close'` của response** (`res.on('close')` kết hợp `res.writableEnded`), không nghe `req`. Response `'close'` được Node ghi rõ là "response xong hoặc kết nối bị cắt sớm".
- **Ngoài tài liệu Kafka, `be-01` được dùng tài liệu chính thức của hàng đợi** (RabbitMQ, Amazon SQS) để làm nguồn cho các tính năng của hàng đợi: ack từng message, delay, dead-letter. Chỉ dùng trang tài liệu gốc. Điều gì không có nguồn thì gắn `chua-kiem`.
- **Từ vựng được ghi đầy đủ trong kế hoạch** (vi, en, phát âm). Đây là dữ liệu, không phải văn xuôi của câu hỏi. Có thêm điều kiện: mỗi thuật ngữ mới phải được dùng ít nhất một lần bằng `[[…]]`.
- **CI build cả bản một file** (`npm run build:offline`), ngoài `npm run build`, vì README hướng dẫn cả hai bản.
- **Thêm script `preview`** (`vite preview --port 4174 --strictPort`) để xem `dist/` của nội dung thật. Cấu hình Playwright thứ hai dùng script này.

**Đã chạy thử khi viết kế hoạch (2026-11-27, Windows 11, Node 22.15.1).** Mọi thử nghiệm dưới đây chạy trong thư mục nháp hoặc một bản clone trong thư mục nháp. Working tree của repo không bị sửa.

- `run.mjs` của ai-01: chạy 5 lần liên tiếp, lần nào cũng thoát 0. Server có nghe `'close'` thấy kết nối đóng sau 4–6 ms và không sinh thêm chunk nào. Server bỏ qua `'close'` sinh thêm 13 chunk (từ 5 lên 18) trong 400 ms. Qua `npx tsx scripts/repro/cli.ts`, repro báo `✓ 1 repro đạt`; repro giả thoát mã 3 làm CLI thoát 1.
- Trang `perf-03/index.html` qua `do-tu-dong.mjs`: CPU ×1 cho A = 264–424 ms, B = 16–24 ms. CPU ×4 cho A = 1192–1528 ms, B = 32–40 ms.
- Sáu test axe mới (Task 5) chạy trên bản fixture hiện tại: `6 passed`. Không phải sửa CSS.
- Code của Task 1, 2, 6 đặt trong bản clone: `npx vitest run` cho 284 test pass trong 42 file. `tsc --noEmit` không lỗi.
- `playwright.noi-dung.config.ts`: khi `content/` rỗng, lệnh thoát 0 (có `--pass-with-no-tests`). Khi chép tạm ba câu fixture vào `content/`: `6 passed`. Bộ E2E fixture sau khi đổi `helpers.ts`: `26 passed`.
- `collectLinks` và CLI kiểm tra link chạy trên ba câu fixture: `✓ 3 link đều mở được`.
- Hai file workflow parse được bằng thư viện `yaml`. Toàn bộ từ vựng ở Task 7–9 qua `loadCatalog` không lỗi (19 thuật ngữ).

---

## Bản đồ file

```
package.json                     (sửa) thêm repro, links, preview, e2e:noi-dung, test:e2e:noi-dung
tsconfig.json                    (sửa) include playwright.noi-dung.config.ts
playwright.noi-dung.config.ts    E2E Mermaid trên nội dung thật (dist/, cổng 4174)
README.md                        README song ngữ
.github/workflows/
  ci.yml                         push + pull_request: content, repro, test, typecheck, build, E2E, Mermaid thật
  link-check.yml                 hằng tuần + chạy tay: kiểm tra link, chỉ cảnh báo
scripts/
  repro/
    run-repros.ts                findRepros, runRepro, runAll
    run-repros.test.ts
    cli.ts                       npm run repro
  links/
    check-links.ts               collectLinks, checkUrl, checkAll, formatReport
    check-links.test.ts
    cli.ts                       npm run links
app/
  e2e/
    helpers.ts                   (sửa) e2eQuestions() đọc theo E2E_DU_LIEU
    mermaid.spec.ts              (sửa) dùng e2eQuestions()
    a11y.spec.ts                 (sửa) +6 test: flashcard, menu 360px, băng cảnh báo, câu tối
  src/
    App.tsx                      (sửa) bọc trang bằng PageErrorBoundary
    lib/i18n.ts                  (sửa) khóa loi.*
    components/
      PageErrorBoundary.tsx
      PageErrorBoundary.test.tsx
content/
  tu-vung.yaml                   (sửa) 19 thuật ngữ của ba câu
  cau-hoi/hieu-nang/perf-03.md
  cau-hoi/ai-features/ai-01.md
  cau-hoi/backend/be-01.md
  repro/perf-03/                 README.md, index.html, do-tu-dong.mjs (repro chạy tay trong trình duyệt)
  repro/ai-01/                   README.md, run.mjs (CI chạy)
```

**Số test sau từng task:**

| Sau task | Unit + component (Vitest) | E2E fixture | E2E nội dung thật |
|---|---|---|---|
| Hiện tại | 267 / 39 file | 26 | — |
| 1 | 273 / 40 | 26 | — |
| 2 | 280 / 41 | 26 | — |
| 3 | 280 / 41 | 26 | 0 (`--pass-with-no-tests`) |
| 5 | 280 / 41 | 32 | 0 |
| 6 | 284 / 42 | 32 | 0 |
| 7 | 284 / 42 | 32 | 2 |
| 8 | 284 / 42 | 32 | 4 |
| 9 | 284 / 42 | 32 | 6 |

---

### Task 1: Bộ chạy repro `npm run repro`

Spec mục 4.3 và mục 7 bước 2: thư mục repro nào có `run.mjs` thì CI chạy nó. Mỗi `run.mjs` tự kiểm tra kết quả của chính nó: đúng kỳ vọng thì thoát mã 0, sai thì in lý do và thoát mã 1. Bộ chạy chỉ cần gọi `node run.mjs` trong thư mục của repro, đặt giới hạn thời gian, rồi gộp kết quả. Repro không có `run.mjs` là repro chạy tay trong trình duyệt và bị bỏ qua.

**Files:**
- Create: `scripts/repro/run-repros.ts`, `scripts/repro/run-repros.test.ts`, `scripts/repro/cli.ts`
- Modify: `package.json`

- [ ] **Step 1: Tạo nhánh**

Run: `git checkout -b ke-hoach-c-noi-dung-ci`
Expected: `Switched to a new branch 'ke-hoach-c-noi-dung-ci'`

- [ ] **Step 2: Viết test trước, file `scripts/repro/run-repros.test.ts`**

```ts
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findRepros, runAll, runRepro } from './run-repros';

let dir: string;

function repro(id: string, runMjs?: string) {
  mkdirSync(join(dir, 'repro', id), { recursive: true });
  writeFileSync(join(dir, 'repro', id, 'README.md'), '# x\n');
  if (runMjs !== undefined) writeFileSync(join(dir, 'repro', id, 'run.mjs'), runMjs);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'repro-test-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('findRepros', () => {
  it('chỉ lấy thư mục có run.mjs, sắp theo tên', () => {
    repro('b-02', 'process.exit(0)');
    repro('a-01', 'process.exit(0)');
    repro('chay-tay'); // repro cần trình duyệt: không có run.mjs
    writeFileSync(join(dir, 'repro', 'run.mjs'), ''); // file lạc ở cấp repro/ không tính
    expect(findRepros(dir)).toEqual(['a-01', 'b-02']);
  });

  it('không có thư mục repro/ → danh sách rỗng', () => {
    expect(findRepros(dir)).toEqual([]);
  });
});

describe('runRepro', () => {
  it('mã thoát 0 → đạt, giữ stdout, chạy trong thư mục của repro', () => {
    repro('ok', "import { basename } from 'node:path'; console.log('cwd=' + basename(process.cwd()));");
    const r = runRepro(dir, 'ok');
    expect(r).toMatchObject({ id: 'ok', ok: true, code: 0, timedOut: false });
    expect(r.output).toBe('cwd=ok');
  });

  it('mã thoát khác 0 → không đạt, giữ thông báo lỗi ở stderr', () => {
    repro('hong', "console.error('✗ server vẫn sinh token'); process.exit(1);");
    const r = runRepro(dir, 'hong');
    expect(r).toMatchObject({ ok: false, code: 1, timedOut: false });
    expect(r.output).toContain('✗ server vẫn sinh token');
  });

  it('chạy quá giờ → bị dừng, không đạt', () => {
    repro('treo', 'setInterval(() => {}, 1000);');
    const r = runRepro(dir, 'treo', 1000);
    expect(r).toMatchObject({ ok: false, code: null, timedOut: true });
  });
});

describe('runAll', () => {
  it('chạy mọi repro, kể cả khi có repro hỏng ở giữa', () => {
    repro('a', 'process.exit(0)');
    repro('b', 'process.exit(2)');
    repro('c', 'process.exit(0)');
    expect(runAll(dir).map((r) => [r.id, r.ok])).toEqual([
      ['a', true],
      ['b', false],
      ['c', true],
    ]);
  });
});
```

- [ ] **Step 3: Chạy test, phải FAIL**

Run: `npx vitest run scripts/repro/run-repros.test.ts`
Expected: FAIL với `Failed to resolve import "./run-repros"` (file chưa có).

- [ ] **Step 4: Tạo `scripts/repro/run-repros.ts`**

```ts
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export interface ReproResult {
  id: string;
  ok: boolean;
  /** Mã thoát của tiến trình; null khi bị dừng vì quá giờ. */
  code: number | null;
  timedOut: boolean;
  ms: number;
  /** stdout + stderr của repro. */
  output: string;
}

/** Spec 4.3: các thư mục content/repro/<id>/ có run.mjs, sắp theo tên. Repro chạy tay (không có run.mjs) bị bỏ qua. */
export function findRepros(contentDir: string): string[] {
  const dir = join(contentDir, 'repro');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, 'run.mjs')))
    .map((d) => d.name)
    .sort();
}

/** Chạy `node run.mjs` trong thư mục của repro. Repro tự kiểm tra kết quả: mã thoát 0 là đạt. */
export function runRepro(contentDir: string, id: string, timeoutMs = 60_000): ReproResult {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['run.mjs'], {
    cwd: join(contentDir, 'repro', id),
    encoding: 'utf8',
    timeout: timeoutMs,
  });
  const timedOut = (r.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT';
  const output = [r.stdout, r.stderr, r.error && !timedOut ? r.error.message : '']
    .filter(Boolean)
    .join('')
    .trim();
  return { id, ok: r.status === 0 && !r.error, code: r.status, timedOut, ms: Date.now() - t0, output };
}

export function runAll(contentDir: string, timeoutMs?: number): ReproResult[] {
  return findRepros(contentDir).map((id) => runRepro(contentDir, id, timeoutMs));
}
```

- [ ] **Step 5: Tạo `scripts/repro/cli.ts`**

```ts
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAll } from './run-repros';

const root = fileURLToPath(new URL('../../', import.meta.url));
const contentDir = resolve(root, process.argv[2] ?? 'content');

const results = runAll(contentDir);
if (results.length === 0) console.log('✓ Không có repro nào có run.mjs');
for (const r of results) {
  console.log(r.ok ? `✓ ${r.id} (${r.ms} ms)` : `✗ ${r.id}: ${r.timedOut ? 'quá giờ' : `thoát mã ${r.code}`} (${r.ms} ms)`);
  if (r.output) console.log(r.output.replace(/^/gm, '    '));
}
const failed = results.filter((r) => !r.ok).length;
if (results.length) console.log(failed ? `\n✗ ${failed}/${results.length} repro không đạt` : `\n✓ ${results.length} repro đạt`);
process.exitCode = failed ? 1 : 0;
```

- [ ] **Step 6: Thêm script vào `package.json`**

Trong `"scripts"`, thêm ngay sau dòng `"content:fixture": …`:
```json
    "repro": "tsx scripts/repro/cli.ts",
```

- [ ] **Step 7: Chạy test và lệnh, phải PASS**

Run: `npx vitest run scripts/repro/run-repros.test.ts && npm run repro && npm test && npm run typecheck`
Expected:
- `run-repros.test.ts` có 6 test pass. Test quá giờ mất khoảng 1 giây.
- `npm run repro` in `✓ Không có repro nào có run.mjs`, mã thoát 0.
- `npm test`: 273 test pass trong 40 file.
- Typecheck không lỗi.

- [ ] **Step 8: Commit**

```bash
git add scripts/repro package.json
git commit -m "$(cat <<'EOF'
repro: npm run repro chạy mọi content/repro/*/run.mjs, lỗi hoặc quá giờ là thất bại

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: Script kiểm tra link `npm run links`

Spec mục 5: kiểm tra link chết bằng request mạng không nằm trong build. Việc này chạy thành job riêng hằng tuần và chỉ cảnh báo. Script dựng lại nội dung bằng `buildContent` (không ghi file) để lấy mọi `url` của bằng chứng, rồi gộp các url trùng nhau. Mỗi url được thử HEAD trước. Nếu HEAD lỗi hoặc trả mã từ 400 trở lên, script thử lại bằng GET, vì nhiều trang chặn HEAD. Script không kiểm tra anchor `#…` có tồn tại hay không. Việc đó thuộc bước kiểm chứng nội dung ở Task 7–9.

**Files:**
- Create: `scripts/links/check-links.ts`, `scripts/links/check-links.test.ts`, `scripts/links/cli.ts`
- Modify: `package.json`

- [ ] **Step 1: Viết test trước, file `scripts/links/check-links.test.ts`**

```ts
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { checkAll, checkUrl, collectLinks, formatReport, type LinkRef } from './check-links';

const FIXTURE = fileURLToPath(new URL('../../app/e2e/fixtures/content/', import.meta.url));

/** fetch giả: trả mã theo `${method} ${url}`; giá trị Error thì ném lỗi mạng. */
function fakeFetch(table: Record<string, number | Error>) {
  const f = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url)}`;
    const v = table[key];
    if (v === undefined) throw new Error(`fetch giả chưa có ${key}`);
    if (v instanceof Error) throw v;
    return new Response(init?.method === 'HEAD' ? null : 'body', { status: v });
  });
  return { f, impl: f as unknown as typeof fetch };
}

describe('collectLinks', () => {
  it('lấy mọi url của bằng chứng, kèm file và id bằng chứng, sắp theo url', () => {
    expect(collectLinks(FIXTURE)).toEqual([
      {
        url: 'https://developer.mozilla.org/en-US/docs/Web/API/AbortController',
        uses: [{ file: 'cau-hoi/ai-features/fx-02.md', ev: 'e1' }],
      },
      { url: 'https://kafka.apache.org/documentation/', uses: [{ file: 'cau-hoi/backend/fx-03.md', ev: expect.stringMatching(/^e\d+$/) }] },
      { url: 'https://web.dev/articles/inp', uses: [{ file: 'cau-hoi/hieu-nang/fx-01.md', ev: expect.stringMatching(/^e\d+$/) }] },
    ]);
  });
});

describe('checkUrl', () => {
  const U = 'https://example.com/a';

  it('HEAD 200 → sống, không gọi GET', async () => {
    const { f, impl } = fakeFetch({ [`HEAD ${U}`]: 200 });
    expect(await checkUrl(U, impl)).toEqual({ url: U, ok: true, status: 200 });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('HEAD bị chặn (405) → thử GET, GET 200 → sống', async () => {
    const { f, impl } = fakeFetch({ [`HEAD ${U}`]: 405, [`GET ${U}`]: 200 });
    expect(await checkUrl(U, impl)).toEqual({ url: U, ok: true, status: 200 });
    expect(f.mock.calls.map((c) => c[1]?.method)).toEqual(['HEAD', 'GET']);
  });

  it('HEAD và GET đều 404 → hỏng, giữ mã HTTP', async () => {
    const { impl } = fakeFetch({ [`HEAD ${U}`]: 404, [`GET ${U}`]: 404 });
    expect(await checkUrl(U, impl)).toEqual({ url: U, ok: false, status: 404 });
  });

  it('lỗi mạng ở cả hai lần → hỏng, giữ thông báo lỗi', async () => {
    const { impl } = fakeFetch({ [`HEAD ${U}`]: new Error('ENOTFOUND'), [`GET ${U}`]: new Error('ENOTFOUND') });
    expect(await checkUrl(U, impl)).toEqual({ url: U, ok: false, error: 'ENOTFOUND' });
  });
});

describe('checkAll + formatReport', () => {
  it('giữ thứ tự, đếm link hỏng, sinh cảnh báo gắn với từng file dùng link', async () => {
    const links: LinkRef[] = [
      { url: 'https://a.test/', uses: [{ file: 'cau-hoi/x/q-1.md', ev: 'e1' }] },
      {
        url: 'https://b.test/',
        uses: [
          { file: 'cau-hoi/x/q-1.md', ev: 'e2' },
          { file: 'cau-hoi/y/q-2.md', ev: 'e3' },
        ],
      },
    ];
    const { impl } = fakeFetch({ 'HEAD https://a.test/': 200, 'HEAD https://b.test/': 404, 'GET https://b.test/': 410 });
    const results = await checkAll(links, impl);
    expect(results.map((r) => r.ok)).toEqual([true, false]);

    const rep = formatReport(links, results);
    expect(rep.broken).toBe(1);
    expect(rep.text).toContain('https://b.test/ (HTTP 410)');
    expect(rep.markdown).toContain('| https://b.test/ | HTTP 410 |');
    expect(rep.annotations).toEqual([
      '::warning file=content/cau-hoi/x/q-1.md::Bằng chứng e2: link không mở được (HTTP 410) https://b.test/',
      '::warning file=content/cau-hoi/y/q-2.md::Bằng chứng e3: link không mở được (HTTP 410) https://b.test/',
    ]);
  });

  it('không có link hỏng → báo tất cả đều mở được, không có cảnh báo', () => {
    const rep = formatReport([{ url: 'https://a.test/', uses: [] }], [{ url: 'https://a.test/', ok: true, status: 200 }]);
    expect(rep).toMatchObject({ broken: 0, text: '✓ 1 link đều mở được', annotations: [] });
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/links/check-links.test.ts`
Expected: FAIL với `Failed to resolve import "./check-links"`.

- [ ] **Step 3: Tạo `scripts/links/check-links.ts`**

```ts
import { buildContent, formatError } from '../content/build';

export interface LinkUse {
  /** Đường dẫn file câu hỏi, tương đối so với content/. */
  file: string;
  /** id bằng chứng, vd. e2. */
  ev: string;
}
export interface LinkRef {
  url: string;
  uses: LinkUse[];
}
export interface LinkResult {
  url: string;
  ok: boolean;
  status?: number;
  error?: string;
}

/** Mọi `url` trong khối bang-chung của content/, gộp theo url, sắp theo url. Nội dung sai → ném lỗi. */
export function collectLinks(contentDir: string): LinkRef[] {
  const r = buildContent(contentDir);
  if (!r.ok) {
    throw new Error(`Nội dung không hợp lệ (chạy npm run content để xem):\n${r.errors.map(formatError).join('\n')}`);
  }
  const map = new Map<string, LinkUse[]>();
  for (const q of r.bundle!.questions) {
    for (const ev of q.bangChung) {
      if (!ev.url) continue;
      map.set(ev.url, [...(map.get(ev.url) ?? []), { file: `cau-hoi/${q.mang}/${q.id}.md`, ev: ev.id }]);
    }
  }
  return [...map].map(([url, uses]) => ({ url, uses })).sort((a, b) => a.url.localeCompare(b.url));
}

const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; on-tap-link-check/1.0)', accept: 'text/html,*/*' };

async function status(url: string, method: 'HEAD' | 'GET', fetchImpl: typeof fetch, timeoutMs: number): Promise<number> {
  const res = await fetchImpl(url, { method, redirect: 'follow', headers: HEADERS, signal: AbortSignal.timeout(timeoutMs) });
  await res.body?.cancel();
  return res.status;
}

/** HEAD trước; HEAD lỗi hoặc trả mã ≥ 400 (nhiều trang chặn HEAD) thì thử lại bằng GET. Mã < 400 sau redirect là sống. */
export async function checkUrl(url: string, fetchImpl: typeof fetch = fetch, timeoutMs = 15_000): Promise<LinkResult> {
  try {
    const s = await status(url, 'HEAD', fetchImpl, timeoutMs);
    if (s < 400) return { url, ok: true, status: s };
  } catch {
    // thử GET bên dưới
  }
  try {
    const s = await status(url, 'GET', fetchImpl, timeoutMs);
    return { url, ok: s < 400, status: s };
  } catch (e) {
    return { url, ok: false, error: (e as Error).message };
  }
}

/** Kiểm tra song song tối đa `concurrency` link; kết quả giữ đúng thứ tự đầu vào. */
export async function checkAll(links: LinkRef[], fetchImpl: typeof fetch = fetch, concurrency = 4): Promise<LinkResult[]> {
  const results: LinkResult[] = new Array(links.length);
  let next = 0;
  const worker = async () => {
    while (next < links.length) {
      const i = next++;
      results[i] = await checkUrl(links[i].url, fetchImpl);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, links.length) }, worker));
  return results;
}

export interface LinkReport {
  broken: number;
  /** In ra console. */
  text: string;
  /** Ghi vào $GITHUB_STEP_SUMMARY. */
  markdown: string;
  /** Dòng `::warning` để GitHub Actions hiện cảnh báo gắn với file. */
  annotations: string[];
}

export function formatReport(links: LinkRef[], results: LinkResult[]): LinkReport {
  const why = (r: LinkResult) => (r.status !== undefined ? `HTTP ${r.status}` : (r.error ?? 'lỗi không rõ'));
  const where = (l: LinkRef) => l.uses.map((u) => `${u.file} ${u.ev}`).join(', ');
  const bad = links.flatMap((l, i) => (results[i].ok ? [] : [{ link: l, result: results[i] }]));
  if (bad.length === 0) {
    return {
      broken: 0,
      text: `✓ ${links.length} link đều mở được`,
      markdown: `## Kiểm tra link\n\n✓ ${links.length} link đều mở được.\n`,
      annotations: [],
    };
  }
  const text = [
    `⚠ ${bad.length}/${links.length} link không mở được:`,
    ...bad.map((b) => `  ${b.link.url} (${why(b.result)}) ← ${where(b.link)}`),
  ].join('\n');
  const rows = bad.map((b) => `| ${b.link.url} | ${why(b.result)} | ${where(b.link)} |`).join('\n');
  const markdown = `## Kiểm tra link\n\n⚠ ${bad.length}/${links.length} link không mở được:\n\n| Link | Lý do | Dùng ở |\n|---|---|---|\n${rows}\n`;
  const annotations = bad.flatMap((b) =>
    b.link.uses.map((u) => `::warning file=content/${u.file}::Bằng chứng ${u.ev}: link không mở được (${why(b.result)}) ${b.link.url}`),
  );
  return { broken: bad.length, text, markdown, annotations };
}
```

- [ ] **Step 4: Tạo `scripts/links/cli.ts`**

```ts
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkAll, collectLinks, formatReport, type LinkRef } from './check-links';

const root = fileURLToPath(new URL('../../', import.meta.url));

async function main(): Promise<number> {
  let links: LinkRef[];
  try {
    links = collectLinks(join(root, 'content'));
  } catch (e) {
    console.error(`✗ ${(e as Error).message}`);
    return 1;
  }
  const report = formatReport(links, await checkAll(links));
  console.log(report.text);
  if (process.env.GITHUB_ACTIONS) for (const a of report.annotations) console.log(a);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.markdown);
  // Spec mục 5: link chết chỉ là cảnh báo, không làm job đỏ.
  return 0;
}

void main().then((code) => {
  process.exitCode = code;
});
```

- [ ] **Step 5: Thêm script vào `package.json`**

Thêm ngay sau dòng `"repro": …`:
```json
    "links": "tsx scripts/links/cli.ts",
```

- [ ] **Step 6: Chạy test và lệnh, phải PASS**

Run: `npx vitest run scripts/links/check-links.test.ts && npm run links && npm test && npm run typecheck`
Expected:
- `check-links.test.ts` có 7 test pass.
- `npm run links` in `✓ 0 link đều mở được`, vì `content/` chưa có câu nào. Mã thoát 0.
- `npm test`: 280 test pass trong 41 file.
- Typecheck không lỗi.

- [ ] **Step 7: Commit**

```bash
git add scripts/links package.json
git commit -m "$(cat <<'EOF'
links: npm run links kiểm tra url trong bằng chứng (HEAD rồi GET), chỉ cảnh báo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: Kiểm tra Mermaid trên nội dung thật

Kế hoạch B (phần "Sau kế hoạch B") ghi rằng `mermaid.spec.ts` mới chỉ kiểm bộ fixture. Task này cho cùng file test đó chạy trên bản build từ `content/`. Có ba thay đổi. `helpers.ts` đọc `questions.json` từ thư mục trong `E2E_DU_LIEU`, mặc định là bản fixture. Cấu hình thứ hai đặt biến đó và phục vụ `dist/`. Script mới chạy cấu hình này.

**Files:**
- Create: `playwright.noi-dung.config.ts`
- Modify: `app/e2e/helpers.ts`, `app/e2e/mermaid.spec.ts`, `package.json`, `tsconfig.json`

- [ ] **Step 1: Thay toàn bộ `app/e2e/helpers.ts`**

```ts
import { readFileSync } from 'node:fs';
import type { QuestionOut } from '../../shared/content-types';

/**
 * Thư mục dữ liệu mà E2E đọc. Mặc định là bản fixture (do `npm run content:fixture` sinh);
 * playwright.noi-dung.config.ts đặt E2E_DU_LIEU=generated/data để kiểm nội dung thật.
 */
const DU_LIEU = process.env.E2E_DU_LIEU ?? 'generated/fixture-data';

/** questions.json của bộ dữ liệu đang được kiểm. */
export function e2eQuestions(): QuestionOut[] {
  const url = new URL(`../../${DU_LIEU}/questions.json`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8')) as QuestionOut[];
}

/** Số sơ đồ mermaid trong một ngôn ngữ của câu. */
export function soSoDo(q: QuestionOut, lang: 'vi' | 'en'): number {
  return q[lang].sections.reduce((n, s) => n + (s.html.match(/<pre class="mermaid">/g)?.length ?? 0), 0);
}
```

- [ ] **Step 2: Sửa `app/e2e/mermaid.spec.ts`**

Đổi hai dòng sau:
```ts
import { fixtureQuestions, soSoDo } from './helpers';
```
thành
```ts
import { e2eQuestions, soSoDo } from './helpers';
```
và
```ts
for (const q of fixtureQuestions()) {
```
thành
```ts
for (const q of e2eQuestions()) {
```

Run: `git grep -n fixtureQuestions`
Expected: không in dòng nào (mã thoát 1 của `git grep` khi không tìm thấy là bình thường).

- [ ] **Step 3: Tạo `playwright.noi-dung.config.ts`**

```ts
import { defineConfig, devices } from '@playwright/test';

// Vẽ mọi sơ đồ Mermaid của nội dung THẬT (content/) trên bản build dist/ (npm run build).
// helpers.ts đọc questions.json theo biến này; tiến trình worker kế thừa biến môi trường của tiến trình chính.
process.env.E2E_DU_LIEU = 'generated/data';

export default defineConfig({
  testDir: './app/e2e',
  testMatch: 'mermaid.spec.ts',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4174/', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4174/',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
```

- [ ] **Step 4: Thêm script vào `package.json` và sửa `tsconfig.json`**

Trong `"scripts"` của `package.json`, thêm ngay sau dòng `"preview:fixture": …`:
```json
    "preview": "vite preview --port 4174 --strictPort",
```
và thêm ngay sau dòng `"test:e2e": …`:
```json
    "e2e:noi-dung": "playwright test -c playwright.noi-dung.config.ts --pass-with-no-tests",
    "test:e2e:noi-dung": "npm run build && npm run e2e:noi-dung",
```
`--pass-with-no-tests` chỉ là tạm thời: `content/` chưa có câu nào nên `mermaid.spec.ts` chưa sinh test. Task 7 sẽ bỏ cờ này.

Trong `tsconfig.json`, đổi
```json
"include": ["scripts", "shared", "app", "vite.config.ts", "vitest.config.ts", "playwright.config.ts"]
```
thành
```json
"include": ["scripts", "shared", "app", "vite.config.ts", "vitest.config.ts", "playwright.config.ts", "playwright.noi-dung.config.ts"]
```

- [ ] **Step 5: Chạy cả hai bộ E2E và typecheck**

Run: `npm run typecheck && npm run test:e2e && npm run test:e2e:noi-dung`
Expected:
- Typecheck không lỗi.
- `npm run test:e2e`: `26 passed`. Bộ fixture không đổi, vì biến không được đặt nên `helpers.ts` vẫn đọc `generated/fixture-data`.
- `npm run test:e2e:noi-dung`: build in `✓ built in …`, sau đó Playwright không chạy test nào và lệnh thoát 0.

- [ ] **Step 6: Commit**

```bash
git add playwright.noi-dung.config.ts app/e2e/helpers.ts app/e2e/mermaid.spec.ts package.json tsconfig.json
git commit -m "$(cat <<'EOF'
e2e: chạy mermaid.spec trên bản build từ content/ thật (playwright.noi-dung.config.ts)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: GitHub Actions: `ci.yml` và `link-check.yml`

Spec mục 7: mỗi lần push, CI kiểm tra nội dung, chạy repro, chạy unit test, build, rồi chạy E2E. Job kiểm tra link chạy hằng tuần. Kế hoạch này **không** thêm job deploy Pages: spec yêu cầu để tắt tới khi người dùng xác nhận. README (Task 10) hướng dẫn cách bật.

**Files:**
- Create: `.github/workflows/ci.yml`, `.github/workflows/link-check.yml`

- [ ] **Step 1: Tạo `.github/workflows/ci.yml`**

```yaml
name: CI

on:
  push:
  pull_request:

permissions:
  contents: read

concurrency:
  group: ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  kiem-tra:
    name: Nội dung, repro, test, build, E2E
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v7

      - uses: actions/setup-node@v7
        with:
          node-version: 22
          cache: npm

      - name: Cài dependency
        run: npm ci

      - name: Kiểm tra nội dung (spec mục 5)
        run: npm run content

      - name: Chạy repro có run.mjs
        run: npm run repro

      - name: Unit và component test
        run: npm test

      - name: Typecheck
        run: npm run typecheck

      - name: Build bản Pages (dist/)
        run: npm run build

      - name: Build bản một file (dist-offline/)
        run: npm run build:offline

      - name: Cài Chromium cho Playwright
        run: npx playwright install --with-deps chromium

      - name: E2E trên nội dung fixture
        run: npm run test:e2e

      - name: Vẽ mọi sơ đồ Mermaid của nội dung thật (dùng dist/ đã build ở trên)
        run: npm run e2e:noi-dung

      - name: Lưu trace Playwright khi lỗi
        if: failure()
        uses: actions/upload-artifact@v7
        with:
          name: playwright-trace
          path: test-results/
          retention-days: 7
          if-no-files-found: ignore
```

Ghi chú về thứ tự: `npm run test:e2e` build lại bản fixture vào `dist-fixture/` và `dist-fixture-offline/`. Bước này không đụng tới `dist/`, nên bước Mermaid thật vẫn dùng được `dist/` từ bước build ở trên mà không phải build lại.

- [ ] **Step 2: Tạo `.github/workflows/link-check.yml`**

```yaml
name: Kiểm tra link

on:
  schedule:
    - cron: '0 2 * * 1' # 02:00 UTC thứ Hai hằng tuần
  workflow_dispatch:

permissions:
  contents: read

jobs:
  link:
    name: Link trong bằng chứng còn mở được
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7

      - uses: actions/setup-node@v7
        with:
          node-version: 22
          cache: npm

      - name: Cài dependency
        run: npm ci

      # Chỉ cảnh báo (spec mục 5): script luôn thoát 0 khi nội dung hợp lệ.
      # Link hỏng hiện thành cảnh báo gắn với file và bảng trong trang tóm tắt của lần chạy.
      - name: Kiểm tra link
        run: npm run links
```

- [ ] **Step 3: Kiểm tra cú pháp YAML và chạy lại tuần tự các bước của CI trên máy**

Run: `node -e "const Y=require('yaml'),fs=require('fs');for(const f of ['ci.yml','link-check.yml']){const d=Y.parse(fs.readFileSync('.github/workflows/'+f,'utf8'));console.log(f,Object.keys(d.jobs).join(','),Object.keys(d.on).join(','))}"`
Expected:
```
ci.yml kiem-tra push,pull_request
link-check.yml link schedule,workflow_dispatch
```

Run: `npm run content && npm run repro && npm test && npm run typecheck && npm run build && npm run build:offline && npm run test:e2e && npm run e2e:noi-dung`
Expected: mọi lệnh thoát 0. `✓ Nội dung hợp lệ: 0 câu hỏi, 0 thuật ngữ, 14 mảng → generated/data/`, `✓ Không có repro nào có run.mjs`, 280 test pass, `26 passed`, bước cuối không có test nào.

Nếu máy có [`actionlint`](https://github.com/rhysd/actionlint), chạy thêm `actionlint` (Expected: không in gì). Không có cũng được: CI chạy thật ở Task 11.

- [ ] **Step 4: Commit**

```bash
git add .github/workflows/ci.yml .github/workflows/link-check.yml
git commit -m "$(cat <<'EOF'
ci: workflow CI (content, repro, test, typecheck, build, E2E, Mermaid thật) và kiểm tra link hằng tuần

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 5: Thêm quét axe: flashcard, menu ở 360px, băng cảnh báo, câu ở chế độ tối

Các review của kế hoạch B còn để ngỏ bốn trạng thái giao diện chưa được axe quét: chế độ flashcard (route `#/tu-vung?the=1`, tham số `the` trong `app/src/lib/router.ts`), menu đang mở trên màn hình 360px, băng cảnh báo khi IndexedDB không dùng được, và câu đã hiện đáp án ở chế độ tối. Muốn có băng cảnh báo thì làm `IDBFactory.prototype.open` ném lỗi trước khi app chạy. Khi đó `openDB` của `idb` thất bại, và `openStore` chuyển sang kho bộ nhớ.

Sáu test này đã chạy pass trên bản fixture hiện tại khi viết kế hoạch. Nếu sau này axe báo `color-contrast`, sửa biến màu trong `app/src/styles.css`. Không được tắt luật.

**Files:**
- Modify: `app/e2e/a11y.spec.ts`

- [ ] **Step 1: Thêm vào cuối `app/e2e/a11y.spec.ts`**

```ts
test('axe: chế độ flashcard, trước và sau khi lật thẻ', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/tu-vung?the=1');
  await expect(page.locator('main h1')).toBeVisible();
  expect(await viPham(page)).toEqual([]);
  await page.getByRole('button', { name: 'Lật thẻ' }).click();
  await expect(page.getByRole('button', { name: 'Chắc', exact: true })).toBeVisible();
  expect(await viPham(page)).toEqual([]);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`axe (${scheme}): menu đang mở trên màn hình 360px`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/#/');
    await expect(page.locator('main h1')).toBeVisible();
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('navigation', { name: 'Các mảng' })).toBeVisible();
    expect(await viPham(page)).toEqual([]);
  });

  test(`axe (${scheme}): băng cảnh báo khi IndexedDB không dùng được`, async ({ page }) => {
    await page.addInitScript(() => {
      IDBFactory.prototype.open = () => {
        throw new DOMException('IndexedDB bị chặn trong test', 'SecurityError');
      };
    });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.goto('/#/');
    await expect(page.getByRole('alert')).toContainText('Tiến độ sẽ không được lưu');
    expect(await viPham(page)).toEqual([]);
  });
}

test('axe (dark): câu đã hiện đáp án, tooltip và popover bằng chứng đang mở', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.goto('/#/cau/fx-01');
  await page.getByRole('button', { name: 'Hiện đáp án' }).click();
  await expect(page.locator('.mermaid-svg > svg')).toHaveCount(1);
  await page.getByRole('button', { name: 'đã chạy (e1)' }).first().click();
  await page.locator('abbr.term').first().focus();
  // SVG do mermaid sinh ra có màu theo theme của mermaid, không thuộc CSS của app.
  expect(await viPham(page, '.mermaid-svg')).toEqual([]);
});
```

- [ ] **Step 2: Chạy E2E**

Run: `npm run test:e2e`
Expected: `32 passed`, gồm 26 test cũ và 6 test mới.

- [ ] **Step 3: Commit**

```bash
git add app/e2e/a11y.spec.ts
git commit -m "$(cat <<'EOF'
e2e: axe cho flashcard, menu mở ở 360px, băng cảnh báo lưu trữ, câu đã hiện đáp án ở chế độ tối

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 6: Error boundary cho các trang tải lười

Lúc này, nếu chunk của một trang tải lỗi (mất mạng sau khi deploy bản mới) hoặc trang ném lỗi khi render, React gỡ cả cây và app trắng trơn. `PageErrorBoundary` bọc vùng `<Suspense>` trong `<main>`. Boundary hiện tiêu đề và lời giải thích đã dịch, kèm nút "Tải lại trang". Khi tiến độ chỉ nằm trong bộ nhớ, boundary hiện thêm lời nhắc xuất sao lưu, vì tải lại sẽ mất tiến độ. Boundary nhận `key` theo trang, nên đổi trang là xóa lỗi. Cấu hình cảnh báo chunk khi build giữ nguyên.

**Files:**
- Create: `app/src/components/PageErrorBoundary.tsx`, `app/src/components/PageErrorBoundary.test.tsx`
- Modify: `app/src/lib/i18n.ts`, `app/src/App.tsx`

- [ ] **Step 1: Viết test trước, file `app/src/components/PageErrorBoundary.test.tsx`**

```tsx
import { screen } from '@testing-library/react';
import { lazy, Suspense, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CAI_DAT_MAC_DINH } from '../lib/types';
import { createMemoryStore } from '../storage/memory';
import { renderWithApp } from '../test/render';
import { PageErrorBoundary } from './PageErrorBoundary';

function Boom(): never {
  throw new Error('trang hỏng');
}

// React ghi lỗi bị boundary bắt ra console.error; tắt để log test gọn.
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('PageErrorBoundary', () => {
  it('trang ném lỗi khi render → thông báo đã dịch + nút tải lại gọi onReload', async () => {
    const onReload = vi.fn();
    const { user } = renderWithApp(
      <PageErrorBoundary onReload={onReload}>
        <Boom />
      </PageErrorBoundary>,
      { store: createMemoryStore({}, true) },
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Không mở được trang này' })).toBeInTheDocument();
    expect(screen.queryByText(/tải lại sẽ mất tiến độ/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Tải lại trang' }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('chunk của trang lười tải hỏng → cũng hiện thông báo, không trắng trang', async () => {
    const Hong = lazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module')));
    renderWithApp(
      <PageErrorBoundary onReload={() => undefined}>
        <Suspense fallback={<p>Đang tải…</p>}>
          <Hong />
        </Suspense>
      </PageErrorBoundary>,
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Không mở được trang này' })).toBeInTheDocument();
  });

  it('tiếng Anh, và nhắc xuất sao lưu khi tiến độ chỉ nằm trong bộ nhớ', async () => {
    renderWithApp(
      <PageErrorBoundary onReload={() => undefined}>
        <Boom />
      </PageErrorBoundary>,
      { store: createMemoryStore({ caiDat: { ...CAI_DAT_MAC_DINH, ngonNgu: 'en' } }) },
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'This page could not be opened' })).toBeInTheDocument();
    expect(screen.getByText(/reloading will lose this session's progress/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();
  });

  it('đổi key (đổi trang) → xóa lỗi, hiện trang mới', async () => {
    function Harness() {
      const [k, setK] = useState(0);
      return (
        <>
          <button type="button" onClick={() => setK(1)}>
            Sang trang khác
          </button>
          <PageErrorBoundary key={k} onReload={() => undefined}>
            {k === 0 ? <Boom /> : <h1>Trang mới</h1>}
          </PageErrorBoundary>
        </>
      );
    }
    const { user } = renderWithApp(<Harness />);
    await screen.findByRole('heading', { level: 1, name: 'Không mở được trang này' });
    await user.click(screen.getByRole('button', { name: 'Sang trang khác' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Trang mới' })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run app/src/components/PageErrorBoundary.test.tsx`
Expected: FAIL với `Failed to resolve import "./PageErrorBoundary"`.

- [ ] **Step 3: Thêm khóa i18n vào `app/src/lib/i18n.ts`**

Trong object `vi`, thêm ngay sau dòng `'chung.veHomNay': 'Về trang Hôm nay',`:
```ts
  'loi.tieuDe': 'Không mở được trang này',
  'loi.moTa': 'Đã có lỗi khi tải hoặc hiển thị trang. Tải lại trang thường sẽ khắc phục được.',
  'loi.matTienDo': 'Lưu ý: tiến độ hiện chỉ nằm trong bộ nhớ, tải lại sẽ mất tiến độ của phiên này. Hãy xuất file sao lưu trước.',
  'loi.taiLai': 'Tải lại trang',
```
Trong object `en`, thêm ngay sau dòng `'chung.veHomNay': 'Back to Today',`:
```ts
  'loi.tieuDe': 'This page could not be opened',
  'loi.moTa': 'Something went wrong while loading or showing this page. Reloading usually fixes it.',
  'loi.matTienDo': "Note: progress is only kept in memory right now, so reloading will lose this session's progress. Export a backup file first.",
  'loi.taiLai': 'Reload page',
```

- [ ] **Step 4: Tạo `app/src/components/PageErrorBoundary.tsx`**

```tsx
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';

function PageError({ onReload }: { onReload: () => void }) {
  const { tr } = useI18n();
  const { persistent } = useProgress();
  return (
    <section>
      <h1>{tr('loi.tieuDe')}</h1>
      <p>{tr('loi.moTa')}</p>
      {!persistent && <p>{tr('loi.matTienDo')}</p>}
      <button type="button" onClick={onReload}>
        {tr('loi.taiLai')}
      </button>
    </section>
  );
}

interface Props {
  children: ReactNode;
  /** Mặc định tải lại cả trang; test truyền hàm giả. */
  onReload?: () => void;
}

/**
 * Bọc trang được tải lười: chunk tải hỏng hoặc trang ném lỗi khi render thì hiện thông báo đã dịch
 * và nút tải lại, thay vì làm trắng cả app. App đặt `key` theo trang nên đổi trang là xóa lỗi.
 */
export class PageErrorBoundary extends Component<Props, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Lỗi khi hiển thị trang:', error, info.componentStack);
  }

  render() {
    if (this.state.error) return <PageError onReload={this.props.onReload ?? (() => window.location.reload())} />;
    return this.props.children;
  }
}
```

- [ ] **Step 5: Bọc trang trong `app/src/App.tsx`**

Thêm import, đặt ngay trên dòng `import { Sidebar } from './components/Sidebar';`:
```tsx
import { PageErrorBoundary } from './components/PageErrorBoundary';
```

Thay
```tsx
          <Suspense fallback={<p role="status">{tr('chung.dangTai')}</p>}>
            <Page route={route} />
          </Suspense>
```
bằng
```tsx
          <PageErrorBoundary key={key}>
            <Suspense fallback={<p role="status">{tr('chung.dangTai')}</p>}>
              <Page route={route} />
            </Suspense>
          </PageErrorBoundary>
```
(`key` là biến `pageKey(route)` đã có sẵn trong `Shell`.)

- [ ] **Step 6: Chạy test, typecheck, build và E2E, phải PASS**

Run: `npx vitest run app/src/components/PageErrorBoundary.test.tsx && npm test && npm run typecheck && npm run test:e2e`
Expected:
- `PageErrorBoundary.test.tsx` có 4 test pass.
- `npm test`: 284 test pass trong 42 file. Test `i18n.test.ts` vẫn pass vì hai từ điển có cùng tập khóa.
- Typecheck không lỗi.
- `32 passed`.

- [ ] **Step 7: Commit**

```bash
git add app/src/components/PageErrorBoundary.tsx app/src/components/PageErrorBoundary.test.tsx app/src/lib/i18n.ts app/src/App.tsx
git commit -m "$(cat <<'EOF'
app: error boundary quanh trang tải lười — thông báo đã dịch + nút tải lại thay vì trắng trang

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

## Quy trình viết và kiểm chứng một câu hỏi (dùng cho Task 7, 8, 9)

Văn xuôi của câu hỏi **không** được chép sẵn trong kế hoạch. Mỗi task nội dung chỉ đưa ra tiêu chí chấp nhận: con số của tình huống, danh sách khẳng định bắt buộc kèm loại bằng chứng, các URL ứng viên, thuật ngữ, sơ đồ cần vẽ, và hành vi của repro. Mỗi câu đi qua năm bước:

**(a) Viết.** Implementer viết file theo tiêu chí và theo khung ở task. Các quy tắc build dễ vấp:

- Mỗi khối `:::vi` và `:::en` có đúng một tiêu đề `#`. Ngay sau đó là 8 mục `##`, đúng tên và đúng thứ tự trong `scripts/content/sections.ts`. Không có chữ nào giữa `#` và `##` đầu tiên.
- Tiêu đề `#` và `##` không được chứa `{eN}` hay `[[…]]`. Tiêu đề được miễn quy tắc con số, nên `# … INP 480ms` không cần nhãn.
- **Quy tắc con số:** câu nào có số kèm đơn vị (ms, s, giây, phút, %, KB, MB, fps, req/s, milliseconds, seconds, phần trăm…) thì phải có `{eN}` ngay trong câu đó, đặt **trước** dấu chấm. Mỗi dòng gạch đầu dòng tính là một câu. Code trong backtick và sơ đồ Mermaid được miễn.
- Thẻ HTML trong văn xuôi phải đặt trong backtick, ví dụ `` `<input>` ``.
- `[[Thuật ngữ]]` phải có trong `content/tu-vung.yaml`, và phân biệt hoa thường (`[[INP]]`, `[[Long task]]`). Mỗi thuật ngữ mà task thêm vào phải được dùng ít nhất một lần.
- Mỗi bằng chứng trong `:::bang-chung` phải được tham chiếu ít nhất một lần. Mỗi `{eN}` phải trỏ tới một bằng chứng có thật. Bỏ những URL ứng viên không dùng tới.
- Số sơ đồ của hai khối phải bằng nhau. Tối thiểu mỗi khối một sơ đồ; task nào ghi hai sơ đồ thì vẽ đủ hai.
- **Mermaid:** không dùng `;` trong nhãn, vì `;` ngắt dòng. Nhãn flowchart có ngoặn đơn `()`, ngoặc nhọn `{}` hay dấu `/` thì đặt trong ngoặc kép, ví dụ `A["useDeferredValue(query)"]`. Không đặt id node là `end`. Trong sequenceDiagram, tên participant không có dấu cách thì dùng `participant S as Server`.
- **Tình huống là tình huống**, không bịa giai thoại cá nhân (spec mục 1). Viết theo kiểu "Giả sử…" hoặc "Đề bài:…". Không viết "Ở công ty tôi…".
- "60-second model answer" là đoạn tiếng Anh nói được thành lời: khoảng 120–160 từ, không gạch đầu dòng, không code.
- Mỗi khẳng định kỹ thuật kiểm chứng được (hành vi của API, ngưỡng, định nghĩa) phải có `{eN}`, kể cả khi câu đó không có con số. Lời khuyên chung hoặc nhận định kinh nghiệm thì dùng bằng chứng `chua-kiem` có `ghi-chu`.

**(b) Build.** `npm run content` phải in `✓ Nội dung hợp lệ: …`. Kiểm tra thêm rằng mọi thuật ngữ đều được dùng:

```bash
node -e "const g=require('./generated/data/glossary.json');const x=g.filter(t=>!t.cauHoi.length).map(t=>t.term);console.log(x.length?'✗ Chưa dùng: '+x.join(', '):'✓ Mọi thuật ngữ đều được dùng')"
```

Sau đó vẽ sơ đồ thật: `npm run test:e2e:noi-dung`. Mọi test phải pass.

**(c) Kiểm chứng độc lập.** Controller giao việc cho **một subagent mới** (`general-purpose`, có WebFetch). Subagent này không được là người đã viết câu và không được sửa file. Nó nhận prompt dưới đây, thay `<ID>` và `<ĐƯỜNG DẪN>`:

````text
Bạn là reviewer kiểm chứng sự thật cho câu hỏi ôn phỏng vấn <ID> tại <ĐƯỜNG DẪN>
(repo: d:\Data\Tài liệu ôn tập\frontend-interview-questions). KHÔNG sửa file nào.

Định dạng: khối :::vi và :::en là văn xuôi; {eN} trỏ tới mục id: eN trong khối :::bang-chung.
loai: nguon = có url tài liệu gốc; chay = có repro trong content/<repro>; chua-kiem = kinh nghiệm chung chưa kiểm.

Việc cần làm:
1. Với MỖI lần xuất hiện {eN} ở cả hai ngôn ngữ: chép nguyên câu chứa nó, xác định khẳng định cụ thể.
2. Bằng chứng nguon: mở url bằng WebFetch. Trích nguyên văn câu/đoạn trên trang ủng hộ khẳng định.
   Kết luận: ĐÚNG (trang nói đúng điều đó), MỘT PHẦN (trang nói gần đúng/thiếu điều kiện — ghi phần
   thiếu), KHÔNG (trang không nói điều đó / url chết / chỉ là trang chuyển hướng). Nếu url có #anchor,
   xác nhận anchor trỏ đúng mục. Nếu có trang chính thức khác hợp hơn, đề xuất url đó.
3. Bằng chứng chay: đọc README của repro, chạy đúng lệnh trong mục "Lệnh chạy" có thể tự động
   (ai-01: `node content/repro/ai-01/run.mjs`; perf-03: `node content/repro/perf-03/do-tu-dong.mjs`),
   dán output, và xác nhận output ủng hộ đúng khẳng định trong câu (con số, chiều so sánh, điều kiện).
4. Bằng chứng chua-kiem: xác nhận câu đó thật sự là nhận định/kinh nghiệm, KHÔNG chứa con số cụ thể
   hay hành vi API khẳng định chắc chắn. Nếu tìm được nguồn chính thức, đề xuất đổi sang nguon.
5. Quét các câu KHÔNG có {eN} nhưng khẳng định sự thật kiểm chứng được (hành vi API, ngưỡng, định nghĩa,
   thứ tự xử lý). Liệt kê và đề xuất bằng chứng.
6. Kiểm tra hai ngôn ngữ nói cùng một điều (không có khẳng định chỉ có ở một bên, không lệch số).
7. Kiểm tra không có giai thoại cá nhân bịa ("ở công ty tôi", "tôi từng") — tình huống phải là tình huống.

Trả về: bảng | Ngôn ngữ | Câu (rút gọn) | eN | Loại | Kết luận | Trích dẫn/Output | Đề xuất sửa |,
rồi danh sách mục 5–7. Kết luận cuối: ĐẠT nếu không còn KHÔNG/MỘT PHẦN chưa xử lý; nếu không, CHƯA ĐẠT.
````

**(d) Sửa và commit.** Implementer xử lý từng dòng KHÔNG hoặc MỘT PHẦN theo một trong ba cách: viết lại câu cho khớp nguồn, thay bằng URL tốt hơn đã được reviewer xác nhận, hoặc hạ bằng chứng xuống `chua-kiem` kèm `ghi-chu` nêu lý do. Với khẳng định có con số mà không còn nguồn nào, bỏ con số đi. Sau đó chạy lại bước (b). Nếu phải sửa quá ba dòng, gửi lại cho **cùng reviewer** (dùng SendMessage) để duyệt lần hai. Reviewer kết luận ĐẠT thì mới commit.

**(e) Người dùng duyệt.** Controller gửi người dùng: đường dẫn file, cách xem trong app (`npm run dev`, mở `#/cau/<ID>`), và bảng kiểm chứng ở bước (c). Việc này không chặn task tiếp theo, nhưng **chặn merge**. Mọi góp ý của người dùng được sửa trên cùng nhánh, kèm chạy lại (b) và (c) cho các câu bị sửa.

---

### Task 7: Từ vựng và câu `perf-03` (INP 480 ms khi gõ tìm kiếm)

Spec mục 8 phần 4: tầng Sâu, có repro chạy trong trình duyệt.

**Files:**
- Modify: `content/tu-vung.yaml`, `package.json`
- Create: `content/repro/perf-03/README.md`, `content/repro/perf-03/index.html`, `content/repro/perf-03/do-tu-dong.mjs`, `content/cau-hoi/hieu-nang/perf-03.md`

- [ ] **Step 1: Thêm thuật ngữ vào cuối `content/tu-vung.yaml`**

```yaml

# --- perf-03 ---
INP:
  day-du: Interaction to Next Paint
  vi: Độ trễ từ lúc người dùng tương tác tới khi khung hình kế tiếp được vẽ, lấy ở tương tác chậm nhất của trang
  en: Responsiveness metric based on the slowest interaction, from input until the next frame is painted
  phat-am: /aɪ ɛn ˈpiː/
  vi-du: "Our p75 INP on the search page is in the needs-improvement range."
p75:
  day-du: 75th percentile
  vi: Phân vị thứ 75, tức 75% số lần đo bằng hoặc tốt hơn giá trị này
  en: The value that 75% of measurements are at or below
  phat-am: /ˌpiː ˌsɛvənti ˈfaɪv/
  vi-du: "Core Web Vitals are assessed at p75 of real page loads."
Main thread:
  vi: Luồng chính của trang, nơi chạy JavaScript, xử lý sự kiện, tính style, layout và paint
  en: The page thread that runs JavaScript, handles events and does style, layout and paint
  phat-am: /meɪn θrɛd/
  vi-du: "The filter runs on the main thread, so the next keystroke has to wait."
Long task:
  vi: Một task chiếm luồng chính liên tục quá lâu, khiến trình duyệt không phản hồi được tương tác mới
  en: A task that occupies the main thread long enough to delay responses to new input
  phat-am: /lɔːŋ tæsk/
  vi-du: "Each keystroke triggered a long task in the Performance panel."
Debounce:
  vi: Chỉ chạy một việc sau khi sự kiện ngừng lặp lại trong một khoảng chờ cố định
  en: Run work only after events have stopped repeating for a fixed wait time
  phat-am: /ˌdiːˈbaʊns/
  vi-du: "We debounce the search request, not the input value."
Virtualization:
  day-du: List virtualization (windowing)
  vi: Chỉ render các dòng đang nằm trong vùng nhìn thấy của một danh sách dài
  en: Rendering only the rows of a long list that are currently in view
  phat-am: /ˌvɜːrtʃuələˈzeɪʃən/
  vi-du: "Virtualization cut the result list from thousands of DOM nodes to a few dozen."
```

- [ ] **Step 2: Tạo `content/repro/perf-03/index.html`**

```html
<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Repro perf-03: gõ vào ô tìm kiếm</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 1rem auto; max-width: 64rem; padding: 0 1rem; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  input { font: inherit; width: 100%; box-sizing: border-box; padding: 0.25rem; }
  ul { height: 20rem; overflow: auto; border: 1px solid #888; margin: 0; padding: 0 0 0 2rem; }
  output { font-weight: 700; }
</style>
</head>
<body>
<h1>Repro perf-03: gõ vào ô tìm kiếm</h1>
<p>Danh sách có <span id="n"></span> mục.
  Ô A lọc và vẽ lại toàn bộ kết quả ngay trong trình xử lý sự kiện <code>input</code>.
  Ô B chỉ để trình duyệt cập nhật ô nhập; việc lọc được hoãn 150 ms (debounce) và chỉ vẽ 100 dòng đầu.</p>
<p>Tương tác chậm nhất đo bằng Event Timing API:
  A = <output id="a-max">0</output> ms, B = <output id="b-max">0</output> ms.
  <button type="button" id="reset">Đặt lại số đo</button></p>
<div class="cols">
  <section>
    <label for="a">A. Lọc đồng bộ, vẽ toàn bộ</label>
    <input id="a" type="search" autocomplete="off">
    <p id="a-count"></p>
    <ul id="a-list"></ul>
  </section>
  <section>
    <label for="b">B. Debounce, chỉ vẽ 100 dòng</label>
    <input id="b" type="search" autocomplete="off">
    <p id="b-count"></p>
    <ul id="b-list"></ul>
  </section>
</div>
<script>
  const N = 20000;
  const WORDS = ['react', 'render', 'input', 'memo', 'fiber', 'layout', 'paint', 'event',
    'state', 'effect', 'query', 'cache', 'router', 'search', 'index', 'stream'];
  const items = Array.from({ length: N }, (_, i) =>
    `${WORDS[i % WORDS.length]} ${WORDS[(i * 7 + 3) % WORDS.length]} ${WORDS[(i * 13 + 5) % WORDS.length]} #${i}`);
  const $ = (id) => document.getElementById(id);
  $('n').textContent = String(N);

  function filter(q) {
    const s = q.trim().toLowerCase();
    return s ? items.filter((x) => x.includes(s)) : items;
  }
  function renderList(ul, rows) {
    // Chuỗi trong items do trang tự sinh nên không cần escape.
    ul.innerHTML = rows.map((x) => `<li><span>${x}</span></li>`).join('');
  }

  // A: mọi việc nằm trong trình xử lý sự kiện → một task dài trên luồng chính cho mỗi phím.
  $('a').addEventListener('input', () => {
    const rows = filter($('a').value);
    $('a-count').textContent = `${rows.length} kết quả`;
    renderList($('a-list'), rows);
  });

  // B: trình xử lý sự kiện gần như rỗng; lọc sau 150 ms kể từ phím cuối và chỉ vẽ 100 dòng.
  let timer;
  $('b').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const rows = filter($('b').value);
      $('b-count').textContent = `${rows.length} kết quả (vẽ ${Math.min(rows.length, 100)})`;
      renderList($('b-list'), rows.slice(0, 100));
    }, 150);
  });

  renderList($('a-list'), items);
  $('a-count').textContent = `${N} kết quả`;
  renderList($('b-list'), items.slice(0, 100));
  $('b-count').textContent = `${N} kết quả (vẽ 100)`;

  // Đo: lấy duration lớn nhất của các sự kiện thuộc một tương tác (interactionId khác 0), theo ô.
  const max = { a: 0, b: 0 };
  $('reset').addEventListener('click', () => {
    max.a = 0; max.b = 0;
    $('a-max').textContent = '0'; $('b-max').textContent = '0';
  });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      const id = e.target && e.target.id;
      if (!e.interactionId || (id !== 'a' && id !== 'b')) continue;
      max[id] = Math.max(max[id], Math.round(e.duration));
      $(`${id}-max`).textContent = String(max[id]);
    }
  }).observe({ type: 'event', durationThreshold: 16, buffered: true });
</script>
</body>
</html>
```

- [ ] **Step 3: Tạo `content/repro/perf-03/do-tu-dong.mjs`**

```js
// Đo tự động trang index.html bằng Chromium của Playwright (tùy chọn, CI KHÔNG chạy file này).
// Cách chạy từ thư mục gốc dự án: node content/repro/perf-03/do-tu-dong.mjs
// Gõ "rea" vào từng ô (mỗi phím cách nhau 300 ms), ở hai mức CPU: bình thường và chậm 4 lần,
// rồi in "tương tác chậm nhất" mà chính trang đo bằng Event Timing API.
import { chromium } from '@playwright/test';

const url = new URL('./index.html', import.meta.url).href;
const browser = await chromium.launch();
try {
  for (const rate of [1, 4]) {
    const page = await browser.newPage();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    await page.goto(url);
    for (const id of ['a', 'b']) {
      await page.click(`#${id}`);
      await page.keyboard.type('rea', { delay: 300 });
      await page.waitForTimeout(500);
    }
    const a = await page.textContent('#a-max');
    const b = await page.textContent('#b-max');
    console.log(`CPU chậm ${rate} lần: ô A = ${a} ms, ô B = ${b} ms`);
    await page.close();
  }
} finally {
  await browser.close();
}
```

- [ ] **Step 4: Tạo `content/repro/perf-03/README.md`**

````markdown
# Repro perf-03: gõ vào ô tìm kiếm làm khựng trang

## Mục đích

Cho thấy với cùng một danh sách 20 000 mục:

- **Ô A** lọc và vẽ lại toàn bộ kết quả ngay trong trình xử lý sự kiện `input`. Mỗi phím tạo một long task trên luồng chính, nên tương tác bị chậm.
- **Ô B** để trình duyệt cập nhật ô nhập trước, hoãn việc lọc 150 ms (debounce) và chỉ vẽ 100 dòng đầu. Tương tác nhanh.

Trang tự đo "tương tác chậm nhất" của từng ô bằng Event Timing API (`PerformanceEventTiming`, chỉ tính sự kiện có `interactionId`).

Trang dùng JavaScript thuần để mở thẳng được qua `file://`, không cần build. Nó chứng minh cơ chế chung: việc nặng chạy đồng bộ trong trình xử lý sự kiện làm tương tác chậm. Các API riêng của React (`useDeferredValue`, `startTransition`) có bằng chứng từ react.dev, không từ repro này.

## Lệnh chạy

**Cách 1: chạy tay trong Chrome**

1. Mở `content/repro/perf-03/index.html` bằng Chrome (kéo file vào cửa sổ trình duyệt). Không cần server.
2. Mở DevTools (F12), chọn tab **Performance**. Bấm biểu tượng bánh răng, đặt **CPU: 4x slowdown**.
3. Bấm **Record**, click vào ô A, gõ `rea` chậm (mỗi phím cách nhau khoảng nửa giây), rồi bấm **Stop**.
4. Trong track **Main**, mỗi phím ứng với một task. Task có tam giác đỏ ở góc là long task. Mở task ra sẽ thấy `Event: input` → hàm lọc → dựng DOM (`Parse HTML`), rồi tới layout. Track **Interactions** hiện thời lượng từng tương tác.
5. Bấm **Đặt lại số đo** trên trang, lặp lại bước 3–4 với ô B.
6. Đọc hai số "Tương tác chậm nhất" ở đầu trang.

**Cách 2: đo tự động**, chạy từ thư mục gốc dự án (cần `npx playwright install chromium`):

```bash
node content/repro/perf-03/do-tu-dong.mjs
```

## Kết quả kỳ vọng

- Khi CPU chậm 4 lần: **ô A trên 200 ms** (vượt ngưỡng "tốt" của INP), **ô B dưới 100 ms**.
- Trong Performance: ở ô A, mỗi phím sinh một long task chứa toàn bộ việc lọc và dựng DOM. Ở ô B, task của sự kiện rất ngắn; việc lọc chạy thành một task riêng sau khoảng chờ và chỉ dựng 100 dòng.
- Khi không giảm tốc CPU, ô A thường vẫn trên 200 ms trên máy để bàn. Máy rất mạnh có thể thấp hơn; khi đó hãy dùng CPU 4x.

## Số đo khi viết kế hoạch

Ngày 2026-11-27, Windows 11, Chromium của Playwright 1.65, chạy `do-tu-dong.mjs` ba lần:

| CPU | Ô A | Ô B |
|---|---|---|
| bình thường | 264–424 ms | 16–24 ms |
| chậm 4 lần | 1192–1528 ms | 32–40 ms |

Số đo phụ thuộc máy. Thứ được kiểm là chiều so sánh và hai ngưỡng ở mục "Kết quả kỳ vọng".
````

- [ ] **Step 5: Chạy repro tự động**

Run: `node content/repro/perf-03/do-tu-dong.mjs`
Expected: hai dòng dạng `CPU chậm 1 lần: ô A = … ms, ô B = … ms` và `CPU chậm 4 lần: …`. Ở dòng 4 lần, A > 200 và B < 100. Nếu không đạt, **dừng lại và báo controller**. Không chỉnh repro để ép ra kết quả.

Run: `npm run repro`
Expected: `✓ Không có repro nào có run.mjs`. perf-03 là repro chạy tay nên bộ chạy bỏ qua.

- [ ] **Step 6: Viết `content/cau-hoi/hieu-nang/perf-03.md` theo khung và tiêu chí dưới đây (bước (a) của quy trình)**

Khung file. Phần trong `⟨…⟩` là chỗ implementer viết theo tiêu chí:

````markdown
---
id: perf-03
mang: hieu-nang
tang: sau
tags: [inp, react, debounce, virtualization, devtools]
lien-quan: []
cap-nhat: 2026-11-27
---

:::vi
# Gõ vào ô tìm kiếm thấy khựng, INP 480ms
## Tình huống
⟨T1–T2⟩
## Câu hỏi
⟨Q⟩
## Sơ đồ
⟨D1, D2⟩
## Cách xử lý
⟨C1–C8⟩
## Bẫy: cách sửa hiển nhiên mà sai
⟨B1–B2⟩
## Đánh đổi
⟨Đ1–Đ4⟩
## Câu đào sâu
⟨F1–F5⟩
## Trả lời mẫu 60 giây
⟨M⟩
:::

:::en
# Typing in the search box feels janky, INP 480ms
## Scenario
## Question
## Diagram
## How to approach it
## Trap: the obvious fix that is wrong
## Trade-offs
## Follow-up questions
## 60-second model answer
:::

:::bang-chung
⟨danh sách bằng chứng — xem bảng ứng viên⟩
:::
````

**Tiêu chí chấp nhận cho `perf-03`.** Mỗi khẳng định phải có ở **cả hai** ngôn ngữ, với cùng `{eN}`.

| Mã | Mục | Khẳng định hoặc nội dung bắt buộc | Bằng chứng |
|---|---|---|---|
| T1 | Tình huống | "Giả sử" dữ liệu đo từ người dùng thật cho thấy [[INP]] ở [[p75]] của trang tìm kiếm là 480 ms, và người dùng than ô tìm kiếm khựng khi gõ. Danh sách kết quả có hàng nghìn dòng. Không dùng từ "RUM" dạng `[[…]]`, vì từ này không có trong từ vựng. | Câu chứa 480 ms phải gắn bằng chứng ngưỡng (xem T2): con số 480 là giả định của tình huống, điều cần chứng minh là cách xếp loại nó |
| T2 | Tình huống | Ngưỡng INP tính ở p75: ≤ 200 ms là tốt, trên 200 ms tới 500 ms là cần cải thiện, trên 500 ms là kém. Vì vậy 480 ms thuộc nhóm "cần cải thiện", sát ngưỡng kém. | 📖 web.dev INP |
| Q | Câu hỏi | Bạn chẩn đoán theo thứ tự nào, sửa thế nào, và tránh cách sửa nào? | — |
| C1 | Cách xử lý | INP quan sát mọi tương tác click, chạm và bàn phím, rồi báo tương tác chậm nhất (bỏ một giá trị ngoại lệ cho mỗi 50 tương tác). Vì vậy một ô tìm kiếm chậm đủ kéo INP của cả trang lên. | 📖 web.dev INP |
| C2 | Cách xử lý | Một tương tác gồm ba phần: độ trễ đầu vào, thời gian xử lý, độ trễ hiển thị. Phải biết phần nào phình ra trước khi sửa. | 📖 web.dev (trang INP hoặc trang tối ưu INP, xem ứng viên) |
| C3 | Cách xử lý | Bước 1: tái hiện trên máy với CPU throttling trong tab Performance của DevTools, để giả lập máy yếu như của người dùng. | 📖 tài liệu Chrome DevTools Performance |
| C4 | Cách xử lý | Bước 2: ghi profile khi gõ, tìm [[Long task]] trên [[Main thread]] ứng với mỗi phím. Nêu định nghĩa long task (task chiếm luồng chính từ 50 ms trở lên). | 📖 định nghĩa long task (MDN hoặc web.dev) |
| C5 | Cách xử lý | Bước 3: dùng React Profiler để biết component nào render và tốn bao lâu cho mỗi phím. Chỉ sau bước này mới chọn cách sửa. | 📖 react.dev Profiler hoặc React Developer Tools |
| C6 | Cách xử lý | Kết quả repro: lọc và vẽ toàn bộ danh sách ngay trong trình xử lý sự kiện thì tương tác chậm nhất vượt 200 ms khi CPU chậm 4 lần. Debounce cộng chỉ vẽ 100 dòng thì dưới 100 ms. | 🧪 `repro/perf-03/` |
| C7 | Cách xử lý | Cách sửa nhóm "đừng chặn phím gõ": `useDeferredValue` cho danh sách kết quả, hoặc `startTransition` cho cập nhật kết quả. Ô nhập vẫn được cập nhật ngay. Render bị hoãn có thể bị ngắt khi có phím mới. | 📖 react.dev `useDeferredValue` và `useTransition`/`startTransition` |
| C8 | Cách xử lý | Cách sửa nhóm "làm ít việc hơn": [[Debounce]] cho request mạng, và [[Virtualization]] để chỉ render các dòng đang thấy, giảm số node DOM. Cuối cùng đo lại ở dữ liệu thật. | 📖 web.dev virtualize long lists (hoặc trang DOM size); C6 cho phần "vẽ ít dòng" |
| B1 | Bẫy | Bẫy là rải `useMemo` hoặc `memo` khắp nơi mà không đo. `useMemo` chỉ bỏ qua việc tính lại khi dependency **không đổi**. Mỗi phím làm `query` đổi, nên việc lọc vẫn chạy lại và long task vẫn còn. | 📖 react.dev `useMemo` |
| B2 | Bẫy | Bẫy thứ hai: đưa giá trị của chính ô nhập vào transition. react.dev ghi rằng cập nhật trong transition không dùng để điều khiển text input. | 📖 react.dev `useTransition` (phần caveats/troubleshooting) |
| Đ1 | Đánh đổi | `useDeferredValue` không có độ trễ cố định như debounce: nó thích ứng theo máy và có thể bị ngắt. Nhưng nó không giảm số request mạng, nên request vẫn cần debounce. | 📖 react.dev `useDeferredValue` (mục so sánh với debounce/throttle) |
| Đ2 | Đánh đổi | Debounce thêm một khoảng chờ cố định trước khi có kết quả, kể cả trên máy mạnh. | 💭 hoặc 📖 nếu reviewer tìm được nguồn |
| Đ3 | Đánh đổi | Virtualization làm Ctrl+F của trình duyệt không tìm thấy các dòng chưa render, và cần cẩn thận với trình đọc màn hình và dòng cao không đều. | 💭 `chua-kiem` kèm `ghi-chu`, trừ khi reviewer tìm được nguồn chính thức |
| Đ4 | Đánh đổi | Hiển thị kết quả cũ trong lúc chờ: cần tín hiệu "đang cập nhật" (ví dụ làm mờ danh sách khi giá trị deferred khác giá trị hiện tại). | 📖 react.dev `useDeferredValue` (ví dụ chỉ báo nội dung cũ) |
| F1–F5 | Câu đào sâu | Năm câu hỏi đào sâu, mỗi câu một dòng. Gợi ý: phân biệt input delay và presentation delay; khi nào web worker giúp được; đo INP ngoài thực tế bằng gì; khác nhau giữa `useDeferredValue` và `startTransition`; xử lý danh sách có dòng cao thay đổi. Dòng nào có số kèm đơn vị thì phải có `{eN}`. | — |
| M | Trả lời mẫu | Tóm tắt 60 giây: xếp loại 480 ms, thứ tự đo (throttle → long task → Profiler), cách sửa (deferred/transition, debounce request, virtualize), bẫy `useMemo`, và đo lại. Câu có con số phải có `{eN}`. | như các mục trên |

**Sơ đồ** (mỗi ngôn ngữ đều có đủ hai sơ đồ, nhãn viết bằng ngôn ngữ của khối đó):
- **D1** `flowchart LR`, giải phẫu một tương tác: `Phím bấm` → `Độ trễ đầu vào` → `Xử lý sự kiện: lọc + dựng toàn bộ danh sách` (tô đậm hoặc ghi chú "long task") → `Độ trễ hiển thị: style, layout, paint` → `Khung hình kế tiếp`. Có một nhánh ghi chú từ node xử lý: "INP đo toàn bộ khoảng này".
- **D2** `flowchart TD`, cây quyết định chẩn đoán: `Throttle CPU 4x, ghi Performance` → hình thoi `Long task trong trình xử lý sự kiện?` → *có*: `React Profiler: component nào render?` → hình thoi `Việc đó có cần chạy ngay mỗi phím không?` → *không*: `useDeferredValue / startTransition` và `Debounce request`; *có nhưng quá nhiều dòng*: `Virtualization`. Nhánh *không* của thoi đầu: `Xem độ trễ hiển thị: kích thước DOM, layout`. Nhãn có `/` hoặc `()` thì đặt trong ngoặc kép.

**Thuật ngữ phải dùng** (cả hai ngôn ngữ): `[[INP]]`, `[[p75]]`, `[[Main thread]]`, `[[Long task]]`, `[[Debounce]]`, `[[Virtualization]]`.

**URL ứng viên** (reviewer xác nhận ở bước (c); anchor chính xác do reviewer chốt):

| Dùng cho | URL |
|---|---|
| T2, C1 (ngưỡng, p75, tương tác chậm nhất, bỏ ngoại lệ) | `https://web.dev/articles/inp` (đã mở khi viết kế hoạch: có ngưỡng 200/500 ms ở p75 và quy tắc bỏ một ngoại lệ cho mỗi 50 tương tác) |
| C2 (ba phần của tương tác) | `https://web.dev/articles/optimize-inp` |
| C3 (CPU throttling) | `https://developer.chrome.com/docs/devtools/performance/reference` |
| C4 (long task từ 50 ms) | `https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongTaskTiming` hoặc `https://web.dev/articles/optimize-long-tasks` |
| C5 | `https://react.dev/reference/react/Profiler` hoặc `https://react.dev/learn/react-developer-tools` |
| C7, Đ1, Đ4 | `https://react.dev/reference/react/useDeferredValue` |
| C7, B2 | `https://react.dev/reference/react/useTransition`, `https://react.dev/reference/react/startTransition` |
| B1 | `https://react.dev/reference/react/useMemo` |
| C8 | `https://web.dev/articles/virtualize-long-lists-react-window`, `https://developer.chrome.com/docs/lighthouse/performance/dom-size` |
| C6 | `loai: chay`, `repro: repro/perf-03/` |

- [ ] **Step 7: Build (bước (b))**

Run: `npm run content`
Expected: `✓ Nội dung hợp lệ: 1 câu hỏi, 6 thuật ngữ, 14 mảng → generated/data/`

Run: lệnh kiểm tra thuật ngữ ở bước (b) của quy trình.
Expected: `✓ Mọi thuật ngữ đều được dùng`

- [ ] **Step 8: Bỏ `--pass-with-no-tests` và vẽ sơ đồ thật**

Trong `package.json`, đổi
```json
    "e2e:noi-dung": "playwright test -c playwright.noi-dung.config.ts --pass-with-no-tests",
```
thành
```json
    "e2e:noi-dung": "playwright test -c playwright.noi-dung.config.ts",
```

Run: `npm run test:e2e:noi-dung`
Expected: `2 passed` (`mermaid perf-03 (vi): 2 sơ đồ…` và `mermaid perf-03 (en): 2 sơ đồ…`). Sơ đồ nào lỗi cú pháp thì sửa trong `perf-03.md` và chạy lại.

- [ ] **Step 9: Kiểm chứng độc lập (bước (c))**

Controller giao cho reviewer mới với prompt ở mục "Quy trình…", thay `<ID>` = `perf-03` và `<ĐƯỜNG DẪN>` = `content/cau-hoi/hieu-nang/perf-03.md`. Reviewer phải chạy `node content/repro/perf-03/do-tu-dong.mjs`.
Expected: reviewer trả về bảng và kết luận ĐẠT, hoặc danh sách cần sửa.

- [ ] **Step 10: Sửa theo kết quả kiểm chứng (bước (d)), chạy lại kiểm tra**

Run: `npm run content && npm test && npm run test:e2e:noi-dung`
Expected: `✓ Nội dung hợp lệ: 1 câu hỏi, 6 thuật ngữ, 14 mảng …`, 284 test pass, `2 passed`. Reviewer đã kết luận ĐẠT.

- [ ] **Step 11: Commit**

```bash
git add content/tu-vung.yaml content/repro/perf-03 content/cau-hoi/hieu-nang/perf-03.md package.json
git commit -m "$(cat <<'EOF'
nội dung: perf-03 (INP 480ms khi gõ tìm kiếm) + repro trình duyệt + 6 thuật ngữ; bật kiểm Mermaid thật

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

- [ ] **Step 12: Gửi người dùng duyệt (bước (e))**

Controller gửi người dùng: đường dẫn `content/cau-hoi/hieu-nang/perf-03.md`, cách xem (`npm run dev`, mở `#/cau/perf-03`), cách chạy repro (README), và bảng kiểm chứng. Ghi vào danh sách "chờ duyệt trước khi merge".

---

### Task 8: Câu `ai-01` (hủy giữa chừng luồng chat AI đang stream)

Spec mục 8 phần 4: tầng Sâu, có repro Node mà CI chạy.

**Files:**
- Modify: `content/tu-vung.yaml`
- Create: `content/repro/ai-01/README.md`, `content/repro/ai-01/run.mjs`, `content/cau-hoi/ai-features/ai-01.md`

- [ ] **Step 1: Thêm thuật ngữ vào cuối `content/tu-vung.yaml`**

```yaml

# --- ai-01 ---
SSE:
  day-du: Server-Sent Events
  vi: Luồng sự kiện một chiều từ server tới trình duyệt qua một kết nối HTTP giữ mở
  en: One-way stream of events from server to browser over a long-lived HTTP response
  phat-am: /ˌɛs ɛs ˈiː/
  vi-du: "The model's tokens arrive as SSE data lines."
Token:
  vi: Đơn vị văn bản mà mô hình ngôn ngữ đọc và sinh ra; chi phí thường tính theo số token
  en: The unit of text a language model reads and generates; usage is usually billed per token
  phat-am: /ˈtoʊkən/
  vi-du: "If the server ignores the disconnect, it keeps generating tokens nobody will read."
Streaming:
  vi: Gửi phản hồi thành nhiều phần ngay khi có, thay vì đợi xong toàn bộ
  en: Sending a response in pieces as they become available instead of all at once
  phat-am: /ˈstriːmɪŋ/
  vi-du: "Streaming makes the first words appear quickly."
AbortController:
  vi: API của trình duyệt và Node dùng để hủy một thao tác bất đồng bộ như fetch qua một AbortSignal
  en: Web API, also in Node, that cancels async work such as fetch through an AbortSignal
  phat-am: /əˈbɔːrt kənˈtroʊlər/
  vi-du: "The Stop button calls abort() on the request's AbortController."
```

- [ ] **Step 2: Tạo `content/repro/ai-01/run.mjs`**

File này đã chạy 5 lần liên tiếp trên Node 22.15.1 khi viết kế hoạch, lần nào cũng thoát 0 (output mẫu ở README).

```js
// Repro ai-01: hủy giữa chừng một luồng stream kiểu SSE.
// Chạy hai server giả lập "sinh token": một server nghe sự kiện 'close' của response và dừng,
// một server bỏ qua sự kiện đó. Client giống nhau: fetch + AbortController, hủy sau ABORT_AFTER chunk.
// Tự kiểm tra kết quả: đúng kỳ vọng thì thoát mã 0, sai thì in lý do và thoát mã 1.
import http from 'node:http';

const CHUNK_MS = 20; // server sinh một chunk mỗi 20 ms
const MAX_CHUNKS = 200; // nếu không bị hủy, luồng dài 200 chunk (khoảng 4 giây)
const ABORT_AFTER = 5; // client hủy sau khi nhận 5 chunk
const STOP_BOUND_MS = 500; // server đúng phải thấy kết nối đóng trong vòng 500 ms sau khi hủy
const OBSERVE_MS = 400; // thời gian quan sát tiếp sau khi hủy

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer(listenForClose) {
  const state = { produced: 0, closedAt: null, timers: new Set() };
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
    const timer = setInterval(() => {
      if (state.produced >= MAX_CHUNKS) {
        clearInterval(timer);
        res.end();
        return;
      }
      state.produced++;
      res.write(`data: token-${state.produced}\n\n`);
    }, CHUNK_MS);
    state.timers.add(timer);
    if (listenForClose) {
      // 'close' của response: response đã xong HOẶC kết nối bị cắt sớm.
      // writableEnded = false nghĩa là server chưa gọi res.end(), tức client đã bỏ đi.
      res.on('close', () => {
        if (!res.writableEnded) {
          clearInterval(timer);
          state.closedAt = Date.now();
        }
      });
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, state, port: server.address().port }));
  });
}

async function streamThenAbort(port) {
  const controller = new AbortController();
  const res = await fetch(`http://127.0.0.1:${port}/chat`, { signal: controller.signal });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let abortedAt = null;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      received += (decoder.decode(value, { stream: true }).match(/^data: /gm) ?? []).length;
      if (received >= ABORT_AFTER && abortedAt === null) {
        abortedAt = Date.now();
        controller.abort();
      }
    }
  } catch (e) {
    if (e.name !== 'AbortError') throw e;
  }
  return { received, abortedAt };
}

async function scenario(listenForClose) {
  const { server, state, port } = await startServer(listenForClose);
  const { received, abortedAt } = await streamThenAbort(port);
  const producedAtAbort = state.produced;
  await sleep(OBSERVE_MS);
  const producedAfter = state.produced;
  for (const t of state.timers) clearInterval(t);
  server.closeAllConnections();
  server.close();
  return { received, abortedAt, producedAtAbort, producedAfter, closedAt: state.closedAt };
}

const errors = [];

const good = await scenario(true);
console.log(
  `[server nghe 'close'] client nhận ${good.received} chunk rồi hủy; server đã sinh ${good.producedAtAbort} chunk lúc hủy, ` +
    `${good.producedAfter} chunk sau ${OBSERVE_MS} ms; thấy kết nối đóng sau ` +
    `${good.closedAt === null ? 'không bao giờ' : `${good.closedAt - good.abortedAt} ms`}`,
);
if (good.closedAt === null) errors.push("server nghe 'close' nhưng không thấy kết nối đóng");
else if (good.closedAt - good.abortedAt > STOP_BOUND_MS)
  errors.push(`server thấy kết nối đóng quá muộn: ${good.closedAt - good.abortedAt} ms > ${STOP_BOUND_MS} ms`);
if (good.producedAfter - good.producedAtAbort > 2)
  errors.push(`server nghe 'close' vẫn sinh thêm ${good.producedAfter - good.producedAtAbort} chunk sau khi client hủy`);

const bad = await scenario(false);
console.log(
  `[server bỏ qua 'close'] client nhận ${bad.received} chunk rồi hủy; server đã sinh ${bad.producedAtAbort} chunk lúc hủy, ` +
    `${bad.producedAfter} chunk sau ${OBSERVE_MS} ms`,
);
if (bad.producedAfter - bad.producedAtAbort < 10)
  errors.push(`server bỏ qua 'close' lẽ ra phải tiếp tục sinh chunk, nhưng chỉ sinh thêm ${bad.producedAfter - bad.producedAtAbort}`);

if (errors.length) {
  console.error(`✗ Repro ai-01 KHÔNG đạt kỳ vọng:\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
console.log('✓ Repro ai-01 đạt kỳ vọng: chỉ server nghe sự kiện close mới ngừng sinh token sau khi client hủy');
process.exit(0);
```

- [ ] **Step 3: Tạo `content/repro/ai-01/README.md`**

````markdown
# Repro ai-01: hủy giữa chừng luồng stream

## Mục đích

Cho thấy client hủy request bằng `AbortController` là **chưa đủ**: server chỉ ngừng sinh dữ liệu khi nó nghe sự kiện `'close'` của response.

Repro chạy hai server giả lập "sinh token" trên `127.0.0.1`. Mỗi server gửi một chunk định dạng SSE (`data: …` cộng một dòng trống) mỗi 20 ms, tối đa 200 chunk. Client dùng `fetch` có `signal`, đọc body bằng `getReader()`, rồi gọi `abort()` sau khi nhận đủ 5 chunk.

- Server 1 nghe `res.on('close')`. Khi `res.writableEnded` vẫn là `false`, tức client đã bỏ đi trước khi server gọi `res.end()`, server dừng bộ sinh.
- Server 2 không nghe gì và cứ tiếp tục sinh. Đây là chỗ một server thật sẽ tiếp tục gọi mô hình và tốn token.

`run.mjs` tự kiểm tra kết quả. Đúng kỳ vọng thì thoát 0, sai thì in `✗ …` và thoát 1, nên CI sẽ đỏ.

## Lệnh chạy

```bash
node content/repro/ai-01/run.mjs
```

Có thể chạy `npm run repro` thay thế: lệnh này chạy mọi repro có `run.mjs`, và CI dùng đúng lệnh đó. Cần Node 22 (có sẵn `fetch`). Không cần mạng: server nghe trên cổng ngẫu nhiên của `127.0.0.1`.

## Kết quả kỳ vọng

- **Server nghe `'close'`:** thấy kết nối đóng trong vòng 500 ms sau khi client hủy (thực tế chỉ vài ms), và không sinh thêm chunk nào sau đó (cho phép lệch tối đa 2 chunk vì thời gian).
- **Server bỏ qua `'close'`:** vẫn sinh thêm ít nhất 10 chunk trong 400 ms sau khi client hủy.
- Dòng cuối là `✓ Repro ai-01 đạt kỳ vọng…`, mã thoát 0.

## Output khi viết kế hoạch

Node 22.15.1, Windows 11:

```text
[server nghe 'close'] client nhận 5 chunk rồi hủy; server đã sinh 5 chunk lúc hủy, 5 chunk sau 400 ms; thấy kết nối đóng sau 5 ms
[server bỏ qua 'close'] client nhận 5 chunk rồi hủy; server đã sinh 5 chunk lúc hủy, 18 chunk sau 400 ms
✓ Repro ai-01 đạt kỳ vọng: chỉ server nghe sự kiện close mới ngừng sinh token sau khi client hủy
```
````

- [ ] **Step 4: Chạy repro**

Run: `node content/repro/ai-01/run.mjs && npm run repro`
Expected: lệnh đầu in ba dòng như README, mã thoát 0. `npm run repro` in `✓ ai-01 (… ms)` kèm output đã thụt lề, rồi `✓ 1 repro đạt`.

- [ ] **Step 5: Viết `content/cau-hoi/ai-features/ai-01.md` (bước (a))**

Frontmatter:
```yaml
---
id: ai-01
mang: ai-features
tang: sau
tags: [streaming, sse, abort-controller, llm]
lien-quan: [perf-03]
cap-nhat: 2026-11-27
---
```
Tiêu đề: vi `# Bấm Dừng nhưng câu trả lời AI vẫn chạy: hủy luồng stream đúng cách`, en `# Stop is clicked but the AI answer keeps going: cancelling a stream properly`. Phần còn lại dùng cùng khung 8 mục như Task 7.

**Tiêu chí chấp nhận cho `ai-01`:**

| Mã | Mục | Khẳng định hoặc nội dung bắt buộc | Bằng chứng |
|---|---|---|---|
| T1 | Tình huống | "Giả sử" một app chat trả lời bằng [[Streaming]] qua [[SSE]]. Người dùng bấm Dừng, chữ ngừng hiện, nhưng log server và hóa đơn cho thấy [[Token]] vẫn được sinh tới hết câu. Không bịa con số hóa đơn; nếu cần một con số thì lấy từ repro (xem C6). | 🧪 nếu dùng số của repro, nếu không thì không cần |
| Q | Câu hỏi | Làm sao để bấm Dừng thật sự dừng, từ giao diện tới server và tới lời gọi mô hình? | — |
| C1 | Cách xử lý | Client: tạo một [[AbortController]] cho mỗi request, truyền `signal` vào `fetch`, và gọi `abort()` khi bấm Dừng. Khi bị hủy, `fetch` hoặc việc đọc body bị reject với lỗi tên `AbortError`. | 📖 MDN AbortController / `abort()` / fetch |
| C2 | Cách xử lý | Vì sao app chat thường dùng `fetch` đọc stream thay cho `EventSource`: constructor của `EventSource` chỉ nhận URL và tùy chọn `withCredentials`, không gửi được body POST (lịch sử hội thoại) hay header tùy ý. `EventSource` có `close()` riêng. | 📖 MDN EventSource() constructor, MDN EventSource |
| C3 | Cách xử lý | Định dạng SSE: mỗi sự kiện gồm các dòng `data: …`, kết thúc bằng một dòng trống. MIME type là `text/event-stream`. | 📖 MDN Using server-sent events |
| C4 | Cách xử lý | Server Node: nghe `res.on('close')`. Sự kiện này báo response đã xong **hoặc** kết nối bị cắt sớm. Phân biệt hai trường hợp bằng `res.writableEnded`. Khi bị cắt sớm thì dừng vòng sinh. | 📖 tài liệu Node `http` (`response` event `'close'`, `response.writableEnded`) |
| C5 | Cách xử lý | Server phải truyền việc hủy xuống lời gọi mô hình phía upstream, ví dụ truyền một `AbortSignal` vào request upstream. Nếu không, upstream có thể vẫn chạy tiếp. Việc nhà cung cấp mô hình có ngừng tính phí khi kết nối đóng hay không thì tùy nhà cung cấp, nên phải kiểm tài liệu của chính họ. | 💭 `chua-kiem` kèm `ghi-chu`, vì hành vi khác nhau theo nhà cung cấp |
| C6 | Cách xử lý | Kết quả repro: client hủy sau 5 chunk. Server nghe `'close'` thấy kết nối đóng chỉ sau vài ms và không sinh thêm chunk nào. Server bỏ qua `'close'` vẫn sinh thêm hơn 10 chunk trong 400 ms sau khi bị hủy. | 🧪 `repro/ai-01/` |
| C7 | Cách xử lý | Các trạng thái giao diện: `đang chờ` → `đang stream` → (`đã dừng`, giữ lại phần chữ đã nhận và có nhãn "đã dừng") / `hoàn tất` / `lỗi`. `AbortError` do người dùng chủ động thì **không** hiện như lỗi mạng. | C1 cho phần `AbortError`; phần UX là 💭 nếu không có nguồn |
| B1 | Bẫy | Bẫy là chỉ ẩn phần chữ hoặc bỏ qua các chunk tiếp theo ở client mà không hủy request. Kết nối vẫn mở, server vẫn sinh, token vẫn bị tính. | 💭 cho "chỉ ẩn chữ" (suy luận trực tiếp); 🧪 C6 cho ý "server không nghe close thì vẫn sinh" |
| B2 | Bẫy | Bẫy thứ hai: client có `abort()` nhưng server không nghe `'close'`, nên server vẫn sinh. Repro cho thấy đúng điều này. | 🧪 `repro/ai-01/` |
| Đ1 | Đánh đổi | Lưu phần trả lời dở lên server để lịch sử hội thoại khớp với những gì người dùng thấy, đổi lại phải xử lý thêm trạng thái "dừng giữa chừng". | 💭 |
| Đ2 | Đánh đổi | Proxy hoặc CDN có thể gom (buffer) response, làm chunk tới chậm và làm server phát hiện kết nối đóng muộn hơn. | 💭, trừ khi reviewer tìm được nguồn chính thức |
| Đ3 | Đánh đổi | Gửi thêm một request "hủy" riêng (có id cuộc trả lời) cũng là một cách, hữu ích khi việc sinh chạy trong hàng đợi job tách khỏi kết nối HTTP. Đổi lại phải có thêm trạng thái phía server. | 💭 |
| F1–F5 | Câu đào sâu | Gợi ý: HTTP/2 hủy một stream thế nào so với HTTP/1.1 đóng kết nối; render từng token có làm khựng giao diện không (liên quan perf-03); hủy khi người dùng rời trang; thử lại hoặc tiếp tục sau khi mất mạng; việc sinh chạy qua hàng đợi job thì hủy thế nào. | — |
| M | Trả lời mẫu | Hủy ở cả ba tầng (client, server, upstream); vì sao chỉ ẩn chữ là sai; các trạng thái UI. Câu có con số phải có `{eN}`. | như trên |

**Sơ đồ** (mỗi ngôn ngữ hai sơ đồ):
- **D1** `sequenceDiagram`, participants: Người dùng, Giao diện, `fetch` (client), Server, Mô hình (upstream). Luồng: chunk đang chảy về (dùng `loop`) → Người dùng bấm Dừng → Giao diện gọi `controller.abort()` → kết nối đóng → Server nhận `res 'close'` (`writableEnded` = false) → Server hủy request upstream → Mô hình ngừng sinh. Giao diện giữ phần chữ đã nhận. Không dùng `;` trong message.
- **D2** `stateDiagram-v2`, trạng thái giao diện: `DangCho` → `DangStream` → `DaDung` (abort) / `HoanTat` (done) / `Loi` (error), có ghi chú `AbortError do người dùng → DaDung, không phải Loi`. Id trạng thái không có dấu cách và không dấu; nhãn hiển thị có dấu dùng cú pháp `state "Đang stream" as DangStream`.

**Thuật ngữ phải dùng:** `[[SSE]]`, `[[Token]]`, `[[Streaming]]`, `[[AbortController]]`.

**URL ứng viên:**

| Dùng cho | URL |
|---|---|
| C1 | `https://developer.mozilla.org/en-US/docs/Web/API/AbortController`, `https://developer.mozilla.org/en-US/docs/Web/API/AbortController/abort`, `https://developer.mozilla.org/en-US/docs/Web/API/Window/fetch` (mục exceptions / canceling a request) |
| C2 | `https://developer.mozilla.org/en-US/docs/Web/API/EventSource/EventSource`, `https://developer.mozilla.org/en-US/docs/Web/API/EventSource` |
| C3 | `https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events` |
| C4 | `https://nodejs.org/api/http.html#class-httpserverresponse`. Reviewer chốt anchor của mục `Event: 'close'` thuộc `http.ServerResponse` và của `response.writableEnded` (anchor dạng `#event-close_N` dễ đổi theo phiên bản, nên ưu tiên link tới mục lớn nếu anchor không ổn định) |
| C6, B2 | `loai: chay`, `repro: repro/ai-01/` |

- [ ] **Step 6: Build (bước (b))**

Run: `npm run content` rồi lệnh kiểm tra thuật ngữ.
Expected: `✓ Nội dung hợp lệ: 2 câu hỏi, 10 thuật ngữ, 14 mảng → generated/data/` và `✓ Mọi thuật ngữ đều được dùng`.

Run: `npm run test:e2e:noi-dung`
Expected: `4 passed`.

- [ ] **Step 7: Kiểm chứng độc lập (bước (c))**

Giao cho reviewer mới, với `<ID>` = `ai-01` và `<ĐƯỜNG DẪN>` = `content/cau-hoi/ai-features/ai-01.md`. Reviewer phải chạy `node content/repro/ai-01/run.mjs`.

- [ ] **Step 8: Sửa theo kết quả kiểm chứng (bước (d)), chạy lại kiểm tra**

Run: `npm run content && npm run repro && npm test && npm run test:e2e:noi-dung`
Expected: `2 câu hỏi, 10 thuật ngữ`, `✓ 1 repro đạt`, 284 test pass, `4 passed`. Reviewer đã kết luận ĐẠT.

- [ ] **Step 9: Commit**

```bash
git add content/tu-vung.yaml content/repro/ai-01 content/cau-hoi/ai-features/ai-01.md
git commit -m "$(cat <<'EOF'
nội dung: ai-01 (hủy luồng chat AI đang stream) + repro Node tự kiểm tra mà CI chạy + 4 thuật ngữ

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

- [ ] **Step 10: Gửi người dùng duyệt (bước (e))**

Như Step 12 của Task 7, với `#/cau/ai-01` và lệnh `node content/repro/ai-01/run.mjs`.

---

### Task 9: Câu `be-01` (khi nào cần Kafka thay vì một hàng đợi đơn giản)

Spec mục 8 phần 4: tầng Khái niệm, bằng chứng 📖 từ tài liệu chính thức. Câu này không có repro. Khẳng định nào không được một trang tài liệu chính thức nói trực tiếp thì phải là `chua-kiem`.

**Files:**
- Modify: `content/tu-vung.yaml`
- Create: `content/cau-hoi/backend/be-01.md`

- [ ] **Step 1: Thêm thuật ngữ vào cuối `content/tu-vung.yaml`**

```yaml

# --- be-01 ---
Kafka:
  day-du: Apache Kafka
  vi: Nền tảng lưu và truyền luồng sự kiện phân tán, lưu sự kiện dưới dạng log có thời hạn giữ
  en: Distributed event streaming platform that stores events in retained, append-only logs
  phat-am: /ˈkɑːfkə/
Topic:
  vi: Tên một luồng sự kiện trong Kafka; producer ghi vào, consumer đăng ký đọc
  en: A named stream of events in Kafka that producers write to and consumers subscribe to
  phat-am: /ˈtɒpɪk/
Partition:
  vi: Một phần của topic; sự kiện trong cùng partition được đọc đúng thứ tự đã ghi
  en: A slice of a topic; events in one partition are read in the order they were written
  phat-am: /pɑːrˈtɪʃən/
Offset:
  vi: Số thứ tự của một sự kiện trong partition, cũng là vị trí đọc mà consumer lưu lại
  en: The position of an event in a partition, also the read position a consumer keeps
  phat-am: /ˈɔːfsɛt/
Consumer group:
  vi: Nhóm consumer cùng chia nhau đọc một topic; mỗi nhóm nhận đủ mọi sự kiện
  en: A set of consumers that share the reading of a topic; each group gets every event
  phat-am: /kənˈsuːmər ɡruːp/
Retention:
  vi: Thời gian hoặc dung lượng mà Kafka giữ sự kiện, không phụ thuộc việc đã có ai đọc hay chưa
  en: How long or how much data Kafka keeps, regardless of whether it has been consumed
  phat-am: /rɪˈtɛnʃən/
Replay:
  vi: Đọc lại các sự kiện cũ bằng cách đưa vị trí đọc về một offset trước đó
  en: Re-reading past events by moving the read position back to an earlier offset
  phat-am: /ˈriːpleɪ/
  vi-du: "After fixing the bug we replayed the last few days of events."
Job queue:
  vi: Hàng đợi công việc nền; mỗi job được một worker nhận, xác nhận xong thì bị xóa
  en: A queue of background jobs; each job goes to one worker and is removed once acknowledged
  phat-am: /dʒɒb kjuː/
Dead-letter queue:
  day-du: DLQ
  vi: Hàng đợi chứa các message xử lý thất bại quá số lần cho phép, để xem xét sau
  en: A queue that holds messages that failed processing too many times, for later inspection
  phat-am: /ˌdɛd ˈlɛtər kjuː/
```

- [ ] **Step 2: Viết `content/cau-hoi/backend/be-01.md` (bước (a))**

Frontmatter:
```yaml
---
id: be-01
mang: backend
tang: khai-niem
tags: [kafka, queue, event-streaming]
lien-quan: [ai-01]
cap-nhat: 2026-11-27
---
```
Tiêu đề: vi `# Khi nào cần Kafka thay vì một hàng đợi job đơn giản`, en `# When do you need Kafka instead of a simple job queue`. Phần còn lại dùng khung 8 mục như Task 7. Câu ở tầng Khái niệm, nên mục tiêu là trao đổi được với team backend, không đi sâu vào vận hành.

**Tiêu chí chấp nhận cho `be-01`:**

| Mã | Mục | Khẳng định hoặc nội dung bắt buộc | Bằng chứng |
|---|---|---|---|
| T1 | Tình huống | "Đề bài": hệ thống đặt hàng đang dùng một [[Job queue]] để gửi email xác nhận. Giờ có thêm ba nhu cầu: team analytics và team gợi ý sản phẩm cũng cần mọi sự kiện "đơn đã tạo"; sửa xong một bug thì muốn xử lý lại sự kiện của vài ngày trước; các sự kiện của cùng một đơn phải được xử lý đúng thứ tự. Có người đề xuất "chuyển hết sang [[Kafka]]". | — (đề bài, không khẳng định sự thật) |
| Q | Câu hỏi | Khi nào Kafka đáng giá hơn một hàng đợi job, và khi nào thì không? | — |
| C1 | Cách xử lý | Kafka lưu sự kiện trong [[Topic]]. Sự kiện **không bị xóa sau khi được đọc**. Thời gian giữ ([[Retention]]) cấu hình theo từng topic. | 📖 kafka.apache.org/intro |
| C2 | Cách xử lý | Mặc định `retention.ms` là 604800000, tức 7 ngày. Câu này có số "7 ngày" (không thuộc danh sách đơn vị của build) nhưng vẫn phải có `{eN}`. | 📖 trang Topic Configs |
| C3 | Cách xử lý | Topic có nhiều producer và nhiều subscriber. Mỗi [[Consumer group]] nhận đủ mọi sự kiện. Trong một group, mỗi [[Partition]] được đúng một consumer đọc tại một thời điểm. Vì vậy analytics và gợi ý mỗi bên là một group riêng, không giành message của nhau. | 📖 intro (nhiều subscriber) và trang Design (một consumer cho mỗi partition trong mỗi group) |
| C4 | Cách xử lý | Thứ tự chỉ được đảm bảo **trong một partition**. Muốn sự kiện của cùng một đơn đúng thứ tự thì dùng mã đơn làm khóa, để chúng vào cùng một partition. | 📖 intro (đọc partition đúng thứ tự); phần "cùng khóa vào cùng partition" phải có nguồn (intro hoặc Design) hoặc là 💭 |
| C5 | Cách xử lý | Consumer tự giữ vị trí đọc ([[Offset]]) và có thể **chủ động lùi lại một offset cũ để đọc lại** ([[Replay]]). Đây là thứ giúp xử lý lại sự kiện sau khi sửa bug. | 📖 trang Design, mục Consumer Position |
| C6 | Cách xử lý | Trong một group, số consumer xử lý song song không vượt quá số partition. Consumer dư sẽ ngồi không. | 📖 trang Design, hoặc 💭 nếu reviewer không thấy câu nói trực tiếp |
| C7 | Cách xử lý | Kafka được thiết kế cho thông lượng cao (ghi tuần tự, gom batch). **Không đưa con số thông lượng nào** trừ khi trang tài liệu chính thức nêu đúng con số đó. | 📖 trang Design (mục Persistence / Efficiency) |
| C8 | Cách xử lý | Hàng đợi job làm tốt những việc Kafka cổ điển không nhắm tới: ack hoặc từ chối **từng message**, thử lại, hoãn message (delay), và đưa message lỗi vào [[Dead-letter queue]]. | 📖 tài liệu chính thức của một hệ hàng đợi: RabbitMQ (acks, dead-lettering) hoặc Amazon SQS (delay queues, DLQ) |
| C9 | Cách xử lý | Kafka bản mới có **share groups**: nhiều consumer cùng đọc một partition và ack từng bản ghi, gần với ngữ nghĩa hàng đợi. Phải ghi đúng trạng thái theo tài liệu: nếu trang ghi là preview hoặc early access thì nói vậy. | 📖 trang Design 4.4 (đã thấy nhắc share groups khi viết kế hoạch); reviewer xác nhận trạng thái và phiên bản |
| B1 | Bẫy | Bẫy là chọn Kafka cho mọi việc nền chỉ vì "nó scale". Với việc gửi email hay resize ảnh, cần retry và delay cho từng job, một hàng đợi đơn giản hơn và vận hành nhẹ hơn. | 💭 cho nhận định "vận hành nhẹ hơn"; C8 cho tính năng |
| B2 | Bẫy | Bẫy ngược lại là cố dùng hàng đợi job cho fan-out tới nhiều hệ thống, rồi phải tự nhân bản message, và không replay được vì message đã bị xóa sau khi ack. | C1, C3, C8 |
| Đ1 | Đánh đổi | Kafka thêm chi phí vận hành: cluster, lên kế hoạch số partition, theo dõi consumer bị tụt lại (lag). | 💭 |
| Đ2 | Đánh đổi | Số partition quyết định mức song song tối đa của một group (nối với C6); đổi số partition về sau sẽ ảnh hưởng tới việc khóa nào vào partition nào. | 📖 nếu có nguồn, nếu không thì 💭 |
| Đ3 | Đánh đổi | Có thể dùng cả hai: Kafka làm trục sự kiện, còn một consumer đẩy job cần retry hoặc delay vào hàng đợi. | 💭 |
| F1–F5 | Câu đào sâu | Gợi ý: exactly-once nghĩa là gì và đắt ở đâu; xử lý trùng lặp (idempotent consumer); thay đổi schema của sự kiện; log compaction khác retention theo thời gian thế nào; consumer lag là gì và theo dõi ra sao. | — |
| M | Trả lời mẫu | Ba tín hiệu nên chọn Kafka (replay, nhiều consumer group, thứ tự theo khóa và thông lượng cao) đối chiếu với ba tín hiệu nên chọn hàng đợi (job độc lập, retry hoặc delay hoặc DLQ từng message, team nhỏ). Có nhắc share groups như một điểm đang thay đổi. | như trên |

**Sơ đồ** (mỗi ngôn ngữ hai sơ đồ):
- **D1** `flowchart TD`, cây quyết định: thoi `Cần đọc lại sự kiện cũ?` → có → `Kafka`; không → thoi `Nhiều hệ thống cùng cần mỗi sự kiện?` → có → `Kafka: mỗi hệ thống một consumer group`; không → thoi `Cần retry, delay, DLQ cho từng job?` → có → `Hàng đợi job`; không → thoi `Cần thứ tự theo khóa và thông lượng rất cao?` → có → `Kafka: khóa theo mã đơn` / không → `Hàng đợi job là đủ`.
- **D2** `flowchart LR`: `Producer: dịch vụ đơn hàng` → subgraph `Topic don-hang` chứa `P0`, `P1`, `P2`. Subgraph `Group analytics` gồm hai consumer, chia nhau ba partition. Subgraph `Group goi-y` gồm một consumer đọc cả ba partition. Có ghi chú "mỗi group nhận đủ mọi sự kiện".

**Thuật ngữ phải dùng:** `[[Kafka]]`, `[[Topic]]`, `[[Partition]]`, `[[Offset]]`, `[[Consumer group]]`, `[[Retention]]`, `[[Replay]]`, `[[Job queue]]`, `[[Dead-letter queue]]`.

**URL ứng viên.** Nên dùng URL có số phiên bản. Trang `https://kafka.apache.org/documentation/#…` không có số phiên bản hiện chỉ là trang chuyển hướng bằng JavaScript, nên WebFetch không thấy nội dung, và link checker sẽ báo "sống" dù anchor không trỏ đúng chỗ.

| Dùng cho | URL |
|---|---|
| C1, C3, C4 | `https://kafka.apache.org/intro`. Đã mở khi viết kế hoạch: có "events are not deleted after consumption", retention theo topic, "multi-producer and multi-subscriber", và đọc partition "in exactly the same order" |
| C3, C5, C6, C7, C9 | `https://kafka.apache.org/44/design/design/`. Đã mở: có "A consumer can deliberately rewind back to an old offset and re-consume data", "consumed by exactly one consumer within each subscribing consumer group", và nhắc tới share groups |
| C2 | `https://kafka.apache.org/44/configuration/topic-configs/`. Đã mở: `retention.ms`, mặc định 604800000 (7 ngày) |
| C8 | `https://www.rabbitmq.com/docs/confirms`, `https://www.rabbitmq.com/docs/dlx`, `https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-delay-queues.html`, `https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html` |

- [ ] **Step 3: Build (bước (b))**

Run: `npm run content` rồi lệnh kiểm tra thuật ngữ.
Expected: `✓ Nội dung hợp lệ: 3 câu hỏi, 19 thuật ngữ, 14 mảng → generated/data/` và `✓ Mọi thuật ngữ đều được dùng`.

Run: `npm run test:e2e:noi-dung`
Expected: `6 passed`.

- [ ] **Step 4: Kiểm chứng độc lập (bước (c))**

Giao cho reviewer mới, với `<ID>` = `be-01` và `<ĐƯỜNG DẪN>` = `content/cau-hoi/backend/be-01.md`. Dặn thêm: "Câu này chỉ có bằng chứng nguon và chua-kiem. Hãy đặc biệt chặt với C4, C6, C9."

- [ ] **Step 5: Sửa theo kết quả kiểm chứng (bước (d)), chạy lại kiểm tra**

Run: `npm run content && npm test && npm run test:e2e:noi-dung && npm run links`
Expected: `3 câu hỏi, 19 thuật ngữ`, 284 test pass, `6 passed`. `npm run links` in `✓ N link đều mở được`, với N là số URL khác nhau. Nếu có cảnh báo, kiểm lại URL đó trong trình duyệt và sửa nếu nó thật sự hỏng. Reviewer đã kết luận ĐẠT.

- [ ] **Step 6: Commit**

```bash
git add content/tu-vung.yaml content/cau-hoi/backend/be-01.md
git commit -m "$(cat <<'EOF'
nội dung: be-01 (Kafka hay hàng đợi job) với nguồn từ tài liệu chính thức + 9 thuật ngữ

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

- [ ] **Step 7: Gửi người dùng duyệt (bước (e))**

Như Step 12 của Task 7, với `#/cau/be-01`.

---

### Task 10: README song ngữ

Spec mục 8 phần 5: README gốc song ngữ, gồm cách chạy app, cách viết một câu mới, và ý nghĩa ba nhãn bằng chứng. README cũng có phần test và CI, và cách bật deploy Pages. Workflow deploy **không** được tạo.

**Files:**
- Create: `README.md`

- [ ] **Step 1: Tạo `README.md`**

`````markdown
# Ôn phỏng vấn Senior Frontend · Senior Frontend Interview Prep

[Tiếng Việt](#tiếng-việt) · [English](#english)

---

## Tiếng Việt

Bộ câu hỏi ôn phỏng vấn vị trí **Senior Frontend**, song ngữ Việt và Anh, kèm một web app để ôn theo lịch lặp lại ngắt quãng. Mỗi câu mở bằng một tình huống production có số liệu, có ít nhất một sơ đồ, và mỗi khẳng định gắn một trong ba nhãn bằng chứng (xem [Ba nhãn bằng chứng](#ba-nhãn-bằng-chứng)).

- Nội dung nằm trong `content/` (Markdown và YAML). Bước build kiểm tra nội dung theo quy tắc rồi sinh JSON.
- Web app (`app/`, Vite + React) không có server. Tiến độ ôn lưu trong IndexedDB của trình duyệt, xuất và nhập được bằng file sao lưu.
- Có hai bản phát hành: bản cho GitHub Pages (`dist/`) và bản **một file HTML** chạy offline qua `file://` (`dist-offline/index.html`).

Thiết kế chi tiết: [docs/superpowers/specs/2026-11-26-nen-tang-on-tap-design.md](docs/superpowers/specs/2026-11-26-nen-tang-on-tap-design.md).

### Chạy app

Cần Node 22 trở lên.

```bash
npm ci                 # cài dependency theo package-lock.json
npm run dev            # kiểm tra nội dung rồi mở dev server (Vite in địa chỉ, thường là http://localhost:5173/)
npm run build          # bản GitHub Pages → dist/
npm run build:offline  # bản một file → dist-offline/index.html, mở thẳng bằng trình duyệt
npm run preview        # xem dist/ tại http://localhost:4174/ (sau npm run build)
```

Xem app với bộ nội dung mẫu nhỏ mà E2E dùng (`app/e2e/fixtures/content/`):

```bash
npm run build:fixture && npm run preview:fixture   # http://localhost:4173/
```

### Cấu trúc

```
content/
  mang.yaml              14 mảng kiến thức
  tu-vung.yaml           từ vựng: thuật ngữ → nghĩa vi/en, phát âm
  cau-hoi/<mang>/<id>.md câu hỏi
  repro/<id>/            repro cho bằng chứng "đã chạy"
scripts/content/         kiểm tra nội dung + sinh JSON (npm run content)
scripts/repro/           chạy mọi repro có run.mjs (npm run repro)
scripts/links/           kiểm tra link trong bằng chứng (npm run links)
app/                     web app; app/e2e/ là test Playwright
.github/workflows/       CI và kiểm tra link hằng tuần
```

### Viết một câu hỏi mới

1. Tạo `content/cau-hoi/<mang>/<id>.md`. `<mang>` là một `id` trong `content/mang.yaml`. `<id>` chỉ gồm chữ thường, số, dấu gạch ngang, và trùng tên file.
2. Viết theo khuôn sau. Ví dụ đầy đủ có ở `content/cau-hoi/hieu-nang/perf-03.md`.

````markdown
---
id: perf-04
mang: hieu-nang
tang: sau                 # sau | vung | khai-niem
tags: [inp]
lien-quan: [perf-03]      # id câu khác, phải tồn tại
cap-nhat: 2026-12-01
---

:::vi
# Tiêu đề câu hỏi
## Tình huống
Giả sử [[INP]] ở [[p75]] là 480 ms {e1}.
## Câu hỏi
## Sơ đồ
```mermaid
flowchart LR
  A[Gõ phím] --> B[Task dài]
```
## Cách xử lý
## Bẫy: cách sửa hiển nhiên mà sai
## Đánh đổi
## Câu đào sâu
## Trả lời mẫu 60 giây
:::

:::en
# Question title
## Scenario
## Question
## Diagram
## How to approach it
## Trap: the obvious fix that is wrong
## Trade-offs
## Follow-up questions
## 60-second model answer
:::

:::bang-chung
- id: e1
  loai: nguon             # chay | nguon | chua-kiem
  url: https://web.dev/articles/inp
:::
````

3. Quy tắc chính:
   - Mỗi khối ngôn ngữ có một tiêu đề `#` và đúng **8 mục `##`**, đúng tên và thứ tự như trên. Không viết gì giữa `#` và `##` đầu tiên.
   - Mỗi khối có **ít nhất một sơ đồ Mermaid**, và số sơ đồ của hai khối bằng nhau. Nhãn trên sơ đồ viết bằng ngôn ngữ của khối.
   - `[[Thuật ngữ]]` phải có trong `content/tu-vung.yaml`, với các trường `vi`, `en`, `phat-am` (tùy chọn thêm `day-du`, `vi-du`).
   - `{eN}` trỏ tới bằng chứng `id: eN`. Mọi bằng chứng phải được dùng ít nhất một lần.
   - Câu nào có **số kèm đơn vị** (ms, s, giây, phút, %, KB, MB, GB, fps, req/s…) thì phải có `{eN}` trong cùng câu, đặt trước dấu chấm.
   - Thẻ HTML trong văn xuôi phải đặt trong backtick, ví dụ `` `<input>` ``.
   - Tình huống được trình bày là tình huống ("Giả sử…", "Đề bài…"), không bịa giai thoại cá nhân.
4. Chạy `npm run content`. Lỗi có dạng `file:dòng [quy-tắc] lý do`, ví dụ:

   ```
   cau-hoi/hieu-nang/perf-04.md:13 [so-lieu] Con số "480 ms" cần nhãn bằng chứng {eN} trong cùng câu (đặt trước dấu chấm)
   ```

   | Quy tắc | Nghĩa là | Cách sửa |
   |---|---|---|
   | `cu-phap` | Frontmatter hoặc khối `:::` sai cú pháp, hoặc có nội dung nằm ngoài khối | Kiểm tra `---` đầu/cuối, mỗi khối mở bằng `:::vi`/`:::en`/`:::bang-chung` và đóng bằng `:::` |
   | `frontmatter` | `id` khác tên file, `mang` không có trong `mang.yaml`, file sai thư mục, `tang` hoặc `cap-nhat` sai | Sửa frontmatter hoặc chuyển file vào `cau-hoi/<mang>/` |
   | `muc` | Thiếu khối, sai hoặc thiếu mục `##`, nhiều hơn một `#`, có chữ trước `##` đầu tiên, `{eN}`/`[[…]]` trong tiêu đề, không có sơ đồ, số sơ đồ lệch | Làm theo đúng khuôn 8 mục |
   | `thuat-ngu` | `[[X]]` chưa có trong `tu-vung.yaml` | Thêm thuật ngữ, hoặc sửa chính tả (phân biệt hoa thường) |
   | `bang-chung` | `{eN}` không tồn tại, bằng chứng không được dùng, trùng id, `chay` thiếu repro hoặc README thiếu mục `## Mục đích`/`## Lệnh chạy`/`## Kết quả kỳ vọng`, `nguon` thiếu `url` `https://` | Sửa khối `:::bang-chung` hoặc thư mục repro |
   | `lien-quan` | Trỏ tới id không tồn tại, hoặc trỏ về chính câu này | Sửa danh sách `lien-quan` |
   | `so-lieu` | Số kèm đơn vị mà không có `{eN}` trong cùng câu | Thêm `{eN}` trước dấu chấm, hoặc bỏ con số |
   | `html-tho` | Thẻ HTML trong văn xuôi | Đặt trong backtick |
   | `id-trung` | Hai file cùng `id` | Đổi một id |
   | `danh-muc` | `mang.yaml` hoặc `tu-vung.yaml` sai cấu trúc | Sửa theo thông báo |

5. Cú pháp sơ đồ Mermaid **không** được kiểm ở `npm run content`. Hãy chạy `npm run test:e2e:noi-dung`: lệnh này build bản thật và vẽ mọi sơ đồ trong Chromium. CI cũng chạy bước này.

**Repro.** Bằng chứng `loai: chay` cần thư mục `content/repro/<id>/` có `README.md` gồm ba mục `## Mục đích`, `## Lệnh chạy`, `## Kết quả kỳ vọng`. Nếu thư mục có `run.mjs`, CI sẽ chạy nó bằng Node (`npm run repro`). `run.mjs` phải **tự kiểm tra** kết quả: đúng kỳ vọng thì thoát mã 0, sai thì in lý do và thoát mã 1. Repro cần trình duyệt hoặc DevTools thì không có `run.mjs`; người đọc chạy tay theo README.

### Ba nhãn bằng chứng

| Nhãn | Trong file | Đảm bảo | **Không** đảm bảo |
|---|---|---|---|
| 🧪 đã chạy | `loai: chay`, `repro: repro/<id>/` | Thư mục repro tồn tại và README có đủ ba mục. Nếu có `run.mjs`, CI chạy nó mỗi lần push và đỏ khi kết quả sai kỳ vọng | Repro chạy tay không được CI chạy. Repro nào cũng chỉ chứng minh điều nó đo, trên máy đã đo. Không có gì tự kiểm tra rằng câu văn mô tả đúng kết quả repro |
| 📖 có nguồn | `loai: nguon`, `url: https://…` | Có một URL `https://`. Mỗi tuần một job kiểm tra link và **cảnh báo** khi link không mở được | Build **không** kiểm tra trang đó có thật sự nói điều câu văn khẳng định. Job kiểm tra link không xem anchor `#…` có đúng mục hay không |
| 💭 chưa kiểm | `loai: chua-kiem`, nên có `ghi-chu` | Người viết đã tự nhận đây là kinh nghiệm chung, chưa kiểm | Không đảm bảo gì về tính đúng. Hãy đọc như một ý kiến |

Nói ngắn gọn: **build kiểm tra rằng bằng chứng tồn tại, không kiểm tra rằng bằng chứng đúng.** Việc đó do người làm: mỗi câu mẫu trong repo đã qua một lượt kiểm chứng độc lập (mở từng nguồn, chạy từng repro) trước khi merge. Câu mới cũng nên làm như vậy.

### Test và CI

```bash
npm test                  # unit + component (Vitest)
npm run typecheck         # TypeScript
npm run repro             # chạy mọi content/repro/*/run.mjs
npm run test:e2e          # E2E Playwright trên bộ nội dung fixture (cần: npx playwright install chromium)
npm run test:e2e:noi-dung # build nội dung thật và vẽ mọi sơ đồ Mermaid
npm run links             # kiểm tra link trong bằng chứng (cần mạng, chỉ cảnh báo)
```

GitHub Actions:

- `.github/workflows/ci.yml` chạy mỗi lần push và mỗi pull request: `npm run content` → `npm run repro` → `npm test` → `npm run typecheck` → `npm run build` → `npm run build:offline` → E2E trên fixture → vẽ sơ đồ của nội dung thật.
- `.github/workflows/link-check.yml` chạy 02:00 UTC mỗi thứ Hai, và chạy tay được từ tab Actions. Link hỏng hiện thành cảnh báo và bảng tóm tắt; job không đỏ vì link hỏng.

### Bật deploy GitHub Pages (đang tắt)

Deploy đang **tắt có chủ ý**: bật lên thì toàn bộ nội dung sẽ công khai. Khi đã quyết định bật:

1. Vào **Settings → Pages**, đặt **Source** là **GitHub Actions**. Repo private có thể cần gói trả phí mới dùng được Pages; hãy kiểm tra gói của bạn.
2. Tạo `.github/workflows/deploy-pages.yml`:

   ```yaml
   name: Deploy Pages
   on:
     push:
       branches: [main]
     workflow_dispatch:
   permissions:
     contents: read
     pages: write
     id-token: write
   concurrency:
     group: pages
     cancel-in-progress: false
   jobs:
     deploy:
       runs-on: ubuntu-latest
       environment:
         name: github-pages
         url: ${{ steps.deployment.outputs.page_url }}
       steps:
         - uses: actions/checkout@v7
         - uses: actions/setup-node@v7
           with:
             node-version: 22
             cache: npm
         - run: npm ci
         - run: npm run build
         - uses: actions/configure-pages@v6
         - uses: actions/upload-pages-artifact@v5
           with:
             path: dist
         - id: deployment
           uses: actions/deploy-pages@v5
   ```

3. Push lên `main`. App dùng hash routing và `base: './'`, nên chạy được ở đường dẫn con `https://<user>.github.io/<repo>/` mà không cần cấu hình thêm.

Muốn chia sẻ riêng mà không công khai thì gửi file `dist-offline/index.html` (bản một file).

---

## English

A bilingual (Vietnamese and English) set of interview questions for **Senior Frontend** roles, plus a web app for spaced-repetition review. Each question opens with a production scenario that has numbers, has at least one diagram, and every claim carries one of three evidence labels (see [The three evidence labels](#the-three-evidence-labels)).

- Content lives in `content/` (Markdown and YAML). A build step checks it against a set of rules, then generates JSON.
- The web app (`app/`, Vite + React) has no server. Review progress is stored in the browser's IndexedDB and can be exported and imported as a backup file.
- There are two builds: one for GitHub Pages (`dist/`) and a **single HTML file** that runs offline from `file://` (`dist-offline/index.html`).

Full design: [docs/superpowers/specs/2026-11-26-nen-tang-on-tap-design.md](docs/superpowers/specs/2026-11-26-nen-tang-on-tap-design.md) (Vietnamese).

### Running the app

Requires Node 22 or newer.

```bash
npm ci                 # install dependencies from package-lock.json
npm run dev            # check content, then start the dev server (Vite prints the URL, usually http://localhost:5173/)
npm run build          # GitHub Pages build → dist/
npm run build:offline  # single-file build → dist-offline/index.html, open it directly in a browser
npm run preview        # serve dist/ at http://localhost:4174/ (after npm run build)
```

To view the app with the small sample content used by E2E tests (`app/e2e/fixtures/content/`):

```bash
npm run build:fixture && npm run preview:fixture   # http://localhost:4173/
```

### Layout

```
content/
  mang.yaml              the 14 knowledge areas
  tu-vung.yaml           glossary: term → vi/en meaning, pronunciation
  cau-hoi/<area>/<id>.md questions
  repro/<id>/            reproductions behind "reproduced" evidence
scripts/content/         content checks + JSON generation (npm run content)
scripts/repro/           runs every repro that has a run.mjs (npm run repro)
scripts/links/           checks the links in evidence (npm run links)
app/                     the web app; app/e2e/ holds the Playwright tests
.github/workflows/       CI and the weekly link check
```

### Writing a new question

1. Create `content/cau-hoi/<area>/<id>.md`. `<area>` is an `id` from `content/mang.yaml`. `<id>` uses lowercase letters, digits and hyphens, and must match the file name.
2. Follow the template shown in the Vietnamese section above. The section headings are fixed and must appear exactly as written, in both languages. A full example is `content/cau-hoi/hieu-nang/perf-03.md`.
3. Main rules:
   - Each language block has one `#` title and exactly **8 `##` sections**, with the exact names and order of the template. Nothing may appear between the `#` title and the first `##`.
   - Each block has **at least one Mermaid diagram**, and both blocks have the same number of diagrams. Diagram labels are written in the block's language.
   - Every `[[Term]]` must exist in `content/tu-vung.yaml` with `vi`, `en` and `phat-am` (pronunciation). `day-du` (full name) and `vi-du` (example sentence) are optional.
   - `{eN}` refers to the evidence item `id: eN`. Every evidence item must be used at least once.
   - Any sentence with a **number plus a unit** (ms, s, %, KB, MB, GB, fps, req/s, minutes, seconds…, including the Vietnamese giây/phút/phần trăm) must contain an `{eN}` in the same sentence, placed before the full stop.
   - HTML tags in prose must be in backticks, e.g. `` `<input>` ``.
   - Scenarios are presented as scenarios ("Suppose…", "The prompt is…"). Never invent personal anecdotes.
4. Run `npm run content`. Errors look like `file:line [rule] reason`. The rule names are listed in the table in the Vietnamese section: `cu-phap` (syntax), `frontmatter`, `muc` (sections and diagrams), `thuat-ngu` (glossary term), `bang-chung` (evidence), `lien-quan` (related ids), `so-lieu` (numbers need evidence), `html-tho` (raw HTML), `id-trung` (duplicate id), `danh-muc` (catalog files).
5. Mermaid syntax is **not** checked by `npm run content`. Run `npm run test:e2e:noi-dung`, which builds the real content and renders every diagram in Chromium. CI runs this step too.

**Repros.** `loai: chay` evidence needs a `content/repro/<id>/` folder with a `README.md` that has the three sections `## Mục đích` (purpose), `## Lệnh chạy` (how to run) and `## Kết quả kỳ vọng` (expected result). If the folder has a `run.mjs`, CI runs it with Node (`npm run repro`). A `run.mjs` must **check its own result**: exit code 0 when the result matches the expectation, otherwise print the reason and exit 1. Repros that need a browser or DevTools have no `run.mjs`; readers run them by hand following the README.

### The three evidence labels

| Label | In the file | Guarantees | Does **not** guarantee |
|---|---|---|---|
| 🧪 reproduced | `loai: chay`, `repro: repro/<id>/` | The repro folder exists and its README has all three sections. If there is a `run.mjs`, CI runs it on every push and fails when the result does not match | Manual repros are not run by CI. A repro proves only what it measures, on the machine it ran on. Nothing automatically checks that the prose describes the repro's result correctly |
| 📖 sourced | `loai: nguon`, `url: https://…` | There is an `https://` URL. A weekly job checks the link and **warns** when it does not open | The build does **not** check that the page actually says what the sentence claims. The link check does not verify that a `#…` anchor points at the right section |
| 💭 unverified | `loai: chua-kiem`, ideally with `ghi-chu` (note) | The author has marked this as general experience that has not been checked | Nothing about correctness. Read it as an opinion |

In short: **the build checks that evidence exists, not that it is correct.** That part is done by people: every sample question in this repo went through an independent fact-check (open every source, run every repro) before it was merged. New questions should do the same.

### Tests and CI

```bash
npm test                  # unit + component tests (Vitest)
npm run typecheck         # TypeScript
npm run repro             # run every content/repro/*/run.mjs
npm run test:e2e          # Playwright E2E on the fixture content (needs: npx playwright install chromium)
npm run test:e2e:noi-dung # build the real content and render every Mermaid diagram
npm run links             # check the links in evidence (needs network, warns only)
```

GitHub Actions:

- `.github/workflows/ci.yml` runs on every push and pull request: `npm run content` → `npm run repro` → `npm test` → `npm run typecheck` → `npm run build` → `npm run build:offline` → E2E on fixtures → render the real content's diagrams.
- `.github/workflows/link-check.yml` runs at 02:00 UTC every Monday and can be started by hand from the Actions tab. Broken links show up as warnings and in the run summary; the job does not fail because of them.

### Enabling GitHub Pages deploys (currently off)

Deploys are **off on purpose**: turning them on makes all content public. Once you decide to enable them:

1. In **Settings → Pages**, set **Source** to **GitHub Actions**. Private repositories may need a paid plan for Pages; check yours.
2. Create `.github/workflows/deploy-pages.yml` with the workflow shown in the Vietnamese section above (it builds with `npm run build` and deploys `dist/` using `actions/upload-pages-artifact` and `actions/deploy-pages`).
3. Push to `main`. The app uses hash routing and `base: './'`, so it works under the sub-path `https://<user>.github.io/<repo>/` with no extra configuration.

To share privately without publishing, send the single file `dist-offline/index.html`.
`````

- [ ] **Step 2: Kiểm tra README**

Run: `node -e "const s=require('fs').readFileSync('README.md','utf8');for(const c of ['npm ci','npm run dev','npm run build:offline','npm run build:fixture && npm run preview:fixture','chua-kiem','deploy-pages.yml','## English'])if(!s.includes(c))throw new Error('thiếu: '+c);console.log('✓ README đủ các phần')"`
Expected: `✓ README đủ các phần`

Mở `README.md` bằng chế độ xem trước Markdown (VS Code: Ctrl+Shift+V). Expected: khối code lồng nhau (khuôn câu hỏi có khối mermaid bên trong) hiển thị đúng, hai bảng hiển thị đúng, link `#tiếng-việt` và `#english` nhảy đúng chỗ.

So các lệnh trong README với `package.json`: mọi `npm run <x>` được nhắc tới đều có trong `"scripts"`.

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "$(cat <<'EOF'
docs: README song ngữ — chạy app, viết câu mới, ba nhãn bằng chứng, test/CI, cách bật Pages

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 11: Kiểm tra toàn bộ, CI xanh, người dùng duyệt rồi mới merge

**Files:** không có file mới.

- [ ] **Step 1: Chạy lại mọi bước của CI trên máy, từ trạng thái sạch**

Run: `npm ci && npm run content && npm run repro && npm test && npm run typecheck && npm run build && npm run build:offline && npm run test:e2e && npm run e2e:noi-dung`
Expected:
- `✓ Nội dung hợp lệ: 3 câu hỏi, 19 thuật ngữ, 14 mảng → generated/data/`
- `✓ ai-01 (… ms)` rồi `✓ 1 repro đạt`
- `Tests  284 passed (284)`, `Test Files  42 passed (42)`
- typecheck không lỗi; hai lần build đều in `✓ built in …`
- `32 passed` (E2E fixture)
- `6 passed` (Mermaid của nội dung thật)

Run: `npm run links`
Expected: `✓ N link đều mở được`. Nếu có `⚠`, mở link bằng trình duyệt. Link chết thật thì sửa và quay lại bước (c) cho câu đó. Trang chỉ chặn bot thì ghi chú lại cho người dùng.

- [ ] **Step 2: Rà spec mục 8**

| Bàn giao | Bằng chứng |
|---|---|
| 1. `mang.yaml` đủ 14 mảng; `tu-vung.yaml` có thuật ngữ của 3 câu | `npm run content` báo 14 mảng, 19 thuật ngữ; lệnh kiểm tra thuật ngữ báo mọi thuật ngữ đều được dùng |
| 4. Ba câu mẫu đủ hai ngôn ngữ | ba file trong `content/cau-hoi/`; reviewer ĐẠT cho cả ba; `6 passed` ở bước Mermaid thật |
| 4. perf-03 có repro trình duyệt; ai-01 có repro Node mà CI chạy; be-01 có 📖 từ tài liệu chính thức | `content/repro/perf-03/` (không có `run.mjs`), `npm run repro` chạy `ai-01`, khối bằng chứng của be-01 |
| 5. README song ngữ ba phần | Task 10 |
| 6. CI chạy xanh | Step 3 dưới đây |

- [ ] **Step 3: Đẩy nhánh và xem CI chạy (cần người dùng đồng ý trước khi push)**

Hỏi người dùng có cho push nhánh `ke-hoach-c-noi-dung-ci` lên `origin` không. Nếu được:

Run: `git push -u origin ke-hoach-c-noi-dung-ci` rồi `gh run watch --exit-status $(gh run list --branch ke-hoach-c-noi-dung-ci --workflow CI --limit 1 --json databaseId --jq '.[0].databaseId')`
Expected: workflow `CI` kết thúc `completed success`. Nếu đỏ, đọc log (`gh run view --log-failed`) và sửa trên nhánh. Lỗi riêng của môi trường Ubuntu nằm trong mục "Điểm cần kiểm khi CI chạy lần đầu" bên dưới.

Run: `gh workflow run link-check.yml --ref ke-hoach-c-noi-dung-ci`, rồi `gh run watch` lần chạy đó.
Expected: `completed success`. Trang tóm tắt của lần chạy có mục "Kiểm tra link".

- [ ] **Step 4: Chờ người dùng duyệt ba câu**

Danh sách "chờ duyệt" từ Task 7, 8, 9 phải trống: người dùng đã duyệt cả ba câu, hoặc góp ý đã được sửa, qua lại bước (b) và (c), và commit trên nhánh. **Chỉ sau đó** mới chuyển sang superpowers:finishing-a-development-branch để merge vào `main`.

---

## Điểm cần kiểm khi CI chạy lần đầu

Các điểm dưới đây chưa kiểm được trên máy khi viết kế hoạch, vì chưa chạy GitHub Actions thật:

- **Phiên bản action.** Kế hoạch dùng `actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-artifact@v7`, và trong README là `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5`, `actions/deploy-pages@v5`. Đây là các major version đã biết chạy được. Tới cuối 2026 có thể đã có major mới (ví dụ `checkout@v5` hoặc `setup-node@v5` cần runner chạy Node 24). Hãy kiểm tra trang release của từng action và nâng nếu GitHub báo deprecation.
- **`npx playwright install --with-deps chromium` trên `ubuntu-latest`.** Hiện là Ubuntu 24.04, và Playwright 1.65 hỗ trợ bản này. Nếu runner đổi image mà Playwright chưa hỗ trợ, cố định `runs-on: ubuntu-24.04`.
- **Không cache trình duyệt Playwright.** Mỗi lần chạy tải Chromium khoảng 1–2 phút. Nếu cần nhanh hơn, cache `~/.cache/ms-playwright` theo khóa là phiên bản `@playwright/test` (lấy từ `package-lock.json`). Riêng `--with-deps` vẫn phải chạy để cài thư viện hệ thống.
- **`cache: npm` của `setup-node`** cần `package-lock.json` ở thư mục gốc. Repo đã có file này.
- **`schedule` chỉ chạy trên nhánh mặc định.** Job kiểm tra link hằng tuần chỉ bắt đầu chạy sau khi merge vào `main`. Trước đó, dùng `workflow_dispatch` như Step 3 của Task 11.
- **Trang chặn bot.** Một số trang tài liệu có thể trả 403 hoặc 429 cho request từ runner, dù vẫn mở được bằng trình duyệt, nên job link-check có thể báo nhầm. Vì job chỉ cảnh báo, việc đó không chặn gì; nếu một trang luôn báo nhầm thì ghi chú lại.
- **Repro ai-01 phụ thuộc thời gian.** Ngưỡng là: server bỏ qua `'close'` phải sinh thêm ít nhất 10 chunk trong 400 ms (lý thuyết khoảng 20, đo được 13), và server đúng phải thấy kết nối đóng trong vòng 500 ms. Nếu runner chậm làm test chập chờn, nới `OBSERVE_MS` lên 800 rồi sửa README cho khớp. Không được hạ ngưỡng xuống tới mức mất ý nghĩa.
- **`playwright.noi-dung.config.ts` đặt biến môi trường trong file config.** Đã thử trên Windows và worker đọc được. Trên Linux cơ chế giống vậy (worker được fork từ tiến trình chính sau khi config đã nạp).

---

## Tự rà soát (đã chạy khi viết kế hoạch)

**Độ phủ spec mục 7 và mục 8:**

| Mục spec | Task |
|---|---|
| 7: CI mỗi lần push: content → repro có `run.mjs` → unit/component → build → E2E | 1, 3, 4 (thêm typecheck, build offline, Mermaid thật) |
| 7: job kiểm tra link hằng tuần, chỉ cảnh báo (mục 5) | 2, 4 |
| 7: job deploy Pages tắt tới khi người dùng xác nhận | 4 (không tạo), 10 (cách bật) |
| 7: E2E quét axe trên 6 trang | kế hoạch B; Task 5 thêm flashcard, menu 360px, băng cảnh báo, câu tối |
| 6.5: Mermaid lỗi cú pháp được bắt | Task 3, 7–9 (vẽ sơ đồ thật trong CI) |
| 8.1: `tu-vung.yaml` chứa thuật ngữ của 3 câu | 7, 8, 9, cùng lệnh kiểm tra "mọi thuật ngữ đều được dùng" |
| 8.4: perf-03 (Sâu, repro trình duyệt), ai-01 (Sâu, repro Node mà CI chạy), be-01 (Khái niệm, 📖 chính thức) | 7, 8, 9 |
| 8.5: README song ngữ ba phần | 10 |
| 8.6: CI chạy xanh | 11 |
| 1: tình huống là tình huống, mỗi khẳng định có nhãn, có sơ đồ | quy trình (a) và (c), tiêu chí của từng câu |
| Việc còn lại sau review kế hoạch B: error boundary cho trang tải lười | 6 |

**Rà theo các quy tắc build (để nội dung qua `npm run content`):**
- 8 tiêu đề cố định: khung ở Task 7 chép đúng `HEADINGS` trong `scripts/content/sections.ts`.
- Mermaid: hai sơ đồ mỗi ngôn ngữ cho cả ba câu (số sơ đồ hai bên bằng nhau, tối thiểu 1).
- Từ vựng: 19 thuật ngữ đã qua `loadCatalog` khi viết kế hoạch. Tên trong tiêu chí khớp đúng khóa YAML, kể cả hoa thường: `[[p75]]`, `[[Long task]]`, `[[Consumer group]]`.
- `chay`: `repro/perf-03/` và `repro/ai-01/` đều có README với đủ ba mục `## Mục đích`, `## Lệnh chạy`, `## Kết quả kỳ vọng`.
- `nguon`: mọi URL ứng viên bắt đầu bằng `https://`.
- Quy tắc con số: phần quy trình (a) nhắc riêng các chỗ dễ vấp: dòng gạch đầu dòng, trả lời mẫu, "7 ngày".
- HTML thô: tiêu chí chỉ nhắc tới `EventSource`, `fetch`, `useMemo` dưới dạng code trong backtick.
- `lien-quan`: perf-03 là `[]`, ai-01 là `[perf-03]` (đã có từ Task 7), be-01 là `[ai-01]` (đã có từ Task 8). Thứ tự task đảm bảo id luôn tồn tại.

**Rà placeholder:** mọi bước code có code đầy đủ, mọi bước chạy có lệnh và kết quả mong đợi. Phần `⟨…⟩` trong khung câu hỏi là chủ ý: văn xuôi được viết theo bảng tiêu chí và kiểm chứng độc lập, đúng như đề bài của kế hoạch này.

**Rà tên xuyên các task:**
- `e2eQuestions` (Task 3) thay `fixtureQuestions`. Chỉ `mermaid.spec.ts` dùng hàm này (`git grep` ở Task 3 Step 2).
- Biến `E2E_DU_LIEU` được đặt trong `playwright.noi-dung.config.ts` và đọc trong `helpers.ts`.
- Script `e2e:noi-dung` được dùng ở Task 3, 4 (`ci.yml`), 7 (bỏ cờ), 11. Script `test:e2e:noi-dung` = build + `e2e:noi-dung` được dùng ở Task 3, 7–9 và README.
- `npm run preview` (cổng 4174) được dùng trong `playwright.noi-dung.config.ts` và README. `preview:fixture` (cổng 4173) giữ nguyên.
- Các khóa i18n `loi.tieuDe`, `loi.moTa`, `loi.matTienDo`, `loi.taiLai` có ở cả `vi` và `en` (Task 6). Test dùng đúng chuỗi của các khóa này.
- `findRepros`, `runRepro`, `runAll`, `ReproResult` (Task 1) và `collectLinks`, `checkUrl`, `checkAll`, `formatReport`, `LinkRef`, `LinkResult` (Task 2) khớp giữa code, test và CLI.

**Số test đã kiểm** (chạy trong bản clone khi viết kế hoạch): 267 + 6 (Task 1) + 7 (Task 2) + 4 (Task 6) = 284 test trong 42 file. E2E fixture: 26 + 6 (Task 5) = 32. E2E nội dung thật: 2 test cho mỗi câu, tổng 6.
