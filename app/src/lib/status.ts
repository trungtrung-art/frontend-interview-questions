import type { AreaOut, QuestionOut, Tang } from '../../../shared/content-types';
import type { TheOn } from './types';

export type TrangThai = 'chua-hoc' | 'den-han' | 'dang-hoc' | 'chac';

export const TANG_LIST: readonly Tang[] = ['sau', 'vung', 'khai-niem'];
export const TRANG_THAI_LIST: readonly TrangThai[] = ['chua-hoc', 'den-han', 'dang-hoc', 'chac'];

export function trangThai(the: TheOn | undefined, homNay: string): TrangThai {
  if (!the) return 'chua-hoc';
  if (the.hanOn <= homNay) return 'den-han';
  return the.diemGanNhat === 3 ? 'chac' : 'dang-hoc';
}

function byKey(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Các khóa đến hạn (hanOn ≤ hôm nay), hạn sớm nhất trước.
 * Chỉ xét `keys` (lấy từ nội dung hiện có) — tiến độ của câu đã bị xóa được giữ trong kho nhưng bị bỏ qua.
 */
export function denHan(keys: readonly string[], kho: Record<string, TheOn>, homNay: string): string[] {
  return keys
    .filter((k) => kho[k] !== undefined && kho[k].hanOn <= homNay)
    .sort((a, b) => byKey(kho[a].hanOn, kho[b].hanOn) || byKey(a, b));
}

export function chuaHoc(keys: readonly string[], kho: Record<string, TheOn>): string[] {
  return keys.filter((k) => kho[k] === undefined);
}

/** Thứ tự ôn: đến hạn trước, rồi tới các khóa chưa học. */
export function hangDoiOn(keys: readonly string[], kho: Record<string, TheOn>, homNay: string): string[] {
  return [...denHan(keys, kho, homNay), ...chuaHoc(keys, kho)];
}

export interface TienDoMang {
  mang: string;
  tong: number;
  daHoc: number;
  denHan: number;
  chac: number;
}

export function tienDoTheoMang(
  areas: readonly AreaOut[],
  questions: readonly QuestionOut[],
  kho: Record<string, TheOn>,
  homNay: string,
): TienDoMang[] {
  return areas.map((a) => {
    const st = questions.filter((q) => q.mang === a.id).map((q) => trangThai(kho[q.id], homNay));
    return {
      mang: a.id,
      tong: st.length,
      daHoc: st.filter((s) => s !== 'chua-hoc').length,
      denHan: st.filter((s) => s === 'den-han').length,
      chac: st.filter((s) => s === 'chac').length,
    };
  });
}

/**
 * Spec D1 mục 7.4: số câu mới (chưa có tiến độ) và số câu ôn lại (có tiến độ, đã đến hạn) của hôm nay.
 * Chỉ xét câu đang có trong nội dung.
 */
export function demHomNay(
  questions: readonly { id: string }[],
  kho: Record<string, TheOn>,
  homNay: string,
): { moi: number; onLai: number } {
  const ids = questions.map((q) => q.id);
  return { moi: chuaHoc(ids, kho).length, onLai: denHan(ids, kho, homNay).length };
}
