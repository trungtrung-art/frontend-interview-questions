import { lenLich } from '../lib/scheduler';
import type { Diem, TheOn } from '../lib/types';
import { useProgress } from '../state/progress';
import { useI18n } from '../state/use-i18n';
import { cn } from '../ui/cn';
import { GradeButton } from '../ui/GradeButton';

const DIEM: readonly Diem[] = [1, 2, 3];

/**
 * 3 nút tự chấm. Mỗi nút hiện khoảng ôn lại tính bằng lenLich() từ trạng thái hiện tại `cu`.
 * `sticky`: dính đáy màn hình (spec D1 mục 7.2). Khi nào hiện/ẩn vẫn do trang quyết định như trước.
 */
export function GradeButtons({
  onGrade,
  cu,
  sticky = false,
}: {
  onGrade: (diem: Diem) => void;
  cu: TheOn | undefined;
  sticky?: boolean;
}) {
  const { tr } = useI18n();
  const { now } = useProgress();
  const luc = now();
  return (
    <div
      role="group"
      aria-label={tr('cau.chamDiem')}
      className={cn(
        'flex gap-2 sm:gap-3',
        sticky &&
          'sticky bottom-0 z-20 -mx-4 mt-8 rounded-t-2xl border-t border-vien/40 bg-be-mat px-4 py-3 shadow-noi md:-mx-8 md:px-8',
      )}
    >
      {DIEM.map((d) => (
        <GradeButton
          key={d}
          diem={d}
          nhan={tr(`diem.${d}` as const)}
          khoang={tr('diem.khoang', { n: lenLich(cu, d, luc).khoangNgay })}
          onClick={() => onGrade(d)}
        />
      ))}
    </div>
  );
}
