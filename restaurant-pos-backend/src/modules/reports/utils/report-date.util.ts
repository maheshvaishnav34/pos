import { BadRequestException } from '@nestjs/common';

export interface ParsedDateWindow {
  from: Date;
  to: Date;
  fromStr: string;
  toStr: string;
}

/**
 * Validates mandatory date range strings (ISO date `YYYY-MM-DD` or ISO timestamp)
 * and rejects inverted ranges (`from > to`).
 */
export function parseMandatoryDateRange(fromRaw: string, toRaw: string): ParsedDateWindow {
  if (!fromRaw || !toRaw) {
    throw new BadRequestException('Both from and to date filters are required');
  }

  const fromDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(fromRaw.trim());
  const toDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(toRaw.trim());

  const from = fromDateOnly
    ? new Date(`${fromRaw.trim()}T00:00:00.000Z`)
    : new Date(fromRaw.trim());
  const to = toDateOnly ? new Date(`${toRaw.trim()}T23:59:59.999Z`) : new Date(toRaw.trim());

  if (Number.isNaN(from.getTime())) {
    throw new BadRequestException(`Invalid 'from' date: ${fromRaw}`);
  }
  if (Number.isNaN(to.getTime())) {
    throw new BadRequestException(`Invalid 'to' date: ${toRaw}`);
  }
  if (from > to) {
    throw new BadRequestException('Invalid date range: from must be earlier than or equal to to');
  }

  return {
    from,
    to,
    fromStr: fromRaw.trim(),
    toStr: toRaw.trim(),
  };
}

/**
 * Resolves a calendar date in the outlet's IANA timezone to a UTC midnight Date
 * suitable for storing in PostgreSQL DATE columns (`business_date`).
 */
export function resolveOutletLocalDateOnly(timezone: string, instant = new Date()): Date {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone || 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const dateStr = formatter.format(instant); // YYYY-MM-DD
  return new Date(`${dateStr}T00:00:00.000Z`);
}

export function formatIsoDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function parseBusinessDateInput(rawDate?: string, timezone = 'UTC'): Date {
  if (!rawDate) {
    return resolveOutletLocalDateOnly(timezone);
  }
  const trimmed = rawDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new BadRequestException('businessDate must be formatted as YYYY-MM-DD');
  }
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException(`Invalid businessDate: ${trimmed}`);
  }
  return parsed;
}
