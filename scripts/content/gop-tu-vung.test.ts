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

  it('file .yaml sai tên trong .nhap/ là lỗi; file .json và thư mục con thì bỏ qua', () => {
    const d = dir({ 'tu-vung-js-01.yaml': NHAP_JS_01, 'tuvung-js-02.yaml': NHAP_JS_01, 'cham-js-01.json': '{}' });
    mkdirSync(join(d, '.nhap', 'cho-quyet'));
    writeFileSync(join(d, '.nhap', 'cho-quyet', 'tu-vung-x.yaml'), NHAP_JS_01);
    const kq = gopTuVung(d);
    expect(kq.ok).toBe(false);
    expect(kq.errors.map(formatError)).toEqual([
      '.nhap/tuvung-js-02.yaml [gop-tu-vung] Tên file nháp phải có dạng tu-vung-<id câu>.yaml',
    ]);
    expect(readFileSync(join(d, 'tu-vung.yaml'), 'utf8')).toBe(CHINH);
    expect(existsSync(join(d, '.nhap', 'tu-vung-js-01.yaml'))).toBe(true);
  });

  it('chỉ có file .json và thư mục con trong .nhap/: không làm gì', () => {
    const d = dir({ 'kiem-js-01.json': '{}' });
    mkdirSync(join(d, '.nhap', 'cho-quyet'));
    expect(gopTuVung(d)).toEqual({ ok: true, them: [], boQua: [], errors: [], daXoa: [] });
  });

  it('không có thư mục .nhap/ hoặc không có file nháp: không làm gì', () => {
    const d = mkdtempSync(join(tmpdir(), 'gop-tu-vung-'));
    writeFileSync(join(d, 'tu-vung.yaml'), CHINH);
    expect(gopTuVung(d)).toEqual({ ok: true, them: [], boQua: [], errors: [], daXoa: [] });
    expect(readFileSync(join(d, 'tu-vung.yaml'), 'utf8')).toBe(CHINH);
  });
});
