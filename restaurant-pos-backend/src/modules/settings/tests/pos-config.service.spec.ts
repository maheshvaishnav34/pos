import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  OrderRoundingMethod,
  OrderType,
  Prisma,
  TaxMode,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { TaxEngineService } from '../../orders/pricing/tax-engine.service.js';
import { PosConfigService } from '../pos/pos-config.service.js';

const actor: AuthenticatedUser = {
  id: 'actor-1',
  name: 'Owner',
  email: 'owner@test.com',
  username: 'owner',
  phone: null,
  status: UserStatus.ACTIVE,
  isSuperAdmin: false,
  highestHierarchyLevel: 10,
  businesses: [{ businessId: 'biz-1', isOwner: true, isActive: true }],
  outlets: [{ outletId: 'outlet-1', businessId: 'biz-1', isActive: true }],
  roles: [],
  permissions: ['settings.view', 'settings.manage'],
};

const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-1' };

describe('PosConfigService & TaxConfig Integration', () => {
  let service: PosConfigService;
  let prisma: {
    outlet: { findUnique: ReturnType<typeof vi.fn> };
    posConfiguration: {
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
  let tenantAuth: { assertCanAccessOutlet: ReturnType<typeof vi.fn> };
  let auditService: { log: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    prisma = {
      outlet: { findUnique: vi.fn() },
      posConfiguration: {
        create: vi.fn(),
        update: vi.fn(),
      },
    };
    tenantAuth = { assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined) };
    auditService = { log: vi.fn().mockResolvedValue(undefined) };

    service = new PosConfigService(
      prisma as unknown as PrismaService,
      tenantAuth as unknown as TenantAuthorizationService,
      auditService as unknown as AuditService,
    );
  });

  it('auto-creates default PosConfiguration when outlet has none yet', async () => {
    const now = new Date('2026-11-30T00:00:00.000Z');
    prisma.outlet.findUnique.mockResolvedValue({
      id: 'outlet-1',
      businessId: 'biz-1',
      business: { settings: { defaultCurrency: 'INR' } },
      posConfiguration: null,
    });
    prisma.posConfiguration.create.mockResolvedValue({
      id: 'pos-cfg-1',
      outletId: 'outlet-1',
      defaultOrderType: OrderType.DINE_IN,
      autoConfirmOrders: false,
      autoSendKot: false,
      kotPrintEnabled: true,
      receiptPrintEnabled: true,
      discountLimit: new Prisma.Decimal('10.00'),
      voidRequiresManagerPin: true,
      taxMode: TaxMode.EXCLUSIVE,
      serviceChargePercent: new Prisma.Decimal('0.00'),
      roundingMethod: OrderRoundingMethod.NONE,
      orderNumberPrefix: 'ORD',
      invoiceNumberPrefix: 'INV',
      currency: 'INR',
      locale: 'en-IN',
      preferences: null,
      createdAt: now,
      updatedAt: now,
    });

    const result = await service.getPosConfig('outlet-1', actor);
    expect(result.discountLimit).toBe('10.00');
    expect(result.orderNumberPrefix).toBe('ORD');
    expect(prisma.posConfiguration.create).toHaveBeenCalledTimes(1);
  });

  it('rejects out-of-range discountLimit (> 100%) and updates valid config with audit log', async () => {
    const now = new Date('2026-11-30T00:00:00.000Z');
    const existing = {
      id: 'pos-cfg-1',
      outletId: 'outlet-1',
      defaultOrderType: OrderType.DINE_IN,
      autoConfirmOrders: false,
      autoSendKot: false,
      kotPrintEnabled: true,
      receiptPrintEnabled: true,
      discountLimit: new Prisma.Decimal('10.00'),
      voidRequiresManagerPin: true,
      taxMode: TaxMode.EXCLUSIVE,
      serviceChargePercent: new Prisma.Decimal('0.00'),
      roundingMethod: OrderRoundingMethod.NONE,
      orderNumberPrefix: 'ORD',
      invoiceNumberPrefix: 'INV',
      currency: 'INR',
      locale: 'en-IN',
      preferences: null,
      createdAt: now,
      updatedAt: now,
    };
    prisma.outlet.findUnique.mockResolvedValue({
      id: 'outlet-1',
      businessId: 'biz-1',
      business: { settings: null },
      posConfiguration: existing,
    });

    await expect(
      service.updatePosConfig('outlet-1', { discountLimit: '150.00' }, actor, meta),
    ).rejects.toThrow(BadRequestException);

    prisma.posConfiguration.update.mockResolvedValue({
      ...existing,
      discountLimit: new Prisma.Decimal('5.00'),
      taxMode: TaxMode.INCLUSIVE,
    });

    const updated = await service.updatePosConfig(
      'outlet-1',
      { discountLimit: '5.00', taxMode: TaxMode.INCLUSIVE },
      actor,
      meta,
    );
    expect(updated.discountLimit).toBe('5.00');
    expect(updated.taxMode).toBe(TaxMode.INCLUSIVE);
    expect(auditService.log).toHaveBeenCalledTimes(1);
  });

  it('calculates order taxLines from configuredTaxRules when provided to TaxEngineService', () => {
    const taxEngine = new TaxEngineService();
    const res = taxEngine.calculateOrderTotals({
      items: [
        {
          id: 'item-1',
          quantity: 1,
          unitPrice: new Prisma.Decimal('100.00'),
          modifierPerUnitTotal: new Prisma.Decimal('0.00'),
          taxClassCode: null,
          explicitDiscountAmount: new Prisma.Decimal('0.00'),
        },
      ],
      orderLevelDiscountAmount: new Prisma.Decimal('0.00'),
      taxMode: TaxMode.EXCLUSIVE,
      defaultTaxRate: new Prisma.Decimal('18.00'),
      taxRatesByClass: {},
      configuredTaxRules: [
        { taxLabel: 'CGST', rate: new Prisma.Decimal('9.00'), isCompound: false },
        { taxLabel: 'SGST', rate: new Prisma.Decimal('9.00'), isCompound: false },
      ],
      serviceChargePercent: new Prisma.Decimal('0.00'),
      deliveryFee: new Prisma.Decimal('0.00'),
      roundingMethod: 'NONE',
    });

    expect(res.taxAmount.toFixed(2)).toBe('18.00');
    expect(res.totalAmount.toFixed(2)).toBe('118.00');
    expect(res.taxLines).toHaveLength(2);
    expect(res.taxLines[0]?.taxLabel).toBe('CGST');
    expect(res.taxLines[0]?.taxAmount.toFixed(2)).toBe('9.00');
  });
});
