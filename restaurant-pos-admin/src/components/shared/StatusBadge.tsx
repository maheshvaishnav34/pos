import { Badge, type BadgeProps } from '@/components/ui/badge.js';

const STATUS_VARIANT_MAP: Record<string, BadgeProps['variant']> = {
  ACTIVE: 'success',
  OPEN: 'success',
  IN_STOCK: 'success',
  OK: 'success',
  UP: 'success',
  COMPLETED: 'success',
  PUBLISHED: 'success',
  SUCCESS: 'success',
  READY: 'success',
  APPROVED: 'success',
  CONFIRMED: 'success',
  ISSUED: 'success',
  RECEIVED: 'success',
  RESOLVED: 'success',
  PRESENT: 'success',
  PROCESSED: 'success',
  HEALTHY: 'success',
  ACCEPTED: 'info',
  SENT: 'info',
  SUBMITTED: 'info',
  ACKNOWLEDGED: 'info',
  PENDING: 'info',
  IN_PROGRESS: 'info',
  PARTIALLY_RECEIVED: 'warning',
  PARTIALLY_REFUNDED: 'warning',
  PARTIAL: 'warning',
  PARTIAL_FAILURE: 'warning',
  PREPARING: 'warning',
  PAUSED: 'warning',
  LOW_STOCK: 'warning',
  DEGRADED: 'warning',
  TRIAL: 'warning',
  LATE: 'warning',
  HALF_DAY: 'warning',
  RETRYING: 'warning',
  DISCREPANCY: 'warning',
  DRAFT: 'secondary',
  INACTIVE: 'secondary',
  ARCHIVED: 'secondary',
  SKIPPED: 'secondary',
  BUMPED: 'secondary',
  HOLIDAY: 'info',
  LEAVE: 'info',
  CREDIT_NOTE: 'secondary',
  LOCKED: 'secondary',
  SUSPENDED: 'danger',
  CLOSED: 'danger',
  SOLD_OUT: 'danger',
  OUT_OF_STOCK: 'danger',
  FAILED: 'danger',
  DOWN: 'danger',
  CANCELLED: 'danger',
  VOIDED: 'danger',
  REJECTED: 'danger',
  BLACKLISTED: 'danger',
  ABSENT: 'danger',
  ERROR: 'danger',
};

export interface StatusBadgeProps {
  status: string;
  label?: string;
  className?: string;
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const normalized = status.toUpperCase();
  const variant = STATUS_VARIANT_MAP[normalized] ?? 'secondary';
  return (
    <Badge variant={variant} className={className}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      <span>{label ?? normalized.replaceAll('_', ' ')}</span>
    </Badge>
  );
}
