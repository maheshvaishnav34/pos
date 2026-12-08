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
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { CheckCheck, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { refundsApi } from '../api/refunds.api.js';
import { RefundApprovalDialog } from '../components/RefundApprovalDialog.js';
import type { RefundRecord, RefundStatus } from '../types/payments.types.js';

const ALL = '__ALL__';

export function RefundManagementPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const user = useAuthStore((s) => s.user);
  const canApprove = hasPermission(user, PERMISSIONS.PAYMENTS_REFUND_APPROVE);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>(ALL);
  const [reviewTarget, setReviewTarget] = useState<RefundRecord | null>(null);

  const refundsQuery = useQuery({
    queryKey: outletId
      ? queryKeys.payments.refunds(outletId, { page, status: statusFilter })
      : ['payments', 'refunds', 'none'],
    queryFn: () =>
      refundsApi.listOutletRefunds(outletId!, {
        page,
        limit: 20,
        status: statusFilter === ALL ? undefined : (statusFilter as RefundStatus),
      }),
    enabled: Boolean(outletId),
  });

  const approveMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes?: string }) =>
      refundsApi.approveRefund(id, notes),
    onSuccess: async () => {
      setReviewTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.payments.all });
      toast.success('Refund approved');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) =>
      refundsApi.rejectRefund(id, notes),
    onSuccess: async () => {
      setReviewTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.payments.all });
      toast.warning('Refund rejected');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => refundsApi.completeRefund(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.payments.all });
      toast.success('Refund marked completed');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<RefundRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'amount',
        header: 'Amount',
        cell: ({ row }) => (
          <span className="font-bold tabular-nums text-[var(--status-danger)]">
            {formatCurrency(row.original.amount)}
          </span>
        ),
      },
      {
        id: 'reason',
        header: 'Reason',
        cell: ({ row }) => <span className="text-sm">{row.original.reason}</span>,
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'requestedAt',
        header: 'Requested At',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {formatInTimezone(row.original.requestedAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => {
          const item = row.original;
          if (!canApprove) return null;
          return (
            <div className="flex justify-end gap-2">
              {item.status === 'PENDING' ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setReviewTarget(item)}
                >
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Review
                </Button>
              ) : null}
              {item.status === 'APPROVED' ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={completeMutation.isPending}
                  onClick={() => completeMutation.mutate(item.id)}
                >
                  <CheckCheck className="size-3.5" aria-hidden="true" />
                  Complete
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ],
    [canApprove, completeMutation],
  );

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Refund Management" description="Approve and settle customer refunds." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Refund Management" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Refund Management"
        description="Review cashier refund requests, enforce manager approvals, and settle payouts."
        actions={
          <div className="w-44">
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter refund status">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All Statuses</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="APPROVED">Approved</SelectItem>
                <SelectItem value="REJECTED">Rejected</SelectItem>
                <SelectItem value="COMPLETED">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      />

      <DataTable
        caption="Outlet refund requests"
        columns={columns}
        data={refundsQuery.data?.items ?? []}
        meta={refundsQuery.data?.meta}
        isLoading={refundsQuery.isLoading}
        onPageChange={setPage}
      />

      <RefundApprovalDialog
        refund={reviewTarget}
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => !open && setReviewTarget(null)}
        isBusy={approveMutation.isPending || rejectMutation.isPending}
        onApprove={(notes) => {
          if (reviewTarget) approveMutation.mutate({ id: reviewTarget.id, notes });
        }}
        onReject={(notes) => {
          if (reviewTarget) rejectMutation.mutate({ id: reviewTarget.id, notes });
        }}
      />
    </div>
  );
}
