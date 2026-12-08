import type { PrismaService } from '../../../database/prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import { TierEvaluationService } from '../loyalty/tier-evaluation.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const CUST_ID = '22222222-2222-4222-8222-222222222222';

describe('TierEvaluationService', () => {
  it('promotes customer to highest qualifying tier based on Decimal minimumPoints', async () => {
    const db = {
      loyaltyTier: {
        findMany: vi.fn().mockResolvedValue([
          {
            name: 'PLATINUM',
            minimumPoints: new Prisma.Decimal('1000.00'),
            multiplier: new Prisma.Decimal('2.00'),
            isDefault: false,
          },
          {
            name: 'GOLD',
            minimumPoints: new Prisma.Decimal('500.00'),
            multiplier: new Prisma.Decimal('1.50'),
            isDefault: false,
          },
          {
            name: 'SILVER',
            minimumPoints: new Prisma.Decimal('0.00'),
            multiplier: new Prisma.Decimal('1.00'),
            isDefault: true,
          },
        ]),
      },
      customer: {
        update: vi.fn().mockResolvedValue({}),
      },
    };

    const service = new TierEvaluationService();
    const res = await service.evaluateAndUpdateTier(
      db as unknown as PrismaService,
      BIZ_ID,
      CUST_ID,
      new Prisma.Decimal('625.50'),
      'SILVER',
    );

    expect(res?.name).toBe('GOLD');
    expect(res?.multiplier.toFixed(2)).toBe('1.50');
    expect(db.customer.update).toHaveBeenCalledWith({
      where: { id: CUST_ID },
      data: { loyaltyTier: 'GOLD' },
    });
  });

  it('does not update customer if tier has not changed', async () => {
    const db = {
      loyaltyTier: {
        findMany: vi.fn().mockResolvedValue([
          {
            name: 'SILVER',
            minimumPoints: new Prisma.Decimal('0.00'),
            multiplier: new Prisma.Decimal('1.00'),
            isDefault: true,
          },
        ]),
      },
      customer: {
        update: vi.fn(),
      },
    };

    const service = new TierEvaluationService();
    const res = await service.evaluateAndUpdateTier(
      db as unknown as PrismaService,
      BIZ_ID,
      CUST_ID,
      new Prisma.Decimal('50.00'),
      'SILVER',
    );

    expect(res?.name).toBe('SILVER');
    expect(db.customer.update).not.toHaveBeenCalled();
  });
});
