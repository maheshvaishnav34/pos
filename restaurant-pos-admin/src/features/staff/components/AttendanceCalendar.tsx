import { eachDayOfInterval, endOfMonth, format, startOfMonth } from 'date-fns';
import type { AttendanceRecord, AttendanceStatus } from '../types/staff.types.js';
import { OvertimeIndicator } from './OvertimeIndicator.js';

const CELL_STYLES: Record<AttendanceStatus, string> = {
  PRESENT: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  ABSENT: 'bg-red-500/15 text-red-700 border-red-500/30',
  LATE: 'bg-amber-500/15 text-amber-700 border-amber-500/30',
  HALF_DAY: 'bg-amber-500/15 text-amber-700 border-amber-500/30',
  HOLIDAY: 'bg-sky-500/15 text-sky-700 border-sky-500/30',
  LEAVE: 'bg-purple-500/15 text-purple-700 border-purple-500/30',
};

export function AttendanceCalendar({
  records,
  month,
}: {
  records: AttendanceRecord[];
  month: Date;
}) {
  const days = eachDayOfInterval({
    start: startOfMonth(month),
    end: endOfMonth(month),
  });

  const recordByDay = new Map<string, AttendanceRecord>();
  for (const r of records) {
    recordByDay.set(r.attendanceDate.slice(0, 10), r);
  }

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
      <h3 className="mb-3 text-sm font-bold text-[var(--ink-primary)]">
        {format(month, 'MMMM yyyy')}
      </h3>
      <div className="grid grid-cols-7 gap-2">
        {days.map((day) => {
          const iso = format(day, 'yyyy-MM-dd');
          const rec = recordByDay.get(iso);
          return (
            <div
              key={iso}
              className={`min-h-20 rounded-xl border p-2 text-xs ${
                rec
                  ? CELL_STYLES[rec.status]
                  : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--ink-muted)]'
              }`}
            >
              <div className="flex items-center justify-between font-bold">
                <span>{format(day, 'd')}</span>
                <span className="text-[10px]">{format(day, 'EEE')}</span>
              </div>
              {rec ? (
                <div className="mt-1 space-y-1">
                  <span className="block text-[10px] font-semibold">{rec.status}</span>
                  <OvertimeIndicator overtimeMinutes={rec.overtimeMinutes} />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
