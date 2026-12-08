import { Badge } from '@/components/ui/badge.js';
import type { DashboardDependency } from '@/types/dashboard.types.js';
import { Info } from 'lucide-react';

export function DependencyNotice({ dependencies }: { dependencies: DashboardDependency[] }) {
  const pending = dependencies.filter((dep) => dep.status === 'NOT_IMPLEMENTED');
  if (pending.length === 0) {
    return null;
  }

  return (
    <div
      role="status"
      className="flex flex-col gap-2 rounded-xl border border-amber-300/60 bg-[var(--status-warning-bg)] px-4 py-3 text-sm text-[var(--status-warning)]"
    >
      <div className="flex items-center gap-2 font-semibold">
        <Info className="size-4 shrink-0" aria-hidden="true" />
        <span>Some analytics metrics await future backend modules</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {pending.map((dep) => (
          <Badge key={dep.module} variant="warning" title={dep.note}>
            {dep.module.toUpperCase()} ({dep.requiredStep})
          </Badge>
        ))}
      </div>
    </div>
  );
}
