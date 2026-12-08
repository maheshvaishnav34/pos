import { PageHeader } from '@/components/shared/PageHeader.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { formatCurrency } from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { reportsApi } from '../api/reports.api.js';
import { DateRangePicker, getInitialReportRange } from '../components/DateRangePicker.js';

export function MenuReportPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const [range, setRange] = useState(getInitialReportRange);

  const topQuery = useQuery({
    queryKey: outletId
      ? queryKeys.reports.data(outletId, 'menu-top', { ...range })
      : ['reports', 'menu', 'none'],
    queryFn: () => reportsApi.getMenuTopItems(outletId!, range.from, range.to),
    enabled: Boolean(outletId),
  });

  const foodCostQuery = useQuery({
    queryKey: outletId
      ? queryKeys.reports.data(outletId, 'menu-cost', { ...range })
      : ['reports', 'cost', 'none'],
    queryFn: () => reportsApi.getMenuFoodCost(outletId!, range.from, range.to),
    enabled: Boolean(outletId),
  });

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Menu Performance" description="Top items & theoretical food cost." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Menu Performance Report" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Menu Engineering & Food Cost"
        description="Track best-selling dishes and theoretical recipe food-cost percentages."
        actions={<DateRangePicker value={range} onChange={setRange} />}
      />

      {foodCostQuery.data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
            <p className="text-xs text-[var(--ink-muted)]">Item Revenue</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {formatCurrency(foodCostQuery.data.totalRevenue)}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
            <p className="text-xs text-[var(--ink-muted)]">Theoretical Food Cost</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {formatCurrency(foodCostQuery.data.totalFoodCost)}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
            <p className="text-xs text-[var(--ink-muted)]">Overall Food Cost %</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--brand-primary)]">
              {foodCostQuery.data.overallFoodCostPercent}%
            </p>
          </div>
        </div>
      ) : null}

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
        <h3 className="mb-3 text-sm font-bold">Top Selling Items</h3>
        <div className="space-y-2 text-xs">
          {(topQuery.data?.items ?? []).map((item) => (
            <div
              key={item.menuItemId}
              className="flex items-center justify-between border-b border-[var(--border-subtle)] py-2 last:border-none"
            >
              <span className="font-semibold">{item.name}</span>
              <span className="tabular-nums">
                {item.quantitySold} qty • <strong>{formatCurrency(item.revenue)}</strong>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
