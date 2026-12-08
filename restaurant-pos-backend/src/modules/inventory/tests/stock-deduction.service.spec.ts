import type { PrismaService } from '../../../database/prisma.service.js';
import { Prisma, StockMovementType } from '../../../generated/prisma/client.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { StockDeductionService } from '../stock/stock-deduction.service.js';
import { StockService } from '../stock/stock.service.js';

const ORDER_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const MENU_ITEM_ID = '33333333-3333-4333-8333-333333333333';
const ING_ID = '44444444-4444-4444-8444-444444444444';

function buildService() {
  const tx = {
    stockBalance: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    stockLedger: {
      create: vi.fn().mockResolvedValue({ id: 'ledger-1' }),
    },
    ingredient: {
      findUnique: vi.fn(),
    },
    stockAlert: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'alert-1' }),
    },
  };

  const prisma = {
    order: {
      findUnique: vi.fn(),
    },
    recipeIngredient: {
      findMany: vi.fn(),
    },
    $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
  };

  const stockService = new StockService(
    prisma as unknown as PrismaService,
    {} as unknown as TenantAuthorizationService,
  );

  const service = new StockDeductionService(prisma as unknown as PrismaService, stockService);

  return { service, prisma, tx };
}

describe('StockDeductionService', () => {
  it('deducts recipe ingredients on order completion and triggers LOW_STOCK alert', async () => {
    const { service, prisma, tx } = buildService();
    prisma.order.findUnique.mockResolvedValue({
      outletId: OUTLET_ID,
      items: [{ menuItemId: MENU_ITEM_ID, quantity: 2 }],
    });
    prisma.recipeIngredient.findMany.mockResolvedValue([
      {
        menuItemId: MENU_ITEM_ID,
        ingredientId: ING_ID,
        quantity: new Prisma.Decimal('0.5'),
        yieldPercent: new Prisma.Decimal('100'),
        wastagePercent: new Prisma.Decimal('0'),
      },
    ]);

    tx.stockBalance.findUnique.mockResolvedValue({
      outletId: OUTLET_ID,
      ingredientId: ING_ID,
      currentQty: new Prisma.Decimal('3.0'),
      avgCost: new Prisma.Decimal('100.0'),
    });
    tx.stockBalance.update.mockResolvedValue({
      outletId: OUTLET_ID,
      ingredientId: ING_ID,
      currentQty: new Prisma.Decimal('2.0'),
      avgCost: new Prisma.Decimal('100.0'),
    });
    tx.ingredient.findUnique.mockResolvedValue({
      reorderLevel: new Prisma.Decimal('2.5'),
    });

    await service.deductForOrder(ORDER_ID);

    const ledgerCall = tx.stockLedger.create.mock.calls[0][0] as {
      data: {
        outletId: string;
        ingredientId: string;
        movementType: StockMovementType;
        qty: Prisma.Decimal;
        referenceType: string;
        referenceId: string;
      };
    };
    expect(ledgerCall.data.outletId).toBe(OUTLET_ID);
    expect(ledgerCall.data.ingredientId).toBe(ING_ID);
    expect(ledgerCall.data.movementType).toBe(StockMovementType.SALE_DEDUCTION);
    expect(ledgerCall.data.qty.toString()).toBe('-1');
    expect(ledgerCall.data.referenceType).toBe('ORDER');
    expect(ledgerCall.data.referenceId).toBe(ORDER_ID);

    const alertCall = tx.stockAlert.create.mock.calls[0][0] as {
      data: {
        outletId: string;
        ingredientId: string;
        alertType: string;
        currentQty: Prisma.Decimal;
      };
    };
    expect(alertCall.data.outletId).toBe(OUTLET_ID);
    expect(alertCall.data.ingredientId).toBe(ING_ID);
    expect(alertCall.data.alertType).toBe('LOW_STOCK');
    expect(alertCall.data.currentQty.toString()).toBe('2');
  });

  it('skips gracefully when order is not found', async () => {
    const { service, prisma, tx } = buildService();
    prisma.order.findUnique.mockResolvedValue(null);

    await service.deductForOrder(ORDER_ID);

    expect(tx.stockLedger.create).not.toHaveBeenCalled();
  });
});
