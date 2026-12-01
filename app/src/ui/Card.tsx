import type { HTMLAttributes } from 'react';
import type { Nhom } from '../../../shared/content-types';
import { cn } from './cn';
import { LOP_NHOM } from './mang-giao-dien';

export type CardTag = 'div' | 'article' | 'section' | 'li';

/** Thẻ bo tròn trên nền bề mặt. `nhom` thêm viền trái màu nhóm. Không đặt overflow để con sticky vẫn dính. */
export function Card({
  as: Tag = 'div',
  nhom,
  className,
  ...rest
}: HTMLAttributes<HTMLElement> & { as?: CardTag; nhom?: Nhom }) {
  return (
    <Tag
      className={cn(
        'rounded-2xl border border-vien/40 bg-be-mat shadow-the',
        nhom && cn('border-l-4', LOP_NHOM[nhom].vienTrai),
        className,
      )}
      {...rest}
    />
  );
}
