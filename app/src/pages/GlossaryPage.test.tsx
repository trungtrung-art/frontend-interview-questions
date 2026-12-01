import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import MiniSearch from 'minisearch';
import { SEARCH_OPTIONS } from '../../../shared/search-options';
import { makeContent } from '../data/make-content';
import type { TheOn } from '../lib/types';
import { createMemoryStore } from '../storage/memory';
import { fixtureContent } from '../test/fixture';
import { renderWithApp } from '../test/render';
import { GlossaryPage } from './GlossaryPage';

const the = (hanOn: string): TheOn => ({ soLanOn: 1, diemGanNhat: 3, khoangNgay: 7, hanOn, lichSu: [] });

describe('GlossaryPage', () => {
  it('danh sách: thuật ngữ, tên đầy đủ, nghĩa hai ngôn ngữ, câu có dùng', async () => {
    renderWithApp(<GlossaryPage flashcard={false} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Từ vựng' })).toBeInTheDocument();
    expect(screen.getByText('Server-Sent Events', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Luồng sự kiện một chiều từ server tới trình duyệt qua HTTP')).toBeInTheDocument();
    expect(screen.getByText('One-way stream of events from server to browser over HTTP')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Hủy giữa chừng luồng chat AI đang stream' })).toHaveAttribute(
      'href',
      '#/cau/fx-02',
    );
    expect(screen.getByRole('link', { name: 'Danh sách' })).toHaveAttribute('aria-current', 'page');
  });

  it('flashcard: Space lật, 3 chấm Chắc, sang thẻ kế; hết thẻ thì báo; ghi kho the-tu-vung', async () => {
    const { store, user } = renderWithApp(<GlossaryPage flashcard />);
    expect(await screen.findByText('INP')).toBeInTheDocument();
    expect(screen.getByText('Còn 2 thẻ')).toBeInTheDocument();
    expect(screen.queryByText('Interaction to Next Paint')).toBeNull();

    await user.keyboard(' ');
    expect(screen.getByText('Interaction to Next Paint')).toBeInTheDocument();
    await user.keyboard('3');
    expect(await screen.findByText('SSE')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Lật thẻ' }));
    await user.click(screen.getByRole('button', { name: 'Chưa' }));
    expect(await screen.findByText('Hết thẻ cần ôn hôm nay.')).toBeInTheDocument();

    await waitFor(async () => {
      const d = await store.load();
      expect(d.theTuVung.INP.hanOn).toBe('2026-12-03');
      expect(d.theTuVung.SSE.hanOn).toBe('2026-11-27');
      expect(d.tienDo).toEqual({});
    });
  });

  it('thẻ chưa tới hạn không xuất hiện', async () => {
    const store = createMemoryStore({ theTuVung: { INP: the('2026-12-10'), SSE: the('2026-12-10') } });
    renderWithApp(<GlossaryPage flashcard />, { store });
    expect(await screen.findByText('Hết thẻ cần ôn hôm nay.')).toBeInTheDocument();
  });

  it('flashcard: focus sang mặt sau khi lật, về nút Lật thẻ của thẻ kế sau khi chấm', async () => {
    const { user } = renderWithApp(<GlossaryPage flashcard />);
    await screen.findByText('INP');
    await user.keyboard(' ');
    expect(document.activeElement).toHaveClass('card-back');
    await user.keyboard('3');
    await screen.findByText('SSE');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Lật thẻ' }));
  });

  it('flashcard: "Còn n thẻ" nằm trong vùng status luôn có sẵn; hết thẻ vẫn là vùng đó, focus không về body', async () => {
    const { user } = renderWithApp(<GlossaryPage flashcard />);
    await screen.findByText('INP');
    const live = screen.getByRole('status');
    expect(live).toHaveTextContent('Còn 2 thẻ');
    await user.keyboard(' ');
    await user.keyboard('3');
    await screen.findByText('SSE');
    await user.keyboard(' ');
    await user.keyboard('1');
    expect(await screen.findByText('Hết thẻ cần ôn hôm nay.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBe(live);
    expect(document.activeElement).not.toBe(document.body);
  });

  it('từ vựng rỗng: flashcard báo như danh sách', async () => {
    const content = makeContent({
      areas: fixtureContent().areas,
      questions: [],
      glossary: [],
      searchIndex: JSON.stringify(new MiniSearch(SEARCH_OPTIONS)),
    });
    renderWithApp(<GlossaryPage flashcard />, { content });
    expect(await screen.findByText('Chưa có thuật ngữ nào.')).toBeInTheDocument();
    expect(screen.queryByText('Hết thẻ cần ôn hôm nay.')).toBeNull();
  });

  it('flashcard: hiện "Thẻ i / n"; sau khi lật, nút chấm có khoảng ôn lại', async () => {
    const { user } = renderWithApp(<GlossaryPage flashcard />);
    expect(await screen.findByText('Thẻ 1 / 2')).toBeInTheDocument();
    await user.keyboard(' ');
    expect(screen.getByRole('button', { name: 'Chắc' })).toHaveAccessibleDescription('sau 7 ngày');
  });

  it('hai chế độ là liên kết dạng viên thuốc, giữ aria-current', async () => {
    renderWithApp(<GlossaryPage flashcard />);
    const nav = await screen.findByRole('navigation', { name: 'Chế độ xem từ vựng' });
    expect(nav).toContainElement(screen.getByRole('link', { name: 'Flashcard' }));
    expect(screen.getByRole('link', { name: 'Flashcard' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Danh sách' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Flashcard' })).toHaveClass('rounded-full');
  });
});
