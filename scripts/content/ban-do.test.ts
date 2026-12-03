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

  it('file không phải .yaml trong ban-do/ là lỗi, không bị bỏ qua', () => {
    expect(run({ 'react.yml': MUC_REACT, 'ghi-chu.txt': 'x\n' })).toEqual([
      'ban-do/ghi-chu.txt:1 [ban-do] bản đồ phải đặt tên <mang>.yaml',
      'ban-do/react.yml:1 [ban-do] bản đồ phải đặt tên <mang>.yaml',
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
