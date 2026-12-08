import { ConflictException, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { IngredientUnit, Prisma, RoleScope, UserStatus } from '../../../generated/prisma/client.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { IngredientsService } from '../ingredients/ingredients.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const ING_ID = '22222222-2222-4222-8222-222222222222';

function makeActor(): AuthenticatedUser {
  return {
    id: 'user-1',
    name: 'Inventory Manager',
    email: 'inv@test.com',
    username: 'inv1',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 40,
    roles: [
      {
        id: 'role-inv',
        code: 'INVENTORY_MANAGER',
        name: 'Inventory Manager',
        scope: RoleScope.OUTLET,
        hierarchyLevel: 40,
        businessId: BIZ_ID,
        outletId: null,
      },
    ],
    permissions: ['inventory.view', 'inventory.manage'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [],
  };
}

function buildService() {
  const prisma = {
    ingredient: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };

  const tenantAuth = {
    assertCanAccessBusiness: vi.fn().mockResolvedValue(undefined),
  };

  const service = new IngredientsService(
    prisma as unknown as PrismaService,
    tenantAuth as unknown as TenantAuthorizationService,
  );

  return { service, prisma, tenantAuth };
}

describe('IngredientsService', () => {
  it('creates an ingredient with Decimal fields when code is unique', async () => {
    const { service, prisma } = buildService();
    prisma.ingredient.findFirst.mockResolvedValue(null);
    prisma.ingredient.create.mockResolvedValue({
      id: ING_ID,
      businessId: BIZ_ID,
      name: 'Paneer',
      code: 'ING-PAN',
      unit: IngredientUnit.KG,
      reorderLevel: new Prisma.Decimal('5'),
      reorderQty: new Prisma.Decimal('10'),
      standardCost: new Prisma.Decimal('320.5'),
      isActive: true,
    });

    const result = await service.create(
      BIZ_ID,
      {
        name: 'Paneer',
        code: 'ING-PAN',
        unit: IngredientUnit.KG,
        reorderLevel: 5,
        reorderQty: 10,
        standardCost: 320.5,
      },
      makeActor(),
    );

    expect(result.code).toBe('ING-PAN');
    const createArg = prisma.ingredient.create.mock.calls[0][0] as {
      data: {
        businessId: string;
        code: string;
        reorderLevel: Prisma.Decimal;
        standardCost: Prisma.Decimal;
      };
    };
    expect(createArg.data.businessId).toBe(BIZ_ID);
    expect(createArg.data.code).toBe('ING-PAN');
    expect(createArg.data.reorderLevel.toString()).toBe('5');
    expect(createArg.data.standardCost.toString()).toBe('320.5');
  });

  it('throws ConflictException when ingredient code already exists in business', async () => {
    const { service, prisma } = buildService();
    prisma.ingredient.findFirst.mockResolvedValue({ id: ING_ID });

    await expect(
      service.create(
        BIZ_ID,
        {
          name: 'Paneer',
          code: 'ING-PAN',
          unit: IngredientUnit.KG,
        },
        makeActor(),
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('throws NotFoundException when ingredient does not exist', async () => {
    const { service, prisma } = buildService();
    prisma.ingredient.findFirst.mockResolvedValue(null);

    await expect(service.findOne(BIZ_ID, ING_ID, makeActor())).rejects.toThrow(NotFoundException);
  });

  it('soft-deletes an ingredient by setting isActive to false', async () => {
    const { service, prisma } = buildService();
    prisma.ingredient.findFirst.mockResolvedValue({
      id: ING_ID,
      businessId: BIZ_ID,
      isActive: true,
    });
    prisma.ingredient.update.mockResolvedValue({ id: ING_ID, isActive: false });

    const result = await service.remove(BIZ_ID, ING_ID, makeActor());
    expect(result.isActive).toBe(false);
    expect(prisma.ingredient.update).toHaveBeenCalledWith({
      where: { id: ING_ID },
      data: { isActive: false },
    });
  });
});
