import { Badge } from '@/components/ui/badge.js';
import { parseDecimal } from '@/lib/decimal.js';
import type { CustomerProfile, LoyaltyTier } from '../types/crm.types.js';

export function TierEvaluationCard({
  customer,
  tiers,
}: {
  customer: CustomerProfile;
  tiers: LoyaltyTier[];
}) {
  const points = parseDecimal(customer.loyaltyPoints);
  const sorted = [...tiers].sort((a, b) =>
    parseDecimal(b.minimumPoints).comparedTo(parseDecimal(a.minimumPoints)),
  );
  const qualified = sorted.find((t) => points.gte(parseDecimal(t.minimumPoints))) ?? null;
  const nextTier =
    [...tiers]
      .sort((a, b) => parseDecimal(a.minimumPoints).comparedTo(parseDecimal(b.minimumPoints)))
      .find((t) => points.lt(parseDecimal(t.minimumPoints))) ?? null;

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-3">
      <h3 className="text-sm font-bold text-[var(--ink-primary)]">Tier Evaluation Snapshot</h3>
      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl bg-[var(--surface-muted)] p-3">
          <p className="text-[var(--ink-muted)]">Assigned Tier</p>
          <p className="mt-1 text-sm font-bold text-[var(--ink-primary)]">
            {customer.loyaltyTier ?? 'None'}
          </p>
        </div>
        <div className="rounded-xl bg-[var(--surface-muted)] p-3">
          <p className="text-[var(--ink-muted)]">Qualified Tier (by points)</p>
          <div className="mt-1 flex items-center gap-1.5">
            <span className="text-sm font-bold text-[var(--brand-primary)]">
              {qualified?.name ?? 'Base'}
            </span>
            {qualified ? <Badge variant="success">{qualified.multiplier}x</Badge> : null}
          </div>
        </div>
      </div>
      {nextTier ? (
        <p className="text-xs text-[var(--ink-muted)]">
          Next tier <strong>{nextTier.name}</strong> unlocks at{' '}
          <strong className="tabular-nums">{nextTier.minimumPoints}</strong> points.
        </p>
      ) : (
        <p className="text-xs text-[var(--status-success)]">Highest tier unlocked.</p>
      )}
    </div>
  );
}
