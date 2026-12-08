import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { BusinessStatus, RoleScope, UserStatus } from '../../../generated/prisma/enums.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { BusinessesService } from '../businesses.service.js';

function makeActor(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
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
    permissions: ['businesses.view', 'businesses.manage', 'settings.manage', 'users.manage'],
    businesses: [{ businessId: 'biz-a', isOwner: true, isActive: true }],
    outlets: [],
    ...overrides,
  };
}

describe('BusinessesService', () => {
  let prisma: {
    business: {
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    businessSettings: {
      create: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
    };
    businessUser: {
      create: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
    userRole: {
      createMany: ReturnType<typeof vi.fn>;
      deleteMany: ReturnType<typeof vi.fn>;
    };
    userOutletAccess: {
      deleteMany: ReturnType<typeof vi.fn>;
    };
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let tenantAuth: {
    assertCanAccessBusiness: ReturnType<typeof vi.fn>;
    assertHasBusinessWideAccess: ReturnType<typeof vi.fn>;
    isBusinessOwner: ReturnType<typeof vi.fn>;
    assertCanAccessUser: ReturnType<typeof vi.fn>;
    assertCanManageTargetHierarchy: ReturnType<typeof vi.fn>;
    buildScopedUserWhere: ReturnType<typeof vi.fn>;
  };
  let auditService: { log: ReturnType<typeof vi.fn> };
  let service: BusinessesService;

  beforeEach(() => {
    prisma = {
      business: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      businessSettings: {
        create: vi.fn(),
        upsert: vi.fn(),
      },
      businessUser: {
        create: vi.fn(),
        findUnique: vi.fn(),
        upsert: vi.fn(),
        delete: vi.fn(),
        count: vi.fn(),
      },
      userRole: {
        createMany: vi.fn(),
        deleteMany: vi.fn(),
      },
      userOutletAccess: {
        deleteMany: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
      },
      $transaction: vi.fn(async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma)),
    };

    tenantAuth = {
      assertCanAccessBusiness: vi.fn((actor: AuthenticatedUser, businessId: string) => {
        if (!actor.isSuperAdmin && !actor.businesses.some((b) => b.businessId === businessId)) {
          throw new ForbiddenException('Access denied for the requested business');
        }
      }),
      assertHasBusinessWideAccess: vi.fn((actor: AuthenticatedUser, businessId: string) => {
        if (!actor.isSuperAdmin && !actor.businesses.some((b) => b.businessId === businessId)) {
          throw new ForbiddenException('Access denied for the requested business');
        }
      }),
      isBusinessOwner: vi.fn(
        (actor: AuthenticatedUser, businessId: string) =>
          actor.isSuperAdmin ||
          actor.businesses.some((b) => b.businessId === businessId && b.isOwner),
      ),
      assertCanAccessUser: vi.fn().mockResolvedValue(undefined),
      assertCanManageTargetHierarchy: vi.fn(),
      buildScopedUserWhere: vi.fn().mockResolvedValue({}),
    };

    auditService = { log: vi.fn().mockResolvedValue(undefined) };

    service = new BusinessesService(
      prisma as unknown as PrismaService,
      auditService as unknown as AuditService,
      tenantAuth as unknown as TenantAuthorizationService,
    );
  });

  it('creates a business, initializes BusinessSettings, links owner in transaction, and rejects duplicate codes', async () => {
    const actor = makeActor();
    const now = new Date();

    prisma.business.findUnique.mockResolvedValueOnce(null);
    prisma.business.create.mockResolvedValueOnce({
      id: 'biz-new',
      name: 'Bistro Cloud',
      legalName: 'Bistro Cloud Pvt Ltd',
      code: 'BISTRO_CLOUD',
      businessType: 'CLOUD_KITCHEN',
      email: 'ops@bistro.test',
      phone: '+919999999999',
      website: 'https://bistro.test',
      logo: null,
      address: '10 Residency Rd',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      postalCode: '560025',
      taxRegistrationNumber: '29AABCU9603R1ZM',
      status: BusinessStatus.ACTIVE,
      isActive: true,
      _count: { outlets: 0 },
      createdAt: now,
      updatedAt: now,
    });

    const created = await service.createBusiness(
      {
        businessName: 'Bistro Cloud',
        legalName: 'Bistro Cloud Pvt Ltd',
        businessCode: 'bistro_cloud',
        businessType: 'CLOUD_KITCHEN',
        email: 'OPS@bistro.test',
      },
      actor,
      {},
    );

    expect(created.businessCode).toBe('BISTRO_CLOUD');
    expect(created.status).toBe(BusinessStatus.ACTIVE);
    expect(prisma.businessSettings.create).toHaveBeenCalledTimes(1);
    const buCreateCall = prisma.businessUser.create.mock.calls[0]?.[0] as {
      data: { userId: string; businessId: string; isOwner: boolean };
    };
    expect(buCreateCall.data).toMatchObject({
      userId: actor.id,
      businessId: 'biz-new',
      isOwner: true,
    });

    prisma.business.findUnique.mockResolvedValueOnce({ id: 'biz-new' });
    await expect(
      service.createBusiness(
        { businessName: 'Duplicate', businessCode: 'BISTRO_CLOUD' },
        actor,
        {},
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('lists only authorized businesses for non-super-admin and blocks cross-business access', async () => {
    const actor = makeActor();
    prisma.business.findMany.mockResolvedValueOnce([]);
    prisma.business.count.mockResolvedValueOnce(0);

    await service.listBusinesses({ page: 1, limit: 10 }, actor);
    expect(prisma.business.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { AND: [{ id: { in: ['biz-a'] } }] },
      }),
    );

    await expect(service.getBusinessById('biz-b', actor)).rejects.toThrow(ForbiddenException);
  });

  it('updates business profile and status while keeping isActive synced', async () => {
    const actor = makeActor();
    const now = new Date();
    const existing = {
      id: 'biz-a',
      name: 'Spice Garden',
      code: 'SPICE',
      status: BusinessStatus.ACTIVE,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    prisma.business.findUnique.mockResolvedValueOnce(existing);
    prisma.business.update.mockResolvedValueOnce({
      ...existing,
      name: 'Spice Garden Plus',
      _count: { outlets: 2 },
    });

    const updated = await service.updateBusiness(
      'biz-a',
      { businessName: 'Spice Garden Plus' },
      actor,
      {},
    );
    expect(updated.businessName).toBe('Spice Garden Plus');

    prisma.business.findUnique.mockResolvedValueOnce(existing);
    prisma.business.update.mockResolvedValueOnce({
      ...existing,
      status: BusinessStatus.SUSPENDED,
      isActive: false,
      _count: { outlets: 2 },
    });

    const suspended = await service.updateBusinessStatus(
      'biz-a',
      { status: BusinessStatus.SUSPENDED },
      actor,
      {},
    );
    expect(suspended.status).toBe(BusinessStatus.SUSPENDED);
    expect(suspended.isActive).toBe(false);
  });

  it('prevents self-removal and removing the last business owner', async () => {
    const actor = makeActor();

    await expect(service.removeUserFromBusiness('biz-a', actor.id, actor, {})).rejects.toThrow(
      BadRequestException,
    );

    prisma.businessUser.findUnique.mockResolvedValueOnce({
      id: 'bu-1',
      userId: 'other-owner',
      businessId: 'biz-a',
      isOwner: true,
      isActive: true,
    });
    prisma.user.findUnique.mockResolvedValueOnce({
      id: 'other-owner',
      userRoles: [],
    });
    prisma.businessUser.count.mockResolvedValueOnce(1);

    await expect(service.removeUserFromBusiness('biz-a', 'other-owner', actor, {})).rejects.toThrow(
      BadRequestException,
    );
  });
});
