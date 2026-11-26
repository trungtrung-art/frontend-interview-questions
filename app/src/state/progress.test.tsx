import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryStore } from '../storage/memory';
import { renderWithApp } from '../test/render';
import { useProgress } from './progress';
import { useI18n } from './use-i18n';

function Probe() {
  const p = useProgress();
  const { tr } = useI18n();
  return (
    <div>
      <p>{tr('nav.homNay')}</p>
      <p>hom-nay:{p.homNay}</p>
      <p>persistent:{String(p.persistent)}</p>
      <p>han:{p.tienDo['fx-01']?.hanOn ?? '-'}</p>
      <button type="button" onClick={() => void p.chamCau('fx-01', 3, 'abc')}>cham</button>
      <button type="button" onClick={() => void p.doiCaiDat({ ngonNgu: 'en', giaoDien: 'toi' })}>doi</button>
    </div>
  );
}

describe('ProgressProvider', () => {
  it('hiện "Đang tải…" tới khi nạp xong kho', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('vi-VN');
    renderWithApp(<Probe />);
    expect(screen.getByRole('status')).toHaveTextContent('Đang tải…');
    expect(await screen.findByText('hom-nay:2026-11-26')).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it('trình duyệt tiếng Anh thì chữ đang tải là tiếng Anh', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US');
    renderWithApp(<Probe />);
    expect(screen.getByRole('status')).not.toHaveTextContent('Đang tải');
    expect(await screen.findByText('hom-nay:2026-11-26')).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it('đọc tiến độ có sẵn trong kho', async () => {
    const store = createMemoryStore({
      tienDo: { 'fx-01': { soLanOn: 1, diemGanNhat: 1, khoangNgay: 1, hanOn: '2026-11-27', lichSu: [] } },
    });
    renderWithApp(<Probe />, { store });
    expect(await screen.findByText('han:2026-11-27')).toBeInTheDocument();
  });

  it('chamCau: cập nhật state, ghi kho kèm maBamDaOn', async () => {
    const { store, user } = renderWithApp(<Probe />);
    await user.click(await screen.findByRole('button', { name: 'cham' }));
    expect(await screen.findByText('han:2026-12-03')).toBeInTheDocument();
    await waitFor(async () =>
      expect((await store.load()).tienDo['fx-01']).toMatchObject({ hanOn: '2026-12-03', maBamDaOn: 'abc', soLanOn: 1 }),
    );
  });

  it('doiCaiDat: đổi ngôn ngữ và giao diện, đặt thuộc tính trên <html>, ghi kho', async () => {
    const { store, user } = renderWithApp(<Probe />);
    await user.click(await screen.findByRole('button', { name: 'doi' }));
    expect(await screen.findByText('Today')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dataset.theme).toBe('toi');
    await waitFor(async () => expect((await store.load()).caiDat).toEqual({ ngonNgu: 'en', giaoDien: 'toi', phimTat: true }));
  });

  it('ghi kho thất bại: giữ điểm trong bộ nhớ, persistent chuyển false, không có unhandled rejection', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (e: unknown) => unhandled.push(e);
    process.on('unhandledRejection', onUnhandled);
    try {
      const store = {
        ...createMemoryStore(),
        persistent: true,
        put: () => Promise.reject(new Error('QuotaExceededError')),
      };
      const { user } = renderWithApp(<Probe />, { store });
      expect(await screen.findByText('persistent:true')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'cham' }));
      expect(await screen.findByText('han:2026-12-03')).toBeInTheDocument();
      expect(await screen.findByText('persistent:false')).toBeInTheDocument();
      await new Promise((r) => setTimeout(r, 20));
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('homNay làm mới khi tab hiện lại sau nửa đêm', async () => {
    let clock = new Date(2026, 10, 26, 23, 50);
    renderWithApp(<Probe />, { now: () => clock });
    expect(await screen.findByText('hom-nay:2026-11-26')).toBeInTheDocument();
    clock = new Date(2026, 10, 27, 0, 5);
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await screen.findByText('hom-nay:2026-11-27')).toBeInTheDocument();
    delete (document as { visibilityState?: unknown }).visibilityState;
  });

  it('store.load lỗi: vẫn hiện app, persistent false', async () => {
    const store = { ...createMemoryStore(), persistent: true, load: () => Promise.reject(new Error('boom')) };
    renderWithApp(<Probe />, { store });
    expect(await screen.findByText('persistent:false')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
