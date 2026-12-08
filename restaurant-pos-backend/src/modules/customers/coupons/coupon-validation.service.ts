import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import { CouponType, Prisma } from '../../../generated/prisma/client.js';
import { formatDecimalMoney } from '../../menu/pricing/decimal-money.util.js';
import type { CouponValidationResult } from '../interfaces/crm.interface.js';

const ZERO = new Prisma.Decimal('0.00');
const HUNDRED = new Prisma.Decimal('100');

export interface ValidateCouponInput {
  businessId: string;
  code: string;
  orderAmount: Prisma.Decimal;
  customerId?: string | null;
  itemIds?: string[];
  now?: Date;
}

@Injectable()
export class CouponValidationService {
  constructor(private readonly prisma: PrismaService) {}

  async validate(input: ValidateCouponInput): Promise<CouponValidationResult> {
    const normalizedCode = input.code.trim().toUpperCase();
    const now = input.now ?? new Date();

    const coupon = await this.prisma.coupon.findFirst({
      where: {
        businessId: input.businessId,
        code: normalizedCode,
      },
    });

    if (!coupon) {
      return {
        valid: false,
        reason: 'Coupon code not found',
        couponId: null,
        code: normalizedCode,
        name: null,
        couponType: null,
        discountValue: null,
        discountAmount: '0.00',
      };
    }

    const baseInfo = {
      couponId: coupon.id,
      code: coupon.code,
      name: coupon.name,
      couponType: coupon.couponType,
      discountValue: formatDecimalMoney(coupon.discountValue),
    };

    if (!coupon.isActive) {
      return { ...baseInfo, valid: false, reason: 'Coupon is inactive', discountAmount: '0.00' };
    }

    if (now < coupon.validFrom || now > coupon.validTo) {
      return {
        ...baseInfo,
        valid: false,
        reason: 'Coupon is outside its valid date window',
        discountAmount: '0.00',
      };
    }

    if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit) {
      return {
        ...baseInfo,
        valid: false,
        reason: 'Coupon usage limit has been reached',
        discountAmount: '0.00',
      };
    }

    if (input.customerId && coupon.perCustomerLimit > 0) {
      const customerUsages = await this.prisma.couponUsage.count({
        where: { couponId: coupon.id, customerId: input.customerId },
      });
      if (customerUsages >= coupon.perCustomerLimit) {
        return {
          ...baseInfo,
          valid: false,
          reason: 'Per-customer coupon usage limit has been reached',
          discountAmount: '0.00',
        };
      }
    }

    if (coupon.minimumOrderAmount !== null && input.orderAmount.lt(coupon.minimumOrderAmount)) {
      return {
        ...baseInfo,
        valid: false,
        reason: `Minimum order amount of ${formatDecimalMoney(coupon.minimumOrderAmount)} is required`,
        discountAmount: '0.00',
      };
    }

    if (coupon.applicableItemIds.length > 0) {
      const itemIdSet = new Set(input.itemIds ?? []);
      const hasMatch = coupon.applicableItemIds.some((id) => itemIdSet.has(id));
      if (!hasMatch) {
        return {
          ...baseInfo,
          valid: false,
          reason: 'Coupon is not applicable to any items in this order',
          discountAmount: '0.00',
        };
      }
    }

    let computed: Prisma.Decimal;
    if (coupon.couponType === CouponType.PERCENTAGE) {
      computed = input.orderAmount.mul(coupon.discountValue).div(HUNDRED);
    } else {
      computed = new Prisma.Decimal(coupon.discountValue);
    }

    if (coupon.maximumDiscountAmount !== null) {
      computed = Prisma.Decimal.min(computed, coupon.maximumDiscountAmount);
    }

    computed = Prisma.Decimal.max(
      ZERO,
      Prisma.Decimal.min(computed, input.orderAmount),
    ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    return {
      ...baseInfo,
      valid: true,
      reason: null,
      discountAmount: formatDecimalMoney(computed),
    };
  }
}
