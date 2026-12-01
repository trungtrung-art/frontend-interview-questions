export type ClassValue = string | false | null | undefined;

/** Nối class có điều kiện. Không gộp class xung đột (không dùng tailwind-merge): component không nhận class ghi đè màu. */
export function cn(...lop: ClassValue[]): string {
  return lop.filter(Boolean).join(' ');
}
