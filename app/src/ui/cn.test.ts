import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('nối các class, bỏ giá trị rỗng và falsy', () => {
    const tat = false;
    expect(cn('a', tat && 'b', undefined, null, '', 'c')).toBe('a c');
  });

  it('không có gì thì trả chuỗi rỗng', () => {
    expect(cn()).toBe('');
    expect(cn(false, null)).toBe('');
  });
});
