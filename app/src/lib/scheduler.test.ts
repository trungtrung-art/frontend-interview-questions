import { describe, expect, it } from 'vitest';
import { lenLich } from './scheduler';
import type { TheOn } from './types';

const homNay = new Date(2026, 10, 26, 9, 0);

function the(over: Partial<TheOn> = {}): TheOn {
  return { soLanOn: 1, diemGanNhat: 2, khoangNgay: 3, hanOn: '2026-11-20', lichSu: [], ...over };
}

describe('lenLich (spec 6.3)', () => {
  it('Chưa → 1 ngày, lần ôn đầu', () => {
    expect(lenLich(undefined, 1, homNay)).toEqual({
      soLanOn: 1,
      diemGanNhat: 1,
      khoangNgay: 1,
      hanOn: '2026-11-27',
      lichSu: [{ thoiDiem: homNay.toISOString(), diem: 1 }],
    });
  });

  it('Tạm → 3 ngày', () => {
    expect(lenLich(the({ khoangNgay: 20 }), 2, homNay)).toMatchObject({ khoangNgay: 3, hanOn: '2026-11-29' });
  });

  it('Chắc lần đầu → tối thiểu 7 ngày', () => {
    expect(lenLich(undefined, 3, homNay)).toMatchObject({ khoangNgay: 7, hanOn: '2026-12-03' });
  });

  it('Chắc sau Tạm (3 ngày) → vẫn tối thiểu 7', () => {
    expect(lenLich(the({ khoangNgay: 3 }), 3, homNay).khoangNgay).toBe(7);
  });

  it('Chắc → nhân đôi khoảng trước', () => {
    expect(lenLich(the({ khoangNgay: 10 }), 3, homNay)).toMatchObject({ khoangNgay: 20, hanOn: '2026-12-16' });
  });

  it('Chắc → tối đa 60 ngày', () => {
    expect(lenLich(the({ khoangNgay: 40 }), 3, homNay).khoangNgay).toBe(60);
  });

  it('nối lịch sử, tăng số lần ôn, giữ maBamDaOn, không sửa object cũ', () => {
    const cu = the({ soLanOn: 2, lichSu: [{ thoiDiem: '2026-11-20T01:00:00.000Z', diem: 2 }], maBamDaOn: 'abc' });
    const moi = lenLich(cu, 1, homNay);
    expect(moi.soLanOn).toBe(3);
    expect(moi.maBamDaOn).toBe('abc');
    expect(moi.lichSu).toEqual([
      { thoiDiem: '2026-11-20T01:00:00.000Z', diem: 2 },
      { thoiDiem: homNay.toISOString(), diem: 1 },
    ]);
    expect(cu.lichSu).toHaveLength(1);
  });

  it('ngày tính theo giờ địa phương: ôn lúc 23:30 vẫn tính là hôm nay', () => {
    expect(lenLich(undefined, 1, new Date(2026, 10, 26, 23, 30)).hanOn).toBe('2026-11-27');
  });
});
