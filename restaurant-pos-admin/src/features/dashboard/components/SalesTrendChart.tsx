import { EmptyState } from '@/components/shared/EmptyState.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import { formatMoney } from '@/lib/money.js';
import type { SalesAnalyticsResponse } from '@/types/dashboard.types.js';
import { LineChart } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export function SalesTrendChart({
  data,
  isLoading,
}: {
  data?: SalesAnalyticsResponse;
  isLoading: boolean;
}) {
  const currency = data?.scope.currency ?? 'INR';
  const series = data?.series ?? [];
  const ordersDependency = data?.dependencies.find((d) => d.module === 'orders');

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sales Trend</CardTitle>
        <CardDescription>
          Date-wise sales and order velocity ({data?.dateRange.timezone ?? 'Outlet timezone'})
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="h-72 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
        ) : series.length === 0 ? (
          <EmptyState
            icon={<LineChart className="size-6" aria-hidden="true" />}
            title="No sales time-series available yet"
            description={
              ordersDependency?.status === 'NOT_IMPLEMENTED'
                ? ordersDependency.note
                : 'No sales transactions recorded in this date window.'
            }
          />
        ) : (
          <figure className="space-y-2">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="posSalesGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#d92b3a" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#d92b3a" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(val: unknown) => {
                      const numeric =
                        typeof val === 'number' ? val : typeof val === 'string' ? Number(val) : NaN;
                      return Number.isFinite(numeric) ? formatMoney(numeric, currency) : '—';
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="sales"
                    name="Sales"
                    stroke="#d92b3a"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#posSalesGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <figcaption className="text-xs text-[var(--ink-muted)]">
              Total period sales: {formatMoney(data?.totalSales, currency)} across{' '}
              {data?.numberOfOrders ?? '—'} orders.
            </figcaption>
          </figure>
        )}
      </CardContent>
    </Card>
  );
}
