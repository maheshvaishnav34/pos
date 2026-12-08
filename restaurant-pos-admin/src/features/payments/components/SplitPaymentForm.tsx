import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { formatCurrency, toDecimalString } from '@/lib/decimal.js';
import { isValidNonNegativeMoneyString } from '@/lib/money.js';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import type { CollectTenderItem } from '../api/payments.api.js';
import { usePaymentFlow } from '../hooks/usePaymentFlow.js';
import { PaymentMethodSelector } from './PaymentMethodSelector.js';

export function SplitPaymentForm({
  orderBalanceDue,
  isSubmitting,
  onSubmit,
}: {
  orderBalanceDue: string;
  isSubmitting: boolean;
  onSubmit: (payments: CollectTenderItem[]) => void;
}) {
  const {
    paymentRows,
    resetRows,
    addPaymentRow,
    updatePaymentRow,
    removePaymentRow,
    totalEntered,
    remaining,
    isBalanced,
    isExactMatch,
  } = usePaymentFlow(orderBalanceDue);

  useEffect(() => {
    resetRows(orderBalanceDue);
  }, [orderBalanceDue, resetRows]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validTenders: CollectTenderItem[] = [];
    for (const row of paymentRows) {
      if (!isValidNonNegativeMoneyString(row.amount)) return;
      validTenders.push({
        paymentMethod: row.paymentMethod,
        amount: toDecimalString(row.amount),
        referenceNumber: row.referenceNumber?.trim() || undefined,
      });
    }
    onSubmit(validTenders);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
          Tender Split ({paymentRows.length})
        </h3>
        <Button type="button" variant="outline" size="sm" onClick={() => addPaymentRow('UPI')}>
          <Plus className="size-3.5" aria-hidden="true" />
          Add Split Tender
        </Button>
      </div>

      <div className="space-y-3">
        {paymentRows.map((row, idx) => (
          <div
            key={row.id}
            className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                Tender #{idx + 1}
              </span>
              {paymentRows.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove split tender"
                  onClick={() => removePaymentRow(row.id)}
                >
                  <Trash2 className="size-3.5 text-[var(--status-danger)]" aria-hidden="true" />
                </Button>
              ) : null}
            </div>

            <PaymentMethodSelector
              value={row.paymentMethod}
              onChange={(method) => updatePaymentRow(row.id, { paymentMethod: method })}
            />

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label htmlFor={`amt-${row.id}`} className="block text-xs font-medium">
                  Amount (INR) *
                </label>
                <Input
                  id={`amt-${row.id}`}
                  inputMode="decimal"
                  value={row.amount}
                  onChange={(e) => updatePaymentRow(row.id, { amount: e.target.value })}
                  className="mt-1 tabular-nums"
                  required
                />
              </div>
              <div>
                <label htmlFor={`ref-${row.id}`} className="block text-xs font-medium">
                  Reference / UTR (optional)
                </label>
                <Input
                  id={`ref-${row.id}`}
                  value={row.referenceNumber ?? ''}
                  onChange={(e) => updatePaymentRow(row.id, { referenceNumber: e.target.value })}
                  placeholder="UTR / Auth code"
                  className="mt-1"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-3 text-xs">
        <div className="flex justify-between py-1">
          <span className="text-[var(--ink-secondary)]">Order Balance Due</span>
          <span className="font-semibold tabular-nums">{formatCurrency(orderBalanceDue)}</span>
        </div>
        <div className="flex justify-between py-1">
          <span className="text-[var(--ink-secondary)]">Tender Total</span>
          <span className="font-bold tabular-nums text-[var(--ink-primary)]">
            {formatCurrency(totalEntered)}
          </span>
        </div>
        <div className="flex justify-between border-t border-[var(--border-subtle)] pt-1.5">
          <span className="text-[var(--ink-secondary)]">Remaining After Payment</span>
          <span
            className={`font-bold tabular-nums ${
              isExactMatch ? 'text-[var(--status-success)]' : 'text-[var(--status-warning)]'
            }`}
          >
            {formatCurrency(remaining)}
          </span>
        </div>
      </div>

      <Button type="submit" disabled={isSubmitting || !isBalanced} className="w-full">
        {isSubmitting
          ? 'Processing Settlement...'
          : `Collect ${formatCurrency(totalEntered)} & Issue Invoice`}
      </Button>
    </form>
  );
}
