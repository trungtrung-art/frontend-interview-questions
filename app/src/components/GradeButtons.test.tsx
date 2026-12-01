import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../test/render';
import { GradeButtons } from './GradeButtons';

describe('GradeButtons', () => {
  it('tên nút là mức điểm; mô tả là khoảng ôn lại theo lenLich; bấm gọi onGrade', async () => {
    const onGrade = vi.fn();
    const { user } = renderWithApp(<GradeButtons onGrade={onGrade} cu={undefined} />);
    const chac = await screen.findByRole('button', { name: 'Chắc' });
    expect(screen.getByRole('button', { name: 'Chưa' })).toHaveAccessibleDescription('sau 1 ngày');
    expect(screen.getByRole('button', { name: 'Tạm' })).toHaveAccessibleDescription('sau 3 ngày');
    expect(chac).toHaveAccessibleDescription('sau 7 ngày');
    await user.click(chac);
    expect(onGrade).toHaveBeenCalledWith(3);
  });

  it('Chắc nhân đôi khoảng trước', async () => {
    renderWithApp(
      <GradeButtons
        onGrade={() => undefined}
        cu={{ soLanOn: 2, diemGanNhat: 3, khoangNgay: 10, hanOn: '2026-11-26', lichSu: [] }}
      />,
    );
    expect(await screen.findByRole('button', { name: 'Chắc' })).toHaveAccessibleDescription('sau 20 ngày');
  });

  it('sticky: nhóm nút dính đáy màn hình; mặc định không dính', async () => {
    const { unmount } = renderWithApp(<GradeButtons onGrade={() => undefined} cu={undefined} sticky />);
    expect(await screen.findByRole('group', { name: 'Tự chấm' })).toHaveClass('sticky', 'bottom-0');
    unmount();
    renderWithApp(<GradeButtons onGrade={() => undefined} cu={undefined} />);
    expect(await screen.findByRole('group', { name: 'Tự chấm' })).not.toHaveClass('sticky');
  });
});
