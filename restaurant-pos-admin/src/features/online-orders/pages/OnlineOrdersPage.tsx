import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency } from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { createAdminSocket } from '@/lib/socket.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowRight, Check, Clock, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { onlineOrdersApi, type OnlineOrderRecord } from '../api/online-orders.api.js';

const DELIVERY_STEPS = [
  'ACCEPTED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
] as const;

function playNotificationChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Browser autoplay guard or headless mode
  }
}

function formatPromisedCountdown(promisedAt?: string | null): string | null {
  if (!promisedAt) return null;
  const diffMin = Math.round((new Date(promisedAt).getTime() - Date.now()) / 60_000);
  if (diffMin < 0) return `${Math.abs(diffMin)}m overdue`;
  return `${diffMin}m left`;
}

export function OnlineOrdersPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const accessToken = useAuthStore((s) => s.accessToken);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [rejectTarget, setRejectTarget] = useState<OnlineOrderRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [, setClockTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setClockTick((t) => t + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!outletId || !accessToken) return;
    const socket = createAdminSocket('/notifications');
    socket.connect();
    socket.on('online_order:new', (payload: { orderNumber?: string; platform?: string }) => {
      if (soundEnabled) playNotificationChime();
      toast.info(
        `New online order ${payload?.orderNumber ?? ''} (${payload?.platform ?? 'Aggregator'})`,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.onlineOrders.all });
    });
    return () => {
      socket.off('online_order:new');
      socket.disconnect();
    };
  }, [outletId, accessToken, soundEnabled, queryClient]);

  const query = useQuery({
    queryKey: outletId ? queryKeys.onlineOrders.list(outletId, { page }) : ['online-orders'],
    queryFn: () => onlineOrdersApi.list(outletId!, { page, limit: 20 }),
    enabled: Boolean(outletId),
    refetchInterval: 20_000,
  });

  const acceptMutation = useMutation({
    mutationFn: (id: string) => onlineOrdersApi.accept(id, 25),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.onlineOrders.all });
      toast.success('Online order accepted');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const stepDeliveryMutation = useMutation({
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: string }) =>
      onlineOrdersApi.updateDeliveryStatus(id, nextStatus),
    onSuccess: async (_, vars) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.onlineOrders.all });
      toast.success(`Delivery updated to ${vars.nextStatus.replaceAll('_', ' ')}`);
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const rejectMutation = useMutation({
    mutationFn: () => onlineOrdersApi.reject(rejectTarget!.id, rejectReason.trim()),
    onSuccess: async () => {
      setRejectTarget(null);
      setRejectReason('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.onlineOrders.all });
      toast.success('Online order rejected');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<OnlineOrderRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'order',
        header: 'Order / Platform',
        cell: ({ row }) => {
          const countdown = formatPromisedCountdown(row.original.promisedAt);
          return (
            <div>
              <p className="font-semibold text-[var(--ink-primary)]">
                {row.original.aggregatorPlatform ?? row.original.orderType} •{' '}
                <code>{row.original.aggregatorOrderId ?? row.original.orderNumber}</code>
              </p>
              <p className="text-xs text-[var(--ink-muted)]">
                {row.original.guestName ?? 'Guest'} • {formatInTimezone(row.original.createdAt)}
              </p>
              {countdown ? (
                <span
                  className={`mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    countdown.includes('overdue')
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                  }`}
                >
                  <Clock className="size-3" aria-hidden="true" />
                  SLA: {countdown}
                </span>
              ) : null}
            </div>
          );
        },
      },
      {
        id: 'value',
        header: 'Gross / Net',
        cell: ({ row }) => (
          <div className="tabular-nums text-xs">
            <p className="font-semibold">{formatCurrency(row.original.totalAmount)}</p>
            <p className="text-[var(--ink-muted)]">
              Net: {formatCurrency(row.original.netOrderValue ?? row.original.totalAmount)}
            </p>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Delivery Stepper',
        cell: ({ row }) => {
          const current = row.original.deliveryStatus ?? 'PENDING';
          const currentIdx = DELIVERY_STEPS.indexOf(current as (typeof DELIVERY_STEPS)[number]);
          return (
            <div className="space-y-1.5">
              <StatusBadge status={row.original.deliveryStatus ?? row.original.status} />
              {currentIdx >= 0 ? (
                <div className="flex items-center gap-1">
                  {DELIVERY_STEPS.map((st, idx) => (
                    <span
                      key={st}
                      title={st.replaceAll('_', ' ')}
                      className={`h-1.5 w-5 rounded-full ${
                        idx <= currentIdx
                          ? 'bg-[var(--brand-primary)]'
                          : 'bg-[var(--border-strong)]'
                      }`}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => {
          const current = row.original.deliveryStatus;
          const idx = current
            ? DELIVERY_STEPS.indexOf(current as (typeof DELIVERY_STEPS)[number])
            : -1;
          const nextStep =
            idx >= 0 && idx < DELIVERY_STEPS.length - 1 ? DELIVERY_STEPS[idx + 1] : null;

          return (
            <div className="flex justify-end gap-1">
              {row.original.status === 'DRAFT' || !row.original.deliveryStatus ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => acceptMutation.mutate(row.original.id)}
                  >
                    <Check className="size-3.5" aria-hidden="true" />
                    Accept
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="text-[var(--status-danger)]"
                    onClick={() => setRejectTarget(row.original)}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    Reject
                  </Button>
                </>
              ) : nextStep ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={stepDeliveryMutation.isPending}
                  onClick={() =>
                    stepDeliveryMutation.mutate({ id: row.original.id, nextStatus: nextStep })
                  }
                >
                  {nextStep.replaceAll('_', ' ')}
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ],
    [acceptMutation, stepDeliveryMutation],
  );

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Unified Online Order Inbox"
          description="Zomato, Swiggy, Website & QR delivery orders."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Online Orders" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Unified Online Order Inbox"
        description="Accept or reject aggregator/QR orders with live chime alerts & delivery SLA tracking."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSoundEnabled((prev) => !prev)}
          >
            {soundEnabled ? (
              <Volume2 className="size-4 text-emerald-600" aria-hidden="true" />
            ) : (
              <VolumeX className="size-4 text-[var(--ink-muted)]" aria-hidden="true" />
            )}
            {soundEnabled ? 'Chime On' : 'Muted'}
          </Button>
        }
      />

      <DataTable
        caption="Online and aggregator orders"
        columns={columns}
        data={query.data?.items ?? []}
        meta={query.data?.meta}
        isLoading={query.isLoading}
        onPageChange={setPage}
        emptyTitle="No online orders yet"
        emptyDescription="Incoming Zomato, Swiggy, QR, and website orders will appear here."
      />

      <SideDrawer
        open={Boolean(rejectTarget)}
        onOpenChange={(o) => !o && setRejectTarget(null)}
        title="Reject Online Order"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            rejectMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            required
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason (e.g. Kitchen closed / Item out of stock)"
          />
          <Button type="submit" variant="destructive" disabled={rejectMutation.isPending}>
            Confirm Reject
          </Button>
        </form>
      </SideDrawer>
    </div>
  );
}
