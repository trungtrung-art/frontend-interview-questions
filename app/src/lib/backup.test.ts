import { describe, expect, it } from 'vitest';
import { apDungSaoLuu, docSaoLuu, docText, PHIEN_BAN, taoSaoLuu, type SaoLuu } from './backup';
import { CAI_DAT_MAC_DINH, type Snapshot, type TheOn } from './types';

const the = (thoiDiem: string, hanOn = '2026-11-29'): TheOn => ({
  soLanOn: 1,
  diemGanNhat: 2,
  khoangNgay: 3,
  hanOn,
  lichSu: [{ thoiDiem, diem: 2 }],
});

const hienTai: Snapshot = {
  tienDo: { a: the('2026-11-20T00:00:00.000Z'), b: the('2026-11-25T00:00:00.000Z') },
  theTuVung: { INP: the('2026-11-20T00:00:00.000Z') },
  caiDat: CAI_DAT_MAC_DINH,
};

describe('taoSaoLuu + docSaoLuu', () => {
  it('sao lưu cũ không có phimTat vẫn hợp lệ và nhận phimTat = true', () => {
    const cu = { phienBan: PHIEN_BAN, xuatLuc: '2026-11-26T03:00:00.000Z', tienDo: {}, theTuVung: {}, caiDat: { ngonNgu: 'en', giaoDien: 'toi' } };
    const r = docSaoLuu(JSON.stringify(cu));
    expect(r.ok && r.saoLuu.caiDat).toEqual({ ngonNgu: 'en', giaoDien: 'toi', phimTat: true });
  });

  it('khứ hồi qua JSON', () => {
    const s = taoSaoLuu(hienTai, new Date('2026-11-26T03:00:00.000Z'));
    expect(s).toEqual({ phienBan: PHIEN_BAN, xuatLuc: '2026-11-26T03:00:00.000Z', ...hienTai });
    expect(docSaoLuu(JSON.stringify(s))).toEqual({ ok: true, saoLuu: s });
  });

  it('không phải JSON', () => {
    expect(docSaoLuu('{oops')).toEqual({ ok: false, loi: 'json' });
  });

  it('phienBan lạ', () => {
    expect(docSaoLuu(JSON.stringify({ phienBan: 99 }))).toEqual({ ok: false, loi: 'phien-ban', chiTiet: 'phienBan 99' });
  });

  it('thiếu trường: báo đường dẫn trường bị sai', () => {
    const r = docSaoLuu(JSON.stringify({ phienBan: 1, xuatLuc: '2026-11-26T03:00:00.000Z', theTuVung: {} }));
    expect(r).toMatchObject({ ok: false, loi: 'cau-truc' });
    expect(r.ok === false && r.chiTiet).toContain('tienDo');
  });

  it('điểm ngoài 1..3 bị từ chối', () => {
    const bad = taoSaoLuu(hienTai, new Date('2026-11-26T03:00:00.000Z'));
    const json = JSON.stringify(bad).replace('"diemGanNhat":2', '"diemGanNhat":4');
    const r = docSaoLuu(json);
    expect(r).toMatchObject({ ok: false, loi: 'cau-truc' });
    expect(r.ok === false && r.chiTiet).toContain('diemGanNhat');
  });
});

describe('apDungSaoLuu', () => {
  const nhap: SaoLuu = {
    phienBan: PHIEN_BAN,
    xuatLuc: '2026-11-26T03:00:00.000Z',
    tienDo: {
      a: the('2026-11-24T00:00:00.000Z', '2026-12-01'), // mới hơn bản hiện có
      b: the('2026-11-21T00:00:00.000Z', '2026-12-02'), // cũ hơn
      c: the('2026-11-22T00:00:00.000Z', '2026-12-03'), // chỉ có trong file
    },
    theTuVung: { INP: the('2026-11-20T00:00:00.000Z', '2026-12-09') }, // bằng nhau
    caiDat: { ngonNgu: 'en', giaoDien: 'toi', phimTat: true },
  };

  it('gộp: mỗi khóa giữ bản có lần ôn cuối mới hơn, bằng nhau thì giữ bản hiện có, giữ cài đặt hiện tại', () => {
    const out = apDungSaoLuu(hienTai, nhap, 'gop');
    expect(out.tienDo.a.hanOn).toBe('2026-12-01');
    expect(out.tienDo.b.hanOn).toBe('2026-11-29');
    expect(out.tienDo.c.hanOn).toBe('2026-12-03');
    expect(out.theTuVung.INP.hanOn).toBe('2026-11-29');
    expect(out.caiDat).toEqual(CAI_DAT_MAC_DINH);
  });

  it('ghi đè: thay toàn bộ, kể cả cài đặt', () => {
    expect(apDungSaoLuu(hienTai, nhap, 'ghi-de')).toEqual({ tienDo: nhap.tienDo, theTuVung: nhap.theTuVung, caiDat: nhap.caiDat });
  });

  it('ghi đè xóa khóa cũ không có trong file', () => {
    const cu: Snapshot = { ...hienTai, tienDo: { ...hienTai.tienDo, zzz: the('2026-11-01T00:00:00.000Z') } };
    const out = apDungSaoLuu(cu, nhap, 'ghi-de');
    expect(out.tienDo).not.toHaveProperty('zzz');
    expect(Object.keys(out.tienDo).sort()).toEqual(['a', 'b', 'c']);
  });

  it('ghi đè bằng file không có cài đặt thì giữ cài đặt hiện tại', () => {
    const { caiDat: _bo, ...khongCaiDat } = nhap;
    expect(apDungSaoLuu(hienTai, khongCaiDat, 'ghi-de').caiDat).toEqual(CAI_DAT_MAC_DINH);
  });
});

describe('docText', () => {
  it('đọc Blob thành chuỗi UTF-8', async () => {
    expect(await docText(new Blob(['{"a":"ộ"}']))).toBe('{"a":"ộ"}');
  });
});
