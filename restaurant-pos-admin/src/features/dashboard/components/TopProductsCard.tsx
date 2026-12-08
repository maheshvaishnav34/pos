import { EmptyState } from '@/components/shared/EmptyState.js';
import { MoneyText } from '@/components/shared/MoneyText.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import type { TopProductsResponse } from '@/types/dashboard.types.js';
import { Award } from 'lucide-react';

export function TopProductsCard({
  data,
  isLoading,
}: {
  data?: TopProductsResponse;
  isLoading: boolean;
}) {
  const currency = data?.scope.currency ?? 'INR';
  const products = data?.products ?? [];
  const menuDep = data?.dependencies.find((d) => d.module === 'menu');

  return (
    <Card>
      <CardHeader>
        <CardTitle>Top-Selling Menu Items</CardTitle>
        <CardDescription>Ranked by quantity sold and revenue share</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="h-52 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
        ) : products.length === 0 ? (
          <EmptyState
            icon={<Award className="size-6" aria-hidden="true" />}
            title="No top products data yet"
            description={
              menuDep?.status === 'NOT_IMPLEMENTED'
                ? menuDep.note
                : 'No item sales recorded during this reporting window.'
            }
          />
        ) : (
          <ul className="space-y-2.5 text-sm">
            {products.map((item) => (
              <li
                key={item.productId}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-primary-soft)] text-xs font-bold text-[var(--brand-primary)]">
                    #{item.rank}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{item.productName}</p>
                    <p className="truncate text-xs text-[var(--ink-muted)]">
                      {item.categoryName ?? 'Uncategorized'} &middot; {item.quantitySold} sold
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-semibold">
                    <MoneyText value={item.salesAmount} currency={currency} />
                  </p>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {item.salesSharePercentage.toFixed(1)}%
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
