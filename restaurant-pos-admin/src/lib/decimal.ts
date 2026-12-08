/**
 * Decimal math helpers — wrap decimal.js so money values are NEVER raw JS floats.
 * Import from here anywhere currency arithmetic is needed.
 */
import { Decimal } from 'decimal.js';

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };

/** Format a string/number/Decimal as a locale currency string (default INR). */
export function formatCurrency(
  value: string | number | Decimal | null | undefined,
  currency = 'INR',
  locale = 'en-IN',
): string {
  if (value === null || value === undefined || value === '') return '—';
  try {
    const num = new Decimal(value as string | number).toNumber();
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return String(value);
  }
}

/** Add two decimal-safe values. */
export function addDecimal(a: string | number | Decimal, b: string | number | Decimal): Decimal {
  return new Decimal(a as string | number).plus(new Decimal(b as string | number));
}

/** Subtract two decimal-safe values. */
export function subtractDecimal(
  a: string | number | Decimal,
  b: string | number | Decimal,
): Decimal {
  return new Decimal(a as string | number).minus(new Decimal(b as string | number));
}

/** Multiply two decimal-safe values. */
export function multiplyDecimal(
  a: string | number | Decimal,
  b: string | number | Decimal,
): Decimal {
  return new Decimal(a as string | number).times(new Decimal(b as string | number));
}

/** Divide two decimal-safe values. */
export function divideDecimal(a: string | number | Decimal, b: string | number | Decimal): Decimal {
  return new Decimal(a as string | number).dividedBy(new Decimal(b as string | number));
}

/** Serialize a Decimal (or string/number) to a string for API payloads. */
export function toDecimalString(value: string | number | Decimal): string {
  return new Decimal(value as string | number).toFixed(2);
}

/** Parse a string from API response as Decimal safely. */
export function parseDecimal(value: string | number | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') return new Decimal(0);
  return new Decimal(value as string | number);
}

/** Check if two Decimal-compatible values are equal. */
export function decimalEquals(a: string | number | Decimal, b: string | number | Decimal): boolean {
  return new Decimal(a as string | number).equals(new Decimal(b as string | number));
}
