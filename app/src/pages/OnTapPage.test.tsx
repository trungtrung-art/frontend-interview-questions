import { act, screen, waitFor, within } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRoute } from '../lib/router';
import { CAI_DAT_MAC_DINH } from '../lib/types';
import { createMemoryStore } from '../storage/memory';
import { renderWithApp } from '../test/render';
import { OnTapPage } from './OnTapPage';

/** Đọc mang và muc từ URL như App thật. */
function Routed() {
  const r = useRoute();
  return r.name === 'on-tap' ? <OnTapPage mang={r.mang} muc={r.muc} /> : null;
}

function mo(hash: string, opts: Parameters<typeof renderWithApp>[1] = {}) {
  window.location.hash = hash;
  return renderWithApp(
    <Suspense fallback={<p>Đang tải…</p>}>
      <Routed />
    </Suspense>,
    opts,
  );
}

const cuon = vi.fn();

beforeEach(() => {
  // jsdom không có scrollIntoView.
  Element.prototype.scrollIntoView = cuon;
});

afterEach(() => {
  cuon.mockReset();
});

describe('OnTapPage', () => {
  it('hiện tiêu đề, nội dung đã render và sơ đồ', async () => {
    const { container } = mo('#/on-tap/hieu-nang');
    expect(await screen.findByRole('heading', { level: 1, name: 'Ôn nhanh: Hiệu năng' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: '1. INP và long task' })).toHaveAttribute('id', '1-inp-va-long-task');
    expect(await screen.findByTestId('mermaid-svg')).toBeInTheDocument();
    // Bảng nằm trong khung cuộn ngang; nội dung có lang="vi".
    expect(container.querySelector('.bang-cuon > table')).not.toBeNull();
    expect(container.querySelector('.on-tap')!.closest('[lang="vi"]')).not.toBeNull();
    // Breadcrumb về trang mảng.
    expect(screen.getByRole('link', { name: 'Hiệu năng' })).toHaveAttribute('href', '#/mang/hieu-nang');
  });

  it('mục lục: mỗi mục ## là một link dạng route; "## Mục lục" viết tay không lặp lại', async () => {
    mo('#/on-tap/hieu-nang');
    await screen.findByRole('heading', { level: 1 });
    const navs = screen.getAllByRole('navigation', { name: 'Mục lục' });
    // Một trong <details> (màn hình hẹp), một ở cột bên (desktop); CSS chỉ hiện một.
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      const links = within(nav).getAllByRole('link');
      expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
        ['1. INP và long task', '#/on-tap/hieu-nang?muc=1-inp-va-long-task'],
        ['2. Đo trước khi sửa', '#/on-tap/hieu-nang?muc=2-do-truoc-khi-sua'],
      ]);
    }
  });

  it('link trong bài đã được đổi sang route của app', async () => {
    mo('#/on-tap/hieu-nang');
    const bai = (await screen.findByRole('heading', { level: 2, name: '1. INP và long task' })).parentElement!;
    expect(within(bai).getByRole('link', { name: 'câu fx-01' })).toHaveAttribute('href', '#/cau/fx-01');
    expect(within(bai).getByRole('link', { name: 'trang ôn Backend' })).toHaveAttribute('href', '#/on-tap/backend');
    expect(within(bai).getByRole('link', { name: 'mục INP' })).toHaveAttribute(
      'href',
      '#/on-tap/hieu-nang?muc=1-inp-va-long-task',
    );
  });

  it('mở với ?muc=: cuộn tới mục, đưa focus tới heading, mục lục mở các ### của mục đó', async () => {
    mo('#/on-tap/hieu-nang?muc=cot-loi-1');
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => expect(document.activeElement?.id).toBe('cot-loi-1'));
    expect(document.activeElement).toHaveRole('heading');
    expect(cuon).toHaveBeenCalled();
    const nav = screen.getAllByRole('navigation', { name: 'Mục lục' })[1];
    const hienTai = within(nav).getByRole('link', { current: 'location' });
    expect(hienTai).toHaveAttribute('href', '#/on-tap/hieu-nang?muc=cot-loi-1');
    // Chỉ ### của mục 2 được mở: hai mục "Cốt lõi", không có "Sơ đồ" của mục 1.
    expect(within(nav).getAllByRole('link', { name: 'Cốt lõi' })).toHaveLength(2);
    expect(within(nav).queryByRole('link', { name: 'Sơ đồ' })).toBeNull();
  });

  it('bấm link tới mục trong cùng trang: đổi route (không phá router) rồi cuộn tới mục', async () => {
    const { user } = mo('#/on-tap/hieu-nang');
    await screen.findByRole('heading', { level: 1 });
    const bai = screen.getByRole('heading', { level: 2, name: '1. INP và long task' }).parentElement!;
    await user.click(within(bai).getAllByRole('link', { name: 'Đo trước khi sửa' })[0]);
    await waitFor(() => expect(window.location.hash).toBe('#/on-tap/hieu-nang?muc=2-do-truoc-khi-sua'));
    await waitFor(() => expect(document.activeElement?.id).toBe('2-do-truoc-khi-sua'));

    // Bấm lại đúng mục đang ở trên URL (không có hashchange) vẫn cuộn tới đó.
    cuon.mockClear();
    act(() => (document.activeElement as HTMLElement).blur());
    await user.click(within(bai).getAllByRole('link', { name: 'Đo trước khi sửa' })[0]);
    expect(cuon).toHaveBeenCalledTimes(1);
    expect(document.activeElement?.id).toBe('2-do-truoc-khi-sua');
  });

  it('tiếng Anh: có dòng báo trang chỉ có tiếng Việt', async () => {
    mo('#/on-tap/hieu-nang', { store: createMemoryStore({ caiDat: { ...CAI_DAT_MAC_DINH, ngonNgu: 'en' } }) });
    expect(await screen.findByRole('note')).toHaveTextContent('This page is only available in Vietnamese for now.');
    expect(screen.getByRole('heading', { level: 1 })).toHaveAttribute('lang', 'vi');
    expect(screen.getAllByRole('navigation', { name: 'Contents' })).toHaveLength(2);
  });

  it('tiếng Việt: không có dòng báo', async () => {
    mo('#/on-tap/hieu-nang');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('mảng chưa có trang ôn', async () => {
    mo('#/on-tap/ai-features');
    expect(await screen.findByRole('heading', { level: 1, name: 'Mảng này chưa có trang ôn.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Trang ôn' })).toHaveAttribute('href', '#/on-tap');
  });
});
