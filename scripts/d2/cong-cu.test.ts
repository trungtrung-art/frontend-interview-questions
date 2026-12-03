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

  it('chỉ đổi giá trị, giữ nguyên từng byte phần còn lại (chuỗi gấp, flow, comment cuối dòng)', () => {
    const muc = MUC('react-01', '[react-02, react-03]', '"cho-viet"   # chờ lô 2').replace(
      'ghi-chu: "z"',
      'ghi-chu: >-\n        dòng một\n        dòng hai',
    );
    const d = dir({ 'ban-do/react.yaml': muc + MUC('react-02', '[]') });
    expect(doiTrangThai(d, 'dang-viet', 'react', ['react-01', 'react-02'])).toBe(2);
    expect(readFileSync(join(d, 'ban-do/react.yaml'), 'utf8')).toBe(
      muc.replace('"cho-viet"', 'dang-viet') + MUC('react-02', '[]', 'dang-viet'),
    );
  });

  it('trả số mục thực sự đổi; id trùng trong đối số chỉ đếm một lần', () => {
    const d = dir({ 'ban-do/react.yaml': MUC('react-01', '[]') + MUC('react-02', '[]') });
    expect(doiTrangThai(d, 'xong', 'react', ['react-01', 'react-01'])).toBe(1);
  });

  it('id xuất hiện như chuỗi ở mục khác thì không đổi nhầm mục đó', () => {
    const goc1 = MUC('react-01', '[react-02]').replace('tinh-huong: "x"', 'tinh-huong: "react-02"');
    const d = dir({ 'ban-do/react.yaml': goc1 + MUC('react-02', '[react-01]') });
    expect(doiTrangThai(d, 'xong', 'react', ['react-02'])).toBe(1);
    expect(readFileSync(join(d, 'ban-do/react.yaml'), 'utf8')).toBe(goc1 + MUC('react-02', '[react-01]', 'xong'));
  });

  it('mảng không có bản đồ: báo rõ, không ném ENOENT thô', () => {
    const d = dir({ 'ban-do/react.yaml': MUC('react-01', '[]') });
    expect(() => doiTrangThai(d, 'xong', 'reac', ['react-01'])).toThrow('Không có ban-do/reac.yaml');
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
    expect(readFileSync(join(d, 'cau-hoi/react/react-01.md'), 'utf8')).toBe(CAU('react-01', '[react-02]'));
    expect(readFileSync(join(d, 'cau-hoi/react/react-02.md'), 'utf8')).toBe(CAU('react-02', '[perf-03, react-01]'));
    expect(lienQuanHaiChieu(d)).toEqual({ daSua: [], suaTay: [] });
  });

  it('id có dấu nháy trong lien-quan coi như đã có, không thêm trùng', () => {
    const goc2 = CAU('react-02', `["perf-03", 'react-01']`);
    const d = dir({
      'ban-do/react.yaml': MUC('react-01', '[react-02]', 'xong') + MUC('react-02', '[]', 'xong'),
      'cau-hoi/react/react-01.md': CAU('react-01', '["react-02"]'),
      'cau-hoi/react/react-02.md': goc2,
    });
    expect(lienQuanHaiChieu(d)).toEqual({ daSua: [], suaTay: [] });
    expect(readFileSync(join(d, 'cau-hoi/react/react-02.md'), 'utf8')).toBe(goc2);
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
  it('báo file:dòng:cột ký tự vô hình, dòng chưa NFC, BOM, CRLF; bỏ qua .nhap/', () => {
    const d = dir({
      'cau-hoi/react/a.md': 'dòng một\nxin\u200Bchào\n',
      'tu-vung.yaml': 'a: 1\nb: Tiếng Việt\n'.normalize('NFD'),
      'mang.yaml': '\uFEFFa: 1\r\nb: 2\r\n',
      '.nhap/viet-a.md': '\uFEFFbỏ qua',
      'repro/a/run.mjs': 'console.log("ok")\n',
    });
    expect(quetNfc(d)).toEqual({
      soFile: 4,
      loi: [
        'cau-hoi/react/a.md:2:4: ký tự vô hình U+200B',
        'mang.yaml: có BOM ở đầu file',
        'mang.yaml:1: xuống dòng CRLF (2 dòng)',
        'tu-vung.yaml:2: chưa chuẩn hóa NFC',
      ],
    });
  });

  it('quét cả .css .ts .tsx .jsx .txt .svg', () => {
    const d = dir({
      'repro/a/style.css': 'a {}\nb { color: red;\u200B }\n',
      'repro/a/x.ts': 'ok\n',
      'repro/a/x.tsx': 'ok\n',
      'repro/a/x.jsx': 'ok\n',
      'repro/a/x.txt': 'ok\n',
      'repro/a/x.svg': '<svg/>\n',
      'repro/a/x.png': '\u200B',
    });
    expect(quetNfc(d)).toEqual({ soFile: 6, loi: ['repro/a/style.css:2:16: ký tự vô hình U+200B'] });
  });

  it('U+200D giữa hai emoji là ZWJ hợp lệ; ở chỗ khác thì báo', () => {
    const d = dir({
      'a.md': 'gia đình \u{1F468}\u200D\u{1F469}\u200D\u{1F467}, cờ \u{1F3F3}\uFE0F\u200D\u{1F308}\n',
      'b.md': 'ab\u200Dc\n\u{1F468}\u200D\n',
    });
    expect(quetNfc(d).loi).toEqual(['b.md:1:3: ký tự vô hình U+200D', 'b.md:2:3: ký tự vô hình U+200D']);
  });

  it('nội dung thật của repo sạch', () => {
    expect(quetNfc(join(import.meta.dirname, '../../content')).loi).toEqual([]);
  });
});
