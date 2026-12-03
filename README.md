# Ôn phỏng vấn Senior Frontend · Senior Frontend Interview Prep

[Tiếng Việt](#tiếng-việt) · [English](#english)

---

## Tiếng Việt

Bộ câu hỏi ôn phỏng vấn vị trí **Senior Frontend**, song ngữ Việt và Anh, kèm một web app để ôn theo lịch lặp lại ngắt quãng. Mỗi câu mở bằng một tình huống production có số liệu, có ít nhất một sơ đồ, và mỗi khẳng định gắn một trong ba nhãn bằng chứng (xem [Ba nhãn bằng chứng](#ba-nhãn-bằng-chứng)).

- Nội dung nằm trong `content/` (Markdown và YAML). Bước build kiểm tra nội dung theo quy tắc rồi sinh JSON.
- Web app (`app/`, Vite + React) không có server. Tiến độ ôn lưu trong IndexedDB của trình duyệt, xuất và nhập được bằng file sao lưu.
- Hiện có **3 câu mẫu** (`perf-03`, `ai-01`, `be-01`). App có phím tắt một phím (Space hiện đáp án, 1/2/3 chấm điểm) và có thể tắt trong **Cài đặt**.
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
  ban-do/<mang>.yaml     bản đồ chủ đề của từng mảng (chỉ kiểm, không vào app)
  .nhap/                 nháp: thuật ngữ mới, báo cáo kiểm, phiếu chấm (không commit)
scripts/content/         kiểm tra nội dung + sinh JSON (npm run content), kiem-cau, gop-tu-vung
scripts/d2/              công cụ điều phối đợt nội dung D2 (npm run d2); prompt và kịch bản ở docs/superpowers/d2/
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
   - Câu nào có **số kèm đơn vị** (ms, s, %, KB, MB, GB, KiB, MiB, GiB, fps, req/s, và cả đơn vị viết chữ: giây, phút, phần trăm, milliseconds, seconds, minutes, percent…) thì phải có `{eN}` trong cùng câu. Hãy đặt `{eN}` trước dấu chấm: dấu chấm kết thúc câu, nên `{eN}` đứng sau nó (hoặc ở dòng khác) không được tính. Tiêu đề và code không bị kiểm.
   - Thẻ HTML trong văn xuôi phải đặt trong backtick, ví dụ `` `<input>` `` (link dạng `<https://…>` thì được). Tiêu đề không chứa `{eN}` hay `[[…]]`.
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
   | `ban-do` | Mục bản đồ sai schema, id trùng, `lien-quan` trỏ tới id không có, `trang-thai` không khớp câu đã viết | Sửa `content/ban-do/<mang>.yaml` |

5. Cú pháp sơ đồ Mermaid **không** được kiểm ở `npm run content`. `npm run kiem-cau` (bước 6) parse thử từng sơ đồ trong Node. Muốn chắc sơ đồ vẽ được, chạy `npm run test:e2e:noi-dung`: lệnh này build bản thật và vẽ mọi sơ đồ trong Chromium. CI cũng chạy bước này.
6. Kiểm riêng một câu, không ghi file nào: `npm run kiem-cau -- content/cau-hoi/<mang>/<id>.md [content/.nhap/tu-vung-<id>.yaml]` (đường dẫn tính theo thư mục đang đứng). Lệnh chạy đủ các quy tắc ở bảng trên, coi thuật ngữ trong file nháp như đã có trong `tu-vung.yaml`, cho `lien-quan` trỏ tới cả id trong bản đồ, và báo thêm lỗi `[mermaid]` (sơ đồ không parse được), `[tu-vung-nhap]` (file nháp sai, hoặc trùng thuật ngữ đã có mà khác nội dung) và `[kiem-cau]` (file câu không có hoặc không nằm ở `content/cau-hoi/<mang>/<id>.md`). Có lỗi thì thoát mã 1.

**Bản đồ chủ đề và thuật ngữ nháp.** `content/ban-do/<mang>.yaml` liệt kê các chủ đề sẽ viết của một mảng, mỗi mục có `id`, `tang`, `nhom`, `tinh-huong`, `vi-sao-senior`, `dau-vet` (ít nhất một; mỗi dấu vết có `ghi-chu`, loại `nguon` thì có `url` `https://`), `lien-quan`, `trang-thai` (`cho-viet` | `dang-viet` | `xong` | `bo`). id của mục là id của câu sẽ viết: câu đã có thì mục phải là `xong`, mục `xong` thì câu phải có. Định dạng đầy đủ ở [spec D2 mục 4](docs/superpowers/specs/2026-12-02-d2-noi-dung-react-js-design.md). Người viết không sửa `tu-vung.yaml` mà ghi thuật ngữ mới vào `content/.nhap/tu-vung-<id>.yaml`. Sau đó `npm run gop-tu-vung` gộp mọi file nháp vào `tu-vung.yaml`: mỗi file thành một nhóm `# --- <id> ---` ở cuối, thuật ngữ trong nhóm sắp theo chữ cái, thuật ngữ trùng y hệt thì bỏ qua, trùng khóa mà khác nội dung (hoặc chỉ khác hoa thường) thì báo lỗi và không ghi gì. Gộp xong thì xóa các file nháp đã gộp. Quy trình viết hàng loạt bằng nhiều agent (bốn vai, lô 10 câu, `npm run d2`) nằm ở `docs/superpowers/d2/` và spec D2.

**Repro.** Bằng chứng `loai: chay` cần thư mục `content/repro/<id>/` có `README.md` gồm ba mục `## Mục đích`, `## Lệnh chạy`, `## Kết quả kỳ vọng`. Nếu thư mục có `run.mjs`, CI sẽ chạy nó bằng Node (`npm run repro`). `run.mjs` phải **tự kiểm tra** kết quả: đúng kỳ vọng thì thoát mã 0, sai thì in lý do và thoát mã 1. Repro cần trình duyệt hoặc DevTools thì không có `run.mjs`; người đọc chạy tay theo README.

### Ba nhãn bằng chứng

| Nhãn | Trong file | Đảm bảo | **Không** đảm bảo |
|---|---|---|---|
| 🧪 đã chạy | `loai: chay`, `repro: repro/<id>/` | Thư mục repro tồn tại và README có đủ ba mục. Nếu có `run.mjs`, CI chạy nó mỗi lần push và đỏ khi kết quả sai kỳ vọng | Repro chạy tay không được CI chạy. Repro nào cũng chỉ chứng minh điều nó đo, trên máy đã đo. Không có gì tự kiểm tra rằng câu văn mô tả đúng kết quả repro |
| 📖 có nguồn | `loai: nguon`, `url: https://…` | Có một URL `https://`. Mỗi tuần một job kiểm tra link và **cảnh báo** khi link không mở được | Build **không** kiểm tra trang đó có thật sự nói điều câu văn khẳng định. Job kiểm tra link không xem anchor `#…` có đúng mục hay không |
| 💭 chưa kiểm | `loai: chua-kiem`, nên có `ghi-chu` | Người viết đã tự nhận đây là kinh nghiệm chung, chưa kiểm | Không đảm bảo gì về tính đúng. Hãy đọc như một ý kiến |

Nói ngắn gọn: **build kiểm tra rằng bằng chứng tồn tại, không kiểm tra rằng bằng chứng đúng.** Việc đó do người làm: mỗi câu mẫu trong repo đã qua một lượt kiểm chứng độc lập (mở từng nguồn, chạy từng repro) trước khi merge. Câu mới cũng nên làm như vậy. Repro trình duyệt (không có `run.mjs`) chỉ chạy tay, không có CI nào chạy.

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

Deploy đang **tắt có chủ ý**: hiện không có workflow deploy nào trong repo, và bật lên thì **app cùng toàn bộ nội dung sẽ công khai**. Khi đã quyết định bật:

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
- There are currently **3 sample questions** (`perf-03`, `ai-01`, `be-01`). The app has a single-key shortcut (Space reveals the answer, 1/2/3 grades it) that can be turned off in **Settings**.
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
  ban-do/<area>.yaml     topic map for each area (checked, never shipped in the app)
  .nhap/                 drafts: new glossary terms, fact-check reports, score sheets (not committed)
scripts/content/         content checks + JSON generation (npm run content), kiem-cau, gop-tu-vung
scripts/d2/              helpers for the D2 content batches (npm run d2); prompts and batch script in docs/superpowers/d2/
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
   - Any sentence with a **number plus a unit** (ms, s, %, KB, MB, GB, KiB, MiB, GiB, fps, req/s, and spelled-out units such as milliseconds, seconds, minutes, percent and the Vietnamese giây/phút/phần trăm) must contain an `{eN}` in the same sentence. Put `{eN}` before the full stop: the full stop ends the sentence, so an `{eN}` after it (or on another line) does not count. Headings and code are exempt.
   - HTML tags in prose must be in backticks, e.g. `` `<input>` `` (autolinks like `<https://…>` are fine). Headings must not contain `{eN}` or `[[…]]`.
   - Scenarios are presented as scenarios ("Suppose…", "The prompt is…"). Never invent personal anecdotes.
4. Run `npm run content`. Errors look like `file:line [rule] reason`. The rule names are listed in the table in the Vietnamese section: `cu-phap` (syntax), `frontmatter`, `muc` (sections and diagrams), `thuat-ngu` (glossary term), `bang-chung` (evidence), `lien-quan` (related ids), `so-lieu` (numbers need evidence), `html-tho` (raw HTML), `id-trung` (duplicate id), `danh-muc` (catalog files), `ban-do` (topic map).
5. Mermaid syntax is **not** checked by `npm run content`. `npm run kiem-cau` (step 6) parses each diagram in Node. To be sure a diagram renders, run `npm run test:e2e:noi-dung`, which builds the real content and renders every diagram in Chromium. CI runs this step too.
6. Check a single question without writing any file: `npm run kiem-cau -- content/cau-hoi/<area>/<id>.md [content/.nhap/tu-vung-<id>.yaml]` (paths are relative to your current directory). It runs every rule above, treats the terms in the draft file as already in `tu-vung.yaml`, lets `lien-quan` point at ids from the topic maps, and also reports `[mermaid]` (a diagram does not parse), `[tu-vung-nhap]` (bad draft file, or a term already in the glossary with different content) and `[kiem-cau]` (the question file is missing or not at `content/cau-hoi/<area>/<id>.md`). It exits with code 1 on any error.

**Topic maps and draft glossary terms.** `content/ban-do/<area>.yaml` lists the topics planned for an area. Each item has `id`, `tang`, `nhom`, `tinh-huong`, `vi-sao-senior`, `dau-vet` (at least one; each needs `ghi-chu`, and `nguon` needs an `https://` `url`), `lien-quan` and `trang-thai` (`cho-viet` | `dang-viet` | `xong` | `bo`). The item id is the id of the question to be written: if the question exists the item must be `xong`, and an item marked `xong` needs its question. The full format is in [spec D2 section 4](docs/superpowers/specs/2026-12-02-d2-noi-dung-react-js-design.md). Writers never edit `tu-vung.yaml`; new terms go to `content/.nhap/tu-vung-<id>.yaml`. `npm run gop-tu-vung` then merges every draft into `tu-vung.yaml`: each draft becomes a `# --- <id> ---` group at the end, terms inside a group are sorted alphabetically, identical duplicates are skipped, and a duplicate key with different content (or differing only in letter case) is an error that leaves everything untouched. Merged drafts are deleted. The multi-agent workflow for writing in batches (four roles, 10 questions per batch, `npm run d2`) is in `docs/superpowers/d2/` and the D2 spec.

**Repros.** `loai: chay` evidence needs a `content/repro/<id>/` folder with a `README.md` that has the three sections `## Mục đích` (purpose), `## Lệnh chạy` (how to run) and `## Kết quả kỳ vọng` (expected result). If the folder has a `run.mjs`, CI runs it with Node (`npm run repro`). A `run.mjs` must **check its own result**: exit code 0 when the result matches the expectation, otherwise print the reason and exit 1. Repros that need a browser or DevTools have no `run.mjs`; readers run them by hand following the README.

### The three evidence labels

| Label | In the file | Guarantees | Does **not** guarantee |
|---|---|---|---|
| 🧪 reproduced | `loai: chay`, `repro: repro/<id>/` | The repro folder exists and its README has all three sections. If there is a `run.mjs`, CI runs it on every push and fails when the result does not match | Manual repros are not run by CI. A repro proves only what it measures, on the machine it ran on. Nothing automatically checks that the prose describes the repro's result correctly |
| 📖 sourced | `loai: nguon`, `url: https://…` | There is an `https://` URL. A weekly job checks the link and **warns** when it does not open | The build does **not** check that the page actually says what the sentence claims. The link check does not verify that a `#…` anchor points at the right section |
| 💭 unverified | `loai: chua-kiem`, ideally with `ghi-chu` (note) | The author has marked this as general experience that has not been checked | Nothing about correctness. Read it as an opinion |

In short: **the build checks that evidence exists, not that it is correct.** That part is done by people: every sample question in this repo went through an independent fact-check (open every source, run every repro) before it was merged. New questions should do the same. Browser repros (no `run.mjs`) are only ever run by hand; no CI runs them.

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

Deploys are **off on purpose**: no deploy workflow exists in this repo, and turning one on **makes the app and all content public**. Once you decide to enable them:

1. In **Settings → Pages**, set **Source** to **GitHub Actions**. Private repositories may need a paid plan for Pages; check yours.
2. Create `.github/workflows/deploy-pages.yml` with the workflow shown in the Vietnamese section above (it builds with `npm run build` and deploys `dist/` using `actions/checkout@v7`, `actions/setup-node@v7`, `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5` and `actions/deploy-pages@v5`).
3. Push to `main`. The app uses hash routing and `base: './'`, so it works under the sub-path `https://<user>.github.io/<repo>/` with no extra configuration.

To share privately without publishing, send the single file `dist-offline/index.html`.
