#!/usr/bin/env node
/**
 * Kiểm hai chiều các finding của review Task 3 (CDH-01-05 đến 01-08).
 *   node tools/kiem-fix-task-3.mjs
 * Mỗi mệnh đề khẳng định một chuỗi SAI phải biến mất, hoặc một chuỗi MONG ĐỢI
 * phải có mặt trong che-do-hong/01-react-render.md. Thoát 0 khi tất cả đạt.
 *
 * Giới hạn: script chỉ đọc byte trong file markdown, nên nó xác nhận việc thay
 * chuỗi CÓ XẢY RA hay không. Nó không xác nhận được chuỗi đó có ĐÚNG SỰ THẬT
 * không — ví dụ một nhãn DevTools viết sai vẫn cho kết quả đạt. Tính đúng đắn
 * của nội dung phải kiểm bằng mã nguồn công cụ hoặc bằng tay.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'che-do-hong', '01-react-render.md');
const text = readFileSync(FILE, 'utf8');

const cases = [
  // ── Fix round 1 ─────────────────────────────────────────────────────────────
  ['absent',  'R1 Critical  het INP gan cho re chuot',            'INP đo được 296ms'],
  ['absent',  'R1 Critical  het nguong INP trong CDH-01-06',      'ngưỡng "tốt" là 200ms'],
  ['present', 'R1 Critical  co so do re chuot that su sinh ra',   'Track **Frames** của Performance panel cho thấy khung'],
  ['absent',  'R1 Important het phep dem listener',               'getEventListeners(window).keydown.length'],
  ['present', 'R1 Important co phep so danh tinh listener',       'getEventListeners(window).keydown[0].listener === window.__l'],
  ['present', 'R1 Important co cau chan am tinh gia',             'chọn đúng entry có thân hàm là `onKey`'],
  ['present', 'R1 Brief     co nua sau cua bay useCallback',      'vẫn cho **mỗi\nmục một hàm riêng**'],
  ['absent',  'R1 Minor2    het nhan "Su kien Message"',          'Sự kiện **Message**'],
  ['present', 'R1 Minor2    co nhan nguyen van Event: message',   '`Event: message`'],
  ['absent',  'R1 Minor2    het "Props changed: onToggle" ko ngoac', '"Props changed: onToggle"'],
  ['present', 'R1 Minor2    co "Props changed: (onToggle)"',      '**"Props changed: (onToggle)"**'],
  ['present', 'R1 Minor2    co "Props changed: (rows)"',          '**"Props changed: (rows)"**'],
  ['absent',  'R1 Minor3    het menh de dao chieu',               'của lần render nó bailout lần cuối'],
  ['present', 'R1 Minor3    co doi cua gia tri dung chieu',       'lần render cuối cùng mà nó **thật sự chạy**'],
  ['absent',  'R1 Cat lap   het lap co che host handler',         'Không — handler của phần tử host không đi qua `shallowEqual` nào, React chỉ'],
  ['absent',  'R1 Cat lap   het lap tien de useMemo la goi y',    'React\n  nói đây là gợi ý tối ưu và được phép vứt cache;'],
  ['absent',  'R1 Cat lap   het lap nhan qua listener o Danh doi', 'Khai đủ deps làm listener gắn lại mỗi ký tự:'],

  // ── Fix round 2 ─────────────────────────────────────────────────────────────
  ['absent',  'R2 Important het duong vao Task Manager sai tren macOS', 'menu ⋮ → More tools → Task Manager; Windows'],
  ['present', 'R2 Important co duong vao dung cho macOS',         'macOS: thanh menu **Window → Task Manager**'],
  ['present', 'R2 Important co duong vao cho Windows/Linux',      'Windows và Linux: menu ⋮ → More\ntools → Task Manager, hoặc `Shift+Esc`'],
  ['absent',  'R2 Keo vao   het "Hooks changed" in tran (05)',    '**"Hooks\nchanged"**'],
  ['absent',  'R2 Keo vao   het "Hooks changed" in tran (06)',    'có **"Hooks changed"**,'],

  ['absent',  'R2 Cat lap   het cau lap hinh dang dung',          'Hình dạng đúng là **một** hàm dùng chung'],
  ['absent',  'R2 Cat lap   het cau lap "nhin y het nhau"',       'đếm thì hai trường hợp nhìn y hệt'],
  ['present', 'R2 Tuy chon  deps cua vi du co du onToggle',       '[onToggle, item.id]'],

  // ── Fix round 3 ─────────────────────────────────────────────────────────────
  // Nhan hooks cua DevTools di qua HookChangeSummary, khong dung .Key nen khong
  // co ngoac: dang gon la `Hook 1 changed` / `Hooks 1 and 2 changed`, so dung
  // truoc chu "changed" va hien thi 1-based.
  ['absent',  'R3 Important het hinh dang "Hooks changed: (…)"',  'Hooks changed: (…)'],
  ['absent',  'R3 Important het chu thich sai ve dau ngoac',      'trong ngoặc là chỉ số hook đã đổi'],
  ['present', 'R3 Important co nhan that o CDH-01-05',            '**"Hooks 1 and 2 changed"** — DevTools đánh số hook từ 1'],
  ['present', 'R3 Important co nhan that o CDH-01-06',            'có **"Hooks 1 and 2 changed"** (hook 1 là `hovered`, hook 2 là `useMemo`)'],
];

let bad = 0;
for (const [kind, name, needle] of cases) {
  const ok = kind === 'absent' ? !text.includes(needle) : text.includes(needle);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}   ${name}`);
  if (!ok) bad++;
}

// Bề rộng dòng: đếm ký tự, không đếm byte (tiếng Việt là đa byte trong UTF-8).
const wide = text.split('\n').map((l, i) => [i + 1, l.length]).filter(([, n]) => n > 99);
console.log(`\ndong >99 ky tu: ${JSON.stringify(wide)}`);
if (wide.length) bad++;

console.log(`ket qua: ${cases.length - (bad - (wide.length ? 1 : 0))}/${cases.length} menh de dat`);
process.exit(bad ? 1 : 0);
