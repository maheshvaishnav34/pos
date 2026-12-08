import { BadRequestException, ConflictException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  Prisma,
  ReservationStatus,
  RoleScope,
  TableStatus,
  UserStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { ReservationsService } from '../reservations/reservations.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const TABLE_ID = '44444444-4444-4444-8444-444444444444';
const RES_ID = '55555555-5555-4555-8555-555555555555';

function makeManager(): AuthenticatedUser {
  return {
    id: 'user-mgr-1',
    name: 'Outlet Manager',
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
    permissions: ['reservations.view', 'reservations.manage', 'reservations.cancel'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

describe('ReservationsService', () => {
  const actor = makeManager();
  const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-2' };
  const scheduled = new Date('2026-12-01T19:00:00.000Z');
  const now = new Date('2026-11-28T10:00:00.000Z');

  function makeBaseReservation(overrides: Record<string, unknown> = {}) {
    return {
      id: RES_ID,
      outletId: OUTLET_ID,
      tableId: TABLE_ID,
      guestName: 'Ananya Verma',
      guestPhone: '+919876543210',
      guestEmail: 'ananya@example.com',
      partySize: 4,
      scheduledAt: scheduled,
      expectedDurationMinutes: 90,
      status: ReservationStatus.PENDING,
      depositAmount: new Prisma.Decimal('500.00'),
      depositPaid: true,
      specialRequest: null,
      internalNotes: null,
      confirmedAt: null,
      seatedAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      noShowAt: null,
      waitlistPosition: null,
      assignedCaptainId: null,
      createdById: actor.id,
      table: {
        id: TABLE_ID,
        tableNumber: 'T-01',
        displayName: 'Window 4-Top',
        capacity: 4,
        status: TableStatus.AVAILABLE,
        sectionId: 'sec-1',
      },
      assignedCaptain: null,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
  }

  function createService(prismaOverride: Record<string, unknown>) {
    const prisma = {
      outlet: { findUnique: vi.fn().mockResolvedValue({ id: OUTLET_ID, businessId: BIZ_ID }) },
      ...prismaOverride,
    };
    const auditService = { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const tenantAuth = {
      assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
    } as unknown as TenantAuthorizationService;

    return {
      prisma,
      service: new ReservationsService(
        prisma as unknown as PrismaService,
        auditService,
        tenantAuth,
      ),
    };
  }

  it('blocks creating overlapping reservations on the same table and time window', async () => {
    const { service } = createService({
      table: {
        findFirst: vi.fn().mockResolvedValue({
          id: TABLE_ID,
          status: TableStatus.AVAILABLE,
          isActive: true,
          capacity: 4,
        }),
      },
      reservation: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'other-res',
            scheduledAt: new Date('2026-12-01T18:30:00.000Z'),
            expectedDurationMinutes: 90,
          },
        ]),
      },
    });

    await expect(
      service.createReservation(
        OUTLET_ID,
        {
          tableId: TABLE_ID,
          guestName: 'Rohan Mehta',
          guestPhone: '+919988776655',
          partySize: 4,
          scheduledAt: '2026-12-01T19:15:00.000Z',
          expectedDurationMinutes: 60,
        },
        actor,
        meta,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects partySize exceeding table capacity', async () => {
    const { service } = createService({
      table: {
        findFirst: vi.fn().mockResolvedValue({
          id: TABLE_ID,
          status: TableStatus.AVAILABLE,
          isActive: true,
          capacity: 2,
        }),
      },
      reservation: { findMany: vi.fn().mockResolvedValue([]) },
    });

    await expect(
      service.createReservation(
        OUTLET_ID,
        {
          tableId: TABLE_ID,
          guestName: 'Large Group',
          guestPhone: '+919988776655',
          partySize: 5,
          scheduledAt: '2026-12-01T19:00:00.000Z',
        },
        actor,
        meta,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('atomically seats a confirmed reservation and marks table OCCUPIED', async () => {
    const tableUpdate = vi.fn().mockResolvedValue({});
    const reservationUpdate = vi.fn().mockResolvedValue(
      makeBaseReservation({
        status: ReservationStatus.SEATED,
        seatedAt: now,
        table: {
          id: TABLE_ID,
          tableNumber: 'T-01',
          displayName: 'Window 4-Top',
          capacity: 4,
          status: TableStatus.OCCUPIED,
          sectionId: 'sec-1',
        },
      }),
    );

    const tx = {
      reservation: {
        findFirst: vi
          .fn()
          .mockResolvedValue(makeBaseReservation({ status: ReservationStatus.CONFIRMED })),
        findMany: vi.fn().mockResolvedValue([]),
        update: reservationUpdate,
      },
      table: {
        findFirst: vi.fn().mockResolvedValue({
          id: TABLE_ID,
          status: TableStatus.AVAILABLE,
          isActive: true,
          capacity: 4,
        }),
        update: tableUpdate,
      },
    };

    const { service } = createService({
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    });

    const seated = await service.seatReservation(OUTLET_ID, RES_ID, {}, actor, meta);

    expect(seated.status).toBe(ReservationStatus.SEATED);
    expect(seated.depositAmount).toBe('500.00');
    expect(tableUpdate).toHaveBeenCalledWith({
      where: { id: TABLE_ID },
      data: { status: TableStatus.OCCUPIED },
    });
  });

  it('throws 409 Conflict when attempting to seat a reservation onto an OCCUPIED table', async () => {
    const tx = {
      reservation: {
        findFirst: vi
          .fn()
          .mockResolvedValue(
            makeBaseReservation({ status: ReservationStatus.CONFIRMED, tableId: null }),
          ),
      },
      table: {
        findFirst: vi.fn().mockResolvedValue({
          id: TABLE_ID,
          status: TableStatus.OCCUPIED,
          isActive: true,
          capacity: 4,
        }),
      },
    };

    const { service } = createService({
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    });

    await expect(
      service.seatReservation(OUTLET_ID, RES_ID, { tableId: TABLE_ID }, actor, meta),
    ).rejects.toThrow(ConflictException);
  });

  it('transitions SEATED -> COMPLETED and sets table to CLEANING atomically', async () => {
    const tableUpdate = vi.fn().mockResolvedValue({});
    const tx = {
      reservation: {
        findFirst: vi
          .fn()
          .mockResolvedValue(makeBaseReservation({ status: ReservationStatus.SEATED })),
        update: vi
          .fn()
          .mockResolvedValue(makeBaseReservation({ status: ReservationStatus.COMPLETED })),
      },
      table: { update: tableUpdate },
    };

    const { service } = createService({
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    });

    const completed = await service.completeReservation(OUTLET_ID, RES_ID, {}, actor, meta);
    expect(completed.status).toBe(ReservationStatus.COMPLETED);
    expect(tableUpdate).toHaveBeenCalledWith({
      where: { id: TABLE_ID },
      data: { status: TableStatus.CLEANING },
    });
  });

  it('cancels a pending reservation and frees RESERVED table back to AVAILABLE', async () => {
    const tableUpdate = vi.fn().mockResolvedValue({});
    const tx = {
      reservation: {
        findFirst: vi
          .fn()
          .mockResolvedValue(makeBaseReservation({ status: ReservationStatus.CONFIRMED })),
        update: vi.fn().mockResolvedValue(
          makeBaseReservation({
            status: ReservationStatus.CANCELLED,
            cancelReason: 'Guest delayed',
          }),
        ),
      },
      table: {
        findUnique: vi.fn().mockResolvedValue({ status: TableStatus.RESERVED }),
        update: tableUpdate,
      },
    };

    const { service } = createService({
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    });

    const cancelled = await service.cancelReservation(
      OUTLET_ID,
      RES_ID,
      { cancelReason: 'Guest delayed' },
      actor,
      meta,
    );

    expect(cancelled.status).toBe(ReservationStatus.CANCELLED);
    expect(cancelled.cancelReason).toBe('Guest delayed');
    expect(tableUpdate).toHaveBeenCalledWith({
      where: { id: TABLE_ID },
      data: { status: TableStatus.AVAILABLE },
    });
  });
});
