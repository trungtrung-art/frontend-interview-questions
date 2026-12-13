import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useRoute } from '../lib/router';
import { renderWithApp } from '../test/render';
import { SearchPage } from './SearchPage';

/** Đọc q và dapAn từ URL như App thật. */
function Routed() {
  const r = useRoute();
  return r.name === 'tim' ? <SearchPage q={r.q} dapAn={r.dapAn} /> : null;
}

describe('SearchPage', () => {
  it('mặc định không tìm trong đáp án; bật nút thì tìm cả đáp án và ghi dapAn=1 lên URL', async () => {
    window.location.hash = '#/tim?q=debounce';
    const { user } = renderWithApp(<Routed />);
    expect(await screen.findByText('Không có kết quả')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Tìm cả trong đáp án' }));
    await waitFor(() => expect(window.location.hash).toBe('#/tim?q=debounce&dapAn=1'));
    expect(await screen.findByRole('link', { name: 'Gõ vào ô tìm kiếm thấy khựng' })).toHaveAttribute('href', '#/cau/fx-01');
    expect(screen.getByRole('checkbox', { name: 'Tìm cả trong đáp án' })).toBeChecked();
  });

  it('trang ôn chỉ đưa heading và đoạn đầu vào chỉ mục, không đưa phần còn lại', async () => {
    window.location.hash = '#/tim?q=throttling';
    renderWithApp(<Routed />);
    // "throttling" chỉ nằm trong bảng của trang ôn, không phải đoạn đầu.
    expect(await screen.findByText('Không có kết quả')).toBeInTheDocument();
  });

  it('kết quả mục trang ôn: link tới route có ?muc=, kèm mục cha và nhãn "Trang ôn"', async () => {
    window.location.hash = '#/tim?q=profile';
    renderWithApp(<Routed />);
    const link = await screen.findByRole('link', { name: /Đo trước khi sửa\s*:\s*Cốt lõi/ });
    expect(link).toHaveAttribute('href', '#/on-tap/hieu-nang?muc=cot-loi-1');
    expect(link.closest('li')).toHaveTextContent('Trang ôn');
    expect(link.closest('li')).toHaveTextContent('Hiệu năng');
  });

  it('gõ từ khóa thì cập nhật kết quả và URL', async () => {
    window.location.hash = '#/tim';
    const { user } = renderWithApp(<Routed />);
    expect(await screen.findByText('Nhập từ khóa để tìm')).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: 'Tìm câu hỏi' }), 'kafka');
    expect(await screen.findByText('1 kết quả')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Khi nào cần Kafka thay vì một hàng đợi đơn giản' })).toBeInTheDocument();
    await waitFor(() => expect(window.location.hash).toBe('#/tim?q=kafka'));
  });

  it('mở thẳng URL có dapAn=1: nút đã bật, có kết quả trong đáp án', async () => {
    window.location.hash = '#/tim?q=debounce&dapAn=1';
    renderWithApp(<Routed />);
    expect(await screen.findByRole('checkbox', { name: 'Tìm cả trong đáp án' })).toBeChecked();
    expect(screen.getByText('1 kết quả')).toBeInTheDocument();
  });

  it('tô từ khớp bằng <mark>; mỗi kết quả là thẻ có chip mảng, tầng, trạng thái', async () => {
    window.location.hash = '#/tim?q=kafka';
    renderWithApp(<Routed />);
    const link = await screen.findByRole('link', { name: 'Khi nào cần Kafka thay vì một hàng đợi đơn giản' });
    expect(link.querySelector('mark')).toHaveTextContent('Kafka');
    const the = link.closest('li')!;
    expect(the).toHaveClass('border-l-nhom-ngoai');
    expect(the).toHaveTextContent('Backend cho frontend dev');
    expect(the).toHaveTextContent('Khái niệm');
    expect(the).toHaveTextContent('Chưa học');
  });

  it('công tắc "Tìm cả trong đáp án" có ghi chú về việc lộ đáp án', async () => {
    window.location.hash = '#/tim';
    renderWithApp(<Routed />);
    expect(await screen.findByRole('checkbox', { name: 'Tìm cả trong đáp án' })).toHaveAccessibleDescription(
      'Có thể lộ đáp án của những câu bạn chưa ôn.',
    );
  });
});
