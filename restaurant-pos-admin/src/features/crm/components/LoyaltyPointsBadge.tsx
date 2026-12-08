import { Badge } from '@/components/ui/badge.js';
import { parseDecimal } from '@/lib/decimal.js';
import { Award } from 'lucide-react';

export function LoyaltyPointsBadge({
  points,
  tierName,
  nextTierPoints,
}: {
  points: string;
  tierName?: string | null;
  nextTierPoints?: string | null;
}) {
  const current = parseDecimal(points);
  const next = nextTierPoints ? parseDecimal(nextTierPoints) : null;
  const pct =
    next && next.gt(0) ? Math.min(100, Math.round(current.div(next).mul(100).toNumber())) : null;

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <Badge variant="default" className="gap-1">
          <Award className="size-3" aria-hidden="true" />
          <span className="tabular-nums">{points} pts</span>
          {tierName ? <span>• {tierName}</span> : null}
        </Badge>
      </div>
      {pct !== null ? (
        <div className="h-1.5 w-28 overflow-hidden rounded-full bg-[var(--surface-muted)]">
          <div
            className="h-full bg-[var(--brand-primary)] transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}
