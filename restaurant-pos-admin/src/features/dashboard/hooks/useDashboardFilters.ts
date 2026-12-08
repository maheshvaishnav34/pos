import { useTenantStore } from '@/stores/tenant.store.js';
import type { DashboardPeriodPreset } from '@/types/dashboard.types.js';
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { DashboardFilterParams } from '../api/dashboard.api.js';

const VALID_PERIODS: readonly DashboardPeriodPreset[] = [
  'TODAY',
  'YESTERDAY',
  'LAST_7_DAYS',
  'LAST_30_DAYS',
  'THIS_MONTH',
  'PREVIOUS_MONTH',
  'CUSTOM',
];

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidPreset(value: string | null): value is DashboardPeriodPreset {
  return value !== null && (VALID_PERIODS as readonly string[]).includes(value);
}

export function useDashboardFilters() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedBusinessId = useTenantStore((s) => s.selectedBusinessId);
  const selectedOutletId = useTenantStore((s) => s.selectedOutletId);

  const periodParam = searchParams.get('period');
  const period: DashboardPeriodPreset = isValidPreset(periodParam) ? periodParam : 'TODAY';
  const startDate = searchParams.get('startDate') ?? '';
  const endDate = searchParams.get('endDate') ?? '';
  const timezone = searchParams.get('timezone') ?? '';

  const isCustomValid =
    period !== 'CUSTOM' ||
    (ISO_DATE_PATTERN.test(startDate) && ISO_DATE_PATTERN.test(endDate) && startDate <= endDate);

  const customRangeError =
    period === 'CUSTOM' && !isCustomValid
      ? 'Select valid Start Date and End Date (Start Date must be on or before End Date).'
      : null;

  const updateFilterParam = useCallback(
    (updates: Record<string, string | null>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, val] of Object.entries(updates)) {
            if (!val) {
              next.delete(key);
            } else {
              next.set(key, val);
            }
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const setPeriod = useCallback(
    (nextPeriod: DashboardPeriodPreset) => {
      if (nextPeriod === 'CUSTOM') {
        const todayIso = new Date().toISOString().slice(0, 10);
        updateFilterParam({
          period: nextPeriod,
          startDate: startDate || todayIso,
          endDate: endDate || todayIso,
        });
      } else {
        updateFilterParam({
          period: nextPeriod,
          startDate: null,
          endDate: null,
        });
      }
    },
    [endDate, startDate, updateFilterParam],
  );

  const setCustomDates = useCallback(
    (nextStart: string, nextEnd: string) => {
      updateFilterParam({
        period: 'CUSTOM',
        startDate: nextStart || null,
        endDate: nextEnd || null,
      });
    },
    [updateFilterParam],
  );

  const setTimezone = useCallback(
    (nextTimezone: string) => {
      updateFilterParam({ timezone: nextTimezone || null });
    },
    [updateFilterParam],
  );

  const queryParams: DashboardFilterParams = useMemo(
    () => ({
      ...(selectedBusinessId ? { businessId: selectedBusinessId } : {}),
      ...(selectedOutletId ? { outletId: selectedOutletId } : {}),
      period,
      ...(period === 'CUSTOM' && isCustomValid ? { startDate, endDate } : {}),
      ...(timezone ? { timezone } : {}),
    }),
    [selectedBusinessId, selectedOutletId, period, isCustomValid, startDate, endDate, timezone],
  );

  return {
    period,
    startDate,
    endDate,
    timezone,
    isCustomValid,
    customRangeError,
    queryParams,
    setPeriod,
    setCustomDates,
    setTimezone,
  };
}
