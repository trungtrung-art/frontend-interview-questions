import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { coTrongBai, doiChieu, doiChieuCham, doiChieuKiem } from './doi-chieu';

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

describe('doiChieu (đọc đĩa)', () => {
  function taoContent() {
    const dir = mkdtempSync(join(tmpdir(), 'doi-chieu-'));
    mkdirSync(join(dir, 'cau-hoi', 'react'), { recursive: true });
    mkdirSync(join(dir, '.nhap'));
    writeFileSync(join(dir, 'cau-hoi', 'react', 'react-01.md'), BAI);
    return dir;
  }

  it('đọc câu và hai file .nhap; file nào chưa có thì trả null', () => {
    const dir = taoContent();
    expect(doiChieu(dir, 'react-01')).toEqual({ kiem: null, cham: null });
    writeFileSync(join(dir, '.nhap', 'kiem-react-01.json'), JSON.stringify(kiem({ khangDinh: [kd({ trichBai: 'bịa' })] })));
    writeFileSync(join(dir, '.nhap', 'cham-react-01.json'), JSON.stringify(cham()));
    expect(doiChieu(dir, 'react-01')).toEqual({ kiem: ['khangDinh 1: trichBai không có nguyên văn trong bài'], cham: [] });
  });

  it('JSON hỏng thì báo trong phần tương ứng', () => {
    const dir = taoContent();
    writeFileSync(join(dir, '.nhap', 'cham-react-01.json'), '{');
    expect(doiChieu(dir, 'react-01').cham![0]).toContain('cham-react-01.json không phải JSON hợp lệ');
  });

  it('không có file câu thì ném lỗi rõ ràng', () => {
    const dir = taoContent();
    expect(() => doiChieu(dir, 'react-99')).toThrow('Không thấy file câu react-99');
  });
});
