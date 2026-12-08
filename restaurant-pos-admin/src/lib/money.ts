const MONEY_INPUT_PATTERN = /^(0|[1-9]\d*)(\.\d{1,2})?$/;

export function isValidNonNegativeMoneyString(value: string): boolean {
  return MONEY_INPUT_PATTERN.test(value.trim());
}

/**
 * Formats decimal money values safely.
 * Returns placeholder `'—'` for null/undefined (critical for unimplemented backend dashboard metrics).
 */
export function formatMoney(
  value: string | number | null | undefined,
  currency = 'INR',
  locale = 'en-IN',
): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }

  const numericValue = typeof value === 'string' ? Number.parseFloat(value) : value;
  if (!Number.isFinite(numericValue)) {
    return '—';
  }

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(numericValue);
  } catch {
    return `${currency} ${numericValue.toFixed(2)}`;
  }
}
