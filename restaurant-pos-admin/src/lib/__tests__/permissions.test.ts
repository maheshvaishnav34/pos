import { PERMISSIONS } from '@/config/permissions.js';
import {
  canAccessBusiness,
  canAccessOutlet,
  hasAnyPermission,
  hasPermission,
} from '@/lib/permissions.js';
import type { AuthenticatedUser } from '@/types/auth.types.js';
import { describe, expect, it } from 'vitest';

const cashierUser: AuthenticatedUser = {
  id: 'u-1',
  name: 'Cashier',
  email: 'cashier@example.com',
  username: 'cashier1',
  phone: null,
  status: 'ACTIVE',
  isSuperAdmin: false,
  highestHierarchyLevel: 50,
  roles: [],
  permissions: [PERMISSIONS.POS_VIEW, PERMISSIONS.POS_CREATE_ORDER],
  businesses: [{ businessId: 'b-1', isOwner: false, isActive: true }],
  outlets: [{ outletId: 'o-1', businessId: 'b-1', isActive: true }],
};

describe('permission utilities', () => {
  it('enforces exact permissions for standard roles', () => {
    expect(hasPermission(cashierUser, PERMISSIONS.POS_VIEW)).toBe(true);
    expect(hasPermission(cashierUser, PERMISSIONS.USERS_MANAGE)).toBe(false);
    expect(hasAnyPermission(cashierUser, [PERMISSIONS.MENU_VIEW, PERMISSIONS.POS_VIEW])).toBe(true);
  });

  it('enforces business and outlet tenant isolation', () => {
    expect(canAccessBusiness(cashierUser, 'b-1')).toBe(true);
    expect(canAccessBusiness(cashierUser, 'b-2')).toBe(false);
    expect(canAccessOutlet(cashierUser, 'o-1')).toBe(true);
    expect(canAccessOutlet(cashierUser, 'o-2')).toBe(false);
  });

  it('allows super admin full platform access', () => {
    const superAdmin = { ...cashierUser, isSuperAdmin: true, permissions: [] };
    expect(hasPermission(superAdmin, PERMISSIONS.USERS_MANAGE)).toBe(true);
    expect(canAccessOutlet(superAdmin, 'o-999')).toBe(true);
  });
});
