import { BadRequestException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  CustomerStatus,
  LoyaltyTxType,
  OrderStatus,
  Prisma,
  RoleScope,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { LoyaltyService } from '../loyalty/loyalty.service.js';
import { TierEvaluationService } from '../loyalty/tier-evaluation.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const CUST_ID = '33333333-3333-4333-8333-333333333333';
const ORDER_ID = '44444444-4444-4444-8444-444444444444';
const META = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-1' };

function makeActor(): AuthenticatedUser {
  return {
    id: 'mgr-1',
    name: 'Manager',
    email: 'mgr@test.com',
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
        businessId: BIZ_ID,
        outletId: OUTLET_ID,
      },
    ],
    permissions: ['loyalty.view', 'loyalty.manage'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

function buildService() {
  const tx = {
    customer: {
      findUnique: vi.fn(),
      update: vi.fn().mockResolvedValue({}),
    },
    loyaltyTier: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
    },
    loyaltyTransaction: {
      create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: 'ltx-1',
          createdAt: new Date(),
          ...data,
        }),
      ),
    },
  };

  const prisma = {
    customer: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    outlet: {
      findUnique: vi.fn().mockResolvedValue({ id: OUTLET_ID, businessId: BIZ_ID }),
    },
    order: {
      findUnique: vi.fn(),
    },
    loyaltyTransaction: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
  };

  const tenantAuth = {
    assertCanAccessBusiness: vi.fn(),
    assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
  };

  const auditService = {
    log: vi.fn().mockResolvedValue(undefined),
  };

  const service = new LoyaltyService(
    prisma as unknown as PrismaService,
    tenantAuth as unknown as TenantAuthorizationService,
    new TierEvaluationService(),
    auditService as unknown as AuditService,
  );

  return { service, prisma, tx };
}

describe('LoyaltyService', () => {
  it('redeems points with negative REDEEM transaction using Decimal precision', async () => {
    const { service, prisma, tx } = buildService();
    const customerRecord = {
      id: CUST_ID,
      businessId: BIZ_ID,
      status: CustomerStatus.ACTIVE,
      loyaltyPoints: new Prisma.Decimal('120.50'),
      loyaltyTier: null,
    };
    prisma.customer.findUnique.mockResolvedValue(customerRecord);
    tx.customer.findUnique.mockResolvedValue(customerRecord);

    const res = await service.redeemPoints(
      CUST_ID,
      { outletId: OUTLET_ID, points: '45.25', notes: 'Checkout redeem' },
      makeActor(),
      META,
    );

    expect(res.transaction.txType).toBe(LoyaltyTxType.REDEEM);
    expect(res.transaction.points).toBe('-45.25');
    expect(res.loyaltyPoints).toBe('75.25');
  });

  it('rejects redemption exceeding available loyalty points balance', async () => {
    const { service, prisma, tx } = buildService();
    const customerRecord = {
      id: CUST_ID,
      businessId: BIZ_ID,
      status: CustomerStatus.ACTIVE,
      loyaltyPoints: new Prisma.Decimal('20.00'),
      loyaltyTier: null,
    };
    prisma.customer.findUnique.mockResolvedValue(customerRecord);
    tx.customer.findUnique.mockResolvedValue(customerRecord);

    await expect(
      service.redeemPoints(CUST_ID, { outletId: OUTLET_ID, points: '25.00' }, makeActor(), META),
    ).rejects.toThrow(BadRequestException);
  });

  it('awards tier-multiplied points and updates visits on completed order', async () => {
    const { service, prisma, tx } = buildService();
    prisma.order.findUnique.mockResolvedValue({
      id: ORDER_ID,
      businessId: BIZ_ID,
      outletId: OUTLET_ID,
      customerId: CUST_ID,
      guestPhone: null,
      status: OrderStatus.COMPLETED,
      totalAmount: new Prisma.Decimal('500.00'),
      outlet: { settings: { preferences: null } },
    });
    tx.customer.findUnique.mockResolvedValue({
      id: CUST_ID,
      businessId: BIZ_ID,
      status: CustomerStatus.ACTIVE,
      loyaltyPoints: new Prisma.Decimal('10.00'),
      loyaltyTier: 'GOLD',
      totalVisits: 1,
      totalSpend: new Prisma.Decimal('100.00'),
      firstVisitAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    tx.loyaltyTier.findFirst.mockResolvedValue({ multiplier: new Prisma.Decimal('1.50') });

    await service.earnPointsForCompletedOrder(ORDER_ID);

    // 500.00 * 0.10 (default rate) * 1.50 (GOLD) = 75.00 earned -> new balance 85.00
    const createdTx = tx.loyaltyTransaction.create.mock.calls[0][0] as {
      data: { points: Prisma.Decimal; txType: LoyaltyTxType; orderId: string };
    };
    expect(createdTx.data.txType).toBe(LoyaltyTxType.EARN);
    expect(createdTx.data.points.toFixed(2)).toBe('75.00');
    expect(createdTx.data.orderId).toBe(ORDER_ID);

    const custUpdate = tx.customer.update.mock.calls[0][0] as {
      data: { loyaltyPoints: Prisma.Decimal; totalSpend: Prisma.Decimal };
    };
    expect(custUpdate.data.loyaltyPoints.toFixed(2)).toBe('85.00');
    expect(custUpdate.data.totalSpend.toFixed(2)).toBe('600.00');
  });
});
