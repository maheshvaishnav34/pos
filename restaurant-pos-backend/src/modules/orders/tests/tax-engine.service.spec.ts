import { Prisma, TaxMode } from '../../../generated/prisma/client.js';
import { TaxEngineService } from '../pricing/tax-engine.service.js';

describe('TaxEngineService', () => {
  const service = new TaxEngineService();

  it('calculates EXCLUSIVE GST with CGST/SGST split, modifiers, and Decimal precision', () => {
    const result = service.calculateOrderTotals({
      items: [
        {
          id: 'item-1',
          quantity: 2,
          unitPrice: new Prisma.Decimal('200.00'),
          modifierPerUnitTotal: new Prisma.Decimal('25.00'),
          taxClassCode: 'GST_5',
          explicitDiscountAmount: new Prisma.Decimal('0.00'),
        },
      ],
      orderLevelDiscountAmount: new Prisma.Decimal('50.00'),
      taxMode: TaxMode.EXCLUSIVE,
      defaultTaxRate: new Prisma.Decimal('5.00'),
      taxRatesByClass: {},
      serviceChargePercent: new Prisma.Decimal('0.00'),
      deliveryFee: new Prisma.Decimal('0.00'),
      roundingMethod: 'NONE',
    });

    // (200 + 25) * 2 = 450.00; discount = 50.00; taxable = 400.00; 5% GST = 20.00 (CGST 10 + SGST 10)
    expect(result.subtotal.toFixed(2)).toBe('450.00');
    expect(result.discountAmount.toFixed(2)).toBe('50.00');
    expect(result.taxAmount.toFixed(2)).toBe('20.00');
    expect(result.totalAmount.toFixed(2)).toBe('420.00');
    expect(result.taxLines).toHaveLength(2);
    expect(result.taxLines[0]).toMatchObject({
      taxLabel: 'CGST',
      taxRate: new Prisma.Decimal('2.50'),
      taxableAmount: new Prisma.Decimal('400.00'),
      taxAmount: new Prisma.Decimal('10.00'),
    });
    expect(result.taxLines[1]).toMatchObject({
      taxLabel: 'SGST',
      taxRate: new Prisma.Decimal('2.50'),
      taxableAmount: new Prisma.Decimal('400.00'),
      taxAmount: new Prisma.Decimal('10.00'),
    });
  });

  it('back-calculates INCLUSIVE GST accurately so taxableAmount + taxAmount equals item gross', () => {
    const result = service.calculateOrderTotals({
      items: [
        {
          id: 'item-1',
          quantity: 2,
          unitPrice: new Prisma.Decimal('105.00'),
          modifierPerUnitTotal: new Prisma.Decimal('0.00'),
          taxClassCode: 'GST_5',
          explicitDiscountAmount: new Prisma.Decimal('0.00'),
        },
      ],
      orderLevelDiscountAmount: new Prisma.Decimal('0.00'),
      taxMode: TaxMode.INCLUSIVE,
      defaultTaxRate: new Prisma.Decimal('5.00'),
      taxRatesByClass: {},
      serviceChargePercent: new Prisma.Decimal('0.00'),
      deliveryFee: new Prisma.Decimal('0.00'),
      roundingMethod: 'NONE',
    });

    // 210.00 inclusive of 5% GST => taxable base 200.00, tax 10.00, total payable stays 210.00
    expect(result.subtotal.toFixed(2)).toBe('210.00');
    expect(result.taxAmount.toFixed(2)).toBe('10.00');
    expect(result.totalAmount.toFixed(2)).toBe('210.00');
    expect(result.taxLines[0].taxableAmount.toFixed(2)).toBe('200.00');
    expect(result.taxLines[0].taxAmount.toFixed(2)).toBe('5.00');
    expect(result.taxLines[1].taxAmount.toFixed(2)).toBe('5.00');
  });

  it('handles mixed GST slabs, odd paisa splits without drift, service charge, and NEAREST_RUPEE rounding', () => {
    const result = service.calculateOrderTotals({
      items: [
        {
          id: 'food',
          quantity: 1,
          unitPrice: new Prisma.Decimal('99.00'),
          modifierPerUnitTotal: new Prisma.Decimal('0.00'),
          taxClassCode: 'GST_5',
          explicitDiscountAmount: new Prisma.Decimal('0.00'),
        },
        {
          id: 'bev',
          quantity: 1,
          unitPrice: new Prisma.Decimal('100.00'),
          modifierPerUnitTotal: new Prisma.Decimal('0.00'),
          taxClassCode: 'BEV_18',
          explicitDiscountAmount: new Prisma.Decimal('0.00'),
        },
      ],
      orderLevelDiscountAmount: new Prisma.Decimal('0.00'),
      taxMode: TaxMode.EXCLUSIVE,
      defaultTaxRate: new Prisma.Decimal('5.00'),
      taxRatesByClass: { BEV_18: 18 },
      serviceChargePercent: new Prisma.Decimal('5.00'),
      deliveryFee: new Prisma.Decimal('0.00'),
      roundingMethod: 'NEAREST_RUPEE',
    });

    // food: 99 * 5% = 4.95 (CGST 2.48 + SGST 2.47 = 4.95)
    // bev: 100 * 18% = 18.00 (CGST 9.00 + SGST 9.00)
    // subtotal: 199.00, tax: 22.95, serviceCharge: 199 * 5% = 9.95
    // rawTotal: 199 + 22.95 + 9.95 = 231.90 => rounded: 232.00 (+0.10 roundingAmount)
    expect(result.taxAmount.toFixed(2)).toBe('22.95');
    expect(result.serviceCharge.toFixed(2)).toBe('9.95');
    expect(result.roundingAmount.toFixed(2)).toBe('0.10');
    expect(result.totalAmount.toFixed(2)).toBe('232.00');

    const taxLinesSum = result.taxLines.reduce(
      (sum, l) => sum.plus(l.taxAmount),
      new Prisma.Decimal('0.00'),
    );
    expect(taxLinesSum.toFixed(2)).toBe(result.taxAmount.toFixed(2));
  });
});
