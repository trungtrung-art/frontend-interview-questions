import { useEffect } from 'react';
import { useProgress } from '../state/progress';
import type { Diem } from './types';

const NHAP = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const NUT = new Set(['BUTTON', 'A', 'SUMMARY']);

function tagOf(t: EventTarget | null): string {
  return t instanceof HTMLElement ? t.tagName : '';
}

/** Đang gõ chữ: input, textarea, select hoặc phần tử contenteditable. Phím tắt một phím phải bỏ qua. */
export function dangGo(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.isContentEditable || NHAP.has(t.tagName));
}

export interface StudyKeys {
  revealed: boolean;
  onReveal: () => void;
  onGrade: (diem: Diem) => void;
  enabled: boolean;
}

/**
 * Spec 6.2: Space hiện đáp án; 1, 2, 3 chấm (chỉ sau khi đã hiện).
 * Bỏ qua khi đang gõ chữ. Space trên nút/link để trình duyệt tự xử lý (bấm nút đó).
 */
export function useStudyKeys({ revealed, onReveal, onGrade, enabled }: StudyKeys): void {
  const { phimTat } = useProgress().caiDat;
  const bat = enabled && phimTat;
  useEffect(() => {
    if (!bat) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || dangGo(e.target)) return;
      if (e.key === ' ' && !revealed && !NUT.has(tagOf(e.target))) {
        e.preventDefault();
        onReveal();
      } else if (revealed && (e.key === '1' || e.key === '2' || e.key === '3')) {
        e.preventDefault();
        onGrade(Number(e.key) as Diem);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [revealed, onReveal, onGrade, bat]);
}
