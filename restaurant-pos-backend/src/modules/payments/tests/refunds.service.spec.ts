import { BadRequestException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  PaymentStatus,
  Prisma,
  RefundStatus,
  RoleScope,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { RefundsService } from '../refunds/refunds.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const ORDER_ID = '33333333-3333-4333-8333-333333333333';
const PAYMENT_ID = '44444444-4444-4444-8444-444444444444';
const REFUND_ID = '77777777-7777-4777-8777-777777777777';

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
    permissions: ['payments.view', 'payments.refund', 'payments.refund.approve'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

describe('RefundsService', () => {
  const actor = makeManager();
  const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-ref-1' };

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

    return new RefundsService(prisma, auditService, tenantAuth);
  }

  it('rejects refund request exceeding remaining refundable balance and allows valid request', async () => {
    const now = new Date();
    const service = buildService({
      payment: {
        findUnique: vi.fn().mockResolvedValue({
          id: PAYMENT_ID,
          outletId: OUTLET_ID,
          orderId: ORDER_ID,
          invoiceId: null,
          status: PaymentStatus.COMPLETED,
          amount: new Prisma.Decimal('200.00'),
          outlet: { id: OUTLET_ID, businessId: BIZ_ID },
        }),
      },
      refund: {
        findMany: vi.fn().mockResolvedValue([{ amount: new Prisma.Decimal('120.00') }]),
        create: vi.fn().mockResolvedValue({
          id: REFUND_ID,
          outletId: OUTLET_ID,
          orderId: ORDER_ID,
          paymentId: PAYMENT_ID,
          invoiceId: null,
          amount: new Prisma.Decimal('80.00'),
          reason: 'Returned beverage',
          status: RefundStatus.PENDING,
          requestedById: actor.id,
          approvedById: null,
          rejectedById: null,
          approvalNotes: null,
          requestedAt: now,
          approvedAt: null,
          rejectedAt: null,
          completedAt: null,
          createdAt: now,
          updatedAt: now,
        }),
      },
    });

    await expect(
      service.requestRefund(
        PAYMENT_ID,
        { amount: '100.00', reason: 'Over remaining balance' },
        actor,
        meta,
      ),
    ).rejects.toThrow(BadRequestException);

    const created = await service.requestRefund(
      PAYMENT_ID,
      { amount: '80.00', reason: 'Returned beverage' },
      actor,
      meta,
    );
    expect(created.amount).toBe('80.00');
    expect(created.status).toBe(RefundStatus.PENDING);
  });

  it('transitions refund PENDING -> APPROVED (updating payment REFUNDED) -> COMPLETED and handles reject', async () => {
    const now = new Date();
    const paymentUpdate = vi.fn().mockResolvedValue({});
    const service = buildService({
      refund: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({
            id: REFUND_ID,
            outletId: OUTLET_ID,
            orderId: ORDER_ID,
            paymentId: PAYMENT_ID,
            amount: new Prisma.Decimal('200.00'),
            status: RefundStatus.PENDING,
            approvalNotes: null,
            outlet: { businessId: BIZ_ID },
          })
          .mockResolvedValueOnce({
            id: REFUND_ID,
            outletId: OUTLET_ID,
            orderId: ORDER_ID,
            paymentId: PAYMENT_ID,
            amount: new Prisma.Decimal('200.00'),
            status: RefundStatus.APPROVED,
            approvalNotes: 'OK',
            outlet: { businessId: BIZ_ID },
          })
          .mockResolvedValueOnce({
            id: 'ref-2',
            outletId: OUTLET_ID,
            orderId: ORDER_ID,
            paymentId: PAYMENT_ID,
            amount: new Prisma.Decimal('50.00'),
            status: RefundStatus.PENDING,
            approvalNotes: null,
            outlet: { businessId: BIZ_ID },
          }),
        update: vi
          .fn()
          .mockResolvedValueOnce({
            id: REFUND_ID,
            outletId: OUTLET_ID,
            orderId: ORDER_ID,
            paymentId: PAYMENT_ID,
            invoiceId: null,
            amount: new Prisma.Decimal('200.00'),
            reason: 'Wrong order',
            status: RefundStatus.APPROVED,
            requestedById: actor.id,
            approvedById: actor.id,
            rejectedById: null,
            approvalNotes: 'OK',
            requestedAt: now,
            approvedAt: now,
            rejectedAt: null,
            completedAt: null,
            createdAt: now,
            updatedAt: now,
          })
          .mockResolvedValueOnce({
            id: REFUND_ID,
            outletId: OUTLET_ID,
            orderId: ORDER_ID,
            paymentId: PAYMENT_ID,
            invoiceId: null,
            amount: new Prisma.Decimal('200.00'),
            reason: 'Wrong order',
            status: RefundStatus.COMPLETED,
            requestedById: actor.id,
            approvedById: actor.id,
            rejectedById: null,
            approvalNotes: 'OK',
            requestedAt: now,
            approvedAt: now,
            rejectedAt: null,
            completedAt: now,
            createdAt: now,
            updatedAt: now,
          })
          .mockResolvedValueOnce({
            id: 'ref-2',
            outletId: OUTLET_ID,
            orderId: ORDER_ID,
            paymentId: PAYMENT_ID,
            invoiceId: null,
            amount: new Prisma.Decimal('50.00'),
            reason: 'Invalid claim',
            status: RefundStatus.REJECTED,
            requestedById: actor.id,
            approvedById: null,
            rejectedById: actor.id,
            approvalNotes: 'No discrepancy',
            requestedAt: now,
            approvedAt: null,
            rejectedAt: now,
            completedAt: null,
            createdAt: now,
            updatedAt: now,
          }),
      },
      payment: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          id: PAYMENT_ID,
          amount: new Prisma.Decimal('200.00'),
          refundedAmount: new Prisma.Decimal('0.00'),
        }),
        update: paymentUpdate,
      },
      order: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          id: ORDER_ID,
          totalAmount: new Prisma.Decimal('200.00'),
          paidAmount: new Prisma.Decimal('200.00'),
        }),
        update: vi.fn().mockResolvedValue({}),
      },
    });

    const approved = await service.approveRefund(REFUND_ID, { approvalNotes: 'OK' }, actor, meta);
    expect(approved.status).toBe(RefundStatus.APPROVED);
    expect(paymentUpdate).toHaveBeenCalledWith({
      where: { id: PAYMENT_ID },
      data: {
        refundedAmount: new Prisma.Decimal('200.00'),
        status: PaymentStatus.REFUNDED,
      },
    });

    const completed = await service.completeRefund(REFUND_ID, {}, actor, meta);
    expect(completed.status).toBe(RefundStatus.COMPLETED);

    const rejected = await service.rejectRefund(
      'ref-2',
      { approvalNotes: 'No discrepancy' },
      actor,
      meta,
    );
    expect(rejected.status).toBe(RefundStatus.REJECTED);
  });
});
