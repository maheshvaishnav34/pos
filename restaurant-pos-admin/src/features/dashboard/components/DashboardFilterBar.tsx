import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { COMMON_TIMEZONES } from '@/config/constants.js';
import type { DashboardDateRange, DashboardPeriodPreset } from '@/types/dashboard.types.js';
import { CalendarRange, Globe2, RefreshCw } from 'lucide-react';

const PERIOD_OPTIONS: Array<{ value: DashboardPeriodPreset; label: string }> = [
  { value: 'TODAY', label: 'Today' },
  { value: 'YESTERDAY', label: 'Yesterday' },
  { value: 'LAST_7_DAYS', label: 'Last 7 Days' },
  { value: 'LAST_30_DAYS', label: 'Last 30 Days' },
  { value: 'THIS_MONTH', label: 'This Month' },
  { value: 'PREVIOUS_MONTH', label: 'Previous Month' },
  { value: 'CUSTOM', label: 'Custom Range' },
];

const AUTO_TZ_VALUE = '__AUTO__';

export interface DashboardFilterBarProps {
  period: DashboardPeriodPreset;
  startDate: string;
  endDate: string;
  timezone: string;
  customRangeError: string | null;
  resolvedDateRange?: DashboardDateRange;
  resolvedCurrency?: string;
  isRefreshing?: boolean;
  onPeriodChange: (period: DashboardPeriodPreset) => void;
  onCustomDatesChange: (startDate: string, endDate: string) => void;
  onTimezoneChange: (timezone: string) => void;
  onRefresh: () => void;
}

export function DashboardFilterBar({
  period,
  startDate,
  endDate,
  timezone,
  customRangeError,
  resolvedDateRange,
  resolvedCurrency,
  isRefreshing = false,
  onPeriodChange,
  onCustomDatesChange,
  onTimezoneChange,
  onRefresh,
}: DashboardFilterBarProps) {
  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
            <CalendarRange className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>Period</span>
          </div>
          <Select
            value={period}
            onValueChange={(value) => onPeriodChange(value as DashboardPeriodPreset)}
          >
            <SelectTrigger aria-label="Reporting period preset" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {period === 'CUSTOM' ? (
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="dashboard-start-date" className="sr-only">
                Start Date
              </label>
              <Input
                id="dashboard-start-date"
                type="date"
                value={startDate}
                onChange={(e) => onCustomDatesChange(e.target.value, endDate)}
                className="w-40"
              />
              <span className="text-xs text-[var(--ink-muted)]">to</span>
              <label htmlFor="dashboard-end-date" className="sr-only">
                End Date
              </label>
              <Input
                id="dashboard-end-date"
                type="date"
                value={endDate}
                onChange={(e) => onCustomDatesChange(startDate, e.target.value)}
                className="w-40"
              />
            </div>
          ) : null}

          <div className="flex items-center gap-1.5 pl-1">
            <Globe2 className="size-4 text-[var(--ink-muted)]" aria-hidden="true" />
            <Select
              value={timezone || AUTO_TZ_VALUE}
              onValueChange={(value) => onTimezoneChange(value === AUTO_TZ_VALUE ? '' : value)}
            >
              <SelectTrigger aria-label="Timezone override" className="w-44">
                <SelectValue placeholder="Auto Timezone" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={AUTO_TZ_VALUE}>Auto (Outlet/Business)</SelectItem>
                {COMMON_TIMEZONES.map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {resolvedDateRange ? (
            <span className="rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)]">
              {resolvedDateRange.startLocalDate} to {resolvedDateRange.endLocalDate} &middot;{' '}
              {resolvedDateRange.timezone}
              {resolvedCurrency ? ` · ${resolvedCurrency}` : ''}
            </span>
          ) : null}
          <Button variant="outline" size="sm" onClick={onRefresh} disabled={isRefreshing}>
            <RefreshCw
              className={`size-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </Button>
        </div>
      </div>

      {customRangeError ? (
        <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
          {customRangeError}
        </p>
      ) : null}
    </div>
  );
}
