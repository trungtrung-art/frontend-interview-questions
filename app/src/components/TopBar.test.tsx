import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CAI_DAT_MAC_DINH } from '../lib/types';
import { createMemoryStore } from '../storage/memory';
import { renderWithApp } from '../test/render';
import { TopBar } from './TopBar';

const thanhTren = () => <TopBar menuOpen={false} onToggleMenu={() => undefined} />;

describe('TopBar', () => {
  it('phím / đưa focus vào ô tìm nhanh, không gõ ký tự / vào ô', async () => {
    const { user } = renderWithApp(thanhTren());
    const box = await screen.findByRole('searchbox', { name: 'Tìm nhanh' });
    expect(box).toHaveAttribute('aria-keyshortcuts', '/');
    await user.keyboard('/');
    expect(box).toHaveFocus();
    expect(box).toHaveValue('');
  });

  it('phimTat tắt: phím / không làm gì', async () => {
    const store = createMemoryStore({ caiDat: { ...CAI_DAT_MAC_DINH, phimTat: false } });
    const { user } = renderWithApp(thanhTren(), { store });
    const box = await screen.findByRole('searchbox', { name: 'Tìm nhanh' });
    expect(box).not.toHaveAttribute('aria-keyshortcuts');
    await user.keyboard('/');
    expect(box).not.toHaveFocus();
  });

  it('đang gõ trong ô nhập khác: / là ký tự bình thường', async () => {
    const { user } = renderWithApp(
      <>
        <input aria-label="ghi chú" />
        {thanhTren()}
      </>,
    );
    const ghiChu = await screen.findByRole('textbox', { name: 'ghi chú' });
    await user.click(ghiChu);
    await user.keyboard('a/b');
    expect(ghiChu).toHaveValue('a/b');
    expect(ghiChu).toHaveFocus();
  });

  it('huy hiệu Hôm nay: tên liên kết giữ nguyên, số câu đến hạn nằm ở phần mô tả', async () => {
    const store = createMemoryStore({
      tienDo: { 'fx-01': { soLanOn: 1, diemGanNhat: 2, khoangNgay: 3, hanOn: '2026-11-20', lichSu: [] } },
    });
    renderWithApp(thanhTren(), { store });
    expect(await screen.findByRole('link', { name: 'Hôm nay' })).toHaveAccessibleDescription('1 câu đến hạn');
  });

  it('đổi ngôn ngữ xong, focus vẫn ở nút đổi ngôn ngữ (WCAG 2.4.3)', async () => {
    const { user } = renderWithApp(thanhTren());
    await user.click(await screen.findByRole('button', { name: 'Đổi ngôn ngữ sang EN' }));
    expect(await screen.findByRole('button', { name: 'Switch language to VI' })).toHaveFocus();
  });

  it('có ô data-slot="gamification" rỗng, ẩn khi rỗng', async () => {
    const { container } = renderWithApp(thanhTren());
    await screen.findByRole('banner');
    const slot = container.querySelector('[data-slot="gamification"]');
    expect(slot).toBeEmptyDOMElement();
    expect(slot).toHaveClass('empty:hidden');
  });
});
