import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export type BienTheCallout = 'bay' | 'tra-loi-mau';

const LOP: Record<BienTheCallout, string> = {
  bay: 'border-diem-chua bg-diem-chua-nhat',
  'tra-loi-mau': 'border-thuong-hieu bg-thuong-hieu-nhat',
};

/** Hộp nổi bật cho mục "Bẫy" và "Trả lời mẫu 60 giây" (spec mục 6.2). */
export function Callout({
  as: Tag = 'div',
  bienThe,
  className,
  ...rest
}: HTMLAttributes<HTMLElement> & { as?: 'div' | 'section'; bienThe: BienTheCallout }) {
  return <Tag data-callout={bienThe} className={cn('rounded-2xl border-l-4 p-4 md:p-5', LOP[bienThe], className)} {...rest} />;
}
