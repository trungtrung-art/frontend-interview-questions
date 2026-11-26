import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { EvidenceOut } from '../../../shared/content-types';
import { attachEvidence } from './evidence';

const ITEMS: EvidenceOut[] = [
  { id: 'e1', loai: 'chay', repro: 'repro/fx-01/' },
  { id: 'e2', loai: 'nguon', url: 'https://web.dev/articles/inp' },
  { id: 'e3', loai: 'chua-kiem', ghiChu: 'Kinh nghiệm chung' },
];
const TEXT = { repro: 'Repro', nguon: 'Nguồn' };

const btn = (id: string, loai: string, label: string) =>
  `<button type="button" class="ev" data-ev="${id}" data-loai="${loai}" aria-label="${label}">?</button>`;

function mount(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('attachEvidence', () => {
  it('bấm nhãn mở chi tiết kèm link nguồn, bấm lần nữa thì đóng', () => {
    const root = mount(`<p>A ${btn('e2', 'nguon', 'có nguồn (e2)')}.</p>`);
    attachEvidence(root, ITEMS, 'vi', TEXT);
    const b = screen.getByRole('button', { name: 'có nguồn (e2)' });
    expect(b).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(b);
    expect(screen.getByRole('note')).toHaveTextContent('📖 có nguồn (e2)');
    expect(screen.getByRole('link', { name: 'Nguồn: https://web.dev/articles/inp' })).toHaveAttribute(
      'href',
      'https://web.dev/articles/inp',
    );
    expect(b).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(b);
    expect(screen.queryByRole('note')).toBeNull();
    expect(b).toHaveAttribute('aria-expanded', 'false');
  });

  it('hiện đường dẫn repro và ghi chú', () => {
    const root = mount(`<p>${btn('e1', 'chay', 'đã chạy (e1)')} ${btn('e3', 'chua-kiem', 'chưa kiểm (e3)')}</p>`);
    attachEvidence(root, ITEMS, 'vi', TEXT);
    fireEvent.click(screen.getByRole('button', { name: 'đã chạy (e1)' }));
    fireEvent.click(screen.getByRole('button', { name: 'chưa kiểm (e3)' }));
    const [n1, n3] = screen.getAllByRole('note');
    expect(n1).toHaveTextContent('🧪 đã chạy (e1)');
    expect(n1).toHaveTextContent('Repro: content/repro/fx-01/');
    expect(n3).toHaveTextContent('💭 chưa kiểm (e3)');
    expect(n3).toHaveTextContent('Kinh nghiệm chung');
  });

  it('Escape đóng chi tiết và trả focus về nút', () => {
    const root = mount(`<p>${btn('e2', 'nguon', 'có nguồn (e2)')}</p>`);
    attachEvidence(root, ITEMS, 'en', TEXT);
    const b = screen.getByRole('button', { name: 'có nguồn (e2)' });
    fireEvent.click(b);
    expect(screen.getByRole('note')).toHaveTextContent('📖 sourced (e2)');
    fireEvent.keyDown(screen.getByRole('note'), { key: 'Escape' });
    expect(screen.queryByRole('note')).toBeNull();
    expect(document.activeElement).toBe(b);
  });

  it('hàm dọn dẹp gỡ popover và listener', () => {
    const root = mount(`<p>${btn('e2', 'nguon', 'có nguồn (e2)')}</p>`);
    const off = attachEvidence(root, ITEMS, 'vi', TEXT);
    off();
    const b = screen.getByRole('button', { name: 'có nguồn (e2)' });
    expect(b.hasAttribute('aria-expanded')).toBe(false);
    fireEvent.click(b);
    expect(root.querySelector('.ev-pop')).toBeNull();
  });
});
