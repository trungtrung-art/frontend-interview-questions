import { createIdbStore } from './idb';
import { createMemoryStore } from './memory';
import type { ProgressStore } from './store';

/** Spec 6.5: IndexedDB không dùng được (lỗi hoặc treo quá timeoutMs) → kho bộ nhớ, persistent = false. */
export async function openStore(timeoutMs = 3000): Promise<ProgressStore> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      createIdbStore(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('IndexedDB không phản hồi')), timeoutMs);
      }),
    ]);
  } catch {
    return createMemoryStore();
  } finally {
    clearTimeout(timer);
  }
}
