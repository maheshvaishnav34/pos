import { Badge } from '@/components/ui/badge.js';
import { Card, CardContent } from '@/components/ui/card.js';
import { formatMoney } from '@/lib/money.js';
import type { DashboardSummaryResponse } from '@/types/dashboard.types.js';
import {
  ArrowDownRight,
  ArrowUpRight,
  IndianRupee,
  ReceiptText,
  ShoppingBag,
  Store,
  TrendingUp,
} from 'lucide-react';
import type { ReactNode } from 'react';

interface KpiCardProps {
  label: string;
  value: string;
  subtitle: string;
  icon: ReactNode;
  deltaPercent?: number | null;
  isLoading?: boolean;
}

function KpiCard({ label, value, subtitle, icon, deltaPercent, isLoading }: KpiCardProps) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
              {label}
            </p>
            {isLoading ? (
              <div className="mt-2 h-7 w-24 animate-pulse rounded-md bg-[var(--surface-muted)]" />
            ) : (
              <p className="mt-1.5 truncate text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
                {value}
              </p>
            )}
          </div>
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
            {icon}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="truncate text-[var(--ink-muted)]">{subtitle}</span>
          {typeof deltaPercent === 'number' ? (
            <Badge variant={deltaPercent >= 0 ? 'success' : 'danger'}>
              {deltaPercent >= 0 ? (
                <ArrowUpRight className="size-3" aria-hidden="true" />
              ) : (
                <ArrowDownRight className="size-3" aria-hidden="true" />
              )}
              <span>{`${Math.abs(deltaPercent).toFixed(1)}%`}</span>
            </Badge>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function KpiSummaryGrid({
  summary,
  isLoading,
}: {
  summary?: DashboardSummaryResponse;
  isLoading: boolean;
}) {
  const currency = summary?.scope.currency ?? 'INR';
  const metrics = summary?.metrics;
  const comparison = summary?.periodComparison;
  const reliableGrowth = comparison?.isGrowthReliable;

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      <KpiCard
        label="Total Sales"
        value={formatMoney(metrics?.totalSales, currency)}
        subtitle={metrics?.totalSales === null ? 'Awaiting Orders module' : 'Completed order total'}
        icon={<IndianRupee className="size-5" aria-hidden="true" />}
        deltaPercent={reliableGrowth ? comparison?.salesGrowthPercentage : null}
        isLoading={isLoading}
      />
      <KpiCard
        label="Net Sales"
        value={formatMoney(metrics?.netSales, currency)}
        subtitle={
          metrics?.netSales === null
            ? 'Awaiting Orders & Billing'
            : 'Gross minus discounts & refunds'
        }
        icon={<TrendingUp className="size-5" aria-hidden="true" />}
        isLoading={isLoading}
      />
      <KpiCard
        label="Total Orders"
        value={
          metrics?.totalOrders !== null && metrics?.totalOrders !== undefined
            ? String(metrics.totalOrders)
            : '—'
        }
        subtitle={
          metrics?.totalOrders === null || metrics === undefined
            ? 'Awaiting Orders module'
            : `${metrics.completedOrders ?? 0} completed`
        }
        icon={<ShoppingBag className="size-5" aria-hidden="true" />}
        deltaPercent={reliableGrowth ? comparison?.orderGrowthPercentage : null}
        isLoading={isLoading}
      />
      <KpiCard
        label="Avg Order Value"
        value={formatMoney(metrics?.averageOrderValue, currency)}
        subtitle={
          metrics?.averageOrderValue === null ? 'Awaiting Orders module' : 'Per completed order'
        }
        icon={<ReceiptText className="size-5" aria-hidden="true" />}
        isLoading={isLoading}
      />
      <KpiCard
        label="Tax Collected"
        value={formatMoney(metrics?.totalTaxCollected, currency)}
        subtitle={
          metrics?.totalTaxCollected === null ? 'Awaiting Orders module' : 'GST & local taxes'
        }
        icon={<ReceiptText className="size-5" aria-hidden="true" />}
        isLoading={isLoading}
      />
      <KpiCard
        label="Active Outlets"
        value={metrics ? `${metrics.activeOutlets} / ${metrics.totalOutlets}` : '—'}
        subtitle={`Scope: ${summary?.scope.scopeType ?? 'Resolving'}`}
        icon={<Store className="size-5" aria-hidden="true" />}
        isLoading={isLoading}
      />
    </div>
  );
}
