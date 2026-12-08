import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs.js';
import { parseApiError } from '@/lib/api-error.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { staffApi } from '../api/staff.api.js';
import { AttendanceCalendar } from '../components/AttendanceCalendar.js';
import { LeaveRequestForm } from '../components/LeaveRequestForm.js';
import { StaffProfileCard } from '../components/StaffProfileCard.js';
import { useStaffPermission } from '../hooks/useStaffPermission.js';

export function StaffDetailPage() {
  const { id = '' } = useParams();
  const { canManage } = useStaffPermission();
  const queryClient = useQueryClient();

  const staffQuery = useQuery({
    queryKey: queryKeys.staff.detail(id),
    queryFn: () => staffApi.getStaffById(id),
    enabled: Boolean(id),
  });

  const leavesQuery = useQuery({
    queryKey: queryKeys.staff.leaves(id),
    queryFn: () => staffApi.listStaffLeaves(id),
    enabled: Boolean(id),
  });

  const now = new Date();
  const from = format(new Date(now.getFullYear(), now.getMonth(), 1), 'yyyy-MM-dd');
  const to = format(new Date(now.getFullYear(), now.getMonth() + 1, 0), 'yyyy-MM-dd');

  const profile = staffQuery.data;
  const attendanceQuery = useQuery({
    queryKey: profile
      ? queryKeys.staff.attendance(profile.outletId, { staffProfileId: id, from, to })
      : ['staff', 'att', 'none'],
    queryFn: () =>
      staffApi.listAttendance(profile!.outletId, { staffProfileId: id, from, to, limit: 50 }),
    enabled: Boolean(profile),
  });

  const leaveMutation = useMutation({
    mutationFn: (payload: {
      fromDate: string;
      toDate: string;
      leaveType: string;
      reason: string;
    }) => staffApi.submitLeave(id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.staff.leaves(id) });
      toast.success('Leave request submitted');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  if (staffQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />;
  }

  if (!profile) {
    return <p className="text-sm text-[var(--ink-muted)]">Staff profile not found.</p>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={profile.user?.name ?? profile.employeeCode}
        description={`${profile.designation} • Employee Code ${profile.employeeCode}`}
      />

      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTrigger value="profile">Profile & HR</TabsTrigger>
          <TabsTrigger value="attendance">Attendance</TabsTrigger>
          <TabsTrigger value="leaves">Leaves ({leavesQuery.data?.length ?? 0})</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="mt-4">
          <StaffProfileCard profile={profile} canRevealSensitive={canManage} />
        </TabsContent>

        <TabsContent value="attendance" className="mt-4">
          <AttendanceCalendar records={attendanceQuery.data?.items ?? []} month={now} />
        </TabsContent>

        <TabsContent value="leaves" className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
            <h3 className="mb-3 text-sm font-bold">Submit New Leave Request</h3>
            <LeaveRequestForm
              isPending={leaveMutation.isPending}
              onSubmit={(payload) => leaveMutation.mutate(payload)}
            />
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-2.5">
            <h3 className="text-sm font-bold">Leave History</h3>
            {(leavesQuery.data ?? []).map((leave) => (
              <div
                key={leave.id}
                className="flex items-center justify-between border-b border-[var(--border-subtle)] py-2 text-xs last:border-none"
              >
                <div>
                  <p className="font-semibold">
                    {leave.leaveType} ({leave.fromDate} → {leave.toDate})
                  </p>
                  <p className="text-[var(--ink-muted)]">{leave.reason}</p>
                </div>
                <StatusBadge status={leave.status} />
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
