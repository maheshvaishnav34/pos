import { Button } from '@/components/ui/button.js';
import { AlertTriangle } from 'lucide-react';
import { Link } from 'react-router';

export function LowStockAlert({ count }: { count: number }) {
  if (count <= 0) return null;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] px-4 py-3 text-sm text-[var(--status-warning)]"
    >
      <div className="flex items-center gap-2 font-medium">
        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
        <span>
          {count} ingredient{count === 1 ? '' : 's'} below reorder threshold in this outlet.
        </span>
      </div>
      <Button size="sm" variant="outline" asChild>
        <Link to="/inventory/alerts">Review Stock Alerts</Link>
      </Button>
    </div>
  );
}
