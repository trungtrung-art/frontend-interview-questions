import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ngayDiaPhuong } from '../lib/dates';
import { t } from '../lib/i18n';
import { createMemoryStore } from '../storage/memory';
import { lenLich } from '../lib/scheduler';
import type { CaiDat, Diem, Snapshot, TheOn } from '../lib/types';
import type { KhoOn, ProgressStore } from '../storage/store';

export interface ProgressValue {
  /** false: đang dùng kho bộ nhớ → App hiện băng cảnh báo. */
  persistent: boolean;
  tienDo: Record<string, TheOn>;
  theTuVung: Record<string, TheOn>;
  caiDat: CaiDat;
  /** YYYY-MM-DD theo giờ địa phương. */
  homNay: string;
  now: () => Date;
  chamCau(id: string, diem: Diem, maBam: string): Promise<TheOn>;
  chamThe(term: string, diem: Diem): Promise<TheOn>;
  doiCaiDat(patch: Partial<CaiDat>): Promise<void>;
  /** Ghi kho trước; chỉ cập nhật state khi ghi thành công. */
  thayToanBo(s: Snapshot): Promise<void>;
  snapshot(): Snapshot;
}

/** Trước khi đọc được cài đặt: theo ngôn ngữ trình duyệt. */
function ngonNguTrinhDuyet(): 'vi' | 'en' {
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('vi') ? 'vi' : 'en';
}

const ProgressContext = createContext<ProgressValue | null>(null);
const systemNow = () => new Date();

export function ProgressProvider({
  store,
  now = systemNow,
  children,
}: {
  store: ProgressStore;
  now?: () => Date;
  children: ReactNode;
}) {
  const [data, setData] = useState<Snapshot | null>(null);
  /** true sau khi một lần ghi kho thất bại: điểm vẫn giữ trong bộ nhớ nhưng không được lưu. */
  const [ghiLoi, setGhiLoi] = useState(false);
  /** Tăng khi cần tính lại "hôm nay" (tab hiện lại, lấy focus, qua nửa đêm). */
  const [tick, setTick] = useState(0);
  /** Bản mới nhất, đọc được ngay trong callback (state của React chỉ đổi ở lần render sau). */
  const latest = useRef<Snapshot | null>(null);

  const commit = useCallback((next: Snapshot) => {
    latest.current = next;
    setData(next);
  }, []);

  useEffect(() => {
    let alive = true;
    store.load().then(
      (s) => {
        if (alive) commit(s);
      },
      async () => {
        // Không đọc được kho: vẫn cho dùng app với dữ liệu trống và báo là không được lưu.
        const trong = await createMemoryStore().load();
        if (!alive) return;
        setGhiLoi(true);
        commit(trong);
      },
    );
    return () => {
      alive = false;
    };
  }, [store, commit]);

  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    const onVisible = () => {
      if (document.visibilityState === 'visible') bump();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', bump);
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const d = now();
      const nuaDem = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
      timer = setTimeout(() => {
        bump();
        schedule();
      }, Math.max(1000, nuaDem - d.getTime() + 1000));
    };
    schedule();
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', bump);
      clearTimeout(timer);
    };
  }, [now]);

  const ngonNgu = data?.caiDat.ngonNgu;
  const giaoDien = data?.caiDat.giaoDien;
  useEffect(() => {
    const root = document.documentElement;
    if (ngonNgu) root.lang = ngonNgu;
    if (!giaoDien || giaoDien === 'he-thong') root.removeAttribute('data-theme');
    else root.dataset.theme = giaoDien;
  }, [ngonNgu, giaoDien]);

  const cham = useCallback(
    async (kho: KhoOn, key: string, diem: Diem, maBam?: string): Promise<TheOn> => {
      const cur = latest.current!;
      const cu = kho === 'tien-do' ? cur.tienDo[key] : cur.theTuVung[key];
      const lich = lenLich(cu, diem, now());
      const moi: TheOn = maBam === undefined ? lich : { ...lich, maBamDaOn: maBam };
      commit(
        kho === 'tien-do'
          ? { ...cur, tienDo: { ...cur.tienDo, [key]: moi } }
          : { ...cur, theTuVung: { ...cur.theTuVung, [key]: moi } },
      );
      try {
        await store.put(kho, key, moi);
      } catch {
        setGhiLoi(true);
      }
      return moi;
    },
    [store, now, commit],
  );

  const chamCau = useCallback((id: string, diem: Diem, maBam: string) => cham('tien-do', id, diem, maBam), [cham]);
  const chamThe = useCallback((term: string, diem: Diem) => cham('the-tu-vung', term, diem), [cham]);

  const doiCaiDat = useCallback(
    async (patch: Partial<CaiDat>) => {
      const cur = latest.current!;
      const caiDat = { ...cur.caiDat, ...patch };
      commit({ ...cur, caiDat });
      try {
        await store.putSettings(caiDat);
      } catch {
        setGhiLoi(true);
      }
    },
    [store, commit],
  );

  const thayToanBo = useCallback(
    async (s: Snapshot) => {
      await store.replaceAll(s);
      commit(s);
    },
    [store, commit],
  );

  const snapshot = useCallback(() => latest.current!, []);

  const value = useMemo<ProgressValue | null>(
    () =>
      data && {
        persistent: store.persistent && !ghiLoi,
        tienDo: data.tienDo,
        theTuVung: data.theTuVung,
        caiDat: data.caiDat,
        homNay: ngayDiaPhuong(now()),
        now,
        chamCau,
        chamThe,
        doiCaiDat,
        thayToanBo,
        snapshot,
      },
    [data, store, ghiLoi, tick, now, chamCau, chamThe, doiCaiDat, thayToanBo, snapshot],
  );

  if (!value) return <p role="status">{t(ngonNguTrinhDuyet(), 'chung.dangTai')}</p>;
  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress(): ProgressValue {
  const p = useContext(ProgressContext);
  if (!p) throw new Error('useProgress phải được gọi bên trong <ProgressProvider>');
  return p;
}
