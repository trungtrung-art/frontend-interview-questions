import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';

export function Badge({ className, ...rest }: ComponentPropsWithRef<'span'>) {
  return (
    <span
      className={cn(
        'inline-flex min-w-5 items-center justify-center rounded-full bg-thuong-hieu px-1.5 text-xs font-extrabold leading-5 text-tren-thuong-hieu',
        className,
      )}
      {...rest}
    />
  );
}
