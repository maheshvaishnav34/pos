import { Button } from '@/components/ui/button.js';
import type { KOT, KotItem, KotStatus, OrderType } from '@/stores/kitchen.store.js';
import { Ban, BookOpen, Flame, RotateCcw } from 'lucide-react';
import { getNextKotAction } from '../hooks/useKotActions.js';
import { KdsTimerBadge } from './KdsTimerBadge.js';
import { KotStatusBadge } from './KotStatusBadge.js';

export interface KotTicketProps {
  kot: KOT;
  canManageKot: boolean;
  isBusy?: boolean;
  onAdvance: (kotId: string, currentStatus: KotStatus) => void;
  onReject: (kot: KOT) => void;
  onRefire: (kotId: string) => void;
  onInspectItem?: (item: KotItem) => void;
}

const CHANNEL_BADGE: Record<OrderType, { label: string; style: string }> = {
  DINE_IN: { label: 'Dine-In', style: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  QR_ORDER: {
    label: 'QR Self-Order',
    style: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
  },
  DELIVERY: {
    label: 'Aggregator / Delivery',
    style: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  },
  TAKEAWAY: { label: 'Takeaway', style: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  PHONE_ORDER: { label: 'Phone Order', style: 'bg-pink-500/20 text-pink-300 border-pink-500/40' },
};

export function KotTicket({
  kot,
  canManageKot,
  isBusy = false,
  onAdvance,
  onReject,
  onRefire,
  onInspectItem,
}: KotTicketProps) {
  const channel = kot.order?.orderType ? CHANNEL_BADGE[kot.order.orderType] : null;
  const nextAction = getNextKotAction(kot.status);
  const canRefire = kot.status === 'REJECTED';
  const canReject =
    kot.status === 'PENDING' ||
    kot.status === 'SENT' ||
    kot.status === 'ACCEPTED' ||
    kot.status === 'PREPARING';

  return (
    <article
      aria-label={`KOT ${kot.kotNumber}`}
      className="flex h-full flex-col justify-between rounded-xl border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-lg"
    >
      <div>
        <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-base font-bold tracking-tight text-white">{kot.kotNumber}</span>
              {kot.stationCode ? (
                <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                  {kot.stationCode}
                </span>
              ) : null}
              {channel ? (
                <span
                  className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${channel.style}`}
                >
                  {channel.label}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {kot.order?.orderNumber ?? kot.orderId.slice(0, 8)}
              {kot.order?.tableNumber ? ` • Table ${kot.order.tableNumber}` : ''}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <KotStatusBadge status={kot.status} />
            <KdsTimerBadge createdAt={kot.createdAt} />
          </div>
        </div>

        <ul className="mt-3 space-y-2.5">
          {(kot.items ?? []).map((item) => (
            <li key={item.id} className="rounded-lg bg-slate-800/70 px-3 py-2">
              <div className="flex items-baseline justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onInspectItem?.(item)}
                  className="flex items-center text-left text-sm font-semibold text-white hover:text-amber-300"
                >
                  <span className="mr-1.5 inline-flex min-w-6 justify-center rounded bg-[var(--brand-primary)] px-1.5 py-0.5 text-xs font-bold text-white tabular-nums">
                    {item.quantity}×
                  </span>
                  <span>{item.name}</span>
                  {item.variantName ? (
                    <span className="ml-1 text-xs font-normal text-slate-400">
                      ({item.variantName})
                    </span>
                  ) : null}
                  <BookOpen className="ml-1.5 size-3 text-slate-400" aria-hidden="true" />
                </button>
              </div>
              {item.modifiers && item.modifiers.length > 0 ? (
                <p className="mt-1 pl-7 text-xs text-sky-300">
                  +{' '}
                  {item.modifiers
                    .map((m) => `${m.name}${m.quantity > 1 ? ` ×${m.quantity}` : ''}`)
                    .join(', ')}
                </p>
              ) : null}
              {item.notes ? (
                <p className="mt-1 pl-7 text-xs font-medium text-amber-300">Note: {item.notes}</p>
              ) : null}
            </li>
          ))}
        </ul>

        {kot.rejectReason ? (
          <p className="mt-3 rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
            Rejected: {kot.rejectReason}
          </p>
        ) : null}
      </div>

      {canManageKot ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
          {nextAction ? (
            <Button
              type="button"
              size="sm"
              disabled={isBusy}
              onClick={() => onAdvance(kot.id, kot.status)}
              className="flex-1 bg-[var(--brand-primary)] text-white hover:bg-[var(--brand-primary-hover)]"
            >
              <Flame className="size-3.5" aria-hidden="true" />
              {nextAction.label}
            </Button>
          ) : null}

          {canReject ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={() => onReject(kot)}
              className="border-red-500/40 bg-transparent text-red-300 hover:bg-red-950/60"
            >
              <Ban className="size-3.5" aria-hidden="true" />
              Reject
            </Button>
          ) : null}

          {canRefire ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={() => onRefire(kot.id)}
              className="flex-1 border-amber-500/40 bg-transparent text-amber-300 hover:bg-amber-950/50"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Refire KOT
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
