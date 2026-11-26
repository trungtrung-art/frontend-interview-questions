import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { CAI_DAT_MAC_DINH, type CaiDat, type TheOn } from '../lib/types';
import type { KhoOn, ProgressStore } from './store';

interface OnTapDB extends DBSchema {
  'tien-do': { key: string; value: TheOn };
  'the-tu-vung': { key: string; value: TheOn };
  'cai-dat': { key: string; value: CaiDat };
}

export const DB_NAME = 'on-tap';
const KHOA_CAI_DAT = 'chung';

async function readAll(db: IDBPDatabase<OnTapDB>, kho: KhoOn): Promise<Record<string, TheOn>> {
  const tx = db.transaction(kho);
  const [keys, values] = await Promise.all([tx.store.getAllKeys(), tx.store.getAll(), tx.done]);
  return Object.fromEntries(keys.map((k, i) => [k, values[i]]));
}

export async function createIdbStore(name: string = DB_NAME): Promise<ProgressStore> {
  const db = await openDB<OnTapDB>(name, 1, {
    upgrade(d) {
      d.createObjectStore('tien-do');
      d.createObjectStore('the-tu-vung');
      d.createObjectStore('cai-dat');
    },
  });

  return {
    persistent: true,
    async load() {
      const [tienDo, theTuVung, caiDat] = await Promise.all([
        readAll(db, 'tien-do'),
        readAll(db, 'the-tu-vung'),
        db.get('cai-dat', KHOA_CAI_DAT),
      ]);
      return { tienDo, theTuVung, caiDat: { ...CAI_DAT_MAC_DINH, ...caiDat } };
    },
    async put(kho, key, value) {
      await db.put(kho, value, key);
    },
    async putSettings(caiDat) {
      await db.put('cai-dat', caiDat, KHOA_CAI_DAT);
    },
    async replaceAll(s) {
      const tx = db.transaction(['tien-do', 'the-tu-vung', 'cai-dat'], 'readwrite');
      const td = tx.objectStore('tien-do');
      const tv = tx.objectStore('the-tu-vung');
      const cd = tx.objectStore('cai-dat');
      await Promise.all([
        td.clear(),
        tv.clear(),
        cd.clear(),
        ...Object.entries(s.tienDo).map(([k, v]) => td.put(v, k)),
        ...Object.entries(s.theTuVung).map(([k, v]) => tv.put(v, k)),
        cd.put(s.caiDat, KHOA_CAI_DAT),
        tx.done,
      ]);
    },
  };
}
