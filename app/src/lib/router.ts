import { useMemo, useSyncExternalStore } from 'react';
import type { Tang } from '../../../shared/content-types';
import { TANG_LIST, TRANG_THAI_LIST, type TrangThai } from './status';

export type Route =
  | { name: 'hom-nay' }
  | { name: 'mang'; mang: string; tang?: Tang; trangThai?: TrangThai }
  | { name: 'cau'; id: string }
  | { name: 'on-tap-ds' }
  /** `muc`: id heading để cuộn tới. Neo nằm trong query vì phần # đã dành cho router. */
  | { name: 'on-tap'; mang: string; muc?: string }
  | { name: 'tu-vung'; flashcard: boolean }
  | { name: 'tim'; q: string; dapAn: boolean }
  | { name: 'cai-dat' }
  | { name: 'khong-thay'; hash: string };

function oneOf<T extends string>(list: readonly T[], v: string | null): T | undefined {
  return list.find((x) => x === v);
}

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '');
  const qi = raw.indexOf('?');
  const path = qi === -1 ? raw : raw.slice(0, qi);
  const params = new URLSearchParams(qi === -1 ? '' : raw.slice(qi + 1));
  const notFound: Route = { name: 'khong-thay', hash };

  let parts: string[];
  try {
    parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return notFound;
  }
  const [head, arg, ...rest] = parts;
  if (rest.length > 0) return notFound;
  if (head === undefined) return { name: 'hom-nay' };

  if (head === 'mang' && arg) {
    const tang = oneOf(TANG_LIST, params.get('tang'));
    const trangThai = oneOf(TRANG_THAI_LIST, params.get('trangThai'));
    return { name: 'mang', mang: arg, ...(tang && { tang }), ...(trangThai && { trangThai }) };
  }
  if (head === 'cau' && arg) return { name: 'cau', id: arg };
  if (head === 'on-tap' && arg) {
    const muc = params.get('muc');
    return { name: 'on-tap', mang: arg, ...(muc && { muc }) };
  }
  if (arg !== undefined) return notFound;

  if (head === 'on-tap') return { name: 'on-tap-ds' };
  if (head === 'tu-vung') return { name: 'tu-vung', flashcard: params.get('the') === '1' };
  if (head === 'tim') return { name: 'tim', q: params.get('q') ?? '', dapAn: params.get('dapAn') === '1' };
  if (head === 'cai-dat') return { name: 'cai-dat' };
  return notFound;
}

function query(o: Record<string, string | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
}

export function toHash(r: Route): string {
  switch (r.name) {
    case 'hom-nay':
      return '#/';
    case 'mang':
      return `#/mang/${encodeURIComponent(r.mang)}${query({ tang: r.tang, trangThai: r.trangThai })}`;
    case 'cau':
      return `#/cau/${encodeURIComponent(r.id)}`;
    case 'on-tap-ds':
      return '#/on-tap';
    case 'on-tap':
      return `#/on-tap/${encodeURIComponent(r.mang)}${query({ muc: r.muc })}`;
    case 'tu-vung':
      return `#/tu-vung${query({ the: r.flashcard ? '1' : undefined })}`;
    case 'tim':
      return `#/tim${query({ q: r.q || undefined, dapAn: r.dapAn ? '1' : undefined })}`;
    case 'cai-dat':
      return '#/cai-dat';
    case 'khong-thay':
      return r.hash || '#/';
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return useMemo(() => parseHash(hash), [hash]);
}

/** Đổi route. `replace` dùng cho bộ lọc và ô tìm để không làm đầy lịch sử của nút Back. */
export function navigate(r: Route, opts: { replace?: boolean } = {}): void {
  const h = toHash(r);
  if (opts.replace) window.location.replace(h);
  else window.location.hash = h;
}
