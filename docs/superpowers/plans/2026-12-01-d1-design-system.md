# D1 — Design system và giao diện mới: Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Áp design system "phong cách C" (thẻ bo tròn, màu rực, nút chấm to, màu theo 3 nhóm mảng, thương hiệu tím) cho cả 6 trang của web app, ở cả chế độ sáng và tối đạt WCAG AA, bản một file vẫn chạy bằng `file://`, và chừa ô `data-slot="gamification"` cho D2.

**Architecture:** Tailwind CSS v4 chạy lúc build qua plugin `@tailwindcss/vite`, sinh CSS tĩnh. Token màu khai báo bằng `@theme static` trong `app/src/styles/tokens.css`, đặt tên theo ý nghĩa. Chế độ tối ghi đè biến CSS dưới hai selector đang dùng (`prefers-color-scheme` khi không có `data-theme="sang"`, và `:root[data-theme='toi']`), nên component chỉ gọi tên token, không viết `dark:`. Một test đọc `tokens.css`, tính tỉ lệ tương phản WCAG cho danh sách cặp chữ/nền và thành phần giao diện ở cả hai chế độ. Bộ component trong `app/src/ui/` bọc phần tử HTML gốc nên role và tên truy cập không đổi. HTML do pipeline sinh (`.prose`, tooltip, popover, sơ đồ) được tạo kiểu bằng CSS thường trong `@layer components`. Sơ đồ Mermaid dùng theme `base` với màu lấy từ token và được vẽ lại khi đổi sáng/tối. CSS cũ được giữ tạm trong `@layer base` (biến cũ trỏ sang token) để app không vỡ giữa chừng, và bị xóa ở task cuối.

**Tech Stack:** Vite 8.3.8, React 19, TypeScript 5.9. Gói mới (đã xác minh bằng `npm view` ngày 2026-12-01): `tailwindcss@4.3.5`, `@tailwindcss/vite@4.3.5` (peerDependencies `vite: ^5.2.0 || ^6 || ^7 || ^8`, nên dùng được với Vite 8, không cần `@tailwindcss/postcss`), `lucide-react@1.85.0` (peer `react ^16.5.1 || ^17 || ^18 || ^19`), `@fontsource/be-vietnam-pro@5.3.0`. Test vẫn là Vitest 4, Testing Library, Playwright và `@axe-core/playwright`.

**Spec:** [docs/superpowers/specs/2026-12-01-d1-design-system-design.md](../specs/2026-12-01-d1-design-system-design.md)

**Chênh lệch so với spec, ghi rõ ở đây:**

- **Giá trị màu.** Các gợi ý ở spec mục 4 được giữ, trừ chỗ cần thêm để đạt tương phản. Màu nhóm gốc (`--color-nhom-ngoai` `#0d9488`, `--color-nhom-ai` `#db2777`) chỉ dùng cho viền, chấm màu, thanh tiến độ, nơi chỉ cần 3:1. Chữ trên nền nhạt dùng biến thể `-dam` (`#115e59`, `#9d174d`). Mọi cặp trong test đã được tính trước bằng script, chỗ thấp nhất là 3.15:1 (UI, sáng) và 4.57:1 (chữ, sáng). Bảng đầy đủ ở Task 1.
- **Thêm token `--color-canh-bao-nhat`.** Spec chỉ liệt kê `--color-canh-bao`. Băng cảnh báo lưu trữ cần một màu nền, nên `canh-bao` là màu chữ và `canh-bao-nhat` là màu nền.
- **Font tự khai báo `@font-face`, không import CSS của Fontsource.** File CSS theo subset của `@fontsource/be-vietnam-pro` (ví dụ `latin-400.css`) **không có `unicode-range`**, nên khai báo cả `latin` lẫn `vietnamese` cùng độ đậm sẽ làm face sau đè face trước. Mỗi `src` của Fontsource còn kèm bản `.woff` dự phòng, và bản một file sẽ nhúng cả hai. Vì vậy `app/src/styles/fonts.css` tự khai báo 6 face, mỗi face chỉ dùng woff2, `unicode-range` chép từ `400.css` của gói. Đường dẫn trỏ tương đối vào `node_modules` vì `exports` của gói ánh xạ `./*` sang `./*.css`, nên import kiểu `@fontsource/be-vietnam-pro/files/x.woff2` không dùng được.
- **Font được nhúng nhờ `vite-plugin-singlefile`.** Plugin đặt `build.assetsInlineLimit = () => true` (xem `node_modules/vite-plugin-singlefile/dist/esm/index.js`), nên woff2 thành `data:font/woff2;base64,...` trong CSS. Không cần thêm cấu hình. Task 2 và Task 12 kiểm tra điều này bằng `grep` và bằng E2E.
- **Spec mục 8 nói "hiện chỉ quét axe chế độ sáng".** Thực tế `app/e2e/a11y.spec.ts` đã quét 6 trang với `emulateMedia({ colorScheme: 'light' | 'dark' })`. Đường đó chỉ kiểm selector `@media (prefers-color-scheme: dark)`. Task 12 thêm phần quét khi `data-theme` được đặt qua trang Cài đặt và ngược với cài đặt hệ thống, để kiểm cả selector `:root[data-theme='toi']` và `data-theme='sang'`.
- **Mermaid: thêm tùy chọn `mau`, không đổi hành vi mặc định.** `renderMermaid` hiện được test với lời gọi `initialize` chính xác (`theme: 'default'`). Để không phải sửa test ngoài phạm vi spec mục 7, tùy chọn mới `mau` là tùy chọn có thể bỏ: có `mau` thì dùng `theme: 'base'` và `themeVariables`; không có thì giữ như cũ. `RichHtml` luôn truyền `mau`.
- **Huy hiệu "Hôm nay · N".** Test hiện có tìm liên kết theo tên chính xác `'Hôm nay'`. Số N hiện bằng `Badge` có `aria-hidden`, và được đọc qua `aria-describedby` trỏ tới một `span.sr-only` ghi "N câu đến hạn". Tên liên kết giữ nguyên.
- **GradeButton hiện khoảng ôn lại.** Test hiện có tìm nút theo tên `'Chắc'`. Khoảng ôn lại ("sau 7 ngày") nằm trong nút với `aria-hidden`, nút trỏ tới nó bằng `aria-describedby`. Tên nút giữ nguyên.
- **Nút trên nền màu.** `Button` có thêm biến thể `tren-mau` (nền bề mặt, chữ thương hiệu) cho nút "Bắt đầu ôn" trên thẻ hero gradient. Không có `tailwind-merge`, nên không thể ghi đè màu nền bằng `className`.
- **Điểm ngắt.** Ngăn kéo dùng `max-md:` của Tailwind (`width < 48rem`). CSS cũ dùng `max-width: 48rem` (gồm cả đúng 48rem). Lệch 1px ở đúng 768px, chấp nhận được.
- **Thẻ hero trang Hôm nay.** Theo mockup đã duyệt, tiêu đề là "N câu hôm nay" (câu mới + câu ôn lại), dòng phụ "X câu mới · Y câu ôn lại". Bỏ dòng "N câu chưa học · Học câu mới" vì trùng. "Bắt đầu ôn" tới câu đến hạn đầu tiên, nếu không có thì câu mới đầu tiên. Vì vậy đã sửa assertion của test cũ trong `TodayPage.test.tsx` (test "chưa ôn gì…", dòng `'2 câu đến hạn'`) và `app/e2e/study.spec.ts` (dòng "câu chưa học"), ngoài danh sách mục 7 của spec. Commit 6f1ce55.
- **Huy hiệu "Hôm nay · N" dùng tổng câu hôm nay.** Spec mục 6.1 ghi "số câu đến hạn". Huy hiệu ở thanh trên dùng cùng con số tổng với thẻ hero (câu mới + câu ôn lại, tính bằng `demHomNay`), để hai số luôn khớp như mockup. Phần mô tả qua `aria-describedby` vì thế ghi "N câu hôm nay".

---

## Cấu trúc file

```
package.json, package-lock.json   (sửa) thêm tailwindcss, @tailwindcss/vite, lucide-react, @fontsource/be-vietnam-pro
vite.config.ts                     (sửa) thêm plugin tailwindcss()
app/src/
  main.tsx                         (sửa) import styles/fonts.css trước styles.css
  styles.css                       (viết lại) @import tailwindcss + tokens; @layer base (nền chung);
                                   @layer components (.prose, tooltip, popover, button.ev, mermaid);
                                   @utility lien-ket; khối CSS cũ tạm thời (xóa ở Task 12)
  styles/
    tokens.css                     (mới) @theme static + hai khối ghi đè chế độ tối
    fonts.css                      (mới) 6 @font-face Be Vietnam Pro, chỉ woff2
    tuong-phan.ts                  (mới) độ sáng tương đối, tỉ lệ tương phản WCAG, đọc khối token
    tuong-phan.test.ts             (mới)
    tokens.test.ts                 (mới) đủ token, hai khối tối khớp nhau, mọi cặp đạt ngưỡng
  ui/                              (mới) bộ component kiểu shadcn, tự viết
    cn.ts, cn.test.ts              nối class có điều kiện
    mang-giao-dien.ts(+test)       mangId → icon; nhóm → class màu; trạng thái → màu chip
    icon-muc.ts                    key mục ## → icon
    Button.tsx                     Button (<button>), ButtonLink (<a>), lopNut()
    Badge.tsx, Chip.tsx, Card.tsx, Kbd.tsx, ProgressBar.tsx, Callout.tsx,
    AreaIcon.tsx, EvidenceTag.tsx, GradeButton.tsx
    nguyen-tu.test.tsx             test cho các component nguyên tử
    PillGroup.tsx(+test)           fieldset + radio dạng viên thuốc
    Switch.tsx(+test)              checkbox dạng công tắc
  lib/
    use-study-keys.ts              (sửa) export dangGo()
    use-phim-tim.ts                (mới) phím / → focus ô tìm nhanh
    use-che-do-toi.ts(+test)       (mới) đang ở chế độ tối hay không (cài đặt + hệ thống)
    danh-dau.ts(+test)             (mới) bọc từ khớp trong <mark>, không phân biệt dấu
    status.ts, status.test.ts      (sửa) thêm demHomNay()
    i18n.ts                        (sửa) thêm khóa mới
  render/
    mermaid-theme.ts(+test)        (mới) themeVariables theo token, sáng và tối
    mermaid.ts, mermaid.test.ts    (sửa) tùy chọn `mau`, lưu nguồn, khoiPhucMermaid()
  components/
    TopBar.tsx(+test mới), Sidebar.tsx(+test mới), StorageBanner.tsx, GradeButtons.tsx(+test mới),
    RichHtml.tsx(+test), PageErrorBoundary.tsx    (sửa) giao diện mới
  pages/*.tsx                      (sửa) giao diện mới; AreaPage.test.tsx, TodayPage.test.tsx,
                                   QuestionPage.test.tsx (sửa/thêm test)
  App.tsx, App.test.tsx            (sửa) bố cục, ngăn kéo; test thanh bên dùng radio
app/e2e/
  giao-dien.spec.ts                (mới) phím /, vẽ lại sơ đồ khi đổi sáng/tối, thanh chấm dính đáy
  a11y.spec.ts                     (thêm test) quét khi data-theme đặt qua Cài đặt
  offline.spec.ts                  (thêm test) font trong bundle, không có request ra ngoài
```

**Test cũ phải sửa (chỉ do spec mục 7.1, select → PillGroup radio):**

| File | Test | Sửa |
|---|---|---|
| `app/src/App.test.tsx` | `thanh bên: mảng kèm tiến độ, lọc theo tầng` | `await user.selectOptions(within(nav).getByLabelText('Tầng'), 'vung');` → `await user.click(within(nav).getByRole('radio', { name: 'Vững' }));` |
| `app/src/pages/AreaPage.test.tsx` | `đổi bộ lọc thì cập nhật URL` | `await user.selectOptions(await screen.findByLabelText('Tầng'), 'sau');` → `await user.click(await screen.findByRole('radio', { name: 'Sâu' }));` |

Đã kiểm bằng `grep -rn "selectOptions\|combobox" app/src app/e2e`: chỉ có hai chỗ trên. Không có E2E nào dùng `<select>`. Các thay đổi khác ở mục 7 (thanh chấm dính đáy, phím `/`, `demHomNay`) chỉ **thêm** test mới.

**Lệnh hay dùng:**

- Unit và component: `npx vitest run <đường dẫn>`, toàn bộ: `npm test`
- Typecheck: `npm run typecheck`
- E2E fixture: `npm run test:e2e` (build fixture rồi chạy Playwright). Một file: `npm run test:e2e -- app/e2e/giao-dien.spec.ts`
- E2E nội dung thật: `npm run build && npm run e2e:noi-dung`

Repo chạy trên Windows với Bash kiểu POSIX (Git Bash). Mọi lệnh dưới đây chạy ở thư mục gốc repo.

---

### Task 1: Token màu và test tương phản

Spec mục 4 và mục 8. Task này chưa cần Tailwind: `tokens.css` chỉ là một file được test đọc. Task 2 mới nối nó vào app.

**Files:**
- Create: `app/src/styles/tuong-phan.ts`
- Create: `app/src/styles/tokens.css`
- Test: `app/src/styles/tuong-phan.test.ts`, `app/src/styles/tokens.test.ts`

- [ ] **Step 1: Viết test cho module tương phản, `app/src/styles/tuong-phan.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { docKhoiToken, doSangTuongDoi, tiLeTuongPhan } from './tuong-phan';

describe('doSangTuongDoi', () => {
  it('trắng là 1, đen là 0', () => {
    expect(doSangTuongDoi('#ffffff')).toBeCloseTo(1, 10);
    expect(doSangTuongDoi('#000000')).toBe(0);
  });

  it('không nhận màu không phải #rrggbb', () => {
    expect(() => doSangTuongDoi('#fff')).toThrow('Màu không hợp lệ: #fff');
    expect(() => doSangTuongDoi('red')).toThrow();
  });
});

describe('tiLeTuongPhan', () => {
  it('trắng/đen là 21:1, cùng màu là 1:1', () => {
    expect(tiLeTuongPhan('#ffffff', '#000000')).toBeCloseTo(21, 10);
    expect(tiLeTuongPhan('#6d28d9', '#6d28d9')).toBeCloseTo(1, 10);
  });

  it('#777777 trên trắng ≈ 4.48:1 (ví dụ kinh điển: chưa đạt 4.5)', () => {
    expect(tiLeTuongPhan('#777777', '#ffffff')).toBeCloseTo(4.478, 3);
  });

  it('không phụ thuộc thứ tự', () => {
    expect(tiLeTuongPhan('#1e1b4b', '#f5f3ff')).toBe(tiLeTuongPhan('#f5f3ff', '#1e1b4b'));
  });
});

describe('docKhoiToken', () => {
  const CSS = `
@theme static {
  --color-*: initial;
  --color-nen: #F5F3FF;
  --radius-sm: 0.375rem;
}
:root[data-theme='toi'] {
  color-scheme: dark;
  --color-nen: #13111c;
}`;

  it('chỉ lấy biến --color-* có giá trị hex 6 chữ số trong đúng khối, đổi về chữ thường', () => {
    expect(docKhoiToken(CSS, '@theme static {')).toEqual({ nen: '#f5f3ff' });
    expect(docKhoiToken(CSS, ":root[data-theme='toi'] {")).toEqual({ nen: '#13111c' });
  });

  it('không thấy khối thì ném lỗi có tên khối', () => {
    expect(() => docKhoiToken(CSS, ':root.khong-co {')).toThrow('Không thấy khối ":root.khong-co {"');
  });
});
```

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run app/src/styles/tuong-phan.test.ts`
Expected: FAIL, `Failed to resolve import "./tuong-phan" from "app/src/styles/tuong-phan.test.ts"`.

- [ ] **Step 3: Viết `app/src/styles/tuong-phan.ts`**

```ts
/**
 * Tương phản màu theo WCAG 2.x, dùng cho test token (spec D1 mục 8).
 * https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
 */

/** Độ sáng tương đối của màu sRGB dạng #rrggbb, từ 0 (đen) tới 1 (trắng). */
export function doSangTuongDoi(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Màu không hợp lệ: ${hex}`);
  const n = Number.parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Tỉ lệ tương phản giữa hai màu, từ 1 tới 21. Không phụ thuộc thứ tự. */
export function tiLeTuongPhan(a: string, b: string): number {
  const [sang, toi] = [doSangTuongDoi(a), doSangTuongDoi(b)].sort((x, y) => y - x);
  return (sang + 0.05) / (toi + 0.05);
}

/** Đầu các khối trong tokens.css. Khối không lồng nhau nên đọc tới dấu } đầu tiên là đủ. */
export const MO_SANG = '@theme static {';
export const MO_TOI_HE_THONG = ":root:not([data-theme='sang']) {";
export const MO_TOI = ":root[data-theme='toi'] {";

/** Đọc các biến `--color-<ten>: #rrggbb;` trong khối bắt đầu bằng `moDau`. Trả về { ten: '#rrggbb' }. */
export function docKhoiToken(css: string, moDau: string): Record<string, string> {
  const dau = css.indexOf(moDau);
  if (dau === -1) throw new Error(`Không thấy khối "${moDau}"`);
  const batDau = dau + moDau.length;
  const ket = css.indexOf('}', batDau);
  const ra: Record<string, string> = {};
  for (const m of css.slice(batDau, ket).matchAll(/--color-([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    ra[m[1]] = m[2].toLowerCase();
  }
  return ra;
}

export interface BoToken {
  sang: Record<string, string>;
  toi: Record<string, string>;
  toiHeThong: Record<string, string>;
}

export function docTokens(css: string): BoToken {
  return {
    sang: docKhoiToken(css, MO_SANG),
    toi: docKhoiToken(css, MO_TOI),
    toiHeThong: docKhoiToken(css, MO_TOI_HE_THONG),
  };
}
```

- [ ] **Step 4: Chạy test, phải PASS**

Run: `npx vitest run app/src/styles/tuong-phan.test.ts`
Expected: PASS, 7 test.

- [ ] **Step 5: Viết test token, `app/src/styles/tokens.test.ts`**

```ts
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { docTokens, tiLeTuongPhan } from './tuong-phan';

// Không dùng `new URL('…', import.meta.url)`: trong project jsdom, Vite đổi cú pháp đó thành URL asset.
const CSS = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'tokens.css'), 'utf8');
const TOKENS = docTokens(CSS);

const BA_BIEN_THE = ['nhom-loi', 'nhom-ngoai', 'nhom-ai', 'diem-chua', 'diem-tam', 'diem-chac', 'bc-chay', 'bc-nguon', 'bc-chua-kiem'];
const NHOM = ['nhom-loi', 'nhom-ngoai', 'nhom-ai'];
const KHAC = ['diem-chua', 'diem-tam', 'diem-chac', 'bc-chay', 'bc-nguon', 'bc-chua-kiem'];

/** Spec mục 4, cộng canh-bao-nhat (nền băng cảnh báo). */
const BAT_BUOC = [
  'nen', 'be-mat', 'be-mat-2', 'chu', 'chu-phu', 'vien',
  'thuong-hieu', 'thuong-hieu-nhat', 'tren-thuong-hieu',
  ...BA_BIEN_THE.flatMap((t) => [t, `${t}-nhat`, `${t}-dam`]),
  'canh-bao', 'canh-bao-nhat', 'loi', 'on',
];

/** [màu chữ, màu nền]: chữ thường, cần ≥ 4.5:1. Mỗi cặp ứng với một chỗ dùng thật trong giao diện. */
const CAP_CHU: [string, string][] = [
  ['chu', 'nen'], ['chu', 'be-mat'], ['chu', 'be-mat-2'], ['chu', 'thuong-hieu-nhat'],
  ['chu', 'diem-tam-nhat'], // nội dung trong Callout "Bẫy"
  ['chu', 'nhom-loi-nhat'], ['chu', 'nhom-ngoai-nhat'], ['chu', 'nhom-ai-nhat'],
  ['chu-phu', 'nen'], ['chu-phu', 'be-mat'], ['chu-phu', 'be-mat-2'], ['chu-phu', 'thuong-hieu-nhat'],
  ['thuong-hieu', 'nen'], ['thuong-hieu', 'be-mat'], ['thuong-hieu', 'be-mat-2'], ['thuong-hieu', 'thuong-hieu-nhat'],
  ['thuong-hieu', 'diem-tam-nhat'], // liên kết trong Callout "Bẫy"
  ['tren-thuong-hieu', 'thuong-hieu'],
  ['tren-thuong-hieu', 'nhom-ai-dam'], // đầu cuối của gradient thẻ hero
  ['canh-bao', 'canh-bao-nhat'],
  ['loi', 'nen'], ['loi', 'be-mat'], ['on', 'nen'], ['on', 'be-mat'],
  ...NHOM.flatMap((g): [string, string][] => [[`${g}-dam`, `${g}-nhat`], [`${g}-dam`, 'be-mat'], [`${g}-dam`, 'nen']]),
  ...KHAC.flatMap((g): [string, string][] => [[`${g}-dam`, `${g}-nhat`], [`${g}-dam`, 'be-mat']]),
];

/** [màu thành phần, màu kề bên]: viền ô nhập, chấm màu, thanh tiến độ, viền nút chấm; cần ≥ 3:1. */
const CAP_UI: [string, string][] = [
  ['vien', 'nen'], ['vien', 'be-mat'],
  ...NHOM.flatMap((g): [string, string][] => [[g, 'be-mat'], [g, 'nen'], [g, 'be-mat-2']]),
  ...KHAC.map((g): [string, string] => [g, 'be-mat']),
];

function duoiNguong(cap: [string, string][], bang: Record<string, string>, nguong: number): string[] {
  return cap
    .map(([chu, nen]) => ({ cap: `${chu} / ${nen}`, tiLe: tiLeTuongPhan(bang[chu], bang[nen]) }))
    .filter((x) => !(x.tiLe >= nguong))
    .map((x) => `${x.cap}: ${x.tiLe.toFixed(2)}`);
}

describe('tokens.css', () => {
  it('đủ token bắt buộc ở chế độ sáng, chế độ tối có đúng cùng bộ khóa', () => {
    expect(Object.keys(TOKENS.sang).sort()).toEqual([...BAT_BUOC].sort());
    expect(Object.keys(TOKENS.toi).sort()).toEqual([...BAT_BUOC].sort());
  });

  it('khối tối theo hệ thống và khối data-theme="toi" giống hệt nhau', () => {
    expect(TOKENS.toiHeThong).toEqual(TOKENS.toi);
  });

  for (const che of ['sang', 'toi'] as const) {
    it(`${che}: chữ thường ≥ 4.5:1`, () => {
      expect(duoiNguong(CAP_CHU, TOKENS[che], 4.5)).toEqual([]);
    });

    it(`${che}: thành phần giao diện ≥ 3:1`, () => {
      expect(duoiNguong(CAP_UI, TOKENS[che], 3)).toEqual([]);
    });
  }
});
```

- [ ] **Step 6: Chạy test, phải FAIL**

Run: `npx vitest run app/src/styles/tokens.test.ts`
Expected: FAIL, `ENOENT: no such file or directory, open '…app\src\styles\tokens.css'`.

- [ ] **Step 7: Viết `app/src/styles/tokens.css`**

Giá trị dưới đây đã được tính trước: 45 cặp chữ và 17 cặp UI đều đạt ở cả hai chế độ. Thấp nhất: sáng `on / nen` 4.57, `nhom-ngoai / be-mat-2` 3.15; tối `thuong-hieu / diem-tam-nhat` 4.83, `vien / be-mat` 3.64. Lưu ý: ở chế độ sáng `vien` trên `be-mat-2` chỉ 2.99:1, nên ô nhập luôn có nền `be-mat`, không dùng nền `be-mat-2`.

```css
/*
 * Token của D1 (spec mục 4). Tên theo ý nghĩa, không theo màu.
 * Giá trị màu phải là hex 6 chữ số: tokens.test.ts đọc file này để kiểm tương phản.
 * Hai khối chế độ tối phải giống hệt nhau (test kiểm tra). Không viết dấu } trong chú thích bên trong khối.
 */
@theme static {
  --color-*: initial;

  /* Nền, chữ */
  --color-nen: #f5f3ff;
  --color-be-mat: #ffffff;
  --color-be-mat-2: #ede9fe;
  --color-chu: #1e1b4b;
  --color-chu-phu: #4c4766;
  --color-vien: #8a84a3;

  /* Thương hiệu */
  --color-thuong-hieu: #6d28d9;
  --color-thuong-hieu-nhat: #ede9fe;
  --color-tren-thuong-hieu: #ffffff;

  /* Nhóm mảng: gốc cho viền và chấm màu, -nhat là nền nhạt, -dam là chữ */
  --color-nhom-loi: #7c3aed;
  --color-nhom-loi-nhat: #f3e8ff;
  --color-nhom-loi-dam: #5b21b6;
  --color-nhom-ngoai: #0d9488;
  --color-nhom-ngoai-nhat: #ccfbf1;
  --color-nhom-ngoai-dam: #115e59;
  --color-nhom-ai: #db2777;
  --color-nhom-ai-nhat: #fce7f3;
  --color-nhom-ai-dam: #9d174d;

  /* Chấm điểm */
  --color-diem-chua: #dc2626;
  --color-diem-chua-nhat: #fee2e2;
  --color-diem-chua-dam: #991b1b;
  --color-diem-tam: #d97706;
  --color-diem-tam-nhat: #fef3c7;
  --color-diem-tam-dam: #92400e;
  --color-diem-chac: #16a34a;
  --color-diem-chac-nhat: #dcfce7;
  --color-diem-chac-dam: #166534;

  /* Bằng chứng */
  --color-bc-chay: #16a34a;
  --color-bc-chay-nhat: #dcfce7;
  --color-bc-chay-dam: #166534;
  --color-bc-nguon: #2563eb;
  --color-bc-nguon-nhat: #dbeafe;
  --color-bc-nguon-dam: #1e40af;
  --color-bc-chua-kiem: #6b7280;
  --color-bc-chua-kiem-nhat: #f3f4f6;
  --color-bc-chua-kiem-dam: #374151;

  /* Trạng thái */
  --color-canh-bao: #92400e;
  --color-canh-bao-nhat: #fef3c7;
  --color-loi: #b91c1c;
  --color-on: #15803d;

  /* Hình khối */
  --radius-sm: 0.375rem;
  --radius-md: 0.5rem;
  --radius-lg: 0.75rem;
  --radius-xl: 1rem;
  --shadow-the: 0 1px 2px 0 rgb(30 27 75 / 0.06), 0 4px 16px -4px rgb(30 27 75 / 0.1);
  --shadow-noi: 0 12px 32px -8px rgb(109 40 217 / 0.35);
  --font-sans: 'Be Vietnam Pro', ui-sans-serif, system-ui, 'Segoe UI', Roboto, sans-serif;
  --font-mono: ui-monospace, 'Cascadia Code', Consolas, 'Liberation Mono', monospace;
}

:root {
  color-scheme: light;
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme='sang']) {
    color-scheme: dark;
    --color-nen: #13111c;
    --color-be-mat: #1f1b2e;
    --color-be-mat-2: #2a2540;
    --color-chu: #ede9fe;
    --color-chu-phu: #b9b3d4;
    --color-vien: #77709a;
    --color-thuong-hieu: #a78bfa;
    --color-thuong-hieu-nhat: #2e2257;
    --color-tren-thuong-hieu: #13111c;
    --color-nhom-loi: #a78bfa;
    --color-nhom-loi-nhat: #2e2257;
    --color-nhom-loi-dam: #ddd6fe;
    --color-nhom-ngoai: #2dd4bf;
    --color-nhom-ngoai-nhat: #123b37;
    --color-nhom-ngoai-dam: #99f6e4;
    --color-nhom-ai: #f472b6;
    --color-nhom-ai-nhat: #4a1530;
    --color-nhom-ai-dam: #fbcfe8;
    --color-diem-chua: #f87171;
    --color-diem-chua-nhat: #451a1a;
    --color-diem-chua-dam: #fecaca;
    --color-diem-tam: #fbbf24;
    --color-diem-tam-nhat: #422c0b;
    --color-diem-tam-dam: #fde68a;
    --color-diem-chac: #4ade80;
    --color-diem-chac-nhat: #133a22;
    --color-diem-chac-dam: #bbf7d0;
    --color-bc-chay: #4ade80;
    --color-bc-chay-nhat: #133a22;
    --color-bc-chay-dam: #bbf7d0;
    --color-bc-nguon: #60a5fa;
    --color-bc-nguon-nhat: #172b4d;
    --color-bc-nguon-dam: #bfdbfe;
    --color-bc-chua-kiem: #9ca3af;
    --color-bc-chua-kiem-nhat: #2a2a33;
    --color-bc-chua-kiem-dam: #e5e7eb;
    --color-canh-bao: #fde68a;
    --color-canh-bao-nhat: #3d2e00;
    --color-loi: #fca5a5;
    --color-on: #86efac;
  }
}

:root[data-theme='toi'] {
  color-scheme: dark;
  --color-nen: #13111c;
  --color-be-mat: #1f1b2e;
  --color-be-mat-2: #2a2540;
  --color-chu: #ede9fe;
  --color-chu-phu: #b9b3d4;
  --color-vien: #77709a;
  --color-thuong-hieu: #a78bfa;
  --color-thuong-hieu-nhat: #2e2257;
  --color-tren-thuong-hieu: #13111c;
  --color-nhom-loi: #a78bfa;
  --color-nhom-loi-nhat: #2e2257;
  --color-nhom-loi-dam: #ddd6fe;
  --color-nhom-ngoai: #2dd4bf;
  --color-nhom-ngoai-nhat: #123b37;
  --color-nhom-ngoai-dam: #99f6e4;
  --color-nhom-ai: #f472b6;
  --color-nhom-ai-nhat: #4a1530;
  --color-nhom-ai-dam: #fbcfe8;
  --color-diem-chua: #f87171;
  --color-diem-chua-nhat: #451a1a;
  --color-diem-chua-dam: #fecaca;
  --color-diem-tam: #fbbf24;
  --color-diem-tam-nhat: #422c0b;
  --color-diem-tam-dam: #fde68a;
  --color-diem-chac: #4ade80;
  --color-diem-chac-nhat: #133a22;
  --color-diem-chac-dam: #bbf7d0;
  --color-bc-chay: #4ade80;
  --color-bc-chay-nhat: #133a22;
  --color-bc-chay-dam: #bbf7d0;
  --color-bc-nguon: #60a5fa;
  --color-bc-nguon-nhat: #172b4d;
  --color-bc-nguon-dam: #bfdbfe;
  --color-bc-chua-kiem: #9ca3af;
  --color-bc-chua-kiem-nhat: #2a2a33;
  --color-bc-chua-kiem-dam: #e5e7eb;
  --color-canh-bao: #fde68a;
  --color-canh-bao-nhat: #3d2e00;
  --color-loi: #fca5a5;
  --color-on: #86efac;
}
```

- [ ] **Step 8: Chạy test, phải PASS**

Run: `npx vitest run app/src/styles`
Expected: PASS, 13 test (7 ở `tuong-phan.test.ts`, 6 ở `tokens.test.ts`).

Nếu sau này ai đổi một màu và làm một cặp tụt dưới ngưỡng, test in ra đúng cặp và tỉ lệ, ví dụ `["nhom-ngoai / be-mat-2: 2.80"]`.

- [ ] **Step 9: Commit**

```bash
git add app/src/styles/tuong-phan.ts app/src/styles/tuong-phan.test.ts app/src/styles/tokens.css app/src/styles/tokens.test.ts
git commit -m "$(cat <<'EOF'
D1: token màu sáng/tối và test tương phản WCAG

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: Cài Tailwind v4, font, lucide và nối vào Vite

Mục tiêu: sau task này app dùng token và font mới, mọi test cũ vẫn xanh, giao diện cũ vẫn dùng được (CSS cũ giữ tạm, biến cũ trỏ sang token). Đo dung lượng bản một file trước và sau.

**Files:**
- Modify: `package.json`, `package-lock.json` (qua npm)
- Modify: `vite.config.ts`
- Create: `app/src/styles/fonts.css`
- Modify: `app/src/styles.css` (viết lại)
- Modify: `app/src/main.tsx`
- Test: `app/e2e/offline.spec.ts` (thêm một test)

- [ ] **Step 1: Đo bản một file TRƯỚC khi đổi**

```bash
npm run build:offline
wc -c dist-offline/index.html
```

Expected: build thành công. Ghi lại số byte (ở lần build ngày 2026-11-27 là `5792760`, nhưng phải đo lại vì nội dung đã đổi). Gọi số này là **TRƯỚC**.

- [ ] **Step 2: Cài gói theo từng nhóm nhỏ**

npm 10 trong repo từng crash arborist khi cài nhiều gói một lúc, nên cài ba lần:

```bash
npm install -D tailwindcss@4.3.5 @tailwindcss/vite@4.3.5
npm install lucide-react@1.85.0
npm install @fontsource/be-vietnam-pro@5.3.0
npm ci
```

Expected: `package.json` có `"tailwindcss": "^4.3.5"` và `"@tailwindcss/vite": "^4.3.5"` trong `devDependencies`; `"lucide-react": "^1.85.0"` và `"@fontsource/be-vietnam-pro": "^5.3.0"` trong `dependencies`. `npm ci` chạy xong không lỗi, tức lock file khớp. Nếu `npm install` crash với lỗi arborist (`Cannot read properties of null`), xóa `node_modules` (`rm -rf node_modules`), chạy `npm ci`, rồi cài lại đúng nhóm vừa hỏng.

Kiểm tra file font cần dùng có mặt:

```bash
ls node_modules/@fontsource/be-vietnam-pro/files | grep -E '^be-vietnam-pro-(latin|vietnamese)-(400|600|800)-normal\.woff2$'
```

Expected: đúng 6 dòng.

- [ ] **Step 3: Viết test E2E cho font trong bản một file, thêm vào cuối `app/e2e/offline.spec.ts`**

Đổi dòng import đầu file thành:

```ts
import { readdirSync, readFileSync } from 'node:fs';
```

Thêm test:

```ts
test('bản một file: 6 font woff2 nhúng sẵn, font được dùng, không có request ra ngoài', async ({ page }) => {
  const html = readFileSync(`${DIR}index.html`, 'utf8');
  expect(html.match(/data:font\/woff2;base64,/g)).toHaveLength(6);
  expect(html).not.toMatch(/url\([^)]*\.woff2?\)/);

  const ngoai: string[] = [];
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:')) ngoai.push(u);
  });
  await page.goto(`${pathToFileURL(`${DIR}index.html`).href}#/`);
  await expect(page.getByRole('heading', { level: 1, name: 'Hôm nay' })).toBeVisible();
  const daTai = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts]
      .filter((f) => f.family.replace(/["']/g, '') === 'Be Vietnam Pro' && f.status === 'loaded')
      .map((f) => f.weight);
  });
  expect(daTai.length).toBeGreaterThan(0);
  expect(ngoai).toEqual([]);
});
```

- [ ] **Step 4: Chạy test, phải FAIL**

Run: `npm run test:e2e -- app/e2e/offline.spec.ts`
Expected: test mới FAIL ở `toHaveLength(6)` (`Received: null`, chưa có font nào). Test cũ trong file vẫn PASS.

- [ ] **Step 5: Thêm plugin vào `vite.config.ts`**

Thêm import (sau dòng `import react from '@vitejs/plugin-react';`):

```ts
import tailwindcss from '@tailwindcss/vite';
```

Đổi dòng `plugins`:

```ts
    plugins: [tailwindcss(), react(), ...(offline ? [viteSingleFile()] : [])],
```

- [ ] **Step 6: Viết `app/src/styles/fonts.css`**

```css
/*
 * Be Vietnam Pro: 3 độ đậm (400, 600, 800) × 2 subset (latin, vietnamese), chỉ woff2.
 * Không import CSS của @fontsource: file theo subset không có unicode-range, và mỗi src kèm .woff
 * mà bản một file sẽ nhúng thừa. unicode-range chép từ @fontsource/be-vietnam-pro@5.3.0/400.css.
 * Đường dẫn trỏ thẳng vào node_modules vì "exports" của gói ánh xạ ./* sang ./*.css.
 */
@font-face {
  font-family: 'Be Vietnam Pro';
  font-style: normal;
  font-display: swap;
  font-weight: 400;
  src: url('../../../node_modules/@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-400-normal.woff2') format('woff2');
  unicode-range: U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB;
}
@font-face {
  font-family: 'Be Vietnam Pro';
  font-style: normal;
  font-display: swap;
  font-weight: 400;
  src: url('../../../node_modules/@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-400-normal.woff2') format('woff2');
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}
@font-face {
  font-family: 'Be Vietnam Pro';
  font-style: normal;
  font-display: swap;
  font-weight: 600;
  src: url('../../../node_modules/@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-600-normal.woff2') format('woff2');
  unicode-range: U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB;
}
@font-face {
  font-family: 'Be Vietnam Pro';
  font-style: normal;
  font-display: swap;
  font-weight: 600;
  src: url('../../../node_modules/@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-600-normal.woff2') format('woff2');
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}
@font-face {
  font-family: 'Be Vietnam Pro';
  font-style: normal;
  font-display: swap;
  font-weight: 800;
  src: url('../../../node_modules/@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-800-normal.woff2') format('woff2');
  unicode-range: U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB;
}
@font-face {
  font-family: 'Be Vietnam Pro';
  font-style: normal;
  font-display: swap;
  font-weight: 800;
  src: url('../../../node_modules/@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-800-normal.woff2') format('woff2');
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}
```

- [ ] **Step 7: Import font trong `app/src/main.tsx`**

Đổi dòng `import './styles.css';` thành hai dòng:

```ts
import './styles/fonts.css';
import './styles.css';
```

`fonts.css` được import từ JS (không qua `@import` trong `styles.css`) để Vite tự xử lý `url()` tương đối theo đúng vị trí file.

- [ ] **Step 8: Viết lại `app/src/styles.css`**

Toàn bộ nội dung mới. Khối cuối cùng (đánh dấu TẠM) là CSS cũ, chỉ đổi phần biến: biến cũ (`--bg`, `--fg`…) giờ trỏ sang token, nên chế độ tối do `tokens.css` lo. Khối đó nằm trong `@layer base` để mọi class tiện ích của Tailwind (ở layer `utilities`) thắng nó. Task 12 xóa khối này.

```css
@import 'tailwindcss' source(none);
@source './';
@import './styles/tokens.css';

/* Liên kết trong đoạn văn: màu thương hiệu, có gạch chân (WCAG 1.4.1: không chỉ dựa vào màu). */
@utility lien-ket {
  color: var(--color-thuong-hieu);
  font-weight: 600;
  text-decoration-line: underline;
  text-underline-offset: 2px;
}

/* ===== Nền chung ===== */
@layer base {
  html {
    /* Thanh chấm điểm dính đáy màn hình không được che phần tử đang có focus. */
    scroll-padding-bottom: 7rem;
  }
  body {
    background-color: var(--color-nen);
    color: var(--color-chu);
    font-family: var(--font-sans);
    line-height: 1.6;
    -webkit-font-smoothing: antialiased;
  }
  :focus-visible {
    outline: 3px solid var(--color-thuong-hieu);
    outline-offset: 2px;
  }
  h1 {
    font-size: 1.75rem;
    font-weight: 800;
    line-height: 1.25;
    letter-spacing: -0.01em;
  }
  h2 {
    font-size: 1.25rem;
    font-weight: 700;
    line-height: 1.35;
  }
  mark {
    border-radius: 0.2em;
    background-color: var(--color-diem-tam-nhat);
    color: var(--color-diem-tam-dam);
    padding: 0 0.1em;
  }
}

/* ===== HTML do pipeline sinh và phần tử do app/src/render/*.ts tạo ===== */
@layer components {
  .prose {
    line-height: 1.75;
  }
  .prose > * + * {
    margin-top: 0.85em;
  }
  .prose ul {
    list-style: disc;
    padding-left: 1.4em;
  }
  .prose ol {
    list-style: decimal;
    padding-left: 1.4em;
  }
  .prose li + li {
    margin-top: 0.3em;
  }
  .prose a {
    color: var(--color-thuong-hieu);
    font-weight: 600;
    text-decoration-line: underline;
    text-underline-offset: 2px;
  }
  .prose strong {
    font-weight: 700;
  }
  .prose em {
    font-style: italic;
  }
  .prose h3 {
    font-size: 1.05em;
    font-weight: 700;
  }
  .prose code {
    border-radius: var(--radius-sm);
    background-color: var(--color-be-mat-2);
    padding: 0.1em 0.35em;
    font-family: var(--font-mono);
    font-size: 0.9em;
  }
  .prose pre {
    overflow-x: auto;
    border-radius: var(--radius-lg);
    background-color: var(--color-be-mat-2);
    padding: 0.9rem 1rem;
    font-family: var(--font-mono);
    font-size: 0.875rem;
    line-height: 1.6;
  }
  .prose pre code {
    background: none;
    padding: 0;
    font-size: inherit;
  }
  .prose blockquote {
    border-left: 4px solid var(--color-vien);
    padding-left: 1rem;
    color: var(--color-chu-phu);
  }
  .prose table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.95em;
  }
  .prose th,
  .prose td {
    border: 1px solid var(--color-vien);
    padding: 0.4rem 0.6rem;
    text-align: left;
    vertical-align: top;
  }
  .prose th {
    background-color: var(--color-be-mat-2);
    font-weight: 700;
  }

  abbr.term {
    cursor: help;
    text-decoration-line: underline;
    text-decoration-style: dotted;
    text-underline-offset: 3px;
  }
  .tip,
  .ev-pop {
    position: absolute;
    z-index: 10;
    display: block;
    max-width: 22rem;
    margin-top: 1.75rem;
    border: 1px solid var(--color-vien);
    border-radius: var(--radius-lg);
    background-color: var(--color-be-mat);
    box-shadow: var(--shadow-noi);
    padding: 0.6rem 0.8rem;
    color: var(--color-chu);
    font-size: 0.9rem;
    line-height: 1.5;
  }
  .tip > *,
  .ev-pop > * {
    display: block;
  }
  .tip-am {
    color: var(--color-chu-phu);
    font-family: var(--font-mono);
  }

  /* EvidenceTag cho nút bằng chứng nằm trong HTML của pipeline: màu theo loại. */
  button.ev {
    display: inline-flex;
    align-items: center;
    margin: 0 0.1em;
    border: 1px solid var(--color-bc-chua-kiem);
    border-radius: 999px;
    background-color: var(--color-bc-chua-kiem-nhat);
    padding: 0 0.35em;
    color: var(--color-bc-chua-kiem-dam);
    font-size: 0.8em;
    line-height: 1.5;
    vertical-align: 0.1em;
    cursor: pointer;
  }
  button.ev[data-loai='chay'] {
    border-color: var(--color-bc-chay);
    background-color: var(--color-bc-chay-nhat);
    color: var(--color-bc-chay-dam);
  }
  button.ev[data-loai='nguon'] {
    border-color: var(--color-bc-nguon);
    background-color: var(--color-bc-nguon-nhat);
    color: var(--color-bc-nguon-dam);
  }

  .mermaid-svg {
    overflow-x: auto;
    border-radius: var(--radius-xl);
    background-color: var(--color-be-mat-2);
    padding: 1rem;
  }
  .mermaid-svg > svg {
    margin-inline: auto;
  }
  .mermaid-error {
    border: 2px solid var(--color-loi);
    border-radius: var(--radius-lg);
    padding: 0.75rem;
  }
  .mermaid-error p {
    margin: 0 0 0.5rem;
    color: var(--color-loi);
    font-weight: 600;
  }
}

/* ===== TẠM: CSS của đợt 1, biến trỏ sang token. Task 12 xóa toàn bộ khối này. ===== */
@layer base {
  :root {
    --bg: var(--color-nen);
    --surface: var(--color-be-mat-2);
    --fg: var(--color-chu);
    --muted: var(--color-chu-phu);
    --border: var(--color-vien);
    --accent: var(--color-thuong-hieu);
    --accent-fg: var(--color-tren-thuong-hieu);
    --warn-bg: var(--color-canh-bao-nhat);
    --warn-fg: var(--color-canh-bao);
    --ok: var(--color-on);
    --bad: var(--color-loi);
    --radius: var(--radius-md);
  }
  a { color: var(--accent); text-decoration-line: underline; }
  button, .button {
    display: inline-block;
    padding: 0.4rem 0.9rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--fg);
    cursor: pointer;
    text-decoration: none;
  }
  .primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
  input[type='search'],
  select { padding: 0.35rem 0.5rem; border: 1px solid var(--border); border-radius: var(--radius); background: var(--color-be-mat); }
  .skip { position: absolute; left: 0.5rem; top: -4rem; z-index: 20; }
  .skip:focus { top: 0.5rem; }
  .banner { padding: 0.5rem 1rem; background: var(--warn-bg); color: var(--warn-fg); font-weight: 600; }
  .banner a { color: inherit; }
  .topbar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; padding: 0.5rem 1rem; border-bottom: 1px solid var(--border); }
  .brand { font-weight: 700; color: var(--fg); text-decoration: none; }
  .topbar-search { display: flex; gap: 0.25rem; flex: 1 1 14rem; }
  .topbar-search input { flex: 1; min-width: 0; }
  .topnav { display: flex; gap: 0.75rem; }
  .menu-btn { display: none; }
  .layout { display: grid; grid-template-columns: 16rem minmax(0, 1fr); }
  .sidebar { padding: 1rem; border-right: 1px solid var(--border); }
  .sidebar li { display: flex; justify-content: space-between; gap: 0.5rem; padding: 0.2rem 0; }
  .sidebar li > .muted { white-space: nowrap; }
  main { padding: 1rem 1.5rem 3rem; max-width: 52rem; }
  main:focus { outline: none; }
  .muted { color: var(--muted); }
  .big { font-size: 1.5rem; font-weight: 700; }
  .meta { display: flex; flex-wrap: wrap; gap: 0.5rem; color: var(--muted); }
  .badge, .tag, .status { display: inline-block; padding: 0 0.5rem; border: 1px solid var(--border); border-radius: 999px; font-size: 0.875rem; }
  .updated { border-color: var(--bad); color: var(--bad); font-weight: 600; }
  .grade { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 1rem 0; }
  .grade kbd { padding: 0 0.3rem; border: 1px solid var(--border); border-radius: 3px; font-size: 0.8rem; }
  .q-list { padding-left: 1.2rem; list-style: disc; }
  .q-list li { margin: 0.4rem 0; }
  .area-progress progress { width: 100%; }
  .area-progress li { display: grid; grid-template-columns: 1fr 8rem 7rem; gap: 0.5rem; align-items: center; }
  .filters { display: flex; flex-wrap: wrap; gap: 1rem; }
  .tabs { display: flex; gap: 1rem; margin-bottom: 1rem; }
  .tabs [aria-current='page'] { font-weight: 700; text-decoration: none; }
  .terms > div { padding: 0.75rem 0; border-bottom: 1px solid var(--border); }
  .card { max-width: 32rem; padding: 1.5rem; border: 1px solid var(--border); border-radius: var(--radius); }
  .card-front { margin: 0.5rem 0; font-size: 2rem; font-weight: 700; }
  fieldset { margin: 0 0 1rem; padding: 0.5rem 1rem; border: 1px solid var(--border); border-radius: var(--radius); }
  .check { display: inline-flex; align-items: center; gap: 0.4rem; margin-right: 1rem; }
  .msg-ok { color: var(--ok); }
  .msg-bad { color: var(--bad); }
  @media (max-width: 48rem) {
    .menu-btn { display: inline-block; }
    .layout { grid-template-columns: minmax(0, 1fr); }
    .sidebar { display: none; border-right: none; border-bottom: 1px solid var(--border); }
    .sidebar[data-open='true'] { display: block; }
    main { padding: 1rem; }
    .area-progress li { grid-template-columns: 1fr; }
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

- [ ] **Step 9: Build và kiểm tra CSS sinh ra**

```bash
npm run build
grep -o -- '--color-nhom-ngoai-dam:#115e59' dist/assets/*.css | head -1
grep -o 'data-theme[^]]*toi' dist/assets/*.css | head -1
ls dist/assets | grep -c 'be-vietnam-pro.*\.woff2$'
```

Expected: build thành công; dòng 1 in ra `…--color-nhom-ngoai-dam:#115e59` (token được sinh vì dùng `@theme static`); dòng 2 in ra một đoạn như `data-theme=toi` hoặc `data-theme='toi'` (khối tối còn trong CSS, minifier có thể bỏ dấu nháy); dòng 3 là `6`.

- [ ] **Step 10: Đo bản một file SAU và kiểm tra font được nhúng**

```bash
npm run build:offline
wc -c dist-offline/index.html
grep -o 'data:font/woff2;base64,' dist-offline/index.html | wc -l
```

Expected: dòng 3 là `6`. Ghi số byte, gọi là **SAU TASK 2**. Tổng 6 file woff2 là 101 632 byte, base64 thành khoảng 135 500 byte, nên SAU TASK 2 − TRƯỚC vào khoảng 140–170 KB (cộng CSS của Tailwind). Nếu chênh lệch vượt 400 KB, dừng lại và kiểm tra xem file `.woff` có lọt vào không (`grep -c 'data:font/woff;' dist-offline/index.html` phải là `0`).

- [ ] **Step 11: Chạy toàn bộ test**

```bash
npm test
npm run typecheck
npm run test:e2e
```

Expected: tất cả PASS, gồm test mới ở Step 3. Giao diện lúc này là giao diện cũ trên nền màu mới, chữ Be Vietnam Pro; tiêu đề và danh sách hơi khác do preflight của Tailwind, nhưng chưa task nào sửa test.

- [ ] **Step 12: Commit**

Thay `<TRUOC>` và `<SAU>` trong message bằng hai số đo được ở Step 1 và Step 10 trước khi chạy lệnh.

```bash
git add package.json package-lock.json vite.config.ts app/src/main.tsx app/src/styles.css app/src/styles/fonts.css app/e2e/offline.spec.ts
git commit -m "$(cat <<'EOF'
D1: cài Tailwind v4, font Be Vietnam Pro, lucide-react

Bản một file: <TRUOC> → <SAU> byte (6 font woff2 nhúng base64).

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: `cn()`, bảng tra mảng và icon mục

Spec mục 3 (`cn()`), mục 5 (bảng tra mảng), mục 6.2 (icon theo key mục).

**Files:**
- Create: `app/src/ui/cn.ts`, `app/src/ui/mang-giao-dien.ts`, `app/src/ui/icon-muc.ts`
- Test: `app/src/ui/cn.test.ts`, `app/src/ui/mang-giao-dien.test.ts`

- [ ] **Step 1: Viết test, `app/src/ui/cn.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('nối các class, bỏ giá trị rỗng và falsy', () => {
    const tat = false;
    expect(cn('a', tat && 'b', undefined, null, '', 'c')).toBe('a c');
  });

  it('không có gì thì trả chuỗi rỗng', () => {
    expect(cn()).toBe('');
    expect(cn(false, null)).toBe('');
  });
});
```

- [ ] **Step 2: Viết test, `app/src/ui/mang-giao-dien.test.ts`**

```ts
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { SECTIONS_DE_BAI } from '../../../shared/content-types';
import { ICON_MUC } from './icon-muc';
import { ICON_MAC_DINH, iconCuaMang, LOP_NHOM, MANG_ICON, MAU_TRANG_THAI } from './mang-giao-dien';

const MANG_YAML = resolve(dirname(fileURLToPath(import.meta.url)), '../../../content/mang.yaml');

describe('bảng tra mảng', () => {
  it('có đúng 14 id của content/mang.yaml', () => {
    const ids = (parse(readFileSync(MANG_YAML, 'utf8')) as { id: string }[]).map((m) => m.id);
    expect(ids).toHaveLength(14);
    expect(Object.keys(MANG_ICON).sort()).toEqual([...ids].sort());
  });

  it('mảng không có trong bảng dùng icon mặc định', () => {
    expect(iconCuaMang('khong-co')).toBe(ICON_MAC_DINH);
    expect(iconCuaMang('react')).toBe(MANG_ICON.react);
  });

  it('3 nhóm đều có class màu, mỗi trạng thái có màu chip', () => {
    expect(Object.keys(LOP_NHOM).sort()).toEqual(['ai-senior', 'loi-frontend', 'ngoai-frontend']);
    expect(LOP_NHOM['ngoai-frontend'].chip).toBe('bg-nhom-ngoai-nhat text-nhom-ngoai-dam');
    expect(Object.keys(MAU_TRANG_THAI).sort()).toEqual(['chac', 'chua-hoc', 'dang-hoc', 'den-han']);
  });

  it('8 key mục đều có icon', () => {
    expect(Object.keys(ICON_MUC).sort()).toEqual(
      ['bay', 'cach-xu-ly', 'cau-hoi', 'danh-doi', 'dao-sau', 'so-do', 'tinh-huong', 'tra-loi-mau'],
    );
    for (const k of SECTIONS_DE_BAI) expect(ICON_MUC[k]).toBeDefined();
  });
});
```

- [ ] **Step 3: Chạy test, phải FAIL**

Run: `npx vitest run app/src/ui`
Expected: FAIL cả hai file, `Failed to resolve import "./cn"` và `Failed to resolve import "./icon-muc"`.

- [ ] **Step 4: Viết `app/src/ui/cn.ts`**

```ts
export type ClassValue = string | false | null | undefined;

/** Nối class có điều kiện. Không gộp class xung đột (không dùng tailwind-merge): component không nhận class ghi đè màu. */
export function cn(...lop: ClassValue[]): string {
  return lop.filter(Boolean).join(' ');
}
```

- [ ] **Step 5: Viết `app/src/ui/mang-giao-dien.ts`**

```ts
import {
  Accessibility,
  Atom,
  BookOpen,
  Bot,
  Braces,
  Container,
  FlaskConical,
  Gauge,
  Globe,
  LayoutDashboard,
  Network,
  Server,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Nhom } from '../../../shared/content-types';
import type { TrangThai } from '../lib/status';
import type { MauChip } from './Chip';

/** Spec mục 5: mangId → icon. Màu lấy theo `nhom` trong mang.yaml nên bảng này không giữ màu. */
export const MANG_ICON: Record<string, LucideIcon> = {
  'js-runtime': Braces,
  'trinh-duyet': Globe,
  'html-css-a11y': Accessibility,
  react: Atom,
  'hieu-nang': Gauge,
  testing: FlaskConical,
  'fe-system-design': LayoutDashboard,
  'mang-bao-mat': ShieldCheck,
  backend: Server,
  'ha-tang': Container,
  'fullstack-design': Network,
  'ai-workflow': Bot,
  'ai-features': Sparkles,
  behavioral: Users,
};

export const ICON_MAC_DINH: LucideIcon = BookOpen;

export function iconCuaMang(mangId: string): LucideIcon {
  return MANG_ICON[mangId] ?? ICON_MAC_DINH;
}

export interface LopNhom {
  /** Viền trái của thẻ. */
  vienTrai: string;
  /** Nền nhạt + chữ đậm (chip, ô icon). */
  chip: string;
  /** Chấm màu cạnh nhãn nhóm. */
  cham: string;
  /** Màu phần đã đầy của <progress>. */
  thanh: string;
  /** Icon trên nền bề mặt. */
  icon: string;
}

/** Class viết đầy đủ để Tailwind quét được (không ghép chuỗi). */
export const LOP_NHOM: Record<Nhom, LopNhom> = {
  'loi-frontend': {
    vienTrai: 'border-l-nhom-loi',
    chip: 'bg-nhom-loi-nhat text-nhom-loi-dam',
    cham: 'bg-nhom-loi',
    thanh: '[&::-webkit-progress-value]:bg-nhom-loi [&::-moz-progress-bar]:bg-nhom-loi',
    icon: 'text-nhom-loi-dam',
  },
  'ngoai-frontend': {
    vienTrai: 'border-l-nhom-ngoai',
    chip: 'bg-nhom-ngoai-nhat text-nhom-ngoai-dam',
    cham: 'bg-nhom-ngoai',
    thanh: '[&::-webkit-progress-value]:bg-nhom-ngoai [&::-moz-progress-bar]:bg-nhom-ngoai',
    icon: 'text-nhom-ngoai-dam',
  },
  'ai-senior': {
    vienTrai: 'border-l-nhom-ai',
    chip: 'bg-nhom-ai-nhat text-nhom-ai-dam',
    cham: 'bg-nhom-ai',
    thanh: '[&::-webkit-progress-value]:bg-nhom-ai [&::-moz-progress-bar]:bg-nhom-ai',
    icon: 'text-nhom-ai-dam',
  },
};

/** Màu chip trạng thái câu: chưa học xám, đến hạn vàng, đang học xanh dương, chắc xanh lá. */
export const MAU_TRANG_THAI: Record<TrangThai, MauChip> = {
  'chua-hoc': 'xam',
  'den-han': 'tam',
  'dang-hoc': 'xanh',
  chac: 'chac',
};
```

- [ ] **Step 6: Viết `app/src/ui/icon-muc.ts`**

```ts
import { CircleHelp, Layers, Route, Scale, Timer, TriangleAlert, Workflow, Wrench, type LucideIcon } from 'lucide-react';
import type { SectionKey } from '../../../shared/content-types';

/** Spec mục 6.2: icon đứng trước tiêu đề mỗi mục ##, theo key của mục. */
export const ICON_MUC: Record<SectionKey, LucideIcon> = {
  'tinh-huong': Route,
  'cau-hoi': CircleHelp,
  'so-do': Workflow,
  'cach-xu-ly': Wrench,
  bay: TriangleAlert,
  'danh-doi': Scale,
  'dao-sau': Layers,
  'tra-loi-mau': Timer,
};
```

- [ ] **Step 7: Tạo `app/src/ui/Chip.tsx` tối thiểu để kiểu `MauChip` tồn tại**

Task 4 viết đầy đủ component. Ở đây chỉ cần kiểu để `mang-giao-dien.ts` biên dịch được:

```tsx
import type { Nhom } from '../../../shared/content-types';

export type MauChip = Nhom | 'chua' | 'tam' | 'chac' | 'xam' | 'xanh' | 'thuong-hieu';
```

- [ ] **Step 8: Chạy test, phải PASS**

Run: `npx vitest run app/src/ui && npm run typecheck`
Expected: PASS, 6 test; typecheck không lỗi.

- [ ] **Step 9: Commit**

```bash
git add app/src/ui/cn.ts app/src/ui/cn.test.ts app/src/ui/mang-giao-dien.ts app/src/ui/mang-giao-dien.test.ts app/src/ui/icon-muc.ts app/src/ui/Chip.tsx
git commit -m "$(cat <<'EOF'
D1: cn(), bảng tra icon và màu theo mảng, icon theo mục

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: Component nguyên tử

Spec mục 6. Mỗi component bọc phần tử HTML gốc và nhận thêm thuộc tính gốc qua `...rest`, nên role và tên truy cập do nơi dùng quyết định như trước.

**Files:**
- Create: `app/src/ui/Button.tsx`, `app/src/ui/Badge.tsx`, `app/src/ui/Card.tsx`, `app/src/ui/Kbd.tsx`, `app/src/ui/ProgressBar.tsx`, `app/src/ui/Callout.tsx`, `app/src/ui/AreaIcon.tsx`, `app/src/ui/EvidenceTag.tsx`, `app/src/ui/GradeButton.tsx`
- Modify: `app/src/ui/Chip.tsx` (viết đầy đủ)
- Test: `app/src/ui/nguyen-tu.test.tsx`

- [ ] **Step 1: Viết test, `app/src/ui/nguyen-tu.test.tsx`**

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AreaIcon } from './AreaIcon';
import { Badge } from './Badge';
import { Button, ButtonLink } from './Button';
import { Callout } from './Callout';
import { Card } from './Card';
import { Chip } from './Chip';
import { EvidenceTag } from './EvidenceTag';
import { GradeButton } from './GradeButton';
import { Kbd } from './Kbd';
import { ProgressBar } from './ProgressBar';

describe('Button', () => {
  it('mặc định là <button type="button"> biến thể secondary, giữ thuộc tính gốc', () => {
    render(<Button aria-keyshortcuts="Space">Hiện đáp án</Button>);
    const nut = screen.getByRole('button', { name: 'Hiện đáp án' });
    expect(nut).toHaveAttribute('type', 'button');
    expect(nut).toHaveAttribute('aria-keyshortcuts', 'Space');
    expect(nut).toHaveClass('border-vien', 'bg-be-mat');
  });

  it('primary, cỡ lg, type submit', () => {
    render(
      <Button bienThe="primary" co="lg" type="submit">
        Nhập
      </Button>,
    );
    const nut = screen.getByRole('button', { name: 'Nhập' });
    expect(nut).toHaveAttribute('type', 'submit');
    expect(nut).toHaveClass('bg-thuong-hieu', 'text-tren-thuong-hieu', 'px-6');
  });

  it('ButtonLink là <a>', () => {
    render(
      <ButtonLink href="#/cau/fx-01" bienThe="tren-mau">
        Bắt đầu ôn
      </ButtonLink>,
    );
    const a = screen.getByRole('link', { name: 'Bắt đầu ôn' });
    expect(a).toHaveAttribute('href', '#/cau/fx-01');
    expect(a).toHaveClass('bg-be-mat', 'text-thuong-hieu');
  });
});

describe('Card', () => {
  it('đổi được phần tử gốc, có viền trái màu nhóm', () => {
    render(
      <Card as="article" nhom="ngoai-frontend" aria-label="thẻ">
        x
      </Card>,
    );
    expect(screen.getByRole('article', { name: 'thẻ' })).toHaveClass('border-l-4', 'border-l-nhom-ngoai');
  });

  it('mặc định là div, không có viền nhóm', () => {
    const { container } = render(<Card>x</Card>);
    const div = container.firstElementChild!;
    expect(div.tagName).toBe('DIV');
    expect(div).not.toHaveClass('border-l-4');
  });
});

describe('Chip, Badge, Kbd', () => {
  it('Chip mang màu nhóm hoặc màu trạng thái', () => {
    render(
      <>
        <Chip mau="ai-senior">AI</Chip>
        <Chip mau="tam">Đến hạn</Chip>
      </>,
    );
    expect(screen.getByText('AI')).toHaveClass('bg-nhom-ai-nhat', 'text-nhom-ai-dam');
    expect(screen.getByText('Đến hạn')).toHaveClass('bg-diem-tam-nhat', 'text-diem-tam-dam');
  });

  it('Badge là span, Kbd là kbd', () => {
    render(
      <>
        <Badge>3</Badge>
        <Kbd>/</Kbd>
      </>,
    );
    expect(screen.getByText('3').tagName).toBe('SPAN');
    expect(screen.getByText('/').tagName).toBe('KBD');
  });
});

describe('ProgressBar', () => {
  it('có label: là progressbar có tên', () => {
    render(<ProgressBar value={1} max={3} nhom="loi-frontend" label="Hiệu năng" />);
    const p = screen.getByRole('progressbar', { name: 'Hiệu năng' });
    expect(p).toHaveAttribute('value', '1');
    expect(p).toHaveAttribute('max', '3');
  });

  it('không có label: ẩn khỏi cây truy cập; max tối thiểu là 1', () => {
    const { container } = render(<ProgressBar value={0} max={0} />);
    expect(screen.queryByRole('progressbar')).toBeNull();
    const p = container.querySelector('progress')!;
    expect(p).toHaveAttribute('aria-hidden', 'true');
    expect(p).toHaveAttribute('max', '1');
  });
});

describe('Callout, AreaIcon, EvidenceTag', () => {
  it('Callout là section có data-callout theo biến thể', () => {
    render(
      <Callout as="section" bienThe="bay" aria-label="Bẫy">
        x
      </Callout>,
    );
    const s = screen.getByRole('region', { name: 'Bẫy' });
    expect(s).toHaveAttribute('data-callout', 'bay');
    expect(s).toHaveClass('bg-diem-tam-nhat');
  });

  it('AreaIcon là svg aria-hidden', () => {
    const { container } = render(<AreaIcon mang="react" className="size-4" />);
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveClass('size-4');
  });

  it('EvidenceTag có icon và màu theo loại', () => {
    render(<EvidenceTag loai="chay">e1 · đã chạy</EvidenceTag>);
    const tag = screen.getByText('e1 · đã chạy');
    expect(tag).toHaveAttribute('data-loai', 'chay');
    expect(tag).toHaveClass('bg-bc-chay-nhat', 'text-bc-chay-dam');
    expect(tag).toHaveTextContent('🧪');
  });
});

describe('GradeButton', () => {
  it('tên là mức điểm, khoảng ôn lại là mô tả, có phím tắt', async () => {
    const onClick = vi.fn();
    render(<GradeButton diem={3} nhan="Chắc" khoang="sau 7 ngày" onClick={onClick} />);
    const nut = screen.getByRole('button', { name: 'Chắc' });
    expect(nut).toHaveAccessibleDescription('sau 7 ngày');
    expect(nut).toHaveAttribute('aria-keyshortcuts', '3');
    expect(nut).toHaveClass('border-diem-chac', 'bg-diem-chac-nhat');
    await userEvent.setup().click(nut);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
```

Ghi chú: `dom-accessibility-api` (Testing Library dùng) vẫn tính mô tả từ phần tử `aria-hidden` khi nó được trỏ tới trực tiếp bằng `aria-describedby`. Đã chạy thử: nút `<button aria-describedby="k"><kbd aria-hidden="true">3</kbd> Chắc <span id="k" aria-hidden="true">sau 7 ngày</span></button>` cho tên `"Chắc"` và mô tả `"sau 7 ngày"`.

- [ ] **Step 2: Chạy test, phải FAIL**

Run: `npx vitest run app/src/ui/nguyen-tu.test.tsx`
Expected: FAIL, `Failed to resolve import "./AreaIcon"`.

- [ ] **Step 3: Viết `app/src/ui/Button.tsx`**

```tsx
import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';

/** `tren-mau`: nút sáng đặt trên nền thương hiệu hoặc gradient (thẻ hero). */
export type BienTheNut = 'primary' | 'secondary' | 'ghost' | 'tren-mau';
export type CoNut = 'sm' | 'md' | 'lg';

const GOC =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full font-semibold no-underline transition duration-150 disabled:cursor-not-allowed disabled:opacity-60';

const BIEN_THE: Record<BienTheNut, string> = {
  primary: 'border border-thuong-hieu bg-thuong-hieu text-tren-thuong-hieu shadow-the hover:shadow-noi',
  secondary: 'border border-vien bg-be-mat text-chu hover:bg-be-mat-2',
  ghost: 'border border-transparent text-chu hover:bg-be-mat-2',
  'tren-mau': 'border border-be-mat bg-be-mat text-thuong-hieu shadow-the hover:bg-be-mat-2',
};

const CO: Record<CoNut, string> = {
  sm: 'px-3 py-1 text-sm',
  md: 'px-4 py-2',
  lg: 'px-6 py-3 text-lg',
};

export function lopNut(bienThe: BienTheNut = 'secondary', co: CoNut = 'md', className?: string): string {
  return cn(GOC, BIEN_THE[bienThe], CO[co], className);
}

interface Rieng {
  bienThe?: BienTheNut;
  co?: CoNut;
}

export function Button({ bienThe, co, className, type = 'button', ...rest }: ComponentPropsWithRef<'button'> & Rieng) {
  return <button type={type} className={lopNut(bienThe, co, className)} {...rest} />;
}

export function ButtonLink({ bienThe, co, className, ...rest }: ComponentPropsWithRef<'a'> & Rieng) {
  return <a className={lopNut(bienThe, co, className)} {...rest} />;
}
```

- [ ] **Step 4: Viết `app/src/ui/Badge.tsx`**

```tsx
import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';

export function Badge({ className, ...rest }: ComponentPropsWithRef<'span'>) {
  return (
    <span
      className={cn(
        'inline-flex min-w-5 items-center justify-center rounded-full bg-thuong-hieu px-1.5 text-xs font-bold leading-5 text-tren-thuong-hieu',
        className,
      )}
      {...rest}
    />
  );
}
```

- [ ] **Step 5: Viết đầy đủ `app/src/ui/Chip.tsx`**

```tsx
import type { ComponentPropsWithRef } from 'react';
import type { Nhom } from '../../../shared/content-types';
import { cn } from './cn';
import { LOP_NHOM } from './mang-giao-dien';

export type MauChip = Nhom | 'chua' | 'tam' | 'chac' | 'xam' | 'xanh' | 'thuong-hieu';

const MAU_CHIP: Record<MauChip, string> = {
  'loi-frontend': LOP_NHOM['loi-frontend'].chip,
  'ngoai-frontend': LOP_NHOM['ngoai-frontend'].chip,
  'ai-senior': LOP_NHOM['ai-senior'].chip,
  chua: 'bg-diem-chua-nhat text-diem-chua-dam',
  tam: 'bg-diem-tam-nhat text-diem-tam-dam',
  chac: 'bg-diem-chac-nhat text-diem-chac-dam',
  xam: 'bg-bc-chua-kiem-nhat text-bc-chua-kiem-dam',
  xanh: 'bg-bc-nguon-nhat text-bc-nguon-dam',
  'thuong-hieu': 'bg-thuong-hieu-nhat text-thuong-hieu',
};

/** Nhãn nhỏ dạng viên thuốc: màu nhóm mảng hoặc màu trạng thái. */
export function Chip({ mau = 'xam', className, ...rest }: ComponentPropsWithRef<'span'> & { mau?: MauChip }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', MAU_CHIP[mau], className)}
      {...rest}
    />
  );
}
```

`Chip.tsx` nhập `LOP_NHOM` từ `mang-giao-dien.ts`, còn `mang-giao-dien.ts` chỉ nhập **kiểu** `MauChip` (`import type`), nên không có vòng phụ thuộc lúc chạy.

- [ ] **Step 6: Viết `app/src/ui/Card.tsx`**

```tsx
import type { HTMLAttributes } from 'react';
import type { Nhom } from '../../../shared/content-types';
import { cn } from './cn';
import { LOP_NHOM } from './mang-giao-dien';

export type CardTag = 'div' | 'article' | 'section' | 'li';

/** Thẻ bo tròn trên nền bề mặt. `nhom` thêm viền trái màu nhóm. Không đặt overflow để con sticky vẫn dính. */
export function Card({
  as: Tag = 'div',
  nhom,
  className,
  ...rest
}: HTMLAttributes<HTMLElement> & { as?: CardTag; nhom?: Nhom }) {
  return (
    <Tag
      className={cn(
        'rounded-2xl border border-vien/40 bg-be-mat shadow-the',
        nhom && cn('border-l-4', LOP_NHOM[nhom].vienTrai),
        className,
      )}
      {...rest}
    />
  );
}
```

Thứ tự class trong chuỗi không quyết định kết quả; Tailwind v4 xếp `border-l-*` (một cạnh) sau `border-*` (cả bốn cạnh) trong CSS sinh ra, nên viền trái màu nhóm thắng.

- [ ] **Step 7: Viết `app/src/ui/Kbd.tsx`**

```tsx
import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';

export function Kbd({ className, ...rest }: ComponentPropsWithRef<'kbd'>) {
  return (
    <kbd
      className={cn(
        'inline-flex min-w-6 items-center justify-center rounded-md border border-vien bg-be-mat-2 px-1.5 font-mono text-xs font-semibold leading-5 text-chu',
        className,
      )}
      {...rest}
    />
  );
}
```

- [ ] **Step 8: Viết `app/src/ui/ProgressBar.tsx`**

```tsx
import type { Nhom } from '../../../shared/content-types';
import { cn } from './cn';
import { LOP_NHOM } from './mang-giao-dien';

/**
 * Thanh mảnh trên <progress>. Có `label` thì là progressbar có tên;
 * không có thì ẩn khỏi cây truy cập (thông tin đã có ở chữ bên cạnh).
 */
export function ProgressBar({
  value,
  max,
  nhom,
  label,
  className,
}: {
  value: number;
  max: number;
  nhom?: Nhom;
  label?: string;
  className?: string;
}) {
  return (
    <progress
      value={value}
      max={Math.max(1, max)}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        'block h-1.5 w-full appearance-none overflow-hidden rounded-full border-0 bg-be-mat-2',
        '[&::-webkit-progress-bar]:bg-be-mat-2 [&::-webkit-progress-value]:rounded-full [&::-moz-progress-bar]:rounded-full',
        nhom ? LOP_NHOM[nhom].thanh : '[&::-webkit-progress-value]:bg-thuong-hieu [&::-moz-progress-bar]:bg-thuong-hieu',
        className,
      )}
    />
  );
}
```

- [ ] **Step 9: Viết `app/src/ui/Callout.tsx`**

```tsx
import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export type BienTheCallout = 'bay' | 'tra-loi-mau';

const LOP: Record<BienTheCallout, string> = {
  bay: 'border-diem-tam bg-diem-tam-nhat',
  'tra-loi-mau': 'border-thuong-hieu bg-thuong-hieu-nhat',
};

/** Hộp nổi bật cho mục "Bẫy" và "Trả lời mẫu 60 giây" (spec mục 6.2). */
export function Callout({
  as: Tag = 'div',
  bienThe,
  className,
  ...rest
}: HTMLAttributes<HTMLElement> & { as?: 'div' | 'section'; bienThe: BienTheCallout }) {
  return <Tag data-callout={bienThe} className={cn('rounded-2xl border-l-4 p-4 md:p-5', LOP[bienThe], className)} {...rest} />;
}
```

- [ ] **Step 10: Viết `app/src/ui/AreaIcon.tsx`**

```tsx
import { iconCuaMang } from './mang-giao-dien';

/** Icon của mảng, chỉ để trang trí: tên mảng luôn nằm ở chữ bên cạnh. */
export function AreaIcon({ mang, className }: { mang: string; className?: string }) {
  const Icon = iconCuaMang(mang);
  return <Icon aria-hidden="true" focusable="false" className={className} />;
}
```

- [ ] **Step 11: Viết `app/src/ui/EvidenceTag.tsx`**

```tsx
import type { ReactNode } from 'react';
import type { LoaiBangChung } from '../../../shared/content-types';
import { EV_ICON } from '../../../shared/evidence-labels';
import { cn } from './cn';

const LOP_BC: Record<LoaiBangChung, string> = {
  chay: 'border-bc-chay bg-bc-chay-nhat text-bc-chay-dam',
  nguon: 'border-bc-nguon bg-bc-nguon-nhat text-bc-nguon-dam',
  'chua-kiem': 'border-bc-chua-kiem bg-bc-chua-kiem-nhat text-bc-chua-kiem-dam',
};

/**
 * Nhãn bằng chứng dạng chip, màu theo loại. Dùng trong danh sách "Bằng chứng".
 * Nút `button.ev` nằm trong HTML của pipeline được tô cùng bộ màu bằng CSS (styles.css).
 */
export function EvidenceTag({ loai, children, className }: { loai: LoaiBangChung; children: ReactNode; className?: string }) {
  return (
    <span
      data-loai={loai}
      className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold', LOP_BC[loai], className)}
    >
      <span aria-hidden="true">{EV_ICON[loai]}</span>
      {children}
    </span>
  );
}
```

- [ ] **Step 12: Viết `app/src/ui/GradeButton.tsx`**

```tsx
import { useId } from 'react';
import type { Diem } from '../lib/types';
import { cn } from './cn';
import { Kbd } from './Kbd';

const LOP_DIEM: Record<Diem, string> = {
  1: 'border-diem-chua bg-diem-chua-nhat text-diem-chua-dam',
  2: 'border-diem-tam bg-diem-tam-nhat text-diem-tam-dam',
  3: 'border-diem-chac bg-diem-chac-nhat text-diem-chac-dam',
};

/**
 * Nút chấm một mức. Tên truy cập chỉ là `nhan` (Kbd và khoảng ôn lại có aria-hidden),
 * khoảng ôn lại được đọc qua aria-describedby.
 */
export function GradeButton({
  diem,
  nhan,
  khoang,
  onClick,
}: {
  diem: Diem;
  nhan: string;
  khoang: string;
  onClick: () => void;
}) {
  const id = useId();
  return (
    <button
      type="button"
      aria-keyshortcuts={String(diem)}
      aria-describedby={id}
      onClick={onClick}
      className={cn(
        'flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-1 rounded-xl border-2 px-3 py-3 font-bold transition duration-150 hover:-translate-y-0.5 sm:py-4',
        LOP_DIEM[diem],
      )}
    >
      <span className="flex items-center gap-2 text-base sm:text-lg">
        <Kbd aria-hidden="true">{diem}</Kbd>
        {nhan}
      </span>
      <span id={id} aria-hidden="true" className="text-xs font-semibold">
        {khoang}
      </span>
    </button>
  );
}
```

- [ ] **Step 13: Chạy test, phải PASS**

Run: `npx vitest run app/src/ui && npm run typecheck`
Expected: PASS (6 test của Task 3 và 13 test mới); typecheck không lỗi.

- [ ] **Step 14: Commit**

```bash
git add app/src/ui
git commit -m "$(cat <<'EOF'
D1: component nguyên tử (Button, Badge, Chip, Card, Kbd, ProgressBar, Callout, AreaIcon, EvidenceTag, GradeButton)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 5: PillGroup và Switch

Spec mục 6 và mục 7.1. `PillGroup` là `<fieldset>` có `<legend>` chứa các `<input type="radio">` cùng `name`, nên phím mũi tên đổi lựa chọn là hành vi gốc của trình duyệt. Radio phủ lên viên thuốc với `opacity-0` (không dùng `sr-only`): vẫn focus được, vẫn nhận click, và `click()`/`check()` của Playwright trúng đúng phần tử thay vì bị viên thuốc che.

**Files:**
- Create: `app/src/ui/PillGroup.tsx`, `app/src/ui/Switch.tsx`
- Test: `app/src/ui/PillGroup.test.tsx`, `app/src/ui/Switch.test.tsx`

- [ ] **Step 1: Viết test, `app/src/ui/PillGroup.test.tsx`**

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { PillGroup } from './PillGroup';

type Gia = '' | 'sau' | 'vung';

function Harness({ onChange }: { onChange?: (v: Gia) => void }) {
  const [v, setV] = useState<Gia>('');
  return (
    <PillGroup<Gia>
      legend="Tầng"
      name="tang-thu"
      value={v}
      onChange={(x) => {
        setV(x);
        onChange?.(x);
      }}
      options={[
        { value: '', label: 'Tất cả' },
        { value: 'sau', label: 'Sâu' },
        { value: 'vung', label: 'Vững', lang: 'vi' },
      ]}
    />
  );
}

describe('PillGroup', () => {
  it('là nhóm có legend, mỗi lựa chọn là một radio có tên', () => {
    render(<Harness />);
    const nhom = screen.getByRole('group', { name: 'Tầng' });
    expect(nhom.tagName).toBe('FIELDSET');
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: 'Tất cả' })).toBeChecked();
    expect(screen.getByText('Vững')).toHaveAttribute('lang', 'vi');
  });

  it('bấm chọn gọi onChange với giá trị', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByRole('radio', { name: 'Vững' }));
    expect(onChange).toHaveBeenCalledWith('vung');
    expect(screen.getByRole('radio', { name: 'Vững' })).toBeChecked();
  });

  it('phím mũi tên chuyển lựa chọn và focus', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('radio', { name: 'Tất cả' }));
    await user.keyboard('{ArrowRight}');
    const sau = screen.getByRole('radio', { name: 'Sâu' });
    expect(sau).toBeChecked();
    expect(sau).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'Tất cả' })).toBeChecked();
  });
});
```

`user-event` 14 tự xử lý phím mũi tên trên radio (`walkRadio` trong `node_modules/@testing-library/user-event/dist/esm/event/radio.js`): focus radio kế cùng `name` rồi phát sự kiện click.

- [ ] **Step 2: Viết test, `app/src/ui/Switch.test.tsx`**

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Switch } from './Switch';

function Harness() {
  const [v, setV] = useState(false);
  return <Switch label="Tìm cả trong đáp án" moTa="Có thể lộ đáp án" checked={v} onChange={setV} />;
}

describe('Switch', () => {
  it('role vẫn là checkbox, tên theo nhãn, ghi chú là mô tả', () => {
    render(<Harness />);
    const box = screen.getByRole('checkbox', { name: 'Tìm cả trong đáp án' });
    expect(box).toHaveAccessibleDescription('Có thể lộ đáp án');
    expect(box).not.toBeChecked();
  });

  it('bấm và phím Space đều bật/tắt', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const box = screen.getByRole('checkbox', { name: 'Tìm cả trong đáp án' });
    await user.click(box);
    expect(box).toBeChecked();
    await user.keyboard(' ');
    expect(box).not.toBeChecked();
  });

  it('không có mô tả thì không có aria-describedby', () => {
    render(<Switch label="Phím tắt" checked onChange={() => undefined} />);
    expect(screen.getByRole('checkbox', { name: 'Phím tắt' })).not.toHaveAttribute('aria-describedby');
  });
});
```

- [ ] **Step 3: Chạy test, phải FAIL**

Run: `npx vitest run app/src/ui/PillGroup.test.tsx app/src/ui/Switch.test.tsx`
Expected: FAIL, `Failed to resolve import "./PillGroup"` và `Failed to resolve import "./Switch"`.

- [ ] **Step 4: Viết `app/src/ui/PillGroup.tsx`**

```tsx
import type { ReactNode } from 'react';
import { cn } from './cn';

export interface PillOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Ngôn ngữ của nhãn, ví dụ "English" trong giao diện tiếng Việt. */
  lang?: string;
}

/**
 * Nhóm radio dạng viên thuốc (spec mục 6, 7.1). Radio phủ lên viên thuốc với opacity-0:
 * ẩn khỏi mắt nhưng vẫn focus được; vòng focus vẽ trên viên thuốc qua `peer-focus-visible`.
 */
export function PillGroup<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
  className,
}: {
  legend: ReactNode;
  name: string;
  value: T;
  options: readonly PillOption<T>[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <fieldset className={cn('m-0 min-w-0 border-0 p-0', className)}>
      <legend className="mb-2 p-0 text-sm font-semibold text-chu-phu">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={`${name}-${o.value}`} className="relative inline-flex">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
              className="peer absolute inset-0 m-0 size-full cursor-pointer appearance-none opacity-0"
            />
            <span
              lang={o.lang}
              className="pointer-events-none rounded-full border border-vien bg-be-mat px-3 py-1 text-sm font-semibold text-chu transition-colors duration-150 peer-hover:border-thuong-hieu peer-checked:border-thuong-hieu peer-checked:bg-thuong-hieu peer-checked:text-tren-thuong-hieu peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-thuong-hieu"
            >
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
```

- [ ] **Step 5: Viết `app/src/ui/Switch.tsx`**

```tsx
import { useId, type ReactNode } from 'react';

/**
 * Checkbox hiển thị dạng công tắc. Role vẫn là checkbox (spec mục 6).
 * `moTa` hiện dưới nhãn và được đọc qua aria-describedby.
 */
export function Switch({
  label,
  checked,
  onChange,
  moTa,
  className,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  moTa?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const moTaId = `${id}-mo-ta`;
  return (
    <div className={className}>
      <label className="relative inline-flex cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-describedby={moTa ? moTaId : undefined}
          className="peer absolute inset-0 m-0 size-full cursor-pointer appearance-none opacity-0"
        />
        <span
          aria-hidden="true"
          className="relative h-6 w-11 shrink-0 rounded-full border-2 border-vien bg-be-mat-2 transition-colors duration-150 after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-chu-phu after:transition-transform after:duration-150 peer-checked:border-thuong-hieu peer-checked:bg-thuong-hieu peer-checked:after:translate-x-5 peer-checked:after:bg-tren-thuong-hieu peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-thuong-hieu"
        />
        <span className="font-semibold">{label}</span>
      </label>
      {moTa && (
        <p id={moTaId} className="mt-1 pl-14 text-sm text-chu-phu">
          {moTa}
        </p>
      )}
    </div>
  );
}
```

Tương phản: viền công tắc khi tắt là `vien` trên nền `be-mat` (3.55 sáng / 3.64 tối); núm khi tắt là `chu-phu` trên `be-mat-2` (7.37 / 7.28); khi bật là `tren-thuong-hieu` trên `thuong-hieu` (7.10 / 6.86). Các cặp này đều nằm trong `tokens.test.ts`.

- [ ] **Step 6: Chạy test, phải PASS**

Run: `npx vitest run app/src/ui && npm run typecheck`
Expected: PASS (thêm 6 test); typecheck không lỗi.

- [ ] **Step 7: Commit**

```bash
git add app/src/ui/PillGroup.tsx app/src/ui/PillGroup.test.tsx app/src/ui/Switch.tsx app/src/ui/Switch.test.tsx
git commit -m "$(cat <<'EOF'
D1: PillGroup (radio dạng viên thuốc) và Switch (checkbox dạng công tắc)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 6: Bố cục chung — thanh trên, thanh bên, ngăn kéo, băng cảnh báo, phím `/`

Spec mục 6.1, 7.1 (bộ lọc tầng ở thanh bên), 7.3 (phím `/`), ràng buộc ô `data-slot="gamification"`.

**Files:**
- Modify: `app/src/lib/use-study-keys.ts` (export `dangGo`)
- Create: `app/src/lib/use-phim-tim.ts`
- Modify: `app/src/lib/i18n.ts`
- Modify: `app/src/components/TopBar.tsx`, `app/src/components/Sidebar.tsx`, `app/src/components/StorageBanner.tsx`, `app/src/App.tsx`
- Test: `app/src/components/TopBar.test.tsx` (mới), `app/src/components/Sidebar.test.tsx` (mới), `app/src/App.test.tsx` (sửa một dòng), `app/e2e/giao-dien.spec.ts` (mới)

- [ ] **Step 1: Viết test, `app/src/components/TopBar.test.tsx`**

```tsx
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CAI_DAT_MAC_DINH } from '../lib/types';
import { createMemoryStore } from '../storage/memory';
import { renderWithApp } from '../test/render';
import { TopBar } from './TopBar';

const thanhTren = () => <TopBar menuOpen={false} onToggleMenu={() => undefined} />;

describe('TopBar', () => {
  it('phím / đưa focus vào ô tìm nhanh, không gõ ký tự / vào ô', async () => {
    const { user } = renderWithApp(thanhTren());
    const box = await screen.findByRole('searchbox', { name: 'Tìm nhanh' });
    expect(box).toHaveAttribute('aria-keyshortcuts', '/');
    await user.keyboard('/');
    expect(box).toHaveFocus();
    expect(box).toHaveValue('');
  });

  it('phimTat tắt: phím / không làm gì', async () => {
    const store = createMemoryStore({ caiDat: { ...CAI_DAT_MAC_DINH, phimTat: false } });
    const { user } = renderWithApp(thanhTren(), { store });
    const box = await screen.findByRole('searchbox', { name: 'Tìm nhanh' });
    expect(box).not.toHaveAttribute('aria-keyshortcuts');
    await user.keyboard('/');
    expect(box).not.toHaveFocus();
  });

  it('đang gõ trong ô nhập khác: / là ký tự bình thường', async () => {
    const { user } = renderWithApp(
      <>
        <input aria-label="ghi chú" />
        {thanhTren()}
      </>,
    );
    const ghiChu = await screen.findByRole('textbox', { name: 'ghi chú' });
    await user.click(ghiChu);
    await user.keyboard('a/b');
    expect(ghiChu).toHaveValue('a/b');
    expect(ghiChu).toHaveFocus();
  });

  it('huy hiệu Hôm nay: tên liên kết giữ nguyên, số câu đến hạn nằm ở phần mô tả', async () => {
    const store = createMemoryStore({
      tienDo: { 'fx-01': { soLanOn: 1, diemGanNhat: 2, khoangNgay: 3, hanOn: '2026-11-20', lichSu: [] } },
    });
    renderWithApp(thanhTren(), { store });
    expect(await screen.findByRole('link', { name: 'Hôm nay' })).toHaveAccessibleDescription('1 câu đến hạn');
  });

  it('có ô data-slot="gamification" rỗng, ẩn khi rỗng', async () => {
    const { container } = renderWithApp(thanhTren());
    await screen.findByRole('banner');
    const slot = container.querySelector('[data-slot="gamification"]');
    expect(slot).toBeEmptyDOMElement();
    expect(slot).toHaveClass('empty:hidden');
  });
});
```

- [ ] **Step 2: Viết test, `app/src/components/Sidebar.test.tsx`**

```tsx
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithApp } from '../test/render';
import { Sidebar } from './Sidebar';

describe('Sidebar', () => {
  it('chia mảng theo 3 nhóm, mỗi nhóm là một danh sách có nhãn', async () => {
    renderWithApp(<Sidebar open={false} />);
    const nav = await screen.findByRole('navigation', { name: 'Các mảng' });
    expect(within(nav).getByRole('list', { name: 'Lõi frontend' })).toHaveTextContent('Hiệu năng');
    expect(within(nav).getByRole('list', { name: 'Ngoài frontend' })).toHaveTextContent('Backend cho frontend dev');
    expect(within(nav).getByRole('list', { name: 'AI và senior' })).toHaveTextContent('Xây tính năng AI');
  });

  it('bộ lọc tầng là nhóm radio có legend; phím mũi tên đổi lựa chọn và lọc mảng', async () => {
    const { user } = renderWithApp(<Sidebar open={false} />);
    const nhom = await screen.findByRole('group', { name: 'Tầng' });
    const tatCa = within(nhom).getByRole('radio', { name: 'Tất cả' });
    expect(tatCa).toBeChecked();
    await user.click(tatCa);
    await user.keyboard('{ArrowRight}');
    expect(within(nhom).getByRole('radio', { name: 'Sâu' })).toBeChecked();
    expect(screen.queryByRole('link', { name: 'Backend cho frontend dev' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Ngoài frontend' })).toBeNull();
  });
});
```

- [ ] **Step 3: Sửa test thanh bên trong `app/src/App.test.tsx` (spec mục 7.1)**

Trong test `'thanh bên: mảng kèm tiến độ, lọc theo tầng'`, thay dòng:

```ts
    await user.selectOptions(within(nav).getByLabelText('Tầng'), 'vung');
```

bằng:

```ts
    await user.click(within(nav).getByRole('radio', { name: 'Vững' }));
```

- [ ] **Step 4: Viết E2E, `app/e2e/giao-dien.spec.ts`**

```ts
import { expect, test } from '@playwright/test';

test('phím / đưa focus vào ô tìm nhanh; khi đã ở trong ô thì / là ký tự', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.locator('main h1')).toBeVisible();
  const oTim = page.getByRole('banner').getByRole('searchbox');
  await page.keyboard.press('/');
  await expect(oTim).toBeFocused();
  await expect(oTim).toHaveValue('');
  await oTim.press('/');
  await expect(oTim).toHaveValue('/');
});

test('màn hình hẹp: thanh bên là ngăn kéo; Escape đóng và trả focus về nút Menu', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/#/');
  const nav = page.getByRole('navigation', { name: 'Các mảng' });
  await expect(nav).toBeHidden();
  const menu = page.getByRole('button', { name: 'Menu' });
  await menu.click();
  await expect(nav).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(nav).toBeHidden();
  await expect(menu).toBeFocused();
});
```

- [ ] **Step 5: Chạy test, phải FAIL**

Run: `npx vitest run app/src/components/TopBar.test.tsx app/src/components/Sidebar.test.tsx app/src/App.test.tsx`
Expected: FAIL.
- `TopBar.test.tsx`: test đầu fail ở `toHaveAttribute('aria-keyshortcuts', '/')`; test huy hiệu fail vì liên kết chưa có mô tả; test gamification fail vì `slot` là `null`. Test "đang gõ trong ô nhập khác" có thể PASS ngay (chưa có phím `/` nào), đó là đúng.
- `Sidebar.test.tsx`: `Unable to find an accessible element with the role "list" and name "Lõi frontend"`.
- `App.test.tsx`: `Unable to find an accessible element with the role "radio" and name "Vững"`.

- [ ] **Step 6: Export `dangGo` trong `app/src/lib/use-study-keys.ts`**

Thay dòng:

```ts
function dangGo(t: EventTarget | null): boolean {
```

bằng:

```ts
/** Đang gõ chữ: input, textarea, select hoặc phần tử contenteditable. Phím tắt một phím phải bỏ qua. */
export function dangGo(t: EventTarget | null): boolean {
```

- [ ] **Step 7: Viết `app/src/lib/use-phim-tim.ts`**

```ts
import { useEffect, type RefObject } from 'react';
import { useProgress } from '../state/progress';
import { dangGo } from './use-study-keys';

/**
 * Spec D1 mục 7.3: phím / đưa focus vào ô tìm nhanh. Chỉ hoạt động khi cài đặt phimTat bật
 * (WCAG 2.1.4) và bỏ qua khi đang gõ, cùng quy tắc với useStudyKeys.
 */
export function usePhimTim(oTim: RefObject<HTMLInputElement | null>): void {
  const { phimTat } = useProgress().caiDat;
  useEffect(() => {
    if (!phimTat) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || dangGo(e.target)) return;
      e.preventDefault();
      oTim.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [phimTat, oTim]);
}
```

- [ ] **Step 8: Thêm khóa i18n trong `app/src/lib/i18n.ts`**

Trong từ điển `vi`, ngay sau dòng `'nav.doiNgonNgu': 'Đổi ngôn ngữ sang',` thêm:

```ts
  'nhom.loi-frontend': 'Lõi frontend',
  'nhom.ngoai-frontend': 'Ngoài frontend',
  'nhom.ai-senior': 'AI và senior',
```

Trong từ điển `en`, ngay sau dòng `'nav.doiNgonNgu': 'Switch language to',` thêm:

```ts
  'nhom.loi-frontend': 'Core frontend',
  'nhom.ngoai-frontend': 'Beyond frontend',
  'nhom.ai-senior': 'AI & senior',
```

- [ ] **Step 9: Viết lại `app/src/components/TopBar.tsx`**

```tsx
import { BookA, CalendarCheck, GraduationCap, Languages, Menu, Search, Settings } from 'lucide-react';
import { useRef, useState, type Ref } from 'react';
import { navigate, toHash, useRoute } from '../lib/router';
import { denHan } from '../lib/status';
import { usePhimTim } from '../lib/use-phim-tim';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { Kbd } from '../ui/Kbd';

const LINK_NAV =
  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-chu transition-colors duration-150 hover:bg-be-mat-2 aria-[current=page]:bg-thuong-hieu-nhat aria-[current=page]:text-thuong-hieu';

/** Spec D1 mục 6.1: tên app, ô tìm lớn (phím /), Hôm nay · N, Từ vựng, Cài đặt, VI/EN, ô cho D2. */
export function TopBar({
  menuOpen,
  onToggleMenu,
  menuRef,
}: {
  menuOpen: boolean;
  onToggleMenu: () => void;
  menuRef?: Ref<HTMLButtonElement>;
}) {
  const route = useRoute();
  const { questions } = useContent();
  const { doiCaiDat, tienDo, homNay, caiDat } = useProgress();
  const { lang, tr } = useI18n();
  const [q, setQ] = useState('');
  const oTim = useRef<HTMLInputElement>(null);
  usePhimTim(oTim);
  const khac = lang === 'vi' ? 'en' : 'vi';
  const soDenHan = denHan(
    questions.map((x) => x.id),
    tienDo,
    homNay,
  ).length;

  return (
    <header className="sticky top-0 z-30 border-b border-vien/40 bg-be-mat">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2.5 md:gap-3">
        <button
          ref={menuRef}
          type="button"
          aria-expanded={menuOpen}
          aria-controls="thanh-ben"
          onClick={onToggleMenu}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-vien bg-be-mat px-3 py-1.5 text-sm font-semibold text-chu md:hidden"
        >
          <Menu aria-hidden="true" className="size-4" />
          {tr('nav.menu')}
        </button>
        <a href={toHash({ name: 'hom-nay' })} className="flex items-center gap-2 font-extrabold text-chu">
          <span className="grid size-8 place-items-center rounded-xl bg-thuong-hieu text-tren-thuong-hieu">
            <GraduationCap aria-hidden="true" className="size-5" />
          </span>
          <span className="max-lg:sr-only">{tr('app.ten')}</span>
        </a>
        <form
          role="search"
          aria-label={tr('tim.nhanh')}
          className="order-last flex w-full items-center gap-2 md:order-none md:w-auto md:flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            navigate({ name: 'tim', q, dapAn: false });
          }}
        >
          <label htmlFor="topbar-q" className="sr-only">
            {tr('tim.nhanh')}
          </label>
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-chu-phu"
            />
            <input
              ref={oTim}
              id="topbar-q"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-keyshortcuts={caiDat.phimTat ? '/' : undefined}
              className="w-full rounded-full border border-vien bg-be-mat py-2 pr-10 pl-9 text-sm text-chu"
            />
            {caiDat.phimTat && (
              <Kbd aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2">
                /
              </Kbd>
            )}
          </div>
          <Button type="submit" bienThe="primary" co="sm">
            {tr('tim.nut')}
          </Button>
        </form>
        <nav aria-label={tr('nav.chinh')} className="flex items-center gap-1">
          <a
            href={toHash({ name: 'hom-nay' })}
            aria-current={route.name === 'hom-nay' ? 'page' : undefined}
            aria-describedby="dem-den-han"
            className={LINK_NAV}
          >
            <CalendarCheck aria-hidden="true" className="size-4" />
            <span>{tr('nav.homNay')}</span>
            <Badge aria-hidden="true">{soDenHan}</Badge>
          </a>
          <span id="dem-den-han" className="sr-only">
            {tr('homNay.denHan', { n: soDenHan })}
          </span>
          <a
            href={toHash({ name: 'tu-vung', flashcard: false })}
            aria-current={route.name === 'tu-vung' ? 'page' : undefined}
            className={LINK_NAV}
          >
            <BookA aria-hidden="true" className="size-4" />
            <span className="max-sm:sr-only">{tr('nav.tuVung')}</span>
          </a>
          <a
            href={toHash({ name: 'cai-dat' })}
            aria-current={route.name === 'cai-dat' ? 'page' : undefined}
            className={LINK_NAV}
          >
            <Settings aria-hidden="true" className="size-4" />
            <span className="max-sm:sr-only">{tr('nav.caiDat')}</span>
          </a>
        </nav>
        {/* D2 (game hóa) gắn nội dung vào đây. Rỗng thì không chiếm chỗ. */}
        <div data-slot="gamification" className="empty:hidden" />
        <button
          type="button"
          aria-label={`${tr('nav.doiNgonNgu')} ${khac.toUpperCase()}`}
          onClick={() => void doiCaiDat({ ngonNgu: khac })}
          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-vien bg-be-mat-2 p-0.5 text-xs font-bold"
        >
          <Languages aria-hidden="true" className="ml-1.5 size-4 text-chu-phu" />
          {(['vi', 'en'] as const).map((l) => (
            <span
              key={l}
              aria-hidden="true"
              className={cn('rounded-full px-2 py-1', l === lang ? 'bg-thuong-hieu text-tren-thuong-hieu' : 'text-chu-phu')}
            >
              {l.toUpperCase()}
            </span>
          ))}
        </button>
      </div>
    </header>
  );
}
```

Những tên truy cập test đang dựa vào vẫn giữ nguyên: nút `Menu`, form `search` tên `Tìm nhanh`, ô `searchbox` tên `Tìm nhanh`, nav `Điều hướng chính` với ba liên kết `Hôm nay`, `Từ vựng`, `Cài đặt`, nút `Đổi ngôn ngữ sang EN`. Chữ `Từ vựng` và `Cài đặt` chỉ ẩn khỏi mắt (`sr-only`) trên màn hình rất hẹp, nên tên liên kết không đổi.

- [ ] **Step 10: Viết lại `app/src/components/Sidebar.tsx`**

```tsx
import { useState } from 'react';
import type { Nhom, Tang } from '../../../shared/content-types';
import { toHash, useRoute } from '../lib/router';
import { TANG_LIST, tienDoTheoMang } from '../lib/status';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { AreaIcon } from '../ui/AreaIcon';
import { cn } from '../ui/cn';
import { LOP_NHOM } from '../ui/mang-giao-dien';
import { PillGroup } from '../ui/PillGroup';
import { ProgressBar } from '../ui/ProgressBar';

const NHOM_LIST: readonly Nhom[] = ['loi-frontend', 'ngoai-frontend', 'ai-senior'];

/**
 * Spec D1 mục 6.1: 3 nhóm có chấm màu; mỗi mảng có icon, số câu đã học, thanh tiến độ mỏng;
 * mảng đang xem nổi lên thành thẻ. Màn hình hẹp: ngăn kéo từ trái, mở bằng nút Menu.
 */
export function Sidebar({ open, onNavigate }: { open: boolean; onNavigate?: () => void }) {
  const { areas, questions, questionById } = useContent();
  const route = useRoute();
  const mangHienTai =
    route.name === 'mang' ? route.mang : route.name === 'cau' ? questionById.get(route.id)?.mang : undefined;
  const { tienDo, homNay } = useProgress();
  const { lang, tr } = useI18n();
  const [tang, setTang] = useState<Tang | ''>('');
  const rows = new Map(tienDoTheoMang(areas, questions, tienDo, homNay).map((r) => [r.mang, r]));
  const loc = areas.filter((a) => !tang || a.tang === tang);

  return (
    <nav
      id="thanh-ben"
      data-open={open}
      aria-label={tr('nav.mang')}
      onClick={(e) => {
        // Bấm liên kết (kể cả tới đúng trang hiện tại, không có hashchange) thì đóng menu.
        if (e.target instanceof Element && e.target.closest('a')) onNavigate?.();
      }}
      className={cn(
        'overflow-y-auto bg-be-mat px-3 py-4',
        'max-md:invisible max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:w-[min(20rem,85vw)] max-md:-translate-x-full max-md:shadow-noi max-md:transition-[translate,visibility] max-md:duration-200',
        'max-md:data-[open=true]:visible max-md:data-[open=true]:translate-x-0',
        'md:sticky md:top-16 md:max-h-[calc(100dvh-4rem)] md:self-start md:border-r md:border-vien/40',
      )}
    >
      <PillGroup<Tang | ''>
        legend={tr('mang.locTang')}
        name="sidebar-tang"
        value={tang}
        onChange={setTang}
        options={[
          { value: '', label: tr('mang.tatCa') },
          ...TANG_LIST.map((x) => ({ value: x, label: tr(`tang.${x}` as const) })),
        ]}
        className="mb-5 px-1"
      />
      {NHOM_LIST.map((nhom) => {
        const ds = loc.filter((a) => a.nhom === nhom);
        if (ds.length === 0) return null;
        return (
          <div key={nhom} className="mb-5">
            <p
              id={`nhom-${nhom}`}
              className="mb-1.5 flex items-center gap-2 px-2 text-xs font-bold tracking-wide text-chu-phu uppercase"
            >
              <span aria-hidden="true" className={cn('size-2 rounded-full', LOP_NHOM[nhom].cham)} />
              {tr(`nhom.${nhom}` as const)}
            </p>
            <ul aria-labelledby={`nhom-${nhom}`} className="space-y-1">
              {ds.map((a) => {
                const r = rows.get(a.id);
                const hienTai = a.id === mangHienTai;
                return (
                  <li key={a.id} className={cn('rounded-xl px-2 py-1.5', hienTai && 'bg-thuong-hieu-nhat shadow-the')}>
                    <div className="flex items-center gap-2">
                      <AreaIcon mang={a.id} className={cn('size-4 shrink-0', LOP_NHOM[a.nhom].icon)} />
                      <a
                        href={toHash({ name: 'mang', mang: a.id, tang: tang || undefined })}
                        aria-current={hienTai ? 'page' : undefined}
                        className="min-w-0 flex-1 truncate text-sm font-semibold text-chu hover:text-thuong-hieu"
                      >
                        {a[lang]}
                      </a>
                      <span className="shrink-0 text-xs text-chu-phu">
                        {tr('mang.daHoc', { a: r?.daHoc ?? 0, b: r?.tong ?? 0 })}
                      </span>
                    </div>
                    <ProgressBar value={r?.daHoc ?? 0} max={r?.tong ?? 0} nhom={a.nhom} className="mt-1.5" />
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
```

Ngăn kéo khi đóng có `visibility: hidden` ở màn hình hẹp, nên các liên kết bên trong không nhận Tab và không có trong cây truy cập, giống `display: none` cũ. `ProgressBar` ở đây không có `label` nên có `aria-hidden`; số "a/b đã học" đã nói điều đó bằng chữ.

- [ ] **Step 11: Viết lại `app/src/components/StorageBanner.tsx`**

```tsx
import { TriangleAlert } from 'lucide-react';
import { toHash } from '../lib/router';
import { useI18n } from '../state/use-i18n';

/** Spec 6.5: hiện cố định khi IndexedDB không dùng được. Giữ role="alert". */
export function StorageBanner() {
  const { tr } = useI18n();
  return (
    <div
      role="alert"
      className="flex items-center justify-center gap-2 bg-canh-bao-nhat px-4 py-2 text-sm font-semibold text-canh-bao"
    >
      <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
      <span>
        {tr('luuTru.canhBao')} ·{' '}
        <a href={toHash({ name: 'cai-dat' })} className="underline underline-offset-2">
          {tr('nav.caiDat')}
        </a>
      </span>
    </div>
  );
}
```

- [ ] **Step 12: Sửa bố cục trong `app/src/App.tsx`**

Thay hàm `NotFound`:

```tsx
function NotFound() {
  const { tr } = useI18n();
  return (
    <section className="space-y-4">
      <h1>{tr('chung.khongThay')}</h1>
      <p>
        <a className="lien-ket" href={toHash({ name: 'hom-nay' })}>
          {tr('chung.veHomNay')}
        </a>
      </p>
    </section>
  );
}
```

Thay toàn bộ khối `return (…)` cuối hàm `Shell` bằng:

```tsx
  return (
    <>
      {/* Hash routing dùng hết phần #, nên "bỏ qua tới nội dung" là nút chuyển focus thay vì link #id. */}
      <button
        type="button"
        onClick={() => mainRef.current?.focus()}
        className="absolute -top-16 left-2 z-60 cursor-pointer rounded-full bg-thuong-hieu px-4 py-2 font-semibold text-tren-thuong-hieu focus:top-2"
      >
        {tr('nav.boQua')}
      </button>
      {!persistent && <StorageBanner />}
      <TopBar menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((o) => !o)} menuRef={menuRef} />
      {menuOpen && (
        <div aria-hidden="true" className="fixed inset-0 z-40 bg-chu/40 md:hidden" onClick={() => setMenuOpen(false)} />
      )}
      <div className="mx-auto grid max-w-7xl md:grid-cols-[17rem_minmax(0,1fr)]">
        <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />
        <main ref={mainRef} tabIndex={-1} className="min-w-0 px-4 pt-6 pb-28 focus:outline-none md:px-8">
          <div className="mx-auto max-w-3xl">
            <PageErrorBoundary key={key}>
              <Suspense fallback={<p role="status">{tr('chung.dangTai')}</p>}>
                <Page route={route} />
              </Suspense>
            </PageErrorBoundary>
          </div>
        </main>
      </div>
    </>
  );
```

Logic focus (Escape đóng menu và trả focus về nút Menu, đổi trang thì đóng, focus sang h1) không đổi. Lớp phủ `bg-chu/40` chỉ để bấm ra ngoài là đóng; nó có `aria-hidden` và không nhận focus.

- [ ] **Step 13: Chạy test, phải PASS**

```bash
npx vitest run app/src/components app/src/App.test.tsx
npm test
npm run typecheck
```

Expected: tất cả PASS (thêm 7 test mới, App test thanh bên PASS với radio).

- [ ] **Step 14: Chạy E2E**

Run: `npm run test:e2e -- app/e2e/giao-dien.spec.ts app/e2e/a11y.spec.ts app/e2e/search.spec.ts`
Expected: PASS, gồm 2 test mới trong `giao-dien.spec.ts` và các test axe 360px (menu mở) ở cả sáng và tối.

- [ ] **Step 15: Commit**

```bash
git add app/src/lib/use-study-keys.ts app/src/lib/use-phim-tim.ts app/src/lib/i18n.ts app/src/components/TopBar.tsx app/src/components/TopBar.test.tsx app/src/components/Sidebar.tsx app/src/components/Sidebar.test.tsx app/src/components/StorageBanner.tsx app/src/App.tsx app/src/App.test.tsx app/e2e/giao-dien.spec.ts
git commit -m "$(cat <<'EOF'
D1: thanh trên (phím /, Hôm nay · N, ô gamification), thanh bên theo nhóm, ngăn kéo mobile

Bộ lọc tầng ở thanh bên chuyển từ <select> sang PillGroup (spec D1 mục 7.1),
test App sửa selectOptions → radio.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 7: Sơ đồ Mermaid theo token, vẽ lại khi đổi sáng/tối

Spec mục 6.2. Màu sơ đồ lấy từ hằng `MAU_SO_DO` (giá trị "đã tính sẵn" từ `tokens.css`, có test so khớp), không đọc `getComputedStyle`. Lý do: khi đổi cài đặt, effect của `RichHtml` (con) chạy trước effect đặt `data-theme` của `ProgressProvider` (cha), nên đọc CSS lúc đó sẽ ra màu cũ.

**Files:**
- Create: `app/src/render/mermaid-theme.ts`, `app/src/lib/use-che-do-toi.ts`
- Modify: `app/src/render/mermaid.ts`, `app/src/components/RichHtml.tsx`
- Test: `app/src/render/mermaid-theme.test.ts` (mới), `app/src/render/mermaid.test.ts` (thêm test), `app/src/lib/use-che-do-toi.test.tsx` (mới), `app/src/components/RichHtml.test.tsx` (thêm test), `app/e2e/giao-dien.spec.ts` (thêm test)

- [ ] **Step 1: Viết test, `app/src/render/mermaid-theme.test.ts`**

```ts
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { docTokens } from '../styles/tuong-phan';
import { MAU_SO_DO, TOKEN_SO_DO } from './mermaid-theme';

const TOKENS = docTokens(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../styles/tokens.css'), 'utf8'));

describe('MAU_SO_DO', () => {
  for (const che of ['sang', 'toi'] as const) {
    it(`mỗi màu khớp token tương ứng trong tokens.css (${che})`, () => {
      for (const [khoa, token] of Object.entries(TOKEN_SO_DO) as [keyof typeof TOKEN_SO_DO, string][]) {
        expect(MAU_SO_DO[che][khoa], `${khoa} ← --color-${token}`).toBe(TOKENS[che][token]);
      }
      expect(MAU_SO_DO[che].darkMode).toBe(che === 'toi');
    });
  }
});
```

- [ ] **Step 2: Thêm test vào `app/src/render/mermaid.test.ts`**

Đổi dòng import thứ hai thành:

```ts
import { khoiPhucMermaid, renderMermaid, type MermaidApi } from './mermaid';
import { MAU_SO_DO } from './mermaid-theme';
```

Thêm hai test vào cuối khối `describe('renderMermaid', …)`:

```ts
  it('có mau: theme base kèm themeVariables; khối đã vẽ ghi lại mã nguồn và chế độ màu', async () => {
    const root = mount('<pre class="mermaid">flowchart LR\n  A --&gt; B</pre>');
    const { api, load } = fake(okSvg);
    await renderMermaid(root, { errorLabel: 'Lỗi', load, mau: MAU_SO_DO.toi });
    expect(api.initialize).toHaveBeenCalledWith({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      themeVariables: MAU_SO_DO.toi,
    });
    const fig = root.querySelector<HTMLElement>('.mermaid-svg')!;
    expect(fig.dataset.toi).toBe('true');
    expect(fig.dataset.nguon).toBe('flowchart LR\n  A --> B');
  });

  it('khoiPhucMermaid chỉ đưa về pre những sơ đồ vẽ bằng chế độ màu khác, rồi vẽ lại được', async () => {
    const root = mount('<pre class="mermaid">a</pre>');
    const { api, load } = fake(okSvg);
    await renderMermaid(root, { errorLabel: 'Lỗi', load, mau: MAU_SO_DO.sang });
    expect(khoiPhucMermaid(root, false)).toBe(0);
    expect(khoiPhucMermaid(root, true)).toBe(1);
    const pre = root.querySelector('pre.mermaid')!;
    expect(pre).toHaveTextContent('a');
    expect(pre).not.toHaveAttribute('data-mermaid');
    await renderMermaid(root, { errorLabel: 'Lỗi', load, mau: MAU_SO_DO.toi });
    expect(root.querySelector('.mermaid-svg')).toHaveAttribute('data-toi', 'true');
    expect(api.render).toHaveBeenCalledTimes(2);
  });
```

Các test cũ trong file (gồm hai test kiểm tra `initialize` với `theme: 'default'` và `'dark'`) giữ nguyên, vì khi không truyền `mau` hành vi không đổi.

- [ ] **Step 3: Viết test, `app/src/lib/use-che-do-toi.test.tsx`**

```tsx
import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryStore } from '../storage/memory';
import { renderWithApp } from '../test/render';
import { CAI_DAT_MAC_DINH, type GiaoDien } from './types';
import { useCheDoToi } from './use-che-do-toi';

function HienThi() {
  return <p>{useCheDoToi() ? 'tối' : 'sáng'}</p>;
}

type Nghe = (e: { matches: boolean }) => void;

/** jsdom không có matchMedia: gắn bản giả, trả về hàm đổi chế độ của hệ thống. */
function giaMatchMedia(toiBanDau: boolean): (toi: boolean) => void {
  const nghe = new Set<Nghe>();
  const mq = {
    matches: toiBanDau,
    addEventListener: (_: string, f: Nghe) => {
      nghe.add(f);
    },
    removeEventListener: (_: string, f: Nghe) => {
      nghe.delete(f);
    },
  };
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: () => mq });
  return (toi) => {
    mq.matches = toi;
    for (const f of nghe) f({ matches: toi });
  };
}

afterEach(() => {
  Reflect.deleteProperty(window, 'matchMedia');
});

const kho = (giaoDien: GiaoDien) => createMemoryStore({ caiDat: { ...CAI_DAT_MAC_DINH, giaoDien } });

describe('useCheDoToi', () => {
  it('theo hệ thống: đọc prefers-color-scheme và cập nhật khi hệ thống đổi', async () => {
    const doi = giaMatchMedia(true);
    renderWithApp(<HienThi />, { store: kho('he-thong') });
    expect(await screen.findByText('tối')).toBeInTheDocument();
    act(() => {
      doi(false);
    });
    expect(screen.getByText('sáng')).toBeInTheDocument();
  });

  it('cài đặt Sáng hoặc Tối thắng cài đặt hệ thống', async () => {
    giaMatchMedia(true);
    const { unmount } = renderWithApp(<HienThi />, { store: kho('sang') });
    expect(await screen.findByText('sáng')).toBeInTheDocument();
    unmount();
    giaMatchMedia(false);
    renderWithApp(<HienThi />, { store: kho('toi') });
    expect(await screen.findByText('tối')).toBeInTheDocument();
  });

  it('không có matchMedia: coi như sáng', async () => {
    renderWithApp(<HienThi />, { store: kho('he-thong') });
    expect(await screen.findByText('sáng')).toBeInTheDocument();
  });
});
```

- [ ] **Step 4: Thêm test vào `app/src/components/RichHtml.test.tsx`**

Đổi các dòng import ở đầu file thành:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { EvidenceOut } from '../../../shared/content-types';
import { useProgress } from '../state/progress';
import { renderWithApp } from '../test/render';
import { RichHtml } from './RichHtml';
```

Thêm, ngay trên `describe('RichHtml', …)`:

```tsx
function NutToi() {
  const { doiCaiDat } = useProgress();
  return (
    <button type="button" onClick={() => void doiCaiDat({ giaoDien: 'toi' })}>
      Chuyển tối
    </button>
  );
}
```

Thêm test vào cuối khối `describe('RichHtml', …)`:

```tsx
  it('đổi sang giao diện tối: sơ đồ đã vẽ được vẽ lại bằng màu tối', async () => {
    const { container, user } = renderWithApp(
      <>
        <NutToi />
        <RichHtml html={HTML} evidence={EV} />
      </>,
    );
    await waitFor(() => expect(container.querySelector('.mermaid-svg')).toHaveAttribute('data-toi', 'false'));
    await user.click(screen.getByRole('button', { name: 'Chuyển tối' }));
    await waitFor(() => expect(container.querySelector('.mermaid-svg')).toHaveAttribute('data-toi', 'true'));
    expect(container.querySelectorAll('.mermaid-svg')).toHaveLength(1);
    expect(container.querySelector('pre.mermaid')).toBeNull();
  });
```

- [ ] **Step 5: Thêm E2E vào cuối `app/e2e/giao-dien.spec.ts`**

```ts
test('hệ thống đổi sáng → tối khi đang xem câu: sơ đồ được vẽ lại theo màu mới', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/#/cau/fx-01');
  await page.getByRole('button', { name: 'Hiện đáp án' }).click();
  await expect(page.locator('.mermaid-svg[data-toi="false"] > svg')).toHaveCount(1);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('.mermaid-svg[data-toi="true"] > svg')).toHaveCount(1);
  await expect(page.locator('.mermaid-svg[data-toi="false"]')).toHaveCount(0);
  await expect(page.locator('.mermaid-error')).toHaveCount(0);
});
```

- [ ] **Step 6: Chạy test, phải FAIL**

Run: `npx vitest run app/src/render app/src/lib/use-che-do-toi.test.tsx app/src/components/RichHtml.test.tsx`
Expected: FAIL. `mermaid-theme.test.ts` và `use-che-do-toi.test.tsx` báo `Failed to resolve import`; `mermaid.test.ts` báo `Failed to resolve import "./mermaid-theme"`; test mới của `RichHtml` fail ở `toHaveAttribute('data-toi', 'false')` (chưa có thuộc tính).

- [ ] **Step 7: Viết `app/src/render/mermaid-theme.ts`**

```ts
/** themeVariables cho theme 'base' của Mermaid. */
export interface MauSoDo {
  darkMode: boolean;
  background: string;
  primaryColor: string;
  primaryTextColor: string;
  primaryBorderColor: string;
  secondaryColor: string;
  tertiaryColor: string;
  lineColor: string;
  textColor: string;
  fontFamily: string;
}

/** Màu nào của sơ đồ lấy từ token nào (tên trong tokens.css, bỏ tiền tố --color-). Test so khớp từng cặp. */
export const TOKEN_SO_DO = {
  background: 'be-mat-2',
  primaryColor: 'be-mat',
  primaryTextColor: 'chu',
  primaryBorderColor: 'nhom-loi',
  secondaryColor: 'nhom-ngoai-nhat',
  tertiaryColor: 'nhom-ai-nhat',
  lineColor: 'chu-phu',
  textColor: 'chu',
} as const;

const FONT = "'Be Vietnam Pro', ui-sans-serif, system-ui, sans-serif";

/**
 * Giá trị đã tính sẵn từ tokens.css. Không đọc getComputedStyle lúc chạy: khi đổi cài đặt,
 * effect của RichHtml chạy trước effect đặt data-theme của ProgressProvider.
 */
export const MAU_SO_DO: { sang: MauSoDo; toi: MauSoDo } = {
  sang: {
    darkMode: false,
    background: '#ede9fe',
    primaryColor: '#ffffff',
    primaryTextColor: '#1e1b4b',
    primaryBorderColor: '#7c3aed',
    secondaryColor: '#ccfbf1',
    tertiaryColor: '#fce7f3',
    lineColor: '#4c4766',
    textColor: '#1e1b4b',
    fontFamily: FONT,
  },
  toi: {
    darkMode: true,
    background: '#2a2540',
    primaryColor: '#1f1b2e',
    primaryTextColor: '#ede9fe',
    primaryBorderColor: '#a78bfa',
    secondaryColor: '#123b37',
    tertiaryColor: '#4a1530',
    lineColor: '#b9b3d4',
    textColor: '#ede9fe',
    fontFamily: FONT,
  },
};
```

- [ ] **Step 8: Sửa `app/src/render/mermaid.ts`**

Thay đoạn đầu file, từ dòng `/** Phần API của mermaid mà app dùng (để test truyền bản giả). */` tới hết khối `export interface MermaidApi { … }`, bằng:

```ts
import type { MauSoDo } from './mermaid-theme';

export interface MermaidConfig {
  startOnLoad: boolean;
  securityLevel: 'strict';
  theme: 'default' | 'dark' | 'base';
  themeVariables?: MauSoDo;
}

/** Phần API của mermaid mà app dùng (để test truyền bản giả). */
export interface MermaidApi {
  initialize(config: MermaidConfig): void;
  render(id: string, text: string): Promise<{ svg: string }>;
}
```

Thay `export interface MermaidOptions { … }` bằng:

```ts
export interface MermaidOptions {
  /** Câu mở đầu thông báo lỗi, theo ngôn ngữ giao diện. */
  errorLabel: string;
  load?: MermaidLoader;
  /** Màu theo token (theme 'base'). Không truyền thì dùng theme 'default'/'dark' theo isDark() như đợt 1. */
  mau?: MauSoDo;
}
```

Thay toàn bộ hàm `drawAll` bằng:

```ts
async function drawAll(blocks: HTMLElement[], label: string, load: MermaidLoader, mau: MauSoDo | undefined): Promise<void> {
  const toi = mau ? mau.darkMode : isDark();
  let api: MermaidApi;
  try {
    api = await load();
    api.initialize(
      mau
        ? { startOnLoad: false, securityLevel: 'strict', theme: 'base', themeVariables: mau }
        : { startOnLoad: false, securityLevel: 'strict', theme: toi ? 'dark' : 'default' },
    );
  } catch (e) {
    for (const pre of blocks) showError(pre, label, e);
    return;
  }
  for (const pre of blocks) {
    if (!pre.isConnected) continue;
    const id = `mmd-${++seq}`;
    const nguon = pre.textContent ?? '';
    try {
      const { svg } = await api.render(id, nguon);
      const fig = document.createElement('div');
      fig.className = 'mermaid-svg';
      // Giữ mã nguồn và chế độ màu để vẽ lại khi đổi sáng/tối (khoiPhucMermaid).
      fig.dataset.nguon = nguon;
      fig.dataset.toi = String(toi);
      fig.innerHTML = svg;
      pre.replaceWith(fig);
    } catch (e) {
      // mermaid có thể để lại phần tử tạm trong <body> khi lỗi
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
      showError(pre, label, e);
    }
  }
}
```

Thay toàn bộ hàm `renderMermaid` bằng (và thêm `khoiPhucMermaid` ngay sau):

```ts
/** Vẽ mọi pre.mermaid chưa xử lý trong root. Không bao giờ ném lỗi. Các lần gọi chạy nối tiếp. */
export function renderMermaid(root: HTMLElement, { errorLabel, load = loadMermaid, mau }: MermaidOptions): Promise<void> {
  const blocks = [...root.querySelectorAll<HTMLElement>('pre.mermaid:not([data-mermaid])')];
  if (blocks.length === 0) return Promise.resolve();
  for (const pre of blocks) pre.dataset.mermaid = 'dang-ve';
  const run = queue.then(() => drawAll(blocks, errorLabel, load, mau));
  queue = run.catch(() => undefined);
  return queue;
}

/**
 * Đưa các sơ đồ đã vẽ bằng chế độ màu khác `toi` về lại <pre class="mermaid"> để renderMermaid vẽ lại.
 * Trả về số khối đã đưa về.
 */
export function khoiPhucMermaid(root: HTMLElement, toi: boolean): number {
  let n = 0;
  for (const fig of root.querySelectorAll<HTMLElement>('.mermaid-svg[data-nguon]')) {
    if (fig.dataset.toi === String(toi)) continue;
    const pre = document.createElement('pre');
    pre.className = 'mermaid';
    pre.textContent = fig.dataset.nguon ?? '';
    fig.replaceWith(pre);
    n++;
  }
  return n;
}
```

- [ ] **Step 9: Viết `app/src/lib/use-che-do-toi.ts`**

```ts
import { useEffect, useState } from 'react';
import { useProgress } from '../state/progress';

const TRUY_VAN = '(prefers-color-scheme: dark)';

function heThongToi(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia?.(TRUY_VAN).matches ?? false);
}

/**
 * Đang ở chế độ tối hay không: cài đặt "Tối" luôn tối, "Sáng" luôn sáng,
 * "Theo hệ thống" theo prefers-color-scheme và cập nhật khi hệ thống đổi.
 */
export function useCheDoToi(): boolean {
  const { giaoDien } = useProgress().caiDat;
  const [toiHeThong, setToiHeThong] = useState(heThongToi);
  useEffect(() => {
    const mq = window.matchMedia?.(TRUY_VAN);
    if (!mq) return;
    const doi = (e: { matches: boolean }) => setToiHeThong(e.matches);
    mq.addEventListener('change', doi);
    return () => mq.removeEventListener('change', doi);
  }, []);
  return giaoDien === 'toi' || (giaoDien === 'he-thong' && toiHeThong);
}
```

- [ ] **Step 10: Sửa `app/src/components/RichHtml.tsx`**

Toàn bộ file mới:

```tsx
import { useLayoutEffect, useRef } from 'react';
import type { EvidenceOut } from '../../../shared/content-types';
import { useCheDoToi } from '../lib/use-che-do-toi';
import { attachEvidence } from '../render/evidence';
import { khoiPhucMermaid, renderMermaid } from '../render/mermaid';
import { MAU_SO_DO } from '../render/mermaid-theme';
import { attachTerms } from '../render/terms';
import { useContent } from '../state/content';
import { useI18n } from '../state/use-i18n';

/**
 * HTML do pipeline sinh ra. Nội dung đã qua kiểm tra (cấm thẻ HTML trong văn xuôi), nên được coi là
 * tin cậy. Sau khi mount: gắn tooltip thuật ngữ, popover bằng chứng, vẽ sơ đồ theo màu của chế độ hiện tại.
 */
export function RichHtml({ html, evidence }: { html: string; evidence: readonly EvidenceOut[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const { termByName } = useContent();
  const { lang, tr } = useI18n();
  const toi = useCheDoToi();

  // Layout effect: gắn tooltip/popover ngay trong commit, trước khi ai đó tương tác.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const offTerms = attachTerms(el, termByName, lang);
    const offEvidence = attachEvidence(el, evidence, lang, { repro: tr('ev.repro'), nguon: tr('ev.nguon') });
    // Đổi sáng/tối: sơ đồ đã vẽ bằng màu cũ được đưa về mã nguồn rồi vẽ lại.
    khoiPhucMermaid(el, toi);
    void renderMermaid(el, { errorLabel: tr('soDo.loi'), mau: toi ? MAU_SO_DO.toi : MAU_SO_DO.sang });
    return () => {
      offTerms();
      offEvidence();
    };
  }, [html, evidence, lang, termByName, tr, toi]);

  return <div ref={ref} className="prose" dangerouslySetInnerHTML={{ __html: html }} />;
}
```

- [ ] **Step 11: Chạy test, phải PASS**

```bash
npx vitest run app/src/render app/src/lib/use-che-do-toi.test.tsx app/src/components/RichHtml.test.tsx
npm test
npm run typecheck
```

Expected: tất cả PASS (thêm 2 + 2 + 3 + 1 = 8 test).

- [ ] **Step 12: Chạy E2E sơ đồ**

```bash
npm run test:e2e -- app/e2e/giao-dien.spec.ts app/e2e/mermaid.spec.ts app/e2e/offline.spec.ts
npm run build && npm run e2e:noi-dung
```

Expected: PASS. `e2e:noi-dung` vẽ mọi sơ đồ của nội dung thật bằng theme `base` mới, không có `.mermaid-error`.

- [ ] **Step 13: Commit**

```bash
git add app/src/render/mermaid-theme.ts app/src/render/mermaid-theme.test.ts app/src/render/mermaid.ts app/src/render/mermaid.test.ts app/src/lib/use-che-do-toi.ts app/src/lib/use-che-do-toi.test.tsx app/src/components/RichHtml.tsx app/src/components/RichHtml.test.tsx app/e2e/giao-dien.spec.ts
git commit -m "$(cat <<'EOF'
D1: sơ đồ Mermaid dùng màu token, vẽ lại khi đổi sáng/tối

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 8: Trang câu hỏi và thanh chấm điểm dính đáy

Spec mục 6.2 và 7.2.

**Files:**
- Modify: `app/src/components/GradeButtons.tsx`, `app/src/pages/QuestionPage.tsx`, `app/src/lib/i18n.ts`
- Modify: `app/src/pages/GlossaryPage.tsx` (một dòng: truyền `cu` cho `GradeButtons`, để typecheck qua; Task 11 mới làm lại giao diện trang này)
- Test: `app/src/components/GradeButtons.test.tsx` (mới), `app/src/pages/QuestionPage.test.tsx` (thêm test), `app/e2e/giao-dien.spec.ts` (thêm test)

- [ ] **Step 1: Viết test, `app/src/components/GradeButtons.test.tsx`**

```tsx
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../test/render';
import { GradeButtons } from './GradeButtons';

describe('GradeButtons', () => {
  it('tên nút là mức điểm; mô tả là khoảng ôn lại theo lenLich; bấm gọi onGrade', async () => {
    const onGrade = vi.fn();
    const { user } = renderWithApp(<GradeButtons onGrade={onGrade} cu={undefined} />);
    const chac = await screen.findByRole('button', { name: 'Chắc' });
    expect(screen.getByRole('button', { name: 'Chưa' })).toHaveAccessibleDescription('sau 1 ngày');
    expect(screen.getByRole('button', { name: 'Tạm' })).toHaveAccessibleDescription('sau 3 ngày');
    expect(chac).toHaveAccessibleDescription('sau 7 ngày');
    await user.click(chac);
    expect(onGrade).toHaveBeenCalledWith(3);
  });

  it('Chắc nhân đôi khoảng trước', async () => {
    renderWithApp(
      <GradeButtons
        onGrade={() => undefined}
        cu={{ soLanOn: 2, diemGanNhat: 3, khoangNgay: 10, hanOn: '2026-11-26', lichSu: [] }}
      />,
    );
    expect(await screen.findByRole('button', { name: 'Chắc' })).toHaveAccessibleDescription('sau 20 ngày');
  });

  it('sticky: nhóm nút dính đáy màn hình; mặc định không dính', async () => {
    const { unmount } = renderWithApp(<GradeButtons onGrade={() => undefined} cu={undefined} sticky />);
    expect(await screen.findByRole('group', { name: 'Tự chấm' })).toHaveClass('sticky', 'bottom-0');
    unmount();
    renderWithApp(<GradeButtons onGrade={() => undefined} cu={undefined} />);
    expect(await screen.findByRole('group', { name: 'Tự chấm' })).not.toHaveClass('sticky');
  });
});
```

- [ ] **Step 2: Thêm test vào cuối khối `describe('QuestionPage', …)` trong `app/src/pages/QuestionPage.test.tsx`**

```tsx
  it('Bẫy và Trả lời mẫu nằm trong Callout; mục có icon nhưng tên không đổi; thanh chấm dính đáy', async () => {
    const { user } = renderWithApp(<QuestionPage id="fx-01" />);
    await user.click(await screen.findByRole('button', { name: 'Hiện đáp án' }));
    expect(screen.getByRole('heading', { name: 'Bẫy: cách sửa hiển nhiên mà sai' }).closest('section')).toHaveAttribute(
      'data-callout',
      'bay',
    );
    expect(screen.getByRole('heading', { name: 'Trả lời mẫu 60 giây' }).closest('section')).toHaveAttribute(
      'data-callout',
      'tra-loi-mau',
    );
    const cachXuLy = screen.getByRole('heading', { name: 'Cách xử lý' });
    expect(cachXuLy.closest('section')).not.toHaveAttribute('data-callout');
    expect(cachXuLy.parentElement?.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('group', { name: 'Tự chấm' })).toHaveClass('sticky', 'bottom-0');
    expect(screen.getByRole('button', { name: 'Chắc' })).toHaveAccessibleDescription('sau 7 ngày');
  });

  it('hàng chip trên tiêu đề: mảng (màu nhóm) và tầng', async () => {
    renderWithApp(<QuestionPage id="fx-01" />);
    await screen.findByRole('heading', { level: 1, name: 'Gõ vào ô tìm kiếm thấy khựng' });
    expect(screen.getByText('Hiệu năng')).toHaveClass('bg-nhom-loi-nhat', 'text-nhom-loi-dam');
    expect(screen.getByText('Sâu')).toHaveClass('bg-thuong-hieu-nhat');
  });
```

- [ ] **Step 3: Thêm E2E vào cuối `app/e2e/giao-dien.spec.ts`**

```ts
test('thanh chấm điểm dính đáy màn hình khi cuộn lên đầu câu', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 560 });
  await page.goto('/#/cau/fx-01');
  await page.getByRole('button', { name: 'Hiện đáp án' }).click();
  const cham = page.getByRole('group', { name: 'Tự chấm' });
  await expect(cham).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(cham).toBeInViewport();
  expect(await cham.evaluate((el) => getComputedStyle(el).position)).toBe('sticky');
});
```

- [ ] **Step 4: Chạy test, phải FAIL**

Run: `npx vitest run app/src/components/GradeButtons.test.tsx app/src/pages/QuestionPage.test.tsx`
Expected: FAIL. `GradeButtons.test.tsx`: nút chưa có mô tả (`Expected element to have accessible description "sau 1 ngày"`). `QuestionPage.test.tsx`: hai test mới fail (`closest('section')` không có `data-callout`; chip chưa có class màu). Các test cũ của QuestionPage vẫn PASS.

- [ ] **Step 5: Thêm khóa i18n trong `app/src/lib/i18n.ts`**

Trong `vi`, ngay sau `'diem.3': 'Chắc',` thêm:

```ts
  'diem.khoang': 'sau {n} ngày',
```

Trong `en`, ngay sau `'diem.3': 'Confident',` thêm:

```ts
  'diem.khoang': 'in {n}d',
```

- [ ] **Step 6: Viết lại `app/src/components/GradeButtons.tsx`**

```tsx
import { lenLich } from '../lib/scheduler';
import type { Diem, TheOn } from '../lib/types';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { cn } from '../ui/cn';
import { GradeButton } from '../ui/GradeButton';

const DIEM: readonly Diem[] = [1, 2, 3];

/**
 * 3 nút tự chấm. Mỗi nút hiện khoảng ôn lại tính bằng lenLich() từ trạng thái hiện tại `cu`.
 * `sticky`: dính đáy màn hình (spec D1 mục 7.2). Khi nào hiện/ẩn vẫn do trang quyết định như trước.
 */
export function GradeButtons({
  onGrade,
  cu,
  sticky = false,
}: {
  onGrade: (diem: Diem) => void;
  cu: TheOn | undefined;
  sticky?: boolean;
}) {
  const { tr } = useI18n();
  const { now } = useProgress();
  const luc = now();
  return (
    <div
      role="group"
      aria-label={tr('cau.chamDiem')}
      className={cn(
        'flex gap-2 sm:gap-3',
        sticky &&
          'sticky bottom-0 z-20 -mx-4 mt-8 rounded-t-2xl border-t border-vien/40 bg-be-mat px-4 py-3 shadow-noi md:-mx-8 md:px-8',
      )}
    >
      {DIEM.map((d) => (
        <GradeButton
          key={d}
          diem={d}
          nhan={tr(`diem.${d}` as const)}
          khoang={tr('diem.khoang', { n: lenLich(cu, d, luc).khoangNgay })}
          onClick={() => onGrade(d)}
        />
      ))}
    </div>
  );
}
```

- [ ] **Step 7: Sửa một dòng trong `app/src/pages/GlossaryPage.tsx`**

Trong hàm `Flashcards`, thay:

```tsx
          <GradeButtons onGrade={grade} />
```

bằng:

```tsx
          <GradeButtons onGrade={grade} cu={theTuVung[g.term]} />
```

(`theTuVung` đã được lấy từ `useProgress()` ở đầu hàm.)

- [ ] **Step 8: Viết lại `app/src/pages/QuestionPage.tsx`**

```tsx
import { ChevronRight, Eye } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { laDeBai, type EvidenceOut } from '../../../shared/content-types';
import { EV_LABEL } from '../../../shared/evidence-labels';
import { GradeButtons } from '../components/GradeButtons';
import { RichHtml } from '../components/RichHtml';
import { toHash } from '../lib/router';
import { hangDoiOn } from '../lib/status';
import type { Diem, TheOn } from '../lib/types';
import { useStudyKeys } from '../lib/use-study-keys';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { AreaIcon } from '../ui/AreaIcon';
import { Button } from '../ui/Button';
import { Callout } from '../ui/Callout';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { EvidenceTag } from '../ui/EvidenceTag';
import { ICON_MUC } from '../ui/icon-muc';

function EvidenceList({ items }: { items: readonly EvidenceOut[] }) {
  const { lang, tr } = useI18n();
  return (
    <section aria-labelledby="muc-bang-chung" className="mt-10">
      <h2 id="muc-bang-chung">{tr('cau.bangChung')}</h2>
      <ul className="mt-3 space-y-2">
        {items.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-be-mat-2 px-3 py-2 text-sm">
            <EvidenceTag loai={e.loai}>
              {e.id} · {EV_LABEL[lang][e.loai]}
            </EvidenceTag>
            {e.url && (
              <a className="lien-ket break-all" href={e.url} target="_blank" rel="noopener noreferrer">
                {e.url}
              </a>
            )}
            {e.repro && <code className="font-mono text-xs">content/{e.repro}</code>}
            {e.ghiChu && <span className="text-chu-phu">{e.ghiChu}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Route #/cau/:id. App đặt key = id nên đổi câu là trạng thái ẩn/hiện được làm mới. */
export function QuestionPage({ id }: { id: string }) {
  const { questions, questionById, areaById } = useContent();
  const { tienDo, homNay, chamCau } = useProgress();
  const { lang, tr } = useI18n();
  const [revealed, setRevealed] = useState(false);
  const [ketQua, setKetQua] = useState<TheOn | null>(null);
  const daCham = useRef(false);
  const q = questionById.get(id);

  const reveal = useCallback(() => setRevealed(true), []);
  const grade = useCallback(
    (diem: Diem) => {
      if (!q || daCham.current) return;
      daCham.current = true;
      void chamCau(q.id, diem, q.maBam).then(setKetQua);
    },
    [q, chamCau],
  );
  useStudyKeys({
    revealed,
    onReveal: reveal,
    onGrade: grade,
    enabled: q !== undefined && ketQua === null,
  });

  // Nút "Hiện đáp án" biến mất khi hiện đáp án, nên chuyển focus sang mục đầu tiên vừa hiện.
  const dauMucMoi = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (revealed) dauMucMoi.current?.focus();
  }, [revealed]);
  // Nút chấm biến mất sau khi chấm, nên chuyển focus sang vùng kết quả.
  const vungKetQua = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (ketQua) vungKetQua.current?.focus();
  }, [ketQua]);

  if (!q) {
    return (
      <section className="space-y-4">
        <h1>{tr('cau.khongThay')}</h1>
        <p>
          <a className="lien-ket" href={toHash({ name: 'hom-nay' })}>
            {tr('chung.veHomNay')}
          </a>
        </p>
      </section>
    );
  }

  const the = tienDo[q.id];
  const daCapNhat = the?.maBamDaOn !== undefined && the.maBamDaOn !== q.maBam;
  const nd = q[lang];
  const area = areaById.get(q.mang);
  const sections = nd.sections.filter((s) => revealed || laDeBai(s.key));
  const keyMucMoi = sections.find((s) => !laDeBai(s.key))?.key;
  const tiepTheo = ketQua
    ? hangDoiOn(
        questions.map((x) => x.id),
        tienDo,
        homNay,
      ).find((x) => x !== q.id)
    : undefined;
  const lienQuan = q.lienQuan.flatMap((rid) => {
    const r = questionById.get(rid);
    return r ? [r] : [];
  });

  return (
    <Card as="article" className="px-4 py-6 md:px-8 md:py-8">
      <header className="space-y-3">
        <p className="flex flex-wrap items-center gap-2">
          {area && (
            <Chip mau={area.nhom}>
              <AreaIcon mang={area.id} className="size-3.5" />
              {area[lang]}
            </Chip>
          )}
          <Chip mau="thuong-hieu">{tr(`tang.${q.tang}` as const)}</Chip>
          {q.tags.map((tag) => (
            <Chip key={tag} mau="xam">
              #{tag}
            </Chip>
          ))}
          {daCapNhat && <Chip mau="chua">{tr('cau.daCapNhat')}</Chip>}
        </p>
        <h1 className="text-2xl leading-tight font-extrabold md:text-3xl" dangerouslySetInnerHTML={{ __html: nd.tieuDe }} />
        {the && <p className="text-sm text-chu-phu">{tr('cau.daOn', { n: the.soLanOn, han: the.hanOn })}</p>}
      </header>

      {sections.map((s) => {
        const Icon = ICON_MUC[s.key];
        const noiDung = (
          <>
            <div className="mb-3 flex items-center gap-2">
              <Icon aria-hidden="true" className="size-5 shrink-0 text-thuong-hieu" />
              <h2
                id={`muc-${s.key}`}
                ref={s.key === keyMucMoi ? dauMucMoi : undefined}
                tabIndex={s.key === keyMucMoi ? -1 : undefined}
                dangerouslySetInnerHTML={{ __html: s.tieuDe }}
              />
            </div>
            <RichHtml html={s.html} evidence={q.bangChung} />
          </>
        );
        return s.key === 'bay' || s.key === 'tra-loi-mau' ? (
          <Callout key={s.key} as="section" bienThe={s.key} aria-labelledby={`muc-${s.key}`} className="mt-8">
            {noiDung}
          </Callout>
        ) : (
          <section key={s.key} aria-labelledby={`muc-${s.key}`} className="mt-8">
            {noiDung}
          </section>
        );
      })}

      {!revealed && (
        <p className="mt-8">
          <Button bienThe="primary" co="lg" aria-keyshortcuts="Space" onClick={reveal}>
            <Eye aria-hidden="true" className="size-5" />
            {tr('cau.hienDapAn')}
          </Button>
        </p>
      )}
      {revealed && ketQua === null && <GradeButtons onGrade={grade} cu={the} sticky />}
      <p role="status" ref={vungKetQua} tabIndex={-1} className="mt-4 font-semibold">
        {ketQua && (
          <>
            {tr('cau.onLaiVao', { han: ketQua.hanOn })}
            {tiepTheo && (
              <>
                {' · '}
                <a className="lien-ket inline-flex items-center gap-1" href={toHash({ name: 'cau', id: tiepTheo })}>
                  {tr('cau.tiepTheo')}
                  <ChevronRight aria-hidden="true" className="size-4" />
                </a>
              </>
            )}
          </>
        )}
      </p>
      <p className="mt-2 text-sm text-chu-phu">{tr('cau.phimTat')}</p>

      {revealed && <EvidenceList items={q.bangChung} />}
      {lienQuan.length > 0 && (
        <nav aria-labelledby="muc-lien-quan" className="mt-10">
          <h2 id="muc-lien-quan">{tr('cau.lienQuan')}</h2>
          <ul className="mt-3 space-y-2">
            {lienQuan.map((r) => (
              <li key={r.id}>
                <a
                  href={toHash({ name: 'cau', id: r.id })}
                  className="flex items-center gap-2 rounded-xl border border-vien/40 px-3 py-2 font-semibold text-chu hover:bg-be-mat-2"
                >
                  <AreaIcon mang={r.mang} className="size-4 shrink-0 text-thuong-hieu" />
                  <span dangerouslySetInnerHTML={{ __html: r[lang].tieuDe }} />
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </Card>
  );
}
```

Những điểm test cũ dựa vào và vẫn giữ: tiêu đề `h2` có `id="muc-<key>"`, có `tabIndex={-1}` ở mục đầu tiên vừa hiện, `textContent` của `h2` chỉ là tên mục (icon nằm ngoài `h2`); chỉ có một `role="status"`; nút `Hiện đáp án` có `aria-keyshortcuts="Space"`; tên nút chấm là `Chưa`/`Tạm`/`Chắc`.

- [ ] **Step 9: Chạy test, phải PASS**

```bash
npx vitest run app/src/components/GradeButtons.test.tsx app/src/pages/QuestionPage.test.tsx app/src/pages/GlossaryPage.test.tsx
npm test
npm run typecheck
```

Expected: tất cả PASS (thêm 3 + 2 test).

- [ ] **Step 10: Chạy E2E**

Run: `npm run test:e2e -- app/e2e/giao-dien.spec.ts app/e2e/study.spec.ts app/e2e/a11y.spec.ts app/e2e/backup.spec.ts`
Expected: PASS, gồm test thanh chấm dính đáy.

- [ ] **Step 11: Commit**

```bash
git add app/src/components/GradeButtons.tsx app/src/components/GradeButtons.test.tsx app/src/pages/QuestionPage.tsx app/src/pages/QuestionPage.test.tsx app/src/pages/GlossaryPage.tsx app/src/lib/i18n.ts app/e2e/giao-dien.spec.ts
git commit -m "$(cat <<'EOF'
D1: trang câu hỏi (thẻ lớn, chip, icon mục, Callout) và thanh chấm dính đáy hiện khoảng ôn lại

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 9: Trang Hôm nay và `demHomNay`

Spec mục 6.3 (Hôm nay) và 7.4.

**Files:**
- Modify: `app/src/lib/status.ts`, `app/src/lib/i18n.ts`, `app/src/pages/TodayPage.tsx`
- Test: `app/src/lib/status.test.ts` (thêm test), `app/src/pages/TodayPage.test.tsx` (thêm test)

- [ ] **Step 1: Thêm test `demHomNay` vào `app/src/lib/status.test.ts`**

Đổi dòng import thứ ba thành:

```ts
import { chuaHoc, demHomNay, denHan, hangDoiOn, tienDoTheoMang, trangThai } from './status';
```

Thêm vào cuối file:

```ts
describe('demHomNay', () => {
  it('chưa có tiến độ là câu mới; có tiến độ và đã đến hạn là câu ôn lại; chưa tới hạn không tính', () => {
    const qs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
    const kho = { b: the('2026-11-26'), c: the('2026-11-20'), d: the('2026-12-01'), 'da-xoa': the('2026-11-01') };
    expect(demHomNay(qs, kho, HOM_NAY)).toEqual({ moi: 1, onLai: 2 });
  });

  it('không có câu nào', () => {
    expect(demHomNay([], {}, HOM_NAY)).toEqual({ moi: 0, onLai: 0 });
  });
});
```

- [ ] **Step 2: Thêm test vào cuối khối `describe('TodayPage', …)` trong `app/src/pages/TodayPage.test.tsx`**

```tsx
  it('thẻ hero tách số câu mới và câu ôn lại; có ô gamification rỗng', async () => {
    const store = createMemoryStore({ tienDo: { 'fx-02': the('2026-11-20'), 'fx-01': the('2026-12-01') } });
    const { container } = renderWithApp(<TodayPage />, { store });
    expect(await screen.findByText('1 câu mới · 1 câu ôn lại')).toBeInTheDocument();
    expect(screen.getByText('1 câu đến hạn')).toBeInTheDocument();
    expect(container.querySelector('[data-slot="gamification"]')).toBeEmptyDOMElement();
  });

  it('thẻ tiến độ của mảng có viền màu nhóm và icon trang trí', async () => {
    renderWithApp(<TodayPage />);
    const o = (await screen.findByRole('link', { name: 'Backend cho frontend dev' })).closest('li')!;
    expect(o).toHaveClass('border-l-nhom-ngoai');
    expect(o.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
```

- [ ] **Step 3: Chạy test, phải FAIL**

Run: `npx vitest run app/src/lib/status.test.ts app/src/pages/TodayPage.test.tsx`
Expected: FAIL. `status.test.ts`: `demHomNay is not a function` (TypeError). `TodayPage.test.tsx`: `Unable to find an element with the text: 1 câu mới · 1 câu ôn lại`; thẻ mảng chưa có class `border-l-nhom-ngoai`.

- [ ] **Step 4: Thêm `demHomNay` vào cuối `app/src/lib/status.ts`**

```ts
/**
 * Spec D1 mục 7.4: số câu mới (chưa có tiến độ) và số câu ôn lại (có tiến độ, đã đến hạn) của hôm nay.
 * Chỉ xét câu đang có trong nội dung.
 */
export function demHomNay(
  questions: readonly { id: string }[],
  kho: Record<string, TheOn>,
  homNay: string,
): { moi: number; onLai: number } {
  const ids = questions.map((q) => q.id);
  return { moi: chuaHoc(ids, kho).length, onLai: denHan(ids, kho, homNay).length };
}
```

- [ ] **Step 5: Thêm khóa i18n trong `app/src/lib/i18n.ts`**

Trong `vi`, ngay sau `'homNay.hocMoi': 'Học câu mới',` thêm:

```ts
  'homNay.moiOnLai': '{moi} câu mới · {onLai} câu ôn lại',
```

Trong `en`, ngay sau `'homNay.hocMoi': 'Study a new question',` thêm:

```ts
  'homNay.moiOnLai': '{moi} new · {onLai} to review',
```

- [ ] **Step 6: Viết lại `app/src/pages/TodayPage.tsx`**

```tsx
import { Play } from 'lucide-react';
import { toHash } from '../lib/router';
import { chuaHoc, demHomNay, denHan, tienDoTheoMang } from '../lib/status';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { AreaIcon } from '../ui/AreaIcon';
import { ButtonLink } from '../ui/Button';
import { Card } from '../ui/Card';
import { cn } from '../ui/cn';
import { LOP_NHOM } from '../ui/mang-giao-dien';
import { ProgressBar } from '../ui/ProgressBar';

/** Route #/: thẻ hero (đến hạn, mới · ôn lại, Bắt đầu ôn), ô cho D2, lưới tiến độ theo mảng. */
export function TodayPage() {
  const { areas, areaById, questions } = useContent();
  const { tienDo, homNay } = useProgress();
  const { lang, tr } = useI18n();
  const ids = questions.map((q) => q.id);
  const due = denHan(ids, tienDo, homNay);
  const moi = chuaHoc(ids, tienDo);
  const dem = demHomNay(questions, tienDo, homNay);
  const rows = tienDoTheoMang(areas, questions, tienDo, homNay);

  return (
    <section className="space-y-6">
      <h1>{tr('homNay.tieuDe')}</h1>
      {questions.length === 0 ? (
        <p>{tr('homNay.rong')}</p>
      ) : (
        <div className="rounded-2xl bg-linear-to-br from-thuong-hieu to-nhom-ai-dam p-6 text-tren-thuong-hieu shadow-noi md:p-8">
          <p className="text-3xl font-extrabold md:text-4xl">{tr('homNay.denHan', { n: due.length })}</p>
          <p className="mt-1 font-semibold">{tr('homNay.moiOnLai', { moi: dem.moi, onLai: dem.onLai })}</p>
          {due.length > 0 ? (
            <p className="mt-5">
              <ButtonLink bienThe="tren-mau" co="lg" href={toHash({ name: 'cau', id: due[0] })}>
                <Play aria-hidden="true" className="size-5" />
                {tr('homNay.batDau')}
              </ButtonLink>
            </p>
          ) : (
            <p className="mt-5">{tr('homNay.xong')}</p>
          )}
          {moi.length > 0 && (
            <p className="mt-3 text-sm">
              {tr('homNay.cauMoi', { n: moi.length })}
              {' · '}
              <a
                className="font-bold text-tren-thuong-hieu underline underline-offset-2"
                href={toHash({ name: 'cau', id: moi[0] })}
              >
                {tr('homNay.hocMoi')}
              </a>
            </p>
          )}
        </div>
      )}

      {/* D2 (game hóa) gắn nội dung vào đây. Rỗng thì không chiếm chỗ. */}
      <div data-slot="gamification" className="empty:hidden" />

      {questions.length > 0 && (
        <>
          <h2>{tr('homNay.trongMang')}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {rows.map((r) => {
              const a = areaById.get(r.mang)!;
              const ten = a[lang];
              return (
                <Card as="li" key={r.mang} nhom={a.nhom} className="p-4">
                  <div className="flex items-center gap-3">
                    <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', LOP_NHOM[a.nhom].chip)}>
                      <AreaIcon mang={a.id} className="size-5" />
                    </span>
                    <a
                      className="min-w-0 flex-1 font-bold text-chu hover:text-thuong-hieu"
                      href={toHash({ name: 'mang', mang: r.mang })}
                    >
                      {ten}
                    </a>
                  </div>
                  <ProgressBar className="mt-3" value={r.daHoc} max={r.tong} nhom={a.nhom} label={ten} />
                  <p className="mt-1 text-sm text-chu-phu">{tr('mang.daHoc', { a: r.daHoc, b: r.tong })}</p>
                </Card>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
```

Tương phản của thẻ hero: chữ `tren-thuong-hieu` trên hai đầu gradient `thuong-hieu` (7.10 sáng / 6.86 tối) và `nhom-ai-dam` (7.88 / 13.51), đều nằm trong `tokens.test.ts`. Nút "Bắt đầu ôn" là `thuong-hieu` trên `be-mat` (7.10 / 6.15).

- [ ] **Step 7: Chạy test, phải PASS**

```bash
npx vitest run app/src/lib/status.test.ts app/src/pages/TodayPage.test.tsx
npm test
npm run typecheck
```

Expected: tất cả PASS (thêm 2 + 2 test; 4 test cũ của TodayPage giữ nguyên và vẫn PASS).

- [ ] **Step 8: Commit**

```bash
git add app/src/lib/status.ts app/src/lib/status.test.ts app/src/lib/i18n.ts app/src/pages/TodayPage.tsx app/src/pages/TodayPage.test.tsx
git commit -m "$(cat <<'EOF'
D1: trang Hôm nay (thẻ hero, lưới tiến độ theo mảng, ô gamification) và demHomNay

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 10: Trang Mảng (PillGroup) và trang Tìm kiếm (Switch, `<mark>`)

Spec mục 6.3 (Mảng, Tìm kiếm) và 7.1.

**Files:**
- Create: `app/src/lib/danh-dau.ts`
- Modify: `app/src/pages/AreaPage.tsx`, `app/src/pages/SearchPage.tsx`, `app/src/lib/i18n.ts`
- Test: `app/src/lib/danh-dau.test.ts` (mới), `app/src/pages/AreaPage.test.tsx` (sửa một dòng, thêm test), `app/src/pages/SearchPage.test.tsx` (thêm test)

- [ ] **Step 1: Viết test, `app/src/lib/danh-dau.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { danhDau, tuKhoa } from './danh-dau';

describe('tuKhoa', () => {
  it('bỏ dấu, chữ thường, bỏ từ 1 ký tự, không trùng', () => {
    expect(tuKhoa('  Hủy  a giữa HỦY ')).toEqual(['huy', 'giua']);
  });
});

describe('danhDau', () => {
  it('không phân biệt dấu và hoa thường, giữ nguyên chữ gốc', () => {
    expect(danhDau('Hủy giữa chừng luồng chat', 'huy GIUA')).toBe('<mark>Hủy</mark> <mark>giữa</mark> chừng luồng chat');
  });

  it('khớp tiền tố, khớp nhiều lần', () => {
    expect(danhDau('Kafka và kafka', 'kaf')).toBe('<mark>Kaf</mark>ka và <mark>kaf</mark>ka');
  });

  it('đ khớp d', () => {
    expect(danhDau('Đơn giản', 'don')).toBe('<mark>Đơn</mark> giản');
  });

  it('giữ thẻ có sẵn, chỉ tô trong text node', () => {
    expect(danhDau('Dùng <code>useMemo</code> sai', 'usememo')).toBe('Dùng <code><mark>useMemo</mark></code> sai');
  });

  it('gộp các đoạn chồng nhau', () => {
    expect(danhDau('debounce', 'deb bounce')).toBe('<mark>debounce</mark>');
  });

  it('ký tự đặc biệt vẫn được escape', () => {
    expect(danhDau('a &lt; b kafka', 'kafka')).toBe('a &lt; b <mark>kafka</mark>');
  });

  it('từ khóa rỗng hoặc chỉ 1 ký tự thì không đổi', () => {
    expect(danhDau('Kafka', '')).toBe('Kafka');
    expect(danhDau('Kafka', 'k')).toBe('Kafka');
  });
});
```

- [ ] **Step 2: Sửa và thêm test trong `app/src/pages/AreaPage.test.tsx`**

Đổi dòng import đầu file thành:

```ts
import { screen, waitFor, within } from '@testing-library/react';
```

Trong test `'đổi bộ lọc thì cập nhật URL'` (spec mục 7.1), thay dòng:

```ts
    await user.selectOptions(await screen.findByLabelText('Tầng'), 'sau');
```

bằng:

```ts
    await user.click(await screen.findByRole('radio', { name: 'Sâu' }));
```

Thêm vào cuối khối `describe('AreaPage', …)`:

```tsx
  it('bộ lọc tầng và trạng thái là nhóm radio, lựa chọn theo route; mỗi câu là thẻ có chip', async () => {
    renderWithApp(<AreaPage route={{ name: 'mang', mang: 'hieu-nang', trangThai: 'chua-hoc' }} />);
    const tang = await screen.findByRole('group', { name: 'Tầng' });
    const tt = screen.getByRole('group', { name: 'Trạng thái' });
    expect(within(tang).getByRole('radio', { name: 'Tất cả' })).toBeChecked();
    expect(within(tt).getByRole('radio', { name: 'Chưa học' })).toBeChecked();
    const the = screen.getByRole('link', { name: 'Gõ vào ô tìm kiếm thấy khựng' }).closest('li')!;
    expect(the).toHaveClass('border-l-nhom-loi');
    expect(within(the).getByText('Chưa học')).toHaveClass('bg-bc-chua-kiem-nhat');
  });

  it('bỏ lọc bằng "Tất cả" thì URL không còn tham số đó', async () => {
    window.location.hash = '#/mang/hieu-nang?trangThai=chua-hoc';
    const { user } = renderWithApp(<AreaPage route={{ name: 'mang', mang: 'hieu-nang', trangThai: 'chua-hoc' }} />);
    const tt = await screen.findByRole('group', { name: 'Trạng thái' });
    await user.click(within(tt).getByRole('radio', { name: 'Tất cả' }));
    await waitFor(() => expect(window.location.hash).toBe('#/mang/hieu-nang'));
  });
```

- [ ] **Step 3: Thêm test vào cuối khối `describe('SearchPage', …)` trong `app/src/pages/SearchPage.test.tsx`**

```tsx
  it('tô từ khớp bằng <mark>; mỗi kết quả là thẻ có chip mảng, tầng, trạng thái', async () => {
    window.location.hash = '#/tim?q=kafka';
    renderWithApp(<Routed />);
    const link = await screen.findByRole('link', { name: 'Khi nào cần Kafka thay vì một hàng đợi đơn giản' });
    expect(link.querySelector('mark')).toHaveTextContent('Kafka');
    const the = link.closest('li')!;
    expect(the).toHaveClass('border-l-nhom-ngoai');
    expect(the).toHaveTextContent('Backend cho frontend dev');
    expect(the).toHaveTextContent('Khái niệm');
    expect(the).toHaveTextContent('Chưa học');
  });

  it('công tắc "Tìm cả trong đáp án" có ghi chú về việc lộ đáp án', async () => {
    window.location.hash = '#/tim';
    renderWithApp(<Routed />);
    expect(await screen.findByRole('checkbox', { name: 'Tìm cả trong đáp án' })).toHaveAccessibleDescription(
      'Có thể lộ đáp án của những câu bạn chưa ôn.',
    );
  });
```

- [ ] **Step 4: Chạy test, phải FAIL**

Run: `npx vitest run app/src/lib/danh-dau.test.ts app/src/pages/AreaPage.test.tsx app/src/pages/SearchPage.test.tsx`
Expected: FAIL. `danh-dau.test.ts`: `Failed to resolve import "./danh-dau"`. `AreaPage.test.tsx`: `Unable to find an accessible element with the role "radio" and name "Sâu"` và hai test mới fail. `SearchPage.test.tsx`: hai test mới fail (`link.querySelector('mark')` là `null`; checkbox chưa có mô tả).

- [ ] **Step 5: Viết `app/src/lib/danh-dau.ts`**

```ts
import { boDau } from '../../../shared/normalize';

/** Từ khóa để tô: bỏ dấu, chữ thường, từ 2 ký tự trở lên, không trùng. */
export function tuKhoa(q: string): string[] {
  return [
    ...new Set(
      boDau(q)
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 2),
    ),
  ];
}

/** Chuỗi đã chuẩn hóa (bỏ dấu, chữ thường) kèm vị trí ký tự gốc của từng ký tự chuẩn hóa. */
function chuanHoa(s: string): { chuan: string; goc: number[] } {
  let chuan = '';
  const goc: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = boDau(s[i]).toLowerCase();
    for (let j = 0; j < c.length; j++) {
      chuan += c[j];
      goc.push(i);
    }
  }
  return { chuan, goc };
}

/**
 * Bọc các đoạn khớp từ khóa trong <mark>, không phân biệt dấu và hoa thường (spec D1 mục 6.3).
 * Chỉ đụng tới text node nên thẻ có sẵn trong HTML (ví dụ <code>) được giữ nguyên.
 */
export function danhDau(html: string, q: string): string {
  const tus = tuKhoa(q);
  if (tus.length === 0) return html;
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);

  for (const node of nodes) {
    const s = node.data;
    const { chuan, goc } = chuanHoa(s);
    const khoang: [number, number][] = [];
    for (const t of tus) {
      for (let i = chuan.indexOf(t); i !== -1; i = chuan.indexOf(t, i + 1)) {
        khoang.push([goc[i], goc[i + t.length - 1] + 1]);
      }
    }
    if (khoang.length === 0) continue;
    khoang.sort((a, b) => a[0] - b[0]);
    const gop: [number, number][] = [];
    for (const [a, b] of khoang) {
      const cuoi = gop[gop.length - 1];
      if (cuoi && a <= cuoi[1]) cuoi[1] = Math.max(cuoi[1], b);
      else gop.push([a, b]);
    }
    const frag = document.createDocumentFragment();
    let viTri = 0;
    for (const [a, b] of gop) {
      if (a > viTri) frag.append(s.slice(viTri, a));
      const mark = document.createElement('mark');
      mark.textContent = s.slice(a, b);
      frag.append(mark);
      viTri = b;
    }
    if (viTri < s.length) frag.append(s.slice(viTri));
    node.replaceWith(frag);
  }
  return tpl.innerHTML;
}
```

- [ ] **Step 6: Thêm khóa i18n trong `app/src/lib/i18n.ts`**

Trong `vi`, ngay sau `'tim.dapAn': 'Tìm cả trong đáp án',` thêm:

```ts
  'tim.dapAnGhiChu': 'Có thể lộ đáp án của những câu bạn chưa ôn.',
```

Trong `en`, ngay sau `'tim.dapAn': 'Also search the answers',` thêm:

```ts
  'tim.dapAnGhiChu': 'May reveal answers to questions you have not reviewed yet.',
```

- [ ] **Step 7: Viết lại `app/src/pages/AreaPage.tsx`**

```tsx
import type { Tang } from '../../../shared/content-types';
import { navigate, toHash, type Route } from '../lib/router';
import { TANG_LIST, TRANG_THAI_LIST, trangThai, type TrangThai } from '../lib/status';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { AreaIcon } from '../ui/AreaIcon';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { cn } from '../ui/cn';
import { LOP_NHOM, MAU_TRANG_THAI } from '../ui/mang-giao-dien';
import { PillGroup } from '../ui/PillGroup';

/** Route #/mang/:mang?tang=&trangThai= — danh sách câu của một mảng, bộ lọc nằm trên URL. */
export function AreaPage({ route }: { route: Extract<Route, { name: 'mang' }> }) {
  const { areaById, questions } = useContent();
  const { tienDo, homNay } = useProgress();
  const { lang, tr } = useI18n();
  const area = areaById.get(route.mang);

  if (!area) {
    return (
      <section className="space-y-4">
        <h1>{tr('mang.khongThay')}</h1>
        <p>
          <a className="lien-ket" href={toHash({ name: 'hom-nay' })}>
            {tr('chung.veHomNay')}
          </a>
        </p>
      </section>
    );
  }

  const list = questions
    .filter((q) => q.mang === area.id)
    .map((q) => ({ q, st: trangThai(tienDo[q.id], homNay) }))
    .filter(({ q, st }) => (!route.tang || q.tang === route.tang) && (!route.trangThai || st === route.trangThai));

  const setFilter = (patch: { tang?: Tang; trangThai?: TrangThai }) =>
    navigate({ ...route, ...patch }, { replace: true });

  return (
    <section className="space-y-5">
      <h1 className="flex items-center gap-3">
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', LOP_NHOM[area.nhom].chip)}>
          <AreaIcon mang={area.id} className="size-6" />
        </span>
        {area[lang]}
      </h1>
      <Card className="flex flex-wrap gap-x-8 gap-y-4 p-4">
        <PillGroup<Tang | ''>
          legend={tr('mang.locTang')}
          name="loc-tang"
          value={route.tang ?? ''}
          onChange={(v) => setFilter({ tang: v || undefined })}
          options={[
            { value: '', label: tr('mang.tatCa') },
            ...TANG_LIST.map((x) => ({ value: x, label: tr(`tang.${x}` as const) })),
          ]}
        />
        <PillGroup<TrangThai | ''>
          legend={tr('mang.locTrangThai')}
          name="loc-trang-thai"
          value={route.trangThai ?? ''}
          onChange={(v) => setFilter({ trangThai: v || undefined })}
          options={[
            { value: '', label: tr('mang.tatCa') },
            ...TRANG_THAI_LIST.map((x) => ({ value: x, label: tr(`trangThai.${x}` as const) })),
          ]}
        />
      </Card>

      {list.length === 0 ? (
        <p>{tr('mang.khongCoCau')}</p>
      ) : (
        <ul className="space-y-2">
          {list.map(({ q, st }) => (
            <Card as="li" key={q.id} nhom={area.nhom} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <a
                className="min-w-0 flex-1 font-semibold text-chu hover:text-thuong-hieu"
                href={toHash({ name: 'cau', id: q.id })}
                dangerouslySetInnerHTML={{ __html: q[lang].tieuDe }}
              />
              <Chip mau="thuong-hieu">{tr(`tang.${q.tang}` as const)}</Chip>
              <Chip mau={MAU_TRANG_THAI[st]}>{tr(`trangThai.${st}` as const)}</Chip>
            </Card>
          ))}
        </ul>
      )}
    </section>
  );
}
```

`h1` có icon `aria-hidden` nên tên vẫn là tên mảng (`'Hiệu năng'`), và `document.title` (App đọc từ dữ liệu, không từ DOM) không đổi.

- [ ] **Step 8: Viết lại `app/src/pages/SearchPage.tsx`**

```tsx
import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { danhDau } from '../lib/danh-dau';
import { navigate, toHash } from '../lib/router';
import { trangThai } from '../lib/status';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { AreaIcon } from '../ui/AreaIcon';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { MAU_TRANG_THAI } from '../ui/mang-giao-dien';
import { Switch } from '../ui/Switch';

/** Route #/tim?q=&dapAn=1 (spec 6.1). */
export function SearchPage({ q, dapAn }: { q: string; dapAn: boolean }) {
  const { search, questionById, areaById } = useContent();
  const { tienDo, homNay } = useProgress();
  const { lang, tr } = useI18n();
  const [text, setText] = useState(q);
  // URL đổi từ nơi khác (ô tìm ở thanh trên, nút Back) → đồng bộ ô nhập
  useEffect(() => setText(q), [q]);

  const hits = useMemo(
    () =>
      search(text, dapAn).flatMap((h) => {
        const x = questionById.get(h.id);
        return x ? [x] : [];
      }),
    [search, text, dapAn, questionById],
  );
  const go = (next: { q: string; dapAn: boolean }) => navigate({ name: 'tim', ...next }, { replace: true });

  return (
    <section className="space-y-5">
      <h1>{tr('tim.tieuDe')}</h1>
      <form role="search" aria-label={tr('tim.nhan')} onSubmit={(e) => e.preventDefault()} className="space-y-4">
        <div>
          <label htmlFor="tim-q" className="mb-1.5 block font-semibold">
            {tr('tim.nhan')}
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-chu-phu"
            />
            <input
              id="tim-q"
              type="search"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                go({ q: e.target.value, dapAn });
              }}
              className="w-full rounded-2xl border-2 border-vien bg-be-mat py-3 pr-4 pl-12 text-lg text-chu shadow-the focus-visible:border-thuong-hieu"
            />
          </div>
        </div>
        <Switch
          label={tr('tim.dapAn')}
          moTa={tr('tim.dapAnGhiChu')}
          checked={dapAn}
          onChange={(v) => go({ q: text, dapAn: v })}
        />
      </form>

      {!text.trim() ? (
        <p className="text-chu-phu">{tr('tim.goiY')}</p>
      ) : hits.length === 0 ? (
        <p role="status">{tr('tim.khongCo')}</p>
      ) : (
        <>
          <p role="status" className="font-semibold">
            {tr('tim.ketQua', { n: hits.length })}
          </p>
          <ul className="space-y-3">
            {hits.map((x) => {
              const a = areaById.get(x.mang);
              const st = trangThai(tienDo[x.id], homNay);
              return (
                <Card as="li" key={x.id} nhom={a?.nhom} className="space-y-2 px-4 py-3">
                  <a
                    className="block font-semibold text-chu hover:text-thuong-hieu"
                    href={toHash({ name: 'cau', id: x.id })}
                    dangerouslySetInnerHTML={{ __html: danhDau(x[lang].tieuDe, text) }}
                  />
                  <div className="flex flex-wrap gap-2">
                    {a && (
                      <Chip mau={a.nhom}>
                        <AreaIcon mang={a.id} className="size-3.5" />
                        {a[lang]}
                      </Chip>
                    )}
                    <Chip mau="thuong-hieu">{tr(`tang.${x.tang}` as const)}</Chip>
                    <Chip mau={MAU_TRANG_THAI[st]}>{tr(`trangThai.${st}` as const)}</Chip>
                  </div>
                </Card>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
```

E2E `search.spec.ts` lấy `getByRole('main').getByRole('listitem').first().getByRole('link')` và so `toHaveText('Hủy giữa chừng luồng chat AI đang stream')`: `<mark>` không đổi chữ, mỗi kết quả vẫn là một `<li>` chứa đúng một liên kết.

- [ ] **Step 9: Chạy test, phải PASS**

```bash
npx vitest run app/src/lib/danh-dau.test.ts app/src/pages/AreaPage.test.tsx app/src/pages/SearchPage.test.tsx
npm test
npm run typecheck
```

Expected: tất cả PASS (thêm 8 + 2 + 2 test; test `'đổi bộ lọc thì cập nhật URL'` PASS với radio).

- [ ] **Step 10: Chạy E2E**

Run: `npm run test:e2e -- app/e2e/search.spec.ts app/e2e/a11y.spec.ts`
Expected: PASS.

- [ ] **Step 11: Commit**

```bash
git add app/src/lib/danh-dau.ts app/src/lib/danh-dau.test.ts app/src/lib/i18n.ts app/src/pages/AreaPage.tsx app/src/pages/AreaPage.test.tsx app/src/pages/SearchPage.tsx app/src/pages/SearchPage.test.tsx
git commit -m "$(cat <<'EOF'
D1: trang Mảng (bộ lọc PillGroup, thẻ hàng có chip) và trang Tìm kiếm (Switch, tô <mark>)

Bộ lọc tầng và trạng thái chuyển từ <select> sang PillGroup (spec D1 mục 7.1),
test AreaPage sửa selectOptions → radio.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 11: Trang Từ vựng (flashcard) và trang Cài đặt

Spec mục 6.3 (Từ vựng, Cài đặt).

**Files:**
- Modify: `app/src/pages/GlossaryPage.tsx`, `app/src/pages/SettingsPage.tsx`, `app/src/lib/i18n.ts`
- Test: `app/src/pages/GlossaryPage.test.tsx` (thêm test), `app/src/pages/SettingsPage.test.tsx` (thêm test)

- [ ] **Step 1: Thêm test vào cuối khối `describe('GlossaryPage', …)` trong `app/src/pages/GlossaryPage.test.tsx`**

```tsx
  it('flashcard: hiện "Thẻ i / n"; sau khi lật, nút chấm có khoảng ôn lại', async () => {
    const { user } = renderWithApp(<GlossaryPage flashcard />);
    expect(await screen.findByText('Thẻ 1 / 2')).toBeInTheDocument();
    await user.keyboard(' ');
    expect(screen.getByRole('button', { name: 'Chắc' })).toHaveAccessibleDescription('sau 7 ngày');
  });

  it('hai chế độ là liên kết dạng viên thuốc, giữ aria-current', async () => {
    renderWithApp(<GlossaryPage flashcard />);
    const nav = await screen.findByRole('navigation', { name: 'Chế độ xem từ vựng' });
    expect(nav).toContainElement(screen.getByRole('link', { name: 'Flashcard' }));
    expect(screen.getByRole('link', { name: 'Flashcard' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Danh sách' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Flashcard' })).toHaveClass('rounded-full');
  });
```

- [ ] **Step 2: Thêm test vào cuối khối `describe('SettingsPage', …)` trong `app/src/pages/SettingsPage.test.tsx`**

```tsx
  it('ngôn ngữ, giao diện, chế độ nhập là nhóm radio dạng viên thuốc; phím tắt là công tắc', async () => {
    renderWithApp(<SettingsPage />);
    expect(await screen.findByRole('group', { name: 'Ngôn ngữ' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Giao diện' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Khi nhập' })).toBeInTheDocument();
    expect(screen.getByText('English')).toHaveAttribute('lang', 'en');
    expect(screen.getByText('English')).toHaveClass('rounded-full');
    expect(screen.getByRole('checkbox', { name: 'Phím tắt một phím (Space, 1/2/3)' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Xuất file sao lưu' }).querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });
```

- [ ] **Step 3: Chạy test, phải FAIL**

Run: `npx vitest run app/src/pages/GlossaryPage.test.tsx app/src/pages/SettingsPage.test.tsx`
Expected: FAIL ở 3 test mới (`Unable to find an element with the text: Thẻ 1 / 2`; liên kết chưa có class `rounded-full`; nhãn `English` chưa có class `rounded-full`). Test cũ vẫn PASS.

- [ ] **Step 4: Thêm khóa i18n trong `app/src/lib/i18n.ts`**

Trong `vi`, ngay sau `'tuVung.conLai': 'Còn {n} thẻ',` thêm:

```ts
  'tuVung.theThu': 'Thẻ {i} / {n}',
```

Trong `en`, ngay sau `'tuVung.conLai': '{n} cards left',` thêm:

```ts
  'tuVung.theThu': 'Card {i} / {n}',
```

- [ ] **Step 5: Viết lại `app/src/pages/GlossaryPage.tsx`**

```tsx
import { Eye } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GradeButtons } from '../components/GradeButtons';
import { toHash } from '../lib/router';
import { hangDoiOn } from '../lib/status';
import type { Diem } from '../lib/types';
import { useStudyKeys } from '../lib/use-study-keys';
import { useContent } from '../state/content';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ProgressBar } from '../ui/ProgressBar';

/** Liên kết chế độ dạng viên thuốc. Không đổi nền khi hover để chữ trắng của tab đang chọn luôn đủ tương phản. */
const LOP_TAB =
  'rounded-full border border-vien bg-be-mat px-4 py-1.5 text-sm font-semibold text-chu hover:underline aria-[current=page]:border-thuong-hieu aria-[current=page]:bg-thuong-hieu aria-[current=page]:text-tren-thuong-hieu';

function TermList() {
  const { glossary, questionById } = useContent();
  const { lang, tr } = useI18n();
  if (glossary.length === 0) return <p>{tr('tuVung.rong')}</p>;
  return (
    <dl className="space-y-3">
      {glossary.map((g) => {
        const dung = g.cauHoi.flatMap((id) => {
          const q = questionById.get(id);
          return q ? [q] : [];
        });
        return (
          <Card key={g.term} className="p-4 md:p-5">
            <dt className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <strong lang="en" className="text-lg font-extrabold">
                {g.term}
              </strong>
              {g.dayDu && (
                <span lang="en" className="text-chu-phu">
                  — {g.dayDu}
                </span>
              )}
              <span className="font-mono text-sm text-chu-phu">{g.phatAm}</span>
            </dt>
            <dd lang="vi" className="mt-2">
              {g.vi}
            </dd>
            <dd lang="en" className="text-chu-phu">
              {g.en}
            </dd>
            {g.viDu && (
              <dd lang="en" className="mt-1 text-sm text-chu-phu italic">
                {g.viDu}
              </dd>
            )}
            {dung.length > 0 && (
              <dd className="mt-2 text-sm">
                {tr('tuVung.dungTrong')}:{' '}
                {dung.map((q, i) => (
                  <span key={q.id}>
                    {i > 0 && ', '}
                    <a
                      className="lien-ket"
                      href={toHash({ name: 'cau', id: q.id })}
                      dangerouslySetInnerHTML={{ __html: q[lang].tieuDe }}
                    />
                  </span>
                ))}
              </dd>
            )}
          </Card>
        );
      })}
    </dl>
  );
}

function Flashcards() {
  const { glossary, termByName } = useContent();
  const { theTuVung, homNay, chamThe } = useProgress();
  const { tr } = useI18n();
  const [hangDoi] = useState(() =>
    hangDoiOn(
      glossary.map((g) => g.term),
      theTuVung,
      homNay,
    ),
  );
  const [viTri, setViTri] = useState(0);
  const [lat, setLat] = useState(false);
  const g = termByName.get(hangDoi[viTri] ?? '');
  const backRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const vuaCham = useRef(false);

  // Lật thẻ: nút Lật biến mất nên chuyển focus sang mặt sau.
  useEffect(() => {
    if (lat) backRef.current?.focus();
  }, [lat]);
  // Chấm xong: focus về nút Lật của thẻ kế, hoặc vùng status khi hết thẻ.
  useEffect(() => {
    if (!vuaCham.current) return;
    vuaCham.current = false;
    (flipRef.current ?? statusRef.current)?.focus();
  }, [viTri]);

  const reveal = useCallback(() => setLat(true), []);
  const grade = useCallback(
    (diem: Diem) => {
      if (!g) return;
      void chamThe(g.term, diem);
      vuaCham.current = true;
      setLat(false);
      setViTri((i) => i + 1);
    },
    [g, chamThe],
  );
  useStudyKeys({
    revealed: lat,
    onReveal: reveal,
    onGrade: grade,
    enabled: g !== undefined,
  });

  if (glossary.length === 0) return <p>{tr('tuVung.rong')}</p>;
  // Vùng status luôn là con đầu tiên của Card ở cả hai nhánh, để React giữ đúng phần tử đó khi hết thẻ.
  const status = (
    <p role="status" ref={statusRef} tabIndex={-1} className="text-sm font-semibold text-chu-phu">
      {g ? tr('tuVung.conLai', { n: hangDoi.length - viTri }) : tr('tuVung.het')}
    </p>
  );
  if (!g) return <Card className="max-w-xl p-6">{status}</Card>;
  return (
    <Card className="max-w-xl p-6 md:p-8">
      {status}
      <p className="mt-1 text-sm text-chu-phu">{tr('tuVung.theThu', { i: viTri + 1, n: hangDoi.length })}</p>
      <ProgressBar className="mt-2" value={viTri} max={hangDoi.length} />
      <p className="my-8 text-center text-4xl font-extrabold" lang="en">
        {g.term}
      </p>
      {lat ? (
        <>
          <div className="space-y-2 text-center" ref={backRef} tabIndex={-1}>
            {g.dayDu && (
              <p lang="en" className="text-lg font-semibold">
                {g.dayDu}
              </p>
            )}
            <p className="font-mono text-chu-phu">{g.phatAm}</p>
            <p lang="vi">{g.vi}</p>
            <p lang="en" className="text-chu-phu">
              {g.en}
            </p>
            {g.viDu && (
              <p lang="en" className="text-sm text-chu-phu italic">
                {g.viDu}
              </p>
            )}
          </div>
          <div className="mt-6">
            <GradeButtons onGrade={grade} cu={theTuVung[g.term]} />
          </div>
        </>
      ) : (
        <p className="text-center">
          <Button bienThe="primary" co="lg" aria-keyshortcuts="Space" onClick={reveal} ref={flipRef}>
            <Eye aria-hidden="true" className="size-5" />
            {tr('tuVung.latThe')}
          </Button>
        </p>
      )}
    </Card>
  );
}

/** Route #/tu-vung (danh sách) và #/tu-vung?the=1 (flashcard). */
export function GlossaryPage({ flashcard }: { flashcard: boolean }) {
  const { tr } = useI18n();
  return (
    <section className="space-y-5">
      <h1>{tr('tuVung.tieuDe')}</h1>
      <nav className="flex gap-2" aria-label={tr('tuVung.cheDo')}>
        <a
          className={LOP_TAB}
          href={toHash({ name: 'tu-vung', flashcard: false })}
          aria-current={flashcard ? undefined : 'page'}
        >
          {tr('tuVung.danhSach')}
        </a>
        <a
          className={LOP_TAB}
          href={toHash({ name: 'tu-vung', flashcard: true })}
          aria-current={flashcard ? 'page' : undefined}
        >
          {tr('tuVung.flashcard')}
        </a>
      </nav>
      {flashcard ? <Flashcards /> : <TermList />}
    </section>
  );
}
```

- [ ] **Step 6: Viết lại `app/src/pages/SettingsPage.tsx`**

Giữ nguyên phần đầu file tới hết hàm `nhap` (import, `NGON_NGU`, `GIAO_DIEN`, `CHE_DO`, `moTaLoi`, các state, `xuat`, `nhap`), chỉ thêm các import sau vào khối import:

```tsx
import { Download, Upload } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { PillGroup } from '../ui/PillGroup';
import { Switch } from '../ui/Switch';
```

Thay toàn bộ khối `return (…)` của `SettingsPage` bằng:

```tsx
  return (
    <section className="space-y-6">
      <h1>{tr('caiDat.tieuDe')}</h1>
      <Card className="space-y-6 p-5 md:p-6">
        <PillGroup<Lang>
          legend={tr('caiDat.ngonNgu')}
          name="ngon-ngu"
          value={caiDat.ngonNgu}
          onChange={(v) => void doiCaiDat({ ngonNgu: v })}
          options={NGON_NGU.map((n) => ({ value: n.value, label: n.label, lang: n.value }))}
        />
        <PillGroup<GiaoDien>
          legend={tr('caiDat.giaoDien')}
          name="giao-dien"
          value={caiDat.giaoDien}
          onChange={(v) => void doiCaiDat({ giaoDien: v })}
          options={GIAO_DIEN.map((g) => ({ value: g, label: tr(`giaoDien.${g}` as const) }))}
        />
        <Switch
          label={tr('caiDat.phimTat')}
          checked={caiDat.phimTat}
          onChange={(v) => void doiCaiDat({ phimTat: v })}
        />
      </Card>

      <Card as="section" aria-labelledby="muc-sao-luu" className="space-y-5 p-5 md:p-6">
        <h2 id="muc-sao-luu">{tr('saoLuu.tieuDe')}</h2>
        <p>
          <Button onClick={xuat}>
            <Download aria-hidden="true" className="size-4" />
            {tr('saoLuu.xuat')}
          </Button>
        </p>
        <form onSubmit={(e) => void nhap(e)} className="space-y-5">
          <p>
            <label className="flex flex-col gap-1.5 font-semibold">
              {tr('saoLuu.chonFile')}
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setThongBao(null);
                }}
                className="max-w-full text-sm font-normal text-chu-phu file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-vien file:bg-be-mat file:px-3 file:py-1.5 file:font-semibold file:text-chu"
              />
            </label>
          </p>
          <PillGroup<CheDoNhap>
            legend={tr('saoLuu.cheDo')}
            name="che-do"
            value={cheDo}
            onChange={setCheDo}
            options={CHE_DO.map((c) => ({ value: c, label: tr(c === 'gop' ? 'saoLuu.gop' : 'saoLuu.ghiDe') }))}
          />
          <p>
            <Button type="submit" bienThe="primary">
              <Upload aria-hidden="true" className="size-4" />
              {tr('saoLuu.nhap')}
            </Button>
          </p>
        </form>
        {thongBao && (
          <p role={thongBao.loi ? 'alert' : 'status'} className={thongBao.loi ? 'font-semibold text-loi' : 'font-semibold text-on'}>
            {thongBao.text}
          </p>
        )}
      </Card>
    </section>
  );
```

Tên truy cập test và E2E dựa vào vẫn giữ: radio `Tối`, `English`, `Ghi đè toàn bộ`; checkbox `Phím tắt một phím (Space, 1/2/3)`; nhãn `File sao lưu` (văn bản của `<label>` bọc ô file); nút `Xuất file sao lưu`, `Nhập`; thông báo `role="status"`/`role="alert"`.

- [ ] **Step 7: Chạy test, phải PASS**

```bash
npx vitest run app/src/pages/GlossaryPage.test.tsx app/src/pages/SettingsPage.test.tsx
npm test
npm run typecheck
```

Expected: tất cả PASS (thêm 2 + 1 test).

- [ ] **Step 8: Chạy E2E**

Run: `npm run test:e2e -- app/e2e/backup.spec.ts app/e2e/a11y.spec.ts`
Expected: PASS (gồm axe chế độ flashcard trước và sau khi lật).

- [ ] **Step 9: Commit**

```bash
git add app/src/pages/GlossaryPage.tsx app/src/pages/GlossaryPage.test.tsx app/src/pages/SettingsPage.tsx app/src/pages/SettingsPage.test.tsx app/src/lib/i18n.ts
git commit -m "$(cat <<'EOF'
D1: trang Từ vựng (flashcard thẻ lớn, Thẻ i / n) và trang Cài đặt (PillGroup, Switch, nút có icon)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 12: Xóa CSS cũ, quét axe theo `data-theme`, đo bản một file, kiểm tra toàn bộ

Spec mục 2, mục 3 (đo dung lượng), mục 8.

**Files:**
- Modify: `app/src/styles.css` (xóa khối TẠM)
- Modify: `app/src/components/PageErrorBoundary.tsx`
- Test: `app/e2e/a11y.spec.ts` (thêm test)

- [ ] **Step 1: Thêm test axe theo `data-theme` vào cuối `app/e2e/a11y.spec.ts`**

```ts
// data-theme đặt qua trang Cài đặt (lưu vào IndexedDB), NGƯỢC với prefers-color-scheme của trình duyệt,
// để kiểm cả selector :root[data-theme='toi'] và :root:not([data-theme='sang']) của tokens.css.
for (const [scheme, giaoDien, giaTri] of [
  ['light', 'Tối', 'toi'],
  ['dark', 'Sáng', 'sang'],
] as const) {
  test(`axe (data-theme=${giaTri}, hệ thống ${scheme}): 6 trang`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.goto('/#/cai-dat');
    await page.getByRole('radio', { name: giaoDien }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', giaTri);
    for (const url of PAGES) {
      // Tải lại hẳn trang (không chỉ đổi hash) để data-theme được đọc lại từ IndexedDB.
      await page.goto('about:blank');
      await page.goto(url);
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', giaTri);
      expect(await viPham(page), url).toEqual([]);
    }
  });
}
```

- [ ] **Step 2: Chạy test**

Run: `npm run test:e2e -- app/e2e/a11y.spec.ts`
Expected: PASS. Test này là lưới an toàn cho bước xóa CSS ở dưới; nếu nó FAIL ngay ở đây thì một trang ở Task 6–11 còn dùng màu sai, sửa trang đó trước.

- [ ] **Step 3: Sửa `app/src/components/PageErrorBoundary.tsx`**

Thêm import sau các import hiện có:

```tsx
import { Button } from '../ui/Button';
```

Thay toàn bộ hàm `PageError` bằng:

```tsx
function PageError({ onReload }: { onReload: () => void }) {
  const { tr } = useI18n();
  const { persistent } = useProgress();
  return (
    <section className="space-y-4">
      <h1>{tr('loi.tieuDe')}</h1>
      <p>{tr('loi.moTa')}</p>
      {!persistent && (
        <p className="rounded-xl bg-canh-bao-nhat px-4 py-3 font-semibold text-canh-bao">{tr('loi.matTienDo')}</p>
      )}
      <Button bienThe="primary" onClick={onReload}>
        {tr('loi.taiLai')}
      </Button>
    </section>
  );
}
```

- [ ] **Step 4: Xóa khối CSS cũ trong `app/src/styles.css`**

Xóa từ dòng chú thích `/* ===== TẠM: CSS của đợt 1, biến trỏ sang token. Task 12 xóa toàn bộ khối này. ===== */` tới hết khối `@layer base { … }` ngay sau nó (khối có `:root { --bg: … }` và `@media (max-width: 48rem) { … }`). Giữ nguyên khối `@media (prefers-reduced-motion: reduce)` ở cuối file.

Kiểm tra không còn component nào dùng class cũ:

```bash
grep -rnE 'className="(area-progress|badge|banner|big|brand|button|card|card-back|card-front|check|evidence|filters|grade|layout|menu-btn|meta|muted|primary|q-list|question|sidebar|skip|status|tabs|tag|terms|topbar|topbar-search|topnav|updated|msg-ok|msg-bad|tip-am)([ "])' app/src
grep -rn "msg-bad\|msg-ok\|'card'\|var(--bg)\|var(--fg)\|var(--accent)" app/src
grep -c '@layer base' app/src/styles.css
```

Expected: hai lệnh `grep -rn` không in gì; lệnh cuối in `1`. Class `tip-am` vẫn được `render/terms.ts` tạo và vẫn có CSS trong `@layer components`, chỉ không còn trong JSX.

- [ ] **Step 5: Chạy toàn bộ kiểm tra**

```bash
npm test
npm run typecheck
npm run test:e2e
npm run build
npm run e2e:noi-dung
```

Expected: tất cả PASS. `npm run test:e2e` gồm: axe 6 trang ở sáng và tối theo hệ thống, axe 6 trang theo `data-theme` (Step 1), axe câu đã hiện đáp án (sáng, tối), flashcard, menu 360px, băng cảnh báo; `giao-dien.spec.ts` (phím `/`, ngăn kéo, vẽ lại sơ đồ, thanh chấm dính đáy); `offline.spec.ts` (file://, font nhúng, không có request ra ngoài).

- [ ] **Step 6: Đo bản một file lần cuối**

```bash
npm run build:offline
wc -c dist-offline/index.html
grep -o 'data:font/woff2;base64,' dist-offline/index.html | wc -l
grep -c 'data:font/woff;' dist-offline/index.html
```

Expected: dòng 3 là `6`, dòng 4 là `0`. Ghi số byte, gọi là **SAU**. Tính chênh lệch `SAU − TRƯỚC` (TRƯỚC đo ở Task 2 Step 1, nằm trong message commit của Task 2: `git log --grep "cài Tailwind" -1`). Chênh lệch dự kiến 150–250 KB (font ~135 KB base64, CSS Tailwind, icon lucide).

- [ ] **Step 7: Xem bằng mắt (không có test chụp ảnh, spec mục 8)**

```bash
npm run build && npm run preview
```

Mở `http://localhost:4174/` và đi qua 6 trang: `#/`, `#/mang/hieu-nang`, một câu bất kỳ (bấm "Hiện đáp án", cuộn lên để thấy thanh chấm dính đáy), `#/tu-vung?the=1`, `#/tim?q=react`, `#/cai-dat`. Đổi Giao diện Sáng/Tối ở Cài đặt rồi xem lại. Thu cửa sổ hẹp hơn 768px và mở Menu. Ghi lại chỗ lệch mắt (nếu có) thành việc riêng, không sửa token mà không chạy lại `npx vitest run app/src/styles`.

- [ ] **Step 8: Commit**

Thay `<TRUOC>`, `<SAU>`, `<CHENH>` bằng số đo được.

```bash
git add app/src/styles.css app/src/components/PageErrorBoundary.tsx app/e2e/a11y.spec.ts
git commit -m "$(cat <<'EOF'
D1: xóa CSS đợt 1, quét axe theo data-theme sáng/tối, kiểm tra toàn bộ

Bản một file dist-offline/index.html: <TRUOC> → <SAU> byte (+<CHENH>).

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

- [ ] **Step 9: Bàn giao**

Báo cho người dùng: ba con số dung lượng bản một file (TRƯỚC, SAU, chênh lệch); danh sách test cũ đã sửa (hai chỗ ở bảng đầu kế hoạch); đường dẫn ô `data-slot="gamification"` (`app/src/components/TopBar.tsx`, `app/src/pages/TodayPage.tsx`) để D2 dùng.

---

## Đối chiếu spec

| Mục spec | Task |
|---|---|
| 2.1 Giữ hành vi, chỉ sửa test ở mục 7 | Bảng "Test cũ phải sửa"; mọi task chạy `npm test` + E2E |
| 2.2 Offline, font/icon/CSS trong bundle | Task 2 (fonts.css, kiểm `data:font/woff2`, E2E không request ra ngoài), Task 12 Step 6 |
| 2.3 Sáng/tối WCAG AA | Task 1 (test tương phản), Task 12 (axe theo `data-theme`) |
| 2.4 Cơ chế `data-theme` | Task 1 (`tokens.css` hai selector), Task 7 (`useCheDoToi`) |
| 2.5 `prefers-reduced-motion` | Task 2 (khối giữ nguyên trong `styles.css`) |
| 3 Thư viện, `cn()`, đo dung lượng | Task 2, Task 3, Task 12 Step 6 |
| 4 Token | Task 1 |
| 5 Bảng tra mảng, test 14 id | Task 3 |
| 6 Bộ component | Task 4, Task 5 |
| 6.1 Bố cục chung, ô gamification, ngăn kéo | Task 6 |
| 6.2 Trang câu hỏi, Callout, icon mục, Mermaid | Task 7, Task 8 |
| 6.3 Hôm nay / Mảng / Từ vựng / Tìm kiếm / Cài đặt / băng cảnh báo | Task 9, Task 10, Task 11, Task 6 (băng cảnh báo) |
| 7.1 Chip thay dropdown | Task 6 (thanh bên), Task 10 (trang Mảng) |
| 7.2 Thanh chấm dính đáy | Task 8 |
| 7.3 Phím `/` | Task 6 |
| 7.4 `demHomNay` | Task 9 |
| 8 Kiểm thử | Task 1, 3, 4, 5, 6–12 |
| 10 Ngoài phạm vi | Không đổi `mang.yaml`, pipeline, route; hoạt ảnh chỉ là transition ngắn |
