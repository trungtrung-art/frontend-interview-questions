import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { createMemoryStore } from './storage/memory';
import type { ProgressStore } from './storage/store';
import { fixtureContent } from './test/fixture';
import { FIXED_NOW } from './test/render';

function renderApp(hash: string, store: ProgressStore = createMemoryStore()) {
  window.location.hash = hash;
  const user = userEvent.setup();
  render(<App content={fixtureContent()} store={store} now={() => FIXED_NOW} />);
  return user;
}

describe('App', () => {
  it('hiện trang theo hash và đổi trang khi hash đổi', async () => {
    renderApp('#/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Hôm nay' })).toBeInTheDocument();
    act(() => {
      window.location.hash = '#/cau/fx-01';
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Gõ vào ô tìm kiếm thấy khựng' })).toBeInTheDocument();
    act(() => {
      window.location.hash = '#/khong-co';
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Không tìm thấy trang.' })).toBeInTheDocument();
  });

  it('kho bộ nhớ (IndexedDB lỗi) → băng cảnh báo cố định', async () => {
    renderApp('#/');
    expect(await screen.findByRole('alert')).toHaveTextContent('Tiến độ sẽ không được lưu, hãy xuất file sao lưu');
  });

  it('kho bền → không có băng cảnh báo', async () => {
    renderApp('#/', createMemoryStore({}, true));
    await screen.findByRole('heading', { level: 1, name: 'Hôm nay' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('nút ngôn ngữ trên thanh trên đổi cả giao diện sang tiếng Anh', async () => {
    const user = renderApp('#/');
    await user.click(await screen.findByRole('button', { name: 'Đổi ngôn ngữ sang EN' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch language to VI' })).toBeInTheDocument();
  });

  it('ô tìm trên thanh trên chuyển tới #/tim', async () => {
    const user = renderApp('#/');
    const box = within(await screen.findByRole('banner')).getByRole('searchbox');
    await user.type(box, 'kafka{Enter}');
    await waitFor(() => expect(window.location.hash).toBe('#/tim?q=kafka'));
    expect(await screen.findByRole('link', { name: 'Khi nào cần Kafka thay vì một hàng đợi đơn giản' })).toBeInTheDocument();
  });

  it('thanh bên: mảng kèm tiến độ, lọc theo tầng', async () => {
    const user = renderApp('#/');
    const nav = await screen.findByRole('navigation', { name: 'Các mảng' });
    expect(within(nav).getByRole('link', { name: 'Hiệu năng' })).toHaveAttribute('href', '#/mang/hieu-nang');
    expect(within(nav).getAllByRole('listitem')).toHaveLength(3);
    expect(within(nav).getAllByText('0/1 đã học')).toHaveLength(3);
    await user.selectOptions(within(nav).getByLabelText('Tầng'), 'vung');
    expect(within(nav).getAllByRole('listitem')).toHaveLength(1);
    expect(within(nav).getByRole('link', { name: 'Backend cho frontend dev' })).toHaveAttribute(
      'href',
      '#/mang/backend?tang=vung',
    );
  });

  it('nút Menu bật/tắt thanh bên, đổi trang thì tự đóng', async () => {
    const user = renderApp('#/');
    const menu = await screen.findByRole('button', { name: 'Menu' });
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    await user.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('navigation', { name: 'Các mảng' })).toHaveAttribute('data-open', 'true');
    act(() => {
      window.location.hash = '#/cai-dat';
    });
    await waitFor(() => expect(menu).toHaveAttribute('aria-expanded', 'false'));
  });
});
