import type { PrismaService } from '../../../database/prisma.service.js';
import { Prisma, StockAlertType } from '../../../generated/prisma/client.js';
import { StockAlertCheckJob } from '../../../jobs/stock-alert-check.job.js';

describe('StockAlertCheckJob', () => {
  it('creates LOW_STOCK and OUT_OF_STOCK alerts for balances at or below reorderLevel', async () => {
    const prisma = {
      stockBalance: {
        findMany: vi.fn().mockResolvedValue([
          {
            outletId: 'outlet-1',
            ingredientId: 'ing-1',
            currentQty: new Prisma.Decimal('3.0000'),
            ingredient: { id: 'ing-1', reorderLevel: new Prisma.Decimal('5.0000'), isActive: true },
          },
          {
            outletId: 'outlet-1',
            ingredientId: 'ing-2',
            currentQty: new Prisma.Decimal('0.0000'),
            ingredient: { id: 'ing-2', reorderLevel: new Prisma.Decimal('2.0000'), isActive: true },
          },
          {
            outletId: 'outlet-1',
            ingredientId: 'ing-3',
            currentQty: new Prisma.Decimal('10.0000'),
            ingredient: { id: 'ing-3', reorderLevel: new Prisma.Decimal('5.0000'), isActive: true },
          },
        ]),
      },
      stockAlert: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'alert-1' }),
      },
    };

    const job = new StockAlertCheckJob(prisma as unknown as PrismaService);
    const createdCount = await job.checkLowStockBalances();

    expect(createdCount).toBe(2);
    expect(prisma.stockAlert.create).toHaveBeenCalledTimes(2);
    const firstArg = prisma.stockAlert.create.mock.calls[0][0] as {
      data: { alertType: StockAlertType; ingredientId: string };
    };
    const secondArg = prisma.stockAlert.create.mock.calls[1][0] as {
      data: { alertType: StockAlertType; ingredientId: string };
    };
    expect(firstArg.data.alertType).toBe(StockAlertType.LOW_STOCK);
    expect(secondArg.data.alertType).toBe(StockAlertType.OUT_OF_STOCK);
  });
});
