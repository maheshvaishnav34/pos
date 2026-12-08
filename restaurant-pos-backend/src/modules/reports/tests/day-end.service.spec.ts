import { ConflictException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  BusinessDateStatus,
  Prisma,
  RoleScope,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { DayEndService } from '../day-end/day-end.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const BD_ID = '33333333-3333-4333-8333-333333333333';
const META = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-1' };

function makeActor(): AuthenticatedUser {
  return {
    id: 'admin-1',
    name: 'Admin',
    email: 'admin@test.com',
    username: 'admin1',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 20,
    roles: [
      {
        id: 'role-admin',
        code: 'ADMIN',
        name: 'Business Administrator',
        scope: RoleScope.BUSINESS,
        hierarchyLevel: 20,
        businessId: BIZ_ID,
        outletId: null,
      },
    ],
    permissions: ['day_end.view', 'day_end.close', 'day_end.lock', 'day_end.reopen'],
    businesses: [{ businessId: BIZ_ID, isOwner: true, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

function buildService() {
  const now = new Date();
  const baseDate = {
    id: BD_ID,
    outletId: OUTLET_ID,
    businessDate: new Date('2026-11-30T00:00:00.000Z'),
    status: BusinessDateStatus.OPEN,
    openedById: 'admin-1',
    closedById: null,
    closedAt: null,
    lockedById: null,
    lockedAt: null,
    cashVariance: null,
    closingSummary: null,
    reopenedById: null,
    reopenedAt: null,
    reopenReason: null,
    createdAt: now,
    updatedAt: now,
  };

  const prisma = {
    outlet: {
      findUnique: vi.fn().mockResolvedValue({
        id: OUTLET_ID,
        businessId: BIZ_ID,
        timezone: 'UTC',
        settings: { timezone: 'UTC' },
      }),
    },
    cashierShift: {
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
    },
    order: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    payment: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    refund: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    businessDate: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
  };

  const emitMock = vi.fn();
  const service = new DayEndService(
    prisma as unknown as PrismaService,
    {
      assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
    } as unknown as TenantAuthorizationService,
    { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService,
    { emit: emitMock } as unknown as EventEmitter2,
  );

  return { service, prisma, baseDate, emitMock };
}

describe('DayEndService', () => {
  it('transitions OPEN -> CLOSED -> LOCKED -> OPEN (reopen) and blocks orders while LOCKED', async () => {
    const { service, prisma, baseDate, emitMock } = buildService();

    // Close day
    prisma.businessDate.findUnique.mockResolvedValue({
      ...baseDate,
      status: BusinessDateStatus.OPEN,
    });
    prisma.businessDate.update.mockResolvedValue({
      ...baseDate,
      status: BusinessDateStatus.CLOSED,
      cashVariance: new Prisma.Decimal('0.00'),
    });
    const closed = await service.closeDay(
      OUTLET_ID,
      { businessDate: '2026-11-30' },
      makeActor(),
      META,
    );
    expect(closed.status).toBe(BusinessDateStatus.CLOSED);
    expect(emitMock).toHaveBeenCalledTimes(1);

    // Lock day
    prisma.businessDate.findUnique.mockResolvedValue({
      ...baseDate,
      status: BusinessDateStatus.CLOSED,
    });
    prisma.businessDate.update.mockResolvedValue({
      ...baseDate,
      status: BusinessDateStatus.LOCKED,
    });
    const locked = await service.lockDay(
      OUTLET_ID,
      { businessDate: '2026-11-30' },
      makeActor(),
      META,
    );
    expect(locked.status).toBe(BusinessDateStatus.LOCKED);

    // Assert new order creation blocked with 409 Conflict when LOCKED
    prisma.businessDate.findUnique.mockResolvedValue({
      status: BusinessDateStatus.LOCKED,
      businessDate: new Date('2026-11-30T00:00:00.000Z'),
    });
    await expect(service.assertBusinessDateOpenForOrders(OUTLET_ID, 'UTC')).rejects.toThrow(
      ConflictException,
    );

    // Reopen day
    prisma.businessDate.findUnique.mockResolvedValue({
      ...baseDate,
      status: BusinessDateStatus.LOCKED,
    });
    prisma.businessDate.update.mockResolvedValue({
      ...baseDate,
      status: BusinessDateStatus.OPEN,
      reopenReason: 'Missed refund entry',
    });
    const reopened = await service.reopenDay(
      OUTLET_ID,
      { businessDate: '2026-11-30', reason: 'Missed refund entry' },
      makeActor(),
      META,
    );
    expect(reopened.status).toBe(BusinessDateStatus.OPEN);
    expect(reopened.reopenReason).toBe('Missed refund entry');
  });

  it('blocks closing the business day while cashier shifts remain OPEN', async () => {
    const { service, prisma } = buildService();
    prisma.cashierShift.count.mockResolvedValue(1);

    await expect(
      service.closeDay(OUTLET_ID, { businessDate: '2026-11-30' }, makeActor(), META),
    ).rejects.toThrow(ConflictException);
  });
});
