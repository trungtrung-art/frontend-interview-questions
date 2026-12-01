import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn';

export function Kbd({ className, ...rest }: ComponentPropsWithRef<'kbd'>) {
  return (
    <kbd
      className={cn(
        'inline-flex min-w-6 items-center justify-center rounded-md border border-vien bg-be-mat-2 px-1.5 font-mono text-xs font-semibold leading-5 text-chu',
        className,
      )}
      {...rest}
    />
  );
}
