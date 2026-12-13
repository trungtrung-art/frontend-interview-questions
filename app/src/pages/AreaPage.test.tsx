import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../storage/memory';
import { renderWithApp } from '../test/render';
import { AreaPage } from './AreaPage';

describe('AreaPage', () => {
  it('liệt kê câu của mảng kèm tầng và trạng thái', async () => {
    renderWithApp(<AreaPage route={{ name: 'mang', mang: 'hieu-nang' }} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Hiệu năng' })).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Gõ vào ô tìm kiếm thấy khựng' });
    expect(link).toHaveAttribute('href', '#/cau/fx-01');
    expect(link.closest('li')).toHaveTextContent('Sâu');
    expect(link.closest('li')).toHaveTextContent('Chưa học');
  });

  it('mảng có trang ôn: nút nổi bật "Mở trang ôn"; mảng chưa có thì không hiện', async () => {
    renderWithApp(<AreaPage route={{ name: 'mang', mang: 'hieu-nang' }} />);
    expect(await screen.findByRole('link', { name: 'Mở trang ôn' })).toHaveAttribute('href', '#/on-tap/hieu-nang');
  });

  it('mảng chưa có trang ôn thì không có nút trang ôn', async () => {
    renderWithApp(<AreaPage route={{ name: 'mang', mang: 'ai-features' }} />);
    await screen.findByRole('heading', { level: 1, name: 'Xây tính năng AI' });
    expect(screen.queryByRole('link', { name: 'Mở trang ôn' })).toBeNull();
  });

  it('lọc theo trạng thái từ route', async () => {
    const store = createMemoryStore({
      tienDo: { 'fx-01': { soLanOn: 1, diemGanNhat: 3, khoangNgay: 7, hanOn: '2026-12-20', lichSu: [] } },
    });
    renderWithApp(<AreaPage route={{ name: 'mang', mang: 'hieu-nang', trangThai: 'chua-hoc' }} />, { store });
    expect(await screen.findByText('Không có câu nào khớp bộ lọc.')).toBeInTheDocument();
  });

  it('lọc theo tầng từ route', async () => {
    renderWithApp(<AreaPage route={{ name: 'mang', mang: 'backend', tang: 'khai-niem' }} />);
    expect(await screen.findByRole('link', { name: 'Khi nào cần Kafka thay vì một hàng đợi đơn giản' })).toBeInTheDocument();
  });

  it('đổi bộ lọc thì cập nhật URL', async () => {
    const { user } = renderWithApp(<AreaPage route={{ name: 'mang', mang: 'hieu-nang' }} />);
    await user.click(await screen.findByRole('radio', { name: 'Sâu' }));
    await waitFor(() => expect(window.location.hash).toBe('#/mang/hieu-nang?tang=sau'));
  });

  it('mảng không tồn tại', async () => {
    renderWithApp(<AreaPage route={{ name: 'mang', mang: 'khong-co' }} />);
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy mảng này.' })).toBeInTheDocument();
  });

  it('lọc dang-hoc: chỉ hiện câu đang học', async () => {
    const store = createMemoryStore({
      tienDo: { 'fx-01': { soLanOn: 1, diemGanNhat: 2, khoangNgay: 3, hanOn: '2026-12-20', lichSu: [] } },
    });
    renderWithApp(<AreaPage route={{ name: 'mang', mang: 'hieu-nang', trangThai: 'dang-hoc' }} />, { store });
    expect(await screen.findByRole('link', { name: 'Gõ vào ô tìm kiếm thấy khựng' })).toBeInTheDocument();
  });

  it('lọc dang-hoc: câu đã chắc không hiện', async () => {
    const store = createMemoryStore({
      tienDo: { 'fx-01': { soLanOn: 1, diemGanNhat: 3, khoangNgay: 7, hanOn: '2026-12-20', lichSu: [] } },
    });
    renderWithApp(<AreaPage route={{ name: 'mang', mang: 'hieu-nang', trangThai: 'dang-hoc' }} />, { store });
    expect(await screen.findByText('Không có câu nào khớp bộ lọc.')).toBeInTheDocument();
  });

  it('bộ lọc tầng và trạng thái là nhóm radio, lựa chọn theo route; mỗi câu là thẻ có chip', async () => {
    renderWithApp(<AreaPage route={{ name: 'mang', mang: 'hieu-nang', trangThai: 'chua-hoc' }} />);
    const tang = await screen.findByRole('group', { name: 'Tầng' });
    const tt = screen.getByRole('group', { name: 'Trạng thái' });
    expect(within(tang).getByRole('radio', { name: 'Tất cả' })).toBeChecked();
    expect(within(tt).getByRole('radio', { name: 'Chưa học' })).toBeChecked();
    const the = screen.getByRole('link', { name: 'Gõ vào ô tìm kiếm thấy khựng' }).closest('li')!;
    expect(the).toHaveClass('border-l-nhom-loi');
    expect(within(the).getByText('Chưa học')).toHaveClass('bg-bc-chua-kiem-nhat');
  });

  it('bỏ lọc bằng "Tất cả" thì URL không còn tham số đó', async () => {
    window.location.hash = '#/mang/hieu-nang?trangThai=chua-hoc';
    const { user } = renderWithApp(<AreaPage route={{ name: 'mang', mang: 'hieu-nang', trangThai: 'chua-hoc' }} />);
    const tt = await screen.findByRole('group', { name: 'Trạng thái' });
    await user.click(within(tt).getByRole('radio', { name: 'Tất cả' }));
    await waitFor(() => expect(window.location.hash).toBe('#/mang/hieu-nang'));
  });
});
