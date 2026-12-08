import { formatMoney, isValidNonNegativeMoneyString } from '@/lib/money.js';
import { describe, expect, it } from 'vitest';

describe('money utilities', () => {
  it('returns placeholder for null or undefined dashboard metrics', () => {
    expect(formatMoney(null)).toBe('—');
    expect(formatMoney(undefined)).toBe('—');
    expect(formatMoney('')).toBe('—');
  });

  it('formats decimal strings and numbers safely', () => {
    expect(formatMoney('280.00', 'INR')).toContain('280.00');
    expect(formatMoney(1250.5, 'USD', 'en-US')).toBe('$1,250.50');
  });

  it('validates non-negative money strings matching backend DTO pattern', () => {
    expect(isValidNonNegativeMoneyString('0')).toBe(true);
    expect(isValidNonNegativeMoneyString('249.99')).toBe(true);
    expect(isValidNonNegativeMoneyString('-10.00')).toBe(false);
    expect(isValidNonNegativeMoneyString('12.345')).toBe(false);
  });
});
