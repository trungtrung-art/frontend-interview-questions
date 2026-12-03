# D2 — Đợt nội dung React và JS runtime: Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dựng đủ công cụ và quy trình để viết khoảng 60 câu tầng Sâu cho hai mảng `react` và `js-runtime` bằng bốn vai agent (tìm câu hỏi, viết, kiểm sự thật, nhà tuyển dụng), theo spec D2. Phần code gồm: kiểm bản đồ chủ đề trong `npm run content`, lệnh `npm run kiem-cau` kiểm một câu không ghi file, lệnh `npm run gop-tu-vung` gộp thuật ngữ nháp, và lệnh `npm run d2` cho các việc lặt vặt của người điều phối. Phần tài liệu gồm toàn văn 4 prompt, 3 schema JSON và kịch bản Workflow cho một lô. Phần cuối là quy trình điều phối: bước 0 (bản đồ), một lô 10 câu, gộp cuối lô, chi phí và điểm dừng.

**Architecture:** Mọi thay đổi code nằm trong `scripts/` và chạy bằng `tsx`, không đụng app hay pipeline build JSON. Bản đồ `content/ban-do/<mang>.yaml` được đọc bằng `yaml` (có `LineCounter` để báo `file:dòng`), kiểm bằng zod strict, rồi kiểm quan hệ với câu đã có. Bản đồ chỉ thêm lỗi vào `buildContent`, không vào `ContentBundle`. `kiem-cau` dùng lại `loadCatalog`, `parseQuestion`, `validateQuestions` và `loadBanDo`, cộng thêm parse thử Mermaid trong Node (cần DOM giả `jsdom` cho DOMPurify của mermaid). `gop-tu-vung` dùng Document API của `yaml` để chuyển nguyên nút YAML từ file nháp sang `tu-vung.yaml`, nên giữ được comment và kiểu chuỗi. Bốn prompt là file Markdown có biến `{{…}}`; kịch bản Workflow không đọc được file nên giao việc bằng cách bảo agent tự đọc prompt theo đường dẫn, còn schema JSON được chép nguyên văn vào kịch bản và một test giữ hai bản khớp nhau. Test của kịch bản chạy chính file `lo.workflow.js` với `agent`/`parallel` giả để kiểm logic vòng sửa, ngưỡng đạt và giới hạn 5 câu song song.

**Tech Stack:** Node 22, TypeScript 5.9, `tsx`, Vitest 4 (project `node`), zod 4, `yaml` 2.9 (Document API, `LineCounter`), mermaid 12 + jsdom 31 (đã có trong `package.json`, không cài gói mới), Workflow tool của Claude Code (JavaScript thuần), Playwright cho `e2e:noi-dung`.

**Spec:** [docs/superpowers/specs/2026-12-02-d2-noi-dung-react-js-design.md](../specs/2026-12-02-d2-noi-dung-react-js-design.md). Khuôn nội dung và 8 quy tắc: [spec nền mục 4–5](../specs/2026-11-26-nen-tang-on-tap-design.md).

**Nhánh làm việc:** Phần A và B làm trên `d2-quy-trinh` (nhánh hiện tại, đã có commit spec). Chỉ merge vào `main` sau khi người dùng duyệt (Task 8). Bước 0 làm trên `d2-ban-do`, mỗi lô làm trên `d2-lo-<n>`, đều tách từ `main`.

**Quyết định kỹ thuật và chênh lệch so với spec, ghi rõ ở đây:**

- **id bản đồ và id câu là một.** Mục bản đồ `react-07` sẽ thành câu `content/cau-hoi/react/react-07.md`. Quy tắc trong `npm run content`: (1) id duy nhất trong và giữa các bản đồ; (2) nếu đã có câu mang id đó thì câu phải cùng mảng với bản đồ **và** mục phải là `trang-thai: xong`; (3) mục `xong` thì câu phải tồn tại. Vậy `xong` ⇔ câu đã có. Lý do: spec mục 4 nói id "không trùng id câu đã có", nhưng mục 5 viết câu *từ* mục bản đồ, nên sau khi viết hai id phải trùng. Quy tắc hai chiều này vừa chặn trùng id thật (khác mảng, hoặc mục chưa viết mà đã có câu), vừa giữ `trang-thai` không lệch với repo. Hệ quả cho người điều phối: câu `can-nguoi-quyet` không được để lại trong `content/cau-hoi/` khi commit lô (xem "Gộp cuối lô" bước 1).
- **`lien-quan` của bản đồ** được trỏ tới id trong mọi bản đồ hoặc câu đã có. Khi đếm id có trong bản đồ, kể cả mục sai schema, để một mục sai không kéo theo lỗi `lien-quan` dây chuyền ở các mục khác.
- **`dau-vet`:** mọi dấu vết bắt buộc có `ghi-chu`; `loai: nguon` bắt buộc có `url`; `url` (nếu có, kể cả ở `chua-kiem`) phải bắt đầu bằng `https://`.
- **Thứ tự trong `tu-vung.yaml`.** File hiện tại **không** sắp theo chữ cái: nó chia nhóm theo câu hỏi, mỗi nhóm mở bằng comment `# --- perf-03 ---`. App tự sắp từ vựng khi build (`generate.ts` sắp theo code point), nên thứ tự trong file chỉ ảnh hưởng người đọc diff. Quyết định: giữ cách chia nhóm này. `gop-tu-vung` thêm mỗi file nháp thành một nhóm `# --- <id> ---` ở cuối file (các nhóm theo thứ tự tên file), và **sắp thuật ngữ trong nhóm theo chữ cái** (`localeCompare` locale `en`). Đây là cách hiểu "giữ thứ tự chữ cái" ở spec mục 8 mà không phá comment và cách chia nhóm sẵn có. Đọc rồi ghi lại `tu-vung.yaml` hiện tại không đổi một byte (có test).
- **Trùng thuật ngữ khi gộp:** cùng khóa, nội dung giống hệt (so 5 trường sau NFC) thì bỏ qua; cùng khóa mà khác nội dung, hoặc khóa chỉ khác hoa thường (`Event loop` với `Event Loop`), thì báo lỗi liệt kê trường khác nhau, **không ghi gì và không xóa file nháp nào**. Gộp xong thì đọc lại bằng `loadCatalog`; đọc lại lỗi thì trả file cũ.
- **`kiem-cau` parse thử Mermaid, còn `npm run content` thì không** (README hiện ghi rõ build không kiểm cú pháp Mermaid; spec D2 mục 9 nói không đổi pipeline build). Mermaid trong Node cần `window` lúc import vì DOMPurify; thiếu DOM thì nhãn có ngoặc kép như `A["x(y)"]` bị báo lỗi giả `DOMPurify.addHook is not a function` (đã thử). Vì vậy `kiem-mermaid.ts` dựng `jsdom` trước khi `import('mermaid')`. jsdom 31 không kèm type nên thêm `scripts/content/jsdom.d.ts` khai báo đúng phần dùng tới. Parse không phải vẽ: E2E `e2e:noi-dung` ở bước gộp lô vẫn là kiểm tra cuối.
- **`kiem-cau` thêm 3 tên quy tắc** ngoài bảng ở README: `mermaid` (sơ đồ không parse được), `tu-vung-nhap` (file thuật ngữ nháp sai schema, hoặc trùng khóa với `tu-vung.yaml` mà khác nội dung), `kiem-cau` (file câu không nằm ở `content/cau-hoi/<mang>/<id>.md` hoặc không tồn tại). Nó cũng kiểm `id-trung` với mọi file câu khác.
- **Thêm lệnh `npm run d2`** (`scripts/d2/`), ngoài 5 mục của spec mục 9: `trang-thai` (đổi `trang-thai` trong bản đồ mà giữ comment), `lien-quan` (thêm `lien-quan` hai chiều cho các cặp đã viết, spec mục 5), `quet-nfc` (spec mục 8 bước 4). Lý do: ba việc này lặp lại mỗi lô; viết thành script inline dài trong shell vừa dễ sai, vừa có dấu `\` dễ bị shell nuốt (đã gặp khi chạy thử). Có test.
- **Bước 0 chạy tuần tự** (tìm `react` → kiểm link `react` → tìm `js-runtime` → kiểm link `js-runtime`), không song song. Lý do: mỗi agent phải chạy `npm run content`, lệnh này đọc **mọi** bản đồ; agent kia đang ghi dở file của nó sẽ làm lệnh báo lỗi không phải của mình. Bốn lượt agent, đúng ước tính ở spec mục 10.
- **Kịch bản lô coi bài nộp chưa qua `kiem-cau` hoặc repro là một vòng trượt** và không gọi hai vai kiểm cho vòng đó (đỡ tốn hai lượt agent cho bài chắc chắn trượt). Kịch bản tự tính lại kết luận đạt/trượt từ dữ liệu của hai vai kiểm, không tin trường `ketLuan`.
- **Ngoài `kiem-<id>.json` và `cham-<id>.json` (spec mục 6–7), vai viết ghi thêm `content/.nhap/viet-<id>.md`**: lý do và trích dẫn nguồn của người viết. Hai vai kiểm bị cấm đọc file này (đây là "lý do của người viết" ở bảng spec mục 3).
- **Thêm `lien-quan` hai chiều vào câu cũ làm đổi `maBam` của câu cũ**, nên app sẽ hiện nhãn "đã cập nhật" cho người đã ôn câu đó (`QuestionPage.tsx` so `maBamDaOn` với `maBam`). Chấp nhận được vì câu thật sự có thêm liên kết; ghi vào bảng trình duyệt lô để người dùng biết.

**API Workflow.** Kịch bản viết theo tài liệu `workflow-authoring` của Claude Code (đã nạp khi viết kế hoạch): bắt đầu bằng `export const meta = {…}` là literal thuần; thân kịch bản có `agent(prompt, { label, phase, schema, model, agentType })`, `parallel(thunks)` (rào chắn, thunk lỗi thành `null`), `pipeline`, `phase`, `log`, `args`; là JavaScript thuần, **không** đọc file, **không** dùng `Date.now()`/`Math.random()`/`new Date()`; agent có `schema` trả object đã kiểm. Gọi bằng `Workflow({ scriptPath, args })`, chạy tiếp bằng `Workflow({ scriptPath, resumeFromRunId })`. **Cần kiểm lại khi chạy lô đầu:** (1) `model: 'opus'` được chấp nhận đúng dạng chuỗi này; (2) agent `agentType: 'general-purpose'` có WebFetch và Bash; (3) `scriptPath` chạy được file nằm trong repo (không phải file Workflow tự lưu). Nếu một điểm không đúng, sửa hằng số đầu kịch bản (`MODEL`, `AGENT_TYPE`) và chạy lại test Task 6.

**Đã chạy thử khi viết kế hoạch (2026-12-01, Windows 11, Node 22.15.1).** Toàn bộ code của Task 1–7 được đặt trong một bản clone ở thư mục nháp (`node_modules` chép từ repo; dùng junction thì Vitest nạp hai bản và lỗi `Cannot read properties of undefined (reading 'config')`). Working tree của repo không bị sửa.

- `npx vitest run`: **451 test pass trong 60 file** (trước khi làm: 372 test trong 55 file; project `node`: 124 → 203). `npx tsc --noEmit` không lỗi.
- `npm run content` trên nội dung thật (chưa có bản đồ): `✓ Nội dung hợp lệ: 3 câu hỏi, 19 thuật ngữ, 14 mảng → generated/data/`. Thêm một bản đồ thử có `lien-quan` trỏ tới id không có: `ban-do/react.yaml:1 [ban-do] lien-quan trỏ tới "react-02" nhưng không có trong bản đồ hay câu đã có`, mã thoát 1.
- `npm run kiem-cau -- content/cau-hoi/hieu-nang/perf-03.md` (và `ai-01`, `be-01`): `✓ Câu hợp lệ…`, mỗi lần khoảng 3 giây (phần lớn là nạp mermaid). Mọi sơ đồ của ba câu đều parse được.
- `npm run gop-tu-vung` với một file nháp thử: thêm nhóm `# --- js-01 ---` ở cuối `tu-vung.yaml`, xóa file nháp; `content/.nhap/` không hiện trong `git status`.
- `npm run d2 -- quet-nfc` trên `content/`: `✓ 10 file: NFC, không có ký tự vô hình`.

---

## Cấu trúc file

```
.gitignore                         (sửa) thêm content/.nhap/
package.json                       (sửa) thêm script kiem-cau, gop-tu-vung, d2
README.md                          (sửa) bản đồ, kiem-cau, gop-tu-vung trong phần viết câu mới (VI + EN)
scripts/
  content/
    schemas.ts                     (sửa) DauVetSchema, TrangThaiBanDoSchema, BanDoEntrySchema
    ban-do.ts                      loadBanDo (đọc + schema + mảng từ tên file), kiemBanDo (id, câu đã có, lien-quan)
    ban-do.test.ts
    fixtures/ban-do/hieu-nang.yaml fixture bản đồ hợp lệ, test làm hỏng bằng .replace()
    build.ts                       (sửa) listQuestionFiles, cauDaCoTu, gọi kiểm bản đồ, BuildResult.soMucBanDo
    build.test.ts                  (sửa) +2 test: bản đồ hợp lệ không vào JSON; bản đồ sai thì dừng
    cli.ts                         (sửa) in số mục bản đồ
    tu-vung-nhap.ts                docTuVungNhap (đọc file thuật ngữ nháp, giữ nút YAML), truongKhac
    kiem-mermaid.ts                mermaidBlocks, kiemMermaid (jsdom + mermaid.parse)
    jsdom.d.ts                     khai báo type tối thiểu cho jsdom
    kiem-cau.ts                    kiemCau: 8 quy tắc cho một câu + thuật ngữ nháp + id bản đồ + Mermaid
    kiem-cau-args.ts               parseKiemCauArgs
    kiem-cau-cli.ts                npm run kiem-cau
    kiem-cau.test.ts
    gop-tu-vung.ts                 gopTuVungText (thuần), gopTuVung (đọc ghi đĩa)
    gop-tu-vung-cli.ts             npm run gop-tu-vung
    gop-tu-vung.test.ts
  d2/
    cong-cu.ts                     doiTrangThai, lienQuanHaiChieu, quetNfc
    cli.ts                         npm run d2 -- trang-thai | lien-quan | quet-nfc
    cong-cu.test.ts
    prompts.test.ts                biến của 4 prompt, schema, kịch bản lô chạy với agent giả
docs/superpowers/d2/
  prompt-tim.md                    vai Tìm câu hỏi (bước 0)
  prompt-viet.md                   vai Viết
  prompt-kiem.md                   vai Kiểm sự thật
  prompt-nha-tuyen-dung.md         vai Nhà tuyển dụng
  schema-viet.json                 đầu ra có cấu trúc của vai viết (kịch bản dùng để quyết vòng)
  schema-kiem.json                 content/.nhap/kiem-<id>.json
  schema-cham.json                 content/.nhap/cham-<id>.json
  lo.workflow.js                   kịch bản Workflow cho một lô
content/                           (bước 0 và các lô, không phải Task code)
  ban-do/react.yaml, ban-do/js-runtime.yaml
  .nhap/                           (gitignore) tu-vung-<id>.yaml, viet-<id>.md, kiem-<id>.json, cham-<id>.json
```

**Số test sau từng task** (`npx vitest run`, cả hai project):

| Sau task | Test | File test | Project `node` |
|---|---|---|---|
| Trước khi làm | 372 | 55 | 124 |
| 1. Schema bản đồ | 389 | 56 | 141 |
| 2. Bản đồ trong `npm run content` | 391 | 56 | 143 |
| 3. `npm run kiem-cau` | 408 | 57 | 160 |
| 4. `npm run gop-tu-vung` | 421 | 58 | 173 |
| 5. `npm run d2` | 427 | 59 | 179 |
| 6. Prompt, schema, kịch bản lô | 451 | 60 | 203 |
| 7. README | 451 | 60 | 203 |

---

# Phần A — Code

### Task 1: Schema và kiểm tra bản đồ chủ đề (`scripts/content/ban-do.ts`)

Spec D2 mục 4. Mỗi file `content/ban-do/<mang>.yaml` là một danh sách mục. `mang` suy từ tên file và phải có trong `mang.yaml`. Task này làm hai hàm thuần, chưa gắn vào build: `loadBanDo` đọc và kiểm schema từng mục, kèm số dòng; `kiemBanDo` kiểm quan hệ (id trùng, id ↔ câu đã có, `lien-quan`).

**Files:**
- Modify: `scripts/content/schemas.ts`
- Create: `scripts/content/fixtures/ban-do/hieu-nang.yaml`, `scripts/content/ban-do.test.ts`, `scripts/content/ban-do.ts`

- [ ] **Step 1: Kiểm nhánh**

Run: `git branch --show-current && git status --short`
Expected: `d2-quy-trinh`, working tree sạch (chỉ có file kế hoạch này đã commit).

- [ ] **Step 2: Thêm schema vào cuối `scripts/content/schemas.ts`**

Nối nguyên khối sau vào cuối file (sau hàm `formatIssues`):

```ts

const IdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'id chỉ gồm chữ thường, số và dấu gạch ngang');

/** Một dấu vết chứng minh chủ đề có thật ở tầm senior (spec D2 mục 4). */
export const DauVetSchema = z
  .object({
    loai: z.enum(['nguon', 'chua-kiem']),
    url: z.string().optional(),
    'ghi-chu': z.string().min(1, 'dau-vet cần ghi-chu: nguồn nói gì, hoặc vì sao chưa kiểm được'),
  })
  .strict()
  .superRefine((d, c) => {
    if (d.loai === 'nguon' && d.url === undefined) {
      c.addIssue({ code: 'custom', message: 'dau-vet loại nguon phải có url' });
    }
    if (d.url !== undefined && !d.url.startsWith('https://')) {
      c.addIssue({ code: 'custom', message: 'url của dau-vet phải bắt đầu bằng https://' });
    }
  });

export const TrangThaiBanDoSchema = z.enum(['cho-viet', 'dang-viet', 'xong', 'bo']);

/** Một mục trong content/ban-do/<mang>.yaml (spec D2 mục 4). */
export const BanDoEntrySchema = z
  .object({
    id: IdSchema,
    tang: TangSchema,
    nhom: IdSchema,
    'tinh-huong': z.string().min(1),
    'vi-sao-senior': z.string().min(1),
    'dau-vet': z.array(DauVetSchema).min(1, 'cần ít nhất một dau-vet'),
    'lien-quan': z.array(z.string()).default([]),
    'trang-thai': TrangThaiBanDoSchema,
  })
  .strict();
export type BanDoEntry = z.infer<typeof BanDoEntrySchema>;
```

- [ ] **Step 3: Tạo fixture `scripts/content/fixtures/ban-do/hieu-nang.yaml`**

Mục `mau-01` ở dòng 2 (đã viết, `xong`), mục `mau-02` ở dòng 13 (chưa viết). Test dựa vào hai số dòng này.

```yaml
# Fixture bản đồ hợp lệ cho ban-do.test.ts. Test làm hỏng nó bằng .replace().
- id: mau-01
  tang: sau
  nhom: tuong-tac
  tinh-huong: "Gõ vào ô tìm kiếm thấy khựng."
  vi-sao-senior: "Phải đọc được trace và chọn đúng cách sửa."
  dau-vet:
    - loai: nguon
      url: https://web.dev/articles/inp
      ghi-chu: "web.dev mô tả INP và cách tối ưu"
  lien-quan: [mau-02]
  trang-thai: xong
- id: mau-02
  tang: sau
  nhom: tai-trang
  tinh-huong: "Trang đầu tải chậm trên mạng di động."
  vi-sao-senior: "Phải biết đo LCP ngoài thực tế, không chỉ Lighthouse."
  dau-vet:
    - loai: chua-kiem
      ghi-chu: "Chưa tìm được đề phỏng vấn công khai, giữ vì là lỗi hay gặp"
  lien-quan: [mau-01]
  trang-thai: cho-viet
```

- [ ] **Step 4: Viết test trước, file `scripts/content/ban-do.test.ts`**

Mỗi quy tắc có một test sai, fixture gốc là test đúng.

```ts
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kiemBanDo, loadBanDo, type CauDaCo } from './ban-do';
import { formatError } from './build';
import type { Area } from './schemas';

const AREAS: Area[] = [
  { id: 'hieu-nang', vi: 'Hiệu năng', en: 'Performance', nhom: 'loi-frontend', tang: 'sau', 'thu-tu': 5 },
  { id: 'react', vi: 'React', en: 'React', nhom: 'loi-frontend', tang: 'sau', 'thu-tu': 4 },
];
/** mau-01 đã viết (mục của nó là xong), mau-02 chưa viết. */
const CAU: CauDaCo = new Map([['mau-01', { mang: 'hieu-nang', file: 'cau-hoi/hieu-nang/mau-01.md' }]]);

/** Nội dung fixture hợp lệ (LF). Test làm hỏng nó bằng .replace(). */
function banDoHopLe(): string {
  return readFileSync(new URL('./fixtures/ban-do/hieu-nang.yaml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
}

function dir(files: Record<string, string>): string {
  const d = mkdtempSync(join(tmpdir(), 'ban-do-'));
  mkdirSync(join(d, 'ban-do'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(d, 'ban-do', name), text);
  return d;
}

/** Đọc + kiểm, trả lỗi dạng chuỗi file:dòng [quy-tắc] lý do. */
function run(files: Record<string, string>, cau: CauDaCo = CAU): string[] {
  const banDo = loadBanDo(dir(files), AREAS);
  return [...banDo.errors, ...kiemBanDo(banDo, cau)].map(formatError);
}

const MUC_REACT =
  '- id: mau-02\n  tang: sau\n  nhom: hooks\n  tinh-huong: "x"\n  vi-sao-senior: "y"\n' +
  '  dau-vet:\n    - loai: chua-kiem\n      ghi-chu: "z"\n  trang-thai: cho-viet\n';

describe('loadBanDo', () => {
  it('fixture hợp lệ: 2 mục, mang suy từ tên file, có số dòng', () => {
    const { muc, ids, errors } = loadBanDo(dir({ 'hieu-nang.yaml': banDoHopLe() }), AREAS);
    expect(errors).toEqual([]);
    expect(ids).toEqual(new Set(['mau-01', 'mau-02']));
    expect(muc.map((m) => [m.id, m.mang, m.file, m.line])).toEqual([
      ['mau-01', 'hieu-nang', 'ban-do/hieu-nang.yaml', 2],
      ['mau-02', 'hieu-nang', 'ban-do/hieu-nang.yaml', 13],
    ]);
    expect(run({ 'hieu-nang.yaml': banDoHopLe() })).toEqual([]);
  });

  it('không có thư mục ban-do/ thì không có mục và không lỗi', () => {
    expect(loadBanDo(mkdtempSync(join(tmpdir(), 'ban-do-')), AREAS)).toEqual({ muc: [], ids: new Set(), errors: [] });
  });

  it('tên file không phải mảng trong mang.yaml', () => {
    expect(run({ 'khong-co.yaml': '[]\n' })).toEqual([
      'ban-do/khong-co.yaml:1 [ban-do] mang "khong-co" (suy từ tên file) không có trong mang.yaml',
    ]);
  });

  it('YAML sai cú pháp: báo dòng', () => {
    expect(run({ 'react.yaml': '- id: a\n  tang: [sau\n' })[0]).toMatch(
      /^ban-do\/react\.yaml:\d+ \[ban-do\] YAML không hợp lệ: /,
    );
  });

  it('không phải danh sách', () => {
    expect(run({ 'react.yaml': 'id: a\n' })).toEqual(['ban-do/react.yaml:1 [ban-do] Bản đồ phải là một danh sách mục']);
  });

  it('trường lạ bị từ chối (strict)', () => {
    const errors = run({
      'hieu-nang.yaml': banDoHopLe().replace('  tang: sau\n  nhom: tai-trang', '  tang: sau\n  diem: 3\n  nhom: tai-trang'),
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^ban-do\/hieu-nang\.yaml:13 \[ban-do\] Mục thứ 2: /);
    expect(errors[0]).toContain('diem');
  });

  it('tang và trang-thai sai giá trị', () => {
    const errors = run({
      'hieu-nang.yaml': banDoHopLe()
        .replace('trang-thai: cho-viet', 'trang-thai: chua-lam')
        .replace('  tang: sau\n  nhom: tai-trang', '  tang: rat-sau\n  nhom: tai-trang'),
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('tang:');
    expect(errors[0]).toContain('trang-thai:');
  });

  it('id sai định dạng', () => {
    const errors = run({ 'hieu-nang.yaml': banDoHopLe().replace('- id: mau-02', '- id: Mau_02').replace('[mau-02]', '[]') });
    expect(errors).toEqual([
      'ban-do/hieu-nang.yaml:13 [ban-do] Mục thứ 2: id: id chỉ gồm chữ thường, số và dấu gạch ngang',
    ]);
  });

  it('dau-vet rỗng hoặc thiếu', () => {
    const khoi = /  dau-vet:\n    - loai: chua-kiem\n      ghi-chu: "[^"]*"\n/;
    expect(run({ 'hieu-nang.yaml': banDoHopLe().replace(khoi, '  dau-vet: []\n') })).toEqual([
      'ban-do/hieu-nang.yaml:13 [ban-do] Mục thứ 2: dau-vet: cần ít nhất một dau-vet',
    ]);
    expect(run({ 'hieu-nang.yaml': banDoHopLe().replace(khoi, '') })[0]).toMatch(
      /^ban-do\/hieu-nang\.yaml:13 \[ban-do\] Mục thứ 2: dau-vet: /,
    );
  });

  it('dau-vet nguon thiếu url, url không phải https, thiếu ghi-chu', () => {
    const thieuUrl = banDoHopLe().replace('      url: https://web.dev/articles/inp\n', '');
    expect(run({ 'hieu-nang.yaml': thieuUrl })).toEqual([
      'ban-do/hieu-nang.yaml:2 [ban-do] Mục thứ 1: dau-vet.0: dau-vet loại nguon phải có url',
    ]);
    const http = banDoHopLe().replace('url: https://web.dev', 'url: http://web.dev');
    expect(run({ 'hieu-nang.yaml': http })).toEqual([
      'ban-do/hieu-nang.yaml:2 [ban-do] Mục thứ 1: dau-vet.0: url của dau-vet phải bắt đầu bằng https://',
    ]);
    const khongGhiChu = banDoHopLe().replace('      ghi-chu: "web.dev mô tả INP và cách tối ưu"\n', '');
    expect(run({ 'hieu-nang.yaml': khongGhiChu })[0]).toMatch(
      /^ban-do\/hieu-nang\.yaml:2 \[ban-do\] Mục thứ 1: dau-vet\.0\.ghi-chu: /,
    );
  });
});

describe('kiemBanDo', () => {
  it('id trùng trong cùng một bản đồ', () => {
    const text = banDoHopLe()
      .replace('- id: mau-02', '- id: mau-01')
      .replace('lien-quan: [mau-02]', 'lien-quan: []')
      .replace('lien-quan: [mau-01]', 'lien-quan: []')
      .replace('trang-thai: cho-viet', 'trang-thai: xong');
    expect(run({ 'hieu-nang.yaml': text })).toEqual([
      'ban-do/hieu-nang.yaml:13 [ban-do] id "mau-01" đã dùng ở ban-do/hieu-nang.yaml:2',
    ]);
  });

  it('id trùng giữa hai bản đồ', () => {
    expect(run({ 'hieu-nang.yaml': banDoHopLe(), 'react.yaml': MUC_REACT })).toEqual([
      'ban-do/react.yaml:1 [ban-do] id "mau-02" đã dùng ở ban-do/hieu-nang.yaml:13',
    ]);
  });

  it('id trùng câu đã có ở mảng khác', () => {
    const cau: CauDaCo = new Map([...CAU, ['mau-02', { mang: 'backend', file: 'cau-hoi/backend/mau-02.md' }]]);
    expect(run({ 'hieu-nang.yaml': banDoHopLe() }, cau)).toEqual([
      'ban-do/hieu-nang.yaml:13 [ban-do] id "mau-02" trùng câu đã có cau-hoi/backend/mau-02.md thuộc mảng backend; đặt id khác',
    ]);
  });

  it('câu đã có thì mục phải là xong', () => {
    const text = banDoHopLe().replace('trang-thai: xong', 'trang-thai: dang-viet');
    expect(run({ 'hieu-nang.yaml': text })).toEqual([
      'ban-do/hieu-nang.yaml:2 [ban-do] đã có câu cau-hoi/hieu-nang/mau-01.md nên trang-thai phải là xong (đang là dang-viet)',
    ]);
  });

  it('mục xong thì câu phải tồn tại', () => {
    expect(run({ 'hieu-nang.yaml': banDoHopLe() }, new Map())).toEqual([
      'ban-do/hieu-nang.yaml:2 [ban-do] trang-thai là xong nhưng chưa có cau-hoi/hieu-nang/mau-01.md',
    ]);
  });

  it('lien-quan trỏ tới câu đã có (không nằm trong bản đồ) là hợp lệ', () => {
    const cau: CauDaCo = new Map([...CAU, ['perf-03', { mang: 'hieu-nang', file: 'cau-hoi/hieu-nang/perf-03.md' }]]);
    const text = banDoHopLe().replace('lien-quan: [mau-01]', 'lien-quan: [mau-01, perf-03]');
    expect(run({ 'hieu-nang.yaml': text }, cau)).toEqual([]);
  });

  it('lien-quan trỏ tới id không có ở đâu, hoặc về chính mục', () => {
    const text = banDoHopLe().replace('lien-quan: [mau-01]', 'lien-quan: [mau-02, react-99]');
    expect(run({ 'hieu-nang.yaml': text })).toEqual([
      'ban-do/hieu-nang.yaml:13 [ban-do] lien-quan không được trỏ về chính mục này',
      'ban-do/hieu-nang.yaml:13 [ban-do] lien-quan trỏ tới "react-99" nhưng không có trong bản đồ hay câu đã có',
    ]);
  });
});
```

- [ ] **Step 5: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/ban-do.test.ts`
Expected: FAIL với `Failed to resolve import "./ban-do" from "scripts/content/ban-do.test.ts"` (file chưa có).

- [ ] **Step 6: Tạo `scripts/content/ban-do.ts`**

```ts
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSeq, LineCounter, parseDocument } from 'yaml';
import { BanDoEntrySchema, formatIssues, type Area, type BanDoEntry } from './schemas';
import type { ValidationError } from './types';

const RULE = 'ban-do';

export interface BanDoMuc extends BanDoEntry {
  /** Suy từ tên file: ban-do/<mang>.yaml. */
  mang: string;
  /** Đường dẫn tương đối so với content/, dạng posix. */
  file: string;
  /** Dòng của mục (dấu `-`) trong file. */
  line: number;
}

/** Câu hỏi đã có: id → mảng và file. */
export type CauDaCo = Map<string, { mang: string; file: string }>;

export interface BanDo {
  /** Các mục qua schema. */
  muc: BanDoMuc[];
  /** id của mọi mục, kể cả mục sai schema, để lỗi của một mục không kéo theo lỗi lien-quan ở mục khác. */
  ids: Set<string>;
  errors: ValidationError[];
}

/**
 * Đọc mọi content/ban-do/*.yaml, kiểm schema từng mục và kiểm mảng (tên file) có trong mang.yaml.
 * Không có thư mục ban-do/ thì không có mục nào và không có lỗi.
 */
export function loadBanDo(contentDir: string, areas: Area[]): BanDo {
  const muc: BanDoMuc[] = [];
  const ids = new Set<string>();
  const errors: ValidationError[] = [];
  const dir = join(contentDir, 'ban-do');
  if (!existsSync(dir)) return { muc, ids, errors };

  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.yaml'))
    .sort();
  for (const name of files) {
    const file = `ban-do/${name}`;
    const mang = name.slice(0, -'.yaml'.length);
    if (!areas.some((a) => a.id === mang)) {
      errors.push({ file, line: 1, rule: RULE, message: `mang "${mang}" (suy từ tên file) không có trong mang.yaml` });
    }

    const lc = new LineCounter();
    const doc = parseDocument(readFileSync(join(dir, name), 'utf8').replace(/\r\n/g, '\n'), { lineCounter: lc });
    if (doc.errors.length) {
      const e = doc.errors[0];
      errors.push({ file, line: e.linePos?.[0].line, rule: RULE, message: `YAML không hợp lệ: ${e.message.split('\n')[0]}` });
      continue;
    }
    if (!isSeq(doc.contents)) {
      errors.push({ file, line: 1, rule: RULE, message: 'Bản đồ phải là một danh sách mục' });
      continue;
    }
    const data = doc.toJS() as unknown[];
    for (const x of data) {
      const id = (x as { id?: unknown } | null)?.id;
      if (typeof id === 'string') ids.add(id);
    }
    doc.contents.items.forEach((node, i) => {
      const offset = (node as { range?: [number, number, number] }).range?.[0] ?? 0;
      const line = lc.linePos(offset).line;
      const r = BanDoEntrySchema.safeParse(data[i]);
      if (!r.success) {
        errors.push({ file, line, rule: RULE, message: `Mục thứ ${i + 1}: ${formatIssues(r.error)}` });
      } else {
        muc.push({ ...r.data, mang, file, line });
      }
    });
  }
  return { muc, ids, errors };
}

/**
 * Kiểm quan hệ giữa các mục và với câu đã có:
 * - id duy nhất trong và giữa các bản đồ;
 * - id trùng câu đã có chỉ khi câu đó được viết từ chính mục này: cùng mảng và trang-thai là xong;
 * - trang-thai xong thì câu phải tồn tại;
 * - lien-quan trỏ tới id trong bản đồ hoặc câu đã có, không trỏ về chính mục.
 */
export function kiemBanDo({ muc, ids }: Pick<BanDo, 'muc' | 'ids'>, cauDaCo: CauDaCo): ValidationError[] {
  const errors: ValidationError[] = [];
  const err = (m: BanDoMuc, message: string) => errors.push({ file: m.file, line: m.line, rule: RULE, message });

  const seen = new Map<string, BanDoMuc>();
  for (const m of muc) {
    const prev = seen.get(m.id);
    if (prev) err(m, `id "${m.id}" đã dùng ở ${prev.file}:${prev.line}`);
    else seen.set(m.id, m);
  }

  for (const m of muc) {
    const cau = cauDaCo.get(m.id);
    if (cau && cau.mang !== m.mang) {
      err(m, `id "${m.id}" trùng câu đã có ${cau.file} thuộc mảng ${cau.mang}; đặt id khác`);
    } else if (cau && m['trang-thai'] !== 'xong') {
      err(m, `đã có câu ${cau.file} nên trang-thai phải là xong (đang là ${m['trang-thai']})`);
    } else if (!cau && m['trang-thai'] === 'xong') {
      err(m, `trang-thai là xong nhưng chưa có cau-hoi/${m.mang}/${m.id}.md`);
    }

    for (const x of m['lien-quan']) {
      if (x === m.id) err(m, 'lien-quan không được trỏ về chính mục này');
      else if (!ids.has(x) && !cauDaCo.has(x)) err(m, `lien-quan trỏ tới "${x}" nhưng không có trong bản đồ hay câu đã có`);
    }
  }
  return errors;
}
```

- [ ] **Step 7: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/content/ban-do.test.ts && npm run typecheck`
Expected: `ban-do.test.ts` có 17 test pass; typecheck không lỗi.

- [ ] **Step 8: Commit**

```bash
git add scripts/content/schemas.ts scripts/content/ban-do.ts scripts/content/ban-do.test.ts scripts/content/fixtures/ban-do
```
```bash
git commit -m "$(cat <<'EOF'
nội dung: schema và kiểm tra bản đồ chủ đề content/ban-do/<mang>.yaml

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: Kiểm bản đồ trong `npm run content`

Spec D2 mục 4 và mục 9.1: kiểm bản đồ chạy cùng `npm run content`, lỗi là dừng, báo `file:dòng` như các quy tắc khác. Bản đồ không đi vào JSON của app. Task này cũng tách hai hàm nhỏ khỏi `buildContent` để Task 3 và Task 5 dùng lại: `listQuestionFiles` (liệt kê file câu) và `cauDaCoTu` (id → mảng, file).

**Files:**
- Modify: `scripts/content/build.test.ts`, `scripts/content/build.ts`, `scripts/content/cli.ts`

- [ ] **Step 1: Viết test trước: thêm hai test vào cuối `describe('buildContent', …)` trong `scripts/content/build.test.ts`**

Chèn ngay trước dòng `});` cuối file (các import `existsSync`, `mkdirSync`, `readFileSync`, `writeFileSync`, `join` đã có sẵn ở đầu file):

```ts

  it('bản đồ hợp lệ: build qua, đếm số mục, JSON của app không chứa bản đồ', () => {
    const dir = contentDir(md);
    mkdirSync(join(dir, 'ban-do'));
    writeFileSync(
      join(dir, 'ban-do', 'hieu-nang.yaml'),
      readFileSync(new URL('./fixtures/ban-do/hieu-nang.yaml', import.meta.url), 'utf8').replace('lien-quan: [mau-02]', 'lien-quan: []'),
    );
    const out = join(dir, 'out');
    const result = buildContent(dir, out);
    expect(result.errors).toEqual([]);
    expect(result.soMucBanDo).toBe(2);
    const files = ['areas.json', 'questions.json', 'glossary.json', 'search-index.json'];
    for (const f of files) {
      const text = readFileSync(join(out, f), 'utf8');
      expect(text).not.toContain('mau-02');
      expect(text).not.toContain('Trang đầu tải chậm');
    }
  });

  it('bản đồ sai thì build dừng, lỗi có file:dòng', () => {
    const dir = contentDir(md);
    mkdirSync(join(dir, 'ban-do'));
    writeFileSync(
      join(dir, 'ban-do', 'hieu-nang.yaml'),
      readFileSync(new URL('./fixtures/ban-do/hieu-nang.yaml', import.meta.url), 'utf8').replace('trang-thai: xong', 'trang-thai: cho-viet'),
    );
    const out = join(dir, 'out');
    const result = buildContent(dir, out);
    expect(result.ok).toBe(false);
    expect(existsSync(out)).toBe(false);
    expect(result.errors.map(formatError)).toEqual([
      'ban-do/hieu-nang.yaml:2 [ban-do] đã có câu cau-hoi/hieu-nang/mau-01.md nên trang-thai phải là xong (đang là cho-viet)',
    ]);
  });
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/build.test.ts`
Expected: 2 test FAIL, 3 test cũ pass:
- `bản đồ hợp lệ…`: `expected undefined to be 2` (build chưa đếm mục bản đồ).
- `bản đồ sai…`: `expected true to be false` (build chưa đọc bản đồ).

- [ ] **Step 3: Thay toàn bộ `scripts/content/build.ts`**

```ts
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { kiemBanDo, loadBanDo, type CauDaCo } from './ban-do';
import { loadCatalog } from './catalog';
import { generate, type ContentBundle } from './generate';
import { parseQuestion } from './parse-question';
import type { ParsedQuestion, RuleContext, ValidationError } from './types';
import { validateQuestions } from './validate';

export interface BuildResult {
  ok: boolean;
  errors: ValidationError[];
  bundle?: ContentBundle;
  /** Số mục trong content/ban-do/*.yaml. Bản đồ chỉ được kiểm, không đi vào JSON của app. */
  soMucBanDo: number;
}

export function formatError(e: ValidationError): string {
  return `${e.file}${e.line ? `:${e.line}` : ''} [${e.rule}] ${e.message}`;
}

/** Mọi file câu hỏi dạng `cau-hoi/<mang>/<id>.md` (posix, tương đối so với content/), đã sắp xếp. */
export function listQuestionFiles(contentDir: string): string[] {
  const qDir = join(contentDir, 'cau-hoi');
  if (!existsSync(qDir)) return [];
  return (readdirSync(qDir, { recursive: true }) as string[])
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => `cau-hoi/${f}`);
}

/** id → mảng và file của các câu đã parse. Bỏ câu có id/mang không phải chuỗi; id trùng thì giữ câu đầu. */
export function cauDaCoTu(questions: ParsedQuestion[]): CauDaCo {
  const out: CauDaCo = new Map();
  for (const q of questions) {
    const { id, mang } = q.frontmatter;
    if (typeof id === 'string' && typeof mang === 'string' && !out.has(id)) out.set(id, { mang, file: q.file });
  }
  return out;
}

/** Đọc + kiểm tra content/; nếu hợp lệ và có outDir thì ghi JSON vào outDir. */
export function buildContent(contentDir: string, outDir?: string): BuildResult {
  const { areas, glossary, errors } = loadCatalog(contentDir);

  const questions: ParsedQuestion[] = [];
  for (const f of listQuestionFiles(contentDir)) {
    const { question, errors: parseErrors } = parseQuestion(f, readFileSync(join(contentDir, f), 'utf8'));
    errors.push(...parseErrors);
    if (parseErrors.length === 0) questions.push(question);
  }

  const banDo = loadBanDo(contentDir, areas);
  errors.push(...banDo.errors, ...kiemBanDo(banDo, cauDaCoTu(questions)));
  const soMucBanDo = banDo.ids.size;

  const ctx: RuleContext = {
    contentDir,
    areas,
    glossary,
    allIds: new Set(questions.map((q) => q.frontmatter.id).filter((x): x is string => typeof x === 'string')),
  };
  errors.push(...validateQuestions(questions, ctx));
  if (errors.length) return { ok: false, errors, soMucBanDo };

  const bundle = generate(questions, ctx);
  if (outDir) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'areas.json'), JSON.stringify(bundle.areas));
    writeFileSync(join(outDir, 'questions.json'), JSON.stringify(bundle.questions));
    writeFileSync(join(outDir, 'glossary.json'), JSON.stringify(bundle.glossary));
    writeFileSync(join(outDir, 'search-index.json'), bundle.searchIndex);
  }
  return { ok: true, errors: [], bundle, soMucBanDo };
}
```

- [ ] **Step 4: In số mục bản đồ trong `scripts/content/cli.ts`**

Thay khối:

```ts
  console.log(
    `✓ Nội dung hợp lệ: ${b.questions.length} câu hỏi, ${b.glossary.length} thuật ngữ, ${b.areas.length} mảng → ${out}/`,
  );
```

bằng:

```ts
  const banDo = result.soMucBanDo ? `, ${result.soMucBanDo} mục bản đồ (không đưa vào app)` : '';
  console.log(
    `✓ Nội dung hợp lệ: ${b.questions.length} câu hỏi, ${b.glossary.length} thuật ngữ, ${b.areas.length} mảng${banDo} → ${out}/`,
  );
```

- [ ] **Step 5: Chạy test, typecheck, lệnh thật, phải PASS**

Run: `npx vitest run scripts/content && npm run typecheck && npm run content && npm run content:fixture`
Expected:
- Mọi test trong `scripts/content` pass (`build.test.ts` có 5 test).
- Typecheck không lỗi.
- `npm run content` in `✓ Nội dung hợp lệ: 3 câu hỏi, 19 thuật ngữ, 14 mảng → generated/data/` (chưa có bản đồ nên không có phần "mục bản đồ").
- `npm run content:fixture` vẫn qua.

- [ ] **Step 6: Commit**

```bash
git add scripts/content/build.ts scripts/content/build.test.ts scripts/content/cli.ts
```
```bash
git commit -m "$(cat <<'EOF'
nội dung: npm run content kiểm bản đồ chủ đề, bản đồ không vào JSON của app

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: Lệnh kiểm một câu `npm run kiem-cau`

Spec D2 mục 5 và mục 9.4. Agent viết chạy lệnh này trước khi nộp, nhiều agent chạy song song, nên lệnh **chỉ đọc**. Lệnh chạy đủ các quy tắc của build (spec nền mục 5) cho một câu, với ba khác biệt: thuật ngữ trong file nháp coi như đã có trong `tu-vung.yaml`; `lien-quan` chấp nhận cả id có trong bản đồ; và parse thử mọi sơ đồ Mermaid. Có lỗi thì thoát mã 1.

**Files:**
- Create: `scripts/content/tu-vung-nhap.ts`, `scripts/content/kiem-mermaid.ts`, `scripts/content/jsdom.d.ts`, `scripts/content/kiem-cau.ts`, `scripts/content/kiem-cau-args.ts`, `scripts/content/kiem-cau-cli.ts`, `scripts/content/kiem-cau.test.ts`
- Modify: `package.json`

- [ ] **Step 1: Viết test trước, file `scripts/content/kiem-cau.test.ts`**

Test dựng thư mục content tạm: câu `mau-01` (fixture `hop-le.md`, có `lien-quan: [mau-02]`), `mau-02` chỉ có trong bản đồ. Các test có Mermaid đặt timeout 60 giây vì lần đầu nạp mermaid mất vài giây. Test CLI chạy `node --import tsx` để kiểm mã thoát.

```ts
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { formatError } from './build';
import { kiemCau } from './kiem-cau';
import { parseKiemCauArgs } from './kiem-cau-args';
import { validMd } from './test-helpers';

const MANG = '- { id: hieu-nang, vi: Hiệu năng, en: Performance, nhom: loi-frontend, tang: sau, thu-tu: 5 }\n';
const TU_VUNG = 'INP:\n  vi: Độ trễ tương tác\n  en: Interaction latency\n  phat-am: /aɪ ɛn ˈpiː/\n';
const BAN_DO = readFileSync(new URL('./fixtures/ban-do/hieu-nang.yaml', import.meta.url), 'utf8');
const NHAP_OK = 'Stale closure:\n  vi: Closure giữ giá trị cũ\n  en: A closure holding an old value\n  phat-am: /steɪl ˈkloʊʒər/\n';
const FILE = 'cau-hoi/hieu-nang/mau-01.md';
const MERMAID_TIMEOUT = 60_000;

/** Thư mục content tạm: câu mau-01 (lien-quan: [mau-02], mau-02 chỉ có trong bản đồ), thêm file tùy ý. */
function content(md: string = validMd(), extra: Record<string, string> = { 'ban-do/hieu-nang.yaml': BAN_DO }): string {
  const dir = mkdtempSync(join(tmpdir(), 'kiem-cau-'));
  const files: Record<string, string> = { 'mang.yaml': MANG, 'tu-vung.yaml': TU_VUNG, [FILE]: md, ...extra };
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(join(dir, f, '..'), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  return dir;
}

async function run(dir: string, nhap: string[] = [], file = FILE): Promise<string[]> {
  return (await kiemCau({ contentDir: dir, file: join(dir, file), nhap: nhap.map((f) => join(dir, f)) })).map(formatError);
}

/** Mọi file trong thư mục (đường dẫn + mtime), để chứng minh lệnh không ghi gì. */
function snapshot(dir: string): string[] {
  return (readdirSync(dir, { recursive: true }) as string[]).map((f) => `${f}@${statSync(join(dir, f)).mtimeMs}`).sort();
}

describe('kiemCau', () => {
  it('câu hợp lệ, lien-quan trỏ tới id chỉ có trong bản đồ', { timeout: MERMAID_TIMEOUT }, async () => {
    expect(await run(content())).toEqual([]);
  });

  it('không có bản đồ thì lien-quan tới mau-02 là lỗi (như build)', { timeout: MERMAID_TIMEOUT }, async () => {
    expect(await run(content(validMd(), {}))).toEqual([
      'cau-hoi/hieu-nang/mau-01.md:1 [lien-quan] lien-quan trỏ tới "mau-02" nhưng không có câu nào mang id này',
    ]);
  });

  it('lien-quan tới câu đã viết là hợp lệ', { timeout: MERMAID_TIMEOUT }, async () => {
    const md2 = validMd().replace('id: mau-01', 'id: mau-02').replace('lien-quan: [mau-02]', 'lien-quan: []');
    expect(await run(content(validMd(), { 'cau-hoi/hieu-nang/mau-02.md': md2 }))).toEqual([]);
  });

  it('chạy các quy tắc của build: số liệu thiếu {eN}', { timeout: MERMAID_TIMEOUT }, async () => {
    expect(await run(content(validMd().replace('là 480ms {e1}.', 'là 480ms.')))).toContain(
      'cau-hoi/hieu-nang/mau-01.md:13 [so-lieu] Con số "480ms" cần nhãn bằng chứng {eN} trong cùng câu (đặt trước dấu chấm)',
    );
  });

  it('thuật ngữ chưa có: lỗi; có trong file nháp: qua', { timeout: MERMAID_TIMEOUT }, async () => {
    const md = validMd().replace('Bạn làm gì?', 'Bạn sửa [[Stale closure]] thế nào?');
    const dir = content(md, { 'ban-do/hieu-nang.yaml': BAN_DO, '.nhap/tu-vung-mau-01.yaml': NHAP_OK });
    expect(await run(dir)).toEqual([
      'cau-hoi/hieu-nang/mau-01.md:15 [thuat-ngu] Thuật ngữ [[Stale closure]] chưa có trong tu-vung.yaml',
    ]);
    expect(await run(dir, ['.nhap/tu-vung-mau-01.yaml'])).toEqual([]);
  });

  it('file nháp sai schema, hoặc trùng thuật ngữ có sẵn nhưng khác nội dung', { timeout: MERMAID_TIMEOUT }, async () => {
    const nhap = 'INP:\n  vi: Định nghĩa khác\n  en: Interaction latency\n  phat-am: /aɪ ɛn ˈpiː/\nX:\n  vi: x\n  en: x\n';
    const dir = content(validMd(), { 'ban-do/hieu-nang.yaml': BAN_DO, '.nhap/tu-vung-mau-01.yaml': nhap });
    const errors = await run(dir, ['.nhap/tu-vung-mau-01.yaml']);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatch(/^\.nhap\/tu-vung-mau-01\.yaml:5 \[tu-vung-nhap\] Thuật ngữ "X": phat-am: /);
    expect(errors[1]).toBe(
      '.nhap/tu-vung-mau-01.yaml:1 [tu-vung-nhap] Thuật ngữ "INP" đã có trong tu-vung.yaml với vi khác; dùng bản có sẵn (xóa khỏi file nháp) hoặc đặt tên khác',
    );
  });

  it('file nháp trùng y hệt thuật ngữ có sẵn thì không lỗi', { timeout: MERMAID_TIMEOUT }, async () => {
    const dir = content(validMd(), { 'ban-do/hieu-nang.yaml': BAN_DO, '.nhap/tu-vung-mau-01.yaml': TU_VUNG });
    expect(await run(dir, ['.nhap/tu-vung-mau-01.yaml'])).toEqual([]);
  });

  it('id trùng với một file câu khác', { timeout: MERMAID_TIMEOUT }, async () => {
    const dir = content(validMd(), { 'ban-do/hieu-nang.yaml': BAN_DO, 'cau-hoi/hieu-nang/khac.md': validMd() });
    expect(await run(dir)).toContain('cau-hoi/hieu-nang/mau-01.md:1 [id-trung] id "mau-01" đã dùng ở cau-hoi/hieu-nang/khac.md');
  });

  it('sơ đồ Mermaid sai cú pháp: báo dòng mở fence', { timeout: MERMAID_TIMEOUT }, async () => {
    const errors = await run(content(validMd().replace('  A --> B', '  A --> B(x(y')));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^cau-hoi\/hieu-nang\/mau-01\.md:17 \[mermaid\] Sơ đồ \(vi\) không parse được: Parse error on line 2/);
  });

  it('nhãn có ngoặc kép và ngoặc tròn parse được (cần DOM jsdom)', { timeout: MERMAID_TIMEOUT }, async () => {
    const md = validMd().replaceAll('  A --> B', '  A["useDeferredValue(query)"] --> B');
    expect(await run(content(md))).toEqual([]);
  });

  it('cú pháp khối sai thì dừng sau lỗi cu-phap', { timeout: MERMAID_TIMEOUT }, async () => {
    const errors = await run(content(validMd().replace(':::en', ':::fr')));
    expect(errors[0]).toBe('cau-hoi/hieu-nang/mau-01.md:33 [cu-phap] Nội dung nằm ngoài khối :::vi, :::en, :::bang-chung');
    expect(errors.every((e) => e.includes('[cu-phap]'))).toBe(true);
  });

  it('file ngoài cau-hoi/ hoặc không tồn tại', async () => {
    const dir = content();
    expect(await run(dir, [], 'tu-vung.yaml')).toEqual(['tu-vung.yaml [kiem-cau] File câu phải nằm ở content/cau-hoi/<mang>/<id>.md']);
    expect(await run(dir, [], 'cau-hoi/hieu-nang/khong-co.md')).toEqual([
      'cau-hoi/hieu-nang/khong-co.md [kiem-cau] Không tìm thấy file câu',
    ]);
  });

  it('không ghi file nào (kể cả generated/)', { timeout: MERMAID_TIMEOUT }, async () => {
    const dir = content(validMd().replace('là 480ms {e1}.', 'là 480ms.'));
    const truoc = snapshot(dir);
    await run(dir);
    expect(snapshot(dir)).toEqual(truoc);
  });
});

describe('parseKiemCauArgs', () => {
  const root = resolve('/repo');
  const cwd = resolve('/repo/sub');

  it('file câu và file nháp tính theo cwd, content mặc định là <root>/content', () => {
    expect(parseKiemCauArgs(['a.md', 'b.yaml', 'c.yaml'], cwd, root)).toEqual({
      contentDir: resolve(root, 'content'),
      file: resolve(cwd, 'a.md'),
      nhap: [resolve(cwd, 'b.yaml'), resolve(cwd, 'c.yaml')],
    });
  });

  it('--content tính theo cwd', () => {
    expect(parseKiemCauArgs(['--content', 'x', 'a.md'], cwd, root).contentDir).toBe(resolve(cwd, 'x'));
  });

  it('thiếu file câu, thiếu giá trị, tham số lạ', () => {
    expect(() => parseKiemCauArgs([], cwd, root)).toThrow('Thiếu file câu.');
    expect(() => parseKiemCauArgs(['--content'], cwd, root)).toThrow('Thiếu giá trị cho --content');
    expect(() => parseKiemCauArgs(['--x', 'a.md'], cwd, root)).toThrow('Tham số không hợp lệ: --x');
  });
});

describe('kiem-cau-cli', () => {
  const cli = fileURLToPath(new URL('./kiem-cau-cli.ts', import.meta.url));
  const chay = (dir: string) =>
    spawnSync(process.execPath, ['--import', 'tsx', cli, '--content', dir, join(dir, FILE)], {
      encoding: 'utf8',
      env: { ...process.env, INIT_CWD: dir },
    });

  it('hợp lệ thì thoát 0, có lỗi thì thoát 1 và in file:dòng', { timeout: MERMAID_TIMEOUT }, () => {
    const ok = chay(content());
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain('✓ Câu hợp lệ');

    const hong = chay(content(validMd().replace('là 480ms {e1}.', 'là 480ms.')));
    expect(hong.status).toBe(1);
    expect(hong.stderr).toContain('cau-hoi/hieu-nang/mau-01.md:13 [so-lieu]');
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/kiem-cau.test.ts`
Expected: FAIL với `Failed to resolve import "./kiem-cau" from "scripts/content/kiem-cau.test.ts"`.

- [ ] **Step 3: Tạo `scripts/content/tu-vung-nhap.ts`**

Đọc file thuật ngữ nháp, cùng schema với `tu-vung.yaml`, giữ lại nút YAML gốc (Task 4 dùng để gộp mà không đổi kiểu chuỗi).

```ts
import { isMap, isScalar, LineCounter, parseDocument, type Document, type Pair } from 'yaml';
import { formatIssues, GlossaryEntrySchema, type GlossaryEntry } from './schemas';
import type { ValidationError } from './types';

export const RULE_NHAP = 'tu-vung-nhap';

export interface MucNhap {
  term: string;
  entry: GlossaryEntry;
  line: number;
  /** Nút YAML gốc, để gộp mà giữ nguyên kiểu chuỗi (có ngoặc hay không) của người viết. */
  pair: Pair;
}

/**
 * Đọc một file thuật ngữ nháp (`content/.nhap/tu-vung-<id>.yaml`): bảng thuật ngữ → định nghĩa,
 * cùng schema với tu-vung.yaml. File rỗng là hợp lệ (không có thuật ngữ mới).
 * `file` chỉ dùng để ghi vào thông báo lỗi.
 */
export function docTuVungNhap(text: string, file: string): { muc: MucNhap[]; errors: ValidationError[]; doc: Document } {
  const lc = new LineCounter();
  const doc = parseDocument(text.replace(/\r\n/g, '\n'), { lineCounter: lc });
  const muc: MucNhap[] = [];
  const errors: ValidationError[] = [];
  const err = (line: number | undefined, message: string) => errors.push({ file, line, rule: RULE_NHAP, message });

  if (doc.errors.length) {
    for (const e of doc.errors) err(e.linePos?.[0].line, `YAML không hợp lệ: ${e.message.split('\n')[0]}`);
    return { muc, errors, doc };
  }
  if (doc.contents === null) return { muc, errors, doc };
  if (!isMap(doc.contents)) {
    err(1, 'File thuật ngữ nháp phải là bảng: thuật ngữ → định nghĩa');
    return { muc, errors, doc };
  }

  const js = doc.toJS() as Record<string, unknown>;
  for (const pair of doc.contents.items) {
    const offset = (pair.key as { range?: [number, number, number] } | null)?.range?.[0] ?? 0;
    const line = lc.linePos(offset).line;
    if (!isScalar(pair.key) || typeof pair.key.value !== 'string' || pair.key.value.trim() === '') {
      err(line, 'Tên thuật ngữ phải là chuỗi khác rỗng');
      continue;
    }
    const term = pair.key.value;
    const r = GlossaryEntrySchema.safeParse(js[term]);
    if (!r.success) err(line, `Thuật ngữ "${term}": ${formatIssues(r.error)}`);
    else muc.push({ term, entry: r.data, line, pair });
  }
  return { muc, errors, doc };
}

const FIELDS = ['day-du', 'vi', 'en', 'phat-am', 'vi-du'] as const;
export type TruongTuVung = (typeof FIELDS)[number];

/** Các trường khác nhau giữa hai định nghĩa (so sau khi chuẩn hóa NFC). Rỗng nghĩa là giống hệt. */
export function truongKhac(a: GlossaryEntry, b: GlossaryEntry): TruongTuVung[] {
  return FIELDS.filter((f) => (a[f] ?? '').normalize('NFC') !== (b[f] ?? '').normalize('NFC'));
}
```

- [ ] **Step 4: Tạo `scripts/content/jsdom.d.ts`**

```ts
// jsdom 31 không kèm type và repo không cài @types/jsdom. Chỉ khai báo phần kiem-mermaid.ts dùng.
declare module 'jsdom' {
  export class JSDOM {
    constructor(html?: string);
    readonly window: Window & typeof globalThis;
  }
}
```

- [ ] **Step 5: Tạo `scripts/content/kiem-mermaid.ts`**

````ts
import { JSDOM } from 'jsdom';
import { lineAt, splitCode } from './prose';
import type { ParsedQuestion, ValidationError } from './types';

const FENCE_MERMAID = /^ {0,3}(`{3,}|~{3,})mermaid[ \t]*$/;

/** Các khối ```mermaid trong một đoạn markdown: mã bên trong và số dòng của dòng mở fence. */
export function mermaidBlocks(md: string, startLine: number): { code: string; line: number }[] {
  return splitCode(md)
    .filter((s) => s.isCode && FENCE_MERMAID.test(s.text.split('\n')[0]))
    .map((s) => {
      const lines = s.text.split('\n');
      const fence = FENCE_MERMAID.exec(lines[0])![1];
      const last = lines.length - 1;
      const closed = last > 0 && new RegExp(`^[ \\t]*${fence[0] === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`).test(lines[last]);
      return { code: lines.slice(1, closed ? last : undefined).join('\n'), line: lineAt(md, s.offset, startLine) };
    });
}

interface MermaidParser {
  parse(text: string): Promise<unknown>;
}

let mermaidP: Promise<MermaidParser> | undefined;

/**
 * Nạp mermaid trong Node. DOMPurify của mermaid cần `window` lúc import, nên dựng một DOM jsdom
 * trước khi import (không có DOM thì nhãn có ngoặc kép bị báo lỗi sai: "DOMPurify.addHook is not a function").
 */
function loadMermaid(): Promise<MermaidParser> {
  mermaidP ??= (async () => {
    if (typeof window === 'undefined') {
      const dom = new JSDOM('<!doctype html><html><body></body></html>');
      Object.assign(globalThis, { window: dom.window, document: dom.window.document });
    }
    return (await import('mermaid')).default as MermaidParser;
  })();
  return mermaidP;
}

/**
 * Parse thử mọi sơ đồ Mermaid của câu (cả vi và en). Chỉ kiểm cú pháp, không vẽ.
 * `npm run content` không làm bước này; sơ đồ được vẽ thật ở `npm run e2e:noi-dung`.
 */
export async function kiemMermaid(q: ParsedQuestion): Promise<ValidationError[]> {
  const errors: ValidationError[] = [];
  for (const lang of ['vi', 'en'] as const) {
    const b = q.blocks[lang];
    if (!b) continue;
    for (const { code, line } of mermaidBlocks(b.content, b.startLine)) {
      const mermaid = await loadMermaid();
      try {
        await mermaid.parse(code);
      } catch (e) {
        const msg = String((e as Error)?.message ?? e).replace(/\s+/g, ' ').trim().slice(0, 300);
        errors.push({ file: q.file, line, rule: 'mermaid', message: `Sơ đồ (${lang}) không parse được: ${msg}` });
      }
    }
  }
  return errors;
}
````

- [ ] **Step 6: Tạo `scripts/content/kiem-cau.ts`**

```ts
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { loadBanDo } from './ban-do';
import { listQuestionFiles } from './build';
import { loadCatalog } from './catalog';
import { kiemMermaid } from './kiem-mermaid';
import { parseQuestion } from './parse-question';
import { docTuVungNhap, RULE_NHAP, truongKhac } from './tu-vung-nhap';
import type { Glossary, RuleContext, ValidationError } from './types';
import { validateQuestions } from './validate';

export interface KiemCauInput {
  /** Đường dẫn tuyệt đối tới content/. */
  contentDir: string;
  /** Đường dẫn tuyệt đối tới file câu, phải nằm trong content/cau-hoi/<mang>/. */
  file: string;
  /** Đường dẫn tuyệt đối tới các file thuật ngữ nháp; thuật ngữ trong đó coi như đã có trong tu-vung.yaml. */
  nhap: string[];
}

/** Đường dẫn posix của `abs` so với content/ (ví dụ `cau-hoi/react/react-07.md`, `.nhap/tu-vung-react-07.yaml`). */
function rel(contentDir: string, abs: string): string {
  return relative(contentDir, abs).replace(/\\/g, '/');
}

/**
 * Chạy đủ các quy tắc của `npm run content` (spec nền mục 5) cho MỘT câu, cộng parse thử sơ đồ Mermaid.
 * Khác build ở hai điểm: thuật ngữ nháp được coi như đã có; `lien-quan` chấp nhận cả id trong bản đồ.
 * Chỉ đọc, không ghi file nào.
 */
export async function kiemCau({ contentDir, file, nhap }: KiemCauInput): Promise<ValidationError[]> {
  const target = rel(contentDir, resolve(file));
  if (!/^cau-hoi\/[^/]+\/[^/]+\.md$/.test(target)) {
    return [{ file: target, rule: 'kiem-cau', message: 'File câu phải nằm ở content/cau-hoi/<mang>/<id>.md' }];
  }
  if (!existsSync(resolve(file))) return [{ file: target, rule: 'kiem-cau', message: 'Không tìm thấy file câu' }];

  const { areas, glossary: goc, errors } = loadCatalog(contentDir);

  const glossary: Glossary = { ...goc };
  for (const f of nhap) {
    const label = rel(contentDir, resolve(f));
    if (!existsSync(resolve(f))) {
      errors.push({ file: label, rule: RULE_NHAP, message: 'Không tìm thấy file thuật ngữ nháp' });
      continue;
    }
    const r = docTuVungNhap(readFileSync(resolve(f), 'utf8'), label);
    errors.push(...r.errors);
    for (const m of r.muc) {
      const daCo = goc[m.term];
      const khac = daCo ? truongKhac(daCo, m.entry) : [];
      if (khac.length) {
        errors.push({
          file: label,
          line: m.line,
          rule: RULE_NHAP,
          message: `Thuật ngữ "${m.term}" đã có trong tu-vung.yaml với ${khac.join(', ')} khác; dùng bản có sẵn (xóa khỏi file nháp) hoặc đặt tên khác`,
        });
      }
      glossary[m.term] = m.entry;
    }
  }

  const idKhac = new Map<string, string>();
  for (const f of listQuestionFiles(contentDir)) {
    if (f === target) continue;
    const id = parseQuestion(f, readFileSync(resolve(contentDir, f), 'utf8')).question.frontmatter.id;
    if (typeof id === 'string' && !idKhac.has(id)) idKhac.set(id, f);
  }
  const banDo = loadBanDo(contentDir, areas);

  const { question, errors: parseErrors } = parseQuestion(target, readFileSync(resolve(file), 'utf8'));
  errors.push(...parseErrors);
  if (parseErrors.length) return errors;

  const id = question.frontmatter.id;
  if (typeof id === 'string' && idKhac.has(id)) {
    errors.push({ file: target, line: 1, rule: 'id-trung', message: `id "${id}" đã dùng ở ${idKhac.get(id)}` });
  }

  const ctx: RuleContext = { contentDir, areas, glossary, allIds: new Set([...idKhac.keys(), ...banDo.ids]) };
  errors.push(...validateQuestions([question], ctx));
  errors.push(...(await kiemMermaid(question)));
  return errors;
}
```

- [ ] **Step 7: Tạo `scripts/content/kiem-cau-args.ts` và `scripts/content/kiem-cau-cli.ts`**

`scripts/content/kiem-cau-args.ts`:

```ts
import { resolve } from 'node:path';

const USAGE = 'Cách dùng: npm run kiem-cau -- [--content <thư mục>] <file câu> [file thuật ngữ nháp...]';

export interface KiemCauArgs {
  contentDir: string;
  file: string;
  nhap: string[];
}

/** Đường dẫn file tính theo `cwd` (nơi người dùng gõ lệnh); `--content` tính theo `cwd`, mặc định là <root>/content. */
export function parseKiemCauArgs(argv: string[], cwd: string, rootDir: string): KiemCauArgs {
  let contentDir = resolve(rootDir, 'content');
  const files: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--content') {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith('--')) throw new Error('Thiếu giá trị cho --content');
      contentDir = resolve(cwd, v);
      i++;
    } else if (argv[i].startsWith('--')) {
      throw new Error(`Tham số không hợp lệ: ${argv[i]}`);
    } else {
      files.push(resolve(cwd, argv[i]));
    }
  }
  if (files.length === 0) throw new Error(`Thiếu file câu. ${USAGE}`);
  return { contentDir, file: files[0], nhap: files.slice(1) };
}
```

`scripts/content/kiem-cau-cli.ts`:

```ts
import { fileURLToPath } from 'node:url';
import { formatError } from './build';
import { kiemCau } from './kiem-cau';
import { parseKiemCauArgs, type KiemCauArgs } from './kiem-cau-args';

const root = fileURLToPath(new URL('../../', import.meta.url));

async function main(): Promise<number> {
  let args: KiemCauArgs;
  try {
    // npm run đổi cwd về thư mục gốc repo; INIT_CWD là nơi người dùng gõ lệnh.
    args = parseKiemCauArgs(process.argv.slice(2), process.env.INIT_CWD ?? process.cwd(), root);
  } catch (e) {
    console.error(`✗ ${(e as Error).message}`);
    return 1;
  }
  const errors = await kiemCau(args);
  if (errors.length) {
    console.error(`✗ Câu có ${errors.length} lỗi:\n`);
    for (const e of errors) console.error(`  ${formatError(e)}`);
    return 1;
  }
  console.log('✓ Câu hợp lệ: qua đủ quy tắc nội dung và parse được mọi sơ đồ Mermaid (không ghi file nào)');
  return 0;
}

main().then((code) => {
  process.exitCode = code;
});
```

- [ ] **Step 8: Thêm script vào `package.json`**

Trong `"scripts"`, thêm ngay sau dòng `"content:fixture": …`:

```json
    "kiem-cau": "tsx scripts/content/kiem-cau-cli.ts",
```

- [ ] **Step 9: Chạy test, typecheck và lệnh trên câu thật, phải PASS**

Run: `npx vitest run scripts/content/kiem-cau.test.ts && npm run typecheck`
Expected: 17 test pass (13 `kiemCau`, 3 `parseKiemCauArgs`, 1 CLI); typecheck không lỗi.

Run: `npm run kiem-cau -- content/cau-hoi/hieu-nang/perf-03.md; echo "exit=$?"`
Expected: `✓ Câu hợp lệ: qua đủ quy tắc nội dung và parse được mọi sơ đồ Mermaid (không ghi file nào)` rồi `exit=0`. Làm tương tự với `content/cau-hoi/ai-features/ai-01.md` và `content/cau-hoi/backend/be-01.md`.

Run: `npm run kiem-cau -- content/tu-vung.yaml; echo "exit=$?"`
Expected: `tu-vung.yaml [kiem-cau] File câu phải nằm ở content/cau-hoi/<mang>/<id>.md` rồi `exit=1`.

Run: `git status --short`
Expected: chỉ có các file của task này (lệnh không ghi gì vào `generated/` hay `content/`).

- [ ] **Step 10: Commit**

```bash
git add scripts/content/tu-vung-nhap.ts scripts/content/kiem-mermaid.ts scripts/content/jsdom.d.ts scripts/content/kiem-cau.ts scripts/content/kiem-cau-args.ts scripts/content/kiem-cau-cli.ts scripts/content/kiem-cau.test.ts package.json
```
```bash
git commit -m "$(cat <<'EOF'
nội dung: npm run kiem-cau kiểm một câu (thuật ngữ nháp, id bản đồ, parse Mermaid), không ghi file

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: Gộp thuật ngữ nháp `npm run gop-tu-vung` và `.gitignore`

Spec D2 mục 5, mục 8 bước 1 và mục 9.2–9.3. Agent viết ghi thuật ngữ mới vào `content/.nhap/tu-vung-<id>.yaml`; người điều phối gộp cuối lô. Thứ tự và cách xử lý trùng: xem phần "Quyết định kỹ thuật" ở đầu kế hoạch.

**Files:**
- Create: `scripts/content/gop-tu-vung.test.ts`, `scripts/content/gop-tu-vung.ts`, `scripts/content/gop-tu-vung-cli.ts`
- Modify: `package.json`, `.gitignore`

- [ ] **Step 1: Viết test trước, file `scripts/content/gop-tu-vung.test.ts`**

```ts
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatError } from './build';
import { gopTuVung, gopTuVungText } from './gop-tu-vung';

const CHINH = `# Thuật ngữ → định nghĩa.

# --- perf-03 ---
INP:
  day-du: Interaction to Next Paint
  vi: Độ trễ tương tác
  en: Interaction latency
  phat-am: /aɪ ɛn ˈpiː/
  vi-du: "Our p75 INP is high."
`;

const NHAP_REACT_07 = `useMemo:
  vi: Hook ghi nhớ kết quả tính toán giữa các lần render
  en: Hook that caches a calculation between renders
  phat-am: /juːz ˈmɛmoʊ/
Stale closure: { vi: "Closure giữ giá trị cũ: state của lần render trước", en: A closure holding an old value, phat-am: /steɪl ˈkloʊʒər/ }
`;

const NHAP_JS_01 = `Event loop:
  vi: Vòng lặp lấy task và microtask ra chạy
  en: The loop that runs tasks and microtasks
  phat-am: /ɪˈvɛnt luːp/
`;

describe('gopTuVungText', () => {
  it('giữ nguyên phần cũ, mỗi file nháp thành một nhóm ở cuối, sắp theo tên file rồi theo chữ cái', () => {
    const kq = gopTuVungText(CHINH, [
      { ten: 'tu-vung-react-07.yaml', noiDung: NHAP_REACT_07 },
      { ten: 'tu-vung-js-01.yaml', noiDung: NHAP_JS_01 },
    ]);
    expect(kq.errors).toEqual([]);
    expect(kq.ok).toBe(true);
    expect(kq.them).toEqual(['Event loop', 'Stale closure', 'useMemo']);
    expect(kq.text).toBe(`${CHINH}
# --- js-01 ---
Event loop:
  vi: Vòng lặp lấy task và microtask ra chạy
  en: The loop that runs tasks and microtasks
  phat-am: /ɪˈvɛnt luːp/

# --- react-07 ---
Stale closure:
  vi: "Closure giữ giá trị cũ: state của lần render trước"
  en: A closure holding an old value
  phat-am: /steɪl ˈkloʊʒər/
useMemo:
  vi: Hook ghi nhớ kết quả tính toán giữa các lần render
  en: Hook that caches a calculation between renders
  phat-am: /juːz ˈmɛmoʊ/
`);
  });

  it('tu-vung.yaml hiện tại đọc rồi ghi lại không đổi một byte (khi không có gì để thêm)', () => {
    const that = readFileSync(new URL('../../content/tu-vung.yaml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    expect(gopTuVungText(that, []).text).toBe(that);
  });

  it('trùng khóa, nội dung giống hệt: bỏ qua; nhóm không còn thuật ngữ nào thì không thêm comment', () => {
    const inp = 'INP:\n  day-du: Interaction to Next Paint\n  vi: Độ trễ tương tác\n  en: Interaction latency\n  phat-am: /aɪ ɛn ˈpiː/\n  vi-du: "Our p75 INP is high."\n';
    const kq = gopTuVungText(CHINH, [{ ten: 'tu-vung-perf-04.yaml', noiDung: inp }]);
    expect(kq.ok).toBe(true);
    expect(kq.them).toEqual([]);
    expect(kq.boQua).toEqual(['"INP" (tu-vung-perf-04.yaml)']);
    expect(kq.text).toBe(CHINH);
  });

  it('hai file nháp cùng thêm một thuật ngữ giống hệt: thêm một lần', () => {
    const kq = gopTuVungText(CHINH, [
      { ten: 'tu-vung-js-01.yaml', noiDung: NHAP_JS_01 },
      { ten: 'tu-vung-js-02.yaml', noiDung: NHAP_JS_01 },
    ]);
    expect(kq.them).toEqual(['Event loop']);
    expect(kq.boQua).toEqual(['"Event loop" (tu-vung-js-02.yaml)']);
  });

  it('trùng khóa, khác nội dung: lỗi liệt kê trường khác, không gộp gì', () => {
    const kq = gopTuVungText(CHINH, [
      { ten: 'tu-vung-js-01.yaml', noiDung: NHAP_JS_01 },
      { ten: 'tu-vung-perf-04.yaml', noiDung: 'INP:\n  vi: Khác\n  en: Interaction latency\n  phat-am: /aɪ ɛn ˈpiː/\n' },
    ]);
    expect(kq.ok).toBe(false);
    expect(kq.text).toBeUndefined();
    expect(kq.them).toEqual([]);
    expect(kq.errors.map(formatError)).toEqual([
      '.nhap/tu-vung-perf-04.yaml:1 [gop-tu-vung] Thuật ngữ "INP" đã có ở tu-vung.yaml nhưng khác day-du: "Interaction to Next Paint" ≠ ""; vi: "Độ trễ tương tác" ≠ "Khác"; vi-du: "Our p75 INP is high." ≠ ""',
    ]);
  });

  it('hai file nháp cùng khóa nhưng khác nội dung', () => {
    const khac = NHAP_JS_01.replace('Vòng lặp lấy task', 'Vòng lặp chạy task');
    const kq = gopTuVungText(CHINH, [
      { ten: 'tu-vung-js-01.yaml', noiDung: NHAP_JS_01 },
      { ten: 'tu-vung-js-02.yaml', noiDung: khac },
    ]);
    expect(kq.errors.map(formatError)[0]).toMatch(
      /^\.nhap\/tu-vung-js-02\.yaml:1 \[gop-tu-vung\] Thuật ngữ "Event loop" đã có ở \.nhap\/tu-vung-js-01\.yaml nhưng khác vi: /,
    );
  });

  it('khóa chỉ khác hoa thường là lỗi', () => {
    const kq = gopTuVungText(CHINH, [{ ten: 'tu-vung-x-01.yaml', noiDung: 'inp:\n  vi: a\n  en: b\n  phat-am: /c/\n' }]);
    expect(kq.errors.map(formatError)).toEqual([
      '.nhap/tu-vung-x-01.yaml:1 [gop-tu-vung] Thuật ngữ "inp" chỉ khác hoa thường với "INP" (tu-vung.yaml); chọn một tên',
    ]);
  });

  it('mục sai schema, YAML lỗi, khóa lặp trong một file, tên file sai', () => {
    const kq = gopTuVungText(CHINH, [
      { ten: 'tu-vung-a-01.yaml', noiDung: 'X:\n  vi: x\n  en: x\n' },
      { ten: 'tu-vung-a-02.yaml', noiDung: 'X: [\n' },
      { ten: 'tu-vung-a-03.yaml', noiDung: 'Y:\n  vi: y\n  en: y\n  phat-am: /y/\nY:\n  vi: y\n  en: y\n  phat-am: /y/\n' },
      { ten: 'thuat-ngu.yaml', noiDung: '' },
    ]);
    expect(kq.ok).toBe(false);
    const loi = kq.errors.map(formatError);
    expect(loi[0]).toBe('.nhap/thuat-ngu.yaml [gop-tu-vung] Tên file nháp phải có dạng tu-vung-<id câu>.yaml');
    expect(loi[1]).toMatch(/^\.nhap\/tu-vung-a-01\.yaml:1 \[tu-vung-nhap\] Thuật ngữ "X": phat-am: /);
    expect(loi[2]).toMatch(/^\.nhap\/tu-vung-a-02\.yaml:\d+ \[tu-vung-nhap\] YAML không hợp lệ: /);
    expect(loi[3]).toMatch(/^\.nhap\/tu-vung-a-03\.yaml:5 \[tu-vung-nhap\] YAML không hợp lệ: Map keys must be unique/);
  });

  it('tu-vung.yaml rỗng: nhóm đầu không có dòng trống phía trước', () => {
    const kq = gopTuVungText('', [{ ten: 'tu-vung-js-01.yaml', noiDung: NHAP_JS_01 }]);
    expect(kq.text).toBe(`# --- js-01 ---\n${NHAP_JS_01}`);
  });

  it('chuẩn hóa NFC', () => {
    const nfd = NHAP_JS_01.normalize('NFD');
    expect(nfd).not.toBe(NHAP_JS_01);
    const kq = gopTuVungText(CHINH, [{ ten: 'tu-vung-js-01.yaml', noiDung: nfd }]);
    expect(kq.text).toBe(kq.text!.normalize('NFC'));
    expect(kq.text).toContain('Vòng lặp lấy task và microtask ra chạy');
  });
});

describe('gopTuVung (đọc ghi đĩa)', () => {
  function dir(nhap: Record<string, string>): string {
    const d = mkdtempSync(join(tmpdir(), 'gop-tu-vung-'));
    writeFileSync(join(d, 'mang.yaml'), '[]\n');
    writeFileSync(join(d, 'tu-vung.yaml'), CHINH);
    mkdirSync(join(d, '.nhap'));
    for (const [ten, text] of Object.entries(nhap)) writeFileSync(join(d, '.nhap', ten), text);
    return d;
  }

  it('thành công: ghi tu-vung.yaml, xóa file nháp thuật ngữ, giữ file khác trong .nhap/', () => {
    const d = dir({ 'tu-vung-js-01.yaml': NHAP_JS_01, 'kiem-js-01.json': '{}' });
    const kq = gopTuVung(d);
    expect(kq.ok).toBe(true);
    expect(kq.daXoa).toEqual(['tu-vung-js-01.yaml']);
    expect(readFileSync(join(d, 'tu-vung.yaml'), 'utf8')).toContain('# --- js-01 ---\nEvent loop:');
    expect(readdirSync(join(d, '.nhap'))).toEqual(['kiem-js-01.json']);
  });

  it('có lỗi: không ghi, không xóa', () => {
    const d = dir({ 'tu-vung-js-01.yaml': NHAP_JS_01, 'tu-vung-x-01.yaml': 'inp:\n  vi: a\n  en: b\n  phat-am: /c/\n' });
    const kq = gopTuVung(d);
    expect(kq.ok).toBe(false);
    expect(readFileSync(join(d, 'tu-vung.yaml'), 'utf8')).toBe(CHINH);
    expect(existsSync(join(d, '.nhap', 'tu-vung-js-01.yaml'))).toBe(true);
    expect(existsSync(join(d, '.nhap', 'tu-vung-x-01.yaml'))).toBe(true);
  });

  it('không có thư mục .nhap/ hoặc không có file nháp: không làm gì', () => {
    const d = mkdtempSync(join(tmpdir(), 'gop-tu-vung-'));
    writeFileSync(join(d, 'tu-vung.yaml'), CHINH);
    expect(gopTuVung(d)).toEqual({ ok: true, them: [], boQua: [], errors: [], daXoa: [] });
    expect(readFileSync(join(d, 'tu-vung.yaml'), 'utf8')).toBe(CHINH);
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/content/gop-tu-vung.test.ts`
Expected: FAIL với `Failed to resolve import "./gop-tu-vung" from "scripts/content/gop-tu-vung.test.ts"`.

- [ ] **Step 3: Tạo `scripts/content/gop-tu-vung.ts`**

```ts
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMap, isScalar, parseDocument, YAMLMap, type Document, type Pair } from 'yaml';
import { loadCatalog } from './catalog';
import { GlossaryEntrySchema, type GlossaryEntry } from './schemas';
import { docTuVungNhap, truongKhac } from './tu-vung-nhap';
import type { ValidationError } from './types';

const RULE = 'gop-tu-vung';
const TEN_NHAP = /^tu-vung-([a-z0-9]+(?:-[a-z0-9]+)*)\.yaml$/;

export interface BanNhap {
  /** Tên file, ví dụ `tu-vung-react-07.yaml`. */
  ten: string;
  noiDung: string;
}

export interface KetQuaGop {
  ok: boolean;
  /** Nội dung mới của tu-vung.yaml; chỉ có khi ok. */
  text?: string;
  /** Thuật ngữ được thêm, theo thứ tự ghi vào file. */
  them: string[];
  /** Thuật ngữ bỏ qua vì đã có với nội dung giống hệt: `"<thuật ngữ>" (<file nháp>)`. */
  boQua: string[];
  errors: ValidationError[];
}

function so(a: string, b: string): number {
  return a.localeCompare(b, 'en');
}

/**
 * Gộp các file nháp vào nội dung tu-vung.yaml (thuần, không đọc ghi đĩa).
 *
 * Thứ tự: tu-vung.yaml đang chia nhóm theo câu hỏi, mỗi nhóm mở bằng comment `# --- <id> ---`.
 * Hàm giữ nguyên mọi thứ đã có, thêm mỗi file nháp thành một nhóm mới ở cuối (các nhóm theo thứ tự
 * tên file), và sắp thuật ngữ trong nhóm theo chữ cái. App tự sắp từ vựng khi build, nên thứ tự
 * trong file chỉ để người đọc diff.
 *
 * Trùng khóa: cùng khóa và nội dung giống hệt thì bỏ qua; khác nội dung, hoặc khóa chỉ khác hoa
 * thường, thì báo lỗi và không gộp gì cả.
 */
export function gopTuVungText(chinh: string, nhap: BanNhap[]): KetQuaGop {
  const errors: ValidationError[] = [];
  const them: string[] = [];
  const boQua: string[] = [];
  const fail = (): KetQuaGop => ({ ok: false, them: [], boQua, errors });

  // Kiểu Document (không phải Document.Parsed) để gán được một YAMLMap mới khi file rỗng.
  const doc: Document = parseDocument(chinh.replace(/\r\n/g, '\n'));
  if (doc.errors.length) {
    errors.push({ file: 'tu-vung.yaml', rule: RULE, message: `YAML không hợp lệ: ${doc.errors[0].message.split('\n')[0]}` });
    return fail();
  }
  if (doc.contents === null) doc.contents = new YAMLMap();
  if (!isMap(doc.contents)) {
    errors.push({ file: 'tu-vung.yaml', rule: RULE, message: 'tu-vung.yaml phải là bảng: thuật ngữ → định nghĩa' });
    return fail();
  }
  const map = doc.contents as YAMLMap;

  /** Thuật ngữ đã biết → định nghĩa và nơi có nó. */
  const daCo = new Map<string, { entry: GlossaryEntry; o: string }>();
  const js = (doc.toJS() ?? {}) as Record<string, unknown>;
  for (const [term, v] of Object.entries(js)) {
    const r = GlossaryEntrySchema.safeParse(v);
    if (r.success) daCo.set(term, { entry: r.data, o: 'tu-vung.yaml' });
  }
  const theoChuThuong = new Map([...daCo.keys()].map((t) => [t.toLowerCase(), t]));

  const nhom: { id: string; pairs: { term: string; pair: Pair }[] }[] = [];
  for (const { ten, noiDung } of [...nhap].sort((a, b) => so(a.ten, b.ten))) {
    const file = `.nhap/${ten}`;
    const m = TEN_NHAP.exec(ten);
    if (!m) {
      errors.push({ file, rule: RULE, message: 'Tên file nháp phải có dạng tu-vung-<id câu>.yaml' });
      continue;
    }
    const r = docTuVungNhap(noiDung, file);
    errors.push(...r.errors);
    const pairs: { term: string; pair: Pair }[] = [];
    for (const muc of r.muc) {
      const cu = daCo.get(muc.term);
      if (cu) {
        const khac = truongKhac(cu.entry, muc.entry);
        if (khac.length === 0) boQua.push(`"${muc.term}" (${ten})`);
        else {
          errors.push({
            file,
            line: muc.line,
            rule: RULE,
            message: `Thuật ngữ "${muc.term}" đã có ở ${cu.o} nhưng khác ${khac.map((f) => `${f}: "${cu.entry[f] ?? ''}" ≠ "${muc.entry[f] ?? ''}"`).join('; ')}`,
          });
        }
        continue;
      }
      const gan = theoChuThuong.get(muc.term.toLowerCase());
      if (gan) {
        errors.push({
          file,
          line: muc.line,
          rule: RULE,
          message: `Thuật ngữ "${muc.term}" chỉ khác hoa thường với "${gan}" (${daCo.get(gan)!.o}); chọn một tên`,
        });
        continue;
      }
      daCo.set(muc.term, { entry: muc.entry, o: file });
      theoChuThuong.set(muc.term.toLowerCase(), muc.term);
      pairs.push({ term: muc.term, pair: muc.pair });
    }
    if (pairs.length) nhom.push({ id: m[1], pairs: pairs.sort((a, b) => so(a.term, b.term)) });
  }
  if (errors.length) return fail();

  for (const { id, pairs } of nhom) {
    pairs.forEach(({ term, pair }, i) => {
      if (isMap(pair.value)) pair.value.flow = false;
      if (i === 0 && isScalar(pair.key)) {
        pair.key.spaceBefore = map.items.length > 0;
        pair.key.commentBefore = ` --- ${id} ---`;
      }
      map.items.push(pair);
      them.push(term);
    });
  }
  return { ok: true, text: doc.toString({ lineWidth: 0 }).normalize('NFC'), them, boQua, errors: [] };
}

export interface KetQuaGopFile extends KetQuaGop {
  /** File nháp đã xóa (chỉ khi gộp thành công). */
  daXoa: string[];
}

/**
 * Gộp `content/.nhap/tu-vung-*.yaml` vào `content/tu-vung.yaml`. Chỉ ghi khi không có lỗi, rồi đọc lại
 * bằng loadCatalog; đọc lại lỗi thì trả file cũ và không xóa gì. Thành công thì xóa các file nháp đã gộp.
 */
export function gopTuVung(contentDir: string): KetQuaGopFile {
  const dirNhap = join(contentDir, '.nhap');
  const ten = existsSync(dirNhap) ? readdirSync(dirNhap).filter((f) => f.startsWith('tu-vung-') && f.endsWith('.yaml')) : [];
  if (ten.length === 0) return { ok: true, them: [], boQua: [], errors: [], daXoa: [] };

  const pathChinh = join(contentDir, 'tu-vung.yaml');
  const cu = existsSync(pathChinh) ? readFileSync(pathChinh, 'utf8') : '';
  const kq = gopTuVungText(
    cu,
    ten.map((t) => ({ ten: t, noiDung: readFileSync(join(dirNhap, t), 'utf8') })),
  );
  if (!kq.ok) return { ...kq, daXoa: [] };

  writeFileSync(pathChinh, kq.text!);
  const kiemLai = loadCatalog(contentDir).errors.filter((e) => e.file === 'tu-vung.yaml');
  if (kiemLai.length) {
    writeFileSync(pathChinh, cu);
    return { ...kq, ok: false, text: undefined, errors: kiemLai, daXoa: [] };
  }
  for (const t of ten) rmSync(join(dirNhap, t));
  return { ...kq, daXoa: ten.sort((a, b) => so(a, b)) };
}
```

- [ ] **Step 4: Tạo `scripts/content/gop-tu-vung-cli.ts`**

```ts
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatError } from './build';
import { gopTuVung } from './gop-tu-vung';

const root = fileURLToPath(new URL('../../', import.meta.url));
const contentDir = resolve(root, process.argv[2] ?? 'content');

const kq = gopTuVung(contentDir);
if (!kq.ok) {
  console.error(`✗ Không gộp được (${kq.errors.length} lỗi). tu-vung.yaml và các file nháp giữ nguyên:\n`);
  for (const e of kq.errors) console.error(`  ${formatError(e)}`);
  process.exitCode = 1;
} else if (kq.daXoa.length === 0) {
  console.log('✓ Không có file nháp nào trong content/.nhap/');
} else {
  console.log(`✓ Đã thêm ${kq.them.length} thuật ngữ từ ${kq.daXoa.length} file nháp: ${kq.them.join(', ') || '(không có)'}`);
  if (kq.boQua.length) console.log(`  Bỏ qua vì đã có y hệt: ${kq.boQua.join(', ')}`);
  console.log(`  Đã xóa: ${kq.daXoa.map((f) => `.nhap/${f}`).join(', ')}`);
}
```

- [ ] **Step 5: Thêm script vào `package.json` và dòng vào `.gitignore`**

`package.json`, trong `"scripts"`, ngay sau dòng `"kiem-cau": …`:

```json
    "gop-tu-vung": "tsx scripts/content/gop-tu-vung-cli.ts",
```

`.gitignore`, thêm dòng cuối:

```
content/.nhap/
```

- [ ] **Step 6: Chạy test, typecheck, thử lệnh thật, phải PASS**

Run: `npx vitest run scripts/content/gop-tu-vung.test.ts && npm run typecheck`
Expected: 13 test pass (10 `gopTuVungText`, 3 `gopTuVung`); typecheck không lỗi.

Thử trên repo thật rồi trả lại như cũ:

```bash
mkdir -p content/.nhap
printf 'Event loop:\n  vi: Vòng lặp chạy task và microtask\n  en: The loop that runs tasks and microtasks\n  phat-am: /ɪˈvɛnt luːp/\n' > content/.nhap/tu-vung-thu-01.yaml
git status --short content
npm run gop-tu-vung
git diff --stat content/tu-vung.yaml
git checkout content/tu-vung.yaml
ls content/.nhap
```

Expected:
- `git status --short content` không in gì (thư mục `.nhap/` đã bị ignore).
- `npm run gop-tu-vung` in `✓ Đã thêm 1 thuật ngữ từ 1 file nháp: Event loop` và `Đã xóa: .nhap/tu-vung-thu-01.yaml`.
- `git diff --stat` cho thấy `content/tu-vung.yaml` thêm 6 dòng (dòng trống, `# --- thu-01 ---`, 4 dòng thuật ngữ).
- `ls content/.nhap` không còn file nào.

Run: `npm run gop-tu-vung`
Expected: `✓ Không có file nháp nào trong content/.nhap/`.

- [ ] **Step 7: Commit**

```bash
git add scripts/content/gop-tu-vung.ts scripts/content/gop-tu-vung-cli.ts scripts/content/gop-tu-vung.test.ts package.json .gitignore
```
```bash
git commit -m "$(cat <<'EOF'
nội dung: npm run gop-tu-vung gộp thuật ngữ nháp, content/.nhap/ vào .gitignore

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 5: Công cụ của người điều phối `npm run d2`

Ba việc lặp lại mỗi lô (spec D2 mục 5 và mục 8): đổi `trang-thai` trong bản đồ mà giữ comment; thêm `lien-quan` hai chiều khi cả hai câu của một liên kết trong bản đồ đã viết; quét NFC và ký tự vô hình.

**Files:**
- Create: `scripts/d2/cong-cu.test.ts`, `scripts/d2/cong-cu.ts`, `scripts/d2/cli.ts`
- Modify: `package.json`

- [ ] **Step 1: Viết test trước, file `scripts/d2/cong-cu.test.ts`**

```ts
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { doiTrangThai, lienQuanHaiChieu, quetNfc } from './cong-cu';

const MUC = (id: string, lienQuan: string, trangThai = 'cho-viet') =>
  `- id: ${id}\n  tang: sau\n  nhom: render\n  tinh-huong: "x"\n  vi-sao-senior: "y"\n  dau-vet:\n    - loai: chua-kiem\n      ghi-chu: "z"\n  lien-quan: ${lienQuan}\n  trang-thai: ${trangThai}\n`;
const CAU = (id: string, lienQuan: string) => `---\nid: ${id}\nmang: react\ntang: sau\ntags: []\nlien-quan: ${lienQuan}\ncap-nhat: 2026-12-10\n---\n\n:::vi\n:::\n`;

function dir(files: Record<string, string>): string {
  const d = mkdtempSync(join(tmpdir(), 'd2-'));
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(join(d, f, '..'), { recursive: true });
    writeFileSync(join(d, f), text);
  }
  return d;
}

describe('doiTrangThai', () => {
  it('đổi đúng các mục, giữ comment', () => {
    const d = dir({ 'ban-do/react.yaml': `# Bản đồ react\n${MUC('react-01', '[]')}# giữa\n${MUC('react-02', '[]')}` });
    expect(doiTrangThai(d, 'xong', 'react', ['react-02'])).toBe(1);
    expect(readFileSync(join(d, 'ban-do/react.yaml'), 'utf8')).toBe(
      `# Bản đồ react\n${MUC('react-01', '[]')}# giữa\n${MUC('react-02', '[]', 'xong')}`,
    );
  });

  it('id không có, trạng thái sai, thiếu id: báo lỗi và không ghi', () => {
    const goc = MUC('react-01', '[]');
    const d = dir({ 'ban-do/react.yaml': goc });
    expect(() => doiTrangThai(d, 'xong', 'react', ['react-01', 'react-09'])).toThrow('Không thấy trong ban-do/react.yaml: react-09');
    expect(() => doiTrangThai(d, 'done', 'react', ['react-01'])).toThrow('trang-thai phải là một trong');
    expect(() => doiTrangThai(d, 'xong', 'react', [])).toThrow('Thiếu id');
    expect(readFileSync(join(d, 'ban-do/react.yaml'), 'utf8')).toBe(goc);
  });
});

describe('lienQuanHaiChieu', () => {
  it('thêm hai chiều cho cặp đã viết, bỏ qua cặp chưa viết', () => {
    const d = dir({
      'ban-do/react.yaml': MUC('react-01', '[react-02, react-03]', 'xong') + MUC('react-02', '[]', 'xong') + MUC('react-03', '[]'),
      'cau-hoi/react/react-01.md': CAU('react-01', '[]'),
      'cau-hoi/react/react-02.md': CAU('react-02', '[perf-03]'),
    });
    expect(lienQuanHaiChieu(d)).toEqual({
      daSua: ['cau-hoi/react/react-01.md: thêm react-02', 'cau-hoi/react/react-02.md: thêm react-01'],
      suaTay: [],
    });
    expect(readFileSync(join(d, 'cau-hoi/react/react-02.md'), 'utf8')).toContain('lien-quan: [perf-03, react-01]\n');
    expect(lienQuanHaiChieu(d)).toEqual({ daSua: [], suaTay: [] });
  });

  it('lien-quan viết nhiều dòng thì báo sửa tay', () => {
    const d = dir({
      'ban-do/react.yaml': MUC('react-01', '[react-02]', 'xong') + MUC('react-02', '[]', 'xong'),
      'cau-hoi/react/react-01.md': CAU('react-01', '[]'),
      'cau-hoi/react/react-02.md': CAU('react-02', '[]').replace('lien-quan: []', 'lien-quan:\n  - perf-03'),
    });
    expect(lienQuanHaiChieu(d).suaTay).toEqual(['cau-hoi/react/react-02.md: thêm react-01']);
  });
});

describe('quetNfc', () => {
  it('báo file chưa NFC và ký tự vô hình kèm dòng, bỏ qua .nhap/', () => {
    const d = dir({
      'cau-hoi/react/a.md': 'dòng một\nxin\u200Bchào\n',
      'tu-vung.yaml': 'Tiếng Việt'.normalize('NFD'),
      '.nhap/viet-a.md': '\uFEFFbỏ qua',
      'repro/a/run.mjs': 'console.log("ok")\n',
    });
    expect(quetNfc(d)).toEqual({
      soFile: 3,
      loi: ['cau-hoi/react/a.md:2: ký tự vô hình U+200B', 'tu-vung.yaml: chưa chuẩn hóa NFC'],
    });
  });

  it('nội dung thật của repo sạch', () => {
    expect(quetNfc(join(import.meta.dirname, '../../content')).loi).toEqual([]);
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/d2/cong-cu.test.ts`
Expected: FAIL với `Failed to resolve import "./cong-cu" from "scripts/d2/cong-cu.test.ts"`.

- [ ] **Step 3: Tạo `scripts/d2/cong-cu.ts`**

```ts
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMap, isSeq, parse, parseDocument, type Document } from 'yaml';
import { listQuestionFiles } from '../content/build';

const TRANG_THAI = ['cho-viet', 'dang-viet', 'xong', 'bo'] as const;
export type TrangThai = (typeof TRANG_THAI)[number];

/** Đổi `trang-thai` của các mục trong content/ban-do/<mang>.yaml, giữ nguyên comment và định dạng. Trả về số mục đã đổi. */
export function doiTrangThai(contentDir: string, trangThai: string, mang: string, ids: string[]): number {
  if (!(TRANG_THAI as readonly string[]).includes(trangThai)) throw new Error(`trang-thai phải là một trong: ${TRANG_THAI.join(', ')}`);
  if (ids.length === 0) throw new Error('Thiếu id');
  const file = join(contentDir, 'ban-do', `${mang}.yaml`);
  const doc: Document = parseDocument(readFileSync(file, 'utf8'));
  if (!isSeq(doc.contents)) throw new Error(`ban-do/${mang}.yaml không phải danh sách`);
  const conLai = new Set(ids);
  for (const item of doc.contents.items) {
    if (isMap(item) && conLai.delete(String(item.get('id')))) item.set('trang-thai', trangThai);
  }
  if (conLai.size) throw new Error(`Không thấy trong ban-do/${mang}.yaml: ${[...conLai].join(', ')}`);
  writeFileSync(file, doc.toString({ lineWidth: 0 }));
  return ids.length;
}

const RE_LIEN_QUAN = /^lien-quan: \[(.*)\]$/m;

/**
 * Spec D2 mục 5: liên kết trong bản đồ được đưa vào câu khi cả hai câu đã viết.
 * Với mỗi cặp A → B trong `lien-quan` của bản đồ mà cả A và B đã có file câu, thêm B vào câu A và A vào câu B.
 * Chỉ sửa dòng `lien-quan: [...]` dạng một dòng; dạng khác thì báo để sửa tay.
 */
export function lienQuanHaiChieu(contentDir: string): { daSua: string[]; suaTay: string[] } {
  const dirBanDo = join(contentDir, 'ban-do');
  const muc = existsSync(dirBanDo)
    ? readdirSync(dirBanDo)
        .filter((f) => f.endsWith('.yaml'))
        .flatMap((f) => (parse(readFileSync(join(dirBanDo, f), 'utf8')) ?? []) as { id: string; 'lien-quan'?: string[] }[])
    : [];
  const cau = new Map(listQuestionFiles(contentDir).map((f) => [f.slice(f.lastIndexOf('/') + 1, -'.md'.length), f]));

  const can = new Map<string, Set<string>>();
  const them = (a: string, b: string) => {
    if (!can.has(a)) can.set(a, new Set());
    can.get(a)!.add(b);
  };
  for (const m of muc) {
    for (const l of m['lien-quan'] ?? []) {
      if (l !== m.id && cau.has(m.id) && cau.has(l)) {
        them(m.id, l);
        them(l, m.id);
      }
    }
  }

  const daSua: string[] = [];
  const suaTay: string[] = [];
  for (const [id, ds] of [...can].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const file = cau.get(id)!;
    const path = join(contentDir, file);
    const text = readFileSync(path, 'utf8');
    const m = RE_LIEN_QUAN.exec(text);
    if (!m || m.index > text.indexOf('\n---', 3)) {
      suaTay.push(`${file}: thêm ${[...ds].sort().join(', ')}`);
      continue;
    }
    const cu = m[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const moi = [...ds].filter((x) => !cu.includes(x)).sort();
    if (moi.length === 0) continue;
    writeFileSync(path, text.replace(RE_LIEN_QUAN, `lien-quan: [${[...cu, ...moi].join(', ')}]`));
    daSua.push(`${file}: thêm ${moi.join(', ')}`);
  }
  return { daSua, suaTay };
}

const VO_HINH = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;

/** Quét content/ (trừ .nhap/): file chưa chuẩn hóa NFC và ký tự vô hình, báo `file:dòng`. */
export function quetNfc(contentDir: string): { soFile: number; loi: string[] } {
  const loi: string[] = [];
  const files = (readdirSync(contentDir, { recursive: true }) as string[])
    .map((f) => f.split('\\').join('/'))
    .filter((f) => !f.startsWith('.nhap/') && /\.(md|ya?ml|mjs|js|html|json)$/.test(f) && statSync(join(contentDir, f)).isFile())
    .sort();
  for (const f of files) {
    const text = readFileSync(join(contentDir, f), 'utf8');
    if (text !== text.normalize('NFC')) loi.push(`${f}: chưa chuẩn hóa NFC`);
    text.split('\n').forEach((dong, i) => {
      for (const m of dong.matchAll(VO_HINH)) {
        loi.push(`${f}:${i + 1}: ký tự vô hình U+${m[0].codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`);
      }
    });
  }
  return { soFile: files.length, loi };
}
```

- [ ] **Step 4: Tạo `scripts/d2/cli.ts`**

```ts
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { doiTrangThai, lienQuanHaiChieu, quetNfc } from './cong-cu';

const root = fileURLToPath(new URL('../../', import.meta.url));
const contentDir = resolve(root, 'content');
const USAGE = [
  'Cách dùng:',
  '  npm run d2 -- trang-thai <cho-viet|dang-viet|xong|bo> <mang> <id>...   đổi trang-thai trong content/ban-do/<mang>.yaml',
  '  npm run d2 -- lien-quan                                                thêm lien-quan hai chiều cho các cặp đã viết',
  '  npm run d2 -- quet-nfc                                                 quét NFC và ký tự vô hình trong content/',
].join('\n');

function main(argv: string[]): number {
  const [lenh, ...rest] = argv;
  if (lenh === 'trang-thai') {
    const [trangThai, mang, ...ids] = rest;
    const n = doiTrangThai(contentDir, trangThai, mang, ids);
    console.log(`✓ ${n} mục → ${trangThai} trong content/ban-do/${mang}.yaml`);
    return 0;
  }
  if (lenh === 'lien-quan') {
    const { daSua, suaTay } = lienQuanHaiChieu(contentDir);
    for (const x of daSua) console.log(`+ ${x}`);
    for (const x of suaTay) console.log(`✗ sửa tay (không thấy dòng "lien-quan: [...]"): ${x}`);
    console.log(daSua.length ? `✓ Đã sửa lien-quan của ${daSua.length} câu` : '✓ lien-quan đã đủ hai chiều');
    return suaTay.length ? 1 : 0;
  }
  if (lenh === 'quet-nfc') {
    const { soFile, loi } = quetNfc(contentDir);
    for (const x of loi) console.log(`✗ ${x}`);
    console.log(loi.length ? `✗ ${loi.length} lỗi trong ${soFile} file` : `✓ ${soFile} file: NFC, không có ký tự vô hình`);
    return loi.length ? 1 : 0;
  }
  console.error(USAGE);
  return 1;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  console.error(`✗ ${(e as Error).message}`);
  process.exitCode = 1;
}
```

- [ ] **Step 5: Thêm script vào `package.json`**

Trong `"scripts"`, ngay sau dòng `"gop-tu-vung": …`:

```json
    "d2": "tsx scripts/d2/cli.ts",
```

- [ ] **Step 6: Chạy test, typecheck, lệnh thật, phải PASS**

Run: `npx vitest run scripts/d2/cong-cu.test.ts && npm run typecheck`
Expected: 6 test pass; typecheck không lỗi.

Run: `npm run d2 -- quet-nfc && npm run d2 -- lien-quan`
Expected: `✓ 10 file: NFC, không có ký tự vô hình` và `✓ lien-quan đã đủ hai chiều`.

Run: `npm run d2; echo "exit=$?"`
Expected: in phần "Cách dùng" và `exit=1`.

- [ ] **Step 7: Commit**

```bash
git add scripts/d2/cong-cu.ts scripts/d2/cong-cu.test.ts scripts/d2/cli.ts package.json
```
```bash
git commit -m "$(cat <<'EOF'
d2: npm run d2 đổi trang-thai bản đồ, thêm lien-quan hai chiều, quét NFC

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

# Phần B — Mẫu prompt 4 vai, schema và kịch bản lô

### Task 6: Prompt 4 vai, schema JSON, kịch bản `lo.workflow.js` và test

Spec D2 mục 3–8 và mục 9.5. Mọi lô dùng chung các file này để review được. Test giữ cho prompt không bị sửa mất biến, schema trong kịch bản khớp file schema, và chạy chính kịch bản với `agent` giả để kiểm logic điều phối.

Cách giao việc: Workflow không đọc được file, nên kịch bản gửi cho agent một lời giao việc ngắn: "Đọc file `docs/superpowers/d2/prompt-<vai>.md`… thay các biến như sau: `- {{ID}} = react-07` …". Agent tự đọc prompt. Phần trích dẫn `>` đầu mỗi prompt là ghi chú cho người điều phối.

**Files:**
- Create: `scripts/d2/prompts.test.ts`, `docs/superpowers/d2/schema-viet.json`, `docs/superpowers/d2/schema-kiem.json`, `docs/superpowers/d2/schema-cham.json`, `docs/superpowers/d2/prompt-tim.md`, `docs/superpowers/d2/prompt-viet.md`, `docs/superpowers/d2/prompt-kiem.md`, `docs/superpowers/d2/prompt-nha-tuyen-dung.md`, `docs/superpowers/d2/lo.workflow.js`

- [ ] **Step 1: Viết test trước, file `scripts/d2/prompts.test.ts`**

````ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = new URL('../../docs/superpowers/d2/', import.meta.url);
const doc = (f: string) => readFileSync(new URL(f, DIR), 'utf8');

/** Biến bắt buộc của từng prompt. Sửa prompt mà làm mất biến thì test đỏ. */
const BIEN: Record<string, string[]> = {
  'prompt-tim.md': ['MANG', 'TEN_MANG', 'TANG', 'TIEN_TO_ID', 'SO_MUC', 'NHOM_GOI_Y', 'CAU_DA_CO', 'FILE_BAN_DO', 'NGAY'],
  'prompt-viet.md': ['ID', 'MANG', 'FILE_BAN_DO', 'FILE', 'THU_MUC_REPRO', 'FILE_NHAP_TU_VUNG', 'FILE_GHI_CHU', 'CUNG_LO', 'NGAY', 'VONG', 'BAO_CAO'],
  'prompt-kiem.md': ['ID', 'FILE', 'FILE_KET_QUA', 'VONG', 'NGAY'],
  'prompt-nha-tuyen-dung.md': ['ID', 'FILE', 'FILE_BAN_DO', 'FILE_KET_QUA', 'VONG', 'NGAY'],
};

type Json = { [k: string]: unknown };

/** Mọi object có `required` thì required ⊆ properties (điều kiện Workflow đòi ở schema). */
function kiemRequired(s: unknown, path = '$'): string[] {
  if (!s || typeof s !== 'object') return [];
  const o = s as Json;
  const loi: string[] = [];
  if (Array.isArray(o.required)) {
    const props = Object.keys((o.properties as Json) ?? {});
    for (const r of o.required as string[]) if (!props.includes(r)) loi.push(`${path}.required: ${r}`);
  }
  for (const [k, v] of Object.entries(o)) loi.push(...kiemRequired(v, `${path}.${k}`));
  return loi;
}

describe('prompt 4 vai', () => {
  for (const [file, bien] of Object.entries(BIEN)) {
    it(`${file}: có đủ biến bắt buộc, không có biến lạ`, () => {
      const text = doc(file);
      for (const b of bien) expect(text, `thiếu {{${b}}}`).toContain(`{{${b}}}`);
      const coTrongFile = new Set([...text.matchAll(/\{\{([A-Z_]+)\}\}/g)].map((m) => m[1]));
      expect([...coTrongFile].filter((b) => !bien.includes(b))).toEqual([]);
    });

    it(`${file}: cấm commit, có ràng buộc NFC và ký tự vô hình`, () => {
      const text = doc(file);
      expect(text).toContain('git commit');
      expect(text).toContain('NFC');
      expect(text).toContain('U+200B');
    });
  }

  it('hai vai kiểm không được đọc báo cáo của nhau và ghi chú của người viết', () => {
    expect(doc('prompt-kiem.md')).toMatch(/Không được đọc[\s\S]*viet-\{\{ID\}\}\.md[\s\S]*cham-\{\{ID\}\}\.json/);
    expect(doc('prompt-nha-tuyen-dung.md')).toMatch(/Không được đọc[\s\S]*viet-\{\{ID\}\}\.md[\s\S]*kiem-\{\{ID\}\}\.json/);
  });

  it('vai viết không sửa tu-vung.yaml và chạy kiem-cau', () => {
    const text = doc('prompt-viet.md');
    expect(text).toContain('**không** sửa `content/tu-vung.yaml`');
    expect(text).toContain('npm run kiem-cau -- "{{FILE}}" "{{FILE_NHAP_TU_VUNG}}"');
  });

  it('nhà tuyển dụng: ngưỡng đạt 20/24, không tiêu chí dưới 3, 4 cờ đỏ', () => {
    const text = doc('prompt-nha-tuyen-dung.md');
    expect(text).toContain('`tongDiem` ≥ 20');
    expect(text).toContain('**không** tiêu chí nào dưới 3');
    for (const co of ['bia-giai-thoai-hoac-so-lieu', 'loi-thoi', 'lac-de', 'lech-vi-en']) expect(text).toContain(`\`${co}\``);
  });
});

describe('schema JSON', () => {
  for (const ten of ['schema-viet.json', 'schema-kiem.json', 'schema-cham.json']) {
    it(`${ten}: JSON hợp lệ, gốc là object, required ⊆ properties`, () => {
      const s = JSON.parse(doc(ten)) as Json;
      expect(s.type).toBe('object');
      expect(kiemRequired(s)).toEqual([]);
    });
  }

  it('ví dụ JSON trong prompt kiểm và prompt nhà tuyển dụng có đủ trường bắt buộc ở gốc', () => {
    for (const [prompt, schema] of [
      ['prompt-kiem.md', 'schema-kiem.json'],
      ['prompt-nha-tuyen-dung.md', 'schema-cham.json'],
      ['prompt-viet.md', 'schema-viet.json'],
    ]) {
      const viDu = /## (?:Định dạng đầu ra|Đầu ra)[\s\S]*?```json\n([\s\S]*?)\n```/.exec(doc(prompt))![1].replace('"{{ID}}"', '"x"');
      const obj = JSON.parse(viDu) as Json;
      const s = JSON.parse(doc(schema)) as Json;
      expect(Object.keys(obj).sort(), prompt).toEqual(Object.keys(s.properties as Json).sort());
    }
  });
});

describe('kịch bản lô lo.workflow.js', () => {
  const src = doc('lo.workflow.js');

  it('schema chép trong kịch bản khớp file schema', () => {
    const chep = [...src.matchAll(/\/\*BEGIN (schema-[a-z]+\.json)\*\/([\s\S]*?)\/\*END\*\//g)];
    expect(chep.map((m) => m[1]).sort()).toEqual(['schema-cham.json', 'schema-kiem.json', 'schema-viet.json']);
    for (const [, ten, json] of chep) expect(JSON.parse(json), ten).toEqual(JSON.parse(doc(ten)));
  });

  it('truyền đủ biến của 3 prompt viết/kiểm/nhà tuyển dụng', () => {
    for (const f of ['prompt-viet.md', 'prompt-kiem.md', 'prompt-nha-tuyen-dung.md']) {
      for (const b of BIEN[f]) expect(src, `${f}: ${b}`).toMatch(new RegExp(`\\b${b}\\b\\s*[:,]`));
    }
  });

  // Chạy thử kịch bản với agent giả để kiểm logic điều phối.
  type Opts = { label: string; phase: string; schema: Json };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (...a: string[]) => (...x: unknown[]) => Promise<unknown>;
  const body = src.replace(/^export const meta/m, 'const meta');

  const viet = (id: string, dat = true) => ({
    id, vong: 0, fileCau: `content/cau-hoi/react/${id}.md`, thuMucRepro: '', fileTuVungNhap: '',
    kiemCauDat: dat, kiemCauOutput: dat ? '✓' : '✗', reproDat: true, tomTatSua: '',
  });
  const kiem = (id: string, ketQua = 'DAT') => ({
    id, vong: 0, phienBan: [], ketLuan: ketQua === 'DAT' ? 'DAT' : 'TRUOT', tomTat: '',
    khangDinh: [{ stt: 1, ngonNgu: 'vi', dong: 1, trichBai: 'x', bangChung: 'e1', ketQua, nguon: '', trichNguon: '', lyDo: '', deXuat: '' }],
  });
  const cham = (id: string, diem: number[], coDo: string[] = []) => ({
    id, vong: 0, hoiDon: [], canSua: [], tongDiem: diem.reduce((a, b) => a + b, 0), ketLuan: 'DAT',
    tieuChi: diem.map((d, i) => ({ so: i + 1, ten: `t${i + 1}`, diem: d, canCu: ['x'], lyDo: '' })),
    coDo: coDo.map((loai) => ({ loai, trichBai: 'x', giaiThich: 'y' })),
  });

  /** kichBan(id, vong) trả về [viết, kiểm, chấm] cho vòng đó. */
  async function chay(ids: string[], kichBan: (id: string, vong: number) => [unknown, unknown, unknown]) {
    const goi: { label: string; prompt: string }[] = [];
    const dangViet = new Set<string>();
    let maxDangChay = 0;
    const agent = async (prompt: string, opts: Opts) => {
      goi.push({ label: opts.label, prompt });
      const m = /^(Viết|Kiểm sự thật|Nhà tuyển dụng) (\S+) · vòng (\d)$/.exec(opts.label)!;
      const [, vai, id, vong] = m;
      dangViet.add(id);
      maxDangChay = Math.max(maxDangChay, dangViet.size);
      await new Promise((r) => setTimeout(r, 1));
      const kq = kichBan(id, Number(vong));
      if (vai !== 'Viết') dangViet.delete(id);
      if (vai === 'Viết' && !(kq[0] as { kiemCauDat: boolean }).kiemCauDat) dangViet.delete(id);
      return kq[vai === 'Viết' ? 0 : vai === 'Kiểm sự thật' ? 1 : 2];
    };
    const parallel = async (thunks: (() => Promise<unknown>)[]) => Promise.all(thunks.map((t) => t().catch(() => null)));
    const fn = new AsyncFunction('agent', 'parallel', 'pipeline', 'phase', 'log', 'args', 'budget', body);
    const kq = (await fn(agent, parallel, undefined, () => {}, () => {}, { lo: 1, mang: 'react', ids, ngay: '2026-12-10' }, {})) as {
      tongKet: Record<string, number>;
      ketQua: { id: string; trangThai: string; soVongSua: number; tongDiem?: number }[];
    };
    return { kq, goi, maxDangChay };
  }

  it('đạt ngay vòng 0: 3 agent mỗi câu, prompt trỏ tới file prompt và có biến', async () => {
    const { kq, goi } = await chay(['react-01'], (id) => [viet(id), kiem(id), cham(id, [4, 4, 3, 3, 3, 3])]);
    expect(kq.ketQua).toEqual([expect.objectContaining({ id: 'react-01', trangThai: 'xong', soVongSua: 0, tongDiem: 20 })]);
    expect(goi.map((g) => g.label)).toEqual(['Viết react-01 · vòng 0', 'Kiểm sự thật react-01 · vòng 0', 'Nhà tuyển dụng react-01 · vòng 0']);
    expect(goi[0].prompt).toContain('Đọc file docs/superpowers/d2/prompt-viet.md');
    expect(goi[0].prompt).toContain('- {{FILE}} = content/cau-hoi/react/react-01.md');
    expect(goi[0].prompt).toContain('- {{FILE_NHAP_TU_VUNG}} = content/.nhap/tu-vung-react-01.yaml');
    expect(goi[1].prompt).toContain('- {{FILE_KET_QUA}} = content/.nhap/kiem-react-01.json');
    expect(goi[2].prompt).toContain('- {{FILE_KET_QUA}} = content/.nhap/cham-react-01.json');
  });

  it('trượt vòng 0 (điểm 19), đạt vòng 1: báo cáo vòng trước được đưa cho người viết', async () => {
    const { kq, goi } = await chay(['react-02'], (id, vong) =>
      vong === 0 ? [viet(id), kiem(id), cham(id, [4, 4, 4, 3, 2, 2])] : [viet(id), kiem(id), cham(id, [4, 4, 4, 4, 3, 3])],
    );
    expect(kq.ketQua[0]).toMatchObject({ trangThai: 'xong', soVongSua: 1, tongDiem: 22 });
    const vietVong1 = goi.find((g) => g.label === 'Viết react-02 · vòng 1')!;
    expect(vietVong1.prompt).toContain('"phieuCham"');
    expect(vietVong1.prompt).toContain('"kiemSuThat"');
  });

  it('tiêu chí dưới 3 là trượt dù tổng ≥ 20; cờ đỏ là trượt; khẳng định SAI là trượt', async () => {
    const { kq } = await chay(['a-01', 'a-02', 'a-03'], (id) => {
      if (id === 'a-01') return [viet(id), kiem(id), cham(id, [4, 4, 4, 4, 4, 2])];
      if (id === 'a-02') return [viet(id), kiem(id), cham(id, [4, 4, 4, 4, 4, 4], ['lech-vi-en'])];
      return [viet(id), kiem(id, 'SAI'), cham(id, [4, 4, 4, 4, 4, 4])];
    });
    expect(kq.ketQua.map((r) => [r.id, r.trangThai, r.soVongSua])).toEqual([
      ['a-01', 'can-nguoi-quyet', 2],
      ['a-02', 'can-nguoi-quyet', 2],
      ['a-03', 'can-nguoi-quyet', 2],
    ]);
    expect(kq.tongKet).toEqual({ xong: 0, canNguoiQuyet: 3, loi: 0 });
  });

  it('trượt cả 3 lần viết thì dừng: tối đa 2 vòng sửa, 9 agent', async () => {
    const { kq, goi } = await chay(['b-01'], (id) => [viet(id), kiem(id, 'THIEU_NGUON'), cham(id, [4, 4, 4, 4, 4, 4])]);
    expect(kq.ketQua[0].trangThai).toBe('can-nguoi-quyet');
    expect(goi).toHaveLength(9);
  });

  it('bài nộp chưa qua kiem-cau thì không gọi hai vai kiểm, tính là một vòng', async () => {
    const { kq, goi } = await chay(['c-01'], (id, vong) =>
      vong === 0 ? [viet(id, false), null, null] : [viet(id), kiem(id), cham(id, [4, 4, 3, 3, 3, 3])],
    );
    expect(kq.ketQua[0]).toMatchObject({ trangThai: 'xong', soVongSua: 1 });
    expect(goi.map((g) => g.label)[1]).toBe('Viết c-01 · vòng 1');
  });

  it('tối đa 5 câu chạy cùng lúc, kết quả giữ thứ tự id', async () => {
    const ids = Array.from({ length: 10 }, (_, i) => `react-${String(i + 1).padStart(2, '0')}`);
    const { kq, maxDangChay } = await chay(ids, (id) => [viet(id), kiem(id), cham(id, [4, 4, 4, 4, 4, 4])]);
    expect(maxDangChay).toBeLessThanOrEqual(5);
    expect(maxDangChay).toBe(5);
    expect(kq.ketQua.map((r) => r.id)).toEqual(ids);
    expect(kq.tongKet).toEqual({ xong: 10, canNguoiQuyet: 0, loi: 0 });
  });

  it('args sai thì dừng ngay', async () => {
    const fn = new AsyncFunction('agent', 'parallel', 'pipeline', 'phase', 'log', 'args', 'budget', body);
    await expect(fn(null, null, null, () => {}, () => {}, { lo: 1, mang: 'react', ids: [], ngay: '2026-12-10' }, {})).rejects.toThrow(
      'args phải có dạng',
    );
  });
});
````

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run scripts/d2/prompts.test.ts`
Expected: FAIL với `ENOENT: no such file or directory, open '…docs/superpowers/d2/lo.workflow.js'` (thư mục `docs/superpowers/d2/` chưa có).

- [ ] **Step 3: Tạo ba file schema**

`docs/superpowers/d2/schema-viet.json` (đầu ra có cấu trúc của vai viết; kịch bản dùng `kiemCauDat` và `reproDat` để quyết có gọi hai vai kiểm hay không):

```json
{
  "type": "object",
  "properties": {
    "id": {
      "type": "string"
    },
    "vong": {
      "type": "integer",
      "minimum": 0,
      "maximum": 2
    },
    "fileCau": {
      "type": "string"
    },
    "thuMucRepro": {
      "type": "string"
    },
    "fileTuVungNhap": {
      "type": "string"
    },
    "kiemCauDat": {
      "type": "boolean"
    },
    "kiemCauOutput": {
      "type": "string"
    },
    "reproDat": {
      "type": "boolean"
    },
    "tomTatSua": {
      "type": "string"
    }
  },
  "required": [
    "id",
    "vong",
    "fileCau",
    "thuMucRepro",
    "fileTuVungNhap",
    "kiemCauDat",
    "kiemCauOutput",
    "reproDat",
    "tomTatSua"
  ],
  "additionalProperties": false
}
```

`docs/superpowers/d2/schema-kiem.json` (spec mục 6, file `content/.nhap/kiem-<id>.json`):

```json
{
  "type": "object",
  "properties": {
    "id": {
      "type": "string"
    },
    "vong": {
      "type": "integer",
      "minimum": 0,
      "maximum": 2
    },
    "khangDinh": {
      "type": "array",
      "minItems": 1,
      "items": {
        "type": "object",
        "properties": {
          "stt": {
            "type": "integer",
            "minimum": 1
          },
          "ngonNgu": {
            "type": "string",
            "enum": [
              "vi",
              "en"
            ]
          },
          "dong": {
            "type": "integer",
            "minimum": 1
          },
          "trichBai": {
            "type": "string",
            "minLength": 1
          },
          "bangChung": {
            "type": "string"
          },
          "ketQua": {
            "type": "string",
            "enum": [
              "DAT",
              "SAI",
              "THIEU_NGUON",
              "LECH_VI_EN"
            ]
          },
          "nguon": {
            "type": "string"
          },
          "trichNguon": {
            "type": "string"
          },
          "lyDo": {
            "type": "string"
          },
          "deXuat": {
            "type": "string"
          }
        },
        "required": [
          "stt",
          "ngonNgu",
          "dong",
          "trichBai",
          "bangChung",
          "ketQua",
          "nguon",
          "trichNguon",
          "lyDo",
          "deXuat"
        ],
        "additionalProperties": false
      }
    },
    "phienBan": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "trichBai": {
            "type": "string"
          },
          "vanDe": {
            "type": "string"
          },
          "nguonHienHanh": {
            "type": "string",
            "pattern": "^https://"
          }
        },
        "required": [
          "trichBai",
          "vanDe",
          "nguonHienHanh"
        ],
        "additionalProperties": false
      }
    },
    "ketLuan": {
      "type": "string",
      "enum": [
        "DAT",
        "TRUOT"
      ]
    },
    "tomTat": {
      "type": "string"
    }
  },
  "required": [
    "id",
    "vong",
    "khangDinh",
    "phienBan",
    "ketLuan",
    "tomTat"
  ],
  "additionalProperties": false
}
```

`docs/superpowers/d2/schema-cham.json` (spec mục 7, file `content/.nhap/cham-<id>.json`):

```json
{
  "type": "object",
  "properties": {
    "id": {
      "type": "string"
    },
    "vong": {
      "type": "integer",
      "minimum": 0,
      "maximum": 2
    },
    "tieuChi": {
      "type": "array",
      "minItems": 6,
      "maxItems": 6,
      "items": {
        "type": "object",
        "properties": {
          "so": {
            "type": "integer",
            "minimum": 1,
            "maximum": 6
          },
          "ten": {
            "type": "string"
          },
          "diem": {
            "type": "integer",
            "minimum": 1,
            "maximum": 4
          },
          "canCu": {
            "type": "array",
            "minItems": 1,
            "items": {
              "type": "string",
              "minLength": 1
            }
          },
          "lyDo": {
            "type": "string"
          }
        },
        "required": [
          "so",
          "ten",
          "diem",
          "canCu",
          "lyDo"
        ],
        "additionalProperties": false
      }
    },
    "hoiDon": {
      "type": "array",
      "minItems": 3,
      "maxItems": 3,
      "items": {
        "type": "object",
        "properties": {
          "cauHoi": {
            "type": "string",
            "minLength": 1
          },
          "traLoiDuoc": {
            "type": "boolean"
          },
          "doanTraLoi": {
            "type": "string",
            "minLength": 1
          }
        },
        "required": [
          "cauHoi",
          "traLoiDuoc",
          "doanTraLoi"
        ],
        "additionalProperties": false
      }
    },
    "coDo": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "loai": {
            "type": "string",
            "enum": [
              "bia-giai-thoai-hoac-so-lieu",
              "loi-thoi",
              "lac-de",
              "lech-vi-en"
            ]
          },
          "trichBai": {
            "type": "string"
          },
          "giaiThich": {
            "type": "string"
          }
        },
        "required": [
          "loai",
          "trichBai",
          "giaiThich"
        ],
        "additionalProperties": false
      }
    },
    "canSua": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "viTri": {
            "type": "string"
          },
          "viec": {
            "type": "string"
          }
        },
        "required": [
          "viTri",
          "viec"
        ],
        "additionalProperties": false
      }
    },
    "tongDiem": {
      "type": "integer",
      "minimum": 6,
      "maximum": 24
    },
    "ketLuan": {
      "type": "string",
      "enum": [
        "DAT",
        "TRUOT"
      ]
    }
  },
  "required": [
    "id",
    "vong",
    "tieuChi",
    "hoiDon",
    "coDo",
    "canSua",
    "tongDiem",
    "ketLuan"
  ],
  "additionalProperties": false
}
```

- [ ] **Step 4: Tạo `docs/superpowers/d2/prompt-tim.md`**

````markdown
# Prompt vai Tìm câu hỏi (bước 0: bản đồ chủ đề)

> Mẫu dùng chung cho mọi mảng. Người điều phối thay các biến `{{…}}` rồi giao cho một agent (Opus, có WebSearch/WebFetch).
> Biến: `{{MANG}}` id mảng trong `content/mang.yaml` · `{{TEN_MANG}}` tên tiếng Việt · `{{TANG}}` tầng mặc định ·
> `{{TIEN_TO_ID}}` tiền tố id (ví dụ `react`, `js`) · `{{SO_MUC}}` số mục mong muốn · `{{NHOM_GOI_Y}}` danh sách nhóm gợi ý ·
> `{{CAU_DA_CO}}` danh sách id câu đã có kèm tiêu đề · `{{FILE_BAN_DO}}` file cần tạo · `{{NGAY}}` ngày hôm nay (YYYY-MM-DD).

## Vai

Bạn là một Lead Frontend đã phỏng vấn nhiều ứng viên Senior và đã tự xử lý sự cố production ở mảng **{{TEN_MANG}}** (`{{MANG}}`). Việc của bạn là lập **bản đồ chủ đề**: danh sách khoảng {{SO_MUC}} tình huống mà một vòng phỏng vấn kỹ thuật Senior thật sự có thể hỏi, đủ rộng để người ôn không bị bất ngờ. Bạn **không** viết câu hỏi hay đáp án.

Repo: `d:\Data\Tài liệu ôn tập\frontend-interview-questions`. Hôm nay là {{NGAY}}.

## Đầu vào

- Mảng: `{{MANG}}`, tầng mặc định `{{TANG}}`.
- Các câu đã có trong repo (không đặt lại id này, có thể dùng làm `lien-quan`):

{{CAU_DA_CO}}

- Nhóm chủ đề gợi ý (được thêm, gộp, đổi tên; mỗi nhóm có ít nhất 1 mục, nhóm quan trọng có 3–4 mục):

{{NHOM_GOI_Y}}

## Việc phải làm

1. Đọc `docs/superpowers/specs/2026-12-02-d2-noi-dung-react-js-design.md` mục 1–4 và `content/mang.yaml` để hiểu phạm vi.
2. Với từng nhóm, liệt kê các tình huống production mà Senior phải xử lý được. Mỗi tình huống phải buộc người trả lời **chẩn đoán, đánh đổi hoặc thiết kế**. Loại bỏ câu chỉ cần học thuộc định nghĩa.
3. Với **mỗi** mục, tìm ít nhất một **dấu vết kiểm được** chứng minh chủ đề có thật ở tầm Senior. Dấu vết hợp lệ:
   - đề hoặc bài chia sẻ phỏng vấn công khai (blog kỹ thuật của công ty, bài viết có tác giả, repo câu hỏi phỏng vấn có uy tín);
   - issue, changelog, RFC hoặc postmortem của React, Node, V8, TypeScript, trình duyệt;
   - tài liệu chính thức cảnh báo về chính lỗi đó (react.dev, nodejs.org, developer.mozilla.org, tc39.es, typescriptlang.org, v8.dev, web.dev).
4. **Mở từng URL bằng WebFetch trước khi ghi vào file.** Chỉ ghi URL bạn đã mở được và thấy trang nói đúng điều bạn ghi trong `ghi-chu`. **Cấm bịa link, cấm đoán URL, cấm ghép anchor `#…` chưa thấy trên trang.** Không tìm được dấu vết thì ghi `loai: chua-kiem` kèm lý do trong `ghi-chu`. Người dùng sẽ quyết có giữ mục đó hay không.
5. Đặt id theo dạng `{{TIEN_TO_ID}}-NN` (hai chữ số, bắt đầu từ `{{TIEN_TO_ID}}-01`), duy nhất, không trùng id trong danh sách câu đã có.
6. Sắp mục theo thứ tự nên viết: nền tảng trước, mục dựa trên mục khác sau. Lô 1 là 10 mục đầu, lô 2 là 10 mục tiếp, lô 3 là phần còn lại.
7. Ghi `lien-quan` cho các mục có quan hệ thật (một mục là tiền đề hoặc là hướng đào sâu của mục kia). Chỉ dùng id có trong bản đồ này, trong các bản đồ đã có ở `content/ban-do/`, hoặc trong danh sách câu đã có.
8. Tạo file `{{FILE_BAN_DO}}` đúng định dạng dưới đây, rồi chạy `npm run content`. Lệnh phải in `✓ Nội dung hợp lệ`. Có lỗi `[ban-do]` thì sửa theo `file:dòng` và chạy lại.

## Định dạng file `{{FILE_BAN_DO}}`

```yaml
# Bản đồ chủ đề mảng {{MANG}}. Lập ngày {{NGAY}}. Spec D2 mục 4.
- id: {{TIEN_TO_ID}}-01
  tang: {{TANG}}                 # sau | vung | khai-niem
  nhom: ten-nhom-viet-thuong     # chữ thường, số, gạch ngang
  tinh-huong: "Gợi ý tình huống production, một hai câu. Không phải số liệu đã đo."
  vi-sao-senior: "Vì sao câu này phân biệt Senior với Mid: phải chẩn đoán gì, đánh đổi gì."
  dau-vet:
    - loai: nguon                # nguon | chua-kiem
      url: https://...           # bắt buộc với nguon, phải là https://
      ghi-chu: "Trang này nói gì, liên quan thế nào tới tình huống"
  lien-quan: []                  # id trong bản đồ hoặc câu đã có
  trang-thai: cho-viet           # luôn là cho-viet khi tạo mới
```

Quy tắc (build kiểm, lỗi là dừng):

- Mỗi mục có đủ 8 trường như trên, không thêm trường lạ. `dau-vet` có ít nhất một phần tử, mỗi phần tử có `ghi-chu`.
- `url` bắt đầu bằng `https://`.
- id duy nhất trong mọi bản đồ và không trùng câu đã có.
- `lien-quan` trỏ tới id có thật (bản đồ hoặc câu đã có), không trỏ về chính mục.
- Chuỗi có dấu `:` hoặc `#` phải đặt trong ngoặc kép.

## Ràng buộc

- `tinh-huong` là **gợi ý**: không viết như giai thoại có thật ("ở công ty tôi…"), không đưa số liệu như thể đã đo.
- Phiên bản hiện hành: React 19, Node bản LTS đang được hỗ trợ (xem https://nodejs.org/en/about/previous-releases), ECMAScript và TypeScript bản mới nhất. Không chọn chủ đề chỉ còn đúng với API đã deprecated (ví dụ class lifecycle `componentWillMount`, `ReactDOM.render`), trừ khi chính tình huống là chuyện nâng cấp khỏi API cũ.
- Văn bản tiếng Việt chuẩn Unicode NFC, không có ký tự vô hình (U+200B–U+200F, U+202A–U+202E, U+2060–U+2064, U+FEFF, U+00AD). Không có HTML thô.
- Chỉ được tạo hoặc sửa đúng file `{{FILE_BAN_DO}}`. Không sửa file khác. **Không** `git add`, `git commit`, `git push`. Không cài gói.

## Đầu ra

Sau khi `npm run content` qua, trả về đúng ba phần, ngắn gọn:

1. Bảng `| id | nhom | tinh-huong (rút gọn) | loại dấu vết |` theo thứ tự trong file.
2. Danh sách mục `chua-kiem` kèm lý do, để người dùng quyết.
3. Nhóm gợi ý nào bạn đã gộp, đổi tên hoặc bỏ, và vì sao.
````

- [ ] **Step 5: Tạo `docs/superpowers/d2/prompt-viet.md`**

`````markdown
# Prompt vai Viết

> Mẫu dùng chung cho mọi câu. Kịch bản lô (`docs/superpowers/d2/lo.workflow.js`) thay các biến `{{…}}`.
> Biến: `{{ID}}` id câu · `{{MANG}}` id mảng · `{{FILE_BAN_DO}}` file bản đồ chứa mục `{{ID}}` · `{{FILE}}` file câu cần viết ·
> `{{THU_MUC_REPRO}}` thư mục repro của câu · `{{FILE_NHAP_TU_VUNG}}` file thuật ngữ nháp · `{{FILE_GHI_CHU}}` ghi chú riêng của người viết ·
> `{{CUNG_LO}}` id các câu cùng lô · `{{NGAY}}` ngày cập nhật (YYYY-MM-DD) · `{{VONG}}` 0 là viết mới, 1–2 là vòng sửa ·
> `{{BAO_CAO}}` báo cáo kiểm sự thật và phiếu chấm của vòng trước (rỗng ở vòng 0).

## Vai

Bạn là một Senior Frontend đã thực chiến, viết **một** câu ôn phỏng vấn cho người sắp phỏng vấn vị trí Senior. Bạn viết như người đã tự đo, tự sửa sự cố này ngoài production, không viết kiểu sách giáo khoa. Mọi khẳng định kiểm chứng được đều phải có nguồn hoặc repro.

Repo: `d:\Data\Tài liệu ôn tập\frontend-interview-questions`. Câu: **{{ID}}**, mảng `{{MANG}}`. Vòng: **{{VONG}}**.

## Đầu vào

- Mục `id: {{ID}}` trong `{{FILE_BAN_DO}}`: `tinh-huong`, `vi-sao-senior`, `dau-vet`, `lien-quan`, `tang`.
- Khuôn và 8 quy tắc: `docs/superpowers/specs/2026-11-26-nen-tang-on-tap-design.md` mục 4–5, và `README.md` phần "Viết một câu hỏi mới".
- Câu mẫu: `content/cau-hoi/hieu-nang/perf-03.md` (repro trình duyệt), `content/cau-hoi/ai-features/ai-01.md` (repro Node `content/repro/ai-01/run.mjs`).
- Từ vựng đã có: `content/tu-vung.yaml`.
- Câu cùng lô (được phép đưa vào `lien-quan`): {{CUNG_LO}}
- Báo cáo vòng trước (chỉ có khi `{{VONG}}` ≥ 1):

```json
{{BAO_CAO}}
```

## Việc phải làm

1. **Đọc** mục bản đồ, spec, README, hai câu mẫu. Mở các `dau-vet` của mục để hiểu vì sao chủ đề này ở tầm Senior.
2. **Nghiên cứu nguồn.** Dùng tài liệu chính thức: react.dev, nodejs.org/docs, developer.mozilla.org, tc39.es, typescriptlang.org, v8.dev, web.dev, html.spec.whatwg.org, GitHub của facebook/react hay nodejs/node. Mở từng URL bằng WebFetch **trước khi** dẫn. Chép đoạn nguyên văn ủng hộ mỗi khẳng định vào `{{FILE_GHI_CHU}}`. Không dẫn URL bạn chưa mở được. Không tự ghép anchor `#…` chưa thấy trên trang.
3. **Repro 🧪.** Khẳng định về hành vi chạy hoặc đo được (thứ tự event loop, số lần render, closure giữ tham chiếu, rò rỉ bộ nhớ, thứ tự cleanup của effect…) thì ưu tiên làm repro trong `{{THU_MUC_REPRO}}`:
   - Repro Node: `run.mjs` **tự kiểm tra** kết quả, đúng kỳ vọng thì thoát 0, sai thì in `✗ …` lý do và thoát 1. Chạy được trong 60 giây, không cần mạng, tất định (không phụ thuộc thời gian máy; nếu có ngưỡng thời gian thì để biên rộng). Chỉ import module có sẵn của Node hoặc gói đã có trong `package.json` của repo (`react`, `react-dom`, `jsdom`…). Không cài gói mới.
   - Repro trình duyệt: `index.html` mở thẳng được qua `file://`, không cần build.
   - Mọi repro có `README.md` với đúng ba mục `## Mục đích`, `## Lệnh chạy`, `## Kết quả kỳ vọng`, cộng mục `## Output mẫu` ghi output bạn đã thấy thật, kèm phiên bản Node.
   - Chạy repro Node: `node {{THU_MUC_REPRO}}/run.mjs`, phải thoát 0. Chạy thêm một lần sửa tạm code cho sai để chắc repro thoát 1 khi sai, rồi trả lại như cũ.
4. **Viết `{{FILE}}`** theo khuôn:
   - Frontmatter: `id: {{ID}}`, `mang: {{MANG}}`, `tang` lấy từ mục bản đồ, `tags` 3–6 từ khóa chữ thường, `lien-quan` **chỉ** gồm id câu đã có trong `content/cau-hoi/` hoặc trong {{CUNG_LO}} (các liên kết khác để lại trong bản đồ), `cap-nhat: {{NGAY}}`.
   - Khối `:::vi`, `:::en`, `:::bang-chung`. Mỗi khối ngôn ngữ có đúng một tiêu đề `#` rồi đúng 8 mục `##`, đúng tên và thứ tự: Tình huống · Câu hỏi · Sơ đồ · Cách xử lý · Bẫy: cách sửa hiển nhiên mà sai · Đánh đổi · Câu đào sâu · Trả lời mẫu 60 giây (EN: Scenario · Question · Diagram · How to approach it · Trap: the obvious fix that is wrong · Trade-offs · Follow-up questions · 60-second model answer). Không có chữ giữa `#` và `##` đầu tiên. Tiêu đề không chứa `{eN}` hay `[[…]]`.
   - **Tình huống:** trình bày là tình huống ("Giả sử…", "Đề bài:…"). Số liệu giả định của đề gắn một bằng chứng `chua-kiem` có `ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.` (như `e15` của perf-03).
   - **Cách xử lý:** đi theo trình tự **đo → khoanh vùng → sửa → kiểm lại**, nêu công cụ cụ thể (React DevTools Profiler, Performance panel, Memory panel heap snapshot, `node --inspect`, `--cpu-prof`, `performance.now()`, `PerformanceObserver`…).
   - **Bẫy:** cách sửa mà một Mid-level hay chọn, và **vì sao** nó sai hoặc không đủ. Không dựng người rơm.
   - **Đánh đổi:** khi nào **không** nên dùng giải pháp chính, và cái giá phải trả.
   - **Câu đào sâu:** 3–5 câu hỏi dồn, mỗi câu kèm ý trả lời ngắn có nguồn.
   - **Trả lời mẫu 60 giây:** đoạn văn nói được thành lời, khoảng 120–160 từ ở bản EN, không gạch đầu dòng, không code, có cấu trúc (vấn đề → cách đo → cách sửa → đánh đổi).
   - **Sơ đồ:** ít nhất một khối ```` ```mermaid ```` mỗi ngôn ngữ, số sơ đồ hai khối bằng nhau, nhãn đúng ngôn ngữ của khối. Nhãn có `()`, `{}`, `/`, `:` thì đặt trong ngoặc kép, ví dụ `A["useEffect(() => …)"]`. Không dùng `;` trong nhãn. Không đặt id node là `end`. Trong `sequenceDiagram`, participant có tên dài thì dùng `participant S as Server`.
   - Hai bản VI và EN nói **cùng một nội dung**, cùng con số, cùng `{eN}`.
   - `[[Thuật ngữ]]` cho thuật ngữ cần giải nghĩa, phân biệt hoa thường. Dùng lại tên đã có trong `content/tu-vung.yaml` nếu đúng nghĩa.
5. **Bằng chứng.** Mỗi khẳng định kỹ thuật kiểm chứng được (hành vi API, thứ tự xử lý, ngưỡng, định nghĩa) có `{eN}` ngay trong câu, đặt **trước** dấu chấm. Ba loại: `chay` (`repro: repro/{{ID}}/`), `nguon` (`url: https://…`, nên có `ghi-chu` nói trang đó khẳng định gì), `chua-kiem` (bắt buộc `ghi-chu` nêu vì sao chưa kiểm). Nhận định kinh nghiệm chung dùng `chua-kiem`. Mọi bằng chứng phải được dùng ít nhất một lần.
6. **Thuật ngữ mới** ghi vào `{{FILE_NHAP_TU_VUNG}}` (tạo nếu chưa có), **không** sửa `content/tu-vung.yaml`. Định dạng giống `tu-vung.yaml`, kiểu khối:

   ```yaml
   Stale closure:
     vi: Closure giữ giá trị của lần render cũ nên đọc phải state đã lỗi thời
     en: A closure that captured values from an earlier render and reads outdated state
     phat-am: /steɪl ˈkloʊʒər/
     vi-du: "The interval callback read a stale closure and always saw count = 0."
   ```

   Bắt buộc `vi`, `en`, `phat-am` (IPA); tùy chọn `day-du`, `vi-du`. Chuỗi có `:` hoặc `#` đặt trong ngoặc kép. Thuật ngữ đã có trong `tu-vung.yaml` thì **không** chép lại. Mỗi thuật ngữ trong file nháp phải được dùng ít nhất một lần bằng `[[…]]`.
7. **Kiểm trước khi nộp.** Chạy:

   ```bash
   npm run kiem-cau -- "{{FILE}}" "{{FILE_NHAP_TU_VUNG}}"
   ```

   (Không có thuật ngữ mới thì bỏ tham số thứ hai.) Lặp lại cho tới khi in `✓ Câu hợp lệ`. Lệnh này chạy đủ 8 quy tắc nội dung và parse thử mọi sơ đồ Mermaid, không ghi file nào.
8. **Ghi chú riêng** vào `{{FILE_GHI_CHU}}`: lý do chọn cách trình bày, đoạn nguyên văn của từng nguồn, những điểm bạn chưa chắc. Hai vai kiểm **không** được đọc file này.

### Ở vòng sửa (`{{VONG}}` ≥ 1)

- Đọc `{{BAO_CAO}}`. Xử lý **mọi** khẳng định có `ketQua` khác `DAT`, mọi mục `phienBan`, mọi `coDo`, mọi việc trong `canSua`, và mọi tiêu chí dưới 3 điểm.
- Với khẳng định SAI hoặc THIEU_NGUON: viết lại cho khớp nguồn, thay bằng nguồn tốt hơn đã mở được, hoặc hạ xuống `chua-kiem` kèm lý do. Có con số mà không còn nguồn thì bỏ con số.
- Với LECH_VI_EN: sửa cả hai bản cho nói cùng một điều.
- Nếu chắc chắn một mục trong báo cáo sai, đừng lờ đi. Hãy viết câu văn rõ hơn và dẫn nguồn trực tiếp hơn để vòng kiểm sau thấy, rồi ghi lý do vào `{{FILE_GHI_CHU}}`. Hai vai kiểm sẽ kiểm lại từ đầu.
- Chạy lại bước 7.

## Ràng buộc

- **Không bịa giai thoại.** Không viết "ở công ty tôi", "tôi từng". Tình huống là tình huống.
- **Quy tắc con số:** câu có số kèm đơn vị (ms, s, giây, phút, %, KB, MB, GB, KiB, MiB, GiB, fps, req/s, milliseconds, seconds, minutes, phần trăm, percent…) phải có `{eN}` trong cùng câu, trước dấu chấm. Mỗi dòng gạch đầu dòng là một câu.
- **Không HTML thô** trong văn xuôi: thẻ HTML phải nằm trong backtick, ví dụ `` `<input>` ``.
- **Phiên bản hiện hành:** React 19 (repo dùng `react@^19.3`), Node bản LTS đang được hỗ trợ (https://nodejs.org/en/about/previous-releases), ECMAScript bản mới nhất (https://tc39.es/ecma262/), TypeScript bản ổn định mới nhất. Không khuyên dùng API đã deprecated; nếu nhắc tới API cũ thì nói rõ là cũ và thay bằng gì.
- Văn bản là Unicode **NFC**, không có ký tự vô hình (U+200B–U+200F, U+202A–U+202E, U+2060–U+2064, U+FEFF, U+00AD).
- Chỉ được tạo hoặc sửa: `{{FILE}}`, mọi file trong `{{THU_MUC_REPRO}}/`, `{{FILE_NHAP_TU_VUNG}}`, `{{FILE_GHI_CHU}}`. **Không** sửa `content/tu-vung.yaml`, bản đồ, câu khác, `package.json`. **Không** đọc hay sửa file `.nhap/` của câu khác.
- **Không** `git add`, `git commit`, `git push`. Không cài gói.

## Đầu ra

Trả về đúng object theo schema `docs/superpowers/d2/schema-viet.json`:

```json
{
  "id": "{{ID}}",
  "vong": 0,
  "fileCau": "content/cau-hoi/react/react-07.md",
  "thuMucRepro": "content/repro/react-07",
  "fileTuVungNhap": "content/.nhap/tu-vung-react-07.yaml",
  "kiemCauDat": true,
  "kiemCauOutput": "✓ Câu hợp lệ: qua đủ quy tắc nội dung và parse được mọi sơ đồ Mermaid (không ghi file nào)",
  "reproDat": true,
  "tomTatSua": ""
}
```

- `thuMucRepro`, `fileTuVungNhap`: chuỗi rỗng `""` nếu không có.
- `reproDat`: `true` nếu không có `run.mjs` hoặc `run.mjs` thoát 0.
- `tomTatSua`: ở vòng sửa, liệt kê ngắn từng mục báo cáo đã xử lý thế nào; vòng 0 để `""`.
`````

- [ ] **Step 6: Tạo `docs/superpowers/d2/prompt-kiem.md`**

````markdown
# Prompt vai Kiểm sự thật

> Mẫu dùng chung cho mọi câu. Kịch bản lô thay các biến `{{…}}`.
> Biến: `{{ID}}` id câu · `{{FILE}}` file câu · `{{FILE_KET_QUA}}` nơi ghi báo cáo (`content/.nhap/kiem-<id>.json`) ·
> `{{VONG}}` vòng hiện tại (0–2) · `{{NGAY}}` ngày hôm nay (YYYY-MM-DD).

## Vai

Bạn là người kiểm chứng sự thật, độc lập và khó tính. Bạn không biết ai viết câu này và vì sao họ viết vậy; bạn chỉ tin vào nguồn gốc và kết quả chạy. Mục tiêu là tìm **mọi** khẳng định sai, thiếu nguồn, lỗi thời, hoặc hai bản ngôn ngữ nói khác nhau.

Repo: `d:\Data\Tài liệu ôn tập\frontend-interview-questions`. Câu: **{{ID}}**, file `{{FILE}}`. Vòng: {{VONG}}. Hôm nay là {{NGAY}}.

## Được đọc, không được đọc

- Được đọc: `{{FILE}}`; thư mục repro mà bằng chứng `chay` trỏ tới (`content/repro/{{ID}}/`); `content/tu-vung.yaml`; `content/.nhap/tu-vung-{{ID}}.yaml` (thuật ngữ nháp của câu, nếu có); mọi trang web cần để kiểm.
- **Không được đọc** bất kỳ file nào khác trong `content/.nhap/`, đặc biệt `viet-{{ID}}.md` (ghi chú của người viết), `cham-{{ID}}.json` (phiếu chấm của nhà tuyển dụng), và báo cáo kiểm của vòng trước. Hãy kiểm lại từ đầu như lần đầu thấy câu này.
- Không sửa file câu, repro hay từ vựng. Chỉ được ghi `{{FILE_KET_QUA}}`.

## Định dạng câu (để đọc đúng)

Khối `:::vi` và `:::en` là văn xuôi. `{eN}` trỏ tới mục `id: eN` trong khối `:::bang-chung`. `loai: nguon` có `url`; `loai: chay` có `repro: repro/<id>/` (thư mục `content/repro/<id>/`); `loai: chua-kiem` là nhận định chưa kiểm, có `ghi-chu`. `[[X]]` là thuật ngữ trong từ vựng.

## Việc phải làm

1. **Tách khẳng định.** Đi qua từng câu văn của cả hai khối `vi` và `en` (mọi mục, kể cả Câu đào sâu và Trả lời mẫu). Mỗi câu nêu một sự thật kiểm chứng được (hành vi API, thứ tự xử lý, ngưỡng, định nghĩa, con số, phiên bản) là một khẳng định. Một câu văn có hai ý thì tách hai khẳng định. Ghi số dòng trong file.
2. **Đối chiếu từng khẳng định:**
   - Có `{eN}` loại `nguon`: mở `url` bằng WebFetch. Tìm đoạn trên trang ủng hộ đúng khẳng định đó, chép **nguyên văn** vào `trichNguon`. URL chết, chuyển hướng sang trang khác chủ đề, hoặc trang không nói điều đó thì là `THIEU_NGUON`. Trang nói khác điều câu văn khẳng định thì là `SAI`. Có anchor `#…` thì kiểm anchor trỏ đúng mục.
   - Có `{eN}` loại `chay`: đọc `README.md` của repro. Có `run.mjs` thì chạy `node content/repro/{{ID}}/run.mjs` và chép output vào `trichNguon`. Kiểm output có ủng hộ đúng khẳng định không (con số, chiều so sánh, điều kiện). Repro chạy tay (trình duyệt) thì đọc code và README, đánh giá xem nó có đo đúng điều được khẳng định không; không chắc thì ghi rõ trong `lyDo`.
   - Có `{eN}` loại `chua-kiem`: câu văn phải thật sự là nhận định kinh nghiệm hoặc số liệu giả định của đề bài. Nếu nó khẳng định chắc chắn một hành vi API hay một con số thật mà không có nguồn thì là `THIEU_NGUON`; nếu bạn tìm được nguồn chính thức thì đề xuất trong `deXuat`.
   - Không có `{eN}` mà khẳng định sự thật kiểm chứng được: `THIEU_NGUON`, kèm nguồn đề xuất nếu tìm được.
   - Khẳng định ở bản `vi` và `en` không khớp nhau (khác ý, khác số, một bên có một bên không): `LECH_VI_EN`. Ghi khẳng định ở bản nào thiếu hoặc lệch.
   - Đúng và nguồn ủng hộ: `DAT`.
3. **Kiểm phiên bản.** Nguồn và lời khuyên phải đúng với bản hiện hành: React 19 (react.dev, không phải legacy.reactjs.org), Node bản LTS đang được hỗ trợ (https://nodejs.org/en/about/previous-releases), ECMAScript bản mới nhất, TypeScript bản ổn định mới nhất. API đã deprecated, hành vi đã đổi ở bản mới, hay tài liệu cũ bị dẫn như tài liệu hiện hành: ghi vào `phienBan` kèm nguồn hiện hành.
4. **Kiểm thêm:** thuật ngữ nháp trong `content/.nhap/tu-vung-{{ID}}.yaml` định nghĩa đúng không (sai thì thêm một khẳng định `SAI` trỏ vào thuật ngữ đó); có giai thoại cá nhân bịa ("ở công ty tôi", "tôi từng") không (có thì thêm một khẳng định `SAI` với `lyDo` "giai thoại không kiểm chứng").
5. **Ghi kết quả** vào `{{FILE_KET_QUA}}` (JSON UTF-8, đúng schema `docs/superpowers/d2/schema-kiem.json`), rồi trả về **đúng object đó**.

## Tiêu chí đạt

`ketLuan` là `"DAT"` khi và chỉ khi **mọi** khẳng định có `ketQua` là `"DAT"` **và** `phienBan` rỗng. Còn lại là `"TRUOT"`. Kịch bản lô tự tính lại điều này từ dữ liệu, nên hãy ghi đúng sự thật, đừng làm tròn.

## Ràng buộc

- Không đánh `DAT` nếu chưa tự mở nguồn hoặc tự chạy repro. Không suy đoán nội dung trang.
- Trích dẫn nguyên văn, không diễn giải. Trích ngắn (tối đa khoảng 300 ký tự), đủ để người khác tìm thấy trên trang.
- Không HTML thô trong chuỗi bạn viết. Văn bản NFC, không ký tự vô hình (U+200B–U+200F, U+202A–U+202E, U+2060–U+2064, U+FEFF, U+00AD).
- **Không** sửa file nào ngoài `{{FILE_KET_QUA}}`. **Không** `git add`, `git commit`, `git push`. Không cài gói.

## Định dạng đầu ra (`{{FILE_KET_QUA}}`)

Schema: `docs/superpowers/d2/schema-kiem.json`. Ví dụ:

```json
{
  "id": "react-07",
  "vong": 0,
  "khangDinh": [
    {
      "stt": 1,
      "ngonNgu": "vi",
      "dong": 14,
      "trichBai": "useMemo chỉ là tối ưu hiệu năng, React có thể bỏ giá trị đã nhớ {e3}.",
      "bangChung": "e3",
      "ketQua": "DAT",
      "nguon": "https://react.dev/reference/react/useMemo",
      "trichNguon": "You should only rely on useMemo as a performance optimization.",
      "lyDo": "",
      "deXuat": ""
    },
    {
      "stt": 2,
      "ngonNgu": "en",
      "dong": 88,
      "trichBai": "React re-renders every child on each keystroke.",
      "bangChung": "",
      "ketQua": "THIEU_NGUON",
      "nguon": "",
      "trichNguon": "",
      "lyDo": "Khẳng định hành vi render nhưng không có {eN}; bản vi tương ứng ở dòng 20 có {e4}.",
      "deXuat": "Thêm {e4} vào câu này cho khớp bản vi."
    }
  ],
  "phienBan": [
    {
      "trichBai": "Dùng ReactDOM.render để gắn app.",
      "vanDe": "ReactDOM.render đã bị gỡ ở React 19.",
      "nguonHienHanh": "https://react.dev/blog/2024/04/25/react-19-upgrade-guide"
    }
  ],
  "ketLuan": "TRUOT",
  "tomTat": "2 khẳng định: 1 đạt, 1 thiếu nguồn; 1 lỗi phiên bản."
}
```

Ý nghĩa các trường:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `id` | string | `{{ID}}` |
| `vong` | integer 0–2 | `{{VONG}}` |
| `khangDinh[].stt` | integer ≥ 1 | Số thứ tự |
| `khangDinh[].ngonNgu` | `"vi"` \| `"en"` | Khối chứa khẳng định |
| `khangDinh[].dong` | integer ≥ 1 | Dòng trong `{{FILE}}` |
| `khangDinh[].trichBai` | string | Câu văn nguyên văn trong bài |
| `khangDinh[].bangChung` | string | `"eN"` hoặc `""` nếu không có |
| `khangDinh[].ketQua` | `"DAT"` \| `"SAI"` \| `"THIEU_NGUON"` \| `"LECH_VI_EN"` | Kết quả |
| `khangDinh[].nguon` | string | URL hoặc `content/repro/<id>/run.mjs` đã kiểm; `""` nếu không có |
| `khangDinh[].trichNguon` | string | Nguyên văn trên nguồn hoặc output repro; `""` nếu không có |
| `khangDinh[].lyDo` | string | Vì sao không đạt; `""` khi `DAT` |
| `khangDinh[].deXuat` | string | Cách sửa cụ thể; `""` khi `DAT` |
| `phienBan[]` | object | Lỗi thời: `trichBai`, `vanDe`, `nguonHienHanh` (URL https) |
| `ketLuan` | `"DAT"` \| `"TRUOT"` | Theo tiêu chí đạt ở trên |
| `tomTat` | string | Một câu: số khẳng định theo từng kết quả |
````

- [ ] **Step 7: Tạo `docs/superpowers/d2/prompt-nha-tuyen-dung.md`**

````markdown
# Prompt vai Nhà tuyển dụng

> Mẫu dùng chung cho mọi câu. Kịch bản lô thay các biến `{{…}}`.
> Biến: `{{ID}}` id câu · `{{FILE}}` file câu · `{{FILE_BAN_DO}}` file bản đồ chứa mục `{{ID}}` ·
> `{{FILE_KET_QUA}}` nơi ghi phiếu chấm (`content/.nhap/cham-<id>.json`) · `{{VONG}}` vòng hiện tại (0–2) · `{{NGAY}}` ngày hôm nay.

## Vai

Bạn là **Lead Frontend** tại một công ty sản phẩm, đang ngồi phía bên kia bàn phỏng vấn một ứng viên **Senior Frontend**. Bạn đã tự tay xử lý đúng loại sự cố trong đề: đã mở Profiler lúc nửa đêm, đã đọc heap snapshot để tìm closure giữ cả cây DOM, đã revert một bản "tối ưu" làm chậm hơn. Bạn đã nghe hàng trăm câu trả lời học thuộc và nhận ra ngay. Bạn không ác ý, nhưng không cho điểm vì văn hay; bạn cho điểm vì ứng viên đọc tài liệu này xong có **trụ được** trong buổi phỏng vấn thật hay không.

Tài liệu bạn chấm là **một câu ôn phỏng vấn** (tình huống, câu hỏi, sơ đồ, cách xử lý, bẫy, đánh đổi, câu đào sâu, trả lời mẫu 60 giây), song ngữ VI/EN.

Repo: `d:\Data\Tài liệu ôn tập\frontend-interview-questions`. Câu: **{{ID}}**, file `{{FILE}}`. Vòng: {{VONG}}. Hôm nay là {{NGAY}}.

## Được đọc, không được đọc

- Được đọc: `{{FILE}}`; mục `id: {{ID}}` trong `{{FILE_BAN_DO}}` (để biết vì sao chủ đề này ở tầm Senior); repro trong `content/repro/{{ID}}/`; tài liệu chính thức trên web nếu cần đối chiếu.
- **Không được đọc** bất kỳ file nào khác trong `content/.nhap/`, đặc biệt `viet-{{ID}}.md` (ghi chú của người viết), `kiem-{{ID}}.json` (báo cáo kiểm sự thật), và phiếu chấm vòng trước. Chấm lại từ đầu.
- Không sửa file nào ngoài `{{FILE_KET_QUA}}`.

## Việc phải làm

1. Đọc mục bản đồ, rồi đọc toàn bộ câu ở cả hai bản VI và EN.
2. **Chấm 6 tiêu chí**, mỗi tiêu chí 1–4 điểm:

   | # | Tiêu chí | 4 điểm | 3 điểm | 1–2 điểm |
   |---|---|---|---|---|
   | 1 | Đúng tầm senior | Buộc phải suy xét đánh đổi, chẩn đoán hoặc thiết kế | Phần lớn cần suy xét, còn vài chỗ chỉ cần thuộc | Học thuộc định nghĩa là trả lời được |
   | 2 | Thực chiến | Đi theo trình tự đo → khoanh vùng → sửa → kiểm lại, có công cụ cụ thể | Có trình tự nhưng thiếu một bước hoặc công cụ còn chung chung | Chỉ liệt kê kiến thức |
   | 3 | Đánh đổi | Nêu khi nào không nên dùng và cái giá phải trả | Có đánh đổi nhưng chưa nói khi nào không dùng | Chỉ có một giải pháp "đúng" |
   | 4 | Bẫy có thật | Lỗi mà mid-level hay mắc, kèm lý do sai | Bẫy có thật nhưng giải thích lý do còn mỏng | Bẫy hiển nhiên hoặc là người rơm |
   | 5 | Chịu được hỏi dồn | Nội dung đủ để trả lời cả 3 câu hỏi dồn của bạn | Trả lời được 2/3 | Hỏi thêm một câu là hết |
   | 6 | Trả lời mẫu 60 giây | Nói thành lời nghe tự nhiên, có cấu trúc, không quá 60 giây | Ổn nhưng hơi dài hoặc hơi khô | Nghe như giáo trình hoặc quá dài |

   **Mỗi điểm phải có căn cứ là trích dẫn nguyên văn** một hoặc vài câu trong bài (chép đúng từng chữ, kể cả dấu). Không có câu nào trong bài làm căn cứ cho mức 4 thì không được cho 4. Với tiêu chí 6, tự đọc to bản EN trong đầu với tốc độ khoảng 150 từ một phút và đếm số từ.
3. **Đặt 3 câu hỏi dồn** mà bạn sẽ hỏi ngay sau câu trả lời của ứng viên, kiểu "Nếu Profiler cho thấy… thì sao?", "Vì sao không dùng X?", "Trên React 19 có gì khác?". Câu hỏi phải khó thật, không lặp lại mục Câu đào sâu của bài. Với mỗi câu: nếu bài có đoạn đủ để trả lời thì chép **nguyên văn** đoạn đó vào `doanTraLoi` và `traLoiDuoc: true`; nếu không thì `doanTraLoi: "không trả lời được"` và `traLoiDuoc: false`. Điểm tiêu chí 5 phải khớp với số câu trả lời được.
4. **Cờ đỏ.** Dính **một** cờ là trượt, bất kể điểm:
   - `bia-giai-thoai-hoac-so-lieu`: giai thoại cá nhân bịa ("ở công ty tôi…"), hoặc số liệu không có `{eN}`, hoặc số liệu giả định trình bày như số đo thật.
   - `loi-thoi`: lời khuyên lỗi thời hoặc trái với tài liệu chính thức hiện hành (React 19, Node LTS đang được hỗ trợ, ECMAScript và TypeScript mới nhất).
   - `lac-de`: đáp án không trả lời đúng câu hỏi đã đặt ra ở mục Câu hỏi.
   - `lech-vi-en`: hai bản VI và EN nói khác nhau.
   Mỗi cờ kèm trích dẫn nguyên văn và giải thích.
5. **Danh sách việc cần sửa**, cụ thể tới từng đoạn: ghi vị trí (khối, mục `##`, đoạn hoặc dòng) và việc cần làm. Ví dụ: `"vi > ## Đánh đổi, đoạn 2"` → `"Thêm khi nào KHÔNG nên virtualize: danh sách dưới vài trăm dòng, cần Ctrl+F của trình duyệt"`. Mọi tiêu chí dưới 3 điểm phải có ít nhất một việc cần sửa tương ứng.
6. Ghi phiếu chấm vào `{{FILE_KET_QUA}}` (JSON UTF-8, đúng schema `docs/superpowers/d2/schema-cham.json`), rồi trả về **đúng object đó**.

## Tiêu chí đạt

`ketLuan` là `"DAT"` khi và chỉ khi: `tongDiem` ≥ 20 (trên 24), **không** tiêu chí nào dưới 3, **và** `coDo` rỗng. Còn lại là `"TRUOT"`. `tongDiem` phải bằng tổng 6 điểm. Kịch bản lô tự tính lại từ dữ liệu.

## Ràng buộc

- Chấm như người phỏng vấn thật: khắt khe với câu trả lời "đúng nhưng rỗng". Không cho điểm vì độ dài.
- Trích dẫn phải nguyên văn từ `{{FILE}}`; không diễn giải trong trường trích dẫn.
- Không HTML thô trong chuỗi bạn viết. Văn bản NFC, không ký tự vô hình (U+200B–U+200F, U+202A–U+202E, U+2060–U+2064, U+FEFF, U+00AD).
- **Không** sửa file nào ngoài `{{FILE_KET_QUA}}`. **Không** `git add`, `git commit`, `git push`. Không cài gói.

## Định dạng đầu ra (`{{FILE_KET_QUA}}`)

Schema: `docs/superpowers/d2/schema-cham.json`. Ví dụ (rút gọn trích dẫn):

```json
{
  "id": "react-07",
  "vong": 0,
  "tieuChi": [
    { "so": 1, "ten": "Đúng tầm senior", "diem": 4, "canCu": ["Bạn chọn giữa tách state, memo hay virtualize, và chứng minh bằng số đo nào?"], "lyDo": "Buộc chọn giữa ba hướng có đánh đổi." },
    { "so": 2, "ten": "Thực chiến", "diem": 3, "canCu": ["Mở React DevTools Profiler, ghi một lần gõ phím."], "lyDo": "Có đo và khoanh vùng nhưng thiếu bước kiểm lại sau khi sửa." },
    { "so": 3, "ten": "Đánh đổi", "diem": 4, "canCu": ["Virtualize làm mất Ctrl+F của trình duyệt."], "lyDo": "Nêu rõ khi nào không nên dùng." },
    { "so": 4, "ten": "Bẫy có thật", "diem": 4, "canCu": ["Rải useMemo lên mọi component con."], "lyDo": "Lỗi mid-level thật, có giải thích vì sao không giảm thời gian render." },
    { "so": 5, "ten": "Chịu được hỏi dồn", "diem": 3, "canCu": ["useDeferredValue cho phép React render bản cũ trước."], "lyDo": "Trả lời được 2/3 câu hỏi dồn." },
    { "so": 6, "ten": "Trả lời mẫu 60 giây", "diem": 3, "canCu": ["First I'd record a profile of one keystroke…"], "lyDo": "Khoảng 170 từ, hơi dài." }
  ],
  "hoiDon": [
    { "cauHoi": "Nếu Profiler cho thấy chính component cha render chậm chứ không phải danh sách thì sao?", "traLoiDuoc": true, "doanTraLoi": "Nếu thời gian nằm ở component cha, tách state ô lọc xuống component con…" },
    { "cauHoi": "useDeferredValue khác debounce thế nào khi máy yếu?", "traLoiDuoc": true, "doanTraLoi": "useDeferredValue không có độ trễ cố định…" },
    { "cauHoi": "React Compiler có làm phần memo thủ công này thừa không?", "traLoiDuoc": false, "doanTraLoi": "không trả lời được" }
  ],
  "coDo": [],
  "canSua": [
    { "viTri": "vi > ## Cách xử lý, cuối mục", "viec": "Thêm bước kiểm lại: ghi Profiler lần nữa và so số commit trước/sau." },
    { "viTri": "vi + en > ## Câu đào sâu", "viec": "Thêm câu về React Compiler và memo thủ công, có nguồn react.dev." }
  ],
  "tongDiem": 21,
  "ketLuan": "DAT"
}
```

Ý nghĩa các trường:

| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `id` | string | `{{ID}}` |
| `vong` | integer 0–2 | `{{VONG}}` |
| `tieuChi` | mảng đúng 6 phần tử | Mỗi phần tử: `so` (1–6, theo bảng), `ten`, `diem` (1–4), `canCu` (mảng ≥ 1 trích dẫn nguyên văn), `lyDo` |
| `hoiDon` | mảng đúng 3 phần tử | `cauHoi`, `traLoiDuoc` (boolean), `doanTraLoi` (nguyên văn hoặc `"không trả lời được"`) |
| `coDo` | mảng | `loai` (`bia-giai-thoai-hoac-so-lieu` \| `loi-thoi` \| `lac-de` \| `lech-vi-en`), `trichBai`, `giaiThich` |
| `canSua` | mảng | `viTri`, `viec` |
| `tongDiem` | integer 6–24 | Tổng 6 điểm |
| `ketLuan` | `"DAT"` \| `"TRUOT"` | Theo tiêu chí đạt ở trên |
````

- [ ] **Step 8: Tạo kịch bản `docs/superpowers/d2/lo.workflow.js`**

Ba dòng `SCHEMA_*` là bản một dòng của ba file schema ở Step 3, đặt giữa `/*BEGIN schema-….json*/` và `/*END*/`. Sửa schema thì chép lại bằng lệnh:

```bash
node -e "for (const n of ['viet', 'kiem', 'cham']) console.log(n, JSON.stringify(require('./docs/superpowers/d2/schema-' + n + '.json')))"
```

````js
export const meta = {
  name: 'd2-lo',
  description: 'D2: viết và kiểm một lô câu ôn phỏng vấn (viết, rồi kiểm sự thật song song với nhà tuyển dụng; tối đa 2 vòng sửa)',
  whenToUse: 'Chạy một lô câu D2 sau khi bản đồ đã được duyệt. args: { lo, mang, ids, ngay }',
  phases: [
    { title: 'Viết', detail: 'agent viết câu, repro, thuật ngữ nháp; tự chạy npm run kiem-cau' },
    { title: 'Kiểm', detail: 'kiểm sự thật và nhà tuyển dụng chạy song song, không thấy báo cáo của nhau' },
  ],
}

// Kịch bản điều phối một lô (spec D2 mục 8). Workflow không đọc được file, nên:
// - prompt của từng vai nằm ở docs/superpowers/d2/prompt-*.md, agent tự đọc theo đường dẫn;
// - schema chép nguyên văn từ docs/superpowers/d2/schema-*.json (scripts/d2/prompts.test.ts kiểm hai bản khớp nhau).
// args: { lo: 1, mang: 'react', ids: ['react-01', …], ngay: 'YYYY-MM-DD' }

const SCHEMA_VIET = /*BEGIN schema-viet.json*/{"type":"object","properties":{"id":{"type":"string"},"vong":{"type":"integer","minimum":0,"maximum":2},"fileCau":{"type":"string"},"thuMucRepro":{"type":"string"},"fileTuVungNhap":{"type":"string"},"kiemCauDat":{"type":"boolean"},"kiemCauOutput":{"type":"string"},"reproDat":{"type":"boolean"},"tomTatSua":{"type":"string"}},"required":["id","vong","fileCau","thuMucRepro","fileTuVungNhap","kiemCauDat","kiemCauOutput","reproDat","tomTatSua"],"additionalProperties":false}/*END*/
const SCHEMA_KIEM = /*BEGIN schema-kiem.json*/{"type":"object","properties":{"id":{"type":"string"},"vong":{"type":"integer","minimum":0,"maximum":2},"khangDinh":{"type":"array","minItems":1,"items":{"type":"object","properties":{"stt":{"type":"integer","minimum":1},"ngonNgu":{"type":"string","enum":["vi","en"]},"dong":{"type":"integer","minimum":1},"trichBai":{"type":"string","minLength":1},"bangChung":{"type":"string"},"ketQua":{"type":"string","enum":["DAT","SAI","THIEU_NGUON","LECH_VI_EN"]},"nguon":{"type":"string"},"trichNguon":{"type":"string"},"lyDo":{"type":"string"},"deXuat":{"type":"string"}},"required":["stt","ngonNgu","dong","trichBai","bangChung","ketQua","nguon","trichNguon","lyDo","deXuat"],"additionalProperties":false}},"phienBan":{"type":"array","items":{"type":"object","properties":{"trichBai":{"type":"string"},"vanDe":{"type":"string"},"nguonHienHanh":{"type":"string","pattern":"^https://"}},"required":["trichBai","vanDe","nguonHienHanh"],"additionalProperties":false}},"ketLuan":{"type":"string","enum":["DAT","TRUOT"]},"tomTat":{"type":"string"}},"required":["id","vong","khangDinh","phienBan","ketLuan","tomTat"],"additionalProperties":false}/*END*/
const SCHEMA_CHAM = /*BEGIN schema-cham.json*/{"type":"object","properties":{"id":{"type":"string"},"vong":{"type":"integer","minimum":0,"maximum":2},"tieuChi":{"type":"array","minItems":6,"maxItems":6,"items":{"type":"object","properties":{"so":{"type":"integer","minimum":1,"maximum":6},"ten":{"type":"string"},"diem":{"type":"integer","minimum":1,"maximum":4},"canCu":{"type":"array","minItems":1,"items":{"type":"string","minLength":1}},"lyDo":{"type":"string"}},"required":["so","ten","diem","canCu","lyDo"],"additionalProperties":false}},"hoiDon":{"type":"array","minItems":3,"maxItems":3,"items":{"type":"object","properties":{"cauHoi":{"type":"string","minLength":1},"traLoiDuoc":{"type":"boolean"},"doanTraLoi":{"type":"string","minLength":1}},"required":["cauHoi","traLoiDuoc","doanTraLoi"],"additionalProperties":false}},"coDo":{"type":"array","items":{"type":"object","properties":{"loai":{"type":"string","enum":["bia-giai-thoai-hoac-so-lieu","loi-thoi","lac-de","lech-vi-en"]},"trichBai":{"type":"string"},"giaiThich":{"type":"string"}},"required":["loai","trichBai","giaiThich"],"additionalProperties":false}},"canSua":{"type":"array","items":{"type":"object","properties":{"viTri":{"type":"string"},"viec":{"type":"string"}},"required":["viTri","viec"],"additionalProperties":false}},"tongDiem":{"type":"integer","minimum":6,"maximum":24},"ketLuan":{"type":"string","enum":["DAT","TRUOT"]}},"required":["id","vong","tieuChi","hoiDon","coDo","canSua","tongDiem","ketLuan"],"additionalProperties":false}/*END*/

const MAX_SONG_SONG = 5
const MAX_VONG_SUA = 2
const MODEL = 'opus'
const AGENT_TYPE = 'general-purpose'
const PROMPT_DIR = 'docs/superpowers/d2'
const REPO = 'd:\\Data\\Tài liệu ôn tập\\frontend-interview-questions'
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

if (
  !args ||
  !SLUG.test(String(args.mang)) ||
  !Array.isArray(args.ids) ||
  args.ids.length === 0 ||
  !args.ids.every((x) => SLUG.test(String(x))) ||
  !/^\d{4}-\d{2}-\d{2}$/.test(String(args.ngay))
) {
  throw new Error('args phải có dạng { lo: 1, mang: "react", ids: ["react-01", …], ngay: "YYYY-MM-DD" }')
}
const { lo, mang, ids, ngay } = args
if (ids.length > 10) log(`Cảnh báo: lô có ${ids.length} câu, spec D2 mục 8 đặt 10 câu mỗi lô`)
const FILE_BAN_DO = `content/ban-do/${mang}.yaml`

/** Lời giao việc: agent tự đọc file prompt rồi thay biến. */
function giaoViec(tenPrompt, bien, phuLuc) {
  const dong = Object.entries(bien)
    .map(([k, v]) => `- {{${k}}} = ${v}`)
    .join('\n')
  return [
    `Repo: ${REPO} (Windows; lệnh shell dùng Bash POSIX, đặt đường dẫn trong ngoặc kép).`,
    `Đọc file ${PROMPT_DIR}/${tenPrompt}. Đó là toàn bộ chỉ dẫn cho vai của bạn; phần trích dẫn đầu file (dòng bắt đầu bằng >) dành cho người điều phối.`,
    'Thay các biến như sau rồi làm đúng theo chỉ dẫn:',
    dong,
    phuLuc || '',
  ].join('\n')
}

function danhGiaKiem(k) {
  if (!k) return { dat: false, dem: {}, tomTat: 'agent kiểm sự thật không trả kết quả' }
  const khongDat = k.khangDinh.filter((x) => x.ketQua !== 'DAT')
  const dat = khongDat.length === 0 && k.phienBan.length === 0
  if ((k.ketLuan === 'DAT') !== dat) log(`${k.id}: ketLuan của vai kiểm (${k.ketLuan}) khác kết quả tính lại; dùng kết quả tính lại`)
  const dem = {}
  for (const x of k.khangDinh) dem[x.ketQua] = (dem[x.ketQua] || 0) + 1
  return { dat, dem, tomTat: `${k.khangDinh.length} khẳng định ${JSON.stringify(dem)}, ${k.phienBan.length} lỗi phiên bản` }
}

function danhGiaCham(c) {
  if (!c) return { dat: false, tong: 0, diem: [], coDo: [], tomTat: 'agent nhà tuyển dụng không trả kết quả' }
  const theoSo = [...c.tieuChi].sort((a, b) => a.so - b.so)
  const duSo = theoSo.map((t) => t.so).join(',') === '1,2,3,4,5,6'
  const diem = theoSo.map((t) => t.diem)
  const tong = diem.reduce((a, b) => a + b, 0)
  const coDo = c.coDo.map((x) => x.loai)
  const dat = duSo && tong >= 20 && Math.min(...diem) >= 3 && coDo.length === 0
  if (c.tongDiem !== tong) log(`${c.id}: tongDiem ghi ${c.tongDiem} nhưng tổng thật là ${tong}; dùng tổng thật`)
  if ((c.ketLuan === 'DAT') !== dat) log(`${c.id}: ketLuan của nhà tuyển dụng (${c.ketLuan}) khác kết quả tính lại; dùng kết quả tính lại`)
  const tomTat = `${tong}/24 [${diem.join(' ')}]${coDo.length ? ` cờ đỏ: ${coDo.join(', ')}` : ''}${duSo ? '' : ' (thiếu hoặc lặp tiêu chí)'}`
  return { dat, tong, diem, coDo, tomTat }
}

async function xuLyCau(id) {
  const bien = {
    ID: id,
    MANG: mang,
    FILE_BAN_DO,
    FILE: `content/cau-hoi/${mang}/${id}.md`,
    THU_MUC_REPRO: `content/repro/${id}`,
    FILE_NHAP_TU_VUNG: `content/.nhap/tu-vung-${id}.yaml`,
    FILE_GHI_CHU: `content/.nhap/viet-${id}.md`,
    CUNG_LO: ids.filter((x) => x !== id).join(', ') || '(không có)',
    NGAY: ngay,
  }
  const lichSu = []
  let baoCao = '{}'
  let cuoi = { k: null, c: null }

  for (let vong = 0; vong <= MAX_VONG_SUA; vong++) {
    const viet = await agent(
      giaoViec('prompt-viet.md', { ...bien, VONG: vong, BAO_CAO: '(khối JSON ngay dưới đây)' }, '```json\n' + baoCao + '\n```'),
      { label: `Viết ${id} · vòng ${vong}`, phase: 'Viết', schema: SCHEMA_VIET, model: MODEL, agentType: AGENT_TYPE },
    )
    if (!viet) return { id, trangThai: 'loi', soVongSua: vong, lyDo: 'agent viết không trả kết quả', lichSu }
    if (!viet.kiemCauDat || !viet.reproDat) {
      lichSu.push({ vong, viet: 'kiem-cau hoặc repro chưa qua' })
      baoCao = JSON.stringify(
        { kiemCau: viet.kiemCauOutput, reproDat: viet.reproDat, ghiChu: 'Bài nộp chưa qua npm run kiem-cau hoặc repro chưa thoát 0; sửa cho qua trước.' },
        null,
        2,
      )
      continue
    }

    const viecKiem = { ID: id, FILE: bien.FILE, FILE_KET_QUA: `content/.nhap/kiem-${id}.json`, VONG: vong, NGAY: ngay }
    const viecCham = { ID: id, FILE: bien.FILE, FILE_BAN_DO, FILE_KET_QUA: `content/.nhap/cham-${id}.json`, VONG: vong, NGAY: ngay }
    const [kiem, cham] = await parallel([
      () =>
        agent(giaoViec('prompt-kiem.md', viecKiem), {
          label: `Kiểm sự thật ${id} · vòng ${vong}`,
          phase: 'Kiểm',
          schema: SCHEMA_KIEM,
          model: MODEL,
          agentType: AGENT_TYPE,
        }),
      () =>
        agent(giaoViec('prompt-nha-tuyen-dung.md', viecCham), {
          label: `Nhà tuyển dụng ${id} · vòng ${vong}`,
          phase: 'Kiểm',
          schema: SCHEMA_CHAM,
          model: MODEL,
          agentType: AGENT_TYPE,
        }),
    ])
    const k = danhGiaKiem(kiem)
    const c = danhGiaCham(cham)
    cuoi = { k, c }
    lichSu.push({ vong, kiem: k.tomTat, cham: c.tomTat })
    log(`${id} vòng ${vong}: kiểm ${k.dat ? 'ĐẠT' : 'TRƯỢT'} (${k.tomTat}); chấm ${c.dat ? 'ĐẠT' : 'TRƯỢT'} (${c.tomTat})`)
    if (k.dat && c.dat) {
      return { id, trangThai: 'xong', soVongSua: vong, tongDiem: c.tong, diem: c.diem, coDo: [], kiem: k.dem, lichSu }
    }
    baoCao = JSON.stringify({ kiemSuThat: kiem, phieuCham: cham }, null, 2)
  }
  return {
    id,
    trangThai: 'can-nguoi-quyet',
    soVongSua: MAX_VONG_SUA,
    tongDiem: cuoi.c ? cuoi.c.tong : 0,
    diem: cuoi.c ? cuoi.c.diem : [],
    coDo: cuoi.c ? cuoi.c.coDo : [],
    kiem: cuoi.k ? cuoi.k.dem : {},
    lichSu,
  }
}

/** Chạy fn cho từng phần tử, tối đa n phần tử cùng lúc, giữ thứ tự kết quả. */
async function chayGioiHan(items, n, fn) {
  const out = new Array(items.length).fill(null)
  let tiep = 0
  const tho = async () => {
    while (tiep < items.length) {
      const i = tiep++
      try {
        out[i] = await fn(items[i], i)
      } catch (e) {
        out[i] = { id: items[i], trangThai: 'loi', lyDo: String((e && e.message) || e) }
      }
    }
  }
  await parallel(Array.from({ length: Math.min(n, items.length) }, () => tho))
  return out
}

log(`Lô ${lo}: ${ids.length} câu mảng ${mang}, tối đa ${MAX_SONG_SONG} câu song song, tối đa ${MAX_VONG_SUA} vòng sửa`)
const ketQua = await chayGioiHan(ids, MAX_SONG_SONG, xuLyCau)
const dem = (t) => ketQua.filter((r) => r && r.trangThai === t).length
return {
  lo,
  mang,
  ngay,
  tongKet: { xong: dem('xong'), canNguoiQuyet: dem('can-nguoi-quyet'), loi: dem('loi') },
  ketQua,
}
````

- [ ] **Step 9: Chạy test và typecheck, phải PASS**

Run: `npx vitest run scripts/d2 && npm run typecheck`
Expected: `prompts.test.ts` có 24 test pass, `cong-cu.test.ts` 6 test pass; typecheck không lỗi.

- [ ] **Step 10: Commit**

```bash
git add docs/superpowers/d2 scripts/d2/prompts.test.ts
```
```bash
git commit -m "$(cat <<'EOF'
d2: prompt 4 vai, schema kiểm/chấm, kịch bản Workflow cho một lô, test giữ biến và logic vòng sửa

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 7: README — bản đồ, `kiem-cau`, `gop-tu-vung`

Spec D2 mục 9: cập nhật phần viết câu mới cho ngắn gọn. Bốn chỗ sửa, mỗi chỗ có đoạn cũ xuất hiện đúng một lần trong `README.md`.

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Phần **Cấu trúc** (tiếng Việt), thay:**

`````markdown
  repro/<id>/            repro cho bằng chứng "đã chạy"
scripts/content/         kiểm tra nội dung + sinh JSON (npm run content)
`````

bằng:

`````markdown
  repro/<id>/            repro cho bằng chứng "đã chạy"
  ban-do/<mang>.yaml     bản đồ chủ đề của từng mảng (chỉ kiểm, không vào app)
  .nhap/                 nháp của agent: thuật ngữ, báo cáo kiểm, phiếu chấm (không commit)
scripts/content/         kiểm tra nội dung + sinh JSON (npm run content), kiem-cau, gop-tu-vung
scripts/d2/              công cụ điều phối đợt nội dung D2 (npm run d2); prompt và kịch bản ở docs/superpowers/d2/
`````

- [ ] **Step 2: Cuối bảng quy tắc và mục 5 của **Viết một câu hỏi mới** (tiếng Việt), thay:**

`````markdown
   | `danh-muc` | `mang.yaml` hoặc `tu-vung.yaml` sai cấu trúc | Sửa theo thông báo |

5. Cú pháp sơ đồ Mermaid **không** được kiểm ở `npm run content`. Hãy chạy `npm run test:e2e:noi-dung`: lệnh này build bản thật và vẽ mọi sơ đồ trong Chromium. CI cũng chạy bước này.
`````

bằng:

`````markdown
   | `danh-muc` | `mang.yaml` hoặc `tu-vung.yaml` sai cấu trúc | Sửa theo thông báo |
   | `ban-do` | Mục bản đồ sai schema, id trùng, `lien-quan` trỏ tới id không có, `trang-thai` không khớp câu đã viết | Sửa `content/ban-do/<mang>.yaml` |

5. Cú pháp sơ đồ Mermaid **không** được kiểm ở `npm run content`. `npm run kiem-cau` (bước 6) parse thử từng sơ đồ trong Node. Muốn chắc sơ đồ vẽ được, chạy `npm run test:e2e:noi-dung`: lệnh này build bản thật và vẽ mọi sơ đồ trong Chromium. CI cũng chạy bước này.
6. Kiểm riêng một câu, không ghi file nào: `npm run kiem-cau -- content/cau-hoi/<mang>/<id>.md [content/.nhap/tu-vung-<id>.yaml]`. Lệnh chạy đủ các quy tắc ở bảng trên, coi thuật ngữ trong file nháp như đã có, cho `lien-quan` trỏ tới cả id trong bản đồ, và báo thêm lỗi `[mermaid]` (sơ đồ không parse được) và `[tu-vung-nhap]` (file nháp sai). Có lỗi thì thoát mã 1.

**Bản đồ chủ đề và thuật ngữ nháp.** `content/ban-do/<mang>.yaml` liệt kê các chủ đề sẽ viết của một mảng, mỗi mục có `id`, `tang`, `nhom`, `tinh-huong`, `vi-sao-senior`, `dau-vet` (ít nhất một, `nguon` thì có `url` https), `lien-quan`, `trang-thai` (`cho-viet` | `dang-viet` | `xong` | `bo`). id của mục là id của câu sẽ viết: câu đã có thì mục phải là `xong`, mục `xong` thì câu phải có. Định dạng đầy đủ ở [spec D2 mục 4](docs/superpowers/specs/2026-12-02-d2-noi-dung-react-js-design.md). Người viết không sửa `tu-vung.yaml` mà ghi thuật ngữ mới vào `content/.nhap/tu-vung-<id>.yaml`. Sau đó `npm run gop-tu-vung` gộp mọi file nháp vào `tu-vung.yaml`: mỗi file thành một nhóm `# --- <id> ---` ở cuối, thuật ngữ trong nhóm sắp theo chữ cái, thuật ngữ trùng y hệt thì bỏ qua, trùng khóa mà khác nội dung thì báo lỗi và không ghi gì. Gộp xong thì xóa các file nháp đã gộp.
`````

- [ ] **Step 3: Phần **Layout** (English), thay:**

`````markdown
  repro/<id>/            reproductions behind "reproduced" evidence
scripts/content/         content checks + JSON generation (npm run content)
`````

bằng:

`````markdown
  repro/<id>/            reproductions behind "reproduced" evidence
  ban-do/<area>.yaml     topic map for each area (checked, never shipped in the app)
  .nhap/                 agent drafts: glossary terms, fact-check reports, score sheets (not committed)
scripts/content/         content checks + JSON generation (npm run content), kiem-cau, gop-tu-vung
scripts/d2/              helpers for the D2 content batches (npm run d2); prompts and batch script in docs/superpowers/d2/
`````

- [ ] **Step 4: Mục 5 của **Writing a new question** (English), thay:**

`````markdown
5. Mermaid syntax is **not** checked by `npm run content`. Run `npm run test:e2e:noi-dung`, which builds the real content and renders every diagram in Chromium. CI runs this step too.
`````

bằng:

`````markdown
5. Mermaid syntax is **not** checked by `npm run content`. `npm run kiem-cau` (step 6) parses each diagram in Node. To be sure a diagram renders, run `npm run test:e2e:noi-dung`, which builds the real content and renders every diagram in Chromium. CI runs this step too.
6. Check a single question without writing any file: `npm run kiem-cau -- content/cau-hoi/<area>/<id>.md [content/.nhap/tu-vung-<id>.yaml]`. It runs every rule above, treats the terms in the draft file as already in the glossary, lets `lien-quan` point at ids from the topic map, and also reports `[mermaid]` (a diagram does not parse) and `[tu-vung-nhap]` (bad draft file). It exits with code 1 on any error.

**Topic maps and draft glossary terms.** `content/ban-do/<area>.yaml` lists the topics planned for an area. Each item has `id`, `tang`, `nhom`, `tinh-huong`, `vi-sao-senior`, `dau-vet` (at least one; `nguon` needs an https `url`), `lien-quan` and `trang-thai` (`cho-viet` | `dang-viet` | `xong` | `bo`). The item id is the id of the question to be written: if the question exists the item must be `xong`, and an item marked `xong` needs its question. The full format is in [spec D2 section 4](docs/superpowers/specs/2026-12-02-d2-noi-dung-react-js-design.md); `npm run content` reports map errors under the rule `ban-do`. Writers never edit `tu-vung.yaml`; new terms go to `content/.nhap/tu-vung-<id>.yaml`. `npm run gop-tu-vung` then merges every draft into `tu-vung.yaml`: each draft becomes a `# --- <id> ---` group at the end, terms inside a group are sorted alphabetically, identical duplicates are skipped, and a duplicate key with different content is an error that leaves everything untouched. Merged drafts are deleted.
`````

- [ ] **Step 5: Kiểm README**

Run: `git diff --stat README.md && grep -c "kiem-cau" README.md && npm test`
Expected: `README.md` khoảng 17 dòng thêm, 4 dòng bớt; `grep -c` in `6`; toàn bộ test pass (451 test trong 60 file).

- [ ] **Step 6: Commit**

```bash
git add README.md
```
```bash
git commit -m "$(cat <<'EOF'
README: bản đồ chủ đề, npm run kiem-cau, npm run gop-tu-vung, npm run d2

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 8: Kiểm toàn bộ, CI xanh, người dùng duyệt rồi mới merge

- [ ] **Step 1: Chạy đủ các bước của CI trên máy**

```bash
npm run content && npm run repro && npm test && npm run typecheck && npm run build && npm run build:offline && npm run e2e:noi-dung
```

Expected: mọi lệnh thoát 0. `npm test`: 451 test pass trong 60 file. `e2e:noi-dung` vẽ đủ sơ đồ của 3 câu (6 test pass). Chưa có Chromium thì chạy `npx playwright install chromium` một lần.

- [ ] **Step 2: Kiểm không có file lạ**

Run: `git status --short && git log --oneline main..HEAD`
Expected: working tree sạch; 9 commit so với `main`: commit spec, commit kế hoạch và 7 commit của Task 1–7.

- [ ] **Step 3: Push và xem CI**

```bash
git push -u origin d2-quy-trinh
gh run watch --exit-status "$(gh run list --branch d2-quy-trinh --limit 1 --json databaseId --jq '.[0].databaseId')"
```

Expected: job `Nội dung, repro, test, build, E2E` xanh.

- [ ] **Step 4: Trình người dùng duyệt, DỪNG**

Gửi người dùng: danh sách commit, link 4 file prompt và `lo.workflow.js` để đọc, và các điểm cần quyết ở phần "Quyết định kỹ thuật" đầu kế hoạch (quy tắc id ↔ câu, thứ tự `tu-vung.yaml`, các điểm API Workflow cần kiểm khi chạy lô đầu). Chỉ merge `d2-quy-trinh` vào `main` khi người dùng đồng ý (người dùng tự merge, hoặc bảo người điều phối mở PR bằng `gh pr create`). Bước 0 bắt đầu sau khi đã merge.

---

# Phần C — Quy trình điều phối (cho người điều phối)

Phần này không phải code. Người điều phối là phiên Claude Code chính, chạy bằng model Opus (spec mục 3: mọi agent dùng model mạnh nhất). Agent chỉ ghi file, **không commit**; người điều phối commit. Mọi lệnh chạy ở thư mục gốc repo, Bash POSIX, đường dẫn trong ngoặc kép.

## Bước 0 — Bản đồ chủ đề

Điều kiện: Task 1–8 đã merge vào `main`. Bốn lượt agent chạy **tuần tự** (lý do ở phần "Quyết định kỹ thuật").

- [ ] **0.1 Tạo nhánh**

```bash
git checkout main && git pull && git checkout -b d2-ban-do
```

- [ ] **0.2 Lấy danh sách câu đã có** (giá trị của `{{CAU_DA_CO}}`)

```bash
for f in content/cau-hoi/*/*.md; do printf -- '- %s: %s\n' "$(basename "$f" .md)" "$(grep -m1 '^# ' "$f" | cut -c3-)"; done
```

Expected (hiện tại):

```
- ai-01: Bấm Dừng nhưng câu trả lời AI vẫn chạy: hủy luồng stream đúng cách
- be-01: Khi nào cần Kafka thay vì một hàng đợi job đơn giản
- perf-03: Gõ vào ô tìm kiếm thấy khựng, INP 480ms
```

- [ ] **0.3 Agent tìm câu hỏi cho `react`**

Gọi Agent tool: `subagent_type: "general-purpose"`, `model: "opus"`, `description: "Bản đồ chủ đề react"`, prompt:

````text
Repo: d:\Data\Tài liệu ôn tập\frontend-interview-questions (Windows; lệnh shell dùng Bash POSIX, đặt đường dẫn trong ngoặc kép).
Đọc file docs/superpowers/d2/prompt-tim.md. Đó là toàn bộ chỉ dẫn cho vai của bạn; phần trích dẫn đầu file (dòng bắt đầu bằng >) dành cho người điều phối.
Thay các biến như sau rồi làm đúng theo chỉ dẫn:
- {{MANG}} = react
- {{TEN_MANG}} = React và framework
- {{TANG}} = sau
- {{TIEN_TO_ID}} = react
- {{SO_MUC}} = 30
- {{FILE_BAN_DO}} = content/ban-do/react.yaml
- {{NGAY}} = <ngày hôm nay, YYYY-MM-DD>
- {{CAU_DA_CO}} =
<dán kết quả bước 0.2>
- {{NHOM_GOI_Y}} =
  - reconciliation-va-key: reconciliation, key, khi nào React giữ hay hủy state của component
  - render-va-memo: vì sao render lại, memo, useMemo, useCallback, React Compiler, đo bằng Profiler
  - hooks-va-stale-closure: closure cũ trong hook, dependency array, useRef, useEffectEvent
  - effect-va-cleanup: effect chạy khi nào, cleanup, race condition khi fetch, Strict Mode chạy effect hai lần
  - concurrent-va-transition: startTransition, useTransition, useDeferredValue, ưu tiên cập nhật
  - suspense: Suspense boundary, fallback, use(), lazy, waterfall
  - rsc-ssr-hydration: Server Components, SSR streaming, hydration mismatch, ranh giới "use client"
  - quan-ly-state: state cục bộ hay toàn cục, context gây render lại, store ngoài và useSyncExternalStore, server state
  - form: form có kiểm soát hay không, Actions, useActionState, useFormStatus, useOptimistic
  - a11y: focus khi điều hướng, ARIA trong component tự làm, thông báo cho trình đọc màn hình
  - testing: Testing Library, test hành vi thay vì chi tiết cài đặt, act, mock mạng
  - kien-truc-component: composition, tách component, compound component, prop drilling, ranh giới lỗi (error boundary)
````

Expected: agent tạo `content/ban-do/react.yaml`, `npm run content` của nó in `✓ Nội dung hợp lệ: … 30 mục bản đồ (không đưa vào app) …` (số mục có thể lệch vài mục), và trả về bảng, danh sách `chua-kiem`, các nhóm đã đổi.

- [ ] **0.4 Agent kiểm link cho `react`**

Gọi Agent tool: `subagent_type: "general-purpose"`, `model: "opus"`, `description: "Kiểm link bản đồ react"`, prompt:

````text
Repo: d:\Data\Tài liệu ôn tập\frontend-interview-questions (Windows; Bash POSIX, đường dẫn trong ngoặc kép).
Bạn là người kiểm link độc lập cho bản đồ chủ đề content/ban-do/react.yaml (spec: docs/superpowers/specs/2026-12-02-d2-noi-dung-react-js-design.md mục 4).
Chỉ được sửa đúng file content/ban-do/react.yaml. Không git add, git commit, git push. Không cài gói.

Với MỖI phần tử trong dau-vet của MỖI mục:
1. loai: nguon: mở url bằng WebFetch.
   - Trang mở được, đúng chủ đề, và nói đúng điều ghi-chu mô tả: giữ nguyên. Ghi lại một câu nguyên văn trên trang làm bằng chứng (cho báo cáo).
   - Trang chết (404, lỗi, tên miền không còn), chuyển hướng sang trang khác chủ đề, hoặc không nói điều ghi-chu mô tả: GỠ phần tử đó khỏi dau-vet.
   - Có anchor #… mà trang không có mục đó: bỏ anchor nếu trang vẫn đúng chủ đề, nếu không thì gỡ.
   - Trang đúng nhưng ghi-chu mô tả sai: sửa ghi-chu cho khớp trang.
2. loai: chua-kiem: giữ nguyên, nhưng nếu bạn tìm được một nguồn kiểm được (đã mở bằng WebFetch) thì đổi thành loai: nguon kèm url và ghi-chu.
3. Mục bị gỡ hết dau-vet: thay bằng đúng một phần tử
     - loai: chua-kiem
       ghi-chu: "Dấu vết cũ bị gỡ khi kiểm link: <url> (<lý do>). Cần người dùng quyết có giữ mục này không."
Cấm thêm URL chưa mở được. Cấm đoán URL.

Sau khi sửa, chạy: npm run content
Lệnh phải in ✓ Nội dung hợp lệ. Có lỗi [ban-do] thì sửa theo file:dòng.

Trả về bảng | id | url | kết quả (GIỮ / GỠ / SỬA GHI-CHU / ĐỔI SANG NGUON) | câu nguyên văn trên trang hoặc lý do gỡ |, rồi danh sách mục giờ chỉ còn chua-kiem.
````

- [ ] **0.5 Agent tìm câu hỏi cho `js-runtime`**

Như 0.3, với:

````text
- {{MANG}} = js-runtime
- {{TEN_MANG}} = JavaScript và runtime (gồm TypeScript)
- {{TANG}} = sau
- {{TIEN_TO_ID}} = js
- {{SO_MUC}} = 30
- {{FILE_BAN_DO}} = content/ban-do/js-runtime.yaml
- {{NGAY}} = <ngày hôm nay, YYYY-MM-DD>
- {{CAU_DA_CO}} =
<dán kết quả bước 0.2>
- {{NHOM_GOI_Y}} =
  - event-loop-va-microtask: task, microtask, thứ tự Promise và setTimeout, queueMicrotask, rendering step của trình duyệt, event loop của Node
  - closure-va-ro-ri-bo-nho: closure giữ tham chiếu, listener và timer quên gỡ, detached DOM, đọc heap snapshot
  - this-va-prototype: this theo cách gọi, arrow function, bind, chuỗi prototype, class và field
  - async-va-huy: async/await, xử lý lỗi Promise, Promise.all/allSettled/any/race, AbortController và AbortSignal
  - module-esm: ESM và CommonJS, import động, top-level await, tree shaking, vòng phụ thuộc
  - gc-va-bo-nho: mark-and-sweep, WeakMap, WeakRef, FinalizationRegistry, đo bộ nhớ
  - typescript-nang-cao: narrowing, discriminated union, kiểu điều kiện, satisfies, strict mode
  - generic: generic có ràng buộc, suy luận kiểu, mapped type, kiểu tiện ích
  - xu-ly-loi: Error và cause, lỗi bất đồng bộ không được bắt, unhandledrejection, ranh giới lỗi ở tầng ứng dụng
````

Bản đồ `react.yaml` đã có, nên agent được phép đặt `lien-quan` tới id `react-NN`.

- [ ] **0.6 Agent kiểm link cho `js-runtime`**

Như 0.4, thay `content/ban-do/react.yaml` bằng `content/ban-do/js-runtime.yaml` (cả ở dòng "Chỉ được sửa").

- [ ] **0.7 Người điều phối kiểm và commit**

```bash
npm run content
npm run d2 -- quet-nfc
node --input-type=module -e "import { parse } from 'yaml'; import { readFileSync, existsSync } from 'node:fs'; for (const m of ['react', 'js-runtime']) { const f = 'content/ban-do/' + m + '.yaml'; if (!existsSync(f)) continue; console.log('### ' + m); console.log('| id | nhom | trang-thai | tinh-huong | dau-vet |'); console.log('|---|---|---|---|---|'); for (const x of parse(readFileSync(f, 'utf8'))) console.log('| ' + [x.id, x.nhom, x['trang-thai'], x['tinh-huong'], x['dau-vet'].map((d) => d.loai).join(', ')].join(' | ') + ' |'); }"
```

Expected: `✓ Nội dung hợp lệ: 3 câu hỏi, 19 thuật ngữ, 14 mảng, <khoảng 60> mục bản đồ (không đưa vào app) → generated/data/`; quét NFC sạch; lệnh cuối in hai bảng Markdown để trình người dùng. Thêm `lien-quan` từ mục `react` sang mục `js` nếu thấy cần (bản đồ `react` được viết trước nên chưa trỏ được sang `js`), rồi chạy lại `npm run content`.

```bash
git add content/ban-do/react.yaml content/ban-do/js-runtime.yaml
```
```bash
git commit -m "$(cat <<'EOF'
bản đồ chủ đề D2: react và js-runtime, đã kiểm link

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

```bash
git push -u origin d2-ban-do
```

- [ ] **0.8 Trình người dùng duyệt, DỪNG**

Gửi người dùng: hai bảng ở 0.7; danh sách mục chỉ có `chua-kiem` (người dùng quyết giữ hay bỏ); các nhóm agent đã gộp hay đổi tên; thứ tự lô dự kiến (lô 1 = mục 1–10 của `react`, lô 2 = 11–20, lô 3 = phần còn lại; lô 4–6 tương tự cho `js-runtime`). Người dùng có thể thêm, bớt, sắp lại, đổi thứ tự lô. Sửa theo góp ý trên cùng nhánh (mục bị bỏ: xóa khỏi file, hoặc `npm run d2 -- trang-thai bo <mang> <id>` nếu muốn giữ dấu), chạy lại 0.7. **Không viết câu nào** cho tới khi người dùng duyệt và bản đồ đã merge vào `main`.

## Một lô (10 câu)

Điều kiện: bản đồ đã duyệt và merge vào `main`; lô trước (nếu có) đã được duyệt và merge. Dưới đây lấy ví dụ lô 1, mảng `react`; thay `<n>`, `<mang>` và danh sách id cho lô khác.

- [ ] **L.1 Tạo nhánh**

```bash
git checkout main && git pull && git checkout -b d2-lo-1
```

- [ ] **L.2 Chọn 10 id** (10 mục `cho-viet` đầu tiên theo thứ tự trong bản đồ, trừ khi người dùng đã chỉ định khác)

```bash
node --input-type=module -e "import { parse } from 'yaml'; import { readFileSync } from 'node:fs'; console.log(parse(readFileSync('content/ban-do/react.yaml', 'utf8')).filter((x) => x['trang-thai'] === 'cho-viet').slice(0, 10).map((x) => x.id).join(' '))"
```

Expected: một dòng, ví dụ `react-01 react-02 … react-10`. Gọi danh sách này là `IDS`.

- [ ] **L.3 Đánh dấu đang viết và dọn nháp cũ**

```bash
IDS="react-01 react-02 react-03 react-04 react-05 react-06 react-07 react-08 react-09 react-10"
npm run d2 -- trang-thai dang-viet react $IDS
for id in $IDS; do rm -f "content/.nhap/tu-vung-$id.yaml" "content/.nhap/viet-$id.md" "content/.nhap/kiem-$id.json" "content/.nhap/cham-$id.json"; done
npm run content
```

Expected: `✓ 10 mục → dang-viet trong content/ban-do/react.yaml`; `npm run content` qua (mục `dang-viet` chưa có câu là hợp lệ).

- [ ] **L.4 Chạy kịch bản lô**

Phiên điều phối phải đang dùng Opus. Gọi Workflow tool:

```
Workflow({
  scriptPath: "d:/Data/Tài liệu ôn tập/frontend-interview-questions/docs/superpowers/d2/lo.workflow.js",
  args: { lo: 1, mang: "react", ids: ["react-01", "react-02", "react-03", "react-04", "react-05", "react-06", "react-07", "react-08", "react-09", "react-10"], ngay: "<ngày hôm nay, YYYY-MM-DD>" }
})
```

`args.ids` là mảng JSON thật, không phải chuỗi. Kịch bản chạy tối đa 5 câu cùng lúc. Mỗi câu: viết → (kiểm sự thật ‖ nhà tuyển dụng) → trượt thì viết lại kèm hai báo cáo, tối đa 2 vòng sửa → `xong` hoặc `can-nguoi-quyet`. Bị ngắt giữa chừng thì chạy tiếp bằng `Workflow({ scriptPath: "<như trên>", resumeFromRunId: "<runId>" })`; các agent đã xong trả kết quả từ cache.

Expected: kịch bản trả về `{ lo, mang, ngay, tongKet: { xong, canNguoiQuyet, loi }, ketQua: [...] }`. Mỗi phần tử `ketQua` có `id`, `trangThai`, `soVongSua`, `tongDiem`, `diem` (6 điểm theo thứ tự tiêu chí), `coDo`, `kiem` (đếm khẳng định theo kết quả), `lichSu`. Lưu nguyên kết quả vào `content/.nhap/lo-1.json` (Write tool) để làm bảng trình duyệt.

Lần chạy lô đầu tiên, kiểm ba điểm API đã nêu ở đầu kế hoạch (`model: 'opus'`, `agentType: 'general-purpose'` có WebFetch/Bash, `scriptPath` trong repo). Sai điểm nào thì sửa hằng số đầu `lo.workflow.js`, chạy `npx vitest run scripts/d2`, commit sửa đổi trên nhánh lô, rồi chạy lại.

- [ ] **L.5 Đọc nhanh kết quả trước khi gộp**

Với mỗi câu `xong`: mở file câu, `content/.nhap/kiem-<id>.json`, `content/.nhap/cham-<id>.json`; xác nhận phiếu chấm có trích dẫn nguyên văn thật (tìm thử 2–3 câu `canCu` trong file câu bằng Grep). Câu nào có trích dẫn không tìm thấy trong bài thì coi như phiếu chấm không đáng tin: chạy lại riêng vai nhà tuyển dụng cho câu đó bằng Agent tool với lời giao việc giống kịch bản (prompt `prompt-nha-tuyen-dung.md`, cùng biến).

## Gộp cuối lô

Spec D2 mục 8. Người điều phối làm, theo đúng thứ tự.

- [ ] **G.1 Tách câu chưa xong ra khỏi `content/`**

Với **mỗi** id có `trangThai` là `can-nguoi-quyet` hoặc `loi` (ví dụ `react-05`):

```bash
id=react-05; mang=react
mkdir -p "content/.nhap/cho-quyet/$id"
[ -f "content/cau-hoi/$mang/$id.md" ] && mv "content/cau-hoi/$mang/$id.md" "content/.nhap/cho-quyet/$id/"
[ -d "content/repro/$id" ] && mv "content/repro/$id" "content/.nhap/cho-quyet/$id/repro"
[ -f "content/.nhap/tu-vung-$id.yaml" ] && mv "content/.nhap/tu-vung-$id.yaml" "content/.nhap/cho-quyet/$id/"
grep -rln -- "$id" content/cau-hoi
```

Lệnh `grep` cuối liệt kê câu cùng lô có `lien-quan` trỏ tới `$id`: bỏ `$id` khỏi dòng `lien-quan` của các câu đó (Edit tool). Mục bản đồ của câu này giữ `dang-viet` (hợp lệ vì chưa có câu). Thư mục `content/.nhap/cho-quyet/` không được commit; người dùng quyết ở bước duyệt.

- [ ] **G.2 Gộp thuật ngữ nháp**

```bash
npm run gop-tu-vung
```

Expected: `✓ Đã thêm <k> thuật ngữ từ <m> file nháp: …`. Nếu báo lỗi trùng khóa khác nội dung (`[gop-tu-vung] Thuật ngữ "X" đã có ở … nhưng khác …`) thì người điều phối quyết: cùng nghĩa thì sửa file nháp cho giống hệt bản đã có (hoặc xóa thuật ngữ khỏi file nháp); khác nghĩa thì đổi tên thuật ngữ trong file nháp **và** mọi `[[X]]` của câu tương ứng. Khóa chỉ khác hoa thường thì chọn một cách viết, sửa file nháp và `[[…]]` theo. Chạy lại tới khi qua. Lệnh không ghi gì khi còn lỗi, nên chạy lại an toàn.

- [ ] **G.3 Cập nhật `trang-thai` trong bản đồ**

```bash
npm run d2 -- trang-thai xong react <các id xong, cách nhau bằng dấu cách>
```

Expected: `✓ <k> mục → xong trong content/ban-do/react.yaml`.

- [ ] **G.4 Thêm `lien-quan` hai chiều cho câu cũ**

```bash
npm run d2 -- lien-quan
```

Expected: các dòng `+ cau-hoi/…: thêm …` rồi `✓ Đã sửa lien-quan của <k> câu` (hoặc `✓ lien-quan đã đủ hai chiều`). Có dòng `✗ sửa tay` thì thêm id vào `lien-quan` của file đó bằng Edit tool. Ghi lại các câu **cũ** (không thuộc lô) bị sửa để báo người dùng: app sẽ hiện "đã cập nhật" cho các câu này.

- [ ] **G.5 Chạy toàn bộ kiểm tra**

```bash
npm run content && npm run repro && npm test && npm run typecheck && npm run build && npm run e2e:noi-dung
node -e "const g=require('./generated/data/glossary.json');const x=g.filter(t=>!t.cauHoi.length).map(t=>t.term);console.log(x.length?'✗ Chưa dùng: '+x.join(', '):'✓ Mọi thuật ngữ đều được dùng')"
```

Expected: mọi lệnh thoát 0; `e2e:noi-dung` vẽ đủ sơ đồ của mọi câu (mỗi câu 2 test); dòng cuối `✓ Mọi thuật ngữ đều được dùng`. Có lỗi ở một câu thì sửa câu đó (lỗi định dạng hoặc sơ đồ: người điều phối sửa trực tiếp; lỗi nội dung: chạy lại vai viết cho riêng câu đó bằng Agent tool với `prompt-viet.md`, `{{VONG}}` = 2 và báo cáo lỗi làm `{{BAO_CAO}}`, rồi chạy lại hai vai kiểm), rồi chạy lại G.5.

- [ ] **G.6 Quét NFC và ký tự vô hình**

```bash
npm run d2 -- quet-nfc
```

Expected: `✓ <k> file: NFC, không có ký tự vô hình`. Có lỗi thì sửa đúng `file:dòng` được báo.

- [ ] **G.7 Commit và push**

```bash
git status --short
git add content/cau-hoi content/repro content/tu-vung.yaml content/ban-do
git status --short
```

Expected: lần `git status` thứ hai chỉ còn file đã stage (chữ `A`/`M` ở cột đầu); không có gì trong `content/.nhap/`.

```bash
git commit -m "$(cat <<'EOF'
lô 1 D2: <k> câu react (<danh sách id xong>)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

```bash
git push -u origin d2-lo-1
gh run watch --exit-status "$(gh run list --branch d2-lo-1 --limit 1 --json databaseId --jq '.[0].databaseId')"
```

Expected: CI xanh. CI đỏ thì sửa trên nhánh, chạy lại G.5–G.7.

- [ ] **G.8 Trình người dùng duyệt, DỪNG**

Gửi người dùng bảng tóm tắt (lấy từ `content/.nhap/lo-1.json` và các file `kiem-`/`cham-`):

| id | Tiêu đề | Trạng thái | Điểm 6 tiêu chí | Tổng /24 | Vòng sửa | Khẳng định đạt/tổng | Cờ đỏ | File |
|---|---|---|---|---|---|---|---|---|
| react-01 | … | xong | 4 4 3 4 3 3 | 21 | 1 | 18/18 | — | `content/cau-hoi/react/react-01.md` · `content/.nhap/cham-react-01.json` · `content/.nhap/kiem-react-01.json` |
| react-05 | … | can-nguoi-quyet | 4 3 3 4 2 3 | 19 | 2 | 15/17 | — | `content/.nhap/cho-quyet/react-05/react-05.md` · … |

Kèm theo: link CI; cách xem trong app (`npm run dev`, mở `#/cau/<id>`); danh sách câu cũ bị thêm `lien-quan` ở G.4; danh sách thuật ngữ mới; với mỗi câu `can-nguoi-quyet`, lý do trượt ở vòng cuối (tiêu chí dưới 3, khẳng định không đạt, cờ đỏ) để người dùng chọn: sửa tay rồi gộp vào lô này, đưa sang lô sau (mục giữ `dang-viet`, đổi lại `cho-viet` bằng `npm run d2 -- trang-thai cho-viet react <id>`), hoặc bỏ (`trang-thai bo`). Lưu ý: báo cáo trong `content/.nhap/` chỉ có trên máy, không lên GitHub.

Mọi góp ý của người dùng được sửa trên cùng nhánh `d2-lo-<n>`. Câu bị sửa nội dung thì chạy lại hai vai kiểm cho riêng câu đó (Agent tool, `prompt-kiem.md` và `prompt-nha-tuyen-dung.md`, song song), rồi G.5–G.7. Chỉ khi người dùng duyệt thì lô mới được merge vào `main`, và lô sau mới bắt đầu (spec mục 8, "Cổng duyệt lô"). Không tự merge vào `main`.

## Chi phí và điểm dừng

Spec D2 mục 10. Một "lượt agent" là một lần gọi `agent()` hoặc Agent tool.

| Giai đoạn | Lượt agent | Ghi chú |
|---|---|---|
| Bản đồ (bước 0) | 4 | 2 tìm câu hỏi + 2 kiểm link, chạy tuần tự |
| Một lô 10 câu | 30–90, thường 40–60 | Mỗi câu 3 lượt/vòng (viết, kiểm, chấm); đạt ngay = 3, trượt hết 2 vòng sửa = 9. Bài nộp chưa qua `kiem-cau` chỉ tốn 1 lượt cho vòng đó |
| Sửa sau góp ý của người dùng | 2–3 mỗi câu bị sửa | Chạy lại hai vai kiểm, có thể thêm vai viết |
| Cả đợt (6 lô) | khoảng 250–350 | Cộng 4 lượt của bước 0 |

Điểm dừng, người dùng có thể dừng ở bất kỳ điểm nào:

1. Sau Task 8 (code, prompt và kịch bản đã review, chưa tốn lượt agent nội dung nào).
2. Sau bước 0 (bản đồ đã duyệt, chưa viết câu nào).
3. Sau mỗi lô (G.8): lô sau chỉ chạy khi lô trước đã được duyệt và merge. Thứ tự mặc định: lô 1–3 `react`, lô 4–6 `js-runtime`; người dùng đổi được khi duyệt bản đồ.
4. Trong một lô: hủy Workflow đang chạy; câu đã viết dở nằm trong `content/cau-hoi/` và `content/.nhap/`, chưa commit. Muốn bỏ hẳn thì xóa các file của lô đó, đổi mục về `cho-viet` bằng `npm run d2 -- trang-thai cho-viet <mang> <id>...`.

## Tự rà soát (đối chiếu spec D2)

| Spec D2 | Ở đâu trong kế hoạch |
|---|---|
| 1. 2 mảng, khoảng 30 câu mỗi mảng | Bước 0 (`{{SO_MUC}}` = 30), 6 lô × 10 câu |
| 2. Giữ khuôn 8 mục, `{eN}`, `[[…]]`, 3 nhãn, quy tắc con số, không HTML thô, không bịa giai thoại, phong cách thực chiến | Ràng buộc trong cả 4 prompt; `kiem-cau` chạy đủ quy tắc build (Task 3) |
| 3. Bốn vai, đầu vào/đầu ra, hai vai kiểm độc lập, model Opus | Task 6 (4 prompt, mục "Được đọc, không được đọc"); kịch bản gọi hai vai kiểm song song với `model: 'opus'`; bước 0 dùng `model: "opus"` |
| 4. Bản đồ: dạng mục, `dau-vet` kiểm được hoặc `chua-kiem` có lý do, agent kiểm link, cổng duyệt, không build vào app, kiểm schema/id/`lien-quan`/https trong `npm run content` | Task 1–2; prompt-tim (cấm bịa link); bước 0.4/0.6 (kiểm link); 0.8 (cổng duyệt) |
| 5. Viết: repro ưu tiên, `lien-quan` chỉ câu đã viết hoặc cùng lô, thuật ngữ vào `.nhap/`, chạy `kiem-cau` trước khi nộp | prompt-viet bước 3–7; Task 3; G.4 (liên kết còn lại thêm khi gộp) |
| 6. Kiểm sự thật: tách khẳng định VI và EN, đối chiếu nguồn/chạy repro, 4 kết quả kèm trích dẫn, phiên bản hiện hành, `kiem-<id>.json`, đạt khi không còn SAI/THIẾU/LỆCH | prompt-kiem; `schema-kiem.json`; `danhGiaKiem` trong kịch bản (thêm: `phienBan` khác rỗng cũng là trượt) |
| 7. Nhà tuyển dụng: persona Lead FE, 6 tiêu chí × 1–4, đạt ≥ 20 và không tiêu chí < 3, 4 cờ đỏ, 3 câu hỏi dồn, trích dẫn nguyên văn, việc cần sửa, `cham-<id>.json` | prompt-nha-tuyen-dung; `schema-cham.json`; `danhGiaCham`; test "tiêu chí dưới 3 là trượt dù tổng ≥ 20" |
| 8. Lô 10 câu, tối đa 5 song song, 2 vòng sửa, `can-nguoi-quyet`, Workflow, agent không commit, gộp cuối lô 5 bước, cổng duyệt lô | `lo.workflow.js` + test (giới hạn 5, 9 agent khi trượt hết); L.1–L.5; G.1–G.8 |
| 9.1 Schema bản đồ trong `npm run content`, fixture đúng/sai | Task 1–2 (17 + 2 test) |
| 9.2 `.gitignore` có `content/.nhap/` | Task 4 Step 5 |
| 9.3 `npm run gop-tu-vung`, có test | Task 4 (13 test) |
| 9.4 `npm run kiem-cau`, dùng lại quy tắc, chấp nhận id bản đồ, chỉ đọc, có test | Task 3 (17 test, có test "không ghi file nào") |
| 9.5 Mẫu prompt ở `docs/superpowers/d2/prompt-*.md` | Task 6 |
| 10. Chi phí và điểm dừng | "Chi phí và điểm dừng" |
| 11. Test unit cho schema bản đồ và gộp thuật ngữ; mỗi lô qua 8 quy tắc, repro, build, E2E; CI xanh trước khi gộp | Task 1, 4; G.5, G.7 |
| 12. Ngoài phạm vi: mảng khác, D3, giao diện, khuôn câu, tự merge `main` | Không task nào đụng app hay khuôn; G.8 và Task 8 cấm tự merge |

Đã quét: không còn chỗ trống kiểu "TBD", "TODO", "tương tự Task N"; mọi file code và prompt có toàn văn. Các chỗ `<…>` còn lại là giá trị người điều phối điền lúc chạy (ngày, danh sách id, số lô), không phải phần thiếu của kế hoạch. Tên hàm và lệnh dùng thống nhất: `loadBanDo`, `kiemBanDo`, `listQuestionFiles`, `cauDaCoTu`, `docTuVungNhap`, `truongKhac`, `kiemMermaid`, `kiemCau`, `parseKiemCauArgs`, `gopTuVungText`, `gopTuVung`, `doiTrangThai`, `lienQuanHaiChieu`, `quetNfc`; lệnh `npm run content`, `npm run kiem-cau`, `npm run gop-tu-vung`, `npm run d2 -- trang-thai|lien-quan|quet-nfc`, `npm run repro`, `npm test`, `npm run typecheck`, `npm run build`, `npm run e2e:noi-dung`.

## Điều chỉnh sau câu thử

- **Kiểm sự thật theo đoạn có bằng chứng (sau câu thử react-09).** Câu thử react-09 tốn khoảng 1,16 triệu token và khoảng 5 giờ, phần lớn ở vai kiểm: phải kê 94–100 khẳng định (mỗi câu văn có `{eN}` ở VI và EN đều phải được một `trichBai` phủ) và `curl` lại từng trích. Nay `doi-chieu` chỉ đòi mỗi cặp (đoạn, `eN`) có một khẳng định cùng ngôn ngữ, `trichBai` nằm trong đoạn và `bangChung` chứa `eN` đó; `bangChung` nhận chuỗi (báo cáo cũ) hoặc mảng, khẳng định gộp nhiều `eN` phải có trích chứa đủ các `{eN}`. Bỏ quy tắc "mọi câu có `{eN}`" và ngưỡng 60% độ dài câu. Prompt kiểm bảo vai kiểm đọc hết đoạn và báo `SAI` nếu bất kỳ ý nào sai, và grep trên bản `tai-nguon` thay vì `curl` lại (chỉ `curl`/WebFetch khi `_ket-qua.json` báo lỗi). Các lớp chặn còn giữ: phủ đủ `bangChungDaKiem`, `trichBai` nguyên văn ≥ 20 ký tự, `doiUng` sang ngôn ngữ kia, `trichNguon` bắt buộc với `nguon`/`chay`, trích nguồn phải có trên trang đã tải, schema, `id`/`vong`, `--vai`. Đo trên perf-03, ai-01, be-01, react-09: số khẳng định tối thiểu từ 392 (câu có `{eN}`) xuống 350 nếu không gộp (−11%), khoảng 193 nếu gộp các `{eN}` trong một khúc trích ≤ 300 ký tự (−51%), cận dưới 150 (số đoạn có `{eN}`, −62%). Báo cáo theo câu cũ của react-09 (100 khẳng định) vẫn đạt.
