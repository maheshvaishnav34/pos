import { ForbiddenException, HttpException, HttpStatus } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import {
  assertOutletSubscriptionLimit,
  assertUserSubscriptionLimit,
} from '../../../common/utils/subscription-limit.util.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { Prisma, SubscriptionStatus, UserStatus } from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { TenantsService } from '../tenants/tenants.service.js';

const superAdmin: AuthenticatedUser = {
  id: 'sa-1',
  name: 'Super Admin',
  email: 'sa@test.com',
  username: 'sa',
  phone: null,
  status: UserStatus.ACTIVE,
  isSuperAdmin: true,
  highestHierarchyLevel: 1,
  businesses: [],
  outlets: [],
  roles: [],
  permissions: ['platform.admin', 'platform.subscriptions'],
};

const nonSuperAdmin: AuthenticatedUser = {
  ...superAdmin,
  id: 'owner-1',
  isSuperAdmin: false,
  highestHierarchyLevel: 10,
};

describe('PlatformModule & Subscription Limit Guard', () => {
  let tenantsService: TenantsService;
  let subscriptionsService: SubscriptionsService;
  let prisma: {
    business: { findUnique: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
    outlet: { count: ReturnType<typeof vi.fn> };
    businessUser: { count: ReturnType<typeof vi.fn> };
    subscriptionPlan: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
    businessSubscription: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    prisma = {
      business: { findUnique: vi.fn(), update: vi.fn() },
      outlet: { count: vi.fn() },
      businessUser: { count: vi.fn() },
      subscriptionPlan: { findUnique: vi.fn(), create: vi.fn() },
      businessSubscription: { findUnique: vi.fn(), create: vi.fn() },
    };
    const auditService = { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;

    tenantsService = new TenantsService(prisma as unknown as PrismaService, auditService);
    subscriptionsService = new SubscriptionsService(
      prisma as unknown as PrismaService,
      auditService,
    );
  });

  it('rejects non-SUPER_ADMIN access on platform tenant and subscription endpoints', async () => {
    await expect(tenantsService.listBusinesses({}, nonSuperAdmin)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(subscriptionsService.listPlans({}, nonSuperAdmin)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('creates a SubscriptionPlan with Decimal pricing for SUPER_ADMIN', async () => {
    const now = new Date('2026-11-30T00:00:00.000Z');
    prisma.subscriptionPlan.findUnique.mockResolvedValue(null);
    prisma.subscriptionPlan.create.mockResolvedValue({
      id: 'plan-1',
      name: 'Starter',
      code: 'STARTER',
      description: 'Single outlet plan',
      maxOutlets: 1,
      maxUsers: 5,
      features: { pos: true },
      monthlyPrice: new Prisma.Decimal('999.00'),
      annualPrice: new Prisma.Decimal('9990.00'),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const created = await subscriptionsService.createPlan(
      {
        name: 'Starter',
        code: 'starter',
        maxOutlets: 1,
        maxUsers: 5,
        features: { pos: true },
        monthlyPrice: '999.00',
        annualPrice: '9990.00',
      },
      superAdmin,
      {},
    );
    expect(created.code).toBe('STARTER');
    expect(created.monthlyPrice).toBe('999.00');
  });

  it('throws HTTP 402 Payment Required when maxOutlets or maxUsers subscription limit is exceeded', async () => {
    prisma.businessSubscription.findUnique.mockResolvedValue({
      id: 'sub-1',
      businessId: 'biz-1',
      status: SubscriptionStatus.ACTIVE,
      plan: { code: 'STARTER', maxOutlets: 1, maxUsers: 2 },
    });
    prisma.outlet.count.mockResolvedValue(1);
    prisma.businessUser.count.mockResolvedValue(2);

    await expect(
      assertOutletSubscriptionLimit(prisma as unknown as PrismaService, 'biz-1'),
    ).rejects.toMatchObject({ status: HttpStatus.PAYMENT_REQUIRED });

    await expect(
      assertUserSubscriptionLimit(prisma as unknown as PrismaService, ['biz-1']),
    ).rejects.toBeInstanceOf(HttpException);
  });
});
