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
import { parseApiError } from '@/lib/api-error.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { staffApi } from '../api/staff.api.js';
import { LeaveApprovalDialog } from '../components/LeaveApprovalDialog.js';
import { useStaffPermission } from '../hooks/useStaffPermission.js';
import type { LeaveRequest } from '../types/staff.types.js';

export function LeavesPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const { canManageLeaves } = useStaffPermission();
  const queryClient = useQueryClient();

  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [reviewTarget, setReviewTarget] = useState<LeaveRequest | null>(null);

  const staffQuery = useQuery({
    queryKey: outletId ? queryKeys.staff.list(outletId, { limit: 100 }) : ['staff', 'list', 'none'],
    queryFn: () => staffApi.listStaff(outletId!, { limit: 100 }),
    enabled: Boolean(outletId),
  });

  const activeStaffId = selectedStaffId || staffQuery.data?.items[0]?.id || '';

  const leavesQuery = useQuery({
    queryKey: activeStaffId ? queryKeys.staff.leaves(activeStaffId) : ['staff', 'leaves', 'none'],
    queryFn: () => staffApi.listStaffLeaves(activeStaffId),
    enabled: Boolean(activeStaffId),
  });

  const approveMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes?: string }) => staffApi.approveLeave(id, notes),
    onSuccess: async () => {
      setReviewTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.staff.all });
      toast.success('Leave approved');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) => staffApi.rejectLeave(id, notes),
    onSuccess: async () => {
      setReviewTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.staff.all });
      toast.warning('Leave rejected');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<LeaveRequest, unknown>[] = useMemo(
    () => [
      {
        id: 'type',
        header: 'Leave Type',
        cell: ({ row }) => <strong>{row.original.leaveType}</strong>,
      },
      {
        id: 'dates',
        header: 'Dates',
        cell: ({ row }) => `${row.original.fromDate} → ${row.original.toDate}`,
      },
      { id: 'reason', header: 'Reason', cell: ({ row }) => row.original.reason },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) =>
          canManageLeaves && row.original.status === 'PENDING' ? (
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setReviewTarget(row.original)}
              >
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Review
              </Button>
            </div>
          ) : null,
      },
    ],
    [canManageLeaves],
  );

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Leave Management"
          description="Approve or reject staff leave requests."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Leave Management" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Leave Requests"
        description="Inspect pending leave applications, overlap checks, and manager approvals."
        actions={
          <div className="w-60">
            <Select value={activeStaffId} onValueChange={setSelectedStaffId}>
              <SelectTrigger>
                <SelectValue placeholder="Filter by staff member" />
              </SelectTrigger>
              <SelectContent>
                {(staffQuery.data?.items ?? []).map((st) => (
                  <SelectItem key={st.id} value={st.id}>
                    {st.user?.name ?? st.employeeCode}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      />

      <DataTable
        caption="Staff leave requests"
        columns={columns}
        data={leavesQuery.data ?? []}
        isLoading={leavesQuery.isLoading}
        emptyTitle="No leave requests"
        emptyDescription="Selected staff member has no leave applications."
      />

      <LeaveApprovalDialog
        leave={reviewTarget}
        open={Boolean(reviewTarget)}
        onOpenChange={(o) => !o && setReviewTarget(null)}
        isBusy={approveMutation.isPending || rejectMutation.isPending}
        onApprove={(notes) =>
          reviewTarget && approveMutation.mutate({ id: reviewTarget.id, notes })
        }
        onReject={(notes) => reviewTarget && rejectMutation.mutate({ id: reviewTarget.id, notes })}
      />
    </div>
  );
}
