import type { PermissionCode } from '@/config/permissions.js';
import { hasAllPermissions, hasAnyPermission } from '@/lib/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { ReactNode } from 'react';
import { ForbiddenPage } from './ForbiddenPage.js';

export interface PermissionGateProps {
  permissions: readonly (PermissionCode | string)[];
  mode?: 'all' | 'any';
  fallback?: ReactNode;
  routeLevel?: boolean;
  children: ReactNode;
}

export function PermissionGate({
  permissions,
  mode = 'any',
  fallback = null,
  routeLevel = false,
  children,
}: PermissionGateProps) {
  const user = useAuthStore((s) => s.user);
  const allowed =
    mode === 'all' ? hasAllPermissions(user, permissions) : hasAnyPermission(user, permissions);

  if (!allowed) {
    return <>{routeLevel ? <ForbiddenPage /> : fallback}</>;
  }

  return <>{children}</>;
}
