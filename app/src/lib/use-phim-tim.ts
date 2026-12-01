import { useEffect, type RefObject } from 'react';
import { useProgress } from '../state/progress';
import { dangGo } from './use-study-keys';

/**
 * Spec D1 mục 7.3: phím / đưa focus vào ô tìm nhanh. Chỉ hoạt động khi cài đặt phimTat bật
 * (WCAG 2.1.4) và bỏ qua khi đang gõ, cùng quy tắc với useStudyKeys.
 */
export function usePhimTim(oTim: RefObject<HTMLInputElement | null>): void {
  const { phimTat } = useProgress().caiDat;
  useEffect(() => {
    if (!phimTat) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || dangGo(e.target)) return;
      e.preventDefault();
      oTim.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [phimTat, oTim]);
}
