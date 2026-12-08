import { EmptyState } from '@/components/shared/EmptyState.js';
import { MoneyText } from '@/components/shared/MoneyText.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import type { RevenueAnalyticsResponse } from '@/types/dashboard.types.js';
import { Lock, Wallet } from 'lucide-react';

export function RevenueBreakdownCard({
  data,
  isLoading,
  hasBillingPermission,
}: {
  data?: RevenueAnalyticsResponse;
  isLoading: boolean;
  hasBillingPermission: boolean;
}) {
  const currency = data?.scope.currency ?? 'INR';
  const metrics = data?.metrics;
  const paymentsDep = data?.dependencies.find((d) => d.module === 'payments');

  return (
    <Card>
      <CardHeader>
        <CardTitle>Revenue & Payment Breakdown</CardTitle>
        <CardDescription>Gross revenue, deductions, and payment mode split</CardDescription>
      </CardHeader>
      <CardContent>
        {!hasBillingPermission ? (
          <EmptyState
            icon={<Lock className="size-6" aria-hidden="true" />}
            title="Billing permission required"
            description="Your role does not include billing.view permission needed for revenue reconciliation."
          />
        ) : isLoading ? (
          <div className="h-56 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
        ) : !metrics || metrics.netSales === null ? (
          <EmptyState
            icon={<Wallet className="size-6" aria-hidden="true" />}
            title="Revenue analytics pending Payments module"
            description={
              paymentsDep?.note ??
              'Gross/net sales, discounts, taxes, refunds, and payment methods activate once Billing & Payments are connected.'
            }
          />
        ) : (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--surface-muted)]/60 p-3.5 sm:grid-cols-5">
              <div>
                <dt className="text-xs text-[var(--ink-muted)]">Gross Sales</dt>
                <dd className="mt-0.5 font-semibold">
                  <MoneyText value={metrics.grossSales} currency={currency} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--ink-muted)]">Discounts</dt>
                <dd className="mt-0.5 font-semibold text-[var(--status-warning)]">
                  <MoneyText value={metrics.discounts} currency={currency} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--ink-muted)]">Taxes</dt>
                <dd className="mt-0.5 font-semibold">
                  <MoneyText value={metrics.taxes} currency={currency} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--ink-muted)]">Refunds</dt>
                <dd className="mt-0.5 font-semibold text-[var(--status-danger)]">
                  <MoneyText value={metrics.refunds} currency={currency} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--ink-muted)]">Net Sales</dt>
                <dd className="mt-0.5 font-bold text-[var(--status-success)]">
                  <MoneyText value={metrics.netSales} currency={currency} />
                </dd>
              </div>
            </dl>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
                Payment Tenders
              </h3>
              {metrics.paymentMethodBreakdown.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">No payment records in range.</p>
              ) : (
                <ul className="space-y-1.5">
                  {metrics.paymentMethodBreakdown.map((item) => (
                    <li
                      key={item.method}
                      className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2"
                    >
                      <span className="font-medium">
                        {item.method} ({item.transactionCount})
                      </span>
                      <span className="font-semibold">
                        <MoneyText value={item.amount} currency={currency} /> (
                        {item.sharePercentage.toFixed(1)}%)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
