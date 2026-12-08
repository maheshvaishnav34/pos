import { BadRequestException, ConflictException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { RoleScope, TableStatus, UserStatus } from '../../../generated/prisma/enums.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { TablesService } from '../tables.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const SECTION_ID = '33333333-3333-4333-8333-333333333333';
const TABLE_ID = '44444444-4444-4444-8444-444444444444';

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
    permissions: ['tables.view', 'tables.manage', 'tables.update_status'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

describe('TablesService', () => {
  const actor = makeManager();
  const now = new Date('2026-11-28T10:00:00.000Z');
  const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-1' };

  function buildService(overrides: Record<string, unknown> = {}) {
    const prisma = {
      outlet: {
        findUnique: vi.fn().mockResolvedValue({ id: OUTLET_ID, businessId: BIZ_ID }),
      },
      floorSection: {
        findFirst: vi.fn().mockResolvedValue({
          id: SECTION_ID,
          outletId: OUTLET_ID,
          name: 'Main Dining',
          description: null,
          sortOrder: 1,
          isActive: true,
          _count: { tables: 0 },
          createdAt: now,
          updatedAt: now,
        }),
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      table: {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        update: vi.fn(),
        count: vi.fn().mockResolvedValue(0),
      },
      reservation: {
        count: vi.fn().mockResolvedValue(0),
      },
      ...overrides,
    };

    const auditLogMock = vi.fn().mockResolvedValue(undefined);
    const auditService = {
      log: auditLogMock,
    } as unknown as AuditService;

    const tenantAuth = {
      assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
    } as unknown as TenantAuthorizationService;

    return {
      prisma,
      auditLogMock,
      service: new TablesService(prisma as unknown as PrismaService, auditService, tenantAuth),
    };
  }

  it('creates a table and prevents duplicate tableNumber in the same outlet', async () => {
    const tableMock = {
      findFirst: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: TABLE_ID }),
      create: vi.fn().mockResolvedValue({
        id: TABLE_ID,
        outletId: OUTLET_ID,
        sectionId: SECTION_ID,
        tableNumber: 'T-01',
        displayName: 'Window 4-Top',
        capacity: 4,
        minCapacity: 1,
        status: TableStatus.AVAILABLE,
        shape: 'SQUARE',
        positionX: 10,
        positionY: 20,
        isActive: true,
        section: { id: SECTION_ID, name: 'Main Dining', sortOrder: 1 },
        reservations: [],
        createdAt: now,
        updatedAt: now,
      }),
    };

    const { service } = buildService({ table: tableMock });

    const created = await service.createTable(
      OUTLET_ID,
      { sectionId: SECTION_ID, tableNumber: 'T-01', displayName: 'Window 4-Top', capacity: 4 },
      actor,
      meta,
    );

    expect(created.tableNumber).toBe('T-01');
    expect(created.status).toBe(TableStatus.AVAILABLE);

    await expect(
      service.createTable(
        OUTLET_ID,
        { sectionId: SECTION_ID, tableNumber: 'T-01', capacity: 4 },
        actor,
        meta,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects minCapacity greater than capacity', async () => {
    const { service } = buildService();

    await expect(
      service.createTable(
        OUTLET_ID,
        { sectionId: SECTION_ID, tableNumber: 'T-02', capacity: 2, minCapacity: 4 },
        actor,
        meta,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('updates table status and records table.status_changed audit event', async () => {
    const existingTable = {
      id: TABLE_ID,
      outletId: OUTLET_ID,
      sectionId: SECTION_ID,
      tableNumber: 'T-01',
      displayName: null,
      capacity: 4,
      minCapacity: 1,
      status: TableStatus.CLEANING,
      shape: null,
      positionX: null,
      positionY: null,
      isActive: true,
      section: { id: SECTION_ID, name: 'Main Dining', sortOrder: 1 },
      reservations: [],
      createdAt: now,
      updatedAt: now,
    };

    const { service, auditLogMock } = buildService({
      table: {
        findFirst: vi.fn().mockResolvedValue(existingTable),
        update: vi.fn().mockResolvedValue({
          ...existingTable,
          status: TableStatus.AVAILABLE,
        }),
      },
    });

    const updated = await service.updateTableStatus(
      OUTLET_ID,
      TABLE_ID,
      { status: TableStatus.AVAILABLE },
      actor,
      meta,
    );

    expect(updated.status).toBe(TableStatus.AVAILABLE);
    expect(auditLogMock).toHaveBeenCalledTimes(1);
    const [eventArg] = auditLogMock.mock.calls[0] as [
      {
        action: string;
        targetId: string;
        metadata: { previousStatus: TableStatus; nextStatus: TableStatus };
      },
    ];
    expect(eventArg.action).toBe('table.status_changed');
    expect(eventArg.targetId).toBe(TABLE_ID);
    expect(eventArg.metadata).toEqual({
      tableNumber: 'T-01',
      previousStatus: TableStatus.CLEANING,
      nextStatus: TableStatus.AVAILABLE,
    });
  });

  it('blocks deleting occupied tables and non-empty sections', async () => {
    const { service } = buildService({
      floorSection: {
        findFirst: vi.fn().mockResolvedValue({
          id: SECTION_ID,
          outletId: OUTLET_ID,
          name: 'Main Dining',
          description: null,
          sortOrder: 1,
          isActive: true,
          _count: { tables: 2 },
          createdAt: now,
          updatedAt: now,
        }),
      },
      table: {
        findFirst: vi.fn().mockResolvedValue({
          id: TABLE_ID,
          outletId: OUTLET_ID,
          sectionId: SECTION_ID,
          tableNumber: 'T-01',
          status: TableStatus.OCCUPIED,
          isActive: true,
        }),
      },
    });

    await expect(service.deleteSection(OUTLET_ID, SECTION_ID, actor, meta)).rejects.toThrow(
      ConflictException,
    );
    await expect(service.removeTable(OUTLET_ID, TABLE_ID, actor, meta)).rejects.toThrow(
      ConflictException,
    );
  });
});
