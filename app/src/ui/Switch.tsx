import { useId, type ReactNode } from 'react';

/**
 * Checkbox hiển thị dạng công tắc. Role vẫn là checkbox (spec mục 6).
 * `moTa` hiện dưới nhãn và được đọc qua aria-describedby.
 */
export function Switch({
  label,
  checked,
  onChange,
  moTa,
  className,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  moTa?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const moTaId = `${id}-mo-ta`;
  return (
    <div className={className}>
      <label className="relative inline-flex cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-describedby={moTa ? moTaId : undefined}
          className="peer absolute inset-0 m-0 size-full cursor-pointer appearance-none opacity-0"
        />
        <span
          aria-hidden="true"
          className="relative h-6 w-11 shrink-0 rounded-full border-2 border-vien bg-be-mat-2 transition-colors duration-150 after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-chu-phu after:transition-transform after:duration-150 peer-checked:border-thuong-hieu peer-checked:bg-thuong-hieu peer-checked:after:translate-x-5 peer-checked:after:bg-tren-thuong-hieu peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-thuong-hieu peer-focus-visible:transition-none"
        />
        <span className="font-semibold">{label}</span>
      </label>
      {moTa && (
        <p id={moTaId} className="mt-1 pl-14 text-sm text-chu-phu">
          {moTa}
        </p>
      )}
    </div>
  );
}
