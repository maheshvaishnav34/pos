import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency } from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Eye } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { invoicesApi } from '../api/invoices.api.js';
import type { InvoiceRecord, InvoiceStatus } from '../types/payments.types.js';

const ALL = '__ALL__';

export function InvoicesListPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>(ALL);

  const query = useQuery({
    queryKey: outletId
      ? queryKeys.payments.invoices(outletId, { page, status: statusFilter })
      : ['payments', 'invoices', 'none'],
    queryFn: () =>
      invoicesApi.listOutletInvoices(outletId!, {
        page,
        limit: 20,
        status: statusFilter === ALL ? undefined : (statusFilter as InvoiceStatus),
      }),
    enabled: Boolean(outletId),
  });

  const columns: ColumnDef<InvoiceRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'invoiceNumber',
        header: 'Invoice #',
        cell: ({ row }) => (
          <Link
            to={`/cashier/invoices/${row.original.id}`}
            className="font-mono font-semibold text-[var(--brand-primary)] hover:underline"
          >
            {row.original.invoiceNumber}
          </Link>
        ),
      },
      {
        id: 'order',
        header: 'Order #',
        cell: ({ row }) => (
          <span className="text-xs font-medium">
            {row.original.orderNumber ?? row.original.orderId.slice(0, 8)}
          </span>
        ),
      },
      {
        id: 'guest',
        header: 'Guest',
        cell: ({ row }) => row.original.guestName ?? 'Walk-in Guest',
      },
      {
        id: 'totalAmount',
        header: 'Total',
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {formatCurrency(row.original.totalAmount)}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'issuedAt',
        header: 'Issued At',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {formatInTimezone(row.original.issuedAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" asChild>
              <Link to={`/cashier/invoices/${row.original.id}`}>
                <Eye className="size-4" aria-hidden="true" />
                View
              </Link>
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Invoices" description="Tax invoices and printed receipts." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Invoices" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices"
        description="View GST tax invoices, thermal receipts, print counts, and cancellations."
        actions={
          <div className="w-44">
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter invoice status">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All Statuses</SelectItem>
                <SelectItem value="ISSUED">Issued</SelectItem>
                <SelectItem value="CANCELLED">Cancelled</SelectItem>
                <SelectItem value="CREDIT_NOTE">Credit Note</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      />

      <DataTable
        caption="Outlet tax invoices"
        columns={columns}
        data={query.data?.items ?? []}
        meta={query.data?.meta}
        isLoading={query.isLoading}
        onPageChange={setPage}
      />
    </div>
  );
}
