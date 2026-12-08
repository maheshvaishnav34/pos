import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Badge } from '@/components/ui/badge.js';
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
import { Clock, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { staffApi } from '../api/staff.api.js';
import { useStaffPermission } from '../hooks/useStaffPermission.js';
import type { DayOfWeek, ShiftType } from '../types/staff.types.js';

const ALL_DAYS: DayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

export function WorkSchedulePage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const { canManage } = useStaffPermission();
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [shiftType, setShiftType] = useState<ShiftType>('MORNING');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [days, setDays] = useState<DayOfWeek[]>([
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
  ]);

  const query = useQuery({
    queryKey: outletId ? queryKeys.staff.schedules(outletId) : ['staff', 'sched', 'none'],
    queryFn: () => staffApi.listSchedules(outletId!),
    enabled: Boolean(outletId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      staffApi.createSchedule(outletId!, {
        name: name.trim(),
        shiftType,
        startTime,
        endTime,
        daysOfWeek: days,
      }),
    onSuccess: async () => {
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.staff.schedules(outletId!) });
      toast.success('Work schedule created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const toggleDay = (d: DayOfWeek) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Work Schedules" description="Configure shift templates & rosters." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Work Schedules" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Work Schedules & Shifts"
        description="Define shift timings, break durations, and weekly operational rosters."
        actions={
          canManage ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              New Schedule
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {(query.data ?? []).map((sched) => (
          <div
            key={sched.id}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-3"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Clock className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
                <h3 className="font-bold text-[var(--ink-primary)]">{sched.name}</h3>
              </div>
              <Badge>{sched.shiftType}</Badge>
            </div>
            <p className="font-mono text-sm font-semibold text-[var(--ink-secondary)]">
              {sched.startTime} – {sched.endTime}{' '}
              <span className="text-xs font-normal">({sched.breakDurationMinutes}m break)</span>
            </p>
            <div className="flex flex-wrap gap-1">
              {sched.daysOfWeek.map((d) => (
                <span
                  key={d}
                  className="rounded bg-[var(--surface-muted)] px-2 py-0.5 text-[10px] font-semibold"
                >
                  {d.slice(0, 3)}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <SideDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create Work Schedule"
        size="md"
        isBusy={createMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium">Schedule Name *</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="Morning Floor Shift"
              className="mt-1"
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Shift Type *</label>
            <Select value={shiftType} onValueChange={(v) => setShiftType(v as ShiftType)}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MORNING">Morning</SelectItem>
                <SelectItem value="AFTERNOON">Afternoon</SelectItem>
                <SelectItem value="EVENING">Evening</SelectItem>
                <SelectItem value="NIGHT">Night</SelectItem>
                <SelectItem value="FLEXIBLE">Flexible</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Start Time (HH:MM) *</label>
              <Input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
                className="mt-1"
              />
            </div>
            <div>
              <label className="block text-sm font-medium">End Time (HH:MM) *</label>
              <Input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
                className="mt-1"
              />
            </div>
          </div>
          <div>
            <span className="block text-sm font-medium mb-1">Active Days *</span>
            <div className="flex flex-wrap gap-1.5">
              {ALL_DAYS.map((day) => {
                const selected = days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      selected
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
                    }`}
                  >
                    {day.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={days.length === 0 || createMutation.isPending}>
              Create Schedule
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
