import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AreaIcon } from './AreaIcon';
import { Badge } from './Badge';
import { Button, ButtonLink } from './Button';
import { Callout } from './Callout';
import { Card } from './Card';
import { Chip } from './Chip';
import { EvidenceTag } from './EvidenceTag';
import { GradeButton } from './GradeButton';
import { Kbd } from './Kbd';
import { ProgressBar } from './ProgressBar';

describe('Button', () => {
  it('mặc định là <button type="button"> biến thể secondary, giữ thuộc tính gốc', () => {
    render(<Button aria-keyshortcuts="Space">Hiện đáp án</Button>);
    const nut = screen.getByRole('button', { name: 'Hiện đáp án' });
    expect(nut).toHaveAttribute('type', 'button');
    expect(nut).toHaveAttribute('aria-keyshortcuts', 'Space');
    expect(nut).toHaveClass('border-vien', 'bg-be-mat');
  });

  it('primary, cỡ lg, type submit', () => {
    render(
      <Button bienThe="primary" co="lg" type="submit">
        Nhập
      </Button>,
    );
    const nut = screen.getByRole('button', { name: 'Nhập' });
    expect(nut).toHaveAttribute('type', 'submit');
    expect(nut).toHaveClass('bg-thuong-hieu', 'text-tren-thuong-hieu', 'px-6');
  });

  it('ButtonLink là <a>', () => {
    render(
      <ButtonLink href="#/cau/fx-01" bienThe="tren-mau">
        Bắt đầu ôn
      </ButtonLink>,
    );
    const a = screen.getByRole('link', { name: 'Bắt đầu ôn' });
    expect(a).toHaveAttribute('href', '#/cau/fx-01');
    expect(a).toHaveClass('bg-be-mat', 'text-thuong-hieu', 'focus-visible:outline-be-mat');
  });
});

describe('Card', () => {
  it('đổi được phần tử gốc, có viền trái màu nhóm', () => {
    render(
      <Card as="article" nhom="ngoai-frontend" aria-label="thẻ">
        x
      </Card>,
    );
    expect(screen.getByRole('article', { name: 'thẻ' })).toHaveClass('border-l-4', 'border-l-nhom-ngoai');
  });

  it('mặc định là div, không có viền nhóm', () => {
    const { container } = render(<Card>x</Card>);
    const div = container.firstElementChild!;
    expect(div.tagName).toBe('DIV');
    expect(div).not.toHaveClass('border-l-4');
  });
});

describe('Chip, Badge, Kbd', () => {
  it('Chip mang màu nhóm hoặc màu trạng thái', () => {
    render(
      <>
        <Chip mau="ai-senior">AI</Chip>
        <Chip mau="tam">Đến hạn</Chip>
      </>,
    );
    expect(screen.getByText('AI')).toHaveClass('bg-nhom-ai-nhat', 'text-nhom-ai-dam');
    expect(screen.getByText('Đến hạn')).toHaveClass('bg-diem-tam-nhat', 'text-diem-tam-dam');
  });

  it('Badge là span, Kbd là kbd', () => {
    render(
      <>
        <Badge>3</Badge>
        <Kbd>/</Kbd>
      </>,
    );
    expect(screen.getByText('3').tagName).toBe('SPAN');
    expect(screen.getByText('/').tagName).toBe('KBD');
  });
});

describe('ProgressBar', () => {
  it('có label: là progressbar có tên', () => {
    render(<ProgressBar value={1} max={3} nhom="loi-frontend" label="Hiệu năng" />);
    const p = screen.getByRole('progressbar', { name: 'Hiệu năng' });
    expect(p).toHaveAttribute('value', '1');
    expect(p).toHaveAttribute('max', '3');
  });

  it('không có label: ẩn khỏi cây truy cập; max tối thiểu là 1', () => {
    const { container } = render(<ProgressBar value={0} max={0} />);
    expect(screen.queryByRole('progressbar')).toBeNull();
    const p = container.querySelector('progress')!;
    expect(p).toHaveAttribute('aria-hidden', 'true');
    expect(p).toHaveAttribute('max', '1');
  });
});

describe('Callout, AreaIcon, EvidenceTag', () => {
  it('Callout là section có data-callout theo biến thể', () => {
    render(
      <Callout as="section" bienThe="bay" aria-label="Bẫy">
        x
      </Callout>,
    );
    const s = screen.getByRole('region', { name: 'Bẫy' });
    expect(s).toHaveAttribute('data-callout', 'bay');
    expect(s).toHaveClass('border-diem-chua', 'bg-diem-chua-nhat');
  });

  it('AreaIcon là svg aria-hidden', () => {
    const { container } = render(<AreaIcon mang="react" className="size-4" />);
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveClass('size-4');
  });

  it('EvidenceTag có icon và màu theo loại', () => {
    render(<EvidenceTag loai="chay">e1 · đã chạy</EvidenceTag>);
    const tag = screen.getByText('e1 · đã chạy');
    expect(tag).toHaveAttribute('data-loai', 'chay');
    expect(tag).toHaveClass('bg-bc-chay-nhat', 'text-bc-chay-dam');
    expect(tag).toHaveTextContent('🧪');
  });
});

describe('GradeButton', () => {
  it('tên là mức điểm, khoảng ôn lại là mô tả, có phím tắt', async () => {
    const onClick = vi.fn();
    render(<GradeButton diem={3} nhan="Chắc" khoang="sau 7 ngày" onClick={onClick} />);
    const nut = screen.getByRole('button', { name: 'Chắc' });
    expect(nut).toHaveAccessibleDescription('sau 7 ngày');
    expect(nut).toHaveAttribute('aria-keyshortcuts', '3');
    expect(nut).toHaveClass('border-diem-chac', 'bg-diem-chac-nhat');
    await userEvent.setup().click(nut);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
