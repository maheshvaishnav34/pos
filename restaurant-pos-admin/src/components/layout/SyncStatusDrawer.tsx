import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { ordersApi } from '@/features/orders/api/orders.api.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { retryQueuedThermalPrint } from '@/lib/printer-bridge.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useOfflineSyncStore } from '@/stores/offline-sync.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CloudOff,
  Printer,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wifi,
} from 'lucide-react';
import { toast } from 'sonner';

export function SyncStatusDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const queryClient = useQueryClient();

  const isOnline = useOfflineSyncStore((s) => s.isOnline);
  const pendingOrders = useOfflineSyncStore((s) => s.pendingOrders);
  const failedPrints = useOfflineSyncStore((s) => s.failedPrints);
  const syncLogs = useOfflineSyncStore((s) => s.syncLogs);
  const lastSyncedAt = useOfflineSyncStore((s) => s.lastSyncedAt);
  const markOrderResolved = useOfflineSyncStore((s) => s.markOrderResolved);
  const markOrderConflict = useOfflineSyncStore((s) => s.markOrderConflict);
  const markSyncedNow = useOfflineSyncStore((s) => s.markSyncedNow);
  const removeFailedPrintJob = useOfflineSyncStore((s) => s.removeFailedPrintJob);

  const syncMutation = useMutation({
    mutationFn: async () => {
      let synced = 0;
      let deduplicated = 0;
      let conflicts = 0;

      // Sequential replay preserves FIFO ordering and isolates conflict/validation tickets
      for (const entry of pendingOrders) {
        try {
          const res = await ordersApi.syncOfflineOrders(outletId!, [entry]);
          const first = res.results[0];
          const status = first?.status ?? 'SYNCED';
          if (status === 'DEDUPLICATED') deduplicated += 1;
          else synced += 1;

          await markOrderResolved(entry.idempotencyKey, {
            clientTempId: entry.clientTempId,
            idempotencyKey: entry.idempotencyKey,
            status,
            orderNumber: first?.orderNumber,
          });
        } catch (err) {
          conflicts += 1;
          await markOrderConflict(
            entry.idempotencyKey,
            entry.clientTempId,
            parseApiError(err).message,
          );
        }
      }

      return { synced, deduplicated, conflicts };
    },
    onSuccess: async ({ synced, deduplicated, conflicts }) => {
      markSyncedNow();
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      if (conflicts > 0) {
        toast.warning(
          `Synced ${synced}, deduplicated ${deduplicated}, ${conflicts} ticket(s) flagged for review.`,
        );
      } else {
        toast.success(
          `Synced ${synced} order(s)${deduplicated ? ` (${deduplicated} deduplicated)` : ''}`,
        );
      }
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const handleRetryPrint = async (jobId: string) => {
    if (!outletId) return;
    const ok = await retryQueuedThermalPrint(jobId, outletId);
    if (ok) toast.success('Thermal print job dispatched');
    else toast.error('Thermal printer still unavailable');
  };

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="POS Offline Sync & Print Queue"
      description="AES-GCM encrypted 5-day queue for resilient offline billing & thermal KOT/receipt recovery."
      isBusy={syncMutation.isPending}
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-3">
          <div className="flex items-center gap-2.5">
            {isOnline ? (
              <Wifi className="size-4 text-emerald-600" aria-hidden="true" />
            ) : (
              <CloudOff className="size-4 text-amber-600" aria-hidden="true" />
            )}
            <div>
              <p className="text-sm font-semibold text-[var(--ink-primary)]">
                {isOnline ? 'Connected to Cloud API' : 'Offline Mode Active'}
              </p>
              <p className="text-xs text-[var(--ink-muted)]">
                Last Synced: {lastSyncedAt ? formatInTimezone(lastSyncedAt) : 'Session live'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              <ShieldCheck className="size-3" aria-hidden="true" />
              AES-GCM
            </span>
            <StatusBadge status={isOnline ? 'ACTIVE' : 'PENDING'} />
          </div>
        </div>

        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--ink-primary)]">
              Queued Offline Orders ({pendingOrders.length})
            </h3>
            {pendingOrders.length > 0 && outletId && isOnline ? (
              <Button
                type="button"
                size="sm"
                disabled={syncMutation.isPending}
                onClick={() => syncMutation.mutate()}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Replay All
              </Button>
            ) : null}
          </div>

          {pendingOrders.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--ink-muted)]">
              No pending offline orders waiting to synchronize.
            </p>
          ) : (
            <div className="space-y-2">
              {pendingOrders.map((entry) => (
                <div
                  key={entry.idempotencyKey}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-xs"
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span className="font-mono">{entry.clientTempId}</span>
                    <div className="flex items-center gap-2">
                      <span>{entry.orderType}</span>
                      <StatusBadge status={entry.syncStatus ?? 'QUEUED'} />
                    </div>
                  </div>
                  <p className="mt-1 text-[var(--ink-muted)]">
                    {entry.items.length} item(s) • Key:{' '}
                    <code>{entry.idempotencyKey.slice(0, 14)}...</code>
                  </p>
                  {entry.conflictMessage ? (
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                      <span className="inline-flex items-center gap-1">
                        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                        {entry.conflictMessage}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void markOrderResolved(entry.idempotencyKey, {
                            clientTempId: entry.clientTempId,
                            idempotencyKey: entry.idempotencyKey,
                            status: 'DISMISSED',
                          })
                        }
                        className="font-semibold underline"
                      >
                        Discard
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>

        {syncLogs.length > 0 ? (
          <section className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <h3 className="text-xs font-bold tracking-wide text-[var(--ink-secondary)] uppercase">
              Recent Sync & Deduplication Log
            </h3>
            <div className="space-y-1.5">
              {syncLogs.slice(0, 5).map((log) => (
                <div
                  key={`${log.idempotencyKey}-${log.timestamp}`}
                  className="flex items-center justify-between rounded-lg bg-[var(--surface-muted)] px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-mono">
                    {log.clientTempId}
                    {log.orderNumber ? ` -> #${log.orderNumber}` : ''}
                  </span>
                  <StatusBadge status={log.status} />
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <section className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink-primary)]">
            <Printer className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
            Failed Print Jobs ({failedPrints.length})
          </h3>
          {failedPrints.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--ink-muted)]">
              All thermal KOT & receipt print jobs succeeded.
            </p>
          ) : (
            <div className="space-y-2">
              {failedPrints.map((job) => (
                <div
                  key={job.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/50 p-3 text-xs dark:border-rose-900 dark:bg-rose-950/30"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{job.label}</p>
                    <p className="truncate text-[var(--ink-muted)]">{job.error}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {outletId ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleRetryPrint(job.id)}
                      >
                        Retry
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Clear print job"
                      onClick={() => removeFailedPrintJob(job.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </SideDrawer>
  );
}
