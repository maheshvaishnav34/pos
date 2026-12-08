import { BadRequestException, ConflictException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  RoleScope,
  TableStatus,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { PaymentsService } from '../payments.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const ORDER_ID = '33333333-3333-4333-8333-333333333333';
const PAYMENT_ID = '44444444-4444-4444-8444-444444444444';
const SHIFT_ID = '55555555-5555-4555-8555-555555555555';

function makeCashier(): AuthenticatedUser {
  return {
    id: 'cashier-1',
    name: 'Cashier One',
    email: 'cashier@test.com',
    username: 'cashier1',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 50,
    roles: [
      {
        id: 'role-cashier',
        code: 'CASHIER',
        name: 'Cashier',
        scope: RoleScope.OUTLET,
        hierarchyLevel: 50,
        businessId: BIZ_ID,
        outletId: OUTLET_ID,
      },
    ],
    permissions: ['payments.view', 'payments.collect', 'shift.open', 'shift.close'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

describe('PaymentsService', () => {
  const actor = makeCashier();
  const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-pay-1' };

  function buildService(prismaTxOverrides: Record<string, unknown>) {
    const tx = {
      cashierShift: { findFirst: vi.fn().mockResolvedValue({ id: SHIFT_ID }) },
      invoice: { findFirst: vi.fn().mockResolvedValue(null) },
      table: {
        findUnique: vi.fn().mockResolvedValue(null),
        update: vi.fn(),
      },
      ...prismaTxOverrides,
    };
    const prisma = {
      ...tx,
      $transaction: async <T>(cb: (client: typeof tx) => Promise<T>): Promise<T> => cb(tx),
    } as unknown as PrismaService;
    const auditService = { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const tenantAuth = {
      assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
    } as unknown as TenantAuthorizationService;
    const emitMock = vi.fn();
    const eventEmitter = { emit: emitMock } as unknown as EventEmitter2;

    return {
      service: new PaymentsService(prisma, auditService, tenantAuth, eventEmitter),
      emitMock,
      auditService,
      tx,
    };
  }

  it('collects partial payments accurately with Decimal math and completes order when balanceDue reaches 0', async () => {
    const now = new Date('2026-11-30T10:00:00.000Z');
    const createdPayments: Array<Record<string, unknown>> = [];
    const orderState = {
      id: ORDER_ID,
      outletId: OUTLET_ID,
      businessId: BIZ_ID,
      orderNumber: 'ORD-0001',
      orderType: OrderType.DINE_IN,
      status: OrderStatus.CONFIRMED,
      tableId: 'tbl-1',
      cashierId: null as string | null,
      totalAmount: new Prisma.Decimal('200.00'),
      paidAmount: new Prisma.Decimal('0.00'),
      balanceDue: new Prisma.Decimal('200.00'),
      completedAt: null as Date | null,
    };

    const tableUpdateMock = vi.fn().mockResolvedValue({});
    const { service, emitMock } = buildService({
      order: {
        findUnique: vi.fn().mockImplementation(() => Promise.resolve({ ...orderState })),
        update: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => {
          Object.assign(orderState, data);
          return Promise.resolve({ ...orderState });
        }),
        count: vi.fn().mockResolvedValue(0),
      },
      payment: {
        create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => {
          const p = {
            id: `pay-${createdPayments.length + 1}`,
            ...data,
            voidedAt: null,
            voidReason: null,
            voidedById: null,
            createdAt: now,
            updatedAt: now,
          };
          createdPayments.push(p);
          return Promise.resolve(p);
        }),
      },
      table: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ id: 'tbl-1', tableNumber: 'T-01', status: TableStatus.OCCUPIED }),
        update: tableUpdateMock,
      },
    });

    // Step 1: Collect ₹100.00 partial payment on ₹200.00 order
    const partialRes = await service.collectPayment(
      ORDER_ID,
      { paymentMethod: PaymentMethod.CASH, amount: '100.00' },
      actor,
      meta,
    );
    expect(partialRes.paidAmount).toBe('100.00');
    expect(partialRes.balanceDue).toBe('100.00');
    expect(partialRes.isFullyPaid).toBe(false);
    expect(partialRes.orderStatus).toBe(OrderStatus.CONFIRMED);

    // Step 2: Collect remaining ₹100.00 via UPI -> order auto-completes + table released to CLEANING
    const finalRes = await service.collectPayment(
      ORDER_ID,
      { paymentMethod: PaymentMethod.UPI, amount: '100.00', referenceNumber: 'UPI-9988' },
      actor,
      meta,
    );
    expect(finalRes.paidAmount).toBe('200.00');
    expect(finalRes.balanceDue).toBe('0.00');
    expect(finalRes.isFullyPaid).toBe(true);
    expect(finalRes.orderStatus).toBe(OrderStatus.COMPLETED);
    expect(tableUpdateMock).toHaveBeenCalledWith({
      where: { id: 'tbl-1' },
      data: { status: TableStatus.CLEANING },
    });
    expect(emitMock).toHaveBeenCalledWith(
      'payment.completed',
      expect.objectContaining({
        orderId: ORDER_ID,
        paidAmount: '200.00',
        balanceDue: '0.00',
        orderCompleted: true,
      }),
    );
    expect(emitMock).toHaveBeenCalledWith(
      'order.completed',
      expect.objectContaining({ orderId: ORDER_ID, status: OrderStatus.COMPLETED }),
    );
  });

  it('supports multi-tender split payments in a single call and rejects overpayment', async () => {
    const now = new Date();
    const orderState = {
      id: ORDER_ID,
      outletId: OUTLET_ID,
      businessId: BIZ_ID,
      orderNumber: 'ORD-0002',
      orderType: OrderType.TAKEAWAY,
      status: OrderStatus.READY,
      tableId: null,
      cashierId: null,
      totalAmount: new Prisma.Decimal('150.75'),
      paidAmount: new Prisma.Decimal('0.00'),
      balanceDue: new Prisma.Decimal('150.75'),
      completedAt: null,
    };

    const { service } = buildService({
      order: {
        findUnique: vi.fn().mockImplementation(() => Promise.resolve({ ...orderState })),
        update: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => {
          Object.assign(orderState, data);
          return Promise.resolve({ ...orderState });
        }),
      },
      payment: {
        create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) =>
          Promise.resolve({
            id: `pay-${String(data.paymentMethod)}`,
            ...data,
            voidedAt: null,
            voidReason: null,
            voidedById: null,
            createdAt: now,
            updatedAt: now,
          }),
        ),
      },
    });

    await expect(
      service.collectPayment(
        ORDER_ID,
        {
          payments: [
            { paymentMethod: PaymentMethod.CASH, amount: '100.00' },
            { paymentMethod: PaymentMethod.CARD, amount: '60.00' },
          ],
        },
        actor,
        meta,
      ),
    ).rejects.toThrow(BadRequestException);

    const multiRes = await service.collectPayment(
      ORDER_ID,
      {
        payments: [
          { paymentMethod: PaymentMethod.CASH, amount: '50.50' },
          { paymentMethod: PaymentMethod.CARD, amount: '100.25' },
        ],
      },
      actor,
      meta,
    );
    expect(multiRes.payments).toHaveLength(2);
    expect(multiRes.paidAmount).toBe('150.75');
    expect(multiRes.balanceDue).toBe('0.00');
    expect(multiRes.orderStatus).toBe(OrderStatus.COMPLETED);
  });

  it('voids unrefunded payment immutably and blocks voiding when refund already exists', async () => {
    const now = new Date();
    const { service } = buildService({
      payment: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({
            id: PAYMENT_ID,
            outletId: OUTLET_ID,
            orderId: ORDER_ID,
            status: PaymentStatus.COMPLETED,
            amount: new Prisma.Decimal('100.00'),
            refundedAmount: new Prisma.Decimal('0.00'),
            outlet: { id: OUTLET_ID, businessId: BIZ_ID },
            refunds: [{ id: 'ref-1' }],
          })
          .mockResolvedValueOnce({
            id: PAYMENT_ID,
            outletId: OUTLET_ID,
            orderId: ORDER_ID,
            status: PaymentStatus.COMPLETED,
            amount: new Prisma.Decimal('100.00'),
            refundedAmount: new Prisma.Decimal('0.00'),
            outlet: { id: OUTLET_ID, businessId: BIZ_ID },
            refunds: [],
          }),
        update: vi.fn().mockResolvedValue({
          id: PAYMENT_ID,
          outletId: OUTLET_ID,
          orderId: ORDER_ID,
          invoiceId: null,
          shiftId: SHIFT_ID,
          paymentMethod: PaymentMethod.CASH,
          status: PaymentStatus.VOIDED,
          amount: new Prisma.Decimal('100.00'),
          refundedAmount: new Prisma.Decimal('0.00'),
          referenceNumber: null,
          gatewayTransactionId: null,
          gatewayResponse: null,
          notes: null,
          processedById: actor.id,
          processedAt: now,
          voidedAt: now,
          voidReason: 'Wrong tender entry',
          voidedById: actor.id,
          createdAt: now,
          updatedAt: now,
        }),
      },
      order: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          id: ORDER_ID,
          totalAmount: new Prisma.Decimal('200.00'),
          paidAmount: new Prisma.Decimal('100.00'),
        }),
        update: vi.fn().mockResolvedValue({}),
      },
    });

    await expect(
      service.voidPayment(PAYMENT_ID, { reason: 'Duplicate swipe' }, actor, meta),
    ).rejects.toThrow(ConflictException);

    const voided = await service.voidPayment(
      PAYMENT_ID,
      { reason: 'Wrong tender entry' },
      actor,
      meta,
    );
    expect(voided.status).toBe(PaymentStatus.VOIDED);
    expect(voided.voidReason).toBe('Wrong tender entry');
  });
});
