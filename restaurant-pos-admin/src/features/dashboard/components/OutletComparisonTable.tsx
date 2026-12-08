import { DataTable } from '@/components/shared/DataTable.js';
import { MoneyText } from '@/components/shared/MoneyText.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import type { OutletAnalyticsResponse } from '@/types/dashboard.types.js';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo } from 'react';

type OutletRow = OutletAnalyticsResponse['outlets'][number];

export function OutletComparisonTable({
  data,
  isLoading,
}: {
  data?: OutletAnalyticsResponse;
  isLoading: boolean;
}) {
  const currency = data?.scope.currency ?? 'INR';

  const columns = useMemo<ColumnDef<OutletRow>[]>(
    () => [
      {
        accessorKey: 'outletName',
        header: 'Outlet',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-[var(--ink-primary)]">{row.original.outletName}</p>
            <p className="font-mono text-xs text-[var(--ink-muted)]">{row.original.outletCode}</p>
          </div>
        ),
      },
      {
        accessorKey: 'city',
        header: 'City / Zone',
        cell: ({ row }) => (
          <div className="text-xs">
            <p>{row.original.city ?? '—'}</p>
            <p className="text-[var(--ink-muted)]">{row.original.timezone}</p>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'sales',
        header: 'Sales',
        cell: ({ row }) => <MoneyText value={row.original.sales} currency={currency} />,
      },
      {
        accessorKey: 'ordersCount',
        header: 'Orders',
        cell: ({ row }) =>
          row.original.ordersCount !== null ? String(row.original.ordersCount) : '—',
      },
      {
        accessorKey: 'salesSharePercentage',
        header: 'Share',
        cell: ({ row }) =>
          row.original.salesSharePercentage !== null
            ? `${row.original.salesSharePercentage.toFixed(1)}%`
            : '—',
      },
    ],
    [currency],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Authorized Outlet Performance</CardTitle>
        <CardDescription>
          Live branch roster and performance comparison within your active tenant scope
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DataTable
          caption="Authorized outlet comparison table"
          columns={columns}
          data={data?.outlets ?? []}
          isLoading={isLoading}
          emptyTitle="No authorized outlets found"
          emptyDescription="Create or assign an outlet to view branch comparison metrics."
        />
      </CardContent>
    </Card>
  );
}
