import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';

/** `tren-mau`: nút sáng đặt trên nền thương hiệu hoặc gradient (thẻ hero). */
export type BienTheNut = 'primary' | 'secondary' | 'ghost' | 'tren-mau';
export type CoNut = 'sm' | 'md' | 'lg';

const GOC =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full font-semibold no-underline transition duration-150 focus-visible:transition-none disabled:cursor-not-allowed disabled:opacity-60';

const BIEN_THE: Record<BienTheNut, string> = {
  primary: 'border border-thuong-hieu bg-thuong-hieu text-tren-thuong-hieu shadow-the hover:shadow-noi',
  secondary: 'border border-vien bg-be-mat text-chu hover:bg-be-mat-2',
  ghost: 'border border-transparent text-chu hover:bg-be-mat-2',
  'tren-mau': 'border border-be-mat bg-be-mat text-thuong-hieu shadow-the hover:bg-be-mat-2 focus-visible:outline-be-mat',
};

const CO: Record<CoNut, string> = {
  sm: 'px-3 py-1 text-sm',
  md: 'px-4 py-2',
  lg: 'px-6 py-3 text-lg',
};

export function lopNut(bienThe: BienTheNut = 'secondary', co: CoNut = 'md', className?: string): string {
  return cn(GOC, BIEN_THE[bienThe], CO[co], className);
}

interface Rieng {
  bienThe?: BienTheNut;
  co?: CoNut;
}

export function Button({ bienThe, co, className, type = 'button', ...rest }: ComponentPropsWithRef<'button'> & Rieng) {
  return <button type={type} className={lopNut(bienThe, co, className)} {...rest} />;
}

export function ButtonLink({ bienThe, co, className, ...rest }: ComponentPropsWithRef<'a'> & Rieng) {
  return <a className={lopNut(bienThe, co, className)} {...rest} />;
}
