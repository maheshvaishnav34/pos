import { formatMoney } from '@/lib/money.js';

export interface MoneyTextProps {
  value: string | number | null | undefined;
  currency?: string;
  className?: string;
}

export function MoneyText({ value, currency = 'INR', className }: MoneyTextProps) {
  return <span className={className}>{formatMoney(value, currency)}</span>;
}
