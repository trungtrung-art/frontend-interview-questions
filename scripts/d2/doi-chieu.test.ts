import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { coTrongBai, doiChieu, doiChieuCham, doiChieuKiem, phanQuyet } from './doi-chieu';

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
Suppose the list has thousands of rows {e2}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://react.dev/reference/react/useMemo
- id: e2
  loai: chua-kiem
  ghi-chu: Số liệu giả định.
:::
`;

const kd = (o: Record<string, unknown> = {}) => ({
  stt: 1, ngonNgu: 'vi', dong: 9, trichBai: 'Giả sử danh sách có hàng nghìn dòng {e2}.', bangChung: 'e2', doiUng: 2,
  ketQua: 'DAT', nguon: '', trichNguon: '', lyDo: 'số giả định', deXuat: '', ...o,
});
const kiem = (o: Record<string, unknown> = {}) => ({
  id: 'react-01', vong: 0, phienBan: [], ketLuan: 'DAT', tomTat: '',
  bangChungDaKiem: [
    { id: 'e1', loai: 'nguon', moDuoc: true, trich: 'x' },
    { id: 'e2', loai: 'chua-kiem', moDuoc: true, trich: 'Số liệu giả định.' },
  ],
  khangDinh: [kd()],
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

describe('coTrongBai', () => {
  it('khớp khi chỉ khác khoảng trắng hoặc xuống dòng', () => {
    expect(coTrongBai('và [[React]] có thể bỏ giá trị đã nhớ {e1}.', BAI)).toBe(true);
    expect(coTrongBai('  Giả sử   danh sách ', BAI)).toBe(true);
  });

  it('nối hai đoạn rời bằng … thì từng đoạn phải có trong bài', () => {
    expect(coTrongBai('useMemo chỉ là tối ưu hiệu năng … giá trị đã nhớ', BAI)).toBe(true);
    expect(coTrongBai('useMemo chỉ là tối ưu hiệu năng … đoạn bịa', BAI)).toBe(false);
  });

  it('diễn giải, chuỗi rỗng, hoặc bỏ đánh dấu [[…]] thì không khớp', () => {
    expect(coTrongBai('useMemo chỉ để tối ưu', BAI)).toBe(false);
    expect(coTrongBai('   ', BAI)).toBe(false);
    expect(coTrongBai('và React có thể bỏ', BAI)).toBe(false);
  });

  it('so sau khi chuẩn hóa NFC', () => {
    expect(coTrongBai('Giả sử'.normalize('NFD'), BAI)).toBe(true);
  });
});

describe('doiChieuKiem', () => {
  it('báo cáo đúng thì không có lỗi', () => {
    expect(doiChieuKiem(BAI, kiem())).toEqual([]);
  });

  it('bangChungDaKiem thiếu, thừa hoặc sai loại so với khối bằng chứng của bài', () => {
    const loi = doiChieuKiem(
      BAI,
      kiem({ bangChungDaKiem: [{ id: 'e1', loai: 'chay', moDuoc: true, trich: 'x' }, { id: 'e9', loai: 'nguon', moDuoc: true, trich: 'x' }] }),
    );
    expect(loi).toEqual([
      'bangChungDaKiem thiếu e2',
      'bangChungDaKiem có e9 nhưng bài không có',
      'bangChungDaKiem: e1 ghi loai "chay" nhưng bài ghi "nguon"',
    ]);
  });

  it('trichBai không có trong bài, bangChung trỏ tới id không có', () => {
    const loi = doiChieuKiem(BAI, kiem({ khangDinh: [kd({ trichBai: 'Câu bịa.', bangChung: 'e7' })] }));
    expect(loi).toEqual(['khangDinh 1: trichBai không có nguyên văn trong bài', 'khangDinh 1: bangChung "e7" không có trong bài']);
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
      kiem({ khangDinh: [kd({ ketQua: 'SAI' })] }),
      kiem({ khangDinh: [kd({ ketQua: 'THIEU_NGUON' })] }),
      kiem({ khangDinh: [kd({ ketQua: 'LECH_VI_EN' })] }),
      kiem({ phienBan: [{ trichBai: 'a', vanDe: 'b', nguonHienHanh: 'https://react.dev' }] }),
    ]) {
      const p = phanQuyet(BAI, k, phieu([4, 4, 3, 3, 3, 3]));
      expect(p.kiemDat).toBe(false);
      expect(p.loi.kiem).toEqual([]);
    }
  });

  it('kiểm: ketLuan agent ghi DAT không cứu được khẳng định SAI', () => {
    expect(phanQuyet(BAI, kiem({ ketLuan: 'DAT', khangDinh: [kd({ ketQua: 'SAI' })] }), phieu([4, 4, 3, 3, 3, 3])).kiemDat).toBe(false);
  });

  it('kiểm: DAT với bằng chứng nguồn mà trichNguon rỗng là báo cáo hỏng', () => {
    const p = phanQuyet(BAI, kiem({ khangDinh: [kd({ trichBai: 'giá trị đã nhớ {e1}.', bangChung: 'e1', trichNguon: ' ' })] }), phieu([4, 4, 3, 3, 3, 3]));
    expect(p.kiemDat).toBe(false);
    expect(p.loi.kiem).toEqual(['khangDinh 1: DAT với bằng chứng nguồn e1 nhưng trichNguon rỗng']);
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
    writeFileSync(join(dir, '.nhap', 'kiem-react-01.json'), JSON.stringify(kiem({ khangDinh: [kd({ trichBai: 'bịa' })] })));
    writeFileSync(join(dir, '.nhap', 'cham-react-01.json'), JSON.stringify(cham({ tieuChi: [1, 2, 3, 4, 5, 6].map((s) => tc(s, { diem: s === 5 ? 2 : 4 })), tongDiem: 22 })));
    expect(doiChieu(dir, 'react-01')).toMatchObject({
      kiemDat: false,
      chamDat: false,
      loi: { kiem: ['khangDinh 1: trichBai không có nguyên văn trong bài'], cham: [] },
      tongDiem: 22,
    });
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
