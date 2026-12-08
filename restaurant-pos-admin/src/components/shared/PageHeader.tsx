import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center">
      <div>
        <h1
          id="main-content"
          tabIndex={-1}
          className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] outline-none"
        >
          {title}
        </h1>
        {description ? (
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
