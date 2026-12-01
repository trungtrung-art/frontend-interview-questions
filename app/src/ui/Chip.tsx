import type { ComponentPropsWithRef } from 'react';
import type { Nhom } from '../../../shared/content-types';
import { cn } from './cn';
import { LOP_NHOM } from './mang-giao-dien';

export type MauChip = Nhom | 'chua' | 'tam' | 'chac' | 'xam' | 'xanh' | 'thuong-hieu';

const MAU_CHIP: Record<MauChip, string> = {
  'loi-frontend': LOP_NHOM['loi-frontend'].chip,
  'ngoai-frontend': LOP_NHOM['ngoai-frontend'].chip,
  'ai-senior': LOP_NHOM['ai-senior'].chip,
  chua: 'bg-diem-chua-nhat text-diem-chua-dam',
  tam: 'bg-diem-tam-nhat text-diem-tam-dam',
  chac: 'bg-diem-chac-nhat text-diem-chac-dam',
  xam: 'bg-bc-chua-kiem-nhat text-bc-chua-kiem-dam',
  xanh: 'bg-bc-nguon-nhat text-bc-nguon-dam',
  'thuong-hieu': 'bg-thuong-hieu-nhat text-thuong-hieu',
};

/** Nhãn nhỏ dạng viên thuốc: màu nhóm mảng hoặc màu trạng thái. */
export function Chip({ mau = 'xam', className, ...rest }: ComponentPropsWithRef<'span'> & { mau?: MauChip }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', MAU_CHIP[mau], className)}
      {...rest}
    />
  );
}
