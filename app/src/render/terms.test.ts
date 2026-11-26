import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GlossaryOut } from '../../../shared/content-types';
import { attachTerms } from './terms';

const INP: GlossaryOut = {
  term: 'INP',
  dayDu: 'Interaction to Next Paint',
  vi: 'Độ trễ tương tác',
  en: 'Interaction latency',
  phatAm: '/aɪ ɛn ˈpiː/',
  cauHoi: [],
};
const TERMS = new Map([['INP', INP]]);

function mount(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('attachTerms', () => {
  it('focus hiện tên đầy đủ, nghĩa tiếng Việt, phiên âm; blur thì ẩn', () => {
    const root = mount('<p>Chỉ số <abbr class="term" data-term="INP">INP</abbr> cao.</p>');
    attachTerms(root, TERMS, 'vi');
    const abbr = root.querySelector('abbr')!;
    expect(abbr.tabIndex).toBe(0);
    expect(screen.queryByRole('tooltip')).toBeNull();

    fireEvent.focus(abbr);
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveTextContent('INP — Interaction to Next Paint');
    expect(tip).toHaveTextContent('Độ trễ tương tác');
    expect(tip).toHaveTextContent('/aɪ ɛn ˈpiː/');
    expect(abbr).toHaveAttribute('aria-describedby', tip.id);

    fireEvent.blur(abbr);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('rê chuột thì hiện, Escape thì ẩn; tiếng Anh dùng nghĩa en', () => {
    const root = mount('<p><abbr class="term" data-term="INP">INP</abbr></p>');
    attachTerms(root, TERMS, 'en');
    const abbr = root.querySelector('abbr')!;
    fireEvent.mouseEnter(abbr);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Interaction latency');
    fireEvent.keyDown(abbr, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('thuật ngữ không có trong từ vựng thì bỏ qua', () => {
    const root = mount('<p><abbr class="term" data-term="XYZ">XYZ</abbr></p>');
    attachTerms(root, TERMS, 'vi');
    expect(root.querySelector('.tip')).toBeNull();
    expect(root.querySelector('abbr')!.hasAttribute('tabindex')).toBe(false);
  });

  it('hàm dọn dẹp gỡ tooltip, thuộc tính và listener', () => {
    const root = mount('<p><abbr class="term" data-term="INP">INP</abbr></p>');
    const off = attachTerms(root, TERMS, 'vi');
    off();
    const abbr = root.querySelector('abbr')!;
    expect(root.querySelector('.tip')).toBeNull();
    expect(abbr.hasAttribute('aria-describedby')).toBe(false);
    expect(abbr.hasAttribute('tabindex')).toBe(false);
    fireEvent.focus(abbr);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('WCAG 1.4.13: tooltip giữ nguyên khi chuột sang tooltip, ẩn khi rời tooltip', () => {
    vi.useFakeTimers();
    try {
      const root = mount('<p><abbr class="term" data-term="INP">INP</abbr></p>');
      attachTerms(root, TERMS, 'vi');
      const abbr = root.querySelector('abbr')!;
      fireEvent.mouseEnter(abbr);
      fireEvent.mouseLeave(abbr);
      const tip = screen.getByRole('tooltip');
      fireEvent.mouseEnter(tip);
      vi.advanceTimersByTime(500);
      expect(screen.getByRole('tooltip')).toBeInTheDocument();
      fireEvent.mouseLeave(tip);
      vi.advanceTimersByTime(200);
      expect(screen.queryByRole('tooltip')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('WCAG 1.4.13: Escape trên document đóng tooltip mở bằng chuột', () => {
    const root = mount('<p><abbr class="term" data-term="INP">INP</abbr></p>');
    attachTerms(root, TERMS, 'vi');
    fireEvent.mouseEnter(root.querySelector('abbr')!);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});
