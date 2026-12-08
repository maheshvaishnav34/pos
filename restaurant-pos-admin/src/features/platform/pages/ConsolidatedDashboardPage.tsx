import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { formatCurrency } from '@/lib/decimal.js';
import { AiCopilotDrawer } from '@/features/dashboard/components/AiCopilotDrawer.js';
import {
  DateRangePicker,
  getInitialReportRange,
} from '@/features/reports/components/DateRangePicker.js';
import type { ReportDateRange } from '@/features/reports/types/reports.types.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import type { ColumnDef } from '@tanstack/react-table';
import {
  AlertTriangle,
  Banknote,
  Building2,
  Clock,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ConsolidatedMetricCard } from '../components/ConsolidatedMetricCard.js';
import { useConsolidatedMetrics } from '../hooks/useConsolidatedMetrics.js';
import type { OutletComparisonItem } from '../types/platform.types.js';

export function ConsolidatedDashboardPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const [range, setRange] = useState<ReportDateRange>(getInitialReportRange);
  const [copilotOpen, setCopilotOpen] = useState(false);

  const metrics = useConsolidatedMetrics(businessId, range);

  const chartData = useMemo(() => {
    const rows = metrics.comparison?.outlets ?? [];
    return rows.map((o) => ({
      name: o.outletCode || o.outletName,
      netSales: Number(o.netSales) || 0,
      orders: o.orderCount,
    }));
  }, [metrics.comparison]);

  const comparisonColumns: ColumnDef<OutletComparisonItem, unknown>[] = useMemo(
    () => [
      {
        id: 'outlet',
        header: 'Outlet',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-[var(--ink-primary)]">{row.original.outletName}</p>
            <p className="font-mono text-xs text-[var(--ink-muted)]">{row.original.outletCode}</p>
          </div>
        ),
      },
      {
        id: 'orders',
        header: 'Orders (Done)',
        cell: ({ row }) => (
          <span className="tabular-nums">
            {row.original.orderCount} ({row.original.completedOrdersCount})
          </span>
        ),
      },
      {
        id: 'netSales',
        header: 'Net Sales',
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {formatCurrency(row.original.netSales)}
          </span>
        ),
      },
      {
        id: 'aov',
        header: 'AOV',
        cell: ({ row }) => (
          <span className="tabular-nums">{formatCurrency(row.original.averageOrderValue)}</span>
        ),
      },
      {
        id: 'collected',
        header: 'Collected',
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {formatCurrency(row.original.paymentsCollected)}
          </span>
        ),
      },
      {
        id: 'alerts',
        header: 'Stock Alerts',
        cell: ({ row }) => (
          <span
            className={`font-semibold tabular-nums ${
              row.original.unacknowledgedAlerts > 0
                ? 'text-[var(--status-danger)]'
                : 'text-[var(--ink-muted)]'
            }`}
          >
            {row.original.unacknowledgedAlerts}
          </span>
        ),
      },
      {
        id: 'hours',
        header: 'Staff Hours',
        cell: ({ row }) => (
          <span className="tabular-nums text-xs text-[var(--ink-secondary)]">
            {(row.original.attendanceWorkMinutes / 60).toFixed(1)}h
          </span>
        ),
      },
    ],
    [],
  );

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Multi-Outlet Consolidated Rollup"
          description="Cross-branch revenue, order velocity, inventory alerts, and staff comparison."
        />
        <TenantScopeRequiredNotice scope="business" moduleName="Consolidated Business Analytics" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Multi-Outlet Consolidated Dashboard"
        description="Unified business rollup across all outlets with 5-minute Redis query caching."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setCopilotOpen(true)}>
              <Sparkles className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
              AI Copilot
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={metrics.isFetching}
              onClick={() => void metrics.refetchAll()}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Refresh Rollup
            </Button>
          </div>
        }
      />

      <DateRangePicker value={range} onChange={setRange} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <ConsolidatedMetricCard
          label="Net Sales"
          value={metrics.sales?.netSales ? `INR ${metrics.sales.netSales}` : 'INR 0.00'}
          hint={`Gross: INR ${metrics.sales?.grossSales ?? '0.00'}`}
          icon={<TrendingUp className="size-4" aria-hidden="true" />}
          cached={metrics.sales?.cached}
        />
        <ConsolidatedMetricCard
          label="Total Orders"
          value={metrics.orders?.totalOrders ?? metrics.sales?.totalOrders ?? 0}
          hint={`AOV: INR ${metrics.sales?.averageOrderValue ?? '0.00'}`}
          icon={<ShoppingBag className="size-4" aria-hidden="true" />}
          cached={metrics.orders?.cached}
        />
        <ConsolidatedMetricCard
          label="Payments Collected"
          value={
            metrics.payments?.totalCollected ? `INR ${metrics.payments.totalCollected}` : 'INR 0.00'
          }
          hint={`Refunds: INR ${metrics.payments?.totalRefunded ?? '0.00'}`}
          icon={<Banknote className="size-4" aria-hidden="true" />}
          cached={metrics.payments?.cached}
        />
        <ConsolidatedMetricCard
          label="Low Stock Alerts"
          value={metrics.inventory?.lowStockCount ?? 0}
          hint={`${metrics.inventory?.unacknowledgedAlerts ?? 0} unacknowledged`}
          icon={<AlertTriangle className="size-4" aria-hidden="true" />}
          cached={metrics.inventory?.cached}
        />
        <ConsolidatedMetricCard
          label="Active Outlets"
          value={metrics.comparison?.outlets.length ?? metrics.sales?.byOutlet.length ?? 0}
          hint="In comparison set"
          icon={<Building2 className="size-4" aria-hidden="true" />}
          cached={metrics.comparison?.cached}
        />
        <ConsolidatedMetricCard
          label="Attendance Logged"
          value={`${((metrics.staff?.totalWorkMinutes ?? 0) / 60).toFixed(1)}h`}
          hint={`${metrics.staff?.activeStaff ?? metrics.staff?.totalStaff ?? 0} staff members`}
          icon={<Clock className="size-4" aria-hidden="true" />}
          cached={metrics.staff?.cached}
        />
      </div>

      {chartData.length > 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-[var(--ink-primary)]">
            Outlet-by-Outlet Net Sales Comparison
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar
                  dataKey="netSales"
                  name="Net Sales (INR)"
                  fill="#e11d48"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : null}

      <DataTable
        caption="Outlet comparison breakdown"
        columns={comparisonColumns}
        data={metrics.comparison?.outlets ?? []}
        isLoading={metrics.isLoading}
        emptyTitle="No outlet comparison metrics"
        emptyDescription="Select a date range where outlets recorded orders or payments."
      />

      <AiCopilotDrawer open={copilotOpen} onOpenChange={setCopilotOpen} />
    </div>
  );
}
