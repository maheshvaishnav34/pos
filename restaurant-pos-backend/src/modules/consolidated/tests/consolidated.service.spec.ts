import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { Prisma, UserStatus } from '../../../generated/prisma/client.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { ConsolidatedCacheService } from '../cache/consolidated-cache.service.js';
import { ConsolidatedService } from '../consolidated.service.js';

const BIZ_A = '11111111-1111-4111-8111-111111111111';
const OUTLET_1 = '22222222-2222-4222-8222-222222222222';
const OUTLET_2 = '33333333-3333-4333-8333-333333333333';
const OTHER_OUTLET = '99999999-9999-4999-8999-999999999999';

const ownerActor: AuthenticatedUser = {
  id: 'owner-1',
  name: 'Owner',
  email: 'owner@test.com',
  username: 'owner',
  phone: null,
  status: UserStatus.ACTIVE,
  isSuperAdmin: false,
  highestHierarchyLevel: 10,
  businesses: [{ businessId: BIZ_A, isOwner: true, isActive: true }],
  outlets: [],
  roles: [],
  permissions: ['consolidated.view'],
};

describe('ConsolidatedService & ConsolidatedCacheService', () => {
  let service: ConsolidatedService;
  let cache: ConsolidatedCacheService;
  let prisma: {
    business: { findUnique: ReturnType<typeof vi.fn> };
    outlet: { findMany: ReturnType<typeof vi.fn> };
    order: { findMany: ReturnType<typeof vi.fn> };
  };

  beforeEach(() => {
    prisma = {
      business: { findUnique: vi.fn().mockResolvedValue({ id: BIZ_A }) },
      outlet: {
        findMany: vi.fn().mockResolvedValue([
          { id: OUTLET_1, name: 'Outlet 1', code: 'OUT-1' },
          { id: OUTLET_2, name: 'Outlet 2', code: 'OUT-2' },
        ]),
      },
      order: { findMany: vi.fn() },
    };

    cache = new ConsolidatedCacheService();
    const tenantAuth = {
      assertCanAccessBusiness: vi.fn(),
      hasBusinessWideAccess: vi.fn().mockReturnValue(true),
    } as unknown as TenantAuthorizationService;

    service = new ConsolidatedService(prisma as unknown as PrismaService, tenantAuth, cache);
  });

  it('builds deterministic cache key, aggregates multi-outlet sales, and serves 5m cached response', async () => {
    const key = cache.buildKey({
      endpoint: 'sales',
      businessId: BIZ_A,
      from: '2026-11-01',
      to: '2026-11-30',
      outletIds: [OUTLET_2, OUTLET_1],
    });
    expect(key).toBe(
      `restaurant-pos:consolidated:sales:biz:${BIZ_A}:out:${OUTLET_1},${OUTLET_2}:from:2026-11-01:to:2026-11-30`,
    );

    prisma.order.findMany.mockResolvedValue([
      {
        outletId: OUTLET_1,
        subtotal: new Prisma.Decimal('200.00'),
        discountAmount: new Prisma.Decimal('0.00'),
        taxAmount: new Prisma.Decimal('10.00'),
        serviceCharge: new Prisma.Decimal('0.00'),
        totalAmount: new Prisma.Decimal('210.00'),
      },
      {
        outletId: OUTLET_2,
        subtotal: new Prisma.Decimal('300.00'),
        discountAmount: new Prisma.Decimal('10.00'),
        taxAmount: new Prisma.Decimal('14.50'),
        serviceCharge: new Prisma.Decimal('0.00'),
        totalAmount: new Prisma.Decimal('304.50'),
      },
    ]);

    const first = await service.getSalesSummary(
      BIZ_A,
      { from: '2026-11-01', to: '2026-11-30' },
      ownerActor,
    );
    expect(first.cached).toBe(false);
    expect(first.totalOrders).toBe(2);
    expect(first.netSales).toBe('514.50');
    expect(first.byOutlet).toHaveLength(2);
    expect(prisma.order.findMany).toHaveBeenCalledTimes(1);

    const second = await service.getSalesSummary(
      BIZ_A,
      { from: '2026-11-01', to: '2026-11-30' },
      ownerActor,
    );
    expect(second.cached).toBe(true);
    expect(second.netSales).toBe('514.50');
    expect(prisma.order.findMany).toHaveBeenCalledTimes(1);
  });

  it('rejects cross-business outletIds and invalid date ranges', async () => {
    await expect(
      service.getSalesSummary(
        BIZ_A,
        { from: '2026-11-01', to: '2026-11-30', outletIds: [OTHER_OUTLET] },
        ownerActor,
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.getSalesSummary(BIZ_A, { from: '2026-11-30', to: '2026-11-01' }, ownerActor),
    ).rejects.toThrow(BadRequestException);
  });
});
