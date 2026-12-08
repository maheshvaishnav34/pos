import { cn } from '@/lib/cn.js';
import type { KotStatus } from '@/stores/kitchen.store.js';

const KOT_STATUS_STYLES: Record<KotStatus, string> = {
  PENDING: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  SENT: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  ACCEPTED: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  PREPARING: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  READY: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  BUMPED: 'bg-slate-600/30 text-slate-300 border-slate-500/40',
  REJECTED: 'bg-red-900/40 text-red-300 border-red-500/40 line-through',
};

export function KotStatusBadge({ status, className }: { status: KotStatus; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase',
        KOT_STATUS_STYLES[status] ?? KOT_STATUS_STYLES.PENDING,
        className,
      )}
    >
      {status}
    </span>
  );
}
