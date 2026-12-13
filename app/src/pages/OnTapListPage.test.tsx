import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CAI_DAT_MAC_DINH } from '../lib/types';
import { createMemoryStore } from '../storage/memory';
import { renderWithApp } from '../test/render';
import { OnTapListPage } from './OnTapListPage';

describe('OnTapListPage', () => {
  it('liệt kê các mảng có trang ôn theo thứ tự mảng, kèm số mục', async () => {
    renderWithApp(<OnTapListPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Trang ôn' })).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByRole('link', { name: 'Ôn nhanh: Hiệu năng' })).toHaveAttribute('href', '#/on-tap/hieu-nang');
    expect(items[0]).toHaveTextContent('Hiệu năng · 2 mục');
    expect(within(items[1]).getByRole('link', { name: 'Ôn nhanh: Backend' })).toHaveAttribute('href', '#/on-tap/backend');
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('tiếng Anh: nhãn tiếng Anh và dòng báo nội dung chỉ có tiếng Việt', async () => {
    renderWithApp(<OnTapListPage />, { store: createMemoryStore({ caiDat: { ...CAI_DAT_MAC_DINH, ngonNgu: 'en' } }) });
    expect(await screen.findByRole('heading', { level: 1, name: 'Review pages' })).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent('only available in Vietnamese');
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Performance · 2 sections');
  });
});
