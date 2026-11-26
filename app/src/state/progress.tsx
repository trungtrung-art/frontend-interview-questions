import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ngayDiaPhuong } from '../lib/dates';
import { t } from '../lib/i18n';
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
  /** Bản mới nhất, đọc được ngay trong callback (state của React chỉ đổi ở lần render sau). */
  const latest = useRef<Snapshot | null>(null);

  const commit = useCallback((next: Snapshot) => {
    latest.current = next;
    setData(next);
  }, []);

  useEffect(() => {
    let alive = true;
    void store.load().then((s) => {
      if (alive) commit(s);
    });
    return () => {
      alive = false;
    };
  }, [store, commit]);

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
    [data, store, ghiLoi, now, chamCau, chamThe, doiCaiDat, thayToanBo, snapshot],
  );

  if (!value) return <p role="status">{t('vi', 'chung.dangTai')}</p>;
  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress(): ProgressValue {
  const p = useContext(ProgressContext);
  if (!p) throw new Error('useProgress phải được gọi bên trong <ProgressProvider>');
  return p;
}
