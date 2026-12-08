import { cn } from '@/lib/cn.js';
import type { ComponentProps } from 'react';

export function Input({ className, type = 'text', ref, ...props }: ComponentProps<'input'>) {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(
        'flex min-h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 py-1.5 text-sm text-[var(--ink-primary)] shadow-2xs transition-colors placeholder:text-[var(--ink-muted)] disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
