import { DataTable } from '@/components/shared/DataTable.js';
import { MoneyText } from '@/components/shared/MoneyText.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { formatInTimezone } from '@/lib/date.js';
import type { RecentOrdersResponse } from '@/types/dashboard.types.js';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo } from 'react';

type RecentOrderRow = RecentOrdersResponse['items'][number];

const ALL_STATUSES = '__ALL__';

export function RecentOrdersCard({
  data,
  isLoading,
  statusFilter,
  onStatusFilterChange,
  onPageChange,
}: {
  data?: RecentOrdersResponse;
  isLoading: boolean;
  statusFilter: string;
  onStatusFilterChange: (nextStatus: string) => void;
  onPageChange: (nextPage: number) => void;
}) {
  const currency = data?.scope.currency ?? 'INR';
  const timezone = data?.scope.timezone ?? 'Asia/Kolkata';
  const ordersDep = data?.dependencies.find((d) => d.module === 'orders');

  const columns = useMemo<ColumnDef<RecentOrderRow>[]>(
    () => [
      {
        accessorKey: 'orderNumber',
        header: 'Order #',
        cell: ({ row }) => (
          <div>
            <p className="font-mono text-xs font-semibold">{row.original.orderNumber}</p>
            <p className="text-xs text-[var(--ink-muted)]">{row.original.outletName}</p>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'totalAmount',
        header: 'Total',
        cell: ({ row }) => <MoneyText value={row.original.totalAmount} currency={currency} />,
      },
      {
        accessorKey: 'createdAt',
        header: 'Time',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-secondary)]">
            {formatInTimezone(row.original.createdAt, timezone)}
          </span>
        ),
      },
    ],
    [currency, timezone],
  );

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Recent Orders</CardTitle>
          <CardDescription>Live paginated orders within selected scope</CardDescription>
        </div>
        <Select
          value={statusFilter || ALL_STATUSES}
          onValueChange={(value) => onStatusFilterChange(value === ALL_STATUSES ? '' : value)}
        >
          <SelectTrigger aria-label="Filter recent orders by status" className="w-40">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_STATUSES}>All Statuses</SelectItem>
            <SelectItem value="COMPLETED">Completed</SelectItem>
            <SelectItem value="PENDING">Pending</SelectItem>
            <SelectItem value="CANCELLED">Cancelled</SelectItem>
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        <DataTable
          caption="Recent orders list"
          columns={columns}
          data={data?.items ?? []}
          meta={data && data.items.length > 0 ? data.meta : undefined}
          isLoading={isLoading}
          onPageChange={onPageChange}
          emptyTitle="No recent orders"
          emptyDescription={
            ordersDep?.status === 'NOT_IMPLEMENTED'
              ? ordersDep.note
              : 'No orders matched your active filter.'
          }
        />
      </CardContent>
    </Card>
  );
}
