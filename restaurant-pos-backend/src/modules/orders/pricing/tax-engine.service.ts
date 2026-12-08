import { Injectable } from '@nestjs/common';
import { isRecord } from '../../../common/utils/env.util.js';
import { Prisma, TaxMode } from '../../../generated/prisma/client.js';
import type {
  CalculatedOrderItemTotals,
  CalculatedTaxLine,
  OrderRoundingMethod,
  OrderTotalsCalculationResult,
  OutletTaxAndPricingSettings,
  TaxCalculationInput,
} from '../interfaces/tax-calculation.interface.js';

const ZERO = new Prisma.Decimal('0.00');
const HUNDRED = new Prisma.Decimal('100');
const DEFAULT_GST_RATE = new Prisma.Decimal('5.00');
const DEFAULT_CASHIER_DISCOUNT_LIMIT = new Prisma.Decimal('10.00');

function parseNonNegativeRate(raw: unknown): Prisma.Decimal | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= 100) {
    return new Prisma.Decimal(raw).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  }
  if (typeof raw === 'string' && /^\d+(\.\d{1,2})?$/.test(raw.trim())) {
    const val = new Prisma.Decimal(raw.trim());
    if (val.greaterThanOrEqualTo(ZERO) && val.lessThanOrEqualTo(HUNDRED)) {
      return val.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    }
  }
  return null;
}

@Injectable()
export class TaxEngineService {
  resolveOutletSettings(
    preferences: Prisma.JsonValue | null | undefined,
  ): OutletTaxAndPricingSettings {
    const prefs = isRecord(preferences) ? preferences : {};

    let taxMode: TaxMode = TaxMode.EXCLUSIVE;
    if (
      prefs.taxMode === TaxMode.INCLUSIVE ||
      prefs.taxMode === 'INCLUSIVE' ||
      prefs.defaultTaxInclusive === true
    ) {
      taxMode = TaxMode.INCLUSIVE;
    }

    const defaultTaxRate = parseNonNegativeRate(prefs.defaultTaxRate) ?? DEFAULT_GST_RATE;

    const taxRatesByClass: Record<string, string | number> = {};
    if (isRecord(prefs.taxRatesByClass)) {
      for (const [key, val] of Object.entries(prefs.taxRatesByClass)) {
        const parsed = parseNonNegativeRate(val);
        if (parsed !== null) {
          taxRatesByClass[key.trim().toUpperCase()] = parsed.toFixed(2);
        }
      }
    }

    const serviceChargePercent = parseNonNegativeRate(prefs.serviceChargePercent) ?? ZERO;

    let roundingMethod: OrderRoundingMethod = 'NONE';
    if (prefs.roundingMethod === 'NEAREST_5P' || prefs.roundingMethod === 'NEAREST_RUPEE') {
      roundingMethod = prefs.roundingMethod;
    }

    const cashierDiscountLimitPercent =
      parseNonNegativeRate(prefs.discountLimit ?? prefs.cashierDiscountLimitPercent) ??
      DEFAULT_CASHIER_DISCOUNT_LIMIT;

    return {
      taxMode,
      defaultTaxRate,
      taxRatesByClass,
      serviceChargePercent,
      roundingMethod,
      cashierDiscountLimitPercent,
    };
  }

  resolveItemTaxRate(
    taxClassCode: string | null | undefined,
    explicitTaxRate: Prisma.Decimal | null | undefined,
    settings: Pick<OutletTaxAndPricingSettings, 'defaultTaxRate' | 'taxRatesByClass'>,
  ): Prisma.Decimal {
    if (explicitTaxRate !== undefined && explicitTaxRate !== null) {
      return new Prisma.Decimal(explicitTaxRate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    }

    if (taxClassCode) {
      const normalized = taxClassCode.trim().toUpperCase();
      if (settings.taxRatesByClass[normalized] !== undefined) {
        return new Prisma.Decimal(settings.taxRatesByClass[normalized]).toDecimalPlaces(
          2,
          Prisma.Decimal.ROUND_HALF_UP,
        );
      }
      if (normalized === 'EXEMPT' || normalized === 'ZERO' || normalized === 'NIL') {
        return ZERO;
      }
      const gstMatch = /^GST_(\d+(?:\.\d{1,2})?)$/.exec(normalized);
      if (gstMatch) {
        const parsed = parseNonNegativeRate(gstMatch[1]);
        if (parsed !== null) {
          return parsed;
        }
      }
    }

    return settings.defaultTaxRate;
  }

  calculateOrderTotals(input: TaxCalculationInput): OrderTotalsCalculationResult {
    const subtotalParts = input.items.map((item) => {
      const unitWithModifiers = new Prisma.Decimal(item.unitPrice).plus(
        new Prisma.Decimal(item.modifierPerUnitTotal),
      );
      const grossLine = unitWithModifiers
        .times(item.quantity)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      const explicitDiscount = Prisma.Decimal.min(
        grossLine,
        Prisma.Decimal.max(ZERO, new Prisma.Decimal(item.explicitDiscountAmount)),
      ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      const remainingAfterExplicit = Prisma.Decimal.max(ZERO, grossLine.minus(explicitDiscount));
      const taxRate = this.resolveItemTaxRate(item.taxClassCode, item.explicitTaxRate, {
        defaultTaxRate: input.defaultTaxRate,
        taxRatesByClass: input.taxRatesByClass,
      });

      return {
        id: item.id,
        grossLine,
        explicitDiscount,
        remainingAfterExplicit,
        taxRate,
      };
    });

    const subtotal = subtotalParts
      .reduce((acc, item) => acc.plus(item.grossLine), ZERO)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    const explicitDiscountTotal = subtotalParts
      .reduce((acc, item) => acc.plus(item.explicitDiscount), ZERO)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    const totalRemainingEligible = subtotalParts
      .reduce((acc, item) => acc.plus(item.remainingAfterExplicit), ZERO)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    const requestedOrderDiscount = Prisma.Decimal.max(
      ZERO,
      new Prisma.Decimal(input.orderLevelDiscountAmount),
    ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    const appliedOrderDiscount = Prisma.Decimal.min(requestedOrderDiscount, totalRemainingEligible);

    // Allocate order-level discount pro-rata so GST buckets stay accurate per item tax rate
    const positiveIndices: number[] = [];
    subtotalParts.forEach((p, idx) => {
      if (p.remainingAfterExplicit.greaterThan(ZERO)) {
        positiveIndices.push(idx);
      }
    });
    const lastPositiveIdx =
      positiveIndices.length > 0 ? positiveIndices[positiveIndices.length - 1] : -1;

    let allocatedRunning = ZERO;
    const itemCalculations = subtotalParts.map((item, idx) => {
      let allocated = ZERO;
      if (
        appliedOrderDiscount.greaterThan(ZERO) &&
        totalRemainingEligible.greaterThan(ZERO) &&
        item.remainingAfterExplicit.greaterThan(ZERO)
      ) {
        if (idx === lastPositiveIdx) {
          allocated = Prisma.Decimal.max(
            ZERO,
            Prisma.Decimal.min(
              item.remainingAfterExplicit,
              appliedOrderDiscount.minus(allocatedRunning),
            ),
          );
        } else {
          allocated = item.remainingAfterExplicit
            .div(totalRemainingEligible)
            .times(appliedOrderDiscount)
            .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
          allocated = Prisma.Decimal.min(item.remainingAfterExplicit, allocated);
          allocatedRunning = allocatedRunning.plus(allocated);
        }
      }

      const netValue = Prisma.Decimal.max(ZERO, item.remainingAfterExplicit.minus(allocated));
      const lineTotal = item.remainingAfterExplicit;

      return {
        ...item,
        allocatedOrderDiscount: allocated,
        netValue,
        lineTotal,
      };
    });

    const discountAmount = explicitDiscountTotal
      .plus(appliedOrderDiscount)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    // Aggregate taxable values by taxRate bucket for CGST/SGST snapshot lines
    const rateBuckets = new Map<string, { rate: Prisma.Decimal; value: Prisma.Decimal }>();
    for (const calc of itemCalculations) {
      if (calc.netValue.lessThanOrEqualTo(ZERO)) {
        continue;
      }
      const key = calc.taxRate.toFixed(2);
      const bucket = rateBuckets.get(key);
      if (bucket) {
        bucket.value = bucket.value.plus(calc.netValue);
      } else {
        rateBuckets.set(key, { rate: calc.taxRate, value: calc.netValue });
      }
    }

    const taxLines: CalculatedTaxLine[] = [];
    let taxAmount = ZERO;
    let totalTaxableBase = ZERO;

    const sortedBuckets = Array.from(rateBuckets.values()).sort((a, b) =>
      a.rate.comparedTo(b.rate),
    );

    for (const bucket of sortedBuckets) {
      if (bucket.rate.lessThanOrEqualTo(ZERO)) {
        totalTaxableBase = totalTaxableBase.plus(bucket.value);
        continue;
      }

      let taxableBase: Prisma.Decimal;
      let bucketTax: Prisma.Decimal;

      if (input.taxMode === TaxMode.INCLUSIVE) {
        const divisor = new Prisma.Decimal('1').plus(bucket.rate.div(HUNDRED));
        taxableBase = bucket.value.div(divisor).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
        bucketTax = Prisma.Decimal.max(ZERO, bucket.value.minus(taxableBase)).toDecimalPlaces(
          2,
          Prisma.Decimal.ROUND_HALF_UP,
        );
      } else {
        taxableBase = bucket.value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
        bucketTax = taxableBase
          .times(bucket.rate)
          .div(HUNDRED)
          .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      }

      totalTaxableBase = totalTaxableBase.plus(taxableBase);
      taxAmount = taxAmount.plus(bucketTax);

      if (
        input.configuredTaxRules &&
        input.configuredTaxRules.length > 0 &&
        bucket.rate.equals(input.defaultTaxRate)
      ) {
        let allocatedBucketTax = ZERO;
        for (let idx = 0; idx < input.configuredTaxRules.length; idx++) {
          const rule = input.configuredTaxRules[idx];
          const isLast = idx === input.configuredTaxRules.length - 1;
          const ruleTax = isLast
            ? Prisma.Decimal.max(ZERO, bucketTax.minus(allocatedBucketTax)).toDecimalPlaces(
                2,
                Prisma.Decimal.ROUND_HALF_UP,
              )
            : bucketTax
                .times(rule.rate)
                .div(bucket.rate)
                .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
          allocatedBucketTax = allocatedBucketTax.plus(ruleTax);
          taxLines.push({
            taxLabel: rule.taxLabel,
            taxRate: new Prisma.Decimal(rule.rate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
            taxableAmount: taxableBase,
            taxAmount: ruleTax,
          });
        }
      } else {
        const halfRate = bucket.rate.div(2).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
        const cgstAmount =
          input.taxMode === TaxMode.INCLUSIVE
            ? bucketTax.div(2).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
            : taxableBase
                .times(halfRate)
                .div(HUNDRED)
                .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
        const cappedCgst = Prisma.Decimal.min(bucketTax, cgstAmount);
        const sgstAmount = Prisma.Decimal.max(ZERO, bucketTax.minus(cappedCgst)).toDecimalPlaces(
          2,
          Prisma.Decimal.ROUND_HALF_UP,
        );

        taxLines.push(
          {
            taxLabel: 'CGST',
            taxRate: halfRate,
            taxableAmount: taxableBase,
            taxAmount: cappedCgst,
          },
          {
            taxLabel: 'SGST',
            taxRate: halfRate,
            taxableAmount: taxableBase,
            taxAmount: sgstAmount,
          },
        );
      }
    }

    taxAmount = taxAmount.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    const postDiscountGross = Prisma.Decimal.max(ZERO, subtotal.minus(discountAmount));

    const serviceChargeBase =
      input.taxMode === TaxMode.INCLUSIVE ? totalTaxableBase : postDiscountGross;
    const serviceCharge = serviceChargeBase
      .times(input.serviceChargePercent)
      .div(HUNDRED)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    const deliveryFee = Prisma.Decimal.max(
      ZERO,
      new Prisma.Decimal(input.deliveryFee),
    ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    const rawTotal =
      input.taxMode === TaxMode.INCLUSIVE
        ? postDiscountGross.plus(serviceCharge).plus(deliveryFee)
        : postDiscountGross.plus(taxAmount).plus(serviceCharge).plus(deliveryFee);

    let roundedTotal = rawTotal;
    if (input.roundingMethod === 'NEAREST_RUPEE') {
      roundedTotal = rawTotal.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
    } else if (input.roundingMethod === 'NEAREST_5P') {
      roundedTotal = rawTotal
        .times(20)
        .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
        .div(20)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    }

    const roundingAmount = roundedTotal
      .minus(rawTotal)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    const itemTotals: CalculatedOrderItemTotals[] = itemCalculations.map((item) => ({
      id: item.id,
      grossLine: item.grossLine,
      taxRate: item.taxRate,
      explicitDiscountAmount: item.explicitDiscount,
      allocatedOrderDiscount: item.allocatedOrderDiscount,
      lineTotal: item.lineTotal,
    }));

    return {
      subtotal,
      discountAmount,
      taxAmount,
      serviceCharge,
      roundingAmount,
      totalAmount: roundedTotal.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
      itemTotals,
      taxLines,
    };
  }
}
