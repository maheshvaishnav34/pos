import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { UserStatus } from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { ReceiptTemplateService } from '../receipt/receipt-template.service.js';
import { renderReceiptPayload } from '../utils/receipt-renderer.util.js';

const actor: AuthenticatedUser = {
  id: 'actor-1',
  name: 'Manager',
  email: 'mgr@test.com',
  username: 'mgr',
  phone: null,
  status: UserStatus.ACTIVE,
  isSuperAdmin: false,
  highestHierarchyLevel: 30,
  businesses: [{ businessId: 'biz-1', isOwner: false, isActive: true }],
  outlets: [{ outletId: 'outlet-1', businessId: 'biz-1', isActive: true }],
  roles: [],
  permissions: ['settings.view', 'settings.manage'],
};

describe('ReceiptTemplateService & renderReceiptPayload', () => {
  let service: ReceiptTemplateService;
  let prisma: {
    outlet: { findUnique: ReturnType<typeof vi.fn> };
    receiptTemplate: {
      findMany: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    prisma = {
      outlet: { findUnique: vi.fn() },
      receiptTemplate: {
        findMany: vi.fn(),
        create: vi.fn(),
        updateMany: vi.fn(),
      },
      $transaction: vi.fn((cb: (tx: typeof prisma) => unknown) => Promise.resolve(cb(prisma))),
    };

    service = new ReceiptTemplateService(
      prisma as unknown as PrismaService,
      {
        assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
      } as unknown as TenantAuthorizationService,
      { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService,
    );
  });

  it('unsets prior default templates when creating a new default ReceiptTemplate', async () => {
    const now = new Date('2026-11-30T00:00:00.000Z');
    prisma.outlet.findUnique.mockResolvedValue({ id: 'outlet-1', businessId: 'biz-1' });
    prisma.receiptTemplate.create.mockResolvedValue({
      id: 'tpl-2',
      outletId: 'outlet-1',
      templateName: 'Counter Receipt',
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    });

    const created = await service.createTemplate(
      'outlet-1',
      { templateName: 'Counter Receipt', isDefault: true, thermoPrinterWidth: 58 },
      actor,
      {},
    );

    expect(created.id).toBe('tpl-2');
    expect(prisma.receiptTemplate.updateMany).toHaveBeenCalledTimes(1);
  });

  it('renders invoice receipt payload respecting GSTIN, orderNumber, QR, and loyalty flags', () => {
    const issuedAt = new Date('2026-11-30T12:00:00.000Z');
    const invoice = {
      id: 'inv-1',
      outletId: 'outlet-1',
      orderId: 'ord-1',
      orderNumber: 'ORD-0001',
      invoiceNumber: 'INV-2026-0001',
      subtotal: '200.00',
      discountAmount: '0.00',
      taxAmount: '10.00',
      serviceCharge: '0.00',
      roundingAmount: '0.00',
      totalAmount: '210.00',
      paidAmount: '210.00',
      balanceDue: '0.00',
      guestName: 'Asha',
      guestPhone: '9876543210',
      guestGstin: '29ABCDE1234F1Z5',
      issuedAt,
      printCount: 1,
      taxLines: [{ taxLabel: 'CGST', taxRate: '2.50', taxableAmount: '200.00', taxAmount: '5.00' }],
      itemLines: [
        {
          orderItemId: 'oi-1',
          menuItemId: 'mi-1',
          name: 'Paneer Tikka',
          variantName: null,
          sku: 'PT-1',
          quantity: 1,
          unitPrice: '200.00',
          taxRate: '5.00',
          discountAmount: '0.00',
          lineTotal: '210.00',
          modifiers: [],
        },
      ],
      outlet: {
        id: 'outlet-1',
        name: 'Downtown Spice',
        address: 'MG Road',
        phone: '080123456',
        gstin: '29AAAAA0000A1Z5',
      },
    };

    const hiddenFlagsReceipt = renderReceiptPayload(
      invoice,
      {
        id: 'tpl-1',
        templateName: 'Compact',
        headerLine1: 'Downtown Header',
        footerLine1: 'Visit Again',
        showGstin: false,
        showOrderNumber: false,
        showFeedbackQr: true,
        showLoyaltyBalance: true,
        thermoPrinterWidth: 58,
      },
      { loyaltyBalance: '125.00' },
    );

    expect(hiddenFlagsReceipt.orderNumber).toBeNull();
    expect(hiddenFlagsReceipt.header.gstin).toBeNull();
    expect(hiddenFlagsReceipt.guest.gstin).toBeNull();
    expect(hiddenFlagsReceipt.thermoPrinterWidth).toBe(58);
    expect(hiddenFlagsReceipt.footer.feedbackQrUrl).toContain('order=ord-1');
    expect(hiddenFlagsReceipt.footer.loyaltyBalance).toBe('125.00');
  });
});
