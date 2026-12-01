import type { ReactNode } from 'react';
import type { LoaiBangChung } from '../../../shared/content-types';
import { EV_ICON } from '../../../shared/evidence-labels';
import { cn } from './cn';

const LOP_BC: Record<LoaiBangChung, string> = {
  chay: 'border-bc-chay bg-bc-chay-nhat text-bc-chay-dam',
  nguon: 'border-bc-nguon bg-bc-nguon-nhat text-bc-nguon-dam',
  'chua-kiem': 'border-bc-chua-kiem bg-bc-chua-kiem-nhat text-bc-chua-kiem-dam',
};

/**
 * Nhãn bằng chứng dạng chip, màu theo loại. Dùng trong danh sách "Bằng chứng".
 * Nút `button.ev` nằm trong HTML của pipeline được tô cùng bộ màu bằng CSS (styles.css).
 */
export function EvidenceTag({ loai, children, className }: { loai: LoaiBangChung; children: ReactNode; className?: string }) {
  return (
    <span
      data-loai={loai}
      className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold', LOP_BC[loai], className)}
    >
      <span aria-hidden="true">{EV_ICON[loai]}</span>
      {children}
    </span>
  );
}
