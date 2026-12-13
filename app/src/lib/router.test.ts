import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { navigate, parseHash, toHash, useRoute, type Route } from './router';

describe('parseHash', () => {
  it.each<[string, Route]>([
    ['', { name: 'hom-nay' }],
    ['#/', { name: 'hom-nay' }],
    ['#/mang/hieu-nang', { name: 'mang', mang: 'hieu-nang' }],
    [
      '#/mang/hieu-nang?tang=sau&trangThai=den-han',
      { name: 'mang', mang: 'hieu-nang', tang: 'sau', trangThai: 'den-han' },
    ],
    ['#/mang/hieu-nang?tang=xyz', { name: 'mang', mang: 'hieu-nang' }],
    ['#/cau/perf-03', { name: 'cau', id: 'perf-03' }],
    ['#/tu-vung', { name: 'tu-vung', flashcard: false }],
    ['#/tu-vung?the=1', { name: 'tu-vung', flashcard: true }],
    ['#/tim?q=h%E1%BB%A7y+stream', { name: 'tim', q: 'hủy stream', dapAn: false }],
    ['#/tim?q=inp&dapAn=1', { name: 'tim', q: 'inp', dapAn: true }],
    ['#/cai-dat', { name: 'cai-dat' }],
    ['#/on-tap', { name: 'on-tap-ds' }],
    ['#/on-tap/react', { name: 'on-tap', mang: 'react' }],
    ['#/on-tap/react?muc=4-effect-va-cleanup', { name: 'on-tap', mang: 'react', muc: '4-effect-va-cleanup' }],
    ['#/on-tap/react?muc=', { name: 'on-tap', mang: 'react' }],
    ['#/on-tap/react/x', { name: 'khong-thay', hash: '#/on-tap/react/x' }],
    ['#/khong-co', { name: 'khong-thay', hash: '#/khong-co' }],
    ['#/cau/a/b', { name: 'khong-thay', hash: '#/cau/a/b' }],
    ['#/cau/%E0%A4%A', { name: 'khong-thay', hash: '#/cau/%E0%A4%A' }],
  ])('%s', (hash, route) => {
    expect(parseHash(hash)).toEqual(route);
  });
});

describe('toHash', () => {
  const routes: Route[] = [
    { name: 'hom-nay' },
    { name: 'mang', mang: 'hieu-nang', tang: 'vung', trangThai: 'chac' },
    { name: 'cau', id: 'fx-01' },
    { name: 'tu-vung', flashcard: true },
    { name: 'tim', q: 'hủy & dừng', dapAn: true },
    { name: 'cai-dat' },
    { name: 'on-tap-ds' },
    { name: 'on-tap', mang: 'js-runtime' },
    { name: 'on-tap', mang: 'react', muc: 'cot-loi-1' },
  ];

  it.each(routes)('khứ hồi qua parseHash: %j', (r) => {
    expect(parseHash(toHash(r))).toEqual(r);
  });

  it('bỏ tham số rỗng', () => {
    expect(toHash({ name: 'tim', q: '', dapAn: false })).toBe('#/tim');
    expect(toHash({ name: 'tim', q: 'a b', dapAn: true })).toBe('#/tim?q=a+b&dapAn=1');
    expect(toHash({ name: 'mang', mang: 'x', tang: 'sau' })).toBe('#/mang/x?tang=sau');
    expect(toHash({ name: 'tu-vung', flashcard: false })).toBe('#/tu-vung');
    expect(toHash({ name: 'on-tap', mang: 'react' })).toBe('#/on-tap/react');
    expect(toHash({ name: 'on-tap', mang: 'react', muc: 'so-do' })).toBe('#/on-tap/react?muc=so-do');
  });
});

describe('useRoute + navigate', () => {
  it('đọc hash hiện tại và cập nhật khi hash đổi', async () => {
    window.location.hash = '#/cai-dat';
    const { result } = renderHook(() => useRoute());
    expect(result.current).toEqual({ name: 'cai-dat' });

    act(() => navigate({ name: 'cau', id: 'fx-01' }));
    await waitFor(() => expect(result.current).toEqual({ name: 'cau', id: 'fx-01' }));

    act(() => navigate({ name: 'tim', q: 'x', dapAn: true }, { replace: true }));
    await waitFor(() => expect(result.current).toEqual({ name: 'tim', q: 'x', dapAn: true }));
    expect(window.location.hash).toBe('#/tim?q=x&dapAn=1');
  });
});
