import { BadRequestException, Injectable } from '@nestjs/common';
import { isValidIanaTimezone } from '../../../common/validators/timezone.validator.js';
import {
  DashboardPeriodPreset,
  type ResolvedDateRange,
} from '../interfaces/dashboard-query.interface.js';

interface LocalCalendarParts {
  year: number;
  month: number;
  day: number;
}

const MAX_ANALYTICS_RANGE_DAYS = 366;

function formatLocalParts(parts: LocalCalendarParts): string {
  const y = String(parts.year).padStart(4, '0');
  const m = String(parts.month).padStart(2, '0');
  const d = String(parts.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseStrictIsoDate(raw: string, fieldName: string): LocalCalendarParts {
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new BadRequestException(`${fieldName} must be formatted as YYYY-MM-DD`);
  }

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new BadRequestException(`${fieldName} is not a valid calendar date`);
  }

  return { year, month, day };
}

function shiftCalendarDate(parts: LocalCalendarParts, deltaDays: number): LocalCalendarParts {
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + deltaDays));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function diffDaysInclusive(start: LocalCalendarParts, end: LocalCalendarParts): number {
  const startUtc = Date.UTC(start.year, start.month - 1, start.day);
  const endUtc = Date.UTC(end.year, end.month - 1, end.day);
  return Math.floor((endUtc - startUtc) / 86_400_000) + 1;
}

function enumerateLocalDates(start: LocalCalendarParts, dayCount: number): string[] {
  const dates: string[] = [];
  for (let i = 0; i < dayCount; i++) {
    dates.push(formatLocalParts(shiftCalendarDate(start, i)));
  }
  return dates;
}

function getZonedDateTimeParts(
  instant: Date,
  timezone: string,
): LocalCalendarParts & { hour: number; minute: number; second: number } {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(instant);
  const map = new Map<string, number>();
  for (const part of parts) {
    if (part.type !== 'literal') {
      map.set(part.type, Number.parseInt(part.value, 10));
    }
  }

  return {
    year: map.get('year') ?? instant.getUTCFullYear(),
    month: map.get('month') ?? instant.getUTCMonth() + 1,
    day: map.get('day') ?? instant.getUTCDate(),
    hour: map.get('hour') ?? 0,
    minute: map.get('minute') ?? 0,
    second: map.get('second') ?? 0,
  };
}

function getTimezoneOffsetMsAt(instant: Date, timezone: string): number {
  const zoned = getZonedDateTimeParts(instant, timezone);
  const asUtc = Date.UTC(
    zoned.year,
    zoned.month - 1,
    zoned.day,
    zoned.hour,
    zoned.minute,
    zoned.second,
    instant.getUTCMilliseconds(),
  );
  return asUtc - instant.getTime();
}

function zonedLocalTimeToUtc(
  parts: LocalCalendarParts,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  timezone: string,
): Date {
  const utcGuess = Date.UTC(parts.year, parts.month - 1, parts.day, hour, minute, second, ms);
  let offsetMs = getTimezoneOffsetMsAt(new Date(utcGuess), timezone);
  let resolved = new Date(utcGuess - offsetMs);

  const refinedOffsetMs = getTimezoneOffsetMsAt(resolved, timezone);
  if (refinedOffsetMs !== offsetMs) {
    offsetMs = refinedOffsetMs;
    resolved = new Date(utcGuess - offsetMs);
  }

  return resolved;
}

@Injectable()
export class TimezoneDateRangeService {
  resolveDateRange(options: {
    period?: DashboardPeriodPreset;
    defaultPeriod?: DashboardPeriodPreset;
    startDate?: string;
    endDate?: string;
    timezone: string;
    now?: Date;
  }): ResolvedDateRange {
    const timezone = options.timezone.trim();
    if (!isValidIanaTimezone(timezone)) {
      throw new BadRequestException(`Invalid timezone: ${timezone}`);
    }

    const hasCustomDates = options.startDate !== undefined || options.endDate !== undefined;
    const effectivePeriod =
      options.period ??
      (hasCustomDates
        ? DashboardPeriodPreset.CUSTOM
        : (options.defaultPeriod ?? DashboardPeriodPreset.TODAY));

    if (effectivePeriod !== DashboardPeriodPreset.CUSTOM && hasCustomDates) {
      throw new BadRequestException(
        'startDate and endDate can only be supplied when period is CUSTOM or omitted',
      );
    }

    if (effectivePeriod === DashboardPeriodPreset.CUSTOM) {
      if (!options.startDate || !options.endDate) {
        throw new BadRequestException('Both startDate and endDate are required for CUSTOM period');
      }
    }

    const referenceNow = options.now ?? new Date();
    const zonedNow = getZonedDateTimeParts(referenceNow, timezone);
    const todayParts: LocalCalendarParts = {
      year: zonedNow.year,
      month: zonedNow.month,
      day: zonedNow.day,
    };

    let startParts: LocalCalendarParts;
    let endParts: LocalCalendarParts;
    let prevStartParts: LocalCalendarParts;
    let prevEndParts: LocalCalendarParts;

    switch (effectivePeriod) {
      case DashboardPeriodPreset.TODAY: {
        startParts = todayParts;
        endParts = todayParts;
        prevStartParts = shiftCalendarDate(todayParts, -1);
        prevEndParts = prevStartParts;
        break;
      }
      case DashboardPeriodPreset.YESTERDAY: {
        startParts = shiftCalendarDate(todayParts, -1);
        endParts = startParts;
        prevStartParts = shiftCalendarDate(todayParts, -2);
        prevEndParts = prevStartParts;
        break;
      }
      case DashboardPeriodPreset.LAST_7_DAYS: {
        endParts = todayParts;
        startParts = shiftCalendarDate(todayParts, -6);
        prevEndParts = shiftCalendarDate(startParts, -1);
        prevStartParts = shiftCalendarDate(prevEndParts, -6);
        break;
      }
      case DashboardPeriodPreset.LAST_30_DAYS: {
        endParts = todayParts;
        startParts = shiftCalendarDate(todayParts, -29);
        prevEndParts = shiftCalendarDate(startParts, -1);
        prevStartParts = shiftCalendarDate(prevEndParts, -29);
        break;
      }
      case DashboardPeriodPreset.THIS_MONTH: {
        startParts = { year: todayParts.year, month: todayParts.month, day: 1 };
        endParts = todayParts;
        prevEndParts = shiftCalendarDate(startParts, -1);
        prevStartParts = { year: prevEndParts.year, month: prevEndParts.month, day: 1 };
        break;
      }
      case DashboardPeriodPreset.PREVIOUS_MONTH: {
        const firstOfCurrentMonth = { year: todayParts.year, month: todayParts.month, day: 1 };
        endParts = shiftCalendarDate(firstOfCurrentMonth, -1);
        startParts = { year: endParts.year, month: endParts.month, day: 1 };
        prevEndParts = shiftCalendarDate(startParts, -1);
        prevStartParts = { year: prevEndParts.year, month: prevEndParts.month, day: 1 };
        break;
      }
      case DashboardPeriodPreset.CUSTOM: {
        startParts = parseStrictIsoDate(options.startDate!, 'startDate');
        endParts = parseStrictIsoDate(options.endDate!, 'endDate');
        const span = diffDaysInclusive(startParts, endParts);
        if (span < 1) {
          throw new BadRequestException('startDate must be less than or equal to endDate');
        }
        prevEndParts = shiftCalendarDate(startParts, -1);
        prevStartParts = shiftCalendarDate(prevEndParts, -(span - 1));
        break;
      }
    }

    const dayCount = diffDaysInclusive(startParts, endParts);
    if (dayCount > MAX_ANALYTICS_RANGE_DAYS) {
      throw new BadRequestException(
        `Date range cannot exceed ${MAX_ANALYTICS_RANGE_DAYS} days to prevent unbounded analytics scans`,
      );
    }

    return {
      period: effectivePeriod,
      timezone,
      startDate: zonedLocalTimeToUtc(startParts, 0, 0, 0, 0, timezone),
      endDate: zonedLocalTimeToUtc(endParts, 23, 59, 59, 999, timezone),
      startLocalDate: formatLocalParts(startParts),
      endLocalDate: formatLocalParts(endParts),
      dayCount,
      localDates: enumerateLocalDates(startParts, dayCount),
      previousStartDate: zonedLocalTimeToUtc(prevStartParts, 0, 0, 0, 0, timezone),
      previousEndDate: zonedLocalTimeToUtc(prevEndParts, 23, 59, 59, 999, timezone),
      previousStartLocalDate: formatLocalParts(prevStartParts),
      previousEndLocalDate: formatLocalParts(prevEndParts),
    };
  }
}
