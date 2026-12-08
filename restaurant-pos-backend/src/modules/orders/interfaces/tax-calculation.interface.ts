import type { Prisma, TaxMode } from '../../../generated/prisma/client.js';

export type OrderRoundingMethod = 'NONE' | 'NEAREST_5P' | 'NEAREST_RUPEE';

export interface ConfiguredTaxRuleInput {
  taxLabel: string;
  rate: Prisma.Decimal;
  isCompound?: boolean;
}

export interface OutletTaxAndPricingSettings {
  taxMode: TaxMode;
  defaultTaxRate: Prisma.Decimal;
  taxRatesByClass: Record<string, string | number>;
  serviceChargePercent: Prisma.Decimal;
  roundingMethod: OrderRoundingMethod;
  cashierDiscountLimitPercent: Prisma.Decimal;
  orderNumberPrefix?: string;
  configuredTaxRules?: ConfiguredTaxRuleInput[];
}

export interface TaxCalculationItemInput {
  id: string;
  quantity: number;
  unitPrice: Prisma.Decimal;
  modifierPerUnitTotal: Prisma.Decimal;
  taxClassCode: string | null;
  explicitTaxRate?: Prisma.Decimal | null;
  explicitDiscountAmount: Prisma.Decimal;
}

export interface TaxCalculationInput {
  items: TaxCalculationItemInput[];
  orderLevelDiscountAmount: Prisma.Decimal;
  taxMode: TaxMode;
  defaultTaxRate: Prisma.Decimal;
  taxRatesByClass: Record<string, string | number>;
  configuredTaxRules?: ConfiguredTaxRuleInput[];
  serviceChargePercent: Prisma.Decimal;
  deliveryFee: Prisma.Decimal;
  roundingMethod: OrderRoundingMethod;
}

export interface CalculatedOrderItemTotals {
  id: string;
  grossLine: Prisma.Decimal;
  taxRate: Prisma.Decimal;
  explicitDiscountAmount: Prisma.Decimal;
  allocatedOrderDiscount: Prisma.Decimal;
  lineTotal: Prisma.Decimal;
}

export interface CalculatedTaxLine {
  taxLabel: string;
  taxRate: Prisma.Decimal;
  taxableAmount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
}

export interface OrderTotalsCalculationResult {
  subtotal: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  serviceCharge: Prisma.Decimal;
  roundingAmount: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
  itemTotals: CalculatedOrderItemTotals[];
  taxLines: CalculatedTaxLine[];
}
