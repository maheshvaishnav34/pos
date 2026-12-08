import { CashDenominationCounter } from '@/components/shared/CashDenominationCounter.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency, toDecimalString } from '@/lib/decimal.js';
import { isValidNonNegativeMoneyString } from '@/lib/money.js';
import type { ActiveShift } from '@/stores/shift.store.js';
import { Lock } from 'lucide-react';
import { useCallback, useState } from 'react';

export function ShiftSummaryCard({
  shift,
  canClose,
  isClosing,
  onCloseShift,
}: {
  shift: ActiveShift;
  canClose: boolean;
  isClosing: boolean;
  onCloseShift: (payload: { closingBalance: string; varianceReason?: string }) => void;
}) {
  const [closingBalance, setClosingBalance] = useState(shift.openingBalance);
  const [varianceReason, setVarianceReason] = useState('');
  const [showCloseForm, setShowCloseForm] = useState(false);

  const handleDenominationChange = useCallback(
    ({ totalCounted, summaryNote }: { totalCounted: string; summaryNote: string }) => {
      if (Number(totalCounted) > 0) {
        setClosingBalance(totalCounted);
        if (summaryNote) setVarianceReason(summaryNote);
      }
    },
    [],
  );

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-[var(--ink-primary)]">Active Register Shift</h2>
            <StatusBadge status={shift.status} />
          </div>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Opened at {formatInTimezone(shift.openedAt)} • ID: <code>{shift.id.slice(0, 8)}</code>
          </p>
        </div>

        {canClose && !showCloseForm ? (
          <Button type="button" variant="destructive" onClick={() => setShowCloseForm(true)}>
            <Lock className="size-4" aria-hidden="true" />
            Close Shift
          </Button>
        ) : null}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-[var(--surface-muted)] p-4">
          <p className="text-xs font-medium text-[var(--ink-muted)]">Opening Float</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[var(--ink-primary)]">
            {formatCurrency(shift.openingBalance)}
          </p>
        </div>
        <div className="rounded-xl bg-[var(--surface-muted)] p-4">
          <p className="text-xs font-medium text-[var(--ink-muted)]">Expected Drawer Cash</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[var(--ink-primary)]">
            {shift.expectedBalance ? formatCurrency(shift.expectedBalance) : 'Calculated on Close'}
          </p>
        </div>
        <div className="rounded-xl bg-[var(--surface-muted)] p-4">
          <p className="text-xs font-medium text-[var(--ink-muted)]">Variance</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[var(--ink-primary)]">
            {shift.variance ? formatCurrency(shift.variance) : '—'}
          </p>
        </div>
      </div>

      {showCloseForm ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!isValidNonNegativeMoneyString(closingBalance)) return;
            onCloseShift({
              closingBalance: toDecimalString(closingBalance),
              varianceReason: varianceReason.trim() || undefined,
            });
          }}
          className="mt-6 space-y-4 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-canvas)] p-4"
        >
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
            Register Reconciliation & Close
          </h3>
          <CashDenominationCounter
            expectedAmount={shift.expectedBalance ?? shift.openingBalance}
            onChange={handleDenominationChange}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="closing-balance" className="block text-xs font-medium">
                Counted Closing Cash (INR) *
              </label>
              <Input
                id="closing-balance"
                inputMode="decimal"
                value={closingBalance}
                onChange={(e) => setClosingBalance(e.target.value)}
                required
                className="mt-1 tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="variance-reason" className="block text-xs font-medium">
                Variance Notes (optional)
              </label>
              <Input
                id="variance-reason"
                value={varianceReason}
                onChange={(e) => setVarianceReason(e.target.value)}
                placeholder="e.g. Matched drawer count"
                className="mt-1"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowCloseForm(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={isClosing || !isValidNonNegativeMoneyString(closingBalance)}
            >
              {isClosing ? 'Closing...' : 'Confirm & Close Shift'}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
