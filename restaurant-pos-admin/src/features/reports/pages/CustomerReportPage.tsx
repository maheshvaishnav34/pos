import { PageHeader } from '@/components/shared/PageHeader.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { formatCurrency } from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { reportsApi } from '../api/reports.api.js';
import { DateRangePicker, getInitialReportRange } from '../components/DateRangePicker.js';

export function CustomerReportPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const [range, setRange] = useState(getInitialReportRange);

  const retentionQuery = useQuery({
    queryKey: outletId
      ? queryKeys.reports.data(outletId, 'cust-ret', { ...range })
      : ['reports', 'cust-ret', 'none'],
    queryFn: () => reportsApi.getCustomerNewVsRepeat(outletId!, range.from, range.to),
    enabled: Boolean(outletId),
  });

  const liabilityQuery = useQuery({
    queryKey: outletId
      ? queryKeys.reports.data(outletId, 'cust-loyalty', {})
      : ['reports', 'cust-loy', 'none'],
    queryFn: () => reportsApi.getCustomerLoyaltyLiability(outletId!),
    enabled: Boolean(outletId),
  });

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Customer & Loyalty Reports" description="Retention & point liability." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Customer Reports" />
      </div>
    );
  }

  const r = retentionQuery.data;
  const l = liabilityQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Retention & Loyalty Liability"
        description="Analyze new vs repeat dining orders and outstanding loyalty point balances."
        actions={<DateRangePicker value={range} onChange={setRange} />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">New Customer Orders</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{r?.newCustomerOrders ?? '—'}</p>
          <p className="text-xs text-[var(--ink-secondary)]">
            {r ? formatCurrency(r.newCustomerRevenue) : ''}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Repeat Customer Orders</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{r?.repeatCustomerOrders ?? '—'}</p>
          <p className="text-xs text-[var(--ink-secondary)]">
            {r ? formatCurrency(r.repeatCustomerRevenue) : ''}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Outstanding Loyalty Points</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--brand-primary)]">
            {l?.totalOutstandingPoints ?? '—'}
          </p>
          <p className="text-xs text-[var(--ink-secondary)]">
            {l ? `${l.activeCustomersWithPoints} active point holders` : ''}
          </p>
        </div>
      </div>
    </div>
  );
}
