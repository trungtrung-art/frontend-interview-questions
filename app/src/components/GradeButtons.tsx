import type { Diem } from '../lib/types';
import { useI18n } from '../state/use-i18n';

const DIEM: readonly Diem[] = [1, 2, 3];

export function GradeButtons({ onGrade }: { onGrade: (diem: Diem) => void }) {
  const { tr } = useI18n();
  return (
    <div role="group" aria-label={tr('cau.chamDiem')} className="grade">
      {DIEM.map((d) => (
        <button key={d} type="button" aria-keyshortcuts={String(d)} onClick={() => onGrade(d)}>
          <kbd aria-hidden="true">{d}</kbd> {tr(`diem.${d}` as const)}
        </button>
      ))}
    </div>
  );
}
