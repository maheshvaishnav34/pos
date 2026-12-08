import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  BusinessStatus,
  OutletStatus,
  RoleScope,
  UserStatus,
} from '../../../generated/prisma/enums.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { OutletsService } from '../outlets.service.js';

function makeOwnerActor(): AuthenticatedUser {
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
    permissions: ['outlets.view', 'outlets.manage', 'settings.manage', 'users.manage'],
    businesses: [{ businessId: 'biz-a', isOwner: true, isActive: true }],
    outlets: [],
  };
}

function makeManagerActor(): AuthenticatedUser {
  return {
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
        name: 'Outlet Manager',
        scope: RoleScope.OUTLET,
        hierarchyLevel: 30,
        businessId: 'biz-a',
        outletId: 'outlet-a1',
      },
    ],
    permissions: ['outlets.view', 'users.manage'],
    businesses: [{ businessId: 'biz-a', isOwner: false, isActive: true }],
    outlets: [{ outletId: 'outlet-a1', businessId: 'biz-a', isActive: true }],
  };
}

describe('OutletsService', () => {
  let prisma: {
    business: { findUnique: ReturnType<typeof vi.fn> };
    outlet: {
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    outletSettings: {
      create: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
    };
    posConfiguration: {
      create: ReturnType<typeof vi.fn>;
    };
    receiptTemplate: {
      create: ReturnType<typeof vi.fn>;
    };
    user: { findUnique: ReturnType<typeof vi.fn> };
    userOutletAccess: {
      findUnique: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let tenantAuth: {
    assertCanAccessBusiness: ReturnType<typeof vi.fn>;
    assertHasBusinessWideAccess: ReturnType<typeof vi.fn>;
    hasBusinessWideAccess: ReturnType<typeof vi.fn>;
    assertCanAccessOutlet: ReturnType<typeof vi.fn>;
    assertCanAccessUser: ReturnType<typeof vi.fn>;
    assertCanManageTargetHierarchy: ReturnType<typeof vi.fn>;
  };
  let auditService: { log: ReturnType<typeof vi.fn> };
  let service: OutletsService;

  beforeEach(() => {
    prisma = {
      business: { findUnique: vi.fn() },
      outlet: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      outletSettings: {
        create: vi.fn(),
        upsert: vi.fn(),
      },
      posConfiguration: {
        create: vi.fn(),
      },
      receiptTemplate: {
        create: vi.fn(),
      },
      user: { findUnique: vi.fn() },
      userOutletAccess: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
        delete: vi.fn(),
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
        if (!actor.businesses.some((b) => b.businessId === businessId && b.isOwner)) {
          throw new ForbiddenException('Business-wide authorization required');
        }
      }),
      hasBusinessWideAccess: vi.fn(
        (actor: AuthenticatedUser, businessId: string) =>
          actor.isSuperAdmin ||
          actor.businesses.some((b) => b.businessId === businessId && b.isOwner),
      ),
      assertCanAccessOutlet: vi.fn((actor: AuthenticatedUser, outletId: string) => {
        if (actor.isSuperAdmin) return Promise.resolve();
        const hasOwner = actor.businesses.some((b) => b.isOwner);
        if (hasOwner && outletId.startsWith('outlet-a')) return Promise.resolve();
        if (actor.outlets.some((o) => o.outletId === outletId)) return Promise.resolve();
        return Promise.reject(new ForbiddenException('Access denied for the requested outlet'));
      }),
      assertCanAccessUser: vi.fn().mockResolvedValue(undefined),
      assertCanManageTargetHierarchy: vi.fn(),
    };

    auditService = { log: vi.fn().mockResolvedValue(undefined) };

    service = new OutletsService(
      prisma as unknown as PrismaService,
      auditService as unknown as AuditService,
      tenantAuth as unknown as TenantAuthorizationService,
    );
  });

  it('creates an outlet under authorized business, initializes OutletSettings, and rejects duplicate code within business', async () => {
    const owner = makeOwnerActor();
    const now = new Date();

    prisma.business.findUnique.mockResolvedValueOnce({
      id: 'biz-a',
      settings: { timezone: 'Asia/Kolkata' },
    });
    prisma.outlet.findUnique.mockResolvedValueOnce(null);
    prisma.outlet.create.mockResolvedValueOnce({
      id: 'outlet-new',
      businessId: 'biz-a',
      name: 'Koramangala Express',
      code: 'KORM_01',
      outletType: 'QSR',
      email: null,
      phone: null,
      address: null,
      city: 'Bengaluru',
      state: null,
      country: 'India',
      postalCode: null,
      gstin: null,
      openingTime: '10:00',
      closingTime: '23:00',
      timezone: 'Asia/Kolkata',
      status: OutletStatus.ACTIVE,
      isActive: true,
      business: {
        id: 'biz-a',
        name: 'Spice Garden',
        code: 'SPICE',
        status: BusinessStatus.ACTIVE,
      },
      createdAt: now,
      updatedAt: now,
    });

    const created = await service.createOutlet(
      'biz-a',
      {
        outletName: 'Koramangala Express',
        outletCode: 'korm_01',
        outletType: 'QSR',
        city: 'Bengaluru',
      },
      owner,
      {},
    );

    expect(created.outletCode).toBe('KORM_01');
    expect(created.status).toBe(OutletStatus.ACTIVE);
    expect(prisma.outletSettings.create).toHaveBeenCalledTimes(1);
    expect(prisma.posConfiguration.create).toHaveBeenCalledTimes(1);
    expect(prisma.receiptTemplate.create).toHaveBeenCalledTimes(1);

    prisma.business.findUnique.mockResolvedValueOnce({ id: 'biz-a', settings: null });
    prisma.outlet.findUnique.mockResolvedValueOnce({ id: 'outlet-new' });
    await expect(
      service.createOutlet('biz-a', { outletName: 'Dup', outletCode: 'KORM_01' }, owner, {}),
    ).rejects.toThrow(ConflictException);
  });

  it('enforces manager outlet isolation and rejects cross-business outlet access', async () => {
    const mgr = makeManagerActor();
    const owner = makeOwnerActor();

    await expect(service.getOutletById('outlet-a2', mgr)).rejects.toThrow(ForbiddenException);
    await expect(service.getOutletById('outlet-b1', owner)).rejects.toThrow(ForbiddenException);
  });

  it('rejects outlet assignment when user does not have active membership in the outlet business', async () => {
    const superAdmin: AuthenticatedUser = {
      ...makeOwnerActor(),
      id: 'sa-1',
      isSuperAdmin: true,
      highestHierarchyLevel: 1,
    };

    prisma.outlet.findUnique.mockResolvedValueOnce({
      id: 'outlet-b1',
      businessId: 'biz-b',
    });
    prisma.user.findUnique.mockResolvedValueOnce({
      id: 'user-from-biz-a',
      businessUsers: [{ businessId: 'biz-a', isActive: true }],
      userRoles: [],
    });

    await expect(
      service.assignUserToOutlet('outlet-b1', 'user-from-biz-a', superAdmin, {}),
    ).rejects.toThrow(BadRequestException);
  });

  it('assigns authorized business member to outlet and removes assignment cleanly', async () => {
    const owner = makeOwnerActor();
    const now = new Date();

    prisma.outlet.findUnique.mockResolvedValueOnce({
      id: 'outlet-a1',
      businessId: 'biz-a',
    });
    prisma.user.findUnique.mockResolvedValueOnce({
      id: 'cashier-a1',
      businessUsers: [{ businessId: 'biz-a', isActive: true }],
      userRoles: [{ role: { hierarchyLevel: 50 } }],
    });
    prisma.userOutletAccess.upsert.mockResolvedValueOnce({
      id: 'uoa-1',
      userId: 'cashier-a1',
      outletId: 'outlet-a1',
      isActive: true,
      assignedById: owner.id,
      createdAt: now,
      updatedAt: now,
    });

    const assigned = await service.assignUserToOutlet('outlet-a1', 'cashier-a1', owner, {});
    expect(assigned.outletId).toBe('outlet-a1');
    expect(assigned.businessId).toBe('biz-a');

    prisma.outlet.findUnique.mockResolvedValueOnce({
      id: 'outlet-a1',
      businessId: 'biz-a',
    });
    prisma.userOutletAccess.findUnique.mockResolvedValueOnce({
      id: 'uoa-1',
      userId: 'cashier-a1',
      outletId: 'outlet-a1',
    });
    prisma.user.findUnique.mockResolvedValueOnce({
      id: 'cashier-a1',
      userRoles: [{ role: { hierarchyLevel: 50 } }],
    });

    const removed = await service.removeUserFromOutlet('outlet-a1', 'cashier-a1', owner, {});
    expect(removed).toEqual({
      removed: true,
      outletId: 'outlet-a1',
      userId: 'cashier-a1',
    });
  });
});
