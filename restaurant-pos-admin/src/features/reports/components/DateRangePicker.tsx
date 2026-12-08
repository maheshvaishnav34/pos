import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { endOfMonth, format, startOfMonth, subDays, subMonths } from 'date-fns';
import { Calendar } from 'lucide-react';
import { useState } from 'react';
import { DayPicker, type DateRange as PickerRange } from 'react-day-picker';
import 'react-day-picker/style.css';
import type { ReportDateRange } from '../types/reports.types.js';

const STORAGE_KEY = 'pos-report-daterange';

export function getInitialReportRange(): ReportDateRange {
  const today = format(new Date(), 'yyyy-MM-dd');
  const last7 = format(subDays(new Date(), 6), 'yyyy-MM-dd');
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReportDateRange>;
      if (parsed.from && parsed.to) return { from: parsed.from, to: parsed.to };
    }
  } catch {
    // ignore storage errors
  }
  return { from: last7, to: today };
}

export function DateRangePicker({
  value,
  onChange,
}: {
  value: ReportDateRange;
  onChange: (next: ReportDateRange) => void;
}) {
  const [showCalendar, setShowCalendar] = useState(false);

  const commitRange = (next: ReportDateRange) => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    onChange(next);
  };

  const applyPreset = (daysBack: number | 'thisMonth' | 'lastMonth' | 'yesterday') => {
    const now = new Date();
    if (daysBack === 'yesterday') {
      const y = format(subDays(now, 1), 'yyyy-MM-dd');
      commitRange({ from: y, to: y });
      return;
    }
    if (daysBack === 'thisMonth') {
      commitRange({
        from: format(startOfMonth(now), 'yyyy-MM-dd'),
        to: format(now, 'yyyy-MM-dd'),
      });
      return;
    }
    if (daysBack === 'lastMonth') {
      const prev = subMonths(now, 1);
      commitRange({
        from: format(startOfMonth(prev), 'yyyy-MM-dd'),
        to: format(endOfMonth(prev), 'yyyy-MM-dd'),
      });
      return;
    }
    commitRange({
      from: format(subDays(now, daysBack), 'yyyy-MM-dd'),
      to: format(now, 'yyyy-MM-dd'),
    });
  };

  const selectedPicker: PickerRange | undefined = {
    from: new Date(`${value.from}T00:00:00`),
    to: new Date(`${value.to}T00:00:00`),
  };

  return (
    <div className="relative space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button type="button" size="sm" variant="outline" onClick={() => applyPreset(0)}>
          Today
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('yesterday')}>
          Yesterday
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => applyPreset(6)}>
          Last 7 Days
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('thisMonth')}>
          This Month
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('lastMonth')}>
          Last Month
        </Button>

        <div className="flex items-center gap-1.5">
          <Input
            type="date"
            aria-label="From date"
            value={value.from}
            onChange={(e) => e.target.value && commitRange({ ...value, from: e.target.value })}
            className="h-8 w-36 text-xs"
          />
          <span className="text-xs text-[var(--ink-muted)]">to</span>
          <Input
            type="date"
            aria-label="To date"
            value={value.to}
            onChange={(e) => e.target.value && commitRange({ ...value, to: e.target.value })}
            className="h-8 w-36 text-xs"
          />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label="Toggle calendar picker"
            onClick={() => setShowCalendar((s) => !s)}
          >
            <Calendar className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {showCalendar ? (
        <div className="absolute right-0 z-30 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xl">
          <DayPicker
            mode="range"
            selected={selectedPicker}
            onSelect={(range) => {
              if (range?.from && range.to) {
                commitRange({
                  from: format(range.from, 'yyyy-MM-dd'),
                  to: format(range.to, 'yyyy-MM-dd'),
                });
              }
            }}
          />
          <div className="mt-2 flex justify-end">
            <Button type="button" size="sm" onClick={() => setShowCalendar(false)}>
              Done
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
