import { Input } from '@/components/ui/input.js';
import {
  addDecimal,
  Decimal,
  formatCurrency,
  multiplyDecimal,
  subtractDecimal,
  toDecimalString,
} from '@/lib/decimal.js';
import { Banknote } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

const DENOMINATIONS = [
  { key: '2000', label: '₹2,000', value: '2000' },
  { key: '500', label: '₹500', value: '500' },
  { key: '200', label: '₹200', value: '200' },
  { key: '100', label: '₹100', value: '100' },
  { key: '50', label: '₹50', value: '50' },
  { key: '20', label: '₹20', value: '20' },
  { key: '10', label: '₹10', value: '10' },
  { key: '5', label: '₹5', value: '5' },
  { key: '1', label: 'Coins (₹1)', value: '1' },
] as const;

export function CashDenominationCounter({
  expectedAmount,
  onChange,
}: {
  expectedAmount?: string | null;
  onChange: (summary: {
    totalCounted: string;
    variance: string | null;
    summaryNote: string;
  }) => void;
}) {
  const [counts, setCounts] = useState<Record<string, string>>({});

  const totalCounted = useMemo(() => {
    return DENOMINATIONS.reduce((acc, d) => {
      const qty = Math.max(0, Math.floor(Number(counts[d.key] ?? 0) || 0));
      return addDecimal(acc, multiplyDecimal(d.value, qty));
    }, new Decimal(0));
  }, [counts]);

  const totalStr = toDecimalString(totalCounted);

  const varianceDecimal = useMemo(() => {
    if (!expectedAmount || expectedAmount.trim() === '') return null;
    return subtractDecimal(totalCounted, expectedAmount);
  }, [totalCounted, expectedAmount]);

  const varianceStr = varianceDecimal ? toDecimalString(varianceDecimal) : null;

  useEffect(() => {
    const parts = DENOMINATIONS.map((d) => {
      const q = Math.max(0, Math.floor(Number(counts[d.key] ?? 0) || 0));
      return q > 0 ? `${d.label}x${q}` : null;
    }).filter(Boolean);

    onChange({
      totalCounted: totalStr,
      variance: varianceStr,
      summaryNote: parts.length > 0 ? `Denomination count: ${parts.join(', ')}` : '',
    });
  }, [counts, totalStr, varianceStr, onChange]);

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[var(--ink-primary)] uppercase">
          <Banknote className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
          Cash Denomination Counter
        </h4>
        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span>
            Counted:{' '}
            <strong className="text-[var(--ink-primary)]">{formatCurrency(totalStr)}</strong>
          </span>
          {varianceDecimal !== null ? (
            <span
              className={`rounded px-2 py-0.5 font-semibold ${
                varianceDecimal.isZero()
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : varianceDecimal.isNegative()
                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              Variance: {formatCurrency(varianceStr!)}
              {varianceDecimal.isZero()
                ? ' (Matched)'
                : varianceDecimal.isNegative()
                  ? ' (Shortage)'
                  : ' (Excess)'}
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {DENOMINATIONS.map((d) => {
          const qty = Math.max(0, Math.floor(Number(counts[d.key] ?? 0) || 0));
          const lineTotal = toDecimalString(multiplyDecimal(d.value, qty));
          return (
            <div
              key={d.key}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)]/50 p-2"
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <label htmlFor={`denom-${d.key}`}>{d.label}</label>
                <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                  {formatCurrency(lineTotal)}
                </span>
              </div>
              <Input
                id={`denom-${d.key}`}
                type="number"
                min={0}
                step={1}
                value={counts[d.key] ?? ''}
                onChange={(e) => setCounts((prev) => ({ ...prev, [d.key]: e.target.value }))}
                placeholder="0"
                className="mt-1 h-8 text-xs tabular-nums"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
