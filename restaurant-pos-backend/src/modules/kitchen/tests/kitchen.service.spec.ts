import { BadRequestException, ConflictException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  KotStatus,
  OrderItemStatus,
  OrderStatus,
  OrderType,
  RoleScope,
  UserStatus,
} from '../../../generated/prisma/enums.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { KitchenService } from '../kitchen.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const CAT_STARTERS = '33333333-3333-4333-8333-333333333333';
const CAT_DRINKS = '44444444-4444-4444-8444-444444444444';
const STATION_ID = '55555555-5555-4555-8555-555555555555';

const now = new Date('2026-11-30T10:00:00.000Z');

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
    permissions: ['kitchen.stations.manage', 'kitchen.stations.view', 'kitchen.view_kot'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
  };
}

describe('KitchenService', () => {
  const actor = makeManager();
  const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest', requestId: 'req-kds-1' };

  function createService(prismaOverrides: Record<string, unknown>) {
    const prisma = {
      outlet: {
        findUnique: vi.fn().mockResolvedValue({ id: OUTLET_ID, businessId: BIZ_ID }),
      },
      ...prismaOverrides,
    } as unknown as PrismaService;
    const auditService = { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const tenantAuth = {
      assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
    } as unknown as TenantAuthorizationService;

    return {
      service: new KitchenService(prisma, auditService, tenantAuth),
    };
  }

  it('creates a kitchen station and blocks duplicate code or unknown categories', async () => {
    const { service } = createService({
      kitchenStation: {
        findFirst: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: STATION_ID }),
        create: vi.fn().mockResolvedValue({
          id: STATION_ID,
          outletId: OUTLET_ID,
          name: 'Tandoor Station',
          code: 'TANDOOR',
          itemCategories: [CAT_STARTERS],
          isActive: true,
          sortOrder: 1,
          createdAt: now,
          updatedAt: now,
        }),
      },
      menuCategory: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([{ id: CAT_STARTERS }])
          .mockResolvedValueOnce([]),
      },
    });

    const created = await service.createStation(
      OUTLET_ID,
      { name: 'Tandoor Station', code: 'TANDOOR', itemCategories: [CAT_STARTERS], sortOrder: 1 },
      actor,
      meta,
    );
    expect(created.code).toBe('TANDOOR');
    expect(created.itemCategories).toEqual([CAT_STARTERS]);

    // Duplicate station code rejected with 409 Conflict
    await expect(
      service.createStation(OUTLET_ID, { name: 'Tandoor Copy', code: 'TANDOOR' }, actor, meta),
    ).rejects.toThrow(ConflictException);

    // Foreign category rejected with 400 BadRequest
    const { service: badCatService } = createService({
      kitchenStation: { findFirst: vi.fn().mockResolvedValue(null) },
      menuCategory: { findMany: vi.fn().mockResolvedValue([]) },
    });
    await expect(
      badCatService.createStation(
        OUTLET_ID,
        { name: 'Cold Bar', code: 'BAR', itemCategories: [CAT_DRINKS] },
        actor,
        meta,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('routes KOTs by explicit stationCode, itemCategories match, or falls back to default outlet room', async () => {
    const { service } = createService({
      kitchenStation: {
        findMany: vi.fn().mockResolvedValue([
          { code: 'TANDOOR', itemCategories: [CAT_STARTERS] },
          { code: 'BAR', itemCategories: [CAT_DRINKS] },
        ]),
      },
    });

    const explicit = await service.resolveTargetStationsForKot(OUTLET_ID, 'GRILL', [CAT_STARTERS]);
    expect(explicit).toEqual({ stationCodes: ['GRILL'], matchedBy: 'EXPLICIT' });

    const byCategory = await service.resolveTargetStationsForKot(OUTLET_ID, null, [CAT_DRINKS]);
    expect(byCategory).toEqual({ stationCodes: ['BAR'], matchedBy: 'CATEGORY' });

    const fallback = await service.resolveTargetStationsForKot(OUTLET_ID, null, [
      '99999999-9999-4999-8999-999999999999',
    ]);
    expect(fallback).toEqual({ stationCodes: [], matchedBy: 'DEFAULT_OUTLET' });
  });

  it('bootstraps active KDS KOTs filtered by stationCode and itemCategories', async () => {
    const { service } = createService({
      kitchenStation: {
        findFirst: vi.fn().mockResolvedValue({
          id: STATION_ID,
          outletId: OUTLET_ID,
          name: 'Tandoor Station',
          code: 'TANDOOR',
          itemCategories: [CAT_STARTERS],
          isActive: true,
          sortOrder: 0,
          createdAt: now,
          updatedAt: now,
        }),
      },
      kot: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'kot-1',
            orderId: 'ord-1',
            outletId: OUTLET_ID,
            kotNumber: 'KOT-0001',
            status: KotStatus.SENT,
            stationCode: null,
            sentAt: now,
            acceptedAt: null,
            preparedAt: null,
            readyAt: null,
            bumpedAt: null,
            rejectedAt: null,
            rejectReason: null,
            refiredFromKotId: null,
            createdById: actor.id,
            createdAt: now,
            updatedAt: now,
            order: {
              id: 'ord-1',
              orderNumber: 'ORD-0001',
              orderType: OrderType.DINE_IN,
              status: OrderStatus.CONFIRMED,
              tableId: 'tbl-1',
              table: { tableNumber: 'T-01' },
            },
            items: [
              {
                id: 'oi-1',
                menuItemId: 'mi-1',
                categoryId: CAT_STARTERS,
                name: 'Paneer Tikka',
                variantName: null,
                quantity: 2,
                status: OrderItemStatus.SENT_TO_KITCHEN,
                notes: null,
                modifiers: [],
              },
            ],
          },
          {
            id: 'kot-2',
            orderId: 'ord-2',
            outletId: OUTLET_ID,
            kotNumber: 'KOT-0002',
            status: KotStatus.PREPARING,
            stationCode: 'BAR',
            sentAt: now,
            acceptedAt: now,
            preparedAt: now,
            readyAt: null,
            bumpedAt: null,
            rejectedAt: null,
            rejectReason: null,
            refiredFromKotId: null,
            createdById: actor.id,
            createdAt: now,
            updatedAt: now,
            order: {
              id: 'ord-2',
              orderNumber: 'ORD-0002',
              orderType: OrderType.TAKEAWAY,
              status: OrderStatus.PREPARING,
              tableId: null,
              table: null,
            },
            items: [
              {
                id: 'oi-2',
                menuItemId: 'mi-2',
                categoryId: CAT_DRINKS,
                name: 'Masala Lemonade',
                variantName: null,
                quantity: 1,
                status: OrderItemStatus.PREPARING,
                notes: null,
                modifiers: [],
              },
            ],
          },
        ]),
      },
    });

    const bootstrap = await service.getKdsBootstrap(OUTLET_ID, { stationCode: 'TANDOOR' }, actor);
    expect(bootstrap.totalActiveCount).toBe(1);
    expect(bootstrap.activeKots[0].kotNumber).toBe('KOT-0001');
    expect(bootstrap.station?.code).toBe('TANDOOR');
  });
});
