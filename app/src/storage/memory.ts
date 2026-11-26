import { CAI_DAT_MAC_DINH, type Snapshot } from '../lib/types';
import type { ProgressStore } from './store';

/** Kho trong bộ nhớ: dự phòng khi IndexedDB lỗi, và dùng trong test giao diện. */
export function createMemoryStore(initial: Partial<Snapshot> = {}, persistent = false): ProgressStore {
  let data: Snapshot = structuredClone({ tienDo: {}, theTuVung: {}, caiDat: CAI_DAT_MAC_DINH, ...initial });
  return {
    persistent,
    async load() {
      return structuredClone(data);
    },
    async put(kho, key, value) {
      const target = kho === 'tien-do' ? data.tienDo : data.theTuVung;
      target[key] = structuredClone(value);
    },
    async putSettings(caiDat) {
      data.caiDat = { ...caiDat };
    },
    async replaceAll(s) {
      data = structuredClone(s);
    },
  };
}
