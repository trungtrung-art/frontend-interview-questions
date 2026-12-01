import { screen } from '@testing-library/react';
import { lazy, Suspense, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CAI_DAT_MAC_DINH } from '../lib/types';
import { createMemoryStore } from '../storage/memory';
import { renderWithApp } from '../test/render';
import { PageErrorBoundary } from './PageErrorBoundary';

function Boom(): never {
  throw new Error('trang hỏng');
}

// React ghi lỗi bị boundary bắt ra console.error; tắt để log test gọn.
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('PageErrorBoundary', () => {
  it('trang ném lỗi khi render → thông báo đã dịch + nút tải lại gọi onReload', async () => {
    const onReload = vi.fn();
    const { user } = renderWithApp(
      <PageErrorBoundary onReload={onReload}>
        <Boom />
      </PageErrorBoundary>,
      { store: createMemoryStore({}, true) },
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Không mở được trang này' })).toBeInTheDocument();
    expect(screen.queryByText(/tải lại sẽ mất tiến độ/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Tải lại trang' }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('chunk của trang lười tải hỏng → cũng hiện thông báo, không trắng trang', async () => {
    const Hong = lazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module')));
    renderWithApp(
      <PageErrorBoundary onReload={() => undefined}>
        <Suspense fallback={<p>Đang tải…</p>}>
          <Hong />
        </Suspense>
      </PageErrorBoundary>,
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Không mở được trang này' })).toBeInTheDocument();
  });

  it('tiếng Anh, và nhắc xuất sao lưu khi tiến độ chỉ nằm trong bộ nhớ', async () => {
    renderWithApp(
      <PageErrorBoundary onReload={() => undefined}>
        <Boom />
      </PageErrorBoundary>,
      { store: createMemoryStore({ caiDat: { ...CAI_DAT_MAC_DINH, ngonNgu: 'en' } }) },
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'This page could not be opened' })).toBeInTheDocument();
    expect(screen.getByText(/reloading will lose this session's progress/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();
  });

  it('đổi key (đổi trang) → xóa lỗi, hiện trang mới', async () => {
    function Harness() {
      const [k, setK] = useState(0);
      return (
        <>
          <button type="button" onClick={() => setK(1)}>
            Sang trang khác
          </button>
          <PageErrorBoundary key={k} onReload={() => undefined}>
            {k === 0 ? <Boom /> : <h1>Trang mới</h1>}
          </PageErrorBoundary>
        </>
      );
    }
    const { user } = renderWithApp(<Harness />);
    await screen.findByRole('heading', { level: 1, name: 'Không mở được trang này' });
    await user.click(screen.getByRole('button', { name: 'Sang trang khác' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Trang mới' })).toBeInTheDocument();
  });
});
