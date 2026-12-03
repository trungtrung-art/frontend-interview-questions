import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseQuestion } from '../content/parse-question';
import { maskCode } from '../content/prose';
import { coTrongBai, doanVan, doiChieu, doiChieuCham, doiChieuKiem, doiChieuVai, parseDoiChieuArgs, phanQuyet } from './doi-chieu';

const BAI = `---
id: react-01
mang: react
---

:::vi
# Tiêu đề
## Tình huống
Giả sử danh sách có hàng nghìn dòng {e2}.
useMemo chỉ là tối ưu hiệu năng, và [[React]] có thể bỏ
giá trị đã nhớ {e1}.
:::

:::en
# Title
## Scenario
Suppose the list has thousands of rows {e2}. The repro counts one render per keystroke {e3}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useMemo
- id: e2
  loai: chua-kiem
  ghi-chu: Số liệu giả định.
- id: e3
  loai: chay
  repro: repro/react-01/
:::
`;

const TRICH_REACT = 'You should only rely on useMemo as a performance optimization.';

const kd = (o: Record<string, unknown> = {}) => ({
  stt: 1, ngonNgu: 'vi', dong: 9, trichBai: 'Giả sử danh sách có hàng nghìn dòng {e2}.', bangChung: 'e2', doiUng: 3,
  ketQua: 'DAT', nguon: '', trichNguon: '', lyDo: 'số giả định', deXuat: '', ...o,
});
/** Đoạn văn có bằng chứng của BAI, rút gọn như trong thông báo lỗi. */
const rutGon = (s: string) => (s.length > 60 ? `${s.slice(0, 60)}…` : s);
const DOAN_VI = rutGon('Giả sử danh sách có hàng nghìn dòng {e2}. useMemo chỉ là tối ưu hiệu năng, và [[React]] có thể bỏ giá trị đã nhớ {e1}.');
const DOAN_EN = rutGon('Suppose the list has thousands of rows {e2}. The repro counts one render per keystroke {e3}.');
const thieu = (ids: string, nn: string, muc: string, dong: number, doan: string) =>
  `đoạn có bằng chứng thiếu khẳng định cho ${ids} (${nn}, mục "${muc}", dòng ${dong}): "${doan}"`;
/** Bốn khẳng định theo câu (dạng báo cáo cũ): phủ đủ mọi cặp (đoạn, eN) của BAI. */
const KD_DU = () => [
  kd(),
  kd({ stt: 2, dong: 11, trichBai: 'giá trị đã nhớ {e1}.', bangChung: 'e1', doiUng: 0, nguon: 'https://react.dev/reference/react/useMemo', trichNguon: TRICH_REACT, lyDo: '' }),
  kd({ stt: 3, ngonNgu: 'en', dong: 17, trichBai: 'Suppose the list has thousands of rows {e2}.', doiUng: 1 }),
  kd({ stt: 4, ngonNgu: 'en', dong: 17, trichBai: 'The repro counts one render per keystroke {e3}.', bangChung: 'e3', doiUng: 0, nguon: 'content/repro/react-01/run.mjs', trichNguon: '✓ 1 render mỗi phím', lyDo: '' }),
];
/** KD_DU với khẳng định thứ i sửa theo o. */
const kdSua = (i: number, o: Record<string, unknown>) => KD_DU().map((x, j) => (j === i ? { ...x, ...o } : x));
const kiem = (o: Record<string, unknown> = {}) => ({
  id: 'react-01', vong: 0, phienBan: [], ketLuan: 'DAT', tomTat: '',
  bangChungDaKiem: [
    { id: 'e1', loai: 'nguon', moDuoc: true, trich: TRICH_REACT },
    { id: 'e2', loai: 'chua-kiem', moDuoc: true, trich: 'Số liệu giả định.' },
    { id: 'e3', loai: 'chay', moDuoc: true, trich: '✓ 1 render mỗi phím' },
  ],
  khangDinh: KD_DU(),
  ...o,
});
const tc = (so: number, o: Record<string, unknown> = {}) => ({
  so, ten: `t${so}`, diem: 3, canCu: ['Suppose the list has thousands of rows {e2}.'], diemYeu: [{ trich: 'Tiêu đề', giaiThich: 'y' }], lyDo: '', ...o,
});
const cham = (o: Record<string, unknown> = {}) => ({
  id: 'react-01', vong: 0, coDo: [], canSua: [], tongDiem: 18, ketLuan: 'TRUOT',
  tieuChi: [1, 2, 3, 4, 5, 6].map((s) => tc(s)),
  hoiDon: [
    { cauHoi: 'a', traLoiDuoc: true, doanTraLoi: 'useMemo chỉ là tối ưu hiệu năng' },
    { cauHoi: 'b', traLoiDuoc: false, doanTraLoi: 'không trả lời được' },
    { cauHoi: 'c', traLoiDuoc: false, doanTraLoi: 'không trả lời được' },
  ],
  ...o,
});
/** Phiếu chấm hợp lệ với điểm cho trước; số câu hỏi dồn trả lời được khớp tiêu chí 5. */
const phieu = (diem: number[], o: Record<string, unknown> = {}) => {
  const n = diem[4] === 4 ? 3 : diem[4] === 3 ? 2 : 1;
  return cham({
    tieuChi: diem.map((d, i) => tc(i + 1, { diem: d })),
    tongDiem: diem.reduce((a, b) => a + b, 0),
    hoiDon: [0, 1, 2].map((i) => ({ cauHoi: `q${i}`, traLoiDuoc: i < n, doanTraLoi: i < n ? 'Tiêu đề' : 'không trả lời được' })),
    ...o,
  });
};

describe('coTrongBai', () => {
  it('khớp khi chỉ khác khoảng trắng hoặc xuống dòng', () => {
    expect(coTrongBai('và [[React]] có thể bỏ giá trị đã nhớ {e1}.', BAI)).toBe(true);
    expect(coTrongBai('  Giả sử   danh sách có hàng ', BAI)).toBe(true);
  });

  it('nối hai đoạn rời bằng …: tối đa 2 đoạn, mỗi đoạn ≥ 20 ký tự và có trong bài', () => {
    expect(coTrongBai('useMemo chỉ là tối ưu hiệu năng … có thể bỏ giá trị đã nhớ', BAI)).toBe(true);
    expect(coTrongBai('useMemo chỉ là tối ưu hiệu năng … đoạn bịa thêm cho đủ dài', BAI)).toBe(false);
    expect(coTrongBai('useMemo chỉ là tối ưu hiệu năng … giá trị', BAI)).toBe(false);
    expect(coTrongBai('INP … ms … the', BAI)).toBe(false);
    expect(coTrongBai('Giả sử danh sách có hàng … useMemo chỉ là tối ưu hiệu năng … có thể bỏ giá trị đã nhớ', BAI)).toBe(false);
  });

  it('dấu … ở cuối trích dẫn (một đoạn) vẫn hợp lệ', () => {
    expect(coTrongBai('Suppose the list has…', BAI)).toBe(true);
  });

  it('diễn giải, chuỗi rỗng, hoặc bỏ đánh dấu [[…]] thì không khớp', () => {
    expect(coTrongBai('useMemo chỉ để tối ưu', BAI)).toBe(false);
    expect(coTrongBai('   ', BAI)).toBe(false);
    expect(coTrongBai('và React có thể bỏ', BAI)).toBe(false);
  });

  it('so sau khi chuẩn hóa NFC', () => {
    expect(coTrongBai('Giả sử danh sách có hàng'.normalize('NFD'), BAI)).toBe(true);
  });
});

describe('coTrongBai: trích ngắn', () => {
  it('mọi trích phải ≥ 20 ký tự, trừ khi bằng nguyên một câu của bài', () => {
    expect(coTrongBai('đã nhớ {e1}.', BAI)).toBe(false);
    expect(coTrongBai('rows {e2}.', BAI)).toBe(false);
    expect(coTrongBai('giá trị đã nhớ {e1}.', BAI)).toBe(true);
    expect(coTrongBai('Tiêu đề', BAI)).toBe(true);
    expect(coTrongBai('Scenario', BAI)).toBe(true);
  });
});

describe('câu trong bài có sẵn dấu …', () => {
  const BAI3 = ['---', 'id: x', '---', '', ':::vi', '# T', 'Mỗi dòng dạng `data: …` rồi tới một dòng trống để kết thúc message {e1}.', ':::', '', ':::bang-chung', '- id: e1', '  loai: chua-kiem', '  ghi-chu: x', ':::', ''].join(String.fromCharCode(10));
  it('trích nguyên câu có … vẫn hợp lệ và phủ được câu', () => {
    const cau = 'Mỗi dòng dạng `data: …` rồi tới một dòng trống để kết thúc message {e1}.';
    expect(coTrongBai(cau, BAI3)).toBe(true);
    const k = { bangChungDaKiem: [{ id: 'e1', loai: 'chua-kiem', trich: 'x' }], khangDinh: [{ stt: 1, ngonNgu: 'vi', trichBai: cau, bangChung: 'e1', doiUng: 0, ketQua: 'DAT', trichNguon: '' }] };
    expect(doiChieuKiem(BAI3, k)).toEqual([]);
  });
});

describe('doanVan', () => {
  const NL = String.fromCharCode(10);
  const BAI_DOAN = [
    '---', 'id: x', '---', '',
    ':::vi',
    '# Tiêu đề {e9}',
    '## Mục một',
    'Dòng đầu của đoạn {e1}',
    'vẫn là đoạn đó {e2}.',
    '',
    'Đoạn sau dẫn vào danh sách:',
    '- Mục thứ nhất {e1}',
    '  nối dòng của mục thứ nhất.',
    '1. Mục đánh số {e3}',
    '',
    '```js',
    'const a = "{e7}";',
    '```',
    '',
    '```mermaid',
    'flowchart TD',
    '  A["{e8}"] --> B',
    '```',
    '## Mục hai',
    '| Cột | Nguồn |',
    '|---|---|',
    '| Hàng một | có {e4} |',
    '| Hàng hai | `{e5}` trong code |',
    '> Trích dẫn dòng một {e5}',
    '> dòng hai.',
    'Văn sau trích dẫn.',
    ':::',
    '',
    ':::en',
    '## Section',
    'English paragraph {e1}.',
    ':::',
    '',
  ].join(NL);

  it('tách theo dòng trống, mục danh sách, hàng bảng, blockquote; bỏ code và mermaid; ghi mục ##', () => {
    expect(doanVan(BAI_DOAN).map((d) => [d.ngonNgu, d.loai, d.muc, d.dong, d.van, d.ids])).toEqual([
      ['vi', 'tieu-de', '', 6, '# Tiêu đề {e9}', ['e9']],
      ['vi', 'tieu-de', 'Mục một', 7, '## Mục một', []],
      ['vi', 'van', 'Mục một', 8, 'Dòng đầu của đoạn {e1} vẫn là đoạn đó {e2}.', ['e1', 'e2']],
      ['vi', 'van', 'Mục một', 11, 'Đoạn sau dẫn vào danh sách:', []],
      ['vi', 'muc-ds', 'Mục một', 12, '- Mục thứ nhất {e1} nối dòng của mục thứ nhất.', ['e1']],
      ['vi', 'muc-ds', 'Mục một', 14, '1. Mục đánh số {e3}', ['e3']],
      ['vi', 'tieu-de', 'Mục hai', 24, '## Mục hai', []],
      ['vi', 'bang', 'Mục hai', 25, '| Cột | Nguồn |', []],
      ['vi', 'bang', 'Mục hai', 27, '| Hàng một | có {e4} |', ['e4']],
      ['vi', 'bang', 'Mục hai', 28, '| Hàng hai | `{e5}` trong code |', []],
      ['vi', 'trich-dan', 'Mục hai', 29, 'Trích dẫn dòng một {e5} dòng hai.', ['e5']],
      ['vi', 'van', 'Mục hai', 31, 'Văn sau trích dẫn.', []],
      ['en', 'tieu-de', 'Section', 35, '## Section', []],
      ['en', 'van', 'Section', 36, 'English paragraph {e1}.', ['e1']],
    ]);
  });

  it('blockquote nhiều dòng: trích vắt dòng không cần chép dấu >, chép kèm > vẫn được', () => {
    const NL = String.fromCharCode(10);
    const BQ = ['---', 'id: x', '---', '', ':::vi', '## Mục', '> Trích dẫn dòng một nói về X {e1}', '> và dòng hai nói tiếp.', ':::', '',
      ':::bang-chung', '- id: e1', '  loai: chua-kiem', '  ghi-chu: x', ':::', ''].join(NL);
    expect(coTrongBai('nói về X {e1} và dòng hai nói tiếp.', BQ)).toBe(true);
    expect(coTrongBai('nói về X {e1} > và dòng hai nói tiếp.', BQ)).toBe(true);
    const k = (trichBai: string) => ({ bangChungDaKiem: [{ id: 'e1', loai: 'chua-kiem', trich: 'x' }], khangDinh: [{ stt: 1, ngonNgu: 'vi', trichBai, bangChung: ['e1'], doiUng: 0, ketQua: 'DAT', trichNguon: '' }] });
    expect(doiChieuKiem(BQ, k('nói về X {e1} và dòng hai nói tiếp.'))).toEqual([]);
    expect(doiChieuKiem(BQ, k('> Trích dẫn dòng một nói về X {e1}'))).toEqual([]);
  });

  it('câu thật: mọi {eN} ngoài code đều thuộc đúng một đoạn, không đoạn nào chứa code fence', () => {
    for (const f of ['hieu-nang/perf-03', 'ai-features/ai-01', 'backend/be-01', 'react/react-09']) {
      const bai = readFileSync(new URL(`../../content/cau-hoi/${f}.md`, import.meta.url), 'utf8');
      const ds = doanVan(bai);
      const { question } = parseQuestion('cau.md', bai);
      const tong = (['vi', 'en'] as const).reduce((n, nn) => n + [...maskCode(question.blocks[nn]!.content).matchAll(/\{e\d+\}/g)].length, 0);
      const trongDoan = ds.reduce((n, d) => n + [...maskCode(d.van).matchAll(/\{e\d+\}/g)].length, 0);
      expect(trongDoan, f).toBe(tong);
      expect(ds.some((d) => d.van.includes('```')), f).toBe(false);
      expect(ds.filter((d) => d.ids.length).length, f).toBeGreaterThan(10);
    }
  });
});

describe('doiChieuKiem', () => {
  it('báo cáo đúng thì không có lỗi', () => {
    expect(doiChieuKiem(BAI, kiem())).toEqual([]);
  });

  it('bangChungDaKiem thiếu, thừa hoặc sai loại so với khối bằng chứng của bài', () => {
    const bc = kiem().bangChungDaKiem;
    const loi = doiChieuKiem(BAI, kiem({ bangChungDaKiem: [{ ...bc[0], loai: 'chay' }, bc[2], { ...bc[0], id: 'e9' }] }));
    expect(loi).toEqual([
      'bangChungDaKiem thiếu e2',
      'bangChungDaKiem có e9 nhưng bài không có',
      'bangChungDaKiem: e1 ghi loai "chay" nhưng bài ghi "nguon"',
    ]);
  });

  it('bangChungDaKiem của bằng chứng nguon phải có trich ≥ 20 ký tự', () => {
    const bc = kiem().bangChungDaKiem;
    expect(doiChieuKiem(BAI, kiem({ bangChungDaKiem: [{ ...bc[0], trich: 'x' }, bc[1], bc[2]] }))).toEqual([
      'bangChungDaKiem: e1 (nguon) cần trich nguyên văn ≥ 20 ký tự từ nguồn',
    ]);
  });

  it('trichBai không có trong bài, bangChung trỏ tới id không có', () => {
    const loi = doiChieuKiem(BAI, kiem({ khangDinh: kdSua(0, { trichBai: 'Câu bịa.', bangChung: 'e7' }) }));
    expect(loi).toEqual([
      'khangDinh 1: trichBai không có nguyên văn trong bài',
      'khangDinh 1: bangChung "e7" không có trong bài',
      thieu('e2', 'vi', 'Tình huống', 9, DOAN_VI),
    ]);
  });

  it('ca "tin bừa": một khẳng định cho cả bài, trich "x" — bị bắt', () => {
    const loi = doiChieuKiem(BAI, kiem({
      bangChungDaKiem: ['e1', 'e2', 'e3'].map((id, i) => ({ id, loai: ['nguon', 'chua-kiem', 'chay'][i], moDuoc: true, trich: 'x' })),
      khangDinh: [kd({ doiUng: 0 })],
    }));
    expect(loi).toEqual([
      'bangChungDaKiem: e1 (nguon) cần trich nguyên văn ≥ 20 ký tự từ nguồn',
      thieu('e1', 'vi', 'Tình huống', 9, DOAN_VI),
      thieu('e2, e3', 'en', 'Scenario', 17, DOAN_EN),
    ]);
  });

  it('không còn ngưỡng 60% độ dài câu: trích ≥ 20 ký tự nằm trong đoạn, chứa {eN}, là đủ', () => {
    expect(doiChieuKiem(BAI, kiem({ khangDinh: kdSua(2, { trichBai: 'thousands of rows {e2}.' }) }))).toEqual([]);
  });

  it('mọi khẳng định (kể cả một eN): eN ghi trong bangChung phải có {eN} trong trichBai, không thì lỗi và không tính phủ', () => {
    expect(doiChieuKiem(BAI, kiem({ khangDinh: kdSua(2, { trichBai: 'Suppose the list has thousands' }) }))).toEqual([
      'khangDinh 3: bangChung ghi e2 nhưng trichBai không chứa {e2}',
      thieu('e2', 'en', 'Scenario', 17, DOAN_EN),
    ]);
  });

  it('(a) đoạn có e2, e3 mà chỉ có khẳng định cho e2: lỗi nêu đoạn và e3', () => {
    expect(doiChieuKiem(BAI, kiem({ khangDinh: KD_DU().slice(0, 3) }))).toEqual([thieu('e3', 'en', 'Scenario', 17, DOAN_EN)]);
  });

  it('(b) một khẳng định gắn [e2, e3] với trích chứa cả hai {eN}: đạt', () => {
    const gop = kd({
      stt: 3, ngonNgu: 'en', dong: 17, trichBai: 'Suppose the list has thousands of rows {e2}. The repro counts one render per keystroke {e3}.',
      bangChung: ['e2', 'e3'], doiUng: 1, nguon: 'content/repro/react-01/run.mjs', trichNguon: '✓ 1 render mỗi phím',
    });
    expect(doiChieuKiem(BAI, kiem({ khangDinh: [...KD_DU().slice(0, 2), gop] }))).toEqual([]);
    // Gắn nhiều eN mà trích thiếu một {eN}: không hợp lệ, và không tính phủ eN đó.
    const thieuDau = { ...gop, trichBai: 'Suppose the list has thousands of rows {e2}.' };
    expect(doiChieuKiem(BAI, kiem({ khangDinh: [...KD_DU().slice(0, 2), thieuDau] }))).toEqual([
      'khangDinh 3: bangChung ghi e3 nhưng trichBai không chứa {e3}',
      thieu('e3', 'en', 'Scenario', 17, DOAN_EN),
    ]);
  });

  it('(c) trích nằm ở đoạn khác (cùng hoặc khác ngôn ngữ) thì không tính cho đoạn này', () => {
    const NL = String.fromCharCode(10);
    const BAI2 = ['---', 'id: x', '---', '', ':::vi', '## Mục', 'Đoạn một nói rằng X là đúng {e1}.', '', 'Đoạn hai lại nhắc tới X lần nữa {e1}.', ':::', '',
      ':::bang-chung', '- id: e1', '  loai: chua-kiem', '  ghi-chu: x', ':::', ''].join(NL);
    const k = (trichBai: string, ngonNgu = 'vi') => ({ stt: 1, ngonNgu, trichBai, bangChung: 'e1', doiUng: 0, ketQua: 'DAT', trichNguon: '' });
    const bc = [{ id: 'e1', loai: 'chua-kiem', trich: 'x' }];
    expect(doiChieuKiem(BAI2, { bangChungDaKiem: bc, khangDinh: [k('Đoạn một nói rằng X là đúng {e1}.')] })).toEqual([
      'đoạn có bằng chứng thiếu khẳng định cho e1 (vi, mục "Mục", dòng 9): "Đoạn hai lại nhắc tới X lần nữa {e1}."',
    ]);
    // Trích đúng chữ của đoạn vi nhưng ghi ngonNgu en: không phủ đoạn vi.
    expect(doiChieuKiem(BAI, kiem({ khangDinh: kdSua(0, { ngonNgu: 'en', doiUng: 0 }) }))).toEqual([
      'khangDinh 3: doiUng 1 trỏ tới khẳng định cùng ngôn ngữ (en)',
      thieu('e2', 'vi', 'Tình huống', 9, DOAN_VI),
    ]);
    // Khẳng định ghi bangChung khác eN của đoạn: không tính.
    expect(doiChieuKiem(BAI, kiem({ khangDinh: kdSua(3, { bangChung: 'e2', trichNguon: '' }) }))).toEqual([
      'khangDinh 4: bangChung ghi e2 nhưng trichBai không chứa {e2}',
      thieu('e3', 'en', 'Scenario', 17, DOAN_EN),
    ]);
  });

  it('(d) báo cáo cũ theo câu, thừa khẳng định, bangChung chuỗi rỗng: vẫn hợp lệ', () => {
    const thua = [...KD_DU(), kd({ stt: 5, dong: 10, trichBai: 'useMemo chỉ là tối ưu hiệu năng', bangChung: '', doiUng: 0, lyDo: 'không có eN' })];
    expect(doiChieuKiem(BAI, kiem({ khangDinh: thua }))).toEqual([]);
    expect(phanQuyet(BAI, kiem({ khangDinh: thua }), undefined).loi.kiem).toEqual([]);
    // Dạng mới (mảng) qua schema và phán quyết cũng được.
    const mang = KD_DU().map((x) => ({ ...x, bangChung: x.bangChung ? [x.bangChung] : [] }));
    expect(phanQuyet(BAI, kiem({ khangDinh: mang }), undefined)).toMatchObject({ kiemDat: true, loi: { kiem: [] } });
  });

  it('trích ngắn hơn 20 ký tự (không phải nguyên câu) vừa không hợp lệ vừa không phủ câu', () => {
    const loi = doiChieuKiem(BAI, kiem({ khangDinh: kdSua(0, { trichBai: 'Giả sử' }) }));
    expect(loi).toEqual([
      'khangDinh 1: trichBai không có nguyên văn trong bài',
      'khangDinh 1: bangChung ghi e2 nhưng trichBai không chứa {e2}',
      thieu('e2', 'vi', 'Tình huống', 9, DOAN_VI),
    ]);
  });

  it('doiUng phải trỏ tới khẳng định có thật ở ngôn ngữ kia', () => {
    expect(doiChieuKiem(BAI, kiem({ khangDinh: kdSua(0, { doiUng: 9 }) }))).toEqual(['khangDinh 1: doiUng 9 không có khẳng định nào mang stt đó']);
    expect(doiChieuKiem(BAI, kiem({ khangDinh: kdSua(0, { doiUng: 2 }) }))).toEqual(['khangDinh 1: doiUng 2 trỏ tới khẳng định cùng ngôn ngữ (vi)']);
  });

  it('bài không đọc được khối bằng chứng thì báo lỗi, không ném', () => {
    expect(doiChieuKiem('---\nid: x\n---\n', kiem())[0]).toContain('không đọc được khối :::bang-chung');
  });
});

describe('doiChieuCham', () => {
  it('phiếu đúng thì không có lỗi; "không trả lời được" không cần có trong bài', () => {
    expect(doiChieuCham(BAI, cham())).toEqual([]);
  });

  it('báo từng canCu, diemYeu, doanTraLoi, coDo không có nguyên văn trong bài', () => {
    const c = cham({
      coDo: [{ loai: 'lac-de', trichBai: 'đoạn bịa 1', giaiThich: '' }],
      hoiDon: [
        { cauHoi: 'a', traLoiDuoc: true, doanTraLoi: 'đoạn bịa 2' },
        { cauHoi: 'b', traLoiDuoc: false, doanTraLoi: 'không trả lời được' },
        { cauHoi: 'c', traLoiDuoc: false, doanTraLoi: 'không trả lời được' },
      ],
    });
    c.tieuChi[1] = tc(2, { canCu: ['đoạn bịa 3'], diemYeu: [{ trich: 'đoạn bịa 4', giaiThich: '' }] });
    expect(doiChieuCham(BAI, c)).toEqual([
      'tieuChi 2 canCu[0] không có nguyên văn trong bài: "đoạn bịa 3"',
      'tieuChi 2 diemYeu[0] không có nguyên văn trong bài: "đoạn bịa 4"',
      'hoiDon 1 doanTraLoi không có nguyên văn trong bài: "đoạn bịa 2"',
      'coDo 1 trichBai không có nguyên văn trong bài: "đoạn bịa 1"',
    ]);
  });
});

describe('phanQuyet: ngưỡng đạt chỉ định nghĩa ở đây', () => {
  it('cả hai đạt: không có lỗi, có tóm tắt điểm', () => {
    const p = phanQuyet(BAI, kiem(), phieu([4, 4, 3, 3, 3, 3]));
    expect(p).toMatchObject({ kiemDat: true, chamDat: true, loi: { kiem: [], cham: [] }, tongDiem: 20, diem: [4, 4, 3, 3, 3, 3], coDo: [] });
    expect(p.tomTatCham).toContain('20/24');
  });

  it('chấm: tổng 19 trượt; tiêu chí dưới 3 trượt dù tổng ≥ 20; một cờ đỏ trượt — đều là phiếu hợp lệ', () => {
    for (const [diem, coDo] of [
      [[4, 4, 4, 3, 2, 2], []],
      [[4, 4, 4, 4, 4, 2], []],
      [[4, 4, 4, 4, 4, 4], [{ loai: 'lech-vi-en', trichBai: 'Tiêu đề', giaiThich: 'y' }]],
    ] as const) {
      const p = phanQuyet(BAI, kiem(), phieu([...diem], { coDo }));
      expect(p.chamDat, JSON.stringify(diem)).toBe(false);
      expect(p.loi.cham).toEqual([]);
    }
  });

  it('kiểm: SAI, THIEU_NGUON, LECH_VI_EN hay lỗi phiên bản là trượt, không phải báo cáo hỏng', () => {
    for (const k of [
      kiem({ khangDinh: kdSua(0, { ketQua: 'SAI' }) }),
      kiem({ khangDinh: kdSua(0, { ketQua: 'THIEU_NGUON' }) }),
      kiem({ khangDinh: kdSua(0, { ketQua: 'LECH_VI_EN' }) }),
      kiem({ phienBan: [{ trichBai: 'a', vanDe: 'b', nguonHienHanh: 'https://react.dev' }] }),
    ]) {
      const p = phanQuyet(BAI, k, phieu([4, 4, 3, 3, 3, 3]));
      expect(p.kiemDat).toBe(false);
      expect(p.loi.kiem).toEqual([]);
    }
  });

  it('kiểm: ketLuan agent ghi DAT không cứu được khẳng định SAI', () => {
    expect(phanQuyet(BAI, kiem({ ketLuan: 'DAT', khangDinh: kdSua(0, { ketQua: 'SAI' }) }), phieu([4, 4, 3, 3, 3, 3])).kiemDat).toBe(false);
  });

  it('kiểm: DAT với bằng chứng nguon hoặc chay mà trichNguon rỗng là báo cáo hỏng', () => {
    const p = phanQuyet(BAI, kiem({ khangDinh: kdSua(1, { trichNguon: ' ' }) }), phieu([4, 4, 3, 3, 3, 3]));
    expect(p.kiemDat).toBe(false);
    expect(p.loi.kiem).toEqual(['khangDinh 2: DAT với bằng chứng nguon e1 nhưng trichNguon rỗng']);
    const p2 = phanQuyet(BAI, kiem({ khangDinh: kdSua(3, { trichNguon: '' }) }), phieu([4, 4, 3, 3, 3, 3]));
    expect(p2.loi.kiem).toEqual(['khangDinh 4: DAT với bằng chứng chay e3 nhưng trichNguon rỗng']);
    // Gắn nhiều eN: chỉ cần một eN là nguon/chay là phải có trichNguon.
    const gop = { trichBai: 'Suppose the list has thousands of rows {e2}. The repro counts one render per keystroke {e3}.', bangChung: ['e2', 'e3'], trichNguon: '' };
    const p3 = phanQuyet(BAI, kiem({ khangDinh: [...KD_DU().slice(0, 2), kd({ stt: 3, ngonNgu: 'en', doiUng: 1, ...gop })] }), undefined);
    expect(p3.loi.kiem).toEqual(['khangDinh 3: DAT với bằng chứng chay e3 nhưng trichNguon rỗng']);
  });

  it('chấm: tiêu chí 5 lệch số câu hỏi dồn, tongDiem ghi sai, tiêu chí lặp số là phiếu hỏng', () => {
    const p1 = phanQuyet(BAI, kiem(), phieu([4, 4, 4, 4, 4, 4], { hoiDon: phieu([4, 4, 4, 4, 2, 4]).hoiDon }));
    expect(p1.loi.cham).toEqual(['tiêu chí 5 được 4 điểm nhưng trả lời được 1/3 câu hỏi dồn (3/3 → 4; 2/3 → tối đa 3; 1/3 hoặc 0/3 → tối đa 2)']);
    expect(p1.chamDat).toBe(false);
    const p2 = phanQuyet(BAI, kiem(), phieu([4, 4, 3, 3, 3, 3], { tongDiem: 21 }));
    expect(p2.loi.cham).toEqual(['tongDiem ghi 21 nhưng tổng 6 tiêu chí là 20']);
    const t = phieu([4, 4, 3, 3, 3, 3]);
    t.tieuChi[5] = tc(5, { diem: 3 });
    expect(phanQuyet(BAI, kiem(), t).loi.cham).toContain('tieuChi phải có đủ số 1–6, mỗi số một lần');
  });

  it('file sai schema hoặc chưa có thì là báo cáo hỏng, không ném', () => {
    const p = phanQuyet(BAI, { ...kiem(), la: 1 }, undefined);
    expect(p.kiemDat).toBe(false);
    expect(p.loi.kiem[0]).toContain('sai schema-kiem.json');
    expect(p.loi.cham).toEqual(['chưa có phiếu chấm']);
    expect(phanQuyet(BAI, kiem({ vong: 3 }), phieu([4, 4, 3, 3, 3, 3])).loi.kiem[0]).toContain('vong');
  });

  it('trích nguồn phải có trên trang đã tải; trang chưa tải được thì ghi vào tomTat để kiểm tay', () => {
    const trang = new Map([['e1', 'Đầu trang. You should only rely on useMemo as a performance optimization. Cuối trang.']]);
    expect(phanQuyet(BAI, kiem(), phieu([4, 4, 3, 3, 3, 3]), { trang })).toMatchObject({ kiemDat: true, loi: { kiem: [] } });
    const bia = phanQuyet(BAI, kiem({ khangDinh: kdSua(1, { trichNguon: 'React always caches every value forever.' }) }), phieu([4, 4, 3, 3, 3, 3]), { trang });
    expect(bia.kiemDat).toBe(false);
    expect(bia.loi.kiem).toEqual(['khangDinh 2: trích nguồn không có trên trang đã tải (e1): "React always caches every value forever."']);
    // bangChung dạng mảng được kiểm y như chuỗi.
    const biaMang = phanQuyet(BAI, kiem({ khangDinh: kdSua(1, { bangChung: ['e1'], trichNguon: 'React always caches every value forever.' }) }), undefined, { trang });
    expect(biaMang.loi.kiem).toEqual(bia.loi.kiem);
    // Nháy cong, dash trong trích được chuẩn hóa giống trang.
    const C = (n: number) => String.fromCharCode(n);
    const trang2 = new Map([['e1', "React's cache - kept for later renders of the same component " + 'x'.repeat(10)]]);
    const cong = kiem({ khangDinh: kdSua(1, { trichNguon: `React${C(0x2019)}s cache ${C(0x2014)} kept for later renders of the same` }) });
    expect(phanQuyet(BAI, cong, phieu([4, 4, 3, 3, 3, 3]), { trang: trang2 }).loi.kiem).toEqual([]);
    // Không có trang tải được: không trượt, nhưng tomTat ghi rõ.
    const p = phanQuyet(BAI, kiem({ khangDinh: kdSua(1, { trichNguon: 'React always caches every value forever.' }) }), phieu([4, 4, 3, 3, 3, 3]));
    expect(p.kiemDat).toBe(true);
    expect(p.tomTatKiem).toContain('không kiểm được tự động: e1');
    expect(phanQuyet(BAI, kiem(), phieu([4, 4, 3, 3, 3, 3]), { trang }).tomTatKiem).not.toContain('không kiểm được tự động');
  });

  describe('gộp khẳng định: mỗi nguồn đã tải phải có mảnh trích riêng', () => {
    const NL = String.fromCharCode(10);
    const CAU_VI = 'React làm A {e1}, làm B {e2}, làm C {e3}, làm D {e4} và chạy E {e5}.';
    const CAU_EN = 'React does A {e1}, B {e2}, C {e3}, D {e4} and runs E {e5}.';
    const BAI_N = ['---', 'id: x', '---', '', ':::vi', '## Mục', CAU_VI, ':::', '', ':::en', '## Section', CAU_EN, ':::', '', ':::bang-chung',
      ...[1, 2, 3, 4].flatMap((i) => [`- id: e${i}`, '  loai: nguon', `  url: https://x/${i}`]), '- id: e5', '  loai: chay', '  repro: repro/x/', ':::', ''].join(NL);
    const TEN = ['một', 'hai', 'ba', 'bốn'];
    const MANH = (i: number) => `Trang ${TEN[i - 1]} nói rằng React làm việc số ${i} trong thực tế`;
    const trang = new Map([1, 2, 3, 4].map((i) => [`e${i}`, `Đầu trang. ${MANH(i)} rất tốt. Cuối trang.`]));
    const REPRO = '✓ chạy E cho kết quả đúng như kỳ vọng';
    const k = (stt: number, ngonNgu: string, bangChung: string[], trichNguon: string, doiUng: number) => ({
      stt, ngonNgu, dong: 7, trichBai: ngonNgu === 'vi' ? CAU_VI : CAU_EN, bangChung, doiUng, ketQua: 'DAT', nguon: 'x', trichNguon, lyDo: '', deXuat: '',
    });
    const bao = (vi: ReturnType<typeof k>[], en: ReturnType<typeof k>[]) => ({
      id: 'x', vong: 0, phienBan: [], ketLuan: 'DAT', tomTat: '',
      bangChungDaKiem: [1, 2, 3, 4, 5].map((i) => ({ id: `e${i}`, loai: i === 5 ? 'chay' : 'nguon', moDuoc: true, trich: i === 5 ? REPRO : MANH(i) })),
      khangDinh: [...vi, ...en],
    });
    const DUNG = [1, 2, 3, 4].map(MANH).join(' … ');
    /** Báo cáo đúng: vi gộp e1–e4 (mỗi nguồn một mảnh), e5 riêng; en y vậy. Thay khẳng định vi đầu bằng `vi0`. */
    const voi = (vi0: ReturnType<typeof k>) =>
      bao([vi0, k(2, 'vi', ['e5'], REPRO, 4)], [k(3, 'en', ['e1', 'e2', 'e3', 'e4'], DUNG, 1), k(4, 'en', ['e5'], REPRO, 2)]);
    const loi = (vi0: ReturnType<typeof k>, t = trang) => phanQuyet(BAI_N, voi(vi0), undefined, { trang: t }).loi.kiem;

    it('đúng: gộp e1–e4 với một mảnh trên trang của từng nguồn', () => {
      expect(loi(k(1, 'vi', ['e1', 'e2', 'e3', 'e4'], DUNG, 3))).toEqual([]);
    });

    it('gộp [e1, e2, e3] với trichNguon "React": lỗi mảnh ngắn và thiếu mảnh trên trang từng nguồn', () => {
      const l = loi(k(1, 'vi', ['e1', 'e2', 'e3'], 'React', 3));
      expect(l).toContain('khangDinh 1: mảnh trichNguon ngắn hơn 20 ký tự: "React"');
      for (const e of ['e1', 'e2', 'e3']) expect(l).toContain(`khangDinh 1: không có mảnh trích nguồn ≥ 40 ký tự riêng của trang ${e} (có trên trang đó, không có trên mọi trang khác của câu): "React"`);
    });

    it('gộp [e1..e4] với mảnh đúng cho e1 cộng "React": lỗi cho e2, e3, e4', () => {
      const tn = `${MANH(1)} … React`;
      const l = loi(k(1, 'vi', ['e1', 'e2', 'e3', 'e4'], tn, 3));
      expect(l).toContain('khangDinh 1: mảnh trichNguon ngắn hơn 20 ký tự: "React"');
      expect(l).not.toContain(`khangDinh 1: trích nguồn không có trên trang đã tải (e1): "${tn}"`);
      for (const e of ['e2', 'e3', 'e4']) expect(l).toContain(`khangDinh 1: không có mảnh trích nguồn ≥ 40 ký tự riêng của trang ${e} (có trên trang đó, không có trên mọi trang khác của câu): "${tn}"`);
    });

    it('gộp nguồn đã tải với chay (kèm mảnh bịa) hoặc với nguồn chưa tải được: lỗi "tách khẳng định"', () => {
      const bia = `${MANH(1)} … Đoạn bịa không có trên trang nào cả`;
      expect(loi(k(1, 'vi', ['e1', 'e2', 'e3', 'e4', 'e5'], bia, 3))).toContain(
        'khangDinh 1: gộp nguồn đã tải (e1, e2, e3, e4) với e5 (chay) — tách khẳng định',
      );
      const thieuE4 = new Map([...trang].filter(([e]) => e !== 'e4'));
      expect(loi(k(1, 'vi', ['e1', 'e2', 'e3', 'e4'], DUNG, 3), thieuE4)).toContain(
        'khangDinh 1: gộp nguồn đã tải (e1, e2, e3) với e4 (nguon chưa tải được) — tách khẳng định',
      );
    });

    it('mảnh nằm trên trang nhưng không thuộc nguồn nào của khẳng định, hoặc quá 2 mảnh mỗi bằng chứng: lỗi', () => {
      const tn = `${MANH(1)} … ${MANH(2)} … ${MANH(3)}`;
      const vi = [k(1, 'vi', ['e1'], tn, 3), k(5, 'vi', ['e2', 'e3', 'e4'], [2, 3, 4].map(MANH).join(' … '), 0), k(2, 'vi', ['e5'], REPRO, 4)];
      const l = phanQuyet(BAI_N, bao(vi, [k(3, 'en', ['e1', 'e2', 'e3', 'e4'], DUNG, 1), k(4, 'en', ['e5'], REPRO, 2)]), undefined, { trang }).loi.kiem;
      expect(l).toContain('khangDinh 1: trichNguon có 3 mảnh, tối đa 2 cho mỗi bằng chứng (1)');
      expect(l).toContain(`khangDinh 1: mảnh trích nguồn không có trên trang của bằng chứng nào (e1): "${MANH(2)}"`);
    });
  });

  describe('mảnh trích nguồn phải là chữ riêng của trang (không phải khung trang chung)', () => {
    const NL = String.fromCharCode(10);
    const CAU_VI = 'React làm A {e1}, làm B {e2} và làm C {e3}.';
    const CAU_EN = 'React does A {e1}, B {e2} and C {e3}.';
    const BAI_K = ['---', 'id: x', '---', '', ':::vi', '## Mục', CAU_VI, ':::', '', ':::en', '## Section', CAU_EN, ':::', '', ':::bang-chung',
      ...[1, 2, 3].flatMap((i) => [`- id: e${i}`, '  loai: nguon', `  url: https://x/${i}`]), ':::', ''].join(NL);
    const KHUNG = 'React v19.3 Search Learn Reference Community Blog GitHub';
    const RIENG = (i: number) => `Nội dung riêng của trang số ${i} nói đúng điều được khẳng định`;
    const trang = new Map([1, 2, 3].map((i) => [`e${i}`, `${KHUNG} ${RIENG(i)}. Chân trang chung.`]));
    const msg = (e: string, tn: string) => `khangDinh 1: không có mảnh trích nguồn ≥ 40 ký tự riêng của trang ${e} (có trên trang đó, không có trên mọi trang khác của câu): "${tn}"`;
    const bao = (tn: string, bc = ['e1', 'e2', 'e3'], t = trang) => {
      const k = (stt: number, ngonNgu: string, doiUng: number) => ({
        stt, ngonNgu, dong: 7, trichBai: ngonNgu === 'vi' ? CAU_VI : CAU_EN, bangChung: bc, doiUng, ketQua: 'DAT', nguon: 'x', trichNguon: tn, lyDo: '', deXuat: '',
      });
      const r = { id: 'x', vong: 0, phienBan: [], ketLuan: 'DAT', tomTat: '', khangDinh: [k(1, 'vi', 2), k(2, 'en', 1)],
        bangChungDaKiem: [1, 2, 3].map((i) => ({ id: `e${i}`, loai: 'nguon', moDuoc: true, trich: RIENG(i) })) };
      return phanQuyet(BAI_K, r, undefined, { trang: t }).loi.kiem.filter((l) => l.startsWith('khangDinh 1'));
    };

    it('mảnh riêng ≥ 40 ký tự cho từng nguồn: đạt', () => {
      expect(bao([1, 2, 3].map(RIENG).join(' … '))).toEqual([]);
    });

    it('mảnh là chữ khung có trên mọi trang (dù ≥ 40 ký tự) không tính cho nguồn nào', () => {
      expect(bao(KHUNG, ['e1'])).toEqual([msg('e1', KHUNG)]);
    });

    it('mảnh 20–39 ký tự có trên trang không đủ làm bằng chứng', () => {
      const ngan = 'Nội dung riêng của trang số 1';
      expect(bao(ngan, ['e1'])).toEqual([msg('e1', ngan)]);
    });

    it('câu chỉ tải được ≤ 1 trang khác: chỉ áp ngưỡng 40 (chữ chung của hai trang vẫn tính)', () => {
      const hai = new Map([...trang].filter(([e]) => e !== 'e3'));
      expect(bao(KHUNG, ['e1'], hai)).toEqual([]);
    });

    it('tấn công của reviewer (thu4): chữ khung react.dev thật cho e1, e2, e3 bị bắt', () => {
      // Mô phỏng bản tải react.dev cũ còn chữ khung trang (thanh điều hướng, ví dụ code chung) ở đầu mỗi trang.
      // Không đọc content/.nhap/ vì thư mục đó bị gitignore, CI không có.
      const khungThat = 'React v 19.3 Search⌘CtrlK Learn Reference Community Blog GitHub. export default function App() { return null; }';
      const rieng: Record<string, string> = {
        e1: 'Effects let you specify side effects that are caused by rendering itself, rather than by a particular event.',
        e2: 'React will call your cleanup function each time before the Effect runs again, and one final time when the component unmounts.',
        e3: 'If your Effect fetches something, the cleanup function should either abort the fetch or ignore its result.',
      };
      const that = new Map(['e1', 'e2', 'e3'].map((e) => [e, `${khungThat} ${rieng[e]} ${khungThat}`]));
      for (const tn of ['Learn Reference Community Blog', 'React v 19.3 Search⌘CtrlK Learn … export default function App', 'React will call your cleanup function']) {
        const l = bao(tn, ['e1', 'e2', 'e3'], that);
        for (const e of ['e1', 'e2', 'e3']) expect(l.some((x) => x.includes(`(${e})`) || x.includes(`trang ${e} `)), `${tn} / ${e}`).toBe(true);
      }
    });
  });

  it('chỉ có chay hoặc nguồn chưa tải: trichNguon không rỗng và tối đa 2 mảnh mỗi bằng chứng', () => {
    const ba = '✓ một dòng output repro đủ dài … ✓ dòng thứ hai của output … ✓ dòng thứ ba của output';
    expect(phanQuyet(BAI, kiem({ khangDinh: kdSua(3, { trichNguon: ba }) }), undefined).loi.kiem).toEqual([
      'khangDinh 4: trichNguon có 3 mảnh, tối đa 2 cho mỗi bằng chứng (1)',
    ]);
    expect(phanQuyet(BAI, kiem({ khangDinh: kdSua(1, { trichNguon: `${TRICH_REACT} … ${TRICH_REACT} … ${TRICH_REACT}` }) }), undefined).loi.kiem).toEqual([
      'khangDinh 2: trichNguon có 3 mảnh, tối đa 2 cho mỗi bằng chứng (1)',
    ]);
  });

  it('giới hạn mảnh đếm theo số nguồn đã tải, không đếm chua-kiem', () => {
    const trang = new Map([['e1', `Đầu. ${TRICH_REACT} Giữa. React may throw away the cached value if there is a specific reason.`]]);
    const gop = kdSua(1, {
      trichBai: 'Giả sử danh sách có hàng nghìn dòng {e2}. useMemo chỉ là tối ưu hiệu năng, và [[React]] có thể bỏ giá trị đã nhớ {e1}.',
      bangChung: ['e1', 'e2'], trichNguon: `${TRICH_REACT} … React may throw away the cached value … ${TRICH_REACT}`,
    });
    expect(phanQuyet(BAI, kiem({ khangDinh: gop }), undefined, { trang }).loi.kiem).toContain('khangDinh 2: trichNguon có 3 mảnh, tối đa 2 cho mỗi bằng chứng (1)');
  });

  it('tách mảnh chỉ ở dấu … (U+2026), không ở ba dấu chấm', () => {
    const NL = String.fromCharCode(10);
    const B = ['---', 'id: x', '---', '', ':::vi', '## M', 'Khi cần chuyển tiếp đối số, gọi hàm với `fn(...args)` để truyền mọi đối số một lần {e1}.', ':::', '',
      ':::bang-chung', '- id: e1', '  loai: chua-kiem', '  ghi-chu: x', ':::', ''].join(NL);
    expect(coTrongBai('gọi hàm với `fn(...args)` để truyền', B)).toBe(true);
    // "..." không còn là dấu nối: hai đoạn rời nối bằng ba chấm không hợp lệ.
    expect(coTrongBai('Khi cần chuyển tiếp đối số, gọi hàm với `fn(... để truyền mọi đối số một lần', B)).toBe(false);
    expect(coTrongBai(`Khi cần chuyển tiếp đối số, gọi hàm với ${'`'}fn(${String.fromCharCode(0x2026)} để truyền mọi đối số một lần`, B)).toBe(true);
    // Trích nguồn có "...args" là một mảnh.
    const trang = new Map([['e1', `Đầu. ${TRICH_REACT} Call it as fn(...args) to forward every argument at once. Cuối.`]]);
    const tn = 'Call it as fn(...args) to forward every argument at once.';
    expect(phanQuyet(BAI, kiem({ khangDinh: kdSua(1, { trichNguon: tn }) }), undefined, { trang }).loi.kiem).toEqual([]);
  });

  it('schema: bangChung là mảng eN; chuỗi của báo cáo cũ được chuẩn hóa trước khi kiểm', () => {
    expect(phanQuyet(BAI, kiem(), undefined).loi.kiem).toEqual([]);
    const mang = KD_DU().map((x) => ({ ...x, bangChung: x.bangChung ? [x.bangChung] : [] }));
    expect(phanQuyet(BAI, kiem({ khangDinh: mang }), undefined).loi.kiem).toEqual([]);
    expect(phanQuyet(BAI, kiem({ khangDinh: kdSua(0, { bangChung: ['x2'] }) }), undefined).loi.kiem[0]).toContain('sai schema-kiem.json');
    expect(phanQuyet(BAI, kiem({ khangDinh: kdSua(0, { bangChung: 7 }) }), undefined).loi.kiem[0]).toContain('sai schema-kiem.json');
  });

  it('có vòng và id mong đợi: báo cáo vòng khác là "báo cáo cũ", id khác là "sai câu"', () => {
    const p = phanQuyet(BAI, kiem({ vong: 0 }), phieu([4, 4, 3, 3, 3, 3], { id: 'react-02', vong: 1 }), { id: 'react-01', vong: 1 });
    expect(p.loi.kiem).toEqual(['báo cáo cũ: vong 0 nhưng đang ở vòng 1']);
    expect(p.loi.cham).toEqual(['sai câu: id "react-02" nhưng đang đối chiếu "react-01"']);
    expect(p.kiemDat).toBe(false);
    expect(p.chamDat).toBe(false);
  });
});

describe('doiChieu (đọc đĩa)', () => {
  function taoContent() {
    const dir = mkdtempSync(join(tmpdir(), 'doi-chieu-'));
    mkdirSync(join(dir, 'cau-hoi', 'react'), { recursive: true });
    mkdirSync(join(dir, '.nhap'));
    writeFileSync(join(dir, 'cau-hoi', 'react', 'react-01.md'), BAI);
    return dir;
  }

  it('tính phán quyết từ chính hai file trên đĩa', () => {
    const dir = taoContent();
    expect(doiChieu(dir, 'react-01').loi).toEqual({ kiem: ['chưa ghi .nhap/kiem-react-01.json'], cham: ['chưa ghi .nhap/cham-react-01.json'] });
    writeFileSync(join(dir, '.nhap', 'kiem-react-01.json'), JSON.stringify(kiem({ khangDinh: kdSua(2, { trichBai: 'bịa' }) })));
    writeFileSync(join(dir, '.nhap', 'cham-react-01.json'), JSON.stringify(cham({ tieuChi: [1, 2, 3, 4, 5, 6].map((s) => tc(s, { diem: s === 5 ? 2 : 4 })), tongDiem: 22 })));
    expect(doiChieu(dir, 'react-01')).toMatchObject({
      kiemDat: false,
      chamDat: false,
      loi: {
        kiem: [
          'khangDinh 3: trichBai không có nguyên văn trong bài',
          'khangDinh 3: bangChung ghi e2 nhưng trichBai không chứa {e2}',
          thieu('e2', 'en', 'Scenario', 17, DOAN_EN),
        ],
        cham: [],
      },
      tongDiem: 22,
    });
  });

  it('--vong: file của vòng trước là báo cáo cũ', () => {
    const dir = taoContent();
    writeFileSync(join(dir, '.nhap', 'kiem-react-01.json'), JSON.stringify(kiem()));
    writeFileSync(join(dir, '.nhap', 'cham-react-01.json'), JSON.stringify(phieu([4, 4, 3, 3, 3, 3])));
    expect(doiChieu(dir, 'react-01', 0)).toMatchObject({ kiemDat: true, chamDat: true });
    expect(doiChieu(dir, 'react-01', 1).loi).toEqual({
      kiem: ['báo cáo cũ: vong 0 nhưng đang ở vòng 1'],
      cham: ['báo cáo cũ: vong 0 nhưng đang ở vòng 1'],
    });
  });

  it('--vai: chỉ đọc file của vai đó và chỉ in phần của vai đó', () => {
    const dir = taoContent();
    const MARK_CHAM = 'MARKER-CHAM-KHONG-DUOC-LO';
    const MARK_KIEM = 'MARKER-KIEM-KHONG-DUOC-LO';
    writeFileSync(join(dir, '.nhap', 'kiem-react-01.json'), JSON.stringify(kiem({ tomTat: MARK_KIEM, khangDinh: kdSua(0, { trichBai: MARK_KIEM }) })));
    writeFileSync(join(dir, '.nhap', 'cham-react-01.json'), JSON.stringify(phieu([4, 4, 3, 3, 1, 2], { coDo: [{ loai: 'lac-de', trichBai: MARK_CHAM, giaiThich: MARK_CHAM }] })));
    const outKiem = JSON.stringify(doiChieuVai(dir, 'react-01', 'kiem'));
    const outCham = JSON.stringify(doiChieuVai(dir, 'react-01', 'cham'));
    expect(outCham).toContain(MARK_CHAM);
    expect(outKiem).not.toContain(MARK_CHAM);
    for (const s of ['chamDat', 'tomTatCham', 'tongDiem', 'diem', 'coDo', 'lac-de', '/24']) expect(outKiem).not.toContain(s);
    expect(outCham).not.toContain(MARK_KIEM);
    for (const s of ['kiemDat', 'tomTatKiem', 'khẳng định', 'khangDinh']) expect(outCham).not.toContain(s);
    expect(doiChieuVai(dir, 'react-01', 'kiem')).toMatchObject({ vai: 'kiem', dat: false });
  });

  it('đọc trang đã tải ở .nhap/nguon/<id>/ để kiểm trích nguồn (cả bản --vai kiem)', () => {
    const dir = taoContent();
    const thuMuc = join(dir, '.nhap', 'nguon', 'react-01');
    mkdirSync(thuMuc, { recursive: true });
    writeFileSync(join(thuMuc, 'e1.txt'), 'Trang khác hẳn, không có câu được trích. '.repeat(20));
    writeFileSync(join(thuMuc, '_ket-qua.json'), JSON.stringify({ e1: { ok: true, url: 'https://react.dev/reference/react/useMemo', kyTu: 800 } }));
    writeFileSync(join(dir, '.nhap', 'kiem-react-01.json'), JSON.stringify(kiem()));
    const loi = 'khangDinh 2: trích nguồn không có trên trang đã tải (e1): "You should only rely on useMemo as a performance optimization."';
    expect(doiChieu(dir, 'react-01').loi.kiem).toEqual([loi]);
    expect(doiChieuVai(dir, 'react-01', 'kiem').loi).toEqual([loi]);
  });

  it('--vai không cần file của vai kia tồn tại', () => {
    const dir = taoContent();
    writeFileSync(join(dir, '.nhap', 'kiem-react-01.json'), JSON.stringify(kiem()));
    expect(doiChieuVai(dir, 'react-01', 'kiem', 0)).toEqual({ vai: 'kiem', dat: true, loi: [], tomTat: expect.any(String) });
  });

  it('JSON hỏng thì báo trong phần tương ứng', () => {
    const dir = taoContent();
    writeFileSync(join(dir, '.nhap', 'cham-react-01.json'), '{');
    expect(doiChieu(dir, 'react-01').loi.cham[0]).toContain('cham-react-01.json không phải JSON hợp lệ');
  });

  it('không có file câu thì ném lỗi rõ ràng', () => {
    const dir = taoContent();
    expect(() => doiChieu(dir, 'react-99')).toThrow('Không thấy file câu react-99');
  });
});

describe('parseDoiChieuArgs', () => {
  it('đọc id, --vai, --vong', () => {
    expect(parseDoiChieuArgs(['react-01'])).toEqual({ id: 'react-01' });
    expect(parseDoiChieuArgs(['react-01', '--vai', 'cham', '--vong', '2'])).toEqual({ id: 'react-01', vai: 'cham', vong: 2 });
  });

  it('tham số sai thì báo lỗi', () => {
    for (const a of [[], ['a', 'b'], ['a', '--vai', 'x'], ['a', '--vong', '3'], ['a', '--vong'], ['a', '--la']]) {
      expect(() => parseDoiChieuArgs(a), JSON.stringify(a)).toThrow();
    }
  });
});
