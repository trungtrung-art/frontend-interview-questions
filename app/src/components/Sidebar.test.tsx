import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithApp } from '../test/render';
import { Sidebar } from './Sidebar';

describe('Sidebar', () => {
  it('chia mảng theo 3 nhóm, mỗi nhóm là một danh sách có nhãn', async () => {
    renderWithApp(<Sidebar open={false} />);
    const nav = await screen.findByRole('navigation', { name: 'Các mảng' });
    expect(within(nav).getByRole('list', { name: 'Lõi frontend' })).toHaveTextContent('Hiệu năng');
    expect(within(nav).getByRole('list', { name: 'Ngoài frontend' })).toHaveTextContent('Backend cho frontend dev');
    expect(within(nav).getByRole('list', { name: 'AI và senior' })).toHaveTextContent('Xây tính năng AI');
  });

  it('có mục "Trang ôn" dẫn tới danh sách trang ôn, kèm số trang', async () => {
    window.location.hash = '#/on-tap';
    renderWithApp(<Sidebar open={false} />);
    const nav = await screen.findByRole('navigation', { name: 'Các mảng' });
    const link = within(nav).getByRole('link', { name: /Trang ôn/ });
    expect(link).toHaveAttribute('href', '#/on-tap');
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link).toHaveTextContent('Trang ôn2');
  });

  it('bộ lọc tầng là nhóm radio có legend; phím mũi tên đổi lựa chọn và lọc mảng', async () => {
    const { user } = renderWithApp(<Sidebar open={false} />);
    const nhom = await screen.findByRole('group', { name: 'Tầng' });
    const tatCa = within(nhom).getByRole('radio', { name: 'Tất cả' });
    expect(tatCa).toBeChecked();
    await user.click(tatCa);
    await user.keyboard('{ArrowRight}');
    expect(within(nhom).getByRole('radio', { name: 'Sâu' })).toBeChecked();
    expect(screen.queryByRole('link', { name: 'Backend cho frontend dev' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Ngoài frontend' })).toBeNull();
  });
});
