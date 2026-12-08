import { ConflictException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  InvoiceStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  RoleScope,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { InvoicesService } from '../invoices/invoices.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const ORDER_ID = '33333333-3333-4333-8333-333333333333';
const INVOICE_ID = '66666666-6666-4666-8666-666666666666';

function makeManager(): AuthenticatedUser {
  return {
    id: 'mgr-1',
    name: 'Manager',
    email: 'mgr@test.com',
    username: 'mgr1',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 30,
    roles: [
      {
        id: 'role-mgr',
        code: 'MANAGER',
        name: 'Outlet Manager',
        scope: RoleScope.OUTLET,
        hierarchyLevel: 30,
        businessId: BIZ_ID,
        outletId: OUTLET_ID,
      },
    ],
    permissions: ['payments.collect', 'invoices.view', 'invoices.cancel'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

describe('InvoicesService', () => {
  const actor = makeManager();
  const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-inv-1' };

  function buildService(prismaOverrides: Record<string, unknown>) {
    const prisma = {
      ...prismaOverrides,
      $transaction: async <T>(cb: (client: unknown) => Promise<T>): Promise<T> =>
        cb(prismaOverrides),
    } as unknown as PrismaService;
    const auditService = { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const tenantAuth = {
      assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
    } as unknown as TenantAuthorizationService;

    return new InvoicesService(prisma, auditService, tenantAuth);
  }

  it('generates sequential invoice numbers with line snapshots and returns existing invoice on second call', async () => {
    const now = new Date('2026-11-30T10:00:00.000Z');
    const year = new Date().getUTCFullYear();
    const expectedInvoiceNo = `INV-${year}-0001`;
    let savedInvoice: Record<string, unknown> | null = null;
    const upsertMock = vi.fn().mockResolvedValue({ lastInvoiceSeq: 1 });

    const service = buildService({
      order: {
        findUnique: vi.fn().mockResolvedValue({
          id: ORDER_ID,
          outletId: OUTLET_ID,
          orderNumber: 'ORD-0001',
          status: OrderStatus.COMPLETED,
          subtotal: new Prisma.Decimal('190.48'),
          discountAmount: new Prisma.Decimal('0.00'),
          taxAmount: new Prisma.Decimal('9.52'),
          serviceCharge: new Prisma.Decimal('0.00'),
          roundingAmount: new Prisma.Decimal('0.00'),
          totalAmount: new Prisma.Decimal('200.00'),
          paidAmount: new Prisma.Decimal('200.00'),
          balanceDue: new Prisma.Decimal('0.00'),
          guestName: 'Aarav',
          guestPhone: '+919876543210',
          outlet: { id: OUTLET_ID, businessId: BIZ_ID },
          items: [
            {
              id: 'oi-1',
              menuItemId: 'mi-1',
              name: 'Paneer Tikka',
              variantName: 'Full',
              sku: 'PT-01',
              quantity: 1,
              unitPrice: new Prisma.Decimal('190.48'),
              taxRate: new Prisma.Decimal('5.00'),
              discountAmount: new Prisma.Decimal('0.00'),
              lineTotal: new Prisma.Decimal('200.00'),
              modifiers: [],
            },
          ],
          taxLines: [
            {
              taxLabel: 'GST 5%',
              taxRate: new Prisma.Decimal('5.00'),
              taxableAmount: new Prisma.Decimal('190.48'),
              taxAmount: new Prisma.Decimal('9.52'),
            },
          ],
        }),
      },
      outletInvoiceSequence: { upsert: upsertMock },
      payment: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      invoice: {
        findFirst: vi.fn().mockImplementation(() => Promise.resolve(savedInvoice)),
        create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => {
          savedInvoice = {
            id: INVOICE_ID,
            ...data,
            printCount: 0,
            lastPrintedAt: null,
            cancelledAt: null,
            cancelReason: null,
            cancelledById: null,
            creditNoteReference: null,
            createdAt: now,
            updatedAt: now,
            order: { orderNumber: 'ORD-0001' },
            outlet: {
              id: OUTLET_ID,
              name: 'Spice Garden',
              address: 'MG Road',
              phone: '9999999999',
              gstin: '27AAAAA0000A1Z5',
            },
            payments: [
              {
                id: 'pay-1',
                outletId: OUTLET_ID,
                orderId: ORDER_ID,
                invoiceId: INVOICE_ID,
                shiftId: null,
                paymentMethod: PaymentMethod.CASH,
                status: PaymentStatus.COMPLETED,
                amount: new Prisma.Decimal('200.00'),
                refundedAmount: new Prisma.Decimal('0.00'),
                referenceNumber: null,
                gatewayTransactionId: null,
                gatewayResponse: null,
                notes: null,
                processedById: actor.id,
                processedAt: now,
                voidedAt: null,
                voidReason: null,
                voidedById: null,
                createdAt: now,
                updatedAt: now,
              },
            ],
          };
          return Promise.resolve(savedInvoice);
        }),
        findUniqueOrThrow: vi.fn().mockImplementation(() => Promise.resolve(savedInvoice)),
      },
    });

    const first = await service.issueInvoice(ORDER_ID, {}, actor, meta);
    expect(first.invoiceNumber).toBe(expectedInvoiceNo);
    expect(first.itemLines).toHaveLength(1);
    expect(first.taxLines).toHaveLength(1);
    expect(first.totalAmount).toBe('200.00');
    expect(upsertMock).toHaveBeenCalledTimes(1);

    // Second call returns existing invoice without creating a duplicate or bumping sequence
    const second = await service.issueInvoice(ORDER_ID, {}, actor, meta);
    expect(second.id).toBe(INVOICE_ID);
    expect(second.invoiceNumber).toBe(expectedInvoiceNo);
    expect(upsertMock).toHaveBeenCalledTimes(1);
  });

  it('blocks invoice generation before COMPLETED and generates credit note reference on paid cancel', async () => {
    const now = new Date();
    const service = buildService({
      order: {
        findUnique: vi.fn().mockResolvedValue({
          id: ORDER_ID,
          outletId: OUTLET_ID,
          orderNumber: 'ORD-0001',
          status: OrderStatus.CONFIRMED,
          outlet: { id: OUTLET_ID, businessId: BIZ_ID },
          items: [],
          taxLines: [],
        }),
      },
      invoice: {
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn().mockResolvedValue({
          id: INVOICE_ID,
          outletId: OUTLET_ID,
          orderId: ORDER_ID,
          invoiceNumber: 'INV-2026-0001',
          status: InvoiceStatus.ISSUED,
          paidAmount: new Prisma.Decimal('200.00'),
          outlet: { businessId: BIZ_ID },
          order: { paidAmount: new Prisma.Decimal('200.00') },
        }),
        update: vi.fn().mockResolvedValue({
          id: INVOICE_ID,
          outletId: OUTLET_ID,
          orderId: ORDER_ID,
          invoiceNumber: 'INV-2026-0001',
          status: InvoiceStatus.CANCELLED,
          subtotal: new Prisma.Decimal('190.48'),
          discountAmount: new Prisma.Decimal('0.00'),
          taxAmount: new Prisma.Decimal('9.52'),
          serviceCharge: new Prisma.Decimal('0.00'),
          roundingAmount: new Prisma.Decimal('0.00'),
          totalAmount: new Prisma.Decimal('200.00'),
          paidAmount: new Prisma.Decimal('200.00'),
          balanceDue: new Prisma.Decimal('0.00'),
          guestName: null,
          guestPhone: null,
          guestGstin: null,
          taxLines: [],
          itemLines: [],
          issuedAt: now,
          cancelledAt: now,
          cancelReason: 'Wrong GSTIN entered',
          cancelledById: actor.id,
          creditNoteReference: 'CN-INV-2026-0001',
          printCount: 0,
          lastPrintedAt: null,
          createdById: actor.id,
          createdAt: now,
          updatedAt: now,
        }),
      },
    });

    await expect(service.issueInvoice(ORDER_ID, {}, actor, meta)).rejects.toThrow(
      ConflictException,
    );

    const cancelled = await service.cancelInvoice(
      INVOICE_ID,
      { reason: 'Wrong GSTIN entered' },
      actor,
      meta,
    );
    expect(cancelled.status).toBe(InvoiceStatus.CANCELLED);
    expect(cancelled.creditNoteReference).toBe('CN-INV-2026-0001');
  });
});
