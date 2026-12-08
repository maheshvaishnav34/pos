import type { PermissionCode } from '@/config/permissions.js';
import type { AuthenticatedUser } from '@/types/auth.types.js';

export function hasPermission(
  user: AuthenticatedUser | null | undefined,
  code: PermissionCode | string,
): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  return user.permissions.includes(code);
}

export function hasAnyPermission(
  user: AuthenticatedUser | null | undefined,
  codes: readonly (PermissionCode | string)[],
): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  if (codes.length === 0) return true;
  return codes.some((code) => user.permissions.includes(code));
}

export function hasAllPermissions(
  user: AuthenticatedUser | null | undefined,
  codes: readonly (PermissionCode | string)[],
): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  return codes.every((code) => user.permissions.includes(code));
}

export function canAccessBusiness(
  user: AuthenticatedUser | null | undefined,
  businessId: string,
): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  return user.businesses.some((b) => b.businessId === businessId && b.isActive);
}

export function canAccessOutlet(
  user: AuthenticatedUser | null | undefined,
  outletId: string,
): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  return user.outlets.some((o) => o.outletId === outletId && o.isActive);
}
