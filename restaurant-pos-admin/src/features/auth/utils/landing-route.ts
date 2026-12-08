import { PERMISSIONS } from '@/config/permissions.js';
import { hasPermission } from '@/lib/permissions.js';
import type { AuthenticatedUser } from '@/types/auth.types.js';

export function getDefaultLandingRoute(user: AuthenticatedUser | null | undefined): string {
  if (!user) return '/login';
  if (hasPermission(user, PERMISSIONS.DASHBOARD_VIEW)) return '/dashboard';
  if (hasPermission(user, PERMISSIONS.OUTLETS_VIEW)) return '/outlets';
  if (hasPermission(user, PERMISSIONS.BUSINESSES_VIEW)) return '/businesses';
  if (hasPermission(user, PERMISSIONS.MENU_VIEW)) return '/menu';
  if (hasPermission(user, PERMISSIONS.USERS_MANAGE)) return '/users';
  if (hasPermission(user, PERMISSIONS.ROLES_MANAGE)) return '/roles';
  return '/profile';
}
