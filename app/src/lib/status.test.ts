import { describe, expect, it } from 'vitest';
import type { AreaOut, QuestionOut } from '../../../shared/content-types';
import { chuaHoc, denHan, hangDoiOn, tienDoTheoMang, trangThai } from './status';
import type { Diem, TheOn } from './types';

const HOM_NAY = '2026-11-26';
const the = (hanOn: string, diemGanNhat: Diem = 2): TheOn => ({ soLanOn: 1, diemGanNhat, khoangNgay: 3, hanOn, lichSu: [] });

describe('trangThai', () => {
  it('chưa có tiến độ → chưa học', () => {
    expect(trangThai(undefined, HOM_NAY)).toBe('chua-hoc');
  });

  it('hạn là hôm nay hoặc đã qua → đến hạn', () => {
    expect(trangThai(the('2026-11-26'), HOM_NAY)).toBe('den-han');
    expect(trangThai(the('2026-11-01', 3), HOM_NAY)).toBe('den-han');
  });

  it('chưa tới hạn: điểm Chắc → chắc, còn lại → đang học', () => {
    expect(trangThai(the('2026-12-01', 3), HOM_NAY)).toBe('chac');
    expect(trangThai(the('2026-12-01', 1), HOM_NAY)).toBe('dang-hoc');
  });
});

describe('hàng đợi ôn', () => {
  const kho = { b: the('2026-11-20'), a: the('2026-11-25'), c: the('2026-12-01'), 'da-xoa': the('2026-11-01') };

  it('denHan: chỉ xét khóa được đưa vào, hạn sớm nhất trước', () => {
    expect(denHan(['a', 'b', 'c', 'd'], kho, HOM_NAY)).toEqual(['b', 'a']);
  });

  it('chuaHoc: khóa chưa có tiến độ, giữ thứ tự', () => {
    expect(chuaHoc(['a', 'e', 'd'], kho)).toEqual(['e', 'd']);
  });

  it('hangDoiOn: đến hạn trước, rồi tới chưa học', () => {
    expect(hangDoiOn(['a', 'b', 'c', 'd'], kho, HOM_NAY)).toEqual(['b', 'a', 'd']);
  });
});

describe('tienDoTheoMang', () => {
  it('đếm tổng, đã học, đến hạn, chắc theo từng mảng', () => {
    const areas = [{ id: 'm1' }, { id: 'm2' }] as AreaOut[];
    const questions = [
      { id: 'a', mang: 'm1' },
      { id: 'b', mang: 'm1' },
      { id: 'c', mang: 'm2' },
    ] as QuestionOut[];
    const kho = { a: the('2026-11-20'), b: the('2026-12-20', 3) };
    expect(tienDoTheoMang(areas, questions, kho, HOM_NAY)).toEqual([
      { mang: 'm1', tong: 2, daHoc: 2, denHan: 1, chac: 1 },
      { mang: 'm2', tong: 1, daHoc: 0, denHan: 0, chac: 0 },
    ]);
  });
});
