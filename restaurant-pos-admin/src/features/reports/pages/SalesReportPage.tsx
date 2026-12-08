import { PageHeader } from '@/components/shared/PageHeader.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { formatCurrency, parseDecimal } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AiCopilotDrawer } from '@/features/dashboard/components/AiCopilotDrawer.js';
import { reportsApi } from '../api/reports.api.js';
import { AiReportInsightsBanner } from '../components/AiReportInsightsBanner.js';
import { DateRangePicker, getInitialReportRange } from '../components/DateRangePicker.js';
import { ExportButton } from '../components/ExportButton.js';

export function SalesReportPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const user = useAuthStore((s) => s.user);
  const canExport = hasPermission(user, PERMISSIONS.REPORTS_EXPORT);
  const [range, setRange] = useState(getInitialReportRange);
  const [copilotOpen, setCopilotOpen] = useState(false);

  const summaryQuery = useQuery({
    queryKey: outletId
      ? queryKeys.reports.data(outletId, 'sales-summary', { ...range })
      : ['reports', 'sales', 'none'],
    queryFn: () => reportsApi.getSalesSummary(outletId!, range.from, range.to),
    enabled: Boolean(outletId),
  });

  const hourlyQuery = useQuery({
    queryKey: outletId
      ? queryKeys.reports.data(outletId, 'sales-hourly', { date: range.to })
      : ['reports', 'hourly', 'none'],
    queryFn: () => reportsApi.getSalesHourly(outletId!, range.to),
    enabled: Boolean(outletId),
  });

  const categoryQuery = useQuery({
    queryKey: outletId
      ? queryKeys.reports.data(outletId, 'sales-cat', { ...range })
      : ['reports', 'cat', 'none'],
    queryFn: () => reportsApi.getSalesByCategory(outletId!, range.from, range.to),
    enabled: Boolean(outletId),
  });

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Sales Reports" description="Outlet sales revenue & hourly metrics." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Sales Reports" />
      </div>
    );
  }

  const s = summaryQuery.data;
  const hourlyData = (hourlyQuery.data?.hours ?? []).map((h) => ({
    label: h.label,
    netSales: parseDecimal(h.netSales).toNumber(),
    orders: h.orderCount,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Reports"
        description="Revenue totals, hourly peak curves, and category sales performance."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DateRangePicker value={range} onChange={setRange} />
            {canExport ? (
              <ExportButton
                outletId={outletId}
                reportType="SALES_SUMMARY"
                parameters={{ from: range.from, to: range.to }}
              />
            ) : null}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs font-medium text-[var(--ink-muted)]">Net Sales</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--ink-primary)]">
            {s ? formatCurrency(s.netSales) : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs font-medium text-[var(--ink-muted)]">Completed Orders</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--ink-primary)]">
            {s ? s.completedOrdersCount : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs font-medium text-[var(--ink-muted)]">Average Order Value</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--ink-primary)]">
            {s ? formatCurrency(s.averageOrderValue) : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs font-medium text-[var(--ink-muted)]">Tax & Discounts</p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--ink-secondary)]">
            Tax {s ? formatCurrency(s.totalTax) : '—'} • Disc{' '}
            {s ? formatCurrency(s.totalDiscount) : '—'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <h3 className="mb-3 text-sm font-bold">Hourly Net Sales ({range.to})</h3>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={hourlyData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Area type="monotone" dataKey="netSales" stroke="#d92b3a" fill="#d92b3a33" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <h3 className="mb-3 text-sm font-bold">Hourly Orders ({range.to})</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={hourlyData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="orders" fill="#2563eb" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
        <h3 className="mb-3 text-sm font-bold">Category Breakdown</h3>
        <div className="space-y-2 text-xs">
          {(categoryQuery.data?.categories ?? []).map((cat) => (
            <div
              key={cat.categoryId ?? cat.categoryName}
              className="flex items-center justify-between border-b border-[var(--border-subtle)] py-2 last:border-none"
            >
              <span className="font-medium">{cat.categoryName}</span>
              <span className="tabular-nums">
                {cat.quantitySold} sold • <strong>{formatCurrency(cat.netSales)}</strong>
              </span>
            </div>
          ))}
        </div>
      </div>

      <AiReportInsightsBanner
        summaryText={
          summaryQuery.data
            ? `Period Net Sales: ${formatCurrency(summaryQuery.data.netSales)} across ${summaryQuery.data.totalOrders} orders (AOV ${formatCurrency(summaryQuery.data.averageOrderValue)}).`
            : 'Ask AI Copilot to compare top categories, peak hours, or outlet variances.'
        }
        onOpenCopilot={() => setCopilotOpen(true)}
      />

      <AiCopilotDrawer open={copilotOpen} onOpenChange={setCopilotOpen} />
    </div>
  );
}
