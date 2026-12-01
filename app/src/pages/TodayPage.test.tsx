import { screen, within } from '@testing-library/react';
import MiniSearch from 'minisearch';
import { describe, expect, it } from 'vitest';
import { SEARCH_OPTIONS } from '../../../shared/search-options';
import { makeContent } from '../data/make-content';
import type { TheOn } from '../lib/types';
import { createMemoryStore } from '../storage/memory';
import { fixtureContent } from '../test/fixture';
import { renderWithApp } from '../test/render';
import { TodayPage } from './TodayPage';

const the = (hanOn: string): TheOn => ({ soLanOn: 1, diemGanNhat: 2, khoangNgay: 3, hanOn, lichSu: [] });

describe('TodayPage', () => {
  it('chưa ôn gì: mọi câu là câu mới, "Bắt đầu ôn" tới câu mới đầu tiên', async () => {
    renderWithApp(<TodayPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Hôm nay' })).toBeInTheDocument();
    expect(screen.getByText('3 câu hôm nay')).toBeInTheDocument();
    expect(screen.queryByText('Không còn câu nào đến hạn hôm nay.')).toBeNull();
    expect(screen.getByText('3 câu mới · 0 câu ôn lại')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bắt đầu ôn' })).toHaveAttribute('href', '#/cau/fx-01');
  });

  it('mọi câu đã học và chưa tới hạn: 0 câu hôm nay, không có nút "Bắt đầu ôn"', async () => {
    const store = createMemoryStore({
      tienDo: { 'fx-01': the('2026-12-30'), 'fx-02': the('2026-12-30'), 'fx-03': the('2026-12-30') },
    });
    renderWithApp(<TodayPage />, { store });
    expect(await screen.findByText('0 câu hôm nay')).toBeInTheDocument();
    expect(screen.getByText('Không còn câu nào đến hạn hôm nay.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Bắt đầu ôn' })).toBeNull();
  });

  it('có câu đến hạn: "Bắt đầu ôn" tới câu hạn sớm nhất; tiến độ của câu đã xóa bị bỏ qua', async () => {
    const store = createMemoryStore({
      tienDo: { 'fx-03': the('2026-11-25'), 'fx-02': the('2026-11-20'), 'fx-01': the('2026-12-01'), 'da-xoa': the('2026-11-01') },
    });
    renderWithApp(<TodayPage />, { store });
    expect(await screen.findByText('2 câu hôm nay')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bắt đầu ôn' })).toHaveAttribute('href', '#/cau/fx-02');
    expect(screen.queryByRole('link', { name: 'Học câu mới' })).toBeNull();
  });

  it('tiến độ theo mảng', async () => {
    renderWithApp(<TodayPage />, { store: createMemoryStore({ tienDo: { 'fx-01': the('2026-12-01') } }) });
    const item = (await screen.findByRole('link', { name: 'Hiệu năng' })).closest('li')!;
    expect(item).toHaveTextContent('1/1 đã học');
    expect(within(item).getByRole('progressbar', { name: 'Hiệu năng' })).toHaveAttribute('value', '1');
  });

  it('nội dung rỗng', async () => {
    const content = makeContent({
      areas: fixtureContent().areas,
      questions: [],
      glossary: [],
      searchIndex: JSON.stringify(new MiniSearch(SEARCH_OPTIONS)),
    });
    renderWithApp(<TodayPage />, { content });
    expect(await screen.findByText('Chưa có câu hỏi nào.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Tiến độ theo mảng' })).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
  it('thẻ hero tách số câu mới và câu ôn lại; có ô gamification rỗng', async () => {
    const store = createMemoryStore({ tienDo: { 'fx-02': the('2026-11-20'), 'fx-01': the('2026-12-01') } });
    const { container } = renderWithApp(<TodayPage />, { store });
    expect(await screen.findByText('1 câu mới · 1 câu ôn lại')).toBeInTheDocument();
    expect(screen.getByText('2 câu hôm nay')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bắt đầu ôn' })).toHaveAttribute('href', '#/cau/fx-02');
    expect(container.querySelector('[data-slot="gamification"][data-vi-tri="hom-nay"]')).toBeEmptyDOMElement();
  });

  it('thẻ tiến độ của mảng có viền màu nhóm và icon trang trí', async () => {
    renderWithApp(<TodayPage />);
    const o = (await screen.findByRole('link', { name: 'Backend cho frontend dev' })).closest('li')!;
    expect(o).toHaveClass('border-l-nhom-ngoai');
    expect(o.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
