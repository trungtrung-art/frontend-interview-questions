# Kế hoạch A: Pipeline nội dung (đọc, kiểm tra, sinh JSON)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Mục tiêu:** Tạo lệnh `npm run content`. Lệnh này đọc `content/`, kiểm tra mọi quy tắc trong mục 4 và mục 5 của spec, sau đó sinh `generated/data/*.json` cho web app.

**Kiến trúc:** Mỗi quy tắc kiểm tra là một hàm thuần `(câu hỏi đã parse, ngữ cảnh) => lỗi[]`, nằm trong một file riêng. `validate.ts` gọi lần lượt các quy tắc. `generate.ts` chỉ chạy khi không còn lỗi nào. Kiểu dữ liệu đầu ra và cấu hình tìm kiếm đặt trong `shared/` để web app ở kế hoạch B dùng lại.

**Công nghệ:** Node 22, TypeScript 5.9 (chạy bằng `tsx`), Vitest 4, `yaml`, `zod` 4, `marked` 18, `minisearch` 7.

**Spec:** [docs/superpowers/specs/2026-11-26-nen-tang-on-tap-design.md](../specs/2026-11-26-nen-tang-on-tap-design.md)

**Chênh lệch so với spec, ghi rõ ở đây:**

- **Không kiểm tra cú pháp Mermaid lúc build (spec mục 6.5).** Parser của Mermaid cần DOM, nên việc này chuyển sang kế hoạch B: một test Playwright render mọi sơ đồ trong trình duyệt thật. Ở kế hoạch A, mỗi khối chỉ được kiểm tra là có sơ đồ và số sơ đồ của hai ngôn ngữ bằng nhau.
- **Spec mục 5 tách quy tắc 4 và 5 thành hai.** Kế hoạch gộp chúng thành một quy tắc `evidenceRule`. Kiểm tra id trùng nằm trong `validate.ts`.

---

## Bản đồ file

```
package.json, tsconfig.json, vitest.config.ts, .gitattributes, .gitignore
shared/
  normalize.ts            bỏ dấu tiếng Việt (dùng chung build + app)
  content-types.ts        kiểu JSON đầu ra (dùng chung build + app)
  search-options.ts       cấu hình MiniSearch (dùng chung build + app)
scripts/content/
  types.ts                kiểu nội bộ: ParsedQuestion, Rule, ValidationError…
  schemas.ts              schema zod: frontmatter, mảng, thuật ngữ, bằng chứng
  prose.ts                tách code khỏi văn xuôi, che code, tính số dòng
  markers.ts              regex [[thuật ngữ]] và {eN}
  parse-question.ts       file .md → frontmatter + khối vi/en/bang-chung
  catalog.ts              đọc mang.yaml, tu-vung.yaml
  sections.ts             tiêu đề 8 mục, tìm heading, đếm sơ đồ
  rules/frontmatter.ts    quy tắc 1
  rules/sections.ts       quy tắc 2
  rules/terms.ts          quy tắc 3
  rules/evidence.ts       quy tắc 4 + 5
  rules/related.ts        quy tắc 6
  rules/numbers.ts        quy tắc 7
  validate.ts             chạy mọi quy tắc + id trùng
  render.ts               markdown → HTML theo từng mục
  generate.ts             sinh areas/questions/glossary/search-index
  build.ts                ghép tất cả, ghi file
  cli.ts                  điểm vào `npm run content`
  test-helpers.ts         fixture dùng chung cho test
  fixtures/hop-le.md      một câu hỏi hợp lệ đầy đủ
  fixtures/repro/…        repro mẫu cho test
content/
  mang.yaml               14 mảng
  tu-vung.yaml            rỗng (kế hoạch C điền)
  cau-hoi/.gitkeep
```

Test đặt cạnh file nguồn: `x.ts` có `x.test.ts`.

---

### Task 1: Khởi tạo dự án và hàm bỏ dấu

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitattributes`
- Modify: `.gitignore`
- Create: `shared/normalize.ts`
- Test: `shared/normalize.test.ts`

- [ ] **Step 1: Tạo `package.json`**

```json
{
  "name": "on-phong-van-senior-frontend",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "content": "tsx scripts/content/cli.ts",
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  }
}
```

- [ ] **Step 2: Cài thư viện**

Run:
```bash
npm install yaml@2 zod@4 marked@18 minisearch@7
npm install -D typescript@5.9.3 tsx vitest@4 @types/node@22
```
Expected: `package.json` có `dependencies` và `devDependencies`, có `package-lock.json`, và không có lỗi `ERR!`.

- [ ] **Step 3: Tạo `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022"],
    "types": ["node"],
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  },
  "include": ["scripts", "shared"]
}
```

- [ ] **Step 4: Tạo `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['scripts/**/*.test.ts', 'shared/**/*.test.ts'] },
});
```

- [ ] **Step 5: Tạo `.gitattributes` và sửa `.gitignore`**

Lý do: trên Windows, git có thể đổi xuống dòng thành CRLF, làm lệch số dòng và regex.

`.gitattributes`:
```
* text=auto eol=lf
```

`.gitignore` (thay toàn bộ):
```
.superpowers/
node_modules/
generated/
```

- [ ] **Step 6: Viết test trước, file `shared/normalize.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { boDau, chuanHoaTuKhoa } from './normalize';

describe('boDau', () => {
  it('bỏ dấu thanh và dấu mũ', () => {
    expect(boDau('Hiệu năng ổn định')).toBe('Hieu nang on dinh');
  });
  it('đổi đ/Đ thành d/D (NFD không tách được đ)', () => {
    expect(boDau('Đo độ trễ')).toBe('Do do tre');
  });
});

describe('chuanHoaTuKhoa', () => {
  it('bỏ dấu và chuyển chữ thường', () => {
    expect(chuanHoaTuKhoa('Đánh Đổi')).toBe('danh doi');
  });
});
```

- [ ] **Step 7: Chạy test, phải FAIL**

Run: `npx vitest run shared/normalize.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./normalize`.

- [ ] **Step 8: Viết `shared/normalize.ts`**

```ts
/** Bỏ dấu tiếng Việt: "Hiệu năng" → "Hieu nang". */
export function boDau(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/** Chuẩn hoá một từ khoá tìm kiếm: bỏ dấu + chữ thường. */
export function chuanHoaTuKhoa(s: string): string {
  return boDau(s).toLowerCase();
}
```

- [ ] **Step 9: Chạy test và typecheck, phải PASS**

Run: `npx vitest run shared/normalize.test.ts && npm run typecheck`
Expected: 3 test pass, typecheck không lỗi.

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json tsconfig.json vitest.config.ts .gitattributes .gitignore shared/
git commit -m "$(cat <<'EOF'
khởi tạo dự án TypeScript + hàm bỏ dấu tiếng Việt

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: Tách code khỏi văn xuôi

Mọi quy tắc đều phải bỏ qua những gì nằm trong code. Ví dụ `` `[[X]]` `` hay `` `300ms` `` đặt trong backtick thì không bị coi là thuật ngữ hay con số cần bằng chứng.

**Files:**
- Create: `scripts/content/prose.ts`, `scripts/content/markers.ts`
- Test: `scripts/content/prose.test.ts`

- [ ] **Step 1: Viết test trước, file `scripts/content/prose.test.ts`**

````ts
import { describe, expect, it } from 'vitest';
import { lineAt, mapProse, maskCode, splitCode } from './prose';

const md = 'a `x` b\n```js\nconst y = 1\n```\nc';

describe('splitCode', () => {
  it('tách inline code và fenced code khỏi văn xuôi', () => {
    expect(splitCode(md).map((s) => [s.text, s.isCode])).toEqual([
      ['a ', false],
      ['`x`', true],
      [' b\n', false],
      ['```js\nconst y = 1\n```', true],
      ['\nc', false],
    ]);
  });
});

describe('mapProse', () => {
  it('chỉ biến đổi văn xuôi', () => {
    expect(mapProse(md, (s) => s.toUpperCase())).toBe('A `x` B\n```js\nconst y = 1\n```\nC');
  });
});

describe('maskCode', () => {
  it('thay code bằng khoảng trắng, giữ nguyên độ dài và xuống dòng', () => {
    const masked = maskCode(md);
    expect(masked.length).toBe(md.length);
    expect(masked).not.toContain('const');
    expect(masked.startsWith('a     b\n')).toBe(true);
    expect(masked.split('\n').length).toBe(md.split('\n').length);
  });
});

describe('lineAt', () => {
  it('đổi vị trí ký tự thành số dòng, tính từ dòng bắt đầu', () => {
    expect(lineAt('a\nb\nc', 4, 10)).toBe(12);
    expect(lineAt('a\nb\nc', 0, 10)).toBe(10);
  });
});
````

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/prose.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./prose`.

- [ ] **Step 3: Viết `scripts/content/prose.ts`**

````ts
export interface Segment {
  text: string;
  isCode: boolean;
  /** Vị trí ký tự đầu tiên của đoạn trong chuỗi gốc. */
  offset: number;
}

/** Fenced code (```…```) hoặc inline code (`…`). */
const CODE_RE = /^```[^\n]*\n[\s\S]*?^```[ \t]*$|`[^`\n]+`/gm;

export function splitCode(md: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of md.matchAll(CODE_RE)) {
    const i = m.index!;
    if (i > last) out.push({ text: md.slice(last, i), isCode: false, offset: last });
    out.push({ text: m[0], isCode: true, offset: i });
    last = i + m[0].length;
  }
  if (last < md.length) out.push({ text: md.slice(last), isCode: false, offset: last });
  return out;
}

/** Áp `fn` lên phần văn xuôi, giữ nguyên code. */
export function mapProse(md: string, fn: (prose: string) => string): string {
  return splitCode(md)
    .map((s) => (s.isCode ? s.text : fn(s.text)))
    .join('');
}

/** Thay mọi ký tự trong code bằng khoảng trắng (giữ \n), để regex trên văn xuôi giữ đúng vị trí. */
export function maskCode(md: string): string {
  return splitCode(md)
    .map((s) => (s.isCode ? s.text.replace(/[^\n]/g, ' ') : s.text))
    .join('');
}

/** Số dòng (tính từ 1) của ký tự thứ `index`, biết dòng đầu của `text` là `startLine`. */
export function lineAt(text: string, index: number, startLine: number): number {
  let n = 0;
  for (let i = 0; i < index && i < text.length; i++) if (text.charCodeAt(i) === 10) n++;
  return startLine + n;
}
````

- [ ] **Step 4: Viết `scripts/content/markers.ts`**

```ts
/** [[Thuật ngữ]] — tham chiếu tới content/tu-vung.yaml. */
export const TERM_RE = /\[\[([^[\]]+)\]\]/g;

/** {e1} — tham chiếu tới một bằng chứng trong khối :::bang-chung. */
export const EV_REF_RE = /\{(e\d+)\}/g;
```

- [ ] **Step 5: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/content/prose.test.ts && npm run typecheck`
Expected: 4 test pass.

- [ ] **Step 6: Commit**

```bash
git add scripts/content/prose.ts scripts/content/prose.test.ts scripts/content/markers.ts
git commit -m "$(cat <<'EOF'
pipeline: tách code khỏi văn xuôi, regex thuật ngữ và bằng chứng

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: Schema và kiểu dữ liệu

**Files:**
- Create: `scripts/content/schemas.ts`, `scripts/content/types.ts`, `shared/content-types.ts`, `shared/search-options.ts`

Task này chỉ khai báo kiểu và schema, không có logic. Kiểm chứng bằng typecheck; schema được test qua các task sau.

- [ ] **Step 1: Viết `scripts/content/schemas.ts`**

```ts
import { z } from 'zod';

export const TangSchema = z.enum(['sau', 'vung', 'khai-niem']);

export const FrontmatterSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'id chỉ gồm chữ thường, số và dấu gạch ngang'),
  mang: z.string().min(1),
  tang: TangSchema,
  tags: z.array(z.string()).default([]),
  'lien-quan': z.array(z.string()).default([]),
  'cap-nhat': z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'cap-nhat phải có dạng YYYY-MM-DD'),
});
export type Frontmatter = z.infer<typeof FrontmatterSchema>;

export const AreaSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  vi: z.string().min(1),
  en: z.string().min(1),
  nhom: z.enum(['loi-frontend', 'ngoai-frontend', 'ai-senior']),
  tang: TangSchema,
  'thu-tu': z.number().int(),
});
export type Area = z.infer<typeof AreaSchema>;

export const GlossaryEntrySchema = z.object({
  'day-du': z.string().optional(),
  vi: z.string().min(1),
  en: z.string().min(1),
  'phat-am': z.string().min(1),
  'vi-du': z.string().optional(),
});
export type GlossaryEntry = z.infer<typeof GlossaryEntrySchema>;
export type Glossary = Record<string, GlossaryEntry>;

export const EvidenceSchema = z
  .object({
    id: z.string().regex(/^e\d+$/, 'id bằng chứng phải có dạng e1, e2…'),
    loai: z.enum(['chay', 'nguon', 'chua-kiem']),
    repro: z.string().optional(),
    url: z.string().optional(),
    'ghi-chu': z.string().optional(),
  })
  .superRefine((ev, c) => {
    if (ev.loai === 'chay' && !ev.repro) {
      c.addIssue({ code: 'custom', message: 'bằng chứng loại chay phải có repro' });
    }
    if (ev.loai === 'nguon' && !ev.url?.startsWith('https://')) {
      c.addIssue({ code: 'custom', message: 'bằng chứng loại nguon phải có url bắt đầu bằng https://' });
    }
  });
export type Evidence = z.infer<typeof EvidenceSchema>;

/** Gộp các lỗi zod thành một dòng dễ đọc. */
export function formatIssues(err: z.ZodError): string {
  return err.issues.map((i) => `${i.path.join('.') || '(gốc)'}: ${i.message}`).join('; ');
}
```

- [ ] **Step 2: Viết `scripts/content/types.ts`**

```ts
import type { Area, Evidence, Glossary } from './schemas';

export type Lang = 'vi' | 'en';
export type BlockName = Lang | 'bang-chung';

export interface ValidationError {
  /** Đường dẫn tương đối so với content/, dạng posix. */
  file: string;
  line?: number;
  /** Tên quy tắc, ví dụ 'so-lieu'. */
  rule: string;
  message: string;
}

export interface Block {
  content: string;
  /** Số dòng (tính từ 1, trong file gốc) của dòng đầu tiên trong content. */
  startLine: number;
}

export interface ParsedQuestion {
  file: string;
  /** Nội dung file, đã đổi CRLF thành LF. */
  raw: string;
  frontmatter: Record<string, unknown>;
  blocks: Partial<Record<BlockName, Block>>;
}

export interface RuleContext {
  /** Đường dẫn tuyệt đối tới thư mục content/. */
  contentDir: string;
  areas: Area[];
  glossary: Glossary;
  allIds: Set<string>;
}

export type Rule = (q: ParsedQuestion, ctx: RuleContext) => ValidationError[];

export type { Area, Evidence, Glossary };
```

- [ ] **Step 3: Viết `shared/content-types.ts`**

```ts
/** Kiểu dữ liệu JSON mà pipeline sinh ra và web app đọc. */

export type Tang = 'sau' | 'vung' | 'khai-niem';
export type LoaiBangChung = 'chay' | 'nguon' | 'chua-kiem';
export type Nhom = 'loi-frontend' | 'ngoai-frontend' | 'ai-senior';
export type SectionKey =
  | 'tinh-huong'
  | 'cau-hoi'
  | 'so-do'
  | 'cach-xu-ly'
  | 'bay'
  | 'danh-doi'
  | 'dao-sau'
  | 'tra-loi-mau';

export interface RenderedSection {
  key: SectionKey;
  tieuDe: string;
  html: string;
}

export interface RenderedLang {
  tieuDe: string;
  sections: RenderedSection[];
}

export interface EvidenceOut {
  id: string;
  loai: LoaiBangChung;
  repro?: string;
  url?: string;
  ghiChu?: string;
}

export interface QuestionOut {
  id: string;
  mang: string;
  tang: Tang;
  tags: string[];
  lienQuan: string[];
  capNhat: string;
  /** 12 ký tự hex đầu của sha256 nội dung file — đổi khi câu được sửa. */
  maBam: string;
  vi: RenderedLang;
  en: RenderedLang;
  bangChung: EvidenceOut[];
}

export interface GlossaryOut {
  term: string;
  dayDu?: string;
  vi: string;
  en: string;
  phatAm: string;
  viDu?: string;
  /** id các câu hỏi có dùng thuật ngữ này. */
  cauHoi: string[];
}

export interface AreaOut {
  id: string;
  vi: string;
  en: string;
  nhom: Nhom;
  tang: Tang;
  thuTu: number;
}
```

- [ ] **Step 4: Viết `shared/search-options.ts`**

```ts
import type { Options } from 'minisearch';
import { chuanHoaTuKhoa } from './normalize';

export interface SearchDoc {
  id: string;
  mang: string;
  tieuDeVi: string;
  noiDungVi: string;
  tieuDeEn: string;
  noiDungEn: string;
  tags: string;
}

/** Build và app PHẢI dùng chung cấu hình này, nếu không chỉ mục nạp lại sẽ tìm sai. */
export const SEARCH_OPTIONS: Options<SearchDoc> = {
  fields: ['tieuDeVi', 'noiDungVi', 'tieuDeEn', 'noiDungEn', 'tags'],
  storeFields: ['id', 'mang'],
  processTerm: (term) => chuanHoaTuKhoa(term),
  searchOptions: { boost: { tieuDeVi: 2, tieuDeEn: 2 }, prefix: true, fuzzy: 0.2 },
};
```

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: không lỗi.

- [ ] **Step 6: Commit**

```bash
git add scripts/content/schemas.ts scripts/content/types.ts shared/content-types.ts shared/search-options.ts
git commit -m "$(cat <<'EOF'
pipeline: schema zod, kiểu nội bộ và kiểu JSON đầu ra dùng chung

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: Parse file câu hỏi

**Files:**
- Create: `scripts/content/parse-question.ts`, `scripts/content/test-helpers.ts`, `scripts/content/fixtures/hop-le.md`
- Test: `scripts/content/parse-question.test.ts`

- [ ] **Step 1: Tạo fixture `scripts/content/fixtures/hop-le.md`**

File này phải giữ **đúng từng dòng** như dưới đây, vì các test sau dựa vào số dòng của nó. Ví dụ dòng 13 là `Chỉ số [[INP]] ở p75 là 480ms {e1}.`.

````markdown
---
id: mau-01
mang: hieu-nang
tang: sau
tags: [inp]
lien-quan: [mau-02]
cap-nhat: 2026-11-26
---

:::vi
# Tiêu đề mẫu
## Tình huống
Chỉ số [[INP]] ở p75 là 480ms {e1}.
## Câu hỏi
Bạn làm gì?
## Sơ đồ
```mermaid
flowchart LR
  A --> B
```
## Cách xử lý
Đo trước.
## Bẫy: cách sửa hiển nhiên mà sai
Thêm useMemo khắp nơi.
## Đánh đổi
Tốn công.
## Câu đào sâu
- Vì sao?
## Trả lời mẫu 60 giây
Tôi đo trước {e1}.
:::

:::en
# Sample title
## Scenario
The p75 [[INP]] is 480ms {e1}.
## Question
What do you do?
## Diagram
```mermaid
flowchart LR
  A --> B
```
## How to approach it
Measure first.
## Trap: the obvious fix that is wrong
Adding useMemo everywhere.
## Trade-offs
Costs effort.
## Follow-up questions
- Why?
## 60-second model answer
I measure first {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://web.dev/articles/inp
:::
````

- [ ] **Step 2: Viết `scripts/content/test-helpers.ts`**

```ts
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseQuestion } from './parse-question';
import type { ParsedQuestion, RuleContext } from './types';

export const FIXTURE_DIR = fileURLToPath(new URL('./fixtures/', import.meta.url));
export const VALID_FILE = 'cau-hoi/hieu-nang/mau-01.md';

/** Nội dung fixture hợp lệ (LF). Test làm hỏng nó bằng .replace(). */
export function validMd(): string {
  return readFileSync(new URL('./fixtures/hop-le.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
}

/** Parse một chuỗi markdown; ném lỗi nếu chính fixture sai cú pháp. */
export function parsed(md: string = validMd(), file: string = VALID_FILE): ParsedQuestion {
  const { question, errors } = parseQuestion(file, md);
  if (errors.length) throw new Error(`Fixture lỗi cú pháp: ${errors.map((e) => e.message).join('; ')}`);
  return question;
}

export function ctx(overrides: Partial<RuleContext> = {}): RuleContext {
  return {
    contentDir: FIXTURE_DIR,
    areas: [{ id: 'hieu-nang', vi: 'Hiệu năng', en: 'Performance', nhom: 'loi-frontend', tang: 'sau', 'thu-tu': 5 }],
    glossary: {
      INP: {
        'day-du': 'Interaction to Next Paint',
        vi: 'Độ trễ tương tác',
        en: 'Interaction latency',
        'phat-am': '/aɪ ɛn ˈpiː/',
      },
    },
    allIds: new Set(['mau-01', 'mau-02']),
    ...overrides,
  };
}
```

- [ ] **Step 3: Viết test trước, file `scripts/content/parse-question.test.ts`**

````ts
import { describe, expect, it } from 'vitest';
import { parseQuestion } from './parse-question';
import { VALID_FILE, validMd } from './test-helpers';

describe('parseQuestion', () => {
  it('đọc frontmatter và ba khối, ghi đúng dòng bắt đầu', () => {
    const { question, errors } = parseQuestion(VALID_FILE, validMd());
    expect(errors).toEqual([]);
    expect(question.frontmatter.id).toBe('mau-01');
    expect(question.frontmatter['cap-nhat']).toBe('2026-11-26');
    expect(question.blocks.vi?.startLine).toBe(11);
    expect(question.blocks.vi?.content.split('\n')[0]).toBe('# Tiêu đề mẫu');
    expect(question.blocks.en?.content).toContain('# Sample title');
    expect(question.blocks['bang-chung']?.content).toContain('id: e1');
  });

  it('đổi CRLF thành LF', () => {
    const { question, errors } = parseQuestion(VALID_FILE, validMd().replace(/\n/g, '\r\n'));
    expect(errors).toEqual([]);
    expect(question.raw).not.toContain('\r');
  });

  it('báo lỗi khi thiếu frontmatter', () => {
    const { errors } = parseQuestion(VALID_FILE, ':::vi\n# A\n:::\n');
    expect(errors[0]).toMatchObject({ rule: 'cu-phap', line: 1 });
  });

  it('báo lỗi khi khối không được đóng', () => {
    const md = validMd().replace(/\n:::\n\n:::bang-chung[\s\S]*$/, '\n');
    const { errors } = parseQuestion(VALID_FILE, md);
    expect(errors.some((e) => e.message.includes('không được đóng'))).toBe(true);
  });

  it('báo lỗi khi có chữ nằm ngoài khối', () => {
    const md = validMd().replace(':::en', 'chữ lạc\n:::en');
    const { errors } = parseQuestion(VALID_FILE, md);
    expect(errors.some((e) => e.message.includes('ngoài khối'))).toBe(true);
  });

  it('dòng ::: bên trong fenced code không đóng khối', () => {
    const md = validMd().replace('Đo trước.', 'Đo trước.\n```txt\n:::\n```');
    const { question, errors } = parseQuestion(VALID_FILE, md);
    expect(errors).toEqual([]);
    expect(question.blocks.vi?.content).toContain('## Trả lời mẫu 60 giây');
  });
});
````

- [ ] **Step 4: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/parse-question.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./parse-question`.

- [ ] **Step 5: Viết `scripts/content/parse-question.ts`**

```ts
import { parse as parseYaml } from 'yaml';
import type { BlockName, ParsedQuestion, ValidationError } from './types';

const OPEN = /^:::(vi|en|bang-chung)\s*$/;
const CLOSE = /^:::\s*$/;

export function parseQuestion(
  file: string,
  input: string,
): { question: ParsedQuestion; errors: ValidationError[] } {
  const raw = input.replace(/\r\n/g, '\n');
  const lines = raw.split('\n');
  const errors: ValidationError[] = [];
  const err = (line: number, message: string) => errors.push({ file, line, rule: 'cu-phap', message });

  let frontmatter: Record<string, unknown> = {};
  let i = 0;
  if (lines[0] === '---') {
    const end = lines.indexOf('---', 1);
    if (end === -1) {
      err(1, 'Frontmatter mở bằng --- nhưng không có --- đóng');
      i = lines.length;
    } else {
      try {
        const data: unknown = parseYaml(lines.slice(1, end).join('\n'));
        if (data && typeof data === 'object' && !Array.isArray(data)) frontmatter = data as Record<string, unknown>;
      } catch (e) {
        err(2, `Frontmatter không phải YAML hợp lệ: ${(e as Error).message}`);
      }
      i = end + 1;
    }
  } else {
    err(1, 'Thiếu frontmatter (dòng đầu phải là ---)');
  }

  const blocks: ParsedQuestion['blocks'] = {};
  let current: { name: BlockName; openLine: number; buf: string[] } | null = null;
  let inFence = false;

  for (; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = i + 1;
    if (current) {
      if (/^```/.test(line)) inFence = !inFence;
      if (!inFence && CLOSE.test(line)) {
        blocks[current.name] = { content: current.buf.join('\n'), startLine: current.openLine + 1 };
        current = null;
      } else {
        current.buf.push(line);
      }
      continue;
    }
    const m = OPEN.exec(line);
    if (m) {
      const name = m[1] as BlockName;
      if (blocks[name]) err(lineNo, `Khối :::${name} xuất hiện hai lần`);
      current = { name, openLine: lineNo, buf: [] };
      inFence = false;
    } else if (line.trim() !== '') {
      err(lineNo, 'Nội dung nằm ngoài khối :::vi, :::en, :::bang-chung');
    }
  }
  if (current) err(current.openLine, `Khối :::${current.name} không được đóng bằng :::`);

  return { question: { file, raw, frontmatter, blocks }, errors };
}
```

- [ ] **Step 6: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/content/parse-question.test.ts && npm run typecheck`
Expected: 6 test pass.

- [ ] **Step 7: Commit**

```bash
git add scripts/content/parse-question.ts scripts/content/parse-question.test.ts scripts/content/test-helpers.ts scripts/content/fixtures/hop-le.md
git commit -m "$(cat <<'EOF'
pipeline: parse file câu hỏi thành frontmatter + khối vi/en/bang-chung

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 5: Đọc danh mục mảng và từ vựng

**Files:**
- Create: `scripts/content/catalog.ts`
- Test: `scripts/content/catalog.test.ts`

- [ ] **Step 1: Viết test trước, file `scripts/content/catalog.test.ts`**

```ts
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadCatalog } from './catalog';

function dirWith(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

const MANG = `
- id: react
  vi: React và framework
  en: React & frameworks
  nhom: loi-frontend
  tang: sau
  thu-tu: 4
- id: hieu-nang
  vi: Hiệu năng
  en: Performance
  nhom: loi-frontend
  tang: sau
  thu-tu: 5
`;

const TU_VUNG = `
INP:
  day-du: Interaction to Next Paint
  vi: Độ trễ tương tác
  en: Interaction latency
  phat-am: /aɪ ɛn ˈpiː/
`;

describe('loadCatalog', () => {
  it('đọc mảng (sắp theo thu-tu) và thuật ngữ', () => {
    const { areas, glossary, errors } = loadCatalog(dirWith({ 'mang.yaml': MANG, 'tu-vung.yaml': TU_VUNG }));
    expect(errors).toEqual([]);
    expect(areas.map((a) => a.id)).toEqual(['react', 'hieu-nang']);
    expect(glossary.INP['phat-am']).toBe('/aɪ ɛn ˈpiː/');
  });

  it('tu-vung.yaml rỗng nghĩa là chưa có thuật ngữ', () => {
    const { glossary, errors } = loadCatalog(dirWith({ 'mang.yaml': MANG, 'tu-vung.yaml': '' }));
    expect(errors).toEqual([]);
    expect(glossary).toEqual({});
  });

  it('báo lỗi khi id mảng trùng', () => {
    const { errors } = loadCatalog(dirWith({ 'mang.yaml': MANG + MANG, 'tu-vung.yaml': '' }));
    expect(errors.some((e) => e.message.includes('bị trùng'))).toBe(true);
  });

  it('báo lỗi khi thuật ngữ thiếu phat-am', () => {
    const { errors } = loadCatalog(
      dirWith({ 'mang.yaml': MANG, 'tu-vung.yaml': TU_VUNG.replace(/ {2}phat-am.*\n/, '') }),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toContain('INP');
    expect(errors[0].message).toContain('phat-am');
  });

  it('báo lỗi khi thiếu file', () => {
    const { errors } = loadCatalog(dirWith({}));
    expect(errors.map((e) => e.file).sort()).toEqual(['mang.yaml', 'tu-vung.yaml']);
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/catalog.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./catalog`.

- [ ] **Step 3: Viết `scripts/content/catalog.ts`**

```ts
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { AreaSchema, formatIssues, GlossaryEntrySchema, type Area, type Glossary } from './schemas';
import type { ValidationError } from './types';

const RULE = 'danh-muc';

function readYaml(contentDir: string, file: string, errors: ValidationError[]): { ok: boolean; data: unknown } {
  const path = join(contentDir, file);
  if (!existsSync(path)) {
    errors.push({ file, rule: RULE, message: 'Không tìm thấy file' });
    return { ok: false, data: undefined };
  }
  try {
    return { ok: true, data: parseYaml(readFileSync(path, 'utf8')) };
  } catch (e) {
    errors.push({ file, rule: RULE, message: `YAML không hợp lệ: ${(e as Error).message}` });
    return { ok: false, data: undefined };
  }
}

export function loadCatalog(contentDir: string): { areas: Area[]; glossary: Glossary; errors: ValidationError[] } {
  const errors: ValidationError[] = [];

  const areas: Area[] = [];
  const mang = readYaml(contentDir, 'mang.yaml', errors);
  if (mang.ok) {
    if (!Array.isArray(mang.data)) {
      errors.push({ file: 'mang.yaml', rule: RULE, message: 'mang.yaml phải là một danh sách' });
    } else {
      mang.data.forEach((item, i) => {
        const r = AreaSchema.safeParse(item);
        if (!r.success) {
          errors.push({ file: 'mang.yaml', rule: RULE, message: `Mảng thứ ${i + 1}: ${formatIssues(r.error)}` });
        } else if (areas.some((a) => a.id === r.data.id)) {
          errors.push({ file: 'mang.yaml', rule: RULE, message: `id mảng "${r.data.id}" bị trùng` });
        } else {
          areas.push(r.data);
        }
      });
    }
  }
  areas.sort((a, b) => a['thu-tu'] - b['thu-tu']);

  const glossary: Glossary = {};
  const tuVung = readYaml(contentDir, 'tu-vung.yaml', errors);
  if (tuVung.ok && tuVung.data !== null && tuVung.data !== undefined) {
    if (typeof tuVung.data !== 'object' || Array.isArray(tuVung.data)) {
      errors.push({ file: 'tu-vung.yaml', rule: RULE, message: 'tu-vung.yaml phải là bảng: thuật ngữ → định nghĩa' });
    } else {
      for (const [term, entry] of Object.entries(tuVung.data)) {
        const r = GlossaryEntrySchema.safeParse(entry);
        if (!r.success) {
          errors.push({ file: 'tu-vung.yaml', rule: RULE, message: `Thuật ngữ "${term}": ${formatIssues(r.error)}` });
        } else {
          glossary[term] = r.data;
        }
      }
    }
  }

  return { areas, glossary, errors };
}
```

- [ ] **Step 4: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/content/catalog.test.ts && npm run typecheck`
Expected: 5 test pass.

- [ ] **Step 5: Commit**

```bash
git add scripts/content/catalog.ts scripts/content/catalog.test.ts
git commit -m "$(cat <<'EOF'
pipeline: đọc và kiểm tra mang.yaml, tu-vung.yaml

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 6: Quy tắc 1, frontmatter

**Files:**
- Create: `scripts/content/rules/frontmatter.ts`
- Test: `scripts/content/rules/frontmatter.test.ts`

- [ ] **Step 1: Viết test trước, file `scripts/content/rules/frontmatter.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from '../test-helpers';
import { frontmatterRule } from './frontmatter';

describe('frontmatterRule', () => {
  it('fixture hợp lệ không có lỗi', () => {
    expect(frontmatterRule(parsed(), ctx())).toEqual([]);
  });

  it('tang sai giá trị', () => {
    const errors = frontmatterRule(parsed(validMd().replace('tang: sau', 'tang: rat-sau')), ctx());
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ rule: 'frontmatter', line: 1 });
    expect(errors[0].message).toContain('tang');
  });

  it('id phải trùng tên file', () => {
    const errors = frontmatterRule(parsed(validMd().replace('id: mau-01', 'id: mau-99')), ctx());
    expect(errors.map((e) => e.message).join()).toContain('trùng tên file');
  });

  it('mang phải có trong mang.yaml và trùng thư mục chứa file', () => {
    const errors = frontmatterRule(parsed(validMd().replace('mang: hieu-nang', 'mang: khong-co')), ctx());
    const text = errors.map((e) => e.message).join('\n');
    expect(text).toContain('mang.yaml');
    expect(text).toContain('cau-hoi/khong-co/');
  });

  it('thiếu cap-nhat', () => {
    const errors = frontmatterRule(parsed(validMd().replace('cap-nhat: 2026-11-26\n', '')), ctx());
    expect(errors[0].message).toContain('cap-nhat');
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/rules/frontmatter.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./frontmatter`.

- [ ] **Step 3: Viết `scripts/content/rules/frontmatter.ts`**

```ts
import { basename, dirname } from 'node:path/posix';
import { formatIssues, FrontmatterSchema } from '../schemas';
import type { Rule, ValidationError } from '../types';

export const frontmatterRule: Rule = (q, ctx) => {
  const errors: ValidationError[] = [];
  const err = (message: string) => errors.push({ file: q.file, line: 1, rule: 'frontmatter', message });

  const r = FrontmatterSchema.safeParse(q.frontmatter);
  if (!r.success) {
    err(formatIssues(r.error));
    return errors;
  }
  const fm = r.data;

  const name = basename(q.file, '.md');
  if (fm.id !== name) err(`id "${fm.id}" phải trùng tên file "${name}"`);

  if (!ctx.areas.some((a) => a.id === fm.mang)) err(`mang "${fm.mang}" không có trong mang.yaml`);

  if (basename(dirname(q.file)) !== fm.mang) err(`file phải nằm trong thư mục cau-hoi/${fm.mang}/`);

  return errors;
};
```

- [ ] **Step 4: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/content/rules/frontmatter.test.ts && npm run typecheck`
Expected: 5 test pass.

- [ ] **Step 5: Commit**

```bash
git add scripts/content/rules/frontmatter.ts scripts/content/rules/frontmatter.test.ts
git commit -m "$(cat <<'EOF'
pipeline: quy tắc frontmatter

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 7: Quy tắc 2, đủ 8 mục và đủ sơ đồ

**Files:**
- Create: `scripts/content/sections.ts`, `scripts/content/rules/sections.ts`
- Test: `scripts/content/rules/sections.test.ts`

- [ ] **Step 1: Viết `scripts/content/sections.ts`**

File này chỉ chứa hằng số và hàm tiện ích. Nó được test gián tiếp qua quy tắc ở bước sau và qua `render`.

````ts
import type { SectionKey } from '../../shared/content-types';
import { maskCode } from './prose';
import type { Lang } from './types';

export const SECTION_KEYS = [
  'tinh-huong',
  'cau-hoi',
  'so-do',
  'cach-xu-ly',
  'bay',
  'danh-doi',
  'dao-sau',
  'tra-loi-mau',
] as const satisfies readonly SectionKey[];

export const HEADINGS: Record<Lang, readonly string[]> = {
  vi: [
    'Tình huống',
    'Câu hỏi',
    'Sơ đồ',
    'Cách xử lý',
    'Bẫy: cách sửa hiển nhiên mà sai',
    'Đánh đổi',
    'Câu đào sâu',
    'Trả lời mẫu 60 giây',
  ],
  en: [
    'Scenario',
    'Question',
    'Diagram',
    'How to approach it',
    'Trap: the obvious fix that is wrong',
    'Trade-offs',
    'Follow-up questions',
    '60-second model answer',
  ],
};

export interface Heading {
  level: number;
  text: string;
  /** Vị trí ký tự đầu dòng heading. */
  index: number;
  /** Vị trí ngay sau heading (trước \n). */
  end: number;
}

/** Mọi heading markdown nằm ngoài code. */
export function findHeadings(md: string): Heading[] {
  return [...maskCode(md).matchAll(/^(#{1,6})[ \t]+(.+?)[ \t]*$/gm)].map((m) => ({
    level: m[1].length,
    text: m[2],
    index: m.index!,
    end: m.index! + m[0].length,
  }));
}

export function countMermaid(md: string): number {
  return (md.match(/^```mermaid[ \t]*$/gm) ?? []).length;
}
````

- [ ] **Step 2: Viết test trước, file `scripts/content/rules/sections.test.ts`**

````ts
import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from '../test-helpers';
import { sectionsRule } from './sections';

const run = (md: string) => sectionsRule(parsed(md), ctx());

describe('sectionsRule', () => {
  it('fixture hợp lệ không có lỗi', () => {
    expect(run(validMd())).toEqual([]);
  });

  it('thiếu một mục ở khối vi', () => {
    const errors = run(validMd().replace('## Đánh đổi\nTốn công.\n', ''));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ rule: 'muc', line: 11 });
    expect(errors[0].message).toContain('Khối vi');
  });

  it('khối en không có sơ đồ thì báo cả thiếu sơ đồ lẫn lệch số sơ đồ', () => {
    const errors = run(validMd().replace('## Diagram\n```mermaid\nflowchart LR\n  A --> B\n```\n', '## Diagram\nNone.\n'));
    const text = errors.map((e) => e.message).join('\n');
    expect(text).toContain('Khối en chưa có sơ đồ');
    expect(text).toContain('vi có 1, en có 0');
  });

  it('thiếu hẳn khối en', () => {
    const errors = run(validMd().replace(/:::en\n[\s\S]*?\n:::\n/, ''));
    expect(errors.map((e) => e.message)).toContain('Thiếu khối :::en');
  });

  it('bỏ qua heading nằm trong fenced code', () => {
    expect(run(validMd().replace('Đo trước.', 'Đo trước.\n```md\n## Giả\n```'))).toEqual([]);
  });

  it('phải có đúng một tiêu đề #', () => {
    const errors = run(validMd().replace('# Tiêu đề mẫu\n', ''));
    expect(errors[0].message).toContain('đúng một tiêu đề #');
  });
});
````

- [ ] **Step 3: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/rules/sections.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./sections`.

- [ ] **Step 4: Viết `scripts/content/rules/sections.ts`**

```ts
import { countMermaid, findHeadings, HEADINGS } from '../sections';
import type { Lang, Rule, ValidationError } from '../types';

export const sectionsRule: Rule = (q) => {
  const errors: ValidationError[] = [];
  const counts: Partial<Record<Lang, number>> = {};

  for (const lang of ['vi', 'en'] as const) {
    const b = q.blocks[lang];
    if (!b) {
      errors.push({ file: q.file, rule: 'muc', message: `Thiếu khối :::${lang}` });
      continue;
    }
    const err = (message: string) => errors.push({ file: q.file, line: b.startLine, rule: 'muc', message });

    const hs = findHeadings(b.content);
    const h1 = hs.filter((h) => h.level === 1).length;
    if (h1 !== 1) err(`Khối ${lang} phải có đúng một tiêu đề # (đang có ${h1})`);

    const actual = hs.filter((h) => h.level === 2).map((h) => h.text);
    const expected = HEADINGS[lang];
    if (actual.join('\n') !== expected.join('\n')) {
      err(
        `Khối ${lang} phải có đúng ${expected.length} mục ## theo thứ tự: ${expected.join(' → ')}. ` +
          `Đang có: ${actual.join(' → ') || '(không có)'}`,
      );
    }

    counts[lang] = countMermaid(b.content);
    if (counts[lang] === 0) err(`Khối ${lang} chưa có sơ đồ mermaid nào`);
  }

  if (counts.vi !== undefined && counts.en !== undefined && counts.vi !== counts.en) {
    errors.push({ file: q.file, rule: 'muc', message: `Số sơ đồ lệch nhau: vi có ${counts.vi}, en có ${counts.en}` });
  }
  return errors;
};
```

- [ ] **Step 5: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/content/rules/sections.test.ts && npm run typecheck`
Expected: 6 test pass.

- [ ] **Step 6: Commit**

```bash
git add scripts/content/sections.ts scripts/content/rules/sections.ts scripts/content/rules/sections.test.ts
git commit -m "$(cat <<'EOF'
pipeline: quy tắc đủ 8 mục và số sơ đồ khớp giữa hai ngôn ngữ

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 8: Quy tắc 3, thuật ngữ đã định nghĩa

**Files:**
- Create: `scripts/content/rules/terms.ts`
- Test: `scripts/content/rules/terms.test.ts`

- [ ] **Step 1: Viết test trước, file `scripts/content/rules/terms.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from '../test-helpers';
import { findTerms, termsRule } from './terms';

describe('findTerms', () => {
  it('tìm thuật ngữ ngoài code, bỏ qua trong code', () => {
    expect(findTerms('Có [[INP]] và `[[ABC]]`.').map((t) => t.term)).toEqual(['INP']);
  });
});

describe('termsRule', () => {
  it('fixture hợp lệ không có lỗi', () => {
    expect(termsRule(parsed(), ctx())).toEqual([]);
  });

  it('thuật ngữ chưa định nghĩa, báo đúng dòng', () => {
    const errors = termsRule(parsed(validMd().replace('Chỉ số [[INP]]', 'Chỉ số [[LCP]]')), ctx());
    expect(errors).toEqual([
      {
        file: 'cau-hoi/hieu-nang/mau-01.md',
        line: 13,
        rule: 'thuat-ngu',
        message: 'Thuật ngữ [[LCP]] chưa có trong tu-vung.yaml',
      },
    ]);
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/rules/terms.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./terms`.

- [ ] **Step 3: Viết `scripts/content/rules/terms.ts`**

```ts
import { TERM_RE } from '../markers';
import { lineAt, maskCode } from '../prose';
import type { Rule, ValidationError } from '../types';

export function findTerms(md: string): { term: string; index: number }[] {
  return [...maskCode(md).matchAll(TERM_RE)].map((m) => ({ term: m[1], index: m.index! }));
}

export const termsRule: Rule = (q, ctx) => {
  const errors: ValidationError[] = [];
  for (const lang of ['vi', 'en'] as const) {
    const b = q.blocks[lang];
    if (!b) continue;
    for (const t of findTerms(b.content)) {
      if (!(t.term in ctx.glossary)) {
        errors.push({
          file: q.file,
          line: lineAt(b.content, t.index, b.startLine),
          rule: 'thuat-ngu',
          message: `Thuật ngữ [[${t.term}]] chưa có trong tu-vung.yaml`,
        });
      }
    }
  }
  return errors;
};
```

- [ ] **Step 4: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/content/rules/terms.test.ts && npm run typecheck`
Expected: 3 test pass.

- [ ] **Step 5: Commit**

```bash
git add scripts/content/rules/terms.ts scripts/content/rules/terms.test.ts
git commit -m "$(cat <<'EOF'
pipeline: quy tắc thuật ngữ phải có trong tu-vung.yaml

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 9: Quy tắc 4 và 5, bằng chứng

**Files:**
- Create: `scripts/content/rules/evidence.ts`
- Create: `scripts/content/fixtures/repro/mau-01/README.md`, `scripts/content/fixtures/repro/thieu-muc/README.md`
- Test: `scripts/content/rules/evidence.test.ts`

- [ ] **Step 1: Tạo fixture repro**

`scripts/content/fixtures/repro/mau-01/README.md`:
```markdown
# Repro mau-01
## Mục đích
Kiểm tra quy tắc bằng chứng.
## Lệnh chạy
node run.mjs
## Kết quả kỳ vọng
In ra OK.
```

`scripts/content/fixtures/repro/thieu-muc/README.md`:
```markdown
# Repro thiếu mục
## Mục đích
Thiếu mục kết quả kỳ vọng.
## Lệnh chạy
node run.mjs
```

- [ ] **Step 2: Viết test trước, file `scripts/content/rules/evidence.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from '../test-helpers';
import { evidenceRule, parseEvidence } from './evidence';

const NGUON = '  loai: nguon\n  url: https://web.dev/articles/inp';
const run = (md: string) => evidenceRule(parsed(md), ctx());
const messages = (md: string) => run(md).map((e) => e.message).join('\n');

describe('parseEvidence', () => {
  it('đọc danh sách bằng chứng', () => {
    expect(parseEvidence(parsed()).items).toEqual([{ id: 'e1', loai: 'nguon', url: 'https://web.dev/articles/inp' }]);
  });
});

describe('evidenceRule', () => {
  it('fixture hợp lệ không có lỗi', () => {
    expect(run(validMd())).toEqual([]);
  });

  it('tham chiếu tới bằng chứng không tồn tại, báo đúng dòng', () => {
    const errors = run(validMd().replace('là 480ms {e1}', 'là 480ms {e2}'));
    expect(errors).toEqual([
      { file: 'cau-hoi/hieu-nang/mau-01.md', line: 13, rule: 'bang-chung', message: '{e2} không có trong khối bang-chung' },
    ]);
  });

  it('bằng chứng không được dùng', () => {
    expect(messages(validMd().replace(NGUON, `${NGUON}\n- id: e9\n  loai: chua-kiem`))).toContain(
      'Bằng chứng e9 không được dùng ở đâu',
    );
  });

  it('nguồn phải là https', () => {
    expect(messages(validMd().replace('https://web.dev', 'http://web.dev'))).toContain('https://');
  });

  it('id trùng', () => {
    expect(messages(validMd().replace(NGUON, `${NGUON}\n- id: e1\n  loai: chua-kiem`))).toContain('bị trùng id');
  });

  it('chay có repro hợp lệ thì không lỗi', () => {
    expect(run(validMd().replace(NGUON, '  loai: chay\n  repro: repro/mau-01/'))).toEqual([]);
  });

  it('chay trỏ tới repro không tồn tại', () => {
    expect(messages(validMd().replace(NGUON, '  loai: chay\n  repro: repro/khong-co/'))).toContain(
      'không tìm thấy repro/khong-co/README.md',
    );
  });

  it('README của repro thiếu mục', () => {
    expect(messages(validMd().replace(NGUON, '  loai: chay\n  repro: repro/thieu-muc/'))).toContain(
      'thiếu mục ## Kết quả kỳ vọng',
    );
  });

  it('thiếu khối bang-chung', () => {
    expect(messages(validMd().replace(/:::bang-chung[\s\S]*$/, ''))).toContain('Thiếu khối :::bang-chung');
  });
});
```

- [ ] **Step 3: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/rules/evidence.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./evidence`.

- [ ] **Step 4: Viết `scripts/content/rules/evidence.ts`**

```ts
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { EV_REF_RE } from '../markers';
import { lineAt, maskCode } from '../prose';
import { EvidenceSchema, formatIssues, type Evidence } from '../schemas';
import type { ParsedQuestion, Rule, ValidationError } from '../types';

const RULE = 'bang-chung';
const README_SECTIONS = ['## Mục đích', '## Lệnh chạy', '## Kết quả kỳ vọng'];

export function parseEvidence(q: ParsedQuestion): { items: Evidence[]; errors: ValidationError[] } {
  const items: Evidence[] = [];
  const errors: ValidationError[] = [];
  const b = q.blocks['bang-chung'];
  if (!b) return { items, errors: [{ file: q.file, rule: RULE, message: 'Thiếu khối :::bang-chung' }] };

  let data: unknown;
  try {
    data = parseYaml(b.content) ?? [];
  } catch (e) {
    errors.push({ file: q.file, line: b.startLine, rule: RULE, message: `Khối bang-chung không phải YAML hợp lệ: ${(e as Error).message}` });
    return { items, errors };
  }
  if (!Array.isArray(data)) {
    errors.push({ file: q.file, line: b.startLine, rule: RULE, message: 'Khối bang-chung phải là một danh sách' });
    return { items, errors };
  }

  data.forEach((item, i) => {
    const r = EvidenceSchema.safeParse(item);
    if (!r.success) {
      errors.push({ file: q.file, line: b.startLine, rule: RULE, message: `Bằng chứng thứ ${i + 1}: ${formatIssues(r.error)}` });
    } else if (items.some((x) => x.id === r.data.id)) {
      errors.push({ file: q.file, line: b.startLine, rule: RULE, message: `Bằng chứng ${r.data.id} bị trùng id` });
    } else {
      items.push(r.data);
    }
  });
  return { items, errors };
}

export function findEvidenceRefs(md: string): { id: string; index: number }[] {
  return [...maskCode(md).matchAll(EV_REF_RE)].map((m) => ({ id: m[1], index: m.index! }));
}

export const evidenceRule: Rule = (q, ctx) => {
  const { items, errors } = parseEvidence(q);
  const known = new Set(items.map((e) => e.id));
  const used = new Set<string>();

  for (const lang of ['vi', 'en'] as const) {
    const b = q.blocks[lang];
    if (!b) continue;
    for (const ref of findEvidenceRefs(b.content)) {
      used.add(ref.id);
      if (!known.has(ref.id)) {
        errors.push({
          file: q.file,
          line: lineAt(b.content, ref.index, b.startLine),
          rule: RULE,
          message: `{${ref.id}} không có trong khối bang-chung`,
        });
      }
    }
  }

  for (const ev of items) {
    if (!used.has(ev.id)) {
      errors.push({ file: q.file, rule: RULE, message: `Bằng chứng ${ev.id} không được dùng ở đâu` });
    }
    if (ev.loai === 'chay' && ev.repro) {
      const shown = `${ev.repro.replace(/\/?$/, '/')}README.md`;
      const readme = join(ctx.contentDir, ev.repro, 'README.md');
      if (!existsSync(readme)) {
        errors.push({ file: q.file, rule: RULE, message: `Bằng chứng ${ev.id}: không tìm thấy ${shown}` });
      } else {
        const text = readFileSync(readme, 'utf8');
        for (const s of README_SECTIONS.filter((s) => !text.includes(s))) {
          errors.push({ file: q.file, rule: RULE, message: `Bằng chứng ${ev.id}: ${shown} thiếu mục ${s}` });
        }
      }
    }
  }
  return errors;
};
```

- [ ] **Step 5: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/content/rules/evidence.test.ts && npm run typecheck`
Expected: 10 test pass.

- [ ] **Step 6: Commit**

```bash
git add scripts/content/rules/evidence.ts scripts/content/rules/evidence.test.ts scripts/content/fixtures/repro/
git commit -m "$(cat <<'EOF'
pipeline: quy tắc bằng chứng (tham chiếu, nguồn https, repro có README đủ mục)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 10: Quy tắc 6, câu liên quan

**Files:**
- Create: `scripts/content/rules/related.ts`
- Test: `scripts/content/rules/related.test.ts`

- [ ] **Step 1: Viết test trước, file `scripts/content/rules/related.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from '../test-helpers';
import { relatedRule } from './related';

describe('relatedRule', () => {
  it('fixture hợp lệ không có lỗi (mau-02 có tồn tại)', () => {
    expect(relatedRule(parsed(), ctx())).toEqual([]);
  });

  it('trỏ tới id không tồn tại', () => {
    const errors = relatedRule(parsed(), ctx({ allIds: new Set(['mau-01']) }));
    expect(errors).toEqual([
      {
        file: 'cau-hoi/hieu-nang/mau-01.md',
        line: 1,
        rule: 'lien-quan',
        message: 'lien-quan trỏ tới "mau-02" nhưng không có câu nào mang id này',
      },
    ]);
  });

  it('không được trỏ về chính nó', () => {
    const errors = relatedRule(parsed(validMd().replace('lien-quan: [mau-02]', 'lien-quan: [mau-01]')), ctx());
    expect(errors[0].message).toBe('lien-quan không được trỏ về chính câu này');
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/rules/related.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./related`.

- [ ] **Step 3: Viết `scripts/content/rules/related.ts`**

```ts
import type { Rule, ValidationError } from '../types';

export const relatedRule: Rule = (q, ctx) => {
  const list = q.frontmatter['lien-quan'];
  if (!Array.isArray(list)) return [];
  const errors: ValidationError[] = [];
  for (const x of list) {
    if (x === q.frontmatter.id) {
      errors.push({ file: q.file, line: 1, rule: 'lien-quan', message: 'lien-quan không được trỏ về chính câu này' });
    } else if (typeof x !== 'string' || !ctx.allIds.has(x)) {
      errors.push({
        file: q.file,
        line: 1,
        rule: 'lien-quan',
        message: `lien-quan trỏ tới "${String(x)}" nhưng không có câu nào mang id này`,
      });
    }
  }
  return errors;
};
```

- [ ] **Step 4: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/content/rules/related.test.ts && npm run typecheck`
Expected: 3 test pass.

- [ ] **Step 5: Commit**

```bash
git add scripts/content/rules/related.ts scripts/content/rules/related.test.ts
git commit -m "$(cat <<'EOF'
pipeline: quy tắc lien-quan trỏ tới câu có thật

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 11: Quy tắc 7, con số phải có bằng chứng

Quy tắc: câu nào có số kèm đơn vị (ms, s, KB, MB, GB, %, req/s, fps) thì phải có `{eN}` trong **cùng câu**. Câu được ngắt tại `.`, `!`, `?` khi theo sau là khoảng trắng, hoặc tại dấu xuống dòng. Quy tắc bỏ qua dòng tiêu đề và code.

Lưu ý với tiếng Việt: đơn vị `s` không được khớp với chữ "s" ở đầu từ "sản phẩm". Vì vậy sau đơn vị phải dùng lookahead `(?![\p{L}\p{N}])` kèm cờ `u`, thay cho `\b`.

**Files:**
- Create: `scripts/content/rules/numbers.ts`
- Test: `scripts/content/rules/numbers.test.ts`

- [ ] **Step 1: Viết test trước, file `scripts/content/rules/numbers.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from '../test-helpers';
import { numbersRule } from './numbers';

const run = (md: string) => numbersRule(parsed(md), ctx());
const withProse = (s: string) => validMd().replace('Đo trước.', s);

describe('numbersRule', () => {
  it('fixture hợp lệ không có lỗi', () => {
    expect(run(validMd())).toEqual([]);
  });

  it('con số không có bằng chứng, báo đúng dòng', () => {
    expect(run(validMd().replace('là 480ms {e1}.', 'là 480ms.'))).toEqual([
      {
        file: 'cau-hoi/hieu-nang/mau-01.md',
        line: 13,
        rule: 'so-lieu',
        message: 'Con số "480ms" cần nhãn bằng chứng {eN} trong cùng câu (đặt trước dấu chấm)',
      },
    ]);
  });

  it('bỏ qua tiêu đề', () => {
    expect(run(validMd().replace('# Tiêu đề mẫu', '# Tiêu đề 480ms'))).toEqual([]);
  });

  it('bỏ qua code', () => {
    expect(run(withProse('Đo trước với `timeout 300ms`.'))).toEqual([]);
  });

  it('không nhầm chữ "s" đầu từ tiếng Việt là đơn vị giây', () => {
    expect(run(withProse('Có 5 sản phẩm.'))).toEqual([]);
  });

  it('bắt số thập phân và phần trăm', () => {
    expect(run(withProse('Giảm 1.5s và 30%.')).map((e) => e.message)).toEqual([
      'Con số "1.5s" cần nhãn bằng chứng {eN} trong cùng câu (đặt trước dấu chấm)',
      'Con số "30%" cần nhãn bằng chứng {eN} trong cùng câu (đặt trước dấu chấm)',
    ]);
  });

  it('bằng chứng ở câu sau không tính', () => {
    expect(run(withProse('Tốn 200ms. Xem {e1}.'))).toHaveLength(1);
  });

  it('bằng chứng ở dòng sau không tính', () => {
    expect(run(withProse('Tốn 200ms\n{e1}.'))).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/rules/numbers.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./numbers`.

- [ ] **Step 3: Viết `scripts/content/rules/numbers.ts`**

```ts
import { EV_REF_RE } from '../markers';
import { lineAt, maskCode } from '../prose';
import type { Rule, ValidationError } from '../types';

const NUM_UNIT = /\d+(?:[.,]\d+)?\s?(?:ms|s|KB|MB|GB|req\/s|fps|%)(?![\p{L}\p{N}])/gu;
const BOUNDARY = /[.!?](?=\s)|\n/g;

/** Khoảng [đầu, cuối) của câu chứa đoạn [from, to). */
export function sentenceBounds(text: string, from: number, to: number): [number, number] {
  let start = 0;
  for (const m of text.matchAll(BOUNDARY)) {
    const i = m.index!;
    const end = i + m[0].length;
    if (end <= from) start = end;
    else if (i >= to) return [start, i];
  }
  return [start, text.length];
}

export const numbersRule: Rule = (q) => {
  const errors: ValidationError[] = [];
  for (const lang of ['vi', 'en'] as const) {
    const b = q.blocks[lang];
    if (!b) continue;
    const text = maskCode(b.content);
    for (const m of text.matchAll(NUM_UNIT)) {
      const i = m.index!;
      const lineStart = text.lastIndexOf('\n', i) + 1;
      if (text.startsWith('#', lineStart)) continue;
      const [s, e] = sentenceBounds(text, i, i + m[0].length);
      if (new RegExp(EV_REF_RE.source).test(text.slice(s, e))) continue;
      errors.push({
        file: q.file,
        line: lineAt(b.content, i, b.startLine),
        rule: 'so-lieu',
        message: `Con số "${m[0]}" cần nhãn bằng chứng {eN} trong cùng câu (đặt trước dấu chấm)`,
      });
    }
  }
  return errors;
};
```

`new RegExp(EV_REF_RE.source)` tạo một regex không có cờ `g`. Làm vậy để `.test()` không bị ảnh hưởng bởi `lastIndex` còn sót lại từ lần dùng trước.

- [ ] **Step 4: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/content/rules/numbers.test.ts && npm run typecheck`
Expected: 8 test pass.

- [ ] **Step 5: Commit**

```bash
git add scripts/content/rules/numbers.ts scripts/content/rules/numbers.test.ts
git commit -m "$(cat <<'EOF'
pipeline: quy tắc con số kèm đơn vị phải có bằng chứng trong cùng câu

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 12: Chạy mọi quy tắc và kiểm tra id trùng

**Files:**
- Create: `scripts/content/validate.ts`
- Test: `scripts/content/validate.test.ts`

- [ ] **Step 1: Viết test trước, file `scripts/content/validate.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { ctx, parsed, validMd } from './test-helpers';
import { validateQuestions } from './validate';

describe('validateQuestions', () => {
  it('fixture hợp lệ không có lỗi', () => {
    expect(validateQuestions([parsed()], ctx())).toEqual([]);
  });

  it('gom lỗi của mọi quy tắc', () => {
    const md = validMd().replace('tang: sau', 'tang: x').replace('là 480ms {e1}.', 'là 480ms.');
    const rules = validateQuestions([parsed(md)], ctx()).map((e) => e.rule);
    expect(rules).toContain('frontmatter');
    expect(rules).toContain('so-lieu');
  });

  it('báo id trùng giữa hai file', () => {
    const a = parsed(validMd(), 'cau-hoi/hieu-nang/mau-01.md');
    const b = parsed(validMd(), 'cau-hoi/react/mau-01.md');
    const dup = validateQuestions([a, b], ctx()).filter((e) => e.rule === 'id-trung');
    expect(dup).toEqual([
      {
        file: 'cau-hoi/react/mau-01.md',
        line: 1,
        rule: 'id-trung',
        message: 'id "mau-01" đã dùng ở cau-hoi/hieu-nang/mau-01.md',
      },
    ]);
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/validate.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./validate`.

- [ ] **Step 3: Viết `scripts/content/validate.ts`**

```ts
import { evidenceRule } from './rules/evidence';
import { frontmatterRule } from './rules/frontmatter';
import { numbersRule } from './rules/numbers';
import { relatedRule } from './rules/related';
import { sectionsRule } from './rules/sections';
import { termsRule } from './rules/terms';
import type { ParsedQuestion, Rule, RuleContext, ValidationError } from './types';

export const RULES: Rule[] = [frontmatterRule, sectionsRule, termsRule, evidenceRule, relatedRule, numbersRule];

export function validateQuestions(questions: ParsedQuestion[], ctx: RuleContext): ValidationError[] {
  const errors: ValidationError[] = [];
  const seen = new Map<string, string>();
  for (const q of questions) {
    const id = q.frontmatter.id;
    if (typeof id === 'string') {
      const prev = seen.get(id);
      if (prev) errors.push({ file: q.file, line: 1, rule: 'id-trung', message: `id "${id}" đã dùng ở ${prev}` });
      else seen.set(id, q.file);
    }
    for (const rule of RULES) errors.push(...rule(q, ctx));
  }
  return errors;
}
```

- [ ] **Step 4: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/content/validate.test.ts && npm run typecheck`
Expected: 3 test pass.

- [ ] **Step 5: Commit**

```bash
git add scripts/content/validate.ts scripts/content/validate.test.ts
git commit -m "$(cat <<'EOF'
pipeline: chạy mọi quy tắc và kiểm tra id trùng

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 13: Render markdown thành HTML theo từng mục

Mỗi khối ngôn ngữ được tách thành 8 mục theo heading `##`, và mỗi mục được render riêng. Nhờ vậy, ở kế hoạch B, app có thể hiện trước mục "Tình huống" và "Câu hỏi", còn các mục khác thì ẩn.

Các biến đổi khi render:

- `[[INP]]` thành `<abbr class="term" data-term="INP">INP</abbr>`.
- `{e1}` thành một nút có biểu tượng 🧪, 📖 hoặc 💭, kèm `aria-label` theo ngôn ngữ của khối.
- Khối ` ```mermaid ` thành `<pre class="mermaid">`, để app gọi Mermaid vẽ sơ đồ.
- Nội dung bên trong code giữ nguyên.

**Files:**
- Create: `scripts/content/render.ts`
- Test: `scripts/content/render.test.ts`

- [ ] **Step 1: Viết test trước, file `scripts/content/render.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { renderBlock } from './render';
import { parseEvidence } from './rules/evidence';
import { SECTION_KEYS } from './sections';
import { parsed } from './test-helpers';

const q = parsed();
const ev = parseEvidence(q).items;

describe('renderBlock', () => {
  const vi = renderBlock(q.blocks.vi!.content, 'vi', ev);

  it('lấy tiêu đề và tách đủ 8 mục đúng thứ tự', () => {
    expect(vi.tieuDe).toBe('Tiêu đề mẫu');
    expect(vi.sections.map((s) => s.key)).toEqual([...SECTION_KEYS]);
    expect(vi.sections[0].tieuDe).toBe('Tình huống');
  });

  it('đổi thuật ngữ thành abbr', () => {
    expect(vi.sections[0].html).toContain('<abbr class="term" data-term="INP">INP</abbr>');
  });

  it('đổi {e1} thành nút bằng chứng có nhãn theo ngôn ngữ', () => {
    expect(vi.sections[0].html).toContain(
      '<button type="button" class="ev" data-ev="e1" data-loai="nguon" aria-label="có nguồn (e1)">📖</button>',
    );
    const en = renderBlock(q.blocks.en!.content, 'en', ev);
    expect(en.sections[0].html).toContain('aria-label="sourced (e1)"');
  });

  it('khối mermaid thành pre.mermaid đã escape', () => {
    expect(vi.sections[2].html).toContain('<pre class="mermaid">flowchart LR\n  A --&gt; B</pre>');
  });

  it('không đụng vào code; {eN} không có thật thì để nguyên', () => {
    const r = renderBlock('# T\n## Tình huống\nDùng `[[X]]` và {e7}.\n', 'vi', []);
    expect(r.sections[0].html).toContain('<code>[[X]]</code>');
    expect(r.sections[0].html).toContain('{e7}');
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/render.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./render`.

- [ ] **Step 3: Viết `scripts/content/render.ts`**

```ts
import { Marked } from 'marked';
import type { LoaiBangChung, RenderedLang, RenderedSection } from '../../shared/content-types';
import { EV_REF_RE, TERM_RE } from './markers';
import { mapProse } from './prose';
import type { Evidence } from './schemas';
import { findHeadings, SECTION_KEYS } from './sections';
import type { Lang } from './types';

const EV_ICON: Record<LoaiBangChung, string> = { chay: '🧪', nguon: '📖', 'chua-kiem': '💭' };
const EV_LABEL: Record<Lang, Record<LoaiBangChung, string>> = {
  vi: { chay: 'đã chạy', nguon: 'có nguồn', 'chua-kiem': 'chưa kiểm' },
  en: { chay: 'reproduced', nguon: 'sourced', 'chua-kiem': 'unverified' },
};

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const marked = new Marked({
  renderer: {
    code({ text, lang }) {
      if (lang === 'mermaid') return `<pre class="mermaid">${escapeHtml(text)}</pre>\n`;
      return false;
    },
  },
});

function inlineMarkers(md: string, lang: Lang, evidence: Evidence[]): string {
  return mapProse(md, (prose) =>
    prose
      .replace(TERM_RE, (_all, term: string) => {
        const t = escapeHtml(term);
        return `<abbr class="term" data-term="${t}">${t}</abbr>`;
      })
      .replace(EV_REF_RE, (all, id: string) => {
        const ev = evidence.find((e) => e.id === id);
        if (!ev) return all;
        return (
          `<button type="button" class="ev" data-ev="${id}" data-loai="${ev.loai}" ` +
          `aria-label="${EV_LABEL[lang][ev.loai]} (${id})">${EV_ICON[ev.loai]}</button>`
        );
      }),
  );
}

export function renderBlock(md: string, lang: Lang, evidence: Evidence[]): RenderedLang {
  const hs = findHeadings(md);
  const h1 = hs.find((h) => h.level === 1);
  const h2 = hs.filter((h) => h.level === 2);
  const sections: RenderedSection[] = h2.map((h, i) => {
    const end = i + 1 < h2.length ? h2[i + 1].index : md.length;
    const body = md.slice(h.end, end).trim();
    return {
      key: SECTION_KEYS[i],
      tieuDe: h.text,
      html: marked.parse(inlineMarkers(body, lang, evidence), { async: false }) as string,
    };
  });
  return { tieuDe: h1?.text ?? '', sections };
}
```

- [ ] **Step 4: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/content/render.test.ts && npm run typecheck`
Expected: 5 test pass.

Nếu test mermaid FAIL vì ra `<pre><code class="language-mermaid">`, nghĩa là bản `marked` đang cài không nhận `return false` trong `new Marked({ renderer })`. Khi đó, thay đoạn tạo `marked` bằng:

```ts
const marked = new Marked();
marked.use({
  renderer: {
    code({ text, lang }) {
      if (lang === 'mermaid') return `<pre class="mermaid">${escapeHtml(text)}</pre>\n`;
      return false;
    },
  },
});
```

rồi chạy lại.

- [ ] **Step 5: Commit**

```bash
git add scripts/content/render.ts scripts/content/render.test.ts
git commit -m "$(cat <<'EOF'
pipeline: render markdown thành HTML theo từng mục, thuật ngữ, nhãn bằng chứng, sơ đồ

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 14: Sinh dữ liệu cho app

**Files:**
- Create: `scripts/content/generate.ts`
- Test: `scripts/content/generate.test.ts`

- [ ] **Step 1: Viết test trước, file `scripts/content/generate.test.ts`**

```ts
import MiniSearch from 'minisearch';
import { describe, expect, it } from 'vitest';
import { SEARCH_OPTIONS } from '../../shared/search-options';
import { generate } from './generate';
import { ctx, parsed } from './test-helpers';

describe('generate', () => {
  const bundle = generate([parsed()], ctx());

  it('sinh câu hỏi với id, mã băm và hai ngôn ngữ', () => {
    const q = bundle.questions[0];
    expect(q).toMatchObject({ id: 'mau-01', mang: 'hieu-nang', tang: 'sau', tags: ['inp'], lienQuan: ['mau-02'], capNhat: '2026-11-26' });
    expect(q.maBam).toMatch(/^[0-9a-f]{12}$/);
    expect(q.vi.tieuDe).toBe('Tiêu đề mẫu');
    expect(q.en.tieuDe).toBe('Sample title');
    expect(q.bangChung).toEqual([{ id: 'e1', loai: 'nguon', url: 'https://web.dev/articles/inp' }]);
  });

  it('mã băm đổi khi nội dung đổi', () => {
    const other = generate([parsed(parsed().raw.replace('Đo trước.', 'Đo kỹ.'))], ctx());
    expect(other.questions[0].maBam).not.toBe(bundle.questions[0].maBam);
  });

  it('từ vựng kèm danh sách câu dùng nó', () => {
    expect(bundle.glossary).toEqual([
      {
        term: 'INP',
        dayDu: 'Interaction to Next Paint',
        vi: 'Độ trễ tương tác',
        en: 'Interaction latency',
        phatAm: '/aɪ ɛn ˈpiː/',
        cauHoi: ['mau-01'],
      },
    ]);
  });

  it('danh mục mảng đổi sang camelCase', () => {
    expect(bundle.areas[0]).toEqual({ id: 'hieu-nang', vi: 'Hiệu năng', en: 'Performance', nhom: 'loi-frontend', tang: 'sau', thuTu: 5 });
  });

  it('chỉ mục tìm kiếm nạp lại được và tìm không dấu', () => {
    const mini = MiniSearch.loadJSON(bundle.searchIndex, SEARCH_OPTIONS);
    expect(mini.search('tieu de mau').map((r) => r.id)).toEqual(['mau-01']);
    expect(mini.search('measure').map((r) => r.id)).toEqual(['mau-01']);
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/generate.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./generate`.

- [ ] **Step 3: Viết `scripts/content/generate.ts`**

```ts
import { createHash } from 'node:crypto';
import MiniSearch from 'minisearch';
import type { AreaOut, GlossaryOut, QuestionOut, RenderedLang } from '../../shared/content-types';
import { SEARCH_OPTIONS, type SearchDoc } from '../../shared/search-options';
import { renderBlock } from './render';
import { parseEvidence } from './rules/evidence';
import { findTerms } from './rules/terms';
import { FrontmatterSchema } from './schemas';
import type { ParsedQuestion, RuleContext } from './types';

export interface ContentBundle {
  areas: AreaOut[];
  questions: QuestionOut[];
  glossary: GlossaryOut[];
  /** JSON của MiniSearch, nạp lại bằng MiniSearch.loadJSON(searchIndex, SEARCH_OPTIONS). */
  searchIndex: string;
}

function plainText(l: RenderedLang): string {
  return l.sections
    .map((s) => s.html.replace(/<[^>]+>/g, ' '))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Chỉ gọi sau khi validateQuestions() không trả lỗi nào. */
export function generate(parsedQuestions: ParsedQuestion[], ctx: RuleContext): ContentBundle {
  const questions: QuestionOut[] = parsedQuestions
    .map((q) => {
      const fm = FrontmatterSchema.parse(q.frontmatter);
      const ev = parseEvidence(q).items;
      return {
        id: fm.id,
        mang: fm.mang,
        tang: fm.tang,
        tags: fm.tags,
        lienQuan: fm['lien-quan'],
        capNhat: fm['cap-nhat'],
        maBam: createHash('sha256').update(q.raw).digest('hex').slice(0, 12),
        vi: renderBlock(q.blocks.vi!.content, 'vi', ev),
        en: renderBlock(q.blocks.en!.content, 'en', ev),
        bangChung: ev.map((e) => ({
          id: e.id,
          loai: e.loai,
          ...(e.repro && { repro: e.repro }),
          ...(e.url && { url: e.url }),
          ...(e['ghi-chu'] && { ghiChu: e['ghi-chu'] }),
        })),
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));

  const usage = new Map<string, Set<string>>();
  for (const q of parsedQuestions) {
    const id = String(q.frontmatter.id);
    for (const lang of ['vi', 'en'] as const) {
      for (const { term } of findTerms(q.blocks[lang]!.content)) {
        if (!usage.has(term)) usage.set(term, new Set());
        usage.get(term)!.add(id);
      }
    }
  }
  const glossary: GlossaryOut[] = Object.entries(ctx.glossary)
    .map(([term, g]) => ({
      term,
      ...(g['day-du'] && { dayDu: g['day-du'] }),
      vi: g.vi,
      en: g.en,
      phatAm: g['phat-am'],
      ...(g['vi-du'] && { viDu: g['vi-du'] }),
      cauHoi: [...(usage.get(term) ?? [])].sort(),
    }))
    .sort((a, b) => a.term.localeCompare(b.term));

  const mini = new MiniSearch<SearchDoc>(SEARCH_OPTIONS);
  mini.addAll(
    questions.map((q) => ({
      id: q.id,
      mang: q.mang,
      tieuDeVi: q.vi.tieuDe,
      noiDungVi: plainText(q.vi),
      tieuDeEn: q.en.tieuDe,
      noiDungEn: plainText(q.en),
      tags: q.tags.join(' '),
    })),
  );

  const areas: AreaOut[] = ctx.areas.map((a) => ({
    id: a.id,
    vi: a.vi,
    en: a.en,
    nhom: a.nhom,
    tang: a.tang,
    thuTu: a['thu-tu'],
  }));

  return { areas, questions, glossary, searchIndex: JSON.stringify(mini) };
}
```

- [ ] **Step 4: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/content/generate.test.ts && npm run typecheck`
Expected: 5 test pass.

- [ ] **Step 5: Commit**

```bash
git add scripts/content/generate.ts scripts/content/generate.test.ts
git commit -m "$(cat <<'EOF'
pipeline: sinh câu hỏi, từ vựng, danh mục mảng và chỉ mục tìm kiếm

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 15: Ghép thành lệnh `npm run content`, thêm danh mục 14 mảng

**Files:**
- Create: `scripts/content/build.ts`, `scripts/content/cli.ts`
- Create: `content/mang.yaml`, `content/tu-vung.yaml`, `content/cau-hoi/.gitkeep`
- Test: `scripts/content/build.test.ts`

- [ ] **Step 1: Viết test trước, file `scripts/content/build.test.ts`**

```ts
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent, formatError } from './build';
import { validMd } from './test-helpers';

const MANG = '- { id: hieu-nang, vi: Hiệu năng, en: Performance, nhom: loi-frontend, tang: sau, thu-tu: 5 }\n';
const TU_VUNG = 'INP:\n  vi: Độ trễ tương tác\n  en: Interaction latency\n  phat-am: /aɪ ɛn ˈpiː/\n';

function contentDir(md: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'content-'));
  writeFileSync(join(dir, 'mang.yaml'), MANG);
  writeFileSync(join(dir, 'tu-vung.yaml'), TU_VUNG);
  mkdirSync(join(dir, 'cau-hoi', 'hieu-nang'), { recursive: true });
  writeFileSync(join(dir, 'cau-hoi', 'hieu-nang', 'mau-01.md'), md);
  return dir;
}

const md = validMd().replace('lien-quan: [mau-02]', 'lien-quan: []');

describe('buildContent', () => {
  it('nội dung hợp lệ thì ghi đủ 4 file JSON', () => {
    const dir = contentDir(md);
    const out = join(dir, 'out');
    const result = buildContent(dir, out);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    for (const f of ['areas.json', 'questions.json', 'glossary.json', 'search-index.json']) {
      expect(existsSync(join(out, f))).toBe(true);
    }
    const questions = JSON.parse(readFileSync(join(out, 'questions.json'), 'utf8'));
    expect(questions.map((q: { id: string }) => q.id)).toEqual(['mau-01']);
  });

  it('có lỗi thì không ghi file và trả lỗi kèm vị trí', () => {
    const dir = contentDir(md.replace('là 480ms {e1}.', 'là 480ms.'));
    const out = join(dir, 'out');
    const result = buildContent(dir, out);
    expect(result.ok).toBe(false);
    expect(existsSync(out)).toBe(false);
    expect(result.errors.map(formatError)).toContain(
      'cau-hoi/hieu-nang/mau-01.md:13 [so-lieu] Con số "480ms" cần nhãn bằng chứng {eN} trong cùng câu (đặt trước dấu chấm)',
    );
  });

  it('thư mục cau-hoi trống vẫn hợp lệ', () => {
    const dir = mkdtempSync(join(tmpdir(), 'content-'));
    writeFileSync(join(dir, 'mang.yaml'), MANG);
    writeFileSync(join(dir, 'tu-vung.yaml'), '');
    const result = buildContent(dir);
    expect(result.ok).toBe(true);
    expect(result.bundle?.questions).toEqual([]);
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/build.test.ts`
Expected: FAIL, kèm lỗi không tìm thấy `./build`.

- [ ] **Step 3: Viết `scripts/content/build.ts`**

```ts
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadCatalog } from './catalog';
import { generate, type ContentBundle } from './generate';
import { parseQuestion } from './parse-question';
import type { ParsedQuestion, RuleContext, ValidationError } from './types';
import { validateQuestions } from './validate';

export interface BuildResult {
  ok: boolean;
  errors: ValidationError[];
  bundle?: ContentBundle;
}

export function formatError(e: ValidationError): string {
  return `${e.file}${e.line ? `:${e.line}` : ''} [${e.rule}] ${e.message}`;
}

/** Đọc + kiểm tra content/; nếu hợp lệ và có outDir thì ghi JSON vào outDir. */
export function buildContent(contentDir: string, outDir?: string): BuildResult {
  const { areas, glossary, errors } = loadCatalog(contentDir);

  const qDir = join(contentDir, 'cau-hoi');
  const files = existsSync(qDir)
    ? (readdirSync(qDir, { recursive: true }) as string[])
        .map((f) => f.replace(/\\/g, '/'))
        .filter((f) => f.endsWith('.md'))
        .sort()
    : [];

  const questions: ParsedQuestion[] = [];
  for (const f of files) {
    const { question, errors: parseErrors } = parseQuestion(`cau-hoi/${f}`, readFileSync(join(qDir, f), 'utf8'));
    errors.push(...parseErrors);
    if (parseErrors.length === 0) questions.push(question);
  }

  const ctx: RuleContext = {
    contentDir,
    areas,
    glossary,
    allIds: new Set(questions.map((q) => q.frontmatter.id).filter((x): x is string => typeof x === 'string')),
  };
  errors.push(...validateQuestions(questions, ctx));
  if (errors.length) return { ok: false, errors };

  const bundle = generate(questions, ctx);
  if (outDir) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'areas.json'), JSON.stringify(bundle.areas));
    writeFileSync(join(outDir, 'questions.json'), JSON.stringify(bundle.questions));
    writeFileSync(join(outDir, 'glossary.json'), JSON.stringify(bundle.glossary));
    writeFileSync(join(outDir, 'search-index.json'), bundle.searchIndex);
  }
  return { ok: true, errors: [], bundle };
}
```

- [ ] **Step 4: Chạy test, phải PASS**

Run: `npx vitest run scripts/content/build.test.ts && npm run typecheck`
Expected: 3 test pass.

- [ ] **Step 5: Viết `scripts/content/cli.ts`**

```ts
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContent, formatError } from './build';

const root = fileURLToPath(new URL('../../', import.meta.url));
const result = buildContent(join(root, 'content'), join(root, 'generated', 'data'));

if (!result.ok) {
  console.error(`✗ Nội dung có ${result.errors.length} lỗi:\n`);
  for (const e of result.errors) console.error(`  ${formatError(e)}`);
  process.exit(1);
}

const b = result.bundle!;
console.log(
  `✓ Nội dung hợp lệ: ${b.questions.length} câu hỏi, ${b.glossary.length} thuật ngữ, ${b.areas.length} mảng → generated/data/`,
);
```

- [ ] **Step 6: Tạo `content/mang.yaml` với 14 mảng như bảng ở spec mục 2**

```yaml
# 14 mảng kiến thức. tang = độ sâu mặc định: sau | vung | khai-niem
- { id: js-runtime,       vi: JavaScript và runtime,        en: JavaScript & runtime,            nhom: loi-frontend,   tang: sau,       thu-tu: 1 }
- { id: trinh-duyet,      vi: Trình duyệt và nền tảng web,  en: Browser & web platform,          nhom: loi-frontend,   tang: sau,       thu-tu: 2 }
- { id: html-css-a11y,    vi: "HTML, CSS, Accessibility",   en: "HTML, CSS & accessibility",     nhom: loi-frontend,   tang: sau,       thu-tu: 3 }
- { id: react,            vi: React và framework,           en: React & frameworks,              nhom: loi-frontend,   tang: sau,       thu-tu: 4 }
- { id: hieu-nang,        vi: Hiệu năng,                    en: Performance,                     nhom: loi-frontend,   tang: sau,       thu-tu: 5 }
- { id: testing,          vi: Testing và chất lượng,        en: Testing & quality,               nhom: loi-frontend,   tang: sau,       thu-tu: 6 }
- { id: fe-system-design, vi: Frontend system design,       en: Frontend system design,          nhom: loi-frontend,   tang: sau,       thu-tu: 7 }
- { id: mang-bao-mat,     vi: Mạng và bảo mật web,          en: Networking & web security,       nhom: ngoai-frontend, tang: sau,       thu-tu: 8 }
- { id: backend,          vi: Backend cho frontend dev,     en: Backend for frontend developers, nhom: ngoai-frontend, tang: vung,      thu-tu: 9 }
- { id: ha-tang,          vi: "Build, deploy, hạ tầng",     en: "Build, deploy & infrastructure", nhom: ngoai-frontend, tang: khai-niem, thu-tu: 10 }
- { id: fullstack-design, vi: System design full-stack,     en: Full-stack system design,        nhom: ngoai-frontend, tang: vung,      thu-tu: 11 }
- { id: ai-workflow,      vi: Làm việc cùng AI,             en: Working with AI,                 nhom: ai-senior,      tang: sau,       thu-tu: 12 }
- { id: ai-features,      vi: Xây tính năng AI,             en: Building AI features,            nhom: ai-senior,      tang: sau,       thu-tu: 13 }
- { id: behavioral,       vi: Senior và behavioral,         en: Senior & behavioral,             nhom: ai-senior,      tang: sau,       thu-tu: 14 }
```

Tên có dấu phẩy được đặt trong ngoặc kép, nếu không YAML flow mapping sẽ hiểu sai.

- [ ] **Step 7: Tạo `content/tu-vung.yaml` và `content/cau-hoi/.gitkeep`**

`content/tu-vung.yaml`:
```yaml
# Thuật ngữ → định nghĩa. Mỗi thuật ngữ cần: vi, en, phat-am. Tuỳ chọn: day-du, vi-du.
# Câu hỏi tham chiếu bằng [[Tên]]; thuật ngữ chưa có ở đây thì build sẽ báo lỗi.
```

`content/cau-hoi/.gitkeep`: file rỗng.

- [ ] **Step 8: Chạy lệnh thật**

Run: `npm run content`
Expected: `✓ Nội dung hợp lệ: 0 câu hỏi, 0 thuật ngữ, 14 mảng → generated/data/`

Run: `node -e "console.log(require('./generated/data/areas.json').map(a => a.id).join(' '))"`
Expected: `js-runtime trinh-duyet html-css-a11y react hieu-nang testing fe-system-design mang-bao-mat backend ha-tang fullstack-design ai-workflow ai-features behavioral`

- [ ] **Step 9: Chạy toàn bộ test và typecheck**

Run: `npm test && npm run typecheck`
Expected: mọi test pass (69 test trong 14 file), typecheck không lỗi.

- [ ] **Step 10: Commit**

```bash
git add scripts/content/build.ts scripts/content/build.test.ts scripts/content/cli.ts content/
git commit -m "$(cat <<'EOF'
pipeline: lệnh npm run content + danh mục 14 mảng

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

## Sau kế hoạch A

- **Kế hoạch B, web app đợt 1:** dùng `shared/content-types.ts`, `shared/search-options.ts` và các file `generated/data/*.json`. Kế hoạch này cũng có test Playwright render mọi sơ đồ Mermaid, bù cho phần kiểm tra cú pháp đã tách khỏi kế hoạch A.
- **Kế hoạch C, nội dung và CI:** viết 3 câu mẫu cùng repro và từ vựng, thêm CI GitHub Actions (kiểm tra nội dung, chạy repro Node, test, build, E2E, job kiểm tra link hằng tuần), và README song ngữ.
