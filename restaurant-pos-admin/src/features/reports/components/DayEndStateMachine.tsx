import { CashDenominationCounter } from '@/components/shared/CashDenominationCounter.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { Lock, RotateCcw, ShieldAlert } from 'lucide-react';
import { useCallback, useState } from 'react';
import type { DayEndCloseRecord } from '../types/reports.types.js';

export function DayEndStateMachine({
  dayEnd,
  canClose,
  canLock,
  canReopen,
  isBusy,
  onClose,
  onLock,
  onReopen,
}: {
  dayEnd: DayEndCloseRecord;
  canClose: boolean;
  canLock: boolean;
  canReopen: boolean;
  isBusy: boolean;
  onClose: (payload: { cashVariance?: string; notes?: string }) => void;
  onLock: () => void;
  onReopen: (reason: string) => void;
}) {
  const [notes, setNotes] = useState('');
  const [expectedCash, setExpectedCash] = useState('');
  const [countedCashVariance, setCountedCashVariance] = useState<string | undefined>(undefined);
  const [reopenReason, setReopenReason] = useState('');
  const [showReopen, setShowReopen] = useState(false);

  const handleDenomChange = useCallback(
    ({ variance, summaryNote }: { variance: string | null; summaryNote: string }) => {
      setCountedCashVariance(variance ?? undefined);
      if (summaryNote) setNotes(summaryNote);
    },
    [],
  );

  const steps = ['OPEN', 'CLOSED', 'LOCKED'] as const;

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase text-[var(--ink-muted)]">
            Active Business Date
          </p>
          <h2 className="text-xl font-bold text-[var(--ink-primary)]">{dayEnd.businessDate}</h2>
        </div>
        <StatusBadge status={dayEnd.status} />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {steps.map((step, i) => {
          const active = dayEnd.status === step;
          return (
            <div
              key={step}
              className={`rounded-xl border px-3 py-2.5 text-center text-xs font-semibold ${
                active
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--ink-muted)]'
              }`}
            >
              Step {i + 1}: {step}
            </div>
          );
        })}
      </div>

      {dayEnd.status === 'OPEN' && canClose ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onClose({
              cashVariance: countedCashVariance,
              notes: notes.trim() || undefined,
            });
          }}
          className="space-y-4 border-t border-[var(--border-subtle)] pt-4"
        >
          <div className="max-w-xs">
            <label htmlFor="day-end-expected" className="block text-xs font-medium">
              Expected Drawer Cash (INR)
            </label>
            <Input
              id="day-end-expected"
              inputMode="decimal"
              value={expectedCash}
              onChange={(e) => setExpectedCash(e.target.value)}
              placeholder="e.g. 12500.00"
              className="mt-1 tabular-nums"
            />
          </div>

          <CashDenominationCounter
            expectedAmount={expectedCash.trim() || undefined}
            onChange={handleDenomChange}
          />

          <div>
            <label htmlFor="day-end-notes" className="block text-xs font-medium">
              Closing Notes / Variance Explanation (optional)
            </label>
            <Input
              id="day-end-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="All register counts reconciled"
              className="mt-1"
            />
          </div>
          <Button type="submit" disabled={isBusy}>
            {isBusy ? 'Closing Business Date...' : 'Close Business Date'}
          </Button>
        </form>
      ) : null}

      {dayEnd.status === 'CLOSED' ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border-subtle)] pt-4">
          {canLock ? (
            <Button type="button" variant="destructive" disabled={isBusy} onClick={onLock}>
              <Lock className="size-4" aria-hidden="true" />
              Lock Business Date
            </Button>
          ) : null}
          {canReopen ? (
            <Button type="button" variant="outline" onClick={() => setShowReopen((v) => !v)}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Reopen Day
            </Button>
          ) : null}
        </div>
      ) : null}

      {dayEnd.status === 'LOCKED' ? (
        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] p-3 text-xs font-medium text-[var(--status-danger)]">
            <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
            This date is LOCKED. New orders or edits are blocked until reopened by an authorized
            manager.
          </div>
          {canReopen ? (
            <Button type="button" variant="outline" onClick={() => setShowReopen((v) => !v)}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Unlock & Reopen Business Date
            </Button>
          ) : null}
        </div>
      ) : null}

      {showReopen && canReopen ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onReopen(reopenReason.trim());
            setShowReopen(false);
          }}
          className="space-y-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-canvas)] p-4"
        >
          <label htmlFor="reopen-reason" className="block text-xs font-semibold">
            Mandatory Audit Reason to Reopen *
          </label>
          <Input
            id="reopen-reason"
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            minLength={3}
            required
            placeholder="e.g. Need to adjust missed cash refund"
          />
          <Button type="submit" size="sm" disabled={isBusy}>
            Confirm Reopen
          </Button>
        </form>
      ) : null}
    </div>
  );
}
