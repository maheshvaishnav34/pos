import { BadRequestException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  Prisma,
  RoleScope,
  StockMovementType,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { StockService } from '../stock/stock.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_1_ID = '22222222-2222-4222-8222-222222222222';
const OUTLET_2_ID = '33333333-3333-4333-8333-333333333333';
const ING_ID = '44444444-4444-4444-8444-444444444444';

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
        outletId: OUTLET_1_ID,
      },
    ],
    permissions: ['inventory.view', 'inventory.adjust', 'inventory.transfer'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [
      { outletId: OUTLET_1_ID, businessId: BIZ_ID, isActive: true },
      { outletId: OUTLET_2_ID, businessId: BIZ_ID, isActive: true },
    ],
  };
}

function buildService() {
  const tx = {
    stockLedger: {
      create: vi.fn().mockResolvedValue({ id: 'ledger-1' }),
    },
    stockBalance: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    ingredient: {
      findUnique: vi.fn(),
    },
    stockAlert: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
  };

  const prisma = {
    ingredient: {
      findFirst: vi.fn().mockResolvedValue({ id: ING_ID, businessId: BIZ_ID }),
    },
    stockBalance: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    stockLedger: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
    $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
  };

  const tenantAuth = {
    assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
  };

  const service = new StockService(
    prisma as unknown as PrismaService,
    tenantAuth as unknown as TenantAuthorizationService,
  );

  return { service, prisma, tx };
}

describe('StockService', () => {
  it('rejects non-manual movement types in adjustStock', async () => {
    const { service } = buildService();

    await expect(
      service.adjustStock(
        OUTLET_1_ID,
        {
          ingredientId: ING_ID,
          movementType: StockMovementType.SALE_DEDUCTION,
          qty: 2,
        },
        makeActor(),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('writes negative ledger qty for WASTAGE and updates balance', async () => {
    const { service, tx } = buildService();
    tx.stockBalance.findUnique.mockResolvedValue({
      outletId: OUTLET_1_ID,
      ingredientId: ING_ID,
      currentQty: new Prisma.Decimal('10'),
      avgCost: new Prisma.Decimal('100'),
    });
    tx.stockBalance.update.mockResolvedValue({
      outletId: OUTLET_1_ID,
      ingredientId: ING_ID,
      currentQty: new Prisma.Decimal('8'),
      avgCost: new Prisma.Decimal('100'),
    });

    const result = await service.adjustStock(
      OUTLET_1_ID,
      {
        ingredientId: ING_ID,
        movementType: StockMovementType.WASTAGE,
        qty: 2,
        unitCost: 100,
      },
      makeActor(),
    );

    const wastageCall = tx.stockLedger.create.mock.calls[0][0] as {
      data: { movementType: StockMovementType; qty: Prisma.Decimal };
    };
    expect(wastageCall.data.movementType).toBe(StockMovementType.WASTAGE);
    expect(wastageCall.data.qty.toString()).toBe('-2');
    expect(result.currentQty.toString()).toBe('8');
  });

  it('creates atomic TRANSFER_OUT and TRANSFER_IN entries for inter-outlet transfer', async () => {
    const { service, prisma, tx } = buildService();
    prisma.stockBalance.findUnique.mockResolvedValue({
      outletId: OUTLET_1_ID,
      ingredientId: ING_ID,
      currentQty: new Prisma.Decimal('15'),
      avgCost: new Prisma.Decimal('200'),
    });
    tx.stockBalance.findUnique
      .mockResolvedValueOnce({
        outletId: OUTLET_1_ID,
        ingredientId: ING_ID,
        currentQty: new Prisma.Decimal('15'),
        avgCost: new Prisma.Decimal('200'),
      })
      .mockResolvedValueOnce(null);
    tx.stockBalance.update.mockResolvedValue({
      outletId: OUTLET_1_ID,
      ingredientId: ING_ID,
      currentQty: new Prisma.Decimal('10'),
      avgCost: new Prisma.Decimal('200'),
    });
    tx.stockBalance.create.mockResolvedValue({
      outletId: OUTLET_2_ID,
      ingredientId: ING_ID,
      currentQty: new Prisma.Decimal('5'),
      avgCost: new Prisma.Decimal('200'),
    });

    const result = await service.transferStock(
      OUTLET_1_ID,
      {
        ingredientId: ING_ID,
        destinationOutletId: OUTLET_2_ID,
        qty: 5,
      },
      makeActor(),
    );

    expect(tx.stockLedger.create).toHaveBeenCalledTimes(2);
    const outCall = tx.stockLedger.create.mock.calls[0][0] as {
      data: { outletId: string; movementType: StockMovementType; qty: Prisma.Decimal };
    };
    const inCall = tx.stockLedger.create.mock.calls[1][0] as {
      data: { outletId: string; movementType: StockMovementType; qty: Prisma.Decimal };
    };
    expect(outCall.data.outletId).toBe(OUTLET_1_ID);
    expect(outCall.data.movementType).toBe(StockMovementType.TRANSFER_OUT);
    expect(outCall.data.qty.toString()).toBe('-5');
    expect(inCall.data.outletId).toBe(OUTLET_2_ID);
    expect(inCall.data.movementType).toBe(StockMovementType.TRANSFER_IN);
    expect(inCall.data.qty.toString()).toBe('5');
    expect(result.destinationBalance.currentQty.toString()).toBe('5');
  });

  it('throws BadRequestException when source outlet has insufficient stock for transfer', async () => {
    const { service, prisma } = buildService();
    prisma.stockBalance.findUnique.mockResolvedValue({
      outletId: OUTLET_1_ID,
      ingredientId: ING_ID,
      currentQty: new Prisma.Decimal('2'),
      avgCost: new Prisma.Decimal('200'),
    });

    await expect(
      service.transferStock(
        OUTLET_1_ID,
        {
          ingredientId: ING_ID,
          destinationOutletId: OUTLET_2_ID,
          qty: 5,
        },
        makeActor(),
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
