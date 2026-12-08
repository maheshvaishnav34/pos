import type { PrismaService } from '../../../database/prisma.service.js';
import { CouponType, Prisma } from '../../../generated/prisma/client.js';
import { CouponValidationService } from '../coupons/coupon-validation.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const CUST_ID = '22222222-2222-4222-8222-222222222222';

function makeCoupon(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'cpn-1',
    businessId: BIZ_ID,
    code: 'WELCOME20',
    name: 'Welcome 20%',
    couponType: CouponType.PERCENTAGE,
    discountValue: new Prisma.Decimal('20.00'),
    minimumOrderAmount: new Prisma.Decimal('200.00'),
    maximumDiscountAmount: new Prisma.Decimal('150.00'),
    applicableItemIds: [] as string[],
    usageLimit: 100,
    perCustomerLimit: 1,
    usageCount: 5,
    isActive: true,
    validFrom: new Date('2026-01-01T00:00:00.000Z'),
    validTo: new Date('2027-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('CouponValidationService', () => {
  it('computes percentage discount capped by maximumDiscountAmount', async () => {
    const prisma = {
      coupon: { findFirst: vi.fn().mockResolvedValue(makeCoupon()) },
      couponUsage: { count: vi.fn().mockResolvedValue(0) },
    };

    const service = new CouponValidationService(prisma as unknown as PrismaService);
    const result = await service.validate({
      businessId: BIZ_ID,
      code: 'welcome20',
      orderAmount: new Prisma.Decimal('1000.00'),
      customerId: CUST_ID,
      now: new Date('2026-06-01T00:00:00.000Z'),
    });

    // 20% of 1000 = 200, capped at maxDiscountAmount = 150.00
    expect(result.valid).toBe(true);
    expect(result.discountAmount).toBe('150.00');
  });

  it('rejects coupon when orderAmount is below minimumOrderAmount', async () => {
    const prisma = {
      coupon: { findFirst: vi.fn().mockResolvedValue(makeCoupon()) },
      couponUsage: { count: vi.fn().mockResolvedValue(0) },
    };

    const service = new CouponValidationService(prisma as unknown as PrismaService);
    const result = await service.validate({
      businessId: BIZ_ID,
      code: 'WELCOME20',
      orderAmount: new Prisma.Decimal('150.00'),
      now: new Date('2026-06-01T00:00:00.000Z'),
    });

    expect(result.valid).toBe(false);
    expect(result.reason).toContain('Minimum order amount');
  });

  it('rejects coupon when per-customer usage limit is exhausted', async () => {
    const prisma = {
      coupon: { findFirst: vi.fn().mockResolvedValue(makeCoupon()) },
      couponUsage: { count: vi.fn().mockResolvedValue(1) },
    };

    const service = new CouponValidationService(prisma as unknown as PrismaService);
    const result = await service.validate({
      businessId: BIZ_ID,
      code: 'WELCOME20',
      orderAmount: new Prisma.Decimal('500.00'),
      customerId: CUST_ID,
      now: new Date('2026-06-01T00:00:00.000Z'),
    });

    expect(result.valid).toBe(false);
    expect(result.reason).toContain('Per-customer');
  });

  it('rejects expired coupon outside valid date window', async () => {
    const prisma = {
      coupon: { findFirst: vi.fn().mockResolvedValue(makeCoupon()) },
      couponUsage: { count: vi.fn().mockResolvedValue(0) },
    };

    const service = new CouponValidationService(prisma as unknown as PrismaService);
    const result = await service.validate({
      businessId: BIZ_ID,
      code: 'WELCOME20',
      orderAmount: new Prisma.Decimal('500.00'),
      now: new Date('2028-01-01T00:00:00.000Z'),
    });

    expect(result.valid).toBe(false);
    expect(result.reason).toContain('date window');
  });
});
