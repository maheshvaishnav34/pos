import { PageHeader } from '@/components/shared/PageHeader.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { formatCurrency } from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { reportsApi } from '../api/reports.api.js';
import { DateRangePicker, getInitialReportRange } from '../components/DateRangePicker.js';

export function FinanceReportPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const [range, setRange] = useState(getInitialReportRange);

  const query = useQuery({
    queryKey: outletId
      ? queryKeys.reports.data(outletId, 'finance', { ...range })
      : ['reports', 'fin', 'none'],
    queryFn: () => reportsApi.getFinanceSummary(outletId!, range.from, range.to),
    enabled: Boolean(outletId),
  });

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Finance Summary"
          description="Taxes, discounts, refunds & net revenue."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Finance Reports" />
      </div>
    );
  }

  const f = query.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial & Tax Reconciliation"
        description="Gross sales, discounts, tax ledger breakdown, refunds, and net billed revenue."
        actions={<DateRangePicker value={range} onChange={setRange} />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Gross Sales</p>
          <p className="mt-1 text-xl font-bold tabular-nums">
            {f ? formatCurrency(f.grossSales) : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Total Tax Collected</p>
          <p className="mt-1 text-xl font-bold tabular-nums">
            {f ? formatCurrency(f.totalTax) : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Refunds Issued</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[var(--status-danger)]">
            {f ? formatCurrency(f.totalRefunds) : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Net Revenue</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[var(--status-success)]">
            {f ? formatCurrency(f.netRevenue) : '—'}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
        <h3 className="mb-3 text-sm font-bold">Tax Ledger Breakdown</h3>
        <div className="space-y-2 text-xs">
          {(f?.taxBreakdown ?? []).map((t) => (
            <div
              key={t.taxLabel}
              className="flex items-center justify-between border-b border-[var(--border-subtle)] py-2 last:border-none"
            >
              <span className="font-semibold">{t.taxLabel}</span>
              <span className="tabular-nums">
                Taxable: {formatCurrency(t.taxableAmount)} • Tax:{' '}
                <strong>{formatCurrency(t.taxAmount)}</strong>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
