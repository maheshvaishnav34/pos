import { NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { IngredientUnit, Prisma, RoleScope, UserStatus } from '../../../generated/prisma/client.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { RecipesService } from '../recipes/recipes.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const MENU_ITEM_ID = '22222222-2222-4222-8222-222222222222';
const ING_1_ID = '33333333-3333-4333-8333-333333333333';
const ING_2_ID = '44444444-4444-4444-8444-444444444444';

function makeActor(): AuthenticatedUser {
  return {
    id: 'user-1',
    name: 'Head Chef',
    email: 'chef@test.com',
    username: 'chef1',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 40,
    roles: [
      {
        id: 'role-chef',
        code: 'HEAD_CHEF',
        name: 'Head Chef',
        scope: RoleScope.OUTLET,
        hierarchyLevel: 40,
        businessId: BIZ_ID,
        outletId: null,
      },
    ],
    permissions: ['recipes.view', 'recipes.manage'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [],
  };
}

function buildService() {
  const tx = {
    recipeIngredient: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
      findMany: vi.fn().mockResolvedValue([]),
    },
  };

  const prisma = {
    menuItem: {
      findFirst: vi.fn().mockResolvedValue({ id: MENU_ITEM_ID }),
    },
    recipeIngredient: {
      findMany: vi.fn(),
    },
    $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
  };

  const tenantAuth = {
    assertCanAccessBusiness: vi.fn().mockResolvedValue(undefined),
  };

  const service = new RecipesService(
    prisma as unknown as PrismaService,
    tenantAuth as unknown as TenantAuthorizationService,
  );

  return { service, prisma, tx };
}

describe('RecipesService', () => {
  it('calculates recipe cost using Decimal with yieldPercent and wastagePercent', async () => {
    const { service, prisma } = buildService();
    prisma.recipeIngredient.findMany.mockResolvedValue([
      {
        ingredientId: ING_1_ID,
        quantity: new Prisma.Decimal('0.2000'),
        unit: IngredientUnit.KG,
        yieldPercent: new Prisma.Decimal('100.00'),
        wastagePercent: new Prisma.Decimal('10.00'),
        ingredient: {
          name: 'Paneer',
          unit: IngredientUnit.KG,
          standardCost: new Prisma.Decimal('300.0000'),
        },
      },
      {
        ingredientId: ING_2_ID,
        quantity: new Prisma.Decimal('0.5000'),
        unit: IngredientUnit.KG,
        yieldPercent: new Prisma.Decimal('80.00'),
        wastagePercent: new Prisma.Decimal('0.00'),
        ingredient: {
          name: 'Tomato',
          unit: IngredientUnit.KG,
          standardCost: new Prisma.Decimal('40.0000'),
        },
      },
    ]);

    const cost = await service.getRecipeCost(BIZ_ID, MENU_ITEM_ID, makeActor());

    // Line 1: 0.2 * 1.0 * 1.1 = 0.22 * 300 = 66
    // Line 2: 0.5 * 0.8 * 1.0 = 0.40 * 40 = 16
    // Total = 82
    expect(cost.totalCost.toFixed(2)).toBe('82.00');
    expect(cost.lines).toHaveLength(2);
    expect(cost.lines[0].lineCost.toFixed(2)).toBe('66.00');
    expect(cost.lines[1].lineCost.toFixed(2)).toBe('16.00');
  });

  it('throws NotFoundException when menu item is not in business', async () => {
    const { service, prisma } = buildService();
    prisma.menuItem.findFirst.mockResolvedValue(null);

    await expect(service.getRecipe(BIZ_ID, MENU_ITEM_ID, makeActor())).rejects.toThrow(
      NotFoundException,
    );
  });

  it('replaces recipe ingredients atomically in a transaction', async () => {
    const { service, tx } = buildService();
    tx.recipeIngredient.findMany.mockResolvedValue([
      {
        id: 'ri-1',
        menuItemId: MENU_ITEM_ID,
        ingredientId: ING_1_ID,
        quantity: new Prisma.Decimal('0.25'),
      },
    ]);

    const result = await service.setRecipe(
      BIZ_ID,
      MENU_ITEM_ID,
      {
        ingredients: [
          {
            ingredientId: ING_1_ID,
            quantity: 0.25,
            unit: IngredientUnit.KG,
            yieldPercent: 100,
            wastagePercent: 5,
          },
        ],
      },
      makeActor(),
    );

    expect(tx.recipeIngredient.deleteMany).toHaveBeenCalledWith({
      where: { menuItemId: MENU_ITEM_ID },
    });
    expect(tx.recipeIngredient.createMany).toHaveBeenCalledTimes(1);
    expect(result).toHaveLength(1);
  });
});
