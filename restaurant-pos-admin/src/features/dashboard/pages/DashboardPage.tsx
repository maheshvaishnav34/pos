import { DependencyNotice } from '@/components/shared/DependencyNotice.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { Button } from '@/components/ui/button.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { dashboardApi } from '../api/dashboard.api.js';
import { AiCopilotDrawer } from '../components/AiCopilotDrawer.js';
import { DashboardFilterBar } from '../components/DashboardFilterBar.js';
import { KpiSummaryGrid } from '../components/KpiSummaryGrid.js';
import { OrderStatusChart } from '../components/OrderStatusChart.js';
import { OutletComparisonTable } from '../components/OutletComparisonTable.js';
import { RecentOrdersCard } from '../components/RecentOrdersCard.js';
import { RevenueBreakdownCard } from '../components/RevenueBreakdownCard.js';
import { SalesTrendChart } from '../components/SalesTrendChart.js';
import { TopProductsCard } from '../components/TopProductsCard.js';
import { useDashboardFilters } from '../hooks/useDashboardFilters.js';

export function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const canViewRevenue = hasPermission(user, PERMISSIONS.BILLING_VIEW);

  const {
    period,
    startDate,
    endDate,
    timezone,
    isCustomValid,
    customRangeError,
    queryParams,
    setPeriod,
    setCustomDates,
    setTimezone,
  } = useDashboardFilters();

  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersStatusFilter, setOrdersStatusFilter] = useState('');
  const [copilotOpen, setCopilotOpen] = useState(false);

  const summaryQuery = useQuery({
    queryKey: queryKeys.dashboard.summary({ ...queryParams }),
    queryFn: () => dashboardApi.getSummary(queryParams),
    enabled: isCustomValid,
  });

  const salesQuery = useQuery({
    queryKey: queryKeys.dashboard.sales({ ...queryParams }),
    queryFn: () => dashboardApi.getSales(queryParams),
    enabled: isCustomValid,
  });

  const ordersQuery = useQuery({
    queryKey: queryKeys.dashboard.orders({ ...queryParams }),
    queryFn: () => dashboardApi.getOrders(queryParams),
    enabled: isCustomValid,
  });

  const revenueQuery = useQuery({
    queryKey: queryKeys.dashboard.revenue({ ...queryParams }),
    queryFn: () => dashboardApi.getRevenue(queryParams),
    enabled: isCustomValid && canViewRevenue,
  });

  const outletsQuery = useQuery({
    queryKey: queryKeys.dashboard.outlets({ ...queryParams }),
    queryFn: () => dashboardApi.getOutlets(queryParams),
    enabled: isCustomValid,
  });

  const recentOrdersParams = {
    ...queryParams,
    page: ordersPage,
    limit: 10,
    ...(ordersStatusFilter ? { status: ordersStatusFilter } : {}),
  };

  const recentOrdersQuery = useQuery({
    queryKey: queryKeys.dashboard.recentOrders(recentOrdersParams),
    queryFn: () => dashboardApi.getRecentOrders(recentOrdersParams),
    enabled: isCustomValid,
  });

  const topProductsParams = { ...queryParams, limit: 5 };
  const topProductsQuery = useQuery({
    queryKey: queryKeys.dashboard.topProducts(topProductsParams),
    queryFn: () => dashboardApi.getTopProducts(topProductsParams),
    enabled: isCustomValid,
  });

  const handleRefresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
  };

  const firstError = summaryQuery.error ?? outletsQuery.error ?? salesQuery.error;
  const isRefreshing = summaryQuery.isFetching || salesQuery.isFetching || outletsQuery.isFetching;

  return (
    <section aria-labelledby="main-content" className="space-y-6">
      <PageHeader
        title="Owner & Outlet Dashboard"
        description="Consolidated performance overview, outlet comparisons, and revenue indicators scoped to your authorization."
        actions={
          <Button type="button" variant="outline" size="sm" onClick={() => setCopilotOpen(true)}>
            <Sparkles className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
            AI Copilot
          </Button>
        }
      />

      <DashboardFilterBar
        period={period}
        startDate={startDate}
        endDate={endDate}
        timezone={timezone}
        customRangeError={customRangeError}
        resolvedDateRange={summaryQuery.data?.dateRange}
        resolvedCurrency={summaryQuery.data?.scope.currency}
        isRefreshing={isRefreshing}
        onPeriodChange={(next) => {
          setOrdersPage(1);
          setPeriod(next);
        }}
        onCustomDatesChange={(nextStart, nextEnd) => {
          setOrdersPage(1);
          setCustomDates(nextStart, nextEnd);
        }}
        onTimezoneChange={setTimezone}
        onRefresh={handleRefresh}
      />

      {firstError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300/60 bg-[var(--status-danger-bg)] px-4 py-3 text-sm text-[var(--status-danger)]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <span>{parseApiError(firstError).message}</span>
          </div>
          <Button variant="outline" size="sm" onClick={handleRefresh}>
            Retry
          </Button>
        </div>
      ) : null}

      {summaryQuery.data?.dependencies ? (
        <DependencyNotice dependencies={summaryQuery.data.dependencies} />
      ) : null}

      <KpiSummaryGrid summary={summaryQuery.data} isLoading={summaryQuery.isLoading} />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <SalesTrendChart data={salesQuery.data} isLoading={salesQuery.isLoading} />
        </div>
        <div>
          <OrderStatusChart data={ordersQuery.data} isLoading={ordersQuery.isLoading} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <RevenueBreakdownCard
          data={revenueQuery.data}
          isLoading={revenueQuery.isLoading}
          hasBillingPermission={canViewRevenue}
        />
        <TopProductsCard data={topProductsQuery.data} isLoading={topProductsQuery.isLoading} />
      </div>

      <OutletComparisonTable data={outletsQuery.data} isLoading={outletsQuery.isLoading} />

      <RecentOrdersCard
        data={recentOrdersQuery.data}
        isLoading={recentOrdersQuery.isLoading}
        statusFilter={ordersStatusFilter}
        onStatusFilterChange={(nextStatus) => {
          setOrdersPage(1);
          setOrdersStatusFilter(nextStatus);
        }}
        onPageChange={setOrdersPage}
      />

      <AiCopilotDrawer open={copilotOpen} onOpenChange={setCopilotOpen} />
    </section>
  );
}
