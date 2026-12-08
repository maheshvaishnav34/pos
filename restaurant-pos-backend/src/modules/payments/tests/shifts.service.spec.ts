import { ConflictException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  PaymentMethod,
  Prisma,
  RoleScope,
  ShiftStatus,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { ShiftsService } from '../shifts/shifts.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const SHIFT_ID = '55555555-5555-4555-8555-555555555555';

function makeCashier(): AuthenticatedUser {
  return {
    id: 'cashier-1',
    name: 'Cashier',
    email: 'cash@test.com',
    username: 'cash1',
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
    permissions: ['shift.open', 'shift.close'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

describe('ShiftsService', () => {
  const actor = makeCashier();
  const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-shift-1' };

  function buildService(prismaOverrides: Record<string, unknown>) {
    const prisma = {
      outlet: { findUnique: vi.fn().mockResolvedValue({ id: OUTLET_ID, businessId: BIZ_ID }) },
      ...prismaOverrides,
    } as unknown as PrismaService;
    const auditService = { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const tenantAuth = {
      assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
    } as unknown as TenantAuthorizationService;

    return new ShiftsService(prisma, auditService, tenantAuth);
  }

  it('opens a shift and blocks opening a second OPEN shift for same cashier in outlet', async () => {
    const now = new Date();
    const service = buildService({
      cashierShift: {
        findFirst: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: SHIFT_ID }),
        create: vi.fn().mockResolvedValue({
          id: SHIFT_ID,
          outletId: OUTLET_ID,
          cashierId: actor.id,
          status: ShiftStatus.OPEN,
          openingBalance: new Prisma.Decimal('2000.00'),
          closingBalance: null,
          expectedBalance: null,
          variance: null,
          varianceReason: null,
          openedAt: now,
          closedAt: null,
          denominations: null,
          managerApprovedById: null,
          createdAt: now,
          updatedAt: now,
        }),
      },
    });

    const opened = await service.openShift(OUTLET_ID, { openingBalance: '2000.00' }, actor, meta);
    expect(opened.status).toBe(ShiftStatus.OPEN);
    expect(opened.openingBalance).toBe('2000.00');

    await expect(
      service.openShift(OUTLET_ID, { openingBalance: '500.00' }, actor, meta),
    ).rejects.toThrow(ConflictException);
  });

  it('computes expectedBalance = opening + cashCollected - cashRefunded and exact variance on close', async () => {
    const openedAt = new Date('2026-11-30T08:00:00.000Z');
    const openShiftRecord = {
      id: SHIFT_ID,
      outletId: OUTLET_ID,
      cashierId: actor.id,
      status: ShiftStatus.OPEN,
      openingBalance: new Prisma.Decimal('2000.00'),
      closingBalance: null,
      expectedBalance: null,
      variance: null,
      varianceReason: null,
      openedAt,
      closedAt: null,
      denominations: null,
      managerApprovedById: null,
      createdAt: openedAt,
      updatedAt: openedAt,
    };

    const service = buildService({
      cashierShift: {
        findFirst: vi.fn().mockResolvedValue(openShiftRecord),
        update: vi
          .fn()
          .mockImplementation(({ data }: { data: Record<string, unknown> }) =>
            Promise.resolve({ ...openShiftRecord, ...data }),
          ),
      },
      payment: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'p-1', paymentMethod: PaymentMethod.CASH, amount: new Prisma.Decimal('1500.00') },
          { id: 'p-2', paymentMethod: PaymentMethod.CASH, amount: new Prisma.Decimal('350.50') },
          // Non-cash card payment must not alter cash drawer expected balance
          { id: 'p-3', paymentMethod: PaymentMethod.CARD, amount: new Prisma.Decimal('900.00') },
        ]),
      },
      refund: {
        findMany: vi.fn().mockResolvedValue([{ amount: new Prisma.Decimal('100.25') }]),
      },
    });

    // Expected cash = 2000.00 + (1500.00 + 350.50) - 100.25 = 3750.25
    // Actual counted = 3700.00 -> Variance = -50.25
    const closed = await service.closeShift(
      OUTLET_ID,
      {
        closingBalance: '3700.00',
        varianceReason: 'Short by 50.25 at shift handover',
      },
      actor,
      meta,
    );

    expect(closed.status).toBe(ShiftStatus.CLOSED);
    expect(closed.expectedBalance).toBe('3750.25');
    expect(closed.closingBalance).toBe('3700.00');
    expect(closed.variance).toBe('-50.25');
    expect(closed.paymentSummary).toEqual(
      expect.arrayContaining([
        { paymentMethod: PaymentMethod.CASH, totalAmount: '1850.50', transactionCount: 2 },
        { paymentMethod: PaymentMethod.CARD, totalAmount: '900.00', transactionCount: 1 },
      ]),
    );
  });
});
