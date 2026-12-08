import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import {
  DateRangePicker,
  getInitialReportRange,
} from '@/features/reports/components/DateRangePicker.js';
import type { ReportDateRange } from '@/features/reports/types/reports.types.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatCurrency } from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { onlineOrdersApi, type OnlineReconciliationSummary } from '../api/online-orders.api.js';

export function OnlineReconciliationPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const queryClient = useQueryClient();
  const [range, setRange] = useState<ReportDateRange>(getInitialReportRange);
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [platform, setPlatform] = useState('ZOMATO');
  const [grossSales, setGrossSales] = useState('');
  const [commissionTotal, setCommissionTotal] = useState('');
  const [payoutReference, setPayoutReference] = useState('');

  const query = useQuery({
    queryKey: businessId
      ? queryKeys.onlineOrders.reconciliation(businessId, { ...range })
      : ['online-orders', 'recon'],
    queryFn: () => onlineOrdersApi.getReconciliation(businessId!, range),
    enabled: Boolean(businessId),
  });

  const createPayoutMutation = useMutation({
    mutationFn: () =>
      onlineOrdersApi.createPayout(businessId!, {
        platform: platform.trim().toUpperCase(),
        periodStart: range.from,
        periodEnd: range.to,
        grossSales: grossSales.trim(),
        commissionTotal: commissionTotal.trim(),
        payoutReference: payoutReference.trim() || undefined,
      }),
    onSuccess: async () => {
      setPayoutOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.onlineOrders.all });
      toast.success('Aggregator payout batch recorded');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const platformCols: ColumnDef<OnlineReconciliationSummary['platforms'][number], unknown>[] =
    useMemo(
      () => [
        { id: 'platform', header: 'Platform', accessorKey: 'platform' },
        { id: 'orders', header: 'Orders', accessorKey: 'ordersCount' },
        {
          id: 'gross',
          header: 'Gross Sales',
          cell: ({ row }) => (
            <span className="tabular-nums">{formatCurrency(row.original.grossSales)}</span>
          ),
        },
        {
          id: 'commission',
          header: 'Commission',
          cell: ({ row }) => (
            <span className="tabular-nums text-[var(--status-danger)]">
              {formatCurrency(row.original.commissionTotal)}
            </span>
          ),
        },
        {
          id: 'net',
          header: 'Net Receivable',
          cell: ({ row }) => (
            <span className="font-bold tabular-nums text-[var(--status-success)]">
              {formatCurrency(row.original.netReceivable)}
            </span>
          ),
        },
      ],
      [],
    );

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Aggregator Reconciliation" description="Commissions & net payouts." />
        <TenantScopeRequiredNotice scope="business" moduleName="Aggregator Reconciliation" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Aggregator Commission & Payout Reconciliation"
        description="Track platform-wise gross sales, commissions, and record settlement payouts."
        actions={
          <Button type="button" onClick={() => setPayoutOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            Record Payout Batch
          </Button>
        }
      />

      <DateRangePicker value={range} onChange={setRange} />

      <DataTable
        caption="Aggregator platform breakdown"
        columns={platformCols}
        data={query.data?.platforms ?? []}
        isLoading={query.isLoading}
        emptyTitle="No online sales in period"
        emptyDescription="Online channel sales and commissions will appear here."
      />

      <div className="space-y-2">
        <h2 className="text-base font-bold">Recorded Payout Settlements</h2>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {(query.data?.payouts ?? []).map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 text-xs shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-[var(--ink-primary)]">{p.platform}</span>
                <StatusBadge status={p.status} />
              </div>
              <p className="mt-2 text-lg font-bold tabular-nums">
                {formatCurrency(p.netReceivable)}
              </p>
              <p className="text-[var(--ink-muted)]">
                Gross: {formatCurrency(p.grossSales)} • Comm: {formatCurrency(p.commissionTotal)}
              </p>
              {p.payoutReference ? (
                <p className="mt-1 font-mono text-[11px]">Ref: {p.payoutReference}</p>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      <SideDrawer open={payoutOpen} onOpenChange={setPayoutOpen} title="Record Aggregator Payout">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createPayoutMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            required
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            placeholder="ZOMATO / SWIGGY"
          />
          <Input
            required
            value={grossSales}
            onChange={(e) => setGrossSales(e.target.value)}
            placeholder="Gross Sales (e.g. 25000.00)"
            className="tabular-nums"
          />
          <Input
            required
            value={commissionTotal}
            onChange={(e) => setCommissionTotal(e.target.value)}
            placeholder="Commission Total (e.g. 5500.00)"
            className="tabular-nums"
          />
          <Input
            value={payoutReference}
            onChange={(e) => setPayoutReference(e.target.value)}
            placeholder="UTR / Settlement Reference"
          />
          <Button type="submit" disabled={createPayoutMutation.isPending}>
            Save Settlement Batch
          </Button>
        </form>
      </SideDrawer>
    </div>
  );
}
