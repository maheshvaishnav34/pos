import { EmptyState } from '@/components/shared/EmptyState.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import type { OrderAnalyticsResponse } from '@/types/dashboard.types.js';
import { PieChart } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export function OrderStatusChart({
  data,
  isLoading,
}: {
  data?: OrderAnalyticsResponse;
  isLoading: boolean;
}) {
  const breakdown = data?.statusBreakdown ?? [];
  const ordersDependency = data?.dependencies.find((d) => d.module === 'orders');

  return (
    <Card>
      <CardHeader>
        <CardTitle>Order Status Breakdown</CardTitle>
        <CardDescription>Completed, pending, and cancelled order distribution</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="h-72 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
        ) : breakdown.length === 0 ? (
          <EmptyState
            icon={<PieChart className="size-6" aria-hidden="true" />}
            title="Order breakdown unavailable"
            description={
              ordersDependency?.status === 'NOT_IMPLEMENTED'
                ? ordersDependency.note
                : 'No orders found for the selected filter window.'
            }
          />
        ) : (
          <figure className="space-y-3">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={breakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="status" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Orders" fill="#d92b3a" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <figcaption className="text-xs text-[var(--ink-muted)]">
              Total orders: {data?.totalOrders ?? '—'} &middot; Daily average:{' '}
              {data?.averageOrdersPerDay ?? '—'} orders/day.
            </figcaption>
          </figure>
        )}
      </CardContent>
    </Card>
  );
}
