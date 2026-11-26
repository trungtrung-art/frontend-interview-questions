import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAI_DAT_MAC_DINH, type Snapshot, type TheOn } from '../lib/types';
import { createIdbStore } from './idb';
import { createMemoryStore } from './memory';
import { openStore } from './open';
import type { ProgressStore } from './store';

const the = (hanOn: string): TheOn => ({
  soLanOn: 1,
  diemGanNhat: 2,
  khoangNgay: 3,
  hanOn,
  lichSu: [{ thoiDiem: '2026-11-26T02:00:00.000Z', diem: 2 }],
});

let n = 0;
const impls: [string, () => Promise<ProgressStore>][] = [
  ['bộ nhớ', async () => createMemoryStore()],
  ['IndexedDB', () => createIdbStore(`test-${++n}`)],
];

describe.each(impls)('kho %s', (_ten, make) => {
  it('kho mới: rỗng, cài đặt mặc định', async () => {
    const s = await make();
    expect(await s.load()).toEqual({ tienDo: {}, theTuVung: {}, caiDat: CAI_DAT_MAC_DINH });
  });

  it('put rồi load, hai kho tách biệt', async () => {
    const s = await make();
    await s.put('tien-do', 'fx-01', the('2026-11-27'));
    await s.put('the-tu-vung', 'INP', the('2026-11-29'));
    const d = await s.load();
    expect(d.tienDo).toEqual({ 'fx-01': the('2026-11-27') });
    expect(d.theTuVung).toEqual({ INP: the('2026-11-29') });
  });

  it('putSettings', async () => {
    const s = await make();
    await s.putSettings({ ngonNgu: 'en', giaoDien: 'toi', phimTat: true });
    expect((await s.load()).caiDat).toEqual({ ngonNgu: 'en', giaoDien: 'toi', phimTat: true });
  });

  it('replaceAll xóa dữ liệu cũ và ghi dữ liệu mới', async () => {
    const s = await make();
    await s.put('tien-do', 'cu', the('2026-11-27'));
    const moi: Snapshot = { tienDo: { moi: the('2026-12-01') }, theTuVung: {}, caiDat: { ngonNgu: 'en', giaoDien: 'sang', phimTat: true } };
    await s.replaceAll(moi);
    expect(await s.load()).toEqual(moi);
  });

  it('load trả về bản sao: sửa kết quả không làm đổi kho', async () => {
    const s = await make();
    await s.put('tien-do', 'a', the('2026-11-27'));
    const d = await s.load();
    d.tienDo.a.hanOn = 'sua';
    expect((await s.load()).tienDo.a.hanOn).toBe('2026-11-27');
  });
});

describe('createIdbStore', () => {
  it('dữ liệu còn sau khi mở lại', async () => {
    const a = await createIdbStore('test-mo-lai');
    await a.put('tien-do', 'fx-01', the('2026-11-27'));
    const b = await createIdbStore('test-mo-lai');
    expect(b.persistent).toBe(true);
    expect((await b.load()).tienDo['fx-01'].hanOn).toBe('2026-11-27');
  });
});

describe('openStore', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('IndexedDB dùng được → kho bền', async () => {
    expect((await openStore()).persistent).toBe(true);
  });

  it('IndexedDB lỗi → kho bộ nhớ với persistent = false, vẫn ghi đọc được', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const s = await openStore();
    expect(s.persistent).toBe(false);
    await s.put('tien-do', 'a', the('2026-11-27'));
    expect(Object.keys((await s.load()).tienDo)).toEqual(['a']);
  });
});

describe('openStore: IndexedDB treo', () => {
  afterEach(() => {
    vi.doUnmock('./idb');
    vi.resetModules();
  });

  it('quá thời gian chờ → kho bộ nhớ với persistent = false, vẫn ghi đọc được', async () => {
    vi.resetModules();
    vi.doMock('./idb', () => ({ createIdbStore: () => new Promise(() => {}) }));
    const { openStore: openTreo } = await import('./open');
    const s = await openTreo(50);
    expect(s.persistent).toBe(false);
    await s.put('tien-do', 'a', the('2026-11-27'));
    expect(Object.keys((await s.load()).tienDo)).toEqual(['a']);
  });
});
