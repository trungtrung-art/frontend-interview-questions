import type { CaiDat, Snapshot, TheOn } from '../lib/types';

/** Hai kho có cùng cấu trúc TheOn (spec 6.4). Kho thứ ba, cai-dat, có hàm riêng. */
export type KhoOn = 'tien-do' | 'the-tu-vung';

export interface ProgressStore {
  /** false khi đang dùng kho bộ nhớ: tải lại trang là mất dữ liệu. */
  readonly persistent: boolean;
  load(): Promise<Snapshot>;
  put(kho: KhoOn, key: string, value: TheOn): Promise<void>;
  putSettings(caiDat: CaiDat): Promise<void>;
  /** Thay toàn bộ ba kho trong một lần (dùng khi nhập sao lưu). */
  replaceAll(s: Snapshot): Promise<void>;
}
