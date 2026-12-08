import type { ReactNode } from 'react';

export function ConsolidatedMetricCard({
  label,
  value,
  hint,
  icon,
  cached,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  cached?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
          {label}
        </span>
        {icon ? <span className="text-[var(--brand-primary)]">{icon}</span> : null}
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-[var(--ink-primary)] tabular-nums">
        {value}
      </p>
      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
        <span>{hint ?? ''}</span>
        {cached ? (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Cached
          </span>
        ) : null}
      </div>
    </div>
  );
}
