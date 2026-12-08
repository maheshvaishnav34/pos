import { ForbiddenException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../database/prisma.service.js';
import { RoleScope, UserStatus } from '../../generated/prisma/enums.js';
import { TenantAuthorizationService } from './tenant-authorization.service.js';

describe('TenantAuthorizationService', () => {
  let prisma: {
    outlet: { findUnique: ReturnType<typeof vi.fn>; findMany: ReturnType<typeof vi.fn> };
    business: { findMany: ReturnType<typeof vi.fn> };
    user: { findUnique: ReturnType<typeof vi.fn> };
    role: { findMany: ReturnType<typeof vi.fn> };
  };
  let service: TenantAuthorizationService;

  const businessOwnerA: AuthenticatedUser = {
    id: 'owner-a',
    name: 'Owner A',
    email: 'ownera@test.com',
    username: 'ownera',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 10,
    roles: [
      {
        id: 'role-owner',
        code: 'BUSINESS_OWNER',
        name: 'Business Owner',
        scope: RoleScope.BUSINESS,
        hierarchyLevel: 10,
        businessId: 'biz-a',
        outletId: null,
      },
    ],
    permissions: ['users.manage', 'roles.manage'],
    businesses: [{ businessId: 'biz-a', isOwner: true, isActive: true }],
    outlets: [],
  };

  const managerOutlet1: AuthenticatedUser = {
    id: 'mgr-1',
    name: 'Manager 1',
    email: 'mgr1@test.com',
    username: 'mgr1',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 30,
    roles: [
      {
        id: 'role-mgr',
        code: 'MANAGER',
        name: 'Manager',
        scope: RoleScope.OUTLET,
        hierarchyLevel: 30,
        businessId: 'biz-a',
        outletId: 'outlet-1',
      },
    ],
    permissions: ['users.manage'],
    businesses: [{ businessId: 'biz-a', isOwner: false, isActive: true }],
    outlets: [{ outletId: 'outlet-1', businessId: 'biz-a', isActive: true }],
  };

  beforeEach(() => {
    prisma = {
      outlet: { findUnique: vi.fn(), findMany: vi.fn() },
      business: { findMany: vi.fn() },
      user: { findUnique: vi.fn() },
      role: { findMany: vi.fn() },
    };
    service = new TenantAuthorizationService(prisma as unknown as PrismaService);
  });

  it('enforces business isolation between Business A and Business B', () => {
    expect(() => service.assertCanAccessBusiness(businessOwnerA, 'biz-a')).not.toThrow();
    expect(() => service.assertCanAccessBusiness(businessOwnerA, 'biz-b')).toThrow(
      ForbiddenException,
    );
  });

  it('enforces outlet isolation for managers while allowing business owners all outlets in their business', async () => {
    prisma.outlet.findUnique.mockResolvedValue({
      id: 'outlet-2',
      businessId: 'biz-a',
      isActive: true,
    });

    await expect(
      service.assertCanAccessOutlet(businessOwnerA, 'outlet-2'),
    ).resolves.toBeUndefined();
    await expect(service.assertCanAccessOutlet(managerOutlet1, 'outlet-2')).rejects.toThrow(
      ForbiddenException,
    );

    prisma.outlet.findUnique.mockResolvedValue({
      id: 'outlet-1',
      businessId: 'biz-a',
      isActive: true,
    });
    await expect(
      service.assertCanAccessOutlet(managerOutlet1, 'outlet-1'),
    ).resolves.toBeUndefined();
  });

  it('prevents unauthorized higher role assignment and self-escalation', async () => {
    prisma.business.findMany.mockResolvedValue([{ id: 'biz-a', isActive: true }]);
    prisma.role.findMany.mockResolvedValue([
      {
        id: 'role-super',
        code: 'SUPER_ADMIN',
        scope: RoleScope.PLATFORM,
        hierarchyLevel: 1,
        isActive: true,
        rolePermissions: [],
      },
    ]);

    await expect(
      service.validateTenantAndRoleAssignments(businessOwnerA, {
        businessIds: ['biz-a'],
        roleAssignments: [{ roleId: 'role-super', businessId: 'biz-a' }],
      }),
    ).rejects.toThrow(ForbiddenException);

    prisma.role.findMany.mockResolvedValue([
      {
        id: 'role-cashier',
        code: 'CASHIER',
        scope: RoleScope.OUTLET,
        hierarchyLevel: 50,
        isActive: true,
        rolePermissions: [{ permission: { code: 'pos.view' } }],
      },
    ]);

    await expect(
      service.validateTenantAndRoleAssignments(managerOutlet1, {
        targetUserId: managerOutlet1.id,
        businessIds: ['biz-a'],
        roleAssignments: [{ roleId: 'role-cashier', businessId: 'biz-a' }],
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});
