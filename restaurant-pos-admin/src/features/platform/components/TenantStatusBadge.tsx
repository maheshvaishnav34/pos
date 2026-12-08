import { StatusBadge } from '@/components/shared/StatusBadge.js';

export function TenantStatusBadge({
  isActive,
  isSuspended,
}: {
  isActive: boolean;
  isSuspended?: boolean;
}) {
  if (isSuspended) {
    return <StatusBadge status="SUSPENDED" />;
  }
  return <StatusBadge status={isActive ? 'ACTIVE' : 'INACTIVE'} />;
}
