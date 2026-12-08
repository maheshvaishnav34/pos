import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { OrderStatus, Prisma, RoleScope, UserStatus } from '../../../generated/prisma/client.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { MenuPerformanceService } from '../menu/menu-performance.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const ITEM_ID = '33333333-3333-4333-8333-333333333333';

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
    permissions: ['reports.sales'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

describe('MenuPerformanceService', () => {
  it('computes theoretical food cost percentage using Decimal recipe costs', async () => {
    const prisma = {
      order: {
        findMany: vi.fn().mockResolvedValue([
          {
            status: OrderStatus.COMPLETED,
            items: [
              {
                menuItemId: ITEM_ID,
                name: 'Paneer Tikka',
                quantity: 2,
                lineTotal: new Prisma.Decimal('500.00'),
              },
            ],
          },
        ]),
      },
      recipeIngredient: {
        findMany: vi.fn().mockResolvedValue([
          {
            menuItemId: ITEM_ID,
            quantity: new Prisma.Decimal('0.25'),
            yieldPercent: new Prisma.Decimal('100.00'),
            wastagePercent: new Prisma.Decimal('0.00'),
            ingredient: { standardCost: new Prisma.Decimal('300.00') },
          },
        ]),
      },
    };

    const service = new MenuPerformanceService(
      prisma as unknown as PrismaService,
      {
        assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
      } as unknown as TenantAuthorizationService,
    );

    const res = await service.getFoodCost(OUTLET_ID, '2026-11-01', '2026-11-30', makeActor());

    // 2 portions * (0.25 * 300 = 75) = 150.00 food cost on 500.00 revenue => 30.00%
    expect(res.totalRevenue).toBe('500.00');
    expect(res.totalFoodCost).toBe('150.00');
    expect(res.overallFoodCostPercent).toBe('30.00');
  });
});
