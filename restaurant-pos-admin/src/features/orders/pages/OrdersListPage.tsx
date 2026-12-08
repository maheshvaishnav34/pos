import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { tablesApi } from '@/features/tables/api/tables.api.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency } from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowRightLeft, Combine, Pause, Play, Split } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ordersApi, type PosOrderRecord } from '../api/orders.api.js';
import { MergeOrdersDrawer } from '../components/MergeOrdersDrawer.js';
import { SplitByItemDrawer } from '../components/SplitByItemDrawer.js';

export function OrdersListPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [transferOrder, setTransferOrder] = useState<PosOrderRecord | null>(null);
  const [toTableId, setToTableId] = useState('');
  const [splitOrder, setSplitOrder] = useState<PosOrderRecord | null>(null);
  const [mergeTarget, setMergeTarget] = useState<PosOrderRecord | null>(null);

  const query = useQuery({
    queryKey: outletId ? queryKeys.orders.list(outletId, { page }) : ['orders', 'list'],
    queryFn: () => ordersApi.listOrders(outletId!, { page, limit: 20 }),
    enabled: Boolean(outletId),
  });

  const tablesQuery = useQuery({
    queryKey: outletId ? queryKeys.tables.list(outletId) : ['tables', 'list'],
    queryFn: () => tablesApi.listTables(outletId!),
    enabled: Boolean(outletId && transferOrder),
  });

  const holdMutation = useMutation({
    mutationFn: ({ id, hold }: { id: string; hold: boolean }) =>
      hold ? ordersApi.holdOrder(id) : ordersApi.resumeOrder(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      toast.success('Order hold state updated');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const transferMutation = useMutation({
    mutationFn: () => ordersApi.transferTable(transferOrder!.id, toTableId),
    onSuccess: async () => {
      setTransferOrder(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      toast.success('Order transferred to new table');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<PosOrderRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'orderNumber',
        header: 'Order #',
        cell: ({ row }) => (
          <div>
            <p className="font-mono font-bold text-[var(--ink-primary)]">
              {row.original.orderNumber}
            </p>
            <p className="text-xs text-[var(--ink-muted)]">
              {row.original.orderType} • {row.original.guestName ?? 'Walk-in'}
            </p>
          </div>
        ),
      },
      {
        id: 'total',
        header: 'Total (Due)',
        cell: ({ row }) => (
          <div className="tabular-nums">
            <p className="font-semibold">{formatCurrency(row.original.totalAmount)}</p>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Due: {formatCurrency(row.original.balanceDue)}
            </p>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <StatusBadge status={row.original.status} />
            {row.original.isHeld ? <StatusBadge status="PENDING" /> : null}
          </div>
        ),
      },
      {
        id: 'createdAt',
        header: 'Created',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {formatInTimezone(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              title={row.original.isHeld ? 'Resume Order' : 'Hold Order'}
              onClick={() =>
                holdMutation.mutate({ id: row.original.id, hold: !row.original.isHeld })
              }
            >
              {row.original.isHeld ? (
                <Play className="size-4" aria-hidden="true" />
              ) : (
                <Pause className="size-4" aria-hidden="true" />
              )}
            </Button>
            {row.original.orderType === 'DINE_IN' ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                title="Transfer Table"
                onClick={() => {
                  setTransferOrder(row.original);
                  setToTableId('');
                }}
              >
                <ArrowRightLeft className="size-4" aria-hidden="true" />
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              title="Split Bill (Items or Amount)"
              onClick={() => setSplitOrder(row.original)}
            >
              <Split className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              title="Merge Other Orders Into This Bill"
              onClick={() => setMergeTarget(row.original)}
            >
              <Combine className="size-4" aria-hidden="true" />
            </Button>
          </div>
        ),
      },
    ],
    [holdMutation],
  );

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Orders History & Controls"
          description="Split, merge, hold, resume & transfer tables."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Orders" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders History & Controls"
        description="Hold/resume open tickets, transfer dine-in tables, merge bills, and split by item or amount."
      />

      <DataTable
        caption="Outlet orders list"
        columns={columns}
        data={query.data?.items ?? []}
        meta={query.data?.meta}
        isLoading={query.isLoading}
        onPageChange={setPage}
      />

      <SideDrawer
        open={Boolean(transferOrder)}
        onOpenChange={(o) => !o && setTransferOrder(null)}
        title={`Transfer Table: ${transferOrder?.orderNumber ?? ''}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            transferMutation.mutate();
          }}
          className="space-y-4"
        >
          <select
            required
            value={toTableId}
            onChange={(e) => setToTableId(e.target.value)}
            className="h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
          >
            <option value="">Select destination table...</option>
            {(tablesQuery.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.tableNumber} ({t.status})
              </option>
            ))}
          </select>
          <Button type="submit" disabled={!toTableId || transferMutation.isPending}>
            Transfer Order
          </Button>
        </form>
      </SideDrawer>

      <SplitByItemDrawer order={splitOrder} onClose={() => setSplitOrder(null)} />

      <MergeOrdersDrawer
        targetOrder={mergeTarget}
        candidateOrders={query.data?.items ?? []}
        onClose={() => setMergeTarget(null)}
      />
    </div>
  );
}
