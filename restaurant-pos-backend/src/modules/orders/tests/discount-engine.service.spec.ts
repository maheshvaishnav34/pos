import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { DiscountType, Prisma, RoleScope, UserStatus } from '../../../generated/prisma/client.js';
import { SYSTEM_ROLE_CODES } from '../../roles/constants/rbac-catalog.js';
import { DiscountEngineService } from '../pricing/discount-engine.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const MANAGER_ID = '33333333-3333-4333-8333-333333333333';

function makeActor(roleCode: string, userId = 'user-1'): AuthenticatedUser {
  return {
    id: userId,
    name: 'Staff Member',
    email: 'staff@test.com',
    username: 'staff1',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: roleCode === SYSTEM_ROLE_CODES.MANAGER ? 30 : 50,
    roles: [
      {
        id: 'role-1',
        code: roleCode,
        name: roleCode,
        scope: RoleScope.OUTLET,
        hierarchyLevel: roleCode === SYSTEM_ROLE_CODES.MANAGER ? 30 : 50,
        businessId: BIZ_ID,
        outletId: OUTLET_ID,
      },
    ],
    permissions: ['orders.apply_discount'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

describe('DiscountEngineService', () => {
  const cashier = makeActor(SYSTEM_ROLE_CODES.CASHIER, 'cashier-1');
  const manager = makeActor(SYSTEM_ROLE_CODES.MANAGER, MANAGER_ID);

  function createService(userFindUnique = vi.fn()) {
    const prisma = { user: { findUnique: userFindUnique } } as unknown as PrismaService;
    return { service: new DiscountEngineService(prisma), userFindUnique };
  }

  it('computes percentage and flat discounts within cashier limit', async () => {
    const { service } = createService();

    const pct = await service.evaluateDiscount({
      businessId: BIZ_ID,
      outletId: OUTLET_ID,
      subtotal: new Prisma.Decimal('500.00'),
      existingTotalDiscount: new Prisma.Decimal('0.00'),
      items: [
        {
          id: 'item-1',
          lineTotal: new Prisma.Decimal('500.00'),
          discountAmount: new Prisma.Decimal('0.00'),
          isCancelled: false,
        },
      ],
      dto: {
        discountType: DiscountType.PERCENTAGE,
        value: '10.00',
        label: 'Weekday 10%',
      },
      actor: cashier,
      cashierDiscountLimitPercent: new Prisma.Decimal('10.00'),
    });

    expect(pct.discountAmount.toFixed(2)).toBe('50.00');
    expect(pct.percentage?.toFixed(2)).toBe('10.00');

    const flat = await service.evaluateDiscount({
      businessId: BIZ_ID,
      outletId: OUTLET_ID,
      subtotal: new Prisma.Decimal('500.00'),
      existingTotalDiscount: new Prisma.Decimal('0.00'),
      items: [
        {
          id: 'item-1',
          lineTotal: new Prisma.Decimal('500.00'),
          discountAmount: new Prisma.Decimal('0.00'),
          isCancelled: false,
        },
      ],
      dto: {
        discountType: DiscountType.FLAT_AMOUNT,
        value: '40.00',
        label: 'Flat 40 Off',
      },
      actor: cashier,
      cashierDiscountLimitPercent: new Prisma.Decimal('10.00'),
    });

    expect(flat.discountAmount.toFixed(2)).toBe('40.00');
    expect(flat.percentage).toBeNull();
  });

  it('throws 403 when cashier exceeds role limit without manager override', async () => {
    const { service } = createService();

    await expect(
      service.evaluateDiscount({
        businessId: BIZ_ID,
        outletId: OUTLET_ID,
        subtotal: new Prisma.Decimal('500.00'),
        existingTotalDiscount: new Prisma.Decimal('0.00'),
        items: [
          {
            id: 'item-1',
            lineTotal: new Prisma.Decimal('500.00'),
            discountAmount: new Prisma.Decimal('0.00'),
            isCancelled: false,
          },
        ],
        dto: {
          discountType: DiscountType.PERCENTAGE,
          value: '20.00',
          label: 'VIP 20%',
        },
        actor: cashier,
        cashierDiscountLimitPercent: new Prisma.Decimal('10.00'),
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows cashier discount above limit when verified manager approves, and blocks flat > subtotal', async () => {
    const userFindUnique = vi.fn().mockResolvedValue({
      id: MANAGER_ID,
      status: UserStatus.ACTIVE,
      businessUsers: [{ isOwner: false }],
      outletAccesses: [{ id: 'oa-1' }],
      userRoles: [{ role: { code: SYSTEM_ROLE_CODES.MANAGER, isActive: true } }],
    });
    const { service } = createService(userFindUnique);

    const approved = await service.evaluateDiscount({
      businessId: BIZ_ID,
      outletId: OUTLET_ID,
      subtotal: new Prisma.Decimal('500.00'),
      existingTotalDiscount: new Prisma.Decimal('0.00'),
      items: [
        {
          id: 'item-1',
          lineTotal: new Prisma.Decimal('500.00'),
          discountAmount: new Prisma.Decimal('0.00'),
          isCancelled: false,
        },
      ],
      dto: {
        discountType: DiscountType.PERCENTAGE,
        value: '25.00',
        label: 'Manager VIP Comp',
        approvedById: MANAGER_ID,
        approvalReason: 'Loyalty guest compensation',
      },
      actor: cashier,
      cashierDiscountLimitPercent: new Prisma.Decimal('10.00'),
    });

    expect(approved.discountAmount.toFixed(2)).toBe('125.00');
    expect(approved.approvedById).toBe(MANAGER_ID);

    await expect(
      service.evaluateDiscount({
        businessId: BIZ_ID,
        outletId: OUTLET_ID,
        subtotal: new Prisma.Decimal('100.00'),
        existingTotalDiscount: new Prisma.Decimal('0.00'),
        items: [
          {
            id: 'item-1',
            lineTotal: new Prisma.Decimal('100.00'),
            discountAmount: new Prisma.Decimal('0.00'),
            isCancelled: false,
          },
        ],
        dto: {
          discountType: DiscountType.FLAT_AMOUNT,
          value: '150.00',
          label: 'Excessive Flat Discount',
        },
        actor: manager,
        cashierDiscountLimitPercent: new Prisma.Decimal('10.00'),
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
