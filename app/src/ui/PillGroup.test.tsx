import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { PillGroup } from './PillGroup';

type Gia = '' | 'sau' | 'vung';

function Harness({ onChange }: { onChange?: (v: Gia) => void }) {
  const [v, setV] = useState<Gia>('');
  return (
    <PillGroup<Gia>
      legend="Tầng"
      name="tang-thu"
      value={v}
      onChange={(x) => {
        setV(x);
        onChange?.(x);
      }}
      options={[
        { value: '', label: 'Tất cả' },
        { value: 'sau', label: 'Sâu' },
        { value: 'vung', label: 'Vững', lang: 'vi' },
      ]}
    />
  );
}

describe('PillGroup', () => {
  it('là nhóm có legend, mỗi lựa chọn là một radio có tên', () => {
    render(<Harness />);
    const nhom = screen.getByRole('group', { name: 'Tầng' });
    expect(nhom.tagName).toBe('FIELDSET');
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: 'Tất cả' })).toBeChecked();
    expect(screen.getByText('Vững')).toHaveAttribute('lang', 'vi');
  });

  it('bấm chọn gọi onChange với giá trị', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByRole('radio', { name: 'Vững' }));
    expect(onChange).toHaveBeenCalledWith('vung');
    expect(screen.getByRole('radio', { name: 'Vững' })).toBeChecked();
  });

  it('phím mũi tên chuyển lựa chọn và focus', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('radio', { name: 'Tất cả' }));
    await user.keyboard('{ArrowRight}');
    const sau = screen.getByRole('radio', { name: 'Sâu' });
    expect(sau).toBeChecked();
    expect(sau).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'Tất cả' })).toBeChecked();
  });
});
