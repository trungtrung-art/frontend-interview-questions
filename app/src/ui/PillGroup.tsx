import type { ReactNode } from 'react';
import { cn } from './cn';

export interface PillOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Ngôn ngữ của nhãn, ví dụ "English" trong giao diện tiếng Việt. */
  lang?: string;
}

/**
 * Nhóm radio dạng viên thuốc (spec mục 6, 7.1). Radio phủ lên viên thuốc với opacity-0:
 * ẩn khỏi mắt nhưng vẫn focus được; vòng focus vẽ trên viên thuốc qua `peer-focus-visible`.
 */
export function PillGroup<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
  className,
}: {
  legend: ReactNode;
  name: string;
  value: T;
  options: readonly PillOption<T>[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <fieldset className={cn('m-0 min-w-0 border-0 p-0', className)}>
      <legend className="mb-2 p-0 text-sm font-semibold text-chu-phu">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={`${name}-${o.value}`} className="relative inline-flex">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
              className="peer absolute inset-0 m-0 size-full cursor-pointer appearance-none opacity-0"
            />
            <span
              lang={o.lang}
              className="pointer-events-none rounded-full border border-vien bg-be-mat px-3 py-1 text-sm font-semibold text-chu transition-colors duration-150 peer-hover:border-thuong-hieu peer-checked:border-thuong-hieu peer-checked:bg-thuong-hieu peer-checked:text-tren-thuong-hieu peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-thuong-hieu peer-focus-visible:transition-none"
            >
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
