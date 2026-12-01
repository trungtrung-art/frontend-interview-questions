import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../storage/memory';
import { fixtureContent } from '../test/fixture';
import { renderWithApp } from '../test/render';
import { QuestionPage } from './QuestionPage';

const maBamFx01 = () => fixtureContent().questionById.get('fx-01')!.maBam;
const daOn = (maBamDaOn: string) =>
  createMemoryStore({
    tienDo: { 'fx-01': { soLanOn: 2, diemGanNhat: 2, khoangNgay: 3, hanOn: '2026-11-29', lichSu: [], maBamDaOn } },
  });

describe('QuestionPage', () => {
  it('trước khi hiện đáp án: chỉ có tiêu đề, Tình huống, Câu hỏi', async () => {
    renderWithApp(<QuestionPage id="fx-01" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Gõ vào ô tìm kiếm thấy khựng' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tình huống' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Câu hỏi' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Cách xử lý' })).toBeNull();
    expect(screen.queryByText(/debounce/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Chắc' })).toBeNull();
  });

  it('Hiện đáp án rồi chấm Chắc: báo hạn ôn mới, ghi kho kèm mã băm', async () => {
    const { store, user } = renderWithApp(<QuestionPage id="fx-01" />);
    await user.click(await screen.findByRole('button', { name: 'Hiện đáp án' }));
    expect(screen.getByRole('heading', { name: 'Cách xử lý' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bằng chứng' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Chắc' }));
    expect(await screen.findByText(/Ôn lại vào 2026-12-03/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Chắc' })).toBeNull();
    await waitFor(async () =>
      expect((await store.load()).tienDo['fx-01']).toMatchObject({ hanOn: '2026-12-03', diemGanNhat: 3, maBamDaOn: maBamFx01() }),
    );
  });

  it('phím tắt: Space hiện đáp án, 2 chấm Tạm', async () => {
    const { user } = renderWithApp(<QuestionPage id="fx-01" />);
    await screen.findByRole('button', { name: 'Hiện đáp án' });
    await user.keyboard(' ');
    expect(await screen.findByRole('heading', { name: 'Cách xử lý' })).toBeInTheDocument();
    await user.keyboard('2');
    expect(await screen.findByText(/Ôn lại vào 2026-11-29/)).toBeInTheDocument();
  });

  it('phím tắt bị bỏ qua khi đang gõ trong ô nhập', async () => {
    const { user } = renderWithApp(
      <>
        <input aria-label="ghi chú" />
        <QuestionPage id="fx-01" />
      </>,
    );
    await user.click(await screen.findByRole('textbox', { name: 'ghi chú' }));
    await user.keyboard(' 3');
    expect(screen.queryByRole('heading', { name: 'Cách xử lý' })).toBeNull();
  });

  it('mã băm khác lần ôn trước → nhãn "Đã cập nhật, nên ôn lại"', async () => {
    renderWithApp(<QuestionPage id="fx-01" />, { store: daOn('000000000000') });
    expect(await screen.findByText('Đã cập nhật, nên ôn lại')).toBeInTheDocument();
    expect(screen.getByText('Đã ôn 2 lần · hạn ôn 2026-11-29')).toBeInTheDocument();
  });

  it('mã băm khớp → không có nhãn', async () => {
    renderWithApp(<QuestionPage id="fx-01" />, { store: daOn(maBamFx01()) });
    await screen.findByText('Đã ôn 2 lần · hạn ôn 2026-11-29');
    expect(screen.queryByText('Đã cập nhật, nên ôn lại')).toBeNull();
  });

  it('chuyển sang tiếng Anh: nội dung và nút đều đổi', async () => {
    const store = createMemoryStore({ caiDat: { ngonNgu: 'en', giaoDien: 'he-thong', phimTat: true } });
    const { user } = renderWithApp(<QuestionPage id="fx-01" />, { store });
    expect(await screen.findByRole('heading', { level: 1, name: 'Typing in the search box feels janky' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Scenario' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show answer' }));
    expect(screen.getByRole('heading', { name: 'How to approach it' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confident' })).toBeInTheDocument();
  });

  it('focus vào thuật ngữ thì hiện nghĩa', async () => {
    renderWithApp(<QuestionPage id="fx-01" />);
    const abbr = await screen.findByText('INP');
    await waitFor(() => expect(abbr).toHaveAttribute('aria-describedby'));
    fireEvent.focus(abbr);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Interaction to Next Paint');
  });

  it('câu không còn trong nội dung thì báo, không lỗi', async () => {
    renderWithApp(<QuestionPage id="da-xoa" />);
    expect(await screen.findByRole('heading', { name: 'Câu này không còn trong nội dung.' })).toBeInTheDocument();
  });

  it('câu liên quan, và link "Câu tiếp theo" sau khi chấm', async () => {
    const { user } = renderWithApp(<QuestionPage id="fx-01" />);
    expect(await screen.findByRole('link', { name: 'Hủy giữa chừng luồng chat AI đang stream' })).toHaveAttribute(
      'href',
      '#/cau/fx-02',
    );
    await user.click(screen.getByRole('button', { name: 'Hiện đáp án' }));
    await user.click(screen.getByRole('button', { name: 'Chưa' }));
    expect(await screen.findByRole('link', { name: 'Câu tiếp theo' })).toHaveAttribute('href', '#/cau/fx-02');
  });

  it('phím 1 trước khi hiện đáp án: không chấm, kho không đổi', async () => {
    const { store, user } = renderWithApp(<QuestionPage id="fx-01" />);
    await screen.findByRole('button', { name: 'Hiện đáp án' });
    await user.keyboard('1');
    expect(screen.queryByText(/Ôn lại vào/)).toBeNull();
    expect((await store.load()).tienDo).toEqual({});
  });

  it('sau khi hiện, phím 3 khi đang gõ trong ô nhập thì không chấm', async () => {
    const { store, user } = renderWithApp(
      <>
        <input aria-label="ghi chú" />
        <QuestionPage id="fx-01" />
      </>,
    );
    await user.click(await screen.findByRole('button', { name: 'Hiện đáp án' }));
    await user.click(screen.getByRole('textbox', { name: 'ghi chú' }));
    await user.keyboard('3');
    expect(screen.queryByText(/Ôn lại vào/)).toBeNull();
    expect((await store.load()).tienDo).toEqual({});
  });

  it('focus: sau Space là tiêu đề mục đầu tiên được hiện; sau khi chấm không rơi về body', async () => {
    const { user } = renderWithApp(<QuestionPage id="fx-01" />);
    await screen.findByRole('button', { name: 'Hiện đáp án' });
    const live = screen.getByRole('status');
    expect(live).toHaveTextContent('');
    await user.keyboard(' ');
    await screen.findByRole('heading', { name: 'Cách xử lý' });
    const dangFocus = document.activeElement as HTMLElement;
    expect(dangFocus.tagName).toBe('H2');
    expect(dangFocus).toHaveAttribute('tabindex', '-1');
    expect(['Tình huống', 'Câu hỏi']).not.toContain(dangFocus.textContent);
    await user.keyboard('3');
    expect(await screen.findByText(/Ôn lại vào/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toBe(live);
    expect(document.activeElement).not.toBe(document.body);
  });

  it('phimTat = false: Space không hiện đáp án', async () => {
    const store = createMemoryStore({ caiDat: { ngonNgu: 'vi', giaoDien: 'he-thong', phimTat: false } });
    const { user } = renderWithApp(<QuestionPage id="fx-01" />, { store });
    await screen.findByRole('button', { name: 'Hiện đáp án' });
    await user.keyboard(' ');
    expect(screen.queryByRole('heading', { name: 'Cách xử lý' })).toBeNull();
  });

  it('Bẫy và Trả lời mẫu nằm trong Callout; mục có icon nhưng tên không đổi; thanh chấm dính đáy', async () => {
    const { user } = renderWithApp(<QuestionPage id="fx-01" />);
    await user.click(await screen.findByRole('button', { name: 'Hiện đáp án' }));
    expect(screen.getByRole('heading', { name: 'Bẫy: cách sửa hiển nhiên mà sai' }).closest('section')).toHaveAttribute(
      'data-callout',
      'bay',
    );
    expect(screen.getByRole('heading', { name: 'Bẫy: cách sửa hiển nhiên mà sai' })).toHaveClass('text-diem-chua-dam');
    expect(screen.getByRole('heading', { name: 'Trả lời mẫu 60 giây' }).closest('section')).toHaveAttribute(
      'data-callout',
      'tra-loi-mau',
    );
    const cachXuLy = screen.getByRole('heading', { name: 'Cách xử lý' });
    expect(cachXuLy.closest('section')).not.toHaveAttribute('data-callout');
    expect(cachXuLy.parentElement?.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('group', { name: 'Tự chấm' })).toHaveClass('sticky', 'bottom-0');
    expect(screen.getByRole('button', { name: 'Chắc' })).toHaveAccessibleDescription('sau 7 ngày');
  });

  it('hàng chip trên tiêu đề: mảng (màu nhóm) và tầng', async () => {
    renderWithApp(<QuestionPage id="fx-01" />);
    await screen.findByRole('heading', { level: 1, name: 'Gõ vào ô tìm kiếm thấy khựng' });
    expect(screen.getByText('Hiệu năng')).toHaveClass('bg-nhom-loi-nhat', 'text-nhom-loi-dam');
    expect(screen.getByText('Sâu')).toHaveClass('bg-thuong-hieu-nhat');
  });
});
