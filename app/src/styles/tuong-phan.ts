/**
 * Tương phản màu theo WCAG 2.x, dùng cho test token (spec D1 mục 8).
 * https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
 */

/** Độ sáng tương đối của màu sRGB dạng #rrggbb, từ 0 (đen) tới 1 (trắng). */
export function doSangTuongDoi(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Màu không hợp lệ: ${hex}`);
  const n = Number.parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Tỉ lệ tương phản giữa hai màu, từ 1 tới 21. Không phụ thuộc thứ tự. */
export function tiLeTuongPhan(a: string, b: string): number {
  const [sang, toi] = [doSangTuongDoi(a), doSangTuongDoi(b)].sort((x, y) => y - x);
  return (sang + 0.05) / (toi + 0.05);
}

/** Đầu các khối trong tokens.css. Khối không lồng nhau nên đọc tới dấu } đầu tiên là đủ. */
export const MO_SANG = '@theme static {';
export const MO_TOI_HE_THONG = ":root:not([data-theme='sang']) {";
export const MO_TOI = ":root[data-theme='toi'] {";

/** Đọc các biến `--color-<ten>: #rrggbb;` trong khối bắt đầu bằng `moDau`. Trả về { ten: '#rrggbb' }. */
export function docKhoiToken(css: string, moDau: string): Record<string, string> {
  const dau = css.indexOf(moDau);
  if (dau === -1) throw new Error(`Không thấy khối "${moDau}"`);
  const batDau = dau + moDau.length;
  const ket = css.indexOf('}', batDau);
  const ra: Record<string, string> = {};
  const khoi = css.slice(batDau, ket).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of khoi.matchAll(/--color-([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    ra[m[1]] = m[2].toLowerCase();
  }
  return ra;
}

export interface BoToken {
  sang: Record<string, string>;
  toi: Record<string, string>;
  toiHeThong: Record<string, string>;
}

export function docTokens(css: string): BoToken {
  return {
    sang: docKhoiToken(css, MO_SANG),
    toi: docKhoiToken(css, MO_TOI),
    toiHeThong: docKhoiToken(css, MO_TOI_HE_THONG),
  };
}
