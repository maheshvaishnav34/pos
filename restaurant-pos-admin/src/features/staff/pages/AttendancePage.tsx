import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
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
import { format } from 'date-fns';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { staffApi } from '../api/staff.api.js';
import { AttendanceCalendar } from '../components/AttendanceCalendar.js';
import { useStaffPermission } from '../hooks/useStaffPermission.js';
import type { AttendanceStatus } from '../types/staff.types.js';

export function AttendancePage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const { canRecordAttendance } = useStaffPermission();
  const queryClient = useQueryClient();

  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [recordOpen, setRecordOpen] = useState(false);
  const [attDate, setAttDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [attStatus, setAttStatus] = useState<AttendanceStatus>('PRESENT');
  const [checkIn, setCheckIn] = useState('09:00');
  const [checkOut, setCheckOut] = useState('18:00');

  const now = new Date();
  const from = format(new Date(now.getFullYear(), now.getMonth(), 1), 'yyyy-MM-dd');
  const to = format(new Date(now.getFullYear(), now.getMonth() + 1, 0), 'yyyy-MM-dd');

  const staffQuery = useQuery({
    queryKey: outletId ? queryKeys.staff.list(outletId, { limit: 100 }) : ['staff', 'all'],
    queryFn: () => staffApi.listStaff(outletId!, { limit: 100 }),
    enabled: Boolean(outletId),
  });

  const activeStaffId = selectedStaffId || staffQuery.data?.items[0]?.id || '';

  const attendanceQuery = useQuery({
    queryKey:
      outletId && activeStaffId
        ? queryKeys.staff.attendance(outletId, { staffProfileId: activeStaffId, from, to })
        : ['staff', 'att', 'none'],
    queryFn: () =>
      staffApi.listAttendance(outletId!, {
        staffProfileId: activeStaffId,
        from,
        to,
        limit: 100,
      }),
    enabled: Boolean(outletId && activeStaffId),
  });

  const recordMutation = useMutation({
    mutationFn: () =>
      staffApi.recordAttendance(outletId!, {
        staffProfileId: activeStaffId,
        attendanceDate: attDate,
        status: attStatus,
        checkInTime: checkIn ? `${attDate}T${checkIn}:00.000Z` : undefined,
        checkOutTime: checkOut ? `${attDate}T${checkOut}:00.000Z` : undefined,
      }),
    onSuccess: async () => {
      setRecordOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.staff.all });
      toast.success('Attendance recorded with overtime calculation');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Attendance" description="Monthly attendance & overtime tracking." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Staff Attendance" />
      </div>
    );
  }

  const records = attendanceQuery.data?.items ?? [];
  const presentCount = records.filter((r) => r.status === 'PRESENT').length;
  const totalOtMinutes = records.reduce((acc, r) => acc + r.overtimeMinutes, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Attendance & Overtime"
        description="View monthly attendance calendars, log check-in/out times, and monitor overtime."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-56">
              <Select value={activeStaffId} onValueChange={setSelectedStaffId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose staff member" />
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
            {canRecordAttendance && activeStaffId ? (
              <Button type="button" onClick={() => setRecordOpen(true)}>
                <Plus className="size-4" aria-hidden="true" />
                Mark Attendance
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Present Days (This Month)</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{presentCount}</p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Total Overtime Hours</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600">
            {(totalOtMinutes / 60).toFixed(1)}h
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Records Logged</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{records.length}</p>
        </div>
      </div>

      <AttendanceCalendar records={records} month={now} />

      <SideDrawer
        open={recordOpen}
        onOpenChange={setRecordOpen}
        title="Record Daily Attendance"
        size="md"
        isBusy={recordMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            recordMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium">Attendance Date *</label>
            <Input
              type="date"
              value={attDate}
              onChange={(e) => setAttDate(e.target.value)}
              required
              className="mt-1"
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Status *</label>
            <Select value={attStatus} onValueChange={(v) => setAttStatus(v as AttendanceStatus)}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PRESENT">Present</SelectItem>
                <SelectItem value="ABSENT">Absent</SelectItem>
                <SelectItem value="LATE">Late</SelectItem>
                <SelectItem value="HALF_DAY">Half Day</SelectItem>
                <SelectItem value="HOLIDAY">Holiday</SelectItem>
                <SelectItem value="LEAVE">Leave</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Check In</label>
              <Input
                type="time"
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <label className="block text-sm font-medium">Check Out</label>
              <Input
                type="time"
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setRecordOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={recordMutation.isPending}>
              Save Attendance
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
