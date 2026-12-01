import { useId } from 'react';
import type { Diem } from '../lib/types';
import { cn } from './cn';
import { Kbd } from './Kbd';

const LOP_DIEM: Record<Diem, string> = {
  1: 'border-diem-chua bg-diem-chua-nhat text-diem-chua-dam',
  2: 'border-diem-tam bg-diem-tam-nhat text-diem-tam-dam',
  3: 'border-diem-chac bg-diem-chac-nhat text-diem-chac-dam',
};

/**
 * Nút chấm một mức. Tên truy cập chỉ là `nhan` (Kbd và khoảng ôn lại có aria-hidden),
 * khoảng ôn lại được đọc qua aria-describedby.
 */
export function GradeButton({
  diem,
  nhan,
  khoang,
  onClick,
}: {
  diem: Diem;
  nhan: string;
  khoang: string;
  onClick: () => void;
}) {
  const id = useId();
  return (
    <button
      type="button"
      aria-keyshortcuts={String(diem)}
      aria-describedby={id}
      onClick={onClick}
      className={cn(
        'flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-1 rounded-xl border-2 px-3 py-3 font-extrabold transition duration-150 focus-visible:transition-none hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 sm:py-4',
        LOP_DIEM[diem],
      )}
    >
      <span className="flex items-center gap-2 text-base sm:text-lg">
        <Kbd aria-hidden="true">{diem}</Kbd>
        {nhan}
      </span>
      <span id={id} aria-hidden="true" className="text-xs font-semibold">
        {khoang}
      </span>
    </button>
  );
}
