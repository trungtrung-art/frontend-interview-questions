import { useEffect, useState } from 'react';
import { useProgress } from '../state/progress';

const TRUY_VAN = '(prefers-color-scheme: dark)';

function heThongToi(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia?.(TRUY_VAN).matches ?? false);
}

/**
 * Đang ở chế độ tối hay không: cài đặt "Tối" luôn tối, "Sáng" luôn sáng,
 * "Theo hệ thống" theo prefers-color-scheme và cập nhật khi hệ thống đổi.
 */
export function useCheDoToi(): boolean {
  const { giaoDien } = useProgress().caiDat;
  const [toiHeThong, setToiHeThong] = useState(heThongToi);
  useEffect(() => {
    const mq = window.matchMedia?.(TRUY_VAN);
    if (!mq) return;
    const doi = (e: { matches: boolean }) => setToiHeThong(e.matches);
    mq.addEventListener('change', doi);
    // Hệ thống có thể đã đổi giữa lần render đầu và lúc effect này chạy.
    setToiHeThong(mq.matches);
    return () => mq.removeEventListener('change', doi);
  }, []);
  return giaoDien === 'toi' || (giaoDien === 'he-thong' && toiHeThong);
}
