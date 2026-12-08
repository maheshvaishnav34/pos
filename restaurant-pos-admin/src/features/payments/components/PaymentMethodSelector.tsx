import { cn } from '@/lib/cn.js';
import { Banknote, CreditCard, QrCode, Wallet } from 'lucide-react';
import type { PaymentMethod } from '../types/payments.types.js';

const PRIMARY_METHODS: Array<{ value: PaymentMethod; label: string; icon: typeof Banknote }> = [
  { value: 'CASH', label: 'Cash', icon: Banknote },
  { value: 'CARD', label: 'Card', icon: CreditCard },
  { value: 'UPI', label: 'UPI / QR', icon: QrCode },
  { value: 'WALLET', label: 'Wallet', icon: Wallet },
];

export function PaymentMethodSelector({
  value,
  onChange,
}: {
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
}) {
  return (
    <div
      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      role="radiogroup"
      aria-label="Payment method"
    >
      {PRIMARY_METHODS.map((m) => {
        const Icon = m.icon;
        const selected = value === m.value;
        return (
          <button
            key={m.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(m.value)}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all',
              selected
                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] shadow-xs'
                : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]',
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            <span>{m.label}</span>
          </button>
        );
      })}
    </div>
  );
}
