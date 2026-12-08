import { cn } from '@/lib/cn.js';
import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]',
        secondary:
          'border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--ink-secondary)]',
        success: 'border-transparent bg-[var(--status-success-bg)] text-[var(--status-success)]',
        warning: 'border-transparent bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
        danger: 'border-transparent bg-[var(--status-danger-bg)] text-[var(--status-danger)]',
        info: 'border-transparent bg-[var(--status-info-bg)] text-[var(--status-info)]',
        outline: 'border-[var(--border-strong)] text-[var(--ink-primary)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
