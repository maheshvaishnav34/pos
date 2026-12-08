import { cn } from '@/lib/cn.js';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import type { ComponentProps } from 'react';

export const Tabs = TabsPrimitive.Root;

export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn(
        'flex flex-nowrap items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] pb-px text-[var(--ink-muted)]',
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        'relative inline-flex min-h-10 shrink-0 flex-none cursor-pointer items-center justify-center rounded-t-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors hover:text-[var(--ink-primary)] aria-[selected=true]:text-[var(--brand-primary)] after:pointer-events-none after:absolute after:inset-x-2 after:bottom-0 after:border-b-2 after:border-transparent aria-[selected=true]:after:border-[var(--brand-primary)] disabled:pointer-events-none disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className={cn('mt-4 outline-none', className)} {...props} />;
}
