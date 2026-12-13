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

  it('route trang ôn: danh sách, trang của mảng, tiêu đề tab', async () => {
    renderApp('#/on-tap');
    expect(await screen.findByRole('heading', { level: 1, name: 'Trang ôn' })).toBeInTheDocument();
    act(() => {
      window.location.hash = '#/on-tap/hieu-nang';
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Ôn nhanh: Hiệu năng' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Ôn nhanh: Hiệu năng · Ôn phỏng vấn Senior Frontend'));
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
    await user.click(within(nav).getByRole('radio', { name: 'Vững' }));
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

  it('aria-current="page" trên liên kết của trang hiện tại (thanh trên và thanh bên)', async () => {
    renderApp('#/cai-dat');
    const top = await screen.findByRole('navigation', { name: 'Điều hướng chính' });
    expect(within(top).getByRole('link', { name: 'Cài đặt' })).toHaveAttribute('aria-current', 'page');
    expect(within(top).getByRole('link', { name: 'Hôm nay' })).not.toHaveAttribute('aria-current');
    act(() => {
      window.location.hash = '#/mang/hieu-nang';
    });
    const nav = screen.getByRole('navigation', { name: 'Các mảng' });
    await waitFor(() => expect(within(nav).getByRole('link', { name: 'Hiệu năng' })).toHaveAttribute('aria-current', 'page'));
    expect(within(nav).getByRole('link', { name: 'Backend cho frontend dev' })).not.toHaveAttribute('aria-current');
    // đang ở một câu: mảng chứa câu đó là current
    const mang = fixtureContent().areaById.get(fixtureContent().questionById.get('fx-01')!.mang)!;
    act(() => {
      window.location.hash = '#/cau/fx-01';
    });
    await waitFor(() => expect(within(nav).getByRole('link', { name: mang.vi })).toHaveAttribute('aria-current', 'page'));
  });

  it('menu: Escape đóng và trả focus về nút Menu', async () => {
    const user = renderApp('#/');
    const menu = await screen.findByRole('button', { name: 'Menu' });
    await user.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    expect(menu).toHaveFocus();
  });

  it('menu: bấm liên kết tới đúng trang hiện tại cũng đóng menu', async () => {
    const user = renderApp('#/mang/hieu-nang');
    const menu = await screen.findByRole('button', { name: 'Menu' });
    await user.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    await user.click(within(screen.getByRole('navigation', { name: 'Các mảng' })).getByRole('link', { name: 'Hiệu năng' }));
    expect(menu).toHaveAttribute('aria-expanded', 'false');
  });

  it('đổi trang: document.title theo trang và ngôn ngữ', async () => {
    const user = renderApp('#/cai-dat');
    await waitFor(() => expect(document.title).toBe('Cài đặt · Ôn phỏng vấn Senior Frontend'));
    act(() => {
      window.location.hash = '#/cau/fx-01';
    });
    await waitFor(() => expect(document.title).toBe('Gõ vào ô tìm kiếm thấy khựng · Ôn phỏng vấn Senior Frontend'));
    await user.click(screen.getByRole('button', { name: 'Đổi ngôn ngữ sang EN' }));
    await waitFor(() => expect(document.title).toMatch(/ · Senior Frontend Interview Prep$/));
  });

  it('đổi trang: focus chuyển sang h1 (không làm vậy lúc tải đầu)', async () => {
    renderApp('#/');
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Hôm nay' });
    expect(h1).not.toHaveFocus();
    act(() => {
      window.location.hash = '#/cai-dat';
    });
    const h2 = await screen.findByRole('heading', { level: 1, name: 'Cài đặt' });
    await waitFor(() => expect(h2).toHaveFocus());
    expect(h2).toHaveAttribute('tabindex', '-1');
  });

  it('gõ trong ô tìm của trang Tìm không bị cướp focus; hai ô tìm có tên khác nhau', async () => {
    const user = renderApp('#/tim');
    const box = await screen.findByRole('searchbox', { name: 'Tìm câu hỏi' });
    expect(screen.getByRole('search', { name: 'Tìm nhanh' })).toBeInTheDocument();
    expect(screen.getByRole('search', { name: 'Tìm câu hỏi' })).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByRole('searchbox', { name: 'Tìm nhanh' })).toBeInTheDocument();
    await user.type(box, 'kaf');
    expect(box).toHaveFocus();
  });
});
