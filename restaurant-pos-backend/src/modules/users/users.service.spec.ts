import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../database/prisma.service.js';
import { RoleScope, UserStatus } from '../../generated/prisma/enums.js';
import type { AuditService } from '../audit/audit.service.js';
import type { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let prisma: {
    user: { findUnique: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
    refreshToken: { updateMany: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let tenantAuth: {
    assertCanAccessUser: ReturnType<typeof vi.fn>;
    assertCanManageTargetHierarchy: ReturnType<typeof vi.fn>;
  };
  let service: UsersService;

  const actor: AuthenticatedUser = {
    id: 'owner-1',
    name: 'Owner',
    email: 'owner@test.com',
    username: 'owner',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 10,
    roles: [
      {
        id: 'r1',
        code: 'BUSINESS_OWNER',
        name: 'Business Owner',
        scope: RoleScope.BUSINESS,
        hierarchyLevel: 10,
        businessId: 'biz-1',
        outletId: null,
      },
    ],
    permissions: ['users.manage'],
    businesses: [{ businessId: 'biz-1', isOwner: true, isActive: true }],
    outlets: [],
  };

  beforeEach(() => {
    prisma = {
      user: { findUnique: vi.fn(), update: vi.fn() },
      refreshToken: { updateMany: vi.fn() },
      $transaction: vi.fn(async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma)),
    };
    tenantAuth = {
      assertCanAccessUser: vi.fn().mockResolvedValue(undefined),
      assertCanManageTargetHierarchy: vi.fn(),
    };
    const auditService = { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;

    service = new UsersService(
      prisma as unknown as PrismaService,
      auditService,
      tenantAuth as unknown as TenantAuthorizationService,
    );
  });

  it('prevents self-deactivation and revokes refresh tokens when deactivating another user', async () => {
    await expect(
      service.updateUserStatus(actor.id, { status: UserStatus.INACTIVE }, actor, {}),
    ).rejects.toThrow(BadRequestException);

    const targetRecord = {
      id: 'cashier-1',
      name: 'Cashier',
      email: 'cashier@test.com',
      username: 'cashier',
      phone: null,
      status: UserStatus.ACTIVE,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      businessUsers: [],
      outletAccesses: [],
      userRoles: [
        {
          role: {
            id: 'r2',
            code: 'CASHIER',
            name: 'Cashier',
            scope: RoleScope.OUTLET,
            hierarchyLevel: 50,
          },
          businessId: 'biz-1',
          outletId: 'outlet-1',
        },
      ],
    };

    prisma.user.findUnique.mockResolvedValue(targetRecord);
    prisma.user.update.mockResolvedValue({ ...targetRecord, status: UserStatus.INACTIVE });

    const res = await service.updateUserStatus(
      'cashier-1',
      { status: UserStatus.INACTIVE },
      actor,
      {},
    );

    expect(res.status).toBe(UserStatus.INACTIVE);
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'cashier-1', revokedAt: null },
      }),
    );
  });

  it('blocks access when target user belongs to another business', async () => {
    tenantAuth.assertCanAccessUser.mockRejectedValueOnce(new ForbiddenException('cross-tenant'));

    await expect(service.getUserById('other-user', actor)).rejects.toThrow(ForbiddenException);
  });
});
