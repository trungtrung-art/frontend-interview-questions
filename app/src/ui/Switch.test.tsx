import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Switch } from './Switch';

function Harness() {
  const [v, setV] = useState(false);
  return <Switch label="Tìm cả trong đáp án" moTa="Có thể lộ đáp án" checked={v} onChange={setV} />;
}

describe('Switch', () => {
  it('role vẫn là checkbox, tên theo nhãn, ghi chú là mô tả', () => {
    render(<Harness />);
    const box = screen.getByRole('checkbox', { name: 'Tìm cả trong đáp án' });
    expect(box).toHaveAccessibleDescription('Có thể lộ đáp án');
    expect(box).not.toBeChecked();
  });

  it('bấm và phím Space đều bật/tắt', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const box = screen.getByRole('checkbox', { name: 'Tìm cả trong đáp án' });
    await user.click(box);
    expect(box).toBeChecked();
    await user.keyboard(' ');
    expect(box).not.toBeChecked();
  });

  it('không có mô tả thì không có aria-describedby', () => {
    render(<Switch label="Phím tắt" checked onChange={() => undefined} />);
    expect(screen.getByRole('checkbox', { name: 'Phím tắt' })).not.toHaveAttribute('aria-describedby');
  });
});
