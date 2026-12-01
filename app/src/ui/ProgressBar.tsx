import type { Nhom } from '../../../shared/content-types';
import { cn } from './cn';
import { LOP_NHOM } from './mang-giao-dien';

/**
 * Thanh mảnh trên <progress>. Có `label` thì là progressbar có tên;
 * không có thì ẩn khỏi cây truy cập (thông tin đã có ở chữ bên cạnh).
 */
export function ProgressBar({
  value,
  max,
  nhom,
  label,
  className,
}: {
  value: number;
  max: number;
  nhom?: Nhom;
  label?: string;
  className?: string;
}) {
  return (
    <progress
      value={value}
      max={Math.max(1, max)}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        'block h-1.5 w-full appearance-none overflow-hidden rounded-full border-0 bg-be-mat-2',
        '[&::-webkit-progress-bar]:bg-be-mat-2 [&::-webkit-progress-value]:rounded-full [&::-moz-progress-bar]:rounded-full',
        nhom ? LOP_NHOM[nhom].thanh : '[&::-webkit-progress-value]:bg-thuong-hieu [&::-moz-progress-bar]:bg-thuong-hieu',
        className,
      )}
    />
  );
}
